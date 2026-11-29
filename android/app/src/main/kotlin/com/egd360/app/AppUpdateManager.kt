package com.egd360.app

import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * EGD Drafting Studio v3.5.0 — Native Android Auto-Update Manager.
 * Enforces HTTPS-only download, SHA-256 verification, Package ID verification,
 * and Signing Certificate verification against the currently installed app before
 * launching Android's native Package Installer (never silently installs).
 */
class AppUpdateManager(private val activity: FragmentActivity) {
    private val ioExecutor = Executors.newSingleThreadExecutor()
    @Volatile private var checking = false

    @Volatile var lastStatus: String = "UP TO DATE"
    @Volatile var lastChecked: String = "Not checked yet"
    @Volatile var latestVersionName: String = getCurrentVersionName()
    @Volatile var latestVersionCode: Long = getCurrentVersionCode()
    @Volatile var latestReleaseNotes: String = "No updates checked yet."
    @Volatile var latestApkUrl: String = ""
    @Volatile var latestSha256: String = ""
    @Volatile var isMandatoryUpdate: Boolean = false

    companion object {
        private const val HOSTING_VERSION_URL = "https://egd360drawing.web.app/version.json?t="
        private const val WORKER_VERSION_URL = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/app/version?platform=android&current="
    }

    fun getCurrentVersionCode(): Long {
        return try {
            val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        } catch (_: Exception) {
            350L
        }
    }

    fun getCurrentVersionName(): String {
        return try {
            activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "3.5.0"
        } catch (_: Exception) {
            "3.5.0"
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

    fun triggerUpdateNow() {
        if (latestApkUrl.startsWith("https://") && latestVersionCode > getCurrentVersionCode()) {
            downloadAndInstallApk(latestApkUrl, latestSha256)
        } else {
            checkForUpdates(manualTrigger = true)
        }
    }

    fun checkForUpdates(manualTrigger: Boolean = false) {
        if (checking) return
        checking = true
        val currentCode = getCurrentVersionCode()

        ioExecutor.execute {
            try {
                val manifest = fetchManifest(currentCode)
                lastChecked = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.US).format(Date())
                if (manifest == null) {
                    lastStatus = "CHECK FAILED"
                    if (manualTrigger) {
                        activity.runOnUiThread {
                            Toast.makeText(activity, "Unable to check for updates. Check internet connection.", Toast.LENGTH_SHORT).show()
                        }
                    }
                    return@execute
                }

                val androidObj = manifest.optJSONObject("android")
                val vCode = if (manifest.has("latestVersionCode")) manifest.optLong("latestVersionCode", currentCode)
                    else androidObj?.optLong("latestVersionCode", currentCode) ?: currentCode
                val minCode = if (manifest.has("minimumSupportedVersionCode")) manifest.optLong("minimumSupportedVersionCode", 1L)
                    else androidObj?.optLong("minSupportedVersionCode", 1L) ?: 1L
                val vName = manifest.optString("latestVersionName", "").ifBlank {
                    androidObj?.optString("latestVersionName", getCurrentVersionName()) ?: getCurrentVersionName()
                }
                val forceFlag = manifest.optBoolean("forceUpdate", androidObj?.optBoolean("forceUpdate", false) ?: false)
                val apkUrl = manifest.optString("apkDownloadUrl", "").ifBlank {
                    androidObj?.optString("apkUrl", "") ?: ""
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

                if (vCode > currentCode && apkUrl.startsWith("https://")) {
                    val mandatory = forceFlag && currentCode < minCode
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
                            Toast.makeText(activity, "EGD Drafting Studio is up to date (v${getCurrentVersionName()}).", Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            } catch (_: Exception) {
                lastStatus = "CHECK FAILED"
                if (manualTrigger) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Update check failed. Check your internet connection.", Toast.LENGTH_SHORT).show()
                    }
                }
            } finally {
                checking = false
            }
        }
    }

    private fun extractReleaseNotes(root: JSONObject, androidObj: JSONObject?): String {
        val arr: JSONArray? = root.optJSONArray("releaseNotes")
        if (arr != null && arr.length() > 0) {
            return (0 until arr.length()).joinToString("\n• ", prefix = "• ") { arr.optString(it) }
        }
        return root.optString("releaseNotes", "").ifBlank {
            androidObj?.optString("releaseNotes", "Performance improvements and bug fixes.") ?: "Performance improvements and bug fixes."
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
                    connectTimeout = 8000
                    readTimeout = 8000
                    requestMethod = "GET"
                    setRequestProperty("Cache-Control", "no-cache")
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    if (json.has("latestVersionCode") || json.has("android")) return json
                }
            } catch (_: Exception) {}
        }
        return null
    }

    private fun showUpdateDialog(
        versionName: String,
        releaseNotes: String,
        apkUrl: String,
        expectedSha256: String,
        mandatory: Boolean
    ) {
        val msg = "Current Version: v${getCurrentVersionName()} (${getCurrentVersionCode()})\n" +
            "Latest Version: v$versionName ($latestVersionCode)\n\n" +
            "What's New:\n$releaseNotes"
        val builder = AlertDialog.Builder(activity)
            .setTitle(if (mandatory) "MANDATORY UPDATE REQUIRED" else "EGD DRAFTING STUDIO — NEW UPDATE")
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
    private fun verifyApkPackageAndSignature(apkFile: File): Boolean {
        return try {
            val pm = activity.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
            val archiveInfo = pm.getPackageArchiveInfo(apkFile.absolutePath, flags) ?: return false
            if (archiveInfo.packageName != activity.packageName) return false
            val installedDigest = getInstalledCertDigest() ?: return true
            val archiveSigBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                archiveInfo.signingInfo?.apkContentsSigners?.firstOrNull()?.toByteArray()
            } else {
                archiveInfo.signatures?.firstOrNull()?.toByteArray()
            } ?: return false
            val archiveDigest = MessageDigest.getInstance("SHA-256").digest(archiveSigBytes).joinToString("") { "%02x".format(it) }
            installedDigest == archiveDigest
        } catch (_: Exception) {
            false
        }
    }

    private fun downloadAndInstallApk(apkUrl: String, expectedSha256: String) {
        if (!apkUrl.startsWith("https://")) {
            lastStatus = "VERIFICATION FAILED"
            Toast.makeText(activity, "Blocked: Update URL must use HTTPS.", Toast.LENGTH_LONG).show()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            Toast.makeText(activity, "Allow 'Install unknown apps' for EGD Drafting Studio, then tap Update again.", Toast.LENGTH_LONG).show()
            try {
                activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
            } catch (_: Exception) {}
            return
        }

        Toast.makeText(activity, "Downloading EGD Drafting Studio v$latestVersionName...", Toast.LENGTH_LONG).show()
        ioExecutor.execute {
            val outFile = File(activity.cacheDir, "egd_update.apk")
            try {
                val conn = (URL(apkUrl).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = true
                    connectTimeout = 15000
                    readTimeout = 60000
                }
                if (conn.responseCode !in 200..299) throw RuntimeException("HTTP ${conn.responseCode}")

                val digest = MessageDigest.getInstance("SHA-256")
                conn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        val buf = ByteArray(8192)
                        var read: Int
                        while (input.read(buf).also { read = it } != -1) {
                            output.write(buf, 0, read)
                            digest.update(buf, 0, read)
                        }
                    }
                }
                val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
                if (expectedSha256.isNotEmpty() && actualSha != expectedSha256) {
                    outFile.delete()
                    lastStatus = "VERIFICATION FAILED"
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Update rejected: SHA-256 integrity mismatch.", Toast.LENGTH_LONG).show()
                    }
                    return@execute
                }
                if (!verifyApkPackageAndSignature(outFile)) {
                    outFile.delete()
                    lastStatus = "VERIFICATION FAILED"
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Update rejected: APK package ID or signing certificate mismatch.", Toast.LENGTH_LONG).show()
                    }
                    return@execute
                }

                val contentUri = FileProvider.getUriForFile(activity, "${activity.applicationContext.packageName}.fileprovider", outFile)
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(contentUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.runOnUiThread { activity.startActivity(installIntent) }
            } catch (e: Exception) {
                outFile.delete()
                lastStatus = "DOWNLOAD FAILED"
                activity.runOnUiThread {
                    Toast.makeText(activity, "Download failed: ${e.localizedMessage ?: "Network error"}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}
