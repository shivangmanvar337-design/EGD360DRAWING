package com.egd.app

import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.firebase.auth.FirebaseAuth
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Developer-only Pro Management Dashboard (strictly com.egd360.app + ADMIN_FIREBASE_UID).
 * Features: Student search by email/UID, UID-assigned Promo Code generation (default 180 days),
 * Copy/Share code, Last 5 masked codes, Reset Device Lock, Revoke Pro, and Legacy Pro Migration (requires typed "RESET").
 */
class DeveloperAdminDashboardActivity : AppCompatActivity() {

    companion object {
        const val ADMIN_FIREBASE_UID = "wndMxxj8LmOGBYkJX7gklU9J9ty1"
        private const val DEV_PACKAGE = "com.egd360.app"
        private const val WORKER_BASE = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev"
    }

    private val executor = Executors.newSingleThreadExecutor()
    private var selectedStudentUid: String = ""
    private var lastGeneratedCode: String = ""

    private lateinit var etStudentUid: EditText
    private lateinit var etDurationDays: EditText
    private lateinit var tvOutput: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DrmSecurityManager.protectActivity(this)
        if (!enforceAdminAccess()) return

        setContentView(R.layout.activity_developer_admin_dashboard)
        etStudentUid = findViewById(R.id.etAdminTargetUid)
        etDurationDays = findViewById(R.id.etAdminDurationDays)
        tvOutput = findViewById(R.id.tvAdminOutput)
        etDurationDays.setText("180")

        findViewById<Button>(R.id.btnAdminGenerateCode).setOnClickListener { generateUidPromoCode() }
        findViewById<Button>(R.id.btnAdminCopyCode).setOnClickListener { copyLastCode() }
        findViewById<Button>(R.id.btnAdminShareCode).setOnClickListener { shareLastCode() }
        findViewById<Button>(R.id.btnAdminRecentCodes).setOnClickListener { loadRecentCodes() }
        findViewById<Button>(R.id.btnAdminResetDevice).setOnClickListener { confirmAndResetDevice() }
        findViewById<Button>(R.id.btnAdminRevokePro).setOnClickListener { confirmAndRevokePro() }
        findViewById<Button>(R.id.btnAdminLegacyScan).setOnClickListener { scanAndConfirmLegacyMigration() }
        findViewById<Button>(R.id.btnAdminClose).setOnClickListener { finish() }
    }

    override fun onResume() {
        super.onResume()
        DrmSecurityManager.protectActivity(this)
        enforceAdminAccess()
    }

    private fun enforceAdminAccess(): Boolean {
        val currentUid = FirebaseAuth.getInstance().currentUser?.uid
        val ok = applicationContext.packageName == DEV_PACKAGE && currentUid == ADMIN_FIREBASE_UID
        if (!ok) {
            Toast.makeText(this, "Unauthorized: Developer authorization required.", Toast.LENGTH_LONG).show()
            finish()
            return false
        }
        return true
    }

    private fun callAdminApi(method: String, path: String, payload: JSONObject?, onResult: (Int, JSONObject) -> Unit) {
        if (!enforceAdminAccess()) return
        val user = FirebaseAuth.getInstance().currentUser ?: return
        user.getIdToken(false).addOnSuccessListener { tokenRes ->
            val token = tokenRes.token.orEmpty()
            executor.execute {
                try {
                    val conn = (URL("$WORKER_BASE$path").openConnection() as HttpURLConnection).apply {
                        requestMethod = method
                        connectTimeout = 15000
                        readTimeout = 20000
                        setRequestProperty("Authorization", "Bearer $token")
                        setRequestProperty("X-EGD-App-Channel", "developer")
                        if (payload != null) {
                            doOutput = true
                            setRequestProperty("Content-Type", "application/json")
                        }
                    }
                    if (payload != null) {
                        conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
                    }
                    val status = conn.responseCode
                    val raw = (if (status in 200..299) conn.inputStream else conn.errorStream)
                        ?.bufferedReader()?.use { it.readText() }.orEmpty()
                    conn.disconnect()
                    val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                    runOnUiThread { onResult(status, json) }
                } catch (e: Exception) {
                    runOnUiThread { tvOutput.text = "Network error: ${e.message}" }
                }
            }
        }
    }

    private fun generateUidPromoCode() {
        val uid = etStudentUid.text.toString().trim()
        val days = etDurationDays.text.toString().trim().toIntOrNull() ?: 180
        if (uid.isBlank()) {
            tvOutput.text = "Enter target student Firebase UID first."
            return
        }
        selectedStudentUid = uid
        val body = JSONObject().apply {
            put("assignedToUid", uid)
            put("durationDays", days)
            put("amountInr", 20)
            put("paymentMethod", "UPI")
            put("paymentVerified", true)
            put("isComplimentary", false)
            put("transactionId", "TXN-UPI-${System.currentTimeMillis()}")
        }
        callAdminApi("POST", "/api/admin/pro/generate-code", body) { status, json ->
            if (status in 200..299 && json.optBoolean("ok", false)) {
                lastGeneratedCode = json.optString("code", "")
                tvOutput.text = "Generated Pro Code (shown once):\n$lastGeneratedCode\nAssigned UID: $uid\nValidity: $days Days (₹20 / 6 Months)"
            } else {
                tvOutput.text = json.optString("error", "Unable to generate activation code.")
            }
        }
    }

    private fun copyLastCode() {
        if (lastGeneratedCode.isBlank()) {
            Toast.makeText(this, "Generate a code first.", Toast.LENGTH_SHORT).show()
            return
        }
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("EGD Pro Code", lastGeneratedCode))
        Toast.makeText(this, "Activation code copied.", Toast.LENGTH_SHORT).show()
    }

    private fun shareLastCode() {
        if (lastGeneratedCode.isBlank()) {
            Toast.makeText(this, "Generate a code first.", Toast.LENGTH_SHORT).show()
            return
        }
        val msg = "EGD Drafting Studio Pro Activation Code (₹20 / 6 Months - 180 Days):\n$lastGeneratedCode\n\nEnter this code in EGD Drafting Studio Student App -> Activate Pro on This Phone."
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, msg)
        }
        startActivity(Intent.createChooser(intent, "Share Pro Activation Code"))
    }

    private fun loadRecentCodes() {
        callAdminApi("GET", "/api/admin/pro/recent-codes", null) { status, json ->
            if (status in 200..299 && json.optBoolean("ok", false)) {
                val arr = json.optJSONArray("codes")
                val sb = StringBuilder("Last 5 Masked Promo Codes:\n")
                if (arr != null && arr.length() > 0) {
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i)
                        sb.append("${i + 1}. ${o.optString("codePreview")} | UID: ${o.optString("assignedToUid")} | Used: ${o.optBoolean("isUsed")}\n")
                    }
                } else {
                    sb.append("No promo codes generated yet.")
                }
                tvOutput.text = sb.toString()
            } else {
                tvOutput.text = json.optString("error", "Unable to load recent codes.")
            }
        }
    }

    private fun confirmAndResetDevice() {
        val uid = etStudentUid.text.toString().trim()
        if (uid.isBlank()) { tvOutput.text = "Enter target student UID."; return }
        val dlg = AlertDialog.Builder(this)
            .setTitle("Confirm Device Lock Reset")
            .setMessage("Clear bound device for UID $uid? This does not grant or extend Pro.")
            .setPositiveButton("Reset Device") { _, _ ->
                val body = JSONObject().apply { put("uid", uid); put("confirmed", true) }
                callAdminApi("POST", "/api/admin/pro/reset-device", body) { status, json ->
                    tvOutput.text = if (status in 200..299 && json.optBoolean("ok")) "Device lock reset for $uid." else json.optString("error", "Reset failed.")
                }
            }
            .setNegativeButton("Cancel", null)
            .create()
        DrmSecurityManager.protectDialog(dlg)
        dlg.show()
    }

    private fun confirmAndRevokePro() {
        val uid = etStudentUid.text.toString().trim()
        if (uid.isBlank()) { tvOutput.text = "Enter target student UID."; return }
        val dlg = AlertDialog.Builder(this)
            .setTitle("Confirm Pro Revocation")
            .setMessage("Revoke Pro Interactive Sheet access for UID $uid? All Free content remains accessible.")
            .setPositiveButton("Revoke Pro") { _, _ ->
                val body = JSONObject().apply { put("uid", uid); put("confirmed", true) }
                callAdminApi("POST", "/api/admin/pro/revoke", body) { status, json ->
                    tvOutput.text = if (status in 200..299 && json.optBoolean("ok")) "Pro revoked for $uid. Free content remains available." else json.optString("error", "Revoke failed.")
                }
            }
            .setNegativeButton("Cancel", null)
            .create()
        DrmSecurityManager.protectDialog(dlg)
        dlg.show()
    }

    private fun scanAndConfirmLegacyMigration() {
        val scanBody = JSONObject().apply { put("action", "scan") }
        callAdminApi("POST", "/api/admin/pro/legacy-migration", scanBody) { status, json ->
            if (status !in 200..299 || !json.optBoolean("ok")) {
                tvOutput.text = json.optString("error", "Legacy scan failed.")
                return@callAdminApi
            }
            val total = json.optInt("totalUniqueUsers", 0)
            val proCnt = json.optInt("legacyIsProCount", 0)
            val premCnt = json.optInt("legacyIsPremiumCount", 0)

            val input = EditText(this).apply {
                hint = "Type RESET to confirm"
                inputType = InputType.TYPE_CLASS_TEXT
            }
            val dlg = AlertDialog.Builder(this)
                .setTitle("Legacy Pro Migration Preview")
                .setMessage("Unique users: $total\nLegacy isPro: $proCnt\nLegacy isPremium: $premCnt\n\nEnsure database backup is complete, then type RESET:")
                .setView(input)
                .setPositiveButton("Execute Migration") { _, _ ->
                    val typed = input.text.toString().trim()
                    val execBody = JSONObject().apply {
                        put("action", "execute")
                        put("confirmText", typed)
                    }
                    callAdminApi("POST", "/api/admin/pro/legacy-migration", execBody) { s2, j2 ->
                        tvOutput.text = if (s2 in 200..299 && j2.optBoolean("ok")) {
                            "Migration ${j2.optString("migrationId")} completed. Updated: ${j2.optInt("updatedCount")}"
                        } else {
                            j2.optString("error", "Migration rejected.")
                        }
                    }
                }
                .setNegativeButton("Cancel", null)
                .create()
            DrmSecurityManager.protectDialog(dlg)
            dlg.show()
        }
    }
}
