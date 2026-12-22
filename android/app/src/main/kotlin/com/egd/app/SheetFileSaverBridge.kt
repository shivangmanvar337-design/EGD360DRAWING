package com.egd.app

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.util.Base64
import android.webkit.JavascriptInterface
import android.widget.Toast
import java.io.ByteArrayOutputStream
import java.util.Arrays

/**
 * Native A2 Sheet (594x420mm Landscape) & College Sketchbook (275x347mm Portrait) PDF Saver.
 * - Renders high-resolution canvas PNG into native Android PdfDocument.
 * - Encrypts strictly via existing DrmEncryptedVault (Android Keystore AES-256-GCM) inside filesDir/egd_drm_vault/.
 * - Registers in Offline Downloads Manager & opens immediately in ProtectedPdfViewerDialog (FLAG_SECURE).
 * - Never writes to public Downloads or external FileProvider.
 */
class SheetFileSaverBridge(
    private val activity: Activity,
    private val drmVault: DrmEncryptedVault
) {

    @JavascriptInterface
    fun saveSheetPngAsEncryptedPdf(
        pngDataUrl: String,
        sheetTitle: String,
        paperMode: String
    ): Boolean {
        return try {
            val cleanB64 = if (pngDataUrl.contains(",")) pngDataUrl.substringAfter(",") else pngDataUrl
            val imgBytes = Base64.decode(cleanB64, Base64.DEFAULT)
            val bmp = BitmapFactory.decodeByteArray(imgBytes, 0, imgBytes.size) ?: return false

            val isA2 = paperMode.equals("A2", ignoreCase = true)
            // PostScript points (72 pt/inch): A2 Landscape = 1684 x 1191 pt; Sketchbook Portrait = 780 x 984 pt
            val pageW = if (isA2) 1684 else 780
            val pageH = if (isA2) 1191 else 984

            val pdfDoc = PdfDocument()
            val pageInfo = PdfDocument.PageInfo.Builder(pageW, pageH, 1).create()
            val page = pdfDoc.startPage(pageInfo)
            val canvas: Canvas = page.canvas
            canvas.drawColor(Color.WHITE)
            canvas.drawBitmap(bmp, null, Rect(0, 0, pageW, pageH), null)
            pdfDoc.finishPage(page)

            val out = ByteArrayOutputStream()
            pdfDoc.writeTo(out)
            pdfDoc.close()
            if (!bmp.isRecycled) bmp.recycle()

            val pdfBytes = out.toByteArray()
            val safeTitle = sheetTitle.trim().ifBlank { if (isA2) "EGD_A2_Sheet" else "EGD_Sketchbook_Sheet" }
            val contentId = "sheet_" + safeTitle.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(64) + "_" + System.currentTimeMillis()
            val nowMs = System.currentTimeMillis()

            drmVault.saveAssetTitle(contentId, safeTitle)
            val saved = drmVault.storeEncryptedAsset(
                contentId,
                "application/pdf",
                pdfBytes.copyOf(),
                nowMs + 72L * 3600L * 1000L,
                nowMs
            )

            activity.runOnUiThread {
                if (saved) {
                    Toast.makeText(activity, "🔒 Sheet saved to private encrypted vault.", Toast.LENGTH_SHORT).show()
                    ProtectedPdfViewerDialog.showFromBytes(activity, pdfBytes, safeTitle, contentId)
                } else {
                    Arrays.fill(pdfBytes, 0.toByte())
                    Toast.makeText(activity, "Unable to save encrypted sheet PDF.", Toast.LENGTH_SHORT).show()
                }
            }
            saved
        } catch (_: Exception) {
            activity.runOnUiThread {
                Toast.makeText(activity, "Sheet PDF generation failed.", Toast.LENGTH_SHORT).show()
            }
            false
        }
    }
}
