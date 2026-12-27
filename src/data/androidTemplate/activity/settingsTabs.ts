export const MAIN_ACTIVITY_SETTINGS_TABS = `@Composable
private fun CollapsibleSettingsGroup(
    title: String,
    summary: String? = null,
    initiallyExpanded: Boolean = false,
    content: @Composable ColumnScope.() -> Unit
) {
    var expanded by remember { mutableStateOf(initiallyExpanded) }
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = androidx.compose.foundation.BorderStroke(
            1.dp,
            MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)
        )
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { expanded = !expanded }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                    Text(
                        text = title,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (!summary.isNullOrBlank()) {
                        Text(
                            text = summary,
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Icon(
                    imageVector = if (expanded) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                    contentDescription = if (expanded) "Свернуть раздел" else "Развернуть раздел",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp)
                )
            }
            AnimatedVisibility(visible = expanded) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        content = content
                    )
                }
            }
        }
    }
}

@Composable
private fun SettingSwitchRow(
    title: String,
    subtitle: String?,
    checked: Boolean,
    enabled: Boolean = true,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = enabled) { onCheckedChange(!checked) }
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
            Text(text = title, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            if (!subtitle.isNullOrEmpty()) {
                Text(
                    text = subtitle,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    lineHeight = 14.sp
                )
            }
        }
        Switch(checked = checked, enabled = enabled, onCheckedChange = onCheckedChange)
    }
}

@Composable
private fun SettingsFeedbackTab(
    settings: BerrySettings,
    onUpdate: (BerrySettings) -> Unit,
    onPlayTactile: (BerrySettings, String) -> Unit
) {
    CollapsibleSettingsGroup(
        title = "Вибрация и звук",
        summary = "Вибро: " + (if (!settings.hapticEnabled) "выкл" else if (settings.hapticDurationMs == 0) "авто" else "\${settings.hapticDurationMs} мс") +
            " · Звук: " + (if (settings.soundEnabled) "\${BerryEngine.soundProfileLabel(settings.soundProfile)}, \${settings.soundVolume}/10" else "выкл"),
        initiallyExpanded = true
    ) {
    SettingSwitchRow(
        "Вибросигнал",
        "Тактильный щелчок при нажатии клавиш",
        settings.hapticEnabled
    ) {
        val next = settings.copy(hapticEnabled = it)
        onUpdate(next)
        if (it) onPlayTactile(next, "standard")
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 12.dp)
            .alpha(if (settings.hapticEnabled) 1f else 0.45f),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SettingSwitchRow(
            "Haptic-вибросигнал",
            "Короткий системный тактильный отклик",
            settings.hapticFeedbackEnabled,
            enabled = settings.hapticEnabled
        ) {
            val next = settings.copy(hapticFeedbackEnabled = it)
            onUpdate(next)
            onPlayTactile(next, "standard")
        }

        Column {
            Text("Продолжительность вибрации", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(0 to "По умолч.", 10 to "10 мс", 20 to "20 мс", 35 to "35 мс").forEach { (ms, label) ->
                    FilterChip(
                        selected = settings.hapticDurationMs == ms,
                        enabled = settings.hapticEnabled,
                        onClick = {
                            val next = settings.copy(hapticDurationMs = ms)
                            onUpdate(next)
                            onPlayTactile(next, "standard")
                        },
                        label = { Text(label, fontSize = 11.sp) }
                    )
                }
            }
        }
    }

    SettingSwitchRow(
        "Звук",
        "Акустический клик клавиш",
        settings.soundEnabled
    ) {
        val next = settings.copy(soundEnabled = it)
        onUpdate(next)
        if (it) onPlayTactile(next, "standard")
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 12.dp)
            .alpha(if (settings.soundEnabled) 1f else 0.45f),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Column {
            Text("Громкость звука: \${settings.soundVolume}", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Slider(
                value = settings.soundVolume.toFloat(),
                enabled = settings.soundEnabled,
                onValueChange = {
                    onUpdate(settings.copy(soundVolume = it.roundToInt().coerceIn(1, 10)))
                },
                onValueChangeFinished = {
                    onPlayTactile(settings, "standard")
                },
                valueRange = 1f..10f,
                steps = 8
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Профиль звука", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(
                BerryEngine.soundProfileDescription(settings.soundProfile),
                fontSize = 11.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                BerryEngine.SOUND_PROFILE_IDS.forEach { profileId ->
                    FilterChip(
                        selected = BerryEngine.normalizeSoundProfile(settings.soundProfile) == profileId,
                        enabled = settings.soundEnabled,
                        onClick = {
                            val next = settings.copy(soundProfile = profileId)
                            onUpdate(next)
                            onPlayTactile(next, "standard")
                        },
                        label = { Text(BerryEngine.soundProfileLabel(profileId), fontSize = 11.sp) }
                    )
                }
            }
        }

        SettingSwitchRow(
            "Отдельный тон для пробела, Enter и Backspace",
            "Глубокий пробел, плотный Enter и короткий возврат",
            settings.soundSpecialKeyTones,
            enabled = settings.soundEnabled
        ) {
            val next = settings.copy(soundSpecialKeyTones = it)
            onUpdate(next)
            onPlayTactile(next, "space")
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                "Прослушать:",
                fontSize = 11.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            listOf(
                "standard" to "Клавиша",
                "space" to "Пробел",
                "enter" to "Enter",
                "backspace" to "Backspace"
            ).forEach { (role, label) ->
                FilterChip(
                    selected = false,
                    enabled = settings.soundEnabled,
                    onClick = { onPlayTactile(settings, role) },
                    label = { Text(label, fontSize = 11.sp) }
                )
            }
        }
    }
    }

    CollapsibleSettingsGroup(
        title = "Клавиши и тайминги",
        summary = "Увеличение: " + (if (settings.keyMagnification) "вкл" else "выкл") +
            " · Долгое нажатие: \${settings.longPressDelayMs} мс",
        initiallyExpanded = false
    ) {
    SettingSwitchRow(
        "Увеличение клавиш",
        null,
        settings.keyMagnification
    ) { onUpdate(settings.copy(keyMagnification = it)) }

    Column(modifier = Modifier.alpha(if (settings.keyMagnification) 1f else 0.45f)) {
        Text("Задержка закрытия", fontSize = 13.sp, fontWeight = FontWeight.Medium)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(0 to "По умолч.", 60 to "60 мс", 120 to "120 мс", 200 to "200 мс").forEach { (ms, label) ->
                FilterChip(
                    selected = settings.popupDismissDelayMs == ms,
                    enabled = settings.keyMagnification,
                    onClick = { onUpdate(settings.copy(popupDismissDelayMs = ms)) },
                    label = { Text(label, fontSize = 11.sp) }
                )
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Задержка долгого нажатия", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(
                "\${settings.longPressDelayMs} мс",
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.primary
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(250, 320, 380, 480, 600).forEach { ms ->
                FilterChip(
                    selected = settings.longPressDelayMs == ms,
                    onClick = { onUpdate(settings.copy(longPressDelayMs = ms)) },
                    label = { Text("$ms", fontSize = 11.sp) }
                )
            }
        }
        Slider(
            value = settings.longPressDelayMs.toFloat(),
            onValueChange = {
                val snapped = (it / 10f).toInt() * 10
                onUpdate(settings.copy(longPressDelayMs = snapped.coerceIn(200, 700)))
            },
            valueRange = 200f..700f
        )
    }
    }

    var guidedActive by remember { mutableStateOf(false) }
    var guidedSamples by remember { mutableStateOf<List<Pair<Float, Float>>>(emptyList()) }
    var guidedResultText by remember { mutableStateOf<String?>(null) }
    val localDensityPx = LocalDensity.current.density.coerceAtLeast(0.5f)
    val guidedTargets = remember {
        listOf(
            Triple("й", 0.16f, 0.28f),
            Triple("у", 0.48f, 0.28f),
            Triple("ш", 0.82f, 0.28f),
            Triple("а", 0.30f, 0.52f),
            Triple("о", 0.70f, 0.52f),
            Triple("с", 0.36f, 0.76f),
            Triple("т", 0.64f, 0.76f),
            Triple("п", 0.50f, 0.50f)
        )
    }

    CollapsibleSettingsGroup(
        title = "Калибровка зон нажатия",
        summary = BerryEngine.formatTouchBiasSummary(
            settings.touchOffsetX,
            settings.touchOffsetY,
            settings.touchCalibrationEnabled
        ),
        initiallyExpanded = false
    ) {
        SettingSwitchRow(
            "Калибровка зон нажатия",
            "Локальная микро-поправка хитбоксов, без отправки данных",
            settings.touchCalibrationEnabled
        ) {
            onUpdate(settings.copy(touchCalibrationEnabled = it))
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 12.dp)
                .alpha(if (settings.touchCalibrationEnabled) 1f else 0.45f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            val ox = BerryEngine.clampTouchOffset(settings.touchOffsetX)
            val oy = BerryEngine.clampTouchOffset(settings.touchOffsetY)
            fun fmtOff(v: Float): String =
                (if (v > 0f) "+" else "") + String.format(java.util.Locale.US, "%.1f", v)

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(64.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                ) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .width(1.dp)
                            .fillMaxHeight()
                            .padding(vertical = 6.dp)
                            .background(MaterialTheme.colorScheme.outlineVariant)
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .height(1.dp)
                            .fillMaxWidth()
                            .padding(horizontal = 6.dp)
                            .background(MaterialTheme.colorScheme.outlineVariant)
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .size(8.dp)
                            .border(1.dp, MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f), CircleShape)
                    )
                    val dotOffX = ((ox / BerryEngine.TOUCH_OFFSET_MAX) * 22f).dp
                    val dotOffY = ((oy / BerryEngine.TOUCH_OFFSET_MAX) * 22f).dp
                    Box(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .offset(x = dotOffX, y = dotOffY)
                            .size(12.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primary)
                    )
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        BerryEngine.describeTouchBiasDirection(ox, oy),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        "X \${fmtOff(ox)} dp · Y \${fmtOff(oy)} dp",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        if (settings.touchCalibrationSamples > 0)
                            "Локальных замеров: \${settings.touchCalibrationSamples}"
                        else "Замеров пока нет",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Горизонталь (X): Левее / Правее", fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Text("\${fmtOff(ox)} dp", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                }
                Slider(
                    value = ox,
                    enabled = settings.touchCalibrationEnabled,
                    onValueChange = {
                        onUpdate(settings.copy(touchOffsetX = BerryEngine.clampTouchOffset(it)))
                    },
                    valueRange = BerryEngine.TOUCH_OFFSET_MIN..BerryEngine.TOUCH_OFFSET_MAX
                )
            }

            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Вертикаль (Y): Выше / Ниже", fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    Text("\${fmtOff(oy)} dp", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                }
                Slider(
                    value = oy,
                    enabled = settings.touchCalibrationEnabled,
                    onValueChange = {
                        onUpdate(settings.copy(touchOffsetY = BerryEngine.clampTouchOffset(it)))
                    },
                    valueRange = BerryEngine.TOUCH_OFFSET_MIN..BerryEngine.TOUCH_OFFSET_MAX
                )
            }

            SettingSwitchRow(
                "Автокалибровка по касаниям",
                "Плавно уточняет только X/Y при наборе — текст не сохраняется",
                settings.touchCalibrationAuto,
                enabled = settings.touchCalibrationEnabled
            ) {
                onUpdate(settings.copy(touchCalibrationAuto = it))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    enabled = settings.touchCalibrationEnabled,
                    onClick = {
                        if (guidedActive) {
                            guidedActive = false
                        } else {
                            guidedSamples = emptyList()
                            guidedResultText = null
                            guidedActive = true
                        }
                    },
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Text(
                        if (guidedActive) "Отменить тест" else "Пройти тест (8 нажатий)",
                        fontSize = 11.sp
                    )
                }

                OutlinedButton(
                    onClick = {
                        guidedActive = false
                        guidedSamples = emptyList()
                        guidedResultText = null
                        onUpdate(
                            settings.copy(
                                touchOffsetX = 0f,
                                touchOffsetY = 0f,
                                touchCalibrationSamples = 0
                            )
                        )
                    },
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                ) {
                    Text("Сбросить", fontSize = 11.sp)
                }
            }

            guidedResultText?.let { msg ->
                if (!guidedActive) {
                    Text(msg, fontSize = 11.sp, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Medium)
                }
            }

            if (guidedActive && guidedSamples.size < guidedTargets.size) {
                val (label, xFrac, yFrac) = guidedTargets[guidedSamples.size]
                Text(
                    "Нажмите на клавишу (\${guidedSamples.size + 1} / \${guidedTargets.size})",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(116.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                ) {
                    val keySize = 44.dp
                    val xPos = ((maxWidth - keySize) * xFrac).coerceAtLeast(4.dp)
                    val yPos = ((maxHeight - keySize) * yFrac).coerceAtLeast(4.dp)
                    Box(
                        modifier = Modifier
                            .offset(x = xPos, y = yPos)
                            .size(keySize)
                            .clip(RoundedCornerShape(10.dp))
                            .background(MaterialTheme.colorScheme.primary)
                            .pointerInput(guidedSamples.size) {
                                detectTapGestures { tapOffset ->
                                    val dxDp = (tapOffset.x - size.width / 2f) / localDensityPx
                                    val dyDp = (tapOffset.y - size.height / 2f) / localDensityPx
                                    val next = guidedSamples + (dxDp to dyDp)
                                    if (next.size >= guidedTargets.size) {
                                        val res = BerryEngine.computeGuidedCalibrationOffset(next)
                                        if (res != null) {
                                            onUpdate(
                                                settings.copy(
                                                    touchOffsetX = res.offsetX,
                                                    touchOffsetY = res.offsetY,
                                                    touchCalibrationSamples = res.sampleCount
                                                )
                                            )
                                            guidedResultText = "Готово: X \${fmtOff(res.offsetX)} · Y \${fmtOff(res.offsetY)} dp"
                                        }
                                        guidedSamples = emptyList()
                                        guidedActive = false
                                    } else {
                                        guidedSamples = next
                                    }
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            label,
                            color = MaterialTheme.colorScheme.onPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsExtensionsTab(
    settings: BerrySettings,
    textShortcuts: List<TextShortcut>,
    newShortcutTrigger: String,
    newShortcutReplacement: String,
    shortcutError: String?,
    onUpdate: (BerrySettings) -> Unit,
    onTriggerChange: (String) -> Unit,
    onReplacementChange: (String) -> Unit,
    onAddShortcut: () -> Unit,
    onResetShortcuts: () -> Unit,
    onEditShortcut: (TextShortcut) -> Unit,
    onDeleteShortcut: (String) -> Unit
) {
    CollapsibleSettingsGroup(
        title = "Раскладка и жесты",
        summary = (if (settings.keyboardLayoutMode == "t9") "T9 (3×4)" else "QWERTY") +
            " · Ряд цифр: " + (if (settings.numberRowEnabled) "вкл" else "выкл") +
            " · Одна рука: " + (when (settings.oneHandedMode) {
                "left" -> "слева"
                "right" -> "справа"
                else -> "выкл"
            }),
        initiallyExpanded = true
    ) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Режим раскладки", fontSize = 13.sp, fontWeight = FontWeight.Medium)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("qwerty" to "QWERTY", "t9" to "T9 (3×4)").forEach { (id, label) ->
                FilterChip(
                    selected = settings.keyboardLayoutMode == id,
                    onClick = { onUpdate(settings.copy(keyboardLayoutMode = id)) },
                    label = { Text(label, fontSize = 11.sp) }
                )
            }
        }
    }

    SettingSwitchRow(
        "Постоянный верхний ряд цифр (1–0)",
        "Закрепить компактный ряд цифр над буквами без свайпа вниз",
        settings.numberRowEnabled
    ) { onUpdate(settings.copy(numberRowEnabled = it)) }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Режим одной рукой", fontSize = 13.sp, fontWeight = FontWeight.Medium)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("off" to "Выкл", "left" to "Слева", "right" to "Справа").forEach { (id, label) ->
                FilterChip(
                    selected = settings.oneHandedMode == id,
                    onClick = { onUpdate(settings.copy(oneHandedMode = id)) },
                    label = { Text(label, fontSize = 11.sp) }
                )
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Чувствительность свайпов", fontSize = 13.sp, fontWeight = FontWeight.Medium)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("low" to "Низкая", "medium" to "Средняя", "high" to "Высокая").forEach { (id, label) ->
                FilterChip(
                    selected = settings.swipeSensitivity == id,
                    onClick = { onUpdate(settings.copy(swipeSensitivity = id)) },
                    label = { Text(label, fontSize = 11.sp) }
                )
            }
        }
    }

    SettingSwitchRow(
        "Отображать быстрые режимы над клавиатурой",
        "Быстрый доступ к эмодзи, режиму диктовки, выбору текста и буферу обмена",
        settings.showQuickModesBar
    ) { onUpdate(settings.copy(showQuickModesBar = it)) }
    SettingSwitchRow(
        "Проведите пальцем по клавиатуре, чтобы использовать..",
        "Передвиньте виртуальную клавиатуру влево или вправо, чтобы получить доступ к цифровой панели и быстрым фразам.",
        settings.swipeExtensionsEnabled
    ) { onUpdate(settings.copy(swipeExtensionsEnabled = it)) }

    SettingSwitchRow(
        "Непрерывный ввод свайпом (Glide Typing)",
        "Ввод слов скольжением пальца по буквам поверх XT9 (удаление слова свайпом влево — с Backspace)",
        settings.glideTypingEnabled
    ) { onUpdate(settings.copy(glideTypingEnabled = it)) }
    }

    CollapsibleSettingsGroup(
        title = "Переводчик RU ↔ EN",
        summary = if (settings.translatorEnabled) {
            "Вкл · " + (when (settings.translatorPriority) {
                "online_first" -> "Сначала Google"
                "offline_first" -> "Сначала офлайн"
                else -> "Сначала ИИ"
            })
        } else {
            "Выкл"
        },
        initiallyExpanded = false
    ) {
    SettingSwitchRow(
        "Переводчик RU ↔ EN в панели инструментов",
        "Показывать кнопку быстрого перевода текста прямо над клавиатурой",
        settings.translatorEnabled
    ) { onUpdate(settings.copy(translatorEnabled = it)) }

    if (settings.translatorEnabled) {
        val extScope = rememberCoroutineScope()
        var mlkitDownloaded by remember { mutableStateOf<Set<String>>(emptySet()) }
        var mlkitBusy by remember { mutableStateOf(false) }
        var mlkitStatusMsg by remember { mutableStateOf<String?>(null) }

        LaunchedEffect(settings.translatorMlKitEnabled) {
            if (settings.translatorMlKitEnabled) {
                mlkitDownloaded = BerryMlKitTranslator.getDownloadedLangCodes()
            }
        }

        val previewChain = BerryEngine.buildTranslatorChain(
            settings = settings,
            aiAllowed = settings.aiEnabled,
            hasGeminiKey = settings.geminiApiKey.isNotBlank()
        )

        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh
        ) {
            Column(
                modifier = Modifier.padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Движки и порядок перевода",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Активный порядок: \${BerryEngine.formatTranslatorChainLabel(previewChain)}",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf(
                        "ai_first" to "ИИ",
                        "online_first" to "Google",
                        "offline_first" to "Офлайн"
                    ).forEach { (id, lbl) ->
                        FilterChip(
                            selected = settings.translatorPriority == id,
                            onClick = { onUpdate(settings.copy(translatorPriority = id)) },
                            label = { Text(lbl, fontSize = 11.sp, maxLines = 1) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                SettingSwitchRow(
                    "Gemini ИИ",
                    "С учётом тона и эмодзи (при наличии API-ключа)",
                    settings.translatorAiEnabled
                ) { onUpdate(settings.copy(translatorAiEnabled = it)) }
                SettingSwitchRow(
                    "Google Переводчик онлайн (без ключа)",
                    "Неофициальный endpoint translate.googleapis.com",
                    settings.translatorGoogleWebEnabled
                ) { onUpdate(settings.copy(translatorGoogleWebEnabled = it)) }
                SettingSwitchRow(
                    "ML Kit офлайн",
                    "Перевод прямо на устройстве без интернета (~30 МБ/язык)",
                    settings.translatorMlKitEnabled
                ) { onUpdate(settings.copy(translatorMlKitEnabled = it)) }
                if (settings.translatorMlKitEnabled) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        val hasRu = mlkitDownloaded.contains("ru")
                        val hasEn = mlkitDownloaded.contains("en")
                        FilledTonalButton(
                            enabled = !mlkitBusy,
                            onClick = {
                                mlkitBusy = true
                                mlkitStatusMsg = "Загрузка пакетов RU и EN…"
                                extScope.launch {
                                    val r1 = if (!hasRu) BerryMlKitTranslator.downloadLanguagePack("ru") else true to null
                                    val r2 = if (!hasEn) BerryMlKitTranslator.downloadLanguagePack("en") else true to null
                                    mlkitDownloaded = BerryMlKitTranslator.getDownloadedLangCodes()
                                    mlkitBusy = false
                                    mlkitStatusMsg = if (r1.first && r2.first) {
                                        "Офлайн-пакеты RU и EN готовы"
                                    } else {
                                        r1.second ?: r2.second ?: "Ошибка загрузки"
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(
                                text = if (hasRu && hasEn) "RU+EN готовы" else "Скачать RU+EN",
                                fontSize = 11.sp,
                                maxLines = 1
                            )
                        }
                        if (hasRu || hasEn) {
                            OutlinedButton(
                                enabled = !mlkitBusy,
                                onClick = {
                                    mlkitBusy = true
                                    extScope.launch {
                                        if (hasRu) BerryMlKitTranslator.deleteLanguagePack("ru")
                                        if (hasEn) BerryMlKitTranslator.deleteLanguagePack("en")
                                        mlkitDownloaded = BerryMlKitTranslator.getDownloadedLangCodes()
                                        mlkitBusy = false
                                        mlkitStatusMsg = "Офлайн-пакеты удалены"
                                    }
                                }
                            ) {
                                Text("Удалить", fontSize = 11.sp, maxLines = 1)
                            }
                        }
                    }
                    if (mlkitStatusMsg != null) {
                        Text(
                            text = mlkitStatusMsg ?: "",
                            fontSize = 10.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                SettingSwitchRow(
                    "Кнопка «Google» в шторке перевода",
                    "Открывать приложение Google Переводчик через Intent",
                    settings.translatorExternalIntentEnabled
                ) { onUpdate(settings.copy(translatorExternalIntentEnabled = it)) }
            }
        }
    }
    }

    CollapsibleSettingsGroup(
        title = "Текстовые сокращения",
        summary = (if (settings.textShortcutsEnabled) "Вкл" else "Выкл") + " · Правил: \${textShortcuts.size}",
        initiallyExpanded = false
    ) {
    SettingSwitchRow(
        "Текстовые сокращения (автозамена)",
        "Подстановка текста по триггеру и пробелу (например: почт → e-mail, тел → номер)",
        settings.textShortcutsEnabled
    ) { onUpdate(settings.copy(textShortcutsEnabled = it)) }

    if (settings.textShortcutsEnabled) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = newShortcutTrigger,
                    onValueChange = onTriggerChange,
                    label = { Text("Триггер", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.weight(0.38f)
                )
                OutlinedTextField(
                    value = newShortcutReplacement,
                    onValueChange = onReplacementChange,
                    label = { Text("Замена", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.weight(0.62f)
                )
            }
            if (shortcutError != null) {
                Text(
                    text = shortcutError,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.error
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Button(onClick = onAddShortcut) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Добавить", fontSize = 12.sp)
                }
                TextButton(onClick = onResetShortcuts) {
                    Text("Сбросить примеры", fontSize = 11.sp)
                }
            }
            if (textShortcuts.isEmpty()) {
                Text(
                    text = "Список сокращений пуст. Добавьте первое правило выше.",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                textShortcuts.forEach { rule ->
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        tonalElevation = 1.dp,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onEditShortcut(rule) }
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = rule.trigger,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "→",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Text(
                                text = rule.replacement,
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(
                                onClick = { onDeleteShortcut(rule.id) },
                                modifier = Modifier.size(28.dp)
                            ) {
                                Icon(
                                    Icons.Rounded.Delete,
                                    contentDescription = "Удалить",
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
    }

    val clipContext = LocalContext.current
    CollapsibleSettingsGroup(
        title = "Приватность буфера обмена",
        summary = "Фильтр кодов: " + (if (settings.clipboardFilterSensitive) "вкл" else "выкл") +
            " · Очистка: \${BerryEngine.formatClipboardTtlLabel(BerryEngine.normalizeClipboardTtlHours(settings.clipboardTtlHours))}",
        initiallyExpanded = false
    ) {
    SettingSwitchRow(
        "Не запоминать коды и номера карт",
        "Пропускает одноразовые 2FA/SMS-коды и номера карт при копировании",
        settings.clipboardFilterSensitive
    ) { onUpdate(settings.copy(clipboardFilterSensitive = it)) }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = "Автоочистка незакреплённого буфера",
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            BerryEngine.CLIPBOARD_TTL_HOURS_OPTIONS.forEach { hours ->
                FilterChip(
                    selected = BerryEngine.normalizeClipboardTtlHours(settings.clipboardTtlHours) == hours,
                    onClick = {
                        onUpdate(settings.copy(clipboardTtlHours = hours))
                        BerryPrefs.pruneClipboardHistoryNow(clipContext)
                    },
                    label = { Text(BerryEngine.formatClipboardTtlLabel(hours), fontSize = 11.sp) }
                )
            }
        }
        Text(
            text = "Закреплённые шаблоны хранятся бессрочно и не удаляются автоматически.",
            fontSize = 10.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
    }
}

@Composable
private fun SettingsThemesTab(
    settings: BerrySettings,
    isDark: Boolean,
    isAmoled: Boolean,
    onUpdate: (BerrySettings) -> Unit
) {
    val context = LocalContext.current
    val previewTokens = resolveBerryTokens(context, settings.monetSeed, isDark, isAmoled, settings.customAccentHex)
    val autoMetrics = computeBerryMetrics(settings.keyboardHeightPercent)
    val activeAccentHex = BerryEngine.normalizeAccentHex(settings.customAccentHex)
    var accentHexInput by remember(settings.customAccentHex) {
        mutableStateOf(activeAccentHex ?: "")
    }
    var accentHexError by remember(settings.customAccentHex) { mutableStateOf(false) }

    CollapsibleSettingsGroup(
        title = "Тема и палитра Monet",
        summary = "\${settings.themeMode.titleRu} · \${settings.monetSeed.titleRu}",
        initiallyExpanded = true
    ) {
    Text(
        text = "Динамическая тема Material You",
        fontSize = 14.sp,
        fontWeight = FontWeight.SemiBold
    )
    Text(
        text = "Палитра Monet синхронизирует клавиши, лады и подсказки с обоями Android",
        fontSize = 11.sp,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )

    Row(
        modifier = Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        ThemeMode.entries.forEach { mode ->
            FilterChip(
                selected = settings.themeMode == mode,
                onClick = { onUpdate(settings.copy(themeMode = mode)) },
                label = { Text(mode.titleRu, fontSize = 11.sp, maxLines = 1) }
            )
        }
    }

    val systemSwatch = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        if (isDark) dynamicDarkColorScheme(context).primary else dynamicLightColorScheme(context).primary
    } else {
        Color(0xFF2D6A4F)
    }

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        listOf(
            MonetSeed.SAGE to Color(0xFF2D6A4F),
            MonetSeed.COBALT to Color(0xFF1D4ED8),
            MonetSeed.TERRACOTTA to Color(0xFFB4431E),
            MonetSeed.AMETHYST to Color(0xFF6D28D9),
            MonetSeed.GRAPHITE to Color(0xFF3F3F46),
            MonetSeed.SYSTEM to systemSwatch
        ).forEach { (seed, swatch) ->
            val selected = settings.monetSeed == seed
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .border(
                        width = if (selected) 2.dp else 1.dp,
                        color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                        shape = RoundedCornerShape(10.dp)
                    )
                    .clickable {
                        onUpdate(settings.copy(monetSeed = seed, customAccentHex = ""))
                    }
                    .padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(16.dp)
                        .clip(CircleShape)
                        .background(swatch)
                )
                Text(text = seed.titleRu, fontSize = 9.sp, maxLines = 1)
            }
        }
    }
    }

    CollapsibleSettingsGroup(
        title = "Ручной акцент поверх Monet",
        summary = if (activeAccentHex != null) activeAccentHex else "Из темы Monet (\${settings.monetSeed.titleRu})",
        initiallyExpanded = false
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                    Text(
                        text = "Перекрывает акцент выбранной темы. Выбор темы Monet сбрасывает ручной акцент",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                if (activeAccentHex != null) {
                    TextButton(
                        onClick = {
                            accentHexInput = ""
                            accentHexError = false
                            onUpdate(settings.copy(customAccentHex = ""))
                        },
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                    ) {
                        Text("Сбросить", fontSize = 11.sp)
                    }
                }
            }

            val mPrimary = MaterialTheme.colorScheme.primary
            val effectiveAccentArgb: Long = activeAccentHex?.let { norm ->
                val clean = norm.removePrefix("#").toLongOrNull(16) ?: 0x00A878L
                0xFF000000L or clean
            } ?: (
                0xFF000000L or
                    ((mPrimary.red * 255f).roundToInt().toLong() shl 16) or
                    ((mPrimary.green * 255f).roundToInt().toLong() shl 8) or
                    (mPrimary.blue * 255f).roundToInt().toLong()
            )
            val (accentHue, accentSatRaw, accentLightRaw) = BerryEngine.argbToHsl(effectiveAccentArgb)
            val sliderSat = if (accentSatRaw < 12f) 90f else accentSatRaw
            val sliderLight = accentLightRaw.coerceIn(15f, 92f)
            val hueBrush = Brush.horizontalGradient(
                listOf(
                    Color(0xFFFF0000),
                    Color(0xFFFFFF00),
                    Color(0xFF00FF00),
                    Color(0xFF00FFFF),
                    Color(0xFF0000FF),
                    Color(0xFFFF00FF),
                    Color(0xFFFF0000)
                )
            )
            val lightBrush = Brush.horizontalGradient(
                listOf(
                    Color(BerryEngine.hslToArgb(accentHue, sliderSat, 15f).toInt()),
                    Color(BerryEngine.hslToArgb(accentHue, sliderSat, 50f).toInt()),
                    Color(BerryEngine.hslToArgb(accentHue, sliderSat, 92f).toInt())
                )
            )

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Оттенок", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("\${accentHue.roundToInt()}°", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Box(
                    modifier = Modifier.fillMaxWidth().height(34.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(12.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(hueBrush)
                            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(6.dp))
                    )
                    Slider(
                        value = accentHue,
                        onValueChange = { nextHue ->
                            val nextHex = BerryEngine.hslToHex(nextHue, sliderSat, sliderLight)
                            accentHexInput = nextHex
                            accentHexError = false
                            onUpdate(settings.copy(customAccentHex = nextHex))
                        },
                        valueRange = 0f..360f,
                        colors = SliderDefaults.colors(
                            thumbColor = Color(BerryEngine.hslToArgb(accentHue, sliderSat, sliderLight).toInt()),
                            activeTrackColor = Color.Transparent,
                            inactiveTrackColor = Color.Transparent
                        )
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Яркость", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("\${sliderLight.roundToInt()}%", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Box(
                    modifier = Modifier.fillMaxWidth().height(34.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(12.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(lightBrush)
                            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(6.dp))
                    )
                    Slider(
                        value = sliderLight,
                        onValueChange = { nextLight ->
                            val nextHex = BerryEngine.hslToHex(accentHue, sliderSat, nextLight)
                            accentHexInput = nextHex
                            accentHexError = false
                            onUpdate(settings.copy(customAccentHex = nextHex))
                        },
                        valueRange = 15f..92f,
                        colors = SliderDefaults.colors(
                            thumbColor = Color(BerryEngine.hslToArgb(accentHue, sliderSat, sliderLight).toInt()),
                            activeTrackColor = Color.Transparent,
                            inactiveTrackColor = Color.Transparent
                        )
                    )
                }
            }

            val previewBg = MaterialTheme.colorScheme.primary
            val previewFg = MaterialTheme.colorScheme.onPrimary
            val previewBgArgb = 0xFF000000L or ((previewBg.red * 255f).roundToInt().toLong() shl 16) or ((previewBg.green * 255f).roundToInt().toLong() shl 8) or (previewBg.blue * 255f).roundToInt().toLong()
            val previewFgArgb = 0xFF000000L or ((previewFg.red * 255f).roundToInt().toLong() shl 16) or ((previewFg.green * 255f).roundToInt().toLong() shl 8) or (previewFg.blue * 255f).roundToInt().toLong()
            val previewRatio = BerryEngine.contrastRatio(previewBgArgb, previewFgArgb)
            val usesDarkOnPrimary = BerryEngine.contrastRatio(previewFgArgb, 0xFF000000L) < 2.2
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(previewBg)
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(
                            text = if (activeAccentHex != null) "Свой акцент" else "Monet",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = previewFg
                        )
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(MaterialTheme.colorScheme.primaryContainer)
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(
                            text = "Подсказка",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                }
                Text(
                    text = String.format(java.util.Locale.US, "WCAG %.1f:1 · %s", previewRatio, if (usesDarkOnPrimary) "автоподбор: тёмный текст" else "автоподбор: светлый текст"),
                    fontSize = 10.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = accentHexInput,
                    onValueChange = { raw ->
                        accentHexInput = raw.take(9)
                        accentHexError = false
                        val norm = BerryEngine.normalizeAccentHex(raw)
                        if (raw.trim().isEmpty()) {
                            onUpdate(settings.copy(customAccentHex = ""))
                        } else if (norm != null && raw.trim().removePrefix("#").length == 6) {
                            onUpdate(settings.copy(customAccentHex = norm))
                        }
                    },
                    label = { Text("HEX (#RRGGBB)", fontSize = 11.sp) },
                    isError = accentHexError,
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        val raw = accentHexInput.trim()
                        if (raw.isEmpty()) {
                            accentHexError = false
                            onUpdate(settings.copy(customAccentHex = ""))
                        } else {
                            val norm = BerryEngine.normalizeAccentHex(raw)
                            if (norm != null) {
                                accentHexInput = norm
                                accentHexError = false
                                onUpdate(settings.copy(customAccentHex = norm))
                            } else {
                                accentHexError = true
                            }
                        }
                    },
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp)
                ) {
                    Text("Ок", fontSize = 12.sp)
                }
            }

            if (accentHexError) {
                Text(
                    text = "Введите корректный цвет, например #E11D48 или #0AF",
                    fontSize = 10.sp,
                    color = MaterialTheme.colorScheme.error
                )
            }
        }
    }

    CollapsibleSettingsGroup(
        title = "Физический вид и размер",
        summary = "Key2: " + (if (settings.physicalEmulation) "вкл" else "выкл") +
            " · Высота \${settings.keyboardHeightPercent}%",
        initiallyExpanded = false
    ) {
    SettingSwitchRow(
        title = "Физическая эмуляция клавиш",
        subtitle = "Металлические лады (frets) и объёмные клавиши BlackBerry",
        checked = settings.physicalEmulation
    ) { onUpdate(settings.copy(physicalEmulation = it)) }

    Column {
        Text(
            text = "Высота клавиатуры: \${settings.keyboardHeightPercent}%",
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium
        )
        Slider(
            value = settings.keyboardHeightPercent.toFloat(),
            onValueChange = {
                val stepped = ((it / 5f).roundToInt() * 5).coerceIn(80, 130)
                onUpdate(settings.copy(keyboardHeightPercent = stepped))
            },
            valueRange = 80f..130f,
            steps = 9
        )
    }
    }

    CollapsibleSettingsGroup(
        title = "Альбомный режим и Split",
        summary = "Компакт: " + (when (settings.landscapeCompactMode) {
            "on" -> "вкл"
            "off" -> "выкл"
            else -> "авто"
        }) + " · Split: " + (when (settings.splitLayoutMode) {
            "on" -> "вкл (\${settings.splitGapPx} dp)"
            "auto" -> "авто"
            else -> "выкл"
        }),
        initiallyExpanded = false
    ) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = "Альбомная ориентация и Split-раскладка",
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            text = "Компактная высота в landscape и разделение клавиш для планшетов и больших экранов",
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = "Компактный режим (альбомная)",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("auto" to "Авто", "on" to "Вкл", "off" to "Выкл").forEach { (id, label) ->
                    FilterChip(
                        selected = settings.landscapeCompactMode == id,
                        onClick = { onUpdate(settings.copy(landscapeCompactMode = id)) },
                        label = { Text(label, fontSize = 11.sp, maxLines = 1) }
                    )
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = "Split-раскладка (планшет / альбом)",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("off" to "Выкл", "auto" to "Авто", "on" to "Вкл").forEach { (id, label) ->
                    FilterChip(
                        selected = settings.splitLayoutMode == id,
                        onClick = {
                            onUpdate(
                                settings.copy(
                                    splitLayoutMode = id,
                                    oneHandedMode = if (id == "on") "off" else settings.oneHandedMode
                                )
                            )
                        },
                        label = { Text(label, fontSize = 11.sp, maxLines = 1) }
                    )
                }
            }
        }
        if (settings.splitLayoutMode != "off") {
            Column {
                Text(
                    text = "Зазор Split: \${settings.splitGapPx} dp",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
                Slider(
                    value = settings.splitGapPx.toFloat(),
                    onValueChange = {
                        val stepped = ((it / 4f).roundToInt() * 4).coerceIn(24, 140)
                        onUpdate(settings.copy(splitGapPx = stepped))
                    },
                    valueRange = 24f..140f,
                    steps = 28
                )
            }
        }
    }
    }

    val previewFontSp = if (settings.flickChipFontSize > 0) settings.flickChipFontSize.coerceIn(10, 26).sp else autoMetrics.flickSp
    val previewWidthDp = if (settings.flickChipWidthPx > 0) settings.flickChipWidthPx.coerceIn(36, 180).dp else null
    val previewHeightDp = if (settings.flickChipHeightPx > 0) settings.flickChipHeightPx.coerceIn(16, 48).dp else null
    val previewShape = RoundedCornerShape(6.dp)
    val hasCustomChip = settings.flickChipFontSize > 0 ||
        settings.flickChipWidthPx > 0 ||
        settings.flickChipHeightPx > 0 ||
        settings.flickChipOutlined

    CollapsibleSettingsGroup(
        title = "Карточка предиктивного ввода",
        summary = if (settings.predictionMode == "strip") {
            "Скрыта (выбран режим GBoard)"
        } else {
            (if (settings.flickChipFontSize > 0) "\${settings.flickChipFontSize} sp" else "Авто") +
                " · " + (if (settings.flickChipOutlined) "Контур" else "Заливка")
        },
        initiallyExpanded = false
    ) {

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
            Text(
                text = "Карточка предиктивного ввода",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = "Шрифт, длина, высота и рамка",
                fontSize = 11.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        if (hasCustomChip) {
            TextButton(
                onClick = {
                    onUpdate(
                        settings.copy(
                            flickChipFontSize = 0,
                            flickChipWidthPx = 0,
                            flickChipHeightPx = 0,
                            flickChipOutlined = false
                        )
                    )
                },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
            ) {
                Text("Сбросить", fontSize = 11.sp)
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(previewTokens.keyboardBg)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
            .padding(vertical = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .then(if (previewWidthDp != null) Modifier.width(previewWidthDp) else Modifier)
                .then(if (previewHeightDp != null) Modifier.height(previewHeightDp) else Modifier)
                .then(
                    if (settings.flickChipOutlined) {
                        Modifier
                            .clip(previewShape)
                            .border(1.5.dp, previewTokens.flickBg, previewShape)
                    } else {
                        Modifier
                            .clip(previewShape)
                            .background(previewTokens.flickBg)
                    }
                )
                .padding(
                    horizontal = if (previewWidthDp != null) 4.dp else 8.dp,
                    vertical = if (previewHeightDp != null) 0.dp else 2.dp
                ),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "Привет",
                fontSize = previewFontSp,
                lineHeight = previewFontSp,
                fontWeight = FontWeight.SemiBold,
                color = if (settings.flickChipOutlined) previewTokens.flickBg else previewTokens.flickText,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }
    }

    SettingSwitchRow(
        title = "Прозрачная карточка (только рамка)",
        subtitle = "Без заливки и тени, только контур и текст",
        checked = settings.flickChipOutlined
    ) { onUpdate(settings.copy(flickChipOutlined = it)) }

    Column {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (settings.flickChipFontSize > 0) {
                    "Размер шрифта: \${settings.flickChipFontSize} sp"
                } else {
                    "Размер шрифта: Авто (\${autoMetrics.flickSp.value.roundToInt()} sp)"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            if (settings.flickChipFontSize > 0) {
                Text(
                    text = "Авто",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.clickable { onUpdate(settings.copy(flickChipFontSize = 0)) }
                )
            }
        }
        Slider(
            value = (if (settings.flickChipFontSize > 0) settings.flickChipFontSize else autoMetrics.flickSp.value.roundToInt()).toFloat(),
            onValueChange = {
                onUpdate(settings.copy(flickChipFontSize = it.roundToInt().coerceIn(10, 26)))
            },
            valueRange = 10f..26f,
            steps = 15
        )
    }

    Column {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (settings.flickChipWidthPx > 0) {
                    "Длина карточки: \${settings.flickChipWidthPx} dp"
                } else {
                    "Длина карточки: Авто"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            if (settings.flickChipWidthPx > 0) {
                Text(
                    text = "Авто",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.clickable { onUpdate(settings.copy(flickChipWidthPx = 0)) }
                )
            }
        }
        Slider(
            value = (if (settings.flickChipWidthPx > 0) settings.flickChipWidthPx else 84).toFloat(),
            onValueChange = {
                val stepped = ((it / 4f).roundToInt() * 4).coerceIn(36, 180)
                onUpdate(settings.copy(flickChipWidthPx = stepped))
            },
            valueRange = 36f..180f
        )
    }

    Column {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (settings.flickChipHeightPx > 0) {
                    "Высота карточки: \${settings.flickChipHeightPx} dp"
                } else {
                    "Высота карточки: Авто"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            if (settings.flickChipHeightPx > 0) {
                Text(
                    text = "Авто",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.clickable { onUpdate(settings.copy(flickChipHeightPx = 0)) }
                )
            }
        }
        Slider(
            value = (if (settings.flickChipHeightPx > 0) settings.flickChipHeightPx else 22).toFloat(),
            onValueChange = {
                val stepped = ((it / 2f).roundToInt() * 2).coerceIn(16, 48)
                onUpdate(settings.copy(flickChipHeightPx = stepped))
            },
            valueRange = 16f..48f
        )
    }
    }

    val keyTypoPreview = BerryEngine.resolveKeyTypography(settings)
    val hasCustomKeyTypo = keyTypoPreview.fontScalePercent != 100 ||
        keyTypoPreview.subLabelFontPercent != 100 ||
        keyTypoPreview.subLabelMode != "both" ||
        keyTypoPreview.bold

    CollapsibleSettingsGroup(
        title = "Шрифт, подписи и язык",
        summary = "\${keyTypoPreview.fontScalePercent}% · " + (when (keyTypoPreview.subLabelMode) {
            "primary" -> "Только язык"
            "digits" -> "Минимум"
            else -> "RU+EN"
        }) + " · \${settings.langSwitchMode.titleRu}",
        initiallyExpanded = false
    ) {

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
            Text(
                text = "Шрифт и подписи клавиш",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = "Отдельно от карточки предикта — удобно для T9 (RU + EN)",
                fontSize = 11.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        if (hasCustomKeyTypo) {
            TextButton(
                onClick = {
                    onUpdate(
                        settings.copy(
                            keyFontSizePercent = 100,
                            keySubLabelFontPercent = 100,
                            keySubLabelMode = "both",
                            keyFontBold = false
                        )
                    )
                },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
            ) {
                Text("Сбросить", fontSize = 11.sp)
            }
        }
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(previewTokens.keyboardBg)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(previewTokens.keyBg)
                .border(1.dp, previewTokens.keyBorder, RoundedCornerShape(9.dp))
        ) {
            if (keyTypoPreview.showQwertyAltLabels) {
                Text(
                    text = "@",
                    fontSize = BerryEngine.scaleKeyFont(autoMetrics.altSp.value, keyTypoPreview.subLabelScale, 6.5f, 13f).sp,
                    color = previewTokens.keySubText,
                    modifier = Modifier.align(Alignment.TopEnd).padding(top = 2.dp, end = 4.dp)
                )
            } else {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(top = 4.dp, end = 5.dp)
                        .size(3.5.dp)
                        .clip(CircleShape)
                        .background(previewTokens.keySubText.copy(alpha = 0.6f))
                )
            }
            Text(
                text = "А",
                fontSize = BerryEngine.scaleKeyFont(autoMetrics.letterSp.value, keyTypoPreview.fontScale, 11f, 23f).sp,
                fontWeight = if (keyTypoPreview.bold) FontWeight.Bold else FontWeight.Medium,
                color = previewTokens.keyText,
                modifier = Modifier.align(Alignment.Center)
            )
        }
        Box(
            modifier = Modifier
                .width(74.dp)
                .height(44.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(previewTokens.keyBg)
                .border(1.dp, previewTokens.keyBorder, RoundedCornerShape(9.dp)),
            contentAlignment = Alignment.Center
        ) {
            if (!keyTypoPreview.showT9PrimaryLetters) {
                Text(
                    text = "2",
                    fontSize = BerryEngine.scaleKeyFont(16.5f, keyTypoPreview.fontScale, 12f, 23f).sp,
                    fontWeight = FontWeight.Bold,
                    color = previewTokens.keyText
                )
            } else {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = "2",
                            fontSize = BerryEngine.scaleKeyFont(if (keyTypoPreview.showT9SecondaryLegend) 12f else 13f, keyTypoPreview.fontScale, 9.5f, 18f).sp,
                            fontWeight = FontWeight.Bold,
                            color = previewTokens.keyText
                        )
                        Text(
                            text = "АБВГ",
                            fontSize = BerryEngine.scaleKeyFont(if (keyTypoPreview.showT9SecondaryLegend) 10f else 11f, keyTypoPreview.fontScale, 8f, 15.5f).sp,
                            fontWeight = if (keyTypoPreview.bold) FontWeight.Bold else FontWeight.SemiBold,
                            color = previewTokens.keyText,
                            maxLines = 1
                        )
                    }
                    if (keyTypoPreview.showT9SecondaryLegend) {
                        Text(
                            text = "abc",
                            fontSize = BerryEngine.scaleKeyFont(9f, keyTypoPreview.subLabelScale, 7f, 13f).sp,
                            color = previewTokens.keySubText,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }

    Text("Подписи и гравировка", fontSize = 12.sp, fontWeight = FontWeight.Medium)
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf(
            "both" to "Все (RU+EN)",
            "primary" to "Только язык",
            "digits" to "Минимум"
        ).forEach { (id, label) ->
            FilterChip(
                selected = keyTypoPreview.subLabelMode == id,
                onClick = { onUpdate(settings.copy(keySubLabelMode = id)) },
                label = { Text(label, fontSize = 11.sp) }
            )
        }
    }

    SettingSwitchRow(
        title = "Жирный шрифт клавиш",
        subtitle = "Повышает читаемость букв и цифр на компактных экранах",
        checked = keyTypoPreview.bold
    ) { onUpdate(settings.copy(keyFontBold = it)) }

    Column {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Размер шрифта клавиш: \${keyTypoPreview.fontScalePercent}%",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            if (keyTypoPreview.fontScalePercent != 100) {
                Text(
                    text = "100%",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.clickable { onUpdate(settings.copy(keyFontSizePercent = 100)) }
                )
            }
        }
        Slider(
            value = keyTypoPreview.fontScalePercent.toFloat(),
            onValueChange = {
                val stepped = ((it / 5f).roundToInt() * 5).coerceIn(75, 135)
                onUpdate(settings.copy(keyFontSizePercent = stepped))
            },
            valueRange = 75f..135f
        )
    }

    Column {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Размер доп. подписей: \${keyTypoPreview.subLabelFontPercent}%",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            if (keyTypoPreview.subLabelFontPercent != 100) {
                Text(
                    text = "100%",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.clickable { onUpdate(settings.copy(keySubLabelFontPercent = 100)) }
                )
            }
        }
        Slider(
            value = keyTypoPreview.subLabelFontPercent.toFloat(),
            onValueChange = {
                val stepped = ((it / 5f).roundToInt() * 5).coerceIn(70, 140)
                onUpdate(settings.copy(keySubLabelFontPercent = stepped))
            },
            valueRange = 70f..140f
        )
    }

    HorizontalDivider()

    Text("Переключение языка (RU / EN)", fontSize = 13.sp, fontWeight = FontWeight.Medium)
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        LangSwitchMode.entries.forEach { mode ->
            FilterChip(
                selected = settings.langSwitchMode == mode,
                onClick = { onUpdate(settings.copy(langSwitchMode = mode)) },
                label = { Text(mode.titleRu, fontSize = 11.sp) }
            )
        }
    }
    }
}
`;
