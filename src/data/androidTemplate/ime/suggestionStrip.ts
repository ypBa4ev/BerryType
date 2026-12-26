export const BERRY_IME_SUGGESTION_STRIP = `@Composable
private fun BerryContextualDomainPopup(
    overlay: AltPopupOverlay,
    tokens: BerryTokens,
    boxAlign: Alignment,
    modifier: Modifier = Modifier
) {
    val density = LocalDensity.current
    val cols = 3
    val rowsList = overlay.chars.chunked(cols)
    val totalHeightDp = rowsList.size * 30 + (rowsList.size - 1).coerceAtLeast(0) * 3 + 10
    Column(
        modifier = modifier
            .wrapContentSize(align = boxAlign, unbounded = true)
            .offset { IntOffset(0, with(density) { (-(totalHeightDp + 6)).dp.roundToPx() }) }
            .zIndex(45f)
            .shadow(10.dp, RoundedCornerShape(14.dp))
            .clip(RoundedCornerShape(14.dp))
            .background(tokens.stripBg)
            .border(1.5.dp, tokens.primary, RoundedCornerShape(14.dp))
            .padding(5.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        rowsList.forEachIndexed { rIdx, rowChars ->
            Row(
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                rowChars.forEachIndexed { cIdx, item ->
                    val globalIdx = rIdx * cols + cIdx
                    val selected = globalIdx == overlay.selectedIndex
                    Box(
                        modifier = Modifier
                            .width(86.dp)
                            .height(30.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (selected) tokens.primary else tokens.keyBg),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = item,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (selected) tokens.onPrimary else tokens.keyText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BerrySuggestionStrip(
    tokens: BerryTokens,
    metrics: BerryMetrics,
    settings: BerrySettings,
    inputPolicy: InputPolicy,
    quickPasteClip: QuickPasteClip? = null,
    selectedText: String = "",
    activeDrawer: String = "none",
    onQuickTranslateSelection: (() -> Unit)? = null,
    isMidWord: Boolean = false,
    onAcceptQuickPaste: ((QuickPasteClip) -> Unit)? = null,
    onDismissQuickPaste: ((QuickPasteClip) -> Unit)? = null,
    emojiSearchMode: Boolean,
    emojiSearchQuery: String,
    clipboardSearchMode: Boolean = false,
    clipboardSearchQuery: String = "",
    clipboardItems: List<ClipboardEntry> = emptyList(),
    onCloseClipboardSearch: (() -> Unit)? = null,
    onClearClipboardSearch: (() -> Unit)? = null,
    onPickClipboardSearchItem: ((String) -> Unit)? = null,
    recentEmojis: List<String>,
    t9InputMode: String,
    isSymbols: Boolean,
    t9Digits: String,
    t9CycleIdx: Int,
    t9Candidates: List<T9Candidate>,
    multitapCycleChars: List<String>,
    multitapCharIdx: Int,
    glideActive: Boolean,
    glideCandidates: List<String>,
    glidePostCandidates: List<String>,
    predictions: PredictionResult,
    aiLoading: Boolean,
    rewriting: Boolean,
    onCloseEmojiSearch: () -> Unit,
    onClearEmojiSearch: () -> Unit,
    onPickEmoji: (String) -> Unit,
    onDpadLeft: () -> Unit,
    onDpadRight: () -> Unit,
    onToggleT9InputMode: () -> Unit,
    onQuickSymTap: (String) -> Unit,
    onPickMultitapIndex: (Int) -> Unit,
    onCommitT9Candidate: (String) -> Unit,
    onPickGlidePostCandidate: (Int, String) -> Unit,
    onPickSuggestion: (PredictionCandidate) -> Unit,
    pendingForgetWord: String?,
    onRequestForgetWord: (String) -> Unit,
    onConfirmForgetWord: (String) -> Unit,
    onCancelForgetWord: () -> Unit,
    onTriggerAiRewrite: () -> Unit,
    onToggleQuickSettings: () -> Unit
) {
    val emojiSearchResults = remember(emojiSearchQuery, recentEmojis) {
        BerryEngine.searchEmojis(emojiSearchQuery, recentEmojis, 48)
    }
    if (emojiSearchMode) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(28.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(tokens.stripBg)
                    .border(1.dp, tokens.primary.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(22.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { onCloseEmojiSearch() },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, "К эмодзи", tint = tokens.keyText, modifier = Modifier.size(14.dp))
                }
                Icon(Icons.Rounded.Search, null, tint = tokens.primary, modifier = Modifier.size(14.dp))
                Text(
                    text = if (emojiSearchQuery.isNotEmpty()) emojiSearchQuery else "Введите слово: огонь, кот, love…",
                    fontSize = 12.sp,
                    fontWeight = if (emojiSearchQuery.isNotEmpty()) FontWeight.Medium else FontWeight.Normal,
                    color = if (emojiSearchQuery.isNotEmpty()) tokens.keyText else tokens.keySubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                if (emojiSearchQuery.isNotEmpty()) {
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { onClearEmojiSearch() },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.Close, "Очистить поиск", tint = tokens.keySubText, modifier = Modifier.size(14.dp))
                    }
                }
            }

            LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(metrics.stripHeight)
                    .clip(RoundedCornerShape(10.dp))
                    .background(tokens.stripBg)
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                if (emojiSearchResults.isEmpty()) {
                    item(key = "no-emoji") {
                        Text(
                            text = "Ничего не найдено по «$emojiSearchQuery»",
                            fontSize = 11.sp,
                            color = tokens.keySubText,
                            modifier = Modifier.padding(horizontal = 8.dp)
                        )
                    }
                } else {
                    items(emojiSearchResults, key = { em -> "esrch-$em" }) { emoji ->
                        Box(
                            modifier = Modifier
                                .size(32.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { onPickEmoji(emoji) },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(text = emoji, fontSize = 19.sp)
                        }
                    }
                }
            }
        }
    } else if (clipboardSearchMode) {
        val matchedClips = remember(clipboardItems, clipboardSearchQuery) {
            BerryEngine.filterClipboardEntries(clipboardItems, clipboardSearchQuery, "all")
        }
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(28.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(tokens.stripBg)
                    .border(1.dp, tokens.primary.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(22.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { onCloseClipboardSearch?.invoke() },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, "К буферу", tint = tokens.keyText, modifier = Modifier.size(14.dp))
                }
                Icon(Icons.Rounded.Search, null, tint = tokens.primary, modifier = Modifier.size(14.dp))
                Text(
                    text = if (clipboardSearchQuery.isNotEmpty()) clipboardSearchQuery else "Поиск по буферу или mailto…",
                    fontSize = 12.sp,
                    fontWeight = if (clipboardSearchQuery.isNotEmpty()) FontWeight.Medium else FontWeight.Normal,
                    color = if (clipboardSearchQuery.isNotEmpty()) tokens.keyText else tokens.keySubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                if (clipboardSearchQuery.isNotEmpty()) {
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { onClearClipboardSearch?.invoke() },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.Close, "Очистить поиск", tint = tokens.keySubText, modifier = Modifier.size(14.dp))
                    }
                }
            }

            LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(metrics.stripHeight)
                    .clip(RoundedCornerShape(10.dp))
                    .background(tokens.stripBg)
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (matchedClips.isEmpty()) {
                    item(key = "no-clip") {
                        Text(
                            text = "Ничего не найдено по «$clipboardSearchQuery»",
                            fontSize = 11.sp,
                            color = tokens.keySubText,
                            modifier = Modifier.padding(horizontal = 8.dp)
                        )
                    }
                } else {
                    items(matchedClips, key = { entry -> "csrch-" + entry.text }) { entry ->
                        val isMailto = BerryEngine.isMailtoUri(entry.text)
                        val emailAddr = BerryEngine.extractEmailAddress(entry.text)
                        val pasteValue = if (isMailto && emailAddr != null) emailAddr else entry.text
                        val label = if (isMailto && emailAddr != null) emailAddr else entry.text.replace("\\n", " ")
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (entry.pinned) tokens.primaryContainer else tokens.keyBg)
                                .border(
                                    0.5.dp,
                                    if (entry.pinned) tokens.primary.copy(alpha = 0.35f) else tokens.keyBorder,
                                    RoundedCornerShape(8.dp)
                                )
                                .clickable { onPickClipboardSearchItem?.invoke(pasteValue) }
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (entry.pinned) tokens.onPrimaryContainer else tokens.keyText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.widthIn(max = 170.dp)
                            )
                        }
                    }
                }
            }
        }
    } else {
        val isStripPredictionMode = settings.predictionMode == "strip"
        val showQuickPasteChip = quickPasteClip != null &&
            onAcceptQuickPaste != null &&
            BerryEngine.isQuickPasteFresh(quickPasteClip.copiedAt, System.currentTimeMillis()) &&
            !isMidWord &&
            t9Digits.isEmpty() &&
            multitapCycleChars.isEmpty() &&
            !glideActive &&
            glidePostCandidates.size <= 1 &&
            pendingForgetWord == null &&
            BerryEngine.canShowQuickPasteInField(
                fieldKind = inputPolicy.fieldKind,
                isIncognito = inputPolicy.isIncognito,
                clipKind = quickPasteClip.kind
            )
        val showSelectionTranslateChip = activeDrawer != "translate" &&
            onQuickTranslateSelection != null &&
            t9Digits.isEmpty() &&
            multitapCycleChars.isEmpty() &&
            !glideActive &&
            glidePostCandidates.size <= 1 &&
            pendingForgetWord == null &&
            BerryEngine.shouldShowSelectionTranslateChip(selectedText, settings.translatorEnabled, inputPolicy.fieldKind)
        val hasContextualStripItem = settings.keyboardLayoutMode == "t9" ||
            showQuickPasteChip ||
            showSelectionTranslateChip ||
            pendingForgetWord != null ||
            !inputPolicy.allowSuggestions ||
            (glideActive && glideCandidates.isNotEmpty()) ||
            glidePostCandidates.size > 1 ||
            (aiLoading && inputPolicy.allowAi) ||
            !settings.showQuickModesBar
        if (!isStripPredictionMode && !hasContextualStripItem) {
            return
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(tokens.stripBg)
                .padding(horizontal = 4.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (settings.keyboardLayoutMode == "t9") {
                Box(
                    modifier = Modifier
                        .size(24.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(tokens.actionKeyBg)
                        .clickable { onDpadLeft() },
                    contentAlignment = Alignment.Center
                ) {
                    Text("◄", fontSize = 10.sp, color = tokens.actionKeyText)
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(if (t9InputMode != "t9") tokens.primary else tokens.primaryContainer)
                        .clickable { onToggleT9InputMode() }
                        .padding(horizontal = 5.dp, vertical = 2.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = when (t9InputMode) {
                            "numpad" -> "123"
                            "multitap" -> if (settings.isRussian) "АБВ" else "ABC"
                            else -> "T9"
                        },
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (t9InputMode != "t9") tokens.onPrimary else tokens.onPrimaryContainer
                    )
                }
            }
            if (showQuickPasteChip && quickPasteClip != null && onAcceptQuickPaste != null) {
                val chipLabel = remember(quickPasteClip.text, quickPasteClip.kind) {
                    BerryEngine.formatQuickPasteChipLabel(quickPasteClip.text, quickPasteClip.kind)
                }
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(tokens.primaryContainer)
                            .border(0.5.dp, tokens.primary.copy(alpha = 0.25f), RoundedCornerShape(8.dp)),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier
                                .clickable { onAcceptQuickPaste(quickPasteClip) }
                                .padding(start = 7.dp, end = 4.dp, top = 3.dp, bottom = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ContentPaste,
                                contentDescription = "Быстрая вставка",
                                tint = tokens.onPrimaryContainer,
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = chipLabel,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = tokens.onPrimaryContainer,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.widthIn(max = 200.dp)
                            )
                        }
                        if (onDismissQuickPaste != null) {
                            Box(
                                modifier = Modifier
                                    .clickable { onDismissQuickPaste(quickPasteClip) }
                                    .padding(horizontal = 5.dp, vertical = 4.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Close,
                                    contentDescription = "Скрыть",
                                    tint = tokens.onPrimaryContainer.copy(alpha = 0.78f),
                                    modifier = Modifier.size(12.dp)
                                )
                            }
                        }
                    }
                    if (!inputPolicy.allowSuggestions && inputPolicy.fieldKind == "otp") {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Lock,
                                contentDescription = null,
                                tint = tokens.primary,
                                modifier = Modifier.size(11.dp)
                            )
                            Text(
                                text = "OTP",
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = tokens.primary,
                                maxLines = 1
                            )
                        }
                    }
                }
            } else if (showSelectionTranslateChip) {
                val chipLabel = remember(selectedText) {
                    BerryEngine.formatSelectionTranslateChipLabel(selectedText)
                }
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(tokens.primaryContainer)
                            .border(0.5.dp, tokens.primary.copy(alpha = 0.25f), RoundedCornerShape(8.dp))
                            .clickable { onQuickTranslateSelection() }
                            .padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Translate,
                            contentDescription = "Перевести выделенный текст",
                            tint = tokens.onPrimaryContainer,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = chipLabel,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = tokens.onPrimaryContainer,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.widthIn(max = 220.dp)
                        )
                    }
                }
            } else {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .horizontalScroll(rememberScrollState()),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                if (pendingForgetWord != null) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 4.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Block,
                            contentDescription = null,
                            tint = Color(0xFFE11D48),
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = "Забыть «$pendingForgetWord»?",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Medium,
                            color = tokens.keyText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(Color(0xFFE11D48))
                                .clickable { onConfirmForgetWord(pendingForgetWord) }
                                .padding(horizontal = 8.dp, vertical = 3.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "Забыть",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color.White,
                                maxLines = 1
                            )
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.actionKeyBg)
                                .clickable { onCancelForgetWord() }
                                .padding(horizontal = 7.dp, vertical = 3.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "Отмена",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = tokens.actionKeyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (settings.keyboardLayoutMode == "t9" && !isSymbols && t9InputMode == "numpad") {
                    BerryEngine.T9_NUMPAD_QUICK_SYMBOLS.forEach { sym ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.actionKeyBg)
                                .clickable { onQuickSymTap(sym) }
                                .padding(horizontal = 7.dp, vertical = 3.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = if (sym == " ") "␣" else sym,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = tokens.actionKeyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (settings.keyboardLayoutMode == "t9" &&
                    !isSymbols &&
                    (inputPolicy.fieldKind == "email" || inputPolicy.fieldKind == "url") &&
                    t9Digits.isEmpty() &&
                    multitapCycleChars.isEmpty()
                ) {
                    BerryEngine.getContextualDotPopupChars(inputPolicy.fieldKind, settings.isRussian).forEach { domain ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.actionKeyBg)
                                .clickable { onQuickSymTap(domain) }
                                .padding(horizontal = 7.dp, vertical = 3.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = domain,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = tokens.actionKeyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (settings.keyboardLayoutMode == "t9" && !isSymbols && t9InputMode == "multitap" && multitapCycleChars.isNotEmpty()) {
                    multitapCycleChars.forEachIndexed { idx, ch ->
                        val isSelected = idx == multitapCharIdx
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .background(if (isSelected) tokens.primaryContainer else Color.Transparent)
                                .clickable { onPickMultitapIndex(idx) }
                                .padding(horizontal = 7.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = ch,
                                fontSize = 13.sp,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                color = if (isSelected) tokens.onPrimaryContainer else tokens.keyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (settings.keyboardLayoutMode == "t9" && !isSymbols && t9InputMode == "t9" && t9Digits.isNotEmpty() && inputPolicy.allowT9Decoding) {
                    val displayT9 = if (t9Candidates.isNotEmpty()) {
                        t9Candidates.map { PredictionCandidate(it.word, it.score, isAutocorrect = it.isBigram) }
                    } else {
                        listOf(PredictionCandidate(t9Digits, 100))
                    }
                    val activeIdx = t9CycleIdx % displayT9.size
                    displayT9.forEachIndexed { idx, item ->
                        val isSelected = idx == activeIdx
                        val isRawDigits = item.word == t9Digits
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .background(if (isSelected) tokens.primaryContainer else Color.Transparent)
                                .combinedClickable(
                                    onClick = { onCommitT9Candidate(item.word) },
                                    onLongClick = if (!isRawDigits) { { onRequestForgetWord(item.word) } } else null
                                )
                                .padding(horizontal = 7.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = item.word,
                                fontSize = 12.sp,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                color = if (isSelected) tokens.onPrimaryContainer else tokens.keyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (!inputPolicy.allowSuggestions) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Lock,
                            contentDescription = null,
                            tint = tokens.primary,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = inputPolicy.stripNotice ?: "Подсказки и автокоррект отключены",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = tokens.primary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                } else if (settings.keyboardLayoutMode == "t9" && !isSymbols && t9InputMode == "multitap") {
                    Text(
                        text = if (settings.isRussian) "АБВ: повтор перебирает · ► фиксация" else "ABC: tap cycles · ► lock",
                        fontSize = 11.sp,
                        color = tokens.keySubText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 3.dp)
                    )
                } else if (glideActive && glideCandidates.isNotEmpty()) {
                    glideCandidates.forEachIndexed { idx, word ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = word,
                                fontSize = 12.sp,
                                fontWeight = if (idx == 0) FontWeight.Bold else FontWeight.Medium,
                                color = if (idx == 0) tokens.primary else tokens.keyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (glidePostCandidates.size > 1) {
                    glidePostCandidates.forEachIndexed { idx, word ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .clickable { onPickGlidePostCandidate(idx, word) }
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = word,
                                fontSize = 12.sp,
                                fontWeight = if (idx == 0) FontWeight.Bold else FontWeight.Medium,
                                color = if (idx == 0) tokens.primary else tokens.keyText,
                                maxLines = 1
                            )
                        }
                    }
                } else if (!isStripPredictionMode && settings.keyboardLayoutMode != "t9") {
                    Text(
                        text = if (aiLoading && inputPolicy.allowAi) "ИИ подбирает…" else "Свайп вверх по клавише → слово",
                        fontSize = 11.sp,
                        color = tokens.keySubText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 3.dp)
                    )
                } else if (predictions.stripSuggestions.isEmpty()) {
                    Text(
                        text = if (settings.keyboardLayoutMode == "t9" && !isSymbols) {
                            "T9: нажимайте 2–9 · * выбор варианта"
                        } else if (isStripPredictionMode) {
                            "Начните ввод для подсказок"
                        } else {
                            "Начните ввод или свайпните слово вверх"
                        },
                        fontSize = 11.sp,
                        color = tokens.keySubText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 3.dp)
                    )
                } else {
                    predictions.stripSuggestions.forEachIndexed { idx, item ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .combinedClickable(
                                    onClick = { onPickSuggestion(item) },
                                    onLongClick = if (!item.isEmoji) { { onRequestForgetWord(item.word) } } else null
                                )
                                .padding(horizontal = 7.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = item.word,
                                fontSize = if (item.isEmoji) 15.sp else 12.sp,
                                fontWeight = if (item.isAutocorrect || idx == 0) FontWeight.Bold else FontWeight.Medium,
                                color = if (item.isAutocorrect) tokens.primary else tokens.keyText,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
            }

            if (pendingForgetWord == null && aiLoading && inputPolicy.allowAi) {
                Text(
                    text = "ИИ…",
                    fontSize = 10.sp,
                    color = tokens.primary,
                    modifier = Modifier.padding(horizontal = 3.dp)
                )
            }

            if (pendingForgetWord == null && !settings.showQuickModesBar && settings.aiEnabled && inputPolicy.allowAi) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(tokens.primaryContainer)
                        .clickable { onTriggerAiRewrite() }
                        .padding(horizontal = 7.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = if (rewriting) "ИИ…" else "✨ ИИ",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = tokens.onPrimaryContainer
                    )
                }
            }

            if (pendingForgetWord == null && !settings.showQuickModesBar) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(tokens.primaryContainer)
                        .clickable { onToggleQuickSettings() }
                        .padding(horizontal = 6.dp, vertical = 3.dp)
                ) {
                    Icon(Icons.Rounded.Tune, "Настройки", tint = tokens.onPrimaryContainer, modifier = Modifier.size(14.dp))
                }
            }

            if (settings.keyboardLayoutMode == "t9") {
                Box(
                    modifier = Modifier
                        .size(24.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(tokens.actionKeyBg)
                        .clickable { onDpadRight() },
                    contentAlignment = Alignment.Center
                ) {
                    Text("►", fontSize = 10.sp, color = tokens.actionKeyText)
                }
            }
        }
    }
}

@Composable
private fun BerrySubBarRow(
    tokens: BerryTokens,
    metrics: BerryMetrics,
    settings: BerrySettings,
    inputPolicy: InputPolicy,
    gestureBanner: String?,
    aiQuickReplies: List<String>,
    t9Digits: String,
    t9InputMode: String,
    isSymbols: Boolean,
    symbolsPage: Int,
    extensionPanel: String,
    onCommitQuickReply: (String) -> Unit,
    onToggleT9Layout: () -> Unit,
    onToggleNumpad: () -> Unit,
    onTogglePhrases: () -> Unit
) {
    val banner = gestureBanner
    val notice = inputPolicy.stripNotice
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(metrics.subBarHeight)
            .padding(horizontal = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        when {
            banner != null -> {
                Box(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .clip(RoundedCornerShape(5.dp))
                        .background(tokens.primaryContainer)
                        .padding(horizontal = 6.dp, vertical = 1.dp)
                ) {
                    Text(
                        text = banner,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = tokens.onPrimaryContainer,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            settings.aiEnabled && inputPolicy.allowAi && aiQuickReplies.isNotEmpty() -> {
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    aiQuickReplies.forEach { reply ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.stripBg)
                                .clickable { onCommitQuickReply(reply) }
                                .padding(horizontal = 6.dp, vertical = 1.dp)
                        ) {
                            Text(
                                text = "✨ $reply",
                                fontSize = 10.sp,
                                color = tokens.primary,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
            inputPolicy.allowSuggestions && notice != null -> {
                Text(
                    text = notice,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Medium,
                    color = tokens.primary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }
            t9Digits.isNotEmpty() -> {
                Text(
                    text = "T9: $t9Digits · * след. · 0 пробел",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.primary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }
            settings.keyboardLayoutMode == "t9" -> {
                Text(
                    text = when {
                        isSymbols -> "XT9 Символы · 1/2 ↔ 2/2 · удержание = ещё"
                        t9InputMode == "numpad" -> "123 (NumPad) · удержание = знак"
                        t9InputMode == "multitap" -> if (settings.isRussian) "АБВ (Multitap) · удержание = цифра" else "ABC (Multitap) · hold = digit"
                        else -> "T9 · удержание цифры = число"
                    },
                    fontSize = 10.sp,
                    color = tokens.keySubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }
            isSymbols -> {
                Text(
                    text = "Символы · стр. \${symbolsPage + 1}/2 · удержание = ещё",
                    fontSize = 10.sp,
                    color = tokens.keySubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }
            else -> {
                Text(
                    text = if (settings.predictionMode == "strip") {
                        "Свайп вправо → 123 · Фразы"
                    } else {
                        "Свайп вправо → 123 · Свайп вверх → слово"
                    },
                    fontSize = 10.sp,
                    color = tokens.keySubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(5.dp))
                    .background(if (settings.keyboardLayoutMode == "t9") tokens.primaryContainer else Color.Transparent)
                    .clickable { onToggleT9Layout() }
                    .padding(horizontal = 6.dp, vertical = 1.dp)
            ) {
                Text(
                    text = "T9",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (settings.keyboardLayoutMode == "t9") tokens.onPrimaryContainer else tokens.keySubText
                )
            }
            if (settings.keyboardLayoutMode == "t9" || settings.swipeExtensionsEnabled) {
                val numpadActive = if (settings.keyboardLayoutMode == "t9") {
                    t9InputMode == "numpad" && extensionPanel == "keys"
                } else {
                    extensionPanel == "numpad"
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(5.dp))
                        .background(if (numpadActive) tokens.primaryContainer else Color.Transparent)
                        .clickable { onToggleNumpad() }
                        .padding(horizontal = 6.dp, vertical = 1.dp)
                ) {
                    Text(
                        text = "123",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (numpadActive) tokens.onPrimaryContainer else tokens.keySubText
                    )
                }
            }
            if (settings.swipeExtensionsEnabled) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(5.dp))
                        .background(if (extensionPanel == "phrases") tokens.primaryContainer else Color.Transparent)
                        .clickable { onTogglePhrases() }
                        .padding(horizontal = 6.dp, vertical = 1.dp)
                ) {
                    Text(
                        text = "Фразы",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (extensionPanel == "phrases") tokens.onPrimaryContainer else tokens.keySubText
                    )
                }
            }
        }
    }
}

`;
