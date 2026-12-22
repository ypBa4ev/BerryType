import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  Check,
  ClipboardList,
  CornerDownLeft,
  Delete,
  Globe,
  GraduationCap,
  LayoutGrid,
  Pencil,
  Search,
  Send,
  Settings,
  Smile,
} from 'lucide-react';
import type { EnterActionType, LangSwitchMode, LanguageCode } from '../engine/keyboardLayouts';
import type { ShiftMode } from '../engine/predictor';
import type { MonetTokens } from '../theme/materialYou';
import {
  KEY_HOLD_POPUP_DELAY_MS,
  buildAltPopupDisplayChars,
  computeBackspaceRepeatDelayMs,
  computeTrackpadCursorDelta,
  resolveAltPopupAlign,
  resolveAltPopupIndexFromRange,
  resolveGestureConfig,
  type AltPopupAlign,
} from '../engine/gestures';
import {
  resolveKeyTypography,
  resolveLongPressDelayMs,
  scaleKeyFont,
  type ResolvedKeyTypography,
} from '../engine/keyboardSettings';
import {
  T9_NUMPAD_KEYS,
  getT9Keypad,
  getT9SymbolPages,
  type T9InputMode,
  type T9SymbolKeySpec,
} from '../engine/xt9';
import type { TactileSoundKind } from '../utils/tactileAudio';

interface T9KeypadGridProps {
  lang: LanguageCode;
  langSwitchMode: LangSwitchMode;
  shiftMode: ShiftMode;
  enterAction: EnterActionType;
  enterAccent: boolean;
  physicalEmulation: boolean;
  darkMode: boolean;
  keyMagnification: boolean;
  swipeSensitivity: 'low' | 'medium' | 'high';
  longPressDelayMs?: number;
  t9Digits: string;
  t9InputMode?: T9InputMode;
  keyTypography?: ResolvedKeyTypography;
  tokens: MonetTokens['light'];
  fretHeightPx: number;
  allowSuggestions: boolean;
  isSymbols: boolean;
  activeDrawer?: string;
  onDigitPress: (digit: string) => void;
  onLongDigit: (ch: string) => void;
  onChar: (ch: string) => void;
  onPunctuationTap: () => void;
  onCycleCandidate: () => void;
  onToggleT9InputMode?: () => void;
  onToggleLang: () => void;
  onSpace: () => void;
  onBackspace: () => void;
  onDeleteWord: () => void;
  onChangeShiftMode: React.Dispatch<React.SetStateAction<ShiftMode>>;
  onShiftSelection?: () => string | null;
  onOpenSymbols: () => void;
  onCloseSymbols: () => void;
  onOpenSettings?: () => void;
  onOpenEditor?: () => void;
  onOpenClipboard?: () => void;
  onOpenEmoji?: () => void;
  onLearnT9Word?: () => void;
  onEnter: () => void;
  onCursorMove: (delta: number) => void;
  emitFeedback: (kind: TactileSoundKind) => void;
}

interface SymAltPopupState {
  keyId: string;
  chars: string[];
  align: AltPopupAlign;
  defaultIndex: number;
  selectedIndex: number;
}

const NOKIA_LATIN_LEGEND: Record<string, string> = {
  '1': '@',
  '2': 'abc',
  '3': 'def',
  '4': 'ghi',
  '5': 'jkl',
  '6': 'mno',
  '7': 'pqrs',
  '8': 'tuv',
  '9': 'wxyz',
};

const NOKIA_RU_KEY_LABEL: Record<string, string> = {
  '1': '.,?!:',
  '2': 'АБВГ',
  '3': 'ДЕЖЗ',
  '4': 'ИЙКЛ',
  '5': 'МНОП',
  '6': 'РСТУ',
  '7': 'ФХЦЧ',
  '8': 'ШЩЪЫ',
  '9': 'ЬЭЮЯ',
};

const ShiftGlyph: React.FC<{ mode: ShiftMode; sizePx?: number }> = ({ mode, sizePx = 12 }) => {
  if (mode === 'caps') {
    return (
      <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2.5L20.5 11.2H15.5V16.5H8.5V11.2H3.5L12 2.5Z" fill="currentColor" />
        <rect x="8.5" y="18.8" width="7" height="2.8" rx="0.6" fill="currentColor" />
      </svg>
    );
  }
  if (mode === 'once') {
    return (
      <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3.5L20.5 12.5H15.5V20H8.5V12.5H3.5L12 3.5Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 4L20 12.5H15.3V19.5H8.7V12.5H4L12 4Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const T9KeypadGrid: React.FC<T9KeypadGridProps> = ({
  lang,
  langSwitchMode,
  shiftMode,
  enterAction,
  enterAccent,
  physicalEmulation,
  darkMode,
  keyMagnification,
  swipeSensitivity,
  t9Digits,
  t9InputMode = 't9',
  tokens,
  fretHeightPx,
  allowSuggestions,
  isSymbols,
  activeDrawer = 'none',
  onDigitPress,
  onLongDigit,
  onChar,
  onPunctuationTap,
  onCycleCandidate,
  onToggleT9InputMode,
  onToggleLang,
  onSpace,
  onBackspace,
  onDeleteWord,
  onChangeShiftMode,
  onShiftSelection,
  onOpenSymbols,
  onCloseSymbols,
  onOpenSettings,
  onOpenEditor,
  onOpenClipboard,
  onOpenEmoji,
  onLearnT9Word,
  onEnter,
  onCursorMove,
  emitFeedback,
  longPressDelayMs = KEY_HOLD_POPUP_DELAY_MS,
  keyTypography,
}) => {
  const effectiveHoldMs = resolveLongPressDelayMs(longPressDelayMs);
  const typo = keyTypography ?? resolveKeyTypography({});
  const weightMainClass = typo.bold ? 'font-bold' : 'font-semibold';
  const [symPage, setSymPage] = useState<0 | 1>(0);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [holdPopupChar, setHoldPopupChar] = useState<{ key: string; label: string } | null>(null);
  const [symAltPopup, setSymAltPopup] = useState<SymAltPopupState | null>(null);
  const [zeroScrubbing, setZeroScrubbing] = useState(false);
  const [zeroLangPrimed, setZeroLangPrimed] = useState(false);

  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);
  const symAltPopupRef = useRef<SymAltPopupState | null>(null);
  const symAltPopupElRef = useRef<HTMLDivElement | null>(null);
  const bsInitialTimerRef = useRef<number | null>(null);
  const bsRepeatTimerRef = useRef<number | null>(null);
  const bsRepeatedRef = useRef(false);
  const lastShiftTapRef = useRef(0);
  const pointerStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    lastX: number;
    remainder: number;
    scrubbed: boolean;
  } | null>(null);

  const thresholds = resolveGestureConfig(swipeSensitivity);
  const keypad = getT9Keypad(lang);
  const symbolPages = getT9SymbolPages(lang);
  const isMultitap = t9InputMode === 'multitap';
  const isNumpad = t9InputMode === 'numpad';
  const hasActiveT9 = !isMultitap && !isNumpad && t9Digits.length > 0 && allowSuggestions;

  useEffect(() => {
    if (!isSymbols) {
      setSymPage(0);
      symAltPopupRef.current = null;
      setSymAltPopup(null);
    }
  }, [isSymbols]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const clearBsTimers = useCallback(() => {
    if (bsInitialTimerRef.current) {
      window.clearTimeout(bsInitialTimerRef.current);
      bsInitialTimerRef.current = null;
    }
    if (bsRepeatTimerRef.current) {
      window.clearTimeout(bsRepeatTimerRef.current);
      bsRepeatTimerRef.current = null;
    }
    bsRepeatedRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      clearBsTimers();
    };
  }, [clearBsTimers, clearHoldTimer]);

  const handleDigitDown =
    (keyId: string, holdChar: string, customHoldAction?: () => void) =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      clearHoldTimer();
      holdTriggeredRef.current = false;
      pointerStateRef.current = {
        id: keyId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        remainder: 0,
        scrubbed: false,
      };
      setPressedKey(keyId);
      if (keyMagnification && !customHoldAction) {
        setHoldPopupChar({ key: keyId, label: holdChar });
      }
      holdTimerRef.current = window.setTimeout(() => {
        holdTriggeredRef.current = true;
        if (!customHoldAction) {
          setHoldPopupChar({ key: keyId, label: holdChar });
        }
        emitFeedback('flick');
        if (customHoldAction) {
          customHoldAction();
        } else {
          onLongDigit(holdChar);
        }
      }, effectiveHoldMs);
    };

  const handleDigitUp = (onTap: () => void) => () => {
    clearHoldTimer();
    const wasHold = holdTriggeredRef.current;
    holdTriggeredRef.current = false;
    pointerStateRef.current = null;
    setPressedKey(null);
    setHoldPopupChar(null);
    if (!wasHold) {
      onTap();
    }
  };

  const handleSymDown =
    (spec: T9SymbolKeySpec, colIdx: number) =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      clearHoldTimer();
      holdTriggeredRef.current = false;
      symAltPopupRef.current = null;
      setSymAltPopup(null);
      pointerStateRef.current = {
        id: spec.id,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        remainder: 0,
        scrubbed: false,
      };
      setPressedKey(spec.id);
      if (keyMagnification) {
        setHoldPopupChar({ key: spec.id, label: spec.label });
      }
      if (spec.popupChars.length > 0) {
        holdTimerRef.current = window.setTimeout(() => {
          setHoldPopupChar(null);
          if (spec.popupChars.length === 1) {
            holdTriggeredRef.current = true;
            emitFeedback('flick');
            onChar(spec.popupChars[0]);
            return;
          }
          const align: AltPopupAlign =
            colIdx === 0 ? 'left' : colIdx === 2 ? 'right' : 'center';
          const { displayChars, defaultIndex } = buildAltPopupDisplayChars(
            spec.popupChars,
            align
          );
          const nextPopup: SymAltPopupState = {
            keyId: spec.id,
            chars: displayChars,
            align,
            defaultIndex,
            selectedIndex: defaultIndex,
          };
          symAltPopupRef.current = nextPopup;
          setSymAltPopup(nextPopup);
          emitFeedback('flick');
        }, effectiveHoldMs);
      }
    };

  const handleSymMove =
    (spec: T9SymbolKeySpec) => (e: React.PointerEvent<HTMLButtonElement>) => {
      const sess = pointerStateRef.current;
      if (!sess || sess.id !== spec.id) return;
      const dx = e.clientX - sess.startX;
      const dy = e.clientY - sess.startY;

      const activeAlt = symAltPopupRef.current;
      if (activeAlt && activeAlt.keyId === spec.id) {
        const rect = symAltPopupElRef.current?.getBoundingClientRect();
        const nextIdx = rect
          ? resolveAltPopupIndexFromRange(
              e.clientX,
              rect.left,
              rect.width,
              activeAlt.chars.length,
              dx,
              activeAlt.defaultIndex,
              thresholds.altDragActivationPx
            )
          : activeAlt.defaultIndex;
        if (nextIdx !== activeAlt.selectedIndex) {
          const updated = { ...activeAlt, selectedIndex: nextIdx };
          symAltPopupRef.current = updated;
          setSymAltPopup(updated);
          emitFeedback('tap');
        }
        return;
      }

      if (Math.hypot(dx, dy) >= thresholds.holdCancelThresholdPx) {
        clearHoldTimer();
      }
    };

  const handleSymUp = (spec: T9SymbolKeySpec) => () => {
    clearHoldTimer();
    const activeAlt = symAltPopupRef.current;
    const wasHold = holdTriggeredRef.current;
    holdTriggeredRef.current = false;
    symAltPopupRef.current = null;
    pointerStateRef.current = null;
    setSymAltPopup(null);
    setPressedKey(null);
    setHoldPopupChar(null);

    if (activeAlt && activeAlt.keyId === spec.id) {
      const chosen = activeAlt.chars[activeAlt.selectedIndex] ?? spec.label;
      emitFeedback('flick');
      onChar(chosen);
      return;
    }
    if (!wasHold) {
      emitFeedback('tap');
      onChar(spec.label);
    }
  };

  const handleZeroDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    clearHoldTimer();
    holdTriggeredRef.current = false;
    setZeroScrubbing(false);
    setZeroLangPrimed(false);
    pointerStateRef.current = {
      id: '0',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      remainder: 0,
      scrubbed: false,
    };
    setPressedKey('0');
    holdTimerRef.current = window.setTimeout(() => {
      if (pointerStateRef.current?.scrubbed) return;
      holdTriggeredRef.current = true;
      setHoldPopupChar({ key: '0', label: '0' });
      emitFeedback('flick');
      onLongDigit('0');
    }, effectiveHoldMs);
  };

  const handleZeroMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const sess = pointerStateRef.current;
    if (!sess || sess.id !== '0') return;
    const totalDx = e.clientX - sess.startX;
    if (Math.abs(totalDx) >= thresholds.holdCancelThresholdPx && !sess.scrubbed) {
      clearHoldTimer();
      setHoldPopupChar(null);
    }
    if (langSwitchMode === 'swipe' || langSwitchMode === 'both') {
      if (Math.abs(totalDx) >= thresholds.spacebarSwipeThresholdPx) {
        setZeroLangPrimed(true);
        setZeroScrubbing(false);
        sess.scrubbed = true;
        return;
      }
      setZeroLangPrimed(false);
    }
    if (Math.abs(totalDx) >= thresholds.holdCancelThresholdPx) {
      sess.scrubbed = true;
      setZeroScrubbing(true);
      const { steps, remainderPx } = computeTrackpadCursorDelta(
        sess.remainder + (e.clientX - sess.lastX),
        thresholds.trackpadStepPx
      );
      sess.remainder = remainderPx;
      sess.lastX = e.clientX;
      if (steps !== 0) {
        emitFeedback('tap');
        onCursorMove(steps);
      }
    }
  };

  const handleZeroUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    clearHoldTimer();
    const sess = pointerStateRef.current;
    const wasHold = holdTriggeredRef.current;
    holdTriggeredRef.current = false;
    pointerStateRef.current = null;
    setPressedKey(null);
    setHoldPopupChar(null);
    setZeroScrubbing(false);
    setZeroLangPrimed(false);
    if (wasHold || !sess) return;
    const totalDx = e.clientX - sess.startX;
    if (
      (langSwitchMode === 'swipe' || langSwitchMode === 'both') &&
      Math.abs(totalDx) >= thresholds.spacebarSwipeThresholdPx
    ) {
      emitFeedback('flick');
      onToggleLang();
      return;
    }
    if (sess.scrubbed) return;
    emitFeedback('tap');
    onSpace();
  };

  const handleBackspaceDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    clearBsTimers();
    pointerStateRef.current = {
      id: 'bs',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      remainder: 0,
      scrubbed: false,
    };
    setPressedKey('bs');
    const startedAt = Date.now();
    const scheduleTick = () => {
      const elapsed = Date.now() - startedAt;
      const delay = computeBackspaceRepeatDelayMs(elapsed);
      bsRepeatTimerRef.current = window.setTimeout(() => {
        bsRepeatedRef.current = true;
        emitFeedback('delete');
        onBackspace();
        scheduleTick();
      }, delay);
    };
    bsInitialTimerRef.current = window.setTimeout(() => {
      bsRepeatedRef.current = true;
      emitFeedback('delete');
      onBackspace();
      scheduleTick();
    }, effectiveHoldMs);
  };

  const handleBackspaceUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const sess = pointerStateRef.current;
    const wasRepeat = bsRepeatedRef.current;
    clearBsTimers();
    pointerStateRef.current = null;
    setPressedKey(null);
    if (wasRepeat || !sess) return;
    const dx = e.clientX - sess.startX;
    const dy = e.clientY - sess.startY;
    if (dx <= -thresholds.swipeLeftThresholdPx && Math.abs(dy) < 48) {
      emitFeedback('delete');
      onDeleteWord();
      return;
    }
    emitFeedback('delete');
    onBackspace();
  };

  const handleCancelPointer = () => {
    clearHoldTimer();
    clearBsTimers();
    holdTriggeredRef.current = false;
    symAltPopupRef.current = null;
    pointerStateRef.current = null;
    setSymAltPopup(null);
    setPressedKey(null);
    setHoldPopupChar(null);
    setZeroScrubbing(false);
    setZeroLangPrimed(false);
  };

  const handleShiftTap = () => {
    emitFeedback('tap');
    const transformed = onShiftSelection?.();
    if (transformed) {
      lastShiftTapRef.current = 0;
      return;
    }
    const now = Date.now();
    const isDouble = now - lastShiftTapRef.current <= 340;
    lastShiftTapRef.current = now;
    if (shiftMode === 'caps') {
      onChangeShiftMode('off');
    } else if (isDouble) {
      onChangeShiftMode('caps');
    } else if (shiftMode === 'once') {
      onChangeShiftMode('off');
    } else {
      onChangeShiftMode('once');
    }
  };

  const keyStyle = (
    keyId: string,
    variant: 'digit' | 'action' | 'shift-once' | 'shift-caps' | 'enter'
  ): React.CSSProperties => {
    const pressed = pressedKey === keyId;
    let bg = tokens.keyBg;
    let fg = tokens.keyText;
    if (variant === 'enter') {
      bg = enterAccent ? tokens.primary : tokens.primaryContainer;
      fg = enterAccent ? tokens.onPrimary : tokens.onPrimaryContainer;
    } else if (variant === 'shift-caps') {
      bg = tokens.primary;
      fg = tokens.onPrimary;
    } else if (variant === 'shift-once') {
      bg = tokens.primaryContainer;
      fg = tokens.onPrimaryContainer;
    } else if (variant === 'action') {
      bg = tokens.actionKeyBg;
      fg = tokens.actionKeyText;
    }
    return {
      backgroundColor: bg,
      color: fg,
      borderColor: physicalEmulation ? tokens.keyBorder : 'transparent',
      boxShadow: physicalEmulation
        ? pressed
          ? 'inset 0 2px 4px rgba(0,0,0,0.22)'
          : `0 2px 0 ${tokens.keyShadow}, inset 0 1px 0 rgba(255,255,255,${darkMode ? '0.09' : '0.82'})`
        : pressed
          ? 'inset 0 1px 2px rgba(0,0,0,0.12)'
          : '0 1px 2px rgba(0,0,0,0.06)',
      transform: pressed ? 'translateY(1.5px) scale(0.97)' : 'translateY(0) scale(1)',
    };
  };

  const keyCls = physicalEmulation
    ? 'relative h-full w-full rounded-[10px] border flex flex-col items-center justify-center px-0.5 transition-all duration-100 select-none overflow-hidden'
    : 'relative h-full w-full rounded-xl border border-transparent flex flex-col items-center justify-center px-0.5 transition-all duration-100 select-none overflow-hidden';

  const railKeyCls = physicalEmulation
    ? 'relative h-full w-full rounded-[10px] border flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all duration-100 select-none overflow-hidden'
    : 'relative h-full w-full rounded-xl border border-transparent flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all duration-100 select-none overflow-hidden';

  const renderEnterIcon = () => {
    const cls = 'w-3.5 h-3.5';
    if (enterAction === 'search') return <Search className={cls} aria-hidden="true" />;
    if (enterAction === 'send') return <Send className={cls} aria-hidden="true" />;
    if (enterAction === 'go') return <ArrowRight className={cls} aria-hidden="true" />;
    if (enterAction === 'next') return <ArrowRightToLine className={cls} aria-hidden="true" />;
    if (enterAction === 'previous') return <ArrowLeft className={cls} aria-hidden="true" />;
    if (enterAction === 'done') return <Check className={cls} aria-hidden="true" />;
    return <CornerDownLeft className={cls} aria-hidden="true" />;
  };

  const enterLabel =
    enterAction === 'send'
      ? 'Отпр'
      : enterAction === 'search'
        ? 'Поиск'
        : enterAction === 'done'
          ? 'Готово'
          : enterAction === 'go'
            ? 'Перейти'
            : enterAction === 'next'
              ? 'Далее'
              : 'Ввод';

  // Left utility rail (Nokia N70: Настр / Меню / Правка / RU-EN)
  const renderLeftRailButton = (rIdx: number) => {
    if (rIdx === 0) {
      return (
        <button
          type="button"
          data-testid="t9-rail-settings"
          onClick={() => {
            emitFeedback('tap');
            onOpenSettings?.();
          }}
          aria-label="Настройки клавиатуры"
          className={railKeyCls}
          style={keyStyle('rail-settings', activeDrawer === 'settings' ? 'shift-once' : 'action')}
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[8.5px] font-semibold leading-none tracking-tight">Настр</span>
        </button>
      );
    }

    if (rIdx === 1) {
      if (isSymbols) {
        return (
          <button
            type="button"
            data-testid="t9-key-alpha"
            onClick={() => {
              emitFeedback('tap');
              onCloseSymbols();
            }}
            aria-label="Вернуться к буквам T9"
            className={railKeyCls}
            style={keyStyle('alpha', 'shift-once')}
          >
            <span className="text-[11px] font-bold leading-none">
              {lang === 'ru' ? 'АБВ' : 'ABC'}
            </span>
          </button>
        );
      }
      return (
        <button
          type="button"
          data-testid="t9-key-symbols"
          onClick={() => {
            emitFeedback('tap');
            onOpenSymbols();
          }}
          aria-label="Меню символов T9"
          className={railKeyCls}
          style={keyStyle('sym', 'action')}
        >
          <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[8.5px] font-semibold leading-none tracking-tight">Меню</span>
        </button>
      );
    }

    if (rIdx === 2) {
      return (
        <button
          type="button"
          data-testid="t9-rail-editor"
          onClick={() => {
            emitFeedback('tap');
            onOpenEditor?.();
          }}
          aria-label="Правка и курсор"
          className={railKeyCls}
          style={keyStyle('rail-editor', activeDrawer === 'editor' ? 'shift-once' : 'action')}
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[8.5px] font-semibold leading-none tracking-tight">Правка</span>
        </button>
      );
    }

    // Row 3: RU / EN switch (hold inserts #)
    return (
      <div className="relative h-full">
        {holdPopupChar?.key === '#' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
            style={{
              backgroundColor: tokens.primaryContainer,
              color: tokens.onPrimaryContainer,
              borderColor: tokens.primary,
            }}
          >
            #
          </div>
        )}
        <button
          type="button"
          data-testid="t9-key-hash"
          onPointerDown={handleDigitDown('#', '#')}
          onPointerUp={handleDigitUp(() => {
            emitFeedback('tap');
            onToggleLang();
          })}
          onPointerCancel={handleCancelPointer}
          aria-label="Переключить язык RU/EN (удержание — #)"
          className={railKeyCls}
          style={keyStyle('#', 'action')}
        >
          <Globe className="w-3 h-3 opacity-85" aria-hidden="true" />
          <span
            className="px-1.5 py-[1px] rounded text-[8.5px] font-bold uppercase leading-tight"
            style={{
              backgroundColor: tokens.primary,
              color: tokens.onPrimary,
            }}
          >
            {lang}
          </span>
        </button>
      </div>
    );
  };

  // Right action rail (Nokia N70: +T9 / Буфер / C Del / ↵ Ввод)
  const renderRightRailButton = (rIdx: number) => {
    if (rIdx === 0) {
      if (isSymbols) {
        return (
          <button
            type="button"
            data-testid="t9-key-sym-page"
            onClick={() => {
              emitFeedback('tap');
              setSymPage((p) => (p === 0 ? 1 : 0));
            }}
            aria-label={`Страница символов ${symPage + 1} из 2`}
            className={railKeyCls}
            style={keyStyle('sympage', symPage === 1 ? 'shift-once' : 'action')}
          >
            <span className="text-[11px] font-bold leading-none font-mono tabular-nums">
              {symPage === 0 ? '1/2' : '2/2'}
            </span>
          </button>
        );
      }
      if (hasActiveT9) {
        return (
          <button
            type="button"
            data-testid="t9-rail-learn"
            onClick={() => {
              emitFeedback('flick');
              if (onLearnT9Word) {
                onLearnT9Word();
              } else {
                onCycleCandidate();
              }
            }}
            aria-label="Запомнить слово в словарь T9"
            title="Добавить текущее слово в словарь T9"
            className={railKeyCls}
            style={keyStyle('rail-t9', 'shift-once')}
          >
            <div className="flex items-center gap-0.5 leading-none">
              <span className="text-[9px] font-bold">+</span>
              <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <span className="text-[8.5px] font-bold leading-none">T9</span>
          </button>
        );
      }

      const multitapLabel = lang === 'ru' ? 'АБВ' : 'ABC';
      const topLabel = isNumpad ? '123' : isMultitap ? multitapLabel : 'T9';
      const subLabel = isNumpad ? '→ T9' : isMultitap ? '↔ 123' : `↔ ${multitapLabel}`;
      const ariaLabel = isNumpad
        ? 'Вернуться в предиктивный режим T9'
        : isMultitap
          ? 'Переключить на цифровую панель 123 / NumPad'
          : `Переключить на посимвольный ввод ${multitapLabel}`;
      const titleLabel = isNumpad
        ? 'Вернуться в режим T9'
        : isMultitap
          ? 'Открыть экран 123 / NumPad'
          : `Включить посимвольный перебор (${multitapLabel})`;
      return (
        <button
          type="button"
          data-testid="t9-rail-learn"
          data-t9-mode={t9InputMode}
          onClick={() => {
            emitFeedback('flick');
            onToggleT9InputMode?.();
          }}
          aria-label={ariaLabel}
          title={titleLabel}
          className={railKeyCls}
          style={keyStyle('rail-t9', isNumpad || isMultitap ? 'shift-caps' : 'action')}
        >
          <span className="text-[10px] font-bold leading-none font-mono tabular-nums">
            {topLabel}
          </span>
          <span className="text-[7.5px] font-semibold leading-none opacity-80">
            {subLabel}
          </span>
        </button>
      );
    }

    if (rIdx === 1) {
      return (
        <button
          type="button"
          data-testid="t9-rail-clipboard"
          onClick={() => {
            emitFeedback('tap');
            onOpenClipboard?.();
          }}
          aria-label="Буфер обмена"
          className={railKeyCls}
          style={keyStyle('rail-clip', activeDrawer === 'clipboard' ? 'shift-once' : 'action')}
        >
          <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[8.5px] font-semibold leading-none tracking-tight">Буфер</span>
        </button>
      );
    }

    if (rIdx === 2) {
      return (
        <button
          type="button"
          data-testid="t9-key-backspace"
          onPointerDown={handleBackspaceDown}
          onPointerUp={handleBackspaceUp}
          onPointerCancel={handleCancelPointer}
          aria-label="Удалить цифру или символ"
          className={railKeyCls}
          style={keyStyle('bs', 'action')}
        >
          <Delete className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[8.5px] font-semibold leading-none">C / Del</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        data-testid="t9-key-enter"
        onClick={() => {
          emitFeedback('enter');
          onEnter();
        }}
        aria-label="Отправка или ввод"
        className={railKeyCls}
        style={keyStyle('enter', 'enter')}
      >
        {renderEnterIcon()}
        <span className="text-[8.5px] font-semibold leading-none">{enterLabel}</span>
      </button>
    );
  };

  if (isSymbols) {
    const pageSpecs = symbolPages[symPage];
    const symRows = [
      pageSpecs.slice(0, 3),
      pageSpecs.slice(3, 6),
      pageSpecs.slice(6, 9),
      pageSpecs.slice(9, 12),
    ];

    return (
      <div
        data-testid="t9-keypad-grid"
        data-mode="symbols"
        data-layout="nokia-n70"
        className="flex-1 min-h-0 flex flex-col gap-[4px] pt-1 px-0.5"
      >
        {symRows.map((rowSpecs, rIdx) => (
          <React.Fragment key={`t9-sym-row-${rIdx}`}>
            <div className="flex-1 min-h-0 grid grid-cols-[0.76fr_1fr_1fr_1fr_0.76fr] gap-1">
              {renderLeftRailButton(rIdx)}

              {rowSpecs.map((spec, colIdx) => {
                const flatIdx = rIdx * 3 + colIdx;
                if (spec.isSpace) {
                  return (
                    <div key={spec.id} className="relative h-full">
                      {holdPopupChar?.key === '0' && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
                          style={{
                            backgroundColor: tokens.primaryContainer,
                            color: tokens.onPrimaryContainer,
                            borderColor: tokens.primary,
                          }}
                        >
                          0
                        </div>
                      )}
                      <button
                        type="button"
                        data-testid="t9-key-0"
                        onPointerDown={handleZeroDown}
                        onPointerMove={handleZeroMove}
                        onPointerUp={handleZeroUp}
                        onPointerCancel={handleCancelPointer}
                        aria-label="Пробел и 0 (свайп — язык или курсор)"
                        className={keyCls}
                        style={keyStyle('0', 'digit')}
                      >
                        <span
                          className="font-bold font-mono tabular-nums leading-none"
                          style={{
                            fontSize: `${scaleKeyFont(13, typo.fontScale, 10, 19)}px`,
                          }}
                        >
                          0
                        </span>
                        {typo.showT9PrimaryLetters && (
                          <span
                            className="font-semibold leading-tight"
                            style={{
                              fontSize: `${scaleKeyFont(9.5, typo.subLabelScale, 7, 13.5)}px`,
                              color:
                                zeroLangPrimed || zeroScrubbing
                                  ? tokens.primary
                                  : tokens.keySubText,
                            }}
                          >
                            {zeroLangPrimed
                              ? lang === 'ru'
                                ? '→EN'
                                : '→RU'
                              : zeroScrubbing
                                ? '◀▶'
                                : '␣ (i)'}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                }

                const isAltPopupOpen = symAltPopup?.keyId === spec.id;
                const altPopupAlignPos =
                  symAltPopup?.align === 'left'
                    ? 'left-0'
                    : symAltPopup?.align === 'right'
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';

                return (
                  <div key={spec.id} className="relative h-full">
                    {isAltPopupOpen && symAltPopup && (
                      <div
                        ref={symAltPopupElRef}
                        aria-hidden="true"
                        className={`pointer-events-none absolute -top-[44px] ${altPopupAlignPos} z-40 flex items-center gap-0.5 rounded-xl border p-1 shadow-lg`}
                        style={{
                          backgroundColor: tokens.stripBg,
                          borderColor: tokens.primary,
                        }}
                      >
                        {symAltPopup.chars.map((altCh, idx) => {
                          const selected = idx === symAltPopup.selectedIndex;
                          return (
                            <div
                              key={`${altCh}-${idx}`}
                              className="w-7 h-8 rounded-lg flex items-center justify-center text-[15px] font-semibold"
                              style={{
                                backgroundColor: selected
                                  ? tokens.primary
                                  : tokens.keyBg,
                                color: selected
                                  ? tokens.onPrimary
                                  : tokens.keyText,
                              }}
                            >
                              {altCh}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {holdPopupChar?.key === spec.id && !isAltPopupOpen && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
                        style={{
                          backgroundColor: tokens.primaryContainer,
                          color: tokens.onPrimaryContainer,
                          borderColor: tokens.primary,
                        }}
                      >
                        {holdPopupChar.label}
                      </div>
                    )}

                    <button
                      type="button"
                      data-testid={`t9-sym-key-${flatIdx}`}
                      onPointerDown={handleSymDown(spec, colIdx)}
                      onPointerMove={handleSymMove(spec)}
                      onPointerUp={handleSymUp(spec)}
                      onPointerCancel={handleCancelPointer}
                      aria-label={`Символ ${spec.label}${spec.alt ? ` (удержание — ${spec.alt})` : ''}`}
                      className={keyCls}
                      style={keyStyle(spec.id, 'digit')}
                    >
                      {spec.alt && typo.showQwertyAltLabels && (
                        <span
                          className="absolute top-[2px] right-[4px] font-semibold leading-none opacity-75"
                          style={{
                            color: tokens.keySubText,
                            fontSize: `${scaleKeyFont(8.5, typo.subLabelScale, 6.5, 12.5)}px`,
                          }}
                        >
                          {spec.alt}
                        </span>
                      )}
                      <span
                        className={`${weightMainClass} leading-none`}
                        style={{
                          fontSize: `${scaleKeyFont(16, typo.fontScale, 12, 23)}px`,
                        }}
                      >
                        {spec.label}
                      </span>
                    </button>
                  </div>
                );
              })}

              {renderRightRailButton(rIdx)}
            </div>

            {physicalEmulation && rIdx < 3 && (
              <div
                aria-hidden="true"
                className="mx-1 rounded-full opacity-85 shrink-0"
                style={{
                  background: tokens.fretBar,
                  height: `${fretHeightPx}px`,
                }}
              />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  if (isNumpad) {
    const numRows = [
      T9_NUMPAD_KEYS.slice(0, 3),
      T9_NUMPAD_KEYS.slice(3, 6),
      T9_NUMPAD_KEYS.slice(6, 9),
      T9_NUMPAD_KEYS.slice(9, 12),
    ];

    return (
      <div
        data-testid="t9-keypad-grid"
        data-mode="numpad"
        data-t9-mode="numpad"
        data-layout="nokia-n70"
        className="flex-1 min-h-0 flex flex-col gap-[4px] pt-1 px-0.5"
      >
        {numRows.map((rowSpecs, rIdx) => (
          <React.Fragment key={`t9-num-row-${rIdx}`}>
            <div className="flex-1 min-h-0 grid grid-cols-[0.76fr_1fr_1fr_1fr_0.76fr] gap-1">
              {renderLeftRailButton(rIdx)}

              {rowSpecs.map((spec) => (
                <div key={spec.id} className="relative h-full">
                  {holdPopupChar?.key === `num_${spec.id}` && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
                      style={{
                        backgroundColor: tokens.primaryContainer,
                        color: tokens.onPrimaryContainer,
                        borderColor: tokens.primary,
                      }}
                    >
                      {spec.isSpaceLong ? '␣' : spec.longChar}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid={`t9-num-${spec.id}`}
                    onPointerDown={handleDigitDown(
                      `num_${spec.id}`,
                      spec.isSpaceLong ? '␣' : spec.longChar,
                      () => {
                        if (spec.isSpaceLong) {
                          onSpace();
                        } else {
                          onChar(spec.longChar);
                        }
                      }
                    )}
                    onPointerUp={handleDigitUp(() => {
                      emitFeedback('tap');
                      onChar(spec.primary);
                    })}
                    onPointerCancel={handleCancelPointer}
                    aria-label={
                      spec.isSpaceLong
                        ? '0 (удержание — пробел)'
                        : `${spec.primary} (удержание — ${spec.secondary})`
                    }
                    className={keyCls}
                    style={keyStyle(`num_${spec.id}`, 'digit')}
                  >
                    <span
                      className="font-bold font-mono tabular-nums leading-none"
                      style={{
                        fontSize: `${scaleKeyFont(17, typo.fontScale, 12, 24)}px`,
                      }}
                    >
                      {spec.primary}
                    </span>
                    <span
                      className="mt-[2px] font-semibold leading-none opacity-75"
                      style={{
                        color: tokens.keySubText,
                        fontSize: `${scaleKeyFont(9.5, typo.subLabelScale, 7, 13.5)}px`,
                      }}
                    >
                      {spec.secondary}
                    </span>
                  </button>
                </div>
              ))}

              {renderRightRailButton(rIdx)}
            </div>

            {physicalEmulation && rIdx < 3 && (
              <div
                aria-hidden="true"
                className="mx-1 rounded-full opacity-85 shrink-0"
                style={{
                  background: tokens.fretBar,
                  height: `${fretHeightPx}px`,
                }}
              />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  const digitRows = [
    [keypad[0], keypad[1], keypad[2]],
    [keypad[3], keypad[4], keypad[5]],
    [keypad[6], keypad[7], keypad[8]],
  ];

  return (
    <div
      data-testid="t9-keypad-grid"
      data-mode="alpha"
      data-t9-mode={t9InputMode}
      data-layout="nokia-n70"
      className="flex-1 min-h-0 flex flex-col gap-[4px] pt-1 px-0.5"
    >
      {digitRows.map((rowSpecs, rIdx) => (
        <React.Fragment key={`t9-row-${rIdx}`}>
          <div className="flex-1 min-h-0 grid grid-cols-[0.76fr_1fr_1fr_1fr_0.76fr] gap-1">
            {renderLeftRailButton(rIdx)}

            {rowSpecs.map((spec) => {
              const isOne = spec.digit === '1';
              const isFive = spec.digit === '5';
              const ruLabel = NOKIA_RU_KEY_LABEL[spec.digit] ?? spec.letters;
              const primaryLetters =
                lang === 'ru'
                  ? shiftMode === 'off'
                    ? ruLabel
                    : ruLabel.toUpperCase()
                  : shiftMode === 'off'
                    ? spec.letters.toLowerCase()
                    : spec.letters.toUpperCase();
              const subLegend =
                lang === 'ru'
                  ? NOKIA_LATIN_LEGEND[spec.digit] ?? ''
                  : isOne
                    ? '@'
                    : '';

              return (
                <div key={spec.digit} className="relative h-full">
                  {holdPopupChar?.key === spec.digit && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
                      style={{
                        backgroundColor: tokens.primaryContainer,
                        color: tokens.onPrimaryContainer,
                        borderColor: tokens.primary,
                      }}
                    >
                      {holdPopupChar.label}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid={`t9-key-${spec.digit}`}
                    onPointerDown={handleDigitDown(spec.digit, spec.digit)}
                    onPointerUp={handleDigitUp(() => {
                      if (isOne) {
                        emitFeedback('tap');
                        onPunctuationTap();
                      } else {
                        emitFeedback('tap');
                        onDigitPress(spec.digit);
                      }
                    })}
                    onPointerCancel={handleCancelPointer}
                    aria-label={
                      isOne
                        ? 'Знаки препинания (удержание — 1)'
                        : `Клавиша ${spec.digit} ${primaryLetters}`
                    }
                    className={keyCls}
                    style={keyStyle(spec.digit, 'digit')}
                  >
                    {!typo.showT9PrimaryLetters && !isOne ? (
                      <div className="flex items-center justify-center gap-0.5 leading-none">
                        <span
                          className="font-bold font-mono tabular-nums"
                          style={{
                            fontSize: `${scaleKeyFont(16.5, typo.fontScale, 12, 24)}px`,
                          }}
                        >
                          {spec.digit}
                        </span>
                        {isFive && (
                          <span
                            aria-hidden="true"
                            className="text-[10px] leading-none"
                            style={{ color: tokens.primary }}
                          >
                            •
                          </span>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-baseline gap-1 leading-none whitespace-nowrap">
                          <span
                            className="font-bold font-mono tabular-nums"
                            style={{
                              fontSize: `${scaleKeyFont(
                                typo.showT9SecondaryLegend ? 12.5 : 13.5,
                                typo.fontScale,
                                9.5,
                                18.5
                              )}px`,
                            }}
                          >
                            {spec.digit}
                          </span>
                          <span
                            className={`${weightMainClass} tracking-tight`}
                            style={{
                              fontSize: `${scaleKeyFont(
                                typo.showT9SecondaryLegend ? 10.5 : 11.5,
                                typo.fontScale,
                                8,
                                16
                              )}px`,
                              color: isOne ? tokens.primary : tokens.keyText,
                            }}
                          >
                            {primaryLetters}
                          </span>
                          {isFive && (
                            <span
                              aria-hidden="true"
                              className="text-[10px] leading-none"
                              style={{ color: tokens.primary }}
                            >
                              •
                            </span>
                          )}
                        </div>
                        {subLegend && typo.showT9SecondaryLegend && (
                          <span
                            className="mt-[2px] font-medium leading-none opacity-80"
                            style={{
                              color: tokens.keySubText,
                              fontSize: `${scaleKeyFont(9.5, typo.subLabelScale, 7, 13.5)}px`,
                            }}
                          >
                            {subLegend}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                </div>
              );
            })}

            {renderRightRailButton(rIdx)}
          </div>

          {physicalEmulation && (
            <div
              aria-hidden="true"
              className="mx-1 rounded-full opacity-85 shrink-0"
              style={{
                background: tokens.fretBar,
                height: `${fretHeightPx}px`,
              }}
            />
          )}
        </React.Fragment>
      ))}

      {/* Bottom 4th Row: RU/EN | * +☺ | 0 ␣(i) | ⇧ CAPS # | ↵ Ввод */}
      <div className="flex-1 min-h-0 grid grid-cols-[0.76fr_1fr_1fr_1fr_0.76fr] gap-1">
        {renderLeftRailButton(3)}

        {/* * / + Emoji */}
        <div className="relative h-full">
          {holdPopupChar?.key === '*' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
              style={{
                backgroundColor: tokens.primaryContainer,
                color: tokens.onPrimaryContainer,
                borderColor: tokens.primary,
              }}
            >
              *
            </div>
          )}
          <button
            type="button"
            data-testid="t9-key-star"
            onPointerDown={handleDigitDown('*', '*', onOpenEmoji)}
            onPointerUp={handleDigitUp(() => {
              emitFeedback('flick');
              onCycleCandidate();
            })}
            onPointerCancel={handleCancelPointer}
            aria-label={
              hasActiveT9
                ? 'Следующий вариант слова T9 (удержание — смайлики)'
                : 'Запятая (удержание — смайлики)'
            }
            className={keyCls}
            style={keyStyle('*', hasActiveT9 ? 'shift-once' : 'digit')}
          >
            <span
              className="font-bold leading-none"
              style={{
                fontSize: `${scaleKeyFont(14, typo.fontScale, 11, 21)}px`,
              }}
            >
              *
            </span>
            <span
              className="mt-[2px] flex items-center gap-0.5 font-semibold leading-none"
              style={{
                fontSize: `${scaleKeyFont(9.5, typo.subLabelScale, 7, 13.5)}px`,
                color: hasActiveT9 ? tokens.onPrimaryContainer : tokens.keySubText,
              }}
            >
              {hasActiveT9 ? (
                'след.'
              ) : (
                <>
                  <span>+</span>
                  <Smile className="w-2.5 h-2.5" aria-hidden="true" />
                </>
              )}
            </span>
          </button>
        </div>

        {/* 0 / ␣ (i) */}
        <div className="relative h-full">
          {holdPopupChar?.key === '0' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-[40px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold text-lg"
              style={{
                backgroundColor: tokens.primaryContainer,
                color: tokens.onPrimaryContainer,
                borderColor: tokens.primary,
              }}
            >
              0
            </div>
          )}
          <button
            type="button"
            data-testid="t9-key-0"
            onPointerDown={handleZeroDown}
            onPointerMove={handleZeroMove}
            onPointerUp={handleZeroUp}
            onPointerCancel={handleCancelPointer}
            aria-label="Пробел и 0 (свайп — язык или курсор)"
            className={keyCls}
            style={keyStyle('0', 'digit')}
          >
            <span
              className="font-bold font-mono tabular-nums leading-none"
              style={{
                fontSize: `${scaleKeyFont(13, typo.fontScale, 10, 19)}px`,
              }}
            >
              0
            </span>
            {(typo.showT9PrimaryLetters || zeroLangPrimed || zeroScrubbing) && (
              <span
                className="mt-[2px] font-semibold leading-none"
                style={{
                  fontSize: `${scaleKeyFont(9.5, typo.subLabelScale, 7, 13.5)}px`,
                  color: zeroLangPrimed || zeroScrubbing ? tokens.primary : tokens.keySubText,
                }}
              >
                {zeroLangPrimed
                  ? lang === 'ru'
                    ? '→EN'
                    : '→RU'
                  : zeroScrubbing
                    ? '◀▶'
                    : '␣ (i)'}
              </span>
            )}
          </button>
        </div>

        {/* ⇧ CAPS / # */}
        <button
          type="button"
          data-testid="t9-key-shift"
          onPointerDown={handleDigitDown('shift', '#', () => {
            onChangeShiftMode((prev) => (prev === 'caps' ? 'off' : 'caps'));
          })}
          onPointerUp={handleDigitUp(handleShiftTap)}
          onPointerCancel={handleCancelPointer}
          aria-label="Регистр и Caps Lock (удержание — Caps Lock)"
          className={keyCls}
          style={keyStyle(
            'shift',
            shiftMode === 'caps'
              ? 'shift-caps'
              : shiftMode === 'once'
                ? 'shift-once'
                : 'digit'
          )}
        >
          <div className="flex items-center gap-0.5 leading-none whitespace-nowrap">
            <ShiftGlyph mode={shiftMode} sizePx={11} />
            <span
              className="font-bold tracking-tight"
              style={{
                fontSize: `${scaleKeyFont(9.5, typo.fontScale, 7.5, 13.5)}px`,
              }}
            >
              CAPS
            </span>
          </div>
          {typo.showT9PrimaryLetters && (
            <span
              className="mt-[2px] font-semibold leading-none opacity-80"
              style={{
                fontSize: `${scaleKeyFont(9.5, typo.subLabelScale, 7, 13.5)}px`,
                color:
                  shiftMode === 'caps'
                    ? tokens.onPrimary
                    : shiftMode === 'once'
                      ? tokens.onPrimaryContainer
                      : tokens.keySubText,
              }}
            >
              #
            </span>
          )}
        </button>

        {renderRightRailButton(3)}
      </div>
    </div>
  );
};
