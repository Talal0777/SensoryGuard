package com.sensoryguard.protection

import android.content.Context
import com.sensoryguard.protection.childmode.ChildMode

/**
 * Where the protection service writes down Shorts, and the controls that apply
 * to them. Noticing and covering Shorts is the same on every phone; only this
 * differs between a child's own phone and a parent's phone in child mode.
 */
internal interface ShortsBook {
  /** Shorts allowed per day on all phones together; 0 means no limit. */
  val dailyLimit: Int

  /** The parent asked to cover every Short. */
  val isDemoMode: Boolean

  /** Shorts seen today on all phones together. */
  fun seenToday(): Int

  /** Counts a new Short. [cover] gets the number today; true = it was covered. */
  fun addShort(cover: (Int) -> Boolean)

  /** A Short that was counted before is covered now. */
  fun addHidden()

  /** Reads the parent's controls again if they are not fresh. */
  fun refreshControls()
}

/** A child's own phone. */
internal class LinkedPhoneShorts(private val context: Context) : ShortsBook {
  override val dailyLimit: Int
    get() = ProtectionStore.dailyLimit(context)

  override val isDemoMode: Boolean
    get() = ProtectionStore.isDemoMode(context)

  override fun seenToday(): Int {
    val day = CloudReporter.today()
    return ProtectionStore.todayCounts(context, day).first +
        ProtectionStore.onOtherPhones(context, day).seen
  }

  override fun addShort(cover: (Int) -> Boolean) {
    val day = CloudReporter.today()
    val seenHere = ProtectionStore.recordShort(context, day)
    val hidden = cover(seenHere + ProtectionStore.onOtherPhones(context, day).seen)
    if (hidden) ProtectionStore.recordHidden(context, day)
    CloudReporter.recordShort(context, hidden)
  }

  override fun addHidden() {
    ProtectionStore.recordHidden(context, CloudReporter.today())
    CloudReporter.recordHidden(context)
  }

  override fun refreshControls() = CloudReporter.refreshSettingsIfStale(context)
}

/** A parent's phone in child mode. The counts belong to the running session. */
internal class ChildModeShorts(private val context: Context) : ShortsBook {
  override val dailyLimit: Int
    get() = ChildMode.child(context)?.dailyLimit ?: 0

  override val isDemoMode: Boolean
    get() = ChildMode.child(context)?.demoMode == true

  override fun seenToday(): Int = ChildMode.usedToday(context).seen

  override fun addShort(cover: (Int) -> Boolean) {
    ChildMode.addShorts(context, seen = 1, hidden = 0)
    if (cover(seenToday())) ChildMode.addShorts(context, seen = 0, hidden = 1)
    CloudReporter.sendSoon(context)
  }

  override fun addHidden() {
    ChildMode.addShorts(context, seen = 0, hidden = 1)
    CloudReporter.sendSoon(context)
  }

  override fun refreshControls() = CloudReporter.sendSoon(context)
}
