package com.sensoryguard.protection.childmode

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.sensoryguard.protection.CloudReporter
import com.sensoryguard.protection.DeviceSession
import com.sensoryguard.protection.ProtectionStore
import com.sensoryguard.protection.ScreenTime
import com.sensoryguard.protection.ShortsAccessibilityService
import java.util.UUID
import java.util.concurrent.CopyOnWriteArraySet
import org.json.JSONException

/** What this phone is for right now. */
enum class PhoneMode {
  /** A child's own phone, linked with the parent's code. */
  LINKED,
  /** The parent's phone, given to a child. */
  CHILD_MODE,
  /** Neither: the protection service watches nothing. */
  IDLE,
}

/**
 * Child mode on the parent's own phone. This keeps the session on the phone
 * and is the only place that changes it; the rules are in [ChildModeState].
 *
 * A start, a stop and everything that is sent are on disk before they count,
 * so they survive a closed app, a restart and an empty battery.
 */
internal object ChildMode {
  const val PREFS = "sensoryguard_child_mode"
  private const val KEY_STATE = "state"
  private const val KEY_ALIVE_AT = "aliveAtMs"
  private const val KEY_ALIVE_BOOT = "aliveBoot"
  private const val KEY_ALIVE_AWAKE = "aliveAwakeMs"

  private const val SCREEN_TIME_MAX_AGE_MS = 30_000L
  /** Android keeps the events that screen time is read from for some days. */
  private const val MAX_DAYS_BACK = 7

  private val mainThread = Handler(Looper.getMainLooper())
  private val listeners = CopyOnWriteArraySet<() -> Unit>()
  private val tellListeners = Runnable { listeners.forEach { it() } }

  private var saved: ChildModeState? = null
  @Volatile private var measuredAt: Long? = null
  @Volatile private var measuredDay: String? = null

  // -------------------------------------------------------------- the state

  @Synchronized
  fun state(context: Context): ChildModeState = saved ?: load(context).also { saved = it }

  private fun prefs(context: Context) =
      context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /**
   * Reads the state. If it is damaged, child mode ends: a phone that nobody
   * can unlock is worse than a session that ends early. "dataLost" stays until
   * the next start, so the parent is told.
   */
  private fun load(context: Context): ChildModeState {
    val wasRunning = ChildModeLock.wasRunning(context)
    val read =
        try {
          val text = prefs(context).getString(KEY_STATE, null)
          if (text == null && !wasRunning) return ChildModeState()
          text?.let(ChildModeJson::read)
        } catch (ignored: JSONException) {
          null
        } catch (ignored: ClassCastException) {
          null
        }
    val state = read ?: recovered(context)
    val usable = ChildModeLock.hasPin(context) || ChildModeLock.hasRecoveryCode(context)
    val checked =
        if (state.running != null && !usable) {
          state
              .stop(
                  Session.EndedBy.DATA_LOST,
                  System.currentTimeMillis(),
                  ChildModeLock.now(context),
              )
              .copy(dataLost = true)
        } else {
          state
        }
    if (checked.running == null && wasRunning) ChildModeLock.setRunning(context, false)
    if (checked != read) write(context, checked, atOnce = true)
    return checked
  }

  /** The next report finds out whether the phone is still registered. */
  private fun recovered(context: Context) =
      ChildModeState(
          registered = DeviceSession.exists(context) && ProtectionStore.link(context) == null,
          dataLost = true,
      )

  private fun write(context: Context, state: ChildModeState, atOnce: Boolean): Boolean {
    val edit = prefs(context).edit().putString(KEY_STATE, ChildModeJson.write(state))
    if (atOnce) return edit.commit()
    edit.apply()
    return true
  }

  /** Changes and saves the state. False if it could not be saved (yet). */
  @Synchronized
  private fun update(
      context: Context,
      atOnce: Boolean = false,
      change: (ChildModeState) -> ChildModeState,
  ): Boolean {
    val before = state(context)
    val after = change(before)
    if (after == before) return true
    saved = after
    val written = write(context, after, atOnce)
    // Many changes shortly after each other are told once.
    mainThread.removeCallbacks(tellListeners)
    mainThread.post(tellListeners)
    return written
  }

  /** [listener] is called on the main thread after changes. */
  fun addListener(listener: () -> Unit) {
    listeners += listener
  }

  fun removeListener(listener: () -> Unit) {
    listeners -= listener
  }

  fun isRunning(context: Context): Boolean = state(context).running != null

  fun mode(context: Context): PhoneMode =
      when {
        isRunning(context) -> PhoneMode.CHILD_MODE
        ProtectionStore.link(context) != null -> PhoneMode.LINKED
        else -> PhoneMode.IDLE
      }

  /** True if this is the parent's phone, and not a child's own. */
  fun isSharedPhone(context: Context): Boolean {
    val state = state(context)
    return state.running != null ||
        (ProtectionStore.link(context) == null && (state.registered || state.sessions.isNotEmpty()))
  }

  // ------------------------------------------------------- start and stop

  /** Starts child mode. Returns "started" or what is in the way. */
  fun start(context: Context, childId: String, apps: Set<String>): String {
    val rules = InstalledApps.latestRules(context)
    val problem = startProblem(context, childId)
    if (problem != null) return problem
    synchronized(this) {
      startProblem(context, childId)?.let { return it }
      val before = state(context)
      ChildModeLock.setRunning(context, true)
      touchAlive(context)
      val started =
          update(context, atOnce = true) {
            it.start(
                UUID.randomUUID().toString(),
                childId,
                rules.allowed(apps),
                System.currentTimeMillis(),
                ChildModeLock.now(context),
            )
          }
      if (!started) {
        // Not on disk, for example because the phone is full.
        update(context, atOnce = true) { before }
        ChildModeLock.setRunning(context, false)
        return "not_saved"
      }
      measuredAt = null
      StillUsing.begin(context)
    }
    CloudReporter.heartbeat(context)
    return "started"
  }

  private fun startProblem(context: Context, childId: String): String? {
    val state = state(context)
    return when {
      state.running != null -> "already_running"
      ProtectionStore.link(context) != null -> "linked_phone"
      !state.registered -> "not_registered"
      state.child(childId) == null -> "unknown_child"
      !ChildModeLock.hasPin(context) -> "pin_missing"
      !ChildModeLock.hasRecoveryCode(context) -> "recovery_code_missing"
      !ShortsAccessibilityService.isEnabled(context) -> "accessibility_off"
      !ShortsAccessibilityService.isConnected -> "protection_not_running"
      !ScreenTime.hasAccess(context) -> "usage_access_off"
      else -> null
    }
  }

  /**
   * While child mode is off: before the PIN or the recovery code is changed.
   * It shares the wait, so this is no way to try more PINs.
   */
  fun checkPin(context: Context, pin: String): StopAttempt {
    check(!isRunning(context))
    val attempt = ChildModeLock.attempt(context) { ChildModeLock.matchesPin(context, pin) }
    return if (attempt.status == StopAttempt.Status.STOPPED) {
      attempt.copy(status = StopAttempt.Status.CORRECT)
    } else {
      attempt
    }
  }

  fun stopWithPin(context: Context, pin: String): StopAttempt =
      stopIf(context, Session.EndedBy.PIN) { ChildModeLock.matchesPin(context, pin) }

  fun stopWithRecoveryCode(context: Context, code: String): StopAttempt =
      stopIf(context, Session.EndedBy.RECOVERY_CODE) {
        ChildModeLock.matchesRecoveryCode(context, code)
      }

  private fun stopIf(
      context: Context,
      by: Session.EndedBy,
      check: () -> Boolean,
  ): StopAttempt {
    if (!isRunning(context)) return StopAttempt(StopAttempt.Status.NOT_RUNNING)
    val attempt = ChildModeLock.attempt(context, check)
    if (attempt.status == StopAttempt.Status.STOPPED) stop(context, by)
    return attempt
  }

  fun beginPasswordTry(context: Context): StopAttempt =
      if (!isRunning(context)) StopAttempt(StopAttempt.Status.NOT_RUNNING)
      else ChildModeLock.beginPasswordTry(context)

  /** [correct] is null if there was no answer. */
  fun finishPasswordTry(context: Context, token: String, correct: Boolean?): StopAttempt =
      when {
        !isRunning(context) -> StopAttempt(StopAttempt.Status.NOT_RUNNING)
        correct == null -> ChildModeLock.cancelPasswordTry(context, token)
        ChildModeLock.finishPasswordTry(token) && correct -> {
          stop(context, Session.EndedBy.PASSWORD)
          StopAttempt(StopAttempt.Status.STOPPED)
        }
        else -> ChildModeLock.wrongPassword(context)
      }

  private fun stop(context: Context, by: Session.EndedBy) {
    measureScreenTime(context)
    // Somebody forgot the PIN: the next start asks for a new PIN and code.
    // If this phone stops right here, a session without them ends by itself.
    if (by != Session.EndedBy.PIN) ChildModeLock.clear(context)
    update(context, atOnce = true) {
      it.stop(by, System.currentTimeMillis(), ChildModeLock.now(context))
    }
    ChildModeLock.setRunning(context, false)
    CloudReporter.heartbeat(context)
  }

  // ---------------------------------------------------------- registration

  fun setRegistered(context: Context, parentId: String, children: List<Child>) {
    val old = state(context).parentId
    if (old != parentId && !isRunning(context)) {
      // Another parent uses this phone now: nothing of the last one may stay.
      if (old.isNotEmpty()) clear(context)
    }
    update(context, atOnce = true) { it.copy(parentId = parentId).withChildren(children) }
  }

  /** The parent removed this phone. A running session goes on, with the PIN. */
  fun setNotRegistered(context: Context) {
    update(context, atOnce = true) { it.copy(registered = false) }
  }

  /** Forgets everything about child mode on this phone. */
  fun clear(context: Context) {
    ChildModeLock.clear(context)
    update(context, atOnce = true) { ChildModeState() }
  }

  // --------------------------------------------------------------- counting

  fun addShorts(context: Context, seen: Int, hidden: Int) {
    val day = CloudReporter.today()
    update(context) { it.addShorts(day, seen, hidden) }
  }

  /** What the child used today on all phones together. */
  fun usedToday(context: Context): DailyUse {
    val state = state(context)
    val child = state.running?.childId ?: return DailyUse()
    return state.used(child, CloudReporter.today())
  }

  /** The child who has the phone, with the last known limits. */
  fun child(context: Context): Child? {
    val state = state(context)
    return state.running?.let { state.child(it.childId) }
  }

  /** True if the child's screen time is used up. Reads it again if needed. */
  fun isScreenTimeUp(context: Context): Boolean {
    val limit = child(context)?.screenTimeLimit ?: 0
    if (limit <= 0) return false
    val age = measuredAt?.let { SystemClock.elapsedRealtime() - it }
    if (age == null || age >= SCREEN_TIME_MAX_AGE_MS) measureScreenTime(context)
    return Limits.isScreenTimeUp(usedToday(context).screenTimeMs, limit)
  }

  /**
   * Reads the screen time of the running session and saves it per day. Apps
   * that are locked do not count: the child saw only the cover.
   */
  fun measureScreenTime(context: Context) {
    val session = state(context).running ?: return
    val rules = InstalledApps.rules(context)
    val allowed = state(context).allowedApps
    val now = System.currentTimeMillis()
    val today = CloudReporter.today()
    // Earlier days are final once they were read after midnight.
    val days = if (measuredDay == today) 1 else MAX_DAYS_BACK
    val parts =
        DayParts.of(session.startedAtMs, now, days, ScreenTime::startOfDay, CloudReporter::dayOf)
    measuredAt = SystemClock.elapsedRealtime()
    parts.forEach { part ->
      val use =
          ScreenTime.measure(context, part.fromMs, part.toMs, openSinceMs = session.startedAtMs) {
            rules.verdict(it, null, allowed, null) == AppRules.Verdict.LOCKED
          } ?: return
      val apps = use.apps.map { AppTime(it.packageName, it.name, it.ms) }
      update(context) {
        if (it.running?.id == session.id) it.setScreenTime(part.day, use.totalMs, apps) else it
      }
    }
    measuredDay = today
  }

  // ------------------------------------------------- is protection working?

  /** True if nothing stops child mode from working on this phone. */
  fun isProtectionOn(context: Context): Boolean =
      ShortsAccessibilityService.isEnabled(context) &&
          ScreenTime.hasAccess(context) &&
          !state(context).dataLost

  /** The protection service runs (again). */
  fun onServiceConnected(context: Context) {
    if (!isRunning(context)) return
    val now = System.currentTimeMillis()
    val p = prefs(context)
    val lastBoot = p.getInt(KEY_ALIVE_BOOT, 0)
    val boot = ChildModeLock.now(context).boot
    val awake = SystemClock.uptimeMillis()
    val stopped =
        ChildModeState.wasStopped(lastBoot, p.getLong(KEY_ALIVE_AWAKE, 0L), boot, awake)
    update(context) { state ->
      val open = state.running?.gaps?.any { it.kind == Gap.Kind.ACCESSIBILITY && it.toMs == null }
      if (stopped && open == false) {
        state.openGap(Gap.Kind.STOPPED, p.getLong(KEY_ALIVE_AT, now)).closeGap(Gap.Kind.STOPPED, now)
      } else {
        state.closeGap(Gap.Kind.ACCESSIBILITY, now)
      }
    }
    measuredDay = null
    checkProtection(context)
  }

  /** SensoryGuard was switched off in Accessibility settings. */
  fun onServiceOff(context: Context) {
    val now = System.currentTimeMillis()
    update(context, atOnce = true) { it.openGap(Gap.Kind.ACCESSIBILITY, now) }
  }

  /** Notes that the service runs, and whether usage access is still on. */
  fun checkProtection(context: Context) {
    if (!isRunning(context)) return
    touchAlive(context)
    val now = System.currentTimeMillis()
    val before = state(context).running?.gaps
    val hasAccess = ScreenTime.hasAccess(context)
    update(context) {
      if (hasAccess) it.closeGap(Gap.Kind.USAGE_ACCESS, now)
      else it.openGap(Gap.Kind.USAGE_ACCESS, now)
    }
    // The parent is told at once.
    if (state(context).running?.gaps != before) CloudReporter.heartbeat(context)
  }

  private fun touchAlive(context: Context) {
    prefs(context)
        .edit()
        .putLong(KEY_ALIVE_AT, System.currentTimeMillis())
        .putInt(KEY_ALIVE_BOOT, ChildModeLock.now(context).boot)
        .putLong(KEY_ALIVE_AWAKE, SystemClock.uptimeMillis())
        .apply()
  }

  // ---------------------------------------------------------------- sending

  /** The state with the batch to send now, which is on disk. */
  fun prepareBatch(context: Context): ChildModeState {
    val now = System.currentTimeMillis()
    val today = CloudReporter.today()
    val written =
        update(context, atOnce = true) {
          it.withoutOld(today, now).withBatch(UUID.randomUUID().toString(), now)
        }
    val state = state(context)
    // A batch that is not on disk could be added twice after a restart.
    return if (written) state else state.copy(batch = null)
  }

  fun batchAccepted(
      context: Context,
      batchId: String?,
      rejected: Map<String, String>,
      children: List<Child>,
  ) {
    val now = System.currentTimeMillis()
    update(context, atOnce = true) {
      val state = if (batchId == null) it else it.accepted(batchId, rejected, now)
      state.withChildren(children).copy(dataLossSent = state.dataLost)
    }
  }

  fun batchUnreadable(context: Context, batchId: String) {
    val now = System.currentTimeMillis()
    update(context, atOnce = true) { it.unreadable(batchId, now) }
  }
}
