package com.egd.app

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.cloudinary.android.MediaManager
import com.cloudinary.android.UploadRequest
import com.cloudinary.android.callback.ErrorInfo
import com.cloudinary.android.callback.UploadCallback

/**
 * Reusable Cloudinary unsigned upload helper for GTU STUDY SEM 1 DEVELOPER (Android).
 *
 * Uses [MediaManager] with `resource_type = "auto"` so images, PDFs, and videos
 * all upload through the same unsigned preset without hitting Firebase Storage quotas.
 */
object CloudUploader {

    const val CLOUD_NAME = "hvbi7mc1"
    const val UPLOAD_PRESET = "Engineering Graphics and Design"

    @Volatile
    private var initialized: Boolean = false
    private val mainHandler = Handler(Looper.getMainLooper())

    interface Callback {
        fun onStart(requestId: String) {}
        fun onProgress(bytes: Long, totalBytes: Long, percent: Int) {}
        fun onSuccess(secureUrl: String, publicId: String, resultData: Map<*, *>)
        fun onError(errorMessage: String, errorCode: Int = ErrorInfo.UNKNOWN_ERROR)
        fun onReschedule(errorMessage: String, errorCode: Int = ErrorInfo.UNKNOWN_ERROR) {}
    }

    /**
     * Safely initializes [MediaManager] exactly once using the application context.
     * Guards against [IllegalStateException] if already initialized elsewhere.
     */
    @Synchronized
    fun init(context: Context, cloudName: String = CLOUD_NAME): MediaManager {
        if (!initialized) {
            try {
                // If MediaManager was already initialized outside this helper, reuse it.
                val existing = MediaManager.get()
                initialized = true
                return existing
            } catch (_: IllegalStateException) {
                // Not initialized yet; proceed to initialize below.
            }

            val config = hashMapOf<String, Any>(
                "cloud_name" to cloudName,
                "secure" to true
            )
            try {
                MediaManager.init(context.applicationContext, config)
            } catch (_: IllegalStateException) {
                // Already initialized concurrently; safe to ignore and reuse existing instance.
            }
            initialized = true
        }
        return MediaManager.get()
    }

    /**
     * Performs an unsigned upload from a content or file [Uri].
     */
    fun upload(
        context: Context,
        fileUri: Uri,
        uploadPreset: String = UPLOAD_PRESET,
        cloudName: String = CLOUD_NAME,
        options: Map<String, Any> = emptyMap(),
        callback: Callback
    ): String {
        val manager = init(context, cloudName)
        return dispatchRequest(manager.upload(fileUri), uploadPreset, options, callback)
    }

    /**
     * Performs an unsigned upload from a local file path string.
     */
    fun upload(
        context: Context,
        filePath: String,
        uploadPreset: String = UPLOAD_PRESET,
        cloudName: String = CLOUD_NAME,
        options: Map<String, Any> = emptyMap(),
        callback: Callback
    ): String {
        if (filePath.isBlank()) {
            runOnMain { callback.onError("File path is empty.", ErrorInfo.FILE_DOES_NOT_EXIST) }
            return ""
        }
        val manager = init(context, cloudName)
        return dispatchRequest(manager.upload(filePath), uploadPreset, options, callback)
    }

    /**
     * Convenience Kotlin lambda overload for uploading a [Uri].
     */
    fun uploadUri(
        context: Context,
        fileUri: Uri,
        uploadPreset: String = UPLOAD_PRESET,
        cloudName: String = CLOUD_NAME,
        options: Map<String, Any> = emptyMap(),
        onStart: (requestId: String) -> Unit = {},
        onProgress: (percent: Int) -> Unit = {},
        onSuccess: (secureUrl: String) -> Unit,
        onError: (errorMessage: String) -> Unit
    ): String {
        return upload(
            context = context,
            fileUri = fileUri,
            uploadPreset = uploadPreset,
            cloudName = cloudName,
            options = options,
            callback = object : Callback {
                override fun onStart(requestId: String) = onStart(requestId)
                override fun onProgress(bytes: Long, totalBytes: Long, percent: Int) = onProgress(percent)
                override fun onSuccess(secureUrl: String, publicId: String, resultData: Map<*, *>) = onSuccess(secureUrl)
                override fun onError(errorMessage: String, errorCode: Int) = onError(errorMessage)
            }
        )
    }

    /**
     * Convenience Kotlin lambda overload for uploading a local file path.
     */
    fun uploadFilePath(
        context: Context,
        filePath: String,
        uploadPreset: String = UPLOAD_PRESET,
        cloudName: String = CLOUD_NAME,
        options: Map<String, Any> = emptyMap(),
        onStart: (requestId: String) -> Unit = {},
        onProgress: (percent: Int) -> Unit = {},
        onSuccess: (secureUrl: String) -> Unit,
        onError: (errorMessage: String) -> Unit
    ): String {
        return upload(
            context = context,
            filePath = filePath,
            uploadPreset = uploadPreset,
            cloudName = cloudName,
            options = options,
            callback = object : Callback {
                override fun onStart(requestId: String) = onStart(requestId)
                override fun onProgress(bytes: Long, totalBytes: Long, percent: Int) = onProgress(percent)
                override fun onSuccess(secureUrl: String, publicId: String, resultData: Map<*, *>) = onSuccess(secureUrl)
                override fun onError(errorMessage: String, errorCode: Int) = onError(errorMessage)
            }
        )
    }

    /**
     * Cancels an active upload request by its Cloudinary request ID.
     */
    fun cancel(requestId: String) {
        if (requestId.isBlank() || !initialized) return
        try {
            MediaManager.get().cancelRequest(requestId)
        } catch (_: IllegalStateException) {
            // Ignored if MediaManager is not initialized.
        }
    }

    private fun dispatchRequest(
        request: UploadRequest<*>,
        uploadPreset: String,
        extraOptions: Map<String, Any>,
        callback: Callback
    ): String {
        if (uploadPreset.isBlank()) {
            runOnMain { callback.onError("Upload preset is missing.", ErrorInfo.OPTIONS_FAILURE) }
            return ""
        }

        request
            .unsigned(uploadPreset)
            .option("resource_type", "auto")

        for ((key, value) in extraOptions) {
            if (key.isNotBlank()) {
                request.option(key, value)
            }
        }

        return request
            .callback(object : UploadCallback {
                override fun onStart(requestId: String?) {
                    runOnMain { callback.onStart(requestId.orEmpty()) }
                }

                override fun onProgress(requestId: String?, bytes: Long, totalBytes: Long) {
                    val percent = if (totalBytes > 0L) {
                        ((bytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                    } else {
                        0
                    }
                    runOnMain { callback.onProgress(bytes, totalBytes, percent) }
                }

                override fun onSuccess(requestId: String?, resultData: Map<*, *>?) {
                    val safeMap = resultData ?: emptyMap<Any?, Any?>()
                    val secureUrl = (safeMap["secure_url"] as? String).orEmpty().trim()
                    val publicId = (safeMap["public_id"] as? String).orEmpty().trim()
                    if (secureUrl.isEmpty()) {
                        runOnMain {
                            callback.onError(
                                "Upload finished but Cloudinary did not return a secure_url.",
                                ErrorInfo.UNKNOWN_ERROR
                            )
                        }
                        return
                    }
                    runOnMain {
                        callback.onProgress(1L, 1L, 100)
                        callback.onSuccess(secureUrl, publicId, safeMap)
                    }
                }

                override fun onError(requestId: String?, error: ErrorInfo?) {
                    val code = error?.code ?: ErrorInfo.UNKNOWN_ERROR
                    val message = error?.description?.takeIf { it.isNotBlank() }
                        ?: "Cloudinary upload failed (code $code)."
                    runOnMain { callback.onError(message, code) }
                }

                override fun onReschedule(requestId: String?, error: ErrorInfo?) {
                    val code = error?.code ?: ErrorInfo.UNKNOWN_ERROR
                    val message = error?.description?.takeIf { it.isNotBlank() }
                        ?: "Upload paused and rescheduled (code $code)."
                    runOnMain { callback.onReschedule(message, code) }
                }
            })
            .dispatch()
    }

    private fun runOnMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            mainHandler.post(block)
        }
    }
}
