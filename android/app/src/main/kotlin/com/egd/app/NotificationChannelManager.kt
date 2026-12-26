package com.egd.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannelManager {
    const val CHANNEL_ID = "EGD_HIGH_IMPORTANCE_CHANNEL"
    private const val CHANNEL_NAME = "EGD Important Notifications"
    private const val CHANNEL_DESC = "Important educational updates, announcements and reminders."

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            // Do not recreate if channel already exists so user-modified settings are preserved
            if (nm.getNotificationChannel(CHANNEL_ID) != null) return
            val channel = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_HIGH).apply {
                description = CHANNEL_DESC
                enableVibration(true)
            }
            nm.createNotificationChannel(channel)
        }
    }
}
