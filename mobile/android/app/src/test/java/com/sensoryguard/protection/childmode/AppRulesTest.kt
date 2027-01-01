package com.sensoryguard.protection.childmode

import com.sensoryguard.protection.childmode.AppRules.Verdict
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppRulesTest {
  private val permissions = "com.google.android.permissioncontroller"
  private val google = "com.google.android.googlequicksearchbox"
  private val rules =
      AppRules(
          PhoneApps(
              own = "com.sensoryguard",
              home = setOf("com.miui.home", "com.android.settings"),
              keyboards = setOf("com.google.android.inputmethod.latin", google, "org.keys"),
              defaultKeyboard = "com.google.android.inputmethod.latin",
              calls = AppRules.CALLS + "com.example.phone",
              clocks = setOf("com.android.deskclock", "com.android.vending"),
              settings = AppRules.SETTINGS,
              stores = AppRules.STORES,
              installers = AppRules.INSTALLERS,
              email = AppRules.EMAIL + "com.example.mail",
              browsers = setOf("com.android.chrome"),
              launchable =
                  setOf(
                      "com.sensoryguard",
                      "com.miui.home",
                      AppRules.YOUTUBE,
                      "com.android.chrome",
                      "com.android.settings",
                      "com.android.vending",
                      "com.example.mail",
                      "com.example.phone",
                      "com.android.deskclock",
                      "com.google.android.inputmethod.latin",
                      google,
                      "com.example.books",
                  ),
              installed = setOf("com.example.hidden"),
          ),
      )

  private fun verdict(
      app: String,
      screen: String? = null,
      allowed: Set<String> = setOf(AppRules.YOUTUBE),
      askedBy: String? = null,
  ) = rules.verdict(app, screen, allowed, askedBy)

  @Test
  fun `YouTube is allowed, other apps only if the parent chose them`() {
    assertEquals(Verdict.ALLOWED, verdict(AppRules.YOUTUBE))
    assertEquals(Verdict.LOCKED, verdict("com.android.chrome"))
    assertEquals(Verdict.LOCKED, verdict("com.example.hidden"))
    assertEquals(Verdict.ALLOWED, verdict("com.example.books", allowed = setOf("com.example.books")))
  }

  @Test
  fun `the parent can lock YouTube as well`() {
    val books = setOf("com.example.books")
    assertEquals(Verdict.LOCKED, verdict(AppRules.YOUTUBE, allowed = books))
    val screen = "com.android.permissioncontroller.permission.ui.GrantPermissionsActivity"
    assertEquals(Verdict.LOCKED, verdict(permissions, screen, books, AppRules.YOUTUBE))
  }

  @Test
  fun `a start allows only what the parent may choose`() {
    assertEquals(
        setOf(AppRules.YOUTUBE, "com.example.books"),
        rules.allowed(
            setOf(AppRules.YOUTUBE, "com.example.books", "com.android.settings", "com.gone"),
        ),
    )
    assertEquals(emptySet<String>(), rules.allowed(emptySet()))
  }

  @Test
  fun `browsers are marked`() {
    assertTrue(rules.isBrowser("com.android.chrome"))
    assertFalse(rules.isBrowser("com.example.books"))
  }

  @Test
  fun `the accessibility shortcut is found in Android's list`() {
    val own = arrayOf("com.sensoryguard/com.sensoryguard.Service", "com.sensoryguard/.Service")
    assertFalse(AccessibilityShortcut.names(null, *own))
    assertFalse(AccessibilityShortcut.names("", *own))
    assertFalse(AccessibilityShortcut.names("com.other/.Service", *own))
    assertTrue(AccessibilityShortcut.names("com.other/.Service:com.sensoryguard/.Service", *own))
    assertTrue(AccessibilityShortcut.names(own[0], *own))
  }

  @Test
  fun `the reminder waits for the apps for calls and alarms only`() {
    listOf("com.example.phone", "com.android.server.telecom", "com.android.deskclock")
        .forEach { assertEquals(it, true, rules.isForCallsOrAlarms(it)) }
    listOf("com.miui.home", "com.google.android.youtube", "com.android.settings")
        .forEach { assertEquals(it, false, rules.isForCallsOrAlarms(it)) }
  }

  @Test
  fun `what the phone needs always works`() {
    listOf(
            "android",
            "com.android.systemui",
            "com.miui.home",
            "com.google.android.inputmethod.latin",
            "org.keys",
            "com.example.phone",
            "com.android.phone",
            "com.android.server.telecom",
            "com.android.emergency",
            "com.samsung.android.incallui",
            "com.android.deskclock",
            "com.sensoryguard",
        )
        .forEach { assertEquals(it, Verdict.ESSENTIAL, verdict(it)) }
  }

  @Test
  fun `settings, stores, installers and email are locked even if passed in`() {
    val all =
        AppRules.SETTINGS +
            AppRules.STORES +
            AppRules.INSTALLERS +
            AppRules.EMAIL +
            setOf("com.example.mail", "com.android.captiveportallogin")
    all.forEach {
      assertEquals(it, Verdict.LOCKED, verdict(it, allowed = all))
      assertFalse(it, rules.isChoice(it))
    }
  }

  @Test
  fun `a store that says it is a clock, or settings that say they are home, stay locked`() {
    assertEquals(Verdict.LOCKED, verdict("com.android.vending"))
    assertEquals(Verdict.LOCKED, verdict("com.android.settings", "com.android.settings.FallbackHome"))
  }

  @Test
  fun `an app that can also be a keyboard is not open for that`() {
    assertEquals(Verdict.LOCKED, verdict(google))
  }

  @Test
  fun `permission windows work only for allowed apps`() {
    val screen = "com.android.permissioncontroller.permission.ui.GrantPermissionsActivity"
    assertEquals(Verdict.ESSENTIAL, verdict(permissions, screen, askedBy = AppRules.YOUTUBE))
    assertEquals(Verdict.ESSENTIAL, verdict(permissions, screen, askedBy = "com.example.phone"))
    assertEquals(
        Verdict.ESSENTIAL,
        verdict(permissions, screen, setOf("com.example.books"), "com.example.books"),
    )
    assertEquals(Verdict.LOCKED, verdict(permissions, screen, askedBy = "com.android.chrome"))
    assertEquals(Verdict.LOCKED, verdict(permissions, screen))
    assertEquals(
        Verdict.LOCKED,
        verdict(permissions, screen, setOf("com.android.settings"), "com.android.settings"),
    )
    assertEquals(Verdict.LOCKED, verdict(permissions, "ManagePermissionsActivity", askedBy = AppRules.YOUTUBE))
  }

  @Test
  fun `Google Play services shows warnings, but not the account's settings`() {
    val gms = "com.google.android.gms"
    assertEquals(Verdict.ESSENTIAL, verdict(gms, "com.google.android.gms.nearby.EarthquakeActivity"))
    assertEquals(Verdict.ESSENTIAL, verdict(gms))
    assertEquals(Verdict.LOCKED, verdict(gms, "com.google.android.gms.accountsettings.mg.ui.main.MainActivity"))
    assertEquals(Verdict.LOCKED, verdict(gms, "com.google.android.gms.app.settings.GoogleSettingsLink"))
  }

  @Test
  fun `an unknown part of the system stays open`() {
    assertEquals(Verdict.UNKNOWN, verdict("com.vendor.fingerprint"))
  }

  @Test
  fun `the parent chooses between real apps only`() {
    assertTrue(rules.isChoice("com.android.chrome"))
    assertTrue(rules.isChoice("com.example.books"))
    listOf("com.sensoryguard", AppRules.YOUTUBE, "com.miui.home", "com.example.phone", "com.vendor.x")
        .forEach { assertFalse(it, rules.isChoice(it)) }
  }
}
