package com.egd360.app

import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import java.util.concurrent.atomic.AtomicBoolean

data class BiometricCapability(
    val hardwareAvailable: Boolean,
    val biometricEnrolled: Boolean,
    val deviceCredentialAvailable: Boolean,
    val statusCode: String,
    val statusLabel: String
)

data class AuthOutcome(
    val success: Boolean,
    val errorCode: String,
    val message: String
)

/**
 * Reusable Android Biometric & Device Credential Authentication Service.
 * Supports Fingerprint, Face, and Device PIN/Pattern/Password with strict anti-concurrency
 * and complete BiometricPrompt error mapping.
 */
class BiometricAuthManager(private val activity: FragmentActivity) {
    private val authInProgress = AtomicBoolean(false)

    fun isAuthInProgress(): Boolean = authInProgress.get()

    fun getCapability(): BiometricCapability {
        val bm = BiometricManager.from(activity)
        val kg = activity.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val deviceSecure = kg?.isDeviceSecure == true

        val bioMask = Authenticators.BIOMETRIC_STRONG or Authenticators.BIOMETRIC_WEAK
        val bioResult = bm.canAuthenticate(bioMask)

        return when (bioResult) {
            BiometricManager.BIOMETRIC_SUCCESS -> BiometricCapability(
                hardwareAvailable = true,
                biometricEnrolled = true,
                deviceCredentialAvailable = deviceSecure,
                statusCode = "AVAILABLE",
                statusLabel = "Available (Fingerprint / Face Enrolled)"
            )
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> BiometricCapability(
                hardwareAvailable = true,
                biometricEnrolled = false,
                deviceCredentialAvailable = deviceSecure,
                statusCode = "NOT_ENROLLED",
                statusLabel = if (deviceSecure) "Not Enrolled (Device PIN Available)" else "Not Enrolled"
            )
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE,
            BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE,
            BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED -> BiometricCapability(
                hardwareAvailable = false,
                biometricEnrolled = false,
                deviceCredentialAvailable = deviceSecure,
                statusCode = if (deviceSecure) "DEVICE_CREDENTIAL_ONLY" else "NOT_SUPPORTED",
                statusLabel = if (deviceSecure) "Device PIN / Pattern Only" else "Not Supported"
            )
            else -> BiometricCapability(
                hardwareAvailable = false,
                biometricEnrolled = false,
                deviceCredentialAvailable = deviceSecure,
                statusCode = "NOT_SUPPORTED",
                statusLabel = "Not Supported"
            )
        }
    }

    fun authenticate(
        mode: String,
        title: String = "Unlock EGD Drafting Studio",
        subtitle: String = "Authenticate to securely access your EGD account",
        onResult: (AuthOutcome) -> Unit
    ) {
        if (!authInProgress.compareAndSet(false, true)) {
            onResult(AuthOutcome(false, "authInProgress", "Authentication is already in progress."))
            return
        }

        val cap = getCapability()
        // Validate actual platform support before launching prompt
        if (mode == SecuritySettings.MODE_BIOMETRIC_ONLY) {
            if (!cap.hardwareAvailable) {
                authInProgress.set(false)
                onResult(AuthOutcome(false, "noBiometricHardware", "Biometric authentication is not supported on this device."))
                return
            }
            if (!cap.biometricEnrolled) {
                authInProgress.set(false)
                onResult(AuthOutcome(false, "noBiometricsEnrolled", "Please register your fingerprint or face in Android Settings."))
                return
            }
        } else if (mode == SecuritySettings.MODE_DEVICE_CREDENTIAL) {
            if (!cap.deviceCredentialAvailable) {
                authInProgress.set(false)
                onResult(AuthOutcome(false, "unsupportedError", "Please set a Screen Lock PIN, Pattern, or Password in Android Settings."))
                return
            }
        } else {
            // BIOMETRIC_AND_DEVICE fallback mode
            if (!cap.biometricEnrolled && !cap.deviceCredentialAvailable) {
                authInProgress.set(false)
                val msg = if (cap.hardwareAvailable) {
                    "Please register your fingerprint, face, or device PIN in Android Settings."
                } else {
                    "Biometric authentication is not supported on this device."
                }
                onResult(AuthOutcome(false, if (cap.hardwareAvailable) "noBiometricsEnrolled" else "noBiometricHardware", msg))
                return
            }
        }

        val executor = ContextCompat.getMainExecutor(activity)
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                super.onAuthenticationSucceeded(result)
                authInProgress.set(false)
                onResult(AuthOutcome(true, "OK", "Authentication successful."))
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                super.onAuthenticationError(errorCode, errString)
                authInProgress.set(false)
                val (code, friendly) = mapError(errorCode, errString.toString())
                onResult(AuthOutcome(false, code, friendly))
            }

            override fun onAuthenticationFailed() {
                super.onAuthenticationFailed()
                // Soft failure (e.g., unrecognized finger): keep prompt open so user can retry
            }
        }

        try {
            val prompt = BiometricPrompt(activity, executor, callback)
            val builder = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)

            when (mode) {
                SecuritySettings.MODE_BIOMETRIC_ONLY -> {
                    builder
                        .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.BIOMETRIC_WEAK)
                        .setNegativeButtonText("Cancel")
                }
                SecuritySettings.MODE_DEVICE_CREDENTIAL -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        builder.setAllowedAuthenticators(Authenticators.DEVICE_CREDENTIAL)
                    } else {
                        @Suppress("DEPRECATION")
                        builder.setDeviceCredentialAllowed(true)
                    }
                }
                else -> {
                    // MODE_BIOMETRIC_AND_DEVICE
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        builder.setAllowedAuthenticators(
                            Authenticators.BIOMETRIC_STRONG or
                                Authenticators.BIOMETRIC_WEAK or
                                Authenticators.DEVICE_CREDENTIAL
                        )
                    } else if (cap.deviceCredentialAvailable) {
                        @Suppress("DEPRECATION")
                        builder.setDeviceCredentialAllowed(true)
                    } else {
                        builder
                            .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.BIOMETRIC_WEAK)
                            .setNegativeButtonText("Cancel")
                    }
                }
            }

            prompt.authenticate(builder.build())
        } catch (e: Exception) {
            authInProgress.set(false)
            onResult(AuthOutcome(false, "deviceError", "Authentication unavailable: ${e.localizedMessage ?: "Device error"}"))
        }
    }

    private fun mapError(errorCode: Int, raw: String): Pair<String, String> = when (errorCode) {
        BiometricPrompt.ERROR_HW_NOT_PRESENT,
        BiometricPrompt.ERROR_HW_UNAVAILABLE ->
            "noBiometricHardware" to "Biometric authentication is not supported on this device."
        BiometricPrompt.ERROR_NO_BIOMETRICS ->
            "noBiometricsEnrolled" to "Please register your fingerprint or face in Android Settings."
        BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL ->
            "unsupportedError" to "Please set up a device PIN, pattern, or password in Android Settings."
        BiometricPrompt.ERROR_LOCKOUT ->
            "temporaryLockout" to "Biometric authentication is temporarily locked. Try again later."
        BiometricPrompt.ERROR_LOCKOUT_PERMANENT ->
            "biometricLockout" to "Biometric authentication is locked due to too many attempts. Unlock your device with PIN/Pattern first."
        BiometricPrompt.ERROR_USER_CANCELED,
        BiometricPrompt.ERROR_NEGATIVE_BUTTON ->
            "userCanceled" to "Authentication cancelled."
        BiometricPrompt.ERROR_CANCELED,
        BiometricPrompt.ERROR_TIMEOUT ->
            "systemCanceled" to "Authentication interrupted or timed out. Please try again."
        else ->
            "deviceError" to (raw.ifBlank { "Authentication failed. Please try again." })
    }
}
