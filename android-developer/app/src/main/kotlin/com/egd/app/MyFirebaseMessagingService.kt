package com.egd.app

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class MyFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        FirebaseDeviceRegistrationManager.fetchAndRegister(applicationContext, overrideToken = token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val d = remoteMessage.data
        // Strict targetUid guard: never show another user's individual notification
        val dataTargetUid = (d["targetUid"] ?: d["uid"] ?: "").trim()
        val dataAudience = (d["recipientType"] ?: d["targetAudience"] ?: "").trim().lowercase()
        val isTargetedPayload = dataAudience in setOf("individual", "user", "single", "selected", "selected_users")
        if (isTargetedPayload || (dataTargetUid.isNotBlank() && !dataTargetUid.equals("all", ignoreCase = true))) {
            val currentUid = try {
                FirebaseAuth.getInstance().currentUser?.uid.orEmpty().trim()
            } catch (_: Exception) { "" }
            if (currentUid.isBlank() || dataTargetUid.isBlank() || dataTargetUid != currentUid) {
                return
            }
        }
        val title = remoteMessage.notification?.title ?: d["title"] ?: "EGD Drafting Studio"
        val body = remoteMessage.notification?.body ?: d["body"] ?: "New EGD content published!"
        val imageUrl = remoteMessage.notification?.imageUrl?.toString()?.takeIf { it.isNotBlank() }
            ?: d["imageUrl"]
            ?: d["image"]
            ?: ""
        NotificationHelper.show(
            context = applicationContext,
            title = title,
            body = body,
            chapterId = d["chapterId"] ?: d["targetChapterId"] ?: "1",
            folderName = d["targetFolder"] ?: "Sheet Questions",
            contentId = d["contentId"] ?: "",
            deepLink = d["destination"] ?: d["deepLink"] ?: "",
            notificationId = d["notificationId"] ?: "",
            notificationType = d["type"] ?: "",
            category = d["category"] ?: "",
            folderId = d["folderId"] ?: "",
            imageUrl = imageUrl
        )
    }
}
