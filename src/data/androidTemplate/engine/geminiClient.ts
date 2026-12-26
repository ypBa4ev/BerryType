export const BERRY_ENGINE_PART_GEMINI_CLIENT = `object BerryAiClient {
    private const val CACHE_MAX_ENTRIES = 32
    private const val CACHE_TTL_MS = 3 * 60_000L

    private data class CachedPrediction(val response: AiPredictionResponse, val expiresAtMs: Long)

    private data class CachedTranslation(val result: AiTranslateResult, val expiresAtMs: Long)

    private val predictionCache = LinkedHashMap<String, CachedPrediction>()
    private val translationCache = LinkedHashMap<String, CachedTranslation>()
    private var cooldownUntilMs: Long = 0L
    private var consecutive429s: Int = 0

    @Synchronized
    fun activeCooldownUntilMs(): Long = cooldownUntilMs

    @Synchronized
    fun getCachedTranslation(cacheKey: String, nowMs: Long = System.currentTimeMillis()): AiTranslateResult? {
        val entry = translationCache[cacheKey] ?: return null
        if (nowMs > entry.expiresAtMs) {
            translationCache.remove(cacheKey)
            return null
        }
        translationCache.remove(cacheKey)
        translationCache[cacheKey] = entry
        return entry.result
    }

    @Synchronized
    fun putCachedTranslation(cacheKey: String, result: AiTranslateResult, nowMs: Long = System.currentTimeMillis()) {
        if (result.translatedText.isNullOrBlank()) return
        translationCache.remove(cacheKey)
        translationCache[cacheKey] = CachedTranslation(result, nowMs + BerryEngine.TRANSLATION_CACHE_TTL_MS)
        while (translationCache.size > BerryEngine.TRANSLATION_CACHE_MAX_ENTRIES) {
            val firstKey = translationCache.keys.firstOrNull() ?: break
            translationCache.remove(firstKey)
        }
    }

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
            val callRes = callGeminiJson(cleanKey, prompt, safeModel, autoFallback)
            val raw = callRes.text ?: return@withContext AiPredictionResponse(error = "Нет ответа от Gemini")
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
            val result = AiPredictionResponse(
                nextWords = nextWords.take(4),
                smartCorrection = sc,
                quickReplies = replies.take(2),
                error = null,
                rateLimited = false,
                usedModel = callRes.usedModel,
                fallbackFromModel = callRes.fallbackFromModel,
                fallbackReason = callRes.fallbackReason
            )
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
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback).text ?: return@withContext null to "Ошибка ответа Gemini"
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
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback).text ?: return@withContext null to "Ошибка ответа Gemini"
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
            val raw = callGeminiPartsJsonWithFallback(cleanKey, parts, model, autoFallback).text ?: return@withContext null to "Нет ответа от Gemini"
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
            val callRes = callGeminiJson(cleanKey, prompt, model, autoFallback)
            val raw = callRes.text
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
                    usedProvider = "ai",
                    usedModel = callRes.usedModel,
                    fallbackFromModel = callRes.fallbackFromModel,
                    modelFallbackReason = callRes.fallbackReason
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

    private data class GeminiCallResult(
        val text: String?,
        val usedModel: String,
        val fallbackFromModel: String? = null,
        val fallbackReason: String? = null
    )

    private fun callGeminiJson(
        apiKey: String,
        prompt: String,
        model: String,
        autoFallback: Boolean
    ): GeminiCallResult {
        val parts = JSONArray().put(JSONObject().put("text", prompt))
        return callGeminiPartsJsonWithFallback(apiKey, parts, model, autoFallback)
    }

    private fun callGeminiPartsJsonWithFallback(
        apiKey: String,
        parts: JSONArray,
        preferredModel: String,
        autoFallback: Boolean
    ): GeminiCallResult {
        val chain = BerryEngine.buildGeminiModelChain(preferredModel, autoFallback)
        val firstModel = chain.firstOrNull() ?: BerryEngine.normalizeGeminiModelId(preferredModel)
        var lastError: Exception? = null
        var firstFallbackReason: String? = null
        for ((idx, modelId) in chain.withIndex()) {
            try {
                val text = callGeminiPartsJson(apiKey, parts, modelId)
                return GeminiCallResult(
                    text = text,
                    usedModel = modelId,
                    fallbackFromModel = if (idx > 0) firstModel else null,
                    fallbackReason = if (idx > 0) firstFallbackReason else null
                )
            } catch (e: GeminiHttpException) {
                lastError = e
                if (idx == 0) {
                    firstFallbackReason = BerryEngine.extractGeminiFallbackReason(e.code, e.message)
                }
                val hasNext = idx < chain.lastIndex
                if (!hasNext || !BerryEngine.isFallbackableGeminiError(e.code, e.message)) {
                    throw e
                }
            } catch (e: Exception) {
                lastError = e
                if (idx == 0) {
                    firstFallbackReason = BerryEngine.extractGeminiFallbackReason(0, e.message)
                }
                val hasNext = idx < chain.lastIndex
                if (!hasNext || !BerryEngine.isFallbackableGeminiError(0, e.message)) {
                    throw e
                }
            }
        }
        if (lastError != null) throw lastError
        return GeminiCallResult(text = null, usedModel = firstModel)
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
