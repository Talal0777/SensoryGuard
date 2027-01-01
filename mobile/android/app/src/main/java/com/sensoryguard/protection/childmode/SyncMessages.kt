package com.sensoryguard.protection.childmode

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

/** What a shared phone and the database say to each other (sync_shared_phone). */
object SyncMessages {

  fun request(state: ChildModeState, protectionOn: Boolean?): JSONObject {
    val request = JSONObject().putOpt("p_protection_on", protectionOn)
    val batch = state.batch ?: return request
    val sessions = JSONArray()
    // Shorts are as they were when the batch was made; the rest is the latest.
    state.sessions
        .filter { it.id in batch.sessions }
        .forEach { sessions.put(sessionJson(it, batch.sessions.getValue(it.id).counts)) }
    return request.put("p_batch_id", batch.id).put("p_sessions", sessions)
  }

  private fun sessionJson(session: Session, counts: Map<String, DailyUse>): JSONObject {
    val days = JSONArray()
    (session.days.keys + counts.keys).sorted().forEach { day ->
      val apps = JSONArray()
      session.apps[day]?.forEach {
        apps.put(JSONObject().put("package", it.packageName).put("name", it.name).put("ms", it.ms))
      }
      days.put(
          JSONObject()
              .put("day", day)
              .put("seen", counts[day]?.seen ?: 0)
              .put("hidden", counts[day]?.hidden ?: 0)
              .put("total_ms", session.days[day]?.screenTimeMs ?: 0L)
              .put("apps", apps),
      )
    }
    return JSONObject()
        .put("id", session.id)
        .put("child_id", session.childId)
        .put("started_at", time(session.startedAtMs))
        .put("ended_at", session.endedAtMs?.let(::time) ?: JSONObject.NULL)
        .put("unprotected_ms", session.unprotectedMs())
        .put("days", days)
  }

  private fun time(ms: Long): String =
      SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
          .apply { timeZone = TimeZone.getTimeZone("UTC") }
          .format(Date(ms))

  /** The parent's children, from the answer of either function. */
  fun children(reply: JSONObject): List<Child> {
    val children = reply.getJSONArray("children")
    return (0 until children.length()).map { i ->
      val child = children.getJSONObject(i)
      Child(
          child.getString("child_id"),
          child.getString("child_name"),
          child.optBoolean("demo_mode"),
          child.optInt("daily_limit").coerceAtLeast(0),
          child.optInt("screen_time_limit").coerceAtLeast(0),
          OtherPhones.fromJson(child.optJSONArray("other_phones")),
      )
    }
  }

  /** The sessions that were not saved: id -> reason. */
  fun rejected(reply: JSONObject): Map<String, String> {
    val rejected = reply.optJSONArray("rejected") ?: return emptyMap()
    return (0 until rejected.length())
        .mapNotNull(rejected::optJSONObject)
        .associate { it.optString("id") to it.optString("reason") }
  }
}

/** Waits longer after each failure, so a dead connection costs little battery. */
object Backoff {
  private const val FIRST_MS = 60_000L
  private const val LONGEST_MS = 5 * 60_000L

  fun delayMs(failures: Int): Long =
      if (failures <= 0) 0L
      else (FIRST_MS shl (failures - 1).coerceAtMost(10)).coerceAtMost(LONGEST_MS)
}
