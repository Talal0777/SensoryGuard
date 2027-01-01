package com.sensoryguard.protection.childmode

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.graphics.Rect
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo

/**
 * Reads the windows on the screen for child mode: which app each belongs to
 * and which screen of it is open. [WindowRules] decides what to cover.
 */
internal class WindowWatcher(private val service: AccessibilityService) {

  private class Opened(val packageName: String, val className: String)

  /** The last screen that opened in each window. Only the event names it. */
  private val opened = LinkedHashMap<Int, Opened>()
  /** The app in front, apart from questions that Android asks about it. */
  private var lastApp: String? = null
  private var onTop = emptySet<Int>()
  /** Those that were there when the child went home, and never closed since. */
  private var leaving = emptySet<Int>()
  private var letGo = emptySet<Int>()

  fun reset() {
    opened.clear()
    lastApp = null
    onTop = emptySet()
    leaving = emptySet()
    letGo = emptySet()
  }

  fun remember(event: AccessibilityEvent) {
    if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val packageName = event.packageName?.toString() ?: return
    val className = event.className?.toString() ?: return
    // Parts of a screen ("android.widget.…") do not say which screen it is.
    if (className.startsWith("android.") && opened[event.windowId]?.packageName == packageName) {
      return
    }
    opened.remove(event.windowId)
    opened[event.windowId] = Opened(packageName, className)
    while (opened.size > MAX_REMEMBERED) opened.remove(opened.keys.first())
  }

  /** What to cover now. */
  fun plan(screenTimeUp: Boolean): CoverPlan {
    val home = InstalledApps.home(service)
    val listed =
        service.windows.filter { it.type in WATCHED_TYPES }.mapNotNull { describe(it, home) }
    val seen = if (listed.any(SeenWindow::isApp)) listed else listed + listOfNotNull(front(home))
    onTop =
        seen.filter { !it.isApp && it.inUse && it.verdict == AppRules.Verdict.LOCKED }
            .map(SeenWindow::id)
            .toSet()
    // Once such a window has closed, it can be covered again.
    letGo = letGo intersect onTop
    leaving = leaving intersect onTop
    return WindowRules.plan(
        seen,
        screen(),
        screenTimeUp,
        isInCall(),
        service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true,
        letGo,
    )
  }

  /** The child goes home now. */
  fun leavingWindowsOnTop() {
    leaving = onTop
  }

  /** Some time later: what did not close by going home would stay for ever. */
  fun letGoOfWindowsOnTop() {
    letGo = letGo + leaving
    leaving = emptySet()
  }

  private fun describe(window: AccessibilityWindowInfo, home: Set<String>): SeenWindow? {
    val known = opened[window.id]
    val packageName = window.root?.packageName?.toString() ?: known?.packageName ?: return null
    val className = known?.takeIf { it.packageName == packageName }?.className
    val isApp = window.type == AccessibilityWindowInfo.TYPE_APPLICATION
    val inUse = window.isActive || window.isFocused
    val verdict = verdict(packageName, className)
    val isQuestion = className?.contains("GrantPermissions") == true
    if (isApp && inUse && !isQuestion && packageName !in NOT_AN_APP) lastApp = packageName
    val bounds = Rect().also(window::getBoundsInScreen)
    return SeenWindow(
        window.id,
        verdict,
        isHome = packageName in home,
        isApp,
        inUse,
        Box(bounds.left, bounds.top, bounds.right, bounds.bottom),
    )
  }

  /** If Android lists no app: the screen that it says is in use. */
  private fun front(home: Set<String>): SeenWindow? {
    val root = service.rootInActiveWindow ?: return null
    val packageName = root.packageName?.toString() ?: return null
    // That can also be our own cover, which was touched.
    if (packageName == service.packageName) return null
    val className = opened[root.windowId]?.takeIf { it.packageName == packageName }?.className
    return SeenWindow(
        root.windowId,
        verdict(packageName, className),
        isHome = packageName in home,
        isApp = true,
        inUse = true,
        screen(),
    )
  }

  private fun verdict(packageName: String, className: String?): AppRules.Verdict {
    val allowed = ChildMode.state(service).allowedApps
    val verdict =
        InstalledApps.rules(service).verdict(packageName, className, allowed, lastApp)
    if (verdict != AppRules.Verdict.UNKNOWN) return verdict
    // Perhaps it was installed a moment ago.
    return InstalledApps.latestRules(service).verdict(packageName, className, allowed, lastApp)
  }

  /** The screen of [packageName], if one of its windows is visible. */
  fun rootOf(packageName: String): AccessibilityNodeInfo? =
      service.windows
          .filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }
          .firstNotNullOfOrNull { window ->
            window.root?.takeIf { it.packageName?.toString() == packageName }
          }

  fun isHomeInFront(): Boolean {
    val packageName = service.rootInActiveWindow?.packageName?.toString()
    return packageName != null && packageName in InstalledApps.home(service)
  }

  /** True while a phone call rings or is going on. */
  fun isInCall(): Boolean =
      when (service.getSystemService(AudioManager::class.java)?.mode) {
        AudioManager.MODE_RINGTONE,
        AudioManager.MODE_IN_CALL,
        MODE_CALL_SCREENING -> true
        else -> false
      }

  /**
   * True during any call, also one over the internet, and while an alarm rings
   * or the app for one of these is in front, such as the emergency call screen.
   */
  fun isBusyWithCallOrAlarm(): Boolean {
    val audio = service.getSystemService(AudioManager::class.java)
    if (isInCall() || audio?.mode == AudioManager.MODE_IN_COMMUNICATION) return true
    val alarmRings =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            audio?.activePlaybackConfigurations?.any {
              it.audioAttributes.usage == AudioAttributes.USAGE_ALARM
            } == true
    if (alarmRings) return true
    val rules = InstalledApps.rules(service)
    return service.windows.any { window ->
      window.type == AccessibilityWindowInfo.TYPE_APPLICATION &&
          (window.isActive || window.isFocused) &&
          window.root?.packageName?.toString()?.let(rules::isForCallsOrAlarms) == true
    }
  }

  private fun screen(): Box {
    val manager = service.getSystemService(WindowManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val bounds = manager.maximumWindowMetrics.bounds
      return Box(bounds.left, bounds.top, bounds.right, bounds.bottom)
    }
    val size = android.graphics.Point()
    @Suppress("DEPRECATION") manager.defaultDisplay.getRealSize(size)
    return Box(0, 0, size.x, size.y)
  }

  private companion object {
    const val MAX_REMEMBERED = 30

    /** Keyboards and our own cover are not in this list: never covered. */
    val WATCHED_TYPES =
        setOf(AccessibilityWindowInfo.TYPE_APPLICATION, AccessibilityWindowInfo.TYPE_SYSTEM)

    val NOT_AN_APP = setOf("android", "com.android.systemui")

    /** AudioManager.MODE_CALL_SCREENING, which needs Android 11. */
    const val MODE_CALL_SCREENING = 4
  }
}
