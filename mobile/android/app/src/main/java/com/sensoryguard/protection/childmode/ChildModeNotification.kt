package com.sensoryguard.protection.childmode

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import com.sensoryguard.R

/**
 * A quiet notification while child mode is on. Child mode does not need it:
 * the parent may refuse it.
 */
internal object ChildModeNotification {
  private const val CHANNEL = "child_mode"
  private const val ID = 1

  /** The session it was shown for; "" = taken away. */
  private var shownFor: String? = null

  /** From the start of the app's process: shows and removes it by itself. */
  fun follow(context: Context) {
    val app = context.applicationContext
    ChildMode.addListener { update(app) }
    update(app)
  }

  /**
   * @param look also look whether it is still there: it can be swiped away
   */
  @Synchronized
  fun update(context: Context, look: Boolean = false) {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    try {
      val session = ChildMode.state(context).running
      when {
        session == null -> {
          if (shownFor != "") manager.cancel(ID)
          shownFor = ""
        }
        shownFor == session.id && !look -> Unit
        !isAllowed(context) -> shownFor = null
        shownFor == session.id && manager.activeNotifications.any { it.id == ID } -> Unit
        else -> {
          manager.notify(ID, build(context, manager, session.childName))
          shownFor = session.id
        }
      }
    } catch (ignored: RuntimeException) {
      shownFor = null // The next look tries again.
    }
  }

  /** False if the parent has refused or switched it off. */
  fun isAllowed(context: Context): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return false
    if (!manager.areNotificationsEnabled()) return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
    val channel = manager.getNotificationChannel(CHANNEL) ?: return true
    return channel.importance != NotificationManager.IMPORTANCE_NONE
  }

  private fun build(
      context: Context,
      manager: NotificationManager,
      childName: String,
  ): Notification {
    val builder =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          val channel =
              NotificationChannel(
                  CHANNEL,
                  context.getString(R.string.child_mode),
                  NotificationManager.IMPORTANCE_LOW, // no sound
              )
          channel.description = context.getString(R.string.child_mode_channel_description)
          channel.setShowBadge(false)
          manager.createNotificationChannel(channel)
          Notification.Builder(context, CHANNEL)
        } else {
          @Suppress("DEPRECATION")
          Notification.Builder(context).setPriority(Notification.PRIORITY_LOW)
        }
    return builder
        .setSmallIcon(R.drawable.ic_child_mode)
        .setColor(context.getColor(R.color.app_primary))
        .setContentTitle(context.getString(R.string.child_mode_on))
        .setContentText(context.getString(R.string.child_mode_counts_for, childName))
        .setCategory(Notification.CATEGORY_STATUS)
        .setContentIntent(OpenRequest.pendingIntent(context, OpenRequest.Screen.CHILD_MODE))
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setShowWhen(false)
        .build()
  }
}
