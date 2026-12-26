export const BERRY_DRAWERS_EMOJI_VOICE = `package dev.berrytype.ime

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

`;
