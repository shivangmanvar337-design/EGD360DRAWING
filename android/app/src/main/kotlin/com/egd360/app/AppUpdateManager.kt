package com.egd360.app

import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * EGD Drafting Studio v3.8.2 — Direct APK Auto-Update System (Non-Play-Store Distribution).
 * Downloads APK over HTTPS from trusted hosts with real progress (%, MB / Total MB),
 * validates SHA-256, package name, newer versionCode, and matching signing certificate,
 * guides Android 8+ "Allow from this source" permission if needed, and launches Android's
 * supported APK installation screen for in-place upgrades without losing user data.
 */
class AppUpdateManager(private val activity: FragmentActivity) {
    private val ioExecutor = Executors.newSingleThreadExecutor()
    @Volatile private var checking = false
    @Volatile private var downloading = false
    private val cancelDownload = AtomicBoolean(false)

    @Volatile var lastStatus: String = "UP TO DATE"
    @Volatile var lastChecked: String = "Not checked yet"
    @Volatile var latestVersionName: String = getCurrentVersionName()
    @Volatile var latestVersionCode: Long = getCurrentVersionCode()
    @Volatile var latestReleaseNotes: String = "No updates checked yet."
    @Volatile var latestApkUrl: String = ""
    @Volatile var latestSha256: String = ""
    @Volatile var isMandatoryUpdate: Boolean = false
    @Volatile private var lastAutoCheckMs: Long = 0L
    @Volatile private var pendingInstallApk: File? = null

    companion object {
        private const val HOSTING_VERSION_URL = "https://egd360drawing.web.app/version.json?t="
        private const val WORKER_VERSION_URL = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/app/version?platform=android&current="
        private val TRUSTED_HOSTS = setOf(
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
            "egd360drawing.web.app",
            "egd-pro-fcm-backend.shivangmanvar337.workers.dev"
        )
    }

    fun getCurrentVersionCode(): Long {
        return try {
            val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        } catch (_: Exception) {
            382L
        }
    }

    fun getCurrentVersionName(): String {
        return try {
            activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "3.8.2"
        } catch (_: Exception) {
            "3.8.2"
        }
    }

    fun getStatusJson(): String {
        return JSONObject().apply {
            put("appName", "EGD DRAFTING STUDIO")
            put("installedVersion", "${getCurrentVersionName()} (${getCurrentVersionCode()})")
            put("latestVersion", "$latestVersionName ($latestVersionCode)")
            put("status", lastStatus)
            put("lastChecked", lastChecked)
            put("releaseNotes", latestReleaseNotes)
            put("updateAvailable", latestVersionCode > getCurrentVersionCode())
            put("mandatory", isMandatoryUpdate)
        }.toString()
    }

    fun onActivityResumed() {
        val pending = pendingInstallApk
        if (pending != null && pending.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.packageManager.canRequestPackageInstalls()) {
                pendingInstallApk = null
                launchApkInstaller(pending)
                return
            }
        }
        val now = System.currentTimeMillis()
        if (now - lastAutoCheckMs > 30 * 60 * 1000L && !downloading) {
            lastAutoCheckMs = now
            checkForUpdates(manualTrigger = false)
        }
    }

    fun triggerUpdateNow() {
        if (latestApkUrl.startsWith("https://") && latestVersionCode > getCurrentVersionCode()) {
            downloadAndInstallApk(latestApkUrl, latestSha256)
        } else {
            checkForUpdates(manualTrigger = true)
        }
    }

    fun checkForUpdates(manualTrigger: Boolean = false) {
        if (checking || downloading) return
        checking = true
        lastAutoCheckMs = System.currentTimeMillis()
        val currentCode = getCurrentVersionCode()

        var checkingDialog: AlertDialog? = null
        if (manualTrigger) {
            activity.runOnUiThread {
                if (!activity.isFinishing && !activity.isDestroyed) {
                    checkingDialog = AlertDialog.Builder(activity)
                        .setTitle("App Update")
                        .setMessage("Checking for updates...")
                        .setCancelable(false)
                        .show()
                }
            }
        }

        ioExecutor.execute {
            try {
                val manifest = fetchManifest(currentCode)
                lastChecked = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.US).format(Date())
                activity.runOnUiThread { checkingDialog?.dismiss() }

                if (manifest == null) {
                    lastStatus = "CHECK FAILED"
                    if (manualTrigger) {
                        activity.runOnUiThread {
                            showRetryDialog(
                                "Unable to Check Updates",
                                "Unable to check for updates. Please check your internet connection and try again."
                            ) { checkForUpdates(manualTrigger = true) }
                        }
                    }
                    return@execute
                }

                val androidObj = manifest.optJSONObject("android")
                val vCode = when {
                    manifest.has("latestVersionCode") -> manifest.optLong("latestVersionCode", currentCode)
                    manifest.has("versionCode") -> manifest.optLong("versionCode", currentCode)
                    else -> androidObj?.optLong("latestVersionCode", currentCode) ?: currentCode
                }
                val minCode = when {
                    manifest.has("minimumSupportedVersionCode") -> manifest.optLong("minimumSupportedVersionCode", 1L)
                    else -> androidObj?.optLong("minSupportedVersionCode", 1L) ?: 1L
                }
                val vName = manifest.optString("latestVersionName", "").ifBlank {
                    manifest.optString("versionName", "").ifBlank {
                        androidObj?.optString("latestVersionName", getCurrentVersionName()) ?: getCurrentVersionName()
                    }
                }
                val forceFlag = manifest.optBoolean("forceUpdate", androidObj?.optBoolean("forceUpdate", false) ?: false)
                val apkUrl = manifest.optString("apkDownloadUrl", "").ifBlank {
                    manifest.optString("downloadUrl", "").ifBlank {
                        androidObj?.optString("apkUrl", "") ?: ""
                    }
                }.trim()
                val sha = manifest.optString("sha256", "").ifBlank {
                    androidObj?.optString("sha256", "") ?: ""
                }.trim().lowercase()
                val notes = extractReleaseNotes(manifest, androidObj)

                latestVersionCode = vCode
                latestVersionName = vName
                latestApkUrl = apkUrl
                latestSha256 = sha
                latestReleaseNotes = notes

                if (vCode > currentCode && isTrustedHttpsUrl(apkUrl)) {
                    val mandatory = forceFlag || (currentCode < minCode)
                    isMandatoryUpdate = mandatory
                    lastStatus = if (mandatory) "MANDATORY UPDATE" else "UPDATE AVAILABLE"
                    activity.runOnUiThread {
                        if (!activity.isFinishing && !activity.isDestroyed) {
                            showUpdateDialog(vName, notes, apkUrl, sha, mandatory)
                        }
                    }
                } else {
                    isMandatoryUpdate = false
                    lastStatus = "UP TO DATE"
                    if (manualTrigger) {
                        activity.runOnUiThread {
                            AlertDialog.Builder(activity)
                                .setTitle("EGD Drafting Studio")
                                .setMessage("You are using the latest version (v${getCurrentVersionName()}).")
                                .setPositiveButton("OK", null)
                                .show()
                        }
                    }
                }
            } catch (_: Exception) {
                lastStatus = "CHECK FAILED"
                activity.runOnUiThread {
                    checkingDialog?.dismiss()
                    if (manualTrigger) {
                        showRetryDialog(
                            "Unable to Check Updates",
                            "Unable to check for updates. Please check your internet connection and try again."
                        ) { checkForUpdates(manualTrigger = true) }
                    }
                }
            } finally {
                checking = false
            }
        }
    }

    private fun isTrustedHttpsUrl(rawUrl: String): Boolean {
        return try {
            val u = URL(rawUrl)
            u.protocol.equals("https", ignoreCase = true) && TRUSTED_HOSTS.contains(u.host.lowercase())
        } catch (_: Exception) {
            false
        }
    }

    private fun extractReleaseNotes(root: JSONObject, androidObj: JSONObject?): String {
        val arr: JSONArray? = root.optJSONArray("releaseNotes")
        if (arr != null && arr.length() > 0) {
            return (0 until arr.length()).joinToString("\n• ", prefix = "• ") { arr.optString(it) }
        }
        return root.optString("releaseNotes", "").ifBlank {
            androidObj?.optString("releaseNotes", "Bug fixes, AI improvements, and new features.") ?: "Bug fixes, AI improvements, and new features."
        }
    }

    private fun fetchManifest(currentCode: Long): JSONObject? {
        val urls = listOf(
            HOSTING_VERSION_URL + System.currentTimeMillis(),
            WORKER_VERSION_URL + currentCode
        )
        for (rawUrl in urls) {
            try {
                val conn = (URL(rawUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 9000
                    readTimeout = 9000
                    requestMethod = "GET"
                    setRequestProperty("Cache-Control", "no-cache")
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    if (json.has("latestVersionCode") || json.has("versionCode") || json.has("android")) return json
                }
            } catch (_: Exception) {}
        }
        return null
    }

    private fun showRetryDialog(title: String, message: String, onRetry: () -> Unit) {
        if (activity.isFinishing || activity.isDestroyed) return
        AlertDialog.Builder(activity)
            .setTitle(title)
            .setMessage(message)
            .setPositiveButton("RETRY") { _, _ -> onRetry() }
            .setNegativeButton("CLOSE", null)
            .show()
    }

    private fun showUpdateDialog(
        versionName: String,
        releaseNotes: String,
        apkUrl: String,
        expectedSha256: String,
        mandatory: Boolean
    ) {
        val msg = "Current Version: v${getCurrentVersionName()} (${getCurrentVersionCode()})\n" +
            "New Version: v$versionName ($latestVersionCode)\n\n" +
            "What's New:\n$releaseNotes"
        val builder = AlertDialog.Builder(activity)
            .setTitle(if (mandatory) "IMPORTANT UPDATE REQUIRED" else "EGD DRAFTING STUDIO UPDATE")
            .setMessage(msg)
            .setCancelable(!mandatory)
            .setPositiveButton("UPDATE NOW") { _, _ ->
                downloadAndInstallApk(apkUrl, expectedSha256)
            }
        if (!mandatory) {
            builder.setNegativeButton("LATER", null)
        }
        builder.show()
    }

    private fun downloadAndInstallApk(apkUrl: String, expectedSha256: String) {
        if (downloading) return
        if (!isTrustedHttpsUrl(apkUrl)) {
            lastStatus = "UNTRUSTED HOST"
            Toast.makeText(activity, "Blocked: Update URL must be a trusted HTTPS host.", Toast.LENGTH_LONG).show()
            return
        }

        downloading = true
        cancelDownload.set(false)
        lastStatus = "DOWNLOADING"

        var progressDialog: AlertDialog? = null
        var progressBar: ProgressBar? = null
        var progressText: TextView? = null

        activity.runOnUiThread {
            if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
            val container = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(56, 36, 56, 20)
            }
            progressBar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
                isIndeterminate = false
                max = 100
                progress = 0
            }
            progressText = TextView(activity).apply {
                text = "Starting secure download..."
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(0, 18, 0, 0)
            }
            container.addView(progressBar)
            container.addView(progressText)

            val b = AlertDialog.Builder(activity)
                .setTitle("Downloading Update v$latestVersionName")
                .setView(container)
                .setCancelable(false)
            if (!isMandatoryUpdate) {
                b.setNegativeButton("CANCEL") { _, _ -> cancelDownload.set(true) }
            }
            progressDialog = b.show()
        }

        ioExecutor.execute {
            val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
            val apkFile = File(updatesDir, "egd-update-$latestVersionCode.apk")
            if (apkFile.exists()) apkFile.delete()

            try {
                val conn = openRedirectedHttpsConnection(apkUrl)
                val totalBytes = conn.contentLengthLong
                val input = conn.inputStream
                val output = FileOutputStream(apkFile)
                val buf = ByteArray(16 * 1024)
                var downloaded = 0L
                var lastUiMs = 0L

                input.use { inp ->
                    output.use { out ->
                        while (true) {
                            if (cancelDownload.get()) throw InterruptedException("Download cancelled")
                            val read = inp.read(buf)
                            if (read == -1) break
                            out.write(buf, 0, read)
                            downloaded += read
                            val now = System.currentTimeMillis()
                            if (now - lastUiMs > 180) {
                                lastUiMs = now
                                val pct = if (totalBytes > 0) ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 100) else 0
                                val dlMb = String.format(Locale.US, "%.2f", downloaded / (1024.0 * 1024.0))
                                val totMb = if (totalBytes > 0) String.format(Locale.US, "%.2f MB", totalBytes / (1024.0 * 1024.0)) else "..."
                                activity.runOnUiThread {
                                    progressBar?.isIndeterminate = totalBytes <= 0
                                    progressBar?.progress = pct
                                    progressText?.text = if (totalBytes > 0) "$pct%  ($dlMb MB / $totMb)" else "$dlMb MB downloaded..."
                                }
                            }
                        }
                    }
                }

                activity.runOnUiThread {
                    progressBar?.isIndeterminate = true
                    progressText?.text = "Verifying SHA-256 checksum & APK signature..."
                }

                // 1. SHA-256 verification (required when manifest provides sha256)
                if (expectedSha256.length == 64) {
                    val actualSha = computeFileSha256(apkFile)
                    if (!actualSha.equals(expectedSha256, ignoreCase = true)) {
                        apkFile.delete()
                        throw SecurityException("APK SHA-256 checksum mismatch. Download rejected for your safety.")
                    }
                }

                // 2. Package name, versionCode (> current), and signing certificate verification
                val verifyErr = verifyApkSecurity(apkFile)
                if (verifyErr != null) {
                    apkFile.delete()
                    throw SecurityException(verifyErr)
                }

                lastStatus = "READY TO INSTALL"
                activity.runOnUiThread {
                    progressDialog?.dismiss()
                    if (!activity.isFinishing && !activity.isDestroyed) {
                        AlertDialog.Builder(activity)
                            .setTitle("UPDATE DOWNLOADED")
                            .setMessage("EGD Drafting Studio v$latestVersionName has been downloaded and verified (SHA-256 + signing certificate matched).\n\nTap INSTALL NOW to update without losing any data.")
                            .setCancelable(!isMandatoryUpdate)
                            .setPositiveButton("INSTALL NOW") { _, _ ->
                                installVerifiedApk(apkFile)
                            }
                            .apply {
                                if (!isMandatoryUpdate) setNegativeButton("LATER", null)
                            }
                            .show()
                    }
                }
            } catch (_: InterruptedException) {
                apkFile.delete()
                lastStatus = "CANCELLED"
                activity.runOnUiThread {
                    progressDialog?.dismiss()
                    Toast.makeText(activity, "Update download cancelled.", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                apkFile.delete()
                lastStatus = "UPDATE FAILED"
                activity.runOnUiThread {
                    progressDialog?.dismiss()
                    showRetryDialog(
                        "Update Failed",
                        e.localizedMessage ?: "Download or verification failed. Please retry."
                    ) { downloadAndInstallApk(apkUrl, expectedSha256) }
                }
            } finally {
                downloading = false
            }
        }
    }

    private fun openRedirectedHttpsConnection(startUrl: String): HttpURLConnection {
        var current = startUrl
        repeat(6) {
            if (!isTrustedHttpsUrl(current)) {
                throw SecurityException("Blocked redirect to untrusted host.")
            }
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 30000
                requestMethod = "GET"
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val loc = conn.getHeaderField("Location") ?: throw IllegalStateException("Missing redirect URL")
                conn.disconnect()
                current = loc
            } else if (code in 200..299) {
                return conn
            } else {
                conn.disconnect()
                throw IllegalStateException("Update server returned HTTP $code")
            }
        }
        throw IllegalStateException("Too many redirects while downloading APK.")
    }

    private fun computeFileSha256(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buf = ByteArray(16 * 1024)
            while (true) {
                val n = fis.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    @Suppress("DEPRECATION")
    private fun getInstalledCertDigest(): String? {
        return try {
            val pm = activity.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
            val info = pm.getPackageInfo(activity.packageName, flags)
            val sigBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.signingInfo?.apkContentsSigners?.firstOrNull()?.toByteArray()
            } else {
                info.signatures?.firstOrNull()?.toByteArray()
            } ?: return null
            MessageDigest.getInstance("SHA-256").digest(sigBytes).joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            null
        }
    }

    @Suppress("DEPRECATION")
    private fun verifyApkSecurity(apkFile: File): String? {
        return try {
            val pm = activity.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
            val archiveInfo = pm.getPackageArchiveInfo(apkFile.absolutePath, flags)
                ?: return "Downloaded file is not a valid Android APK."
            if (archiveInfo.packageName != activity.packageName) {
                return "APK package mismatch (${archiveInfo.packageName}). Installation blocked."
            }
            val archiveCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) archiveInfo.longVersionCode else archiveInfo.versionCode.toLong()
            if (archiveCode <= getCurrentVersionCode()) {
                return "APK version ($archiveCode) is not newer than installed version (${getCurrentVersionCode()})."
            }
            val installedDigest = getInstalledCertDigest()
            if (installedDigest != null) {
                val archiveSigBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    archiveInfo.signingInfo?.apkContentsSigners?.firstOrNull()?.toByteArray()
                } else {
                    archiveInfo.signatures?.firstOrNull()?.toByteArray()
                } ?: return "Could not verify APK signing certificate."
                val archiveDigest = MessageDigest.getInstance("SHA-256").digest(archiveSigBytes).joinToString("") { "%02x".format(it) }
                if (installedDigest != archiveDigest) {
                    return "APK signing certificate does not match the installed app. Installation blocked."
                }
            }
            null
        } catch (e: Exception) {
            "APK security validation failed: ${e.localizedMessage ?: "Unknown error"}"
        }
    }

    private fun installVerifiedApk(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = apkFile
            AlertDialog.Builder(activity)
                .setTitle("Allow App Installs")
                .setMessage("To install this verified update directly, enable 'Allow from this source' for EGD Drafting Studio, then return to the app.")
                .setPositiveButton("OPEN SETTINGS") { _, _ ->
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}")
                    )
                    activity.startActivity(intent)
                }
                .setNegativeButton("CANCEL", null)
                .show()
            return
        }
        launchApkInstaller(apkFile)
    }

    private fun launchApkInstaller(apkFile: File) {
        try {
            val contentUri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(activity, "Could not open Android installer: ${e.localizedMessage ?: "Error"}", Toast.LENGTH_LONG).show()
        }
    }
}
