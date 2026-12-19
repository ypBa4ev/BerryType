import test from 'node:test';
import assert from 'node:assert/strict';
import { getFlickPredictions } from './predictor';
import {
  getLearnedNextWords,
  getXt9SloppyPredictions,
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
