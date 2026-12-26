export const BERRY_ENGINE_PART_AI_HELPERS = `    const val DEFAULT_GEMINI_MODEL = "gemini-helium"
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

    fun extractGeminiFallbackReason(httpCode: Int, message: String?): String {
        if (httpCode == 429) return "429"
        if (httpCode == 404) return "404"
        if (httpCode == 503) return "503"
        val msg = message ?: ""
        if (msg.contains("429") || msg.contains("RESOURCE_EXHAUSTED", ignoreCase = true) || msg.contains("quota", ignoreCase = true)) return "429"
        if (msg.contains("404") || msg.contains("NOT_FOUND", ignoreCase = true)) return "404"
        if (msg.contains("503") || msg.contains("UNAVAILABLE", ignoreCase = true)) return "503"
        return "fallback"
    }

    fun formatFallbackReasonShort(reason: String?): String? {
        val r = reason?.trim().orEmpty()
        if (r.isEmpty()) return null
        return when (r) {
            "429", "ai_rate_limited" -> "429"
            "404" -> "404"
            "503" -> "503"
            "ai_not_configured" -> "нет ключа"
            "ai_empty", "ai_error" -> "сбой ИИ"
            "google_web_unavailable", "google_web_error" -> "Google недоступен"
            "mlkit_unavailable", "mlkit_error" -> "офлайн недоступен"
            "fallback" -> "fallback"
            else -> if (r.length > 20) r.take(20) else r
        }
    }

    fun formatUsedModelStatus(
        usedModel: String?,
        fallbackFromModel: String? = null,
        fallbackReason: String? = null
    ): String {
        if (usedModel.isNullOrBlank()) return ""
        val usedLabel = getGeminiModelShortLabel(normalizeGeminiModelId(usedModel))
        val fromLabel = if (!fallbackFromModel.isNullOrBlank() && fallbackFromModel != usedModel) {
            getGeminiModelShortLabel(normalizeGeminiModelId(fallbackFromModel))
        } else {
            null
        }
        val reasonLabel = if (fromLabel != null) formatFallbackReasonShort(fallbackReason) else null
        return when {
            fromLabel != null && reasonLabel != null -> "\$fromLabel → \$usedLabel (\$reasonLabel)"
            fromLabel != null -> "\$fromLabel → \$usedLabel"
            else -> usedLabel
        }
    }

    fun formatTranslatorBadgeLabel(
        usedProvider: String,
        usedModel: String? = null,
        fallbackFromModel: String? = null,
        modelFallbackReason: String? = null,
        fallbackReason: String? = null
    ): String {
        val providerLabel = getTranslatorProviderLabel(usedProvider)
        if (usedProvider == "ai" && !usedModel.isNullOrBlank()) {
            val modelShort = getGeminiModelShortLabel(normalizeGeminiModelId(usedModel))
            val modelFellBack = !fallbackFromModel.isNullOrBlank() && fallbackFromModel != usedModel
            val reason = if (modelFellBack) formatFallbackReasonShort(modelFallbackReason) else null
            return if (modelFellBack && reason != null) {
                "\$providerLabel · \$modelShort (\$reason)"
            } else {
                "\$providerLabel · \$modelShort"
            }
        }
        val providerReason = formatFallbackReasonShort(fallbackReason)
        return if (providerReason != null && usedProvider != "ai") {
            "\$providerLabel (\$providerReason)"
        } else {
            providerLabel
        }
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

    const val TRANSLATION_CACHE_MAX_ENTRIES = 40
    const val TRANSLATION_CACHE_TTL_MS = 30 * 60_000L

    fun buildTranslationCacheKey(
        text: String,
        sourceLang: String,
        targetLang: String,
        chain: List<String>,
        model: String? = null,
        autoFallback: Boolean = true
    ): String {
        val normText = text.trim().replace(Regex("[ \\t]+"), " ").take(800)
        val includesAi = chain.contains("ai")
        val modelKey = if (includesAi) (model ?: "") else ""
        val fallbackKey = if (includesAi && autoFallback) "1" else "0"
        return "\$sourceLang|\$targetLang|\${chain.joinToString(",")}\u007C\$modelKey|\$fallbackKey|\$normText"
    }

    fun resolveTranslateInitialText(
        selectedText: String?,
        draftText: String?,
        maxLen: Int = 600
    ): Pair<String, Boolean> {
        val cleanSelected = selectedText?.trim().orEmpty()
        if (cleanSelected.isNotEmpty()) {
            return cleanSelected.take(maxLen) to true
        }
        return draftText?.trim().orEmpty().takeLast(maxLen) to false
    }

    fun formatSelectionTranslateChipLabel(selectedText: String, maxChars: Int = 22): String {
        val compact = selectedText.trim().replace(Regex("\\\\s+"), " ")
        if (compact.isEmpty()) return "Перевести"
        val snippet = if (compact.length > maxChars) {
            compact.take((maxChars - 1).coerceAtLeast(1)).trimEnd() + "…"
        } else {
            compact
        }
        return "Перевести «\$snippet»"
    }

    fun shouldShowSelectionTranslateChip(
        selectedText: String?,
        translatorEnabled: Boolean,
        fieldKind: String = "standard"
    ): Boolean {
        if (!translatorEnabled) return false
        if (fieldKind == "password" || fieldKind == "otp") return false
        val clean = selectedText?.trim().orEmpty()
        if (clean.isEmpty()) return false
        return clean.any { it.isLetter() }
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
    val usedProvider: String? = null,
    val usedModel: String? = null,
    val fallbackFromModel: String? = null,
    val modelFallbackReason: String? = null,
    val fallbackReason: String? = null
)

data class AiPredictionResponse(
    val nextWords: List<String> = emptyList(),
    val smartCorrection: String? = null,
    val quickReplies: List<String> = emptyList(),
    val error: String? = null,
    val rateLimited: Boolean = false,
    val usedModel: String? = null,
    val fallbackFromModel: String? = null,
    val fallbackReason: String? = null
)

`;
