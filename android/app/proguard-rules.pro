# Preserve Android WebView @JavascriptInterface methods (required for MainActivity bridges)
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Firebase Firestore / Auth / Messaging / Storage / App Check models & reflection targets
-keepattributes Signature,InnerClasses,EnclosingMethod,*Annotation*
-keep class com.google.firebase.** { *; }
-keep class com.google.android.play.core.integrity.** { *; }

# Preserve Android PDF renderer and Credential Manager classes
-keep class android.graphics.pdf.** { *; }
-keep class androidx.credentials.** { *; }

# Keep Activity / Service / Application entrypoints referenced in AndroidManifest.xml
-keep public class com.egd.app.EgdApplication
-keep public class com.egd.app.MainActivity
-keep public class com.egd.app.ProActivationActivity
-keep public class com.egd.app.MyFirebaseMessagingService

# Strip debug Log calls in release builds; allow R8 to obfuscate internal DRM/security helpers
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
    public static int i(...);
}

-keep class com.egd.app.SheetFileSaverBridge { *; }
-keep class com.egd.app.MainActivity$AndroidEmailMfaAuthBridge { *; }
-keep class com.egd.app.MainActivity$AndroidProBridge { *; }
-keep class com.egd.app.MainActivity$AndroidDrmBridge { *; }
-keep class com.egd.app.MainActivity$AndroidAdminProBridge { *; }
-keep class com.egd.app.ReceiptDownloadManager { *; }

# Razorpay Android Standard Checkout SDK
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-dontwarn com.razorpay.**
-keep class com.razorpay.** {*;}
-keepclasseswithmembers class * {
    public void onPayment*(...);
}

-keep class com.egd.app.MainActivity$AndroidRazorpayBridge { *; }

# Cloudinary Android SDK & CloudUploader helper
-dontwarn com.cloudinary.**
-keep class com.cloudinary.** { *; }
-keep class com.egd.app.CloudUploader { *; }
-keep class com.egd.app.CloudUploader$** { *; }

