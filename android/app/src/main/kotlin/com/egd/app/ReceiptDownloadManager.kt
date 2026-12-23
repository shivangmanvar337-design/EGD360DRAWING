package com.egd.app

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

/**
 * Automatic Scoped-Storage Android Payment Receipt Downloader (v4.6.0).
 * - Downloads authoritative PDF from authenticated backend (/api/receipts/<receiptNo>/pdf).
 * - Saves to Download/EGD Drafting Studio/Receipts/EGD_Pro_Payment_Receipt_<ReceiptNumber>.pdf
 *   using MediaStore.Downloads (API 29+) with zero unnecessary storage permissions.
 * - Prevents duplicate downloads / silent overwrites, tracks pending retries across restarts,
 *   confirms device download to backend, and supports Open & Share PDF actions.
 */
class ReceiptDownloadManager(private val activity: Activity) {

    companion object {
        private const val WORKER_BASE_URL = "https://egd-pro-fcm-backend.shivangmanvar337.workers.dev"
        private const val PREFS_NAME = "egd_receipt_downloads_v460"
        private const val KEY_PENDING = "pending_receipts"
        private const val CHANNEL_ID = "egd_payment_receipts"
        private const val SUBFOLDER = "EGD Drafting Studio/Receipts"
    }

    private val executor = Executors.newSingleThreadExecutor()
    private val prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun safeReceiptNo(receiptNumber: String): String =
        receiptNumber.trim().replace(Regex("[^a-zA-Z0-9._-]"), "_")

    private fun buildFileName(receiptNumber: String): String =
        "EGD_Pro_Payment_Receipt_${safeReceiptNo(receiptNumber)}.pdf"

    private fun getSavedUri(receiptNumber: String): Uri? {
        val raw = prefs.getString("uri_${safeReceiptNo(receiptNumber)}", null) ?: return null
        return try { Uri.parse(raw) } catch (_: Exception) { null }
    }

    private fun markPending(receiptNumber: String, pending: Boolean) {
        val set = prefs.getStringSet(KEY_PENDING, emptySet())?.toMutableSet() ?: mutableSetOf()
        val key = safeReceiptNo(receiptNumber)
        if (pending) set.add(key) else set.remove(key)
        prefs.edit().putStringSet(KEY_PENDING, set).apply()
    }

    @JavascriptInterface
    fun downloadReceiptPdf(receiptNumber: String, idToken: String): Boolean {
        val cleanNo = safeReceiptNo(receiptNumber)
        if (cleanNo.isBlank() || idToken.isBlank()) return false

        // Prevent duplicate download if already saved
        val existingUri = getSavedUri(cleanNo)
        if (existingUri != null && verifyUriReadable(existingUri)) {
            activity.runOnUiThread {
                Toast.makeText(activity, "Receipt already downloaded: ${buildFileName(cleanNo)}", Toast.LENGTH_SHORT).show()
            }
            return true
        }

        markPending(cleanNo, true)
        executor.execute {
            try {
                val enc = URLEncoder.encode(cleanNo, "UTF-8")
                val conn = (URL("$WORKER_BASE_URL/api/receipts/$enc/pdf").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 15000
                    readTimeout = 20000
                    setRequestProperty("Authorization", "Bearer $idToken")
                }
                val code = conn.responseCode
                if (code != 200) {
                    conn.disconnect()
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Receipt download pending retry (HTTP $code).", Toast.LENGTH_SHORT).show()
                    }
                    return@execute
                }
                val pdfBytes = conn.inputStream.use { it.readBytes() }
                conn.disconnect()

                if (pdfBytes.size < 100 || !String(pdfBytes, 0, 5).startsWith("%PDF-")) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Invalid receipt PDF received.", Toast.LENGTH_SHORT).show()
                    }
                    return@execute
                }

                val savedUri = savePdfToDownloads(cleanNo, pdfBytes)
                if (savedUri != null) {
                    prefs.edit().putString("uri_$cleanNo", savedUri.toString()).apply()
                    markPending(cleanNo, false)
                    confirmDownloadToServer(cleanNo, idToken)
                    postDownloadNotification(cleanNo)
                    activity.runOnUiThread {
                        Toast.makeText(
                            activity,
                            "Pro Activated Successfully! Your EGD Payment Receipt has been downloaded.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            } catch (_: Exception) {
                activity.runOnUiThread {
                    Toast.makeText(activity, "Receipt download paused — will retry automatically.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        return true
    }

    @JavascriptInterface
    fun syncPendingReceipts(idToken: String) {
        if (idToken.isBlank()) return
        val pending = prefs.getStringSet(KEY_PENDING, emptySet())?.toList() ?: return
        for (no in pending) {
            downloadReceiptPdf(no, idToken)
        }
    }

    @JavascriptInterface
    fun openReceiptPdf(receiptNumber: String): Boolean {
        val uri = getSavedUri(receiptNumber) ?: return false
        return try {
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/pdf")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(Intent.createChooser(intent, "Open EGD Payment Receipt"))
            true
        } catch (_: Exception) {
            activity.runOnUiThread {
                Toast.makeText(activity, "No PDF reader found on this device.", Toast.LENGTH_SHORT).show()
            }
            false
        }
    }

    @JavascriptInterface
    fun shareReceiptPdf(receiptNumber: String): Boolean {
        val uri = getSavedUri(receiptNumber) ?: return false
        return try {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "application/pdf"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, "EGD Drafting Studio — Official Payment Receipt")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(Intent.createChooser(intent, "Share EGD Payment Receipt"))
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun isReceiptDownloaded(receiptNumber: String): Boolean {
        val uri = getSavedUri(receiptNumber) ?: return false
        return verifyUriReadable(uri)
    }

    private fun verifyUriReadable(uri: Uri): Boolean {
        return try {
            activity.contentResolver.openInputStream(uri)?.use { it.read() != -1 } ?: false
        } catch (_: Exception) {
            false
        }
    }

    private fun savePdfToDownloads(cleanNo: String, pdfBytes: ByteArray): Uri? {
        val fileName = buildFileName(cleanNo)
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                    put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                    put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/$SUBFOLDER")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = activity.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
                resolver.openOutputStream(uri)?.use { it.write(pdfBytes) }
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                uri
            } else {
                val dir = File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), SUBFOLDER)
                if (!dir.exists()) dir.mkdirs()
                val outFile = File(dir, fileName)
                if (!outFile.exists()) {
                    FileOutputStream(outFile).use { it.write(pdfBytes) }
                }
                FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", outFile)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun confirmDownloadToServer(cleanNo: String, idToken: String) {
        try {
            val enc = URLEncoder.encode(cleanNo, "UTF-8")
            val conn = (URL("$WORKER_BASE_URL/api/receipts/$enc/confirm-download").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10000
                readTimeout = 10000
                setRequestProperty("Authorization", "Bearer $idToken")
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
            }
            conn.outputStream.use { it.write("{}".toByteArray()) }
            conn.responseCode
            conn.disconnect()
        } catch (_: Exception) {
        }
    }

    private fun postDownloadNotification(cleanNo: String) {
        try {
            val nm = activity.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val ch = NotificationChannel(CHANNEL_ID, "Payment Receipts", NotificationManager.IMPORTANCE_DEFAULT)
                nm.createNotificationChannel(ch)
            }
            val notif = NotificationCompat.Builder(activity, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("Pro Activated Successfully!")
                .setContentText("Your EGD Payment Receipt ($cleanNo) has been downloaded.")
                .setAutoCancel(true)
                .build()
            nm.notify(cleanNo.hashCode(), notif)
        } catch (_: Exception) {
        }
    }
}
