package com.egd.app

import android.app.Activity
import android.app.Dialog
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.Button
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Full-screen, FLAG_SECURE protected in-app PDF viewer built on Android's native PdfRenderer.
 * - Vertical & Horizontal scroll mode toggle.
 * - In-app private encrypted offline download (DrmEncryptedVault, works without internet).
 * - Never writes to public Downloads, never shares via FileProvider, never opens Chrome.
 */
object ProtectedPdfViewerDialog {

    private data class ViewerShell(
        val dialog: Dialog,
        val frame: FrameLayout,
        val vScroll: ScrollView,
        val hScroll: HorizontalScrollView,
        val pagesContainer: LinearLayout,
        val statusLabel: TextView,
        val spinner: ProgressBar,
        val orientBtn: Button,
        val offlineBtn: Button
    )

    private val ioExecutor = Executors.newSingleThreadExecutor()

    private fun makeOfflineKey(source: String): String {
        return "pdf_" + source.hashCode().toUInt().toString(16)
    }

    fun showFromDataUrl(activity: Activity, dataUrl: String, title: String) {
        val clean = if (dataUrl.contains(",")) dataUrl.substringAfter(",") else dataUrl
        val bytes = try { Base64.decode(clean, Base64.DEFAULT) } catch (_: Exception) { null }
        if (bytes == null || bytes.isEmpty()) {
            Toast.makeText(activity, "Unable to decode PDF document.", Toast.LENGTH_SHORT).show()
            return
        }
        showFromBytes(activity, bytes, title, makeOfflineKey(title))
    }

    fun showFromUrl(activity: Activity, pdfUrl: String, title: String) {
        val offlineKey = makeOfflineKey(pdfUrl)
        val shell = createShellDialog(activity, title)
        shell.dialog.show()

        ioExecutor.execute {
            val vault = DrmEncryptedVault(activity)
            val cached = vault.decryptAssetToBase64(offlineKey)
            if (cached != null && cached.second.isNotBlank()) {
                val cachedBytes = try { Base64.decode(cached.second, Base64.DEFAULT) } catch (_: Exception) { null }
                if (cachedBytes != null && cachedBytes.isNotEmpty()) {
                    activity.runOnUiThread { shell.offlineBtn.text = "✓ Offline" }
                    renderBytesIntoDialog(activity, shell, cachedBytes, offlineKey, title)
                    return@execute
                }
            }

            try {
                val conn = (URL(pdfUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 30000
                    instanceFollowRedirects = true
                }
                val bytes = conn.inputStream.use { it.readBytes() }
                conn.disconnect()
                if (bytes.isEmpty()) throw IllegalStateException("Empty PDF response")
                try {
                    val nowMs = System.currentTimeMillis()
                    vault.saveAssetTitle(offlineKey, title)
                    val cachedOk = vault.storeEncryptedAsset(
                        offlineKey,
                        "application/pdf",
                        bytes.copyOf(),
                        nowMs + 30L * 24L * 3600L * 1000L,
                        nowMs
                    )
                    if (cachedOk) {
                        activity.runOnUiThread { shell.offlineBtn.text = "✓ Offline" }
                    }
                } catch (_: Exception) {
                    // Continue rendering even if private cache write fails.
                }
                renderBytesIntoDialog(activity, shell, bytes, offlineKey, title)
            } catch (_: Exception) {
                activity.runOnUiThread {
                    shell.spinner.visibility = View.GONE
                    shell.statusLabel.text = "Offline: Save PDF first while online."
                }
            }
        }
    }

    fun openFromVault(activity: Activity, contentId: String, title: String) {
        val shell = createShellDialog(activity, title)
        shell.offlineBtn.text = "✓ Offline"
        shell.dialog.show()
        ioExecutor.execute {
            val cached = DrmEncryptedVault(activity).decryptAssetToBase64(contentId)
            val bytes = cached?.second?.let { try { Base64.decode(it, Base64.DEFAULT) } catch (_: Exception) { null } }
            if (bytes != null && bytes.isNotEmpty()) {
                renderBytesIntoDialog(activity, shell, bytes, contentId, title)
            } else {
                activity.runOnUiThread {
                    shell.spinner.visibility = View.GONE
                    shell.statusLabel.text = "Offline file expired or unavailable."
                }
            }
        }
    }

    fun showFromBytes(activity: Activity, bytes: ByteArray, title: String, offlineKey: String = makeOfflineKey(title)) {
        val shell = createShellDialog(activity, title)
        shell.dialog.show()
        ioExecutor.execute {
            renderBytesIntoDialog(activity, shell, bytes, offlineKey, title)
        }
    }

    private fun createShellDialog(activity: Activity, title: String): ViewerShell {
        val dialog = Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        DrmSecurityManager.protectDialog(dialog)

        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#E2E8F0"))
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        DrmSecurityManager.hardenProtectedView(root)

        val topBar = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0B3EA8"))
            setPadding(16, 16, 16, 16)
        }

        val titleCol = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val titleView = TextView(activity).apply {
            text = title.ifBlank { "Protected EGD PDF" }
            setTextColor(Color.WHITE)
            textSize = 14f
            setTypeface(null, Typeface.BOLD)
            maxLines = 1
        }
        val statusLabel = TextView(activity).apply {
            text = "Loading…"
            setTextColor(Color.parseColor("#DBEAFE"))
            textSize = 11f
        }
        titleCol.addView(titleView)
        titleCol.addView(statusLabel)

        val orientBtn = Button(activity).apply {
            text = "⇅ Vertical"
            isAllCaps = false
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#1E40AF"))
            textSize = 11f
            setPadding(14, 6, 14, 6)
        }

        val offlineBtn = Button(activity).apply {
            text = "⬇ Offline"
            isAllCaps = false
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#15803D"))
            textSize = 11f
            setPadding(14, 6, 14, 6)
        }

        val closeBtn = Button(activity).apply {
            text = "✕"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#DC2626"))
            textSize = 13f
            setPadding(16, 6, 16, 6)
            setOnClickListener { dialog.dismiss() }
        }

        val btnLp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            marginStart = 8
        }
        topBar.addView(titleCol)
        topBar.addView(orientBtn, btnLp)
        topBar.addView(offlineBtn, btnLp)
        topBar.addView(closeBtn, btnLp)
        root.addView(topBar)

        val frame = FrameLayout(activity).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
        }

        val vScroll = ScrollView(activity).apply {
            isFillViewport = true
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        val hScroll = HorizontalScrollView(activity).apply {
            isFillViewport = true
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val pagesContainer = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(16, 16, 16, 40)
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        vScroll.addView(pagesContainer)

        val spinner = ProgressBar(activity).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }

        frame.addView(vScroll)
        frame.addView(hScroll)
        frame.addView(spinner)
        root.addView(frame)

        dialog.setContentView(root)
        dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        DrmSecurityManager.protectDialog(dialog)
        return ViewerShell(dialog, frame, vScroll, hScroll, pagesContainer, statusLabel, spinner, orientBtn, offlineBtn)
    }

    private fun renderBytesIntoDialog(
        activity: Activity,
        shell: ViewerShell,
        bytes: ByteArray,
        offlineKey: String,
        title: String = "Protected EGD PDF"
    ) {
        val vaultDir = File(activity.filesDir, "egd_drm_vault").apply { mkdirs() }
        val tmpFile = File(vaultDir, ".render_${System.currentTimeMillis()}.tmp")
        val pageCards = ArrayList<LinearLayout>()
        var isHorizontal = false

        activity.runOnUiThread {
            shell.offlineBtn.setOnClickListener {
                ioExecutor.execute {
                    val nowMs = System.currentTimeMillis()
                    val vlt = DrmEncryptedVault(activity)
                    vlt.saveAssetTitle(offlineKey, title)
                    val ok = vlt.storeEncryptedAsset(
                        offlineKey,
                        "application/pdf",
                        bytes.copyOf(),
                        nowMs + 72L * 3600L * 1000L,
                        nowMs
                    )
                    activity.runOnUiThread {
                        if (ok) {
                            shell.offlineBtn.text = "✓ Offline"
                            Toast.makeText(activity, "🔒 Saved offline inside EGD App (private encrypted vault).", Toast.LENGTH_LONG).show()
                        } else {
                            Toast.makeText(activity, "Unable to save offline copy.", Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            }

            shell.orientBtn.setOnClickListener {
                isHorizontal = !isHorizontal
                val screenW = activity.resources.displayMetrics.widthPixels.coerceAtLeast(720)
                (shell.pagesContainer.parent as? ViewGroup)?.removeView(shell.pagesContainer)
                if (isHorizontal) {
                    shell.orientBtn.text = "⇄ Horizontal"
                    shell.pagesContainer.orientation = LinearLayout.HORIZONTAL
                    shell.vScroll.visibility = View.GONE
                    shell.hScroll.visibility = View.VISIBLE
                    shell.hScroll.addView(shell.pagesContainer)
                    for (card in pageCards) {
                        card.layoutParams = LinearLayout.LayoutParams(screenW - 48, ViewGroup.LayoutParams.MATCH_PARENT).apply {
                            marginEnd = 20
                        }
                    }
                } else {
                    shell.orientBtn.text = "⇅ Vertical"
                    shell.pagesContainer.orientation = LinearLayout.VERTICAL
                    shell.hScroll.visibility = View.GONE
                    shell.vScroll.visibility = View.VISIBLE
                    shell.vScroll.addView(shell.pagesContainer)
                    for (card in pageCards) {
                        card.layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                            bottomMargin = 18
                        }
                    }
                }
            }
        }

        try {
            tmpFile.writeBytes(bytes)
            val pfd = ParcelFileDescriptor.open(tmpFile, ParcelFileDescriptor.MODE_READ_ONLY)
            val renderer = PdfRenderer(pfd)
            val pageCount = renderer.pageCount
            val displayWidth = activity.resources.displayMetrics.widthPixels.coerceAtLeast(720)
            val targetWidth = (displayWidth * 1.4f).toInt().coerceAtMost(1600)

            activity.runOnUiThread {
                shell.statusLabel.text = "$pageCount pages • 🔒 Protected"
            }

            val bitmaps = ArrayList<Bitmap>(pageCount)
            for (i in 0 until pageCount) {
                if (!shell.dialog.isShowing) break
                val page = renderer.openPage(i)
                val scale = targetWidth.toFloat() / page.width.coerceAtLeast(1).toFloat()
                val bmpW = targetWidth
                val bmpH = (page.height * scale).toInt().coerceAtLeast(1)
                val bmp = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bmp)
                canvas.drawColor(Color.WHITE)
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                page.close()
                bitmaps.add(bmp)

                val pageNum = i + 1
                activity.runOnUiThread {
                    if (!shell.dialog.isShowing) return@runOnUiThread
                    if (pageNum == 1) shell.spinner.visibility = View.GONE

                    val card = LinearLayout(activity).apply {
                        orientation = LinearLayout.VERTICAL
                        layoutParams = LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                        ).apply { bottomMargin = 18 }
                    }
                    val badge = TextView(activity).apply {
                        text = "Page $pageNum / $pageCount"
                        setTextColor(Color.parseColor("#334155"))
                        textSize = 11f
                        setPadding(8, 8, 8, 6)
                    }
                    val img = ImageView(activity).apply {
                        setImageBitmap(bmp)
                        adjustViewBounds = true
                        scaleType = ImageView.ScaleType.FIT_CENTER
                        setBackgroundColor(Color.WHITE)
                        layoutParams = LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                        )
                    }
                    card.addView(badge)
                    card.addView(img)
                    pageCards.add(card)
                    shell.pagesContainer.addView(card)
                }
            }

            renderer.close()
            pfd.close()

            activity.runOnUiThread {
                shell.spinner.visibility = View.GONE
                shell.dialog.setOnDismissListener {
                    for (b in bitmaps) {
                        if (!b.isRecycled) b.recycle()
                    }
                }
            }
        } catch (_: Exception) {
            activity.runOnUiThread {
                shell.spinner.visibility = View.GONE
                shell.statusLabel.text = "Unable to render PDF."
            }
        } finally {
            try { if (tmpFile.exists()) tmpFile.delete() } catch (_: Exception) {}
        }
    }
}
