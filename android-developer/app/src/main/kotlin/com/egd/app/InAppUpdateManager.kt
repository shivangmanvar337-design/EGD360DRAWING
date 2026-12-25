package com.egd.app

import android.app.AlertDialog
import android.app.DownloadManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.database.Cursor
import android.graphics.Color
import android.graphics.Typeface
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.StatFs
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.lang.ref.WeakReference
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.ZipFile

class InAppUpdateManager(
    activity: FragmentActivity,
    private val unknownSourcesLauncher: ActivityResultLauncher<Intent>,
    private val installConfirmationLauncher: ActivityResultLauncher<Intent>
) : InstallStatusReceiver.Companion.StatusListener {

    companion object {
        private const val TAG = "InAppUpdateManager"
        const val PREFS_NAME = "egd_hybrid_in_app_update_prefs"
        const val KEY_DOWNLOAD_ID = "active_download_id"
        const val KEY_TARGET_VERSION_CODE = "target_version_code"
        const val KEY_TARGET_APK_URL = "target_apk_url"
        const val KEY_APK_FILENAME = "apk_filename"
        const val KEY_SESSION_ID = "install_session_id"
        const val KEY_INSTALL_STATUS = "install_status"
        const val KEY_LAST_ERROR = "last_error"
        const val KEY_PERMISSION_PENDING = "permission_workflow_pending"
        const val KEY_UPDATE_PENDING = "update_pending"
        const val KEY_PERMANENT_INCOMPAT = "permanent_incompat"
        const val KEY_LEGACY_MIGRATED = "legacy_github_updater_migrated"

        const val RC_LATEST_VERSION_CODE = "latest_version_code"
        const val RC_APK_DOWNLOAD_URL = "apk_download_url"

        const val STAGE_IDLE = "IDLE"
        const val STAGE_UPDATE_AVAILABLE = "UPDATE_AVAILABLE"
        const val STAGE_PERMISSION_REQUIRED = "PERMISSION_REQUIRED"
        const val STAGE_DOWNLOADING = "DOWNLOADING"
        const val STAGE_VERIFYING = "VERIFYING"
        const val STAGE_PREPARING = "PREPARING"
        const val STAGE_INSTALLING = "INSTALLING"
        const val STAGE_PENDING_CONFIRMATION = "PENDING_CONFIRMATION"
        const val STAGE_COMPLETED = "COMPLETED"
        const val STAGE_FAILED = "FAILED"

        private const val RELEASE_FETCH_INTERVAL_SEC = 300L
        private const val MIN_REQUIRED_STORAGE_BYTES = 25L * 1024L * 1024L
        private const val ZERO_BYTE_STALL_TIMEOUT_MS = 25_000L

        fun markInstallSucceeded(appContext: Context, targetVersionCode: Long) {
            val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val oldFile = prefs.getString(KEY_APK_FILENAME, "").orEmpty()
            prefs.edit()
                .putString(KEY_INSTALL_STATUS, STAGE_COMPLETED)
                .putBoolean(KEY_UPDATE_PENDING, false)
                .putBoolean(KEY_PERMISSION_PENDING, false)
                .putLong(KEY_DOWNLOAD_ID, -1L)
                .putInt(KEY_SESSION_ID, -1)
                .putString(KEY_LAST_ERROR, "")
                .putBoolean(KEY_PERMANENT_INCOMPAT, false)
                .apply()
            if (oldFile.isNotBlank()) {
                try {
                    val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                    if (dir != null) File(dir, oldFile).takeIf { it.exists() }?.delete()
                } catch (_: Exception) {}
            }
        }
    }

    private val activityRef = WeakReference(activity)
    private val appContext: Context = activity.applicationContext
    private val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()

    private val isCheckingRc = AtomicBoolean(false)
    private val isInstallingNow = AtomicBoolean(false)
    private var downloadReceiverRegistered = false
    private var downloadStartedAtMs: Long = 0L

    private var mandatoryDialog: AlertDialog? = null
    private var permissionDialog: AlertDialog? = null
    private var progressDialog: AlertDialog? = null
    private var tvStageTitle: TextView? = null
    private var tvStageMessage: TextView? = null
    private var tvBytesInfo: TextView? = null
    private var progressBar: ProgressBar? = null
    private var btnActionPrimary: Button? = null
    private var btnActionSecondary: Button? = null

    private var currentStage: String = STAGE_IDLE
    private var lastCheckedAt: String = "Not checked yet"
    private var remoteVersionCode: Long = getInstalledVersionCode()
    private var remoteApkUrl: String = ""

    private val downloadCompleteReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            val expectedId = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
            if (completedId <= 0L || expectedId <= 0L || completedId != expectedId) return
            mainHandler.removeCallbacks(progressPollRunnable)
            verifyDownloadViaManager(completedId)
        }
    }

    private val progressPollRunnable = object : Runnable {
        override fun run() {
            val activeId = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
            if (activeId <= 0L || currentStage != STAGE_DOWNLOADING) return
            pollDownloadProgress(activeId)
            if (currentStage == STAGE_DOWNLOADING && prefs.getLong(KEY_DOWNLOAD_ID, -1L) == activeId) {
                mainHandler.postDelayed(this, 600L)
            }
        }
    }

    fun onCreate() {
        migrateAndCleanLegacyGithubUpdater()
        cleanupOldApkFiles(keepFilename = prefs.getString(KEY_APK_FILENAME, "").orEmpty())
        InstallStatusReceiver.setListener(this)
        registerDownloadReceiver()
        checkInstallationStatus()
    }

    fun onResume() {
        InstallStatusReceiver.setListener(this)
        registerDownloadReceiver()
        checkInstallationStatus()
        recoverPendingDownload()
        recoverPendingInstallation()
    }

    fun onPause() { mainHandler.removeCallbacks(progressPollRunnable) }

    fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        unregisterDownloadReceiver()
        InstallStatusReceiver.setListener(null)
        dismissDialogsSafely()
    }

    fun registerDownloadReceiver() {
        if (downloadReceiverRegistered) return
        try {
            ContextCompat.registerReceiver(appContext, downloadCompleteReceiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), ContextCompat.RECEIVER_EXPORTED)
            downloadReceiverRegistered = true
        } catch (_: Exception) { downloadReceiverRegistered = false }
    }

    fun unregisterDownloadReceiver() {
        if (!downloadReceiverRegistered) return
        try { appContext.unregisterReceiver(downloadCompleteReceiver) } catch (_: Exception) {}
        downloadReceiverRegistered = false
    }

    private fun migrateAndCleanLegacyGithubUpdater() {
        if (prefs.getBoolean(KEY_LEGACY_MIGRATED, false)) return
        try {
            appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)?.listFiles()?.forEach { f ->
                if (f.isFile && f.name.endsWith(".apk", true) && !f.name.startsWith("${appContext.packageName}-update-")) {
                    try { f.delete() } catch (_: Exception) {}
                }
            }
            prefs.edit().putBoolean(KEY_LEGACY_MIGRATED, true).apply()
        } catch (_: Exception) {}
    }

    fun checkForUpdates(manualTrigger: Boolean = false) {
        if (isInstallingNow.get()) return
        val activeDl = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
        if (activeDl > 0L && currentStage == STAGE_DOWNLOADING) {
            showProgressUi(STAGE_DOWNLOADING, "Downloading Update", "Resuming active download...", indeterminate = true)
            return
        }
        if (!isCheckingRc.compareAndSet(false, true)) return
        try {
            val rc = FirebaseRemoteConfig.getInstance()
            val settings = FirebaseRemoteConfigSettings.Builder()
                .setMinimumFetchIntervalInSeconds(if (BuildConfig.DEBUG) 0L else RELEASE_FETCH_INTERVAL_SEC)
                .setFetchTimeoutInSeconds(15L)
                .build()
            rc.setConfigSettingsAsync(settings)
            rc.setDefaultsAsync(mapOf(RC_LATEST_VERSION_CODE to BuildConfig.VERSION_CODE.toLong(), RC_APK_DOWNLOAD_URL to ""))
            val interval = if (manualTrigger || BuildConfig.DEBUG) 0L else RELEASE_FETCH_INTERVAL_SEC
            rc.fetch(interval).continueWithTask { rc.activate() }.addOnCompleteListener {
                isCheckingRc.set(false)
                lastCheckedAt = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.US).format(Date())
                evaluateRemoteConfig(rc)
            }
        } catch (_: Exception) { isCheckingRc.set(false) }
    }

    private fun evaluateRemoteConfig(rc: FirebaseRemoteConfig) {
        val latestCode = try { rc.getLong(RC_LATEST_VERSION_CODE) } catch (_: Exception) { -1L }
        val apkUrl = try { rc.getString(RC_APK_DOWNLOAD_URL).trim() } catch (_: Exception) { "" }
        val installedCode = getInstalledVersionCode()
        if (latestCode <= 0L || latestCode <= installedCode || !isValidHttpsUrl(apkUrl)) return
        remoteVersionCode = latestCode
        remoteApkUrl = apkUrl
        prefs.edit().putLong(KEY_TARGET_VERSION_CODE, latestCode).putString(KEY_TARGET_APK_URL, apkUrl).putBoolean(KEY_UPDATE_PENDING, true).apply()
        currentStage = STAGE_UPDATE_AVAILABLE
        mainHandler.post { showMandatoryUpdateDialog(latestCode, apkUrl) }
    }

    fun triggerUpdateNow() {
        val targetCode = if (remoteVersionCode > getInstalledVersionCode()) remoteVersionCode else prefs.getLong(KEY_TARGET_VERSION_CODE, -1L)
        val url = remoteApkUrl.ifBlank { prefs.getString(KEY_TARGET_APK_URL, "").orEmpty() }
        if (targetCode > getInstalledVersionCode() && isValidHttpsUrl(url)) startUpdateWorkflow(targetCode, url)
        else checkForUpdates(manualTrigger = true)
    }

    fun getStatusJson(): String {
        val installedCode = getInstalledVersionCode()
        val targetCode = maxOf(installedCode, remoteVersionCode, prefs.getLong(KEY_TARGET_VERSION_CODE, installedCode))
        return JSONObject().apply {
            put("appName", "EGD DRAFTING STUDIO")
            put("installedVersion", "${BuildConfig.VERSION_NAME} ($installedCode)")
            put("latestVersion", "$targetCode")
            put("status", currentStage)
            put("lastChecked", lastCheckedAt)
            put("updateAvailable", targetCode > installedCode)
            put("mandatory", targetCode > installedCode)
            put("source", "Firebase Remote Config")
        }.toString()
    }

    private fun showMandatoryUpdateDialog(targetVersionCode: Long, apkUrl: String) {
        val act = getLiveActivity() ?: return
        if (mandatoryDialog?.isShowing == true || progressDialog?.isShowing == true || isInstallingNow.get()) return
        val dialog = AlertDialog.Builder(act)
            .setTitle("New Update Available")
            .setMessage("A new version of EGD Drafting Studio is available. Update the application to continue using the latest features and improvements.\n\nCurrent Version Code: ${getInstalledVersionCode()}\nLatest Version Code: $targetVersionCode")
            .setCancelable(false)
            .setPositiveButton("Update Now", null)
            .create()
        dialog.setCanceledOnTouchOutside(false)
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE)?.setOnClickListener {
                dialog.dismiss(); mandatoryDialog = null
                startUpdateWorkflow(targetVersionCode, apkUrl)
            }
        }
        mandatoryDialog = dialog
        try { dialog.show() } catch (_: Exception) {}
    }

    private fun startUpdateWorkflow(targetVersionCode: Long, apkUrl: String) {
        if (!isValidHttpsUrl(apkUrl)) {
            showFailureUi("Invalid or non-HTTPS APK download URL in Firebase Remote Config.", apkUrl)
            return
        }
        if (!isNetworkConnected()) {
            showFailureUi("No internet connection detected. Please connect to Wi-Fi or mobile data and retry.", apkUrl)
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !appContext.packageManager.canRequestPackageInstalls()) {
            currentStage = STAGE_PERMISSION_REQUIRED
            prefs.edit().putBoolean(KEY_PERMISSION_PENDING, true).putBoolean(KEY_UPDATE_PENDING, true)
                .putLong(KEY_TARGET_VERSION_CODE, targetVersionCode).putString(KEY_TARGET_APK_URL, apkUrl).apply()
            showInstallPermissionExplanationDialog()
            return
        }
        prefs.edit().putBoolean(KEY_PERMISSION_PENDING, false).apply()
        beginOrReuseApkDownload(targetVersionCode, apkUrl)
    }

    private fun showInstallPermissionExplanationDialog() {
        val act = getLiveActivity() ?: return
        if (permissionDialog?.isShowing == true) return
        val dialog = AlertDialog.Builder(act)
            .setTitle("Allow App Updates")
            .setMessage("To install application updates downloaded directly from our official update server, Android requires permission to install updates from this application. Please enable Allow from this source in the next Settings screen.")
            .setCancelable(false)
            .setPositiveButton("Continue") { d, _ -> d.dismiss(); permissionDialog = null; launchUnknownSourcesSettings() }
            .setNegativeButton("Not Now") { d, _ ->
                d.dismiss(); permissionDialog = null
                showProgressUi(STAGE_PERMISSION_REQUIRED, "Permission Required", "Update is paused until \"Allow from this source\" is enabled in Settings.", false, "Open Settings", { launchUnknownSourcesSettings() })
            }
            .create()
        dialog.setCanceledOnTouchOutside(false)
        permissionDialog = dialog
        try { dialog.show() } catch (_: Exception) {}
    }

    private fun launchUnknownSourcesSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        try {
            unknownSourcesLauncher.launch(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${appContext.packageName}")))
        } catch (e: Exception) {
            showFailureUi("Could not open Install Unknown Apps Settings: ${e.localizedMessage ?: "Unavailable"}")
        }
    }

    fun onUnknownSourcesSettingsReturned() {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || appContext.packageManager.canRequestPackageInstalls()
        if (granted) {
            prefs.edit().putBoolean(KEY_PERMISSION_PENDING, false).apply()
            val targetCode = prefs.getLong(KEY_TARGET_VERSION_CODE, remoteVersionCode)
            val apkUrl = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
            if (targetCode > getInstalledVersionCode() && isValidHttpsUrl(apkUrl)) {
                val existingApk = getValidatedExistingApkFile(targetCode)
                if (existingApk != null) startHybridInstallation(existingApk, targetCode)
                else beginOrReuseApkDownload(targetCode, apkUrl)
            }
        } else {
            currentStage = STAGE_PERMISSION_REQUIRED
            showProgressUi(STAGE_PERMISSION_REQUIRED, "Allow App Updates", "Permission was not granted. Enable \"Allow from this source\" to install the update.", false, "Open Settings", { launchUnknownSourcesSettings() })
        }
    }

    private fun beginOrReuseApkDownload(targetVersionCode: Long, apkUrl: String) {
        if (!isValidHttpsUrl(apkUrl)) {
            showFailureUi("Malformed download URL. Please verify apk_download_url in Firebase Remote Config.", apkUrl)
            return
        }
        getValidatedExistingApkFile(targetVersionCode)?.let { startHybridInstallation(it, targetVersionCode); return }

        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: run {
            showFailureUi("Android DownloadManager is unavailable on this device.", apkUrl)
            return
        }

        // Check existing download ID: only reuse if actively RUNNING with bytes moving or SUCCESSFUL
        val activeId = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
        if (activeId > 0L) {
            val st = queryDownloadStatus(dm, activeId)
            if (st == DownloadManager.STATUS_SUCCESSFUL) {
                verifyDownloadViaManager(activeId)
                return
            } else if (st == DownloadManager.STATUS_RUNNING) {
                downloadStartedAtMs = System.currentTimeMillis()
                currentStage = STAGE_DOWNLOADING
                showProgressUi(STAGE_DOWNLOADING, "Downloading Update", "Downloading update...", true, "Download in Browser", { openUrlInBrowser(apkUrl) })
                mainHandler.removeCallbacks(progressPollRunnable)
                mainHandler.post(progressPollRunnable)
                return
            } else {
                // Cancel stale/failed/paused-forever download before enqueueing fresh
                try { dm.remove(activeId) } catch (_: Exception) {}
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
            }
        }

        val downloadsDir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: run {
            showFailureUi("App private Downloads directory is unavailable.", apkUrl)
            return
        }
        if (!downloadsDir.exists()) downloadsDir.mkdirs()
        if (!hasSufficientStorage(downloadsDir)) {
            showFailureUi("Insufficient storage space (need at least 25 MB free).", apkUrl)
            return
        }

        val fileName = "${appContext.packageName}-update-$targetVersionCode.apk"
        // Delete any existing APK at the destination path BEFORE enqueue() to prevent ERROR_FILE_ALREADY_EXISTS
        cleanupOldApkFiles("")
        val destFile = File(downloadsDir, fileName)
        if (destFile.exists()) {
            try { destFile.delete() } catch (_: Exception) {}
        }

        try {
            val parsedUri = Uri.parse(apkUrl)
            val req = DownloadManager.Request(parsedUri)
                .setTitle("EGD Drafting Studio Update")
                .setDescription("Downloading version $targetVersionCode")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(appContext, Environment.DIRECTORY_DOWNLOADS, fileName)
                .setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI or DownloadManager.Request.NETWORK_MOBILE)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)

            val dlId = dm.enqueue(req)
            downloadStartedAtMs = System.currentTimeMillis()
            prefs.edit()
                .putLong(KEY_DOWNLOAD_ID, dlId)
                .putLong(KEY_TARGET_VERSION_CODE, targetVersionCode)
                .putString(KEY_TARGET_APK_URL, apkUrl)
                .putString(KEY_APK_FILENAME, fileName)
                .putString(KEY_INSTALL_STATUS, STAGE_DOWNLOADING)
                .putBoolean(KEY_PERMANENT_INCOMPAT, false)
                .apply()

            currentStage = STAGE_DOWNLOADING
            showProgressUi(
                STAGE_DOWNLOADING,
                "Downloading Update",
                "Connecting to download server...",
                indeterminate = true,
                actionLabel = "Download in Browser",
                onAction = { openUrlInBrowser(apkUrl) }
            )
            mainHandler.removeCallbacks(progressPollRunnable)
            mainHandler.postDelayed(progressPollRunnable, 500L)
        } catch (e: Exception) {
            Log.e(TAG, "DownloadManager enqueue failed", e)
            showFailureUi("Failed to start APK download: ${e.localizedMessage ?: "Error"}", apkUrl)
        }
    }

    private fun pollDownloadProgress(downloadId: Long) {
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        val fallbackUrl = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
        var c: Cursor? = null
        try {
            c = dm.query(DownloadManager.Query().setFilterById(downloadId))
            if (c == null || !c.moveToFirst()) {
                mainHandler.removeCallbacks(progressPollRunnable)
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                Log.e(TAG, "DownloadManager record missing for id=$downloadId")
                showFailureUi("Download was cancelled or removed by the system. Tap Retry or download in browser.", fallbackUrl)
                return
            }

            val status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
            val reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
            val downloaded = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)).coerceAtLeast(0L)
            val total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))

            when (status) {
                DownloadManager.STATUS_PENDING -> {
                    val elapsed = System.currentTimeMillis() - downloadStartedAtMs
                    val msg = if (elapsed > ZERO_BYTE_STALL_TIMEOUT_MS) {
                        "Download is queued by Android. Tap 'Download in Browser' for instant download."
                    } else {
                        "Waiting for download to start..."
                    }
                    updateProgressUi(msg, if (downloaded > 0L) "${formatBytes(downloaded)} downloaded" else "Queued...", -1)
                }

                DownloadManager.STATUS_PAUSED -> {
                    Log.w(TAG, "DownloadManager PAUSED id=$downloadId reason=$reason downloaded=$downloaded")
                    val pauseMsg = mapDownloadPausedReason(reason)
                    val bytesTxt = if (total > 0L) "${formatBytes(downloaded)} / ${formatBytes(total)}" else "${formatBytes(downloaded)} downloaded"
                    updateProgressUi(pauseMsg, bytesTxt, if (total > 0L) ((downloaded * 100L) / total).toInt().coerceIn(0, 100) else -1)
                }

                DownloadManager.STATUS_RUNNING -> {
                    if (total > 0L) {
                        val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                        updateProgressUi("Downloading update... $pct%", "${formatBytes(downloaded)} / ${formatBytes(total)}", pct)
                    } else {
                        // COLUMN_TOTAL_SIZE_BYTES == -1 (unknown size): keep indeterminate bar & show real bytes
                        val elapsed = System.currentTimeMillis() - downloadStartedAtMs
                        val msg = if (downloaded == 0L && elapsed > ZERO_BYTE_STALL_TIMEOUT_MS) {
                            "Server is slow to respond. You can wait or tap 'Download in Browser'."
                        } else {
                            "Downloading update..."
                        }
                        val bytesTxt = if (downloaded > 0L) "${formatBytes(downloaded)} downloaded" else "Connecting..."
                        updateProgressUi(msg, bytesTxt, -1)
                    }
                }

                DownloadManager.STATUS_SUCCESSFUL -> {
                    mainHandler.removeCallbacks(progressPollRunnable)
                    verifyDownloadViaManager(downloadId)
                }

                DownloadManager.STATUS_FAILED -> {
                    mainHandler.removeCallbacks(progressPollRunnable)
                    Log.e(TAG, "DownloadManager FAILED id=$downloadId reason=$reason")
                    try { dm.remove(downloadId) } catch (_: Exception) {}
                    prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                    showFailureUi("${mapDownloadErrorReason(reason)} (Code: $reason)", fallbackUrl)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error polling DownloadManager", e)
        } finally {
            try { c?.close() } catch (_: Exception) {}
        }
    }

    private fun verifyDownloadViaManager(downloadId: Long) {
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        val fallbackUrl = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
        var c: Cursor? = null
        try {
            c = dm.query(DownloadManager.Query().setFilterById(downloadId))
            if (c == null || !c.moveToFirst()) {
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                showFailureUi("Download record not found. Please retry.", fallbackUrl)
                return
            }
            val status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
            val reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
            if (status != DownloadManager.STATUS_SUCCESSFUL) {
                Log.e(TAG, "verifyDownloadViaManager non-success status=$status reason=$reason")
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                showFailureUi("${mapDownloadErrorReason(reason)} (Code: $reason)", fallbackUrl)
                return
            }
        } catch (e: Exception) {
            showFailureUi("Could not verify download: ${e.localizedMessage ?: "Error"}", fallbackUrl)
            return
        } finally {
            try { c?.close() } catch (_: Exception) {}
        }

        prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
        val fileName = prefs.getString(KEY_APK_FILENAME, "").orEmpty()
        val targetVersionCode = prefs.getLong(KEY_TARGET_VERSION_CODE, -1L)
        val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        val apkFile = if (dir != null && fileName.isNotBlank()) File(dir, fileName) else null
        if (apkFile == null) { showFailureUi("Downloaded update file missing.", fallbackUrl); return }

        currentStage = STAGE_VERIFYING
        showProgressUi(STAGE_VERIFYING, "Verifying APK", "Validating package integrity, version, and security...", true)
        ioExecutor.execute {
            val err = validateDownloadedApk(apkFile, targetVersionCode)
            mainHandler.post {
                if (err != null) { try { apkFile.delete() } catch (_: Exception) {}; showFailureUi(err, fallbackUrl) }
                else startHybridInstallation(apkFile, targetVersionCode)
            }
        }
    }

    private fun validateDownloadedApk(apkFile: File, expectedMinVersionCode: Long): String? {
        if (!apkFile.exists() || !apkFile.isFile || !apkFile.canRead() || apkFile.length() <= 0L) return "Downloaded APK is missing or empty."
        val expectedDir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return "Private Downloads directory unavailable."
        if (!apkFile.canonicalPath.startsWith(expectedDir.canonicalPath)) return "Security check failed: APK outside app-private directory."
        try { ZipFile(apkFile).use { if (it.getEntry("AndroidManifest.xml") == null) return "Invalid APK archive." } } catch (_: Exception) { return "Downloaded APK is corrupted." }
        val info: PackageInfo = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) appContext.packageManager.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.PackageInfoFlags.of(0L))
            else @Suppress("DEPRECATION") appContext.packageManager.getPackageArchiveInfo(apkFile.absolutePath, 0)
        } catch (_: Exception) { null } ?: return "Could not parse APK package metadata."
        if (info.packageName != appContext.packageName) return "Package mismatch: ${info.packageName} != ${appContext.packageName}."
        val apkVer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        if (apkVer <= getInstalledVersionCode()) return "APK version ($apkVer) is not newer than installed (${getInstalledVersionCode()})."
        if (expectedMinVersionCode > 0L && apkVer < expectedMinVersionCode) return "APK version ($apkVer) < expected ($expectedMinVersionCode)."
        return null
    }

    private fun getValidatedExistingApkFile(targetVersionCode: Long): File? {
        val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return null
        val f = File(dir, "${appContext.packageName}-update-$targetVersionCode.apk")
        return if (f.exists() && f.length() > 0L && validateDownloadedApk(f, targetVersionCode) == null) f else null
    }

    private fun canAttemptSilentSelfUpdate(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false
        if (!appContext.packageManager.canRequestPackageInstalls()) return false
        val minTarget = when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> 31
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> 30
            else -> 29
        }
        if (appContext.applicationInfo.targetSdkVersion < minTarget) return false
        return try {
            val src = appContext.packageManager.getInstallSourceInfo(appContext.packageName)
            val inst = src.installingPackageName
            val owner = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) src.updateOwnerPackageName else null
            inst == null || inst == appContext.packageName || owner == appContext.packageName
        } catch (_: Exception) { true }
    }

    private fun startHybridInstallation(apkFile: File, targetVersionCode: Long) {
        if (!isInstallingNow.compareAndSet(false, true)) return
        if (prefs.getBoolean(KEY_PERMANENT_INCOMPAT, false)) { isInstallingNow.set(false); showFailureUi("Rejected due to permanent package/signature conflict."); return }
        currentStage = STAGE_PREPARING
        showProgressUi(STAGE_PREPARING, "Preparing Installation", "Preparing secure installation session...", true)
        ioExecutor.execute {
            var session: PackageInstaller.Session? = null
            try {
                val installer = appContext.packageManager.packageInstaller
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                    setAppPackageName(appContext.packageName)
                    setSize(apkFile.length())
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && canAttemptSilentSelfUpdate()) {
                        setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                    }
                }
                val sid = installer.createSession(params)
                prefs.edit().putInt(KEY_SESSION_ID, sid).putString(KEY_INSTALL_STATUS, STAGE_INSTALLING).apply()
                mainHandler.post { currentStage = STAGE_INSTALLING; showProgressUi(STAGE_INSTALLING, "Installing Update", "Installing EGD Drafting Studio update...", true) }
                val activeSession = installer.openSession(sid)
                session = activeSession
                FileInputStream(apkFile).use { inp ->
                    activeSession.openWrite("egd_update_apk", 0L, apkFile.length()).use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) { val r = inp.read(buf); if (r <= 0) break; out.write(buf, 0, r) }
                        out.flush(); activeSession.fsync(out)
                    }
                }
                val cbIntent = Intent(appContext, InstallStatusReceiver::class.java).apply {
                    action = InstallStatusReceiver.ACTION_INSTALL_STATUS
                    putExtra(InstallStatusReceiver.EXTRA_EXPECTED_SESSION_ID, sid)
                    putExtra(InstallStatusReceiver.EXTRA_TARGET_VERSION_CODE, targetVersionCode)
                }
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_UPDATE_CURRENT
                val pi = PendingIntent.getBroadcast(appContext, sid and 0x7FFFFFFF, cbIntent, flags)
                activeSession.commit(pi.intentSender)
                activeSession.close(); session = null
            } catch (_: Exception) {
                try { session?.abandon() } catch (_: Exception) {}
                try { session?.close() } catch (_: Exception) {}
                prefs.edit().putInt(KEY_SESSION_ID, -1).apply()
                isInstallingNow.set(false)
                mainHandler.post { launchFallbackSystemInstaller(apkFile) }
            }
        }
    }

    private fun launchFallbackSystemInstaller(apkFile: File) {
        if (!apkFile.exists() || apkFile.length() <= 0L) { showFailureUi("Update file missing for fallback install."); return }
        try {
            val uri = FileProvider.getUriForFile(appContext, "${appContext.packageName}.provider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            currentStage = STAGE_PENDING_CONFIRMATION
            showProgressUi(STAGE_PENDING_CONFIRMATION, "Installation Requires Confirmation", "Please confirm the official Android installation prompt.", false, "Open Installer", { launchFallbackSystemInstaller(apkFile) })
            installConfirmationLauncher.launch(intent)
        } catch (e: ActivityNotFoundException) { showFailureUi("No Android package installer available.") }
        catch (e: SecurityException) { showFailureUi("Security error accessing APK: ${e.localizedMessage ?: "Denied"}") }
        catch (e: Exception) { showFailureUi("Unable to launch installer: ${e.localizedMessage ?: "Error"}") }
    }

    override fun onInstallSuccess(sessionId: Int, targetVersionCode: Long) {
        isInstallingNow.set(false); currentStage = STAGE_COMPLETED
        mainHandler.post { showProgressUi(STAGE_COMPLETED, "Installation Completed", "EGD Drafting Studio updated successfully.", false, "Continue", { dismissDialogsSafely() }) }
    }

    override fun onInstallPendingUserAction(sessionId: Int, confirmIntent: Intent) {
        currentStage = STAGE_PENDING_CONFIRMATION
        mainHandler.post {
            val act = getLiveActivity()
            if (act != null && act.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
                showProgressUi(STAGE_PENDING_CONFIRMATION, "Installation Requires Confirmation", "Android requires your confirmation to install this update.", false, "Confirm Install", {
                    try { installConfirmationLauncher.launch(confirmIntent) } catch (e: Exception) { isInstallingNow.set(false); showFailureUi("Could not open confirmation: ${e.localizedMessage}") }
                })
                try { installConfirmationLauncher.launch(confirmIntent) } catch (e: Exception) { isInstallingNow.set(false); showFailureUi("Could not open confirmation: ${e.localizedMessage}") }
            }
        }
    }

    fun onInstallConfirmationReturned() { isInstallingNow.set(false); checkInstallationStatus() }

    override fun onInstallFailure(sessionId: Int, statusCode: Int, statusMessage: String, isPermanentIncompat: Boolean) {
        isInstallingNow.set(false); currentStage = STAGE_FAILED
        mainHandler.post { showFailureUi(statusMessage, allowRetry = !isPermanentIncompat) }
    }

    fun recoverPendingDownload() {
        val activeId = prefs.getLong(KEY_DOWNLOAD_ID, -1L); if (activeId <= 0L) return
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        val url = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
        when (queryDownloadStatus(dm, activeId)) {
            DownloadManager.STATUS_RUNNING, DownloadManager.STATUS_PENDING, DownloadManager.STATUS_PAUSED -> {
                downloadStartedAtMs = System.currentTimeMillis()
                currentStage = STAGE_DOWNLOADING
                showProgressUi(STAGE_DOWNLOADING, "Downloading Update", "Resuming download...", true, "Download in Browser", { openUrlInBrowser(url) })
                mainHandler.removeCallbacks(progressPollRunnable); mainHandler.post(progressPollRunnable)
            }
            DownloadManager.STATUS_SUCCESSFUL -> verifyDownloadViaManager(activeId)
            else -> prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
        }
    }

    fun recoverPendingInstallation() {
        val sid = prefs.getInt(KEY_SESSION_ID, -1); if (sid <= 0) return
        InstallStatusReceiver.consumePendingConfirmationIntent(sid)?.let { onInstallPendingUserAction(sid, it); return }
        val active = try { appContext.packageManager.packageInstaller.getSessionInfo(sid) } catch (_: Exception) { null }
        if (active == null) { prefs.edit().putInt(KEY_SESSION_ID, -1).apply(); isInstallingNow.set(false) }
    }

    fun checkInstallationStatus() {
        val targetCode = prefs.getLong(KEY_TARGET_VERSION_CODE, -1L)
        if (targetCode > 0L && getInstalledVersionCode() >= targetCode) {
            markInstallSucceeded(appContext, targetCode); currentStage = STAGE_IDLE; dismissDialogsSafely()
        }
    }

    fun cleanupOldApkFiles(keepFilename: String = "") {
        try {
            appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)?.listFiles()?.forEach { f ->
                if (f.isFile && f.name.endsWith(".apk", true) && f.name != keepFilename) try { f.delete() } catch (_: Exception) {}
            }
        } catch (_: Exception) {}
    }

    private fun openUrlInBrowser(url: String) {
        val act = getLiveActivity() ?: return
        if (!isValidHttpsUrl(url)) return
        try {
            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) })
        } catch (_: Exception) {}
    }

    private fun showProgressUi(
        stage: String,
        title: String,
        message: String,
        indeterminate: Boolean,
        actionLabel: String? = null,
        onAction: (() -> Unit)? = null,
        secondaryLabel: String? = null,
        onSecondary: (() -> Unit)? = null
    ) {
        currentStage = stage
        val act = getLiveActivity() ?: return
        if (progressDialog == null || progressDialog?.isShowing != true) {
            val box = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(56, 44, 56, 40); setBackgroundColor(Color.WHITE) }
            val tvT = TextView(act).apply { textSize = 18f; setTypeface(null, Typeface.BOLD); setTextColor(Color.parseColor("#0B3EA8")) }
            val tvM = TextView(act).apply { textSize = 14f; setTextColor(Color.parseColor("#1E293B")); setPadding(0, 18, 0, 16) }
            val bar = ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; isIndeterminate = true }
            val tvB = TextView(act).apply { textSize = 12f; setTextColor(Color.parseColor("#64748B")); gravity = Gravity.END; setPadding(0, 8, 0, 14) }
            val btn1 = Button(act).apply { setBackgroundColor(Color.parseColor("#0B3EA8")); setTextColor(Color.WHITE); visibility = View.GONE }
            val btn2 = Button(act).apply { setBackgroundColor(Color.parseColor("#E2E8F0")); setTextColor(Color.parseColor("#0F172A")); visibility = View.GONE }
            box.addView(tvT); box.addView(tvM); box.addView(bar); box.addView(tvB); box.addView(btn1); box.addView(btn2)
            tvStageTitle = tvT; tvStageMessage = tvM; progressBar = bar; tvBytesInfo = tvB; btnActionPrimary = btn1; btnActionSecondary = btn2
            val dlg = AlertDialog.Builder(act).setView(box).setCancelable(false).create()
            dlg.setCanceledOnTouchOutside(false)
            progressDialog = dlg
            try { dlg.show() } catch (_: Exception) {}
        }
        tvStageTitle?.text = title; tvStageMessage?.text = message
        progressBar?.visibility = if (stage in setOf(STAGE_DOWNLOADING, STAGE_VERIFYING, STAGE_PREPARING, STAGE_INSTALLING)) View.VISIBLE else View.GONE
        progressBar?.isIndeterminate = indeterminate
        if (stage != STAGE_DOWNLOADING) tvBytesInfo?.text = ""
        if (actionLabel != null && onAction != null) { btnActionPrimary?.text = actionLabel; btnActionPrimary?.visibility = View.VISIBLE; btnActionPrimary?.setOnClickListener { onAction() } }
        else btnActionPrimary?.visibility = View.GONE
        if (secondaryLabel != null && onSecondary != null) { btnActionSecondary?.text = secondaryLabel; btnActionSecondary?.visibility = View.VISIBLE; btnActionSecondary?.setOnClickListener { onSecondary() } }
        else btnActionSecondary?.visibility = View.GONE
    }

    private fun updateProgressUi(msg: String, bytesText: String, pct: Int) {
        mainHandler.post {
            tvStageMessage?.text = msg; tvBytesInfo?.text = bytesText
            progressBar?.let { if (pct >= 0) { it.isIndeterminate = false; it.progress = pct } else it.isIndeterminate = true }
        }
    }

    private fun showFailureUi(err: String, fallbackUrl: String = "", allowRetry: Boolean = true) {
        currentStage = STAGE_FAILED
        prefs.edit().putString(KEY_LAST_ERROR, err).apply()
        val url = fallbackUrl.ifBlank { prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty() }
        showProgressUi(
            STAGE_FAILED,
            "Update Failed",
            err,
            indeterminate = false,
            actionLabel = if (allowRetry) "Retry Download" else "Check Again",
            onAction = {
                val code = prefs.getLong(KEY_TARGET_VERSION_CODE, remoteVersionCode)
                if (allowRetry && code > getInstalledVersionCode() && isValidHttpsUrl(url)) startUpdateWorkflow(code, url)
                else checkForUpdates(true)
            },
            secondaryLabel = if (isValidHttpsUrl(url)) "Download in Browser" else null,
            onSecondary = if (isValidHttpsUrl(url)) ({ openUrlInBrowser(url) }) else null
        )
    }

    private fun dismissDialogsSafely() {
        try { mandatoryDialog?.dismiss() } catch (_: Exception) {}
        try { permissionDialog?.dismiss() } catch (_: Exception) {}
        try { progressDialog?.dismiss() } catch (_: Exception) {}
        mandatoryDialog = null; permissionDialog = null; progressDialog = null
    }

    private fun getLiveActivity(): FragmentActivity? = activityRef.get()?.takeIf { !it.isFinishing && !it.isDestroyed }

    fun getInstalledVersionCode(): Long = try {
        val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) appContext.packageManager.getPackageInfo(appContext.packageName, PackageManager.PackageInfoFlags.of(0L))
        else @Suppress("DEPRECATION") appContext.packageManager.getPackageInfo(appContext.packageName, 0)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
    } catch (_: Exception) { BuildConfig.VERSION_CODE.toLong() }

    private fun isValidHttpsUrl(raw: String): Boolean {
        val s = raw.trim()
        if (s.isBlank() || !s.startsWith("https://", true) || s.any { it.isWhitespace() }) return false
        return try { URL(s).host.isNotBlank() } catch (_: Exception) { false }
    }

    private fun isNetworkConnected(): Boolean {
        return try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
            val net = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(net) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Exception) { true }
    }

    private fun queryDownloadStatus(dm: DownloadManager, id: Long): Int {
        var c: Cursor? = null
        return try { c = dm.query(DownloadManager.Query().setFilterById(id)); if (c != null && c.moveToFirst()) c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) else -1 }
        catch (_: Exception) { -1 } finally { try { c?.close() } catch (_: Exception) {} }
    }

    private fun hasSufficientStorage(dir: File): Boolean = try { StatFs(dir.absolutePath).availableBytes >= MIN_REQUIRED_STORAGE_BYTES } catch (_: Exception) { true }

    private fun formatBytes(b: Long): String = when {
        b < 1024L -> "$b B"
        b < 1024L * 1024L -> String.format(Locale.US, "%.1f KB", b / 1024.0)
        else -> String.format(Locale.US, "%.2f MB", b / (1024.0 * 1024.0))
    }

    private fun mapDownloadPausedReason(r: Int): String = when (r) {
        DownloadManager.PAUSED_WAITING_FOR_NETWORK -> "Paused: Waiting for internet connection..."
        DownloadManager.PAUSED_WAITING_TO_RETRY -> "Paused: Temporary network error, retrying..."
        DownloadManager.PAUSED_QUEUED_FOR_WIFI -> "Paused: Waiting for Wi-Fi connection..."
        else -> "Download paused (Code: $r)..."
    }

    private fun mapDownloadErrorReason(r: Int): String = when (r) {
        DownloadManager.ERROR_FILE_ALREADY_EXISTS -> "Update file already exists. Retrying fresh download."
        DownloadManager.ERROR_INSUFFICIENT_SPACE -> "Not enough free storage space to download the update."
        DownloadManager.ERROR_HTTP_DATA_ERROR, DownloadManager.ERROR_UNHANDLED_HTTP_CODE -> "Server error while downloading APK. Please retry or open in browser."
        DownloadManager.ERROR_TOO_MANY_REDIRECTS -> "Download link redirected too many times. Tap Download in Browser."
        DownloadManager.ERROR_CANNOT_RESUME -> "Download could not resume. Tap Retry."
        DownloadManager.ERROR_DEVICE_NOT_FOUND -> "Storage is unavailable."
        else -> if (r in 400..599) "Server returned HTTP $r for APK URL." else "Download failed due to a network error."
    }
}
