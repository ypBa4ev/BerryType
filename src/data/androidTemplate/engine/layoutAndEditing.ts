export const BERRY_ENGINE_PART_LAYOUT = `    const val BACKSPACE_HOLD_INITIAL_DELAY_MS = 380L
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
                            id = "sym-numrow-\${spec.ch}",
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
                    KeyDef("sym-p\${safePage}-\${rIdx}-\${spec.ch}", spec.ch, popupChars = spec.popup)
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
                        id = "numrow-\${spec.ch}",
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
        "(otp|2fa|one[- ]?time|verification|pin\\\\b|одноразов|код подтверж|смс[- ]?код)",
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

    private val CLIPBOARD_TEMPLATE_VAR_REGEX = Regex("\\\\{(date|time|datetime|year|weekday)\\\\}", RegexOption.IGNORE_CASE)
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
        "\\"" to Pair("\\"", "\\""),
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
            val left = before + spaceKey.copy(id = "\${spaceKey.id}-left", weight = leftSpaceW)
            val right = listOf(spaceKey.copy(id = "\${spaceKey.id}-right", weight = rightSpaceW)) + after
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
        if (Regex("\\\\n\\\\s*$").containsMatchIn(beforeCursor)) return true
        if (Regex("[.!?…]\\\\s+$").containsMatchIn(beforeCursor)) return true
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
            while (idx >= 0 && (beforeCursor[idx] == ' ' || beforeCursor[idx] == '\\t')) {
                deleteLen++
                idx--
            }
            if (idx < 0 || beforeCursor[idx] == '\\n' || beforeCursor[idx] == '\\r') {
                deleteLen = 0
            }
        }
        val trimmedBefore = if (deleteLen > 0) beforeCursor.dropLast(deleteLen) else beforeCursor
        val addTrailingSpace = !(afterCursor.startsWith(" ") || afterCursor.startsWith("\\t"))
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
                prev == '\\'' ||
                prev == '%'
        return if (validAnchor) spaces else 0
    }

    fun canUndoAutocorrect(
        beforeCursor: String,
        pending: AutocorrectUndoState?
    ): Boolean {
        if (pending == null) return false
        val expectedSuffix = "\${pending.correctedWord} "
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
            else -> "berry_\${profile}_\${role}.wav"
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
        return "X \${fmt(ox)} · Y \${fmt(oy)} dp"
    }

    fun describeTouchBiasDirection(offsetX: Float, offsetY: Float): String {
        val ox = clampTouchOffset(offsetX)
        val oy = clampTouchOffset(offsetY)
        val parts = ArrayList<String>(2)
        if (ox <= -0.5f) parts.add("левее") else if (ox >= 0.5f) parts.add("правее")
        if (oy <= -0.5f) parts.add("выше") else if (oy >= 0.5f) parts.add("ниже")
        return if (parts.isEmpty()) "Касания точно по центру клавиши"
        else "Палец обычно попадает \${parts.joinToString(" и ")} центра"
    }

`;
