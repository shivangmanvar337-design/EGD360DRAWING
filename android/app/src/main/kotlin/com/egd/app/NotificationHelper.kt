package com.egd.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.net.HttpURLConnection
import java.net.URL

object NotificationHelper {
    private fun downloadNotificationBitmap(imageUrl: String): Bitmap? {
        val clean = imageUrl.trim()
        if (!clean.startsWith("https://", ignoreCase = true) && !clean.startsWith("http://", ignoreCase = true)) {
            return null
        }
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(clean).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                instanceFollowRedirects = true
                doInput = true
                connect()
            }
            if (conn.responseCode !in 200..299) return null
            val raw = conn.inputStream.use { BitmapFactory.decodeStream(it) } ?: return null
            // Scale down oversized images so Android RemoteViews never drops the notification
            val maxW = 1024
            if (raw.width > maxW && raw.width > 0) {
                val ratio = maxW.toFloat() / raw.width.toFloat()
                val targetH = (raw.height * ratio).toInt().coerceAtLeast(1)
                val scaled = Bitmap.createScaledBitmap(raw, maxW, targetH, true)
                if (scaled !== raw) raw.recycle()
                scaled
            } else {
                raw
            }
        } catch (_: Exception) {
            null
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    fun show(
        context: Context,
        title: String,
        body: String,
        chapterId: String = "1",
        folderName: String = "Sheet Questions",
        contentId: String = "",
        deepLink: String = "",
        notificationId: String = "",
        notificationType: String = "",
        category: String = "",
        folderId: String = "",
        imageUrl: String = ""
    ) {
        NotificationChannelManager.ensureChannel(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val appCtx = context.applicationContext
        val postNotification: (Bitmap?) -> Unit = { bitmap ->
            val intent = Intent(appCtx, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("targetChapterId", chapterId)
                putExtra("targetFolder", folderName)
                putExtra("targetContentId", contentId)
                putExtra("deepLink", deepLink)
                putExtra("notificationId", notificationId)
                putExtra("notificationType", notificationType)
                putExtra("category", category)
                putExtra("folderId", folderId)
                putExtra("imageUrl", imageUrl)
            }
            val notifIntId = System.currentTimeMillis().toInt()
            val pi = PendingIntent.getActivity(
                appCtx,
                notifIntId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val builder = NotificationCompat.Builder(appCtx, NotificationChannelManager.CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi)

            if (bitmap != null) {
                builder
                    .setLargeIcon(bitmap)
                    .setStyle(
                        NotificationCompat.BigPictureStyle()
                            .bigPicture(bitmap)
                            .bigLargeIcon(null as Bitmap?)
                            .setBigContentTitle(title)
                            .setSummaryText(body)
                    )
            } else {
                builder.setStyle(NotificationCompat.BigTextStyle().bigText(body))
            }

            try {
                NotificationManagerCompat.from(appCtx).notify(notifIntId, builder.build())
            } catch (_: SecurityException) {}
        }

        val cleanUrl = imageUrl.trim()
        if (cleanUrl.startsWith("https://", ignoreCase = true) || cleanUrl.startsWith("http://", ignoreCase = true)) {
            Thread {
                val bmp = downloadNotificationBitmap(cleanUrl)
                postNotification(bmp)
            }.start()
        } else {
            postNotification(null)
        }
    }
}
