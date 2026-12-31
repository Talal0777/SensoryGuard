package com.sensoryguard.protection

import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONArray
import org.json.JSONObject

/**
 * Connects the child's phone to the parent, also while the app is closed.
 *
 * One request to the database (sync_device) does everything: it says that the
 * phone is active and which protections are on, adds the new Shorts counts and
 * the screen time, and brings back the parent's controls (demo mode and the
 * daily limits), or the news that the parent unlinked this phone.
 *
 * Counts are saved on the phone first and sent in batches. A batch is repeated
 * with the same id until the server answers, and the database adds each id
 * only once, so nothing is lost or counted twice.
 *
 * All requests run one after the other on a single background thread.
 */
object CloudReporter {
  /** How often the phone tells the parent it is online. */
  const val HEARTBEAT_INTERVAL_MS = 60 * 1000L

  /** Screen time is sent less often, to save data and battery. */
  private const val SCREEN_TIME_INTERVAL_MS = 5 * 60 * 1000L

  /** While the SensoryGuard app is open on this phone. */
  private const val SCREEN_TIME_INTERVAL_OPEN_MS = 60 * 1000L

  /** Shorts watched quickly after each other are sent together. */
  private const val COUNTS_INTERVAL_MS = 10 * 1000L

  /** On opening Shorts, the parent's controls are read again if older than this. */
  private const val SETTINGS_MAX_AGE_MS = 15 * 1000L

  private const val HTTP_BAD_REQUEST = 400
  private const val HTTP_UNAUTHORIZED = 401
  private const val MAX_TOP_APPS = 8
  private const val DAY_MS = 24 * 60 * 60 * 1000L

  private val executor: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor()
  private val mainThread = Handler(Looper.getMainLooper())

  /** Times from SystemClock.elapsedRealtime(); null = not yet. */
  @Volatile private var lastSyncAt: Long? = null
  @Volatile private var lastScreenTimeAt: Long? = null
  private val countsWaiting = AtomicBoolean(false)

  /**
   * Called on the main thread when the parent's controls change (set by the
   * protection service, so a change applies to the Short on screen at once).
   */
  @Volatile var onSettingsChanged: (() -> Unit)? = null

  // ------------------------------------------------- for the service

  /** Reports to the parent now (in the background). */
  fun heartbeat(context: Context) = heartbeatAfter(context, 0L)

  /** Reports to the parent after a short wait (in the background). */
  fun heartbeatAfter(context: Context, delayMs: Long) {
    val app = context.applicationContext
    if (delayMs == 0L) lastSyncAt = SystemClock.elapsedRealtime()
    inBackground(delayMs) { sync(app, SCREEN_TIME_INTERVAL_MS) }
  }

  /** Reports if the last report was at least [HEARTBEAT_INTERVAL_MS] ago. */
  fun heartbeatIfDue(context: Context) {
    if (since(lastSyncAt) >= HEARTBEAT_INTERVAL_MS) heartbeat(context)
  }

  /** Reads the parent's controls again if they are more than 15 seconds old. */
  fun refreshSettingsIfStale(context: Context) {
    val age = System.currentTimeMillis() - ProtectionStore.settingsFetchedAtMs(context)
    if (age < 0 || age >= SETTINGS_MAX_AGE_MS) heartbeat(context)
  }

  /** Records one Short for today's report and sends it soon. */
  fun recordShort(context: Context, hidden: Boolean) = record(context, 1, if (hidden) 1 else 0)

  /** Records that the Short already counted was covered, and sends it soon. */
  fun recordHidden(context: Context) = record(context, 0, 1)

  private fun record(context: Context, seen: Int, hidden: Int) {
    val app = context.applicationContext
    if (ProtectionStore.link(app) == null) return
    ProtectionStore.addPending(app, today(), seen, hidden)
    // The first Short is sent at once; more within 10 seconds go together.
    if (countsWaiting.compareAndSet(false, true)) {
      val wait = (COUNTS_INTERVAL_MS - since(lastSyncAt)).coerceIn(0L, COUNTS_INTERVAL_MS)
      inBackground(wait) {
        countsWaiting.set(false)
        sync(app, SCREEN_TIME_INTERVAL_MS)
      }
    }
  }

  // ------------------------------------------------- for the app's screens

  /**
   * Reports now and reads the link and controls. [onDone] gets true if the
   * server answered; it is called on the background thread.
   */
  fun syncNow(context: Context, onDone: (Boolean) -> Unit) {
    val app = context.applicationContext
    answer(onDone, whenItFails = false) { sync(app, SCREEN_TIME_INTERVAL_OPEN_MS) }
  }

  /**
   * Links this phone to a child with the parent's code. [onDone] gets
   * "linked", the problem, or null if there was no answer; it is called on
   * the background thread.
   */
  fun linkPhone(context: Context, code: String, onDone: (String?) -> Unit) {
    val app = context.applicationContext
    answer(onDone, whenItFails = "failed") { redeem(app, code) }
  }

  /** Today's date on this phone, e.g. "2026-12-17" (same format as the app). */
  fun today(): String = dayOf(System.currentTimeMillis())

  /** The date of [timeMs] on this phone, e.g. "2026-12-17". */
  fun dayOf(timeMs: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(timeMs))

  // ------------------------------------------------- on the background thread

  private fun redeem(context: Context, code: String, firstTry: Boolean = true): String? {
    val signedIn = DeviceSession.create(context) ?: return null
    if (!signedIn) return "failed"
    val reply =
        call(
            context,
            "redeem_pairing_code",
            JSONObject().put("p_code", code).put("p_model", model()),
        )
    if (reply == null) {
      // The old sign-in turned out to be gone: make a new one, once.
      val gone = !DeviceSession.exists(context)
      return if (gone && firstTry) redeem(context, code, firstTry = false) else null
    }
    if (!reply.ok) return "failed"
    val status = reply.json.optString("status")
    if (status == "linked") {
      follow(context, reply.json)
      // Tell the parent straight away what is switched on.
      heartbeat(context)
    } else if (status == "already_linked") {
      // Linked earlier, but that answer never reached this phone.
      sync(context, SCREEN_TIME_INTERVAL_OPEN_MS)
      if (ProtectionStore.link(context) != null) return "linked"
    }
    return status
  }

  /** Returns false if the server could not be reached or had a problem. */
  private fun sync(context: Context, screenTimeIntervalMs: Long): Boolean {
    if (!DeviceSession.exists(context)) {
      unlink(context)
      return true
    }
    lastSyncAt = SystemClock.elapsedRealtime()

    // Without a saved link this only asks whether there is one after all.
    val link = ProtectionStore.link(context)
    val report = JSONObject()
    var batch: ProtectionStore.Batch? = null
    var screenTimeDay: String? = null
    if (link != null) {
      report
          .put("p_protection_on", ShortsAccessibilityService.isEnabled(context))
          .put("p_uninstall_protection_on", UninstallGuard.isActive(context))
          .put("p_usage_access_on", ScreenTime.hasAccess(context))
      batch = ProtectionStore.nextBatch(context)
      if (batch != null) {
        report.put("p_batch_id", batch.id).put("p_counts", countsJson(batch))
      }
      if (since(lastScreenTimeAt) >= screenTimeIntervalMs) {
        val now = System.currentTimeMillis()
        screenTimeJson(context, now)?.let {
          report.put("p_screen_time", it)
          screenTimeDay = dayOf(now)
        }
      }
    }

    val reply = call(context, "sync_device", report)
    if (reply == null) {
      // The sign-in turned out to be gone: this phone must be linked again.
      if (!DeviceSession.exists(context)) unlink(context)
      return false
    }
    if (!reply.ok) {
      // Counts the server cannot read would block every later report.
      if (batch != null && reply.status == HTTP_BAD_REQUEST) {
        ProtectionStore.batchDone(context, batch.id)
      }
      return false
    }

    if (batch != null) ProtectionStore.batchDone(context, batch.id)
    screenTimeDay?.let {
      ProtectionStore.setScreenTimeReportedDay(context, it)
      lastScreenTimeAt = SystemClock.elapsedRealtime()
    }
    if (!reply.json.optBoolean("linked")) {
      unlink(context)
      return true
    }
    follow(context, reply.json)
    // Found a link that this phone did not know of: now send the report.
    if (link == null) heartbeat(context)
    return true
  }

  /** Saves the link and the parent's controls from the database's answer. */
  private fun follow(context: Context, state: JSONObject) {
    val changed =
        ProtectionStore.setLink(
            context,
            ProtectionStore.Link(state.getString("child_id"), state.getString("child_name")),
        )
    if (changed) lastScreenTimeAt = null
    applySettings(
        context,
        state.optBoolean("demo_mode"),
        state.optInt("daily_limit"),
        state.optInt("screen_time_limit"),
    )
  }

  /** The parent unlinked this phone: stop following their controls. */
  private fun unlink(context: Context) {
    if (ProtectionStore.link(context) == null) return
    applySettings(context, demoMode = false, dailyLimit = 0, screenTimeLimitMinutes = 0)
    ProtectionStore.setLink(context, null)
  }

  private fun applySettings(
      context: Context,
      demoMode: Boolean,
      dailyLimit: Int,
      screenTimeLimitMinutes: Int,
  ) {
    val changed =
        demoMode != ProtectionStore.isDemoMode(context) ||
            dailyLimit != ProtectionStore.dailyLimit(context) ||
            screenTimeLimitMinutes != ProtectionStore.screenTimeLimitMinutes(context)
    ProtectionStore.setParentSettings(context, demoMode, dailyLimit, screenTimeLimitMinutes)
    if (changed) mainThread.post { onSettingsChanged?.invoke() }
  }

  /** [{"day": "2026-12-31", "seen": 3, "hidden": 1}] */
  private fun countsJson(batch: ProtectionStore.Batch): JSONArray {
    val days = JSONArray()
    batch.counts.forEach { (day, counts) ->
      days.put(
          JSONObject().put("day", day).put("seen", counts.first).put("hidden", counts.second),
      )
    }
    return days
  }

  /**
   * Today's screen time and most-used apps. The first report of a new day also
   * has the final numbers of the day before. Null without usage access.
   */
  private fun screenTimeJson(context: Context, now: Long): JSONArray? {
    val startOfToday = ScreenTime.startOfDay(now)
    val today = ScreenTime.measure(context, startOfToday, now) ?: return null
    val days = JSONArray().put(dayJson(dayOf(now), today))

    val reported = ProtectionStore.screenTimeReportedDay(context)
    if (reported != null && reported != dayOf(now)) {
      val startOfYesterday = ScreenTime.startOfDay(startOfToday - 1)
      ScreenTime.measure(context, startOfYesterday, startOfToday)?.let {
        days.put(dayJson(dayOf(startOfYesterday), it))
      }
    }
    return days
  }

  private fun dayJson(day: String, usage: ScreenTime.Day): JSONObject {
    val apps = JSONArray()
    usage.apps.take(MAX_TOP_APPS).forEach {
      apps.put(JSONObject().put("package", it.packageName).put("name", it.name).put("ms", it.ms))
    }
    return JSONObject()
        .put("day", day)
        .put("total_ms", usage.totalMs.coerceIn(0L, DAY_MS))
        .put("apps", apps)
  }

  /** Calls a database function as this phone. Null if there was no answer. */
  private fun call(context: Context, function: String, body: JSONObject): SupabaseApi.Reply? {
    val path = "/rest/v1/rpc/$function"
    val token = DeviceSession.token(context) ?: return null
    val reply = SupabaseApi.post(path, body, token) ?: return null
    if (reply.status != HTTP_UNAUTHORIZED) return reply
    // Not accepted, perhaps because this phone's clock is wrong: renew once.
    val renewed = DeviceSession.token(context, refused = token) ?: return null
    return SupabaseApi.post(path, body, renewed)
  }

  private fun model(): String =
      listOf(Build.BRAND, Build.MODEL).filter { !it.isNullOrBlank() }.joinToString(" ")

  private fun since(time: Long?): Long =
      if (time == null) Long.MAX_VALUE else SystemClock.elapsedRealtime() - time

  private fun inBackground(delayMs: Long, block: () -> Unit) {
    executor.schedule(
        {
          try {
            block()
          } catch (ignored: Exception) {
            // Reporting must never crash protection.
          }
        },
        delayMs,
        TimeUnit.MILLISECONDS,
    )
  }

  /** Runs [block] in the background and always gives [onDone] an answer. */
  private fun <T> answer(onDone: (T) -> Unit, whenItFails: T, block: () -> T) {
    inBackground(0L) {
      onDone(
          try {
            block()
          } catch (ignored: Exception) {
            whenItFails
          },
      )
    }
  }
}
