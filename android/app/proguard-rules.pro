# Keep IME service, launcher activity, and generated BuildConfig
-keep class dev.berrytype.ime.BerryImeService { *; }
-keep class dev.berrytype.ime.MainActivity { *; }
-keep class dev.berrytype.ime.BuildConfig { *; }
-keep class androidx.core.content.FileProvider { *; }

# Preserve Kotlin enums used in settings and IME state
-keepclassmembers enum dev.berrytype.ime.* {
    public static **[] values();
    public static ** valueOf(java.lang.String);
    *;
}

# Preserve readable line numbers without leaking local source file paths
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
