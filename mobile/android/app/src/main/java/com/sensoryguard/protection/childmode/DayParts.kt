package com.sensoryguard.protection.childmode

/** The part of a session that falls on one date. */
data class DayPart(val day: String, val fromMs: Long, val toMs: Long)

object DayParts {
  /**
   * Splits a session at midnight, newest day first, for at most [maxDays] days.
   * Calendar questions are left to the caller: they depend on the phone.
   */
  fun of(
      startMs: Long,
      endMs: Long,
      maxDays: Int,
      startOfDay: (Long) -> Long,
      dayOf: (Long) -> String,
  ): List<DayPart> {
    val parts = mutableListOf<DayPart>()
    var end = endMs
    while (end > startMs && parts.size < maxDays) {
      val from = maxOf(startMs, startOfDay(end - 1))
      parts += DayPart(dayOf(from), from, end)
      end = from
    }
    return parts
  }
}
