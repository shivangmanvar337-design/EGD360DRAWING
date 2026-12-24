package com.egd.app

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Patterns
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.ActivityResultLauncher
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings
import java.io.File

class InAppUpdateManager(
    private val activity: AppCompatActivity,
    private val unknownSourcesLauncher: ActivityResultLauncher<Intent>,
    private val minimumFetchIntervalSeconds: Long = 0L
) {
    companion object {
        private const val KEY_LATEST_VERSION_CODE = "latest_version_code"
        private const val KEY_APK_DOWNLOAD_URL = "apk_download_url"
        private const val APK_FILE_NAME = "app_update.apk"
    }

    private val remoteConfig: FirebaseRemoteConfig = FirebaseRemoteConfig.getInstance()
    private val downloadManager: DownloadManager =
        activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

    private var activeDownloadId: Long = -1L
    private var pendingApkUrl: String = ""
    private var updatePromptDialog: AlertDialog? = null
    private var progressDialog: AlertDialog? = null
    private var isReceiverRegistered: Boolean = false

    private val downloadCompleteReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (completedId == -1L || completedId != activeDownloadId) return
            unregisterDownloadReceiver()
            dismissProgressDialog()
            handleDownloadResult(completedId)
        }
    }

    fun checkForUpdate() {
        val configSettings = FirebaseRemoteConfigSettings.Builder()
            .setMinimumFetchIntervalInSeconds(minimumFetchIntervalSeconds)
            .build()
        remoteConfig.setConfigSettingsAsync(configSettings)
        remoteConfig.setDefaultsAsync(
            mapOf(
                KEY_LATEST_VERSION_CODE to BuildConfig.VERSION_CODE.toLong(),
                KEY_APK_DOWNLOAD_URL to ""
            )
        )
        remoteConfig.fetchAndActivate().addOnCompleteListener(activity) { task ->
            if (!task.isSuccessful || activity.isFinishing || activity.isDestroyed) return@addOnCompleteListener
            val latestCode = remoteConfig.getLong(KEY_LATEST_VERSION_CODE)
            val apkUrl = remoteConfig.getString(KEY_APK_DOWNLOAD_URL).trim()
            if (latestCode > BuildConfig.VERSION_CODE.toLong() && isValidHttpUrl(apkUrl)) {
                pendingApkUrl = apkUrl
                showForceUpdateDialog(latestCode, apkUrl)
            }
        }
    }

    fun onUnknownSourcesResult() {
        if (pendingApkUrl.isBlank()) return
        if (canInstallPackages()) startApkDownload(pendingApkUrl)
        else {
            Toast.makeText(activity, "Permission is required to install the update.", Toast.LENGTH_LONG).show()
            showForceUpdateDialog(remoteConfig.getLong(KEY_LATEST_VERSION_CODE), pendingApkUrl)
        }
    }

    fun cleanup() {
        unregisterDownloadReceiver()
        updatePromptDialog?.dismiss(); updatePromptDialog = null
        dismissProgressDialog()
    }

    private fun showForceUpdateDialog(latestVersionCode: Long, apkUrl: String) {
        if (activity.isFinishing || activity.isDestroyed) return
        updatePromptDialog?.dismiss()
        val dialog = AlertDialog.Builder(activity)
            .setTitle("Update Available")
            .setMessage("A newer version (Build $latestVersionCode) is available. Please update now to continue.")
            .setCancelable(false)
            .setPositiveButton("Update Now", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                if (!isValidHttpUrl(apkUrl)) {
                    Toast.makeText(activity, "Invalid update link.", Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                pendingApkUrl = apkUrl
                dialog.dismiss()
                if (canInstallPackages()) startApkDownload(apkUrl) else requestUnknownSourcesPermission()
            }
        }
        updatePromptDialog = dialog
        dialog.show()
    }

    private fun canInstallPackages(): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.packageManager.canRequestPackageInstalls() else true

    private fun requestUnknownSourcesPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
            unknownSourcesLauncher.launch(intent)
        }
    }

    private fun startApkDownload(apkUrl: String) {
        val downloadDir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return
        val targetFile = File(downloadDir, APK_FILE_NAME)
        if (targetFile.exists()) targetFile.delete()
        registerDownloadReceiver()
        showProgressDialog()
        try {
            val req = DownloadManager.Request(Uri.parse(apkUrl))
                .setTitle("Downloading Update")
                .setDescription("Downloading the latest EGD Drafting Studio APK…")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)
                .setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, APK_FILE_NAME)
            activeDownloadId = downloadManager.enqueue(req)
        } catch (e: Exception) {
            unregisterDownloadReceiver()
            dismissProgressDialog()
            Toast.makeText(activity, "Download error: ${e.localizedMessage}", Toast.LENGTH_LONG).show()
        }
    }

    private fun handleDownloadResult(downloadId: Long) {
        downloadManager.query(DownloadManager.Query().setFilterById(downloadId))?.use { c ->
            if (!c.moveToFirst()) return
            val idx = c.getColumnIndex(DownloadManager.COLUMN_STATUS)
            val st = if (idx >= 0) c.getInt(idx) else -1
            if (st != DownloadManager.STATUS_SUCCESSFUL) {
                Toast.makeText(activity, "Update download failed. Please retry.", Toast.LENGTH_LONG).show()
                showForceUpdateDialog(remoteConfig.getLong(KEY_LATEST_VERSION_CODE), pendingApkUrl)
                return
            }
            val dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return
            val apk = File(dir, APK_FILE_NAME)
            if (!apk.exists() || apk.length() == 0L) return
            val authority = "${activity.packageName}.fileprovider"
            val uri = try {
                FileProvider.getUriForFile(activity, "${activity.packageName}.provider", apk)
            } catch (_: Exception) {
                FileProvider.getUriForFile(activity, authority, apk)
            }
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(installIntent)
        }
    }

    private fun registerDownloadReceiver() {
        if (isReceiverRegistered) return
        ContextCompat.registerReceiver(
            activity, downloadCompleteReceiver,
            IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            ContextCompat.RECEIVER_EXPORTED
        )
        isReceiverRegistered = true
    }

    private fun unregisterDownloadReceiver() {
        if (!isReceiverRegistered) return
        try { activity.unregisterReceiver(downloadCompleteReceiver) } catch (_: Exception) {}
        isReceiverRegistered = false
    }

    private fun showProgressDialog() {
        if (activity.isFinishing || activity.isDestroyed) return
        dismissProgressDialog()
        val pad = (24 * activity.resources.displayMetrics.density).toInt()
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(pad, pad, pad, pad)
            addView(ProgressBar(activity).apply { isIndeterminate = true })
            addView(TextView(activity).apply {
                text = "Downloading update… Please wait."
                textSize = 15f
                setPadding((16 * activity.resources.displayMetrics.density).toInt(), 0, 0, 0)
            })
        }
        progressDialog = AlertDialog.Builder(activity).setTitle("Updating App").setView(box).setCancelable(false).create()
        progressDialog?.show()
    }

    private fun dismissProgressDialog() {
        progressDialog?.dismiss(); progressDialog = null
    }

    private fun isValidHttpUrl(url: String): Boolean {
        val l = url.lowercase()
        return url.isNotBlank() && (l.startsWith("https://") || l.startsWith("http://")) && Patterns.WEB_URL.matcher(url).matches()
    }
}
