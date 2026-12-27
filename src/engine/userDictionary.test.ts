import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_EXTERNAL_DICT_PACKS,
  addBlockedWord,
  buildBlockedSet,
  collectActiveExternalWords,
  detectDictionaryLanguage,
  normalizeBlockedWord,
  normalizeDictionaryWord,
  parseContactDisplayNames,
  parseDictionaryContent,
  removeBlockedWord,
  type ExternalDictionary,
} from './userDictionary';

test('normalizeDictionaryWord strips punctuation and filters noise', () => {
  assert.equal(normalizeDictionaryWord('  «Кубернетес», '), 'кубернетес');
  assert.equal(normalizeDictionaryWord('счет-фактура'), 'счет-фактура');
  assert.equal(normalizeDictionaryWord('don’t'), null);
  assert.equal(normalizeDictionaryWord("don't"), "don't");
  assert.equal(normalizeDictionaryWord('12345'), null);
  assert.equal(normalizeDictionaryWord('а'), null);
  assert.equal(normalizeDictionaryWord('two words'), null);
});

test('parseDictionaryContent parses txt, hunspell .dic, csv, and json', () => {
  const txtWords = parseDictionaryContent(
    '# Comment\nмикросервис, пайплайн; роутинг\nмикросервис\n42\n'
  );
  assert.deepEqual(txtWords, ['микросервис', 'пайплайн', 'роутинг']);

  const dicWords = parseDictionaryContent(
    '3\nрепозиторий/ABC pos:noun\nкоммит/XY\nдеплой\n',
    'ru_tech.dic'
  );
  assert.deepEqual(dicWords, ['репозиторий', 'коммит', 'деплой']);

  const csvWords = parseDictionaryContent(
    'word,freq\nферритин,90\nсатурация,80\n',
    'med.csv'
  );
  assert.deepEqual(csvWords, ['ферритин', 'сатурация']);

  const jsonWords = parseDictionaryContent(
    JSON.stringify({ words: ['вебхук', 'эндпоинт', 'вебхук'] }),
    'custom.json'
  );
  assert.deepEqual(jsonWords, ['вебхук', 'эндпоинт']);
});

test('collectActiveExternalWords respects enabled flag and language filter', () => {
  const dicts: ExternalDictionary[] = [
    {
      id: 'd1',
      name: 'RU Tech',
      lang: 'ru',
      enabled: true,
      words: ['микросервис', 'пайплайн'],
      sourceType: 'custom',
      updatedAt: 1,
    },
    {
      id: 'd2',
      name: 'EN Terms',
      lang: 'en',
      enabled: true,
      words: ['middleware', 'composable'],
      sourceType: 'custom',
      updatedAt: 1,
    },
    {
      id: 'd3',
      name: 'Disabled Pack',
      lang: 'all',
      enabled: false,
      words: ['скрытоеслово'],
      sourceType: 'custom',
      updatedAt: 1,
    },
    {
      id: 'd4',
      name: 'Bilingual',
      lang: 'all',
      enabled: true,
      words: ['токен', 'payload', 'микросервис'],
      sourceType: 'pack',
      updatedAt: 1,
    },
  ];

  assert.deepEqual(collectActiveExternalWords(dicts, 'ru'), [
    'микросервис',
    'пайплайн',
    'токен',
    'payload',
  ]);
  assert.deepEqual(collectActiveExternalWords(dicts, 'en'), [
    'middleware',
    'composable',
    'токен',
    'payload',
    'микросервис',
  ]);
  assert.equal(detectDictionaryLanguage(['термин', 'слово', 'код']), 'ru');
  assert.equal(detectDictionaryLanguage(['backend', 'frontend', 'deploy']), 'en');
  assert.equal(
    detectDictionaryLanguage(['бэкенд', 'деплой', 'backend', 'deploy']),
    'all'
  );
  assert.equal(BUILTIN_EXTERNAL_DICT_PACKS.length, 3);
});

test('parseContactDisplayNames extracts clean capitalized names and filters numbers/symbols', () => {
  const parsed = parseContactDisplayNames([
    'Алина Соколова (Дизайн)',
    'алина',
    '+7 999 123-45-67',
    'Sam Rivera / Work',
    "O'Connor Anna-Maria",
    '🔥 VIP 42',
    'Я',
  ]);

  assert.deepEqual(parsed, [
    'Алина',
    'Соколова',
    'Дизайн',
    'Sam',
    'Rivera',
    'Work',
    "O'Connor",
    'Anna-Maria',
    'VIP',
  ]);

  const capped = parseContactDisplayNames(['Иван Петров', 'Мария Сидорова'], 3);
  assert.deepEqual(capped, ['Иван', 'Петров', 'Мария']);
});

test('blocked word helpers normalize, deduplicate, cap, and remove words cleanly', () => {
  assert.equal(normalizeBlockedWord('  «Приыет», '), 'приыет');
  assert.equal(normalizeBlockedWord('а'), null);
  assert.equal(normalizeBlockedWord('two words'), null);

  const first = addBlockedWord([], 'Приыет!');
  assert.equal(first.added, 'приыет');
  assert.deepEqual(first.next, ['приыет']);

  const second = addBlockedWord(first.next, 'очепятка');
  assert.deepEqual(second.next, ['очепятка', 'приыет']);

  const deduped = addBlockedWord(second.next, 'ПРИЫЕТ');
  assert.deepEqual(deduped.next, ['приыет', 'очепятка']);

  assert.equal(buildBlockedSet(deduped.next).has('приыет'), true);
  assert.deepEqual(removeBlockedWord(deduped.next, 'приыет'), ['очепятка']);
});

test('parseDictionaryContent imports dictionaries far beyond the old 5000-word cap', () => {
  // Generate 12,000 unique letter-only words (using base-26 alphabet letters)
  const alpha = 'abcdefghijklmnopqrstuvwxyz';
  const lines: string[] = [];
  for (let i = 0; i < 12000; i++) {
    let n = i;
    let suffix = '';
    for (let d = 0; d < 4; d++) {
      suffix = alpha[n % 26] + suffix;
      n = Math.floor(n / 26);
    }
    lines.push(`слово${suffix}`);
  }
  const parsed = parseDictionaryContent(lines.join('\n'), 'big_ru.txt');
  assert.equal(parsed.length, 12000);
});
