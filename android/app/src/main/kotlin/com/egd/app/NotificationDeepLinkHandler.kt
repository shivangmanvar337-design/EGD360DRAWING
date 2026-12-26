package com.egd.app

import android.content.Intent

data class ValidatedNotificationRoute(
    val destination: String,
    val type: String,
    val chapterId: String,
    val folderId: String,
    val folderName: String,
    val contentId: String,
    val notificationId: String,
    val category: String
)

object NotificationDeepLinkHandler {
    private val ALLOWED_DESTINATIONS = setOf(
        "HOME", "CHAPTER", "FOLDER", "CONTENT", "SYLLABUS", "OFFLINE", "AI_TUTOR"
    )

    @Volatile private var lastHandledNotificationId: String = ""

    fun parseAndValidate(intent: Intent?): ValidatedNotificationRoute? {
        if (intent == null) return null
        val rawDest = (intent.getStringExtra("destination") ?: intent.getStringExtra("deepLink") ?: "").trim()
        val rawType = (intent.getStringExtra("type") ?: intent.getStringExtra("notificationType") ?: "").trim()
        val chapterId = (intent.getStringExtra("chapterId") ?: intent.getStringExtra("targetChapterId") ?: "").trim()
        val folderId = (intent.getStringExtra("folderId") ?: "").trim()
        val folderName = (intent.getStringExtra("targetFolder") ?: "Sheet Questions").trim().ifBlank { "Sheet Questions" }
        val contentId = (intent.getStringExtra("contentId") ?: intent.getStringExtra("targetContentId") ?: "").trim()
        val notifId = (intent.getStringExtra("notification_id") ?: intent.getStringExtra("notificationId") ?: "").trim()
        val category = (intent.getStringExtra("category") ?: "").trim()

        if (rawDest.isBlank() && rawType.isBlank() && chapterId.isBlank() && folderId.isBlank() && contentId.isBlank() && notifId.isBlank()) {
            return null
        }

        if (notifId.isNotBlank() && notifId == lastHandledNotificationId) {
            return null
        }
        if (notifId.isNotBlank()) {
            lastHandledNotificationId = notifId
        }

        val normalizedDest = rawDest.uppercase().let { d ->
            when {
                d in ALLOWED_DESTINATIONS -> d
                contentId.isNotBlank() -> "CONTENT"
                folderId.isNotBlank() -> "FOLDER"
                chapterId.isNotBlank() -> "CHAPTER"
                else -> "HOME"
            }
        }

        val safeChapter = if (chapterId.matches(Regex("^[A-Za-z0-9_-]{1,32}$"))) chapterId else "1"
        val safeFolderId = if (folderId.matches(Regex("^[A-Za-z0-9_-]{1,64}$"))) folderId else ""
        val safeContentId = if (contentId.matches(Regex("^[A-Za-z0-9_-]{1,64}$"))) contentId else ""

        return ValidatedNotificationRoute(
            destination = normalizedDest,
            type = rawType.take(40),
            chapterId = safeChapter,
            folderId = safeFolderId,
            folderName = folderName.take(64),
            contentId = safeContentId,
            notificationId = notifId.take(64),
            category = category.take(40)
        )
    }
}
