import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TEXT_SHORTCUTS,
  normalizeShortcutTrigger,
  removeTextShortcut,
  resolveTextShortcut,
  sanitizeTextShortcuts,
  upsertTextShortcut,
} from './textShortcuts';

test('normalizeShortcutTrigger trims, lowercases, and strips whitespace', () => {
  assert.equal(normalizeShortcutTrigger('  Почт '), 'почт');
  assert.equal(normalizeShortcutTrigger('B R'), 'br');
  assert.equal(normalizeShortcutTrigger(''), '');
});

test('upsertTextShortcut adds new rules, updates duplicates cleanly, and validates input', () => {
  const invalidEmpty = upsertTextShortcut([], '   ', 'value');
  assert.ok(invalidEmpty.error);
  assert.equal(invalidEmpty.list.length, 0);

  const invalidRep = upsertTextShortcut([], 'тел', '  ');
  assert.ok(invalidRep.error);

  const added = upsertTextShortcut([], 'Почт', 'user@example.com');
  assert.equal(added.error, null);
  assert.equal(added.list.length, 1);
  assert.equal(added.list[0].trigger, 'почт');
  assert.equal(added.list[0].replacement, 'user@example.com');

  const updated = upsertTextShortcut(added.list, 'почт', 'new@example.com');
  assert.equal(updated.error, null);
  assert.equal(updated.list.length, 1);
  assert.equal(updated.list[0].replacement, 'new@example.com');

  const removed = removeTextShortcut(updated.list, updated.list[0].id);
  assert.equal(removed.length, 0);
});

test('resolveTextShortcut matches RU/EN triggers case-insensitively and preserves emails', () => {
  const emailMatch = resolveTextShortcut('Почт', DEFAULT_TEXT_SHORTCUTS);
  assert.ok(emailMatch);
  assert.equal(emailMatch.replacement, 'example@mail.ru');

  const phoneMatch = resolveTextShortcut('тел', DEFAULT_TEXT_SHORTCUTS);
  assert.ok(phoneMatch);
  assert.equal(phoneMatch.replacement, '+7 (999) 000-00-00');

  const enMatch = resolveTextShortcut('Br', DEFAULT_TEXT_SHORTCUTS);
  assert.ok(enMatch);
  assert.equal(enMatch.replacement, 'Best regards,');

  const capRu = resolveTextShortcut('прив', [
    { id: '1', trigger: 'прив', replacement: 'привет, как дела?' },
  ]);
  assert.equal(capRu?.replacement, 'привет, как дела?');
  const capRuUpper = resolveTextShortcut('Прив', [
    { id: '1', trigger: 'прив', replacement: 'привет, как дела?' },
  ]);
  assert.equal(capRuUpper?.replacement, 'Привет, как дела?');

  assert.equal(resolveTextShortcut('неизвестно', DEFAULT_TEXT_SHORTCUTS), null);
});

test('sanitizeTextShortcuts deduplicates triggers and skips broken entries', () => {
  const sanitized = sanitizeTextShortcuts([
    { id: 'a', trigger: ' Тел ', replacement: ' +7 900 ' },
    { id: 'b', trigger: 'тел', replacement: 'duplicate' },
    { id: 'c', trigger: '', replacement: 'empty trigger' },
    null,
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].trigger, 'тел');
  assert.equal(sanitized[0].replacement, '+7 900');
});
