import type { LanguageCode } from './keyboardLayouts';
import type { TranslatorPriority } from './translatorProviders';
import {
  DEFAULT_GEMINI_MODEL,
  type GeminiModelId,
} from './geminiModels';
import {
  DEFAULT_SOUND_PROFILE,
  DEFAULT_SOUND_SPECIAL_KEY_TONES,
  type SoundProfileId,
} from './soundProfiles';
import {
  DEFAULT_TOUCH_CALIBRATION_AUTO,
  DEFAULT_TOUCH_CALIBRATION_ENABLED,
} from './touchCalibration';
import { DEFAULT_CLIPBOARD_TTL_HOURS } from './clipboardHistory';

export type OneHandedMode = 'off' | 'left' | 'right';
export type SwipeSensitivity = 'low' | 'medium' | 'high';
export type KeyboardLayoutMode = 'qwerty' | 't9';
export type LandscapeCompactMode = 'auto' | 'on' | 'off';
export type SplitLayoutMode = 'off' | 'auto' | 'on';
export type KeySubLabelMode = 'both' | 'primary' | 'digits';
export type PredictionMode = 'flick' | 'strip';
export type { TranslatorPriority, GeminiModelId, SoundProfileId };

export interface KeyboardSettings {
  // 1. Прогнозирование и исправление (выделенные пункты)
  autoCorrect: boolean;
  autoCapitalize: boolean;
  doubleSpacePeriod: boolean;
  emojiPrediction: boolean;
  userDictionaries: boolean;
  suggestContactNames: boolean;
  xt9Enabled: boolean;
  predictionMode: PredictionMode; // 'flick' = свайп от буквы, 'strip' = панель под быстрыми режимами (GBoard)
  perAppMemoryEnabled: boolean; // Память языка и режима (QWERTY/T9) по packageName приложения

  // 2. Обратная связь по нажатию клавиш
  hapticEnabled: boolean;
  hapticFeedbackEnabled: boolean; // Haptic-вибросигнал (короткий тактильный отклик)
  hapticDurationMs: number; // 0 = системное по умолчанию (12 мс)
  soundVolume: number; // 1..10 (по умолчанию 8)
  soundProfile: SoundProfileId; // 'blackberry' | 'nokia' | 'soft' | 'mechanical'
  soundSpecialKeyTones: boolean; // Отдельный тон для пробела, Enter и Backspace
  keyMagnification: boolean;
  popupDismissDelayMs: number; // 0 = по умолчанию, 60, 120, 200
  longPressDelayMs: number; // 200..700 мс (по умолчанию 380 мс)
  touchCalibrationEnabled: boolean; // Локальная микро-поправка хитбоксов (без отправки данных)
  touchCalibrationAuto: boolean; // Автокалибровка смещения по обычным касаниям
  touchOffsetX: number; // -12..+12 px/dp (смещение пальца по горизонтали)
  touchOffsetY: number; // -12..+12 px/dp (смещение пальца по вертикали)
  touchCalibrationSamples: number; // Кол-во локальных касаний в выборке

  // 3. Расширения, ряд цифр, одной рукой и свайпы
  showQuickModesBar: boolean;
  swipeExtensionsEnabled: boolean;
  numberRowEnabled: boolean;
  oneHandedMode: OneHandedMode;
  swipeSensitivity: SwipeSensitivity;
  keyboardLayoutMode: KeyboardLayoutMode;
  textShortcutsEnabled: boolean;
  glideTypingEnabled: boolean; // Непрерывный ввод свайпом по буквам (Glide Typing)
  translatorEnabled: boolean; // Кнопка быстрого переводчика RU ↔ EN в панели инструментов
  translatorAiEnabled: boolean; // Использовать Gemini ИИ для перевода
  translatorGoogleWebEnabled: boolean; // Использовать Google Translate онлайн без ключа
  translatorMlKitEnabled: boolean; // Использовать ML Kit офлайн (на Android)
  translatorPriority: TranslatorPriority; // Порядок fallback: ai_first | online_first | offline_first
  translatorExternalIntentEnabled: boolean; // Показывать кнопку открытия в Google Переводчике

  // 4. Карточка предиктивного ввода (вкладка «Темы и макет»)
  flickChipFontSize: number; // 0 = авто по высоте клавиатуры, иначе 10..26 px
  flickChipWidthPx: number; // 0 = авто по длине слова, иначе 36..180 px
  flickChipHeightPx: number; // 0 = авто по шрифту, иначе 16..48 px
  flickChipOutlined: boolean; // прозрачный фон, только рамка

  // 5. Альбомная ориентация и Split-раскладка
  landscapeCompactMode: LandscapeCompactMode;
  splitLayoutMode: SplitLayoutMode;
  splitGapPx: number; // 24..140 px/dp

  // 6. Шрифт и подписи клавиш (отдельно от карточки предикта)
  keyFontSizePercent: number; // 75..135 % (100 = авто)
  keySubLabelFontPercent: number; // 70..140 % (100 = авто)
  keySubLabelMode: KeySubLabelMode; // "both" | "primary" | "digits"
  keyFontBold: boolean; // жирный шрифт гравировки клавиш

  // 7. Ручной акцент-цвет поверх палитры Monet
  customAccentHex: string; // "" = системная/выбранная палитра Monet, иначе "#RRGGBB"

  // 8. Модель Gemini (Free Tier) и автопереключение
  aiModel: GeminiModelId;
  aiAutoFallback: boolean;

  // 9. Приватность буфера обмена
  clipboardTtlHours: number; // 0 = выкл, 1, 6, 24, 168
  clipboardFilterSensitive: boolean; // Не запоминать одноразовые коды и номера карт
}

export const DEFAULT_KEYBOARD_SETTINGS: KeyboardSettings = {
  autoCorrect: true,
  autoCapitalize: true,
  doubleSpacePeriod: true,
  emojiPrediction: true,
  userDictionaries: true,
  suggestContactNames: true,
  xt9Enabled: true,
  predictionMode: 'flick',
  perAppMemoryEnabled: true,
  hapticEnabled: true,
  hapticFeedbackEnabled: true,
  hapticDurationMs: 0,
  soundVolume: 8,
  soundProfile: DEFAULT_SOUND_PROFILE,
  soundSpecialKeyTones: DEFAULT_SOUND_SPECIAL_KEY_TONES,
  keyMagnification: true,
  popupDismissDelayMs: 0,
  longPressDelayMs: 380,
  touchCalibrationEnabled: DEFAULT_TOUCH_CALIBRATION_ENABLED,
  touchCalibrationAuto: DEFAULT_TOUCH_CALIBRATION_AUTO,
  touchOffsetX: 0,
  touchOffsetY: 0,
  touchCalibrationSamples: 0,
  showQuickModesBar: true,
  swipeExtensionsEnabled: true,
  numberRowEnabled: false,
  oneHandedMode: 'off',
  swipeSensitivity: 'medium',
  keyboardLayoutMode: 'qwerty',
  textShortcutsEnabled: true,
  glideTypingEnabled: true,
  translatorEnabled: true,
  translatorAiEnabled: true,
  translatorGoogleWebEnabled: true,
  translatorMlKitEnabled: false,
  translatorPriority: 'ai_first',
  translatorExternalIntentEnabled: true,
  flickChipFontSize: 0,
  flickChipWidthPx: 0,
  flickChipHeightPx: 0,
  flickChipOutlined: false,
  landscapeCompactMode: 'auto',
  splitLayoutMode: 'off',
  splitGapPx: 56,
  keyFontSizePercent: 100,
  keySubLabelFontPercent: 100,
  keySubLabelMode: 'both',
  keyFontBold: false,
  customAccentHex: '',
  aiModel: DEFAULT_GEMINI_MODEL,
  aiAutoFallback: true,
  clipboardTtlHours: DEFAULT_CLIPBOARD_TTL_HOURS,
  clipboardFilterSensitive: true,
};

export const SPLIT_GAP_MIN = 24;
export const SPLIT_GAP_MAX = 140;
export const SPLIT_GAP_DEFAULT = 56;

export const LONG_PRESS_DELAY_MIN = 200;
export const LONG_PRESS_DELAY_MAX = 700;
export const LONG_PRESS_DELAY_DEFAULT = 380;

export function normalizePredictionMode(raw: unknown): PredictionMode {
  return raw === 'strip' ? 'strip' : 'flick';
}

export function resolveLongPressDelayMs(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return LONG_PRESS_DELAY_DEFAULT;
  }
  return Math.max(
    LONG_PRESS_DELAY_MIN,
    Math.min(LONG_PRESS_DELAY_MAX, Math.round(raw))
  );
}

export const FLICK_CHIP_FONT_MIN = 10;
export const FLICK_CHIP_FONT_MAX = 26;
export const FLICK_CHIP_WIDTH_MIN = 36;
export const FLICK_CHIP_WIDTH_MAX = 180;
export const FLICK_CHIP_HEIGHT_MIN = 16;
export const FLICK_CHIP_HEIGHT_MAX = 48;

export const KEY_FONT_SCALE_MIN = 75;
export const KEY_FONT_SCALE_MAX = 135;
export const KEY_SUB_FONT_SCALE_MIN = 70;
export const KEY_SUB_FONT_SCALE_MAX = 140;

export interface ResolvedKeyTypography {
  fontScalePercent: number;
  subLabelFontPercent: number;
  fontScale: number;
  subLabelScale: number;
  subLabelMode: KeySubLabelMode;
  showQwertyAltLabels: boolean;
  showT9PrimaryLetters: boolean;
  showT9SecondaryLegend: boolean;
  bold: boolean;
}

export function resolveKeyTypography(
  settings: Partial<
    Pick<
      KeyboardSettings,
      | 'keyFontSizePercent'
      | 'keySubLabelFontPercent'
      | 'keySubLabelMode'
      | 'keyFontBold'
    >
  >
): ResolvedKeyTypography {
  const rawMain = settings.keyFontSizePercent;
  const fontScalePercent =
    typeof rawMain === 'number' && Number.isFinite(rawMain)
      ? Math.max(KEY_FONT_SCALE_MIN, Math.min(KEY_FONT_SCALE_MAX, Math.round(rawMain)))
      : 100;

  const rawSub = settings.keySubLabelFontPercent;
  const subLabelFontPercent =
    typeof rawSub === 'number' && Number.isFinite(rawSub)
      ? Math.max(
          KEY_SUB_FONT_SCALE_MIN,
          Math.min(KEY_SUB_FONT_SCALE_MAX, Math.round(rawSub))
        )
      : 100;

  const mode: KeySubLabelMode =
    settings.keySubLabelMode === 'primary' || settings.keySubLabelMode === 'digits'
      ? settings.keySubLabelMode
      : 'both';

  return {
    fontScalePercent,
    subLabelFontPercent,
    fontScale: fontScalePercent / 100,
    subLabelScale: subLabelFontPercent / 100,
    subLabelMode: mode,
    showQwertyAltLabels: mode !== 'digits',
    showT9PrimaryLetters: mode !== 'digits',
    showT9SecondaryLegend: mode === 'both',
    bold: Boolean(settings.keyFontBold),
  };
}

export function scaleKeyFont(
  baseSize: number,
  scale: number,
  minSize: number,
  maxSize: number
): number {
  const raw = baseSize * scale;
  const rounded = Math.round(raw * 2) / 2;
  return Math.max(minSize, Math.min(maxSize, rounded));
}

export interface FormFactorLayoutResult {
  compactLandscape: boolean;
  splitActive: boolean;
  effectiveOneHandedMode: OneHandedMode;
  splitGapPx: number;
}

export function resolveFormFactorLayout(
  settings: Pick<
    KeyboardSettings,
    | 'landscapeCompactMode'
    | 'splitLayoutMode'
    | 'splitGapPx'
    | 'oneHandedMode'
    | 'keyboardLayoutMode'
  >,
  viewport: { isLandscape: boolean; isWideScreen: boolean }
): FormFactorLayoutResult {
  const compactLandscape =
    settings.landscapeCompactMode === 'on' ||
    (settings.landscapeCompactMode === 'auto' && viewport.isLandscape);

  const clampedGap = Math.max(
    SPLIT_GAP_MIN,
    Math.min(
      SPLIT_GAP_MAX,
      Math.round(Number.isFinite(settings.splitGapPx) ? settings.splitGapPx : SPLIT_GAP_DEFAULT)
    )
  );

  // T9 3x4 keypad stays unified (splitting a 3-column numpad breaks ergonomics)
  const canSplit = settings.keyboardLayoutMode !== 't9';
  const wantsSplit =
    canSplit &&
    (settings.splitLayoutMode === 'on' ||
      (settings.splitLayoutMode === 'auto' &&
        (viewport.isLandscape || viewport.isWideScreen)));

  // Explicit one-handed choice wins over 'auto' split, while explicit 'on' split wins over one-handed
  const splitActive =
    settings.splitLayoutMode === 'on'
      ? canSplit
      : wantsSplit && settings.oneHandedMode === 'off';

  const effectiveOneHandedMode: OneHandedMode = splitActive
    ? 'off'
    : settings.oneHandedMode;

  return {
    compactLandscape,
    splitActive,
    effectiveOneHandedMode,
    splitGapPx: clampedGap,
  };
}

export interface ResolvedFlickChipMetrics {
  fontSizePx: number;
  widthPx: number | null;
  heightPx: number | null;
  outlined: boolean;
}

export function resolveFlickChipMetrics(
  settings: Pick<
    KeyboardSettings,
    | 'flickChipFontSize'
    | 'flickChipWidthPx'
    | 'flickChipHeightPx'
    | 'flickChipOutlined'
  >,
  autoFontSizePx: number
): ResolvedFlickChipMetrics {
  const fontSizePx =
    settings.flickChipFontSize > 0
      ? Math.max(
          FLICK_CHIP_FONT_MIN,
          Math.min(FLICK_CHIP_FONT_MAX, Math.round(settings.flickChipFontSize))
        )
      : autoFontSizePx;
  const widthPx =
    settings.flickChipWidthPx > 0
      ? Math.max(
          FLICK_CHIP_WIDTH_MIN,
          Math.min(FLICK_CHIP_WIDTH_MAX, Math.round(settings.flickChipWidthPx))
        )
      : null;
  const heightPx =
    settings.flickChipHeightPx > 0
      ? Math.max(
          FLICK_CHIP_HEIGHT_MIN,
          Math.min(FLICK_CHIP_HEIGHT_MAX, Math.round(settings.flickChipHeightPx))
        )
      : null;
  return {
    fontSizePx,
    widthPx,
    heightPx,
    outlined: Boolean(settings.flickChipOutlined),
  };
}

export function shouldAutoCapitalize(textBeforeCursor: string): boolean {
  if (!textBeforeCursor || textBeforeCursor.trim().length === 0) {
    return true;
  }
  // Newline before cursor
  if (/\n\s*$/.test(textBeforeCursor)) {
    return true;
  }
  // Sentence-ending punctuation followed by whitespace
  if (/[.!?…]\s+$/.test(textBeforeCursor)) {
    return true;
  }
  return false;
}

export const DOUBLE_SPACE_WINDOW_MS = 700;

export const SMART_PUNCTUATION_CHARS = new Set([
  '.',
  ',',
  '!',
  '?',
  ':',
  ';',
]);

export function isSmartPunctuation(char: string): boolean {
  return char.length === 1 && SMART_PUNCTUATION_CHARS.has(char);
}

export function applySmartPunctuation(
  text: string,
  cursorPos: number,
  char: string
): { nextText: string; nextCursor: number; applied: boolean } {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  if (!isSmartPunctuation(char)) {
    return { nextText: text, nextCursor: safeCursor, applied: false };
  }

  const before = text.slice(0, safeCursor);
  const after = text.slice(safeCursor);

  // Strip trailing horizontal spaces when preceded by non-whitespace (e.g. "Привет " + "," -> "Привет, ")
  const trimmedBefore = /\S[ \t]+$/.test(before)
    ? before.replace(/[ \t]+$/, '')
    : before;

  const cleanAfter = /^[ \t]+/.test(after)
    ? after.replace(/^[ \t]+/, '')
    : after;

  const nextBefore = trimmedBefore + char + ' ';
  return {
    nextText: nextBefore + cleanAfter,
    nextCursor: nextBefore.length,
    applied: true,
  };
}

export function applyDoubleSpacePeriod(
  text: string,
  cursorPos: number
): { nextText: string; nextCursor: number; applied: boolean } {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeCursor);
  const after = text.slice(safeCursor);

  // Convert trailing "<wordChar/closingBracket/quote><1 or 2 spaces>" into "<char>. "
  const match = before.match(/([a-zA-Zа-яА-ЯёЁ0-9)"»'%])( {1,2})$/);
  if (match) {
    const spacesLen = match[2].length;
    const cleanAfter = after.replace(/^[ \t]+/, '');
    const nextBefore = before.slice(0, -spacesLen) + '. ';
    return {
      nextText: nextBefore + cleanAfter,
      nextCursor: nextBefore.length,
      applied: true,
    };
  }
  return { nextText: text, nextCursor: safeCursor, applied: false };
}

export interface PendingAutocorrectUndo {
  originalWord: string;
  correctedWord: string;
  expectedBeforeCursor: string;
}

export function applyBackspaceAutocorrectUndo(
  text: string,
  cursorPos: number,
  pending: PendingAutocorrectUndo | null
): {
  nextText: string;
  nextCursor: number;
  reverted: boolean;
  restoredWord: string | null;
} {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  if (!pending) {
    return {
      nextText: text,
      nextCursor: safeCursor,
      reverted: false,
      restoredWord: null,
    };
  }

  const before = text.slice(0, safeCursor);
  const after = text.slice(safeCursor);
  const expectedSuffix = `${pending.correctedWord} `;

  if (
    before !== pending.expectedBeforeCursor ||
    !before.endsWith(expectedSuffix)
  ) {
    return {
      nextText: text,
      nextCursor: safeCursor,
      reverted: false,
      restoredWord: null,
    };
  }

  const prefix = before.slice(0, before.length - expectedSuffix.length);
  const nextBefore = prefix + pending.originalWord;
  return {
    nextText: nextBefore + after,
    nextCursor: nextBefore.length,
    reverted: true,
    restoredWord: pending.originalWord,
  };
}

export const DEFAULT_QUICK_PHRASES: Record<LanguageCode, string[]> = {
  ru: [
    'Сейчас перезвоню',
    'Буду через 10 минут',
    'Отправил на почту, проверь пожалуйста',
    'Договорились, спасибо!',
    'На созвоне, напишу чуть позже',
    'Давай обсудим завтра утром',
  ],
  en: [
    'I will call you right back',
    'On my way, 10 mins out',
    'Sent to your email, please check',
    'Sounds good, thank you!',
    'In a meeting right now, text you soon',
    "Let's sync tomorrow morning",
  ],
};
