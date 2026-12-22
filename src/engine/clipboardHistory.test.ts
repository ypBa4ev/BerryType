import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPinnedClipboardTemplate,
  clearUnpinnedClipboardEntries,
  expandClipboardTemplate,
  hasTemplateVariables,
  normalizeClipboardEntries,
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
