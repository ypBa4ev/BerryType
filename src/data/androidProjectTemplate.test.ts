import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getAndroidGitHubTemplateFiles } from './androidProjectTemplate';

function checkBalancedBracesAndParens(kotlinSource: string, filename: string): void {
  let braces = 0;
  let parens = 0;
  let inString = false;
  let inChar = false;
  let inLineComment = false;
  let escaped = false;

  for (let i = 0; i < kotlinSource.length; i++) {
    const ch = kotlinSource[i];
    const next = kotlinSource[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (escaped) {
      escaped = false;
      continue;
    }

    if (inString) {
      if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (inChar) {
      if (ch === '\\') {
        escaped = true;
      } else if (ch === "'") {
        inChar = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "'") {
      inChar = true;
      continue;
    }

    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '(') parens++;
    else if (ch === ')') parens--;

    assert.ok(braces >= 0, `${filename}: unexpected closing '}' at index ${i}`);
    assert.ok(parens >= 0, `${filename}: unexpected closing ')' at index ${i}`);
  }

  assert.equal(inString, false, `${filename}: unterminated string literal`);
  assert.equal(inChar, false, `${filename}: unterminated char literal`);
  assert.equal(braces, 0, `${filename}: unbalanced braces (${braces})`);
  assert.equal(parens, 0, `${filename}: unbalanced parentheses (${parens})`);
}

test('android GitHub template exports full 6-file Kotlin Compose IME architecture', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, f.content]));

  const requiredPaths = [
    'README.md',
    '.github/workflows/android-apk.yml',
    'android/settings.gradle.kts',
    'android/gradle.properties',
    'android/build.gradle.kts',
    'android/app/build.gradle.kts',
    'android/app/src/main/AndroidManifest.xml',
    'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    'android/app/src/main/res/drawable/ic_launcher_background.xml',
    'android/app/src/main/res/drawable/ic_launcher_foreground.xml',
    'android/app/src/main/res/drawable/ic_launcher_monochrome.xml',
    'android/app/src/main/res/xml/file_paths.xml',
    'android/app/src/main/res/xml/method.xml',
    'android/app/src/main/assets/dict_ru.txt',
    'android/app/src/main/assets/dict_en.txt',
    'android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt',
    'android/app/src/main/java/dev/berrytype/ime/BerryTheme.kt',
    'android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt',
    'android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt',
    'android/app/src/main/java/dev/berrytype/ime/MainActivity.kt',
    'android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt',
  ];

  for (const p of requiredPaths) {
    assert.ok(byPath.has(p), `Missing exported file: ${p}`);
    const content = byPath.get(p)!;
    assert.ok(content.length > 40, `File too short: ${p}`);
  }

  const dictRu = String(byPath.get('android/app/src/main/assets/dict_ru.txt')).trim().split('\n');
  const dictEn = String(byPath.get('android/app/src/main/assets/dict_en.txt')).trim().split('\n');
  assert.ok(dictRu.length >= 15000, `Expected dict_ru.txt >= 15000 words, got ${dictRu.length}`);
  assert.ok(dictEn.length >= 15000, `Expected dict_en.txt >= 15000 words, got ${dictEn.length}`);
  assert.ok(dictRu.includes('холодильник') && dictRu.includes('велосипед') && dictRu.includes('путешествие'));
  assert.ok(dictEn.includes('environment') && dictEn.includes('comfortable') && dictEn.includes('architecture'));

  assert.equal(byPath.has('android/app/berrytype-debug.p12'), false, 'Keystore must not be bundled in exported repo files');

  const gradle = String(byPath.get('android/app/build.gradle.kts'));
  assert.ok(gradle.includes('BERRY_KEYSTORE_PATH'));
  assert.ok(gradle.includes('BERRY_KEYSTORE_PASSWORD'));
  assert.ok(gradle.includes('BERRY_KEY_ALIAS'));
  assert.ok(gradle.includes('BERRY_KEY_PASSWORD'));
  assert.equal(gradle.includes('berrytype-update-key'), false, 'Hardcoded keystore password must be removed');
  assert.ok(gradle.includes('storeType = "PKCS12"'));
  assert.ok(gradle.includes('versionCode = if (buildNum <= 1) 230 else 224 + buildNum'));
  assert.ok(gradle.includes('versionName = "0.0.27"'));
  assert.ok(gradle.includes('buildConfig = true'));
  assert.ok(gradle.includes('isMinifyEnabled = true'));
  assert.ok(gradle.includes('isShrinkResources = true'));
  assert.ok(gradle.includes('Refusing to fall back to a random debug keystore'));

  const proguard = String(byPath.get('android/app/proguard-rules.pro'));
  assert.ok(proguard.includes('dev.berrytype.ime.BerryImeService'));
  assert.ok(proguard.includes('dev.berrytype.ime.MainActivity'));
  assert.ok(proguard.includes('dev.berrytype.ime.BuildConfig'));
  assert.ok(proguard.includes('androidx.core.content.FileProvider'));
  assert.ok(proguard.includes('-renamesourcefileattribute SourceFile'));

  const manifest = String(byPath.get('android/app/src/main/AndroidManifest.xml'));
  assert.ok(manifest.includes('REQUEST_INSTALL_PACKAGES'));
  assert.ok(manifest.includes('android.permission.READ_CONTACTS'));
  assert.ok(manifest.includes('android.permission.RECORD_AUDIO'));
  assert.ok(manifest.includes('androidx.core.content.FileProvider'));
  assert.ok(manifest.includes('android:icon="@mipmap/ic_launcher"'));
  assert.ok(manifest.includes('android:roundIcon="@mipmap/ic_launcher_round"'));

  const adaptiveXml = String(byPath.get('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'));
  assert.ok(adaptiveXml.includes('<adaptive-icon'));
  assert.ok(adaptiveXml.includes('@drawable/ic_launcher_background'));
  assert.ok(adaptiveXml.includes('@drawable/ic_launcher_foreground'));
  assert.ok(adaptiveXml.includes('@drawable/ic_launcher_monochrome'));
  const iconBgXml = String(byPath.get('android/app/src/main/res/drawable/ic_launcher_background.xml'));
  assert.ok(iconBgXml.includes('xmlns:aapt="http://schemas.android.com/aapt"'));
  assert.ok(iconBgXml.includes('<gradient'));
  const iconFgXml = String(byPath.get('android/app/src/main/res/drawable/ic_launcher_foreground.xml'));
  assert.ok(iconFgXml.includes('#FF86D6AD'));

  const kotlinFiles = files.filter((f) => f.path.endsWith('.kt'));
  assert.equal(kotlinFiles.length, 6);

  for (const kf of kotlinFiles) {
    const src = String(kf.content);
    assert.match(src, /^package dev\.berrytype\.ime/, `${kf.path} must start with package declaration`);
    assert.equal(src.includes('undefined'), false, `${kf.path} contains literal 'undefined'`);
    checkBalancedBracesAndParens(src, kf.path);
  }
});

test('BerryImeService and BerryEngine include full BlackBerry UI, AI, tactile feedback, and proper z-order', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  assert.ok(prefs.includes('registerListener'), 'BerryPrefs must support live preference listeners');
  assert.ok(prefs.includes('geminiApiKey'), 'BerryPrefs must persist Gemini API key');
  assert.ok(prefs.includes('"ypBa4ev/BerryType"'), 'BerryPrefs must pre-fill ypBa4ev/BerryType');
  assert.ok(prefs.includes('data class ExternalDictionary') && prefs.includes('parseDictionaryText'), 'BerryPrefs must store and parse external dictionaries');
  assert.ok(prefs.includes('removeLearnedWord') && prefs.includes('loadActiveExternalWords'), 'BerryPrefs must remove learned words and collect active external words');
  assert.ok(
    prefs.includes('ContactsContract.Contacts.CONTENT_URI') &&
      prefs.includes('Manifest.permission.READ_CONTACTS') &&
      prefs.includes('Manifest.permission.RECORD_AUDIO') &&
      prefs.includes('fun hasAudioPermission') &&
      prefs.includes('val voiceMode: String = "smart"') &&
      prefs.includes('fun syncContactsFromDevice') &&
      prefs.includes('fun parseContactDisplayNames') &&
      prefs.includes('val numberRowEnabled: Boolean = false') &&
      prefs.includes('val oneHandedMode: String = "off"') &&
      prefs.includes('val swipeSensitivity: String = "medium"'),
    'BerryPrefs must query ContactsContract and persist voiceMode, numberRowEnabled, oneHandedMode, and swipeSensitivity'
  );
  assert.ok(
    prefs.includes('data class ClipboardEntry') &&
      prefs.includes('fun loadClipboardEntries') &&
      prefs.includes('fun togglePinClipboardItem') &&
      prefs.includes('fun clearUnpinnedClipboardHistory'),
    'BerryPrefs must persist pinned ClipboardEntry templates and clear only unpinned history'
  );
  assert.ok(
    prefs.includes('val xt9Enabled: Boolean = true') &&
      prefs.includes('val keyboardLayoutMode: String = "qwerty"') &&
      prefs.includes('val hapticFeedbackEnabled: Boolean = true') &&
      prefs.includes('"haptic_feedback_enabled"') &&
      prefs.includes('val flickChipFontSize: Int = 0') &&
      prefs.includes('"flick_chip_font_size"') &&
      prefs.includes('"flick_chip_width_dp"') &&
      prefs.includes('"flick_chip_height_dp"') &&
      prefs.includes('"flick_chip_outlined"') &&
      prefs.includes('fun loadLearnedBigrams') &&
      prefs.includes('fun recordBigram'),
    'BerryPrefs must persist xt9Enabled, keyboardLayoutMode, hapticFeedbackEnabled, flickChip settings, and learned bigrams'
  );

  const theme = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryTheme.kt')!;
  assert.ok(theme.includes('class BerryTactileFeedback'), 'BerryTheme must define BerryTactileFeedback');
  assert.ok(theme.includes('SoundPool') && theme.includes('berry_click.wav'));
  assert.ok(theme.includes('VibrationAttributes.USAGE_TOUCH'));
  assert.ok(
    theme.includes('if (settings.hapticFeedbackEnabled)') &&
      theme.includes('if (!vibrated && settings.hapticFeedbackEnabled)'),
    'BerryTactileFeedback must gate PRIMITIVE/EFFECT/performHapticFeedback behind settings.hapticFeedbackEnabled'
  );
  assert.ok(theme.includes('fun bodyHeight(physicalEmulation: Boolean, hasSubBar: Boolean, numberRowEnabled: Boolean = false): Dp'));
  assert.ok(theme.includes('val numberRowHeight: Dp'), 'BerryMetrics must compute compact numberRowHeight');

  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  assert.ok(engine.includes('KeyType.SHIFT') && engine.includes('KeyType.BACKSPACE'));
  assert.ok(engine.includes('KeyType.LAYER') && engine.includes('KeyType.GLOBE'));
  assert.ok(engine.includes('EMOJI_CATEGORIES'));
  assert.ok(engine.includes('RawKey("d", "\\$"'), 'Dollar alt-char must be escaped cleanly in Kotlin');
  assert.ok(engine.includes('object BerryAiClient'), 'BerryEngine must include Gemini BerryAiClient');
  assert.ok(engine.includes('computeSmartPunctuationEdit'), 'BerryEngine must include smart punctuation spacing');
  assert.ok(engine.includes('computeDoubleSpacePeriodDeleteCount'), 'BerryEngine must include double-space period detector');
  assert.ok(
    engine.includes('CORE_RU_LEXICON') &&
      engine.includes('CORE_EN_LEXICON') &&
      engine.includes('activeRuIndex') &&
      engine.includes('activeEnIndex') &&
      engine.includes('fun loadAssetDictionaries(context: Context): Boolean') &&
      engine.includes('fun dictionaryStats(): Pair<Int, Int>'),
    'BerryEngine must keep compact core fallback inline and load asset-backed RU/EN lexicons'
  );
  assert.ok(engine.includes('RU_TYPOS') && engine.includes('EN_TYPOS'), 'BerryEngine must include expanded typo maps');
  assert.ok(engine.includes('"понедельник"') && engine.includes('"schedule"'), 'BerryEngine must export expanded RU/EN core vocabulary');
  assert.ok(engine.includes('enum class EnterAction') && engine.includes('resolveEnterAction'), 'BerryEngine must resolve adaptive EnterAction from EditorInfo');
  assert.ok(engine.includes('fun isKnownWord') && engine.includes('fun resolveSpacebarLearnWord'), 'BerryEngine must detect unknown words for Spacebar swipe-up learning');
  assert.ok(engine.includes('data class AutocorrectUndoState') && engine.includes('fun canUndoAutocorrect'), 'BerryEngine must support Backspace autocorrect undo');
  assert.ok(engine.includes('shiftMode: String = "off"') && engine.includes('private fun capitalizeFirst'), 'BerryEngine must format predictions for shiftMode');
  assert.ok(engine.includes('externalWords: List<String> = emptyList()'), 'BerryEngine must accept externalWords across predict, correctTypo, and isKnownWord');
  assert.ok(
    engine.includes('data class InputPolicy') &&
      engine.includes('fun resolveInputPolicy') &&
      engine.includes('TYPE_TEXT_VARIATION_PASSWORD') &&
      engine.includes('IME_FLAG_NO_PERSONALIZED_LEARNING') &&
      engine.includes('TYPE_TEXT_FLAG_NO_SUGGESTIONS'),
    'BerryEngine must resolve InputPolicy for passwords, OTP, no-suggestions, and incognito EditorInfo flags'
  );
  assert.ok(
    engine.includes('popupChars: List<String>') &&
      engine.includes('fun computeBackspaceRepeatDelayMs') &&
      engine.includes('fun resolveAltPopupIndex') &&
      engine.includes('RawKey("е", "5", listOf("ё", "5"))') &&
      engine.includes('RawKey("х", "ъ", listOf("ъ", "[", "]"))'),
    'BerryEngine must define popupChars for keys/punctuation and accelerating Backspace repeat math'
  );
  assert.ok(
    !engine.includes('private val CONTACT_NAMES = listOf') &&
      engine.includes('contactNames: List<String> = emptyList()'),
    'BerryEngine must accept real contactNames parameter without hardcoded CONTACT_NAMES test list'
  );
  assert.ok(
    engine.includes('fun applyVoiceCommands') &&
      engine.includes('fun buildVoiceInsertion') &&
      engine.includes('fun encodePcm16MonoToWav') &&
      engine.includes('suspend fun refineVoiceDictation') &&
      engine.includes('suspend fun transcribeAndRefineAudio'),
    'BerryEngine and BerryAiClient must support voice commands, PCM->WAV encoding, and Gemini Voice Typing'
  );
  assert.ok(
    engine.includes('data class GestureThresholdsDp') &&
      engine.includes('fun resolveGestureThresholds') &&
      engine.includes('val isNumberRow: Boolean = false') &&
      engine.includes('numberRowEnabled: Boolean = false') &&
      engine.includes('val hideTopRowDigits = numberRowEnabled && rIdx == 0') &&
      engine.includes('if (spec.ch == "е") "ё" else null'),
    'BerryEngine must support optional numberRowEnabled, top-row digit replacement, and swipe sensitivity thresholds'
  );
  assert.ok(
    engine.includes('val EMOJI_QUICK_TAGS') &&
      engine.includes('EMOJI_SEARCH_KEYWORDS') &&
      engine.includes('fun searchEmojis('),
    'BerryEngine must include bilingual RU/EN emoji keyword search and quick tags'
  );
  assert.ok(
    engine.includes('data class T9KeySpec') &&
      engine.includes('data class T9SymbolSpec') &&
      engine.includes('T9_KEYPAD_RU') &&
      engine.includes('T9_KEYPAD_EN') &&
      engine.includes('T9_SYMBOL_PAGES_RU') &&
      engine.includes('T9_SYMBOL_PAGES_EN') &&
      engine.includes('fun getT9SymbolPages(') &&
      engine.includes('fun wordToT9Digits') &&
      engine.includes('private fun predictXt9Sloppy') &&
      engine.includes('fun predictT9(') &&
      engine.includes('learnedBigrams: Map<String, Map<String, Int>>'),
    'BerryEngine must implement unified XT9 Trie sloppy-type, bigrams, Classic 3x4 T9 predictor, and 3x4 T9 symbol pages'
  );

  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  assert.ok(
    ime.includes('WindowInsets.navigationBars.union(WindowInsets.displayCutout).only(') &&
      ime.includes('syncWindowLayoutPass') &&
      ime.includes('dispatchApplyWindowInsets') &&
      ime.includes('ensureImeResumed'),
    'IME must pad using navigationBars/displayCutout without ime inset leakage and resync SoftInputWindow layout on resume'
  );
  assert.ok(ime.includes('WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal'));
  assert.ok(ime.includes('LocalMinimumInteractiveComponentSize provides Dp.Unspecified'), 'IME must disable 48dp M3 bloat');
  assert.ok(ime.includes('BerryPrefs.registerListener'), 'IME must live-reload preferences immediately');
  assert.ok(ime.includes('tokens.fretBar'), 'IME must render BlackBerry metallic fret bars');
  assert.ok(ime.includes('BerryEmojiDrawer'), 'IME must wire Telegram-style emoji drawer');
  assert.ok(ime.includes('Icons.Rounded.Mic') && ime.includes('Icons.Rounded.ContentPaste'));
  assert.ok(ime.includes('predictions.flickMap'), 'IME must render floating flick-up predictions');
  assert.ok(ime.includes('wrapContentWidth(align = Alignment.CenterHorizontally, unbounded = true)'), 'Flick chips must center horizontally and not wrap/clip');
  assert.ok(
    ime.includes('text = flickWord') &&
      ime.includes('TextAlign.Center') &&
      ime.includes('PlatformTextStyle(includeFontPadding = false)') &&
      ime.includes('LineHeightStyle.Trim.Both') &&
      ime.includes('lineHeight = chipFontSp') &&
      ime.includes('settings.flickChipOutlined') &&
      ime.includes('border(1.5.dp, tokens.flickBg, chipShape)') &&
      ime.includes('Modifier.width(chipWidthDp)') &&
      ime.includes('Modifier.height(chipHeightDp)') &&
      !ime.includes('text = "↑$flickWord"'),
    'Flick chips must center plain word with trimmed font padding, dynamic chipFontSp, custom dimensions, and outlined transparent border mode'
  );
  assert.ok(
    !ime.includes('flashBanner("↑ Свайп: «$flickWord»")'),
    'Floating flick-up prediction chips must not have direct tap/clickable handler'
  );
  assert.ok(
    ime.includes('import androidx.compose.ui.layout.layout') &&
      ime.includes('import kotlin.math.roundToInt') &&
      ime.includes('val rowGapAboveDp = if (rowIdx == 0)') &&
      ime.includes('val topY = (-(rowGapAbovePx / 2f + placeable.height / 2f)).roundToInt()'),
    'IME must center flick chips symmetrically across the inter-row gap regardless of fontScale or chip height'
  );
  const spaceChipSection = ime.slice(ime.indexOf('4) BlackBerry Floating Spacebar Swipe-Up Add-to-Dictionary Word'), ime.indexOf('Berry Metallic Fret Bar'));
  assert.ok(
    !spaceChipSection.includes('.clickable'),
    'Floating spacebar swipe-up learn chip must not intercept taps with .clickable'
  );
  assert.ok(
    ime.includes('val rowKeyHeight = if (row.firstOrNull()?.isNumberRow == true)') &&
      ime.includes('.wrapContentSize(align = Alignment.TopCenter, unbounded = true)') &&
      ime.includes('.wrapContentSize(align = boxAlign, unbounded = true)') &&
      ime.includes('translationY = if (isPressed) pressedShiftPx else 0f'),
    'IME must lock Row and key Box heights to rowKeyHeight, use graphicsLayer for press depression, and isolate popups with unbounded wrapContentSize'
  );
  assert.ok(ime.includes('✨ ИИ') && ime.includes('BerryAiClient.fetchPredictions'));
  assert.ok(ime.includes('metrics.bodyHeight(settings.physicalEmulation, hasSubBarSlot, settings.numberRowEnabled)'), 'IME must lock body container height across all drawers and optional number row');
  assert.ok(ime.includes('BerryEngine.computeSmartPunctuationEdit'), 'IME must wire smart punctuation in handleKeyCommit');
  assert.ok(ime.includes('BerryEngine.computeDoubleSpacePeriodDeleteCount'), 'IME must wire fixed double-space period in handleSpace');
  assert.ok(ime.includes('BerryEngine.canUndoAutocorrect') && ime.includes('suppressedAutocorrectWord'), 'IME must revert autocorrect on immediate Backspace');
  assert.ok(ime.includes('activeEditorInfo') && ime.includes('performEditorAction'), 'IME must adapt Enter key icon and action to EditorInfo');
  assert.ok(ime.includes('EnterAction.SEARCH') && ime.includes('Icons.Rounded.Search'), 'IME must switch Enter key to Search magnifying glass');
  assert.ok(ime.includes('learnSpacebarWord') && ime.includes('spaceAutocorrectWord') && ime.includes('spaceLearnWord'), 'IME must support BlackBerry Spacebar autocorrect & swipe-up learn');
  assert.ok(ime.includes('private fun BerryShiftIcon') && ime.includes('isShiftCaps') && ime.includes('isShiftOnce') && ime.includes('shiftLongTriggered'), 'IME must render distinct 3-state Shift key and support Caps Lock');
  assert.ok(ime.includes('rememberUpdatedState'), 'IME pointerInput must use rememberUpdatedState so AI recomposition never drops taps');
  assert.ok(
    ime.includes('BerryEngine.resolveInputPolicy(editorInfo)') &&
      ime.includes('inputPolicy.allowLearning') &&
      ime.includes('inputPolicy.allowSuggestions') &&
      ime.includes('inputPolicy.allowClipboardRecord'),
    'BerryImeService must enforce InputPolicy across suggestions, learning, AI, and clipboard'
  );
  assert.ok(
    ime.includes('AltPopupOverlay') &&
      ime.includes('BerryEngine.computeBackspaceRepeatDelayMs') &&
      ime.includes('BerryEngine.resolveAltPopupIndex'),
    'BerryImeService must support accelerating Backspace repeat and alt-char popup drag picker'
  );
  assert.ok(
    ime.includes('BerryPrefs.loadCachedContactNames') &&
      ime.includes('BerryPrefs.syncContactsFromDevice') &&
      !ime.includes('listOf("Алина", "Соколова", "Алексей", "Дмитрий", "Мария")'),
    'BerryImeService must use real synced device contacts instead of hardcoded test list'
  );
  assert.ok(
    ime.includes('SpeechRecognizer.createSpeechRecognizer') &&
      ime.includes('AudioRecord(') &&
      ime.includes('commitVoicePhraseAndRefine') &&
      ime.includes('undoLastVoiceCommit') &&
      !ime.includes('startActivity(intent)'),
    'BerryImeService must use built-in SpeechRecognizer and AudioRecord instead of external voice Activity launch'
  );
  assert.ok(
    ime.includes('BerryEngine.resolveGestureThresholds(settings.swipeSensitivity)') &&
      ime.includes('BerryOneHandedGutter') &&
      ime.includes('Icons.Rounded.OpenInFull') &&
      ime.includes('Icons.Rounded.SwapHoriz') &&
      ime.includes('rowIdx < rows.lastIndex'),
    'BerryImeService must support one-handed gutter, dynamic fret rows, and configurable swipe sensitivity'
  );
  assert.ok(
    ime.includes('OnPrimaryClipChangedListener') &&
      ime.includes('addPrimaryClipChangedListener') &&
      ime.includes('removePrimaryClipChangedListener') &&
      ime.includes('EXTRA_IS_SENSITIVE') &&
      ime.includes('emojiSearchMode') &&
      ime.includes('BerryEngine.searchEmojis') &&
      !ime.includes('@Volatile var audioCaptureActive'),
    'BerryImeService must auto-track background clipboard copies safely, support emoji search mode, and avoid @Volatile on local variables'
  );
  assert.ok(
    !engine.includes('info.autofillHints'),
    'BerryEngine must not reference non-existent EditorInfo.autofillHints property'
  );
  assert.ok(
    ime.includes('BerryEngine.loadAssetDictionaries(context)'),
    'BerryImeService must load asset-backed RU/EN dictionaries asynchronously'
  );
  assert.ok(
    ime.includes('BerryT9KeypadGrid(') &&
      ime.includes('isSymbols = isSymbols') &&
      ime.includes('BerryEngine.getT9SymbolPages(') &&
      ime.includes('BerryEngine.predictT9(') &&
      ime.includes('commitT9Candidate(') &&
      ime.includes('BerryPrefs.recordBigram(') &&
      !ime.includes('settings.keyboardLayoutMode == "t9" && !isSymbols -> BerryT9KeypadGrid'),
    'BerryImeService must keep Classic 3x4 T9 layout active in ?123 symbols mode with inline composing and bigram learning'
  );
  assert.ok(
    ime.indexOf('1) Draw Keycap FIRST') < ime.indexOf('3) Iconic BlackBerry Floating Flick-Up Prediction Word'),
    'Keycap must be declared before floating flick-up chip so chip paints on top'
  );
  assert.ok(ime.includes('key.altChar'), 'IME must render secondary alt-char corner labels');

  const drawers = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt')!;
  assert.ok(drawers.includes('stickyHeader(key = "hdr-${cat.id}")'), 'Kotlin template interpolation must be preserved');
  assert.ok(drawers.includes('import androidx.compose.material.icons.automirrored.rounded.Send'), 'BerryDrawers must import AutoMirrored Send icon');
  assert.ok(drawers.includes('rememberScrollState') && drawers.includes('verticalScroll'), 'Drawers must scroll safely within locked height');
  assert.ok(drawers.includes('modifier: Modifier = Modifier'), 'Drawers must accept fillMaxSize modifier');
  assert.ok(drawers.includes('Gemini Аудио') && drawers.includes('Разрешить микрофон'), 'BerryVoiceDrawer must show Pixel Gemini voice mode switch and mic permission prompt');
  assert.ok(drawers.includes('Ряд цифр') && drawers.includes('Одной рукой') && drawers.includes('Свайпы') && drawers.includes('T9 3×4') && drawers.includes('XT9'), 'BerryQuickSettingsDrawer must expose XT9, T9 3x4, number row, one-handed, and swipe sensitivity controls');
  assert.ok(drawers.includes('ЗАКРЕПЛЁННЫЕ ШАБЛОНЫ') && drawers.includes('Icons.Rounded.PushPin') && drawers.includes('onOpenSearch'), 'BerryDrawers must render pinned clipboard templates and emoji search bar');
  assert.ok(
    drawers.includes('EditorSelectionModeIcon') &&
      drawers.includes('EditorRepeatableArrowButton') &&
      drawers.includes('Icons.Rounded.MoreVert') &&
      drawers.includes('var selectMode by remember') &&
      ime.includes('KeyEvent.META_SHIFT_ON'),
    'BerryEditorDrawer must render circular joystick cross D-pad, selection mode toggle, more menu, and SHIFT-based selection extension'
  );
  assert.ok(
    engine.includes('SYMPAGE') &&
      engine.includes('buildSymbolsPage1Rows') &&
      engine.includes('buildSymbolsPage2Rows') &&
      engine.includes('SYM_EXTRA_ROW_RU') &&
      engine.includes('RawKey("÷"') &&
      engine.includes('RawKey("«"') &&
      engine.includes('RawKey("™"') &&
      engine.includes('RawKey("¦"') &&
      engine.includes('RawKey("“"') &&
      engine.includes('RawKey("”"') &&
      engine.includes('id = "sym-numrow-${spec.ch}"') &&
      ime.includes('KeyType.SYMPAGE ->') &&
      ime.includes('var symbolsPage by remember'),
    'Android template must provide two-page BlackBerry ?123 symbols menu matching screenshots 1 & 2 and persistent number row'
  );

  const readme = byPath.get('README.md')!;
  assert.ok(
    readme.includes('v0.0.27') &&
      readme.includes('berrytype-backup') &&
      readme.includes('Экспорт и импорт бэкапа в JSON') &&
      readme.includes('Объединить') &&
      readme.includes('Заменить') &&
      readme.includes('Glide Typing') &&
      readme.includes('только с рамкой') &&
      readme.includes('Haptic-вибросигнал') &&
      readme.includes('Темы и макет') &&
      readme.includes('Текстовые сокращения') &&
      readme.includes('AMOLED') &&
      readme.includes('XT9') &&
      readme.includes('T9 (3×4)') &&
      readme.includes('джойстик') &&
      readme.includes('15 000+'),
    'README.md must document current v0.0.27 features including local JSON backup, Glide Typing, outlined prediction card customization, haptic toggle, Themes & Layout, text shortcuts, AMOLED, AI/About tabs, two-page ?123 symbols, XT9, T9 3x4, joystick editor, and dictionaries'
  );

  const workflow = byPath.get('.github/workflows/android-apk.yml')!;
  assert.ok(workflow.includes('contents: write'), 'Workflow must allow publishing release APK');
  assert.ok(workflow.includes('actions/checkout@v5'), 'Workflow must use Node 24 checkout@v5');
  assert.ok(workflow.includes('actions/setup-java@v5'), 'Workflow must use Node 24 setup-java@v5');
  assert.ok(workflow.includes('gradle/actions/setup-gradle@v5'), 'Workflow must use Node 24 setup-gradle@v5');
  assert.ok(workflow.includes('actions/upload-artifact@v6'), 'Workflow must use Node 24 upload-artifact@v6');
  assert.ok(workflow.includes('softprops/action-gh-release@v3'), 'Workflow must publish APK release with Node 24 action-gh-release@v3');
  assert.ok(workflow.includes('secrets.BERRY_KEYSTORE_BASE64'), 'Workflow must decode signing keystore from GitHub Secrets');
  assert.ok(workflow.includes('gradle assembleRelease --no-daemon'), 'Workflow must build Release APK');
  assert.ok(workflow.includes('app-release.apk') && workflow.includes('berrytype-v0.0.27-release-apk'), 'Workflow must upload and publish signed Release APK');
  assert.ok(workflow.includes('Verify signed Release APK'), 'Workflow must verify signed Release APK output exists');
  assert.ok(workflow.includes('EXPECTED_CERT_SHA256') && workflow.includes('apksigner'), 'Workflow must verify APK SHA-256 matches keystore');
  assert.equal(workflow.includes('assembleDebug'), false, 'Workflow should no longer build debug APK');
  assert.ok(workflow.includes('Remove temporary keystore') && workflow.includes('if: always()'), 'Workflow must delete temporary keystore after build');

  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  assert.ok(activity.includes('Параметры BlackBerry Keyboard'));
  assert.ok(
    activity.includes('Text("Темы и макет", fontSize = 12.sp)') &&
      activity.includes('Text("ИИ", fontSize = 12.sp)') &&
      activity.includes('Text("О приложении", fontSize = 12.sp)') &&
      !activity.includes('text = "Клавиатура и размеры"') &&
      activity.includes('selectedTab == 4') &&
      activity.includes('selectedTab == 5') &&
      activity.includes('selectedTab == 6') &&
      activity.includes('3 -> {') &&
      activity.includes('4 -> {') &&
      activity.includes('5 -> {') &&
      activity.includes('6 -> {') &&
      activity.indexOf('3 -> {') < activity.indexOf('4 -> {') &&
      activity.indexOf('4 -> {') < activity.indexOf('5 -> {') &&
      activity.indexOf('5 -> {') < activity.indexOf('6 -> {') &&
      activity.indexOf('Высота клавиатуры:') > activity.indexOf('4 -> {') &&
      activity.indexOf('Высота клавиатуры:') < activity.indexOf('5 -> {') &&
      activity.includes('val outcome: Pair<ExternalDictionary?, String> = withContext(Dispatchers.IO)') &&
      activity.includes('var res: Pair<ExternalDictionary?, String> = null to') &&
      activity.includes('while (hops <= 4)') &&
      activity.includes('val fileOrErr: Pair<File?, String?> = withContext(Dispatchers.IO)') &&
      activity.includes('var res: Pair<File?, String?> = null to') &&
      activity.includes('while (hops <= 5)'),
    'MainActivity must organize Themes & Layout (tab 4), AI (tab 5), and App Version/Updates (tab 6) after tab 3 with typed withContext Pair returns'
  );
  assert.ok(activity.includes('ИИ-предиктивный ввод (Gemini)'));
  assert.ok(activity.includes('enableEdgeToEdge()'));
  assert.ok(
    activity.includes('Icons.Rounded.CheckCircle') &&
      activity.includes('refreshImeActivationState()') &&
      activity.includes('enabledInputMethodList') &&
      activity.includes('Settings.Secure.DEFAULT_INPUT_METHOD') &&
      activity.includes('override fun onWindowFocusChanged') &&
      activity.includes('1. Клавиатура включена в настройках') &&
      activity.includes('2. BerryType выбрана активной клавиатурой'),
    'MainActivity must detect IME enabled/selected status across resume and focus changes and display checkmark completion states'
  );
  assert.ok(activity.includes('Обновление без переустановки'));
  assert.ok(activity.includes('FileProvider.getUriForFile'));
  assert.ok(activity.includes('ActivityResultContracts.OpenDocument') && activity.includes('Готовые наборы'), 'MainActivity must support importing external dictionaries and starter packs');
  assert.ok(activity.includes('BerryPrefs.removeLearnedWord') && activity.includes('BerryPrefs.clearLearnedWords'), 'MainActivity must manage and delete personal learned words');
  assert.ok(activity.includes('KeyboardType.Password') && activity.includes('KeyboardType.Number'), 'MainActivity must allow testing password and OTP input fields');
  assert.ok(
    activity.includes('Постоянный верхний ряд цифр (1–0)') &&
      activity.includes('Режим одной рукой') &&
      activity.includes('Чувствительность свайпов') &&
      activity.includes('Движок XT9 (промахи и биграммы)') &&
      activity.includes('T9 (3×4)'),
    'MainActivity must configure xt9Enabled, keyboardLayoutMode, numberRowEnabled, oneHandedMode, and swipeSensitivity'
  );
  assert.ok(
    activity.includes('ActivityResultContracts.RequestPermission()') &&
      activity.includes('Manifest.permission.READ_CONTACTS') &&
      activity.includes('Manifest.permission.RECORD_AUDIO') &&
      activity.includes('request_audio_perm') &&
      activity.includes('BerryPrefs.syncContactsFromDevice') &&
      activity.includes('ACTION_APPLICATION_DETAILS_SETTINGS') &&
      activity.includes('Встроенные словари: RU'),
    'MainActivity must request READ_CONTACTS and RECORD_AUDIO permissions, handle request_audio_perm intent, and show built-in dictionary sizes'
  );
  assert.ok(
    prefs.includes('AMOLED("amoled", "AMOLED")'),
    'BerryPrefs ThemeMode must include AMOLED variant'
  );
  assert.ok(
    theme.includes('amoled: Boolean = false') && theme.includes('keyboardBg = Color.Black'),
    'BerryTheme resolveBerryTokens must support true-black AMOLED override'
  );
  assert.ok(
    ime.includes('ThemeMode.DARK, ThemeMode.AMOLED -> true') &&
      ime.includes('val isAmoled = settings.themeMode == ThemeMode.AMOLED') &&
      ime.includes('resolveBerryTokens(context, settings.monetSeed, isDark, isAmoled)'),
    'BerryImeService must wire ThemeMode.AMOLED to resolveBerryTokens'
  );
  assert.ok(
    activity.includes('import androidx.compose.foundation.horizontalScroll') &&
      activity.includes('ThemeMode.DARK, ThemeMode.AMOLED -> true') &&
      activity.includes('val isAmoled = settings.themeMode == ThemeMode.AMOLED') &&
      activity.includes('Modifier.horizontalScroll(rememberScrollState())'),
    'MainActivity must import horizontalScroll and apply AMOLED pure-black MaterialTheme overrides'
  );
  assert.ok(
    prefs.includes('data class TextShortcut') &&
      prefs.includes('val textShortcutsEnabled: Boolean = true') &&
      prefs.includes('fun loadTextShortcuts') &&
      prefs.includes('fun saveTextShortcuts') &&
      engine.includes('fun resolveTextShortcut(') &&
      ime.includes('BerryEngine.resolveTextShortcut(word, textShortcuts)') &&
      activity.includes('Текстовые сокращения (автозамена)') &&
      activity.includes('BerryPrefs.saveTextShortcuts'),
    'Android template must implement configurable TextShortcuts in BerryPrefs, BerryEngine, BerryImeService, and MainActivity Extensions tab'
  );
  assert.ok(
    prefs.includes('val glideTypingEnabled: Boolean = true') &&
      prefs.includes('"glide_typing_enabled"') &&
      engine.includes('fun decodeGlide(') &&
      activity.includes('Непрерывный ввод свайпом (Glide Typing)') &&
      ime.includes('import androidx.compose.ui.layout.onGloballyPositioned') &&
      ime.includes('import androidx.compose.ui.layout.positionInRoot') &&
      ime.includes('StrokeJoin.Round') &&
      ime.includes('BerryEngine.decodeGlide(') &&
      ime.includes('fun commitGlideWord(') &&
      ime.includes('(!activeSettings.glideTypingEnabled || activeKey.type == KeyType.BACKSPACE)'),
    'Android template must implement Glide Typing across BerryPrefs, BerryEngine, MainActivity Extensions tab, and BerryImeService'
  );
  assert.ok(
    prefs.includes('fun countBackupSummary') &&
      prefs.includes('fun exportBackupJson') &&
      prefs.includes('fun importBackupJson') &&
      prefs.includes('"berrytype-backup"') &&
      activity.includes('CreateDocument("application/json")') &&
      activity.includes('Резервная копия (JSON)') &&
      activity.includes('Экспорт JSON') &&
      activity.includes('Импорт JSON') &&
      activity.includes('Объединить') &&
      activity.includes('Заменить'),
    'Android template must implement local JSON backup export/import in BerryPrefs and MainActivity About tab'
  );
});

test('workspace root android/ and .github/ files are materialized and match template exactly', () => {
  const files = getAndroidGitHubTemplateFiles();
  for (const entry of files) {
    const abs = path.resolve(process.cwd(), entry.path);
    assert.ok(fs.existsSync(abs), `Expected workspace file missing: ${entry.path}`);
    const onDisk = fs.readFileSync(abs);
    const expected = typeof entry.content === 'string'
      ? Buffer.from(entry.content, 'utf8')
      : Buffer.from(entry.content);
    assert.equal(
      Buffer.compare(onDisk, expected),
      0,
      `Workspace file ${entry.path} is out of sync with template`
    );
  }
});
