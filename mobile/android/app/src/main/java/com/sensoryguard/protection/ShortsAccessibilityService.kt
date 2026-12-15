package com.sensoryguard.protection

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Watches the YouTube app and notices when the Shorts player is open and when
 * a new Short starts. In test mode it covers every new Short with the black
 * overlay; later the AI decision will choose which Shorts to cover.
 *
 * Shorts are recognised by YouTube's view ids ("reel_…"). YouTube can rename
 * these in an update, so the ids are kept in one list below.
 */
class ShortsAccessibilityService : AccessibilityService() {

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: OverlayController

  private var inShorts = false
  private var lastShortAt = 0L
  private var lastTreeCheckAt = 0L

  override fun onServiceConnected() {
    super.onServiceConnected()
    overlay = OverlayController(this)
    instance = this
  }

  override fun onDestroy() {
    if (::overlay.isInitialized) overlay.hide()
    if (instance === this) instance = null
    handler.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  override fun onInterrupt() = Unit

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    val pkg = event.packageName?.toString() ?: return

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
    if (overlay.isShowing) return
    lastShortAt = now

    ProtectionStore.recordShort(this)
    if (ProtectionStore.isTestMode(this)) {
      overlay.show("Test mode is on: SensoryGuard covers every Short.")
    }
  }

  private fun leaveShorts() {
    inShorts = false
    overlay.hide()
  }

  /** Shows the cover now (used by the "test cover" button in the app). */
  fun showTestOverlay() {
    overlay.show("This is a test cover from the SensoryGuard app.")
  }

  /** Removes the cover and swipes up to the next Short. */
  fun skipToNextShort() {
    overlay.hide()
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

    /** A scrolled view at least this tall (share of the screen) is the Shorts pager. */
    private const val FULL_SCREEN_RATIO = 0.6f

    /** The running service, if Accessibility is switched on. */
    @Volatile
    var instance: ShortsAccessibilityService? = null
      private set
  }
}
