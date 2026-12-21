package com.egd.app

import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Build
import org.json.JSONObject
import java.io.File

/**
 * Collects layered device and runtime integrity signals for server-side DRM evaluation.
 * Never makes final trust decisions client-side alone; signals are sent to the
 * Cloudflare Worker alongside Google Play Integrity tokens when configured.
 */
object DrmIntegrityHelper {

    private val SU_PATHS = arrayOf(
        "/system/app/Superuser.apk",
        "/sbin/su",
        "/system/bin/su",
        "/system/xbin/su",
        "/data/local/xbin/su",
        "/data/local/bin/su",
        "/system/sd/xbin/su",
        "/system/bin/failsafe/su",
        "/data/local/su",
        "/su/bin/su",
        "/data/adb/magisk"
    )

    fun isRootBinaryPresent(): Boolean {
        return SU_PATHS.any { path ->
            try { File(path).exists() } catch (_: Exception) { false }
        }
    }

    fun isTestKeysBuild(): Boolean {
        return Build.TAGS?.contains("test-keys", ignoreCase = true) == true
    }

    fun isLikelyEmulator(): Boolean {
        val fp = Build.FINGERPRINT.orEmpty().lowercase()
        val model = Build.MODEL.orEmpty().lowercase()
        val prod = Build.PRODUCT.orEmpty().lowercase()
        val hw = Build.HARDWARE.orEmpty().lowercase()
        val brand = Build.BRAND.orEmpty().lowercase()
        val device = Build.DEVICE.orEmpty().lowercase()
        return fp.startsWith("generic") ||
            fp.startsWith("unknown") ||
            fp.contains("vbox") ||
            fp.contains("test-keys") ||
            model.contains("google_sdk") ||
            model.contains("emulator") ||
            model.contains("android sdk built for x86") ||
            hw.contains("goldfish") ||
            hw.contains("ranchu") ||
            prod.contains("sdk_gphone") ||
            prod.contains("vbox86p") ||
            prod.contains("emulator") ||
            (brand.startsWith("generic") && device.startsWith("generic"))
    }

    fun isAppDebuggable(context: Context): Boolean {
        return (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
    }

    fun isFridaArtifactPresent(): Boolean {
        val paths = arrayOf("/data/local/tmp/frida-server", "/data/local/tmp/re.frida.server")
        return paths.any { p -> try { File(p).exists() } catch (_: Exception) { false } }
    }

    fun collectSignalsJson(context: Context): JSONObject {
        val installer = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName.orEmpty()
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getInstallerPackageName(context.packageName).orEmpty()
            }
        } catch (_: Exception) { "" }

        return JSONObject().apply {
            put("isRooted", isRootBinaryPresent())
            put("isTestKeys", isTestKeysBuild())
            put("isEmulator", isLikelyEmulator())
            put("isDebuggable", isAppDebuggable(context))
            put("isFridaDetected", isFridaArtifactPresent())
            put("packageName", context.packageName)
            put("installerPackage", installer)
            put("sdkInt", Build.VERSION.SDK_INT)
        }
    }
}
