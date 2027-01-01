package com.sensoryguard.protection

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Telephony
import android.telecom.TelecomManager
import java.util.Calendar

/**
 * Screen time from Android's usage events (needs "Usage access"): how long
 * each app was in the foreground today. The home screen, the system UI and
 * the keyboard are not counted.
 */
object ScreenTime {

  /** One app's time in the foreground. */
  data class AppUsage(val packageName: String, val name: String, val ms: Long)

  data class Day(val totalMs: Long, val apps: List<AppUsage>)

  /** A single session longer than this is a missed event, so it is capped. */
  private const val MAX_SESSION_MS = 6 * 60 * 60 * 1000L

  /** The phone's screen time is read again when it is older than this. */
  private const val CACHE_MS = 30 * 1000L

  @Volatile private var cachedAt = 0L
  @Volatile private var cachedDay: String? = null
  @Volatile private var cachedTotalMs = 0L

  /** True if SensoryGuard may read usage events ("Usage access" is on). */
  fun hasAccess(context: Context): Boolean {
    val appOps = context.getSystemService(AppOpsManager::class.java) ?: return false
    val mode =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          appOps.unsafeCheckOpNoThrow(
              AppOpsManager.OPSTR_GET_USAGE_STATS,
              Process.myUid(),
              context.packageName,
          )
        } else {
          @Suppress("DEPRECATION")
          appOps.checkOpNoThrow(
              AppOpsManager.OPSTR_GET_USAGE_STATS,
              Process.myUid(),
              context.packageName,
          )
        }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  /** Start of the day (local midnight) containing [timeMs]. */
  fun startOfDay(timeMs: Long): Long =
      Calendar.getInstance()
          .apply {
            timeInMillis = timeMs
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
          }
          .timeInMillis

  /** Today's total screen time, read again at most every 30 seconds. */
  fun todayTotalMs(context: Context): Long {
    val now = System.currentTimeMillis()
    val day = CloudReporter.today()
    if (cachedDay == day && now - cachedAt < CACHE_MS) return cachedTotalMs
    val total = measure(context, startOfDay(now), now)?.totalMs ?: 0L
    cachedDay = day
    cachedAt = now
    cachedTotalMs = total
    return total
  }

  /**
   * Screen time between [fromMs] and [toMs], with apps sorted by time, or
   * null without usage access.
   *
   * @param openSinceMs also look from here on for an app that was already open
   *   at [fromMs]
   * @param leaveOut apps that do not count
   */
  fun measure(
      context: Context,
      fromMs: Long,
      toMs: Long,
      openSinceMs: Long = fromMs,
      leaveOut: (String) -> Boolean = { false },
  ): Day? =
      try {
        measureOrThrow(context, fromMs, toMs, openSinceMs, leaveOut)
      } catch (ignored: RuntimeException) {
        // Usage access was switched off while reading: nothing to measure.
        null
      }

  private fun measureOrThrow(
      context: Context,
      fromMs: Long,
      toMs: Long,
      openSinceMs: Long,
      leaveOut: (String) -> Boolean,
  ): Day? {
    if (!hasAccess(context) || toMs <= fromMs) return null
    val manager = context.getSystemService(UsageStatsManager::class.java) ?: return null
    val ignored = ignoredPackages(context)
    val totals = HashMap<String, Long>()

    var current: String? = null
    var currentSince = fromMs
    var sawAnyEvent = false

    fun close(at: Long) {
      val pkg = current ?: return
      val ms = (at - currentSince).coerceIn(0L, MAX_SESSION_MS)
      if (pkg !in ignored) totals[pkg] = (totals[pkg] ?: 0L) + ms
      current = null
    }

    val events = manager.queryEvents(minOf(openSinceMs, fromMs), toMs)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val at = event.timeStamp.coerceIn(fromMs, toMs)
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> {
          if (current != event.packageName) {
            close(at)
            current = event.packageName
            currentSince = at
          }
        }
        UsageEvents.Event.ACTIVITY_PAUSED -> {
          if (current == event.packageName) {
            close(at)
          } else if (current == null && !sawAnyEvent) {
            // The app was already open when the day started.
            current = event.packageName
            currentSince = fromMs
            close(at)
          }
        }
        SCREEN_NON_INTERACTIVE,
        KEYGUARD_SHOWN,
        DEVICE_SHUTDOWN -> close(at)
      }
      sawAnyEvent = true
    }

    // Still open: count up to now, if the screen is on.
    val power = context.getSystemService(PowerManager::class.java)
    if (power?.isInteractive == true) close(toMs) else current = null

    val packageManager = context.packageManager
    val apps =
        totals
            .filter { it.value >= MIN_APP_MS && !leaveOut(it.key) }
            .map { (pkg, ms) -> AppUsage(pkg, labelOf(packageManager, pkg), ms) }
            .sortedByDescending { it.ms }
    return Day(apps.sumOf { it.ms }, apps)
  }

  /**
   * Apps that stay usable when the screen time limit is reached: phone and
   * emergency calls, messages, Settings, SensoryGuard, the home screen and
   * the system UI.
   */
  fun isAlwaysAllowed(context: Context, packageName: String): Boolean {
    if (packageName in ignoredPackages(context)) return true
    if (packageName in ALWAYS_ALLOWED) return true
    val dialer = context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage
    if (packageName == dialer) return true
    val sms = Telephony.Sms.getDefaultSmsPackage(context)
    return packageName == sms
  }

  /** The home screen, the system UI, the keyboard and SensoryGuard itself. */
  private fun ignoredPackages(context: Context): Set<String> {
    val home =
        context.packageManager
            .resolveActivity(
                Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME),
                PackageManager.MATCH_DEFAULT_ONLY,
            )
            ?.activityInfo
            ?.packageName
    return setOfNotNull(home, context.packageName) + IGNORED
  }

  private fun labelOf(packageManager: PackageManager, packageName: String): String =
      try {
        val info = packageManager.getApplicationInfo(packageName, 0)
        packageManager.getApplicationLabel(info).toString()
      } catch (ignored: PackageManager.NameNotFoundException) {
        packageName
      }

  /** Apps used for less than this are left out of the list. */
  private const val MIN_APP_MS = 60 * 1000L

  // Event types added after API 24 (minSdk), with their stable values.
  private const val SCREEN_NON_INTERACTIVE = 16
  private const val KEYGUARD_SHOWN = 17
  private const val DEVICE_SHUTDOWN = 26

  private val IGNORED =
      setOf(
          "com.android.systemui",
          "com.google.android.inputmethod.latin",
          "com.samsung.android.honeyboard",
          "com.touchtype.swiftkey",
      )

  private val ALWAYS_ALLOWED =
      setOf(
          "com.android.settings",
          "com.android.phone",
          "com.android.server.telecom",
          "com.google.android.dialer",
          "com.android.dialer",
          "com.samsung.android.dialer",
          "com.android.emergency",
          "com.google.android.apps.messaging",
          "com.android.mms",
      )
}
