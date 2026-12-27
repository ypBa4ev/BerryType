package dev.berrytype.ime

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
        "привет", "как", "дела", "что", "это", "всё", "все", "хорошо",
        "отлично", "супер", "да", "нет", "спасибо", "пожалуйста", "конечно", "может",
        "быть", "сейчас", "потом", "сегодня", "завтра", "вчера", "утром", "вечером",
        "днём", "ночью", "скоро", "уже", "пока", "приветствую", "здравствуйте", "доброе",
        "утро", "добрый", "день", "вечер", "ночи", "спокойной", "удачи", "успехов",
        "обнимаю", "целую", "скучаю", "люблю", "нравится", "понял", "поняла", "договорились",
        "согласен", "согласна", "готов", "готово", "готова", "давай", "давайте", "можно",
        "нужно", "надо", "хочу", "хочется", "думаю", "знаю", "вижу", "буду",
        "будем", "будет", "будут", "будешь", "могу", "можем", "можешь", "смогу",
        "сможем", "я", "ты", "он", "она", "оно", "мы", "вы",
        "они", "меня", "мне", "мной", "тебя", "тебе", "тобой", "его",
        "ему", "ним", "её", "ей", "ней", "нас", "нам", "нами",
        "вас", "вам", "вами", "их", "им", "ними", "себя", "себе",
        "собой", "мой", "моя", "моё", "мои", "твой", "твоя", "твоё",
        "твои", "наш", "наша", "наше", "наши", "ваш", "ваша", "ваше",
        "ваши", "свой", "своя", "своё", "свои", "этот", "эта", "эти",
        "этого", "этом", "тот", "та", "то", "те", "того", "том",
        "такой", "такая", "такое", "такие", "какой", "какая", "какое", "какие",
        "который", "которая", "которое", "которые", "каждый", "любой", "другой", "сам",
        "сама", "сами", "весь", "вся", "всех", "всем", "кто", "кого",
        "кому", "чего", "чему", "чем", "где", "куда", "откуда", "когда",
        "почему", "зачем", "сколько", "насколько", "отчего", "на", "в", "во",
        "к", "ко", "с", "со", "у", "о", "об", "от",
        "до", "по", "за", "из", "под", "над", "при", "про",
        "без", "для", "через", "после", "перед", "между", "около", "возле",
        "вокруг", "вместо", "кроме", "среди", "против", "ради", "благодаря", "вопреки",
        "и", "а", "но", "или", "либо", "чтобы", "потому", "поэтому",
        "если", "хотя", "пусть", "лишь", "только", "ещё", "даже", "ведь",
        "же", "ли", "бы", "не", "ни", "очень", "совсем", "почти",
        "просто", "прямо", "именно", "точно", "действительно", "наверное", "возможно", "вероятно",
        "кажется", "похоже", "кстати", "вообще", "короче", "ладно", "окей", "ок",
        "ага", "угу", "ну", "вот", "тут", "здесь", "там", "туда",
        "сюда", "есть", "было", "была", "были", "стать", "стал", "стала",
        "стали", "станет", "делать", "делаю", "делаешь", "делает", "делаем", "делают",
        "сделать", "сделал", "сделала", "сделали", "сделаю", "сделаем", "сделает", "сделай",
        "сделайте", "сказать", "сказал", "сказала", "сказали", "скажу", "скажи", "скажите",
        "говорить", "говорю", "говорит", "говорим", "говорил", "поговорим", "поговорить", "писать",
        "пишу", "пишет", "пишем", "писал", "написать", "написал", "написала", "напишу",
        "напиши", "напишите", "ответить", "отвечу", "ответил", "ответила", "ответь", "отвечать",
        "читать", "читаю", "читает", "читал", "прочитать", "прочитал", "прочитаю", "прочти",
        "смотреть", "смотрю", "смотрит", "смотрел", "посмотреть", "посмотрел", "посмотрю", "посмотри",
        "видеть", "видит", "видел", "увидеть", "увидимся", "увижу", "увидел", "слышать",
        "слышу", "слышно", "слышал", "услышать", "слушать", "слушаю", "слушай", "понимать",
        "понимаю", "понимает", "понимаешь", "понять", "понятно", "пойму", "знать", "знаешь",
        "знает", "знаем", "знал", "узнать", "узнаю", "узнал", "узнай", "думать",
        "думаешь", "думает", "думал", "подумать", "подумаю", "подумал", "хотеть", "хочешь",
        "хочет", "хотим", "хотел", "хотела", "захотеть", "любить", "любит", "понравилось",
        "понравится", "идти", "иду", "идёт", "идём", "шёл", "пойти", "пойду",
        "пойдём", "пошли", "прийти", "приду", "придёт", "придём", "пришёл", "пришла",
        "пришли", "уйти", "ушёл", "ушла", "выйти", "вышел", "вышла", "выйду",
        "зайти", "зайду", "зашёл", "подойти", "подойду", "ехать", "еду", "едет",
        "едем", "ехал", "поехать", "поеду", "поедем", "поехал", "приехать", "приеду",
        "приехал", "приехала", "доехать", "доехал", "уехать", "уехал", "лететь", "лечу",
        "вылетать", "прилетел", "прилетела", "опаздываю", "опоздаю", "успею", "успел", "ждать",
        "жду", "ждёт", "ждём", "ждал", "подождать", "подожди", "подождите", "дождаться",
        "работать", "работаю", "работает", "работаем", "работал", "поработать", "заработать", "отдыхать",
        "отдыхаю", "отдохнуть", "отдохни", "спать", "сплю", "спит", "поспать", "проснуться",
        "кушать", "ем", "поесть", "пообедать", "поужинать", "завтракать", "пить", "пью",
        "выпить", "звонить", "звоню", "звонит", "звонил", "позвонить", "позвоню", "позвони",
        "позвонил", "перезвонить", "перезвоню", "перезвони", "созвониться", "созвонимся", "набрать", "наберу",
        "набери", "отправить", "отправлю", "отправил", "отправила", "отправь", "отправляю", "прислать",
        "пришлю", "прислал", "прислала", "получить", "получил", "получила", "получу", "получилось",
        "проверить", "проверю", "проверил", "проверила", "проверь", "проверьте", "проверяю", "исправить",
        "исправлю", "исправил", "исправь", "починить", "починил", "настроить", "настроил", "добавить",
        "добавлю", "добавил", "добавь", "удалить", "удалил", "удали", "убрать", "убрал",
        "изменить", "изменил", "измени", "обновить", "обновил", "обнови", "установить", "установил",
        "скачать", "скачал", "скачай", "загрузить", "загрузил", "сохранить", "сохранил", "сохрани",
        "открыть", "открою", "открыл", "открой", "закрыть", "закрою", "закрыл", "закрой",
        "найти", "нашёл", "нашла", "найду", "найди", "искать", "ищу", "поискать",
        "выбрать", "выбрал", "купить", "куплю", "купил", "купила", "купи", "покупать",
        "заказать", "заказал", "закажу", "оплатить", "оплатил", "оплачу", "перевести", "перевёл",
        "переведу", "скинуть", "скину", "скинул", "скинь", "взять", "возьму", "взял",
        "взяла", "возьми", "забрать", "заберу", "забрал", "забери", "дать", "дам",
        "дал", "дала", "дай", "дайте", "отдать", "отдам", "отдал", "передать",
        "передам", "принести", "принесу", "принёс", "помочь", "помогу", "помоги", "помогите",
        "помог", "попросить", "прошу", "попробую", "попробуй", "пробовать", "решить", "решил",
        "решим", "решу", "договориться", "обещаю", "обещал", "забыть", "забыл", "забыла",
        "незабуду", "помнить", "помню", "напомнить", "напомни", "напомню", "показать", "покажу",
        "показал", "покажи", "рассказать", "расскажу", "рассказал", "расскажи", "объяснить", "объясню",
        "объясни", "спросить", "спрошу", "спросил", "спроси", "уточнить", "уточню", "уточнил",
        "уточни", "согласовать", "подтвердить", "подтверждаю", "продолжить", "продолжаем", "начать", "начали",
        "начну", "начнём", "закончить", "закончил", "закончу", "остаться", "остался", "осталось",
        "хватит", "хватает", "достаточно", "получать", "выглядеть", "выглядит", "звучит", "чувствую",
        "чувствуется", "переживать", "волноваться", "радоваться", "рад", "рада", "время", "час",
        "часа", "часов", "минута", "минуту", "минуты", "минут", "секунда", "секунду",
        "секунд", "полчаса", "четверть", "ночь", "обед", "полдень", "полночь", "послезавтра",
        "позавчера", "неделя", "неделю", "недели", "месяц", "месяца", "год", "года",
        "лет", "дата", "срок", "дедлайн", "график", "расписание", "понедельник", "вторник",
        "среда", "среду", "четверг", "пятница", "пятницу", "суббота", "субботу", "воскресенье",
        "январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август",
        "сентябрь", "октябрь", "ноябрь", "декабрь", "раньше", "позже", "вовремя", "заранее",
        "недавно", "давно", "всегда", "иногда", "часто", "редко", "никогда", "постоянно",
        "периодически", "срочно", "быстро", "медленно", "мгновенно", "сразу", "сначала", "наконец",
        "работа", "работу", "работе", "офис", "офисе", "команда", "команду", "коллега",
        "коллеги", "руководитель", "менеджер", "дизайнер", "разработчик", "программист", "клиент", "заказчик",
        "партнёр", "проект", "проекта", "проекту", "задача", "задачу", "задачи", "таск",
        "тикет", "баг", "фикс", "встреча", "встречу", "встречи", "созвон", "созвоне",
        "митинг", "презентация", "демо", "стендап", "релиз", "версия", "обновление", "сборка",
        "тест", "тестирование", "проверка", "ревью", "коммит", "дизайн", "макет", "макеты",
        "интерфейс", "экран", "кнопка", "панель", "меню", "настройки", "клавиатура", "клавиша",
        "клавиши", "пробел", "свайп", "жест", "словарь", "подсказка", "подсказки", "автокоррект",
        "символ", "символы", "буква", "буквы", "слово", "слова", "текст", "фраза",
        "фразы", "сообщение", "сообщения", "письмо", "письма", "почта", "почту", "почте",
        "чат", "чате", "канал", "группа", "звонок", "ответ", "вопрос", "комментарий",
        "замечание", "правка", "правки", "идея", "план", "планы", "список", "таблица",
        "отчёт", "документ", "договор", "счёт", "акт", "презентацию", "ссылка", "ссылку",
        "файл", "файлы", "папка", "архив", "скриншот", "фото", "картинка", "видео",
        "аудио", "номер", "адрес", "логин", "пароль", "доступ", "ключ", "токен",
        "аккаунт", "профиль", "сервис", "сайт", "приложение", "программа", "система", "платформа",
        "база", "данные", "сервер", "сеть", "телефон", "смартфон", "андроид", "ноутбук",
        "компьютер", "планшет", "наушники", "зарядка", "батарея", "камера", "память", "интернет",
        "связь", "сигнал", "вайфай", "блютуз", "уведомление", "буфер", "обмена", "дом",
        "дома", "домой", "квартира", "комната", "кухня", "дверь", "ключи", "окно",
        "город", "улица", "район", "центр", "метро", "остановка", "автобус", "поезд",
        "самолёт", "рейс", "такси", "машина", "дорога", "пробки", "пробка", "парковка",
        "карта", "маршрут", "навигатор", "аэропорт", "вокзал", "отель", "гостиница", "отпуск",
        "поездка", "командировка", "билет", "билеты", "магазин", "рынок", "аптека", "больница",
        "поликлиника", "банк", "школа", "университет", "кафе", "ресторан", "бар", "кофейня",
        "столик", "заказ", "доставка", "курьер", "кофе", "чай", "вода", "сок",
        "молоко", "завтрак", "ужин", "еда", "продукты", "хлеб", "сыр", "мясо",
        "рыба", "курица", "салат", "суп", "паста", "пицца", "суши", "десерт",
        "деньги", "оплата", "перевод", "цена", "стоимость", "скидка", "чек", "рубль",
        "рублей", "тысяч", "человек", "люди", "друг", "друзья", "подруга", "семья",
        "родители", "мама", "папа", "брат", "сестра", "муж", "жена", "сын",
        "дочь", "ребёнок", "дети", "имя", "фамилия", "контакт", "контакты", "хороший",
        "хорошая", "хорошее", "хорошие", "отличный", "отличная", "прекрасный", "замечательный", "плохой",
        "плохая", "нормальный", "нормальная", "нормально", "обычный", "интересный", "важный", "важная",
        "важное", "важные", "нужный", "нужная", "срочный", "быстрый", "удобный", "удобно",
        "простой", "сложный", "сложно", "лёгкий", "легко", "трудный", "трудно", "понятный",
        "полезный", "красивый", "красивая", "красиво", "чистый", "свежий", "новый", "новая",
        "новое", "новые", "старый", "старая", "первый", "второй", "третий", "последний",
        "следующий", "прошлый", "будущий", "большой", "маленький", "огромный", "длинный", "короткий",
        "высокий", "низкий", "главный", "больше", "меньше", "лучше", "хуже", "сильнее",
        "быстрее", "точнее", "проще", "ближе", "дальше", "круто", "классно", "кайф",
        "огонь", "здорово", "приятно", "жалко", "жаль", "странно", "уверен", "уверена",
        "занят", "занята", "свободен", "свободна", "устал", "устала", "здоров", "болею",
        "извини", "извините", "прости", "простите", "ничего", "страшного", "бывает", "погода",
        "дождь", "снег", "ветер", "солнце", "тепло", "жарко", "холодно", "прохладно",
        "пасмурно", "праздник", "подарок", "поздравляю", "рождения", "здоровья", "счастья", "благодарю",
        "ценю", "внимание", "поддержка", "результат", "качество", "уровень", "опыт", "пример",
        "вариант", "детали", "причина", "цель", "смысл", "итог", "итого", "случай",
        "момент", "ситуация", "проблема", "решение", "помощь", "совет", "мнение", "выбор",
        "разница", "часть", "место", "сторона", "порядок", "порядке", "финал", "финале",
        "старт", "процесс", "режим", "статус", "формат", "размер", "цвет", "тема",
        "тему", "звук", "громкость", "вибрация", "шрифт", "высота", "раскладка", "язык",
        "русский", "английский", "эмодзи", "смайлик", "смайлики", "голосовой", "редактор", "копировать",
        "вставить", "вырезать", "цифры", "знаки", "точка", "запятая", "процент", "минус",
        "плюс", "единица", "половина", "треть", "юмор", "шутка", "серьёзно", "правда",
        "честно", "факт", "верно", "ошибка", "исправление", "целом", "крайнем", "крайне",
        "максимально", "минимально", "полностью", "частично", "вместе", "отдельно", "рядом", "далеко",
        "близко", "внутри", "снаружи", "наверху", "внизу", "слева", "справа", "вперёд",
        "назад", "успеем", "успеть", "успели", "договоримся", "согласуем", "реализуем", "запустим",
        "выкатим", "поправим", "проверим", "допишем", "оттестируем", "поделимся", "обсудим", "встретимся",
        "спишемся", "микроволновка", "холодильник", "стиральная", "кондиционер", "пылесос", "достопримечательность", "согласование",
        "мессенджер", "телеграм", "нейросеть", "госуслуги", "самокат", "каршеринг", "кэшбэк", "повербанк",
        "роутер", "чатбот", "онлайн", "офлайн", "аккумулятор", "супермаркет", "перезагрузка", "подписка",
        "рекомендация"
    )

    private val CORE_EN_LEXICON = listOf(
        "the", "and", "for", "that", "this", "with", "from", "they",
        "them", "then", "hello", "hey", "hi", "there", "how", "are",
        "you", "doing", "good", "great", "thanks", "thank", "please", "sure",
        "yes", "yeah", "yep", "nope", "no", "maybe", "today", "tomorrow",
        "yesterday", "tonight", "morning", "afternoon", "evening", "night", "soon", "now",
        "later", "already", "yet", "still", "just", "only", "even", "also",
        "too", "very", "really", "quite", "pretty", "almost", "nearly", "always",
        "often", "sometimes", "rarely", "never", "usually", "actually", "probably", "definitely",
        "certainly", "basically", "honestly", "literally", "anyway", "however", "though", "although",
        "because", "since", "while", "when", "where", "why", "what", "which",
        "who", "whom", "whose", "i", "me", "my", "mine", "myself",
        "we", "us", "our", "ours", "ourselves", "your", "yours", "yourself",
        "he", "him", "his", "she", "her", "hers", "it", "its",
        "their", "theirs", "these", "those", "some", "any", "all", "both",
        "each", "every", "many", "much", "more", "most", "few", "little",
        "less", "least", "other", "another", "same", "such", "own", "in",
        "on", "at", "by", "to", "of", "up", "down", "out",
        "off", "over", "under", "above", "below", "into", "onto", "through",
        "across", "around", "about", "after", "before", "between", "among", "during",
        "without", "within", "against", "toward", "am", "is", "was", "were",
        "be", "been", "being", "have", "has", "had", "having", "do",
        "does", "did", "done", "can", "could", "will", "would", "shall",
        "should", "may", "might", "must", "make", "made", "making", "take",
        "took", "taken", "taking", "get", "got", "gotten", "getting", "give",
        "gave", "given", "giving", "go", "goes", "went", "gone", "going",
        "come", "came", "coming", "see", "saw", "seen", "seeing", "look",
        "looks", "looked", "looking", "watch", "watched", "hear", "heard", "listen",
        "listening", "feel", "feels", "felt", "feeling", "know", "knew", "known",
        "knowing", "think", "thought", "thinking", "believe", "guess", "suppose", "want",
        "wants", "wanted", "need", "needs", "needed", "like", "likes", "liked",
        "love", "loved", "try", "tries", "tried", "trying", "use", "uses",
        "used", "using", "find", "found", "finding", "work", "works", "worked",
        "working", "play", "run", "running", "walk", "walking", "drive", "driving",
        "call", "calls", "called", "calling", "talk", "talks", "talked", "talking",
        "speak", "speaking", "say", "says", "said", "saying", "tell", "tells",
        "told", "telling", "ask", "asks", "asked", "asking", "answer", "answered",
        "reply", "replied", "write", "writes", "wrote", "written", "writing", "read",
        "reading", "send", "sends", "sent", "sending", "receive", "received", "share",
        "shared", "check", "checks", "checked", "checking", "review", "reviewed", "reviewing",
        "verify", "verified", "fix", "fixed", "fixing", "update", "updated", "updating",
        "upgrade", "build", "built", "building", "create", "created", "add", "added",
        "adding", "remove", "removed", "delete", "deleted", "change", "changed", "edit",
        "edited", "save", "saved", "open", "opened", "close", "closed", "start",
        "started", "begin", "began", "finish", "finished", "complete", "completed", "stop",
        "stopped", "wait", "waited", "waiting", "stay", "stayed", "leave", "left",
        "leaving", "arrive", "arrived", "meet", "met", "meeting", "join", "joined",
        "invite", "invited", "agree", "agreed", "confirm", "confirmed", "plan", "planned",
        "schedule", "scheduled", "cancel", "canceled", "reschedule", "delay", "delayed", "help",
        "helped", "helping", "support", "supported", "show", "showed", "shown", "explain",
        "explained", "understand", "understood", "remember", "remembered", "forget", "forgot", "forgotten",
        "remind", "buy", "bought", "buying", "pay", "paid", "order", "ordered",
        "deliver", "delivered", "eat", "eating", "drink", "drinking", "sleep", "sleeping",
        "wake", "rest", "relax", "hope", "hoping", "wish", "expect", "expected",
        "seem", "seems", "seemed", "sound", "sounds", "happen", "happened", "matter",
        "matters", "mean", "means", "meant", "keep", "kept", "hold", "held",
        "bring", "brought", "put", "set", "turn", "turned", "move", "moved",
        "follow", "followed", "connect", "connected", "sync", "synced", "download", "downloaded",
        "upload", "uploaded", "install", "installed", "project", "design", "release", "version",
        "keyboard", "android", "mobile", "device", "phone", "screen", "display", "button",
        "key", "space", "swipe", "gesture", "flick", "tap", "typing", "predict",
        "prediction", "predictions", "autocorrect", "dictionary", "word", "words", "letter", "text",
        "phrase", "sentence", "message", "messages", "email", "mail", "chat", "channel",
        "group", "thread", "note", "notes", "document", "file", "files", "folder",
        "link", "attachment", "report", "summary", "slides", "sheet", "table", "list",
        "task", "tasks", "ticket", "issue", "bug", "feature", "feedback", "haptic",
        "vibration", "volume", "theme", "dark", "light", "color", "dynamic", "material",
        "style", "layout", "height", "size", "font", "emoji", "clipboard", "voice",
        "team", "office", "colleague", "manager", "designer", "developer", "engineer", "client",
        "user", "users", "product", "app", "application", "system", "service", "server",
        "database", "network", "wifi", "battery", "camera", "memory", "storage", "account",
        "profile", "login", "password", "access", "code", "commit", "branch", "repo",
        "github", "test", "testing", "deploy", "deployed", "production", "staging", "draft",
        "final", "drafts", "archive", "backup", "settings", "options", "time", "minute",
        "minutes", "hour", "hours", "second", "seconds", "moment", "day", "days",
        "week", "weeks", "weekend", "month", "months", "year", "years", "date",
        "deadline", "calendar", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday",
        "sunday", "january", "february", "march", "april", "june", "july", "august",
        "september", "october", "november", "december", "early", "late", "quick", "quickly",
        "fast", "slow", "urgent", "immediately", "eventually", "home", "house", "apartment",
        "room", "kitchen", "street", "city", "center", "station", "airport", "flight",
        "train", "bus", "metro", "subway", "taxi", "car", "road", "traffic",
        "parking", "map", "route", "hotel", "trip", "travel", "vacation", "tickets",
        "address", "location", "place", "area", "weather", "sunny", "rain", "rainy",
        "snow", "wind", "warm", "hot", "cold", "cool", "nice", "coffee",
        "tea", "water", "juice", "breakfast", "lunch", "dinner", "food", "snack",
        "pizza", "salad", "soup", "sandwich", "pasta", "restaurant", "cafe", "bar",
        "store", "market", "shop", "money", "cash", "card", "payment", "price",
        "cost", "discount", "bill", "invoice", "receipt", "person", "people", "friend",
        "friends", "family", "parents", "mom", "dad", "brother", "sister", "husband",
        "wife", "kid", "kids", "name", "contact", "contacts", "awesome", "perfect",
        "amazing", "wonderful", "excellent", "fantastic", "brilliant", "super", "fine", "bad",
        "worse", "worst", "better", "best", "okay", "alright", "clean", "smooth",
        "smart", "modern", "tactile", "easy", "easier", "simple", "hard", "difficult",
        "clear", "helpful", "useful", "important", "ready", "available", "busy", "free",
        "tired", "happy", "glad", "excited", "sorry", "worried", "welcome", "congrats",
        "congratulations", "birthday", "cheers", "regards", "bye", "goodbye", "first", "third",
        "next", "last", "previous", "current", "new", "old", "big", "small",
        "large", "huge", "long", "short", "high", "low", "right", "front",
        "back", "top", "bottom", "inside", "outside", "together", "alone", "everyone",
        "everything", "everywhere", "someone", "something", "anyone", "anything", "nothing", "nobody",
        "somewhere", "anywhere", "problem", "solution", "result", "detail", "details", "reason",
        "purpose", "example", "option", "choice", "difference", "part", "status", "format",
        "context", "idea", "ideas", "question", "questions", "point", "case", "smartphone",
        "screenshot", "messenger", "subscription", "authentication", "notification", "recommendation", "configuration", "refrigerator",
        "microwave", "dishwasher", "headphones", "charger", "bluetooth", "online", "offline", "comfortable",
        "environment", "architecture"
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
            T9SymbolSpec("sym-rub", "₽", "\$", listOf("\$", "€", "£", "¥", "₿")),
            T9SymbolSpec("sym-minus", "-", "—", listOf("—", "–", "_", "-")),
            T9SymbolSpec("sym-plus", "+", "±", listOf("±", "×", "÷", "+")),
            T9SymbolSpec("sym-slash", "/", "\\", listOf("\\", "|", "~", "/")),
            T9SymbolSpec("sym-lparen", "(", "[", listOf("[", "{", "<", "(")),
            T9SymbolSpec("sym-rparen", ")", "]", listOf("]", "}", ">", ")")),
            T9SymbolSpec("sym-colon", ":", "…", listOf("…", ";", ":")),
            T9SymbolSpec("sym-bang", "!", "*", listOf("*", "¡", "‼", "!")),
            T9SymbolSpec("sym-space", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-qmark", "?", ",", listOf(",", "¿", "⁉", "?"))
        ),
        listOf(
            T9SymbolSpec("sym-star", "*", "•", listOf("•", "★", "×", "*")),
            T9SymbolSpec("sym-dquote", "\"", "«", listOf("«", "»", "„", "“", "”")),
            T9SymbolSpec("sym-squote", "'", "`", listOf("`", "‘", "’", "'")),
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
            T9SymbolSpec("sym-dollar", "\$", "€", listOf("€", "£", "¥", "₽", "₿")),
            T9SymbolSpec("sym-minus", "-", "—", listOf("—", "–", "_", "-")),
            T9SymbolSpec("sym-plus", "+", "±", listOf("±", "×", "÷", "+")),
            T9SymbolSpec("sym-slash", "/", "\\", listOf("\\", "|", "~", "/")),
            T9SymbolSpec("sym-lparen", "(", "[", listOf("[", "{", "<", "(")),
            T9SymbolSpec("sym-rparen", ")", "]", listOf("]", "}", ">", ")")),
            T9SymbolSpec("sym-colon", ":", "…", listOf("…", ";", ":")),
            T9SymbolSpec("sym-bang", "!", "*", listOf("*", "¡", "‼", "!")),
            T9SymbolSpec("sym-space", "0", "␣", listOf("0"), isSpace = true),
            T9SymbolSpec("sym-qmark", "?", ",", listOf(",", "¿", "⁉", "?"))
        ),
        listOf(
            T9SymbolSpec("sym-star", "*", "•", listOf("•", "★", "×", "*")),
            T9SymbolSpec("sym-dquote", "\"", "“", listOf("“", "”", "«", "»", "\"")),
            T9SymbolSpec("sym-squote", "'", "`", listOf("`", "‘", "’", "'")),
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
        "привет" to listOf("как", "что", "давай", "давно", "будешь", "слушай"),
        "как" to listOf("дела", "ты", "раз", "прошло", "идёт", "успехи", "получилось", "время"),
        "доброе" to listOf("утро", "время"),
        "добрый" to listOf("день", "вечер"),
        "спокойной" to listOf("ночи"),
        "всё" to listOf("хорошо", "отлично", "готово", "супер", "будет", "работает", "понятно"),
        "все" to listOf("хорошо", "готово", "работает", "супер", "отлично"),
        "большое" to listOf("спасибо"),
        "огромное" to listOf("спасибо"),
        "спасибо" to listOf("большое", "огромное", "за", "тебе", "вам"),
        "пожалуйста" to listOf("проверь", "посмотри", "отправь", "скажи", "подскажи"),
        "до" to listOf("встречи", "связи", "завтра", "вечера", "скорого"),
        "на" to listOf("связи", "встрече", "работе", "месте", "почту", "неделе"),
        "в" to listOf("офисе", "городе", "порядке", "центре", "работе", "пятницу", "субботу"),
        "через" to listOf("минут", "полчаса", "час", "пару", "неделю"),
        "после" to listOf("обеда", "работы", "встречи", "созвона"),
        "во" to listOf("сколько", "время"),
        "давай" to listOf("созвонимся", "сделаем", "посмотрим", "завтра", "сегодня", "обсудим"),
        "давайте" to listOf("созвонимся", "обсудим", "посмотрим", "сделаем"),
        "может" to listOf("быть", "завтра", "позже"),
        "можно" to listOf("посмотреть", "сделать", "созвониться", "уточнить", "завтра"),
        "нужно" to listOf("проверить", "сделать", "обсудить", "отправить", "посмотреть"),
        "надо" to listOf("проверить", "сделать", "посмотреть", "успеть"),
        "я" to listOf("сейчас", "буду", "готов", "думаю", "отправил", "проверил", "напишу", "еду"),
        "мы" to listOf("можем", "будем", "уже", "сделали", "обсудили", "готовы"),
        "ты" to listOf("где", "как", "уже", "будешь", "сможешь", "готова"),
        "вы" to listOf("уже", "будете", "сможете", "готовы"),
        "буду" to listOf("через", "на", "дома", "в", "скоро", "готов"),
        "очень" to listOf("круто", "удобно", "хорошо", "важно", "интересно", "приятно", "красиво"),
        "пока" to listOf("всё", "нет", "работает", "жду", "непонятно"),
        "если" to listOf("что", "получится", "нужно", "будет", "можешь"),
        "что" to listOf("нового", "там", "думаешь", "случилось", "делать"),
        "где" to listOf("ты", "вы", "сейчас", "встречаемся"),
        "когда" to listOf("удобно", "будешь", "сможешь", "созвонимся"),
        "сейчас" to listOf("перезвоню", "посмотрю", "проверю", "отправлю", "напишу", "еду"),
        "сегодня" to listOf("вечером", "утром", "днём", "буду", "успеем"),
        "завтра" to listOf("утром", "днём", "вечером", "созвонимся", "посмотрим"),
        "уже" to listOf("готово", "отправил", "еду", "дома", "сделал", "проверил"),
        "скоро" to listOf("буду", "напишу", "позвоню", "вернусь"),
        "хорошего" to listOf("дня", "вечера", "настроения"),
        "отличного" to listOf("дня", "вечера"),
        "извини" to listOf("за", "пожалуйста", "я"),
        "кстати" to listOf("как", "что", "я", "мы"),
        "короче" to listOf("говоря", "всё", "я")
    )

    private val EN_BIGRAMS = mapOf(
        "hello" to listOf("there", "everyone", "team"),
        "hey" to listOf("how", "there", "team", "everyone"),
        "hi" to listOf("there", "everyone", "team"),
        "how" to listOf("are", "is", "about", "did", "was", "much", "long"),
        "are" to listOf("you", "we", "they", "ready"),
        "thank" to listOf("you"),
        "thanks" to listOf("for", "so", "again", "everyone"),
        "please" to listOf("check", "let", "send", "share", "review"),
        "sounds" to listOf("good", "great", "perfect", "awesome"),
        "looks" to listOf("good", "great", "clean", "awesome"),
        "see" to listOf("you", "soon", "tomorrow"),
        "talk" to listOf("to", "soon", "later"),
        "good" to listOf("morning", "afternoon", "evening", "night", "idea", "news", "luck"),
        "great" to listOf("idea", "work", "news", "job"),
        "on" to listOf("my", "the", "time", "monday", "friday"),
        "in" to listOf("a", "the", "progress", "touch", "person"),
        "at" to listOf("home", "work", "the", "noon"),
        "for" to listOf("sure", "now", "today", "tomorrow"),
        "let" to listOf("me", "us"),
        "will" to listOf("be", "send", "check", "do", "update", "call"),
        "can" to listOf("you", "we", "i", "do"),
        "could" to listOf("you", "we", "be"),
        "would" to listOf("be", "you", "like", "love"),
        "i" to listOf("will", "am", "can", "think", "need", "have", "just", "sent"),
        "we" to listOf("can", "will", "are", "have", "need", "should"),
        "you" to listOf("can", "are", "have", "need", "want"),
        "what" to listOf("time", "do", "about", "is", "are"),
        "when" to listOf("are", "will", "can", "is"),
        "where" to listOf("are", "is", "should"),
        "just" to listOf("sent", "checked", "finished", "wanted", "got"),
        "no" to listOf("problem", "worries", "way"),
        "of" to listOf("course"),
        "have" to listOf("a", "you", "to", "been"),
        "running" to listOf("late"),
        "almost" to listOf("done", "ready", "there")
    )

    private val RU_TYPOS = mapOf(
        "приыет" to "привет", "привт" to "привет", "привеи" to "привет",
        "приет" to "привет", "спаисбо" to "спасибо", "спасиба" to "спасибо",
        "спс" to "спасибо", "спасиьо" to "спасибо", "хорошр" to "хорошо",
        "харашо" to "хорошо", "хоршо" to "хорошо", "хоррошо" to "хорошо",
        "сегдня" to "сегодня", "сеодня" to "сегодня", "сегоня" to "сегодня",
        "затвра" to "завтра", "завтпа" to "завтра", "завта" to "завтра",
        "пожалуста" to "пожалуйста", "пожалуйта" to "пожалуйста", "пжлст" to "пожалуйста",
        "конешно" to "конечно", "конечн" to "конечно", "сейчс" to "сейчас",
        "сичас" to "сейчас", "сейчач" to "сейчас", "созвонмся" to "созвонимся",
        "созвонимс" to "созвонимся", "нормално" to "нормально", "нормльно" to "нормально",
        "клавиатра" to "клавиатура", "клавитура" to "клавиатура", "сообщние" to "сообщение",
        "сообщене" to "сообщение", "договрились" to "договорились", "догворились" to "договорились",
        "здравствйте" to "здравствуйте", "здраствуйте" to "здравствуйте", "отлчно" to "отлично",
        "отличн" to "отлично", "встреа" to "встреча", "встреач" to "встреча",
        "проверть" to "проверить", "провеирть" to "проверить", "отпраить" to "отправить",
        "отпрвить" to "отправить", "написвть" to "написать", "напсать" to "написать",
        "докумнт" to "документ", "проет" to "проект", "проетк" to "проект",
        "обновлене" to "обновление", "интефейс" to "интерфейс", "андройд" to "андроид",
        "вобщем" to "вообще", "будующий" to "будущий", "сдесь" to "здесь",
        "пришол" to "пришёл", "координально" to "кардинально", "компутер" to "компьютер",
        "акамулятор" to "аккумулятор", "холадельник" to "холодильник", "веласипед" to "велосипед"
    )

    private val EN_TYPOS = mapOf(
        "teh" to "the", "adn" to "and", "taht" to "that",
        "waht" to "what", "wtih" to "with", "recieve" to "receive",
        "thansk" to "thanks", "thnaks" to "thanks", "thankss" to "thanks",
        "helo" to "hello", "helllo" to "hello", "keybaord" to "keyboard",
        "keboard" to "keyboard", "tommorow" to "tomorrow", "tomorow" to "tomorrow",
        "tommorrow" to "tomorrow", "definately" to "definitely", "definitly" to "definitely",
        "probly" to "probably", "mesage" to "message", "messge" to "message",
        "meetng" to "meeting", "meting" to "meeting", "plase" to "please",
        "plese" to "please", "pls" to "please", "wrk" to "work",
        "wrok" to "work", "proejct" to "project", "porject" to "project",
        "upate" to "update", "updte" to "update", "desgin" to "design",
        "desing" to "design", "realese" to "release", "relase" to "release",
        "checkng" to "checking", "becuase" to "because", "beacuse" to "because",
        "seperate" to "separate", "occured" to "occurred", "untill" to "until",
        "wierd" to "weird", "acheive" to "achieve", "neccessary" to "necessary",
        "accomodate" to "accommodate", "embarass" to "embarrass", "independant" to "independent",
        "maintainance" to "maintenance", "recommand" to "recommend", "shedule" to "schedule",
        "enviroment" to "environment", "goverment" to "government"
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
        "огонь", "любовь", "смех", "кот", "кофе", "ракета", "праздник", "ок"
    )

    private val EMOJI_SEARCH_KEYWORDS = mapOf(
        "😀" to "улыбка радость веселье смайл grin smile happy", "😃" to "улыбка радость смайл smile happy joy",
        "😄" to "улыбка смех веселый smile laugh happy", "😁" to "улыбка зубы довольный grin beam happy",
        "😆" to "смех хохот хаха laugh haha xd", "😅" to "неловко пот улыбка смех sweat awkward phew",
        "🤣" to "ржу смех до слез catfl rofl lol haha", "😂" to "смех слезы радость lol haha ржу смешно joy cry",
        "🙂" to "улыбка легкая хорошо smile slight ok", "🙃" to "вверх ногами сарказм upside down sarcasm",
        "🫠" to "таю жара неловко melt melting hot", "😉" to "подмигивание намек флирт wink flirt",
        "😊" to "улыбка тепло спасибо стесняюсь blush smile warm", "😇" to "ангел нимб святой добрый angel halo innocent",
        "🥰" to "любовь обожаю сердечки мило love adore hearts cute", "😍" to "влюблен восторг глаза сердца heart eyes love crush",
        "🤩" to "звезды восторг супер вау star eyes wow amazing", "😘" to "поцелуй чмок люблю kiss love muah",
        "😗" to "поцелуй свист kiss", "☺️" to "улыбка нежно мило smile blush",
        "😚" to "поцелуй румянец kiss blush", "😙" to "поцелуй улыбка kiss smile",
        "🥲" to "улыбка слеза тронут grateful tear smile", "😋" to "вкусно ням язык yummy delicious tasty",
        "😛" to "язык дразнюсь шутка tongue playful", "😜" to "язык подмиг безумие дурачусь wink tongue crazy",
        "🤪" to "сумасшедший веселье кривляюсь zany crazy goofy", "😝" to "язык жмурюсь фу шутка tongue squint",
        "🤑" to "деньги богатый доллары money rich cash dollar", "🤗" to "обнимашки объятия обнять hug embrace warm",
        "🤭" to "хихи прикрыл рот ой oops giggle cover", "🫢" to "ой удивление gasp shock oops",
        "🫣" to "подглядываю страшно стыдно peek shy scared", "🤫" to "тихо тсс секрет шшш shh quiet secret hush",
        "🤔" to "думаю размышление сомневаюсь хм think hmm wonder", "🫡" to "честь салют понял есть salute yes sir",
        "🤐" to "молчу замок секрет рот на замке zipper silent", "🤨" to "подозрение бровь сомнение eyebrow skeptic hmm",
        "😐" to "нейтрально покерфейс без эмоций neutral meh", "😑" to "устал без слов скучно expressionless blank",
        "😶" to "без слов молчу тишина speechless", "🫥" to "исчезаю пунктир невидимка dotted invisible",
        "😏" to "ухмылка намек хитро smirk sly", "😒" to "недоволен скука косой взгляд unamused side eye",
        "🙄" to "закатил глаза ну да конечно eye roll whatever", "😬" to "кринж неловко оскал cringe awkward grimace",
        "🤥" to "вранье пиноккио нос lie pinocchio", "🫨" to "шок тряска землетрясение shake shock",
        "😌" to "спокойствие облегчение дзен relieved calm peace", "😔" to "грусть печаль расстроен sad pensive down",
        "😪" to "сонный хочу спать сопли sleepy tired", "🤤" to "слюнки вкусно хочу drool yum",
        "😴" to "сон сплю спать устал sleep zzz tired", "😷" to "маска болезнь простуда врач mask sick doctor",
        "🤒" to "температура градусник болен fever sick", "🤕" to "бинт травма болит голова bandage hurt",
        "🤢" to "тошнит фу зеленый nauseous sick gross", "🤮" to "тошнит рвота бее vomit sick",
        "🤧" to "чихнул простуда платок sneeze tissue cold", "🥵" to "жарко жара потный горячо hot heat sweat",
        "🥶" to "холодно мороз замерз лед cold freeze ice", "🥴" to "пьяный головокружение странно woozy dizzy",
        "😵" to "шок без чувств головокружение dizzy faint", "😵‍💫" to "голова кругом гипноз спираль spiral dizzy",
        "🤯" to "взрыв мозга шок вау mind blown explode", "🤠" to "ковбой шляпа техас cowboy hat yeehaw",
        "🥳" to "праздник вечеринка день рождения др ура party celebrate birthday", "🥸" to "маскировка очки усы шпион disguise glasses mustache",
        "😎" to "крутой очки стиль круто cool sunglasses swag boss", "🤓" to "ботаник очки умный гик nerd glasses smart geek",
        "🧐" to "монокль инспектор изучение расследование monocle inspect", "😕" to "растерян не понял сомнение confused",
        "🫤" to "ну такое скепсис сомнительно meh diagonal", "😟" to "волнуюсь переживаю тревога worried anxious",
        "🙁" to "грустно расстроен frown sad", "☹️" to "очень грустно печаль frown sad",
        "😮" to "удивление ого рот open mouth wow", "😯" to "удивлен ой тихо hushed surprised",
        "😲" to "шок ошеломлен astonished shocked", "😳" to "смущение покраснел стыдно flushed embarrassed",
        "🥺" to "умоляю милые глазки пожалуйстa пожалуйста pleading puppy eyes please", "🥹" to "слезы счастья умиление милота holding back tears touched",
        "😦" to "тревога разочарован frowning open", "😧" to "мучение шок страдание anguished",
        "😨" to "страх испуг боюсь fearful scared", "😰" to "пот тревога волнение anxious sweat",
        "😥" to "облегчение грусть пот sad relieved", "😢" to "слеза грусть плачу cry tear sad",
        "😭" to "рыдаю слезы плачу горе cry sob tears", "😱" to "крик ужас кошмар страшно scream horror omg",
        "😖" to "раздражен морщится confounded", "😣" to "упорство напряжение терплю persevere",
        "😞" to "разочарование грусть disappointed", "😓" to "тяжело пот устал downcast sweat",
        "😩" to "устал стону ну нет weary tired", "😫" to "изможден кричу устал tired exhausted",
        "🥱" to "зеваю скучно спать yawn bored sleepy", "😤" to "пар из носа злой победа triumph hmph angry",
        "😡" to "злой гнев ярость красный angry mad rage", "😠" to "сердитый злой злость angry mad",
        "🤬" to "мат ругань цензура ярость swear curse angry", "😈" to "чертик хитро рожки devil evil smirk",
        "👿" to "бес злой черт angry devil", "💀" to "череп смерть смех умер skull dead rip lol",
        "☠️" to "череп кости опасность пират skull bones danger pirate", "💩" to "какашка шутка говно poop crap",
        "🤡" to "клоун цирк смешной дурак clown circus", "👹" to "демон монстр они ogre monster",
        "👺" to "гоблин маска демон goblin", "👻" to "привидение призрак бу хэллоуин ghost boo halloween",
        "👽" to "пришелец нло космос инопланетянин alien ufo space", "👾" to "игра аркада монстр пиксель alien game arcade",
        "🤖" to "робот ии машина киборг robot ai bot tech", "👋" to "привет пока рука машу hello hi bye wave",
        "🤚" to "стоп ладонь рука stop hand", "🖐️" to "привет пять ладонь hand five",
        "✋" to "стоп дай пять рука stop hand", "🖖" to "спок стартрек привет vulcan spock",
        "👌" to "ок отлично супер хорошо ok okay perfect", "🤌" to "итальянец что шеф паста pinched fingers chef",
        "🤏" to "чуть чуть немного маленький pinch small little", "✌️" to "мир победа виктория два peace victory two",
        "🤞" to "удача скрестил пальцы надеюсь fingers crossed luck", "🫰" to "сердечко пальцы деньги кпоп finger heart snap",
        "🤟" to "люблю рок жест love you rock", "🤘" to "рок металл коза круто rock metal horns",
        "🤙" to "позвони шака созвон звонок call me shaka phone", "👈" to "налево туда палец left point",
        "👉" to "направо сюда палец right point", "👆" to "вверх выше палец up point",
        "👇" to "вниз ниже палец down point", "☝️" to "внимание один факт палец up index one",
        "🫵" to "ты на тебя указатель you point", "👍" to "лайк ок круто класс согласен супер thumbs up like good yes ok",
        "👎" to "дизлайк плохо нет против thumbs down bad no dislike", "✊" to "кулак сила победа власть fist power",
        "👊" to "бро кулак удар привет брофист fist bump punch", "🤛" to "кулак влево брофист fist left",
        "🤜" to "кулак вправо брофист fist right", "👏" to "аплодисменты браво молодец хлопаю clap applause bravo",
        "🙌" to "ура руки вверх слава победа hooray hands praise", "🫶" to "сердце руки любовь мило heart hands love",
        "👐" to "руки джаз открыто обнять open hands", "🤲" to "ладони просьба молитва palms up",
        "🤝" to "рукопожатие договорились сделка партнерство handshake deal agree", "🙏" to "спасибо пожалуйста молитва надеюсь благодарю pray thanks please namaste",
        "✍️" to "пишу заметка подпись ручка write sign note", "💅" to "маникюр ногти уход стиль nails beauty sassy",
        "🤳" to "селфи фото телефон selfie camera", "💪" to "сила мышца качок мощь спорт успех muscle strong flex gym power",
        "🧠" to "мозг ум идея интеллект думай brain smart mind idea", "👀" to "глаза смотрю наблюдаю ого eyes look watch see",
        "👁️" to "глаз взгляд смотрю eye look", "👄" to "губы рот поцелуй lips mouth",
        "💋" to "поцелуй губы помада kiss lips love", "🫂" to "объятия обнимашки поддержка hug comfort",
        "🤦" to "фейспалм рукалицо стыд facepalm smh", "🤷" to "не знаю пожимаю плечами хз shrug dunno idk",
        "💃" to "танцы девушка вечеринка сальса dance woman party", "🕺" to "танцы парень диско вечеринка dance man disco",
        "🧑‍💻" to "программист код разработчик айти ноутбук работа developer coder tech laptop", "👩‍💻" to "девушка программист разработчик код работа developer woman tech",
        "👨‍💻" to "парень программист разработчик код работа developer man tech", "🧑‍🎨" to "художник палитра искусство творчество artist paint art",
        "🧑‍🚀" to "космонавт астронавт космос ракета astronaut space", "🐶" to "собака пес щенок гав питомец dog puppy pet woof",
        "🐱" to "кот кошка котик мяу киса питомец cat kitty meow pet", "🐭" to "мышь мышка грызун mouse rat",
        "🐹" to "хомяк милый грызун hamster cute", "🐰" to "кролик заяц ушки пасха rabbit bunny easter",
        "🦊" to "лиса лисичка рыжая хитрый fox", "🐻" to "медведь мишка бурый bear",
        "🐼" to "панда бамбук мишка panda", "🐻‍❄️" to "белый медведь арктика снег polar bear",
        "🐨" to "коала австралия мило koala", "🐯" to "тигр кошка полосы tiger",
        "🦁" to "лев король грива lion king", "🐮" to "корова му молоко ферма cow moo",
        "🐷" to "свинья хрюшка поросенок хрю pig oink", "🐸" to "лягушка жаба ква мем frog toad",
        "🐵" to "обезьяна макака банан monkey", "🙈" to "не вижу закрыл глаза стыдно see no evil monkey",
        "🙉" to "не слышу закрыл уши обезьяна hear no evil", "🙊" to "молчу закрыл рот ой обезьяна speak no evil",
        "🐔" to "курица петух птица ферма chicken", "🐧" to "пингвин зима лед линукс penguin linux ice",
        "🐦" to "птица птичка щебет твиттер bird tweet", "🐤" to "цыпленок желтый птичка chick baby",
        "🦆" to "утка кря озеро duck quack", "🦅" to "орел птица свобода ястреб eagle",
        "🦉" to "сова филин ночь мудрость owl night wise", "🦇" to "летучая мышь вампир ночь бэтмен bat night",
        "🐺" to "волк лес стая ауф wolf", "🐴" to "лошадь конь скакун horse",
        "🦄" to "единорог магия радуга сказка unicorn magic", "🐝" to "пчела мед жужжит труд bee honey",
        "🐛" to "гусеница жук баг ошибка bug caterpillar", "🦋" to "бабочка лето красота крылья butterfly",
        "🐌" to "улитка медленно ракушка snail slow", "🐞" to "божья коровка жук удача ladybug",
        "🐜" to "муравей труд насекомое ant", "🕷️" to "паук паутина хэллоуин spider web",
        "🐢" to "черепаха медленно панцирь turtle slow", "🐍" to "змея питон код опасность snake python",
        "🦖" to "динозавр тирекс древний dino trex", "🐙" to "осьминог море щупальца гитхаб octopus",
        "🦀" to "краб море рак пляж crab sea", "🐠" to "рыба рыбка море аквариум fish ocean",
        "🐟" to "рыба улов рыбалка море fish", "🐬" to "дельфин море океан умный dolphin ocean",
        "🐳" to "кит океан докер море whale ocean docker", "🦈" to "акула океан зубы икеа shark",
        "🐘" to "слон большой хобот африка elephant", "🦒" to "жираф высокий шея африка giraffe",
        "🦌" to "олень рога лес новый год deer", "🐕" to "собака пес друг прогулка dog",
        "🐈" to "кот кошка киса гуляет cat", "🕊️" to "голубь мир птица свобода dove peace",
        "🐾" to "лапки след кот собака когти paw prints", "🐉" to "дракон огонь сказка китай dragon",
        "🌵" to "кактус пустыня колючий мексика cactus desert", "🎄" to "елка новый год рождество праздник christmas tree new year",
        "🌲" to "ель сосна лес дерево хвоя tree forest pine", "🌳" to "дерево лес природа дуб tree forest",
        "🌴" to "пальма пляж отпуск тропики море palm beach vacation", "🌱" to "росток весна жизнь природа растение sprout grow plant",
        "🌿" to "лист трава мята природа зелень herb leaf green", "🍀" to "клевер удача четыре листа везение clover luck",
        "🍁" to "клен осень лист канада maple autumn leaf", "🍄" to "гриб мухомор лес осень mushroom",
        "💐" to "букет цветы поздравление праздник bouquet flowers", "🌷" to "тюльпан весна 8 марта цветок tulip spring",
        "🌹" to "роза цветок любовь свидание романтика rose flower love", "🌺" to "гибискус цветок тропики flower",
        "🌸" to "сакура вишня весна цветок япония cherry blossom spring", "🌻" to "подсолнух солнце лето поле sunflower",
        "🌞" to "солнце лето жара улыбка sun", "🌕" to "полнолуние луна ночь космос full moon",
        "🌙" to "луна месяц ночь сон спать moon night crescent", "🌎" to "земля планета мир глобус экология earth world globe",
        "🌍" to "земля планета мир европа африка earth globe", "🌏" to "земля планета мир азия earth globe",
        "🪐" to "сатурн планета космос кольцо planet saturn space", "💫" to "звезда космос кружение магия dizzy star",
        "⭐" to "звезда рейтинг избранное супер star favorite", "🌟" to "звезда блеск сияние успех glow star",
        "✨" to "искры блеск магия красота ии чисто sparkles magic ai shine", "⚡" to "молния энергия ток быстро зарядка lightning bolt fast energy",
        "💥" to "взрыв бум бах столкновение boom explosion crash", "🔥" to "огонь пламя жара круто топ пожар fire flame hot lit",
        "🌈" to "радуга цвета надежда лето rainbow", "☀️" to "солнце тепло лето ясно погода sun sunny summer",
        "⛅" to "облачно солнце погода переменная partly cloudy", "☁️" to "облако туча пасмурно облака cloud weather",
        "🌧️" to "дождь туча ливень погода rain", "⛈️" to "гроза молния дождь буря storm thunder",
        "❄️" to "снег снежинка зима мороз холод snow winter cold", "☃️" to "снеговик зима снег новый год snowman winter",
        "⛄" to "снеговик зима холод snowman", "💧" to "капля вода слеза дождь drop water",
        "💦" to "брызги капли вода пот тренировка sweat splash water", "🌊" to "волна море океан серфинг пляж wave sea ocean",
        "🍏" to "зеленое яблоко фрукт витамины apple green", "🍎" to "яблоко фрукт красный школа apple red",
        "🍐" to "груша фрукт pear", "🍊" to "апельсин мандарин цитрус новый год orange tangerine",
        "🍋" to "лимон кислый цитрус чай lemon", "🍌" to "банан фрукт желтый обезьяна banana",
        "🍉" to "арбуз лето ягода красный watermelon summer", "🍇" to "виноград фрукт вино сок grapes",
        "🍓" to "клубника ягода лето сладкий strawberry", "🫐" to "голубика черника ягода blueberry",
        "🍒" to "вишня черешня ягода пара cherry", "🍑" to "персик фрукт сочный попка peach",
        "🍍" to "ананас тропики фрукт pineapple", "🥑" to "авокадо салат зож тост avocado",
        "🍅" to "помидор томат овощ салат tomato", "🥦" to "брокколи овощ диета зелень broccoli",
        "🌶️" to "перец острый чили жгучий chili hot pepper", "🌽" to "кукуруза початок овощ corn",
        "🥕" to "морковь овощ заяц carrot", "🥔" to "картошка картофель овощ potato",
        "🥐" to "круассан завтрак париж выпечка croissant breakfast", "🍞" to "хлеб буханка тост еда bread",
        "🧀" to "сыр мышь пицца перекус cheese", "🥚" to "яйцо завтрак пасха egg",
        "🍳" to "яичница завтрак сковорода готовка cooking egg breakfast", "🥞" to "блины панкейки завтрак масленица pancakes",
        "🥓" to "бекон мясо завтрак жареный bacon", "🥩" to "стейк мясо ужин гриль steak meat",
        "🍗" to "курица ножка крылышко обед chicken", "🌭" to "хотдог сосиска фастфуд hotdog",
        "🍔" to "бургер гамбургер фастфуд обед еда burger food", "🍟" to "картошка фри фастфуд мак fries",
        "🍕" to "пицца италия ужин обед вечеринка еда pizza food party", "🥪" to "сэндвич бутерброд обед ланч sandwich",
        "🌮" to "тако мексика еда taco", "🥗" to "салат зож обед свежий овощи salad healthy",
        "🍝" to "паста спагетти макароны италия ужин pasta spaghetti", "🍜" to "рамен лапша суп обед азия noodles ramen soup",
        "🍣" to "суши роллы япония обед рыба sushi", "🍱" to "бенто обед япония еда bento",
        "🥟" to "пельмени вареники гедза ужин dumpling", "🍚" to "рис плов обед азия rice",
        "🧁" to "капкейк кекс тортик десерт сладкое cupcake", "🍰" to "торт кусок десерт праздник чай cake dessert",
        "🎂" to "торт день рождения свечи праздник поздравляю birthday cake party", "🍭" to "леденец конфета сладкое lollipop candy",
        "🍫" to "шоколад плитка сладкое десерт chocolate", "🍿" to "попкорн кино фильм сериал popcorn movie",
        "🍩" to "пончик донат кофе сладкое donut", "🍪" to "печенье куки кофе сладкое cookie",
        "🍯" to "мед пчела сладкое банка honey", "🥛" to "молоко стакан завтрак milk",
        "☕" to "кофе чай эспрессо капучино утро бодрость перерыв coffee tea cafe morning", "🍵" to "чай зеленый матча чашка кружка tea green",
        "🧃" to "сок трубочка напиток juice", "🥤" to "напиток газировка кола стакан soda drink",
        "🧋" to "бабл ти чай с шариками напиток boba bubble tea", "🍺" to "пиво паб кружка бар пятница beer pub cheers",
        "🍻" to "пиво чокаемся ура бар пятница cheers beer", "🥂" to "шампанское бокалы тост праздник новый год champagne toast cheers",
        "🍷" to "вино бокал ужин вечер романтика wine", "🍸" to "коктейль мартини бар вечеринка cocktail bar",
        "🍾" to "шампанское пробка праздник победа champagne pop", "⚽" to "футбол мяч гол спорт матч soccer football goal",
        "🏀" to "баскетбол мяч нба спорт кольцо basketball", "🏈" to "американский футбол мяч спорт football",
        "⚾" to "бейсбол мяч спорт baseball", "🎾" to "теннис ракетка мяч корт tennis",
        "🏐" to "волейбол мяч пляж спорт volleyball", "🎱" to "бильярд шар восьмерка игра pool billiards",
        "🏓" to "пинг понг настольный теннис ракетка ping pong", "🥊" to "бокс перчатка ринг удар спорт boxing",
        "🥋" to "каратэ дзюдо кимоно борьба martial arts", "🛹" to "скейт скейтборд парк трюк skateboard",
        "🎿" to "лыжи зима горы снег курорт ski snow", "🏂" to "сноуборд зима горы снег snowboard",
        "🏋️" to "штанга зал фитнес тренировка спорт gym workout", "🧘" to "йога медитация спокойствие дзен дыхание yoga meditation zen",
        "🏄" to "серфинг волна море океан surf", "🏊" to "плавание бассейн вода море swim pool",
        "🚴" to "велосипед велоспорт прогулка bike cycling", "🏆" to "кубок трофей победа чемпион награда первое место trophy win champion",
        "🥇" to "золото медаль первое место победа gold medal winner", "🥈" to "серебро медаль второе место silver medal",
        "🥉" to "бронза медаль третье место bronze medal", "🏅" to "медаль награда спорт достижение medal award",
        "🎫" to "билет кино концерт театр проходка ticket", "🎭" to "театр маски драма комедия кино theater masks",
        "🎨" to "рисование палитра краски дизайн макет искусство art paint design", "🎬" to "кино фильм хлопушка съемка видео movie cinema film action",
        "🎤" to "микрофон караоке песня концерт голос mic karaoke sing", "🎧" to "наушники музыка трек подкаст звук слушать headphones music audio",
        "🎼" to "ноты музыка мелодия песня music notes", "🎹" to "пианино клавиши синтезатор музыка piano music",
        "🥁" to "барабан ритм музыка ударные drum", "🎸" to "гитара рок музыка концерт guitar rock",
        "🎻" to "скрипка классика оркестр музыка violin", "🎲" to "кубик кости настолка игра удача dice game",
        "♟️" to "шахматы пешка стратегия игра chess strategy", "🎯" to "цель дартс мишень попадание фокус задача target goal focus bullseye",
        "🎳" to "боулинг страйк кегли шар игра bowling", "🎮" to "игры геймпад джойстик приставка геймер играю game gaming controller",
        "🕹️" to "джойстик аркада ретро игра joystick", "🧩" to "пазл загадка деталь решение логика puzzle piece",
        "🎉" to "праздник хлопушка ура поздравляю конфетти успех party confetti celebrate congrats", "🎊" to "праздник шар конфетти вечеринка confetti party",
        "🎈" to "шарик день рождения праздник воздух balloon birthday", "🎁" to "подарок сюрприз день рождения праздник коробка gift present birthday",
        "🎀" to "бантик подарок мило ribbon", "🪩" to "диско шар вечеринка танцы disco party",
        "🎇" to "бенгальский огонь праздник салют sparkler", "🎆" to "фейерверк салют новый год праздник fireworks",
        "🚗" to "машина авто автомобиль поездка такси руль car drive auto", "🚕" to "такси машина поездка убер яндекс taxi cab",
        "🚙" to "внедорожник джип машина поездка suv car", "🚌" to "автобус транспорт маршрут остановка bus transit",
        "🏎️" to "гонки болид формула скорость машина race car fast", "🚓" to "полиция патруль мигалка машина police",
        "🚑" to "скорая помощь врач больница медицина ambulance", "🚒" to "пожарная машина 112 огонь пожар fire truck",
        "🚚" to "грузовик доставка посылка переезд логистика truck delivery", "🚲" to "велосипед велик прогулка курьер bike bicycle",
        "🛵" to "скутер мопед доставка курьер scooter", "🏍️" to "мотоцикл байк скорость дорога motorcycle bike",
        "🚨" to "мигалка сирена тревога внимание полиция siren alert", "🚆" to "поезд электричка вокзал путешествие train rail",
        "🚇" to "метро станция подземка транспорт metro subway", "✈️" to "самолет перелет отпуск рейс аэропорт путешествие airplane flight travel",
        "🛫" to "вылет взлет самолет аэропорт departure", "🛬" to "прилет посадка самолет аэропорт arrival",
        "🛰️" to "спутник космос связь орбита gps satellite space", "🚀" to "ракета старт запуск космос релиз прорыв скорость rocket launch startup space",
        "🛸" to "нло тарелка космос инопланетянин ufo alien", "🚁" to "вертолет полет небо спасатель helicopter",
        "⛵" to "парусник яхта море ветер отпуск sailboat sea", "🚢" to "корабль круиз лайнер море океан ship cruise",
        "⚓" to "якорь море порт флот корабль anchor sea", "⛽" to "бензин заправка топливо азс машина gas fuel",
        "🚦" to "светофор дорога правило красный зеленый traffic light", "🗺️" to "карта мир маршрут путешествие навигация map world travel",
        "🗽" to "статуя свободы нью йорк сша liberty nyc", "🗼" to "башня токио эйфелева париж tower",
        "🏰" to "замок крепость король сказка castle", "🎡" to "колесо обозрения парк аттракционы ferris wheel",
        "⛱️" to "зонт пляж море отпуск солнце beach umbrella", "🏖️" to "пляж море песок отпуск отдых лето beach vacation",
        "🏝️" to "остров пальма море рай отпуск island", "🌋" to "вулкан лава гора извержение volcano",
        "🏔️" to "горы снег вершина поход альпинизм mountain snow", "🏕️" to "кемпинг палатка поход лес костер camping tent",
        "🏠" to "дом квартира жилье семья уют home house", "🏡" to "дом дача сад коттедж загородный home garden",
        "🏢" to "офис работа здание компания бизнес центр office building work", "🏥" to "больница клиника медицина врач здоровье hospital",
        "🏦" to "банк деньги финансы ипотека офис bank money", "🏨" to "отель гостиница бронь отпуск командировка hotel",
        "🏫" to "школа учеба университет образование school", "🌆" to "город закат вечер здания cityscape sunset",
        "🌇" to "закат город солнце вечер sunrise sunset city", "🌃" to "ночь город звезды небо вечер night city stars",
        "⌚" to "часы время смарт-часы apple watch время watch time", "📱" to "телефон смартфон мобильный айфон андроид звонок phone mobile smartphone",
        "💻" to "ноутбук компьютер макбук код работа техника laptop computer work", "⌨️" to "клавиатура печать ввод клавиши keyboard typing",
        "🖥️" to "компьютер монитор десктоп экран работа desktop monitor pc", "🖨️" to "принтер печать документ бумага printer",
        "🖱️" to "мышь компьютер клик курсор mouse", "💾" to "дискета сохранить файл бэкап floppy save",
        "📷" to "камера фотоаппарат фото снимок camera photo", "📸" to "фото вспышка камера снимок photo flash",
        "📹" to "видеокамера съемка ролик запись video camera", "📞" to "телефон трубка звонок созвон позвонить phone call",
        "☎️" to "телефон ретро звонок офис phone", "📺" to "телевизор экран шоу сериал новости tv",
        "📻" to "радио музыка волна эфир radio", "🎙️" to "микрофон подкаст запись голос студия диктовка mic podcast",
        "🧭" to "компас направление путь навигация compass", "⏱️" to "секундомер таймер время скорость спорт stopwatch timer",
        "⏰" to "будильник время утро звонок подъем alarm clock time", "⌛" to "песочные часы время ожидание дедлайн hourglass wait time",
        "📡" to "антенна связь сигнал сеть радар antenna signal", "🔋" to "батарея заряд энергия процент battery charge",
        "🔌" to "вилка розетка зарядка питание электричество plug power", "💡" to "лампочка идея мысль озарение совет свет idea lightbulb tip",
        "🔦" to "фонарик свет темнота поиск flashlight", "🕯️" to "свеча огонь уют романтика свет candle",
        "💸" to "деньги траты перевод оплата бюджет улетели money fly pay", "💵" to "доллар деньги наличные купюра зарплата cash dollar money",
        "🪙" to "монета деньги золото бюджет coin money", "💰" to "мешок денег богатство зарплата доход прибыль money bag rich",
        "💳" to "карта банк оплата покупка счет credit card pay bank", "💎" to "бриллиант алмаз драгоценность люкс премиум diamond gem",
        "⚖️" to "весы закон баланс справедливость суд право scales justice law", "🧰" to "инструменты ящик ремонт мастер настройка toolbox",
        "🔧" to "ключ гаечный ремонт настройка фикс починка wrench fix tool", "🔨" to "молоток стройка ремонт работа hammer build",
        "🛠️" to "инструменты настройки ремонт сборка tools settings build", "⚙️" to "шестеренка настройки система параметры механизм gear settings config",
        "🧲" to "магнит притяжение физика magnet", "💣" to "бомба взрыв опасно дедлайн bomb",
        "🔮" to "шар предсказание магия будущее прогноз crystal ball magic future", "🧿" to "назар оберег сглаз талисман evil eye charm",
        "🔬" to "микроскоп наука исследование лаборатория тест microscope science", "🩹" to "пластырь лечение рана здоровье фикс bandaid fix",
        "🩺" to "стетоскоп врач медицина здоровье осмотр doctor health", "💊" to "таблетка лекарство аптека здоровье болезнь pill medicine",
        "🔑" to "ключ пароль доступ секрет дверь безопасность key password access", "🗝️" to "старый ключ секрет доступ key secret",
        "🚪" to "дверь вход выход комната door", "🛋️" to "диван отдых дом уют мебель couch sofa",
        "🛏️" to "кровать сон спать отель ночь отдых bed sleep", "🧸" to "мишка игрушка плюшевый подарок дети teddy bear",
        "🛍️" to "покупки пакеты шопинг магазин скидки shopping bags", "🎒" to "рюкзак школа поход путешествие учеба backpack",
        "🧳" to "чемодан багаж поездка отпуск перелет suitcase travel", "📚" to "книги учеба библиотека чтение знания books study",
        "📖" to "книга чтение страница история текст book read", "✉️" to "письмо конверт почта сообщение email mail letter",
        "📩" to "письмо входящее сообщение почта письмо inbox email", "📦" to "посылка коробка доставка заказ пакет сборка package box delivery",
        "📝" to "заметка запись список текст ручка редактировать note memo edit write", "📁" to "папка файл документы проект каталог folder file",
        "📅" to "календарь дата встреча созвон расписание день план calendar date schedule", "📈" to "график рост статистика успех доход акции вверх chart growth stats",
        "📊" to "диаграмма статистика аналитика отчет данные график chart analytics", "📋" to "буфер обмена планшет список чеклист отчет clipboard list",
        "📌" to "кнопка закрепить пин важный метка pin", "📎" to "скрепка вложение файл документ прикрепить paperclip attach",
        "✂️" to "ножницы вырезать обрезать парикмахер scissors cut", "🔒" to "замок закрыто безопасность пароль приватность тайна lock private security",
        "🔓" to "открыто разблокировано замок доступ unlock open", "❤️" to "сердце любовь люблю красный лайк обожаю heart love red like",
        "🧡" to "оранжевое сердце тепло дружба любовь orange heart", "💛" to "желтое сердце дружба радость любовь yellow heart",
        "💚" to "зеленое сердце природа экология любовь green heart", "💙" to "синее сердце доверие мир любовь blue heart",
        "💜" to "фиолетовое сердце любовь магия purple heart", "🖤" to "черное сердце стиль рок грусть любовь black heart",
        "🤍" to "белое сердце чистота нежность мир white heart", "🤎" to "коричневое сердце уют кофе шоколад brown heart",
        "💔" to "разбитое сердце боль расставание грусть broken heart sad", "❤️‍🔥" to "горячее сердце страсть огонь любовь heart on fire passion",
        "❣️" to "восклицательное сердце любовь heart exclamation", "💕" to "два сердца любовь нежность пара hearts love",
        "💞" to "сердца кружатся любовь влюбленность revolving hearts", "💓" to "бьется сердце волнение пульс любовь beating heart",
        "💗" to "растущее сердце любовь тепло growing heart", "💖" to "сияющее сердце любовь блеск sparkling heart",
        "💘" to "сердце стрела амур влюбленность cupid heart love", "💝" to "сердце подарок бант любовь gift heart",
        "☮️" to "мир пацифизм знак peace", "☯️" to "инь ян баланс гармония дзен yin yang balance",
        "⚛️" to "атом наука физика реакт atom science", "♾️" to "бесконечность вечность цикл infinity",
        "🆘" to "сос помощь срочно беда sos help emergency", "❌" to "крест отмена нет ошибка удалить закрыть cross no cancel error wrong",
        "⭕" to "круг ноль да кольцо circle o", "🛑" to "стоп знак нельзя остановка stop sign",
        "⛔" to "запрещено проезда нет вход воспрещен нет no entry ban", "🚫" to "запрет нельзя стоп блок ban forbidden no",
        "💯" to "сто баллов идеально на все 100 правда 100 percent perfect", "💢" to "злость гнев вена аниме anger",
        "❗" to "восклицание важно внимание срочно exclamation important", "❓" to "вопрос непонятно что почему спросить question what why",
        "‼️" to "двойной восклицательный очень важно bangbang", "⁉️" to "вопрос восклицание что такое серьезно interrobang",
        "⚠️" to "внимание предупреждение осторожно опасно warning caution alert", "♻️" to "переработка экология повтор цикл recycle eco",
        "✅" to "галочка готово да выполнено ок принято успех check done yes ok verified", "🌐" to "глобус интернет сайт сеть мир язык globe web internet",
        "💤" to "сон спать устал храп zzz sleep", "📶" to "сеть сигнал вайфай связь антены signal wifi bars",
        "▶️" to "плей играть старт видео вперед play start", "⏸️" to "пауза стоп перерыв pause",
        "⏹️" to "стоп остановка конец stop", "⬆️" to "стрелка вверх рост выше up arrow",
        "➡️" to "стрелка вправо далее вперед туда right arrow next", "⬇️" to "стрелка вниз ниже скачать down arrow",
        "⬅️" to "стрелка влево назад обратно left arrow back", "🔄" to "обновить повтор цикл синхронизация refresh sync reload",
        "➕" to "плюс добавить еще сумма plus add", "➖" to "минус убрать вычесть minus",
        "➗" to "разделить деление математика divide", "✖️" to "умножить крест закрыть multiply",
        "💲" to "доллар цена деньги стоимость бакс dollar price", "™️" to "тм торговая марка бренд tm trademark",
        "©️" to "копирайт авторское право c copyright", "®️" to "зарегистрировано бренд r registered",
        "✔️" to "галочка да ок готово check ok", "🔴" to "красный круг точка запись статус red circle",
        "🟠" to "оранжевый круг точка orange circle", "🟡" to "желтый круг точка yellow circle",
        "🟢" to "зеленый круг онлайн ок статус green circle online", "🔵" to "синий круг точка blue circle",
        "🟣" to "фиолетовый круг точка purple circle", "🏁" to "финиш гонка флаг старт победа finish flag race",
        "🚩" to "красный флаг тревога метка red flag", "🎌" to "флаги скрещенные япония",
        "🏴" to "черный флаг пират", "🏳️" to "белый флаг мир сдаюсь",
        "🏳️‍🌈" to "радуга флаг лгбт прайд rainbow flag pride", "🇷🇺" to "россия рф русский флаг москва russia ru flag",
        "🇧🇾" to "беларусь минск флаг belarus by flag", "🇰🇿" to "казахстан астана алматы флаг kazakhstan kz flag",
        "🇺🇿" to "узбекистан ташкент флаг uzbekistan uz flag", "🇦🇲" to "армения ереван флаг armenia am flag",
        "🇬🇪" to "грузия тбилиси флаг georgia ge flag", "🇦🇿" to "азербайджан баку флаг azerbaijan az flag",
        "🇺🇦" to "украина киев флаг ukraine ua flag", "🇺🇸" to "сша америка английский флаг usa us america flag",
        "🇬🇧" to "великобритания англия лондон британский флаг uk gb england flag", "🇩🇪" to "германия берлин немецкий флаг germany de flag",
        "🇫🇷" to "франция париж французский флаг france fr flag", "🇮🇹" to "италия рим итальянский флаг italy it flag",
        "🇪🇸" to "испания мадрид испанский флаг spain es flag", "🇵🇹" to "португалия лиссабон флаг portugal pt flag",
        "🇳🇱" to "нидерланды голландия амстердам флаг netherlands nl flag", "🇵🇱" to "польша варшава флаг poland pl flag",
        "🇨🇿" to "чехия прага флаг czech cz flag", "🇦🇹" to "австрия вена флаг austria at flag",
        "🇨🇭" to "швейцария женева цюрих флаг switzerland ch flag", "🇸🇪" to "швеция стокгольм флаг sweden se flag",
        "🇳🇴" to "норвегия осло флаг norway no flag", "🇫🇮" to "финляндия хельсинки флаг finland fi flag",
        "🇹🇷" to "турция стамбул анталья флаг turkey tr flag", "🇦🇪" to "оаэ дубай абу даби эмираты флаг uae dubai flag",
        "🇮🇱" to "израиль тель авив флаг israel il flag", "🇨🇳" to "китай пекин шанхай флаг china cn flag",
        "🇯🇵" to "япония токио флаг japan jp flag", "🇰🇷" to "корея сеул кпоп флаг korea kr flag",
        "🇮🇳" to "индия дели флаг india in flag", "🇹🇭" to "таиланд бангкок пхукет флаг thailand th flag",
        "🇻🇳" to "вьетнам ханой флаг vietnam vn flag", "🇧🇷" to "бразилия рио флаг brazil br flag",
        "🇨🇦" to "канада торонто флаг canada ca flag", "🇦🇺" to "австралия сидней флаг australia au flag"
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
        val terms = clean.split(Regex("\\s+")).filter { it.isNotEmpty() }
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
        'k' to 'л', 'l' to 'д', ';' to 'ж', '\'' to 'э',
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
            RawKey("в", "₽", listOf("₽", "\$", "€", "£")),
            RawKey("а", "%", listOf("%", "‰")),
            RawKey("п", "&", listOf("&", "§")),
            RawKey("р", "-", listOf("-", "—", "–", "_")),
            RawKey("о", "+", listOf("+", "±")),
            RawKey("л", "(", listOf("(", "[", "{", "<")),
            RawKey("д", ")", listOf(")", "]", "}", ">")),
            RawKey("ж", "ё", listOf("ё", ";", ":")),
            RawKey("э", "\"", listOf("\"", "'", "«", "»"))
        ),
        listOf(
            RawKey("я", "*", listOf("*", "•")),
            RawKey("ч", ":", listOf(":")),
            RawKey("с", ";", listOf(";")),
            RawKey("м", "!", listOf("!", "¡")),
            RawKey("и", "?", listOf("?", "¿")),
            RawKey("т", "/", listOf("/", "\\", "|")),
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
            RawKey("d", "\$", listOf("\$", "₽", "€", "£")),
            RawKey("f", "%", listOf("%", "‰")),
            RawKey("g", "&", listOf("&")),
            RawKey("h", "-", listOf("-", "—", "–", "_")),
            RawKey("j", "+", listOf("+", "±")),
            RawKey("k", "(", listOf("(", "[", "{", "<")),
            RawKey("l", ")", listOf(")", "]", "}", ">"))
        ),
        listOf(
            RawKey("z", "*", listOf("*", "•")),
            RawKey("x", "\"", listOf("\"", "«", "»")),
            RawKey("c", "'", listOf("'", "ç", "`")),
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
        RawKey("\$", popup = listOf("₽", "€", "£", "¥", "₿")),
        RawKey("€", popup = listOf("₽", "\$", "£", "¥", "₿")),
        RawKey("£", popup = listOf("₽", "\$", "€", "¥", "₿")),
        RawKey("°", popup = listOf("℃", "℉", "′", "″")),
        RawKey("…", popup = listOf("·", "•", ":"))
    )

    private val SYM_EXTRA_ROW_EN = listOf(
        RawKey("—", popup = listOf("–", "-", "―", "…")),
        RawKey("_", popup = listOf("-", "–", "—")),
        RawKey("%", popup = listOf("‰", "‱")),
        RawKey("&", popup = listOf("§", "¶")),
        RawKey("€", popup = listOf("\$", "£", "¥", "₽", "₿")),
        RawKey("£", popup = listOf("\$", "€", "¥", "₽", "₿")),
        RawKey("¥", popup = listOf("\$", "€", "£", "₽", "₿")),
        RawKey("₽", popup = listOf("\$", "€", "£", "¥", "₿")),
        RawKey("°", popup = listOf("℃", "℉", "′", "″")),
        RawKey("…", popup = listOf("·", "•", ":"))
    )

    private fun buildSymbolsPage1Rows(isRussian: Boolean): List<List<RawKey>> = listOf(
        listOf(
            RawKey("=", popup = listOf("≈", "≠", "≤", "≥", "∞")),
            RawKey("-", popup = listOf("—", "–", "•", "_")),
            RawKey("+", popup = listOf("±", "×", "÷")),
            RawKey("*", popup = listOf("•", "×", "÷")),
            RawKey("/", popup = listOf("\\", "|", "÷")),
            RawKey(":", popup = listOf("…", "∷")),
            RawKey(";", popup = listOf("⋮")),
            RawKey("'", popup = listOf("`", "‘", "’", "′")),
            RawKey("\"", popup = listOf("«", "»", "„", "“", "”"))
        ),
        listOf(
            RawKey("#", popup = listOf("№", "§", "¶")),
            RawKey("(", popup = listOf("[", "{", "<", "«")),
            RawKey(")", popup = listOf("]", "}", ">", "»")),
            RawKey("?", popup = listOf("¿", "⁉")),
            RawKey("!", popup = listOf("¡", "‼", "⁉")),
            RawKey("@", popup = listOf("©", "®", "™")),
            if (isRussian) RawKey("₽", popup = listOf("\$", "€", "£", "¥", "₿"))
            else RawKey("\$", popup = listOf("₽", "€", "£", "¥", "₿"))
        )
    )

    private fun buildSymbolsPage2Rows(isRussian: Boolean): List<List<RawKey>> = listOf(
        listOf(
            RawKey("~", popup = listOf("≈", "∼")),
            RawKey("`", popup = listOf("‘", "’", "'")),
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
            RawKey("\\", popup = listOf("/", "|")),
            RawKey("|", popup = listOf("¦", "\\", "/")),
            RawKey("&", popup = listOf("§", "¶", "№")),
            RawKey("“", popup = listOf("«", "„", "\"")),
            RawKey("”", popup = listOf("»", "″", "\""))
        ),
        listOf(
            RawKey("«", popup = listOf("“", "„", "<")),
            RawKey("»", popup = listOf("”", "″", ">")),
            RawKey("™", popup = listOf("©", "®", "℠")),
            RawKey("¿", popup = listOf("?", "⁉")),
            RawKey("¡", popup = listOf("!", "‼")),
            RawKey("¦", popup = listOf("|", "§", "¶")),
            if (isRussian) RawKey("₽", popup = listOf("€", "£", "¥", "₹", "₿"))
            else RawKey("€", popup = listOf("\$", "£", "¥", "₽", "₿"))
        )
    )

    private val COMMA_POPUP_RU = listOf("!", "?", ";", ":", "…", "«", "»")
    private val COMMA_POPUP_EN = listOf("!", "?", ";", ":", "…", "\"", "'")
    private val PERIOD_POPUP_RU = listOf("!", "?", ",", ":", ";", "…", "—")
    private val PERIOD_POPUP_EN = listOf("!", "?", ",", ":", ";", "…", "-")

    const val BACKSPACE_HOLD_INITIAL_DELAY_MS = 380L
    const val KEY_HOLD_POPUP_DELAY_MS = 380L
    const val HOLD_MOVE_CANCEL_THRESHOLD_PX = 16f

    fun resolveGestureThresholds(sensitivity: String): GestureThresholdsDp = when (sensitivity) {
        "high" -> GestureThresholdsDp(
            flickUpDp = 18f,
            swipeLeftDp = 40f,
            swipeExtDp = 56f,
            spaceSwipeDp = 30f,
            holdCancelDp = 11f,
            altDragDp = 11f
        )
        "low" -> GestureThresholdsDp(
            flickUpDp = 36f,
            swipeLeftDp = 74f,
            swipeExtDp = 102f,
            spaceSwipeDp = 58f,
            holdCancelDp = 19f,
            altDragDp = 18f
        )
        else -> GestureThresholdsDp(
            flickUpDp = 26f,
            swipeLeftDp = 54f,
            swipeExtDp = 78f,
            spaceSwipeDp = 42f,
            holdCancelDp = 14f,
            altDragDp = 14f
        )
    }

    fun computeBackspaceRepeatDelayMs(repeatIndex: Int): Long {
        val safeIdx = max(0, repeatIndex)
        return max(28L, (115.0 * 0.82.pow(safeIdx)).roundToLong())
    }

    fun resolveAltPopupAlign(col: Int, rowLength: Int, keyId: String): String {
        if (keyId == "comma" || col <= 1) return "left"
        if (keyId == "period" || (rowLength > 0 && col >= rowLength - 2)) return "right"
        return "center"
    }

    fun buildAltPopupDisplayChars(chars: List<String>, align: String): Pair<List<String>, Int> {
        if (chars.isEmpty()) return emptyList<String>() to 0
        return if (align == "right") {
            val reversed = chars.reversed()
            reversed to (reversed.size - 1)
        } else {
            chars to 0
        }
    }

    fun resolveAltPopupIndex(
        pointerX: Float,
        popupLeft: Float,
        popupWidth: Float,
        itemCount: Int,
        dxFromStart: Float,
        defaultIndex: Int = 0,
        dragActivationPx: Float = 14f
    ): Int {
        if (itemCount <= 1) return 0
        val clampedDefault = defaultIndex.coerceIn(0, itemCount - 1)
        if (abs(dxFromStart) < dragActivationPx || popupWidth <= 0f) return clampedDefault
        val ratio = (pointerX - popupLeft) / popupWidth
        return floor(ratio * itemCount).toInt().coerceIn(0, itemCount - 1)
    }

    private fun formatPopupChars(popup: List<String>, shiftActive: Boolean): List<String> {
        if (!shiftActive || popup.isEmpty()) return popup
        return popup.map { ch ->
            if (ch.length == 1 && ch[0].isLetter()) ch.uppercase() else ch
        }
    }

    fun buildKeyboardRows(
        isRussian: Boolean,
        isSymbols: Boolean,
        shiftActive: Boolean,
        langSwitchMode: LangSwitchMode,
        numberRowEnabled: Boolean = false,
        symbolsPage: Int = 0
    ): List<List<KeyDef>> {
        val showGlobe = langSwitchMode != LangSwitchMode.SWIPE
        val spaceWeight = if (showGlobe) 4.1f else 5.1f
        val spaceLabel = when (langSwitchMode) {
            LangSwitchMode.BUTTON -> if (isRussian) "Русский (ЙЦУКЕН)" else "English (QWERTY)"
            else -> if (isRussian) "◀ Русский · свайп RU/EN ▶" else "◀ English · swipe RU/EN ▶"
        }
        val commaPopup = if (isRussian) COMMA_POPUP_RU else COMMA_POPUP_EN
        val periodPopup = if (isRussian) PERIOD_POPUP_RU else PERIOD_POPUP_EN

        if (isSymbols) {
            val safePage = if (symbolsPage == 1) 1 else 0
            val pageRows = if (safePage == 0) {
                val top = if (numberRowEnabled) {
                    if (isRussian) SYM_EXTRA_ROW_RU else SYM_EXTRA_ROW_EN
                } else {
                    SYM_NUM_ROW
                }
                listOf(top) + buildSymbolsPage1Rows(isRussian)
            } else {
                buildSymbolsPage2Rows(isRussian)
            }

            val rows = mutableListOf<MutableList<KeyDef>>()
            if (numberRowEnabled) {
                rows.add(
                    SYM_NUM_ROW.map { spec ->
                        KeyDef(
                            id = "sym-numrow-${spec.ch}",
                            label = spec.ch,
                            popupChars = spec.popup,
                            type = KeyType.CHAR,
                            isNumberRow = true
                        )
                    }.toMutableList()
                )
            }

            val lastPageIdx = pageRows.lastIndex
            pageRows.forEachIndexed { rIdx, row ->
                val list = row.map { spec ->
                    KeyDef("sym-p${safePage}-${rIdx}-${spec.ch}", spec.ch, popupChars = spec.popup)
                }.toMutableList()
                if (rIdx == lastPageIdx) {
                    list.add(
                        0,
                        KeyDef(
                            id = "sym-page",
                            label = if (safePage == 0) "1/2" else "2/2",
                            weight = 1.4f,
                            type = KeyType.SYMPAGE
                        )
                    )
                    list.add(KeyDef("backspace", "⌫", weight = 1.4f, type = KeyType.BACKSPACE))
                }
                rows.add(list)
            }

            val bottom = mutableListOf(
                KeyDef("layer", if (isRussian) "АБВ" else "ABC", weight = 1.4f, type = KeyType.LAYER),
                KeyDef("comma", ",", popupChars = commaPopup, weight = 0.9f, type = KeyType.CHAR)
            )
            if (showGlobe) {
                bottom.add(KeyDef("globe", if (isRussian) "RU" else "EN", weight = 1.0f, type = KeyType.GLOBE))
            }
            bottom.add(KeyDef("space", spaceLabel, weight = spaceWeight, type = KeyType.SPACE))
            bottom.add(KeyDef("period", ".", popupChars = periodPopup, weight = 0.9f, type = KeyType.CHAR))
            bottom.add(KeyDef("enter", "↵", weight = 1.5f, type = KeyType.ENTER))
            rows.add(bottom)
            return rows
        }

        val rows = mutableListOf<MutableList<KeyDef>>()
        if (numberRowEnabled) {
            rows.add(
                SYM_NUM_ROW.map { spec ->
                    KeyDef(
                        id = "numrow-${spec.ch}",
                        label = spec.ch,
                        popupChars = spec.popup,
                        type = KeyType.CHAR,
                        isNumberRow = true
                    )
                }.toMutableList()
            )
        }
        val src = if (isRussian) RU_ROWS else EN_ROWS
        src.forEachIndexed { rIdx, row ->
            val hideTopRowDigits = numberRowEnabled && rIdx == 0
            val list = row.map { spec ->
                val baseAlt = if (hideTopRowDigits && spec.alt != null && spec.alt.length == 1 && spec.alt[0].isDigit()) {
                    if (spec.ch == "е") "ё" else null
                } else spec.alt
                val effectiveAlt = if (shiftActive && baseAlt != null && baseAlt.length == 1 && baseAlt[0].isLetter()) {
                    baseAlt.uppercase()
                } else baseAlt
                val rawPopup = spec.popup.ifEmpty { if (spec.alt != null) listOf(spec.alt) else emptyList() }
                val filteredPopup = if (hideTopRowDigits) {
                    rawPopup.filterNot { it.length == 1 && it[0].isDigit() }
                } else rawPopup
                KeyDef(
                    id = spec.ch,
                    label = if (shiftActive) spec.ch.uppercase() else spec.ch,
                    altChar = effectiveAlt,
                    popupChars = formatPopupChars(filteredPopup, shiftActive),
                    type = KeyType.CHAR
                )
            }.toMutableList()
            if (rIdx == 2) {
                val edgeWeight = if (isRussian) 1.2f else 1.4f
                list.add(0, KeyDef("shift", "⇧", weight = edgeWeight, type = KeyType.SHIFT))
                list.add(KeyDef("backspace", "⌫", weight = edgeWeight, type = KeyType.BACKSPACE))
            }
            rows.add(list)
        }

        val bottom = mutableListOf(
            KeyDef("layer", "?123", weight = 1.4f, type = KeyType.LAYER),
            KeyDef("comma", ",", popupChars = commaPopup, weight = 0.9f, type = KeyType.CHAR)
        )
        if (showGlobe) {
            bottom.add(KeyDef("globe", if (isRussian) "RU" else "EN", weight = 1.0f, type = KeyType.GLOBE))
        }
        bottom.add(KeyDef("space", spaceLabel, weight = spaceWeight, type = KeyType.SPACE))
        bottom.add(KeyDef("period", ".", popupChars = periodPopup, weight = 0.9f, type = KeyType.CHAR))
        bottom.add(KeyDef("enter", "↵", weight = 1.5f, type = KeyType.ENTER))
        rows.add(bottom)
        return rows
    }

    private val OTP_HINT_REGEX = Regex(
        "(otp|2fa|one[- ]?time|verification|pin\\b|одноразов|код подтверж|смс[- ]?код)",
        RegexOption.IGNORE_CASE
    )

    fun resolveInputPolicy(info: EditorInfo?): InputPolicy {
        if (info == null) return InputPolicy()
        val inputType = info.inputType
        val imeOptions = info.imeOptions
        val typeClass = inputType and InputType.TYPE_MASK_CLASS
        val variation = inputType and InputType.TYPE_MASK_VARIATION
        val flags = inputType and InputType.TYPE_MASK_FLAGS

        val isIncognito = (imeOptions and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0
        val isPassword = (typeClass == InputType.TYPE_CLASS_TEXT && (
            variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            )) || (typeClass == InputType.TYPE_CLASS_NUMBER &&
            variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD)

        if (isPassword) {
            return InputPolicy(
                fieldKind = "password",
                allowSuggestions = false,
                allowT9Decoding = false,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = false,
                allowDoubleSpacePeriod = false,
                allowSmartPunctuation = false,
                allowEmojiPrediction = false,
                allowClipboardRecord = false,
                preferNumpad = (typeClass == InputType.TYPE_CLASS_NUMBER),
                isIncognito = isIncognito,
                stripNotice = "Пароль · подсказки, автокоррект и обучение отключены"
            )
        }

        val hintBlob = buildString {
            info.hintText?.let { append(it).append(' ') }
            info.fieldName?.let { append(it).append(' ') }
            info.label?.let { append(it).append(' ') }
            info.extras?.getString("autofillHints")?.let { append(it).append(' ') }
        }
        val isOtpHint = hintBlob.isNotBlank() && OTP_HINT_REGEX.containsMatchIn(hintBlob)
        val isNumericOrPhone = typeClass == InputType.TYPE_CLASS_NUMBER ||
            typeClass == InputType.TYPE_CLASS_PHONE ||
            typeClass == InputType.TYPE_CLASS_DATETIME

        if (isNumericOrPhone || isOtpHint) {
            return InputPolicy(
                fieldKind = if (isOtpHint) "otp" else "numeric",
                allowSuggestions = false,
                allowT9Decoding = false,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = false,
                allowDoubleSpacePeriod = false,
                allowSmartPunctuation = false,
                allowEmojiPrediction = false,
                allowClipboardRecord = false,
                preferNumpad = (typeClass == InputType.TYPE_CLASS_NUMBER ||
                    typeClass == InputType.TYPE_CLASS_PHONE),
                isIncognito = isIncognito,
                stripNotice = if (isOtpHint) {
                    "Одноразовый код · подсказки и обучение отключены"
                } else {
                    "Числовое поле · подсказки и автокоррект отключены"
                }
            )
        }

        val noSuggestions = typeClass == InputType.TYPE_CLASS_TEXT &&
            (flags and InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS) != 0
        val isUrl = typeClass == InputType.TYPE_CLASS_TEXT &&
            variation == InputType.TYPE_TEXT_VARIATION_URI
        val isEmail = typeClass == InputType.TYPE_CLASS_TEXT && (
            variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
                variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
            )
        val isUriOrEmail = isUrl || isEmail
        val resolvedKind = when {
            isEmail -> "email"
            isUrl -> "url"
            else -> "standard"
        }

        if (noSuggestions) {
            return InputPolicy(
                fieldKind = resolvedKind,
                allowSuggestions = false,
                allowT9Decoding = true,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = !isUriOrEmail,
                allowDoubleSpacePeriod = !isUriOrEmail,
                allowSmartPunctuation = !isUriOrEmail,
                allowEmojiPrediction = false,
                allowClipboardRecord = !isIncognito,
                preferNumpad = false,
                isIncognito = isIncognito,
                stripNotice = if (isIncognito) {
                    "Приватный ввод · подсказки и обучение отключены"
                } else {
                    "Подсказки отключены для этого поля"
                }
            )
        }

        if (isIncognito) {
            return InputPolicy(
                fieldKind = resolvedKind,
                allowSuggestions = true,
                allowAutocorrect = !isUriOrEmail,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = !isUriOrEmail,
                allowDoubleSpacePeriod = !isUriOrEmail,
                allowSmartPunctuation = !isUriOrEmail,
                allowEmojiPrediction = !isUriOrEmail,
                allowClipboardRecord = false,
                preferNumpad = false,
                isIncognito = true,
                stripNotice = "Приватный ввод · обучение, личный словарь и ИИ отключены"
            )
        }

        if (isUriOrEmail) {
            return InputPolicy(
                fieldKind = resolvedKind,
                allowSuggestions = true,
                allowAutocorrect = false,
                allowLearning = false,
                allowUserDictionary = false,
                allowAi = false,
                allowAutoCapitalize = false,
                allowDoubleSpacePeriod = false,
                allowSmartPunctuation = false,
                allowEmojiPrediction = false,
                allowClipboardRecord = true,
                preferNumpad = false,
                isIncognito = false,
                stripNotice = if (isUrl) {
                    "Адресная строка · автокоррект отключён"
                } else {
                    "Поле email · автокоррект отключён"
                }
            )
        }

        return InputPolicy()
    }

    private val CONTEXTUAL_EMAIL_DOMAINS_RU = listOf(
        ".ru", "@gmail.com", "@yandex.ru", "@mail.ru",
        "@vk.com", "@ya.ru", "@bk.ru", "@inbox.ru",
        "@list.ru", "@rambler.ru", "@icloud.com", "@outlook.com"
    )
    private val CONTEXTUAL_EMAIL_DOMAINS_EN = listOf(
        ".com", "@gmail.com", "@outlook.com", "@yahoo.com",
        "@icloud.com", "@hotmail.com", "@proton.me", "@live.com",
        "@me.com", "@yandex.ru", "@mail.ru", ".org"
    )
    private val CONTEXTUAL_URL_DOMAINS_RU = listOf(
        ".ru", ".com", ".рф", ".org",
        ".net", ".io", ".su", ".dev",
        ".info", ".me", ".app", "www."
    )
    private val CONTEXTUAL_URL_DOMAINS_EN = listOf(
        ".com", ".org", ".net", ".io",
        ".dev", ".ai", ".app", ".co",
        ".ru", ".edu", ".uk", "www."
    )

    fun getContextualDotPopupChars(fieldKind: String, isRussian: Boolean): List<String> =
        when (fieldKind) {
            "email" -> if (isRussian) CONTEXTUAL_EMAIL_DOMAINS_RU else CONTEXTUAL_EMAIL_DOMAINS_EN
            "url" -> if (isRussian) CONTEXTUAL_URL_DOMAINS_RU else CONTEXTUAL_URL_DOMAINS_EN
            else -> emptyList()
        }

    fun applyContextualDomainInsert(beforeCursor: String, picked: String): String {
        if (picked.isEmpty()) return picked
        if (picked.startsWith("@") && beforeCursor.endsWith("@")) return picked.drop(1)
        if (picked.startsWith(".") && beforeCursor.endsWith(".")) return picked.drop(1)
        return picked
    }

    private val CLIPBOARD_TEMPLATE_VAR_REGEX = Regex("\\{(date|time|datetime|year|weekday)\\}", RegexOption.IGNORE_CASE)
    private val RU_WEEKDAYS_SHORT = arrayOf("вс", "пн", "вт", "ср", "чт", "пт", "сб")
    private val EN_WEEKDAYS_SHORT = arrayOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

    fun hasTemplateVariables(text: String): Boolean =
        CLIPBOARD_TEMPLATE_VAR_REGEX.containsMatchIn(text)

    fun expandClipboardTemplate(
        text: String,
        nowMs: Long = System.currentTimeMillis(),
        isRussian: Boolean = true
    ): String {
        if (!hasTemplateVariables(text)) return text
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = nowMs }
        val day = cal.get(java.util.Calendar.DAY_OF_MONTH)
        val month = cal.get(java.util.Calendar.MONTH) + 1
        val year = cal.get(java.util.Calendar.YEAR)
        val hour = cal.get(java.util.Calendar.HOUR_OF_DAY)
        val minute = cal.get(java.util.Calendar.MINUTE)
        val dowIdx = (cal.get(java.util.Calendar.DAY_OF_WEEK) - java.util.Calendar.SUNDAY).coerceIn(0, 6)
        val dateStr = String.format(java.util.Locale.US, "%02d.%02d.%04d", day, month, year)
        val timeStr = String.format(java.util.Locale.US, "%02d:%02d", hour, minute)
        val yearStr = year.toString()
        val weekday = if (isRussian) RU_WEEKDAYS_SHORT[dowIdx] else EN_WEEKDAYS_SHORT[dowIdx]
        return CLIPBOARD_TEMPLATE_VAR_REGEX.replace(text) { m ->
            when (m.groupValues[1].lowercase(java.util.Locale.ROOT)) {
                "date" -> dateStr
                "time" -> timeStr
                "datetime" -> "$dateStr $timeStr"
                "year" -> yearStr
                "weekday" -> weekday
                else -> m.value
            }
        }
    }

    private val SELECTION_WRAP_PAIRS = mapOf(
        "«" to Pair("«", "»"),
        "»" to Pair("«", "»"),
        "\"" to Pair("\"", "\""),
        "'" to Pair("'", "'"),
        "“" to Pair("“", "”"),
        "”" to Pair("“", "”"),
        "(" to Pair("(", ")"),
        ")" to Pair("(", ")"),
        "[" to Pair("[", "]"),
        "]" to Pair("[", "]"),
        "{" to Pair("{", "}"),
        "}" to Pair("{", "}")
    )

    fun wrapSelectionWithPair(selected: String, ch: String): String? {
        if (selected.isEmpty() || ch.length != 1) return null
        val pair = SELECTION_WRAP_PAIRS[ch] ?: return null
        return pair.first + selected + pair.second
    }

    fun cycleSelectionCase(selected: String): String {
        if (selected.isEmpty()) return selected
        val lower = selected.lowercase()
        val upper = selected.uppercase()
        if (lower == upper) return selected
        val chars = lower.toCharArray()
        for (i in chars.indices) {
            val c = chars[i]
            if (c.lowercaseChar() != c.uppercaseChar()) {
                chars[i] = c.uppercaseChar()
                break
            }
        }
        val title = String(chars)
        return when {
            selected == upper -> lower
            selected == title -> upper
            selected == lower -> if (title != lower) title else upper
            else -> title
        }
    }

    data class SplitRow(
        val left: List<KeyDef>,
        val right: List<KeyDef>,
        val leftWeight: Float,
        val rightWeight: Float
    )

    data class KeyTypography(
        val fontScalePercent: Int,
        val subLabelFontPercent: Int,
        val fontScale: Float,
        val subLabelScale: Float,
        val subLabelMode: String,
        val showQwertyAltLabels: Boolean,
        val showT9PrimaryLetters: Boolean,
        val showT9SecondaryLegend: Boolean,
        val bold: Boolean
    )

    fun resolveKeyTypography(settings: BerrySettings): KeyTypography {
        val mainPct = settings.keyFontSizePercent.coerceIn(75, 135)
        val subPct = settings.keySubLabelFontPercent.coerceIn(70, 140)
        val mode = when (settings.keySubLabelMode) {
            "primary", "digits" -> settings.keySubLabelMode
            else -> "both"
        }
        return KeyTypography(
            fontScalePercent = mainPct,
            subLabelFontPercent = subPct,
            fontScale = mainPct / 100f,
            subLabelScale = subPct / 100f,
            subLabelMode = mode,
            showQwertyAltLabels = mode != "digits",
            showT9PrimaryLetters = mode != "digits",
            showT9SecondaryLegend = mode == "both",
            bold = settings.keyFontBold
        )
    }

    fun scaleKeyFont(baseSize: Float, scale: Float, minSize: Float, maxSize: Float): Float {
        val rounded = Math.round(baseSize * scale * 2f) / 2f
        return rounded.coerceIn(minSize, maxSize)
    }

    data class AccentPreset(
        val id: String,
        val name: String,
        val hex: String,
        val argb: Long
    )

    val ACCENT_PRESETS = listOf(
        AccentPreset("emerald", "Изумруд", "#00A878", 0xFF00A878L),
        AccentPreset("sapphire", "Сапфир", "#2563EB", 0xFF2563EBL),
        AccentPreset("cyan", "Бирюза", "#06B6D4", 0xFF06B6D4L),
        AccentPreset("crimson", "Малина", "#E11D48", 0xFFE11D48L),
        AccentPreset("amber", "Мандарин", "#F97316", 0xFFF97316L),
        AccentPreset("violet", "Ультра", "#7C3AED", 0xFF7C3AEDL),
        AccentPreset("rose", "Фуксия", "#EC4899", 0xFFEC4899L),
        AccentPreset("gold", "Золото", "#EAB308", 0xFFEAB308L)
    )

    data class AccentPalette(
        val primaryArgb: Long,
        val onPrimaryArgb: Long,
        val primaryContainerArgb: Long,
        val onPrimaryContainerArgb: Long,
        val flickBgArgb: Long,
        val flickTextArgb: Long
    )

    fun normalizeAccentHex(raw: String?): String? {
        if (raw == null) return null
        var cleaned = raw.trim()
        if (cleaned.isEmpty()) return null
        if (cleaned.startsWith("#")) cleaned = cleaned.substring(1)
        if (cleaned.length == 3 && cleaned.all { it.isDigit() || it in 'a'..'f' || it in 'A'..'F' }) {
            cleaned = buildString(6) {
                for (ch in cleaned) {
                    append(ch)
                    append(ch)
                }
            }
        }
        if (cleaned.length != 6 || !cleaned.all { it.isDigit() || it in 'a'..'f' || it in 'A'..'F' }) {
            return null
        }
        return "#" + cleaned.uppercase()
    }

    private fun parseHexToRgb(hex: String): Triple<Int, Int, Int> {
        val value = hex.substring(1).toInt(16)
        return Triple((value shr 16) and 0xFF, (value shr 8) and 0xFF, value and 0xFF)
    }

    private fun packArgb(r: Int, g: Int, b: Int): Long {
        val rr = r.coerceIn(0, 255).toLong()
        val gg = g.coerceIn(0, 255).toLong()
        val bb = b.coerceIn(0, 255).toLong()
        return (0xFFL shl 24) or (rr shl 16) or (gg shl 8) or bb
    }

    private fun mixRgb(a: Triple<Int, Int, Int>, b: Triple<Int, Int, Int>, t: Double): Triple<Int, Int, Int> {
        val k = t.coerceIn(0.0, 1.0)
        return Triple(
            Math.round(a.first + (b.first - a.first) * k).toInt().coerceIn(0, 255),
            Math.round(a.second + (b.second - a.second) * k).toInt().coerceIn(0, 255),
            Math.round(a.third + (b.third - a.third) * k).toInt().coerceIn(0, 255)
        )
    }

    private fun srgbToLinear(channel: Int): Double {
        val c = channel / 255.0
        return if (c <= 0.03928) c / 12.92 else java.lang.Math.pow((c + 0.055) / 1.055, 2.4)
    }

    fun relativeLuminance(argb: Long): Double {
        val r = ((argb shr 16) and 0xFFL).toInt()
        val g = ((argb shr 8) and 0xFFL).toInt()
        val b = (argb and 0xFFL).toInt()
        return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
    }

    fun contrastRatio(argbA: Long, argbB: Long): Double {
        val lumA = relativeLuminance(argbA)
        val lumB = relativeLuminance(argbB)
        val light = if (lumA >= lumB) lumA else lumB
        val dark = if (lumA >= lumB) lumB else lumA
        return (light + 0.05) / (dark + 0.05)
    }

    fun pickReadableOnArgb(bgArgb: Long): Long {
        val white = 0xFFFFFFFFL
        val dark = 0xFF111315L
        return if (contrastRatio(bgArgb, dark) >= contrastRatio(bgArgb, white)) dark else white
    }

    fun ensureReadableOnArgb(bgArgb: Long, preferredArgb: Long, minRatio: Double = 4.5): Long {
        return if (contrastRatio(bgArgb, preferredArgb) >= minRatio) preferredArgb else pickReadableOnArgb(bgArgb)
    }

    fun argbToHsl(argb: Long): Triple<Float, Float, Float> {
        val r = (((argb shr 16) and 0xFFL).toFloat()) / 255f
        val g = (((argb shr 8) and 0xFFL).toFloat()) / 255f
        val b = ((argb and 0xFFL).toFloat()) / 255f
        val max = maxOf(r, g, b)
        val min = minOf(r, g, b)
        val l = (max + min) / 2f
        val h: Float
        val s: Float
        if (max == min) {
            h = 0f
            s = 0f
        } else {
            val d = max - min
            s = if (l > 0.5f) d / (2f - max - min) else d / (max + min)
            val rawH = when (max) {
                r -> (g - b) / d + if (g < b) 6f else 0f
                g -> (b - r) / d + 2f
                else -> (r - g) / d + 4f
            }
            h = (rawH * 60f).let { if (it < 0f) it + 360f else it }
        }
        return Triple((Math.round(h) % 360).toFloat(), Math.round(s * 100f).toFloat(), Math.round(l * 100f).toFloat())
    }

    fun hslToArgb(h: Float, s: Float, l: Float): Long {
        val hue = ((h % 360f) + 360f) % 360f
        val sat = (s.coerceIn(0f, 100f)) / 100f
        val lig = (l.coerceIn(0f, 100f)) / 100f
        val c = (1f - kotlin.math.abs(2f * lig - 1f)) * sat
        val x = c * (1f - kotlin.math.abs((hue / 60f) % 2f - 1f))
        val m = lig - c / 2f
        val (rn, gn, bn) = when {
            hue < 60f -> Triple(c, x, 0f)
            hue < 120f -> Triple(x, c, 0f)
            hue < 180f -> Triple(0f, c, x)
            hue < 240f -> Triple(0f, x, c)
            hue < 300f -> Triple(x, 0f, c)
            else -> Triple(c, 0f, x)
        }
        return packArgb(
            Math.round((rn + m) * 255f),
            Math.round((gn + m) * 255f),
            Math.round((bn + m) * 255f)
        )
    }

    fun hslToHex(h: Float, s: Float, l: Float): String {
        val argb = hslToArgb(h, s, l)
        val r = ((argb shr 16) and 0xFFL).toInt()
        val g = ((argb shr 8) and 0xFFL).toInt()
        val b = (argb and 0xFFL).toInt()
        return String.format(java.util.Locale.US, "#%02X%02X%02X", r, g, b)
    }

    fun deriveAccentPalette(rawHex: String?, isDark: Boolean): AccentPalette? {
        val hex = normalizeAccentHex(rawHex) ?: return null
        val base = parseHexToRgb(hex)
        val white = Triple(255, 255, 255)
        val black = Triple(14, 16, 20)

        if (!isDark) {
            var primaryRgb = base
            var primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
            if (relativeLuminance(primaryArgb) > 0.42) {
                primaryRgb = mixRgb(base, black, 0.24)
                primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
            }
            val onPrimary = pickReadableOnArgb(primaryArgb)
            val contRgb = mixRgb(base, white, 0.78)
            val contArgb = packArgb(contRgb.first, contRgb.second, contRgb.third)
            val onContRgb = mixRgb(base, black, 0.72)
            val onContArgb = ensureReadableOnArgb(
                contArgb,
                packArgb(onContRgb.first, onContRgb.second, onContRgb.third),
                4.5
            )
            return AccentPalette(
                primaryArgb = primaryArgb,
                onPrimaryArgb = onPrimary,
                primaryContainerArgb = contArgb,
                onPrimaryContainerArgb = onContArgb,
                flickBgArgb = primaryArgb,
                flickTextArgb = onPrimary
            )
        }

        var primaryRgb = base
        var primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
        if (relativeLuminance(primaryArgb) < 0.16) {
            primaryRgb = mixRgb(base, white, 0.42)
            primaryArgb = packArgb(primaryRgb.first, primaryRgb.second, primaryRgb.third)
        }
        val onPrimary = pickReadableOnArgb(primaryArgb)
        val contRgb = mixRgb(base, black, 0.58)
        val contArgb = packArgb(contRgb.first, contRgb.second, contRgb.third)
        val onContRgb = mixRgb(base, white, 0.8)
        val onContArgb = ensureReadableOnArgb(
            contArgb,
            packArgb(onContRgb.first, onContRgb.second, onContRgb.third),
            4.5
        )
        return AccentPalette(
            primaryArgb = primaryArgb,
            onPrimaryArgb = onPrimary,
            primaryContainerArgb = contArgb,
            onPrimaryContainerArgb = onContArgb,
            flickBgArgb = primaryArgb,
            flickTextArgb = onPrimary
        )
    }

    data class FormFactorLayout(
        val compactLandscape: Boolean,
        val splitActive: Boolean,
        val effectiveOneHandedMode: String,
        val splitGapDp: Int
    )

    fun resolveFormFactorLayout(
        settings: BerrySettings,
        isLandscape: Boolean,
        isWideScreen: Boolean
    ): FormFactorLayout {
        val compactLandscape = settings.landscapeCompactMode == "on" ||
            (settings.landscapeCompactMode == "auto" && isLandscape)
        val clampedGap = settings.splitGapPx.coerceIn(24, 140)
        val canSplit = settings.keyboardLayoutMode != "t9"
        val wantsSplit = canSplit && (
            settings.splitLayoutMode == "on" ||
                (settings.splitLayoutMode == "auto" && (isLandscape || isWideScreen))
            )
        val splitActive = if (settings.splitLayoutMode == "on") {
            canSplit
        } else {
            wantsSplit && settings.oneHandedMode == "off"
        }
        val effectiveOneHandedMode = if (splitActive) "off" else settings.oneHandedMode
        return FormFactorLayout(
            compactLandscape = compactLandscape,
            splitActive = splitActive,
            effectiveOneHandedMode = effectiveOneHandedMode,
            splitGapDp = clampedGap
        )
    }

    fun splitRow(row: List<KeyDef>): SplitRow {
        if (row.size <= 1) {
            return SplitRow(
                left = row,
                right = emptyList(),
                leftWeight = row.sumOf { it.weight.toDouble() }.toFloat(),
                rightWeight = 1f
            )
        }
        val spaceIdx = row.indexOfFirst { it.type == KeyType.SPACE }
        if (spaceIdx != -1) {
            val spaceKey = row[spaceIdx]
            val before = row.subList(0, spaceIdx)
            val after = row.subList(spaceIdx + 1, row.size)
            val leftSpaceW = spaceKey.weight * 0.48f
            val rightSpaceW = spaceKey.weight * 0.52f
            val left = before + spaceKey.copy(id = "${spaceKey.id}-left", weight = leftSpaceW)
            val right = listOf(spaceKey.copy(id = "${spaceKey.id}-right", weight = rightSpaceW)) + after
            return SplitRow(
                left = left,
                right = right,
                leftWeight = left.sumOf { it.weight.toDouble() }.toFloat(),
                rightWeight = right.sumOf { it.weight.toDouble() }.toFloat()
            )
        }
        val splitIdx = when {
            row.all { it.isNumberRow } && row.size == 10 -> 5
            row.first().type == KeyType.SHIFT && row.last().type == KeyType.BACKSPACE -> 5
            row.size == 11 || row.size == 10 || row.size == 9 -> 5
            else -> (row.size + 1) / 2
        }
        val left = row.subList(0, splitIdx)
        val right = row.subList(splitIdx, row.size)
        return SplitRow(
            left = left,
            right = right,
            leftWeight = left.sumOf { it.weight.toDouble() }.toFloat(),
            rightWeight = right.sumOf { it.weight.toDouble() }.toFloat()
        )
    }

    fun resolveEnterAction(imeOptions: Int, inputType: Int): EnterAction {
        if ((imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0) {
            return EnterAction.ENTER
        }
        return when (imeOptions and EditorInfo.IME_MASK_ACTION) {
            EditorInfo.IME_ACTION_SEARCH -> EnterAction.SEARCH
            EditorInfo.IME_ACTION_SEND -> EnterAction.SEND
            EditorInfo.IME_ACTION_GO -> EnterAction.GO
            EditorInfo.IME_ACTION_NEXT -> EnterAction.NEXT
            EditorInfo.IME_ACTION_PREVIOUS -> EnterAction.PREVIOUS
            EditorInfo.IME_ACTION_DONE -> EnterAction.DONE
            else -> EnterAction.ENTER
        }
    }

    fun shouldAutoCapitalize(beforeCursor: String): Boolean {
        if (beforeCursor.isBlank()) return true
        if (Regex("\\n\\s*$").containsMatchIn(beforeCursor)) return true
        if (Regex("[.!?…]\\s+$").containsMatchIn(beforeCursor)) return true
        return false
    }

    fun isSmartPunctuation(ch: String): Boolean =
        ch.length == 1 && SMART_PUNCT_CHARS.contains(ch[0])

    fun computeSmartPunctuationEdit(
        beforeCursor: String,
        afterCursor: String,
        ch: String
    ): SmartEditDelta {
        if (!isSmartPunctuation(ch)) {
            return SmartEditDelta(0, ch, beforeCursor + ch)
        }
        var deleteLen = 0
        if (beforeCursor.isNotEmpty()) {
            var idx = beforeCursor.length - 1
            while (idx >= 0 && (beforeCursor[idx] == ' ' || beforeCursor[idx] == '\t')) {
                deleteLen++
                idx--
            }
            if (idx < 0 || beforeCursor[idx] == '\n' || beforeCursor[idx] == '\r') {
                deleteLen = 0
            }
        }
        val trimmedBefore = if (deleteLen > 0) beforeCursor.dropLast(deleteLen) else beforeCursor
        val addTrailingSpace = !(afterCursor.startsWith(" ") || afterCursor.startsWith("\t"))
        val suffix = if (addTrailingSpace) " " else ""
        val committed = ch + suffix
        return SmartEditDelta(
            deleteBefore = deleteLen,
            commitText = committed,
            expectedBefore = trimmedBefore + committed
        )
    }

    fun resolveTextShortcut(word: String, shortcuts: List<TextShortcut>): String? {
        val trimmed = word.trim()
        if (trimmed.isEmpty() || shortcuts.isEmpty()) return null
        val key = trimmed.lowercase()
        val match = shortcuts.firstOrNull { it.trigger == key } ?: return null
        val rep = match.replacement
        val looksLikeEmailOrUrl = rep.contains('@') || rep.contains("://") || rep.startsWith("http")
        val firstTyped = trimmed[0]
        return if (!looksLikeEmailOrUrl && firstTyped.isUpperCase() && rep.isNotEmpty() && rep[0].isLowerCase()) {
            rep[0].uppercaseChar() + rep.substring(1)
        } else {
            rep
        }
    }

    fun computeDoubleSpacePeriodDeleteCount(beforeCursor: String): Int {
        if (beforeCursor.isEmpty()) return 0
        var spaces = 0
        var idx = beforeCursor.length - 1
        while (idx >= 0 && beforeCursor[idx] == ' ' && spaces < 2) {
            spaces++
            idx--
        }
        if (spaces == 0 || idx < 0) return 0
        val prev = beforeCursor[idx]
        val validAnchor =
            prev.isLetterOrDigit() ||
                prev == ')' ||
                prev == '»' ||
                prev == '"' ||
                prev == '\'' ||
                prev == '%'
        return if (validAnchor) spaces else 0
    }

    fun canUndoAutocorrect(
        beforeCursor: String,
        pending: AutocorrectUndoState?
    ): Boolean {
        if (pending == null) return false
        val expectedSuffix = "${pending.correctedWord} "
        if (!beforeCursor.endsWith(expectedSuffix)) return false
        return beforeCursor.endsWith(pending.expectedTail)
    }

    fun extractToken(beforeCursor: String): Pair<String, String> {
        val m = Regex("([a-zA-Zа-яА-ЯёЁ-]+)$").find(beforeCursor)
        val cur = m?.value ?: ""
        val prefix = beforeCursor.dropLast(cur.length).trimEnd()
        val prev = Regex("([a-zA-Zа-яА-ЯёЁ-]+)$").find(prefix)?.value ?: ""
        return cur to prev
    }

    fun isKnownWord(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        externalWords: List<String> = emptyList()
    ): Boolean {
        val clean = rawWord.trim()
        if (clean.length < 2) return true
        val lower = clean.lowercase()
        val lexSet = (if (isRussian) activeRuIndex else activeEnIndex).wordSet
        if (lexSet.contains(lower)) return true
        val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
        if (extStore != null && extStore.contains(lower)) return true
        if (learned.any { it.trim().equals(lower, ignoreCase = true) }) return true
        if (externalWords.any { it.trim().equals(lower, ignoreCase = true) }) return true
        if (contacts.any { it.trim().equals(lower, ignoreCase = true) }) return true
        return false
    }

    fun resolveSpacebarLearnWord(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        userDictionaries: Boolean,
        hasAutocorrect: Boolean,
        externalWords: List<String> = emptyList()
    ): String? {
        val clean = rawWord.trim()
        if (clean.length < 2) return null
        if (!userDictionaries && !hasAutocorrect) return null
        if (isKnownWord(clean, isRussian, learned, contacts, externalWords)) return null
        return clean
    }

    const val MAX_APP_LAYOUT_PROFILES = 60

    private val TERMINAL_CODE_TOKENS = listOf(
        "com.termux", "termux", "termius", "juicessh", "connectbot",
        "jackpal.androidterm", "com.server.auditor", "ssh", "terminal",
        "console", "shell", "bash", "coder", "acode", "spck", "droidvim",
        "replit", "vscode", "github", "gitlab", "com.foxdebug.acode",
        "ru.iiec.pydroid", "com.rhmsoft.code", "com.vscodium", "com.qedit"
    )

    private val BROWSER_MESSENGER_RU_TOKENS = listOf(
        "chrome", "firefox", "fenix", "yandex.browser", "opera", "vivaldi",
        "brave", "duckduckgo", "kiwibrowser", "samsung.android.app.sbrowser",
        "microsoft.emmx", "mi.globalbrowser", "uc.browser", "torproject",
        "bromite", "cromite", "browser", "via.gp", "aloha", "soul",
        "yandex.searchplugin", "telegram", "ayugram", "exteragram",
        "nekogram", "plusmessenger", "whatsapp", "viber", "vkontakte",
        "vk.im", "max", "ok.android", "avito", "discord", "signal",
        "messenger", "icq", "tamtam", "imo", "mms", "messaging", "sms"
    )

    private val SHORT_BOUNDARY_APP_TOKENS = setOf(
        "ssh", "bash", "max", "icq", "imo", "mms", "sms", "soul"
    )

    private val NON_PKG_CHARS_REGEX = Regex("[^a-z0-9._-]+")

    private fun matchesAppToken(pkg: String, token: String): Boolean {
        return if (token in SHORT_BOUNDARY_APP_TOKENS) {
            Regex("(^|[._-])" + Regex.escape(token) + "([._-]|$)").containsMatchIn(pkg)
        } else {
            pkg.contains(token)
        }
    }

    fun normalizePackageName(raw: String?): String {
        if (raw.isNullOrBlank()) return ""
        val cleaned = raw.trim().lowercase()
            .replace(NON_PKG_CHARS_REGEX, "")
            .take(160)
        return if (cleaned.length >= 2) cleaned else ""
    }

    fun inferDefaultAppLang(rawPackageName: String?): String? {
        val pkg = normalizePackageName(rawPackageName)
        if (pkg.isEmpty()) return null
        if (TERMINAL_CODE_TOKENS.any { matchesAppToken(pkg, it) }) return "en"
        if (BROWSER_MESSENGER_RU_TOKENS.any { matchesAppToken(pkg, it) }) return "ru"
        return null
    }

    fun resolvePerAppProfile(
        packageName: String?,
        profiles: List<AppLayoutProfile>,
        enabled: Boolean,
        isIncognito: Boolean = false,
        fieldKind: String = "standard",
        fallbackIsRussian: Boolean = true,
        fallbackLayoutMode: String = "qwerty"
    ): ResolvedAppProfile? {
        if (!enabled) return null
        if (isIncognito) return null
        if (fieldKind == "password" || fieldKind == "otp") return null

        val pkg = normalizePackageName(packageName)
        if (pkg.isEmpty()) return null

        val saved = profiles.firstOrNull { normalizePackageName(it.packageName) == pkg }
        if (saved != null) {
            return ResolvedAppProfile(
                packageName = pkg,
                isRussian = saved.isRussian,
                layoutMode = if (saved.layoutMode == "t9") "t9" else "qwerty",
                source = "saved"
            )
        }

        val inferred = inferDefaultAppLang(pkg)
        if (inferred != null) {
            return ResolvedAppProfile(
                packageName = pkg,
                isRussian = (inferred == "ru"),
                layoutMode = if (fallbackLayoutMode == "t9") "t9" else "qwerty",
                source = "heuristic"
            )
        }

        return null
    }

    fun formatAppDisplayLabel(rawPackageName: String): String {
        val pkg = normalizePackageName(rawPackageName)
        if (pkg.isEmpty()) return "По умолчанию"
        return when (pkg) {
            "org.telegram.messenger" -> "Telegram"
            "com.radolyn.ayugram" -> "AyuGram"
            "com.android.chrome" -> "Chrome"
            "org.mozilla.firefox", "org.mozilla.fenix" -> "Firefox"
            "com.yandex.browser" -> "Яндекс Браузер"
            "com.termux" -> "Termux"
            "com.google.android.keep" -> "Заметки"
            else -> {
                val last = pkg.split('.').lastOrNull { it.isNotBlank() } ?: pkg
                last.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
            }
        }
    }

    val SOUND_PROFILE_IDS = listOf("blackberry", "nokia", "soft", "mechanical")
    const val DEFAULT_SOUND_PROFILE = "blackberry"

    fun normalizeSoundProfile(raw: String?): String {
        val clean = raw?.trim()?.lowercase().orEmpty()
        return if (clean in SOUND_PROFILE_IDS) clean else DEFAULT_SOUND_PROFILE
    }

    fun soundProfileLabel(raw: String?): String = when (normalizeSoundProfile(raw)) {
        "nokia" -> "Nokia"
        "soft" -> "Мягкий тап"
        "mechanical" -> "Механика"
        else -> "BlackBerry"
    }

    fun soundProfileDescription(raw: String?): String = when (normalizeSoundProfile(raw)) {
        "nokia" -> "Звонкий короткий тон кнопочного телефона"
        "soft" -> "Тихий и округлый отклик без резкости"
        "mechanical" -> "Лёгкий тактильный свитч с чётким кликом"
        else -> "Классический чёткий щелчок клавиши"
    }

    fun resolveSoundKeySpec(
        profileRaw: String?,
        roleRaw: String,
        specialKeyTones: Boolean = true
    ): SoundKeySpec {
        val profile = normalizeSoundProfile(profileRaw)
        val normalizedRole = when (roleRaw.trim().lowercase()) {
            "flick" -> "flick"
            "space" -> if (specialKeyTones) "space" else "standard"
            "enter" -> if (specialKeyTones) "enter" else "standard"
            "backspace", "delete" -> if (specialKeyTones) "backspace" else "standard"
            else -> "standard"
        }
        return when (profile) {
            "nokia" -> when (normalizedRole) {
                "flick" -> SoundKeySpec(2450.0, 4600.0, 11, 350.0, 0.30, 0.82f, 1.04f)
                "space" -> SoundKeySpec(1120.0, 2240.0, 18, 250.0, 0.28, 1.05f, 0.96f)
                "enter" -> SoundKeySpec(1520.0, 3040.0, 17, 260.0, 0.32, 1.02f, 1.0f)
                "backspace" -> SoundKeySpec(1320.0, 2640.0, 12, 360.0, 0.22, 0.86f, 0.94f)
                else -> SoundKeySpec(1950.0, 3900.0, 14, 320.0, 0.35, 0.95f, 1.0f)
            }
            "soft" -> when (normalizedRole) {
                "flick" -> SoundKeySpec(980.0, 1780.0, 10, 340.0, 0.06, 0.68f, 1.0f)
                "space" -> SoundKeySpec(420.0, 780.0, 20, 220.0, 0.05, 0.92f, 0.92f)
                "enter" -> SoundKeySpec(540.0, 1020.0, 17, 240.0, 0.07, 0.86f, 0.96f)
                "backspace" -> SoundKeySpec(480.0, 860.0, 12, 340.0, 0.04, 0.72f, 0.95f)
                else -> SoundKeySpec(680.0, 1260.0, 14, 290.0, 0.08, 0.78f, 1.0f)
            }
            "mechanical" -> when (normalizedRole) {
                "flick" -> SoundKeySpec(2150.0, 4300.0, 13, 270.0, 0.68, 0.86f, 1.04f)
                "space" -> SoundKeySpec(640.0, 1750.0, 26, 185.0, 0.72, 1.15f, 0.90f)
                "enter" -> SoundKeySpec(880.0, 2320.0, 22, 205.0, 0.76, 1.08f, 0.95f)
                "backspace" -> SoundKeySpec(1180.0, 2760.0, 16, 260.0, 0.62, 0.94f, 0.97f)
                else -> SoundKeySpec(1620.0, 3560.0, 19, 230.0, 0.78, 1.0f, 1.0f)
            }
            else -> when (normalizedRole) {
                "flick" -> SoundKeySpec(1850.0, 3400.0, 12, 280.0, 0.55, 0.85f, 1.0f)
                "space" -> SoundKeySpec(760.0, 1480.0, 22, 210.0, 0.42, 1.12f, 0.94f)
                "enter" -> SoundKeySpec(1020.0, 2150.0, 19, 240.0, 0.50, 1.05f, 0.98f)
                "backspace" -> SoundKeySpec(980.0, 1820.0, 14, 310.0, 0.36, 0.90f, 0.96f)
                else -> SoundKeySpec(1350.0, 2900.0, 16, 280.0, 0.55, 1.0f, 1.0f)
            }
        }
    }

    fun soundWavFileName(profileRaw: String?, roleRaw: String): String {
        val profile = normalizeSoundProfile(profileRaw)
        val role = when (roleRaw.trim().lowercase()) {
            "flick" -> "flick"
            "space" -> "space"
            "enter" -> "enter"
            "backspace", "delete" -> "backspace"
            else -> "standard"
        }
        return when {
            profile == "blackberry" && role == "standard" -> "berry_click.wav"
            profile == "blackberry" && role == "flick" -> "berry_tick.wav"
            else -> "berry_${profile}_${role}.wav"
        }
    }

    const val TOUCH_OFFSET_MIN = -12f
    const val TOUCH_OFFSET_MAX = 12f
    const val TOUCH_CALIBRATION_MIN_ACTIVE_OFFSET = 0.25f
    const val TOUCH_CALIBRATION_MAX_SAMPLES = 5000

    fun clampTouchOffset(raw: Float): Float {
        if (!raw.isFinite()) return 0f
        val clamped = raw.coerceIn(TOUCH_OFFSET_MIN, TOUCH_OFFSET_MAX)
        val rounded = kotlin.math.round(clamped * 2f) / 2f
        return if (rounded == -0f) 0f else rounded
    }

    fun clampTouchCalibrationSamples(raw: Int): Int =
        raw.coerceIn(0, TOUCH_CALIBRATION_MAX_SAMPLES)

    fun applyTouchBiasSample(
        current: TouchCalibrationState,
        dxDp: Float,
        dyDp: Float,
        keyWidthDp: Float,
        keyHeightDp: Float
    ): TouchCalibrationState {
        if (!dxDp.isFinite() || !dyDp.isFinite() || keyWidthDp <= 4f || keyHeightDp <= 4f) {
            return current
        }
        if (abs(dxDp) > keyWidthDp * 0.65f || abs(dyDp) > keyHeightDp * 0.65f) {
            return current
        }
        val count = clampTouchCalibrationSamples(current.sampleCount)
        val alpha = if (count < 20) (1f / (count + 1)).coerceIn(0.06f, 0.25f) else 0.05f
        val nextX = (current.offsetX + (dxDp - current.offsetX) * alpha).coerceIn(TOUCH_OFFSET_MIN, TOUCH_OFFSET_MAX)
        val nextY = (current.offsetY + (dyDp - current.offsetY) * alpha).coerceIn(TOUCH_OFFSET_MIN, TOUCH_OFFSET_MAX)
        return TouchCalibrationState(
            offsetX = kotlin.math.round(nextX * 100f) / 100f,
            offsetY = kotlin.math.round(nextY * 100f) / 100f,
            sampleCount = (count + 1).coerceAtMost(TOUCH_CALIBRATION_MAX_SAMPLES)
        )
    }

    fun computeGuidedCalibrationOffset(samplesDp: List<Pair<Float, Float>>): TouchCalibrationState? {
        val valid = samplesDp.filter { (dx, dy) ->
            dx.isFinite() && dy.isFinite() && abs(dx) <= 32f && abs(dy) <= 32f
        }
        if (valid.isEmpty()) return null

        fun trimmedMean(values: List<Float>): Float {
            val sorted = values.sorted()
            val slice = if (sorted.size >= 6) sorted.subList(1, sorted.size - 1) else sorted
            return slice.sum() / slice.size.toFloat()
        }

        return TouchCalibrationState(
            offsetX = clampTouchOffset(trimmedMean(valid.map { it.first })),
            offsetY = clampTouchOffset(trimmedMean(valid.map { it.second })),
            sampleCount = clampTouchCalibrationSamples(valid.size)
        )
    }

    fun resolveCalibratedKeyChar(
        touchX: Float,
        touchY: Float,
        keyCenters: Map<Char, Pair<Float, Float>>,
        keySizes: Map<Char, Pair<Float, Float>>,
        offsetXPx: Float,
        offsetYPx: Float,
        enabled: Boolean,
        fallbackChar: Char,
        defaultKeyWidth: Float = 80f,
        defaultKeyHeight: Float = 110f
    ): Char {
        if (!enabled || keyCenters.isEmpty()) return fallbackChar
        if (abs(offsetXPx) < 0.75f && abs(offsetYPx) < 0.75f) return fallbackChar

        val adjX = touchX - offsetXPx
        val adjY = touchY - offsetYPx

        var bestChar = fallbackChar
        var bestDist = Float.MAX_VALUE
        for ((ch, center) in keyCenters) {
            val sz = keySizes[ch]
            val kw = (sz?.first ?: defaultKeyWidth).coerceAtLeast(8f)
            val kh = (sz?.second ?: defaultKeyHeight).coerceAtLeast(8f)
            val nx = (adjX - center.first) / kw
            val ny = (adjY - center.second) / kh
            if (abs(nx) > 0.72f || abs(ny) > 0.72f) continue
            val dist = nx * nx + ny * ny
            if (dist < bestDist) {
                bestDist = dist
                bestChar = ch
            }
        }
        return bestChar
    }

    fun formatTouchBiasSummary(offsetX: Float, offsetY: Float, enabled: Boolean): String {
        if (!enabled) return "Выкл"
        val ox = clampTouchOffset(offsetX)
        val oy = clampTouchOffset(offsetY)
        if (abs(ox) < 0.25f && abs(oy) < 0.25f) return "По центру"
        fun fmt(v: Float): String = (if (v > 0f) "+" else "") + String.format(java.util.Locale.US, "%.1f", v)
        return "X ${fmt(ox)} · Y ${fmt(oy)} dp"
    }

    fun describeTouchBiasDirection(offsetX: Float, offsetY: Float): String {
        val ox = clampTouchOffset(offsetX)
        val oy = clampTouchOffset(offsetY)
        val parts = ArrayList<String>(2)
        if (ox <= -0.5f) parts.add("левее") else if (ox >= 0.5f) parts.add("правее")
        if (oy <= -0.5f) parts.add("выше") else if (oy >= 0.5f) parts.add("ниже")
        return if (parts.isEmpty()) "Касания точно по центру клавиши"
        else "Палец обычно попадает ${parts.joinToString(" и ")} центра"
    }

    fun correctTypo(
        rawWord: String,
        isRussian: Boolean,
        learned: List<String>,
        contacts: List<String>,
        shiftMode: String = "off",
        externalWords: List<String> = emptyList(),
        blockedWords: Set<String> = emptySet()
    ): String? {
        if (rawWord.length < 2) return null
        val lower = rawWord.lowercase()
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        fun isBlocked(w: String): Boolean = blocked.isNotEmpty() && blocked.contains(w.trim().lowercase())
        val typoMap = if (isRussian) RU_TYPOS else EN_TYPOS
        val direct = typoMap[lower]
        if (direct != null && !isBlocked(direct)) return matchCase(rawWord, direct, shiftMode)

        val index = if (isRussian) activeRuIndex else activeEnIndex
        val lexSet = index.wordSet
        val lexicon = index.words
        val masks = index.masks
        val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
        val converted = convertWrongLayout(lower, isRussian)
        if (isKnownWord(rawWord, isRussian, learned, contacts, externalWords)) {
            return null
        }
        if (converted.isNotEmpty() && !isBlocked(converted) && (lexSet.contains(converted) ||
                (extStore != null && extStore.contains(converted)) ||
                learned.any { it.equals(converted, ignoreCase = true) } ||
                externalWords.any { it.equals(converted, ignoreCase = true) } ||
                contacts.any { it.equals(converted, ignoreCase = true) })
        ) {
            return matchCase(rawWord, converted, shiftMode)
        }

        if (lower.length < 3) return null
        val bucket = index.byFirstChar[lower[0]].orEmpty()
        val isPrefix = bucket.any { !isBlocked(it) && it.startsWith(lower) } ||
            (extStore != null && extStore.hasPrefix(lower)) ||
            learned.any { !isBlocked(it) && it.lowercase().startsWith(lower) } ||
            externalWords.any { !isBlocked(it) && it.lowercase().startsWith(lower) } ||
            contacts.any { !isBlocked(it) && it.lowercase().startsWith(lower) }
        if (isPrefix) return null

        val priority = (learned + externalWords + contacts).filterNot { isBlocked(it) }
        val maxAllowed = if (lower.length <= 4) 1 else 2
        val lowerMask = computeWordMask(lower)
        var best: String? = null
        var bestDist = Int.MAX_VALUE

        for (cand in priority) {
            val cl = cand.lowercase()
            if (abs(cl.length - lower.length) > maxAllowed) continue
            val cm = computeWordMask(cl)
            if (Integer.bitCount(lowerMask and cm.inv()) > maxAllowed ||
                Integer.bitCount(cm and lowerMask.inv()) > maxAllowed
            ) continue
            val d = editDistance(lower, cl)
            if (d in 1..maxAllowed && d < bestDist) {
                bestDist = d
                best = cand
                if (d == 1) break
            }
        }
        if (bestDist > 1) {
            for (i in lexicon.indices) {
                val cand = lexicon[i]
                if (isBlocked(cand)) continue
                if (abs(cand.length - lower.length) > maxAllowed) continue
                val cm = masks[i]
                if (Integer.bitCount(lowerMask and cm.inv()) > maxAllowed ||
                    Integer.bitCount(cm and lowerMask.inv()) > maxAllowed
                ) continue
                val d = editDistance(lower, cand)
                if (d in 1..maxAllowed && d < bestDist) {
                    bestDist = d
                    best = cand
                    if (d == 1) break
                }
            }
        }
        if (best == null && lower.length >= 5) {
            var bestPrefixScore = Int.MAX_VALUE
            for (cand in priority) {
                val cl = cand.lowercase()
                if (cl.length < 5 || cl.length >= lower.length) continue
                val tailLen = lower.length - cl.length
                if (tailLen > 3) continue
                val cm = computeWordMask(cl)
                if (Integer.bitCount(cm and lowerMask.inv()) > 1) continue
                val d = editDistance(lower.take(cl.length), cl)
                if (d <= 1) {
                    val score = d * 10 + tailLen
                    if (score < bestPrefixScore) {
                        bestPrefixScore = score
                        best = cand
                    }
                }
            }
            if (best == null) {
                for (i in lexicon.indices) {
                    val cand = lexicon[i]
                    if (isBlocked(cand)) continue
                    if (cand.length < 5 || cand.length >= lower.length) continue
                    val tailLen = lower.length - cand.length
                    if (tailLen > 3) continue
                    if (Integer.bitCount(masks[i] and lowerMask.inv()) > 1) continue
                    val d = editDistance(lower.take(cand.length), cand)
                    if (d <= 1) {
                        val score = d * 10 + tailLen
                        if (score < bestPrefixScore) {
                            bestPrefixScore = score
                            best = cand
                            if (d == 0 && tailLen == 1) break
                        }
                    }
                }
            }
        }
        return best?.let { matchCase(rawWord, it, shiftMode) }
    }

    private fun predictXt9Sloppy(
        prefix: String,
        isRussian: Boolean,
        index: LexiconIndex,
        learned: List<String>,
        externalWords: List<String>,
        contacts: List<String>,
        bigramBoosts: Map<String, Int>,
        limit: Int = 6
    ): List<Pair<String, Int>> {
        val lower = prefix.lowercase()
        if (lower.length < 2 || lower.length > 16) return emptyList()

        data class Beam(val node: Int, val penalty: Float)
        var beam = ArrayList<Beam>(48)
        beam.add(Beam(0, 0f))

        for (stepIdx in 0 until lower.length) {
            val typed = lower[stepIdx]
            val isFirst = stepIdx == 0
            val nextBest = HashMap<Int, Float>(64)

            fun pushState(node: Int, penalty: Float) {
                if (penalty > 2.4f) return
                val existing = nextBest[node]
                if (existing == null || penalty < existing) nextBest[node] = penalty
            }

            for (st in beam) {
                var chIdx = index.trieFirstChild[st.node]
                while (chIdx != -1) {
                    val edgeCh = index.trieChars[chIdx]
                    if (edgeCh == typed) {
                        pushState(chIdx, st.penalty)
                    } else {
                        val dist = getKeyDistance(typed, edgeCh, isRussian)
                        val maxD = if (isFirst) 1.35f else 1.85f
                        if (dist <= maxD) {
                            pushState(chIdx, st.penalty + (if (isFirst) 1.1f else 0.72f) + dist * 0.42f)
                        }
                    }
                    // Skip one missing letter in typed prefix
                    if (!isFirst && st.penalty <= 1.25f) {
                        var skipChild = index.trieFirstChild[chIdx]
                        while (skipChild != -1) {
                            if (index.trieChars[skipChild] == typed) {
                                pushState(skipChild, st.penalty + 1.12f)
                                break
                            }
                            skipChild = index.trieNextSibling[skipChild]
                        }
                    }
                    chIdx = index.trieNextSibling[chIdx]
                }
                // Tolerate extra accidental letter in typed prefix
                if (!isFirst && st.penalty <= 1.2f) {
                    pushState(st.node, st.penalty + 1.18f)
                }
            }
            if (nextBest.isEmpty()) break
            val sorted = nextBest.entries.sortedBy { it.value }.take(44)
            beam = ArrayList(sorted.size)
            for (e in sorted) beam.add(Beam(e.key, e.value))
        }

        val scored = HashMap<String, Int>(24)
        fun pushCandidate(word: String, sc: Int) {
            val existing = scored[word]
            if (existing == null || sc > existing) scored[word] = sc
        }

        for (st in beam) {
            val exactWi = index.trieWordIdx[st.node]
            if (exactWi >= 0) {
                val w = index.words[exactWi]
                val freqBonus = max(0f, 12f - exactWi * 0.002f)
                val bg = if ((bigramBoosts[w] ?: 0) > 0) 14 else 0
                val score = (98f - st.penalty * 14f + freqBonus + bg).toInt()
                pushCandidate(w, score)
            }
            for (wi in index.trieTopWords[st.node]) {
                val w = index.words[wi]
                val freqBonus = max(0f, 10f - wi * 0.002f)
                val bg = if ((bigramBoosts[w] ?: 0) > 0) 14 else 0
                val exactBonus = if (st.penalty == 0f) 5f else 0f
                val score = (93f - st.penalty * 14f + freqBonus + bg + exactBonus).toInt()
                pushCandidate(w, score)
            }
        }

        val lowerMask = computeWordMask(lower)
        fun scanPersonal(list: List<String>, baseScore: Int) {
            for (raw in list) {
                val cl = raw.trim().lowercase()
                if (cl.length < lower.length || cl.length > lower.length + 5) continue
                if (cl.startsWith(lower)) {
                    pushCandidate(raw.trim(), baseScore)
                    continue
                }
                if (abs(cl.length - lower.length) <= 1 && lower.length >= 2) {
                    val cm = computeWordMask(cl)
                    if (Integer.bitCount(lowerMask and cm.inv()) <= 1) {
                        val d = editDistance(lower, cl.take(lower.length))
                        if (d <= 1) pushCandidate(raw.trim(), baseScore - 8)
                    }
                }
            }
        }
        scanPersonal(learned, 104)
        scanPersonal(externalWords, 97)
        val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
        if (extStore != null) {
            for (w in extStore.prefixMatches(lower, limit = 8, excludeExact = false)) {
                pushCandidate(w, 84)
            }
        }
        scanPersonal(contacts, 96)

        return scored.entries
            .sortedByDescending { it.value }
            .take(limit)
            .map { it.key to it.value }
    }

    fun predictT9(
        digits: String,
        isRussian: Boolean,
        shiftMode: String = "off",
        prevWord: String = "",
        aiWords: List<String> = emptyList(),
        learnedWords: List<String> = emptyList(),
        externalWords: List<String> = emptyList(),
        contactNames: List<String> = emptyList(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        userDictionaries: Boolean = true,
        limit: Int = 8,
        blockedWords: Set<String> = emptySet()
    ): List<T9Candidate> {
        val cleanDigits = digits.filter { it in '2'..'9' }
        if (cleanDigits.isEmpty()) return emptyList()

        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val prevLower = prevWord.trim().lowercase()
        val staticBigrams = (if (isRussian) RU_BIGRAMS else EN_BIGRAMS)[prevLower].orEmpty()
        val learnedBgMap = if (userDictionaries) learnedBigrams[prevLower].orEmpty() else emptyMap()
        val results = LinkedHashMap<String, T9Candidate>()

        fun addCandidate(rawWord: String, score: Int, isBigram: Boolean = false) {
            val formatted = if (shiftMode == "caps") {
                rawWord.uppercase()
            } else if (shiftMode == "once") {
                capitalizeFirst(rawWord)
            } else rawWord
            val key = formatted.lowercase()
            if (blocked.isNotEmpty() && blocked.contains(key)) return
            val prev = results[key]
            if (prev == null || score > prev.score) {
                results[key] = T9Candidate(formatted, score, isBigram || prev?.isBigram == true)
            }
        }

        // 1. AI words matching this T9 digit sequence
        aiWords.forEachIndexed { idx, w ->
            val trimmed = w.trim()
            if (trimmed.isNotEmpty() && !trimmed.contains(' ')) {
                val wd = wordToT9Digits(trimmed, isRussian)
                if (wd == cleanDigits) addCandidate(trimmed, 126 - idx * 3)
                else if (wd.startsWith(cleanDigits)) addCandidate(trimmed, 114 - idx * 3)
            }
        }

        // 2. Learned, External & Contact words
        if (userDictionaries) {
            for (w in learnedWords) {
                val wd = wordToT9Digits(w, isRussian)
                if (wd == cleanDigits) addCandidate(w, 120, learnedBgMap.containsKey(w.lowercase()))
                else if (wd.startsWith(cleanDigits)) addCandidate(w, 102, learnedBgMap.containsKey(w.lowercase()))
            }
            for (w in externalWords) {
                val wd = wordToT9Digits(w, isRussian)
                if (wd == cleanDigits) addCandidate(w, 112, learnedBgMap.containsKey(w.lowercase()))
                else if (wd.startsWith(cleanDigits)) addCandidate(w, 94, learnedBgMap.containsKey(w.lowercase()))
            }
        }
        for (c in contactNames) {
            val wd = wordToT9Digits(c, isRussian)
            if (wd == cleanDigits) addCandidate(c, 114)
            else if (wd.startsWith(cleanDigits)) addCandidate(c, 92)
        }

        // 3. Exact & Prefix matches from T9 Trie
        val exactIndices = index.t9Exact[cleanDigits]
        if (exactIndices != null) {
            for (wi in exactIndices) {
                val w = index.words[wi]
                val freqBonus = max(0f, 18f - wi * 0.002f).toInt()
                val bgScore = if (learnedBgMap.containsKey(w)) 22 else if (staticBigrams.contains(w)) 15 else 0
                addCandidate(w, 96 + freqBonus + bgScore, bgScore > 0)
            }
        }

        var dNode = 0
        var walkOk = true
        val walkLen = min(14, cleanDigits.length)
        for (k in 0 until walkLen) {
            val slot = cleanDigits[k] - '2'
            if (slot !in 0..7) {
                walkOk = false
                break
            }
            val next = index.t9Children[dNode * 8 + slot]
            if (next == -1) {
                walkOk = false
                break
            }
            dNode = next
        }
        if (walkOk && dNode > 0) {
            for (wi in index.t9BestWords[dNode]) {
                val w = index.words[wi]
                val isExact = w.length == cleanDigits.length
                val freqBonus = max(0f, 14f - wi * 0.002f).toInt()
                val bgScore = if (learnedBgMap.containsKey(w)) 20 else if (staticBigrams.contains(w)) 14 else 0
                val base = if (isExact) 95 else 78
                addCandidate(w, base + freqBonus + bgScore, bgScore > 0)
            }
        }

        // 4. Learned bigram candidates matching digit sequence
        for ((nw, cnt) in learnedBgMap) {
            val wd = wordToT9Digits(nw, isRussian)
            if (wd == cleanDigits) addCandidate(nw, 122 + min(12, cnt * 2), isBigram = true)
            else if (wd.startsWith(cleanDigits)) addCandidate(nw, 100 + min(10, cnt * 2), isBigram = true)
        }
        for ((idx, nw) in staticBigrams.withIndex()) {
            val wd = wordToT9Digits(nw, isRussian)
            if (wd == cleanDigits) addCandidate(nw, 114 - idx * 2, isBigram = true)
            else if (wd.startsWith(cleanDigits)) addCandidate(nw, 96 - idx * 2, isBigram = true)
        }

        return results.values
            .sortedByDescending { it.score }
            .take(limit)
    }

    fun predict(
        beforeCursor: String,
        isRussian: Boolean,
        settings: BerrySettings,
        learnedWords: List<String>,
        aiWords: List<String> = emptyList(),
        aiCorrection: String? = null,
        shiftMode: String = "off",
        externalWords: List<String> = emptyList(),
        contactNames: List<String> = emptyList(),
        policy: InputPolicy = InputPolicy(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        blockedWords: Set<String> = emptySet()
    ): PredictionResult {
        if (!policy.allowSuggestions) {
            return PredictionResult(emptyList(), emptyMap(), null)
        }
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()
        val (currentWord, prevWord) = extractToken(beforeCursor)
        val lower = currentWord.lowercase()
        val prevLower = prevWord.lowercase()
        val activeLearned = if (settings.userDictionaries && policy.allowUserDictionary) {
            learnedWords.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeExternal = if (settings.userDictionaries && policy.allowUserDictionary) {
            externalWords.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeContacts = if (settings.suggestContactNames && policy.allowUserDictionary) {
            contactNames.filterNot { blocked.contains(it.trim().lowercase()) }
        } else emptyList()
        val activeBgMap = if (settings.userDictionaries && policy.allowUserDictionary) {
            learnedBigrams[prevLower].orEmpty()
        } else emptyMap()
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val lexicon = index.words
        val bigrams = if (isRussian) RU_BIGRAMS else EN_BIGRAMS

        val rawAiFix = if (policy.allowAi) aiCorrection?.takeIf { it.isNotBlank() && !blocked.contains(it.trim().lowercase()) } else null
        val autocorrect = if (!policy.allowAutocorrect) {
            null
        } else if (rawAiFix != null) {
            matchCase(currentWord, rawAiFix, shiftMode)
        } else if (settings.autoCorrect && currentWord.length >= 2) {
            correctTypo(currentWord, isRussian, activeLearned, activeContacts, shiftMode, activeExternal, blocked)
        } else null

        val list = mutableListOf<PredictionCandidate>()
        fun add(word: String, score: Int, isAuto: Boolean = false, isEmoji: Boolean = false) {
            if (word.isBlank()) return
            if (!isEmoji && blocked.isNotEmpty() && blocked.contains(word.trim().lowercase())) return
            if (list.any { it.word.equals(word, ignoreCase = true) }) return
            list.add(PredictionCandidate(word, score, isAuto, isEmoji))
        }

        if (autocorrect != null) {
            add(autocorrect, 115, isAuto = true)
        }

        if (policy.allowAi) {
            aiWords.forEachIndexed { idx, w ->
                if (w.isNotBlank()) add(matchCase(currentWord, w.trim(), shiftMode), 108 - idx * 3)
            }
        }

        if (lower.isEmpty()) {
            if (activeBgMap.isNotEmpty()) {
                activeBgMap.entries.sortedByDescending { it.value }.take(4).forEachIndexed { idx, (w, _) ->
                    add(matchCase("", w, shiftMode), 103 - idx * 3)
                }
            }
            val next = bigrams[prevLower].orEmpty()
            next.forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 95 - idx * 5) }
            activeLearned.take(3).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 80 - idx * 3) }
            activeExternal.take(2).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 76 - idx * 2) }
            lexicon.take(8).forEachIndexed { idx, w -> add(matchCase("", w, shiftMode), 60 - idx * 2) }
        } else {
            activeLearned.filter { it.lowercase().startsWith(lower) && it.lowercase() != lower }
                .forEach { add(matchCase(currentWord, it, shiftMode), 96) }
            var extMatched = 0
            for (w in activeExternal) {
                val wl = w.lowercase()
                if (wl.startsWith(lower) && wl != lower) {
                    add(matchCase(currentWord, w, shiftMode), 92 - extMatched)
                    extMatched++
                    if (extMatched >= 10) break
                }
            }
            activeContacts.filter { it.lowercase().startsWith(lower) && it.lowercase() != lower }
                .forEach {
                    val formatted = if (shiftMode == "caps") it.uppercase() else it
                    add(formatted, 90)
                }
            var matched = 0
            for (w in lexicon) {
                if (w.startsWith(lower) && w != lower) {
                    val bgBoost = if (activeBgMap.containsKey(w)) 12 else 0
                    add(matchCase(currentWord, w, shiftMode), 86 - matched * 2 + bgBoost)
                    matched++
                    if (matched >= 10) break
                }
            }
            if (settings.userDictionaries && policy.allowUserDictionary) {
                val extStore = if (isRussian) activeRuExternalStore else activeEnExternalStore
                if (extStore != null) {
                    val storeMatches = extStore.prefixMatches(lower, limit = 10, excludeExact = true)
                    storeMatches.forEachIndexed { idx, w ->
                        if (blocked.isEmpty() || !blocked.contains(w)) {
                            add(matchCase(currentWord, w, shiftMode), 80 - idx)
                        }
                    }
                }
            }
            if (settings.xt9Enabled && lower.length >= 2) {
                val sloppy = predictXt9Sloppy(
                    prefix = lower,
                    isRussian = isRussian,
                    index = index,
                    learned = activeLearned,
                    externalWords = activeExternal,
                    contacts = activeContacts,
                    bigramBoosts = activeBgMap,
                    limit = 6
                )
                sloppy.forEachIndexed { idx, (w, sc) ->
                    if (!w.equals(lower, ignoreCase = true)) {
                        val boosted = if (matched == 0 && idx == 0) max(sc, 104) else sc
                        add(matchCase(currentWord, w, shiftMode), boosted)
                    }
                }
            }
        }

        val strip = list.sortedByDescending { it.score }.take(4).toMutableList()
        if (settings.emojiPrediction && policy.allowEmojiPrediction) {
            val key = lower.ifEmpty { prevLower }
            val emojis = EMOJI_KEYWORDS[key]
            if (!emojis.isNullOrEmpty()) {
                val pos = min(2, strip.size)
                strip.add(pos, PredictionCandidate(emojis[0], 99, isEmoji = true))
                if (strip.size > 4) strip.removeAt(strip.lastIndex)
            }
        }

        val flickMap = mutableMapOf<String, String>()
        for (cand in list.sortedByDescending { it.score }) {
            if (flickMap.size >= 3) break
            if (cand.isEmoji) continue
            val wl = cand.word.lowercase()
            if (wl == lower) continue
            val ch = if (lower.isEmpty()) wl.firstOrNull()
            else if (wl.startsWith(lower) && wl.length > lower.length) wl[lower.length]
            else wl[min(lower.length, wl.length - 1)]
            val keyId = if (ch == 'ё') "е" else ch?.toString()
            if (keyId != null && Regex("^[a-zа-я]$").matches(keyId) && !flickMap.containsKey(keyId)) {
                flickMap[keyId] = cand.word
            }
        }

        return PredictionResult(strip, flickMap, autocorrect)
    }

    private fun convertWrongLayout(word: String, toRussian: Boolean): String {
        val map = if (toRussian) EN_TO_RU else RU_TO_EN
        val sb = StringBuilder()
        for (c in word) {
            val mapped = map[c] ?: return ""
            sb.append(mapped)
        }
        return sb.toString()
    }

    private fun capitalizeFirst(word: String): String {
        if (word.isEmpty()) return word
        return word.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
    }

    private fun matchCase(template: String, replacement: String, shiftMode: String = "off"): String {
        if (replacement.isEmpty()) return replacement
        if (shiftMode == "caps") return replacement.uppercase()
        if (template.isEmpty()) {
            return if (shiftMode == "once") capitalizeFirst(replacement) else replacement
        }
        val letters = template.filter { it.isLetter() }
        if (letters.length > 1 && letters.all { it.isUpperCase() }) {
            return replacement.uppercase()
        }
        return if (template.first().isUpperCase()) {
            capitalizeFirst(replacement)
        } else {
            replacement
        }
    }

    fun applyVoiceCommands(rawText: String, isRussian: Boolean): String {
        var out = rawText.replace("\r\n", "\n").trim()
        if (out.isEmpty()) return ""
        val rules = if (isRussian) {
            listOf(
                Regex("(^|[\\s,«\"(\\n])вопросительный\\s+знак(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\s,«\"(\\n])восклицательный\\s+знак(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1!",
                Regex("(^|[\\s,«\"(\\n])точка\\s+с\\s+запятой(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1;",
                Regex("(^|[\\s,«\"(\\n])новая\\s+строка(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1\n",
                Regex("(^|[\\s,«\"(\\n])новый\\s+абзац(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1\n",
                Regex("(^|[\\s,«\"(\\n])запятая(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1,",
                Regex("(^|[\\s,«\"(\\n])точка(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\s,«\"(\\n])вопрос(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\s,«\"(\\n])двоеточие(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1:",
                Regex("(^|[\\s,«\"(\\n])тире(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1 — ",
                Regex("(^|[\\s,«\"(\\n])многоточие(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1...",
                Regex("(^|[\\s,«\"(\\n])абзац(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1\n"
            )
        } else {
            listOf(
                Regex("(^|[\\s,«\"(\\n])question\\s+mark(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1?",
                Regex("(^|[\\s,«\"(\\n])exclamation\\s+(?:mark|point)(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1!",
                Regex("(^|[\\s,«\"(\\n])full\\s+stop(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\s,«\"(\\n])new\\s+line(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1\n",
                Regex("(^|[\\s,«\"(\\n])new\\s+paragraph(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1\n",
                Regex("(^|[\\s,«\"(\\n])comma(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1,",
                Regex("(^|[\\s,«\"(\\n])period(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1.",
                Regex("(^|[\\s,«\"(\\n])colon(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1:",
                Regex("(^|[\\s,«\"(\\n])semicolon(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1;",
                Regex("(^|[\\s,«\"(\\n])dash(?=$|[\\s.,!?;:»\")\\n])", RegexOption.IGNORE_CASE) to "$1 — "
            )
        }
        for ((regex, repl) in rules) {
            out = regex.replace(out, repl)
        }
        out = out.replace(Regex("[ \\t]+([.,!?;:…])"), "$1")
        out = out.replace(Regex("([.,!?;:])(?=[A-Za-zА-Яа-яЁё0-9])"), "$1 ")
        out = out.replace(Regex("[ \\t]*\\n[ \\t]*"), "\n")
        out = out.replace(Regex("[ \\t]{2,}"), " ").trim()
        return Regex("(^|[.!?…]\\s+|\\n\\s*)([a-zа-яё])", RegexOption.IGNORE_CASE).replace(out) { m ->
            m.groupValues[1] + m.groupValues[2].uppercase()
        }
    }

    fun buildVoiceInsertion(
        beforeCursor: String,
        afterCursor: String,
        dictatedText: String
    ): VoiceInsertionDelta {
        var clean = dictatedText.trim()
        if (clean.isEmpty()) return VoiceInsertionDelta("", beforeCursor)

        val shouldCap = beforeCursor.trim().isEmpty() ||
            Regex("[.!?…]\\s*$").containsMatchIn(beforeCursor) ||
            Regex("\\n\\s*$").containsMatchIn(beforeCursor)
        if (shouldCap) {
            val idx = clean.indexOfFirst { it.isLetter() }
            if (idx >= 0) {
                val ch = clean[idx]
                val up = if (ch.isLowerCase()) ch.titlecase() else ch.toString()
                clean = clean.substring(0, idx) + up + clean.substring(idx + 1)
            }
        }

        val startsWithPunct = clean.firstOrNull()?.let { it in ".,!?;:…)]»\"\n" || it == '\'' } == true
        val needsLeadingSpace = beforeCursor.isNotEmpty() &&
            beforeCursor.lastOrNull()?.let { !(it.isWhitespace() || it in "([«\"" || it == '\'') } == true &&
            !startsWithPunct
        val needsTrailingSpace = !clean.endsWith("\n") &&
            (afterCursor.isEmpty() || afterCursor.firstOrNull()?.let { !(it.isWhitespace() || it in ".,!?;:") } == true)

        val commit = buildString {
            if (needsLeadingSpace) append(' ')
            append(clean)
            if (needsTrailingSpace) append(' ')
        }
        return VoiceInsertionDelta(commit, beforeCursor + commit)
    }

    fun encodePcm16MonoToWav(pcmBytes: ByteArray, sampleRate: Int = 16000): ByteArray {
        val totalDataLen = pcmBytes.size + 36
        val byteRate = sampleRate * 2
        val out = ByteArrayOutputStream(44 + pcmBytes.size)
        fun writeIntLE(v: Int) {
            out.write(v and 0xff)
            out.write((v shr 8) and 0xff)
            out.write((v shr 16) and 0xff)
            out.write((v shr 24) and 0xff)
        }
        fun writeShortLE(v: Int) {
            out.write(v and 0xff)
            out.write((v shr 8) and 0xff)
        }
        out.write("RIFF".toByteArray(Charsets.US_ASCII))
        writeIntLE(totalDataLen)
        out.write("WAVEfmt ".toByteArray(Charsets.US_ASCII))
        writeIntLE(16) // PCM chunk size
        writeShortLE(1) // AudioFormat = PCM
        writeShortLE(1) // Mono
        writeIntLE(sampleRate)
        writeIntLE(byteRate)
        writeShortLE(2) // BlockAlign
        writeShortLE(16) // BitsPerSample
        out.write("data".toByteArray(Charsets.US_ASCII))
        writeIntLE(pcmBytes.size)
        out.write(pcmBytes)
        return out.toByteArray()
    }

    private val dpScratch = ThreadLocal.withInitial { IntArray(32 * 32) }

    private fun editDistance(a: String, b: String): Int {
        val m = a.length
        val n = b.length
        val stride = max(m, n) + 1
        val dp = if (stride <= 32) dpScratch.get()!! else IntArray(stride * stride)
        for (i in 0..m) dp[i * stride] = i
        for (j in 0..n) dp[j] = j
        for (i in 1..m) {
            val ca = a[i - 1]
            val row = i * stride
            val prev = (i - 1) * stride
            val prev2 = (i - 2) * stride
            for (j in 1..n) {
                val cb = b[j - 1]
                val cost = if (ca == cb) 0 else 1
                var best = minOf(dp[prev + j] + 1, dp[row + j - 1] + 1, dp[prev + j - 1] + cost)
                if (i > 1 && j > 1 && ca == b[j - 2] && a[i - 2] == cb) {
                    best = min(best, dp[prev2 + j - 2] + 1)
                }
                dp[row + j] = best
            }
        }
        return dp[m * stride + n]
    }

    // ---- Glide Typing (continuous swipe word decoder over XT9 lexicon) ----
    private fun glidePathLength(pts: List<Pair<Float, Float>>): Float {
        var len = 0f
        for (i in 1 until pts.size) {
            len += hypot(pts[i].first - pts[i - 1].first, pts[i].second - pts[i - 1].second)
        }
        return len
    }

    private fun resampleGlidePolyline(
        pts: List<Pair<Float, Float>>,
        count: Int = 24
    ): List<Pair<Float, Float>> {
        if (pts.isEmpty()) return emptyList()
        if (pts.size == 1 || count <= 1) {
            return List(max(1, count)) { pts[0] }
        }
        val total = glidePathLength(pts)
        if (total < 1e-4f) {
            return List(count) { pts[0] }
        }
        val step = total / (count - 1).toFloat()
        val out = ArrayList<Pair<Float, Float>>(count)
        out.add(pts[0])
        var acc = 0f
        var prevX = pts[0].first
        var prevY = pts[0].second
        var idx = 1
        while (idx < pts.size && out.size < count) {
            val curX = pts[idx].first
            val curY = pts[idx].second
            val seg = hypot(curX - prevX, curY - prevY)
            if (seg < 1e-5f) {
                idx++
                continue
            }
            if (acc + seg >= step) {
                val t = (step - acc) / seg
                val nx = prevX + (curX - prevX) * t
                val ny = prevY + (curY - prevY) * t
                out.add(nx to ny)
                prevX = nx
                prevY = ny
                acc = 0f
            } else {
                acc += seg
                prevX = curX
                prevY = curY
                idx++
            }
        }
        val last = pts.last()
        while (out.size < count) out.add(last)
        return out
    }

    private fun minDistToGlidePolyline(px: Float, py: Float, pts: List<Pair<Float, Float>>): Float {
        if (pts.isEmpty()) return Float.MAX_VALUE
        if (pts.size == 1) return hypot(px - pts[0].first, py - pts[0].second)
        var best = Float.MAX_VALUE
        for (i in 1 until pts.size) {
            val ax = pts[i - 1].first
            val ay = pts[i - 1].second
            val bx = pts[i].first
            val by = pts[i].second
            val dx = bx - ax
            val dy = by - ay
            val lenSq = dx * dx + dy * dy
            val d = if (lenSq < 1e-6f) {
                hypot(px - ax, py - ay)
            } else {
                val t = (((px - ax) * dx + (py - ay) * dy) / lenSq).coerceIn(0f, 1f)
                hypot(px - (ax + t * dx), py - (ay + t * dy))
            }
            if (d < best) best = d
        }
        return best
    }

    private fun collapseConsecutiveChars(word: String): List<Char> {
        val out = ArrayList<Char>(word.length)
        for (ch in word) {
            if (out.isEmpty() || out.last() != ch) out.add(ch)
        }
        return out
    }

    fun decodeGlide(
        points: List<Pair<Float, Float>>,
        keyCenters: Map<Char, Pair<Float, Float>>,
        isRussian: Boolean,
        prevWord: String = "",
        learnedWords: List<String> = emptyList(),
        externalWords: List<String> = emptyList(),
        learnedBigrams: Map<String, Map<String, Int>> = emptyMap(),
        maxResults: Int = 4,
        blockedWords: Set<String> = emptySet()
    ): List<String> {
        if (points.size < 2 || keyCenters.size < 2) return emptyList()
        val blocked = if (blockedWords.isEmpty()) emptySet() else blockedWords.map { it.trim().lowercase() }.toSet()

        // Estimate average nearest-neighbor spacing between rendered key centers
        var spacingSum = 0f
        var spacingCnt = 0
        val centerList = keyCenters.values.toList()
        for (i in centerList.indices) {
            var minD = Float.MAX_VALUE
            val a = centerList[i]
            for (j in centerList.indices) {
                if (i == j) continue
                val b = centerList[j]
                val d = hypot(a.first - b.first, a.second - b.second)
                if (d > 4f && d < minD) minD = d
            }
            if (minD < Float.MAX_VALUE) {
                spacingSum += minD
                spacingCnt++
            }
        }
        val unit = if (spacingCnt > 0) spacingSum / spacingCnt else 1f
        if (unit < 1e-3f) return emptyList()

        val normCenters = HashMap<Char, Pair<Float, Float>>(keyCenters.size + 2)
        for ((ch, pos) in keyCenters) {
            normCenters[ch.lowercaseChar()] = (pos.first / unit) to (pos.second / unit)
        }
        if (isRussian && !normCenters.containsKey('ё') && normCenters.containsKey('е')) {
            normCenters['ё'] = normCenters['е']!!
        }

        val normPts = points.map { (it.first / unit) to (it.second / unit) }
        val pathLen = glidePathLength(normPts)
        if (pathLen < 0.7f) return emptyList()

        val startPt = normPts.first()
        val endPt = normPts.last()
        val startHits = normCenters.entries
            .map { it.key to hypot(it.value.first - startPt.first, it.value.second - startPt.second) }
            .filter { it.second <= 1.05f }
            .sortedBy { it.second }
            .take(2)
        if (startHits.isEmpty()) return emptyList()

        val userResampled = resampleGlidePolyline(normPts, 24)
        val index = if (isRussian) activeRuIndex else activeEnIndex
        val totalLex = max(1, index.words.size).toFloat()

        val prevNorm = prevWord.lowercase().trim()
        val bigramSet = HashSet<String>()
        if (prevNorm.isNotEmpty()) {
            val staticBigrams = if (isRussian) RU_BIGRAMS else EN_BIGRAMS
            staticBigrams[prevNorm]?.forEach { bigramSet.add(it.lowercase()) }
            learnedBigrams[prevNorm]?.entries
                ?.sortedByDescending { it.value }
                ?.take(6)
                ?.forEach { bigramSet.add(it.key.lowercase()) }
        }

        val learnedSet = learnedWords.map { it.lowercase().trim() }.toHashSet()
        val startChars = startHits.map { it.first }.toHashSet()
        val seen = HashSet<String>(1024)
        val candidates = ArrayList<Pair<String, Float>>(24)

        fun evalWord(rawWord: String, isLearned: Boolean, isExternal: Boolean) {
            val w = rawWord.lowercase().trim()
            if (w.length < 2 || blocked.contains(w) || !seen.add(w)) return
            val firstPos = normCenters[w[0]] ?: return
            val lastPos = normCenters[w[w.length - 1]] ?: return
            val startDist = hypot(firstPos.first - startPt.first, firstPos.second - startPt.second)
            val endDist = hypot(lastPos.first - endPt.first, lastPos.second - endPt.second)
            if (startDist > 1.15f || endDist > 1.35f) return

            val uniq = collapseConsecutiveChars(w)
            val idealPts = ArrayList<Pair<Float, Float>>(uniq.size)
            for (c in uniq) {
                val p = normCenters[c] ?: return
                idealPts.add(p)
            }
            val idealLen = glidePathLength(idealPts)
            if (idealLen > 0.5f && pathLen > 0.8f) {
                val ratio = idealLen / pathLen
                if (ratio < 0.35f || ratio > 2.4f) return
            }
            val idealResampled = resampleGlidePolyline(idealPts, 24)
            var shapeSum = 0f
            for (k in 0 until 24) {
                shapeSum += hypot(
                    userResampled[k].first - idealResampled[k].first,
                    userResampled[k].second - idealResampled[k].second
                )
            }
            val shapeCost = shapeSum / 24f

            var missingPenalty = 0f
            if (idealPts.size >= 3) {
                for (j in 1 until idealPts.size - 1) {
                    val d = minDistToGlidePolyline(idealPts[j].first, idealPts[j].second, userResampled)
                    if (d > 1.05f) missingPenalty += (d - 1.05f) * 0.45f
                }
            }
            val lenPenalty = if (pathLen > 0.5f) {
                abs(ln(max(0.4f, idealLen) / pathLen)) * 0.14f
            } else 0f

            val rank = index.wordFreq[w] ?: index.words.size
            val freqBonus = when {
                isLearned -> 0.18f
                isExternal -> 0.10f
                else -> (1f - (rank.toFloat() / totalLex).coerceIn(0f, 1f)) * 0.18f
            }
            val bigramBonus = if (bigramSet.contains(w)) 0.22f else 0f

            val totalCost = shapeCost + startDist * 0.45f + endDist * 0.55f +
                missingPenalty + lenPenalty - freqBonus - bigramBonus
            if (totalCost <= 1.45f) {
                candidates.add(w to totalCost)
            }
        }

        for (w in learnedWords) {
            val lw = w.lowercase().trim()
            if (lw.length >= 2 && startChars.contains(lw[0])) evalWord(lw, isLearned = true, isExternal = false)
        }
        for (w in externalWords) {
            val lw = w.lowercase().trim()
            if (lw.length >= 2 && startChars.contains(lw[0])) {
                evalWord(lw, isLearned = learnedSet.contains(lw), isExternal = true)
            }
        }
        for ((ch, _) in startHits) {
            val bucket = index.byFirstChar[ch] ?: continue
            for (w in bucket) {
                evalWord(w, isLearned = learnedSet.contains(w), isExternal = false)
            }
        }

        return candidates.sortedBy { it.second }.take(maxResults).map { it.first }
    }

    fun detectTranslateLanguage(text: String): String {
        val cyr = Regex("[А-Яа-яЁё]").findAll(text).count()
        val lat = Regex("[A-Za-z]").findAll(text).count()
        return if (cyr >= lat && cyr > 0) "ru" else "en"
    }

    fun resolveTranslatePair(text: String, source: String): Pair<String, String> {
        return when (source) {
            "ru" -> "ru" to "en"
            "en" -> "en" to "ru"
            else -> {
                val detected = detectTranslateLanguage(text)
                if (detected == "ru") "ru" to "en" else "en" to "ru"
            }
        }
    }

    fun parseReleaseNotes(rawBody: String, maxItems: Int = 8): List<String> {
        if (rawBody.isBlank()) return emptyList()
        val result = mutableListOf<String>()
        val seen = mutableSetOf<String>()
        val cleanHtml = rawBody.replace(Regex("<!--[\\s\\S]*?-->"), "")
        for (rawLine in cleanHtml.split('\n')) {
            if (result.size >= maxItems) break
            var line = rawLine.trim()
            if (line.isEmpty()) continue
            if (Regex("^#{1,6}\\s+").containsMatchIn(line)) continue
            if (Regex("^(-{3,}|\\*{3,}|_{3,})$").matches(line)) continue
            if (Regex("^(full changelog|sha256|checksums?)[:\\s]", RegexOption.IGNORE_CASE).containsMatchIn(line)) continue
            if (line.startsWith(">")) continue
            line = line
                .replace(Regex("^[-*+•]\\s+"), "")
                .replace(Regex("^\\d+[.)]\\s+"), "")
                .replace(Regex("\\[([^\\]]+)]\\([^)]+\\)"), "$1")
                .replace(Regex("[*_`~]+"), "")
                .replace(Regex("\\s+"), " ")
                .trim()
            if (line.length < 4) continue
            val key = line.lowercase()
            if (seen.add(key)) {
                result.add(if (line.length > 160) line.take(157).trimEnd() + "…" else line)
            }
        }
        return result
    }

    const val DEFAULT_AUTO_UPDATE_INTERVAL_HOURS = 24
    val AUTO_UPDATE_INTERVAL_OPTIONS = listOf(0, 1, 6, 12, 24)

    fun normalizeAutoUpdateIntervalHours(raw: Int): Int {
        return if (raw in AUTO_UPDATE_INTERVAL_OPTIONS) raw else DEFAULT_AUTO_UPDATE_INTERVAL_HOURS
    }

    fun formatAutoUpdateIntervalLabel(hours: Int): String {
        val norm = normalizeAutoUpdateIntervalHours(hours)
        return if (norm == 0) "Выкл" else "$norm ч"
    }

    fun parseSemverTuple(tag: String?): Triple<Int, Int, Int>? {
        if (tag.isNullOrBlank()) return null
        val match = Regex("v?(\\d+)\\.(\\d+)\\.(\\d+)", RegexOption.IGNORE_CASE).find(tag.trim())
            ?: return null
        val major = match.groupValues[1].toIntOrNull() ?: return null
        val minor = match.groupValues[2].toIntOrNull() ?: return null
        val patch = match.groupValues[3].toIntOrNull() ?: return null
        return Triple(major, minor, patch)
    }

    fun isNewerVersion(latestTag: String?, currentVersion: String): Boolean {
        val latest = parseSemverTuple(latestTag) ?: return false
        val current = parseSemverTuple(currentVersion) ?: return false
        if (latest.first != current.first) return latest.first > current.first
        if (latest.second != current.second) return latest.second > current.second
        return latest.third > current.third
    }

    fun shouldAutoCheckUpdate(intervalHours: Int, lastCheckedAtMs: Long, nowMs: Long): Boolean {
        val interval = normalizeAutoUpdateIntervalHours(intervalHours)
        if (interval <= 0) return false
        if (lastCheckedAtMs <= 0L) return true
        if (lastCheckedAtMs > nowMs) return false
        return (nowMs - lastCheckedAtMs) >= interval.toLong() * 3_600_000L
    }

    fun formatLastCheckedRelative(lastCheckedAtMs: Long, nowMs: Long = System.currentTimeMillis()): String {
        if (lastCheckedAtMs <= 0L) return "никогда"
        val diffMs = (nowMs - lastCheckedAtMs).coerceAtLeast(0L)
        val diffMin = diffMs / 60_000L
        if (diffMin < 1L) return "только что"
        if (diffMin < 60L) return "$diffMin мин назад"
        val diffHours = diffMin / 60L
        if (diffHours < 24L) return "$diffHours ч назад"
        val diffDays = diffHours / 24L
        return "$diffDays дн назад"
    }

    fun ruPlural(n: Int, one: String, few: String, many: String): String {
        val abs = kotlin.math.abs(n)
        val mod100 = abs % 100
        val mod10 = abs % 10
        if (mod100 in 11..19) return many
        if (mod10 == 1) return one
        if (mod10 in 2..4) return few
        return many
    }

    fun formatBackupDiffSummary(
        metrics: List<BackupDiffMetric>,
        changedSettingsCount: Int,
        isMerge: Boolean
    ): String {
        val byKey = metrics.associateBy { it.key }
        val parts = mutableListOf<String>()
        fun pushDelta(key: String, one: String, few: String, many: String) {
            val m = byKey[key] ?: return
            when {
                m.added > 0 -> parts.add("+${m.added} ${ruPlural(m.added, one, few, many)}")
                m.updated > 0 -> parts.add("~${m.updated} ${ruPlural(m.updated, one, few, many)}")
                !isMerge && m.removed > 0 -> parts.add("−${m.removed} ${ruPlural(m.removed, one, few, many)}")
            }
        }
        pushDelta("learnedWords", "слово", "слова", "слов")
        pushDelta("pinnedClipboard", "шаблон", "шаблона", "шаблонов")
        pushDelta("textShortcuts", "сокращение", "сокращения", "сокращений")
        pushDelta("bigrams", "биграмма", "биграммы", "биграмм")
        pushDelta("externalDictionaries", "словарь", "словаря", "словарей")
        pushDelta("quickPhrases", "фраза", "фразы", "фраз")
        pushDelta("blockedWords", "скрытое слово", "скрытых слова", "скрытых слов")
        if (changedSettingsCount > 0) {
            parts.add("$changedSettingsCount ${ruPlural(changedSettingsCount, "настройка", "настройки", "настроек")}")
        }
        return if (parts.isNotEmpty()) parts.joinToString(", ") else "Без изменений"
    }

    const val AI_DEBOUNCE_AFTER_BOUNDARY_MS = 550L
    const val AI_DEBOUNCE_INITIAL_CONTEXT_MS = 650L
    const val AI_DEBOUNCE_WORD_PAUSE_MS = 1400L
    const val AI_MIN_WORD_LENGTH_FOR_PAUSE = 3
    const val AI_COOLDOWN_BASE_MS = 15_000L
    const val AI_COOLDOWN_MAX_MS = 60_000L

    private val AI_NUMERIC_ONLY_CHARS = "0123456789.,:;!?@#$%^&*()-+=/\\[]{}<>\"'«»—–• \t\n".toSet()
    private val AI_BOUNDARY_PUNCT_CHARS = ".!?,;:)}]»\"'\n".toSet()

    fun buildAiContextKey(
        isRussian: Boolean,
        tone: String,
        beforeCursor: String,
        currentWord: String
    ): String {
        val normBefore = beforeCursor.replace(Regex("[ \t]+"), " ").takeLast(240)
        val normWord = currentWord.trim().lowercase().take(48)
        val lang = if (isRussian) "ru" else "en"
        return "$lang|$tone|$normWord|$normBefore"
    }

    fun evaluateAiPredictionGate(
        aiEnabled: Boolean,
        allowAi: Boolean,
        beforeCursor: String,
        currentWord: String,
        isT9Layout: Boolean,
        t9InputMode: String,
        hasActiveT9Session: Boolean,
        hasActiveMultitap: Boolean,
        cooldownUntilMs: Long = 0L,
        nowMs: Long = 0L
    ): AiGateDecision {
        if (!aiEnabled || !allowAi) return AiGateDecision(false, 0L, "disabled")
        if (cooldownUntilMs > nowMs) return AiGateDecision(false, 0L, "cooldown")

        if (isT9Layout) {
            if (t9InputMode == "numpad") return AiGateDecision(false, 0L, "t9_numpad")
            if (hasActiveT9Session) return AiGateDecision(false, 0L, "t9_composing")
            if (hasActiveMultitap) return AiGateDecision(false, 0L, "multitap_composing")
        }

        val trimmed = beforeCursor.trim()
        if (trimmed.isEmpty()) return AiGateDecision(false, 0L, "empty_no_context")

        if (beforeCursor.endsWith(' ') || beforeCursor.endsWith('\t') || beforeCursor.endsWith('\n')) {
            return AiGateDecision(true, AI_DEBOUNCE_AFTER_BOUNDARY_MS, "after_space")
        }
        if (trimmed.last() in AI_BOUNDARY_PUNCT_CHARS) {
            return AiGateDecision(true, AI_DEBOUNCE_AFTER_BOUNDARY_MS, "after_punctuation")
        }

        val word = currentWord.trim()
        if (word.isNotEmpty() && word.all { it in AI_NUMERIC_ONLY_CHARS }) {
            return AiGateDecision(false, 0L, "numeric_token")
        }
        if (word.length < AI_MIN_WORD_LENGTH_FOR_PAUSE) {
            return AiGateDecision(false, 0L, "mid_word")
        }
        if (isT9Layout) {
            return AiGateDecision(false, 0L, "mid_word")
        }
        return AiGateDecision(true, AI_DEBOUNCE_WORD_PAUSE_MS, "word_pause")
    }

    fun computeRateLimitCooldownMs(consecutive429s: Int): Long {
        val step = (consecutive429s - 1).coerceIn(0, 4)
        var mult = 1L
        repeat(step) { mult *= 2L }
        return (AI_COOLDOWN_BASE_MS * mult).coerceAtMost(AI_COOLDOWN_MAX_MS)
    }

    const val DEFAULT_GEMINI_MODEL = "gemini-helium"
    private val GEMINI_FALLBACK_ORDER = listOf("gemini-helium", "gemini-3.5-flash-lite", "gemini-4-hydrogen")

    fun normalizeGeminiModelId(raw: String?): String = when (raw?.trim()) {
        "gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen" -> raw.trim()
        "gemini-2.5-flash-lite" -> "gemini-3.5-flash-lite"
        "gemini-2.5-flash" -> DEFAULT_GEMINI_MODEL
        else -> DEFAULT_GEMINI_MODEL
    }

    fun getGeminiModelShortLabel(modelId: String): String = when (normalizeGeminiModelId(modelId)) {
        "gemini-3.5-flash-lite" -> "Flash-Lite"
        "gemini-4-hydrogen" -> "Hydrogen"
        else -> "Helium"
    }

    fun buildGeminiModelChain(primary: String?, autoFallback: Boolean): List<String> {
        val safePrimary = normalizeGeminiModelId(primary)
        if (!autoFallback) return listOf(safePrimary)
        return listOf(safePrimary) + GEMINI_FALLBACK_ORDER.filter { it != safePrimary }
    }

    fun formatGeminiModelChainLabel(primary: String?, autoFallback: Boolean): String =
        buildGeminiModelChain(primary, autoFallback).joinToString(" → ") { getGeminiModelShortLabel(it) }

    fun isFallbackableGeminiError(httpCode: Int, message: String?): Boolean {
        if (httpCode == 429 || httpCode == 404 || httpCode == 503) return true
        if (message.isNullOrBlank()) return false
        return message.contains("429") ||
            message.contains("404") ||
            message.contains("503") ||
            message.contains("RESOURCE_EXHAUSTED", ignoreCase = true) ||
            message.contains("NOT_FOUND", ignoreCase = true) ||
            message.contains("UNAVAILABLE", ignoreCase = true) ||
            message.contains("quota", ignoreCase = true)
    }

    fun extractGeminiFallbackReason(httpCode: Int, message: String?): String {
        if (httpCode == 429) return "429"
        if (httpCode == 404) return "404"
        if (httpCode == 503) return "503"
        val msg = message ?: ""
        if (msg.contains("429") || msg.contains("RESOURCE_EXHAUSTED", ignoreCase = true) || msg.contains("quota", ignoreCase = true)) return "429"
        if (msg.contains("404") || msg.contains("NOT_FOUND", ignoreCase = true)) return "404"
        if (msg.contains("503") || msg.contains("UNAVAILABLE", ignoreCase = true)) return "503"
        return "fallback"
    }

    fun formatFallbackReasonShort(reason: String?): String? {
        val r = reason?.trim().orEmpty()
        if (r.isEmpty()) return null
        return when (r) {
            "429", "ai_rate_limited" -> "429"
            "404" -> "404"
            "503" -> "503"
            "ai_not_configured" -> "нет ключа"
            "ai_empty", "ai_error" -> "сбой ИИ"
            "google_web_unavailable", "google_web_error" -> "Google недоступен"
            "mlkit_unavailable", "mlkit_error" -> "офлайн недоступен"
            "fallback" -> "fallback"
            else -> if (r.length > 20) r.take(20) else r
        }
    }

    fun formatUsedModelStatus(
        usedModel: String?,
        fallbackFromModel: String? = null,
        fallbackReason: String? = null
    ): String {
        if (usedModel.isNullOrBlank()) return ""
        val usedLabel = getGeminiModelShortLabel(normalizeGeminiModelId(usedModel))
        val fromLabel = if (!fallbackFromModel.isNullOrBlank() && fallbackFromModel != usedModel) {
            getGeminiModelShortLabel(normalizeGeminiModelId(fallbackFromModel))
        } else {
            null
        }
        val reasonLabel = if (fromLabel != null) formatFallbackReasonShort(fallbackReason) else null
        return when {
            fromLabel != null && reasonLabel != null -> "$fromLabel → $usedLabel ($reasonLabel)"
            fromLabel != null -> "$fromLabel → $usedLabel"
            else -> usedLabel
        }
    }

    fun formatTranslatorBadgeLabel(
        usedProvider: String,
        usedModel: String? = null,
        fallbackFromModel: String? = null,
        modelFallbackReason: String? = null,
        fallbackReason: String? = null
    ): String {
        val providerLabel = getTranslatorProviderLabel(usedProvider)
        if (usedProvider == "ai" && !usedModel.isNullOrBlank()) {
            val modelShort = getGeminiModelShortLabel(normalizeGeminiModelId(usedModel))
            val modelFellBack = !fallbackFromModel.isNullOrBlank() && fallbackFromModel != usedModel
            val reason = if (modelFellBack) formatFallbackReasonShort(modelFallbackReason) else null
            return if (modelFellBack && reason != null) {
                "$providerLabel · $modelShort ($reason)"
            } else {
                "$providerLabel · $modelShort"
            }
        }
        val providerReason = formatFallbackReasonShort(fallbackReason)
        return if (providerReason != null && usedProvider != "ai") {
            "$providerLabel ($providerReason)"
        } else {
            providerLabel
        }
    }

    fun normalizeTranslatorPriority(raw: String?): String = when (raw) {
        "online_first", "offline_first", "ai_first" -> raw
        else -> "ai_first"
    }

    fun getTranslatorProviderLabel(provider: String): String = when (provider) {
        "ai" -> "Gemini"
        "google_web" -> "Google"
        "mlkit" -> "ML Kit"
        else -> provider
    }

    fun buildTranslatorChain(
        settings: BerrySettings,
        aiAllowed: Boolean,
        hasGeminiKey: Boolean
    ): List<String> {
        if (!settings.translatorEnabled) return emptyList()
        val ordered = when (normalizeTranslatorPriority(settings.translatorPriority)) {
            "online_first" -> listOf("google_web", "ai", "mlkit")
            "offline_first" -> listOf("mlkit", "google_web", "ai")
            else -> listOf("ai", "google_web", "mlkit")
        }
        val out = mutableListOf<String>()
        for (id in ordered) {
            when (id) {
                "ai" -> if (settings.translatorAiEnabled && aiAllowed && hasGeminiKey) out.add("ai")
                "google_web" -> if (settings.translatorGoogleWebEnabled) out.add("google_web")
                "mlkit" -> if (settings.translatorMlKitEnabled) out.add("mlkit")
            }
        }
        return out
    }

    fun formatTranslatorChainLabel(chain: List<String>): String =
        if (chain.isEmpty()) "Нет активных движков"
        else chain.joinToString(" → ") { getTranslatorProviderLabel(it) }

    fun parseGoogleTranslateResponse(rawJson: String): String? {
        return runCatching {
            val root = JSONArray(rawJson)
            val sentences = root.optJSONArray(0) ?: return@runCatching null
            val sb = StringBuilder()
            for (i in 0 until sentences.length()) {
                val seg = sentences.optJSONArray(i) ?: continue
                val piece = seg.optString(0, "")
                if (piece.isNotEmpty()) sb.append(piece)
            }
            sb.toString().trim().ifEmpty { null }
        }.getOrNull()
    }

    fun buildGoogleTranslateWebUrl(text: String, source: String, target: String): String {
        val encoded = java.net.URLEncoder.encode(text.trim().take(800), "UTF-8")
        return "https://translate.google.com/?sl=$source&tl=$target&text=$encoded&op=translate"
    }

    const val TRANSLATION_CACHE_MAX_ENTRIES = 40
    const val TRANSLATION_CACHE_TTL_MS = 30 * 60_000L

    fun buildTranslationCacheKey(
        text: String,
        sourceLang: String,
        targetLang: String,
        chain: List<String>,
        model: String? = null,
        autoFallback: Boolean = true
    ): String {
        val normText = text.trim().replace(Regex("[ \t]+"), " ").take(800)
        val includesAi = chain.contains("ai")
        val modelKey = if (includesAi) (model ?: "") else ""
        val fallbackKey = if (includesAi && autoFallback) "1" else "0"
        return "$sourceLang|$targetLang|${chain.joinToString(",")}|$modelKey|$fallbackKey|$normText"
    }

    fun resolveTranslateInitialText(
        selectedText: String?,
        draftText: String?,
        maxLen: Int = 600
    ): Pair<String, Boolean> {
        val cleanSelected = selectedText?.trim().orEmpty()
        if (cleanSelected.isNotEmpty()) {
            return cleanSelected.take(maxLen) to true
        }
        return draftText?.trim().orEmpty().takeLast(maxLen) to false
    }

    fun formatSelectionTranslateChipLabel(selectedText: String, maxChars: Int = 22): String {
        val compact = selectedText.trim().replace(Regex("\\s+"), " ")
        if (compact.isEmpty()) return "Перевести"
        val snippet = if (compact.length > maxChars) {
            compact.take((maxChars - 1).coerceAtLeast(1)).trimEnd() + "…"
        } else {
            compact
        }
        return "Перевести «$snippet»"
    }

    fun shouldShowSelectionTranslateChip(
        selectedText: String?,
        translatorEnabled: Boolean,
        fieldKind: String = "standard"
    ): Boolean {
        if (!translatorEnabled) return false
        if (fieldKind == "password" || fieldKind == "otp") return false
        val clean = selectedText?.trim().orEmpty()
        if (clean.isEmpty()) return false
        return clean.any { it.isLetter() }
    }

    const val API_KEY_ENVELOPE_PREFIX = "enc:v1:"
    private const val API_KEY_GCM_IV_BYTES = 12
    private const val API_KEY_GCM_MIN_CT_BYTES = 16 // 128-bit GCM auth tag

    fun encodeApiKeyEnvelope(iv: ByteArray, ciphertext: ByteArray): String {
        require(iv.size == API_KEY_GCM_IV_BYTES) { "Invalid IV length" }
        require(ciphertext.size >= API_KEY_GCM_MIN_CT_BYTES) { "Invalid ciphertext length" }
        val encoder = java.util.Base64.getEncoder()
        return API_KEY_ENVELOPE_PREFIX +
            encoder.encodeToString(iv) +
            ":" +
            encoder.encodeToString(ciphertext)
    }

    fun parseApiKeyEnvelope(raw: String?): Pair<ByteArray, ByteArray>? {
        if (raw.isNullOrBlank() || !raw.startsWith(API_KEY_ENVELOPE_PREFIX)) return null
        val body = raw.removePrefix(API_KEY_ENVELOPE_PREFIX)
        val sep = body.indexOf(':')
        if (sep <= 0 || sep >= body.lastIndex || body.indexOf(':', sep + 1) != -1) return null
        val ivPart = body.substring(0, sep)
        val ctPart = body.substring(sep + 1)
        return runCatching {
            val decoder = java.util.Base64.getDecoder()
            val iv = decoder.decode(ivPart)
            val ct = decoder.decode(ctPart)
            if (iv.size != API_KEY_GCM_IV_BYTES || ct.size < API_KEY_GCM_MIN_CT_BYTES) null
            else iv to ct
        }.getOrNull()
    }

    fun isEncryptedApiKeyEnvelope(raw: String?): Boolean = parseApiKeyEnvelope(raw) != null

    fun shouldMigratePlaintextApiKey(encryptedRaw: String?, legacyPlainRaw: String?): Boolean {
        val hasValidEnc = !encryptedRaw.isNullOrBlank() && isEncryptedApiKeyEnvelope(encryptedRaw)
        return !hasValidEnc && !legacyPlainRaw.isNullOrBlank()
    }

    const val DEFAULT_CLIPBOARD_TTL_HOURS = 24
    private const val MS_PER_HOUR = 3_600_000L
    val CLIPBOARD_TTL_HOURS_OPTIONS = listOf(1, 6, 24, 168, 0)

    private val PURE_CARD_CHARS_RE = Regex("^\\d[\\d\\s\\-\\u00A0]{11,30}\\d$")
    private val CARD_CANDIDATE_RE = Regex("(?<![+\\d])(?:\\d[\\s\\-\\u00A0]?){12,18}\\d(?!\\d)")
    private val BARE_OTP_RE = Regex("^\\d{4,8}$")
    private val SPACED_OTP_RE = Regex("^\\d{3}[\\s\\-\\u00A0]\\d{3}$")
    private val OTP_KEYWORD_RE = Regex(
        "(?:^|[^\\p{L}\\d])(?:код|парол[ья]|otp|2fa|sms|pin|пин|подтвержд\\p{L}*|никому не сообщ\\p{L}*|verification code|security code|auth code|one[- ]time|do not share)(?:$|[^\\p{L}\\d])",
        RegexOption.IGNORE_CASE
    )
    private val OTP_TOKEN_RE = Regex("(?<![+\\d])(?:\\d{3}[\\s\\-\\u00A0]\\d{3}|\\d{4,8})(?!\\d)")

    fun normalizeClipboardTtlHours(raw: Int): Int =
        if (raw in CLIPBOARD_TTL_HOURS_OPTIONS) raw else DEFAULT_CLIPBOARD_TTL_HOURS

    fun formatClipboardTtlLabel(hours: Int): String = when (normalizeClipboardTtlHours(hours)) {
        1 -> "1 ч"
        6 -> "6 ч"
        24 -> "24 ч"
        168 -> "7 дн"
        0 -> "Выкл"
        else -> "24 ч"
    }

    fun pruneExpiredClipboardEntries(
        entries: List<ClipboardEntry>,
        ttlHours: Int,
        nowMs: Long
    ): List<ClipboardEntry> {
        val safeTtl = normalizeClipboardTtlHours(ttlHours)
        if (safeTtl <= 0) return entries
        val cutoff = nowMs - safeTtl.toLong() * MS_PER_HOUR
        val filtered = entries.filter { entry ->
            if (entry.pinned) true
            else if (entry.updatedAt <= 0L) true
            else entry.updatedAt >= cutoff
        }
        return if (filtered.size == entries.size) entries else filtered
    }

    fun isValidLuhn(digits: String): Boolean {
        if (digits.length !in 13..19) return false
        var sum = 0
        var alt = false
        for (i in digits.length - 1 downTo 0) {
            val ch = digits[i]
            if (ch !in '0'..'9') return false
            var n = ch - '0'
            if (alt) {
                n *= 2
                if (n > 9) n -= 9
            }
            sum += n
            alt = !alt
        }
        return sum % 10 == 0
    }

    fun isLikelyCardNumber(raw: String): Boolean {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.length > 64) return false
        if (PURE_CARD_CHARS_RE.matches(clean)) {
            val digits = clean.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return true
        }
        for (match in CARD_CANDIDATE_RE.findAll(clean)) {
            val digits = match.value.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return true
        }
        return false
    }

    fun isLikelyOtpCode(raw: String): Boolean {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.length > 80) return false
        if (BARE_OTP_RE.matches(clean)) {
            if (clean.length == 4) {
                val year = clean.toIntOrNull()
                if (year != null && year in 1900..2099) return false
            }
            return true
        }
        if (SPACED_OTP_RE.matches(clean)) return true
        if (OTP_KEYWORD_RE.containsMatchIn(clean) && OTP_TOKEN_RE.containsMatchIn(clean)) return true
        return false
    }

    fun detectSensitiveClipboardKind(raw: String): String? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        if (isLikelyCardNumber(clean)) return "card"
        if (isLikelyOtpCode(clean)) return "otp"
        return null
    }

    const val QUICK_PASTE_TTL_MS = 60_000L
    const val QUICK_PASTE_MAX_CHARS = 2_000
    private const val QUICK_PASTE_FUTURE_SKEW_MS = 5_000L
    private val URL_QUICK_PASTE_RE = Regex("^(?:https?://|www\\.)\\S+$", RegexOption.IGNORE_CASE)
    private val URL_PREFIX_STRIP_RE = Regex("^https?://(?:www\\.)?|^www\\.", RegexOption.IGNORE_CASE)
    private val WHITESPACE_COLLAPSE_RE = Regex("\\s+")

    fun classifyQuickPasteKind(raw: String): String {
        val clean = raw.trim()
        if (clean.isEmpty()) return "text"
        if (isLikelyCardNumber(clean)) return "card"
        if (isLikelyOtpCode(clean)) return "otp"
        if (URL_QUICK_PASTE_RE.matches(clean)) return "url"
        return "text"
    }

    fun createQuickPasteClip(raw: String, copiedAt: Long): QuickPasteClip? {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.length > QUICK_PASTE_MAX_CHARS || copiedAt <= 0L) return null
        return QuickPasteClip(
            text = clean,
            copiedAt = copiedAt,
            kind = classifyQuickPasteKind(clean)
        )
    }

    fun isQuickPasteFresh(
        copiedAt: Long,
        nowMs: Long,
        ttlMs: Long = QUICK_PASTE_TTL_MS
    ): Boolean {
        if (copiedAt <= 0L || ttlMs <= 0L) return false
        val age = nowMs - copiedAt
        return age >= -QUICK_PASTE_FUTURE_SKEW_MS && age < ttlMs
    }

    fun getQuickPasteRemainingMs(
        copiedAt: Long,
        nowMs: Long,
        ttlMs: Long = QUICK_PASTE_TTL_MS
    ): Long {
        if (!isQuickPasteFresh(copiedAt, nowMs, ttlMs)) return 0L
        return (copiedAt + ttlMs - nowMs).coerceIn(0L, ttlMs)
    }

    private fun truncateChipPreview(value: String, maxChars: Int): String {
        val safeMax = maxChars.coerceAtLeast(4)
        if (value.length <= safeMax) return value
        return value.take(safeMax).trimEnd() + "…"
    }

    private fun extractCardLast4(raw: String): String? {
        val clean = raw.trim()
        if (PURE_CARD_CHARS_RE.matches(clean)) {
            val digits = clean.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return digits.takeLast(4)
        }
        for (match in CARD_CANDIDATE_RE.findAll(clean)) {
            val digits = match.value.filter { it in '0'..'9' }
            if (isValidLuhn(digits)) return digits.takeLast(4)
        }
        return null
    }

    fun formatQuickPasteChipLabel(
        raw: String,
        kind: String = classifyQuickPasteKind(raw),
        maxChars: Int = 18
    ): String {
        val clean = raw.trim()
        return when (kind) {
            "card" -> {
                val last4 = extractCardLast4(clean)
                if (last4 != null) "Вставить •••• $last4" else "Вставить карту"
            }
            "otp" -> {
                val token = OTP_TOKEN_RE.find(clean)?.value?.trim()
                    ?: truncateChipPreview(WHITESPACE_COLLAPSE_RE.replace(clean, " "), maxChars)
                "Код: $token"
            }
            "url" -> {
                val stripped = WHITESPACE_COLLAPSE_RE.replace(
                    URL_PREFIX_STRIP_RE.replace(clean, ""),
                    " "
                )
                "Вставить " + truncateChipPreview(stripped, maxChars)
            }
            else -> {
                val collapsed = WHITESPACE_COLLAPSE_RE.replace(clean, " ")
                "Вставить " + truncateChipPreview(collapsed, maxChars)
            }
        }
    }

    fun canShowQuickPasteInField(
        fieldKind: String,
        isIncognito: Boolean,
        clipKind: String
    ): Boolean {
        if (fieldKind == "password" || isIncognito) return false
        if (fieldKind == "otp") return clipKind == "otp"
        return true
    }

    private val EMAIL_ADDRESS_RE = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")
    private val MAILTO_PREFIX_RE = Regex("^mailto:", RegexOption.IGNORE_CASE)

    fun extractEmailAddress(raw: String): String? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        val candidate = if (MAILTO_PREFIX_RE.containsMatchIn(clean)) {
            val withoutScheme = clean.substring("mailto:".length)
                .substringBefore('?')
                .substringBefore('#')
                .replace("%40", "@", ignoreCase = true)
                .trim()
            withoutScheme
        } else {
            clean
        }
        return if (EMAIL_ADDRESS_RE.matches(candidate)) candidate else null
    }

    fun isMailtoUri(raw: String): Boolean {
        val clean = raw.trim()
        return MAILTO_PREFIX_RE.containsMatchIn(clean) && extractEmailAddress(clean) != null
    }

    fun buildMailtoUri(raw: String): String? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        if (isMailtoUri(clean)) return clean
        val email = extractEmailAddress(clean) ?: return null
        return "mailto:$email"
    }

    fun isLikelyUrlEntry(raw: String): Boolean {
        val clean = raw.trim()
        if (clean.isEmpty() || clean.any { it.isWhitespace() }) return false
        return URL_QUICK_PASTE_RE.matches(clean)
    }

    fun filterClipboardEntries(
        entries: List<ClipboardEntry>,
        query: String,
        mode: String = "all"
    ): List<ClipboardEntry> {
        val q = query.trim().lowercase()
        val isEmailAlias = q == "mailto" || q == "mailto:" || q == "email" || q == "почта"
        val isUrlAlias = q == "url" || q == "ссылка" || q == "ссылки"
        return entries.filter { entry ->
            val isEmail = extractEmailAddress(entry.text) != null
            val isUrl = isLikelyUrlEntry(entry.text)
            val modeOk = when (mode) {
                "pinned" -> entry.pinned
                "email" -> isEmail
                "url" -> isUrl
                else -> true
            }
            if (!modeOk) return@filter false
            if (q.isEmpty()) return@filter true
            entry.text.lowercase().contains(q) ||
                (isEmailAlias && isEmail) ||
                (isUrlAlias && isUrl)
        }
    }
}

data class AiGateDecision(
    val shouldRequest: Boolean,
    val delayMs: Long,
    val reason: String
)

data class BackupDiffMetric(
    val key: String,
    val label: String,
    val current: Int,
    val added: Int,
    val removed: Int,
    val updated: Int,
    val result: Int
)

data class BackupDiffPreview(
    val appVersion: String,
    val exportedAt: String,
    val isMerge: Boolean,
    val metrics: List<BackupDiffMetric>,
    val changedSettingsCount: Int,
    val hasChanges: Boolean,
    val shortSummary: String
)

data class AiTranslateResult(
    val translatedText: String? = null,
    val sourceLang: String = "ru",
    val targetLang: String = "en",
    val error: String? = null,
    val usedProvider: String? = null,
    val usedModel: String? = null,
    val fallbackFromModel: String? = null,
    val modelFallbackReason: String? = null,
    val fallbackReason: String? = null
)

data class AiPredictionResponse(
    val nextWords: List<String> = emptyList(),
    val smartCorrection: String? = null,
    val quickReplies: List<String> = emptyList(),
    val error: String? = null,
    val rateLimited: Boolean = false,
    val usedModel: String? = null,
    val fallbackFromModel: String? = null,
    val fallbackReason: String? = null
)

object BerryAiClient {
    private const val CACHE_MAX_ENTRIES = 32
    private const val CACHE_TTL_MS = 3 * 60_000L

    private data class CachedPrediction(val response: AiPredictionResponse, val expiresAtMs: Long)

    private data class CachedTranslation(val result: AiTranslateResult, val expiresAtMs: Long)

    private val predictionCache = LinkedHashMap<String, CachedPrediction>()
    private val translationCache = LinkedHashMap<String, CachedTranslation>()
    private var cooldownUntilMs: Long = 0L
    private var consecutive429s: Int = 0

    @Synchronized
    fun activeCooldownUntilMs(): Long = cooldownUntilMs

    @Synchronized
    fun getCachedTranslation(cacheKey: String, nowMs: Long = System.currentTimeMillis()): AiTranslateResult? {
        val entry = translationCache[cacheKey] ?: return null
        if (nowMs > entry.expiresAtMs) {
            translationCache.remove(cacheKey)
            return null
        }
        translationCache.remove(cacheKey)
        translationCache[cacheKey] = entry
        return entry.result
    }

    @Synchronized
    fun putCachedTranslation(cacheKey: String, result: AiTranslateResult, nowMs: Long = System.currentTimeMillis()) {
        if (result.translatedText.isNullOrBlank()) return
        translationCache.remove(cacheKey)
        translationCache[cacheKey] = CachedTranslation(result, nowMs + BerryEngine.TRANSLATION_CACHE_TTL_MS)
        while (translationCache.size > BerryEngine.TRANSLATION_CACHE_MAX_ENTRIES) {
            val firstKey = translationCache.keys.firstOrNull() ?: break
            translationCache.remove(firstKey)
        }
    }

    @Synchronized
    fun getCachedPrediction(cacheKey: String, nowMs: Long = System.currentTimeMillis()): AiPredictionResponse? {
        val entry = predictionCache[cacheKey] ?: return null
        if (nowMs > entry.expiresAtMs) {
            predictionCache.remove(cacheKey)
            return null
        }
        // Refresh recency (LRU)
        predictionCache.remove(cacheKey)
        predictionCache[cacheKey] = entry
        return entry.response
    }

    @Synchronized
    private fun putCachedPrediction(cacheKey: String, response: AiPredictionResponse, nowMs: Long = System.currentTimeMillis()) {
        predictionCache.remove(cacheKey)
        predictionCache[cacheKey] = CachedPrediction(response, nowMs + CACHE_TTL_MS)
        while (predictionCache.size > CACHE_MAX_ENTRIES) {
            val firstKey = predictionCache.keys.firstOrNull() ?: break
            predictionCache.remove(firstKey)
        }
    }

    @Synchronized
    private fun recordRateLimit(nowMs: Long = System.currentTimeMillis()) {
        consecutive429s += 1
        cooldownUntilMs = nowMs + BerryEngine.computeRateLimitCooldownMs(consecutive429s)
    }

    @Synchronized
    private fun clearRateLimit() {
        consecutive429s = 0
        cooldownUntilMs = 0L
    }

    suspend fun fetchPredictions(
        apiKey: String,
        beforeCursor: String,
        isRussian: Boolean,
        tone: String,
        force: Boolean = false,
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): AiPredictionResponse = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext AiPredictionResponse()
        val safeModel = BerryEngine.normalizeGeminiModelId(model)
        val (curWord, _) = BerryEngine.extractToken(beforeCursor)
        val cacheKey = BerryEngine.buildAiContextKey(isRussian, tone, beforeCursor, curWord) + "|m:$safeModel:${if (autoFallback) 1 else 0}"
        val nowMs = System.currentTimeMillis()
        if (!force) {
            getCachedPrediction(cacheKey, nowMs)?.let { return@withContext it }
        }
        if (activeCooldownUntilMs() > nowMs) {
            return@withContext AiPredictionResponse(
                error = "Лимит запросов ИИ — работает локальный словарь",
                rateLimited = true
            )
        }
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "polite professional"
            "concise" -> "brief direct"
            else -> "natural conversational"
        }
        val prompt = buildString {
            appendLine("Active keyboard language: $langLabel. Style: $toneLabel.")
            appendLine("Text before cursor: \"${beforeCursor.takeLast(300)}\"")
            if (curWord.isNotEmpty()) appendLine("Partial word: \"$curWord\"")
            appendLine("Return strict JSON with keys: nextWords (array of up to 4 single words), smartCorrection (string or null), quickReplies (array of up to 2 short 2-4 word phrases).")
        }
        try {
            val callRes = callGeminiJson(cleanKey, prompt, safeModel, autoFallback)
            val raw = callRes.text ?: return@withContext AiPredictionResponse(error = "Нет ответа от Gemini")
            val json = JSONObject(raw)
            val nextArr = json.optJSONArray("nextWords")
            val nextWords = mutableListOf<String>()
            if (nextArr != null) {
                for (i in 0 until nextArr.length()) {
                    val w = nextArr.optString(i, "").trim()
                    if (w.isNotEmpty()) nextWords.add(w)
                }
            }
            val repliesArr = json.optJSONArray("quickReplies")
            val replies = mutableListOf<String>()
            if (repliesArr != null) {
                for (i in 0 until repliesArr.length()) {
                    val r = repliesArr.optString(i, "").trim()
                    if (r.isNotEmpty()) replies.add(r)
                }
            }
            val sc = json.optString("smartCorrection", "").trim().ifEmpty { null }
            val result = AiPredictionResponse(
                nextWords = nextWords.take(4),
                smartCorrection = sc,
                quickReplies = replies.take(2),
                error = null,
                rateLimited = false,
                usedModel = callRes.usedModel,
                fallbackFromModel = callRes.fallbackFromModel,
                fallbackReason = callRes.fallbackReason
            )
            clearRateLimit()
            putCachedPrediction(cacheKey, result)
            result
        } catch (e: Exception) {
            val msg = e.localizedMessage ?: "Ошибка Gemini API"
            val is429 = msg.contains("429") || msg.contains("RESOURCE_EXHAUSTED", ignoreCase = true) || msg.contains("quota", ignoreCase = true)
            if (is429) {
                recordRateLimit()
                AiPredictionResponse(error = "Лимит запросов ИИ — пауза, работает локальный словарь", rateLimited = true)
            } else {
                AiPredictionResponse(error = msg)
            }
        }
    }

    suspend fun rewriteText(
        apiKey: String,
        text: String,
        isRussian: Boolean,
        tone: String,
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): Pair<String?, String?> = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext null to "Добавьте Gemini API-ключ в настройках"
        val cleanText = text.trim().take(800)
        if (cleanText.isEmpty()) return@withContext null to "Введите текст для ИИ-правки"
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "clean polite professional tone"
            "concise" -> "tight concise phrasing"
            else -> "natural warm tone"
        }
        val prompt = "Proofread, fix typos and punctuation, and polish in $langLabel ($toneLabel). Return strict JSON {\"improvedText\": \"...\"}:\n\n\"$cleanText\""
        try {
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback).text ?: return@withContext null to "Ошибка ответа Gemini"
            val json = JSONObject(raw)
            val improved = json.optString("improvedText", "").trim()
            if (improved.isNotEmpty()) improved to null else null to "Пустой ответ от ИИ"
        } catch (e: Exception) {
            null to (e.localizedMessage ?: "Ошибка Gemini API")
        }
    }

    suspend fun refineVoiceDictation(
        apiKey: String,
        rawTranscript: String,
        beforeCursor: String,
        isRussian: Boolean,
        tone: String,
        contactNames: List<String> = emptyList(),
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): Pair<String?, String?> = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        val cleanTranscript = rawTranscript.trim().take(1200)
        if (cleanKey.isEmpty() || cleanTranscript.isEmpty()) return@withContext null to null
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "polite professional"
            "concise" -> "brief direct"
            else -> "natural everyday conversational"
        }
        val contactsHint = contactNames.take(25).joinToString(", ")
        val prompt = buildString {
            appendLine("You are Pixel-style Gemini Voice Typing inside a mobile keyboard.")
            appendLine("Language: $langLabel. Style: $toneLabel.")
            if (beforeCursor.isNotBlank()) appendLine("Text already before cursor: \"${beforeCursor.takeLast(280)}\"")
            if (contactsHint.isNotBlank()) appendLine("Known contacts (prefer exact spelling if spoken): $contactsHint")
            appendLine("Raw dictated transcript: \"$cleanTranscript\"")
            appendLine("Convert spoken punctuation commands (e.g. запятая, точка, вопросительный знак, новая строка / comma, period, question mark), fix recognition homophones from context, restore punctuation and sentence casing, and keep the meaning exact.")
            appendLine("Return strict JSON: {\"refinedText\": \"...\"}")
        }
        try {
            val raw = callGeminiJson(cleanKey, prompt, model, autoFallback).text ?: return@withContext null to "Ошибка ответа Gemini"
            val refined = JSONObject(raw).optString("refinedText", "").trim()
            if (refined.isNotEmpty()) refined to null else null to null
        } catch (e: Exception) {
            null to (e.localizedMessage ?: "Ошибка Gemini API")
        }
    }

    suspend fun transcribeAndRefineAudio(
        apiKey: String,
        wavBytes: ByteArray,
        beforeCursor: String,
        isRussian: Boolean,
        tone: String,
        contactNames: List<String> = emptyList(),
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): Pair<String?, String?> = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext null to "Добавьте Gemini API-ключ в настройках"
        if (wavBytes.size <= 44) return@withContext null to "Аудиозапись слишком короткая"
        val langLabel = if (isRussian) "Russian" else "English"
        val toneLabel = when (tone) {
            "work" -> "polite professional"
            "concise" -> "brief direct"
            else -> "natural everyday conversational"
        }
        val contactsHint = contactNames.take(25).joinToString(", ")
        val prompt = buildString {
            appendLine("Transcribe this $langLabel mobile keyboard voice dictation accurately and format it like Pixel Gemini Voice Typing.")
            appendLine("Style: $toneLabel.")
            if (beforeCursor.isNotBlank()) appendLine("Text already before cursor: \"${beforeCursor.takeLast(280)}\"")
            if (contactsHint.isNotBlank()) appendLine("Known contact names (prefer exact spelling if spoken): $contactsHint")
            appendLine("Convert spoken punctuation commands (запятая, точка, вопросительный знак, новая строка / comma, period, question mark), restore punctuation and sentence capitalization.")
            appendLine("Return strict JSON: {\"refinedText\": \"...\"}")
        }
        try {
            val b64Audio = Base64.encodeToString(wavBytes, Base64.NO_WRAP)
            val parts = JSONArray()
                .put(JSONObject().put("inlineData", JSONObject().apply {
                    put("mimeType", "audio/wav")
                    put("data", b64Audio)
                }))
                .put(JSONObject().put("text", prompt))
            val raw = callGeminiPartsJsonWithFallback(cleanKey, parts, model, autoFallback).text ?: return@withContext null to "Нет ответа от Gemini"
            val refined = JSONObject(raw).optString("refinedText", "").trim()
            if (refined.isNotEmpty()) refined to null else null to "Речь не распознана"
        } catch (e: Exception) {
            null to (e.localizedMessage ?: "Ошибка Gemini Audio")
        }
    }

    suspend fun translateText(
        apiKey: String,
        text: String,
        sourceLang: String = "auto",
        model: String = BerryEngine.DEFAULT_GEMINI_MODEL,
        autoFallback: Boolean = true
    ): AiTranslateResult = withContext(Dispatchers.IO) {
        val cleanKey = apiKey.trim()
        val trimmed = text.trim()
        val (resolvedSource, resolvedTarget) = BerryEngine.resolveTranslatePair(trimmed, sourceLang)
        if (cleanKey.isEmpty()) {
            return@withContext AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = "Укажите API-ключ Gemini в разделе «ИИ и XT9»"
            )
        }
        if (trimmed.isEmpty()) {
            return@withContext AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = "Введите текст для перевода"
            )
        }
        val fromName = if (resolvedSource == "ru") "Russian" else "English"
        val toName = if (resolvedTarget == "ru") "Russian" else "English"
        val prompt = buildString {
            appendLine("Translate the user text from $fromName to $toName.")
            appendLine("Preserve tone, punctuation, emojis, names, and line breaks.")
            appendLine("Return strict JSON only: {\"translatedText\": \"...\"}")
            appendLine("Text:")
            append(trimmed.take(1500))
        }
        try {
            val callRes = callGeminiJson(cleanKey, prompt, model, autoFallback)
            val raw = callRes.text
                ?: return@withContext AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Нет ответа от Gemini"
                )
            val translated = JSONObject(raw).optString("translatedText", "").trim()
            if (translated.isNotEmpty()) {
                AiTranslateResult(
                    translatedText = translated,
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    usedProvider = "ai",
                    usedModel = callRes.usedModel,
                    fallbackFromModel = callRes.fallbackFromModel,
                    modelFallbackReason = callRes.fallbackReason
                )
            } else {
                AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Gemini вернул пустой перевод"
                )
            }
        } catch (e: Exception) {
            AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = e.localizedMessage ?: "Ошибка перевода Gemini"
            )
        }
    }

    suspend fun translateWithGoogleWeb(
        text: String,
        sourceLang: String = "auto"
    ): AiTranslateResult = withContext(Dispatchers.IO) {
        val trimmed = text.trim().take(800)
        val (resolvedSource, resolvedTarget) = BerryEngine.resolveTranslatePair(trimmed, sourceLang)
        if (trimmed.isEmpty()) {
            return@withContext AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = "Введите текст для перевода"
            )
        }
        try {
            val encoded = java.net.URLEncoder.encode(trimmed, "UTF-8")
            val endpoint = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=$resolvedSource&tl=$resolvedTarget&dt=t&q=$encoded"
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                setRequestProperty("Accept", "application/json")
                connectTimeout = 6000
                readTimeout = 8000
            }
            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }
            if (code !in 200..299 || body.isNullOrBlank()) {
                return@withContext AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Google Переводчик недоступен (HTTP $code)"
                )
            }
            val parsed = BerryEngine.parseGoogleTranslateResponse(body)
            if (parsed != null) {
                AiTranslateResult(
                    translatedText = parsed,
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    usedProvider = "google_web"
                )
            } else {
                AiTranslateResult(
                    sourceLang = resolvedSource,
                    targetLang = resolvedTarget,
                    error = "Пустой ответ от Google Переводчика"
                )
            }
        } catch (e: Exception) {
            AiTranslateResult(
                sourceLang = resolvedSource,
                targetLang = resolvedTarget,
                error = e.localizedMessage ?: "Ошибка сети Google Переводчика"
            )
        }
    }

    private data class GeminiCallResult(
        val text: String?,
        val usedModel: String,
        val fallbackFromModel: String? = null,
        val fallbackReason: String? = null
    )

    private fun callGeminiJson(
        apiKey: String,
        prompt: String,
        model: String,
        autoFallback: Boolean
    ): GeminiCallResult {
        val parts = JSONArray().put(JSONObject().put("text", prompt))
        return callGeminiPartsJsonWithFallback(apiKey, parts, model, autoFallback)
    }

    private fun callGeminiPartsJsonWithFallback(
        apiKey: String,
        parts: JSONArray,
        preferredModel: String,
        autoFallback: Boolean
    ): GeminiCallResult {
        val chain = BerryEngine.buildGeminiModelChain(preferredModel, autoFallback)
        val firstModel = chain.firstOrNull() ?: BerryEngine.normalizeGeminiModelId(preferredModel)
        var lastError: Exception? = null
        var firstFallbackReason: String? = null
        for ((idx, modelId) in chain.withIndex()) {
            try {
                val text = callGeminiPartsJson(apiKey, parts, modelId)
                return GeminiCallResult(
                    text = text,
                    usedModel = modelId,
                    fallbackFromModel = if (idx > 0) firstModel else null,
                    fallbackReason = if (idx > 0) firstFallbackReason else null
                )
            } catch (e: GeminiHttpException) {
                lastError = e
                if (idx == 0) {
                    firstFallbackReason = BerryEngine.extractGeminiFallbackReason(e.code, e.message)
                }
                val hasNext = idx < chain.lastIndex
                if (!hasNext || !BerryEngine.isFallbackableGeminiError(e.code, e.message)) {
                    throw e
                }
            } catch (e: Exception) {
                lastError = e
                if (idx == 0) {
                    firstFallbackReason = BerryEngine.extractGeminiFallbackReason(0, e.message)
                }
                val hasNext = idx < chain.lastIndex
                if (!hasNext || !BerryEngine.isFallbackableGeminiError(0, e.message)) {
                    throw e
                }
            }
        }
        if (lastError != null) throw lastError
        return GeminiCallResult(text = null, usedModel = firstModel)
    }

    private class GeminiHttpException(val code: Int, message: String) : RuntimeException(message)

    private fun callGeminiPartsJson(apiKey: String, parts: JSONArray, modelId: String): String? {
        val safeModel = BerryEngine.normalizeGeminiModelId(modelId)
        val endpoint = "https://generativelanguage.googleapis.com/v1beta/models/$safeModel:generateContent"
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            setRequestProperty("x-goog-api-key", apiKey)
            connectTimeout = 10000
            readTimeout = 20000
        }
        val payload = JSONObject().apply {
            put("contents", JSONArray().put(JSONObject().put("parts", parts)))
            put("generationConfig", JSONObject().apply {
                put("responseMimeType", "application/json")
            })
        }
        conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val body = stream?.bufferedReader()?.use { it.readText() } ?: return null
        if (code !in 200..299) {
            val errMsg = runCatching { JSONObject(body).optJSONObject("error")?.optString("message") }.getOrNull()
            throw GeminiHttpException(code, errMsg ?: "HTTP $code")
        }
        val root = JSONObject(body)
        return root.optJSONArray("candidates")
            ?.optJSONObject(0)
            ?.optJSONObject("content")
            ?.optJSONArray("parts")
            ?.optJSONObject(0)
            ?.optString("text")
    }
}
