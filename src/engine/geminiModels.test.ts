import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_GEMINI_MODEL,
  buildGeminiModelChain,
  formatGeminiModelChainLabel,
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
