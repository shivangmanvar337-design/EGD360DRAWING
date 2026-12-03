package com.egd360.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannelManager {
    const val CHANNEL_ID = "egd_push_channel"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "EGD Drafting Studio Notifications",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Push notifications, new EGD questions, and announcements"
                enableVibration(true)
            }
            nm.createNotificationChannel(channel)
        }
    }
}
