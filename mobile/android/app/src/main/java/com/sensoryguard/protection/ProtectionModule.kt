package com.sensoryguard.protection

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext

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
          putBoolean("accessibilityEnabled", isAccessibilityEnabled(context))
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

  override fun setLink(familyId: String, childId: String) {
    ProtectionStore.setLink(reactApplicationContext, familyId, childId)
  }

  override fun sendHeartbeat() {
    // The app was opened: bring everything up to date straight away.
    CloudReporter.syncFullyNextTime()
    CloudReporter.heartbeat(reactApplicationContext)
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

    /** True if SensoryGuard's accessibility service is switched on. */
    fun isAccessibilityEnabled(context: Context): Boolean {
      val expected = ComponentName(context, ShortsAccessibilityService::class.java)
      val enabled =
          Settings.Secure.getString(
              context.contentResolver,
              Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
          ) ?: return false
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == expected }
    }
  }
}
