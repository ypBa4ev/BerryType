/**
 * Smart gating, debounce scheduling, LRU context cache, and 429 cooldown
 * for AI predictive text requests (keeps T9 & fast typing 100% local).
 */

export interface AiPredictionSnapshot {
  nextWords: string[];
  smartCorrection: string | null;
  quickReplies: string[];
  usedModel?: string;
  fallbackFromModel?: string | null;
  fallbackReason?: string | null;
}

export type AiSkipReason =
  | 'disabled'
  | 't9_composing'
  | 't9_numpad'
  | 'multitap_composing'
  | 'empty_no_context'
  | 'mid_word'
  | 'numeric_token'
  | 'cooldown'
  | 'cached';

export interface AiGateInput {
  aiEnabled: boolean;
  allowAi: boolean;
  textBeforeCursor: string;
  currentWord: string;
  lastIncomingMessage?: string;
  isT9Layout: boolean;
  t9InputMode: 't9' | 'multitap' | 'numpad';
  hasActiveT9Session: boolean;
  hasActiveMultitap: boolean;
  cooldownUntilMs?: number;
  nowMs?: number;
}

export interface AiGateDecision {
  shouldRequest: boolean;
  delayMs: number;
  reason: AiSkipReason | 'after_space' | 'after_punctuation' | 'word_pause' | 'initial_context';
}

export const AI_DEBOUNCE_AFTER_BOUNDARY_MS = 550;
export const AI_DEBOUNCE_INITIAL_CONTEXT_MS = 650;
export const AI_DEBOUNCE_WORD_PAUSE_MS = 1400;
export const AI_MIN_WORD_LENGTH_FOR_PAUSE = 3;
export const AI_CACHE_MAX_ENTRIES = 32;
export const AI_CACHE_TTL_MS = 3 * 60_000;
export const AI_COOLDOWN_BASE_MS = 15_000;
export const AI_COOLDOWN_MAX_MS = 60_000;

const NUMERIC_OR_SYMBOL_ONLY = /^[\d\s.,:;!?@#$%^&*()\-+=/\\[\]{}<>"'«»—–•]+$/;
const BOUNDARY_PUNCTUATION_TAIL = /[.!?,;:)\]}»"'\n]$/;

/**
 * Normalizes trailing context so minor whitespace/newline shifts hit the same cache entry.
 */
export function buildAiContextKey(params: {
  language: string;
  tone: string;
  scenarioTitle?: string;
  lastIncomingMessage?: string;
  textBeforeCursor: string;
  currentWord: string;
}): string {
  const normBefore = params.textBeforeCursor.replace(/[ \t]+/g, ' ').slice(-240);
  const normWord = params.currentWord.trim().toLowerCase().slice(0, 48);
  const normIncoming = (params.lastIncomingMessage ?? '').trim().replace(/\s+/g, ' ').slice(-200);
  const normScenario = (params.scenarioTitle ?? '').trim().slice(0, 60);
  return JSON.stringify([
    params.language,
    params.tone,
    normScenario,
    normIncoming,
    normBefore,
    normWord,
  ]);
}

/**
 * Evaluates whether an automatic AI prediction request should be scheduled,
 * skipping active T9/multitap/numpad typing and short mid-word fragments.
 */
export function evaluateAiPredictionGate(input: AiGateInput): AiGateDecision {
  if (!input.aiEnabled || !input.allowAi) {
    return { shouldRequest: false, delayMs: 0, reason: 'disabled' };
  }

  const now = input.nowMs ?? Date.now();
  if ((input.cooldownUntilMs ?? 0) > now) {
    return { shouldRequest: false, delayMs: 0, reason: 'cooldown' };
  }

  if (input.isT9Layout) {
    if (input.t9InputMode === 'numpad') {
      return { shouldRequest: false, delayMs: 0, reason: 't9_numpad' };
    }
    if (input.hasActiveT9Session) {
      return { shouldRequest: false, delayMs: 0, reason: 't9_composing' };
    }
    if (input.hasActiveMultitap) {
      return { shouldRequest: false, delayMs: 0, reason: 'multitap_composing' };
    }
  }

  const rawBefore = input.textBeforeCursor;
  const trimmedBefore = rawBefore.trim();
  const trimmedIncoming = (input.lastIncomingMessage ?? '').trim();

  if (trimmedBefore.length === 0) {
    if (trimmedIncoming.length > 0) {
      return {
        shouldRequest: true,
        delayMs: AI_DEBOUNCE_INITIAL_CONTEXT_MS,
        reason: 'initial_context',
      };
    }
    return { shouldRequest: false, delayMs: 0, reason: 'empty_no_context' };
  }

  // Space or newline after a finished word -> fast next-word prediction
  if (/[ \t\n]$/.test(rawBefore)) {
    return {
      shouldRequest: true,
      delayMs: AI_DEBOUNCE_AFTER_BOUNDARY_MS,
      reason: 'after_space',
    };
  }

  // Sentence/clause punctuation right after a word
  if (BOUNDARY_PUNCTUATION_TAIL.test(trimmedBefore)) {
    return {
      shouldRequest: true,
      delayMs: AI_DEBOUNCE_AFTER_BOUNDARY_MS,
      reason: 'after_punctuation',
    };
  }

  const word = input.currentWord.trim();
  if (word.length > 0 && NUMERIC_OR_SYMBOL_ONLY.test(word)) {
    return { shouldRequest: false, delayMs: 0, reason: 'numeric_token' };
  }

  // Skip short mid-word prefixes so fast typing stays purely local
  if (word.length < AI_MIN_WORD_LENGTH_FOR_PAUSE) {
    return { shouldRequest: false, delayMs: 0, reason: 'mid_word' };
  }

  // In T9/multitap mode, wait strictly for a committed word boundary (space/punctuation)
  if (input.isT9Layout && !/[ \t\n]$/.test(rawBefore)) {
    return { shouldRequest: false, delayMs: 0, reason: 'mid_word' };
  }

  // QWERTY pause at the end of a sufficiently long word
  return {
    shouldRequest: true,
    delayMs: AI_DEBOUNCE_WORD_PAUSE_MS,
    reason: 'word_pause',
  };
}

/**
 * Exponential cooldown duration after a 429 rate-limit response.
 */
export function computeRateLimitCooldownMs(consecutive429s: number): number {
  const step = Math.max(0, Math.min(consecutive429s - 1, 4));
  return Math.min(AI_COOLDOWN_MAX_MS, AI_COOLDOWN_BASE_MS * Math.pow(2, step));
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Bounded LRU context cache with TTL for AI prediction responses.
 */
export class AiContextCache<T = AiPredictionSnapshot> {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly map = new Map<string, CacheEntry<T>>();

  constructor(maxEntries = AI_CACHE_MAX_ENTRIES, ttlMs = AI_CACHE_TTL_MS) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, nowMs = Date.now()): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (nowMs > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }
    // Refresh recency (LRU)
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, nowMs = Date.now()): void {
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
