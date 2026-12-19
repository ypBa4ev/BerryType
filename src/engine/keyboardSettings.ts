import type { LanguageCode } from './keyboardLayouts';

export type OneHandedMode = 'off' | 'left' | 'right';
export type SwipeSensitivity = 'low' | 'medium' | 'high';
export type KeyboardLayoutMode = 'qwerty' | 't9';

export interface KeyboardSettings {
  // 1. Прогнозирование и исправление (выделенные пункты)
  autoCorrect: boolean;
  autoCapitalize: boolean;
  doubleSpacePeriod: boolean;
  emojiPrediction: boolean;
  userDictionaries: boolean;
  suggestContactNames: boolean;
  xt9Enabled: boolean;

  // 2. Обратная связь по нажатию клавиш
  hapticEnabled: boolean;
  hapticDurationMs: number; // 0 = системное по умолчанию (12 мс)
  soundVolume: number; // 1..10 (по умолчанию 8)
  keyMagnification: boolean;
  popupDismissDelayMs: number; // 0 = по умолчанию, 60, 120, 200

  // 3. Расширения, ряд цифр, одной рукой и свайпы
  showQuickModesBar: boolean;
  swipeExtensionsEnabled: boolean;
  numberRowEnabled: boolean;
  oneHandedMode: OneHandedMode;
  swipeSensitivity: SwipeSensitivity;
  keyboardLayoutMode: KeyboardLayoutMode;
  textShortcutsEnabled: boolean;
}

export const DEFAULT_KEYBOARD_SETTINGS: KeyboardSettings = {
  autoCorrect: true,
  autoCapitalize: true,
  doubleSpacePeriod: true,
  emojiPrediction: true,
  userDictionaries: true,
  suggestContactNames: true,
  xt9Enabled: true,
  hapticEnabled: true,
  hapticDurationMs: 0,
  soundVolume: 8,
  keyMagnification: true,
  popupDismissDelayMs: 0,
  showQuickModesBar: true,
  swipeExtensionsEnabled: true,
  numberRowEnabled: false,
  oneHandedMode: 'off',
  swipeSensitivity: 'medium',
  keyboardLayoutMode: 'qwerty',
  textShortcutsEnabled: true,
};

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
