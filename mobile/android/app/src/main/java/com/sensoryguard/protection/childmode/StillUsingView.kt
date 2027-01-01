package com.sensoryguard.protection.childmode

import android.accessibilityservice.AccessibilityService
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.sensoryguard.R

/**
 * The question itself, as a window above everything else, in the app's own
 * look (see src/theme). Like the covers it takes no keys: Android's back and
 * home do not close it, so it has to be answered.
 */
internal class StillUsingView(private val service: AccessibilityService) {
  private val windowManager = service.getSystemService(WindowManager::class.java)
  private var view: View? = null

  val isShowing: Boolean
    get() = view != null

  /** Returns false if Android does not allow it now. */
  fun show(childName: String, onParent: () -> Unit, onChild: () -> Unit): Boolean {
    if (view != null) return true
    val root = build(childName, onParent, onChild)
    val params =
        WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.OPAQUE,
        )
    // Screen readers say this when the window opens.
    params.title = service.getString(R.string.still_using_title, childName)
    return try {
      windowManager.addView(root, params)
      view = root
      true
    } catch (ignored: RuntimeException) {
      false
    }
  }

  fun hide() {
    val current = view ?: return
    view = null
    try {
      windowManager.removeView(current)
    } catch (ignored: RuntimeException) {
      // Already removed.
    }
  }

  // ------------------------------------------------------------------ looks

  private fun dp(value: Int): Int =
      TypedValue.applyDimension(
              TypedValue.COMPLEX_UNIT_DIP,
              value.toFloat(),
              service.resources.displayMetrics,
          )
          .toInt()

  private fun font(name: String): Typeface =
      try {
        Typeface.createFromAsset(service.assets, "fonts/Figtree-$name.ttf")
      } catch (ignored: RuntimeException) {
        Typeface.DEFAULT_BOLD
      }

  private fun text(words: String, size: Float, color: Int, font: String) =
      TextView(service).apply {
        text = words
        setTextColor(color)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
        typeface = font(font)
      }

  private fun build(childName: String, onParent: () -> Unit, onChild: () -> Unit): View {
    val page =
        LinearLayout(service).apply {
          orientation = LinearLayout.VERTICAL
          addView(header(childName))
          addView(
              sheet(onParent, onChild),
              LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f),
          )
        }
    // Scrolls if large text does not fit.
    return ScrollView(service).apply {
      isFillViewport = true
      setBackgroundColor(Color.WHITE)
      isClickable = true // swallow touches meant for the app below
      addView(page)
      // Keeps the last button clear of Android's own buttons at the bottom.
      setOnApplyWindowInsetsListener { view, insets ->
        @Suppress("DEPRECATION")
        view.setPadding(0, 0, 0, insets.systemWindowInsetBottom)
        insets
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        accessibilityPaneTitle = service.getString(R.string.still_using_title, childName)
      }
    }
  }

  private fun header(childName: String): View {
    val badge =
        text(firstLetter(childName), 40f, NAVY, "ExtraBold").apply {
          gravity = Gravity.CENTER
          background =
              GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(LAVENDER)
                setStroke(dp(4), Color.WHITE)
              }
          // The name is in the title.
          importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
    val title =
        text(service.getString(R.string.still_using_title, childName), 28f, Color.WHITE, "ExtraBold")
            .apply {
              gravity = Gravity.CENTER
              if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) isAccessibilityHeading = true
            }
    val message =
        text(service.getString(R.string.still_using_text, childName), 16f, SOFT_WHITE, "Regular")
            .apply {
              gravity = Gravity.CENTER
              setPadding(0, dp(8), 0, 0)
            }
    return LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      background = HeaderBackground(service.resources.displayMetrics.density)
      setPadding(dp(20), dp(72), dp(20), dp(32))
      addView(badge, LinearLayout.LayoutParams(dp(96), dp(96)))
      addView(title, wide(topMargin = 20))
      addView(message, wide())
    }
  }

  private fun firstLetter(name: String): String {
    val trimmed = name.trim()
    if (trimmed.isEmpty()) return ""
    return String(Character.toChars(trimmed.codePointAt(0))).uppercase()
  }

  private fun sheet(onParent: () -> Unit, onChild: () -> Unit): View {
    val note =
        LinearLayout(service).apply {
          orientation = LinearLayout.VERTICAL
          background =
              GradientDrawable(
                      GradientDrawable.Orientation.TL_BR,
                      intArrayOf(ORANGE_FROM, ORANGE_TO),
                  )
                  .apply { cornerRadius = dp(24).toFloat() }
          setPadding(dp(16), dp(16), dp(16), dp(16))
          addView(text(service.getString(R.string.still_using_note_title), 16f, INK, "Bold"))
          addView(text(service.getString(R.string.still_using_note_text), 14f, INK, "Regular"))
        }
    return LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(20), dp(24), dp(20), dp(24))
      addView(note, wide())
      addView(
          View(service),
          LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(20), 1f),
      )
      addView(
          button(R.string.still_using_parent, NAVY, Color.WHITE, onParent),
          wide(),
      )
      addView(
          button(R.string.still_using_child, PALE, NAVY, onChild),
          wide(topMargin = 10),
      )
    }
  }

  private fun button(words: Int, fill: Int, ink: Int, onPress: () -> Unit) =
      Button(service).apply {
        text = service.getString(words)
        isAllCaps = false
        setTextColor(ink)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
        typeface = font("Bold")
        minHeight = dp(56)
        stateListAnimator = null
        background =
            GradientDrawable().apply {
              cornerRadius = dp(18).toFloat()
              setColor(fill)
            }
        setPadding(dp(16), dp(12), dp(16), dp(12))
        // The window closes with the first tap, so a second one does nothing.
        setOnClickListener { if (isShowing) onPress() }
      }

  private fun wide(topMargin: Int = 0) =
      LinearLayout.LayoutParams(
              LinearLayout.LayoutParams.MATCH_PARENT,
              LinearLayout.LayoutParams.WRAP_CONTENT,
          )
          .apply { this.topMargin = dp(topMargin) }

  /** Navy with two pink circles, as on the app's pages. */
  private class HeaderBackground(private val density: Float) : Drawable() {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    override fun draw(canvas: Canvas) {
      val right = bounds.right.toFloat()
      canvas.drawColor(NAVY)
      paint.color = PINK
      canvas.drawCircle(right - 20 * density, 10 * density, 90 * density, paint)
      canvas.drawCircle(right - 143 * density, 53 * density, 13 * density, paint)
    }

    override fun setAlpha(alpha: Int) = Unit

    override fun setColorFilter(filter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.OPAQUE
  }

  private companion object {
    // The names in src/theme/colors.ts: primary, primaryLight, accent, …
    val NAVY = Color.parseColor("#243F9C")
    val PALE = Color.parseColor("#EDF0FB")
    val PINK = Color.parseColor("#F59CA9")
    val LAVENDER = Color.parseColor("#C6D0FA")
    val SOFT_WHITE = Color.parseColor("#E3E8FB")
    val INK = Color.parseColor("#141B34")
    val ORANGE_FROM = Color.parseColor("#FFEBCF")
    val ORANGE_TO = Color.parseColor("#FFD7A6")
  }
}
