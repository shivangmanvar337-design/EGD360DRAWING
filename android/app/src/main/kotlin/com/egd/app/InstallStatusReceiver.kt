package com.egd.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build

class InstallStatusReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_INSTALL_STATUS = "com.egd.app.ACTION_HYBRID_INSTALL_STATUS"
        const val EXTRA_EXPECTED_SESSION_ID = "extra_expected_session_id"
        const val EXTRA_TARGET_VERSION_CODE = "extra_target_version_code"

        @Volatile private var listener: StatusListener? = null
        @Volatile private var pendingConfirmIntent: Intent? = null
        @Volatile private var pendingConfirmSessionId: Int = -1

        interface StatusListener {
            fun onInstallSuccess(sessionId: Int, targetVersionCode: Long)
            fun onInstallPendingUserAction(sessionId: Int, confirmIntent: Intent)
            fun onInstallFailure(sessionId: Int, statusCode: Int, statusMessage: String, isPermanentIncompat: Boolean)
        }

        fun setListener(statusListener: StatusListener?) {
            listener = statusListener
            val savedIntent = pendingConfirmIntent
            val savedSession = pendingConfirmSessionId
            if (statusListener != null && savedIntent != null && savedSession > 0) {
                pendingConfirmIntent = null
                pendingConfirmSessionId = -1
                statusListener.onInstallPendingUserAction(savedSession, savedIntent)
            }
        }

        fun consumePendingConfirmationIntent(expectedSessionId: Int): Intent? {
            val saved = pendingConfirmIntent ?: return null
            if (expectedSessionId > 0 && pendingConfirmSessionId != expectedSessionId) return null
            pendingConfirmIntent = null
            pendingConfirmSessionId = -1
            return saved
        }

        fun clearPendingConfirmation() {
            pendingConfirmIntent = null
            pendingConfirmSessionId = -1
        }
    }

    override fun onReceive(context: Context, intent: Intent?) {
        if (intent == null || intent.action != ACTION_INSTALL_STATUS) return
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(InAppUpdateManager.PREFS_NAME, Context.MODE_PRIVATE)
        val activeSessionId = prefs.getInt(InAppUpdateManager.KEY_SESSION_ID, -1)
        val callbackSessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, intent.getIntExtra(EXTRA_EXPECTED_SESSION_ID, -1))
        val targetVersionCode = intent.getLongExtra(EXTRA_TARGET_VERSION_CODE, prefs.getLong(InAppUpdateManager.KEY_TARGET_VERSION_CODE, -1L))
        if (activeSessionId > 0 && callbackSessionId > 0 && activeSessionId != callbackSessionId) return

        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val rawMsg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()

        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                prefs.edit().putString(InAppUpdateManager.KEY_INSTALL_STATUS, InAppUpdateManager.STAGE_PENDING_CONFIRMATION).apply()
                if (confirmIntent != null) {
                    val activeListener = listener
                    if (activeListener != null) activeListener.onInstallPendingUserAction(callbackSessionId, confirmIntent)
                    else { pendingConfirmIntent = confirmIntent; pendingConfirmSessionId = callbackSessionId }
                } else {
                    val err = "Android requested installation confirmation, but no confirmation Intent was provided."
                    persistFailure(prefs, err, false)
                    listener?.onInstallFailure(callbackSessionId, status, err, false)
                }
            }
            PackageInstaller.STATUS_SUCCESS -> {
                clearPendingConfirmation()
                InAppUpdateManager.markInstallSucceeded(appCtx, targetVersionCode)
                listener?.onInstallSuccess(callbackSessionId, targetVersionCode)
            }
            PackageInstaller.STATUS_FAILURE_ABORTED -> fail(prefs, callbackSessionId, status, "Update installation was cancelled. Tap Retry to continue.", false)
            PackageInstaller.STATUS_FAILURE_BLOCKED -> fail(prefs, callbackSessionId, status, "Installation was blocked by Android security or device policy.", false)
            PackageInstaller.STATUS_FAILURE_CONFLICT -> fail(prefs, callbackSessionId, status, "Update signature conflicts with installed app. Ensure same release keystore.", true)
            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> fail(prefs, callbackSessionId, status, "This update APK is incompatible with your device or Android version.", true)
            PackageInstaller.STATUS_FAILURE_INVALID -> fail(prefs, callbackSessionId, status, "Downloaded update APK is invalid or corrupted. Please retry.", false)
            PackageInstaller.STATUS_FAILURE_STORAGE -> fail(prefs, callbackSessionId, status, "Not enough free storage space to install update.", false)
            else -> fail(prefs, callbackSessionId, status, "Update installation failed${if (rawMsg.isNotBlank()) " ($rawMsg)" else ""}. Please retry.", false)
        }
    }

    private fun fail(prefs: android.content.SharedPreferences, sid: Int, status: Int, msg: String, perm: Boolean) {
        clearPendingConfirmation()
        persistFailure(prefs, msg, perm)
        listener?.onInstallFailure(sid, status, msg, perm)
    }

    private fun persistFailure(prefs: android.content.SharedPreferences, message: String, perm: Boolean) {
        prefs.edit()
            .putString(InAppUpdateManager.KEY_INSTALL_STATUS, InAppUpdateManager.STAGE_FAILED)
            .putString(InAppUpdateManager.KEY_LAST_ERROR, message)
            .putBoolean(InAppUpdateManager.KEY_PERMANENT_INCOMPAT, perm)
            .putInt(InAppUpdateManager.KEY_SESSION_ID, -1)
            .apply()
    }
}
