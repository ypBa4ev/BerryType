export const BERRY_DRAWERS_QUICK_PANELS = `@Composable
fun BerryQuickSettingsDrawer(
    tokens: BerryTokens,
    settings: BerrySettings,
    onUpdateSettings: (BerrySettings) -> Unit,
    onOpenFullSettings: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(top = 2.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(26.dp)
                .padding(horizontal = 2.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Настройки v\${BuildConfig.VERSION_NAME}",
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = tokens.keyText
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .height(24.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(tokens.actionKeyBg)
                        .clickable(onClick = onOpenFullSettings)
                        .padding(horizontal = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Все настройки",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.actionKeyText
                    )
                }
                Box(
                    modifier = Modifier
                        .height(24.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(tokens.primaryContainer)
                        .clickable(onClick = onClose)
                        .padding(horizontal = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Готово",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = tokens.onPrimaryContainer
                    )
                }
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                QuickTile(
                    title = "Физика",
                    subtitle = if (settings.physicalEmulation) "Лады" else "Плоская",
                    active = settings.physicalEmulation,
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) { onUpdateSettings(settings.copy(physicalEmulation = !settings.physicalEmulation)) }

                QuickTile(
                    title = "Звук",
                    subtitle = if (settings.soundEnabled) "\${BerryEngine.soundProfileLabel(settings.soundProfile)} · \${settings.soundVolume}" else "Выкл",
                    active = settings.soundEnabled,
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) { onUpdateSettings(settings.copy(soundEnabled = !settings.soundEnabled)) }

                QuickTile(
                    title = "ИИ",
                    subtitle = when {
                        !settings.aiEnabled -> "Выкл"
                        settings.geminiApiKey.isBlank() -> "Ключ?"
                        else -> "Gemini"
                    },
                    active = settings.aiEnabled,
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) { onUpdateSettings(settings.copy(aiEnabled = !settings.aiEnabled)) }

                QuickTile(
                    title = "Авто",
                    subtitle = if (settings.autoCorrect) "Вкл" else "Выкл",
                    active = settings.autoCorrect,
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) { onUpdateSettings(settings.copy(autoCorrect = !settings.autoCorrect)) }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                QuickTile(
                    title = "XT9",
                    subtitle = if (settings.xt9Enabled) "Промахи ✓" else "Выкл",
                    active = settings.xt9Enabled,
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) { onUpdateSettings(settings.copy(xt9Enabled = !settings.xt9Enabled)) }

                QuickTile(
                    title = "Ряд цифр",
                    subtitle = if (settings.numberRowEnabled) "1–0 вкл" else "Свайпом ↓",
                    active = settings.numberRowEnabled,
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) { onUpdateSettings(settings.copy(numberRowEnabled = !settings.numberRowEnabled)) }

                QuickTile(
                    title = "Одной рукой",
                    subtitle = when (settings.oneHandedMode) {
                        "left" -> "Слева"
                        "right" -> "Справа"
                        else -> "Выкл"
                    },
                    active = settings.oneHandedMode != "off",
                    tokens = tokens,
                    modifier = Modifier.weight(1f)
                ) {
                    val nextMode = when (settings.oneHandedMode) {
                        "off" -> "left"
                        "left" -> "right"
                        else -> "off"
                    }
                    onUpdateSettings(
                        settings.copy(
                            oneHandedMode = nextMode,
                            splitLayoutMode = if (nextMode != "off" && settings.splitLayoutMode == "on") "off" else settings.splitLayoutMode
                        )
                    )
                }
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(11.dp),
                color = tokens.keyBg
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Раскладка",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.keyText
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("qwerty" to "QWERTY", "t9" to "T9 3×4").forEach { (id, label) ->
                            val active = settings.keyboardLayoutMode == id
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(if (active) tokens.primary else tokens.stripBg)
                                    .clickable { onUpdateSettings(settings.copy(keyboardLayoutMode = id)) }
                                    .padding(horizontal = 8.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = label,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) tokens.onPrimary else tokens.keySubText
                                )
                            }
                        }
                    }
                }
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(11.dp),
                color = tokens.keyBg
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Свайпы",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.keyText
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("low" to "Низкая", "medium" to "Средняя", "high" to "Высокая").forEach { (id, label) ->
                            val active = settings.swipeSensitivity == id
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(if (active) tokens.primary else tokens.stripBg)
                                    .clickable { onUpdateSettings(settings.copy(swipeSensitivity = id)) }
                                    .padding(horizontal = 7.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = label,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) tokens.onPrimary else tokens.keySubText
                                )
                            }
                        }
                    }
                }
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(11.dp),
                color = tokens.keyBg
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Компакт (альб.)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.keyText
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("auto" to "Авто", "on" to "Вкл", "off" to "Выкл").forEach { (id, label) ->
                            val active = settings.landscapeCompactMode == id
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(if (active) tokens.primary else tokens.stripBg)
                                    .clickable { onUpdateSettings(settings.copy(landscapeCompactMode = id)) }
                                    .padding(horizontal = 7.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = label,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) tokens.onPrimary else tokens.keySubText
                                )
                            }
                        }
                    }
                }
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(11.dp),
                color = tokens.keyBg
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Split-раскладка",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.keyText
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("off" to "Выкл", "auto" to "Авто", "on" to "Вкл").forEach { (id, label) ->
                            val active = settings.splitLayoutMode == id
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(if (active) tokens.primary else tokens.stripBg)
                                    .clickable {
                                        onUpdateSettings(
                                            settings.copy(
                                                splitLayoutMode = id,
                                                oneHandedMode = if (id == "on") "off" else settings.oneHandedMode
                                            )
                                        )
                                    }
                                    .padding(horizontal = 7.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = label,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) tokens.onPrimary else tokens.keySubText
                                )
                            }
                        }
                    }
                }
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(11.dp),
                color = tokens.keyBg
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Высота: \${settings.keyboardHeightPercent}%",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.keyText
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf(85, 100, 120).forEach { preset ->
                            val active = settings.keyboardHeightPercent == preset
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(if (active) tokens.primary else tokens.stripBg)
                                    .clickable { onUpdateSettings(settings.copy(keyboardHeightPercent = preset)) }
                                    .padding(horizontal = 8.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = "$preset%",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) tokens.onPrimary else tokens.keySubText
                                )
                            }
                        }
                    }
                }
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(11.dp),
                color = tokens.keyBg
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Смена языка",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = tokens.keyText
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        LangSwitchMode.entries.forEach { mode ->
                            val active = settings.langSwitchMode == mode
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(if (active) tokens.primary else tokens.stripBg)
                                    .clickable { onUpdateSettings(settings.copy(langSwitchMode = mode)) }
                                    .padding(horizontal = 7.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = if (mode == LangSwitchMode.SWIPE) "Свайп" else mode.titleRu,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) tokens.onPrimary else tokens.keySubText
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun QuickTile(
    title: String,
    subtitle: String,
    active: Boolean,
    tokens: BerryTokens,
    modifier: Modifier,
    onClick: () -> Unit
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(11.dp))
            .background(if (active) tokens.primaryContainer else tokens.keyBg)
            .clickable(onClick = onClick)
            .padding(8.dp)
    ) {
        Column {
            Text(
                text = title,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (active) tokens.onPrimaryContainer else tokens.keyText
            )
            Text(
                text = subtitle,
                fontSize = 10.sp,
                color = if (active) tokens.onPrimaryContainer.copy(alpha = 0.8f) else tokens.keySubText
            )
        }
    }
}

@Composable
fun BerryNumpadPanel(
    tokens: BerryTokens,
    metrics: BerryMetrics,
    physicalEmulation: Boolean,
    enterAction: EnterAction = EnterAction.ENTER,
    onChar: (String) -> Unit,
    onBackspace: () -> Unit,
    onEnter: () -> Unit,
    onReturnToKeys: () -> Unit,
    modifier: Modifier = Modifier
) {
    val numpadScope = rememberCoroutineScope()
    val currentBackspace by rememberUpdatedState(onBackspace)
    val rows = listOf(
        listOf("1", "2", "3", "+"),
        listOf("4", "5", "6", "-"),
        listOf("7", "8", "9", "⌫"),
        listOf("АБВ", "0", ".", "↵")
    )
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(top = 2.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(22.dp)
                .padding(horizontal = 2.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Цифровая панель",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = tokens.keyText
            )
            Box(
                modifier = Modifier
                    .height(22.dp)
                    .clip(RoundedCornerShape(7.dp))
                    .background(tokens.primaryContainer)
                    .clickable(onClick = onReturnToKeys)
                    .padding(horizontal = 8.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Клавиатура →",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.onPrimaryContainer
                )
            }
        }
        rows.forEach { r ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                r.forEach { ch ->
                    val isEnter = ch == "↵"
                    val isAction = ch == "⌫" || ch == "АБВ"
                    val shape = RoundedCornerShape(if (physicalEmulation) 9.dp else 13.dp)
                    val enterBg = if (enterAction.isPrimaryAccent) tokens.primary else tokens.primaryContainer
                    val enterFg = if (enterAction.isPrimaryAccent) tokens.onPrimary else tokens.onPrimaryContainer
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clip(shape)
                            .background(
                                when {
                                    isEnter -> enterBg
                                    isAction -> tokens.actionKeyBg
                                    else -> tokens.keyBg
                                }
                            )
                            .then(
                                if (physicalEmulation) Modifier.border(1.dp, tokens.keyBorder, shape)
                                else Modifier
                            )
                            .then(
                                if (ch == "⌫") {
                                    Modifier.pointerInput("numpad-bs") {
                                        awaitEachGesture {
                                            val down = awaitFirstDown(requireUnconsumed = false)
                                            var repeating = false
                                            val repeatJob: Job = numpadScope.launch {
                                                delay(BerryEngine.BACKSPACE_HOLD_INITIAL_DELAY_MS)
                                                repeating = true
                                                var idx = 0
                                                while (isActive) {
                                                    currentBackspace()
                                                    delay(BerryEngine.computeBackspaceRepeatDelayMs(idx))
                                                    idx++
                                                }
                                            }
                                            while (true) {
                                                val ev = awaitPointerEvent()
                                                val change = ev.changes.firstOrNull { it.id == down.id } ?: break
                                                if (!change.pressed) {
                                                    change.consume()
                                                    break
                                                }
                                            }
                                            repeatJob.cancel()
                                            if (!repeating) {
                                                currentBackspace()
                                            }
                                        }
                                    }
                                } else {
                                    Modifier.clickable {
                                        when (ch) {
                                            "↵" -> onEnter()
                                            "АБВ" -> onReturnToKeys()
                                            else -> onChar(ch)
                                        }
                                    }
                                }
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        when (ch) {
                            "⌫" -> Icon(Icons.AutoMirrored.Rounded.Backspace, "Удалить", tint = tokens.actionKeyText, modifier = Modifier.size(metrics.iconSize))
                            "↵" -> {
                                val icon = when (enterAction) {
                                    EnterAction.SEARCH -> Icons.Rounded.Search
                                    EnterAction.SEND -> Icons.AutoMirrored.Rounded.Send
                                    EnterAction.GO -> Icons.AutoMirrored.Rounded.ArrowForward
                                    EnterAction.NEXT -> Icons.Rounded.KeyboardTab
                                    EnterAction.PREVIOUS -> Icons.AutoMirrored.Rounded.ArrowBack
                                    EnterAction.DONE -> Icons.Rounded.Check
                                    EnterAction.ENTER -> Icons.AutoMirrored.Rounded.KeyboardReturn
                                }
                                Icon(icon, enterAction.labelRu, tint = enterFg, modifier = Modifier.size(metrics.iconSize))
                            }
                            else -> Text(
                                text = ch,
                                fontSize = if (ch == "АБВ") 12.sp else metrics.letterSp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isAction) tokens.actionKeyText else tokens.keyText
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun BerryQuickPhrasesPanel(
    tokens: BerryTokens,
    phrases: List<String>,
    onInsertPhrase: (String) -> Unit,
    onRemovePhrase: (Int) -> Unit,
    onReturnToKeys: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(top = 2.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(22.dp)
                .padding(horizontal = 2.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Быстрые фразы",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = tokens.keyText
            )
            Box(
                modifier = Modifier
                    .height(22.dp)
                    .clip(RoundedCornerShape(7.dp))
                    .background(tokens.primaryContainer)
                    .clickable(onClick = onReturnToKeys)
                    .padding(horizontal = 8.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "← Клавиатура",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.onPrimaryContainer
                )
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            items(phrases.size) { idx ->
                val phrase = phrases[idx]
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp),
                    color = tokens.keyBg
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onInsertPhrase(phrase) }
                            .padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = phrase,
                            fontSize = 12.sp,
                            color = tokens.keyText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .clickable { onRemovePhrase(idx) },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Rounded.Delete, "Удалить", tint = tokens.keySubText, modifier = Modifier.size(14.dp))
                        }
                    }
                }
            }
        }
    }
}

private suspend fun <T> Task<T>.awaitMlKit(): T = suspendCancellableCoroutine { cont ->
    addOnSuccessListener { result -> if (cont.isActive) cont.resume(result) }
    addOnFailureListener { exc -> if (cont.isActive) cont.resumeWithException(exc) }
    addOnCanceledListener { cont.cancel() }
}

`;
