package com.egd360.app

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.fragment.app.FragmentActivity

/**
 * Manages Automatic App Lock across Android lifecycle events (background/foreground,
 * incoming calls, process recreation) with privacy overlay + FLAG_SECURE protection.
 */
class AppLockLifecycleManager(
    private val activity: FragmentActivity,
    private val prefs: SecureLockPrefs,
    private val bioAuth: BiometricAuthManager,
    private val onRequestSignOut: () -> Unit
) {
    private var isLocked: Boolean = false
    private var lastBackgroundElapsedMs: Long = 0L
    private var ignoreNextLifecycleCycle: Boolean = false
    private var lockOverlay: FrameLayout? = null
    private var statusTextView: TextView? = null

    fun attachOverlayTo(root: FrameLayout) {
        val overlay = FrameLayout(activity).apply {
            setBackgroundColor(Color.parseColor("#0B1E5B"))
            visibility = View.GONE
            isClickable = true
            isFocusable = true
        }

        val card = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(64, 72, 64, 72)
            background = GradientDrawable().apply {
                setColor(Color.WHITE)
                cornerRadius = 40f
            }
        }

        val badge = TextView(activity).apply {
            text = "🔒 EGD SECURITY LOCK"
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#1D4ED8"))
            gravity = Gravity.CENTER
        }
        val title = TextView(activity).apply {
            text = "EGD Drafting Studio Locked"
            textSize = 21f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#0F172A"))
            gravity = Gravity.CENTER
            setPadding(0, 18, 0, 12)
        }
        val status = TextView(activity).apply {
            text = "Authenticate with Fingerprint, Face, or Device PIN to continue."
            textSize = 14f
            setTextColor(Color.parseColor("#475569"))
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 32)
        }
        statusTextView = status

        val unlockBtn = Button(activity).apply {
            text = "Unlock App"
            isAllCaps = false
            textSize = 15f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#2563EB"))
                cornerRadius = 24f
            }
            setPadding(48, 28, 48, 28)
            setOnClickListener { triggerUnlockPrompt() }
        }

        val signOutBtn = Button(activity).apply {
            text = "Sign Out & Switch Account"
            isAllCaps = false
            textSize = 13.5f
            setTextColor(Color.parseColor("#DC2626"))
            setBackgroundColor(Color.TRANSPARENT)
            setPadding(24, 24, 24, 8)
            setOnClickListener {
                unlockOverlayOnly()
                prefs.clearActiveSession()
                onRequestSignOut()
            }
        }

        card.addView(badge)
        card.addView(title)
        card.addView(status)
        card.addView(unlockBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ))
        card.addView(signOutBtn)

        val cardParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER
        ).apply { setMargins(56, 56, 56, 56) }

        overlay.addView(card, cardParams)
        root.addView(overlay, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        lockOverlay = overlay
    }

    /** Called on cold start / Android process recreation */
    fun checkInitialLockOnStartup() {
        val uid = prefs.getActiveUid()
        if (uid.isEmpty()) return
        val settings = prefs.loadSettings(uid)
        if (settings.appLockEnabled || settings.biometricEnabled) {
            lockAndPrompt("Authenticate to access your EGD account.")
        }
    }

    fun onActivityPaused() {
        if (bioAuth.isAuthInProgress()) {
            ignoreNextLifecycleCycle = true
            return
        }
        val uid = prefs.getActiveUid()
        if (uid.isEmpty()) return
        val settings = prefs.loadSettings(uid)
        if (settings.appLockEnabled) {
            // Protect recent-apps thumbnail immediately with privacy flag
            activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            if (settings.lockDelayMs == 0L) {
                showLockOverlay("App locked for your privacy.")
            }
        }
    }

    fun onActivityStopped() {
        if (bioAuth.isAuthInProgress()) {
            ignoreNextLifecycleCycle = true
            return
        }
        lastBackgroundElapsedMs = SystemClock.elapsedRealtime()
        val uid = prefs.getActiveUid()
        if (uid.isEmpty()) return
        val settings = prefs.loadSettings(uid)
        if (settings.appLockEnabled && settings.lockDelayMs == 0L) {
            showLockOverlay("App locked for your privacy.")
        }
    }

    fun onActivityResumed() {
        if (ignoreNextLifecycleCycle) {
            ignoreNextLifecycleCycle = false
            return
        }
        val uid = prefs.getActiveUid()
        if (uid.isEmpty()) {
            unlockOverlayOnly()
            return
        }
        val settings = prefs.loadSettings(uid)
        if (!settings.appLockEnabled) {
            if (!isLocked) activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            return
        }
        if (isLocked) {
            if (!bioAuth.isAuthInProgress()) triggerUnlockPrompt()
            return
        }
        if (lastBackgroundElapsedMs > 0L) {
            val awayMs = SystemClock.elapsedRealtime() - lastBackgroundElapsedMs
            lastBackgroundElapsedMs = 0L
            if (awayMs >= settings.lockDelayMs) {
                lockAndPrompt("Authenticate to resume your EGD session.")
                return
            }
        }
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    fun onUserAuthenticated(uid: String) {
        val prevUid = prefs.getActiveUid()
        if (prevUid.isNotEmpty() && prevUid != uid) {
            // Account switched: reset any prior lock state
            lastBackgroundElapsedMs = 0L
        }
        prefs.setActiveUid(uid)
        unlockOverlayOnly()
    }

    fun onUserLoggedOut() {
        prefs.clearActiveSession()
        lastBackgroundElapsedMs = 0L
        unlockOverlayOnly()
    }

    private fun showLockOverlay(msg: String) {
        isLocked = true
        activity.runOnUiThread {
            activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            statusTextView?.text = msg
            lockOverlay?.visibility = View.VISIBLE
            lockOverlay?.bringToFront()
        }
    }

    private fun lockAndPrompt(msg: String) {
        showLockOverlay(msg)
        triggerUnlockPrompt()
    }

    fun triggerUnlockPrompt() {
        val uid = prefs.getActiveUid()
        if (uid.isEmpty()) {
            unlockOverlayOnly()
            return
        }
        if (bioAuth.isAuthInProgress()) return
        val settings = prefs.loadSettings(uid)
        bioAuth.authenticate(
            mode = settings.authMode,
            title = "Unlock EGD Drafting Studio",
            subtitle = "Verify your identity to access your EGD account"
        ) { outcome ->
            activity.runOnUiThread {
                if (outcome.success) {
                    unlockOverlayOnly()
                } else {
                    // Never unlock after an authentication error or cancellation
                    statusTextView?.text = outcome.message
                    lockOverlay?.visibility = View.VISIBLE
                }
            }
        }
    }

    private fun unlockOverlayOnly() {
        isLocked = false
        activity.runOnUiThread {
            lockOverlay?.visibility = View.GONE
            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }
}
