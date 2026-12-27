import {
  normalizeClipboardTtlHours,
  type ClipboardEntry,
} from './clipboardHistory';
import type { LangSwitchMode, LanguageCode } from './keyboardLayouts';
import {
  DEFAULT_KEYBOARD_SETTINGS,
  FLICK_CHIP_FONT_MAX,
  FLICK_CHIP_FONT_MIN,
  FLICK_CHIP_HEIGHT_MAX,
  FLICK_CHIP_HEIGHT_MIN,
  FLICK_CHIP_WIDTH_MAX,
  FLICK_CHIP_WIDTH_MIN,
  KEY_FONT_SCALE_MAX,
  KEY_FONT_SCALE_MIN,
  KEY_SUB_FONT_SCALE_MAX,
  KEY_SUB_FONT_SCALE_MIN,
  LONG_PRESS_DELAY_MAX,
  LONG_PRESS_DELAY_MIN,
  SPLIT_GAP_MAX,
  SPLIT_GAP_MIN,
  type KeySubLabelMode,
  type KeyboardLayoutMode,
  type KeyboardSettings,
  type LandscapeCompactMode,
  type OneHandedMode,
  type PredictionMode,
  type SplitLayoutMode,
  type SwipeSensitivity,
  type TranslatorPriority,
} from './keyboardSettings';
import { normalizeTranslatorPriority } from './translatorProviders';
import { normalizeGeminiModelId } from './geminiModels';
import {
  SOUND_PROFILE_IDS,
  type SoundProfileId,
} from './soundProfiles';
import {
  clampTouchCalibrationSamples,
  clampTouchOffset,
} from './touchCalibration';
import { sanitizeTextShortcuts, type TextShortcut } from './textShortcuts';
import type {
  DictionaryLanguage,
  DictionarySourceType,
  ExternalDictionary,
} from './userDictionary';
import type { LearnedBigramsMap } from './xt9';
import {
  normalizeAccentHex,
  type MonetSeedId,
  type ThemeVariant,
} from '../theme/materialYou';

export const BACKUP_FORMAT = 'berrytype-backup' as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;
export type BackupImportMode = 'merge' | 'replace';
export type BackupThemeMode = ThemeVariant | 'system';
export type BackupAiTone = 'casual' | 'work' | 'concise';
export type BackupVoiceMode = 'smart' | 'gemini_audio';

const VALID_ONE_HANDED = new Set<OneHandedMode>(['off', 'left', 'right']);
const VALID_LANDSCAPE_COMPACT = new Set<LandscapeCompactMode>(['auto', 'on', 'off']);
const VALID_SPLIT_MODE = new Set<SplitLayoutMode>(['off', 'auto', 'on']);
const VALID_SENSITIVITY = new Set<SwipeSensitivity>(['low', 'medium', 'high']);
const VALID_LAYOUT = new Set<KeyboardLayoutMode>(['qwerty', 't9']);
const VALID_SUB_LABEL_MODE = new Set<KeySubLabelMode>(['both', 'primary', 'digits']);
const VALID_PREDICTION_MODE = new Set<PredictionMode>(['flick', 'strip']);
const VALID_SOUND_PROFILE = new Set<SoundProfileId>(SOUND_PROFILE_IDS);
const VALID_LANG_SWITCH = new Set<LangSwitchMode>(['button', 'swipe', 'both']);
const VALID_THEME_MODE = new Set<BackupThemeMode>(['light', 'dark', 'amoled', 'system']);
const VALID_MONET_SEED = new Set<MonetSeedId>([
  'sage',
  'cobalt',
  'terracotta',
  'amethyst',
  'obsidian',
]);
const VALID_AI_TONE = new Set<BackupAiTone>(['casual', 'work', 'concise']);
const VALID_VOICE_MODE = new Set<BackupVoiceMode>(['smart', 'gemini_audio']);
const VALID_DICT_LANG = new Set<DictionaryLanguage>(['ru', 'en', 'all']);
const VALID_DICT_SRC = new Set<DictionarySourceType>(['file', 'url', 'custom', 'pack']);

const MAX_LEARNED_WORDS = 500;
const MAX_BLOCKED_WORDS = 300;
const MAX_BIGRAM_KEYS = 200;
const MAX_BIGRAM_NEXT = 12;
const MAX_EXTERNAL_DICTS = 20;
const MAX_DICT_WORDS = 50_000;
const MAX_QUICK_PHRASES = 50;
const MAX_PINNED_CLIPS = 100;

export interface BackupSettingsPayload extends Partial<KeyboardSettings> {
  physicalEmulation?: boolean;
  keyboardHeightPercent?: number;
  langSwitchMode?: LangSwitchMode;
  soundEnabled?: boolean;
  themeMode?: BackupThemeMode;
  monetSeed?: MonetSeedId;
  isRussian?: boolean;
  aiEnabled?: boolean;
  aiTone?: BackupAiTone;
  voiceMode?: BackupVoiceMode;
  githubRepo?: string;
}

export interface BerryTypeBackupV1 {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  appVersion: string;
  exportedAt: string;
  settings: BackupSettingsPayload;
  learnedWords: string[];
  blockedWords?: string[];
  learnedBigrams: LearnedBigramsMap;
  externalDictionaries: ExternalDictionary[];
  textShortcuts: TextShortcut[];
  quickPhrases: Record<LanguageCode, string[]>;
  pinnedClipboard: string[];
}

export interface BackupCounts {
  settingsCount: number;
  learnedWordsCount: number;
  blockedWordsCount: number;
  bigramsCount: number;
  externalDictionariesCount: number;
  textShortcutsCount: number;
  quickPhrasesCount: number;
  pinnedClipboardCount: number;
}

export interface BackupSnapshotInput {
  appVersion: string;
  settings: KeyboardSettings;
  physicalEmulation: boolean;
  keyboardHeight: number;
  langSwitchMode: LangSwitchMode;
  soundEnabled: boolean;
  themeMode: BackupThemeMode;
  monetSeed: MonetSeedId;
  lang: LanguageCode;
  aiEnabled: boolean;
  aiTone: BackupAiTone;
  githubRepo?: string;
  learnedWords: string[];
  blockedWords?: string[];
  learnedBigrams: LearnedBigramsMap;
  externalDictionaries: ExternalDictionary[];
  textShortcuts: TextShortcut[];
  quickPhrases: Record<LanguageCode, string[]>;
  clipboardItems: ClipboardEntry[];
  now?: Date;
}

export interface BackupApplyState {
  settings: KeyboardSettings;
  physicalEmulation: boolean;
  keyboardHeight: number;
  langSwitchMode: LangSwitchMode;
  soundEnabled: boolean;
  themeMode: BackupThemeMode;
  monetSeed: MonetSeedId;
  lang: LanguageCode;
  aiEnabled: boolean;
  aiTone: BackupAiTone;
  learnedWords: string[];
  blockedWords?: string[];
  learnedBigrams: LearnedBigramsMap;
  externalDictionaries: ExternalDictionary[];
  textShortcuts: TextShortcut[];
  quickPhrases: Record<LanguageCode, string[]>;
  clipboardItems: ClipboardEntry[];
}

export type BackupParseResult =
  | { ok: true; backup: BerryTypeBackupV1; counts: BackupCounts }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampInt(raw: unknown, min: number, max: number): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

function clampOptionalDimension(
  raw: unknown,
  min: number,
  max: number
): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const n = Math.round(raw);
  if (n <= 0) return 0;
  return Math.max(min, Math.min(max, n));
}

function sanitizeWordList(raw: unknown, max: number, minLen = 2): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toLowerCase();
    if (clean.length < minLen || clean.length > 64 || clean.includes(' ')) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function sanitizePhraseList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 500);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function sanitizeBigrams(raw: unknown): LearnedBigramsMap {
  if (!isRecord(raw)) return {};
  const out: LearnedBigramsMap = {};
  const prevKeys = Object.keys(raw);
  let count = 0;
  for (const rawPrev of prevKeys) {
    if (count >= MAX_BIGRAM_KEYS) break;
    const prev = rawPrev.trim().toLowerCase();
    if (prev.length < 2 || prev.includes(' ')) continue;
    const child = raw[rawPrev];
    if (!isRecord(child)) continue;
    const entries: Array<[string, number]> = [];
    for (const [rawNext, rawCnt] of Object.entries(child)) {
      const nw = rawNext.trim().toLowerCase();
      if (nw.length < 2 || nw.includes(' ')) continue;
      if (typeof rawCnt !== 'number' || !Number.isFinite(rawCnt)) continue;
      const cnt = Math.round(rawCnt);
      if (cnt <= 0) continue;
      entries.push([nw, Math.min(9999, cnt)]);
    }
    if (entries.length === 0) continue;
    entries.sort((a, b) => b[1] - a[1]);
    const bucket: Record<string, number> = {};
    for (const [nw, cnt] of entries.slice(0, MAX_BIGRAM_NEXT)) {
      bucket[nw] = cnt;
    }
    out[prev] = bucket;
    count++;
  }
  return out;
}

function sanitizeExternalDictionaries(raw: unknown): ExternalDictionary[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const out: ExternalDictionary[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_EXTERNAL_DICTS; i++) {
    const obj = raw[i];
    if (!isRecord(obj)) continue;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const idRaw = typeof obj.id === 'string' ? obj.id.trim() : '';
    const id = idRaw && !seenIds.has(idRaw) ? idRaw : `ext-backup-${i + 1}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const lang: DictionaryLanguage =
      typeof obj.lang === 'string' && VALID_DICT_LANG.has(obj.lang as DictionaryLanguage)
        ? (obj.lang as DictionaryLanguage)
        : 'all';
    const sourceType: DictionarySourceType =
      typeof obj.sourceType === 'string' &&
      VALID_DICT_SRC.has(obj.sourceType as DictionarySourceType)
        ? (obj.sourceType as DictionarySourceType)
        : 'custom';
    const words = sanitizeWordList(obj.words, MAX_DICT_WORDS, 2);
    if (words.length === 0) continue;
    out.push({
      id,
      name,
      lang,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
      words,
      sourceType,
      sourceLabel:
        typeof obj.sourceLabel === 'string' ? obj.sourceLabel.slice(0, 120) : undefined,
      updatedAt:
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
          ? obj.updatedAt
          : Date.now(),
    });
  }
  return out;
}

function sanitizeSettingsPayload(raw: unknown): BackupSettingsPayload {
  if (!isRecord(raw)) return {};
  const out: BackupSettingsPayload = {};

  // Explicitly copy allowlisted non-secret keys (never geminiApiKey or unknown keys)
  const boolKeys: Array<keyof BackupSettingsPayload> = [
    'autoCorrect',
    'autoCapitalize',
    'doubleSpacePeriod',
    'emojiPrediction',
    'userDictionaries',
    'suggestContactNames',
    'xt9Enabled',
    'perAppMemoryEnabled',
    'hapticEnabled',
    'hapticFeedbackEnabled',
    'soundEnabled',
    'soundSpecialKeyTones',
    'keyMagnification',
    'touchCalibrationEnabled',
    'touchCalibrationAuto',
    'showQuickModesBar',
    'swipeExtensionsEnabled',
    'numberRowEnabled',
    'textShortcutsEnabled',
    'glideTypingEnabled',
    'translatorEnabled',
    'translatorAiEnabled',
    'translatorGoogleWebEnabled',
    'translatorMlKitEnabled',
    'translatorExternalIntentEnabled',
    'flickChipOutlined',
    'keyFontBold',
    'physicalEmulation',
    'isRussian',
    'aiEnabled',
    'aiAutoFallback',
    'clipboardFilterSensitive',
  ];
  for (const key of boolKeys) {
    if (typeof raw[key] === 'boolean') {
      (out as Record<string, unknown>)[key] = raw[key];
    }
  }

  const hapticDur = clampInt(raw.hapticDurationMs, 0, 150);
  if (hapticDur !== undefined) out.hapticDurationMs = hapticDur;

  const soundVol = clampInt(raw.soundVolume, 1, 10);
  if (soundVol !== undefined) out.soundVolume = soundVol;

  if (
    typeof raw.soundProfile === 'string' &&
    VALID_SOUND_PROFILE.has(raw.soundProfile as SoundProfileId)
  ) {
    out.soundProfile = raw.soundProfile as SoundProfileId;
  }

  const popupDelay = clampInt(raw.popupDismissDelayMs, 0, 500);
  if (popupDelay !== undefined) out.popupDismissDelayMs = popupDelay;

  const longPressDelay = clampInt(
    raw.longPressDelayMs,
    LONG_PRESS_DELAY_MIN,
    LONG_PRESS_DELAY_MAX
  );
  if (longPressDelay !== undefined) out.longPressDelayMs = longPressDelay;

  if (typeof raw.touchOffsetX === 'number' && Number.isFinite(raw.touchOffsetX)) {
    out.touchOffsetX = clampTouchOffset(raw.touchOffsetX);
  }
  if (typeof raw.touchOffsetY === 'number' && Number.isFinite(raw.touchOffsetY)) {
    out.touchOffsetY = clampTouchOffset(raw.touchOffsetY);
  }
  if (typeof raw.touchCalibrationSamples === 'number' && Number.isFinite(raw.touchCalibrationSamples)) {
    out.touchCalibrationSamples = clampTouchCalibrationSamples(raw.touchCalibrationSamples);
  }

  const heightPct = clampInt(raw.keyboardHeightPercent, 80, 130);
  if (heightPct !== undefined) out.keyboardHeightPercent = heightPct;

  const chipFont = clampOptionalDimension(
    raw.flickChipFontSize,
    FLICK_CHIP_FONT_MIN,
    FLICK_CHIP_FONT_MAX
  );
  if (chipFont !== undefined) out.flickChipFontSize = chipFont;

  const chipW = clampOptionalDimension(
    raw.flickChipWidthPx,
    FLICK_CHIP_WIDTH_MIN,
    FLICK_CHIP_WIDTH_MAX
  );
  if (chipW !== undefined) out.flickChipWidthPx = chipW;

  const chipH = clampOptionalDimension(
    raw.flickChipHeightPx,
    FLICK_CHIP_HEIGHT_MIN,
    FLICK_CHIP_HEIGHT_MAX
  );
  if (chipH !== undefined) out.flickChipHeightPx = chipH;

  if (
    typeof raw.oneHandedMode === 'string' &&
    VALID_ONE_HANDED.has(raw.oneHandedMode as OneHandedMode)
  ) {
    out.oneHandedMode = raw.oneHandedMode as OneHandedMode;
  }
  if (
    typeof raw.landscapeCompactMode === 'string' &&
    VALID_LANDSCAPE_COMPACT.has(raw.landscapeCompactMode as LandscapeCompactMode)
  ) {
    out.landscapeCompactMode = raw.landscapeCompactMode as LandscapeCompactMode;
  }
  if (
    typeof raw.splitLayoutMode === 'string' &&
    VALID_SPLIT_MODE.has(raw.splitLayoutMode as SplitLayoutMode)
  ) {
    out.splitLayoutMode = raw.splitLayoutMode as SplitLayoutMode;
  }
  const splitGap = clampInt(raw.splitGapPx, SPLIT_GAP_MIN, SPLIT_GAP_MAX);
  if (splitGap !== undefined) out.splitGapPx = splitGap;
  const keyFontPct = clampInt(
    raw.keyFontSizePercent,
    KEY_FONT_SCALE_MIN,
    KEY_FONT_SCALE_MAX
  );
  if (keyFontPct !== undefined) out.keyFontSizePercent = keyFontPct;
  const keySubFontPct = clampInt(
    raw.keySubLabelFontPercent,
    KEY_SUB_FONT_SCALE_MIN,
    KEY_SUB_FONT_SCALE_MAX
  );
  if (keySubFontPct !== undefined) out.keySubLabelFontPercent = keySubFontPct;
  if (
    typeof raw.keySubLabelMode === 'string' &&
    VALID_SUB_LABEL_MODE.has(raw.keySubLabelMode as KeySubLabelMode)
  ) {
    out.keySubLabelMode = raw.keySubLabelMode as KeySubLabelMode;
  }
  if (
    typeof raw.predictionMode === 'string' &&
    VALID_PREDICTION_MODE.has(raw.predictionMode as PredictionMode)
  ) {
    out.predictionMode = raw.predictionMode as PredictionMode;
  }
  if (typeof raw.translatorPriority === 'string') {
    out.translatorPriority = normalizeTranslatorPriority(
      raw.translatorPriority as TranslatorPriority
    );
  }
  if (typeof raw.aiModel === 'string') {
    out.aiModel = normalizeGeminiModelId(raw.aiModel);
  }
  if (raw.clipboardTtlHours !== undefined) {
    out.clipboardTtlHours = normalizeClipboardTtlHours(raw.clipboardTtlHours);
  }
  if (typeof raw.customAccentHex === 'string') {
    const trimmed = raw.customAccentHex.trim();
    if (trimmed === '') {
      out.customAccentHex = '';
    } else {
      const normalized = normalizeAccentHex(trimmed);
      if (normalized) out.customAccentHex = normalized;
    }
  }
  if (
    typeof raw.swipeSensitivity === 'string' &&
    VALID_SENSITIVITY.has(raw.swipeSensitivity as SwipeSensitivity)
  ) {
    out.swipeSensitivity = raw.swipeSensitivity as SwipeSensitivity;
  }
  if (
    typeof raw.keyboardLayoutMode === 'string' &&
    VALID_LAYOUT.has(raw.keyboardLayoutMode as KeyboardLayoutMode)
  ) {
    out.keyboardLayoutMode = raw.keyboardLayoutMode as KeyboardLayoutMode;
  }
  if (
    typeof raw.langSwitchMode === 'string' &&
    VALID_LANG_SWITCH.has(raw.langSwitchMode as LangSwitchMode)
  ) {
    out.langSwitchMode = raw.langSwitchMode as LangSwitchMode;
  }
  if (
    typeof raw.themeMode === 'string' &&
    VALID_THEME_MODE.has(raw.themeMode as BackupThemeMode)
  ) {
    out.themeMode = raw.themeMode as BackupThemeMode;
  }
  if (
    typeof raw.monetSeed === 'string' &&
    VALID_MONET_SEED.has(raw.monetSeed as MonetSeedId)
  ) {
    out.monetSeed = raw.monetSeed as MonetSeedId;
  }
  if (
    typeof raw.aiTone === 'string' &&
    VALID_AI_TONE.has(raw.aiTone as BackupAiTone)
  ) {
    out.aiTone = raw.aiTone as BackupAiTone;
  }
  if (
    typeof raw.voiceMode === 'string' &&
    VALID_VOICE_MODE.has(raw.voiceMode as BackupVoiceMode)
  ) {
    out.voiceMode = raw.voiceMode as BackupVoiceMode;
  }
  if (typeof raw.githubRepo === 'string' && raw.githubRepo.trim().length > 0) {
    out.githubRepo = raw.githubRepo.trim().slice(0, 120);
  }

  return out;
}

export function buildBackupPayload(input: BackupSnapshotInput): BerryTypeBackupV1 {
  const s = input.settings;
  const pinnedClipboard = input.clipboardItems
    .filter((item) => item.pinned && item.text.trim().length > 0)
    .map((item) => item.text.trim());

  const settingsPayload: BackupSettingsPayload = {
    autoCorrect: s.autoCorrect,
    autoCapitalize: s.autoCapitalize,
    doubleSpacePeriod: s.doubleSpacePeriod,
    emojiPrediction: s.emojiPrediction,
    userDictionaries: s.userDictionaries,
    suggestContactNames: s.suggestContactNames,
    xt9Enabled: s.xt9Enabled,
    predictionMode: s.predictionMode,
    perAppMemoryEnabled: s.perAppMemoryEnabled,
    hapticEnabled: s.hapticEnabled,
    hapticFeedbackEnabled: s.hapticFeedbackEnabled,
    hapticDurationMs: s.hapticDurationMs,
    soundEnabled: input.soundEnabled,
    soundVolume: s.soundVolume,
    soundProfile: s.soundProfile,
    soundSpecialKeyTones: s.soundSpecialKeyTones,
    keyMagnification: s.keyMagnification,
    popupDismissDelayMs: s.popupDismissDelayMs,
    longPressDelayMs: s.longPressDelayMs,
    touchCalibrationEnabled: s.touchCalibrationEnabled,
    touchCalibrationAuto: s.touchCalibrationAuto,
    touchOffsetX: clampTouchOffset(s.touchOffsetX),
    touchOffsetY: clampTouchOffset(s.touchOffsetY),
    touchCalibrationSamples: clampTouchCalibrationSamples(s.touchCalibrationSamples),
    showQuickModesBar: s.showQuickModesBar,
    swipeExtensionsEnabled: s.swipeExtensionsEnabled,
    numberRowEnabled: s.numberRowEnabled,
    oneHandedMode: s.oneHandedMode,
    swipeSensitivity: s.swipeSensitivity,
    keyboardLayoutMode: s.keyboardLayoutMode,
    textShortcutsEnabled: s.textShortcutsEnabled,
    glideTypingEnabled: s.glideTypingEnabled,
    translatorEnabled: s.translatorEnabled,
    translatorAiEnabled: s.translatorAiEnabled,
    translatorGoogleWebEnabled: s.translatorGoogleWebEnabled,
    translatorMlKitEnabled: s.translatorMlKitEnabled,
    translatorPriority: s.translatorPriority,
    translatorExternalIntentEnabled: s.translatorExternalIntentEnabled,
    clipboardTtlHours: normalizeClipboardTtlHours(s.clipboardTtlHours),
    clipboardFilterSensitive: s.clipboardFilterSensitive,
    flickChipFontSize: s.flickChipFontSize,
    flickChipWidthPx: s.flickChipWidthPx,
    flickChipHeightPx: s.flickChipHeightPx,
    flickChipOutlined: s.flickChipOutlined,
    landscapeCompactMode: s.landscapeCompactMode,
    splitLayoutMode: s.splitLayoutMode,
    splitGapPx: s.splitGapPx,
    keyFontSizePercent: s.keyFontSizePercent,
    keySubLabelFontPercent: s.keySubLabelFontPercent,
    keySubLabelMode: s.keySubLabelMode,
    keyFontBold: s.keyFontBold,
    customAccentHex: normalizeAccentHex(s.customAccentHex) ?? '',
    physicalEmulation: input.physicalEmulation,
    keyboardHeightPercent: input.keyboardHeight,
    langSwitchMode: input.langSwitchMode,
    themeMode: input.themeMode,
    monetSeed: input.monetSeed,
    isRussian: input.lang === 'ru',
    aiEnabled: input.aiEnabled,
    aiTone: input.aiTone,
    aiModel: s.aiModel,
    aiAutoFallback: s.aiAutoFallback,
    githubRepo: input.githubRepo,
  };

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: input.appVersion,
    exportedAt: (input.now ?? new Date()).toISOString(),
    settings: settingsPayload,
    learnedWords: sanitizeWordList(input.learnedWords, MAX_LEARNED_WORDS, 2),
    blockedWords: sanitizeWordList(input.blockedWords ?? [], MAX_BLOCKED_WORDS, 2),
    learnedBigrams: sanitizeBigrams(input.learnedBigrams),
    externalDictionaries: sanitizeExternalDictionaries(input.externalDictionaries),
    textShortcuts: sanitizeTextShortcuts(input.textShortcuts),
    quickPhrases: {
      ru: sanitizePhraseList(input.quickPhrases.ru, MAX_QUICK_PHRASES),
      en: sanitizePhraseList(input.quickPhrases.en, MAX_QUICK_PHRASES),
    },
    pinnedClipboard: sanitizePhraseList(pinnedClipboard, MAX_PINNED_CLIPS),
  };
}

export function serializeBackup(backup: BerryTypeBackupV1): string {
  return JSON.stringify(backup, null, 2);
}

export function summarizeBackup(backup: BerryTypeBackupV1): BackupCounts {
  let bigramsCount = 0;
  for (const nextMap of Object.values(backup.learnedBigrams)) {
    bigramsCount += Object.keys(nextMap).length;
  }
  return {
    settingsCount: Object.keys(backup.settings).length,
    learnedWordsCount: backup.learnedWords.length,
    blockedWordsCount: (backup.blockedWords ?? []).length,
    bigramsCount,
    externalDictionariesCount: backup.externalDictionaries.length,
    textShortcutsCount: backup.textShortcuts.length,
    quickPhrasesCount: backup.quickPhrases.ru.length + backup.quickPhrases.en.length,
    pinnedClipboardCount: backup.pinnedClipboard.length,
  };
}

export function parseAndValidateBackup(rawJson: string): BackupParseResult {
  if (!rawJson || rawJson.trim().length === 0) {
    return { ok: false, error: 'Файл резервной копии пуст.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Некорректный JSON-файл резервной копии.' };
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: 'Неверная структура файла: ожидается JSON-объект.' };
  }
  if (parsed.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'Этот файл не является резервной копией BerryType.',
    };
  }
  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Неподдерживаемая версия схемы резервной копии (${String(parsed.schemaVersion)}).`,
    };
  }

  const quickObj = isRecord(parsed.quickPhrases) ? parsed.quickPhrases : {};
  const backup: BerryTypeBackupV1 = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion:
      typeof parsed.appVersion === 'string' && parsed.appVersion.trim()
        ? parsed.appVersion.trim().slice(0, 32)
        : 'unknown',
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    settings: sanitizeSettingsPayload(parsed.settings),
    learnedWords: sanitizeWordList(parsed.learnedWords, MAX_LEARNED_WORDS, 2),
    blockedWords: sanitizeWordList(parsed.blockedWords, MAX_BLOCKED_WORDS, 2),
    learnedBigrams: sanitizeBigrams(parsed.learnedBigrams),
    externalDictionaries: sanitizeExternalDictionaries(parsed.externalDictionaries),
    textShortcuts: sanitizeTextShortcuts(parsed.textShortcuts),
    quickPhrases: {
      ru: sanitizePhraseList(quickObj.ru, MAX_QUICK_PHRASES),
      en: sanitizePhraseList(quickObj.en, MAX_QUICK_PHRASES),
    },
    pinnedClipboard: sanitizePhraseList(parsed.pinnedClipboard, MAX_PINNED_CLIPS),
  };

  return {
    ok: true,
    backup,
    counts: summarizeBackup(backup),
  };
}

function mergeWordLists(base: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of [...incoming, ...base]) {
    const clean = w.trim().toLowerCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_LEARNED_WORDS) break;
  }
  return out;
}

function mergePhraseLists(base: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of [...base, ...incoming]) {
    const clean = p.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_QUICK_PHRASES) break;
  }
  return out;
}

function mergeBigrams(
  base: LearnedBigramsMap,
  incoming: LearnedBigramsMap
): LearnedBigramsMap {
  const out: LearnedBigramsMap = {};
  const allPrev = new Set([...Object.keys(base), ...Object.keys(incoming)]);
  let count = 0;
  for (const prev of allPrev) {
    if (count >= MAX_BIGRAM_KEYS) break;
    const merged: Record<string, number> = {};
    const a = base[prev] ?? {};
    const b = incoming[prev] ?? {};
    for (const [k, v] of Object.entries(a)) merged[k] = v;
    for (const [k, v] of Object.entries(b)) {
      merged[k] = Math.max(merged[k] ?? 0, v);
    }
    const top = Object.entries(merged)
      .sort((x, y) => y[1] - x[1])
      .slice(0, MAX_BIGRAM_NEXT);
    if (top.length > 0) {
      out[prev] = Object.fromEntries(top);
      count++;
    }
  }
  return out;
}

function mergeExternalDicts(
  base: ExternalDictionary[],
  incoming: ExternalDictionary[]
): ExternalDictionary[] {
  const map = new Map<string, ExternalDictionary>();
  for (const d of base) {
    map.set(d.id, d);
  }
  for (const d of incoming) {
    if (map.has(d.id)) {
      map.set(d.id, d);
    } else {
      const byName = Array.from(map.values()).find(
        (existing) => existing.name.toLowerCase() === d.name.toLowerCase()
      );
      if (byName) {
        map.set(byName.id, { ...byName, ...d, id: byName.id });
      } else {
        map.set(d.id, d);
      }
    }
  }
  return Array.from(map.values()).slice(0, MAX_EXTERNAL_DICTS);
}

function mergeShortcuts(
  base: TextShortcut[],
  incoming: TextShortcut[]
): TextShortcut[] {
  const byTrigger = new Map<string, TextShortcut>();
  for (const sc of base) byTrigger.set(sc.trigger.toLowerCase(), sc);
  for (const sc of incoming) byTrigger.set(sc.trigger.toLowerCase(), sc);
  return sanitizeTextShortcuts(Array.from(byTrigger.values()));
}

export function applyBackupToState(
  current: BackupApplyState,
  backup: BerryTypeBackupV1,
  mode: BackupImportMode
): BackupApplyState {
  const bs = backup.settings;
  const nextSettings: KeyboardSettings = {
    ...DEFAULT_KEYBOARD_SETTINGS,
    ...current.settings,
  };
  const ksKeys: Array<keyof KeyboardSettings> = [
    'autoCorrect',
    'autoCapitalize',
    'doubleSpacePeriod',
    'emojiPrediction',
    'userDictionaries',
    'suggestContactNames',
    'xt9Enabled',
    'predictionMode',
    'perAppMemoryEnabled',
    'hapticEnabled',
    'hapticFeedbackEnabled',
    'hapticDurationMs',
    'soundVolume',
    'soundProfile',
    'soundSpecialKeyTones',
    'keyMagnification',
    'popupDismissDelayMs',
    'longPressDelayMs',
    'touchCalibrationEnabled',
    'touchCalibrationAuto',
    'touchOffsetX',
    'touchOffsetY',
    'touchCalibrationSamples',
    'showQuickModesBar',
    'swipeExtensionsEnabled',
    'numberRowEnabled',
    'oneHandedMode',
    'swipeSensitivity',
    'keyboardLayoutMode',
    'textShortcutsEnabled',
    'glideTypingEnabled',
    'translatorEnabled',
    'translatorAiEnabled',
    'translatorGoogleWebEnabled',
    'translatorMlKitEnabled',
    'translatorPriority',
    'translatorExternalIntentEnabled',
    'flickChipFontSize',
    'flickChipWidthPx',
    'flickChipHeightPx',
    'flickChipOutlined',
    'landscapeCompactMode',
    'splitLayoutMode',
    'splitGapPx',
    'keyFontSizePercent',
    'keySubLabelFontPercent',
    'keySubLabelMode',
    'keyFontBold',
    'customAccentHex',
    'aiModel',
    'aiAutoFallback',
    'clipboardTtlHours',
    'clipboardFilterSensitive',
  ];
  for (const key of ksKeys) {
    if (bs[key] !== undefined) {
      (nextSettings as unknown as Record<string, unknown>)[key] = bs[key];
    }
  }

  const nextLearnedWords =
    mode === 'replace'
      ? backup.learnedWords
      : mergeWordLists(current.learnedWords, backup.learnedWords);
  const nextBlockedWords =
    mode === 'replace'
      ? (backup.blockedWords ?? [])
      : mergeWordLists(current.blockedWords ?? [], backup.blockedWords ?? []);
  const nextBigrams =
    mode === 'replace'
      ? backup.learnedBigrams
      : mergeBigrams(current.learnedBigrams, backup.learnedBigrams);
  const nextExternalDicts =
    mode === 'replace'
      ? backup.externalDictionaries
      : mergeExternalDicts(current.externalDictionaries, backup.externalDictionaries);
  const nextShortcuts =
    mode === 'replace'
      ? backup.textShortcuts
      : mergeShortcuts(current.textShortcuts, backup.textShortcuts);

  const nextQuickPhrases: Record<LanguageCode, string[]> =
    mode === 'replace'
      ? {
          ru:
            backup.quickPhrases.ru.length > 0
              ? backup.quickPhrases.ru
              : current.quickPhrases.ru,
          en:
            backup.quickPhrases.en.length > 0
              ? backup.quickPhrases.en
              : current.quickPhrases.en,
        }
      : {
          ru: mergePhraseLists(current.quickPhrases.ru, backup.quickPhrases.ru),
          en: mergePhraseLists(current.quickPhrases.en, backup.quickPhrases.en),
        };

  // Preserve unpinned local clipboard entries; only merge/replace pinned templates!
  const unpinnedLocal = current.clipboardItems.filter((item) => !item.pinned);
  const existingPinned = current.clipboardItems.filter((item) => item.pinned);
  const nowTs = Date.now();
  const incomingPinned: ClipboardEntry[] = backup.pinnedClipboard.map((text, idx) => ({
    text,
    pinned: true,
    updatedAt: nowTs - idx,
  }));
  let nextPinned: ClipboardEntry[];
  if (mode === 'replace') {
    nextPinned = incomingPinned;
  } else {
    const seen = new Set<string>();
    nextPinned = [];
    for (const item of [...existingPinned, ...incomingPinned]) {
      const k = item.text.trim();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      nextPinned.push({ ...item, text: k, pinned: true });
    }
  }
  const pinnedTextSet = new Set(nextPinned.map((item) => item.text));
  const nextClipboard = [
    ...nextPinned,
    ...unpinnedLocal.filter((item) => !pinnedTextSet.has(item.text)),
  ];

  return {
    settings: nextSettings,
    physicalEmulation: bs.physicalEmulation ?? current.physicalEmulation,
    keyboardHeight: bs.keyboardHeightPercent ?? current.keyboardHeight,
    langSwitchMode: bs.langSwitchMode ?? current.langSwitchMode,
    soundEnabled: bs.soundEnabled ?? current.soundEnabled,
    themeMode: bs.themeMode ?? current.themeMode,
    monetSeed: bs.monetSeed ?? current.monetSeed,
    lang: bs.isRussian === undefined ? current.lang : bs.isRussian ? 'ru' : 'en',
    aiEnabled: bs.aiEnabled ?? current.aiEnabled,
    aiTone: bs.aiTone ?? current.aiTone,
    learnedWords: nextLearnedWords,
    blockedWords: nextBlockedWords,
    learnedBigrams: nextBigrams,
    externalDictionaries: nextExternalDicts,
    textShortcuts: nextShortcuts,
    quickPhrases: nextQuickPhrases,
    clipboardItems: nextClipboard,
  };
}

export function buildBackupFilename(appVersion: string, date = new Date()): string {
  const safeVer = appVersion.replace(/[^0-9a-zA-Z._-]/g, '') || '0.0.0';
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `berrytype-backup-v${safeVer}-${y}-${m}-${d}.json`;
}

export type BackupDiffCategoryKey =
  | 'learnedWords'
  | 'blockedWords'
  | 'bigrams'
  | 'externalDictionaries'
  | 'textShortcuts'
  | 'quickPhrases'
  | 'pinnedClipboard';

export interface BackupDiffMetric {
  key: BackupDiffCategoryKey;
  label: string;
  current: number;
  incoming: number;
  added: number;
  removed: number;
  updated: number;
  result: number;
}

export interface BackupDiffReport {
  appVersion: string;
  exportedAt: string;
  mode: BackupImportMode;
  metrics: BackupDiffMetric[];
  changedSettingsCount: number;
  hasChanges: boolean;
  shortSummary: string;
}

export function ruPlural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

function countBigramPairs(map: LearnedBigramsMap): Set<string> {
  const out = new Set<string>();
  for (const [prev, bucket] of Object.entries(map)) {
    const p = prev.trim().toLowerCase();
    for (const next of Object.keys(bucket)) {
      const n = next.trim().toLowerCase();
      if (p && n) out.add(`${p}\t${n}`);
    }
  }
  return out;
}

function countChangedSettings(current: BackupApplyState, next: BackupApplyState): number {
  let changed = 0;
  if (current.physicalEmulation !== next.physicalEmulation) changed++;
  if (current.keyboardHeight !== next.keyboardHeight) changed++;
  if (current.langSwitchMode !== next.langSwitchMode) changed++;
  if (current.soundEnabled !== next.soundEnabled) changed++;
  if (current.themeMode !== next.themeMode) changed++;
  if (current.monetSeed !== next.monetSeed) changed++;
  if (current.lang !== next.lang) changed++;
  if (current.aiEnabled !== next.aiEnabled) changed++;
  if (current.aiTone !== next.aiTone) changed++;
  const keys = Object.keys(DEFAULT_KEYBOARD_SETTINGS) as Array<keyof KeyboardSettings>;
  for (const k of keys) {
    if (current.settings[k] !== next.settings[k]) changed++;
  }
  return changed;
}

export function formatBackupDiffSummary(report: {
  metrics: BackupDiffMetric[];
  changedSettingsCount: number;
  mode: BackupImportMode;
}): string {
  const byKey = new Map<BackupDiffCategoryKey, BackupDiffMetric>(
    report.metrics.map((m) => [m.key, m])
  );
  const parts: string[] = [];

  const pushDelta = (
    key: BackupDiffCategoryKey,
    one: string,
    few: string,
    many: string
  ) => {
    const m = byKey.get(key);
    if (!m) return;
    if (m.added > 0) {
      parts.push(`+${m.added} ${ruPlural(m.added, one, few, many)}`);
    } else if (m.updated > 0) {
      parts.push(`~${m.updated} ${ruPlural(m.updated, one, few, many)}`);
    } else if (report.mode === 'replace' && m.removed > 0) {
      parts.push(`−${m.removed} ${ruPlural(m.removed, one, few, many)}`);
    }
  };

  pushDelta('learnedWords', 'слово', 'слова', 'слов');
  pushDelta('pinnedClipboard', 'шаблон', 'шаблона', 'шаблонов');
  pushDelta('textShortcuts', 'сокращение', 'сокращения', 'сокращений');
  pushDelta('bigrams', 'биграмма', 'биграммы', 'биграмм');
  pushDelta('externalDictionaries', 'словарь', 'словаря', 'словарей');
  pushDelta('quickPhrases', 'фраза', 'фразы', 'фраз');
  pushDelta('blockedWords', 'скрытое слово', 'скрытых слова', 'скрытых слов');

  if (report.changedSettingsCount > 0) {
    const c = report.changedSettingsCount;
    parts.push(`${c} ${ruPlural(c, 'настройка', 'настройки', 'настроек')}`);
  }

  return parts.length > 0 ? parts.join(', ') : 'Без изменений';
}

export function computeBackupDiff(
  current: BackupApplyState,
  backup: BerryTypeBackupV1,
  mode: BackupImportMode
): BackupDiffReport {
  const next = applyBackupToState(current, backup, mode);

  // Words
  const curWords = new Set(current.learnedWords.map((w) => w.trim().toLowerCase()).filter(Boolean));
  const incWords = new Set(backup.learnedWords.map((w) => w.trim().toLowerCase()).filter(Boolean));
  const resWords = new Set(next.learnedWords.map((w) => w.trim().toLowerCase()).filter(Boolean));
  const wordsAdded = [...incWords].filter((w) => !curWords.has(w)).length;
  const wordsRemoved = [...curWords].filter((w) => !resWords.has(w)).length;

  // Blocked words
  const curBlocked = new Set((current.blockedWords ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean));
  const incBlocked = new Set((backup.blockedWords ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean));
  const resBlocked = new Set((next.blockedWords ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean));
  const blockedAdded = [...incBlocked].filter((w) => !curBlocked.has(w)).length;
  const blockedRemoved = [...curBlocked].filter((w) => !resBlocked.has(w)).length;

  // Bigrams
  const curBg = countBigramPairs(current.learnedBigrams);
  const incBg = countBigramPairs(backup.learnedBigrams);
  const resBg = countBigramPairs(next.learnedBigrams);
  let bgUpdated = 0;
  for (const pair of incBg) {
    if (!curBg.has(pair)) continue;
    const [p, n] = pair.split('\t');
    const cVal = current.learnedBigrams[p]?.[n] ?? 0;
    const iVal = backup.learnedBigrams[p]?.[n] ?? 0;
    if (iVal !== cVal && (mode === 'replace' || iVal > cVal)) bgUpdated++;
  }
  const bgAdded = [...incBg].filter((p) => !curBg.has(p)).length;
  const bgRemoved = [...curBg].filter((p) => !resBg.has(p)).length;

  // External dictionaries (match by id or lowercase name)
  const findExistingDict = (d: ExternalDictionary) =>
    current.externalDictionaries.find(
      (ex) => ex.id === d.id || ex.name.toLowerCase() === d.name.toLowerCase()
    );
  let dictAdded = 0;
  let dictUpdated = 0;
  const matchedCurDictIds = new Set<string>();
  for (const d of backup.externalDictionaries) {
    const existing = findExistingDict(d);
    if (!existing) {
      dictAdded++;
    } else {
      matchedCurDictIds.add(existing.id);
      const changed =
        existing.enabled !== d.enabled ||
        existing.lang !== d.lang ||
        existing.name !== d.name ||
        existing.words.length !== d.words.length ||
        existing.words.some((w, i) => w !== d.words[i]);
      if (changed) dictUpdated++;
    }
  }
  const dictRemoved =
    mode === 'replace'
      ? current.externalDictionaries.filter((d) => !matchedCurDictIds.has(d.id)).length
      : 0;

  // Text shortcuts (match by lowercase trigger)
  const curScByTrig = new Map(
    current.textShortcuts.map((s) => [s.trigger.toLowerCase(), s.replacement])
  );
  const resScTrigs = new Set(next.textShortcuts.map((s) => s.trigger.toLowerCase()));
  let scAdded = 0;
  let scUpdated = 0;
  for (const s of backup.textShortcuts) {
    const key = s.trigger.toLowerCase();
    if (!curScByTrig.has(key)) {
      scAdded++;
    } else if (curScByTrig.get(key) !== s.replacement) {
      scUpdated++;
    }
  }
  const scRemoved = [...curScByTrig.keys()].filter((k) => !resScTrigs.has(k)).length;

  // Quick phrases (RU + EN)
  const curPhrases = new Set([
    ...(current.quickPhrases.ru ?? []).map((p) => `ru\t${p.trim()}`),
    ...(current.quickPhrases.en ?? []).map((p) => `en\t${p.trim()}`),
  ]);
  const incPhrases = new Set([
    ...(backup.quickPhrases.ru ?? []).map((p) => `ru\t${p.trim()}`),
    ...(backup.quickPhrases.en ?? []).map((p) => `en\t${p.trim()}`),
  ]);
  const resPhrases = new Set([
    ...(next.quickPhrases.ru ?? []).map((p) => `ru\t${p.trim()}`),
    ...(next.quickPhrases.en ?? []).map((p) => `en\t${p.trim()}`),
  ]);
  const phrasesAdded = [...incPhrases].filter((p) => !curPhrases.has(p)).length;
  const phrasesRemoved = [...curPhrases].filter((p) => !resPhrases.has(p)).length;

  // Pinned clipboard templates
  const curPinned = new Set(
    current.clipboardItems.filter((c) => c.pinned).map((c) => c.text.trim())
  );
  const incPinned = new Set(backup.pinnedClipboard.map((t) => t.trim()).filter(Boolean));
  const resPinned = new Set(
    next.clipboardItems.filter((c) => c.pinned).map((c) => c.text.trim())
  );
  const pinnedAdded = [...incPinned].filter((t) => !curPinned.has(t)).length;
  const pinnedRemoved = [...curPinned].filter((t) => !resPinned.has(t)).length;

  const metrics: BackupDiffMetric[] = [
    {
      key: 'learnedWords',
      label: 'Личные слова',
      current: curWords.size,
      incoming: incWords.size,
      added: wordsAdded,
      removed: wordsRemoved,
      updated: 0,
      result: resWords.size,
    },
    {
      key: 'pinnedClipboard',
      label: 'Шаблоны буфера',
      current: curPinned.size,
      incoming: incPinned.size,
      added: pinnedAdded,
      removed: pinnedRemoved,
      updated: 0,
      result: resPinned.size,
    },
    {
      key: 'textShortcuts',
      label: 'Сокращения',
      current: curScByTrig.size,
      incoming: backup.textShortcuts.length,
      added: scAdded,
      removed: scRemoved,
      updated: scUpdated,
      result: next.textShortcuts.length,
    },
    {
      key: 'bigrams',
      label: 'Биграммы',
      current: curBg.size,
      incoming: incBg.size,
      added: bgAdded,
      removed: bgRemoved,
      updated: bgUpdated,
      result: resBg.size,
    },
    {
      key: 'externalDictionaries',
      label: 'Сторонние словари',
      current: current.externalDictionaries.length,
      incoming: backup.externalDictionaries.length,
      added: dictAdded,
      removed: dictRemoved,
      updated: dictUpdated,
      result: next.externalDictionaries.length,
    },
    {
      key: 'quickPhrases',
      label: 'Быстрые фразы',
      current: curPhrases.size,
      incoming: incPhrases.size,
      added: phrasesAdded,
      removed: phrasesRemoved,
      updated: 0,
      result: resPhrases.size,
    },
    {
      key: 'blockedWords',
      label: 'Скрытые слова',
      current: curBlocked.size,
      incoming: incBlocked.size,
      added: blockedAdded,
      removed: blockedRemoved,
      updated: 0,
      result: resBlocked.size,
    },
  ];

  const changedSettingsCount = countChangedSettings(current, next);
  const hasChanges =
    changedSettingsCount > 0 ||
    metrics.some((m) => m.added > 0 || m.removed > 0 || m.updated > 0);
  const shortSummary = formatBackupDiffSummary({
    metrics,
    changedSettingsCount,
    mode,
  });

  return {
    appVersion: backup.appVersion,
    exportedAt: backup.exportedAt,
    mode,
    metrics,
    changedSettingsCount,
    hasChanges,
    shortSummary,
  };
}
