package com.egd.app

import android.app.Activity
import android.app.Dialog
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.text.TextUtils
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
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Full-screen, FLAG_SECURE protected in-app PDF & Image viewer built on Android's native PdfRenderer.
 * - Dark navy GTU STUDY SEM 1 UI with clear loading, progress, and diagnostic error states (zero blank white screen).
 * - Robust HTTP download: manual cross-protocol/host redirect handling, magic-byte validation (%PDF- / image),
 *   Google Drive direct-download conversion, Cloudinary alternate URL fallbacks (without mutating Firestore/RTDB),
 *   and bundled asset fallback for official GTU syllabi.
 * - Memory-safe lazy window rendering (prevents OOM & GPU texture white-out on large PDFs).
 * - Vertical/Horizontal scroll toggle, Zoom controls, and private encrypted offline vault caching.
 */
object ProtectedPdfViewerDialog {

    private const val MAX_DOWNLOAD_BYTES = 45 * 1024 * 1024 // 45 MB safety cap
    private const val MAX_VAULT_CACHE_BYTES = 12 * 1024 * 1024 // Keep Base64 vault serialization OOM-safe
    private const val MAX_REDIRECTS = 8
    private const val MAX_BITMAP_DIM = 1440
    private const val MAX_BITMAP_PIXELS = 1_800_000L
    private const val MAX_CACHED_BITMAPS = 7
    private const val USER_AGENT = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) GTUStudyApp/4.8"

    private val ioExecutor = Executors.newFixedThreadPool(2)
    private val mainHandler = Handler(Looper.getMainLooper())

    private data class FetchOutcome(
        val bytes: ByteArray? = null,
        val contentType: String = "",
        val httpCode: Int = 0,
        val finalUrl: String = "",
        val cldError: String = "",
        val errorMessage: String = ""
    )

    private data class PageSpec(
        val index: Int,
        val widthPt: Int,
        val heightPt: Int
    )

    private class ViewerShell(
        val dialog: Dialog,
        val frame: FrameLayout,
        val vScroll: ScrollView,
        val vInnerHScroll: HorizontalScrollView,
        val hScroll: HorizontalScrollView,
        val pagesContainer: LinearLayout,
        val statusLabel: TextView,
        val loadingBox: LinearLayout,
        val loadingText: TextView,
        val errorBox: LinearLayout,
        val errorTitle: TextView,
        val errorDetail: TextView,
        val retryBtn: Button,
        val browserBtn: Button,
        val bottomBar: LinearLayout,
        val pageLabel: TextView,
        val zoomOutBtn: Button,
        val zoomLabel: TextView,
        val zoomInBtn: Button,
        val orientBtn: Button,
        val offlineBtn: Button
    ) {
        @Volatile var dismissed: Boolean = false
        var activeCleanup: (() -> Unit)? = null
    }

    private fun makeOfflineKey(source: String): String {
        return "pdf_" + source.hashCode().toUInt().toString(16)
    }

    private fun dp(activity: Activity, value: Int): Int {
        return (value * activity.resources.displayMetrics.density).roundToInt()
    }

    private fun roundedBg(fillHex: String, radiusPx: Float, strokeHex: String? = null, strokePx: Int = 0): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusPx
            setColor(Color.parseColor(fillHex))
            if (strokeHex != null && strokePx > 0) {
                setStroke(strokePx, Color.parseColor(strokeHex))
            }
        }
    }

    private fun isActivityAlive(activity: Activity): Boolean {
        return !activity.isFinishing && !activity.isDestroyed
    }

    private fun findPdfHeaderOffset(bytes: ByteArray): Int {
        if (bytes.size < 5) return -1
        val limit = min(bytes.size - 5, 1024)
        for (i in 0..limit) {
            if (bytes[i] == 0x25.toByte() &&
                bytes[i + 1] == 0x50.toByte() &&
                bytes[i + 2] == 0x44.toByte() &&
                bytes[i + 3] == 0x46.toByte() &&
                bytes[i + 4] == 0x2D.toByte()
            ) {
                return i
            }
        }
        return -1
    }

    private fun normalizePdfBytes(raw: ByteArray): ByteArray? {
        val offset = findPdfHeaderOffset(raw)
        if (offset < 0) return null
        return if (offset == 0) raw else raw.copyOfRange(offset, raw.size)
    }

    private fun isImageBytes(bytes: ByteArray): Boolean {
        if (bytes.size < 12) return false
        val b0 = bytes[0].toInt() and 0xFF
        val b1 = bytes[1].toInt() and 0xFF
        val b2 = bytes[2].toInt() and 0xFF
        val b3 = bytes[3].toInt() and 0xFF
        // PNG
        if (b0 == 0x89 && b1 == 0x50 && b2 == 0x4E && b3 == 0x47) return true
        // JPEG
        if (b0 == 0xFF && b1 == 0xD8 && b2 == 0xFF) return true
        // GIF
        if (b0 == 0x47 && b1 == 0x49 && b2 == 0x46 && b3 == 0x38) return true
        // WEBP (RIFF....WEBP)
        if (b0 == 0x52 && b1 == 0x49 && b2 == 0x46 && b3 == 0x46 &&
            bytes[8] == 0x57.toByte() && bytes[9] == 0x45.toByte() &&
            bytes[10] == 0x42.toByte() && bytes[11] == 0x50.toByte()
        ) return true
        return false
    }

    private fun guessImageMime(bytes: ByteArray): String {
        if (bytes.size >= 4) {
            val b0 = bytes[0].toInt() and 0xFF
            val b1 = bytes[1].toInt() and 0xFF
            if (b0 == 0x89 && b1 == 0x50) return "image/png"
            if (b0 == 0xFF && b1 == 0xD8) return "image/jpeg"
            if (b0 == 0x47 && b1 == 0x49) return "image/gif"
        }
        return "image/webp"
    }

    private fun extractGoogleDriveId(url: String): String {
        val patterns = listOf(
            Regex("""/file/d/([A-Za-z0-9_-]{10,})"""),
            Regex("""[?&]id=([A-Za-z0-9_-]{10,})"""),
            Regex("""/d/([A-Za-z0-9_-]{10,})""")
        )
        for (p in patterns) {
            val m = p.find(url)
            if (m != null && m.groupValues.size > 1) return m.groupValues[1]
        }
        return ""
    }

    private fun buildCandidateUrls(rawUrl: String): List<String> {
        val clean = rawUrl.trim()
        val list = LinkedHashSet<String>()
        list.add(clean)
        val lower = clean.lowercase()

        if (lower.contains("drive.google.com") || lower.contains("docs.google.com")) {
            val id = extractGoogleDriveId(clean)
            if (id.isNotBlank()) {
                list.add("https://drive.google.com/uc?export=download&id=$id")
                list.add("https://drive.google.com/uc?export=download&confirm=t&id=$id")
                list.add("https://drive.usercontent.google.com/download?id=$id&export=download&confirm=t")
            }
        }

        if (lower.contains("res.cloudinary.com")) {
            if (clean.contains("/image/upload/")) {
                if (!clean.contains("/fl_inline")) {
                    list.add(clean.replaceFirst("/image/upload/", "/image/upload/fl_inline/"))
                }
                if (!clean.contains("/fl_attachment")) {
                    list.add(clean.replaceFirst("/image/upload/", "/image/upload/fl_attachment/"))
                }
                list.add(clean.replaceFirst("/image/upload/", "/raw/upload/"))
            } else if (clean.contains("/raw/upload/")) {
                list.add(clean.replaceFirst("/raw/upload/", "/image/upload/"))
                if (!clean.contains("/fl_attachment")) {
                    list.add(clean.replaceFirst("/raw/upload/", "/raw/upload/fl_attachment/"))
                }
            }
        }
        return list.toList()
    }

    private fun buildCloudinaryPageImageUrl(pdfUrl: String, pageNum: Int): String? {
        if (!pdfUrl.contains("res.cloudinary.com", ignoreCase = true)) return null
        if (!pdfUrl.contains("/image/upload/")) return null
        val base = pdfUrl.replaceFirst(Regex("""\.pdf(\?.*)?$""", RegexOption.IGNORE_CASE), ".jpg$1")
        return base.replaceFirst("/image/upload/", "/image/upload/pg_${pageNum},w_1200,q_80/")
    }

    private fun fetchUrlBytes(startUrl: String): FetchOutcome {
        var current = startUrl.trim()
        var cookieHeader = ""
        for (hop in 0 until MAX_REDIRECTS) {
            var conn: HttpURLConnection? = null
            try {
                val urlObj = URL(current)
                conn = (urlObj.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 35000
                    instanceFollowRedirects = false
                    requestMethod = "GET"
                    setRequestProperty("User-Agent", USER_AGENT)
                    setRequestProperty("Accept", "application/pdf,image/*,*/*;q=0.8")
                    if (cookieHeader.isNotBlank()) setRequestProperty("Cookie", cookieHeader)
                }
                val code = conn.responseCode
                val setCookies = conn.headerFields["Set-Cookie"]
                if (!setCookies.isNullOrEmpty()) {
                    val joined = setCookies.mapNotNull { it?.substringBefore(";")?.trim() }.filter { it.isNotBlank() }.joinToString("; ")
                    if (joined.isNotBlank()) cookieHeader = joined
                }
                if (code in listOf(301, 302, 303, 307, 308)) {
                    val loc = conn.getHeaderField("Location").orEmpty().trim()
                    conn.disconnect()
                    if (loc.isBlank()) {
                        return FetchOutcome(httpCode = code, finalUrl = current, errorMessage = "Empty redirect location (HTTP $code).")
                    }
                    current = URL(urlObj, loc).toString()
                    continue
                }
                val cType = conn.contentType.orEmpty()
                val cldErr = conn.getHeaderField("x-cld-error").orEmpty().trim()
                if (code !in 200..299) {
                    val errSnippet = try {
                        conn.errorStream?.use { s ->
                            val buf = ByteArray(512)
                            val n = s.read(buf)
                            if (n > 0) String(buf, 0, n, Charsets.UTF_8).replace(Regex("<[^>]*>"), " ").trim().take(180) else ""
                        }.orEmpty()
                    } catch (_: Throwable) { "" }
                    conn.disconnect()
                    val reason = when {
                        cldErr.isNotBlank() -> "HTTP $code (Cloudinary: $cldErr)"
                        errSnippet.isNotBlank() -> "HTTP $code ($errSnippet)"
                        else -> "Server returned HTTP $code"
                    }
                    return FetchOutcome(httpCode = code, contentType = cType, finalUrl = current, cldError = cldErr, errorMessage = reason)
                }
                val out = ByteArrayOutputStream()
                conn.inputStream.use { inp ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val n = inp.read(buf)
                        if (n <= 0) break
                        if (out.size() + n > MAX_DOWNLOAD_BYTES) {
                            conn.disconnect()
                            return FetchOutcome(httpCode = code, contentType = cType, finalUrl = current, errorMessage = "File exceeds 45 MB in-app viewer limit.")
                        }
                        out.write(buf, 0, n)
                    }
                }
                conn.disconnect()
                val data = out.toByteArray()
                if (data.isEmpty()) {
                    return FetchOutcome(httpCode = code, contentType = cType, finalUrl = current, errorMessage = "Empty response from server.")
                }
                return FetchOutcome(bytes = data, contentType = cType, httpCode = code, finalUrl = current, cldError = cldErr)
            } catch (t: Throwable) {
                try { conn?.disconnect() } catch (_: Throwable) {}
                return FetchOutcome(finalUrl = current, errorMessage = t.message?.takeIf { it.isNotBlank() } ?: t.javaClass.simpleName)
            }
        }
        return FetchOutcome(finalUrl = current, errorMessage = "Too many redirects while loading document.")
    }

    private fun extractDriveConfirmUrl(htmlBytes: ByteArray): String? {
        if (htmlBytes.size > 128 * 1024) return null
        val text = try { String(htmlBytes, Charsets.UTF_8) } catch (_: Throwable) { return null }
        val actionMatch = Regex("""action="(https://drive\.usercontent\.google\.com/download[^"]*)"""").find(text)
        if (actionMatch != null) {
            val base = actionMatch.groupValues[1].replace("&amp;", "&")
            val idM = Regex("""name="id"\s+value="([^"]+)"""").find(text)
            val uuidM = Regex("""name="uuid"\s+value="([^"]+)"""").find(text)
            val confirmM = Regex("""name="confirm"\s+value="([^"]+)"""").find(text)
            if (idM != null && uuidM != null) {
                val cf = confirmM?.groupValues?.get(1) ?: "t"
                return "$base?id=${idM.groupValues[1]}&export=download&confirm=$cf&uuid=${uuidM.groupValues[1]}"
            }
        }
        val linkM = Regex("""href="(/uc\?export=download[^"]*confirm=[^"]*)"""").find(text)
        if (linkM != null) {
            return "https://drive.google.com" + linkM.groupValues[1].replace("&amp;", "&")
        }
        return null
    }

    private fun tryLoadBundledAsset(activity: Activity, rawUrl: String): ByteArray? {
        val clean = rawUrl.trim()
        val assetPath = when {
            clean.startsWith("file:///android_asset/") -> clean.removePrefix("file:///android_asset/").substringBefore("?").substringBefore("#")
            clean.startsWith("syllabus/") -> clean.substringBefore("?").substringBefore("#")
            clean.contains("egd360drawing.web.app/syllabus/", ignoreCase = true) ->
                "syllabus/" + clean.substringAfterLast("/").substringBefore("?").substringBefore("#")
            else -> return null
        }
        if (assetPath.isBlank()) return null
        return try {
            activity.assets.open(assetPath).use { it.readBytes() }
        } catch (_: Throwable) {
            null
        }
    }

    fun showFromDataUrl(activity: Activity, dataUrl: String, title: String) {
        if (!isActivityAlive(activity)) return
        val clean = if (dataUrl.contains(",")) dataUrl.substringAfter(",") else dataUrl
        val bytes = try { Base64.decode(clean, Base64.DEFAULT) } catch (_: Throwable) { null }
        if (bytes == null || bytes.isEmpty()) {
            Toast.makeText(activity, "Unable to decode PDF document.", Toast.LENGTH_SHORT).show()
            return
        }
        showFromBytes(activity, bytes, title, makeOfflineKey(title))
    }

    fun showFromUrl(activity: Activity, pdfUrl: String, title: String) {
        if (!isActivityAlive(activity)) return
        val cleanUrl = pdfUrl.trim()
        val offlineKey = makeOfflineKey(cleanUrl)
        val shell = createShellDialog(activity, title, cleanUrl)
        try { shell.dialog.show() } catch (_: Throwable) { return }

        fun startLoad(skipVault: Boolean) {
            if (shell.dismissed) return
            activity.runOnUiThread {
                if (shell.dismissed) return@runOnUiThread
                shell.errorBox.visibility = View.GONE
                shell.loadingBox.visibility = View.VISIBLE
                shell.loadingText.text = "Loading document…"
                shell.statusLabel.text = "Loading…"
            }

            ioExecutor.execute {
                if (shell.dismissed) return@execute
                val vault = DrmEncryptedVault(activity)

                // 1) Bundled syllabus asset fast-path for local file:///android_asset/... URLs
                if (cleanUrl.startsWith("file:///android_asset/") || cleanUrl.startsWith("syllabus/")) {
                    val assetBytes = tryLoadBundledAsset(activity, cleanUrl)
                    if (assetBytes != null && assetBytes.isNotEmpty()) {
                        dispatchLoadedBytes(activity, shell, assetBytes, offlineKey, title, cleanUrl, saveToVault = false)
                        return@execute
                    }
                }

                // 2) Encrypted offline vault cache (strictly validated — corrupt entries evicted!)
                if (!skipVault) {
                    try {
                        val cached = vault.decryptAssetToBase64(offlineKey)
                        if (cached != null && cached.second.isNotBlank()) {
                            val cachedBytes = try { Base64.decode(cached.second, Base64.DEFAULT) } catch (_: Throwable) { null }
                            if (cachedBytes != null && (normalizePdfBytes(cachedBytes) != null || isImageBytes(cachedBytes))) {
                                activity.runOnUiThread {
                                    if (!shell.dismissed) shell.offlineBtn.text = "✓ Offline"
                                }
                                dispatchLoadedBytes(activity, shell, cachedBytes, offlineKey, title, cleanUrl, saveToVault = false)
                                return@execute
                            } else {
                                vault.deleteAsset(offlineKey)
                            }
                        }
                    } catch (_: Throwable) {
                        // Fall through to network fetch cleanly
                    }
                }

                // 3) Network fetch across original URL + Drive/Cloudinary fallbacks
                val candidates = buildCandidateUrls(cleanUrl)
                var lastOutcome = FetchOutcome(errorMessage = "Unable to download document.")
                var gotValidBytes: ByteArray? = null
                var hitCloudinaryAuthBlock = false

                for ((idx, candidate) in candidates.withIndex()) {
                    if (shell.dismissed) return@execute
                    if (idx > 0) {
                        activity.runOnUiThread {
                            if (!shell.dismissed) shell.loadingText.text = "Trying alternate link (${idx + 1}/${candidates.size})…"
                        }
                    }
                    val res = fetchUrlBytes(candidate)
                    lastOutcome = res
                    val raw = res.bytes
                    if (raw != null && raw.isNotEmpty()) {
                        if (normalizePdfBytes(raw) != null || isImageBytes(raw)) {
                            gotValidBytes = raw
                            break
                        }
                        // Google Drive virus-scan HTML warning page -> follow confirmation link once
                        if (candidate.contains("drive.google.com") || candidate.contains("drive.usercontent.google.com")) {
                            val confirmUrl = extractDriveConfirmUrl(raw)
                            if (!confirmUrl.isNullOrBlank()) {
                                val res2 = fetchUrlBytes(confirmUrl)
                                lastOutcome = res2
                                val raw2 = res2.bytes
                                if (raw2 != null && (normalizePdfBytes(raw2) != null || isImageBytes(raw2))) {
                                    gotValidBytes = raw2
                                    break
                                }
                            }
                        }
                        lastOutcome = res.copy(
                            bytes = null,
                            errorMessage = "Link returned ${if (res.contentType.isNotBlank()) res.contentType else "HTML/non-PDF"} instead of a PDF document."
                        )
                    } else if (res.httpCode in listOf(401, 403) && candidate.contains("res.cloudinary.com", ignoreCase = true)) {
                        hitCloudinaryAuthBlock = true
                    }
                }

                if (gotValidBytes != null) {
                    dispatchLoadedBytes(activity, shell, gotValidBytes, offlineKey, title, cleanUrl, saveToVault = true)
                    return@execute
                }

                // 4) Offline fallback for official GTU syllabus PDFs bundled in APK assets
                val assetFallback = tryLoadBundledAsset(activity, cleanUrl)
                if (assetFallback != null && (normalizePdfBytes(assetFallback) != null || isImageBytes(assetFallback))) {
                    dispatchLoadedBytes(activity, shell, assetFallback, offlineKey, title, cleanUrl, saveToVault = false)
                    return@execute
                }

                // 5) Final Cloudinary page-raster fallback (pg_1, pg_2...) if direct PDF delivery returned 401/403
                if (cleanUrl.contains("res.cloudinary.com", ignoreCase = true) && cleanUrl.contains("/image/upload/")) {
                    val p1Url = buildCloudinaryPageImageUrl(cleanUrl, 1)
                    if (!p1Url.isNullOrBlank()) {
                        val p1Res = fetchUrlBytes(p1Url)
                        val p1Bytes = p1Res.bytes
                        if (p1Bytes != null && isImageBytes(p1Bytes)) {
                            renderCloudinaryRasterPages(activity, shell, cleanUrl, p1Bytes, title)
                            return@execute
                        }
                    }
                }

                val detailMsg = buildString {
                    append(lastOutcome.errorMessage.ifBlank { "Unable to load PDF from server." })
                    if (hitCloudinaryAuthBlock || (lastOutcome.httpCode in listOf(401, 403) && cleanUrl.contains("res.cloudinary.com", ignoreCase = true))) {
                        append("\n\nCloudinary PDF Note: In Cloudinary Console → Settings → Security, enable \"Allow delivery of PDF and ZIP files\" so uploaded PDFs render inline.")
                    } else if (cleanUrl.contains("drive.google.com", ignoreCase = true)) {
                        append("\n\nGoogle Drive Note: Make sure sharing is set to \"Anyone with the link can view\".")
                    }
                }
                showErrorState(activity, shell, "Unable to open document", detailMsg, cleanUrl)
            }
        }

        shell.retryBtn.setOnClickListener { startLoad(skipVault = true) }
        shell.browserBtn.setOnClickListener { openInExternalBrowser(activity, cleanUrl) }
        startLoad(skipVault = false)
    }

    fun openFromVault(activity: Activity, contentId: String, title: String) {
        if (!isActivityAlive(activity)) return
        val shell = createShellDialog(activity, title, "")
        shell.offlineBtn.text = "✓ Offline"
        shell.browserBtn.visibility = View.GONE
        try { shell.dialog.show() } catch (_: Throwable) { return }
        ioExecutor.execute {
            val cached = try { DrmEncryptedVault(activity).decryptAssetToBase64(contentId) } catch (_: Throwable) { null }
            val bytes = cached?.second?.let { try { Base64.decode(it, Base64.DEFAULT) } catch (_: Throwable) { null } }
            if (bytes != null && bytes.isNotEmpty() && (normalizePdfBytes(bytes) != null || isImageBytes(bytes))) {
                dispatchLoadedBytes(activity, shell, bytes, contentId, title, "", saveToVault = false)
            } else {
                showErrorState(activity, shell, "Offline copy unavailable", "This saved offline file expired or could not be decoded. Please open it once while online.", "")
            }
        }
    }

    fun showFromBytes(activity: Activity, bytes: ByteArray, title: String, offlineKey: String = makeOfflineKey(title)) {
        if (!isActivityAlive(activity)) return
        val shell = createShellDialog(activity, title, "")
        shell.browserBtn.visibility = View.GONE
        try { shell.dialog.show() } catch (_: Throwable) { return }
        ioExecutor.execute {
            dispatchLoadedBytes(activity, shell, bytes, offlineKey, title, "", saveToVault = false)
        }
    }

    private fun dispatchLoadedBytes(
        activity: Activity,
        shell: ViewerShell,
        rawBytes: ByteArray,
        offlineKey: String,
        title: String,
        sourceUrl: String,
        saveToVault: Boolean
    ) {
        if (shell.dismissed) return
        val pdfBytes = normalizePdfBytes(rawBytes)
        if (pdfBytes != null) {
            if (saveToVault && pdfBytes.size <= MAX_VAULT_CACHE_BYTES) {
                try {
                    val nowMs = System.currentTimeMillis()
                    val vault = DrmEncryptedVault(activity)
                    vault.saveAssetTitle(offlineKey, title)
                    val cachedOk = vault.storeEncryptedAsset(
                        offlineKey,
                        "application/pdf",
                        pdfBytes.copyOf(),
                        nowMs + 30L * 24L * 3600L * 1000L,
                        nowMs
                    )
                    if (cachedOk) {
                        activity.runOnUiThread { if (!shell.dismissed) shell.offlineBtn.text = "✓ Offline" }
                    }
                } catch (_: Throwable) {
                    // Continue rendering even if encrypted cache write fails
                }
            }
            renderPdfBytesLazy(activity, shell, pdfBytes, offlineKey, title, sourceUrl)
            return
        }

        if (isImageBytes(rawBytes)) {
            val imgMime = guessImageMime(rawBytes)
            if (saveToVault && rawBytes.size <= MAX_VAULT_CACHE_BYTES) {
                try {
                    val nowMs = System.currentTimeMillis()
                    val vault = DrmEncryptedVault(activity)
                    vault.saveAssetTitle(offlineKey, title)
                    val cachedOk = vault.storeEncryptedAsset(
                        offlineKey,
                        imgMime,
                        rawBytes.copyOf(),
                        nowMs + 30L * 24L * 3600L * 1000L,
                        nowMs
                    )
                    if (cachedOk) {
                        activity.runOnUiThread { if (!shell.dismissed) shell.offlineBtn.text = "✓ Offline" }
                    }
                } catch (_: Throwable) {}
            }
            renderImageBytes(activity, shell, rawBytes, offlineKey, title, imgMime, sourceUrl)
            return
        }

        showErrorState(
            activity,
            shell,
            "Unsupported or invalid PDF",
            "The file did not start with a valid %PDF- header or image signature. Tap \"Open in Browser\" to view it externally.",
            sourceUrl
        )
    }

    private fun renderCloudinaryRasterPages(
        activity: Activity,
        shell: ViewerShell,
        pdfUrl: String,
        page1Bytes: ByteArray,
        title: String
    ) {
        val loadedBitmaps = ArrayList<Bitmap>()
        activity.runOnUiThread {
            if (shell.dismissed) return@runOnUiThread
            shell.loadingBox.visibility = View.GONE
            shell.errorBox.visibility = View.GONE
            shell.pagesContainer.removeAllViews()
            shell.statusLabel.text = "Page preview mode • 🔒 Protected"
            shell.offlineBtn.visibility = View.GONE
            shell.bottomBar.visibility = View.GONE
        }
        shell.activeCleanup = {
            for (b in loadedBitmaps) {
                try { if (!b.isRecycled) b.recycle() } catch (_: Throwable) {}
            }
            loadedBitmaps.clear()
        }

        var pageNum = 1
        var curBytes: ByteArray? = page1Bytes
        while (!shell.dismissed && pageNum <= 80 && curBytes != null) {
            val bmp = decodeScaledBitmap(curBytes, MAX_BITMAP_DIM)
            if (bmp == null) break
            loadedBitmaps.add(bmp)
            val pn = pageNum
            activity.runOnUiThread {
                if (shell.dismissed) return@runOnUiThread
                val card = LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    background = roundedBg("#FFFFFF", dp(activity, 8).toFloat())
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = dp(activity, 12) }
                }
                val badge = TextView(activity).apply {
                    text = "Page $pn"
                    setTextColor(Color.parseColor("#38BDF8"))
                    setBackgroundColor(Color.parseColor("#0B1528"))
                    textSize = 11f
                    setTypeface(null, Typeface.BOLD)
                    setPadding(dp(activity, 10), dp(activity, 5), dp(activity, 10), dp(activity, 5))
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
                shell.pagesContainer.addView(card)
                shell.statusLabel.text = "$pn pages • Preview • 🔒 Protected"
            }
            pageNum++
            val nextUrl = buildCloudinaryPageImageUrl(pdfUrl, pageNum) ?: break
            val nextRes = fetchUrlBytes(nextUrl)
            curBytes = nextRes.bytes?.takeIf { isImageBytes(it) }
        }
    }

    private fun decodeScaledBitmap(bytes: ByteArray, maxDim: Int): Bitmap? {
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sample = 1
            val longest = max(bounds.outWidth, bounds.outHeight)
            while (longest / sample > maxDim * 2) sample *= 2
            val opts = BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        } catch (_: Throwable) {
            null
        }
    }

    private fun renderImageBytes(
        activity: Activity,
        shell: ViewerShell,
        bytes: ByteArray,
        offlineKey: String,
        title: String,
        mimeType: String,
        sourceUrl: String
    ) {
        val bmp = decodeScaledBitmap(bytes, 1920)
        if (bmp == null) {
            showErrorState(activity, shell, "Unable to decode image", "The image file appears corrupted or unsupported.", sourceUrl)
            return
        }
        var currentImgView: ImageView? = null
        shell.activeCleanup = {
            currentImgView?.setImageDrawable(null)
            try { if (!bmp.isRecycled) bmp.recycle() } catch (_: Throwable) {}
        }

        activity.runOnUiThread {
            if (shell.dismissed) {
                try { if (!bmp.isRecycled) bmp.recycle() } catch (_: Throwable) {}
                return@runOnUiThread
            }
            shell.loadingBox.visibility = View.GONE
            shell.errorBox.visibility = View.GONE
            shell.orientBtn.visibility = View.GONE
            shell.bottomBar.visibility = View.VISIBLE
            shell.pageLabel.text = "Image Preview"
            shell.statusLabel.text = "Image • 🔒 Protected"
            shell.pagesContainer.removeAllViews()

            val img = ImageView(activity).apply {
                setImageBitmap(bmp)
                adjustViewBounds = true
                scaleType = ImageView.ScaleType.FIT_CENTER
                setBackgroundColor(Color.parseColor("#020617"))
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                )
            }
            currentImgView = img
            shell.pagesContainer.addView(img)

            var zoom = 1.0f
            fun applyZoom() {
                shell.zoomLabel.text = "${(zoom * 100).roundToInt()}%"
                val screenW = (activity.resources.displayMetrics.widthPixels - dp(activity, 24)).coerceAtLeast(360)
                val targetW = if (zoom <= 1.01f) ViewGroup.LayoutParams.MATCH_PARENT else (screenW * zoom).roundToInt()
                img.layoutParams = LinearLayout.LayoutParams(targetW, ViewGroup.LayoutParams.WRAP_CONTENT)
            }
            shell.zoomInBtn.setOnClickListener { zoom = min(2.5f, zoom + 0.35f); applyZoom() }
            shell.zoomOutBtn.setOnClickListener { zoom = max(1.0f, zoom - 0.35f); applyZoom() }

            wireOfflineButton(activity, shell, offlineKey, title, mimeType, bytes)
        }
    }

    private fun wireOfflineButton(
        activity: Activity,
        shell: ViewerShell,
        offlineKey: String,
        title: String,
        mimeType: String,
        bytes: ByteArray
    ) {
        shell.offlineBtn.visibility = View.VISIBLE
        shell.offlineBtn.setOnClickListener {
            if (bytes.size > MAX_VAULT_CACHE_BYTES) {
                Toast.makeText(activity, "File is large (>12 MB); online view recommended.", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            ioExecutor.execute {
                val nowMs = System.currentTimeMillis()
                val vlt = DrmEncryptedVault(activity)
                vlt.saveAssetTitle(offlineKey, title)
                val ok = try {
                    vlt.storeEncryptedAsset(
                        offlineKey,
                        mimeType,
                        bytes.copyOf(),
                        nowMs + 30L * 24L * 3600L * 1000L,
                        nowMs
                    )
                } catch (_: Throwable) { false }
                activity.runOnUiThread {
                    if (shell.dismissed) return@runOnUiThread
                    if (ok) {
                        shell.offlineBtn.text = "✓ Offline"
                        Toast.makeText(activity, "🔒 Saved offline inside GTU STUDY app.", Toast.LENGTH_SHORT).show()
                    } else {
                        Toast.makeText(activity, "Unable to save offline copy.", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }
    }

    private fun renderPdfBytesLazy(
        activity: Activity,
        shell: ViewerShell,
        pdfBytes: ByteArray,
        offlineKey: String,
        title: String,
        sourceUrl: String
    ) {
        val renderDir = File(activity.cacheDir, "egd_pdf_render").apply { mkdirs() }
        val tmpFile = File(renderDir, "pdf_${System.currentTimeMillis()}_${abs(offlineKey.hashCode())}.pdf")
        var pfd: ParcelFileDescriptor? = null
        var renderer: PdfRenderer? = null
        val renderLock = Any()
        val pageSpecs = ArrayList<PageSpec>()

        try {
            tmpFile.writeBytes(pdfBytes)
            pfd = ParcelFileDescriptor.open(tmpFile, ParcelFileDescriptor.MODE_READ_ONLY)
            renderer = PdfRenderer(pfd)
            val pageCount = renderer.pageCount
            if (pageCount <= 0) {
                throw IllegalStateException("PDF contains 0 pages.")
            }
            for (i in 0 until pageCount) {
                val p = renderer.openPage(i)
                pageSpecs.add(PageSpec(i, p.width.coerceAtLeast(1), p.height.coerceAtLeast(1)))
                p.close()
            }
        } catch (t: Throwable) {
            try { renderer?.close() } catch (_: Throwable) {}
            try { pfd?.close() } catch (_: Throwable) {}
            try { if (tmpFile.exists()) tmpFile.delete() } catch (_: Throwable) {}
            val msg = if (t is SecurityException) {
                "This PDF is password-protected and cannot be opened in-app."
            } else {
                t.message?.takeIf { it.isNotBlank() } ?: t.javaClass.simpleName
            }
            showErrorState(activity, shell, "Unable to render PDF", msg, sourceUrl)
            return
        }

        val activeRenderer = renderer!!
        val activePfd = pfd!!
        val pageCount = pageSpecs.size
        val lruBitmaps = LinkedHashMap<Int, Bitmap>(MAX_CACHED_BITMAPS + 2, 0.75f, true)
        val pendingPages = HashSet<Int>()
        val pageCards = ArrayList<LinearLayout>(pageCount)
        val pageImages = ArrayList<ImageView>(pageCount)
        var isHorizontal = false
        var zoomFactor = 1.0f
        var scrollTask: Runnable? = null

        fun cleanupAll() {
            scrollTask?.let { mainHandler.removeCallbacks(it) }
            val toRecycle = ArrayList<Bitmap>()
            synchronized(renderLock) {
                toRecycle.addAll(lruBitmaps.values)
                lruBitmaps.clear()
                pendingPages.clear()
            }
            mainHandler.post {
                for (iv in pageImages) {
                    try { iv.setImageDrawable(null) } catch (_: Throwable) {}
                }
                mainHandler.postDelayed({
                    for (b in toRecycle) {
                        try { if (!b.isRecycled) b.recycle() } catch (_: Throwable) {}
                    }
                }, 200L)
            }
            ioExecutor.execute {
                synchronized(renderLock) {
                    try { activeRenderer.close() } catch (_: Throwable) {}
                    try { activePfd.close() } catch (_: Throwable) {}
                    try { if (tmpFile.exists()) tmpFile.delete() } catch (_: Throwable) {}
                }
            }
        }
        shell.activeCleanup = { cleanupAll() }

        fun cardWidthPx(): Int {
            val screenW = (activity.resources.displayMetrics.widthPixels - dp(activity, if (isHorizontal) 40 else 20)).coerceAtLeast(360)
            return (screenW * zoomFactor).roundToInt()
        }

        fun updateCardDimensions() {
            val cw = cardWidthPx()
            for (i in 0 until pageCount) {
                val spec = pageSpecs[i]
                val aspect = spec.heightPt.toFloat() / spec.widthPt.toFloat().coerceAtLeast(1f)
                val imgH = (cw * aspect).roundToInt().coerceAtLeast(dp(activity, 120))
                val card = pageCards[i]
                val iv = pageImages[i]
                iv.layoutParams = LinearLayout.LayoutParams(cw, imgH)
                card.layoutParams = if (isHorizontal) {
                    LinearLayout.LayoutParams(cw, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        marginEnd = dp(activity, 14)
                    }
                } else {
                    LinearLayout.LayoutParams(cw, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                        bottomMargin = dp(activity, 14)
                    }
                }
            }
        }

        fun requestPageRender(pageIdx: Int) {
            if (shell.dismissed || pageIdx !in 0 until pageCount) return
            synchronized(renderLock) {
                val existing = lruBitmaps[pageIdx]
                if (existing != null && !existing.isRecycled) return
                if (!pendingPages.add(pageIdx)) return
            }
            ioExecutor.execute {
                if (shell.dismissed) {
                    synchronized(renderLock) { pendingPages.remove(pageIdx) }
                    return@execute
                }
                val spec = pageSpecs[pageIdx]
                val baseW = (activity.resources.displayMetrics.widthPixels * 1.25f).roundToInt().coerceIn(640, MAX_BITMAP_DIM)
                var targetW = min(MAX_BITMAP_DIM, (baseW * min(zoomFactor, 1.4f)).roundToInt())
                var bmp: Bitmap? = null
                var attempt = 0
                while (bmp == null && attempt < 2) {
                    attempt++
                    val scale = targetW.toFloat() / spec.widthPt.toFloat().coerceAtLeast(1f)
                    var bmpW = targetW
                    var bmpH = (spec.heightPt * scale).roundToInt().coerceAtLeast(1)
                    val totalPx = bmpW.toLong() * bmpH.toLong()
                    if (totalPx > MAX_BITMAP_PIXELS) {
                        val shrink = kotlin.math.sqrt(MAX_BITMAP_PIXELS.toDouble() / totalPx.toDouble())
                        bmpW = (bmpW * shrink).roundToInt().coerceAtLeast(100)
                        bmpH = (bmpH * shrink).roundToInt().coerceAtLeast(100)
                    }
                    try {
                        val candidate = Bitmap.createBitmap(bmpW, bmpH, Bitmap.Config.ARGB_8888)
                        val canvas = Canvas(candidate)
                        canvas.drawColor(Color.WHITE)
                        synchronized(renderLock) {
                            if (shell.dismissed) {
                                candidate.recycle()
                                pendingPages.remove(pageIdx)
                                return@execute
                            }
                            val page = activeRenderer.openPage(pageIdx)
                            try {
                                page.render(candidate, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            } finally {
                                page.close()
                            }
                        }
                        bmp = candidate
                    } catch (_: OutOfMemoryError) {
                        targetW = (targetW * 0.6f).roundToInt().coerceAtLeast(480)
                        synchronized(renderLock) {
                            val keysToDrop = lruBitmaps.keys.take(2)
                            for (k in keysToDrop) {
                                val old = lruBitmaps.remove(k)
                                if (old != null) {
                                    mainHandler.post {
                                        if (k in pageImages.indices) pageImages[k].setImageDrawable(null)
                                        mainHandler.postDelayed({
                                            try { if (!old.isRecycled) old.recycle() } catch (_: Throwable) {}
                                        }, 200L)
                                    }
                                }
                            }
                        }
                    } catch (_: Throwable) {
                        break
                    }
                }

                val evicted = ArrayList<Pair<Int, Bitmap>>()
                synchronized(renderLock) {
                    pendingPages.remove(pageIdx)
                    if (shell.dismissed) {
                        try { bmp?.recycle() } catch (_: Throwable) {}
                        return@execute
                    }
                    if (bmp != null) {
                        lruBitmaps[pageIdx] = bmp!!
                        while (lruBitmaps.size > MAX_CACHED_BITMAPS) {
                            val it = lruBitmaps.entries.iterator()
                            if (!it.hasNext()) break
                            val entry = it.next()
                            if (entry.key == pageIdx) break
                            evicted.add(entry.key to entry.value)
                            it.remove()
                        }
                    }
                }

                if (bmp != null) {
                    val renderedBmp = bmp!!
                    activity.runOnUiThread {
                        if (shell.dismissed) return@runOnUiThread
                        shell.loadingBox.visibility = View.GONE
                        for ((evIdx, evBmp) in evicted) {
                            if (evIdx in pageImages.indices) pageImages[evIdx].setImageDrawable(null)
                            mainHandler.postDelayed({
                                try { if (!evBmp.isRecycled) evBmp.recycle() } catch (_: Throwable) {}
                            }, 250L)
                        }
                        if (pageIdx in pageImages.indices) {
                            pageImages[pageIdx].setImageBitmap(renderedBmp)
                        }
                    }
                }
            }
        }

        fun updateVisibleWindow() {
            if (shell.dismissed || pageCards.isEmpty()) return
            val firstVis: Int
            val lastVis: Int
            if (isHorizontal) {
                val sx = shell.hScroll.scrollX
                val viewW = shell.hScroll.width.coerceAtLeast(activity.resources.displayMetrics.widthPixels)
                var f = -1
                var l = 0
                for (i in 0 until pageCount) {
                    val c = pageCards[i]
                    if (c.right >= sx - 200 && c.left <= sx + viewW + 200) {
                        if (f < 0) f = i
                        l = i
                    }
                }
                firstVis = if (f < 0) 0 else f
                lastVis = max(firstVis, l)
            } else {
                val sy = shell.vScroll.scrollY
                val viewH = shell.vScroll.height.coerceAtLeast(activity.resources.displayMetrics.heightPixels)
                var f = -1
                var l = 0
                for (i in 0 until pageCount) {
                    val c = pageCards[i]
                    if (c.bottom >= sy - 300 && c.top <= sy + viewH + 300) {
                        if (f < 0) f = i
                        l = i
                    }
                }
                firstVis = if (f < 0) 0 else f
                lastVis = max(firstVis, l)
            }
            shell.pageLabel.text = "Page ${firstVis + 1} / $pageCount"
            val renderStart = (firstVis - 1).coerceAtLeast(0)
            val renderEnd = (lastVis + 2).coerceAtMost(pageCount - 1)
            for (i in renderStart..renderEnd) {
                requestPageRender(i)
            }
        }

        fun scheduleVisibleUpdate() {
            scrollTask?.let { mainHandler.removeCallbacks(it) }
            val r = Runnable { updateVisibleWindow() }
            scrollTask = r
            mainHandler.postDelayed(r, 80L)
        }

        activity.runOnUiThread {
            if (shell.dismissed) {
                cleanupAll()
                return@runOnUiThread
            }
            shell.errorBox.visibility = View.GONE
            shell.statusLabel.text = "$pageCount pages • 🔒 Protected"
            shell.pageLabel.text = "Page 1 / $pageCount"
            shell.bottomBar.visibility = View.VISIBLE
            shell.orientBtn.visibility = View.VISIBLE
            shell.pagesContainer.removeAllViews()
            pageCards.clear()
            pageImages.clear()

            for (i in 0 until pageCount) {
                val card = LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    background = roundedBg("#FFFFFF", dp(activity, 8).toFloat(), "#1E293B", dp(activity, 1))
                    clipToOutline = true
                }
                val badge = TextView(activity).apply {
                    text = "Page ${i + 1} / $pageCount"
                    setTextColor(Color.parseColor("#38BDF8"))
                    setBackgroundColor(Color.parseColor("#0B1528"))
                    textSize = 11f
                    setTypeface(null, Typeface.BOLD)
                    setPadding(dp(activity, 10), dp(activity, 5), dp(activity, 10), dp(activity, 5))
                }
                val img = ImageView(activity).apply {
                    scaleType = ImageView.ScaleType.FIT_CENTER
                    setBackgroundColor(Color.WHITE)
                }
                card.addView(badge)
                card.addView(img)
                pageCards.add(card)
                pageImages.add(img)
                shell.pagesContainer.addView(card)
            }

            updateCardDimensions()
            shell.loadingText.text = "Rendering page 1…"

            shell.vScroll.setOnScrollChangeListener { _, _, _, _, _ -> scheduleVisibleUpdate() }
            shell.hScroll.setOnScrollChangeListener { _, _, _, _, _ -> scheduleVisibleUpdate() }

            shell.orientBtn.setOnClickListener {
                isHorizontal = !isHorizontal
                (shell.pagesContainer.parent as? ViewGroup)?.removeView(shell.pagesContainer)
                if (isHorizontal) {
                    shell.orientBtn.text = "⇄ Horiz"
                    shell.pagesContainer.orientation = LinearLayout.HORIZONTAL
                    shell.vScroll.visibility = View.GONE
                    shell.hScroll.visibility = View.VISIBLE
                    shell.hScroll.addView(shell.pagesContainer)
                } else {
                    shell.orientBtn.text = "⇅ Vert"
                    shell.pagesContainer.orientation = LinearLayout.VERTICAL
                    shell.hScroll.visibility = View.GONE
                    shell.vScroll.visibility = View.VISIBLE
                    shell.vInnerHScroll.removeAllViews()
                    shell.vInnerHScroll.addView(shell.pagesContainer)
                }
                updateCardDimensions()
                scheduleVisibleUpdate()
            }

            shell.zoomInBtn.setOnClickListener {
                zoomFactor = min(2.2f, zoomFactor + 0.3f)
                shell.zoomLabel.text = "${(zoomFactor * 100).roundToInt()}%"
                updateCardDimensions()
                scheduleVisibleUpdate()
            }
            shell.zoomOutBtn.setOnClickListener {
                zoomFactor = max(1.0f, zoomFactor - 0.3f)
                shell.zoomLabel.text = "${(zoomFactor * 100).roundToInt()}%"
                updateCardDimensions()
                scheduleVisibleUpdate()
            }

            wireOfflineButton(activity, shell, offlineKey, title, "application/pdf", pdfBytes)

            // Kick off immediate Page 1 & 2 render so user never stares at a spinner
            requestPageRender(0)
            if (pageCount > 1) requestPageRender(1)
            shell.pagesContainer.post { updateVisibleWindow() }
        }
    }

    private fun showErrorState(
        activity: Activity,
        shell: ViewerShell,
        heading: String,
        detail: String,
        sourceUrl: String
    ) {
        activity.runOnUiThread {
            if (shell.dismissed) return@runOnUiThread
            shell.loadingBox.visibility = View.GONE
            shell.bottomBar.visibility = View.GONE
            shell.errorBox.visibility = View.VISIBLE
            shell.errorTitle.text = heading
            shell.errorDetail.text = detail
            shell.statusLabel.text = "Error"
            shell.retryBtn.visibility = if (sourceUrl.isNotBlank()) View.VISIBLE else View.GONE
            shell.browserBtn.visibility = if (sourceUrl.startsWith("http://") || sourceUrl.startsWith("https://")) View.VISIBLE else View.GONE
        }
    }

    private fun openInExternalBrowser(activity: Activity, url: String) {
        val clean = url.trim()
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) return
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(clean)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (_: Throwable) {
            Toast.makeText(activity, "No browser app available to open this link.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun createShellDialog(activity: Activity, title: String, sourceUrl: String): ViewerShell {
        val dialog = Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        DrmSecurityManager.protectDialog(dialog)

        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#050C1B"))
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        DrmSecurityManager.hardenProtectedView(root)

        val topBar = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0B1528"))
            setPadding(dp(activity, 12), dp(activity, 10), dp(activity, 10), dp(activity, 10))
        }

        val titleCol = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val titleView = TextView(activity).apply {
            text = title.ifBlank { "Document Viewer" }
            setTextColor(Color.parseColor("#F8FAFC"))
            textSize = 14f
            setTypeface(null, Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        val statusLabel = TextView(activity).apply {
            text = "Loading…"
            setTextColor(Color.parseColor("#38BDF8"))
            textSize = 11f
            maxLines = 1
        }
        titleCol.addView(titleView)
        titleCol.addView(statusLabel)

        val orientBtn = Button(activity).apply {
            text = "⇅ Vert"
            isAllCaps = false
            setTextColor(Color.parseColor("#E2E8F0"))
            background = roundedBg("#1E293B", dp(activity, 8).toFloat(), "#334155", dp(activity, 1))
            textSize = 11f
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            setPadding(dp(activity, 10), dp(activity, 6), dp(activity, 10), dp(activity, 6))
        }

        val offlineBtn = Button(activity).apply {
            text = "⬇ Offline"
            isAllCaps = false
            setTextColor(Color.parseColor("#052E16"))
            background = roundedBg("#34D399", dp(activity, 8).toFloat())
            textSize = 11f
            setTypeface(null, Typeface.BOLD)
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            setPadding(dp(activity, 10), dp(activity, 6), dp(activity, 10), dp(activity, 6))
        }

        val closeBtn = Button(activity).apply {
            text = "✕"
            setTextColor(Color.WHITE)
            background = roundedBg("#DC2626", dp(activity, 8).toFloat())
            textSize = 13f
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            setPadding(dp(activity, 11), dp(activity, 5), dp(activity, 11), dp(activity, 5))
            setOnClickListener { dialog.dismiss() }
        }

        val btnLp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            marginStart = dp(activity, 6)
        }
        topBar.addView(titleCol)
        topBar.addView(orientBtn, btnLp)
        topBar.addView(offlineBtn, btnLp)
        topBar.addView(closeBtn, btnLp)
        root.addView(topBar)

        val frame = FrameLayout(activity).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            setBackgroundColor(Color.parseColor("#050C1B"))
        }

        val pagesContainer = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(activity, 10), dp(activity, 12), dp(activity, 10), dp(activity, 28))
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }

        val vInnerHScroll = HorizontalScrollView(activity).apply {
            isFillViewport = true
            isHorizontalScrollBarEnabled = true
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        vInnerHScroll.addView(pagesContainer)

        val vScroll = ScrollView(activity).apply {
            isFillViewport = true
            setBackgroundColor(Color.parseColor("#050C1B"))
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        vScroll.addView(vInnerHScroll)

        val hScroll = HorizontalScrollView(activity).apply {
            isFillViewport = true
            visibility = View.GONE
            setBackgroundColor(Color.parseColor("#050C1B"))
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }

        val loadingBox = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            background = roundedBg("#0B1528", dp(activity, 16).toFloat(), "#1E3A5F", dp(activity, 1))
            setPadding(dp(activity, 28), dp(activity, 22), dp(activity, 28), dp(activity, 22))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }
        val spinner = ProgressBar(activity)
        val loadingText = TextView(activity).apply {
            text = "Loading PDF…"
            setTextColor(Color.parseColor("#E2E8F0"))
            textSize = 13f
            setPadding(0, dp(activity, 10), 0, 0)
        }
        loadingBox.addView(spinner)
        loadingBox.addView(loadingText)

        val errorBox = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            visibility = View.GONE
            background = roundedBg("#0F1D36", dp(activity, 16).toFloat(), "#EF4444", dp(activity, 1))
            setPadding(dp(activity, 22), dp(activity, 20), dp(activity, 22), dp(activity, 20))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            ).apply {
                marginStart = dp(activity, 20)
                marginEnd = dp(activity, 20)
            }
        }
        val errorTitle = TextView(activity).apply {
            text = "Unable to open PDF"
            setTextColor(Color.parseColor("#FCA5A5"))
            textSize = 15f
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
        }
        val errorDetail = TextView(activity).apply {
            text = ""
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 12.5f
            gravity = Gravity.CENTER
            setPadding(0, dp(activity, 8), 0, dp(activity, 14))
        }
        val errBtnRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }
        val retryBtn = Button(activity).apply {
            text = "↻ Retry"
            isAllCaps = false
            setTextColor(Color.parseColor("#041221"))
            background = roundedBg("#38BDF8", dp(activity, 10).toFloat())
            textSize = 12.5f
            setTypeface(null, Typeface.BOLD)
            setPadding(dp(activity, 16), dp(activity, 8), dp(activity, 16), dp(activity, 8))
        }
        val browserBtn = Button(activity).apply {
            text = "↗ Open in Browser"
            isAllCaps = false
            setTextColor(Color.parseColor("#E2E8F0"))
            background = roundedBg("#1E293B", dp(activity, 10).toFloat(), "#475569", dp(activity, 1))
            textSize = 12.5f
            setPadding(dp(activity, 14), dp(activity, 8), dp(activity, 14), dp(activity, 8))
            visibility = if (sourceUrl.startsWith("http://") || sourceUrl.startsWith("https://")) View.VISIBLE else View.GONE
        }
        errBtnRow.addView(retryBtn)
        errBtnRow.addView(browserBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            marginStart = dp(activity, 10)
        })
        errorBox.addView(errorTitle)
        errorBox.addView(errorDetail)
        errorBox.addView(errBtnRow)

        frame.addView(vScroll)
        frame.addView(hScroll)
        frame.addView(loadingBox)
        frame.addView(errorBox)
        root.addView(frame)

        val bottomBar = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            visibility = View.GONE
            setBackgroundColor(Color.parseColor("#0B1528"))
            setPadding(dp(activity, 14), dp(activity, 8), dp(activity, 14), dp(activity, 8))
        }
        val pageLabel = TextView(activity).apply {
            text = "Page 1 / 1"
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 12f
            setTypeface(null, Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val zoomOutBtn = Button(activity).apply {
            text = "−"
            setTextColor(Color.WHITE)
            background = roundedBg("#1E293B", dp(activity, 8).toFloat())
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            setPadding(dp(activity, 14), dp(activity, 4), dp(activity, 14), dp(activity, 4))
        }
        val zoomLabel = TextView(activity).apply {
            text = "100%"
            setTextColor(Color.parseColor("#38BDF8"))
            textSize = 12f
            setTypeface(null, Typeface.BOLD)
            setPadding(dp(activity, 10), 0, dp(activity, 10), 0)
        }
        val zoomInBtn = Button(activity).apply {
            text = "+"
            setTextColor(Color.WHITE)
            background = roundedBg("#1E293B", dp(activity, 8).toFloat())
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            setPadding(dp(activity, 14), dp(activity, 4), dp(activity, 14), dp(activity, 4))
        }
        bottomBar.addView(pageLabel)
        bottomBar.addView(zoomOutBtn)
        bottomBar.addView(zoomLabel)
        bottomBar.addView(zoomInBtn)
        root.addView(bottomBar)

        dialog.setContentView(root)
        dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        DrmSecurityManager.protectDialog(dialog)

        val shell = ViewerShell(
            dialog = dialog,
            frame = frame,
            vScroll = vScroll,
            vInnerHScroll = vInnerHScroll,
            hScroll = hScroll,
            pagesContainer = pagesContainer,
            statusLabel = statusLabel,
            loadingBox = loadingBox,
            loadingText = loadingText,
            errorBox = errorBox,
            errorTitle = errorTitle,
            errorDetail = errorDetail,
            retryBtn = retryBtn,
            browserBtn = browserBtn,
            bottomBar = bottomBar,
            pageLabel = pageLabel,
            zoomOutBtn = zoomOutBtn,
            zoomLabel = zoomLabel,
            zoomInBtn = zoomInBtn,
            orientBtn = orientBtn,
            offlineBtn = offlineBtn
        )
        dialog.setOnDismissListener {
            shell.dismissed = true
            try { shell.activeCleanup?.invoke() } catch (_: Throwable) {}
            shell.activeCleanup = null
        }
        return shell
    }
}
