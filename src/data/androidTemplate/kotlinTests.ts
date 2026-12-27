export const KOTLIN_BERRY_ENGINE_TEST = `package dev.berrytype.ime

import android.text.InputType
import android.view.inputmethod.EditorInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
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

        val extremes = listOf("#FFFF00", "#00FF66", "#B6FF00", "#00FFFF", "#FFFFFF", "#000000", "#2563EB", "#E11D48")
        for (hex in extremes) {
            for (dark in listOf(false, true)) {
                val p = BerryEngine.deriveAccentPalette(hex, dark)!!
                assertTrue(BerryEngine.contrastRatio(p.primaryArgb, p.onPrimaryArgb) >= 4.5)
                assertTrue(BerryEngine.contrastRatio(p.primaryContainerArgb, p.onPrimaryContainerArgb) >= 4.5)
                assertTrue(BerryEngine.contrastRatio(p.flickBgArgb, p.flickTextArgb) >= 4.5)
            }
        }
        assertEquals(0xFF111315L, BerryEngine.pickReadableOnArgb(0xFFFFFF00L))
        assertEquals(0xFFFFFFFFL, BerryEngine.pickReadableOnArgb(0xFF2563EBL))
        assertEquals("#FFFF00", BerryEngine.hslToHex(60f, 100f, 50f))
        assertEquals("#00FF00", BerryEngine.hslToHex(120f, 100f, 50f))
        val (h, s, l) = BerryEngine.argbToHsl(0xFFFF0000L)
        assertEquals(0f, h)
        assertEquals(100f, s)
        assertEquals(50f, l)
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

    @Test
    fun apiKeyEnvelopeAndMigrationHelpers() {
        val iv = ByteArray(12) { (it + 1).toByte() }
        val ct = ByteArray(24) { (it + 33).toByte() }
        val envelope = BerryEngine.encodeApiKeyEnvelope(iv, ct)
        assertTrue(envelope.startsWith(BerryEngine.API_KEY_ENVELOPE_PREFIX))
        assertTrue(BerryEngine.isEncryptedApiKeyEnvelope(envelope))

        val parsed = BerryEngine.parseApiKeyEnvelope(envelope)
        assertTrue(parsed != null)
        assertTrue(iv.contentEquals(parsed!!.first))
        assertTrue(ct.contentEquals(parsed.second))

        // Invalid envelopes are rejected without throwing
        assertNull(BerryEngine.parseApiKeyEnvelope(null))
        assertNull(BerryEngine.parseApiKeyEnvelope(""))
        assertNull(BerryEngine.parseApiKeyEnvelope("AIzaPlainTextKey"))
        assertNull(BerryEngine.parseApiKeyEnvelope("enc:v1:onlyonepart"))
        assertNull(BerryEngine.parseApiKeyEnvelope("enc:v1:a:b:c"))
        assertNull(BerryEngine.parseApiKeyEnvelope("enc:v1:!!!:@@@"))
        assertFalse(BerryEngine.isEncryptedApiKeyEnvelope("enc:v1:AAAA:AAAA")) // wrong IV/tag length

        // Legacy plaintext migration detection
        assertTrue(BerryEngine.shouldMigratePlaintextApiKey(null, "AIzaLegacyKey"))
        assertTrue(BerryEngine.shouldMigratePlaintextApiKey("corrupt-envelope", "AIzaLegacyKey"))
        assertFalse(BerryEngine.shouldMigratePlaintextApiKey(envelope, "AIzaLegacyKey"))
        assertFalse(BerryEngine.shouldMigratePlaintextApiKey(null, ""))
        assertFalse(BerryEngine.shouldMigratePlaintextApiKey(null, null))
    }

    @Test
    fun clipboardTtlAndSensitiveFilter() {
        val now = 100L * 3_600_000L
        val entries = listOf(
            ClipboardEntry("Старый шаблон", pinned = true, updatedAt = now - 500L * 3_600_000L),
            ClipboardEntry("Свежая запись", pinned = false, updatedAt = now - 30L * 60_000L),
            ClipboardEntry("Через 2 часа", pinned = false, updatedAt = now - 2L * 3_600_000L),
            ClipboardEntry("Через 30 часов", pinned = false, updatedAt = now - 30L * 3_600_000L)
        )

        assertEquals(24, BerryEngine.normalizeClipboardTtlHours(999))
        assertEquals(
            listOf("Старый шаблон", "Свежая запись"),
            BerryEngine.pruneExpiredClipboardEntries(entries, 1, now).map { it.text }
        )
        assertEquals(
            listOf("Старый шаблон", "Свежая запись", "Через 2 часа"),
            BerryEngine.pruneExpiredClipboardEntries(entries, 24, now).map { it.text }
        )
        assertEquals(4, BerryEngine.pruneExpiredClipboardEntries(entries, 0, now).size)

        assertTrue(BerryEngine.isValidLuhn("4242424242424242"))
        assertFalse(BerryEngine.isValidLuhn("4242424242424243"))
        assertEquals("card", BerryEngine.detectSensitiveClipboardKind("4242 4242 4242 4242"))
        assertEquals("card", BerryEngine.detectSensitiveClipboardKind("Карта: 4532-0151-1283-0366"))
        assertEquals("otp", BerryEngine.detectSensitiveClipboardKind("482910"))
        assertEquals("otp", BerryEngine.detectSensitiveClipboardKind("482 910"))
        assertEquals("otp", BerryEngine.detectSensitiveClipboardKind("Код подтверждения: 482910"))
        assertNull(BerryEngine.detectSensitiveClipboardKind("2026"))
        assertNull(BerryEngine.detectSensitiveClipboardKind("+7 999 123-45-67"))
        assertNull(BerryEngine.detectSensitiveClipboardKind("ул. Ленина, д. 12"))
    }

    @Test
    fun quickPasteChipFormattingAndFreshness() {
        val now = 1_700_000_000_000L
        assertTrue(BerryEngine.isQuickPasteFresh(now, now))
        assertTrue(BerryEngine.isQuickPasteFresh(now, now + BerryEngine.QUICK_PASTE_TTL_MS - 1_000L))
        assertFalse(BerryEngine.isQuickPasteFresh(now, now + BerryEngine.QUICK_PASTE_TTL_MS))
        assertFalse(BerryEngine.isQuickPasteFresh(now + 60_000L, now))
        assertFalse(BerryEngine.isQuickPasteFresh(0L, now))
        assertEquals(45_000L, BerryEngine.getQuickPasteRemainingMs(now, now + 15_000L))
        assertEquals(0L, BerryEngine.getQuickPasteRemainingMs(now, now + 70_000L))

        assertEquals("otp", BerryEngine.classifyQuickPasteKind("482910"))
        assertEquals("card", BerryEngine.classifyQuickPasteKind("4242 4242 4242 4242"))
        assertEquals("url", BerryEngine.classifyQuickPasteKind("https://www.github.com/ypBa4ev/BerryType"))
        assertEquals("text", BerryEngine.classifyQuickPasteKind("ул. Ленина,\\nд. 12, кв. 4"))

        assertEquals("Код: 482910", BerryEngine.formatQuickPasteChipLabel("Код подтверждения: 482910"))
        assertEquals("Код: 482 910", BerryEngine.formatQuickPasteChipLabel("482 910"))
        assertEquals("Вставить •••• 4242", BerryEngine.formatQuickPasteChipLabel("4242 4242 4242 4242"))
        assertEquals(
            "Вставить github.com/ypBa4ev…",
            BerryEngine.formatQuickPasteChipLabel("https://www.github.com/ypBa4ev/BerryType", "url", 18)
        )
        assertEquals(
            "Вставить ул. Ленина, д. 12,…",
            BerryEngine.formatQuickPasteChipLabel("ул. Ленина,\\n   д. 12,   кв. 4", "text", 18)
        )
        assertNull(BerryEngine.createQuickPasteClip("   ", now))
        assertNotNull(BerryEngine.createQuickPasteClip("482910", now))

        assertFalse(BerryEngine.canShowQuickPasteInField("password", false, "otp"))
        assertFalse(BerryEngine.canShowQuickPasteInField("standard", true, "text"))
        assertTrue(BerryEngine.canShowQuickPasteInField("otp", false, "otp"))
        assertFalse(BerryEngine.canShowQuickPasteInField("otp", false, "url"))
        assertTrue(BerryEngine.canShowQuickPasteInField("standard", false, "card"))
    }

    @Test
    fun mailtoHelpersAndClipboardSearch() {
        assertTrue(BerryEngine.isMailtoUri("mailto:alice@example.com"))
        assertTrue(BerryEngine.isMailtoUri("MAILTO:team%40berrytype.dev?subject=Hi"))
        assertFalse(BerryEngine.isMailtoUri("mailto:not-an-email"))
        assertFalse(BerryEngine.isMailtoUri("alice@example.com"))

        assertEquals("alice@example.com", BerryEngine.extractEmailAddress("alice@example.com"))
        assertEquals("team@berrytype.dev", BerryEngine.extractEmailAddress("mailto:team@berrytype.dev?subject=Hi"))
        assertEquals("user@domain.ru", BerryEngine.extractEmailAddress("MAILTO:user%40domain.ru#top"))
        assertNull(BerryEngine.extractEmailAddress("Обычный текст"))

        assertEquals("mailto:alice@example.com", BerryEngine.buildMailtoUri("alice@example.com"))
        assertEquals("mailto:team@berrytype.dev?subject=Hi", BerryEngine.buildMailtoUri("mailto:team@berrytype.dev?subject=Hi"))
        assertNull(BerryEngine.buildMailtoUri("hello"))

        assertTrue(BerryEngine.isLikelyUrlEntry("https://github.com/ypBa4ev/BerryType"))
        assertFalse(BerryEngine.isLikelyUrlEntry("https://example.com текст"))

        val sample = listOf(
            ClipboardEntry("Отчёт от {date}", pinned = true, updatedAt = 10L),
            ClipboardEntry("mailto:support@berrytype.dev?subject=Help", pinned = true, updatedAt = 9L),
            ClipboardEntry("alina@berrytype.dev", pinned = false, updatedAt = 8L),
            ClipboardEntry("https://github.com/ypBa4ev/BerryType", pinned = false, updatedAt = 7L),
            ClipboardEntry("ул. Ленина, д. 12", pinned = false, updatedAt = 6L)
        )

        assertEquals(
            listOf("Отчёт от {date}", "mailto:support@berrytype.dev?subject=Help"),
            BerryEngine.filterClipboardEntries(sample, "", "pinned").map { it.text }
        )
        assertEquals(
            listOf("mailto:support@berrytype.dev?subject=Help", "alina@berrytype.dev"),
            BerryEngine.filterClipboardEntries(sample, "", "email").map { it.text }
        )
        assertEquals(
            listOf("https://github.com/ypBa4ev/BerryType"),
            BerryEngine.filterClipboardEntries(sample, "", "url").map { it.text }
        )
        assertEquals(
            listOf(
                "mailto:support@berrytype.dev?subject=Help",
                "alina@berrytype.dev",
                "https://github.com/ypBa4ev/BerryType"
            ),
            BerryEngine.filterClipboardEntries(sample, "BERRYTYPE", "all").map { it.text }
        )
        assertEquals(
            listOf("mailto:support@berrytype.dev?subject=Help", "alina@berrytype.dev"),
            BerryEngine.filterClipboardEntries(sample, "почта", "all").map { it.text }
        )
        assertEquals(
            listOf("https://github.com/ypBa4ev/BerryType"),
            BerryEngine.filterClipboardEntries(sample, "ссылка", "all").map { it.text }
        )
    }

    @Test
    fun fallbackStatusHelpersFormatModelAndProviderFallbacks() {
        assertEquals("429", BerryEngine.extractGeminiFallbackReason(429, "rate limit"))
        assertEquals("404", BerryEngine.extractGeminiFallbackReason(404, "not found"))
        assertEquals("503", BerryEngine.extractGeminiFallbackReason(503, "unavailable"))
        assertEquals("429", BerryEngine.extractGeminiFallbackReason(0, "RESOURCE_EXHAUSTED"))

        assertEquals("429", BerryEngine.formatFallbackReasonShort("ai_rate_limited"))
        assertEquals("нет ключа", BerryEngine.formatFallbackReasonShort("ai_not_configured"))
        assertNull(BerryEngine.formatFallbackReasonShort(null))

        assertEquals("Helium", BerryEngine.formatUsedModelStatus("gemini-helium"))
        assertEquals(
            "Flash-Lite → Helium (429)",
            BerryEngine.formatUsedModelStatus("gemini-helium", "gemini-3.5-flash-lite", "429")
        )
        assertEquals(
            "Helium",
            BerryEngine.formatUsedModelStatus("gemini-helium", "gemini-helium", "429")
        )

        assertEquals(
            "Gemini · Helium",
            BerryEngine.formatTranslatorBadgeLabel("ai", usedModel = "gemini-helium")
        )
        assertEquals(
            "Gemini · Helium (429)",
            BerryEngine.formatTranslatorBadgeLabel(
                "ai",
                usedModel = "gemini-helium",
                fallbackFromModel = "gemini-3.5-flash-lite",
                modelFallbackReason = "429"
            )
        )
        assertEquals(
            "Google (429)",
            BerryEngine.formatTranslatorBadgeLabel("google_web", fallbackReason = "ai_rate_limited")
        )
        assertEquals("Google", BerryEngine.formatTranslatorBadgeLabel("google_web"))
    }

    @Test
    fun translationCacheAndSelectionHelpers() {
        val k1 = BerryEngine.buildTranslationCacheKey(
            text = "  Привет   мир ",
            sourceLang = "auto",
            targetLang = "en",
            chain = listOf("ai", "google_web"),
            model = "gemini-helium",
            autoFallback = true
        )
        val k2 = BerryEngine.buildTranslationCacheKey(
            text = "Привет мир",
            sourceLang = "auto",
            targetLang = "en",
            chain = listOf("ai", "google_web"),
            model = "gemini-helium",
            autoFallback = true
        )
        val kDiff = BerryEngine.buildTranslationCacheKey(
            text = "Привет мир",
            sourceLang = "auto",
            targetLang = "en",
            chain = listOf("ai", "google_web"),
            model = "gemini-4-hydrogen",
            autoFallback = true
        )
        assertEquals(k1, k2)
        assertNotEquals(k1, kDiff)

        assertEquals("выделено" to true, BerryEngine.resolveTranslateInitialText("  выделено ", "всё поле"))
        assertEquals("всё поле" to false, BerryEngine.resolveTranslateInitialText("  ", "  всё поле "))

        assertEquals("Перевести «Hello»", BerryEngine.formatSelectionTranslateChipLabel("Hello"))
        assertTrue(BerryEngine.shouldShowSelectionTranslateChip("Привет", true, "standard"))
        assertFalse(BerryEngine.shouldShowSelectionTranslateChip("12345", true, "standard"))
        assertFalse(BerryEngine.shouldShowSelectionTranslateChip("secret", true, "password"))
        assertFalse(BerryEngine.shouldShowSelectionTranslateChip("Привет", false, "standard"))
    }

    @Test
    fun testAutoUpdateSchedulingHelpers() {
        assertEquals(listOf(0, 1, 6, 12, 24), BerryEngine.AUTO_UPDATE_INTERVAL_OPTIONS)
        assertEquals(0, BerryEngine.normalizeAutoUpdateIntervalHours(0))
        assertEquals(6, BerryEngine.normalizeAutoUpdateIntervalHours(6))
        assertEquals(24, BerryEngine.normalizeAutoUpdateIntervalHours(99))
        assertEquals("Выкл", BerryEngine.formatAutoUpdateIntervalLabel(0))
        assertEquals("12 ч", BerryEngine.formatAutoUpdateIntervalLabel(12))

        assertTrue(BerryEngine.isNewerVersion("v0.0.34-b1", "0.0.33"))
        assertTrue(BerryEngine.isNewerVersion("v0.1.0", "0.0.33"))
        assertFalse(BerryEngine.isNewerVersion("v0.0.33-b42", "0.0.33"))
        assertFalse(BerryEngine.isNewerVersion("v0.0.32", "0.0.33"))
        assertFalse(BerryEngine.isNewerVersion(null, "0.0.33"))

        val now = 1_800_000_000_000L
        assertFalse(BerryEngine.shouldAutoCheckUpdate(0, 0L, now))
        assertTrue(BerryEngine.shouldAutoCheckUpdate(6, 0L, now))
        assertFalse(BerryEngine.shouldAutoCheckUpdate(6, now - 5L * 3_600_000L, now))
        assertTrue(BerryEngine.shouldAutoCheckUpdate(6, now - 6L * 3_600_000L, now))
        assertFalse(BerryEngine.shouldAutoCheckUpdate(1, now + 10_000L, now))

        assertEquals("никогда", BerryEngine.formatLastCheckedRelative(0L, now))
        assertEquals("только что", BerryEngine.formatLastCheckedRelative(now - 20_000L, now))
        assertEquals("15 мин назад", BerryEngine.formatLastCheckedRelative(now - 15L * 60_000L, now))
        assertEquals("4 ч назад", BerryEngine.formatLastCheckedRelative(now - 4L * 3_600_000L, now))
        assertEquals("2 дн назад", BerryEngine.formatLastCheckedRelative(now - 2L * 86_400_000L, now))
    }

    @Test
    fun testPerAppLayoutMemoryHelpers() {
        assertEquals("org.telegram.messenger", BerryEngine.normalizePackageName("  Org.Telegram.Messenger! "))
        assertEquals("", BerryEngine.normalizePackageName("x"))

        // Terminals / code editors -> EN
        assertEquals("en", BerryEngine.inferDefaultAppLang("com.termux"))
        assertEquals("en", BerryEngine.inferDefaultAppLang("com.server.auditor.ssh.client"))
        assertEquals("en", BerryEngine.inferDefaultAppLang("com.foxdebug.acode"))

        // Browsers (address bar doubles as search) & messengers -> RU
        assertEquals("ru", BerryEngine.inferDefaultAppLang("com.android.chrome"))
        assertEquals("ru", BerryEngine.inferDefaultAppLang("org.mozilla.firefox"))
        assertEquals("ru", BerryEngine.inferDefaultAppLang("com.yandex.browser"))
        assertEquals("ru", BerryEngine.inferDefaultAppLang("org.telegram.messenger"))
        assertEquals("ru", BerryEngine.inferDefaultAppLang("com.radolyn.ayugram"))
        assertEquals("ru", BerryEngine.inferDefaultAppLang("ru.max.messenger"))

        // Boundary check for short tokens
        assertNull(BerryEngine.inferDefaultAppLang("com.example.climax"))
        assertNull(BerryEngine.inferDefaultAppLang("com.google.android.keep"))

        val saved = listOf(
            AppLayoutProfile(
                packageName = "com.android.chrome",
                isRussian = false,
                layoutMode = "t9",
                updatedAt = 1000L
            )
        )
        val fromSaved = BerryEngine.resolvePerAppProfile(
            packageName = "com.android.chrome",
            profiles = saved,
            enabled = true,
            fallbackIsRussian = true,
            fallbackLayoutMode = "qwerty"
        )
        assertEquals(false, fromSaved?.isRussian)
        assertEquals("t9", fromSaved?.layoutMode)
        assertEquals("saved", fromSaved?.source)

        val browserUri = BerryEngine.resolvePerAppProfile(
            packageName = "org.mozilla.fenix",
            profiles = saved,
            enabled = true,
            fieldKind = "uri",
            fallbackIsRussian = false,
            fallbackLayoutMode = "qwerty"
        )
        assertEquals(true, browserUri?.isRussian)
        assertEquals("heuristic", browserUri?.source)

        assertNull(BerryEngine.resolvePerAppProfile("com.termux", saved, enabled = false))
        assertNull(BerryEngine.resolvePerAppProfile("com.termux", saved, enabled = true, isIncognito = true))
        assertNull(BerryEngine.resolvePerAppProfile("com.android.chrome", saved, enabled = true, fieldKind = "password"))
        assertNull(BerryEngine.resolvePerAppProfile("com.android.chrome", saved, enabled = true, fieldKind = "otp"))
    }

    @Test
    fun testExternalWordStoreLookup() {
        val store = ExternalWordStore.fromSortedWords(
            listOf("ёршик", "ёршика", "абакан", "привет", "приветствие", "яблоко", "привет")
        )
        assertEquals(6, store.size)
        assertTrue(store.contains("ёршик"))
        assertTrue(store.contains("ЁРШИКА"))
        assertTrue(store.contains("абакан"))
        assertTrue(store.contains("яблоко"))
        assertFalse(store.contains("несуществующее"))
        assertTrue(store.hasPrefix("прив"))
        assertTrue(store.hasPrefix("ёрш"))
        assertFalse(store.hasPrefix("ыыы"))
        assertEquals(listOf("приветствие"), store.prefixMatches("привет", limit = 5, excludeExact = true))
        assertEquals(listOf("ёршик", "ёршика"), store.prefixMatches("ёрш", limit = 5, excludeExact = false))
    }

    @Test
    fun testSoundProfileHelpers() {
        assertEquals(listOf("blackberry", "nokia", "soft", "mechanical"), BerryEngine.SOUND_PROFILE_IDS)
        assertEquals("blackberry", BerryEngine.normalizeSoundProfile("unknown"))
        assertEquals("nokia", BerryEngine.normalizeSoundProfile(" NOKIA "))
        assertEquals("berry_click.wav", BerryEngine.soundWavFileName("blackberry", "standard"))
        assertEquals("berry_tick.wav", BerryEngine.soundWavFileName("blackberry", "flick"))
        assertEquals("berry_nokia_space.wav", BerryEngine.soundWavFileName("nokia", "space"))

        BerryEngine.SOUND_PROFILE_IDS.forEach { profile ->
            val std = BerryEngine.resolveSoundKeySpec(profile, "standard", specialKeyTones = true)
            val space = BerryEngine.resolveSoundKeySpec(profile, "space", specialKeyTones = true)
            val enter = BerryEngine.resolveSoundKeySpec(profile, "enter", specialKeyTones = true)
            val bs = BerryEngine.resolveSoundKeySpec(profile, "backspace", specialKeyTones = true)
            val flick = BerryEngine.resolveSoundKeySpec(profile, "flick", specialKeyTones = true)

            assertTrue(space.baseFreq < std.baseFreq)
            assertNotEquals(enter.baseFreq, std.baseFreq)
            assertNotEquals(bs.baseFreq, std.baseFreq)
            assertNotEquals(flick.baseFreq, std.baseFreq)

            assertEquals(std, BerryEngine.resolveSoundKeySpec(profile, "space", specialKeyTones = false))
            assertEquals(std, BerryEngine.resolveSoundKeySpec(profile, "enter", specialKeyTones = false))
            assertEquals(std, BerryEngine.resolveSoundKeySpec(profile, "backspace", specialKeyTones = false))
            assertEquals(flick, BerryEngine.resolveSoundKeySpec(profile, "flick", specialKeyTones = false))
        }
    }

    @Test
    fun testTouchCalibrationHelpers() {
        assertEquals(-12f, BerryEngine.clampTouchOffset(-25f), 0.001f)
        assertEquals(12f, BerryEngine.clampTouchOffset(25f), 0.001f)
        assertEquals(3.5f, BerryEngine.clampTouchOffset(3.26f), 0.001f)

        var state = TouchCalibrationState(0f, 0f, 0)
        repeat(25) {
            state = BerryEngine.applyTouchBiasSample(state, -4f, 5f, 36f, 46f)
        }
        assertTrue(state.offsetX < -2.5f)
        assertTrue(state.offsetY > 3.2f)
        val afterOutlier = BerryEngine.applyTouchBiasSample(state, 90f, -90f, 36f, 46f)
        assertEquals(state, afterOutlier)

        val guided = BerryEngine.computeGuidedCalibrationOffset(
            listOf(-4f to 5f, -3.8f to 4.8f, -4.1f to 5.1f, -3.9f to 4.9f, -4f to 5f, 19f to -18f)
        )
        assertNotNull(guided)
        assertEquals(-4f, guided!!.offsetX, 0.6f)
        assertEquals(5f, guided.offsetY, 0.6f)

        val centers = mapOf('f' to (100f to 100f), 'g' to (132f to 100f))
        val sizes = mapOf('f' to (32f to 44f), 'g' to (32f to 44f))
        val hit = BerryEngine.resolveCalibratedKeyChar(113f, 102f, centers, sizes, -6f, 2f, enabled = true, fallbackChar = 'f')
        assertEquals('g', hit)
        assertEquals('f', BerryEngine.resolveCalibratedKeyChar(113f, 102f, centers, sizes, -6f, 2f, enabled = false, fallbackChar = 'f'))
        assertEquals("X -2.5 · Y +3.0 dp", BerryEngine.formatTouchBiasSummary(-2.5f, 3f, enabled = true))
    }
}



`;
