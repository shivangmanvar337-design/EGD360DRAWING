package com.egd.app

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class AppFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        if (BuildConfig.DEBUG) {
            Log.d("FCM_SETUP", "FCM Registration Token refreshed: $token")
        }
        FirebaseDeviceRegistrationManager.fetchAndRegister(applicationContext, overrideToken = token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val d = remoteMessage.data
        val n = remoteMessage.notification

        // Strict targetUid guard: never show another student's individual notification
        val dataTargetUid = (d["targetUid"] ?: d["uid"] ?: "").trim()
        val dataAudience = (d["recipientType"] ?: d["targetAudience"] ?: "").trim().lowercase()
        val isTargetedPayload = dataAudience in setOf("individual", "user", "single", "selected", "selected_users")
        if (isTargetedPayload || (dataTargetUid.isNotBlank() && !dataTargetUid.equals("all", ignoreCase = true))) {
            val currentUid = try {
                FirebaseAuth.getInstance().currentUser?.uid.orEmpty().trim()
            } catch (_: Exception) { "" }
            if (currentUid.isBlank() || dataTargetUid.isBlank() || dataTargetUid != currentUid) {
                if (BuildConfig.DEBUG) {
                    Log.d("FCM_SETUP", "Ignored targeted notification for non-matching UID")
                }
                return
            }
        }

        val title = (d["title"] ?: n?.title).orEmpty().trim().ifBlank { "EGD Drafting Studio" }
        val body = (d["body"] ?: n?.body).orEmpty().trim().ifBlank { "You have a new update." }
        val imageUrl = (d["image_url"] ?: d["imageUrl"] ?: d["image"] ?: n?.imageUrl?.toString()).orEmpty().trim()
        val iconUrl = (d["icon_url"] ?: d["iconUrl"]).orEmpty().trim()
        val notifId = (d["notification_id"] ?: d["notificationId"] ?: remoteMessage.messageId).orEmpty().trim()
        val type = (d["type"] ?: d["notificationType"]).orEmpty().trim()
        val destination = (d["destination"] ?: d["deepLink"]).orEmpty().trim().ifBlank { "HOME" }
        val chapterId = (d["chapterId"] ?: d["targetChapterId"]).orEmpty().trim()
        val folderId = (d["folderId"]).orEmpty().trim()
        val folderName = (d["targetFolder"]).orEmpty().trim().ifBlank { "Sheet Questions" }
        val contentId = (d["contentId"] ?: d["targetContentId"]).orEmpty().trim()
        val category = (d["category"]).orEmpty().trim()

        // onMessageReceived runs on a background FCM worker thread; safe bounded download runs here
        NotificationHelper.show(
            context = applicationContext,
            title = title,
            body = body,
            chapterId = chapterId.ifBlank { "1" },
            folderName = folderName,
            contentId = contentId,
            deepLink = destination,
            notificationId = notifId,
            notificationType = type,
            category = category,
            folderId = folderId,
            imageUrl = imageUrl,
            iconUrl = iconUrl
        )
    }
}
