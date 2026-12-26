import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleTranslateWebUrl,
  buildTranslationCacheKey,
  buildTranslatorChain,
  formatSelectionTranslateChipLabel,
  formatTranslatorChainLabel,
  normalizeTranslatorPriority,
  parseGoogleTranslateResponse,
  resolveTranslateInitialText,
  shouldShowSelectionTranslateChip,
  TranslationLruCache,
} from './translatorProviders';

test('buildTranslatorChain respects priority, platform, and missing Gemini key', () => {
  const allOn = {
    translatorEnabled: true,
    translatorAiEnabled: true,
    translatorGoogleWebEnabled: true,
    translatorMlKitEnabled: true,
    translatorPriority: 'ai_first' as const,
    translatorExternalIntentEnabled: true,
  };

  // Android with Gemini key -> full 3-engine chain
  assert.deepEqual(
    buildTranslatorChain(allOn, { platform: 'android', aiAllowed: true, hasGeminiKey: true }),
    ['ai', 'google_web', 'mlkit']
  );

  // Android offline-first priority
  assert.deepEqual(
    buildTranslatorChain(
      { ...allOn, translatorPriority: 'offline_first' },
      { platform: 'android', aiAllowed: true, hasGeminiKey: true }
    ),
    ['mlkit', 'google_web', 'ai']
  );

  // Android without Gemini key -> drops AI automatically
  assert.deepEqual(
    buildTranslatorChain(allOn, { platform: 'android', aiAllowed: true, hasGeminiKey: false }),
    ['google_web', 'mlkit']
  );

  // Web skips ML Kit (Android-only)
  assert.deepEqual(
    buildTranslatorChain(
      { ...allOn, translatorPriority: 'online_first' },
      { platform: 'web', aiAllowed: true, hasGeminiKey: true }
    ),
    ['google_web', 'ai']
  );

  // Master toggle off -> empty chain
  assert.deepEqual(
    buildTranslatorChain(
      { ...allOn, translatorEnabled: false },
      { platform: 'android', aiAllowed: true, hasGeminiKey: true }
    ),
    []
  );

  assert.equal(formatTranslatorChainLabel(['ai', 'google_web', 'mlkit']), 'Gemini → Google → ML Kit');
  assert.equal(formatTranslatorChainLabel([]), 'Нет активных движков');
  assert.equal(normalizeTranslatorPriority('unknown'), 'ai_first');
  assert.equal(normalizeTranslatorPriority('offline_first'), 'offline_first');
});

test('parseGoogleTranslateResponse extracts multi-segment translations safely', () => {
  const sample = [
    [
      ['Привет, ', 'Hello, ', null, null, 1],
      ['мир!', 'world!', null, null, 1],
    ],
    null,
    'en',
  ];
  assert.equal(parseGoogleTranslateResponse(sample), 'Привет, мир!');
  assert.equal(parseGoogleTranslateResponse([]), null);
  assert.equal(parseGoogleTranslateResponse({ error: true }), null);
  assert.equal(parseGoogleTranslateResponse(null), null);
});

test('buildGoogleTranslateWebUrl safely encodes Russian query text', () => {
  const url = buildGoogleTranslateWebUrl('Привет & мир', 'ru', 'en');
  assert.ok(url.startsWith('https://translate.google.com/?'));
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('sl'), 'ru');
  assert.equal(parsed.searchParams.get('tl'), 'en');
  assert.equal(parsed.searchParams.get('text'), 'Привет & мир');
});

test('TranslationLruCache enforces LRU eviction, TTL expiration, and stable cache keys', () => {
  const k1 = buildTranslationCacheKey({
    text: '  Привет   мир ',
    sourceLang: 'auto',
    targetLang: 'en',
    chain: ['ai', 'google_web'],
    model: 'gemini-helium',
    autoFallback: true,
  });
  const k1Same = buildTranslationCacheKey({
    text: 'Привет мир',
    sourceLang: 'auto',
    targetLang: 'en',
    chain: ['ai', 'google_web'],
    model: 'gemini-helium',
    autoFallback: true,
  });
  const kModelDiff = buildTranslationCacheKey({
    text: 'Привет мир',
    sourceLang: 'auto',
    targetLang: 'en',
    chain: ['ai', 'google_web'],
    model: 'gemini-4-hydrogen',
    autoFallback: true,
  });
  const kGoogleOnly1 = buildTranslationCacheKey({
    text: 'Привет мир',
    sourceLang: 'auto',
    targetLang: 'en',
    chain: ['google_web'],
    model: 'gemini-helium',
  });
  const kGoogleOnly2 = buildTranslationCacheKey({
    text: 'Привет мир',
    sourceLang: 'auto',
    targetLang: 'en',
    chain: ['google_web'],
    model: 'gemini-4-hydrogen',
  });
  assert.equal(k1, k1Same);
  assert.notEqual(k1, kModelDiff);
  assert.equal(kGoogleOnly1, kGoogleOnly2);

  const cache = new TranslationLruCache(2, 1000);
  const entryA = {
    translatedText: 'Hello world',
    detectedSourceLang: 'ru' as const,
    targetLang: 'en' as const,
    usedProvider: 'ai' as const,
    usedModel: 'gemini-helium',
  };
  const entryB = { ...entryA, translatedText: 'Good morning' };
  const entryC = { ...entryA, translatedText: 'See you' };

  cache.set('a', entryA, 0);
  cache.set('b', entryB, 10);
  assert.equal(cache.get('a', 20)?.translatedText, 'Hello world'); // bumps 'a'
  cache.set('c', entryC, 30); // evicts 'b'
  assert.equal(cache.get('b', 40), null);
  assert.equal(cache.get('a', 50)?.translatedText, 'Hello world');
  assert.equal(cache.get('c', 60)?.translatedText, 'See you');
  assert.equal(cache.get('a', 1001), null); // expired
});

test('selection translate helpers prioritize selected text and gate sensitive fields', () => {
  assert.deepEqual(resolveTranslateInitialText('  созвон в 18:00  ', 'Полное сообщение'), {
    text: 'созвон в 18:00',
    fromSelection: true,
  });
  assert.deepEqual(resolveTranslateInitialText('   ', '  Привет, как дела? '), {
    text: 'Привет, как дела?',
    fromSelection: false,
  });

  assert.equal(formatSelectionTranslateChipLabel('Hello world'), 'Перевести «Hello world»');
  assert.equal(
    formatSelectionTranslateChipLabel('Очень длинный выделенный фрагмент текста', 16),
    'Перевести «Очень длинный в…»'
  );

  assert.equal(
    shouldShowSelectionTranslateChip({
      selectedText: 'Привет',
      translatorEnabled: true,
      fieldKind: 'standard',
    }),
    true
  );
  assert.equal(
    shouldShowSelectionTranslateChip({
      selectedText: '123456',
      translatorEnabled: true,
      fieldKind: 'standard',
    }),
    false
  );
  assert.equal(
    shouldShowSelectionTranslateChip({
      selectedText: 'secret',
      translatorEnabled: true,
      fieldKind: 'password',
    }),
    false
  );
  assert.equal(
    shouldShowSelectionTranslateChip({
      selectedText: 'Привет',
      translatorEnabled: false,
      fieldKind: 'standard',
    }),
    false
  );
});
