package com.sensoryguard.protection

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * SensoryGuard's protection service.
 *
 * - Watches the YouTube app, notices when the Shorts player is open and when
 *   a new Short starts, and covers a Short when the parent's controls say so
 *   (demo mode, or the daily Shorts limit is used up).
 * - Covers other apps once the daily screen time limit is used up. Calls,
 *   messages, Settings and SensoryGuard always stay usable.
 * - Reports to the parent (see [CloudReporter]).
 *
 * Shorts are recognised by YouTube's view ids ("reel_…"). YouTube can rename
 * these in an update, so the ids are kept in one list below.
 */
class ShortsAccessibilityService : AccessibilityService() {

  /** What the cover on screen is for, if one is showing. */
  private enum class Cover {
    SHORT,
    SCREEN_TIME,
  }

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: OverlayController

  private var cover: Cover? = null
  private var inShorts = false
  private var lastShortAt = 0L
  private var lastTreeCheckAt = 0L

  /** Tells the parent every few minutes that protection is running. */
  private val heartbeatLoop =
      object : Runnable {
        override fun run() {
          CloudReporter.heartbeat(this@ShortsAccessibilityService)
          handler.postDelayed(this, CloudReporter.HEARTBEAT_INTERVAL_MS)
        }
      }

  /** Notices when the screen time limit runs out while an app stays open. */
  private val screenTimeLoop =
      object : Runnable {
        override fun run() {
          rootInActiveWindow?.packageName?.toString()?.let { onAppInFront(it, null) }
          handler.postDelayed(this, SCREEN_TIME_CHECK_MS)
        }
      }

  override fun onServiceConnected() {
    super.onServiceConnected()
    overlay = OverlayController(this)
    handler.removeCallbacks(heartbeatLoop)
    handler.removeCallbacks(screenTimeLoop)
    heartbeatLoop.run()
    handler.postDelayed(screenTimeLoop, SCREEN_TIME_CHECK_MS)
  }

  /** Called when protection is switched off in Accessibility settings. */
  override fun onUnbind(intent: Intent?): Boolean {
    handler.removeCallbacks(heartbeatLoop)
    handler.removeCallbacks(screenTimeLoop)
    // The settings change may take a moment to be visible: report after it.
    CloudReporter.heartbeatAfter(this, UNBIND_REPORT_DELAY_MS)
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    if (::overlay.isInitialized) overlay.hide()
    handler.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  override fun onInterrupt() = Unit

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    // Timers can be delayed while the phone sleeps; using it catches up.
    CloudReporter.heartbeatIfDue(this)
    val pkg = event.packageName?.toString() ?: return

    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      if (onAppInFront(pkg, event.className)) return
    }
    // While the screen time cover is up, nothing else changes the screen.
    if (cover == Cover.SCREEN_TIME) return

    if (pkg != YOUTUBE_PACKAGE) {
      // Another app came to the front: leave Shorts and remove the cover.
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
          pkg != packageName &&
          pkg !in IGNORED_PACKAGES) {
        leaveShorts()
      }
      return
    }

    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> onYouTubeScrolled(event)
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED,
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> checkShortsVisible(force = false)
    }
  }

  // ------------------------------------------------------------ screen time

  /**
   * An app is in front. Covers it if the screen time limit is used up.
   * Returns true if the event needs no further handling.
   */
  private fun onAppInFront(pkg: String, className: CharSequence?): Boolean {
    // SensoryGuard's own cover and the notification shade or keyboard do not
    // change which app the child is using.
    val ownActivity = className?.toString()?.startsWith(packageName) == true
    if ((pkg == packageName && !ownActivity) || pkg in IGNORED_PACKAGES) {
      return cover == Cover.SCREEN_TIME
    }

    if (ScreenTime.isAlwaysAllowed(this, pkg)) {
      if (cover == Cover.SCREEN_TIME) hideCover()
      return false
    }

    val limitMinutes = ProtectionStore.screenTimeLimitMinutes(this)
    val limitReached =
        limitMinutes > 0 && ScreenTime.todayTotalMs(this) >= limitMinutes * MINUTE_MS
    if (limitReached) {
      if (cover != Cover.SCREEN_TIME) {
        hideCover()
        inShorts = false
        showCover(Cover.SCREEN_TIME, screenTimeCover(limitMinutes))
      }
      return true
    }

    if (cover == Cover.SCREEN_TIME) hideCover()
    return false
  }

  private fun screenTimeCover(limitMinutes: Int) =
      OverlayController.Content(
          title = "Screen time is up for today",
          message =
              "You have used ${formatMinutes(limitMinutes)} today, the limit your parent set. " +
                  "You can still make calls and send messages.",
          buttonText = "Go to home screen",
          onButton = {
            hideCover()
            performGlobalAction(GLOBAL_ACTION_HOME)
          },
      )

  private fun formatMinutes(minutes: Int): String {
    val hours = minutes / 60
    val rest = minutes % 60
    return when {
      hours == 0 -> "$rest min"
      rest == 0 -> if (hours == 1) "1 hour" else "$hours hours"
      else -> "$hours h $rest min"
    }
  }

  // ----------------------------------------------------------------- Shorts

  /**
   * Swiping to the next Short scrolls a full-screen list. Scrolling comments
   * or the description only moves part of the screen, so it is ignored.
   * YouTube renames its views between versions, so the size of the scrolled
   * view is used rather than its name.
   */
  private fun onYouTubeScrolled(event: AccessibilityEvent) {
    if (!inShorts) checkShortsVisible(force = true)
    val source = event.source
    val fullScreen = isFullScreen(source)
    val counts = inShorts && (fullScreen || isShortsList(source))
    val id = source?.viewIdResourceName?.substringAfter(":id/") ?: "none"
    val kind = (source?.className ?: event.className)?.toString()?.substringAfterLast('.') ?: "?"
    ProtectionStore.setDebugInfo(
        this,
        "Last scroll: $id ($kind), full screen: ${yesNo(fullScreen)}, " +
            "in Shorts: ${yesNo(inShorts)}, counted: ${yesNo(counts)}",
    )
    if (counts) onNewShort()
  }

  private fun yesNo(value: Boolean) = if (value) "yes" else "no"

  /** True if the view covers most of the screen height (or cannot be measured). */
  private fun isFullScreen(node: AccessibilityNodeInfo?): Boolean {
    if (node == null) return true
    val bounds = Rect()
    node.getBoundsInScreen(bounds)
    return bounds.height() >= resources.displayMetrics.heightPixels * FULL_SCREEN_RATIO
  }

  /** Looks for the Shorts player in YouTube's screen (at most twice a second). */
  private fun checkShortsVisible(force: Boolean) {
    val now = SystemClock.elapsedRealtime()
    if (!force && now - lastTreeCheckAt < TREE_CHECK_INTERVAL_MS) return
    lastTreeCheckAt = now

    val root = rootInActiveWindow ?: return
    val visible = SHORTS_VIEW_IDS.any { id ->
      root.findAccessibilityNodeInfosByViewId("$YOUTUBE_PACKAGE:id/$id").isNotEmpty()
    }
    if (visible && !inShorts) {
      inShorts = true
      ProtectionStore.setDebugInfo(this, "Shorts player opened")
      // Pick up changes the parent made recently.
      CloudReporter.refreshSettingsIfStale(this)
      onNewShort() // opening Shorts starts the first Short
    } else if (!visible && inShorts) {
      ProtectionStore.setDebugInfo(this, "Shorts player closed")
      leaveShorts()
    }
  }

  private fun isShortsList(node: AccessibilityNodeInfo?): Boolean {
    val id = node?.viewIdResourceName ?: return false
    return SHORTS_LIST_IDS.any { id.endsWith(":id/$it") }
  }

  private fun onNewShort() {
    val now = SystemClock.elapsedRealtime()
    // One swipe produces several scroll events; count it once.
    if (now - lastShortAt < NEW_SHORT_DEBOUNCE_MS) return
    if (cover != null) return
    lastShortAt = now

    val day = CloudReporter.today()
    val seenToday = ProtectionStore.recordShort(this, day)
    val limit = ProtectionStore.dailyLimit(this)
    val content =
        when {
          limit in 1 until seenToday -> limitReachedCover(limit)
          ProtectionStore.isDemoMode(this) -> hiddenShortCover()
          else -> null
        }
    if (content != null) showCover(Cover.SHORT, content)
    val hidden = content != null && overlay.isShowing
    if (hidden) ProtectionStore.recordHidden(this, day)
    CloudReporter.recordShort(this, hidden)
  }

  private fun hiddenShortCover() =
      OverlayController.Content(
          title = "This Short was hidden",
          message = "SensoryGuard covered this Short to keep you safe.",
          buttonText = "Next Short",
          onButton = ::skipToNextShort,
      )

  private fun limitReachedCover(limit: Int) =
      OverlayController.Content(
          title = "Daily limit reached",
          message =
              "You have watched $limit ${if (limit == 1) "Short" else "Shorts"} today, " +
                  "the limit your parent set. You can watch more tomorrow.",
          buttonText = "Close YouTube",
          onButton = ::closeShorts,
      )

  private fun leaveShorts() {
    inShorts = false
    if (cover == Cover.SHORT) hideCover()
  }

  /** Removes the cover and goes to the home screen. */
  private fun closeShorts() {
    leaveShorts()
    performGlobalAction(GLOBAL_ACTION_HOME)
  }

  /** Removes the cover and swipes up to the next Short. */
  private fun skipToNextShort() {
    hideCover()
    lastShortAt = SystemClock.elapsedRealtime() - NEW_SHORT_DEBOUNCE_MS
    if (!inShorts) return
    handler.postDelayed({ swipeUp() }, 150)
  }

  private fun swipeUp() {
    val metrics = resources.displayMetrics
    val x = metrics.widthPixels / 2f
    val path =
        Path().apply {
          moveTo(x, metrics.heightPixels * 0.75f)
          lineTo(x, metrics.heightPixels * 0.25f)
        }
    val gesture =
        GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, 250))
            .build()
    dispatchGesture(gesture, null, null)
  }

  // ----------------------------------------------------------------- cover

  private fun showCover(kind: Cover, content: OverlayController.Content) {
    overlay.show(content)
    cover = if (overlay.isShowing) kind else null
  }

  private fun hideCover() {
    overlay.hide()
    cover = null
  }

  companion object {
    const val YOUTUBE_PACKAGE = "com.google.android.youtube"

    /** Views that only exist while the Shorts player is on screen. */
    private val SHORTS_VIEW_IDS =
        listOf("reel_player_page_container", "reel_recycler", "reel_watch_player")

    /** The list that scrolls when the child swipes to another Short. */
    private val SHORTS_LIST_IDS = listOf("reel_recycler", "reel_watch_fragment_root")

    /** Window changes from these never mean "the child left YouTube". */
    private val IGNORED_PACKAGES =
        setOf("com.android.systemui", "com.google.android.inputmethod.latin")

    private const val TREE_CHECK_INTERVAL_MS = 500L
    private const val NEW_SHORT_DEBOUNCE_MS = 800L
    private const val UNBIND_REPORT_DELAY_MS = 1_500L
    private const val SCREEN_TIME_CHECK_MS = 60_000L
    private const val MINUTE_MS = 60_000L

    /** A scrolled view at least this tall (share of the screen) is the Shorts pager. */
    private const val FULL_SCREEN_RATIO = 0.6f
  }
}
