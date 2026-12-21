package com.egd.app

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.provider.Settings
import org.json.JSONObject

/**
 * Hardware-backed device identity helper for EGD Pro one-device binding.
 * Combines Settings.Secure.ANDROID_ID (informational signal — never claimed unspoofable alone),
 * device manufacturer/model metadata, and Android Keystore non-exportable ECDSA P-256 keys
 * from DrmDeviceIdentityManager for backend challenge-response verification.
 */
class DeviceIdHelper(private val context: Context) {

    private val keystoreIdentity = DrmDeviceIdentityManager(context)

    @SuppressLint("HardwareIds")
    fun getAndroidIdSignal(): String {
        return try {
            Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID).orEmpty()
        } catch (_: Exception) {
            ""
        }
    }

    fun getDeviceId(): String {
        val inst = keystoreIdentity.getOrCreateInstallationId()
        val aid = getAndroidIdSignal()
        return if (aid.isNotBlank()) "${inst}_${aid.take(12)}" else inst
    }

    fun getDeviceModel(): String {
        val mfg = Build.MANUFACTURER?.trim().orEmpty()
        val model = Build.MODEL?.trim().orEmpty()
        return if (model.startsWith(mfg, ignoreCase = true)) model else "$mfg $model".trim()
    }

    fun getPublicKeySpkiBase64(): String = keystoreIdentity.getPublicKeySpkiBase64()

    fun signChallenge(challenge: String): String = keystoreIdentity.signChallenge(challenge)

    fun toProofPayload(challenge: String = ""): JSONObject {
        return JSONObject().apply {
            put("deviceId", getDeviceId())
            put("androidIdSignal", getAndroidIdSignal())
            put("deviceModel", getDeviceModel())
            put("publicKeySpki", getPublicKeySpkiBase64())
            if (challenge.isNotBlank()) {
                put("challenge", challenge)
                put("signature", signChallenge(challenge))
            }
        }
    }
}
