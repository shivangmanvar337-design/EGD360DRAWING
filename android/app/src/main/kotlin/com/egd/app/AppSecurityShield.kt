package com.egd.app

import android.content.Context
import android.content.pm.PackageManager
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Display
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.IntegrityTokenRequest
import java.io.File
import java.net.InetSocketAddress
import java.net.Socket
import java.security.MessageDigest
import java.util.Locale

class AppSecurityShield(private val context: Context) {

    companion object {
        // Set via BuildConfig or replace with real 64-hex uppercase SHA-256 of distribution release cert
        const val EXPECTED_RELEASE_CERT_SHA256 = "REPLACE_WITH_ACTUAL_RELEASE_CERT_SHA256"
        private const val EXPECTED_PACKAGE = "com.egd.app"
    }

    data class SecurityAuditResult(
        val blocked: Boolean,
        val reasons: List<String>
    )

    private var displayListener: DisplayManager.DisplayListener? = null

    fun evaluateEnvironment(): SecurityAuditResult {
        if (BuildConfig.DEBUG) {
            return SecurityAuditResult(blocked = false, reasons = emptyList())
        }
        val reasons = mutableListOf<String>()
        if (!EXPECTED_RELEASE_CERT_SHA256.startsWith("REPLACE_") && !verifyPackageAndReleaseSignature()) {
            reasons.add("APK_SIGNATURE_TAMPERED")
        }
        if (isEmulatorDetected()) reasons.add("EMULATOR_DETECTED")
        if (isRootDetected()) reasons.add("ROOT_DETECTED")
        if (isHookingDetected()) reasons.add("HOOKING_DETECTED")
        if (hasExternalDisplay()) reasons.add("EXTERNAL_DISPLAY_DETECTED")
        return SecurityAuditResult(blocked = reasons.isNotEmpty(), reasons = reasons)
    }

    fun isEmulatorDetected(): Boolean {
        val fp = Build.FINGERPRINT.orEmpty().lowercase(Locale.US)
        val model = Build.MODEL.orEmpty().lowercase(Locale.US)
        val prod = Build.PRODUCT.orEmpty().lowercase(Locale.US)
        val hw = Build.HARDWARE.orEmpty().lowercase(Locale.US)
        val brand = Build.BRAND.orEmpty().lowercase(Locale.US)
        val device = Build.DEVICE.orEmpty().lowercase(Locale.US)
        val hits = listOf("bluestacks", "nox", "ldplayer", "genymotion", "vbox", "goldfish", "ranchu", "sdk_gphone", "emulator")
        val combined = "$fp $model $prod $hw $brand $device"
        return hits.any { combined.contains(it) } ||
            fp.startsWith("generic") ||
            (brand.startsWith("generic") && device.startsWith("generic"))
    }

    fun isRootDetected(): Boolean {
        val paths = arrayOf(
            "/sbin/su", "/system/bin/su", "/system/xbin/su", "/data/local/su",
            "/data/local/bin/su", "/data/local/xbin/su", "/su/bin/su",
            "/data/adb/magisk", "/sbin/.magisk", "/system/app/Superuser.apk"
        )
        return paths.any { try { File(it).exists() } catch (_: Exception) { false } }
    }

    fun isHookingDetected(): Boolean {
        try {
            val maps = File("/proc/self/maps")
            if (maps.canRead()) {
                val text = maps.readText().lowercase(Locale.US)
                if (text.contains("frida") || text.contains("xposed") || text.contains("lsposed")) {
                    return true
                }
            }
        } catch (_: Exception) {}

        return try {
            Socket().use { s ->
                s.connect(InetSocketAddress("127.0.0.1", 27042), 150)
                true
            }
        } catch (_: Exception) {
            false
        }
    }

    fun hasExternalDisplay(): Boolean {
        return try {
            val dm = context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
            dm.displays.any { it.displayId != Display.DEFAULT_DISPLAY }
        } catch (_: Exception) {
            false
        }
    }

    fun registerScreenCastListener(onExternalDisplayChanged: (Boolean) -> Unit) {
        unregisterScreenCastListener()
        val dm = context.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager ?: return
        val listener = object : DisplayManager.DisplayListener {
            override fun onDisplayAdded(displayId: Int) = onExternalDisplayChanged(hasExternalDisplay())
            override fun onDisplayRemoved(displayId: Int) = onExternalDisplayChanged(hasExternalDisplay())
            override fun onDisplayChanged(displayId: Int) = onExternalDisplayChanged(hasExternalDisplay())
        }
        displayListener = listener
        dm.registerDisplayListener(listener, null)
    }

    fun unregisterScreenCastListener() {
        val dm = context.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager ?: return
        displayListener?.let { dm.unregisterDisplayListener(it) }
        displayListener = null
    }

    fun verifyPackageAndReleaseSignature(): Boolean {
        if (context.packageName != EXPECTED_PACKAGE) return false
        if (EXPECTED_RELEASE_CERT_SHA256.startsWith("REPLACE_")) return false
        return try {
            val hashes = getRuntimeSigningSha256List()
            hashes.any { it.equals(EXPECTED_RELEASE_CERT_SHA256, ignoreCase = true) }
        } catch (_: Exception) {
            false
        }
    }

    @Suppress("DEPRECATION")
    private fun getRuntimeSigningSha256List(): List<String> {
        val pm = context.packageManager
        val sigs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val info = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            val signingInfo = info.signingInfo ?: return emptyList()
            if (signingInfo.hasMultipleSigners()) signingInfo.apkContentsSigners else signingInfo.signingCertificateHistory
        } else {
            pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES).signatures
        } ?: return emptyList()

        val md = MessageDigest.getInstance("SHA-256")
        return sigs.map { sig ->
            md.digest(sig.toByteArray()).joinToString("") { "%02X".format(it) }
        }
    }

    fun requestPlayIntegrityToken(nonce: String, onResult: (String?) -> Unit) {
        try {
            val manager = IntegrityManagerFactory.create(context)
            val req = IntegrityTokenRequest.builder().setNonce(nonce).build()
            manager.requestIntegrityToken(req)
                .addOnSuccessListener { resp -> onResult(resp.token()) }
                .addOnFailureListener { onResult(null) }
        } catch (_: Exception) {
            onResult(null)
        }
    }
}
