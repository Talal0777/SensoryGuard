package com.sensoryguard.protection

import android.content.Context
import android.util.Base64
import org.json.JSONException
import org.json.JSONObject

/**
 * The child phone's own sign-in. It is anonymous (no name or email) and is
 * made when the phone is linked for the first time. The database knows the
 * phone by it, so it is kept until the app is removed.
 *
 * Only this object uses it: a sign-in is renewed with a key that changes each
 * time, so two parts of the app renewing it would lock each other out.
 */
internal object DeviceSession {
  private const val PREFS = "sensoryguard_device_session"
  private const val KEY_ACCESS = "accessToken"
  private const val KEY_REFRESH = "refreshToken"
  private const val KEY_EXPIRES_AT = "expiresAtMs"

  /** Renewed a little early, so it cannot run out during a request. */
  private const val EXPIRY_MARGIN_MS = 60_000L

  /** The server's ways of saying that this sign-in is gone for good. */
  private val GONE =
      setOf(
          "refresh_token_not_found",
          "refresh_token_already_used",
          "session_not_found",
          "session_expired",
          "user_not_found",
      )

  private fun prefs(context: Context) =
      context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun exists(context: Context): Boolean = prefs(context).contains(KEY_REFRESH)

  /** The id by which the database knows this phone, or "" if there is none. */
  fun phoneId(context: Context): String {
    val token = prefs(context).getString(KEY_ACCESS, null) ?: return ""
    return try {
      val claims = Base64.decode(token.split('.')[1], Base64.URL_SAFE)
      JSONObject(String(claims, Charsets.UTF_8)).getString("sub")
    } catch (ignored: RuntimeException) {
      ""
    } catch (ignored: JSONException) {
      ""
    }
  }

  /** Forgets this phone's sign-in, when a parent stops sharing their phone. */
  @Synchronized
  fun clear(context: Context) {
    prefs(context).edit().clear().commit()
  }

  /** Signs this phone in, if it is not yet. Returns null if there was no answer. */
  @Synchronized
  fun create(context: Context): Boolean? {
    if (exists(context)) return true
    val reply = SupabaseApi.post("/auth/v1/signup", JSONObject()) ?: return null
    return reply.ok && save(context, reply.json)
  }

  /**
   * A token that proves to the database which phone is calling, renewed when
   * needed. [refused] is a token that the server just did not accept, for
   * example because this phone's clock is wrong. Null if there is none.
   */
  @Synchronized
  fun token(context: Context, refused: String? = null): String? {
    val p = prefs(context)
    val current = p.getString(KEY_ACCESS, null)
    val expiresAt = p.getLong(KEY_EXPIRES_AT, 0L)
    if (current != null &&
        current != refused &&
        System.currentTimeMillis() < expiresAt - EXPIRY_MARGIN_MS) {
      return current
    }
    val refreshToken = p.getString(KEY_REFRESH, null) ?: return null
    val reply =
        SupabaseApi.post(
            "/auth/v1/token?grant_type=refresh_token",
            JSONObject().put("refresh_token", refreshToken),
        ) ?: return null
    if (reply.ok && save(context, reply.json)) return p.getString(KEY_ACCESS, null)
    if (reply.problem in GONE) p.edit().clear().commit()
    return null
  }

  /** Saved to disk at once: the old refresh token no longer works. */
  private fun save(context: Context, session: JSONObject): Boolean {
    val access = session.optString("access_token")
    val refresh = session.optString("refresh_token")
    if (access.isEmpty() || refresh.isEmpty()) return false
    return prefs(context)
        .edit()
        .putString(KEY_ACCESS, access)
        .putString(KEY_REFRESH, refresh)
        .putLong(
            KEY_EXPIRES_AT,
            System.currentTimeMillis() + session.optLong("expires_in") * 1000,
        )
        .commit()
  }
}
