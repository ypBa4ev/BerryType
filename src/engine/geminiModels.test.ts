import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  buildGeminiModelChain,
  extractGeminiFallbackReason,
  formatFallbackReasonShort,
  formatGeminiModelChainLabel,
  formatTranslatorBadgeLabel,
  formatUsedModelStatus,
  isFallbackableGeminiError,
  normalizeGeminiModelId,
} from './geminiModels.ts';

test('normalizeGeminiModelId allowlists valid models and migrates legacy 2.5 flash', () => {
  assert.equal(normalizeGeminiModelId('gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModelId('gemini-helium'), 'gemini-helium');
  assert.equal(normalizeGeminiModelId('gemini-4-hydrogen'), 'gemini-4-hydrogen');
  assert.equal(normalizeGeminiModelId('gemini-2.5-flash'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModelId('gemini-2.5-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(normalizeGeminiModelId('arbitrary-evil-model'), DEFAULT_GEMINI_MODEL);
  assert.equal(normalizeGeminiModelId(null), DEFAULT_GEMINI_MODEL);
});

test('buildGeminiModelChain orders primary first and respects autoFallback toggle', () => {
  assert.deepEqual(buildGeminiModelChain('gemini-3.5-flash-lite', true), [
    'gemini-3.5-flash-lite',
    'gemini-helium',
    'gemini-4-hydrogen',
  ]);
  assert.deepEqual(buildGeminiModelChain('gemini-4-hydrogen', true), [
    'gemini-4-hydrogen',
    'gemini-helium',
    'gemini-3.5-flash-lite',
  ]);
  assert.deepEqual(buildGeminiModelChain('gemini-helium', false), ['gemini-helium']);
  assert.equal(
    formatGeminiModelChainLabel('gemini-3.5-flash-lite', true),
    'Flash-Lite → Helium → Hydrogen'
  );
  assert.equal(formatGeminiModelChainLabel('gemini-helium', false), 'Helium');
});

test('isFallbackableGeminiError flags 429, 404, 503, quota and not-found errors', () => {
  assert.equal(isFallbackableGeminiError(429, 'rate limit'), true);
  assert.equal(isFallbackableGeminiError(404, 'model missing'), true);
  assert.equal(isFallbackableGeminiError(503, ''), true);
  assert.equal(isFallbackableGeminiError(400, 'RESOURCE_EXHAUSTED'), true);
  assert.equal(isFallbackableGeminiError(400, 'API_KEY_INVALID'), false);
  assert.equal(isFallbackableGeminiError(403, 'PERMISSION_DENIED'), false);
});

test('fallback status helpers format model and provider fallbacks cleanly', () => {
  assert.equal(extractGeminiFallbackReason(429, 'rate limit'), '429');
  assert.equal(extractGeminiFallbackReason(404, 'not found'), '404');
  assert.equal(extractGeminiFallbackReason(503, 'unavailable'), '503');
  assert.equal(extractGeminiFallbackReason(0, 'RESOURCE_EXHAUSTED'), '429');

  assert.equal(formatFallbackReasonShort('ai_rate_limited'), '429');
  assert.equal(formatFallbackReasonShort('ai_not_configured'), 'нет ключа');
  assert.equal(formatFallbackReasonShort(null), null);

  assert.equal(formatUsedModelStatus('gemini-helium'), 'Helium');
  assert.equal(
    formatUsedModelStatus('gemini-helium', 'gemini-3.5-flash-lite', '429'),
    'Flash-Lite → Helium (429)'
  );
  assert.equal(
    formatUsedModelStatus('gemini-helium', 'gemini-helium', '429'),
    'Helium'
  );

  assert.equal(
    formatTranslatorBadgeLabel({
      usedProvider: 'ai',
      providerLabel: 'Gemini',
      usedModel: 'gemini-helium',
    }),
    'Gemini · Helium'
  );
  assert.equal(
    formatTranslatorBadgeLabel({
      usedProvider: 'ai',
      providerLabel: 'Gemini',
      usedModel: 'gemini-helium',
      fallbackFromModel: 'gemini-3.5-flash-lite',
      modelFallbackReason: '429',
    }),
    'Gemini · Helium (429)'
  );
  assert.equal(
    formatTranslatorBadgeLabel({
      usedProvider: 'google_web',
      providerLabel: 'Google',
      fallbackReason: 'ai_rate_limited',
    }),
    'Google (429)'
  );
  assert.equal(
    formatTranslatorBadgeLabel({
      usedProvider: 'google_web',
      providerLabel: 'Google',
    }),
    'Google'
  );
});
