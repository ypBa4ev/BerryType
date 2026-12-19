export interface TextShortcut {
  id: string;
  trigger: string;
  replacement: string;
}

export const TEXT_SHORTCUTS_STORAGE_KEY = 'berrytype_text_shortcuts_v1';
export const MAX_SHORTCUTS = 200;
export const MAX_TRIGGER_LEN = 32;
export const MAX_REPLACEMENT_LEN = 500;

export const DEFAULT_TEXT_SHORTCUTS: TextShortcut[] = [
  { id: 'sc-priv', trigger: 'прив', replacement: 'Привет, как дела?' },
  { id: 'sc-email', trigger: 'почт', replacement: 'example@mail.ru' },
  { id: 'sc-phone', trigger: 'тел', replacement: '+7 (999) 000-00-00' },
  { id: 'sc-addr', trigger: 'адр', replacement: 'Москва, ул. Примерная, 1' },
  { id: 'sc-sps', trigger: 'спс', replacement: 'Спасибо большое!' },
  { id: 'sc-br', trigger: 'br', replacement: 'Best regards,' },
];

export function normalizeShortcutTrigger(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .slice(0, MAX_TRIGGER_LEN);
}

export function normalizeShortcutReplacement(raw: string): string {
  return raw.trim().slice(0, MAX_REPLACEMENT_LEN);
}

export function sanitizeTextShortcuts(raw: unknown): TextShortcut[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_TEXT_SHORTCUTS.map((s) => ({ ...s }));
  }
  const seen = new Set<string>();
  const out: TextShortcut[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const trigger = normalizeShortcutTrigger(String(rec.trigger ?? ''));
    const replacement = normalizeShortcutReplacement(String(rec.replacement ?? ''));
    if (!trigger || !replacement || seen.has(trigger)) continue;
    seen.add(trigger);
    out.push({
      id:
        typeof rec.id === 'string' && rec.id.trim().length > 0
          ? rec.id.trim()
          : `sc-${trigger}`,
      trigger,
      replacement,
    });
    if (out.length >= MAX_SHORTCUTS) break;
  }
  return out;
}

export function loadTextShortcuts(): TextShortcut[] {
  try {
    const raw = localStorage.getItem(TEXT_SHORTCUTS_STORAGE_KEY);
    if (!raw) return DEFAULT_TEXT_SHORTCUTS.map((s) => ({ ...s }));
    return sanitizeTextShortcuts(JSON.parse(raw));
  } catch {
    return DEFAULT_TEXT_SHORTCUTS.map((s) => ({ ...s }));
  }
}

export function saveTextShortcuts(list: TextShortcut[]): void {
  try {
    localStorage.setItem(TEXT_SHORTCUTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertTextShortcut(
  list: TextShortcut[],
  triggerRaw: string,
  replacementRaw: string
): { list: TextShortcut[]; saved: TextShortcut | null; error: string | null } {
  const trigger = normalizeShortcutTrigger(triggerRaw);
  const replacement = normalizeShortcutReplacement(replacementRaw);
  if (!trigger) {
    return { list, saved: null, error: 'Введите короткий триггер без пробелов' };
  }
  if (!replacement) {
    return { list, saved: null, error: 'Введите текст подстановки' };
  }
  const existingIdx = list.findIndex((item) => item.trigger === trigger);
  if (existingIdx >= 0) {
    const updated: TextShortcut = {
      ...list[existingIdx],
      trigger,
      replacement,
    };
    const next = list.slice();
    next[existingIdx] = updated;
    return { list: next, saved: updated, error: null };
  }
  if (list.length >= MAX_SHORTCUTS) {
    return {
      list,
      saved: null,
      error: `Достигнут лимит в ${MAX_SHORTCUTS} сокращений`,
    };
  }
  const created: TextShortcut = {
    id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    trigger,
    replacement,
  };
  return { list: [created, ...list], saved: created, error: null };
}

export function removeTextShortcut(
  list: TextShortcut[],
  id: string
): TextShortcut[] {
  return list.filter((item) => item.id !== id);
}

/**
 * Matches an active word before cursor against configured text shortcuts.
 * Preserves capitalization for plain words when the trigger starts with an uppercase letter,
 * without mutating emails, URLs, or strings starting with symbols/digits.
 */
export function resolveTextShortcut(
  word: string,
  shortcuts: TextShortcut[]
): { shortcut: TextShortcut; replacement: string } | null {
  const trimmed = word.trim();
  if (!trimmed || shortcuts.length === 0) return null;
  const key = trimmed.toLowerCase();
  const match = shortcuts.find((item) => item.trigger === key);
  if (!match) return null;

  let replacement = match.replacement;
  const firstTyped = trimmed[0];
  const looksLikeEmailOrUrl =
    replacement.includes('@') ||
    replacement.includes('://') ||
    replacement.startsWith('http');
  if (
    !looksLikeEmailOrUrl &&
    firstTyped &&
    firstTyped === firstTyped.toUpperCase() &&
    firstTyped !== firstTyped.toLowerCase() &&
    replacement.length > 0
  ) {
    const firstRep = replacement[0];
    if (firstRep !== firstRep.toUpperCase()) {
      replacement = firstRep.toUpperCase() + replacement.slice(1);
    }
  }

  return { shortcut: match, replacement };
}
