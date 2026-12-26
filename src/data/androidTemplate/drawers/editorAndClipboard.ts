export const BERRY_DRAWERS_EDITOR_CLIPBOARD = `@Composable
fun BerryEditorDrawer(
    tokens: BerryTokens,
    onMoveCursor: (Int, Boolean) -> Unit,
    onMoveLine: (Int, Boolean) -> Unit,
    onJumpEdge: (Boolean, Boolean) -> Unit,
    onSelectAll: () -> Unit,
    onCopy: () -> Unit,
    onCut: () -> Unit,
    onPaste: () -> Unit,
    onDeleteWord: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    var selectMode by remember { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    var copiedFlag by remember { mutableStateOf(false) }
    var knobDragging by remember { mutableStateOf(false) }
    var targetKnobX by remember { mutableFloatStateOf(0f) }
    var targetKnobY by remember { mutableFloatStateOf(0f) }

    val knobX by animateFloatAsState(
        targetValue = targetKnobX,
        animationSpec = if (knobDragging) spring(stiffness = Spring.StiffnessHigh) else spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMedium),
        label = "joystickX"
    )
    val knobY by animateFloatAsState(
        targetValue = targetKnobY,
        animationSpec = if (knobDragging) spring(stiffness = Spring.StiffnessHigh) else spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMedium),
        label = "joystickY"
    )

    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val latestSelectMode by rememberUpdatedState(selectMode)
    val latestOnMoveCursor by rememberUpdatedState(onMoveCursor)
    val latestOnMoveLine by rememberUpdatedState(onMoveLine)

    LaunchedEffect(copiedFlag) {
        if (copiedFlag) {
            delay(1200L)
            copiedFlag = false
        }
    }

    val isDark = tokens.keyboardBg.luminance() < 0.5f
    val trackBg = if (isDark) {
        lerp(tokens.keyboardBg, Color.Black, 0.36f)
    } else {
        lerp(tokens.keyboardBg, Color.Black, 0.08f)
    }
    val trackBorder = if (isDark) Color.White.copy(alpha = 0.06f) else Color.Black.copy(alpha = 0.08f)
    val topCornerBg = if (isDark) Color.White.copy(alpha = 0.34f) else Color.Black.copy(alpha = 0.12f)
    val topCornerFg = if (isDark) Color(0xFF11161C) else tokens.keyText
    val arrowCircleBg = if (isDark) Color(0xFFF8FAFC) else tokens.keyBg
    val arrowCircleFg = if (isDark) Color(0xFF334155) else tokens.keyText
    val knobOuterBg = if (isDark) Color(0xFF7B8A97) else tokens.actionKeyBg
    val knobRingColor = if (isDark) Color.White.copy(alpha = 0.25f) else Color.Black.copy(alpha = 0.18f)
    val knobInnerBg = if (isDark) Color.White.copy(alpha = 0.08f) else Color.White.copy(alpha = 0.32f)
    val activeRingColor = if (isDark) Color(0xFF0F172A).copy(alpha = 0.26f) else Color.White.copy(alpha = 0.42f)
    val bottomCircleBg = if (isDark) Color.White else tokens.keyBg
    val bottomCircleFg = if (isDark) Color(0xFF1E293B) else tokens.keyText

    val stepXPx = with(density) { 12.dp.toPx() }
    val stepYPx = with(density) { 22.dp.toPx() }
    val maxDragPx = with(density) { 14.dp.toPx() }

    Box(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 6.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left column: Copy (top) & Selection Mode toggle (bottom)
            Column(
                modifier = Modifier
                    .fillMaxHeight()
                    .padding(vertical = 4.dp),
                verticalArrangement = Arrangement.SpaceBetween,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(if (copiedFlag) tokens.primaryContainer else topCornerBg)
                        .border(1.dp, trackBorder, CircleShape)
                        .clickable {
                            onCopy()
                            copiedFlag = true
                        },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (copiedFlag) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                        contentDescription = if (copiedFlag) "Скопировано" else "Копировать",
                        tint = if (copiedFlag) tokens.onPrimaryContainer else topCornerFg,
                        modifier = Modifier.size(21.dp)
                    )
                }

                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .shadow(4.dp, CircleShape)
                        .clip(CircleShape)
                        .background(if (selectMode) tokens.primary else bottomCircleBg)
                        .then(
                            if (selectMode) Modifier.border(3.dp, tokens.primaryContainer, CircleShape) else Modifier
                        )
                        .clickable { selectMode = !selectMode },
                    contentAlignment = Alignment.Center
                ) {
                    EditorSelectionModeIcon(
                        tint = if (selectMode) tokens.onPrimary else bottomCircleFg,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }

            // Center: Pill-shaped Cross Track + 4 Circular Arrow Tips + Concentric Joystick Knob
            BoxWithConstraints(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight(),
                contentAlignment = Alignment.Center
            ) {
                val crossHeight = minOf(maxHeight, 196.dp)
                val crossWidth = minOf(maxWidth, 218.dp)
                val armThickness = 56.dp

                Box(
                    modifier = Modifier.size(width = crossWidth, height = crossHeight),
                    contentAlignment = Alignment.Center
                ) {
                    // Vertical pill bar
                    Box(
                        modifier = Modifier
                            .width(armThickness)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(50))
                            .background(trackBg)
                    )
                    // Horizontal pill bar
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(armThickness)
                            .clip(RoundedCornerShape(50))
                            .background(trackBg)
                    )

                    // Up Arrow
                    EditorRepeatableArrowButton(
                        icon = Icons.Rounded.KeyboardArrowUp,
                        desc = "Курсор вверх",
                        bg = arrowCircleBg,
                        fg = arrowCircleFg,
                        scope = scope,
                        onStep = { latestOnMoveLine(-1, latestSelectMode) },
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 9.dp)
                    )
                    // Down Arrow
                    EditorRepeatableArrowButton(
                        icon = Icons.Rounded.KeyboardArrowDown,
                        desc = "Курсор вниз",
                        bg = arrowCircleBg,
                        fg = arrowCircleFg,
                        scope = scope,
                        onStep = { latestOnMoveLine(1, latestSelectMode) },
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(bottom = 9.dp)
                    )
                    // Left Arrow
                    EditorRepeatableArrowButton(
                        icon = Icons.AutoMirrored.Rounded.KeyboardArrowLeft,
                        desc = "Курсор влево",
                        bg = arrowCircleBg,
                        fg = arrowCircleFg,
                        scope = scope,
                        onStep = { latestOnMoveCursor(-1, latestSelectMode) },
                        modifier = Modifier
                            .align(Alignment.CenterStart)
                            .padding(start = 9.dp)
                    )
                    // Right Arrow
                    EditorRepeatableArrowButton(
                        icon = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                        desc = "Курсор вправо",
                        bg = arrowCircleBg,
                        fg = arrowCircleFg,
                        scope = scope,
                        onStep = { latestOnMoveCursor(1, latestSelectMode) },
                        modifier = Modifier
                            .align(Alignment.CenterEnd)
                            .padding(end = 9.dp)
                    )

                    // Concentric Circular Joystick / Trackpad Knob
                    Box(
                        modifier = Modifier
                            .offset { IntOffset(knobX.roundToInt(), knobY.roundToInt()) }
                            .size(64.dp)
                            .shadow(6.dp, CircleShape)
                            .clip(CircleShape)
                            .background(if (selectMode) tokens.primary else knobOuterBg)
                            .then(
                                if (selectMode) Modifier.border(3.dp, tokens.primaryContainer, CircleShape) else Modifier
                            )
                            .pointerInput(Unit) {
                                awaitEachGesture {
                                    val down = awaitFirstDown(requireUnconsumed = false)
                                    knobDragging = true
                                    var accX = 0f
                                    var accY = 0f
                                    var totalDx = 0f
                                    var totalDy = 0f
                                    var moved = false
                                    while (true) {
                                        val event = awaitPointerEvent()
                                        val change = event.changes.firstOrNull { it.id == down.id }
                                        if (change == null || !change.pressed) {
                                            break
                                        }
                                        val dx = change.position.x - change.previousPosition.x
                                        val dy = change.position.y - change.previousPosition.y
                                        totalDx += dx
                                        totalDy += dy
                                        targetKnobX = (totalDx * 0.45f).coerceIn(-maxDragPx, maxDragPx)
                                        targetKnobY = (totalDy * 0.45f).coerceIn(-maxDragPx, maxDragPx)

                                        val diffX = totalDx - accX
                                        val diffY = totalDy - accY
                                        if (abs(diffX) >= stepXPx) {
                                            val steps = (diffX / stepXPx).toInt()
                                            if (steps != 0) {
                                                accX += steps * stepXPx
                                                moved = true
                                                latestOnMoveCursor(steps, latestSelectMode)
                                            }
                                        }
                                        if (abs(diffY) >= stepYPx) {
                                            val dir = if (diffY < 0f) -1 else 1
                                            accY += dir * stepYPx
                                            moved = true
                                            latestOnMoveLine(dir, latestSelectMode)
                                        }
                                        change.consume()
                                    }
                                    knobDragging = false
                                    targetKnobX = 0f
                                    targetKnobY = 0f
                                    if (!moved) {
                                        selectMode = !selectMode
                                    }
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        val ringTint = if (selectMode) activeRingColor else knobRingColor
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(CircleShape)
                                .background(if (selectMode) Color.White.copy(alpha = 0.12f) else knobInnerBg)
                                .border(2.dp, ringTint, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(30.dp)
                                    .clip(CircleShape)
                                    .border(1.5.dp, ringTint, CircleShape)
                            )
                        }
                    }
                }
            }

            // Right column: Paste (top) & More Menu (bottom)
            Column(
                modifier = Modifier
                    .fillMaxHeight()
                    .padding(vertical = 4.dp),
                verticalArrangement = Arrangement.SpaceBetween,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(topCornerBg)
                        .border(1.dp, trackBorder, CircleShape)
                        .clickable(onClick = onPaste),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.ContentPaste,
                        contentDescription = "Вставить",
                        tint = topCornerFg,
                        modifier = Modifier.size(21.dp)
                    )
                }

                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .shadow(4.dp, CircleShape)
                        .clip(CircleShape)
                        .background(if (menuOpen) tokens.primaryContainer else bottomCircleBg)
                        .clickable { menuOpen = !menuOpen },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.MoreVert,
                        contentDescription = "Ещё",
                        tint = if (menuOpen) tokens.onPrimaryContainer else bottomCircleFg,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
        }

        // In-bounds Floating More Actions Menu (safe inside InputMethodService windows)
        if (menuOpen) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clickable { menuOpen = false }
            )
            Column(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 2.dp, bottom = 56.dp)
                    .width(172.dp)
                    .shadow(8.dp, RoundedCornerShape(16.dp))
                    .clip(RoundedCornerShape(16.dp))
                    .background(tokens.keyBg)
                    .border(1.dp, tokens.keyBorder, RoundedCornerShape(16.dp))
                    .padding(vertical = 4.dp)
            ) {
                val items = listOf(
                    "Выбрать всё" to { selectMode = true; onSelectAll() },
                    "Вырезать" to { onCut(); selectMode = false },
                    "В начало" to { onJumpEdge(true, selectMode) },
                    "В конец" to { onJumpEdge(false, selectMode) },
                    "Удалить слово" to onDeleteWord,
                    "АБВ (к клавиатуре)" to onClose
                )
                items.forEach { (label, action) ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                menuOpen = false
                                action()
                            }
                            .padding(horizontal = 14.dp, vertical = 7.dp),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        Text(
                            text = label,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = tokens.keyText,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun EditorSelectionModeIcon(
    tint: Color,
    modifier: Modifier = Modifier
) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val strokePx = w * 0.085f
        // Filled left box
        drawRoundRect(
            color = tint,
            topLeft = Offset(w * 0.12f, h * 0.29f),
            size = Size(w * 0.31f, h * 0.42f),
            cornerRadius = CornerRadius(w * 0.04f, w * 0.04f)
        )
        // Outlined right box
        drawRoundRect(
            color = tint,
            topLeft = Offset(w * 0.57f, h * 0.29f),
            size = Size(w * 0.31f, h * 0.42f),
            cornerRadius = CornerRadius(w * 0.04f, w * 0.04f),
            style = Stroke(width = strokePx)
        )
        // Center I-beam cursor
        drawLine(
            color = tint,
            start = Offset(w * 0.5f, h * 0.16f),
            end = Offset(w * 0.5f, h * 0.84f),
            strokeWidth = strokePx,
            cap = StrokeCap.Round
        )
        drawLine(
            color = tint,
            start = Offset(w * 0.39f, h * 0.16f),
            end = Offset(w * 0.61f, h * 0.16f),
            strokeWidth = strokePx,
            cap = StrokeCap.Round
        )
        drawLine(
            color = tint,
            start = Offset(w * 0.39f, h * 0.84f),
            end = Offset(w * 0.61f, h * 0.84f),
            strokeWidth = strokePx,
            cap = StrokeCap.Round
        )
    }
}

@Composable
private fun EditorRepeatableArrowButton(
    icon: ImageVector,
    desc: String,
    bg: Color,
    fg: Color,
    scope: kotlinx.coroutines.CoroutineScope,
    onStep: () -> Unit,
    modifier: Modifier = Modifier
) {
    val latestOnStep by rememberUpdatedState(onStep)
    var pressed by remember { mutableStateOf(false) }

    Box(
        modifier = modifier
            .size(36.dp)
            .scale(if (pressed) 0.90f else 1f)
            .shadow(2.dp, CircleShape)
            .clip(CircleShape)
            .background(bg)
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    pressed = true
                    latestOnStep()
                    val repeatJob: Job = scope.launch {
                        delay(340L)
                        while (isActive) {
                            latestOnStep()
                            delay(75L)
                        }
                    }
                    try {
                        while (true) {
                            val event = awaitPointerEvent()
                            val change = event.changes.firstOrNull { it.id == down.id }
                            if (change == null || !change.pressed) break
                        }
                    } finally {
                        repeatJob.cancel()
                        pressed = false
                    }
                }
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, desc, tint = fg, modifier = Modifier.size(22.dp))
    }
}

@Composable
fun BerryClipboardDrawer(
    tokens: BerryTokens,
    items: List<ClipboardEntry>,
    searchQuery: String = "",
    onOpenSearch: (() -> Unit)? = null,
    onClearSearch: (() -> Unit)? = null,
    onPasteItem: (String) -> Unit,
    onTogglePinItem: (String) -> Unit,
    onRemoveItem: (String) -> Unit,
    onClearAll: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    var filterMode by remember { mutableStateOf("all") }
    val allUnpinnedCount = remember(items) { items.count { !it.pinned } }
    val pinnedCount = items.size - allUnpinnedCount
    val emailCount = remember(items) { items.count { BerryEngine.extractEmailAddress(it.text) != null } }
    val urlCount = remember(items) { items.count { BerryEngine.isLikelyUrlEntry(it.text) } }
    val filteredItems = remember(items, searchQuery, filterMode) {
        BerryEngine.filterClipboardEntries(items, searchQuery, filterMode)
    }
    val pinnedItems = remember(filteredItems) { filteredItems.filter { it.pinned } }
    val unpinnedItems = remember(filteredItems) { filteredItems.filter { !it.pinned } }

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
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Буфер (\${items.size})",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.keyText
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(tokens.primaryContainer)
                        .padding(horizontal = 5.dp, vertical = 1.dp)
                ) {
                    Text(
                        text = "Авто",
                        fontSize = 9.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = tokens.onPrimaryContainer
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (allUnpinnedCount > 0) {
                    Box(
                        modifier = Modifier
                            .height(24.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(tokens.actionKeyBg)
                            .clickable(onClick = onClearAll)
                            .padding(horizontal = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.Delete, "Очистить историю", tint = tokens.actionKeyText, modifier = Modifier.size(14.dp))
                    }
                }
                Box(
                    modifier = Modifier
                        .height(24.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(tokens.actionKeyBg)
                        .clickable(onClick = onClose)
                        .padding(horizontal = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "АБВ",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = tokens.actionKeyText
                    )
                }
            }
        }

        if (items.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(26.dp)
                    .horizontalScroll(rememberScrollState()),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                if (onOpenSearch != null) {
                    Row(
                        modifier = Modifier
                            .height(25.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(tokens.keyBg)
                            .border(
                                1.dp,
                                if (searchQuery.isNotBlank()) tokens.primary else tokens.keyBorder,
                                RoundedCornerShape(8.dp)
                            )
                            .clickable { onOpenSearch() }
                            .padding(horizontal = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            Icons.Rounded.Search,
                            contentDescription = "Поиск по буферу",
                            tint = if (searchQuery.isNotBlank()) tokens.primary else tokens.keySubText,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = if (searchQuery.isNotBlank()) searchQuery else "Поиск…",
                            fontSize = 10.5.sp,
                            color = if (searchQuery.isNotBlank()) tokens.keyText else tokens.keySubText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.widthIn(max = 110.dp)
                        )
                        if (searchQuery.isNotBlank() && onClearSearch != null) {
                            Icon(
                                Icons.Rounded.Close,
                                contentDescription = "Очистить поиск",
                                tint = tokens.keySubText,
                                modifier = Modifier
                                    .size(13.dp)
                                    .clickable { onClearSearch() }
                            )
                        }
                    }
                }
                val chips = listOf(
                    Triple("all", "Все", items.size),
                    Triple("pinned", "Закреп.", pinnedCount),
                    Triple("email", "Почта", emailCount),
                    Triple("url", "Ссылки", urlCount)
                )
                chips.forEach { (id, label, count) ->
                    val active = filterMode == id
                    Box(
                        modifier = Modifier
                            .height(25.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) tokens.primaryContainer else tokens.keyBg)
                            .border(
                                1.dp,
                                if (active) tokens.primary else tokens.keyBorder,
                                RoundedCornerShape(8.dp)
                            )
                            .clickable { filterMode = id }
                            .padding(horizontal = 7.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (id != "all" && count > 0) "$label $count" else label,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (active) tokens.onPrimaryContainer else tokens.keySubText,
                            maxLines = 1
                        )
                    }
                }
            }
        }

        if (items.isEmpty()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                shape = RoundedCornerShape(14.dp),
                color = tokens.keyBg
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Буфер обмена пуст. Копирования отслеживаются автоматически (пароли не сохраняются). Закрепляйте шаблоны кнопкой 📌.",
                        fontSize = 12.sp,
                        color = tokens.keySubText
                    )
                }
            }
        } else if (filteredItems.isEmpty()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                shape = RoundedCornerShape(14.dp),
                color = tokens.keyBg
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically)
                ) {
                    Text(
                        text = "По текущему фильтру ничего не найдено",
                        fontSize = 12.sp,
                        color = tokens.keySubText
                    )
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(tokens.primaryContainer)
                            .clickable {
                                filterMode = "all"
                                onClearSearch?.invoke()
                            }
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(
                            text = "Сбросить фильтр",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = tokens.onPrimaryContainer
                        )
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (pinnedItems.isNotEmpty()) {
                    item(key = "hdr-pinned") {
                        Text(
                            text = "ЗАКРЕПЛЁННЫЕ ШАБЛОНЫ (\${pinnedItems.size}) · {date}, {time}, {datetime}, {year}, {weekday}",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = tokens.primary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
                        )
                    }
                    items(pinnedItems, key = { entry -> "pin-" + entry.text }) { entry ->
                        val hasVars = BerryEngine.hasTemplateVariables(entry.text)
                        val isMailto = BerryEngine.isMailtoUri(entry.text)
                        val emailAddr = BerryEngine.extractEmailAddress(entry.text)
                        val mailtoUri = emailAddr?.let { BerryEngine.buildMailtoUri(entry.text) }
                        val displayText = if (isMailto && emailAddr != null) emailAddr else entry.text
                        val primaryPasteText = if (isMailto && emailAddr != null) emailAddr else entry.text
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, tokens.primary.copy(alpha = 0.35f), RoundedCornerShape(11.dp)),
                            shape = RoundedCornerShape(11.dp),
                            color = tokens.primaryContainer.copy(alpha = 0.35f)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onPasteItem(primaryPasteText) }
                                    .padding(horizontal = 10.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = displayText,
                                    fontSize = 12.sp,
                                    color = tokens.keyText,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                if (mailtoUri != null) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(tokens.keyBg)
                                            .border(0.5.dp, tokens.keyBorder, RoundedCornerShape(6.dp))
                                            .clickable { onPasteItem(mailtoUri) }
                                            .padding(horizontal = 5.dp, vertical = 2.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = "mailto:",
                                            fontSize = 9.5.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = tokens.primary
                                        )
                                    }
                                }
                                if (hasVars) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(5.dp))
                                            .background(tokens.keyBg)
                                            .padding(horizontal = 4.dp, vertical = 2.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = "{…}",
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = tokens.primary
                                        )
                                    }
                                }
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(RoundedCornerShape(7.dp))
                                        .clickable { onTogglePinItem(entry.text) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Rounded.PushPin, "Открепить", tint = tokens.primary, modifier = Modifier.size(15.dp))
                                }
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(RoundedCornerShape(7.dp))
                                        .clickable { onRemoveItem(entry.text) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Rounded.Delete, "Удалить", tint = tokens.keySubText, modifier = Modifier.size(15.dp))
                                }
                            }
                        }
                    }
                }

                if (unpinnedItems.isNotEmpty()) {
                    item(key = "hdr-unpinned") {
                        Text(
                            text = "ИСТОРИЯ КОПИРОВАНИЙ (\${unpinnedItems.size})",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = tokens.keySubText,
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
                        )
                    }
                    items(unpinnedItems, key = { entry -> "hist-" + entry.text }) { entry ->
                        val isMailto = BerryEngine.isMailtoUri(entry.text)
                        val emailAddr = BerryEngine.extractEmailAddress(entry.text)
                        val mailtoUri = emailAddr?.let { BerryEngine.buildMailtoUri(entry.text) }
                        val displayText = if (isMailto && emailAddr != null) emailAddr else entry.text
                        val primaryPasteText = if (isMailto && emailAddr != null) emailAddr else entry.text
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(11.dp),
                            color = tokens.keyBg
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onPasteItem(primaryPasteText) }
                                    .padding(horizontal = 10.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = displayText,
                                    fontSize = 12.sp,
                                    color = tokens.keyText,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                if (mailtoUri != null) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(tokens.stripBg)
                                            .border(0.5.dp, tokens.keyBorder, RoundedCornerShape(6.dp))
                                            .clickable { onPasteItem(mailtoUri) }
                                            .padding(horizontal = 5.dp, vertical = 2.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = "mailto:",
                                            fontSize = 9.5.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = tokens.primary
                                        )
                                    }
                                }
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(RoundedCornerShape(7.dp))
                                        .clickable { onTogglePinItem(entry.text) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Rounded.PushPin, "Закрепить", tint = tokens.keySubText.copy(alpha = 0.55f), modifier = Modifier.size(15.dp))
                                }
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(RoundedCornerShape(7.dp))
                                        .clickable { onRemoveItem(entry.text) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Rounded.Delete, "Удалить", tint = tokens.keySubText, modifier = Modifier.size(15.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

`;
