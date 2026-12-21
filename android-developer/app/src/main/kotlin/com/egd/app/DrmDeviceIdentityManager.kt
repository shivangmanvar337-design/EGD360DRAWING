package com.egd.app

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.util.UUID

/**
 * Hardware-backed device identity manager using Android Keystore ECDSA P-256 keys.
 * The private key is non-exportable and bound to the device/installation; only the
 * public key (SPKI) and installationId are transmitted to the EGD Cloudflare backend.
 */
class DrmDeviceIdentityManager(private val context: Context) {

    companion object {
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "egd_drm_device_ec_v1"
        private const val PREFS_NAME = "egd_drm_identity_prefs"
        private const val KEY_INSTALLATION_ID = "installation_id"
    }

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getOrCreateInstallationId(): String {
        val existing = prefs.getString(KEY_INSTALLATION_ID, null)
        if (!existing.isNullOrBlank()) return existing
        val created = "egd_inst_" + UUID.randomUUID().toString().replace("-", "")
        prefs.edit().putString(KEY_INSTALLATION_ID, created).apply()
        return created
    }

    private fun ensureKeyPair() {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        if (ks.containsAlias(KEY_ALIAS)) return

        val kpg = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
        )
            .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
            .setDigests(KeyProperties.DIGEST_SHA256)
            .build()
        kpg.initialize(spec)
        kpg.generateKeyPair()
    }

    fun getPublicKeySpkiBase64(): String {
        return try {
            ensureKeyPair()
            val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
            val cert = ks.getCertificate(KEY_ALIAS)
            val encoded = cert?.publicKey?.encoded ?: return ""
            Base64.encodeToString(encoded, Base64.NO_WRAP)
        } catch (_: Exception) {
            ""
        }
    }

    fun signChallenge(challenge: String): String {
        return try {
            ensureKeyPair()
            val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
            val entry = ks.getEntry(KEY_ALIAS, null) as? KeyStore.PrivateKeyEntry ?: return ""
            val sig = Signature.getInstance("SHA256withECDSA")
            sig.initSign(entry.privateKey)
            sig.update(challenge.toByteArray(Charsets.UTF_8))
            Base64.encodeToString(sig.sign(), Base64.NO_WRAP)
        } catch (_: Exception) {
            ""
        }
    }

    fun getDeviceModelLabel(): String {
        val mfg = Build.MANUFACTURER?.trim().orEmpty()
        val model = Build.MODEL?.trim().orEmpty()
        return if (model.startsWith(mfg, ignoreCase = true)) model else "$mfg $model".trim()
    }
}
