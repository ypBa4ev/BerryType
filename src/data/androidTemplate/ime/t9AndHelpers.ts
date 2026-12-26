export const BERRY_IME_T9_HELPERS = `@Composable
private fun BerryT9KeypadSection(
    tokens: BerryTokens,
    metrics: BerryMetrics,
    settings: BerrySettings,
    shiftMode: String,
    enterAction: EnterAction,
    hasActiveT9Word: Boolean,
    t9InputMode: String,
    isSymbols: Boolean,
    activeDrawer: String,
    compactLandscape: Boolean,
    swipeDeletePx: Float,
    spaceSwipePx: Float,
    holdCancelPx: Float,
    altDragPx: Float,
    altCellWidthPx: Float,
    altCellGapPx: Float,
    altPopupPadPx: Float,
    onToggleT9InputMode: () -> Unit,
    onDigitTap: (String) -> Unit,
    onSymCharTap: (String) -> Unit,
    onPunctTap: () -> Unit,
    onStarTap: () -> Unit,
    onLongChar: (String) -> Unit,
    onSpaceTap: () -> Unit,
    onSwitchLang: () -> Unit,
    onBackspaceTap: () -> Unit,
    onDeleteWord: () -> Unit,
    onShiftTap: () -> Unit,
    onToggleCaps: () -> Unit,
    onSymbolsTap: () -> Unit,
    onEnterTap: () -> Unit,
    onOpenSettings: () -> Unit,
    onOpenEditor: () -> Unit,
    onOpenClipboard: () -> Unit,
    onOpenEmoji: () -> Unit,
    onLearnT9Word: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier,
        contentAlignment = Alignment.Center
    ) {
        BerryT9KeypadGrid(
            tokens = tokens,
            metrics = metrics,
            settings = settings,
            shiftMode = shiftMode,
            enterAction = enterAction,
            hasActiveT9Word = hasActiveT9Word,
            t9InputMode = t9InputMode,
            onToggleT9InputMode = onToggleT9InputMode,
            isSymbols = isSymbols,
            swipeDeletePx = swipeDeletePx,
            spaceSwipePx = spaceSwipePx,
            holdCancelPx = holdCancelPx,
            altDragPx = altDragPx,
            altCellWidthPx = altCellWidthPx,
            altCellGapPx = altCellGapPx,
            altPopupPadPx = altPopupPadPx,
            onDigitTap = onDigitTap,
            onSymCharTap = onSymCharTap,
            onPunctTap = onPunctTap,
            onStarTap = onStarTap,
            onLongChar = onLongChar,
            onSpaceTap = onSpaceTap,
            onSwitchLang = onSwitchLang,
            onBackspaceTap = onBackspaceTap,
            onDeleteWord = onDeleteWord,
            onShiftTap = onShiftTap,
            onToggleCaps = onToggleCaps,
            onSymbolsTap = onSymbolsTap,
            onEnterTap = onEnterTap,
            activeDrawer = activeDrawer,
            onOpenSettings = onOpenSettings,
            onOpenEditor = onOpenEditor,
            onOpenClipboard = onOpenClipboard,
            onOpenEmoji = onOpenEmoji,
            onLearnT9Word = onLearnT9Word,
            modifier = if (compactLandscape) {
                Modifier
                    .widthIn(max = 540.dp)
                    .fillMaxSize()
            } else {
                Modifier.fillMaxSize()
            }
        )
    }
}

@Composable
private fun BerryT9KeypadGrid(
    tokens: BerryTokens,
    metrics: BerryMetrics,
    settings: BerrySettings,
    shiftMode: String,
    enterAction: EnterAction,
    hasActiveT9Word: Boolean,
    isSymbols: Boolean,
    swipeDeletePx: Float,
    spaceSwipePx: Float,
    holdCancelPx: Float,
    altDragPx: Float,
    altCellWidthPx: Float,
    altCellGapPx: Float,
    altPopupPadPx: Float,
    onDigitTap: (String) -> Unit,
    onSymCharTap: (String) -> Unit,
    onPunctTap: () -> Unit,
    onStarTap: () -> Unit,
    onLongChar: (String) -> Unit,
    onSpaceTap: () -> Unit,
    onSwitchLang: () -> Unit,
    onBackspaceTap: () -> Unit,
    onDeleteWord: () -> Unit,
    onShiftTap: () -> Unit,
    onToggleCaps: () -> Unit,
    onSymbolsTap: () -> Unit,
    onEnterTap: () -> Unit,
    activeDrawer: String = "none",
    onOpenSettings: () -> Unit = {},
    onOpenEditor: () -> Unit = {},
    onOpenClipboard: () -> Unit = {},
    onOpenEmoji: () -> Unit = {},
    onLearnT9Word: () -> Unit = {},
    t9InputMode: String = "t9",
    onToggleT9InputMode: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val keypad = BerryEngine.getT9Keypad(settings.isRussian)
    val symbolPages = BerryEngine.getT9SymbolPages(settings.isRussian)
    val keyTypo = BerryEngine.resolveKeyTypography(settings)
    val t9MainWeight = if (keyTypo.bold) FontWeight.Bold else FontWeight.SemiBold
    val density = LocalDensity.current
    val scope = rememberCoroutineScope()
    var pressedCellId by remember { mutableStateOf<String?>(null) }
    var symPage by remember(isSymbols) { mutableIntStateOf(0) }
    var symAltPopup by remember { mutableStateOf<AltPopupOverlay?>(null) }

    val nokiaRuLabels = remember {
        mapOf(
            "1" to ".,?!:",
            "2" to "АБВГ",
            "3" to "ДЕЖЗ",
            "4" to "ИЙКЛ",
            "5" to "МНОП",
            "6" to "РСТУ",
            "7" to "ФХЦЧ",
            "8" to "ШЩЪЫ",
            "9" to "ЬЭЮЯ"
        )
    }
    val nokiaLatinLegends = remember {
        mapOf(
            "1" to "@",
            "2" to "abc",
            "3" to "def",
            "4" to "ghi",
            "5" to "jkl",
            "6" to "mno",
            "7" to "pqrs",
            "8" to "tuv",
            "9" to "wxyz"
        )
    }

    val curOnDigit by rememberUpdatedState(onDigitTap)
    val curOnSymChar by rememberUpdatedState(onSymCharTap)
    val curOnPunct by rememberUpdatedState(onPunctTap)
    val curOnStar by rememberUpdatedState(onStarTap)
    val curOnLong by rememberUpdatedState(onLongChar)
    val curOnSpace by rememberUpdatedState(onSpaceTap)
    val curOnLang by rememberUpdatedState(onSwitchLang)
    val curOnBackspace by rememberUpdatedState(onBackspaceTap)
    val curOnDeleteWord by rememberUpdatedState(onDeleteWord)
    val curOnShift by rememberUpdatedState(onShiftTap)
    val curOnCaps by rememberUpdatedState(onToggleCaps)
    val curOnSymbols by rememberUpdatedState(onSymbolsTap)
    val curOnEnter by rememberUpdatedState(onEnterTap)
    val curOnSettings by rememberUpdatedState(onOpenSettings)
    val curOnEditor by rememberUpdatedState(onOpenEditor)
    val curOnClipboard by rememberUpdatedState(onOpenClipboard)
    val curOnEmoji by rememberUpdatedState(onOpenEmoji)
    val curOnLearnT9 by rememberUpdatedState(onLearnT9Word)
    val curOnToggleT9Mode by rememberUpdatedState(onToggleT9InputMode)

    Column(
        modifier = modifier.padding(top = metrics.rowsTopPad),
        verticalArrangement = Arrangement.spacedBy(metrics.rowGap)
    ) {
        val activeSymSpecs = if (isSymbols) symbolPages[symPage] else emptyList()

        for (rowIdx in 0..3) {
            val rowHasPopup = isSymbols && symAltPopup != null && (0..2).any { c ->
                activeSymSpecs[rowIdx * 3 + c].id == symAltPopup?.keyId
            }
            val outerShape = RoundedCornerShape(if (settings.physicalEmulation) 8.dp else 12.dp)
            val innerShape = RoundedCornerShape(if (settings.physicalEmulation) 7.dp else 12.dp)

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .zIndex(if (rowHasPopup) 50f else (10 + rowIdx).toFloat()),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                // Column 0: Nokia N70 Left Utility Rail (Настр, Меню/АБВ, Правка, RU/EN)
                val leftId = "t9_left_$rowIdx"
                val isLeftPressed = pressedCellId == leftId
                val leftActive = when (rowIdx) {
                    0 -> activeDrawer == "settings"
                    1 -> isSymbols
                    2 -> activeDrawer == "editor"
                    else -> false
                }
                val leftBg = if (leftActive) tokens.primaryContainer else tokens.actionKeyBg
                val leftFg = if (leftActive) tokens.onPrimaryContainer else tokens.actionKeyText
                Box(
                    modifier = Modifier
                        .weight(0.76f)
                        .fillMaxHeight()
                        .offset(y = if (isLeftPressed) 1.5.dp else 0.dp)
                        .then(
                            if (settings.physicalEmulation) {
                                Modifier
                                    .clip(outerShape)
                                    .background(if (isLeftPressed) tokens.keyBorder else tokens.keyShadow)
                                    .padding(bottom = if (isLeftPressed) 0.5.dp else 2.dp)
                                    .clip(innerShape)
                                    .background(leftBg)
                                    .border(1.dp, tokens.keyBorder, innerShape)
                            } else {
                                Modifier
                                    .clip(innerShape)
                                    .background(leftBg)
                            }
                        )
                        .pointerInput(rowIdx, isSymbols, holdCancelPx, settings.longPressDelayMs) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                pressedCellId = leftId
                                var dx = 0f
                                var dy = 0f
                                var prevPos = down.position
                                var longTriggered = false
                                val holdJob = if (rowIdx == 3) scope.launch {
                                    delay(settings.longPressDelayMs.coerceIn(200, 700).toLong())
                                    if (hypot(dx, dy) < holdCancelPx) {
                                        longTriggered = true
                                        curOnLong("#")
                                    }
                                } else null
                                while (true) {
                                    val ev = awaitPointerEvent()
                                    val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                    if (!ch.pressed) {
                                        ch.consume()
                                        break
                                    }
                                    dx += ch.position.x - prevPos.x
                                    dy += ch.position.y - prevPos.y
                                    prevPos = ch.position
                                    if (!longTriggered && hypot(dx, dy) >= holdCancelPx) {
                                        holdJob?.cancel()
                                    }
                                    ch.consume()
                                }
                                holdJob?.cancel()
                                pressedCellId = null
                                if (!longTriggered) {
                                    when (rowIdx) {
                                        0 -> curOnSettings()
                                        1 -> curOnSymbols()
                                        2 -> curOnEditor()
                                        else -> curOnLang()
                                    }
                                }
                            }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        when (rowIdx) {
                            0 -> {
                                Icon(Icons.Rounded.Settings, "Настройки", tint = leftFg, modifier = Modifier.size(15.dp))
                                Text("Настр", fontSize = 8.5.sp, fontWeight = FontWeight.SemiBold, color = leftFg, maxLines = 1)
                            }
                            1 -> if (isSymbols) {
                                Text(if (settings.isRussian) "АБВ" else "ABC", fontSize = 10.5.sp, fontWeight = FontWeight.Bold, color = leftFg, maxLines = 1)
                            } else {
                                Icon(Icons.Rounded.GridView, "Меню", tint = leftFg, modifier = Modifier.size(15.dp))
                                Text("Меню", fontSize = 8.5.sp, fontWeight = FontWeight.SemiBold, color = leftFg, maxLines = 1)
                            }
                            2 -> {
                                Icon(Icons.Rounded.Edit, "Правка", tint = leftFg, modifier = Modifier.size(15.dp))
                                Text("Правка", fontSize = 8.5.sp, fontWeight = FontWeight.SemiBold, color = leftFg, maxLines = 1)
                            }
                            else -> {
                                Icon(Icons.Rounded.Language, "Язык", tint = leftFg, modifier = Modifier.size(13.dp))
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(tokens.primary)
                                        .padding(horizontal = 5.dp, vertical = 1.dp)
                                ) {
                                    Text(if (settings.isRussian) "RU" else "EN", fontSize = 8.5.sp, fontWeight = FontWeight.Bold, color = tokens.onPrimary, maxLines = 1)
                                }
                            }
                        }
                    }
                }

                // Columns 1..3: Center T9 Keys (Nokia N70 Dual-Legend or 2-page Symbols)
                if (isSymbols) {
                    for (colIdx in 0..2) {
                        val spec = activeSymSpecs[rowIdx * 3 + colIdx]
                        val cellId = if (spec.isSpace) "t9_0" else "t9sym_\${spec.id}"
                        val isPressed = pressedCellId == cellId
                        val activeAltOverlay = symAltPopup?.takeIf { it.keyId == spec.id }
                        val curSpec by rememberUpdatedState(spec)
                        val curCol by rememberUpdatedState(colIdx)

                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .zIndex(if (activeAltOverlay != null) 45f else 1f)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .offset(y = if (isPressed) 1.5.dp else 0.dp)
                                    .then(
                                        if (settings.physicalEmulation) {
                                            Modifier
                                                .clip(outerShape)
                                                .background(if (isPressed) tokens.keyBorder else tokens.keyShadow)
                                                .padding(bottom = if (isPressed) 0.5.dp else 2.dp)
                                                .clip(innerShape)
                                                .background(tokens.keyBg)
                                                .border(1.dp, tokens.keyBorder, innerShape)
                                        } else {
                                            Modifier
                                                .clip(innerShape)
                                                .background(tokens.keyBg)
                                        }
                                    )
                                    .pointerInput(spec.id, spec.isSpace, spaceSwipePx, holdCancelPx, altDragPx, settings.longPressDelayMs) {
                                        awaitEachGesture {
                                            val down = awaitFirstDown(requireUnconsumed = false)
                                            val s = curSpec
                                            val cIdx = curCol
                                            pressedCellId = if (s.isSpace) "t9_0" else "t9sym_\${s.id}"
                                            var dx = 0f
                                            var dy = 0f
                                            var prevPos = down.position
                                            var longTriggered = false
                                            var altPopupActive = false
                                            var activeAltChars = emptyList<String>()
                                            var activeAltAlign = "center"
                                            var activeAltDefaultIdx = 0
                                            var activeAltSelectedIdx = 0

                                            val holdJob = scope.launch {
                                                delay(settings.longPressDelayMs.coerceIn(200, 700).toLong())
                                                if (hypot(dx, dy) < holdCancelPx) {
                                                    if (s.isSpace) {
                                                        longTriggered = true
                                                        curOnLong("0")
                                                    } else if (s.popup.size == 1) {
                                                        longTriggered = true
                                                        curOnSymChar(s.popup[0])
                                                    } else if (s.popup.size > 1) {
                                                        val align = when (cIdx) {
                                                            0 -> "left"
                                                            2 -> "right"
                                                            else -> "center"
                                                        }
                                                        val (dispChars, defIdx) = BerryEngine.buildAltPopupDisplayChars(s.popup, align)
                                                        activeAltChars = dispChars
                                                        activeAltAlign = align
                                                        activeAltDefaultIdx = defIdx
                                                        activeAltSelectedIdx = defIdx
                                                        altPopupActive = true
                                                        symAltPopup = AltPopupOverlay(
                                                            keyId = s.id,
                                                            chars = dispChars,
                                                            align = align,
                                                            defaultIndex = defIdx,
                                                            selectedIndex = defIdx
                                                        )
                                                    }
                                                }
                                            }
                                            while (true) {
                                                val ev = awaitPointerEvent()
                                                val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                                if (!ch.pressed) {
                                                    ch.consume()
                                                    break
                                                }
                                                val delta = ch.position - prevPos
                                                dx += delta.x
                                                dy += delta.y
                                                prevPos = ch.position
                                                if (altPopupActive && activeAltChars.isNotEmpty()) {
                                                    val popupWidthPx = altPopupPadPx * 2f +
                                                        activeAltChars.size * altCellWidthPx +
                                                        (activeAltChars.size - 1).coerceAtLeast(0) * altCellGapPx
                                                    val popupLeftPx = when (activeAltAlign) {
                                                        "left" -> 0f
                                                        "right" -> size.width.toFloat() - popupWidthPx
                                                        else -> (size.width.toFloat() - popupWidthPx) / 2f
                                                    }
                                                    val nextIdx = BerryEngine.resolveAltPopupIndex(
                                                        pointerX = ch.position.x,
                                                        popupLeft = popupLeftPx,
                                                        popupWidth = popupWidthPx,
                                                        itemCount = activeAltChars.size,
                                                        dxFromStart = dx,
                                                        defaultIndex = activeAltDefaultIdx,
                                                        dragActivationPx = altDragPx
                                                    )
                                                    if (nextIdx != activeAltSelectedIdx) {
                                                        activeAltSelectedIdx = nextIdx
                                                        symAltPopup = symAltPopup?.copy(selectedIndex = nextIdx)
                                                    }
                                                } else if (hypot(dx, dy) >= holdCancelPx) {
                                                    holdJob.cancel()
                                                }
                                                ch.consume()
                                            }
                                            holdJob.cancel()
                                            pressedCellId = null
                                            if (symAltPopup?.keyId == s.id) {
                                                symAltPopup = null
                                            }
                                            if (altPopupActive && activeAltChars.isNotEmpty()) {
                                                val chosen = activeAltChars.getOrElse(activeAltSelectedIdx) { s.label }
                                                curOnSymChar(chosen)
                                            } else if (!longTriggered) {
                                                if (s.isSpace) {
                                                    if (settings.langSwitchMode != LangSwitchMode.BUTTON &&
                                                        abs(dx) >= spaceSwipePx && abs(dx) > abs(dy)
                                                    ) {
                                                        curOnLang()
                                                    } else {
                                                        curOnSpace()
                                                    }
                                                } else {
                                                    curOnSymChar(s.label)
                                                }
                                            }
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                if (spec.isSpace) {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Text("0", fontSize = BerryEngine.scaleKeyFont(13f, keyTypo.fontScale, 10f, 19f).sp, fontWeight = FontWeight.Bold, color = tokens.keyText, maxLines = 1)
                                        if (keyTypo.showT9PrimaryLetters) {
                                            Text("␣ (i)", fontSize = BerryEngine.scaleKeyFont(9.5f, keyTypo.subLabelScale, 7f, 13.5f).sp, fontWeight = FontWeight.Medium, color = tokens.keySubText, maxLines = 1)
                                        }
                                    }
                                } else {
                                    if (!spec.alt.isNullOrEmpty() && keyTypo.showQwertyAltLabels) {
                                        Text(
                                            text = spec.alt,
                                            fontSize = BerryEngine.scaleKeyFont(8.5f, keyTypo.subLabelScale, 6.5f, 12.5f).sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = tokens.keySubText,
                                            modifier = Modifier
                                                .align(Alignment.TopEnd)
                                                .padding(top = 2.dp, end = 4.dp),
                                            maxLines = 1
                                        )
                                    }
                                    Text(
                                        text = spec.label,
                                        fontSize = BerryEngine.scaleKeyFont(metrics.letterSp.value, keyTypo.fontScale, 12f, 23f).sp,
                                        fontWeight = t9MainWeight,
                                        color = tokens.keyText,
                                        maxLines = 1
                                    )
                                }
                            }

                            if (activeAltOverlay != null) {
                                val boxAlign = when (activeAltOverlay.align) {
                                    "left" -> Alignment.TopStart
                                    "right" -> Alignment.TopEnd
                                    else -> Alignment.TopCenter
                                }
                                val wrapAlign = when (activeAltOverlay.align) {
                                    "left" -> Alignment.Start
                                    "right" -> Alignment.End
                                    else -> Alignment.CenterHorizontally
                                }
                                Row(
                                    modifier = Modifier
                                        .align(boxAlign)
                                        .wrapContentWidth(align = wrapAlign, unbounded = true)
                                        .offset { IntOffset(0, with(density) { (-48).dp.roundToPx() }) }
                                        .zIndex(45f)
                                        .shadow(8.dp, RoundedCornerShape(14.dp))
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(tokens.stripBg)
                                        .border(1.5.dp, tokens.primary, RoundedCornerShape(14.dp))
                                        .padding(4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    activeAltOverlay.chars.forEachIndexed { idx, ch ->
                                        val selected = idx == activeAltOverlay.selectedIndex
                                        Box(
                                            modifier = Modifier
                                                .width(32.dp)
                                                .height(36.dp)
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(if (selected) tokens.primary else tokens.keyBg),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                text = ch,
                                                fontSize = (metrics.letterSp.value + 2).sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (selected) tokens.onPrimary else tokens.keyText
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else if (t9InputMode == "numpad") {
                    for (colIdx in 0..2) {
                        val nSpec = BerryEngine.T9_NUMPAD_KEYS[rowIdx * 3 + colIdx]
                        val cellId = "t9num_\${nSpec.id}"
                        val isPressed = pressedCellId == cellId
                        val curNSpec by rememberUpdatedState(nSpec)
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .offset(y = if (isPressed) 1.5.dp else 0.dp)
                                    .then(
                                        if (settings.physicalEmulation) {
                                            Modifier
                                                .clip(outerShape)
                                                .background(if (isPressed) tokens.keyBorder else tokens.keyShadow)
                                                .padding(bottom = if (isPressed) 0.5.dp else 2.dp)
                                                .clip(innerShape)
                                                .background(tokens.keyBg)
                                                .border(1.dp, tokens.keyBorder, innerShape)
                                        } else {
                                            Modifier
                                                .clip(innerShape)
                                                .background(tokens.keyBg)
                                        }
                                    )
                                    .pointerInput(nSpec.id, holdCancelPx, settings.longPressDelayMs) {
                                        awaitEachGesture {
                                            val down = awaitFirstDown(requireUnconsumed = false)
                                            val ns = curNSpec
                                            pressedCellId = "t9num_\${ns.id}"
                                            var dx = 0f
                                            var dy = 0f
                                            var prevPos = down.position
                                            var longTriggered = false
                                            val holdJob = scope.launch {
                                                delay(settings.longPressDelayMs.coerceIn(200, 700).toLong())
                                                if (hypot(dx, dy) < holdCancelPx) {
                                                    longTriggered = true
                                                    if (ns.isSpaceLong) {
                                                        curOnSpace()
                                                    } else {
                                                        curOnSymChar(ns.longChar)
                                                    }
                                                }
                                            }
                                            while (true) {
                                                val ev = awaitPointerEvent()
                                                val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                                if (!ch.pressed) {
                                                    ch.consume()
                                                    break
                                                }
                                                dx += ch.position.x - prevPos.x
                                                dy += ch.position.y - prevPos.y
                                                prevPos = ch.position
                                                if (hypot(dx, dy) >= holdCancelPx) {
                                                    holdJob.cancel()
                                                }
                                                ch.consume()
                                            }
                                            holdJob.cancel()
                                            pressedCellId = null
                                            if (!longTriggered) {
                                                curOnSymChar(ns.primary)
                                            }
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Center
                                ) {
                                    Text(
                                        text = nSpec.primary,
                                        fontSize = BerryEngine.scaleKeyFont(17f, keyTypo.fontScale, 12f, 24f).sp,
                                        fontWeight = FontWeight.Bold,
                                        color = tokens.keyText,
                                        maxLines = 1
                                    )
                                    Text(
                                        text = nSpec.secondary,
                                        fontSize = BerryEngine.scaleKeyFont(9.5f, keyTypo.subLabelScale, 7f, 13.5f).sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = tokens.keySubText,
                                        maxLines = 1
                                    )
                                }
                            }
                        }
                    }
                } else {
                    for (colIdx in 0..2) {
                        val spec = if (rowIdx < 3) {
                            keypad[rowIdx * 3 + colIdx]
                        } else {
                            when (colIdx) {
                                0 -> T9KeySpec("*", "+ ☺")
                                1 -> T9KeySpec("0", "␣ (i)")
                                else -> T9KeySpec("caps", "CAPS")
                            }
                        }
                        val cellId = "t9_\${spec.digit}"
                        val isPressed = pressedCellId == cellId
                        val isStarHighlighted = spec.digit == "*" && hasActiveT9Word
                        val isCapsKey = spec.digit == "caps"
                        val isShiftCaps = isCapsKey && shiftMode == "caps"
                        val isShiftOnce = isCapsKey && shiftMode == "once"
                        val bg = when {
                            isShiftCaps -> tokens.primary
                            isShiftOnce || isStarHighlighted -> tokens.primaryContainer
                            else -> tokens.keyBg
                        }
                        val fg = when {
                            isShiftCaps -> tokens.onPrimary
                            isShiftOnce || isStarHighlighted -> tokens.onPrimaryContainer
                            else -> tokens.keyText
                        }
                        val subFg = when {
                            isShiftCaps -> tokens.onPrimary.copy(alpha = 0.85f)
                            isShiftOnce || isStarHighlighted -> tokens.onPrimaryContainer.copy(alpha = 0.85f)
                            else -> tokens.keySubText
                        }
                        val curDigit by rememberUpdatedState(spec.digit)

                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .offset(y = if (isPressed) 1.5.dp else 0.dp)
                                .then(
                                    if (settings.physicalEmulation) {
                                        Modifier
                                            .clip(outerShape)
                                            .background(if (isPressed) tokens.keyBorder else tokens.keyShadow)
                                            .padding(bottom = if (isPressed) 0.5.dp else 2.dp)
                                            .clip(innerShape)
                                            .background(bg)
                                            .border(1.dp, tokens.keyBorder, innerShape)
                                    } else {
                                        Modifier
                                            .clip(innerShape)
                                            .background(bg)
                                    }
                                )
                                .pointerInput(spec.digit, spaceSwipePx, holdCancelPx, settings.longPressDelayMs) {
                                    awaitEachGesture {
                                        val down = awaitFirstDown(requireUnconsumed = false)
                                        val d = curDigit
                                        pressedCellId = "t9_$d"
                                        var dx = 0f
                                        var dy = 0f
                                        var prevPos = down.position
                                        var longTriggered = false
                                        val holdJob = scope.launch {
                                            delay(settings.longPressDelayMs.coerceIn(200, 700).toLong())
                                            if (hypot(dx, dy) < holdCancelPx) {
                                                longTriggered = true
                                                when (d) {
                                                    "*" -> curOnEmoji()
                                                    "caps" -> curOnCaps()
                                                    else -> curOnLong(d)
                                                }
                                            }
                                        }
                                        while (true) {
                                            val ev = awaitPointerEvent()
                                            val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                            if (!ch.pressed) {
                                                ch.consume()
                                                break
                                            }
                                            val delta = ch.position - prevPos
                                            dx += delta.x
                                            dy += delta.y
                                            prevPos = ch.position
                                            if (hypot(dx, dy) >= holdCancelPx) {
                                                holdJob.cancel()
                                            }
                                            ch.consume()
                                        }
                                        holdJob.cancel()
                                        pressedCellId = null
                                        if (!longTriggered) {
                                            when {
                                                d == "0" && settings.langSwitchMode != LangSwitchMode.BUTTON &&
                                                    abs(dx) >= spaceSwipePx && abs(dx) > abs(dy) -> curOnLang()
                                                d == "1" -> curOnPunct()
                                                d == "*" -> curOnStar()
                                                d == "0" -> curOnSpace()
                                                d == "caps" -> curOnShift()
                                                else -> curOnDigit(d)
                                            }
                                        }
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center
                            ) {
                                when (spec.digit) {
                                    "*" -> {
                                        Text("*", fontSize = BerryEngine.scaleKeyFont(14f, keyTypo.fontScale, 11f, 21f).sp, fontWeight = FontWeight.Bold, color = fg, maxLines = 1)
                                        Text(
                                            if (hasActiveT9Word) "след." else "+ ☺",
                                            fontSize = BerryEngine.scaleKeyFont(9.5f, keyTypo.subLabelScale, 7f, 13.5f).sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = subFg,
                                            maxLines = 1
                                        )
                                    }
                                    "0" -> {
                                        Text("0", fontSize = BerryEngine.scaleKeyFont(13f, keyTypo.fontScale, 10f, 19f).sp, fontWeight = FontWeight.Bold, color = fg, maxLines = 1)
                                        if (keyTypo.showT9PrimaryLetters) {
                                            Text("␣ (i)", fontSize = BerryEngine.scaleKeyFont(9.5f, keyTypo.subLabelScale, 7f, 13.5f).sp, fontWeight = FontWeight.Medium, color = subFg, maxLines = 1)
                                        }
                                    }
                                    "caps" -> {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            BerryShiftIcon(shiftMode = shiftMode, tint = fg, modifier = Modifier.size(12.dp))
                                            Text("CAPS", fontSize = BerryEngine.scaleKeyFont(9.5f, keyTypo.fontScale, 7.5f, 13.5f).sp, fontWeight = FontWeight.Bold, color = fg, maxLines = 1)
                                        }
                                        if (keyTypo.showT9PrimaryLetters) {
                                            Text("#", fontSize = BerryEngine.scaleKeyFont(9.5f, keyTypo.subLabelScale, 7f, 13.5f).sp, fontWeight = FontWeight.SemiBold, color = subFg, maxLines = 1)
                                        }
                                    }
                                    else -> {
                                        if (!keyTypo.showT9PrimaryLetters && spec.digit != "1") {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(2.dp)
                                            ) {
                                                Text(spec.digit, fontSize = BerryEngine.scaleKeyFont(16.5f, keyTypo.fontScale, 12f, 24f).sp, fontWeight = FontWeight.Bold, color = fg, maxLines = 1)
                                                if (spec.digit == "5") {
                                                    Text("•", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = tokens.primary, maxLines = 1)
                                                }
                                            }
                                        } else {
                                            val primaryLabel = if (settings.isRussian) {
                                                val raw = nokiaRuLabels[spec.digit] ?: spec.letters
                                                if (shiftMode == "off") raw else raw.uppercase()
                                            } else {
                                                if (spec.digit == "1") ".,?!:"
                                                else if (shiftMode == "off") spec.letters.lowercase()
                                                else spec.letters.uppercase()
                                            }
                                            val subLegend = if (settings.isRussian) {
                                                nokiaLatinLegends[spec.digit] ?: ""
                                            } else if (spec.digit == "1") "@" else ""
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(3.dp)
                                            ) {
                                                Text(
                                                    spec.digit,
                                                    fontSize = BerryEngine.scaleKeyFont(if (keyTypo.showT9SecondaryLegend) 12f else 13f, keyTypo.fontScale, 9.5f, 18.5f).sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = fg,
                                                    maxLines = 1
                                                )
                                                Text(
                                                    text = primaryLabel,
                                                    fontSize = BerryEngine.scaleKeyFont(if (keyTypo.showT9SecondaryLegend) 10f else 11f, keyTypo.fontScale, 8f, 16f).sp,
                                                    fontWeight = t9MainWeight,
                                                    color = if (spec.digit == "1") tokens.primary else fg,
                                                    maxLines = 1,
                                                    softWrap = false
                                                )
                                                if (spec.digit == "5") {
                                                    Text("•", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = tokens.primary, maxLines = 1)
                                                }
                                            }
                                            if (subLegend.isNotEmpty() && keyTypo.showT9SecondaryLegend) {
                                                Text(
                                                    text = subLegend,
                                                    fontSize = BerryEngine.scaleKeyFont(9f, keyTypo.subLabelScale, 7f, 13.5f).sp,
                                                    fontWeight = FontWeight.Medium,
                                                    color = subFg,
                                                    maxLines = 1,
                                                    softWrap = false
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Column 4: Nokia N70 Right Action Rail (+T9 / 1/2, Буфер, C/Del, ↵ Ввод)
                val actionId = "t9_act_$rowIdx"
                val isActionPressed = pressedCellId == actionId
                val isEnter = rowIdx == 3
                val isSymPageActive = isSymbols && rowIdx == 0 && symPage == 1
                val isLearnActive = !isSymbols && rowIdx == 0 && t9InputMode == "t9" && hasActiveT9Word
                val isMultitapActive = !isSymbols && rowIdx == 0 && t9InputMode != "t9"
                val isClipActive = rowIdx == 1 && activeDrawer == "clipboard"
                val actBg = when {
                    isEnter -> if (enterAction.isPrimaryAccent) tokens.primary else tokens.primaryContainer
                    isMultitapActive -> tokens.primary
                    isSymPageActive || isLearnActive || isClipActive -> tokens.primaryContainer
                    else -> tokens.actionKeyBg
                }
                val actFg = when {
                    isEnter -> if (enterAction.isPrimaryAccent) tokens.onPrimary else tokens.onPrimaryContainer
                    isMultitapActive -> tokens.onPrimary
                    isSymPageActive || isLearnActive || isClipActive -> tokens.onPrimaryContainer
                    else -> tokens.actionKeyText
                }

                Box(
                    modifier = Modifier
                        .weight(0.76f)
                        .fillMaxHeight()
                        .offset(y = if (isActionPressed) 1.5.dp else 0.dp)
                        .then(
                            if (settings.physicalEmulation) {
                                Modifier
                                    .clip(outerShape)
                                    .background(if (isActionPressed) tokens.keyBorder else tokens.keyShadow)
                                    .padding(bottom = if (isActionPressed) 0.5.dp else 2.dp)
                                    .clip(innerShape)
                                    .background(actBg)
                                    .border(1.dp, tokens.keyBorder, innerShape)
                            } else {
                                Modifier
                                    .clip(innerShape)
                                    .background(actBg)
                            }
                        )
                        .pointerInput(rowIdx, isSymbols, swipeDeletePx, holdCancelPx, settings.longPressDelayMs) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                pressedCellId = actionId
                                var dx = 0f
                                var dy = 0f
                                var prevPos = down.position
                                var longTriggered = false
                                val t9HoldMs = settings.longPressDelayMs.coerceIn(200, 700).toLong()
                                val holdJob = if (rowIdx == 2) scope.launch {
                                    delay(t9HoldMs)
                                    if (hypot(dx, dy) < holdCancelPx) {
                                        longTriggered = true
                                        var rep = 0
                                        while (isActive) {
                                            curOnBackspace()
                                            delay(BerryEngine.computeBackspaceRepeatDelayMs(rep))
                                            rep++
                                        }
                                    }
                                } else null
                                while (true) {
                                    val ev = awaitPointerEvent()
                                    val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                    if (!ch.pressed) {
                                        ch.consume()
                                        break
                                    }
                                    dx += ch.position.x - prevPos.x
                                    dy += ch.position.y - prevPos.y
                                    prevPos = ch.position
                                    if (!longTriggered && hypot(dx, dy) >= holdCancelPx) {
                                        holdJob?.cancel()
                                    }
                                    ch.consume()
                                }
                                holdJob?.cancel()
                                pressedCellId = null
                                if (!longTriggered) {
                                    when (rowIdx) {
                                        0 -> if (isSymbols) {
                                            symPage = if (symPage == 0) 1 else 0
                                        } else if (t9InputMode == "t9" && hasActiveT9Word) {
                                            curOnLearnT9()
                                        } else {
                                            curOnToggleT9Mode()
                                        }
                                        1 -> curOnClipboard()
                                        2 -> if (dx <= -swipeDeletePx && abs(dx) > abs(dy) * 1.2f) {
                                            curOnDeleteWord()
                                        } else {
                                            curOnBackspace()
                                        }
                                        else -> curOnEnter()
                                    }
                                }
                            }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        when (rowIdx) {
                            0 -> if (isSymbols) {
                                Text(
                                    text = if (symPage == 0) "1/2" else "2/2",
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = actFg,
                                    maxLines = 1
                                )
                            } else if (t9InputMode == "t9" && hasActiveT9Word) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("+", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = actFg)
                                    Icon(Icons.Rounded.School, "Запомнить слово T9", tint = actFg, modifier = Modifier.size(13.dp))
                                }
                                Text("T9", fontSize = 8.5.sp, fontWeight = FontWeight.Bold, color = actFg, maxLines = 1)
                            } else {
                                val mtLabel = if (settings.isRussian) "АБВ" else "ABC"
                                val topModeLabel = when (t9InputMode) {
                                    "numpad" -> "123"
                                    "multitap" -> mtLabel
                                    else -> "T9"
                                }
                                val subModeLabel = when (t9InputMode) {
                                    "numpad" -> "→ T9"
                                    "multitap" -> "↔ 123"
                                    else -> "↔ $mtLabel"
                                }
                                Text(
                                    text = topModeLabel,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = actFg,
                                    maxLines = 1
                                )
                                Text(
                                    text = subModeLabel,
                                    fontSize = 7.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = actFg.copy(alpha = 0.85f),
                                    maxLines = 1
                                )
                            }
                            1 -> {
                                Icon(Icons.Rounded.ContentPaste, "Буфер обмена", tint = actFg, modifier = Modifier.size(14.dp))
                                Text("Буфер", fontSize = 8.5.sp, fontWeight = FontWeight.SemiBold, color = actFg, maxLines = 1)
                            }
                            2 -> {
                                Icon(Icons.AutoMirrored.Rounded.Backspace, "Удалить", tint = actFg, modifier = Modifier.size(14.dp))
                                Text("C / Del", fontSize = 8.5.sp, fontWeight = FontWeight.SemiBold, color = actFg, maxLines = 1)
                            }
                            else -> {
                                val enterIcon = when (enterAction) {
                                    EnterAction.SEARCH -> Icons.Rounded.Search
                                    EnterAction.SEND -> Icons.AutoMirrored.Rounded.Send
                                    EnterAction.GO -> Icons.AutoMirrored.Rounded.ArrowForward
                                    EnterAction.NEXT -> Icons.Rounded.KeyboardTab
                                    EnterAction.PREVIOUS -> Icons.AutoMirrored.Rounded.ArrowBack
                                    EnterAction.DONE -> Icons.Rounded.Check
                                    EnterAction.ENTER -> Icons.AutoMirrored.Rounded.KeyboardReturn
                                }
                                Icon(enterIcon, enterAction.labelRu, tint = actFg, modifier = Modifier.size(14.dp))
                                Text("Ввод", fontSize = 8.5.sp, fontWeight = FontWeight.SemiBold, color = actFg, maxLines = 1)
                            }
                        }
                    }
                }
            }

            if (settings.physicalEmulation && rowIdx < 3) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 4.dp)
                        .height(metrics.fretHeight)
                        .clip(RoundedCornerShape(2.dp))
                        .background(tokens.fretBar)
                )
            }
        }
    }
}

@Composable
private fun BerryOneHandedGutter(
    isLeftHanded: Boolean,
    tokens: BerryTokens,
    onExpand: () -> Unit,
    onFlip: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .width(42.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(tokens.stripBg)
            .border(1.dp, tokens.keyBorder, RoundedCornerShape(12.dp))
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterVertically)
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(tokens.keyBg)
                .clickable(onClick = onExpand),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.OpenInFull,
                contentDescription = "Развернуть на всю ширину",
                tint = tokens.keyText,
                modifier = Modifier.size(18.dp)
            )
        }
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(tokens.primaryContainer)
                .clickable(onClick = onFlip),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.SwapHoriz,
                contentDescription = if (isLeftHanded) "Сдвинуть вправо" else "Сдвинуть влево",
                tint = tokens.onPrimaryContainer,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

@Composable
private fun ToolbarIconButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    tokens: BerryTokens,
    modifier: Modifier,
    height: Dp = 30.dp,
    onClick: () -> Unit
) {
    Box(
        modifier = modifier
            .height(height)
            .clip(RoundedCornerShape(9.dp))
            .background(if (active) tokens.primaryContainer else Color.Transparent)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (active) tokens.onPrimaryContainer else tokens.keySubText,
            modifier = Modifier.size(17.dp)
        )
    }
}

@Composable
private fun BerryShiftIcon(
    shiftMode: String,
    tint: Color,
    modifier: Modifier = Modifier
) {
    val desc = when (shiftMode) {
        "caps" -> "Caps Lock включён"
        "once" -> "Заглавная первая буква"
        else -> "Строчные буквы"
    }
    Canvas(
        modifier = modifier.semantics {
            contentDescription = desc
        }
    ) {
        val w = size.width
        val h = size.height
        val arrowPath = Path()
        when (shiftMode) {
            "caps" -> {
                arrowPath.moveTo(0.500f * w, 0.104f * h)
                arrowPath.lineTo(0.854f * w, 0.467f * h)
                arrowPath.lineTo(0.646f * w, 0.467f * h)
                arrowPath.lineTo(0.646f * w, 0.688f * h)
                arrowPath.lineTo(0.354f * w, 0.688f * h)
                arrowPath.lineTo(0.354f * w, 0.467f * h)
                arrowPath.lineTo(0.146f * w, 0.467f * h)
                arrowPath.close()
                drawPath(path = arrowPath, color = tint, style = Fill)
                drawRoundRect(
                    color = tint,
                    topLeft = Offset(0.354f * w, 0.783f * h),
                    size = Size(0.292f * w, 0.117f * h),
                    cornerRadius = CornerRadius(0.025f * w, 0.025f * h)
                )
            }
            "once" -> {
                arrowPath.moveTo(0.500f * w, 0.146f * h)
                arrowPath.lineTo(0.854f * w, 0.521f * h)
                arrowPath.lineTo(0.646f * w, 0.521f * h)
                arrowPath.lineTo(0.646f * w, 0.833f * h)
                arrowPath.lineTo(0.354f * w, 0.833f * h)
                arrowPath.lineTo(0.354f * w, 0.521f * h)
                arrowPath.lineTo(0.146f * w, 0.521f * h)
                arrowPath.close()
                drawPath(path = arrowPath, color = tint, style = Fill)
            }
            else -> {
                arrowPath.moveTo(0.500f * w, 0.167f * h)
                arrowPath.lineTo(0.833f * w, 0.521f * h)
                arrowPath.lineTo(0.638f * w, 0.521f * h)
                arrowPath.lineTo(0.638f * w, 0.813f * h)
                arrowPath.lineTo(0.362f * w, 0.813f * h)
                arrowPath.lineTo(0.362f * w, 0.521f * h)
                arrowPath.lineTo(0.167f * w, 0.521f * h)
                arrowPath.close()
                drawPath(
                    path = arrowPath,
                    color = tint,
                    style = Stroke(
                        width = w * (2.0f / 24f),
                        cap = StrokeCap.Round,
                        join = StrokeJoin.Round
                    )
                )
            }
        }
    }
}
`;
