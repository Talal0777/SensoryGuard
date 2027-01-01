package com.sensoryguard.protection.childmode

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class ChildModeStateTest {
  private val ali = Child("ali", "Ali", dailyLimit = 10, screenTimeLimit = 60)
  private val sara = Child("sara", "Sara")
  private val ready = ChildModeState(registered = true, children = listOf(ali, sara))
  private val t0 = 1_800_000_000_000L
  private val minute = 60_000L
  private val day = ChildModeState.DAY_MS
  private val monday = "2027-01-04"
  private val tuesday = "2027-01-05"

  private fun ChildModeState.start(id: String, child: String, atMs: Long = t0) =
      start(id, child, setOf("com.example.books"), atMs, BootTime(1, atMs - t0 + 1_000))

  private fun ChildModeState.stop(atMs: Long) =
      stop(Session.EndedBy.PIN, atMs, BootTime(1, atMs - t0 + 1_000))

  private fun saved(state: ChildModeState) = ChildModeJson.read(ChildModeJson.write(state))

  // -------------------------------------------------------- start and stop

  @Test
  fun `a session starts, runs and stops`() {
    val running = ready.start("s1", "ali")
    assertEquals("Ali", running.running?.childName)
    assertNull(running.lastEnded)
    val done = running.stop(t0 + 30 * minute)
    assertNull(done.running)
    assertEquals(t0 + 30 * minute, done.lastEnded?.endedAtMs)
    assertEquals(Session.EndedBy.PIN, done.lastEnded?.endedBy)
  }

  @Test
  fun `two sessions at once or an unknown child are refused`() {
    assertThrows(IllegalStateException::class.java) { ready.start("s1", "ali").start("s2", "sara") }
    assertThrows(IllegalArgumentException::class.java) { ready.start("s1", "nobody") }
  }

  @Test
  fun `stopping twice changes nothing`() {
    val done = ready.start("s1", "ali").stop(t0 + minute)
    assertEquals(done, done.stop(t0 + 9 * minute))
  }

  @Test
  fun `changing the clock does not change how long a session was`() {
    val running = ready.start("s1", "ali")
    val clockSetBack = running.stop(Session.EndedBy.PIN, t0 - day, BootTime(1, 1_000 + 20 * minute))
    assertEquals(t0 + 20 * minute, clockSetBack.lastEnded?.endedAtMs)
  }

  @Test
  fun `after a restart the clock is used, but never before the start`() {
    val running = ready.start("s1", "ali")
    val later = running.stop(Session.EndedBy.PIN, t0 + 90 * minute, BootTime(2, minute))
    assertEquals(t0 + 90 * minute, later.lastEnded?.endedAtMs)
    val wrongClock = running.stop(Session.EndedBy.PIN, 0L, BootTime(2, minute))
    assertEquals(t0, wrongClock.lastEnded?.endedAtMs)
  }

  // -------------------------------------------------------------- counting

  @Test
  fun `Shorts are counted per day`() {
    val state =
        ready
            .start("s1", "ali")
            .addShorts(monday, 1, 0)
            .addShorts(monday, 1, 1)
            .addShorts(tuesday, 1, 0)
    assertEquals(DailyUse(2, 1), state.usedHere("ali", monday))
    assertEquals(DailyUse(1, 0), state.usedHere("ali", tuesday))
  }

  @Test
  fun `children never share counts, and sessions of one child add up`() {
    val state =
        ready
            .start("s1", "ali")
            .addShorts(monday, 3, 0)
            .setScreenTime(monday, 10 * minute, emptyList())
            .stop(t0 + minute)
            .start("s2", "sara", t0 + 2 * minute)
            .addShorts(monday, 5, 0)
            .stop(t0 + 3 * minute)
            .start("s3", "ali", t0 + 4 * minute)
            .addShorts(monday, 1, 0)
            .setScreenTime(monday, 5 * minute, emptyList())
    assertEquals(DailyUse(4, 0, 15 * minute), state.used("ali", monday))
    assertEquals(DailyUse(5), state.used("sara", monday))
  }

  @Test
  fun `nothing counts while child mode is off`() {
    val off = ready.start("s1", "ali").stop(t0 + minute)
    assertSame(off, off.addShorts(monday, 1, 1))
    assertSame(off, off.setScreenTime(monday, minute, emptyList()))
    assertSame(off, off.openGap(Gap.Kind.ACCESSIBILITY, t0))
  }

  @Test
  fun `screen time never goes down, and the same again is no change`() {
    val app = AppTime("a", "A", 5 * minute)
    val state = ready.start("s1", "ali").setScreenTime(monday, 5 * minute, listOf(app))
    assertEquals(state, state.setScreenTime(monday, 5 * minute, listOf(app)))
    val lower = state.setScreenTime(monday, 2 * minute, listOf(app.copy(ms = minute)))
    assertEquals(5 * minute, lower.usedHere("ali", monday).screenTimeMs)
    assertEquals(listOf(app), lower.running?.apps?.get(monday))
    assertEquals(state.running?.version, lower.running?.version)
  }

  // ---------------------------------------------------------------- limits

  @Test
  fun `limits count this phone and the other phones, for the same date only`() {
    val others = OtherPhones(mapOf(monday to DailyUse(8, 2, 50 * minute)))
    val state =
        ready
            .copy(children = listOf(ali.copy(otherPhones = others)))
            .start("s1", "ali")
            .addShorts(monday, 2, 0)
            .addShorts(tuesday, 2, 0)
            .setScreenTime(monday, 10 * minute, emptyList())
    val used = state.used("ali", monday)
    assertEquals(10, used.seen)
    assertFalse("the 10th Short is still fine", Limits.isOverShorts(used.seen, 10))
    assertTrue(Limits.isOverShorts(used.seen + 1, 10))
    assertTrue(Limits.isScreenTimeUp(used.screenTimeMs, 60))
    // The next day, without internet: the others' numbers of Monday are old.
    assertEquals(DailyUse(2), state.used("ali", tuesday))
  }

  @Test
  fun `zero means no limit`() {
    assertFalse(Limits.isOverShorts(5_000, 0))
    assertFalse(Limits.isScreenTimeUp(Long.MAX_VALUE, 0))
    assertFalse(Limits.isScreenTimeUp(45 * minute - 1, 45))
    assertTrue(Limits.isScreenTimeUp(45 * minute, 45))
  }

  @Test
  fun `limits are written in words`() {
    assertEquals(
        listOf("45 min", "1 hour", "2 hours", "2 h 30 min"),
        listOf(45, 60, 120, 150).map(Limits::format),
    )
  }

  @Test
  fun `other phones are read safely`() {
    assertEquals(OtherPhones(), OtherPhones.fromJson(null))
    val json =
        JSONArray(
            """[{"day":"$monday","seen":3,"hidden":1,"screen_time_ms":60000},
               {"seen":9}, null, {"day":"$tuesday","seen":-4}]""",
        )
    val read = OtherPhones.fromJson(json)
    assertEquals(DailyUse(3, 1, minute), read.on(monday))
    assertEquals(DailyUse(), read.on(tuesday))
    assertEquals(read, OtherPhones.fromJson(read.toJson()))
  }

  // ------------------------------------------------------------------ gaps

  @Test
  fun `gaps are opened once, closed, and closed by the end`() {
    val running =
        ready
            .start("s1", "ali")
            .openGap(Gap.Kind.ACCESSIBILITY, t0 + minute)
            .openGap(Gap.Kind.ACCESSIBILITY, t0 + 2 * minute)
            .closeGap(Gap.Kind.ACCESSIBILITY, t0 + 3 * minute)
            .closeGap(Gap.Kind.USAGE_ACCESS, t0 + 3 * minute)
            .openGap(Gap.Kind.USAGE_ACCESS, t0 - minute)
    val done = running.stop(t0 + 9 * minute)
    assertEquals(
        listOf(
            Gap(Gap.Kind.ACCESSIBILITY, t0 + minute, t0 + 3 * minute),
            Gap(Gap.Kind.USAGE_ACCESS, t0, t0 + 9 * minute),
        ),
        done.lastEnded?.gaps,
    )
  }

  @Test
  fun `the time without protection is sent, and counts once`() {
    val session =
        ready
            .start("s1", "ali")
            .openGap(Gap.Kind.ACCESSIBILITY, t0 + minute)
            .openGap(Gap.Kind.USAGE_ACCESS, t0 + 2 * minute)
            .closeGap(Gap.Kind.ACCESSIBILITY, t0 + 3 * minute)
    fun sent(state: ChildModeState) =
        SyncMessages.request(state, true)
            .getJSONArray("p_sessions")
            .getJSONObject(0)
            .getLong("unprotected_ms")
    val first = session.withBatch("b1", t0)
    assertEquals("an open gap is not known yet", 2 * minute, sent(first))
    val done = first.accepted("b1", emptyMap(), t0)
    assertFalse(done.hasUnsent)
    val closed = done.closeGap(Gap.Kind.USAGE_ACCESS, t0 + 5 * minute)
    assertTrue("the end of a gap is news", closed.hasUnsent)
    assertEquals(4 * minute, sent(closed.withBatch("b2", t0)))
  }

  @Test
  fun `notices that Android had stopped SensoryGuard`() {
    assertFalse(ChildModeState.wasStopped(1, 10 * minute, 1, 11 * minute))
    assertTrue(ChildModeState.wasStopped(1, 10 * minute, 1, 14 * minute))
    assertFalse("just restarted", ChildModeState.wasStopped(1, 10 * minute, 2, minute))
    assertTrue("on for long", ChildModeState.wasStopped(1, 10 * minute, 2, 4 * minute))
  }

  @Test
  fun `a child that is removed keeps the limits until the session ends`() {
    val running = ready.start("s1", "ali").withChildren(listOf(sara))
    assertEquals(10, running.child("ali")?.dailyLimit)
    val over = running.stop(t0 + minute).withChildren(listOf(sara))
    assertEquals(listOf(sara), over.children)
  }

  // --------------------------------------------------------------- sending

  private fun lastCounts(state: ChildModeState, session: String, onDay: String): JSONObject? {
    val sessions = SyncMessages.request(state, true).optJSONArray("p_sessions") ?: return null
    val sent =
        (0 until sessions.length()).map(sessions::getJSONObject).first {
          it.getString("id") == session
        }
    val days = sent.getJSONArray("days")
    return (0 until days.length()).map(days::getJSONObject).firstOrNull {
      it.getString("day") == onDay
    }
  }

  @Test
  fun `a batch stays the same until there is an answer`() {
    val first = ready.start("s1", "ali").addShorts(monday, 2, 1).withBatch("b1", t0)
    val more = first.addShorts(monday, 1, 0).setScreenTime(monday, 3 * minute, emptyList())
    val repeated = saved(more).withBatch("b2", t0)
    assertEquals("b1", SyncMessages.request(repeated, true).getString("p_batch_id"))
    val day = lastCounts(repeated, "s1", monday)!!
    assertEquals(2, day.getInt("seen"))
    assertEquals(1, day.getInt("hidden"))
    assertEquals(3 * minute, day.getLong("total_ms"))

    val answered = repeated.accepted("b1", emptyMap(), t0)
    assertTrue("the third Short still waits", answered.hasUnsent)
    val next = answered.withBatch("b2", t0)
    assertEquals(1, lastCounts(next, "s1", monday)!!.getInt("seen"))
    assertFalse(next.accepted("b2", emptyMap(), t0).hasUnsent)
  }

  @Test
  fun `nothing is sent while child mode is off and all is known`() {
    assertFalse(ready.needsReport)
    assertTrue(ready.start("s1", "ali").needsReport)
    val ended = ready.start("s1", "ali").stop(t0 + minute)
    assertTrue(ended.needsReport)
    val sent = ended.withBatch("b1", t0).accepted("b1", emptyMap(), t0)
    assertFalse(sent.needsReport)
    assertFalse("the parent removed this phone", ended.copy(registered = false).needsReport)
    // Damaged data is told once.
    assertTrue(ready.copy(dataLost = true).needsReport)
    assertFalse(ready.copy(dataLost = true, dataLossSent = true).needsReport)
  }

  @Test
  fun `an answer to an old batch changes nothing`() {
    val state = ready.start("s1", "ali").addShorts(monday, 2, 1).withBatch("b1", t0)
    assertSame(state, state.accepted("b0", emptyMap(), t0))
  }

  @Test
  fun `a start and an end are sent without any counts`() {
    val started = ready.start("s1", "ali").withBatch("b1", t0)
    val sent = SyncMessages.request(started, false)
    val session = sent.getJSONArray("p_sessions").getJSONObject(0)
    assertEquals("2027-01-15T08:00:00.000Z", session.getString("started_at"))
    assertTrue(session.isNull("ended_at"))
    assertFalse(sent.getBoolean("p_protection_on"))
    val idle = started.accepted("b1", emptyMap(), t0)
    assertFalse(idle.hasUnsent)
    assertFalse(SyncMessages.request(idle.withBatch("b2", t0), true).has("p_batch_id"))
    val ended = idle.stop(t0 + minute).withBatch("b3", t0)
    val end = SyncMessages.request(ended, true).getJSONArray("p_sessions").getJSONObject(0)
    assertEquals("2027-01-15T08:01:00.000Z", end.getString("ended_at"))
  }

  @Test
  fun `a removed child or a foreign session is no longer sent`() {
    listOf("child_not_found", "session_conflict", "too_many_sessions", "new_reason").forEach { reason ->
      val state =
          ready
              .start("s1", "ali")
              .addShorts(monday, 2, 0)
              .stop(t0 + minute)
              .start("s2", "sara", t0 + minute)
              .addShorts(monday, 4, 0)
              .withBatch("b1", t0)
              .accepted("b1", mapOf("s1" to reason), t0)
      assertFalse(reason, state.hasUnsent)
      assertTrue(state.sessions.first { it.id == "s1" }.givenUp)
      assertFalse(state.sessions.first { it.id == "s2" }.givenUp)
      assertEquals("limits still count it", 2, state.used("ali", monday).seen)
    }
  }

  @Test
  fun `a rejected running session goes on without being sent`() {
    val state =
        ready
            .start("s1", "ali")
            .withBatch("b1", t0)
            .accepted("b1", mapOf("s1" to "child_not_found"), t0)
            .addShorts(monday, 1, 0)
    assertNotNull(state.running)
    assertFalse(state.hasUnsent)
  }

  @Test
  fun `an invalid session keeps its counts and is tried again later`() {
    val refused =
        ready
            .start("s1", "ali")
            .addShorts(monday, 2, 0)
            .withBatch("b1", t0)
            .addShorts(monday, 1, 0)
            .accepted("b1", mapOf("s1" to "invalid"), t0)
    assertNull("not at once", refused.withBatch("b2", t0 + minute).batch)
    val later = refused.withBatch("b2", t0 + ChildModeState.REFUSED_REST_MS)
    assertEquals(3, lastCounts(later, "s1", monday)!!.getInt("seen"))
    assertFalse(later.accepted("b2", emptyMap(), t0).hasUnsent)
  }

  @Test
  fun `a clock that was set back does not stop sending`() {
    val refused =
        ready.start("s1", "ali").withBatch("b1", t0).accepted("b1", mapOf("s1" to "invalid"), t0)
    assertNotNull(refused.withBatch("b2", t0 - day).batch)
  }

  @Test
  fun `what the database can never read does not block the rest for ever`() {
    var state = ready.start("s1", "ali").addShorts(monday, 1, 0)
    var now = t0
    repeat(ChildModeState.MAX_REFUSALS) { i ->
      assertTrue(state.hasUnsent)
      state = state.withBatch("b$i", now).unreadable("b$i", now)
      now += ChildModeState.REFUSED_REST_MS
    }
    assertFalse(state.hasUnsent)
  }

  @Test
  fun `one session that cannot be read does not take the others with it`() {
    var state =
        ready
            .start("bad", "ali")
            .addShorts(monday, 1, 0)
            .stop(t0 + minute)
            .start("good", "sara", t0 + minute)
            .addShorts(monday, 2, 0)
            .withBatch("b1", t0)
            .unreadable("b1", t0)
    state = state.withBatch("b2", t0)
    assertEquals(setOf("bad"), state.batch?.sessions?.keys)
    state = saved(state).unreadable("b2", t0).withBatch("b3", t0)
    assertEquals(setOf("good"), state.batch?.sessions?.keys)
    assertEquals(2, lastCounts(state, "good", monday)!!.getInt("seen"))
    state = state.accepted("b3", emptyMap(), t0)
    assertEquals(DailyUse(1), state.sessions.first { it.id == "bad" }.unsent[monday])
    assertTrue(state.sessions.first { it.id == "good" }.isSent)
  }

  @Test
  fun `old sessions are forgotten only when they are of no use`() {
    val ended = ready.start("s1", "ali").addShorts(monday, 1, 0).stop(t0 + minute)
    assertEquals("not sent yet", 1, ended.withoutOld(tuesday, t0 + 5 * day).sessions.size)
    val sent = ended.withBatch("b", t0).accepted("b", emptyMap(), t0)
    assertEquals("counts for today", 1, sent.withoutOld(monday, t0 + 5 * day).sessions.size)
    assertEquals(0, sent.withoutOld(tuesday, t0 + 5 * day).sessions.size)
    val tooLate = ended.withBatch("b", t0).withoutOld(tuesday, t0 + 60 * day)
    assertEquals(0, tooLate.sessions.size)
    assertNull(tooLate.batch)
  }

  @Test
  fun `the database's answer is read`() {
    val reply =
        JSONObject(
            """{"registered":true,"children":[{"child_id":"ali","child_name":"Ali","demo_mode":true,
               "daily_limit":20,"screen_time_limit":90,
               "other_phones":[{"day":"$monday","seen":4,"hidden":0,"screen_time_ms":60000}]},
               {"child_id":"sara","child_name":"Sara","demo_mode":false,"daily_limit":0,
               "screen_time_limit":0}],"rejected":[{"id":"s9","reason":"invalid"}]}""",
        )
    val children = SyncMessages.children(reply)
    assertEquals(Child("ali", "Ali", true, 20, 90, children[0].otherPhones), children[0])
    assertEquals(4, children[0].otherPhones.on(monday).seen)
    assertEquals(Child("sara", "Sara"), children[1])
    assertEquals(mapOf("s9" to "invalid"), SyncMessages.rejected(reply))
    assertEquals(emptyMap<String, String>(), SyncMessages.rejected(JSONObject()))
  }

  @Test
  fun `waits longer after each failure, up to 5 minutes`() {
    assertEquals(
        listOf(0L, 1L, 2L, 4L, 5L, 5L),
        listOf(0, 1, 2, 3, 4, 500).map { Backoff.delayMs(it) / minute },
    )
  }

  // ---------------------------------------------------------------- saving

  @Test
  fun `everything is the same after saving`() {
    val state =
        ready
            .copy(parentId = "p1", children = listOf(ali.copy(otherPhones = OtherPhones(mapOf(monday to DailyUse(1, 1, 1))))))
            .start("s1", "ali")
            .addShorts(monday, 2, 1)
            .setScreenTime(monday, 3 * minute, listOf(AppTime("a", "A \"b\" ü", minute)))
            .openGap(Gap.Kind.STOPPED, t0)
            .withBatch("b1", t0)
            .accepted("b1", mapOf("s1" to "invalid"), t0)
            .stop(t0 + minute)
            .start("s2", "ali", t0 + 2 * minute)
            .addShorts(tuesday, 1, 0)
            .withBatch("b2", t0)
            .copy(dataLost = true)
    assertEquals(state, saved(state))
    assertEquals(ChildModeState(), saved(ChildModeState()))
  }

  @Test
  fun `damaged text is noticed`() {
    val text = ChildModeJson.write(ready.start("s1", "ali").addShorts(monday, 1, 0))
    val damaged =
        listOf(
            "",
            "{}",
            "null",
            text.dropLast(10),
            text.replace("\"format\":1", "\"format\":7"),
            text.replace("startedAtMs", "startedAt"),
            text.replace("[1,0,0]", "[1,0]"),
            ChildModeJson.write(ready.start("s1", "ali").openGap(Gap.Kind.STOPPED, t0))
                .replace("STOPPED", "OTHER"),
        )
    damaged.forEach { assertThrows(it, JSONException::class.java) { ChildModeJson.read(it) } }
  }

  // -------------------------------------------------------------- midnight

  @Test
  fun `a session is split at midnight, today first`() {
    val parts =
        DayParts.of(day + 23 * 60 * minute, 3 * day + 10, 7, { it / day * day }, { "day${it / day}" })
    assertEquals(
        listOf(
            DayPart("day3", 3 * day, 3 * day + 10),
            DayPart("day2", 2 * day, 3 * day),
            DayPart("day1", day + 23 * 60 * minute, 2 * day),
        ),
        parts,
    )
    assertEquals(1, DayParts.of(0, 5 * day, 1, { it / day * day }, { "" }).size)
    assertEquals(0, DayParts.of(10, 10, 7, { it / day * day }, { "" }).size)
  }
}
