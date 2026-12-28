package com.egd.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.google.firebase.storage.FirebaseStorage
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.util.Arrays
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class SecureProAssetDownloader(private val context: Context) {

    companion object {
        private const val KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "egd_drm_vault_aes256_v1"
        private val downloadExecutor = Executors.newSingleThreadExecutor()
    }

    private val proAccessManager = ProAccessManager(context)

    private fun getOrCreateVaultKey(): SecretKey {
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

    private fun encryptBytesToTarget(plaintext: ByteArray, targetEncryptedFile: File): Pair<Boolean, String> {
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateVaultKey())
            val iv = cipher.iv
            val ciphertext = cipher.doFinal(plaintext)

            targetEncryptedFile.parentFile?.mkdirs()
            targetEncryptedFile.outputStream().use { out ->
                out.write(iv.size)
                out.write(iv)
                out.write(ciphertext)
            }
            true to "Protected asset encrypted and stored privately."
        } catch (_: Exception) {
            if (targetEncryptedFile.exists()) targetEncryptedFile.delete()
            false to "Encryption failed or insufficient private storage."
        } finally {
            Arrays.fill(plaintext, 0.toByte())
        }
    }

    fun downloadAndEncryptProAsset(
        storagePath: String,
        targetEncryptedFile: File,
        onComplete: (Boolean, String) -> Unit
    ) {
        proAccessManager.verifyProAccessOnThisDevice("CHAPTER", storagePath) { res ->
            if (!res.allowed) {
                onComplete(false, "Pro authorization required to download protected asset.")
                return@verifyProAccessOnThisDevice
            }

            val clean = storagePath.trim()
            // Direct HTTPS download supports Cloudinary, legacy Firebase Storage URLs, and GitHub Releases.
            if (clean.startsWith("https://", ignoreCase = true) || clean.startsWith("http://", ignoreCase = true)) {
                downloadExecutor.execute {
                    var conn: HttpURLConnection? = null
                    try {
                        conn = (URL(clean).openConnection() as HttpURLConnection).apply {
                            connectTimeout = 15000
                            readTimeout = 30000
                            instanceFollowRedirects = true
                        }
                        val bytes = conn.inputStream.use { it.readBytes() }
                        if (bytes.isEmpty()) {
                            onComplete(false, "Downloaded file was empty.")
                            return@execute
                        }
                        val result = encryptBytesToTarget(bytes, targetEncryptedFile)
                        onComplete(result.first, result.second)
                    } catch (_: Exception) {
                        onComplete(false, "Protected download failed or network interrupted.")
                    } finally {
                        try { conn?.disconnect() } catch (_: Exception) {}
                    }
                }
                return@verifyProAccessOnThisDevice
            }

            // Read-only legacy fallback for old relative Firebase Storage object paths (never uploads).
            val privateTmpDir = File(context.filesDir, "egd_drm_staging").apply { mkdirs() }
            val tempFile = File(privateTmpDir, "dl_${System.currentTimeMillis()}.tmp")

            try {
                FirebaseStorage.getInstance().reference.child(clean).getFile(tempFile)
                    .addOnSuccessListener {
                        try {
                            val plaintext = tempFile.readBytes()
                            val result = encryptBytesToTarget(plaintext, targetEncryptedFile)
                            onComplete(result.first, result.second)
                        } catch (_: Exception) {
                            if (targetEncryptedFile.exists()) targetEncryptedFile.delete()
                            onComplete(false, "Encryption failed or insufficient private storage.")
                        } finally {
                            if (tempFile.exists()) tempFile.delete()
                        }
                    }
                    .addOnFailureListener {
                        if (tempFile.exists()) tempFile.delete()
                        onComplete(false, "Protected download denied or network interrupted.")
                    }
            } catch (_: Exception) {
                if (tempFile.exists()) tempFile.delete()
                onComplete(false, "Legacy storage file unavailable.")
            }
        }
    }

    fun decryptEncryptedFileToMemory(encryptedFile: File): ByteArray? {
        if (!encryptedFile.exists()) return null
        return try {
            val raw = encryptedFile.readBytes()
            val ivLen = raw[0].toInt() and 0xFF
            val iv = raw.copyOfRange(1, 1 + ivLen)
            val ct = raw.copyOfRange(1 + ivLen, raw.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateVaultKey(), GCMParameterSpec(128, iv))
            cipher.doFinal(ct)
        } catch (_: Exception) {
            null
        }
    }
}
