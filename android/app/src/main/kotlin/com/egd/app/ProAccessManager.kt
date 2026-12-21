package com.egd.app

import android.content.Context
import com.google.firebase.auth.FirebaseAuth
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Enforces the EGD Pro (₹20 / 180 Days) access check strictly for
 * Interactive Sheet Step-by-Step Solutions ONLY (All Chapters, GTU Papers, PYQ, AI Interactive).
 * NEVER blocks Free GTU Papers, Chapter Questions, PYQ Questions, Text Solutions, Theory, or AI text answers.
 */
class ProAccessManager(private val context: Context) {

    companion object {
        const val PRO_PRICE_INR = 20
        const val PRO_DURATION_DAYS = 180
        private const val WORKER_BASE = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev"
    }

    data class ProAccessResult(
        val allowed: Boolean,
        val code: String,
        val message: String
    )

    private val executor = Executors.newSingleThreadExecutor()
    private val deviceHelper = DeviceIdHelper(context)

    fun verifyProAccessOnThisDevice(
        sourceType: String,
        questionId: String,
        callback: (ProAccessResult) -> Unit
    ) {
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
            callback(ProAccessResult(false, "AUTH_REQUIRED", "Please log in to your account to access Pro Interactive Sheets."))
            return
        }

        user.getIdToken(false).addOnSuccessListener { tokenRes ->
            val idToken = tokenRes.token.orEmpty()
            if (idToken.isBlank()) {
                callback(ProAccessResult(false, "AUTH_REQUIRED", "Unable to verify login session. Please try again."))
                return@addOnSuccessListener
            }

            executor.execute {
                try {
                    val conn = (URL("$WORKER_BASE/api/pro/authorize-interactive").openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 12000
                        readTimeout = 15000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json")
                        setRequestProperty("Authorization", "Bearer $idToken")
                        setRequestProperty("X-EGD-App-Channel", "student")
                    }
                    val body = JSONObject().apply {
                        put("contentFormat", "INTERACTIVE_SHEET")
                        put("sourceType", sourceType.uppercase())
                        put("questionId", questionId)
                        put("platform", "android")
                        put("deviceId", deviceHelper.getDeviceId())
                        put("deviceModel", deviceHelper.getDeviceModel())
                        put("publicKeySpki", deviceHelper.getPublicKeySpkiBase64())
                    }
                    conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }

                    val status = conn.responseCode
                    val stream = if (status in 200..299) conn.inputStream else conn.errorStream
                    val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                    conn.disconnect()

                    val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                    if (status in 200..299 && json.optBoolean("authorized", false)) {
                        callback(ProAccessResult(true, "AUTHORIZED", "Pro Interactive Sheet authorized."))
                    } else {
                        val code = json.optString("code", "PRO_REQUIRED")
                        val err = json.optString("error", "EGD Pro (₹20 / 6 Months) is required for Interactive Sheet Solutions.")
                        callback(ProAccessResult(false, code, err))
                    }
                } catch (_: Exception) {
                    // Fail closed on network failure for new Pro authorization
                    callback(ProAccessResult(false, "NETWORK_ERROR", "Unable to verify Pro access right now. Please connect to the internet and try again."))
                }
            }
        }.addOnFailureListener {
            callback(ProAccessResult(false, "AUTH_ERROR", "Unable to verify login session. Please try again."))
        }
    }
}
