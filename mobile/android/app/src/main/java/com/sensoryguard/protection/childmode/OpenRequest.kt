package com.sensoryguard.protection.childmode

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.sensoryguard.MainActivity

/**
 * Which screen the app should open, asked by the quick settings button, the
 * notification or the "still using" question. It only opens a screen: nothing
 * is started or stopped, so it does no harm if another app asks for it.
 */
internal object OpenRequest {
  enum class Screen {
    GIVE_PHONE,
    CHILD_MODE,
    ENTER_PIN,
  }

  private const val EXTRA = "com.sensoryguard.open"

  private var pending: Screen? = null
  /** Called on the main thread when the app is open already. */
  @Volatile var onRequest: (() -> Unit)? = null

  fun intent(context: Context, screen: Screen): Intent =
      Intent(context, MainActivity::class.java)
          // Its own action, so that Android keeps the three apart.
          .setAction("$EXTRA.${screen.name}")
          .putExtra(EXTRA, screen.name)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  fun pendingIntent(context: Context, screen: Screen): PendingIntent =
      PendingIntent.getActivity(
          context,
          0,
          intent(context, screen),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

  /** The app was opened with [intent]. */
  fun read(intent: Intent?) {
    // Opened again from the list of recent apps: that is not a new request.
    if (intent == null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    val name =
        try {
          intent.getStringExtra(EXTRA)
        } catch (ignored: RuntimeException) {
          null // Something unreadable from another app.
        }
    val screen = Screen.entries.firstOrNull { it.name == name } ?: return
    synchronized(this) { pending = screen }
    onRequest?.invoke()
  }

  /** The screen to open, given once. */
  @Synchronized
  fun take(): Screen? = pending.also { pending = null }
}
