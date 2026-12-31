package com.sensoryguard.protection

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import com.sensoryguard.BuildConfig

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
 * The Shorts player is recognised by YouTube's view ids ("reel_…"). YouTube
 * can rename these in an update, so the ids are kept in lists below.
 *
 * Counting Shorts: each Short is recognised by what it shows (the channel's
 * @name, the title, the music). A Short is counted when a different one is
 * on screen after a swipe. Fast swipes each count once; a swipe that snaps
 * back to the same Short, opening comments or liking a Short do not count.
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
  private var lastTreeCheckAt = 0L
  /** Checks in a row that did not find the Shorts player. */
  private var shortsMissing = 0

  /**
   * Another app's window appeared. It may be only a pop-up over YouTube, so
   * the child has left Shorts only if YouTube is no longer in front.
   */
  private val confirmLeftYouTube =
      Runnable {
        val front = rootInActiveWindow?.packageName?.toString()
        if (front != null && front != YOUTUBE_PACKAGE) leaveShorts()
      }

  /** Decides when a new Short starts (see [ShortCounter]). */
  private val counter = ShortCounter()

  /** Looks at the Short on screen once a swipe has settled. */
  private val checkAfterSwipe = Runnable { checkCurrentShort() }
  /** A second look, for phones that are slow to draw the new Short. */
  private val checkAfterSwipeAgain = Runnable { checkCurrentShort() }
  /** Looks at the Short on screen when YouTube redraws (throttled). */
  private var changeCheckPending = false
  private val checkAfterChange =
      Runnable {
        changeCheckPending = false
        checkCurrentShort()
      }
  /** If Shorts cannot be recognised on this phone, counts each swipe instead. */
  private val countWithoutSignature =
      Runnable {
        if (inShorts && cover == null &&
            counter.onSwipeWithoutSignature(SystemClock.elapsedRealtime())) {
          countNewShort()
        }
      }

  /** Tells the parent every minute that protection is running. */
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
    CloudReporter.onSettingsChanged = ::onParentSettingsChanged
  }

  /** Called when protection is switched off in Accessibility settings. */
  override fun onUnbind(intent: Intent?): Boolean {
    CloudReporter.onSettingsChanged = null
    handler.removeCallbacks(heartbeatLoop)
    handler.removeCallbacks(screenTimeLoop)
    // The settings change may take a moment to be visible: report after it.
    CloudReporter.heartbeatAfter(this, UNBIND_REPORT_DELAY_MS)
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    CloudReporter.onSettingsChanged = null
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
      // Another app's window: leave Shorts if it really took YouTube's place.
      if (inShorts &&
          event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
          pkg != packageName &&
          pkg !in IGNORED_PACKAGES) {
        handler.removeCallbacks(confirmLeftYouTube)
        handler.postDelayed(confirmLeftYouTube, LEAVE_CONFIRM_DELAY_MS)
      }
      return
    }

    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> onYouTubeScrolled(event)
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED,
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> {
        checkShortsVisible(force = false)
        if (inShorts && !changeCheckPending) {
          changeCheckPending = true
          handler.postDelayed(checkAfterChange, CHANGE_CHECK_DELAY_MS)
        }
      }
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
   * Swiping to the next Short scrolls the full-screen Shorts pager. Scrolling
   * comments or the description only moves part of the screen, so it is
   * ignored. The Short is looked at once the swipe has settled.
   */
  private fun onYouTubeScrolled(event: AccessibilityEvent) {
    if (!inShorts) checkShortsVisible(force = true)
    if (!inShorts) return
    val source = event.source
    val pager = isShortsList(source) || isPagerSized(source)
    if (BuildConfig.DEBUG) {
      val id = source?.viewIdResourceName?.substringAfter(":id/") ?: "none"
      ProtectionStore.setDebugInfo(
          this,
          "Last scroll: $id, pager: ${yesNo(pager)}, recognised: ${yesNo(counter.recognised)}",
      )
    }
    if (!pager) return

    counter.onSwipe(SystemClock.elapsedRealtime())
    // One swipe sends many scroll events: look only after the last one.
    handler.removeCallbacks(checkAfterSwipe)
    handler.removeCallbacks(checkAfterSwipeAgain)
    handler.removeCallbacks(countWithoutSignature)
    handler.postDelayed(checkAfterSwipe, SETTLE_DELAY_MS)
    handler.postDelayed(checkAfterSwipeAgain, SETTLE_AGAIN_DELAY_MS)
    if (!counter.recognised) handler.postDelayed(countWithoutSignature, FALLBACK_DELAY_MS)
  }

  private fun yesNo(value: Boolean) = if (value) "yes" else "no"

  /** True if the view covers most of the screen height (or cannot be measured). */
  private fun isPagerSized(node: AccessibilityNodeInfo?): Boolean {
    if (node == null) return true
    val bounds = Rect()
    node.getBoundsInScreen(bounds)
    return bounds.height() >= resources.displayMetrics.heightPixels * PAGER_HEIGHT_RATIO
  }

  /** Looks for the Shorts player in YouTube's screen (at most twice a second). */
  private fun checkShortsVisible(force: Boolean) {
    val now = SystemClock.elapsedRealtime()
    if (!force && now - lastTreeCheckAt < TREE_CHECK_INTERVAL_MS) return
    lastTreeCheckAt = now

    val root = rootInActiveWindow ?: return
    if (root.packageName?.toString() != YOUTUBE_PACKAGE) return
    val visible = SHORTS_VIEW_IDS.any { id ->
      root.findAccessibilityNodeInfosByViewId("$YOUTUBE_PACKAGE:id/$id").isNotEmpty()
    }
    shortsMissing = if (visible) 0 else shortsMissing + 1
    if (visible && !inShorts) {
      inShorts = true
      counter.startSession()
      ProtectionStore.setDebugInfo(this, "Shorts player opened")
      // Pick up changes the parent made recently.
      CloudReporter.refreshSettingsIfStale(this)
      // The first Short starts when Shorts opens: count it once it is drawn.
      handler.postDelayed(checkAfterSwipe, SETTLE_DELAY_MS)
      handler.postDelayed(countWithoutSignature, OPEN_FALLBACK_DELAY_MS)
    } else if (!visible && inShorts && shortsMissing >= MISSES_TO_LEAVE) {
      // YouTube redraws the player between Shorts and for ads, so one miss
      // is not enough: the player must be gone for two checks in a row.
      ProtectionStore.setDebugInfo(this, "Shorts player closed")
      leaveShorts()
    }
  }

  private fun isShortsList(node: AccessibilityNodeInfo?): Boolean {
    val id = node?.viewIdResourceName ?: return false
    return SHORTS_LIST_IDS.any { id.endsWith(":id/$it") }
  }

  /**
   * Counts the Short on screen if it is a different one: the first Short
   * after Shorts opens, or a new Short after a swipe.
   */
  private fun checkCurrentShort() {
    if (!inShorts || cover != null) return
    val root = rootInActiveWindow ?: return
    if (root.packageName?.toString() != YOUTUBE_PACKAGE) return
    val signature = signatureOf(visibleShortsPage(root) ?: root) ?: return
    handler.removeCallbacks(countWithoutSignature)
    if (counter.onScreen(signature, SystemClock.elapsedRealtime())) countNewShort()
  }

  /** The Shorts page in the middle of the screen, if YouTube names it. */
  private fun visibleShortsPage(root: AccessibilityNodeInfo): AccessibilityNodeInfo? {
    val middle = resources.displayMetrics.heightPixels / 2
    val bounds = Rect()
    for (id in SHORTS_PAGE_IDS) {
      for (page in root.findAccessibilityNodeInfosByViewId("$YOUTUBE_PACKAGE:id/$id")) {
        if (!page.isVisibleToUser) continue
        page.getBoundsInScreen(bounds)
        if (middle in bounds.top..bounds.bottom) return page
      }
    }
    return null
  }

  /**
   * What a Short shows on screen (channel, title, music), without numbers,
   * so that a changing like or view count does not make it a "new" Short.
   * Null if too little can be read.
   */
  private fun signatureOf(top: AccessibilityNodeInfo): String? {
    val parts = sortedSetOf<String>()
    val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
    queue.add(top to 0)
    var visited = 0
    while (queue.isNotEmpty() && visited < MAX_NODES) {
      val (node, depth) = queue.removeFirst()
      visited++
      if (!node.isVisibleToUser) continue
      val id = node.viewIdResourceName ?: ""
      if (IGNORED_TEXT_IDS.none { id.contains(it) }) {
        normalize(node.text)?.let(parts::add)
        normalize(node.contentDescription)?.let(parts::add)
      }
      if (depth < MAX_DEPTH) {
        for (i in 0 until node.childCount) {
          node.getChild(i)?.let { queue.add(it to depth + 1) }
        }
      }
    }
    return if (parts.size < MIN_SIGNATURE_PARTS) null else parts.joinToString("|")
  }

  /** Lower case, without digits and punctuation; null if too short to help. */
  private fun normalize(text: CharSequence?): String? {
    if (text.isNullOrBlank()) return null
    val cleaned =
        text.toString()
            .lowercase()
            .filter { it.isLetter() || it == ' ' || it == '@' }
            .trim()
            .replace(Regex("\\s+"), " ")
    return if (cleaned.length < MIN_TEXT_LENGTH) null else cleaned.take(MAX_TEXT_LENGTH)
  }

  /**
   * The parent changed a control while the child is in Shorts: cover the
   * Short on screen now if it should be covered, rather than waiting for the
   * next one.
   */
  private fun onParentSettingsChanged() {
    if (!inShorts || cover != null) return
    val day = CloudReporter.today()
    val (seenToday, _) = ProtectionStore.todayCounts(this, day)
    val content = coverFor(seenToday) ?: return
    showCover(Cover.SHORT, content)
    if (overlay.isShowing) {
      ProtectionStore.recordHidden(this, day)
      CloudReporter.recordHidden(this)
    }
  }

  /** The cover for the Short numbered [seenToday] today, or null to show it. */
  private fun coverFor(seenToday: Int): OverlayController.Content? {
    val limit = ProtectionStore.dailyLimit(this)
    return when {
      limit in 1 until seenToday -> limitReachedCover(limit)
      ProtectionStore.isDemoMode(this) -> hiddenShortCover()
      else -> null
    }
  }

  /** A new Short is on screen: count it and apply the parent's controls. */
  private fun countNewShort() {
    if (cover != null) return

    val day = CloudReporter.today()
    val seenToday = ProtectionStore.recordShort(this, day)
    val content = coverFor(seenToday)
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
    shortsMissing = 0
    handler.removeCallbacks(confirmLeftYouTube)
    handler.removeCallbacks(checkAfterSwipe)
    handler.removeCallbacks(checkAfterSwipeAgain)
    handler.removeCallbacks(checkAfterChange)
    changeCheckPending = false
    handler.removeCallbacks(countWithoutSignature)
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
    /** True if SensoryGuard's accessibility service is switched on. */
    fun isEnabled(context: Context): Boolean {
      val expected = ComponentName(context, ShortsAccessibilityService::class.java)
      val enabled =
          Settings.Secure.getString(
              context.contentResolver,
              Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
          ) ?: return false
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == expected }
    }

    const val YOUTUBE_PACKAGE = "com.google.android.youtube"

    /** Views that only exist while the Shorts player is on screen. */
    private val SHORTS_VIEW_IDS =
        listOf("reel_player_page_container", "reel_recycler", "reel_watch_player")

    /** The list that scrolls when the child swipes to another Short. */
    private val SHORTS_LIST_IDS = listOf("reel_recycler", "reel_watch_fragment_root")

    /** One Short's page in the pager, holding its channel, title and music. */
    private val SHORTS_PAGE_IDS = listOf("reel_player_page_container")

    /** Text that changes while a Short plays (captions) is left out. */
    private val IGNORED_TEXT_IDS = listOf("caption", "subtitle")

    /** Window changes from these never mean "the child left YouTube". */
    private val IGNORED_PACKAGES =
        setOf("com.android.systemui", "com.google.android.inputmethod.latin")

    private const val TREE_CHECK_INTERVAL_MS = 500L
    private const val MISSES_TO_LEAVE = 2
    private const val LEAVE_CONFIRM_DELAY_MS = 400L

    // Counting Shorts.
    private const val SETTLE_DELAY_MS = 350L
    private const val SETTLE_AGAIN_DELAY_MS = 900L
    private const val CHANGE_CHECK_DELAY_MS = 300L
    private const val FALLBACK_DELAY_MS = 1_000L
    private const val OPEN_FALLBACK_DELAY_MS = 1_500L
    private const val MAX_NODES = 400
    private const val MAX_DEPTH = 30
    private const val MIN_SIGNATURE_PARTS = 2
    private const val MIN_TEXT_LENGTH = 3
    private const val MAX_TEXT_LENGTH = 120
    private const val UNBIND_REPORT_DELAY_MS = 1_500L
    private const val SCREEN_TIME_CHECK_MS = 60_000L
    private const val MINUTE_MS = 60_000L

    /** A scrolled view at least this tall (share of the screen) is the Shorts pager. */
    private const val PAGER_HEIGHT_RATIO = 0.75f
  }
}
