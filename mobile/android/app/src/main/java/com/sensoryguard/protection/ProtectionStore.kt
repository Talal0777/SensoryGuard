package com.sensoryguard.protection

import android.content.Context
import com.sensoryguard.protection.childmode.DailyUse
import com.sensoryguard.protection.childmode.OtherPhones
import java.util.UUID
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Small persistent state shared by the protection service, the device admin
 * receiver and the JavaScript bridge:
 *   - which child this phone is linked to
 *   - the parent's controls (demo mode, daily Shorts and screen time limits)
 *   - today's Shorts counts on this phone
 *   - daily counts that the server does not have yet
 */
object ProtectionStore {
  private const val PREFS = "sensoryguard_protection"

  private fun prefs(context: Context) =
      context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  // ----------------------------------------------------------- parent link

  /** The child this phone is linked to. */
  data class Link(val childId: String, val childName: String)

  fun link(context: Context): Link? {
    val p = prefs(context)
    val childId = p.getString(KEY_CHILD, null) ?: return null
    return Link(childId, p.getString(KEY_CHILD_NAME, null) ?: "")
  }

  /**
   * Saves the link; null means "not linked". Linking to another child clears
   * everything that belonged to the old link. Returns true if it did.
   */
  @Synchronized
  fun setLink(context: Context, link: Link?): Boolean {
    val current = link(context)
    if (current == link) return false
    val edit = prefs(context).edit()
    if (link == null) {
      edit.remove(KEY_CHILD).remove(KEY_CHILD_NAME)
    } else {
      edit.putString(KEY_CHILD, link.childId).putString(KEY_CHILD_NAME, link.childName)
    }
    val otherChild = current?.childId != link?.childId
    if (otherChild) {
      edit
          .putBoolean(KEY_DEMO_MODE, false)
          .putInt(KEY_DAILY_LIMIT, 0)
          .putInt(KEY_SCREEN_TIME_LIMIT, 0)
          .putLong(KEY_SETTINGS_AT, 0L)
          .remove(KEY_SCREEN_TIME_DAY)
          .remove(KEY_PENDING)
          .remove(KEY_BATCH)
          .remove(KEY_OTHER_PHONES)
    }
    edit.apply()
    return otherChild
  }

  // ------------------------------------------------------ parent's controls

  /** Demo mode: the parent asked to cover every Short (to show how it works). */
  fun isDemoMode(context: Context): Boolean = prefs(context).getBoolean(KEY_DEMO_MODE, false)

  /** Shorts allowed per day; 0 means no limit. */
  fun dailyLimit(context: Context): Int = prefs(context).getInt(KEY_DAILY_LIMIT, 0)

  /** Screen time allowed per day, in minutes; 0 means no limit. */
  fun screenTimeLimitMinutes(context: Context): Int =
      prefs(context).getInt(KEY_SCREEN_TIME_LIMIT, 0)

  /** When the controls were last read from the server (ms since epoch), 0 if never. */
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

  /**
   * What the child used on [day] on a parent's phone in child mode, as last
   * read from the server. The daily limits count for all phones together.
   */
  fun onOtherPhones(context: Context, day: String): DailyUse {
    val saved = prefs(context).getString(KEY_OTHER_PHONES, null) ?: return DailyUse()
    return try {
      OtherPhones.fromJson(JSONArray(saved)).on(day)
    } catch (ignored: JSONException) {
      DailyUse()
    }
  }

  fun setOtherPhones(context: Context, otherPhones: OtherPhones) {
    prefs(context).edit().putString(KEY_OTHER_PHONES, otherPhones.toJson().toString()).apply()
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

  /** Counts per day: day -> (seen, hidden). */
  private fun readCounts(raw: String?): Map<String, Pair<Int, Int>> {
    if (raw == null) return emptyMap()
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

  private fun writeCounts(counts: Map<String, Pair<Int, Int>>): JSONObject {
    val json = JSONObject()
    counts.forEach { (day, pair) -> json.put(day, JSONArray().put(pair.first).put(pair.second)) }
    return json
  }

  /** Adds to the counts that wait to be sent. */
  @Synchronized
  fun addPending(context: Context, day: String, seen: Int, hidden: Int) {
    val counts = readCounts(prefs(context).getString(KEY_PENDING, null)).toSortedMap()
    val (oldSeen, oldHidden) = counts[day] ?: Pair(0, 0)
    counts[day] = Pair(oldSeen + seen, oldHidden + hidden)
    // Keep at most a month of unsent days.
    while (counts.size > MAX_PENDING_DAYS) counts.remove(counts.firstKey())
    prefs(context).edit().putString(KEY_PENDING, writeCounts(counts).toString()).apply()
  }

  /** Counts on their way to the server. The id stays the same on a repeat. */
  class Batch(val id: String, val counts: Map<String, Pair<Int, Int>>)

  /**
   * The batch to send now: the one that has had no answer yet, or else a new
   * one with everything that waits. Null if there is nothing to send.
   */
  @Synchronized
  fun nextBatch(context: Context): Batch? {
    val p = prefs(context)
    p.getString(KEY_BATCH, null)?.let { saved ->
      val (id, counts) = saved.split(' ', limit = 2)
      return Batch(id, readCounts(counts))
    }
    val waiting = p.getString(KEY_PENDING, null)
    val counts = readCounts(waiting)
    if (counts.isEmpty()) return null
    val id = UUID.randomUUID().toString()
    // On disk before it is sent, so a restart repeats it with the same id.
    p.edit().putString(KEY_BATCH, "$id $waiting").remove(KEY_PENDING).commit()
    return Batch(id, counts)
  }

  /** The server has this batch. */
  @Synchronized
  fun batchDone(context: Context, id: String) {
    val p = prefs(context)
    if (p.getString(KEY_BATCH, null)?.startsWith(id) == true) {
      p.edit().remove(KEY_BATCH).commit()
    }
  }

  private const val KEY_CHILD = "linkedChildId"
  private const val KEY_CHILD_NAME = "linkedChildName"
  private const val KEY_DEMO_MODE = "demoMode"
  private const val KEY_DAILY_LIMIT = "dailyLimit"
  private const val KEY_SCREEN_TIME_LIMIT = "screenTimeLimit"
  private const val KEY_SCREEN_TIME_DAY = "screenTimeReportedDay"
  private const val KEY_OTHER_PHONES = "otherPhones"
  private const val KEY_SETTINGS_AT = "settingsFetchedAt"
  private const val KEY_COUNT_DAY = "countDay"
  private const val KEY_SEEN_TODAY = "seenToday"
  private const val KEY_HIDDEN_TODAY = "hiddenToday"
  private const val KEY_LAST_SHORT = "lastShortAtMs"
  private const val KEY_DEBUG = "debugInfo"
  private const val KEY_PENDING = "waitingCounts"
  private const val KEY_BATCH = "sentCounts"
  private const val MAX_PENDING_DAYS = 31
  const val MAX_DAILY_LIMIT = 1000
  const val MINUTES_PER_DAY = 1440
}
