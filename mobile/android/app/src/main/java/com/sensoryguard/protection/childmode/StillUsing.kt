package com.sensoryguard.protection.childmode

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager

/**
 * Asks "Is the child still using this phone?" when the phone is unlocked after
 * a long break (see [ScreenBreak]), so that the parent's own use is not counted
 * for the child. It stays until it is answered, and child mode goes on
 * meanwhile. The protection service has one of these.
 */
internal class StillUsing(
    private val service: AccessibilityService,
    private val windows: WindowWatcher,
) {
  private val handler = Handler(Looper.getMainLooper())
  private val view = StillUsingView(service)
  private var following = false
  private var due = false

  val isShowing: Boolean
    get() = view.isShowing

  private val screenEvents =
      object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
          when (intent.action) {
            Intent.ACTION_SCREEN_OFF -> onScreenOff()
            // Without a screen lock, Android may not say that it was unlocked.
            Intent.ACTION_SCREEN_ON -> if (!isLocked()) onUnlocked()
            Intent.ACTION_USER_PRESENT -> onUnlocked()
          }
        }
      }

  /** While it waits for an answer: a call or an alarm goes first. */
  private val check =
      object : Runnable {
        override fun run() {
          handler.removeCallbacks(this)
          if (!due) return
          look()
          if (due) handler.postDelayed(this, CHECK_MS)
        }
      }

  /** Child mode is on. */
  fun start() {
    if (following) return
    following = true
    val events =
        IntentFilter().apply {
          addAction(Intent.ACTION_SCREEN_OFF)
          addAction(Intent.ACTION_SCREEN_ON)
          addAction(Intent.ACTION_USER_PRESENT)
        }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      service.registerReceiver(screenEvents, events, Context.RECEIVER_NOT_EXPORTED)
    } else {
      service.registerReceiver(screenEvents, events)
    }
    // The phone was restarted, or Android had stopped SensoryGuard.
    if (isLocked()) onScreenOff() else onUnlocked()
  }

  /** Child mode is over, or the service stops. */
  fun stop() {
    if (!following) return
    following = false
    due = false
    handler.removeCallbacks(check)
    view.hide()
    try {
      service.unregisterReceiver(screenEvents)
    } catch (ignored: IllegalArgumentException) {
      // Android has already removed it.
    }
  }

  private fun onScreenOff() {
    save(service, read(service)?.screenOff(ChildModeLock.now(service)))
    // It is asked again after the next unlock.
    due = false
    handler.removeCallbacks(check)
    view.hide()
  }

  private fun onUnlocked() {
    val last = read(service)
    if (last == null || !last.isLong(ChildModeLock.now(service))) {
      begin(service)
      return
    }
    // The break is over only once the question is answered.
    due = true
    check.run()
  }

  private fun look() {
    when (ReminderRules.next(due, view.isShowing, isLocked(), windows.isBusyWithCallOrAlarm())) {
      ReminderRules.Step.NOTHING -> Unit
      ReminderRules.Step.HIDE -> view.hide()
      ReminderRules.Step.SHOW -> show()
    }
  }

  private fun show() {
    val name = ChildMode.state(service).running?.childName ?: return
    val shown =
        view.show(
            name,
            onParent = {
              // First, as Android lets a visible window open the app at once.
              open(OpenRequest.Screen.ENTER_PIN)
              answered()
            },
            onChild = ::answered,
        )
    if (shown) {
      // An open app goes to the background, so a video stops and no time or
      // Short counts for the child in the meantime.
      if (!windows.isHomeInFront()) {
        service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
      }
    } else {
      due = false // It cannot be shown now; after the next unlock it can.
    }
  }

  private fun answered() {
    due = false
    handler.removeCallbacks(check)
    begin(service)
    view.hide()
  }

  private fun open(screen: OpenRequest.Screen) {
    try {
      service.startActivity(OpenRequest.intent(service, screen))
    } catch (ignored: RuntimeException) {
      // The parent can still open SensoryGuard from the home screen.
    }
  }

  private fun isLocked(): Boolean =
      service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true ||
          service.getSystemService(PowerManager::class.java)?.isInteractive == false

  companion object {
    private const val PREFS = "sensoryguard_child_mode_break"
    private const val KEY_BOOT = "boot"
    private const val KEY_ELAPSED = "elapsedMs"
    private const val KEY_OFF = "screenOff"
    private const val CHECK_MS = 1_000L

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** The phone is in use now: a break counts from here. */
    fun begin(context: Context) = save(context, ScreenBreak(ChildModeLock.now(context)))

    private fun save(context: Context, last: ScreenBreak?) {
      if (last == null) return
      prefs(context)
          .edit()
          .putInt(KEY_BOOT, last.at.boot)
          .putLong(KEY_ELAPSED, last.at.elapsedMs)
          .putBoolean(KEY_OFF, last.isOff)
          .apply()
    }

    private fun read(context: Context): ScreenBreak? {
      val p = prefs(context)
      if (!p.contains(KEY_ELAPSED)) return null
      return ScreenBreak(
          BootTime(p.getInt(KEY_BOOT, 0), p.getLong(KEY_ELAPSED, 0L)),
          p.getBoolean(KEY_OFF, false),
      )
    }
  }
}
