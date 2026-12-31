package com.sensoryguard.protection

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import org.json.JSONException
import org.json.JSONObject

/**
 * Sends requests to our Supabase project from the background, where the
 * JavaScript side of the app does not run.
 *
 * The address and key are the same as in src/backend/supabase.ts (a test
 * checks that). Both are public; the secret key must never be put here.
 */
internal object SupabaseApi {
  private const val URL = "https://vgstxcrnhntnvpjishey.supabase.co"
  private const val KEY = "sb_publishable_4_RiVEdlASsTKQfjtT3wEw_3HaU_2fQ"

  private const val TIMEOUT_MS = 15_000

  /** Changed only by tests. */
  var address = URL

  /** The server's answer: its HTTP status and JSON ("{}" if it sent none). */
  class Reply(val status: Int, val json: JSONObject) {
    val ok = status in 200..299

    /** Supabase's name for the problem, for example "session_not_found". */
    val problem: String
      get() = json.optString("error_code").ifEmpty { json.optString("code") }
  }

  /** Sends [body] to [path]. Returns null if there was no answer. */
  fun post(path: String, body: JSONObject, accessToken: String? = null): Reply? {
    val connection = URI.create(address + path).toURL().openConnection() as HttpURLConnection
    return try {
      connection.requestMethod = "POST"
      connection.connectTimeout = TIMEOUT_MS
      connection.readTimeout = TIMEOUT_MS
      connection.doOutput = true
      connection.setRequestProperty("apikey", KEY)
      connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
      if (accessToken != null) {
        connection.setRequestProperty("Authorization", "Bearer $accessToken")
      }
      connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
      val status = connection.responseCode
      val stream = if (status < 400) connection.inputStream else connection.errorStream
      val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
      Reply(status, parse(text))
    } catch (ignored: IOException) {
      null
    } finally {
      connection.disconnect()
    }
  }

  private fun parse(text: String): JSONObject =
      try {
        JSONObject(text)
      } catch (ignored: JSONException) {
        JSONObject()
      }
}
