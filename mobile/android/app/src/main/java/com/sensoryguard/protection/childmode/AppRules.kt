package com.sensoryguard.protection.childmode

/**
 * The apps of this phone by what they are for, as Android says (see
 * PhoneApps.read). It has no Android code, so the rules can be tested.
 */
data class PhoneApps(
    val own: String,
    val home: Set<String> = emptySet(),
    val keyboards: Set<String> = emptySet(),
    val defaultKeyboard: String? = null,
    /** Phone calls: the phone app, the call screens, emergency calls. */
    val calls: Set<String> = emptySet(),
    val clocks: Set<String> = emptySet(),
    val settings: Set<String> = emptySet(),
    val stores: Set<String> = emptySet(),
    val installers: Set<String> = emptySet(),
    val email: Set<String> = emptySet(),
    val browsers: Set<String> = emptySet(),
    /** Apps with an icon that opens them. */
    val launchable: Set<String> = emptySet(),
    /** Apps that somebody installed: not a part of Android or of the phone. */
    val installed: Set<String> = emptySet(),
)

/** Decides which apps work in child mode. */
class AppRules(private val phone: PhoneApps) {

  enum class Verdict {
    /** The phone needs it. No limit ever covers it. */
    ESSENTIAL,
    /** An app the parent chose. The screen time limit covers it. */
    ALLOWED,
    LOCKED,
    /** A part of the system that is not known here: open, and written down. */
    UNKNOWN,
  }

  /**
   * @param className the screen of the app, if known
   * @param askedBy the app that was in front before: the one that a window
   *   asking for a permission is about
   */
  fun verdict(
      packageName: String,
      className: String?,
      allowed: Set<String>,
      askedBy: String?,
  ): Verdict =
      when {
        packageName == phone.own || isEssential(packageName) -> Verdict.ESSENTIAL
        isPermissionWindow(packageName, className) ->
            if (askedBy != null && mayAskPermission(askedBy, allowed)) Verdict.ESSENTIAL
            else Verdict.LOCKED
        isAlwaysLocked(packageName) -> Verdict.LOCKED
        // Google Play services shows many things: a sign-in for an allowed app
        // or an earthquake warning, but also settings of the Google account.
        packageName == PLAY_SERVICES ->
            if (SETTINGS_SCREENS.any { className?.contains(it, ignoreCase = true) == true }) {
              Verdict.LOCKED
            } else {
              Verdict.ESSENTIAL
            }
        packageName in allowed -> Verdict.ALLOWED
        packageName == YOUTUBE ||
            packageName in phone.launchable ||
            packageName in phone.installed -> Verdict.LOCKED
        else -> Verdict.UNKNOWN
      }

  /** Apps that work whatever the parent chose, so nobody is ever locked out. */
  private fun isEssential(packageName: String): Boolean =
      packageName in SYSTEM ||
          packageName in phone.calls ||
          // Android's settings app is the home screen for a moment after a start.
          (packageName in phone.home && packageName !in phone.settings) ||
          (packageName in phone.clocks && !isForbidden(packageName)) ||
          isKeyboardOnly(packageName)

  /**
   * The keyboard in use, and others that are nothing else. An app like Google,
   * which can also be a keyboard, is not allowed for that: as a keyboard it
   * still works, because keyboard windows are never covered.
   */
  private fun isKeyboardOnly(packageName: String): Boolean =
      packageName in phone.keyboards &&
          !isForbidden(packageName) &&
          (packageName == phone.defaultKeyboard || packageName !in phone.launchable)

  private fun isForbidden(packageName: String): Boolean =
      packageName in phone.settings ||
          packageName in phone.stores ||
          packageName in phone.installers ||
          packageName in phone.email ||
          packageName in ALSO_LOCKED

  /** Apps that the parent cannot allow. */
  fun isAlwaysLocked(packageName: String): Boolean =
      packageName != YOUTUBE && !isEssential(packageName) && isForbidden(packageName)

  private fun isPermissionWindow(packageName: String, className: String?): Boolean =
      packageName in phone.installers && className?.contains(PERMISSION_SCREEN) == true

  private fun mayAskPermission(packageName: String, allowed: Set<String>): Boolean =
      packageName == phone.own ||
          packageName in phone.calls ||
          (!isAlwaysLocked(packageName) && packageName in allowed)

  /** What may be allowed out of [apps]: YouTube, and the parent's choices. */
  fun allowed(apps: Set<String>): Set<String> =
      apps.filter { it == YOUTUBE || isChoice(it) }.toSet()

  /** The app for a phone call, an emergency call or an alarm. */
  fun isForCallsOrAlarms(packageName: String): Boolean =
      packageName in phone.calls || packageName in phone.clocks

  /** Shorts that are watched in a browser are not counted. */
  fun isBrowser(packageName: String): Boolean = packageName in phone.browsers

  /** True for an app in the parent's list. YouTube has a place of its own. */
  fun isChoice(packageName: String): Boolean =
      packageName != phone.own &&
          packageName != YOUTUBE &&
          packageName != PLAY_SERVICES &&
          packageName in phone.launchable &&
          !isEssential(packageName) &&
          !isAlwaysLocked(packageName)

  companion object {
    const val YOUTUBE = "com.google.android.youtube"
    private const val PLAY_SERVICES = "com.google.android.gms"
    private const val PERMISSION_SCREEN = "GrantPermissions"
    private val SETTINGS_SCREENS = listOf("setting", "account")

    /** Android itself: bars, lock screen, questions and warnings. */
    private val SYSTEM =
        setOf(
            "android",
            "com.android.systemui",
            "com.android.intentresolver",
            "com.android.cellbroadcastreceiver",
            "com.android.cellbroadcastreceiver.module",
            "com.google.android.cellbroadcastreceiver",
        )

    /** Besides the phone app that Android names: what shows calls on phones. */
    val CALLS =
        setOf(
            "com.android.phone",
            "com.android.server.telecom",
            "com.android.emergency",
            "com.android.incallui",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.samsung.android.dialer",
            "com.samsung.android.incallui",
            "com.samsung.android.app.telephonyui",
            "com.sec.android.app.safetyassurance",
            "com.google.android.apps.safetyhub",
        )

    // Next to the apps that Android names for each purpose: phone makers split
    // these over more apps, and not all of them answer to Android's questions.
    val SETTINGS =
        setOf(
            "com.android.settings",
            "com.android.settings.intelligence",
            "com.google.android.settings.intelligence",
            "com.google.android.apps.wellbeing",
            "com.samsung.android.forest",
            "com.samsung.android.lool",
            "com.samsung.android.sm",
            "com.samsung.android.sm.devicesecurity",
            "com.samsung.accessibility",
            "com.samsung.android.app.routines",
            "com.samsung.android.app.galaxyfinder",
            "com.miui.securitycenter",
            "com.miui.securitycore",
            "com.miui.powerkeeper",
            "com.xiaomi.misettings",
            "com.coloros.safecenter",
            "com.coloros.phonemanager",
            "com.coloros.securitypermission",
            "com.oplus.safecenter",
            "com.oplus.battery",
            "com.oppo.safe",
            "com.iqoo.secure",
            "com.vivo.permissionmanager",
            "com.vivo.abe",
            "com.huawei.systemmanager",
            "com.huawei.parentcontrol",
            "com.hihonor.systemmanager",
        )
    val STORES =
        setOf(
            "com.android.vending",
            "com.sec.android.app.samsungapps",
            "com.xiaomi.market",
            "com.xiaomi.mipicks",
            "com.oppo.market",
            "com.heytap.market",
            "com.bbk.appstore",
            "com.vivo.appstore",
            "com.huawei.appmarket",
            "com.hihonor.appmarket",
            "com.amazon.venezia",
            "org.fdroid.fdroid",
            "com.aurora.store",
        )
    val INSTALLERS =
        setOf(
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.samsung.android.packageinstaller",
            "com.miui.packageinstaller",
            "com.miui.global.packageinstaller",
            "com.huawei.android.packageinstaller",
            "com.oplus.appdetail",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.samsung.android.permissioncontroller",
        )
    val EMAIL =
        setOf(
            "com.google.android.gm",
            "com.google.android.gm.lite",
            "com.android.email",
            "com.samsung.android.email.provider",
            "com.microsoft.office.outlook",
            "com.yahoo.mobile.client.android.mail",
            "ch.protonmail.android",
            "com.huawei.email",
            "com.vivo.email",
        )

    /** Hidden apps that show web pages or files: a way around the rules. */
    private val ALSO_LOCKED =
        setOf(
            "com.android.captiveportallogin",
            "com.google.android.captiveportallogin",
            "com.android.htmlviewer",
            "com.android.documentsui",
            "com.google.android.documentsui",
        )
  }
}
