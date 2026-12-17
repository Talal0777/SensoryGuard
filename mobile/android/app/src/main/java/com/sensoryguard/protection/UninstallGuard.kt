package com.sensoryguard.protection

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent

/**
 * Uninstall protection. While SensoryGuard is a device admin app, Android
 * will not uninstall it until that is switched off in settings first, and
 * the parent is told when it is switched off.
 *
 * SensoryGuard asks for no device policies: it cannot lock, wipe or change
 * the phone. Being an admin app is only used to make removing it harder.
 */
class UninstallGuard : DeviceAdminReceiver() {

  override fun onEnabled(context: Context, intent: Intent) {
    CloudReporter.heartbeat(context)
  }

  override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
      "If you switch this off, your parent will be told that uninstall protection is off."

  override fun onDisabled(context: Context, intent: Intent) {
    // Android may report the change a moment later than this call.
    CloudReporter.heartbeatAfter(context, REPORT_DELAY_MS)
  }

  companion object {
    private const val REPORT_DELAY_MS = 1_500L

    fun component(context: Context) = ComponentName(context, UninstallGuard::class.java)

    /** True if uninstall protection is switched on. */
    fun isActive(context: Context): Boolean {
      val manager = context.getSystemService(DevicePolicyManager::class.java) ?: return false
      return manager.isAdminActive(component(context))
    }

    /** The system screen that asks the user to switch uninstall protection on. */
    fun enableIntent(context: Context): Intent =
        Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, component(context))
            .putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Stops SensoryGuard from being removed without your parent knowing. " +
                    "SensoryGuard cannot lock, erase or change anything on this phone.",
            )
  }
}
