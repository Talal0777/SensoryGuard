package com.sensoryguard.protection.childmode

import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import android.provider.Settings
import java.util.UUID

/** The answer to a try to end child mode. */
internal data class StopAttempt(
    val status: Status,
    val waitMs: Long = 0L,
    val triesLeft: Int = 0,
    /** Only for the account password: proof that a try was allowed. */
    val token: String = "",
) {
  enum class Status {
    STOPPED,
    /** The PIN is right, and child mode was not running. */
    CORRECT,
    /** The account password may be checked now. */
    READY,
    WRONG,
    /** Too many wrong tries: nothing was checked. */
    WAIT,
    NO_ANSWER,
    NOT_RUNNING,
  }
}

/**
 * The PIN, the recovery code and the wrong tries, kept in a file of their own.
 * Only slow, salted hashes are saved (see [SecretHash]).
 *
 * Checking takes a moment on purpose: call this in the background.
 */
internal object ChildModeLock {
  const val PREFS = "sensoryguard_child_mode_lock"
  private const val KEY_PIN = "pin"
  private const val KEY_RECOVERY_CODE = "recoveryCode"
  private const val KEY_TRIES = "wrongTries"
  private const val KEY_WAIT = "waitMs"
  private const val KEY_WAIT_BOOT = "waitFromBoot"
  private const val KEY_WAIT_ELAPSED = "waitFromElapsedMs"
  private const val KEY_RUNNING = "running"

  /** A password that is being checked: its token, and the tries before it. */
  private var passwordTry: Pair<String, TryLimit>? = null

  private fun prefs(context: Context): SharedPreferences =
      context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun now(context: Context): BootTime =
      BootTime(
          Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0),
          SystemClock.elapsedRealtime(),
      )

  // ------------------------------------------------- PIN and recovery code

  fun hasPin(context: Context): Boolean = hash(context, KEY_PIN) != null

  fun hasRecoveryCode(context: Context): Boolean = hash(context, KEY_RECOVERY_CODE) != null

  /** Returns false if it is not 6 digits or could not be saved. */
  @Synchronized
  fun setPin(context: Context, pin: String): Boolean =
      Pin.isValid(pin) &&
          prefs(context).edit().putString(KEY_PIN, SecretHash.of(pin).encode()).commit()

  /** Makes a new recovery code; the old one stops working. Null if not saved. */
  @Synchronized
  fun createRecoveryCode(context: Context): String? {
    val code = RecoveryCode.create()
    val hash = SecretHash.of(code).encode()
    return if (prefs(context).edit().putString(KEY_RECOVERY_CODE, hash).commit()) code else null
  }

  /** Forgets the PIN, the recovery code and the wrong tries. */
  @Synchronized
  fun clear(context: Context) {
    passwordTry = null
    prefs(context).edit().clear().commit()
  }

  private fun hash(context: Context, key: String): SecretHash? =
      try {
        prefs(context).getString(key, null)?.let(SecretHash::decode)
      } catch (ignored: IllegalArgumentException) {
        null // Damaged: the same as not set.
      } catch (ignored: ClassCastException) {
        null
      }

  // ------------------------------------------------------------------ tries

  fun matchesPin(context: Context, typed: String): Boolean =
      hash(context, KEY_PIN)?.matches(typed) == true

  fun matchesRecoveryCode(context: Context, typed: String): Boolean =
      hash(context, KEY_RECOVERY_CODE)?.matches(RecoveryCode.normalize(typed)) == true

  @Synchronized
  fun limit(context: Context): TryLimit {
    val p = prefs(context)
    return try {
      TryLimit(
          p.getInt(KEY_TRIES, 0),
          p.getLong(KEY_WAIT, 0L),
          if (p.contains(KEY_WAIT_BOOT)) {
            BootTime(p.getInt(KEY_WAIT_BOOT, 0), p.getLong(KEY_WAIT_ELAPSED, 0L))
          } else {
            null
          },
      )
    } catch (ignored: ClassCastException) {
      TryLimit() // Damaged: better than a parent who can never try again.
    }
  }

  /** Saved to disk at once, so closing the app does not undo a wrong try. */
  @Synchronized
  private fun save(context: Context, limit: TryLimit) {
    val edit =
        prefs(context).edit().putInt(KEY_TRIES, limit.wrongTries).putLong(KEY_WAIT, limit.waitMs)
    val from = limit.waitFrom
    if (from == null) {
      edit.remove(KEY_WAIT_BOOT).remove(KEY_WAIT_ELAPSED)
    } else {
      edit.putInt(KEY_WAIT_BOOT, from.boot).putLong(KEY_WAIT_ELAPSED, from.elapsedMs)
    }
    edit.commit()
  }

  /** Counts a try and lets [check] look at it, unless it must wait. */
  @Synchronized
  fun attempt(context: Context, check: () -> Boolean): StopAttempt {
    val now = now(context)
    val limit = limit(context)
    val wait = limit.remainingMs(now)
    if (wait > 0) return StopAttempt(StopAttempt.Status.WAIT, wait)
    val counted = limit.countTry(now)
    save(context, counted)
    if (!check()) return wrong(context, counted)
    save(context, TryLimit())
    return StopAttempt(StopAttempt.Status.STOPPED)
  }

  private fun wrong(context: Context, limit: TryLimit) =
      StopAttempt(StopAttempt.Status.WRONG, limit.remainingMs(now(context)), limit.triesLeft)

  // ------------------------------------------------------- account password

  // The parent's login checks the password, which needs the app's JavaScript
  // side. The try is counted here first, so it shares the wait with the PIN.

  @Synchronized
  fun beginPasswordTry(context: Context): StopAttempt {
    val now = now(context)
    val before = limit(context)
    val wait = before.remainingMs(now)
    if (wait > 0) return StopAttempt(StopAttempt.Status.WAIT, wait)
    val counted = before.countTry(now)
    save(context, counted)
    val token = UUID.randomUUID().toString()
    passwordTry = token to before
    return StopAttempt(StopAttempt.Status.READY, 0L, counted.triesLeft, token)
  }

  /** True if [token] belongs to the try that is going on. It works only once. */
  @Synchronized
  fun finishPasswordTry(token: String): Boolean {
    if (passwordTry?.first != token) return false
    passwordTry = null
    return true
  }

  /** There was no internet, so nothing was checked: the try does not count. */
  @Synchronized
  fun cancelPasswordTry(context: Context, token: String): StopAttempt {
    val (own, before) = passwordTry ?: return wrong(context, limit(context))
    if (own != token) return wrong(context, limit(context))
    passwordTry = null
    // Another try (with the PIN) may have been counted in the meantime.
    if (limit(context).wrongTries == before.wrongTries + 1) save(context, before)
    return StopAttempt(StopAttempt.Status.NO_ANSWER, 0L, limit(context).triesLeft)
  }

  fun wrongPassword(context: Context): StopAttempt = wrong(context, limit(context))

  // ------------------------------------------------------- a second witness

  // The session is saved in another file. If that one is lost, this tells that
  // child mode was running, so the parent can be warned.

  fun wasRunning(context: Context): Boolean =
      try {
        prefs(context).getBoolean(KEY_RUNNING, false)
      } catch (ignored: ClassCastException) {
        false
      }

  fun setRunning(context: Context, running: Boolean) {
    prefs(context).edit().putBoolean(KEY_RUNNING, running).commit()
  }
}
