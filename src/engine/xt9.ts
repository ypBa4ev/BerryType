import { getKeyDistance, type LanguageCode } from './keyboardLayouts';
import { EN_BIGRAMS, EN_LEXICON, RU_BIGRAMS, RU_LEXICON } from './lexicons';
import { buildBlockedSet } from './userDictionary';

export const BIGRAMS_STORAGE_KEY = 'berrytype_learned_bigrams_v1';

export type LearnedBigramsMap = Record<string, Record<string, number>>;

export interface T9KeySpec {
  digit: string;
  letters: string;
  subHint: string;
}

export const T9_KEYPAD_RU: T9KeySpec[] = [
  { digit: '1', letters: '.,?!', subHint: '.,?!' },
  { digit: '2', letters: 'абвг', subHint: 'АБВГ' },
  { digit: '3', letters: 'деёжз', subHint: 'ДЕЖЗ' },
  { digit: '4', letters: 'ийкл', subHint: 'ИЙКЛ' },
  { digit: '5', letters: 'мноп', subHint: 'МНОП' },
  { digit: '6', letters: 'рсту', subHint: 'РСТУ' },
  { digit: '7', letters: 'фхцч', subHint: 'ФХЦЧ' },
  { digit: '8', letters: 'шщъы', subHint: 'ШЩЪЫ' },
  { digit: '9', letters: 'ьэюя', subHint: 'ЬЭЮЯ' },
];

export const T9_KEYPAD_EN: T9KeySpec[] = [
  { digit: '1', letters: '.,?!', subHint: '.,?!' },
  { digit: '2', letters: 'abc', subHint: 'ABC' },
  { digit: '3', letters: 'def', subHint: 'DEF' },
  { digit: '4', letters: 'ghi', subHint: 'GHI' },
  { digit: '5', letters: 'jkl', subHint: 'JKL' },
  { digit: '6', letters: 'mno', subHint: 'MNO' },
  { digit: '7', letters: 'pqrs', subHint: 'PQRS' },
  { digit: '8', letters: 'tuv', subHint: 'TUV' },
  { digit: '9', letters: 'wxyz', subHint: 'WXYZ' },
];

export const T9_PUNCT_CYCLE = ['.', ',', '?', '!', '-', ':', ';'];

export function getT9Keypad(lang: LanguageCode): T9KeySpec[] {
  return lang === 'ru' ? T9_KEYPAD_RU : T9_KEYPAD_EN;
}

export type T9InputMode = 't9' | 'multitap' | 'numpad';

export function isT9InputMode(value: string | null | undefined): value is T9InputMode {
  return value === 't9' || value === 'multitap' || value === 'numpad';
}

export function nextT9InputMode(mode: T9InputMode): T9InputMode {
  if (mode === 't9') return 'multitap';
  if (mode === 'multitap') return 'numpad';
  return 't9';
}

export interface T9NumpadKeySpec {
  id: string;
  primary: string;
  secondary: string;
  longChar: string;
  isSpaceLong?: boolean;
}

export const T9_NUMPAD_KEYS: T9NumpadKeySpec[] = [
  { id: '1', primary: '1', secondary: '-', longChar: '-' },
  { id: '2', primary: '2', secondary: '(', longChar: '(' },
  { id: '3', primary: '3', secondary: ')', longChar: ')' },
  { id: '4', primary: '4', secondary: '/', longChar: '/' },
  { id: '5', primary: '5', secondary: ':', longChar: ':' },
  { id: '6', primary: '6', secondary: '.', longChar: '.' },
  { id: '7', primary: '7', secondary: ',', longChar: ',' },
  { id: '8', primary: '8', secondary: '=', longChar: '=' },
  { id: '9', primary: '9', secondary: '%', longChar: '%' },
  { id: 'plus', primary: '+', secondary: '*', longChar: '*' },
  { id: '0', primary: '0', secondary: '␣', longChar: ' ', isSpaceLong: true },
  { id: 'dot', primary: '.', secondary: '#', longChar: '#' },
];

export const T9_NUMPAD_QUICK_SYMBOLS = [
  '+', '-', '(', ')', '.', '/', ':', ' ', ',', '#', '*', '@',
];

export const MULTITAP_COMMIT_DELAY_MS = 850;

export interface MultitapSession {
  digit: string;
  charIdx: number;
  charPos: number;
  lastTapTs: number;
  /** Shift mode captured when this letter started cycling, so Shift=once stays uppercase while cycling the same key. */
  shiftMode: 'off' | 'once' | 'caps';
}

export function getMultitapChars(
  digit: string,
  lang: LanguageCode,
  shiftMode: 'off' | 'once' | 'caps' = 'off'
): string[] {
  if (!/^[2-9]$/.test(digit)) return [];
  const spec = getT9Keypad(lang).find((k) => k.digit === digit);
  if (!spec) return [];
  const upper = shiftMode === 'once' || shiftMode === 'caps';
  const letters = Array.from(spec.letters).map((ch) =>
    upper ? ch.toUpperCase() : ch.toLowerCase()
  );
  // Classic Nokia S60 Multitap appends the digit itself at the end of the cycle
  return [...letters, digit];
}

export function applyMultitapKeyPress(params: {
  draft: string;
  cursorPos: number;
  digit: string;
  lang: LanguageCode;
  shiftMode: 'off' | 'once' | 'caps';
  session: MultitapSession | null;
  nowMs: number;
  timeoutMs?: number;
}): {
  nextText: string;
  nextCursor: number;
  nextSession: MultitapSession | null;
  cycleChars: string[];
  activeCharIdx: number;
  committedPrevious: boolean;
  nextShiftMode: 'off' | 'once' | 'caps';
} {
  const {
    draft,
    cursorPos,
    digit,
    lang,
    shiftMode,
    session,
    nowMs,
    timeoutMs = MULTITAP_COMMIT_DELAY_MS,
  } = params;
  const safeCursor = Math.max(0, Math.min(cursorPos, draft.length));

  const isContinuingSameKey =
    session !== null &&
    session.digit === digit &&
    nowMs - session.lastTapTs <= timeoutMs &&
    safeCursor === session.charPos + 1;

  if (isContinuingSameKey && session) {
    const cycleChars = getMultitapChars(digit, lang, session.shiftMode);
    if (cycleChars.length === 0) {
      return {
        nextText: draft,
        nextCursor: safeCursor,
        nextSession: null,
        cycleChars: [],
        activeCharIdx: 0,
        committedPrevious: false,
        nextShiftMode: shiftMode,
      };
    }
    const nextIdx = (session.charIdx + 1) % cycleChars.length;
    const ch = cycleChars[nextIdx];
    const nextText =
      draft.slice(0, session.charPos) + ch + draft.slice(session.charPos + 1);
    return {
      nextText,
      nextCursor: session.charPos + 1,
      nextSession: {
        digit,
        charIdx: nextIdx,
        charPos: session.charPos,
        lastTapTs: nowMs,
        shiftMode: session.shiftMode,
      },
      cycleChars,
      activeCharIdx: nextIdx,
      committedPrevious: false,
      nextShiftMode: shiftMode,
    };
  }

  // Starting a new character (commits previous pending character if any)
  const hadPending = session !== null;
  const nextShiftMode: 'off' | 'once' | 'caps' =
    hadPending && shiftMode === 'once' ? 'off' : shiftMode;
  const effectiveLetterShift: 'off' | 'once' | 'caps' = nextShiftMode;

  const cycleChars = getMultitapChars(digit, lang, effectiveLetterShift);
  if (cycleChars.length === 0) {
    return {
      nextText: draft,
      nextCursor: safeCursor,
      nextSession: null,
      cycleChars: [],
      activeCharIdx: 0,
      committedPrevious: hadPending,
      nextShiftMode,
    };
  }
  const ch = cycleChars[0];
  const nextText = draft.slice(0, safeCursor) + ch + draft.slice(safeCursor);
  return {
    nextText,
    nextCursor: safeCursor + 1,
    nextSession: {
      digit,
      charIdx: 0,
      charPos: safeCursor,
      lastTapTs: nowMs,
      shiftMode: effectiveLetterShift,
    },
    cycleChars,
    activeCharIdx: 0,
    committedPrevious: hadPending,
    nextShiftMode,
  };
}

export interface T9SymbolKeySpec {
  id: string;
  label: string;
  alt?: string;
  popupChars: string[];
  isSpace?: boolean;
}

export const T9_SYMBOL_PAGES_RU: [T9SymbolKeySpec[], T9SymbolKeySpec[]] = [
  [
    { id: 'sym-at', label: '@', alt: '©', popupChars: ['©', '®', '™', '@'] },
    { id: 'sym-hash', label: '#', alt: '№', popupChars: ['№', '§', '#'] },
    { id: 'sym-rub', label: '₽', alt: '$', popupChars: ['$', '€', '£', '¥', '₿'] },
    { id: 'sym-minus', label: '-', alt: '—', popupChars: ['—', '–', '_', '-'] },
    { id: 'sym-plus', label: '+', alt: '±', popupChars: ['±', '×', '÷', '+'] },
    { id: 'sym-slash', label: '/', alt: '\\', popupChars: ['\\', '|', '~', '/'] },
    { id: 'sym-lparen', label: '(', alt: '[', popupChars: ['[', '{', '<', '('] },
    { id: 'sym-rparen', label: ')', alt: ']', popupChars: [']', '}', '>', ')'] },
    { id: 'sym-colon', label: ':', alt: '…', popupChars: ['…', ';', ':'] },
    { id: 'sym-bang', label: '!', alt: '*', popupChars: ['*', '¡', '‼', '!'] },
    { id: 'sym-space', label: '0', alt: '␣', popupChars: ['0'], isSpace: true },
    { id: 'sym-qmark', label: '?', alt: ',', popupChars: [',', '¿', '⁉', '?'] },
  ],
  [
    { id: 'sym-star', label: '*', alt: '•', popupChars: ['•', '★', '×', '*'] },
    { id: 'sym-dquote', label: '"', alt: '«', popupChars: ['«', '»', '„', '“', '”'] },
    { id: 'sym-squote', label: "'", alt: '`', popupChars: ['`', '‘', '’', "'"] },
    { id: 'sym-under', label: '_', alt: '–', popupChars: ['–', '—', '~', '_'] },
    { id: 'sym-eq', label: '=', alt: '≈', popupChars: ['≈', '≠', '≤', '≥', '='] },
    { id: 'sym-pct', label: '%', alt: '‰', popupChars: ['‰', '^', '°', '%'] },
    { id: 'sym-amp', label: '&', alt: '§', popupChars: ['§', '¶', '&'] },
    { id: 'sym-semi', label: ';', alt: '…', popupChars: ['…', '⋮', ';'] },
    { id: 'sym-comma', label: ',', alt: '.', popupChars: ['.', '…', '·', ','] },
    { id: 'sym-lbrack', label: '[', alt: '{', popupChars: ['{', '<', '«', '['] },
    { id: 'sym-space2', label: '0', alt: '␣', popupChars: ['0'], isSpace: true },
    { id: 'sym-rbrack', label: ']', alt: '}', popupChars: ['}', '>', '»', ']'] },
  ],
];

export const T9_SYMBOL_PAGES_EN: [T9SymbolKeySpec[], T9SymbolKeySpec[]] = [
  [
    { id: 'sym-at', label: '@', alt: '©', popupChars: ['©', '®', '™', '@'] },
    { id: 'sym-hash', label: '#', alt: '№', popupChars: ['№', '§', '#'] },
    { id: 'sym-dollar', label: '$', alt: '€', popupChars: ['€', '£', '¥', '₽', '₿'] },
    { id: 'sym-minus', label: '-', alt: '—', popupChars: ['—', '–', '_', '-'] },
    { id: 'sym-plus', label: '+', alt: '±', popupChars: ['±', '×', '÷', '+'] },
    { id: 'sym-slash', label: '/', alt: '\\', popupChars: ['\\', '|', '~', '/'] },
    { id: 'sym-lparen', label: '(', alt: '[', popupChars: ['[', '{', '<', '('] },
    { id: 'sym-rparen', label: ')', alt: ']', popupChars: [']', '}', '>', ')'] },
    { id: 'sym-colon', label: ':', alt: '…', popupChars: ['…', ';', ':'] },
    { id: 'sym-bang', label: '!', alt: '*', popupChars: ['*', '¡', '‼', '!'] },
    { id: 'sym-space', label: '0', alt: '␣', popupChars: ['0'], isSpace: true },
    { id: 'sym-qmark', label: '?', alt: ',', popupChars: [',', '¿', '⁉', '?'] },
  ],
  [
    { id: 'sym-star', label: '*', alt: '•', popupChars: ['•', '★', '×', '*'] },
    { id: 'sym-dquote', label: '"', alt: '“', popupChars: ['“', '”', '«', '»', '"'] },
    { id: 'sym-squote', label: "'", alt: '`', popupChars: ['`', '‘', '’', "'"] },
    { id: 'sym-under', label: '_', alt: '–', popupChars: ['–', '—', '~', '_'] },
    { id: 'sym-eq', label: '=', alt: '≈', popupChars: ['≈', '≠', '≤', '≥', '='] },
    { id: 'sym-pct', label: '%', alt: '‰', popupChars: ['‰', '^', '°', '%'] },
    { id: 'sym-amp', label: '&', alt: '§', popupChars: ['§', '¶', '&'] },
    { id: 'sym-semi', label: ';', alt: '…', popupChars: ['…', '⋮', ';'] },
    { id: 'sym-comma', label: ',', alt: '.', popupChars: ['.', '…', '·', ','] },
    { id: 'sym-lbrack', label: '[', alt: '{', popupChars: ['{', '<', '«', '['] },
    { id: 'sym-space2', label: '0', alt: '␣', popupChars: ['0'], isSpace: true },
    { id: 'sym-rbrack', label: ']', alt: '}', popupChars: ['}', '>', '»', ']'] },
  ],
];

export function getT9SymbolPages(
  lang: LanguageCode
): [T9SymbolKeySpec[], T9SymbolKeySpec[]] {
  return lang === 'ru' ? T9_SYMBOL_PAGES_RU : T9_SYMBOL_PAGES_EN;
}

const CHAR_TO_T9_DIGIT_RU: Record<string, string> = {};
const CHAR_TO_T9_DIGIT_EN: Record<string, string> = {};

for (const spec of T9_KEYPAD_RU) {
  if (spec.digit === '1') continue;
  for (const ch of spec.letters) {
    CHAR_TO_T9_DIGIT_RU[ch] = spec.digit;
  }
}
for (const spec of T9_KEYPAD_EN) {
  if (spec.digit === '1') continue;
  for (const ch of spec.letters) {
    CHAR_TO_T9_DIGIT_EN[ch] = spec.digit;
  }
}

export function wordToT9Digits(word: string, lang: LanguageCode): string {
  const map = lang === 'ru' ? CHAR_TO_T9_DIGIT_RU : CHAR_TO_T9_DIGIT_EN;
  const fallback = lang === 'ru' ? CHAR_TO_T9_DIGIT_EN : CHAR_TO_T9_DIGIT_RU;
  let out = '';
  const lower = word.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (ch === '-' || ch === "'") continue;
    const digit = map[ch] ?? fallback[ch];
    if (!digit) return '';
    out += digit;
  }
  return out;
}

function normalizeBigramWord(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-яё-]/g, '');
  if (clean.length < 2 || clean.length > 36) return '';
  return clean;
}

export function normalizeLearnedBigrams(raw: unknown): LearnedBigramsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: LearnedBigramsMap = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 200);
  for (const [prevRaw, nextObj] of entries) {
    const prev = normalizeBigramWord(prevRaw);
    if (!prev || !nextObj || typeof nextObj !== 'object' || Array.isArray(nextObj)) {
      continue;
    }
    const bucket: Record<string, number> = {};
    const pairs = Object.entries(nextObj as Record<string, unknown>)
      .map(([w, c]) => [normalizeBigramWord(w), Number(c)] as const)
      .filter(([w, c]) => Boolean(w) && w !== prev && Number.isFinite(c) && c > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
    for (const [w, c] of pairs) {
      bucket[w] = Math.min(999, Math.round(c));
    }
    if (Object.keys(bucket).length > 0) {
      result[prev] = bucket;
    }
  }
  return result;
}

export function recordBigramTransition(
  map: LearnedBigramsMap,
  prevWordRaw: string,
  nextWordRaw: string
): LearnedBigramsMap {
  const prev = normalizeBigramWord(prevWordRaw);
  const next = normalizeBigramWord(nextWordRaw);
  if (!prev || !next || prev === next) return map;

  const nextMap: LearnedBigramsMap = { ...map };
  const prevBucket = { ...(nextMap[prev] ?? {}) };
  prevBucket[next] = Math.min(999, (prevBucket[next] ?? 0) + 1);

  const sortedNext = Object.entries(prevBucket)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  const prunedBucket: Record<string, number> = {};
  for (const [k, v] of sortedNext) {
    prunedBucket[k] = v;
  }
  nextMap[prev] = prunedBucket;

  const keys = Object.keys(nextMap);
  if (keys.length > 200) {
    let worstKey = keys[0];
    let worstSum = Infinity;
    for (const k of keys) {
      if (k === prev) continue;
      let sum = 0;
      for (const cnt of Object.values(nextMap[k])) sum += cnt;
      if (sum < worstSum) {
        worstSum = sum;
        worstKey = k;
      }
    }
    delete nextMap[worstKey];
  }
  return nextMap;
}

export function removeWordFromBigrams(
  map: LearnedBigramsMap,
  word: string
): LearnedBigramsMap {
  const target = word.trim().toLowerCase();
  if (!target) return map;
  let changed = false;
  const next: LearnedBigramsMap = {};
  for (const [prev, targets] of Object.entries(map)) {
    if (prev.toLowerCase() === target) {
      changed = true;
      continue;
    }
    const filteredTargets: Record<string, number> = {};
    let hadAny = false;
    let removedHere = false;
    for (const [t, count] of Object.entries(targets)) {
      if (t.toLowerCase() === target) {
        removedHere = true;
        changed = true;
      } else {
        filteredTargets[t] = count;
        hadAny = true;
      }
    }
    if (hadAny) {
      next[prev] = removedHere ? filteredTargets : targets;
    } else if (removedHere) {
      changed = true;
    }
  }
  return changed ? next : map;
}

export function getLearnedNextWords(
  map: LearnedBigramsMap | undefined,
  prevWordRaw: string,
  limit = 6
): Array<{ word: string; count: number }> {
  if (!map || !prevWordRaw) return [];
  const prev = normalizeBigramWord(prevWordRaw);
  if (!prev) return [];
  const bucket = map[prev];
  if (!bucket) return [];
  return Object.entries(bucket)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }));
}

interface TrieNode {
  ch: string;
  firstChild: number;
  nextSibling: number;
  wordIdx: number;
  bestWordIdx: number;
  topWords: number[];
}

interface Xt9Index {
  words: string[];
  nodes: TrieNode[];
  t9Exact: Map<string, number[]>;
  t9Children: Int32Array[];
  t9BestWords: number[][];
}

function buildXt9Index(words: string[], lang: LanguageCode): Xt9Index {
  const nodes: TrieNode[] = [
    {
      ch: '',
      firstChild: -1,
      nextSibling: -1,
      wordIdx: -1,
      bestWordIdx: words.length > 0 ? 0 : -1,
      topWords: words.slice(0, 4).map((_, i) => i),
    },
  ];

  const t9Exact = new Map<string, number[]>();
  const t9Children: Int32Array[] = [new Int32Array(8).fill(-1)];
  const t9BestWords: number[][] = [words.slice(0, 6).map((_, i) => i)];

  for (let wi = 0; wi < words.length; wi++) {
    const w = words[wi];
    if (!w) continue;

    // 1. Insert into character Trie (words are already ordered roughly most-frequent first)
    let cur = 0;
    for (let i = 0; i < w.length; i++) {
      const ch = w[i];
      let child = nodes[cur].firstChild;
      let found = -1;
      while (child !== -1) {
        if (nodes[child].ch === ch) {
          found = child;
          break;
        }
        child = nodes[child].nextSibling;
      }
      if (found === -1) {
        found = nodes.length;
        nodes.push({
          ch,
          firstChild: -1,
          nextSibling: nodes[cur].firstChild,
          wordIdx: -1,
          bestWordIdx: wi,
          topWords: [wi],
        });
        nodes[cur].firstChild = found;
      } else {
        if (nodes[found].topWords.length < 4) {
          nodes[found].topWords.push(wi);
        }
      }
      cur = found;
    }
    if (nodes[cur].wordIdx === -1) {
      nodes[cur].wordIdx = wi;
    }

    // 2. Insert into 3x4 T9 digit index + 8-way digit Trie
    const digits = wordToT9Digits(w, lang);
    if (digits.length > 0) {
      let exactList = t9Exact.get(digits);
      if (!exactList) {
        exactList = [];
        t9Exact.set(digits, exactList);
      }
      if (exactList.length < 10) {
        exactList.push(wi);
      }

      let tNode = 0;
      for (let i = 0; i < digits.length; i++) {
        const dIdx = digits.charCodeAt(i) - 50; // '2' -> 0 .. '9' -> 7
        if (dIdx < 0 || dIdx > 7) {
          tNode = -1;
          break;
        }
        let nextT = t9Children[tNode][dIdx];
        if (nextT === -1) {
          nextT = t9Children.length;
          t9Children.push(new Int32Array(8).fill(-1));
          t9BestWords.push([wi]);
          t9Children[tNode][dIdx] = nextT;
        } else if (t9BestWords[nextT].length < 6) {
          t9BestWords[nextT].push(wi);
        }
        tNode = nextT;
      }
    }
  }

  return {
    words,
    nodes,
    t9Exact,
    t9Children,
    t9BestWords,
  };
}

let cachedRuIndex: Xt9Index | null = null;
let cachedEnIndex: Xt9Index | null = null;

function getXt9Index(lang: LanguageCode): Xt9Index {
  if (lang === 'ru') {
    if (!cachedRuIndex) cachedRuIndex = buildXt9Index(RU_LEXICON, 'ru');
    return cachedRuIndex;
  }
  if (!cachedEnIndex) cachedEnIndex = buildXt9Index(EN_LEXICON, 'en');
  return cachedEnIndex;
}

export interface Xt9SloppyCandidate {
  word: string;
  score: number;
  cost: number;
  isExactPrefix: boolean;
}

export function getXt9SloppyPredictions(params: {
  currentWord: string;
  prevWord: string;
  lang: LanguageCode;
  learnedBigrams?: LearnedBigramsMap;
  learnedWords?: string[];
  externalWords?: string[];
  contactNames?: string[];
  limit?: number;
}): Xt9SloppyCandidate[] {
  const {
    currentWord,
    prevWord,
    lang,
    learnedBigrams,
    learnedWords = [],
    externalWords = [],
    contactNames = [],
    limit = 6,
  } = params;
  const lower = currentWord.trim().toLowerCase();
  if (lower.length < 2) return [];

  const index = getXt9Index(lang);
  const { nodes, words } = index;
  const staticBigrams = lang === 'ru' ? RU_BIGRAMS : EN_BIGRAMS;
  const prevLower = prevWord.trim().toLowerCase();
  const staticNext = prevLower ? staticBigrams[prevLower] ?? [] : [];
  const learnedNext = learnedBigrams?.[prevLower] ?? {};

  const maxCost = lower.length <= 2 ? 0.95 : lower.length <= 4 ? 1.35 : 1.75;
  const BEAM_WIDTH = 44;

  interface BeamState {
    nodeIdx: number;
    cost: number;
  }

  let beam: BeamState[] = [{ nodeIdx: 0, cost: 0 }];

  for (let pos = 0; pos < lower.length; pos++) {
    const typed = lower[pos];
    const nextMap = new Map<number, number>();

    const pushState = (nodeIdx: number, cost: number) => {
      if (cost > maxCost) return;
      const existing = nextMap.get(nodeIdx);
      if (existing === undefined || cost < existing) {
        nextMap.set(nodeIdx, cost);
      }
    };

    for (let b = 0; b < beam.length; b++) {
      const { nodeIdx, cost } = beam[b];
      let child = nodes[nodeIdx].firstChild;
      while (child !== -1) {
        const edgeCh = nodes[child].ch;
        if (edgeCh === typed) {
          pushState(child, cost);
        } else {
          const dist = getKeyDistance(typed, edgeCh, lang);
          // First letter slip allowed with slightly stricter distance
          const threshold = pos === 0 ? 1.35 : 1.65;
          if (dist <= threshold) {
            const penalty = 0.42 + dist * 0.34 + (pos === 0 ? 0.18 : 0);
            pushState(child, cost + penalty);
          }
        }
        child = nodes[child].nextSibling;
      }

      // Single omitted character in user input (e.g. "пвет" -> "привет"): advance Trie without consuming typed char
      if (pos >= 1 && cost + 0.95 <= maxCost) {
        let skipped = nodes[nodeIdx].firstChild;
        while (skipped !== -1) {
          let sub = nodes[skipped].firstChild;
          while (sub !== -1) {
            if (nodes[sub].ch === typed) {
              pushState(sub, cost + 0.92);
            }
            sub = nodes[sub].nextSibling;
          }
          skipped = nodes[skipped].nextSibling;
        }
      }

      // Extra accidental tap (skip typed char)
      if (pos >= 2 && cost + 0.95 <= maxCost) {
        pushState(nodeIdx, cost + 0.95);
      }
    }

    if (nextMap.size === 0) return [];
    const arr: BeamState[] = [];
    nextMap.forEach((cost, nodeIdx) => arr.push({ nodeIdx, cost }));
    arr.sort((a, b) => {
      if (Math.abs(a.cost - b.cost) > 0.05) return a.cost - b.cost;
      return nodes[a.nodeIdx].bestWordIdx - nodes[b.nodeIdx].bestWordIdx;
    });
    beam = arr.slice(0, BEAM_WIDTH);
  }

  const bestByWord = new Map<string, Xt9SloppyCandidate>();
  const scoreWord = (word: string, rank: number, cost: number, priorityBonus = 0) => {
    const wl = word.toLowerCase();
    if (wl === lower && cost === 0) return;

    const lenDiff = Math.max(0, wl.length - lower.length);
    const freqBonus = Math.max(0, 7 - Math.log10(rank + 2) * 1.75);
    let bigramBonus = 0;
    const sIdx = staticNext.indexOf(wl);
    if (sIdx !== -1) bigramBonus += Math.max(3, 12 - sIdx * 2);
    const lCnt = learnedNext[wl] ?? 0;
    if (lCnt > 0) bigramBonus += Math.min(18, 6 + lCnt * 3);

    const exactBonus = cost === 0 ? 12 : 0;
    const score =
      92 +
      exactBonus +
      freqBonus +
      bigramBonus +
      priorityBonus -
      cost * 13.5 -
      lenDiff * 0.25;

    const existing = bestByWord.get(wl);
    if (!existing || score > existing.score) {
      bestByWord.set(wl, {
        word: wl,
        score,
        cost,
        isExactPrefix: cost === 0,
      });
    }
  };

  for (const state of beam) {
    const node = nodes[state.nodeIdx];
    if (node.wordIdx !== -1) {
      scoreWord(words[node.wordIdx], node.wordIdx, state.cost);
    }
    for (const wi of node.topWords) {
      scoreWord(words[wi], wi, state.cost);
    }
  }

  // Also check custom priority words (learned, external, contacts) for sloppy prefix match
  const extraPools: Array<{ list: string[]; bonus: number }> = [
    { list: learnedWords, bonus: 11 },
    { list: externalWords.slice(0, 120), bonus: 8 },
    { list: contactNames, bonus: 9 },
  ];
  for (const { list, bonus } of extraPools) {
    for (let i = 0; i < list.length; i++) {
      const raw = list[i].trim();
      const wl = raw.toLowerCase();
      if (wl.length < lower.length || wl === lower) continue;
      let cost = 0;
      let valid = true;
      for (let p = 0; p < lower.length; p++) {
        if (wl[p] !== lower[p]) {
          const dist = getKeyDistance(lower[p], wl[p], lang);
          if (dist > 1.65) {
            valid = false;
            break;
          }
          cost += 0.42 + dist * 0.34;
          if (cost > maxCost) {
            valid = false;
            break;
          }
        }
      }
      if (valid) {
        scoreWord(raw, i, cost, bonus);
      }
    }
  }

  return Array.from(bestByWord.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export interface T9PredictionResult {
  candidates: Array<{
    word: string;
    score: number;
    exactLength: boolean;
    source: 'ai' | 'learned' | 'local';
  }>;
  topWord: string | null;
}

export function queryT9Digits(params: {
  digits: string;
  prevWord: string;
  lang: LanguageCode;
  shiftMode?: 'off' | 'once' | 'caps';
  learnedWords?: string[];
  externalWords?: string[];
  contactNames?: string[];
  learnedBigrams?: LearnedBigramsMap;
  aiSuggestions?: string[];
  blockedWords?: string[];
  limit?: number;
}): T9PredictionResult {
  const {
    digits,
    prevWord,
    lang,
    shiftMode = 'off',
    learnedWords = [],
    externalWords = [],
    contactNames = [],
    learnedBigrams,
    aiSuggestions = [],
    blockedWords = [],
    limit = 6,
  } = params;

  const cleanDigits = digits.replace(/[^2-9]/g, '');
  if (!cleanDigits) {
    return { candidates: [], topWord: null };
  }

  const blockedSet = buildBlockedSet(blockedWords);
  const index = getXt9Index(lang);
  const { words, t9Exact, t9Children, t9BestWords } = index;
  const staticBigrams = lang === 'ru' ? RU_BIGRAMS : EN_BIGRAMS;
  const prevLower = prevWord.trim().toLowerCase();
  const staticNext = prevLower ? staticBigrams[prevLower] ?? [] : [];
  const learnedNext = learnedBigrams?.[prevLower] ?? {};

  const formatWord = (raw: string, preserveOriginalCase = false): string => {
    if (!raw) return raw;
    if (shiftMode === 'caps') return raw.toUpperCase();
    if (shiftMode === 'once') return raw[0].toUpperCase() + raw.slice(1);
    return preserveOriginalCase ? raw : raw.toLowerCase();
  };

  const bestByLower = new Map<
    string,
    { word: string; score: number; exactLength: boolean; source: 'ai' | 'learned' | 'local' }
  >();

  const pushCandidate = (
    rawWord: string,
    baseScore: number,
    exactLength: boolean,
    source: 'ai' | 'learned' | 'local',
    preserveCase = false
  ) => {
    const clean = rawWord.trim();
    if (!clean) return;
    const wl = clean.toLowerCase();
    if (blockedSet.has(wl)) return;
    let bonus = 0;
    const sIdx = staticNext.indexOf(wl);
    if (sIdx !== -1) bonus += Math.max(4, 15 - sIdx * 2);
    const lCnt = learnedNext[wl] ?? 0;
    if (lCnt > 0) bonus += Math.min(22, 8 + lCnt * 4);
    const total = baseScore + bonus + (exactLength ? 25 : 0);
    const prev = bestByLower.get(wl);
    if (!prev || total > prev.score) {
      bestByLower.set(wl, {
        word: formatWord(clean, preserveCase),
        score: total,
        exactLength,
        source,
      });
    }
  };

  // 1. AI Suggestions matching active T9 digit sequence
  aiSuggestions.forEach((aiRaw, idx) => {
    const single = aiRaw.trim();
    if (!single || single.includes(' ')) return;
    const d = wordToT9Digits(single, lang);
    if (!d) return;
    if (d === cleanDigits) {
      pushCandidate(single, 108 - idx * 3, true, 'ai');
    } else if (d.startsWith(cleanDigits)) {
      pushCandidate(single, 88 - idx * 3, false, 'ai');
    }
  });

  // 2. Contact names & learned words & external words
  contactNames.forEach((name, idx) => {
    const d = wordToT9Digits(name, lang);
    if (!d) return;
    if (d === cleanDigits) {
      pushCandidate(name, 98 - idx * 0.1, true, 'local', true);
    } else if (d.startsWith(cleanDigits)) {
      pushCandidate(name, 78 - idx * 0.1, false, 'local', true);
    }
  });

  learnedWords.forEach((w, idx) => {
    const d = wordToT9Digits(w, lang);
    if (!d) return;
    if (d === cleanDigits) {
      pushCandidate(w, 102 - idx * 0.08, true, 'learned');
    } else if (d.startsWith(cleanDigits)) {
      pushCandidate(w, 82 - idx * 0.08, false, 'learned');
    }
  });

  externalWords.slice(0, 400).forEach((w, idx) => {
    const d = wordToT9Digits(w, lang);
    if (!d) return;
    if (d === cleanDigits) {
      pushCandidate(w, 94 - idx * 0.05, true, 'local');
    } else if (d.startsWith(cleanDigits)) {
      pushCandidate(w, 74 - idx * 0.05, false, 'local');
    }
  });

  // 3. Exact lexicon matches via O(1) HashMap
  const exactIndices = t9Exact.get(cleanDigits);
  if (exactIndices) {
    for (let i = 0; i < exactIndices.length; i++) {
      const wi = exactIndices[i];
      const freqScore = 96 - Math.min(18, Math.log10(wi + 2) * 3.8);
      pushCandidate(words[wi], freqScore, true, 'local');
    }
  }

  // 4. Prefix completions via O(digits.length) 8-way Digit Trie
  let curNode = 0;
  for (let i = 0; i < cleanDigits.length; i++) {
    const dIdx = cleanDigits.charCodeAt(i) - 50;
    if (dIdx < 0 || dIdx > 7) {
      curNode = -1;
      break;
    }
    curNode = t9Children[curNode][dIdx];
    if (curNode === -1) break;
  }
  if (curNode !== -1) {
    const bestIndices = t9BestWords[curNode];
    for (let i = 0; i < bestIndices.length; i++) {
      const wi = bestIndices[i];
      const w = words[wi];
      if (w.length === cleanDigits.length) continue;
      const freqScore = 76 - Math.min(18, Math.log10(wi + 2) * 3.5);
      pushCandidate(w, freqScore, false, 'local');
    }
  }

  const sorted = Array.from(bestByLower.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    candidates: sorted,
    topWord: sorted[0]?.word ?? null,
  };
}
