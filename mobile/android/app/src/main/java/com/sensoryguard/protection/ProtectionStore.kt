package com.sensoryguard.protection

import android.content.Context
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Small persistent state shared by the protection service, the device admin
 * receiver and the JavaScript bridge:
 *   - which child this phone is linked to
 *   - the parent's controls (demo mode, daily Shorts and screen time limits)
 *   - today's Shorts counts on this phone
 *   - daily counts not yet sent to the parent
 */
object ProtectionStore {
  private const val PREFS = "sensoryguard_protection"

  private fun prefs(context: Context) =
      context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  // ----------------------------------------------------------- parent link

  /** Which child profile this phone is linked to (set by the app). */
  data class Link(val familyId: String, val childId: String)

  fun link(context: Context): Link? {
    val p = prefs(context)
    val familyId = p.getString(KEY_FAMILY, "") ?: ""
    val childId = p.getString(KEY_CHILD, "") ?: ""
    return if (familyId.isEmpty() || childId.isEmpty()) null else Link(familyId, childId)
  }

  /**
   * Saves the link; empty ids mean "not linked". Switching to another link
   * clears everything that belonged to the old one.
   */
  fun setLink(context: Context, familyId: String, childId: String) {
    val current = link(context)
    if (current?.familyId == familyId && current.childId == childId) return
    if (current == null && familyId.isEmpty() && childId.isEmpty()) return
    prefs(context)
        .edit()
        .putString(KEY_FAMILY, familyId)
        .putString(KEY_CHILD, childId)
        .putInt(KEY_REPORTED_ON, REPORTED_UNKNOWN)
        .putBoolean(KEY_DEMO_MODE, false)
        .putInt(KEY_DAILY_LIMIT, 0)
        .putInt(KEY_SCREEN_TIME_LIMIT, 0)
        .putLong(KEY_SETTINGS_AT, 0L)
        .remove(KEY_SCREEN_TIME_DAY)
        .remove(KEY_PENDING)
        .apply()
  }

  /** The protection state last sent to the parent: true, false or null (never). */
  fun reportedProtection(context: Context): Boolean? =
      when (prefs(context).getInt(KEY_REPORTED_ON, REPORTED_UNKNOWN)) {
        1 -> true
        0 -> false
        else -> null
      }

  fun setReportedProtection(context: Context, on: Boolean) {
    prefs(context).edit().putInt(KEY_REPORTED_ON, if (on) 1 else 0).apply()
  }

  // ------------------------------------------------------ parent's controls

  /** Demo mode: the parent asked to cover every Short (to show how it works). */
  fun isDemoMode(context: Context): Boolean = prefs(context).getBoolean(KEY_DEMO_MODE, false)

  /** Shorts allowed per day; 0 means no limit. */
  fun dailyLimit(context: Context): Int = prefs(context).getInt(KEY_DAILY_LIMIT, 0)

  /** Screen time allowed per day, in minutes; 0 means no limit. */
  fun screenTimeLimitMinutes(context: Context): Int =
      prefs(context).getInt(KEY_SCREEN_TIME_LIMIT, 0)

  /** When the controls were last read from Firebase (ms since epoch), 0 if never. */
  fun settingsFetchedAtMs(context: Context): Long = prefs(context).getLong(KEY_SETTINGS_AT, 0L)

  fun setParentSettings(
      context: Context,
      demoMode: Boolean,
      dailyLimit: Int,
      screenTimeLimitMinutes: Int,
  ) {
    prefs(context)
        .edit()
        .putBoolean(KEY_DEMO_MODE, demoMode)
        .putInt(KEY_DAILY_LIMIT, dailyLimit.coerceIn(0, MAX_DAILY_LIMIT))
        .putInt(KEY_SCREEN_TIME_LIMIT, screenTimeLimitMinutes.coerceIn(0, MINUTES_PER_DAY))
        .putLong(KEY_SETTINGS_AT, System.currentTimeMillis())
        .apply()
  }

  // ----------------------------------------------------- today on this phone

  /** Today's counts on this phone: (seen, hidden). */
  @Synchronized
  fun todayCounts(context: Context, day: String): Pair<Int, Int> {
    val p = prefs(context)
    if (p.getString(KEY_COUNT_DAY, "") != day) return Pair(0, 0)
    return Pair(p.getInt(KEY_SEEN_TODAY, 0), p.getInt(KEY_HIDDEN_TODAY, 0))
  }

  /** Adds one Short to today's count and returns the new number seen today. */
  @Synchronized
  fun recordShort(context: Context, day: String): Int {
    val (seen, hidden) = todayCounts(context, day)
    prefs(context)
        .edit()
        .putString(KEY_COUNT_DAY, day)
        .putInt(KEY_SEEN_TODAY, seen + 1)
        .putInt(KEY_HIDDEN_TODAY, hidden)
        .putLong(KEY_LAST_SHORT, System.currentTimeMillis())
        .apply()
    return seen + 1
  }

  /** Adds one covered Short to today's count. */
  @Synchronized
  fun recordHidden(context: Context, day: String) {
    val (seen, hidden) = todayCounts(context, day)
    prefs(context)
        .edit()
        .putString(KEY_COUNT_DAY, day)
        .putInt(KEY_SEEN_TODAY, seen)
        .putInt(KEY_HIDDEN_TODAY, hidden + 1)
        .apply()
  }

  /** When the last Short was seen (ms since epoch), 0 if never. */
  fun lastShortAtMs(context: Context): Long = prefs(context).getLong(KEY_LAST_SHORT, 0L)

  /** Last thing the service saw, for troubleshooting in development builds. */
  fun debugInfo(context: Context): String = prefs(context).getString(KEY_DEBUG, "") ?: ""

  fun setDebugInfo(context: Context, info: String) {
    prefs(context).edit().putString(KEY_DEBUG, info).apply()
  }

  /** The last day whose screen time was sent to the parent, or null. */
  fun screenTimeReportedDay(context: Context): String? =
      prefs(context).getString(KEY_SCREEN_TIME_DAY, null)

  fun setScreenTimeReportedDay(context: Context, day: String) {
    prefs(context).edit().putString(KEY_SCREEN_TIME_DAY, day).apply()
  }

  // ------------------------------------------------- counts not yet uploaded

  /** Counts waiting to be sent, per day: day -> (seen, hidden). */
  @Synchronized
  fun pendingCounts(context: Context): Map<String, Pair<Int, Int>> {
    val raw = prefs(context).getString(KEY_PENDING, null) ?: return emptyMap()
    return try {
      val json = JSONObject(raw)
      json.keys().asSequence().associateWith { day ->
        val pair = json.getJSONArray(day)
        Pair(pair.getInt(0), pair.getInt(1))
      }
    } catch (ignored: JSONException) {
      emptyMap()
    }
  }

  /** Adds to a day's counts (negative values remove what was sent). */
  @Synchronized
  fun addPending(context: Context, day: String, seen: Int, hidden: Int) {
    val counts = pendingCounts(context).toMutableMap()
    val (oldSeen, oldHidden) = counts[day] ?: Pair(0, 0)
    val newSeen = (oldSeen + seen).coerceAtLeast(0)
    val newHidden = (oldHidden + hidden).coerceAtLeast(0)
    if (newSeen == 0 && newHidden == 0) counts.remove(day) else counts[day] = Pair(newSeen, newHidden)
    // Keep at most a month of unsent days.
    val kept = counts.keys.sorted().takeLast(MAX_PENDING_DAYS)
    val json = JSONObject()
    kept.forEach { key ->
      val (s, h) = counts.getValue(key)
      json.put(key, JSONArray().put(s).put(h))
    }
    prefs(context).edit().putString(KEY_PENDING, json.toString()).apply()
  }

  private const val KEY_FAMILY = "linkFamilyId"
  private const val KEY_CHILD = "linkChildId"
  private const val KEY_REPORTED_ON = "reportedProtection"
  private const val KEY_DEMO_MODE = "demoMode"
  private const val KEY_DAILY_LIMIT = "dailyLimit"
  private const val KEY_SCREEN_TIME_LIMIT = "screenTimeLimit"
  private const val KEY_SCREEN_TIME_DAY = "screenTimeReportedDay"
  private const val KEY_SETTINGS_AT = "settingsFetchedAt"
  private const val KEY_COUNT_DAY = "countDay"
  private const val KEY_SEEN_TODAY = "seenToday"
  private const val KEY_HIDDEN_TODAY = "hiddenToday"
  private const val KEY_LAST_SHORT = "lastShortAtMs"
  private const val KEY_DEBUG = "debugInfo"
  private const val KEY_PENDING = "pendingCounts"
  private const val REPORTED_UNKNOWN = -1
  private const val MAX_PENDING_DAYS = 31
  const val MAX_DAILY_LIMIT = 1000
  const val MINUTES_PER_DAY = 1440
}
