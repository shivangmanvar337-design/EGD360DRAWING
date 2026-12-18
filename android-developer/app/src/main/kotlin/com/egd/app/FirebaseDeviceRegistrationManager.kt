package com.egd.app

import android.content.Context
import android.os.Build
import android.provider.Settings
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import com.google.firebase.installations.FirebaseInstallations
import com.google.firebase.messaging.FirebaseMessaging

object FirebaseDeviceRegistrationManager {
    private const val TAG = "EgdFCM"
    private const val DB_ID = "ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9"
    private const val PREFS = "egd_fcm_prefs"

    fun getDeviceId(context: Context): String {
        val raw = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: "device"
        return "android_" + raw.take(24)
    }

    fun getCachedToken(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("fcmToken", "") ?: ""

    fun getCachedFid(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("fid", "") ?: ""

    private fun getAppVersionName(context: Context): String {
        return try {
            context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "3.8.2"
        } catch (_: Exception) {
            "3.8.2"
        }
    }

    fun subscribeToBroadcastTopics() {
        val fcm = FirebaseMessaging.getInstance()
        fcm.subscribeToTopic("all_users").addOnCompleteListener { t ->
            Log.d(TAG, "Topic all_users subscription: ${t.isSuccessful}")
        }
        // Keep legacy topic subscribed for backward compatibility
        fcm.subscribeToTopic("all_students")
    }

    fun fetchAndRegister(
        context: Context,
        overrideToken: String? = null,
        onReady: ((token: String, fid: String) -> Unit)? = null
    ) {
        val appCtx = context.applicationContext
        subscribeToBroadcastTopics()

        FirebaseInstallations.getInstance().id.addOnCompleteListener { fidTask ->
            val fid = if (fidTask.isSuccessful) fidTask.result.orEmpty() else ""
            val finish: (String) -> Unit = { token ->
                if (token.isNotBlank()) {
                    appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                        .putString("fcmToken", token)
                        .putString("fid", fid)
                        .apply()
                    onReady?.invoke(token, fid)
                    saveToFirestoreIfSignedIn(appCtx, fid, token)
                }
            }

            if (!overrideToken.isNullOrBlank()) {
                finish(overrideToken)
            } else {
                FirebaseMessaging.getInstance().token.addOnCompleteListener { tokTask ->
                    if (!tokTask.isSuccessful) {
                        Log.w(TAG, "Fetching FCM registration token failed", tokTask.exception)
                        return@addOnCompleteListener
                    }
                    val token = tokTask.result.orEmpty()
                    Log.d(TAG, "Real FCM token retrieved (len=${token.length})")
                    finish(token)
                }
            }
        }
    }

    private fun saveToFirestoreIfSignedIn(appCtx: Context, fid: String, fcmToken: String) {
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: return
        val deviceId = getDeviceId(appCtx)
        val db = FirebaseFirestore.getInstance(DB_ID)
        val docRef = db.collection("users").document(uid).collection("devices").document(deviceId)
        docRef.get().addOnCompleteListener { snap ->
            val exists = snap.isSuccessful && snap.result?.exists() == true
            val data = hashMapOf<String, Any>(
                "deviceId" to deviceId,
                "fid" to fid,
                "fcmToken" to fcmToken,
                "platform" to "android",
                "deviceName" to "${Build.MANUFACTURER} ${Build.MODEL}",
                "appVersion" to getAppVersionName(appCtx),
                "updatedAt" to FieldValue.serverTimestamp(),
                "isActive" to true,
                "notificationEnabled" to true,
                "tokenStatus" to "active",
                "topics" to listOf("all_users", "all_students")
            )
            if (!exists) data["createdAt"] = FieldValue.serverTimestamp()
            docRef.set(data, SetOptions.merge())
        }
    }
}
