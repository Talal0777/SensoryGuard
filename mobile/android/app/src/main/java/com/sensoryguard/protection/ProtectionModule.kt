package com.sensoryguard.protection

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.sensoryguard.protection.childmode.AccessibilityShortcut
import com.sensoryguard.protection.childmode.AppTime
import com.sensoryguard.protection.childmode.ChildMode
import com.sensoryguard.protection.childmode.ChildModeLock
import com.sensoryguard.protection.childmode.ChildModeNotification
import com.sensoryguard.protection.childmode.ChildModeTile
import com.sensoryguard.protection.childmode.InstalledApps
import com.sensoryguard.protection.childmode.OpenRequest
import com.sensoryguard.protection.childmode.Session
import com.sensoryguard.protection.childmode.StopAttempt
import java.util.concurrent.Executors

/**
 * JavaScript bridge for protection and child mode (TurboModule).
 * The interface is generated from src/native/NativeProtection.ts.
 */
class ProtectionModule(reactContext: ReactApplicationContext) :
    NativeProtectionSpec(reactContext) {

  override fun getStatus(promise: Promise) {
    val context = reactApplicationContext
    val (seenToday, hiddenToday) = ProtectionStore.todayCounts(context, CloudReporter.today())
    val otherPhones = ProtectionStore.onOtherPhones(context, CloudReporter.today())
    val status =
        Arguments.createMap().apply {
          putBoolean("accessibilityEnabled", ShortsAccessibilityService.isEnabled(context))
          putBoolean("uninstallProtectionEnabled", UninstallGuard.isActive(context))
          putBoolean("usageAccessEnabled", ScreenTime.hasAccess(context))
          putDouble("screenTimeTodayMs", ScreenTime.todayTotalMs(context).toDouble())
          putInt("screenTimeLimitMinutes", ProtectionStore.screenTimeLimitMinutes(context))
          putBoolean("demoMode", ProtectionStore.isDemoMode(context))
          putInt("dailyLimit", ProtectionStore.dailyLimit(context))
          putInt("seenToday", seenToday)
          putInt("hiddenToday", hiddenToday)
          putInt("seenOnOtherPhones", otherPhones.seen)
          putDouble("screenTimeOnOtherPhonesMs", otherPhones.screenTimeMs.toDouble())
          putDouble("lastShortAtMs", ProtectionStore.lastShortAtMs(context).toDouble())
          putString("debugInfo", ProtectionStore.debugInfo(context))
        }
    promise.resolve(status)
  }

  override fun openAccessibilitySettings() {
    startSettings(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
  }

  override fun openAppSettings() {
    startSettings(
        Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", reactApplicationContext.packageName, null),
        ),
    )
  }

  override fun openUsageAccessSettings() {
    startSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
  }

  override fun enableUninstallProtection() {
    val intent = UninstallGuard.enableIntent(reactApplicationContext)
    val activity = reactApplicationContext.currentActivity
    try {
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        reactApplicationContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    } catch (ignored: RuntimeException) {
      // No device admin screen on this phone: nothing more can be done.
    }
  }

  override fun getLink(promise: Promise) = promise.resolve(linkAnswer())

  override fun syncNow(promise: Promise) {
    CloudReporter.syncNow(reactApplicationContext) { answered ->
      if (answered) promise.resolve(linkAnswer()) else promise.reject(NO_ANSWER, NO_ANSWER)
    }
  }

  override fun linkPhone(code: String, promise: Promise) {
    CloudReporter.linkPhone(reactApplicationContext, code) { status ->
      if (status == null) {
        promise.reject(NO_ANSWER, NO_ANSWER)
      } else {
        promise.resolve(linkAnswer(status))
      }
    }
  }

  /** The saved link, or the [problem] that stopped this phone from linking. */
  private fun linkAnswer(problem: String? = null): WritableMap {
    val link = ProtectionStore.link(reactApplicationContext)
    return Arguments.createMap().apply {
      putString("status", if (link != null) "linked" else problem ?: "unlinked")
      putString("childId", link?.childId ?: "")
      putString("childName", link?.childName ?: "")
    }
  }

  // ------------------------------------------------------------- child mode

  /** Tells JavaScript that child mode changed. */
  private val onChildModeChanged: () -> Unit = {
    if (mEventEmitterCallback != null) emitOnChildModeChanged()
  }

  private val onOpenRequested: () -> Unit = {
    if (mEventEmitterCallback != null) emitOnOpenRequest()
  }

  /** Android can make the app's window again, without what was set on it. */
  private val onWindowShown =
      object : LifecycleEventListener {
        override fun onHostResume() = applyScreenshotsBlocked()

        override fun onHostPause() = Unit

        override fun onHostDestroy() = Unit
      }

  override fun initialize() {
    super.initialize()
    ChildMode.addListener(onChildModeChanged)
    OpenRequest.onRequest = onOpenRequested
    reactApplicationContext.addLifecycleEventListener(onWindowShown)
  }

  override fun invalidate() {
    reactApplicationContext.removeLifecycleEventListener(onWindowShown)
    ChildMode.removeListener(onChildModeChanged)
    if (OpenRequest.onRequest === onOpenRequested) OpenRequest.onRequest = null
    super.invalidate()
  }

  /** Reading apps and checking the PIN take a moment: not on a shared thread. */
  private fun <T> inBackground(promise: Promise, work: () -> T) {
    executor.execute {
      try {
        promise.resolve(work())
      } catch (ignored: Exception) {
        // The reason could say too much about a PIN: only that it failed.
        promise.reject(FAILED, FAILED)
      }
    }
  }

  /**
   * The app asks this before it shows anything, so it waits for the answer. If
   * that is not possible, the app must not open the parent's screens.
   */
  override fun isChildModeOn(): Boolean =
      try {
        ChildMode.isRunning(reactApplicationContext)
      } catch (ignored: RuntimeException) {
        true
      }

  override fun takeOpenRequest(): String = OpenRequest.take()?.name?.lowercase() ?: ""

  override fun addQuickSettingsButton(promise: Promise) =
      try {
        ChildModeTile.requestAdd(reactApplicationContext, promise::resolve)
      } catch (ignored: RuntimeException) {
        promise.resolve(false) // This phone cannot be asked.
      }

  override fun openNotificationSettings() {
    val context = reactApplicationContext
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return openAppSettings()
    startSettings(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
    )
  }

  @Volatile private var screenshotsBlocked = false

  override fun setScreenshotsBlocked(blocked: Boolean) {
    screenshotsBlocked = blocked
    applyScreenshotsBlocked()
  }

  private fun applyScreenshotsBlocked() {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread {
      if (screenshotsBlocked) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
      else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
  }

  override fun getChildMode(promise: Promise) = inBackground(promise, ::childModeStatus)

  override fun getInstalledApps(promise: Promise) =
      inBackground(promise) {
        Arguments.createArray().apply {
          InstalledApps.choices(reactApplicationContext).forEach { app ->
            pushMap(
                Arguments.createMap().apply {
                  putString("packageName", app.packageName)
                  putString("name", app.name)
                  putString("icon", app.icon)
                  putBoolean("isBrowser", app.isBrowser)
                },
            )
          }
        }
      }

  override fun registerSharedPhone(code: String, parentId: String, promise: Promise) {
    CloudReporter.registerSharedPhone(reactApplicationContext, code, parentId) { status ->
      if (status == null) promise.reject(NO_ANSWER, NO_ANSWER) else promise.resolve(status)
    }
  }

  override fun refreshSharedPhone(promise: Promise) {
    CloudReporter.refreshSharedPhone(reactApplicationContext) { answered ->
      if (answered) getChildMode(promise) else promise.reject(NO_ANSWER, NO_ANSWER)
    }
  }

  override fun endSharing(promise: Promise) {
    CloudReporter.endSharing(reactApplicationContext) { phoneId ->
      promise.resolve(
          Arguments.createMap().apply {
            putString("status", if (phoneId == null) CHILD_MODE_RUNNING else "ended")
            putString("phoneId", phoneId ?: "")
          },
      )
    }
  }

  override fun setChildModePin(pin: String, promise: Promise) =
      inBackground(promise) {
        when {
          ChildMode.isRunning(reactApplicationContext) -> CHILD_MODE_RUNNING
          ChildModeLock.setPin(reactApplicationContext, pin) -> "saved"
          else -> "not_saved"
        }
      }

  override fun createRecoveryCode(promise: Promise) =
      inBackground(promise) {
        check(!ChildMode.isRunning(reactApplicationContext))
        checkNotNull(ChildModeLock.createRecoveryCode(reactApplicationContext))
      }

  override fun checkChildModePin(pin: String, promise: Promise) =
      inBackground(promise) { answer(ChildMode.checkPin(reactApplicationContext, pin)) }

  override fun startChildMode(childId: String, apps: ReadableArray, promise: Promise) {
    val allowed = (0 until apps.size()).mapNotNull(apps::getString).toSet()
    inBackground(promise) { ChildMode.start(reactApplicationContext, childId, allowed) }
  }

  override fun stopWithPin(pin: String, promise: Promise) =
      inBackground(promise) { answer(ChildMode.stopWithPin(reactApplicationContext, pin)) }

  override fun stopWithRecoveryCode(code: String, promise: Promise) =
      inBackground(promise) {
        answer(ChildMode.stopWithRecoveryCode(reactApplicationContext, code))
      }

  override fun beginPasswordTry(promise: Promise) =
      inBackground(promise) { answer(ChildMode.beginPasswordTry(reactApplicationContext)) }

  override fun finishPasswordTry(token: String, result: String, promise: Promise) =
      inBackground(promise) {
        val correct =
            when (result) {
              "correct" -> true
              "wrong" -> false
              else -> null
            }
        answer(ChildMode.finishPasswordTry(reactApplicationContext, token, correct))
      }

  private fun answer(attempt: StopAttempt): WritableMap =
      Arguments.createMap().apply {
        putString("status", attempt.status.name.lowercase())
        putDouble("waitMs", attempt.waitMs.toDouble())
        putInt("triesLeft", attempt.triesLeft)
        putString("token", attempt.token)
      }

  private fun childModeStatus(): WritableMap {
    val context = reactApplicationContext
    val state = ChildMode.state(context)
    val today = ChildMode.usedToday(context)
    val limit = ChildModeLock.limit(context)
    return Arguments.createMap().apply {
      putBoolean("running", state.running != null)
      putBoolean("registered", state.registered)
      putString("parentId", state.parentId)
      putString("phoneId", if (state.registered) DeviceSession.phoneId(context) else "")
      putArray("children", array(state.children) {
        putString("id", it.id)
        putString("name", it.name)
        putBoolean("demoMode", it.demoMode)
        putInt("dailyLimit", it.dailyLimit)
        putInt("screenTimeLimitMinutes", it.screenTimeLimit)
        val used = state.used(it.id, CloudReporter.today())
        putInt("seenToday", used.seen)
        putDouble("screenTimeTodayMs", used.screenTimeMs.toDouble())
      })
      putBoolean("pinSet", ChildModeLock.hasPin(context))
      putBoolean("recoveryCodeSet", ChildModeLock.hasRecoveryCode(context))
      putBoolean("accessibilityEnabled", ShortsAccessibilityService.isEnabled(context))
      putBoolean("usageAccessEnabled", ScreenTime.hasAccess(context))
      putBoolean("serviceRunning", ShortsAccessibilityService.isConnected)
      putString("accessibilityShortcut", AccessibilityShortcut.state(context))
      putBoolean("notificationAllowed", ChildModeNotification.isAllowed(context))
      putString("quickSettingsButton", ChildModeTile.state(context))
      putArray(
          "allowedApps",
          Arguments.createArray().apply { state.allowedApps.sorted().forEach(::pushString) },
      )
      putInt("seenToday", today.seen)
      putDouble("screenTimeTodayMs", today.screenTimeMs.toDouble())
      putDouble("waitMs", limit.remainingMs(ChildModeLock.now(context)).toDouble())
      putInt("triesLeft", limit.triesLeft)
      putInt("unsentSessions", state.sessions.count { !it.isSent })
      putBoolean("dataLost", state.dataLost)
      putArray("sessions", array(listOfNotNull(state.running ?: state.lastEnded), ::putSession))
    }
  }

  private fun putSession(map: WritableMap, session: Session) {
    val total = session.total()
    val apps =
        session.apps.values
            .flatten()
            .groupBy(AppTime::packageName)
            .map { (_, days) -> days.last().copy(ms = days.sumOf(AppTime::ms)) }
            .sortedByDescending(AppTime::ms)
    map.putString("id", session.id)
    map.putString("childId", session.childId)
    map.putString("childName", session.childName)
    map.putDouble("startedAtMs", session.startedAtMs.toDouble())
    map.putDouble("endedAtMs", (session.endedAtMs ?: 0L).toDouble())
    map.putString("endedBy", session.endedBy?.name?.lowercase() ?: "")
    map.putInt("seen", total.seen)
    map.putInt("hidden", total.hidden)
    map.putDouble("screenTimeMs", total.screenTimeMs.toDouble())
    map.putBoolean("sent", session.isSent)
    map.putArray("apps", array(apps) {
      putString("packageName", it.packageName)
      putString("name", it.name)
      putDouble("ms", it.ms.toDouble())
    })
    map.putArray("gaps", array(session.gaps) {
      putString("kind", it.kind.name.lowercase())
      putDouble("fromMs", it.fromMs.toDouble())
      putDouble("toMs", (it.toMs ?: 0L).toDouble())
    })
  }

  private fun <T> array(items: List<T>, put: WritableMap.(T) -> Unit): WritableArray =
      Arguments.createArray().apply {
        items.forEach { item -> pushMap(Arguments.createMap().apply { put(item) }) }
      }

  private fun startSettings(intent: Intent) {
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      reactApplicationContext.startActivity(intent)
    } catch (ignored: RuntimeException) {
      // Some phones lack a settings screen; fall back to general settings.
      reactApplicationContext.startActivity(
          Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }
  }

  companion object {
    const val NAME = NativeProtectionSpec.NAME
    private const val NO_ANSWER = "no_answer"
    private const val FAILED = "failed"
    private const val CHILD_MODE_RUNNING = "child_mode_running"

    /** One after the other, so two tries of the PIN cannot overlap. */
    private val executor = Executors.newSingleThreadExecutor()
  }
}
