# Keep IME service, launcher activity, and generated BuildConfig
-keep class dev.berrytype.ime.BerryImeService { *; }
-keep class dev.berrytype.ime.MainActivity { *; }
-keep class dev.berrytype.ime.BuildConfig { *; }
-keep class dev.berrytype.ime.BerryUpdateWorker { *; }
-keep class androidx.core.content.FileProvider { *; }

# Preserve Kotlin enums used in settings and IME state
-keepclassmembers enum dev.berrytype.ime.* {
    public static **[] values();
    public static ** valueOf(java.lang.String);
    *;
}

# Keep ML Kit on-device translation models and native wrappers
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**

# Preserve readable line numbers without leaking local source file paths
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
