package com.sensoryguard.protection.childmode

import com.sensoryguard.protection.childmode.AppRules.Verdict
import com.sensoryguard.protection.childmode.CoverPlan.Reason
import org.junit.Assert.assertEquals
import org.junit.Test

class WindowRulesTest {
  private val screen = Box(0, 0, 1080, 2400)
  private val upper = Box(0, 0, 1080, 1190)
  private val lower = Box(0, 1210, 1080, 2400)
  private val corner = Box(600, 1800, 1040, 2050)
  private val wholeScreen = CoverPlan.Cover(Reason.LOCKED_APP, null)

  private fun window(
      verdict: Verdict,
      box: Box = screen,
      inUse: Boolean = true,
      isApp: Boolean = true,
      id: Int = 1,
  ) = SeenWindow(id, verdict, isHome = false, isApp, inUse, box)

  private fun home(inUse: Boolean = true) =
      SeenWindow(9, Verdict.ESSENTIAL, isHome = true, isApp = true, inUse, screen)

  private fun plan(
      vararg windows: SeenWindow,
      timeUp: Boolean = false,
      inCall: Boolean = false,
      keyguard: Boolean = false,
      ignored: Set<Int> = emptySet(),
  ) = WindowRules.plan(windows.toList(), screen, timeUp, inCall, keyguard, ignored)

  @Test
  fun `a locked app is covered, other screens are not`() {
    assertEquals(wholeScreen, plan(window(Verdict.LOCKED)))
    listOf(Verdict.ALLOWED, Verdict.ESSENTIAL, Verdict.UNKNOWN).forEach {
      assertEquals(CoverPlan.Nothing, plan(window(it)))
    }
    assertEquals(CoverPlan.Nothing, plan(home()))
  }

  @Test
  fun `split screen is covered whichever half is used`() {
    assertEquals(
        wholeScreen,
        plan(window(Verdict.ALLOWED, upper), window(Verdict.LOCKED, lower, inUse = false)),
    )
    assertEquals(
        wholeScreen,
        plan(window(Verdict.LOCKED, upper), window(Verdict.ALLOWED, lower, inUse = false)),
    )
  }

  @Test
  fun `a floating locked app covers everything, but on the home screen only itself`() {
    val floating = window(Verdict.LOCKED, corner, inUse = false)
    assertEquals(wholeScreen, plan(window(Verdict.ALLOWED), floating))
    assertEquals(CoverPlan.Cover(Reason.LOCKED_APP, corner), plan(home(), floating))
    assertEquals(
        CoverPlan.Cover(Reason.LOCKED_APP, corner),
        plan(home(inUse = false), floating.copy(inUse = true)),
    )
  }

  @Test
  fun `an app that is closing does not bring the cover back`() {
    assertEquals(CoverPlan.Nothing, plan(home(), window(Verdict.LOCKED, inUse = false)))
    // Still in use: not at the home screen yet.
    assertEquals(wholeScreen, plan(home(inUse = false), window(Verdict.LOCKED)))
  }

  @Test
  fun `when screen time is up, allowed apps are covered and calls are not`() {
    val up = CoverPlan.Cover(Reason.SCREEN_TIME, null)
    assertEquals(up, plan(window(Verdict.ALLOWED), timeUp = true))
    assertEquals(wholeScreen, plan(window(Verdict.ALLOWED, upper), window(Verdict.LOCKED, lower), timeUp = true))
    listOf(Verdict.ESSENTIAL, Verdict.UNKNOWN).forEach {
      assertEquals(CoverPlan.Nothing, plan(window(it), timeUp = true))
    }
    assertEquals(CoverPlan.Nothing, plan(home(), timeUp = true))
    assertEquals(
        CoverPlan.Cover(Reason.SCREEN_TIME, corner),
        plan(home(), window(Verdict.ALLOWED, corner, inUse = false), timeUp = true),
    )
  }

  @Test
  fun `during a phone call nothing is covered`() {
    assertEquals(CoverPlan.Nothing, plan(window(Verdict.ESSENTIAL), inCall = true))
    assertEquals(CoverPlan.GoHome, plan(window(Verdict.LOCKED), inCall = true))
    assertEquals(CoverPlan.GoHome, plan(window(Verdict.ALLOWED), inCall = true, timeUp = true))
    // A small window stays after going home: do not go home again and again.
    assertEquals(
        CoverPlan.Nothing,
        plan(home(), window(Verdict.LOCKED, corner), inCall = true),
    )
    assertEquals(
        CoverPlan.Nothing,
        plan(window(Verdict.ESSENTIAL), window(Verdict.LOCKED, corner, inUse = false), inCall = true),
    )
  }

  @Test
  fun `the lock screen is free, and no report changes nothing`() {
    assertEquals(CoverPlan.Nothing, plan(keyguard = true))
    assertEquals(CoverPlan.Keep, plan())
  }

  @Test
  fun `an assistant on top is covered while it is used, but never for good`() {
    val assistant = window(Verdict.LOCKED, isApp = false, id = 7)
    assertEquals(wholeScreen, plan(window(Verdict.ALLOWED, id = 2, inUse = false), assistant))
    assertEquals(wholeScreen, plan(assistant))
    assertEquals(CoverPlan.Nothing, plan(home(), assistant.copy(inUse = false)))
    assertEquals(CoverPlan.Nothing, plan(home(), assistant, ignored = setOf(7)))
    // An app itself can never be let go like that.
    assertEquals(wholeScreen, plan(window(Verdict.LOCKED, id = 7), ignored = setOf(7)))
  }
}
