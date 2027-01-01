package com.sensoryguard.protection

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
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
import com.sensoryguard.protection.childmode.ChildMode
import com.sensoryguard.protection.childmode.ChildModeNotification
import com.sensoryguard.protection.childmode.CoverPlan
import com.sensoryguard.protection.childmode.Limits
import com.sensoryguard.protection.childmode.PhoneMode
import com.sensoryguard.protection.childmode.StillUsing
import com.sensoryguard.protection.childmode.WindowWatcher

/**
 * SensoryGuard's protection service.
 *
 * - Watches the YouTube app, notices when the Shorts player is open and when
 *   a new Short starts, and covers a Short when the parent's controls say so
 *   (demo mode, or the daily Shorts limit is used up).
 * - Covers other apps once the daily screen time limit is used up. Calls,
 *   messages, Settings and SensoryGuard always stay usable.
 * - On a parent's own phone it does this only in child mode (see [ChildMode]),
 *   and then also covers every app that the parent did not allow. While child
 *   mode is off, it asks Android for no events and watches nothing.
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
    LOCKED_APP,
  }

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: OverlayController

  private var mode = PhoneMode.IDLE
  private var shorts: ShortsBook = LinkedPhoneShorts(this)
  private val windowWatcher = WindowWatcher(this)
  /** In child mode: the question after a long break. */
  private val stillUsing by lazy { StillUsing(this, windowWatcher) }
  /** In child mode: the cover on screen, to change it only when needed. */
  private var shownPlan: CoverPlan.Cover? = null
  private var wentHomeAt = 0L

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
        if (mode == PhoneMode.CHILD_MODE) {
          // In split screen YouTube can be there without being in front.
          if (youTubeRoot() == null) leaveShorts()
          return@Runnable
        }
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

  /** Child mode: saves the screen time and notices changes without an event. */
  private val childModeLoop =
      object : Runnable {
        override fun run() {
          ChildMode.checkProtection(this@ShortsAccessibilityService)
          ChildMode.measureScreenTime(this@ShortsAccessibilityService)
          lookAtWindows()
          ChildModeNotification.update(this@ShortsAccessibilityService, look = true)
          handler.postDelayed(this, CHILD_MODE_CHECK_MS)
        }
      }

  /** Child mode: looks again shortly after a window changed. */
  private var lookPending = false
  private val lookAgain =
      Runnable {
        lookPending = false
        lookAtWindows()
      }
  private val lookOnceMore = Runnable { lookAtWindows() }

  /** Child mode: while an app is covered, for example if a call comes in. */
  private val coverLoop =
      object : Runnable {
        override fun run() {
          lookAtWindows()
          handler.removeCallbacks(this)
          if (shownPlan != null) handler.postDelayed(this, COVER_CHECK_MS)
        }
      }

  /** Child mode: what is still on top after going home is let go. */
  private val arrivedHome =
      Runnable {
        windowWatcher.letGoOfWindowsOnTop()
        lookAtWindows()
        // Android says nothing about the screen: a cover must not stay for good.
        if (shownPlan != null && windowWatcher.plan(false) == CoverPlan.Keep) hideCover()
      }

  private val onChildModeChanged: () -> Unit = { applyMode() }

  override fun onServiceConnected() {
    super.onServiceConnected()
    overlay = OverlayController(this)
    isConnected = true
    ChildMode.onServiceConnected(this)
    ChildMode.addListener(onChildModeChanged)
    CloudReporter.onLinkChanged = ::applyMode
    CloudReporter.onSettingsChanged = ::onParentSettingsChanged
    applyMode(force = true)
    handler.removeCallbacks(heartbeatLoop)
    heartbeatLoop.run()
  }

  // ------------------------------------------------------------------- mode

  private fun applyMode() = applyMode(force = false)

  /** Watches what this phone needs now: a child's phone, child mode or nothing. */
  private fun applyMode(force: Boolean) {
    val next = ChildMode.mode(this)
    if (next == mode && !force) return
    mode = next
    stopShorts()
    hideCover()
    handler.removeCallbacks(screenTimeLoop)
    stopChildModeChecks()
    windowWatcher.reset()
    shorts = if (next == PhoneMode.CHILD_MODE) ChildModeShorts(this) else LinkedPhoneShorts(this)
    askForEvents()
    when (next) {
      PhoneMode.LINKED -> handler.postDelayed(screenTimeLoop, SCREEN_TIME_CHECK_MS)
      PhoneMode.CHILD_MODE -> {
        childModeLoop.run()
        stillUsing.start()
      }
      PhoneMode.IDLE -> Unit
    }
  }

  private fun stopChildModeChecks() {
    listOf(childModeLoop, lookAgain, lookOnceMore, coverLoop, arrivedHome)
        .forEach(handler::removeCallbacks)
    lookPending = false
    stillUsing.stop()
  }

  /**
   * Tells Android which events to send. Android may remember the last answer
   * when it restarts the service, so this is always set again. For a linked
   * phone it is the same as in res/xml/sensoryguard_accessibility.xml.
   */
  private fun askForEvents() {
    val info = serviceInfo ?: return
    info.packageNames = if (mode == PhoneMode.IDLE) arrayOf(packageName) else null
    info.eventTypes =
        when (mode) {
          PhoneMode.IDLE -> 0
          PhoneMode.LINKED -> LINKED_EVENTS
          PhoneMode.CHILD_MODE -> LINKED_EVENTS or AccessibilityEvent.TYPE_WINDOWS_CHANGED
        }
    info.flags =
        if (mode == PhoneMode.CHILD_MODE) {
          AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or
              AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
        } else {
          AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS
        }
    serviceInfo = info
  }

  /** Called when protection is switched off in Accessibility settings. */
  override fun onUnbind(intent: Intent?): Boolean {
    disconnect()
    handler.removeCallbacks(heartbeatLoop)
    handler.removeCallbacks(screenTimeLoop)
    stopChildModeChecks()
    ChildMode.onServiceOff(this)
    // The settings change may take a moment to be visible: report after it.
    CloudReporter.heartbeatAfter(this, UNBIND_REPORT_DELAY_MS)
    return super.onUnbind(intent)
  }

  private fun disconnect() {
    isConnected = false
    CloudReporter.onSettingsChanged = null
    CloudReporter.onLinkChanged = null
    ChildMode.removeListener(onChildModeChanged)
  }

  override fun onDestroy() {
    disconnect()
    if (::overlay.isInitialized) overlay.hide()
    stillUsing.stop()
    handler.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  override fun onInterrupt() = Unit

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || mode == PhoneMode.IDLE) return
    // Timers can be delayed while the phone sleeps; using it catches up.
    CloudReporter.heartbeatIfDue(this)
    if (mode == PhoneMode.CHILD_MODE) onChildModeEvent(event)
    val pkg = event.packageName?.toString() ?: return

    if (mode == PhoneMode.LINKED &&
        event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      if (onAppInFront(pkg, event.className)) return
    }
    // While an app is covered, nothing else changes the screen.
    if (cover == Cover.SCREEN_TIME || cover == Cover.LOCKED_APP) return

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
        limitMinutes > 0 &&
            Limits.isScreenTimeUp(
                ScreenTime.todayTotalMs(this) +
                    ProtectionStore.onOtherPhones(this, CloudReporter.today()).screenTimeMs,
                limitMinutes,
            )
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
              "You have used ${Limits.format(limitMinutes)} today, the limit your parent set. " +
                  "You can still make calls and send messages.",
          buttonText = "Go to home screen",
          onButton = {
            hideCover()
            performGlobalAction(GLOBAL_ACTION_HOME)
          },
      )

  // ------------------------------------------------------------- child mode

  /** A window opened, closed or moved: see whether something must be covered. */
  private fun onChildModeEvent(event: AccessibilityEvent) {
    val opened = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
    if (!opened && event.eventType != AccessibilityEvent.TYPE_WINDOWS_CHANGED) return
    windowWatcher.remember(event)
    if (opened) lookAtWindows()
    lookSoon()
  }

  /** Android's list of windows can be a moment behind. */
  private fun lookSoon() {
    // Not put off again and again by a window that keeps moving.
    if (!lookPending) {
      lookPending = true
      handler.postDelayed(lookAgain, LOOK_AGAIN_MS)
    }
    handler.removeCallbacks(lookOnceMore)
    handler.postDelayed(lookOnceMore, LOOK_ONCE_MORE_MS)
  }

  private fun lookAtWindows() {
    if (mode != PhoneMode.CHILD_MODE) return
    // Shorts can also be covered when a call comes in.
    if (cover == Cover.SHORT && windowWatcher.isInCall()) {
      closeShorts()
      return
    }
    when (val plan = windowWatcher.plan(ChildMode.isScreenTimeUp(this))) {
      CoverPlan.Keep -> Unit
      CoverPlan.Nothing -> if (shownPlan != null) hideCover()
      CoverPlan.GoHome -> {
        stopShorts()
        hideCover()
        // Once is enough for one window, which needs a moment to close.
        if (SystemClock.elapsedRealtime() - wentHomeAt >= GO_HOME_AGAIN_MS) goHome()
      }
      is CoverPlan.Cover -> coverApp(plan)
    }
  }

  private fun coverApp(plan: CoverPlan.Cover) {
    if (plan == shownPlan && overlay.isShowing) return
    stopShorts()
    val locked = plan.reason == CoverPlan.Reason.LOCKED_APP
    val content =
        if (locked) lockedAppCover()
        else childModeScreenTimeCover(ChildMode.child(this)?.screenTimeLimit ?: 0)
    val bounds = plan.box?.let { Rect(it.left, it.top, it.right, it.bottom) }
    if (!overlay.replace(content, bounds)) {
      // It cannot be covered: then the app must not stay open.
      goHome()
      return
    }
    cover = if (locked) Cover.LOCKED_APP else Cover.SCREEN_TIME
    shownPlan = plan
    handler.removeCallbacks(coverLoop)
    handler.postDelayed(coverLoop, COVER_CHECK_MS)
  }

  private fun lockedAppCover() =
      OverlayController.Content(
          title = "This app is locked",
          message = "This phone is in Child mode. Ask your parent if you need this app.",
          buttonText = "Go to home screen",
          onButton = ::goHome,
      )

  private fun childModeScreenTimeCover(limitMinutes: Int) =
      OverlayController.Content(
          title = "Screen time is up for today",
          message =
              "You have used ${Limits.format(limitMinutes)} today, the limit your parent set. " +
                  "You can still make calls.",
          buttonText = "Go to home screen",
          onButton = ::goHome,
      )

  /**
   * Goes to the home screen. The cover stays until the app below is really
   * gone, so the app cannot be seen or touched in between.
   */
  private fun goHome() {
    wentHomeAt = SystemClock.elapsedRealtime()
    performGlobalAction(GLOBAL_ACTION_HOME)
    windowWatcher.leavingWindowsOnTop()
    lookSoon()
    handler.removeCallbacks(arrivedHome)
    handler.postDelayed(arrivedHome, ARRIVED_HOME_MS)
  }

  /**
   * YouTube's screen: the window in front, or in child mode also the other
   * half of a split screen.
   */
  private fun youTubeRoot(): AccessibilityNodeInfo? {
    val front = rootInActiveWindow
    if (front?.packageName?.toString() == YOUTUBE_PACKAGE) return front
    return if (mode == PhoneMode.CHILD_MODE) windowWatcher.rootOf(YOUTUBE_PACKAGE) else null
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

    val root = youTubeRoot() ?: return
    val visible = SHORTS_VIEW_IDS.any { id ->
      root.findAccessibilityNodeInfosByViewId("$YOUTUBE_PACKAGE:id/$id").isNotEmpty()
    }
    shortsMissing = if (visible) 0 else shortsMissing + 1
    if (visible && !inShorts) {
      inShorts = true
      counter.startSession()
      ProtectionStore.setDebugInfo(this, "Shorts player opened")
      // Pick up changes the parent made recently.
      shorts.refreshControls()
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
    if (!inShorts || cover != null || stillUsing.isShowing) return
    val root = youTubeRoot() ?: return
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
    lookAtWindows()
    if (!inShorts || cover != null) return
    val content = coverFor(shorts.seenToday()) ?: return
    showCover(Cover.SHORT, content)
    if (overlay.isShowing) shorts.addHidden()
  }

  /** The cover for the Short numbered [seenToday] today, or null to show it. */
  private fun coverFor(seenToday: Int): OverlayController.Content? {
    val limit = shorts.dailyLimit
    return when {
      Limits.isOverShorts(seenToday, limit) -> limitReachedCover(limit)
      shorts.isDemoMode -> hiddenShortCover()
      else -> null
    }
  }

  /** A new Short is on screen: count it and apply the parent's controls. */
  private fun countNewShort() {
    if (cover != null || stillUsing.isShowing) return

    shorts.addShort { seenToday ->
      val content = coverFor(seenToday)
      if (content != null) showCover(Cover.SHORT, content)
      content != null && overlay.isShowing
    }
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
    stopShorts()
    if (cover == Cover.SHORT) hideCover()
  }

  private fun stopShorts() {
    inShorts = false
    shortsMissing = 0
    handler.removeCallbacks(confirmLeftYouTube)
    handler.removeCallbacks(checkAfterSwipe)
    handler.removeCallbacks(checkAfterSwipeAgain)
    handler.removeCallbacks(checkAfterChange)
    changeCheckPending = false
    handler.removeCallbacks(countWithoutSignature)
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
    if (mode == PhoneMode.CHILD_MODE && windowWatcher.isInCall()) {
      // A cover would hide the call as well.
      closeShorts()
      return
    }
    overlay.show(content)
    cover = if (overlay.isShowing) kind else null
  }

  private fun hideCover() {
    overlay.hide()
    cover = null
    shownPlan = null
    handler.removeCallbacks(coverLoop)
  }

  companion object {
    /** True while Android has the service running. */
    @Volatile
    var isConnected = false
      private set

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

    private const val LINKED_EVENTS =
        AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
            AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED or
            AccessibilityEvent.TYPE_VIEW_SCROLLED

    // Child mode.
    private const val CHILD_MODE_CHECK_MS = 30_000L
    private const val COVER_CHECK_MS = 1_000L
    private const val LOOK_AGAIN_MS = 150L
    private const val LOOK_ONCE_MORE_MS = 600L
    private const val ARRIVED_HOME_MS = 1_500L
    private const val GO_HOME_AGAIN_MS = 1_000L

    /** A scrolled view at least this tall (share of the screen) is the Shorts pager. */
    private const val PAGER_HEIGHT_RATIO = 0.75f
  }
}
