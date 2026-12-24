import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWordInsertion,
  correctTypo,
  deleteLastWord,
  extractCurrentToken,
  getFlickPredictions,
  isKnownWord,
  resolveSpacebarLearnWord,
} from './predictor';
import {
  classifyKeyGesture,
  classifySpacebarSwipe,
  computeTrackpadCursorDelta,
} from './gestures';
import {
  computeKeyboardMetrics,
  getKeyboardRows,
  resolveEnterActionFromInputContext,
  resolveEnterActionMeta,
} from './keyboardLayouts';
import {
  applyBackspaceAutocorrectUndo,
  applyDoubleSpacePeriod,
  applySmartPunctuation,
  shouldAutoCapitalize,
} from './keyboardSettings';
import { EN_LEXICON, RU_LEXICON } from './lexicons';

test('correctTypo fixes adjacent-key Russian and English typos', () => {
  assert.equal(correctTypo('приыет', 'ru'), 'привет');
  assert.equal(correctTypo('Приыет', 'ru'), 'Привет');
  assert.equal(correctTypo('teh', 'en'), 'the');
  assert.equal(correctTypo('keybaord', 'en'), 'keyboard');
});

test('correctTypo recovers wrong keyboard layout input automatically', () => {
  assert.equal(correctTypo('ghbdtn', 'ru'), 'привет');
  assert.equal(correctTypo('Ghbdtn', 'ru'), 'Привет');
  assert.equal(correctTypo('руддщ', 'en'), 'hello');
});

test('getFlickPredictions maps non-colliding words onto target keys', () => {
  const res = getFlickPredictions({
    currentWord: 'пр',
    prevWord: '',
    lang: 'ru',
    aiSuggestions: ['привет', 'проект', 'просто'],
  });

  assert.ok(res.stripSuggestions.length >= 3);
  assert.equal(res.flickMap['и']?.word, 'привет');
  assert.equal(res.flickMap['о']?.word, 'проект');
  assert.equal(Object.keys(res.flickMap).length <= 3, true);
});

test('getFlickPredictions maps first letters after space for zero-tap flick typing', () => {
  const res = getFlickPredictions({
    currentWord: '',
    prevWord: 'доброе',
    lang: 'ru',
  });

  assert.equal(res.flickMap['у']?.word, 'утро');
});

test('applyWordInsertion replaces active partial word and preserves trailing text', () => {
  const { nextText, nextCursor } = applyWordInsertion('Привет пр мир', 9, 'проект', true);
  assert.equal(nextText, 'Привет проект мир');
  assert.equal(nextCursor, 'Привет проект'.length);
});

test('deleteLastWord cleanly removes the last word for swipe-left gesture', () => {
  const first = deleteLastWord('Привет, как дела ', 17);
  assert.equal(first.nextText, 'Привет, как ');
  const second = deleteLastWord(first.nextText, first.nextCursor);
  assert.equal(second.nextText, 'Привет, ');
});

test('extractCurrentToken isolates current word and previous word', () => {
  const token = extractCurrentToken('Сегодня встр');
  assert.equal(token.word, 'встр');
  assert.equal(token.prevWord, 'сегодня');
  assert.equal(token.startIndex, 8);
});

test('classifyKeyGesture distinguishes tap, flick-up, swipe-down, and swipe-left-delete', () => {
  assert.equal(classifyKeyGesture(3, -4), 'tap');
  assert.equal(classifyKeyGesture(4, -32), 'flick-up');
  assert.equal(classifyKeyGesture(2, 34), 'swipe-down');
  assert.equal(classifyKeyGesture(-82, 5), 'swipe-left-delete');
});

test('computeTrackpadCursorDelta emits discrete steps and preserves remainder', () => {
  assert.deepEqual(computeTrackpadCursorDelta(10, 14), { steps: 0, remainderPx: 10 });
  assert.deepEqual(computeTrackpadCursorDelta(32, 14), { steps: 2, remainderPx: 4 });
  assert.deepEqual(computeTrackpadCursorDelta(-30, 14), { steps: -2, remainderPx: -2 });
});

test('classifySpacebarSwipe detects horizontal language switch swipe', () => {
  assert.equal(classifySpacebarSwipe(42, 5), 'switch-lang');
  assert.equal(classifySpacebarSwipe(-40, -6), 'switch-lang');
  assert.equal(classifySpacebarSwipe(18, 2), 'none');
  assert.equal(classifySpacebarSwipe(40, 45), 'none');
});

test('getKeyboardRows hides globe button and widens spacebar when langSwitchMode is swipe', () => {
  const swipeBottom = getKeyboardRows('ru', 'alpha', false, 'swipe')[3];
  assert.equal(swipeBottom.some((k) => k.type === 'globe'), false);
  assert.equal(swipeBottom.find((k) => k.type === 'space')?.widthWeight, 5.1);

  const buttonBottom = getKeyboardRows('ru', 'alpha', false, 'button')[3];
  assert.equal(buttonBottom.some((k) => k.type === 'globe'), true);
  assert.equal(buttonBottom.find((k) => k.type === 'space')?.widthWeight, 4.1);
});

test('computeKeyboardMetrics clamps bounds and scales keys, letters, and alt characters dynamically', () => {
  const compact = computeKeyboardMetrics(60); // clamped to 80
  const standard = computeKeyboardMetrics(100);
  const tall = computeKeyboardMetrics(150); // clamped to 130

  assert.equal(compact.heightPercent, 80);
  assert.equal(standard.heightPercent, 100);
  assert.equal(tall.heightPercent, 130);

  assert.ok(compact.keyHeightPx < standard.keyHeightPx && standard.keyHeightPx < tall.keyHeightPx);
  assert.ok(compact.letterFontPx < standard.letterFontPx && standard.letterFontPx < tall.letterFontPx);
  assert.ok(compact.altFontPx <= standard.altFontPx && standard.altFontPx < tall.altFontPx);
  assert.ok(compact.iconSizePx < standard.iconSizePx && standard.iconSizePx < tall.iconSizePx);
  assert.ok(compact.rowGapPx < standard.rowGapPx && standard.rowGapPx < tall.rowGapPx);
  assert.equal(standard.flickFontPx, 18);
  assert.ok(compact.flickFontPx >= 16 && standard.flickFontPx <= 20 && tall.flickFontPx <= 20);
  // Chip bottom (topOffset + flickFont + 4px vertical pad) must stay above the centered letter engraving box
  for (const m of [compact, standard, tall]) {
    const chipBottom = m.flickTopOffsetPx + m.flickFontPx + 4;
    const letterTop = (m.keyHeightPx - m.letterFontPx) / 2;
    assert.ok(chipBottom <= letterTop, `flick chip bottom (${chipBottom}) must clear letter top (${letterTop}) at ${m.heightPercent}%`);
  }
});

test('shouldAutoCapitalize and applyDoubleSpacePeriod follow BlackBerry rules', () => {
  assert.equal(shouldAutoCapitalize(''), true);
  assert.equal(shouldAutoCapitalize('Привет. '), true);
  assert.equal(shouldAutoCapitalize('Привет, '), false);
  assert.equal(shouldAutoCapitalize('Первая строка\n'), true);

  const res = applyDoubleSpacePeriod('Привет ', 7);
  assert.equal(res.applied, true);
  assert.equal(res.nextText, 'Привет. ');
  assert.equal(res.nextCursor, 8);

  // After flick-up / strip insertion ("Привет ") + Space ("Привет  ") + Space -> "Привет. "
  const afterFlick = applyDoubleSpacePeriod('Привет  ', 8);
  assert.equal(afterFlick.applied, true);
  assert.equal(afterFlick.nextText, 'Привет. ');
  assert.equal(afterFlick.nextCursor, 8);

  const afterQuote = applyDoubleSpacePeriod('«Привет» ', 9);
  assert.equal(afterQuote.applied, true);
  assert.equal(afterQuote.nextText, '«Привет». ');

  const noOp = applyDoubleSpacePeriod('Привет. ', 8);
  assert.equal(noOp.applied, false);

  const tooManySpaces = applyDoubleSpacePeriod('Привет   ', 9);
  assert.equal(tooManySpaces.applied, false);
});

test('applySmartPunctuation removes preceding space and inserts trailing space for . , ! ? : ;', () => {
  // User's exact scenario: flick-up inserts "Привет ", then "," -> "Привет, ", then "как" -> "Привет, как"
  const afterComma = applySmartPunctuation('Привет ', 7, ',');
  assert.equal(afterComma.applied, true);
  assert.equal(afterComma.nextText, 'Привет, ');
  assert.equal(afterComma.nextCursor, 8);
  assert.equal(afterComma.nextText + 'как', 'Привет, как');

  for (const mark of ['.', ',', '!', '?', ':', ';']) {
    const withSpace = applySmartPunctuation('Привет ', 7, mark);
    assert.equal(withSpace.applied, true);
    assert.equal(withSpace.nextText, `Привет${mark} `);

    const withoutSpace = applySmartPunctuation('Привет', 6, mark);
    assert.equal(withoutSpace.applied, true);
    assert.equal(withoutSpace.nextText, `Привет${mark} `);
  }

  // Chained punctuation ("Привет! " + "?" -> "Привет!? ")
  const chained = applySmartPunctuation('Привет! ', 8, '?');
  assert.equal(chained.nextText, 'Привет!? ');

  // Preserves newline indentation without eating newline
  const newlineIndent = applySmartPunctuation('Привет\n  ', 9, '.');
  assert.equal(newlineIndent.nextText, 'Привет\n  . ');

  // Mid-text before existing space avoids creating double space
  const mid = applySmartPunctuation('Привет  мир', 7, ',');
  assert.equal(mid.nextText, 'Привет, мир');
  assert.equal(mid.nextCursor, 'Привет, '.length);

  // Non-punctuation characters are untouched
  const letter = applySmartPunctuation('Привет ', 7, 'к');
  assert.equal(letter.applied, false);
});

test('getFlickPredictions respects emojiPrediction, contactNames, and userDictionaries toggles', () => {
  const withEmoji = getFlickPredictions({
    currentWord: '',
    prevWord: 'привет',
    lang: 'ru',
    emojiPrediction: true,
  });
  assert.equal(withEmoji.stripSuggestions.some((s) => s.source === 'emoji'), true);

  const withoutEmoji = getFlickPredictions({
    currentWord: '',
    prevWord: 'привет',
    lang: 'ru',
    emojiPrediction: false,
  });
  assert.equal(withoutEmoji.stripSuggestions.some((s) => s.source === 'emoji'), false);

  const withContacts = getFlickPredictions({
    currentWord: 'Али',
    prevWord: '',
    lang: 'ru',
    contactNames: ['Алина', 'Алексей'],
  });
  assert.equal(withContacts.stripSuggestions.some((s) => s.word === 'Алина'), true);

  const withDictOff = getFlickPredictions({
    currentWord: 'суперслов',
    prevWord: '',
    lang: 'ru',
    learnedWords: ['суперслово'],
    userDictionaries: false,
  });
  assert.equal(withDictOff.stripSuggestions.some((s) => s.word === 'суперслово'), false);
});

test('expanded RU and EN lexicons provide broad 15k+ dictionary coverage, completions, typos, and fast lookup', () => {
  assert.ok(RU_LEXICON.length >= 15000, `Expected RU_LEXICON >= 15000 words, got ${RU_LEXICON.length}`);
  assert.ok(EN_LEXICON.length >= 15000, `Expected EN_LEXICON >= 15000 words, got ${EN_LEXICON.length}`);

  const everydayRu = [
    'холодильник',
    'велосипед',
    'путешествие',
    'достопримечательность',
    'благодарность',
    'температура',
    'микроволновка',
    'аккумулятор',
  ];
  for (const w of everydayRu) {
    assert.equal(isKnownWord(w, 'ru'), true, `Expected RU word known: ${w}`);
  }

  const everydayEn = [
    'comfortable',
    'environment',
    'architecture',
    'authentication',
    'recommendation',
    'refrigerator',
  ];
  for (const w of everydayEn) {
    assert.equal(isKnownWord(w, 'en'), true, `Expected EN word known: ${w}`);
  }

  const ruPrefix = getFlickPredictions({
    currentWord: 'понед',
    prevWord: '',
    lang: 'ru',
  });
  assert.equal(ruPrefix.stripSuggestions.some((s) => s.word === 'понедельник'), true);

  const ruFridge = getFlickPredictions({
    currentWord: 'холодил',
    prevWord: '',
    lang: 'ru',
  });
  assert.equal(ruFridge.stripSuggestions.some((s) => s.word === 'холодильник'), true);

  const ruAgreement = getFlickPredictions({
    currentWord: 'соглас',
    prevWord: '',
    lang: 'ru',
  });
  assert.equal(ruAgreement.stripSuggestions.some((s) => s.word === 'согласен'), true);

  const enSchedule = getFlickPredictions({
    currentWord: 'sched',
    prevWord: '',
    lang: 'en',
  });
  assert.equal(enSchedule.stripSuggestions.some((s) => s.word === 'schedule'), true);

  const enEnv = getFlickPredictions({
    currentWord: 'enviro',
    prevWord: '',
    lang: 'en',
  });
  assert.equal(enEnv.stripSuggestions.some((s) => s.word === 'environment'), true);

  assert.equal(correctTypo('becuase', 'en'), 'because');
  assert.equal(correctTypo('спасиба', 'ru'), 'спасибо');
  assert.equal(correctTypo('холодильнк', 'ru'), 'холодильник');
  assert.equal(correctTypo('comfortble', 'en'), 'comfortable');

  const t0 = performance.now();
  for (let i = 0; i < 40; i++) {
    correctTypo('неизвестноеслово', 'ru');
    correctTypo('unknwnwrdx', 'en');
    getFlickPredictions({ currentWord: 'путеш', prevWord: '', lang: 'ru' });
  }
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 400, `Expected fast 15k lexicon predictions, took ${elapsed.toFixed(1)}ms`);
});

test('adaptive Enter action resolves context metadata for multiline, search, send, go, next, and done', () => {
  assert.equal(resolveEnterActionFromInputContext({ isMultiline: true }), 'enter');
  assert.equal(resolveEnterActionFromInputContext({ inputType: 'search' }), 'search');
  assert.equal(resolveEnterActionFromInputContext({ inputType: 'url' }), 'go');
  assert.equal(resolveEnterActionFromInputContext({ enterKeyHint: 'send' }), 'send');
  assert.equal(resolveEnterActionFromInputContext({ enterKeyHint: 'next' }), 'next');
  assert.equal(resolveEnterActionFromInputContext({ enterKeyHint: 'done' }), 'done');

  const enterMeta = resolveEnterActionMeta('enter', 'ru');
  assert.equal(enterMeta.ariaLabel, 'Перенос строки');
  assert.equal(enterMeta.isActionAccent, false);

  const searchMeta = resolveEnterActionMeta('search', 'ru');
  assert.equal(searchMeta.ariaLabel, 'Поиск');
  assert.equal(searchMeta.isActionAccent, true);

  const sendMetaEn = resolveEnterActionMeta('send', 'en');
  assert.equal(sendMetaEn.ariaLabel, 'Send');
  assert.equal(sendMetaEn.isActionAccent, true);
});

test('Spacebar swipe-up learn workflow matches closest word and skips autocorrect once learned', () => {
  // Gesture detection for upward Spacebar swipe
  assert.equal(classifySpacebarSwipe(4, -30), 'swipe-up');
  assert.equal(classifySpacebarSwipe(-8, -24), 'swipe-up');
  assert.equal(classifySpacebarSwipe(20, -10), 'none');

  // Unknown extended word ("Андройдик") proposes closest lexicon word ("Андроид") on Space
  assert.equal(correctTypo('Андройдик', 'ru'), 'Андроид');
  assert.equal(isKnownWord('Андройдик', 'ru'), false);
  assert.equal(
    resolveSpacebarLearnWord('Андройдик', 'ru', [], [], true, true),
    'Андройдик'
  );

  // Once learned via upward Spacebar swipe, it is treated as known and no longer autocorrected
  assert.equal(isKnownWord('Андройдик', 'ru', ['андройдик']), true);
  assert.equal(correctTypo('Андройдик', 'ru', ['андройдик']), null);
  assert.equal(
    resolveSpacebarLearnWord('Андройдик', 'ru', ['андройдик'], [], true, false),
    null
  );
});

test('applyBackspaceAutocorrectUndo reverts corrected word on immediate Backspace and preserves surrounding text', () => {
  const pending = {
    originalWord: 'Андройдик',
    correctedWord: 'Андроид',
    expectedBeforeCursor: 'Привет Андроид ',
  };

  // Immediate Backspace right after autocorrected Space restores original word without trailing space
  const undone = applyBackspaceAutocorrectUndo('Привет Андроид мир', 'Привет Андроид '.length, pending);
  assert.equal(undone.reverted, true);
  assert.equal(undone.restoredWord, 'Андройдик');
  assert.equal(undone.nextText, 'Привет Андройдикмир');
  assert.equal(undone.nextCursor, 'Привет Андройдик'.length);

  // At end of message
  const undoneEnd = applyBackspaceAutocorrectUndo('Привет Андроид ', 'Привет Андроид '.length, pending);
  assert.equal(undoneEnd.reverted, true);
  assert.equal(undoneEnd.nextText, 'Привет Андройдик');
  assert.equal(undoneEnd.nextCursor, 'Привет Андройдик'.length);

  // Does NOT undo if user typed another character or moved cursor elsewhere
  const afterTyping = applyBackspaceAutocorrectUndo('Привет Андроид к', 'Привет Андроид к'.length, pending);
  assert.equal(afterTyping.reverted, false);
  const wrongCursor = applyBackspaceAutocorrectUndo('Привет Андроид ', 'Привет '.length, pending);
  assert.equal(wrongCursor.reverted, false);
  const noPending = applyBackspaceAutocorrectUndo('Привет Андроид ', 'Привет Андроид '.length, null);
  assert.equal(noPending.reverted, false);
});

test('getFlickPredictions and correctTypo capitalize words to match active shiftMode (off, once, caps)', () => {
  // Initial empty input with Shift 'once' (auto-capitalize on): starters and flick-up words start with Capital letter
  const onceEmpty = getFlickPredictions({
    currentWord: '',
    prevWord: '',
    lang: 'ru',
    shiftMode: 'once',
  });
  assert.ok(onceEmpty.stripSuggestions.length > 0);
  const firstWord = onceEmpty.stripSuggestions.find((s) => s.source !== 'emoji')?.word ?? '';
  assert.equal(firstWord[0], firstWord[0].toUpperCase());
  const firstFlickKey = Object.keys(onceEmpty.flickMap)[0];
  assert.ok(firstFlickKey);
  assert.equal(firstFlickKey, firstFlickKey.toLowerCase());
  assert.equal(
    onceEmpty.flickMap[firstFlickKey].word[0],
    onceEmpty.flickMap[firstFlickKey].word[0].toUpperCase()
  );

  // Same empty input with Shift 'off': lowercase starters
  const offEmpty = getFlickPredictions({
    currentWord: '',
    prevWord: '',
    lang: 'ru',
    shiftMode: 'off',
  });
  const firstOffWord = offEmpty.stripSuggestions.find((s) => s.source !== 'emoji')?.word ?? '';
  assert.equal(firstOffWord[0], firstOffWord[0].toLowerCase());

  // Caps Lock ('caps'): ALL CAPS strip, flick-up, and autocorrect suggestions
  const capsEmpty = getFlickPredictions({
    currentWord: '',
    prevWord: '',
    lang: 'en',
    shiftMode: 'caps',
  });
  const firstCapsWord = capsEmpty.stripSuggestions.find((s) => s.source !== 'emoji')?.word ?? '';
  assert.equal(firstCapsWord, firstCapsWord.toUpperCase());

  assert.equal(correctTypo('Приыет', 'ru', [], [], 'caps'), 'ПРИВЕТ');
  assert.equal(correctTypo('приыет', 'ru', [], [], 'once'), 'привет');
});

test('externalWords enable specialized completions, autocorrect, and known-word detection', () => {
  const ext = ['кубернетес', 'микросервис'];

  assert.equal(isKnownWord('кубернетес', 'ru', [], [], ext), true);
  assert.equal(correctTypo('кубернетес', 'ru', [], [], 'off', ext), null);
  assert.equal(correctTypo('кубирнетес', 'ru', [], [], 'off', ext), 'кубернетес');
  assert.equal(
    resolveSpacebarLearnWord('кубернетес', 'ru', [], [], true, false, ext),
    null
  );

  const pred = getFlickPredictions({
    currentWord: 'кубер',
    prevWord: '',
    lang: 'ru',
    externalWords: ext,
  });
  assert.equal(pred.stripSuggestions.some((s) => s.word === 'кубернетес'), true);
});

test('blockedWords suppress suggestions, flick targets, learned words, AI, and autocorrect', () => {
  const blocked = ['привет', 'суперслово'];

  assert.notEqual(correctTypo('приыет', 'ru', [], [], 'off', [], blocked), 'привет');
  assert.notEqual(correctTypo('ghbdtn', 'ru', [], [], 'off', [], blocked), 'привет');

  const pred = getFlickPredictions({
    currentWord: 'прив',
    prevWord: '',
    lang: 'ru',
    aiSuggestions: ['привет'],
    learnedWords: ['суперслово'],
    blockedWords: blocked,
  });
  assert.equal(
    pred.stripSuggestions.some((s) => s.word.toLowerCase() === 'привет'),
    false
  );
  assert.equal(
    Object.values(pred.flickMap).some((f) => f.word.toLowerCase() === 'привет'),
    false
  );

  const starterPred = getFlickPredictions({
    currentWord: '',
    prevWord: '',
    lang: 'ru',
    learnedWords: ['суперслово'],
    blockedWords: blocked,
  });
  assert.equal(
    starterPred.stripSuggestions.some((s) => s.word.toLowerCase() === 'привет'),
    false
  );
  assert.equal(
    starterPred.stripSuggestions.some((s) => s.word.toLowerCase() === 'суперслово'),
    false
  );
});


