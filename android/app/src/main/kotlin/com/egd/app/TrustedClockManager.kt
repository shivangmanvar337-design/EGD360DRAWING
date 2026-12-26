package com.egd.app

import android.content.Context
import android.os.SystemClock
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class TrustedClockManager(private val context: Context) {

    companion object {
        private const val KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "egd_trusted_clock_aes256_v1"
        private const val PREFS = "egd_trusted_clock_enc"
        private const val FIELD_BLOB = "clock_state_blob"
        const val ROLLBACK_THRESHOLD_MS = 300_000L
        const val MAX_OFFLINE_GRACE_MS = 72L * 3600L * 1000L
    }

    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (ks.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        kg.init(spec)
        return kg.generateKey()
    }

    fun recordTrustedServerTime(serverEpochMs: Long) {
        if (serverEpochMs <= 0L) return
        val json = JSONObject().apply {
            put("lastTrustedServerEpochMs", serverEpochMs)
            put("elapsedRealtimeAtSync", SystemClock.elapsedRealtime())
        }
        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
            val iv = cipher.iv
            val ct = cipher.doFinal(json.toString().toByteArray(Charsets.UTF_8))
            val combined = ByteArray(1 + iv.size + ct.size)
            combined[0] = iv.size.toByte()
            System.arraycopy(iv, 0, combined, 1, iv.size)
            System.arraycopy(ct, 0, combined, 1 + iv.size, ct.size)
            prefs.edit().putString(FIELD_BLOB, Base64.encodeToString(combined, Base64.NO_WRAP)).apply()
        } catch (_: Exception) {}
    }

    private fun readState(): JSONObject? {
        val raw = prefs.getString(FIELD_BLOB, null) ?: return null
        return try {
            val bytes = Base64.decode(raw, Base64.NO_WRAP)
            val ivLen = bytes[0].toInt() and 0xFF
            val iv = bytes.copyOfRange(1, 1 + ivLen)
            val ct = bytes.copyOfRange(1 + ivLen, bytes.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            JSONObject(cipher.doFinal(ct).toString(Charsets.UTF_8))
        } catch (_: Exception) {
            null
        }
    }

    fun isClockRollbackDetected(): Boolean {
        val st = readState() ?: return false
        val lastServer = st.optLong("lastTrustedServerEpochMs", 0L)
        if (lastServer <= 0L) return false
        return System.currentTimeMillis() < (lastServer - ROLLBACK_THRESHOLD_MS)
    }

    fun getEstimatedTrustedEpochMs(): Long? {
        val st = readState() ?: return null
        val lastServer = st.optLong("lastTrustedServerEpochMs", 0L)
        val syncElapsed = st.optLong("elapsedRealtimeAtSync", -1L)
        val nowElapsed = SystemClock.elapsedRealtime()
        if (lastServer <= 0L || syncElapsed < 0L || nowElapsed < syncElapsed) return null
        return lastServer + (nowElapsed - syncElapsed)
    }

    fun isOfflineGraceExpired(): Boolean {
        val st = readState() ?: return true
        val lastServer = st.optLong("lastTrustedServerEpochMs", 0L)
        val estNow = getEstimatedTrustedEpochMs() ?: return true
        return (estNow - lastServer) > MAX_OFFLINE_GRACE_MS
    }
}
