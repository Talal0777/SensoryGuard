package com.sensoryguard.protection.childmode

/** One of the parent's children, with the controls as last read. */
data class Child(
    val id: String,
    val name: String,
    val demoMode: Boolean = false,
    /** Shorts per day, 0 = no limit. */
    val dailyLimit: Int = 0,
    /** Minutes per day, 0 = no limit. */
    val screenTimeLimit: Int = 0,
    val otherPhones: OtherPhones = OtherPhones(),
)

data class AppTime(val packageName: String, val name: String, val ms: Long)

/** Time in which child mode could not protect the phone. */
data class Gap(val kind: Kind, val fromMs: Long, val toMs: Long? = null) {
  enum class Kind {
    /** SensoryGuard was off in Accessibility settings. */
    ACCESSIBILITY,
    /** "Usage access" was off, so screen time was not measured. */
    USAGE_ACCESS,
    /** Android had stopped SensoryGuard. */
    STOPPED,
  }
}

/** One time that the phone was given to a child. */
data class Session(
    val id: String,
    val childId: String,
    val childName: String,
    val startedAtMs: Long,
    val startedAt: BootTime,
    /** Null while it is running. */
    val endedAtMs: Long? = null,
    val endedBy: EndedBy? = null,
    /** What the child used, by the phone's date. */
    val days: Map<String, DailyUse> = emptyMap(),
    val apps: Map<String, List<AppTime>> = emptyMap(),
    /** Shorts that are not in any batch yet: day -> seen and hidden. */
    val unsent: Map<String, DailyUse> = emptyMap(),
    val gaps: List<Gap> = emptyList(),
    /** Goes up with every change that the database should know. */
    val version: Int = 1,
    val acceptedVersion: Int = 0,
    /** How often the database called it "invalid", and when that was. */
    val refusals: Int = 0,
    val refusedAtMs: Long = 0L,
    /** The database will never take it: it is no longer sent. */
    val givenUp: Boolean = false,
) {
  enum class EndedBy {
    PIN,
    RECOVERY_CODE,
    PASSWORD,
    /** What was saved on the phone was damaged (see ChildMode). */
    DATA_LOST,
  }

  val isRunning: Boolean
    get() = endedAtMs == null

  val isSent: Boolean
    get() = givenUp || version <= acceptedVersion

  fun total(): DailyUse = days.values.fold(DailyUse(), DailyUse::plus)

  /** How long child mode could not protect the phone, without open gaps. */
  fun unprotectedMs(): Long {
    var end = Long.MIN_VALUE
    // Two things can be off at the same time: that counts once.
    return gaps
        .filter { it.toMs != null }
        .sortedBy(Gap::fromMs)
        .sumOf { gap ->
          val from = maxOf(gap.fromMs, end)
          end = maxOf(end, gap.toMs!!)
          maxOf(0L, end - from)
        }
  }
}

/**
 * Shorts on their way to the database. The id and the counts stay the same
 * until there is an answer, so a repeat is never added twice.
 */
data class Batch(val id: String, val sessions: Map<String, Part>) {
  data class Part(val version: Int, val counts: Map<String, DailyUse>)
}

/**
 * Everything child mode knows on this phone, and every way it can change. It
 * has no Android code. Each change gives a new state; ChildMode saves it.
 */
data class ChildModeState(
    /** The database knows this phone as one of the parent's own. */
    val registered: Boolean = false,
    /** Whose phone it is. A PIN of one parent must not stay for another. */
    val parentId: String = "",
    val children: List<Child> = emptyList(),
    /** Oldest first. At most one is running: the last. */
    val sessions: List<Session> = emptyList(),
    /** What the parent allowed, next to what always works. */
    val allowedApps: Set<String> = emptySet(),
    val batch: Batch? = null,
    /** True after the database could not read a batch: one session at a time. */
    val sendSingly: Boolean = false,
    /** What was saved here was damaged. Stays until the next start. */
    val dataLost: Boolean = false,
    /** The database was told that protection is not on because of that. */
    val dataLossSent: Boolean = false,
) {
  val running: Session?
    get() = sessions.lastOrNull()?.takeIf { it.isRunning }

  val lastEnded: Session?
    get() = sessions.lastOrNull { !it.isRunning }

  fun child(id: String): Child? = children.firstOrNull { it.id == id }

  private fun change(sessionId: String, change: (Session) -> Session): ChildModeState =
      copy(sessions = sessions.map { if (it.id == sessionId) change(it) else it })

  private fun changeRunning(change: (Session) -> Session): ChildModeState =
      running?.let { change(it.id, change) } ?: this

  /**
   * The parent's children and controls as the database has them now. A child
   * that was removed keeps the last known limits until the session is over.
   */
  fun withChildren(latest: List<Child>): ChildModeState {
    val current = running?.childId?.takeIf { id -> latest.none { it.id == id } }?.let(::child)
    return copy(registered = true, children = latest + listOfNotNull(current))
  }

  // ------------------------------------------------------- start and stop

  fun start(
      sessionId: String,
      childId: String,
      apps: Set<String>,
      nowMs: Long,
      now: BootTime,
  ): ChildModeState {
    check(running == null) { "already running" }
    val child = requireNotNull(child(childId)) { "unknown child" }
    return copy(
        sessions = sessions + Session(sessionId, childId, child.name, nowMs, now),
        allowedApps = apps,
        dataLost = false,
        dataLossSent = false,
    )
  }

  fun stop(by: Session.EndedBy, nowMs: Long, now: BootTime): ChildModeState = changeRunning {
    val end = endOf(it, nowMs, now)
    it.copy(
        endedAtMs = end,
        endedBy = by,
        gaps = it.gaps.map { gap -> gap.copy(toMs = gap.toMs ?: maxOf(gap.fromMs, end)) },
        version = it.version + 1,
    )
  }

  // --------------------------------------------------------------- counting

  fun addShorts(day: String, seen: Int, hidden: Int): ChildModeState = changeRunning {
    val more = DailyUse(seen, hidden)
    it.copy(
        days = it.days + (day to (it.days[day] ?: DailyUse()) + more),
        unsent = it.unsent + (day to (it.unsent[day] ?: DailyUse()) + more),
        version = it.version + 1,
    )
  }

  /** Saves the running session's screen time of a day. It never goes down. */
  fun setScreenTime(day: String, ms: Long, apps: List<AppTime>): ChildModeState = changeRunning {
    val use = it.days[day] ?: DailyUse()
    val known = (it.apps[day] ?: emptyList()).associateBy(AppTime::packageName).toMutableMap()
    apps.forEach { app ->
      if (app.ms > (known[app.packageName]?.ms ?: 0L)) known[app.packageName] = app
    }
    val top = known.values.sortedByDescending(AppTime::ms).take(MAX_TOP_APPS)
    val total = ms.coerceIn(use.screenTimeMs, DAY_MS.coerceAtLeast(use.screenTimeMs))
    if (total == use.screenTimeMs && top == (it.apps[day] ?: emptyList<AppTime>())) {
      it
    } else {
      it.copy(
          days = it.days + (day to use.copy(screenTimeMs = total)),
          apps = it.apps + (day to top),
          version = it.version + 1,
      )
    }
  }

  /** What [childId] used on this phone on [day], in all sessions. */
  fun usedHere(childId: String, day: String): DailyUse =
      sessions
          .filter { it.childId == childId }
          .fold(DailyUse()) { sum, session -> sum + (session.days[day] ?: DailyUse()) }

  /** What [childId] used on all phones together on [day]. This is what limits count. */
  fun used(childId: String, day: String): DailyUse =
      usedHere(childId, day) + (child(childId)?.otherPhones?.on(day) ?: DailyUse())

  // ------------------------------------------------------------------ gaps

  fun openGap(kind: Gap.Kind, fromMs: Long): ChildModeState = changeRunning {
    if (it.gaps.any { gap -> gap.kind == kind && gap.toMs == null }) it
    else it.copy(gaps = (it.gaps + Gap(kind, maxOf(fromMs, it.startedAtMs))).takeLast(MAX_GAPS))
  }

  fun closeGap(kind: Gap.Kind, toMs: Long): ChildModeState = changeRunning {
    if (it.gaps.none { gap -> gap.kind == kind && gap.toMs == null }) it
    else
        it.copy(
            gaps =
                it.gaps.map { gap ->
                  if (gap.kind == kind && gap.toMs == null) {
                    gap.copy(toMs = maxOf(gap.fromMs, toMs))
                  } else {
                    gap
                  }
                },
            version = it.version + 1,
        )
  }

  // --------------------------------------------------------------- sending

  val hasUnsent: Boolean
    get() = batch != null || sessions.any { !it.isSent }

  /** False while there is nothing to tell the database: then nothing is sent. */
  val needsReport: Boolean
    get() = registered && (running != null || hasUnsent || (dataLost && !dataLossSent))

  /** The state with a batch to send, or with none if nothing waits now. */
  fun withBatch(newId: String, nowMs: Long): ChildModeState {
    if (batch != null) return this
    val waiting = sessions.filter { !it.isSent && !it.isResting(nowMs) }
            .take(if (sendSingly) 1 else MAX_BATCH)
    if (waiting.isEmpty()) return this
    val ids = waiting.map(Session::id).toSet()
    return copy(
        batch = Batch(newId, waiting.associate { it.id to Batch.Part(it.version, it.unsent) }),
        sessions = sessions.map { if (it.id in ids) it.copy(unsent = emptyMap()) else it },
    )
  }

  /** "Invalid" can be a wrong clock on this phone: try again hours later. */
  private fun Session.isResting(nowMs: Long): Boolean =
      refusals > 0 && nowMs - refusedAtMs in 0 until REFUSED_REST_MS

  /**
   * The database has batch [batchId], except for the [rejected] sessions
   * (id -> reason). Their counts were not added, so they can wait again.
   */
  fun accepted(batchId: String, rejected: Map<String, String>, nowMs: Long): ChildModeState {
    val sent = batch?.takeIf { it.id == batchId } ?: return this
    return copy(
        batch = null,
        sendSingly = false,
        sessions =
            sessions.map { session ->
              val part = sent.sessions[session.id]
              when {
                part == null -> session
                session.id !in rejected ->
                    session.copy(
                        acceptedVersion = maxOf(session.acceptedVersion, part.version),
                        refusals = 0,
                    )
                rejected[session.id] == REASON_INVALID && session.refusals + 1 < MAX_REFUSALS ->
                    session.copy(
                        unsent = join(part.counts, session.unsent),
                        refusals = session.refusals + 1,
                        refusedAtMs = nowMs,
                    )
                // The child was removed, or the id is not ours: no use trying.
                else -> session.copy(unsent = emptyMap(), givenUp = true)
              }
            },
    )
  }

  /**
   * The database could not read the batch at all. One session must be the
   * cause, so they are sent one by one, and only that one is refused.
   */
  fun unreadable(batchId: String, nowMs: Long): ChildModeState {
    val sent = batch?.takeIf { it.id == batchId } ?: return this
    if (sent.sessions.size == 1) {
      return accepted(batchId, mapOf(sent.sessions.keys.first() to REASON_INVALID), nowMs)
          .copy(sendSingly = true)
    }
    return copy(
        batch = null,
        sendSingly = true,
        sessions =
            sessions.map { session ->
              val part = sent.sessions[session.id]
              if (part == null) session
              else session.copy(unsent = join(part.counts, session.unsent))
            },
    )
  }

  private fun join(a: Map<String, DailyUse>, b: Map<String, DailyUse>): Map<String, DailyUse> =
      (a.keys + b.keys).associateWith { (a[it] ?: DailyUse()) + (b[it] ?: DailyUse()) }

  /**
   * Forgets sessions that are of no more use: sent, and from before [today].
   * Those of today still count for the limits. What could not be sent for
   * longer than the database accepts is forgotten as well.
   */
  fun withoutOld(today: String, nowMs: Long): ChildModeState {
    val inBatch = batch?.sessions?.keys.orEmpty()
    val kept =
        sessions.filter {
          it.isRunning ||
              it.days.keys.any { day -> day >= today } ||
              (it.id == lastEnded?.id && nowMs - it.endedAtMs!! < DAY_MS) ||
              (!it.isSent || it.id in inBatch) && nowMs - it.endedAtMs!! < MAX_UNSENT_MS
        }
    if (kept.size == sessions.size) return this
    val left = batch?.sessions?.filterKeys { id -> kept.any { it.id == id } }.orEmpty()
    return copy(
        sessions = kept,
        batch = if (left.isEmpty()) null else batch?.copy(sessions = left),
    )
  }

  companion object {
    const val REASON_INVALID = "invalid"
    const val DAY_MS = 24 * 60 * 60 * 1000L
    private const val MAX_TOP_APPS = 10
    private const val MAX_GAPS = 50
    private const val MAX_BATCH = 50
    const val MAX_REFUSALS = 12
    const val REFUSED_REST_MS = 6 * 60 * 60 * 1000L
    private const val MAX_UNSENT_MS = 41 * DAY_MS

    /** Android may restart the service, which takes some seconds. */
    private const val STOPPED_MS = 3 * 60_000L

    /**
     * True if SensoryGuard did not run for some minutes while the phone was
     * awake. [lastAwakeMs] and [awakeMs] are the time the phone was awake since
     * it was started, when SensoryGuard last ran and now.
     */
    fun wasStopped(lastBoot: Int, lastAwakeMs: Long, boot: Int, awakeMs: Long): Boolean {
      val sameStart = boot == lastBoot && awakeMs >= lastAwakeMs
      return awakeMs - (if (sameStart) lastAwakeMs else 0L) > STOPPED_MS
    }

    /**
     * When a session ends, by the clock it was started with. The time since the
     * start is used if the phone was not restarted, so a clock that was changed
     * in between does not matter. It is never before the start.
     */
    fun endOf(session: Session, nowMs: Long, now: BootTime): Long {
      val start = session.startedAt
      val sameStart = start.boot == now.boot && now.elapsedMs >= start.elapsedMs
      return if (sameStart) session.startedAtMs + (now.elapsedMs - start.elapsedMs)
      else maxOf(nowMs, session.startedAtMs)
    }
  }
}
