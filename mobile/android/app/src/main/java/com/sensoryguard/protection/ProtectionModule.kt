package com.sensoryguard.protection

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap

/**
 * JavaScript bridge for child-mode protection (TurboModule).
 * The interface is generated from src/native/NativeProtection.ts.
 */
class ProtectionModule(reactContext: ReactApplicationContext) :
    NativeProtectionSpec(reactContext) {

  override fun getStatus(promise: Promise) {
    val context = reactApplicationContext
    val (seenToday, hiddenToday) = ProtectionStore.todayCounts(context, CloudReporter.today())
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
  }
}
