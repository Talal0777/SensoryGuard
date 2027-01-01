package com.sensoryguard.protection.childmode

/** A rectangle on the screen, in pixels. */
data class Box(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  val area: Long
    get() = (right - left).coerceAtLeast(0).toLong() * (bottom - top).coerceAtLeast(0)
}

/** A window on the screen, as Android describes it to the service. */
data class SeenWindow(
    val id: Int,
    val verdict: AppRules.Verdict,
    val isHome: Boolean,
    /** An app's own window. Otherwise one on top: an assistant or a bubble. */
    val isApp: Boolean,
    /** The child is using this one. */
    val inUse: Boolean,
    val box: Box,
)

/** What should be covered now. */
sealed interface CoverPlan {
  data object Nothing : CoverPlan

  /** Leave it as it is: Android does not say what is on the screen. */
  data object Keep : CoverPlan

  /** [box] null = the whole screen. */
  data class Cover(val reason: Reason, val box: Box?) : CoverPlan

  /** The same, but a phone call is going on: go home and cover nothing. */
  data object GoHome : CoverPlan

  enum class Reason {
    LOCKED_APP,
    SCREEN_TIME,
  }
}

/**
 * Decides from the windows on the screen what to cover. It looks at the screen
 * only and remembers nothing, so it cannot get stuck: as soon as the home
 * screen is there, the cover goes away.
 */
object WindowRules {
  /** A window this large hides the home screen. */
  private const val FULL_SCREEN_SHARE = 0.85

  /**
   * @param screenTimeUp the limit is used up: allowed apps are covered too
   * @param inCall a phone call rings or is going on
   * @param keyguard the lock screen is showing
   * @param ignored windows on top that stayed after going home. Covering them
   *   for good could make the phone useless, so they are let go.
   */
  fun plan(
      windows: List<SeenWindow>,
      screen: Box,
      screenTimeUp: Boolean,
      inCall: Boolean,
      keyguard: Boolean,
      ignored: Set<Int> = emptySet(),
  ): CoverPlan {
    if (windows.none { it.isApp }) {
      return if (keyguard) CoverPlan.Nothing else topOnly(windows, screen, inCall, ignored)
    }
    val locked = lockedOnes(windows, ignored)
    val timeUp =
        if (screenTimeUp) windows.filter { it.isApp && it.verdict == AppRules.Verdict.ALLOWED }
        else emptyList()
    val reason =
        if (locked.isNotEmpty()) CoverPlan.Reason.LOCKED_APP else CoverPlan.Reason.SCREEN_TIME
    return cover(reason, locked.ifEmpty { timeUp }, windows.any { it.isHome }, screen, inCall)
  }

  /** No app is reported: between two apps, or Android reports nothing. */
  private fun topOnly(
      windows: List<SeenWindow>,
      screen: Box,
      inCall: Boolean,
      ignored: Set<Int>,
  ): CoverPlan {
    val locked = lockedOnes(windows, ignored)
    if (locked.isEmpty()) return CoverPlan.Keep
    return cover(CoverPlan.Reason.LOCKED_APP, locked, home = false, screen, inCall)
  }

  /** A window on top may be a filter that is always there: only if it is used. */
  private fun lockedOnes(windows: List<SeenWindow>, ignored: Set<Int>): List<SeenWindow> =
      windows.filter {
        it.verdict == AppRules.Verdict.LOCKED && (it.isApp || (it.inUse && it.id !in ignored))
      }

  private fun cover(
      reason: CoverPlan.Reason,
      windows: List<SeenWindow>,
      home: Boolean,
      screen: Box,
      inCall: Boolean,
  ): CoverPlan {
    if (windows.isEmpty()) return CoverPlan.Nothing
    val (large, small) = windows.partition { it.box.area >= screen.area * FULL_SCREEN_SHARE }
    // With the home screen there, a large window that is not in use is an app
    // that is just closing. A small one floats: only that part is covered, so
    // the home screen stays free.
    val full = if (home) large.any { it.inUse } else true
    return when {
      inCall -> if (full && windows.any { it.inUse }) CoverPlan.GoHome else CoverPlan.Nothing
      full -> CoverPlan.Cover(reason, null)
      small.isNotEmpty() -> CoverPlan.Cover(reason, around(small.map(SeenWindow::box)))
      else -> CoverPlan.Nothing
    }
  }

  private fun around(boxes: List<Box>) =
      Box(
          boxes.minOf(Box::left),
          boxes.minOf(Box::top),
          boxes.maxOf(Box::right),
          boxes.maxOf(Box::bottom),
      )
}
