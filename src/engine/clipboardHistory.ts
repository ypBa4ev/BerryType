export interface ClipboardEntry {
  text: string;
  pinned: boolean;
  updatedAt: number;
}

export const DEFAULT_MAX_UNPINNED_CLIPBOARD = 15;

export function normalizeClipboardEntries(
  raw: unknown,
  now = Date.now()
): ClipboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: ClipboardEntry[] = [];

  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    let text = '';
    let pinned = false;
    let updatedAt = now - i;

    if (typeof item === 'string') {
      text = item.trim();
    } else if (item && typeof item === 'object') {
      const obj = item as Partial<ClipboardEntry>;
      if (typeof obj.text === 'string') {
        text = obj.text.trim();
      }
      pinned = Boolean(obj.pinned);
      if (typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)) {
        updatedAt = obj.updatedAt;
      }
    }

    if (!text || seen.has(text)) continue;
    seen.add(text);
    normalized.push({ text, pinned, updatedAt });
  }

  return sortClipboardEntries(normalized);
}

export function sortClipboardEntries(
  entries: ClipboardEntry[]
): ClipboardEntry[] {
  const pinned: ClipboardEntry[] = [];
  const unpinned: ClipboardEntry[] = [];
  for (const entry of entries) {
    if (entry.pinned) pinned.push(entry);
    else unpinned.push(entry);
  }
  return [...pinned, ...unpinned];
}

export function pushClipboardEntry(
  entries: ClipboardEntry[],
  rawText: string,
  maxUnpinned = DEFAULT_MAX_UNPINNED_CLIPBOARD,
  now = Date.now()
): ClipboardEntry[] {
  const clean = rawText.trim();
  if (!clean) return entries;

  const existing = entries.find((e) => e.text === clean);
  if (existing?.pinned) {
    const updatedPinned = entries.map((e) =>
      e.text === clean ? { ...e, updatedAt: now } : e
    );
    return sortClipboardEntries(updatedPinned);
  }

  const pinned = entries.filter((e) => e.pinned);
  const unpinned = entries.filter((e) => !e.pinned && e.text !== clean);
  const nextUnpinned = [
    { text: clean, pinned: false, updatedAt: now },
    ...unpinned,
  ].slice(0, maxUnpinned);

  return [...pinned, ...nextUnpinned];
}

export function togglePinClipboardEntry(
  entries: ClipboardEntry[],
  text: string,
  now = Date.now()
): ClipboardEntry[] {
  const clean = text.trim();
  if (!clean) return entries;

  const exists = entries.some((e) => e.text === clean);
  if (!exists) {
    return sortClipboardEntries([
      { text: clean, pinned: true, updatedAt: now },
      ...entries,
    ]);
  }

  const toggled = entries.map((e) =>
    e.text === clean ? { ...e, pinned: !e.pinned, updatedAt: now } : e
  );
  return sortClipboardEntries(toggled);
}

export function addPinnedClipboardTemplate(
  entries: ClipboardEntry[],
  rawText: string,
  now = Date.now()
): ClipboardEntry[] {
  const clean = rawText.trim();
  if (!clean) return entries;

  const withoutDup = entries.filter((e) => e.text !== clean);
  return sortClipboardEntries([
    { text: clean, pinned: true, updatedAt: now },
    ...withoutDup,
  ]);
}

export function removeClipboardEntry(
  entries: ClipboardEntry[],
  text: string
): ClipboardEntry[] {
  return entries.filter((e) => e.text !== text);
}

export function clearUnpinnedClipboardEntries(
  entries: ClipboardEntry[]
): ClipboardEntry[] {
  return entries.filter((e) => e.pinned);
}

export const CLIPBOARD_TEMPLATE_VARIABLES = [
  '{date}',
  '{time}',
  '{datetime}',
  '{year}',
  '{weekday}',
] as const;

const TEMPLATE_VAR_RE = /\{(date|time|datetime|year|weekday)\}/i;
const TEMPLATE_VAR_GLOBAL_RE = /\{(date|time|datetime|year|weekday)\}/gi;
const RU_WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function hasTemplateVariables(text: string): boolean {
  return TEMPLATE_VAR_RE.test(text);
}

export function expandClipboardTemplate(
  text: string,
  now: Date = new Date(),
  lang: 'ru' | 'en' = 'ru'
): string {
  if (!hasTemplateVariables(text)) return text;
  const dd = pad2(now.getDate());
  const mm = pad2(now.getMonth() + 1);
  const yyyy = String(now.getFullYear());
  const hh = pad2(now.getHours());
  const min = pad2(now.getMinutes());
  const dateStr = `${dd}.${mm}.${yyyy}`;
  const timeStr = `${hh}:${min}`;
  const weekday =
    lang === 'en' ? EN_WEEKDAYS[now.getDay()] : RU_WEEKDAYS[now.getDay()];

  return text.replace(TEMPLATE_VAR_GLOBAL_RE, (match, token: string) => {
    switch (token.toLowerCase()) {
      case 'date':
        return dateStr;
      case 'time':
        return timeStr;
      case 'datetime':
        return `${dateStr} ${timeStr}`;
      case 'year':
        return yyyy;
      case 'weekday':
        return weekday;
      default:
        return match;
    }
  });
}

