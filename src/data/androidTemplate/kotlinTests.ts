export const KOTLIN_BERRY_ENGINE_TEST = `package dev.berrytype.ime

import android.text.InputType
import android.view.inputmethod.EditorInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class BerryEngineTest {

    @Test
    fun t9WordToDigitsAndPredictRuEn() {
        assertEquals("564236", BerryEngine.wordToT9Digits("привет", isRussian = true))
        assertEquals("43556", BerryEngine.wordToT9Digits("hello", isRussian = false))

        val ruMatches = BerryEngine.predictT9(digits = "564236", isRussian = true)
        assertTrue(
            "Expected 'привет' in RU T9 results, got \${ruMatches.map { it.word }}",
            ruMatches.any { it.word.equals("привет", ignoreCase = true) }
        )

        val enMatches = BerryEngine.predictT9(digits = "43556", isRussian = false, shiftMode = "once")
        assertTrue(
            "Expected 'Hello' in EN T9 results, got \${enMatches.map { it.word }}",
            enMatches.any { it.word == "Hello" }
        )

        val bigramBoosted = BerryEngine.predictT9(
            digits = "32224",
            isRussian = true,
            prevWord = "привет"
        )
        assertTrue(
            "Expected 'давай' in bigram-boosted T9 results, got \${bigramBoosted.map { it.word }}",
            bigramBoosted.any { it.word.equals("давай", ignoreCase = true) }
        )
    }

    @Test
    fun t9MultitapAndNumpadModes() {
        assertEquals("multitap", BerryEngine.nextT9InputMode("t9"))
        assertEquals("numpad", BerryEngine.nextT9InputMode("multitap"))
        assertEquals("t9", BerryEngine.nextT9InputMode("numpad"))

        assertEquals(listOf("а", "б", "в", "г", "2"), BerryEngine.getMultitapChars("2", isRussian = true, shiftMode = "off"))
        assertEquals(listOf("A", "B", "C", "2"), BerryEngine.getMultitapChars("2", isRussian = false, shiftMode = "once"))
        assertTrue(BerryEngine.getMultitapChars("1", isRussian = true).isEmpty())

        assertEquals(12, BerryEngine.T9_NUMPAD_KEYS.size)
        assertTrue(BerryEngine.T9_NUMPAD_QUICK_SYMBOLS.contains("+"))
        assertTrue(BerryEngine.T9_NUMPAD_QUICK_SYMBOLS.contains("@"))
    }

    @Test
    fun autocorrectAndWrongLayoutConversion() {
        assertEquals(
            "привет",
            BerryEngine.correctTypo("приыет", isRussian = true, learned = emptyList(), contacts = emptyList())
        )
        assertEquals(
            "Привет",
            BerryEngine.correctTypo("Приыет", isRussian = true, learned = emptyList(), contacts = emptyList())
        )
        assertEquals(
            "keyboard",
            BerryEngine.correctTypo("keybaord", isRussian = false, learned = emptyList(), contacts = emptyList())
        )
        assertEquals(
            "hello",
            BerryEngine.correctTypo("helo", isRussian = false, learned = emptyList(), contacts = emptyList())
        )
        assertEquals(
            "привет",
            BerryEngine.correctTypo("ghbdtn", isRussian = true, learned = emptyList(), contacts = emptyList())
        )
    }

    @Test
    fun textShortcutsAndSmartPunctuation() {
        val shortcuts = listOf(
            TextShortcut("1", "почт", "user@example.com"),
            TextShortcut("2", "спс", "спасибо большое")
        )
        assertEquals("user@example.com", BerryEngine.resolveTextShortcut("ПОЧТ", shortcuts))
        assertEquals("Спасибо большое", BerryEngine.resolveTextShortcut("Спс", shortcuts))
        assertNull(BerryEngine.resolveTextShortcut("обычное", shortcuts))

        assertEquals(2, BerryEngine.computeDoubleSpacePeriodDeleteCount("привет  "))
        assertEquals(0, BerryEngine.computeDoubleSpacePeriodDeleteCount("   "))

        val delta = BerryEngine.computeSmartPunctuationEdit("привет ", "", ",")
        assertEquals(1, delta.deleteBefore)
        assertEquals(", ", delta.commitText)
        assertEquals("привет, ", delta.expectedBefore)
    }

    @Test
    fun inputPolicyRespectsPasswordOtpNoSuggestionsEmailAndUrl() {
        val pwdInfo = EditorInfo().apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        val pwd = BerryEngine.resolveInputPolicy(pwdInfo)
        assertEquals("password", pwd.fieldKind)
        assertFalse(pwd.allowSuggestions)
        assertFalse(pwd.allowT9Decoding)
        assertFalse(pwd.allowAutocorrect)
        assertFalse(pwd.allowLearning)
        assertFalse(pwd.allowClipboardRecord)

        val phoneInfo = EditorInfo().apply {
            inputType = InputType.TYPE_CLASS_PHONE
        }
        val phone = BerryEngine.resolveInputPolicy(phoneInfo)
        assertEquals("numeric", phone.fieldKind)
        assertFalse(phone.allowT9Decoding)
        assertTrue(phone.preferNumpad)

        val noSugInfo = EditorInfo().apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        }
        val noSug = BerryEngine.resolveInputPolicy(noSugInfo)
        assertFalse(noSug.allowSuggestions)
        assertTrue(noSug.allowT9Decoding)
        assertFalse(noSug.allowAutocorrect)
        assertFalse(noSug.allowAi)

        val emailInfo = EditorInfo().apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        }
        val email = BerryEngine.resolveInputPolicy(emailInfo)
        assertEquals("email", email.fieldKind)
        assertFalse(email.allowAutocorrect)
        assertFalse(email.allowAutoCapitalize)

        val urlInfo = EditorInfo().apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        val url = BerryEngine.resolveInputPolicy(urlInfo)
        assertEquals("url", url.fieldKind)
        assertFalse(url.allowAutocorrect)

        val incognitoInfo = EditorInfo().apply {
            inputType = InputType.TYPE_CLASS_TEXT
            imeOptions = EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
        }
        val incognito = BerryEngine.resolveInputPolicy(incognitoInfo)
        assertTrue(incognito.isIncognito)
        assertFalse(incognito.allowLearning)
        assertFalse(incognito.allowAi)
        assertFalse(incognito.allowClipboardRecord)
    }

    @Test
    fun contextualDotDomainsAvoidDuplicates() {
        assertTrue(BerryEngine.getContextualDotPopupChars("standard", isRussian = true).isEmpty())

        val ruEmail = BerryEngine.getContextualDotPopupChars("email", isRussian = true)
        assertTrue(ruEmail.contains("@gmail.com"))
        assertTrue(ruEmail.contains("@yandex.ru"))
        assertTrue(ruEmail.contains("@mail.ru"))

        val ruUrl = BerryEngine.getContextualDotPopupChars("url", isRussian = true)
        assertTrue(ruUrl.contains(".ru"))
        assertTrue(ruUrl.contains(".рф"))

        assertEquals("gmail.com", BerryEngine.applyContextualDomainInsert("ivan@", "@gmail.com"))
        assertEquals("@gmail.com", BerryEngine.applyContextualDomainInsert("ivan", "@gmail.com"))
        assertEquals("ru", BerryEngine.applyContextualDomainInsert("site.", ".ru"))
        assertEquals(".ru", BerryEngine.applyContextualDomainInsert("site", ".ru"))
    }

    @Test
    fun clipboardTemplateVariablesExpandDeterministically() {
        val cal = Calendar.getInstance().apply {
            set(2026, Calendar.DECEMBER, 22, 9, 5, 0)
            set(Calendar.MILLISECOND, 0)
        }
        assertTrue(BerryEngine.hasTemplateVariables("Отчёт {date} {time}"))
        assertFalse(BerryEngine.hasTemplateVariables("const a = {unknown}"))

        assertEquals(
            "Отчёт 22.12.2026 (вт), 09:05 | 22.12.2026 09:05 | 2026",
            BerryEngine.expandClipboardTemplate(
                "Отчёт {date} ({weekday}), {time} | {DATETIME} | {year}",
                cal.timeInMillis,
                isRussian = true
            )
        )
        assertEquals(
            "Log Tue 22.12.2026",
            BerryEngine.expandClipboardTemplate(
                "Log {weekday} {date}",
                cal.timeInMillis,
                isRussian = false
            )
        )
    }

    @Test
    fun selectionCaseCyclingAndPairWrapping() {
        assertEquals("Привет", BerryEngine.cycleSelectionCase("привет"))
        assertEquals("ПРИВЕТ", BerryEngine.cycleSelectionCase("Привет"))
        assertEquals("привет", BerryEngine.cycleSelectionCase("ПРИВЕТ"))
        assertEquals("«Привет»", BerryEngine.cycleSelectionCase("«привет»"))
        assertEquals("12345", BerryEngine.cycleSelectionCase("12345"))

        assertEquals("«привет»", BerryEngine.wrapSelectionWithPair("привет", "«"))
        assertEquals("\\"привет\\"", BerryEngine.wrapSelectionWithPair("привет", "\\""))
        assertEquals("(привет)", BerryEngine.wrapSelectionWithPair("привет", "("))
        assertEquals("[привет]", BerryEngine.wrapSelectionWithPair("привет", "["))
        assertEquals("{привет}", BerryEngine.wrapSelectionWithPair("привет", "{"))
        assertNull(BerryEngine.wrapSelectionWithPair("привет", "а"))
        assertNull(BerryEngine.wrapSelectionWithPair("", "("))
    }

    @Test
    fun predictDisablesSuggestionsWhenPolicyForbids() {
        val result = BerryEngine.predict(
            beforeCursor = "прив",
            isRussian = true,
            settings = BerrySettings(),
            learnedWords = listOf("приветушки"),
            policy = InputPolicy(fieldKind = "password", allowSuggestions = false)
        )
        assertTrue(result.stripSuggestions.isEmpty())
        assertTrue(result.flickMap.isEmpty())
        assertNull(result.autocorrectPreview)
    }

    @Test
    fun keyTypographyResolvesModesAndClampsScale() {
        val defaultTypo = BerryEngine.resolveKeyTypography(BerrySettings())
        assertEquals(100, defaultTypo.fontScalePercent)
        assertEquals(100, defaultTypo.subLabelFontPercent)
        assertEquals("both", defaultTypo.subLabelMode)
        assertTrue(defaultTypo.showQwertyAltLabels)
        assertTrue(defaultTypo.showT9PrimaryLetters)
        assertTrue(defaultTypo.showT9SecondaryLegend)
        assertFalse(defaultTypo.bold)

        val primaryTypo = BerryEngine.resolveKeyTypography(
            BerrySettings(
                keyFontSizePercent = 120,
                keySubLabelFontPercent = 85,
                keySubLabelMode = "primary",
                keyFontBold = true
            )
        )
        assertEquals(120, primaryTypo.fontScalePercent)
        assertEquals(85, primaryTypo.subLabelFontPercent)
        assertTrue(primaryTypo.showQwertyAltLabels)
        assertTrue(primaryTypo.showT9PrimaryLetters)
        assertFalse(primaryTypo.showT9SecondaryLegend)
        assertTrue(primaryTypo.bold)

        val digitsTypo = BerryEngine.resolveKeyTypography(
            BerrySettings(
                keyFontSizePercent = 999,
                keySubLabelFontPercent = 10,
                keySubLabelMode = "digits"
            )
        )
        assertEquals(135, digitsTypo.fontScalePercent)
        assertEquals(70, digitsTypo.subLabelFontPercent)
        assertFalse(digitsTypo.showQwertyAltLabels)
        assertFalse(digitsTypo.showT9PrimaryLetters)
        assertFalse(digitsTypo.showT9SecondaryLegend)

        assertEquals(20f, BerryEngine.scaleKeyFont(16f, 1.25f, 11f, 24f), 0.001f)
        assertEquals(24f, BerryEngine.scaleKeyFont(16f, 2f, 11f, 24f), 0.001f)
    }

    @Test
    fun manualAccentNormalizesAndMaintainsContrast() {
        assertEquals("#00AAFF", BerryEngine.normalizeAccentHex("#0af"))
        assertEquals("#E11D48", BerryEngine.normalizeAccentHex("e11d48"))
        assertNull(BerryEngine.normalizeAccentHex(""))
        assertNull(BerryEngine.normalizeAccentHex("invalid"))

        assertTrue(BerryEngine.ACCENT_PRESETS.size >= 6)
        for (preset in BerryEngine.ACCENT_PRESETS) {
            val light = BerryEngine.deriveAccentPalette(preset.hex, false)!!
            val dark = BerryEngine.deriveAccentPalette(preset.hex, true)!!
            assertTrue(BerryEngine.contrastRatio(light.primaryArgb, light.onPrimaryArgb) >= 4.5)
            assertTrue(BerryEngine.contrastRatio(dark.primaryArgb, dark.onPrimaryArgb) >= 4.5)
            assertTrue(BerryEngine.contrastRatio(dark.flickBgArgb, dark.flickTextArgb) >= 4.5)
        }

        val lifted = BerryEngine.deriveAccentPalette("#101828", true)!!
        assertTrue(BerryEngine.contrastRatio(lifted.primaryArgb, 0xFF000000L) >= 4.5)
        assertNull(BerryEngine.deriveAccentPalette("", true))
    }

    @Test
    fun blockedWordsSuppressPredictionsT9AndAutocorrect() {
        val blocked = setOf("привет")
        val pred = BerryEngine.predict(
            beforeCursor = "прив",
            isRussian = true,
            settings = BerrySettings(),
            learnedWords = listOf("привет"),
            aiWords = listOf("привет"),
            blockedWords = blocked
        )
        assertFalse(pred.stripSuggestions.any { it.word.equals("привет", ignoreCase = true) })
        assertFalse(pred.flickMap.values.any { it.equals("привет", ignoreCase = true) })

        val fix = BerryEngine.correctTypo(
            rawWord = "приыет",
            isRussian = true,
            learned = listOf("привет"),
            contacts = emptyList(),
            shiftMode = "off",
            externalWords = emptyList(),
            blockedWords = blocked
        )
        assertNotEquals("привет", fix?.lowercase())

        val t9 = BerryEngine.predictT9(
            digits = BerryEngine.wordToT9Digits("привет", true),
            isRussian = true,
            learnedWords = listOf("привет"),
            blockedWords = blocked
        )
        assertFalse(t9.any { it.word.equals("привет", ignoreCase = true) })
    }

    @Test
    fun backupDiffSummaryFormatsRussianPluralsAndDeltas() {
        assertEquals("слово", BerryEngine.ruPlural(1, "слово", "слова", "слов"))
        assertEquals("слова", BerryEngine.ruPlural(3, "слово", "слова", "слов"))
        assertEquals("слов", BerryEngine.ruPlural(11, "слово", "слова", "слов"))
        assertEquals("слов", BerryEngine.ruPlural(18, "слово", "слова", "слов"))
        assertEquals("слово", BerryEngine.ruPlural(21, "слово", "слова", "слов"))

        val mergeMetrics = listOf(
            BackupDiffMetric("learnedWords", "Личные слова", 10, added = 18, removed = 0, updated = 0, result = 28),
            BackupDiffMetric("pinnedClipboard", "Шаблоны буфера", 1, added = 3, removed = 0, updated = 0, result = 4),
            BackupDiffMetric("textShortcuts", "Сокращения", 2, added = 2, removed = 0, updated = 0, result = 4)
        )
        assertEquals(
            "+18 слов, +3 шаблона, +2 сокращения",
            BerryEngine.formatBackupDiffSummary(mergeMetrics, 0, isMerge = true)
        )

        val replaceMetrics = listOf(
            BackupDiffMetric("learnedWords", "Личные слова", 10, added = 0, removed = 4, updated = 0, result = 6),
            BackupDiffMetric("textShortcuts", "Сокращения", 2, added = 0, removed = 0, updated = 1, result = 2)
        )
        assertEquals(
            "−4 слова, ~1 сокращение, 2 настройки",
            BerryEngine.formatBackupDiffSummary(replaceMetrics, 2, isMerge = false)
        )

        assertEquals(
            "Без изменений",
            BerryEngine.formatBackupDiffSummary(emptyList(), 0, isMerge = true)
        )
    }

    @Test
    fun aiPredictionGateSkipsT9AndRespectsCooldown() {
        val t9Active = BerryEngine.evaluateAiPredictionGate(
            aiEnabled = true,
            allowAi = true,
            beforeCursor = "привет",
            currentWord = "привет",
            isT9Layout = true,
            t9InputMode = "t9",
            hasActiveT9Session = true,
            hasActiveMultitap = false
        )
        assertFalse(t9Active.shouldRequest)
        assertEquals("t9_composing", t9Active.reason)

        val numpad = BerryEngine.evaluateAiPredictionGate(
            aiEnabled = true,
            allowAi = true,
            beforeCursor = "+7999123",
            currentWord = "7999123",
            isT9Layout = true,
            t9InputMode = "numpad",
            hasActiveT9Session = false,
            hasActiveMultitap = false
        )
        assertFalse(numpad.shouldRequest)
        assertEquals("t9_numpad", numpad.reason)

        val afterSpace = BerryEngine.evaluateAiPredictionGate(
            aiEnabled = true,
            allowAi = true,
            beforeCursor = "привет ",
            currentWord = "",
            isT9Layout = true,
            t9InputMode = "t9",
            hasActiveT9Session = false,
            hasActiveMultitap = false
        )
        assertTrue(afterSpace.shouldRequest)
        assertEquals(BerryEngine.AI_DEBOUNCE_AFTER_BOUNDARY_MS, afterSpace.delayMs)

        val midWord = BerryEngine.evaluateAiPredictionGate(
            aiEnabled = true,
            allowAi = true,
            beforeCursor = "пр",
            currentWord = "пр",
            isT9Layout = false,
            t9InputMode = "t9",
            hasActiveT9Session = false,
            hasActiveMultitap = false
        )
        assertFalse(midWord.shouldRequest)
        assertEquals("mid_word", midWord.reason)

        val cooldown = BerryEngine.evaluateAiPredictionGate(
            aiEnabled = true,
            allowAi = true,
            beforeCursor = "привет ",
            currentWord = "",
            isT9Layout = false,
            t9InputMode = "t9",
            hasActiveT9Session = false,
            hasActiveMultitap = false,
            cooldownUntilMs = 20_000L,
            nowMs = 10_000L
        )
        assertFalse(cooldown.shouldRequest)
        assertEquals("cooldown", cooldown.reason)

        assertEquals(15_000L, BerryEngine.computeRateLimitCooldownMs(1))
        assertEquals(30_000L, BerryEngine.computeRateLimitCooldownMs(2))
        assertEquals(60_000L, BerryEngine.computeRateLimitCooldownMs(5))
    }

    @Test
    fun translatorChainAndGoogleResponseParsing() {
        val allOn = BerrySettings(
            translatorEnabled = true,
            translatorAiEnabled = true,
            translatorGoogleWebEnabled = true,
            translatorMlKitEnabled = true,
            translatorPriority = "ai_first"
        )
        assertEquals(
            listOf("ai", "google_web", "mlkit"),
            BerryEngine.buildTranslatorChain(allOn, aiAllowed = true, hasGeminiKey = true)
        )
        assertEquals(
            listOf("google_web", "mlkit"),
            BerryEngine.buildTranslatorChain(allOn, aiAllowed = true, hasGeminiKey = false)
        )
        assertEquals(
            listOf("mlkit", "google_web", "ai"),
            BerryEngine.buildTranslatorChain(allOn.copy(translatorPriority = "offline_first"), aiAllowed = true, hasGeminiKey = true)
        )
        assertTrue(
            BerryEngine.buildTranslatorChain(allOn.copy(translatorEnabled = false), aiAllowed = true, hasGeminiKey = true).isEmpty()
        )
        assertEquals(
            "Gemini → Google → ML Kit",
            BerryEngine.formatTranslatorChainLabel(listOf("ai", "google_web", "mlkit"))
        )
        assertEquals("ai_first", BerryEngine.normalizeTranslatorPriority("unknown"))
        assertEquals("offline_first", BerryEngine.normalizeTranslatorPriority("offline_first"))
        val url = BerryEngine.buildGoogleTranslateWebUrl("Привет мир", "ru", "en")
        assertTrue(url.startsWith("https://translate.google.com/?sl=ru&tl=en&text="))
    }

    @Test
    fun geminiModelNormalizationAndFallback() {
        assertEquals("gemini-3.5-flash-lite", BerryEngine.normalizeGeminiModelId("gemini-3.5-flash-lite"))
        assertEquals("gemini-helium", BerryEngine.normalizeGeminiModelId("gemini-2.5-flash"))
        assertEquals("gemini-3.5-flash-lite", BerryEngine.normalizeGeminiModelId("gemini-2.5-flash-lite"))
        assertEquals("gemini-helium", BerryEngine.normalizeGeminiModelId("unknown-model"))

        assertEquals(
            listOf("gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen"),
            BerryEngine.buildGeminiModelChain("gemini-3.5-flash-lite", autoFallback = true)
        )
        assertEquals(
            listOf("gemini-helium"),
            BerryEngine.buildGeminiModelChain("gemini-helium", autoFallback = false)
        )
        assertEquals(
            "Flash-Lite → Helium → Hydrogen",
            BerryEngine.formatGeminiModelChainLabel("gemini-3.5-flash-lite", autoFallback = true)
        )

        assertTrue(BerryEngine.isFallbackableGeminiError(429, "limit"))
        assertTrue(BerryEngine.isFallbackableGeminiError(404, "not found"))
        assertTrue(BerryEngine.isFallbackableGeminiError(400, "RESOURCE_EXHAUSTED"))
        assertFalse(BerryEngine.isFallbackableGeminiError(403, "PERMISSION_DENIED"))
    }
}
`;
