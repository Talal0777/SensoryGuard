package com.sensoryguard.protection.childmode

import org.json.JSONArray
import org.json.JSONObject

/** Shorts and screen time of one child on one day. */
data class DailyUse(val seen: Int = 0, val hidden: Int = 0, val screenTimeMs: Long = 0L) {
  operator fun plus(other: DailyUse) =
      DailyUse(seen + other.seen, hidden + other.hidden, screenTimeMs + other.screenTimeMs)
}

/** The parent's daily limits. They count for all of a child's phones together. */
object Limits {
  /** True if the Short that is number [seen] today is one too many. */
  fun isOverShorts(seen: Int, limit: Int): Boolean = limit in 1 until seen

  fun isScreenTimeUp(usedMs: Long, limitMinutes: Int): Boolean =
      limitMinutes > 0 && usedMs >= limitMinutes * 60_000L

  /** "45 min", "1 hour", "2 h 30 min". */
  fun format(minutes: Int): String {
    val hours = minutes / 60
    val rest = minutes % 60
    return when {
      hours == 0 -> "$rest min"
      rest == 0 -> if (hours == 1) "1 hour" else "$hours hours"
      else -> "$hours h $rest min"
    }
  }
}

/**
 * What a child used on other phones, by day, as the database last said
 * ("other_phones"). A day it did not mention counts as nothing, so numbers
 * from yesterday are never used for today.
 */
data class OtherPhones(private val days: Map<String, DailyUse> = emptyMap()) {
  fun on(day: String): DailyUse = days[day] ?: DailyUse()

  fun toJson(): JSONArray {
    val json = JSONArray()
    days.forEach { (day, use) ->
      json.put(
          JSONObject()
              .put("day", day)
              .put("seen", use.seen)
              .put("hidden", use.hidden)
              .put("screen_time_ms", use.screenTimeMs),
      )
    }
    return json
  }

  companion object {
    /** Reads the database's answer. Older databases do not send this: null. */
    fun fromJson(json: JSONArray?): OtherPhones {
      if (json == null) return OtherPhones()
      val days = LinkedHashMap<String, DailyUse>()
      for (i in 0 until json.length()) {
        val entry = json.optJSONObject(i) ?: continue
        val day = entry.optString("day")
        if (day.isEmpty()) continue
        days[day] =
            DailyUse(
                entry.optInt("seen").coerceAtLeast(0),
                entry.optInt("hidden").coerceAtLeast(0),
                entry.optLong("screen_time_ms").coerceAtLeast(0L),
            )
      }
      return OtherPhones(days)
    }
  }
}
