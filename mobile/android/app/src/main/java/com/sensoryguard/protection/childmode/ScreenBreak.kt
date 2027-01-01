package com.sensoryguard.protection.childmode

/**
 * When the phone was last in use during child mode, to ask after a long break
 * whether the child still has it. It uses a clock that nobody can set, and has
 * no Android code.
 *
 * @param at when the screen went off, or else when the phone was last unlocked
 */
data class ScreenBreak(val at: BootTime, val isOff: Boolean = false) {

  /** Looking at the lock screen for a moment does not end a break. */
  fun screenOff(now: BootTime): ScreenBreak =
      if (isOff || isRestarted(now)) this else ScreenBreak(now, isOff = true)

  /** The phone is unlocked [now]: was the break long, or was it restarted? */
  fun isLong(now: BootTime): Boolean =
      isRestarted(now) || (isOff && now.elapsedMs - at.elapsedMs >= LONG_MS)

  private fun isRestarted(now: BootTime): Boolean =
      now.boot != at.boot || now.elapsedMs < at.elapsedMs

  companion object {
    const val LONG_MS = 15 * 60_000L
  }
}

/** Whether "Is the child still using this phone?" can be on the screen now. */
object ReminderRules {
  enum class Step {
    SHOW,
    HIDE,
    NOTHING,
  }

  /**
   * @param due it has to be asked, and was not answered yet
   * @param locked the lock screen is there, or the screen is off
   * @param busy a call or an alarm, or the app for one of them: it waits
   */
  fun next(due: Boolean, showing: Boolean, locked: Boolean, busy: Boolean): Step {
    val wanted = due && !locked && !busy
    return when {
      wanted == showing -> Step.NOTHING
      wanted -> Step.SHOW
      else -> Step.HIDE
    }
  }
}
