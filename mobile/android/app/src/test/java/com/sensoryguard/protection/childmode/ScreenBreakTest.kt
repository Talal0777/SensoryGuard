package com.sensoryguard.protection.childmode

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenBreakTest {
  private val second = 1_000L
  private val minute = 60 * second
  private val start = BootTime(3, 100 * minute)
  private fun later(ms: Long, boot: Int = 3) = BootTime(boot, start.elapsedMs + ms)

  @Test
  fun `asks after 15 minutes, and not after 14 minutes 59`() {
    val off = ScreenBreak(start).screenOff(start)
    assertFalse(off.isLong(later(14 * minute + 59 * second)))
    assertTrue(off.isLong(later(15 * minute)))
    assertTrue(off.isLong(later(600 * minute)))
  }

  @Test
  fun `using the phone for long is not a break`() {
    assertFalse(ScreenBreak(start).isLong(later(90 * minute)))
    val off = ScreenBreak(start).screenOff(later(90 * minute))
    assertFalse(off.isLong(later(91 * minute)))
  }

  @Test
  fun `a look at the lock screen does not end the break`() {
    val off = ScreenBreak(start).screenOff(start).screenOff(later(10 * minute))
    assertTrue(off.isLong(later(15 * minute)))
  }

  @Test
  fun `a restart always asks, even if the screen goes off before the unlock`() {
    val inUse = ScreenBreak(start)
    val restarted = BootTime(4, 2 * minute)
    assertTrue(inUse.isLong(restarted))
    assertTrue(inUse.screenOff(restarted).isLong(BootTime(4, 3 * minute)))
    // The count of starts can be missing (0): then the time since it tells.
    val unknown = ScreenBreak(BootTime(0, 100 * minute))
    assertTrue(unknown.isLong(BootTime(0, minute)))
  }

  @Test
  fun `waits for a call, an alarm and the lock screen, and comes back`() {
    fun next(showing: Boolean, locked: Boolean = false, busy: Boolean = false) =
        ReminderRules.next(due = true, showing, locked, busy)
    assertEquals(ReminderRules.Step.SHOW, next(showing = false))
    assertEquals(ReminderRules.Step.NOTHING, next(showing = true)) // never two
    assertEquals(ReminderRules.Step.HIDE, next(showing = true, busy = true))
    assertEquals(ReminderRules.Step.NOTHING, next(showing = false, busy = true))
    assertEquals(ReminderRules.Step.HIDE, next(showing = true, locked = true))
    assertEquals(ReminderRules.Step.NOTHING, next(showing = false, locked = true))
    assertEquals(ReminderRules.Step.SHOW, next(showing = false))
  }

  @Test
  fun `an answer takes it away`() {
    assertEquals(
        ReminderRules.Step.HIDE,
        ReminderRules.next(due = false, showing = true, locked = false, busy = false),
    )
  }
}
