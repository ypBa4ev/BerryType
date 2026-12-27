import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  applyBackupToState,
  buildBackupFilename,
  buildBackupPayload,
  computeBackupDiff,
  parseAndValidateBackup,
  ruPlural,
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
      predictionMode: 'strip',
      customAccentHex: '#e11d48',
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
  assert.equal(payload.settings.predictionMode, 'strip');
  assert.equal(payload.settings.customAccentHex, '#E11D48');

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
      soundProfile: 'nokia',
      soundSpecialKeyTones: false,
      touchCalibrationEnabled: true,
      touchCalibrationAuto: false,
      touchOffsetX: -19,
      touchOffsetY: 3.3,
      touchCalibrationSamples: 42,
      flickChipFontSize: 200,
      keyFontSizePercent: 250,
      keySubLabelFontPercent: 30,
      keySubLabelMode: 'invalid',
      oneHandedMode: 'invalid',
      themeMode: 'amoled',
      monetSeed: 'obsidian',
      customAccentHex: '#0af',
    },
    learnedWords: ['Берри', '  берри  ', 'x', 'two words'],
    blockedWords: ['Очепятка', '  очепятка  ', 'x'],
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
  assert.equal(parsed.backup.settings.soundProfile, 'nokia');
  assert.equal(parsed.backup.settings.soundSpecialKeyTones, false);
  assert.equal(parsed.backup.settings.touchCalibrationEnabled, true);
  assert.equal(parsed.backup.settings.touchCalibrationAuto, false);
  assert.equal(parsed.backup.settings.touchOffsetX, -12);
  assert.equal(parsed.backup.settings.touchOffsetY, 3.5);
  assert.equal(parsed.backup.settings.touchCalibrationSamples, 42);
  assert.equal(parsed.backup.settings.flickChipFontSize, 26);
  assert.equal(parsed.backup.settings.keyFontSizePercent, 135);
  assert.equal(parsed.backup.settings.keySubLabelFontPercent, 70);
  assert.equal(parsed.backup.settings.keySubLabelMode, undefined);
  assert.equal(parsed.backup.settings.oneHandedMode, undefined);
  assert.equal(parsed.backup.settings.themeMode, 'amoled');
  assert.equal(parsed.backup.settings.monetSeed, 'obsidian');
  assert.equal(parsed.backup.settings.customAccentHex, '#00AAFF');
  assert.deepEqual(parsed.backup.learnedWords, ['берри']);
  assert.deepEqual(parsed.backup.blockedWords, ['очепятка']);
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

test('computeBackupDiff accurately previews merge additions, updates, replace removals, and Russian summary', () => {
  assert.equal(ruPlural(1, 'слово', 'слова', 'слов'), 'слово');
  assert.equal(ruPlural(2, 'слово', 'слова', 'слов'), 'слова');
  assert.equal(ruPlural(18, 'слово', 'слова', 'слов'), 'слов');
  assert.equal(ruPlural(21, 'шаблон', 'шаблона', 'шаблонов'), 'шаблон');
  assert.equal(ruPlural(3, 'шаблон', 'шаблона', 'шаблонов'), 'шаблона');
  assert.equal(ruPlural(2, 'сокращение', 'сокращения', 'сокращений'), 'сокращения');

  const current = makeBaseState();
  const parsed = parseAndValidateBackup(
    JSON.stringify({
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      appVersion: '0.0.29',
      exportedAt: '2026-12-23T10:00:00.000Z',
      settings: {
        themeMode: 'amoled',
        keyboardHeightPercent: 112,
      },
      learnedWords: ['привет', 'альфа', 'бета'],
      blockedWords: ['опечатка'],
      learnedBigrams: { привет: { алина: 5, мир: 3 } },
      externalDictionaries: [
        {
          id: 'ext-2',
          name: 'IT',
          lang: 'en',
          enabled: true,
          sourceType: 'custom',
          words: ['kotlin'],
        },
      ],
      textShortcuts: [
        { id: 'sc-1', trigger: 'почт', replacement: 'new@example.com' },
        { id: 'sc-2', trigger: 'адр', replacement: 'ул. Мира, 1' },
      ],
      quickPhrases: { ru: ['Скоро буду', 'На месте'], en: ['On my way'] },
      pinnedClipboard: ['Закреплённый шаблон 1', 'Шаблон 2', 'Шаблон 3'],
    })
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const mergeDiff = computeBackupDiff(current, parsed.backup, 'merge');
  assert.equal(mergeDiff.hasChanges, true);
  assert.equal(mergeDiff.changedSettingsCount, 2);
  const byKeyMerge = new Map(mergeDiff.metrics.map((m) => [m.key, m]));
  assert.equal(byKeyMerge.get('learnedWords')?.added, 2);
  assert.equal(byKeyMerge.get('learnedWords')?.removed, 0);
  assert.equal(byKeyMerge.get('learnedWords')?.result, 4);
  assert.equal(byKeyMerge.get('pinnedClipboard')?.added, 2);
  assert.equal(byKeyMerge.get('pinnedClipboard')?.result, 3);
  assert.equal(byKeyMerge.get('textShortcuts')?.added, 1);
  assert.equal(byKeyMerge.get('textShortcuts')?.updated, 1);
  assert.equal(byKeyMerge.get('bigrams')?.added, 1);
  assert.equal(byKeyMerge.get('bigrams')?.updated, 1);
  assert.equal(byKeyMerge.get('blockedWords')?.added, 1);
  assert.equal(byKeyMerge.get('quickPhrases')?.added, 1);
  assert.equal(byKeyMerge.get('externalDictionaries')?.added, 1);
  assert.equal(mergeDiff.shortSummary.includes('+2 слова'), true);
  assert.equal(mergeDiff.shortSummary.includes('+2 шаблона'), true);
  assert.equal(mergeDiff.shortSummary.includes('+1 сокращение'), true);
  assert.equal(mergeDiff.shortSummary.includes('2 настройки'), true);

  const replaceDiff = computeBackupDiff(current, parsed.backup, 'replace');
  const byKeyReplace = new Map(replaceDiff.metrics.map((m) => [m.key, m]));
  assert.equal(byKeyReplace.get('learnedWords')?.removed, 1);
  assert.equal(byKeyReplace.get('learnedWords')?.result, 3);
  assert.equal(byKeyReplace.get('externalDictionaries')?.removed, 1);
  assert.equal(byKeyReplace.get('externalDictionaries')?.result, 1);
  assert.equal(byKeyReplace.get('pinnedClipboard')?.removed, 0);

  // Self-export vs current state => zero changes
  const selfPayload = buildBackupPayload({ appVersion: '0.0.29', ...current });
  const selfDiff = computeBackupDiff(current, selfPayload, 'merge');
  assert.equal(selfDiff.hasChanges, false);
  assert.equal(selfDiff.shortSummary, 'Без изменений');
});
