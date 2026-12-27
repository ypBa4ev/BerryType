import {
  CORE_EN_LEXICON,
  CORE_RU_LEXICON,
  EN_BIGRAMS,
  EN_TYPOS,
  RU_BIGRAMS,
  RU_TYPOS,
} from '../../../engine/lexicons';
import {
  EMOJI_QUICK_SEARCH_TAGS,
  EMOJI_SEARCH_KEYWORDS,
} from '../../../data/emojiCatalog';

function formatKotlinStringList(items: string[], perLine = 8): string {
  const chunks: string[] = [];
  for (let i = 0; i < items.length; i += perLine) {
    const slice = items.slice(i, i + perLine).map((w) => `"${w}"`).join(', ');
    chunks.push(`        ${slice}`);
  }
  return chunks.join(',\n');
}

function formatKotlinStringMap(map: Record<string, string>, perLine = 3): string {
  const entries = Object.entries(map);
  const lines: string[] = [];
  for (let i = 0; i < entries.length; i += perLine) {
    const slice = entries
      .slice(i, i + perLine)
      .map(([k, v]) => `"${k}" to "${v}"`)
      .join(', ');
    lines.push(`        ${slice}`);
  }
  return lines.join(',\n');
}

function formatKotlinBigramMap(map: Record<string, string[]>): string {
  return Object.entries(map)
    .map(([k, vals]) => `        "${k}" to listOf(${vals.map((v) => `"${v}"`).join(', ')})`)
    .join(',\n');
}

export const BERRY_ENGINE_PART_CORE = `package dev.berrytype.ime

import android.content.Context
import android.text.InputType
import android.util.Base64
import android.view.inputmethod.EditorInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToLong
import kotlin.math.sqrt

enum class KeyType { CHAR, SHIFT, BACKSPACE, LAYER, SYMPAGE, GLOBE, SPACE, ENTER }

enum class EnterAction(
    val imeAction: Int,
    val labelRu: String,
    val isPrimaryAccent: Boolean
) {
    ENTER(EditorInfo.IME_ACTION_NONE, "Перенос строки", false),
    SEARCH(EditorInfo.IME_ACTION_SEARCH, "Поиск", true),
    SEND(EditorInfo.IME_ACTION_SEND, "Отправить", true),
    GO(EditorInfo.IME_ACTION_GO, "Перейти", true),
    NEXT(EditorInfo.IME_ACTION_NEXT, "Далее", true),
    PREVIOUS(EditorInfo.IME_ACTION_PREVIOUS, "Назад", true),
    DONE(EditorInfo.IME_ACTION_DONE, "Готово", true)
}

data class KeyDef(
    val id: String,
    val label: String,
    val altChar: String? = null,
    val popupChars: List<String> = emptyList(),
    val weight: Float = 1f,
    val type: KeyType = KeyType.CHAR,
    val isNumberRow: Boolean = false
)

data class GestureThresholdsDp(
    val flickUpDp: Float,
    val swipeLeftDp: Float,
    val swipeExtDp: Float,
    val spaceSwipeDp: Float,
    val holdCancelDp: Float,
    val altDragDp: Float
)

data class PredictionCandidate(
    val word: String,
    val score: Int,
    val isAutocorrect: Boolean = false,
    val isEmoji: Boolean = false
)

data class PredictionResult(
    val stripSuggestions: List<PredictionCandidate>,
    val flickMap: Map<String, String>,
    val autocorrectPreview: String?
)

data class T9KeySpec(
    val digit: String,
    val letters: String
)

data class SoundKeySpec(
    val baseFreq: Double,
    val overtoneFreq: Double,
    val durationMs: Int,
    val decay: Double,
    val snapAmp: Double,
    val volumeScale: Float,
    val rate: Float
)

data class TouchCalibrationState(
    val offsetX: Float,
    val offsetY: Float,
    val sampleCount: Int
)

data class T9NumpadKeySpec(
    val id: String,
    val primary: String,
    val secondary: String,
    val longChar: String,
    val isSpaceLong: Boolean = false
)

data class T9SymbolSpec(
    val id: String,
    val label: String,
    val alt: String? = null,
    val popup: List<String> = emptyList(),
    val isSpace: Boolean = false
)

data class T9Candidate(
    val word: String,
    val score: Int,
    val isBigram: Boolean = false
)

data class EmojiCategory(
    val id: String,
    val label: String,
    val items: List<String>
)

data class SmartEditDelta(
    val deleteBefore: Int,
    val commitText: String,
    val expectedBefore: String
)

data class AutocorrectUndoState(
    val originalWord: String,
    val correctedWord: String,
    val expectedTail: String
)

data class VoiceInsertionDelta(
    val commitText: String,
    val expectedBefore: String
)

data class InputPolicy(
    val fieldKind: String = "standard",
    val allowSuggestions: Boolean = true,
    val allowT9Decoding: Boolean = true,
    val allowAutocorrect: Boolean = true,
    val allowLearning: Boolean = true,
    val allowUserDictionary: Boolean = true,
    val allowAi: Boolean = true,
    val allowAutoCapitalize: Boolean = true,
    val allowDoubleSpacePeriod: Boolean = true,
    val allowSmartPunctuation: Boolean = true,
    val allowEmojiPrediction: Boolean = true,
    val allowClipboardRecord: Boolean = true,
    val preferNumpad: Boolean = false,
    val isIncognito: Boolean = false,
    val stripNotice: String? = null
)

data class AppLayoutProfile(
    val packageName: String,
    val isRussian: Boolean = true,
    val layoutMode: String = "qwerty", // "qwerty" | "t9"
    val updatedAt: Long = 0L
)

data class ResolvedAppProfile(
    val packageName: String,
    val isRussian: Boolean,
    val layoutMode: String,
    val source: String // "saved" | "heuristic"
)

/**
 * Compact sorted UTF-8 word store for large external dictionaries (100k - 2M+ words).
 * Uses a single flat UTF-8 ByteArray + IntArray line offsets instead of HashSet<String>
 * so a 1.37M-word Russian dictionary takes ~35 MB RAM instead of ~180 MB and supports
 * O(log N) exact and prefix lookups with zero per-comparison string allocations.
 */
class ExternalWordStore private constructor(
    private val data: ByteArray,
    private val starts: IntArray,
    private val ends: IntArray
) {
    val size: Int get() = starts.size

    fun contains(word: String): Boolean {
        if (size == 0 || word.isEmpty()) return false
        val needle = word.lowercase().toByteArray(Charsets.UTF_8)
        var lo = 0
        var hi = size - 1
        while (lo <= hi) {
            val mid = (lo + hi) ushr 1
            val cmp = compareEntry(mid, needle)
            when {
                cmp < 0 -> lo = mid + 1
                cmp > 0 -> hi = mid - 1
                else -> return true
            }
        }
        return false
    }

    fun hasPrefix(prefix: String): Boolean {
        if (size == 0 || prefix.isEmpty()) return false
        val needle = prefix.lowercase().toByteArray(Charsets.UTF_8)
        val idx = lowerBound(needle)
        return idx < size && startsWithBytes(idx, needle)
    }

    fun prefixMatches(prefix: String, limit: Int = 10, excludeExact: Boolean = true): List<String> {
        if (size == 0 || prefix.isEmpty() || limit <= 0) return emptyList()
        val needle = prefix.lowercase().toByteArray(Charsets.UTF_8)
        var idx = lowerBound(needle)
        val out = ArrayList<String>(limit.coerceAtMost(32))
        while (idx < size && out.size < limit) {
            if (!startsWithBytes(idx, needle)) break
            val s = starts[idx]
            val e = ends[idx]
            if (!excludeExact || (e - s) != needle.size) {
                out.add(String(data, s, e - s, Charsets.UTF_8))
            }
            idx++
        }
        return out
    }

    private fun lowerBound(needle: ByteArray): Int {
        var lo = 0
        var hi = size
        while (lo < hi) {
            val mid = (lo + hi) ushr 1
            if (compareEntry(mid, needle) < 0) lo = mid + 1 else hi = mid
        }
        return lo
    }

    private fun compareEntry(idx: Int, needle: ByteArray): Int {
        val s = starts[idx]
        val len = ends[idx] - s
        val minLen = if (len < needle.size) len else needle.size
        for (i in 0 until minLen) {
            val a = data[s + i].toInt() and 0xFF
            val b = needle[i].toInt() and 0xFF
            if (a != b) return a - b
        }
        return len - needle.size
    }

    private fun startsWithBytes(idx: Int, prefix: ByteArray): Boolean {
        val s = starts[idx]
        val len = ends[idx] - s
        if (len < prefix.size) return false
        for (i in prefix.indices) {
            if (data[s + i] != prefix[i]) return false
        }
        return true
    }

    companion object {
        private const val LF: Byte = 10
        private const val CR: Byte = 13

        fun fromSortedWords(words: List<String>): ExternalWordStore {
            if (words.isEmpty()) {
                return ExternalWordStore(ByteArray(0), IntArray(0), IntArray(0))
            }
            val sorted = words.map { it.trim().lowercase() }.filter { it.length >= 2 }.distinct().sorted()
            val out = java.io.ByteArrayOutputStream(sorted.size * 10)
            val sList = IntArray(sorted.size)
            val eList = IntArray(sorted.size)
            var count = 0
            for (w in sorted) {
                val bytes = w.toByteArray(Charsets.UTF_8)
                val start = out.size()
                out.write(bytes)
                sList[count] = start
                eList[count] = start + bytes.size
                out.write(10)
                count++
            }
            return ExternalWordStore(out.toByteArray(), sList.copyOf(count), eList.copyOf(count))
        }

        fun fromSortedBytes(bytes: ByteArray): ExternalWordStore {
            if (bytes.isEmpty()) {
                return ExternalWordStore(ByteArray(0), IntArray(0), IntArray(0))
            }
            var lines = 0
            var lineStart = 0
            for (i in bytes.indices) {
                if (bytes[i] == LF) {
                    var lineEnd = i
                    if (lineEnd > lineStart && bytes[lineEnd - 1] == CR) lineEnd--
                    if (lineEnd > lineStart) lines++
                    lineStart = i + 1
                }
            }
            if (lineStart < bytes.size) {
                var lineEnd = bytes.size
                if (lineEnd > lineStart && bytes[lineEnd - 1] == CR) lineEnd--
                if (lineEnd > lineStart) lines++
            }
            val sArr = IntArray(lines)
            val eArr = IntArray(lines)
            var idx = 0
            lineStart = 0
            for (i in bytes.indices) {
                if (bytes[i] == LF) {
                    var lineEnd = i
                    if (lineEnd > lineStart && bytes[lineEnd - 1] == CR) lineEnd--
                    if (lineEnd > lineStart) {
                        sArr[idx] = lineStart
                        eArr[idx] = lineEnd
                        idx++
                    }
                    lineStart = i + 1
                }
            }
            if (lineStart < bytes.size) {
                var lineEnd = bytes.size
                if (lineEnd > lineStart && bytes[lineEnd - 1] == CR) lineEnd--
                if (lineEnd > lineStart) {
                    sArr[idx] = lineStart
                    eArr[idx] = lineEnd
                }
            }
            return ExternalWordStore(bytes, sArr, eArr)
        }
    }
}

object BerryEngine {
    const val DOUBLE_SPACE_WINDOW_MS = 700L
    private val SMART_PUNCT_CHARS = setOf('.', ',', '!', '?', ':', ';')
    val DEFAULT_POPULAR_EMOJIS = listOf(
        "👍", "❤️", "😂", "🔥", "😊", "🙏", "😭", "😍",
        "🥰", "😘", "👏", "🎉", "✨", "👌", "🤝", "💪",
        "🤔", "😅", "😎", "🥳", "👋", "💯", "✅", "🚀"
    )

    val EMOJI_CATEGORIES = listOf(
        EmojiCategory("popular", "Популярные", DEFAULT_POPULAR_EMOJIS),
        EmojiCategory(
            "smileys",
            "Смайлы и люди",
            listOf(
                "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂",
                "🙂", "🙃", "🫠", "😉", "😊", "😇", "🥰", "😍",
                "🤩", "😘", "😗", "☺️", "😚", "😙", "🥲", "😋",
                "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🫢",
                "🫣", "🤫", "🤔", "🫡", "🤐", "🤨", "😐", "😑",
                "😶", "🫥", "😏", "😒", "🙄", "😬", "🤥", "🫨",
                "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕",
                "🤢", "🤮", "🤧", "🥵", "🥶", "🥴", "😵", "🤯",
                "🤠", "🥳", "🥸", "😎", "🤓", "🧐", "😕", "🫤",
                "😟", "🙁", "☹️", "😮", "😯", "😲", "😳", "🥺",
                "🥹", "😨", "😰", "😥", "😢", "😭", "😱", "😖",
                "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡",
                "😠", "🤬", "😈", "💀", "💩", "🤡", "👻", "👽",
                "🤖", "👋", "🤚", "✋", "👌", "🤌", "🤏", "✌️",
                "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇",
                "☝️", "👍", "👎", "✊", "👊", "👏", "🙌", "🫶",
                "🤝", "🙏", "✍️", "💪", "🧠", "👀", "💋", "🫂",
                "🤦", "🤷", "💃", "🕺", "🧑‍💻", "👩‍💻", "👨‍💻", "🧑‍🚀"
            )
        ),
        EmojiCategory(
            "animals",
            "Животные и природа",
            listOf(
                "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼",
                "🐻‍❄️", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵",
                "🙈", "🙉", "🙊", "🐔", "🐧", "🐦", "🐤", "🦆",
                "🦅", "🦉", "🦇", "🐺", "🐗", "🐴", "🦄", "🐝",
                "🐛", "🦋", "🐌", "🐞", "🐜", "🕷️", "🐢", "🐍",
                "🦎", "🦖", "🐙", "🦑", "🦐", "🦀", "🐠", "🐟",
                "🐬", "🐳", "🦈", "🐊", "🐅", "🐆", "🦓", "🦍",
                "🐘", "🦒", "🦘", "🐄", "🐎", "🐖", "🐏", "🦌",
                "🐕", "🐈", "🦚", "🦜", "🦢", "🦩", "🕊️", "🐇",
                "🦝", "🦫", "🦦", "🦔", "🐾", "🐉", "🌵", "🎄",
                "🌲", "🌳", "🌴", "🌱", "🌿", "☘️", "🍀", "🪴",
                "🍃", "🍂", "🍁", "🍄", "💐", "🌷", "🌹", "🌺",
                "🌸", "🌼", "🌻", "🌞", "🌕", "🌙", "🌎", "🪐",
                "⭐", "🌟", "✨", "⚡", "💥", "🔥", "🌈", "☀️",
                "⛅", "☁️", "🌧️", "⛈️", "❄️", "☃️", "💧", "🌊"
            )
        ),
        EmojiCategory(
            "food",
            "Еда и напитки",
            listOf(
                "🍏", "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇",
                "🍓", "🫐", "🍈", "🍒", "🍑", "🥭", "🍍", "🥥",
                "🥝", "🍅", "🥑", "🥦", "🥒", "🌶️", "🌽", "🥕",
                "🧄", "🧅", "🥔", "🥐", "🥯", "🍞", "🥖", "🧀",
                "🥚", "🍳", "🥞", "🧇", "🥓", "🥩", "🍗", "🌭",
                "🍔", "🍟", "🍕", "🥪", "🌮", "🌯", "🥗", "🍝",
                "🍜", "🍲", "🍛", "🍣", "🍱", "🥟", "🍤", "🍚",
                "🥧", "🧁", "🍰", "🎂", "🍮", "🍭", "🍬", "🍫",
                "🍿", "🍩", "🍪", "🍯", "🥛", "☕", "🍵", "🧃",
                "🥤", "🧋", "🍺", "🍻", "🥂", "🍷", "🍸", "🍾"
            )
        ),
        EmojiCategory(
            "activities",
            "Спорт и досуг",
            listOf(
                "⚽", "🏀", "🏈", "⚾", "🎾", "🏐", "🎱", "🏓",
                "🏸", "🏒", "⛳", "🏹", "🎣", "🥊", "🥋", "🛹",
                "⛸️", "🎿", "🏂", "🏋️", "🧘", "🏄", "🏊", "🚴",
                "🏆", "🥇", "🥈", "🥉", "🏅", "🎫", "🎪", "🎭",
                "🎨", "🎬", "🎤", "🎧", "🎼", "🎹", "🥁", "🎸",
                "🎻", "🎲", "♟️", "🎯", "🎳", "🎮", "🕹️", "🧩",
                "🎉", "🎊", "🎈", "🎁", "🎀", "🪩", "🎇", "🎆"
            )
        ),
        EmojiCategory(
            "travel",
            "Путешествия и места",
            listOf(
                "🚗", "🚕", "🚙", "🚌", "🏎️", "🚓", "🚑", "🚒",
                "🚚", "🚜", "🛴", "🚲", "🛵", "🏍️", "🚨", "🚆",
                "🚇", "🚉", "🚂", "✈️", "🛫", "🛬", "🛰️", "🚀",
                "🛸", "🚁", "🛶", "⛵", "🚤", "🚢", "⚓", "🚧",
                "🚦", "🗺️", "🗽", "🗼", "🏰", "🏟️", "🎡", "🎢",
                "⛱️", "🏖️", "🏝️", "🌋", "🏔️", "🏕️", "🏠", "🏡",
                "🏢", "🏥", "🏦", "🏨", "🏫", "🌆", "🌇", "🌃"
            )
        ),
        EmojiCategory(
            "objects",
            "Предметы",
            listOf(
                "⌚", "📱", "💻", "⌨️", "🖥️", "🖨️", "🖱️", "💾",
                "💿", "📷", "📸", "📹", "🎥", "📞", "☎️", "📺",
                "📻", "🎙️", "🧭", "⏱️", "⏰", "⌛", "📡", "🔋",
                "🔌", "💡", "🔦", "🕯️", "💸", "💵", "🪙", "💰",
                "💳", "💎", "⚖️", "🧰", "🔧", "🔨", "🛠️", "⚙️",
                "🧲", "💣", "🔮", "🧿", "🔬", "🩹", "🩺", "💊",
                "🔑", "🗝️", "🚪", "🛋️", "🛏️", "🧸", "🛍️", "🎒",
                "🧳", "📚", "📖", "✉️", "📩", "📦", "📝", "📁",
                "📅", "📈", "📊", "📋", "📌", "📎", "✂️", "🔒"
            )
        ),
        EmojiCategory(
            "symbols",
            "Символы",
            listOf(
                "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍",
                "🤎", "💔", "❤️‍🔥", "❣️", "💕", "💞", "💓", "💗",
                "💖", "💘", "💝", "☮️", "☯️", "⚛️", "♾️", "🆘",
                "❌", "⭕", "🛑", "⛔", "🚫", "💯", "💢", "❗",
                "❓", "‼️", "⁉️", "⚠️", "♻️", "✅", "🌐", "💤",
                "📶", "▶️", "⏸️", "⏹️", "⬆️", "➡️", "⬇️", "⬅️",
                "🔄", "➕", "➖", "➗", "✖️", "💲", "™️", "©️",
                "®️", "✔️", "🔴", "🟠", "🟡", "🟢", "🔵", "🟣"
            )
        ),
        EmojiCategory(
            "flags",
            "Флаги",
            listOf(
                "🏁", "🚩", "🎌", "🏴", "🏳️", "🏳️‍🌈", "🇷🇺", "🇧🇾",
                "🇰🇿", "🇺🇿", "🇦🇲", "🇬🇪", "🇦🇿", "🇺🇦", "🇺🇸", "🇬🇧",
                "🇩🇪", "🇫🇷", "🇮🇹", "🇪🇸", "🇵🇹", "🇳🇱", "🇵🇱", "🇨🇿",
                "🇦🇹", "🇨🇭", "🇸🇪", "🇳🇴", "🇫🇮", "🇹🇷", "🇦🇪", "🇮🇱",
                "🇨🇳", "🇯🇵", "🇰🇷", "🇮🇳", "🇹🇭", "🇻🇳", "🇧🇷", "🇨🇦"
            )
        )
    )

    private class LexiconIndex(
        val words: List<String>,
        val wordSet: HashSet<String>,
        val masks: IntArray,
        val byFirstChar: HashMap<Char, List<String>>,
        val wordFreq: HashMap<String, Int>,
        val trieChars: CharArray,
        val trieFirstChild: IntArray,
        val trieNextSibling: IntArray,
        val trieWordIdx: IntArray,
        val trieTopWords: Array<IntArray>,
        val t9Exact: HashMap<String, IntArray>,
        val t9Children: IntArray,
        val t9BestWords: Array<IntArray>
    )

    private val CORE_RU_LEXICON = listOf(
${formatKotlinStringList(CORE_RU_LEXICON)}
    )

    private val CORE_EN_LEXICON = listOf(
${formatKotlinStringList(CORE_EN_LEXICON)}
    )

    val T9_KEYPAD_RU = listOf(
        T9KeySpec("1", ".,?!"),
        T9KeySpec("2", "абвг"),
        T9KeySpec("3", "дежз"),
        T9KeySpec("4", "ийкл"),
        T9KeySpec("5", "мноп"),
        T9KeySpec("6", "рсту"),
        T9KeySpec("7", "фхцч"),
        T9KeySpec("8", "шщъы"),
        T9KeySpec("9", "ьэюя"),
        T9KeySpec("*", "След."),
        T9KeySpec("0", "␣"),
        T9KeySpec("#", "RU/EN")
    )

    val T9_KEYPAD_EN = listOf(
        T9KeySpec("1", ".,?!"),
        T9KeySpec("2", "abc"),
        T9KeySpec("3", "def"),
        T9KeySpec("4", "ghi"),
        T9KeySpec("5", "jkl"),
        T9KeySpec("6", "mno"),
        T9KeySpec("7", "pqrs"),
        T9KeySpec("8", "tuv"),
        T9KeySpec("9", "wxyz"),
        T9KeySpec("*", "Next"),
        T9KeySpec("0", "␣"),
        T9KeySpec("#", "EN/RU")
    )

    val T9_PUNCT_CYCLE = listOf(".", ",", "?", "!")

    val T9_NUMPAD_KEYS = listOf(
        T9NumpadKeySpec("1", "1", "-", "-"),
        T9NumpadKeySpec("2", "2", "(", "("),
        T9NumpadKeySpec("3", "3", ")", ")"),
        T9NumpadKeySpec("4", "4", "/", "/"),
        T9NumpadKeySpec("5", "5", ":", ":"),
        T9NumpadKeySpec("6", "6", ".", "."),
        T9NumpadKeySpec("7", "7", ",", ","),
        T9NumpadKeySpec("8", "8", "=", "="),
        T9NumpadKeySpec("9", "9", "%", "%"),
        T9NumpadKeySpec("plus", "+", "*", "*"),
        T9NumpadKeySpec("0", "0", "␣", " ", isSpaceLong = true),
        T9NumpadKeySpec("dot", ".", "#", "#")
    )

    val T9_NUMPAD_QUICK_SYMBOLS = listOf("+", "-", "(", ")", ".", "/", ":", " ", ",", "#", "*", "@")

    fun nextT9InputMode(mode: String): String = when (mode) {
        "t9" -> "multitap"
        "multitap" -> "numpad"
        else -> "t9"
    }

    fun getT9Keypad(isRussian: Boolean): List<T9KeySpec> =
        if (isRussian) T9_KEYPAD_RU else T9_KEYPAD_EN

    const val MULTITAP_COMMIT_DELAY_MS: Long = 850L

    fun getMultitapChars(digit: String, isRussian: Boolean, shiftMode: String = "off"): List<String> {
        if (digit.length != 1 || digit[0] !in '2'..'9') return emptyList()
        val raw = if (isRussian) {
            when (digit) {
                "2" -> "абвг"
                "3" -> "деёжз"
                "4" -> "ийкл"
                "5" -> "мноп"
                "6" -> "рсту"
                "7" -> "фхцч"
                "8" -> "шщъы"
                "9" -> "ьэюя"
                else -> ""
            }
        } else {
            getT9Keypad(false).find { it.digit == digit }?.letters ?: ""
        }
        if (raw.isEmpty()) return emptyList()
        val upper = shiftMode == "once" || shiftMode == "caps"
        val letters = raw.map { ch -> if (upper) ch.uppercase() else ch.lowercase() }
        return letters + digit
    }

    val T9_SYMBOL_PAGES_RU = listOf(
        listOf(
            T9SymbolSpec("sym-at", "@", "©", listOf("©", "®", "™", "@")),
            T9SymbolSpec("sym-hash", "#", "№", listOf("№", "§", "#")),
            T9SymbolSpec("sym-rub", "₽", "\\$", listOf("\\$", "€", "£", "¥", "₿")),
            T9SymbolSpec("sym-minus", "-", "—", listOf("—", "–", "_", "-")),
            T9SymbolSpec("sym-plus", "+", "±", listOf("±", "×", "÷", "+")),
            T9SymbolSpec("sym-slash", "/", "\\\\", listOf("\\\\", "|", "~", "/")),
            T9SymbolSpec("sym-lparen", "(", "[", listOf("[", "{", "<", "(")),
            T9SymbolSpec("sym-rparen", ")", "]", listOf("]", "}", ">", ")")),
            T9SymbolSpec("sym-colon", ":", "…", listOf("…", ";", ":")),
            T9SymbolSpec("sym-bang", "!", "*", listOf("*", "¡", "‼", "!")),
            T9SymbolSpec("sym-space", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-qmark", "?", ",", listOf(",", "¿", "⁉", "?"))
        ),
        listOf(
            T9SymbolSpec("sym-star", "*", "•", listOf("•", "★", "×", "*")),
            T9SymbolSpec("sym-dquote", "\\"", "«", listOf("«", "»", "„", "“", "”")),
            T9SymbolSpec("sym-squote", "'", "\`", listOf("\`", "‘", "’", "'")),
            T9SymbolSpec("sym-under", "_", "–", listOf("–", "—", "~", "_")),
            T9SymbolSpec("sym-eq", "=", "≈", listOf("≈", "≠", "≤", "≥", "=")),
            T9SymbolSpec("sym-pct", "%", "‰", listOf("‰", "^", "°", "%")),
            T9SymbolSpec("sym-amp", "&", "§", listOf("§", "¶", "&")),
            T9SymbolSpec("sym-semi", ";", "…", listOf("…", "⋮", ";")),
            T9SymbolSpec("sym-comma", ",", ".", listOf(".", "…", "·", ",")),
            T9SymbolSpec("sym-lbrack", "[", "{", listOf("{", "<", "«", "[")),
            T9SymbolSpec("sym-space2", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-rbrack", "]", "}", listOf("}", ">", "»", "]"))
        )
    )

    val T9_SYMBOL_PAGES_EN = listOf(
        listOf(
            T9SymbolSpec("sym-at", "@", "©", listOf("©", "®", "™", "@")),
            T9SymbolSpec("sym-hash", "#", "№", listOf("№", "§", "#")),
            T9SymbolSpec("sym-dollar", "\\$", "€", listOf("€", "£", "¥", "₽", "₿")),
            T9SymbolSpec("sym-minus", "-", "—", listOf("—", "–", "_", "-")),
            T9SymbolSpec("sym-plus", "+", "±", listOf("±", "×", "÷", "+")),
            T9SymbolSpec("sym-slash", "/", "\\\\", listOf("\\\\", "|", "~", "/")),
            T9SymbolSpec("sym-lparen", "(", "[", listOf("[", "{", "<", "(")),
            T9SymbolSpec("sym-rparen", ")", "]", listOf("]", "}", ">", ")")),
            T9SymbolSpec("sym-colon", ":", "…", listOf("…", ";", ":")),
            T9SymbolSpec("sym-bang", "!", "*", listOf("*", "¡", "‼", "!")),
            T9SymbolSpec("sym-space", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-qmark", "?", ",", listOf(",", "¿", "⁉", "?"))
        ),
        listOf(
            T9SymbolSpec("sym-star", "*", "•", listOf("•", "★", "×", "*")),
            T9SymbolSpec("sym-dquote", "\\"", "“", listOf("“", "”", "«", "»", "\\"")),
            T9SymbolSpec("sym-squote", "'", "\`", listOf("\`", "‘", "’", "'")),
            T9SymbolSpec("sym-under", "_", "–", listOf("–", "—", "~", "_")),
            T9SymbolSpec("sym-eq", "=", "≈", listOf("≈", "≠", "≤", "≥", "=")),
            T9SymbolSpec("sym-pct", "%", "‰", listOf("‰", "^", "°", "%")),
            T9SymbolSpec("sym-amp", "&", "§", listOf("§", "¶", "&")),
            T9SymbolSpec("sym-semi", ";", "…", listOf("…", "⋮", ";")),
            T9SymbolSpec("sym-comma", ",", ".", listOf(".", "…", "·", ",")),
            T9SymbolSpec("sym-lbrack", "[", "{", listOf("{", "<", "«", "[")),
            T9SymbolSpec("sym-space2", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-rbrack", "]", "}", listOf("}", ">", "»", "]"))
        )
    )

    fun getT9SymbolPages(isRussian: Boolean): List<List<T9SymbolSpec>> =
        if (isRussian) T9_SYMBOL_PAGES_RU else T9_SYMBOL_PAGES_EN

    private val RU_CHAR_TO_T9 = hashMapOf(
        'а' to '2', 'б' to '2', 'в' to '2', 'г' to '2',
        'д' to '3', 'е' to '3', 'ё' to '3', 'ж' to '3', 'з' to '3',
        'и' to '4', 'й' to '4', 'к' to '4', 'л' to '4',
        'м' to '5', 'н' to '5', 'о' to '5', 'п' to '5',
        'р' to '6', 'с' to '6', 'т' to '6', 'у' to '6',
        'ф' to '7', 'х' to '7', 'ц' to '7', 'ч' to '7',
        'ш' to '8', 'щ' to '8', 'ъ' to '8', 'ы' to '8',
        'ь' to '9', 'э' to '9', 'ю' to '9', 'я' to '9'
    )

    private val EN_CHAR_TO_T9 = hashMapOf(
        'a' to '2', 'b' to '2', 'c' to '2',
        'd' to '3', 'e' to '3', 'f' to '3',
        'g' to '4', 'h' to '4', 'i' to '4',
        'j' to '5', 'k' to '5', 'l' to '5',
        'm' to '6', 'n' to '6', 'o' to '6',
        'p' to '7', 'q' to '7', 'r' to '7', 's' to '7',
        't' to '8', 'u' to '8', 'v' to '8',
        'w' to '9', 'x' to '9', 'y' to '9', 'z' to '9'
    )

    fun wordToT9Digits(word: String, isRussian: Boolean): String {
        val map = if (isRussian) RU_CHAR_TO_T9 else EN_CHAR_TO_T9
        val sb = StringBuilder(word.length)
        for (ch in word.lowercase()) {
            val d = map[ch] ?: return ""
            sb.append(d)
        }
        return sb.toString()
    }

    private fun buildKeyCoords(rows: List<List<RawKey>>): HashMap<Char, Pair<Float, Float>> {
        val out = HashMap<Char, Pair<Float, Float>>()
        rows.forEachIndexed { rIdx, row ->
            val offset = if (rIdx == 2) 0.8f else 0f
            row.forEachIndexed { cIdx, spec ->
                if (spec.ch.length == 1) {
                    out[spec.ch[0]] = (cIdx.toFloat() + offset) to rIdx.toFloat()
                }
            }
        }
        return out
    }

    private fun getKeyDistance(a: Char, b: Char, isRussian: Boolean): Float {
        if (a == b) return 0f
        if (a == 'ё' && b == 'е' || a == 'е' && b == 'ё') return 0.1f
        val coords = if (isRussian) keyCoordsRu else keyCoordsEn
        val pa = coords[a] ?: return 2.5f
        val pb = coords[b] ?: return 2.5f
        val dx = pa.first - pb.first
        val dy = pa.second - pb.second
        return sqrt(dx * dx + dy * dy)
    }

    private fun computeWordMask(word: String): Int {
        var mask = 0
        for (i in 0 until word.length) {
            mask = mask or (1 shl (word[i].code and 31))
        }
        return mask
    }

    private fun appendIntArray(existing: IntArray?, value: Int, maxCap: Int): IntArray {
        if (existing == null) return intArrayOf(value)
        if (existing.size >= maxCap) return existing
        for (v in existing) if (v == value) return existing
        return existing + value
    }

    private fun buildLexiconIndex(words: List<String>, isRussian: Boolean): LexiconIndex {
        val set = HashSet<String>(words.size * 2)
        val masks = IntArray(words.size)
        val buckets = HashMap<Char, MutableList<String>>(48)
        val wordFreq = HashMap<String, Int>(words.size * 2)

        val estCharNodes = max(64, words.size * 4)
        var cChars = CharArray(estCharNodes)
        var cFirst = IntArray(estCharNodes) { -1 }
        var cNext = IntArray(estCharNodes) { -1 }
        var cWordIdx = IntArray(estCharNodes) { -1 }
        val cTopWords = ArrayList<IntArray?>(estCharNodes)
        cTopWords.add(null)
        var cCount = 1

        fun ensureCharCap(needed: Int) {
            if (needed < cChars.size) return
            val nextCap = cChars.size * 2
            cChars = cChars.copyOf(nextCap)
            val oldFirst = cFirst
            cFirst = IntArray(nextCap) { -1 }
            oldFirst.copyInto(cFirst)
            val oldNext = cNext
            cNext = IntArray(nextCap) { -1 }
            oldNext.copyInto(cNext)
            val oldWi = cWordIdx
            cWordIdx = IntArray(nextCap) { -1 }
            oldWi.copyInto(cWordIdx)
        }

        val estT9Nodes = max(64, words.size * 3)
        var t9Ch = IntArray(estT9Nodes * 8) { -1 }
        val t9TopWords = ArrayList<IntArray?>(estT9Nodes)
        t9TopWords.add(null)
        var t9Count = 1
        val t9ExactLists = HashMap<String, ArrayList<Int>>(words.size)

        fun ensureT9Cap(needed: Int) {
            val required = needed * 8
            if (required <= t9Ch.size) return
            val old = t9Ch
            t9Ch = IntArray(t9Ch.size * 2) { -1 }
            old.copyInto(t9Ch)
        }

        val t9Map = if (isRussian) RU_CHAR_TO_T9 else EN_CHAR_TO_T9

        for (i in words.indices) {
            val w = words[i]
            set.add(w)
            wordFreq[w] = i
            masks[i] = computeWordMask(w)
            if (w.isNotEmpty()) {
                buckets.getOrPut(w[0]) { mutableListOf() }.add(w)
            }

            // Insert into LCRS Character Trie
            var cNode = 0
            for (k in 0 until w.length) {
                val ch = w[k]
                var child = cFirst[cNode]
                while (child != -1 && cChars[child] != ch) {
                    child = cNext[child]
                }
                if (child == -1) {
                    ensureCharCap(cCount + 1)
                    child = cCount++
                    cChars[child] = ch
                    cNext[child] = cFirst[cNode]
                    cFirst[cNode] = child
                    cTopWords.add(null)
                }
                cNode = child
                cTopWords[cNode] = appendIntArray(cTopWords[cNode], i, 5)
            }
            if (cWordIdx[cNode] == -1) cWordIdx[cNode] = i

            // Insert into 8-way T9 Digit Trie (max depth 14)
            var validT9 = true
            val dBuilder = StringBuilder(w.length)
            for (k in 0 until w.length) {
                val d = t9Map[w[k]]
                if (d == null) {
                    validT9 = false
                    break
                }
                dBuilder.append(d)
            }
            if (validT9 && dBuilder.isNotEmpty()) {
                val digits = dBuilder.toString()
                t9ExactLists.getOrPut(digits) { ArrayList(2) }.add(i)
                var dNode = 0
                val maxDepth = min(14, digits.length)
                for (k in 0 until maxDepth) {
                    val slot = digits[k] - '2'
                    if (slot !in 0..7) break
                    val base = dNode * 8
                    var nextNode = t9Ch[base + slot]
                    if (nextNode == -1) {
                        ensureT9Cap(t9Count + 1)
                        nextNode = t9Count++
                        t9Ch[base + slot] = nextNode
                        t9TopWords.add(null)
                    }
                    dNode = nextNode
                    t9TopWords[dNode] = appendIntArray(t9TopWords[dNode], i, 6)
                }
            }
        }

        val t9Exact = HashMap<String, IntArray>(t9ExactLists.size * 2)
        for ((k, list) in t9ExactLists) {
            t9Exact[k] = list.toIntArray()
        }

        val emptyArr = IntArray(0)
        val topWordArrays = Array(cCount) { idx -> cTopWords[idx] ?: emptyArr }
        val t9TopArrays = Array(t9Count) { idx -> t9TopWords[idx] ?: emptyArr }

        @Suppress("UNCHECKED_CAST")
        return LexiconIndex(
            words = words,
            wordSet = set,
            masks = masks,
            byFirstChar = buckets as HashMap<Char, List<String>>,
            wordFreq = wordFreq,
            trieChars = cChars.copyOf(cCount),
            trieFirstChild = cFirst.copyOf(cCount),
            trieNextSibling = cNext.copyOf(cCount),
            trieWordIdx = cWordIdx.copyOf(cCount),
            trieTopWords = topWordArrays,
            t9Exact = t9Exact,
            t9Children = t9Ch.copyOf(t9Count * 8),
            t9BestWords = t9TopArrays
        )
    }

    private val coreRuIndex by lazy { buildLexiconIndex(CORE_RU_LEXICON, isRussian = true) }
    private val coreEnIndex by lazy { buildLexiconIndex(CORE_EN_LEXICON, isRussian = false) }

    @Volatile
    private var activeRuIndex: LexiconIndex = coreRuIndex

    @Volatile
    private var activeEnIndex: LexiconIndex = coreEnIndex

    private val assetsLoaded = AtomicBoolean(false)
    private val assetsLoading = AtomicBoolean(false)

    private fun loadAssetWordList(context: Context, assetName: String, coreFallback: List<String>): List<String> {
        val merged = LinkedHashSet<String>(coreFallback.size + 16000)
        for (w in coreFallback) merged.add(w)
        context.assets.open(assetName).bufferedReader(Charsets.UTF_8).useLines { lines ->
            lines.forEach { raw ->
                val clean = raw.trim().lowercase()
                if (clean.length >= 2) merged.add(clean)
            }
        }
        return merged.toList()
    }

    fun loadAssetDictionaries(context: Context): Boolean {
        if (assetsLoaded.get()) return false
        if (!assetsLoading.compareAndSet(false, true)) return false
        return try {
            val ruWords = loadAssetWordList(context, "dict_ru.txt", CORE_RU_LEXICON)
            val enWords = loadAssetWordList(context, "dict_en.txt", CORE_EN_LEXICON)
            activeRuIndex = buildLexiconIndex(ruWords, isRussian = true)
            activeEnIndex = buildLexiconIndex(enWords, isRussian = false)
            assetsLoaded.set(true)
            true
        } catch (_: Exception) {
            assetsLoading.set(false)
            false
        }
    }

    fun dictionaryStats(): Pair<Int, Int> = activeRuIndex.words.size to activeEnIndex.words.size

    @Volatile
    private var activeRuExternalStore: ExternalWordStore? = null

    @Volatile
    private var activeEnExternalStore: ExternalWordStore? = null

    fun setExternalWordStore(isRussian: Boolean, store: ExternalWordStore?) {
        if (isRussian) activeRuExternalStore = store else activeEnExternalStore = store
    }

    fun getExternalWordStore(isRussian: Boolean): ExternalWordStore? =
        if (isRussian) activeRuExternalStore else activeEnExternalStore

    fun externalWordStoreStats(): Pair<Int, Int> =
        (activeRuExternalStore?.size ?: 0) to (activeEnExternalStore?.size ?: 0)

    private val RU_BIGRAMS = mapOf(
${formatKotlinBigramMap(RU_BIGRAMS)}
    )

    private val EN_BIGRAMS = mapOf(
${formatKotlinBigramMap(EN_BIGRAMS)}
    )

    private val RU_TYPOS = mapOf(
${formatKotlinStringMap(RU_TYPOS)}
    )

    private val EN_TYPOS = mapOf(
${formatKotlinStringMap(EN_TYPOS)}
    )

    private val EMOJI_KEYWORDS = mapOf(
        "привет" to listOf("👋", "😊"),
        "здравствуйте" to listOf("👋", "🤝"),
        "спасибо" to listOf("🙏", "❤️"),
        "отлично" to listOf("🔥", "🎉"),
        "супер" to listOf("🚀", "🔥"),
        "круто" to listOf("😎", "🔥"),
        "кофе" to listOf("☕", "🥐"),
        "созвон" to listOf("📞", "📅"),
        "встреча" to listOf("🤝", "📅"),
        "договорились" to listOf("🤝", "✅"),
        "готово" to listOf("✅", "💪"),
        "люблю" to listOf("❤️", "🥰"),
        "утро" to listOf("☀️", "☕"),
        "hello" to listOf("👋", "😊"),
        "thanks" to listOf("🙏", "😊"),
        "awesome" to listOf("🔥", "🚀"),
        "coffee" to listOf("☕", "✨"),
        "meeting" to listOf("📅", "🤝"),
        "love" to listOf("❤️", "🥰")
    )

    val EMOJI_QUICK_TAGS = listOf(
${formatKotlinStringList([...EMOJI_QUICK_SEARCH_TAGS], 8)}
    )

    private val EMOJI_SEARCH_KEYWORDS = mapOf(
${formatKotlinStringMap(EMOJI_SEARCH_KEYWORDS, 2)}
    )

    fun searchEmojis(
        query: String,
        recentEmojis: List<String> = DEFAULT_POPULAR_EMOJIS,
        limit: Int = 64
    ): List<String> {
        val clean = query.trim().lowercase()
        if (clean.isEmpty()) {
            return (recentEmojis + DEFAULT_POPULAR_EMOJIS).distinct().take(limit)
        }
        val terms = clean.split(Regex("\\\\s+")).filter { it.isNotEmpty() }
        val recentRank = HashMap<String, Int>()
        recentEmojis.forEachIndexed { idx, em -> recentRank.putIfAbsent(em, idx) }

        val seen = HashSet<String>()
        data class Scored(val emoji: String, val score: Int, val order: Int)
        val scored = mutableListOf<Scored>()
        var order = 0

        for (cat in EMOJI_CATEGORIES) {
            if (cat.id == "popular") continue
            val catLower = cat.label.lowercase()
            for (emoji in cat.items) {
                if (!seen.add(emoji)) continue
                val kwRaw = EMOJI_SEARCH_KEYWORDS[emoji].orEmpty().lowercase()
                val kwWords = if (kwRaw.isNotEmpty()) kwRaw.split(' ') else emptyList()

                var matchedAll = true
                var totalScore = 0
                for (term in terms) {
                    if (emoji == term) {
                        totalScore += 120
                        continue
                    }
                    val exactWord = kwWords.any { it == term }
                    val prefixWord = !exactWord && kwWords.any { it.startsWith(term) }
                    val kwSub = !exactWord && !prefixWord && kwRaw.contains(term)
                    val catSub = !exactWord && !prefixWord && !kwSub && catLower.contains(term)
                    when {
                        exactWord -> totalScore += 100
                        prefixWord -> totalScore += 70
                        kwSub -> totalScore += 40
                        catSub -> totalScore += 12
                        else -> {
                            matchedAll = false
                            break
                        }
                    }
                }
                if (matchedAll) {
                    val recIdx = recentRank[emoji]
                    val boost = if (recIdx != null) max(1, 20 - recIdx) else 0
                    scored.add(Scored(emoji, totalScore + boost, order))
                }
                order++
            }
        }
        scored.sortWith(compareByDescending<Scored> { it.score }.thenBy { it.order })
        return scored.take(limit).map { it.emoji }
    }

    private val EN_TO_RU = mapOf(
        'q' to 'й', 'w' to 'ц', 'e' to 'у', 'r' to 'к', 't' to 'е', 'y' to 'н', 'u' to 'г',
        'i' to 'ш', 'o' to 'щ', 'p' to 'з', '[' to 'х', ']' to 'ъ',
        'a' to 'ф', 's' to 'ы', 'd' to 'в', 'f' to 'а', 'g' to 'п', 'h' to 'р', 'j' to 'о',
        'k' to 'л', 'l' to 'д', ';' to 'ж', '\\'' to 'э',
        'z' to 'я', 'x' to 'ч', 'c' to 'с', 'v' to 'м', 'b' to 'и', 'n' to 'т', 'm' to 'ь',
        ',' to 'б', '.' to 'ю'
    )
    private val RU_TO_EN = EN_TO_RU.entries.associate { (k, v) -> v to k }

    private data class RawKey(val ch: String, val alt: String? = null, val popup: List<String> = emptyList())

    private val RU_ROWS = listOf(
        listOf(
            RawKey("й", "1", listOf("1")),
            RawKey("ц", "2", listOf("2")),
            RawKey("у", "3", listOf("3")),
            RawKey("к", "4", listOf("4")),
            RawKey("е", "5", listOf("ё", "5")),
            RawKey("н", "6", listOf("6")),
            RawKey("г", "7", listOf("7")),
            RawKey("ш", "8", listOf("8")),
            RawKey("щ", "9", listOf("9")),
            RawKey("з", "0", listOf("0")),
            RawKey("х", "ъ", listOf("ъ", "[", "]"))
        ),
        listOf(
            RawKey("ф", "@", listOf("@")),
            RawKey("ы", "#", listOf("#", "№")),
            RawKey("в", "₽", listOf("₽", "\\$", "€", "£")),
            RawKey("а", "%", listOf("%", "‰")),
            RawKey("п", "&", listOf("&", "§")),
            RawKey("р", "-", listOf("-", "—", "–", "_")),
            RawKey("о", "+", listOf("+", "±")),
            RawKey("л", "(", listOf("(", "[", "{", "<")),
            RawKey("д", ")", listOf(")", "]", "}", ">")),
            RawKey("ж", "ё", listOf("ё", ";", ":")),
            RawKey("э", "\\"", listOf("\\"", "'", "«", "»"))
        ),
        listOf(
            RawKey("я", "*", listOf("*", "•")),
            RawKey("ч", ":", listOf(":")),
            RawKey("с", ";", listOf(";")),
            RawKey("м", "!", listOf("!", "¡")),
            RawKey("и", "?", listOf("?", "¿")),
            RawKey("т", "/", listOf("/", "\\\\", "|")),
            RawKey("ь", ",", listOf("ъ", ",")),
            RawKey("б", ".", listOf(".", "…")),
            RawKey("ю", "—", listOf("—", "–", "-", "…"))
        )
    )

    private val EN_ROWS = listOf(
        listOf(
            RawKey("q", "1", listOf("1")),
            RawKey("w", "2", listOf("2")),
            RawKey("e", "3", listOf("3", "é", "è", "ê", "ë")),
            RawKey("r", "4", listOf("4")),
            RawKey("t", "5", listOf("5")),
            RawKey("y", "6", listOf("6", "ÿ")),
            RawKey("u", "7", listOf("7", "ú", "ù", "û", "ü")),
            RawKey("i", "8", listOf("8", "í", "ì", "î", "ï")),
            RawKey("o", "9", listOf("9", "ó", "ò", "ô", "ö", "ø")),
            RawKey("p", "0", listOf("0"))
        ),
        listOf(
            RawKey("a", "@", listOf("@", "á", "à", "â", "ä", "æ")),
            RawKey("s", "#", listOf("#", "ß", "§")),
            RawKey("d", "\\$", listOf("\\$", "₽", "€", "£")),
            RawKey("f", "%", listOf("%", "‰")),
            RawKey("g", "&", listOf("&")),
            RawKey("h", "-", listOf("-", "—", "–", "_")),
            RawKey("j", "+", listOf("+", "±")),
            RawKey("k", "(", listOf("(", "[", "{", "<")),
            RawKey("l", ")", listOf(")", "]", "}", ">"))
        ),
        listOf(
            RawKey("z", "*", listOf("*", "•")),
            RawKey("x", "\\"", listOf("\\"", "«", "»")),
            RawKey("c", "'", listOf("'", "ç", "\`")),
            RawKey("v", ":", listOf(":")),
            RawKey("b", ";", listOf(";")),
            RawKey("n", "!", listOf("!", "ñ")),
            RawKey("m", "?", listOf("?", "¿"))
        )
    )

    private val keyCoordsRu by lazy { buildKeyCoords(RU_ROWS) }
    private val keyCoordsEn by lazy { buildKeyCoords(EN_ROWS) }

    private val SYM_NUM_ROW = listOf(
        RawKey("1", popup = listOf("¹", "½", "⅓", "¼")),
        RawKey("2", popup = listOf("²", "⅔")),
        RawKey("3", popup = listOf("³", "¾")),
        RawKey("4", popup = listOf("⁴")),
        RawKey("5", popup = listOf("⁵")),
        RawKey("6", popup = listOf("⁶")),
        RawKey("7", popup = listOf("⁷")),
        RawKey("8", popup = listOf("⁸")),
        RawKey("9", popup = listOf("⁹")),
        RawKey("0", popup = listOf("°", "∅"))
    )

    private val SYM_EXTRA_ROW_RU = listOf(
        RawKey("—", popup = listOf("–", "-", "―", "…")),
        RawKey("_", popup = listOf("-", "–", "—")),
        RawKey("%", popup = listOf("‰", "‱")),
        RawKey("&", popup = listOf("§", "¶", "№")),
        RawKey("№", popup = listOf("§", "¶")),
        RawKey("\\$", popup = listOf("₽", "€", "£", "¥", "₿")),
        RawKey("€", popup = listOf("₽", "\\$", "£", "¥", "₿")),
        RawKey("£", popup = listOf("₽", "\\$", "€", "¥", "₿")),
        RawKey("°", popup = listOf("℃", "℉", "′", "″")),
        RawKey("…", popup = listOf("·", "•", ":"))
    )

    private val SYM_EXTRA_ROW_EN = listOf(
        RawKey("—", popup = listOf("–", "-", "―", "…")),
        RawKey("_", popup = listOf("-", "–", "—")),
        RawKey("%", popup = listOf("‰", "‱")),
        RawKey("&", popup = listOf("§", "¶")),
        RawKey("€", popup = listOf("\\$", "£", "¥", "₽", "₿")),
        RawKey("£", popup = listOf("\\$", "€", "¥", "₽", "₿")),
        RawKey("¥", popup = listOf("\\$", "€", "£", "₽", "₿")),
        RawKey("₽", popup = listOf("\\$", "€", "£", "¥", "₿")),
        RawKey("°", popup = listOf("℃", "℉", "′", "″")),
        RawKey("…", popup = listOf("·", "•", ":"))
    )

    private fun buildSymbolsPage1Rows(isRussian: Boolean): List<List<RawKey>> = listOf(
        listOf(
            RawKey("=", popup = listOf("≈", "≠", "≤", "≥", "∞")),
            RawKey("-", popup = listOf("—", "–", "•", "_")),
            RawKey("+", popup = listOf("±", "×", "÷")),
            RawKey("*", popup = listOf("•", "×", "÷")),
            RawKey("/", popup = listOf("\\\\", "|", "÷")),
            RawKey(":", popup = listOf("…", "∷")),
            RawKey(";", popup = listOf("⋮")),
            RawKey("'", popup = listOf("\`", "‘", "’", "′")),
            RawKey("\\"", popup = listOf("«", "»", "„", "“", "”"))
        ),
        listOf(
            RawKey("#", popup = listOf("№", "§", "¶")),
            RawKey("(", popup = listOf("[", "{", "<", "«")),
            RawKey(")", popup = listOf("]", "}", ">", "»")),
            RawKey("?", popup = listOf("¿", "⁉")),
            RawKey("!", popup = listOf("¡", "‼", "⁉")),
            RawKey("@", popup = listOf("©", "®", "™")),
            if (isRussian) RawKey("₽", popup = listOf("\\$", "€", "£", "¥", "₿"))
            else RawKey("\\$", popup = listOf("₽", "€", "£", "¥", "₿"))
        )
    )

    private fun buildSymbolsPage2Rows(isRussian: Boolean): List<List<RawKey>> = listOf(
        listOf(
            RawKey("~", popup = listOf("≈", "∼")),
            RawKey("\`", popup = listOf("‘", "’", "'")),
            RawKey("{", popup = listOf("(", "[", "<")),
            RawKey("}", popup = listOf(")", "]", ">")),
            RawKey("[", popup = listOf("(", "{", "<")),
            RawKey("]", popup = listOf(")", "}", ">")),
            RawKey("<", popup = listOf("≤", "«", "{")),
            RawKey(">", popup = listOf("≥", "»", "}")),
            RawKey("^", popup = listOf("↑", "↓", "←", "→")),
            RawKey("%", popup = listOf("‰", "‱"))
        ),
        listOf(
            RawKey("_", popup = listOf("-", "–", "—")),
            RawKey("÷", popup = listOf("×", "/")),
            RawKey("±", popup = listOf("+", "-", "≈", "≠")),
            RawKey("·", popup = listOf("•", "∙", "°", "…")),
            RawKey("\\\\", popup = listOf("/", "|")),
            RawKey("|", popup = listOf("¦", "\\\\", "/")),
            RawKey("&", popup = listOf("§", "¶", "№")),
            RawKey("“", popup = listOf("«", "„", "\\"")),
            RawKey("”", popup = listOf("»", "″", "\\""))
        ),
        listOf(
            RawKey("«", popup = listOf("“", "„", "<")),
            RawKey("»", popup = listOf("”", "″", ">")),
            RawKey("™", popup = listOf("©", "®", "℠")),
            RawKey("¿", popup = listOf("?", "⁉")),
            RawKey("¡", popup = listOf("!", "‼")),
            RawKey("¦", popup = listOf("|", "§", "¶")),
            if (isRussian) RawKey("₽", popup = listOf("€", "£", "¥", "₹", "₿"))
            else RawKey("€", popup = listOf("\\$", "£", "¥", "₽", "₿"))
        )
    )

    private val COMMA_POPUP_RU = listOf("!", "?", ";", ":", "…", "«", "»")
    private val COMMA_POPUP_EN = listOf("!", "?", ";", ":", "…", "\\"", "'")
    private val PERIOD_POPUP_RU = listOf("!", "?", ",", ":", ";", "…", "—")
    private val PERIOD_POPUP_EN = listOf("!", "?", ",", ":", ";", "…", "-")

`;
