import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cycleSelectionCase,
  getSelectionWrapPair,
  wrapSelectionWithPair,
} from './selectionOps';

test('cycleSelectionCase cycles lower -> Title -> UPPER -> lower for Russian, English, and wrapped text', () => {
  assert.equal(cycleSelectionCase('привет'), 'Привет');
  assert.equal(cycleSelectionCase('Привет'), 'ПРИВЕТ');
  assert.equal(cycleSelectionCase('ПРИВЕТ'), 'привет');

  assert.equal(cycleSelectionCase('hello world'), 'Hello world');
  assert.equal(cycleSelectionCase('Hello world'), 'HELLO WORLD');
  assert.equal(cycleSelectionCase('HELLO WORLD'), 'hello world');

  // Single letter toggles cleanly between lower and upper
  assert.equal(cycleSelectionCase('а'), 'А');
  assert.equal(cycleSelectionCase('А'), 'а');

  // Wrapped text still cycles the first letter inside quotes/brackets
  assert.equal(cycleSelectionCase('«привет»'), '«Привет»');
  assert.equal(cycleSelectionCase('«Привет»'), '«ПРИВЕТ»');
  assert.equal(cycleSelectionCase('«ПРИВЕТ»'), '«привет»');

  // Mixed case normalizes to Title first
  assert.equal(cycleSelectionCase('пРИВЕТ'), 'Привет');

  // Non-letter selection stays unchanged
  assert.equal(cycleSelectionCase('12345'), '12345');
  assert.equal(cycleSelectionCase(''), '');
});

test('wrapSelectionWithPair wraps selected text for quotes and brackets instead of overwriting', () => {
  assert.equal(wrapSelectionWithPair('привет', '«'), '«привет»');
  assert.equal(wrapSelectionWithPair('привет', '»'), '«привет»');
  assert.equal(wrapSelectionWithPair('привет', '"'), '"привет"');
  assert.equal(wrapSelectionWithPair('привет', "'"), "'привет'");
  assert.equal(wrapSelectionWithPair('привет', '('), '(привет)');
  assert.equal(wrapSelectionWithPair('привет', ')'), '(привет)');
  assert.equal(wrapSelectionWithPair('привет', '['), '[привет]');
  assert.equal(wrapSelectionWithPair('привет', ']'), '[привет]');
  assert.equal(wrapSelectionWithPair('привет', '{'), '{привет}');
  assert.equal(wrapSelectionWithPair('привет', '}'), '{привет}');

  // Non-pair characters and empty selections return null
  assert.equal(wrapSelectionWithPair('привет', 'а'), null);
  assert.equal(wrapSelectionWithPair('привет', '.'), null);
  assert.equal(wrapSelectionWithPair('', '('), null);
  assert.equal(getSelectionWrapPair('ab'), null);
});
