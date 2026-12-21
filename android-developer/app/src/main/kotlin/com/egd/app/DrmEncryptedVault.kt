package com.egd.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import java.util.Arrays
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Private encrypted offline vault for EGD protected content.
 * - Uses Android Keystore non-exportable AES-256-GCM key.
 * - Stores encrypted payloads ONLY inside app-private filesDir/egd_drm_vault/.
 * - Never writes plaintext files to Downloads, Documents, Pictures, or external storage.
 * - Enforces offline license expiry and clock-rollback detection before decrypting in memory.
 */
class DrmEncryptedVault(private val context: Context) {

    companion object {
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val VAULT_KEY_ALIAS = "egd_drm_vault_aes256_v1"
        private const val GCM_TAG_BITS = 128
        private const val GCM_IV_BYTES = 12
        private const val CLOCK_ROLLBACK_GRACE_MS = 5 * 60 * 1000L
        private const val PREFS_NAME = "egd_drm_vault_meta"
        private const val KEY_HIGH_WATER_MS = "high_water_server_ms"
    }

    private val vaultDir: File = File(context.filesDir, "egd_drm_vault").apply { mkdirs() }
    private val metaPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun getOrCreateMasterKey(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = ks.getKey(VAULT_KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            VAULT_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        kg.init(spec)
        return kg.generateKey()
    }

    private fun safeId(contentId: String): String {
        return contentId.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(96).ifBlank { "asset" }
    }

    fun updateServerClockHighWater(serverNowMs: Long) {
        if (serverNowMs <= 0L) return
        val prev = metaPrefs.getLong(KEY_HIGH_WATER_MS, 0L)
        if (serverNowMs > prev) {
            metaPrefs.edit().putLong(KEY_HIGH_WATER_MS, serverNowMs).apply()
        }
    }

    fun isClockRollbackDetected(): Boolean {
        val highWater = metaPrefs.getLong(KEY_HIGH_WATER_MS, 0L)
        if (highWater <= 0L) return false
        return (System.currentTimeMillis() + CLOCK_ROLLBACK_GRACE_MS) < highWater
    }

    /**
     * Encrypts plaintext bytes with AES-256-GCM and stores them in app-private storage.
     */
    fun storeEncryptedAsset(
        contentId: String,
        mimeType: String,
        plaintext: ByteArray,
        offlineValidUntilMs: Long,
        serverNowMs: Long
    ): Boolean {
        return try {
            updateServerClockHighWater(serverNowMs)
            val key = getOrCreateMasterKey()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, key)
            val iv = cipher.iv
            val ciphertext = cipher.doFinal(plaintext)

            val id = safeId(contentId)
            val blobFile = File(vaultDir, "$id.egdvault")
            blobFile.outputStream().use { out ->
                out.write(iv.size)
                out.write(iv)
                out.write(ciphertext)
            }

            val meta = JSONObject().apply {
                put("contentId", contentId)
                put("mimeType", mimeType)
                put("offlineValidUntilMs", offlineValidUntilMs)
                put("storedAtMs", System.currentTimeMillis())
            }
            metaPrefs.edit().putString("meta_$id", meta.toString()).apply()
            true
        } catch (_: Exception) {
            false
        } finally {
            Arrays.fill(plaintext, 0.toByte())
        }
    }

    /**
     * Validates offline license expiry & clock integrity, then decrypts strictly in memory.
     * Returns null if expired, tampered, or missing.
     */
    fun decryptAssetToBase64(contentId: String): Pair<String, String>? {
        val id = safeId(contentId)
        val metaRaw = metaPrefs.getString("meta_$id", null) ?: return null
        val blobFile = File(vaultDir, "$id.egdvault")
        if (!blobFile.exists()) return null

        val meta = try { JSONObject(metaRaw) } catch (_: Exception) { return null }
        val validUntil = meta.optLong("offlineValidUntilMs", 0L)
        val mimeType = meta.optString("mimeType", "application/pdf")

        if (isClockRollbackDetected() || System.currentTimeMillis() > validUntil) {
            deleteAsset(contentId)
            return null
        }

        var decrypted: ByteArray? = null
        return try {
            val raw = blobFile.readBytes()
            if (raw.size < 1 + GCM_IV_BYTES + 16) return null
            val ivLen = raw[0].toInt() and 0xFF
            if (ivLen != GCM_IV_BYTES) return null
            val iv = raw.copyOfRange(1, 1 + ivLen)
            val ciphertext = raw.copyOfRange(1 + ivLen, raw.size)

            val key = getOrCreateMasterKey()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
            decrypted = cipher.doFinal(ciphertext)
            val b64 = Base64.encodeToString(decrypted, Base64.NO_WRAP)
            Pair(mimeType, b64)
        } catch (_: Exception) {
            null
        } finally {
            if (decrypted != null) Arrays.fill(decrypted, 0.toByte())
        }
    }

    fun deleteAsset(contentId: String) {
        val id = safeId(contentId)
        val blobFile = File(vaultDir, "$id.egdvault")
        try {
            if (blobFile.exists()) {
                // Overwrite with random bytes before deleting
                val len = blobFile.length().toInt().coerceAtMost(262144)
                if (len > 0) {
                    val noise = ByteArray(len)
                    SecureRandom().nextBytes(noise)
                    blobFile.writeBytes(noise)
                }
                blobFile.delete()
            }
        } catch (_: Exception) {}
        metaPrefs.edit().remove("meta_$id").apply()
    }

    fun purgeExpiredAssets() {
        val now = System.currentTimeMillis()
        val all = metaPrefs.all
        val editor = metaPrefs.edit()
        for ((k, v) in all) {
            if (!k.startsWith("meta_")) continue
            val obj = try { JSONObject(v.toString()) } catch (_: Exception) { null }
            val exp = obj?.optLong("offlineValidUntilMs", 0L) ?: 0L
            if (isClockRollbackDetected() || now > exp) {
                val id = k.removePrefix("meta_")
                File(vaultDir, "$id.egdvault").delete()
                editor.remove(k)
            }
        }
        editor.apply()
    }

    fun saveAssetTitle(contentId: String, title: String) {
        val id = safeId(contentId)
        metaPrefs.edit().putString("title_$id", title.ifBlank { contentId }).apply()
    }

    fun listSavedAssetsJson(): String {
        val arr = org.json.JSONArray()
        val now = System.currentTimeMillis()
        for ((k, v) in metaPrefs.all) {
            if (!k.startsWith("meta_")) continue
            val obj = try { JSONObject(v.toString()) } catch (_: Exception) { continue }
            val exp = obj.optLong("offlineValidUntilMs", 0L)
            if (isClockRollbackDetected() || now > exp) continue
            val cid = obj.optString("contentId", "")
            val id = safeId(cid)
            if (!File(vaultDir, "$id.egdvault").exists()) continue
            val title = metaPrefs.getString("title_$id", cid) ?: cid
            obj.put("title", title)
            arr.put(obj)
        }
        return arr.toString()
    }
}
