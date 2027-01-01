package com.sensoryguard.protection.childmode

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Turns child mode's state into text for saving, and back. */
object ChildModeJson {
  private const val FORMAT = 1

  fun write(state: ChildModeState): String =
      JSONObject()
          .put("format", FORMAT)
          .put("registered", state.registered)
          .put("parentId", state.parentId)
          .put("sendSingly", state.sendSingly)
          .put("dataLost", state.dataLost)
          .put("dataLossSent", state.dataLossSent)
          .put("allowedApps", JSONArray(state.allowedApps.sorted()))
          .put("children", array(state.children, ::childJson))
          .put("sessions", array(state.sessions, ::sessionJson))
          .putOpt("batch", state.batch?.let(::batchJson))
          .toString()

  /** Throws [JSONException] if the text is damaged. */
  fun read(text: String): ChildModeState {
    val json = JSONObject(text)
    if (json.getInt("format") != FORMAT) throw JSONException("unknown format")
    try {
      val sessions = list(json.getJSONArray("sessions"), ::session)
      if (sessions.dropLast(1).any { it.isRunning }) throw JSONException("two running sessions")
      return ChildModeState(
          registered = json.getBoolean("registered"),
          parentId = json.getString("parentId"),
          sendSingly = json.getBoolean("sendSingly"),
          dataLost = json.getBoolean("dataLost"),
          dataLossSent = json.getBoolean("dataLossSent"),
          allowedApps =
              json.getJSONArray("allowedApps").let { apps ->
                (0 until apps.length()).map(apps::getString).toSet()
              },
          children = list(json.getJSONArray("children"), ::child),
          sessions = sessions,
          batch = json.optJSONObject("batch")?.let(::batch),
      )
    } catch (e: IllegalArgumentException) {
      throw JSONException(e.toString())
    }
  }

  private fun childJson(child: Child) =
      JSONObject()
          .put("id", child.id)
          .put("name", child.name)
          .put("demoMode", child.demoMode)
          .put("dailyLimit", child.dailyLimit)
          .put("screenTimeLimit", child.screenTimeLimit)
          .put("otherPhones", child.otherPhones.toJson())

  private fun child(json: JSONObject) =
      Child(
          json.getString("id"),
          json.getString("name"),
          json.getBoolean("demoMode"),
          json.getInt("dailyLimit"),
          json.getInt("screenTimeLimit"),
          OtherPhones.fromJson(json.getJSONArray("otherPhones")),
      )

  private fun sessionJson(session: Session) =
      JSONObject()
          .put("id", session.id)
          .put("childId", session.childId)
          .put("childName", session.childName)
          .put("startedAtMs", session.startedAtMs)
          .put("boot", session.startedAt.boot)
          .put("elapsedMs", session.startedAt.elapsedMs)
          .putOpt("endedAtMs", session.endedAtMs)
          .putOpt("endedBy", session.endedBy?.name)
          .put("days", daysJson(session.days))
          .put(
              "apps",
              JSONObject().also { days ->
                session.apps.forEach { (day, apps) ->
                  days.put(
                      day,
                      array(apps) {
                        JSONObject()
                            .put("package", it.packageName)
                            .put("name", it.name)
                            .put("ms", it.ms)
                      },
                  )
                }
              },
          )
          .put("unsent", daysJson(session.unsent))
          .put(
              "gaps",
              array(session.gaps) {
                JSONObject()
                    .put("kind", it.kind.name)
                    .put("fromMs", it.fromMs)
                    .putOpt("toMs", it.toMs)
              },
          )
          .put("version", session.version)
          .put("acceptedVersion", session.acceptedVersion)
          .put("refusals", session.refusals)
          .put("refusedAtMs", session.refusedAtMs)
          .put("givenUp", session.givenUp)

  private fun session(json: JSONObject) =
      Session(
          id = json.getString("id"),
          childId = json.getString("childId"),
          childName = json.getString("childName"),
          startedAtMs = json.getLong("startedAtMs"),
          startedAt = BootTime(json.getInt("boot"), json.getLong("elapsedMs")),
          endedAtMs = if (json.has("endedAtMs")) json.getLong("endedAtMs") else null,
          endedBy =
              if (json.has("endedBy")) Session.EndedBy.valueOf(json.getString("endedBy")) else null,
          days = days(json.getJSONObject("days")),
          apps =
              json.getJSONObject("apps").let { days ->
                days.keys().asSequence().associateWith { day ->
                  list(days.getJSONArray(day)) {
                    AppTime(it.getString("package"), it.getString("name"), it.getLong("ms"))
                  }
                }
              },
          unsent = days(json.getJSONObject("unsent")),
          gaps =
              list(json.getJSONArray("gaps")) {
                Gap(
                    Gap.Kind.valueOf(it.getString("kind")),
                    it.getLong("fromMs"),
                    if (it.has("toMs")) it.getLong("toMs") else null,
                )
              },
          version = json.getInt("version"),
          acceptedVersion = json.getInt("acceptedVersion"),
          refusals = json.getInt("refusals"),
          refusedAtMs = json.getLong("refusedAtMs"),
          givenUp = json.getBoolean("givenUp"),
      )

  private fun batchJson(batch: Batch) =
      JSONObject()
          .put("id", batch.id)
          .put(
              "sessions",
              JSONObject().also { sessions ->
                batch.sessions.forEach { (id, part) ->
                  sessions.put(
                      id,
                      JSONObject().put("version", part.version).put("counts", daysJson(part.counts)),
                  )
                }
              },
          )

  private fun batch(json: JSONObject): Batch {
    val sessions = json.getJSONObject("sessions")
    return Batch(
        json.getString("id"),
        sessions.keys().asSequence().associateWith { id ->
          val part = sessions.getJSONObject(id)
          Batch.Part(part.getInt("version"), days(part.getJSONObject("counts")))
        },
    )
  }

  private fun daysJson(days: Map<String, DailyUse>) =
      JSONObject().also { json ->
        days.forEach { (day, use) ->
          json.put(day, JSONArray().put(use.seen).put(use.hidden).put(use.screenTimeMs))
        }
      }

  private fun days(json: JSONObject): Map<String, DailyUse> =
      json.keys().asSequence().associateWith { day ->
        val use = json.getJSONArray(day)
        DailyUse(use.getInt(0), use.getInt(1), use.getLong(2))
      }

  private fun <T> array(items: List<T>, toJson: (T) -> JSONObject): JSONArray =
      JSONArray().also { json -> items.forEach { json.put(toJson(it)) } }

  private fun <T> list(json: JSONArray, read: (JSONObject) -> T): List<T> =
      (0 until json.length()).map { read(json.getJSONObject(it)) }
}
