package com.egd.app

import android.app.Activity
import android.app.Dialog
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.view.Gravity
import android.view.ViewGroup
import android.view.Window
import android.widget.Button
import android.widget.FrameLayout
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

object ProtectedPdfViewerDialog {

    private val ioExecutor = Executors.newSingleThreadExecutor()

    fun showFromDataUrl(activity: Activity, dataUrl: String, title: String, watermarkText: String = "EGD Drafting Studio • Protected") {
        val clean = if (dataUrl.contains(",")) dataUrl.substringAfter(",") else dataUrl
        val bytes = try { Base64.decode(clean, Base64.DEFAULT) } catch (_: Exception) { null }
        if (bytes == null || bytes.isEmpty()) {
            Toast.makeText(activity, "Unable to decode PDF document.", Toast.LENGTH_SHORT).show()
            return
        }
        showFromBytes(activity, bytes, title, watermarkText)
    }

    fun showFromUrl(activity: Activity, pdfUrl: String, title: String, watermarkText: String = "EGD Drafting Studio • Protected") {
        val dialog = createShellDialog(activity, title)
        val bodyContainer = dialog.findViewWithTag<LinearLayout>("pdf_pages_container")
        val statusLabel = dialog.findViewWithTag<TextView>("pdf_status_label")
        val spinner = dialog.findViewWithTag<ProgressBar>("pdf_spinner")
        dialog.show()

        ioExecutor.execute {
            try {
                val conn = (URL(pdfUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 30000
                    instanceFollowRedirects = true
                }
                val bytes = conn.inputStream.use { it.readBytes() }
                conn.disconnect()
                if (bytes.isEmpty()) throw IllegalStateException("Empty PDF response")
                renderBytesIntoDialog(activity, dialog, bodyContainer, statusLabel, spinner, bytes, watermarkText)
            } catch (_: Exception) {
                activity.runOnUiThread {
                    spinner?.visibility = android.view.View.GONE
                    statusLabel?.text = "Unable to load PDF. Check your internet connection."
                }
            }
        }
    }

    fun showFromBytes(activity: Activity, bytes: ByteArray, title: String, watermarkText: String = "EGD Drafting Studio • Protected") {
        val dialog = createShellDialog(activity, title)
        val bodyContainer = dialog.findViewWithTag<LinearLayout>("pdf_pages_container")
        val statusLabel = dialog.findViewWithTag<TextView>("pdf_status_label")
        val spinner = dialog.findViewWithTag<ProgressBar>("pdf_spinner")
        dialog.show()

        ioExecutor.execute {
            renderBytesIntoDialog(activity, dialog, bodyContainer, statusLabel, spinner, bytes, watermarkText)
        }
    }

    private fun createShellDialog(activity: Activity, title: String): Dialog {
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
            setPadding(24, 20, 24, 20)
        }

        val titleView = TextView(activity).apply {
            text = title.ifBlank { "Protected EGD PDF" }
            setTextColor(Color.WHITE)
            textSize = 15f
            setTypeface(null, Typeface.BOLD)
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        val statusLabel = TextView(activity).apply {
            tag = "pdf_status_label"
            text = "Loading…"
            setTextColor(Color.parseColor("#DBEAFE"))
            textSize = 12f
            setPadding(12, 0, 16, 0)
        }

        val closeBtn = Button(activity).apply {
            text = "✕ Close"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#1D4ED8"))
            textSize = 13f
            setPadding(24, 8, 24, 8)
            setOnClickListener { dialog.dismiss() }
        }

        topBar.addView(titleView)
        topBar.addView(statusLabel)
        topBar.addView(closeBtn)
        root.addView(topBar)

        val frame = FrameLayout(activity).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
        }

        val scroll = ScrollView(activity).apply {
            isFillViewport = true
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val pagesContainer = LinearLayout(activity).apply {
            tag = "pdf_pages_container"
            orientation = LinearLayout.VERTICAL
            setPadding(16, 16, 16, 40)
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        scroll.addView(pagesContainer)

        val spinner = ProgressBar(activity).apply {
            tag = "pdf_spinner"
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }

        frame.addView(scroll)
        frame.addView(spinner)
        root.addView(frame)

        dialog.setContentView(root)
        dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        DrmSecurityManager.protectDialog(dialog)
        return dialog
    }

    private fun renderBytesIntoDialog(
        activity: Activity,
        dialog: Dialog,
        pagesContainer: LinearLayout?,
        statusLabel: TextView?,
        spinner: ProgressBar?,
        bytes: ByteArray,
        watermarkText: String
    ) {
        val vaultDir = File(activity.filesDir, "egd_drm_vault").apply { mkdirs() }
        val tmpFile = File(vaultDir, ".render_${System.currentTimeMillis()}.tmp")
        try {
            tmpFile.writeBytes(bytes)
            val pfd = ParcelFileDescriptor.open(tmpFile, ParcelFileDescriptor.MODE_READ_ONLY)
            val renderer = PdfRenderer(pfd)
            val pageCount = renderer.pageCount
            val displayWidth = activity.resources.displayMetrics.widthPixels.coerceAtLeast(720)
            val targetWidth = (displayWidth * 1.4f).toInt().coerceAtMost(1600)

            activity.runOnUiThread {
                statusLabel?.text = "$pageCount pages • 🔒 Protected"
            }

            val bitmaps = ArrayList<Bitmap>(pageCount)
            for (i in 0 until pageCount) {
                if (!dialog.isShowing) break
                val page = renderer.openPage(i)
                val scale = targetWidth.toFloat() / page.width.coerceAtLeast(1).toFloat()
                val bmpW = targetWidth
                val bmpH = (page.height * scale).toInt().coerceAtLeast(1)
                val bmp = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bmp)
                canvas.drawColor(Color.WHITE)
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                drawWatermark(canvas, bmpW, bmpH, watermarkText)
                page.close()
                bitmaps.add(bmp)

                val pageNum = i + 1
                activity.runOnUiThread {
                    if (!dialog.isShowing || pagesContainer == null) return@runOnUiThread
                    if (pageNum == 1) spinner?.visibility = android.view.View.GONE

                    val badge = TextView(activity).apply {
                        text = "Page $pageNum / $pageCount"
                        setTextColor(Color.parseColor("#334155"))
                        textSize = 11f
                        setPadding(8, 12, 8, 6)
                    }
                    val img = ImageView(activity).apply {
                        setImageBitmap(bmp)
                        adjustViewBounds = true
                        scaleType = ImageView.ScaleType.FIT_CENTER
                        setBackgroundColor(Color.WHITE)
                        layoutParams = LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                        ).apply { bottomMargin = 16 }
                    }
                    pagesContainer.addView(badge)
                    pagesContainer.addView(img)
                }
            }

            renderer.close()
            pfd.close()

            activity.runOnUiThread {
                spinner?.visibility = android.view.View.GONE
                dialog.setOnDismissListener {
                    for (b in bitmaps) {
                        if (!b.isRecycled) b.recycle()
                    }
                }
            }
        } catch (_: Exception) {
            activity.runOnUiThread {
                spinner?.visibility = android.view.View.GONE
                statusLabel?.text = "Unable to render PDF."
            }
        } finally {
            try { if (tmpFile.exists()) tmpFile.delete() } catch (_: Exception) {}
        }
    }

    private fun drawWatermark(canvas: Canvas, width: Int, height: Int, text: String) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(38, 15, 23, 42)
            textSize = (width * 0.032f).coerceIn(22f, 44f)
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        canvas.save()
        canvas.rotate(-28f, width / 2f, height / 2f)
        val stepY = (height / 4).coerceAtLeast(260)
        var y = -height / 2
        while (y < height * 1.5) {
            canvas.drawText(text, width * 0.08f, y.toFloat(), paint)
            y += stepY
        }
        canvas.restore()
    }
}
