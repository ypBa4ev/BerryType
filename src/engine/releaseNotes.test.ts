import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectTranslateLanguage,
  parseReleaseNotes,
  resolveTranslatePair,
} from './releaseNotes';
import {
  DEFAULT_KEYBOARD_SETTINGS,
  LONG_PRESS_DELAY_DEFAULT,
  LONG_PRESS_DELAY_MAX,
  LONG_PRESS_DELAY_MIN,
  resolveLongPressDelayMs,
} from './keyboardSettings';

test('resolveLongPressDelayMs clamps values and falls back to default', () => {
  assert.equal(DEFAULT_KEYBOARD_SETTINGS.longPressDelayMs, LONG_PRESS_DELAY_DEFAULT);
  assert.equal(resolveLongPressDelayMs(undefined), LONG_PRESS_DELAY_DEFAULT);
  assert.equal(resolveLongPressDelayMs(Number.NaN), LONG_PRESS_DELAY_DEFAULT);
  assert.equal(resolveLongPressDelayMs(50), LONG_PRESS_DELAY_MIN);
  assert.equal(resolveLongPressDelayMs(1500), LONG_PRESS_DELAY_MAX);
  assert.equal(resolveLongPressDelayMs(320.4), 320);
  assert.equal(resolveLongPressDelayMs(480), 480);
});

test('detectTranslateLanguage and resolveTranslatePair auto-detect RU and EN accurately', () => {
  assert.equal(detectTranslateLanguage('Привет, как дела?'), 'en');
  assert.equal(detectTranslateLanguage('Hello, how are you?'), 'ru');
  assert.equal(detectTranslateLanguage('Обновили API и UI'), 'en');
  assert.deepEqual(resolveTranslatePair('Встреча в 18:00', 'auto'), {
    source: 'ru',
    target: 'en',
  });
  assert.deepEqual(resolveTranslatePair('See you soon', 'auto'), {
    source: 'en',
    target: 'ru',
  });
  assert.deepEqual(resolveTranslatePair('Hello', 'ru'), {
    source: 'ru',
    target: 'en',
  });
  assert.deepEqual(resolveTranslatePair('Привет', 'en'), {
    source: 'en',
    target: 'ru',
  });
});

test('parseReleaseNotes strips markdown headings, links, formatting, and boilerplate', () => {
  const raw = [
    '## Что нового в v0.0.28',
    '- **Переводчик RU ↔ EN** прямо в [панели инструментов](https://github.com/ypBa4ev/BerryType)',
    '* Настройка `longPressDelayMs` для долгого нажатия',
    '1. Показ списка изменений при проверке обновлений',
    '---',
    'Full Changelog: https://github.com/ypBa4ev/BerryType/compare/v0.0.27...v0.0.28',
    'SHA-256: abcdef123456',
    '• Дубль',
    '• Дубль',
  ].join('\n');

  const notes = parseReleaseNotes(raw, 8);
  assert.deepEqual(notes, [
    'Переводчик RU ↔ EN прямо в панели инструментов',
    'Настройка longPressDelayMs для долгого нажатия',
    'Показ списка изменений при проверке обновлений',
    'Дубль',
  ]);
  assert.deepEqual(parseReleaseNotes(''), []);
  assert.equal(parseReleaseNotes('- One\n- Two\n- Three', 2).length, 2);
});
