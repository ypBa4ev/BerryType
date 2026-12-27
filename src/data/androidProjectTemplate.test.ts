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

function checkValidKotlinEscapes(kotlinSource: string, filename: string): void {
  const validEscapes = new Set(['t', 'b', 'n', 'r', "'", '"', '\\', '$', 'u']);
  let line = 1;
  let col = 0;
  let inString = false;
  let inRawString = false;
  let inChar = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < kotlinSource.length; i++) {
    const ch = kotlinSource[i];
    const next = kotlinSource[i + 1];
    const next2 = kotlinSource[i + 2];

    if (ch === '\n') {
      line++;
      col = 0;
      inLineComment = false;
      continue;
    }
    col++;

    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
        col++;
      }
      continue;
    }
    if (inRawString) {
      if (ch === '"' && next === '"' && next2 === '"') {
        inRawString = false;
        i += 2;
        col += 2;
      }
      continue;
    }
    if (inString || inChar) {
      if (ch === '\\') {
        assert.ok(
          next !== undefined && validEscapes.has(next),
          `${filename}:${line}:${col}: unsupported Kotlin escape sequence '\\${next ?? ''}'`
        );
        if (next === 'u') {
          assert.match(
            kotlinSource.slice(i + 2, i + 6),
            /^[0-9a-fA-F]{4}$/,
            `${filename}:${line}:${col}: invalid Kotlin unicode escape sequence`
          );
        }
        i++;
        col++;
      } else if (inString && ch === '"') {
        inString = false;
      } else if (inChar && ch === "'") {
        inChar = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      col++;
    } else if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      col++;
    } else if (ch === '"' && next === '"' && next2 === '"') {
      inRawString = true;
      i += 2;
      col += 2;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "'") {
      inChar = true;
    }
  }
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
  assert.ok(gradle.includes('versionCode = if (buildNum <= 1) 264 else 256 + buildNum'));
  assert.ok(gradle.includes('versionName = "0.0.34"'));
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
  assert.equal(kotlinFiles.length, 7);
  assert.equal(kotlinFiles.filter((f) => f.path.includes('/src/main/')).length, 6);
  assert.equal(kotlinFiles.filter((f) => f.path.includes('/src/test/')).length, 1);

  for (const kf of kotlinFiles) {
    const src = String(kf.content);
    assert.match(src, /^package dev\.berrytype\.ime/, `${kf.path} must start with package declaration`);
    assert.equal(src.includes('undefined'), false, `${kf.path} contains literal 'undefined'`);
    checkBalancedBracesAndParens(src, kf.path);
    checkValidKotlinEscapes(src, kf.path);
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
    ime.includes('val rowKeyHeight = (if (row.firstOrNull()?.isNumberRow == true)') &&
      ime.includes('BoxWithConstraints(') &&
      ime.includes('rowFitScale') &&
      ime.includes('composeView.layoutParams = ViewGroup.LayoutParams(') &&
      ime.includes('navBarBottomPx') &&
      ime.includes('.wrapContentSize(align = Alignment.TopCenter, unbounded = true)') &&
      ime.includes('.wrapContentSize(align = boxAlign, unbounded = true)') &&
      ime.includes('translationY = if (isPressed) pressedShiftPx else 0f'),
    'IME must scale QWERTY rows proportionally via BoxWithConstraints if height is clamped, sync on navigationBars inset changes, use graphicsLayer for press depression, and isolate popups with unbounded wrapContentSize'
  );
  assert.ok(ime.includes('✨ ИИ') && ime.includes('BerryAiClient.fetchPredictions'));
  assert.ok(
    ime.includes('metrics.bodyHeight(settings.physicalEmulation, hasSubBarSlot, settings.numberRowEnabled)') &&
      theme.includes('val subBar = if (hasSubBar) (subBarHeight + 2.dp) else 0.dp'),
    'IME must lock body container height across all drawers, optional number row, and the 2.dp sub-bar gap'
  );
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
      engine.includes('val allowT9Decoding: Boolean = true') &&
      ime.includes('inputPolicy.allowT9Decoding') &&
      ime.includes('inputPolicy.allowLearning') &&
      ime.includes('inputPolicy.allowSuggestions') &&
      ime.includes('inputPolicy.allowClipboardRecord'),
    'BerryImeService must enforce InputPolicy across suggestions, learning, AI, clipboard, and keep T9 decoding active on NO_SUGGESTIONS text fields'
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
    readme.includes('v0.0.34') &&
      readme.includes('v0.0.33') &&
      readme.includes('v0.0.32') &&
      readme.includes('v0.0.31') &&
      readme.includes('v0.0.30') &&
      readme.includes('v0.0.29') &&
      readme.includes('v0.0.28') &&
      readme.includes('Автоматическая проверка обновлений') &&
      readme.includes('Память раскладки и режима по приложениям') &&
      readme.includes('5 000 слов') &&
      readme.includes('Звуковые профили клавиш') &&
      readme.includes('калибровка зон нажатия') &&
      readme.includes('Режим подсказок') &&
      readme.includes('Свайп от буквы') &&
      readme.includes('На панели (GBoard)') &&
      readme.includes('аккордеоны') &&
      readme.includes('usedModel') &&
      readme.includes('LRU-кэш') &&
      readme.includes('Раздельные проверки в GitHub Actions') &&
      readme.includes('Декомпозиция крупных модулей') &&
      readme.includes('Слайдеры цвета и контроль контраста ручного акцента') &&
      readme.includes('WCAG') &&
      readme.includes('Чип быстрой вставки свежего копирования') &&
      readme.includes('mailto:') &&
      readme.includes('Android Keystore') &&
      readme.includes('AES-256-GCM') &&
      readme.includes('Автоочистка незакреплённого буфера обмена (TTL)') &&
      readme.includes('Не запоминать коды и номера карт') &&
      readme.includes('Многодвижковый переводчик RU ↔ EN') &&
      readme.includes('ML Kit офлайн') &&
      readme.includes('Google Переводчик онлайн') &&
      readme.includes('Flash-Lite') &&
      readme.includes('Helium') &&
      readme.includes('Hydrogen') &&
      readme.includes('Забыть слово') &&
      readme.includes('Предпросмотр diff') &&
      readme.includes('Ручной акцент-цвет поверх Monet') &&
      readme.includes('Шрифт и подписи клавиш') &&
      readme.includes('123 / NumPad') &&
      readme.includes('Multitap') &&
      readme.includes('Контекстная точка') &&
      readme.includes('{date}') &&
      readme.includes('{time}') &&
      readme.includes('Операции над выделенным текстом') &&
      readme.includes('BerryEngineTest.kt') &&
      readme.includes('testDebugUnitTest') &&
      readme.includes('Nokia N70') &&
      readme.includes('Split-раскладка') &&
      readme.includes('переводчик RU ↔ EN') &&
      readme.includes('Задержка долгого нажатия') &&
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
    'README.md must document current v0.0.34 features including auto-update check, per-app layout memory, large external dictionary import, key sound profiles, and touch hitbox calibration, plus v0.0.33/v0.0.32/v0.0.31/v0.0.30/v0.0.29/v0.0.28 capabilities'
  );

  const workflow = byPath.get('.github/workflows/android-apk.yml')!;
  assert.ok(workflow.includes('pull_request:'), 'Workflow must run verification on pull requests');
  assert.ok(workflow.includes("branches: [ '**' ]") && workflow.includes("tags: [ 'v*' ]"), 'Workflow must run on all branches and v* tags');
  assert.ok(workflow.includes('concurrency:') && workflow.includes('cancel-in-progress:'), 'Workflow must cancel stale PR/branch checks without cancelling releases');
  assert.ok(workflow.includes('permissions:\n  contents: read'), 'Top-level workflow permissions must default to read-only');
  assert.ok(workflow.includes('verify:') && workflow.includes('release:'), 'Workflow must separate verify and release jobs');
  assert.ok(workflow.includes('needs: verify'), 'Release job must depend on verify job');
  assert.ok(
    workflow.includes("github.ref == 'refs/heads/main'") &&
      workflow.includes("github.ref == 'refs/heads/master'") &&
      workflow.includes("startsWith(github.ref, 'refs/tags/')") &&
      workflow.includes("github.event_name == 'workflow_dispatch'"),
    'Release job must run only on main/master pushes, v* tags, or manual dispatch'
  );
  assert.ok(workflow.includes('contents: write'), 'Release job must allow publishing release APK');
  assert.ok(workflow.includes('actions/checkout@v5'), 'Workflow must use Node 24 checkout@v5');
  assert.ok(workflow.includes('actions/setup-java@v5'), 'Workflow must use Node 24 setup-java@v5');
  assert.ok(workflow.includes('gradle/actions/setup-gradle@v5'), 'Workflow must use Node 24 setup-gradle@v5');
  assert.ok(workflow.includes('actions/upload-artifact@v6'), 'Workflow must use Node 24 upload-artifact@v6');
  assert.ok(workflow.includes('softprops/action-gh-release@v3'), 'Workflow must publish APK release with Node 24 action-gh-release@v3');
  assert.ok(workflow.includes('secrets.BERRY_KEYSTORE_BASE64'), 'Workflow must decode signing keystore from GitHub Secrets');
  assert.ok(workflow.includes('gradle assembleRelease --no-daemon'), 'Workflow must build Release APK');
  assert.ok(workflow.includes('app-release.apk') && workflow.includes('berrytype-v0.0.34-release-apk'), 'Workflow must upload and publish signed Release APK');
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
      activity.includes('4 -> SettingsThemesTab(') &&
      activity.includes('5 -> {') &&
      activity.includes('6 -> {') &&
      activity.indexOf('3 -> {') < activity.indexOf('4 -> SettingsThemesTab(') &&
      activity.indexOf('4 -> SettingsThemesTab(') < activity.indexOf('5 -> {') &&
      activity.indexOf('5 -> {') < activity.indexOf('6 -> {') &&
      activity.includes('private fun SettingsFeedbackTab(') &&
      activity.includes('private fun SettingsExtensionsTab(') &&
      activity.includes('private fun SettingsThemesTab(') &&
      activity.indexOf('Высота клавиатуры:') > activity.indexOf('private fun SettingsThemesTab(') &&
      String(byPath.get('android/app/build.gradle.kts')).includes('getDefaultProguardFile("proguard-android.txt")') &&
      !String(byPath.get('android/app/build.gradle.kts')).includes('proguard-android-optimize.txt') &&
      activity.includes('val outcome: Pair<ExternalDictionary?, String> = withContext(Dispatchers.IO)') &&
      activity.includes('var res: Pair<ExternalDictionary?, String> = null to') &&
      activity.includes('while (hops <= 4)') &&
      activity.includes('val fileOrErr: Pair<File?, String?> = withContext(Dispatchers.IO)') &&
      activity.includes('var res: Pair<File?, String?> = null to') &&
      activity.includes('while (hops <= 5)'),
    'MainActivity must organize Themes & Layout (tab 4), AI (tab 5), and App Version/Updates (tab 6) after tab 3 with extracted tab composables, proguard-android.txt, and typed withContext Pair returns'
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
      ime.includes('resolveBerryTokens(context, settings.monetSeed, isDark, isAmoled, settings.customAccentHex)'),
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
  assert.ok(
    prefs.includes('val landscapeCompactMode: String = "auto"') &&
      prefs.includes('val splitLayoutMode: String = "off"') &&
      prefs.includes('val splitGapPx: Int = 56') &&
      prefs.includes('"landscape_compact_mode"') &&
      prefs.includes('"split_layout_mode"') &&
      prefs.includes('"split_gap_dp"') &&
      theme.includes('fun computeBerryMetrics(heightPercent: Int, compactLandscape: Boolean = false)') &&
      theme.includes('val toolbarHeight: Dp') &&
      theme.includes('val stripHeight: Dp') &&
      theme.includes('val subBarHeight: Dp') &&
      engine.includes('data class SplitRow(') &&
      engine.includes('data class FormFactorLayout(') &&
      engine.includes('fun resolveFormFactorLayout(') &&
      engine.includes('fun splitRow(') &&
      ime.includes('import androidx.compose.ui.platform.LocalConfiguration') &&
      ime.includes('Configuration.ORIENTATION_LANDSCAPE') &&
      ime.includes('BerryEngine.splitRow(row)') &&
      ime.includes('Icons.Rounded.CloseFullscreen') &&
      ime.includes('.widthIn(max = 540.dp)') &&
      ime.includes('"Настр"') &&
      ime.includes('"Меню"') &&
      ime.includes('"Правка"') &&
      ime.includes('"Буфер"') &&
      ime.includes('"C / Del"') &&
      ime.includes('"Ввод"') &&
      ime.includes('Icons.Rounded.School') &&
      drawers.includes('Компакт (альб.)') &&
      drawers.includes('Split-раскладка') &&
      activity.includes('Альбомная ориентация и Split-раскладка') &&
      activity.includes('Компактный режим (альбомная)') &&
      activity.includes('Split-раскладка (планшет / альбом)') &&
      activity.includes('Зазор Split:'),
    'Android template must implement compact landscape mode and split layout across BerryPrefs, BerryTheme, BerryEngine, BerryImeService, BerryDrawers, and MainActivity'
  );
  assert.ok(
    prefs.includes('val longPressDelayMs: Int = 380') &&
      prefs.includes('"long_press_delay_ms"') &&
      engine.includes('fun detectTranslateLanguage(') &&
      engine.includes('fun resolveTranslatePair(') &&
      engine.includes('fun parseReleaseNotes(') &&
      engine.includes('data class AiTranslateResult(') &&
      engine.includes('suspend fun translateText(') &&
      drawers.includes('fun BerryTranslateDrawer(') &&
      ime.includes('activeDrawer == "translate"') &&
      ime.includes('Icons.Rounded.Translate') &&
      ime.includes('settings.longPressDelayMs.coerceIn(200, 700).toLong()') &&
      activity.includes('Задержка долгого нажатия') &&
      activity.includes('BerryEngine.parseReleaseNotes(') &&
      activity.includes('Что нового в ') &&
      prefs.includes('val translatorEnabled: Boolean = true') &&
      prefs.includes('"translator_enabled"') &&
      prefs.includes('fun loadT9InputMode(') &&
      prefs.includes('fun saveT9InputMode(') &&
      prefs.includes('"t9_input_mode"') &&
      engine.includes('MULTITAP_COMMIT_DELAY_MS') &&
      engine.includes('fun getMultitapChars(') &&
      engine.includes('data class T9NumpadKeySpec(') &&
      engine.includes('val T9_NUMPAD_KEYS = listOf(') &&
      engine.includes('val T9_NUMPAD_QUICK_SYMBOLS = listOf(') &&
      engine.includes('fun nextT9InputMode(') &&
      ime.includes('fun commitMultitapPending(') &&
      ime.includes('fun selectT9InputMode(') &&
      ime.includes('fun toggleT9InputMode(') &&
      ime.includes('fun handleMultitapDigitTap(') &&
      ime.includes('t9InputMode == "numpad"') &&
      ime.includes('if (settings.translatorEnabled)') &&
      activity.includes('Переводчик RU ↔ EN в панели инструментов'),
    'Android template must implement configurable long-press delay, Gemini RU↔EN translator drawer with enable toggle, classic Multitap (T9 ↔ АБВ/ABC), T9 123 / NumPad screen, and release notes parsing/display'
  );
  for (const [label, src] of [['BerryEngine.kt', engine], ['BerryImeService.kt', ime]] as const) {
    const calls = src.match(/T9KeySpec\([^)]*\)/g) ?? [];
    for (const call of calls) {
      if (/^T9KeySpec\(\s*val\s/.test(call)) continue;
      const inner = call.slice('T9KeySpec('.length, -1);
      const args = inner.match(/"(?:\\.|[^"\\])*"|[^,\s][^,]*/g) ?? [];
      assert.equal(args.length, 2, `${label} has invalid T9KeySpec arity (${args.length}): ${call}`);
    }
  }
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

test('Android template includes contextual dot domains and pinned clipboard template variables', () => {
  const files = getAndroidGitHubTemplateFiles();
  const engine = files.find((f) => f.path.endsWith('/BerryEngine.kt'))?.content as string;
  const drawers = files.find((f) => f.path.endsWith('/BerryDrawers.kt'))?.content as string;
  const ime = files.find((f) => f.path.endsWith('/BerryImeService.kt'))?.content as string;
  assert.ok(engine && drawers && ime);

  assert.ok(engine.includes('val fieldKind: String = "standard"'));
  assert.ok(engine.includes('isEmail -> "email"'));
  assert.ok(engine.includes('isUrl -> "url"'));
  assert.ok(engine.includes('fun getContextualDotPopupChars(fieldKind: String, isRussian: Boolean)'));
  assert.ok(engine.includes('"@yandex.ru"'));
  assert.ok(engine.includes('"@gmail.com"'));
  assert.ok(engine.includes('".рф"'));
  assert.ok(engine.includes('fun applyContextualDomainInsert(beforeCursor: String, picked: String)'));
  assert.ok(engine.includes('fun hasTemplateVariables(text: String): Boolean'));
  assert.ok(engine.includes('fun expandClipboardTemplate('));
  assert.ok(engine.includes('CLIPBOARD_TEMPLATE_VAR_REGEX'));

  assert.ok(ime.includes('private fun BerryContextualDomainPopup('));
  assert.ok(ime.includes('isContextualDomain: Boolean = false'));
  assert.ok(ime.includes('BerryEngine.getContextualDotPopupChars(currentInputPolicy.fieldKind, activeSettings.isRussian)'));
  assert.ok(ime.includes('BerryEngine.applyContextualDomainInsert(before, chosen)'));
  assert.ok(ime.includes('BerryEngine.expandClipboardTemplate(clip, System.currentTimeMillis(), settings.isRussian)'));
  assert.ok(drawers.includes('BerryEngine.hasTemplateVariables(entry.text)'));
});

test('Android template includes selection case cycling and quote/bracket wrapping', () => {
  const files = getAndroidGitHubTemplateFiles();
  const engine = files.find((f) => f.path.endsWith('/BerryEngine.kt'))?.content as string;
  const ime = files.find((f) => f.path.endsWith('/BerryImeService.kt'))?.content as string;
  assert.ok(engine && ime);

  assert.ok(engine.includes('fun wrapSelectionWithPair(selected: String, ch: String): String?'));
  assert.ok(engine.includes('fun cycleSelectionCase(selected: String): String'));
  assert.ok(engine.includes('"«" to Pair("«", "»")'));
  assert.ok(engine.includes('"[" to Pair("[", "]")'));
  assert.ok(engine.includes('"(" to Pair("(", ")")'));

  assert.ok(ime.includes('BerryEngine.wrapSelectionWithPair(selectedText, ch)'));
  assert.ok(ime.includes('BerryEngine.cycleSelectionCase(selectedText)'));
  assert.ok(ime.includes('ic.setSelection(absStart, absStart + wrappedSel.length)'));
  assert.ok(ime.includes('ic.setSelection(absStart, absStart + nextCase.length)'));
});

test('Android template includes native JUnit tests for BerryEngine and runs them in GitHub Actions', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const testFile = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt');
  assert.ok(testFile, 'Missing BerryEngineTest.kt');
  assert.ok(testFile.includes('class BerryEngineTest'));
  assert.ok(testFile.includes('fun t9WordToDigitsAndPredictRuEn()'));
  assert.ok(testFile.includes('fun t9MultitapAndNumpadModes()'));
  assert.ok(testFile.includes('fun autocorrectAndWrongLayoutConversion()'));
  assert.ok(testFile.includes('fun textShortcutsAndSmartPunctuation()'));
  assert.ok(testFile.includes('fun inputPolicyRespectsPasswordOtpNoSuggestionsEmailAndUrl()'));
  assert.ok(testFile.includes('fun contextualDotDomainsAvoidDuplicates()'));
  assert.ok(testFile.includes('fun clipboardTemplateVariablesExpandDeterministically()'));
  assert.ok(testFile.includes('fun selectionCaseCyclingAndPairWrapping()'));
  assert.ok(testFile.includes('fun predictDisablesSuggestionsWhenPolicyForbids()'));
  assert.ok(testFile.includes('result.stripSuggestions.isEmpty()'));
  assert.ok(testFile.includes('result.autocorrectPreview'));
  assert.equal(testFile.includes('\\${'), false, 'No stray escaped Kotlin interpolation allowed');

  const gradle = byPath.get('android/app/build.gradle.kts')!;
  assert.ok(gradle.includes('isReturnDefaultValues = true'));
  assert.ok(gradle.includes('testImplementation("junit:junit:4.13.2")'));
  assert.ok(
    gradle.includes('berryAllowUnsignedCheck') && gradle.includes('isReleaseBuildRequested'),
    'Gradle must allow unsigned checks for PR/branch verification while keeping strict signing for release builds'
  );

  const workflow = byPath.get('.github/workflows/android-apk.yml')!;
  const verifyIdx = workflow.indexOf('verify:');
  const testIdx = workflow.indexOf('gradle testDebugUnitTest compileDebugJavaWithJavac --no-daemon -PberryAllowUnsignedCheck=true');
  const releaseIdx = workflow.indexOf('release:');
  const decodeIdx = workflow.indexOf('Decode signing keystore from Secrets');
  const buildIdx = workflow.indexOf('gradle assembleRelease --no-daemon');
  assert.ok(
    verifyIdx > 0 && testIdx > verifyIdx && releaseIdx > testIdx && decodeIdx > releaseIdx && buildIdx > decodeIdx,
    'CI must run unsigned JUnit tests and compile check in verify job before keystore decode and assembleRelease in release job'
  );
  const verifySection = workflow.slice(verifyIdx, releaseIdx);
  assert.equal(verifySection.includes('secrets.'), false, 'Verify job must not require signing secrets');
  assert.equal(verifySection.includes('softprops/action-gh-release'), false, 'Verify job must not publish releases');
  assert.equal(verifySection.includes('contents: write'), false, 'Verify job must remain read-only');
});

test('Android template includes separate key font and engraving sub-label settings', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('val keyFontSizePercent: Int = 100'));
  assert.ok(prefs.includes('val keySubLabelFontPercent: Int = 100'));
  assert.ok(prefs.includes('val keySubLabelMode: String = "both"'));
  assert.ok(prefs.includes('val keyFontBold: Boolean = false'));
  assert.ok(prefs.includes('"key_font_size_percent"'));
  assert.ok(prefs.includes('"key_sub_label_mode"'));
  assert.ok(prefs.includes('put("keyFontSizePercent"'));

  assert.ok(engine.includes('data class KeyTypography('));
  assert.ok(engine.includes('fun resolveKeyTypography(settings: BerrySettings): KeyTypography'));
  assert.ok(engine.includes('fun scaleKeyFont(baseSize: Float, scale: Float, minSize: Float, maxSize: Float): Float'));

  assert.ok(ime.includes('val keyTypo = BerryEngine.resolveKeyTypography(settings)'));
  assert.ok(ime.includes('keyTypo.showQwertyAltLabels'));
  assert.ok(ime.includes('keyTypo.showT9PrimaryLetters'));
  assert.ok(ime.includes('keyTypo.showT9SecondaryLegend'));

  assert.ok(activity.includes('Шрифт и подписи клавиш'));
  assert.ok(activity.includes('Только язык'));
  assert.ok(activity.includes('Жирный шрифт клавиш'));

  assert.ok(tests.includes('fun keyTypographyResolvesModesAndClampsScale()'));
});

test('Android template includes manual accent color override on top of Monet', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const theme = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryTheme.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('val customAccentHex: String = ""'));
  assert.ok(prefs.includes('"custom_accent_hex"'));
  assert.ok(prefs.includes('put("customAccentHex"'));

  assert.ok(engine.includes('data class AccentPreset('));
  assert.ok(engine.includes('data class AccentPalette('));
  assert.ok(engine.includes('fun normalizeAccentHex(raw: String?): String?'));
  assert.ok(engine.includes('fun deriveAccentPalette(rawHex: String?, isDark: Boolean): AccentPalette?'));

  assert.ok(theme.includes('customAccentHex: String = ""'));
  assert.ok(theme.includes('BerryEngine.deriveAccentPalette(customAccentHex, dark)'));

  assert.ok(ime.includes('resolveBerryTokens(context, settings.monetSeed, isDark, isAmoled, settings.customAccentHex)'));

  assert.ok(engine.includes('fun ensureReadableOnArgb('));
  assert.ok(engine.includes('fun argbToHsl('));
  assert.ok(engine.includes('fun hslToHex('));
  assert.ok(activity.includes('import androidx.compose.ui.graphics.Brush'));
  assert.ok(activity.includes('Ручной акцент поверх Monet'));
  assert.ok(activity.includes('BerryEngine.hslToHex('));
  assert.ok(activity.includes('Brush.horizontalGradient'));
  assert.ok(activity.includes('WCAG %.1f:1'));
  assert.ok(activity.includes('BerryEngine.deriveAccentPalette(settings.customAccentHex, isDark)'));
  assert.ok(activity.includes('onUpdate(settings.copy(monetSeed = seed, customAccentHex = ""))'));
  assert.ok(activity.includes('MonetSeed.SYSTEM to systemSwatch'));

  assert.ok(tests.includes('fun manualAccentNormalizesAndMaintainsContrast()'));
});

test('Android template includes long-press forget word flow with inline confirmation bar', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('"blocked_words"'));
  assert.ok(prefs.includes('fun blockWord(context: Context, word: String)'));
  assert.ok(prefs.includes('fun unblockWord(context: Context, word: String)'));
  assert.ok(prefs.includes('fun removeWordFromBigrams(context: Context, word: String)'));
  assert.ok(prefs.includes('put("blockedWords", JSONArray(blocked))'));

  assert.ok(engine.includes('blockedWords: Set<String> = emptySet()'));

  assert.ok(ime.includes('import androidx.compose.foundation.ExperimentalFoundationApi'));
  assert.ok(ime.includes('import androidx.compose.foundation.combinedClickable'));
  assert.ok(ime.includes('pendingForgetWord'));
  assert.ok(ime.includes('Забыть «'));
  assert.ok(ime.includes('onConfirmForgetWord'));
  assert.ok(!ime.includes('AlertDialog('), 'IME must use inline strip confirmation instead of AlertDialog');

  assert.ok(activity.includes('Скрытые ('));
  assert.ok(activity.includes('BerryPrefs.unblockWord(context, w)'));
  assert.ok(activity.includes('BerryPrefs.clearBlockedWords(context)'));

  assert.ok(tests.includes('fun blockedWordsSuppressPredictionsT9AndAutocorrect()'));
});

test('Android template includes backup diff preview before import confirmation', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(engine.includes('fun ruPlural(n: Int, one: String, few: String, many: String): String'));
  assert.ok(engine.includes('fun formatBackupDiffSummary('));
  assert.ok(engine.includes('data class BackupDiffMetric('));
  assert.ok(engine.includes('data class BackupDiffPreview('));

  assert.ok(prefs.includes('fun previewBackupDiff(context: Context, rawJson: String, merge: Boolean)'));

  assert.ok(activity.includes('pendingBackupPreview'));
  assert.ok(activity.includes('recomputeBackupPreview('));
  assert.ok(activity.includes('confirmPendingBackupImport()'));
  assert.ok(activity.includes('Предпросмотр:'));
  assert.ok(activity.includes('Применить (Объединить)'));
  assert.ok(activity.includes('Применить (Заменить)'));

  assert.ok(tests.includes('fun backupDiffSummaryFormatsRussianPluralsAndDeltas()'));
});

test('Android template skips AI requests during T9 composing with smart debounce, cache, and 429 cooldown', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(engine.includes('data class AiGateDecision('));
  assert.ok(engine.includes('fun evaluateAiPredictionGate('));
  assert.ok(engine.includes('fun buildAiContextKey('));
  assert.ok(engine.includes('fun computeRateLimitCooldownMs('));
  assert.ok(engine.includes('private val predictionCache = LinkedHashMap<String, CachedPrediction>()'));
  assert.ok(engine.includes('fun getCachedPrediction('));
  assert.ok(engine.includes('val rateLimited: Boolean = false'));

  assert.ok(ime.includes('BerryEngine.evaluateAiPredictionGate('));
  assert.ok(ime.includes('hasActiveT9Session = t9Digits.isNotEmpty()'));
  assert.ok(ime.includes('hasActiveMultitap = multitapDigit.isNotEmpty()'));
  assert.ok(ime.includes('BerryAiClient.getCachedPrediction(cacheKey)'));
  assert.ok(ime.includes('delay(gate.delayMs)'));

  assert.ok(tests.includes('fun aiPredictionGateSkipsT9AndRespectsCooldown()'));
});

test('Android template includes multi-engine translator (Gemini, Google online, ML Kit offline, and Intent)', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const gradle = byPath.get('android/app/build.gradle.kts')!;
  const proguard = byPath.get('android/app/proguard-rules.pro')!;
  const manifest = byPath.get('android/app/src/main/AndroidManifest.xml')!;
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const drawers = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(gradle.includes('com.google.mlkit:translate:17.0.3'));
  assert.ok(proguard.includes('-keep class com.google.mlkit.** { *; }'));
  assert.ok(manifest.includes('com.google.android.apps.translate'));
  assert.ok(manifest.includes('android.intent.action.PROCESS_TEXT'));

  assert.ok(prefs.includes('val translatorAiEnabled: Boolean = true'));
  assert.ok(prefs.includes('val translatorGoogleWebEnabled: Boolean = true'));
  assert.ok(prefs.includes('val translatorMlKitEnabled: Boolean = false'));
  assert.ok(prefs.includes('val translatorPriority: String = "ai_first"'));
  assert.ok(prefs.includes('val translatorExternalIntentEnabled: Boolean = true'));

  assert.ok(engine.includes('fun buildTranslatorChain('));
  assert.ok(engine.includes('fun parseGoogleTranslateResponse('));
  assert.ok(engine.includes('suspend fun translateWithGoogleWeb('));

  assert.ok(drawers.includes('object BerryMlKitTranslator'));
  assert.ok(drawers.includes('openGoogleTranslateExternal('));
  assert.ok(drawers.includes('BerryEngine.buildTranslatorChain('));

  assert.ok(activity.includes('Движки и порядок перевода'));
  assert.ok(activity.includes('ML Kit офлайн'));
  assert.ok(activity.includes('Скачать RU+EN'));

  assert.ok(tests.includes('fun translatorChainAndGoogleResponseParsing()'));
});

test('Android template replaces deprecated gemini-2.5-flash with selectable Free Tier models and fallback', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('val aiModel: String = "gemini-helium"'));
  assert.ok(prefs.includes('val aiAutoFallback: Boolean = true'));
  assert.ok(!engine.includes('private const val MODEL = "gemini-2.5-flash"'));
  assert.ok(engine.includes('fun buildGeminiModelChain('));
  assert.ok(engine.includes('fun callGeminiPartsJsonWithFallback('));
  assert.ok(ime.includes('model = settings.aiModel'));
  assert.ok(activity.includes('Модель Gemini (Free Tier)'));
  assert.ok(activity.includes('Автопереключение при 429 / 404'));
  assert.ok(tests.includes('fun geminiModelNormalizationAndFallback()'));
});

test('Android template encrypts Gemini API key with AndroidKeyStore AES-GCM and migrates legacy plaintext', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('AndroidKeyStore'));
  assert.ok(prefs.includes('AES/GCM/NoPadding'));
  assert.ok(prefs.includes('KeyGenParameterSpec'));
  assert.ok(prefs.includes('GCMParameterSpec'));
  assert.ok(prefs.includes('.setKeySize(256)'));
  assert.ok(prefs.includes('.setRandomizedEncryptionRequired(true)'));
  assert.ok(prefs.includes('cipher.updateAAD(API_KEY_AAD)'));
  assert.ok(prefs.includes('gemini_api_key_enc'));
  assert.ok(prefs.includes('.remove(PREF_GEMINI_KEY_LEGACY)'));
  assert.ok(prefs.includes('fun getGeminiKeyStorageStatus(context: Context): String'));
  assert.ok(!prefs.includes('.putString("gemini_api_key"'), 'Must not persist Gemini API key in plaintext SharedPreferences');
  assert.ok(!prefs.includes('put("geminiApiKey"'), 'Must not export Gemini API key in backup JSON');

  assert.ok(engine.includes('fun encodeApiKeyEnvelope(iv: ByteArray, ciphertext: ByteArray): String'));
  assert.ok(engine.includes('fun parseApiKeyEnvelope(raw: String?): Pair<ByteArray, ByteArray>?'));
  assert.ok(engine.includes('fun shouldMigratePlaintextApiKey(encryptedRaw: String?, legacyPlainRaw: String?): Boolean'));
  assert.ok(engine.includes('java.util.Base64'), 'Envelope helpers must stay pure JVM for unit tests');

  assert.ok(activity.includes('BerryPrefs.getGeminiKeyStorageStatus(context)'));
  assert.ok(activity.includes('Android Keystore, AES-256-GCM'));

  assert.ok(tests.includes('fun apiKeyEnvelopeAndMigrationHelpers()'));
});

test('Android template supports clipboard TTL auto-pruning and OTP/card filtering', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('val clipboardTtlHours: Int = 24'));
  assert.ok(prefs.includes('val clipboardFilterSensitive: Boolean = true'));
  assert.ok(prefs.includes('val updatedAt: Long = 0L'));
  assert.ok(prefs.includes('BerryEngine.pruneExpiredClipboardEntries('));
  assert.ok(prefs.includes('BerryEngine.detectSensitiveClipboardKind('));
  assert.ok(prefs.includes('fun pruneClipboardHistoryNow('));
  assert.ok(prefs.includes('put("clipboardTtlHours"'));
  assert.ok(prefs.includes('put("clipboardFilterSensitive"'));

  assert.ok(engine.includes('fun pruneExpiredClipboardEntries('));
  assert.ok(engine.includes('fun isValidLuhn(digits: String): Boolean'));
  assert.ok(engine.includes('fun isLikelyCardNumber(raw: String): Boolean'));
  assert.ok(engine.includes('fun isLikelyOtpCode(raw: String): Boolean'));
  assert.ok(engine.includes('fun detectSensitiveClipboardKind(raw: String): String?'));

  assert.ok(ime.includes('activeSettings.clipboardFilterSensitive && BerryEngine.detectSensitiveClipboardKind(raw) != null'));
  assert.ok(activity.includes('Автоочистка незакреплённого буфера'));
  assert.ok(activity.includes('Не запоминать коды и номера карт'));
  assert.ok(tests.includes('fun clipboardTtlAndSensitiveFilter()'));
});

test('Android template includes transient in-memory quick-paste suggestion chip with privacy gating', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(prefs.includes('data class QuickPasteClip('));
  assert.ok(engine.includes('const val QUICK_PASTE_TTL_MS = 60_000L'));
  assert.ok(engine.includes('fun formatQuickPasteChipLabel('));
  assert.ok(engine.includes('fun canShowQuickPasteInField('));
  assert.ok(engine.includes('fun isQuickPasteFresh('));

  assert.ok(ime.includes('private fun captureQuickPasteClip('));
  assert.ok(ime.includes('captureQuickPasteClip(cm, fromListener = true)'));
  assert.ok(ime.includes('isClipSensitive(clip)'));
  assert.ok(ime.includes('BerryEngine.canShowQuickPasteInField('));
  assert.ok(ime.includes('BerryEngine.formatQuickPasteChipLabel('));
  assert.ok(
    !prefs.includes('quickPasteClip') && !prefs.includes('quick_paste'),
    'Quick-paste clip must remain strictly in-memory'
  );
  assert.ok(tests.includes('import org.junit.Assert.assertNotNull'));
  assert.ok(tests.includes('fun quickPasteChipFormattingAndFreshness()'));
  const usedAsserts = new Set(tests.match(/\bassert[A-Z][a-zA-Z]*(?=\()/g) ?? []);
  for (const name of usedAsserts) {
    assert.ok(
      tests.includes(`import org.junit.Assert.${name}`),
      `BerryEngineTest.kt uses ${name}() without importing org.junit.Assert.${name}`
    );
  }
});

test('Android template supports clipboard search, filter chips, and mailto helpers', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const drawers = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(engine.includes('fun extractEmailAddress(raw: String): String?'));
  assert.ok(engine.includes('fun isMailtoUri(raw: String): Boolean'));
  assert.ok(engine.includes('fun buildMailtoUri(raw: String): String?'));
  assert.ok(engine.includes('fun isLikelyUrlEntry(raw: String): Boolean'));
  assert.ok(engine.includes('fun filterClipboardEntries('));

  assert.ok(drawers.includes('BerryEngine.buildMailtoUri('));
  assert.ok(drawers.includes('BerryEngine.filterClipboardEntries('));
  assert.ok(drawers.includes('mailto:'));
  assert.ok(ime.includes('var clipboardSearchMode by remember'));
  assert.ok(ime.includes('BerryEngine.filterClipboardEntries('));
  assert.ok(tests.includes('fun mailtoHelpersAndClipboardSearch()'));
});

test('Android template exposes transparent AI model and fallback status in key test and translator badge', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const drawers = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt')!;
  const mainActivity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(engine.includes('fun extractGeminiFallbackReason('));
  assert.ok(engine.includes('fun formatFallbackReasonShort('));
  assert.ok(engine.includes('fun formatUsedModelStatus('));
  assert.ok(engine.includes('fun formatTranslatorBadgeLabel('));
  assert.ok(engine.includes('private data class GeminiCallResult('));
  assert.ok(engine.includes('val fallbackFromModel: String? = null'));
  assert.ok(engine.includes('val modelFallbackReason: String? = null'));

  assert.ok(drawers.includes('BerryEngine.formatTranslatorBadgeLabel('));
  assert.ok(drawers.includes('providerFallbackReason'));
  assert.ok(mainActivity.includes('BerryEngine.formatUsedModelStatus('));
  assert.ok(mainActivity.includes('force = true'));
  assert.ok(tests.includes('fun fallbackStatusHelpersFormatModelAndProviderFallbacks()'));
});

test('Android template supports translation cache and selected-text quick translate', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const drawers = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(engine.includes('fun buildTranslationCacheKey('));
  assert.ok(engine.includes('fun resolveTranslateInitialText('));
  assert.ok(engine.includes('fun formatSelectionTranslateChipLabel('));
  assert.ok(engine.includes('fun shouldShowSelectionTranslateChip('));
  assert.ok(engine.includes('fun getCachedTranslation('));
  assert.ok(engine.includes('fun putCachedTranslation('));

  assert.ok(drawers.includes('BerryAiClient.getCachedTranslation('));
  assert.ok(drawers.includes('BerryAiClient.putCachedTranslation('));
  assert.ok(drawers.includes('BerryEngine.resolveTranslateInitialText('));
  assert.ok(drawers.includes('Заменить выделение'));

  assert.ok(ime.includes('override fun onUpdateSelection('));
  assert.ok(ime.includes('selectedTextSnapshot'));
  assert.ok(ime.includes('onQuickTranslateSelection'));
  assert.ok(ime.includes('BerryEngine.formatSelectionTranslateChipLabel('));

  assert.ok(tests.includes('fun translationCacheAndSelectionHelpers()'));
});

test('Android template moves AI button to Quick Modes bar and separates flick vs strip prediction modes', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));

  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const mainActivity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const ime = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;

  assert.ok(prefs.includes('val predictionMode: String = "flick"'));
  assert.ok(prefs.includes('"prediction_mode"'));
  assert.ok(prefs.includes('put("predictionMode"'));

  assert.ok(mainActivity.includes('Режим подсказок'));
  assert.ok(mainActivity.includes('Свайп от буквы'));
  assert.ok(mainActivity.includes('На панели (GBoard)'));

  const toolbarStart = ime.indexOf('if (settings.showQuickModesBar) {');
  const toolbarEnd = ime.indexOf('val hasSubBarSlot = true', toolbarStart);
  assert.ok(toolbarStart > 0 && toolbarEnd > toolbarStart);
  const toolbarBlock = ime.slice(toolbarStart, toolbarEnd);
  assert.ok(toolbarBlock.includes('✨ ИИ') && toolbarBlock.includes('triggerAiRewrite()'), 'AI button must live in the Quick Modes toolbar');

  assert.ok(ime.includes('val isStripPredictionMode = settings.predictionMode == "strip"'));
  assert.ok(ime.includes('if (!isStripPredictionMode && !hasContextualStripItem)'));
  assert.ok(ime.includes('!isSymbols && settings.predictionMode != "strip" && key.type == KeyType.CHAR'));
  assert.ok(ime.includes('!settings.showQuickModesBar && settings.aiEnabled && inputPolicy.allowAi'), 'Strip AI button should only act as fallback when Quick Modes bar is hidden');
});

test('Android template groups settings into collapsible accordions with live summaries', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));
  const mainActivity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;

  assert.ok(mainActivity.includes('import androidx.compose.animation.AnimatedVisibility'));
  assert.ok(mainActivity.includes('private fun CollapsibleSettingsGroup('));
  assert.ok(mainActivity.includes('AnimatedVisibility(visible = expanded)'));

  for (const title of [
    'Подсказки и автоисправление',
    'Словари, XT9 и контакты',
    'Вибрация и звук',
    'Клавиши и тайминги',
    'Раскладка и жесты',
    'Переводчик RU ↔ EN',
    'Текстовые сокращения',
    'Приватность буфера обмена',
    'Тема и палитра Monet',
    'Ручной акцент поверх Monet',
    'Физический вид и размер',
    'Альбомный режим и Split',
    'Карточка предиктивного ввода',
    'Шрифт, подписи и язык',
    'Модель и стиль ответов',
    'API-ключ и безопасность',
    'Голосовой ввод (Pixel-режим)',
    'Обновление с GitHub',
    'Резервная копия (JSON)',
  ]) {
    assert.ok(
      mainActivity.includes(`title = "${title}"`),
      `Missing CollapsibleSettingsGroup title: ${title}`
    );
  }

  // Ensure activeAccentHex is declared before Monet group so Custom Accent group can access it
  const accentDeclIdx = mainActivity.indexOf('val activeAccentHex = BerryEngine.normalizeAccentHex');
  const monetGroupIdx = mainActivity.indexOf('title = "Тема и палитра Monet"');
  assert.ok(accentDeclIdx > 0 && monetGroupIdx > accentDeclIdx, 'activeAccentHex must be hoisted above Monet CollapsibleSettingsGroup');
});

test('Android template implements automatic update checks with WorkManager, interval options, Wi-Fi-only toggle, and quiet badge', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const gradle = byPath.get('android/app/build.gradle.kts')!;
  const manifest = byPath.get('android/app/src/main/AndroidManifest.xml')!;
  const proguard = byPath.get('android/app/proguard-rules.pro')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(gradle.includes('androidx.work:work-runtime-ktx:2.9.1'));
  assert.ok(manifest.includes('android.permission.ACCESS_NETWORK_STATE'));
  assert.ok(proguard.includes('dev.berrytype.ime.BerryUpdateWorker'));
  assert.ok(
    engine.includes('AUTO_UPDATE_INTERVAL_OPTIONS') &&
      engine.includes('fun shouldAutoCheckUpdate(') &&
      engine.includes('fun isNewerVersion(') &&
      engine.includes('fun formatLastCheckedRelative(')
  );
  assert.ok(
    prefs.includes('val autoUpdateIntervalHours: Int = 24') &&
      prefs.includes('val autoUpdateWifiOnly: Boolean = true') &&
      prefs.includes('"autoUpdateIntervalHours"') &&
      prefs.includes('"autoUpdateWifiOnly"') &&
      prefs.includes('data class CachedUpdateState(') &&
      prefs.includes('fun saveCachedUpdateState(')
  );
  assert.ok(
    activity.includes('class BerryUpdateWorker(') &&
      activity.includes('object BerryUpdateScheduler') &&
      activity.includes('NetworkType.UNMETERED') &&
      activity.includes('ExistingPeriodicWorkPolicy.UPDATE') &&
      activity.includes('Автопроверка обновлений') &&
      activity.includes('Только по Wi-Fi') &&
      activity.includes('BerryUpdateScheduler.sync(')
  );
  assert.ok(tests.includes('fun testAutoUpdateSchedulingHelpers()'));
});

test('Android template implements per-app layout and language memory with RU defaults for browsers/messengers and EN for terminals', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const service = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(
    engine.includes('data class AppLayoutProfile(') &&
      engine.includes('data class ResolvedAppProfile(') &&
      engine.includes('const val MAX_APP_LAYOUT_PROFILES = 60') &&
      engine.includes('fun normalizePackageName(') &&
      engine.includes('fun inferDefaultAppLang(') &&
      engine.includes('fun resolvePerAppProfile(')
  );
  assert.ok(
    prefs.includes('val perAppMemoryEnabled: Boolean = true') &&
      prefs.includes('"perAppMemoryEnabled"') &&
      prefs.includes('"app_layout_profiles"') &&
      prefs.includes('fun loadAppLayoutProfiles(') &&
      prefs.includes('fun upsertAppLayoutProfile(') &&
      prefs.includes('fun removeAppLayoutProfile(') &&
      prefs.includes('fun clearAppLayoutProfiles(')
  );
  assert.ok(
    service.includes('var lastResolvedAppPkg by remember') &&
      service.includes('BerryEngine.resolvePerAppProfile(') &&
      service.includes('BerryPrefs.upsertAppLayoutProfile(')
  );
  assert.ok(
    activity.includes('title = "Память по приложениям"') &&
      activity.includes('Запоминать язык и режим по приложениям') &&
      activity.includes('BerryPrefs.clearAppLayoutProfiles(')
  );
  assert.ok(tests.includes('fun testPerAppLayoutMemoryHelpers()'));
});

test('Android template supports large external dictionaries (up to 2M words) with file-backed storage and ExternalWordStore', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const service = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(!prefs.includes('seen.size >= 5000'), 'parseDictionaryText must not truncate at 5000 words');
  assert.ok(
    prefs.includes('MAX_EXTERNAL_DICT_WORDS = 2_000_000') &&
      prefs.includes('fun importExternalDictionaryFromStream(') &&
      prefs.includes('fun loadActiveExternalWordStore(') &&
      prefs.includes('fun searchExternalDictionaryWords(') &&
      prefs.includes('val isFileBacked: Boolean = false') &&
      prefs.includes('val wordCount: Int = words.size')
  );
  assert.ok(
    engine.includes('class ExternalWordStore private constructor(') &&
      engine.includes('fun setExternalWordStore(') &&
      engine.includes('extStore.contains(') &&
      engine.includes('extStore.prefixMatches(')
  );
  assert.ok(
    service.includes('BerryPrefs.loadActiveExternalWordStore(') &&
      service.includes('BerryEngine.setExternalWordStore(')
  );
  assert.ok(
    activity.includes('BerryPrefs.importExternalDictionaryFromStream(') &&
      activity.includes('BerryPrefs.searchExternalDictionaryWords(') &&
      activity.includes('64L * 1024L * 1024L') &&
      activity.includes('dict.wordCount')
  );
  assert.ok(tests.includes('fun testExternalWordStoreLookup()'));
});

test('Android template includes key sound profile presets and distinct space/enter/backspace tones', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const theme = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryTheme.kt')!;
  const service = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(
    engine.includes('data class SoundKeySpec(') &&
      engine.includes('listOf("blackberry", "nokia", "soft", "mechanical")') &&
      engine.includes('fun resolveSoundKeySpec(') &&
      engine.includes('fun soundWavFileName(')
  );
  assert.ok(
    prefs.includes('val soundProfile: String = "blackberry"') &&
      prefs.includes('val soundSpecialKeyTones: Boolean = true') &&
      prefs.includes('"sound_profile"') &&
      prefs.includes('"sound_special_key_tones"') &&
      prefs.includes('"soundProfile"') &&
      prefs.includes('"soundSpecialKeyTones"')
  );
  assert.ok(
    theme.includes('SoundPool') &&
      theme.includes('berry_click.wav') &&
      theme.includes('soundRole: String') &&
      theme.includes('ensureSampleLoaded(')
  );
  assert.ok(
    service.includes('soundRole = "space"') &&
      service.includes('soundRole = "enter"') &&
      service.includes('soundRole = "backspace"')
  );
  assert.ok(
    activity.includes('Профиль звука') &&
      activity.includes('Отдельный тон для пробела, Enter и Backspace') &&
      activity.includes('BerryEngine.SOUND_PROFILE_IDS')
  );
  assert.ok(tests.includes('fun testSoundProfileHelpers()'));
});

test('Android template includes local touch hitbox calibration and guided 8-tap test', () => {
  const files = getAndroidGitHubTemplateFiles();
  const byPath = new Map(files.map((f) => [f.path, String(f.content)]));
  const prefs = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt')!;
  const engine = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt')!;
  const service = byPath.get('android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt')!;
  const activity = byPath.get('android/app/src/main/java/dev/berrytype/ime/MainActivity.kt')!;
  const tests = byPath.get('android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt')!;

  assert.ok(
    engine.includes('data class TouchCalibrationState(') &&
      engine.includes('fun applyTouchBiasSample(') &&
      engine.includes('fun computeGuidedCalibrationOffset(') &&
      engine.includes('fun resolveCalibratedKeyChar(')
  );
  assert.ok(
    prefs.includes('val touchCalibrationEnabled: Boolean = true') &&
      prefs.includes('val touchCalibrationAuto: Boolean = true') &&
      prefs.includes('val touchOffsetX: Float = 0f') &&
      prefs.includes('val touchOffsetY: Float = 0f') &&
      prefs.includes('"touch_offset_x"') &&
      prefs.includes('"touchOffsetX"')
  );
  assert.ok(
    service.includes('glideKeySizes') &&
      service.includes('BerryEngine.resolveCalibratedKeyChar(') &&
      service.includes('BerryEngine.applyTouchBiasSample(')
  );
  assert.ok(
    activity.includes('title = "Калибровка зон нажатия"') &&
      activity.includes('Автокалибровка по касаниям') &&
      activity.includes('detectTapGestures')
  );
  assert.ok(tests.includes('fun testTouchCalibrationHelpers()'));
});


