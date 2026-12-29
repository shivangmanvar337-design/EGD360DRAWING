package com.egd.app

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
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.NoCredentialException
import androidx.lifecycle.lifecycleScope
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.CookieManager
import android.widget.FrameLayout
import android.widget.Toast
import org.json.JSONObject
import com.razorpay.PaymentResultWithDataListener
import com.razorpay.PaymentData
import com.razorpay.Checkout
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.installations.FirebaseInstallations
import com.google.firebase.appcheck.FirebaseAppCheck
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity(), PaymentResultWithDataListener {
    private val notificationPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (BuildConfig.DEBUG) Log.d("FCM_SETUP", "POST_NOTIFICATIONS permission result: $granted")
    }

    private lateinit var inAppUpdateManager: InAppUpdateManager
    private val installConfirmationLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (this::inAppUpdateManager.isInitialized) inAppUpdateManager.onInstallConfirmationReturned()
    }
    private val unknownSourcesLauncher = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
    ) { inAppUpdateManager.onUnknownSourcesSettingsReturned() }

    private lateinit var webView: WebView
    private lateinit var secureLockPrefs: SecureLockPrefs
    private lateinit var biometricAuthManager: BiometricAuthManager
    private lateinit var appLockManager: AppLockLifecycleManager
    private var latestToken: String = ""
    private var latestFid: String = ""
    private var pendingChapterId: String = ""
    private var pendingFolder: String = ""
    private var pendingContentId: String = ""
    private var pendingNotificationId: String = ""
    private var pendingNotificationType: String = ""
    private var pendingNotificationCategory: String = ""
    private var pendingDestination: String = ""
    private var pendingFolderId: String = ""
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraPhotoUri: Uri? = null
    private lateinit var credentialManager: CredentialManager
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

    private fun resolveWebClientIdOrNull(): String? {
        return try {
            val id = getString(R.string.default_web_client_id).trim()
            if (id.isNotBlank()) id else null
        } catch (_: Exception) {
            null
        }
    }

    private fun launchCredentialManagerGoogleSignIn() {
        val webClientId = resolveWebClientIdOrNull()
        if (webClientId == null) {
            Log.w("EgdGoogleAuth", "stage=config code=MISSING_DEFAULT_WEB_CLIENT_ID")
            deliverGoogleAuthError(
                10,
                "Google Sign-In configuration missing (default_web_client_id). Verify google-services.json in Firebase Console."
            )
            return
        }

        // Explicit account chooser (filterByAuthorizedAccounts = false) so both first-time
        // and returning Google accounts can be selected reliably.
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(webClientId)
            .setAutoSelectEnabled(false)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        lifecycleScope.launch {
            try {
                val result: GetCredentialResponse = credentialManager.getCredential(
                    context = this@MainActivity,
                    request = request
                )
                handleCredentialManagerSuccess(result)
            } catch (_: CancellationException) {
                Log.i("EgdGoogleAuth", "stage=chooser code=COROUTINE_CANCELLED")
                deliverGoogleAuthError(12501, "Google Sign-In cancelled.")
            } catch (_: GetCredentialCancellationException) {
                Log.i("EgdGoogleAuth", "stage=chooser code=USER_CANCELLED")
                deliverGoogleAuthError(12501, "Google Sign-In cancelled.")
            } catch (_: NoCredentialException) {
                Log.w("EgdGoogleAuth", "stage=chooser code=NO_CREDENTIAL")
                deliverGoogleAuthError(
                    12502,
                    "No eligible Google account found on this device. Add a Google account in Android Settings and retry."
                )
            } catch (e: GetCredentialProviderConfigurationException) {
                Log.w("EgdGoogleAuth", "stage=chooser code=PROVIDER_CONFIG_ERROR")
                deliverGoogleAuthError(
                    10,
                    "Google Sign-In provider configuration error. Update Google Play services and verify SHA-1/SHA-256 in Firebase Console."
                )
            } catch (e: GetCredentialException) {
                Log.w("EgdGoogleAuth", "stage=chooser code=CREDENTIAL_EXCEPTION type=${e.type}")
                deliverGoogleAuthError(
                    -5,
                    "Google Sign-In could not complete (${e.type}). Check internet connection and Play services, then retry."
                )
            } catch (e: Exception) {
                Log.e("EgdGoogleAuth", "stage=chooser code=UNEXPECTED_ERROR")
                deliverGoogleAuthError(-99, "Unexpected Google Sign-In error. Please try again.")
            }
        }
    }

    private fun handleCredentialManagerSuccess(result: GetCredentialResponse) {
        val credential = result.credential
        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            Log.w("EgdGoogleAuth", "stage=extract code=UNEXPECTED_CREDENTIAL_TYPE")
            deliverGoogleAuthError(-6, "Unexpected credential type returned by Google Sign-In.")
            return
        }

        val googleIdTokenCredential = try {
            GoogleIdTokenCredential.createFrom(credential.data)
        } catch (_: GoogleIdTokenParsingException) {
            Log.w("EgdGoogleAuth", "stage=extract code=INVALID_ID_TOKEN_FORMAT")
            deliverGoogleAuthError(-6, "Invalid Google ID token format. Please try again.")
            return
        }

        val googleIdToken = googleIdTokenCredential.idToken.trim()
        if (googleIdToken.isEmpty()) {
            Log.w("EgdGoogleAuth", "stage=extract code=EMPTY_GOOGLE_ID_TOKEN")
            deliverGoogleAuthError(-1, "Google ID token was empty. Verify Web Client ID & Release SHA-1/SHA-256 in Firebase Console.")
            return
        }

        val googleEmail = googleIdTokenCredential.id.trim()
        val googleDisplayName = googleIdTokenCredential.displayName ?: ""
        val googlePhotoUrl = googleIdTokenCredential.profilePictureUri?.toString() ?: ""

        showGoogleLoadingDialog("Verifying Google account with Firebase...")
        val firebaseCredential = GoogleAuthProvider.getCredential(googleIdToken, null)
        FirebaseAuth.getInstance().signInWithCredential(firebaseCredential)
            .addOnSuccessListener { authRes ->
                val fbUser = authRes.user
                if (fbUser == null) {
                    Log.w("EgdGoogleAuth", "stage=firebase_signin code=NULL_USER")
                    deliverGoogleAuthError(-2, "Firebase user unavailable after Google Sign-In.")
                    return@addOnSuccessListener
                }
                fbUser.getIdToken(true)
                    .addOnSuccessListener { tokenRes ->
                        dismissGoogleLoadingDialog()
                        googleAuthInProgress = false
                        val payload = JSONObject().apply {
                            put("uid", fbUser.uid)
                            put("email", fbUser.email ?: googleEmail)
                            put("name", fbUser.displayName ?: googleDisplayName.ifBlank { (fbUser.email ?: googleEmail).substringBefore("@").ifBlank { "Student" } })
                            put("photoUrl", fbUser.photoUrl?.toString() ?: googlePhotoUrl)
                            put("idToken", tokenRes.token ?: "")
                            put("emailVerified", fbUser.isEmailVerified)
                            put("provider", "google")
                        }
                        FirebaseDeviceRegistrationManager.fetchAndRegister(this@MainActivity)
                        val jsArg = JSONObject.quote(payload.toString())
                        runOnUiThread {
                            webView.evaluateJavascript("window.onAndroidGoogleAuthResult && window.onAndroidGoogleAuthResult($jsArg);", null)
                        }
                    }
                    .addOnFailureListener {
                        Log.w("EgdGoogleAuth", "stage=firebase_token code=ID_TOKEN_FETCH_FAILED")
                        deliverGoogleAuthError(-3, "Signed in with Google, but failed to fetch Firebase session token. Please retry.")
                    }
            }
            .addOnFailureListener { err ->
                dismissGoogleLoadingDialog()
                googleAuthInProgress = false
                when (err) {
                    is FirebaseAuthUserCollisionException -> {
                        Log.i("EgdGoogleAuth", "stage=firebase_signin code=ACCOUNT_COLLISION_LINK_REQUIRED")
                        pendingGoogleCredential = firebaseCredential
                        pendingGoogleEmail = googleEmail
                        val jsEmail = JSONObject.quote(pendingGoogleEmail)
                        runOnUiThread {
                            webView.evaluateJavascript("window.onAndroidGoogleLinkRequired && window.onAndroidGoogleLinkRequired($jsEmail);", null)
                        }
                    }
                    is FirebaseNetworkException -> {
                        Log.w("EgdGoogleAuth", "stage=firebase_signin code=NETWORK_ERROR")
                        deliverGoogleAuthError(7, "Network error while signing into Firebase. Check your internet connection and retry.")
                    }
                    is FirebaseAuthException -> {
                        val ec = err.errorCode
                        Log.w("EgdGoogleAuth", "stage=firebase_signin code=$ec")
                        val (code, msg) = when (ec) {
                            "ERROR_OPERATION_NOT_ALLOWED" -> 12500 to "Google Sign-In is disabled in Firebase Console. Enable Google provider and Support Email."
                            "ERROR_INVALID_CREDENTIAL" -> -7 to "Google credential expired or invalid. Please sign in again."
                            "ERROR_USER_DISABLED" -> -8 to "This account has been disabled. Please contact support."
                            else -> -4 to "Firebase Google Sign-In failed ($ec). Please try again."
                        }
                        deliverGoogleAuthError(code, msg)
                    }
                    else -> {
                        Log.w("EgdGoogleAuth", "stage=firebase_signin code=UNKNOWN_FIREBASE_ERROR")
                        deliverGoogleAuthError(-4, "Firebase credential sign-in failed. Please retry.")
                    }
                }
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
                if (code == 7 || code == -3 || code == -4 || code == -5 || code == -7) {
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
                if (isFinishing || isDestroyed) {
                    googleAuthInProgress = false
                    return@runOnUiThread
                }
                launchCredentialManagerGoogleSignIn()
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
        fun getFirebaseAppCheckToken() {
            FirebaseAppCheck.getInstance().getAppCheckToken(false)
                .addOnSuccessListener { res ->
                    val jsTok = JSONObject.quote(res.token ?: "")
                    runOnUiThread {
                        webView.evaluateJavascript("window.onAndroidAppCheckToken && window.onAndroidAppCheckToken($jsTok);", null)
                    }
                }
                .addOnFailureListener {
                    runOnUiThread {
                        webView.evaluateJavascript("window.onAndroidAppCheckToken && window.onAndroidAppCheckToken('');", null)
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
            if (pendingGoogleEmail.isNotBlank() && !cleanEmail.equals(pendingGoogleEmail.trim(), ignoreCase = true)) {
                Log.w("EgdGoogleAuth", "stage=link code=EMAIL_MISMATCH")
                deliverGoogleAuthError(-15, "Entered email does not match the selected Google account email.")
                return
            }
            showGoogleLoadingDialog("Verifying existing account & linking Google...")
            FirebaseAuth.getInstance().signInWithEmailAndPassword(cleanEmail, password)
                .addOnSuccessListener { signInRes ->
                    val existingUser = signInRes.user
                    if (existingUser == null) {
                        deliverGoogleAuthError(-11, "Existing Firebase account could not be loaded.")
                        return@addOnSuccessListener
                    }
                    val existingEmail = (existingUser.email ?: "").trim()
                    if (pendingGoogleEmail.isNotBlank() && !existingEmail.equals(pendingGoogleEmail.trim(), ignoreCase = true)) {
                        Log.w("EgdGoogleAuth", "stage=link code=AUTHENTICATED_EMAIL_MISMATCH")
                        FirebaseAuth.getInstance().signOut()
                        deliverGoogleAuthError(-15, "Authenticated account email does not match the Google account email. Linking aborted.")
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
                                    dismissGoogleLoadingDialog()
                                    googleAuthInProgress = false
                                    val payload = JSONObject().apply {
                                        put("uid", linkedUser.uid)
                                        put("email", linkedUser.email ?: cleanEmail)
                                        put("name", linkedUser.displayName ?: cleanEmail.substringBefore("@"))
                                        put("photoUrl", linkedUser.photoUrl?.toString() ?: "")
                                        put("idToken", tokenRes.token ?: "")
                                        put("emailVerified", linkedUser.isEmailVerified)
                                        put("provider", "google")
                                        put("linked", true)
                                    }
                                    val jsArg = JSONObject.quote(payload.toString())
                                    runOnUiThread {
                                        webView.evaluateJavascript("window.onAndroidGoogleAuthResult && window.onAndroidGoogleAuthResult($jsArg);", null)
                                    }
                                }
                                .addOnFailureListener {
                                    Log.w("EgdGoogleAuth", "stage=link_token code=ID_TOKEN_FETCH_FAILED")
                                    deliverGoogleAuthError(-12, "Linked account, but failed to fetch Firebase session token.")
                                }
                        }
                        .addOnFailureListener { err ->
                            val code = (err as? FirebaseAuthException)?.errorCode ?: "LINK_FAILED"
                            Log.w("EgdGoogleAuth", "stage=link code=$code")
                            deliverGoogleAuthError(-13, "Could not link Google account ($code). Your existing account was preserved.")
                        }
                }
                .addOnFailureListener { err ->
                    val msg = when (err) {
                        is FirebaseNetworkException -> "Network error while verifying password. Please retry."
                        is FirebaseAuthInvalidCredentialsException -> "Incorrect password for existing account. Please try again."
                        else -> "Could not verify existing account password. Please try again."
                    }
                    Log.w("EgdGoogleAuth", "stage=link_reauth code=PASSWORD_VERIFY_FAILED")
                    deliverGoogleAuthError(-14, msg)
                }
        }

        @JavascriptInterface
        fun signOutGoogle() {
            runOnUiThread {
                pendingGoogleCredential = null
                pendingGoogleEmail = ""
                googleAuthInProgress = false
                try {
                    FirebaseAuth.getInstance().signOut()
                } catch (_: Exception) {}
                lifecycleScope.launch {
                    try {
                        credentialManager.clearCredentialState(ClearCredentialStateRequest())
                    } catch (_: Exception) {}
                }
            }
        }
    }

    private val upiPaymentLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { _ ->
        // Automatically returns to EGD app after Google Pay / PhonePe / BHIM completes.
        // Never unlocks Pro from client intent result; triggers strict backend verification check.
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "if(window.EGD_UPI_PAYMENT && typeof window.EGD_UPI_PAYMENT.onReturnFromUpiApp==='function'){window.EGD_UPI_PAYMENT.onReturnFromUpiApp();}",
                    null
                )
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
                if (this@MainActivity::inAppUpdateManager.isInitialized) {
                    inAppUpdateManager.checkForUpdates(manualTrigger = true)
                }
            }
        }

        @JavascriptInterface
        fun getUpdateStatus(): String {
            return if (this@MainActivity::inAppUpdateManager.isInitialized) {
                inAppUpdateManager.getStatusJson()
            } else {
                "{}"
            }
        }

        @JavascriptInterface
        fun triggerUpdateNow() {
            runOnUiThread {
                if (this@MainActivity::inAppUpdateManager.isInitialized) {
                    inAppUpdateManager.triggerUpdateNow()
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


    private lateinit var drmDeviceIdentity: DrmDeviceIdentityManager
    private lateinit var drmVault: DrmEncryptedVault

    inner class AndroidDrmBridge {
        @JavascriptInterface
        fun getDeviceIdentityJson(): String {
            return try {
                val obj = org.json.JSONObject().apply {
                    put("installationId", drmDeviceIdentity.getOrCreateInstallationId())
                    put("publicKeySpki", drmDeviceIdentity.getPublicKeySpkiBase64())
                    put("deviceModel", drmDeviceIdentity.getDeviceModelLabel())
                    put("packageName", applicationContext.packageName)
                    put("flagSecureActive", DrmSecurityManager.isFlagSecureActive(this@MainActivity))
                    put("integritySignals", DrmIntegrityHelper.collectSignalsJson(this@MainActivity))
                }
                obj.toString()
            } catch (_: Exception) {
                "{}"
            }
        }

        @JavascriptInterface
        fun signDeviceChallenge(challenge: String): String {
            return try { drmDeviceIdentity.signChallenge(challenge) } catch (_: Exception) { "" }
        }

        @JavascriptInterface
        fun storeOfflineAsset(contentId: String, mimeType: String, base64Data: String, offlineValidUntilMs: Long, serverNowMs: Long): Boolean {
            return try {
                val clean = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
                val bytes = Base64.decode(clean, Base64.DEFAULT)
                drmVault.storeEncryptedAsset(contentId, mimeType, bytes, offlineValidUntilMs, serverNowMs)
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun readOfflineAssetJson(contentId: String): String {
            return try {
                val res = drmVault.decryptAssetToBase64(contentId)
                if (res == null) {
                    org.json.JSONObject().apply { put("ok", false); put("reason", "EXPIRED_OR_MISSING") }.toString()
                } else {
                    org.json.JSONObject().apply {
                        put("ok", true)
                        put("mimeType", res.first)
                        put("base64", res.second)
                    }.toString()
                }
            } catch (_: Exception) {
                "{\"ok\":false,\"reason\":\"READ_ERROR\"}"
            }
        }


        @JavascriptInterface
        fun listOfflineAssetsJson(): String {
            return try { drmVault.listSavedAssetsJson() } catch (_: Exception) { "[]" }
        }

        @JavascriptInterface
        fun openOfflinePdf(contentId: String, title: String) {
            runOnUiThread {
                ProtectedPdfViewerDialog.openFromVault(this@MainActivity, contentId, title)
            }
        }

        @JavascriptInterface
        fun deleteOfflineAsset(contentId: String) {
            try { drmVault.deleteAsset(contentId) } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun purgeExpiredOfflineAssets() {
            try { drmVault.purgeExpiredAssets() } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun enforceScreenProtection() {
            runOnUiThread {
                DrmSecurityManager.protectActivity(this@MainActivity)
                if (this@MainActivity::webView.isInitialized) {
                    DrmSecurityManager.hardenProtectedView(webView)
        webView.isLongClickable = false
        webView.isHapticFeedbackEnabled = false
        webView.setOnLongClickListener { true }
                }
            }
        }
    }



    inner class AndroidRazorpayBridge {
        @JavascriptInterface
        fun startCheckout(orderId: String, amountPaise: Int, currency: String, keyId: String, userName: String, userEmail: String) {
            runOnUiThread {
                try {
                    val checkout = Checkout()
                    checkout.setKeyID(keyId)
                    val options = JSONObject().apply {
                        put("name", "GTU STUDY SEM 1")
                        put("description", "GTU STUDY SEM 1 PRO Version")
                        put("order_id", orderId)
                        put("currency", currency.ifBlank { "INR" })
                        put("remember_customer", false)
                        put("send_sms_hash", true)
                        put("retry", JSONObject().apply { put("enabled", true); put("max_count", 2) })
                        put("amount", amountPaise.toString())
                        put("theme", JSONObject().put("color", "#0B3EA8"))
                        val prefill = JSONObject()
                        if (userName.isNotBlank()) prefill.put("name", userName)
                        if (userEmail.isNotBlank()) prefill.put("email", userEmail)
                        put("prefill", prefill)
                    }
                    checkout.open(this@MainActivity, options)
                } catch (e: Throwable) {
                    val errMsg = JSONObject.quote(e.localizedMessage ?: e.javaClass.simpleName)
                    if (this@MainActivity::webView.isInitialized) {
                        webView.evaluateJavascript("if(window.__onNativeRazorpayError){window.__onNativeRazorpayError(-1,$errMsg);}", null)
                    }
                }
            }
        }
    }

    override fun onPaymentSuccess(razorpayPaymentId: String?, paymentData: PaymentData?) {
        val oid = JSONObject.quote(paymentData?.orderId ?: "")
        val pid = JSONObject.quote(paymentData?.paymentId ?: razorpayPaymentId ?: "")
        val sig = JSONObject.quote(paymentData?.signature ?: "")
        runOnUiThread {
            if (this::webView.isInitialized) {
                webView.evaluateJavascript("if(window.__onNativeRazorpaySuccess){window.__onNativeRazorpaySuccess($oid,$pid,$sig);}", null)
            }
        }
    }

    override fun onPaymentError(code: Int, response: String?, paymentData: PaymentData?) {
        val msg = JSONObject.quote(response ?: "Payment cancelled or failed")
        runOnUiThread {
            if (this::webView.isInitialized) {
                webView.evaluateJavascript("if(window.__onNativeRazorpayError){window.__onNativeRazorpayError($code,$msg);}", null)
            }
        }
    }

    inner class AndroidProBridge {
        @JavascriptInterface
        fun openProActivation() {
            runOnUiThread {
                webView.evaluateJavascript("if(window.EGD_MASTER_V460&&window.EGD_MASTER_V460.openProCodeEntryWithPolicy){window.EGD_MASTER_V460.openProCodeEntryWithPolicy();}", null)
            }
        }

        @JavascriptInterface
        fun verifyOrPromptPro(sourceType: String, questionId: String) {
            ProAccessManager(this@MainActivity).verifyProAccessOnThisDevice(sourceType, questionId) { res ->
                runOnUiThread {
                    if (res.allowed) {
                        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('egd-pro-interactive-authorized',{detail:{sourceType:'$sourceType',questionId:'$questionId'}}));", null)
                    } else {
                        Toast.makeText(this@MainActivity, res.message, Toast.LENGTH_LONG).show()
                        webView.evaluateJavascript("if(window.EGD_MASTER_V460&&window.EGD_MASTER_V460.openProCodeEntryWithPolicy){window.EGD_MASTER_V460.openProCodeEntryWithPolicy();}", null)
                    }
                }
            }
        }
    }

    inner class AndroidFileBridge {
        @JavascriptInterface
        fun openExternalUrl(url: String) {
            openDocumentWithTitle(url, "")
        }

        @JavascriptInterface
        fun openDocumentWithTitle(url: String, title: String) {
            val clean = url.trim()
            if (clean.isBlank()) return
            val lower = clean.lowercase()
            val safeTitle = title.trim().ifBlank { "Document Viewer" }
            if (clean.startsWith("file:///android_asset/") || clean.startsWith("syllabus/")) {
                runOnUiThread {
                    ProtectedPdfViewerDialog.showFromUrl(this@MainActivity, clean, safeTitle)
                }
                return
            }
            if (!clean.startsWith("http://") && !clean.startsWith("https://")) return
            val isAppUpdateApk = lower.contains(".apk") && lower.contains("github.com")
            val isYouTube = lower.contains("youtube.com") || lower.contains("youtu.be") || lower.contains("youtube-nocookie.com")
            val isCloudinary = lower.contains("res.cloudinary.com")
            val isCloudinaryPdf = isCloudinary && (lower.contains(".pdf") || lower.contains("/raw/upload/") || lower.contains("format=pdf") || lower.contains("fl_attachment"))
            val isDrive = lower.contains("drive.google.com") || lower.contains("docs.google.com")
            val isProtectedPdf = !isAppUpdateApk && !isYouTube && (
                lower.contains("firebasestorage.googleapis.com") ||
                lower.contains("storage.googleapis.com") ||
                isCloudinaryPdf ||
                isDrive ||
                lower.contains(".pdf")
            )
            if (isProtectedPdf) {
                runOnUiThread {
                    ProtectedPdfViewerDialog.showFromUrl(this@MainActivity, clean, safeTitle)
                }
                return
            }
            val isCloudinaryImage = isCloudinary && lower.contains("/image/upload/")
            if (!isAppUpdateApk && !isYouTube && (lower.contains(".jpg") || lower.contains(".jpeg") || lower.contains(".png") || lower.contains(".webp") || isCloudinaryImage)) {
                runOnUiThread {
                    ProtectedPdfViewerDialog.showFromUrl(this@MainActivity, clean, safeTitle)
                }
                return
            }
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(clean)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun saveAndOpenFile(dataUrl: String, fileName: String, mimeType: String, openViewer: Boolean) {
            runOnUiThread {
                try {
                    val b64 = if (dataUrl.contains(",")) dataUrl.substringAfter(",") else dataUrl
                    val bytes = Base64.decode(b64, Base64.DEFAULT)
                    val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "EGD_Document.pdf" }
                    val nowMs = System.currentTimeMillis()
                    if (this@MainActivity::drmVault.isInitialized) {
                        drmVault.saveAssetTitle(safeName, safeName)
                        drmVault.storeEncryptedAsset(safeName, mimeType, bytes.copyOf(), nowMs + 72L * 3600L * 1000L, nowMs)
                    }
                    if (openViewer && mimeType.contains("pdf", ignoreCase = true)) {
                        ProtectedPdfViewerDialog.showFromBytes(this@MainActivity, bytes, safeName, safeName)
                    } else {
                        Toast.makeText(
                            this@MainActivity,
                            "🔒 Saved securely inside EGD private offline vault (sharing disabled).",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "🔒 Unable to open protected document.", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        inAppUpdateManager = InAppUpdateManager(this, unknownSourcesLauncher, installConfirmationLauncher)
        inAppUpdateManager.onCreate()
        DrmSecurityManager.protectActivity(this)
        drmDeviceIdentity = DrmDeviceIdentityManager(this)
        drmVault = DrmEncryptedVault(this)
        drmVault.purgeExpiredAssets()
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
            textZoom = 100
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(false)
        }
        secureLockPrefs = SecureLockPrefs(this)
        biometricAuthManager = BiometricAuthManager(this)
        appLockManager = AppLockLifecycleManager(this, secureLockPrefs, biometricAuthManager) {
            runOnUiThread {
                webView.evaluateJavascript("if(window.logoutUser){window.logoutUser();}else if(window.openAuthScreen){window.openAuthScreen('MAIN');}", null)
            }
        }
        webView.addJavascriptInterface(AndroidFileBridge(), "AndroidFileBridge")
        webView.addJavascriptInterface(AndroidBiometricBridge(), "AndroidBiometricBridge")
        webView.addJavascriptInterface(AndroidUpdateBridge(), "AndroidUpdateBridge")
        credentialManager = CredentialManager.create(this)
        webView.addJavascriptInterface(AndroidGoogleAuthBridge(), "AndroidGoogleAuthBridge")
        webView.addJavascriptInterface(AndroidEmailMfaAuthBridge(), "AndroidEmailMfaAuthBridge")
        webView.addJavascriptInterface(AndroidDrmBridge(), "AndroidDrmBridge")
        webView.addJavascriptInterface(SheetFileSaverBridge(this, drmVault), "EgdSheetBridge")
        webView.addJavascriptInterface(ReceiptDownloadManager(this), "EgdReceiptBridge")
        Checkout.preload(applicationContext)
        webView.addJavascriptInterface(AndroidProBridge(), "AndroidProBridge")
        webView.addJavascriptInterface(AndroidRazorpayBridge(), "AndroidRazorpayBridge")
        DrmSecurityManager.hardenProtectedView(webView)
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
                if (url.startsWith("upi://") || url.startsWith("tez://") || url.startsWith("phonepe://") || url.startsWith("bhim://")) {
                    try {
                        val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))
                        upiPaymentLauncher.launch(intent)
                    } catch (e: Exception) {
                        val fallbackUrl = when {
                            url.startsWith("tez://upi/pay") -> "upi://pay" + url.removePrefix("tez://upi/pay")
                            url.startsWith("phonepe://pay") -> "upi://pay" + url.removePrefix("phonepe://pay")
                            url.startsWith("bhim://upi/pay") -> "upi://pay" + url.removePrefix("bhim://upi/pay")
                            else -> url
                        }
                        try {
                            val fallbackIntent = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(fallbackUrl))
                            upiPaymentLauncher.launch(android.content.Intent.createChooser(fallbackIntent, "Pay via UPI App"))
                        } catch (_: Exception) {
                            android.widget.Toast.makeText(
                                this@MainActivity,
                                "No UPI app found. Please use UPI QR Code or copy UPI ID.",
                                android.widget.Toast.LENGTH_LONG
                            ).show()
                        }
                    }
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
            if (this::inAppUpdateManager.isInitialized) inAppUpdateManager.checkForUpdates(manualTrigger = false)
        }, 3000L)
        webView.loadUrl("file:///android_asset/index.html?android_native_auth=1&app_channel=student")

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
        DrmSecurityManager.protectActivity(this)
        if (::inAppUpdateManager.isInitialized) inAppUpdateManager.onResume()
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
        val ch = i.getStringExtra("chapterId") ?: i.getStringExtra("targetChapterId") ?: ""
        val folder = i.getStringExtra("targetFolder") ?: ""
        val cid = i.getStringExtra("contentId") ?: i.getStringExtra("targetContentId") ?: ""
        val nid = i.getStringExtra("notificationId") ?: ""
        val type = i.getStringExtra("type") ?: i.getStringExtra("notificationType") ?: ""
        val category = i.getStringExtra("category") ?: ""
        val destination = i.getStringExtra("destination") ?: i.getStringExtra("deepLink") ?: ""
        val folderId = i.getStringExtra("folderId") ?: ""
        val cleanDest = destination.trim()
        val isExternalLink = (cleanDest.startsWith("http://") || cleanDest.startsWith("https://")) &&
            (!cleanDest.startsWith("https://egd360drawing.web.app") || cleanDest.contains(".apk", ignoreCase = true) || type.equals("APP_UPDATE", ignoreCase = true))
        if (isExternalLink) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(cleanDest)).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) })
            } catch (_: Exception) {}
            return
        }
        val route = NotificationDeepLinkHandler.parseAndValidate(i)
        if (route != null) {
            pendingChapterId = route.chapterId
            pendingFolder = route.folderName
            pendingContentId = route.contentId
            pendingNotificationId = route.notificationId
            pendingNotificationType = route.type
            pendingNotificationCategory = route.category
            pendingDestination = route.destination
            pendingFolderId = route.folderId
        }
    }

    private fun dispatchPendingDeepLink() {
        if (!this::webView.isInitialized) return
        if (pendingChapterId.isBlank() && pendingContentId.isBlank() && pendingNotificationId.isBlank() && pendingDestination.isBlank()) return
        // JSON quoting avoids JavaScript-string injection from untrusted FCM data.
        val args = listOf(
            pendingChapterId.ifBlank { "1" },
            pendingFolder.ifBlank { "Sheet Questions" },
            pendingContentId,
            pendingNotificationType,
            pendingNotificationCategory,
            pendingNotificationId,
            pendingDestination,
            pendingFolderId
        ).joinToString(",") { JSONObject.quote(it) }
        val js = "if(window.handleDeepLinkNotification){window.handleDeepLinkNotification($args);}"
        Handler(Looper.getMainLooper()).postDelayed({
            webView.evaluateJavascript(js, null)
        }, 1800L)
        pendingChapterId = ""
        pendingFolder = ""
        pendingContentId = ""
        pendingNotificationId = ""
        pendingNotificationType = ""
        pendingNotificationCategory = ""
        pendingDestination = ""
        pendingFolderId = ""
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        if (granted) return
        val prefs = getSharedPreferences("egd_notif_perm_prefs", MODE_PRIVATE)
        if (prefs.getBoolean("asked_once", false)) return
        prefs.edit().putBoolean("asked_once", true).apply()
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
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
                    Toast.makeText(this, "Press Back again to exit GTU STUDY SEM 1", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }
}
