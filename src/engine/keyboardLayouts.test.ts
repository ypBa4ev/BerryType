import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeKeyboardBodyHeightPx,
  computeKeyboardMetrics,
  getKeyboardRows,
} from './keyboardLayouts';

test('computeKeyboardBodyHeightPx scales deterministically with height, frets, and sub-bar', () => {
  const m100 = computeKeyboardMetrics(100);
  const m80 = computeKeyboardMetrics(80);
  const m130 = computeKeyboardMetrics(130);

  const h100WithAll = computeKeyboardBodyHeightPx(m100, true, true);
  const h100NoFret = computeKeyboardBodyHeightPx(m100, false, true);
  const h100NoSubBar = computeKeyboardBodyHeightPx(m100, true, false);

  assert.equal(h100WithAll - h100NoSubBar, 22);
  assert.ok(h100WithAll > h100NoFret);
  assert.ok(computeKeyboardBodyHeightPx(m80, true, true) < h100WithAll);
  assert.ok(computeKeyboardBodyHeightPx(m130, true, true) > h100WithAll);
});

test('getKeyboardRows provides popupChars for RU letters (е→ё, х→ъ), punctuation (, / .), and respects shift', () => {
  const ruLower = getKeyboardRows('ru', 'alpha', false, 'both').flat();
  const ruUpper = getKeyboardRows('ru', 'alpha', true, 'both').flat();

  const keyYe = ruLower.find((k) => k.id === 'е');
  const keyKha = ruLower.find((k) => k.id === 'х');
  const keyComma = ruLower.find((k) => k.id === 'comma');
  const keyPeriod = ruLower.find((k) => k.id === 'period');

  assert.deepEqual(keyYe?.popupChars, ['ё', '5']);
  assert.deepEqual(keyKha?.popupChars, ['ъ', '[', ']']);
  assert.ok(keyComma?.popupChars && keyComma.popupChars.includes('!') && keyComma.popupChars.includes('?'));
  assert.ok(keyPeriod?.popupChars && keyPeriod.popupChars.includes('!') && keyPeriod.popupChars.includes(','));

  const keyYeShift = ruUpper.find((k) => k.id === 'е');
  const keyKhaShift = ruUpper.find((k) => k.id === 'х');
  assert.deepEqual(keyYeShift?.popupChars, ['Ё', '5']);
  assert.deepEqual(keyKhaShift?.popupChars, ['Ъ', '[', ']']);
  assert.equal(keyKhaShift?.altChar, 'Ъ');

  const symRows = getKeyboardRows('ru', 'symbols', false, 'both').flat();
  const rubKey = symRows.find((k) => k.label === '₽');
  assert.ok(rubKey?.popupChars && rubKey.popupChars.includes('$') && rubKey.popupChars.includes('€'));
});

test('getKeyboardRows supports optional persistent number row (1..0) without duplicating in symbols', () => {
  const ruDefault = getKeyboardRows('ru', 'alpha', false, 'both', false);
  const ruWithNumbers = getKeyboardRows('ru', 'alpha', false, 'both', true);
  assert.equal(ruDefault.length, 4);
  assert.equal(ruWithNumbers.length, 5);
  assert.deepEqual(
    ruWithNumbers[0].map((k) => k.label),
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
  );
  assert.equal(ruWithNumbers[0].every((k) => k.isNumberRow), true);
  assert.equal(ruWithNumbers[1][0].label, 'й');
  assert.equal(ruWithNumbers[1][0].row, 1);
  assert.equal(ruWithNumbers[1][0].altChar, undefined);
  assert.equal(ruWithNumbers[1][0].popupChars, undefined);

  const ruWithNumbersYe = ruWithNumbers[1].find((k) => k.id === 'е');
  const ruWithNumbersKha = ruWithNumbers[1].find((k) => k.id === 'х');
  assert.equal(ruWithNumbersYe?.altChar, 'ё');
  assert.deepEqual(ruWithNumbersYe?.popupChars, ['ё']);
  assert.equal(ruWithNumbersKha?.altChar, 'ъ');
  assert.deepEqual(ruWithNumbersKha?.popupChars, ['ъ', '[', ']']);

  const ruWithNumbersShiftYe = getKeyboardRows('ru', 'alpha', true, 'both', true)[1].find((k) => k.id === 'е');
  assert.equal(ruWithNumbersShiftYe?.altChar, 'Ё');
  assert.deepEqual(ruWithNumbersShiftYe?.popupChars, ['Ё']);

  const enWithNumbersTop = getKeyboardRows('en', 'alpha', false, 'both', true)[1];
  const enQ = enWithNumbersTop.find((k) => k.id === 'q');
  const enE = enWithNumbersTop.find((k) => k.id === 'e');
  assert.equal(enQ?.altChar, undefined);
  assert.equal(enQ?.popupChars, undefined);
  assert.equal(enE?.altChar, undefined);
  assert.deepEqual(enE?.popupChars, ['é', 'è', 'ê', 'ë']);

  const symWithNumbersP1 = getKeyboardRows('en', 'symbols', false, 'both', true, 0);
  const symWithNumbersP2 = getKeyboardRows('en', 'symbols', false, 'both', true, 1);
  assert.equal(symWithNumbersP1.length, 5);
  assert.equal(symWithNumbersP2.length, 5);
  assert.equal(symWithNumbersP1[0].every((k) => k.isNumberRow), true);
  assert.equal(symWithNumbersP2[0].every((k) => k.isNumberRow), true);

  const m100 = computeKeyboardMetrics(100);
  const h4 = computeKeyboardBodyHeightPx(m100, true, true, false);
  const h5 = computeKeyboardBodyHeightPx(m100, true, true, true);
  assert.ok(h5 > h4);
});

test('getKeyboardRows provides two-page BlackBerry symbols menu matching screenshots 1 and 2', () => {
  const ruP1 = getKeyboardRows('ru', 'symbols', false, 'both', false, 0);
  const ruP2 = getKeyboardRows('ru', 'symbols', false, 'both', false, 1);
  assert.equal(ruP1.length, 4);
  assert.equal(ruP2.length, 4);

  assert.deepEqual(ruP1[0].map((k) => k.label), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  assert.deepEqual(ruP1[1].map((k) => k.label), ['=', '-', '+', '*', '/', ':', ';', "'", '"']);
  assert.deepEqual(ruP1[2].map((k) => k.label), ['1/2', '#', '(', ')', '?', '!', '@', '₽', '⌫']);
  assert.equal(ruP1[2][0].type, 'sym-page');

  assert.deepEqual(ruP2[0].map((k) => k.label), ['~', '`', '{', '}', '[', ']', '<', '>', '^', '%']);
  assert.deepEqual(ruP2[1].map((k) => k.label), ['_', '÷', '±', '·', '\\', '|', '&', '“', '”']);
  assert.deepEqual(ruP2[2].map((k) => k.label), ['2/2', '«', '»', '™', '¿', '¡', '¦', '₽', '⌫']);
  assert.equal(ruP2[2][0].type, 'sym-page');

  // With persistent number row enabled, symbols keeps 5 full rows with no empty gap
  const ruP1Num = getKeyboardRows('ru', 'symbols', false, 'both', true, 0);
  const ruP2Num = getKeyboardRows('ru', 'symbols', false, 'both', true, 1);
  assert.equal(ruP1Num.length, 5);
  assert.equal(ruP2Num.length, 5);
  assert.equal(ruP1Num[0].every((k) => k.isNumberRow), true);
  assert.ok(ruP1Num[1].some((k) => k.label === '№'));
  assert.ok(ruP1Num[1].some((k) => k.label === '—'));
  assert.ok(ruP1Num[1].some((k) => k.label === '€'));
  assert.deepEqual(ruP1Num[2].map((k) => k.label), ['=', '-', '+', '*', '/', ':', ';', "'", '"']);
  assert.deepEqual(ruP2Num[1].map((k) => k.label), ['~', '`', '{', '}', '[', ']', '<', '>', '^', '%']);

  // Unique IDs on every page
  for (const rows of [ruP1, ruP2, ruP1Num, ruP2Num]) {
    const ids = rows.flat().map((k) => k.id);
    assert.equal(new Set(ids).size, ids.length);
  }

  // EN uses $ on page 1 and € on page 2
  const enP1 = getKeyboardRows('en', 'symbols', false, 'both', false, 0);
  const enP2 = getKeyboardRows('en', 'symbols', false, 'both', false, 1);
  assert.ok(enP1[2].some((k) => k.label === '$'));
  assert.ok(enP2[2].some((k) => k.label === '€'));
});

test('compact landscape metrics shrink keyboard height while keeping text readable', () => {
  const portrait = computeKeyboardMetrics(100, false);
  const landscape = computeKeyboardMetrics(100, true);

  assert.equal(portrait.compactLandscape, false);
  assert.equal(landscape.compactLandscape, true);
  assert.ok(landscape.keyHeightPx < portrait.keyHeightPx);
  assert.ok(landscape.keyHeightPx >= 26);
  assert.ok(landscape.letterFontPx >= 12);
  assert.ok(landscape.toolbarHeightPx < portrait.toolbarHeightPx);
  assert.ok(landscape.stripHeightPx < portrait.stripHeightPx);

  const hPortrait = computeKeyboardBodyHeightPx(portrait, true, true, false);
  const hLandscape = computeKeyboardBodyHeightPx(landscape, true, true, false);
  assert.ok(hLandscape < hPortrait * 0.85, `Expected compact landscape (${hLandscape}) < 85% of portrait (${hPortrait})`);
});

test('splitKeyboardRow divides RU/EN alpha rows, number row, and spacebar ergonomically', async () => {
  const { splitKeyboardRow } = await import('./keyboardLayouts');

  const ruRows = getKeyboardRows('ru', 'alpha', false, 'both', true);
  const ruNum = splitKeyboardRow(ruRows[0]);
  assert.deepEqual(ruNum.left.map((k) => k.label), ['1', '2', '3', '4', '5']);
  assert.deepEqual(ruNum.right.map((k) => k.label), ['6', '7', '8', '9', '0']);

  const ruTop = splitKeyboardRow(ruRows[1]);
  assert.deepEqual(ruTop.left.map((k) => k.label), ['й', 'ц', 'у', 'к', 'е']);
  assert.deepEqual(ruTop.right.map((k) => k.label), ['н', 'г', 'ш', 'щ', 'з', 'х']);

  const ruHome = splitKeyboardRow(ruRows[2]);
  assert.deepEqual(ruHome.left.map((k) => k.label), ['ф', 'ы', 'в', 'а', 'п']);
  assert.deepEqual(ruHome.right.map((k) => k.label), ['р', 'о', 'л', 'д', 'ж', 'э']);

  const ruShift = splitKeyboardRow(ruRows[3]);
  assert.equal(ruShift.left.length, 5);
  assert.equal(ruShift.right.length, 6);
  assert.equal(ruShift.left[0].type, 'shift');
  assert.equal(ruShift.right[ruShift.right.length - 1].type, 'backspace');

  const ruBottom = splitKeyboardRow(ruRows[4]);
  assert.equal(ruBottom.left[ruBottom.left.length - 1].type, 'space');
  assert.equal(ruBottom.right[0].type, 'space');
  assert.notEqual(ruBottom.left[ruBottom.left.length - 1].id, ruBottom.right[0].id);

  const enRows = getKeyboardRows('en', 'alpha', false, 'both', false);
  const enTop = splitKeyboardRow(enRows[0]);
  assert.deepEqual(enTop.left.map((k) => k.label), ['q', 'w', 'e', 'r', 't']);
  assert.deepEqual(enTop.right.map((k) => k.label), ['y', 'u', 'i', 'o', 'p']);

  const enShift = splitKeyboardRow(enRows[2]);
  assert.deepEqual(enShift.left.slice(1).map((k) => k.label), ['z', 'x', 'c', 'v']);
  assert.deepEqual(enShift.right.slice(0, -1).map((k) => k.label), ['b', 'n', 'm']);
});

test('resolveFormFactorLayout handles landscape compact, split, T9 guard, and one-handed precedence', async () => {
  const { resolveFormFactorLayout, DEFAULT_KEYBOARD_SETTINGS } = await import('./keyboardSettings');

  // Auto compact in landscape, no split when splitLayoutMode='off'
  const r1 = resolveFormFactorLayout(DEFAULT_KEYBOARD_SETTINGS, { isLandscape: true, isWideScreen: true });
  assert.equal(r1.compactLandscape, true);
  assert.equal(r1.splitActive, false);

  // Forced off compact in landscape
  const r2 = resolveFormFactorLayout(
    { ...DEFAULT_KEYBOARD_SETTINGS, landscapeCompactMode: 'off' },
    { isLandscape: true, isWideScreen: true }
  );
  assert.equal(r2.compactLandscape, false);

  // Auto split activates on wide/landscape when one-handed is off
  const r3 = resolveFormFactorLayout(
    { ...DEFAULT_KEYBOARD_SETTINGS, splitLayoutMode: 'auto' },
    { isLandscape: true, isWideScreen: true }
  );
  assert.equal(r3.splitActive, true);
  assert.equal(r3.effectiveOneHandedMode, 'off');

  // Explicit one-handed wins over auto split
  const r4 = resolveFormFactorLayout(
    { ...DEFAULT_KEYBOARD_SETTINGS, splitLayoutMode: 'auto', oneHandedMode: 'right' },
    { isLandscape: true, isWideScreen: true }
  );
  assert.equal(r4.splitActive, false);
  assert.equal(r4.effectiveOneHandedMode, 'right');

  // Explicit split 'on' overrides one-handed and clamps gap
  const r5 = resolveFormFactorLayout(
    { ...DEFAULT_KEYBOARD_SETTINGS, splitLayoutMode: 'on', oneHandedMode: 'left', splitGapPx: 300 },
    { isLandscape: false, isWideScreen: false }
  );
  assert.equal(r5.splitActive, true);
  assert.equal(r5.effectiveOneHandedMode, 'off');
  assert.equal(r5.splitGapPx, 140);

  // T9 never splits even when splitLayoutMode='on'
  const r6 = resolveFormFactorLayout(
    { ...DEFAULT_KEYBOARD_SETTINGS, splitLayoutMode: 'on', keyboardLayoutMode: 't9' },
    { isLandscape: true, isWideScreen: true }
  );
  assert.equal(r6.splitActive, false);
});



