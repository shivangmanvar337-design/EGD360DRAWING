package com.egd.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Collections
import java.util.LinkedHashMap

object NotificationHelper {
    private const val TAG = "NotificationHelper"
    private const val CONNECT_TIMEOUT_MS = 7_000
    private const val READ_TIMEOUT_MS = 7_000
    private const val MAX_IMAGE_BYTES = 4 * 1024 * 1024 // 4 MB hard cap
    private const val MAX_POSTER_WIDTH = 1024
    private const val MAX_ICON_SIZE = 256

    private val recentIds = Collections.synchronizedMap(object : LinkedHashMap<String, Long>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Long>?): Boolean = size > 50
    })

    private fun downloadSafeBitmap(rawUrl: String, maxDim: Int): Bitmap? {
        val clean = rawUrl.trim()
        if (!clean.startsWith("https://", true) && !clean.startsWith("http://", true)) return null
        var conn: HttpURLConnection? = null
        return try {
            val url = URL(clean)
            if (url.host.isNullOrBlank()) return null
            conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                useCaches = false
                instanceFollowRedirects = true
                doInput = true
                connect()
            }
            if (conn.responseCode !in 200..299) return null
            val bytes = conn.inputStream.use { inp ->
                val baos = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0
                while (true) {
                    val n = inp.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > MAX_IMAGE_BYTES) return null
                    baos.write(buf, 0, n)
                }
                baos.toByteArray()
            }
            if (bytes.isEmpty()) return null

            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

            var sample = 1
            while (bounds.outWidth / sample > maxDim * 2 || bounds.outHeight / sample > maxDim * 2) {
                sample *= 2
            }
            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
            val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts) ?: return null
            if (decoded.width > maxDim && decoded.width > 0) {
                val ratio = maxDim.toFloat() / decoded.width.toFloat()
                val h = (decoded.height * ratio).toInt().coerceAtLeast(1)
                val scaled = Bitmap.createScaledBitmap(decoded, maxDim, h, true)
                if (scaled !== decoded) decoded.recycle()
                scaled
            } else decoded
        } catch (e: Exception) {
            Log.w(TAG, "Image download skipped: ${e.javaClass.simpleName}")
            null
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun loadAppIconFallback(context: Context): Bitmap? {
        return try {
            BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
        } catch (_: Exception) { null }
    }

    fun show(
        context: Context,
        title: String,
        body: String,
        chapterId: String = "1",
        folderName: String = "Sheet Questions",
        contentId: String = "",
        deepLink: String = "HOME",
        notificationId: String = "",
        notificationType: String = "",
        category: String = "",
        folderId: String = "",
        imageUrl: String = "",
        iconUrl: String = ""
    ) {
        val appCtx = context.applicationContext
        NotificationChannelManager.ensureChannel(appCtx)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return
            }
        }

        // Duplicate notification guard using stable notification_id / messageId
        val dedupKey = notificationId.trim()
        if (dedupKey.isNotBlank()) {
            val prev = recentIds[dedupKey]
            val now = System.currentTimeMillis()
            if (prev != null && now - prev < 60_000L) return
            recentIds[dedupKey] = now
        }

        val safeTitle = title.trim().ifBlank { "EGD Drafting Studio" }
        val safeBody = body.trim().ifBlank { "You have a new update." }
        val notifIntId = if (dedupKey.isNotBlank()) dedupKey.hashCode() else (System.currentTimeMillis() and 0x7FFFFFFF).toInt()

        val posterBitmap = if (imageUrl.isNotBlank()) downloadSafeBitmap(imageUrl, MAX_POSTER_WIDTH) else null
        val iconBitmap = when {
            iconUrl.isNotBlank() -> downloadSafeBitmap(iconUrl, MAX_ICON_SIZE) ?: posterBitmap ?: loadAppIconFallback(appCtx)
            posterBitmap != null -> posterBitmap
            else -> loadAppIconFallback(appCtx)
        }

        val intent = Intent(appCtx, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("destination", deepLink.ifBlank { "HOME" })
            putExtra("deepLink", deepLink.ifBlank { "HOME" })
            putExtra("type", notificationType)
            putExtra("notificationType", notificationType)
            putExtra("chapterId", chapterId)
            putExtra("targetChapterId", chapterId)
            putExtra("folderId", folderId)
            putExtra("targetFolder", folderName)
            putExtra("contentId", contentId)
            putExtra("targetContentId", contentId)
            putExtra("notification_id", notificationId)
            putExtra("notificationId", notificationId)
            putExtra("category", category)
        }

        val pendingIntent = PendingIntent.getActivity(
            appCtx,
            notifIntId,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val builder = NotificationCompat.Builder(appCtx, NotificationChannelManager.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(appCtx, R.color.notification_color))
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        if (iconBitmap != null) {
            builder.setLargeIcon(iconBitmap)
        }

        if (posterBitmap != null) {
            builder.setStyle(
                NotificationCompat.BigPictureStyle()
                    .bigPicture(posterBitmap)
                    .bigLargeIcon(null as Bitmap?)
                    .setBigContentTitle(safeTitle)
                    .setSummaryText(safeBody)
            )
        } else {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(safeBody))
        }

        try {
            NotificationManagerCompat.from(appCtx).notify(notifIntId, builder.build())
        } catch (e: SecurityException) {
            Log.w(TAG, "Notification post skipped (permission): ${e.message}")
        }
    }
}
