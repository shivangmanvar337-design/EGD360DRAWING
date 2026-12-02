package com.egd360.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.FirebaseAuth
import java.util.concurrent.TimeUnit
import com.google.firebase.auth.PhoneMultiFactorInfo
import com.google.firebase.auth.PhoneMultiFactorGenerator
import com.google.firebase.auth.PhoneAuthProvider
import com.google.firebase.auth.PhoneAuthOptions
import com.google.firebase.auth.PhoneAuthCredential
import com.google.firebase.auth.MultiFactorResolver
import com.google.firebase.auth.FirebaseAuthMultiFactorException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.AuthCredential
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignIn
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.CookieManager
import android.widget.FrameLayout
import android.widget.Toast
import org.json.JSONObject
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var secureLockPrefs: SecureLockPrefs
    private lateinit var biometricAuthManager: BiometricAuthManager
    private lateinit var appLockManager: AppLockLifecycleManager
    private lateinit var appUpdateManager: AppUpdateManager
    private var latestToken: String = ""
    private var latestFid: String = ""
    private var pendingChapterId: String = ""
    private var pendingFolder: String = ""
    private var pendingContentId: String = ""
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraPhotoUri: Uri? = null
    private lateinit var googleSignInClient: GoogleSignInClient
    private var pendingGoogleCredential: AuthCredential? = null
    private var pendingGoogleEmail: String = ""

    private var pendingMfaResolver: MultiFactorResolver? = null
    private var pendingMfaVerificationId: String = ""

    private fun deliverNativeEmailAuthSuccess(fbUser: com.google.firebase.auth.FirebaseUser) {
        FirebaseDeviceRegistrationManager.fetchAndRegister(this@MainActivity)
        fbUser.getIdToken(true)
            .addOnSuccessListener { tokenRes ->
                val payload = JSONObject().apply {
                    put("uid", fbUser.uid)
                    put("email", fbUser.email ?: "")
                    put("name", fbUser.displayName ?: (fbUser.email ?: "Student").substringBefore("@"))
                    put("photoUrl", fbUser.photoUrl?.toString() ?: "")
                    put("idToken", tokenRes.token ?: "")
                    put("emailVerified", fbUser.isEmailVerified)
                }
                val jsArg = JSONObject.quote(payload.toString())
                runOnUiThread {
                    webView.evaluateJavascript("window.onAndroidNativeEmailAuthSuccess && window.onAndroidNativeEmailAuthSuccess($jsArg);", null)
                }
            }
            .addOnFailureListener { err ->
                deliverNativeEmailAuthError("TOKEN_FETCH_FAILED", err.javaClass.simpleName, "ID_TOKEN_REFRESH", err.message ?: "Failed to refresh Firebase ID token.")
            }
    }

    private fun deliverNativeEmailAuthError(code: String, exClass: String, stage: String, message: String) {
        val payload = JSONObject().apply {
            put("code", code)
            put("exceptionClass", exClass)
            put("stage", stage)
            put("message", message)
        }
        val jsArg = JSONObject.quote(payload.toString())
        runOnUiThread {
            webView.evaluateJavascript("window.onAndroidNativeEmailAuthError && window.onAndroidNativeEmailAuthError($jsArg);", null)
        }
    }

    inner class AndroidEmailMfaAuthBridge {
        @JavascriptInterface
        fun signInWithEmailAndPasswordNative(email: String, password: String) {
            val cleanEmail = email.trim()
            if (cleanEmail.isEmpty() || password.isEmpty()) {
                deliverNativeEmailAuthError("EMPTY_INPUT", "IllegalArgumentException", "INPUT_VALIDATION", "Please enter both email and password.")
                return
            }
            val auth = FirebaseAuth.getInstance()
            auth.signInWithEmailAndPassword(cleanEmail, password)
                .addOnSuccessListener { res ->
                    val user = res.user
                    if (user == null) {
                        deliverNativeEmailAuthError("USER_NULL", "IllegalStateException", "FIRST_FACTOR", "Authenticated user object unavailable.")
                        return@addOnSuccessListener
                    }
                    deliverNativeEmailAuthSuccess(user)
                }
                .addOnFailureListener { err ->
                    when (err) {
                        is FirebaseAuthMultiFactorException -> {
                            val resolver = err.resolver
                            pendingMfaResolver = resolver
                            val phoneHint = resolver.hints.filterIsInstance<PhoneMultiFactorInfo>().firstOrNull()
                            if (phoneHint == null) {
                                deliverNativeEmailAuthError("MFA_NO_PHONE_FACTOR", err.javaClass.simpleName, "MFA_HINT_LOOKUP", "MFA is enabled on this account, but no SMS phone second factor is enrolled.")
                                return@addOnFailureListener
                            }
                            runOnUiThread {
                                val callbacks = object : PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                                    override fun onVerificationCompleted(credential: PhoneAuthCredential) {
                                        val assertion = PhoneMultiFactorGenerator.getAssertion(credential)
                                        resolver.resolveSignIn(assertion)
                                            .addOnSuccessListener { mfaRes ->
                                                pendingMfaResolver = null
                                                pendingMfaVerificationId = ""
                                                val mfaUser = mfaRes.user
                                                if (mfaUser != null) deliverNativeEmailAuthSuccess(mfaUser)
                                                else deliverNativeEmailAuthError("MFA_USER_NULL", "IllegalStateException", "MFA_RESOLVE", "MFA sign-in succeeded but user was null.")
                                            }
                                            .addOnFailureListener { rErr ->
                                                deliverNativeEmailAuthError((rErr as? FirebaseAuthException)?.errorCode ?: "MFA_RESOLVE_FAILED", rErr.javaClass.simpleName, "MFA_RESOLVE", rErr.message ?: "Could not complete MFA sign-in.")
                                            }
                                    }

                                    override fun onVerificationFailed(fe: FirebaseException) {
                                        val fCode = (fe as? FirebaseAuthException)?.errorCode ?: "MFA_SMS_FAILED"
                                        deliverNativeEmailAuthError(fCode, fe.javaClass.simpleName, "MFA_SMS_SEND", fe.message ?: "Failed to send SMS MFA verification code.")
                                    }

                                    override fun onCodeSent(verificationId: String, token: PhoneAuthProvider.ForceResendingToken) {
                                        pendingMfaVerificationId = verificationId
                                        val masked = JSONObject.quote(phoneHint.phoneNumber ?: "Enrolled Phone")
                                        runOnUiThread {
                                            webView.evaluateJavascript("window.onAndroidMfaOtpRequired && window.onAndroidMfaOtpRequired($masked);", null)
                                        }
                                    }
                                }
                                val options = PhoneAuthOptions.newBuilder(auth)
                                    .setActivity(this@MainActivity)
                                    .setMultiFactorSession(resolver.session)
                                    .setMultiFactorHint(phoneHint)
                                    .setTimeout(60L, TimeUnit.SECONDS)
                                    .setCallbacks(callbacks)
                                    .build()
                                PhoneAuthProvider.verifyPhoneNumber(options)
                            }
                        }
                        is FirebaseAuthInvalidCredentialsException -> {
                            deliverNativeEmailAuthError(
                                err.errorCode,
                                err.javaClass.simpleName,
                                "FIRST_FACTOR",
                                "Invalid email or password (${err.errorCode}). If this account was linked to Google Sign-In, use 'Continue with Google' or reset your password via 'Forgot Password?'."
                            )
                        }
                        is FirebaseAuthInvalidUserException -> {
                            deliverNativeEmailAuthError(err.errorCode, err.javaClass.simpleName, "FIRST_FACTOR", "Account not found or disabled (${err.errorCode}).")
                        }
                        is FirebaseNetworkException -> {
                            deliverNativeEmailAuthError("NETWORK_ERROR", err.javaClass.simpleName, "FIRST_FACTOR", "Network error while contacting Firebase Authentication. Check internet and retry.")
                        }
                        is FirebaseAuthException -> {
                            deliverNativeEmailAuthError(err.errorCode, err.javaClass.simpleName, "FIRST_FACTOR", "Firebase Auth error (${err.errorCode}): ${err.message ?: "Login failed"}")
                        }
                        else -> {
                            deliverNativeEmailAuthError("UNKNOWN_AUTH_ERROR", err.javaClass.simpleName, "FIRST_FACTOR", err.message ?: "Unexpected login error.")
                        }
                    }
                }
        }

        @JavascriptInterface
        fun verifyMfaSmsCode(smsCode: String) {
            val resolver = pendingMfaResolver
            val verId = pendingMfaVerificationId
            val cleanCode = smsCode.trim()
            if (resolver == null || verId.isEmpty()) {
                deliverNativeEmailAuthError("MFA_SESSION_EXPIRED", "IllegalStateException", "MFA_VERIFY", "MFA session expired. Please enter your email and password again.")
                return
            }
            if (cleanCode.length < 4) {
                deliverNativeEmailAuthError("MFA_INVALID_CODE", "IllegalArgumentException", "MFA_VERIFY", "Please enter the 6-digit SMS verification code.")
                return
            }
            try {
                val credential = PhoneAuthProvider.getCredential(verId, cleanCode)
                val assertion = PhoneMultiFactorGenerator.getAssertion(credential)
                resolver.resolveSignIn(assertion)
                    .addOnSuccessListener { res ->
                        pendingMfaResolver = null
                        pendingMfaVerificationId = ""
                        val user = res.user
                        if (user != null) deliverNativeEmailAuthSuccess(user)
                        else deliverNativeEmailAuthError("MFA_USER_NULL", "IllegalStateException", "MFA_RESOLVE", "MFA sign-in succeeded but user unavailable.")
                    }
                    .addOnFailureListener { err ->
                        val fCode = (err as? FirebaseAuthException)?.errorCode ?: "MFA_WRONG_CODE"
                        deliverNativeEmailAuthError(fCode, err.javaClass.simpleName, "MFA_RESOLVE", err.message ?: "Incorrect or expired SMS verification code.")
                    }
            } catch (e: Exception) {
                deliverNativeEmailAuthError("MFA_ASSERTION_ERROR", e.javaClass.simpleName, "MFA_VERIFY", e.message ?: "Could not verify SMS code.")
            }
        }
    }

    @Volatile private var googleAuthInProgress: Boolean = false
    private var googleLoadingDialog: AlertDialog? = null

    private fun showGoogleLoadingDialog(msg: String) {
        runOnUiThread {
            dismissGoogleLoadingDialog()
            if (!isFinishing && !isDestroyed) {
                googleLoadingDialog = AlertDialog.Builder(this)
                    .setTitle("Google Sign-In")
                    .setMessage(msg)
                    .setCancelable(false)
                    .show()
            }
        }
    }

    private fun dismissGoogleLoadingDialog() {
        runOnUiThread {
            try { googleLoadingDialog?.dismiss() } catch (_: Exception) {}
            googleLoadingDialog = null
        }
    }

    private val googleSignInLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
        try {
            val account = task.getResult(ApiException::class.java)
            val googleIdToken = account?.idToken
            if (googleIdToken.isNullOrBlank()) {
                deliverGoogleAuthError(-1, "Google ID token was empty. Verify Web Client ID & Release SHA-1/SHA-256 in Firebase Console.")
                return@registerForActivityResult
            }
            showGoogleLoadingDialog("Verifying Google account with Firebase...")
            val credential = GoogleAuthProvider.getCredential(googleIdToken, null)
            FirebaseAuth.getInstance().signInWithCredential(credential)
                .addOnSuccessListener { authRes ->
                    val fbUser = authRes.user
                    if (fbUser == null) {
                        deliverGoogleAuthError(-2, "Firebase user unavailable after Google Sign-In.")
                        return@addOnSuccessListener
                    }
                    fbUser.getIdToken(true)
                        .addOnSuccessListener { tokenRes ->
                            dismissGoogleLoadingDialog()
                            googleAuthInProgress = false
                            val payload = JSONObject().apply {
                                put("uid", fbUser.uid)
                                put("email", fbUser.email ?: account.email ?: "")
                                put("name", fbUser.displayName ?: account.displayName ?: "Student")
                                put("photoUrl", fbUser.photoUrl?.toString() ?: account.photoUrl?.toString() ?: "")
                                put("idToken", tokenRes.token ?: "")
                                put("emailVerified", true)
                            }
                            FirebaseDeviceRegistrationManager.fetchAndRegister(this@MainActivity)
                            val jsArg = JSONObject.quote(payload.toString())
                            runOnUiThread {
                                webView.evaluateJavascript("window.onAndroidGoogleAuthResult && window.onAndroidGoogleAuthResult($jsArg);", null)
                            }
                        }
                        .addOnFailureListener { err ->
                            deliverGoogleAuthError(-3, err.message ?: "Failed to fetch Firebase ID token.")
                        }
                }
                .addOnFailureListener { err ->
                    dismissGoogleLoadingDialog()
                    googleAuthInProgress = false
                    if (err is FirebaseAuthUserCollisionException) {
                        pendingGoogleCredential = credential
                        pendingGoogleEmail = account.email ?: ""
                        val jsEmail = JSONObject.quote(pendingGoogleEmail)
                        runOnUiThread {
                            webView.evaluateJavascript("window.onAndroidGoogleLinkRequired && window.onAndroidGoogleLinkRequired($jsEmail);", null)
                        }
                    } else {
                        deliverGoogleAuthError(-4, err.message ?: "Firebase credential sign-in failed.")
                    }
                }
        } catch (e: ApiException) {
            val msg = when (e.statusCode) {
                7 -> "Network error during Google Sign-In. Check your internet connection and retry."
                10 -> "Google Sign-In config error (code 10): Confirm your Release SHA-1 & SHA-256 are added in Firebase Console -> Project Settings -> com.egd360.app, and download the updated google-services.json."
                12500 -> "Google Sign-In failed (code 12500): Enable Google Sign-In provider & Support Email in Firebase Console -> Authentication -> Sign-in method."
                12501 -> "Google Sign-In cancelled."
                else -> "Google Sign-In failed (code ${e.statusCode}): ${e.message ?: "Unknown error"}"
            }
            deliverGoogleAuthError(e.statusCode, msg)
        } catch (e: Exception) {
            deliverGoogleAuthError(-99, e.localizedMessage ?: "Unexpected Google Sign-In error.")
        }
    }

    private fun deliverGoogleAuthError(code: Int, message: String) {
        dismissGoogleLoadingDialog()
        googleAuthInProgress = false
        val jsMsg = JSONObject.quote(message)
        runOnUiThread {
            webView.evaluateJavascript("window.onAndroidGoogleAuthError && window.onAndroidGoogleAuthError($code, $jsMsg);", null)
            if (code != 12501 && !isFinishing && !isDestroyed) {
                val b = AlertDialog.Builder(this)
                    .setTitle("Google Sign-In")
                    .setMessage(message)
                    .setPositiveButton("OK", null)
                if (code == 7 || code == -3 || code == -4) {
                    b.setNeutralButton("RETRY") { _, _ ->
                        AndroidGoogleAuthBridge().startGoogleSignIn()
                    }
                }
                b.show()
            }
        }
    }

    inner class AndroidGoogleAuthBridge {
        @JavascriptInterface
        fun startGoogleSignIn() {
            if (googleAuthInProgress) return
            googleAuthInProgress = true
            runOnUiThread {
                try {
                    googleSignInClient.signOut().addOnCompleteListener {
                        googleSignInLauncher.launch(googleSignInClient.signInIntent)
                    }
                } catch (e: Exception) {
                    deliverGoogleAuthError(-5, e.message ?: "Could not launch Google Sign-In.")
                }
            }
        }

        @JavascriptInterface
        fun refreshFirebaseIdToken() {
            val user = FirebaseAuth.getInstance().currentUser
            if (user == null) {
                runOnUiThread {
                    webView.evaluateJavascript("window.onAndroidFirebaseTokenRefreshed && window.onAndroidFirebaseTokenRefreshed('');", null)
                }
                return
            }
            user.getIdToken(true)
                .addOnSuccessListener { res ->
                    val jsTok = JSONObject.quote(res.token ?: "")
                    runOnUiThread {
                        webView.evaluateJavascript("window.onAndroidFirebaseTokenRefreshed && window.onAndroidFirebaseTokenRefreshed($jsTok);", null)
                    }
                }
                .addOnFailureListener {
                    runOnUiThread {
                        webView.evaluateJavascript("window.onAndroidFirebaseTokenRefreshed && window.onAndroidFirebaseTokenRefreshed('');", null)
                    }
                }
        }


        @JavascriptInterface
        fun linkPendingGoogleWithPassword(email: String, password: String) {
            val cred = pendingGoogleCredential
            if (cred == null) {
                deliverGoogleAuthError(-10, "No pending Google credential found. Please tap Continue with Google again.")
                return
            }
            val cleanEmail = email.trim()
            FirebaseAuth.getInstance().signInWithEmailAndPassword(cleanEmail, password)
                .addOnSuccessListener { signInRes ->
                    val existingUser = signInRes.user
                    if (existingUser == null) {
                        deliverGoogleAuthError(-11, "Existing Firebase account could not be loaded.")
                        return@addOnSuccessListener
                    }
                    existingUser.linkWithCredential(cred)
                        .addOnSuccessListener { linkRes ->
                            pendingGoogleCredential = null
                            pendingGoogleEmail = ""
                            val linkedUser = linkRes.user ?: existingUser
                            FirebaseDeviceRegistrationManager.fetchAndRegister(this@MainActivity)
                            linkedUser.getIdToken(true)
                                .addOnSuccessListener { tokenRes ->
                                    val payload = JSONObject().apply {
                                        put("uid", linkedUser.uid)
                                        put("email", linkedUser.email ?: cleanEmail)
                                        put("name", linkedUser.displayName ?: cleanEmail.substringBefore("@"))
                                        put("photoUrl", linkedUser.photoUrl?.toString() ?: "")
                                        put("idToken", tokenRes.token ?: "")
                                        put("emailVerified", true)
                                        put("linked", true)
                                    }
                                    val jsArg = JSONObject.quote(payload.toString())
                                    runOnUiThread {
                                        webView.evaluateJavascript("window.onAndroidGoogleAuthResult && window.onAndroidGoogleAuthResult($jsArg);", null)
                                    }
                                }
                                .addOnFailureListener { err ->
                                    deliverGoogleAuthError(-12, err.message ?: "Linked account, but failed to fetch token.")
                                }
                        }
                        .addOnFailureListener { err ->
                            deliverGoogleAuthError(-13, err.message ?: "Could not link Google credential to existing account.")
                        }
                }
                .addOnFailureListener { err ->
                    deliverGoogleAuthError(-14, err.message ?: "Incorrect password for existing account.")
                }
        }

        @JavascriptInterface
        fun signOutGoogle() {
            runOnUiThread {
                try {
                    FirebaseAuth.getInstance().signOut()
                    googleSignInClient.signOut()
                } catch (_: Exception) {}
            }
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cb = filePathCallback
        val camUri = pendingCameraPhotoUri
        filePathCallback = null
        pendingCameraPhotoUri = null
        if (cb == null) return@registerForActivityResult
        if (result.resultCode == Activity.RESULT_OK) {
            val data = result.data
            val clip = data?.clipData
            if (clip != null && clip.itemCount > 0) {
                val uris = Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                cb.onReceiveValue(uris)
            } else if (data?.data != null) {
                cb.onReceiveValue(arrayOf(data.data!!))
            } else if (camUri != null) {
                cb.onReceiveValue(arrayOf(camUri))
            } else {
                cb.onReceiveValue(null)
            }
        } else {
            cb.onReceiveValue(null)
        }
    }

    inner class AndroidUpdateBridge {
        @JavascriptInterface
        fun checkForUpdates() {
            runOnUiThread {
                if (this@MainActivity::appUpdateManager.isInitialized) {
                    appUpdateManager.checkForUpdates(manualTrigger = true)
                }
            }
        }

        @JavascriptInterface
        fun getUpdateStatus(): String {
            return if (this@MainActivity::appUpdateManager.isInitialized) {
                appUpdateManager.getStatusJson()
            } else {
                "{}"
            }
        }

        @JavascriptInterface
        fun triggerUpdateNow() {
            runOnUiThread {
                if (this@MainActivity::appUpdateManager.isInitialized) {
                    appUpdateManager.triggerUpdateNow()
                }
            }
        }
    }

    inner class AndroidBiometricBridge {
        @JavascriptInterface
        fun getSecurityState(uid: String): String {
            val cleanUid = uid.trim()
            val cap = biometricAuthManager.getCapability()
            val activeUid = cleanUid.ifEmpty { secureLockPrefs.getActiveUid() }
            val s = secureLockPrefs.loadSettings(activeUid)
            return JSONObject().apply {
                put("nativeAndroid", true)
                put("hardwareAvailable", cap.hardwareAvailable)
                put("biometricEnrolled", cap.biometricEnrolled)
                put("deviceCredentialAvailable", cap.deviceCredentialAvailable)
                put("statusCode", cap.statusCode)
                put("statusLabel", cap.statusLabel)
                put("biometricEnabled", s.biometricEnabled)
                put("appLockEnabled", s.appLockEnabled)
                put("authMode", s.authMode)
                put("lockDelayMs", s.lockDelayMs)
                put("activeUid", activeUid)
            }.toString()
        }

        @JavascriptInterface
        fun saveSecuritySettings(
            uid: String,
            biometricEnabled: Boolean,
            appLockEnabled: Boolean,
            authMode: String,
            lockDelayMs: Long
        ): String {
            val cleanUid = uid.trim().ifEmpty { secureLockPrefs.getActiveUid() }
            if (cleanUid.isEmpty()) {
                return JSONObject().apply {
                    put("ok", false)
                    put("error", "Please sign in with Firebase first.")
                }.toString()
            }
            val normalizedMode = when (authMode) {
                SecuritySettings.MODE_BIOMETRIC_ONLY -> SecuritySettings.MODE_BIOMETRIC_ONLY
                SecuritySettings.MODE_DEVICE_CREDENTIAL -> SecuritySettings.MODE_DEVICE_CREDENTIAL
                else -> SecuritySettings.MODE_BIOMETRIC_AND_DEVICE
            }
            secureLockPrefs.setActiveUid(cleanUid)
            secureLockPrefs.saveSettings(
                cleanUid,
                SecuritySettings(
                    biometricEnabled = biometricEnabled,
                    appLockEnabled = appLockEnabled,
                    authMode = normalizedMode,
                    lockDelayMs = lockDelayMs.coerceAtLeast(0L)
                )
            )
            return JSONObject().apply { put("ok", true) }.toString()
        }

        @JavascriptInterface
        fun onUserAuthenticated(uid: String) {
            runOnUiThread { appLockManager.onUserAuthenticated(uid) }
        }

        @JavascriptInterface
        fun onUserLoggedOut() {
            runOnUiThread { appLockManager.onUserLoggedOut() }
        }

        @JavascriptInterface
        fun testBiometricAuth(mode: String) {
            runOnUiThread {
                biometricAuthManager.authenticate(
                    mode = mode,
                    title = "Test EGD Security",
                    subtitle = "Authenticate to verify your Fingerprint, Face, or PIN"
                ) { outcome ->
                    val safeCode = outcome.errorCode.replace("'", "")
                    val safeMsg = outcome.message.replace("\\", "\\\\").replace("'", "\\'")
                    val js = "if(window.onNativeBiometricResult){window.onNativeBiometricResult(${outcome.success},'$safeCode','$safeMsg');}"
                    runOnUiThread { webView.evaluateJavascript(js, null) }
                }
            }
        }
    }

    inner class AndroidFileBridge {
        @JavascriptInterface
        fun saveAndOpenFile(dataUrl: String, fileName: String, mimeType: String, openViewer: Boolean) {
            runOnUiThread {
                try {
                    val b64 = if (dataUrl.contains(",")) dataUrl.substringAfter(",") else dataUrl
                    val bytes = Base64.decode(b64, Base64.DEFAULT)
                    val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "egd_document.pdf" }

                    // 1. Save to Downloads folder (MediaStore on Android 10+)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        val values = ContentValues().apply {
                            put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                            put(MediaStore.Downloads.MIME_TYPE, mimeType)
                            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                        }
                        val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        if (uri != null) {
                            contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                        }
                    } else {
                        val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                        dir.mkdirs()
                        FileOutputStream(File(dir, safeName)).use { it.write(bytes) }
                    }

                    if (!openViewer) {
                        Toast.makeText(this@MainActivity, "✅ Downloaded to Downloads/$safeName", Toast.LENGTH_LONG).show()
                        return@runOnUiThread
                    }

                    // 2. Open with Android's native PDF/Image viewer via FileProvider
                    val cacheFile = File(cacheDir, safeName)
                    FileOutputStream(cacheFile).use { it.write(bytes) }
                    val contentUri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${applicationContext.packageName}.fileprovider",
                        cacheFile
                    )
                    val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(contentUri, mimeType)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        startActivity(Intent.createChooser(viewIntent, "Open $safeName"))
                    } catch (_: Exception) {
                        Toast.makeText(this@MainActivity, "✅ Saved to Downloads/$safeName", Toast.LENGTH_LONG).show()
                    }
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "File error: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NotificationChannelManager.ensureChannel(this)
        captureDeepLinkExtras(intent)

        latestToken = FirebaseDeviceRegistrationManager.getCachedToken(this)
        latestFid = FirebaseDeviceRegistrationManager.getCachedFid(this)

        webView = WebView(this)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            allowContentAccess = true
            loadWithOverviewMode = true
            useWideViewPort = true
        }
        secureLockPrefs = SecureLockPrefs(this)
        biometricAuthManager = BiometricAuthManager(this)
        appLockManager = AppLockLifecycleManager(this, secureLockPrefs, biometricAuthManager) {
            runOnUiThread {
                webView.evaluateJavascript("if(window.logoutUser){window.logoutUser();}else if(window.openAuthScreen){window.openAuthScreen('MAIN');}", null)
            }
        }
        webView.addJavascriptInterface(AndroidFileBridge(), "AndroidFileBridge")
        appUpdateManager = AppUpdateManager(this)
        webView.addJavascriptInterface(AndroidBiometricBridge(), "AndroidBiometricBridge")
        webView.addJavascriptInterface(AndroidUpdateBridge(), "AndroidUpdateBridge")
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken("348975638533-bb4n8p2g902dgk9l551vdg2dv7ltq3lh.apps.googleusercontent.com")
            .requestEmail()
            .build()
        googleSignInClient = GoogleSignIn.getClient(this, gso)
        webView.addJavascriptInterface(AndroidGoogleAuthBridge(), "AndroidGoogleAuthBridge")
        webView.addJavascriptInterface(AndroidEmailMfaAuthBridge(), "AndroidEmailMfaAuthBridge")
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                var cameraIntent: Intent? = null
                try {
                    val photoFile = File.createTempFile("egd_ai_cam_", ".jpg", cacheDir)
                    val photoUri = FileProvider.getUriForFile(this@MainActivity, "${packageName}.fileprovider", photoFile)
                    pendingCameraPhotoUri = photoUri
                    cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                        putExtra(MediaStore.EXTRA_OUTPUT, photoUri)
                        addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                } catch (_: Exception) {
                    pendingCameraPhotoUri = null
                }

                if (fileChooserParams?.isCaptureEnabled == true && cameraIntent != null) {
                    return try {
                        fileChooserLauncher.launch(cameraIntent)
                        true
                    } catch (e: Exception) {
                        this@MainActivity.filePathCallback = null
                        pendingCameraPhotoUri = null
                        false
                    }
                }

                val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(
                        Intent.EXTRA_MIME_TYPES,
                        arrayOf("image/jpeg", "image/jpg", "image/png", "image/webp", "image/*", "application/pdf")
                    )
                }
                val chooser = Intent.createChooser(contentIntent, "Select Image or PDF").apply {
                    if (cameraIntent != null) {
                        putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
                    }
                }
                return try {
                    fileChooserLauncher.launch(chooser)
                    true
                } catch (e: Exception) {
                    this@MainActivity.filePathCallback = null
                    pendingCameraPhotoUri = null
                    false
                }
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith("egd-perm://")) {
                    requestNotificationPermissionIfNeeded()
                    return true
                }
                return false
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                injectRealTokenIntoWebView()
                dispatchPendingDeepLink()
            }
        }
        val rootContainer = FrameLayout(this)
        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        appLockManager.attachOverlayTo(rootContainer)
        setContentView(rootContainer)
        appLockManager.checkInitialLockOnStartup()
        Handler(Looper.getMainLooper()).postDelayed({
            if (this::appUpdateManager.isInitialized) appUpdateManager.checkForUpdates(manualTrigger = false)
        }, 3000L)
        webView.loadUrl("file:///android_asset/index.html?android_native_auth=1")

        Handler(Looper.getMainLooper()).postDelayed({
            requestNotificationPermissionIfNeeded()
        }, 1200L)

        FirebaseDeviceRegistrationManager.fetchAndRegister(this) { token, fid ->
            latestToken = token
            latestFid = fid
            runOnUiThread { injectRealTokenIntoWebView() }
        }
    }

    override fun onPause() {
        super.onPause()
        try { CookieManager.getInstance().flush() } catch (_: Exception) {}
        if (this::appLockManager.isInitialized) appLockManager.onActivityPaused()
    }

    override fun onStop() {
        super.onStop()
        if (this::appLockManager.isInitialized) appLockManager.onActivityStopped()
    }

    override fun onResume() {
        super.onResume()
        if (::appUpdateManager.isInitialized) appUpdateManager.onActivityResumed()
        if (this::appLockManager.isInitialized) appLockManager.onActivityResumed()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureDeepLinkExtras(intent)
        dispatchPendingDeepLink()
    }

    private fun captureDeepLinkExtras(i: Intent?) {
        if (i == null) return
        val ch = i.getStringExtra("targetChapterId") ?: ""
        val folder = i.getStringExtra("targetFolder") ?: ""
        val cid = i.getStringExtra("targetContentId") ?: ""
        if (ch.isNotBlank() || cid.isNotBlank()) {
            pendingChapterId = ch.ifBlank { "1" }
            pendingFolder = folder.ifBlank { "Sheet Questions" }
            pendingContentId = cid
        }
    }

    private fun dispatchPendingDeepLink() {
        if (!this::webView.isInitialized) return
        if (pendingChapterId.isBlank() && pendingContentId.isBlank()) return
        val ch = pendingChapterId.replace("'", "")
        val fld = pendingFolder.replace("'", "")
        val cid = pendingContentId.replace("'", "")
        val js = "if(window.handleDeepLinkNotification){window.handleDeepLinkNotification('$ch','$fld','$cid');}"
        Handler(Looper.getMainLooper()).postDelayed({
            webView.evaluateJavascript(js, null)
        }, 1800L)
        pendingChapterId = ""
        pendingFolder = ""
        pendingContentId = ""
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    1001
                )
            }
        }
    }

    private fun injectRealTokenIntoWebView() {
        if (latestToken.isBlank()) return
        val safeTok = latestToken.replace("\\", "\\\\").replace("'", "\\'")
        val safeFid = latestFid.replace("\\", "\\\\").replace("'", "\\'")
        val js = "if(window.onNativeFcmToken){window.onNativeFcmToken('$safeTok','$safeFid');}"
        webView.evaluateJavascript(js, null)
        Handler(Looper.getMainLooper()).postDelayed({
            webView.evaluateJavascript(js, null)
        }, 2200L)
    }

    private var lastBackPressTime: Long = 0L

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!this::webView.isInitialized) {
            super.onBackPressed()
            return
        }
        webView.evaluateJavascript("window.handleAndroidBackPress ? window.handleAndroidBackPress() : 'HOME'") { res ->
            val cleaned = res?.replace("\"", "")?.trim() ?: "HOME"
            if (cleaned == "AT_HOME") {
                val now = System.currentTimeMillis()
                if (now - lastBackPressTime < 2000L) {
                    super.onBackPressed()
                } else {
                    lastBackPressTime = now
                    Toast.makeText(this, "Press Back again to exit EGD Drafting Studio", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }
}
