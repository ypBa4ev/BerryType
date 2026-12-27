plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.berrytype.ime"
    compileSdk = 35

    val buildNum = providers.gradleProperty("berryBuildNumber").orNull?.toIntOrNull()
        ?: System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull()
        ?: 1

    defaultConfig {
        applicationId = "dev.berrytype.ime"
        minSdk = 31
        targetSdk = 35
        versionCode = if (buildNum <= 1) 264 else 256 + buildNum
        versionName = "0.0.34"
    }

    val keystorePath = providers.environmentVariable("BERRY_KEYSTORE_PATH").orNull
        ?: providers.gradleProperty("berryKeystorePath").orNull
    val keystorePassword = providers.environmentVariable("BERRY_KEYSTORE_PASSWORD").orNull
        ?: providers.gradleProperty("berryKeystorePassword").orNull
    val signingKeyAlias = providers.environmentVariable("BERRY_KEY_ALIAS").orNull
        ?: providers.gradleProperty("berryKeyAlias").orNull
    val signingKeyPassword = providers.environmentVariable("BERRY_KEY_PASSWORD").orNull
        ?: providers.gradleProperty("berryKeyPassword").orNull
    val hasSigningConfig = !keystorePath.isNullOrBlank() &&
        file(keystorePath).exists() &&
        !keystorePassword.isNullOrBlank() &&
        !signingKeyAlias.isNullOrBlank() &&
        !signingKeyPassword.isNullOrBlank()

    val allowUnsignedCheck = providers.gradleProperty("berryAllowUnsignedCheck").orNull?.toBoolean() == true ||
        System.getenv("BERRY_ALLOW_UNSIGNED_CHECK") == "true"
    val isReleaseBuildRequested = gradle.startParameter.taskNames.any {
        it.contains("Release", ignoreCase = true)
    }

    if (System.getenv("CI") == "true" && !hasSigningConfig && (isReleaseBuildRequested || !allowUnsignedCheck)) {
        throw GradleException(
            "Missing BerryType signing config in CI. Refusing to fall back to a random debug keystore."
        )
    }

    signingConfigs {
        if (hasSigningConfig) {
            create("berrytype") {
                storeFile = file(keystorePath!!)
                storePassword = keystorePassword
                keyAlias = signingKeyAlias
                keyPassword = signingKeyPassword
                storeType = "PKCS12"
            }
        }
    }

    buildTypes {
        debug {
            if (hasSigningConfig) {
                signingConfig = signingConfigs.getByName("berrytype")
            }
        }
        release {
            if (hasSigningConfig) {
                signingConfig = signingConfigs.getByName("berrytype")
            }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    testOptions {
        unitTests {
            isReturnDefaultValues = true
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-service:2.8.7")
    implementation("androidx.savedstate:savedstate-ktx:1.2.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("com.google.mlkit:translate:17.0.3")
    testImplementation("junit:junit:4.13.2")
}
