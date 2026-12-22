export type LanguageCode = 'ru' | 'en';
export type KeyboardLayer = 'alpha' | 'symbols';
export type LangSwitchMode = 'button' | 'swipe' | 'both';
export type EnterActionType =
  | 'enter'
  | 'search'
  | 'send'
  | 'go'
  | 'next'
  | 'previous'
  | 'done';

export interface EnterActionMeta {
  action: EnterActionType;
  ariaLabel: string;
  shortLabel: string;
  isActionAccent: boolean;
}

export function resolveEnterActionMeta(
  action: EnterActionType,
  lang: LanguageCode = 'ru'
): EnterActionMeta {
  const isRu = lang === 'ru';
  switch (action) {
    case 'search':
      return {
        action,
        ariaLabel: isRu ? 'Поиск' : 'Search',
        shortLabel: isRu ? 'Поиск' : 'Search',
        isActionAccent: true,
      };
    case 'send':
      return {
        action,
        ariaLabel: isRu ? 'Отправить' : 'Send',
        shortLabel: isRu ? 'Отпр.' : 'Send',
        isActionAccent: true,
      };
    case 'go':
      return {
        action,
        ariaLabel: isRu ? 'Перейти' : 'Go',
        shortLabel: isRu ? 'Перейти' : 'Go',
        isActionAccent: true,
      };
    case 'next':
      return {
        action,
        ariaLabel: isRu ? 'Далее' : 'Next',
        shortLabel: isRu ? 'Далее' : 'Next',
        isActionAccent: true,
      };
    case 'previous':
      return {
        action,
        ariaLabel: isRu ? 'Назад' : 'Previous',
        shortLabel: isRu ? 'Назад' : 'Prev',
        isActionAccent: true,
      };
    case 'done':
      return {
        action,
        ariaLabel: isRu ? 'Готово' : 'Done',
        shortLabel: isRu ? 'Готово' : 'Done',
        isActionAccent: true,
      };
    case 'enter':
    default:
      return {
        action: 'enter',
        ariaLabel: isRu ? 'Перенос строки' : 'New line',
        shortLabel: '↵',
        isActionAccent: false,
      };
  }
}

export function resolveEnterActionFromInputContext(opts: {
  enterKeyHint?: string;
  inputType?: string;
  isMultiline?: boolean;
}): EnterActionType {
  const hint = opts.enterKeyHint?.toLowerCase();
  if (
    hint === 'search' ||
    hint === 'send' ||
    hint === 'go' ||
    hint === 'next' ||
    hint === 'previous' ||
    hint === 'done' ||
    hint === 'enter'
  ) {
    return hint;
  }
  const type = opts.inputType?.toLowerCase();
  if (type === 'search') return 'search';
  if (type === 'url') return 'go';
  if (opts.isMultiline) return 'enter';
  return 'enter';
}

export type KeyType =
  | 'char'
  | 'shift'
  | 'backspace'
  | 'layer'
  | 'sym-page'
  | 'globe'
  | 'space'
  | 'enter';

export interface KeyDef {
  id: string;
  label: string;
  altChar?: string;
  popupChars?: string[];
  row: number;
  col: number;
  widthWeight?: number;
  type: KeyType;
  isNumberRow?: boolean;
}

interface RawKeySpec {
  ch: string;
  alt?: string;
  popup?: string[];
}

const RU_ALPHA_ROWS: Array<Array<RawKeySpec>> = [
  [
    { ch: 'й', alt: '1', popup: ['1'] },
    { ch: 'ц', alt: '2', popup: ['2'] },
    { ch: 'у', alt: '3', popup: ['3'] },
    { ch: 'к', alt: '4', popup: ['4'] },
    { ch: 'е', alt: '5', popup: ['ё', '5'] },
    { ch: 'н', alt: '6', popup: ['6'] },
    { ch: 'г', alt: '7', popup: ['7'] },
    { ch: 'ш', alt: '8', popup: ['8'] },
    { ch: 'щ', alt: '9', popup: ['9'] },
    { ch: 'з', alt: '0', popup: ['0'] },
    { ch: 'х', alt: 'ъ', popup: ['ъ', '[', ']'] },
  ],
  [
    { ch: 'ф', alt: '@', popup: ['@'] },
    { ch: 'ы', alt: '#', popup: ['#', '№'] },
    { ch: 'в', alt: '₽', popup: ['₽', '$', '€', '£'] },
    { ch: 'а', alt: '%', popup: ['%', '‰'] },
    { ch: 'п', alt: '&', popup: ['&', '§'] },
    { ch: 'р', alt: '-', popup: ['-', '—', '–', '_'] },
    { ch: 'о', alt: '+', popup: ['+', '±'] },
    { ch: 'л', alt: '(', popup: ['(', '[', '{', '<'] },
    { ch: 'д', alt: ')', popup: [')', ']', '}', '>'] },
    { ch: 'ж', alt: 'ё', popup: ['ё', ';', ':'] },
    { ch: 'э', alt: '"', popup: ['"', "'", '«', '»'] },
  ],
  [
    { ch: 'я', alt: '*', popup: ['*', '•'] },
    { ch: 'ч', alt: ':', popup: [':'] },
    { ch: 'с', alt: ';', popup: [';'] },
    { ch: 'м', alt: '!', popup: ['!', '¡'] },
    { ch: 'и', alt: '?', popup: ['?', '¿'] },
    { ch: 'т', alt: '/', popup: ['/', '\\', '|'] },
    { ch: 'ь', alt: ',', popup: ['ъ', ','] },
    { ch: 'б', alt: '.', popup: ['.', '…'] },
    { ch: 'ю', alt: '—', popup: ['—', '–', '-', '…'] },
  ],
];

const EN_ALPHA_ROWS: Array<Array<RawKeySpec>> = [
  [
    { ch: 'q', alt: '1', popup: ['1'] },
    { ch: 'w', alt: '2', popup: ['2'] },
    { ch: 'e', alt: '3', popup: ['3', 'é', 'è', 'ê', 'ë'] },
    { ch: 'r', alt: '4', popup: ['4'] },
    { ch: 't', alt: '5', popup: ['5'] },
    { ch: 'y', alt: '6', popup: ['6', 'ÿ'] },
    { ch: 'u', alt: '7', popup: ['7', 'ú', 'ù', 'û', 'ü'] },
    { ch: 'i', alt: '8', popup: ['8', 'í', 'ì', 'î', 'ï'] },
    { ch: 'o', alt: '9', popup: ['9', 'ó', 'ò', 'ô', 'ö', 'ø'] },
    { ch: 'p', alt: '0', popup: ['0'] },
  ],
  [
    { ch: 'a', alt: '@', popup: ['@', 'á', 'à', 'â', 'ä', 'æ'] },
    { ch: 's', alt: '#', popup: ['#', 'ß', '§'] },
    { ch: 'd', alt: '$', popup: ['$', '₽', '€', '£'] },
    { ch: 'f', alt: '%', popup: ['%', '‰'] },
    { ch: 'g', alt: '&', popup: ['&'] },
    { ch: 'h', alt: '-', popup: ['-', '—', '–', '_'] },
    { ch: 'j', alt: '+', popup: ['+', '±'] },
    { ch: 'k', alt: '(', popup: ['(', '[', '{', '<'] },
    { ch: 'l', alt: ')', popup: [')', ']', '}', '>'] },
  ],
  [
    { ch: 'z', alt: '*', popup: ['*', '•'] },
    { ch: 'x', alt: '"', popup: ['"', '«', '»'] },
    { ch: 'c', alt: "'", popup: ["'", 'ç', '`'] },
    { ch: 'v', alt: ':', popup: [':'] },
    { ch: 'b', alt: ';', popup: [';'] },
    { ch: 'n', alt: '!', popup: ['!', 'ñ'] },
    { ch: 'm', alt: '?', popup: ['?', '¿'] },
  ],
];

const SYMBOLS_NUMBER_ROW: Array<RawKeySpec> = [
  { ch: '1', popup: ['¹', '½', '⅓', '¼'] },
  { ch: '2', popup: ['²', '⅔'] },
  { ch: '3', popup: ['³', '¾'] },
  { ch: '4', popup: ['⁴'] },
  { ch: '5', popup: ['⁵'] },
  { ch: '6', popup: ['⁶'] },
  { ch: '7', popup: ['⁷'] },
  { ch: '8', popup: ['⁸'] },
  { ch: '9', popup: ['⁹'] },
  { ch: '0', popup: ['°', '∅'] },
];

const SYMBOLS_EXTRA_ROW_RU: Array<RawKeySpec> = [
  { ch: '—', popup: ['–', '-', '―', '…'] },
  { ch: '_', popup: ['-', '–', '—'] },
  { ch: '%', popup: ['‰', '‱'] },
  { ch: '&', popup: ['§', '¶', '№'] },
  { ch: '№', popup: ['§', '¶'] },
  { ch: '$', popup: ['₽', '€', '£', '¥', '₿'] },
  { ch: '€', popup: ['₽', '$', '£', '¥', '₿'] },
  { ch: '£', popup: ['₽', '$', '€', '¥', '₿'] },
  { ch: '°', popup: ['℃', '℉', '′', '″'] },
  { ch: '…', popup: ['·', '•', ':'] },
];

const SYMBOLS_EXTRA_ROW_EN: Array<RawKeySpec> = [
  { ch: '—', popup: ['–', '-', '―', '…'] },
  { ch: '_', popup: ['-', '–', '—'] },
  { ch: '%', popup: ['‰', '‱'] },
  { ch: '&', popup: ['§', '¶'] },
  { ch: '€', popup: ['$', '£', '¥', '₽', '₿'] },
  { ch: '£', popup: ['$', '€', '¥', '₽', '₿'] },
  { ch: '¥', popup: ['$', '€', '£', '₽', '₿'] },
  { ch: '₽', popup: ['$', '€', '£', '¥', '₿'] },
  { ch: '°', popup: ['℃', '℉', '′', '″'] },
  { ch: '…', popup: ['·', '•', ':'] },
];

function buildSymbolsPage1Rows(lang: LanguageCode): Array<Array<RawKeySpec>> {
  const isRu = lang === 'ru';
  return [
    [
      { ch: '=', popup: ['≈', '≠', '≤', '≥', '∞'] },
      { ch: '-', popup: ['—', '–', '•', '_'] },
      { ch: '+', popup: ['±', '×', '÷'] },
      { ch: '*', popup: ['•', '×', '÷'] },
      { ch: '/', popup: ['\\', '|', '÷'] },
      { ch: ':', popup: ['…', '∷'] },
      { ch: ';', popup: ['⋮'] },
      { ch: "'", popup: ['`', '‘', '’', '′'] },
      { ch: '"', popup: ['«', '»', '„', '“', '”'] },
    ],
    [
      { ch: '#', popup: ['№', '§', '¶'] },
      { ch: '(', popup: ['[', '{', '<', '«'] },
      { ch: ')', popup: [']', '}', '>', '»'] },
      { ch: '?', popup: ['¿', '⁉'] },
      { ch: '!', popup: ['¡', '‼', '⁉'] },
      { ch: '@', popup: ['©', '®', '™'] },
      isRu
        ? { ch: '₽', popup: ['$', '€', '£', '¥', '₿'] }
        : { ch: '$', popup: ['₽', '€', '£', '¥', '₿'] },
    ],
  ];
}

function buildSymbolsPage2Rows(lang: LanguageCode): Array<Array<RawKeySpec>> {
  const isRu = lang === 'ru';
  return [
    [
      { ch: '~', popup: ['≈', '∼'] },
      { ch: '`', popup: ['‘', '’', "'"] },
      { ch: '{', popup: ['(', '[', '<'] },
      { ch: '}', popup: [')', ']', '>'] },
      { ch: '[', popup: ['(', '{', '<'] },
      { ch: ']', popup: [')', '}', '>'] },
      { ch: '<', popup: ['≤', '«', '{'] },
      { ch: '>', popup: ['≥', '»', '}'] },
      { ch: '^', popup: ['↑', '↓', '←', '→'] },
      { ch: '%', popup: ['‰', '‱'] },
    ],
    [
      { ch: '_', popup: ['-', '–', '—'] },
      { ch: '÷', popup: ['×', '/'] },
      { ch: '±', popup: ['+', '-', '≈', '≠'] },
      { ch: '·', popup: ['•', '∙', '°', '…'] },
      { ch: '\\', popup: ['/', '|'] },
      { ch: '|', popup: ['¦', '\\', '/'] },
      { ch: '&', popup: ['§', '¶', '№'] },
      { ch: '“', popup: ['«', '„', '"'] },
      { ch: '”', popup: ['»', '″', '"'] },
    ],
    [
      { ch: '«', popup: ['“', '„', '<'] },
      { ch: '»', popup: ['”', '″', '>'] },
      { ch: '™', popup: ['©', '®', '℠'] },
      { ch: '¿', popup: ['?', '⁉'] },
      { ch: '¡', popup: ['!', '‼'] },
      { ch: '¦', popup: ['|', '§', '¶'] },
      isRu
        ? { ch: '₽', popup: ['€', '£', '¥', '₹', '₿'] }
        : { ch: '€', popup: ['$', '£', '¥', '₽', '₿'] },
    ],
  ];
}

const COMMA_POPUP_RU = ['!', '?', ';', ':', '…', '«', '»'];
const COMMA_POPUP_EN = ['!', '?', ';', ':', '…', '"', "'"];
const PERIOD_POPUP_RU = ['!', '?', ',', ':', ';', '…', '—'];
const PERIOD_POPUP_EN = ['!', '?', ',', ':', ';', '…', '-'];

function formatPopupChars(
  popup: string[] | undefined,
  shiftActive: boolean
): string[] | undefined {
  if (!popup || popup.length === 0) return undefined;
  if (!shiftActive) return popup;
  return popup.map((ch) =>
    /^[a-zа-яё]$/i.test(ch) ? ch.toUpperCase() : ch
  );
}

export function getKeyboardRows(
  lang: LanguageCode,
  layer: KeyboardLayer,
  shiftActive: boolean,
  langSwitchMode: LangSwitchMode = 'both',
  numberRowEnabled = false,
  symbolsPage: 0 | 1 = 0
): KeyDef[][] {
  const showGlobe = langSwitchMode !== 'swipe';
  const spaceWeight = showGlobe ? 4.1 : 5.1;
  const spaceHint =
    langSwitchMode === 'button'
      ? lang === 'ru'
        ? 'Русский · трекпад'
        : 'English · trackpad'
      : lang === 'ru'
        ? '◀ Русский · свайп RU/EN ▶'
        : '◀ English · swipe RU/EN ▶';
  const commaPopup = lang === 'ru' ? COMMA_POPUP_RU : COMMA_POPUP_EN;
  const periodPopup = lang === 'ru' ? PERIOD_POPUP_RU : PERIOD_POPUP_EN;

  if (layer === 'symbols') {
    const pageRows: Array<Array<RawKeySpec>> =
      symbolsPage === 0
        ? numberRowEnabled
          ? [lang === 'ru' ? SYMBOLS_EXTRA_ROW_RU : SYMBOLS_EXTRA_ROW_EN, ...buildSymbolsPage1Rows(lang)]
          : [SYMBOLS_NUMBER_ROW, ...buildSymbolsPage1Rows(lang)]
        : buildSymbolsPage2Rows(lang);

    const rows: KeyDef[][] = [];
    const rowOffset = numberRowEnabled ? 1 : 0;

    if (numberRowEnabled) {
      rows.push(
        SYMBOLS_NUMBER_ROW.map((item, colIdx) => ({
          id: `sym-numrow-${item.ch}`,
          label: item.ch,
          popupChars: item.popup,
          row: 0,
          col: colIdx,
          type: 'char',
          isNumberRow: true,
        }))
      );
    }

    const lastPageRowIdx = pageRows.length - 1;
    pageRows.forEach((row, rowIdx) => {
      const outRowIdx = rowIdx + rowOffset;
      const keys: KeyDef[] = row.map((item, colIdx) => ({
        id: `sym-p${symbolsPage}-${rowIdx}-${item.ch}`,
        label: item.ch,
        popupChars: item.popup,
        row: outRowIdx,
        col: colIdx,
        type: 'char',
      }));
      if (rowIdx === lastPageRowIdx) {
        keys.unshift({
          id: 'sym-page',
          label: symbolsPage === 0 ? '1/2' : '2/2',
          row: outRowIdx,
          col: -1,
          widthWeight: 1.4,
          type: 'sym-page',
        });
        keys.push({
          id: 'backspace',
          label: '⌫',
          row: outRowIdx,
          col: row.length,
          widthWeight: 1.4,
          type: 'backspace',
        });
      }
      rows.push(keys);
    });

    const bottomRowIdx = rows.length;
    const bottomRow: KeyDef[] = [
      { id: 'layer-alpha', label: lang === 'ru' ? 'АБВ' : 'ABC', row: bottomRowIdx, col: 0, widthWeight: 1.4, type: 'layer' },
      { id: 'comma', label: ',', popupChars: commaPopup, row: bottomRowIdx, col: 1, widthWeight: 0.9, type: 'char' },
    ];
    if (showGlobe) {
      bottomRow.push({ id: 'globe', label: lang.toUpperCase(), row: bottomRowIdx, col: 2, widthWeight: 1.0, type: 'globe' });
    }
    bottomRow.push(
      { id: 'space', label: spaceHint, row: bottomRowIdx, col: 3, widthWeight: spaceWeight, type: 'space' },
      { id: 'period', label: '.', popupChars: periodPopup, row: bottomRowIdx, col: 4, widthWeight: 0.9, type: 'char' },
      { id: 'enter', label: '↵', row: bottomRowIdx, col: 5, widthWeight: 1.5, type: 'enter' }
    );
    rows.push(bottomRow);

    return rows;
  }

  const rowOffset = numberRowEnabled ? 1 : 0;
  const source = lang === 'ru' ? RU_ALPHA_ROWS : EN_ALPHA_ROWS;
  const rows: KeyDef[][] = [];

  if (numberRowEnabled) {
    rows.push(
      SYMBOLS_NUMBER_ROW.map((item, colIdx) => ({
        id: `numrow-${item.ch}`,
        label: item.ch,
        popupChars: item.popup,
        row: 0,
        col: colIdx,
        type: 'char',
        isNumberRow: true,
      }))
    );
  }

  source.forEach((row, rowIdx) => {
    const outRowIdx = rowIdx + rowOffset;
    const hideTopRowDigits = numberRowEnabled && rowIdx === 0;
    const keys: KeyDef[] = row.map((item, colIdx) => {
      const basePopup = item.popup ?? (item.alt ? [item.alt] : undefined);
      const filteredPopup = hideTopRowDigits
        ? basePopup?.filter((ch) => !/^[0-9]$/.test(ch))
        : basePopup;
      let resolvedAlt = item.alt;
      if (hideTopRowDigits && resolvedAlt && /^[0-9]$/.test(resolvedAlt)) {
        resolvedAlt = item.ch === 'е' ? 'ё' : undefined;
      }
      const effectiveAlt =
        resolvedAlt && shiftActive && /^[a-zа-яё]$/i.test(resolvedAlt)
          ? resolvedAlt.toUpperCase()
          : resolvedAlt;
      return {
        id: item.ch,
        label: shiftActive ? item.ch.toUpperCase() : item.ch,
        altChar: effectiveAlt,
        popupChars: formatPopupChars(
          filteredPopup && filteredPopup.length > 0 ? filteredPopup : undefined,
          shiftActive
        ),
        row: outRowIdx,
        col: colIdx,
        type: 'char',
      };
    });

    if (rowIdx === 2) {
      keys.unshift({
        id: 'shift',
        label: '⇧',
        row: outRowIdx,
        col: -1,
        widthWeight: lang === 'ru' ? 1.2 : 1.4,
        type: 'shift',
      });
      keys.push({
        id: 'backspace',
        label: '⌫',
        row: outRowIdx,
        col: row.length,
        widthWeight: lang === 'ru' ? 1.2 : 1.4,
        type: 'backspace',
      });
    }

    rows.push(keys);
  });

  const bottomRowIdx = 3 + rowOffset;
  const alphaBottom: KeyDef[] = [
    { id: 'layer-sym', label: '?123', row: bottomRowIdx, col: 0, widthWeight: 1.4, type: 'layer' },
    { id: 'comma', label: ',', popupChars: commaPopup, row: bottomRowIdx, col: 1, widthWeight: 0.9, type: 'char' },
  ];
  if (showGlobe) {
    alphaBottom.push({ id: 'globe', label: lang.toUpperCase(), row: bottomRowIdx, col: 2, widthWeight: 1.0, type: 'globe' });
  }
  alphaBottom.push(
    {
      id: 'space',
      label:
        langSwitchMode === 'button'
          ? lang === 'ru'
            ? 'Русский (ЙЦУКЕН)'
            : 'English (QWERTY)'
          : spaceHint,
      row: bottomRowIdx,
      col: 3,
      widthWeight: spaceWeight,
      type: 'space',
    },
    { id: 'period', label: '.', popupChars: periodPopup, row: bottomRowIdx, col: 4, widthWeight: 0.9, type: 'char' },
    { id: 'enter', label: '↵', row: bottomRowIdx, col: 5, widthWeight: 1.5, type: 'enter' }
  );
  rows.push(alphaBottom);

  return rows;
}

const KEY_COORDS_RU: Record<string, { x: number; y: number }> = {};
const KEY_COORDS_EN: Record<string, { x: number; y: number }> = {};

RU_ALPHA_ROWS.forEach((row, r) => {
  const offset = r === 2 ? 1.0 : 0;
  row.forEach((item, c) => {
    KEY_COORDS_RU[item.ch] = { x: c + offset, y: r };
  });
});

EN_ALPHA_ROWS.forEach((row, r) => {
  const offset = r === 1 ? 0.5 : r === 2 ? 1.4 : 0;
  row.forEach((item, c) => {
    KEY_COORDS_EN[item.ch] = { x: c + offset, y: r };
  });
});

export function getKeyCoordMap(
  lang: LanguageCode
): Readonly<Record<string, { x: number; y: number }>> {
  return lang === 'ru' ? KEY_COORDS_RU : KEY_COORDS_EN;
}

export function getKeyDistance(a: string, b: string, lang: LanguageCode): number {
  const map = lang === 'ru' ? KEY_COORDS_RU : KEY_COORDS_EN;
  const pa = map[a.toLowerCase()];
  const pb = map[b.toLowerCase()];
  if (!pa || !pb) return 2.5;
  return Math.hypot(pa.x - pb.x, pa.y - pb.y);
}

const EN_TO_RU_MAP: Record<string, string> = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ',
  a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э',
  z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю',
};

const RU_TO_EN_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(EN_TO_RU_MAP).map(([en, ru]) => [ru, en])
);

export function convertWrongLayout(word: string, targetLang: LanguageCode): string {
  const map = targetLang === 'ru' ? EN_TO_RU_MAP : RU_TO_EN_MAP;
  let out = '';
  for (const ch of word.toLowerCase()) {
    if (map[ch]) {
      out += map[ch];
    } else {
      return '';
    }
  }
  return out;
}

export const MIN_KEYBOARD_HEIGHT = 80;
export const MAX_KEYBOARD_HEIGHT = 130;
export const DEFAULT_KEYBOARD_HEIGHT = 100;

export interface KeyboardMetrics {
  heightPercent: number;
  compactLandscape: boolean;
  scale: number;
  keyHeightPx: number;
  numberRowHeightPx: number;
  rowGapPx: number;
  keyGapPx: number;
  rowsTopPadPx: number;
  rowTopPadPx: number;
  letterFontPx: number;
  actionFontPx: number;
  altFontPx: number;
  iconSizePx: number;
  spaceLabelFontPx: number;
  flickFontPx: number;
  flickTopOffsetPx: number;
  fretHeightPx: number;
  drawerScaleFactor: number;
  toolbarHeightPx: number;
  stripHeightPx: number;
  subBarHeightPx: number;
}

export function computeKeyboardMetrics(
  heightPercent: number,
  compactLandscape = false
): KeyboardMetrics {
  const clamped = Math.max(
    MIN_KEYBOARD_HEIGHT,
    Math.min(MAX_KEYBOARD_HEIGHT, Math.round(Number.isFinite(heightPercent) ? heightPercent : DEFAULT_KEYBOARD_HEIGHT))
  );
  const scale = clamped / 100;
  const baseKeyHeightPx = Math.round(42 * scale);
  const keyHeightPx = compactLandscape
    ? Math.max(26, Math.round(baseKeyHeightPx * 0.76))
    : baseKeyHeightPx;
  const numberRowHeightPx = compactLandscape
    ? Math.max(22, Math.round(keyHeightPx * 0.78))
    : Math.max(26, Math.round(baseKeyHeightPx * 0.76));
  const letterFontPx = compactLandscape
    ? Math.max(12, Math.round(14 * Math.pow(scale, 0.75)))
    : Math.round(16 * Math.pow(scale, 0.85));
  const actionFontPx = compactLandscape
    ? Math.max(9, Math.round(10.5 * Math.pow(scale, 0.75)))
    : Math.round(12 * Math.pow(scale, 0.8));
  const altFontPx = Math.max(8, Math.round((compactLandscape ? 8 : 9) * Math.pow(scale, 0.85)));
  const iconSizePx = compactLandscape
    ? Math.max(13, Math.round(15 * Math.pow(scale, 0.75)))
    : Math.round(17 * Math.pow(scale, 0.8));
  const spaceLabelFontPx = Math.max(
    9,
    Math.round((compactLandscape ? 10 : 11) * Math.pow(scale, 0.75))
  );
  const flickFontPx = compactLandscape
    ? Math.max(12, Math.min(18, Math.round(14 * Math.pow(scale, 0.65))))
    : Math.max(16, Math.min(20, Math.round(18 * Math.pow(scale, 0.7))));
  const flickTopOffsetPx = -Math.round(flickFontPx * 0.61);

  return {
    heightPercent: clamped,
    compactLandscape,
    scale,
    keyHeightPx,
    numberRowHeightPx,
    rowGapPx: compactLandscape ? 2 : Math.max(2, Math.round(3 * scale)),
    keyGapPx: compactLandscape
      ? scale >= 1.15
        ? 4
        : 3
      : scale <= 0.9
        ? 3
        : scale >= 1.15
          ? 5
          : 4,
    rowsTopPadPx: compactLandscape
      ? Math.max(6, Math.round(6 * scale))
      : Math.max(7, Math.round(8 * scale)),
    rowTopPadPx: compactLandscape
      ? Math.max(3, Math.round(3 * scale))
      : Math.max(4, Math.round(6 * scale)),
    letterFontPx,
    actionFontPx,
    altFontPx,
    iconSizePx,
    spaceLabelFontPx,
    flickFontPx,
    flickTopOffsetPx,
    fretHeightPx: compactLandscape ? 2 : scale <= 0.85 ? 2 : scale >= 1.15 ? 3 : 2,
    drawerScaleFactor: compactLandscape ? scale * 0.82 : scale,
    toolbarHeightPx: compactLandscape ? 32 : 40,
    stripHeightPx: compactLandscape ? 30 : 38,
    subBarHeightPx: compactLandscape ? 18 : 22,
  };
}

export function computeKeyboardBodyHeightPx(
  metrics: KeyboardMetrics,
  physicalEmulation: boolean,
  hasSubBar: boolean,
  numberRowEnabled = false
): number {
  const rowCount = numberRowEnabled ? 5 : 4;
  const gapsBetweenRows = rowCount - 1;
  const fretSpace = physicalEmulation
    ? metrics.fretHeightPx * gapsBetweenRows + metrics.rowGapPx * gapsBetweenRows
    : 0;
  const numRowExtra = numberRowEnabled ? metrics.numberRowHeightPx : 0;
  const keysHeight =
    metrics.rowsTopPadPx +
    numRowExtra +
    metrics.keyHeightPx * 4 +
    metrics.rowTopPadPx * gapsBetweenRows +
    metrics.rowGapPx * gapsBetweenRows +
    fretSpace;
  const subBarHeight = hasSubBar ? metrics.subBarHeightPx : 0;
  return subBarHeight + keysHeight;
}

export interface SplitRowResult {
  left: KeyDef[];
  right: KeyDef[];
  leftWeight: number;
  rightWeight: number;
}

function sumKeyWeights(keys: KeyDef[]): number {
  return keys.reduce((acc, k) => acc + (k.widthWeight ?? 1), 0);
}

/**
 * Ergonomically splits a keyboard row into left and right thumb halves.
 * - Bottom row splits right through the spacebar so both thumbs get a spacebar.
 * - RU 11-key alpha rows split 5 | 6 (й ц у к е | н г ш щ з х, ф ы в а п | р о л д ж э).
 * - EN 10-key top row splits 5 | 5, 9-key home row splits 5 | 4, Shift row splits 5 | 4 (z x c v | b n m).
 * - Number row splits 5 | 5.
 */
export function splitKeyboardRow(row: KeyDef[]): SplitRowResult {
  if (row.length <= 1) {
    return {
      left: row,
      right: [],
      leftWeight: sumKeyWeights(row),
      rightWeight: 1,
    };
  }

  const spaceIdx = row.findIndex((k) => k.type === 'space');
  if (spaceIdx !== -1) {
    const spaceKey = row[spaceIdx];
    const totalSpaceW = spaceKey.widthWeight ?? 4.2;
    const before = row.slice(0, spaceIdx);
    const after = row.slice(spaceIdx + 1);
    const leftSpaceW = Number((totalSpaceW * 0.48).toFixed(2));
    const rightSpaceW = Number((totalSpaceW * 0.52).toFixed(2));
    const left: KeyDef[] = [
      ...before,
      { ...spaceKey, id: `${spaceKey.id}-left`, widthWeight: leftSpaceW },
    ];
    const right: KeyDef[] = [
      { ...spaceKey, id: `${spaceKey.id}-right`, widthWeight: rightSpaceW },
      ...after,
    ];
    return {
      left,
      right,
      leftWeight: sumKeyWeights(left),
      rightWeight: sumKeyWeights(right),
    };
  }

  let splitIdx = Math.ceil(row.length / 2);
  if (row.every((k) => k.isNumberRow) && row.length === 10) {
    splitIdx = 5;
  } else if (row[0].type === 'shift' && row[row.length - 1].type === 'backspace') {
    // Shift + 9 RU letters + Backspace = 11 -> 5 | 6 (4 letters | 5 letters)
    // Shift + 7 EN letters + Backspace = 9  -> 5 | 4 (4 letters | 3 letters)
    splitIdx = 5;
  } else if (row.length === 11) {
    splitIdx = 5;
  } else if (row.length === 10) {
    splitIdx = 5;
  } else if (row.length === 9) {
    splitIdx = 5;
  }

  const left = row.slice(0, splitIdx);
  const right = row.slice(splitIdx);
  return {
    left,
    right,
    leftWeight: sumKeyWeights(left),
    rightWeight: sumKeyWeights(right),
  };
}



