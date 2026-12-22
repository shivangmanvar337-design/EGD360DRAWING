package com.egd.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.google.firebase.storage.FirebaseStorage
import java.io.File
import java.security.KeyStore
import java.util.Arrays
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class SecureProAssetDownloader(private val context: Context) {

    companion object {
        private const val KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "egd_drm_vault_aes256_v1"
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

            val privateTmpDir = File(context.filesDir, "egd_drm_staging").apply { mkdirs() }
            val tempFile = File(privateTmpDir, "dl_${System.currentTimeMillis()}.tmp")

            FirebaseStorage.getInstance().reference.child(storagePath).getFile(tempFile)
                .addOnSuccessListener {
                    var plaintext: ByteArray? = null
                    try {
                        plaintext = tempFile.readBytes()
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
                        onComplete(true, "Protected asset encrypted and stored privately.")
                    } catch (_: Exception) {
                        if (targetEncryptedFile.exists()) targetEncryptedFile.delete()
                        onComplete(false, "Encryption failed or insufficient private storage.")
                    } finally {
                        if (plaintext != null) Arrays.fill(plaintext, 0.toByte())
                        if (tempFile.exists()) tempFile.delete()
                    }
                }
                .addOnFailureListener {
                    if (tempFile.exists()) tempFile.delete()
                    onComplete(false, "Protected download denied or network interrupted.")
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
