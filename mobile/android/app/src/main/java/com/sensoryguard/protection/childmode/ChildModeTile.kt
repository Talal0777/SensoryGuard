package com.sensoryguard.protection.childmode

import android.annotation.SuppressLint
import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Context
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.sensoryguard.R

/**
 * The "Child mode" button in quick settings. It only opens SensoryGuard: on
 * "Give phone to child" with all its checks, or on "Child mode is on". It
 * never starts or stops child mode itself.
 */
class ChildModeTile : TileService() {
  private val onChildModeChanged: () -> Unit = { show() }

  override fun onTileAdded() {
    saveAdded(this, true)
    show()
  }

  override fun onTileRemoved() = saveAdded(this, false)

  /** The button can be seen now. */
  override fun onStartListening() {
    // It may have been added before this was written down.
    saveAdded(this, true)
    ChildMode.addListener(onChildModeChanged)
    show()
  }

  override fun onStopListening() = ChildMode.removeListener(onChildModeChanged)

  override fun onDestroy() {
    ChildMode.removeListener(onChildModeChanged)
    super.onDestroy()
  }

  private fun mode(): PhoneMode =
      try {
        ChildMode.mode(this)
      } catch (ignored: RuntimeException) {
        PhoneMode.IDLE // The app itself finds out, and shows nothing if it cannot.
      }

  private fun show() {
    val tile = qsTile ?: return
    val mode = mode()
    tile.label = getString(R.string.child_mode)
    tile.icon = Icon.createWithResource(this, R.drawable.ic_child_mode)
    tile.state =
        when (mode) {
          PhoneMode.CHILD_MODE -> Tile.STATE_ACTIVE
          PhoneMode.IDLE -> Tile.STATE_INACTIVE
          // A child's own phone cannot be given to a child.
          PhoneMode.LINKED -> Tile.STATE_UNAVAILABLE
        }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      tile.subtitle =
          getString(
              when (mode) {
                PhoneMode.CHILD_MODE -> R.string.tile_on
                PhoneMode.IDLE -> R.string.tile_off
                PhoneMode.LINKED -> R.string.tile_linked
              },
          )
    }
    tile.updateTile()
  }

  override fun onClick() {
    if (mode() == PhoneMode.LINKED) return show()
    if (isLocked) unlockAndRun(::open) else open()
  }

  private fun open() {
    // Asked again: it may have changed while the phone was being unlocked.
    val screen =
        if (mode() == PhoneMode.CHILD_MODE) OpenRequest.Screen.CHILD_MODE
        else OpenRequest.Screen.GIVE_PHONE
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(OpenRequest.pendingIntent(this, screen))
    } else {
      openBeforeAndroid14(screen)
    }
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  @Suppress("DEPRECATION")
  private fun openBeforeAndroid14(screen: OpenRequest.Screen) =
      startActivityAndCollapse(OpenRequest.intent(this, screen))

  companion object {
    private const val PREFS = "sensoryguard_child_mode_tile"
    private const val KEY_ADDED = "added"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun saveAdded(context: Context, added: Boolean) {
      if (prefs(context).getBoolean(KEY_ADDED, false) == added) return
      prefs(context).edit().putBoolean(KEY_ADDED, added).apply()
    }

    /** "added", "not_added", or "by_hand": Android cannot be asked to add it. */
    fun state(context: Context): String =
        when {
          prefs(context).getBoolean(KEY_ADDED, false) -> "added"
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> "not_added"
          else -> "by_hand"
        }

    /** Android asks the parent. [onDone] gets true if the button is there. */
    fun requestAdd(context: Context, onDone: (Boolean) -> Unit) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return onDone(false)
      val manager =
          context.getSystemService(StatusBarManager::class.java) ?: return onDone(false)
      manager.requestAddTileService(
          ComponentName(context, ChildModeTile::class.java),
          context.getString(R.string.child_mode),
          Icon.createWithResource(context, R.drawable.ic_child_mode),
          context.mainExecutor,
      ) { result ->
        val added =
            result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ||
                result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED
        if (added) saveAdded(context, true)
        onDone(added)
      }
    }
  }
}
