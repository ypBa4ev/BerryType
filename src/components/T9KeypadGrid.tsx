import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  Check,
  CornerDownLeft,
  Delete,
  Globe,
  Search,
  Send,
} from 'lucide-react';
import type { EnterActionType, LangSwitchMode, LanguageCode } from '../engine/keyboardLayouts';
import type { ShiftMode } from '../engine/predictor';
import type { MonetTokens } from '../theme/materialYou';
import {
  BACKSPACE_HOLD_INITIAL_DELAY_MS,
  KEY_HOLD_POPUP_DELAY_MS,
  buildAltPopupDisplayChars,
  computeBackspaceRepeatDelayMs,
  computeTrackpadCursorDelta,
  resolveAltPopupAlign,
  resolveAltPopupIndexFromRange,
  resolveGestureConfig,
  type AltPopupAlign,
} from '../engine/gestures';
import { getT9Keypad, getT9SymbolPages, type T9SymbolKeySpec } from '../engine/xt9';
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
  t9Digits: string;
  tokens: MonetTokens['light'];
  fretHeightPx: number;
  allowSuggestions: boolean;
  isSymbols: boolean;
  onDigitPress: (digit: string) => void;
  onLongDigit: (ch: string) => void;
  onChar: (ch: string) => void;
  onPunctuationTap: () => void;
  onCycleCandidate: () => void;
  onToggleLang: () => void;
  onSpace: () => void;
  onBackspace: () => void;
  onDeleteWord: () => void;
  onChangeShiftMode: React.Dispatch<React.SetStateAction<ShiftMode>>;
  onOpenSymbols: () => void;
  onCloseSymbols: () => void;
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

const ShiftIcon: React.FC<{ mode: ShiftMode; sizePx?: number }> = ({ mode, sizePx = 18 }) => {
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
        strokeWidth="2.0"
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
  tokens,
  fretHeightPx,
  allowSuggestions,
  isSymbols,
  onDigitPress,
  onLongDigit,
  onChar,
  onPunctuationTap,
  onCycleCandidate,
  onToggleLang,
  onSpace,
  onBackspace,
  onDeleteWord,
  onChangeShiftMode,
  onOpenSymbols,
  onCloseSymbols,
  onEnter,
  onCursorMove,
  emitFeedback,
}) => {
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
  const hasActiveT9 = t9Digits.length > 0 && allowSuggestions;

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

  const handleDigitDown = (keyId: string, holdChar: string) => (e: React.PointerEvent<HTMLButtonElement>) => {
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
    if (keyMagnification) {
      setHoldPopupChar({ key: keyId, label: holdChar });
    }
    holdTimerRef.current = window.setTimeout(() => {
      holdTriggeredRef.current = true;
      setHoldPopupChar({ key: keyId, label: holdChar });
      emitFeedback('flick');
      onLongDigit(holdChar);
    }, 380);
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
        }, KEY_HOLD_POPUP_DELAY_MS);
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
    }, 420);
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
    }, BACKSPACE_HOLD_INITIAL_DELAY_MS);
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
    const now = Date.now();
    const isDouble = now - lastShiftTapRef.current <= 340;
    lastShiftTapRef.current = now;
    emitFeedback('tap');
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
          : `0 3px 0 ${tokens.keyShadow}, inset 0 1px 0 rgba(255,255,255,${darkMode ? '0.09' : '0.8'})`
        : pressed
          ? 'inset 0 1px 2px rgba(0,0,0,0.12)'
          : '0 1px 2px rgba(0,0,0,0.06)',
      transform: pressed ? 'translateY(2px) scale(0.97)' : 'translateY(0) scale(1)',
    };
  };

  const keyCls = physicalEmulation
    ? 'relative h-full w-full rounded-[10px] border flex flex-col items-center justify-center px-1 transition-all duration-100 select-none'
    : 'relative h-full w-full rounded-2xl border border-transparent flex flex-col items-center justify-center px-1 transition-all duration-100 select-none';

  const renderEnterIcon = () => {
    const cls = 'w-[18px] h-[18px]';
    if (enterAction === 'search') return <Search className={cls} aria-hidden="true" />;
    if (enterAction === 'send') return <Send className="w-[17px] h-[17px]" aria-hidden="true" />;
    if (enterAction === 'go') return <ArrowRight className={cls} aria-hidden="true" />;
    if (enterAction === 'next') return <ArrowRightToLine className={cls} aria-hidden="true" />;
    if (enterAction === 'previous') return <ArrowLeft className={cls} aria-hidden="true" />;
    if (enterAction === 'done') return <Check className={cls} aria-hidden="true" />;
    return <CornerDownLeft className={cls} aria-hidden="true" />;
  };

  const renderRightColumnButton = (rIdx: number) => {
    if (rIdx === 0) {
      return (
        <button
          type="button"
          data-testid="t9-key-backspace"
          onPointerDown={handleBackspaceDown}
          onPointerUp={handleBackspaceUp}
          onPointerCancel={handleCancelPointer}
          aria-label="Удалить цифру или символ"
          className={keyCls}
          style={keyStyle('bs', 'action')}
        >
          <Delete className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>
      );
    }

    if (rIdx === 1) {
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
            className={keyCls}
            style={keyStyle('sympage', symPage === 1 ? 'shift-once' : 'action')}
          >
            <span className="text-[13px] font-bold leading-none font-mono tabular-nums">
              {symPage === 0 ? '1/2' : '2/2'}
            </span>
          </button>
        );
      }
      return (
        <button
          type="button"
          data-testid="t9-key-shift"
          onClick={handleShiftTap}
          aria-label="Переключить регистр T9"
          className={keyCls}
          style={keyStyle(
            'shift',
            shiftMode === 'caps'
              ? 'shift-caps'
              : shiftMode === 'once'
                ? 'shift-once'
                : 'action'
          )}
        >
          <ShiftIcon mode={shiftMode} />
        </button>
      );
    }

    if (rIdx === 2) {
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
            className={keyCls}
            style={keyStyle('alpha', 'action')}
          >
            <span className="text-[12px] font-bold leading-none">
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
          aria-label="Символы T9"
          className={keyCls}
          style={keyStyle('sym', 'action')}
        >
          <span className="text-[12px] font-semibold leading-none">?123</span>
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
        className={keyCls}
        style={keyStyle('enter', 'enter')}
      >
        {renderEnterIcon()}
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
        className="flex-1 min-h-0 flex flex-col gap-[5px] pt-1 px-0.5"
      >
        {symRows.map((rowSpecs, rIdx) => (
          <React.Fragment key={`t9-sym-row-${rIdx}`}>
            <div className="flex-1 min-h-0 grid grid-cols-[1fr_1fr_1fr_0.82fr] gap-1.5">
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
                        <div className="flex items-baseline gap-1 leading-none">
                          <span className="text-[15px] font-bold font-mono tabular-nums">
                            0
                          </span>
                          <span
                            className="text-[11px] font-semibold"
                            style={{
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
                                : '␣'}
                          </span>
                        </div>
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
                      {spec.alt && (
                        <span
                          className="absolute top-[3px] right-[5px] text-[9.5px] font-semibold leading-none opacity-75"
                          style={{ color: tokens.keySubText }}
                        >
                          {spec.alt}
                        </span>
                      )}
                      <span className="text-[17px] font-semibold leading-none">
                        {spec.label}
                      </span>
                    </button>
                  </div>
                );
              })}

              {renderRightColumnButton(rIdx)}
            </div>

            {physicalEmulation && rIdx < 3 && (
              <div
                aria-hidden="true"
                className="mx-1 rounded-full opacity-90 shrink-0"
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
      className="flex-1 min-h-0 flex flex-col gap-[5px] pt-1 px-0.5"
    >
      {digitRows.map((rowSpecs, rIdx) => (
        <React.Fragment key={`t9-row-${rIdx}`}>
          <div className="flex-1 min-h-0 grid grid-cols-[1fr_1fr_1fr_0.82fr] gap-1.5">
            {rowSpecs.map((spec) => {
              const letters =
                shiftMode !== 'off' ? spec.letters.toUpperCase() : spec.letters;
              const isOne = spec.digit === '1';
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
                        : `Клавиша ${spec.digit} ${letters}`
                    }
                    className={keyCls}
                    style={keyStyle(spec.digit, 'digit')}
                  >
                    <div className="flex items-baseline gap-1.5 leading-none">
                      <span className="text-[16px] font-bold font-mono tabular-nums">
                        {spec.digit}
                      </span>
                      <span
                        className="text-[11px] font-semibold tracking-wide"
                        style={{
                          color: isOne ? tokens.primary : tokens.keySubText,
                        }}
                      >
                        {letters}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}

            {renderRightColumnButton(rIdx)}
          </div>

          {physicalEmulation && (
            <div
              aria-hidden="true"
              className="mx-1 rounded-full opacity-90 shrink-0"
              style={{
                background: tokens.fretBar,
                height: `${fretHeightPx}px`,
              }}
            />
          )}
        </React.Fragment>
      ))}

      {/* Bottom 4th Row: * / 0 Space / # RU-EN / Enter */}
      <div className="flex-1 min-h-0 grid grid-cols-[1fr_1fr_1fr_0.82fr] gap-1.5">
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
            onPointerDown={handleDigitDown('*', '*')}
            onPointerUp={handleDigitUp(() => {
              emitFeedback('flick');
              onCycleCandidate();
            })}
            onPointerCancel={handleCancelPointer}
            aria-label={
              hasActiveT9
                ? 'Следующий вариант слова T9 (удержание — *)'
                : 'Запятая (удержание — *)'
            }
            className={keyCls}
            style={keyStyle('*', hasActiveT9 ? 'shift-once' : 'action')}
          >
            <div className="flex items-center gap-1 leading-none">
              <span className="text-[16px] font-bold">*</span>
              <span className="text-[10px] font-semibold opacity-85">
                {hasActiveT9 ? 'След.' : ','}
              </span>
            </div>
          </button>
        </div>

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
            <div className="flex items-baseline gap-1 leading-none">
              <span className="text-[15px] font-bold font-mono tabular-nums">0</span>
              <span
                className="text-[11px] font-semibold"
                style={{
                  color: zeroLangPrimed || zeroScrubbing ? tokens.primary : tokens.keySubText,
                }}
              >
                {zeroLangPrimed
                  ? lang === 'ru'
                    ? '→EN'
                    : '→RU'
                  : zeroScrubbing
                    ? '◀▶'
                    : '␣'}
              </span>
            </div>
          </button>
        </div>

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
            className={keyCls}
            style={keyStyle('#', 'action')}
          >
            <div className="flex items-center gap-1 leading-none">
              <Globe className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase">{lang}</span>
            </div>
          </button>
        </div>

        {renderRightColumnButton(3)}
      </div>
    </div>
  );
};
