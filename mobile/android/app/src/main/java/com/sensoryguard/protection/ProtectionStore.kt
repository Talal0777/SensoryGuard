package com.sensoryguard.protection

import android.content.Context

/**
 * Small persistent state shared by the accessibility service and the
 * JavaScript bridge: test mode and the "Shorts detected" counter.
 */
object ProtectionStore {
  private const val PREFS = "sensoryguard_protection"
  private const val KEY_TEST_MODE = "testMode"
  private const val KEY_SHORTS = "shortsDetected"
  private const val KEY_LAST_SHORT = "lastShortAtMs"
  private const val KEY_DEBUG = "debugInfo"

  private fun prefs(context: Context) =
      context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun isTestMode(context: Context): Boolean = prefs(context).getBoolean(KEY_TEST_MODE, false)

  fun setTestMode(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_TEST_MODE, enabled).apply()
  }

  fun shortsDetected(context: Context): Int = prefs(context).getInt(KEY_SHORTS, 0)

  fun lastShortAtMs(context: Context): Long = prefs(context).getLong(KEY_LAST_SHORT, 0L)

  fun recordShort(context: Context) {
    val p = prefs(context)
    p.edit()
        .putInt(KEY_SHORTS, p.getInt(KEY_SHORTS, 0) + 1)
        .putLong(KEY_LAST_SHORT, System.currentTimeMillis())
        .apply()
  }

  /** Last thing the service saw, shown under "Details" to help tuning. */
  fun debugInfo(context: Context): String = prefs(context).getString(KEY_DEBUG, "") ?: ""

  fun setDebugInfo(context: Context, info: String) {
    prefs(context).edit().putString(KEY_DEBUG, info).apply()
  }

  fun resetCounter(context: Context) {
    prefs(context).edit().putInt(KEY_SHORTS, 0).putLong(KEY_LAST_SHORT, 0L).apply()
  }
}
