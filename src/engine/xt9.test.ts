import test from 'node:test';
import assert from 'node:assert/strict';
import { getFlickPredictions } from './predictor';
import {
  MULTITAP_COMMIT_DELAY_MS,
  T9_NUMPAD_KEYS,
  T9_NUMPAD_QUICK_SYMBOLS,
  applyMultitapKeyPress,
  getLearnedNextWords,
  getMultitapChars,
  getXt9SloppyPredictions,
  isT9InputMode,
  nextT9InputMode,
  normalizeLearnedBigrams,
  queryT9Digits,
  recordBigramTransition,
  wordToT9Digits,
  type LearnedBigramsMap,
} from './xt9';

test('wordToT9Digits converts Russian and English words to classic 3x4 keypad digits', () => {
  assert.equal(wordToT9Digits('привет', 'ru'), '564236');
  assert.equal(wordToT9Digits('давай', 'ru'), '32224');
  assert.equal(wordToT9Digits('hello', 'en'), '43556');
  assert.equal(wordToT9Digits('meeting', 'en'), '6338464');
  assert.equal(wordToT9Digits('ёжик', 'ru'), '3344');
});

test('XT9 sloppy-type rescues adjacent slips and omitted letters on QWERTY before pressing Space', () => {
  const ruSloppy = getXt9SloppyPredictions({
    currentWord: 'прм',
    prevWord: '',
    lang: 'ru',
  });
  assert.ok(
    ruSloppy.some((c) => c.word.startsWith('при')),
    `Expected XT9 RU sloppy predictions for "прм" to rescue "при...", got: ${ruSloppy.map((c) => c.word).join(', ')}`
  );

  const enSloppy = getXt9SloppyPredictions({
    currentWord: 'helk',
    prevWord: '',
    lang: 'en',
  });
  assert.ok(
    enSloppy.some((c) => c.word === 'hello'),
    `Expected XT9 EN sloppy predictions for "helk" to rescue "hello", got: ${enSloppy.map((c) => c.word).join(', ')}`
  );

  const pred = getFlickPredictions({
    currentWord: 'прм',
    prevWord: '',
    lang: 'ru',
    xt9Enabled: true,
    aiSuggestions: [],
  });
  assert.ok(
    pred.stripSuggestions.some((s) => s.word.toLowerCase().startsWith('при')),
    `Expected getFlickPredictions with xt9Enabled=true to surface "при..." in strip`
  );
});

test('learned bigrams track pairs, prune caps cleanly, and boost next-word & T9 candidates', () => {
  let bigrams: LearnedBigramsMap = {};
  bigrams = recordBigramTransition(bigrams, 'кофе', 'капучино');
  bigrams = recordBigramTransition(bigrams, 'кофе', 'капучино');
  bigrams = recordBigramTransition(bigrams, 'кофе', 'сливки');

  const next = getLearnedNextWords(bigrams, 'Кофе');
  assert.equal(next[0]?.word, 'капучино');
  assert.equal(next[0]?.count, 2);

  // Verify next-word prediction boosts learned bigram
  const nextPred = getFlickPredictions({
    currentWord: '',
    prevWord: 'кофе',
    lang: 'ru',
    xt9Enabled: true,
    userDictionaries: true,
    learnedBigrams: bigrams,
  });
  assert.equal(nextPred.stripSuggestions[0]?.word, 'капучино');

  // Verify normalization rejects invalid entries and caps bucket sizes
  const normalized = normalizeLearnedBigrams({
    bad: { x: 2 },
    'кофе ': { латте: 3, '': 5, кофе: 4 },
  });
  assert.equal(normalized.bad, undefined);
  assert.equal(normalized['кофе']?.['латте'], 3);
  assert.equal(normalized['кофе']?.['кофе'], undefined);

  // Verify pruning under >200 heads
  let many: LearnedBigramsMap = {};
  for (let i = 0; i < 205; i++) {
    many = recordBigramTransition(many, `слово${String(i).padStart(3, 'а')}`, 'дальше');
  }
  assert.ok(Object.keys(many).length <= 200);
});

test('queryT9Digits decodes RU and EN 3x4 keypad digit sequences with shift & bigram boosts', () => {
  const ruPrivet = queryT9Digits({
    digits: '564236',
    prevWord: '',
    lang: 'ru',
    shiftMode: 'once',
  });
  assert.equal(ruPrivet.topWord, 'Привет');
  assert.ok(ruPrivet.candidates[0]?.exactLength);

  const enHello = queryT9Digits({
    digits: '43556',
    prevWord: '',
    lang: 'en',
    shiftMode: 'caps',
  });
  assert.equal(enHello.topWord, 'HELLO');

  // Prefix completion on partial digits ("5642" -> "привет..." / words starting with 5-6-4-2)
  const ruPrefix = queryT9Digits({
    digits: '5642',
    prevWord: '',
    lang: 'ru',
  });
  assert.ok(ruPrefix.candidates.length > 0, 'T9 prefix query must return matching completions');

  // Bigram boost in T9 disambiguation
  let bigrams: LearnedBigramsMap = {};
  bigrams = recordBigramTransition(bigrams, 'привет', 'андрей');
  bigrams = recordBigramTransition(bigrams, 'привет', 'андрей');
  const boosted = queryT9Digits({
    digits: wordToT9Digits('андрей', 'ru'),
    prevWord: 'привет',
    lang: 'ru',
    learnedBigrams: bigrams,
  });
  assert.equal(boosted.topWord, 'андрей');
});

test('getT9SymbolPages provides 2-page 3x4 symbol grids for RU and EN without dropping out of T9', async () => {
  const { getT9SymbolPages } = await import('./xt9');
  for (const lang of ['ru', 'en'] as const) {
    const pages = getT9SymbolPages(lang);
    assert.equal(pages.length, 2);
    assert.equal(pages[0].length, 12);
    assert.equal(pages[1].length, 12);
    assert.equal(pages[0][10].isSpace, true);
    assert.equal(pages[1][10].isSpace, true);

    const allLabels = [...pages[0], ...pages[1]].map((k) => k.label);
    for (const req of ['@', '#', '-', '+', '/', '(', ')', ':', '!', '?', '*', '"', "'", '_', '=', '%', '&', ';', ',', '[', ']']) {
      assert.ok(allLabels.includes(req), `Missing T9 symbol "${req}" for ${lang}`);
    }
    assert.ok(
      lang === 'ru' ? allLabels.includes('₽') : allLabels.includes('$'),
      `Missing primary currency symbol for ${lang}`
    );
    for (const spec of [...pages[0], ...pages[1]]) {
      assert.ok(spec.label.length > 0);
      assert.ok(spec.popupChars.length >= 1);
    }
  }
});

test('getMultitapChars and applyMultitapKeyPress implement classic Nokia S60 cycling, wrap-to-digit, timeout, and Shift', () => {
  assert.deepEqual(getMultitapChars('2', 'ru', 'off'), ['а', 'б', 'в', 'г', '2']);
  assert.deepEqual(getMultitapChars('2', 'ru', 'once'), ['А', 'Б', 'В', 'Г', '2']);
  assert.deepEqual(getMultitapChars('3', 'ru', 'off'), ['д', 'е', 'ё', 'ж', 'з', '3']);
  assert.deepEqual(getMultitapChars('2', 'en', 'off'), ['a', 'b', 'c', '2']);
  assert.deepEqual(getMultitapChars('9', 'en', 'caps'), ['W', 'X', 'Y', 'Z', '9']);
  assert.deepEqual(getMultitapChars('1', 'ru', 'off'), []);

  // Type "Б" (2x key 2) with Shift=once -> uppercase stays while cycling same key
  let res = applyMultitapKeyPress({
    draft: '',
    cursorPos: 0,
    digit: '2',
    lang: 'ru',
    shiftMode: 'once',
    session: null,
    nowMs: 1000,
  });
  assert.equal(res.nextText, 'А');
  assert.equal(res.nextCursor, 1);
  assert.equal(res.nextShiftMode, 'once');

  res = applyMultitapKeyPress({
    draft: res.nextText,
    cursorPos: res.nextCursor,
    digit: '2',
    lang: 'ru',
    shiftMode: res.nextShiftMode,
    session: res.nextSession,
    nowMs: 1200,
  });
  assert.equal(res.nextText, 'Б');
  assert.equal(res.activeCharIdx, 1);
  assert.equal(res.nextShiftMode, 'once');

  // Press different digit "2" -> wait timeout elapsed -> commits "Б", consumes once shift, inserts lowercase "а"
  res = applyMultitapKeyPress({
    draft: res.nextText,
    cursorPos: res.nextCursor,
    digit: '2',
    lang: 'ru',
    shiftMode: res.nextShiftMode,
    session: res.nextSession,
    nowMs: 1200 + MULTITAP_COMMIT_DELAY_MS + 50,
  });
  assert.equal(res.nextText, 'Ба');
  assert.equal(res.committedPrevious, true);
  assert.equal(res.nextShiftMode, 'off');

  // Cycle past last letter to reach digit "2", then wrap back to "а"
  for (const expected of ['Бб', 'Бв', 'Бг', 'Б2', 'Ба']) {
    res = applyMultitapKeyPress({
      draft: res.nextText,
      cursorPos: res.nextCursor,
      digit: '2',
      lang: 'ru',
      shiftMode: res.nextShiftMode,
      session: res.nextSession,
      nowMs: res.nextSession!.lastTapTs + 200,
    });
    assert.equal(res.nextText, expected);
  }

  // Different key immediately commits previous pending letter and starts new one
  const diffRes = applyMultitapKeyPress({
    draft: 'Ба',
    cursorPos: 2,
    digit: '5',
    lang: 'ru',
    shiftMode: 'off',
    session: res.nextSession,
    nowMs: res.nextSession!.lastTapTs + 150,
  });
  assert.equal(diffRes.nextText, 'Бам');
  assert.equal(diffRes.committedPrevious, true);
  assert.equal(diffRes.nextSession?.digit, '5');

  // EN Caps Lock keeps every letter uppercase
  const en1 = applyMultitapKeyPress({
    draft: '',
    cursorPos: 0,
    digit: '2',
    lang: 'en',
    shiftMode: 'caps',
    session: null,
    nowMs: 100,
  });
  assert.equal(en1.nextText, 'A');
  const en2 = applyMultitapKeyPress({
    draft: en1.nextText,
    cursorPos: en1.nextCursor,
    digit: '3',
    lang: 'en',
    shiftMode: en1.nextShiftMode,
    session: en1.nextSession,
    nowMs: 250,
  });
  assert.equal(en2.nextText, 'AD');
  assert.equal(en2.nextShiftMode, 'caps');
});

test('T9 123 NumPad mode cycles T9 -> Multitap -> NumPad -> T9 and provides full phone/date keypad', () => {
  assert.equal(isT9InputMode('t9'), true);
  assert.equal(isT9InputMode('multitap'), true);
  assert.equal(isT9InputMode('numpad'), true);
  assert.equal(isT9InputMode('other'), false);
  assert.equal(nextT9InputMode('t9'), 'multitap');
  assert.equal(nextT9InputMode('multitap'), 'numpad');
  assert.equal(nextT9InputMode('numpad'), 't9');

  assert.equal(T9_NUMPAD_KEYS.length, 12);
  const primaries = T9_NUMPAD_KEYS.map((k) => k.primary);
  for (const ch of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '0', '.']) {
    assert.ok(primaries.includes(ch), `Missing NumPad primary key "${ch}"`);
  }
  const zeroKey = T9_NUMPAD_KEYS.find((k) => k.id === '0');
  assert.equal(zeroKey?.isSpaceLong, true);
  assert.equal(zeroKey?.longChar, ' ');

  for (const sep of ['+', '-', '(', ')', '.', '/', ':', ' ', ',', '#', '*', '@']) {
    assert.ok(T9_NUMPAD_QUICK_SYMBOLS.includes(sep), `Missing quick separator "${sep}"`);
  }
});
