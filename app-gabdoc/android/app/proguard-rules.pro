# La version release compacte le programme. ML Kit charge ses classes par réflexion.
# Sans ces règles, R8 les retire et le démarrage caméra plante :
# Attempt to invoke virtual method java.lang.Class ... on a null object reference.
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_barcode.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_common.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_barcode_bundled.** { *; }
-keep class com.google.firebase.components.** { *; }
-keep class * implements com.google.firebase.components.ComponentRegistrar { *; }
-dontwarn com.google.firebase.components.**
