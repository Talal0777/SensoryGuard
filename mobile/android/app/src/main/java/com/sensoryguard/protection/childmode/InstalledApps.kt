package com.sensoryguard.protection.childmode

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.AlarmClock
import android.provider.Settings
import android.telecom.TelecomManager
import android.view.inputmethod.InputMethodManager
import java.io.File
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/**
 * Asks Android which app does what on this phone: the home screen, calls, the
 * clock, settings, stores, email. Only the questions declared under "queries"
 * in the manifest are needed, not a list of all apps.
 */
internal object InstalledApps {
  private const val MAX_AGE_MS = 60_000L
  /** An app that is not known yet may be new: look again, but not all the time. */
  private const val MIN_AGE_MS = 5_000L
  /** Android's own name for the app with medical and emergency information. */
  private const val EMERGENCY_INFO = "android.telephony.action.EMERGENCY_ASSISTANCE"
  private const val ICON_PX = 128
  private const val ICON_FOLDER = "app-icons"

  private class Known(val phone: PhoneApps, val readAt: Long) {
    val rules = AppRules(phone)
  }

  @Volatile private var known: Known? = null
  private val reading = AtomicBoolean(false)

  /** An app that the parent can allow. */
  class Choice(
      val packageName: String,
      val name: String,
      val icon: String,
      val isBrowser: Boolean,
  )

  /** The home app, to know when the child is at the home screen. */
  fun home(context: Context): Set<String> = current(context).phone.home

  fun rules(context: Context): AppRules = current(context).rules

  /** The rules, read again now if that was long enough ago. */
  fun latestRules(context: Context): AppRules {
    val age = known?.let { SystemClock.elapsedRealtime() - it.readAt }
    return (if (age == null || age >= MIN_AGE_MS) readNow(context) else current(context)).rules
  }

  /** What is known, without waiting. If it is old, it is read again behind it. */
  private fun current(context: Context): Known {
    val now = known ?: return readNow(context)
    val isOld = SystemClock.elapsedRealtime() - now.readAt >= MAX_AGE_MS
    if (isOld && reading.compareAndSet(false, true)) {
      thread {
        try {
          readNow(context)
        } catch (ignored: RuntimeException) {
          // Android is busy: what is known stays, and the next look tries again.
        } finally {
          reading.set(false)
        }
      }
    }
    return now
  }

  private fun readNow(context: Context): Known =
      Known(read(context.applicationContext), SystemClock.elapsedRealtime()).also { known = it }

  private fun read(context: Context): PhoneApps {
    val manager = context.packageManager
    val home = home(manager) - AppRules.SETTINGS
    val installed = installed(manager)
    fun system(apps: Set<String>) = apps - installed

    val telecom = context.getSystemService(TelecomManager::class.java)
    val systemDialer =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) telecom?.systemDialerPackage else null
    val calls =
        AppRules.CALLS +
            setOfNotNull(telecom?.defaultDialerPackage, systemDialer) +
            system(handlers(manager, Intent(Intent.ACTION_DIAL))) +
            system(handlers(manager, Intent(EMERGENCY_INFO)))

    // An app that somebody installed is a clock only if the phone has no own.
    val clocks = handlers(manager, Intent(AlarmClock.ACTION_SHOW_ALARMS))
    val nextAlarm =
        context
            .getSystemService(AlarmManager::class.java)
            ?.nextAlarmClock
            ?.showIntent
            ?.creatorPackage
    val settings =
        listOf(
            Settings.ACTION_SETTINGS,
            Settings.ACTION_ACCESSIBILITY_SETTINGS,
            Settings.ACTION_USAGE_ACCESS_SETTINGS,
            Settings.ACTION_SECURITY_SETTINGS,
            Settings.ACTION_DATE_SETTINGS,
            Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS,
        )
            .flatMap { handlers(manager, Intent(it)) }
    val ownPackage = Uri.fromParts("package", context.packageName, null)

    return PhoneApps(
        own = context.packageName,
        home = home,
        keyboards = keyboards(context),
        defaultKeyboard =
            ask<String?>(null) {
              Settings.Secure.getString(
                      context.contentResolver,
                      Settings.Secure.DEFAULT_INPUT_METHOD,
                  )
                  ?.substringBefore('/')
            },
        calls = calls,
        clocks =
            system(clocks).ifEmpty { clocks } + setOfNotNull(nextAlarm?.takeIf { it in clocks }),
        settings = AppRules.SETTINGS + (settings - home - calls),
        stores =
            AppRules.STORES +
                handlers(manager, Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=a"))),
        installers =
            AppRules.INSTALLERS +
                system(handlers(manager, Intent(Intent.ACTION_DELETE, ownPackage))),
        email =
            AppRules.EMAIL +
                handlers(manager, Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))) +
                handlers(manager, main(Intent.CATEGORY_APP_EMAIL)),
        browsers = browsers(manager),
        launchable = handlers(manager, main(Intent.CATEGORY_LAUNCHER)),
        installed = installed,
    )
  }

  private fun main(category: String) = Intent(Intent.ACTION_MAIN).addCategory(category)

  /** One question that Android cannot answer now must not stop protection. */
  private fun <T> ask(otherwise: T, question: () -> T): T =
      try {
        question()
      } catch (ignored: RuntimeException) {
        otherwise
      }

  private fun handlers(manager: PackageManager, intent: Intent): Set<String> =
      ask(emptySet()) {
        manager.queryIntentActivities(intent, 0).map { it.activityInfo.packageName }.toSet()
      }

  /** Apps that open any web page, and not only those of one website. */
  private fun browsers(manager: PackageManager): Set<String> {
    val anyPage =
        Intent(Intent.ACTION_VIEW, Uri.fromParts("https", "", null))
            .addCategory(Intent.CATEGORY_BROWSABLE)
    return ask(emptySet()) {
      // Without MATCH_ALL Android names only the browser that is the default.
      manager
          .queryIntentActivities(anyPage, PackageManager.MATCH_ALL)
          .map { it.activityInfo.packageName }
          .toSet()
    }
  }

  /** The chosen home app, or all of them while none is chosen. */
  private fun home(manager: PackageManager): Set<String> {
    val all = handlers(manager, main(Intent.CATEGORY_HOME))
    val chosen =
        ask<String?>(null) {
          manager
              .resolveActivity(main(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)
              ?.activityInfo
              ?.packageName
        }
    return if (chosen != null && chosen in all) setOf(chosen) else all
  }

  private fun installed(manager: PackageManager): Set<String> =
      ask(emptySet()) {
        manager
            .getInstalledApplications(0)
            .filter { it.flags and ApplicationInfo.FLAG_SYSTEM == 0 }
            .map { it.packageName }
            .toSet()
      }

  private fun keyboards(context: Context): Set<String> =
      ask(emptySet()) {
        context
            .getSystemService(InputMethodManager::class.java)
            ?.enabledInputMethodList
            ?.map { it.packageName }
            ?.toSet() ?: emptySet()
      }

  // --------------------------------------------------- for the parent's choice

  /** Reads names and draws icons: call this in the background. */
  fun choices(context: Context): List<Choice> {
    val rules = latestRules(context)
    val manager = context.packageManager
    val folder = File(context.cacheDir, ICON_FOLDER).apply { mkdirs() }
    val icons = HashSet<String>()
    val choices =
        manager
            .queryIntentActivities(main(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.applicationInfo }
            .distinctBy { it.packageName }
            .filter { rules.isChoice(it.packageName) }
            .map { app ->
              // A new version of the app can have a new icon.
              val changed = File(app.sourceDir ?: "").lastModified()
              val icon = File(folder, "${app.packageName}-$changed.png")
              icons += icon.name
              val drawn = icon.exists() || draw(app.loadIcon(manager), icon)
              Choice(
                  app.packageName,
                  manager.getApplicationLabel(app).toString(),
                  if (drawn) Uri.fromFile(icon).toString() else "",
                  rules.isBrowser(app.packageName),
              )
            }
            .sortedBy { it.name.lowercase() }
    folder.listFiles()?.filter { it.name !in icons }?.forEach(File::delete)
    return choices
  }

  private fun draw(icon: Drawable, file: File): Boolean {
    val bitmap = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
    // First under another name: a half-written icon must not stay.
    val part = File(file.path + ".part")
    return try {
      icon.setBounds(0, 0, ICON_PX, ICON_PX)
      icon.draw(Canvas(bitmap))
      part.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
      part.renameTo(file)
    } catch (ignored: IOException) {
      false
    } finally {
      bitmap.recycle()
    }
  }
}
