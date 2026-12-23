package com.egd.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.firebase.auth.FirebaseAuth
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Student Pro Activation screen for EGD PRO — ₹20 / 6 Months (180 Days).
 * - Calls trusted backend for WhatsApp Admin link (never hardcodes Admin WhatsApp number).
 * - Redeems UID-assigned activation codes strictly via trusted backend (never accepts random/local codes).
 * - Protected with FLAG_SECURE.
 */
class ProActivationActivity : AppCompatActivity() {

    companion object {
        private const val WORKER_BASE = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev"
    }

    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var deviceHelper: DeviceIdHelper
    private var isSubmitting = false

    private lateinit var codeInput: EditText
    private lateinit var activateBtn: Button
    private lateinit var whatsappBtn: Button
    private lateinit var progressBar: ProgressBar
    private lateinit var statusText: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DrmSecurityManager.protectActivity(this)
        setContentView(R.layout.activity_pro_activation)

        deviceHelper = DeviceIdHelper(this)
        codeInput = findViewById(R.id.etProActivationCode)
        activateBtn = findViewById(R.id.btnActivatePro)
        whatsappBtn = findViewById(R.id.btnGetProWhatsApp)
        progressBar = findViewById(R.id.proActivationProgress)
        statusText = findViewById(R.id.tvProStatus)

        findViewById<Button>(R.id.btnCloseProScreen).setOnClickListener { finish() }
        whatsappBtn.setOnClickListener { openAdminWhatsAppRequest() }
        activateBtn.setOnClickListener { submitActivationCode() }
    }

    override fun onResume() {
        super.onResume()
        DrmSecurityManager.protectActivity(this)
    }

    private fun setLoading(loading: Boolean, message: String = "") {
        runOnUiThread {
            isSubmitting = loading
            progressBar.visibility = if (loading) View.VISIBLE else View.GONE
            activateBtn.isEnabled = !loading
            whatsappBtn.isEnabled = !loading
            if (message.isNotBlank()) statusText.text = message
        }
    }

    private fun openAdminWhatsAppRequest() {
        if (isSubmitting) return
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
            Toast.makeText(this, "Please sign in first.", Toast.LENGTH_SHORT).show()
            return
        }
        setLoading(true, "Preparing Admin WhatsApp request…")
        user.getIdToken(false).addOnSuccessListener { tokenRes ->
            val idToken = tokenRes.token.orEmpty()
            executor.execute {
                try {
                    val conn = (URL("$WORKER_BASE/api/pro/whatsapp-link").openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 12000
                        readTimeout = 15000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json")
                        setRequestProperty("Authorization", "Bearer $idToken")
                        setRequestProperty("X-EGD-App-Channel", "student")
                    }
                    val payload = JSONObject().apply {
                        put("language", "en")
                        put("phoneModel", deviceHelper.getDeviceModel())
                    }
                    conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
                    val code = conn.responseCode
                    val raw = (if (code in 200..299) conn.inputStream else conn.errorStream)
                        ?.bufferedReader()?.use { it.readText() }.orEmpty()
                    conn.disconnect()

                    val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                    val waUrl = json.optString("whatsappUrl", "")
                    val webUrl = json.optString("whatsappWebUrl", "")

                    runOnUiThread {
                        setLoading(false)
                        if (code in 200..299 && waUrl.isNotBlank()) {
                            statusText.text = "Send the WhatsApp message to Admin, complete ₹20 UPI payment, and enter your assigned Pro code below."
                            try {
                                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(waUrl)))
                            } catch (_: Exception) {
                                if (webUrl.isNotBlank()) {
                                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(webUrl)))
                                }
                            }
                        } else {
                            statusText.text = json.optString("error", "Unable to open WhatsApp right now. Please try again.")
                        }
                    }
                } catch (_: Exception) {
                    setLoading(false, "Unable to connect right now. Please check your internet connection.")
                }
            }
        }.addOnFailureListener {
            setLoading(false, "Unable to verify login session.")
        }
    }

    private fun submitActivationCode() {
        if (isSubmitting) return
        val normalized = codeInput.text.toString().trim().uppercase().replace("\\s+".toRegex(), "")
        codeInput.setText(normalized)
        if (normalized.isBlank()) {
            statusText.text = "Invalid activation code. Please check your code and try again."
            return
        }

        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
            statusText.text = "Please sign in to activate Pro."
            return
        }

        setLoading(true, "Verifying activation code with server…")
        user.getIdToken(false).addOnSuccessListener { tokenRes ->
            val idToken = tokenRes.token.orEmpty()
            executor.execute {
                try {
                    val conn = (URL("$WORKER_BASE/api/pro/redeem-code").openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 15000
                        readTimeout = 20000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json")
                        setRequestProperty("Authorization", "Bearer $idToken")
                        setRequestProperty("X-EGD-App-Channel", "student")
                    }
                    val payload = JSONObject().apply {
                        put("code", normalized)
                        put("deviceId", deviceHelper.getDeviceId())
                        put("deviceModel", deviceHelper.getDeviceModel())
                        put("publicKeySpki", deviceHelper.getPublicKeySpkiBase64())
                        put("studentName", user.displayName ?: "Registered Student")
                        put("policyAccepted", true)
                        put("policyVersion", "v4.6.0-2026-12")
                        put("policyAcceptedAtMs", System.currentTimeMillis())
                    }
                    conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }

                    val status = conn.responseCode
                    val raw = (if (status in 200..299) conn.inputStream else conn.errorStream)
                        ?.bufferedReader()?.use { it.readText() }.orEmpty()
                    conn.disconnect()

                    val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                    runOnUiThread {
                        setLoading(false)
                        if (status in 200..299 && json.optBoolean("ok", false)) {
                            val okMsg = json.optString(
                                "message",
                                "Congratulations! EGD Pro is activated for 6 months. All Chapters, GTU Papers and PYQ Interactive Sheet Solutions are now unlocked."
                            )
                            val receiptNo = json.optJSONObject("receipt")?.optString("receiptNumber", "").orEmpty()
                            if (receiptNo.isNotBlank()) {
                                ReceiptDownloadManager(this).downloadReceiptPdf(receiptNo, idToken)
                            }
                            statusText.text = okMsg
                            Toast.makeText(this, okMsg, Toast.LENGTH_LONG).show()
                            setResult(RESULT_OK)
                            finish()
                        } else {
                            statusText.text = json.optString("error", "Invalid activation code. Please check your code and try again.")
                        }
                    }
                } catch (_: Exception) {
                    setLoading(false, "Unable to verify activation right now. Please connect to the internet and try again.")
                }
            }
        }.addOnFailureListener {
            setLoading(false, "Unable to verify activation right now. Please connect to the internet and try again.")
        }
    }
}
