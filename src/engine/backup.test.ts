import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  applyBackupToState,
  buildBackupFilename,
  buildBackupPayload,
  parseAndValidateBackup,
  serializeBackup,
  type BackupApplyState,
} from './backup';
import { DEFAULT_KEYBOARD_SETTINGS } from './keyboardSettings';

function makeBaseState(): BackupApplyState {
  return {
    settings: { ...DEFAULT_KEYBOARD_SETTINGS },
    physicalEmulation: true,
    keyboardHeight: 100,
    langSwitchMode: 'both',
    soundEnabled: true,
    themeMode: 'light',
    monetSeed: 'sage',
    lang: 'ru',
    aiEnabled: true,
    aiTone: 'casual',
    learnedWords: ['привет', 'старое'],
    learnedBigrams: { привет: { алина: 2 } },
    externalDictionaries: [
      {
        id: 'ext-1',
        name: 'Дизайн',
        lang: 'ru',
        enabled: true,
        sourceType: 'custom',
        words: ['макет', 'типографика'],
        updatedAt: 1000,
      },
    ],
    textShortcuts: [
      { id: 'sc-1', trigger: 'почт', replacement: 'old@example.com' },
    ],
    quickPhrases: {
      ru: ['Скоро буду'],
      en: ['On my way'],
    },
    clipboardItems: [
      { text: 'Закреплённый шаблон 1', pinned: true, updatedAt: 100 },
      { text: 'Временный код 123456', pinned: false, updatedAt: 200 },
    ],
  };
}

test('buildBackupPayload excludes unpinned clipboard items and secrets', () => {
  const state = makeBaseState();
  const payload = buildBackupPayload({
    appVersion: '0.0.26',
    ...state,
    settings: {
      ...state.settings,
      glideTypingEnabled: false,
      flickChipOutlined: true,
      flickChipFontSize: 16,
      keyFontSizePercent: 115,
      keySubLabelFontPercent: 90,
      keySubLabelMode: 'primary',
      keyFontBold: true,
    },
    now: new Date('2026-12-20T09:58:00.000Z'),
  });

  assert.equal(payload.format, BACKUP_FORMAT);
  assert.equal(payload.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.deepEqual(payload.pinnedClipboard, ['Закреплённый шаблон 1']);
  assert.equal('geminiApiKey' in payload.settings, false);
  assert.equal(payload.settings.glideTypingEnabled, false);
  assert.equal(payload.settings.flickChipOutlined, true);
  assert.equal(payload.settings.flickChipFontSize, 16);
  assert.equal(payload.settings.keyFontSizePercent, 115);
  assert.equal(payload.settings.keySubLabelFontPercent, 90);
  assert.equal(payload.settings.keySubLabelMode, 'primary');
  assert.equal(payload.settings.keyFontBold, true);

  const json = serializeBackup(payload);
  assert.equal(json.includes('Временный код 123456'), false);
  assert.equal(json.includes('geminiApiKey'), false);

  const parsed = parseAndValidateBackup(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.counts.learnedWordsCount, 2);
    assert.equal(parsed.counts.bigramsCount, 1);
    assert.equal(parsed.counts.pinnedClipboardCount, 1);
    assert.equal(parsed.counts.textShortcutsCount, 1);
    assert.equal(parsed.counts.externalDictionariesCount, 1);
    assert.equal(parsed.counts.quickPhrasesCount, 2);
  }
  assert.equal(
    buildBackupFilename('0.0.26', new Date('2026-12-20T09:58:00.000Z')),
    'berrytype-backup-v0.0.26-2026-12-20.json'
  );
});

test('parseAndValidateBackup rejects malformed, foreign, and unsupported schema JSON', () => {
  assert.equal(parseAndValidateBackup('').ok, false);
  assert.equal(parseAndValidateBackup('{not json').ok, false);
  assert.equal(parseAndValidateBackup('[]').ok, false);
  assert.equal(
    parseAndValidateBackup(JSON.stringify({ format: 'other-app', schemaVersion: 1 })).ok,
    false
  );
  assert.equal(
    parseAndValidateBackup(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 99 })).ok,
    false
  );
});

test('parseAndValidateBackup clamps invalid values and strips secret keys', () => {
  const raw = JSON.stringify({
    format: BACKUP_FORMAT,
    schemaVersion: 1,
    settings: {
      geminiApiKey: 'AIza-secret-should-be-dropped',
      keyboardHeightPercent: 999,
      soundVolume: -5,
      flickChipFontSize: 200,
      keyFontSizePercent: 250,
      keySubLabelFontPercent: 30,
      keySubLabelMode: 'invalid',
      oneHandedMode: 'invalid',
      themeMode: 'amoled',
      monetSeed: 'obsidian',
    },
    learnedWords: ['Берри', '  берри  ', 'x', 'two words'],
    learnedBigrams: {
      привет: { мир: 5, bad: -1, zero: 0 },
    },
    textShortcuts: [{ id: '1', trigger: '  Тел ', replacement: '+7 999 000-00-00' }],
    pinnedClipboard: ['Шаблон А', 'Шаблон А', ''],
  });
  const parsed = parseAndValidateBackup(raw);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal('geminiApiKey' in parsed.backup.settings, false);
  assert.equal(parsed.backup.settings.keyboardHeightPercent, 130);
  assert.equal(parsed.backup.settings.soundVolume, 1);
  assert.equal(parsed.backup.settings.flickChipFontSize, 26);
  assert.equal(parsed.backup.settings.keyFontSizePercent, 135);
  assert.equal(parsed.backup.settings.keySubLabelFontPercent, 70);
  assert.equal(parsed.backup.settings.keySubLabelMode, undefined);
  assert.equal(parsed.backup.settings.oneHandedMode, undefined);
  assert.equal(parsed.backup.settings.themeMode, 'amoled');
  assert.equal(parsed.backup.settings.monetSeed, 'obsidian');
  assert.deepEqual(parsed.backup.learnedWords, ['берри']);
  assert.deepEqual(parsed.backup.learnedBigrams, { привет: { мир: 5 } });
  assert.equal(parsed.backup.textShortcuts.length, 1);
  assert.equal(parsed.backup.textShortcuts[0].trigger, 'тел');
  assert.deepEqual(parsed.backup.pinnedClipboard, ['Шаблон А']);
});

test('applyBackupToState supports both merge and replace modes while preserving unpinned clipboard', () => {
  const current = makeBaseState();
  const parsed = parseAndValidateBackup(
    JSON.stringify({
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      settings: {
        themeMode: 'amoled',
        hapticFeedbackEnabled: false,
        keyboardHeightPercent: 112,
      },
      learnedWords: ['новое', 'привет'],
      learnedBigrams: { привет: { алина: 5, мир: 3 } },
      externalDictionaries: [
        {
          id: 'ext-2',
          name: 'IT',
          lang: 'en',
          enabled: true,
          sourceType: 'custom',
          words: ['kotlin', 'compose'],
        },
      ],
      textShortcuts: [
        { id: 'sc-2', trigger: 'почт', replacement: 'new@example.com' },
        { id: 'sc-3', trigger: 'адр', replacement: 'ул. Мира, 1' },
      ],
      quickPhrases: { ru: ['Ок, спасибо!'], en: ['Thanks!'] },
      pinnedClipboard: ['Шаблон с нового телефона'],
    })
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const merged = applyBackupToState(current, parsed.backup, 'merge');
  assert.equal(merged.themeMode, 'amoled');
  assert.equal(merged.keyboardHeight, 112);
  assert.equal(merged.settings.hapticFeedbackEnabled, false);
  assert.deepEqual(merged.learnedWords, ['новое', 'привет', 'старое']);
  assert.deepEqual(merged.learnedBigrams.привет, { алина: 5, мир: 3 });
  assert.equal(merged.externalDictionaries.length, 2);
  assert.equal(merged.textShortcuts.length, 2);
  assert.equal(
    merged.textShortcuts.find((s) => s.trigger === 'почт')?.replacement,
    'new@example.com'
  );
  assert.deepEqual(merged.quickPhrases.ru, ['Скоро буду', 'Ок, спасибо!']);
  assert.deepEqual(
    merged.clipboardItems.filter((c) => c.pinned).map((c) => c.text),
    ['Закреплённый шаблон 1', 'Шаблон с нового телефона']
  );
  assert.deepEqual(
    merged.clipboardItems.filter((c) => !c.pinned).map((c) => c.text),
    ['Временный код 123456']
  );

  const replaced = applyBackupToState(current, parsed.backup, 'replace');
  assert.deepEqual(replaced.learnedWords, ['новое', 'привет']);
  assert.equal(replaced.externalDictionaries.length, 1);
  assert.deepEqual(
    replaced.clipboardItems.filter((c) => c.pinned).map((c) => c.text),
    ['Шаблон с нового телефона']
  );
  assert.deepEqual(
    replaced.clipboardItems.filter((c) => !c.pinned).map((c) => c.text),
    ['Временный код 123456']
  );
});
