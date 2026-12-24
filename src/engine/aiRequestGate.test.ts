import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_DEBOUNCE_AFTER_BOUNDARY_MS,
  AI_DEBOUNCE_INITIAL_CONTEXT_MS,
  AI_DEBOUNCE_WORD_PAUSE_MS,
  AiContextCache,
  buildAiContextKey,
  computeRateLimitCooldownMs,
  evaluateAiPredictionGate,
} from './aiRequestGate';

test('evaluateAiPredictionGate skips T9 composing, multitap composing, and numpad mode', () => {
  const base = {
    aiEnabled: true,
    allowAi: true,
    textBeforeCursor: 'привет',
    currentWord: 'привет',
    isT9Layout: true,
    t9InputMode: 't9' as const,
    hasActiveT9Session: false,
    hasActiveMultitap: false,
  };

  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, hasActiveT9Session: true }),
    { shouldRequest: false, delayMs: 0, reason: 't9_composing' }
  );
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, t9InputMode: 'multitap', hasActiveMultitap: true }),
    { shouldRequest: false, delayMs: 0, reason: 'multitap_composing' }
  );
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, t9InputMode: 'numpad', textBeforeCursor: '+7999123' }),
    { shouldRequest: false, delayMs: 0, reason: 't9_numpad' }
  );
  // In T9 mode, non-boundary word without trailing space also waits for commit/space
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: 'привет' }),
    { shouldRequest: false, delayMs: 0, reason: 'mid_word' }
  );
  // After pressing space in T9, request fires on short pause
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: 'привет ', currentWord: '' }),
    { shouldRequest: true, delayMs: AI_DEBOUNCE_AFTER_BOUNDARY_MS, reason: 'after_space' }
  );
});

test('evaluateAiPredictionGate handles QWERTY boundaries, mid-word skips, numeric tokens, and cooldown', () => {
  const base = {
    aiEnabled: true,
    allowAi: true,
    lastIncomingMessage: 'Привет, как дела?',
    isT9Layout: false,
    t9InputMode: 't9' as const,
    hasActiveT9Session: false,
    hasActiveMultitap: false,
    nowMs: 10_000,
  };

  // Disabled or disallowed
  assert.equal(
    evaluateAiPredictionGate({ ...base, aiEnabled: false, textBeforeCursor: 'Привет ', currentWord: '' }).reason,
    'disabled'
  );
  assert.equal(
    evaluateAiPredictionGate({ ...base, allowAi: false, textBeforeCursor: 'Привет ', currentWord: '' }).reason,
    'disabled'
  );

  // Cooldown active
  assert.equal(
    evaluateAiPredictionGate({ ...base, cooldownUntilMs: 15_000, textBeforeCursor: 'Привет ', currentWord: '' }).reason,
    'cooldown'
  );

  // Empty with incoming message -> initial quick replies
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: '', currentWord: '' }),
    { shouldRequest: true, delayMs: AI_DEBOUNCE_INITIAL_CONTEXT_MS, reason: 'initial_context' }
  );

  // Empty with no incoming message -> skip
  assert.equal(
    evaluateAiPredictionGate({ ...base, lastIncomingMessage: '', textBeforeCursor: '', currentWord: '' }).reason,
    'empty_no_context'
  );

  // Short mid-word prefix skipped
  assert.equal(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: 'Пр', currentWord: 'Пр' }).reason,
    'mid_word'
  );

  // Numeric-only token skipped
  assert.equal(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: 'код 48291', currentWord: '48291' }).reason,
    'numeric_token'
  );

  // After punctuation -> boundary debounce
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: 'Отлично!', currentWord: '' }),
    { shouldRequest: true, delayMs: AI_DEBOUNCE_AFTER_BOUNDARY_MS, reason: 'after_punctuation' }
  );

  // Finished longer word pause in QWERTY -> longer debounce
  assert.deepEqual(
    evaluateAiPredictionGate({ ...base, textBeforeCursor: 'созвонимся', currentWord: 'созвонимся' }),
    { shouldRequest: true, delayMs: AI_DEBOUNCE_WORD_PAUSE_MS, reason: 'word_pause' }
  );
});

test('AiContextCache enforces TTL, LRU eviction, and normalized context keys', () => {
  const cache = new AiContextCache<{ nextWords: string[] }>(2, 1000);
  const k1 = buildAiContextKey({
    language: 'ru',
    tone: 'casual',
    scenarioTitle: 'Чат',
    lastIncomingMessage: 'Привет!  Как   дела?',
    textBeforeCursor: 'Давай   завтра ',
    currentWord: '',
  });
  const k1Same = buildAiContextKey({
    language: 'ru',
    tone: 'casual',
    scenarioTitle: 'Чат',
    lastIncomingMessage: 'Привет! Как дела?',
    textBeforeCursor: 'Давай завтра ',
    currentWord: '',
  });
  assert.equal(k1, k1Same);

  cache.set('a', { nextWords: ['один'] }, 100);
  cache.set('b', { nextWords: ['два'] }, 100);
  // Touch 'a' so 'b' becomes LRU
  assert.deepEqual(cache.get('a', 200), { nextWords: ['один'] });
  cache.set('c', { nextWords: ['три'] }, 300);
  assert.equal(cache.size, 2);
  assert.equal(cache.get('b', 350), null);
  assert.deepEqual(cache.get('a', 350), { nextWords: ['один'] });
  assert.deepEqual(cache.get('c', 350), { nextWords: ['три'] });
  // Expired after TTL
  assert.equal(cache.get('a', 1200), null);
});

test('computeRateLimitCooldownMs backs off exponentially and caps at 60s', () => {
  assert.equal(computeRateLimitCooldownMs(1), 15_000);
  assert.equal(computeRateLimitCooldownMs(2), 30_000);
  assert.equal(computeRateLimitCooldownMs(3), 60_000);
  assert.equal(computeRateLimitCooldownMs(6), 60_000);
});
