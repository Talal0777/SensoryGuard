package com.sensoryguard.protection.childmode

import org.junit.Assert.assertEquals
import org.junit.Test

class TryLimitTest {
  private val minute = 60_000L

  private fun wrong(times: Int, now: BootTime, from: TryLimit = TryLimit()): TryLimit =
      (1..times).fold(from) { limit, _ -> limit.countTry(now) }

  @Test
  fun `four wrong tries do not wait`() {
    val limit = wrong(4, BootTime(1, 1_000))
    assertEquals(0L, limit.remainingMs(BootTime(1, 1_000)))
    assertEquals(1, limit.triesLeft)
  }

  @Test
  fun `waits 1, 5 and then always 15 minutes`() {
    val now = BootTime(1, 1_000)
    var limit = TryLimit()
    val waits = (1..6).map {
      limit = wrong(5, now, limit)
      limit.remainingMs(now) / minute
    }
    assertEquals(listOf(1L, 5L, 15L, 15L, 15L, 15L), waits)
  }

  @Test
  fun `the wait runs out`() {
    val limit = wrong(5, BootTime(3, 10_000))
    assertEquals(1L, limit.remainingMs(BootTime(3, 10_000 + minute - 1)))
    assertEquals(0L, limit.remainingMs(BootTime(3, 10_000 + minute)))
    assertEquals(5, limit.triesLeft)
  }

  @Test
  fun `a restart does not shorten the wait`() {
    val limit = wrong(10, BootTime(3, 50 * minute))
    // 4 minutes waited, then restarted: it counts from the new start.
    assertEquals(1 * minute, limit.remainingMs(BootTime(3, 54 * minute)))
    assertEquals(5 * minute, limit.remainingMs(BootTime(4, 0)))
    assertEquals(3 * minute, limit.remainingMs(BootTime(4, 2 * minute)))
    assertEquals(0L, limit.remainingMs(BootTime(9, 5 * minute)))
  }

  @Test
  fun `the wait is never longer than it was`() {
    // The count of starts can be missing (0) on some phones.
    val limit = wrong(5, BootTime(0, 90 * minute))
    assertEquals(minute, limit.remainingMs(BootTime(0, 0)))
    assertEquals(0L, limit.remainingMs(BootTime(0, 2 * minute)))
  }
}
