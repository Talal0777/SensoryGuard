package com.sensoryguard.protection.childmode

import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import com.sensoryguard.protection.ShortsAccessibilityService

/**
 * Android's shortcut (both volume keys, or a button) that switches SensoryGuard
 * off in a second, without the settings that child mode locks.
 */
internal object AccessibilityShortcut {
  /** Android's own names for its settings: volume keys, button, quick settings. */
  private val SETTINGS =
      listOf(
          "accessibility_shortcut_target_service",
          "accessibility_button_targets",
          "accessibility_qs_targets",
      )

  /** "on", "off", or "unknown" if this phone does not say. */
  fun state(context: Context): String {
    val service = ComponentName(context, ShortsAccessibilityService::class.java)
    val answers =
        SETTINGS.map { setting ->
          try {
            val targets = Settings.Secure.getString(context.contentResolver, setting)
            names(targets, service.flattenToString(), service.flattenToShortString())
          } catch (ignored: SecurityException) {
            null // This version of Android keeps it to itself.
          }
        }
    return when {
      answers.any { it == true } -> "on"
      answers.any { it == null } -> "unknown"
      else -> "off"
    }
  }

  /** True if the list [targets] ("a/b:c/d") has one of the [names]. */
  fun names(targets: String?, vararg names: String): Boolean =
      targets.orEmpty().split(':').any { it in names }
}
