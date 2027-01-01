package com.sensoryguard.protection.childmode

/**
 * A moment by clocks that nobody can set in Android's settings: which start of
 * the phone it was, and the time since then.
 */
data class BootTime(val boot: Int, val elapsedMs: Long)

/**
 * How many wrong tries there were to end child mode, and how long to wait.
 * The PIN, the recovery code and the account password share one of these.
 *
 * After every 5 wrong tries the wait is 1 minute, then 5, then 15, and never
 * more. It does not use the time of day, so changing the clock does not help.
 * While the phone is off no time is known to pass: after a restart the wait
 * counts from the start of the phone, so restarting never makes it shorter.
 */
data class TryLimit(
    val wrongTries: Int = 0,
    val waitMs: Long = 0L,
    val waitFrom: BootTime? = null,
) {
  /** How long until the next try, 0 if now. */
  fun remainingMs(now: BootTime): Long {
    val from = waitFrom ?: return 0L
    val sameStart = now.boot == from.boot && now.elapsedMs >= from.elapsedMs
    val passed = if (sameStart) now.elapsedMs - from.elapsedMs else now.elapsedMs
    return (waitMs - passed).coerceIn(0L, waitMs)
  }

  /**
   * Counts a try as wrong. This is saved before the try is checked, so closing
   * the app at the right moment does not give free tries.
   */
  fun countTry(now: BootTime): TryLimit {
    val tries = wrongTries + 1
    if (tries % TRIES_PER_WAIT != 0) return TryLimit(tries)
    val step = (tries / TRIES_PER_WAIT - 1).coerceAtMost(WAITS_MS.lastIndex)
    return TryLimit(tries, WAITS_MS[step], now)
  }

  /** Tries left before the next wait. */
  val triesLeft: Int
    get() = TRIES_PER_WAIT - wrongTries % TRIES_PER_WAIT

  companion object {
    const val TRIES_PER_WAIT = 5
    private val WAITS_MS = longArrayOf(60_000L, 5 * 60_000L, 15 * 60_000L)
  }
}
