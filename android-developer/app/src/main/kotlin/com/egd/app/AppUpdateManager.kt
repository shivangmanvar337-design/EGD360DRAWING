package com.egd.app

import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.fragment.app.FragmentActivity
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * EGD Drafting Studio v3.9.1 — Play Protect Clean Update Manager.
 * Checks version.json over HTTPS from trusted hosts and hands off the verified
 * GitHub Releases HTTPS URL to the system browser — avoiding REQUEST_INSTALL_PACKAGES
 * and in-app APK dropper patterns that trigger Google Play Protect warnings.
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
    @Volatile private var lastAutoCheckMs: Long = 0L

    companion object {
        private const val HOSTING_VERSION_URL = "https://egd360drawing.web.app/developer-version.json?t="
        private const val WORKER_VERSION_URL = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/app/version?platform=android_developer&current="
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
            BuildConfig.VERSION_CODE.toLong()
        }
    }

    fun getCurrentVersionName(): String {
        return try {
            activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: BuildConfig.VERSION_NAME
        } catch (_: Exception) {
            BuildConfig.VERSION_NAME
        }
    }

    fun getStatusJson(): String {
        return JSONObject().apply {
            put("appName", "EGD DRAFTING STUDIO DEVELOPER")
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
        val now = System.currentTimeMillis()
        if (now - lastAutoCheckMs > 30 * 60 * 1000L) {
            lastAutoCheckMs = now
            checkForUpdates(manualTrigger = false)
        }
    }

    fun triggerUpdateNow() {
        if (isTrustedHttpsUrl(latestApkUrl) && latestVersionCode > getCurrentVersionCode()) {
            openTrustedUpdateUrl(latestApkUrl)
        } else {
            checkForUpdates(manualTrigger = true)
        }
    }

    fun checkForUpdates(manualTrigger: Boolean = false) {
        if (checking) return
        checking = true
        lastAutoCheckMs = System.currentTimeMillis()
        val currentCode = getCurrentVersionCode()

        var checkingDialog: AlertDialog? = null
        if (manualTrigger) {
            activity.runOnUiThread {
                if (!activity.isFinishing && !activity.isDestroyed) {
                    checkingDialog = AlertDialog.Builder(activity)
                        .setTitle("Developer App Update")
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
                            showUpdateDialog(vName, notes, apkUrl, mandatory)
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
            androidObj?.optString("releaseNotes", "Bug fixes and stability improvements.") ?: "Bug fixes and stability improvements."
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
                openTrustedUpdateUrl(apkUrl)
            }
        if (!mandatory) {
            builder.setNegativeButton("LATER", null)
        }
        builder.show()
    }

    private fun openTrustedUpdateUrl(apkUrl: String) {
        if (!isTrustedHttpsUrl(apkUrl)) {
            lastStatus = "UNTRUSTED HOST"
            Toast.makeText(activity, "Blocked: Update URL must be a trusted HTTPS host.", Toast.LENGTH_LONG).show()
            return
        }
        try {
            lastStatus = "OPENING DOWNLOAD"
            Toast.makeText(activity, "Opening verified HTTPS update v$latestVersionName...", Toast.LENGTH_LONG).show()
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (e: Exception) {
            lastStatus = "DOWNLOAD FAILED"
            Toast.makeText(activity, "Unable to open update download: ${e.localizedMessage ?: "Error"}", Toast.LENGTH_LONG).show()
        }
    }
}
