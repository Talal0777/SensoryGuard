package com.sensoryguard.protection

import android.content.Context
import android.os.SystemClock
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Keeps the parent's phone up to date while the app itself is closed:
 *   - heartbeat ("last seen"), whether protection is switched on and
 *     whether uninstall protection is switched on
 *   - daily counts of Shorts seen and hidden
 * and reads the parent's controls (demo mode, daily limit) for this phone.
 *
 * It uses Firestore's REST API with the phone's own Firebase sign-in, so the
 * same security rules apply as for the app. (The Firestore Android SDK is not
 * used here on purpose: opening it before the app does would stop the app's
 * own Firestore from starting.)
 *
 * Counts are saved on the phone first and sent when possible, so nothing is
 * lost while the phone is offline.
 */
object CloudReporter {
  const val HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000L

  /** The parent's controls are read again when they are older than this. */
  private const val SETTINGS_MAX_AGE_MS = 60 * 1000L

  private const val TIMEOUT_MS = 15_000
  private const val HTTP_FORBIDDEN = 403
  private const val HTTP_NOT_FOUND = 404

  private val executor: ExecutorService = Executors.newSingleThreadExecutor()

  @Volatile private var lastHeartbeatAt = 0L

  /** Sends a heartbeat now (in the background). */
  fun heartbeat(context: Context) {
    val app = context.applicationContext
    lastHeartbeatAt = SystemClock.elapsedRealtime()
    executor.execute { runSafely { sendHeartbeat(app) } }
  }

  /** Sends a heartbeat after a short wait (in the background). */
  fun heartbeatAfter(context: Context, delayMs: Long) {
    val app = context.applicationContext
    executor.execute {
      runSafely {
        Thread.sleep(delayMs)
        sendHeartbeat(app)
      }
    }
  }

  /** Sends a heartbeat if the last one was at least [HEARTBEAT_INTERVAL_MS] ago. */
  fun heartbeatIfDue(context: Context) {
    if (SystemClock.elapsedRealtime() - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
      heartbeat(context)
    }
  }

  /** Reads the parent's controls again if they are more than a minute old. */
  fun refreshSettingsIfStale(context: Context) {
    val app = context.applicationContext
    val age = System.currentTimeMillis() - ProtectionStore.settingsFetchedAtMs(app)
    if (age < 0 || age >= SETTINGS_MAX_AGE_MS) {
      executor.execute { runSafely { fetchSettings(app) } }
    }
  }

  /** Records one Short for today's report and tries to send it. */
  fun recordShort(context: Context, hidden: Boolean) {
    val app = context.applicationContext
    if (ProtectionStore.link(app) == null) return
    ProtectionStore.addPending(app, today(), 1, if (hidden) 1 else 0)
    executor.execute { runSafely { sendPendingCounts(app) } }
  }

  /** Today's date on this phone, e.g. "2026-12-17" (same format as the app). */
  fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  // ------------------------------------------------------------ background

  private fun sendHeartbeat(context: Context) {
    val link = ProtectionStore.link(context) ?: return
    val name = childName(context, link) ?: return
    val on = ProtectionModule.isAccessibilityEnabled(context)
    val uninstallProtectionOn = UninstallGuard.isActive(context)
    val changed = ProtectionStore.reportedProtection(context) != on

    val transforms = JSONArray().put(serverTime("lastSeenAt"))
    if (changed) transforms.put(serverTime("protectionChangedAt"))
    val fields =
        JSONObject()
            .put("protectionOn", JSONObject().put("booleanValue", on))
            .put("uninstallProtectionOn", JSONObject().put("booleanValue", uninstallProtectionOn))
    val write =
        JSONObject()
            .put("update", JSONObject().put("name", name).put("fields", fields))
            .put(
                "updateMask",
                JSONObject()
                    .put("fieldPaths", JSONArray().put("protectionOn").put("uninstallProtectionOn")),
            )
            .put("updateTransforms", transforms)
            .put("currentDocument", JSONObject().put("exists", true))

    if (commit(context, write)) {
      ProtectionStore.setReportedProtection(context, on)
    }
    fetchSettings(context)
    sendPendingCounts(context)
  }

  /** Reads demo mode and the daily limit that the parent set for this phone. */
  private fun fetchSettings(context: Context) {
    val link = ProtectionStore.link(context) ?: return
    val name = childName(context, link) ?: return
    val reply =
        request(
            context,
            "GET",
            "https://firestore.googleapis.com/v1/$name" +
                "?mask.fieldPaths=demoMode&mask.fieldPaths=dailyLimit",
            null,
        ) ?: return
    if (reply.code == HTTP_FORBIDDEN || reply.code == HTTP_NOT_FOUND) {
      // The parent unlinked or removed this phone: stop following old controls.
      if (ProtectionStore.link(context) == link) {
        ProtectionStore.setParentSettings(context, demoMode = false, dailyLimit = 0)
      }
      return
    }
    val body = reply.body ?: return
    try {
      val fields = JSONObject(body).optJSONObject("fields") ?: JSONObject()
      val demoMode = fields.optJSONObject("demoMode")?.optBoolean("booleanValue", false) ?: false
      val dailyLimit =
          fields.optJSONObject("dailyLimit")?.optString("integerValue", "0")?.toIntOrNull() ?: 0
      // The link may have changed while the request was running.
      if (ProtectionStore.link(context) == link) {
        ProtectionStore.setParentSettings(context, demoMode, dailyLimit)
      }
    } catch (ignored: JSONException) {
      // Unexpected reply: keep the controls we have.
    }
  }

  private fun sendPendingCounts(context: Context) {
    val link = ProtectionStore.link(context) ?: return
    val base = childName(context, link) ?: return
    for ((day, counts) in ProtectionStore.pendingCounts(context)) {
      val (seen, hidden) = counts
      if (seen == 0 && hidden == 0) continue
      // Adds to the day's totals, creating the document on the first Short.
      val write =
          JSONObject()
              .put("update", JSONObject().put("name", "$base/days/$day").put("fields", JSONObject()))
              .put("updateMask", JSONObject().put("fieldPaths", JSONArray()))
              .put(
                  "updateTransforms",
                  JSONArray()
                      .put(increment("seen", seen))
                      .put(increment("hidden", hidden))
                      .put(serverTime("updatedAt")),
              )
      if (!commit(context, write)) return // offline or unlinked: keep the counts and try later
      ProtectionStore.addPending(context, day, -seen, -hidden)
    }
  }

  /** Full Firestore name of this phone's child document, or null if unknown. */
  private fun childName(context: Context, link: ProtectionStore.Link): String? {
    val projectId = projectId(context) ?: return null
    return "projects/$projectId/databases/(default)/documents/" +
        "families/${link.familyId}/children/${link.childId}"
  }

  /** The Firebase project from google-services.json (set up when the app starts). */
  private fun projectId(context: Context): String? =
      FirebaseApp.getApps(context).firstOrNull()?.options?.projectId

  /** Sends one write. Returns true if Firestore accepted it. */
  private fun commit(context: Context, write: JSONObject): Boolean {
    val projectId = projectId(context) ?: return false
    val body = JSONObject().put("writes", JSONArray().put(write)).toString()
    return request(
            context,
            "POST",
            "https://firestore.googleapis.com/v1/projects/$projectId/databases/(default)/documents:commit",
            body,
        )
        ?.body != null
  }

  /** A Firestore reply: the HTTP status and, if it succeeded, the body. */
  private class Reply(val code: Int, val body: String?)

  /**
   * Calls Firestore as this phone's anonymous user. Returns null if the
   * request could not be made at all (offline, not signed in).
   */
  private fun request(context: Context, method: String, url: String, body: String?): Reply? {
    if (projectId(context) == null) return null
    val user = FirebaseAuth.getInstance().currentUser ?: return null
    if (!user.isAnonymous) return null // only the child's phone reports
    val token =
        try {
          Tasks.await(user.getIdToken(false), 20, TimeUnit.SECONDS).token
        } catch (ignored: Exception) {
          null
        } ?: return null

    val connection = URI.create(url).toURL().openConnection() as HttpURLConnection
    return try {
      connection.requestMethod = method
      connection.connectTimeout = TIMEOUT_MS
      connection.readTimeout = TIMEOUT_MS
      connection.setRequestProperty("Authorization", "Bearer $token")
      if (body != null) {
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
      }
      val code = connection.responseCode
      val text =
          if (code in 200..299) {
            connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
          } else {
            null
          }
      Reply(code, text)
    } catch (ignored: IOException) {
      null
    } finally {
      connection.disconnect()
    }
  }

  private fun serverTime(field: String) =
      JSONObject().put("fieldPath", field).put("setToServerValue", "REQUEST_TIME")

  private fun increment(field: String, by: Int) =
      JSONObject()
          .put("fieldPath", field)
          .put("increment", JSONObject().put("integerValue", by.toString()))

  private inline fun runSafely(block: () -> Unit) {
    try {
      block()
    } catch (ignored: RuntimeException) {
      // Reporting must never crash protection.
    } catch (ignored: InterruptedException) {
      Thread.currentThread().interrupt()
    }
  }
}
