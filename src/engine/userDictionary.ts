import type { LanguageCode } from './keyboardLayouts';

export type DictionaryLanguage = LanguageCode | 'all';
export type DictionarySourceType = 'file' | 'url' | 'custom' | 'pack';

export interface ExternalDictionary {
  id: string;
  name: string;
  lang: DictionaryLanguage;
  enabled: boolean;
  words: string[];
  sourceType: DictionarySourceType;
  sourceLabel?: string;
  updatedAt: number;
}

export const EXTERNAL_DICTS_STORAGE_KEY = 'berrytype_external_dicts_v1';
export const BLOCKED_WORDS_STORAGE_KEY = 'berrytype_blocked_words_v1';
export const MAX_EXTERNAL_DICT_WORDS = 2_000_000;
export const MAX_BLOCKED_WORDS = 300;

export function normalizeBlockedWord(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .toLowerCase();
  if (cleaned.length < 2 || cleaned.length > 48) return null;
  if (/\s/.test(cleaned)) return null;
  return cleaned;
}

export function buildBlockedSet(words?: readonly string[]): Set<string> {
  const out = new Set<string>();
  if (!words || words.length === 0) return out;
  for (const w of words) {
    const norm = normalizeBlockedWord(w);
    if (norm) out.add(norm);
  }
  return out;
}

export function addBlockedWord(
  list: string[],
  raw: string,
  maxItems = MAX_BLOCKED_WORDS
): { next: string[]; added: string | null } {
  const norm = normalizeBlockedWord(raw);
  if (!norm) return { next: list, added: null };
  const filtered = list.filter((w) => w.trim().toLowerCase() !== norm);
  return {
    next: [norm, ...filtered].slice(0, maxItems),
    added: norm,
  };
}

export function removeBlockedWord(list: string[], raw: string): string[] {
  const norm = normalizeBlockedWord(raw) ?? raw.trim().toLowerCase();
  if (!norm) return list;
  return list.filter((w) => w.trim().toLowerCase() !== norm);
}

export function normalizeDictionaryWord(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^[^a-zA-Zа-яА-ЯёЁ]+|[^a-zA-Zа-яА-ЯёЁ]+$/g, '')
    .toLowerCase();
  if (trimmed.length < 2 || trimmed.length > 48) return null;
  if (/\s/.test(trimmed)) return null;
  if (!/^[a-zA-Zа-яА-ЯёЁ'-]+$/.test(trimmed)) return null;
  const letterCount = trimmed.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, '').length;
  if (letterCount < 2) return null;
  return trimmed;
}

function collectFromUnknownJson(value: unknown, out: string[]): void {
  if (typeof value === 'string') {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') {
        out.push(item);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const candidate = obj.word ?? obj.term ?? obj.text ?? obj.value;
        if (typeof candidate === 'string') out.push(candidate);
      }
    }
    return;
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const listCandidate = obj.words ?? obj.terms ?? obj.dictionary ?? obj.entries;
    if (Array.isArray(listCandidate)) {
      collectFromUnknownJson(listCandidate, out);
      return;
    }
    for (const key of Object.keys(obj)) {
      out.push(key);
    }
  }
}

export function parseDictionaryContent(
  rawText: string,
  filename?: string,
  maxWords: number = MAX_EXTERNAL_DICT_WORDS
): string[] {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  const cap = Math.max(1, Math.round(maxWords));
  const lowerName = (filename ?? '').toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];

  const pushToken = (token: string) => {
    if (result.length >= cap) return;
    const norm = normalizeDictionaryWord(token);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    result.push(norm);
  };

  // 1. JSON format: ["word", ...] or { words: [...] } or { "word": freq }
  if (
    lowerName.endsWith('.json') ||
    trimmed.startsWith('[') ||
    trimmed.startsWith('{')
  ) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const rawTokens: string[] = [];
      collectFromUnknownJson(parsed, rawTokens);
      for (const token of rawTokens) pushToken(token);
      if (result.length > 0) return result;
    } catch {
      // Fall through to text parsing if not valid JSON
    }
  }

  const lines = trimmed.split(/\r?\n/);
  const isDicFormat =
    lowerName.endsWith('.dic') ||
    (lines.length > 1 &&
      /^\d+$/.test(lines[0].trim()) &&
      lines.slice(1, 6).some((l) => l.includes('/')));
  const isTabularFormat =
    lowerName.endsWith('.csv') || lowerName.endsWith('.tsv');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (i === 0 && /^\d+$/.test(line)) continue; // Hunspell word count header
    if (line.startsWith('#') || line.startsWith('//')) continue;

    if (isDicFormat) {
      // Hunspell entry: "слово/ABC morphological_tag" -> "слово"
      const primary = line.split(/\s+/)[0]?.split('/')[0] ?? '';
      pushToken(primary);
      continue;
    }

    if (isTabularFormat) {
      const cells = line.split(/[\t,;]+/);
      const firstCell = (cells[0] ?? '').replace(/^["']|["']$/g, '').trim();
      if (
        i === 0 &&
        ['word', 'words', 'term', 'слово', 'слова'].includes(
          firstCell.toLowerCase()
        )
      ) {
        continue;
      }
      for (const cell of cells) {
        const cleaned = cell.replace(/^["']|["']$/g, '').trim();
        if (cleaned) pushToken(cleaned);
      }
      continue;
    }

    // Plain text / pasted list
    const tokens = line.split(/[\s,;|\t]+/);
    for (const token of tokens) {
      pushToken(token);
    }
  }

  return result;
}

export function detectDictionaryLanguage(words: string[]): DictionaryLanguage {
  let ruCount = 0;
  let enCount = 0;
  const sample = words.slice(0, 120);
  for (const w of sample) {
    if (/[а-яА-ЯёЁ]/.test(w)) ruCount++;
    if (/[a-zA-Z]/.test(w)) enCount++;
  }
  const total = ruCount + enCount;
  if (total === 0) return 'all';
  if (ruCount >= 2 && enCount >= 2 && Math.min(ruCount, enCount) / total >= 0.2) {
    return 'all';
  }
  return ruCount >= enCount ? 'ru' : 'en';
}

export function collectActiveExternalWords(
  dicts: ExternalDictionary[],
  lang: LanguageCode
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const dict of dicts) {
    if (!dict.enabled) continue;
    if (dict.lang !== 'all' && dict.lang !== lang) continue;
    for (const raw of dict.words) {
      const norm = normalizeDictionaryWord(raw);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

export const BUILTIN_EXTERNAL_DICT_PACKS: ExternalDictionary[] = [
  {
    id: 'pack-it-dev',
    name: 'IT и разработка',
    lang: 'all',
    enabled: true,
    sourceType: 'pack',
    sourceLabel: 'Встроенный набор',
    updatedAt: 1734200000000,
    words: [
      'репозиторий',
      'коммит',
      'деплой',
      'микросервис',
      'бэкенд',
      'фронтенд',
      'рефакторинг',
      'асинхронный',
      'контейнер',
      'кубернетес',
      'докер',
      'тайпскрипт',
      'котлин',
      'композиция',
      'пулреквест',
      'дебаггер',
      'профайлер',
      'кэширование',
      'вебхук',
      'линтинг',
      'пайплайн',
      'эндпоинт',
      'скриншот',
      'кластер',
      'миграция',
      'роутинг',
      'автотест',
      'фреймворк',
      'нейросеть',
      'промпт',
      'эмбеддинг',
      'токен',
      'инфраструктура',
      'валидация',
      'сериализация',
      'десериализация',
      'backend',
      'frontend',
      'refactor',
      'kubernetes',
      'typescript',
      'coroutine',
      'composable',
      'webhook',
      'endpoint',
      'payload',
      'middleware',
      'deploy',
      'hotfix',
      'linter',
      'changelog',
      'codebase',
      'repository',
      'pipeline',
    ],
  },
  {
    id: 'pack-medicine-ru',
    name: 'Медицина и фарма',
    lang: 'ru',
    enabled: true,
    sourceType: 'pack',
    sourceLabel: 'Встроенный набор',
    updatedAt: 1734200000000,
    words: [
      'терапевт',
      'кардиолог',
      'невролог',
      'анализы',
      'гемоглобин',
      'антибиотик',
      'рецепт',
      'дозировка',
      'симптомы',
      'профилактика',
      'диагностика',
      'вакцинация',
      'иммунитет',
      'томография',
      'ультразвук',
      'электрокардиограмма',
      'метаболизм',
      'витамины',
      'аллерголог',
      'педиатр',
      'эндокринолог',
      'ортопед',
      'офтальмолог',
      'стоматолог',
      'реабилитация',
      'физиотерапия',
      'ингаляция',
      'сатурация',
      'биохимия',
      'ферритин',
      'холестерин',
      'анамнез',
      'эпикриз',
      'госпитализация',
      'стационар',
      'поликлиника',
      'амбулаторно',
      'консультация',
      'противопоказания',
      'терапия',
    ],
  },
  {
    id: 'pack-business-ru',
    name: 'Бизнес и право',
    lang: 'ru',
    enabled: true,
    sourceType: 'pack',
    sourceLabel: 'Встроенный набор',
    updatedAt: 1734200000000,
    words: [
      'контрагент',
      'накладная',
      'реквизиты',
      'бухгалтерия',
      'счет-фактура',
      'доверенность',
      'арбитраж',
      'допсоглашение',
      'подписант',
      'претензия',
      'аудит',
      'дебиторка',
      'кредиторка',
      'дивиденды',
      'инвестиции',
      'капитализация',
      'оферта',
      'акцепт',
      'пролонгация',
      'расторжение',
      'неустойка',
      'юрисконсульт',
      'комплаенс',
      'тендер',
      'котировка',
      'бюджетирование',
      'рентабельность',
      'маржинальность',
      'франшиза',
      'эквайринг',
      'инкассация',
      'декларация',
      'налогообложение',
      'конфиденциальность',
      'субподряд',
      'лицензирование',
      'сертификация',
      'консолидация',
      'конверсия',
      'юрисдикция',
    ],
  },
];

const CONTACT_TOKEN_VALID_RE = /^[\p{L}'-]+$/u;
const CONTACT_LETTER_RE = /\p{L}/gu;
const CONTACT_EDGE_TRIM_RE = /^[^\p{L}]+|[^\p{L}]+$/gu;

export function parseContactDisplayNames(
  rawDisplayNames: string[],
  maxNames = 400
): string[] {
  const byLower = new Map<string, string>();
  for (const raw of rawDisplayNames) {
    if (!raw) continue;
    const parts = raw.split(/[\s,.;:()[\]"«»/\\|]+/);
    for (const part of parts) {
      const token = part.replace(CONTACT_EDGE_TRIM_RE, '');
      if (token.length < 2 || token.length > 40) continue;
      if (!CONTACT_TOKEN_VALID_RE.test(token)) continue;
      const letters = token.match(CONTACT_LETTER_RE);
      if (!letters || letters.length < 2) continue;

      const lower = token.toLowerCase();
      const existing = byLower.get(lower);
      if (!existing) {
        if (byLower.size >= maxNames) return Array.from(byLower.values());
        byLower.set(lower, token);
      } else if (existing === lower && token !== lower) {
        byLower.set(lower, token);
      }
    }
  }
  return Array.from(byLower.values());
}

