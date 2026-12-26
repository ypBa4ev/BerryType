export const BERRY_DRAWERS_TRANSLATE = `object BerryMlKitTranslator {
    private fun toMlKitLang(lang: String): String =
        if (lang == "ru") TranslateLanguage.RUSSIAN else TranslateLanguage.ENGLISH

    suspend fun getDownloadedLangCodes(): Set<String> = runCatching {
        val manager = RemoteModelManager.getInstance()
        val models = manager.getDownloadedModels(TranslateRemoteModel::class.java).awaitMlKit()
        val out = mutableSetOf<String>()
        for (m in models) {
            when (m.language) {
                TranslateLanguage.RUSSIAN -> out.add("ru")
                TranslateLanguage.ENGLISH -> out.add("en")
            }
        }
        out
    }.getOrDefault(emptySet())

    suspend fun downloadLanguagePack(lang: String): Pair<Boolean, String?> = try {
        val model = TranslateRemoteModel.Builder(toMlKitLang(lang)).build()
        val conditions = DownloadConditions.Builder().build()
        RemoteModelManager.getInstance().download(model, conditions).awaitMlKit()
        true to null
    } catch (e: Exception) {
        false to (e.localizedMessage ?: "Не удалось скачать пакет \${lang.uppercase()}")
    }

    suspend fun deleteLanguagePack(lang: String): Pair<Boolean, String?> = try {
        val model = TranslateRemoteModel.Builder(toMlKitLang(lang)).build()
        RemoteModelManager.getInstance().deleteDownloadedModel(model).awaitMlKit()
        true to null
    } catch (e: Exception) {
        false to (e.localizedMessage ?: "Не удалось удалить пакет \${lang.uppercase()}")
    }

    suspend fun translateOffline(
        text: String,
        sourceLang: String,
        requireDownloadedOnly: Boolean = false
    ): AiTranslateResult {
        val trimmed = text.trim().take(800)
        val (resolvedSource, resolvedTarget) = BerryEngine.resolveTranslatePair(trimmed, sourceLang)
        if (trimmed.isEmpty()) {
            return AiTranslateResult(sourceLang = resolvedSource, targetLang = resolvedTarget, error = "Введите текст для перевода")
        }
        if (requireDownloadedOnly) {
            val downloaded = getDownloadedLangCodes()
            if (!downloaded.contains("ru") || !downloaded.contains("en")) {
                return AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Офлайн-пакеты RU/EN ML Kit ещё не скачаны (настройки → «Расширения»)"
                )
            }
        }
        val options = TranslatorOptions.Builder()
            .setSourceLanguage(toMlKitLang(resolvedSource))
            .setTargetLanguage(toMlKitLang(resolvedTarget))
            .build()
        val translator = Translation.getClient(options)
        return try {
            translator.downloadModelIfNeeded(DownloadConditions.Builder().build()).awaitMlKit()
            val out = translator.translate(trimmed).awaitMlKit().trim()
            if (out.isNotEmpty()) {
                AiTranslateResult(
                    translatedText = out,
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    usedProvider = "mlkit"
                )
            } else {
                AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "ML Kit вернул пустой перевод"
                )
            }
        } catch (e: Exception) {
            AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = e.localizedMessage ?: "Ошибка офлайн-перевода ML Kit"
            )
        } finally {
            runCatching { translator.close() }
        }
    }
}

private fun openGoogleTranslateExternal(
    context: Context,
    text: String,
    source: String,
    target: String
) {
    val clean = text.trim().take(800)
    if (clean.isEmpty()) return
    val appIntent = Intent(Intent.ACTION_PROCESS_TEXT).apply {
        type = "text/plain"
        setPackage("com.google.android.apps.translate")
        putExtra(Intent.EXTRA_PROCESS_TEXT, clean)
        putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    val launchedApp = runCatching {
        context.startActivity(appIntent)
        true
    }.getOrDefault(false)
    if (!launchedApp) {
        val url = BerryEngine.buildGoogleTranslateWebUrl(clean, source, target)
        runCatching {
            val viewIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(viewIntent)
        }
    }
}

@Composable
fun BerryTranslateDrawer(
    tokens: BerryTokens,
    initialText: String,
    selectedText: String = "",
    autoTranslate: Boolean = false,
    settings: BerrySettings,
    aiAllowed: Boolean,
    hasGeminiKey: Boolean,
    apiKey: String,
    onReplaceText: (String, Boolean) -> Unit,
    onInsertText: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val initialResolved = remember(selectedText, initialText) {
        BerryEngine.resolveTranslateInitialText(selectedText, initialText, 600)
    }
    var sourceText by remember(initialResolved) { mutableStateOf(initialResolved.first) }
    var fromSelection by remember(initialResolved) { mutableStateOf(initialResolved.second) }
    var direction by remember { mutableStateOf("auto") } // "auto" | "ru" | "en"
    var translatedText by remember { mutableStateOf("") }
    var fromCache by remember { mutableStateOf(false) }
    var usedProvider by remember { mutableStateOf<String?>(null) }
    var usedModel by remember { mutableStateOf<String?>(null) }
    var fallbackFromModel by remember { mutableStateOf<String?>(null) }
    var modelFallbackReason by remember { mutableStateOf<String?>(null) }
    var providerFallbackReason by remember { mutableStateOf<String?>(null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var autoTriggered by remember(initialResolved, autoTranslate) { mutableStateOf(false) }

    val (resolvedSrc, resolvedDst) = remember(sourceText, direction) {
        BerryEngine.resolveTranslatePair(sourceText, direction)
    }
    val activeChain = remember(settings, aiAllowed, hasGeminiKey) {
        BerryEngine.buildTranslatorChain(settings, aiAllowed, hasGeminiKey)
    }

    fun runTranslate() {
        val text = sourceText.trim()
        if (text.isEmpty() || loading) return
        if (activeChain.isEmpty()) {
            errorMsg = "Все движки перевода отключены. Включите Gemini, Google онлайн или ML Kit в «Расширениях»."
            return
        }
        val cacheKey = BerryEngine.buildTranslationCacheKey(
            text = text,
            sourceLang = direction,
            targetLang = resolvedDst,
            chain = activeChain,
            model = settings.aiModel,
            autoFallback = settings.aiAutoFallback
        )
        val cached = BerryAiClient.getCachedTranslation(cacheKey)
        if (cached?.translatedText != null) {
            translatedText = cached.translatedText
            fromCache = true
            usedProvider = cached.usedProvider
            usedModel = cached.usedModel
            fallbackFromModel = cached.fallbackFromModel
            modelFallbackReason = cached.modelFallbackReason
            providerFallbackReason = cached.fallbackReason
            errorMsg = null
            return
        }
        loading = true
        errorMsg = null
        fromCache = false
        usedProvider = null
        usedModel = null
        fallbackFromModel = null
        modelFallbackReason = null
        providerFallbackReason = null
        scope.launch {
            var finalResult: AiTranslateResult? = null
            var lastErr: String? = null
            var firstFailureReason: String? = null
            for (provider in activeChain) {
                val res = when (provider) {
                    "ai" -> BerryAiClient.translateText(apiKey, text, direction, settings.aiModel, settings.aiAutoFallback)
                    "google_web" -> BerryAiClient.translateWithGoogleWeb(text, direction)
                    "mlkit" -> BerryMlKitTranslator.translateOffline(text, direction, requireDownloadedOnly = false)
                    else -> AiTranslateResult(error = "Неизвестный движок")
                }
                if (res.translatedText != null) {
                    finalResult = res
                    break
                } else {
                    lastErr = res.error
                    if (firstFailureReason == null) {
                        val errText = res.error ?: ""
                        firstFailureReason = when (provider) {
                            "ai" -> when {
                                errText.contains("429") || errText.contains("RESOURCE_EXHAUSTED", ignoreCase = true) || errText.contains("quota", ignoreCase = true) -> "ai_rate_limited"
                                errText.contains("404") || errText.contains("NOT_FOUND", ignoreCase = true) -> "404"
                                errText.contains("503") || errText.contains("UNAVAILABLE", ignoreCase = true) -> "503"
                                else -> "ai_error"
                            }
                            "google_web" -> "google_web_unavailable"
                            "mlkit" -> "mlkit_unavailable"
                            else -> "fallback"
                        }
                    }
                }
            }
            loading = false
            if (finalResult?.translatedText != null) {
                val resolvedFallback = if (finalResult.usedProvider != "ai") firstFailureReason else null
                val cachedEntry = finalResult.copy(fallbackReason = resolvedFallback)
                BerryAiClient.putCachedTranslation(cacheKey, cachedEntry)
                translatedText = finalResult.translatedText
                fromCache = false
                usedProvider = finalResult.usedProvider
                usedModel = finalResult.usedModel
                fallbackFromModel = finalResult.fallbackFromModel
                modelFallbackReason = finalResult.modelFallbackReason
                providerFallbackReason = resolvedFallback
                errorMsg = null
            } else {
                errorMsg = lastErr ?: "Не удалось перевести текст"
            }
        }
    }

    LaunchedEffect(autoTranslate, initialResolved) {
        if (autoTranslate && !autoTriggered && initialResolved.first.isNotBlank()) {
            autoTriggered = true
            runTranslate()
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 4.dp, vertical = 2.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        // Header row: icon + direction chips + swap + close
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.Translate,
                contentDescription = null,
                tint = tokens.primary,
                modifier = Modifier.size(16.dp)
            )
            if (fromSelection) {
                Text(
                    text = "Выделено",
                    fontSize = 9.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.onPrimaryContainer,
                    modifier = Modifier
                        .clip(RoundedCornerShape(4.dp))
                        .background(tokens.primaryContainer)
                        .padding(horizontal = 4.dp, vertical = 1.dp)
                )
            }
            listOf(
                "auto" to "Авто",
                "ru" to "RU→EN",
                "en" to "EN→RU"
            ).forEach { (id, label) ->
                val active = direction == id
                Box(
                    modifier = Modifier
                        .height(24.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (active) tokens.primaryContainer else tokens.keyBg)
                        .clickable {
                            direction = id
                            errorMsg = null
                        }
                        .padding(horizontal = 7.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (active) tokens.onPrimaryContainer else tokens.keyText,
                        maxLines = 1
                    )
                }
            }
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(RoundedCornerShape(7.dp))
                    .background(tokens.keyBg)
                    .clickable {
                        direction = if (resolvedDst == "ru") "ru" else "en"
                        if (translatedText.isNotBlank()) {
                            val prev = sourceText
                            sourceText = translatedText
                            translatedText = prev
                            usedProvider = null
                        }
                    },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.SwapHoriz,
                    contentDescription = "Поменять направление",
                    tint = tokens.keyText,
                    modifier = Modifier.size(14.dp)
                )
            }
            Spacer(modifier = Modifier.weight(1f))
            if (settings.translatorExternalIntentEnabled && sourceText.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .height(24.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(tokens.keyBg)
                        .clickable {
                            openGoogleTranslateExternal(context, sourceText, resolvedSrc, resolvedDst)
                        }
                        .padding(horizontal = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Google",
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = tokens.primary,
                        maxLines = 1
                    )
                }
            }
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(RoundedCornerShape(7.dp))
                    .background(tokens.keyBg)
                    .clickable(onClick = onClose),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Close,
                    contentDescription = "Закрыть",
                    tint = tokens.keySubText,
                    modifier = Modifier.size(14.dp)
                )
            }
        }

        // Source text input
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(10.dp))
                    .background(tokens.keyBg)
                    .border(1.dp, tokens.keyBorder, RoundedCornerShape(10.dp))
                    .padding(horizontal = 8.dp, vertical = 6.dp)
            ) {
                if (sourceText.isEmpty()) {
                    Text(
                        text = if (resolvedSrc == "ru") "Текст на русском…" else "Text in English…",
                        fontSize = 11.5.sp,
                        color = tokens.keySubText
                    )
                }
                BasicTextField(
                    value = sourceText,
                    onValueChange = { sourceText = it.take(1500) },
                    textStyle = TextStyle(color = tokens.keyText, fontSize = 11.5.sp),
                    cursorBrush = SolidColor(tokens.primary),
                    modifier = Modifier.fillMaxSize()
                )
            }
            Box(
                modifier = Modifier
                    .width(78.dp)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(10.dp))
                    .background(
                        if (loading || sourceText.isBlank()) tokens.actionKeyBg else tokens.primary
                    )
                    .clickable(enabled = !loading && sourceText.isNotBlank()) { runTranslate() },
                contentAlignment = Alignment.Center
            ) {
                if (loading) {
                    CircularProgressIndicator(
                        color = tokens.onPrimary,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(18.dp)
                    )
                } else {
                    Text(
                        text = "Перевести",
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (sourceText.isBlank()) tokens.keySubText else tokens.onPrimary,
                        maxLines = 1
                    )
                }
            }
        }

        // Error banner
        if (errorMsg != null) {
            Text(
                text = errorMsg ?: "",
                fontSize = 10.sp,
                color = MaterialTheme.colorScheme.error,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 2.dp)
            )
        } else if (translatedText.isBlank()) {
            Text(
                text = "Движки: \${BerryEngine.formatTranslatorChainLabel(activeChain)}",
                fontSize = 9.5.sp,
                color = tokens.keySubText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 2.dp)
            )
        }

        // Result box + actions
        if (translatedText.isNotBlank()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 38.dp, max = 70.dp),
                shape = RoundedCornerShape(10.dp),
                color = tokens.primaryContainer
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 5.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top
                    ) {
                        Text(
                            text = translatedText,
                            fontSize = 11.5.sp,
                            color = tokens.onPrimaryContainer,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        if (usedProvider != null) {
                            val hasFallback = (usedProvider == "ai" && !fallbackFromModel.isNullOrBlank() && fallbackFromModel != usedModel) ||
                                (usedProvider != "ai" && !providerFallbackReason.isNullOrBlank())
                            Spacer(modifier = Modifier.width(4.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                Text(
                                    text = BerryEngine.formatTranslatorBadgeLabel(
                                        usedProvider = usedProvider ?: "",
                                        usedModel = usedModel,
                                        fallbackFromModel = fallbackFromModel,
                                        modelFallbackReason = modelFallbackReason,
                                        fallbackReason = providerFallbackReason
                                    ),
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = tokens.onPrimaryContainer.copy(alpha = 0.85f),
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(
                                            if (hasFallback) Color(0xFFF59E0B).copy(alpha = 0.28f)
                                            else tokens.onPrimaryContainer.copy(alpha = 0.12f)
                                        )
                                        .padding(horizontal = 4.dp, vertical = 1.dp)
                                )
                                if (fromCache) {
                                    Text(
                                        text = "Кэш",
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = tokens.onPrimaryContainer.copy(alpha = 0.9f),
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(4.dp))
                                            .background(Color(0xFF10B981).copy(alpha = 0.24f))
                                            .padding(horizontal = 4.dp, vertical = 1.dp)
                                    )
                                }
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Box(
                            modifier = Modifier
                                .height(22.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.primary)
                                .clickable { onReplaceText(translatedText, fromSelection) }
                                .padding(horizontal = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = if (fromSelection) "Заменить выделение" else "Заменить поле",
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = tokens.onPrimary
                            )
                        }
                        Box(
                            modifier = Modifier
                                .height(22.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.keyBg)
                                .clickable { onInsertText(translatedText) }
                                .padding(horizontal = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "Вставить",
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = tokens.keyText
                            )
                        }
                    }
                }
            }
        }
    }
}
`;
