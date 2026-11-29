package com.egd360.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class SecuritySettings(
    val biometricEnabled: Boolean = false,
    val appLockEnabled: Boolean = false,
    val authMode: String = MODE_BIOMETRIC_AND_DEVICE,
    val lockDelayMs: Long = 0L
) {
    companion object {
        const val MODE_BIOMETRIC_AND_DEVICE = "BIOMETRIC_AND_DEVICE"
        const val MODE_BIOMETRIC_ONLY = "BIOMETRIC_ONLY"
        const val MODE_DEVICE_CREDENTIAL = "DEVICE_CREDENTIAL"
    }
}

/**
 * Hardware-backed Android Keystore (AES-256-GCM) encrypted storage for UID-scoped security preferences.
 * Never stores Firebase passwords, biometric templates, or raw authentication secrets.
 */
class SecureLockPrefs(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_FILE, Context.MODE_PRIVATE)

    companion object {
        private const val PREFS_FILE = "egd_secure_lock_store"
        private const val KEY_ALIAS = "egd360_lock_prefs_aes_key"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val KEY_ACTIVE_UID = "active_uid_enc"
    }

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        if (ks.containsAlias(KEY_ALIAS)) {
            val entry = ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry
            if (entry != null) return entry.secretKey
        }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        gen.init(spec)
        return gen.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val ct = cipher.doFinal(plain.toByteArray(StandardCharsets.UTF_8))
        val combined = ByteArray(1 + iv.size + ct.size)
        combined[0] = iv.size.toByte()
        System.arraycopy(iv, 0, combined, 1, iv.size)
        System.arraycopy(ct, 0, combined, 1 + iv.size, ct.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(encoded: String?): String? {
        if (encoded.isNullOrBlank()) return null
        return try {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size < 14) return null
            val ivLen = combined[0].toInt() and 0xFF
            if (ivLen <= 0 || 1 + ivLen >= combined.size) return null
            val iv = combined.copyOfRange(1, 1 + ivLen)
            val ct = combined.copyOfRange(1 + ivLen, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ct), StandardCharsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    private fun uidKey(uid: String): String = "sec_${uid.trim().hashCode()}"

    fun getActiveUid(): String {
        return decrypt(prefs.getString(KEY_ACTIVE_UID, null)).orEmpty()
    }

    fun setActiveUid(uid: String) {
        val clean = uid.trim()
        if (clean.isEmpty()) {
            prefs.edit().remove(KEY_ACTIVE_UID).apply()
            return
        }
        try {
            prefs.edit().putString(KEY_ACTIVE_UID, encrypt(clean)).apply()
        } catch (_: Exception) {}
    }

    fun loadSettings(uid: String): SecuritySettings {
        val cleanUid = uid.trim()
        if (cleanUid.isEmpty()) return SecuritySettings()
        val raw = decrypt(prefs.getString(uidKey(cleanUid), null)) ?: return SecuritySettings()
        return try {
            val j = JSONObject(raw)
            val mode = when (j.optString("authMode", SecuritySettings.MODE_BIOMETRIC_AND_DEVICE)) {
                SecuritySettings.MODE_BIOMETRIC_ONLY -> SecuritySettings.MODE_BIOMETRIC_ONLY
                SecuritySettings.MODE_DEVICE_CREDENTIAL -> SecuritySettings.MODE_DEVICE_CREDENTIAL
                else -> SecuritySettings.MODE_BIOMETRIC_AND_DEVICE
            }
            val delay = j.optLong("lockDelayMs", 0L).coerceAtLeast(0L)
            SecuritySettings(
                biometricEnabled = j.optBoolean("biometricEnabled", false),
                appLockEnabled = j.optBoolean("appLockEnabled", false),
                authMode = mode,
                lockDelayMs = delay
            )
        } catch (_: Exception) {
            // Protect against corrupted settings by resetting safely
            prefs.edit().remove(uidKey(cleanUid)).apply()
            SecuritySettings()
        }
    }

    fun saveSettings(uid: String, settings: SecuritySettings) {
        val cleanUid = uid.trim()
        if (cleanUid.isEmpty()) return
        val j = JSONObject().apply {
            put("biometricEnabled", settings.biometricEnabled)
            put("appLockEnabled", settings.appLockEnabled)
            put("authMode", settings.authMode)
            put("lockDelayMs", settings.lockDelayMs.coerceAtLeast(0L))
        }
        try {
            prefs.edit().putString(uidKey(cleanUid), encrypt(j.toString())).apply()
        } catch (_: Exception) {}
    }

    fun clearActiveSession() {
        prefs.edit().remove(KEY_ACTIVE_UID).apply()
    }
}
