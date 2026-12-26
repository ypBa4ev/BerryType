import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clipboard,
  Copy,
  ExternalLink,
  Languages,
  Loader2,
  Mic,
  MicOff,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Scissors,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CLIPBOARD_TEMPLATE_VARIABLES,
  buildMailtoUri,
  expandClipboardTemplate,
  extractEmailAddress,
  filterClipboardEntries,
  hasTemplateVariables,
  isMailtoUri,
  type ClipboardEntry,
  type ClipboardFilterMode,
} from '../engine/clipboardHistory';
import type { LangSwitchMode, LanguageCode } from '../engine/keyboardLayouts';
import type { KeyboardLayoutMode } from '../engine/keyboardSettings';
import {
  resolveTranslatePair,
  type TranslateSourceLang,
  type TranslateTargetLang,
} from '../engine/releaseNotes';
import {
  TranslationLruCache,
  buildGoogleTranslateWebUrl,
  buildTranslationCacheKey,
  buildTranslatorChain,
  formatTranslatorChainLabel,
  getTranslatorProviderLabel,
  resolveTranslateInitialText,
  type TranslatorConfig,
  type TranslatorProviderId,
} from '../engine/translatorProviders';
import {
  formatFallbackReasonShort,
  formatTranslatorBadgeLabel,
  formatUsedModelStatus,
} from '../engine/geminiModels';
import type { MonetTokens } from '../theme/materialYou';

export type KeyboardDrawer =
  | 'none'
  | 'voice'
  | 'emoji'
  | 'settings'
  | 'editor'
  | 'clipboard'
  | 'translate';

export type VoiceMode = 'smart' | 'gemini_audio';

interface VoiceDrawerProps {
  lang: LanguageCode;
  tokens: MonetTokens['light'];
  listening: boolean;
  processingAi: boolean;
  voiceSupported: boolean;
  audioCaptureSupported: boolean;
  voiceMode: VoiceMode;
  onSelectVoiceMode: (mode: VoiceMode) => void;
  voiceTranscript: string;
  voiceStatus: string | null;
  rmsLevel: number;
  aiVoiceAllowed: boolean;
  canUndoVoice: boolean;
  onUndoVoice: () => void;
  onDeleteWord: () => void;
  onToggleListen: () => void;
  onInsertSample: (text: string) => void;
  onClose: () => void;
}

export const VoiceDrawer: React.FC<VoiceDrawerProps> = ({
  lang,
  tokens,
  listening,
  processingAi,
  voiceSupported,
  audioCaptureSupported,
  voiceMode,
  onSelectVoiceMode,
  voiceTranscript,
  voiceStatus,
  rmsLevel,
  aiVoiceAllowed,
  canUndoVoice,
  onUndoVoice,
  onDeleteWord,
  onToggleListen,
  onInsertSample,
  onClose,
}) => {
  const samples =
    lang === 'ru'
      ? [
          'Хорошо, созвонимся сегодня в 15:00.',
          'Проверю макеты и сразу отпишусь.',
        ]
      : [
          'Sounds good, let us sync at 3 PM.',
          'I will review the build and follow up.',
        ];

  const haloScale = listening ? 1 + Math.min(0.24, Math.max(0.04, rmsLevel * 0.24)) : 1;
  const activeModeSupported =
    voiceMode === 'gemini_audio' ? audioCaptureSupported && aiVoiceAllowed : voiceSupported || audioCaptureSupported;

  return (
    <div data-testid="drawer-voice" className="h-full flex flex-col pt-1 pb-0.5 px-1 gap-1.5">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold truncate" style={{ color: tokens.keyText }}>
            {lang === 'ru' ? 'Голосовой ввод' : 'Voice Input'}
          </span>
          <span
            data-testid="voice-ai-badge"
            className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0"
            style={{
              backgroundColor: aiVoiceAllowed ? tokens.primaryContainer : tokens.stripBg,
              color: aiVoiceAllowed ? tokens.onPrimaryContainer : tokens.keySubText,
            }}
          >
            {aiVoiceAllowed ? '✨ Gemini' : 'Локально'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-0.5 h-7 rounded-xl text-[11px] font-semibold shrink-0"
          style={{
            backgroundColor: tokens.actionKeyBg,
            color: tokens.actionKeyText,
          }}
        >
          К клавишам
        </button>
      </div>

      {/* Mode Switch Strip */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="voice-mode-smart"
          onClick={() => onSelectVoiceMode('smart')}
          className="flex-1 h-7 px-2 rounded-lg text-[11px] font-semibold border transition-colors truncate"
          style={{
            backgroundColor: voiceMode === 'smart' ? tokens.primaryContainer : tokens.keyBg,
            color: voiceMode === 'smart' ? tokens.onPrimaryContainer : tokens.keySubText,
            borderColor: voiceMode === 'smart' ? tokens.primary : tokens.keyBorder,
          }}
        >
          Речь + ИИ
        </button>
        <button
          type="button"
          data-testid="voice-mode-audio"
          disabled={!aiVoiceAllowed}
          title={
            aiVoiceAllowed
              ? 'Прямая расшифровка аудиопотока через Gemini'
              : 'Отключено для приватных и парольных полей'
          }
          onClick={() => onSelectVoiceMode('gemini_audio')}
          className="flex-1 h-7 px-2 rounded-lg text-[11px] font-semibold border transition-colors truncate disabled:opacity-45"
          style={{
            backgroundColor:
              voiceMode === 'gemini_audio' ? tokens.primaryContainer : tokens.keyBg,
            color:
              voiceMode === 'gemini_audio' ? tokens.onPrimaryContainer : tokens.keySubText,
            borderColor:
              voiceMode === 'gemini_audio' ? tokens.primary : tokens.keyBorder,
          }}
        >
          Gemini Аудио
        </button>
      </div>

      <div
        className="flex-1 min-h-0 overflow-y-auto rounded-2xl px-3 py-2 flex flex-col justify-between gap-2 border"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <div className="flex items-center gap-3 w-full text-left">
          <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
            {listening && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full opacity-35 transition-transform duration-100"
                style={{
                  backgroundColor: tokens.primary,
                  transform: `scale(${haloScale})`,
                }}
              />
            )}
            <button
              type="button"
              data-testid="voice-mic-toggle"
              onClick={onToggleListen}
              aria-label={listening ? 'Остановить диктовку' : 'Начать голосовую диктовку'}
              className="relative w-11 h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 shadow-sm"
              style={{
                backgroundColor: listening ? tokens.primary : tokens.primaryContainer,
                color: listening ? tokens.onPrimary : tokens.onPrimaryContainer,
              }}
            >
              {listening ? (
                <Mic className="w-5 h-5" aria-hidden="true" />
              ) : (
                <MicOff className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium leading-snug" style={{ color: tokens.keyText }}>
              {processingAi
                ? 'Gemini уточняет пунктуацию и контекст…'
                : listening
                  ? voiceMode === 'gemini_audio'
                    ? 'Запись для Gemini… нажмите микрофон для отправки'
                    : 'Слушаю речь… диктуйте прямо в поле'
                  : activeModeSupported
                    ? aiVoiceAllowed
                      ? 'Нажмите микрофон — Gemini расставит знаки и поправит контекст'
                      : 'Нажмите микрофон (локальный режим без отправки в облако)'
                    : 'Микрофон браузера недоступен — выберите фразу ниже'}
            </div>
            {(voiceTranscript || voiceStatus) ? (
              <div
                data-testid="voice-live-status"
                className="text-[10px] truncate mt-0.5 font-medium"
                style={{ color: tokens.primary }}
              >
                {voiceTranscript || voiceStatus}
              </div>
            ) : (
              <div className="text-[10px] truncate mt-0.5" style={{ color: tokens.keySubText }}>
                Команды: «запятая», «точка», «вопрос», «новая строка»
              </div>
            )}
          </div>
        </div>

        {/* Quick voice edit / undo row */}
        <div className="flex items-center gap-1.5 w-full">
          <button
            type="button"
            data-testid="voice-delete-word"
            onClick={onDeleteWord}
            className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors"
            style={{
              borderColor: tokens.keyBorder,
              backgroundColor: tokens.stripBg,
              color: tokens.keyText,
            }}
          >
            ← Убрать слово
          </button>
          {canUndoVoice && (
            <button
              type="button"
              data-testid="voice-undo-btn"
              onClick={onUndoVoice}
              className="px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors"
              style={{
                backgroundColor: tokens.primaryContainer,
                color: tokens.onPrimaryContainer,
              }}
            >
              ↶ Отменить ввод
            </button>
          )}
        </div>

        <div className="flex flex-col gap-1 w-full">
          {samples.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onInsertSample(phrase)}
              className="w-full text-left px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-colors truncate"
              style={{
                borderColor: tokens.keyBorder,
                backgroundColor: tokens.stripBg,
                color: tokens.keyText,
              }}
            >
              + «{phrase}»
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface EditorDrawerProps {
  tokens: MonetTokens['light'];
  onCursorMove: (delta: number, extendSelection?: boolean) => void;
  onCursorLineMove: (dir: -1 | 1, extendSelection?: boolean) => void;
  onCursorEdge: (edge: 'start' | 'end', extendSelection?: boolean) => void;
  onSelectAll: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPasteLatest: () => void;
  onDeleteWord: () => void;
  onClose: () => void;
}

const isHexDark = (hex: string): boolean => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
};

/** Selection-mode icon matching split box + vertical cursor bar (|□). */
const SelectionModeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="7" width="7.5" height="10" rx="1" fill="currentColor" />
    <rect
      x="13.5"
      y="7"
      width="7.5"
      height="10"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.9"
    />
    <path
      d="M12 4V20M9.5 4H14.5M9.5 20H14.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

export const EditorDrawer: React.FC<EditorDrawerProps> = ({
  tokens,
  onCursorMove,
  onCursorLineMove,
  onCursorEdge,
  onSelectAll,
  onCopy,
  onCut,
  onPasteLatest,
  onDeleteWord,
  onClose,
}) => {
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobDragging, setKnobDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    accX: number;
    accY: number;
    moved: boolean;
  } | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const dark = isHexDark(tokens.keyboardBg);

  const clearHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => clearHold, [clearHold]);

  const startHoldAction = useCallback(
    (action: () => void) => {
      clearHold();
      action();
      holdTimerRef.current = window.setTimeout(() => {
        holdIntervalRef.current = window.setInterval(action, 75);
      }, 340);
    },
    [clearHold]
  );

  // Recessed pill cross track, bright arrow tips, concentric joystick cap, muted top corner actions
  const trackBg = dark ? '#11161B' : '#E2E8F0';
  const topCornerBg = dark ? 'rgba(255, 255, 255, 0.36)' : 'rgba(15, 23, 42, 0.14)';
  const topCornerIcon = dark ? '#11161C' : tokens.keyText;
  const arrowCircleBg = dark ? '#F8FAFC' : tokens.keyBg;
  const arrowIconColor = dark ? '#334155' : tokens.keyText;
  const knobOuterBg = dark ? '#7B8A97' : tokens.actionKeyBg;
  const knobRingStroke = dark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(15, 23, 42, 0.16)';
  const knobInnerBg = dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(255, 255, 255, 0.35)';
  const activeRingStroke = dark ? 'rgba(15, 23, 42, 0.26)' : 'rgba(255, 255, 255, 0.42)';
  const bottomCircleBg = dark ? '#FFFFFF' : tokens.keyBg;
  const bottomCircleFg = dark ? '#1E293B' : tokens.keyText;

  const handleKnobPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setKnobDragging(true);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      accX: 0,
      accY: 0,
      moved: false,
    };
  };

  const handleKnobPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const clampedX = Math.max(-14, Math.min(14, dx * 0.45));
    const clampedY = Math.max(-14, Math.min(14, dy * 0.45));
    setKnobOffset({ x: clampedX, y: clampedY });

    const stepX = 11;
    const stepY = 22;
    const diffX = dx - state.accX;
    const diffY = dy - state.accY;

    if (Math.abs(diffX) >= stepX) {
      const steps = Math.trunc(diffX / stepX);
      state.accX += steps * stepX;
      state.moved = true;
      onCursorMove(steps, selectMode);
    }
    if (Math.abs(diffY) >= stepY) {
      const dir: -1 | 1 = diffY < 0 ? -1 : 1;
      state.accY += dir * stepY;
      state.moved = true;
      onCursorLineMove(dir, selectMode);
    }
  };

  const handleKnobPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (!state.moved) {
      setSelectMode((prev) => !prev);
    }
    dragRef.current = null;
    setKnobDragging(false);
    setKnobOffset({ x: 0, y: 0 });
  };

  const moreActions = [
    { label: 'Выбрать всё', onClick: () => { setSelectMode(true); onSelectAll(); } },
    { label: 'Вырезать', onClick: () => { onCut(); setSelectMode(false); } },
    { label: 'В начало', onClick: () => onCursorEdge('start', selectMode) },
    { label: 'В конец', onClick: () => onCursorEdge('end', selectMode) },
    { label: 'Удалить слово', onClick: onDeleteWord },
    { label: 'АБВ (к клавиатуре)', onClick: onClose },
  ];

  return (
    <div
      data-testid="drawer-editor"
      className="relative h-full w-full flex items-center justify-between px-4 sm:px-5 py-2 select-none overflow-hidden"
    >
      {/* Left column: Copy (top) & Selection Mode toggle (bottom) */}
      <div className="flex flex-col justify-between items-center h-full py-1 z-10">
        <button
          type="button"
          data-testid="editor-copy"
          aria-label={copiedFlag ? 'Скопировано' : 'Копировать'}
          title="Копировать"
          onClick={() => {
            onCopy();
            setCopiedFlag(true);
            window.setTimeout(() => setCopiedFlag(false), 1200);
          }}
          className="w-12 h-12 rounded-full flex items-center justify-center transition-transform active:scale-90 border"
          style={{
            backgroundColor: copiedFlag ? tokens.primaryContainer : topCornerBg,
            color: copiedFlag ? tokens.onPrimaryContainer : topCornerIcon,
            borderColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)',
          }}
        >
          {copiedFlag ? (
            <Check className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Copy className="w-5 h-5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="editor-select-toggle"
          aria-label={selectMode ? 'Выключить режим выделения' : 'Включить режим выделения'}
          aria-pressed={selectMode}
          title={selectMode ? 'Режим выделения активен' : 'Режим выделения'}
          onClick={() => setSelectMode((prev) => !prev)}
          className="w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-90 shadow-md"
          style={{
            backgroundColor: selectMode ? tokens.primary : bottomCircleBg,
            color: selectMode ? tokens.onPrimary : bottomCircleFg,
            boxShadow: selectMode
              ? `0 0 0 3px ${tokens.primaryContainer}, 0 4px 12px rgba(0,0,0,0.28)`
              : '0 2px 8px rgba(0,0,0,0.22)',
          }}
        >
          <SelectionModeIcon className="w-5 h-5" />
        </button>
      </div>

      {/* Center: Pill-shaped Cross Track + 4 Circular Arrow Buttons + Concentric Joystick Knob */}
      <div className="relative flex items-center justify-center flex-1 h-full max-w-[236px]">
        <div
          className="relative flex items-center justify-center"
          style={{ width: 'min(220px, 100%)', height: 'min(196px, 100%)' }}
        >
          {/* Vertical pill bar */}
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              width: '56px',
              height: '100%',
              backgroundColor: trackBg,
            }}
          />
          {/* Horizontal pill bar */}
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              width: '100%',
              height: '56px',
              backgroundColor: trackBg,
            }}
          />

          {/* Up Arrow */}
          <button
            type="button"
            data-testid="editor-dpad-up"
            aria-label="Курсор вверх"
            onPointerDown={() => startHoldAction(() => onCursorLineMove(-1, selectMode))}
            onPointerUp={clearHold}
            onPointerCancel={clearHold}
            onPointerLeave={clearHold}
            className="absolute top-[9px] w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-transform active:scale-90 z-10"
            style={{ backgroundColor: arrowCircleBg, color: arrowIconColor }}
          >
            <ChevronUp className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />
          </button>

          {/* Down Arrow */}
          <button
            type="button"
            data-testid="editor-dpad-down"
            aria-label="Курсор вниз"
            onPointerDown={() => startHoldAction(() => onCursorLineMove(1, selectMode))}
            onPointerUp={clearHold}
            onPointerCancel={clearHold}
            onPointerLeave={clearHold}
            className="absolute bottom-[9px] w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-transform active:scale-90 z-10"
            style={{ backgroundColor: arrowCircleBg, color: arrowIconColor }}
          >
            <ChevronDown className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />
          </button>

          {/* Left Arrow */}
          <button
            type="button"
            data-testid="editor-dpad-left"
            aria-label="Курсор влево"
            onPointerDown={() => startHoldAction(() => onCursorMove(-1, selectMode))}
            onPointerUp={clearHold}
            onPointerCancel={clearHold}
            onPointerLeave={clearHold}
            className="absolute left-[9px] w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-transform active:scale-90 z-10"
            style={{ backgroundColor: arrowCircleBg, color: arrowIconColor }}
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />
          </button>

          {/* Right Arrow */}
          <button
            type="button"
            data-testid="editor-dpad-right"
            aria-label="Курсор вправо"
            onPointerDown={() => startHoldAction(() => onCursorMove(1, selectMode))}
            onPointerUp={clearHold}
            onPointerCancel={clearHold}
            onPointerLeave={clearHold}
            className="absolute right-[9px] w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-transform active:scale-90 z-10"
            style={{ backgroundColor: arrowCircleBg, color: arrowIconColor }}
          >
            <ChevronRight className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />
          </button>

          {/* Concentric Circular Joystick / Optical Trackpad Knob */}
          <div
            role="button"
            tabIndex={0}
            data-testid="editor-joystick"
            aria-label="Джойстик курсора (потяните для перемещения, нажмите для выделения)"
            title={
              selectMode
                ? 'Выделение активно: тяните для расширения'
                : 'Тяните для движения курсора, тап — выделение'
            }
            onPointerDown={handleKnobPointerDown}
            onPointerMove={handleKnobPointerMove}
            onPointerUp={handleKnobPointerEnd}
            onPointerCancel={handleKnobPointerEnd}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectMode((prev) => !prev);
              }
            }}
            className="relative z-20 w-[64px] h-[64px] rounded-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
            style={{
              backgroundColor: selectMode ? tokens.primary : knobOuterBg,
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              transition: knobDragging ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
              boxShadow: selectMode
                ? `0 0 0 3px ${tokens.primaryContainer}, 0 6px 14px rgba(0,0,0,0.34)`
                : '0 4px 12px rgba(0,0,0,0.38)',
            }}
          >
            <div
              className="w-[46px] h-[46px] rounded-full flex items-center justify-center"
              style={{
                border: `2px solid ${selectMode ? activeRingStroke : knobRingStroke}`,
                backgroundColor: selectMode ? 'rgba(255,255,255,0.12)' : knobInnerBg,
              }}
            >
              <div
                className="w-[30px] h-[30px] rounded-full"
                style={{
                  border: `1.5px solid ${selectMode ? activeRingStroke : knobRingStroke}`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right column: Paste (top) & More Menu (bottom) */}
      <div className="flex flex-col justify-between items-center h-full py-1 z-10">
        <button
          type="button"
          data-testid="editor-paste"
          aria-label="Вставить из буфера"
          title="Вставить"
          onClick={onPasteLatest}
          className="w-12 h-12 rounded-full flex items-center justify-center transition-transform active:scale-90 border"
          style={{
            backgroundColor: topCornerBg,
            color: topCornerIcon,
            borderColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)',
          }}
        >
          <Clipboard className="w-5 h-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="editor-more"
          aria-label="Дополнительные действия редактора"
          aria-expanded={menuOpen}
          title="Ещё"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-90 shadow-md"
          style={{
            backgroundColor: menuOpen ? tokens.primaryContainer : bottomCircleBg,
            color: menuOpen ? tokens.onPrimaryContainer : bottomCircleFg,
            boxShadow: '0 2px 8px rgba(0,0,0,0.22)',
          }}
        >
          <MoreVertical className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* In-bounds Floating More Actions Menu */}
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Закрыть меню"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 z-30 bg-transparent cursor-default"
          />
          <div
            data-testid="editor-more-menu"
            className="absolute right-3 bottom-14 z-40 min-w-[168px] rounded-2xl border shadow-xl overflow-hidden py-1"
            style={{
              backgroundColor: tokens.keyBg,
              borderColor: tokens.keyBorder,
              color: tokens.keyText,
            }}
          >
            {moreActions.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  item.onClick();
                }}
                className="w-full text-left px-3.5 py-1.5 text-xs font-medium transition-colors flex items-center justify-between hover:opacity-80 active:opacity-65"
                style={{ color: tokens.keyText }}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

interface ClipboardDrawerProps {
  tokens: MonetTokens['light'];
  items: ClipboardEntry[];
  onPasteItem: (text: string) => void;
  onTogglePinItem: (text: string) => void;
  onAddPinnedTemplate: (text: string) => void;
  onRemoveItem: (text: string) => void;
  onClearAll: () => void;
  onReadSystemClipboard: () => void;
  onClose: () => void;
}

export const ClipboardDrawer: React.FC<ClipboardDrawerProps> = ({
  tokens,
  items,
  onPasteItem,
  onTogglePinItem,
  onAddPinnedTemplate,
  onRemoveItem,
  onClearAll,
  onReadSystemClipboard,
  onClose,
}) => {
  const [addingTemplate, setAddingTemplate] = useState(false);
  const [templateDraft, setTemplateDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ClipboardFilterMode>('all');

  const allUnpinnedCount = items.filter((item) => !item.pinned).length;
  const filteredItems = filterClipboardEntries(items, searchQuery, filterMode);
  const pinnedItems = filteredItems.filter((item) => item.pinned);
  const unpinnedItems = filteredItems.filter((item) => !item.pinned);

  const emailCount = items.filter((item) => extractEmailAddress(item.text) !== null).length;
  const urlCount = items.filter((item) => /^(?:https?:\/\/|www\.)\S+$/i.test(item.text.trim())).length;
  const pinnedCount = items.length - allUnpinnedCount;

  const submitTemplate = () => {
    const clean = templateDraft.trim();
    if (!clean) return;
    onAddPinnedTemplate(clean);
    setTemplateDraft('');
    setAddingTemplate(false);
  };

  const filterChips: Array<{ id: ClipboardFilterMode; label: string; count: number }> = [
    { id: 'all', label: 'Все', count: items.length },
    { id: 'pinned', label: 'Закреп.', count: pinnedCount },
    { id: 'email', label: 'Почта', count: emailCount },
    { id: 'url', label: 'Ссылки', count: urlCount },
  ];

  const renderEntryCard = (entry: ClipboardEntry, idx: number) => {
    const isDynamic = entry.pinned && hasTemplateVariables(entry.text);
    const isMailto = isMailtoUri(entry.text);
    const emailAddr = extractEmailAddress(entry.text);
    const mailtoUri = emailAddr ? buildMailtoUri(entry.text) : null;
    const primaryPasteText = isMailto && emailAddr ? emailAddr : entry.text;
    const displayText = isMailto && emailAddr ? emailAddr : entry.text;
    const expandedTitle = isDynamic
      ? `${entry.text} → ${expandClipboardTemplate(entry.text)}`
      : isMailto && emailAddr
        ? `Нажмите для вставки ${emailAddr}`
        : entry.text;
    return (
    <div
      key={`${entry.pinned ? 'pin' : 'hist'}-${entry.text}-${idx}`}
      data-testid={entry.pinned ? 'clipboard-item-pinned' : 'clipboard-item-history'}
      className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
      style={{
        backgroundColor: entry.pinned ? tokens.primaryContainer : tokens.keyBg,
        borderColor: entry.pinned ? tokens.primary : tokens.keyBorder,
      }}
    >
      <button
        type="button"
        onClick={() => onPasteItem(primaryPasteText)}
        className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-medium"
        style={{ color: entry.pinned ? tokens.onPrimaryContainer : tokens.keyText }}
        title={expandedTitle}
      >
        <span className="truncate">{displayText}</span>
        {isDynamic && (
          <span
            data-testid="clipboard-template-var-badge"
            className="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono font-semibold leading-none"
            style={{
              backgroundColor: tokens.keyBg,
              color: tokens.primary,
            }}
          >
            {'{…}'}
          </span>
        )}
      </button>
      {mailtoUri && (
        <button
          type="button"
          data-testid={isMailto ? 'clipboard-paste-mailto-uri' : 'clipboard-paste-mailto'}
          onClick={() => onPasteItem(mailtoUri)}
          title={
            isMailto
              ? `Вставить полную ссылку: ${mailtoUri}`
              : `Вставить как ${mailtoUri}`
          }
          className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold border transition-transform active:scale-95"
          style={{
            borderColor: tokens.keyBorder,
            backgroundColor: entry.pinned ? tokens.keyBg : tokens.stripBg,
            color: tokens.primary,
          }}
        >
          mailto:
        </button>
      )}
      <button
        type="button"
        onClick={() => onTogglePinItem(entry.text)}
        aria-label={entry.pinned ? 'Открепить шаблон' : 'Закрепить как шаблон'}
        title={entry.pinned ? 'Открепить шаблон' : 'Закрепить навсегда'}
        className="p-1 rounded-lg transition-opacity hover:opacity-100"
        style={{
          color: entry.pinned ? tokens.primary : tokens.keySubText,
          opacity: entry.pinned ? 1 : 0.7,
        }}
      >
        {entry.pinned ? (
          <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Pin className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        onClick={() => onRemoveItem(entry.text)}
        aria-label="Удалить запись из буфера"
        className="p-1 rounded-lg opacity-60 hover:opacity-100"
        style={{ color: entry.pinned ? tokens.onPrimaryContainer : tokens.keySubText }}
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
    );
  };

  return (
    <div data-testid="drawer-clipboard" className="h-full flex flex-col pt-1 pb-0.5 px-1 gap-1.5">
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-semibold truncate" style={{ color: tokens.keyText }}>
            Буфер ({items.length})
          </span>
          <span
            title="Автоматическое отслеживание копирований"
            className="px-1.5 py-0.5 rounded-md text-[9px] font-semibold shrink-0"
            style={{
              backgroundColor: tokens.stripBg,
              color: tokens.primary,
            }}
          >
            Авто
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="clipboard-add-template-btn"
            onClick={() => setAddingTemplate((v) => !v)}
            className="px-2 py-0.5 h-7 rounded-xl text-[11px] font-medium border flex items-center gap-1"
            style={{
              borderColor: addingTemplate ? tokens.primary : tokens.keyBorder,
              backgroundColor: addingTemplate ? tokens.primaryContainer : tokens.keyBg,
              color: addingTemplate ? tokens.onPrimaryContainer : tokens.keyText,
            }}
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Шаблон</span>
          </button>
          <button
            type="button"
            onClick={onReadSystemClipboard}
            className="px-2 py-0.5 h-7 rounded-xl text-[11px] font-medium border"
            style={{
              borderColor: tokens.keyBorder,
              backgroundColor: tokens.keyBg,
              color: tokens.keyText,
            }}
          >
            Из ОС
          </button>
          {allUnpinnedCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              aria-label="Очистить незакреплённый буфер"
              title="Очистить историю (закреплённые останутся)"
              className="p-1.5 h-7 w-7 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: tokens.actionKeyBg,
                color: tokens.actionKeyText,
              }}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-0.5 h-7 rounded-xl text-[11px] font-semibold"
            style={{
              backgroundColor: tokens.actionKeyBg,
              color: tokens.actionKeyText,
            }}
          >
            АБВ
          </button>
        </div>
      </div>

      {addingTemplate && (
        <div
          className="shrink-0 flex flex-col gap-1 rounded-xl border px-2 py-1.5"
          style={{
            backgroundColor: tokens.keyBg,
            borderColor: tokens.primary,
          }}
        >
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={templateDraft}
              data-testid="clipboard-template-input"
              placeholder="Шаблон (например: Отчёт от {date} {time})…"
              onChange={(e) => setTemplateDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitTemplate();
                }
              }}
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: tokens.keyText }}
            />
            <button
              type="button"
              data-testid="clipboard-template-save"
              onClick={submitTemplate}
              className="px-2 h-6 rounded-lg text-[11px] font-semibold shrink-0"
              style={{
                backgroundColor: tokens.primaryContainer,
                color: tokens.onPrimaryContainer,
              }}
            >
              Закрепить
            </button>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {CLIPBOARD_TEMPLATE_VARIABLES.map((token) => (
              <button
                key={token}
                type="button"
                data-testid={`clipboard-var-chip-${token.slice(1, -1)}`}
                onClick={() =>
                  setTemplateDraft((prev) =>
                    prev && !prev.endsWith(' ') ? `${prev} ${token}` : `${prev}${token}`
                  )
                }
                className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold shrink-0 transition-transform active:scale-95 border"
                style={{
                  borderColor: tokens.keyBorder,
                  backgroundColor: tokens.stripBg,
                  color: tokens.primary,
                }}
              >
                + {token}
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="shrink-0 flex flex-col gap-1">
          <div
            className="w-full flex items-center gap-1.5 h-7 px-2 rounded-lg border"
            style={{
              backgroundColor: tokens.keyBg,
              borderColor: searchQuery ? tokens.primary : tokens.keyBorder,
            }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: searchQuery ? tokens.primary : tokens.keySubText }} aria-hidden="true" />
            <input
              type="text"
              data-testid="clipboard-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по буферу, email или mailto…"
              className="flex-1 min-w-0 bg-transparent text-[11px] outline-none"
              style={{ color: tokens.keyText }}
            />
            {searchQuery && (
              <button
                type="button"
                data-testid="clipboard-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Очистить поиск"
                className="p-0.5 rounded opacity-70 hover:opacity-100"
                style={{ color: tokens.keySubText }}
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {filterChips.map((chip) => {
              const active = filterMode === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  data-testid={`clipboard-filter-${chip.id}`}
                  onClick={() => setFilterMode(chip.id)}
                  className="px-2 h-6 rounded-lg text-[10px] font-semibold whitespace-nowrap border transition-colors shrink-0"
                  style={{
                    backgroundColor: active ? tokens.primaryContainer : tokens.keyBg,
                    color: active ? tokens.onPrimaryContainer : tokens.keySubText,
                    borderColor: active ? tokens.primary : tokens.keyBorder,
                  }}
                >
                  {chip.label}
                  {chip.count > 0 && chip.id !== 'all' ? ` ${chip.count}` : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div
          className="flex-1 min-h-0 rounded-2xl p-4 flex items-center justify-center text-center text-xs border"
          style={{
            backgroundColor: tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: tokens.keySubText,
          }}
        >
          Буфер обмена пуст. Копируйте любой текст или нажмите «+ Шаблон».
        </div>
      ) : filteredItems.length === 0 ? (
        <div
          data-testid="clipboard-empty-filter"
          className="flex-1 min-h-0 rounded-2xl p-3 flex flex-col items-center justify-center text-center gap-1.5 text-xs border"
          style={{
            backgroundColor: tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: tokens.keySubText,
          }}
        >
          <span>По текущему фильтру ничего не найдено</span>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterMode('all');
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
            style={{
              backgroundColor: tokens.primaryContainer,
              color: tokens.onPrimaryContainer,
            }}
          >
            Сбросить фильтр
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-0.5">
          {pinnedItems.length > 0 && (
            <div className="space-y-1">
              <div
                className="text-[10px] font-semibold uppercase tracking-wide px-1 flex items-center gap-1"
                style={{ color: tokens.primary }}
              >
                <Pin className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Закреплённые шаблоны ({pinnedItems.length})</span>
              </div>
              {pinnedItems.map((entry, idx) => renderEntryCard(entry, idx))}
            </div>
          )}
          {unpinnedItems.length > 0 && (
            <div className="space-y-1">
              {pinnedItems.length > 0 && (
                <div
                  className="text-[10px] font-semibold uppercase tracking-wide px-1 pt-0.5"
                  style={{ color: tokens.keySubText }}
                >
                  История копирований ({unpinnedItems.length})
                </div>
              )}
              {unpinnedItems.map((entry, idx) => renderEntryCard(entry, idx))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface QuickSettingsDrawerProps {
  tokens: MonetTokens['light'];
  physicalEmulation: boolean;
  soundEnabled: boolean;
  aiEnabled: boolean;
  xt9Enabled: boolean;
  keyboardLayoutMode: KeyboardLayoutMode;
  numberRowEnabled: boolean;
  oneHandedMode: 'off' | 'left' | 'right';
  landscapeCompactMode: 'auto' | 'on' | 'off';
  splitLayoutMode: 'off' | 'auto' | 'on';
  swipeSensitivity: 'low' | 'medium' | 'high';
  langSwitchMode: LangSwitchMode;
  keyboardHeight: number;
  onChangeKeyboardHeight: (heightPercent: number) => void;
  onTogglePhysical: () => void;
  onToggleSound: () => void;
  onToggleAi: () => void;
  onToggleXt9: () => void;
  onSelectLayoutMode: (mode: KeyboardLayoutMode) => void;
  onToggleNumberRow: () => void;
  onSelectOneHandedMode: (mode: 'off' | 'left' | 'right') => void;
  onSelectLandscapeCompactMode: (mode: 'auto' | 'on' | 'off') => void;
  onSelectSplitLayoutMode: (mode: 'off' | 'auto' | 'on') => void;
  onSelectSwipeSensitivity: (sens: 'low' | 'medium' | 'high') => void;
  onSelectLangSwitchMode: (mode: LangSwitchMode) => void;
  onClose: () => void;
}

export const QuickSettingsDrawer: React.FC<QuickSettingsDrawerProps> = ({
  tokens,
  physicalEmulation,
  soundEnabled,
  aiEnabled,
  xt9Enabled,
  keyboardLayoutMode,
  numberRowEnabled,
  oneHandedMode,
  landscapeCompactMode,
  splitLayoutMode,
  swipeSensitivity,
  langSwitchMode,
  keyboardHeight,
  onChangeKeyboardHeight,
  onTogglePhysical,
  onToggleSound,
  onToggleAi,
  onToggleXt9,
  onSelectLayoutMode,
  onToggleNumberRow,
  onSelectOneHandedMode,
  onSelectLandscapeCompactMode,
  onSelectSplitLayoutMode,
  onSelectSwipeSensitivity,
  onSelectLangSwitchMode,
  onClose,
}) => {
  return (
    <div data-testid="drawer-settings" className="h-full flex flex-col pt-1 pb-0.5 px-1 gap-1.5">
      <div className="flex items-center justify-between shrink-0">
        <span className="text-xs font-semibold" style={{ color: tokens.keyText }}>
          Настройки клавиатуры
        </span>
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-0.5 h-7 rounded-xl text-[11px] font-semibold"
          style={{
            backgroundColor: tokens.primaryContainer,
            color: tokens.onPrimaryContainer,
          }}
        >
          Готово
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onTogglePhysical}
          className="p-2 rounded-xl border text-left transition-colors"
          style={{
            backgroundColor: physicalEmulation
              ? tokens.primaryContainer
              : tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: physicalEmulation
              ? tokens.onPrimaryContainer
              : tokens.keyText,
          }}
        >
          <div className="text-[11px] font-semibold">Физика</div>
          <div className="text-[10px] opacity-80">
            {physicalEmulation ? 'Вкл (Лады)' : 'Плоская'}
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleSound}
          className="p-2 rounded-xl border text-left transition-colors"
          style={{
            backgroundColor: soundEnabled
              ? tokens.primaryContainer
              : tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: soundEnabled
              ? tokens.onPrimaryContainer
              : tokens.keyText,
          }}
        >
          <div className="text-[11px] font-semibold">Звук клика</div>
          <div className="text-[10px] opacity-80">
            {soundEnabled ? 'Включён' : 'Выкл'}
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleAi}
          className="p-2 rounded-xl border text-left transition-colors"
          style={{
            backgroundColor: aiEnabled
              ? tokens.primaryContainer
              : tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: aiEnabled
              ? tokens.onPrimaryContainer
              : tokens.keyText,
          }}
        >
          <div className="text-[11px] font-semibold">ИИ-прогноз</div>
          <div className="text-[10px] opacity-80">
            {aiEnabled ? 'Gemini' : 'Локально'}
          </div>
        </button>

        <button
          type="button"
          data-testid="quick-toggle-number-row"
          aria-pressed={numberRowEnabled}
          onClick={onToggleNumberRow}
          className="p-2 rounded-xl border text-left transition-colors"
          style={{
            backgroundColor: numberRowEnabled
              ? tokens.primaryContainer
              : tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: numberRowEnabled
              ? tokens.onPrimaryContainer
              : tokens.keyText,
          }}
        >
          <div className="text-[11px] font-semibold">Ряд цифр 1–0</div>
          <div className="text-[10px] opacity-80">
            {numberRowEnabled ? 'Закреплён' : 'Свайпом ↓'}
          </div>
        </button>

        <button
          type="button"
          data-testid="quick-toggle-xt9"
          aria-pressed={xt9Enabled}
          onClick={onToggleXt9}
          className="col-span-2 p-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2"
          style={{
            backgroundColor: xt9Enabled
              ? tokens.primaryContainer
              : tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: xt9Enabled
              ? tokens.onPrimaryContainer
              : tokens.keyText,
          }}
        >
          <div>
            <div className="text-[11px] font-semibold">XT9 Движок</div>
            <div className="text-[10px] opacity-80">
              {xt9Enabled ? 'Угадывание промахов и биграммы' : 'Только точные префиксы'}
            </div>
          </div>
          <span
            className="px-2 py-0.5 rounded-lg text-[10px] font-bold"
            style={{
              backgroundColor: xt9Enabled ? tokens.primary : 'transparent',
              color: xt9Enabled ? tokens.onPrimary : tokens.keySubText,
            }}
          >
            {xt9Enabled ? 'ВКЛ' : 'ВЫКЛ'}
          </span>
        </button>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1 whitespace-nowrap" style={{ color: tokens.keyText }}>
          Раскладка:
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'qwerty', label: 'QWERTY' },
              { id: 't9', label: 'T9 3×4' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`quick-layout-${opt.id}`}
              aria-pressed={keyboardLayoutMode === opt.id}
              onClick={() => onSelectLayoutMode(opt.id)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  keyboardLayoutMode === opt.id ? tokens.primary : 'transparent',
                color:
                  keyboardLayoutMode === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1 whitespace-nowrap" style={{ color: tokens.keyText }}>
          Высота: <span className="font-mono tabular-nums font-semibold">{keyboardHeight}%</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeKeyboardHeight(Math.max(80, keyboardHeight - 5))}
            aria-label="Уменьшить высоту клавиатуры"
            className="w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center border"
            style={{ borderColor: tokens.keyBorder, color: tokens.keyText }}
          >
            −
          </button>
          {[85, 100, 120].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeKeyboardHeight(preset)}
              className="px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  keyboardHeight === preset ? tokens.primary : 'transparent',
                color:
                  keyboardHeight === preset ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {preset}%
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChangeKeyboardHeight(Math.min(130, keyboardHeight + 5))}
            aria-label="Увеличить высоту клавиатуры"
            className="w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center border"
            style={{ borderColor: tokens.keyBorder, color: tokens.keyText }}
          >
            +
          </button>
        </div>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1" style={{ color: tokens.keyText }}>
          Смена языка:
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'button', label: 'Кнопка' },
              { id: 'swipe', label: 'Свайп' },
              { id: 'both', label: 'Оба' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectLangSwitchMode(opt.id)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  langSwitchMode === opt.id ? tokens.primary : 'transparent',
                color:
                  langSwitchMode === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1 whitespace-nowrap" style={{ color: tokens.keyText }}>
          Одной рукой:
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'off', label: 'Выкл' },
              { id: 'left', label: 'Слева' },
              { id: 'right', label: 'Справа' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`quick-one-handed-${opt.id}`}
              aria-pressed={oneHandedMode === opt.id}
              onClick={() => onSelectOneHandedMode(opt.id)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  oneHandedMode === opt.id ? tokens.primary : 'transparent',
                color:
                  oneHandedMode === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1 whitespace-nowrap" style={{ color: tokens.keyText }}>
          Компакт (альб.):
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'auto', label: 'Авто' },
              { id: 'on', label: 'Вкл' },
              { id: 'off', label: 'Выкл' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`quick-landscape-compact-${opt.id}`}
              aria-pressed={landscapeCompactMode === opt.id}
              onClick={() => onSelectLandscapeCompactMode(opt.id)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  landscapeCompactMode === opt.id ? tokens.primary : 'transparent',
                color:
                  landscapeCompactMode === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1 whitespace-nowrap" style={{ color: tokens.keyText }}>
          Split-раскладка:
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'off', label: 'Выкл' },
              { id: 'auto', label: 'Авто' },
              { id: 'on', label: 'Вкл' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`quick-split-${opt.id}`}
              aria-pressed={splitLayoutMode === opt.id}
              onClick={() => onSelectSplitLayoutMode(opt.id)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  splitLayoutMode === opt.id ? tokens.primary : 'transparent',
                color:
                  splitLayoutMode === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="rounded-xl p-2 border flex items-center justify-between gap-2"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: tokens.keyBorder,
        }}
      >
        <span className="text-[11px] font-medium pl-1 whitespace-nowrap" style={{ color: tokens.keyText }}>
          Свайпы:
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'low', label: 'Низкая' },
              { id: 'medium', label: 'Средняя' },
              { id: 'high', label: 'Высокая' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`quick-swipe-sens-${opt.id}`}
              aria-pressed={swipeSensitivity === opt.id}
              onClick={() => onSelectSwipeSensitivity(opt.id)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors"
              style={{
                backgroundColor:
                  swipeSensitivity === opt.id ? tokens.primary : 'transparent',
                color:
                  swipeSensitivity === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
};

const sharedTranslationCache = new TranslationLruCache();

interface TranslateDrawerProps {
  tokens: MonetTokens['light'];
  initialText: string;
  selectedText?: string;
  autoTranslate?: boolean;
  translatorConfig: TranslatorConfig;
  aiAllowed: boolean;
  aiModel?: string;
  aiAutoFallback?: boolean;
  onInsertText: (text: string) => void;
  onReplaceText?: (text: string) => void;
  onReplaceSelection?: (text: string) => void;
  onClose: () => void;
}

export const TranslateDrawer: React.FC<TranslateDrawerProps> = ({
  tokens,
  initialText,
  selectedText,
  autoTranslate = false,
  translatorConfig,
  aiAllowed,
  aiModel,
  aiAutoFallback,
  onInsertText,
  onReplaceText,
  onReplaceSelection,
  onClose,
}) => {
  const initialResolved = useRef(
    resolveTranslateInitialText(selectedText, initialText, 600)
  );
  const [sourceText, setSourceText] = useState<string>(
    initialResolved.current.text
  );
  const [fromSelection, setFromSelection] = useState<boolean>(
    initialResolved.current.fromSelection
  );
  const [direction, setDirection] = useState<TranslateSourceLang>('auto');
  const [resultText, setResultText] = useState<string>('');
  const [fromCache, setFromCache] = useState<boolean>(false);
  const [usedProvider, setUsedProvider] = useState<TranslatorProviderId | null>(null);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const [fallbackFromModel, setFallbackFromModel] = useState<string | null>(null);
  const [modelFallbackReason, setModelFallbackReason] = useState<string | null>(null);
  const [providerFallbackReason, setProviderFallbackReason] = useState<string | null>(null);
  const [detectedPair, setDetectedPair] = useState<{
    source: TranslateTargetLang;
    target: TranslateTargetLang;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const webProviders = buildTranslatorChain(translatorConfig, {
    platform: 'web',
    aiAllowed,
    hasGeminiKey: true,
  });

  const handleSwap = () => {
    const nextDir: TranslateSourceLang =
      direction === 'ru'
        ? 'en'
        : direction === 'en'
          ? 'ru'
          : detectedPair
            ? detectedPair.target
            : 'en';
    setDirection(nextDir);
    if (resultText.trim()) {
      setSourceText(resultText.trim());
      setResultText('');
      setFromCache(false);
      setDetectedPair(null);
      setUsedProvider(null);
      setUsedModel(null);
      setFallbackFromModel(null);
      setModelFallbackReason(null);
      setProviderFallbackReason(null);
      setFromSelection(false);
    }
    setErrorMsg(null);
  };

  const handleTranslate = useCallback(async () => {
    const clean = sourceText.trim().slice(0, 800);
    if (!clean) {
      setErrorMsg('Введите текст для перевода.');
      return;
    }
    if (webProviders.length === 0) {
      setErrorMsg(
        translatorConfig.translatorMlKitEnabled
          ? 'ML Kit офлайн работает только в Android APK. Для веба включите Gemini или Google онлайн.'
          : 'Все движки перевода отключены. Включите нужный вариант в «Расширениях».'
      );
      return;
    }
    const pair = resolveTranslatePair(clean, direction);
    const cacheKey = buildTranslationCacheKey({
      text: clean,
      sourceLang: direction,
      targetLang: pair.target,
      chain: webProviders,
      model: aiModel,
      autoFallback: aiAutoFallback,
    });
    const cached = sharedTranslationCache.get(cacheKey);
    if (cached) {
      setErrorMsg(null);
      setResultText(cached.translatedText);
      setFromCache(true);
      setUsedProvider(cached.usedProvider);
      setUsedModel(cached.usedModel ?? null);
      setFallbackFromModel(cached.fallbackFromModel ?? null);
      setModelFallbackReason(cached.modelFallbackReason ?? null);
      setProviderFallbackReason(cached.fallbackReason ?? null);
      setDetectedPair({
        source: cached.detectedSourceLang,
        target: cached.targetLang,
      });
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setFromCache(false);
    setUsedProvider(null);
    setUsedModel(null);
    setFallbackFromModel(null);
    setModelFallbackReason(null);
    setProviderFallbackReason(null);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          sourceLang: direction,
          targetLang: pair.target,
          providers: webProviders,
          model: aiModel,
          autoFallback: aiAutoFallback,
        }),
      });
      const data = (await res.json()) as {
        translatedText?: string;
        detectedSourceLang?: TranslateTargetLang;
        targetLang?: TranslateTargetLang;
        usedProvider?: TranslatorProviderId;
        usedModel?: string;
        fallbackFromModel?: string | null;
        modelFallbackReason?: string | null;
        fallbackReason?: string | null;
        error?: string;
      };
      if (!res.ok || !data.translatedText) {
        setErrorMsg(data.error || 'Не удалось перевести текст.');
        return;
      }
      const nextSource = data.detectedSourceLang ?? pair.source;
      const nextTarget = data.targetLang ?? pair.target;
      const nextProvider = data.usedProvider ?? null;
      if (nextProvider) {
        sharedTranslationCache.set(cacheKey, {
          translatedText: data.translatedText,
          detectedSourceLang: nextSource,
          targetLang: nextTarget,
          usedProvider: nextProvider,
          usedModel: data.usedModel ?? null,
          fallbackFromModel: data.fallbackFromModel ?? null,
          modelFallbackReason: data.modelFallbackReason ?? null,
          fallbackReason: data.fallbackReason ?? null,
        });
      }
      setResultText(data.translatedText);
      setFromCache(false);
      setUsedProvider(nextProvider);
      setUsedModel(data.usedModel ?? null);
      setFallbackFromModel(data.fallbackFromModel ?? null);
      setModelFallbackReason(data.modelFallbackReason ?? null);
      setProviderFallbackReason(data.fallbackReason ?? null);
      setDetectedPair({
        source: nextSource,
        target: nextTarget,
      });
    } catch {
      setErrorMsg('Нет связи с сервером перевода.');
    } finally {
      setLoading(false);
    }
  }, [
    sourceText,
    webProviders,
    translatorConfig.translatorMlKitEnabled,
    direction,
    aiModel,
    aiAutoFallback,
  ]);

  const autoTriggeredRef = useRef(false);
  useEffect(() => {
    if (!autoTranslate || autoTriggeredRef.current) return;
    if (!initialResolved.current.text.trim()) return;
    autoTriggeredRef.current = true;
    void handleTranslate();
  }, [autoTranslate, handleTranslate]);

  const handleCopy = () => {
    if (!resultText) return;
    navigator.clipboard?.writeText(resultText).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      data-testid="translate-drawer"
      className="h-full flex flex-col gap-1.5 p-1.5 overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <Languages
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: tokens.primary }}
            aria-hidden="true"
          />
          <span
            className="text-[11px] font-semibold truncate"
            style={{ color: tokens.keyText }}
          >
            {fromSelection ? 'Перевод' : 'Переводчик RU ↔ EN'}
          </span>
          {fromSelection && (
            <span
              data-testid="translate-selection-pill"
              className="px-1 py-0.5 rounded text-[9px] font-semibold shrink-0"
              style={{
                backgroundColor: tokens.primaryContainer,
                color: tokens.onPrimaryContainer,
              }}
            >
              Выделено
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(
            [
              { id: 'auto', label: 'Авто' },
              { id: 'ru', label: 'RU→EN' },
              { id: 'en', label: 'EN→RU' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`translate-dir-${opt.id}`}
              aria-pressed={direction === opt.id}
              onClick={() => {
                setDirection(opt.id);
                setErrorMsg(null);
              }}
              className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap"
              style={{
                backgroundColor:
                  direction === opt.id ? tokens.primary : tokens.stripBg,
                color:
                  direction === opt.id ? tokens.onPrimary : tokens.keySubText,
              }}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            data-testid="translate-swap"
            aria-label="Поменять направление перевода"
            title="Поменять местами"
            onClick={handleSwap}
            className="w-6 h-6 rounded-md flex items-center justify-center transition-colors active:scale-95"
            style={{
              backgroundColor: tokens.stripBg,
              color: tokens.keyText,
            }}
          >
            <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Закрыть переводчик"
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center transition-colors active:scale-95"
            style={{
              backgroundColor: tokens.stripBg,
              color: tokens.keySubText,
            }}
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex gap-1.5 shrink-0">
        <textarea
          data-testid="translate-input"
          value={sourceText}
          onChange={(e) => {
            setSourceText(e.target.value);
            if (fromSelection) setFromSelection(false);
            if (errorMsg) setErrorMsg(null);
          }}
          rows={2}
          maxLength={800}
          placeholder="Введите текст на русском или английском…"
          className="flex-1 min-w-0 resize-none rounded-xl border px-2.5 py-1.5 text-xs leading-snug focus:outline-none"
          style={{
            backgroundColor: tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: tokens.keyText,
          }}
        />
        <button
          type="button"
          data-testid="translate-submit"
          disabled={loading || !sourceText.trim()}
          onClick={handleTranslate}
          className="min-w-[82px] px-3 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 shrink-0 transition-opacity disabled:opacity-45 whitespace-nowrap"
          style={{
            backgroundColor: tokens.primary,
            color: tokens.onPrimary,
          }}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Languages className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{loading ? 'Перевод' : 'Перевести'}</span>
        </button>
      </div>

      {errorMsg && (
        <div
          data-testid="translate-error"
          className="rounded-lg px-2 py-1 text-[10px] leading-snug shrink-0 text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800"
        >
          {errorMsg}
        </div>
      )}

      {resultText && (
        <div
          data-testid="translate-result"
          className="rounded-xl border px-2.5 py-1.5 flex flex-col gap-1.5 shrink-0"
          style={{
            backgroundColor: tokens.primaryContainer,
            borderColor: tokens.keyBorder,
            color: tokens.onPrimaryContainer,
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs leading-snug break-words flex-1 min-w-0">
              {resultText}
            </p>
            {detectedPair && (
              <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase opacity-80 shrink-0">
                {usedProvider && (() => {
                  const hasModelFallback = Boolean(
                    usedProvider === 'ai' &&
                      fallbackFromModel &&
                      usedModel &&
                      fallbackFromModel !== usedModel
                  );
                  const hasProviderFallback = Boolean(
                    usedProvider !== 'ai' && providerFallbackReason
                  );
                  const badgeLabel = formatTranslatorBadgeLabel({
                    usedProvider,
                    providerLabel: getTranslatorProviderLabel(usedProvider),
                    usedModel,
                    fallbackFromModel,
                    modelFallbackReason,
                    fallbackReason: providerFallbackReason,
                  });
                  const shortProviderReason = formatFallbackReasonShort(
                    providerFallbackReason
                  );
                  const badgeTooltip = hasModelFallback
                    ? `Fallback: ${formatUsedModelStatus(
                        usedModel,
                        fallbackFromModel,
                        modelFallbackReason
                      )}`
                    : hasProviderFallback
                      ? `Переход на ${getTranslatorProviderLabel(usedProvider)}${
                          shortProviderReason ? ` (${shortProviderReason})` : ''
                        }`
                      : usedProvider === 'ai' && usedModel
                        ? `Движок: Gemini · ${formatUsedModelStatus(usedModel)}`
                        : `Движок: ${getTranslatorProviderLabel(usedProvider)}`;
                  return (
                    <span
                      data-testid="translate-used-provider"
                      title={badgeTooltip}
                      className={`px-1 py-0.5 rounded normal-case font-semibold ${
                        hasModelFallback || hasProviderFallback
                          ? 'bg-amber-500/20 text-amber-950 dark:bg-amber-400/25 dark:text-amber-100'
                          : 'bg-black/10 dark:bg-white/15'
                      }`}
                    >
                      {badgeLabel}
                    </span>
                  );
                })()}
                {fromCache && (
                  <span
                    data-testid="translate-cache-badge"
                    title="Из кэша (экономия сети и квоты)"
                    className="px-1 py-0.5 rounded normal-case font-semibold bg-emerald-500/20 text-emerald-950 dark:bg-emerald-400/25 dark:text-emerald-100"
                  >
                    Кэш
                  </span>
                )}
                <span>
                  {detectedPair.source}→{detectedPair.target}
                </span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {fromSelection && onReplaceSelection ? (
              <button
                type="button"
                data-testid="translate-replace-btn"
                onClick={() => {
                  onReplaceSelection(resultText);
                  onClose();
                }}
                className="px-2 py-1 rounded-lg text-[10px] font-semibold"
                style={{
                  backgroundColor: tokens.primary,
                  color: tokens.onPrimary,
                }}
              >
                Заменить выделение
              </button>
            ) : (
              onReplaceText && (
                <button
                  type="button"
                  data-testid="translate-replace-btn"
                  onClick={() => {
                    onReplaceText(resultText);
                    onClose();
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold"
                  style={{
                    backgroundColor: tokens.primary,
                    color: tokens.onPrimary,
                  }}
                >
                  Заменить поле
                </button>
              )
            )}
            <button
              type="button"
              data-testid="translate-insert-btn"
              onClick={() => {
                onInsertText(resultText);
                onClose();
              }}
              className="px-2 py-1 rounded-lg text-[10px] font-semibold"
              style={{
                backgroundColor: tokens.keyBg,
                color: tokens.keyText,
              }}
            >
              Вставить
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold"
              style={{
                backgroundColor: tokens.keyBg,
                color: tokens.keyText,
              }}
            >
              {copied ? (
                <Check className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Copy className="w-3 h-3" aria-hidden="true" />
              )}
              <span>{copied ? 'Скопировано' : 'Копировать'}</span>
            </button>
          </div>
        </div>
      )}

      {!resultText && !errorMsg && !loading && (
        <div
          className="text-[10px] px-1 opacity-75 leading-snug flex flex-wrap items-center justify-between gap-1.5"
          style={{ color: tokens.keySubText }}
        >
          <span>
            Активно: {formatTranslatorChainLabel(webProviders)}
          </span>
          {translatorConfig.translatorExternalIntentEnabled && sourceText.trim() && (
            <a
              data-testid="translate-open-google"
              href={buildGoogleTranslateWebUrl(
                sourceText,
                direction,
                resolveTranslatePair(sourceText, direction).target
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
              style={{ color: tokens.primary }}
            >
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
              <span>Открыть в Google</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};
