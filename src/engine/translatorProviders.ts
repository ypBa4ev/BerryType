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
