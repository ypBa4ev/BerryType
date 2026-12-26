/**
 * Pure translation provider resolution, fallback chain builder,
 * and safe Google Translate response parser (shared across Web & server).
 */

export type TranslatorProviderId = 'ai' | 'google_web' | 'mlkit';
export type TranslatorPriority = 'ai_first' | 'online_first' | 'offline_first';

export interface TranslatorConfig {
  translatorEnabled: boolean;
  translatorAiEnabled: boolean;
  translatorGoogleWebEnabled: boolean;
  translatorMlKitEnabled: boolean;
  translatorPriority: TranslatorPriority;
  translatorExternalIntentEnabled: boolean;
}

export interface TranslatorChainContext {
  platform: 'web' | 'android';
  aiAllowed: boolean;
  hasGeminiKey: boolean;
}

export function normalizeTranslatorPriority(raw: unknown): TranslatorPriority {
  if (raw === 'online_first' || raw === 'offline_first' || raw === 'ai_first') {
    return raw;
  }
  return 'ai_first';
}

export function getTranslatorProviderOrder(
  priority: TranslatorPriority
): TranslatorProviderId[] {
  switch (priority) {
    case 'online_first':
      return ['google_web', 'ai', 'mlkit'];
    case 'offline_first':
      return ['mlkit', 'google_web', 'ai'];
    case 'ai_first':
    default:
      return ['ai', 'google_web', 'mlkit'];
  }
}

export function getTranslatorProviderLabel(provider: TranslatorProviderId): string {
  switch (provider) {
    case 'ai':
      return 'Gemini';
    case 'google_web':
      return 'Google';
    case 'mlkit':
      return 'ML Kit';
  }
}

export function buildTranslatorChain(
  config: TranslatorConfig,
  ctx: TranslatorChainContext
): TranslatorProviderId[] {
  if (!config.translatorEnabled) return [];
  const ordered = getTranslatorProviderOrder(config.translatorPriority);
  const out: TranslatorProviderId[] = [];
  for (const id of ordered) {
    if (id === 'ai') {
      if (config.translatorAiEnabled && ctx.aiAllowed && ctx.hasGeminiKey) {
        out.push('ai');
      }
    } else if (id === 'google_web') {
      if (config.translatorGoogleWebEnabled) {
        out.push('google_web');
      }
    } else if (id === 'mlkit') {
      if (config.translatorMlKitEnabled && ctx.platform === 'android') {
        out.push('mlkit');
      }
    }
  }
  return out;
}

export function formatTranslatorChainLabel(chain: TranslatorProviderId[]): string {
  if (chain.length === 0) return 'Нет активных движков';
  return chain.map(getTranslatorProviderLabel).join(' → ');
}

/**
 * Safely parses the nested array response from
 * https://translate.googleapis.com/translate_a/single?client=gtx...
 */
export function parseGoogleTranslateResponse(raw: unknown): string | null {
  if (!Array.isArray(raw) || !Array.isArray(raw[0])) return null;
  const segments: string[] = [];
  for (const part of raw[0]) {
    if (Array.isArray(part) && typeof part[0] === 'string') {
      segments.push(part[0]);
    }
  }
  const joined = segments.join('').trim();
  return joined.length > 0 ? joined : null;
}

/**
 * Builds an encoded HTTPS URL for opening Google Translate externally.
 */
export function buildGoogleTranslateWebUrl(
  text: string,
  source: 'ru' | 'en' | 'auto',
  target: 'ru' | 'en'
): string {
  const params = new URLSearchParams({
    sl: source,
    tl: target,
    text: text.trim().slice(0, 800),
    op: 'translate',
  });
  return `https://translate.google.com/?${params.toString()}`;
}

export const TRANSLATION_CACHE_MAX_ENTRIES = 40;
export const TRANSLATION_CACHE_TTL_MS = 30 * 60_000;

export interface CachedTranslationEntry {
  translatedText: string;
  detectedSourceLang: 'ru' | 'en';
  targetLang: 'ru' | 'en';
  usedProvider: TranslatorProviderId;
  usedModel?: string | null;
  fallbackFromModel?: string | null;
  modelFallbackReason?: string | null;
  fallbackReason?: string | null;
}

/**
 * Builds a deterministic cache key for a translation request so identical
 * text/direction/engine/model combinations return instantaneously without hitting APIs.
 */
export function buildTranslationCacheKey(params: {
  text: string;
  sourceLang: 'auto' | 'ru' | 'en';
  targetLang: 'ru' | 'en';
  chain: readonly TranslatorProviderId[];
  model?: string | null;
  autoFallback?: boolean;
}): string {
  const normText = params.text.trim().replace(/[ \t]+/g, ' ').slice(0, 800);
  const includesAi = params.chain.includes('ai');
  const modelKey = includesAi ? (params.model ?? '') : '';
  const fallbackKey = includesAi ? (params.autoFallback ? 1 : 0) : 0;
  return JSON.stringify([
    params.sourceLang,
    params.targetLang,
    params.chain.join(','),
    modelKey,
    fallbackKey,
    normText,
  ]);
}

interface TranslationCacheRecord {
  value: CachedTranslationEntry;
  expiresAt: number;
}

/**
 * Bounded LRU cache with TTL for recent translation pairs.
 */
export class TranslationLruCache {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly map = new Map<string, TranslationCacheRecord>();

  constructor(
    maxEntries = TRANSLATION_CACHE_MAX_ENTRIES,
    ttlMs = TRANSLATION_CACHE_TTL_MS
  ) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, nowMs = Date.now()): CachedTranslationEntry | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (nowMs > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: CachedTranslationEntry, nowMs = Date.now()): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, { value, expiresAt: nowMs + this.ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

export function resolveTranslateInitialText(
  selectedText: string | null | undefined,
  draftText: string | null | undefined,
  maxLen = 600
): { text: string; fromSelection: boolean } {
  const cleanSelected = (selectedText ?? '').trim();
  if (cleanSelected.length > 0) {
    return { text: cleanSelected.slice(0, maxLen), fromSelection: true };
  }
  return { text: (draftText ?? '').trim().slice(-maxLen), fromSelection: false };
}

export function formatSelectionTranslateChipLabel(
  selectedText: string,
  maxChars = 22
): string {
  const compact = selectedText.trim().replace(/\s+/g, ' ');
  if (compact.length === 0) return 'Перевести';
  const snippet =
    compact.length > maxChars
      ? `${compact.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`
      : compact;
  return `Перевести «${snippet}»`;
}

export function shouldShowSelectionTranslateChip(params: {
  selectedText: string | null | undefined;
  translatorEnabled: boolean;
  fieldKind?: string;
}): boolean {
  if (!params.translatorEnabled) return false;
  if (params.fieldKind === 'password' || params.fieldKind === 'otp') return false;
  const clean = (params.selectedText ?? '').trim();
  if (clean.length === 0) return false;
  return /[A-Za-zА-Яа-яЁё]/.test(clean);
}

