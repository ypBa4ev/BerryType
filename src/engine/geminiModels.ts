export type GeminiModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-helium'
  | 'gemini-4-hydrogen';

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  shortLabel: string;
  description: string;
  thinkingLevel: 'minimal' | 'low';
}

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-helium';

export const GEMINI_MODEL_OPTIONS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: 'Flash-Lite',
    description: 'Минимум задержки и расхода квоты — удобно для Free Tier',
    thinkingLevel: 'minimal',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    shortLabel: 'Helium',
    description: 'Баланс скорости и качества для подсказок и перевода',
    thinkingLevel: 'minimal',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    description: 'Точнее для контекста, формулировок и ИИ-правки',
    thinkingLevel: 'low',
  },
] as const;

const VALID_MODEL_SET = new Set<string>(GEMINI_MODEL_OPTIONS.map((m) => m.id));

const FALLBACK_ORDER: readonly GeminiModelId[] = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
];

export function normalizeGeminiModelId(raw: unknown): GeminiModelId {
  if (typeof raw !== 'string') return DEFAULT_GEMINI_MODEL;
  const trimmed = raw.trim();
  if (VALID_MODEL_SET.has(trimmed)) {
    return trimmed as GeminiModelId;
  }
  // Automatically migrate legacy retired 2.5 Flash selections to current default
  if (trimmed === 'gemini-2.5-flash' || trimmed === 'gemini-2.5-flash-lite') {
    return trimmed === 'gemini-2.5-flash-lite'
      ? 'gemini-3.5-flash-lite'
      : DEFAULT_GEMINI_MODEL;
  }
  return DEFAULT_GEMINI_MODEL;
}

export function getGeminiModelOption(id: GeminiModelId): GeminiModelOption {
  return (
    GEMINI_MODEL_OPTIONS.find((m) => m.id === id) ?? GEMINI_MODEL_OPTIONS[1]
  );
}

export function getGeminiModelShortLabel(id: GeminiModelId): string {
  return getGeminiModelOption(id).shortLabel;
}

export function buildGeminiModelChain(
  primary: unknown,
  autoFallback: boolean
): GeminiModelId[] {
  const safePrimary = normalizeGeminiModelId(primary);
  if (!autoFallback) return [safePrimary];
  return [
    safePrimary,
    ...FALLBACK_ORDER.filter((id) => id !== safePrimary),
  ];
}

export function formatGeminiModelChainLabel(
  primary: unknown,
  autoFallback: boolean
): string {
  return buildGeminiModelChain(primary, autoFallback)
    .map((id) => getGeminiModelShortLabel(id))
    .join(' → ');
}

export function isFallbackableGeminiError(
  status: number,
  message?: string
): boolean {
  if (status === 429 || status === 404 || status === 503) return true;
  if (!message) return false;
  return /429|404|503|RESOURCE_EXHAUSTED|NOT_FOUND|UNAVAILABLE|quota/i.test(
    message
  );
}

export function extractGeminiFallbackReason(
  status: number,
  message?: string
): string {
  if (status === 429) return '429';
  if (status === 404) return '404';
  if (status === 503) return '503';
  const msg = message ?? '';
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return '429';
  if (/404|NOT_FOUND/i.test(msg)) return '404';
  if (/503|UNAVAILABLE/i.test(msg)) return '503';
  return 'fallback';
}

export function formatFallbackReasonShort(reason?: string | null): string | null {
  if (!reason) return null;
  const r = reason.trim();
  if (!r) return null;
  switch (r) {
    case '429':
    case 'ai_rate_limited':
      return '429';
    case '404':
      return '404';
    case '503':
      return '503';
    case 'ai_not_configured':
      return 'нет ключа';
    case 'ai_empty':
    case 'ai_error':
      return 'сбой ИИ';
    case 'google_web_unavailable':
    case 'google_web_error':
      return 'Google недоступен';
    case 'mlkit_unavailable':
    case 'mlkit_error':
      return 'офлайн недоступен';
    case 'fallback':
      return 'fallback';
    default:
      return r.length > 20 ? r.slice(0, 20) : r;
  }
}

export function formatUsedModelStatus(
  usedModel?: string | null,
  fallbackFromModel?: string | null,
  fallbackReason?: string | null
): string {
  if (!usedModel) return '';
  const usedLabel = getGeminiModelShortLabel(normalizeGeminiModelId(usedModel));
  const fromLabel =
    fallbackFromModel && fallbackFromModel !== usedModel
      ? getGeminiModelShortLabel(normalizeGeminiModelId(fallbackFromModel))
      : null;
  const reasonLabel = fromLabel ? formatFallbackReasonShort(fallbackReason) : null;
  if (fromLabel && reasonLabel) {
    return `${fromLabel} → ${usedLabel} (${reasonLabel})`;
  }
  if (fromLabel) {
    return `${fromLabel} → ${usedLabel}`;
  }
  return usedLabel;
}

export function formatTranslatorBadgeLabel(params: {
  usedProvider: 'ai' | 'google_web' | 'mlkit';
  providerLabel: string;
  usedModel?: string | null;
  fallbackFromModel?: string | null;
  modelFallbackReason?: string | null;
  fallbackReason?: string | null;
}): string {
  const {
    usedProvider,
    providerLabel,
    usedModel,
    fallbackFromModel,
    modelFallbackReason,
    fallbackReason,
  } = params;

  if (usedProvider === 'ai' && usedModel) {
    const modelShort = getGeminiModelShortLabel(normalizeGeminiModelId(usedModel));
    const modelFellBack = Boolean(fallbackFromModel && fallbackFromModel !== usedModel);
    const reason = modelFellBack ? formatFallbackReasonShort(modelFallbackReason) : null;
    if (modelFellBack && reason) {
      return `${providerLabel} · ${modelShort} (${reason})`;
    }
    return `${providerLabel} · ${modelShort}`;
  }

  const providerReason = formatFallbackReasonShort(fallbackReason);
  if (providerReason && usedProvider !== 'ai') {
    return `${providerLabel} (${providerReason})`;
  }
  return providerLabel;
}
