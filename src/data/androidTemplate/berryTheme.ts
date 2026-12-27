export const KOTLIN_BERRY_THEME = `package dev.berrytype.ime

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.io.File
import java.io.FileOutputStream
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

@Immutable
data class BerryTokens(
    val primary: Color,
    val onPrimary: Color,
    val primaryContainer: Color,
    val onPrimaryContainer: Color,
    val keyboardBg: Color,
    val stripBg: Color,
    val keyBg: Color,
    val keyBorder: Color,
    val keyShadow: Color,
    val keyText: Color,
    val keySubText: Color,
    val actionKeyBg: Color,
    val actionKeyText: Color,
    val fretBar: Color,
    val flickBg: Color,
    val flickText: Color
)

@Immutable
data class BerryMetrics(
    val heightPercent: Int,
    val compactLandscape: Boolean,
    val keyHeight: Dp,
    val numberRowHeight: Dp,
    val rowGap: Dp,
    val keyGap: Dp,
    val rowsTopPad: Dp,
    val rowTopPad: Dp,
    val letterSp: TextUnit,
    val actionSp: TextUnit,
    val altSp: TextUnit,
    val spaceLabelSp: TextUnit,
    val flickSp: TextUnit,
    val flickTopOffset: Dp,
    val fretHeight: Dp,
    val iconSize: Dp,
    val emojiGridHeight: Dp,
    val toolbarHeight: Dp,
    val stripHeight: Dp,
    val subBarHeight: Dp
) {
    fun keysHeight(physicalEmulation: Boolean, numberRowEnabled: Boolean = false): Dp {
        val fretSpace = if (physicalEmulation) (fretHeight * 3f + rowGap * 3f) else 0.dp
        val numRowSpace = if (numberRowEnabled) {
            numberRowHeight + rowTopPad + rowGap + if (physicalEmulation) (fretHeight + rowGap) else 0.dp
        } else 0.dp
        return rowsTopPad + (keyHeight * 4f) + (rowTopPad * 3f) + (rowGap * 3f) + fretSpace + numRowSpace
    }

    fun bodyHeight(physicalEmulation: Boolean, hasSubBar: Boolean, numberRowEnabled: Boolean = false): Dp {
        val subBar = if (hasSubBar) (subBarHeight + 2.dp) else 0.dp
        return subBar + keysHeight(physicalEmulation, numberRowEnabled)
    }
}

fun computeBerryMetrics(heightPercent: Int, compactLandscape: Boolean = false): BerryMetrics {
    val clamped = heightPercent.coerceIn(80, 130)
    val scale = clamped / 100f
    val baseKeyHeight = (42f * scale).roundToInt()
    val keyHeightVal = if (compactLandscape) {
        (baseKeyHeight * 0.76f).roundToInt().coerceAtLeast(26)
    } else {
        baseKeyHeight
    }
    val numRowHeightVal = if (compactLandscape) {
        (keyHeightVal * 0.78f).roundToInt().coerceAtLeast(22)
    } else {
        (42f * scale * 0.76f).roundToInt().coerceAtLeast(26)
    }
    val letter = if (compactLandscape) {
        (14f * scale.pow(0.75f)).roundToInt().coerceAtLeast(12)
    } else {
        (16f * scale.pow(0.85f)).roundToInt().coerceAtLeast(13)
    }
    val action = if (compactLandscape) {
        (10.5f * scale.pow(0.75f)).roundToInt().coerceAtLeast(9)
    } else {
        (12f * scale.pow(0.8f)).roundToInt().coerceAtLeast(10)
    }
    val alt = ((if (compactLandscape) 8.5f else 9.5f) * scale.pow(0.85f)).roundToInt().coerceAtLeast(8)
    val spaceLabel = ((if (compactLandscape) 10f else 11f) * scale.pow(0.75f)).roundToInt().coerceAtLeast(9)
    val flick = if (compactLandscape) {
        (14f * scale.pow(0.65f)).roundToInt().coerceIn(12, 18)
    } else {
        (18f * scale.pow(0.7f)).roundToInt().coerceIn(16, 20)
    }
    return BerryMetrics(
        heightPercent = clamped,
        compactLandscape = compactLandscape,
        keyHeight = keyHeightVal.dp,
        numberRowHeight = numRowHeightVal.dp,
        rowGap = 2.dp,
        keyGap = if (compactLandscape) {
            if (scale >= 1.15f) 4.dp else 3.dp
        } else when {
            scale <= 0.9f -> 3.dp
            scale >= 1.15f -> 5.dp
            else -> 4.dp
        },
        rowsTopPad = if (compactLandscape) {
            (7f * scale).roundToInt().coerceAtLeast(6).dp
        } else {
            (12f * scale).roundToInt().coerceAtLeast(10).dp
        },
        rowTopPad = if (compactLandscape) {
            (3f * scale).roundToInt().coerceAtLeast(2).dp
        } else {
            (4f * scale).roundToInt().coerceAtLeast(3).dp
        },
        letterSp = letter.sp,
        actionSp = action.sp,
        altSp = alt.sp,
        spaceLabelSp = spaceLabel.sp,
        flickSp = flick.sp,
        flickTopOffset = (-(flick * 0.61f).roundToInt()).dp,
        fretHeight = if (compactLandscape) 2.dp else if (scale >= 1.1f) 2.5.dp else 2.dp,
        iconSize = if (compactLandscape) {
            (15f * scale.pow(0.75f)).roundToInt().coerceAtLeast(13).dp
        } else {
            (18f * scale.pow(0.8f)).roundToInt().dp
        },
        emojiGridHeight = if (compactLandscape) {
            (132f * scale).roundToInt().coerceIn(112, 175).dp
        } else {
            (186f * scale).roundToInt().coerceIn(150, 240).dp
        },
        toolbarHeight = if (compactLandscape) 26.dp else 30.dp,
        stripHeight = if (compactLandscape) 28.dp else 34.dp,
        subBarHeight = if (compactLandscape) 16.dp else 20.dp
    )
}

fun resolveBerryTokens(
    context: Context,
    seed: MonetSeed,
    dark: Boolean,
    amoled: Boolean = false,
    customAccentHex: String = ""
): BerryTokens {
    val base = if (seed == MonetSeed.SYSTEM && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val cs = if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        BerryTokens(
            primary = cs.primary,
            onPrimary = cs.onPrimary,
            primaryContainer = cs.primaryContainer,
            onPrimaryContainer = cs.onPrimaryContainer,
            keyboardBg = if (dark) cs.surfaceContainerLowest else cs.surfaceContainerLow,
            stripBg = if (dark) cs.surfaceContainerLow else cs.surfaceContainerHigh,
            keyBg = if (dark) cs.surfaceContainerHigh else cs.surface,
            keyBorder = if (dark) cs.outline.copy(alpha = 0.55f) else cs.outlineVariant,
            keyShadow = Color(0xFF060807),
            keyText = cs.onSurface,
            keySubText = cs.onSurfaceVariant,
            actionKeyBg = cs.secondaryContainer,
            actionKeyText = cs.onSecondaryContainer,
            fretBar = if (dark) cs.outline.copy(alpha = 0.72f) else cs.outline.copy(alpha = 0.65f),
            flickBg = cs.primary,
            flickText = cs.onPrimary
        )
    } else when (seed) {
        MonetSeed.SAGE, MonetSeed.SYSTEM -> if (!dark) BerryTokens(
            primary = Color(0xFF2D6A4F),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFB7E4C7),
            onPrimaryContainer = Color(0xFF0A3622),
            keyboardBg = Color(0xFFEAEFE9),
            stripBg = Color(0xFFDCE5DC),
            keyBg = Color(0xFFFDFEFD),
            keyBorder = Color(0xFFC8D3C9),
            keyShadow = Color(0xFFB5C2B7),
            keyText = Color(0xFF162019),
            keySubText = Color(0xFF536357),
            actionKeyBg = Color(0xFFCFDAD1),
            actionKeyText = Color(0xFF1F2D23),
            fretBar = Color(0xFFBCC9BE),
            flickBg = Color(0xFF2D6A4F),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFF74C69D),
            onPrimary = Color(0xFF092A1B),
            primaryContainer = Color(0xFF1F4E38),
            onPrimaryContainer = Color(0xFFD8F3DC),
            keyboardBg = Color(0xFF141816),
            stripBg = Color(0xFF1C221E),
            keyBg = Color(0xFF232B26),
            keyBorder = Color(0xFF333E37),
            keyShadow = Color(0xFF0B0E0C),
            keyText = Color(0xFFECF3EE),
            keySubText = Color(0xFF9FB2A4),
            actionKeyBg = Color(0xFF2C3630),
            actionKeyText = Color(0xFFD8E6DC),
            fretBar = Color(0xFF3D4B42),
            flickBg = Color(0xFF52B788),
            flickText = Color(0xFF062014)
        )

        MonetSeed.COBALT -> if (!dark) BerryTokens(
            primary = Color(0xFF1D4ED8),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFDBEAFE),
            onPrimaryContainer = Color(0xFF1E3A8A),
            keyboardBg = Color(0xFFE8EEF7),
            stripBg = Color(0xFFD9E2F1),
            keyBg = Color(0xFFFFFFFF),
            keyBorder = Color(0xFFC5D2E6),
            keyShadow = Color(0xFFB0C0DA),
            keyText = Color(0xFF131B2E),
            keySubText = Color(0xFF4F5E7B),
            actionKeyBg = Color(0xFFCBD7EA),
            actionKeyText = Color(0xFF1C2842),
            fretBar = Color(0xFFB6C5DD),
            flickBg = Color(0xFF1D4ED8),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFF60A5FA),
            onPrimary = Color(0xFF082042),
            primaryContainer = Color(0xFF1E3A6E),
            onPrimaryContainer = Color(0xFFDBEAFE),
            keyboardBg = Color(0xFF121620),
            stripBg = Color(0xFF1A202E),
            keyBg = Color(0xFF21293B),
            keyBorder = Color(0xFF323E56),
            keyShadow = Color(0xFF090C12),
            keyText = Color(0xFFEEF2FF),
            keySubText = Color(0xFF9AA8C7),
            actionKeyBg = Color(0xFF2A354B),
            actionKeyText = Color(0xFFD6E0F5),
            fretBar = Color(0xFF3D4B68),
            flickBg = Color(0xFF60A5FA),
            flickText = Color(0xFF06162E)
        )

        MonetSeed.TERRACOTTA -> if (!dark) BerryTokens(
            primary = Color(0xFFB4431E),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFFFDBD0),
            onPrimaryContainer = Color(0xFF4D1807),
            keyboardBg = Color(0xFFF3ECE8),
            stripBg = Color(0xFFE8DDD6),
            keyBg = Color(0xFFFFFCFA),
            keyBorder = Color(0xFFDCCBC2),
            keyShadow = Color(0xFFC8B4A9),
            keyText = Color(0xFF271813),
            keySubText = Color(0xFF6E574E),
            actionKeyBg = Color(0xFFE1D1C8),
            actionKeyText = Color(0xFF332019),
            fretBar = Color(0xFFD1BEB4),
            flickBg = Color(0xFFB4431E),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFFFF8A65),
            onPrimary = Color(0xFF3B1104),
            primaryContainer = Color(0xFF5D2312),
            onPrimaryContainer = Color(0xFFFFDBD0),
            keyboardBg = Color(0xFF1B1412),
            stripBg = Color(0xFF251B18),
            keyBg = Color(0xFF30231F),
            keyBorder = Color(0xFF46352F),
            keyShadow = Color(0xFF0E0908),
            keyText = Color(0xFFFBF1EC),
            keySubText = Color(0xFFC0A79E),
            actionKeyBg = Color(0xFF3B2B26),
            actionKeyText = Color(0xFFF1DCD4),
            fretBar = Color(0xFF523E37),
            flickBg = Color(0xFFFF8A65),
            flickText = Color(0xFF2F0D03)
        )

        MonetSeed.AMETHYST -> if (!dark) BerryTokens(
            primary = Color(0xFF6D28D9),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFEDE9FE),
            onPrimaryContainer = Color(0xFF3B0764),
            keyboardBg = Color(0xFFEEEAF6),
            stripBg = Color(0xFFE2DBEF),
            keyBg = Color(0xFFFCFBFF),
            keyBorder = Color(0xFFD0C5E4),
            keyShadow = Color(0xFFBCB0D4),
            keyText = Color(0xFF1E162B),
            keySubText = Color(0xFF5E5275),
            actionKeyBg = Color(0xFFD7CEE8),
            actionKeyText = Color(0xFF281E3B),
            fretBar = Color(0xFFC4B7DC),
            flickBg = Color(0xFF6D28D9),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFFC4B5FD),
            onPrimary = Color(0xFF240854),
            primaryContainer = Color(0xFF3E2270),
            onPrimaryContainer = Color(0xFFEDE9FE),
            keyboardBg = Color(0xFF16131E),
            stripBg = Color(0xFF1E1A2A),
            keyBg = Color(0xFF282237),
            keyBorder = Color(0xFF3C3450),
            keyShadow = Color(0xFF0C0A12),
            keyText = Color(0xFFF5F2FF),
            keySubText = Color(0xFFABA0C4),
            actionKeyBg = Color(0xFF322B44),
            actionKeyText = Color(0xFFE4DDF7),
            fretBar = Color(0xFF473E5F),
            flickBg = Color(0xFFA78BFA),
            flickText = Color(0xFF170436)
        )

        MonetSeed.GRAPHITE -> if (!dark) BerryTokens(
            primary = Color(0xFF27272A),
            onPrimary = Color(0xFFFFFFFF),
            primaryContainer = Color(0xFFE4E4E7),
            onPrimaryContainer = Color(0xFF18181B),
            keyboardBg = Color(0xFFEAEAEC),
            stripBg = Color(0xFFDDDDDF),
            keyBg = Color(0xFFFFFFFF),
            keyBorder = Color(0xFFC8C8CD),
            keyShadow = Color(0xFFB3B3BA),
            keyText = Color(0xFF18181B),
            keySubText = Color(0xFF52525B),
            actionKeyBg = Color(0xFFD4D4D8),
            actionKeyText = Color(0xFF18181B),
            fretBar = Color(0xFFBDBEBF),
            flickBg = Color(0xFF18181B),
            flickText = Color(0xFFFFFFFF)
        ) else BerryTokens(
            primary = Color(0xFFE4E4E7),
            onPrimary = Color(0xFF18181B),
            primaryContainer = Color(0xFF3F3F46),
            onPrimaryContainer = Color(0xFFFAFAFA),
            keyboardBg = Color(0xFF131316),
            stripBg = Color(0xFF1C1C20),
            keyBg = Color(0xFF25252A),
            keyBorder = Color(0xFF3A3A41),
            keyShadow = Color(0xFF09090B),
            keyText = Color(0xFFFAFAFA),
            keySubText = Color(0xFFA1A1AA),
            actionKeyBg = Color(0xFF313137),
            actionKeyText = Color(0xFFE4E4E7),
            fretBar = Color(0xFF45454D),
            flickBg = Color(0xFFF4F4F5),
            flickText = Color(0xFF18181B)
        )
    }
    val surfaceResolved = if (dark && amoled) {
        base.copy(
            keyboardBg = Color.Black,
            stripBg = Color.Black,
            keyBg = Color(0xFF0B0B0D),
            keyBorder = Color(0xFF232327),
            keyShadow = Color.Black,
            actionKeyBg = Color(0xFF16161A),
            fretBar = Color(0xFF2D2D32)
        )
    } else {
        base
    }
    val accent = BerryEngine.deriveAccentPalette(customAccentHex, dark) ?: return surfaceResolved
    return surfaceResolved.copy(
        primary = Color(accent.primaryArgb.toInt()),
        onPrimary = Color(accent.onPrimaryArgb.toInt()),
        primaryContainer = Color(accent.primaryContainerArgb.toInt()),
        onPrimaryContainer = Color(accent.onPrimaryContainerArgb.toInt()),
        flickBg = Color(accent.flickBgArgb.toInt()),
        flickText = Color(accent.flickTextArgb.toInt())
    )
}

class BerryTactileFeedback(context: Context) {
    private val appContext = context.applicationContext
    private val vibrator: Vibrator? =
        (appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    private val audioManager: AudioManager? =
        appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val soundPool: SoundPool
    private val sampleIds = java.util.concurrent.ConcurrentHashMap<String, Int>()
    private val readySamples = java.util.concurrent.ConcurrentHashMap.newKeySet<Int>()
    private val loadingKeys = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()

    init {
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        soundPool = SoundPool.Builder()
            .setMaxStreams(6)
            .setAudioAttributes(attrs)
            .build()
        soundPool.setOnLoadCompleteListener { _, sampleId, status ->
            if (status == 0) {
                readySamples.add(sampleId)
            }
        }
        runCatching {
            // Preload default BlackBerry classic set ("berry_click.wav" & "berry_tick.wav")
            preloadProfile("blackberry")
        }
    }

    private fun preloadProfile(profileRaw: String) {
        val profile = BerryEngine.normalizeSoundProfile(profileRaw)
        listOf("standard", "flick", "space", "enter", "backspace").forEach { role ->
            ensureSampleLoaded(profile, role)
        }
    }

    private fun ensureSampleLoaded(profileRaw: String, roleRaw: String): Int {
        val profile = BerryEngine.normalizeSoundProfile(profileRaw)
        val role = when (roleRaw.trim().lowercase()) {
            "flick" -> "flick"
            "space" -> "space"
            "enter" -> "enter"
            "backspace", "delete" -> "backspace"
            else -> "standard"
        }
        val cacheKey = "\${profile}_\${role}"
        sampleIds[cacheKey]?.let { return it }
        if (!loadingKeys.add(cacheKey)) return sampleIds[cacheKey] ?: 0
        return runCatching {
            val spec = BerryEngine.resolveSoundKeySpec(profile, role, specialKeyTones = true)
            val filename = BerryEngine.soundWavFileName(profile, role)
            val wavFile = ensureClickWav(
                filename = filename,
                baseFreq = spec.baseFreq,
                overtoneFreq = spec.overtoneFreq,
                durationMs = spec.durationMs,
                decay = spec.decay,
                snapAmp = spec.snapAmp
            )
            val loadedId = soundPool.load(wavFile.absolutePath, 1)
            if (loadedId != 0) {
                sampleIds[cacheKey] = loadedId
            } else {
                loadingKeys.remove(cacheKey)
            }
            loadedId
        }.getOrElse {
            loadingKeys.remove(cacheKey)
            0
        }
    }

    private fun ensureClickWav(
        filename: String,
        baseFreq: Double,
        overtoneFreq: Double,
        durationMs: Int,
        decay: Double = 280.0,
        snapAmp: Double = 0.55
    ): File {
        val file = File(appContext.cacheDir, filename)
        if (file.exists() && file.length() > 100L) return file

        val sampleRate = 44100
        val numSamples = (sampleRate * durationMs) / 1000
        val dataSize = numSamples * 2
        val totalSize = 36 + dataSize
        val buf = ByteArray(44 + dataSize)

        fun putAscii(offset: Int, text: String) {
            for (i in text.indices) buf[offset + i] = text[i].code.toByte()
        }
        fun putIntLE(offset: Int, v: Int) {
            buf[offset] = (v and 0xFF).toByte()
            buf[offset + 1] = ((v ushr 8) and 0xFF).toByte()
            buf[offset + 2] = ((v ushr 16) and 0xFF).toByte()
            buf[offset + 3] = ((v ushr 24) and 0xFF).toByte()
        }
        fun putShortLE(offset: Int, v: Int) {
            buf[offset] = (v and 0xFF).toByte()
            buf[offset + 1] = ((v ushr 8) and 0xFF).toByte()
        }

        putAscii(0, "RIFF")
        putIntLE(4, totalSize)
        putAscii(8, "WAVE")
        putAscii(12, "fmt ")
        putIntLE(16, 16)
        putShortLE(20, 1) // PCM
        putShortLE(22, 1) // Mono
        putIntLE(24, sampleRate)
        putIntLE(28, sampleRate * 2)
        putShortLE(32, 2)
        putShortLE(34, 16)
        putAscii(36, "data")
        putIntLE(40, dataSize)

        for (i in 0 until numSamples) {
            val t = i.toDouble() / sampleRate
            val env = exp(-t * decay)
            val snap = if (i < 16) snapAmp else 0.0
            val wave = sin(2.0 * PI * baseFreq * t) * 0.72 +
                sin(2.0 * PI * overtoneFreq * t) * 0.28 +
                snap
            val sample = (wave * env * 22000.0).roundToInt().coerceIn(-32767, 32767)
            putShortLE(44 + i * 2, sample)
        }

        FileOutputStream(file).use { it.write(buf) }
        return file
    }

    fun play(
        settings: BerrySettings,
        isFlick: Boolean = false,
        view: View? = null,
        soundRole: String = if (isFlick) "flick" else "standard"
    ) {
        if (settings.hapticEnabled) {
            val vib = vibrator
            var vibrated = false
            if (vib != null && vib.hasVibrator()) {
                val effect: VibrationEffect = if (settings.hapticFeedbackEnabled) {
                    when {
                        settings.hapticDurationMs > 0 ->
                            VibrationEffect.createOneShot(settings.hapticDurationMs.toLong(), 255)
                        vib.areAllPrimitivesSupported(
                            if (isFlick) VibrationEffect.Composition.PRIMITIVE_TICK
                            else VibrationEffect.Composition.PRIMITIVE_CLICK
                        ) -> VibrationEffect.startComposition()
                            .addPrimitive(
                                if (isFlick) VibrationEffect.Composition.PRIMITIVE_TICK
                                else VibrationEffect.Composition.PRIMITIVE_CLICK,
                                if (isFlick) 0.9f else 0.75f
                            )
                            .compose()
                        else -> runCatching {
                            VibrationEffect.createPredefined(
                                if (isFlick) VibrationEffect.EFFECT_TICK
                                else VibrationEffect.EFFECT_CLICK
                            )
                        }.getOrElse {
                            VibrationEffect.createOneShot(if (isFlick) 12L else 18L, 210)
                        }
                    }
                } else {
                    val durationMs = if (settings.hapticDurationMs > 0) {
                        settings.hapticDurationMs.toLong()
                    } else {
                        if (isFlick) 12L else 18L
                    }
                    VibrationEffect.createOneShot(durationMs, 180)
                }
                vibrated = runCatching {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        val attrs = VibrationAttributes.Builder()
                            .setUsage(VibrationAttributes.USAGE_TOUCH)
                            .build()
                        vib.vibrate(effect, attrs)
                    } else {
                        vib.vibrate(effect)
                    }
                    true
                }.getOrDefault(false)
            }
            if (!vibrated && settings.hapticFeedbackEnabled) {
                view?.performHapticFeedback(
                    if (isFlick) HapticFeedbackConstants.CLOCK_TICK
                    else HapticFeedbackConstants.KEYBOARD_TAP
                )
            }
        }

        if (settings.soundEnabled) {
            val profile = BerryEngine.normalizeSoundProfile(settings.soundProfile)
            val effectiveRole = when (soundRole.trim().lowercase()) {
                "flick" -> "flick"
                "space" -> if (settings.soundSpecialKeyTones) "space" else "standard"
                "enter" -> if (settings.soundSpecialKeyTones) "enter" else "standard"
                "backspace", "delete" -> if (settings.soundSpecialKeyTones) "backspace" else "standard"
                else -> "standard"
            }
            val spec = BerryEngine.resolveSoundKeySpec(profile, effectiveRole, settings.soundSpecialKeyTones)
            val vol = ((settings.soundVolume.coerceIn(1, 10) / 10f) * spec.volumeScale).coerceIn(0.04f, 1f)
            val targetId = ensureSampleLoaded(profile, effectiveRole)
            val fallbackId = sampleIds["blackberry_standard"] ?: 0
            val played = when {
                targetId != 0 && readySamples.contains(targetId) ->
                    soundPool.play(targetId, vol, vol, 1, 0, spec.rate) != 0
                fallbackId != 0 && readySamples.contains(fallbackId) -> {
                    val fbRate = if (effectiveRole == "flick") 1.15f else spec.rate
                    soundPool.play(fallbackId, vol, vol, 1, 0, fbRate) != 0
                }
                else -> false
            }
            if (!played) {
                audioManager?.playSoundEffect(AudioManager.FX_KEYPRESS_STANDARD, vol)
            }
        }
    }

    fun release() {
        runCatching { soundPool.release() }
    }
}
`;

