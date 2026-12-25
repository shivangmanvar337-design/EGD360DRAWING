package com.egd.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.CheckBox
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
 * - Immediately checks trusted backend /api/pro/status: if Pro is already active,
 *   NEVER shows the Pro Code entry form again.
 * - Redeems UID-assigned activation codes via trusted backend, downloads official
 *   Payment Receipt PDF into Download/EGD Drafting Studio/Receipts/, and confirms email delivery.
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
    private lateinit var termsCheckbox: CheckBox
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
        termsCheckbox = findViewById(R.id.cbAcceptMultiDeviceTerms)
        whatsappBtn.isEnabled = false
        activateBtn.isEnabled = false
        whatsappBtn.alpha = 0.45f
        activateBtn.alpha = 0.45f
        termsCheckbox.setOnCheckedChangeListener { _, isChecked ->
            whatsappBtn.isEnabled = isChecked
            activateBtn.isEnabled = isChecked
            whatsappBtn.alpha = if (isChecked) 1.0f else 0.45f
            activateBtn.alpha = if (isChecked) 1.0f else 0.45f
        }
        progressBar = findViewById(R.id.proActivationProgress)
        statusText = findViewById(R.id.tvProStatus)

        findViewById<Button>(R.id.btnCloseProScreen).setOnClickListener { finish() }
        whatsappBtn.setOnClickListener { openAdminWhatsAppRequest() }
        activateBtn.setOnClickListener { submitActivationCode() }

        // Hide code-entry inputs until server confirms user is NOT already Pro
        setCodeEntryVisible(false)
        verifyIfAlreadyPro()
    }

    override fun onResume() {
        super.onResume()
        DrmSecurityManager.protectActivity(this)
    }

    private fun setCodeEntryVisible(visible: Boolean) {
        val v = if (visible) View.VISIBLE else View.GONE
        codeInput.visibility = v
        activateBtn.visibility = v
        whatsappBtn.visibility = v
    }

    private fun verifyIfAlreadyPro() {
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
            setCodeEntryVisible(true)
            statusText.text = "Please sign in to activate EGD Drafting Studio Pro."
            return
        }
        setLoading(true, "Checking your Pro account status…")
        user.getIdToken(false).addOnSuccessListener { tokenRes ->
            val idToken = tokenRes.token.orEmpty()
            executor.execute {
                try {
                    val conn = (URL("$WORKER_BASE/api/pro/status").openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 10000
                        readTimeout = 12000
                        setRequestProperty("Authorization", "Bearer $idToken")
                        setRequestProperty("X-EGD-Device-Id", deviceHelper.getDeviceId())
                        setRequestProperty("X-EGD-App-Channel", "student")
                    }
                    val code = conn.responseCode
                    val raw = (if (code in 200..299) conn.inputStream else conn.errorStream)
                        ?.bufferedReader()?.use { it.readText() }.orEmpty()
                    conn.disconnect()

                    val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                    val alreadyPro = code in 200..299 && json.optBoolean("isPro", false)
                    val expiry = json.optString("proExpiry", "").take(10)

                    runOnUiThread {
                        setLoading(false)
                        if (alreadyPro) {
                            setCodeEntryVisible(false)
                            val expNote = if (expiry.isNotBlank()) " (Valid until $expiry)" else ""
                            statusText.text = "✅ EGD Drafting Studio Pro is already active on your account$expNote.\n\nYou do not need to enter a Pro code again. View or download your payment receipt anytime from My Profile → Payment Receipts."
                            Toast.makeText(this, "Pro Version is already active!", Toast.LENGTH_SHORT).show()
                        } else {
                            setCodeEntryVisible(true)
                            statusText.text = "Enter your assigned Student Pro Code below to activate EGD Drafting Studio Pro (₹20 / 6 Months)."
                        }
                    }
                } catch (_: Exception) {
                    runOnUiThread {
                        setLoading(false)
                        setCodeEntryVisible(true)
                    }
                }
            }
        }.addOnFailureListener {
            setLoading(false)
            setCodeEntryVisible(true)
        }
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

        setLoading(true, "Verifying activation code & generating official receipt…")
        user.getIdToken(false).addOnSuccessListener { tokenRes ->
            val idToken = tokenRes.token.orEmpty()
            executor.execute {
                try {
                    val conn = (URL("$WORKER_BASE/api/pro/redeem-code").openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 15000
                        readTimeout = 25000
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
                        put("registeredEmail", user.email ?: "")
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
                    if (status in 200..299 && json.optBoolean("ok", false)) {
                        val receiptObj = json.optJSONObject("receipt")
                        val receiptNo = receiptObj?.optString("receiptNumber", "").orEmpty()
                        val emailStatus = receiptObj?.optString("emailDeliveryStatus", "").orEmpty()

                        if (receiptNo.isNotBlank()) {
                            runOnUiThread {
                                setCodeEntryVisible(false)
                                statusText.text = "✅ Pro Activated! Downloading your official receipt PDF ($receiptNo)…"
                            }
                            // Download receipt PDF synchronously on background thread BEFORE closing activity
                            ReceiptDownloadManager(this).downloadReceiptPdf(receiptNo, idToken)
                            try { Thread.sleep(1600) } catch (_: Exception) {}
                        }

                        runOnUiThread {
                            setLoading(false)
                            setCodeEntryVisible(false)
                            val emailNote = if (emailStatus.equals("SENT", ignoreCase = true)) {
                                " Receipt PDF saved to Downloads & emailed to ${user.email ?: "your email"}."
                            } else if (receiptNo.isNotBlank()) {
                                " Receipt PDF saved to Downloads (check My Profile → Payment Receipts to resend email anytime)."
                            } else ""
                            val okMsg = json.optString("message", "EGD Pro Activated!") + emailNote
                            statusText.text = okMsg
                            Toast.makeText(this, okMsg, Toast.LENGTH_LONG).show()
                            setResult(RESULT_OK)
                            finish()
                        }
                    } else {
                        runOnUiThread {
                            setLoading(false)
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
