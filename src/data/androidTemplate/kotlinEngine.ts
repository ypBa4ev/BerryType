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
import java.security.KeyStore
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
    val keyMagnification: Boolean = true,
    val popupDismissDelayMs: Int = 0,
    val longPressDelayMs: Int = 380, // 200..700 мс

    // 3. Расширения клавиатуры
    val showQuickModesBar: Boolean = true,
    val swipeExtensionsEnabled: Boolean = true,
    val numberRowEnabled: Boolean = false,
    val oneHandedMode: String = "off", // "off" | "left" | "right"
    val swipeSensitivity: String = "medium", // "low" | "medium" | "high"
    val keyboardLayoutMode: String = "qwerty", // "qwerty" | "t9"

    // 4. Обновления из GitHub
    val githubRepo: String = "ypBa4ev/BerryType",

    // 5. ИИ-предиктивный ввод (Gemini), XT9 и голосовой ввод
    val aiEnabled: Boolean = true,
    val aiTone: String = "casual", // "casual" | "work" | "concise"
    val aiModel: String = "gemini-helium", // "gemini-3.5-flash-lite" | "gemini-helium" | "gemini-4-hydrogen"
    val aiAutoFallback: Boolean = true,
    val geminiApiKey: String = "",
    val voiceMode: String = "smart", // "smart" | "gemini_audio"
    val xt9Enabled: Boolean = true,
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
    val sourceType: String // "file" | "url" | "custom" | "pack"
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
            keyMagnification = p.getBoolean("key_magnification", true),
            popupDismissDelayMs = p.getInt("popup_dismiss_delay_ms", 0),
            longPressDelayMs = p.getInt("long_press_delay_ms", 380).coerceIn(200, 700),
            showQuickModesBar = p.getBoolean("show_quick_modes_bar", true),
            swipeExtensionsEnabled = p.getBoolean("swipe_extensions_enabled", true),
            numberRowEnabled = p.getBoolean("number_row_enabled", false),
            oneHandedMode = p.getString("one_handed_mode", "off")?.takeIf { it == "left" || it == "right" } ?: "off",
            swipeSensitivity = p.getString("swipe_sensitivity", "medium")?.takeIf { it == "low" || it == "high" } ?: "medium",
            keyboardLayoutMode = p.getString("keyboard_layout_mode", "qwerty")?.takeIf { it == "t9" } ?: "qwerty",
            githubRepo = p.getString("github_repo", null)?.takeIf { it.isNotBlank() } ?: "ypBa4ev/BerryType",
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
            .putBoolean("key_magnification", s.keyMagnification)
            .putInt("popup_dismiss_delay_ms", s.popupDismissDelayMs)
            .putInt("long_press_delay_ms", s.longPressDelayMs.coerceIn(200, 700))
            .putBoolean("show_quick_modes_bar", s.showQuickModesBar)
            .putBoolean("swipe_extensions_enabled", s.swipeExtensionsEnabled)
            .putBoolean("number_row_enabled", s.numberRowEnabled)
            .putString("one_handed_mode", if (s.oneHandedMode == "left" || s.oneHandedMode == "right") s.oneHandedMode else "off")
            .putString("swipe_sensitivity", if (s.swipeSensitivity == "low" || s.swipeSensitivity == "high") s.swipeSensitivity else "medium")
            .putString("keyboard_layout_mode", if (s.keyboardLayoutMode == "t9") "t9" else "qwerty")
            .putString("github_repo", s.githubRepo.trim())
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

    fun parseDictionaryText(rawText: String, fileName: String = ""): List<String> {
        val trimmed = rawText.replace("\\uFEFF", "").trim()
        if (trimmed.isEmpty()) return emptyList()
        val lowerName = fileName.lowercase()
        val seen = LinkedHashSet<String>()

        fun pushToken(token: String) {
            if (seen.size >= 5000) return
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
                val wordsArr = obj.optJSONArray("words") ?: JSONArray()
                val words = mutableListOf<String>()
                for (j in 0 until wordsArr.length()) {
                    val w = wordsArr.optString(j)
                    if (w.isNotBlank()) words.add(w)
                }
                list.add(
                    ExternalDictionary(
                        id = obj.optString("id"),
                        name = obj.optString("name"),
                        lang = obj.optString("lang", "all"),
                        enabled = obj.optBoolean("enabled", true),
                        words = words,
                        sourceType = obj.optString("sourceType", "custom")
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
        for (dict in dicts) {
            val obj = JSONObject().apply {
                put("id", dict.id)
                put("name", dict.name)
                put("lang", dict.lang)
                put("enabled", dict.enabled)
                put("sourceType", dict.sourceType)
                put("words", JSONArray(dict.words))
            }
            arr.put(obj)
        }
        prefs(context).edit().putString("external_dictionaries_json", arr.toString()).apply()
    }

    fun loadActiveExternalWords(context: Context, isRussian: Boolean): List<String> {
        val targetLang = if (isRussian) "ru" else "en"
        val seen = LinkedHashSet<String>()
        for (dict in loadExternalDictionaries(context)) {
            if (!dict.enabled) continue
            if (dict.lang != "all" && dict.lang != targetLang) continue
            for (w in dict.words) {
                normalizeDictionaryWord(w)?.let { seen.add(it) }
            }
        }
        return seen.toList()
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
            put("keyMagnification", s.keyMagnification)
            put("popupDismissDelayMs", s.popupDismissDelayMs)
            put("longPressDelayMs", s.longPressDelayMs.coerceIn(200, 700))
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
        for (dict in dicts) {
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
        val summary = "Сохранено: слов \${words.size}, биграмм \$bigramTotal, словарей \${dicts.size}, сокращений \${shortcuts.size}, шаблонов \${pinned.size}."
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
                keyMagnification = optBool("keyMagnification", curS.keyMagnification),
                popupDismissDelayMs = optIntSafe("popupDismissDelayMs", curS.popupDismissDelayMs).coerceIn(0, 500),
                longPressDelayMs = optIntSafe("longPressDelayMs", curS.longPressDelayMs).coerceIn(200, 700),
                showQuickModesBar = optBool("showQuickModesBar", curS.showQuickModesBar),
                swipeExtensionsEnabled = optBool("swipeExtensionsEnabled", curS.swipeExtensionsEnabled),
                numberRowEnabled = optBool("numberRowEnabled", curS.numberRowEnabled),
                oneHandedMode = if (oneHandStr == "left" || oneHandStr == "right" || oneHandStr == "off") oneHandStr else curS.oneHandedMode,
                swipeSensitivity = if (sensStr == "low" || sensStr == "medium" || sensStr == "high") sensStr else curS.swipeSensitivity,
                keyboardLayoutMode = if (layoutStr == "t9" || layoutStr == "qwerty") layoutStr else curS.keyboardLayoutMode,
                githubRepo = if (repoStr.isNotBlank()) repoStr else curS.githubRepo,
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
                        if (dwList.size >= 5000) break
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
                keyMagnification = optBool("keyMagnification", curS.keyMagnification),
                popupDismissDelayMs = optIntSafe("popupDismissDelayMs", curS.popupDismissDelayMs).coerceIn(0, 500),
                longPressDelayMs = optIntSafe("longPressDelayMs", curS.longPressDelayMs).coerceIn(200, 700),
                showQuickModesBar = optBool("showQuickModesBar", curS.showQuickModesBar),
                swipeExtensionsEnabled = optBool("swipeExtensionsEnabled", curS.swipeExtensionsEnabled),
                numberRowEnabled = optBool("numberRowEnabled", curS.numberRowEnabled),
                oneHandedMode = if (oneHandStr == "left" || oneHandStr == "right" || oneHandStr == "off") oneHandStr else curS.oneHandedMode,
                swipeSensitivity = if (sensStr == "low" || sensStr == "medium" || sensStr == "high") sensStr else curS.swipeSensitivity,
                keyboardLayoutMode = if (layoutStr == "t9" || layoutStr == "qwerty") layoutStr else curS.keyboardLayoutMode,
                githubRepo = if (repoStr.isNotBlank()) repoStr else curS.githubRepo,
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
        if (curS.keyMagnification != nextSettings.keyMagnification) changedSettings++
        if (curS.popupDismissDelayMs != nextSettings.popupDismissDelayMs) changedSettings++
        if (curS.longPressDelayMs != nextSettings.longPressDelayMs) changedSettings++
        if (curS.showQuickModesBar != nextSettings.showQuickModesBar) changedSettings++
        if (curS.swipeExtensionsEnabled != nextSettings.swipeExtensionsEnabled) changedSettings++
        if (curS.numberRowEnabled != nextSettings.numberRowEnabled) changedSettings++
        if (curS.oneHandedMode != nextSettings.oneHandedMode) changedSettings++
        if (curS.swipeSensitivity != nextSettings.swipeSensitivity) changedSettings++
        if (curS.keyboardLayoutMode != nextSettings.keyboardLayoutMode) changedSettings++
        if (curS.githubRepo != nextSettings.githubRepo) changedSettings++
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
                        if (dwList.size >= 5000) break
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
}

`;

export const KOTLIN_BERRY_THEME = `package dev.berrytype.ime

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.io.File
import java.io.FileOutputStream
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

@Immutable
data class BerryTokens(
    val primary: Color,
    val onPrimary: Color,
    val primaryContainer: Color,
    val onPrimaryContainer: Color,
    val keyboardBg: Color,
    val stripBg: Color,
    val keyBg: Color,
    val keyBorder: Color,
    val keyShadow: Color,
    val keyText: Color,
    val keySubText: Color,
    val actionKeyBg: Color,
    val actionKeyText: Color,
    val fretBar: Color,
    val flickBg: Color,
    val flickText: Color
)

@Immutable
data class BerryMetrics(
    val heightPercent: Int,
    val compactLandscape: Boolean,
    val keyHeight: Dp,
    val numberRowHeight: Dp,
    val rowGap: Dp,
    val keyGap: Dp,
    val rowsTopPad: Dp,
    val rowTopPad: Dp,
    val letterSp: TextUnit,
    val actionSp: TextUnit,
    val altSp: TextUnit,
    val spaceLabelSp: TextUnit,
    val flickSp: TextUnit,
    val flickTopOffset: Dp,
    val fretHeight: Dp,
    val iconSize: Dp,
    val emojiGridHeight: Dp,
    val toolbarHeight: Dp,
    val stripHeight: Dp,
    val subBarHeight: Dp
) {
    fun keysHeight(physicalEmulation: Boolean, numberRowEnabled: Boolean = false): Dp {
        val fretSpace = if (physicalEmulation) (fretHeight * 3f + rowGap * 3f) else 0.dp
        val numRowSpace = if (numberRowEnabled) {
            numberRowHeight + rowTopPad + rowGap + if (physicalEmulation) (fretHeight + rowGap) else 0.dp
        } else 0.dp
        return rowsTopPad + (keyHeight * 4f) + (rowTopPad * 3f) + (rowGap * 3f) + fretSpace + numRowSpace
    }

    fun bodyHeight(physicalEmulation: Boolean, hasSubBar: Boolean, numberRowEnabled: Boolean = false): Dp {
        val subBar = if (hasSubBar) (subBarHeight + 2.dp) else 0.dp
        return subBar + keysHeight(physicalEmulation, numberRowEnabled)
    }
}

fun computeBerryMetrics(heightPercent: Int, compactLandscape: Boolean = false): BerryMetrics {
    val clamped = heightPercent.coerceIn(80, 130)
    val scale = clamped / 100f
    val baseKeyHeight = (42f * scale).roundToInt()
    val keyHeightVal = if (compactLandscape) {
        (baseKeyHeight * 0.76f).roundToInt().coerceAtLeast(26)
    } else {
        baseKeyHeight
    }
    val numRowHeightVal = if (compactLandscape) {
        (keyHeightVal * 0.78f).roundToInt().coerceAtLeast(22)
    } else {
        (42f * scale * 0.76f).roundToInt().coerceAtLeast(26)
    }
    val letter = if (compactLandscape) {
        (14f * scale.pow(0.75f)).roundToInt().coerceAtLeast(12)
    } else {
        (16f * scale.pow(0.85f)).roundToInt().coerceAtLeast(13)
    }
    val action = if (compactLandscape) {
        (10.5f * scale.pow(0.75f)).roundToInt().coerceAtLeast(9)
    } else {
        (12f * scale.pow(0.8f)).roundToInt().coerceAtLeast(10)
    }
    val alt = ((if (compactLandscape) 8.5f else 9.5f) * scale.pow(0.85f)).roundToInt().coerceAtLeast(8)
    val spaceLabel = ((if (compactLandscape) 10f else 11f) * scale.pow(0.75f)).roundToInt().coerceAtLeast(9)
    val flick = if (compactLandscape) {
        (14f * scale.pow(0.65f)).roundToInt().coerceIn(12, 18)
    } else {
        (18f * scale.pow(0.7f)).roundToInt().coerceIn(16, 20)
    }
    return BerryMetrics(
        heightPercent = clamped,
        compactLandscape = compactLandscape,
        keyHeight = keyHeightVal.dp,
        numberRowHeight = numRowHeightVal.dp,
        rowGap = 2.dp,
        keyGap = if (compactLandscape) {
            if (scale >= 1.15f) 4.dp else 3.dp
        } else when {
            scale <= 0.9f -> 3.dp
            scale >= 1.15f -> 5.dp
            else -> 4.dp
        },
        rowsTopPad = if (compactLandscape) {
            (7f * scale).roundToInt().coerceAtLeast(6).dp
        } else {
            (12f * scale).roundToInt().coerceAtLeast(10).dp
        },
        rowTopPad = if (compactLandscape) {
            (3f * scale).roundToInt().coerceAtLeast(2).dp
        } else {
            (4f * scale).roundToInt().coerceAtLeast(3).dp
        },
        letterSp = letter.sp,
        actionSp = action.sp,
        altSp = alt.sp,
        spaceLabelSp = spaceLabel.sp,
        flickSp = flick.sp,
        flickTopOffset = (-(flick * 0.61f).roundToInt()).dp,
        fretHeight = if (compactLandscape) 2.dp else if (scale >= 1.1f) 2.5.dp else 2.dp,
        iconSize = if (compactLandscape) {
            (15f * scale.pow(0.75f)).roundToInt().coerceAtLeast(13).dp
        } else {
            (18f * scale.pow(0.8f)).roundToInt().dp
        },
        emojiGridHeight = if (compactLandscape) {
            (132f * scale).roundToInt().coerceIn(112, 175).dp
        } else {
            (186f * scale).roundToInt().coerceIn(150, 240).dp
        },
        toolbarHeight = if (compactLandscape) 26.dp else 30.dp,
        stripHeight = if (compactLandscape) 28.dp else 34.dp,
        subBarHeight = if (compactLandscape) 16.dp else 20.dp
    )
}

fun resolveBerryTokens(
    context: Context,
    seed: MonetSeed,
    dark: Boolean,
    amoled: Boolean = false,
    customAccentHex: String = ""
): BerryTokens {
    val base = if (seed == MonetSeed.SYSTEM && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val cs = if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        BerryTokens(
            primary = cs.primary,
            onPrimary = cs.onPrimary,
            primaryContainer = cs.primaryContainer,
            onPrimaryContainer = cs.onPrimaryContainer,
            keyboardBg = if (dark) cs.surfaceContainerLowest else cs.surfaceContainerLow,
            stripBg = if (dark) cs.surfaceContainerLow else cs.surfaceContainerHigh,
            keyBg = if (dark) cs.surfaceContainerHigh else cs.surface,
            keyBorder = if (dark) cs.outline.copy(alpha = 0.55f) else cs.outlineVariant,
            keyShadow = Color(0xFF060807),
            keyText = cs.onSurface,
            keySubText = cs.onSurfaceVariant,
            actionKeyBg = cs.secondaryContainer,
            actionKeyText = cs.onSecondaryContainer,
            fretBar = if (dark) cs.outline.copy(alpha = 0.72f) else cs.outline.copy(alpha = 0.65f),
            flickBg = cs.primary,
            flickText = cs.onPrimary
        )
    } else when (seed) {
        MonetSeed.SAGE, MonetSeed.SYSTEM -> if (!dark) BerryTokens(
            primary = Color(0xFF2D6A4F),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFB7E4C7),
            onPrimaryContainer = Color(0xFF0A3622),
            keyboardBg = Color(0xFFEAEFE9),
            stripBg = Color(0xFFDCE5DC),
            keyBg = Color(0xFFFDFEFD),
            keyBorder = Color(0xFFC8D3C9),
            keyShadow = Color(0xFFB5C2B7),
            keyText = Color(0xFF162019),
            keySubText = Color(0xFF536357),
            actionKeyBg = Color(0xFFCFDAD1),
            actionKeyText = Color(0xFF1F2D23),
            fretBar = Color(0xFFBCC9BE),
            flickBg = Color(0xFF2D6A4F),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFF74C69D),
            onPrimary = Color(0xFF092A1B),
            primaryContainer = Color(0xFF1F4E38),
            onPrimaryContainer = Color(0xFFD8F3DC),
            keyboardBg = Color(0xFF141816),
            stripBg = Color(0xFF1C221E),
            keyBg = Color(0xFF232B26),
            keyBorder = Color(0xFF333E37),
            keyShadow = Color(0xFF0B0E0C),
            keyText = Color(0xFFECF3EE),
            keySubText = Color(0xFF9FB2A4),
            actionKeyBg = Color(0xFF2C3630),
            actionKeyText = Color(0xFFD8E6DC),
            fretBar = Color(0xFF3D4B42),
            flickBg = Color(0xFF52B788),
            flickText = Color(0xFF062014)
        )

        MonetSeed.COBALT -> if (!dark) BerryTokens(
            primary = Color(0xFF1D4ED8),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFDBEAFE),
            onPrimaryContainer = Color(0xFF1E3A8A),
            keyboardBg = Color(0xFFE8EEF7),
            stripBg = Color(0xFFD9E2F1),
            keyBg = Color(0xFFFFFFFF),
            keyBorder = Color(0xFFC5D2E6),
            keyShadow = Color(0xFFB0C0DA),
            keyText = Color(0xFF131B2E),
            keySubText = Color(0xFF4F5E7B),
            actionKeyBg = Color(0xFFCBD7EA),
            actionKeyText = Color(0xFF1C2842),
            fretBar = Color(0xFFB6C5DD),
            flickBg = Color(0xFF1D4ED8),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFF60A5FA),
            onPrimary = Color(0xFF082042),
            primaryContainer = Color(0xFF1E3A6E),
            onPrimaryContainer = Color(0xFFDBEAFE),
            keyboardBg = Color(0xFF121620),
            stripBg = Color(0xFF1A202E),
            keyBg = Color(0xFF21293B),
            keyBorder = Color(0xFF323E56),
            keyShadow = Color(0xFF090C12),
            keyText = Color(0xFFEEF2FF),
            keySubText = Color(0xFF9AA8C7),
            actionKeyBg = Color(0xFF2A354B),
            actionKeyText = Color(0xFFD6E0F5),
            fretBar = Color(0xFF3D4B68),
            flickBg = Color(0xFF60A5FA),
            flickText = Color(0xFF06162E)
        )

        MonetSeed.TERRACOTTA -> if (!dark) BerryTokens(
            primary = Color(0xFFB4431E),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFFFDBD0),
            onPrimaryContainer = Color(0xFF4D1807),
            keyboardBg = Color(0xFFF3ECE8),
            stripBg = Color(0xFFE8DDD6),
            keyBg = Color(0xFFFFFCFA),
            keyBorder = Color(0xFFDCCBC2),
            keyShadow = Color(0xFFC8B4A9),
            keyText = Color(0xFF271813),
            keySubText = Color(0xFF6E574E),
            actionKeyBg = Color(0xFFE1D1C8),
            actionKeyText = Color(0xFF332019),
            fretBar = Color(0xFFD1BEB4),
            flickBg = Color(0xFFB4431E),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFFFF8A65),
            onPrimary = Color(0xFF3B1104),
            primaryContainer = Color(0xFF5D2312),
            onPrimaryContainer = Color(0xFFFFDBD0),
            keyboardBg = Color(0xFF1B1412),
            stripBg = Color(0xFF251B18),
            keyBg = Color(0xFF30231F),
            keyBorder = Color(0xFF46352F),
            keyShadow = Color(0xFF0E0908),
            keyText = Color(0xFFFBF1EC),
            keySubText = Color(0xFFC0A79E),
            actionKeyBg = Color(0xFF3B2B26),
            actionKeyText = Color(0xFFF1DCD4),
            fretBar = Color(0xFF523E37),
            flickBg = Color(0xFFFF8A65),
            flickText = Color(0xFF2F0D03)
        )

        MonetSeed.AMETHYST -> if (!dark) BerryTokens(
            primary = Color(0xFF6D28D9),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFEDE9FE),
            onPrimaryContainer = Color(0xFF3B0764),
            keyboardBg = Color(0xFFEEEAF6),
            stripBg = Color(0xFFE2DBEF),
            keyBg = Color(0xFFFCFBFF),
            keyBorder = Color(0xFFD0C5E4),
            keyShadow = Color(0xFFBCB0D4),
            keyText = Color(0xFF1E162B),
            keySubText = Color(0xFF5E5275),
            actionKeyBg = Color(0xFFD7CEE8),
            actionKeyText = Color(0xFF281E3B),
            fretBar = Color(0xFFC4B7DC),
            flickBg = Color(0xFF6D28D9),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFFC4B5FD),
            onPrimary = Color(0xFF240854),
            primaryContainer = Color(0xFF3E2270),
            onPrimaryContainer = Color(0xFFEDE9FE),
            keyboardBg = Color(0xFF16131E),
            stripBg = Color(0xFF1E1A2A),
            keyBg = Color(0xFF282237),
            keyBorder = Color(0xFF3C3450),
            keyShadow = Color(0xFF0C0A12),
            keyText = Color(0xFFF5F2FF),
            keySubText = Color(0xFFABA0C4),
            actionKeyBg = Color(0xFF322B44),
            actionKeyText = Color(0xFFE4DDF7),
            fretBar = Color(0xFF473E5F),
            flickBg = Color(0xFFA78BFA),
            flickText = Color(0xFF170436)
        )

        MonetSeed.GRAPHITE -> if (!dark) BerryTokens(
            primary = Color(0xFF27272A),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFE4E4E7),
            onPrimaryContainer = Color(0xFF18181B),
            keyboardBg = Color(0xFFEAEAEC),
            stripBg = Color(0xFFDDDDDF),
            keyBg = Color(0xFFFFFFFF),
            keyBorder = Color(0xFFC8C8CD),
            keyShadow = Color(0xFFB3B3BA),
            keyText = Color(0xFF18181B),
            keySubText = Color(0xFF52525B),
            actionKeyBg = Color(0xFFD4D4D8),
            actionKeyText = Color(0xFF18181B),
            fretBar = Color(0xFFBDBEBF),
            flickBg = Color(0xFF18181B),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFFE4E4E7),
            onPrimary = Color(0xFF18181B),
            primaryContainer = Color(0xFF3F3F46),
            onPrimaryContainer = Color(0xFFFAFAFA),
            keyboardBg = Color(0xFF131316),
            stripBg = Color(0xFF1C1C20),
            keyBg = Color(0xFF25252A),
            keyBorder = Color(0xFF3A3A41),
            keyShadow = Color(0xFF09090B),
            keyText = Color(0xFFFAFAFA),
            keySubText = Color(0xFFA1A1AA),
            actionKeyBg = Color(0xFF313137),
            actionKeyText = Color(0xFFE4E4E7),
            fretBar = Color(0xFF45454D),
            flickBg = Color(0xFFF4F4F5),
            flickText = Color(0xFF18181B)
        )
    }
    val surfaceResolved = if (dark && amoled) {
        base.copy(
            keyboardBg = Color.Black,
            stripBg = Color.Black,
            keyBg = Color(0xFF0B0B0D),
            keyBorder = Color(0xFF232327),
            keyShadow = Color.Black,
            actionKeyBg = Color(0xFF16161A),
            fretBar = Color(0xFF2D2D32)
        )
    } else {
        base
    }
    val accent = BerryEngine.deriveAccentPalette(customAccentHex, dark) ?: return surfaceResolved
    return surfaceResolved.copy(
        primary = Color(accent.primaryArgb.toInt()),
        onPrimary = Color(accent.onPrimaryArgb.toInt()),
        primaryContainer = Color(accent.primaryContainerArgb.toInt()),
        onPrimaryContainer = Color(accent.onPrimaryContainerArgb.toInt()),
        flickBg = Color(accent.flickBgArgb.toInt()),
        flickText = Color(accent.flickTextArgb.toInt())
    )
}

class BerryTactileFeedback(context: Context) {
    private val appContext = context.applicationContext
    private val vibrator: Vibrator? =
        (appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    private val audioManager: AudioManager? =
        appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val soundPool: SoundPool
    private var clickSoundId: Int = 0
    private var tickSoundId: Int = 0
    @Volatile private var clickReady: Boolean = false
    @Volatile private var tickReady: Boolean = false

    init {
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        soundPool = SoundPool.Builder()
            .setMaxStreams(4)
            .setAudioAttributes(attrs)
            .build()
        soundPool.setOnLoadCompleteListener { _, sampleId, status ->
            if (status == 0) {
                if (sampleId == clickSoundId) clickReady = true
                if (sampleId == tickSoundId) tickReady = true
            }
        }
        runCatching {
            val clickFile = ensureClickWav("berry_click.wav", baseFreq = 1350.0, overtoneFreq = 2900.0, durationMs = 16)
            val tickFile = ensureClickWav("berry_tick.wav", baseFreq = 1850.0, overtoneFreq = 3400.0, durationMs = 12)
            clickSoundId = soundPool.load(clickFile.absolutePath, 1)
            tickSoundId = soundPool.load(tickFile.absolutePath, 1)
        }
    }

    private fun ensureClickWav(
        filename: String,
        baseFreq: Double,
        overtoneFreq: Double,
        durationMs: Int
    ): File {
        val file = File(appContext.cacheDir, filename)
        if (file.exists() && file.length() > 100L) return file

        val sampleRate = 44100
        val numSamples = (sampleRate * durationMs) / 1000
        val dataSize = numSamples * 2
        val totalSize = 36 + dataSize
        val buf = ByteArray(44 + dataSize)

        fun putAscii(offset: Int, text: String) {
            for (i in text.indices) buf[offset + i] = text[i].code.toByte()
        }
        fun putIntLE(offset: Int, v: Int) {
            buf[offset] = (v and 0xFF).toByte()
            buf[offset + 1] = ((v ushr 8) and 0xFF).toByte()
            buf[offset + 2] = ((v ushr 16) and 0xFF).toByte()
            buf[offset + 3] = ((v ushr 24) and 0xFF).toByte()
        }
        fun putShortLE(offset: Int, v: Int) {
            buf[offset] = (v and 0xFF).toByte()
            buf[offset + 1] = ((v ushr 8) and 0xFF).toByte()
        }

        putAscii(0, "RIFF")
        putIntLE(4, totalSize)
        putAscii(8, "WAVE")
        putAscii(12, "fmt ")
        putIntLE(16, 16)
        putShortLE(20, 1) // PCM
        putShortLE(22, 1) // Mono
        putIntLE(24, sampleRate)
        putIntLE(28, sampleRate * 2)
        putShortLE(32, 2)
        putShortLE(34, 16)
        putAscii(36, "data")
        putIntLE(40, dataSize)

        for (i in 0 until numSamples) {
            val t = i.toDouble() / sampleRate
            val env = exp(-t * 280.0)
            val snap = if (i < 16) 0.55 else 0.0
            val wave = sin(2.0 * PI * baseFreq * t) * 0.72 +
                sin(2.0 * PI * overtoneFreq * t) * 0.28 +
                snap
            val sample = (wave * env * 22000.0).roundToInt().coerceIn(-32767, 32767)
            putShortLE(44 + i * 2, sample)
        }

        FileOutputStream(file).use { it.write(buf) }
        return file
    }

    fun play(settings: BerrySettings, isFlick: Boolean = false, view: View? = null) {
        if (settings.hapticEnabled) {
            val vib = vibrator
            var vibrated = false
            if (vib != null && vib.hasVibrator()) {
                val effect: VibrationEffect = if (settings.hapticFeedbackEnabled) {
                    when {
                        settings.hapticDurationMs > 0 ->
                            VibrationEffect.createOneShot(settings.hapticDurationMs.toLong(), 255)
                        vib.areAllPrimitivesSupported(
                            if (isFlick) VibrationEffect.Composition.PRIMITIVE_TICK
                            else VibrationEffect.Composition.PRIMITIVE_CLICK
                        ) -> VibrationEffect.startComposition()
                            .addPrimitive(
                                if (isFlick) VibrationEffect.Composition.PRIMITIVE_TICK
                                else VibrationEffect.Composition.PRIMITIVE_CLICK,
                                if (isFlick) 0.9f else 0.75f
                            )
                            .compose()
                        else -> runCatching {
                            VibrationEffect.createPredefined(
                                if (isFlick) VibrationEffect.EFFECT_TICK
                                else VibrationEffect.EFFECT_CLICK
                            )
                        }.getOrElse {
                            VibrationEffect.createOneShot(if (isFlick) 12L else 18L, 210)
                        }
                    }
                } else {
                    val durationMs = if (settings.hapticDurationMs > 0) {
                        settings.hapticDurationMs.toLong()
                    } else {
                        if (isFlick) 12L else 18L
                    }
                    VibrationEffect.createOneShot(durationMs, 180)
                }
                vibrated = runCatching {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        val attrs = VibrationAttributes.Builder()
                            .setUsage(VibrationAttributes.USAGE_TOUCH)
                            .build()
                        vib.vibrate(effect, attrs)
                    } else {
                        vib.vibrate(effect)
                    }
                    true
                }.getOrDefault(false)
            }
            if (!vibrated && settings.hapticFeedbackEnabled) {
                view?.performHapticFeedback(
                    if (isFlick) HapticFeedbackConstants.CLOCK_TICK
                    else HapticFeedbackConstants.KEYBOARD_TAP
                )
            }
        }

        if (settings.soundEnabled) {
            val vol = (settings.soundVolume.coerceIn(1, 10) / 10f).coerceIn(0.05f, 1f)
            val played = when {
                isFlick && tickReady && tickSoundId != 0 ->
                    soundPool.play(tickSoundId, vol, vol, 1, 0, 1f) != 0
                clickReady && clickSoundId != 0 ->
                    soundPool.play(clickSoundId, vol, vol, 1, 0, if (isFlick) 1.15f else 1f) != 0
                else -> false
            }
            if (!played) {
                audioManager?.playSoundEffect(AudioManager.FX_KEYPRESS_STANDARD, vol)
            }
        }
    }

    fun release() {
        runCatching { soundPool.release() }
    }
}
`;

import {
  CORE_EN_LEXICON,
  CORE_RU_LEXICON,
  EN_BIGRAMS,
  EN_TYPOS,
  RU_BIGRAMS,
  RU_TYPOS,
} from '../../engine/lexicons';
import {
  EMOJI_QUICK_SEARCH_TAGS,
  EMOJI_SEARCH_KEYWORDS,
} from '../../data/emojiCatalog';

function formatKotlinStringList(items: string[], perLine = 8): string {
  const chunks: string[] = [];
  for (let i = 0; i < items.length; i += perLine) {
    const slice = items.slice(i, i + perLine).map((w) => `"${w}"`).join(', ');
    chunks.push(`        ${slice}`);
  }
  return chunks.join(',\n');
}

function formatKotlinStringMap(map: Record<string, string>, perLine = 3): string {
  const entries = Object.entries(map);
  const lines: string[] = [];
  for (let i = 0; i < entries.length; i += perLine) {
    const slice = entries
      .slice(i, i + perLine)
      .map(([k, v]) => `"${k}" to "${v}"`)
      .join(', ');
    lines.push(`        ${slice}`);
  }
  return lines.join(',\n');
}

function formatKotlinBigramMap(map: Record<string, string[]>): string {
  return Object.entries(map)
    .map(([k, vals]) => `        "${k}" to listOf(${vals.map((v) => `"${v}"`).join(', ')})`)
    .join(',\n');
}

export const KOTLIN_BERRY_ENGINE = `package dev.berrytype.ime

import android.content.Context
import android.text.InputType
import android.util.Base64
import android.view.inputmethod.EditorInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToLong
import kotlin.math.sqrt

enum class KeyType { CHAR, SHIFT, BACKSPACE, LAYER, SYMPAGE, GLOBE, SPACE, ENTER }

enum class EnterAction(
    val imeAction: Int,
    val labelRu: String,
    val isPrimaryAccent: Boolean
) {
    ENTER(EditorInfo.IME_ACTION_NONE, "Перенос строки", false),
    SEARCH(EditorInfo.IME_ACTION_SEARCH, "Поиск", true),
    SEND(EditorInfo.IME_ACTION_SEND, "Отправить", true),
    GO(EditorInfo.IME_ACTION_GO, "Перейти", true),
    NEXT(EditorInfo.IME_ACTION_NEXT, "Далее", true),
    PREVIOUS(EditorInfo.IME_ACTION_PREVIOUS, "Назад", true),
    DONE(EditorInfo.IME_ACTION_DONE, "Готово", true)
}

data class KeyDef(
    val id: String,
    val label: String,
    val altChar: String? = null,
    val popupChars: List<String> = emptyList(),
    val weight: Float = 1f,
    val type: KeyType = KeyType.CHAR,
    val isNumberRow: Boolean = false
)

data class GestureThresholdsDp(
    val flickUpDp: Float,
    val swipeLeftDp: Float,
    val swipeExtDp: Float,
    val spaceSwipeDp: Float,
    val holdCancelDp: Float,
    val altDragDp: Float
)

data class PredictionCandidate(
    val word: String,
    val score: Int,
    val isAutocorrect: Boolean = false,
    val isEmoji: Boolean = false
)

data class PredictionResult(
    val stripSuggestions: List<PredictionCandidate>,
    val flickMap: Map<String, String>,
    val autocorrectPreview: String?
)

data class T9KeySpec(
    val digit: String,
    val letters: String
)

data class T9NumpadKeySpec(
    val id: String,
    val primary: String,
    val secondary: String,
    val longChar: String,
    val isSpaceLong: Boolean = false
)

data class T9SymbolSpec(
    val id: String,
    val label: String,
    val alt: String? = null,
    val popup: List<String> = emptyList(),
    val isSpace: Boolean = false
)

data class T9Candidate(
    val word: String,
    val score: Int,
    val isBigram: Boolean = false
)

data class EmojiCategory(
    val id: String,
    val label: String,
    val items: List<String>
)

data class SmartEditDelta(
    val deleteBefore: Int,
    val commitText: String,
    val expectedBefore: String
)

data class AutocorrectUndoState(
    val originalWord: String,
    val correctedWord: String,
    val expectedTail: String
)

data class VoiceInsertionDelta(
    val commitText: String,
    val expectedBefore: String
)

data class InputPolicy(
    val fieldKind: String = "standard",
    val allowSuggestions: Boolean = true,
    val allowT9Decoding: Boolean = true,
    val allowAutocorrect: Boolean = true,
    val allowLearning: Boolean = true,
    val allowUserDictionary: Boolean = true,
    val allowAi: Boolean = true,
    val allowAutoCapitalize: Boolean = true,
    val allowDoubleSpacePeriod: Boolean = true,
    val allowSmartPunctuation: Boolean = true,
    val allowEmojiPrediction: Boolean = true,
    val allowClipboardRecord: Boolean = true,
    val preferNumpad: Boolean = false,
    val isIncognito: Boolean = false,
    val stripNotice: String? = null
)

object BerryEngine {
    const val DOUBLE_SPACE_WINDOW_MS = 700L
    private val SMART_PUNCT_CHARS = setOf('.', ',', '!', '?', ':', ';')
    val DEFAULT_POPULAR_EMOJIS = listOf(
        "👍", "❤️", "😂", "🔥", "😊", "🙏", "😭", "😍",
        "🥰", "😘", "👏", "🎉", "✨", "👌", "🤝", "💪",
        "🤔", "😅", "😎", "🥳", "👋", "💯", "✅", "🚀"
    )

    val EMOJI_CATEGORIES = listOf(
        EmojiCategory("popular", "Популярные", DEFAULT_POPULAR_EMOJIS),
        EmojiCategory(
            "smileys",
            "Смайлы и люди",
            listOf(
                "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂",
                "🙂", "🙃", "🫠", "😉", "😊", "😇", "🥰", "😍",
                "🤩", "😘", "😗", "☺️", "😚", "😙", "🥲", "😋",
                "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🫢",
                "🫣", "🤫", "🤔", "🫡", "🤐", "🤨", "😐", "😑",
                "😶", "🫥", "😏", "😒", "🙄", "😬", "🤥", "🫨",
                "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕",
                "🤢", "🤮", "🤧", "🥵", "🥶", "🥴", "😵", "🤯",
                "🤠", "🥳", "🥸", "😎", "🤓", "🧐", "😕", "🫤",
                "😟", "🙁", "☹️", "😮", "😯", "😲", "😳", "🥺",
                "🥹", "😨", "😰", "😥", "😢", "😭", "😱", "😖",
                "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡",
                "😠", "🤬", "😈", "💀", "💩", "🤡", "👻", "👽",
                "🤖", "👋", "🤚", "✋", "👌", "🤌", "🤏", "✌️",
                "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇",
                "☝️", "👍", "👎", "✊", "👊", "👏", "🙌", "🫶",
                "🤝", "🙏", "✍️", "💪", "🧠", "👀", "💋", "🫂",
                "🤦", "🤷", "💃", "🕺", "🧑‍💻", "👩‍💻", "👨‍💻", "🧑‍🚀"
            )
        ),
        EmojiCategory(
            "animals",
            "Животные и природа",
            listOf(
                "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼",
                "🐻‍❄️", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵",
                "🙈", "🙉", "🙊", "🐔", "🐧", "🐦", "🐤", "🦆",
                "🦅", "🦉", "🦇", "🐺", "🐗", "🐴", "🦄", "🐝",
                "🐛", "🦋", "🐌", "🐞", "🐜", "🕷️", "🐢", "🐍",
                "🦎", "🦖", "🐙", "🦑", "🦐", "🦀", "🐠", "🐟",
                "🐬", "🐳", "🦈", "🐊", "🐅", "🐆", "🦓", "🦍",
                "🐘", "🦒", "🦘", "🐄", "🐎", "🐖", "🐏", "🦌",
                "🐕", "🐈", "🦚", "🦜", "🦢", "🦩", "🕊️", "🐇",
                "🦝", "🦫", "🦦", "🦔", "🐾", "🐉", "🌵", "🎄",
                "🌲", "🌳", "🌴", "🌱", "🌿", "☘️", "🍀", "🪴",
                "🍃", "🍂", "🍁", "🍄", "💐", "🌷", "🌹", "🌺",
                "🌸", "🌼", "🌻", "🌞", "🌕", "🌙", "🌎", "🪐",
                "⭐", "🌟", "✨", "⚡", "💥", "🔥", "🌈", "☀️",
                "⛅", "☁️", "🌧️", "⛈️", "❄️", "☃️", "💧", "🌊"
            )
        ),
        EmojiCategory(
            "food",
            "Еда и напитки",
            listOf(
                "🍏", "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇",
                "🍓", "🫐", "🍈", "🍒", "🍑", "🥭", "🍍", "🥥",
                "🥝", "🍅", "🥑", "🥦", "🥒", "🌶️", "🌽", "🥕",
                "🧄", "🧅", "🥔", "🥐", "🥯", "🍞", "🥖", "🧀",
                "🥚", "🍳", "🥞", "🧇", "🥓", "🥩", "🍗", "🌭",
                "🍔", "🍟", "🍕", "🥪", "🌮", "🌯", "🥗", "🍝",
                "🍜", "🍲", "🍛", "🍣", "🍱", "🥟", "🍤", "🍚",
                "🥧", "🧁", "🍰", "🎂", "🍮", "🍭", "🍬", "🍫",
                "🍿", "🍩", "🍪", "🍯", "🥛", "☕", "🍵", "🧃",
                "🥤", "🧋", "🍺", "🍻", "🥂", "🍷", "🍸", "🍾"
            )
        ),
        EmojiCategory(
            "activities",
            "Спорт и досуг",
            listOf(
                "⚽", "🏀", "🏈", "⚾", "🎾", "🏐", "🎱", "🏓",
                "🏸", "🏒", "⛳", "🏹", "🎣", "🥊", "🥋", "🛹",
                "⛸️", "🎿", "🏂", "🏋️", "🧘", "🏄", "🏊", "🚴",
                "🏆", "🥇", "🥈", "🥉", "🏅", "🎫", "🎪", "🎭",
                "🎨", "🎬", "🎤", "🎧", "🎼", "🎹", "🥁", "🎸",
                "🎻", "🎲", "♟️", "🎯", "🎳", "🎮", "🕹️", "🧩",
                "🎉", "🎊", "🎈", "🎁", "🎀", "🪩", "🎇", "🎆"
            )
        ),
        EmojiCategory(
            "travel",
            "Путешествия и места",
            listOf(
                "🚗", "🚕", "🚙", "🚌", "🏎️", "🚓", "🚑", "🚒",
                "🚚", "🚜", "🛴", "🚲", "🛵", "🏍️", "🚨", "🚆",
                "🚇", "🚉", "🚂", "✈️", "🛫", "🛬", "🛰️", "🚀",
                "🛸", "🚁", "🛶", "⛵", "🚤", "🚢", "⚓", "🚧",
                "🚦", "🗺️", "🗽", "🗼", "🏰", "🏟️", "🎡", "🎢",
                "⛱️", "🏖️", "🏝️", "🌋", "🏔️", "🏕️", "🏠", "🏡",
                "🏢", "🏥", "🏦", "🏨", "🏫", "🌆", "🌇", "🌃"
            )
        ),
        EmojiCategory(
            "objects",
            "Предметы",
            listOf(
                "⌚", "📱", "💻", "⌨️", "🖥️", "🖨️", "🖱️", "💾",
                "💿", "📷", "📸", "📹", "🎥", "📞", "☎️", "📺",
                "📻", "🎙️", "🧭", "⏱️", "⏰", "⌛", "📡", "🔋",
                "🔌", "💡", "🔦", "🕯️", "💸", "💵", "🪙", "💰",
                "💳", "💎", "⚖️", "🧰", "🔧", "🔨", "🛠️", "⚙️",
                "🧲", "💣", "🔮", "🧿", "🔬", "🩹", "🩺", "💊",
                "🔑", "🗝️", "🚪", "🛋️", "🛏️", "🧸", "🛍️", "🎒",
                "🧳", "📚", "📖", "✉️", "📩", "📦", "📝", "📁",
                "📅", "📈", "📊", "📋", "📌", "📎", "✂️", "🔒"
            )
        ),
        EmojiCategory(
            "symbols",
            "Символы",
            listOf(
                "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍",
                "🤎", "💔", "❤️‍🔥", "❣️", "💕", "💞", "💓", "💗",
                "💖", "💘", "💝", "☮️", "☯️", "⚛️", "♾️", "🆘",
                "❌", "⭕", "🛑", "⛔", "🚫", "💯", "💢", "❗",
                "❓", "‼️", "⁉️", "⚠️", "♻️", "✅", "🌐", "💤",
                "📶", "▶️", "⏸️", "⏹️", "⬆️", "➡️", "⬇️", "⬅️",
                "🔄", "➕", "➖", "➗", "✖️", "💲", "™️", "©️",
                "®️", "✔️", "🔴", "🟠", "🟡", "🟢", "🔵", "🟣"
            )
        ),
        EmojiCategory(
            "flags",
            "Флаги",
            listOf(
                "🏁", "🚩", "🎌", "🏴", "🏳️", "🏳️‍🌈", "🇷🇺", "🇧🇾",
                "🇰🇿", "🇺🇿", "🇦🇲", "🇬🇪", "🇦🇿", "🇺🇦", "🇺🇸", "🇬🇧",
                "🇩🇪", "🇫🇷", "🇮🇹", "🇪🇸", "🇵🇹", "🇳🇱", "🇵🇱", "🇨🇿",
                "🇦🇹", "🇨🇭", "🇸🇪", "🇳🇴", "🇫🇮", "🇹🇷", "🇦🇪", "🇮🇱",
                "🇨🇳", "🇯🇵", "🇰🇷", "🇮🇳", "🇹🇭", "🇻🇳", "🇧🇷", "🇨🇦"
            )
        )
    )

    private class LexiconIndex(
        val words: List<String>,
        val wordSet: HashSet<String>,
        val masks: IntArray,
        val byFirstChar: HashMap<Char, List<String>>,
        val wordFreq: HashMap<String, Int>,
        val trieChars: CharArray,
        val trieFirstChild: IntArray,
        val trieNextSibling: IntArray,
        val trieWordIdx: IntArray,
        val trieTopWords: Array<IntArray>,
        val t9Exact: HashMap<String, IntArray>,
        val t9Children: IntArray,
        val t9BestWords: Array<IntArray>
    )

    private val CORE_RU_LEXICON = listOf(
${formatKotlinStringList(CORE_RU_LEXICON)}
    )

    private val CORE_EN_LEXICON = listOf(
${formatKotlinStringList(CORE_EN_LEXICON)}
    )

    val T9_KEYPAD_RU = listOf(
        T9KeySpec("1", ".,?!"),
        T9KeySpec("2", "абвг"),
        T9KeySpec("3", "дежз"),
        T9KeySpec("4", "ийкл"),
        T9KeySpec("5", "мноп"),
        T9KeySpec("6", "рсту"),
        T9KeySpec("7", "фхцч"),
        T9KeySpec("8", "шщъы"),
        T9KeySpec("9", "ьэюя"),
        T9KeySpec("*", "След."),
        T9KeySpec("0", "␣"),
        T9KeySpec("#", "RU/EN")
    )

    val T9_KEYPAD_EN = listOf(
        T9KeySpec("1", ".,?!"),
        T9KeySpec("2", "abc"),
        T9KeySpec("3", "def"),
        T9KeySpec("4", "ghi"),
        T9KeySpec("5", "jkl"),
        T9KeySpec("6", "mno"),
        T9KeySpec("7", "pqrs"),
        T9KeySpec("8", "tuv"),
        T9KeySpec("9", "wxyz"),
        T9KeySpec("*", "Next"),
        T9KeySpec("0", "␣"),
        T9KeySpec("#", "EN/RU")
    )

    val T9_PUNCT_CYCLE = listOf(".", ",", "?", "!")

    val T9_NUMPAD_KEYS = listOf(
        T9NumpadKeySpec("1", "1", "-", "-"),
        T9NumpadKeySpec("2", "2", "(", "("),
        T9NumpadKeySpec("3", "3", ")", ")"),
        T9NumpadKeySpec("4", "4", "/", "/"),
        T9NumpadKeySpec("5", "5", ":", ":"),
        T9NumpadKeySpec("6", "6", ".", "."),
        T9NumpadKeySpec("7", "7", ",", ","),
        T9NumpadKeySpec("8", "8", "=", "="),
        T9NumpadKeySpec("9", "9", "%", "%"),
        T9NumpadKeySpec("plus", "+", "*", "*"),
        T9NumpadKeySpec("0", "0", "␣", " ", isSpaceLong = true),
        T9NumpadKeySpec("dot", ".", "#", "#")
    )

    val T9_NUMPAD_QUICK_SYMBOLS = listOf("+", "-", "(", ")", ".", "/", ":", " ", ",", "#", "*", "@")

    fun nextT9InputMode(mode: String): String = when (mode) {
        "t9" -> "multitap"
        "multitap" -> "numpad"
        else -> "t9"
    }

    fun getT9Keypad(isRussian: Boolean): List<T9KeySpec> =
        if (isRussian) T9_KEYPAD_RU else T9_KEYPAD_EN

    const val MULTITAP_COMMIT_DELAY_MS: Long = 850L

    fun getMultitapChars(digit: String, isRussian: Boolean, shiftMode: String = "off"): List<String> {
        if (digit.length != 1 || digit[0] !in '2'..'9') return emptyList()
        val raw = if (isRussian) {
            when (digit) {
                "2" -> "абвг"
                "3" -> "деёжз"
                "4" -> "ийкл"
                "5" -> "мноп"
                "6" -> "рсту"
                "7" -> "фхцч"
                "8" -> "шщъы"
                "9" -> "ьэюя"
                else -> ""
            }
        } else {
            getT9Keypad(false).find { it.digit == digit }?.letters ?: ""
        }
        if (raw.isEmpty()) return emptyList()
        val upper = shiftMode == "once" || shiftMode == "caps"
        val letters = raw.map { ch -> if (upper) ch.uppercase() else ch.lowercase() }
        return letters + digit
    }

    val T9_SYMBOL_PAGES_RU = listOf(
        listOf(
            T9SymbolSpec("sym-at", "@", "©", listOf("©", "®", "™", "@")),
            T9SymbolSpec("sym-hash", "#", "№", listOf("№", "§", "#")),
            T9SymbolSpec("sym-rub", "₽", "\\$", listOf("\\$", "€", "£", "¥", "₿")),
            T9SymbolSpec("sym-minus", "-", "—", listOf("—", "–", "_", "-")),
            T9SymbolSpec("sym-plus", "+", "±", listOf("±", "×", "÷", "+")),
            T9SymbolSpec("sym-slash", "/", "\\\\", listOf("\\\\", "|", "~", "/")),
            T9SymbolSpec("sym-lparen", "(", "[", listOf("[", "{", "<", "(")),
            T9SymbolSpec("sym-rparen", ")", "]", listOf("]", "}", ">", ")")),
            T9SymbolSpec("sym-colon", ":", "…", listOf("…", ";", ":")),
            T9SymbolSpec("sym-bang", "!", "*", listOf("*", "¡", "‼", "!")),
            T9SymbolSpec("sym-space", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-qmark", "?", ",", listOf(",", "¿", "⁉", "?"))
        ),
        listOf(
            T9SymbolSpec("sym-star", "*", "•", listOf("•", "★", "×", "*")),
            T9SymbolSpec("sym-dquote", "\\"", "«", listOf("«", "»", "„", "“", "”")),
            T9SymbolSpec("sym-squote", "'", "\`", listOf("\`", "‘", "’", "'")),
            T9SymbolSpec("sym-under", "_", "–", listOf("–", "—", "~", "_")),
            T9SymbolSpec("sym-eq", "=", "≈", listOf("≈", "≠", "≤", "≥", "=")),
            T9SymbolSpec("sym-pct", "%", "‰", listOf("‰", "^", "°", "%")),
            T9SymbolSpec("sym-amp", "&", "§", listOf("§", "¶", "&")),
            T9SymbolSpec("sym-semi", ";", "…", listOf("…", "⋮", ";")),
            T9SymbolSpec("sym-comma", ",", ".", listOf(".", "…", "·", ",")),
            T9SymbolSpec("sym-lbrack", "[", "{", listOf("{", "<", "«", "[")),
            T9SymbolSpec("sym-space2", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-rbrack", "]", "}", listOf("}", ">", "»", "]"))
        )
    )

    val T9_SYMBOL_PAGES_EN = listOf(
        listOf(
            T9SymbolSpec("sym-at", "@", "©", listOf("©", "®", "™", "@")),
            T9SymbolSpec("sym-hash", "#", "№", listOf("№", "§", "#")),
            T9SymbolSpec("sym-dollar", "\\$", "€", listOf("€", "£", "¥", "₽", "₿")),
            T9SymbolSpec("sym-minus", "-", "—", listOf("—", "–", "_", "-")),
            T9SymbolSpec("sym-plus", "+", "±", listOf("±", "×", "÷", "+")),
            T9SymbolSpec("sym-slash", "/", "\\\\", listOf("\\\\", "|", "~", "/")),
            T9SymbolSpec("sym-lparen", "(", "[", listOf("[", "{", "<", "(")),
            T9SymbolSpec("sym-rparen", ")", "]", listOf("]", "}", ">", ")")),
            T9SymbolSpec("sym-colon", ":", "…", listOf("…", ";", ":")),
            T9SymbolSpec("sym-bang", "!", "*", listOf("*", "¡", "‼", "!")),
            T9SymbolSpec("sym-space", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-qmark", "?", ",", listOf(",", "¿", "⁉", "?"))
        ),
        listOf(
            T9SymbolSpec("sym-star", "*", "•", listOf("•", "★", "×", "*")),
            T9SymbolSpec("sym-dquote", "\\"", "“", listOf("“", "”", "«", "»", "\\"")),
            T9SymbolSpec("sym-squote", "'", "\`", listOf("\`", "‘", "’", "'")),
            T9SymbolSpec("sym-under", "_", "–", listOf("–", "—", "~", "_")),
            T9SymbolSpec("sym-eq", "=", "≈", listOf("≈", "≠", "≤", "≥", "=")),
            T9SymbolSpec("sym-pct", "%", "‰", listOf("‰", "^", "°", "%")),
            T9SymbolSpec("sym-amp", "&", "§", listOf("§", "¶", "&")),
            T9SymbolSpec("sym-semi", ";", "…", listOf("…", "⋮", ";")),
            T9SymbolSpec("sym-comma", ",", ".", listOf(".", "…", "·", ",")),
            T9SymbolSpec("sym-lbrack", "[", "{", listOf("{", "<", "«", "[")),
            T9SymbolSpec("sym-space2", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-rbrack", "]", "}", listOf("}", ">", "»", "]"))
        )
    )

    fun getT9SymbolPages(isRussian: Boolean): List<List<T9SymbolSpec>> =
        if (isRussian) T9_SYMBOL_PAGES_RU else T9_SYMBOL_PAGES_EN

    private val RU_CHAR_TO_T9 = hashMapOf(
        'а' to '2', 'б' to '2', 'в' to '2', 'г' to '2',
        'д' to '3', 'е' to '3', 'ё' to '3', 'ж' to '3', 'з' to '3',
        'и' to '4', 'й' to '4', 'к' to '4', 'л' to '4',
        'м' to '5', 'н' to '5', 'о' to '5', 'п' to '5',
        'р' to '6', 'с' to '6', 'т' to '6', 'у' to '6',
        'ф' to '7', 'х' to '7', 'ц' to '7', 'ч' to '7',
        'ш' to '8', 'щ' to '8', 'ъ' to '8', 'ы' to '8',
        'ь' to '9', 'э' to '9', 'ю' to '9', 'я' to '9'
    )

    private val EN_CHAR_TO_T9 = hashMapOf(
        'a' to '2', 'b' to '2', 'c' to '2',
        'd' to '3', 'e' to '3', 'f' to '3',
        'g' to '4', 'h' to '4', 'i' to '4',
        'j' to '5', 'k' to '5', 'l' to '5',
        'm' to '6', 'n' to '6', 'o' to '6',
        'p' to '7', 'q' to '7', 'r' to '7', 's' to '7',
        't' to '8', 'u' to '8', 'v' to '8',
        'w' to '9', 'x' to '9', 'y' to '9', 'z' to '9'
    )

    fun wordToT9Digits(word: String, isRussian: Boolean): String {
        val map = if (isRussian) RU_CHAR_TO_T9 else EN_CHAR_TO_T9
        val sb = StringBuilder(word.length)
        for (ch in word.lowercase()) {
            val d = map[ch] ?: return ""
            sb.append(d)
        }
        return sb.toString()
    }

    private fun buildKeyCoords(rows: List<List<RawKey>>): HashMap<Char, Pair<Float, Float>> {
        val out = HashMap<Char, Pair<Float, Float>>()
        rows.forEachIndexed { rIdx, row ->
            val offset = if (rIdx == 2) 0.8f else 0f
            row.forEachIndexed { cIdx, spec ->
                if (spec.ch.length == 1) {
                    out[spec.ch[0]] = (cIdx.toFloat() + offset) to rIdx.toFloat()
                }
            }
        }
        return out
    }

    private fun getKeyDistance(a: Char, b: Char, isRussian: Boolean): Float {
        if (a == b) return 0f
        if (a == 'ё' && b == 'е' || a == 'е' && b == 'ё') return 0.1f
        val coords = if (isRussian) keyCoordsRu else keyCoordsEn
        val pa = coords[a] ?: return 2.5f
        val pb = coords[b] ?: return 2.5f
        val dx = pa.first - pb.first
        val dy = pa.second - pb.second
        return sqrt(dx * dx + dy * dy)
    }

    private fun computeWordMask(word: String): Int {
        var mask = 0
        for (i in 0 until word.length) {
            mask = mask or (1 shl (word[i].code and 31))
        }
        return mask
    }

    private fun appendIntArray(existing: IntArray?, value: Int, maxCap: Int): IntArray {
        if (existing == null) return intArrayOf(value)
        if (existing.size >= maxCap) return existing
        for (v in existing) if (v == value) return existing
        return existing + value
    }

    private fun buildLexiconIndex(words: List<String>, isRussian: Boolean): LexiconIndex {
        val set = HashSet<String>(words.size * 2)
        val masks = IntArray(words.size)
        val buckets = HashMap<Char, MutableList<String>>(48)
        val wordFreq = HashMap<String, Int>(words.size * 2)

        val estCharNodes = max(64, words.size * 4)
        var cChars = CharArray(estCharNodes)
        var cFirst = IntArray(estCharNodes) { -1 }
        var cNext = IntArray(estCharNodes) { -1 }
        var cWordIdx = IntArray(estCharNodes) { -1 }
        val cTopWords = ArrayList<IntArray?>(estCharNodes)
        cTopWords.add(null)
        var cCount = 1

        fun ensureCharCap(needed: Int) {
            if (needed < cChars.size) return
            val nextCap = cChars.size * 2
            cChars = cChars.copyOf(nextCap)
            val oldFirst = cFirst
            cFirst = IntArray(nextCap) { -1 }
            oldFirst.copyInto(cFirst)
            val oldNext = cNext
            cNext = IntArray(nextCap) { -1 }
            oldNext.copyInto(cNext)
            val oldWi = cWordIdx
            cWordIdx = IntArray(nextCap) { -1 }
            oldWi.copyInto(cWordIdx)
        }

        val estT9Nodes = max(64, words.size * 3)
        var t9Ch = IntArray(estT9Nodes * 8) { -1 }
        val t9TopWords = ArrayList<IntArray?>(estT9Nodes)
        t9TopWords.add(null)
        var t9Count = 1
        val t9ExactLists = HashMap<String, ArrayList<Int>>(words.size)

        fun ensureT9Cap(needed: Int) {
            val required = needed * 8
            if (required <= t9Ch.size) return
            val old = t9Ch
            t9Ch = IntArray(t9Ch.size * 2) { -1 }
            old.copyInto(t9Ch)
        }

        val t9Map = if (isRussian) RU_CHAR_TO_T9 else EN_CHAR_TO_T9

        for (i in words.indices) {
            val w = words[i]
            set.add(w)
            wordFreq[w] = i
            masks[i] = computeWordMask(w)
            if (w.isNotEmpty()) {
                buckets.getOrPut(w[0]) { mutableListOf() }.add(w)
            }

            // Insert into LCRS Character Trie
            var cNode = 0
            for (k in 0 until w.length) {
                val ch = w[k]
                var child = cFirst[cNode]
                while (child != -1 && cChars[child] != ch) {
                    child = cNext[child]
                }
                if (child == -1) {
                    ensureCharCap(cCount + 1)
                    child = cCount++
                    cChars[child] = ch
                    cNext[child] = cFirst[cNode]
                    cFirst[cNode] = child
                    cTopWords.add(null)
                }
                cNode = child
                cTopWords[cNode] = appendIntArray(cTopWords[cNode], i, 5)
            }
            if (cWordIdx[cNode] == -1) cWordIdx[cNode] = i

            // Insert into 8-way T9 Digit Trie (max depth 14)
            var validT9 = true
            val dBuilder = StringBuilder(w.length)
            for (k in 0 until w.length) {
                val d = t9Map[w[k]]
                if (d == null) {
                    validT9 = false
                    break
                }
                dBuilder.append(d)
            }
            if (validT9 && dBuilder.isNotEmpty()) {
                val digits = dBuilder.toString()
                t9ExactLists.getOrPut(digits) { ArrayList(2) }.add(i)
                var dNode = 0
                val maxDepth = min(14, digits.length)
                for (k in 0 until maxDepth) {
                    val slot = digits[k] - '2'
                    if (slot !in 0..7) break
                    val base = dNode * 8
                    var nextNode = t9Ch[base + slot]
                    if (nextNode == -1) {
                        ensureT9Cap(t9Count + 1)
                        nextNode = t9Count++
                        t9Ch[base + slot] = nextNode
                        t9TopWords.add(null)
                    }
                    dNode = nextNode
                    t9TopWords[dNode] = appendIntArray(t9TopWords[dNode], i, 6)
                }
            }
        }

        val t9Exact = HashMap<String, IntArray>(t9ExactLists.size * 2)
        for ((k, list) in t9ExactLists) {
            t9Exact[k] = list.toIntArray()
        }

        val emptyArr = IntArray(0)
        val topWordArrays = Array(cCount) { idx -> cTopWords[idx] ?: emptyArr }
        val t9TopArrays = Array(t9Count) { idx -> t9TopWords[idx] ?: emptyArr }

        @Suppress("UNCHECKED_CAST")
        return LexiconIndex(
            words = words,
            wordSet = set,
            masks = masks,
            byFirstChar = buckets as HashMap<Char, List<String>>,
            wordFreq = wordFreq,
            trieChars = cChars.copyOf(cCount),
            trieFirstChild = cFirst.copyOf(cCount),
            trieNextSibling = cNext.copyOf(cCount),
            trieWordIdx = cWordIdx.copyOf(cCount),
            trieTopWords = topWordArrays,
            t9Exact = t9Exact,
            t9Children = t9Ch.copyOf(t9Count * 8),
            t9BestWords = t9TopArrays
        )
    }

    private val coreRuIndex by lazy { buildLexiconIndex(CORE_RU_LEXICON, isRussian = true) }
    private val coreEnIndex by lazy { buildLexiconIndex(CORE_EN_LEXICON, isRussian = false) }

    @Volatile
    private var activeRuIndex: LexiconIndex = coreRuIndex

    @Volatile
    private var activeEnIndex: LexiconIndex = coreEnIndex

    private val assetsLoaded = AtomicBoolean(false)
    private val assetsLoading = AtomicBoolean(false)

    private fun loadAssetWordList(context: Context, assetName: String, coreFallback: List<String>): List<String> {
        val merged = LinkedHashSet<String>(coreFallback.size + 16000)
        for (w in coreFallback) merged.add(w)
        context.assets.open(assetName).bufferedReader(Charsets.UTF_8).useLines { lines ->
            lines.forEach { raw ->
                val clean = raw.trim().lowercase()
                if (clean.length >= 2) merged.add(clean)
            }
        }
        return merged.toList()
    }

    fun loadAssetDictionaries(context: Context): Boolean {
        if (assetsLoaded.get()) return false
        if (!assetsLoading.compareAndSet(false, true)) return false
        return try {
            val ruWords = loadAssetWordList(context, "dict_ru.txt", CORE_RU_LEXICON)
            val enWords = loadAssetWordList(context, "dict_en.txt", CORE_EN_LEXICON)
            activeRuIndex = buildLexiconIndex(ruWords, isRussian = true)
            activeEnIndex = buildLexiconIndex(enWords, isRussian = false)
            assetsLoaded.set(true)
            true
        } catch (_: Exception) {
            assetsLoading.set(false)
            false
        }
    }

    fun dictionaryStats(): Pair<Int, Int> = activeRuIndex.words.size to activeEnIndex.words.size

    private val RU_BIGRAMS = mapOf(
${formatKotlinBigramMap(RU_BIGRAMS)}
    )

    private val EN_BIGRAMS = mapOf(
${formatKotlinBigramMap(EN_BIGRAMS)}
    )

    private val RU_TYPOS = mapOf(
${formatKotlinStringMap(RU_TYPOS)}
    )

    private val EN_TYPOS = mapOf(
${formatKotlinStringMap(EN_TYPOS)}
    )

    private val EMOJI_KEYWORDS = mapOf(
        "привет" to listOf("👋", "😊"),
        "здравствуйте" to listOf("👋", "🤝"),
        "спасибо" to listOf("🙏", "❤️"),
        "отлично" to listOf("🔥", "🎉"),
        "супер" to listOf("🚀", "🔥"),
        "круто" to listOf("😎", "🔥"),
        "кофе" to listOf("☕", "🥐"),
        "созвон" to listOf("📞", "📅"),
        "встреча" to listOf("🤝", "📅"),
        "договорились" to listOf("🤝", "✅"),
        "готово" to listOf("✅", "💪"),
        "люблю" to listOf("❤️", "🥰"),
        "утро" to listOf("☀️", "☕"),
        "hello" to listOf("👋", "😊"),
        "thanks" to listOf("🙏", "😊"),
        "awesome" to listOf("🔥", "🚀"),
        "coffee" to listOf("☕", "✨"),
        "meeting" to listOf("📅", "🤝"),
        "love" to listOf("❤️", "🥰")
    )

    val EMOJI_QUICK_TAGS = listOf(
${formatKotlinStringList([...EMOJI_QUICK_SEARCH_TAGS], 8)}
    )

    private val EMOJI_SEARCH_KEYWORDS = mapOf(
${formatKotlinStringMap(EMOJI_SEARCH_KEYWORDS, 2)}
    )

    fun searchEmojis(
        query: String,
        recentEmojis: List<String> = DEFAULT_POPULAR_EMOJIS,
        limit: Int = 64
    ): List<String> {
        val clean = query.trim().lowercase()
        if (clean.isEmpty()) {
            return (recentEmojis + DEFAULT_POPULAR_EMOJIS).distinct().take(limit)
        }
        val terms = clean.split(Regex("\\\\s+")).filter { it.isNotEmpty() }
        val recentRank = HashMap<String, Int>()
        recentEmojis.forEachIndexed { idx, em -> recentRank.putIfAbsent(em, idx) }

        val seen = HashSet<String>()
        data class Scored(val emoji: String, val score: Int, val order: Int)
        val scored = mutableListOf<Scored>()
        var order = 0

        for (cat in EMOJI_CATEGORIES) {
            if (cat.id == "popular") continue
            val catLower = cat.label.lowercase()
            for (emoji in cat.items) {
                if (!seen.add(emoji)) continue
                val kwRaw = EMOJI_SEARCH_KEYWORDS[emoji].orEmpty().lowercase()
                val kwWords = if (kwRaw.isNotEmpty()) kwRaw.split(' ') else emptyList()

                var matchedAll = true
                var totalScore = 0
                for (term in terms) {
                    if (emoji == term) {
                        totalScore += 120
                        continue
                    }
                    val exactWord = kwWords.any { it == term }
                    val prefixWord = !exactWord && kwWords.any { it.startsWith(term) }
                    val kwSub = !exactWord && !prefixWord && kwRaw.contains(term)
                    val catSub = !exactWord && !prefixWord && !kwSub && catLower.contains(term)
                    when {
                        exactWord -> totalScore += 100
                        prefixWord -> totalScore += 70
                        kwSub -> totalScore += 40
                        catSub -> totalScore += 12
                        else -> {
                            matchedAll = false
                            break
                        }
                    }
                }
                if (matchedAll) {
                    val recIdx = recentRank[emoji]
                    val boost = if (recIdx != null) max(1, 20 - recIdx) else 0
                    scored.add(Scored(emoji, totalScore + boost, order))
                }
                order++
            }
        }
        scored.sortWith(compareByDescending<Scored> { it.score }.thenBy { it.order })
        return scored.take(limit).map { it.emoji }
    }

    private val EN_TO_RU = mapOf(
        'q' to 'й', 'w' to 'ц', 'e' to 'у', 'r' to 'к', 't' to 'е', 'y' to 'н', 'u' to 'г',
        'i' to 'ш', 'o' to 'щ', 'p' to 'з', '[' to 'х', ']' to 'ъ',
        'a' to 'ф', 's' to 'ы', 'd' to 'в', 'f' to 'а', 'g' to 'п', 'h' to 'р', 'j' to 'о',
        'k' to 'л', 'l' to 'д', ';' to 'ж', '\\'' to 'э',
        'z' to 'я', 'x' to 'ч', 'c' to 'с', 'v' to 'м', 'b' to 'и', 'n' to 'т', 'm' to 'ь',
        ',' to 'б', '.' to 'ю'
    )
    private val RU_TO_EN = EN_TO_RU.entries.associate { (k, v) -> v to k }

    private data class RawKey(val ch: String, val alt: String? = null, val popup: List<String> = emptyList())

    private val RU_ROWS = listOf(
        listOf(
            RawKey("й", "1", listOf("1")),
            RawKey("ц", "2", listOf("2")),
            RawKey("у", "3", listOf("3")),
            RawKey("к", "4", listOf("4")),
            RawKey("е", "5", listOf("ё", "5")),
            RawKey("н", "6", listOf("6")),
            RawKey("г", "7", listOf("7")),
            RawKey("ш", "8", listOf("8")),
            RawKey("щ", "9", listOf("9")),
            RawKey("з", "0", listOf("0")),
            RawKey("х", "ъ", listOf("ъ", "[", "]"))
        ),
        listOf(
            RawKey("ф", "@", listOf("@")),
            RawKey("ы", "#", listOf("#", "№")),
            RawKey("в", "₽", listOf("₽", "\\$", "€", "£")),
            RawKey("а", "%", listOf("%", "‰")),
            RawKey("п", "&", listOf("&", "§")),
            RawKey("р", "-", listOf("-", "—", "–", "_")),
            RawKey("о", "+", listOf("+", "±")),
            RawKey("л", "(", listOf("(", "[", "{", "<")),
            RawKey("д", ")", listOf(")", "]", "}", ">")),
            RawKey("ж", "ё", listOf("ё", ";", ":")),
            RawKey("э", "\\"", listOf("\\"", "'", "«", "»"))
        ),
        listOf(
            RawKey("я", "*", listOf("*", "•")),
            RawKey("ч", ":", listOf(":")),
            RawKey("с", ";", listOf(";")),
            RawKey("м", "!", listOf("!", "¡")),
            RawKey("и", "?", listOf("?", "¿")),
            RawKey("т", "/", listOf("/", "\\\\", "|")),
            RawKey("ь", ",", listOf("ъ", ",")),
            RawKey("б", ".", listOf(".", "…")),
            RawKey("ю", "—", listOf("—", "–", "-", "…"))
        )
    )

    private val EN_ROWS = listOf(
        listOf(
            RawKey("q", "1", listOf("1")),
            RawKey("w", "2", listOf("2")),
            RawKey("e", "3", listOf("3", "é", "è", "ê", "ë")),
            RawKey("r", "4", listOf("4")),
            RawKey("t", "5", listOf("5")),
            RawKey("y", "6", listOf("6", "ÿ")),
            RawKey("u", "7", listOf("7", "ú", "ù", "û", "ü")),
            RawKey("i", "8", listOf("8", "í", "ì", "î", "ï")),
            RawKey("o", "9", listOf("9", "ó", "ò", "ô", "ö", "ø")),
            RawKey("p", "0", listOf("0"))
        ),
        listOf(
            RawKey("a", "@", listOf("@", "á", "à", "â", "ä", "æ")),
            RawKey("s", "#", listOf("#", "ß", "§")),
            RawKey("d", "\\$", listOf("\\$", "₽", "€", "£")),
            RawKey("f", "%", listOf("%", "‰")),
            RawKey("g", "&", listOf("&")),
            RawKey("h", "-", listOf("-", "—", "–", "_")),
            RawKey("j", "+", listOf("+", "±")),
            RawKey("k", "(", listOf("(", "[", "{", "<")),
            RawKey("l", ")", listOf(")", "]", "}", ">"))
        ),
        listOf(
            RawKey("z", "*", listOf("*", "•")),
            RawKey("x", "\\"", listOf("\\"", "«", "»")),
            RawKey("c", "'", listOf("'", "ç", "\`")),
            RawKey("v", ":", listOf(":")),
            RawKey("b", ";", listOf(";")),
            RawKey("n", "!", listOf("!", "ñ")),
            RawKey("m", "?", listOf("?", "¿"))
        )
    )

    private val keyCoordsRu by lazy { buildKeyCoords(RU_ROWS) }
    private val keyCoordsEn by lazy { buildKeyCoords(EN_ROWS) }

    private val SYM_NUM_ROW = listOf(
        RawKey("1", popup = listOf("¹", "½", "⅓", "¼")),
        RawKey("2", popup = listOf("²", "⅔")),
        RawKey("3", popup = listOf("³", "¾")),
        RawKey("4", popup = listOf("⁴")),
        RawKey("5", popup = listOf("⁵")),
        RawKey("6", popup = listOf("⁶")),
        RawKey("7", popup = listOf("⁷")),
        RawKey("8", popup = listOf("⁸")),
        RawKey("9", popup = listOf("⁹")),
        RawKey("0", popup = listOf("°", "∅"))
    )

    private val SYM_EXTRA_ROW_RU = listOf(
        RawKey("—", popup = listOf("–", "-", "―", "…")),
        RawKey("_", popup = listOf("-", "–", "—")),
        RawKey("%", popup = listOf("‰", "‱")),
        RawKey("&", popup = listOf("§", "¶", "№")),
        RawKey("№", popup = listOf("§", "¶")),
        RawKey("\\$", popup = listOf("₽", "€", "£", "¥", "₿")),
        RawKey("€", popup = listOf("₽", "\\$", "£", "¥", "₿")),
        RawKey("£", popup = listOf("₽", "\\$", "€", "¥", "₿")),
        RawKey("°", popup = listOf("℃", "℉", "′", "″")),
        RawKey("…", popup = listOf("·", "•", ":"))
    )

    private val SYM_EXTRA_ROW_EN = listOf(
        RawKey("—", popup = listOf("–", "-", "―", "…")),
        RawKey("_", popup = listOf("-", "–", "—")),
        RawKey("%", popup = listOf("‰", "‱")),
        RawKey("&", popup = listOf("§", "¶")),
        RawKey("€", popup = listOf("\\$", "£", "¥", "₽", "₿")),
        RawKey("£", popup = listOf("\\$", "€", "¥", "₽", "₿")),
        RawKey("¥", popup = listOf("\\$", "€", "£", "₽", "₿")),
        RawKey("₽", popup = listOf("\\$", "€", "£", "¥", "₿")),
        RawKey("°", popup = listOf("℃", "℉", "′", "″")),
        RawKey("…", popup = listOf("·", "•", ":"))
    )

    private fun buildSymbolsPage1Rows(isRussian: Boolean): List<List<RawKey>> = listOf(
        listOf(
            RawKey("=", popup = listOf("≈", "≠", "≤", "≥", "∞")),
            RawKey("-", popup = listOf("—", "–", "•", "_")),
            RawKey("+", popup = listOf("±", "×", "÷")),
            RawKey("*", popup = listOf("•", "×", "÷")),
            RawKey("/", popup = listOf("\\\\", "|", "÷")),
            RawKey(":", popup = listOf("…", "∷")),
            RawKey(";", popup = listOf("⋮")),
            RawKey("'", popup = listOf("\`", "‘", "’", "′")),
            RawKey("\\"", popup = listOf("«", "»", "„", "“", "”"))
        ),
        listOf(
            RawKey("#", popup = listOf("№", "§", "¶")),
            RawKey("(", popup = listOf("[", "{", "<", "«")),
            RawKey(")", popup = listOf("]", "}", ">", "»")),
            RawKey("?", popup = listOf("¿", "⁉")),
            RawKey("!", popup = listOf("¡", "‼", "⁉")),
            RawKey("@", popup = listOf("©", "®", "™")),
            if (isRussian) RawKey("₽", popup = listOf("\\$", "€", "£", "¥", "₿"))
            else RawKey("\\$", popup = listOf("₽", "€", "£", "¥", "₿"))
        )
    )

    private fun buildSymbolsPage2Rows(isRussian: Boolean): List<List<RawKey>> = listOf(
        listOf(
            RawKey("~", popup = listOf("≈", "∼")),
            RawKey("\`", popup = listOf("‘", "’", "'")),
            RawKey("{", popup = listOf("(", "[", "<")),
            RawKey("}", popup = listOf(")", "]", ">")),
            RawKey("[", popup = listOf("(", "{", "<")),
            RawKey("]", popup = listOf(")", "}", ">")),
            RawKey("<", popup = listOf("≤", "«", "{")),
            RawKey(">", popup = listOf("≥", "»", "}")),
            RawKey("^", popup = listOf("↑", "↓", "←", "→")),
            RawKey("%", popup = listOf("‰", "‱"))
        ),
        listOf(
            RawKey("_", popup = listOf("-", "–", "—")),
            RawKey("÷", popup = listOf("×", "/")),
            RawKey("±", popup = listOf("+", "-", "≈", "≠")),
            RawKey("·", popup = listOf("•", "∙", "°", "…")),
            RawKey("\\\\", popup = listOf("/", "|")),
            RawKey("|", popup = listOf("¦", "\\\\", "/")),
            RawKey("&", popup = listOf("§", "¶", "№")),
            RawKey("“", popup = listOf("«", "„", "\\"")),
            RawKey("”", popup = listOf("»", "″", "\\""))
        ),
        listOf(
            RawKey("«", popup = listOf("“", "„", "<")),
            RawKey("»", popup = listOf("”", "″", ">")),
            RawKey("™", popup = listOf("©", "®", "℠")),
            RawKey("¿", popup = listOf("?", "⁉")),
            RawKey("¡", popup = listOf("!", "‼")),
            RawKey("¦", popup = listOf("|", "§", "¶")),
            if (isRussian) RawKey("₽", popup = listOf("€", "£", "¥", "₹", "₿"))
            else RawKey("€", popup = listOf("\\$", "£", "¥", "₽", "₿"))
        )
    )

    private val COMMA_POPUP_RU = listOf("!", "?", ";", ":", "…", "«", "»")
    private val COMMA_POPUP_EN = listOf("!", "?", ";", ":", "…", "\\"", "'")
    private val PERIOD_POPUP_RU = listOf("!", "?", ",", ":", ";", "…", "—")
    private val PERIOD_POPUP_EN = listOf("!", "?", ",", ":", ";", "…", "-")

    const val BACKSPACE_HOLD_INITIAL_DELAY_MS = 380L
    const val KEY_HOLD_POPUP_DELAY_MS = 380L
    const val HOLD_MOVE_CANCEL_THRESHOLD_PX = 16f

    fun resolveGestureThresholds(sensitivity: String): GestureThresholdsDp = when (sensitivity) {
        "high" -> GestureThresholdsDp(
            flickUpDp = 18f,
            swipeLeftDp = 40f,
            swipeExtDp = 56f,
            spaceSwipeDp = 30f,
            holdCancelDp = 11f,
            altDragDp = 11f
        )
        "low" -> GestureThresholdsDp(
            flickUpDp = 36f,
            swipeLeftDp = 74f,
            swipeExtDp = 102f,
            spaceSwipeDp = 58f,
            holdCancelDp = 19f,
            altDragDp = 18f
        )
        else -> GestureThresholdsDp(
            flickUpDp = 26f,
            swipeLeftDp = 54f,
            swipeExtDp = 78f,
            spaceSwipeDp = 42f,
            holdCancelDp = 14f,
            altDragDp = 14f
        )
    }

    fun computeBackspaceRepeatDelayMs(repeatIndex: Int): Long {
        val safeIdx = max(0, repeatIndex)
        return max(28L, (115.0 * 0.82.pow(safeIdx)).roundToLong())
    }

    fun resolveAltPopupAlign(col: Int, rowLength: Int, keyId: String): String {
        if (keyId == "comma" || col <= 1) return "left"
        if (keyId == "period" || (rowLength > 0 && col >= rowLength - 2)) return "right"
        return "center"
    }

    fun buildAltPopupDisplayChars(chars: List<String>, align: String): Pair<List<String>, Int> {
        if (chars.isEmpty()) return emptyList<String>() to 0
        return if (align == "right") {
            val reversed = chars.reversed()
            reversed to (reversed.size - 1)
        } else {
            chars to 0
        }
    }

    fun resolveAltPopupIndex(
        pointerX: Float,
        popupLeft: Float,
        popupWidth: Float,
        itemCount: Int,
        dxFromStart: Float,
        defaultIndex: Int = 0,
        dragActivationPx: Float = 14f
    ): Int {
        if (itemCount <= 1) return 0
        val clampedDefault = defaultIndex.coerceIn(0, itemCount - 1)
        if (abs(dxFromStart) < dragActivationPx || popupWidth <= 0f) return clampedDefault
        val ratio = (pointerX - popupLeft) / popupWidth
        return floor(ratio * itemCount).toInt().coerceIn(0, itemCount - 1)
    }

    private fun formatPopupChars(popup: List<String>, shiftActive: Boolean): List<String> {
        if (!shiftActive || popup.isEmpty()) return popup
        return popup.map { ch ->
            if (ch.length == 1 && ch[0].isLetter()) ch.uppercase() else ch
        }
    }

    fun buildKeyboardRows(
        isRussian: Boolean,
        isSymbols: Boolean,
        shiftActive: Boolean,
        langSwitchMode: LangSwitchMode,
        numberRowEnabled: Boolean = false,
        symbolsPage: Int = 0
    ): List<List<KeyDef>> {
        val showGlobe = langSwitchMode != LangSwitchMode.SWIPE
        val spaceWeight = if (showGlobe) 4.1f else 5.1f
        val spaceLabel = when (langSwitchMode) {
            LangSwitchMode.BUTTON -> if (isRussian) "Русский (ЙЦУКЕН)" else "English (QWERTY)"
            else -> if (isRussian) "◀ Русский · свайп RU/EN ▶" else "◀ English · swipe RU/EN ▶"
        }
        val commaPopup = if (isRussian) COMMA_POPUP_RU else COMMA_POPUP_EN
        val periodPopup = if (isRussian) PERIOD_POPUP_RU else PERIOD_POPUP_EN

        if (isSymbols) {
            val safePage = if (symbolsPage == 1) 1 else 0
            val pageRows = if (safePage == 0) {
                val top = if (numberRowEnabled) {
                    if (isRussian) SYM_EXTRA_ROW_RU else SYM_EXTRA_ROW_EN
                } else {
                    SYM_NUM_ROW
                }
                listOf(top) + buildSymbolsPage1Rows(isRussian)
            } else {
                buildSymbolsPage2Rows(isRussian)
            }

            val rows = mutableListOf<MutableList<KeyDef>>()
            if (numberRowEnabled) {
                rows.add(
                    SYM_NUM_ROW.map { spec ->
                        KeyDef(
                            id = "sym-numrow-\${spec.ch}",
                            label = spec.ch,
                            popupChars = spec.popup,
                            type = KeyType.CHAR,
                            isNumberRow = true
                        )
                    }.toMutableList()
                )
            }

            val lastPageIdx = pageRows.lastIndex
            pageRows.forEachIndexed { rIdx, row ->
                val list = row.map { spec ->
                    KeyDef("sym-p\${safePage}-\${rIdx}-\${spec.ch}", spec.ch, popupChars = spec.popup)
                }.toMutableList()
                if (rIdx == lastPageIdx) {
                    list.add(
                        0,
                        KeyDef(
                            id = "sym-page",
                            label = if (safePage == 0) "1/2" else "2/2",
                            weight = 1.4f,
                            type = KeyType.SYMPAGE
                        )
                    )
                    list.add(KeyDef("backspace", "⌫", weight = 1.4f, type = KeyType.BACKSPACE))
                }
                rows.add(list)
            }

            val bottom = mutableListOf(
                KeyDef("layer", if (isRussian) "АБВ" else "ABC", weight = 1.4f, type = KeyType.LAYER),
                KeyDef("comma", ",", popupChars = commaPopup, weight = 0.9f, type = KeyType.CHAR)
            )
            if (showGlobe) {
                bottom.add(KeyDef("globe", if (isRussian) "RU" else "EN", weight = 1.0f, type = KeyType.GLOBE))
            }
            bottom.add(KeyDef("space", spaceLabel, weight = spaceWeight, type = KeyType.SPACE))
            bottom.add(KeyDef("period", ".", popupChars = periodPopup, weight = 0.9f, type = KeyType.CHAR))
            bottom.add(KeyDef("enter", "↵", weight = 1.5f, type = KeyType.ENTER))
            rows.add(bottom)
            return rows
        }

        val rows = mutableListOf<MutableList<KeyDef>>()
        if (numberRowEnabled) {
            rows.add(
                SYM_NUM_ROW.map { spec ->
                    KeyDef(
                        id = "numrow-\${spec.ch}",
                        label = spec.ch,
                        popupChars = spec.popup,
                        type = KeyType.CHAR,
                        isNumberRow = true
                    )
                }.toMutableList()
            )
        }
        val src = if (isRussian) RU_ROWS else EN_ROWS
        src.forEachIndexed { rIdx, row ->
            val hideTopRowDigits = numberRowEnabled && rIdx == 0
            val list = row.map { spec ->
                val baseAlt = if (hideTopRowDigits && spec.alt != null && spec.alt.length == 1 && spec.alt[0].isDigit()) {
                    if (spec.ch == "е") "ё" else null
                } else spec.alt
                val effectiveAlt = if (shiftActive && baseAlt != null && baseAlt.length == 1 && baseAlt[0].isLetter()) {
                    baseAlt.uppercase()
                } else baseAlt
                val rawPopup = spec.popup.ifEmpty { if (spec.alt != null) listOf(spec.alt) else emptyList() }
                val filteredPopup = if (hideTopRowDigits) {
                    rawPopup.filterNot { it.length == 1 && it[0].isDigit() }
                } else rawPopup
                KeyDef(
                    id = spec.ch,
                    label = if (shiftActive) spec.ch.uppercase() else spec.ch,
                    altChar = effectiveAlt,
                    popupChars = formatPopupChars(filteredPopup, shiftActive),
                    type = KeyType.CHAR
                )
            }.toMutableList()
            if (rIdx == 2) {
                val edgeWeight = if (isRussian) 1.2f else 1.4f
                list.add(0, KeyDef("shift", "⇧", weight = edgeWeight, type = KeyType.SHIFT))
                list.add(KeyDef("backspace", "⌫", weight = edgeWeight, type = KeyType.BACKSPACE))
            }
            rows.add(list)
        }

        val bottom = mutableListOf(
            KeyDef("layer", "?123", weight = 1.4f, type = KeyType.LAYER),
            KeyDef("comma", ",", popupChars = commaPopup, weight = 0.9f, type = KeyType.CHAR)
        )
        if (showGlobe) {
            bottom.add(KeyDef("globe", if (isRussian) "RU" else "EN", weight = 1.0f, type = KeyType.GLOBE))
        }
        bottom.add(KeyDef("space", spaceLabel, weight = spaceWeight, type = KeyType.SPACE))
        bottom.add(KeyDef("period", ".", popupChars = periodPopup, weight = 0.9f, type = KeyType.CHAR))
        bottom.add(KeyDef("enter", "↵", weight = 1.5f, type = KeyType.ENTER))
        rows.add(bottom)
        return rows
    }

    private val OTP_HINT_REGEX = Regex(
        "(otp|2fa|one[- ]?time|verification|pin\\\\b|одноразов|код подтверж|смс[- ]?код)",
        RegexOption.IGNORE_CASE
    )

    fun resolveInputPolicy(info: EditorInfo?): InputPolicy {
        if (info == null) return InputPolicy()
        val inputType = info.inputType
        val imeOptions = info.imeOptions
        val typeClass = inputType and InputType.TYPE_MASK_CLASS
        val variation = inputType and InputType.TYPE_MASK_VARIATION
        val flags = inputType and InputType.TYPE_MASK_FLAGS

        val isIncognito = (imeOptions and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0
        val isPassword = (typeClass == InputType.TYPE_CLASS_TEXT && (
            variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            )) || (typeClass == InputType.TYPE_CLASS_NUMBER &&
            variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD)

        if (isPassword) {
            return InputPolicy(
                fieldKind = "password",
                allowSuggestions = false,
                allowT9Decoding = false,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = false,
                allowDoubleSpacePeriod = false,
                allowSmartPunctuation = false,
                allowEmojiPrediction = false,
                allowClipboardRecord = false,
                preferNumpad = (typeClass == InputType.TYPE_CLASS_NUMBER),
                isIncognito = isIncognito,
                stripNotice = "Пароль · подсказки, автокоррект и обучение отключены"
            )
        }

        val hintBlob = buildString {
            info.hintText?.let { append(it).append(' ') }
            info.fieldName?.let { append(it).append(' ') }
            info.label?.let { append(it).append(' ') }
            info.extras?.getString("autofillHints")?.let { append(it).append(' ') }
        }
        val isOtpHint = hintBlob.isNotBlank() && OTP_HINT_REGEX.containsMatchIn(hintBlob)
        val isNumericOrPhone = typeClass == InputType.TYPE_CLASS_NUMBER ||
            typeClass == InputType.TYPE_CLASS_PHONE ||
            typeClass == InputType.TYPE_CLASS_DATETIME

        if (isNumericOrPhone || isOtpHint) {
            return InputPolicy(
                fieldKind = if (isOtpHint) "otp" else "numeric",
                allowSuggestions = false,
                allowT9Decoding = false,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = false,
                allowDoubleSpacePeriod = false,
                allowSmartPunctuation = false,
                allowEmojiPrediction = false,
                allowClipboardRecord = false,
                preferNumpad = (typeClass == InputType.TYPE_CLASS_NUMBER ||
                    typeClass == InputType.TYPE_CLASS_PHONE),
                isIncognito = isIncognito,
                stripNotice = if (isOtpHint) {
                    "Одноразовый код · подсказки и обучение отключены"
                } else {
                    "Числовое поле · подсказки и автокоррект отключены"
                }
            )
        }

        val noSuggestions = typeClass == InputType.TYPE_CLASS_TEXT &&
            (flags and InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS) != 0
        val isUrl = typeClass == InputType.TYPE_CLASS_TEXT &&
            variation == InputType.TYPE_TEXT_VARIATION_URI
        val isEmail = typeClass == InputType.TYPE_CLASS_TEXT && (
            variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
                variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
            )
        val isUriOrEmail = isUrl || isEmail
        val resolvedKind = when {
            isEmail -> "email"
            isUrl -> "url"
            else -> "standard"
        }

        if (noSuggestions) {
            return InputPolicy(
                fieldKind = resolvedKind,
                allowSuggestions = false,
                allowT9Decoding = true,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = !isUriOrEmail,
                allowDoubleSpacePeriod = !isUriOrEmail,
                allowSmartPunctuation = !isUriOrEmail,
                allowEmojiPrediction = false,
                allowClipboardRecord = !isIncognito,
                preferNumpad = false,
                isIncognito = isIncognito,
                stripNotice = if (isIncognito) {
                    "Приватный ввод · подсказки и обучение отключены"
                } else {
                    "Подсказки отключены для этого поля"
                }
            )
        }

        if (isIncognito) {
            return InputPolicy(
                fieldKind = resolvedKind,
                allowSuggestions = true,
                allowAutocorrect = !isUriOrEmail,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = !isUriOrEmail,
                allowDoubleSpacePeriod = !isUriOrEmail,
                allowSmartPunctuation = !isUriOrEmail,
                allowEmojiPrediction = !isUriOrEmail,
                allowClipboardRecord = false,
                preferNumpad = false,
                isIncognito = true,
                stripNotice = "Приватный ввод · обучение, личный словарь и ИИ отключены"
            )
        }

        if (isUriOrEmail) {
            return InputPolicy(
                fieldKind = resolvedKind,
                allowSuggestions = true,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = false,
                allowDoubleSpacePeriod = false,
                allowSmartPunctuation = false,
                allowEmojiPrediction = false,
                allowClipboardRecord = true,
                preferNumpad = false,
                isIncognito = false,
                stripNotice = if (isUrl) {
                    "Адресная строка · автокоррект отключён"
                } else {
                    "Поле email · автокоррект отключён"
                }
            )
        }

        return InputPolicy()
    }

    private val CONTEXTUAL_EMAIL_DOMAINS_RU = listOf(
        ".ru", "@gmail.com", "@yandex.ru", "@mail.ru",
        "@vk.com", "@ya.ru", "@bk.ru", "@inbox.ru",
        "@list.ru", "@rambler.ru", "@icloud.com", "@outlook.com"
    )
    private val CONTEXTUAL_EMAIL_DOMAINS_EN = listOf(
        ".com", "@gmail.com", "@outlook.com", "@yahoo.com",
        "@icloud.com", "@hotmail.com", "@proton.me", "@live.com",
        "@me.com", "@yandex.ru", "@mail.ru", ".org"
    )
    private val CONTEXTUAL_URL_DOMAINS_RU = listOf(
        ".ru", ".com", ".рф", ".org",
        ".net", ".io", ".su", ".dev",
        ".info", ".me", ".app", "www."
    )
    private val CONTEXTUAL_URL_DOMAINS_EN = listOf(
        ".com", ".org", ".net", ".io",
        ".dev", ".ai", ".app", ".co",
        ".ru", ".edu", ".uk", "www."
    )

    fun getContextualDotPopupChars(fieldKind: String, isRussian: Boolean): List<String> =
        when (fieldKind) {
            "email" -> if (isRussian) CONTEXTUAL_EMAIL_DOMAINS_RU else CONTEXTUAL_EMAIL_DOMAINS_EN
            "url" -> if (isRussian) CONTEXTUAL_URL_DOMAINS_RU else CONTEXTUAL_URL_DOMAINS_EN
            else -> emptyList()
        }

    fun applyContextualDomainInsert(beforeCursor: String, picked: String): String {
        if (picked.isEmpty()) return picked
        if (picked.startsWith("@") && beforeCursor.endsWith("@")) return picked.drop(1)
        if (picked.startsWith(".") && beforeCursor.endsWith(".")) return picked.drop(1)
        return picked
    }

    private val CLIPBOARD_TEMPLATE_VAR_REGEX = Regex("\\\\{(date|time|datetime|year|weekday)\\\\}", RegexOption.IGNORE_CASE)
    private val RU_WEEKDAYS_SHORT = arrayOf("вс", "пн", "вт", "ср", "чт", "пт", "сб")
    private val EN_WEEKDAYS_SHORT = arrayOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

    fun hasTemplateVariables(text: String): Boolean =
        CLIPBOARD_TEMPLATE_VAR_REGEX.containsMatchIn(text)

    fun expandClipboardTemplate(
        text: String,
        nowMs: Long = System.currentTimeMillis(),
        isRussian: Boolean = true
    ): String {
        if (!hasTemplateVariables(text)) return text
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = nowMs }
        val day = cal.get(java.util.Calendar.DAY_OF_MONTH)
        val month = cal.get(java.util.Calendar.MONTH) + 1
        val year = cal.get(java.util.Calendar.YEAR)
        val hour = cal.get(java.util.Calendar.HOUR_OF_DAY)
        val minute = cal.get(java.util.Calendar.MINUTE)
        val dowIdx = (cal.get(java.util.Calendar.DAY_OF_WEEK) - java.util.Calendar.SUNDAY).coerceIn(0, 6)
        val dateStr = String.format(java.util.Locale.US, "%02d.%02d.%04d", day, month, year)
        val timeStr = String.format(java.util.Locale.US, "%02d:%02d", hour, minute)
        val yearStr = year.toString()
        val weekday = if (isRussian) RU_WEEKDAYS_SHORT[dowIdx] else EN_WEEKDAYS_SHORT[dowIdx]
        return CLIPBOARD_TEMPLATE_VAR_REGEX.replace(text) { m ->
            when (m.groupValues[1].lowercase(java.util.Locale.ROOT)) {
                "date" -> dateStr
                "time" -> timeStr
                "datetime" -> "$dateStr $timeStr"
                "year" -> yearStr
                "weekday" -> weekday
                else -> m.value
            }
        }
    }

    private val SELECTION_WRAP_PAIRS = mapOf(
        "«" to Pair("«", "»"),
        "»" to Pair("«", "»"),
        "\\"" to Pair("\\"", "\\""),
        "'" to Pair("'", "'"),
        "“" to Pair("“", "”"),
        "”" to Pair("“", "”"),
        "(" to Pair("(", ")"),
        ")" to Pair("(", ")"),
        "[" to Pair("[", "]"),
        "]" to Pair("[", "]"),
        "{" to Pair("{", "}"),
        "}" to Pair("{", "}")
    )

    fun wrapSelectionWithPair(selected: String, ch: String): String? {
        if (selected.isEmpty() || ch.length != 1) return null
        val pair = SELECTION_WRAP_PAIRS[ch] ?: return null
        return pair.first + selected + pair.second
    }

    fun cycleSelectionCase(selected: String): String {
        if (selected.isEmpty()) return selected
        val lower = selected.lowercase()
        val upper = selected.uppercase()
        if (lower == upper) return selected
        val chars = lower.toCharArray()
        for (i in chars.indices) {
            val c = chars[i]
            if (c.lowercaseChar() != c.uppercaseChar()) {
                chars[i] = c.uppercaseChar()
                break
            }
        }
        val title = String(chars)
        return when {
            selected == upper -> lower
            selected == title -> upper
            selected == lower -> if (title != lower) title else upper
            else -> title
        }
    }

    data class SplitRow(
        val left: List<KeyDef>,
        val right: List<KeyDef>,
        val leftWeight: Float,
        val rightWeight: Float
    )

    data class KeyTypography(
        val fontScalePercent: Int,
        val subLabelFontPercent: Int,
        val fontScale: Float,
        val subLabelScale: Float,
        val subLabelMode: String,
        val showQwertyAltLabels: Boolean,
        val showT9PrimaryLetters: Boolean,
        val showT9SecondaryLegend: Boolean,
        val bold: Boolean
    )

    fun resolveKeyTypography(settings: BerrySettings): KeyTypography {
        val mainPct = settings.keyFontSizePercent.coerceIn(75, 135)
        val subPct = settings.keySubLabelFontPercent.coerceIn(70, 140)
        val mode = when (settings.keySubLabelMode) {
            "primary", "digits" -> settings.keySubLabelMode
            else -> "both"
        }
        return KeyTypography(
            fontScalePercent = mainPct,
            subLabelFontPercent = subPct,
            fontScale = mainPct / 100f,
            subLabelScale = subPct / 100f,
            subLabelMode = mode,
            showQwertyAltLabels = mode != "digits",
            showT9PrimaryLetters = mode != "digits",
            showT9SecondaryLegend = mode == "both",
            bold = settings.keyFontBold
        )
    }

    fun scaleKeyFont(baseSize: Float, scale: Float, minSize: Float, maxSize: Float): Float {
        val rounded = Math.round(baseSize * scale * 2f) / 2f
        return rounded.coerceIn(minSize, maxSize)
    }

    data class AccentPreset(
        val id: String,
        val name: String,
        val hex: String,
        val argb: Long
    )

    val ACCENT_PRESETS = listOf(
        AccentPreset("emerald", "Изумруд", "#00A878", 0xFF00A878L),
        AccentPreset("sapphire", "Сапфир", "#2563EB", 0xFF2563EBL),
        AccentPreset("cyan", "Бирюза", "#06B6D4", 0xFF06B6D4L),
        AccentPreset("crimson", "Малина", "#E11D48", 0xFFE11D48L),
        AccentPreset("amber", "Мандарин", "#F97316", 0xFFF97316L),
        AccentPreset("violet", "Ультра", "#7C3AED", 0xFF7C3AEDL),
        AccentPreset("rose", "Фуксия", "#EC4899", 0xFFEC4899L),
        AccentPreset("gold", "Золото", "#EAB308", 0xFFEAB308L)
    )

    data class AccentPalette(
        val primaryArgb: Long,
        val onPrimaryArgb: Long,
        val primaryContainerArgb: Long,
        val onPrimaryContainerArgb: Long,
        val flickBgArgb: Long,
        val flickTextArgb: Long
    )

    fun normalizeAccentHex(raw: String?): String? {
        if (raw == null) return null
        var cleaned = raw.trim()
        if (cleaned.isEmpty()) return null
        if (cleaned.startsWith("#")) cleaned = cleaned.substring(1)
        if (cleaned.length == 3 && cleaned.all { it.isDigit() || it in 'a'..'f' || it in 'A'..'F' }) {
            cleaned = buildString(6) {
                for (ch in cleaned) {
                    append(ch)
                    append(ch)
                }
            }
        }
        if (cleaned.length != 6 || !cleaned.all { it.isDigit() || it in 'a'..'f' || it in 'A'..'F' }) {
            return null
        }
        return "#" + cleaned.uppercase()
    }

    private fun parseHexToRgb(hex: String): Triple<Int, Int, Int> {
        val value = hex.substring(1).toInt(16)
        return Triple((value shr 16) and 0xFF, (value shr 8) and 0xFF, value and 0xFF)
    }

    private fun packArgb(r: Int, g: Int, b: Int): Long {
        val rr = r.coerceIn(0, 255).toLong()
        val gg = g.coerceIn(0, 255).toLong()
        val bb = b.coerceIn(0, 255).toLong()
        return (0xFFL shl 24) or (rr shl 16) or (gg shl 8) or bb
    }

    private fun mixRgb(a: Triple<Int, Int, Int>, b: Triple<Int, Int, Int>, t: Double): Triple<Int, Int, Int> {
        val k = t.coerceIn(0.0, 1.0)
        return Triple(
            Math.round(a.first + (b.first - a.first) * k).toInt().coerceIn(0, 255),
            Math.round(a.second + (b.second - a.second) * k).toInt().coerceIn(0, 255),
            Math.round(a.third + (b.third - a.third) * k).toInt().coerceIn(0, 255)
        )
    }

    private fun srgbToLinear(channel: Int): Double {
        val c = channel / 255.0
        return if (c <= 0.03928) c / 12.92 else java.lang.Math.pow((c + 0.055) / 1.055, 2.4)
    }

    fun relativeLuminance(argb: Long): Double {
        val r = ((argb shr 16) and 0xFFL).toInt()
        val g = ((argb shr 8) and 0xFFL).toInt()
        val b = (argb and 0xFFL).toInt()
        return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
    }

    fun contrastRatio(argbA: Long, argbB: Long): Double {
        val lumA = relativeLuminance(argbA)
        val lumB = relativeLuminance(argbB)
        val light = if (lumA >= lumB) lumA else lumB
        val dark = if (lumA >= lumB) lumB else lumA
        return (light + 0.05) / (dark + 0.05)
    }

    fun pickReadableOnArgb(bgArgb: Long): Long {
        val white = 0xFFFFFFFFL
        val dark = 0xFF111315L
        return if (contrastRatio(bgArgb, dark) >= contrastRatio(bgArgb, white)) dark else white
    }

    fun ensureReadableOnArgb(bgArgb: Long, preferredArgb: Long, minRatio: Double = 4.5): Long {
        return if (contrastRatio(bgArgb, preferredArgb) >= minRatio) preferredArgb else pickReadableOnArgb(bgArgb)
    }

    fun argbToHsl(argb: Long): Triple<Float, Float, Float> {
        val r = (((argb shr 16) and 0xFFL).toFloat()) / 255f
        val g = (((argb shr 8) and 0xFFL).toFloat()) / 255f
        val b = ((argb and 0xFFL).toFloat()) / 255f
        val max = maxOf(r, g, b)
        val min = minOf(r, g, b)
        val l = (max + min) / 2f
        val h: Float
        val s: Float
        if (max == min) {
            h = 0f
            s = 0f
        } else {
            val d = max - min
            s = if (l > 0.5f) d / (2f - max - min) else d / (max + min)
            val rawH = when (max) {
                r -> (g - b) / d + if (g < b) 6f else 0f
                g -> (b - r) / d + 2f
                else -> (r - g) / d + 4f
            }
            h = (rawH * 60f).let { if (it < 0f) it + 360f else it }
        }
        return Triple((Math.round(h) % 360).toFloat(), Math.round(s * 100f).toFloat(), Math.round(l * 100f).toFloat())
    }

    fun hslToArgb(h: Float, s: Float, l: Float): Long {
        val hue = ((h % 360f) + 360f) % 360f
        val sat = (s.coerceIn(0f, 100f)) / 100f
        val lig = (l.coerceIn(0f, 100f)) / 100f
        val c = (1f - kotlin.math.abs(2f * lig - 1f)) * sat
        val x = c * (1f - kotlin.math.abs((hue / 60f) % 2f - 1f))
        val m = lig - c / 2f
        val (rn, gn, bn) = when {
            hue < 60f -> Triple(c, x, 0f)
            hue < 120f -> Triple(x, c, 0f)
            hue < 180f -> Triple(0f, c, x)
            hue < 240f -> Triple(0f, x, c)
            hue < 300f -> Triple(x, 0f, c)
            else -> Triple(c, 0f, x)
        }
        return packArgb(
            Math.round((rn + m) * 255f),
            Math.round((gn + m) * 255f),
            Math.round((bn + m) * 255f)
        )
    }

    fun hslToHex(h: Float, s: Float, l: Float): String {
        val argb = hslToArgb(h, s, l)
        val r = ((argb shr 16) and 0xFFL).toInt()
        val g = ((argb shr 8) and 0xFFL).toInt()
        val b = (argb and 0xFFL).toInt()
        return String.format(java.util.Locale.US, "#%02X%02X%02X", r, g, b)
    }

    fun deriveAccentPalette(rawHex: String?, isDark: Boolean): AccentPalette? {
        val hex = normalizeAccentHex(rawHex) ?: return null
        val base = parseHexToRgb(hex)
        val white = Triple(255, 255, 255)
        val black = Triple(14, 16, 20)

        if (!isDark) {
            var primaryRgb = base
            var primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
            if (relativeLuminance(primaryArgb) > 0.42) {
                primaryRgb = mixRgb(base, black, 0.24)
                primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
            }
            val onPrimary = pickReadableOnArgb(primaryArgb)
            val contRgb = mixRgb(base, white, 0.78)
            val contArgb = packArgb(contRgb.first, contRgb.second, contRgb.third)
            val onContRgb = mixRgb(base, black, 0.72)
            val onContArgb = ensureReadableOnArgb(
                contArgb,
                packArgb(onContRgb.first, onContRgb.second, onContRgb.third),
                4.5
            )
            return AccentPalette(
                primaryArgb = primaryArgb,
                onPrimaryArgb = onPrimary,
                primaryContainerArgb = contArgb,
                onPrimaryContainerArgb = onContArgb,
                flickBgArgb = primaryArgb,
                flickTextArgb = onPrimary
            )
        }

        var primaryRgb = base
        var primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
        if (relativeLuminance(primaryArgb) < 0.16) {
            primaryRgb = mixRgb(base, white, 0.42)
            primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
        }
        val onPrimary = pickReadableOnArgb(primaryArgb)
        val contRgb = mixRgb(base, black, 0.58)
        val contArgb = packArgb(contRgb.first, contRgb.second, contRgb.third)
        val onContRgb = mixRgb(base, white, 0.8)
        val onContArgb = ensureReadableOnArgb(
            contArgb,
            packArgb(onContRgb.first, onContRgb.second, onContRgb.third),
            4.5
        )
        return AccentPalette(
            primaryArgb = primaryArgb,
            onPrimaryArgb = onPrimary,
            primaryContainerArgb = contArgb,
            onPrimaryContainerArgb = onContArgb,
            flickBgArgb = primaryArgb,
            flickTextArgb = onPrimary
        )
    }

    data class FormFactorLayout(
        val compactLandscape: Boolean,
        val splitActive: Boolean,
        val effectiveOneHandedMode: String,
        val splitGapDp: Int
    )

    fun resolveFormFactorLayout(
        settings: BerrySettings,
        isLandscape: Boolean,
        isWideScreen: Boolean
    ): FormFactorLayout {
        val compactLandscape = settings.landscapeCompactMode == "on" ||
            (settings.landscapeCompactMode == "auto" && isLandscape)
        val clampedGap = settings.splitGapPx.coerceIn(24, 140)
        val canSplit = settings.keyboardLayoutMode != "t9"
        val wantsSplit = canSplit && (
            settings.splitLayoutMode == "on" ||
                (settings.splitLayoutMode == "auto" && (isLandscape || isWideScreen))
            )
        val splitActive = if (settings.splitLayoutMode == "on") {
            canSplit
        } else {
            wantsSplit && settings.oneHandedMode == "off"
        }
        val effectiveOneHandedMode = if (splitActive) "off" else settings.oneHandedMode
        return FormFactorLayout(
            compactLandscape = compactLandscape,
            splitActive = splitActive,
            effectiveOneHandedMode = effectiveOneHandedMode,
            splitGapDp = clampedGap
        )
    }

    fun splitRow(row: List<KeyDef>): SplitRow {
        if (row.size <= 1) {
            return SplitRow(
                left = row,
                right = emptyList(),
                leftWeight = row.sumOf { it.weight.toDouble() }.toFloat(),
                rightWeight = 1f
            )
        }
        val spaceIdx = row.indexOfFirst { it.type == KeyType.SPACE }
        if (spaceIdx != -1) {
            val spaceKey = row[spaceIdx]
            val before = row.subList(0, spaceIdx)
            val after = row.subList(spaceIdx + 1, row.size)
            val leftSpaceW = spaceKey.weight * 0.48f
            val rightSpaceW = spaceKey.weight * 0.52f
            val left = before + spaceKey.copy(id = "\${spaceKey.id}-left", weight = leftSpaceW)
            val right = listOf(spaceKey.copy(id = "\${spaceKey.id}-right", weight = rightSpaceW)) + after
            return SplitRow(
                left = left,
                right = right,
                leftWeight = left.sumOf { it.weight.toDouble() }.toFloat(),
                rightWeight = right.sumOf { it.weight.toDouble() }.toFloat()
            )
        }
        val splitIdx = when {
            row.all { it.isNumberRow } && row.size == 10 -> 5
            row.first().type == KeyType.SHIFT && row.last().type == KeyType.BACKSPACE -> 5
            row.size == 11 || row.size == 10 || row.size == 9 -> 5
            else -> (row.size + 1) / 2
        }
        val left = row.subList(0, splitIdx)
        val right = row.subList(splitIdx, row.size)
        return SplitRow(
            left = left,
            right = right,
            leftWeight = left.sumOf { it.weight.toDouble() }.toFloat(),
            rightWeight = right.sumOf { it.weight.toDouble() }.toFloat()
        )
    }

    fun resolveEnterAction(imeOptions: Int, inputType: Int): EnterAction {
        if ((imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0) {
            return EnterAction.ENTER
        }
        return when (imeOptions and EditorInfo.IME_MASK_ACTION) {
            EditorInfo.IME_ACTION_SEARCH -> EnterAction.SEARCH
            EditorInfo.IME_ACTION_SEND -> EnterAction.SEND
            EditorInfo.IME_ACTION_GO -> EnterAction.GO
            EditorInfo.IME_ACTION_NEXT -> EnterAction.NEXT
            EditorInfo.IME_ACTION_PREVIOUS -> EnterAction.PREVIOUS
            EditorInfo.IME_ACTION_DONE -> EnterAction.DONE
            else -> EnterAction.ENTER
        }
    }

    fun shouldAutoCapitalize(beforeCursor: String): Boolean {
        if (beforeCursor.isBlank()) return true
        if (Regex("\\\\n\\\\s*$").containsMatchIn(beforeCursor)) return true
        if (Regex("[.!?…]\\\\s+$").containsMatchIn(beforeCursor)) return true
        return false
    }

    fun isSmartPunctuation(ch: String): Boolean =
        ch.length == 1 && SMART_PUNCT_CHARS.contains(ch[0])

    fun computeSmartPunctuationEdit(
        beforeCursor: String,
        afterCursor: String,
        ch: String
    ): SmartEditDelta {
        if (!isSmartPunctuation(ch)) {
            return SmartEditDelta(0, ch, beforeCursor + ch)
        }
        var deleteLen = 0
        if (beforeCursor.isNotEmpty()) {
            var idx = beforeCursor.length - 1
            while (idx >= 0 && (beforeCursor[idx] == ' ' || beforeCursor[idx] == '\\t')) {
                deleteLen++
                idx--
            }
            if (idx < 0 || beforeCursor[idx] == '\\n' || beforeCursor[idx] == '\\r') {
                deleteLen = 0
            }
        }
        val trimmedBefore = if (deleteLen > 0) beforeCursor.dropLast(deleteLen) else beforeCursor
        val addTrailingSpace = !(afterCursor.startsWith(" ") || afterCursor.startsWith("\\t"))
        val suffix = if (addTrailingSpace) " " else ""
        val committed = ch + suffix
        return SmartEditDelta(
            deleteBefore = deleteLen,
            commitText = committed,
            expectedBefore = trimmedBefore + committed
        )
    }

    fun resolveTextShortcut(word: String, shortcuts: List<TextShortcut>): String? {
        val trimmed = word.trim()
        if (trimmed.isEmpty() || shortcuts.isEmpty()) return null
        val key = trimmed.lowercase()
        val match = shortcuts.firstOrNull { it.trigger == key } ?: return null
        val rep = match.replacement
        val looksLikeEmailOrUrl = rep.contains('@') || rep.contains("://") || rep.startsWith("http")
        val firstTyped = trimmed[0]
        return if (!looksLikeEmailOrUrl && firstTyped.isUpperCase() && rep.isNotEmpty() && rep[0].isLowerCase()) {
            rep[0].uppercaseChar() + rep.substring(1)
        } else {
            rep
        }
    }

    fun computeDoubleSpacePeriodDeleteCount(beforeCursor: String): Int {
        if (beforeCursor.isEmpty()) return 0
        var spaces = 0
        var idx = beforeCursor.length - 1
        while (idx >= 0 && beforeCursor[idx] == ' ' && spaces < 2) {
            spaces++
            idx--
        }
        if (spaces == 0 || idx < 0) return 0
        val prev = beforeCursor[idx]
        val validAnchor =
            prev.isLetterOrDigit() ||
                prev == ')' ||
                prev == '»' ||
                prev == '"' ||
                prev == '\\'' ||
                prev == '%'
        return if (validAnchor) spaces else 0
    }

    fun canUndoAutocorrect(
        beforeCursor: String,
        pending: AutocorrectUndoState?
    ): Boolean {
        if (pending == null) return false
        val expectedSuffix = "\${pending.correctedWord} "
        if (!beforeCursor.endsWith(expectedSuffix)) return false
        return beforeCursor.endsWith(pending.expectedTail)
    }

    fun extractToken(beforeCursor: String): Pair<String, String> {
        val m = Regex("([a-zA-Zа-яА-ЯёЁ-]+)$").find(beforeCursor)
        val cur = m?.value ?: ""
        val prefix = beforeCursor.dropLast(cur.length).trimEnd()
        val prev = Regex("([a-zA-Zа-яА-ЯёЁ-]+)$").find(prefix)?.value ?: ""
        return cur to prev
    }

    fun isKnownWord(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        externalWords: List<String> = emptyList()
    ): Boolean {
        val clean = rawWord.trim()
        if (clean.length < 2) return true
        val lower = clean.lowercase()
        val lexSet = (if (isRussian) activeRuIndex else activeEnIndex).wordSet
        if (lexSet.contains(lower)) return true
        if (learned.any { it.trim().equals(lower, ignoreCase = true) }) return true
        if (externalWords.any { it.trim().equals(lower, ignoreCase = true) }) return true
        if (contacts.any { it.trim().equals(lower, ignoreCase = true) }) return true
        return false
    }

    fun resolveSpacebarLearnWord(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        userDictionaries: Boolean,
        hasAutocorrect: Boolean,
        externalWords: List<String> = emptyList()
    ): String? {
        val clean = rawWord.trim()
        if (clean.length < 2) return null
        if (!userDictionaries && !hasAutocorrect) return null
        if (isKnownWord(clean, isRussian, learned, contacts, externalWords)) return null
        return clean
    }

    fun correctTypo(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        shiftMode: String = "off",
        externalWords: List<String> = emptyList(),
        blockedWords: Set<String> = emptySet()
    ): String? {
        if (rawWord.length < 2) return null
        val lower = rawWord.lowercase()
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        fun isBlocked(w: String): Boolean = blocked.isNotEmpty() && blocked.contains(w.trim().lowercase())
        val typoMap = if (isRussian) RU_TYPOS else EN_TYPOS
        val direct = typoMap[lower]
        if (direct != null && !isBlocked(direct)) return matchCase(rawWord, direct, shiftMode)

        val index = if (isRussian) activeRuIndex else activeEnIndex
        val lexSet = index.wordSet
        val lexicon = index.words
        val masks = index.masks
        val converted = convertWrongLayout(lower, isRussian)
        if (isKnownWord(rawWord, isRussian, learned, contacts, externalWords)) {
            return null
        }
        if (converted.isNotEmpty() && !isBlocked(converted) && (lexSet.contains(converted) ||
                learned.any { it.equals(converted, ignoreCase = true) } ||
                externalWords.any { it.equals(converted, ignoreCase = true) } ||
                contacts.any { it.equals(converted, ignoreCase = true) })
        ) {
            return matchCase(rawWord, converted, shiftMode)
        }

        if (lower.length < 3) return null
        val bucket = index.byFirstChar[lower[0]].orEmpty()
        val isPrefix = bucket.any { !isBlocked(it) && it.startsWith(lower) } ||
            learned.any { !isBlocked(it) && it.lowercase().startsWith(lower) } ||
            externalWords.any { !isBlocked(it) && it.lowercase().startsWith(lower) } ||
            contacts.any { !isBlocked(it) && it.lowercase().startsWith(lower) }
        if (isPrefix) return null

        val priority = (learned + externalWords + contacts).filterNot { isBlocked(it) }
        val maxAllowed = if (lower.length <= 4) 1 else 2
        val lowerMask = computeWordMask(lower)
        var best: String? = null
        var bestDist = Int.MAX_VALUE

        for (cand in priority) {
            val cl = cand.lowercase()
            if (abs(cl.length - lower.length) > maxAllowed) continue
            val cm = computeWordMask(cl)
            if (Integer.bitCount(lowerMask and cm.inv()) > maxAllowed ||
                Integer.bitCount(cm and lowerMask.inv()) > maxAllowed
            ) continue
            val d = editDistance(lower, cl)
            if (d in 1..maxAllowed && d < bestDist) {
                bestDist = d
                best = cand
                if (d == 1) break
            }
        }
        if (bestDist > 1) {
            for (i in lexicon.indices) {
                val cand = lexicon[i]
                if (isBlocked(cand)) continue
                if (abs(cand.length - lower.length) > maxAllowed) continue
                val cm = masks[i]
                if (Integer.bitCount(lowerMask and cm.inv()) > maxAllowed ||
                    Integer.bitCount(cm and lowerMask.inv()) > maxAllowed
                ) continue
                val d = editDistance(lower, cand)
                if (d in 1..maxAllowed && d < bestDist) {
                    bestDist = d
                    best = cand
                    if (d == 1) break
                }
            }
        }
        if (best == null && lower.length >= 5) {
            var bestPrefixScore = Int.MAX_VALUE
            for (cand in priority) {
                val cl = cand.lowercase()
                if (cl.length < 5 || cl.length >= lower.length) continue
                val tailLen = lower.length - cl.length
                if (tailLen > 3) continue
                val cm = computeWordMask(cl)
                if (Integer.bitCount(cm and lowerMask.inv()) > 1) continue
                val d = editDistance(lower.take(cl.length), cl)
                if (d <= 1) {
                    val score = d * 10 + tailLen
                    if (score < bestPrefixScore) {
                        bestPrefixScore = score
                        best = cand
                    }
                }
            }
            if (best == null) {
                for (i in lexicon.indices) {
                    val cand = lexicon[i]
                    if (isBlocked(cand)) continue
                    if (cand.length < 5 || cand.length >= lower.length) continue
                    val tailLen = lower.length - cand.length
                    if (tailLen > 3) continue
                    if (Integer.bitCount(masks[i] and lowerMask.inv()) > 1) continue
                    val d = editDistance(lower.take(cand.length), cand)
                    if (d <= 1) {
                        val score = d * 10 + tailLen
                        if (score < bestPrefixScore) {
                            bestPrefixScore = score
                            best = cand
                            if (d == 0 && tailLen == 1) break
                        }
                    }
                }
            }
        }
        return best?.let { matchCase(rawWord, it, shiftMode) }
    }

    private fun predictXt9Sloppy(
        prefix: String,
        isRussian: Boolean,
        index: LexiconIndex,
        learned: List<String>,
        externalWords: List<String>,
        contacts: List<String>,
        bigramBoosts: Map<String, Int>,
        limit: Int = 6
    ): List<Pair<String, Int>> {
        val lower = prefix.lowercase()
        if (lower.length < 2 || lower.length > 16) return emptyList()

        data class Beam(val node: Int, val penalty: Float)
        var beam = ArrayList<Beam>(48)
        beam.add(Beam(0, 0f))

        for (stepIdx in 0 until lower.length) {
            val typed = lower[stepIdx]
            val isFirst = stepIdx == 0
            val nextBest = HashMap<Int, Float>(64)

            fun pushState(node: Int, penalty: Float) {
                if (penalty > 2.4f) return
                val existing = nextBest[node]
                if (existing == null || penalty < existing) nextBest[node] = penalty
            }

            for (st in beam) {
                var chIdx = index.trieFirstChild[st.node]
                while (chIdx != -1) {
                    val edgeCh = index.trieChars[chIdx]
                    if (edgeCh == typed) {
                        pushState(chIdx, st.penalty)
                    } else {
                        val dist = getKeyDistance(typed, edgeCh, isRussian)
                        val maxD = if (isFirst) 1.35f else 1.85f
                        if (dist <= maxD) {
                            pushState(chIdx, st.penalty + (if (isFirst) 1.1f else 0.72f) + dist * 0.42f)
                        }
                    }
                    // Skip one missing letter in typed prefix
                    if (!isFirst && st.penalty <= 1.25f) {
                        var skipChild = index.trieFirstChild[chIdx]
                        while (skipChild != -1) {
                            if (index.trieChars[skipChild] == typed) {
                                pushState(skipChild, st.penalty + 1.12f)
                                break
                            }
                            skipChild = index.trieNextSibling[skipChild]
                        }
                    }
                    chIdx = index.trieNextSibling[chIdx]
                }
                // Tolerate extra accidental letter in typed prefix
                if (!isFirst && st.penalty <= 1.2f) {
                    pushState(st.node, st.penalty + 1.18f)
                }
            }
            if (nextBest.isEmpty()) break
            val sorted = nextBest.entries.sortedBy { it.value }.take(44)
            beam = ArrayList(sorted.size)
            for (e in sorted) beam.add(Beam(e.key, e.value))
        }

        val scored = HashMap<String, Int>(24)
        fun pushCandidate(word: String, sc: Int) {
            val existing = scored[word]
            if (existing == null || sc > existing) scored[word] = sc
        }

        for (st in beam) {
            val exactWi = index.trieWordIdx[st.node]
            if (exactWi >= 0) {
                val w = index.words[exactWi]
                val freqBonus = max(0f, 12f - exactWi * 0.002f)
                val bg = if ((bigramBoosts[w] ?: 0) > 0) 14 else 0
                val score = (98f - st.penalty * 14f + freqBonus + bg).toInt()
                pushCandidate(w, score)
            }
            for (wi in index.trieTopWords[st.node]) {
                val w = index.words[wi]
                val freqBonus = max(0f, 10f - wi * 0.002f)
                val bg = if ((bigramBoosts[w] ?: 0) > 0) 14 else 0
                val exactBonus = if (st.penalty == 0f) 5f else 0f
                val score = (93f - st.penalty * 14f + freqBonus + bg + exactBonus).toInt()
                pushCandidate(w, score)
            }
        }

        val lowerMask = computeWordMask(lower)
        fun scanPersonal(list: List<String>, baseScore: Int) {
            for (raw in list) {
                val cl = raw.trim().lowercase()
                if (cl.length < lower.length || cl.length > lower.length + 5) continue
                if (cl.startsWith(lower)) {
                    pushCandidate(raw.trim(), baseScore)
                    continue
                }
                if (abs(cl.length - lower.length) <= 1 && lower.length >= 2) {
                    val cm = computeWordMask(cl)
                    if (Integer.bitCount(lowerMask and cm.inv()) <= 1) {
                        val d = editDistance(lower, cl.take(lower.length))
                        if (d <= 1) pushCandidate(raw.trim(), baseScore - 8)
                    }
                }
            }
        }
        scanPersonal(learned, 104)
        scanPersonal(externalWords, 97)
        scanPersonal(contacts, 96)

        return scored.entries
            .sortedByDescending { it.value }
            .take(limit)
            .map { it.key to it.value }
    }

    fun predictT9(
        digits: String,
        isRussian: Boolean,
        shiftMode: String = "off",
        prevWord: String = "",
        aiWords: List<String> = emptyList(),
        learnedWords: List<String> = emptyList(),
        externalWords: List<String> = emptyList(),
        contactNames: List<String> = emptyList(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        userDictionaries: Boolean = true,
        limit: Int = 8,
        blockedWords: Set<String> = emptySet()
    ): List<T9Candidate> {
        val cleanDigits = digits.filter { it in '2'..'9' }
        if (cleanDigits.isEmpty()) return emptyList()

        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val prevLower = prevWord.trim().lowercase()
        val staticBigrams = (if (isRussian) RU_BIGRAMS else EN_BIGRAMS)[prevLower].orEmpty()
        val learnedBgMap = if (userDictionaries) learnedBigrams[prevLower].orEmpty() else emptyMap()
        val results = LinkedHashMap<String, T9Candidate>()

        fun addCandidate(rawWord: String, score: Int, isBigram: Boolean = false) {
            val formatted = if (shiftMode == "caps") {
                rawWord.uppercase()
            } else if (shiftMode == "once") {
                capitalizeFirst(rawWord)
            } else rawWord
            val key = formatted.lowercase()
            if (blocked.isNotEmpty() && blocked.contains(key)) return
            val prev = results[key]
            if (prev == null || score > prev.score) {
                results[key] = T9Candidate(formatted, score, isBigram || prev?.isBigram == true)
            }
        }

        // 1. AI words matching this T9 digit sequence
        aiWords.forEachIndexed { idx, w ->
            val trimmed = w.trim()
            if (trimmed.isNotEmpty() && !trimmed.contains(' ')) {
                val wd = wordToT9Digits(trimmed, isRussian)
                if (wd == cleanDigits) addCandidate(trimmed, 126 - idx * 3)
                else if (wd.startsWith(cleanDigits)) addCandidate(trimmed, 114 - idx * 3)
            }
        }

        // 2. Learned, External & Contact words
        if (userDictionaries) {
            for (w in learnedWords) {
                val wd = wordToT9Digits(w, isRussian)
                if (wd == cleanDigits) addCandidate(w, 120, learnedBgMap.containsKey(w.lowercase()))
                else if (wd.startsWith(cleanDigits)) addCandidate(w, 102, learnedBgMap.containsKey(w.lowercase()))
            }
            for (w in externalWords) {
                val wd = wordToT9Digits(w, isRussian)
                if (wd == cleanDigits) addCandidate(w, 112, learnedBgMap.containsKey(w.lowercase()))
                else if (wd.startsWith(cleanDigits)) addCandidate(w, 94, learnedBgMap.containsKey(w.lowercase()))
            }
        }
        for (c in contactNames) {
            val wd = wordToT9Digits(c, isRussian)
            if (wd == cleanDigits) addCandidate(c, 114)
            else if (wd.startsWith(cleanDigits)) addCandidate(c, 92)
        }

        // 3. Exact & Prefix matches from T9 Trie
        val exactIndices = index.t9Exact[cleanDigits]
        if (exactIndices != null) {
            for (wi in exactIndices) {
                val w = index.words[wi]
                val freqBonus = max(0f, 18f - wi * 0.002f).toInt()
                val bgScore = if (learnedBgMap.containsKey(w)) 22 else if (staticBigrams.contains(w)) 15 else 0
                addCandidate(w, 96 + freqBonus + bgScore, bgScore > 0)
            }
        }

        var dNode = 0
        var walkOk = true
        val walkLen = min(14, cleanDigits.length)
        for (k in 0 until walkLen) {
            val slot = cleanDigits[k] - '2'
            if (slot !in 0..7) {
                walkOk = false
                break
            }
            val next = index.t9Children[dNode * 8 + slot]
            if (next == -1) {
                walkOk = false
                break
            }
            dNode = next
        }
        if (walkOk && dNode > 0) {
            for (wi in index.t9BestWords[dNode]) {
                val w = index.words[wi]
                val isExact = w.length == cleanDigits.length
                val freqBonus = max(0f, 14f - wi * 0.002f).toInt()
                val bgScore = if (learnedBgMap.containsKey(w)) 20 else if (staticBigrams.contains(w)) 14 else 0
                val base = if (isExact) 95 else 78
                addCandidate(w, base + freqBonus + bgScore, bgScore > 0)
            }
        }

        // 4. Learned bigram candidates matching digit sequence
        for ((nw, cnt) in learnedBgMap) {
            val wd = wordToT9Digits(nw, isRussian)
            if (wd == cleanDigits) addCandidate(nw, 122 + min(12, cnt * 2), isBigram = true)
            else if (wd.startsWith(cleanDigits)) addCandidate(nw, 100 + min(10, cnt * 2), isBigram = true)
        }
        for ((idx, nw) in staticBigrams.withIndex()) {
            val wd = wordToT9Digits(nw, isRussian)
            if (wd == cleanDigits) addCandidate(nw, 114 - idx * 2, isBigram = true)
            else if (wd.startsWith(cleanDigits)) addCandidate(nw, 96 - idx * 2, isBigram = true)
        }

        return results.values
            .sortedByDescending { it.score }
            .take(limit)
    }

    fun predict(
        beforeCursor: String,
        isRussian: Boolean,
        settings: BerrySettings,
        learnedWords: List<String>,
        aiWords: List<String> = emptyList(),
        aiCorrection: String? = null,
        shiftMode: String = "off",
        externalWords: List<String> = emptyList(),
        contactNames: List<String> = emptyList(),
        policy: InputPolicy = InputPolicy(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        blockedWords: Set<String> = emptySet()
    ): PredictionResult {
        if (!policy.allowSuggestions) {
            return PredictionResult(emptyList(), emptyMap(), null)
        }
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        val (currentWord, prevWord) = extractToken(beforeCursor)
        val lower = currentWord.lowercase()
        val prevLower = prevWord.lowercase()
        val activeLearned = if (settings.userDictionaries && policy.allowUserDictionary) {
            learnedWords.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeExternal = if (settings.userDictionaries && policy.allowUserDictionary) {
            externalWords.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeContacts = if (settings.suggestContactNames && policy.allowUserDictionary) {
            contactNames.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeBgMap = if (settings.userDictionaries && policy.allowUserDictionary) {
            learnedBigrams[prevLower].orEmpty()
        } else emptyMap()
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val lexicon = index.words
        val bigrams = if (isRussian) RU_BIGRAMS else EN_BIGRAMS

        val rawAiFix = if (policy.allowAi) aiCorrection?.takeIf { it.isNotBlank() && !blocked.contains(it.trim().lowercase()) } else null
        val autocorrect = if (!policy.allowAutocorrect) {
            null
        } else if (rawAiFix != null) {
            matchCase(currentWord, rawAiFix, shiftMode)
        } else if (settings.autoCorrect && currentWord.length >= 2) {
            correctTypo(currentWord, isRussian, activeLearned, activeContacts, shiftMode, activeExternal, blocked)
        } else null

        val list = mutableListOf<PredictionCandidate>()
        fun add(word: String, score: Int, isAuto: Boolean = false, isEmoji: Boolean = false) {
            if (word.isBlank()) return
            if (!isEmoji && blocked.isNotEmpty() && blocked.contains(word.trim().lowercase())) return
            if (list.any { it.word.equals(word, ignoreCase = true) }) return
            list.add(PredictionCandidate(word, score, isAuto, isEmoji))
        }

        if (autocorrect != null) {
            add(autocorrect, 115, isAuto = true)
        }

        if (policy.allowAi) {
            aiWords.forEachIndexed { idx, w ->
                if (w.isNotBlank()) add(matchCase(currentWord, w.trim(), shiftMode), 108 - idx * 3)
            }
        }

        if (lower.isEmpty()) {
            if (activeBgMap.isNotEmpty()) {
                activeBgMap.entries.sortedByDescending { it.value }.take(4).forEachIndexed { idx, (w, _) ->
                    add(matchCase("", w, shiftMode), 103 - idx * 3)
                }
            }
            val next = bigrams[prevLower].orEmpty()
            next.forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 95 - idx * 5) }
            activeLearned.take(3).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 80 - idx * 3) }
            activeExternal.take(2).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 76 - idx * 2) }
            lexicon.take(8).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 60 - idx * 2) }
        } else {
            activeLearned.filter { it.lowercase().startsWith(lower) && it.lowercase() != lower }
                .forEach { add(matchCase(currentWord, it, shiftMode), 96) }
            var extMatched = 0
            for (w in activeExternal) {
                val wl = w.lowercase()
                if (wl.startsWith(lower) && wl != lower) {
                    add(matchCase(currentWord, w, shiftMode), 92 - extMatched)
                    extMatched++
                    if (extMatched >= 10) break
                }
            }
            activeContacts.filter { it.lowercase().startsWith(lower) && it.lowercase() != lower }
                .forEach {
                    val formatted = if (shiftMode == "caps") it.uppercase() else it
                    add(formatted, 90)
                }
            var matched = 0
            for (w in lexicon) {
                if (w.startsWith(lower) && w != lower) {
                    val bgBoost = if (activeBgMap.containsKey(w)) 12 else 0
                    add(matchCase(currentWord, w, shiftMode), 86 - matched * 2 + bgBoost)
                    matched++
                    if (matched >= 10) break
                }
            }
            if (settings.xt9Enabled && lower.length >= 2) {
                val sloppy = predictXt9Sloppy(
                    prefix = lower,
                    isRussian = isRussian,
                    index = index,
                    learned = activeLearned,
                    externalWords = activeExternal,
                    contacts = activeContacts,
                    bigramBoosts = activeBgMap,
                    limit = 6
                )
                sloppy.forEachIndexed { idx, (w, sc) ->
                    if (!w.equals(lower, ignoreCase = true)) {
                        val boosted = if (matched == 0 && idx == 0) max(sc, 104) else sc
                        add(matchCase(currentWord, w, shiftMode), boosted)
                    }
                }
            }
        }

        val strip = list.sortedByDescending { it.score }.take(4).toMutableList()
        if (settings.emojiPrediction && policy.allowEmojiPrediction) {
            val key = lower.ifEmpty { prevLower }
            val emojis = EMOJI_KEYWORDS[key]
            if (!emojis.isNullOrEmpty()) {
                val pos = min(2, strip.size)
                strip.add(pos, PredictionCandidate(emojis[0], 99, isEmoji = true))
                if (strip.size > 4) strip.removeAt(strip.lastIndex)
            }
        }

        val flickMap = mutableMapOf<String, String>()
        for (cand in list.sortedByDescending { it.score }) {
            if (flickMap.size >= 3) break
            if (cand.isEmoji) continue
            val wl = cand.word.lowercase()
            if (wl == lower) continue
            val ch = if (lower.isEmpty()) wl.firstOrNull()
            else if (wl.startsWith(lower) && wl.length > lower.length) wl[lower.length]
            else wl[min(lower.length, wl.length - 1)]
            val keyId = if (ch == 'ё') "е" else ch?.toString()
            if (keyId != null && Regex("^[a-zа-я]$").matches(keyId) && !flickMap.containsKey(keyId)) {
                flickMap[keyId] = cand.word
            }
        }

        return PredictionResult(strip, flickMap, autocorrect)
    }

    private fun convertWrongLayout(word: String, toRussian: Boolean): String {
        val map = if (toRussian) EN_TO_RU else RU_TO_EN
        val sb = StringBuilder()
        for (c in word) {
            val mapped = map[c] ?: return ""
            sb.append(mapped)
        }
        return sb.toString()
    }

    private fun capitalizeFirst(word: String): String {
        if (word.isEmpty()) return word
        return word.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
    }

    private fun matchCase(template: String, replacement: String, shiftMode: String = "off"): String {
        if (replacement.isEmpty()) return replacement
        if (shiftMode == "caps") return replacement.uppercase()
        if (template.isEmpty()) {
            return if (shiftMode == "once") capitalizeFirst(replacement) else replacement
        }
        val letters = template.filter { it.isLetter() }
        if (letters.length > 1 && letters.all { it.isUpperCase() }) {
            return replacement.uppercase()
        }
        return if (template.first().isUpperCase()) {
            capitalizeFirst(replacement)
        } else {
            replacement
        }
    }

    fun applyVoiceCommands(rawText: String, isRussian: Boolean): String {
        var out = rawText.replace("\\r\\n", "\\n").trim()
        if (out.isEmpty()) return ""
        val rules = if (isRussian) {
            listOf(
                Regex("(^|[\\\\s,«\\"(\\\\n])вопросительный\\\\s+знак(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\\\s,«\\"(\\\\n])восклицательный\\\\s+знак(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1!",
                Regex("(^|[\\\\s,«\\"(\\\\n])точка\\\\s+с\\\\s+запятой(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1;",
                Regex("(^|[\\\\s,«\\"(\\\\n])новая\\\\s+строка(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])новый\\\\s+абзац(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])запятая(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1,",
                Regex("(^|[\\\\s,«\\"(\\\\n])точка(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\\\s,«\\"(\\\\n])вопрос(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\\\s,«\\"(\\\\n])двоеточие(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1:",
                Regex("(^|[\\\\s,«\\"(\\\\n])тире(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1 — ",
                Regex("(^|[\\\\s,«\\"(\\\\n])многоточие(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1...",
                Regex("(^|[\\\\s,«\\"(\\\\n])абзац(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n"
            )
        } else {
            listOf(
                Regex("(^|[\\\\s,«\\"(\\\\n])question\\\\s+mark(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\\\s,«\\"(\\\\n])exclamation\\\\s+(?:mark|point)(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1!",
                Regex("(^|[\\\\s,«\\"(\\\\n])full\\\\s+stop(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\\\s,«\\"(\\\\n])new\\\\s+line(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])new\\\\s+paragraph(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1\\n",
                Regex("(^|[\\\\s,«\\"(\\\\n])comma(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1,",
                Regex("(^|[\\\\s,«\\"(\\\\n])period(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\\\s,«\\"(\\\\n])colon(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1:",
                Regex("(^|[\\\\s,«\\"(\\\\n])semicolon(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1;",
                Regex("(^|[\\\\s,«\\"(\\\\n])dash(?=$|[\\\\s.,!?;:»\\")\\\\n])", RegexOption.IGNORE_CASE) to "$1 — "
            )
        }
        for ((regex, repl) in rules) {
            out = regex.replace(out, repl)
        }
        out = out.replace(Regex("[ \\\\t]+([.,!?;:…])"), "$1")
        out = out.replace(Regex("([.,!?;:])(?=[A-Za-zА-Яа-яЁё0-9])"), "$1 ")
        out = out.replace(Regex("[ \\\\t]*\\\\n[ \\\\t]*"), "\\n")
        out = out.replace(Regex("[ \\\\t]{2,}"), " ").trim()
        return Regex("(^|[.!?…]\\\\s+|\\\\n\\\\s*)([a-zа-яё])", RegexOption.IGNORE_CASE).replace(out) { m ->
            m.groupValues[1] + m.groupValues[2].uppercase()
        }
    }

    fun buildVoiceInsertion(
        beforeCursor: String,
        afterCursor: String,
        dictatedText: String
    ): VoiceInsertionDelta {
        var clean = dictatedText.trim()
        if (clean.isEmpty()) return VoiceInsertionDelta("", beforeCursor)

        val shouldCap = beforeCursor.trim().isEmpty() ||
            Regex("[.!?…]\\\\s*$").containsMatchIn(beforeCursor) ||
            Regex("\\\\n\\\\s*$").containsMatchIn(beforeCursor)
        if (shouldCap) {
            val idx = clean.indexOfFirst { it.isLetter() }
            if (idx >= 0) {
                val ch = clean[idx]
                val up = if (ch.isLowerCase()) ch.titlecase() else ch.toString()
                clean = clean.substring(0, idx) + up + clean.substring(idx + 1)
            }
        }

        val startsWithPunct = clean.firstOrNull()?.let { it in ".,!?;:…)]»\\"\\n" || it == '\\'' } == true
        val needsLeadingSpace = beforeCursor.isNotEmpty() &&
            beforeCursor.lastOrNull()?.let { !(it.isWhitespace() || it in "([«\\"" || it == '\\'') } == true &&
            !startsWithPunct
        val needsTrailingSpace = !clean.endsWith("\\n") &&
            (afterCursor.isEmpty() || afterCursor.firstOrNull()?.let { !(it.isWhitespace() || it in ".,!?;:") } == true)

        val commit = buildString {
            if (needsLeadingSpace) append(' ')
            append(clean)
            if (needsTrailingSpace) append(' ')
        }
        return VoiceInsertionDelta(commit, beforeCursor + commit)
    }

    fun encodePcm16MonoToWav(pcmBytes: ByteArray, sampleRate: Int = 16000): ByteArray {
        val totalDataLen = pcmBytes.size + 36
        val byteRate = sampleRate * 2
        val out = ByteArrayOutputStream(44 + pcmBytes.size)
        fun writeIntLE(v: Int) {
            out.write(v and 0xff)
            out.write((v shr 8) and 0xff)
            out.write((v shr 16) and 0xff)
            out.write((v shr 24) and 0xff)
        }
        fun writeShortLE(v: Int) {
            out.write(v and 0xff)
            out.write((v shr 8) and 0xff)
        }
        out.write("RIFF".toByteArray(Charsets.US_ASCII))
        writeIntLE(totalDataLen)
        out.write("WAVEfmt ".toByteArray(Charsets.US_ASCII))
        writeIntLE(16) // PCM chunk size
        writeShortLE(1) // AudioFormat = PCM
        writeShortLE(1) // Mono
        writeIntLE(sampleRate)
        writeIntLE(byteRate)
        writeShortLE(2) // BlockAlign
        writeShortLE(16) // BitsPerSample
        out.write("data".toByteArray(Charsets.US_ASCII))
        writeIntLE(pcmBytes.size)
        out.write(pcmBytes)
        return out.toByteArray()
    }

    private val dpScratch = ThreadLocal.withInitial { IntArray(32 * 32) }

    private fun editDistance(a: String, b: String): Int {
        val m = a.length
        val n = b.length
        val stride = max(m, n) + 1
        val dp = if (stride <= 32) dpScratch.get()!! else IntArray(stride * stride)
        for (i in 0..m) dp[i * stride] = i
        for (j in 0..n) dp[j] = j
        for (i in 1..m) {
            val ca = a[i - 1]
            val row = i * stride
            val prev = (i - 1) * stride
            val prev2 = (i - 2) * stride
            for (j in 1..n) {
                val cb = b[j - 1]
                val cost = if (ca == cb) 0 else 1
                var best = minOf(dp[prev + j] + 1, dp[row + j - 1] + 1, dp[prev + j - 1] + cost)
                if (i > 1 && j > 1 && ca == b[j - 2] && a[i - 2] == cb) {
                    best = min(best, dp[prev2 + j - 2] + 1)
                }
                dp[row + j] = best
            }
        }
        return dp[m * stride + n]
    }

    // ---- Glide Typing (continuous swipe word decoder over XT9 lexicon) ----
    private fun glidePathLength(pts: List<Pair<Float, Float>>): Float {
        var len = 0f
        for (i in 1 until pts.size) {
            len += hypot(pts[i].first - pts[i - 1].first, pts[i].second - pts[i - 1].second)
        }
        return len
    }

    private fun resampleGlidePolyline(
        pts: List<Pair<Float, Float>>,
        count: Int = 24
    ): List<Pair<Float, Float>> {
        if (pts.isEmpty()) return emptyList()
        if (pts.size == 1 || count <= 1) {
            return List(max(1, count)) { pts[0] }
        }
        val total = glidePathLength(pts)
        if (total < 1e-4f) {
            return List(count) { pts[0] }
        }
        val step = total / (count - 1).toFloat()
        val out = ArrayList<Pair<Float, Float>>(count)
        out.add(pts[0])
        var acc = 0f
        var prevX = pts[0].first
        var prevY = pts[0].second
        var idx = 1
        while (idx < pts.size && out.size < count) {
            val curX = pts[idx].first
            val curY = pts[idx].second
            val seg = hypot(curX - prevX, curY - prevY)
            if (seg < 1e-5f) {
                idx++
                continue
            }
            if (acc + seg >= step) {
                val t = (step - acc) / seg
                val nx = prevX + (curX - prevX) * t
                val ny = prevY + (curY - prevY) * t
                out.add(nx to ny)
                prevX = nx
                prevY = ny
                acc = 0f
            } else {
                acc += seg
                prevX = curX
                prevY = curY
                idx++
            }
        }
        val last = pts.last()
        while (out.size < count) out.add(last)
        return out
    }

    private fun minDistToGlidePolyline(px: Float, py: Float, pts: List<Pair<Float, Float>>): Float {
        if (pts.isEmpty()) return Float.MAX_VALUE
        if (pts.size == 1) return hypot(px - pts[0].first, py - pts[0].second)
        var best = Float.MAX_VALUE
        for (i in 1 until pts.size) {
            val ax = pts[i - 1].first
            val ay = pts[i - 1].second
            val bx = pts[i].first
            val by = pts[i].second
            val dx = bx - ax
            val dy = by - ay
            val lenSq = dx * dx + dy * dy
            val d = if (lenSq < 1e-6f) {
                hypot(px - ax, py - ay)
            } else {
                val t = (((px - ax) * dx + (py - ay) * dy) / lenSq).coerceIn(0f, 1f)
                hypot(px - (ax + t * dx), py - (ay + t * dy))
            }
            if (d < best) best = d
        }
        return best
    }

    private fun collapseConsecutiveChars(word: String): List<Char> {
        val out = ArrayList<Char>(word.length)
        for (ch in word) {
            if (out.isEmpty() || out.last() != ch) out.add(ch)
        }
        return out
    }

    fun decodeGlide(
        points: List<Pair<Float, Float>>,
        keyCenters: Map<Char, Pair<Float, Float>>,
        isRussian: Boolean,
        prevWord: String = "",
        learnedWords: List<String> = emptyList(),
        externalWords: List<String> = emptyList(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        maxResults: Int = 4,
        blockedWords: Set<String> = emptySet()
    ): List<String> {
        if (points.size < 2 || keyCenters.size < 2) return emptyList()
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()

        // Estimate average nearest-neighbor spacing between rendered key centers
        var spacingSum = 0f
        var spacingCnt = 0
        val centerList = keyCenters.values.toList()
        for (i in centerList.indices) {
            var minD = Float.MAX_VALUE
            val a = centerList[i]
            for (j in centerList.indices) {
                if (i == j) continue
                val b = centerList[j]
                val d = hypot(a.first - b.first, a.second - b.second)
                if (d > 4f && d < minD) minD = d
            }
            if (minD < Float.MAX_VALUE) {
                spacingSum += minD
                spacingCnt++
            }
        }
        val unit = if (spacingCnt > 0) spacingSum / spacingCnt else 1f
        if (unit < 1e-3f) return emptyList()

        val normCenters = HashMap<Char, Pair<Float, Float>>(keyCenters.size + 2)
        for ((ch, pos) in keyCenters) {
            normCenters[ch.lowercaseChar()] = (pos.first / unit) to (pos.second / unit)
        }
        if (isRussian && !normCenters.containsKey('ё') && normCenters.containsKey('е')) {
            normCenters['ё'] = normCenters['е']!!
        }

        val normPts = points.map { (it.first / unit) to (it.second / unit) }
        val pathLen = glidePathLength(normPts)
        if (pathLen < 0.7f) return emptyList()

        val startPt = normPts.first()
        val endPt = normPts.last()
        val startHits = normCenters.entries
            .map { it.key to hypot(it.value.first - startPt.first, it.value.second - startPt.second) }
            .filter { it.second <= 1.05f }
            .sortedBy { it.second }
            .take(2)
        if (startHits.isEmpty()) return emptyList()

        val userResampled = resampleGlidePolyline(normPts, 24)
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val totalLex = max(1, index.words.size).toFloat()

        val prevNorm = prevWord.lowercase().trim()
        val bigramSet = HashSet<String>()
        if (prevNorm.isNotEmpty()) {
            val staticBigrams = if (isRussian) RU_BIGRAMS else EN_BIGRAMS
            staticBigrams[prevNorm]?.forEach { bigramSet.add(it.lowercase()) }
            learnedBigrams[prevNorm]?.entries
                ?.sortedByDescending { it.value }
                ?.take(6)
                ?.forEach { bigramSet.add(it.key.lowercase()) }
        }

        val learnedSet = learnedWords.map { it.lowercase().trim() }.toHashSet()
        val startChars = startHits.map { it.first }.toHashSet()
        val seen = HashSet<String>(1024)
        val candidates = ArrayList<Pair<String, Float>>(24)

        fun evalWord(rawWord: String, isLearned: Boolean, isExternal: Boolean) {
            val w = rawWord.lowercase().trim()
            if (w.length < 2 || blocked.contains(w) || !seen.add(w)) return
            val firstPos = normCenters[w[0]] ?: return
            val lastPos = normCenters[w[w.length - 1]] ?: return
            val startDist = hypot(firstPos.first - startPt.first, firstPos.second - startPt.second)
            val endDist = hypot(lastPos.first - endPt.first, lastPos.second - endPt.second)
            if (startDist > 1.15f || endDist > 1.35f) return

            val uniq = collapseConsecutiveChars(w)
            val idealPts = ArrayList<Pair<Float, Float>>(uniq.size)
            for (c in uniq) {
                val p = normCenters[c] ?: return
                idealPts.add(p)
            }
            val idealLen = glidePathLength(idealPts)
            if (idealLen > 0.5f && pathLen > 0.8f) {
                val ratio = idealLen / pathLen
                if (ratio < 0.35f || ratio > 2.4f) return
            }
            val idealResampled = resampleGlidePolyline(idealPts, 24)
            var shapeSum = 0f
            for (k in 0 until 24) {
                shapeSum += hypot(
                    userResampled[k].first - idealResampled[k].first,
                    userResampled[k].second - idealResampled[k].second
                )
            }
            val shapeCost = shapeSum / 24f

            var missingPenalty = 0f
            if (idealPts.size >= 3) {
                for (j in 1 until idealPts.size - 1) {
                    val d = minDistToGlidePolyline(idealPts[j].first, idealPts[j].second, userResampled)
                    if (d > 1.05f) missingPenalty += (d - 1.05f) * 0.45f
                }
            }
            val lenPenalty = if (pathLen > 0.5f) {
                abs(ln(max(0.4f, idealLen) / pathLen)) * 0.14f
            } else 0f

            val rank = index.wordFreq[w] ?: index.words.size
            val freqBonus = when {
                isLearned -> 0.18f
                isExternal -> 0.10f
                else -> (1f - (rank.toFloat() / totalLex).coerceIn(0f, 1f)) * 0.18f
            }
            val bigramBonus = if (bigramSet.contains(w)) 0.22f else 0f

            val totalCost = shapeCost + startDist * 0.45f + endDist * 0.55f +
                missingPenalty + lenPenalty - freqBonus - bigramBonus
            if (totalCost <= 1.45f) {
                candidates.add(w to totalCost)
            }
        }

        for (w in learnedWords) {
            val lw = w.lowercase().trim()
            if (lw.length >= 2 && startChars.contains(lw[0])) evalWord(lw, isLearned = true, isExternal = false)
        }
        for (w in externalWords) {
            val lw = w.lowercase().trim()
            if (lw.length >= 2 && startChars.contains(lw[0])) {
                evalWord(lw, isLearned = learnedSet.contains(lw), isExternal = true)
            }
        }
        for ((ch, _) in startHits) {
            val bucket = index.byFirstChar[ch] ?: continue
            for (w in bucket) {
                evalWord(w, isLearned = learnedSet.contains(w), isExternal = false)
            }
        }

        return candidates.sortedBy { it.second }.take(maxResults).map { it.first }
    }

    fun detectTranslateLanguage(text: String): String {
        val cyr = Regex("[А-Яа-яЁё]").findAll(text).count()
        val lat = Regex("[A-Za-z]").findAll(text).count()
        return if (cyr >= lat && cyr > 0) "ru" else "en"
    }

    fun resolveTranslatePair(text: String, source: String): Pair<String, String> {
        return when (source) {
            "ru" -> "ru" to "en"
            "en" -> "en" to "ru"
            else -> {
                val detected = detectTranslateLanguage(text)
                if (detected == "ru") "ru" to "en" else "en" to "ru"
            }
        }
    }

    fun parseReleaseNotes(rawBody: String, maxItems: Int = 8): List<String> {
        if (rawBody.isBlank()) return emptyList()
        val result = mutableListOf<String>()
        val seen = mutableSetOf<String>()
        val cleanHtml = rawBody.replace(Regex("<!--[\\\\s\\\\S]*?-->"), "")
        for (rawLine in cleanHtml.split('\\n')) {
            if (result.size >= maxItems) break
            var line = rawLine.trim()
            if (line.isEmpty()) continue
            if (Regex("^#{1,6}\\\\s+").containsMatchIn(line)) continue
            if (Regex("^(-{3,}|\\\\*{3,}|_{3,})$").matches(line)) continue
            if (Regex("^(full changelog|sha256|checksums?)[:\\\\s]", RegexOption.IGNORE_CASE).containsMatchIn(line)) continue
            if (line.startsWith(">")) continue
            line = line
                .replace(Regex("^[-*+•]\\\\s+"), "")
                .replace(Regex("^\\\\d+[.)]\\\\s+"), "")
                .replace(Regex("\\\\[([^\\\\]]+)]\\\\([^)]+\\\\)"), "$1")
                .replace(Regex("[*_\`~]+"), "")
                .replace(Regex("\\\\s+"), " ")
                .trim()
            if (line.length < 4) continue
            val key = line.lowercase()
            if (seen.add(key)) {
                result.add(if (line.length > 160) line.take(157).trimEnd() + "…" else line)
            }
        }
        return result
    }

    fun ruPlural(n: Int, one: String, few: String, many: String): String {
        val abs = kotlin.math.abs(n)
        val mod100 = abs % 100
        val mod10 = abs % 10
        if (mod100 in 11..19) return many
        if (mod10 == 1) return one
        if (mod10 in 2..4) return few
        return many
    }

    fun formatBackupDiffSummary(
        metrics: List<BackupDiffMetric>,
        changedSettingsCount: Int,
        isMerge: Boolean
    ): String {
        val byKey = metrics.associateBy { it.key }
        val parts = mutableListOf<String>()
        fun pushDelta(key: String, one: String, few: String, many: String) {
            val m = byKey[key] ?: return
            when {
                m.added > 0 -> parts.add("+\${m.added} \${ruPlural(m.added, one, few, many)}")
                m.updated > 0 -> parts.add("~\${m.updated} \${ruPlural(m.updated, one, few, many)}")
                !isMerge && m.removed > 0 -> parts.add("−\${m.removed} \${ruPlural(m.removed, one, few, many)}")
            }
        }
        pushDelta("learnedWords", "слово", "слова", "слов")
        pushDelta("pinnedClipboard", "шаблон", "шаблона", "шаблонов")
        pushDelta("textShortcuts", "сокращение", "сокращения", "сокращений")
        pushDelta("bigrams", "биграмма", "биграммы", "биграмм")
        pushDelta("externalDictionaries", "словарь", "словаря", "словарей")
        pushDelta("quickPhrases", "фраза", "фразы", "фраз")
        pushDelta("blockedWords", "скрытое слово", "скрытых слова", "скрытых слов")
        if (changedSettingsCount > 0) {
            parts.add("\$changedSettingsCount \${ruPlural(changedSettingsCount, "настройка", "настройки", "настроек")}")
        }
        return if (parts.isNotEmpty()) parts.joinToString(", ") else "Без изменений"
    }

    const val AI_DEBOUNCE_AFTER_BOUNDARY_MS = 550L
    const val AI_DEBOUNCE_INITIAL_CONTEXT_MS = 650L
    const val AI_DEBOUNCE_WORD_PAUSE_MS = 1400L
    const val AI_MIN_WORD_LENGTH_FOR_PAUSE = 3
    const val AI_COOLDOWN_BASE_MS = 15_000L
    const val AI_COOLDOWN_MAX_MS = 60_000L

    private val AI_NUMERIC_ONLY_CHARS = "0123456789.,:;!?@#\$%^&*()-+=/\\\\[]{}<>\\"'«»—–• \\t\\n".toSet()
    private val AI_BOUNDARY_PUNCT_CHARS = ".!?,;:)}]»\\"'\\n".toSet()

    fun buildAiContextKey(
        isRussian: Boolean,
        tone: String,
        beforeCursor: String,
        currentWord: String
    ): String {
        val normBefore = beforeCursor.replace(Regex("[ \\t]+"), " ").takeLast(240)
        val normWord = currentWord.trim().lowercase().take(48)
        val lang = if (isRussian) "ru" else "en"
        return "\$lang|\$tone|\$normWord|\$normBefore"
    }

    fun evaluateAiPredictionGate(
        aiEnabled: Boolean,
        allowAi: Boolean,
        beforeCursor: String,
        currentWord: String,
        isT9Layout: Boolean,
        t9InputMode: String,
        hasActiveT9Session: Boolean,
        hasActiveMultitap: Boolean,
        cooldownUntilMs: Long = 0L,
        nowMs: Long = 0L
    ): AiGateDecision {
        if (!aiEnabled || !allowAi) return AiGateDecision(false, 0L, "disabled")
        if (cooldownUntilMs > nowMs) return AiGateDecision(false, 0L, "cooldown")

        if (isT9Layout) {
            if (t9InputMode == "numpad") return AiGateDecision(false, 0L, "t9_numpad")
            if (hasActiveT9Session) return AiGateDecision(false, 0L, "t9_composing")
            if (hasActiveMultitap) return AiGateDecision(false, 0L, "multitap_composing")
        }

        val trimmed = beforeCursor.trim()
        if (trimmed.isEmpty()) return AiGateDecision(false, 0L, "empty_no_context")

        if (beforeCursor.endsWith(' ') || beforeCursor.endsWith('\\t') || beforeCursor.endsWith('\\n')) {
            return AiGateDecision(true, AI_DEBOUNCE_AFTER_BOUNDARY_MS, "after_space")
        }
        if (trimmed.last() in AI_BOUNDARY_PUNCT_CHARS) {
            return AiGateDecision(true, AI_DEBOUNCE_AFTER_BOUNDARY_MS, "after_punctuation")
        }

        val word = currentWord.trim()
        if (word.isNotEmpty() && word.all { it in AI_NUMERIC_ONLY_CHARS }) {
            return AiGateDecision(false, 0L, "numeric_token")
        }
        if (word.length < AI_MIN_WORD_LENGTH_FOR_PAUSE) {
            return AiGateDecision(false, 0L, "mid_word")
        }
        if (isT9Layout) {
            return AiGateDecision(false, 0L, "mid_word")
        }
        return AiGateDecision(true, AI_DEBOUNCE_WORD_PAUSE_MS, "word_pause")
    }

    fun computeRateLimitCooldownMs(consecutive429s: Int): Long {
        val step = (consecutive429s - 1).coerceIn(0, 4)
        var mult = 1L
        repeat(step) { mult *= 2L }
        return (AI_COOLDOWN_BASE_MS * mult).coerceAtMost(AI_COOLDOWN_MAX_MS)
    }

    const val DEFAULT_GEMINI_MODEL = "gemini-helium"
    private val GEMINI_FALLBACK_ORDER = listOf("gemini-helium", "gemini-3.5-flash-lite", "gemini-4-hydrogen")

    fun normalizeGeminiModelId(raw: String?): String = when (raw?.trim()) {
        "gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen" -> raw.trim()
        "gemini-2.5-flash-lite" -> "gemini-3.5-flash-lite"
        "gemini-2.5-flash" -> DEFAULT_GEMINI_MODEL
        else -> DEFAULT_GEMINI_MODEL
    }

    fun getGeminiModelShortLabel(modelId: String): String = when (normalizeGeminiModelId(modelId)) {
        "gemini-3.5-flash-lite" -> "Flash-Lite"
        "gemini-4-hydrogen" -> "Hydrogen"
        else -> "Helium"
    }

    fun buildGeminiModelChain(primary: String?, autoFallback: Boolean): List<String> {
        val safePrimary = normalizeGeminiModelId(primary)
        if (!autoFallback) return listOf(safePrimary)
        return listOf(safePrimary) + GEMINI_FALLBACK_ORDER.filter { it != safePrimary }
    }

    fun formatGeminiModelChainLabel(primary: String?, autoFallback: Boolean): String =
        buildGeminiModelChain(primary, autoFallback).joinToString(" → ") { getGeminiModelShortLabel(it) }

    fun isFallbackableGeminiError(httpCode: Int, message: String?): Boolean {
        if (httpCode == 429 || httpCode == 404 || httpCode == 503) return true
        if (message.isNullOrBlank()) return false
        return message.contains("429") ||
            message.contains("404") ||
            message.contains("503") ||
            message.contains("RESOURCE_EXHAUSTED", ignoreCase = true) ||
            message.contains("NOT_FOUND", ignoreCase = true) ||
            message.contains("UNAVAILABLE", ignoreCase = true) ||
            message.contains("quota", ignoreCase = true)
    }

    fun normalizeTranslatorPriority(raw: String?): String = when (raw) {
        "online_first", "offline_first", "ai_first" -> raw
        else -> "ai_first"
    }

    fun getTranslatorProviderLabel(provider: String): String = when (provider) {
        "ai" -> "Gemini"
        "google_web" -> "Google"
        "mlkit" -> "ML Kit"
        else -> provider
    }

    fun buildTranslatorChain(
        settings: BerrySettings,
        aiAllowed: Boolean,
        hasGeminiKey: Boolean
    ): List<String> {
        if (!settings.translatorEnabled) return emptyList()
        val ordered = when (normalizeTranslatorPriority(settings.translatorPriority)) {
            "online_first" -> listOf("google_web", "ai", "mlkit")
            "offline_first" -> listOf("mlkit", "google_web", "ai")
            else -> listOf("ai", "google_web", "mlkit")
        }
        val out = mutableListOf<String>()
        for (id in ordered) {
            when (id) {
                "ai" -> if (settings.translatorAiEnabled && aiAllowed && hasGeminiKey) out.add("ai")
                "google_web" -> if (settings.translatorGoogleWebEnabled) out.add("google_web")
                "mlkit" -> if (settings.translatorMlKitEnabled) out.add("mlkit")
            }
        }
        return out
    }

    fun formatTranslatorChainLabel(chain: List<String>): String =
        if (chain.isEmpty()) "Нет активных движков"
        else chain.joinToString(" → ") { getTranslatorProviderLabel(it) }

    fun parseGoogleTranslateResponse(rawJson: String): String? {
        return runCatching {
            val root = JSONArray(rawJson)
            val sentences = root.optJSONArray(0) ?: return@runCatching null
            val sb = StringBuilder()
            for (i in 0 until sentences.length()) {
                val seg = sentences.optJSONArray(i) ?: continue
                val piece = seg.optString(0, "")
                if (piece.isNotEmpty()) sb.append(piece)
            }
            sb.toString().trim().ifEmpty { null }
        }.getOrNull()
    }

    fun buildGoogleTranslateWebUrl(text: String, source: String, target: String): String {
        val encoded = java.net.URLEncoder.encode(text.trim().take(800), "UTF-8")
        return "https://translate.google.com/?sl=\$source&tl=\$target&text=\$encoded&op=translate"
    }

    const val API_KEY_ENVELOPE_PREFIX = "enc:v1:"
    private const val API_KEY_GCM_IV_BYTES = 12
    private const val API_KEY_GCM_MIN_CT_BYTES = 16 // 128-bit GCM auth tag

    fun encodeApiKeyEnvelope(iv: ByteArray, ciphertext: ByteArray): String {
        require(iv.size == API_KEY_GCM_IV_BYTES) { "Invalid IV length" }
        require(ciphertext.size >= API_KEY_GCM_MIN_CT_BYTES) { "Invalid ciphertext length" }
        val encoder = java.util.Base64.getEncoder()
        return API_KEY_ENVELOPE_PREFIX +
            encoder.encodeToString(iv) +
            ":" +
            encoder.encodeToString(ciphertext)
    }

    fun parseApiKeyEnvelope(raw: String?): Pair<ByteArray, ByteArray>? {
        if (raw.isNullOrBlank() || !raw.startsWith(API_KEY_ENVELOPE_PREFIX)) return null
        val body = raw.removePrefix(API_KEY_ENVELOPE_PREFIX)
        val sep = body.indexOf(':')
        if (sep <= 0 || sep >= body.lastIndex || body.indexOf(':', sep + 1) != -1) return null
        val ivPart = body.substring(0, sep)
        val ctPart = body.substring(sep + 1)
        return runCatching {
            val decoder = java.util.Base64.getDecoder()
            val iv = decoder.decode(ivPart)
            val ct = decoder.decode(ctPart)
            if (iv.size != API_KEY_GCM_IV_BYTES || ct.size < API_KEY_GCM_MIN_CT_BYTES) null
            else iv to ct
        }.getOrNull()
    }

    fun isEncryptedApiKeyEnvelope(raw: String?): Boolean = parseApiKeyEnvelope(raw) != null

    fun shouldMigratePlaintextApiKey(encryptedRaw: String?, legacyPlainRaw: String?): Boolean {
        val hasValidEnc = !encryptedRaw.isNullOrBlank() && isEncryptedApiKeyEnvelope(encryptedRaw)
        return !hasValidEnc && !legacyPlainRaw.isNullOrBlank()
    }

    const val DEFAULT_CLIPBOARD_TTL_HOURS = 24
    private const val MS_PER_HOUR = 3_600_000L
    val CLIPBOARD_TTL_HOURS_OPTIONS = listOf(1, 6, 24, 168, 0)

    private val PURE_CARD_CHARS_RE = Regex("^\\\\d[\\\\d\\\\s\\\\-\\\\u00A0]{11,30}\\\\d$")
    private val CARD_CANDIDATE_RE = Regex("(?<![+\\\\d])(?:\\\\d[\\\\s\\\\-\\\\u00A0]?){12,18}\\\\d(?!\\\\d)")
    private val BARE_OTP_RE = Regex("^\\\\d{4,8}$")
    private val SPACED_OTP_RE = Regex("^\\\\d{3}[\\\\s\\\\-\\\\u00A0]\\\\d{3}$")
    private val OTP_KEYWORD_RE = Regex(
        "(?:^|[^\\\\p{L}\\\\d])(?:код|парол[ья]|otp|2fa|sms|pin|пин|подтвержд\\\\p{L}*|никому не сообщ\\\\p{L}*|verification code|security code|auth code|one[- ]time|do not share)(?:$|[^\\\\p{L}\\\\d])",
        RegexOption.IGNORE_CASE
    )
    private val OTP_TOKEN_RE = Regex("(?<![+\\\\d])(?:\\\\d{3}[\\\\s\\\\-\\\\u00A0]\\\\d{3}|\\\\d{4,8})(?!\\\\d)")

    fun normalizeClipboardTtlHours(raw: Int): Int =
        if (raw in CLIPBOARD_TTL_HOURS_OPTIONS) raw else DEFAULT_CLIPBOARD_TTL_HOURS

    fun formatClipboardTtlLabel(hours: Int): String = when (normalizeClipboardTtlHours(hours)) {
        1 -> "1 ч"
        6 -> "6 ч"
        24 -> "24 ч"
        168 -> "7 дн"
        0 -> "Выкл"
        else -> "24 ч"
    }

    fun pruneExpiredClipboardEntries(
        entries: List<ClipboardEntry>,
        ttlHours: Int,
        nowMs: Long
    ): List<ClipboardEntry> {
        val safeTtl = normalizeClipboardTtlHours(ttlHours)
        if (safeTtl <= 0) return entries
        val cutoff = nowMs - safeTtl.toLong() * MS_PER_HOUR
        val filtered = entries.filter { entry ->
            if (entry.pinned) true
            else if (entry.updatedAt <= 0L) true
            else entry.updatedAt >= cutoff
        }
        return if (filtered.size == entries.size) entries else filtered
    }

    fun isValidLuhn(digits: String): Boolean {
        if (digits.length !in 13..19) return false
        var sum = 0
        var alt = false
        for (i in digits.length - 1 downTo 0) {
            val ch = digits[i]
            if (ch !in '0'..'9') return false
            var n = ch - '0'
            if (alt) {
                n *= 2
                if (n > 9) n -= 9
            }
            sum += n
            alt = !alt
        }
        return sum % 10 == 0
    }

    fun isLikelyCardNumber(raw: String): Boolean {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.length > 64) return false
        if (PURE_CARD_CHARS_RE.matches(clean)) {
            val digits = clean.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return true
        }
        for (match in CARD_CANDIDATE_RE.findAll(clean)) {
            val digits = match.value.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return true
        }
        return false
    }

    fun isLikelyOtpCode(raw: String): Boolean {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.length > 80) return false
        if (BARE_OTP_RE.matches(clean)) {
            if (clean.length == 4) {
                val year = clean.toIntOrNull()
                if (year != null && year in 1900..2099) return false
            }
            return true
        }
        if (SPACED_OTP_RE.matches(clean)) return true
        if (OTP_KEYWORD_RE.containsMatchIn(clean) && OTP_TOKEN_RE.containsMatchIn(clean)) return true
        return false
    }

    fun detectSensitiveClipboardKind(raw: String): String? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        if (isLikelyCardNumber(clean)) return "card"
        if (isLikelyOtpCode(clean)) return "otp"
        return null
    }

    const val QUICK_PASTE_TTL_MS = 60_000L
    const val QUICK_PASTE_MAX_CHARS = 2_000
    private const val QUICK_PASTE_FUTURE_SKEW_MS = 5_000L
    private val URL_QUICK_PASTE_RE = Regex("^(?:https?://|www\\\\.)\\\\S+$", RegexOption.IGNORE_CASE)
    private val URL_PREFIX_STRIP_RE = Regex("^https?://(?:www\\\\.)?|^www\\\\.", RegexOption.IGNORE_CASE)
    private val WHITESPACE_COLLAPSE_RE = Regex("\\\\s+")

    fun classifyQuickPasteKind(raw: String): String {
        val clean = raw.trim()
        if (clean.isEmpty()) return "text"
        if (isLikelyCardNumber(clean)) return "card"
        if (isLikelyOtpCode(clean)) return "otp"
        if (URL_QUICK_PASTE_RE.matches(clean)) return "url"
        return "text"
    }

    fun createQuickPasteClip(raw: String, copiedAt: Long): QuickPasteClip? {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.length > QUICK_PASTE_MAX_CHARS || copiedAt <= 0L) return null
        return QuickPasteClip(
            text = clean,
            copiedAt = copiedAt,
            kind = classifyQuickPasteKind(clean)
        )
    }

    fun isQuickPasteFresh(
        copiedAt: Long,
        nowMs: Long,
        ttlMs: Long = QUICK_PASTE_TTL_MS
    ): Boolean {
        if (copiedAt <= 0L || ttlMs <= 0L) return false
        val age = nowMs - copiedAt
        return age >= -QUICK_PASTE_FUTURE_SKEW_MS && age < ttlMs
    }

    fun getQuickPasteRemainingMs(
        copiedAt: Long,
        nowMs: Long,
        ttlMs: Long = QUICK_PASTE_TTL_MS
    ): Long {
        if (!isQuickPasteFresh(copiedAt, nowMs, ttlMs)) return 0L
        return (copiedAt + ttlMs - nowMs).coerceIn(0L, ttlMs)
    }

    private fun truncateChipPreview(value: String, maxChars: Int): String {
        val safeMax = maxChars.coerceAtLeast(4)
        if (value.length <= safeMax) return value
        return value.take(safeMax).trimEnd() + "…"
    }

    private fun extractCardLast4(raw: String): String? {
        val clean = raw.trim()
        if (PURE_CARD_CHARS_RE.matches(clean)) {
            val digits = clean.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return digits.takeLast(4)
        }
        for (match in CARD_CANDIDATE_RE.findAll(clean)) {
            val digits = match.value.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return digits.takeLast(4)
        }
        return null
    }

    fun formatQuickPasteChipLabel(
        raw: String,
        kind: String = classifyQuickPasteKind(raw),
        maxChars: Int = 18
    ): String {
        val clean = raw.trim()
        return when (kind) {
            "card" -> {
                val last4 = extractCardLast4(clean)
                if (last4 != null) "Вставить •••• $last4" else "Вставить карту"
            }
            "otp" -> {
                val token = OTP_TOKEN_RE.find(clean)?.value?.trim()
                    ?: truncateChipPreview(WHITESPACE_COLLAPSE_RE.replace(clean, " "), maxChars)
                "Код: $token"
            }
            "url" -> {
                val stripped = WHITESPACE_COLLAPSE_RE.replace(
                    URL_PREFIX_STRIP_RE.replace(clean, ""),
                    " "
                )
                "Вставить " + truncateChipPreview(stripped, maxChars)
            }
            else -> {
                val collapsed = WHITESPACE_COLLAPSE_RE.replace(clean, " ")
                "Вставить " + truncateChipPreview(collapsed, maxChars)
            }
        }
    }

    fun canShowQuickPasteInField(
        fieldKind: String,
        isIncognito: Boolean,
        clipKind: String
    ): Boolean {
        if (fieldKind == "password" || isIncognito) return false
        if (fieldKind == "otp") return clipKind == "otp"
        return true
    }

    private val EMAIL_ADDRESS_RE = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\\\.[A-Za-z]{2,}$")
    private val MAILTO_PREFIX_RE = Regex("^mailto:", RegexOption.IGNORE_CASE)

    fun extractEmailAddress(raw: String): String? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        val candidate = if (MAILTO_PREFIX_RE.containsMatchIn(clean)) {
            val withoutScheme = clean.substring("mailto:".length)
                .substringBefore('?')
                .substringBefore('#')
                .replace("%40", "@", ignoreCase = true)
                .trim()
            withoutScheme
        } else {
            clean
        }
        return if (EMAIL_ADDRESS_RE.matches(candidate)) candidate else null
    }

    fun isMailtoUri(raw: String): Boolean {
        val clean = raw.trim()
        return MAILTO_PREFIX_RE.containsMatchIn(clean) && extractEmailAddress(clean) != null
    }

    fun buildMailtoUri(raw: String): String? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        if (isMailtoUri(clean)) return clean
        val email = extractEmailAddress(clean) ?: return null
        return "mailto:$email"
    }

    fun isLikelyUrlEntry(raw: String): Boolean {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.any { it.isWhitespace() }) return false
        return URL_QUICK_PASTE_RE.matches(clean)
    }

    fun filterClipboardEntries(
        entries: List<ClipboardEntry>,
        query: String,
        mode: String = "all"
    ): List<ClipboardEntry> {
        val q = query.trim().lowercase()
        val isEmailAlias = q == "mailto" || q == "mailto:" || q == "email" || q == "почта"
        val isUrlAlias = q == "url" || q == "ссылка" || q == "ссылки"
        return entries.filter { entry ->
            val isEmail = extractEmailAddress(entry.text) != null
            val isUrl = isLikelyUrlEntry(entry.text)
            val modeOk = when (mode) {
                "pinned" -> entry.pinned
                "email" -> isEmail
                "url" -> isUrl
                else -> true
            }
            if (!modeOk) return@filter false
            if (q.isEmpty()) return@filter true
            entry.text.lowercase().contains(q) ||
                (isEmailAlias && isEmail) ||
                (isUrlAlias && isUrl)
        }
    }
}

data class AiGateDecision(
    val shouldRequest: Boolean,
    val delayMs: Long,
    val reason: String
)

data class BackupDiffMetric(
    val key: String,
    val label: String,
    val current: Int,
    val added: Int,
    val removed: Int,
    val updated: Int,
    val result: Int
)

data class BackupDiffPreview(
    val appVersion: String,
    val exportedAt: String,
    val isMerge: Boolean,
    val metrics: List<BackupDiffMetric>,
    val changedSettingsCount: Int,
    val hasChanges: Boolean,
    val shortSummary: String
)

data class AiTranslateResult(
    val translatedText: String? = null,
    val sourceLang: String = "ru",
    val targetLang: String = "en",
    val error: String? = null,
    val usedProvider: String? = null
)

data class AiPredictionResponse(
    val nextWords: List<String> = emptyList(),
    val smartCorrection: String? = null,
    val quickReplies: List<String> = emptyList(),
    val error: String? = null,
    val rateLimited: Boolean = false
)

object BerryAiClient {
    private const val CACHE_MAX_ENTRIES = 32
    private const val CACHE_TTL_MS = 3 * 60_000L

    private data class CachedPrediction(val response: AiPredictionResponse, val expiresAtMs: Long)

    private val predictionCache = LinkedHashMap<String, CachedPrediction>()
    private var cooldownUntilMs: Long = 0L
    private var consecutive429s: Int = 0

    @Synchronized
    fun activeCooldownUntilMs(): Long = cooldownUntilMs

    @Synchronized
    fun getCachedPrediction(cacheKey: String, nowMs: Long = System.currentTimeMillis()): AiPredictionResponse? {
        val entry = predictionCache[cacheKey] ?: return null
        if (nowMs > entry.expiresAtMs) {
            predictionCache.remove(cacheKey)
            return null
        }
        // Refresh recency (LRU)
        predictionCache.remove(cacheKey)
        predictionCache[cacheKey] = entry
        return entry.response
    }

    @Synchronized
    private fun putCachedPrediction(cacheKey: String, response: AiPredictionResponse, nowMs: Long = System.currentTimeMillis()) {
        predictionCache.remove(cacheKey)
        predictionCache[cacheKey] = CachedPrediction(response, nowMs + CACHE_TTL_MS)
        while (predictionCache.size > CACHE_MAX_ENTRIES) {
            val firstKey = predictionCache.keys.firstOrNull() ?: break
            predictionCache.remove(firstKey)
        }
    }

    @Synchronized
    private fun recordRateLimit(nowMs: Long = System.currentTimeMillis()) {
        consecutive429s += 1
        cooldownUntilMs = nowMs + BerryEngine.computeRateLimitCooldownMs(consecutive429s)
    }

    @Synchronized
    private fun clearRateLimit() {
        consecutive429s = 0
        cooldownUntilMs = 0L
    }

    suspend fun fetchPredictions(
        apiKey: String,
        beforeCursor: String,
        isRussian: Boolean,
        tone: String,
        force: Boolean = false,
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): AiPredictionResponse = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext AiPredictionResponse()
        val safeModel = BerryEngine.normalizeGeminiModelId(model)
        val (curWord, _) = BerryEngine.extractToken(beforeCursor)
        val cacheKey = BerryEngine.buildAiContextKey(isRussian, tone, beforeCursor, curWord) + "|m:\$safeModel:\${if (autoFallback) 1 else 0}"
        val nowMs = System.currentTimeMillis()
        if (!force) {
            getCachedPrediction(cacheKey, nowMs)?.let { return@withContext it }
        }
        if (activeCooldownUntilMs() > nowMs) {
            return@withContext AiPredictionResponse(
                error = "Лимит запросов ИИ — работает локальный словарь",
                rateLimited = true
            )
        }
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "polite professional"
            "concise" -> "brief direct"
            else -> "natural conversational"
        }
        val prompt = buildString {
            appendLine("Active keyboard language: $langLabel. Style: $toneLabel.")
            appendLine("Text before cursor: \\"\${beforeCursor.takeLast(300)}\\"")
            if (curWord.isNotEmpty()) appendLine("Partial word: \\"$curWord\\"")
            appendLine("Return strict JSON with keys: nextWords (array of up to 4 single words), smartCorrection (string or null), quickReplies (array of up to 2 short 2-4 word phrases).")
        }
        try {
            val raw = callGeminiJson(cleanKey, prompt, safeModel, autoFallback) ?: return@withContext AiPredictionResponse(error = "Нет ответа от Gemini")
            val json = JSONObject(raw)
            val nextArr = json.optJSONArray("nextWords")
            val nextWords = mutableListOf<String>()
            if (nextArr != null) {
                for (i in 0 until nextArr.length()) {
                    val w = nextArr.optString(i, "").trim()
                    if (w.isNotEmpty()) nextWords.add(w)
                }
            }
            val repliesArr = json.optJSONArray("quickReplies")
            val replies = mutableListOf<String>()
            if (repliesArr != null) {
                for (i in 0 until repliesArr.length()) {
                    val r = repliesArr.optString(i, "").trim()
                    if (r.isNotEmpty()) replies.add(r)
                }
            }
            val sc = json.optString("smartCorrection", "").trim().ifEmpty { null }
            val result = AiPredictionResponse(nextWords.take(4), sc, replies.take(2), null, false)
            clearRateLimit()
            putCachedPrediction(cacheKey, result)
            result
        } catch (e: Exception) {
            val msg = e.localizedMessage ?: "Ошибка Gemini API"
            val is429 = msg.contains("429") || msg.contains("RESOURCE_EXHAUSTED", ignoreCase = true) || msg.contains("quota", ignoreCase = true)
            if (is429) {
                recordRateLimit()
                AiPredictionResponse(error = "Лимит запросов ИИ — пауза, работает локальный словарь", rateLimited = true)
            } else {
                AiPredictionResponse(error = msg)
            }
        }
    }

    suspend fun rewriteText(
        apiKey: String,
        text: String,
        isRussian: Boolean,
        tone: String,
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): Pair<String?, String?> = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext null to "Добавьте Gemini API-ключ в настройках"
        val cleanText = text.trim().take(800)
        if (cleanText.isEmpty()) return@withContext null to "Введите текст для ИИ-правки"
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "clean polite professional tone"
            "concise" -> "tight concise phrasing"
            else -> "natural warm tone"
        }
        val prompt = "Proofread, fix typos and punctuation, and polish in $langLabel ($toneLabel). Return strict JSON {\\"improvedText\\": \\"...\\"}:\\n\\n\\"$cleanText\\""
        try {
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback) ?: return@withContext null to "Ошибка ответа Gemini"
            val json = JSONObject(raw)
            val improved = json.optString("improvedText", "").trim()
            if (improved.isNotEmpty()) improved to null else null to "Пустой ответ от ИИ"
        } catch (e: Exception) {
            null to (e.localizedMessage ?: "Ошибка Gemini API")
        }
    }

    suspend fun refineVoiceDictation(
        apiKey: String,
        rawTranscript: String,
        beforeCursor: String,
        isRussian: Boolean,
        tone: String,
        contactNames: List<String> = emptyList(),
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): Pair<String?, String?> = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        val cleanTranscript = rawTranscript.trim().take(1200)
        if (cleanKey.isEmpty() || cleanTranscript.isEmpty()) return@withContext null to null
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "polite professional"
            "concise" -> "brief direct"
            else -> "natural everyday conversational"
        }
        val contactsHint = contactNames.take(25).joinToString(", ")
        val prompt = buildString {
            appendLine("You are Pixel-style Gemini Voice Typing inside a mobile keyboard.")
            appendLine("Language: $langLabel. Style: $toneLabel.")
            if (beforeCursor.isNotBlank()) appendLine("Text already before cursor: \\"\${beforeCursor.takeLast(280)}\\"")
            if (contactsHint.isNotBlank()) appendLine("Known contacts (prefer exact spelling if spoken): $contactsHint")
            appendLine("Raw dictated transcript: \\"$cleanTranscript\\"")
            appendLine("Convert spoken punctuation commands (e.g. запятая, точка, вопросительный знак, новая строка / comma, period, question mark), fix recognition homophones from context, restore punctuation and sentence casing, and keep the meaning exact.")
            appendLine("Return strict JSON: {\\"refinedText\\": \\"...\\"}")
        }
        try {
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback) ?: return@withContext null to "Ошибка ответа Gemini"
            val refined = JSONObject(raw).optString("refinedText", "").trim()
            if (refined.isNotEmpty()) refined to null else null to null
        } catch (e: Exception) {
            null to (e.localizedMessage ?: "Ошибка Gemini API")
        }
    }

    suspend fun transcribeAndRefineAudio(
        apiKey: String,
        wavBytes: ByteArray,
        beforeCursor: String,
        isRussian: Boolean,
        tone: String,
        contactNames: List<String> = emptyList(),
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): Pair<String?, String?> = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext null to "Добавьте Gemini API-ключ в настройках"
        if (wavBytes.size <= 44) return@withContext null to "Аудиозапись слишком короткая"
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "polite professional"
            "concise" -> "brief direct"
            else -> "natural everyday conversational"
        }
        val contactsHint = contactNames.take(25).joinToString(", ")
        val prompt = buildString {
            appendLine("Transcribe this $langLabel mobile keyboard voice dictation accurately and format it like Pixel Gemini Voice Typing.")
            appendLine("Style: $toneLabel.")
            if (beforeCursor.isNotBlank()) appendLine("Text already before cursor: \\"\${beforeCursor.takeLast(280)}\\"")
            if (contactsHint.isNotBlank()) appendLine("Known contact names (prefer exact spelling if spoken): $contactsHint")
            appendLine("Convert spoken punctuation commands (запятая, точка, вопросительный знак, новая строка / comma, period, question mark), restore punctuation and sentence capitalization.")
            appendLine("Return strict JSON: {\\"refinedText\\": \\"...\\"}")
        }
        try {
            val b64Audio = Base64.encodeToString(wavBytes, Base64.NO_WRAP)
            val parts = JSONArray()
                .put(JSONObject().put("inlineData", JSONObject().apply {
                    put("mimeType", "audio/wav")
                    put("data", b64Audio)
                }))
                .put(JSONObject().put("text", prompt))
            val raw = callGeminiPartsJsonWithFallback(cleanKey, parts, model, autoFallback) ?: return@withContext null to "Нет ответа от Gemini"
            val refined = JSONObject(raw).optString("refinedText", "").trim()
            if (refined.isNotEmpty()) refined to null else null to "Речь не распознана"
        } catch (e: Exception) {
            null to (e.localizedMessage ?: "Ошибка Gemini Audio")
        }
    }

    suspend fun translateText(
        apiKey: String,
        text: String,
        sourceLang: String = "auto",
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): AiTranslateResult = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        val trimmed = text.trim()
        val (resolvedSource, resolvedTarget) = BerryEngine.resolveTranslatePair(trimmed, sourceLang)
        if (cleanKey.isEmpty()) {
            return@withContext AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = "Укажите API-ключ Gemini в разделе «ИИ и XT9»"
            )
        }
        if (trimmed.isEmpty()) {
            return@withContext AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = "Введите текст для перевода"
            )
        }
        val fromName = if (resolvedSource == "ru") "Russian" else "English"
        val toName = if (resolvedTarget == "ru") "Russian" else "English"
        val prompt = buildString {
            appendLine("Translate the user text from $fromName to $toName.")
            appendLine("Preserve tone, punctuation, emojis, names, and line breaks.")
            appendLine("Return strict JSON only: {\\"translatedText\\": \\"...\\"}")
            appendLine("Text:")
            append(trimmed.take(1500))
        }
        try {
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback)
                ?: return@withContext AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Нет ответа от Gemini"
                )
            val translated = JSONObject(raw).optString("translatedText", "").trim()
            if (translated.isNotEmpty()) {
                AiTranslateResult(
                    translatedText = translated,
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    usedProvider = "ai"
                )
            } else {
                AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Gemini вернул пустой перевод"
                )
            }
        } catch (e: Exception) {
            AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = e.localizedMessage ?: "Ошибка перевода Gemini"
            )
        }
    }

    suspend fun translateWithGoogleWeb(
        text: String,
        sourceLang: String = "auto"
    ): AiTranslateResult = withContext(Dispatchers.IO) {
        val trimmed = text.trim().take(800)
        val (resolvedSource, resolvedTarget) = BerryEngine.resolveTranslatePair(trimmed, sourceLang)
        if (trimmed.isEmpty()) {
            return@withContext AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = "Введите текст для перевода"
            )
        }
        try {
            val encoded = java.net.URLEncoder.encode(trimmed, "UTF-8")
            val endpoint = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=\$resolvedSource&tl=\$resolvedTarget&dt=t&q=\$encoded"
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                setRequestProperty("Accept", "application/json")
                connectTimeout = 6000
                readTimeout = 8000
            }
            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }
            if (code !in 200..299 || body.isNullOrBlank()) {
                return@withContext AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Google Переводчик недоступен (HTTP \$code)"
                )
            }
            val parsed = BerryEngine.parseGoogleTranslateResponse(body)
            if (parsed != null) {
                AiTranslateResult(
                    translatedText = parsed,
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    usedProvider = "google_web"
                )
            } else {
                AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Пустой ответ от Google Переводчика"
                )
            }
        } catch (e: Exception) {
            AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = e.localizedMessage ?: "Ошибка сети Google Переводчика"
            )
        }
    }

    private fun callGeminiJson(
        apiKey: String,
        prompt: String,
        model: String,
        autoFallback: Boolean
    ): String? {
        val parts = JSONArray().put(JSONObject().put("text", prompt))
        return callGeminiPartsJsonWithFallback(apiKey, parts, model, autoFallback)
    }

    private fun callGeminiPartsJsonWithFallback(
        apiKey: String,
        parts: JSONArray,
        preferredModel: String,
        autoFallback: Boolean
    ): String? {
        val chain = BerryEngine.buildGeminiModelChain(preferredModel, autoFallback)
        var lastError: Exception? = null
        for ((idx, modelId) in chain.withIndex()) {
            try {
                return callGeminiPartsJson(apiKey, parts, modelId)
            } catch (e: GeminiHttpException) {
                lastError = e
                val hasNext = idx < chain.lastIndex
                if (!hasNext || !BerryEngine.isFallbackableGeminiError(e.code, e.message)) {
                    throw e
                }
            } catch (e: Exception) {
                lastError = e
                val hasNext = idx < chain.lastIndex
                if (!hasNext || !BerryEngine.isFallbackableGeminiError(0, e.message)) {
                    throw e
                }
            }
        }
        if (lastError != null) throw lastError
        return null
    }

    private class GeminiHttpException(val code: Int, message: String) : RuntimeException(message)

    private fun callGeminiPartsJson(apiKey: String, parts: JSONArray, modelId: String): String? {
        val safeModel = BerryEngine.normalizeGeminiModelId(modelId)
        val endpoint = "https://generativelanguage.googleapis.com/v1beta/models/\$safeModel:generateContent"
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            setRequestProperty("x-goog-api-key", apiKey)
            connectTimeout = 10000
            readTimeout = 20000
        }
        val payload = JSONObject().apply {
            put("contents", JSONArray().put(JSONObject().put("parts", parts)))
            put("generationConfig", JSONObject().apply {
                put("responseMimeType", "application/json")
            })
        }
        conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val body = stream?.bufferedReader()?.use { it.readText() } ?: return null
        if (code !in 200..299) {
            val errMsg = runCatching { JSONObject(body).optJSONObject("error")?.optString("message") }.getOrNull()
            throw GeminiHttpException(code, errMsg ?: "HTTP \$code")
        }
        val root = JSONObject(body)
        return root.optJSONArray("candidates")
            ?.optJSONObject(0)
            ?.optJSONObject("content")
            ?.optJSONArray("parts")
            ?.optJSONObject(0)
            ?.optString("text")
    }
}
`;
