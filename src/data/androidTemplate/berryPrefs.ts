export const KOTLIN_BERRY_PREFS = `package dev.berrytype.ime

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.provider.ContactsContract
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.InputStream
import java.io.InputStreamReader
import java.security.KeyStore
import java.util.PriorityQueue
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

enum class MonetSeed(val id: String, val titleRu: String) {
    SAGE("sage", "Шалфей"),
    COBALT("cobalt", "Кобальт"),
    TERRACOTTA("terracotta", "Терракота"),
    AMETHYST("amethyst", "Аметист"),
    GRAPHITE("graphite", "Графит"),
    SYSTEM("system", "Системная")
}

enum class ThemeMode(val id: String, val titleRu: String) {
    SYSTEM("system", "Система"),
    LIGHT("light", "Светлая"),
    DARK("dark", "Тёмная"),
    AMOLED("amoled", "AMOLED")
}

enum class LangSwitchMode(val id: String, val titleRu: String) {
    BUTTON("button", "Кнопка"),
    SWIPE("swipe", "Свайп по пробелу"),
    BOTH("both", "Оба")
}

data class BerrySettings(
    val monetSeed: MonetSeed = MonetSeed.SAGE,
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val physicalEmulation: Boolean = true,
    val keyboardHeightPercent: Int = 100,
    val langSwitchMode: LangSwitchMode = LangSwitchMode.BOTH,
    val isRussian: Boolean = true,

    // 1. Прогнозирование и исправление
    val autoCorrect: Boolean = true,
    val autoCapitalize: Boolean = true,
    val doubleSpacePeriod: Boolean = true,
    val emojiPrediction: Boolean = true,
    val userDictionaries: Boolean = true,
    val suggestContactNames: Boolean = true,

    // 2. Обратная связь по нажатию клавиш
    val hapticEnabled: Boolean = true,
    val hapticFeedbackEnabled: Boolean = true,
    val hapticDurationMs: Int = 0, // 0 = системное по умолчанию
    val soundEnabled: Boolean = true,
    val soundVolume: Int = 8, // 1..10
    val soundProfile: String = "blackberry", // "blackberry" | "nokia" | "soft" | "mechanical"
    val soundSpecialKeyTones: Boolean = true,
    val keyMagnification: Boolean = true,
    val popupDismissDelayMs: Int = 0,
    val longPressDelayMs: Int = 380, // 200..700 мс
    val touchCalibrationEnabled: Boolean = true,
    val touchCalibrationAuto: Boolean = true,
    val touchOffsetX: Float = 0f, // -12..+12 dp
    val touchOffsetY: Float = 0f, // -12..+12 dp
    val touchCalibrationSamples: Int = 0,

    // 3. Расширения клавиатуры
    val showQuickModesBar: Boolean = true,
    val swipeExtensionsEnabled: Boolean = true,
    val numberRowEnabled: Boolean = false,
    val oneHandedMode: String = "off", // "off" | "left" | "right"
    val swipeSensitivity: String = "medium", // "low" | "medium" | "high"
    val keyboardLayoutMode: String = "qwerty", // "qwerty" | "t9"

    // 4. Обновления из GitHub
    val githubRepo: String = "ypBa4ev/BerryType",
    val autoUpdateIntervalHours: Int = 24, // 0 = выкл, 1, 6, 12, 24
    val autoUpdateWifiOnly: Boolean = true,

    // 5. ИИ-предиктивный ввод (Gemini), XT9 и голосовой ввод
    val aiEnabled: Boolean = true,
    val aiTone: String = "casual", // "casual" | "work" | "concise"
    val aiModel: String = "gemini-helium", // "gemini-3.5-flash-lite" | "gemini-helium" | "gemini-4-hydrogen"
    val aiAutoFallback: Boolean = true,
    val geminiApiKey: String = "",
    val voiceMode: String = "smart", // "smart" | "gemini_audio"
    val xt9Enabled: Boolean = true,
    val predictionMode: String = "flick", // "flick" | "strip"
    val perAppMemoryEnabled: Boolean = true,
    val textShortcutsEnabled: Boolean = true,
    val glideTypingEnabled: Boolean = true,
    val translatorEnabled: Boolean = true,
    val translatorAiEnabled: Boolean = true,
    val translatorGoogleWebEnabled: Boolean = true,
    val translatorMlKitEnabled: Boolean = false,
    val translatorPriority: String = "ai_first", // "ai_first" | "online_first" | "offline_first"
    val translatorExternalIntentEnabled: Boolean = true,
    val clipboardTtlHours: Int = 24, // 0 = выкл, 1, 6, 24, 168
    val clipboardFilterSensitive: Boolean = true,

    // 6. Карточка предиктивного ввода
    val flickChipFontSize: Int = 0, // 0 = авто, иначе 10..26 sp
    val flickChipWidthPx: Int = 0, // 0 = авто, иначе 36..180 dp
    val flickChipHeightPx: Int = 0, // 0 = авто, иначе 16..48 dp
    val flickChipOutlined: Boolean = false,

    // 7. Альбомная ориентация и Split-раскладка
    val landscapeCompactMode: String = "auto", // "auto" | "on" | "off"
    val splitLayoutMode: String = "off", // "off" | "auto" | "on"
    val splitGapPx: Int = 56, // 24..140 dp

    // 8. Шрифт и подписи клавиш (отдельно от карточки предикта)
    val keyFontSizePercent: Int = 100, // 75..135 %
    val keySubLabelFontPercent: Int = 100, // 70..140 %
    val keySubLabelMode: String = "both", // "both" | "primary" | "digits"
    val keyFontBold: Boolean = false,

    // 9. Ручной акцент-цвет поверх Monet
    val customAccentHex: String = "" // "" = системная/выбранная палитра Monet, иначе "#RRGGBB"
)

data class ExternalDictionary(
    val id: String,
    val name: String,
    val lang: String, // "ru" | "en" | "all"
    val enabled: Boolean,
    val words: List<String>,
    val sourceType: String, // "file" | "url" | "custom" | "pack"
    val wordCount: Int = words.size,
    val isFileBacked: Boolean = false
)

data class ClipboardEntry(
    val text: String,
    val pinned: Boolean = false,
    val updatedAt: Long = 0L
)

data class QuickPasteClip(
    val text: String,
    val copiedAt: Long,
    val kind: String
)

data class TextShortcut(
    val id: String,
    val trigger: String,
    val replacement: String
)

object BerryPrefs {
    private const val PREFS_NAME = "berrytype_prefs_v2"
    private const val SEP = "\\u001F"
    private const val PREF_GEMINI_KEY_ENC = "gemini_api_key_enc"
    private const val PREF_GEMINI_KEY_LEGACY = "gemini_api_key"
    private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
    private const val KEYSTORE_ALIAS = "berrytype_gemini_key_v1"
    private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"
    private const val GCM_TAG_BITS = 128
    private val API_KEY_AAD = "berrytype:gemini_api_key:v1".toByteArray(Charsets.UTF_8)
    private val keyLock = Any()
    @Volatile
    private var lastApiKeyEncryptFailed: Boolean = false

    private fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun getOrCreateApiKeySecret(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = ks.getKey(KEYSTORE_ALIAS, null) as? SecretKey
        if (existing != null) return existing
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun encryptApiKey(plain: String): String? = synchronized(keyLock) {
        runCatching {
            val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateApiKeySecret())
            cipher.updateAAD(API_KEY_AAD)
            val plainBytes = plain.toByteArray(Charsets.UTF_8)
            val cipherBytes = try {
                cipher.doFinal(plainBytes)
            } finally {
                plainBytes.fill(0)
            }
            BerryEngine.encodeApiKeyEnvelope(cipher.iv, cipherBytes)
        }.getOrNull()
    }

    private fun decryptApiKey(envelope: String): String? = synchronized(keyLock) {
        val parsed = BerryEngine.parseApiKeyEnvelope(envelope) ?: return null
        val (iv, ct) = parsed
        runCatching {
            val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
            val key = ks.getKey(KEYSTORE_ALIAS, null) as? SecretKey ?: return@runCatching null
            val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
            cipher.updateAAD(API_KEY_AAD)
            val plainBytes = cipher.doFinal(ct)
            try {
                String(plainBytes, Charsets.UTF_8)
            } finally {
                plainBytes.fill(0)
            }
        }.getOrNull()
    }

    private fun readGeminiApiKey(p: SharedPreferences): String = synchronized(keyLock) {
        val encRaw = p.getString(PREF_GEMINI_KEY_ENC, null)
        var validEncPresent = false
        if (!encRaw.isNullOrBlank()) {
            val decrypted = decryptApiKey(encRaw)
            if (decrypted != null) {
                validEncPresent = true
                if (p.contains(PREF_GEMINI_KEY_LEGACY)) {
                    p.edit().remove(PREF_GEMINI_KEY_LEGACY).apply()
                }
                return decrypted.trim()
            }
            // Keystore key invalidated or stored envelope corrupted — drop unusable entry
            p.edit().remove(PREF_GEMINI_KEY_ENC).apply()
        }
        val legacyRaw = p.getString(PREF_GEMINI_KEY_LEGACY, null)?.trim()
        if (BerryEngine.shouldMigratePlaintextApiKey(if (validEncPresent) encRaw else null, legacyRaw)) {
            val plain = legacyRaw ?: ""
            val migrated = encryptApiKey(plain)
            if (migrated != null) {
                lastApiKeyEncryptFailed = false
                p.edit()
                    .putString(PREF_GEMINI_KEY_ENC, migrated)
                    .remove(PREF_GEMINI_KEY_LEGACY)
                    .apply()
            } else {
                lastApiKeyEncryptFailed = true
            }
            return plain
        }
        return ""
    }

    private fun writeGeminiApiKey(
        p: SharedPreferences,
        rawKey: String,
        editor: SharedPreferences.Editor
    ): Boolean = synchronized(keyLock) {
        val trimmed = rawKey.trim()
        if (trimmed.isEmpty()) {
            lastApiKeyEncryptFailed = false
            editor.remove(PREF_GEMINI_KEY_ENC)
            editor.remove(PREF_GEMINI_KEY_LEGACY)
            return true
        }
        val existingEnc = p.getString(PREF_GEMINI_KEY_ENC, null)
        val hasLegacy = p.contains(PREF_GEMINI_KEY_LEGACY)
        if (!existingEnc.isNullOrBlank()) {
            val current = decryptApiKey(existingEnc)?.trim()
            if (current == trimmed) {
                lastApiKeyEncryptFailed = false
                if (hasLegacy) editor.remove(PREF_GEMINI_KEY_LEGACY)
                return true
            }
        }
        val encrypted = encryptApiKey(trimmed)
        if (encrypted == null) {
            lastApiKeyEncryptFailed = true
            return false
        }
        lastApiKeyEncryptFailed = false
        editor.putString(PREF_GEMINI_KEY_ENC, encrypted)
        editor.remove(PREF_GEMINI_KEY_LEGACY)
        return true
    }

    fun getGeminiKeyStorageStatus(context: Context): String = synchronized(keyLock) {
        val p = prefs(context)
        val encRaw = p.getString(PREF_GEMINI_KEY_ENC, null)
        if (!encRaw.isNullOrBlank()) {
            return if (BerryEngine.isEncryptedApiKeyEnvelope(encRaw) && decryptApiKey(encRaw) != null) {
                "encrypted"
            } else {
                "error"
            }
        }
        if (lastApiKeyEncryptFailed) return "error"
        val legacyRaw = p.getString(PREF_GEMINI_KEY_LEGACY, null)?.trim()
        if (!legacyRaw.isNullOrEmpty()) return "legacy"
        return "empty"
    }

    fun registerListener(
        context: Context,
        listener: SharedPreferences.OnSharedPreferenceChangeListener
    ) {
        prefs(context).registerOnSharedPreferenceChangeListener(listener)
    }

    fun unregisterListener(
        context: Context,
        listener: SharedPreferences.OnSharedPreferenceChangeListener
    ) {
        prefs(context).unregisterOnSharedPreferenceChangeListener(listener)
    }

    fun loadSettings(context: Context): BerrySettings {
        val p = prefs(context)
        val seedId = p.getString("monet_seed", MonetSeed.SAGE.id)
        val themeId = p.getString("theme_mode", ThemeMode.SYSTEM.id)
        val switchId = p.getString("lang_switch", LangSwitchMode.BOTH.id)
        return BerrySettings(
            monetSeed = MonetSeed.entries.find { it.id == seedId } ?: MonetSeed.SAGE,
            themeMode = ThemeMode.entries.find { it.id == themeId } ?: ThemeMode.SYSTEM,
            physicalEmulation = p.getBoolean("physical_emulation", true),
            keyboardHeightPercent = p.getInt("keyboard_height", 100).coerceIn(80, 130),
            langSwitchMode = LangSwitchMode.entries.find { it.id == switchId } ?: LangSwitchMode.BOTH,
            isRussian = p.getBoolean("is_russian", true),
            autoCorrect = p.getBoolean("auto_correct", true),
            autoCapitalize = p.getBoolean("auto_capitalize", true),
            doubleSpacePeriod = p.getBoolean("double_space_period", true),
            emojiPrediction = p.getBoolean("emoji_prediction", true),
            userDictionaries = p.getBoolean("user_dictionaries", true),
            suggestContactNames = p.getBoolean("suggest_contact_names", true),
            hapticEnabled = p.getBoolean("haptic_enabled", true),
            hapticFeedbackEnabled = p.getBoolean("haptic_feedback_enabled", true),
            hapticDurationMs = p.getInt("haptic_duration_ms", 0),
            soundEnabled = p.getBoolean("sound_enabled", true),
            soundVolume = p.getInt("sound_volume", 8).coerceIn(1, 10),
            soundProfile = BerryEngine.normalizeSoundProfile(p.getString("sound_profile", "blackberry")),
            soundSpecialKeyTones = p.getBoolean("sound_special_key_tones", true),
            keyMagnification = p.getBoolean("key_magnification", true),
            popupDismissDelayMs = p.getInt("popup_dismiss_delay_ms", 0),
            longPressDelayMs = p.getInt("long_press_delay_ms", 380).coerceIn(200, 700),
            touchCalibrationEnabled = p.getBoolean("touch_calibration_enabled", true),
            touchCalibrationAuto = p.getBoolean("touch_calibration_auto", true),
            touchOffsetX = BerryEngine.clampTouchOffset(p.getFloat("touch_offset_x", 0f)),
            touchOffsetY = BerryEngine.clampTouchOffset(p.getFloat("touch_offset_y", 0f)),
            touchCalibrationSamples = BerryEngine.clampTouchCalibrationSamples(p.getInt("touch_calibration_samples", 0)),
            showQuickModesBar = p.getBoolean("show_quick_modes_bar", true),
            swipeExtensionsEnabled = p.getBoolean("swipe_extensions_enabled", true),
            numberRowEnabled = p.getBoolean("number_row_enabled", false),
            oneHandedMode = p.getString("one_handed_mode", "off")?.takeIf { it == "left" || it == "right" } ?: "off",
            swipeSensitivity = p.getString("swipe_sensitivity", "medium")?.takeIf { it == "low" || it == "high" } ?: "medium",
            keyboardLayoutMode = p.getString("keyboard_layout_mode", "qwerty")?.takeIf { it == "t9" } ?: "qwerty",
            githubRepo = p.getString("github_repo", null)?.takeIf { it.isNotBlank() } ?: "ypBa4ev/BerryType",
            autoUpdateIntervalHours = BerryEngine.normalizeAutoUpdateIntervalHours(
                p.getInt("auto_update_interval_hours", BerryEngine.DEFAULT_AUTO_UPDATE_INTERVAL_HOURS)
            ),
            autoUpdateWifiOnly = p.getBoolean("auto_update_wifi_only", true),
            aiEnabled = p.getBoolean("ai_enabled", true),
            aiTone = p.getString("ai_tone", "casual") ?: "casual",
            aiModel = BerryEngine.normalizeGeminiModelId(p.getString("ai_model", BerryEngine.DEFAULT_GEMINI_MODEL)),
            aiAutoFallback = p.getBoolean("ai_auto_fallback", true),
            geminiApiKey = readGeminiApiKey(p),
            voiceMode = p.getString("voice_mode", "smart")?.takeIf { it == "gemini_audio" } ?: "smart",
            xt9Enabled = p.getBoolean("xt9_enabled", true),
            textShortcutsEnabled = p.getBoolean("text_shortcuts_enabled", true),
            glideTypingEnabled = p.getBoolean("glide_typing_enabled", true),
            translatorEnabled = p.getBoolean("translator_enabled", true),
            translatorAiEnabled = p.getBoolean("translator_ai_enabled", true),
            translatorGoogleWebEnabled = p.getBoolean("translator_google_web_enabled", true),
            translatorMlKitEnabled = p.getBoolean("translator_mlkit_enabled", false),
            translatorPriority = p.getString("translator_priority", "ai_first")?.takeIf { it == "online_first" || it == "offline_first" } ?: "ai_first",
            translatorExternalIntentEnabled = p.getBoolean("translator_external_intent_enabled", true),
            clipboardTtlHours = BerryEngine.normalizeClipboardTtlHours(p.getInt("clipboard_ttl_hours", BerryEngine.DEFAULT_CLIPBOARD_TTL_HOURS)),
            clipboardFilterSensitive = p.getBoolean("clipboard_filter_sensitive", true),
            flickChipFontSize = p.getInt("flick_chip_font_size", 0).let { if (it > 0) it.coerceIn(10, 26) else 0 },
            flickChipWidthPx = p.getInt("flick_chip_width_dp", 0).let { if (it > 0) it.coerceIn(36, 180) else 0 },
            flickChipHeightPx = p.getInt("flick_chip_height_dp", 0).let { if (it > 0) it.coerceIn(16, 48) else 0 },
            flickChipOutlined = p.getBoolean("flick_chip_outlined", false),
            landscapeCompactMode = p.getString("landscape_compact_mode", "auto")?.takeIf { it == "on" || it == "off" } ?: "auto",
            splitLayoutMode = p.getString("split_layout_mode", "off")?.takeIf { it == "auto" || it == "on" } ?: "off",
            splitGapPx = p.getInt("split_gap_dp", 56).coerceIn(24, 140),
            keyFontSizePercent = p.getInt("key_font_size_percent", 100).coerceIn(75, 135),
            keySubLabelFontPercent = p.getInt("key_sub_label_font_percent", 100).coerceIn(70, 140),
            keySubLabelMode = p.getString("key_sub_label_mode", "both")?.takeIf { it == "primary" || it == "digits" } ?: "both",
            predictionMode = p.getString("prediction_mode", "flick")?.takeIf { it == "strip" } ?: "flick",
            perAppMemoryEnabled = p.getBoolean("per_app_memory_enabled", true),
            keyFontBold = p.getBoolean("key_font_bold", false),
            customAccentHex = BerryEngine.normalizeAccentHex(p.getString("custom_accent_hex", "") ?: "") ?: ""
        )
    }

    fun saveSettings(context: Context, s: BerrySettings) {
        val p = prefs(context)
        val editor = p.edit()
            .putString("monet_seed", s.monetSeed.id)
            .putString("theme_mode", s.themeMode.id)
            .putBoolean("physical_emulation", s.physicalEmulation)
            .putInt("keyboard_height", s.keyboardHeightPercent.coerceIn(80, 130))
            .putString("lang_switch", s.langSwitchMode.id)
            .putBoolean("is_russian", s.isRussian)
            .putBoolean("auto_correct", s.autoCorrect)
            .putBoolean("auto_capitalize", s.autoCapitalize)
            .putBoolean("double_space_period", s.doubleSpacePeriod)
            .putBoolean("emoji_prediction", s.emojiPrediction)
            .putBoolean("user_dictionaries", s.userDictionaries)
            .putBoolean("suggest_contact_names", s.suggestContactNames)
            .putBoolean("haptic_enabled", s.hapticEnabled)
            .putBoolean("haptic_feedback_enabled", s.hapticFeedbackEnabled)
            .putInt("haptic_duration_ms", s.hapticDurationMs)
            .putBoolean("sound_enabled", s.soundEnabled)
            .putInt("sound_volume", s.soundVolume.coerceIn(1, 10))
            .putString("sound_profile", BerryEngine.normalizeSoundProfile(s.soundProfile))
            .putBoolean("sound_special_key_tones", s.soundSpecialKeyTones)
            .putBoolean("key_magnification", s.keyMagnification)
            .putInt("popup_dismiss_delay_ms", s.popupDismissDelayMs)
            .putInt("long_press_delay_ms", s.longPressDelayMs.coerceIn(200, 700))
            .putBoolean("touch_calibration_enabled", s.touchCalibrationEnabled)
            .putBoolean("touch_calibration_auto", s.touchCalibrationAuto)
            .putFloat("touch_offset_x", BerryEngine.clampTouchOffset(s.touchOffsetX))
            .putFloat("touch_offset_y", BerryEngine.clampTouchOffset(s.touchOffsetY))
            .putInt("touch_calibration_samples", BerryEngine.clampTouchCalibrationSamples(s.touchCalibrationSamples))
            .putBoolean("show_quick_modes_bar", s.showQuickModesBar)
            .putBoolean("swipe_extensions_enabled", s.swipeExtensionsEnabled)
            .putBoolean("number_row_enabled", s.numberRowEnabled)
            .putString("one_handed_mode", if (s.oneHandedMode == "left" || s.oneHandedMode == "right") s.oneHandedMode else "off")
            .putString("swipe_sensitivity", if (s.swipeSensitivity == "low" || s.swipeSensitivity == "high") s.swipeSensitivity else "medium")
            .putString("keyboard_layout_mode", if (s.keyboardLayoutMode == "t9") "t9" else "qwerty")
            .putString("github_repo", s.githubRepo.trim())
            .putInt("auto_update_interval_hours", BerryEngine.normalizeAutoUpdateIntervalHours(s.autoUpdateIntervalHours))
            .putBoolean("auto_update_wifi_only", s.autoUpdateWifiOnly)
            .putBoolean("ai_enabled", s.aiEnabled)
            .putString("ai_tone", s.aiTone)
            .putString("ai_model", BerryEngine.normalizeGeminiModelId(s.aiModel))
            .putBoolean("ai_auto_fallback", s.aiAutoFallback)
            .putString("voice_mode", if (s.voiceMode == "gemini_audio") "gemini_audio" else "smart")
            .putBoolean("xt9_enabled", s.xt9Enabled)
            .putBoolean("text_shortcuts_enabled", s.textShortcutsEnabled)
            .putBoolean("glide_typing_enabled", s.glideTypingEnabled)
            .putBoolean("translator_enabled", s.translatorEnabled)
            .putBoolean("translator_ai_enabled", s.translatorAiEnabled)
            .putBoolean("translator_google_web_enabled", s.translatorGoogleWebEnabled)
            .putBoolean("translator_mlkit_enabled", s.translatorMlKitEnabled)
            .putString("translator_priority", BerryEngine.normalizeTranslatorPriority(s.translatorPriority))
            .putBoolean("translator_external_intent_enabled", s.translatorExternalIntentEnabled)
            .putInt("clipboard_ttl_hours", BerryEngine.normalizeClipboardTtlHours(s.clipboardTtlHours))
            .putBoolean("clipboard_filter_sensitive", s.clipboardFilterSensitive)
            .putInt("flick_chip_font_size", if (s.flickChipFontSize > 0) s.flickChipFontSize.coerceIn(10, 26) else 0)
            .putInt("flick_chip_width_dp", if (s.flickChipWidthPx > 0) s.flickChipWidthPx.coerceIn(36, 180) else 0)
            .putInt("flick_chip_height_dp", if (s.flickChipHeightPx > 0) s.flickChipHeightPx.coerceIn(16, 48) else 0)
            .putBoolean("flick_chip_outlined", s.flickChipOutlined)
            .putString("landscape_compact_mode", if (s.landscapeCompactMode == "on" || s.landscapeCompactMode == "off") s.landscapeCompactMode else "auto")
            .putString("split_layout_mode", if (s.splitLayoutMode == "auto" || s.splitLayoutMode == "on") s.splitLayoutMode else "off")
            .putInt("split_gap_dp", s.splitGapPx.coerceIn(24, 140))
            .putInt("key_font_size_percent", s.keyFontSizePercent.coerceIn(75, 135))
            .putInt("key_sub_label_font_percent", s.keySubLabelFontPercent.coerceIn(70, 140))
            .putString("key_sub_label_mode", if (s.keySubLabelMode == "primary" || s.keySubLabelMode == "digits") s.keySubLabelMode else "both")
            .putString("prediction_mode", if (s.predictionMode == "strip") "strip" else "flick")
            .putBoolean("per_app_memory_enabled", s.perAppMemoryEnabled)
            .putBoolean("key_font_bold", s.keyFontBold)
            .putString("custom_accent_hex", BerryEngine.normalizeAccentHex(s.customAccentHex) ?: "")
        writeGeminiApiKey(p, s.geminiApiKey, editor)
        editor.apply()
    }

    fun loadT9InputMode(context: Context): String {
        val raw = prefs(context).getString("t9_input_mode", "t9")
        return when (raw) {
            "multitap", "numpad" -> raw
            else -> "t9"
        }
    }

    data class CachedUpdateState(
        val lastCheckedAtMs: Long = 0L,
        val latestTag: String? = null,
        val latestApkUrl: String? = null,
        val latestReleaseNotes: List<String> = emptyList()
    )

    fun loadCachedUpdateState(context: Context): CachedUpdateState {
        val p = prefs(context)
        val notesRaw = p.getString("update_cached_notes", null)
        val notes = if (notesRaw.isNullOrBlank()) {
            emptyList()
        } else {
            runCatching {
                val arr = JSONArray(notesRaw)
                buildList {
                    for (i in 0 until arr.length()) {
                        val item = arr.optString(i, "").trim()
                        if (item.isNotEmpty()) add(item)
                    }
                }
            }.getOrDefault(emptyList())
        }
        return CachedUpdateState(
            lastCheckedAtMs = p.getLong("update_last_checked_at", 0L).coerceAtLeast(0L),
            latestTag = p.getString("update_cached_tag", null)?.takeIf { it.isNotBlank() },
            latestApkUrl = p.getString("update_cached_apk_url", null)?.takeIf { it.isNotBlank() },
            latestReleaseNotes = notes
        )
    }

    fun saveCachedUpdateState(
        context: Context,
        lastCheckedAtMs: Long,
        latestTag: String?,
        latestApkUrl: String?,
        latestReleaseNotes: List<String>
    ) {
        val notesJson = JSONArray().apply {
            latestReleaseNotes.take(12).forEach { put(it) }
        }.toString()
        prefs(context).edit()
            .putLong("update_last_checked_at", lastCheckedAtMs.coerceAtLeast(0L))
            .putString("update_cached_tag", latestTag?.trim().orEmpty())
            .putString("update_cached_apk_url", latestApkUrl?.trim().orEmpty())
            .putString("update_cached_notes", notesJson)
            .apply()
    }

    fun saveT9InputMode(context: Context, mode: String) {
        val safe = when (mode) {
            "multitap", "numpad" -> mode
            else -> "t9"
        }
        prefs(context).edit().putString("t9_input_mode", safe).apply()
    }

    fun loadRecentEmojis(context: Context): List<String> {
        val raw = prefs(context).getString("recent_emojis", null)
        if (raw.isNullOrBlank()) return BerryEngine.DEFAULT_POPULAR_EMOJIS
        return raw.split(SEP).filter { it.isNotBlank() }
    }

    fun pushRecentEmoji(context: Context, emoji: String): List<String> {
        val cur = loadRecentEmojis(context)
        val next = (listOf(emoji) + cur.filter { it != emoji }).take(24)
        prefs(context).edit().putString("recent_emojis", next.joinToString(SEP)).apply()
        return next
    }

    fun loadLearnedWords(context: Context): List<String> {
        val raw = prefs(context).getString("learned_words", null) ?: return emptyList()
        return raw.split(SEP).filter { it.isNotBlank() }
    }

    fun learnWord(context: Context, word: String, force: Boolean = false): List<String> {
        val clean = word.trim().lowercase()
        val minLen = if (force) 2 else 3
        if (clean.length < minLen || clean.contains(' ')) return loadLearnedWords(context)
        if (force) unblockWord(context, clean)
        val cur = loadLearnedWords(context)
        val next = (listOf(clean) + cur.filter { !it.equals(clean, ignoreCase = true) }).take(150)
        prefs(context).edit().putString("learned_words", next.joinToString(SEP)).apply()
        return next
    }

    fun removeLearnedWord(context: Context, word: String): List<String> {
        val target = word.trim().lowercase()
        val next = loadLearnedWords(context).filter { !it.equals(target, ignoreCase = true) }
        prefs(context).edit().putString("learned_words", next.joinToString(SEP)).apply()
        return next
    }

    fun clearLearnedWords(context: Context) {
        prefs(context).edit().remove("learned_words").apply()
    }

    fun loadBlockedWords(context: Context): List<String> {
        val raw = prefs(context).getString("blocked_words", null) ?: return emptyList()
        return raw.split(SEP).map { it.trim().lowercase() }.filter { it.isNotBlank() }.distinct().take(300)
    }

    fun blockWord(context: Context, word: String): List<String> {
        val clean = word.trim().lowercase()
        if (clean.isEmpty()) return loadBlockedWords(context)
        removeLearnedWord(context, clean)
        removeWordFromBigrams(context, clean)
        val cur = loadBlockedWords(context)
        val next = (listOf(clean) + cur.filter { !it.equals(clean, ignoreCase = true) }).take(300)
        prefs(context).edit().putString("blocked_words", next.joinToString(SEP)).apply()
        return next
    }

    fun unblockWord(context: Context, word: String): List<String> {
        val clean = word.trim().lowercase()
        val next = loadBlockedWords(context).filter { !it.equals(clean, ignoreCase = true) }
        prefs(context).edit().putString("blocked_words", next.joinToString(SEP)).apply()
        return next
    }

    fun clearBlockedWords(context: Context) {
        prefs(context).edit().remove("blocked_words").apply()
    }

    fun removeWordFromBigrams(context: Context, word: String): Map<String, Map<String, Int>> {
        val target = word.trim().lowercase()
        val cur = loadLearnedBigrams(context)
        if (target.isEmpty() || cur.isEmpty()) return cur
        val nextMap = LinkedHashMap<String, Map<String, Int>>()
        var changed = false
        for ((k, v) in cur) {
            if (k.equals(target, ignoreCase = true)) {
                changed = true
                continue
            }
            val filtered = v.filterKeys { !it.equals(target, ignoreCase = true) }
            if (filtered.size != v.size) changed = true
            if (filtered.isNotEmpty()) nextMap[k] = filtered
        }
        if (!changed) return cur
        val root = JSONObject()
        for ((k, v) in nextMap) {
            val child = JSONObject()
            for ((nw, cnt) in v) child.put(nw, cnt)
            root.put(k, child)
        }
        prefs(context).edit().putString("learned_bigrams_json", root.toString()).apply()
        return nextMap
    }

    fun loadLearnedBigrams(context: Context): Map<String, Map<String, Int>> {
        val raw = prefs(context).getString("learned_bigrams_json", null) ?: return emptyMap()
        return runCatching {
            val root = JSONObject(raw)
            val out = LinkedHashMap<String, Map<String, Int>>()
            val keys = root.keys()
            while (keys.hasNext() && out.size < 200) {
                val prev = keys.next().trim().lowercase()
                if (prev.length < 2) continue
                val childObj = root.optJSONObject(prev) ?: continue
                val nextMap = LinkedHashMap<String, Int>()
                val cKeys = childObj.keys()
                while (cKeys.hasNext() && nextMap.size < 12) {
                    val nw = cKeys.next().trim().lowercase()
                    val cnt = childObj.optInt(nw, 0)
                    if (nw.length >= 2 && cnt > 0) nextMap[nw] = cnt
                }
                if (nextMap.isNotEmpty()) out[prev] = nextMap
            }
            out
        }.getOrDefault(emptyMap())
    }

    fun recordBigram(context: Context, prevWord: String, nextWord: String): Map<String, Map<String, Int>> {
        val p = prevWord.trim().lowercase()
        val n = nextWord.trim().lowercase()
        val cur = loadLearnedBigrams(context)
        if (p.length < 2 || n.length < 2 || p.contains(' ') || n.contains(' ')) return cur
        val updated = LinkedHashMap<String, MutableMap<String, Int>>()
        for ((k, v) in cur) {
            if (k != p) updated[k] = v.toMutableMap()
        }
        val bucket = (cur[p] ?: emptyMap()).toMutableMap()
        bucket[n] = (bucket[n] ?: 0) + 1
        val topNext = bucket.entries.sortedByDescending { it.value }.take(12).associate { it.key to it.value }.toMutableMap()
        val finalMap = LinkedHashMap<String, Map<String, Int>>()
        finalMap[p] = topNext
        for ((k, v) in updated) {
            if (finalMap.size >= 200) break
            finalMap[k] = v
        }
        val root = JSONObject()
        for ((k, v) in finalMap) {
            val child = JSONObject()
            for ((nw, cnt) in v) child.put(nw, cnt)
            root.put(k, child)
        }
        prefs(context).edit().putString("learned_bigrams_json", root.toString()).apply()
        return finalMap
    }

    fun getLearnedNextWords(
        bigrams: Map<String, Map<String, Int>>,
        prevWord: String,
        limit: Int = 6
    ): List<Pair<String, Int>> {
        val key = prevWord.trim().lowercase()
        if (key.isEmpty()) return emptyList()
        val map = bigrams[key] ?: return emptyList()
        return map.entries.sortedByDescending { it.value }.take(limit).map { it.key to it.value }
    }

    fun normalizeDictionaryWord(raw: String): String? {
        val cleaned = raw.trim()
            .trim { !it.isLetter() }
            .lowercase()
        if (cleaned.length < 2 || cleaned.length > 48) return null
        if (cleaned.any { it.isWhitespace() }) return null
        if (!Regex("^[a-zA-Zа-яА-ЯёЁ'-]+$").matches(cleaned)) return null
        if (cleaned.count { it.isLetter() } < 2) return null
        return cleaned
    }

    const val MAX_EXTERNAL_DICT_WORDS = 2_000_000
    const val MAX_INLINE_EXTERNAL_DICT_WORDS = 5_000
    const val MAX_BACKUP_DICT_WORDS = 50_000
    private const val EXTERNAL_SORT_CHUNK_SIZE = 150_000
    private const val PREF_EXTERNAL_DICTS_VERSION = "external_dicts_version"

    private fun safeDictFileName(id: String): String {
        val cleaned = id.trim().replace(Regex("[^a-zA-Z0-9_-]+"), "_").take(80)
        return (cleaned.ifEmpty { "dict" }) + ".txt"
    }

    private fun externalDictsDir(context: Context): File =
        File(context.filesDir, "external_dicts").apply { mkdirs() }

    private fun externalDictFile(context: Context, id: String): File =
        File(externalDictsDir(context), safeDictFileName(id))

    fun loadExternalDictsVersion(context: Context): Long =
        prefs(context).getLong(PREF_EXTERNAL_DICTS_VERSION, 0L)

    fun parseDictionaryText(
        rawText: String,
        fileName: String = "",
        maxWords: Int = MAX_EXTERNAL_DICT_WORDS
    ): List<String> {
        val trimmed = rawText.replace("\\uFEFF", "").trim()
        if (trimmed.isEmpty()) return emptyList()
        val cap = maxWords.coerceAtLeast(1)
        val lowerName = fileName.lowercase()
        val seen = LinkedHashSet<String>()

        fun pushToken(token: String) {
            if (seen.size >= cap) return
            normalizeDictionaryWord(token)?.let { seen.add(it) }
        }

        if (lowerName.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
            try {
                if (trimmed.startsWith("[")) {
                    val arr = JSONArray(trimmed)
                    for (i in 0 until arr.length()) {
                        val item = arr.opt(i)
                        if (item is String) pushToken(item)
                        else if (item is JSONObject) {
                            val w = item.optString("word").ifEmpty { item.optString("term") }
                            if (w.isNotEmpty()) pushToken(w)
                        }
                    }
                } else {
                    val obj = JSONObject(trimmed)
                    val arr = obj.optJSONArray("words")
                        ?: obj.optJSONArray("terms")
                        ?: obj.optJSONArray("dictionary")
                    if (arr != null) {
                        for (i in 0 until arr.length()) {
                            pushToken(arr.optString(i))
                        }
                    } else {
                        val keys = obj.keys()
                        while (keys.hasNext()) pushToken(keys.next())
                    }
                }
                if (seen.isNotEmpty()) return seen.toList()
            } catch (_: Exception) {
                // Fall back to line-based parsing
            }
        }

        val lines = trimmed.lines()
        val isDic = lowerName.endsWith(".dic") ||
            (lines.size > 1 && lines[0].trim().all { it.isDigit() } && lines.drop(1).take(5).any { it.contains('/') })
        val isTabular = lowerName.endsWith(".csv") || lowerName.endsWith(".tsv")

        for ((idx, rawLine) in lines.withIndex()) {
            if (seen.size >= cap) break
            val line = rawLine.trim()
            if (line.isEmpty()) continue
            if (idx == 0 && line.all { it.isDigit() }) continue
            if (line.startsWith("#") || line.startsWith("//")) continue
            if (isDic) {
                val primary = line.split(Regex("\\\\s+")).firstOrNull()?.substringBefore('/') ?: ""
                pushToken(primary)
                continue
            }
            if (isTabular) {
                val cells = line.split(Regex("[\\t,;]+"))
                val first = cells.firstOrNull()?.trim { it == '"' || it == ' ' || it.code == 39 } ?: ""
                if (idx == 0 && first.lowercase() in listOf("word", "words", "term", "слово", "слова")) continue
                for (cell in cells) {
                    pushToken(cell.trim { it == '"' || it == ' ' || it.code == 39 })
                }
                continue
            }
            for (token in line.split(Regex("[\\\\s,;|\\t]+"))) {
                pushToken(token)
            }
        }
        return seen.toList()
    }

    private fun writeSortedUniqueChunk(chunk: MutableList<String>, cacheDir: File, index: Int): File {
        chunk.sort()
        val chunkFile = File(cacheDir, "berry_dict_chunk_\${System.nanoTime()}_$index.tmp")
        chunkFile.bufferedWriter(Charsets.UTF_8).use { writer ->
            var prev = ""
            for (w in chunk) {
                if (w != prev) {
                    writer.write(w)
                    writer.newLine()
                    prev = w
                }
            }
        }
        chunk.clear()
        return chunkFile
    }

    private fun mergeSortedFiles(inputs: List<File>, output: File, maxWords: Int = MAX_EXTERNAL_DICT_WORDS): Int {
        data class Cursor(val word: String, val reader: BufferedReader)
        val readers = mutableListOf<BufferedReader>()
        val pq = PriorityQueue<Cursor>(compareBy { it.word })
        var written = 0
        try {
            for (f in inputs) {
                if (!f.exists()) continue
                val r = f.bufferedReader(Charsets.UTF_8)
                readers.add(r)
                val first = r.readLine()
                if (!first.isNullOrEmpty()) pq.add(Cursor(first, r))
            }
            output.parentFile?.mkdirs()
            val tmpOut = File(output.parentFile, output.name + ".tmp")
            tmpOut.bufferedWriter(Charsets.UTF_8).use { writer ->
                var last = ""
                while (pq.isNotEmpty() && written < maxWords) {
                    val cur = pq.poll() ?: break
                    if (cur.word != last) {
                        writer.write(cur.word)
                        writer.newLine()
                        last = cur.word
                        written++
                    }
                    val next = cur.reader.readLine()
                    if (!next.isNullOrEmpty()) {
                        pq.add(Cursor(next, cur.reader))
                    }
                }
            }
            if (output.exists()) output.delete()
            tmpOut.renameTo(output)
        } finally {
            for (r in readers) {
                runCatching { r.close() }
            }
        }
        return written
    }

    /**
     * Streams a dictionary file of arbitrary size (100k - 2M+ words) without loading it
     * into SharedPreferences or risking OOM. Uses chunked external merge-sort so peak
     * RAM stays low even for 30+ MB word lists.
     */
    fun importExternalDictionaryFromStream(
        context: Context,
        inputStream: InputStream,
        fileName: String,
        dictId: String,
        title: String,
        langOverride: String? = null,
        sourceType: String = "file",
        maxWords: Int = MAX_EXTERNAL_DICT_WORDS
    ): Pair<ExternalDictionary?, String> {
        val lowerName = fileName.lowercase()
        val cap = maxWords.coerceAtLeast(1)

        // JSON requires parsing the whole document
        if (lowerName.endsWith(".json")) {
            val raw = inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val parsed = parseDictionaryText(raw, fileName, cap)
            if (parsed.isEmpty()) {
                return null to "В файле «$fileName» не найдено подходящих слов"
            }
            val lang = langOverride ?: detectDictionaryLanguage(parsed)
            return if (parsed.size <= MAX_INLINE_EXTERNAL_DICT_WORDS) {
                ExternalDictionary(
                    id = dictId,
                    name = title,
                    lang = lang,
                    enabled = true,
                    words = parsed,
                    sourceType = sourceType,
                    wordCount = parsed.size,
                    isFileBacked = false
                ) to "Добавлен словарь «$title» (\${parsed.size} слов)"
            } else {
                val outFile = externalDictFile(context, dictId)
                val sorted = parsed.sorted()
                outFile.bufferedWriter(Charsets.UTF_8).use { writer ->
                    for (w in sorted) {
                        writer.write(w)
                        writer.newLine()
                    }
                }
                ExternalDictionary(
                    id = dictId,
                    name = title,
                    lang = lang,
                    enabled = true,
                    words = emptyList(),
                    sourceType = sourceType,
                    wordCount = sorted.size,
                    isFileBacked = true
                ) to "Добавлен словарь «$title» (\${sorted.size} слов)"
            }
        }

        val tempChunks = mutableListOf<File>()
        val sampleWords = ArrayList<String>(120)
        val chunk = ArrayList<String>(EXTERNAL_SORT_CHUNK_SIZE)
        val isDic = lowerName.endsWith(".dic")
        val isTabular = lowerName.endsWith(".csv") || lowerName.endsWith(".tsv")
        val wsRegex = Regex("\\\\s+")
        val tabRegex = Regex("[\\t,;]+")
        val plainSplitRegex = Regex("[\\\\s,;|\\t]+")

        try {
            var lineIdx = 0
            var totalAccepted = 0
            var detectDicHeader = false
            BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8), 32 * 1024).use { reader ->
                while (totalAccepted < cap * 2) {
                    val rawLine = reader.readLine() ?: break
                    val line = (if (lineIdx == 0) rawLine.replace("\\uFEFF", "") else rawLine).trim()
                    if (line.isEmpty()) {
                        lineIdx++
                        continue
                    }
                    if (lineIdx == 0 && line.all { it.isDigit() }) {
                        detectDicHeader = true
                        lineIdx++
                        continue
                    }
                    if (line.startsWith("#") || line.startsWith("//")) {
                        lineIdx++
                        continue
                    }

                    fun acceptRaw(token: String) {
                        val norm = normalizeDictionaryWord(token) ?: return
                        if (sampleWords.size < 120) sampleWords.add(norm)
                        chunk.add(norm)
                        totalAccepted++
                        if (chunk.size >= EXTERNAL_SORT_CHUNK_SIZE) {
                            tempChunks.add(writeSortedUniqueChunk(chunk, context.cacheDir, tempChunks.size))
                        }
                    }

                    when {
                        isDic || (detectDicHeader && line.contains('/')) -> {
                            val primary = line.split(wsRegex).firstOrNull()?.substringBefore('/') ?: ""
                            acceptRaw(primary)
                        }
                        isTabular -> {
                            val cells = line.split(tabRegex)
                            val first = cells.firstOrNull()?.trim { it == '"' || it == ' ' || it.code == 39 } ?: ""
                            if (lineIdx == 0 && first.lowercase() in listOf("word", "words", "term", "слово", "слова")) {
                                lineIdx++
                                continue
                            }
                            for (cell in cells) {
                                acceptRaw(cell.trim { it == '"' || it == ' ' || it.code == 39 })
                            }
                        }
                        else -> {
                            for (token in line.split(plainSplitRegex)) {
                                acceptRaw(token)
                            }
                        }
                    }
                    lineIdx++
                }
            }

            if (chunk.isNotEmpty()) {
                tempChunks.add(writeSortedUniqueChunk(chunk, context.cacheDir, tempChunks.size))
            }
            if (tempChunks.isEmpty()) {
                return null to "В файле «$fileName» не найдено подходящих слов"
            }

            val outFile = externalDictFile(context, dictId)
            val uniqueCount = mergeSortedFiles(tempChunks, outFile, cap)
            if (uniqueCount == 0) {
                outFile.delete()
                return null to "В файле «$fileName» не найдено подходящих слов"
            }
            val lang = langOverride ?: detectDictionaryLanguage(sampleWords)
            return if (uniqueCount <= MAX_INLINE_EXTERNAL_DICT_WORDS) {
                val words = outFile.bufferedReader(Charsets.UTF_8).useLines { it.filter { w -> w.isNotEmpty() }.toList() }
                outFile.delete()
                ExternalDictionary(
                    id = dictId,
                    name = title,
                    lang = lang,
                    enabled = true,
                    words = words,
                    sourceType = sourceType,
                    wordCount = words.size,
                    isFileBacked = false
                ) to "Добавлен словарь «$title» (\${words.size} слов)"
            } else {
                ExternalDictionary(
                    id = dictId,
                    name = title,
                    lang = lang,
                    enabled = true,
                    words = emptyList(),
                    sourceType = sourceType,
                    wordCount = uniqueCount,
                    isFileBacked = true
                ) to "Добавлен словарь «$title» ($uniqueCount слов)"
            }
        } finally {
            for (f in tempChunks) {
                runCatching { f.delete() }
            }
        }
    }

    fun detectDictionaryLanguage(words: List<String>): String {
        var ruCount = 0
        var enCount = 0
        for (w in words.take(120)) {
            if (w.any { it in 'а'..'я' || it in 'А'..'Я' || it == 'ё' || it == 'Ё' }) ruCount++
            if (w.any { it in 'a'..'z' || it in 'A'..'Z' }) enCount++
        }
        val total = ruCount + enCount
        if (total == 0) return "all"
        if (ruCount >= 2 && enCount >= 2 && kotlin.math.min(ruCount, enCount).toFloat() / total >= 0.2f) {
            return "all"
        }
        return if (ruCount >= enCount) "ru" else "en"
    }

    val BUILTIN_EXTERNAL_DICTS: List<ExternalDictionary> = listOf(
        ExternalDictionary(
            id = "pack-it-dev",
            name = "IT и разработка",
            lang = "all",
            enabled = true,
            sourceType = "pack",
            words = listOf(
                "репозиторий", "коммит", "деплой", "микросервис", "бэкенд", "фронтенд",
                "рефакторинг", "асинхронный", "контейнер", "кубернетес", "докер",
                "тайпскрипт", "котлин", "композиция", "пулреквест", "дебаггер",
                "профайлер", "кэширование", "вебхук", "линтинг", "пайплайн",
                "эндпоинт", "скриншот", "кластер", "миграция", "роутинг", "автотест",
                "фреймворк", "нейросеть", "промпт", "эмбеддинг", "токен", "валидация",
                "backend", "frontend", "refactor", "kubernetes", "typescript",
                "coroutine", "composable", "webhook", "endpoint", "payload",
                "middleware", "deploy", "hotfix", "linter", "changelog", "codebase"
            )
        ),
        ExternalDictionary(
            id = "pack-medicine-ru",
            name = "Медицина и фарма",
            lang = "ru",
            enabled = true,
            sourceType = "pack",
            words = listOf(
                "терапевт", "кардиолог", "невролог", "анализы", "гемоглобин",
                "антибиотик", "рецепт", "дозировка", "симптомы", "профилактика",
                "диагностика", "вакцинация", "иммунитет", "томография", "ультразвук",
                "электрокардиограмма", "метаболизм", "витамины", "аллерголог",
                "педиатр", "эндокринолог", "ортопед", "офтальмолог", "стоматолог",
                "реабилитация", "физиотерапия", "ингаляция", "сатурация", "биохимия",
                "ферритин", "холестерин", "анамнез", "эпикриз", "госпитализация",
                "стационар", "поликлиника", "амбулаторно", "консультация", "терапия"
            )
        ),
        ExternalDictionary(
            id = "pack-business-ru",
            name = "Бизнес и право",
            lang = "ru",
            enabled = true,
            sourceType = "pack",
            words = listOf(
                "контрагент", "накладная", "реквизиты", "бухгалтерия", "счет-фактура",
                "доверенность", "арбитраж", "допсоглашение", "подписант", "претензия",
                "аудит", "дебиторка", "кредиторка", "дивиденды", "инвестиции",
                "капитализация", "оферта", "акцепт", "пролонгация", "расторжение",
                "неустойка", "юрисконсульт", "комплаенс", "тендер", "котировка",
                "бюджетирование", "рентабельность", "маржинальность", "франшиза",
                "эквайринг", "инкассация", "декларация", "налогообложение",
                "конфиденциальность", "субподряд", "лицензирование", "сертификация"
            )
        )
    )

    fun loadExternalDictionaries(context: Context): List<ExternalDictionary> {
        val raw = prefs(context).getString("external_dictionaries_json", null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            val list = mutableListOf<ExternalDictionary>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val id = obj.optString("id")
                val isFileBacked = obj.optBoolean("isFileBacked", false)
                val wordsArr = obj.optJSONArray("words")
                val words = mutableListOf<String>()
                if (!isFileBacked && wordsArr != null) {
                    for (j in 0 until wordsArr.length()) {
                        val w = wordsArr.optString(j)
                        if (w.isNotBlank()) words.add(w)
                    }
                }
                val count = if (obj.has("wordCount")) {
                    obj.optInt("wordCount", words.size).coerceAtLeast(0)
                } else {
                    words.size
                }
                val safeCount = if (isFileBacked && !externalDictFile(context, id).exists()) 0 else count
                list.add(
                    ExternalDictionary(
                        id = id,
                        name = obj.optString("name"),
                        lang = obj.optString("lang", "all"),
                        enabled = obj.optBoolean("enabled", true),
                        words = words,
                        sourceType = obj.optString("sourceType", "custom"),
                        wordCount = safeCount,
                        isFileBacked = isFileBacked
                    )
                )
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveExternalDictionaries(context: Context, dicts: List<ExternalDictionary>) {
        val arr = JSONArray()
        val keepFiles = HashSet<String>()
        for (dict in dicts) {
            var isFile = dict.isFileBacked
            var wordsToWrite = dict.words
            var count = dict.wordCount
            if (!isFile && dict.words.size > MAX_INLINE_EXTERNAL_DICT_WORDS) {
                val f = externalDictFile(context, dict.id)
                val sorted = dict.words.mapNotNull { normalizeDictionaryWord(it) }.distinct().sorted()
                f.bufferedWriter(Charsets.UTF_8).use { writer ->
                    for (w in sorted) {
                        writer.write(w)
                        writer.newLine()
                    }
                }
                isFile = true
                wordsToWrite = emptyList()
                count = sorted.size
            }
            if (isFile) {
                keepFiles.add(safeDictFileName(dict.id))
            }
            val obj = JSONObject().apply {
                put("id", dict.id)
                put("name", dict.name)
                put("lang", dict.lang)
                put("enabled", dict.enabled)
                put("sourceType", dict.sourceType)
                put("wordCount", count)
                put("isFileBacked", isFile)
                put("words", if (isFile) JSONArray() else JSONArray(wordsToWrite))
            }
            arr.put(obj)
        }
        // Clean up orphaned dictionary files
        externalDictsDir(context).listFiles()?.forEach { file ->
            if (file.isFile && file.name.endsWith(".txt") && !keepFiles.contains(file.name)) {
                runCatching { file.delete() }
            }
        }
        val nextVer = loadExternalDictsVersion(context) + 1L
        prefs(context).edit()
            .putString("external_dictionaries_json", arr.toString())
            .putLong(PREF_EXTERNAL_DICTS_VERSION, nextVer)
            .apply()
    }

    fun searchExternalDictionaryWords(
        context: Context,
        dictId: String,
        query: String,
        limit: Int = 30
    ): List<String> {
        val file = externalDictFile(context, dictId)
        if (!file.exists()) return emptyList()
        val needle = query.trim().lowercase()
        val out = ArrayList<String>(limit)
        return runCatching {
            file.bufferedReader(Charsets.UTF_8).useLines { lines ->
                for (line in lines) {
                    if (line.isEmpty()) continue
                    if (needle.isEmpty() || line.contains(needle, ignoreCase = true)) {
                        out.add(line)
                        if (out.size >= limit) break
                    }
                }
            }
            out
        }.getOrDefault(emptyList())
    }

    fun loadActiveExternalWords(context: Context, isRussian: Boolean): List<String> {
        val targetLang = if (isRussian) "ru" else "en"
        val seen = LinkedHashSet<String>()
        for (dict in loadExternalDictionaries(context)) {
            if (!dict.enabled || dict.isFileBacked) continue
            if (dict.lang != "all" && dict.lang != targetLang) continue
            for (w in dict.words) {
                normalizeDictionaryWord(w)?.let { seen.add(it) }
            }
        }
        return seen.toList()
    }

    fun loadActiveExternalWordStore(context: Context, isRussian: Boolean): ExternalWordStore? {
        val targetLang = if (isRussian) "ru" else "en"
        val files = loadExternalDictionaries(context)
            .filter { it.enabled && it.isFileBacked && (it.lang == "all" || it.lang == targetLang) }
            .map { externalDictFile(context, it.id) }
            .filter { it.exists() && it.length() > 0L }
        if (files.isEmpty()) return null
        return runCatching {
            if (files.size == 1) {
                ExternalWordStore.fromSortedBytes(files[0].readBytes())
            } else {
                val mergedTmp = File(context.cacheDir, "berry_ext_merged_\${targetLang}.tmp")
                try {
                    mergeSortedFiles(files, mergedTmp, MAX_EXTERNAL_DICT_WORDS * 2)
                    ExternalWordStore.fromSortedBytes(mergedTmp.readBytes())
                } finally {
                    runCatching { mergedTmp.delete() }
                }
            }
        }.getOrNull()
    }

    fun loadQuickPhrases(context: Context, isRussian: Boolean): List<String> {
        val key = if (isRussian) "quick_phrases_ru" else "quick_phrases_en"
        val raw = prefs(context).getString(key, null)
        if (raw == null) {
            return if (isRussian) {
                listOf(
                    "Сейчас перезвоню",
                    "Буду через 10 минут",
                    "Отправил на почту, проверь пожалуйста",
                    "Договорились, спасибо!",
                    "На созвоне, напишу чуть позже",
                    "Давай обсудим завтра утром"
                )
            } else {
                listOf(
                    "I will call you right back",
                    "On my way, 10 mins out",
                    "Sent to your email, please check",
                    "Sounds good, thank you!",
                    "In a meeting right now, text you soon"
                )
            }
        }
        return raw.split(SEP).filter { it.isNotBlank() }
    }

    fun saveQuickPhrases(context: Context, isRussian: Boolean, phrases: List<String>) {
        val key = if (isRussian) "quick_phrases_ru" else "quick_phrases_en"
        prefs(context).edit().putString(key, phrases.joinToString(SEP)).apply()
    }

    val DEFAULT_TEXT_SHORTCUTS: List<TextShortcut> = listOf(
        TextShortcut("sc-priv", "прив", "Привет, как дела?"),
        TextShortcut("sc-email", "почт", "example@mail.ru"),
        TextShortcut("sc-phone", "тел", "+7 (999) 000-00-00"),
        TextShortcut("sc-addr", "адр", "Москва, ул. Примерная, 1"),
        TextShortcut("sc-sps", "спс", "Спасибо большое!"),
        TextShortcut("sc-br", "br", "Best regards,")
    )

    fun normalizeShortcutTrigger(raw: String): String =
        raw.trim().lowercase().filterNot { it.isWhitespace() }.take(32)

    fun loadTextShortcuts(context: Context): List<TextShortcut> {
        val raw = prefs(context).getString("text_shortcuts_json", null)
            ?: return DEFAULT_TEXT_SHORTCUTS
        return runCatching {
            val arr = JSONArray(raw)
            val seen = HashSet<String>()
            val out = mutableListOf<TextShortcut>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val trigger = normalizeShortcutTrigger(obj.optString("trigger", ""))
                val replacement = obj.optString("replacement", "").trim().take(500)
                if (trigger.isEmpty() || replacement.isEmpty() || !seen.add(trigger)) continue
                val id = obj.optString("id", "").trim().ifBlank { "sc-$trigger" }
                out.add(TextShortcut(id = id, trigger = trigger, replacement = replacement))
                if (out.size >= 200) break
            }
            out
        }.getOrElse { DEFAULT_TEXT_SHORTCUTS }
    }

    fun saveTextShortcuts(context: Context, list: List<TextShortcut>) {
        val arr = JSONArray()
        for (item in list.take(200)) {
            val trigger = normalizeShortcutTrigger(item.trigger)
            val replacement = item.replacement.trim().take(500)
            if (trigger.isEmpty() || replacement.isEmpty()) continue
            arr.put(JSONObject().apply {
                put("id", item.id.ifBlank { "sc-$trigger" })
                put("trigger", trigger)
                put("replacement", replacement)
            })
        }
        prefs(context).edit().putString("text_shortcuts_json", arr.toString()).apply()
    }

    private fun sortClipboardEntries(entries: List<ClipboardEntry>): List<ClipboardEntry> {
        val pinned = entries.filter { it.pinned }
        val unpinned = entries.filter { !it.pinned }
        return pinned + unpinned
    }

    private fun saveClipboardEntries(context: Context, entries: List<ClipboardEntry>) {
        val arr = JSONArray()
        for (entry in entries) {
            arr.put(JSONObject().apply {
                put("text", entry.text)
                put("pinned", entry.pinned)
                put("updatedAt", if (entry.updatedAt > 0L) entry.updatedAt else System.currentTimeMillis())
            })
        }
        prefs(context).edit().putString("clipboard_entries_json", arr.toString()).apply()
    }

    fun loadClipboardEntries(context: Context, nowMs: Long = System.currentTimeMillis()): List<ClipboardEntry> {
        val p = prefs(context)
        val ttlHours = BerryEngine.normalizeClipboardTtlHours(
            p.getInt("clipboard_ttl_hours", BerryEngine.DEFAULT_CLIPBOARD_TTL_HOURS)
        )
        val jsonRaw = p.getString("clipboard_entries_json", null)
        if (!jsonRaw.isNullOrBlank()) {
            var needsSave = false
            val parsed = runCatching {
                val arr = JSONArray(jsonRaw)
                val seen = HashSet<String>()
                val out = mutableListOf<ClipboardEntry>()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val txt = obj.optString("text", "").trim()
                    if (txt.isEmpty() || !seen.add(txt)) continue
                    val rawTs = obj.optLong("updatedAt", 0L)
                    val safeTs = if (rawTs > 0L) rawTs else {
                        needsSave = true
                        nowMs
                    }
                    out.add(ClipboardEntry(text = txt, pinned = obj.optBoolean("pinned", false), updatedAt = safeTs))
                }
                sortClipboardEntries(out)
            }.getOrNull()
            if (parsed != null) {
                val pruned = BerryEngine.pruneExpiredClipboardEntries(parsed, ttlHours, nowMs)
                if (needsSave || pruned.size != parsed.size) {
                    saveClipboardEntries(context, pruned)
                }
                return pruned
            }
        }
        val legacyRaw = p.getString("clipboard_history", null) ?: return emptyList()
        val seen = HashSet<String>()
        val migrated = legacyRaw.split(SEP)
            .map { it.trim() }
            .filter { it.isNotEmpty() && seen.add(it) }
            .map { ClipboardEntry(text = it, pinned = false, updatedAt = nowMs) }
        if (migrated.isNotEmpty()) {
            saveClipboardEntries(context, migrated)
        }
        return migrated
    }

    fun pruneClipboardHistoryNow(context: Context): List<ClipboardEntry> =
        loadClipboardEntries(context, System.currentTimeMillis())

    fun loadClipboardHistory(context: Context): List<String> =
        loadClipboardEntries(context).map { it.text }

    fun pushClipboardItem(context: Context, text: String): List<ClipboardEntry> {
        val nowMs = System.currentTimeMillis()
        val clean = text.trim().take(2000)
        val cur = loadClipboardEntries(context, nowMs)
        if (clean.isEmpty()) return cur
        val filterSensitive = prefs(context).getBoolean("clipboard_filter_sensitive", true)
        if (filterSensitive && BerryEngine.detectSensitiveClipboardKind(clean) != null) {
            return cur
        }
        val existingPinned = cur.any { it.text == clean && it.pinned }
        if (existingPinned) return cur
        val pinned = cur.filter { it.pinned }
        val unpinned = cur.filter { !it.pinned && it.text != clean }
        val next = pinned + (listOf(ClipboardEntry(clean, pinned = false, updatedAt = nowMs)) + unpinned).take(15)
        saveClipboardEntries(context, next)
        return next
    }

    fun togglePinClipboardItem(context: Context, text: String): List<ClipboardEntry> {
        val nowMs = System.currentTimeMillis()
        val clean = text.trim()
        val cur = loadClipboardEntries(context, nowMs)
        if (clean.isEmpty()) return cur
        val exists = cur.any { it.text == clean }
        val updated = if (exists) {
            cur.map { if (it.text == clean) it.copy(pinned = !it.pinned, updatedAt = nowMs) else it }
        } else {
            listOf(ClipboardEntry(clean, pinned = true, updatedAt = nowMs)) + cur
        }
        val next = sortClipboardEntries(updated)
        saveClipboardEntries(context, next)
        return next
    }

    fun addPinnedClipboardTemplate(context: Context, text: String): List<ClipboardEntry> {
        val nowMs = System.currentTimeMillis()
        val clean = text.trim()
        val cur = loadClipboardEntries(context, nowMs)
        if (clean.isEmpty()) return cur
        val next = sortClipboardEntries(
            listOf(ClipboardEntry(clean, pinned = true, updatedAt = nowMs)) + cur.filter { it.text != clean }
        )
        saveClipboardEntries(context, next)
        return next
    }

    fun removeClipboardItem(context: Context, text: String): List<ClipboardEntry> {
        val cur = loadClipboardEntries(context)
        val next = cur.filter { it.text != text }
        saveClipboardEntries(context, next)
        return next
    }

    fun clearUnpinnedClipboardHistory(context: Context): List<ClipboardEntry> {
        val next = loadClipboardEntries(context).filter { it.pinned }
        saveClipboardEntries(context, next)
        return next
    }

    fun hasContactsPermission(context: Context): Boolean {
        return context.checkSelfPermission(Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun hasAudioPermission(context: Context): Boolean {
        return context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun parseContactDisplayNames(rawDisplayNames: List<String>, maxNames: Int = 400): List<String> {
        val byLower = LinkedHashMap<String, String>()
        val splitRegex = Regex("[\\\\s,.;:()\\\\[\\\\]\\"«»/\\\\\\\\|]+")
        for (raw in rawDisplayNames) {
            if (raw.isBlank()) continue
            for (part in raw.split(splitRegex)) {
                val token = part.trim { !it.isLetter() }
                if (token.length < 2 || token.length > 40) continue
                if (!token.all { it.isLetter() || it == '-' || it.code == 39 }) continue
                if (token.count { it.isLetter() } < 2) continue
                val lower = token.lowercase()
                val existing = byLower[lower]
                if (existing == null) {
                    if (byLower.size >= maxNames) return byLower.values.toList()
                    byLower[lower] = token
                } else if (existing == lower && token != lower) {
                    byLower[lower] = token
                }
            }
        }
        return byLower.values.toList()
    }

    fun loadCachedContactNames(context: Context): List<String> {
        if (!hasContactsPermission(context)) return emptyList()
        val raw = prefs(context).getString("device_contact_names", null) ?: return emptyList()
        return raw.split(SEP).filter { it.isNotBlank() }
    }

    fun loadContactsLastSyncedAt(context: Context): Long {
        return prefs(context).getLong("contacts_synced_at", 0L)
    }

    fun clearCachedContactNames(context: Context) {
        prefs(context).edit()
            .remove("device_contact_names")
            .remove("contacts_synced_at")
            .apply()
    }

    fun syncContactsFromDevice(context: Context): List<String> {
        if (!hasContactsPermission(context)) {
            clearCachedContactNames(context)
            return emptyList()
        }
        val rawNames = ArrayList<String>()
        try {
            val projection = arrayOf(ContactsContract.Contacts.DISPLAY_NAME_PRIMARY)
            val sortOrder =
                "\${ContactsContract.Contacts.STARRED} DESC, \${ContactsContract.Contacts.DISPLAY_NAME_PRIMARY} ASC"
            context.contentResolver.query(
                ContactsContract.Contacts.CONTENT_URI,
                projection,
                "\${ContactsContract.Contacts.DISPLAY_NAME_PRIMARY} IS NOT NULL",
                null,
                sortOrder
            )?.use { cursor ->
                val idx = cursor.getColumnIndex(ContactsContract.Contacts.DISPLAY_NAME_PRIMARY)
                while (idx >= 0 && cursor.moveToNext() && rawNames.size < 1200) {
                    val value = cursor.getString(idx)
                    if (!value.isNullOrBlank()) rawNames.add(value)
                }
            }
        } catch (_: SecurityException) {
            clearCachedContactNames(context)
            return emptyList()
        } catch (_: Exception) {
            return loadCachedContactNames(context)
        }
        val parsed = parseContactDisplayNames(rawNames)
        prefs(context).edit()
            .putString("device_contact_names", parsed.joinToString(SEP))
            .putLong("contacts_synced_at", System.currentTimeMillis())
            .apply()
        return parsed
    }

    fun countBackupSummary(context: Context): Triple<Int, Int, Int> {
        val words = loadLearnedWords(context).size
        val bigrams = loadLearnedBigrams(context).values.sumOf { it.size }
        val pinned = loadClipboardEntries(context).count { it.pinned }
        return Triple(words, bigrams, pinned)
    }

    fun exportBackupJson(context: Context, appVersion: String): Pair<String, String> {
        val s = loadSettings(context)
        val settingsObj = JSONObject().apply {
            put("autoCorrect", s.autoCorrect)
            put("autoCapitalize", s.autoCapitalize)
            put("doubleSpacePeriod", s.doubleSpacePeriod)
            put("emojiPrediction", s.emojiPrediction)
            put("userDictionaries", s.userDictionaries)
            put("suggestContactNames", s.suggestContactNames)
            put("xt9Enabled", s.xt9Enabled)
            put("hapticEnabled", s.hapticEnabled)
            put("hapticFeedbackEnabled", s.hapticFeedbackEnabled)
            put("hapticDurationMs", s.hapticDurationMs)
            put("soundEnabled", s.soundEnabled)
            put("soundVolume", s.soundVolume.coerceIn(1, 10))
            put("soundProfile", BerryEngine.normalizeSoundProfile(s.soundProfile))
            put("soundSpecialKeyTones", s.soundSpecialKeyTones)
            put("keyMagnification", s.keyMagnification)
            put("popupDismissDelayMs", s.popupDismissDelayMs)
            put("longPressDelayMs", s.longPressDelayMs.coerceIn(200, 700))
            put("touchCalibrationEnabled", s.touchCalibrationEnabled)
            put("touchCalibrationAuto", s.touchCalibrationAuto)
            put("touchOffsetX", BerryEngine.clampTouchOffset(s.touchOffsetX).toDouble())
            put("touchOffsetY", BerryEngine.clampTouchOffset(s.touchOffsetY).toDouble())
            put("touchCalibrationSamples", BerryEngine.clampTouchCalibrationSamples(s.touchCalibrationSamples))
            put("showQuickModesBar", s.showQuickModesBar)
            put("swipeExtensionsEnabled", s.swipeExtensionsEnabled)
            put("numberRowEnabled", s.numberRowEnabled)
            put("oneHandedMode", s.oneHandedMode)
            put("swipeSensitivity", s.swipeSensitivity)
            put("keyboardLayoutMode", s.keyboardLayoutMode)
            put("textShortcutsEnabled", s.textShortcutsEnabled)
            put("glideTypingEnabled", s.glideTypingEnabled)
            put("translatorEnabled", s.translatorEnabled)
            put("translatorAiEnabled", s.translatorAiEnabled)
            put("translatorGoogleWebEnabled", s.translatorGoogleWebEnabled)
            put("translatorMlKitEnabled", s.translatorMlKitEnabled)
            put("translatorPriority", BerryEngine.normalizeTranslatorPriority(s.translatorPriority))
            put("translatorExternalIntentEnabled", s.translatorExternalIntentEnabled)
            put("clipboardTtlHours", BerryEngine.normalizeClipboardTtlHours(s.clipboardTtlHours))
            put("clipboardFilterSensitive", s.clipboardFilterSensitive)
            put("flickChipFontSize", s.flickChipFontSize)
            put("flickChipWidthPx", s.flickChipWidthPx)
            put("flickChipHeightPx", s.flickChipHeightPx)
            put("flickChipOutlined", s.flickChipOutlined)
            put("landscapeCompactMode", s.landscapeCompactMode)
            put("splitLayoutMode", s.splitLayoutMode)
            put("splitGapPx", s.splitGapPx.coerceIn(24, 140))
            put("keyFontSizePercent", s.keyFontSizePercent.coerceIn(75, 135))
            put("keySubLabelFontPercent", s.keySubLabelFontPercent.coerceIn(70, 140))
            put("keySubLabelMode", if (s.keySubLabelMode == "primary" || s.keySubLabelMode == "digits") s.keySubLabelMode else "both")
            put("predictionMode", if (s.predictionMode == "strip") "strip" else "flick")
            put("perAppMemoryEnabled", s.perAppMemoryEnabled)
            put("keyFontBold", s.keyFontBold)
            put("customAccentHex", BerryEngine.normalizeAccentHex(s.customAccentHex) ?: "")
            put("physicalEmulation", s.physicalEmulation)
            put("keyboardHeightPercent", s.keyboardHeightPercent.coerceIn(80, 130))
            put("langSwitchMode", s.langSwitchMode.id)
            put("themeMode", s.themeMode.id)
            put("monetSeed", s.monetSeed.id)
            put("isRussian", s.isRussian)
            put("aiEnabled", s.aiEnabled)
            put("aiTone", s.aiTone)
            put("aiModel", BerryEngine.normalizeGeminiModelId(s.aiModel))
            put("aiAutoFallback", s.aiAutoFallback)
            put("voiceMode", s.voiceMode)
            put("githubRepo", s.githubRepo)
            put("autoUpdateIntervalHours", BerryEngine.normalizeAutoUpdateIntervalHours(s.autoUpdateIntervalHours))
            put("autoUpdateWifiOnly", s.autoUpdateWifiOnly)
        }
        val words = loadLearnedWords(context)
        val blocked = loadBlockedWords(context)
        val bigrams = loadLearnedBigrams(context)
        val bigramsObj = JSONObject()
        var bigramTotal = 0
        for ((prev, nextMap) in bigrams) {
            val child = JSONObject()
            for ((nw, cnt) in nextMap) {
                child.put(nw, cnt)
                bigramTotal++
            }
            bigramsObj.put(prev, child)
        }
        val dicts = loadExternalDictionaries(context)
        val dictsArr = JSONArray()
        var skippedLargeDicts = 0
        for (dict in dicts) {
            if (dict.isFileBacked || dict.words.size > MAX_BACKUP_DICT_WORDS) {
                skippedLargeDicts++
                continue
            }
            dictsArr.put(JSONObject().apply {
                put("id", dict.id)
                put("name", dict.name)
                put("lang", dict.lang)
                put("enabled", dict.enabled)
                put("sourceType", dict.sourceType)
                put("words", JSONArray(dict.words))
            })
        }
        val shortcuts = loadTextShortcuts(context)
        val shortcutsArr = JSONArray()
        for (sc in shortcuts) {
            shortcutsArr.put(JSONObject().apply {
                put("id", sc.id)
                put("trigger", sc.trigger)
                put("replacement", sc.replacement)
            })
        }
        val ruPhrases = loadQuickPhrases(context, true)
        val enPhrases = loadQuickPhrases(context, false)
        val phrasesObj = JSONObject().apply {
            put("ru", JSONArray(ruPhrases))
            put("en", JSONArray(enPhrases))
        }
        val pinned = loadClipboardEntries(context).filter { it.pinned }.map { it.text }
        val root = JSONObject().apply {
            put("format", "berrytype-backup")
            put("schemaVersion", 1)
            put("appVersion", appVersion)
            put("exportedAt", java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US).apply {
                timeZone = java.util.TimeZone.getTimeZone("UTC")
            }.format(java.util.Date()))
            put("settings", settingsObj)
            put("learnedWords", JSONArray(words))
            put("blockedWords", JSONArray(blocked))
            put("learnedBigrams", bigramsObj)
            put("externalDictionaries", dictsArr)
            put("textShortcuts", shortcutsArr)
            put("quickPhrases", phrasesObj)
            put("pinnedClipboard", JSONArray(pinned))
        }
        val skippedNote = if (skippedLargeDicts > 0) " (пропущено больших словарей: \$skippedLargeDicts)" else ""
        val summary = "Сохранено: слов \${words.size}, биграмм \$bigramTotal, словарей \${dictsArr.length()}, сокращений \${shortcuts.size}, шаблонов \${pinned.size}\$skippedNote."
        return root.toString(2) to summary
    }

    fun importBackupJson(context: Context, rawJson: String, merge: Boolean): Pair<Boolean, String> {
        if (rawJson.isBlank()) return false to "Файл резервной копии пуст."
        val root = runCatching { JSONObject(rawJson) }.getOrNull()
            ?: return false to "Некорректный JSON-файл резервной копии."
        if (root.optString("format", "") != "berrytype-backup") {
            return false to "Этот файл не является резервной копией BerryType."
        }
        val schemaVersion = root.optInt("schemaVersion", -1)
        if (schemaVersion != 1) {
            return false to "Неподдерживаемая версия схемы резервной копии (\$schemaVersion)."
        }

        // Preserve existing Gemini API key — never imported from backup files
        val curS = loadSettings(context)
        val sObj = root.optJSONObject("settings")
        val nextSettings = if (sObj != null) {
            fun optBool(k: String, def: Boolean) = if (sObj.has(k) && !sObj.isNull(k)) sObj.optBoolean(k, def) else def
            fun optIntSafe(k: String, def: Int) = if (sObj.has(k) && !sObj.isNull(k)) sObj.optInt(k, def) else def
            fun optDim(k: String, min: Int, max: Int, def: Int): Int {
                if (!sObj.has(k) || sObj.isNull(k)) return def
                val n = sObj.optInt(k, def)
                return if (n <= 0) 0 else n.coerceIn(min, max)
            }
            val seedStr = sObj.optString("monetSeed", curS.monetSeed.id)
            val themeStr = sObj.optString("themeMode", curS.themeMode.id)
            val switchStr = sObj.optString("langSwitchMode", curS.langSwitchMode.id)
            val oneHandStr = sObj.optString("oneHandedMode", curS.oneHandedMode)
            val sensStr = sObj.optString("swipeSensitivity", curS.swipeSensitivity)
            val layoutStr = sObj.optString("keyboardLayoutMode", curS.keyboardLayoutMode)
            val toneStr = sObj.optString("aiTone", curS.aiTone)
            val voiceStr = sObj.optString("voiceMode", curS.voiceMode)
            val compactStr = sObj.optString("landscapeCompactMode", curS.landscapeCompactMode)
            val splitStr = sObj.optString("splitLayoutMode", curS.splitLayoutMode)
            val subLabelStr = sObj.optString("keySubLabelMode", curS.keySubLabelMode)
            val predModeStr = sObj.optString("predictionMode", curS.predictionMode)
            val accentRaw = if (sObj.has("customAccentHex") && !sObj.isNull("customAccentHex")) {
                val raw = sObj.optString("customAccentHex", "").trim()
                if (raw.isEmpty()) "" else (BerryEngine.normalizeAccentHex(raw) ?: curS.customAccentHex)
            } else {
                curS.customAccentHex
            }
            val repoStr = sObj.optString("githubRepo", "").trim().take(120)
            curS.copy(
                monetSeed = MonetSeed.entries.find { it.id == seedStr } ?: curS.monetSeed,
                themeMode = ThemeMode.entries.find { it.id == themeStr } ?: curS.themeMode,
                physicalEmulation = optBool("physicalEmulation", curS.physicalEmulation),
                keyboardHeightPercent = optIntSafe("keyboardHeightPercent", curS.keyboardHeightPercent).coerceIn(80, 130),
                langSwitchMode = LangSwitchMode.entries.find { it.id == switchStr } ?: curS.langSwitchMode,
                isRussian = optBool("isRussian", curS.isRussian),
                autoCorrect = optBool("autoCorrect", curS.autoCorrect),
                autoCapitalize = optBool("autoCapitalize", curS.autoCapitalize),
                doubleSpacePeriod = optBool("doubleSpacePeriod", curS.doubleSpacePeriod),
                emojiPrediction = optBool("emojiPrediction", curS.emojiPrediction),
                userDictionaries = optBool("userDictionaries", curS.userDictionaries),
                suggestContactNames = optBool("suggestContactNames", curS.suggestContactNames),
                hapticEnabled = optBool("hapticEnabled", curS.hapticEnabled),
                hapticFeedbackEnabled = optBool("hapticFeedbackEnabled", curS.hapticFeedbackEnabled),
                hapticDurationMs = optIntSafe("hapticDurationMs", curS.hapticDurationMs).coerceIn(0, 150),
                soundEnabled = optBool("soundEnabled", curS.soundEnabled),
                soundVolume = optIntSafe("soundVolume", curS.soundVolume).coerceIn(1, 10),
                soundProfile = if (sObj.has("soundProfile") && !sObj.isNull("soundProfile")) BerryEngine.normalizeSoundProfile(sObj.optString("soundProfile", curS.soundProfile)) else curS.soundProfile,
                soundSpecialKeyTones = optBool("soundSpecialKeyTones", curS.soundSpecialKeyTones),
                keyMagnification = optBool("keyMagnification", curS.keyMagnification),
                popupDismissDelayMs = optIntSafe("popupDismissDelayMs", curS.popupDismissDelayMs).coerceIn(0, 500),
                longPressDelayMs = optIntSafe("longPressDelayMs", curS.longPressDelayMs).coerceIn(200, 700),
                touchCalibrationEnabled = optBool("touchCalibrationEnabled", curS.touchCalibrationEnabled),
                touchCalibrationAuto = optBool("touchCalibrationAuto", curS.touchCalibrationAuto),
                touchOffsetX = if (sObj.has("touchOffsetX") && !sObj.isNull("touchOffsetX")) BerryEngine.clampTouchOffset(sObj.optDouble("touchOffsetX", curS.touchOffsetX.toDouble()).toFloat()) else curS.touchOffsetX,
                touchOffsetY = if (sObj.has("touchOffsetY") && !sObj.isNull("touchOffsetY")) BerryEngine.clampTouchOffset(sObj.optDouble("touchOffsetY", curS.touchOffsetY.toDouble()).toFloat()) else curS.touchOffsetY,
                touchCalibrationSamples = if (sObj.has("touchCalibrationSamples") && !sObj.isNull("touchCalibrationSamples")) BerryEngine.clampTouchCalibrationSamples(optIntSafe("touchCalibrationSamples", curS.touchCalibrationSamples)) else curS.touchCalibrationSamples,
                showQuickModesBar = optBool("showQuickModesBar", curS.showQuickModesBar),
                swipeExtensionsEnabled = optBool("swipeExtensionsEnabled", curS.swipeExtensionsEnabled),
                numberRowEnabled = optBool("numberRowEnabled", curS.numberRowEnabled),
                oneHandedMode = if (oneHandStr == "left" || oneHandStr == "right" || oneHandStr == "off") oneHandStr else curS.oneHandedMode,
                swipeSensitivity = if (sensStr == "low" || sensStr == "medium" || sensStr == "high") sensStr else curS.swipeSensitivity,
                keyboardLayoutMode = if (layoutStr == "t9" || layoutStr == "qwerty") layoutStr else curS.keyboardLayoutMode,
                githubRepo = if (repoStr.isNotBlank()) repoStr else curS.githubRepo,
                autoUpdateIntervalHours = if (sObj.has("autoUpdateIntervalHours") && !sObj.isNull("autoUpdateIntervalHours")) BerryEngine.normalizeAutoUpdateIntervalHours(optIntSafe("autoUpdateIntervalHours", curS.autoUpdateIntervalHours)) else curS.autoUpdateIntervalHours,
                autoUpdateWifiOnly = optBool("autoUpdateWifiOnly", curS.autoUpdateWifiOnly),
                aiEnabled = optBool("aiEnabled", curS.aiEnabled),
                aiTone = if (toneStr == "casual" || toneStr == "work" || toneStr == "concise") toneStr else curS.aiTone,
                aiModel = if (sObj.has("aiModel") && !sObj.isNull("aiModel")) BerryEngine.normalizeGeminiModelId(sObj.optString("aiModel", curS.aiModel)) else curS.aiModel,
                aiAutoFallback = optBool("aiAutoFallback", curS.aiAutoFallback),
                voiceMode = if (voiceStr == "smart" || voiceStr == "gemini_audio") voiceStr else curS.voiceMode,
                xt9Enabled = optBool("xt9Enabled", curS.xt9Enabled),
                textShortcutsEnabled = optBool("textShortcutsEnabled", curS.textShortcutsEnabled),
                glideTypingEnabled = optBool("glideTypingEnabled", curS.glideTypingEnabled),
                translatorEnabled = optBool("translatorEnabled", curS.translatorEnabled),
                translatorAiEnabled = optBool("translatorAiEnabled", curS.translatorAiEnabled),
                translatorGoogleWebEnabled = optBool("translatorGoogleWebEnabled", curS.translatorGoogleWebEnabled),
                translatorMlKitEnabled = optBool("translatorMlKitEnabled", curS.translatorMlKitEnabled),
                translatorPriority = if (sObj.has("translatorPriority") && !sObj.isNull("translatorPriority")) BerryEngine.normalizeTranslatorPriority(sObj.optString("translatorPriority", curS.translatorPriority)) else curS.translatorPriority,
                translatorExternalIntentEnabled = optBool("translatorExternalIntentEnabled", curS.translatorExternalIntentEnabled),
                clipboardTtlHours = if (sObj.has("clipboardTtlHours") && !sObj.isNull("clipboardTtlHours")) BerryEngine.normalizeClipboardTtlHours(sObj.optInt("clipboardTtlHours", curS.clipboardTtlHours)) else curS.clipboardTtlHours,
                clipboardFilterSensitive = optBool("clipboardFilterSensitive", curS.clipboardFilterSensitive),
                flickChipFontSize = optDim("flickChipFontSize", 10, 26, curS.flickChipFontSize),
                flickChipWidthPx = optDim("flickChipWidthPx", 36, 180, curS.flickChipWidthPx),
                flickChipHeightPx = optDim("flickChipHeightPx", 16, 48, curS.flickChipHeightPx),
                flickChipOutlined = optBool("flickChipOutlined", curS.flickChipOutlined),
                landscapeCompactMode = if (compactStr == "auto" || compactStr == "on" || compactStr == "off") compactStr else curS.landscapeCompactMode,
                splitLayoutMode = if (splitStr == "off" || splitStr == "auto" || splitStr == "on") splitStr else curS.splitLayoutMode,
                splitGapPx = optIntSafe("splitGapPx", curS.splitGapPx).coerceIn(24, 140),
                keyFontSizePercent = optIntSafe("keyFontSizePercent", curS.keyFontSizePercent).coerceIn(75, 135),
                keySubLabelFontPercent = optIntSafe("keySubLabelFontPercent", curS.keySubLabelFontPercent).coerceIn(70, 140),
                keySubLabelMode = if (subLabelStr == "both" || subLabelStr == "primary" || subLabelStr == "digits") subLabelStr else curS.keySubLabelMode,
                predictionMode = if (predModeStr == "flick" || predModeStr == "strip") predModeStr else curS.predictionMode,
                perAppMemoryEnabled = optBool("perAppMemoryEnabled", curS.perAppMemoryEnabled),
                keyFontBold = optBool("keyFontBold", curS.keyFontBold),
                customAccentHex = accentRaw
            )
        } else curS

        // Parse learned words
        val incomingWords = mutableListOf<String>()
        val wArr = root.optJSONArray("learnedWords")
        if (wArr != null) {
            val seen = HashSet<String>()
            for (i in 0 until wArr.length()) {
                val w = wArr.optString(i, "").trim().lowercase()
                if (w.length in 2..64 && !w.contains(' ') && seen.add(w)) {
                    incomingWords.add(w)
                    if (incomingWords.size >= 500) break
                }
            }
        }
        val finalWords = if (merge) {
            val seen = LinkedHashSet<String>()
            for (w in incomingWords) seen.add(w)
            for (w in loadLearnedWords(context)) seen.add(w.lowercase())
            seen.take(500)
        } else incomingWords

        // Parse blocked words
        val incomingBlocked = mutableListOf<String>()
        val bwArr = root.optJSONArray("blockedWords")
        if (bwArr != null) {
            val seen = HashSet<String>()
            for (i in 0 until bwArr.length()) {
                val w = bwArr.optString(i, "").trim().lowercase()
                if (w.length in 1..64 && seen.add(w)) {
                    incomingBlocked.add(w)
                    if (incomingBlocked.size >= 300) break
                }
            }
        }
        val finalBlocked = if (merge) {
            val seen = LinkedHashSet<String>()
            for (w in incomingBlocked) seen.add(w)
            for (w in loadBlockedWords(context)) seen.add(w.lowercase())
            seen.take(300)
        } else incomingBlocked

        // Parse learned bigrams
        val incomingBigrams = LinkedHashMap<String, MutableMap<String, Int>>()
        val bObj = root.optJSONObject("learnedBigrams")
        if (bObj != null) {
            val keys = bObj.keys()
            while (keys.hasNext() && incomingBigrams.size < 200) {
                val prev = keys.next().trim().lowercase()
                if (prev.length < 2 || prev.contains(' ')) continue
                val child = bObj.optJSONObject(prev) ?: continue
                val pairs = mutableListOf<Pair<String, Int>>()
                val cKeys = child.keys()
                while (cKeys.hasNext()) {
                    val nw = cKeys.next().trim().lowercase()
                    val cnt = child.optInt(nw, 0).coerceAtMost(9999)
                    if (nw.length >= 2 && !nw.contains(' ') && cnt > 0) {
                        pairs.add(nw to cnt)
                    }
                }
                if (pairs.isNotEmpty()) {
                    val top = pairs.sortedByDescending { it.second }.take(12)
                    val bucket = LinkedHashMap<String, Int>()
                    for ((nw, cnt) in top) bucket[nw] = cnt
                    incomingBigrams[prev] = bucket
                }
            }
        }
        val finalBigrams = LinkedHashMap<String, Map<String, Int>>()
        if (merge) {
            val existing = loadLearnedBigrams(context)
            val allKeys = LinkedHashSet<String>().apply {
                addAll(existing.keys)
                addAll(incomingBigrams.keys)
            }
            for (prev in allKeys) {
                if (finalBigrams.size >= 200) break
                val merged = LinkedHashMap<String, Int>()
                existing[prev]?.let { merged.putAll(it) }
                incomingBigrams[prev]?.forEach { (nw, cnt) ->
                    merged[nw] = maxOf(merged[nw] ?: 0, cnt)
                }
                val top = merged.entries.sortedByDescending { it.value }.take(12)
                if (top.isNotEmpty()) {
                    val map = LinkedHashMap<String, Int>()
                    for (e in top) map[e.key] = e.value
                    finalBigrams[prev] = map
                }
            }
        } else {
            finalBigrams.putAll(incomingBigrams)
        }
        val bigramJson = JSONObject()
        var bigramTotal = 0
        for ((prev, nextMap) in finalBigrams) {
            val child = JSONObject()
            for ((nw, cnt) in nextMap) {
                child.put(nw, cnt)
                bigramTotal++
            }
            bigramJson.put(prev, child)
        }

        // Parse external dictionaries
        val incomingDicts = mutableListOf<ExternalDictionary>()
        val dArr = root.optJSONArray("externalDictionaries")
        if (dArr != null) {
            val seenIds = HashSet<String>()
            for (i in 0 until dArr.length()) {
                if (incomingDicts.size >= 20) break
                val obj = dArr.optJSONObject(i) ?: continue
                val name = obj.optString("name", "").trim().take(80)
                if (name.isEmpty()) continue
                val rawId = obj.optString("id", "").trim()
                val id = if (rawId.isNotEmpty() && !seenIds.contains(rawId)) rawId else "ext-backup-\${i + 1}"
                if (!seenIds.add(id)) continue
                val langRaw = obj.optString("lang", "all")
                val lang = if (langRaw == "ru" || langRaw == "en" || langRaw == "all") langRaw else "all"
                val srcRaw = obj.optString("sourceType", "custom")
                val src = if (srcRaw == "file" || srcRaw == "url" || srcRaw == "custom" || srcRaw == "pack") srcRaw else "custom"
                val dwArr = obj.optJSONArray("words") ?: continue
                val dwList = mutableListOf<String>()
                val wSeen = HashSet<String>()
                for (j in 0 until dwArr.length()) {
                    val w = dwArr.optString(j, "").trim().lowercase()
                    if (w.length in 2..64 && !w.contains(' ') && wSeen.add(w)) {
                        dwList.add(w)
                        if (dwList.size >= MAX_BACKUP_DICT_WORDS) break
                    }
                }
                if (dwList.isEmpty()) continue
                incomingDicts.add(
                    ExternalDictionary(
                        id = id,
                        name = name,
                        lang = lang,
                        enabled = obj.optBoolean("enabled", true),
                        words = dwList,
                        sourceType = src
                    )
                )
            }
        }
        val finalDicts = if (merge) {
            val byId = LinkedHashMap<String, ExternalDictionary>()
            for (d in loadExternalDictionaries(context)) byId[d.id] = d
            for (d in incomingDicts) {
                val matchByName = byId.values.firstOrNull { it.name.equals(d.name, ignoreCase = true) }
                if (byId.containsKey(d.id)) {
                    byId[d.id] = d
                } else if (matchByName != null) {
                    byId[matchByName.id] = d.copy(id = matchByName.id)
                } else {
                    byId[d.id] = d
                }
            }
            byId.values.take(20)
        } else incomingDicts

        // Parse text shortcuts
        val incomingShortcuts = mutableListOf<TextShortcut>()
        val scArr = root.optJSONArray("textShortcuts")
        if (scArr != null) {
            val seenTr = HashSet<String>()
            for (i in 0 until scArr.length()) {
                val obj = scArr.optJSONObject(i) ?: continue
                val trigger = normalizeShortcutTrigger(obj.optString("trigger", ""))
                val replacement = obj.optString("replacement", "").trim().take(500)
                if (trigger.isEmpty() || replacement.isEmpty() || !seenTr.add(trigger)) continue
                val id = obj.optString("id", "").trim().ifBlank { "sc-\$trigger" }
                incomingShortcuts.add(TextShortcut(id = id, trigger = trigger, replacement = replacement))
                if (incomingShortcuts.size >= 200) break
            }
        }
        val finalShortcuts = if (merge) {
            val byTr = LinkedHashMap<String, TextShortcut>()
            for (sc in loadTextShortcuts(context)) byTr[sc.trigger.lowercase()] = sc
            for (sc in incomingShortcuts) byTr[sc.trigger.lowercase()] = sc
            byTr.values.take(200)
        } else incomingShortcuts

        // Parse quick phrases
        val qObj = root.optJSONObject("quickPhrases")
        fun parsePhrases(key: String): List<String> {
            val arr = qObj?.optJSONArray(key) ?: return emptyList()
            val out = mutableListOf<String>()
            val seen = HashSet<String>()
            for (i in 0 until arr.length()) {
                val p = arr.optString(i, "").trim().take(500)
                if (p.isNotEmpty() && seen.add(p)) {
                    out.add(p)
                    if (out.size >= 50) break
                }
            }
            return out
        }
        val inRu = parsePhrases("ru")
        val inEn = parsePhrases("en")
        val finalRu = if (merge) {
            val seen = LinkedHashSet<String>()
            seen.addAll(loadQuickPhrases(context, true))
            seen.addAll(inRu)
            seen.take(50)
        } else if (inRu.isNotEmpty()) inRu else loadQuickPhrases(context, true)
        val finalEn = if (merge) {
            val seen = LinkedHashSet<String>()
            seen.addAll(loadQuickPhrases(context, false))
            seen.addAll(inEn)
            seen.take(50)
        } else if (inEn.isNotEmpty()) inEn else loadQuickPhrases(context, false)

        // Parse pinned clipboard templates (preserve unpinned local clipboard entries)
        val incomingPinned = mutableListOf<String>()
        val pinArr = root.optJSONArray("pinnedClipboard")
        if (pinArr != null) {
            val seen = HashSet<String>()
            for (i in 0 until pinArr.length()) {
                val txt = pinArr.optString(i, "").trim().take(2000)
                if (txt.isNotEmpty() && seen.add(txt)) {
                    incomingPinned.add(txt)
                    if (incomingPinned.size >= 100) break
                }
            }
        }
        val curClip = loadClipboardEntries(context)
        val unpinnedLocal = curClip.filter { !it.pinned }
        val finalPinned = if (merge) {
            val seen = LinkedHashSet<String>()
            for (e in curClip) if (e.pinned) seen.add(e.text.trim())
            for (t in incomingPinned) seen.add(t)
            seen.take(100)
        } else incomingPinned
        val pinnedSet = finalPinned.toHashSet()
        val finalClip = finalPinned.map { ClipboardEntry(it, pinned = true) } +
            unpinnedLocal.filter { !pinnedSet.contains(it.text) }

        // Save everything cleanly
        saveSettings(context, nextSettings)
        saveExternalDictionaries(context, finalDicts)
        saveTextShortcuts(context, finalShortcuts)
        saveQuickPhrases(context, true, finalRu)
        saveQuickPhrases(context, false, finalEn)
        saveClipboardEntries(context, finalClip)
        prefs(context).edit()
            .putString("learned_words", finalWords.joinToString(SEP))
            .putString("blocked_words", finalBlocked.joinToString(SEP))
            .putString("learned_bigrams_json", bigramJson.toString())
            .apply()

        val modeLabel = if (merge) "объединение" else "замена"
        return true to "Импорт (\$modeLabel): слов \${finalWords.size}, биграмм \$bigramTotal, словарей \${finalDicts.size}, сокращений \${finalShortcuts.size}, шаблонов \${finalPinned.size}."
    }

    fun previewBackupDiff(context: Context, rawJson: String, merge: Boolean): Pair<BackupDiffPreview?, String?> {
        if (rawJson.isBlank()) return null to "Файл резервной копии пуст."
        val root = runCatching { JSONObject(rawJson) }.getOrNull()
            ?: return null to "Некорректный JSON-файл резервной копии."
        if (root.optString("format", "") != "berrytype-backup") {
            return null to "Этот файл не является резервной копией BerryType."
        }
        val schemaVersion = root.optInt("schemaVersion", -1)
        if (schemaVersion != 1) {
            return null to "Неподдерживаемая версия схемы резервной копии (\$schemaVersion)."
        }

        val curS = loadSettings(context)
        val sObj = root.optJSONObject("settings")
        val nextSettings = if (sObj != null) {
            fun optBool(k: String, def: Boolean) = if (sObj.has(k) && !sObj.isNull(k)) sObj.optBoolean(k, def) else def
            fun optIntSafe(k: String, def: Int) = if (sObj.has(k) && !sObj.isNull(k)) sObj.optInt(k, def) else def
            fun optDim(k: String, min: Int, max: Int, def: Int): Int {
                if (!sObj.has(k) || sObj.isNull(k)) return def
                val n = sObj.optInt(k, def)
                return if (n <= 0) 0 else n.coerceIn(min, max)
            }
            val seedStr = sObj.optString("monetSeed", curS.monetSeed.id)
            val themeStr = sObj.optString("themeMode", curS.themeMode.id)
            val switchStr = sObj.optString("langSwitchMode", curS.langSwitchMode.id)
            val oneHandStr = sObj.optString("oneHandedMode", curS.oneHandedMode)
            val sensStr = sObj.optString("swipeSensitivity", curS.swipeSensitivity)
            val layoutStr = sObj.optString("keyboardLayoutMode", curS.keyboardLayoutMode)
            val toneStr = sObj.optString("aiTone", curS.aiTone)
            val voiceStr = sObj.optString("voiceMode", curS.voiceMode)
            val compactStr = sObj.optString("landscapeCompactMode", curS.landscapeCompactMode)
            val splitStr = sObj.optString("splitLayoutMode", curS.splitLayoutMode)
            val subLabelStr = sObj.optString("keySubLabelMode", curS.keySubLabelMode)
            val predModeStr = sObj.optString("predictionMode", curS.predictionMode)
            val accentRaw = if (sObj.has("customAccentHex") && !sObj.isNull("customAccentHex")) {
                val raw = sObj.optString("customAccentHex", "").trim()
                if (raw.isEmpty()) "" else (BerryEngine.normalizeAccentHex(raw) ?: curS.customAccentHex)
            } else {
                curS.customAccentHex
            }
            val repoStr = sObj.optString("githubRepo", "").trim().take(120)
            curS.copy(
                monetSeed = MonetSeed.entries.find { it.id == seedStr } ?: curS.monetSeed,
                themeMode = ThemeMode.entries.find { it.id == themeStr } ?: curS.themeMode,
                physicalEmulation = optBool("physicalEmulation", curS.physicalEmulation),
                keyboardHeightPercent = optIntSafe("keyboardHeightPercent", curS.keyboardHeightPercent).coerceIn(80, 130),
                langSwitchMode = LangSwitchMode.entries.find { it.id == switchStr } ?: curS.langSwitchMode,
                isRussian = optBool("isRussian", curS.isRussian),
                autoCorrect = optBool("autoCorrect", curS.autoCorrect),
                autoCapitalize = optBool("autoCapitalize", curS.autoCapitalize),
                doubleSpacePeriod = optBool("doubleSpacePeriod", curS.doubleSpacePeriod),
                emojiPrediction = optBool("emojiPrediction", curS.emojiPrediction),
                userDictionaries = optBool("userDictionaries", curS.userDictionaries),
                suggestContactNames = optBool("suggestContactNames", curS.suggestContactNames),
                hapticEnabled = optBool("hapticEnabled", curS.hapticEnabled),
                hapticFeedbackEnabled = optBool("hapticFeedbackEnabled", curS.hapticFeedbackEnabled),
                hapticDurationMs = optIntSafe("hapticDurationMs", curS.hapticDurationMs).coerceIn(0, 150),
                soundEnabled = optBool("soundEnabled", curS.soundEnabled),
                soundVolume = optIntSafe("soundVolume", curS.soundVolume).coerceIn(1, 10),
                soundProfile = if (sObj.has("soundProfile") && !sObj.isNull("soundProfile")) BerryEngine.normalizeSoundProfile(sObj.optString("soundProfile", curS.soundProfile)) else curS.soundProfile,
                soundSpecialKeyTones = optBool("soundSpecialKeyTones", curS.soundSpecialKeyTones),
                keyMagnification = optBool("keyMagnification", curS.keyMagnification),
                popupDismissDelayMs = optIntSafe("popupDismissDelayMs", curS.popupDismissDelayMs).coerceIn(0, 500),
                longPressDelayMs = optIntSafe("longPressDelayMs", curS.longPressDelayMs).coerceIn(200, 700),
                touchCalibrationEnabled = optBool("touchCalibrationEnabled", curS.touchCalibrationEnabled),
                touchCalibrationAuto = optBool("touchCalibrationAuto", curS.touchCalibrationAuto),
                touchOffsetX = if (sObj.has("touchOffsetX") && !sObj.isNull("touchOffsetX")) BerryEngine.clampTouchOffset(sObj.optDouble("touchOffsetX", curS.touchOffsetX.toDouble()).toFloat()) else curS.touchOffsetX,
                touchOffsetY = if (sObj.has("touchOffsetY") && !sObj.isNull("touchOffsetY")) BerryEngine.clampTouchOffset(sObj.optDouble("touchOffsetY", curS.touchOffsetY.toDouble()).toFloat()) else curS.touchOffsetY,
                touchCalibrationSamples = if (sObj.has("touchCalibrationSamples") && !sObj.isNull("touchCalibrationSamples")) BerryEngine.clampTouchCalibrationSamples(optIntSafe("touchCalibrationSamples", curS.touchCalibrationSamples)) else curS.touchCalibrationSamples,
                showQuickModesBar = optBool("showQuickModesBar", curS.showQuickModesBar),
                swipeExtensionsEnabled = optBool("swipeExtensionsEnabled", curS.swipeExtensionsEnabled),
                numberRowEnabled = optBool("numberRowEnabled", curS.numberRowEnabled),
                oneHandedMode = if (oneHandStr == "left" || oneHandStr == "right" || oneHandStr == "off") oneHandStr else curS.oneHandedMode,
                swipeSensitivity = if (sensStr == "low" || sensStr == "medium" || sensStr == "high") sensStr else curS.swipeSensitivity,
                keyboardLayoutMode = if (layoutStr == "t9" || layoutStr == "qwerty") layoutStr else curS.keyboardLayoutMode,
                githubRepo = if (repoStr.isNotBlank()) repoStr else curS.githubRepo,
                autoUpdateIntervalHours = if (sObj.has("autoUpdateIntervalHours") && !sObj.isNull("autoUpdateIntervalHours")) BerryEngine.normalizeAutoUpdateIntervalHours(optIntSafe("autoUpdateIntervalHours", curS.autoUpdateIntervalHours)) else curS.autoUpdateIntervalHours,
                autoUpdateWifiOnly = optBool("autoUpdateWifiOnly", curS.autoUpdateWifiOnly),
                aiEnabled = optBool("aiEnabled", curS.aiEnabled),
                aiTone = if (toneStr == "casual" || toneStr == "work" || toneStr == "concise") toneStr else curS.aiTone,
                aiModel = if (sObj.has("aiModel") && !sObj.isNull("aiModel")) BerryEngine.normalizeGeminiModelId(sObj.optString("aiModel", curS.aiModel)) else curS.aiModel,
                aiAutoFallback = optBool("aiAutoFallback", curS.aiAutoFallback),
                voiceMode = if (voiceStr == "smart" || voiceStr == "gemini_audio") voiceStr else curS.voiceMode,
                xt9Enabled = optBool("xt9Enabled", curS.xt9Enabled),
                textShortcutsEnabled = optBool("textShortcutsEnabled", curS.textShortcutsEnabled),
                glideTypingEnabled = optBool("glideTypingEnabled", curS.glideTypingEnabled),
                translatorEnabled = optBool("translatorEnabled", curS.translatorEnabled),
                translatorAiEnabled = optBool("translatorAiEnabled", curS.translatorAiEnabled),
                translatorGoogleWebEnabled = optBool("translatorGoogleWebEnabled", curS.translatorGoogleWebEnabled),
                translatorMlKitEnabled = optBool("translatorMlKitEnabled", curS.translatorMlKitEnabled),
                translatorPriority = if (sObj.has("translatorPriority") && !sObj.isNull("translatorPriority")) BerryEngine.normalizeTranslatorPriority(sObj.optString("translatorPriority", curS.translatorPriority)) else curS.translatorPriority,
                translatorExternalIntentEnabled = optBool("translatorExternalIntentEnabled", curS.translatorExternalIntentEnabled),
                clipboardTtlHours = if (sObj.has("clipboardTtlHours") && !sObj.isNull("clipboardTtlHours")) BerryEngine.normalizeClipboardTtlHours(sObj.optInt("clipboardTtlHours", curS.clipboardTtlHours)) else curS.clipboardTtlHours,
                clipboardFilterSensitive = optBool("clipboardFilterSensitive", curS.clipboardFilterSensitive),
                flickChipFontSize = optDim("flickChipFontSize", 10, 26, curS.flickChipFontSize),
                flickChipWidthPx = optDim("flickChipWidthPx", 36, 180, curS.flickChipWidthPx),
                flickChipHeightPx = optDim("flickChipHeightPx", 16, 48, curS.flickChipHeightPx),
                flickChipOutlined = optBool("flickChipOutlined", curS.flickChipOutlined),
                landscapeCompactMode = if (compactStr == "auto" || compactStr == "on" || compactStr == "off") compactStr else curS.landscapeCompactMode,
                splitLayoutMode = if (splitStr == "off" || splitStr == "auto" || splitStr == "on") splitStr else curS.splitLayoutMode,
                splitGapPx = optIntSafe("splitGapPx", curS.splitGapPx).coerceIn(24, 140),
                keyFontSizePercent = optIntSafe("keyFontSizePercent", curS.keyFontSizePercent).coerceIn(75, 135),
                keySubLabelFontPercent = optIntSafe("keySubLabelFontPercent", curS.keySubLabelFontPercent).coerceIn(70, 140),
                keySubLabelMode = if (subLabelStr == "both" || subLabelStr == "primary" || subLabelStr == "digits") subLabelStr else curS.keySubLabelMode,
                predictionMode = if (predModeStr == "flick" || predModeStr == "strip") predModeStr else curS.predictionMode,
                perAppMemoryEnabled = optBool("perAppMemoryEnabled", curS.perAppMemoryEnabled),
                keyFontBold = optBool("keyFontBold", curS.keyFontBold),
                customAccentHex = accentRaw
            )
        } else curS

        var changedSettings = 0
        if (curS.monetSeed != nextSettings.monetSeed) changedSettings++
        if (curS.themeMode != nextSettings.themeMode) changedSettings++
        if (curS.physicalEmulation != nextSettings.physicalEmulation) changedSettings++
        if (curS.keyboardHeightPercent != nextSettings.keyboardHeightPercent) changedSettings++
        if (curS.langSwitchMode != nextSettings.langSwitchMode) changedSettings++
        if (curS.isRussian != nextSettings.isRussian) changedSettings++
        if (curS.autoCorrect != nextSettings.autoCorrect) changedSettings++
        if (curS.autoCapitalize != nextSettings.autoCapitalize) changedSettings++
        if (curS.doubleSpacePeriod != nextSettings.doubleSpacePeriod) changedSettings++
        if (curS.emojiPrediction != nextSettings.emojiPrediction) changedSettings++
        if (curS.userDictionaries != nextSettings.userDictionaries) changedSettings++
        if (curS.suggestContactNames != nextSettings.suggestContactNames) changedSettings++
        if (curS.hapticEnabled != nextSettings.hapticEnabled) changedSettings++
        if (curS.hapticFeedbackEnabled != nextSettings.hapticFeedbackEnabled) changedSettings++
        if (curS.hapticDurationMs != nextSettings.hapticDurationMs) changedSettings++
        if (curS.soundEnabled != nextSettings.soundEnabled) changedSettings++
        if (curS.soundVolume != nextSettings.soundVolume) changedSettings++
        if (curS.soundProfile != nextSettings.soundProfile) changedSettings++
        if (curS.soundSpecialKeyTones != nextSettings.soundSpecialKeyTones) changedSettings++
        if (curS.keyMagnification != nextSettings.keyMagnification) changedSettings++
        if (curS.popupDismissDelayMs != nextSettings.popupDismissDelayMs) changedSettings++
        if (curS.longPressDelayMs != nextSettings.longPressDelayMs) changedSettings++
        if (curS.touchCalibrationEnabled != nextSettings.touchCalibrationEnabled) changedSettings++
        if (curS.touchCalibrationAuto != nextSettings.touchCalibrationAuto) changedSettings++
        if (curS.touchOffsetX != nextSettings.touchOffsetX) changedSettings++
        if (curS.touchOffsetY != nextSettings.touchOffsetY) changedSettings++
        if (curS.touchCalibrationSamples != nextSettings.touchCalibrationSamples) changedSettings++
        if (curS.showQuickModesBar != nextSettings.showQuickModesBar) changedSettings++
        if (curS.swipeExtensionsEnabled != nextSettings.swipeExtensionsEnabled) changedSettings++
        if (curS.numberRowEnabled != nextSettings.numberRowEnabled) changedSettings++
        if (curS.oneHandedMode != nextSettings.oneHandedMode) changedSettings++
        if (curS.swipeSensitivity != nextSettings.swipeSensitivity) changedSettings++
        if (curS.keyboardLayoutMode != nextSettings.keyboardLayoutMode) changedSettings++
        if (curS.githubRepo != nextSettings.githubRepo) changedSettings++
        if (curS.autoUpdateIntervalHours != nextSettings.autoUpdateIntervalHours) changedSettings++
        if (curS.autoUpdateWifiOnly != nextSettings.autoUpdateWifiOnly) changedSettings++
        if (curS.aiEnabled != nextSettings.aiEnabled) changedSettings++
        if (curS.aiTone != nextSettings.aiTone) changedSettings++
        if (curS.aiModel != nextSettings.aiModel) changedSettings++
        if (curS.aiAutoFallback != nextSettings.aiAutoFallback) changedSettings++
        if (curS.voiceMode != nextSettings.voiceMode) changedSettings++
        if (curS.xt9Enabled != nextSettings.xt9Enabled) changedSettings++
        if (curS.textShortcutsEnabled != nextSettings.textShortcutsEnabled) changedSettings++
        if (curS.glideTypingEnabled != nextSettings.glideTypingEnabled) changedSettings++
        if (curS.translatorEnabled != nextSettings.translatorEnabled) changedSettings++
        if (curS.translatorAiEnabled != nextSettings.translatorAiEnabled) changedSettings++
        if (curS.translatorGoogleWebEnabled != nextSettings.translatorGoogleWebEnabled) changedSettings++
        if (curS.translatorMlKitEnabled != nextSettings.translatorMlKitEnabled) changedSettings++
        if (curS.translatorPriority != nextSettings.translatorPriority) changedSettings++
        if (curS.translatorExternalIntentEnabled != nextSettings.translatorExternalIntentEnabled) changedSettings++
        if (curS.clipboardTtlHours != nextSettings.clipboardTtlHours) changedSettings++
        if (curS.clipboardFilterSensitive != nextSettings.clipboardFilterSensitive) changedSettings++
        if (curS.flickChipFontSize != nextSettings.flickChipFontSize) changedSettings++
        if (curS.flickChipWidthPx != nextSettings.flickChipWidthPx) changedSettings++
        if (curS.flickChipHeightPx != nextSettings.flickChipHeightPx) changedSettings++
        if (curS.flickChipOutlined != nextSettings.flickChipOutlined) changedSettings++
        if (curS.landscapeCompactMode != nextSettings.landscapeCompactMode) changedSettings++
        if (curS.splitLayoutMode != nextSettings.splitLayoutMode) changedSettings++
        if (curS.splitGapPx != nextSettings.splitGapPx) changedSettings++
        if (curS.keyFontSizePercent != nextSettings.keyFontSizePercent) changedSettings++
        if (curS.keySubLabelFontPercent != nextSettings.keySubLabelFontPercent) changedSettings++
        if (curS.keySubLabelMode != nextSettings.keySubLabelMode) changedSettings++
        if (curS.predictionMode != nextSettings.predictionMode) changedSettings++
        if (curS.perAppMemoryEnabled != nextSettings.perAppMemoryEnabled) changedSettings++
        if (curS.keyFontBold != nextSettings.keyFontBold) changedSettings++
        if (curS.customAccentHex != nextSettings.customAccentHex) changedSettings++

        // Learned words
        val curWords = loadLearnedWords(context).map { it.lowercase() }.toSet()
        val inWords = mutableListOf<String>()
        val wArr = root.optJSONArray("learnedWords")
        if (wArr != null) {
            val seen = HashSet<String>()
            for (i in 0 until wArr.length()) {
                val w = wArr.optString(i, "").trim().lowercase()
                if (w.length in 2..64 && !w.contains(' ') && seen.add(w)) {
                    inWords.add(w)
                    if (inWords.size >= 500) break
                }
            }
        }
        val finalWords = if (merge) {
            val s = LinkedHashSet<String>()
            s.addAll(inWords)
            s.addAll(curWords)
            s.take(500).toSet()
        } else inWords.toSet()
        val wordsMetric = BackupDiffMetric(
            key = "learnedWords",
            label = "Личные слова",
            current = curWords.size,
            added = finalWords.count { it !in curWords },
            removed = curWords.count { it !in finalWords },
            updated = 0,
            result = finalWords.size
        )

        // Blocked words
        val curBlocked = loadBlockedWords(context).map { it.lowercase() }.toSet()
        val inBlocked = mutableListOf<String>()
        val bwArr = root.optJSONArray("blockedWords")
        if (bwArr != null) {
            val seen = HashSet<String>()
            for (i in 0 until bwArr.length()) {
                val w = bwArr.optString(i, "").trim().lowercase()
                if (w.length in 1..64 && seen.add(w)) {
                    inBlocked.add(w)
                    if (inBlocked.size >= 300) break
                }
            }
        }
        val finalBlocked = if (merge) {
            val s = LinkedHashSet<String>()
            s.addAll(inBlocked)
            s.addAll(curBlocked)
            s.take(300).toSet()
        } else inBlocked.toSet()
        val blockedMetric = BackupDiffMetric(
            key = "blockedWords",
            label = "Скрытые слова",
            current = curBlocked.size,
            added = finalBlocked.count { it !in curBlocked },
            removed = curBlocked.count { it !in finalBlocked },
            updated = 0,
            result = finalBlocked.size
        )

        // Bigrams
        val curBigramsMap = loadLearnedBigrams(context)
        val curBigrams = HashSet<String>()
        for ((p, m) in curBigramsMap) {
            for (nw in m.keys) curBigrams.add("\$p\t\$nw")
        }
        val inBigramsMap = LinkedHashMap<String, MutableMap<String, Int>>()
        val bObj = root.optJSONObject("learnedBigrams")
        if (bObj != null) {
            val keys = bObj.keys()
            while (keys.hasNext() && inBigramsMap.size < 200) {
                val prev = keys.next().trim().lowercase()
                if (prev.length < 2 || prev.contains(' ')) continue
                val child = bObj.optJSONObject(prev) ?: continue
                val pairs = mutableListOf<Pair<String, Int>>()
                val cKeys = child.keys()
                while (cKeys.hasNext()) {
                    val nw = cKeys.next().trim().lowercase()
                    val cnt = child.optInt(nw, 0).coerceAtMost(9999)
                    if (nw.length >= 2 && !nw.contains(' ') && cnt > 0) pairs.add(nw to cnt)
                }
                if (pairs.isNotEmpty()) {
                    val top = pairs.sortedByDescending { it.second }.take(12)
                    val bucket = LinkedHashMap<String, Int>()
                    for ((nw, cnt) in top) bucket[nw] = cnt
                    inBigramsMap[prev] = bucket
                }
            }
        }
        val finalBigrams = HashSet<String>()
        if (merge) {
            val allKeys = LinkedHashSet<String>().apply {
                addAll(curBigramsMap.keys)
                addAll(inBigramsMap.keys)
            }
            var keptKeys = 0
            for (prev in allKeys) {
                if (keptKeys >= 200) break
                val merged = LinkedHashMap<String, Int>()
                curBigramsMap[prev]?.let { merged.putAll(it) }
                inBigramsMap[prev]?.forEach { (nw, cnt) -> merged[nw] = maxOf(merged[nw] ?: 0, cnt) }
                val top = merged.entries.sortedByDescending { it.value }.take(12)
                if (top.isNotEmpty()) {
                    keptKeys++
                    for (e in top) finalBigrams.add("\$prev\t\${e.key}")
                }
            }
        } else {
            for ((p, m) in inBigramsMap) {
                for (nw in m.keys) finalBigrams.add("\$p\t\$nw")
            }
        }
        val bigramsMetric = BackupDiffMetric(
            key = "bigrams",
            label = "Биграммы",
            current = curBigrams.size,
            added = finalBigrams.count { it !in curBigrams },
            removed = curBigrams.count { it !in finalBigrams },
            updated = 0,
            result = finalBigrams.size
        )

        // External dictionaries
        val curDicts = loadExternalDictionaries(context)
        val inDicts = mutableListOf<ExternalDictionary>()
        val dArr = root.optJSONArray("externalDictionaries")
        if (dArr != null) {
            val seenIds = HashSet<String>()
            for (i in 0 until dArr.length()) {
                if (inDicts.size >= 20) break
                val obj = dArr.optJSONObject(i) ?: continue
                val name = obj.optString("name", "").trim().take(80)
                if (name.isEmpty()) continue
                val rawId = obj.optString("id", "").trim()
                val id = if (rawId.isNotEmpty() && !seenIds.contains(rawId)) rawId else "ext-backup-\${i + 1}"
                if (!seenIds.add(id)) continue
                val langRaw = obj.optString("lang", "all")
                val lang = if (langRaw == "ru" || langRaw == "en" || langRaw == "all") langRaw else "all"
                val srcRaw = obj.optString("sourceType", "custom")
                val src = if (srcRaw == "file" || srcRaw == "url" || srcRaw == "custom" || srcRaw == "pack") srcRaw else "custom"
                val dwArr = obj.optJSONArray("words") ?: continue
                val dwList = mutableListOf<String>()
                val wSeen = HashSet<String>()
                for (j in 0 until dwArr.length()) {
                    val w = dwArr.optString(j, "").trim().lowercase()
                    if (w.length in 2..64 && !w.contains(' ') && wSeen.add(w)) {
                        dwList.add(w)
                        if (dwList.size >= MAX_BACKUP_DICT_WORDS) break
                    }
                }
                if (dwList.isEmpty()) continue
                inDicts.add(ExternalDictionary(id, name, lang, obj.optBoolean("enabled", true), dwList, src))
            }
        }
        val finalDicts = if (merge) {
            val byId = LinkedHashMap<String, ExternalDictionary>()
            for (d in curDicts) byId[d.id] = d
            for (d in inDicts) {
                val matchByName = byId.values.firstOrNull { it.name.equals(d.name, ignoreCase = true) }
                if (byId.containsKey(d.id)) {
                    byId[d.id] = d
                } else if (matchByName != null) {
                    byId[matchByName.id] = d.copy(id = matchByName.id)
                } else {
                    byId[d.id] = d
                }
            }
            byId.values.take(20)
        } else inDicts
        val curDictById = curDicts.associateBy { it.id }
        val curDictByName = curDicts.associateBy { it.name.lowercase() }
        val finalDictIds = finalDicts.map { it.id }.toSet()
        val finalDictNames = finalDicts.map { it.name.lowercase() }.toSet()
        var dictsAdded = 0
        var dictsUpdated = 0
        for (d in finalDicts) {
            val prev = curDictById[d.id] ?: curDictByName[d.name.lowercase()]
            if (prev == null) {
                dictsAdded++
            } else if (prev.enabled != d.enabled || prev.lang != d.lang || prev.words.size != d.words.size || prev.words != d.words) {
                dictsUpdated++
            }
        }
        val dictsRemoved = curDicts.count { it.id !in finalDictIds && it.name.lowercase() !in finalDictNames }
        val dictsMetric = BackupDiffMetric(
            key = "externalDictionaries",
            label = "Внешние словари",
            current = curDicts.size,
            added = dictsAdded,
            removed = dictsRemoved,
            updated = dictsUpdated,
            result = finalDicts.size
        )

        // Text shortcuts
        val curShortcuts = loadTextShortcuts(context)
        val curScMap = curShortcuts.associateBy { it.trigger.lowercase() }
        val inShortcuts = mutableListOf<TextShortcut>()
        val scArr = root.optJSONArray("textShortcuts")
        if (scArr != null) {
            val seenTr = HashSet<String>()
            for (i in 0 until scArr.length()) {
                val obj = scArr.optJSONObject(i) ?: continue
                val trigger = normalizeShortcutTrigger(obj.optString("trigger", ""))
                val replacement = obj.optString("replacement", "").trim().take(500)
                if (trigger.isEmpty() || replacement.isEmpty() || !seenTr.add(trigger)) continue
                val id = obj.optString("id", "").trim().ifBlank { "sc-\$trigger" }
                inShortcuts.add(TextShortcut(id = id, trigger = trigger, replacement = replacement))
                if (inShortcuts.size >= 200) break
            }
        }
        val finalShortcuts = if (merge) {
            val byTr = LinkedHashMap<String, TextShortcut>()
            for (sc in curShortcuts) byTr[sc.trigger.lowercase()] = sc
            for (sc in inShortcuts) byTr[sc.trigger.lowercase()] = sc
            byTr.values.take(200)
        } else inShortcuts
        val finalScMap = finalShortcuts.associateBy { it.trigger.lowercase() }
        var scAdded = 0
        var scUpdated = 0
        for ((k, sc) in finalScMap) {
            val prev = curScMap[k]
            if (prev == null) scAdded++ else if (prev.replacement != sc.replacement) scUpdated++
        }
        val scRemoved = curScMap.keys.count { it !in finalScMap }
        val shortcutsMetric = BackupDiffMetric(
            key = "textShortcuts",
            label = "Сокращения",
            current = curShortcuts.size,
            added = scAdded,
            removed = scRemoved,
            updated = scUpdated,
            result = finalShortcuts.size
        )

        // Quick phrases (RU + EN)
        val qObj = root.optJSONObject("quickPhrases")
        fun parsePhrases(key: String): List<String> {
            val arr = qObj?.optJSONArray(key) ?: return emptyList()
            val out = mutableListOf<String>()
            val seen = HashSet<String>()
            for (i in 0 until arr.length()) {
                val p = arr.optString(i, "").trim().take(500)
                if (p.isNotEmpty() && seen.add(p)) {
                    out.add(p)
                    if (out.size >= 50) break
                }
            }
            return out
        }
        val curRu = loadQuickPhrases(context, true)
        val curEn = loadQuickPhrases(context, false)
        val inRu = parsePhrases("ru")
        val inEn = parsePhrases("en")
        val finalRu = if (merge) {
            val s = LinkedHashSet<String>()
            s.addAll(curRu)
            s.addAll(inRu)
            s.take(50)
        } else if (inRu.isNotEmpty()) inRu else curRu
        val finalEn = if (merge) {
            val s = LinkedHashSet<String>()
            s.addAll(curEn)
            s.addAll(inEn)
            s.take(50)
        } else if (inEn.isNotEmpty()) inEn else curEn
        val curPhSet = (curRu.map { "ru:\$it" } + curEn.map { "en:\$it" }).toSet()
        val finalPhSet = (finalRu.map { "ru:\$it" } + finalEn.map { "en:\$it" }).toSet()
        val phrasesMetric = BackupDiffMetric(
            key = "quickPhrases",
            label = "Быстрые фразы",
            current = curPhSet.size,
            added = finalPhSet.count { it !in curPhSet },
            removed = curPhSet.count { it !in finalPhSet },
            updated = 0,
            result = finalPhSet.size
        )

        // Pinned clipboard templates
        val curPinned = loadClipboardEntries(context).filter { it.pinned }.map { it.text.trim() }.filter { it.isNotEmpty() }.toSet()
        val inPinned = mutableListOf<String>()
        val pinArr = root.optJSONArray("pinnedClipboard")
        if (pinArr != null) {
            val seen = HashSet<String>()
            for (i in 0 until pinArr.length()) {
                val txt = pinArr.optString(i, "").trim().take(2000)
                if (txt.isNotEmpty() && seen.add(txt)) {
                    inPinned.add(txt)
                    if (inPinned.size >= 100) break
                }
            }
        }
        val finalPinned = if (merge) {
            val s = LinkedHashSet<String>()
            s.addAll(curPinned)
            s.addAll(inPinned)
            s.take(100).toSet()
        } else inPinned.toSet()
        val pinnedMetric = BackupDiffMetric(
            key = "pinnedClipboard",
            label = "Шаблоны буфера",
            current = curPinned.size,
            added = finalPinned.count { it !in curPinned },
            removed = curPinned.count { it !in finalPinned },
            updated = 0,
            result = finalPinned.size
        )

        val metrics = listOf(
            wordsMetric,
            pinnedMetric,
            shortcutsMetric,
            bigramsMetric,
            dictsMetric,
            phrasesMetric,
            blockedMetric
        )
        val hasChanges = changedSettings > 0 || metrics.any { it.added > 0 || it.removed > 0 || it.updated > 0 }
        val shortSummary = BerryEngine.formatBackupDiffSummary(metrics, changedSettings, merge)
        val appVer = root.optString("appVersion", "0.0.0").ifBlank { "0.0.0" }
        val exportedAt = root.optString("exportedAt", "")

        return BackupDiffPreview(
            appVersion = appVer,
            exportedAt = exportedAt,
            isMerge = merge,
            metrics = metrics,
            changedSettingsCount = changedSettings,
            hasChanges = hasChanges,
            shortSummary = shortSummary
        ) to null
    }

    private const val PREF_APP_LAYOUT_PROFILES = "app_layout_profiles"

    fun loadAppLayoutProfiles(context: Context): List<AppLayoutProfile> {
        val raw = prefs(context).getString(PREF_APP_LAYOUT_PROFILES, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            val seen = HashSet<String>()
            val out = mutableListOf<AppLayoutProfile>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val pkg = BerryEngine.normalizePackageName(obj.optString("packageName", ""))
                if (pkg.isEmpty() || !seen.add(pkg)) continue
                val isRu = obj.optBoolean("isRussian", true)
                val mode = if (obj.optString("layoutMode", "qwerty") == "t9") "t9" else "qwerty"
                val updatedAt = obj.optLong("updatedAt", 0L).coerceAtLeast(0L)
                out.add(AppLayoutProfile(pkg, isRu, mode, updatedAt))
            }
            out.sortedByDescending { it.updatedAt }.take(BerryEngine.MAX_APP_LAYOUT_PROFILES)
        }.getOrDefault(emptyList())
    }

    fun saveAppLayoutProfiles(context: Context, profiles: List<AppLayoutProfile>) {
        val capped = profiles
            .mapNotNull { p ->
                val pkg = BerryEngine.normalizePackageName(p.packageName)
                if (pkg.isEmpty()) null else p.copy(
                    packageName = pkg,
                    layoutMode = if (p.layoutMode == "t9") "t9" else "qwerty"
                )
            }
            .sortedByDescending { it.updatedAt }
            .distinctBy { it.packageName }
            .take(BerryEngine.MAX_APP_LAYOUT_PROFILES)
        val arr = JSONArray()
        for (p in capped) {
            arr.put(
                JSONObject().apply {
                    put("packageName", p.packageName)
                    put("isRussian", p.isRussian)
                    put("layoutMode", p.layoutMode)
                    put("updatedAt", p.updatedAt)
                }
            )
        }
        prefs(context).edit().putString(PREF_APP_LAYOUT_PROFILES, arr.toString()).apply()
    }

    fun upsertAppLayoutProfile(
        context: Context,
        rawPackageName: String,
        isRussian: Boolean? = null,
        layoutMode: String? = null,
        fallbackIsRussian: Boolean = true,
        fallbackLayoutMode: String = "qwerty"
    ): List<AppLayoutProfile> {
        val pkg = BerryEngine.normalizePackageName(rawPackageName)
        val current = loadAppLayoutProfiles(context)
        if (pkg.isEmpty()) return current
        val existing = current.firstOrNull { BerryEngine.normalizePackageName(it.packageName) == pkg }
        val next = AppLayoutProfile(
            packageName = pkg,
            isRussian = isRussian ?: existing?.isRussian ?: fallbackIsRussian,
            layoutMode = when (layoutMode) {
                "t9", "qwerty" -> layoutMode
                else -> existing?.layoutMode ?: if (fallbackLayoutMode == "t9") "t9" else "qwerty"
            },
            updatedAt = System.currentTimeMillis()
        )
        val updated = (listOf(next) + current.filterNot { BerryEngine.normalizePackageName(it.packageName) == pkg })
            .take(BerryEngine.MAX_APP_LAYOUT_PROFILES)
        saveAppLayoutProfiles(context, updated)
        return updated
    }

    fun removeAppLayoutProfile(context: Context, rawPackageName: String): List<AppLayoutProfile> {
        val pkg = BerryEngine.normalizePackageName(rawPackageName)
        val updated = loadAppLayoutProfiles(context)
            .filterNot { BerryEngine.normalizePackageName(it.packageName) == pkg }
        saveAppLayoutProfiles(context, updated)
        return updated
    }

    fun clearAppLayoutProfiles(context: Context) {
        prefs(context).edit().remove(PREF_APP_LAYOUT_PROFILES).apply()
    }
}

`;
