package com.egd.app

import android.app.Activity
import android.app.Dialog
import android.os.Build
import android.view.View
import android.view.WindowManager

/**
 * Central Android screen-protection manager for EGD Drafting Studio DRM.
 * Applies WindowManager.LayoutParams.FLAG_SECURE consistently across Activities,
 * Dialogs, and WebView containers to block standard screenshots, screen recording,
 * non-secure casting/mirroring, and Recent Apps thumbnail previews, while
 * preserving TalkBack accessibility for navigation controls.
 */
object DrmSecurityManager {

    fun protectActivity(activity: Activity) {
        try {
            activity.window?.setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                activity.setRecentsScreenshotEnabled(false)
            }
        } catch (_: Exception) {
            // Never crash activity lifecycle on OEM quirks; flag is re-asserted in onResume.
        }
    }

    fun protectDialog(dialog: Dialog?) {
        try {
            dialog?.window?.setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            )
        } catch (_: Exception) {}
    }

    /**
     * Reduces exposure of protected document content to Android ContentCapture /
     * screen-scraping mechanisms (API 30+) without disabling TalkBack accessibility.
     */
    fun hardenProtectedView(view: View?) {
        if (view == null) return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                view.importantForContentCapture = View.IMPORTANT_FOR_CONTENT_CAPTURE_NO
            }
            view.isHapticFeedbackEnabled = true
        } catch (_: Exception) {}
    }

    fun isFlagSecureActive(activity: Activity): Boolean {
        val flags = activity.window?.attributes?.flags ?: 0
        return (flags and WindowManager.LayoutParams.FLAG_SECURE) != 0
    }
}
// Trigger DRM APK build
