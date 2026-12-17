package com.sensoryguard.protection

import android.accessibilityservice.AccessibilityService
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The black cover drawn over a Short. It is an accessibility overlay, so it
 * needs no "draw over other apps" permission, and it blocks touches to the
 * video underneath until the child moves on.
 */
class OverlayController(
    private val service: AccessibilityService,
) {
  private val windowManager = service.getSystemService(WindowManager::class.java)
  private var view: View? = null

  val isShowing: Boolean
    get() = view != null

  /** What the cover says, and what its button does. */
  data class Content(
      val title: String,
      val message: String,
      val buttonText: String,
      val onButton: () -> Unit,
  )

  fun show(content: Content) {
    if (view != null) return
    val root = buildView(content)
    val params =
        WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.OPAQUE,
        )
    try {
      windowManager.addView(root, params)
      view = root
    } catch (ignored: RuntimeException) {
      // The service is not connected (for example it was just switched off).
      view = null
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

  private fun dp(value: Int): Int =
      TypedValue.applyDimension(
              TypedValue.COMPLEX_UNIT_DIP,
              value.toFloat(),
              service.resources.displayMetrics,
          )
          .toInt()

  private fun buildView(content: Content): View {
    val context = service
    val layout =
        LinearLayout(context).apply {
          orientation = LinearLayout.VERTICAL
          gravity = Gravity.CENTER
          setBackgroundColor(Color.BLACK)
          setPadding(dp(32), dp(32), dp(32), dp(32))
          isClickable = true // swallow touches meant for the video
        }

    val title =
        TextView(context).apply {
          text = content.title
          setTextColor(Color.WHITE)
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
          gravity = Gravity.CENTER
        }
    val body =
        TextView(context).apply {
          text = content.message
          setTextColor(Color.parseColor("#CBD5E1"))
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
          gravity = Gravity.CENTER
          setPadding(0, dp(12), 0, dp(32))
        }
    val next =
        Button(context).apply {
          text = content.buttonText
          isAllCaps = false
          setTextColor(Color.WHITE)
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
          background =
              GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                setColor(Color.parseColor("#2563EB"))
              }
          setPadding(dp(24), dp(14), dp(24), dp(14))
          setOnClickListener { content.onButton() }
        }
    val brand =
        TextView(context).apply {
          text = "SensoryGuard"
          setTextColor(Color.parseColor("#64748B"))
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
          gravity = Gravity.CENTER
          setPadding(0, dp(40), 0, 0)
        }

    layout.addView(title)
    layout.addView(body)
    layout.addView(
        next,
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ),
    )
    layout.addView(brand)
    return layout
  }
}
