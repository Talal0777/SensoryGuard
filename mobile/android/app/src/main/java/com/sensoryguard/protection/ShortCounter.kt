package com.sensoryguard.protection

/**
 * Decides when a new Short starts, from what the screen shows (a
 * "signature": the channel, title and music of the Short on screen) and from
 * swipes of the Shorts pager. It has no Android code, so it can be tested
 * on its own.
 *
 * Rules:
 *   - The first Short after Shorts opens is counted.
 *   - After that, a Short is counted when the screen shows a different Short
 *     after a swipe. Each swipe counts at most once.
 *   - Changes without a swipe (captions, likes, opening comments) are
 *     remembered but not counted.
 *   - If no signature can be read on this phone, each settled swipe is
 *     counted instead.
 */
class ShortCounter {
  private var lastSignature: String? = null
  private var lastSwipeAt = NEVER
  private var lastCountedSwipeAt = NEVER
  private var lastCountedAt = NEVER

  /** True once a Short's signature could be read in this Shorts session. */
  var recognised = false
    private set

  /** Shorts was opened (or opened again): the next Short is the first one. */
  fun startSession() {
    lastSignature = null
    lastSwipeAt = NEVER
    lastCountedSwipeAt = NEVER
    recognised = false
  }

  /** The Shorts pager scrolled at [nowMs]. */
  fun onSwipe(nowMs: Long) {
    lastSwipeAt = nowMs
  }

  /** The screen shows a Short with [signature]. Returns true to count it. */
  fun onScreen(signature: String, nowMs: Long): Boolean {
    recognised = true
    if (signature == lastSignature) return false
    val first = lastSignature == null
    lastSignature = signature

    val newSwipe =
        lastSwipeAt != NEVER &&
            lastSwipeAt != lastCountedSwipeAt &&
            nowMs - lastSwipeAt <= SWIPE_WINDOW_MS
    if (!first && !newSwipe) return false
    lastCountedSwipeAt = lastSwipeAt
    return allow(nowMs)
  }

  /** A swipe settled but no signature was read. Returns true to count it. */
  fun onSwipeWithoutSignature(nowMs: Long): Boolean = !recognised && allow(nowMs)

  /** A safety net against two counts for one Short. */
  private fun allow(nowMs: Long): Boolean {
    if (lastCountedAt != NEVER && nowMs - lastCountedAt < MIN_GAP_MS) return false
    lastCountedAt = nowMs
    return true
  }

  companion object {
    /** A new Short must appear within this time after the swipe. */
    const val SWIPE_WINDOW_MS = 3_000L

    /** Two Shorts are never counted closer together than this. */
    const val MIN_GAP_MS = 250L

    private const val NEVER = Long.MIN_VALUE
  }
}
