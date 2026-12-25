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
import java.io.FileOutputStream
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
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
        private const val DM_ZERO_BYTE_FAILOVER_MS = 12_000L
        private const val MAX_HTTPS_REDIRECTS = 8
        private const val USER_AGENT = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) EGD-Drafting-Studio/1.0"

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
    private val isDirectStreaming = AtomicBoolean(false)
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
            if (activeId <= 0L || currentStage != STAGE_DOWNLOADING || isDirectStreaming.get()) return
            pollDownloadProgress(activeId)
            if (currentStage == STAGE_DOWNLOADING && !isDirectStreaming.get() && prefs.getLong(KEY_DOWNLOAD_ID, -1L) == activeId) {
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
        if (isInstallingNow.get() || isDirectStreaming.get()) return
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
        if (latestCode <= 0L || latestCode <= installedCode || !isValidDirectApkHttpsUrl(apkUrl)) return
        remoteVersionCode = latestCode
        remoteApkUrl = apkUrl
        prefs.edit().putLong(KEY_TARGET_VERSION_CODE, latestCode).putString(KEY_TARGET_APK_URL, apkUrl).putBoolean(KEY_UPDATE_PENDING, true).apply()
        currentStage = STAGE_UPDATE_AVAILABLE
        mainHandler.post { showMandatoryUpdateDialog(latestCode, apkUrl) }
    }

    fun triggerUpdateNow() {
        val targetCode = if (remoteVersionCode > getInstalledVersionCode()) remoteVersionCode else prefs.getLong(KEY_TARGET_VERSION_CODE, -1L)
        val url = remoteApkUrl.ifBlank { prefs.getString(KEY_TARGET_APK_URL, "").orEmpty() }
        if (targetCode > getInstalledVersionCode() && isValidDirectApkHttpsUrl(url)) startUpdateWorkflow(targetCode, url)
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
        if (!isValidDirectApkHttpsUrl(apkUrl)) { showFailureUi("Invalid APK URL in Firebase Remote Config.", apkUrl); return }
        if (!isNetworkConnected()) { showFailureUi("No internet connection detected. Connect to Wi-Fi or mobile data and retry.", apkUrl); return }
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
        try { unknownSourcesLauncher.launch(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${appContext.packageName}"))) }
        catch (e: Exception) { showFailureUi("Could not open Settings: ${e.localizedMessage ?: "Unavailable"}") }
    }

    fun onUnknownSourcesSettingsReturned() {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || appContext.packageManager.canRequestPackageInstalls()
        if (granted) {
            prefs.edit().putBoolean(KEY_PERMISSION_PENDING, false).apply()
            val targetCode = prefs.getLong(KEY_TARGET_VERSION_CODE, remoteVersionCode)
            val apkUrl = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
            if (targetCode > getInstalledVersionCode() && isValidDirectApkHttpsUrl(apkUrl)) {
                getValidatedExistingApkFile(targetCode)?.let { startHybridInstallation(it, targetCode) } ?: beginOrReuseApkDownload(targetCode, apkUrl)
            }
        } else {
            currentStage = STAGE_PERMISSION_REQUIRED
            showProgressUi(STAGE_PERMISSION_REQUIRED, "Allow App Updates", "Permission was not granted. Enable \"Allow from this source\" to install the update.", false, "Open Settings", { launchUnknownSourcesSettings() })
        }
    }

    private fun beginOrReuseApkDownload(targetVersionCode: Long, apkUrl: String) {
        if (isDirectStreaming.get()) return
        if (!isValidDirectApkHttpsUrl(apkUrl)) { showFailureUi("Malformed or non-APK download URL.", apkUrl); return }
        getValidatedExistingApkFile(targetVersionCode)?.let { startHybridInstallation(it, targetVersionCode); return }

        val downloadsDir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: run { showFailureUi("Private Downloads directory unavailable.", apkUrl); return }
        if (!downloadsDir.exists()) downloadsDir.mkdirs()
        if (!hasSufficientStorage(downloadsDir)) { showFailureUi("Insufficient storage space (need at least 25 MB free).", apkUrl); return }

        val fileName = "${appContext.packageName}-update-$targetVersionCode.apk"
        val destFile = File(downloadsDir, fileName)
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
        if (dm == null) { startDirectHttpsDownload(apkUrl, destFile, targetVersionCode); return }

        val activeId = prefs.getLong(KEY_DOWNLOAD_ID, -1L)
        if (activeId > 0L) {
            val st = queryDownloadStatus(dm, activeId)
            if (st == DownloadManager.STATUS_SUCCESSFUL) { verifyDownloadViaManager(activeId); return }
            else if (st == DownloadManager.STATUS_RUNNING) {
                downloadStartedAtMs = System.currentTimeMillis()
                currentStage = STAGE_DOWNLOADING
                showProgressUi(STAGE_DOWNLOADING, "Downloading ${extractAssetName(apkUrl)}", "Downloading update...", true)
                mainHandler.removeCallbacks(progressPollRunnable); mainHandler.post(progressPollRunnable)
                return
            } else {
                try { dm.remove(activeId) } catch (_: Exception) {}
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
            }
        }

        cleanupOldApkFiles("")
        if (destFile.exists()) try { destFile.delete() } catch (_: Exception) {}

        try {
            val req = DownloadManager.Request(Uri.parse(apkUrl))
                .setTitle("EGD Drafting Studio Update")
                .setDescription("Downloading ${extractAssetName(apkUrl)}")
                .setMimeType("application/vnd.android.package-archive")
                .addRequestHeader("User-Agent", USER_AGENT)
                .addRequestHeader("Accept", "application/vnd.android.package-archive, application/octet-stream, */*")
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
            showProgressUi(STAGE_DOWNLOADING, "Downloading ${extractAssetName(apkUrl)}", "Connecting to GitHub Release...", true)
            mainHandler.removeCallbacks(progressPollRunnable)
            mainHandler.postDelayed(progressPollRunnable, 500L)
        } catch (e: Exception) {
            Log.w(TAG, "DownloadManager enqueue failed -> direct HTTPS stream", e)
            startDirectHttpsDownload(apkUrl, destFile, targetVersionCode)
        }
    }

    private fun pollDownloadProgress(downloadId: Long) {
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        val apkUrl = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
        val targetCode = prefs.getLong(KEY_TARGET_VERSION_CODE, remoteVersionCode)
        val fileName = prefs.getString(KEY_APK_FILENAME, "${appContext.packageName}-update-$targetCode.apk").orEmpty()
        var c: Cursor? = null
        try {
            c = dm.query(DownloadManager.Query().setFilterById(downloadId))
            if (c == null || !c.moveToFirst()) {
                mainHandler.removeCallbacks(progressPollRunnable)
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                if (dir != null && isValidDirectApkHttpsUrl(apkUrl)) startDirectHttpsDownload(apkUrl, File(dir, fileName), targetCode)
                else showFailureUi("Download record removed. Tap Retry.", apkUrl)
                return
            }

            val status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
            val reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
            val downloaded = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)).coerceAtLeast(0L)
            val total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
            val elapsed = System.currentTimeMillis() - downloadStartedAtMs

            if (downloaded == 0L && elapsed >= DM_ZERO_BYTE_FAILOVER_MS &&
                (status == DownloadManager.STATUS_PENDING || status == DownloadManager.STATUS_PAUSED || status == DownloadManager.STATUS_RUNNING)
            ) {
                mainHandler.removeCallbacks(progressPollRunnable)
                try { dm.remove(downloadId) } catch (_: Exception) {}
                prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                if (dir != null && isValidDirectApkHttpsUrl(apkUrl)) { startDirectHttpsDownload(apkUrl, File(dir, fileName), targetCode); return }
            }

            when (status) {
                DownloadManager.STATUS_PENDING -> updateProgressUi("Download queued...", if (downloaded > 0L) "${formatBytes(downloaded)} downloaded" else "Waiting for network...", -1)
                DownloadManager.STATUS_PAUSED -> updateProgressUi(mapDownloadPausedReason(reason), if (total > 0L) "${formatBytes(downloaded)} / ${formatBytes(total)}" else "${formatBytes(downloaded)} downloaded", if (total > 0L) ((downloaded * 100L) / total).toInt().coerceIn(0, 100) else -1)
                DownloadManager.STATUS_RUNNING -> if (total > 0L) {
                    val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                    updateProgressUi("Downloading... $pct%", "${formatBytes(downloaded)} / ${formatBytes(total)}", pct)
                } else updateProgressUi("Downloading...", if (downloaded > 0L) "${formatBytes(downloaded)} downloaded" else "Connecting...", -1)
                DownloadManager.STATUS_SUCCESSFUL -> { mainHandler.removeCallbacks(progressPollRunnable); verifyDownloadViaManager(downloadId) }
                DownloadManager.STATUS_FAILED -> {
                    mainHandler.removeCallbacks(progressPollRunnable)
                    try { dm.remove(downloadId) } catch (_: Exception) {}
                    prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
                    val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                    if (dir != null && isValidDirectApkHttpsUrl(apkUrl) && reason !in 400..499) startDirectHttpsDownload(apkUrl, File(dir, fileName), targetCode)
                    else showFailureUi("${mapDownloadErrorReason(reason)} (Code: $reason)", apkUrl)
                }
            }
        } catch (e: Exception) { Log.e(TAG, "Poll error", e) } finally { try { c?.close() } catch (_: Exception) {} }
    }

    private fun startDirectHttpsDownload(apkUrl: String, destFile: File, targetVersionCode: Long) {
        if (!isDirectStreaming.compareAndSet(false, true)) return
        val assetName = extractAssetName(apkUrl)
        mainHandler.post {
            currentStage = STAGE_DOWNLOADING
            showProgressUi(STAGE_DOWNLOADING, "Downloading $assetName", "Direct HTTPS download starting...", true)
        }
        ioExecutor.execute {
            var conn: HttpURLConnection? = null
            try {
                destFile.parentFile?.mkdirs()
                if (destFile.exists()) destFile.delete()
                var currentUrl = apkUrl
                var redirects = 0
                while (true) {
                    if (!currentUrl.startsWith("https://", true)) throw SecurityException("Blocked non-HTTPS redirect.")
                    conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false; connectTimeout = 20_000; readTimeout = 30_000; requestMethod = "GET"
                        setRequestProperty("User-Agent", USER_AGENT)
                        setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*")
                    }
                    val code = conn.responseCode
                    if (code in setOf(301, 302, 303, 307, 308)) {
                        val loc = conn.getHeaderField("Location").orEmpty().trim(); conn.disconnect()
                        if (loc.isBlank() || redirects >= MAX_HTTPS_REDIRECTS) throw IllegalStateException("GitHub redirect failed (HTTP $code).")
                        currentUrl = URL(URL(currentUrl), loc).toString(); redirects++; continue
                    }
                    if (code != HttpURLConnection.HTTP_OK) {
                        conn.disconnect()
                        throw IllegalStateException(when (code) { 404 -> "APK not found on GitHub (HTTP 404)."; 429 -> "GitHub rate limit (HTTP 429)."; else -> "Server returned HTTP $code." })
                    }
                    break
                }
                if (conn?.contentType.orEmpty().lowercase(Locale.US).contains("text/html")) throw IllegalStateException("URL returned HTML instead of APK.")
                val totalBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) conn!!.contentLengthLong else conn!!.contentLength.toLong()
                var dl = 0L; var lastUi = 0L
                conn.inputStream.use { inp ->
                    FileOutputStream(destFile).use { out ->
                        val buf = ByteArray(32 * 1024)
                        while (true) {
                            val n = inp.read(buf); if (n <= 0) break
                            out.write(buf, 0, n); dl += n
                            val now = System.currentTimeMillis()
                            if (now - lastUi >= 250L || (totalBytes > 0L && dl >= totalBytes)) {
                                lastUi = now
                                if (totalBytes > 0L) {
                                    val pct = ((dl * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                    updateProgressUi("Downloading... $pct%", "${formatBytes(dl)} / ${formatBytes(totalBytes)}", pct)
                                } else updateProgressUi("Downloading...", "${formatBytes(dl)} downloaded", -1)
                            }
                        }
                        out.flush()
                    }
                }
                conn.disconnect(); isDirectStreaming.set(false)
                prefs.edit().putString(KEY_APK_FILENAME, destFile.name).apply()
                mainHandler.post { currentStage = STAGE_VERIFYING; showProgressUi(STAGE_VERIFYING, "Verifying APK", "Validating package, version & certificate...", true) }
                val err = validateDownloadedApk(destFile, targetVersionCode)
                mainHandler.post { if (err != null) { try { destFile.delete() } catch (_: Exception) {}; showFailureUi(err, apkUrl) } else startHybridInstallation(destFile, targetVersionCode) }
            } catch (e: Exception) {
                try { conn?.disconnect() } catch (_: Exception) {}
                try { if (destFile.exists()) destFile.delete() } catch (_: Exception) {}
                isDirectStreaming.set(false)
                mainHandler.post { showFailureUi(e.localizedMessage ?: "Download failed. Retry.", apkUrl) }
            }
        }
    }

    private fun verifyDownloadViaManager(downloadId: Long) {
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        val fallbackUrl = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
        var localUriStr = ""; var c: Cursor? = null
        try {
            c = dm.query(DownloadManager.Query().setFilterById(downloadId))
            if (c == null || !c.moveToFirst()) { prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply(); showFailureUi("Download record not found.", fallbackUrl); return }
            val st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
            val r = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
            localUriStr = c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_LOCAL_URI)).orEmpty()
            if (st != DownloadManager.STATUS_SUCCESSFUL) { prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply(); showFailureUi("${mapDownloadErrorReason(r)} (Code: $r)", fallbackUrl); return }
        } catch (e: Exception) { showFailureUi("Could not verify download: ${e.localizedMessage}", fallbackUrl); return } finally { try { c?.close() } catch (_: Exception) {} }

        prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
        val fileName = prefs.getString(KEY_APK_FILENAME, "").orEmpty()
        val targetVersionCode = prefs.getLong(KEY_TARGET_VERSION_CODE, -1L)
        val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        val apkFile = when {
            localUriStr.startsWith("file://") -> File(Uri.parse(localUriStr).path ?: "")
            dir != null && fileName.isNotBlank() -> File(dir, fileName)
            else -> null
        }
        if (apkFile == null || !apkFile.exists()) { showFailureUi("Downloaded file missing.", fallbackUrl); return }
        currentStage = STAGE_VERIFYING
        showProgressUi(STAGE_VERIFYING, "Verifying APK", "Validating package, version & certificate...", true)
        ioExecutor.execute {
            val err = validateDownloadedApk(apkFile, targetVersionCode)
            mainHandler.post { if (err != null) { try { apkFile.delete() } catch (_: Exception) {}; showFailureUi(err, fallbackUrl) } else startHybridInstallation(apkFile, targetVersionCode) }
        }
    }

    private fun validateDownloadedApk(apkFile: File, expectedMinVersionCode: Long): String? {
        if (!apkFile.exists() || !apkFile.isFile || !apkFile.canRead() || apkFile.length() <= 0L) return "Downloaded APK is missing or empty."
        val expectedDir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return "Private Downloads directory unavailable."
        if (!apkFile.canonicalPath.startsWith(expectedDir.canonicalPath)) return "APK outside trusted app-private directory."
        try { ZipFile(apkFile).use { if (it.getEntry("AndroidManifest.xml") == null) return "Invalid APK archive." } } catch (_: Exception) { return "Downloaded file is corrupted." }
        val info: PackageInfo = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) appContext.packageManager.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong()))
            else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) @Suppress("DEPRECATION") appContext.packageManager.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES)
            else @Suppress("DEPRECATION") appContext.packageManager.getPackageArchiveInfo(apkFile.absolutePath, 0)
        } catch (_: Exception) { null } ?: return "Could not parse APK package metadata."
        if (info.packageName != appContext.packageName) return "Package mismatch: ${info.packageName} != ${appContext.packageName}."
        val apkVer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        if (apkVer <= getInstalledVersionCode()) return "APK version ($apkVer) is not newer than installed (${getInstalledVersionCode()})."
        if (expectedMinVersionCode > 0L && apkVer < expectedMinVersionCode) return "APK version ($apkVer) < expected ($expectedMinVersionCode)."
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val instCerts = getInstalledSigningSha256Set(); val apkCerts = extractSigningSha256Set(info)
            if (instCerts.isNotEmpty() && apkCerts.isNotEmpty() && instCerts.intersect(apkCerts).isEmpty()) return "Signing certificate mismatch."
        }
        return null
    }

    private fun getInstalledSigningSha256Set(): Set<String> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return emptySet()
        return try {
            val pi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) appContext.packageManager.getPackageInfo(appContext.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong()))
            else @Suppress("DEPRECATION") appContext.packageManager.getPackageInfo(appContext.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            extractSigningSha256Set(pi)
        } catch (_: Exception) { emptySet() }
    }

    private fun extractSigningSha256Set(info: PackageInfo): Set<String> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return emptySet()
        val si = info.signingInfo ?: return emptySet()
        val sigs = if (si.hasMultipleSigners()) si.apkContentsSigners else si.signingCertificateHistory ?: return emptySet()
        val md = MessageDigest.getInstance("SHA-256")
        return sigs.map { sig -> md.digest(sig.toByteArray()).joinToString("") { "%02x".format(it) } }.toSet()
    }

    private fun getValidatedExistingApkFile(targetVersionCode: Long): File? {
        val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return null
        val f = File(dir, "${appContext.packageName}-update-$targetVersionCode.apk")
        return if (f.exists() && f.length() > 0L && validateDownloadedApk(f, targetVersionCode) == null) f else null
    }

    private fun canAttemptSilentSelfUpdate(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !appContext.packageManager.canRequestPackageInstalls()) return false
        val minTarget = when { Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> 31; Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> 30; else -> 29 }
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
                try { installer.mySessions.forEach { old -> try { installer.abandonSession(old.sessionId) } catch (_: Exception) {} } } catch (_: Exception) {}
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                    setAppPackageName(appContext.packageName); setSize(apkFile.length())
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && canAttemptSilentSelfUpdate()) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                val sid = installer.createSession(params)
                prefs.edit().putInt(KEY_SESSION_ID, sid).putString(KEY_INSTALL_STATUS, STAGE_INSTALLING).apply()
                mainHandler.post { currentStage = STAGE_INSTALLING; showProgressUi(STAGE_INSTALLING, "Installing Update", "Installing EGD Drafting Studio update...", true) }
                val activeSession = installer.openSession(sid); session = activeSession
                FileInputStream(apkFile).use { inp ->
                    activeSession.openWrite("egd_update_${sid}.apk", 0L, apkFile.length()).use { out ->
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
                activeSession.commit(PendingIntent.getBroadcast(appContext, sid and 0x7FFFFFFF, cbIntent, flags).intentSender)
                activeSession.close(); session = null
            } catch (_: Exception) {
                try { session?.abandon() } catch (_: Exception) {}
                try { session?.close() } catch (_: Exception) {}
                prefs.edit().putInt(KEY_SESSION_ID, -1).apply(); isInstallingNow.set(false)
                mainHandler.post { launchFallbackSystemInstaller(apkFile) }
            }
        }
    }

    private fun launchFallbackSystemInstaller(apkFile: File) {
        if (!apkFile.exists() || apkFile.length() <= 0L) { showFailureUi("Update file missing."); return }
        try {
            val uri = FileProvider.getUriForFile(appContext, "${appContext.packageName}.provider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply { setDataAndType(uri, "application/vnd.android.package-archive"); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK) }
            currentStage = STAGE_PENDING_CONFIRMATION
            showProgressUi(STAGE_PENDING_CONFIRMATION, "Installation Requires Confirmation", "Please confirm the official Android installation prompt.", false, "Open Installer", { launchFallbackSystemInstaller(apkFile) })
            installConfirmationLauncher.launch(intent)
        } catch (e: Exception) { showFailureUi("Unable to launch installer: ${e.localizedMessage ?: "Error"}") }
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
        isInstallingNow.set(false)
        if (!isPermanentIncompat && statusMessage.contains("Session files in use", ignoreCase = true)) {
            val fn = prefs.getString(KEY_APK_FILENAME, "").orEmpty()
            val dir = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            val apk = if (dir != null && fn.isNotBlank()) File(dir, fn) else null
            if (apk != null && apk.exists() && apk.length() > 0L) {
                mainHandler.post { launchFallbackSystemInstaller(apk) }
                return
            }
        }
        currentStage = STAGE_FAILED
        mainHandler.post { showFailureUi(statusMessage, allowRetry = !isPermanentIncompat) }
    }

    fun recoverPendingDownload() {
        if (isDirectStreaming.get()) return
        val activeId = prefs.getLong(KEY_DOWNLOAD_ID, -1L); if (activeId <= 0L) return
        val dm = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return
        val url = prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty()
        when (queryDownloadStatus(dm, activeId)) {
            DownloadManager.STATUS_RUNNING, DownloadManager.STATUS_PENDING, DownloadManager.STATUS_PAUSED -> {
                downloadStartedAtMs = System.currentTimeMillis(); currentStage = STAGE_DOWNLOADING
                showProgressUi(STAGE_DOWNLOADING, "Downloading ${extractAssetName(url)}", "Resuming download...", true)
                mainHandler.removeCallbacks(progressPollRunnable); mainHandler.post(progressPollRunnable)
            }
            DownloadManager.STATUS_SUCCESSFUL -> verifyDownloadViaManager(activeId)
            else -> prefs.edit().putLong(KEY_DOWNLOAD_ID, -1L).apply()
        }
    }

    fun recoverPendingInstallation() {
        val sid = prefs.getInt(KEY_SESSION_ID, -1); if (sid <= 0) return
        InstallStatusReceiver.consumePendingConfirmationIntent(sid)?.let { onInstallPendingUserAction(sid, it); return }
        if (try { appContext.packageManager.packageInstaller.getSessionInfo(sid) } catch (_: Exception) { null } == null) { prefs.edit().putInt(KEY_SESSION_ID, -1).apply(); isInstallingNow.set(false) }
    }

    fun checkInstallationStatus() {
        val targetCode = prefs.getLong(KEY_TARGET_VERSION_CODE, -1L)
        if (targetCode > 0L && getInstalledVersionCode() >= targetCode) { markInstallSucceeded(appContext, targetCode); currentStage = STAGE_IDLE; dismissDialogsSafely() }
    }

    fun cleanupOldApkFiles(keepFilename: String = "") {
        try { appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)?.listFiles()?.forEach { f -> if (f.isFile && f.name.endsWith(".apk", true) && f.name != keepFilename) try { f.delete() } catch (_: Exception) {} } } catch (_: Exception) {}
    }

    private fun openUrlInBrowser(url: String) {
        val act = getLiveActivity() ?: return; if (!isValidDirectApkHttpsUrl(url)) return
        try { act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }) } catch (_: Exception) {}
    }

    private fun showProgressUi(stage: String, title: String, message: String, indeterminate: Boolean, actionLabel: String? = null, onAction: (() -> Unit)? = null, secondaryLabel: String? = null, onSecondary: (() -> Unit)? = null) {
        currentStage = stage; val act = getLiveActivity() ?: return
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
            val dlg = AlertDialog.Builder(act).setView(box).setCancelable(false).create(); dlg.setCanceledOnTouchOutside(false); progressDialog = dlg; try { dlg.show() } catch (_: Exception) {}
        }
        tvStageTitle?.text = title; tvStageMessage?.text = message
        progressBar?.visibility = if (stage in setOf(STAGE_DOWNLOADING, STAGE_VERIFYING, STAGE_PREPARING, STAGE_INSTALLING)) View.VISIBLE else View.GONE
        progressBar?.isIndeterminate = indeterminate; if (stage != STAGE_DOWNLOADING) tvBytesInfo?.text = ""
        if (actionLabel != null && onAction != null) { btnActionPrimary?.text = actionLabel; btnActionPrimary?.visibility = View.VISIBLE; btnActionPrimary?.setOnClickListener { onAction() } } else btnActionPrimary?.visibility = View.GONE
        if (secondaryLabel != null && onSecondary != null) { btnActionSecondary?.text = secondaryLabel; btnActionSecondary?.visibility = View.VISIBLE; btnActionSecondary?.setOnClickListener { onSecondary() } } else btnActionSecondary?.visibility = View.GONE
    }

    private fun updateProgressUi(msg: String, bytesText: String, pct: Int) {
        mainHandler.post { tvStageMessage?.text = msg; tvBytesInfo?.text = bytesText; progressBar?.let { if (pct >= 0) { it.isIndeterminate = false; it.progress = pct } else it.isIndeterminate = true } }
    }

    private fun showFailureUi(err: String, fallbackUrl: String = "", allowRetry: Boolean = true) {
        currentStage = STAGE_FAILED; prefs.edit().putString(KEY_LAST_ERROR, err).apply()
        val url = fallbackUrl.ifBlank { prefs.getString(KEY_TARGET_APK_URL, remoteApkUrl).orEmpty() }
        showProgressUi(STAGE_FAILED, "Update Failed", err, false, if (allowRetry) "Retry Download" else "Check Again", {
            val code = prefs.getLong(KEY_TARGET_VERSION_CODE, remoteVersionCode)
            if (allowRetry && code > getInstalledVersionCode() && isValidDirectApkHttpsUrl(url)) startUpdateWorkflow(code, url) else checkForUpdates(true)
        }, if (isValidDirectApkHttpsUrl(url)) "Download in Browser" else null, if (isValidDirectApkHttpsUrl(url)) ({ openUrlInBrowser(url) }) else null)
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

    private fun isValidDirectApkHttpsUrl(raw: String): Boolean {
        val s = raw.trim(); if (s.isBlank() || !s.startsWith("https://", true) || s.any { it.isWhitespace() }) return false
        return try {
            val u = URL(s); val h = u.host.lowercase(Locale.US); val p = u.path.lowercase(Locale.US)
            h.isNotBlank() && h != "api.github.com" && h != "raw.githubusercontent.com" && !p.endsWith("/releases/latest") && p.endsWith(".apk")
        } catch (_: Exception) { false }
    }

    private fun extractAssetName(url: String): String = try { URL(url).path.substringAfterLast('/').ifBlank { "EGD-PRO-RELEASE.apk" } } catch (_: Exception) { "EGD-PRO-RELEASE.apk" }

    private fun isNetworkConnected(): Boolean {
        return try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
            cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        } catch (_: Exception) { true }
    }

    private fun queryDownloadStatus(dm: DownloadManager, id: Long): Int {
        var c: Cursor? = null
        return try { c = dm.query(DownloadManager.Query().setFilterById(id)); if (c != null && c.moveToFirst()) c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) else -1 }
        catch (_: Exception) { -1 } finally { try { c?.close() } catch (_: Exception) {} }
    }

    private fun hasSufficientStorage(dir: File): Boolean = try { StatFs(dir.absolutePath).availableBytes >= MIN_REQUIRED_STORAGE_BYTES } catch (_: Exception) { true }

    private fun formatBytes(b: Long): String = when { b < 1024L -> "$b B"; b < 1024L * 1024L -> String.format(Locale.US, "%.1f KB", b / 1024.0); else -> String.format(Locale.US, "%.2f MB", b / (1024.0 * 1024.0)) }

    private fun mapDownloadPausedReason(r: Int): String = when (r) {
        DownloadManager.PAUSED_WAITING_FOR_NETWORK -> "Paused: Waiting for internet connection..."
        DownloadManager.PAUSED_WAITING_TO_RETRY -> "Paused: Network hiccup, retrying..."
        DownloadManager.PAUSED_QUEUED_FOR_WIFI -> "Paused: Waiting for Wi-Fi..."
        else -> "Download paused (Code: $r)..."
    }

    private fun mapDownloadErrorReason(r: Int): String = when (r) {
        DownloadManager.ERROR_FILE_ALREADY_EXISTS -> "Update file already exists. Retrying."
        DownloadManager.ERROR_INSUFFICIENT_SPACE -> "Not enough free storage space."
        DownloadManager.ERROR_HTTP_DATA_ERROR, DownloadManager.ERROR_UNHANDLED_HTTP_CODE -> "GitHub server error while downloading APK."
        DownloadManager.ERROR_TOO_MANY_REDIRECTS -> "Download link redirected too many times."
        DownloadManager.ERROR_CANNOT_RESUME -> "Download could not resume."
        DownloadManager.ERROR_DEVICE_NOT_FOUND -> "Storage unavailable."
        else -> if (r in 400..599) "Server returned HTTP $r." else "Network error during download."
    }
}
