import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleTranslateWebUrl,
  buildTranslatorChain,
  formatTranslatorChainLabel,
  normalizeTranslatorPriority,
  parseGoogleTranslateResponse,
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
