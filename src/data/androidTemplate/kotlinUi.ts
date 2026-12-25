export const KOTLIN_BERRY_DRAWERS = `package dev.berrytype.ime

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
                stickyHeader(key = "hdr-\${cat.id}") {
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
                items(rows.size, key = { r -> "\${cat.id}-row-$r" }) { rIdx ->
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
                    subtitle = if (settings.soundEnabled) "Гр. \${settings.soundVolume}" else "Выкл",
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
    settings: BerrySettings,
    aiAllowed: Boolean,
    hasGeminiKey: Boolean,
    apiKey: String,
    onReplaceText: (String) -> Unit,
    onInsertText: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var sourceText by remember(initialText) { mutableStateOf(initialText.trim().take(600)) }
    var direction by remember { mutableStateOf("auto") } // "auto" | "ru" | "en"
    var translatedText by remember { mutableStateOf("") }
    var usedProvider by remember { mutableStateOf<String?>(null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }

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
        loading = true
        errorMsg = null
        usedProvider = null
        scope.launch {
            var finalResult: AiTranslateResult? = null
            var lastErr: String? = null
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
                }
            }
            loading = false
            if (finalResult?.translatedText != null) {
                translatedText = finalResult.translatedText
                usedProvider = finalResult.usedProvider
                errorMsg = null
            } else {
                errorMsg = lastErr ?: "Не удалось перевести текст"
            }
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
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = BerryEngine.getTranslatorProviderLabel(usedProvider ?: ""),
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = tokens.onPrimaryContainer.copy(alpha = 0.78f),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(tokens.onPrimaryContainer.copy(alpha = 0.12f))
                                    .padding(horizontal = 4.dp, vertical = 1.dp)
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Box(
                            modifier = Modifier
                                .height(22.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(tokens.primary)
                                .clickable { onReplaceText(translatedText) }
                                .padding(horizontal = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "Заменить поле",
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

export const KOTLIN_BERRY_IME_SERVICE = `package dev.berrytype.ime

import android.Manifest
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.inputmethodservice.InputMethodService
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.automirrored.rounded.KeyboardReturn
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import android.content.res.Configuration
import androidx.compose.ui.platform.AbstractComposeView
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import androidx.lifecycle.*
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sqrt

private data class AltPopupOverlay(
    val keyId: String,
    val chars: List<String>,
    val align: String,
    val defaultIndex: Int,
    val selectedIndex: Int,
    val isContextualDomain: Boolean = false
)

class BerryImeService : InputMethodService(), LifecycleOwner, SavedStateRegistryOwner {
    private val lifecycleRegistry = LifecycleRegistry(this)
    private val savedStateRegistryController = SavedStateRegistryController.create(this)
    private var reloadTick by mutableIntStateOf(0)
    private var inputSessionToken by mutableIntStateOf(0)
    private var activeEditorInfo by mutableStateOf<EditorInfo?>(null)
    private var tactileFeedback: BerryTactileFeedback? = null
    private var serviceSpeechRecognizer: SpeechRecognizer? = null
    private var serviceAudioRecord: AudioRecord? = null
    private var primaryClipListener: ClipboardManager.OnPrimaryClipChangedListener? = null
    @Volatile private var lastCapturedClip: String? = null
    private var quickPasteClip by mutableStateOf<QuickPasteClip?>(null)
    @Volatile private var dismissedQuickPasteKey: String? = null
    @Volatile private var audioCaptureActive: Boolean = false
    private var inputComposeView: AbstractComposeView? = null

    override val lifecycle: Lifecycle get() = lifecycleRegistry
    override val savedStateRegistry: SavedStateRegistry get() = savedStateRegistryController.savedStateRegistry

    private fun isClipSensitive(clip: ClipData?): Boolean {
        if (clip == null) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (clip.description?.extras?.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE, false) == true) {
                return true
            }
        }
        return false
    }

    private fun tryCapturePrimaryClip(cm: ClipboardManager?): Boolean {
        val manager = cm ?: return false
        val policy = BerryEngine.resolveInputPolicy(activeEditorInfo)
        if (!policy.allowClipboardRecord) return false
        val clip = runCatching { manager.primaryClip }.getOrNull() ?: return false
        if (isClipSensitive(clip)) return false
        val raw = clip.takeIf { it.itemCount > 0 }
            ?.getItemAt(0)
            ?.coerceToText(this)
            ?.toString()
            ?.trim()
            .orEmpty()
        if (raw.isEmpty() || raw == lastCapturedClip) return false
        val activeSettings = BerryPrefs.loadSettings(this)
        if (activeSettings.clipboardFilterSensitive && BerryEngine.detectSensitiveClipboardKind(raw) != null) {
            lastCapturedClip = raw
            return false
        }
        lastCapturedClip = raw
        BerryPrefs.pushClipboardItem(this, raw)
        return true
    }

    private fun captureQuickPasteClip(cm: ClipboardManager?, fromListener: Boolean) {
        val manager = cm ?: return
        val policy = BerryEngine.resolveInputPolicy(activeEditorInfo)
        if (policy.fieldKind == "password" || policy.isIncognito) {
            quickPasteClip = null
            return
        }
        val clip = runCatching { manager.primaryClip }.getOrNull() ?: return
        if (isClipSensitive(clip)) {
            quickPasteClip = null
            return
        }
        val raw = clip.takeIf { it.itemCount > 0 }
            ?.getItemAt(0)
            ?.coerceToText(this)
            ?.toString()
            ?.trim()
            .orEmpty()
        if (raw.isEmpty()) return
        val nowMs = System.currentTimeMillis()
        val clipTs = clip.description?.timestamp ?: 0L
        val effectiveTs = if (clipTs > 0L) clipTs else if (fromListener) nowMs else 0L
        if (!BerryEngine.isQuickPasteFresh(effectiveTs, nowMs)) {
            val existing = quickPasteClip
            if (existing != null && !BerryEngine.isQuickPasteFresh(existing.copiedAt, nowMs)) {
                quickPasteClip = null
            }
            return
        }
        val key = "$effectiveTs:$raw"
        if (key == dismissedQuickPasteKey) return
        val next = BerryEngine.createQuickPasteClip(raw, effectiveTs) ?: return
        quickPasteClip = next
    }

    private fun dismissQuickPaste(clip: QuickPasteClip?) {
        if (clip != null) {
            dismissedQuickPasteKey = "\${clip.copiedAt}:\${clip.text}"
        }
        quickPasteClip = null
    }

    private fun releaseServiceVoiceHardware() {
        Handler(Looper.getMainLooper()).post {
            runCatching { serviceSpeechRecognizer?.cancel() }
            runCatching { serviceSpeechRecognizer?.destroy() }
            serviceSpeechRecognizer = null
        }
        runCatching { serviceAudioRecord?.stop() }
        runCatching { serviceAudioRecord?.release() }
        serviceAudioRecord = null
    }

    private fun ensureImeResumed() {
        if (lifecycleRegistry.currentState != Lifecycle.State.DESTROYED &&
            lifecycleRegistry.currentState != Lifecycle.State.RESUMED
        ) {
            lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_RESUME)
        }
    }

    private fun syncWindowLayoutPass() {
        window?.window?.let { w ->
            w.decorView.setViewTreeLifecycleOwner(this)
            w.decorView.setViewTreeSavedStateRegistryOwner(this)
            if (!isFullscreenMode) {
                runCatching {
                    w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                }
            }
        }
        val view = inputComposeView ?: return
        fun walkAndRequestLayout(target: View) {
            target.forceLayout()
            target.requestLayout()
            var p = target.parent
            while (p is View) {
                p.forceLayout()
                p.requestLayout()
                p = p.parent
            }
        }
        view.requestApplyInsets()
        walkAndRequestLayout(view)
        view.post {
            if (view.isAttachedToWindow) {
                view.requestApplyInsets()
                walkAndRequestLayout(view)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        savedStateRegistryController.performRestore(null)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_CREATE)
        tactileFeedback = BerryTactileFeedback(this)
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        if (cm != null && primaryClipListener == null) {
            val listener = ClipboardManager.OnPrimaryClipChangedListener {
                captureQuickPasteClip(cm, fromListener = true)
                if (tryCapturePrimaryClip(cm)) {
                    reloadTick++
                }
            }
            primaryClipListener = listener
            runCatching { cm.addPrimaryClipChangedListener(listener) }
        }
    }

    override fun onStartInput(attribute: EditorInfo?, restarting: Boolean) {
        super.onStartInput(attribute, restarting)
        activeEditorInfo = attribute
        captureQuickPasteClip(getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager, fromListener = false)
        inputSessionToken++
        reloadTick++
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        activeEditorInfo = info
        ensureImeResumed()
        captureQuickPasteClip(getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager, fromListener = false)
        inputSessionToken++
        reloadTick++
        syncWindowLayoutPass()
    }

    override fun onFinishInput() {
        super.onFinishInput()
        activeEditorInfo = null
    }

    override fun onWindowShown() {
        super.onWindowShown()
        ensureImeResumed()
        captureQuickPasteClip(getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager, fromListener = false)
        reloadTick++
        syncWindowLayoutPass()
    }

    override fun onWindowHidden() {
        super.onWindowHidden()
        releaseServiceVoiceHardware()
        if (lifecycleRegistry.currentState.isAtLeast(Lifecycle.State.STARTED)) {
            lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_PAUSE)
        }
    }

    override fun onDestroy() {
        primaryClipListener?.let { listener ->
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            runCatching { cm?.removePrimaryClipChangedListener(listener) }
        }
        primaryClipListener = null
        inputComposeView = null
        releaseServiceVoiceHardware()
        tactileFeedback?.release()
        tactileFeedback = null
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_DESTROY)
        super.onDestroy()
    }

    override fun onCreateInputView(): View {
        val clipboardManager = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val feedback = tactileFeedback ?: BerryTactileFeedback(this).also { tactileFeedback = it }

        window?.window?.decorView?.let { decor ->
            decor.setViewTreeLifecycleOwner(this)
            decor.setViewTreeSavedStateRegistryOwner(this)
        }

        fun emitFeedback(curSettings: BerrySettings, isFlick: Boolean = false, hostView: View? = null) {
            feedback.play(curSettings, isFlick = isFlick, view = hostView)
        }

        val composeView = object : AbstractComposeView(this) {
            override fun onAttachedToWindow() {
                super.onAttachedToWindow()
                post {
                    if (isAttachedToWindow) {
                        requestApplyInsets()
                        forceLayout()
                        requestLayout()
                        var p = parent
                        while (p is View) {
                            p.forceLayout()
                            p.requestLayout()
                            p = p.parent
                        }
                    }
                }
            }

            override fun dispatchApplyWindowInsets(insets: android.view.WindowInsets): android.view.WindowInsets {
                val res = super.dispatchApplyWindowInsets(insets)
                post {
                    if (isAttachedToWindow) {
                        forceLayout()
                        requestLayout()
                        var p = parent
                        while (p is View) {
                            p.forceLayout()
                            p.requestLayout()
                            p = p.parent
                        }
                    }
                }
                return res
            }

            @OptIn(ExperimentalMaterial3Api::class)
            @Composable
            override fun Content() {
                val hostView = LocalView.current
                val prefListener = remember {
                    SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
                        reloadTick++
                    }
                }
                DisposableEffect(context) {
                    BerryPrefs.registerListener(context, prefListener)
                    onDispose {
                        BerryPrefs.unregisterListener(context, prefListener)
                    }
                }

                val tick = reloadTick
                var settings by remember { mutableStateOf(BerryPrefs.loadSettings(context)) }
                var learnedWords by remember { mutableStateOf(BerryPrefs.loadLearnedWords(context)) }
                var blockedWords by remember { mutableStateOf(BerryPrefs.loadBlockedWords(context)) }
                var learnedBigrams by remember { mutableStateOf(BerryPrefs.loadLearnedBigrams(context)) }
                var externalWords by remember {
                    mutableStateOf(BerryPrefs.loadActiveExternalWords(context, settings.isRussian))
                }
                var contactNames by remember {
                    mutableStateOf(
                        if (settings.suggestContactNames) BerryPrefs.loadCachedContactNames(context) else emptyList()
                    )
                }
                var recentEmojis by remember { mutableStateOf(BerryPrefs.loadRecentEmojis(context)) }
                var clipboardItems by remember { mutableStateOf(BerryPrefs.loadClipboardEntries(context)) }
                var quickPhrases by remember {
                    mutableStateOf(BerryPrefs.loadQuickPhrases(context, settings.isRussian))
                }
                var textShortcuts by remember {
                    mutableStateOf(BerryPrefs.loadTextShortcuts(context))
                }

                val sysDark = isSystemInDarkTheme()
                val isDark = when (settings.themeMode) {
                    ThemeMode.SYSTEM -> sysDark
                    ThemeMode.DARK, ThemeMode.AMOLED -> true
                    ThemeMode.LIGHT -> false
                }
                val isAmoled = settings.themeMode == ThemeMode.AMOLED
                val tokens = resolveBerryTokens(context, settings.monetSeed, isDark, isAmoled, settings.customAccentHex)
                val configuration = LocalConfiguration.current
                val isLandscape = configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
                val isWideScreen = configuration.screenWidthDp >= 600
                val formFactor = remember(settings, isLandscape, isWideScreen) {
                    BerryEngine.resolveFormFactorLayout(settings, isLandscape, isWideScreen)
                }
                val compactLandscape = formFactor.compactLandscape
                val splitActive = formFactor.splitActive
                val effectiveOneHandedMode = formFactor.effectiveOneHandedMode
                val effectiveSplitGapDp = (
                    if (isLandscape || isWideScreen) formFactor.splitGapDp
                    else formFactor.splitGapDp.coerceAtMost(48)
                ).dp
                val metrics = computeBerryMetrics(settings.keyboardHeightPercent, compactLandscape)
                val keyTypo = BerryEngine.resolveKeyTypography(settings)
                val editorInfo = activeEditorInfo
                val inputPolicy = remember(editorInfo, tick) {
                    BerryEngine.resolveInputPolicy(editorInfo)
                }

                var isSymbols by remember { mutableStateOf(false) }
                var symbolsPage by remember { mutableIntStateOf(0) }
                var activeDrawer by remember { mutableStateOf("none") } // "none" | "voice" | "emoji" | "translate" | "settings" | "editor" | "clipboard"
                var emojiSearchMode by remember { mutableStateOf(false) }
                var emojiSearchQuery by remember { mutableStateOf("") }
                var clipboardSearchMode by remember { mutableStateOf(false) }
                var clipboardSearchQuery by remember { mutableStateOf("") }
                var extensionPanel by remember { mutableStateOf("keys") } // "keys" | "numpad" | "phrases"
                var pressedKeyId by remember { mutableStateOf<String?>(null) }
                var popupKey by remember { mutableStateOf<KeyDef?>(null) }
                var altPopup by remember { mutableStateOf<AltPopupOverlay?>(null) }
                var gestureBanner by remember { mutableStateOf<String?>(null) }
                var beforeCursorSnapshot by remember {
                    mutableStateOf(currentInputConnection?.getTextBeforeCursor(160, 0)?.toString() ?: "")
                }
                var shiftMode by remember {
                    mutableStateOf(
                        if (settings.autoCapitalize && inputPolicy.allowAutoCapitalize && BerryEngine.shouldAutoCapitalize(beforeCursorSnapshot)) "once" else "off"
                    )
                } // "off" | "once" | "caps"
                var pendingAutocorrectUndo by remember { mutableStateOf<AutocorrectUndoState?>(null) }
                var suppressedAutocorrectWord by remember { mutableStateOf<String?>(null) }
                var pendingForgetWord by remember { mutableStateOf<String?>(null) }
                var lastSpaceTapMs by remember { mutableLongStateOf(0L) }
                var lastShiftTapMs by remember { mutableLongStateOf(0L) }
                var t9Digits by remember { mutableStateOf("") }
                var t9CycleIdx by remember { mutableIntStateOf(0) }
                var t9InputMode by remember { mutableStateOf(BerryPrefs.loadT9InputMode(context)) }
                var multitapDigit by remember { mutableStateOf("") }
                var multitapCharIdx by remember { mutableIntStateOf(0) }
                var multitapLastTapMs by remember { mutableLongStateOf(0L) }
                var multitapShiftMode by remember { mutableStateOf("off") }
                var multitapCycleChars by remember { mutableStateOf<List<String>>(emptyList()) }
                var lastT9PunctMs by remember { mutableLongStateOf(0L) }
                var lastT9PunctIdx by remember { mutableIntStateOf(0) }

                var glideGridOriginInRoot by remember { mutableStateOf(Offset.Zero) }
                val glideKeyCenters = remember { HashMap<Char, Pair<Float, Float>>() }
                val glideTrail = remember { mutableStateListOf<Offset>() }
                var glideActive by remember { mutableStateOf(false) }
                var glideCandidates by remember { mutableStateOf<List<String>>(emptyList()) }
                var glidePostCandidates by remember { mutableStateOf<List<String>>(emptyList()) }
                var glideLastInserted by remember { mutableStateOf("") }
                var glideLastLeadingSpace by remember { mutableStateOf("") }
                var glideLastTrailingSpace by remember { mutableStateOf("") }
                var glideLastPrevWord by remember { mutableStateOf("") }
                LaunchedEffect(settings.isRussian, isSymbols, settings.glideTypingEnabled, settings.keyboardLayoutMode) {
                    glideKeyCenters.clear()
                    glideTrail.clear()
                    glideActive = false
                    glideCandidates = emptyList()
                    glidePostCandidates = emptyList()
                    glideLastInserted = ""
                }
                LaunchedEffect(settings.translatorEnabled) {
                    if (!settings.translatorEnabled && activeDrawer == "translate") {
                        activeDrawer = "none"
                    }
                }

                var aiWords by remember { mutableStateOf<List<String>>(emptyList()) }
                var aiCorrection by remember { mutableStateOf<String?>(null) }
                var aiQuickReplies by remember { mutableStateOf<List<String>>(emptyList()) }
                var aiLoading by remember { mutableStateOf(false) }
                var rewriting by remember { mutableStateOf(false) }

                var hasMicPermission by remember { mutableStateOf(BerryPrefs.hasAudioPermission(context)) }
                val speechRecognizerAvailable = remember(context) { SpeechRecognizer.isRecognitionAvailable(context) }
                var voiceListening by remember { mutableStateOf(false) }
                var voiceProcessingAi by remember { mutableStateOf(false) }
                var voiceRmsLevel by remember { mutableFloatStateOf(0f) }
                var voiceLiveTranscript by remember { mutableStateOf("") }
                var voiceStatus by remember { mutableStateOf<String?>(null) }
                var lastVoiceCommit by remember { mutableStateOf("") }

                val scope = rememberCoroutineScope()
                var popupDismissJob by remember { mutableStateOf<Job?>(null) }
                var bannerJob by remember { mutableStateOf<Job?>(null) }
                var audioCaptureJob by remember { mutableStateOf<Job?>(null) }
                var multitapCommitJob by remember { mutableStateOf<Job?>(null) }

                fun flashBanner(msg: String) {
                    gestureBanner = msg
                    bannerJob?.cancel()
                    bannerJob = scope.launch {
                        delay(1600L)
                        gestureBanner = null
                    }
                }

                fun refreshContext(predictedBefore: String? = null, forceAutoCapSync: Boolean = false) {
                    val prevBefore = beforeCursorSnapshot
                    val icBefore = currentInputConnection?.getTextBeforeCursor(160, 0)?.toString()
                    val before = if (
                        predictedBefore != null &&
                        icBefore != predictedBefore &&
                        (icBefore.isNullOrEmpty() || icBefore == prevBefore)
                    ) {
                        predictedBefore
                    } else {
                        icBefore ?: predictedBefore ?: ""
                    }
                    beforeCursorSnapshot = before
                    if (shiftMode != "caps" && t9Digits.isEmpty() && (forceAutoCapSync || before != prevBefore)) {
                        val shouldCap = settings.autoCapitalize && inputPolicy.allowAutoCapitalize && BerryEngine.shouldAutoCapitalize(before)
                        shiftMode = if (shouldCap) "once" else "off"
                    }
                }

                LaunchedEffect(inputSessionToken, inputPolicy) {
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    t9Digits = ""
                    t9CycleIdx = 0
                    lastT9PunctMs = 0L
                    emojiSearchMode = false
                    emojiSearchQuery = ""
                    clipboardSearchMode = false
                    clipboardSearchQuery = ""
                    if (settings.swipeExtensionsEnabled) {
                        if (inputPolicy.preferNumpad) {
                            extensionPanel = "numpad"
                        } else if (extensionPanel == "numpad") {
                            extensionPanel = "keys"
                        }
                    }
                    refreshContext(forceAutoCapSync = true)
                }

                LaunchedEffect(settings.keyboardLayoutMode) {
                    if (settings.keyboardLayoutMode != "t9" && t9Digits.isNotEmpty()) {
                        runCatching { currentInputConnection?.finishComposingText() }
                        t9Digits = ""
                        t9CycleIdx = 0
                    }
                }

                LaunchedEffect(tick) {
                    val prevAutoCap = settings.autoCapitalize
                    val loaded = BerryPrefs.loadSettings(context)
                    settings = loaded
                    hasMicPermission = BerryPrefs.hasAudioPermission(context)
                    learnedWords = BerryPrefs.loadLearnedWords(context)
                    blockedWords = BerryPrefs.loadBlockedWords(context)
                    learnedBigrams = BerryPrefs.loadLearnedBigrams(context)
                    externalWords = BerryPrefs.loadActiveExternalWords(context, loaded.isRussian)
                    recentEmojis = BerryPrefs.loadRecentEmojis(context)
                    if (inputPolicy.allowClipboardRecord) {
                        tryCapturePrimaryClip(clipboardManager)
                    }
                    clipboardItems = BerryPrefs.loadClipboardEntries(context)
                    quickPhrases = BerryPrefs.loadQuickPhrases(context, loaded.isRussian)
                    textShortcuts = BerryPrefs.loadTextShortcuts(context)
                    if (loaded.suggestContactNames && BerryPrefs.hasContactsPermission(context)) {
                        val cachedContacts = BerryPrefs.loadCachedContactNames(context)
                        contactNames = cachedContacts
                        val lastSynced = BerryPrefs.loadContactsLastSyncedAt(context)
                        val stale = cachedContacts.isEmpty() || (System.currentTimeMillis() - lastSynced) > 600_000L
                        if (stale) {
                            contactNames = withContext(Dispatchers.IO) {
                                BerryPrefs.syncContactsFromDevice(context)
                            }
                        }
                    } else {
                        contactNames = emptyList()
                    }
                    refreshContext(forceAutoCapSync = (loaded.autoCapitalize != prevAutoCap))
                }

                LaunchedEffect(context) {
                    val loadedAssets = withContext(Dispatchers.IO) {
                        BerryEngine.loadAssetDictionaries(context)
                    }
                    if (loadedAssets) {
                        reloadTick++
                    }
                }

                LaunchedEffect(settings.isRussian) {
                    externalWords = BerryPrefs.loadActiveExternalWords(context, settings.isRussian)
                }

                // Live Gemini AI predictions (skips T9/multitap/numpad composing, smart pause debounce, LRU cache)
                LaunchedEffect(
                    beforeCursorSnapshot,
                    settings.aiEnabled,
                    settings.geminiApiKey,
                    settings.aiTone,
                    settings.isRussian,
                    settings.keyboardLayoutMode,
                    t9InputMode,
                    t9Digits,
                    multitapDigit,
                    inputPolicy.allowAi
                ) {
                    if (!settings.aiEnabled || !inputPolicy.allowAi || settings.geminiApiKey.isBlank()) {
                        aiWords = emptyList()
                        aiCorrection = null
                        aiQuickReplies = emptyList()
                        aiLoading = false
                    } else {
                        val (curWord, _) = BerryEngine.extractToken(beforeCursorSnapshot)
                        val gate = BerryEngine.evaluateAiPredictionGate(
                            aiEnabled = settings.aiEnabled,
                            allowAi = inputPolicy.allowAi,
                            beforeCursor = beforeCursorSnapshot,
                            currentWord = curWord,
                            isT9Layout = settings.keyboardLayoutMode == "t9",
                            t9InputMode = t9InputMode,
                            hasActiveT9Session = t9Digits.isNotEmpty(),
                            hasActiveMultitap = multitapDigit.isNotEmpty(),
                            cooldownUntilMs = BerryAiClient.activeCooldownUntilMs(),
                            nowMs = System.currentTimeMillis()
                        )
                        if (!gate.shouldRequest) {
                            aiLoading = false
                            return@LaunchedEffect
                        }
                        val cacheKey = BerryEngine.buildAiContextKey(
                            isRussian = settings.isRussian,
                            tone = settings.aiTone,
                            beforeCursor = beforeCursorSnapshot,
                            currentWord = curWord
                        )
                        BerryAiClient.getCachedPrediction(cacheKey)?.let { cached ->
                            aiWords = cached.nextWords
                            aiCorrection = cached.smartCorrection
                            aiQuickReplies = cached.quickReplies
                            aiLoading = false
                            return@LaunchedEffect
                        }
                        delay(gate.delayMs)
                        aiLoading = true
                        val resp = BerryAiClient.fetchPredictions(
                            apiKey = settings.geminiApiKey,
                            beforeCursor = beforeCursorSnapshot,
                            isRussian = settings.isRussian,
                            tone = settings.aiTone,
                            model = settings.aiModel,
                            autoFallback = settings.aiAutoFallback
                        )
                        if (resp.error == null) {
                            aiWords = resp.nextWords
                            aiCorrection = resp.smartCorrection
                            aiQuickReplies = resp.quickReplies
                        }
                        aiLoading = false
                    }
                }

                val blockedSet = remember(blockedWords) { blockedWords.map { it.lowercase() }.toSet() }
                val predictions = remember(
                    beforeCursorSnapshot,
                    settings,
                    learnedWords,
                    blockedSet,
                    learnedBigrams,
                    externalWords,
                    contactNames,
                    aiWords,
                    aiCorrection,
                    shiftMode,
                    inputPolicy
                ) {
                    BerryEngine.predict(
                        beforeCursor = beforeCursorSnapshot,
                        isRussian = settings.isRussian,
                        settings = settings,
                        learnedWords = learnedWords,
                        aiWords = aiWords,
                        aiCorrection = aiCorrection,
                        shiftMode = shiftMode,
                        externalWords = externalWords,
                        contactNames = contactNames,
                        policy = inputPolicy,
                        learnedBigrams = learnedBigrams,
                        blockedWords = blockedSet
                    )
                }

                val t9PrevWord = remember(beforeCursorSnapshot, t9Digits) {
                    val baseBefore = if (t9Digits.isNotEmpty()) {
                        beforeCursorSnapshot.dropLast(BerryEngine.extractToken(beforeCursorSnapshot).first.length.coerceAtMost(beforeCursorSnapshot.length))
                    } else beforeCursorSnapshot
                    BerryEngine.extractToken(baseBefore).first
                }
                val t9Candidates = remember(
                    t9Digits,
                    settings.isRussian,
                    settings.userDictionaries,
                    shiftMode,
                    t9PrevWord,
                    aiWords,
                    learnedWords,
                    blockedSet,
                    externalWords,
                    contactNames,
                    learnedBigrams,
                    inputPolicy
                ) {
                    if (settings.keyboardLayoutMode != "t9" || t9Digits.isEmpty() || !inputPolicy.allowT9Decoding) {
                        emptyList()
                    } else {
                        BerryEngine.predictT9(
                            digits = t9Digits,
                            isRussian = settings.isRussian,
                            shiftMode = shiftMode,
                            prevWord = t9PrevWord,
                            aiWords = if (inputPolicy.allowAi) aiWords else emptyList(),
                            learnedWords = if (inputPolicy.allowUserDictionary) learnedWords else emptyList(),
                            externalWords = if (inputPolicy.allowUserDictionary) externalWords else emptyList(),
                            contactNames = if (settings.suggestContactNames && inputPolicy.allowUserDictionary) contactNames else emptyList(),
                            learnedBigrams = if (settings.userDictionaries && inputPolicy.allowUserDictionary) learnedBigrams else emptyMap(),
                            userDictionaries = settings.userDictionaries && inputPolicy.allowUserDictionary,
                            blockedWords = blockedSet
                        )
                    }
                }
                val activeT9Word = remember(t9Candidates, t9CycleIdx, t9Digits) {
                    if (t9Digits.isEmpty()) ""
                    else if (t9Candidates.isNotEmpty()) t9Candidates[t9CycleIdx % t9Candidates.size].word
                    else t9Digits
                }

                val effectiveShift = shiftMode != "off"
                val enterAction = remember(editorInfo, tick) {
                    BerryEngine.resolveEnterAction(
                        editorInfo?.imeOptions ?: 0,
                        editorInfo?.inputType ?: 0
                    )
                }
                val rows = remember(settings.isRussian, isSymbols, effectiveShift, settings.langSwitchMode, settings.numberRowEnabled, symbolsPage) {
                    BerryEngine.buildKeyboardRows(
                        settings.isRussian,
                        isSymbols,
                        effectiveShift,
                        settings.langSwitchMode,
                        settings.numberRowEnabled,
                        symbolsPage
                    )
                }

                val currentTypedWord = remember(beforeCursorSnapshot) {
                    BerryEngine.extractToken(beforeCursorSnapshot).first
                }
                LaunchedEffect(currentTypedWord, suppressedAutocorrectWord) {
                    if (suppressedAutocorrectWord != null && !currentTypedWord.equals(suppressedAutocorrectWord, ignoreCase = true)) {
                        suppressedAutocorrectWord = null
                    }
                }
                val spaceAutocorrectWord = remember(currentTypedWord, predictions, settings.autoCorrect, suppressedAutocorrectWord, inputPolicy) {
                    if (!inputPolicy.allowAutocorrect || !inputPolicy.allowSuggestions) {
                        null
                    } else if (suppressedAutocorrectWord != null && currentTypedWord.equals(suppressedAutocorrectWord, ignoreCase = true)) {
                        null
                    } else if (settings.autoCorrect && currentTypedWord.length >= 2) {
                        predictions.autocorrectPreview?.takeIf { !it.equals(currentTypedWord, ignoreCase = true) }
                    } else null
                }
                val spaceLearnWord = remember(
                    currentTypedWord,
                    settings.isRussian,
                    learnedWords,
                    externalWords,
                    contactNames,
                    settings.suggestContactNames,
                    settings.userDictionaries,
                    spaceAutocorrectWord,
                    inputPolicy.allowLearning
                ) {
                    if (!inputPolicy.allowLearning) {
                        null
                    } else {
                        val activeContacts = if (settings.suggestContactNames && inputPolicy.allowUserDictionary) {
                            contactNames
                        } else emptyList()
                        BerryEngine.resolveSpacebarLearnWord(
                            rawWord = currentTypedWord,
                            isRussian = settings.isRussian,
                            learned = learnedWords,
                            contacts = activeContacts,
                            userDictionaries = settings.userDictionaries,
                            hasAutocorrect = spaceAutocorrectWord != null,
                            externalWords = externalWords
                        )
                    }
                }

                fun updateSettings(next: BerrySettings) {
                    settings = next
                    BerryPrefs.saveSettings(context, next)
                }

                fun maybeRecordBigram(prevWord: String, nextWord: String) {
                    if (!settings.userDictionaries || !inputPolicy.allowLearning) return
                    if (prevWord.length >= 2 && nextWord.length >= 2) {
                        learnedBigrams = BerryPrefs.recordBigram(context, prevWord, nextWord)
                    }
                }

                fun commitMultitapPending(): Boolean {
                    multitapCommitJob?.cancel()
                    multitapCommitJob = null
                    if (multitapDigit.isEmpty()) return false
                    val ic = currentInputConnection
                    val chosen = multitapCycleChars.getOrNull(multitapCharIdx) ?: ""
                    if (ic != null && chosen.isNotEmpty()) {
                        ic.commitText(chosen, 1)
                    } else {
                        runCatching { ic?.finishComposingText() }
                    }
                    if (multitapShiftMode == "once" && shiftMode == "once") {
                        shiftMode = "off"
                    }
                    multitapDigit = ""
                    multitapCharIdx = 0
                    multitapLastTapMs = 0L
                    multitapCycleChars = emptyList()
                    refreshContext()
                    return true
                }

                fun scheduleMultitapCommit() {
                    multitapCommitJob?.cancel()
                    multitapCommitJob = scope.launch {
                        delay(BerryEngine.MULTITAP_COMMIT_DELAY_MS)
                        commitMultitapPending()
                    }
                }

                fun clearT9Composing(commitCurrent: Boolean) {
                    commitMultitapPending()
                    if (t9Digits.isEmpty()) return
                    val ic = currentInputConnection
                    if (commitCurrent && ic != null) {
                        val wordToCommit = activeT9Word.ifEmpty { t9Digits }
                        ic.commitText(wordToCommit, 1)
                        val (_, pWord) = BerryEngine.extractToken(beforeCursorSnapshot.dropLast(wordToCommit.length.coerceAtMost(beforeCursorSnapshot.length)))
                        maybeRecordBigram(pWord, wordToCommit)
                    } else {
                        runCatching { ic?.finishComposingText() }
                    }
                    t9Digits = ""
                    t9CycleIdx = 0
                }

                fun selectT9InputMode(nextMode: String) {
                    clearT9Composing(commitCurrent = true)
                    t9InputMode = nextMode
                    BerryPrefs.saveT9InputMode(context, nextMode)
                    lastT9PunctMs = 0L
                    val label = when (nextMode) {
                        "numpad" -> "123 (NumPad)"
                        "multitap" -> if (settings.isRussian) "АБВ (Multitap)" else "ABC (Multitap)"
                        else -> "T9"
                    }
                    flashBanner("Режим: $label")
                }

                fun toggleT9InputMode() {
                    selectT9InputMode(BerryEngine.nextT9InputMode(t9InputMode))
                }

                fun handleMultitapDigitTap(digit: String) {
                    val ic = currentInputConnection ?: return
                    val now = System.currentTimeMillis()
                    val isSameKey = multitapDigit.isNotEmpty() &&
                        multitapDigit == digit &&
                        now - multitapLastTapMs <= BerryEngine.MULTITAP_COMMIT_DELAY_MS
                    if (isSameKey) {
                        val chars = multitapCycleChars.ifEmpty {
                            BerryEngine.getMultitapChars(digit, settings.isRussian, multitapShiftMode)
                        }
                        if (chars.isEmpty()) return
                        val nextIdx = (multitapCharIdx + 1) % chars.size
                        multitapCharIdx = nextIdx
                        multitapLastTapMs = now
                        multitapCycleChars = chars
                        ic.setComposingText(chars[nextIdx], 1)
                        scheduleMultitapCommit()
                        return
                    }
                    if (multitapDigit.isNotEmpty()) {
                        commitMultitapPending()
                    }
                    val effectiveShift = shiftMode
                    val chars = BerryEngine.getMultitapChars(digit, settings.isRussian, effectiveShift)
                    if (chars.isEmpty()) return
                    multitapDigit = digit
                    multitapCharIdx = 0
                    multitapLastTapMs = now
                    multitapShiftMode = effectiveShift
                    multitapCycleChars = chars
                    ic.setComposingText(chars[0], 1)
                    scheduleMultitapCommit()
                }

                fun commitT9Candidate(word: String, appendSpace: Boolean) {
                    lastSpaceTapMs = 0L
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    val ic = currentInputConnection ?: return
                    val suffix = if (appendSpace) " " else ""
                    val prevTok = t9PrevWord
                    ic.beginBatchEdit()
                    ic.commitText(word + suffix, 1)
                    ic.endBatchEdit()
                    if (settings.userDictionaries && inputPolicy.allowLearning) {
                        learnedWords = BerryPrefs.learnWord(context, word)
                        maybeRecordBigram(prevTok, word)
                    }
                    if (shiftMode == "once") shiftMode = "off"
                    t9Digits = ""
                    t9CycleIdx = 0
                    refreshContext()
                }

                fun applyT9DigitChange(nextDigits: String, nextCycle: Int) {
                    val ic = currentInputConnection ?: return
                    if (nextDigits.isEmpty()) {
                        ic.setComposingText("", 1)
                        t9Digits = ""
                        t9CycleIdx = 0
                        refreshContext()
                        return
                    }
                    val nextCands = BerryEngine.predictT9(
                        digits = nextDigits,
                        isRussian = settings.isRussian,
                        shiftMode = shiftMode,
                        prevWord = t9PrevWord,
                        aiWords = if (inputPolicy.allowAi) aiWords else emptyList(),
                        learnedWords = if (inputPolicy.allowUserDictionary) learnedWords else emptyList(),
                        externalWords = if (inputPolicy.allowUserDictionary) externalWords else emptyList(),
                        contactNames = if (settings.suggestContactNames && inputPolicy.allowUserDictionary) contactNames else emptyList(),
                        learnedBigrams = if (settings.userDictionaries && inputPolicy.allowUserDictionary) learnedBigrams else emptyMap(),
                        userDictionaries = settings.userDictionaries && inputPolicy.allowUserDictionary,
                        blockedWords = blockedSet
                    )
                    val safeIdx = if (nextCands.isNotEmpty()) nextCycle % nextCands.size else 0
                    val preview = if (nextCands.isNotEmpty()) nextCands[safeIdx].word else nextDigits
                    t9Digits = nextDigits
                    t9CycleIdx = safeIdx
                    ic.setComposingText(preview, 1)
                    refreshContext()
                }

                fun handleT9DigitTap(digit: String) {
                    lastSpaceTapMs = 0L
                    lastT9PunctMs = 0L
                    pendingAutocorrectUndo = null
                    val ic = currentInputConnection ?: return
                    if (emojiSearchMode) {
                        val keySpec = BerryEngine.getT9Keypad(settings.isRussian).find { it.digit == digit }
                        val firstCh = keySpec?.letters?.firstOrNull()?.toString() ?: digit
                        emojiSearchQuery += firstCh
                        return
                    }
                    if (clipboardSearchMode) {
                        val keySpec = BerryEngine.getT9Keypad(settings.isRussian).find { it.digit == digit }
                        val firstCh = keySpec?.letters?.firstOrNull()?.toString() ?: digit
                        clipboardSearchQuery += firstCh
                        return
                    }
                    if (t9InputMode == "multitap") {
                        handleMultitapDigitTap(digit)
                        return
                    }
                    if (t9InputMode == "numpad" || !inputPolicy.allowT9Decoding) {
                        ic.commitText(digit, 1)
                        refreshContext(beforeCursorSnapshot + digit)
                        return
                    }
                    applyT9DigitChange(t9Digits + digit, 0)
                }

                fun handleT9StarCycle() {
                    lastSpaceTapMs = 0L
                    lastT9PunctMs = 0L
                    val ic = currentInputConnection ?: return
                    if (t9InputMode == "multitap") {
                        commitMultitapPending()
                        ic.commitText(",", 1)
                        refreshContext(beforeCursorSnapshot + ",")
                        return
                    }
                    if (t9Digits.isNotEmpty() && t9Candidates.isNotEmpty()) {
                        val nextIdx = (t9CycleIdx + 1) % t9Candidates.size
                        t9CycleIdx = nextIdx
                        val nextWord = t9Candidates[nextIdx].word
                        ic.setComposingText(nextWord, 1)
                        flashBanner("T9: «$nextWord»")
                        return
                    }
                    ic.commitText(",", 1)
                    refreshContext(beforeCursorSnapshot + ",")
                }

                fun handleT9PunctuationTap() {
                    lastSpaceTapMs = 0L
                    val ic = currentInputConnection ?: return
                    if (emojiSearchMode) {
                        emojiSearchQuery += "."
                        return
                    }
                    if (clipboardSearchMode) {
                        clipboardSearchQuery += "."
                        return
                    }
                    commitMultitapPending()
                    if (!inputPolicy.allowT9Decoding) {
                        ic.commitText("1", 1)
                        refreshContext(beforeCursorSnapshot + "1")
                        return
                    }
                    val now = System.currentTimeMillis()
                    if (t9Digits.isNotEmpty()) {
                        val committed = activeT9Word.ifEmpty { t9Digits }
                        ic.beginBatchEdit()
                        ic.commitText("$committed.", 1)
                        ic.endBatchEdit()
                        if (settings.userDictionaries && inputPolicy.allowLearning) {
                            learnedWords = BerryPrefs.learnWord(context, committed)
                            maybeRecordBigram(t9PrevWord, committed)
                        }
                        if (shiftMode == "once") shiftMode = "off"
                        t9Digits = ""
                        t9CycleIdx = 0
                        lastT9PunctMs = now
                        lastT9PunctIdx = 0
                        refreshContext()
                        return
                    }
                    val before = ic.getTextBeforeCursor(8, 0)?.toString() ?: ""
                    val prevPunct = BerryEngine.T9_PUNCT_CYCLE[lastT9PunctIdx % BerryEngine.T9_PUNCT_CYCLE.size]
                    if (lastT9PunctMs > 0L && now - lastT9PunctMs < 950L && before.endsWith(prevPunct)) {
                        val nextIdx = (lastT9PunctIdx + 1) % BerryEngine.T9_PUNCT_CYCLE.size
                        val nextPunct = BerryEngine.T9_PUNCT_CYCLE[nextIdx]
                        ic.beginBatchEdit()
                        ic.deleteSurroundingText(prevPunct.length, 0)
                        ic.commitText(nextPunct, 1)
                        ic.endBatchEdit()
                        lastT9PunctMs = now
                        lastT9PunctIdx = nextIdx
                        refreshContext()
                    } else {
                        ic.commitText(".", 1)
                        lastT9PunctMs = now
                        lastT9PunctIdx = 0
                        refreshContext()
                    }
                }

                fun handleT9LongLiteral(ch: String) {
                    lastSpaceTapMs = 0L
                    lastT9PunctMs = 0L
                    val ic = currentInputConnection ?: return
                    clearT9Composing(commitCurrent = true)
                    ic.commitText(ch, 1)
                    refreshContext(beforeCursorSnapshot + ch)
                    flashBanner("Символ «$ch»")
                }

                fun learnSpacebarWord(word: String) {
                    if (!inputPolicy.allowLearning) return
                    val clean = word.trim()
                    if (clean.isEmpty()) return
                    lastSpaceTapMs = 0L
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    val ic = currentInputConnection ?: return
                    val rawBefore = ic.getTextBeforeCursor(64, 0)?.toString() ?: ""
                    val effectiveBefore = if (rawBefore.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBefore
                    val (curWord, prevWord) = BerryEngine.extractToken(effectiveBefore)
                    ic.beginBatchEdit()
                    if (curWord.isNotEmpty()) {
                        ic.deleteSurroundingText(curWord.length, 0)
                    }
                    ic.commitText("$clean ", 1)
                    ic.endBatchEdit()
                    learnedWords = BerryPrefs.learnWord(context, clean, force = true)
                    maybeRecordBigram(prevWord, clean)
                    if (shiftMode == "once") shiftMode = "off"
                    val prefix = if (curWord.isNotEmpty()) effectiveBefore.dropLast(curWord.length) else effectiveBefore
                    refreshContext("$prefix$clean ")
                    flashBanner("↑ В словарь: «$clean»")
                }

                fun commitWordReplacement(word: String, appendSpace: Boolean) {
                    lastSpaceTapMs = 0L
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    val ic = currentInputConnection ?: return
                    val rawBefore = ic.getTextBeforeCursor(64, 0)?.toString() ?: ""
                    val effectiveBefore = if (rawBefore.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBefore
                    val (curWord, prevWord) = BerryEngine.extractToken(effectiveBefore)
                    val suffix = if (appendSpace) " " else ""
                    ic.beginBatchEdit()
                    if (curWord.isNotEmpty()) {
                        ic.deleteSurroundingText(curWord.length, 0)
                    }
                    ic.commitText(word + suffix, 1)
                    ic.endBatchEdit()
                    if (settings.userDictionaries && inputPolicy.allowLearning) {
                        learnedWords = BerryPrefs.learnWord(context, word)
                        maybeRecordBigram(prevWord, word)
                    }
                    if (shiftMode == "once") shiftMode = "off"
                    val prefix = if (curWord.isNotEmpty()) effectiveBefore.dropLast(curWord.length) else effectiveBefore
                    refreshContext(prefix + word + suffix)
                }

                fun commitGlideWord(rawWord: String, replacePrevious: Boolean = false) {
                    val clean = rawWord.trim()
                    if (clean.isEmpty()) return
                    lastSpaceTapMs = 0L
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    if (t9Digits.isNotEmpty()) {
                        clearT9Composing(commitCurrent = false)
                    }
                    val ic = currentInputConnection ?: return
                    val rawBefore = ic.getTextBeforeCursor(80, 0)?.toString() ?: ""
                    val effectiveBefore = if (rawBefore.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBefore
                    if (replacePrevious && glideLastInserted.isNotEmpty()) {
                        val expectedSuffix = glideLastLeadingSpace + glideLastInserted + glideLastTrailingSpace
                        if (effectiveBefore.endsWith(expectedSuffix)) {
                            val hadCap = glideLastInserted.first().isUpperCase()
                            val isAllCaps = glideLastInserted.length > 1 && glideLastInserted.all { !it.isLetter() || it.isUpperCase() }
                            val altWord = when {
                                isAllCaps -> clean.uppercase()
                                hadCap -> clean.replaceFirstChar { it.titlecase() }
                                else -> clean
                            }
                            val replacement = glideLastLeadingSpace + altWord + glideLastTrailingSpace
                            ic.beginBatchEdit()
                            ic.deleteSurroundingText(expectedSuffix.length, 0)
                            ic.commitText(replacement, 1)
                            ic.endBatchEdit()
                            glideLastInserted = altWord
                            if (settings.userDictionaries && inputPolicy.allowLearning) {
                                learnedWords = BerryPrefs.learnWord(context, altWord)
                                maybeRecordBigram(glideLastPrevWord, altWord)
                            }
                            refreshContext(effectiveBefore.dropLast(expectedSuffix.length) + replacement)
                            return
                        }
                    }
                    val after = ic.getTextAfterCursor(8, 0)?.toString() ?: ""
                    val prevTok = BerryEngine.extractToken(effectiveBefore).first
                    val finalWord = when (shiftMode) {
                        "caps" -> clean.uppercase()
                        "once" -> clean.replaceFirstChar { it.titlecase() }
                        else -> clean
                    }
                    val leadingSpace = if (effectiveBefore.isNotEmpty() && !effectiveBefore.last().isWhitespace() && effectiveBefore.last() !in "([{«\\"“—-/") " " else ""
                    val trailingSpace = if (!after.startsWith(" ")) " " else ""
                    val insertStr = leadingSpace + finalWord + trailingSpace
                    ic.beginBatchEdit()
                    ic.commitText(insertStr, 1)
                    ic.endBatchEdit()
                    glideLastInserted = finalWord
                    glideLastLeadingSpace = leadingSpace
                    glideLastTrailingSpace = trailingSpace
                    glideLastPrevWord = prevTok
                    if (shiftMode == "once") shiftMode = "off"
                    if (settings.userDictionaries && inputPolicy.allowLearning) {
                        learnedWords = BerryPrefs.learnWord(context, finalWord)
                        maybeRecordBigram(prevTok, finalWord)
                    }
                    refreshContext(effectiveBefore + insertStr)
                }

                fun triggerAiRewrite() {
                    if (rewriting) return
                    if (!inputPolicy.allowAi) {
                        flashBanner("ИИ отключён для этого поля")
                        return
                    }
                    if (!settings.aiEnabled) {
                        flashBanner("Включите ИИ в Настройках")
                        return
                    }
                    if (settings.geminiApiKey.isBlank()) {
                        activeDrawer = "settings"
                        flashBanner("Добавьте Gemini API-ключ в «Все настройки»")
                        return
                    }
                    val ic = currentInputConnection ?: return
                    val before = ic.getTextBeforeCursor(400, 0)?.toString() ?: ""
                    if (before.trim().isEmpty()) {
                        flashBanner("Сначала введите текст для ИИ-правки")
                        return
                    }
                    rewriting = true
                    scope.launch {
                        val (improved, err) = BerryAiClient.rewriteText(
                            apiKey = settings.geminiApiKey,
                            text = before,
                            isRussian = settings.isRussian,
                            tone = settings.aiTone,
                            model = settings.aiModel,
                            autoFallback = settings.aiAutoFallback
                        )
                        rewriting = false
                        if (improved != null) {
                            ic.beginBatchEdit()
                            ic.deleteSurroundingText(before.length, 0)
                            ic.commitText(improved, 1)
                            ic.endBatchEdit()
                            lastSpaceTapMs = 0L
                            pendingAutocorrectUndo = null
                            suppressedAutocorrectWord = null
                            refreshContext(improved)
                            flashBanner("✨ ИИ-правка применена")
                        } else {
                            flashBanner(err ?: "Ошибка ИИ-правки")
                        }
                    }
                }

                fun deleteWholeLastWord() {
                    if (emojiSearchMode) {
                        emojiSearchQuery = emojiSearchQuery.replace(Regex("\\\\S+\\\\s*$"), "")
                        return
                    }
                    if (clipboardSearchMode) {
                        clipboardSearchQuery = clipboardSearchQuery.replace(Regex("\\\\S+\\\\s*$"), "")
                        return
                    }
                    lastSpaceTapMs = 0L
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    val ic = currentInputConnection ?: return
                    val before = ic.getTextBeforeCursor(64, 0)?.toString() ?: ""
                    val match = Regex("\\\\S+\\\\s*$").find(before)
                    if (match != null) {
                        ic.deleteSurroundingText(match.value.length, 0)
                        flashBanner("← Удалено слово")
                        refreshContext(before.dropLast(match.value.length))
                    }
                }

                fun stopVoiceSession(finishComposing: Boolean = true) {
                    audioCaptureActive = false
                    Handler(Looper.getMainLooper()).post {
                        runCatching { serviceSpeechRecognizer?.cancel() }
                        runCatching { serviceSpeechRecognizer?.destroy() }
                        serviceSpeechRecognizer = null
                    }
                    if (finishComposing) {
                        runCatching { currentInputConnection?.finishComposingText() }
                    }
                    voiceListening = false
                    voiceRmsLevel = 0f
                }

                LaunchedEffect(activeDrawer) {
                    if (activeDrawer != "none" && emojiSearchMode) {
                        emojiSearchMode = false
                    }
                    if (activeDrawer != "none" && clipboardSearchMode) {
                        clipboardSearchMode = false
                    }
                    if (activeDrawer != "voice") {
                        audioCaptureActive = false
                        audioCaptureJob?.cancel()
                        stopVoiceSession()
                    } else {
                        hasMicPermission = BerryPrefs.hasAudioPermission(context)
                    }
                }

                DisposableEffect(Unit) {
                    onDispose {
                        audioCaptureActive = false
                        audioCaptureJob?.cancel()
                        stopVoiceSession()
                    }
                }

                fun undoLastVoiceCommit() {
                    val committed = lastVoiceCommit
                    lastVoiceCommit = ""
                    if (committed.isEmpty()) return
                    val ic = currentInputConnection ?: return
                    val before = ic.getTextBeforeCursor(committed.length + 16, 0)?.toString() ?: ""
                    if (before.endsWith(committed)) {
                        ic.deleteSurroundingText(committed.length, 0)
                        refreshContext(before.dropLast(committed.length))
                        flashBanner("Голосовой ввод отменён")
                    } else {
                        deleteWholeLastWord()
                    }
                }

                fun commitVoicePhraseAndRefine(rawText: String, clearComposingFirst: Boolean, skipAi: Boolean = false) {
                    val cleanRaw = rawText.trim()
                    if (cleanRaw.isEmpty()) return
                    val ic = currentInputConnection ?: return
                    lastSpaceTapMs = 0L
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null

                    ic.beginBatchEdit()
                    if (clearComposingFirst) {
                        ic.commitText("", 1)
                    }
                    val rawBefore = ic.getTextBeforeCursor(160, 0)?.toString() ?: ""
                    val after = ic.getTextAfterCursor(32, 0)?.toString() ?: ""
                    val formatted = BerryEngine.applyVoiceCommands(cleanRaw, settings.isRussian)
                    val delta = BerryEngine.buildVoiceInsertion(rawBefore, after, formatted)
                    if (delta.commitText.isNotEmpty()) {
                        ic.commitText(delta.commitText, 1)
                    }
                    ic.endBatchEdit()
                    if (delta.commitText.isEmpty()) return

                    lastVoiceCommit = delta.commitText
                    refreshContext(delta.expectedBefore)

                    val canUseAi = !skipAi && settings.aiEnabled && inputPolicy.allowAi && settings.geminiApiKey.isNotBlank()
                    if (canUseAi) {
                        voiceProcessingAi = true
                        scope.launch {
                            val (refined, _) = BerryAiClient.refineVoiceDictation(
                                apiKey = settings.geminiApiKey,
                                rawTranscript = cleanRaw,
                                beforeCursor = rawBefore,
                                isRussian = settings.isRussian,
                                tone = settings.aiTone,
                                contactNames = contactNames,
                                model = settings.aiModel,
                                autoFallback = settings.aiAutoFallback
                            )
                            voiceProcessingAi = false
                            if (!refined.isNullOrBlank()) {
                                val refinedDelta = BerryEngine.buildVoiceInsertion(rawBefore, after, refined)
                                val currentIc = currentInputConnection ?: return@launch
                                val tailCheck = currentIc.getTextBeforeCursor(delta.commitText.length + 8, 0)?.toString() ?: ""
                                if (refinedDelta.commitText.isNotEmpty() &&
                                    refinedDelta.commitText != delta.commitText &&
                                    tailCheck.endsWith(delta.commitText)
                                ) {
                                    currentIc.beginBatchEdit()
                                    currentIc.deleteSurroundingText(delta.commitText.length, 0)
                                    currentIc.commitText(refinedDelta.commitText, 1)
                                    currentIc.endBatchEdit()
                                    lastVoiceCommit = refinedDelta.commitText
                                    refreshContext(refinedDelta.expectedBefore)
                                    flashBanner("✨ Gemini уточнил диктовку")
                                }
                            }
                        }
                    }
                }

                fun startGeminiAudioRecording() {
                    if (!BerryPrefs.hasAudioPermission(context)) {
                        hasMicPermission = false
                        voiceStatus = "Разрешите микрофон для записи"
                        return
                    }
                    if (!inputPolicy.allowAi || !settings.aiEnabled || settings.geminiApiKey.isBlank()) {
                        voiceStatus = if (!inputPolicy.allowAi) {
                            "Gemini Аудио отключён для этого поля"
                        } else {
                            "Добавьте Gemini API-ключ в Настройках"
                        }
                        return
                    }
                    voiceStatus = null
                    voiceLiveTranscript = ""
                    voiceListening = true
                    audioCaptureActive = true
                    val activeKey = settings.geminiApiKey
                    val activeRussian = settings.isRussian
                    val activeTone = settings.aiTone
                    val activeContacts = contactNames
                    val icSnapshot = currentInputConnection
                    val beforeSnap = icSnapshot?.getTextBeforeCursor(160, 0)?.toString() ?: beforeCursorSnapshot
                    val afterSnap = icSnapshot?.getTextAfterCursor(32, 0)?.toString() ?: ""

                    audioCaptureJob?.cancel()
                    audioCaptureJob = scope.launch(Dispatchers.IO) {
                        val sampleRate = 16000
                        val minBuf = AudioRecord.getMinBufferSize(
                            sampleRate,
                            AudioFormat.CHANNEL_IN_MONO,
                            AudioFormat.ENCODING_PCM_16BIT
                        ).coerceAtLeast(4096)
                        val recorder = runCatching {
                            AudioRecord(
                                MediaRecorder.AudioSource.MIC,
                                sampleRate,
                                AudioFormat.CHANNEL_IN_MONO,
                                AudioFormat.ENCODING_PCM_16BIT,
                                minBuf * 2
                            )
                        }.getOrNull()

                        if (recorder == null || recorder.state != AudioRecord.STATE_INITIALIZED) {
                            runCatching { recorder?.release() }
                            withContext(Dispatchers.Main) {
                                voiceListening = false
                                voiceRmsLevel = 0f
                                voiceStatus = "Не удалось открыть микрофон"
                            }
                            return@launch
                        }

                        serviceAudioRecord = recorder
                        val pcmStream = ByteArrayOutputStream()
                        val readBuf = ShortArray(minBuf / 2)
                        try {
                            recorder.startRecording()
                            val maxPcmBytes = 640_000 // ~20 seconds at 16kHz 16-bit mono
                            while (audioCaptureActive && isActive && pcmStream.size() < maxPcmBytes) {
                                val read = recorder.read(readBuf, 0, readBuf.size)
                                if (read > 0) {
                                    var sumSq = 0.0
                                    for (i in 0 until read) {
                                        val s = readBuf[i].toInt()
                                        pcmStream.write(s and 0xff)
                                        pcmStream.write((s shr 8) and 0xff)
                                        sumSq += (s * s).toDouble()
                                    }
                                    val rms = (sqrt(sumSq / read) / 7000.0).toFloat().coerceIn(0.05f, 1f)
                                    withContext(Dispatchers.Main) {
                                        voiceRmsLevel = rms
                                    }
                                }
                            }
                        } catch (_: SecurityException) {
                            withContext(Dispatchers.Main) {
                                voiceStatus = "Нет разрешения на микрофон"
                            }
                        } finally {
                            runCatching { recorder.stop() }
                            runCatching { recorder.release() }
                            if (serviceAudioRecord === recorder) serviceAudioRecord = null
                        }

                        val pcmBytes = pcmStream.toByteArray()
                        withContext(Dispatchers.Main) {
                            voiceListening = false
                            voiceRmsLevel = 0f
                        }
                        if (pcmBytes.size < 3200) {
                            withContext(Dispatchers.Main) {
                                voiceStatus = "Запись слишком короткая — попробуйте ещё раз"
                            }
                            return@launch
                        }
                        val wavBytes = BerryEngine.encodePcm16MonoToWav(pcmBytes, sampleRate)
                        withContext(Dispatchers.Main) {
                            voiceProcessingAi = true
                            voiceStatus = "Расшифровка Gemini…"
                        }
                        val (refined, err) = BerryAiClient.transcribeAndRefineAudio(
                            apiKey = activeKey,
                            wavBytes = wavBytes,
                            beforeCursor = beforeSnap,
                            isRussian = activeRussian,
                            tone = activeTone,
                            contactNames = activeContacts,
                            model = settings.aiModel,
                            autoFallback = settings.aiAutoFallback
                        )
                        withContext(Dispatchers.Main) {
                            voiceProcessingAi = false
                            if (!refined.isNullOrBlank()) {
                                voiceStatus = null
                                commitVoicePhraseAndRefine(refined, clearComposingFirst = false, skipAi = true)
                                flashBanner("✨ Gemini Аудио")
                            } else {
                                voiceStatus = err ?: "Речь не распознана"
                            }
                        }
                    }
                }

                fun toggleBuiltInVoice() {
                    if (voiceListening) {
                        if (audioCaptureActive) {
                            audioCaptureActive = false
                        } else {
                            Handler(Looper.getMainLooper()).post {
                                runCatching { serviceSpeechRecognizer?.stopListening() }
                            }
                        }
                        return
                    }
                    if (!BerryPrefs.hasAudioPermission(context)) {
                        hasMicPermission = false
                        voiceStatus = "Нажмите «Разрешить микрофон» выше"
                        return
                    }

                    if (settings.voiceMode == "gemini_audio" || !speechRecognizerAvailable) {
                        if (!speechRecognizerAvailable && (!inputPolicy.allowAi || !settings.aiEnabled || settings.geminiApiKey.isBlank())) {
                            voiceStatus = "Служба речи недоступна; добавьте Gemini ключ для режима Аудио"
                            return
                        }
                        startGeminiAudioRecording()
                        return
                    }

                    Handler(Looper.getMainLooper()).post {
                        runCatching { serviceSpeechRecognizer?.destroy() }
                        val rec = runCatching { SpeechRecognizer.createSpeechRecognizer(context) }.getOrNull()
                        if (rec == null) {
                            voiceStatus = "Не удалось создать SpeechRecognizer"
                            return@post
                        }
                        serviceSpeechRecognizer = rec
                        rec.setRecognitionListener(object : RecognitionListener {
                            override fun onReadyForSpeech(params: Bundle?) {
                                voiceListening = true
                                voiceStatus = null
                                voiceLiveTranscript = ""
                                voiceRmsLevel = 0.2f
                            }
                            override fun onBeginningOfSpeech() {
                                voiceRmsLevel = 0.4f
                            }
                            override fun onRmsChanged(rmsdB: Float) {
                                voiceRmsLevel = ((rmsdB + 2f) / 12f).coerceIn(0.05f, 1f)
                            }
                            override fun onBufferReceived(buffer: ByteArray?) {}
                            override fun onEndOfSpeech() {
                                voiceRmsLevel = 0.1f
                            }
                            override fun onError(error: Int) {
                                voiceListening = false
                                voiceRmsLevel = 0f
                                runCatching { currentInputConnection?.commitText("", 1) }
                                voiceStatus = when (error) {
                                    SpeechRecognizer.ERROR_NO_MATCH,
                                    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Речь не распознана — попробуйте ещё раз"
                                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                                        hasMicPermission = false
                                        "Нет разрешения на микрофон"
                                    }
                                    SpeechRecognizer.ERROR_NETWORK,
                                    SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Нет сети для системной диктовки"
                                    else -> "Ошибка диктовки (код $error)"
                                }
                            }
                            override fun onPartialResults(partialResults: Bundle?) {
                                val partial = partialResults
                                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                    ?.firstOrNull()
                                    ?.trim()
                                    .orEmpty()
                                if (partial.isNotEmpty()) {
                                    voiceLiveTranscript = partial
                                    currentInputConnection?.setComposingText(partial, 1)
                                }
                            }
                            override fun onResults(results: Bundle?) {
                                voiceListening = false
                                voiceRmsLevel = 0f
                                val raw = results
                                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                    ?.firstOrNull()
                                    ?.trim()
                                    .orEmpty()
                                voiceLiveTranscript = ""
                                if (raw.isNotEmpty()) {
                                    commitVoicePhraseAndRefine(raw, clearComposingFirst = true)
                                } else {
                                    currentInputConnection?.commitText("", 1)
                                }
                            }
                            override fun onEvent(eventType: Int, params: Bundle?) {}
                        })

                        val recIntent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                            putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (settings.isRussian) "ru-RU" else "en-US")
                            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                        }
                        voiceStatus = null
                        voiceListening = true
                        rec.startListening(recIntent)
                    }
                }

                fun handleBackspace() {
                    if (emojiSearchMode) {
                        if (emojiSearchQuery.isNotEmpty()) {
                            emojiSearchQuery = emojiSearchQuery.dropLast(1)
                        } else {
                            emojiSearchMode = false
                            activeDrawer = "emoji"
                        }
                        return
                    }
                    if (clipboardSearchMode) {
                        if (clipboardSearchQuery.isNotEmpty()) {
                            clipboardSearchQuery = clipboardSearchQuery.dropLast(1)
                        } else {
                            clipboardSearchMode = false
                            activeDrawer = "clipboard"
                        }
                        return
                    }
                    if (multitapDigit.isNotEmpty()) {
                        multitapCommitJob?.cancel()
                        multitapCommitJob = null
                        multitapDigit = ""
                        multitapCharIdx = 0
                        multitapLastTapMs = 0L
                        multitapCycleChars = emptyList()
                        currentInputConnection?.setComposingText("", 1)
                        refreshContext()
                        return
                    }
                    if (t9Digits.isNotEmpty()) {
                        lastSpaceTapMs = 0L
                        lastT9PunctMs = 0L
                        applyT9DigitChange(t9Digits.dropLast(1), 0)
                        return
                    }
                    lastSpaceTapMs = 0L
                    val ic = currentInputConnection ?: return
                    val selected = ic.getSelectedText(0)
                    val curPending = pendingAutocorrectUndo
                    if (selected.isNullOrEmpty() && curPending != null) {
                        val rawBefore = ic.getTextBeforeCursor(64, 0)?.toString() ?: ""
                        val effectiveBefore = if (rawBefore.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBefore
                        if (BerryEngine.canUndoAutocorrect(effectiveBefore, curPending)) {
                            val replaceLen = curPending.correctedWord.length + 1
                            ic.beginBatchEdit()
                            ic.deleteSurroundingText(replaceLen, 0)
                            ic.commitText(curPending.originalWord, 1)
                            ic.endBatchEdit()
                            pendingAutocorrectUndo = null
                            suppressedAutocorrectWord = curPending.originalWord.lowercase()
                            refreshContext(effectiveBefore.dropLast(replaceLen) + curPending.originalWord)
                            flashBanner("Автокоррект отменён: «\${curPending.originalWord}»")
                            return
                        }
                    }
                    pendingAutocorrectUndo = null
                    if (selected.isNullOrEmpty() && glideLastInserted.isNotEmpty()) {
                        val expectedGlide = glideLastLeadingSpace + glideLastInserted + glideLastTrailingSpace
                        val rawBeforeGlide = ic.getTextBeforeCursor(80, 0)?.toString() ?: ""
                        val effBeforeGlide = if (rawBeforeGlide.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBeforeGlide
                        if (expectedGlide.isNotEmpty() && effBeforeGlide.endsWith(expectedGlide)) {
                            val undoneWord = glideLastInserted
                            ic.deleteSurroundingText(expectedGlide.length, 0)
                            glideLastInserted = ""
                            glidePostCandidates = emptyList()
                            refreshContext(effBeforeGlide.dropLast(expectedGlide.length))
                            flashBanner("Жест отменён: «\$undoneWord»")
                            return
                        }
                    }
                    glideLastInserted = ""
                    glidePostCandidates = emptyList()
                    if (!selected.isNullOrEmpty()) {
                        ic.commitText("", 1)
                    } else {
                        ic.deleteSurroundingTextInCodePoints(1, 0)
                    }
                    refreshContext()
                }

                fun handleSpace() {
                    if (emojiSearchMode) {
                        emojiSearchQuery += " "
                        return
                    }
                    if (clipboardSearchMode) {
                        clipboardSearchQuery += " "
                        return
                    }
                    if (multitapDigit.isNotEmpty()) {
                        commitMultitapPending()
                    }
                    if (t9Digits.isNotEmpty()) {
                        val wordToCommit = activeT9Word.ifEmpty { t9Digits }
                        commitT9Candidate(wordToCommit, appendSpace = true)
                        return
                    }
                    val ic = currentInputConnection ?: return
                    val now = System.currentTimeMillis()
                    val rawBefore = ic.getTextBeforeCursor(64, 0)?.toString() ?: ""
                    val effectiveBefore = if (rawBefore.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBefore

                    if (settings.doubleSpacePeriod && inputPolicy.allowDoubleSpacePeriod && lastSpaceTapMs > 0L && now - lastSpaceTapMs <= BerryEngine.DOUBLE_SPACE_WINDOW_MS) {
                        val deleteCount = BerryEngine.computeDoubleSpacePeriodDeleteCount(effectiveBefore)
                        if (deleteCount > 0) {
                            val after = ic.getTextAfterCursor(16, 0)?.toString() ?: ""
                            val addTrailingSpace = !(after.startsWith(" ") || after.startsWith("\\t"))
                            val commitStr = if (addTrailingSpace) ". " else "."
                            ic.beginBatchEdit()
                            ic.deleteSurroundingText(deleteCount, 0)
                            ic.commitText(commitStr, 1)
                            ic.endBatchEdit()
                            lastSpaceTapMs = 0L
                            pendingAutocorrectUndo = null
                            suppressedAutocorrectWord = null
                            refreshContext(effectiveBefore.dropLast(deleteCount) + commitStr)
                            return
                        }
                    }
                    lastSpaceTapMs = now

                    val (word, prevWord) = BerryEngine.extractToken(effectiveBefore)
                    val isSuppressed = suppressedAutocorrectWord != null &&
                        word.equals(suppressedAutocorrectWord, ignoreCase = true)
                    if (word.isNotEmpty() && settings.textShortcutsEnabled && inputPolicy.allowAutocorrect && !isSuppressed) {
                        val expanded = BerryEngine.resolveTextShortcut(word, textShortcuts)
                        if (expanded != null) {
                            val nextBefore = effectiveBefore.dropLast(word.length) + "$expanded "
                            ic.beginBatchEdit()
                            ic.deleteSurroundingText(word.length, 0)
                            ic.commitText("$expanded ", 1)
                            ic.endBatchEdit()
                            pendingAutocorrectUndo = AutocorrectUndoState(
                                originalWord = word,
                                correctedWord = expanded,
                                expectedTail = nextBefore.takeLast(32)
                            )
                            suppressedAutocorrectWord = null
                            flashBanner("Автозамена: «$word» → «$expanded»")
                            refreshContext(nextBefore)
                            return
                        }
                    }
                    if (word.length >= 2 && settings.autoCorrect && inputPolicy.allowAutocorrect && !isSuppressed) {
                        val localFix = BerryEngine.correctTypo(
                            word,
                            settings.isRussian,
                            if (settings.userDictionaries && inputPolicy.allowUserDictionary) learnedWords else emptyList(),
                            if (settings.suggestContactNames && inputPolicy.allowUserDictionary) contactNames else emptyList(),
                            shiftMode,
                            if (settings.userDictionaries && inputPolicy.allowUserDictionary) externalWords else emptyList(),
                            blockedSet
                        )
                        val fix = localFix ?: (if (inputPolicy.allowAi) aiCorrection else null)?.takeIf {
                            it.isNotBlank() && !it.contains(' ') && !it.equals(word, ignoreCase = true)
                        }?.let { if (shiftMode == "caps") it.uppercase() else it }
                        if (fix != null) {
                            val nextBefore = effectiveBefore.dropLast(word.length) + "$fix "
                            ic.beginBatchEdit()
                            ic.deleteSurroundingText(word.length, 0)
                            ic.commitText("$fix ", 1)
                            ic.endBatchEdit()
                            maybeRecordBigram(prevWord, fix)
                            pendingAutocorrectUndo = AutocorrectUndoState(
                                originalWord = word,
                                correctedWord = fix,
                                expectedTail = nextBefore.takeLast(32)
                            )
                            suppressedAutocorrectWord = null
                            flashBanner("Автокоррект: «$word» → «$fix»")
                            refreshContext(nextBefore)
                            return
                        }
                    }
                    pendingAutocorrectUndo = null
                    suppressedAutocorrectWord = null
                    if (!isSuppressed && word.length >= 2) {
                        if (word.length >= 3 && settings.userDictionaries && inputPolicy.allowLearning) {
                            learnedWords = BerryPrefs.learnWord(context, word)
                        }
                        maybeRecordBigram(prevWord, word)
                    }
                    ic.commitText(" ", 1)
                    refreshContext("$effectiveBefore ")
                }

                fun handleKeyCommit(key: KeyDef, overrideChar: String? = null) {
                    when (key.type) {
                        KeyType.CHAR -> {
                            lastSpaceTapMs = 0L
                            pendingAutocorrectUndo = null
                            glideLastInserted = ""
                            glidePostCandidates = emptyList()
                            if (t9Digits.isNotEmpty()) {
                                clearT9Composing(commitCurrent = true)
                            }
                            val ch = overrideChar ?: key.label
                            if (emojiSearchMode) {
                                emojiSearchQuery += ch
                                if (shiftMode == "once") shiftMode = "off"
                                return
                            }
                            if (clipboardSearchMode) {
                                clipboardSearchQuery += ch
                                if (shiftMode == "once") shiftMode = "off"
                                return
                            }
                            val ic = currentInputConnection
                            if (ic != null) {
                                val selectedText = ic.getSelectedText(0)?.toString() ?: ""
                                val wrappedSel = if (selectedText.isNotEmpty()) {
                                    BerryEngine.wrapSelectionWithPair(selectedText, ch)
                                } else null
                                if (wrappedSel != null) {
                                    val req = android.view.inputmethod.ExtractedTextRequest()
                                    val ext = ic.getExtractedText(req, 0)
                                    val absStart = if (ext != null && ext.startOffset >= 0 && ext.selectionStart >= 0 && ext.selectionEnd >= 0) {
                                        ext.startOffset + minOf(ext.selectionStart, ext.selectionEnd)
                                    } else -1
                                    ic.beginBatchEdit()
                                    ic.commitText(wrappedSel, 1)
                                    if (absStart >= 0) {
                                        ic.setSelection(absStart, absStart + wrappedSel.length)
                                    }
                                    ic.endBatchEdit()
                                    if (shiftMode == "once") shiftMode = "off"
                                    flashBanner("Обёрнуто: \${ch.first()}")
                                    refreshContext(beforeCursorSnapshot + wrappedSel)
                                } else if (inputPolicy.allowSmartPunctuation && BerryEngine.isSmartPunctuation(ch)) {
                                    val rawBefore = ic.getTextBeforeCursor(64, 0)?.toString() ?: ""
                                    val effectiveBefore = if (rawBefore.isEmpty() && beforeCursorSnapshot.isNotEmpty()) beforeCursorSnapshot else rawBefore
                                    val after = ic.getTextAfterCursor(16, 0)?.toString() ?: ""
                                    val delta = BerryEngine.computeSmartPunctuationEdit(effectiveBefore, after, ch)
                                    ic.beginBatchEdit()
                                    if (delta.deleteBefore > 0) {
                                        ic.deleteSurroundingText(delta.deleteBefore, 0)
                                    }
                                    ic.commitText(delta.commitText, 1)
                                    ic.endBatchEdit()
                                    if (shiftMode == "once") shiftMode = "off"
                                    refreshContext(delta.expectedBefore)
                                } else {
                                    ic.commitText(ch, 1)
                                    if (shiftMode == "once") shiftMode = "off"
                                    refreshContext(beforeCursorSnapshot + ch)
                                }
                            }
                        }
                        KeyType.SHIFT -> {
                            lastSpaceTapMs = 0L
                            pendingAutocorrectUndo = null
                            val ic = currentInputConnection
                            val selectedText = ic?.getSelectedText(0)?.toString() ?: ""
                            if (ic != null && selectedText.isNotEmpty()) {
                                val nextCase = BerryEngine.cycleSelectionCase(selectedText)
                                if (nextCase != selectedText) {
                                    val req = android.view.inputmethod.ExtractedTextRequest()
                                    val ext = ic.getExtractedText(req, 0)
                                    val absStart = if (ext != null && ext.startOffset >= 0 && ext.selectionStart >= 0 && ext.selectionEnd >= 0) {
                                        ext.startOffset + minOf(ext.selectionStart, ext.selectionEnd)
                                    } else -1
                                    ic.beginBatchEdit()
                                    ic.commitText(nextCase, 1)
                                    if (absStart >= 0) {
                                        ic.setSelection(absStart, absStart + nextCase.length)
                                    }
                                    ic.endBatchEdit()
                                    lastShiftTapMs = 0L
                                    flashBanner("Регистр: \${nextCase.take(18)}")
                                    refreshContext(beforeCursorSnapshot + nextCase)
                                    return
                                }
                            }
                            val now = System.currentTimeMillis()
                            shiftMode = if (now - lastShiftTapMs < 450L) {
                                if (shiftMode == "caps") "off" else "caps"
                            } else {
                                if (shiftMode == "off") "once" else "off"
                            }
                            lastShiftTapMs = now
                            if (shiftMode == "caps") {
                                flashBanner("CAPS LOCK")
                            }
                            if (t9Digits.isNotEmpty()) {
                                applyT9DigitChange(t9Digits, t9CycleIdx)
                            }
                        }
                        KeyType.BACKSPACE -> handleBackspace()
                        KeyType.LAYER -> {
                            lastSpaceTapMs = 0L
                            pendingAutocorrectUndo = null
                            clearT9Composing(commitCurrent = true)
                            symbolsPage = 0
                            isSymbols = !isSymbols
                        }
                        KeyType.SYMPAGE -> {
                            symbolsPage = if (symbolsPage == 0) 1 else 0
                        }
                        KeyType.GLOBE -> {
                            lastSpaceTapMs = 0L
                            clearT9Composing(commitCurrent = true)
                            updateSettings(settings.copy(isRussian = !settings.isRussian))
                            flashBanner(if (!settings.isRussian) "Язык: Русский" else "Language: English")
                        }
                        KeyType.SPACE -> handleSpace()
                        KeyType.ENTER -> {
                            lastSpaceTapMs = 0L
                            if (emojiSearchMode) {
                                emojiSearchMode = false
                                activeDrawer = "emoji"
                                return
                            }
                            if (clipboardSearchMode) {
                                clipboardSearchMode = false
                                activeDrawer = "clipboard"
                                return
                            }
                            clearT9Composing(commitCurrent = true)
                            val ic = currentInputConnection
                            if (enterAction == EnterAction.ENTER) {
                                ic?.sendKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER))
                                ic?.sendKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ENTER))
                                refreshContext(beforeCursorSnapshot + "\\n")
                            } else {
                                val handled = ic?.performEditorAction(enterAction.imeAction) == true
                                if (!handled) {
                                    sendDefaultEditorAction(true)
                                }
                                refreshContext()
                            }
                        }
                    }
                }

                val density = LocalDensity.current
                val thresholdDp = remember(settings.swipeSensitivity) {
                    BerryEngine.resolveGestureThresholds(settings.swipeSensitivity)
                }
                val flickThresholdPx = with(density) { thresholdDp.flickUpDp.dp.toPx() }
                val swipeDeletePx = with(density) { thresholdDp.swipeLeftDp.dp.toPx() }
                val swipeExtPx = with(density) { thresholdDp.swipeExtDp.dp.toPx() }
                val spaceSwipePx = with(density) { thresholdDp.spaceSwipeDp.dp.toPx() }
                val holdCancelThresholdPx = with(density) { thresholdDp.holdCancelDp.dp.toPx() }
                val pressedShiftPx = with(density) { 1.5.dp.toPx() }
                val altDragActivationPx = with(density) { thresholdDp.altDragDp.dp.toPx() }
                val altCellWidthPx = with(density) { 32.dp.toPx() }
                val altCellGapPx = with(density) { 2.dp.toPx() }
                val altPopupPadPx = with(density) { 4.dp.toPx() }

                MaterialTheme {
                    CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .wrapContentHeight(unbounded = false)
                                .background(tokens.keyboardBg)
                                .windowInsetsPadding(
                                    WindowInsets.navigationBars.union(WindowInsets.displayCutout).only(
                                        WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                                    )
                                )
                                .padding(start = 4.dp, end = 4.dp, top = 3.dp, bottom = 4.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            // 1. Compact Top 5-Icon BlackBerry Utility Toolbar
                            if (settings.showQuickModesBar) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 2.dp),
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    ToolbarIconButton(
                                        icon = Icons.Rounded.Mic,
                                        label = "Голосовой ввод",
                                        active = activeDrawer == "voice",
                                        tokens = tokens,
                                        modifier = Modifier.weight(1f),
                                        height = metrics.toolbarHeight
                                    ) {
                                        emitFeedback(settings, hostView = hostView)
                                        activeDrawer = if (activeDrawer == "voice") "none" else "voice"
                                    }
                                    ToolbarIconButton(
                                        icon = Icons.Rounded.Mood,
                                        label = "Смайлики",
                                        active = activeDrawer == "emoji",
                                        tokens = tokens,
                                        modifier = Modifier.weight(1f),
                                        height = metrics.toolbarHeight
                                    ) {
                                        emitFeedback(settings, hostView = hostView)
                                        activeDrawer = if (activeDrawer == "emoji") "none" else "emoji"
                                    }
                                    // Keyboard / Hold for Quick Settings
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(metrics.toolbarHeight)
                                            .clip(RoundedCornerShape(9.dp))
                                            .background(
                                                if (activeDrawer == "none" || activeDrawer == "settings")
                                                    tokens.primaryContainer
                                                else Color.Transparent
                                            )
                                            .pointerInput(settings, activeDrawer) {
                                                awaitEachGesture {
                                                    val down = awaitFirstDown(requireUnconsumed = false)
                                                    val startMs = System.currentTimeMillis()
                                                    var triggeredHold = false
                                                    val holdMs = settings.longPressDelayMs.coerceIn(200, 700).toLong()
                                                    val holdJob = scope.launch {
                                                        delay(holdMs)
                                                        triggeredHold = true
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        activeDrawer = if (activeDrawer == "settings") "none" else "settings"
                                                    }
                                                    while (true) {
                                                        val ev = awaitPointerEvent()
                                                        val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                                        if (!ch.pressed) {
                                                            ch.consume()
                                                            break
                                                        }
                                                    }
                                                    holdJob.cancel()
                                                    if (!triggeredHold && System.currentTimeMillis() - startMs < holdMs) {
                                                        emitFeedback(settings, hostView = hostView)
                                                        activeDrawer = "none"
                                                        extensionPanel = "keys"
                                                    }
                                                }
                                            },
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Keyboard,
                                                contentDescription = "Клавиатура (удерживайте для настроек)",
                                                tint = if (activeDrawer == "none" || activeDrawer == "settings")
                                                    tokens.onPrimaryContainer
                                                else tokens.keySubText,
                                                modifier = Modifier.size(17.dp)
                                            )
                                            Box(
                                                modifier = Modifier
                                                    .size(4.dp)
                                                    .clip(CircleShape)
                                                    .background(tokens.primary)
                                            )
                                        }
                                    }
                                    ToolbarIconButton(
                                        icon = Icons.Rounded.TextFields,
                                        label = "Редактор",
                                        active = activeDrawer == "editor",
                                        tokens = tokens,
                                        modifier = Modifier.weight(1f),
                                        height = metrics.toolbarHeight
                                    ) {
                                        emitFeedback(settings, hostView = hostView)
                                        activeDrawer = if (activeDrawer == "editor") "none" else "editor"
                                    }
                                    ToolbarIconButton(
                                        icon = Icons.Rounded.ContentPaste,
                                        label = "Буфер обмена",
                                        active = activeDrawer == "clipboard",
                                        tokens = tokens,
                                        modifier = Modifier.weight(1f),
                                        height = metrics.toolbarHeight
                                    ) {
                                        emitFeedback(settings, hostView = hostView)
                                        activeDrawer = if (activeDrawer == "clipboard") "none" else "clipboard"
                                    }
                                    if (settings.translatorEnabled) {
                                        ToolbarIconButton(
                                            icon = Icons.Rounded.Translate,
                                            label = "Переводчик RU↔EN",
                                            active = activeDrawer == "translate",
                                            tokens = tokens,
                                            modifier = Modifier.weight(1f),
                                            height = metrics.toolbarHeight
                                        ) {
                                            emitFeedback(settings, hostView = hostView)
                                            activeDrawer = if (activeDrawer == "translate") "none" else "translate"
                                        }
                                    }
                                }
                            }

                            val hasSubBarSlot = true
                            val bodyHeight = metrics.bodyHeight(settings.physicalEmulation, hasSubBarSlot, settings.numberRowEnabled)
                            val navBarBottomPx = WindowInsets.navigationBars.getBottom(density)

                            LaunchedEffect(
                                bodyHeight,
                                navBarBottomPx,
                                settings.numberRowEnabled,
                                settings.keyboardLayoutMode,
                                isSymbols,
                                rows.size,
                                emojiSearchMode,
                                settings.showQuickModesBar,
                                activeDrawer,
                                compactLandscape,
                                splitActive,
                                effectiveSplitGapDp
                            ) {
                                syncWindowLayoutPass()
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (effectiveOneHandedMode == "right") {
                                    BerryOneHandedGutter(
                                        isLeftHanded = false,
                                        tokens = tokens,
                                        onExpand = {
                                            emitFeedback(settings, hostView = hostView)
                                            updateSettings(settings.copy(oneHandedMode = "off"))
                                        },
                                        onFlip = {
                                            emitFeedback(settings, hostView = hostView)
                                            updateSettings(settings.copy(oneHandedMode = "left"))
                                        },
                                        modifier = Modifier.height(bodyHeight + 28.dp)
                                    )
                                }

                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                            val activeQuickPaste = quickPasteClip
                            LaunchedEffect(activeQuickPaste) {
                                if (activeQuickPaste != null) {
                                    val remaining = BerryEngine.getQuickPasteRemainingMs(
                                        activeQuickPaste.copiedAt,
                                        System.currentTimeMillis()
                                    )
                                    if (remaining <= 0L) {
                                        quickPasteClip = null
                                    } else {
                                        delay(remaining)
                                        if (quickPasteClip == activeQuickPaste) {
                                            quickPasteClip = null
                                        }
                                    }
                                }
                            }
                            val isMidWordForQuickPaste = remember(beforeCursorSnapshot) {
                                BerryEngine.extractToken(beforeCursorSnapshot).first.isNotBlank()
                            }

                            // 2. Compact Material You Suggestion Strip OR Live Emoji Search Results Strip
                            BerrySuggestionStrip(
                                tokens = tokens,
                                metrics = metrics,
                                settings = settings,
                                inputPolicy = inputPolicy,
                                quickPasteClip = activeQuickPaste,
                                isMidWord = isMidWordForQuickPaste,
                                onAcceptQuickPaste = { clip ->
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    lastSpaceTapMs = 0L
                                    currentInputConnection?.commitText(clip.text, 1)
                                    refreshContext(beforeCursorSnapshot + clip.text)
                                    dismissQuickPaste(clip)
                                },
                                onDismissQuickPaste = { clip ->
                                    emitFeedback(settings, hostView = hostView)
                                    dismissQuickPaste(clip)
                                },
                                emojiSearchMode = emojiSearchMode,
                                emojiSearchQuery = emojiSearchQuery,
                                clipboardSearchMode = clipboardSearchMode,
                                clipboardSearchQuery = clipboardSearchQuery,
                                clipboardItems = clipboardItems,
                                onCloseClipboardSearch = {
                                    emitFeedback(settings, hostView = hostView)
                                    clipboardSearchMode = false
                                    activeDrawer = "clipboard"
                                },
                                onClearClipboardSearch = {
                                    emitFeedback(settings, hostView = hostView)
                                    clipboardSearchQuery = ""
                                },
                                onPickClipboardSearchItem = { clip ->
                                    lastSpaceTapMs = 0L
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    val isPinned = clipboardItems.any { it.text == clip && it.pinned }
                                    val resolved = if (isPinned) {
                                        BerryEngine.expandClipboardTemplate(clip, System.currentTimeMillis(), settings.isRussian)
                                    } else clip
                                    currentInputConnection?.commitText(resolved, 1)
                                    clipboardSearchMode = false
                                    clipboardSearchQuery = ""
                                    refreshContext(beforeCursorSnapshot + resolved)
                                },
                                recentEmojis = recentEmojis,
                                t9InputMode = t9InputMode,
                                isSymbols = isSymbols,
                                t9Digits = t9Digits,
                                t9CycleIdx = t9CycleIdx,
                                t9Candidates = t9Candidates,
                                multitapCycleChars = multitapCycleChars,
                                multitapCharIdx = multitapCharIdx,
                                glideActive = glideActive,
                                glideCandidates = glideCandidates,
                                glidePostCandidates = glidePostCandidates,
                                predictions = predictions,
                                aiLoading = aiLoading,
                                rewriting = rewriting,
                                onCloseEmojiSearch = {
                                    emitFeedback(settings, hostView = hostView)
                                    emojiSearchMode = false
                                    emojiSearchQuery = ""
                                    activeDrawer = "emoji"
                                },
                                onClearEmojiSearch = {
                                    emitFeedback(settings, hostView = hostView)
                                    emojiSearchQuery = ""
                                },
                                onPickEmoji = { emoji ->
                                    lastSpaceTapMs = 0L
                                    emitFeedback(settings, hostView = hostView)
                                    currentInputConnection?.commitText(emoji, 1)
                                    recentEmojis = BerryPrefs.pushRecentEmoji(context, emoji)
                                    refreshContext(beforeCursorSnapshot + emoji)
                                },
                                onDpadLeft = {
                                    emitFeedback(settings, hostView = hostView)
                                    val now = SystemClock.uptimeMillis()
                                    currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_LEFT, 0))
                                    currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DPAD_LEFT, 0))
                                },
                                onDpadRight = {
                                    emitFeedback(settings, hostView = hostView)
                                    if (!commitMultitapPending()) {
                                        val now = SystemClock.uptimeMillis()
                                        currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_RIGHT, 0))
                                        currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DPAD_RIGHT, 0))
                                    }
                                },
                                onToggleT9InputMode = {
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    toggleT9InputMode()
                                },
                                onQuickSymTap = { sym ->
                                    emitFeedback(settings, hostView = hostView)
                                    if (sym == " ") {
                                        handleSpace()
                                    } else {
                                        val out = if (sym.length > 1 || sym.startsWith(".") || sym.startsWith("@")) {
                                            val before = currentInputConnection?.getTextBeforeCursor(4, 0)?.toString() ?: beforeCursorSnapshot
                                            BerryEngine.applyContextualDomainInsert(before, sym)
                                        } else sym
                                        handleKeyCommit(KeyDef("t9num_$sym", out, type = KeyType.CHAR), out)
                                    }
                                },
                                onPickMultitapIndex = { idx ->
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    multitapCharIdx = idx
                                    commitMultitapPending()
                                },
                                onCommitT9Candidate = { word ->
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    commitT9Candidate(word, appendSpace = true)
                                },
                                onPickGlidePostCandidate = { idx, word ->
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    if (idx > 0) {
                                        commitGlideWord(word, replacePrevious = true)
                                    }
                                    glidePostCandidates = emptyList()
                                },
                                onPickSuggestion = { item ->
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    if (item.isEmoji) {
                                        lastSpaceTapMs = 0L
                                        currentInputConnection?.commitText("\${item.word} ", 1)
                                        refreshContext(beforeCursorSnapshot + "\${item.word} ")
                                    } else {
                                        commitWordReplacement(item.word, appendSpace = true)
                                    }
                                },
                                pendingForgetWord = pendingForgetWord,
                                onRequestForgetWord = { word ->
                                    val clean = word.trim()
                                    if (clean.isNotEmpty()) {
                                        emitFeedback(settings, hostView = hostView)
                                        pendingForgetWord = clean
                                    }
                                },
                                onConfirmForgetWord = { word ->
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    blockedWords = BerryPrefs.blockWord(context, word)
                                    learnedWords = BerryPrefs.loadLearnedWords(context)
                                    learnedBigrams = BerryPrefs.loadLearnedBigrams(context)
                                    pendingForgetWord = null
                                    flashBanner("Слово «$word» скрыто из подсказок")
                                },
                                onCancelForgetWord = {
                                    emitFeedback(settings, hostView = hostView)
                                    pendingForgetWord = null
                                },
                                onTriggerAiRewrite = {
                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                    triggerAiRewrite()
                                },
                                onToggleQuickSettings = {
                                    activeDrawer = if (activeDrawer == "settings") "none" else "settings"
                                }
                            )

                            // 3 & 4. Locked-height body container so toolbar drawers & panels never jump in height
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(bodyHeight)
                            ) {
                                when {
                                    activeDrawer == "emoji" -> BerryEmojiDrawer(
                                        tokens = tokens,
                                        metrics = metrics,
                                        recentEmojis = recentEmojis,
                                        onPickEmoji = { emoji ->
                                            lastSpaceTapMs = 0L
                                            emitFeedback(settings)
                                            currentInputConnection?.commitText(emoji, 1)
                                            recentEmojis = BerryPrefs.pushRecentEmoji(context, emoji)
                                            refreshContext(beforeCursorSnapshot + emoji)
                                        },
                                        onOpenSearch = { initialQuery ->
                                            emitFeedback(settings, isFlick = true, hostView = hostView)
                                            emojiSearchQuery = initialQuery
                                            emojiSearchMode = true
                                            activeDrawer = "none"
                                        },
                                        onBackspace = {
                                            emitFeedback(settings)
                                            handleBackspace()
                                        },
                                        onClose = { activeDrawer = "none" },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    activeDrawer == "voice" -> BerryVoiceDrawer(
                                        tokens = tokens,
                                        isRussian = settings.isRussian,
                                        voiceMode = if (inputPolicy.allowAi) settings.voiceMode else "smart",
                                        onSelectVoiceMode = { mode ->
                                            if (voiceListening) stopVoiceSession()
                                            voiceStatus = null
                                            updateSettings(settings.copy(voiceMode = mode))
                                        },
                                        isListening = voiceListening,
                                        isProcessingAi = voiceProcessingAi,
                                        hasMicPermission = hasMicPermission,
                                        aiVoiceAllowed = settings.aiEnabled && inputPolicy.allowAi,
                                        hasGeminiKey = settings.geminiApiKey.isNotBlank(),
                                        speechRecognizerAvailable = speechRecognizerAvailable,
                                        rmsLevel = voiceRmsLevel,
                                        liveTranscript = voiceLiveTranscript,
                                        voiceStatus = voiceStatus,
                                        canUndoVoice = lastVoiceCommit.isNotEmpty(),
                                        onToggleMic = {
                                            emitFeedback(settings, hostView = hostView)
                                            toggleBuiltInVoice()
                                        },
                                        onRequestMicPermission = {
                                            emitFeedback(settings, hostView = hostView)
                                            runCatching {
                                                val permIntent = Intent(context, MainActivity::class.java).apply {
                                                    putExtra("request_audio_perm", true)
                                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                                                }
                                                context.startActivity(permIntent)
                                            }
                                        },
                                        onOpenAiSettings = {
                                            emitFeedback(settings, hostView = hostView)
                                            stopVoiceSession()
                                            activeDrawer = "settings"
                                        },
                                        onUndoVoice = {
                                            emitFeedback(settings, hostView = hostView)
                                            undoLastVoiceCommit()
                                        },
                                        onDeleteWord = {
                                            emitFeedback(settings, hostView = hostView)
                                            deleteWholeLastWord()
                                        },
                                        onInsertPhrase = { phrase ->
                                            emitFeedback(settings, isFlick = true, hostView = hostView)
                                            commitVoicePhraseAndRefine(phrase, clearComposingFirst = false, skipAi = true)
                                        },
                                        onClose = {
                                            stopVoiceSession()
                                            activeDrawer = "none"
                                        },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    activeDrawer == "editor" -> BerryEditorDrawer(
                                        tokens = tokens,
                                        onMoveCursor = { delta, extend ->
                                            emitFeedback(settings)
                                            val code = if (delta < 0) KeyEvent.KEYCODE_DPAD_LEFT else KeyEvent.KEYCODE_DPAD_RIGHT
                                            val meta = if (extend) KeyEvent.META_SHIFT_ON else 0
                                            val repeatCount = abs(delta).coerceAtLeast(1)
                                            repeat(repeatCount) {
                                                val now = SystemClock.uptimeMillis()
                                                currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0, meta))
                                                currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0, meta))
                                            }
                                        },
                                        onMoveLine = { dir, extend ->
                                            emitFeedback(settings)
                                            val code = if (dir < 0) KeyEvent.KEYCODE_DPAD_UP else KeyEvent.KEYCODE_DPAD_DOWN
                                            val meta = if (extend) KeyEvent.META_SHIFT_ON else 0
                                            val now = SystemClock.uptimeMillis()
                                            currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0, meta))
                                            currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0, meta))
                                        },
                                        onJumpEdge = { toStart, extend ->
                                            emitFeedback(settings)
                                            val code = if (toStart) KeyEvent.KEYCODE_MOVE_HOME else KeyEvent.KEYCODE_MOVE_END
                                            val meta = if (extend) KeyEvent.META_SHIFT_ON else 0
                                            val now = SystemClock.uptimeMillis()
                                            currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0, meta))
                                            currentInputConnection?.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0, meta))
                                        },
                                        onSelectAll = {
                                            emitFeedback(settings)
                                            currentInputConnection?.performContextMenuAction(android.R.id.selectAll)
                                        },
                                        onCopy = {
                                            emitFeedback(settings, isFlick = true)
                                            currentInputConnection?.performContextMenuAction(android.R.id.copy)
                                            if (inputPolicy.allowClipboardRecord) {
                                                if (tryCapturePrimaryClip(clipboardManager)) {
                                                    clipboardItems = BerryPrefs.loadClipboardEntries(context)
                                                    flashBanner("Скопировано")
                                                } else {
                                                    flashBanner("Скопировано (без сохранения в историю)")
                                                }
                                            } else {
                                                flashBanner("Скопировано (без сохранения в историю)")
                                            }
                                        },
                                        onCut = {
                                            emitFeedback(settings)
                                            currentInputConnection?.performContextMenuAction(android.R.id.cut)
                                            flashBanner("Вырезано")
                                        },
                                        onPaste = {
                                            emitFeedback(settings, isFlick = true)
                                            currentInputConnection?.performContextMenuAction(android.R.id.paste)
                                        },
                                        onDeleteWord = {
                                            emitFeedback(settings)
                                            deleteWholeLastWord()
                                        },
                                        onClose = { activeDrawer = "none" },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    activeDrawer == "clipboard" -> BerryClipboardDrawer(
                                        tokens = tokens,
                                        items = clipboardItems,
                                        searchQuery = clipboardSearchQuery,
                                        onOpenSearch = {
                                            emitFeedback(settings, hostView = hostView)
                                            emojiSearchMode = false
                                            clipboardSearchMode = true
                                            activeDrawer = "none"
                                        },
                                        onClearSearch = {
                                            emitFeedback(settings, hostView = hostView)
                                            clipboardSearchQuery = ""
                                        },
                                        onPasteItem = { clip ->
                                            lastSpaceTapMs = 0L
                                            emitFeedback(settings, isFlick = true)
                                            val isPinned = clipboardItems.any { it.text == clip && it.pinned }
                                            val resolved = if (isPinned) {
                                                BerryEngine.expandClipboardTemplate(clip, System.currentTimeMillis(), settings.isRussian)
                                            } else clip
                                            currentInputConnection?.commitText(resolved, 1)
                                            activeDrawer = "none"
                                            refreshContext(beforeCursorSnapshot + resolved)
                                        },
                                        onTogglePinItem = { clip ->
                                            emitFeedback(settings, isFlick = true)
                                            clipboardItems = BerryPrefs.togglePinClipboardItem(context, clip)
                                        },
                                        onRemoveItem = { clip ->
                                            emitFeedback(settings)
                                            clipboardItems = BerryPrefs.removeClipboardItem(context, clip)
                                        },
                                        onClearAll = {
                                            emitFeedback(settings)
                                            clipboardItems = BerryPrefs.clearUnpinnedClipboardHistory(context)
                                        },
                                        onClose = { activeDrawer = "none" },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    activeDrawer == "translate" -> BerryTranslateDrawer(
                                        tokens = tokens,
                                        initialText = beforeCursorSnapshot.takeLast(600),
                                        settings = settings,
                                        aiAllowed = settings.aiEnabled && inputPolicy.allowAi,
                                        hasGeminiKey = settings.geminiApiKey.isNotBlank(),
                                        apiKey = settings.geminiApiKey,
                                        onReplaceText = { translated ->
                                            lastSpaceTapMs = 0L
                                            emitFeedback(settings, isFlick = true)
                                            val ic = currentInputConnection
                                            if (ic != null) {
                                                val beforeLen = beforeCursorSnapshot.length
                                                if (beforeLen > 0) {
                                                    ic.deleteSurroundingText(beforeLen, 0)
                                                }
                                                ic.commitText(translated, 1)
                                            }
                                            activeDrawer = "none"
                                            refreshContext(translated)
                                        },
                                        onInsertText = { translated ->
                                            lastSpaceTapMs = 0L
                                            emitFeedback(settings, isFlick = true)
                                            currentInputConnection?.commitText(translated, 1)
                                            activeDrawer = "none"
                                            refreshContext(beforeCursorSnapshot + translated)
                                        },
                                        onClose = { activeDrawer = "none" },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    activeDrawer == "settings" -> BerryQuickSettingsDrawer(
                                        tokens = tokens,
                                        settings = settings,
                                        onUpdateSettings = { updateSettings(it) },
                                        onOpenFullSettings = {
                                            activeDrawer = "none"
                                            startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                                        },
                                        onClose = { activeDrawer = "none" },
                                        modifier = Modifier.fillMaxSize()
                                    )
                                    else -> {
                                        Column(
                                            modifier = Modifier.fillMaxSize(),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            if (hasSubBarSlot) {
                                                BerrySubBarRow(
                                                    tokens = tokens,
                                                    metrics = metrics,
                                                    settings = settings,
                                                    inputPolicy = inputPolicy,
                                                    gestureBanner = gestureBanner,
                                                    aiQuickReplies = aiQuickReplies,
                                                    t9Digits = t9Digits,
                                                    t9InputMode = t9InputMode,
                                                    isSymbols = isSymbols,
                                                    symbolsPage = symbolsPage,
                                                    extensionPanel = extensionPanel,
                                                    onCommitQuickReply = { reply ->
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        currentInputConnection?.commitText("$reply ", 1)
                                                        refreshContext()
                                                    },
                                                    onToggleT9Layout = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        clearT9Composing(commitCurrent = true)
                                                        val nextMode = if (settings.keyboardLayoutMode == "t9") "qwerty" else "t9"
                                                        updateSettings(settings.copy(keyboardLayoutMode = nextMode))
                                                        if (extensionPanel != "keys") extensionPanel = "keys"
                                                        flashBanner(if (nextMode == "t9") "Режим T9 3×4" else "QWERTY")
                                                    },
                                                    onToggleNumpad = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        if (settings.keyboardLayoutMode == "t9") {
                                                            isSymbols = false
                                                            if (extensionPanel != "keys") extensionPanel = "keys"
                                                            selectT9InputMode(if (t9InputMode == "numpad") "t9" else "numpad")
                                                        } else {
                                                            extensionPanel = if (extensionPanel == "numpad") "keys" else "numpad"
                                                        }
                                                    },
                                                    onTogglePhrases = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        extensionPanel = if (extensionPanel == "phrases") "keys" else "phrases"
                                                    }
                                                )
                                            }

                                            when {
                                                settings.swipeExtensionsEnabled && extensionPanel == "numpad" -> BerryNumpadPanel(
                                                    tokens = tokens,
                                                    metrics = metrics,
                                                    physicalEmulation = settings.physicalEmulation,
                                                    enterAction = enterAction,
                                                    onChar = { ch ->
                                                        emitFeedback(settings)
                                                        currentInputConnection?.commitText(ch, 1)
                                                        refreshContext()
                                                    },
                                                    onBackspace = {
                                                        emitFeedback(settings)
                                                        handleBackspace()
                                                    },
                                                    onEnter = {
                                                        emitFeedback(settings)
                                                        handleKeyCommit(KeyDef("enter", "↵", type = KeyType.ENTER))
                                                    },
                                                    onReturnToKeys = { extensionPanel = "keys" },
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .weight(1f)
                                                )
                                                settings.swipeExtensionsEnabled && extensionPanel == "phrases" -> BerryQuickPhrasesPanel(
                                                    tokens = tokens,
                                                    phrases = quickPhrases,
                                                    onInsertPhrase = { phrase ->
                                                        emitFeedback(settings, isFlick = true)
                                                        currentInputConnection?.commitText("$phrase ", 1)
                                                        extensionPanel = "keys"
                                                        refreshContext()
                                                    },
                                                    onRemovePhrase = { idx ->
                                                        val next = quickPhrases.filterIndexed { i, _ -> i != idx }
                                                        quickPhrases = next
                                                        BerryPrefs.saveQuickPhrases(context, settings.isRussian, next)
                                                    },
                                                    onReturnToKeys = { extensionPanel = "keys" },
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .weight(1f)
                                                )
                                                settings.keyboardLayoutMode == "t9" -> BerryT9KeypadSection(
                                                    tokens = tokens,
                                                    metrics = metrics,
                                                    settings = settings,
                                                    shiftMode = shiftMode,
                                                    enterAction = enterAction,
                                                    hasActiveT9Word = t9InputMode == "t9" && t9Digits.isNotEmpty(),
                                                    t9InputMode = t9InputMode,
                                                    isSymbols = isSymbols,
                                                    activeDrawer = activeDrawer,
                                                    compactLandscape = compactLandscape,
                                                    swipeDeletePx = swipeDeletePx,
                                                    spaceSwipePx = spaceSwipePx,
                                                    holdCancelPx = holdCancelThresholdPx,
                                                    altDragPx = altDragActivationPx,
                                                    altCellWidthPx = altCellWidthPx,
                                                    altCellGapPx = altCellGapPx,
                                                    altPopupPadPx = altPopupPadPx,
                                                    onToggleT9InputMode = {
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        toggleT9InputMode()
                                                    },
                                                    onDigitTap = { d ->
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleT9DigitTap(d)
                                                    },
                                                    onSymCharTap = { ch ->
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleKeyCommit(KeyDef("t9sym_$ch", ch, type = KeyType.CHAR), ch)
                                                    },
                                                    onPunctTap = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleT9PunctuationTap()
                                                    },
                                                    onStarTap = {
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        handleT9StarCycle()
                                                    },
                                                    onLongChar = { ch ->
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        handleT9LongLiteral(ch)
                                                    },
                                                    onSpaceTap = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleSpace()
                                                    },
                                                    onSwitchLang = {
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        handleKeyCommit(KeyDef("globe", "", type = KeyType.GLOBE), null)
                                                    },
                                                    onBackspaceTap = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleBackspace()
                                                    },
                                                    onDeleteWord = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        clearT9Composing(commitCurrent = false)
                                                        deleteWholeLastWord()
                                                    },
                                                    onShiftTap = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleKeyCommit(KeyDef("shift", "⇧", type = KeyType.SHIFT), null)
                                                    },
                                                    onToggleCaps = {
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        shiftMode = if (shiftMode == "caps") "off" else "caps"
                                                        if (t9Digits.isNotEmpty()) {
                                                            applyT9DigitChange(t9Digits, t9CycleIdx)
                                                        }
                                                    },
                                                    onSymbolsTap = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleKeyCommit(KeyDef("layer", "?123", type = KeyType.LAYER), null)
                                                    },
                                                    onEnterTap = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        handleKeyCommit(KeyDef("enter", "↵", type = KeyType.ENTER), null)
                                                    },
                                                    onOpenSettings = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        activeDrawer = if (activeDrawer == "settings") "none" else "settings"
                                                    },
                                                    onOpenEditor = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        activeDrawer = if (activeDrawer == "editor") "none" else "editor"
                                                    },
                                                    onOpenClipboard = {
                                                        emitFeedback(settings, hostView = hostView)
                                                        activeDrawer = if (activeDrawer == "clipboard") "none" else "clipboard"
                                                    },
                                                    onOpenEmoji = {
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        activeDrawer = if (activeDrawer == "emoji") "none" else "emoji"
                                                    },
                                                    onLearnT9Word = {
                                                        emitFeedback(settings, isFlick = true, hostView = hostView)
                                                        val cand = activeT9Word.trim()
                                                        if (cand.isNotEmpty()) {
                                                            learnedWords = BerryPrefs.learnWord(context, cand, force = true)
                                                            flashBanner("Запомнено: «$cand»")
                                                            clearT9Composing(commitCurrent = true)
                                                        } else {
                                                            handleT9StarCycle()
                                                        }
                                                    },
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .weight(1f)
                                                )
                                                else -> {
                                                    // Iconic 4-Row BlackBerry Keycaps + Metallic Fret Bars + Flick Chips + Glide Trail
                                                    BoxWithConstraints(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .weight(1f)
                                                            .onGloballyPositioned { coords ->
                                                                glideGridOriginInRoot = coords.positionInRoot()
                                                            }
                                                    ) {
                                                    val rawKeySum = rows.fold(0.dp) { acc, r ->
                                                        acc + if (r.firstOrNull()?.isNumberRow == true) metrics.numberRowHeight else metrics.keyHeight
                                                    }
                                                    val innerGapCount = (rows.size - 1).coerceAtLeast(0)
                                                    val fretSlotCount = if (settings.physicalEmulation) innerGapCount else 0
                                                    val rawTotalGaps = metrics.rowsTopPad +
                                                        metrics.rowTopPad * innerGapCount +
                                                        metrics.rowGap * (innerGapCount + fretSlotCount) +
                                                        metrics.fretHeight * fretSlotCount
                                                    val availHeight = maxHeight
                                                    val rowFitScale = if (
                                                        availHeight.value.isFinite() &&
                                                        rawKeySum.value > 0f &&
                                                        availHeight < rawKeySum + rawTotalGaps - 0.5.dp
                                                    ) {
                                                        ((availHeight - rawTotalGaps).coerceAtLeast(0.dp) / rawKeySum).coerceIn(0.45f, 1f)
                                                    } else {
                                                        1f
                                                    }
                                                    val effRowsTopPad = metrics.rowsTopPad * rowFitScale
                                                    val effRowTopPad = metrics.rowTopPad * rowFitScale
                                                    Column(
                                                        modifier = Modifier
                                                            .fillMaxSize()
                                                            .padding(top = effRowsTopPad),
                                                        verticalArrangement = Arrangement.spacedBy(metrics.rowGap)
                                                    ) {
                                    rows.forEachIndexed { rowIdx, row ->
                                        val splitData = if (splitActive) BerryEngine.splitRow(row) else null
                                        val displayKeys = if (splitData != null) splitData.left + splitData.right else row
                                        val splitLeftSize = splitData?.left?.size ?: -1
                                        val innerSplitGapDp = (effectiveSplitGapDp - metrics.keyGap * 2).coerceAtLeast(0.dp)
                                        val rowHasPopup = displayKeys.any { it.id == popupKey?.id || it.id == altPopup?.keyId }
                                        val rowKeyHeight = (if (row.firstOrNull()?.isNumberRow == true) metrics.numberRowHeight else metrics.keyHeight) * rowFitScale
                                        val rowGapAboveDp = if (rowIdx == 0) {
                                            effRowsTopPad
                                        } else if (settings.physicalEmulation) {
                                            effRowTopPad + metrics.fretHeight + metrics.rowGap * 2f
                                        } else {
                                            effRowTopPad + metrics.rowGap
                                        }
                                        val rowGapAbovePx = with(density) { rowGapAboveDp.toPx() }
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(top = if (rowIdx == 0) 0.dp else effRowTopPad)
                                                .height(rowKeyHeight)
                                                .zIndex(if (rowHasPopup) 50f else (10 + rowIdx).toFloat()),
                                            horizontalArrangement = Arrangement.spacedBy(metrics.keyGap)
                                        ) {
                                            displayKeys.forEachIndexed { colIdx, key ->
                                                val flickWord = if (!isSymbols && key.type == KeyType.CHAR) {
                                                    predictions.flickMap[key.id]
                                                } else null
                                                val isPressed = pressedKeyId == key.id
                                                val activeAltOverlay = altPopup?.takeIf { it.keyId == key.id }
                                                val isAltPopupOpen = activeAltOverlay != null
                                                val isPopup = settings.keyMagnification && popupKey?.id == key.id && key.type == KeyType.CHAR && !isAltPopupOpen
                                                val isAction = key.type == KeyType.SHIFT || key.type == KeyType.BACKSPACE || key.type == KeyType.LAYER || key.type == KeyType.SYMPAGE || key.type == KeyType.GLOBE
                                                val isEnter = key.type == KeyType.ENTER
                                                val isShiftCaps = key.type == KeyType.SHIFT && shiftMode == "caps"
                                                val isShiftOnce = key.type == KeyType.SHIFT && shiftMode == "once"

                                                val bg = when {
                                                    isEnter -> if (enterAction.isPrimaryAccent) tokens.primary else tokens.primaryContainer
                                                    isShiftCaps -> tokens.primary
                                                    isShiftOnce -> tokens.primaryContainer
                                                    isAction -> tokens.actionKeyBg
                                                    else -> tokens.keyBg
                                                }
                                                val fg = when {
                                                    isEnter -> if (enterAction.isPrimaryAccent) tokens.onPrimary else tokens.onPrimaryContainer
                                                    isShiftCaps -> tokens.onPrimary
                                                    isShiftOnce -> tokens.onPrimaryContainer
                                                    isAction -> tokens.actionKeyText
                                                    else -> tokens.keyText
                                                }

                                                val showSpaceLearnHere = key.type == KeyType.SPACE && spaceLearnWord != null && (splitData == null || colIdx < splitLeftSize)
                                                val isSpaceWithLearn = showSpaceLearnHere
                                                Box(
                                                    modifier = Modifier
                                                        .weight(key.weight)
                                                        .height(rowKeyHeight)
                                                        .zIndex(if (isAltPopupOpen) 45f else if (isPopup) 40f else if (flickWord != null || isSpaceWithLearn) 20f else 1f)
                                                ) {
                                                    // 1) Draw Keycap FIRST so floating flick-up chips & popups paint ON TOP
                                                    val outerShape = RoundedCornerShape(if (settings.physicalEmulation) 8.dp else 14.dp)
                                                    val innerShape = RoundedCornerShape(if (settings.physicalEmulation) 7.dp else 14.dp)
                                                    val currentKey by rememberUpdatedState(key)
                                                    val currentColIdx by rememberUpdatedState(colIdx)
                                                    val currentRowSize by rememberUpdatedState(displayKeys.size)
                                                    val currentFlickWord by rememberUpdatedState(flickWord)
                                                    val currentSpaceLearnWord by rememberUpdatedState(spaceLearnWord)
                                                    val currentSettings by rememberUpdatedState(settings)
                                                    val currentInputPolicy by rememberUpdatedState(inputPolicy)
                                                    val currentBeforeSnapshot by rememberUpdatedState(beforeCursorSnapshot)
                                                    val currentHostView by rememberUpdatedState(hostView)
                                                    val onCommitKey by rememberUpdatedState { k: KeyDef, ov: String? ->
                                                        handleKeyCommit(k, ov)
                                                    }
                                                    val onBackspaceRepeatAction by rememberUpdatedState {
                                                        handleBackspace()
                                                    }
                                                    val onToggleCapsLockAction by rememberUpdatedState {
                                                        shiftMode = if (shiftMode == "caps") "off" else "caps"
                                                        lastShiftTapMs = 0L
                                                        flashBanner(if (shiftMode == "caps") "CAPS LOCK" else "Строчные буквы")
                                                    }
                                                    val onCommitWord by rememberUpdatedState { w: String ->
                                                        commitWordReplacement(w, appendSpace = true)
                                                    }
                                                    val onLearnSpaceAction by rememberUpdatedState { w: String ->
                                                        learnSpacebarWord(w)
                                                    }
                                                    val onDeleteWordAction by rememberUpdatedState {
                                                        deleteWholeLastWord()
                                                    }
                                                    val onUpdateLang by rememberUpdatedState {
                                                        val nextLang = !currentSettings.isRussian
                                                        updateSettings(currentSettings.copy(isRussian = nextLang))
                                                        flashBanner(if (nextLang) "Язык: Русский" else "Language: English")
                                                    }
                                                    val onOpenNumpad by rememberUpdatedState {
                                                        extensionPanel = "numpad"
                                                    }
                                                    val currentPrevWordForGlide by rememberUpdatedState(BerryEngine.extractToken(beforeCursorSnapshot).first)
                                                    val currentLearnedForGlide by rememberUpdatedState(
                                                        if (settings.userDictionaries && inputPolicy.allowUserDictionary) learnedWords else emptyList()
                                                    )
                                                    val currentExternalForGlide by rememberUpdatedState(
                                                        if (settings.userDictionaries && inputPolicy.allowUserDictionary) externalWords else emptyList()
                                                    )
                                                    val currentBigramsForGlide by rememberUpdatedState(
                                                        if (settings.userDictionaries && inputPolicy.allowUserDictionary) learnedBigrams else emptyMap()
                                                    )
                                                    val currentBlockedForGlide by rememberUpdatedState(blockedSet)
                                                    val onCommitGlideWord by rememberUpdatedState { w: String ->
                                                        commitGlideWord(w, replacePrevious = false)
                                                    }
                                                    var keyOriginInGrid by remember { mutableStateOf(Offset.Zero) }
                                                    val currentKeyOriginInGrid by rememberUpdatedState(keyOriginInGrid)
                                                    Box(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .height(rowKeyHeight)
                                                            .onGloballyPositioned { coords ->
                                                                val pos = coords.positionInRoot() - glideGridOriginInRoot
                                                                keyOriginInGrid = pos
                                                                if (!isSymbols && key.type == KeyType.CHAR && key.label.length == 1) {
                                                                    glideKeyCenters[key.label.lowercase().first()] = Pair(
                                                                        pos.x + coords.size.width / 2f,
                                                                        pos.y + coords.size.height / 2f
                                                                    )
                                                                }
                                                            }
                                                            .graphicsLayer {
                                                                translationY = if (isPressed) pressedShiftPx else 0f
                                                            }
                                                            .then(
                                                                if (settings.physicalEmulation) {
                                                                    Modifier
                                                                        .clip(outerShape)
                                                                        .background(if (isPressed) tokens.keyBorder else tokens.keyShadow)
                                                                        .padding(bottom = if (isPressed) 0.5.dp else 2.5.dp)
                                                                        .clip(innerShape)
                                                                        .background(bg)
                                                                        .border(1.dp, tokens.keyBorder, innerShape)
                                                                } else {
                                                                    Modifier
                                                                        .clip(innerShape)
                                                                        .background(bg)
                                                                }
                                                            )
                                                            .pointerInput(key.id, key.type, settings.swipeSensitivity, settings.glideTypingEnabled, isSymbols) {
                                                                awaitEachGesture {
                                                                    val down = awaitFirstDown(requireUnconsumed = false)
                                                                    val activeKey = currentKey
                                                                    val activeCol = currentColIdx
                                                                    val activeRowLen = currentRowSize
                                                                    val activeSettings = currentSettings
                                                                    val activeFlick = currentFlickWord
                                                                    val activeSpaceLearn = currentSpaceLearnWord
                                                                    val activeView = currentHostView
                                                                    pressedKeyId = activeKey.id
                                                                    altPopup = null
                                                                    if (activeSettings.keyMagnification && activeKey.type == KeyType.CHAR) {
                                                                        popupDismissJob?.cancel()
                                                                        popupKey = activeKey
                                                                    }
                                                                    var totalDx = 0f
                                                                    var totalDy = 0f
                                                                    var prevPos = down.position
                                                                    var shiftLongTriggered = false
                                                                    var backspaceRepeatActive = false
                                                                    var altPopupActive = false
                                                                    var activeAltContextual = false
                                                                    var activeAltChars = emptyList<String>()
                                                                    var activeAltAlign = "center"
                                                                    var activeAltDefaultIdx = 0
                                                                    var activeAltSelectedIdx = 0
                                                                    var holdJob: Job? = null

                                                                    val glideEnabledHere = activeSettings.glideTypingEnabled &&
                                                                        !isSymbols &&
                                                                        activeKey.type == KeyType.CHAR &&
                                                                        activeKey.label.length == 1
                                                                    val glideCentersSnapshot = if (glideEnabledHere) glideKeyCenters.toMap() else emptyMap()
                                                                    val glidePoints = ArrayList<Pair<Float, Float>>()
                                                                    val glideVisited = ArrayList<Char>()
                                                                    var glideGestureActive = false
                                                                    var glidePathLen = 0f
                                                                    var glideLastDecodeMs = 0L
                                                                    var glideLocalCandidates = emptyList<String>()
                                                                    val glideUnitPx = if (glideCentersSnapshot.size >= 2) {
                                                                        var sum = 0f
                                                                        var cnt = 0
                                                                        val vals = glideCentersSnapshot.values.toList()
                                                                        for (i in vals.indices) {
                                                                            var minD = Float.MAX_VALUE
                                                                            for (j in vals.indices) {
                                                                                if (i == j) continue
                                                                                val d = hypot(vals[i].first - vals[j].first, vals[i].second - vals[j].second)
                                                                                if (d > 4f && d < minD) minD = d
                                                                            }
                                                                            if (minD < Float.MAX_VALUE) {
                                                                                sum += minD
                                                                                cnt++
                                                                            }
                                                                        }
                                                                        if (cnt > 0) sum / cnt else 80f
                                                                    } else 80f
                                                                    if (glideEnabledHere && glideCentersSnapshot.size >= 2) {
                                                                        val sx = currentKeyOriginInGrid.x + down.position.x
                                                                        val sy = currentKeyOriginInGrid.y + down.position.y
                                                                        glidePoints.add(Pair(sx, sy))
                                                                        glideVisited.add(activeKey.label.lowercase().first())
                                                                    }

                                                                    val longPressMs = activeSettings.longPressDelayMs.coerceIn(200, 700).toLong()
                                                                    if (activeKey.type == KeyType.SHIFT) {
                                                                        holdJob = scope.launch {
                                                                            delay(longPressMs)
                                                                            if (hypot(totalDx, totalDy) < holdCancelThresholdPx) {
                                                                                shiftLongTriggered = true
                                                                                emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                                onToggleCapsLockAction()
                                                                            }
                                                                        }
                                                                    } else if (activeKey.type == KeyType.BACKSPACE) {
                                                                        holdJob = scope.launch {
                                                                            delay(longPressMs)
                                                                            if (hypot(totalDx, totalDy) < holdCancelThresholdPx) {
                                                                                backspaceRepeatActive = true
                                                                                var repeatIdx = 0
                                                                                while (isActive) {
                                                                                    onBackspaceRepeatAction()
                                                                                    val waitMs = BerryEngine.computeBackspaceRepeatDelayMs(repeatIdx)
                                                                                    if (repeatIdx == 0 || waitMs >= 55L || repeatIdx % 2 == 0) {
                                                                                        emitFeedback(activeSettings, isFlick = false, hostView = activeView)
                                                                                    }
                                                                                    repeatIdx++
                                                                                    delay(waitMs)
                                                                                }
                                                                            }
                                                                        }
                                                                    } else if (activeKey.type == KeyType.CHAR) {
                                                                        val contextualDomains = if (activeKey.label == ".") {
                                                                            BerryEngine.getContextualDotPopupChars(currentInputPolicy.fieldKind, activeSettings.isRussian)
                                                                        } else emptyList()
                                                                        val rawPopupChars = if (contextualDomains.isNotEmpty()) contextualDomains else activeKey.popupChars
                                                                        if (rawPopupChars.isNotEmpty()) {
                                                                            val isCtx = contextualDomains.isNotEmpty()
                                                                            val align = BerryEngine.resolveAltPopupAlign(activeCol, activeRowLen, activeKey.id)
                                                                            val (dispChars, defIdx) = if (isCtx) {
                                                                                Pair(rawPopupChars, 0)
                                                                            } else {
                                                                                BerryEngine.buildAltPopupDisplayChars(rawPopupChars, align)
                                                                            }
                                                                            activeAltContextual = isCtx
                                                                            activeAltChars = dispChars
                                                                            activeAltAlign = align
                                                                            activeAltDefaultIdx = defIdx
                                                                            activeAltSelectedIdx = defIdx
                                                                            holdJob = scope.launch {
                                                                                delay(longPressMs)
                                                                                if (hypot(totalDx, totalDy) < holdCancelThresholdPx && !glideGestureActive) {
                                                                                    altPopupActive = true
                                                                                    if (popupKey?.id == activeKey.id) {
                                                                                        popupKey = null
                                                                                    }
                                                                                    emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                                    altPopup = AltPopupOverlay(
                                                                                        keyId = activeKey.id,
                                                                                        chars = dispChars,
                                                                                        align = align,
                                                                                        defaultIndex = defIdx,
                                                                                        selectedIndex = defIdx,
                                                                                        isContextualDomain = isCtx
                                                                                    )
                                                                                }
                                                                            }
                                                                        }
                                                                    }

                                                                    while (true) {
                                                                        val ev = awaitPointerEvent()
                                                                        val change = ev.changes.firstOrNull { it.id == down.id } ?: break
                                                                        if (!change.pressed) {
                                                                            change.consume()
                                                                            break
                                                                        }
                                                                        val delta = change.position - prevPos
                                                                        totalDx += delta.x
                                                                        totalDy += delta.y
                                                                        prevPos = change.position
                                                                        if (altPopupActive && activeAltChars.isNotEmpty()) {
                                                                            val nextIdx = if (activeAltContextual) {
                                                                                if (hypot(totalDx, totalDy) < altDragActivationPx) {
                                                                                    activeAltDefaultIdx
                                                                                } else {
                                                                                    val cols = 3
                                                                                    val rowsCnt = (activeAltChars.size + cols - 1) / cols
                                                                                    val cellWPx = with(density) { 86.dp.toPx() }
                                                                                    val cellHPx = with(density) { 30.dp.toPx() }
                                                                                    val gapPx = with(density) { 3.dp.toPx() }
                                                                                    val padPx = with(density) { 5.dp.toPx() }
                                                                                    val gridWPx = cols * cellWPx + (cols - 1) * gapPx + padPx * 2f
                                                                                    val gridHPx = rowsCnt * cellHPx + (rowsCnt - 1) * gapPx + padPx * 2f
                                                                                    val gridLeftPx = when (activeAltAlign) {
                                                                                        "left" -> 0f
                                                                                        "right" -> size.width.toFloat() - gridWPx
                                                                                        else -> (size.width.toFloat() - gridWPx) / 2f
                                                                                    }
                                                                                    val gridTopPx = -gridHPx - with(density) { 6.dp.toPx() }
                                                                                    val col = (((change.position.x - gridLeftPx - padPx) / (cellWPx + gapPx)).toInt()).coerceIn(0, cols - 1)
                                                                                    val row = (((change.position.y - gridTopPx - padPx) / (cellHPx + gapPx)).toInt()).coerceIn(0, rowsCnt - 1)
                                                                                    (row * cols + col).coerceIn(0, activeAltChars.lastIndex)
                                                                                }
                                                                            } else {
                                                                                val popupWidthPx = altPopupPadPx * 2f +
                                                                                    activeAltChars.size * altCellWidthPx +
                                                                                    (activeAltChars.size - 1).coerceAtLeast(0) * altCellGapPx
                                                                                val popupLeftPx = when (activeAltAlign) {
                                                                                    "left" -> 0f
                                                                                    "right" -> size.width.toFloat() - popupWidthPx
                                                                                    else -> (size.width.toFloat() - popupWidthPx) / 2f
                                                                                }
                                                                                BerryEngine.resolveAltPopupIndex(
                                                                                    pointerX = change.position.x,
                                                                                    popupLeft = popupLeftPx,
                                                                                    popupWidth = popupWidthPx,
                                                                                    itemCount = activeAltChars.size,
                                                                                    dxFromStart = totalDx,
                                                                                    defaultIndex = activeAltDefaultIdx,
                                                                                    dragActivationPx = altDragActivationPx
                                                                                )
                                                                            }
                                                                            if (nextIdx != activeAltSelectedIdx) {
                                                                                activeAltSelectedIdx = nextIdx
                                                                                altPopup = altPopup?.copy(selectedIndex = nextIdx)
                                                                            }
                                                                        } else {
                                                                            if (!backspaceRepeatActive && hypot(totalDx, totalDy) >= holdCancelThresholdPx) {
                                                                                holdJob?.cancel()
                                                                            }
                                                                            if (glideEnabledHere && glidePoints.isNotEmpty()) {
                                                                                val gx = currentKeyOriginInGrid.x + change.position.x
                                                                                val gy = currentKeyOriginInGrid.y + change.position.y
                                                                                val lastPt = glidePoints.last()
                                                                                val segLen = hypot(gx - lastPt.first, gy - lastPt.second)
                                                                                if (segLen >= 4f) {
                                                                                    glidePoints.add(Pair(gx, gy))
                                                                                    glidePathLen += segLen
                                                                                    var bestCh: Char? = null
                                                                                    var bestD = Float.MAX_VALUE
                                                                                    for ((ch, pos) in glideCentersSnapshot) {
                                                                                        val d = hypot(gx - pos.first, gy - pos.second)
                                                                                        if (d < bestD) {
                                                                                            bestD = d
                                                                                            bestCh = ch
                                                                                        }
                                                                                    }
                                                                                    var addedLetter = false
                                                                                    if (bestCh != null && bestD <= glideUnitPx * 0.68f) {
                                                                                        if (glideVisited.isEmpty() || glideVisited.last() != bestCh) {
                                                                                            glideVisited.add(bestCh)
                                                                                            addedLetter = true
                                                                                        }
                                                                                    }
                                                                                    if (!glideGestureActive) {
                                                                                        val isVerticalFlickUp = totalDy < 0f &&
                                                                                            abs(totalDy) > abs(totalDx) * 1.5f &&
                                                                                            activeFlick != null &&
                                                                                            glidePathLen < glideUnitPx * 1.38f
                                                                                        val isVerticalSwipeDown = totalDy > 0f &&
                                                                                            abs(totalDy) > abs(totalDx) * 1.5f &&
                                                                                            activeKey.altChar != null &&
                                                                                            glidePathLen < glideUnitPx * 1.38f
                                                                                        if (glideVisited.size >= 3 ||
                                                                                            (glideVisited.size >= 2 && !isVerticalFlickUp && !isVerticalSwipeDown) ||
                                                                                            (glideVisited.size >= 2 && glidePathLen >= glideUnitPx * 1.38f)
                                                                                        ) {
                                                                                            glideGestureActive = true
                                                                                            holdJob?.cancel()
                                                                                            if (popupKey?.id == activeKey.id) popupKey = null
                                                                                            glidePostCandidates = emptyList()
                                                                                            glideActive = true
                                                                                            glideTrail.clear()
                                                                                            glidePoints.forEach { glideTrail.add(Offset(it.first, it.second)) }
                                                                                            emitFeedback(activeSettings, isFlick = false, hostView = activeView)
                                                                                        }
                                                                                    } else {
                                                                                        glideTrail.add(Offset(gx, gy))
                                                                                    }
                                                                                    if (glideGestureActive) {
                                                                                        val nowMs = System.currentTimeMillis()
                                                                                        if (addedLetter || nowMs - glideLastDecodeMs >= 40L) {
                                                                                            glideLastDecodeMs = nowMs
                                                                                            val decoded = BerryEngine.decodeGlide(
                                                                                                points = glidePoints,
                                                                                                keyCenters = glideCentersSnapshot,
                                                                                                isRussian = activeSettings.isRussian,
                                                                                                prevWord = currentPrevWordForGlide,
                                                                                                learnedWords = currentLearnedForGlide,
                                                                                                externalWords = currentExternalForGlide,
                                                                                                learnedBigrams = currentBigramsForGlide,
                                                                                                maxResults = 4,
                                                                                                blockedWords = currentBlockedForGlide
                                                                                            )
                                                                                            glideLocalCandidates = decoded
                                                                                            glideCandidates = decoded
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                        change.consume()
                                                                    }
                                                                    holdJob?.cancel()
                                                                    pressedKeyId = null
                                                                    if (altPopup?.keyId == activeKey.id) {
                                                                        altPopup = null
                                                                    }
                                                                    if (popupKey?.id == activeKey.id) {
                                                                        popupDismissJob?.cancel()
                                                                        if (activeSettings.popupDismissDelayMs > 0) {
                                                                            popupDismissJob = scope.launch {
                                                                                delay(activeSettings.popupDismissDelayMs.toLong())
                                                                                popupKey = null
                                                                            }
                                                                        } else {
                                                                            popupKey = null
                                                                        }
                                                                    }

                                                                    if (glideGestureActive) {
                                                                        val decoded = BerryEngine.decodeGlide(
                                                                            points = glidePoints,
                                                                            keyCenters = glideCentersSnapshot,
                                                                            isRussian = activeSettings.isRussian,
                                                                            prevWord = currentPrevWordForGlide,
                                                                            learnedWords = currentLearnedForGlide,
                                                                            externalWords = currentExternalForGlide,
                                                                            learnedBigrams = currentBigramsForGlide,
                                                                            maxResults = 4,
                                                                            blockedWords = currentBlockedForGlide
                                                                        )
                                                                        val finalCands = if (decoded.isNotEmpty()) decoded else glideLocalCandidates
                                                                        glideTrail.clear()
                                                                        glideActive = false
                                                                        glideCandidates = emptyList()
                                                                        if (finalCands.isNotEmpty()) {
                                                                            val topWord = finalCands.first()
                                                                            emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                            onCommitGlideWord(topWord)
                                                                            glidePostCandidates = if (finalCands.size > 1) finalCands else emptyList()
                                                                            flashBanner("〰 \$topWord")
                                                                        }
                                                                        return@awaitEachGesture
                                                                    }

                                                                    when {
                                                                        backspaceRepeatActive -> {
                                                                            // Characters already deleted smoothly while Backspace was held
                                                                        }
                                                                        altPopupActive && activeAltChars.isNotEmpty() -> {
                                                                            val chosen = activeAltChars.getOrNull(activeAltSelectedIdx) ?: activeAltChars.first()
                                                                            val textOut = if (activeAltContextual) {
                                                                                val before = currentInputConnection?.getTextBeforeCursor(4, 0)?.toString() ?: currentBeforeSnapshot
                                                                                BerryEngine.applyContextualDomainInsert(before, chosen)
                                                                            } else chosen
                                                                            emitFeedback(activeSettings, hostView = activeView)
                                                                            onCommitKey(activeKey, textOut)
                                                                            flashBanner(if (activeAltContextual) "Вставлено «$chosen»" else "Выбран символ «$chosen»")
                                                                        }
                                                                        shiftLongTriggered -> {
                                                                            // Long-press on Shift already toggled Caps Lock
                                                                        }
                                                                        activeKey.type == KeyType.SPACE &&
                                                                            activeSpaceLearn != null &&
                                                                            totalDy <= -flickThresholdPx &&
                                                                            abs(totalDy) >= abs(totalDx) * 0.9f -> {
                                                                            emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                            onLearnSpaceAction(activeSpaceLearn)
                                                                        }
                                                                        activeKey.type == KeyType.SPACE &&
                                                                            activeSettings.langSwitchMode != LangSwitchMode.BUTTON &&
                                                                            abs(totalDx) >= spaceSwipePx &&
                                                                            abs(totalDx) > abs(totalDy) -> {
                                                                            emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                            onUpdateLang()
                                                                        }
                                                                        activeKey.type != KeyType.SPACE &&
                                                                            (!activeSettings.glideTypingEnabled || activeKey.type == KeyType.BACKSPACE) &&
                                                                            totalDx <= -swipeDeletePx &&
                                                                            abs(totalDx) > abs(totalDy) * 1.2f -> {
                                                                            emitFeedback(activeSettings, hostView = activeView)
                                                                            onDeleteWordAction()
                                                                        }
                                                                        activeKey.type != KeyType.SPACE &&
                                                                            (!activeSettings.glideTypingEnabled || activeKey.type == KeyType.BACKSPACE || isSymbols) &&
                                                                            activeSettings.swipeExtensionsEnabled &&
                                                                            totalDx >= swipeExtPx &&
                                                                            abs(totalDx) > abs(totalDy) * 1.2f -> {
                                                                            emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                            onOpenNumpad()
                                                                        }
                                                                        activeFlick != null &&
                                                                            totalDy <= -flickThresholdPx &&
                                                                            abs(totalDy) > abs(totalDx) -> {
                                                                            emitFeedback(activeSettings, isFlick = true, hostView = activeView)
                                                                            onCommitWord(activeFlick)
                                                                            flashBanner("↑ Свайп: «$activeFlick»")
                                                                        }
                                                                        activeKey.altChar != null &&
                                                                            totalDy >= flickThresholdPx &&
                                                                            abs(totalDy) > abs(totalDx) -> {
                                                                            emitFeedback(activeSettings, hostView = activeView)
                                                                            onCommitKey(activeKey, activeKey.altChar)
                                                                        }
                                                                        else -> {
                                                                            emitFeedback(activeSettings, hostView = activeView)
                                                                            onCommitKey(activeKey, null)
                                                                        }
                                                                    }
                                                                }
                                                            },
                                                        contentAlignment = Alignment.Center
                                                    ) {
                                                        // Secondary Alt-Char hint, contextual domain badge, or popup dot hint in top-right corner
                                                        if (key.type == KeyType.CHAR && key.label == "." && (inputPolicy.fieldKind == "email" || inputPolicy.fieldKind == "url")) {
                                                            Text(
                                                                text = if (inputPolicy.fieldKind == "email") "@" else if (settings.isRussian) ".ru" else ".com",
                                                                fontSize = 7.5.sp,
                                                                fontWeight = FontWeight.Bold,
                                                                color = tokens.primary,
                                                                modifier = Modifier
                                                                    .align(Alignment.TopEnd)
                                                                    .padding(top = 2.dp, end = 3.dp)
                                                            )
                                                        } else if (key.altChar != null && !isSymbols && keyTypo.showQwertyAltLabels) {
                                                            Text(
                                                                text = key.altChar,
                                                                fontSize = BerryEngine.scaleKeyFont(metrics.altSp.value, keyTypo.subLabelScale, 6.5f, 13.5f).sp,
                                                                fontWeight = FontWeight.Medium,
                                                                color = tokens.keySubText,
                                                                modifier = Modifier
                                                                    .align(Alignment.TopEnd)
                                                                    .padding(top = 2.dp, end = 4.dp)
                                                            )
                                                        } else if (key.type == KeyType.CHAR && (key.popupChars.isNotEmpty() || (key.altChar != null && !isSymbols && !keyTypo.showQwertyAltLabels))) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .align(Alignment.TopEnd)
                                                                    .padding(top = 4.dp, end = 5.dp)
                                                                    .size(3.5.dp)
                                                                    .clip(CircleShape)
                                                                    .background(tokens.keySubText.copy(alpha = 0.55f))
                                                            )
                                                        }

                                                        when (key.type) {
                                                            KeyType.BACKSPACE -> Icon(
                                                                imageVector = Icons.AutoMirrored.Rounded.Backspace,
                                                                contentDescription = "Удалить",
                                                                tint = fg,
                                                                modifier = Modifier.size(metrics.iconSize)
                                                            )
                                                            KeyType.ENTER -> {
                                                                val enterIcon = when (enterAction) {
                                                                    EnterAction.SEARCH -> Icons.Rounded.Search
                                                                    EnterAction.SEND -> Icons.AutoMirrored.Rounded.Send
                                                                    EnterAction.GO -> Icons.AutoMirrored.Rounded.ArrowForward
                                                                    EnterAction.NEXT -> Icons.Rounded.KeyboardTab
                                                                    EnterAction.PREVIOUS -> Icons.AutoMirrored.Rounded.ArrowBack
                                                                    EnterAction.DONE -> Icons.Rounded.Check
                                                                    EnterAction.ENTER -> Icons.AutoMirrored.Rounded.KeyboardReturn
                                                                }
                                                                Icon(
                                                                    imageVector = enterIcon,
                                                                    contentDescription = enterAction.labelRu,
                                                                    tint = fg,
                                                                    modifier = Modifier.size(metrics.iconSize)
                                                                )
                                                            }
                                                            KeyType.SHIFT -> BerryShiftIcon(
                                                                shiftMode = shiftMode,
                                                                tint = fg,
                                                                modifier = Modifier.size((metrics.iconSize.value * 1.12f).dp)
                                                            )
                                                            KeyType.SPACE -> Text(
                                                                text = when {
                                                                    spaceAutocorrectWord != null -> spaceAutocorrectWord
                                                                    splitData != null && key.id.endsWith("-right") -> if (settings.isRussian) "Пробел" else "Space"
                                                                    splitData != null -> if (settings.isRussian) "◀ RU ▶" else "◀ EN ▶"
                                                                    else -> key.label
                                                                },
                                                                fontSize = if (spaceAutocorrectWord != null) (metrics.spaceLabelSp.value + 1f).sp else metrics.spaceLabelSp,
                                                                fontWeight = if (spaceAutocorrectWord != null) FontWeight.SemiBold else FontWeight.Normal,
                                                                color = if (spaceAutocorrectWord != null) tokens.primary else tokens.keySubText,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                            KeyType.GLOBE -> Row(
                                                                verticalAlignment = Alignment.CenterVertically,
                                                                horizontalArrangement = Arrangement.spacedBy(2.dp)
                                                            ) {
                                                                Icon(
                                                                    imageVector = Icons.Rounded.Language,
                                                                    contentDescription = "Язык",
                                                                    tint = fg,
                                                                    modifier = Modifier.size(13.dp)
                                                                )
                                                                Text(
                                                                    text = key.label,
                                                                    fontSize = if (settings.oneHandedMode != "off") (metrics.actionSp.value - 1.5f).coerceAtLeast(9f).sp else metrics.actionSp,
                                                                    fontWeight = FontWeight.SemiBold,
                                                                    color = fg,
                                                                    maxLines = 1,
                                                                    softWrap = false
                                                                )
                                                            }
                                                            KeyType.LAYER -> Text(
                                                                text = key.label,
                                                                fontSize = BerryEngine.scaleKeyFont(
                                                                    if (settings.oneHandedMode != "off") (metrics.actionSp.value - 1.5f).coerceAtLeast(9f) else metrics.actionSp.value,
                                                                    keyTypo.fontScale,
                                                                    8.5f,
                                                                    16f
                                                                ).sp,
                                                                fontWeight = FontWeight.SemiBold,
                                                                color = fg,
                                                                maxLines = 1,
                                                                softWrap = false
                                                            )
                                                            KeyType.SYMPAGE -> Column(
                                                                horizontalAlignment = Alignment.CenterHorizontally,
                                                                verticalArrangement = Arrangement.spacedBy(6.dp)
                                                            ) {
                                                                Box(
                                                                    modifier = Modifier
                                                                        .size(6.dp)
                                                                        .clip(CircleShape)
                                                                        .background(
                                                                            if (symbolsPage == 0) tokens.primary
                                                                            else tokens.keySubText.copy(alpha = 0.45f)
                                                                        )
                                                                )
                                                                Box(
                                                                    modifier = Modifier
                                                                        .size(6.dp)
                                                                        .clip(CircleShape)
                                                                        .background(
                                                                            if (symbolsPage == 1) tokens.primary
                                                                            else tokens.keySubText.copy(alpha = 0.45f)
                                                                        )
                                                                )
                                                            }
                                                            KeyType.CHAR -> Text(
                                                                text = key.label,
                                                                fontSize = if (key.isNumberRow) {
                                                                    BerryEngine.scaleKeyFont((metrics.letterSp.value - 2f).coerceAtLeast(12f), keyTypo.fontScale, 10f, 20f).sp
                                                                } else {
                                                                    BerryEngine.scaleKeyFont(metrics.letterSp.value, keyTypo.fontScale, 11f, 24f).sp
                                                                },
                                                                fontWeight = if (keyTypo.bold) FontWeight.Bold else FontWeight.Medium,
                                                                color = fg
                                                            )
                                                        }
                                                    }

                                                    // 2) Long-Press Alternative Characters / Contextual Domains Popup Menu (ON TOP of keycap)
                                                    if (activeAltOverlay != null) {
                                                        val boxAlign = when (activeAltOverlay.align) {
                                                            "left" -> Alignment.TopStart
                                                            "right" -> Alignment.TopEnd
                                                            else -> Alignment.TopCenter
                                                        }
                                                        if (activeAltOverlay.isContextualDomain) {
                                                            BerryContextualDomainPopup(
                                                                overlay = activeAltOverlay,
                                                                tokens = tokens,
                                                                boxAlign = boxAlign,
                                                                modifier = Modifier.align(boxAlign)
                                                            )
                                                        } else {
                                                            Row(
                                                                modifier = Modifier
                                                                    .align(boxAlign)
                                                                    .wrapContentSize(align = boxAlign, unbounded = true)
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

                                                    // 2b) Key Magnification Preview Popup (ON TOP of keycap, zero layout shift)
                                                    if (isPopup) {
                                                        Box(
                                                            modifier = Modifier
                                                                .align(Alignment.TopCenter)
                                                                .wrapContentSize(align = Alignment.TopCenter, unbounded = true)
                                                                .offset { IntOffset(0, with(density) { (-44).dp.roundToPx() }) }
                                                                .zIndex(35f)
                                                                .size(40.dp)
                                                                .shadow(6.dp, RoundedCornerShape(11.dp))
                                                                .clip(RoundedCornerShape(11.dp))
                                                                .background(tokens.primaryContainer)
                                                                .border(1.5.dp, tokens.primary, RoundedCornerShape(11.dp)),
                                                            contentAlignment = Alignment.Center
                                                        ) {
                                                            Text(
                                                                text = key.label,
                                                                fontSize = (metrics.letterSp.value + 6).sp,
                                                                fontWeight = FontWeight.Bold,
                                                                color = tokens.onPrimaryContainer
                                                            )
                                                        }
                                                    }

                                                    // 3) Iconic BlackBerry Floating Flick-Up Prediction Word (Swipe-only overlay, passes taps through to keys)
                                                    if (flickWord != null && !isPopup && !isAltPopupOpen) {
                                                        val chipFontSp = if (settings.flickChipFontSize > 0) settings.flickChipFontSize.coerceIn(10, 26).sp else metrics.flickSp
                                                        val chipWidthDp = if (settings.flickChipWidthPx > 0) settings.flickChipWidthPx.coerceIn(36, 180).dp else null
                                                        val chipHeightDp = if (settings.flickChipHeightPx > 0) settings.flickChipHeightPx.coerceIn(16, 48).dp else null
                                                        val chipShape = RoundedCornerShape(6.dp)
                                                        Box(
                                                            modifier = Modifier
                                                                .align(Alignment.TopCenter)
                                                                .wrapContentWidth(align = Alignment.CenterHorizontally, unbounded = true)
                                                                .layout { measurable, constraints ->
                                                                    val placeable = measurable.measure(constraints)
                                                                    val topY = (-(rowGapAbovePx / 2f + placeable.height / 2f)).roundToInt()
                                                                    layout(placeable.width, placeable.height) {
                                                                        placeable.placeRelative(0, topY)
                                                                    }
                                                                }
                                                                .zIndex(25f)
                                                                .then(if (chipWidthDp != null) Modifier.width(chipWidthDp) else Modifier)
                                                                .then(if (chipHeightDp != null) Modifier.height(chipHeightDp) else Modifier)
                                                                .then(
                                                                    if (settings.flickChipOutlined) {
                                                                        Modifier
                                                                            .clip(chipShape)
                                                                            .border(1.5.dp, tokens.flickBg, chipShape)
                                                                    } else {
                                                                        Modifier
                                                                            .shadow(2.5.dp, chipShape)
                                                                            .clip(chipShape)
                                                                            .background(tokens.flickBg)
                                                                    }
                                                                )
                                                                .padding(
                                                                    horizontal = if (chipWidthDp != null) 4.dp else 8.dp,
                                                                    vertical = if (chipHeightDp != null) 0.dp else 2.dp
                                                                ),
                                                            contentAlignment = Alignment.Center
                                                        ) {
                                                            Text(
                                                                text = flickWord,
                                                                style = TextStyle(
                                                                    fontSize = chipFontSp,
                                                                    lineHeight = chipFontSp,
                                                                    fontWeight = FontWeight.SemiBold,
                                                                    color = if (settings.flickChipOutlined) tokens.flickBg else tokens.flickText,
                                                                    textAlign = TextAlign.Center,
                                                                    platformStyle = PlatformTextStyle(includeFontPadding = false),
                                                                    lineHeightStyle = LineHeightStyle(
                                                                        alignment = LineHeightStyle.Alignment.Center,
                                                                        trim = LineHeightStyle.Trim.Both
                                                                    )
                                                                ),
                                                                maxLines = 1,
                                                                softWrap = false,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                    }

                                                    // 4) BlackBerry Floating Spacebar Swipe-Up Add-to-Dictionary Word (Swipe-only overlay)
                                                    if (showSpaceLearnHere) {
                                                        val chipFontSp = if (settings.flickChipFontSize > 0) settings.flickChipFontSize.coerceIn(10, 26).sp else metrics.flickSp
                                                        val chipWidthDp = if (settings.flickChipWidthPx > 0) settings.flickChipWidthPx.coerceIn(36, 180).dp else null
                                                        val chipHeightDp = if (settings.flickChipHeightPx > 0) settings.flickChipHeightPx.coerceIn(16, 48).dp else null
                                                        val chipShape = RoundedCornerShape(6.dp)
                                                        Box(
                                                            modifier = Modifier
                                                                .align(Alignment.TopCenter)
                                                                .wrapContentWidth(align = Alignment.CenterHorizontally, unbounded = true)
                                                                .layout { measurable, constraints ->
                                                                    val placeable = measurable.measure(constraints)
                                                                    val topY = (-(rowGapAbovePx / 2f + placeable.height / 2f)).roundToInt()
                                                                    layout(placeable.width, placeable.height) {
                                                                        placeable.placeRelative(0, topY)
                                                                    }
                                                                }
                                                                .zIndex(25f)
                                                                .then(if (chipWidthDp != null) Modifier.width(chipWidthDp) else Modifier)
                                                                .then(if (chipHeightDp != null) Modifier.height(chipHeightDp) else Modifier)
                                                                .then(
                                                                    if (settings.flickChipOutlined) {
                                                                        Modifier
                                                                            .clip(chipShape)
                                                                            .border(1.5.dp, tokens.flickBg, chipShape)
                                                                    } else {
                                                                        Modifier
                                                                            .shadow(2.5.dp, chipShape)
                                                                            .clip(chipShape)
                                                                            .background(tokens.flickBg)
                                                                    }
                                                                )
                                                                .padding(
                                                                    horizontal = if (chipWidthDp != null) 4.dp else 9.dp,
                                                                    vertical = if (chipHeightDp != null) 0.dp else 2.dp
                                                                ),
                                                            contentAlignment = Alignment.Center
                                                        ) {
                                                            Text(
                                                                text = if (spaceAutocorrectWord != null) spaceLearnWord else "+ $spaceLearnWord",
                                                                style = TextStyle(
                                                                    fontSize = chipFontSp,
                                                                    lineHeight = chipFontSp,
                                                                    fontWeight = FontWeight.SemiBold,
                                                                    color = if (settings.flickChipOutlined) tokens.flickBg else tokens.flickText,
                                                                    textAlign = TextAlign.Center,
                                                                    platformStyle = PlatformTextStyle(includeFontPadding = false),
                                                                    lineHeightStyle = LineHeightStyle(
                                                                        alignment = LineHeightStyle.Alignment.Center,
                                                                        trim = LineHeightStyle.Trim.Both
                                                                    )
                                                                ),
                                                                maxLines = 1,
                                                                softWrap = false,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                    }
                                                }
                                                if (splitData != null && colIdx == splitLeftSize - 1) {
                                                    Spacer(modifier = Modifier.width(innerSplitGapDp))
                                                }
                                            }
                                        }

                                        // Iconic BlackBerry Metallic Fret Bar between key rows
                                        if (settings.physicalEmulation && rowIdx < rows.lastIndex) {
                                            if (splitData != null) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .weight(splitData.leftWeight)
                                                            .padding(start = 4.dp)
                                                            .height(metrics.fretHeight)
                                                            .clip(RoundedCornerShape(2.dp))
                                                            .background(tokens.fretBar)
                                                    )
                                                    Spacer(modifier = Modifier.width(effectiveSplitGapDp))
                                                    Box(
                                                        modifier = Modifier
                                                            .weight(splitData.rightWeight)
                                                            .padding(end = 4.dp)
                                                            .height(metrics.fretHeight)
                                                            .clip(RoundedCornerShape(2.dp))
                                                            .background(tokens.fretBar)
                                                    )
                                                }
                                            } else {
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
                                                    if (splitActive && effectiveSplitGapDp >= 28.dp) {
                                                        Box(
                                                            modifier = Modifier
                                                                .align(Alignment.Center)
                                                                .zIndex(28f)
                                                                .size(28.dp)
                                                                .clip(RoundedCornerShape(8.dp))
                                                                .background(tokens.stripBg.copy(alpha = 0.85f))
                                                                .border(1.dp, tokens.keyBorder.copy(alpha = 0.6f), RoundedCornerShape(8.dp))
                                                                .clickable {
                                                                    emitFeedback(settings, isFlick = true, hostView = hostView)
                                                                    updateSettings(settings.copy(splitLayoutMode = "off"))
                                                                },
                                                            contentAlignment = Alignment.Center
                                                        ) {
                                                            Icon(
                                                                imageVector = Icons.Rounded.CloseFullscreen,
                                                                contentDescription = "Объединить клавиатуру",
                                                                tint = tokens.keySubText,
                                                                modifier = Modifier.size(14.dp)
                                                            )
                                                        }
                                                    }
                                                    if (glideActive && glideTrail.size >= 2) {
                                                        val trailColor = tokens.primary
                                                        Canvas(
                                                            modifier = Modifier
                                                                .matchParentSize()
                                                                .zIndex(30f)
                                                        ) {
                                                            val path = Path()
                                                            path.moveTo(glideTrail[0].x, glideTrail[0].y)
                                                            for (i in 1 until glideTrail.size) {
                                                                path.lineTo(glideTrail[i].x, glideTrail[i].y)
                                                            }
                                                            drawPath(
                                                                path = path,
                                                                color = trailColor.copy(alpha = 0.22f),
                                                                style = Stroke(width = 14.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                                                            )
                                                            drawPath(
                                                                path = path,
                                                                color = trailColor.copy(alpha = 0.55f),
                                                                style = Stroke(width = 7.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                                                            )
                                                            drawPath(
                                                                path = path,
                                                                color = trailColor.copy(alpha = 0.95f),
                                                                style = Stroke(width = 3.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                                                            )
                                                            drawCircle(
                                                                color = trailColor.copy(alpha = 0.9f),
                                                                radius = 5.5.dp.toPx(),
                                                                center = glideTrail.last()
                                                            )
                                                        }
                                                    }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                if (gestureBanner != null && (activeDrawer != "none" || !hasSubBarSlot)) {
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.TopStart)
                                            .padding(horizontal = 4.dp, vertical = 2.dp)
                                            .zIndex(60f)
                                            .shadow(3.dp, RoundedCornerShape(6.dp))
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(tokens.primaryContainer)
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            text = gestureBanner ?: "",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = tokens.onPrimaryContainer,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                }
                                }
                                if (effectiveOneHandedMode == "left") {
                                    BerryOneHandedGutter(
                                        isLeftHanded = true,
                                        tokens = tokens,
                                        onExpand = {
                                            emitFeedback(settings, hostView = hostView)
                                            updateSettings(settings.copy(oneHandedMode = "off"))
                                        },
                                        onFlip = {
                                            emitFeedback(settings, hostView = hostView)
                                            updateSettings(settings.copy(oneHandedMode = "right"))
                                        },
                                        modifier = Modifier.height(bodyHeight + 28.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
        composeView.layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        )
        inputComposeView = composeView
        return composeView
    }
}

@Composable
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
                } else if (predictions.stripSuggestions.isEmpty()) {
                    Text(
                        text = if (settings.keyboardLayoutMode == "t9" && !isSymbols) {
                            "T9: нажимайте 2–9 · * выбор варианта"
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

            if (pendingForgetWord == null && settings.aiEnabled && inputPolicy.allowAi) {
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
                    text = "Свайп вправо → 123 · Свайп вверх → слово",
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

@Composable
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

export const KOTLIN_MAIN_ACTIVITY = `package dev.berrytype.ime

import android.Manifest
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToInt

class MainActivity : ComponentActivity() {
    private var pendingAudioPermRequest by mutableStateOf(false)
    private var imeEnabled by mutableStateOf(false)
    private var imeSelected by mutableStateOf(false)

    private fun refreshImeActivationState() {
        imeEnabled = try {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
            imm.enabledInputMethodList.any { it.packageName == packageName }
        } catch (_: Exception) {
            false
        }
        imeSelected = try {
            val defaultIme = Settings.Secure.getString(contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD) ?: ""
            defaultIme.startsWith(packageName + "/") || defaultIme == packageName
        } catch (_: Exception) {
            false
        }
    }

    override fun onResume() {
        super.onResume()
        refreshImeActivationState()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            refreshImeActivationState()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra("request_audio_perm", false)) {
            pendingAudioPermRequest = true
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        refreshImeActivationState()
        if (intent?.getBooleanExtra("request_audio_perm", false) == true) {
            pendingAudioPermRequest = true
        }
        setContent {
            val context = LocalContext.current
            val hostView = LocalView.current
            val scope = rememberCoroutineScope()
            val tactile = remember { BerryTactileFeedback(context) }
            DisposableEffect(Unit) {
                onDispose { tactile.release() }
            }

            var prefReloadTick by remember { mutableIntStateOf(0) }
            val prefListener = remember {
                SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
                    prefReloadTick++
                }
            }
            DisposableEffect(context) {
                BerryPrefs.registerListener(context, prefListener)
                onDispose { BerryPrefs.unregisterListener(context, prefListener) }
            }

            var settings by remember { mutableStateOf(BerryPrefs.loadSettings(context)) }
            var learnedWords by remember { mutableStateOf(BerryPrefs.loadLearnedWords(context)) }
            var blockedWords by remember { mutableStateOf(BerryPrefs.loadBlockedWords(context)) }
            var externalDicts by remember { mutableStateOf(BerryPrefs.loadExternalDictionaries(context)) }
            var contactsGranted by remember { mutableStateOf(BerryPrefs.hasContactsPermission(context)) }
            var cachedContactNames by remember { mutableStateOf(BerryPrefs.loadCachedContactNames(context)) }
            var contactsSyncing by remember { mutableStateOf(false) }
            var contactsStatusMsg by remember { mutableStateOf<String?>(null) }
            var contactsDeniedOnce by remember { mutableStateOf(false) }
            var audioGranted by remember { mutableStateOf(BerryPrefs.hasAudioPermission(context)) }
            var audioDeniedOnce by remember { mutableStateOf(false) }
            var audioStatusMsg by remember { mutableStateOf<String?>(null) }

            var dictStats by remember { mutableStateOf(BerryEngine.dictionaryStats()) }

            LaunchedEffect(context) {
                val loadedAssets = withContext(Dispatchers.IO) {
                    BerryEngine.loadAssetDictionaries(context)
                }
                if (loadedAssets) {
                    dictStats = BerryEngine.dictionaryStats()
                }
            }

            var textShortcuts by remember { mutableStateOf(BerryPrefs.loadTextShortcuts(context)) }
            var newShortcutTrigger by remember { mutableStateOf("") }
            var newShortcutReplacement by remember { mutableStateOf("") }
            var shortcutError by remember { mutableStateOf<String?>(null) }
            var backupModeMerge by remember { mutableStateOf(true) }
            var backupStatusMsg by remember { mutableStateOf<String?>(null) }
            var backupStatusIsError by remember { mutableStateOf(false) }
            var backupSummaryCounts by remember { mutableStateOf(BerryPrefs.countBackupSummary(context)) }
            var pendingBackupRawJson by remember { mutableStateOf<String?>(null) }
            var pendingBackupFileName by remember { mutableStateOf("backup.json") }
            var pendingBackupPreview by remember { mutableStateOf<BackupDiffPreview?>(null) }

            LaunchedEffect(prefReloadTick) {
                learnedWords = BerryPrefs.loadLearnedWords(context)
                blockedWords = BerryPrefs.loadBlockedWords(context)
                externalDicts = BerryPrefs.loadExternalDictionaries(context)
                textShortcuts = BerryPrefs.loadTextShortcuts(context)
                backupSummaryCounts = BerryPrefs.countBackupSummary(context)
                contactsGranted = BerryPrefs.hasContactsPermission(context)
                cachedContactNames = BerryPrefs.loadCachedContactNames(context)
                audioGranted = BerryPrefs.hasAudioPermission(context)
            }

            var testInput by remember { mutableStateOf("") }
            var testFieldKind by remember { mutableStateOf("text") } // "text" | "password" | "otp"
            var selectedTab by remember { mutableIntStateOf(0) }
            var dictSubTab by remember { mutableIntStateOf(0) } // 0 = personal, 1 = external, 2 = blocked
            var personalQuery by remember { mutableStateOf("") }
            var blockedQuery by remember { mutableStateOf("") }
            var newPersonalWord by remember { mutableStateOf("") }
            var extCreateMode by remember { mutableStateOf("none") } // "none" | "custom" | "url"
            var extCustomName by remember { mutableStateOf("") }
            var extCustomLang by remember { mutableStateOf("all") }
            var extCustomText by remember { mutableStateOf("") }
            var extUrlName by remember { mutableStateOf("") }
            var extUrlLang by remember { mutableStateOf("all") }
            var extUrlInput by remember { mutableStateOf("") }
            var extUrlLoading by remember { mutableStateOf(false) }
            var dictStatusMsg by remember { mutableStateOf<String?>(null) }
            var expandedDictId by remember { mutableStateOf<String?>(null) }
            var expandedWordFilter by remember { mutableStateOf("") }
            var expandedNewWord by remember { mutableStateOf("") }

            var showApiKey by remember { mutableStateOf(false) }
            var aiTesting by remember { mutableStateOf(false) }
            var aiTestStatus by remember { mutableStateOf<String?>(null) }
            var updateChecking by remember { mutableStateOf(false) }
            var updateInstalling by remember { mutableStateOf(false) }
            var updateStatus by remember { mutableStateOf<String?>(null) }
            var latestTag by remember { mutableStateOf<String?>(null) }
            var latestApkUrl by remember { mutableStateOf<String?>(null) }
            var latestReleaseNotes by remember { mutableStateOf<List<String>>(emptyList()) }

            fun update(next: BerrySettings) {
                settings = next
                BerryPrefs.saveSettings(context, next)
            }

            fun saveExternal(nextList: List<ExternalDictionary>) {
                externalDicts = nextList
                BerryPrefs.saveExternalDictionaries(context, nextList)
            }

            fun syncContactsNow() {
                if (!BerryPrefs.hasContactsPermission(context)) {
                    contactsGranted = false
                    BerryPrefs.clearCachedContactNames(context)
                    cachedContactNames = emptyList()
                    return
                }
                contactsGranted = true
                contactsSyncing = true
                scope.launch {
                    val loaded = withContext(Dispatchers.IO) {
                        BerryPrefs.syncContactsFromDevice(context)
                    }
                    cachedContactNames = loaded
                    contactsSyncing = false
                    contactsStatusMsg = if (loaded.isEmpty()) {
                        "Доступ есть, но в адресной книге не найдено имён"
                    } else {
                        "Загружено имён из контактов: \${loaded.size}"
                    }
                }
            }

            DisposableEffect(this@MainActivity) {
                val lifecycle = this@MainActivity.lifecycle
                val obs = LifecycleEventObserver { _, event ->
                    if (event == Lifecycle.Event.ON_RESUME) {
                        val granted = BerryPrefs.hasContactsPermission(context)
                        contactsGranted = granted
                        if (granted) {
                            contactsDeniedOnce = false
                            cachedContactNames = BerryPrefs.loadCachedContactNames(context)
                            if (settings.suggestContactNames && cachedContactNames.isEmpty()) {
                                syncContactsNow()
                            }
                        } else {
                            BerryPrefs.clearCachedContactNames(context)
                            cachedContactNames = emptyList()
                        }
                        audioGranted = BerryPrefs.hasAudioPermission(context)
                        if (audioGranted) {
                            audioDeniedOnce = false
                        }
                    }
                }
                lifecycle.addObserver(obs)
                onDispose { lifecycle.removeObserver(obs) }
            }

            val contactsPermLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission()
            ) { granted ->
                contactsGranted = granted
                if (granted) {
                    contactsDeniedOnce = false
                    update(settings.copy(suggestContactNames = true))
                    syncContactsNow()
                } else {
                    contactsDeniedOnce = !shouldShowRequestPermissionRationale(Manifest.permission.READ_CONTACTS)
                    BerryPrefs.clearCachedContactNames(context)
                    cachedContactNames = emptyList()
                    update(settings.copy(suggestContactNames = false))
                    contactsStatusMsg = if (contactsDeniedOnce) {
                        "Доступ к контактам запрещён. Выдайте разрешение в настройках приложения."
                    } else {
                        "Без доступа READ_CONTACTS подсказки имён отключены"
                    }
                }
            }

            val audioPermLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission()
            ) { granted ->
                audioGranted = granted
                if (granted) {
                    audioDeniedOnce = false
                    audioStatusMsg = "Микрофон разрешён — диктовка готова прямо в клавиатуре"
                } else {
                    audioDeniedOnce = !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)
                    audioStatusMsg = if (audioDeniedOnce) {
                        "Доступ к микрофону запрещён. Выдайте разрешение в настройках приложения."
                    } else {
                        "Без доступа RECORD_AUDIO встроенная диктовка отключена"
                    }
                }
            }

            LaunchedEffect(pendingAudioPermRequest) {
                if (pendingAudioPermRequest) {
                    pendingAudioPermRequest = false
                    if (!BerryPrefs.hasAudioPermission(context)) {
                        audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    } else {
                        audioGranted = true
                    }
                }
            }

            val docLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument()
            ) { uri ->
                if (uri == null) return@rememberLauncherForActivityResult
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        try {
                            var displayName = "dictionary.txt"
                            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                                if (idx >= 0 && cursor.moveToFirst()) {
                                    displayName = cursor.getString(idx) ?: displayName
                                }
                            }
                            val rawText = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                                ?: ""
                            val words = BerryPrefs.parseDictionaryText(rawText, displayName)
                            if (words.isEmpty()) {
                                null to "В файле «$displayName» не найдено подходящих слов"
                            } else {
                                val lang = BerryPrefs.detectDictionaryLanguage(words)
                                val title = displayName.substringBeforeLast('.').ifBlank { "Импорт словаря" }
                                val dict = ExternalDictionary(
                                    id = "ext-\${System.currentTimeMillis()}",
                                    name = title,
                                    lang = lang,
                                    enabled = true,
                                    words = words,
                                    sourceType = "file"
                                )
                                dict to "Добавлен словарь «$title» (\${words.size} слов)"
                            }
                        } catch (e: Exception) {
                            null to ("Ошибка чтения файла: \${e.localizedMessage ?: "сбой"}")
                        }
                    }
                    val created = outcome.first
                    if (created != null) {
                        saveExternal(listOf(created) + externalDicts.filter { it.id != created.id })
                    }
                    dictStatusMsg = outcome.second
                }
            }

            val backupExportLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.CreateDocument("application/json")
            ) { uri ->
                if (uri == null) return@rememberLauncherForActivityResult
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        try {
                            val (json, summary) = BerryPrefs.exportBackupJson(context, BuildConfig.VERSION_NAME)
                            context.contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(json) }
                                ?: return@withContext false to "Не удалось открыть файл для записи."
                            true to summary
                        } catch (e: Exception) {
                            false to ("Ошибка сохранения: \${e.localizedMessage ?: "сбой"}")
                        }
                    }
                    backupStatusIsError = !outcome.first
                    backupStatusMsg = outcome.second
                }
            }

            val backupImportLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument()
            ) { uri ->
                if (uri == null) return@rememberLauncherForActivityResult
                val mergeNow = backupModeMerge
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        try {
                            var displayName = "backup.json"
                            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                                if (idx >= 0 && cursor.moveToFirst()) {
                                    displayName = cursor.getString(idx) ?: displayName
                                }
                            }
                            val rawText = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                                ?: ""
                            val (preview, err) = BerryPrefs.previewBackupDiff(context, rawText, mergeNow)
                            Triple(displayName, rawText, preview to err)
                        } catch (e: Exception) {
                            Triple("backup.json", "", null to ("Ошибка чтения файла: \${e.localizedMessage ?: "сбой"}"))
                        }
                    }
                    val (fileName, rawText, previewResult) = outcome
                    val preview = previewResult.first
                    val errMsg = previewResult.second
                    if (preview != null) {
                        pendingBackupFileName = fileName
                        pendingBackupRawJson = rawText
                        pendingBackupPreview = preview
                        backupStatusIsError = false
                        backupStatusMsg = null
                    } else {
                        pendingBackupRawJson = null
                        pendingBackupPreview = null
                        backupStatusIsError = true
                        backupStatusMsg = errMsg ?: "Не удалось прочитать резервную копию."
                    }
                }
            }

            fun recomputeBackupPreview(mergeNow: Boolean) {
                backupModeMerge = mergeNow
                val raw = pendingBackupRawJson ?: return
                val (preview, err) = BerryPrefs.previewBackupDiff(context, raw, mergeNow)
                if (preview != null) {
                    pendingBackupPreview = preview
                } else {
                    pendingBackupRawJson = null
                    pendingBackupPreview = null
                    backupStatusIsError = true
                    backupStatusMsg = err
                }
            }

            fun confirmPendingBackupImport() {
                val raw = pendingBackupRawJson ?: return
                val mergeNow = backupModeMerge
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        BerryPrefs.importBackupJson(context, raw, mergeNow)
                    }
                    if (outcome.first) {
                        settings = BerryPrefs.loadSettings(context)
                        learnedWords = BerryPrefs.loadLearnedWords(context)
                        blockedWords = BerryPrefs.loadBlockedWords(context)
                        externalDicts = BerryPrefs.loadExternalDictionaries(context)
                        textShortcuts = BerryPrefs.loadTextShortcuts(context)
                        backupSummaryCounts = BerryPrefs.countBackupSummary(context)
                        pendingBackupRawJson = null
                        pendingBackupPreview = null
                    }
                    backupStatusIsError = !outcome.first
                    backupStatusMsg = outcome.second
                }
            }

            fun normalizeGithubRepo(raw: String): String {
                val cleaned = raw.trim()
                    .replace(Regex("^https?://(www\\\\.)?github\\\\.com/", RegexOption.IGNORE_CASE), "")
                    .removeSuffix(".git")
                    .trim('/')
                val parts = cleaned.split('/').filter { it.isNotBlank() }
                if (parts.size < 2) return ""
                val owner = parts[0]
                val repo = parts[1]
                if (owner == "." || owner == ".." || repo == "." || repo == "..") return ""
                val safe = Regex("^[A-Za-z0-9_.-]+$")
                if (!safe.matches(owner) || !safe.matches(repo)) return ""
                return "$owner/$repo"
            }

            fun isSafeGithubUrl(raw: String): Boolean {
                val parsed = runCatching { URL(raw.trim()) }.getOrNull() ?: return false
                if (!parsed.protocol.equals("https", ignoreCase = true)) return false
                val host = parsed.host.lowercase()
                return host == "github.com" ||
                    host == "api.github.com" ||
                    host == "objects.githubusercontent.com" ||
                    host == "github-releases.githubusercontent.com" ||
                    host == "release-assets.githubusercontent.com"
            }

            fun isSafePublicHttpsUrl(raw: String): Boolean {
                val parsed = runCatching { URL(raw.trim()) }.getOrNull() ?: return false
                if (!parsed.protocol.equals("https", ignoreCase = true)) return false
                val host = parsed.host.lowercase()
                if (host.isBlank() || host == "localhost" || host.endsWith(".local") || host == "127.0.0.1" || host == "0.0.0.0" || host == "::1" || host == "[::1]") {
                    return false
                }
                val ipMatch = Regex("^(\\\\d{1,3})\\\\.(\\\\d{1,3})\\\\.(\\\\d{1,3})\\\\.(\\\\d{1,3})$").matchEntire(host)
                if (ipMatch != null) {
                    val a = ipMatch.groupValues[1].toIntOrNull() ?: return false
                    val b = ipMatch.groupValues[2].toIntOrNull() ?: return false
                    if (a == 10 || a == 127 || a == 0) return false
                    if (a == 169 && b == 254) return false
                    if (a == 172 && b in 16..31) return false
                    if (a == 192 && b == 168) return false
                }
                return true
            }

            fun importDictionaryFromUrl() {
                val url = extUrlInput.trim()
                if (!isSafePublicHttpsUrl(url)) {
                    dictStatusMsg = "Укажите публичную ссылку https:// (http:// и локальные адреса заблокированы)"
                    return
                }
                extUrlLoading = true
                dictStatusMsg = "Загрузка словаря…"
                scope.launch {
                    val outcome: Pair<ExternalDictionary?, String> = withContext(Dispatchers.IO) {
                        var conn: HttpURLConnection? = null
                        var res: Pair<ExternalDictionary?, String> = null to "Не удалось загрузить словарь"
                        try {
                            var currentUrl = url
                            var hops = 0
                            while (hops <= 4) {
                                if (!isSafePublicHttpsUrl(currentUrl)) {
                                    res = null to "Редирект на небезопасный адрес заблокирован"
                                    break
                                }
                                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                                    requestMethod = "GET"
                                    instanceFollowRedirects = false
                                    setRequestProperty("User-Agent", "BerryType-Android")
                                    connectTimeout = 10000
                                    readTimeout = 15000
                                }
                                val code = conn.responseCode
                                if (code in 300..399) {
                                    val loc = conn.getHeaderField("Location").orEmpty()
                                    conn.disconnect()
                                    conn = null
                                    hops++
                                    if (loc.isBlank() || hops > 4) {
                                        res = null to "Слишком много перенаправлений"
                                        break
                                    }
                                    currentUrl = URL(URL(currentUrl), loc).toString()
                                    continue
                                }
                                if (code !in 200..299) {
                                    res = null to "Сервер вернул HTTP $code"
                                    break
                                }
                                val maxBytes = 5 * 1024 * 1024
                                if (conn.contentLengthLong > maxBytes) {
                                    res = null to "Файл словаря превышает лимит 5 МБ"
                                    break
                                }
                                val buf = ByteArray(8192)
                                var total = 0
                                var tooBig = false
                                val out = java.io.ByteArrayOutputStream()
                                conn.inputStream.use { input ->
                                    while (true) {
                                        val n = input.read(buf)
                                        if (n <= 0) break
                                        total += n
                                        if (total > maxBytes) {
                                            tooBig = true
                                            break
                                        }
                                        out.write(buf, 0, n)
                                    }
                                }
                                if (tooBig) {
                                    res = null to "Файл словаря превышает лимит 5 МБ"
                                    break
                                }
                                val body = out.toString(Charsets.UTF_8.name())
                                val fileName = currentUrl.substringAfterLast('/').substringBefore('?').ifBlank { "url.txt" }
                                val words = BerryPrefs.parseDictionaryText(body, fileName)
                                if (words.isEmpty()) {
                                    res = null to "По ссылке не найдено слов (.txt / .dic / .csv / .json)"
                                    break
                                }
                                val title = extUrlName.trim().ifBlank { fileName.substringBeforeLast('.').ifBlank { "Словарь по URL" } }
                                val dict = ExternalDictionary(
                                    id = "ext-\${System.currentTimeMillis()}",
                                    name = title,
                                    lang = extUrlLang,
                                    enabled = true,
                                    words = words,
                                    sourceType = "url"
                                )
                                res = dict to "Загружен словарь «$title» (\${words.size} слов)"
                                break
                            }
                        } catch (e: Exception) {
                            res = null to ("Ошибка загрузки: \${e.localizedMessage ?: "нет сети"}")
                        } finally {
                            conn?.disconnect()
                        }
                        res
                    }
                    extUrlLoading = false
                    val created = outcome.first
                    if (created != null) {
                        saveExternal(listOf(created) + externalDicts.filter { it.id != created.id })
                        extUrlInput = ""
                        extUrlName = ""
                        extCreateMode = "none"
                    }
                    dictStatusMsg = outcome.second
                }
            }

            fun testGeminiKey() {
                val key = settings.geminiApiKey.trim()
                if (key.isEmpty()) {
                    aiTestStatus = "Введите Gemini API-ключ (AIza...)"
                    return
                }
                aiTesting = true
                aiTestStatus = "Проверка ключа Gemini…"
                scope.launch {
                    val resp = BerryAiClient.fetchPredictions(
                        apiKey = key,
                        beforeCursor = "Привет, как ",
                        isRussian = settings.isRussian,
                        tone = settings.aiTone,
                        model = settings.aiModel,
                        autoFallback = settings.aiAutoFallback
                    )
                    aiTesting = false
                    aiTestStatus = if (resp.error != null) {
                        "Ошибка: \${resp.error}"
                    } else if (resp.nextWords.isNotEmpty()) {
                        "Ключ работает! Примеры: \${resp.nextWords.joinToString(", ")}"
                    } else {
                        "Соединение установлено, ключ активен"
                    }
                }
            }

            fun checkGitHubRelease() {
                val repo = normalizeGithubRepo(settings.githubRepo)
                if (repo.isEmpty()) {
                    updateStatus = "Укажите репозиторий в формате owner/repo"
                    return
                }
                updateChecking = true
                updateStatus = "Проверяем релизы GitHub…"
                latestApkUrl = null
                latestReleaseNotes = emptyList()
                scope.launch {
                    val result = withContext(Dispatchers.IO) {
                        var conn: HttpURLConnection? = null
                        try {
                            conn = (URL("https://api.github.com/repos/$repo/releases/latest").openConnection() as HttpURLConnection).apply {
                                requestMethod = "GET"
                                instanceFollowRedirects = false
                                setRequestProperty("Accept", "application/vnd.github+json")
                                setRequestProperty("User-Agent", "BerryType-Android")
                                connectTimeout = 8000
                                readTimeout = 8000
                            }
                            val code = conn.responseCode
                            if (code == 404) {
                                return@withContext Pair(Triple(null, null, "Релизов пока нет — откройте GitHub Actions для скачивания APK"), emptyList<String>())
                            }
                            if (code !in 200..299) {
                                return@withContext Pair(Triple(null, null, "GitHub API вернул HTTP $code"), emptyList<String>())
                            }
                            val body = conn.inputStream.bufferedReader().use { it.readText() }
                            val json = JSONObject(body)
                            val tag = json.optString("tag_name", "")
                            val notes = BerryEngine.parseReleaseNotes(json.optString("body", ""), 8)
                            val assets = json.optJSONArray("assets")
                            var apkUrl: String? = null
                            if (assets != null) {
                                for (i in 0 until assets.length()) {
                                    val a = assets.getJSONObject(i)
                                    val name = a.optString("name", "")
                                    if (name.endsWith(".apk", ignoreCase = true)) {
                                        val candidate = a.optString("browser_download_url", "")
                                        if (isSafeGithubUrl(candidate)) {
                                            apkUrl = candidate
                                            break
                                        }
                                    }
                                }
                            }
                            val msg = if (apkUrl != null) {
                                "Найден релиз $tag — можно обновить поверх текущей версии"
                            } else {
                                "Найден релиз $tag, но безопасный APK-файл не найден. Откройте Actions или Releases."
                            }
                            Pair(Triple(tag.ifBlank { null }, apkUrl, msg), notes)
                        } catch (e: Exception) {
                            Pair(Triple(null, null, "Ошибка проверки: \${e.localizedMessage ?: "нет сети"}"), emptyList<String>())
                        } finally {
                            conn?.disconnect()
                        }
                    }
                    latestTag = result.first.first
                    latestApkUrl = result.first.second
                    updateStatus = result.first.third
                    latestReleaseNotes = result.second
                    updateChecking = false
                }
            }

            fun downloadAndInstallApk(apkUrl: String) {
                if (!isSafeGithubUrl(apkUrl)) {
                    updateStatus = "Загрузка заблокирована: ссылка не принадлежит GitHub HTTPS"
                    return
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
                    updateStatus = "Разрешите установку из этого источника и нажмите кнопку ещё раз"
                    val permIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:\${context.packageName}")
                    )
                    runCatching { context.startActivity(permIntent) }
                    return
                }
                updateInstalling = true
                updateStatus = "Скачивание APK-обновления…"
                scope.launch {
                    val fileOrErr: Pair<File?, String?> = withContext(Dispatchers.IO) {
                        val dir = File(context.cacheDir, "updates").apply { mkdirs() }
                        val outFile = File(dir, "berrytype-update.apk")
                        if (outFile.exists()) outFile.delete()
                        var conn: HttpURLConnection? = null
                        var res: Pair<File?, String?> = null to "Не удалось скачать APK"
                        try {
                            var currentUrl = apkUrl
                            var hops = 0
                            while (hops <= 5) {
                                if (!isSafeGithubUrl(currentUrl)) {
                                    res = null to "Редирект на недоверенный хост заблокирован"
                                    break
                                }
                                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                                    instanceFollowRedirects = false
                                    setRequestProperty("User-Agent", "BerryType-Android")
                                    connectTimeout = 15000
                                    readTimeout = 30000
                                }
                                val code = conn.responseCode
                                if (code in 300..399) {
                                    val loc = conn.getHeaderField("Location").orEmpty()
                                    conn.disconnect()
                                    conn = null
                                    hops++
                                    if (loc.isBlank() || hops > 5) {
                                        res = null to "Слишком много перенаправлений при загрузке APK"
                                        break
                                    }
                                    currentUrl = URL(URL(currentUrl), loc).toString()
                                    continue
                                }
                                if (code !in 200..299) {
                                    res = null to "Ошибка загрузки APK: HTTP $code"
                                    break
                                }
                                val maxBytes = 100L * 1024L * 1024L
                                if (conn.contentLengthLong > maxBytes) {
                                    res = null to "Размер APK превышает допустимый лимит"
                                    break
                                }
                                var total = 0L
                                var tooBig = false
                                val buf = ByteArray(16384)
                                conn.inputStream.use { input ->
                                    outFile.outputStream().use { output ->
                                        while (true) {
                                            val n = input.read(buf)
                                            if (n <= 0) break
                                            total += n
                                            if (total > maxBytes) {
                                                tooBig = true
                                                break
                                            }
                                            output.write(buf, 0, n)
                                        }
                                    }
                                }
                                if (tooBig) {
                                    outFile.delete()
                                    res = null to "Размер APK превышает допустимый лимит"
                                    break
                                }
                                if (total <= 0L) {
                                    outFile.delete()
                                    res = null to "Загружен пустой файл APK"
                                    break
                                }
                                res = outFile to null
                                break
                            }
                        } catch (e: Exception) {
                            if (outFile.exists()) outFile.delete()
                            res = null to ("Ошибка загрузки: \${e.localizedMessage ?: "сбой"}")
                        } finally {
                            conn?.disconnect()
                        }
                        res
                    }
                    updateInstalling = false
                    val apkFile = fileOrErr.first
                    if (apkFile != null && apkFile.exists() && apkFile.length() > 0L) {
                        updateStatus = "Запуск установщика обновления…"
                        val uri = FileProvider.getUriForFile(context, "\${context.packageName}.fileprovider", apkFile)
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        runCatching { context.startActivity(installIntent) }
                            .onFailure { updateStatus = "Не удалось запустить системный установщик APK" }
                    } else {
                        updateStatus = fileOrErr.second ?: "Не удалось скачать APK"
                    }
                }
            }

            val sysDark = isSystemInDarkTheme()
            val isDark = when (settings.themeMode) {
                ThemeMode.SYSTEM -> sysDark
                ThemeMode.DARK, ThemeMode.AMOLED -> true
                ThemeMode.LIGHT -> false
            }
            val isAmoled = settings.themeMode == ThemeMode.AMOLED
            val baseScheme = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (isDark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
            } else {
                if (isDark) darkColorScheme() else lightColorScheme()
            }
            val amoledScheme = if (isDark && isAmoled) {
                baseScheme.copy(
                    background = Color.Black,
                    surface = Color.Black,
                    surfaceContainerLowest = Color.Black,
                    surfaceContainerLow = Color(0xFF09090B),
                    surfaceContainer = Color(0xFF0F0F12),
                    surfaceContainerHigh = Color(0xFF16161A),
                    surfaceContainerHighest = Color(0xFF1D1D22),
                    outlineVariant = Color(0xFF232327)
                )
            } else {
                baseScheme
            }
            val customAccent = BerryEngine.deriveAccentPalette(settings.customAccentHex, isDark)
            val scheme = if (customAccent != null) {
                amoledScheme.copy(
                    primary = Color(customAccent.primaryArgb.toInt()),
                    onPrimary = Color(customAccent.onPrimaryArgb.toInt()),
                    primaryContainer = Color(customAccent.primaryContainerArgb.toInt()),
                    onPrimaryContainer = Color(customAccent.onPrimaryContainerArgb.toInt())
                )
            } else {
                amoledScheme
            }

            MaterialTheme(colorScheme = scheme) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .safeDrawingPadding()
                            .verticalScroll(rememberScrollState())
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "BerryType Keyboard",
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.primaryContainer
                            ) {
                                Text(
                                    text = "v\${BuildConfig.VERSION_NAME} (\${BuildConfig.VERSION_CODE})",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }
                        Text(
                            text = "Аналог BlackBerry Keyboard с Material You, свайп-подсказками вверх, металлическими ладами и полной коллекцией эмодзи.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        // Activation & Quick Test Card
                        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                if (imeEnabled) {
                                    FilledTonalButton(
                                        onClick = { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.CheckCircle,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text(
                                                text = "1. Клавиатура включена в настройках",
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                } else {
                                    Button(
                                        onClick = { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "1. Включить BerryType в настройках Android",
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }

                                val pickImeAction: () -> Unit = {
                                    val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
                                    imm.showInputMethodPicker()
                                }
                                if (imeSelected) {
                                    FilledTonalButton(
                                        onClick = pickImeAction,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.CheckCircle,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text(
                                                text = "2. BerryType выбрана активной клавиатурой",
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                } else if (imeEnabled) {
                                    Button(
                                        onClick = pickImeAction,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "2. Выбрать BerryType как активную клавиатуру",
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                } else {
                                    OutlinedButton(
                                        onClick = pickImeAction,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "2. Выбрать BerryType как активную клавиатуру",
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    listOf(
                                        "text" to "Обычный",
                                        "password" to "Пароль",
                                        "otp" to "Код (OTP)"
                                    ).forEach { (kindId, kindLabel) ->
                                        FilterChip(
                                            selected = testFieldKind == kindId,
                                            onClick = { testFieldKind = kindId },
                                            label = { Text(kindLabel, fontSize = 11.sp) }
                                        )
                                    }
                                }
                                OutlinedTextField(
                                    value = testInput,
                                    onValueChange = { testInput = it },
                                    label = {
                                        Text(
                                            when (testFieldKind) {
                                                "password" -> "Проверка поля пароля"
                                                "otp" -> "Проверка одноразового кода"
                                                else -> "Проверьте клавиатуру прямо здесь"
                                            }
                                        )
                                    },
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = when (testFieldKind) {
                                            "password" -> KeyboardType.Password
                                            "otp" -> KeyboardType.Number
                                            else -> KeyboardType.Text
                                        }
                                    ),
                                    visualTransformation = if (testFieldKind == "password") {
                                        PasswordVisualTransformation()
                                    } else {
                                        VisualTransformation.None
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = testFieldKind != "text",
                                    minLines = if (testFieldKind == "text") 2 else 1
                                )
                            }
                        }

                        // BlackBerry Keyboard Settings (7 Tabs)
                        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text(
                                    text = "Параметры BlackBerry Keyboard",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.SemiBold
                                )

                                ScrollableTabRow(selectedTabIndex = selectedTab, edgePadding = 0.dp) {
                                    Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Ввод и авто", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("Отклик", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text("Расширения", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 3, onClick = { selectedTab = 3 }, text = { Text("Словарь", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 4, onClick = { selectedTab = 4 }, text = { Text("Темы и макет", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 5, onClick = { selectedTab = 5 }, text = { Text("ИИ", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 6, onClick = { selectedTab = 6 }, text = { Text("О приложении", fontSize = 12.sp) })
                                }

                                when (selectedTab) {
                                    0 -> {
                                        SettingSwitchRow(
                                            "Автоисправление",
                                            "Исправление слов с ошибками при нажатии клавиши пробела",
                                            settings.autoCorrect
                                        ) { update(settings.copy(autoCorrect = it)) }
                                        SettingSwitchRow(
                                            "Заглавные автоматически",
                                            "Написание первого слова предложения с заглавной буквы",
                                            settings.autoCapitalize
                                        ) { update(settings.copy(autoCapitalize = it)) }
                                        SettingSwitchRow(
                                            "Точка по двойному нажатию клавиши пробела",
                                            "Добавление точки с пробелом при двойном нажатии клавиши пробела",
                                            settings.doubleSpacePeriod
                                        ) { update(settings.copy(doubleSpacePeriod = it)) }
                                        SettingSwitchRow(
                                            "Прогнозирование значков эмодзи",
                                            "Вывод возможных вариантов предлагаемых значков эмодзи",
                                            settings.emojiPrediction
                                        ) { update(settings.copy(emojiPrediction = it)) }
                                        SettingSwitchRow(
                                            "Пользовательские словари",
                                            "Анализ сообщений и данных для более эффективн. прогнозирования слов",
                                            settings.userDictionaries
                                        ) { update(settings.copy(userDictionaries = it)) }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "Личных слов: \${learnedWords.size} · Сторонних: \${externalDicts.count { it.enabled }}",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                            TextButton(
                                                onClick = { selectedTab = 3 },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                            ) {
                                                Text("Управление →", fontSize = 11.sp)
                                            }
                                        }
                                        SettingSwitchRow(
                                            "Движок XT9 (промахи и биграммы)",
                                            "Угадывание опечаток на лету в Trie и обучение пар слов",
                                            settings.xt9Enabled
                                        ) { update(settings.copy(xt9Enabled = it)) }
                                        SettingSwitchRow(
                                            "Предлагать имена",
                                            "Использование реальных имён из адресной книги (ContactsContract)",
                                            settings.suggestContactNames && contactsGranted
                                        ) { enabled ->
                                            if (enabled) {
                                                if (BerryPrefs.hasContactsPermission(context)) {
                                                    update(settings.copy(suggestContactNames = true))
                                                    syncContactsNow()
                                                } else {
                                                    contactsPermLauncher.launch(Manifest.permission.READ_CONTACTS)
                                                }
                                            } else {
                                                update(settings.copy(suggestContactNames = false))
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = when {
                                                    !contactsGranted -> "Требуется разрешение READ_CONTACTS"
                                                    contactsSyncing -> "Синхронизация контактов…"
                                                    !settings.suggestContactNames -> "Доступ выдан · выключено"
                                                    else -> "Имён из контактов: \${cachedContactNames.size}"
                                                },
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.weight(1f)
                                            )
                                            if (!contactsGranted) {
                                                TextButton(
                                                    onClick = {
                                                        if (contactsDeniedOnce) {
                                                            startActivity(
                                                                Intent(
                                                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                                    Uri.parse("package:\${context.packageName}")
                                                                )
                                                            )
                                                        } else {
                                                            contactsPermLauncher.launch(Manifest.permission.READ_CONTACTS)
                                                        }
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                                ) {
                                                    Text(if (contactsDeniedOnce) "Настройки →" else "Разрешить →", fontSize = 11.sp)
                                                }
                                            } else if (settings.suggestContactNames) {
                                                TextButton(
                                                    enabled = !contactsSyncing,
                                                    onClick = { syncContactsNow() },
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                                ) {
                                                    Text("Обновить", fontSize = 11.sp)
                                                }
                                            }
                                        }
                                        if (contactsStatusMsg != null) {
                                            Text(
                                                text = contactsStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = if (contactsGranted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                                            )
                                        }
                                    }

                                    1 -> SettingsFeedbackTab(
                                        settings = settings,
                                        onUpdate = { update(it) },
                                        onPlayTactile = { target ->
                                            tactile.play(target, isFlick = false, view = hostView)
                                        }
                                    )

                                    2 -> SettingsExtensionsTab(
                                        settings = settings,
                                        textShortcuts = textShortcuts,
                                        newShortcutTrigger = newShortcutTrigger,
                                        newShortcutReplacement = newShortcutReplacement,
                                        shortcutError = shortcutError,
                                        onUpdate = { update(it) },
                                        onTriggerChange = {
                                            newShortcutTrigger = it
                                            shortcutError = null
                                        },
                                        onReplacementChange = {
                                            newShortcutReplacement = it
                                            shortcutError = null
                                        },
                                        onAddShortcut = {
                                            val trig = BerryPrefs.normalizeShortcutTrigger(newShortcutTrigger)
                                            val rep = newShortcutReplacement.trim().take(500)
                                            if (trig.isEmpty()) {
                                                shortcutError = "Введите короткий триггер без пробелов"
                                            } else if (rep.isEmpty()) {
                                                shortcutError = "Введите текст подстановки"
                                            } else {
                                                val idx = textShortcuts.indexOfFirst { it.trigger == trig }
                                                val next = if (idx >= 0) {
                                                    textShortcuts.toMutableList().apply {
                                                        this[idx] = this[idx].copy(trigger = trig, replacement = rep)
                                                    }
                                                } else {
                                                    listOf(
                                                        TextShortcut(
                                                            id = "sc-\${System.currentTimeMillis()}",
                                                            trigger = trig,
                                                            replacement = rep
                                                        )
                                                    ) + textShortcuts
                                                }
                                                textShortcuts = next
                                                BerryPrefs.saveTextShortcuts(context, next)
                                                newShortcutTrigger = ""
                                                newShortcutReplacement = ""
                                                shortcutError = null
                                            }
                                        },
                                        onResetShortcuts = {
                                            val defaults = BerryPrefs.DEFAULT_TEXT_SHORTCUTS
                                            textShortcuts = defaults
                                            BerryPrefs.saveTextShortcuts(context, defaults)
                                            shortcutError = null
                                        },
                                        onEditShortcut = { rule ->
                                            newShortcutTrigger = rule.trigger
                                            newShortcutReplacement = rule.replacement
                                            shortcutError = null
                                        },
                                        onDeleteShortcut = { ruleId ->
                                            val next = textShortcuts.filterNot { it.id == ruleId }
                                            textShortcuts = next
                                            BerryPrefs.saveTextShortcuts(context, next)
                                        }
                                    )

                                    3 -> {
                                        // Dictionary Management (Personal + External)
                                        Text(
                                            text = "Встроенные словари: RU \${dictStats.first} · EN \${dictStats.second} слов",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            FilterChip(
                                                selected = dictSubTab == 0,
                                                onClick = { dictSubTab = 0 },
                                                label = { Text("Личный (\${learnedWords.size})", fontSize = 11.sp) }
                                            )
                                            FilterChip(
                                                selected = dictSubTab == 1,
                                                onClick = { dictSubTab = 1 },
                                                label = { Text("Сторонние (\${externalDicts.size})", fontSize = 11.sp) }
                                            )
                                            FilterChip(
                                                selected = dictSubTab == 2,
                                                onClick = { dictSubTab = 2 },
                                                label = { Text("Скрытые (\${blockedWords.size})", fontSize = 11.sp) }
                                            )
                                        }

                                        if (dictStatusMsg != null) {
                                            Text(
                                                text = dictStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }

                                        if (dictSubTab == 0) {
                                            OutlinedTextField(
                                                value = personalQuery,
                                                onValueChange = { personalQuery = it },
                                                label = { Text("Поиск в личном словаре") },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth()
                                            )
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                OutlinedTextField(
                                                    value = newPersonalWord,
                                                    onValueChange = { newPersonalWord = it },
                                                    label = { Text("Новое слово") },
                                                    singleLine = true,
                                                    modifier = Modifier.weight(1f)
                                                )
                                                Button(
                                                    onClick = {
                                                        val norm = BerryPrefs.normalizeDictionaryWord(newPersonalWord)
                                                        if (norm == null) {
                                                            dictStatusMsg = "Введите слово от 2 букв без пробелов и цифр"
                                                        } else {
                                                            learnedWords = BerryPrefs.learnWord(context, norm, force = true)
                                                            blockedWords = BerryPrefs.loadBlockedWords(context)
                                                            newPersonalWord = ""
                                                            dictStatusMsg = "Добавлено слово «$norm»"
                                                        }
                                                    }
                                                ) {
                                                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("Добавить", fontSize = 12.sp)
                                                }
                                            }
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Изучено слов: \${learnedWords.size}",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                                if (learnedWords.isNotEmpty()) {
                                                    TextButton(
                                                        onClick = {
                                                            BerryPrefs.clearLearnedWords(context)
                                                            learnedWords = emptyList()
                                                            dictStatusMsg = "Личный словарь очищен"
                                                        }
                                                    ) {
                                                        Text("Очистить все", fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                                                    }
                                                }
                                            }
                                            val filteredPersonal = learnedWords.filter {
                                                personalQuery.isBlank() || it.contains(personalQuery.trim(), ignoreCase = true)
                                            }
                                            if (filteredPersonal.isEmpty()) {
                                                Text(
                                                    text = if (learnedWords.isEmpty()) "Словарь пуст. Смахните вверх по пробелу при наборе или добавьте слово выше." else "Совпадений не найдено.",
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            } else {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                ) {
                                                    filteredPersonal.take(40).forEach { w ->
                                                        Row(
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .padding(horizontal = 12.dp, vertical = 4.dp),
                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                            verticalAlignment = Alignment.CenterVertically
                                                        ) {
                                                            Text(text = w, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                                            IconButton(
                                                                onClick = { learnedWords = BerryPrefs.removeLearnedWord(context, w) },
                                                                modifier = Modifier.size(32.dp)
                                                            ) {
                                                                Icon(
                                                                    Icons.Rounded.Delete,
                                                                    contentDescription = "Удалить слово",
                                                                    modifier = Modifier.size(16.dp),
                                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                                )
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        } else if (dictSubTab == 1) {
                                            // External Dictionaries
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                OutlinedButton(
                                                    onClick = { docLauncher.launch(arrayOf("text/*", "application/json", "application/octet-stream", "*/*")) },
                                                    modifier = Modifier.weight(1f),
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                                                ) {
                                                    Icon(Icons.Rounded.UploadFile, contentDescription = null, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text(".txt / .dic", fontSize = 11.sp, maxLines = 1)
                                                }
                                                OutlinedButton(
                                                    onClick = { extCreateMode = if (extCreateMode == "custom") "none" else "custom" },
                                                    modifier = Modifier.weight(1f),
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                                                ) {
                                                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("Свой список", fontSize = 11.sp, maxLines = 1)
                                                }
                                                OutlinedButton(
                                                    onClick = { extCreateMode = if (extCreateMode == "url") "none" else "url" },
                                                    modifier = Modifier.weight(1f),
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                                                ) {
                                                    Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("По URL", fontSize = 11.sp, maxLines = 1)
                                                }
                                            }

                                            if (extCreateMode == "custom") {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                        .padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    OutlinedTextField(
                                                        value = extCustomName,
                                                        onValueChange = { extCustomName = it },
                                                        label = { Text("Название словаря") },
                                                        singleLine = true,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf("all" to "RU+EN", "ru" to "RU", "en" to "EN").forEach { (id, lbl) ->
                                                            FilterChip(
                                                                selected = extCustomLang == id,
                                                                onClick = { extCustomLang = id },
                                                                label = { Text(lbl, fontSize = 11.sp) }
                                                            )
                                                        }
                                                    }
                                                    OutlinedTextField(
                                                        value = extCustomText,
                                                        onValueChange = { extCustomText = it },
                                                        label = { Text("Слова через пробел, запятую или с новой строки") },
                                                        minLines = 3,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.End
                                                    ) {
                                                        TextButton(onClick = { extCreateMode = "none" }) {
                                                            Text("Отмена", fontSize = 12.sp)
                                                        }
                                                        Button(
                                                            onClick = {
                                                                val name = extCustomName.trim()
                                                                val words = BerryPrefs.parseDictionaryText(extCustomText)
                                                                if (name.isEmpty()) {
                                                                    dictStatusMsg = "Укажите название словаря"
                                                                } else if (words.isEmpty()) {
                                                                    dictStatusMsg = "Добавьте хотя бы одно слово от 2 букв"
                                                                } else {
                                                                    val created = ExternalDictionary(
                                                                        id = "ext-\${System.currentTimeMillis()}",
                                                                        name = name,
                                                                        lang = extCustomLang,
                                                                        enabled = true,
                                                                        words = words,
                                                                        sourceType = "custom"
                                                                    )
                                                                    saveExternal(listOf(created) + externalDicts)
                                                                    extCustomName = ""
                                                                    extCustomText = ""
                                                                    extCreateMode = "none"
                                                                    dictStatusMsg = "Создан словарь «$name» (\${words.size} слов)"
                                                                }
                                                            }
                                                        ) {
                                                            Text("Сохранить", fontSize = 12.sp)
                                                        }
                                                    }
                                                }
                                            }

                                            if (extCreateMode == "url") {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                        .padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    OutlinedTextField(
                                                        value = extUrlName,
                                                        onValueChange = { extUrlName = it },
                                                        label = { Text("Название (необязательно)") },
                                                        singleLine = true,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf("all" to "RU+EN", "ru" to "RU", "en" to "EN").forEach { (id, lbl) ->
                                                            FilterChip(
                                                                selected = extUrlLang == id,
                                                                onClick = { extUrlLang = id },
                                                                label = { Text(lbl, fontSize = 11.sp) }
                                                            )
                                                        }
                                                    }
                                                    OutlinedTextField(
                                                        value = extUrlInput,
                                                        onValueChange = { extUrlInput = it },
                                                        label = { Text("URL файла (.txt / .dic / .json)") },
                                                        singleLine = true,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.End
                                                    ) {
                                                        TextButton(onClick = { extCreateMode = "none" }) {
                                                            Text("Отмена", fontSize = 12.sp)
                                                        }
                                                        Button(
                                                            enabled = !extUrlLoading,
                                                            onClick = { importDictionaryFromUrl() }
                                                        ) {
                                                            Text(if (extUrlLoading) "Загрузка…" else "Загрузить", fontSize = 12.sp)
                                                        }
                                                    }
                                                }
                                            }

                                            if (externalDicts.isNotEmpty()) {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                ) {
                                                    externalDicts.forEach { dict ->
                                                        val isExp = expandedDictId == dict.id
                                                        val langTag = when (dict.lang) {
                                                            "ru" -> "RU"
                                                            "en" -> "EN"
                                                            else -> "RU+EN"
                                                        }
                                                        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp)) {
                                                            Row(
                                                                modifier = Modifier.fillMaxWidth(),
                                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                                verticalAlignment = Alignment.CenterVertically
                                                            ) {
                                                                Column(modifier = Modifier.weight(1f)) {
                                                                    Text(text = dict.name, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                                    Text(
                                                                        text = "$langTag · \${dict.words.size} слов",
                                                                        fontSize = 11.sp,
                                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                                    )
                                                                }
                                                                IconButton(
                                                                    onClick = {
                                                                        expandedDictId = if (isExp) null else dict.id
                                                                        expandedWordFilter = ""
                                                                        expandedNewWord = ""
                                                                    },
                                                                    modifier = Modifier.size(32.dp)
                                                                ) {
                                                                    Icon(
                                                                        if (isExp) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                                                                        contentDescription = "Слова словаря",
                                                                        modifier = Modifier.size(18.dp)
                                                                    )
                                                                }
                                                                Switch(
                                                                    checked = dict.enabled,
                                                                    onCheckedChange = { checked ->
                                                                        saveExternal(externalDicts.map { if (it.id == dict.id) it.copy(enabled = checked) else it })
                                                                    }
                                                                )
                                                                IconButton(
                                                                    onClick = {
                                                                        if (expandedDictId == dict.id) expandedDictId = null
                                                                        saveExternal(externalDicts.filter { it.id != dict.id })
                                                                    },
                                                                    modifier = Modifier.size(32.dp)
                                                                ) {
                                                                    Icon(
                                                                        Icons.Rounded.Delete,
                                                                        contentDescription = "Удалить словарь",
                                                                        modifier = Modifier.size(16.dp)
                                                                    )
                                                                }
                                                            }

                                                            if (isExp) {
                                                                Column(
                                                                    modifier = Modifier.padding(top = 6.dp),
                                                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                                                ) {
                                                                    Row(
                                                                        modifier = Modifier.fillMaxWidth(),
                                                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                        verticalAlignment = Alignment.CenterVertically
                                                                    ) {
                                                                        OutlinedTextField(
                                                                            value = expandedWordFilter,
                                                                            onValueChange = { expandedWordFilter = it },
                                                                            label = { Text("Фильтр") },
                                                                            singleLine = true,
                                                                            modifier = Modifier.weight(1f)
                                                                        )
                                                                        OutlinedTextField(
                                                                            value = expandedNewWord,
                                                                            onValueChange = { expandedNewWord = it },
                                                                            label = { Text("Слово") },
                                                                            singleLine = true,
                                                                            modifier = Modifier.weight(1f)
                                                                        )
                                                                        IconButton(
                                                                            onClick = {
                                                                                val norm = BerryPrefs.normalizeDictionaryWord(expandedNewWord)
                                                                                if (norm != null && !dict.words.contains(norm)) {
                                                                                    saveExternal(externalDicts.map {
                                                                                        if (it.id == dict.id) it.copy(words = listOf(norm) + it.words) else it
                                                                                    })
                                                                                    expandedNewWord = ""
                                                                                }
                                                                            }
                                                                        ) {
                                                                            Icon(Icons.Rounded.Add, contentDescription = "Добавить слово")
                                                                        }
                                                                    }
                                                                    val visibleWords = dict.words.filter {
                                                                        expandedWordFilter.isBlank() || it.contains(expandedWordFilter.trim(), ignoreCase = true)
                                                                    }.take(30)
                                                                    visibleWords.forEach { w ->
                                                                        Row(
                                                                            modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                                            verticalAlignment = Alignment.CenterVertically
                                                                        ) {
                                                                            Text(text = w, fontSize = 12.sp)
                                                                            IconButton(
                                                                                onClick = {
                                                                                    saveExternal(externalDicts.map {
                                                                                        if (it.id == dict.id) it.copy(words = it.words.filter { item -> item != w }) else it
                                                                                    })
                                                                                },
                                                                                modifier = Modifier.size(26.dp)
                                                                            ) {
                                                                                Icon(Icons.Rounded.Close, contentDescription = "Убрать слово", modifier = Modifier.size(14.dp))
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }

                                            val installedPackIds = externalDicts.map { it.id }.toSet()
                                            val availablePacks = BerryPrefs.BUILTIN_EXTERNAL_DICTS.filter { !installedPackIds.contains(it.id) }
                                            if (availablePacks.isNotEmpty()) {
                                                Text(
                                                    text = "Готовые наборы",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    modifier = Modifier.padding(top = 4.dp)
                                                )
                                                availablePacks.forEach { pack ->
                                                    Row(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(10.dp))
                                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                            Text(text = pack.name, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                                                            Text(
                                                                text = "\${pack.words.size} слов · \${pack.words.take(3).joinToString(", ")}",
                                                                fontSize = 11.sp,
                                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                        OutlinedButton(
                                                            onClick = {
                                                                saveExternal(listOf(pack) + externalDicts)
                                                                dictStatusMsg = "Подключён набор «\${pack.name}»"
                                                            },
                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                                        ) {
                                                            Text("Подключить", fontSize = 11.sp)
                                                        }
                                                    }
                                                }
                                            }
                                        } else {
                                            // Blocked / Forgotten Words
                                            OutlinedTextField(
                                                value = blockedQuery,
                                                onValueChange = { blockedQuery = it },
                                                label = { Text("Поиск среди скрытых слов") },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth()
                                            )
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Скрыто слов: \${blockedWords.size}",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                                if (blockedWords.isNotEmpty()) {
                                                    TextButton(
                                                        onClick = {
                                                            BerryPrefs.clearBlockedWords(context)
                                                            blockedWords = emptyList()
                                                            dictStatusMsg = "Список скрытых слов очищен"
                                                        }
                                                    ) {
                                                        Text("Очистить все", fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                                                    }
                                                }
                                            }
                                            val filteredBlocked = blockedWords.filter {
                                                blockedQuery.isBlank() || it.contains(blockedQuery.trim(), ignoreCase = true)
                                            }
                                            if (filteredBlocked.isEmpty()) {
                                                Text(
                                                    text = if (blockedWords.isEmpty()) "Скрытых слов нет. Удерживайте подсказку в строке над клавиатурой, чтобы забыть опечатку." else "Совпадений не найдено.",
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            } else {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                ) {
                                                    filteredBlocked.take(60).forEach { w ->
                                                        Row(
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .padding(horizontal = 12.dp, vertical = 4.dp),
                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                            verticalAlignment = Alignment.CenterVertically
                                                        ) {
                                                            Text(
                                                                text = w,
                                                                fontSize = 13.sp,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis,
                                                                modifier = Modifier.weight(1f)
                                                            )
                                                            TextButton(
                                                                onClick = {
                                                                    blockedWords = BerryPrefs.unblockWord(context, w)
                                                                    dictStatusMsg = "Слово «$w» возвращено в подсказки"
                                                                }
                                                            ) {
                                                                Text("Вернуть", fontSize = 11.sp)
                                                            }
                                                        }
                                                    }
                                                    if (filteredBlocked.size > 60) {
                                                        Text(
                                                            text = "Показаны первые 60 из \${filteredBlocked.size}. Уточните поиск.",
                                                            fontSize = 11.sp,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    4 -> SettingsThemesTab(
                                        settings = settings,
                                        isDark = isDark,
                                        isAmoled = isAmoled,
                                        onUpdate = { update(it) }
                                    )

                                    5 -> {
                                        Text(
                                            text = "ИИ-предиктивный ввод (Gemini)",
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        SettingSwitchRow(
                                            title = "ИИ-подсказки и ИИ-правка (✨ ИИ)",
                                            subtitle = "Контекстные слова на клавишах, быстрые ответы и кнопка ✨ ИИ в клавиатуре",
                                            checked = settings.aiEnabled
                                        ) { update(settings.copy(aiEnabled = it)) }

                                        if (settings.aiEnabled) {
                                            Surface(
                                                shape = RoundedCornerShape(14.dp),
                                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    Text(
                                                        text = "Модель Gemini (Free Tier)",
                                                        fontSize = 13.sp,
                                                        fontWeight = FontWeight.SemiBold
                                                    )
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf(
                                                            "gemini-3.5-flash-lite" to "Flash-Lite",
                                                            "gemini-helium" to "Helium",
                                                            "gemini-4-hydrogen" to "Hydrogen"
                                                        ).forEach { (modelId, label) ->
                                                            FilterChip(
                                                                selected = BerryEngine.normalizeGeminiModelId(settings.aiModel) == modelId,
                                                                onClick = { update(settings.copy(aiModel = modelId)) },
                                                                label = { Text(label, fontSize = 11.sp) }
                                                            )
                                                        }
                                                    }
                                                    SettingSwitchRow(
                                                        title = "Автопереключение при 429 / 404",
                                                        subtitle = "Переход на следующую модель при лимите квоты или недоступности",
                                                        checked = settings.aiAutoFallback
                                                    ) { update(settings.copy(aiAutoFallback = it)) }
                                                    Text(
                                                        text = "Цепочка: \${BerryEngine.formatGeminiModelChainLabel(settings.aiModel, settings.aiAutoFallback)}",
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.Medium,
                                                        color = MaterialTheme.colorScheme.primary
                                                    )
                                                    Text(
                                                        text = "На бесплатном тарифе AI Studio запросы могут использоваться Google для улучшения моделей. Для приватных текстов можно отключить ИИ или перейти на ML Kit.",
                                                        fontSize = 10.sp,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }

                                        Text("Стиль ИИ-ответов", fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf(
                                                "casual" to "Обычный",
                                                "work" to "Деловой",
                                                "concise" to "Краткий"
                                            ).forEach { (id, label) ->
                                                FilterChip(
                                                    selected = settings.aiTone == id,
                                                    enabled = settings.aiEnabled,
                                                    onClick = { update(settings.copy(aiTone = id)) },
                                                    label = { Text(label, fontSize = 11.sp) }
                                                )
                                            }
                                        }

                                        OutlinedTextField(
                                            value = settings.geminiApiKey,
                                            onValueChange = { update(settings.copy(geminiApiKey = it)) },
                                            label = { Text("Gemini API-ключ (личная квота ИИ)") },
                                            placeholder = { Text("AIza...") },
                                            singleLine = true,
                                            visualTransformation = if (showApiKey) VisualTransformation.None else PasswordVisualTransformation(),
                                            trailingIcon = {
                                                TextButton(onClick = { showApiKey = !showApiKey }) {
                                                    Text(if (showApiKey) "Скрыть" else "Показ.", fontSize = 11.sp)
                                                }
                                            },
                                            modifier = Modifier.fillMaxWidth()
                                        )

                                        val keyStorageStatus = remember(settings.geminiApiKey) {
                                            BerryPrefs.getGeminiKeyStorageStatus(context)
                                        }
                                        val keyStorageHint = when (keyStorageStatus) {
                                            "encrypted" -> "Ключ зашифрован локально (Android Keystore, AES-256-GCM)"
                                            "legacy" -> "Ожидает шифрования в Android Keystore — сохраните ключ повторно"
                                            "error" -> "Не удалось зашифровать ключ через Android Keystore — введите его заново"
                                            else -> "После ввода ключ шифруется локально (Android Keystore, AES-256-GCM) и не попадает в резервные копии"
                                        }
                                        Text(
                                            text = keyStorageHint,
                                            fontSize = 10.sp,
                                            color = if (keyStorageStatus == "error") {
                                                MaterialTheme.colorScheme.error
                                            } else {
                                                MaterialTheme.colorScheme.onSurfaceVariant
                                            }
                                        )

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Button(
                                                onClick = { testGeminiKey() },
                                                enabled = !aiTesting,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text(
                                                    text = if (aiTesting) "Проверка…" else "Проверить ИИ-ключ",
                                                    fontSize = 12.sp
                                                )
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    update(settings.copy(geminiApiKey = ""))
                                                    aiTestStatus = "Ключ удалён"
                                                },
                                                enabled = settings.geminiApiKey.isNotEmpty()
                                            ) {
                                                Text("Очистить", fontSize = 12.sp)
                                            }
                                        }

                                        if (aiTestStatus != null) {
                                            Text(
                                                text = aiTestStatus ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }

                                        HorizontalDivider()

                                        Text(
                                            text = "Голосовой ввод (Pixel-режим Gemini)",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf(
                                                "smart" to "Речь + ИИ",
                                                "gemini_audio" to "Gemini Аудио"
                                            ).forEach { (modeId, label) ->
                                                FilterChip(
                                                    selected = settings.voiceMode == modeId,
                                                    onClick = { update(settings.copy(voiceMode = modeId)) },
                                                    label = { Text(label, fontSize = 11.sp) }
                                                )
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(
                                                text = if (audioGranted) {
                                                    "Микрофон: разрешён (диктовка в поле готова)"
                                                } else {
                                                    "Микрофон: нужен доступ для диктовки"
                                                },
                                                fontSize = 12.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.weight(1f)
                                            )
                                            if (!audioGranted) {
                                                TextButton(
                                                    onClick = {
                                                        if (audioDeniedOnce) {
                                                            val appIntent = Intent(
                                                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                                Uri.fromParts("package", context.packageName, null)
                                                            )
                                                            context.startActivity(appIntent)
                                                        } else {
                                                            audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                                        }
                                                    }
                                                ) {
                                                    Text(if (audioDeniedOnce) "Настройки →" else "Разрешить →", fontSize = 12.sp)
                                                }
                                            }
                                        }
                                        if (audioStatusMsg != null) {
                                            Text(
                                                text = audioStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                    }

                                    6 -> {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.Top
                                        ) {
                                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                Text(
                                                    text = "BerryType — BlackBerry Keyboard",
                                                    fontSize = 14.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                                Text(
                                                    text = "XT9 + T9 (3×4) · Словари 15 000+ RU/EN · 2-стр. меню ?123 · Джойстик курсора",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    lineHeight = 15.sp
                                                )
                                            }
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(
                                                    text = "v\${BuildConfig.VERSION_NAME}",
                                                    fontSize = 14.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                                Text(
                                                    text = "код \${BuildConfig.VERSION_CODE}",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }

                                        HorizontalDivider()

                                        Text(
                                            text = "Обновление без переустановки",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = "Сборка подписана постоянным ключом — все следующие APK с GitHub устанавливаются поверх с сохранением настроек, словаря и биграмм.",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            lineHeight = 15.sp
                                        )
                                        OutlinedTextField(
                                            value = settings.githubRepo,
                                            onValueChange = { update(settings.copy(githubRepo = it)) },
                                            label = { Text("GitHub репозиторий (owner/repo)") },
                                            placeholder = { Text("ypBa4ev/BerryType") },
                                            singleLine = true,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Button(
                                                onClick = { checkGitHubRelease() },
                                                enabled = !updateChecking && !updateInstalling,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text(
                                                    text = if (updateChecking) "Поиск…" else "Проверить релиз",
                                                    fontSize = 12.sp
                                                )
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    val repo = normalizeGithubRepo(settings.githubRepo)
                                                    val url = if (repo.isNotEmpty()) "https://github.com/$repo/actions" else "https://github.com"
                                                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("GitHub Actions", fontSize = 12.sp)
                                            }
                                        }
                                        if (latestApkUrl != null) {
                                            Button(
                                                onClick = { latestApkUrl?.let { downloadAndInstallApk(it) } },
                                                enabled = !updateInstalling,
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Text(
                                                    if (updateInstalling) "Загрузка APK…"
                                                    else "Скачать и обновить (\${latestTag ?: "APK"})"
                                                )
                                            }
                                        }
                                        if (updateStatus != null) {
                                            Text(
                                                text = updateStatus ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        if (latestReleaseNotes.isNotEmpty()) {
                                            Surface(
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(10.dp),
                                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                                ) {
                                                    Text(
                                                        text = "Что нового в \${latestTag ?: "релизе"}:",
                                                        fontSize = 11.5.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                                    )
                                                    latestReleaseNotes.forEach { note ->
                                                        Text(
                                                            text = "• $note",
                                                            fontSize = 11.sp,
                                                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                                                            lineHeight = 14.sp
                                                        )
                                                    }
                                                }
                                            }
                                        }

                                        HorizontalDivider()

                                        Text(
                                            text = "Резервная копия (JSON)",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = "Локальный перенос настроек, словаря, биграмм, сокращений, фраз и закреплённых шаблонов без облака.",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            lineHeight = 15.sp
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            val summaryItems = listOf(
                                                backupSummaryCounts.first.toString() to "личных слов",
                                                backupSummaryCounts.second.toString() to "биграмм",
                                                backupSummaryCounts.third.toString() to "шаблонов"
                                            )
                                            summaryItems.forEach { (num, lbl) ->
                                                Surface(
                                                    modifier = Modifier.weight(1f),
                                                    shape = RoundedCornerShape(12.dp),
                                                    color = MaterialTheme.colorScheme.surfaceContainerHigh
                                                ) {
                                                    Column(
                                                        modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                                                        horizontalAlignment = Alignment.CenterHorizontally
                                                    ) {
                                                        Text(num, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                                        Text(
                                                            lbl,
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            maxLines = 1
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Режим импорта:", fontSize = 12.sp)
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                FilterChip(
                                                    selected = backupModeMerge,
                                                    onClick = { recomputeBackupPreview(true) },
                                                    label = { Text("Объединить", fontSize = 11.sp) }
                                                )
                                                FilterChip(
                                                    selected = !backupModeMerge,
                                                    onClick = { recomputeBackupPreview(false) },
                                                    label = { Text("Заменить", fontSize = 11.sp) }
                                                )
                                            }
                                        }
                                        val activePreview = pendingBackupPreview
                                        if (activePreview != null) {
                                            Surface(
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(14.dp),
                                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(12.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Text(
                                                            text = "Предпросмотр: \$pendingBackupFileName",
                                                            fontSize = 12.sp,
                                                            fontWeight = FontWeight.SemiBold,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis,
                                                            modifier = Modifier.weight(1f)
                                                        )
                                                        Text(
                                                            text = "v\${activePreview.appVersion}",
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.8f)
                                                        )
                                                    }
                                                    Text(
                                                        text = activePreview.shortSummary,
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = if (activePreview.hasChanges) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    val changedRows = activePreview.metrics.filter { it.added > 0 || it.removed > 0 || it.updated > 0 }
                                                    if (changedRows.isNotEmpty()) {
                                                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                            changedRows.forEach { m ->
                                                                val deltaParts = mutableListOf<String>()
                                                                if (m.added > 0) deltaParts.add("+\${m.added}")
                                                                if (m.updated > 0) deltaParts.add("~\${m.updated}")
                                                                if (m.removed > 0) deltaParts.add("−\${m.removed}")
                                                                Row(
                                                                    modifier = Modifier.fillMaxWidth(),
                                                                    horizontalArrangement = Arrangement.SpaceBetween
                                                                ) {
                                                                    Text(
                                                                        text = m.label,
                                                                        fontSize = 11.sp,
                                                                        color = MaterialTheme.colorScheme.onSurface
                                                                    )
                                                                    Text(
                                                                        text = "\${m.current} → \${m.result}  (\${deltaParts.joinToString(" ")})",
                                                                        fontSize = 11.sp,
                                                                        fontWeight = FontWeight.Medium,
                                                                        color = if (m.removed > 0 && m.added == 0 && m.updated == 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSecondaryContainer
                                                                    )
                                                                }
                                                            }
                                                        }
                                                    }
                                                    if (activePreview.changedSettingsCount > 0) {
                                                        Row(
                                                            modifier = Modifier.fillMaxWidth(),
                                                            horizontalArrangement = Arrangement.SpaceBetween
                                                        ) {
                                                            Text(
                                                                text = "Настройки",
                                                                fontSize = 11.sp,
                                                                color = MaterialTheme.colorScheme.onSurface
                                                            )
                                                            Text(
                                                                text = "\${activePreview.changedSettingsCount} \${BerryEngine.ruPlural(activePreview.changedSettingsCount, "параметр", "параметра", "параметров")} изменятся",
                                                                fontSize = 11.sp,
                                                                fontWeight = FontWeight.Medium,
                                                                color = MaterialTheme.colorScheme.onSecondaryContainer
                                                            )
                                                        }
                                                    }
                                                    val totalRemoved = activePreview.metrics.sumOf { it.removed }
                                                    if (!activePreview.isMerge && totalRemoved > 0) {
                                                        Text(
                                                            text = "Внимание: в режиме замены будут удалены \$totalRemoved локальных элементов (незакреплённая история буфера и API-ключ Gemini сохранятся).",
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.error,
                                                            lineHeight = 14.sp
                                                        )
                                                    }
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                    ) {
                                                        FilledTonalButton(
                                                            onClick = { confirmPendingBackupImport() },
                                                            modifier = Modifier.weight(1.3f)
                                                        ) {
                                                            Text(
                                                                text = if (activePreview.isMerge) "Применить (Объединить)" else "Применить (Заменить)",
                                                                fontSize = 11.sp,
                                                                maxLines = 1
                                                            )
                                                        }
                                                        OutlinedButton(
                                                            onClick = {
                                                                pendingBackupRawJson = null
                                                                pendingBackupPreview = null
                                                            },
                                                            modifier = Modifier.weight(0.7f)
                                                        ) {
                                                            Text("Отмена", fontSize = 11.sp, maxLines = 1)
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            FilledTonalButton(
                                                onClick = {
                                                    val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
                                                    backupExportLauncher.launch("berrytype-backup-v\${BuildConfig.VERSION_NAME}-\$today.json")
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("Экспорт JSON", fontSize = 12.sp)
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    backupImportLauncher.launch(arrayOf("application/json", "text/plain", "*/*"))
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("Импорт JSON", fontSize = 12.sp)
                                            }
                                        }
                                        if (backupStatusMsg != null) {
                                            Text(
                                                text = backupStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = if (backupStatusIsError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Text(
                                            text = "Для безопасности API-ключ Gemini и незакреплённая история буфера обмена в файл не включаются.",
                                            fontSize = 10.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            lineHeight = 14.sp
                                        )
                                    }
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
    onPlayTactile: (BerrySettings) -> Unit
) {
    SettingSwitchRow(
        "Вибросигнал",
        "Тактильный щелчок при нажатии клавиш",
        settings.hapticEnabled
    ) {
        val next = settings.copy(hapticEnabled = it)
        onUpdate(next)
        if (it) onPlayTactile(next)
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
            onPlayTactile(next)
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
                            onPlayTactile(next)
                        },
                        label = { Text(label, fontSize = 11.sp) }
                    )
                }
            }
        }
    }

    SettingSwitchRow(
        "Звук",
        "Акустический клик клавиш BlackBerry",
        settings.soundEnabled
    ) {
        val next = settings.copy(soundEnabled = it)
        onUpdate(next)
        if (it) onPlayTactile(next)
    }

    Column(modifier = Modifier.alpha(if (settings.soundEnabled) 1f else 0.45f)) {
        Text("Громкость звука: \${settings.soundVolume}", fontSize = 13.sp, fontWeight = FontWeight.Medium)
        Slider(
            value = settings.soundVolume.toFloat(),
            enabled = settings.soundEnabled,
            onValueChange = {
                onUpdate(settings.copy(soundVolume = it.roundToInt().coerceIn(1, 10)))
            },
            onValueChangeFinished = {
                onPlayTactile(settings)
            },
            valueRange = 1f..10f,
            steps = 8
        )
    }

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

    HorizontalDivider()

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

    HorizontalDivider()

    val clipContext = LocalContext.current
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

@Composable
private fun SettingsThemesTab(
    settings: BerrySettings,
    isDark: Boolean,
    isAmoled: Boolean,
    onUpdate: (BerrySettings) -> Unit
) {
    val context = LocalContext.current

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

    val activeAccentHex = BerryEngine.normalizeAccentHex(settings.customAccentHex)
    var accentHexInput by remember(settings.customAccentHex) {
        mutableStateOf(activeAccentHex ?: "")
    }
    var accentHexError by remember(settings.customAccentHex) { mutableStateOf(false) }

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                    Text(
                        text = "Ручной акцент поверх Monet",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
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

    HorizontalDivider()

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

    HorizontalDivider()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = "Альбомная ориентация и Split-раскладка",
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold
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

    HorizontalDivider()

    val previewTokens = resolveBerryTokens(context, settings.monetSeed, isDark, isAmoled, settings.customAccentHex)
    val autoMetrics = computeBerryMetrics(settings.keyboardHeightPercent)
    val previewFontSp = if (settings.flickChipFontSize > 0) settings.flickChipFontSize.coerceIn(10, 26).sp else autoMetrics.flickSp
    val previewWidthDp = if (settings.flickChipWidthPx > 0) settings.flickChipWidthPx.coerceIn(36, 180).dp else null
    val previewHeightDp = if (settings.flickChipHeightPx > 0) settings.flickChipHeightPx.coerceIn(16, 48).dp else null
    val previewShape = RoundedCornerShape(6.dp)
    val hasCustomChip = settings.flickChipFontSize > 0 ||
        settings.flickChipWidthPx > 0 ||
        settings.flickChipHeightPx > 0 ||
        settings.flickChipOutlined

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

    HorizontalDivider()

    val keyTypoPreview = BerryEngine.resolveKeyTypography(settings)
    val hasCustomKeyTypo = keyTypoPreview.fontScalePercent != 100 ||
        keyTypoPreview.subLabelFontPercent != 100 ||
        keyTypoPreview.subLabelMode != "both" ||
        keyTypoPreview.bold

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
`;
