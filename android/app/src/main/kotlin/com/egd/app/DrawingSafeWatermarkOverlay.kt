package com.egd.app

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.util.TypedValue
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random

class DrawingSafeWatermarkOverlay @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : FrameLayout(context, attrs) {

    private val handler = Handler(Looper.getMainLooper())
    private val labelView: TextView
    private var maskedEmail: String = "st***@egd"
    private var shortUid: String = "USER"
    private val timeFmt = SimpleDateFormat("dd-MMM HH:mm", Locale.US)

    private val shiftRunnable = object : Runnable {
        override fun run() {
            updateLabelText()
            moveToSafePosition()
            handler.postDelayed(this, 10_000L)
        }
    }

    init {
        isClickable = false
        isFocusable = false
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO

        labelView = TextView(context).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            setTextColor(Color.parseColor("#0F172A"))
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            rotation = -18f
            alpha = 0.14f
            isClickable = false
            isFocusable = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        addView(labelView, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT))
    }

    fun bindUserIdentity(email: String?, uid: String?) {
        maskedEmail = maskEmail(email.orEmpty())
        shortUid = uid.orEmpty().take(6).ifBlank { "USER" }
        updateLabelText()
    }

    private fun maskEmail(raw: String): String {
        val clean = raw.trim().lowercase(Locale.US)
        val parts = clean.split("@")
        if (parts.size != 2) return "st***@egd"
        val vis = if (parts[0].length <= 2) parts[0].take(1) else parts[0].take(2)
        return "$vis***@${parts[1]}"
    }

    private fun updateLabelText() {
        val ts = timeFmt.format(Date())
        labelView.text = "$maskedEmail • $shortUid • $ts"
    }

    private fun moveToSafePosition() {
        val maxW = (width - labelView.width - 48).coerceAtLeast(24)
        val maxH = (height - labelView.height - 96).coerceAtLeast(48)
        val nextX = Random.nextInt(24, maxW + 1).toFloat()
        val nextY = Random.nextInt(48, maxH + 1).toFloat()
        labelView.animate().x(nextX).y(nextY).setDuration(450L).start()
    }

    override fun onInterceptTouchEvent(ev: MotionEvent?): Boolean = false
    override fun onTouchEvent(event: MotionEvent?): Boolean = false

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        handler.removeCallbacks(shiftRunnable)
        handler.post(shiftRunnable)
    }

    override fun onDetachedFromWindow() {
        handler.removeCallbacks(shiftRunnable)
        labelView.animate().cancel()
        super.onDetachedFromWindow()
    }
}
