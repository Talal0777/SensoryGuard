package com.sensoryguard.protection

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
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

  private val handler = Handler(Looper.getMainLooper())

  override fun getStatus(promise: Promise) {
    val context = reactApplicationContext
    val status =
        Arguments.createMap().apply {
          putBoolean("accessibilityEnabled", isAccessibilityEnabled(context))
          putBoolean("testMode", ProtectionStore.isTestMode(context))
          putInt("shortsDetected", ProtectionStore.shortsDetected(context))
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

  override fun setTestMode(enabled: Boolean) {
    ProtectionStore.setTestMode(reactApplicationContext, enabled)
  }

  override fun showTestOverlay(delayMs: Double) {
    handler.postDelayed(
        { ShortsAccessibilityService.instance?.showTestOverlay() },
        delayMs.toLong().coerceIn(0L, 60_000L),
    )
  }

  override fun resetCounter() {
    ProtectionStore.resetCounter(reactApplicationContext)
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
