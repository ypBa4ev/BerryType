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
