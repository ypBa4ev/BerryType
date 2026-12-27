package dev.berrytype.ime

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.KeyboardReturn
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.android.gms.tasks.Task
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.abs
import kotlin.math.roundToInt

private fun categoryIcon(id: String): ImageVector = when (id) {
    "popular" -> Icons.Rounded.Schedule
    "smileys" -> Icons.Rounded.Mood
    "animals" -> Icons.Rounded.Pets
    "food" -> Icons.Rounded.Restaurant
    "activities" -> Icons.Rounded.EmojiEvents
    "travel" -> Icons.Rounded.Flight
    "objects" -> Icons.Rounded.Lightbulb
    "symbols" -> Icons.Rounded.Favorite
    "flags" -> Icons.Rounded.Flag
    else -> Icons.Rounded.Mood
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BerryEmojiDrawer(
    tokens: BerryTokens,
    metrics: BerryMetrics,
    recentEmojis: List<String>,
    onPickEmoji: (String) -> Unit,
    onOpenSearch: (String) -> Unit,
    onBackspace: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val categories = remember(recentEmojis) {
        BerryEngine.EMOJI_CATEGORIES.map { cat ->
            if (cat.id == "popular") cat.copy(items = recentEmojis) else cat
        }
    }

    val categoryStartIndices = remember(categories) {
        val map = mutableMapOf<String, Int>()
        var idx = 0
        categories.forEach { cat ->
            map[cat.id] = idx
            idx += 1 // stickyHeader
            idx += (cat.items.size + 7) / 8
        }
        map
    }

    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()

    val activeCategory by remember(categories, categoryStartIndices) {
        derivedStateOf {
            val firstIdx = listState.firstVisibleItemIndex
            var current = categories.first().id
            for (cat in categories) {
                val start = categoryStartIndices[cat.id] ?: 0
                if (start <= firstIdx) {
                    current = cat.id
                }
            }
            current
        }
    }

    val activeLabel = categories.find { it.id == activeCategory }?.label ?: "Популярные"

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(top = 2.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        // Clickable keyword search trigger (opens keyboard search strip)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(26.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(tokens.stripBg)
                .border(1.dp, tokens.keyBorder.copy(alpha = 0.7f), RoundedCornerShape(9.dp))
                .clickable { onOpenSearch("") }
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.Search,
                contentDescription = "Поиск эмодзи",
                tint = tokens.primary,
                modifier = Modifier.size(14.dp)
            )
            Text(
                text = "Поиск эмодзи (огонь, кот, love…)",
                fontSize = 11.sp,
                color = tokens.keySubText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
        }

        // Quick keyword search tags
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            BerryEngine.EMOJI_QUICK_TAGS.forEach { tag ->
                val preview = remember(tag) { BerryEngine.searchEmojis(tag, recentEmojis, 1).firstOrNull() ?: "" }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(7.dp))
                        .background(tokens.keyBg)
                        .clickable { onOpenSearch(tag) }
                        .padding(horizontal = 7.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = if (preview.isNotEmpty()) "$preview $tag" else tag,
                        fontSize = 10.sp,
                        color = tokens.keyText,
                        maxLines = 1
                    )
                }
            }
        }

        // Telegram-style compact 9-icon category bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(tokens.stripBg)
                .padding(horizontal = 3.dp, vertical = 2.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            categories.forEach { cat ->
                val selected = activeCategory == cat.id
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(26.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (selected) tokens.primaryContainer else tokens.stripBg)
                        .clickable {
                            val target = categoryStartIndices[cat.id] ?: 0
                            scope.launch { listState.animateScrollToItem(target) }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = categoryIcon(cat.id),
                        contentDescription = cat.label,
                        tint = if (selected) tokens.onPrimaryContainer else tokens.keySubText,
                        modifier = Modifier.size(15.dp)
                    )
                }
            }
        }

        // Vertically scrollable compact 8-column emoji grid locked inside remaining body height
        LazyColumn(
            state = listState,
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .clip(RoundedCornerShape(10.dp))
        ) {
            categories.forEach { cat ->
                stickyHeader(key = "hdr-${cat.id}") {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(tokens.keyboardBg)
                            .padding(horizontal = 6.dp, vertical = 3.dp)
                    ) {
                        Text(
                            text = cat.label.uppercase(),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = tokens.keySubText
                        )
                    }
                }
                val rows = cat.items.chunked(8)
                items(rows.size, key = { r -> "${cat.id}-row-$r" }) { rIdx ->
                    val rowItems = rows[rIdx]
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 2.dp, vertical = 1.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        for (cIdx in 0 until 8) {
                            val emoji = rowItems.getOrNull(cIdx)
                            if (emoji != null) {
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(30.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable { onPickEmoji(emoji) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(text = emoji, fontSize = 19.sp)
                                }
                            } else {
                                Spacer(modifier = Modifier.weight(1f).height(30.dp))
                            }
                        }
                    }
                }
            }
        }

        // Telegram-style compact bottom action bar (АБВ + active group + Backspace)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(26.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .height(26.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(tokens.actionKeyBg)
                    .clickable(onClick = onClose)
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "АБВ",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.actionKeyText
                )
            }

            Text(
                text = activeLabel,
                fontSize = 11.sp,
                color = tokens.keySubText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Box(
                modifier = Modifier
                    .height(26.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(tokens.actionKeyBg)
                    .clickable(onClick = onBackspace)
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.Backspace,
                    contentDescription = "Удалить",
                    tint = tokens.actionKeyText,
                    modifier = Modifier.size(15.dp)
                )
            }
        }
    }
}

@Composable
fun BerryVoiceDrawer(
    tokens: BerryTokens,
    isRussian: Boolean,
    voiceMode: String,
    onSelectVoiceMode: (String) -> Unit,
    isListening: Boolean,
    isProcessingAi: Boolean,
    hasMicPermission: Boolean,
    aiVoiceAllowed: Boolean,
    hasGeminiKey: Boolean,
    speechRecognizerAvailable: Boolean,
    rmsLevel: Float,
    liveTranscript: String,
    voiceStatus: String?,
    canUndoVoice: Boolean,
    onToggleMic: () -> Unit,
    onRequestMicPermission: () -> Unit,
    onOpenAiSettings: () -> Unit,
    onUndoVoice: () -> Unit,
    onDeleteWord: () -> Unit,
    onInsertPhrase: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val samples = if (isRussian) {
        listOf("Сейчас перезвоню.", "Проверю макеты и сразу отпишусь.", "Созвонимся через 15 минут.")
    } else {
        listOf("I will call you right back.", "On my way, 10 minutes out.", "Sounds good, let's sync soon.")
    }
    val useGeminiBadge = aiVoiceAllowed && hasGeminiKey
    val haloScale = if (isListening) (1f + rmsLevel.coerceIn(0.06f, 1f) * 0.28f) else 1f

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
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.weight(1f)
            ) {
                Text(
                    text = if (isRussian) "Голосовой ввод" else "Voice Input",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.keyText,
                    maxLines = 1
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(if (useGeminiBadge) tokens.primaryContainer else tokens.stripBg)
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = if (useGeminiBadge) "✨ Gemini" else "Локально",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (useGeminiBadge) tokens.onPrimaryContainer else tokens.keySubText
                    )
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
                    text = "К клавишам",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = tokens.actionKeyText
                )
            }
        }

        // Mode switcher: Речь + ИИ (SpeechRecognizer + Gemini) vs Gemini Аудио (direct WAV audio)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(26.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            val smartSelected = voiceMode != "gemini_audio"
            val audioSelected = voiceMode == "gemini_audio"
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (smartSelected) tokens.primaryContainer else tokens.keyBg)
                    .border(
                        width = 1.dp,
                        color = if (smartSelected) tokens.primary else tokens.keyBorder,
                        shape = RoundedCornerShape(8.dp)
                    )
                    .clickable { onSelectVoiceMode("smart") },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Речь + ИИ",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (smartSelected) tokens.onPrimaryContainer else tokens.keySubText,
                    maxLines = 1
                )
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .alpha(if (aiVoiceAllowed) 1f else 0.45f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (audioSelected) tokens.primaryContainer else tokens.keyBg)
                    .border(
                        width = 1.dp,
                        color = if (audioSelected) tokens.primary else tokens.keyBorder,
                        shape = RoundedCornerShape(8.dp)
                    )
                    .clickable(enabled = aiVoiceAllowed) { onSelectVoiceMode("gemini_audio") },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Gemini Аудио",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (audioSelected) tokens.onPrimaryContainer else tokens.keySubText,
                    maxLines = 1
                )
            }
        }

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
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (!hasMicPermission) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(42.dp)
                                .clip(CircleShape)
                                .background(tokens.stripBg),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.MicOff,
                                contentDescription = "Нет разрешения",
                                tint = tokens.keySubText,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = "Разрешите микрофон для встроенной диктовки прямо в поле",
                                fontSize = 11.sp,
                                lineHeight = 14.sp,
                                color = tokens.keyText
                            )
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(tokens.primary)
                                    .clickable(onClick = onRequestMicPermission)
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            ) {
                                Text(
                                    text = "Разрешить микрофон",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = tokens.onPrimary
                                )
                            }
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier.size(48.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            if (isListening) {
                                Box(
                                    modifier = Modifier
                                        .size(44.dp)
                                        .scale(haloScale)
                                        .clip(CircleShape)
                                        .background(tokens.primary.copy(alpha = 0.28f))
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .size(42.dp)
                                    .clip(CircleShape)
                                    .background(if (isListening) tokens.primary else tokens.primaryContainer)
                                    .clickable(onClick = onToggleMic),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Mic,
                                    contentDescription = if (isListening) "Остановить диктовку" else "Начать диктовку",
                                    tint = if (isListening) tokens.onPrimary else tokens.onPrimaryContainer,
                                    modifier = Modifier.size(22.dp)
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            val titleText = when {
                                isProcessingAi -> "Gemini уточняет пунктуацию и контекст…"
                                isListening && voiceMode == "gemini_audio" -> "Запись для Gemini… нажмите стоп"
                                isListening -> "Слушаю речь… диктуйте прямо в поле"
                                voiceMode == "gemini_audio" && !hasGeminiKey -> "Добавьте ключ Gemini для режима Аудио"
                                voiceMode == "smart" && !speechRecognizerAvailable -> "Системная служба речи недоступна — используйте Gemini Аудио"
                                useGeminiBadge -> "Нажмите микрофон — Gemini расставит знаки и поправит имена"
                                else -> "Нажмите микрофон (локальный режим)"
                            }
                            Text(
                                text = titleText,
                                fontSize = 11.sp,
                                lineHeight = 14.sp,
                                fontWeight = FontWeight.Medium,
                                color = tokens.keyText
                            )
                            val subText = liveTranscript.ifBlank { voiceStatus ?: "" }
                            Text(
                                text = subText.ifBlank { "Команды: «запятая», «точка», «вопрос», «новая строка»" },
                                fontSize = 10.sp,
                                color = if (subText.isNotEmpty()) tokens.primary else tokens.keySubText,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                // Quick actions row: Убрать слово, Отменить ввод, Ключ Gemini
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(tokens.stripBg)
                            .clickable(onClick = onDeleteWord)
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text("← Убрать слово", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = tokens.keyText)
                    }
                    if (canUndoVoice) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(tokens.primaryContainer)
                                .clickable(onClick = onUndoVoice)
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text("↶ Отменить ввод", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = tokens.onPrimaryContainer)
                        }
                    }
                    if (aiVoiceAllowed && !hasGeminiKey) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(tokens.stripBg)
                                .clickable(onClick = onOpenAiSettings)
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text("Ключ Gemini →", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = tokens.primary)
                        }
                    }
                }

                samples.forEach { sample ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(9.dp))
                            .background(tokens.stripBg)
                            .clickable { onInsertPhrase(sample) }
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(
                            text = "+ «$sample»",
                            fontSize = 11.sp,
                            color = tokens.keyText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

@Composable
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
                    text = "Буфер (${items.size})",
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
                            text = "ЗАКРЕПЛЁННЫЕ ШАБЛОНЫ (${pinnedItems.size}) · {date}, {time}, {datetime}, {year}, {weekday}",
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
                            text = "ИСТОРИЯ КОПИРОВАНИЙ (${unpinnedItems.size})",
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

@Composable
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
                text = "Настройки v${BuildConfig.VERSION_NAME}",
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
                    subtitle = if (settings.soundEnabled) "${BerryEngine.soundProfileLabel(settings.soundProfile)} · ${settings.soundVolume}" else "Выкл",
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
                        text = "Высота: ${settings.keyboardHeightPercent}%",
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

object BerryMlKitTranslator {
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
        false to (e.localizedMessage ?: "Не удалось скачать пакет ${lang.uppercase()}")
    }

    suspend fun deleteLanguagePack(lang: String): Pair<Boolean, String?> = try {
        val model = TranslateRemoteModel.Builder(toMlKitLang(lang)).build()
        RemoteModelManager.getInstance().deleteDownloadedModel(model).awaitMlKit()
        true to null
    } catch (e: Exception) {
        false to (e.localizedMessage ?: "Не удалось удалить пакет ${lang.uppercase()}")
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
                text = "Движки: ${BerryEngine.formatTranslatorChainLabel(activeChain)}",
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
