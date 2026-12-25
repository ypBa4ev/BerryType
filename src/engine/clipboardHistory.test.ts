import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUICK_PASTE_TTL_MS,
  addPinnedClipboardTemplate,
  buildMailtoUri,
  canShowQuickPasteInField,
  classifyQuickPasteKind,
  clearUnpinnedClipboardEntries,
  createQuickPasteClip,
  detectSensitiveClipboardKind,
  expandClipboardTemplate,
  extractEmailAddress,
  filterClipboardEntries,
  formatQuickPasteChipLabel,
  getQuickPasteRemainingMs,
  hasTemplateVariables,
  isLikelyCardNumber,
  isLikelyOtpCode,
  isLikelyUrlEntry,
  isMailtoUri,
  isQuickPasteFresh,
  isValidLuhn,
  normalizeClipboardEntries,
  normalizeClipboardTtlHours,
  pruneExpiredClipboardEntries,
  pushClipboardEntry,
  removeClipboardEntry,
  togglePinClipboardEntry,
} from './clipboardHistory';

test('normalizeClipboardEntries migrates legacy string arrays and places pinned entries first', () => {
  const migrated = normalizeClipboardEntries(['  первый  ', 'второй', 'первый', '']);
  assert.deepEqual(
    migrated.map((e) => ({ text: e.text, pinned: e.pinned })),
    [
      { text: 'первый', pinned: false },
      { text: 'второй', pinned: false },
    ]
  );

  const mixed = normalizeClipboardEntries([
    { text: 'обычный', pinned: false, updatedAt: 10 },
    { text: 'шаблон', pinned: true, updatedAt: 5 },
  ]);
  assert.deepEqual(
    mixed.map((e) => e.text),
    ['шаблон', 'обычный']
  );
});

test('pushClipboardEntry preserves pinned templates and caps only unpinned items', () => {
  let list = addPinnedClipboardTemplate([], 'Постоянный адрес', 100);
  for (let i = 1; i <= 18; i += 1) {
    list = pushClipboardEntry(list, `Запись ${i}`, 15, 200 + i);
  }

  const pinned = list.filter((e) => e.pinned);
  const unpinned = list.filter((e) => !e.pinned);
  assert.equal(pinned.length, 1);
  assert.equal(pinned[0].text, 'Постоянный адрес');
  assert.equal(unpinned.length, 15);
  assert.equal(unpinned[0].text, 'Запись 18');

  // Re-copying a pinned template keeps it pinned without creating a duplicate unpinned row
  list = pushClipboardEntry(list, 'Постоянный адрес', 15, 500);
  assert.equal(list.filter((e) => e.text === 'Постоянный адрес').length, 1);
  assert.equal(list.find((e) => e.text === 'Постоянный адрес')?.pinned, true);
});

test('togglePinClipboardEntry, removeClipboardEntry, and clearUnpinnedClipboardEntries work deterministically', () => {
  let list = pushClipboardEntry([], 'Привет');
  list = pushClipboardEntry(list, 'Шаблон письма');
  list = togglePinClipboardEntry(list, 'Привет');
  assert.equal(list[0].text, 'Привет');
  assert.equal(list[0].pinned, true);

  list = clearUnpinnedClipboardEntries(list);
  assert.deepEqual(
    list.map((e) => e.text),
    ['Привет']
  );

  list = togglePinClipboardEntry(list, 'Привет');
  assert.equal(list[0].pinned, false);

  list = removeClipboardEntry(list, 'Привет');
  assert.equal(list.length, 0);
});

test('hasTemplateVariables and expandClipboardTemplate expand date/time/datetime/year/weekday', () => {
  const fixed = new Date(2026, 11, 22, 9, 5, 0); // Tuesday, 22.12.2026 09:05
  assert.equal(hasTemplateVariables('Отчёт от {date} в {time}'), true);
  assert.equal(hasTemplateVariables('Обычный текст'), false);
  assert.equal(hasTemplateVariables('const x = {foo}'), false);

  assert.equal(
    expandClipboardTemplate(
      'Отчёт {date} ({weekday}), {time} | {DATETIME} | © {year}',
      fixed,
      'ru'
    ),
    'Отчёт 22.12.2026 (вт), 09:05 | 22.12.2026 09:05 | © 2026'
  );
  assert.equal(
    expandClipboardTemplate('Log {weekday} {date}', fixed, 'en'),
    'Log Tue 22.12.2026'
  );
  assert.equal(
    expandClipboardTemplate('Literal {unknown} text', fixed, 'ru'),
    'Literal {unknown} text'
  );
});

test('pruneExpiredClipboardEntries removes expired unpinned items and keeps pinned templates', () => {
  const now = 100 * 3_600_000;
  const entries = [
    { text: 'Старый шаблон', pinned: true, updatedAt: now - 500 * 3_600_000 },
    { text: 'Свежая запись', pinned: false, updatedAt: now - 30 * 60_000 },
    { text: 'Через 2 часа', pinned: false, updatedAt: now - 2 * 3_600_000 },
    { text: 'Через 30 часов', pinned: false, updatedAt: now - 30 * 3_600_000 },
  ];

  assert.equal(normalizeClipboardTtlHours(1), 1);
  assert.equal(normalizeClipboardTtlHours(0), 0);
  assert.equal(normalizeClipboardTtlHours(999), 24);
  assert.equal(normalizeClipboardTtlHours('invalid'), 24);

  const after1h = pruneExpiredClipboardEntries(entries, 1, now);
  assert.deepEqual(
    after1h.map((e) => e.text),
    ['Старый шаблон', 'Свежая запись']
  );

  const after24h = pruneExpiredClipboardEntries(entries, 24, now);
  assert.deepEqual(
    after24h.map((e) => e.text),
    ['Старый шаблон', 'Свежая запись', 'Через 2 часа']
  );

  const disabled = pruneExpiredClipboardEntries(entries, 0, now);
  assert.equal(disabled.length, 4);
});

test('sensitive clipboard filter blocks obvious OTP codes and Luhn-valid card numbers without false positives', () => {
  assert.equal(isValidLuhn('4242424242424242'), true);
  assert.equal(isValidLuhn('4242424242424243'), false);

  assert.equal(isLikelyCardNumber('4242 4242 4242 4242'), true);
  assert.equal(isLikelyCardNumber('4532-0151-1283-0366'), true);
  assert.equal(isLikelyCardNumber('Карта: 4242 4242 4242 4242'), true);
  assert.equal(isLikelyCardNumber('4242 4242 4242 4243'), false);
  assert.equal(isLikelyCardNumber('+7 999 123-45-67'), false);

  assert.equal(isLikelyOtpCode('482910'), true);
  assert.equal(isLikelyOtpCode('0394'), true);
  assert.equal(isLikelyOtpCode('482 910'), true);
  assert.equal(isLikelyOtpCode('482-910'), true);
  assert.equal(isLikelyOtpCode('Код подтверждения: 482910'), true);
  assert.equal(isLikelyOtpCode('Никому не сообщайте код 7391'), true);
  assert.equal(isLikelyOtpCode('Your verification code is 582-910'), true);

  // Safe non-sensitive texts must pass
  assert.equal(isLikelyOtpCode('2026'), false);
  assert.equal(isLikelyOtpCode('Отчёт за 2026 год'), false);
  assert.equal(isLikelyOtpCode('Привет, буду в 14:30'), false);
  assert.equal(isLikelyOtpCode('Итого 15000 руб'), false);
  assert.equal(isLikelyOtpCode('+7 999 123-45-67'), false);

  assert.equal(detectSensitiveClipboardKind('4242 4242 4242 4242'), 'card');
  assert.equal(detectSensitiveClipboardKind('Код: 914205'), 'otp');
  assert.equal(detectSensitiveClipboardKind('ул. Ленина, д. 12'), null);
});

test('quick-paste chip helpers validate freshness, format compact labels, and enforce field policy', () => {
  const baseNow = 1_700_000_000_000;
  assert.equal(isQuickPasteFresh(baseNow, baseNow), true);
  assert.equal(isQuickPasteFresh(baseNow, baseNow + QUICK_PASTE_TTL_MS - 1_000), true);
  assert.equal(isQuickPasteFresh(baseNow, baseNow + QUICK_PASTE_TTL_MS), false);
  assert.equal(isQuickPasteFresh(baseNow + 60_000, baseNow), false);
  assert.equal(isQuickPasteFresh(0, baseNow), false);
  assert.equal(getQuickPasteRemainingMs(baseNow, baseNow + 15_000), 45_000);
  assert.equal(getQuickPasteRemainingMs(baseNow, baseNow + 70_000), 0);

  assert.equal(classifyQuickPasteKind('482910'), 'otp');
  assert.equal(classifyQuickPasteKind('4242 4242 4242 4242'), 'card');
  assert.equal(classifyQuickPasteKind('https://www.github.com/ypBa4ev/BerryType'), 'url');
  assert.equal(classifyQuickPasteKind('ул. Ленина,\nд. 12, кв. 4'), 'text');

  assert.equal(formatQuickPasteChipLabel('Код подтверждения: 482910'), 'Код: 482910');
  assert.equal(formatQuickPasteChipLabel('482 910'), 'Код: 482 910');
  assert.equal(formatQuickPasteChipLabel('4242 4242 4242 4242'), 'Вставить •••• 4242');
  assert.equal(
    formatQuickPasteChipLabel('https://www.github.com/ypBa4ev/BerryType', 'url', 18),
    'Вставить github.com/ypBa4ev…'
  );
  assert.equal(
    formatQuickPasteChipLabel('ул. Ленина,\n   д. 12,   кв. 4', 'text', 18),
    'Вставить ул. Ленина, д. 12,…'
  );
  assert.equal(createQuickPasteClip('   '), null);
  assert.equal(createQuickPasteClip('a'.repeat(2_001)), null);
  assert.equal(createQuickPasteClip('482910', baseNow)?.kind, 'otp');

  assert.equal(canShowQuickPasteInField({ fieldKind: 'password', isIncognito: false, clipKind: 'otp' }), false);
  assert.equal(canShowQuickPasteInField({ fieldKind: 'standard', isIncognito: true, clipKind: 'text' }), false);
  assert.equal(canShowQuickPasteInField({ fieldKind: 'otp', isIncognito: false, clipKind: 'otp' }), true);
  assert.equal(canShowQuickPasteInField({ fieldKind: 'otp', isIncognito: false, clipKind: 'url' }), false);
  assert.equal(canShowQuickPasteInField({ fieldKind: 'standard', isIncognito: false, clipKind: 'card' }), true);
});

test('mailto helpers and clipboard search/filter work across pinned, email, and URL entries', () => {
  assert.equal(isMailtoUri('mailto:alice@example.com'), true);
  assert.equal(isMailtoUri('MAILTO:team%40berrytype.dev?subject=Hi'), true);
  assert.equal(isMailtoUri('mailto:not-an-email'), false);
  assert.equal(isMailtoUri('alice@example.com'), false);

  assert.equal(extractEmailAddress('alice@example.com'), 'alice@example.com');
  assert.equal(extractEmailAddress('mailto:team@berrytype.dev?subject=Hi'), 'team@berrytype.dev');
  assert.equal(extractEmailAddress('MAILTO:user%40domain.ru#top'), 'user@domain.ru');
  assert.equal(extractEmailAddress('Обычный текст'), null);

  assert.equal(buildMailtoUri('alice@example.com'), 'mailto:alice@example.com');
  assert.equal(buildMailtoUri('mailto:team@berrytype.dev?subject=Hi'), 'mailto:team@berrytype.dev?subject=Hi');
  assert.equal(buildMailtoUri('hello'), null);

  assert.equal(isLikelyUrlEntry('https://github.com/ypBa4ev/BerryType'), true);
  assert.equal(isLikelyUrlEntry('www.example.com'), true);
  assert.equal(isLikelyUrlEntry('https://example.com текст'), false);

  const sample = [
    { text: 'Отчёт от {date}', pinned: true, updatedAt: 10 },
    { text: 'mailto:support@berrytype.dev?subject=Help', pinned: true, updatedAt: 9 },
    { text: 'alina@berrytype.dev', pinned: false, updatedAt: 8 },
    { text: 'https://github.com/ypBa4ev/BerryType', pinned: false, updatedAt: 7 },
    { text: 'ул. Ленина, д. 12', pinned: false, updatedAt: 6 },
  ];

  assert.deepEqual(
    filterClipboardEntries(sample, '', 'pinned').map((e) => e.text),
    ['Отчёт от {date}', 'mailto:support@berrytype.dev?subject=Help']
  );
  assert.deepEqual(
    filterClipboardEntries(sample, '', 'email').map((e) => e.text),
    ['mailto:support@berrytype.dev?subject=Help', 'alina@berrytype.dev']
  );
  assert.deepEqual(
    filterClipboardEntries(sample, '', 'url').map((e) => e.text),
    ['https://github.com/ypBa4ev/BerryType']
  );
  assert.deepEqual(
    filterClipboardEntries(sample, 'BERRYTYPE', 'all').map((e) => e.text),
    [
      'mailto:support@berrytype.dev?subject=Help',
      'alina@berrytype.dev',
      'https://github.com/ypBa4ev/BerryType',
    ]
  );
  assert.deepEqual(
    filterClipboardEntries(sample, 'почта', 'all').map((e) => e.text),
    ['mailto:support@berrytype.dev?subject=Help', 'alina@berrytype.dev']
  );
  assert.deepEqual(
    filterClipboardEntries(sample, 'ссылка', 'all').map((e) => e.text),
    ['https://github.com/ypBa4ev/BerryType']
  );
});


