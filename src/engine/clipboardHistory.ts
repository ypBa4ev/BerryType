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

export const CLIPBOARD_TTL_OPTIONS = [
  { hours: 1, label: '1 ч' },
  { hours: 6, label: '6 ч' },
  { hours: 24, label: '24 ч' },
  { hours: 168, label: '7 дн' },
  { hours: 0, label: 'Выкл' },
] as const;

export const DEFAULT_CLIPBOARD_TTL_HOURS = 24;
const VALID_CLIPBOARD_TTL_HOURS = new Set<number>(
  CLIPBOARD_TTL_OPTIONS.map((o) => o.hours)
);
const MS_PER_HOUR = 3_600_000;

export type SensitiveClipboardKind = 'card' | 'otp';

export function normalizeClipboardTtlHours(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_CLIPBOARD_TTL_HOURS;
  }
  const rounded = Math.round(raw);
  return VALID_CLIPBOARD_TTL_HOURS.has(rounded)
    ? rounded
    : DEFAULT_CLIPBOARD_TTL_HOURS;
}

export function pruneExpiredClipboardEntries(
  entries: ClipboardEntry[],
  ttlHours: number,
  now = Date.now()
): ClipboardEntry[] {
  const safeTtl = normalizeClipboardTtlHours(ttlHours);
  if (safeTtl <= 0) return entries;
  const cutoff = now - safeTtl * MS_PER_HOUR;
  const filtered = entries.filter((e) => {
    if (e.pinned) return true;
    // Keep entries without a valid timestamp rather than dropping them unexpectedly
    if (!Number.isFinite(e.updatedAt) || e.updatedAt <= 0) return true;
    return e.updatedAt >= cutoff;
  });
  return filtered.length === entries.length ? entries : filtered;
}

export function isValidLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const PURE_CARD_CHARS_RE = /^\d[\d\s\-\u00A0]{11,30}\d$/;
const CARD_CANDIDATE_RE = /(?<![+\d])(?:\d[\s\-\u00A0]?){12,18}\d(?!\d)/g;

export function isLikelyCardNumber(raw: string): boolean {
  const clean = raw.trim();
  if (!clean || clean.length > 64) return false;
  if (PURE_CARD_CHARS_RE.test(clean)) {
    const digits = clean.replace(/\D/g, '');
    if (isValidLuhn(digits)) return true;
  }
  // Short context like "Карта 4242 4242 4242 4242" or "Card: 4532-..."
  const matches = clean.match(CARD_CANDIDATE_RE);
  if (!matches) return false;
  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    if (isValidLuhn(digits)) return true;
  }
  return false;
}

const BARE_OTP_RE = /^\d{4,8}$/;
const SPACED_OTP_RE = /^\d{3}[\s\-\u00A0]\d{3}$/;
const OTP_KEYWORD_RE =
  /(?:^|[^\p{L}\d])(?:код|парол[ья]|otp|2fa|sms|pin|пин|подтвержд\p{L}*|никому не сообщ\p{L}*|verification code|security code|auth code|one[- ]time|do not share)(?:$|[^\p{L}\d])/iu;
const OTP_TOKEN_RE = /(?<![+\d])(?:\d{3}[\s\-\u00A0]\d{3}|\d{4,8})(?!\d)/;

export function isLikelyOtpCode(raw: string): boolean {
  const clean = raw.trim();
  if (!clean || clean.length > 80) return false;

  if (BARE_OTP_RE.test(clean)) {
    // Avoid blocking plain 4-digit calendar years (e.g. "2026")
    if (clean.length === 4) {
      const year = Number(clean);
      if (year >= 1900 && year <= 2099) return false;
    }
    return true;
  }

  if (SPACED_OTP_RE.test(clean)) return true;

  if (OTP_KEYWORD_RE.test(clean) && OTP_TOKEN_RE.test(clean)) {
    return true;
  }

  return false;
}

export function detectSensitiveClipboardKind(
  raw: string
): SensitiveClipboardKind | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (isLikelyCardNumber(clean)) return 'card';
  if (isLikelyOtpCode(clean)) return 'otp';
  return null;
}

export const QUICK_PASTE_TTL_MS = 60_000;
export const QUICK_PASTE_MAX_CHARS = 2_000;
const QUICK_PASTE_FUTURE_SKEW_MS = 5_000;
const URL_QUICK_PASTE_RE = /^(?:https?:\/\/|www\.)\S+$/i;
const URL_PREFIX_STRIP_RE = /^https?:\/\/(?:www\.)?|^www\./i;

export type QuickPasteKind = 'otp' | 'card' | 'url' | 'text';

export interface QuickPasteClip {
  text: string;
  copiedAt: number;
  kind: QuickPasteKind;
}

export function classifyQuickPasteKind(raw: string): QuickPasteKind {
  const clean = raw.trim();
  if (!clean) return 'text';
  if (isLikelyCardNumber(clean)) return 'card';
  if (isLikelyOtpCode(clean)) return 'otp';
  if (URL_QUICK_PASTE_RE.test(clean)) return 'url';
  return 'text';
}

export function createQuickPasteClip(
  raw: string,
  copiedAt = Date.now()
): QuickPasteClip | null {
  const clean = raw.trim();
  if (!clean || clean.length > QUICK_PASTE_MAX_CHARS) return null;
  if (!Number.isFinite(copiedAt) || copiedAt <= 0) return null;
  return {
    text: clean,
    copiedAt,
    kind: classifyQuickPasteKind(clean),
  };
}

export function isQuickPasteFresh(
  copiedAt: number,
  now = Date.now(),
  ttlMs = QUICK_PASTE_TTL_MS
): boolean {
  if (!Number.isFinite(copiedAt) || copiedAt <= 0 || ttlMs <= 0) return false;
  const age = now - copiedAt;
  return age >= -QUICK_PASTE_FUTURE_SKEW_MS && age < ttlMs;
}

export function getQuickPasteRemainingMs(
  copiedAt: number,
  now = Date.now(),
  ttlMs = QUICK_PASTE_TTL_MS
): number {
  if (!isQuickPasteFresh(copiedAt, now, ttlMs)) return 0;
  return Math.max(0, Math.min(ttlMs, copiedAt + ttlMs - now));
}

function truncateChipPreview(value: string, maxChars: number): string {
  const safeMax = Math.max(4, maxChars);
  const chars = Array.from(value);
  if (chars.length <= safeMax) return value;
  return `${chars.slice(0, safeMax).join('').trimEnd()}…`;
}

function extractCardLast4(raw: string): string | null {
  const clean = raw.trim();
  if (PURE_CARD_CHARS_RE.test(clean)) {
    const digits = clean.replace(/\D/g, '');
    if (isValidLuhn(digits)) return digits.slice(-4);
  }
  const matches = clean.match(CARD_CANDIDATE_RE);
  if (!matches) return null;
  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    if (isValidLuhn(digits)) return digits.slice(-4);
  }
  return null;
}

export function formatQuickPasteChipLabel(
  raw: string,
  kind: QuickPasteKind = classifyQuickPasteKind(raw),
  maxChars = 18
): string {
  const clean = raw.trim();
  if (kind === 'card') {
    const last4 = extractCardLast4(clean);
    return last4 ? `Вставить •••• ${last4}` : 'Вставить карту';
  }
  if (kind === 'otp') {
    const match = clean.match(OTP_TOKEN_RE);
    const token = match ? match[0].trim() : truncateChipPreview(clean.replace(/\s+/g, ' '), maxChars);
    return `Код: ${token}`;
  }
  if (kind === 'url') {
    const stripped = clean.replace(URL_PREFIX_STRIP_RE, '').replace(/\s+/g, ' ');
    return `Вставить ${truncateChipPreview(stripped, maxChars)}`;
  }
  const collapsed = clean.replace(/\s+/g, ' ');
  return `Вставить ${truncateChipPreview(collapsed, maxChars)}`;
}

export function canShowQuickPasteInField(params: {
  fieldKind: string;
  isIncognito: boolean;
  clipKind: QuickPasteKind;
}): boolean {
  if (params.fieldKind === 'password' || params.isIncognito) return false;
  if (params.fieldKind === 'otp') return params.clipKind === 'otp';
  return true;
}

export type ClipboardFilterMode = 'all' | 'pinned' | 'email' | 'url';

const EMAIL_ADDRESS_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function isMailtoUri(raw: string): boolean {
  const clean = raw.trim();
  if (!/^mailto:/i.test(clean)) return false;
  return extractEmailAddress(clean) !== null;
}

export function extractEmailAddress(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  let candidate = clean;
  if (/^mailto:/i.test(clean)) {
    const withoutScheme = clean.slice('mailto:'.length).split('?')[0].split('#')[0];
    try {
      candidate = decodeURIComponent(withoutScheme).trim();
    } catch {
      candidate = withoutScheme.trim();
    }
  }
  return EMAIL_ADDRESS_RE.test(candidate) ? candidate : null;
}

export function buildMailtoUri(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (isMailtoUri(clean)) return clean;
  const email = extractEmailAddress(clean);
  return email ? `mailto:${email}` : null;
}

export function isLikelyUrlEntry(raw: string): boolean {
  const clean = raw.trim();
  if (!clean || /\s/.test(clean)) return false;
  return URL_QUICK_PASTE_RE.test(clean);
}

export function filterClipboardEntries(
  entries: ClipboardEntry[],
  query: string,
  mode: ClipboardFilterMode = 'all'
): ClipboardEntry[] {
  const q = query.trim().toLowerCase();
  const isEmailAlias =
    q === 'mailto' || q === 'mailto:' || q === 'email' || q === 'почта';
  const isUrlAlias = q === 'url' || q === 'ссылка' || q === 'ссылки';

  return entries.filter((entry) => {
    const isEmail = extractEmailAddress(entry.text) !== null;
    const isUrl = isLikelyUrlEntry(entry.text);

    if (mode === 'pinned' && !entry.pinned) return false;
    if (mode === 'email' && !isEmail) return false;
    if (mode === 'url' && !isUrl) return false;

    if (!q) return true;
    if (entry.text.toLowerCase().includes(q)) return true;
    if (isEmailAlias && isEmail) return true;
    if (isUrlAlias && isUrl) return true;
    return false;
  });
}


