import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  Ban,
  Check,
  CornerDownLeft,
  Delete,
  Globe,
  Search,
  Send,
  Sparkles,
  Wand2,
  Mic,
  Smile,
  Keyboard,
  Lock,
  Shield,
  TextCursorInput,
  ClipboardList,
  ClipboardPaste,
  Maximize2,
  Minimize2,
  ArrowLeftRight,
  Languages,
  X,
} from 'lucide-react';
import {
  ClipboardDrawer,
  EditorDrawer,
  QuickSettingsDrawer,
  TranslateDrawer,
  VoiceDrawer,
  type KeyboardDrawer,
  type VoiceMode,
} from './KeyboardUtilityDrawers';
import { EmojiDrawer } from './EmojiDrawer';
import {
  canShowQuickPasteInField,
  expandClipboardTemplate,
  formatQuickPasteChipLabel,
  isQuickPasteFresh,
  type ClipboardEntry,
  type QuickPasteClip,
} from '../engine/clipboardHistory';
import {
  formatSelectionTranslateChipLabel,
  shouldShowSelectionTranslateChip,
} from '../engine/translatorProviders';
import {
  computeKeyboardBodyHeightPx,
  computeKeyboardMetrics,
  getKeyboardRows,
  resolveEnterActionMeta,
  splitKeyboardRow,
  type EnterActionType,
  type KeyDef,
  type KeyboardLayer,
  type LangSwitchMode,
  type LanguageCode,
} from '../engine/keyboardLayouts';
import {
  BACKSPACE_HOLD_INITIAL_DELAY_MS,
  KEY_HOLD_POPUP_DELAY_MS,
  buildAltPopupDisplayChars,
  classifyKeyGesture,
  classifySpacebarSwipe,
  computeBackspaceRepeatDelayMs,
  computeTrackpadCursorDelta,
  resolveAltPopupAlign,
  resolveAltPopupIndexFromRange,
  resolveGestureConfig,
  type AltPopupAlign,
} from '../engine/gestures';
import type {
  FlickTarget,
  PredictionCandidate,
  ShiftMode,
} from '../engine/predictor';
import {
  decodeGlidePath,
  estimateKeyUnitDistance,
  type GlidePoint,
} from '../engine/glideTyping';
import {
  T9_NUMPAD_QUICK_SYMBOLS,
  type LearnedBigramsMap,
  type T9InputMode,
} from '../engine/xt9';
import {
  resolveMonetTokens,
  type MonetTokens,
  type ThemeVariant,
} from '../theme/materialYou';
import {
  playTactileClick,
  triggerHapticFeedback,
  type TactileSoundKind,
} from '../utils/tactileAudio';
import {
  resolveFlickChipMetrics,
  resolveFormFactorLayout,
  resolveKeyTypography,
  resolveLongPressDelayMs,
  scaleKeyFont,
  type KeyboardSettings,
} from '../engine/keyboardSettings';
import {
  applyContextualDomainInsert,
  getContextualDotPopupChars,
  type InputPolicy,
} from '../engine/inputPolicy';
import {
  applyTouchBiasSample,
  clampTouchCalibrationSamples,
  clampTouchOffset,
  resolveCalibratedKeyId,
  type TouchCalibrationState,
  type TouchKeyRectCenter,
} from '../engine/touchCalibration';
import { NumpadPanel, QuickPhrasesPanel } from './KeyboardExtensionsPanels';
import { T9KeypadGrid } from './T9KeypadGrid';

const ShiftKeyIcon: React.FC<{ mode: ShiftMode; sizePx: number }> = ({
  mode,
  sizePx,
}) => {
  const px = Math.max(15, Math.round(sizePx * 1.1));
  if (mode === 'caps') {
    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 2.5L20.5 11.2H15.5V16.5H8.5V11.2H3.5L12 2.5Z"
          fill="currentColor"
        />
        <rect
          x="8.5"
          y="18.8"
          width="7"
          height="2.8"
          rx="0.6"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (mode === 'once') {
    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 3.5L20.5 12.5H15.5V20H8.5V12.5H3.5L12 3.5Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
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

interface AndroidKeyboardProps {
  lang: LanguageCode;
  langSwitchMode: LangSwitchMode;
  onToggleLang: () => void;
  physicalEmulation: boolean;
  soundEnabled: boolean;
  darkMode: boolean;
  themeMode?: ThemeVariant;
  palette: MonetTokens;
  stripSuggestions: PredictionCandidate[];
  flickMap: Record<string, FlickTarget>;
  autocorrectPreview: string | null;
  spaceAutocorrectWord?: string | null;
  spaceLearnWord?: string | null;
  onLearnSpaceWord?: (word: string) => void;
  quickReplies: string[];
  aiEnabled: boolean;
  aiLoading: boolean;
  aiError: string | null;
  rewriting: boolean;
  canRewrite: boolean;
  pressedKeyFlash: string | null;
  onCharInput: (char: string) => void;
  onBackspace: () => void;
  onDeleteWord: () => void;
  onSpace: () => void;
  onEnter: () => void;
  enterAction?: EnterActionType;
  onAcceptPrediction: (word: string, source: 'flick' | 'strip' | 'quick-reply') => void;
  prevWord?: string;
  learnedWords?: string[];
  externalWords?: string[];
  blockedWords?: string[];
  learnedBigrams?: LearnedBigramsMap;
  onForgetWord?: (word: string) => void;
  onGlideCommit?: (word: string, replacePrevious?: boolean) => void;
  onCursorMove: (delta: number, extendSelection?: boolean) => void;
  onCursorLineMove: (dir: -1 | 1, extendSelection?: boolean) => void;
  onCursorEdge: (edge: 'start' | 'end', extendSelection?: boolean) => void;
  onSelectAll: () => void;
  onCopy: () => void;
  onCut: () => void;
  onInsertText: (text: string) => void;
  clipboardItems: ClipboardEntry[];
  onTogglePinClipboardItem: (text: string) => void;
  onAddClipboardTemplate: (text: string) => void;
  onRemoveClipboardItem: (text: string) => void;
  onClearClipboard: () => void;
  onReadSystemClipboard: () => void;
  quickPasteClip?: QuickPasteClip | null;
  isMidWord?: boolean;
  onAcceptQuickPaste?: (clip: QuickPasteClip) => void;
  onDismissQuickPaste?: () => void;
  selectedText?: string;
  onReplaceSelection?: (text: string) => void;
  onTogglePhysical: () => void;
  onToggleSound: () => void;
  onToggleAi: () => void;
  onSelectLangSwitchMode: (mode: LangSwitchMode) => void;
  keyboardHeight: number;
  onChangeKeyboardHeight: (heightPercent: number) => void;
  settings: KeyboardSettings;
  onUpdateSetting: <K extends keyof KeyboardSettings>(
    key: K,
    value: KeyboardSettings[K]
  ) => void;
  shiftMode: ShiftMode;
  onChangeShiftMode: React.Dispatch<React.SetStateAction<ShiftMode>>;
  onShiftSelection?: () => string | null;
  quickPhrases: string[];
  onAddQuickPhrase: (phrase: string) => void;
  onRemoveQuickPhrase: (index: number) => void;
  onAiRewrite: () => void;
  onVoiceDictated: (rawText: string, options?: { skipAiRefine?: boolean }) => void;
  onVoiceAudioCaptured: (audioBase64: string, mimeType: string) => Promise<void>;
  voiceProcessing?: boolean;
  canUndoVoice?: boolean;
  onUndoVoice?: () => void;
  inputPolicy?: InputPolicy;
  t9Digits?: string;
  t9CycleIndex?: number;
  t9InputMode?: T9InputMode;
  multitapCycleChars?: string[];
  multitapActiveIdx?: number;
  onT9DigitPress?: (digit: string) => void;
  onT9CycleCandidate?: () => void;
  onT9LongDigit?: (ch: string) => void;
  onT9Punctuation?: () => void;
  onT9Commit?: () => void;
  onToggleT9InputMode?: () => void;
  onSelectT9InputMode?: (mode: T9InputMode) => void;
  onPickMultitapChar?: (charIdx: number) => void;
  onMultitapCommit?: () => boolean;
  isLandscape?: boolean;
  isWideScreen?: boolean;
  draftText?: string;
  onReplaceDraft?: (nextText: string) => void;
}

interface PointerSession {
  key: KeyDef;
  rowLength: number;
  startX: number;
  startY: number;
  lastX: number;
  spaceRemainder: number;
  isSpaceScrub: boolean;
  previewGesture: 'tap' | 'flick-up' | 'swipe-down' | 'swipe-left-delete';
  touchCenterDx?: number;
  touchCenterDy?: number;
  touchKeyW?: number;
  touchKeyH?: number;
  calibratedKey?: KeyDef;
}

interface AltPopupState {
  keyId: string;
  chars: string[];
  align: AltPopupAlign;
  defaultIndex: number;
  selectedIndex: number;
  isMultiChar?: boolean;
  isContextualDomain?: boolean;
}

interface GlideSession {
  gridLeft: number;
  gridTop: number;
  centers: Record<string, GlidePoint>;
  keyUnitPx: number;
  points: GlidePoint[];
  visited: string[];
  isGliding: boolean;
  lastDecodeTs: number;
  candidates: string[];
  pathLen: number;
}

export const AndroidKeyboard: React.FC<AndroidKeyboardProps> = ({
  lang,
  langSwitchMode,
  onToggleLang,
  physicalEmulation,
  soundEnabled,
  darkMode,
  themeMode,
  palette,
  stripSuggestions,
  flickMap,
  autocorrectPreview,
  spaceAutocorrectWord = null,
  spaceLearnWord = null,
  onLearnSpaceWord,
  quickReplies,
  aiEnabled,
  aiLoading,
  aiError,
  rewriting,
  canRewrite,
  pressedKeyFlash,
  onCharInput,
  onBackspace,
  onDeleteWord,
  onSpace,
  onEnter,
  enterAction = 'enter',
  onAcceptPrediction,
  prevWord = '',
  learnedWords = [],
  externalWords = [],
  blockedWords = [],
  learnedBigrams,
  onForgetWord,
  onGlideCommit,
  onCursorMove,
  onCursorLineMove,
  onCursorEdge,
  onSelectAll,
  onCopy,
  onCut,
  onInsertText,
  draftText,
  onReplaceDraft,
  clipboardItems,
  onTogglePinClipboardItem,
  onAddClipboardTemplate,
  onRemoveClipboardItem,
  onClearClipboard,
  onReadSystemClipboard,
  quickPasteClip = null,
  isMidWord = false,
  onAcceptQuickPaste,
  onDismissQuickPaste,
  selectedText = '',
  onReplaceSelection,
  onTogglePhysical,
  onToggleSound,
  onToggleAi,
  onSelectLangSwitchMode,
  keyboardHeight,
  onChangeKeyboardHeight,
  settings,
  onUpdateSetting,
  shiftMode,
  onChangeShiftMode,
  onShiftSelection,
  quickPhrases,
  onAddQuickPhrase,
  onRemoveQuickPhrase,
  onAiRewrite,
  onVoiceDictated,
  onVoiceAudioCaptured,
  voiceProcessing = false,
  canUndoVoice = false,
  onUndoVoice,
  inputPolicy,
  t9Digits = '',
  t9CycleIndex = 0,
  t9InputMode = 't9',
  multitapCycleChars = [],
  multitapActiveIdx = 0,
  onT9DigitPress,
  onT9CycleCandidate,
  onT9LongDigit,
  onT9Punctuation,
  onT9Commit,
  onToggleT9InputMode,
  onSelectT9InputMode,
  onPickMultitapChar,
  onMultitapCommit,
  isLandscape = false,
  isWideScreen = false,
}) => {
  const [layer, setLayer] = useState<KeyboardLayer>('alpha');
  const [symbolsPage, setSymbolsPage] = useState<0 | 1>(0);
  const [activeDrawer, setActiveDrawer] = useState<KeyboardDrawer>('none');
  const [translateAutoRun, setTranslateAutoRun] = useState(false);
  const [extensionPanel, setExtensionPanel] = useState<'keys' | 'numpad' | 'phrases'>('keys');
  const [activeKeyId, setActiveKeyId] = useState<string | null>(null);
  const [popupKeyId, setPopupKeyId] = useState<string | null>(null);
  const [altPopup, setAltPopup] = useState<AltPopupState | null>(null);
  const [gestureBadge, setGestureBadge] = useState<string | null>(null);
  const [flickHighlightKey, setFlickHighlightKey] = useState<string | null>(null);
  const [spaceScrubbing, setSpaceScrubbing] = useState(false);
  const [spaceLangPrimed, setSpaceLangPrimed] = useState(false);
  const [spaceUpPrimed, setSpaceUpPrimed] = useState(false);
  const [glideTrail, setGlideTrail] = useState<GlidePoint[]>([]);
  const [glideActive, setGlideActive] = useState(false);
  const [glideLiveCandidates, setGlideLiveCandidates] = useState<string[]>([]);
  const [glidePostCandidates, setGlidePostCandidates] = useState<string[]>([]);

  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('smart');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [voiceRmsLevel, setVoiceRmsLevel] = useState(0);

  const sessionRef = useRef<PointerSession | null>(null);
  const keysContainerRef = useRef<HTMLDivElement | null>(null);
  const glideSessionRef = useRef<GlideSession | null>(null);
  const badgeTimerRef = useRef<number | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const altHoldTimerRef = useRef<number | null>(null);
  const altPopupRef = useRef<AltPopupState | null>(null);
  const altPopupElRef = useRef<HTMLDivElement | null>(null);
  const backspaceInitialTimerRef = useRef<number | null>(null);
  const backspaceRepeatTimerRef = useRef<number | null>(null);
  const backspaceRepeatActiveRef = useRef<boolean>(false);
  const lastShiftTapRef = useRef<number>(0);
  const shiftHoldTimerRef = useRef<number | null>(null);
  const shiftLongPressedRef = useRef<boolean>(false);
  const settingsHoldTimerRef = useRef<number | null>(null);
  const settingsLongPressedRef = useRef<boolean>(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioMeterRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const panelSwipeStartXRef = useRef<number | null>(null);
  const chipHoldTimerRef = useRef<number | null>(null);
  const chipHoldStartRef = useRef<{ x: number; y: number } | null>(null);
  const chipLongPressFiredRef = useRef<boolean>(false);
  const [pendingForgetWord, setPendingForgetWord] = useState<{
    word: string;
    isLearned: boolean;
  } | null>(null);
  const onBackspaceRef = useRef(onBackspace);
  onBackspaceRef.current = onBackspace;

  const clearChipHoldTimer = useCallback(() => {
    if (chipHoldTimerRef.current !== null) {
      window.clearTimeout(chipHoldTimerRef.current);
      chipHoldTimerRef.current = null;
    }
    chipHoldStartRef.current = null;
  }, []);

  useEffect(() => {
    return () => clearChipHoldTimer();
  }, [clearChipHoldTimer]);

  useEffect(() => {
    setPendingForgetWord(null);
  }, [lang, layer, activeDrawer]);

  const requestForgetWord = useCallback(
    (word: string, source?: string) => {
      if (!onForgetWord) return;
      const clean = word.trim();
      if (!clean) return;
      const isLearned =
        source === 'learned' ||
        learnedWords.some((w) => w.toLowerCase() === clean.toLowerCase());
      emitFeedback('tap');
      setPendingForgetWord({ word: clean, isLearned });
    },
    [learnedWords, onForgetWord]
  );

  const tokens = resolveMonetTokens(
    palette.id,
    themeMode ?? (darkMode ? 'dark' : 'light'),
    settings.customAccentHex
  );
  const enterMeta = useMemo(
    () => resolveEnterActionMeta(enterAction, lang),
    [enterAction, lang]
  );
  const shiftActive = shiftMode !== 'off';
  const allowSuggestions = inputPolicy?.allowSuggestions ?? true;
  const effectiveAiEnabled = aiEnabled && (inputPolicy?.allowAi ?? true);
  const policyNotice = inputPolicy?.noticeLabel ?? null;
  const preferNumpad = Boolean(inputPolicy?.preferNumpad);

  const formFactor = useMemo(
    () => resolveFormFactorLayout(settings, { isLandscape, isWideScreen }),
    [settings, isLandscape, isWideScreen]
  );
  const effectiveOneHandedMode = formFactor.effectiveOneHandedMode;
  const effectiveSplitGapPx =
    isLandscape || isWideScreen
      ? formFactor.splitGapPx
      : Math.min(formFactor.splitGapPx, 48);

  const metrics = useMemo(
    () => computeKeyboardMetrics(keyboardHeight, formFactor.compactLandscape),
    [keyboardHeight, formFactor.compactLandscape]
  );
  const keyTypography = useMemo(
    () => resolveKeyTypography(settings),
    [
      settings.keyFontSizePercent,
      settings.keySubLabelFontPercent,
      settings.keySubLabelMode,
      settings.keyFontBold,
    ]
  );
  const gestureThresholds = useMemo(
    () => resolveGestureConfig(settings.swipeSensitivity),
    [settings.swipeSensitivity]
  );
  const hasSubBarSlot =
    settings.swipeExtensionsEnabled ||
    effectiveAiEnabled ||
    Boolean(policyNotice) ||
    settings.keyboardLayoutMode === 't9' ||
    t9Digits.length > 0;
  const bodyHeightPx = useMemo(
    () =>
      computeKeyboardBodyHeightPx(
        metrics,
        physicalEmulation,
        hasSubBarSlot,
        settings.numberRowEnabled
      ),
    [hasSubBarSlot, metrics, physicalEmulation, settings.numberRowEnabled]
  );

  useEffect(() => {
    if (!settings.swipeExtensionsEnabled && extensionPanel !== 'keys') {
      setExtensionPanel('keys');
    }
  }, [extensionPanel, settings.swipeExtensionsEnabled]);

  const prevPreferNumpadRef = useRef<boolean>(false);
  useEffect(() => {
    if (!settings.swipeExtensionsEnabled) {
      prevPreferNumpadRef.current = preferNumpad;
      return;
    }
    if (preferNumpad && !prevPreferNumpadRef.current) {
      setExtensionPanel('numpad');
    } else if (!preferNumpad && prevPreferNumpadRef.current) {
      setExtensionPanel((prev) => (prev === 'numpad' ? 'keys' : prev));
    }
    prevPreferNumpadRef.current = preferNumpad;
  }, [preferNumpad, settings.swipeExtensionsEnabled]);

  const voiceSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const audioCaptureSupported = useMemo(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return (
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    );
  }, []);

  const rows = useMemo(
    () =>
      getKeyboardRows(
        lang,
        layer,
        shiftActive,
        langSwitchMode,
        settings.numberRowEnabled,
        symbolsPage
      ),
    [lang, layer, langSwitchMode, settings.numberRowEnabled, shiftActive, symbolsPage]
  );

  const clearBackspaceTimers = useCallback(() => {
    if (backspaceInitialTimerRef.current) {
      window.clearTimeout(backspaceInitialTimerRef.current);
      backspaceInitialTimerRef.current = null;
    }
    if (backspaceRepeatTimerRef.current) {
      window.clearTimeout(backspaceRepeatTimerRef.current);
      backspaceRepeatTimerRef.current = null;
    }
    backspaceRepeatActiveRef.current = false;
  }, []);

  const clearAltHoldTimer = useCallback(() => {
    if (altHoldTimerRef.current) {
      window.clearTimeout(altHoldTimerRef.current);
      altHoldTimerRef.current = null;
    }
  }, []);

  const stopVoiceSession = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (audioMeterRafRef.current) {
      window.cancelAnimationFrame(audioMeterRafRef.current);
      audioMeterRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setVoiceRmsLevel(0);
    setListening(false);
  }, []);

  useEffect(() => {
    if (!effectiveAiEnabled && voiceMode === 'gemini_audio') {
      setVoiceMode('smart');
    }
  }, [effectiveAiEnabled, voiceMode]);

  useEffect(() => {
    glideSessionRef.current = null;
    setGlideTrail([]);
    setGlideActive(false);
    setGlideLiveCandidates([]);
    setGlidePostCandidates([]);
  }, [lang, layer, settings.glideTypingEnabled, settings.keyboardLayoutMode]);

  useEffect(() => {
    if (!settings.translatorEnabled && activeDrawer === 'translate') {
      setActiveDrawer('none');
      setTranslateAutoRun(false);
    }
  }, [settings.translatorEnabled, activeDrawer]);

  useEffect(() => {
    return () => {
      if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current);
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      if (shiftHoldTimerRef.current) window.clearTimeout(shiftHoldTimerRef.current);
      if (settingsHoldTimerRef.current) window.clearTimeout(settingsHoldTimerRef.current);
      clearAltHoldTimer();
      clearBackspaceTimers();
      stopVoiceSession();
    };
  }, [clearAltHoldTimer, clearBackspaceTimers, stopVoiceSession]);

  const emitFeedback = useCallback(
    (kind: TactileSoundKind) => {
      playTactileClick(
        kind,
        soundEnabled,
        settings.soundVolume,
        settings.soundProfile,
        settings.soundSpecialKeyTones
      );
      triggerHapticFeedback(
        settings.hapticEnabled,
        settings.hapticDurationMs,
        kind,
        settings.hapticFeedbackEnabled
      );
    },
    [
      settings.hapticDurationMs,
      settings.hapticEnabled,
      settings.hapticFeedbackEnabled,
      settings.soundProfile,
      settings.soundSpecialKeyTones,
      settings.soundVolume,
      soundEnabled,
    ]
  );
  const emitFeedbackRef = useRef(emitFeedback);
  emitFeedbackRef.current = emitFeedback;

  const touchCalibrationRef = useRef<TouchCalibrationState>({
    offsetX: settings.touchOffsetX,
    offsetY: settings.touchOffsetY,
    sampleCount: settings.touchCalibrationSamples,
  });
  useEffect(() => {
    const cur = touchCalibrationRef.current;
    const roundedX = clampTouchOffset(cur.offsetX);
    const roundedY = clampTouchOffset(cur.offsetY);
    if (
      Math.abs(roundedX - clampTouchOffset(settings.touchOffsetX)) >= 0.5 ||
      Math.abs(roundedY - clampTouchOffset(settings.touchOffsetY)) >= 0.5 ||
      (settings.touchCalibrationSamples === 0 && cur.sampleCount > 0)
    ) {
      touchCalibrationRef.current = {
        offsetX: clampTouchOffset(settings.touchOffsetX),
        offsetY: clampTouchOffset(settings.touchOffsetY),
        sampleCount: clampTouchCalibrationSamples(settings.touchCalibrationSamples),
      };
    }
  }, [settings.touchOffsetX, settings.touchOffsetY, settings.touchCalibrationSamples]);

  const startGeminiAudioCapture = useCallback(async () => {
    if (!effectiveAiEnabled) {
      setVoiceStatus('Gemini Аудио недоступен в приватном или парольном поле');
      return;
    }
    if (!audioCaptureSupported) {
      setVoiceStatus('Запись аудио не поддерживается этим браузером');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];

      // Live RMS audio level metering for Pixel Mic halo
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const tickMeter = () => {
            analyser.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.min(1, Math.sqrt(sum / dataArray.length) * 3.5);
            setVoiceRmsLevel(rms);
            audioMeterRafRef.current = window.requestAnimationFrame(tickMeter);
          };
          audioMeterRafRef.current = window.requestAnimationFrame(tickMeter);
        }
      } catch {
        // ignore metering errors
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        const resolvedMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
        if (audioMeterRafRef.current) {
          window.cancelAnimationFrame(audioMeterRafRef.current);
          audioMeterRafRef.current = null;
        }
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }
        setVoiceRmsLevel(0);
        setListening(false);
        mediaRecorderRef.current = null;

        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size < 256) {
          setVoiceStatus('Запись слишком короткая — попробуйте ещё раз');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
          if (!base64) return;
          setVoiceStatus('Отправлено в Gemini…');
          await onVoiceAudioCaptured(base64, resolvedMime);
          setVoiceStatus(null);
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      setVoiceTranscript('');
      setVoiceStatus(null);
      setListening(true);
      recorder.start();
    } catch {
      stopVoiceSession();
      setVoiceStatus('Доступ к микрофону запрещён или недоступен');
    }
  }, [audioCaptureSupported, effectiveAiEnabled, onVoiceAudioCaptured, stopVoiceSession]);

  const toggleVoiceRecognition = useCallback(() => {
    if (listening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        stopVoiceSession();
      }
      return;
    }

    if (voiceMode === 'gemini_audio') {
      void startGeminiAudioCapture();
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (ev: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (ev: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (ev: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (ev: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) {
      if (effectiveAiEnabled && audioCaptureSupported) {
        setVoiceMode('gemini_audio');
        void startGeminiAudioCapture();
      } else {
        setVoiceStatus('Распознавание речи не поддерживается этим браузером.');
      }
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = lang === 'ru' ? 'ru-RU' : 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (event) => {
        let latest = '';
        let isFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          latest += event.results[i][0].transcript;
          if (event.results[i].isFinal) isFinal = true;
        }
        setVoiceTranscript(latest);
        setVoiceRmsLevel(latest.trim() ? 0.65 : 0.2);
        if (isFinal && latest.trim()) {
          onVoiceDictated(latest.trim());
          setVoiceTranscript('');
          setVoiceRmsLevel(0);
          setListening(false);
        }
      };
      rec.onerror = (ev) => {
        setVoiceStatus(
          ev.error === 'not-allowed'
            ? 'Доступ к микрофону запрещён в браузере'
            : 'Не удалось распознать речь — попробуйте тестовую фразу ниже'
        );
        setVoiceRmsLevel(0);
        setListening(false);
      };
      rec.onend = () => {
        setVoiceRmsLevel(0);
        setListening(false);
      };
      recognitionRef.current = rec;
      setVoiceStatus(null);
      setVoiceRmsLevel(0.25);
      setListening(true);
      rec.start();
    } catch {
      setVoiceStatus('Не удалось запустить микрофон');
      setListening(false);
    }
  }, [
    audioCaptureSupported,
    effectiveAiEnabled,
    lang,
    listening,
    onVoiceDictated,
    startGeminiAudioCapture,
    stopVoiceSession,
    voiceMode,
  ]);

  const flashBanner = useCallback((label: string) => {
    setGestureBadge(label);
    if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current);
    badgeTimerRef.current = window.setTimeout(() => {
      setGestureBadge(null);
    }, 950);
  }, []);

  const executeTap = useCallback(
    (key: KeyDef) => {
      if (key.type === 'char') {
        emitFeedback('tap');
        onCharInput(key.label);
        if (shiftMode === 'once') onChangeShiftMode('off');
        return;
      }
      if (key.type === 'shift') {
        emitFeedback('tap');
        const transformed = onShiftSelection?.();
        if (transformed) {
          flashBanner(`Регистр: ${transformed.slice(0, 18)}`);
          lastShiftTapRef.current = 0;
          return;
        }
        const now = Date.now();
        if (now - lastShiftTapRef.current < 450) {
          onChangeShiftMode((prev) => {
            const next = prev === 'caps' ? 'off' : 'caps';
            flashBanner(next === 'caps' ? 'CAPS LOCK' : 'Строчные буквы');
            return next;
          });
        } else {
          onChangeShiftMode((prev) => (prev === 'off' ? 'once' : 'off'));
        }
        lastShiftTapRef.current = now;
        return;
      }
      if (key.type === 'backspace') {
        emitFeedback('delete');
        onBackspace();
        return;
      }
      if (key.type === 'layer') {
        emitFeedback('tap');
        setSymbolsPage(0);
        setLayer((prev) => (prev === 'alpha' ? 'symbols' : 'alpha'));
        return;
      }
      if (key.type === 'sym-page') {
        emitFeedback('tap');
        setSymbolsPage((prev) => (prev === 0 ? 1 : 0));
        return;
      }
      if (key.type === 'globe') {
        emitFeedback('tap');
        onToggleLang();
        return;
      }
      if (key.type === 'space') {
        emitFeedback('space');
        onSpace();
        return;
      }
      if (key.type === 'enter') {
        emitFeedback('enter');
        onEnter();
      }
    },
    [
      emitFeedback,
      flashBanner,
      onBackspace,
      onChangeShiftMode,
      onShiftSelection,
      onCharInput,
      onEnter,
      onSpace,
      onToggleLang,
      shiftMode,
    ]
  );

  const dismissPopup = useCallback(() => {
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    if (settings.popupDismissDelayMs > 0) {
      popupTimerRef.current = window.setTimeout(() => {
        setPopupKeyId(null);
      }, settings.popupDismissDelayMs);
    } else {
      setPopupKeyId(null);
    }
  }, [settings.popupDismissDelayMs]);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    key: KeyDef,
    rowLength: number
  ) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
    setActiveKeyId(key.id);
    clearAltHoldTimer();
    altPopupRef.current = null;
    setAltPopup(null);
    clearBackspaceTimers();

    if (settings.keyMagnification && key.type === 'char') {
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      setPopupKeyId(key.id);
    }

    if (key.type === 'backspace') {
      backspaceInitialTimerRef.current = window.setTimeout(() => {
        backspaceRepeatActiveRef.current = true;
        const tick = (repeatIdx: number) => {
          onBackspaceRef.current();
          const delayMs = computeBackspaceRepeatDelayMs(repeatIdx);
          if (repeatIdx === 0 || delayMs >= 55 || repeatIdx % 2 === 0) {
            emitFeedbackRef.current('delete');
          }
          backspaceRepeatTimerRef.current = window.setTimeout(
            () => tick(repeatIdx + 1),
            delayMs
          );
        };
        tick(0);
      }, resolveLongPressDelayMs(settings.longPressDelayMs));
    }

    const contextualDotChars =
      key.type === 'char' && key.label === '.'
        ? getContextualDotPopupChars(inputPolicy?.fieldKind, lang)
        : null;
    const effectivePopupChars =
      contextualDotChars ?? (key.type === 'char' ? key.popupChars ?? null : null);
    if (key.type === 'char' && effectivePopupChars && effectivePopupChars.length > 0) {
      const isMultiChar =
        Boolean(contextualDotChars) ||
        effectivePopupChars.some((ch) => ch.length > 2);
      const align = resolveAltPopupAlign(key.col, rowLength, key.id);
      const { displayChars, defaultIndex } = isMultiChar
        ? { displayChars: effectivePopupChars, defaultIndex: 0 }
        : buildAltPopupDisplayChars(effectivePopupChars, align);
      altHoldTimerRef.current = window.setTimeout(() => {
        if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
        setPopupKeyId(null);
        emitFeedbackRef.current('flick');
        const nextPopup: AltPopupState = {
          keyId: key.id,
          chars: displayChars,
          align,
          defaultIndex,
          selectedIndex: defaultIndex,
          isMultiChar,
          isContextualDomain: Boolean(contextualDotChars),
        };
        altPopupRef.current = nextPopup;
        setAltPopup(nextPopup);
      }, resolveLongPressDelayMs(settings.longPressDelayMs));
    }

    if (key.type === 'shift') {
      shiftLongPressedRef.current = false;
      if (shiftHoldTimerRef.current) window.clearTimeout(shiftHoldTimerRef.current);
      shiftHoldTimerRef.current = window.setTimeout(() => {
        shiftLongPressedRef.current = true;
        emitFeedbackRef.current('flick');
        onChangeShiftMode((prev) => {
          const next = prev === 'caps' ? 'off' : 'caps';
          flashBanner(next === 'caps' ? 'CAPS LOCK' : 'Строчные буквы');
          return next;
        });
      }, resolveLongPressDelayMs(settings.longPressDelayMs));
    }

    // Seed Glide Typing session when starting on an alpha letter key
    glideSessionRef.current = null;
    if (
      settings.glideTypingEnabled &&
      layer === 'alpha' &&
      settings.keyboardLayoutMode !== 't9' &&
      key.type === 'char' &&
      key.label.length === 1 &&
      keysContainerRef.current
    ) {
      const gridRect = keysContainerRef.current.getBoundingClientRect();
      const keyButtons = keysContainerRef.current.querySelectorAll<HTMLButtonElement>(
        'button[data-glide-char]'
      );
      const centers: Record<string, GlidePoint> = {};
      keyButtons.forEach((btn) => {
        const ch = btn.getAttribute('data-glide-char');
        if (!ch) return;
        const r = btn.getBoundingClientRect();
        centers[ch] = {
          x: r.left + r.width / 2 - gridRect.left,
          y: r.top + r.height / 2 - gridRect.top,
        };
      });
      const keyUnitPx = estimateKeyUnitDistance(centers);
      const sx = e.clientX - gridRect.left;
      const sy = e.clientY - gridRect.top;
      glideSessionRef.current = {
        gridLeft: gridRect.left,
        gridTop: gridRect.top,
        centers,
        keyUnitPx,
        points: [{ x: sx, y: sy }],
        visited: [key.label.toLowerCase()],
        isGliding: false,
        lastDecodeTs: 0,
        candidates: [],
        pathLen: 0,
      };
    }

    let touchCenterDx: number | undefined;
    let touchCenterDy: number | undefined;
    let touchKeyW: number | undefined;
    let touchKeyH: number | undefined;
    let calibratedKey: KeyDef | undefined;

    if (
      layer === 'alpha' &&
      settings.keyboardLayoutMode !== 't9' &&
      key.type === 'char' &&
      key.label.length === 1 &&
      keysContainerRef.current
    ) {
      const btnRect = e.currentTarget.getBoundingClientRect();
      touchCenterDx = e.clientX - (btnRect.left + btnRect.width / 2);
      touchCenterDy = e.clientY - (btnRect.top + btnRect.height / 2);
      touchKeyW = btnRect.width;
      touchKeyH = btnRect.height;

      if (
        settings.touchCalibrationEnabled &&
        (Math.abs(settings.touchOffsetX) >= 0.25 ||
          Math.abs(settings.touchOffsetY) >= 0.25)
      ) {
        const gridRect = keysContainerRef.current.getBoundingClientRect();
        const keyButtons = keysContainerRef.current.querySelectorAll<HTMLButtonElement>(
          'button[data-glide-char]'
        );
        const keyRects: TouchKeyRectCenter[] = [];
        keyButtons.forEach((btn) => {
          const ch = btn.getAttribute('data-glide-char');
          if (!ch) return;
          const r = btn.getBoundingClientRect();
          keyRects.push({
            id: ch,
            x: r.left + r.width / 2 - gridRect.left,
            y: r.top + r.height / 2 - gridRect.top,
            width: r.width,
            height: r.height,
          });
        });
        const ownChar = key.label.toLowerCase();
        const resolvedChar = resolveCalibratedKeyId(
          e.clientX - gridRect.left,
          e.clientY - gridRect.top,
          keyRects,
          settings.touchOffsetX,
          settings.touchOffsetY,
          true,
          ownChar,
          btnRect.width,
          btnRect.height
        );
        if (resolvedChar !== ownChar) {
          for (const row of rows) {
            const match = row.find(
              (k) => k.type === 'char' && k.label.length === 1 && k.label.toLowerCase() === resolvedChar
            );
            if (match) {
              calibratedKey = match;
              break;
            }
          }
        }
      }
    }

    sessionRef.current = {
      key,
      rowLength,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      spaceRemainder: 0,
      isSpaceScrub: false,
      previewGesture: 'tap',
      touchCenterDx,
      touchCenterDy,
      touchKeyW,
      touchKeyH,
      calibratedKey,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const sess = sessionRef.current;
    if (!sess) return;

    const dxTotal = e.clientX - sess.startX;
    const dyTotal = e.clientY - sess.startY;
    const moveDist = Math.hypot(dxTotal, dyTotal);

    const activeAlt = altPopupRef.current;
    if (activeAlt && activeAlt.keyId === sess.key.id) {
      let nextIdx = activeAlt.defaultIndex;
      if (activeAlt.isMultiChar && altPopupElRef.current) {
        if (moveDist >= gestureThresholds.altDragActivationPx) {
          const items = altPopupElRef.current.querySelectorAll<HTMLElement>(
            '[data-testid="alt-char-option"]'
          );
          let bestDist = Infinity;
          items.forEach((el, idx) => {
            const r = el.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const d = Math.hypot(e.clientX - cx, e.clientY - cy);
            if (d < bestDist) {
              bestDist = d;
              nextIdx = idx;
            }
          });
        }
      } else {
        const rect = altPopupElRef.current?.getBoundingClientRect();
        nextIdx = rect
          ? resolveAltPopupIndexFromRange(
              e.clientX,
              rect.left,
              rect.width,
              activeAlt.chars.length,
              dxTotal,
              activeAlt.defaultIndex,
              gestureThresholds.altDragActivationPx
            )
          : activeAlt.defaultIndex;
      }
      if (nextIdx !== activeAlt.selectedIndex) {
        const updated = { ...activeAlt, selectedIndex: nextIdx };
        altPopupRef.current = updated;
        setAltPopup(updated);
      }
      return;
    }

    if (moveDist >= gestureThresholds.holdCancelThresholdPx) {
      clearAltHoldTimer();
      if (sess.key.type === 'backspace' && !backspaceRepeatActiveRef.current) {
        clearBackspaceTimers();
      }
    }

    if (sess.key.type === 'backspace' && backspaceRepeatActiveRef.current) {
      return;
    }

    if (sess.key.type === 'space') {
      const spaceGesture = classifySpacebarSwipe(
        dxTotal,
        dyTotal,
        gestureThresholds.spacebarSwipeThresholdPx,
        gestureThresholds.spacebarUpThresholdPx
      );
      if (spaceGesture === 'swipe-up' && spaceLearnWord) {
        setSpaceUpPrimed(true);
        setSpaceLangPrimed(false);
        setGestureBadge(`↑ В словарь: «${spaceLearnWord}»`);
        return;
      }
      setSpaceUpPrimed(false);

      if (langSwitchMode === 'swipe' || langSwitchMode === 'both') {
        if (spaceGesture === 'switch-lang') {
          setSpaceLangPrimed(true);
          const nextLangLabel = lang === 'ru' ? 'EN (QWERTY)' : 'RU (ЙЦУКЕН)';
          setGestureBadge(
            dxTotal > 0 ? `→ Язык: ${nextLangLabel}` : `← Язык: ${nextLangLabel}`
          );
        } else {
          setSpaceLangPrimed(false);
          if (Math.abs(dxTotal) < 12) setGestureBadge(null);
        }
        return;
      }

      const stepDx = e.clientX - sess.lastX;
      sess.lastX = e.clientX;
      if (Math.abs(dxTotal) > 10 || sess.isSpaceScrub) {
        sess.isSpaceScrub = true;
        setSpaceScrubbing(true);
        const { steps, remainderPx } = computeTrackpadCursorDelta(
          sess.spaceRemainder + stepDx,
          gestureThresholds.trackpadStepPx
        );
        sess.spaceRemainder = remainderPx;
        if (steps !== 0) {
          onCursorMove(steps);
        }
      }
      return;
    }

    // Track continuous Glide Typing path across alpha keys
    const gSess = glideSessionRef.current;
    if (gSess && settings.glideTypingEnabled && layer === 'alpha') {
      const gx = e.clientX - gSess.gridLeft;
      const gy = e.clientY - gSess.gridTop;
      const lastPt = gSess.points[gSess.points.length - 1];
      const segLen = Math.hypot(gx - lastPt.x, gy - lastPt.y);
      if (segLen >= 2.5) {
        gSess.points.push({ x: gx, y: gy });
        gSess.pathLen += segLen;
        let bestCh = '';
        let bestD = Infinity;
        for (const [ch, pos] of Object.entries(gSess.centers)) {
          const d = Math.hypot(gx - pos.x, gy - pos.y);
          if (d < bestD) {
            bestD = d;
            bestCh = ch;
          }
        }
        let addedLetter = false;
        if (bestCh && bestD <= gSess.keyUnitPx * 0.68) {
          if (gSess.visited[gSess.visited.length - 1] !== bestCh) {
            gSess.visited.push(bestCh);
            addedLetter = true;
          }
        }

        if (!gSess.isGliding) {
          const isVerticalFlickUp =
            dyTotal < 0 &&
            Math.abs(dyTotal) > Math.abs(dxTotal) * 1.5 &&
            settings.predictionMode !== 'strip' &&
            Boolean(flickMap[sess.key.id]) &&
            gSess.pathLen < gSess.keyUnitPx * 1.38;
          const isVerticalSwipeDown =
            dyTotal > 0 &&
            Math.abs(dyTotal) > Math.abs(dxTotal) * 1.5 &&
            Boolean(sess.key.altChar) &&
            gSess.pathLen < gSess.keyUnitPx * 1.38;
          if (
            gSess.visited.length >= 3 ||
            (gSess.visited.length >= 2 && !isVerticalFlickUp && !isVerticalSwipeDown) ||
            (gSess.visited.length >= 2 && gSess.pathLen >= gSess.keyUnitPx * 1.38)
          ) {
            gSess.isGliding = true;
            clearAltHoldTimer();
            if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
            setPopupKeyId(null);
            setFlickHighlightKey(null);
            setGlidePostCandidates([]);
            setGlideActive(true);
            emitFeedback('tap');
          }
        }

        if (gSess.isGliding) {
          setGlideTrail([...gSess.points]);
          const now = performance.now();
          if (addedLetter || now - gSess.lastDecodeTs >= 32) {
            gSess.lastDecodeTs = now;
            const decoded = decodeGlidePath({
              points: gSess.points,
              lang,
              keyCenters: gSess.centers,
              keyUnitPx: gSess.keyUnitPx,
              prevWord,
              learnedWords,
              externalWords,
              learnedBigrams,
              blockedWords,
              maxResults: 4,
            }).map((c) => c.word);
            gSess.candidates = decoded;
            setGlideLiveCandidates(decoded);
            if (decoded[0]) {
              setGestureBadge(`〰 ${decoded[0]}`);
            }
          }
          return;
        }
      }
    }

    if (
      settings.swipeExtensionsEnabled &&
      dxTotal >= gestureThresholds.extensionSwipeThresholdPx &&
      Math.abs(dxTotal) > Math.abs(dyTotal) * 1.35 &&
      (!settings.glideTypingEnabled || sess.key.type === 'backspace' || layer === 'symbols')
    ) {
      setGestureBadge('→ Цифровая панель');
      return;
    }

    const gesture = classifyKeyGesture(dxTotal, dyTotal, gestureThresholds);
    sess.previewGesture = gesture;

    if (
      gesture === 'flick-up' &&
      layer === 'alpha' &&
      settings.predictionMode !== 'strip' &&
      flickMap[sess.key.id]
    ) {
      setFlickHighlightKey(sess.key.id);
    } else {
      setFlickHighlightKey(null);
    }

    const canSwipeLeftDelete =
      !settings.glideTypingEnabled || sess.key.type === 'backspace';
    if (gesture === 'swipe-left-delete' && canSwipeLeftDelete) {
      setGestureBadge('← Удалить слово');
    } else if (gesture === 'swipe-down' && sess.key.altChar) {
      setGestureBadge(`↓ Символ «${sess.key.altChar}»`);
    } else if (sess.previewGesture !== 'flick-up') {
      setGestureBadge(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (shiftHoldTimerRef.current) {
      window.clearTimeout(shiftHoldTimerRef.current);
      shiftHoldTimerRef.current = null;
    }
    clearAltHoldTimer();
    const wasBackspaceRepeat = backspaceRepeatActiveRef.current;
    clearBackspaceTimers();

    const activeAlt = altPopupRef.current;
    altPopupRef.current = null;
    setAltPopup(null);

    const sess = sessionRef.current;
    sessionRef.current = null;
    const gSess = glideSessionRef.current;
    glideSessionRef.current = null;
    setActiveKeyId(null);
    dismissPopup();
    setFlickHighlightKey(null);
    setSpaceScrubbing(false);
    setSpaceLangPrimed(false);
    setSpaceUpPrimed(false);
    setGlideTrail([]);
    setGlideActive(false);
    setGlideLiveCandidates([]);

    if (!sess) return;
    if (gSess && gSess.isGliding) {
      const gx = e.clientX - gSess.gridLeft;
      const gy = e.clientY - gSess.gridTop;
      const finalPts = [...gSess.points, { x: gx, y: gy }];
      const decoded = decodeGlidePath({
        points: finalPts,
        lang,
        keyCenters: gSess.centers,
        keyUnitPx: gSess.keyUnitPx,
        prevWord,
        learnedWords,
        externalWords,
        learnedBigrams,
        blockedWords,
        maxResults: 4,
      }).map((c) => c.word);
      const finalCandidates = decoded.length > 0 ? decoded : gSess.candidates;
      if (finalCandidates.length > 0) {
        const topWord = finalCandidates[0];
        emitFeedback('flick');
        if (onGlideCommit) {
          onGlideCommit(topWord, false);
        } else {
          onAcceptPrediction(topWord, 'strip');
        }
        setGlidePostCandidates(finalCandidates.length > 1 ? finalCandidates : []);
        flashBanner(`〰 ${topWord}`);
      } else {
        setGestureBadge(null);
      }
      return;
    }
    if (sess.key.type === 'backspace' && wasBackspaceRepeat) {
      setGestureBadge(null);
      return;
    }
    if (activeAlt && activeAlt.keyId === sess.key.id) {
      const chosen = activeAlt.chars[activeAlt.selectedIndex] ?? activeAlt.chars[0];
      if (chosen) {
        const textToInsert = activeAlt.isContextualDomain
          ? applyContextualDomainInsert(draftText ?? '', chosen)
          : chosen;
        emitFeedback('tap');
        onCharInput(textToInsert);
        if (shiftMode === 'once') onChangeShiftMode('off');
        flashBanner(
          activeAlt.isContextualDomain
            ? `Вставлено «${chosen}»`
            : `Выбран символ «${chosen}»`
        );
      }
      return;
    }
    if (sess.key.type === 'shift' && shiftLongPressedRef.current) {
      shiftLongPressedRef.current = false;
      return;
    }

    const dx = e.clientX - sess.startX;
    const dy = e.clientY - sess.startY;

    if (sess.key.type === 'space') {
      const spaceGesture = classifySpacebarSwipe(
        dx,
        dy,
        gestureThresholds.spacebarSwipeThresholdPx,
        gestureThresholds.spacebarUpThresholdPx
      );
      if (spaceGesture === 'swipe-up' && spaceLearnWord) {
        emitFeedback('flick');
        onLearnSpaceWord?.(spaceLearnWord);
        if (shiftMode === 'once') onChangeShiftMode('off');
        flashBanner(`↑ В словарь: «${spaceLearnWord}»`);
        return;
      }
      if (langSwitchMode === 'swipe' || langSwitchMode === 'both') {
        if (spaceGesture === 'switch-lang') {
          emitFeedback('flick');
          const nextLangLabel = lang === 'ru' ? 'EN (QWERTY)' : 'RU (ЙЦУКЕН)';
          onToggleLang();
          flashBanner(`Язык: ${nextLangLabel}`);
          return;
        }
      } else if (sess.isSpaceScrub) {
        setGestureBadge(null);
        return;
      }
    }

    if (
      settings.swipeExtensionsEnabled &&
      sess.key.type !== 'space' &&
      dx >= gestureThresholds.extensionSwipeThresholdPx &&
      Math.abs(dx) > Math.abs(dy) * 1.35 &&
      (!settings.glideTypingEnabled || sess.key.type === 'backspace' || layer === 'symbols')
    ) {
      setGlidePostCandidates([]);
      emitFeedback('flick');
      setExtensionPanel('numpad');
      flashBanner('Цифровая панель');
      return;
    }

    const gesture = classifyKeyGesture(dx, dy, gestureThresholds);
    const canSwipeLeftDelete =
      !settings.glideTypingEnabled || sess.key.type === 'backspace';

    if (gesture === 'swipe-left-delete' && canSwipeLeftDelete) {
      setGlidePostCandidates([]);
      emitFeedback('delete');
      onDeleteWord();
      flashBanner('Слово удалено свайпом');
      return;
    }

    if (
      gesture === 'flick-up' &&
      layer === 'alpha' &&
      settings.predictionMode !== 'strip' &&
      flickMap[sess.key.id]
    ) {
      setGlidePostCandidates([]);
      const target = flickMap[sess.key.id];
      emitFeedback('flick');
      onAcceptPrediction(target.word, 'flick');
      if (shiftMode === 'once') onChangeShiftMode('off');
      flashBanner(`↑ Свайп: «${target.word}»`);
      return;
    }

    if (gesture === 'swipe-down' && sess.key.altChar) {
      setGlidePostCandidates([]);
      emitFeedback('tap');
      onCharInput(sess.key.altChar);
      flashBanner(`↓ Введён «${sess.key.altChar}»`);
      return;
    }

    setGlidePostCandidates([]);
    setGestureBadge(null);

    const effectiveTapKey = sess.calibratedKey ?? sess.key;
    if (
      settings.touchCalibrationEnabled &&
      settings.touchCalibrationAuto &&
      layer === 'alpha' &&
      sess.key.type === 'char' &&
      sess.key.label.length === 1 &&
      sess.touchCenterDx !== undefined &&
      sess.touchCenterDy !== undefined &&
      sess.touchKeyW !== undefined &&
      sess.touchKeyH !== undefined
    ) {
      const prevState = touchCalibrationRef.current;
      const prevRoundedX = clampTouchOffset(prevState.offsetX);
      const prevRoundedY = clampTouchOffset(prevState.offsetY);
      const nextState = applyTouchBiasSample(
        prevState,
        sess.touchCenterDx,
        sess.touchCenterDy,
        sess.touchKeyW,
        sess.touchKeyH
      );
      if (nextState.sampleCount !== prevState.sampleCount) {
        touchCalibrationRef.current = nextState;
        const nextRoundedX = clampTouchOffset(nextState.offsetX);
        const nextRoundedY = clampTouchOffset(nextState.offsetY);
        if (nextRoundedX !== prevRoundedX) {
          onUpdateSetting('touchOffsetX', nextRoundedX);
        }
        if (nextRoundedY !== prevRoundedY) {
          onUpdateSetting('touchOffsetY', nextRoundedY);
        }
        if (
          nextState.sampleCount <= 20 ||
          nextState.sampleCount % 5 === 0 ||
          nextRoundedX !== prevRoundedX ||
          nextRoundedY !== prevRoundedY
        ) {
          onUpdateSetting('touchCalibrationSamples', nextState.sampleCount);
        }
      }
    }

    executeTap(effectiveTapKey);
  };

  const handlePointerCancel = () => {
    if (shiftHoldTimerRef.current) {
      window.clearTimeout(shiftHoldTimerRef.current);
      shiftHoldTimerRef.current = null;
    }
    clearAltHoldTimer();
    clearBackspaceTimers();
    altPopupRef.current = null;
    setAltPopup(null);
    shiftLongPressedRef.current = false;
    sessionRef.current = null;
    glideSessionRef.current = null;
    setGlideTrail([]);
    setGlideActive(false);
    setGlideLiveCandidates([]);
    setActiveKeyId(null);
    setPopupKeyId(null);
    setFlickHighlightKey(null);
    setSpaceScrubbing(false);
    setSpaceLangPrimed(false);
    setSpaceUpPrimed(false);
    setGestureBadge(null);
  };

  const toggleDrawer = (drawer: Exclude<KeyboardDrawer, 'none'>) => {
    emitFeedback('tap');
    setTranslateAutoRun(false);
    setActiveDrawer((prev) => (prev === drawer ? 'none' : drawer));
  };

  const handleKeyboardKeyPointerDown = () => {
    settingsLongPressedRef.current = false;
    if (settingsHoldTimerRef.current) {
      window.clearTimeout(settingsHoldTimerRef.current);
    }
    settingsHoldTimerRef.current = window.setTimeout(() => {
      settingsLongPressedRef.current = true;
      emitFeedback('flick');
      setActiveDrawer('settings');
      flashBanner('Настройки клавиатуры');
    }, resolveLongPressDelayMs(settings.longPressDelayMs));
  };

  const cancelKeyboardKeyHold = () => {
    if (settingsHoldTimerRef.current) {
      window.clearTimeout(settingsHoldTimerRef.current);
      settingsHoldTimerRef.current = null;
    }
  };

  const handleKeyboardKeyClick = () => {
    if (settingsLongPressedRef.current) {
      settingsLongPressedRef.current = false;
      return;
    }
    emitFeedback('tap');
    setActiveDrawer('none');
  };

  return (
    <div
      data-testid="android-keyboard"
      data-compact-landscape={formFactor.compactLandscape ? 'true' : 'false'}
      data-split-layout={formFactor.splitActive ? 'true' : 'false'}
      data-split-gap={formFactor.splitActive ? String(effectiveSplitGapPx) : undefined}
      className="select-none touch-none rounded-b-[26px] pt-1 pb-1.5 px-1.5 transition-colors duration-200"
      style={{
        backgroundColor: tokens.keyboardBg,
        color: tokens.keyText,
      }}
    >
      {/* Classic BlackBerry Top 5-Key Utility Toolbar (optional via Extensions settings) */}
      {settings.showQuickModesBar && (
      <div
        role="toolbar"
        aria-label="Панель инструментов клавиатуры"
        className="mx-0.5 mb-0.5 px-1 py-0.5 rounded-xl flex items-center justify-between gap-1"
        style={{
          backgroundColor: tokens.stripBg,
          height: `${metrics.toolbarHeightPx}px`,
        }}
      >
        <button
          type="button"
          onClick={() => toggleDrawer('voice')}
          aria-pressed={activeDrawer === 'voice'}
          aria-label="Голосовой ввод"
          title="Голосовой ввод"
          className="flex-1 h-full max-h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
          style={{
            backgroundColor:
              activeDrawer === 'voice' ? tokens.primaryContainer : 'transparent',
            color:
              activeDrawer === 'voice'
                ? tokens.onPrimaryContainer
                : tokens.keySubText,
          }}
        >
          <Mic className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('emoji')}
          aria-pressed={activeDrawer === 'emoji'}
          aria-label="Смайлики"
          title="Смайлики"
          className="flex-1 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
          style={{
            backgroundColor:
              activeDrawer === 'emoji' ? tokens.primaryContainer : 'transparent',
            color:
              activeDrawer === 'emoji'
                ? tokens.onPrimaryContainer
                : tokens.keySubText,
          }}
        >
          <Smile className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onPointerDown={handleKeyboardKeyPointerDown}
          onPointerUp={cancelKeyboardKeyHold}
          onPointerLeave={cancelKeyboardKeyHold}
          onPointerCancel={cancelKeyboardKeyHold}
          onClick={handleKeyboardKeyClick}
          aria-pressed={activeDrawer === 'none' || activeDrawer === 'settings'}
          aria-label="Клавиатура и настройки (удерживайте для настроек)"
          title="Нажмите — клавиши · Удерживайте — настройки клавиатуры"
          className="relative flex-1 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
          style={{
            backgroundColor:
              activeDrawer === 'settings'
                ? tokens.primaryContainer
                : activeDrawer === 'none'
                  ? tokens.keyBg
                  : 'transparent',
            color:
              activeDrawer === 'settings'
                ? tokens.onPrimaryContainer
                : activeDrawer === 'none'
                  ? tokens.keyText
                  : tokens.keySubText,
          }}
        >
          <Keyboard className="w-4 h-4" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute bottom-1 right-2 w-1 h-1 rounded-full opacity-55"
            style={{ backgroundColor: 'currentColor' }}
          />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('editor')}
          aria-pressed={activeDrawer === 'editor'}
          aria-label="Редактор текста"
          title="Редактор курсора и выделения"
          className="flex-1 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
          style={{
            backgroundColor:
              activeDrawer === 'editor' ? tokens.primaryContainer : 'transparent',
            color:
              activeDrawer === 'editor'
                ? tokens.onPrimaryContainer
                : tokens.keySubText,
          }}
        >
          <TextCursorInput className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('clipboard')}
          aria-pressed={activeDrawer === 'clipboard'}
          aria-label="Буфер обмена"
          title="Буфер обмена"
          className="flex-1 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
          style={{
            backgroundColor:
              activeDrawer === 'clipboard'
                ? tokens.primaryContainer
                : 'transparent',
            color:
              activeDrawer === 'clipboard'
                ? tokens.onPrimaryContainer
                : tokens.keySubText,
          }}
        >
          <ClipboardList className="w-4 h-4" aria-hidden="true" />
        </button>

        {settings.translatorEnabled && (
          <button
            type="button"
            data-testid="toolbar-translate-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleDrawer('translate')}
            aria-pressed={activeDrawer === 'translate'}
            aria-label="Переводчик RU ↔ EN"
            title="Переводчик RU ↔ EN (Gemini)"
            className="flex-1 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
            style={{
              backgroundColor:
                activeDrawer === 'translate' ? tokens.primaryContainer : 'transparent',
              color:
                activeDrawer === 'translate'
                  ? tokens.onPrimaryContainer
                  : tokens.keySubText,
            }}
          >
            <Languages className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {aiEnabled && (
          <button
            type="button"
            data-testid="toolbar-ai-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              emitFeedback('tap');
              onAiRewrite();
            }}
            disabled={!canRewrite || rewriting || !effectiveAiEnabled}
            aria-label="Улучшить текст с помощью ИИ"
            title={
              !(inputPolicy?.allowAi ?? true)
                ? 'ИИ отключён для этого поля ввода'
                : !canRewrite
                  ? 'Введите текст для ИИ-правки'
                  : 'ИИ-корректура и полировка тона'
            }
            className="flex-1 h-8 max-w-[64px] px-1.5 rounded-lg flex items-center justify-center gap-1 text-[10px] font-bold whitespace-nowrap transition-all active:scale-95 disabled:opacity-40"
            style={{
              backgroundColor: tokens.primaryContainer,
              color: tokens.onPrimaryContainer,
            }}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{rewriting ? '…' : 'ИИ'}</span>
          </button>
        )}
      </div>
      )}

      {/* One-Handed Wrapper around Suggestion Strip + Locked Keyboard Body */}
      <div
        data-testid="keyboard-one-handed-frame"
        data-one-handed={effectiveOneHandedMode}
        className={effectiveOneHandedMode === 'off' ? '' : 'flex items-stretch gap-1 mx-0.5'}
      >
        {effectiveOneHandedMode === 'right' && (
          <div
            data-testid="one-handed-gutter"
            className="w-[42px] shrink-0 rounded-xl border flex flex-col items-center justify-center gap-2 py-2"
            style={{
              backgroundColor: tokens.stripBg,
              borderColor: tokens.keyBorder,
            }}
          >
            <button
              type="button"
              data-testid="one-handed-expand"
              aria-label="Развернуть на всю ширину"
              title="Развернуть на всю ширину"
              onClick={() => {
                emitFeedback('tap');
                onUpdateSetting('oneHandedMode', 'off');
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
              style={{
                backgroundColor: tokens.keyBg,
                color: tokens.keyText,
              }}
            >
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="one-handed-flip"
              aria-label="Сдвинуть клавиатуру влево"
              title="Переместить влево"
              onClick={() => {
                emitFeedback('tap');
                onUpdateSetting('oneHandedMode', 'left');
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
              style={{
                backgroundColor: tokens.primaryContainer,
                color: tokens.onPrimaryContainer,
              }}
            >
              <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

      <div className={effectiveOneHandedMode === 'off' ? '' : 'flex-1 min-w-0'}>
      {/* Top Material You Suggestion Strip (shown in GBoard 'strip' mode, or in 'flick' mode only for contextual/functional items) */}
      {(() => {
        const isStripMode = settings.predictionMode === 'strip';
        const showQuickPasteForStrip = Boolean(
          quickPasteClip &&
            onAcceptQuickPaste &&
            isQuickPasteFresh(quickPasteClip.copiedAt) &&
            !isMidWord &&
            t9Digits.length === 0 &&
            multitapCycleChars.length === 0 &&
            !glideActive &&
            glidePostCandidates.length <= 1 &&
            !pendingForgetWord &&
            canShowQuickPasteInField({
              fieldKind: inputPolicy?.fieldKind ?? 'standard',
              isIncognito: Boolean(inputPolicy?.noPersonalizedLearning),
              clipKind: quickPasteClip.kind,
            })
        );
        const showSelectionTranslateForStrip = Boolean(
          activeDrawer !== 'translate' &&
            t9Digits.length === 0 &&
            multitapCycleChars.length === 0 &&
            !glideActive &&
            glidePostCandidates.length <= 1 &&
            !pendingForgetWord &&
            shouldShowSelectionTranslateChip({
              selectedText,
              translatorEnabled: settings.translatorEnabled,
              fieldKind: inputPolicy?.fieldKind ?? 'standard',
            })
        );
        const hasContextualStripItem =
          settings.keyboardLayoutMode === 't9' ||
          showQuickPasteForStrip ||
          showSelectionTranslateForStrip ||
          Boolean(pendingForgetWord && onForgetWord) ||
          !allowSuggestions ||
          (glideActive && glideLiveCandidates.length > 0) ||
          glidePostCandidates.length > 1 ||
          !settings.showQuickModesBar;
        if (!isStripMode && !hasContextualStripItem) {
          return null;
        }
        return (
      <div
        data-testid="prediction-strip-row"
        className="mx-0.5 mb-0.5 rounded-xl px-1.5 py-0.5 flex items-center justify-between gap-1.5"
        style={{
          backgroundColor: tokens.stripBg,
          minHeight: `${metrics.stripHeightPx}px`,
        }}
      >
        {settings.keyboardLayoutMode === 't9' && (
          <button
            type="button"
            data-testid="t9-cursor-left"
            onClick={() => {
              emitFeedback('tap');
              onCursorMove(-1);
            }}
            aria-label="Курсор влево"
            className="w-6 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
            style={{
              backgroundColor: tokens.actionKeyBg,
              color: tokens.actionKeyText,
            }}
          >
            <span className="text-[10px] leading-none">◄</span>
          </button>
        )}
        {settings.keyboardLayoutMode === 't9' && (
          <button
            type="button"
            data-testid="t9-strip-badge"
            data-mode={t9InputMode}
            onClick={() => {
              emitFeedback('flick');
              onToggleT9InputMode?.();
            }}
            aria-label={
              t9InputMode === 'numpad'
                ? 'Режим 123 (NumPad) — нажмите для перехода в T9'
                : t9InputMode === 'multitap'
                  ? 'Режим Multitap — нажмите для перехода в 123 (NumPad)'
                  : `Режим T9 — нажмите для перехода в Multitap (${lang === 'ru' ? 'АБВ' : 'ABC'})`
            }
            title={
              t9InputMode === 'numpad'
                ? 'Вернуться в предиктивный T9'
                : t9InputMode === 'multitap'
                  ? 'Переключить на экран 123 / NumPad'
                  : `Переключить на посимвольный перебор (${lang === 'ru' ? 'АБВ' : 'ABC'})`
            }
            className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-tight shrink-0 transition-colors active:scale-95"
            style={{
              backgroundColor:
                t9InputMode !== 't9' ? tokens.primary : tokens.primaryContainer,
              color:
                t9InputMode !== 't9' ? tokens.onPrimary : tokens.onPrimaryContainer,
            }}
          >
            {t9InputMode === 'numpad'
              ? '123'
              : t9InputMode === 'multitap'
                ? lang === 'ru'
                  ? 'АБВ'
                  : 'ABC'
                : 'T9'}
          </button>
        )}
        {(() => {
          const showQuickPasteChip = Boolean(
            quickPasteClip &&
              onAcceptQuickPaste &&
              isQuickPasteFresh(quickPasteClip.copiedAt) &&
              !isMidWord &&
              t9Digits.length === 0 &&
              multitapCycleChars.length === 0 &&
              !glideActive &&
              glidePostCandidates.length <= 1 &&
              !pendingForgetWord &&
              canShowQuickPasteInField({
                fieldKind: inputPolicy?.fieldKind ?? 'standard',
                isIncognito: Boolean(inputPolicy?.noPersonalizedLearning),
                clipKind: quickPasteClip.kind,
              })
          );
          if (showQuickPasteChip && quickPasteClip && onAcceptQuickPaste) {
            const chipLabel = formatQuickPasteChipLabel(
              quickPasteClip.text,
              quickPasteClip.kind
            );
            return (
              <div className="flex items-center flex-1 min-w-0 gap-1.5 overflow-hidden">
                <div
                  data-testid="quick-paste-chip"
                  className="inline-flex items-center rounded-lg shrink-0 max-w-full overflow-hidden border border-black/5 dark:border-white/10"
                  style={{
                    backgroundColor: tokens.primaryContainer,
                    color: tokens.onPrimaryContainer,
                  }}
                >
                  <button
                    type="button"
                    data-testid="quick-paste-apply"
                    onClick={() => {
                      emitFeedback('flick');
                      onAcceptQuickPaste(quickPasteClip);
                    }}
                    title={
                      quickPasteClip.kind === 'card'
                        ? 'Вставить скопированный номер карты'
                        : `Вставить: ${quickPasteClip.text}`
                    }
                    className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 min-h-[26px] text-[12px] font-semibold whitespace-nowrap transition-opacity hover:opacity-90 active:scale-[0.98]"
                    style={{ color: tokens.onPrimaryContainer }}
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[205px]">{chipLabel}</span>
                  </button>
                  {onDismissQuickPaste && (
                    <button
                      type="button"
                      data-testid="quick-paste-dismiss"
                      onClick={() => {
                        emitFeedback('tap');
                        onDismissQuickPaste();
                      }}
                      aria-label="Скрыть подсказку вставки"
                      title="Скрыть"
                      className="inline-flex items-center justify-center px-1.5 min-h-[26px] transition-colors hover:bg-black/10 dark:hover:bg-white/10 active:scale-90"
                      style={{ color: tokens.onPrimaryContainer }}
                    >
                      <X className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {!allowSuggestions && (
                  <span
                    data-testid="policy-strip-notice"
                    className="inline-flex items-center gap-1 text-[11px] truncate font-medium min-w-0"
                    style={{ color: tokens.primary }}
                  >
                    <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">OTP</span>
                  </span>
                )}
              </div>
            );
          }
          const showSelectionTranslateChip = Boolean(
            activeDrawer !== 'translate' &&
              t9Digits.length === 0 &&
              multitapCycleChars.length === 0 &&
              !glideActive &&
              glidePostCandidates.length <= 1 &&
              !pendingForgetWord &&
              shouldShowSelectionTranslateChip({
                selectedText,
                translatorEnabled: settings.translatorEnabled,
                fieldKind: inputPolicy?.fieldKind ?? 'standard',
              })
          );
          if (showSelectionTranslateChip) {
            return (
              <div className="flex items-center flex-1 min-w-0 gap-1.5 overflow-hidden">
                <button
                  type="button"
                  data-testid="selection-translate-chip"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    emitFeedback('flick');
                    setTranslateAutoRun(true);
                    setActiveDrawer('translate');
                  }}
                  title={`Перевести выделенный фрагмент: ${selectedText.trim()}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[26px] rounded-lg border border-black/5 dark:border-white/10 text-[12px] font-semibold whitespace-nowrap shrink-0 max-w-full transition-opacity hover:opacity-90 active:scale-[0.98]"
                  style={{
                    backgroundColor: tokens.primaryContainer,
                    color: tokens.onPrimaryContainer,
                  }}
                >
                  <Languages className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[235px]">
                    {formatSelectionTranslateChipLabel(selectedText)}
                  </span>
                </button>
              </div>
            );
          }
          return (
        <div className="flex items-center flex-1 min-w-0 divide-x divide-black/10 dark:divide-white/10 overflow-x-auto no-scrollbar">
          {pendingForgetWord && onForgetWord ? (
            <div
              data-testid="forget-word-bar"
              className="flex items-center justify-between gap-2 w-full px-1.5 min-w-0"
            >
              <div className="flex items-center gap-1.5 min-w-0 text-[12px]">
                <Ban
                  className="w-3.5 h-3.5 shrink-0 text-rose-500"
                  aria-hidden="true"
                />
                <span
                  className="truncate font-medium"
                  style={{ color: tokens.keyText }}
                >
                  Забыть «{pendingForgetWord.word}»?
                </span>
                {pendingForgetWord.isLearned && (
                  <span
                    className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 shrink-0"
                    style={{ color: tokens.keySubText }}
                  >
                    из словаря
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="forget-word-confirm"
                  onClick={() => {
                    emitFeedback('flick');
                    onForgetWord(pendingForgetWord.word);
                    setPendingForgetWord(null);
                  }}
                  className="px-2 py-1 min-h-[26px] rounded-md text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 transition-all whitespace-nowrap"
                >
                  Забыть
                </button>
                <button
                  type="button"
                  data-testid="forget-word-cancel"
                  onClick={() => {
                    emitFeedback('tap');
                    setPendingForgetWord(null);
                  }}
                  className="px-2 py-1 min-h-[26px] rounded-md text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all whitespace-nowrap"
                  style={{ color: tokens.keySubText }}
                >
                  Отмена
                </button>
              </div>
            </div>
          ) : settings.keyboardLayoutMode === 't9' &&
          layer !== 'symbols' &&
          t9InputMode === 'numpad' ? (
            <div
              data-testid="t9-numpad-quick-strip"
              className="flex items-center gap-1 px-1"
            >
              {T9_NUMPAD_QUICK_SYMBOLS.map((sym) => (
                <button
                  key={`num-sep-${sym === ' ' ? 'space' : sym}`}
                  type="button"
                  data-testid={`t9-num-sep-${sym === ' ' ? 'space' : sym}`}
                  onClick={() => {
                    emitFeedback('tap');
                    if (sym === ' ') {
                      onSpace();
                    } else {
                      onCharInput(sym);
                    }
                  }}
                  aria-label={sym === ' ' ? 'Пробел' : `Вставить ${sym}`}
                  className="px-2 py-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[12px] font-mono font-semibold shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
                  style={{
                    backgroundColor: tokens.actionKeyBg,
                    color: tokens.actionKeyText,
                  }}
                >
                  {sym === ' ' ? '␣' : sym}
                </button>
              ))}
            </div>
          ) : settings.keyboardLayoutMode === 't9' &&
          layer !== 'symbols' &&
          (inputPolicy?.fieldKind === 'email' || inputPolicy?.fieldKind === 'url') &&
          t9Digits.length === 0 &&
          multitapCycleChars.length === 0 ? (
            <div
              data-testid="t9-domain-quick-strip"
              className="flex items-center gap-1 px-1"
            >
              {(getContextualDotPopupChars(inputPolicy?.fieldKind, lang) ?? []).map(
                (domain) => (
                  <button
                    key={`t9-dom-${domain}`}
                    type="button"
                    data-testid={`t9-domain-${domain}`}
                    onClick={() => {
                      emitFeedback('tap');
                      const textToInsert = applyContextualDomainInsert(
                        draftText ?? '',
                        domain
                      );
                      onCharInput(textToInsert);
                    }}
                    className="px-2 py-1 min-h-[26px] flex items-center justify-center rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-95"
                    style={{
                      backgroundColor: tokens.actionKeyBg,
                      color: tokens.actionKeyText,
                    }}
                  >
                    {domain}
                  </button>
                )
              )}
            </div>
          ) : !allowSuggestions ? (
            <span
              data-testid="policy-strip-notice"
              className="px-2 inline-flex items-center gap-1.5 text-xs truncate font-medium"
              style={{ color: tokens.primary }}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {policyNotice ?? 'Подсказки и автокоррект отключены'}
              </span>
            </span>
          ) : glideActive && glideLiveCandidates.length > 0 ? (
            <div
              data-testid="glide-live-strip"
              className="flex items-center divide-x divide-black/10 dark:divide-white/10"
            >
              {glideLiveCandidates.map((word, idx) => (
                <span
                  key={`glide-live-${word}-${idx}`}
                  className="px-2.5 py-1 min-h-[28px] flex items-center whitespace-nowrap shrink-0 text-[12px]"
                  style={{
                    color: idx === 0 ? tokens.primary : tokens.keyText,
                    fontWeight: idx === 0 ? 700 : 500,
                  }}
                >
                  {word}
                </span>
              ))}
            </div>
          ) : glidePostCandidates.length > 1 ? (
            <div
              data-testid="glide-alt-strip"
              className="flex items-center divide-x divide-black/10 dark:divide-white/10"
            >
              {glidePostCandidates.map((word, idx) => (
                <button
                  key={`glide-alt-${word}-${idx}`}
                  type="button"
                  onClick={() => {
                    emitFeedback('flick');
                    if (idx > 0 && onGlideCommit) {
                      onGlideCommit(word, true);
                    }
                    setGlidePostCandidates([]);
                  }}
                  className="flex items-center justify-center px-2.5 py-1 min-h-[28px] whitespace-nowrap shrink-0 rounded-lg text-[12px] transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-95"
                  style={{
                    color: idx === 0 ? tokens.primary : tokens.keyText,
                    fontWeight: idx === 0 ? 700 : 500,
                  }}
                  title={idx === 0 ? 'Введённое слово' : 'Заменить на этот вариант'}
                >
                  {word}
                </button>
              ))}
            </div>
          ) : settings.keyboardLayoutMode === 't9' &&
            t9InputMode === 'multitap' &&
            multitapCycleChars.length > 0 ? (
            <div
              data-testid="multitap-cycle-strip"
              className="flex items-center gap-1 px-1"
            >
              {multitapCycleChars.map((ch, idx) => {
                const isActive = idx === multitapActiveIdx;
                return (
                  <button
                    key={`mt-${ch}-${idx}`}
                    type="button"
                    data-testid={`multitap-pill-${idx}`}
                    onClick={() => {
                      emitFeedback('flick');
                      onPickMultitapChar?.(idx);
                    }}
                    className="min-w-[24px] h-7 px-1.5 rounded-md text-[13px] flex items-center justify-center shrink-0 transition-transform active:scale-95"
                    style={{
                      backgroundColor: isActive ? tokens.primaryContainer : 'transparent',
                      color: isActive ? tokens.onPrimaryContainer : tokens.keyText,
                      fontWeight: isActive ? 700 : 500,
                    }}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          ) : settings.keyboardLayoutMode === 't9' && t9InputMode === 'multitap' ? (
            <span
              data-testid="multitap-idle-hint"
              className="px-2 text-xs truncate"
              style={{ color: tokens.keySubText }}
            >
              {lang === 'ru'
                ? 'АБВ: повтор перебирает · ► фиксация'
                : 'ABC: tap cycles · ► lock'}
            </span>
          ) : settings.predictionMode !== 'strip' &&
            settings.keyboardLayoutMode !== 't9' ? (
            <span
              className="px-2 text-xs truncate"
              style={{ color: tokens.keySubText }}
            >
              Свайп вверх по клавише → слово
            </span>
          ) : stripSuggestions.length === 0 ? (
            <span
              className="px-2 text-xs truncate"
              style={{ color: tokens.keySubText }}
            >
              {settings.predictionMode === 'strip'
                ? 'Начните ввод для подсказок'
                : 'Начните ввод или свайпните вверх по клавише'}
            </span>
          ) : (
            stripSuggestions.map((item, idx) => {
              const activeT9Slot =
                settings.keyboardLayoutMode === 't9' && t9Digits.length > 0
                  ? t9CycleIndex % stripSuggestions.length
                  : 0;
              const isSelectedT9 =
                settings.keyboardLayoutMode === 't9' &&
                t9Digits.length > 0 &&
                idx === activeT9Slot;
              const isAutocorrect =
                item.source === 'autocorrect' ||
                (autocorrectPreview &&
                  item.word.toLowerCase() === autocorrectPreview.toLowerCase());
              const isAi = item.source === 'ai';
              const isEmoji = item.source === 'emoji';
              const isRawT9Digits =
                settings.keyboardLayoutMode === 't9' &&
                t9Digits.length > 0 &&
                item.word === t9Digits;
              const canForget = Boolean(onForgetWord) && !isEmoji && !isRawT9Digits;
              const holdDelayMs = resolveLongPressDelayMs(settings.longPressDelayMs);
              return (
                <button
                  key={`${item.word}-${idx}`}
                  type="button"
                  data-testid={`prediction-chip-${idx}`}
                  onPointerDown={(e) => {
                    chipLongPressFiredRef.current = false;
                    if (!canForget) return;
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    clearChipHoldTimer();
                    chipHoldStartRef.current = { x: e.clientX, y: e.clientY };
                    chipHoldTimerRef.current = window.setTimeout(() => {
                      chipLongPressFiredRef.current = true;
                      chipHoldTimerRef.current = null;
                      chipHoldStartRef.current = null;
                      requestForgetWord(item.word, item.source);
                    }, holdDelayMs);
                  }}
                  onPointerMove={(e) => {
                    const start = chipHoldStartRef.current;
                    if (!start) return;
                    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) {
                      clearChipHoldTimer();
                    }
                  }}
                  onPointerUp={() => clearChipHoldTimer()}
                  onPointerCancel={() => clearChipHoldTimer()}
                  onPointerLeave={() => clearChipHoldTimer()}
                  onContextMenu={(e) => {
                    if (!canForget) return;
                    e.preventDefault();
                    clearChipHoldTimer();
                    chipLongPressFiredRef.current = true;
                    requestForgetWord(item.word, item.source);
                  }}
                  onClick={() => {
                    if (chipLongPressFiredRef.current) {
                      chipLongPressFiredRef.current = false;
                      return;
                    }
                    emitFeedback('flick');
                    if (isEmoji) {
                      onInsertText(`${item.word} `);
                    } else {
                      onAcceptPrediction(item.word, 'strip');
                    }
                  }}
                  className={`flex items-center justify-center gap-1 px-2 py-1 min-h-[28px] whitespace-nowrap shrink-0 rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 select-none ${
                    isEmoji ? 'text-[15px]' : 'text-[12px] font-medium'
                  }`}
                  style={{
                    backgroundColor: isSelectedT9 ? tokens.primaryContainer : 'transparent',
                    color: isSelectedT9
                      ? tokens.onPrimaryContainer
                      : isAutocorrect
                        ? tokens.primary
                        : tokens.keyText,
                    fontWeight: isSelectedT9 || isAutocorrect || idx === 0 ? 700 : 500,
                  }}
                  title={
                    isEmoji
                      ? 'Рекомендуемый эмодзи'
                      : `${
                          isAutocorrect
                            ? 'Автокоррекция (нажмите или поставьте пробел)'
                            : isAi
                              ? 'Контекстный прогноз ИИ'
                              : 'Локальный словарь / XT9'
                        } · удержание — забыть слово`
                  }
                >
                  {isAi && (
                    <Sparkles
                      className="w-3 h-3 shrink-0"
                      style={{ color: tokens.primary }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.word}</span>
                </button>
              );
            })
          )}
        </div>
          );
        })()}

        {!settings.showQuickModesBar && !(pendingForgetWord && onForgetWord) && (
        <button
          type="button"
          data-testid="strip-ai-fallback-btn"
          onClick={() => {
            emitFeedback('tap');
            onAiRewrite();
          }}
          disabled={!canRewrite || rewriting || !effectiveAiEnabled}
          aria-label="Улучшить текст с помощью ИИ"
          title={
            !aiEnabled
              ? 'ИИ отключён в настройках'
              : !(inputPolicy?.allowAi ?? true)
                ? 'ИИ отключён для этого поля ввода'
                : 'ИИ-корректура и полировка тона'
          }
          className="flex items-center gap-1 px-2 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 disabled:opacity-40"
          style={{
            backgroundColor: tokens.primaryContainer,
            color: tokens.onPrimaryContainer,
          }}
        >
          <Wand2 className="w-3 h-3" aria-hidden="true" />
          <span>{rewriting ? 'ИИ...' : 'ИИ-правка'}</span>
        </button>
        )}
        {settings.keyboardLayoutMode === 't9' && (
          <button
            type="button"
            data-testid="t9-cursor-right"
            onClick={() => {
              emitFeedback('tap');
              if (onMultitapCommit?.()) {
                return;
              }
              onCursorMove(1);
            }}
            aria-label="Курсор вправо"
            className="w-6 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
            style={{
              backgroundColor: tokens.actionKeyBg,
              color: tokens.actionKeyText,
            }}
          >
            <span className="text-[10px] leading-none">►</span>
          </button>
        )}
      </div>
        );
      })()}

      {/* Locked-height body container so toolbar drawers & extension panels never shift keyboard height */}
      <div
        data-testid="keyboard-body-locked"
        className="relative"
        style={{ height: `${bodyHeightPx}px` }}
      >
      {activeDrawer === 'emoji' ? (
        <EmojiDrawer
          tokens={tokens}
          keyboardHeight={keyboardHeight}
          onInsertText={(emoji) => {
            emitFeedback('tap');
            onInsertText(emoji);
          }}
          onBackspace={() => {
            emitFeedback('delete');
            onBackspace();
          }}
          onClose={() => setActiveDrawer('none')}
        />
      ) : activeDrawer === 'voice' ? (
        <VoiceDrawer
          lang={lang}
          tokens={tokens}
          listening={listening}
          processingAi={voiceProcessing}
          voiceSupported={voiceSupported}
          audioCaptureSupported={audioCaptureSupported}
          voiceMode={voiceMode}
          onSelectVoiceMode={(mode) => {
            if (listening) stopVoiceSession();
            setVoiceStatus(null);
            setVoiceMode(mode);
          }}
          voiceTranscript={voiceTranscript}
          voiceStatus={voiceStatus}
          rmsLevel={voiceRmsLevel}
          aiVoiceAllowed={effectiveAiEnabled}
          canUndoVoice={canUndoVoice}
          onUndoVoice={() => {
            emitFeedback('delete');
            onUndoVoice?.();
          }}
          onDeleteWord={() => {
            emitFeedback('delete');
            onDeleteWord();
          }}
          onToggleListen={toggleVoiceRecognition}
          onInsertSample={(phrase) => {
            emitFeedback('flick');
            onVoiceDictated(phrase, { skipAiRefine: true });
          }}
          onClose={() => {
            stopVoiceSession();
            setActiveDrawer('none');
          }}
        />
      ) : activeDrawer === 'editor' ? (
        <EditorDrawer
          tokens={tokens}
          onCursorMove={(d, extend) => {
            emitFeedback('tap');
            onCursorMove(d, extend);
          }}
          onCursorLineMove={(dir, extend) => {
            emitFeedback('tap');
            onCursorLineMove(dir, extend);
          }}
          onCursorEdge={(edge, extend) => {
            emitFeedback('tap');
            onCursorEdge(edge, extend);
          }}
          onSelectAll={() => {
            emitFeedback('tap');
            onSelectAll();
          }}
          onCopy={() => {
            emitFeedback('flick');
            onCopy();
          }}
          onCut={() => {
            emitFeedback('delete');
            onCut();
          }}
          onPasteLatest={() => {
            emitFeedback('flick');
            const latest = clipboardItems[0];
            if (latest) {
              const textToInsert = latest.pinned
                ? expandClipboardTemplate(latest.text, new Date(), lang)
                : latest.text;
              onInsertText(textToInsert);
            }
          }}
          onDeleteWord={() => {
            emitFeedback('delete');
            onDeleteWord();
          }}
          onClose={() => setActiveDrawer('none')}
        />
      ) : activeDrawer === 'clipboard' ? (
        <ClipboardDrawer
          tokens={tokens}
          items={clipboardItems}
          onPasteItem={(clip) => {
            emitFeedback('flick');
            const entry = clipboardItems.find((item) => item.text === clip);
            const textToInsert = entry?.pinned
              ? expandClipboardTemplate(clip, new Date(), lang)
              : clip;
            onInsertText(textToInsert);
            setActiveDrawer('none');
          }}
          onTogglePinItem={onTogglePinClipboardItem}
          onAddPinnedTemplate={onAddClipboardTemplate}
          onRemoveItem={onRemoveClipboardItem}
          onClearAll={onClearClipboard}
          onReadSystemClipboard={onReadSystemClipboard}
          onClose={() => setActiveDrawer('none')}
        />
      ) : activeDrawer === 'translate' && settings.translatorEnabled ? (
        <TranslateDrawer
          tokens={tokens}
          initialText={draftText ?? ''}
          selectedText={selectedText}
          autoTranslate={translateAutoRun}
          translatorConfig={settings}
          aiAllowed={effectiveAiEnabled}
          aiModel={settings.aiModel}
          aiAutoFallback={settings.aiAutoFallback}
          onInsertText={(translated) => {
            emitFeedback('flick');
            onInsertText(translated);
          }}
          onReplaceSelection={
            onReplaceSelection
              ? (translated) => {
                  emitFeedback('flick');
                  onReplaceSelection(translated);
                }
              : undefined
          }
          onReplaceText={
            onReplaceDraft
              ? (translated) => {
                  emitFeedback('flick');
                  onReplaceDraft(translated);
                }
              : undefined
          }
          onClose={() => {
            setTranslateAutoRun(false);
            setActiveDrawer('none');
          }}
        />
      ) : activeDrawer === 'settings' ? (
        <QuickSettingsDrawer
          tokens={tokens}
          physicalEmulation={physicalEmulation}
          soundEnabled={soundEnabled}
          aiEnabled={aiEnabled}
          xt9Enabled={settings.xt9Enabled}
          keyboardLayoutMode={settings.keyboardLayoutMode}
          numberRowEnabled={settings.numberRowEnabled}
          oneHandedMode={settings.oneHandedMode}
          landscapeCompactMode={settings.landscapeCompactMode}
          splitLayoutMode={settings.splitLayoutMode}
          swipeSensitivity={settings.swipeSensitivity}
          langSwitchMode={langSwitchMode}
          keyboardHeight={keyboardHeight}
          onChangeKeyboardHeight={onChangeKeyboardHeight}
          onTogglePhysical={onTogglePhysical}
          onToggleSound={onToggleSound}
          onToggleAi={onToggleAi}
          onToggleXt9={() => onUpdateSetting('xt9Enabled', !settings.xt9Enabled)}
          onSelectLayoutMode={(mode) => onUpdateSetting('keyboardLayoutMode', mode)}
          onToggleNumberRow={() =>
            onUpdateSetting('numberRowEnabled', !settings.numberRowEnabled)
          }
          onSelectOneHandedMode={(mode) => {
            onUpdateSetting('oneHandedMode', mode);
            if (mode !== 'off' && settings.splitLayoutMode === 'on') {
              onUpdateSetting('splitLayoutMode', 'off');
            }
          }}
          onSelectLandscapeCompactMode={(mode) =>
            onUpdateSetting('landscapeCompactMode', mode)
          }
          onSelectSplitLayoutMode={(mode) => {
            onUpdateSetting('splitLayoutMode', mode);
            if (mode === 'on' && settings.oneHandedMode !== 'off') {
              onUpdateSetting('oneHandedMode', 'off');
            }
          }}
          onSelectSwipeSensitivity={(sens) =>
            onUpdateSetting('swipeSensitivity', sens)
          }
          onSelectLangSwitchMode={onSelectLangSwitchMode}
          onClose={() => setActiveDrawer('none')}
        />
      ) : (
        <div className="h-full flex flex-col">
          {hasSubBarSlot && (
            <div
              className="mx-1 shrink-0 flex items-center justify-between gap-1.5"
              style={{ height: `${metrics.subBarHeightPx}px` }}
            >
              <div className="flex-1 min-w-0 flex items-center">
                {gestureBadge ? (
                  <div
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-md transition-opacity truncate"
                    style={{
                      backgroundColor: tokens.primaryContainer,
                      color: tokens.onPrimaryContainer,
                    }}
                  >
                    {gestureBadge}
                  </div>
                ) : settings.keyboardLayoutMode === 't9' && t9InputMode === 'multitap' ? (
                  <div
                    data-testid="t9-digits-indicator"
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-md truncate"
                    style={{
                      backgroundColor: tokens.primaryContainer,
                      color: tokens.onPrimaryContainer,
                    }}
                  >
                    {lang === 'ru' ? 'АБВ (Multitap)' : 'ABC (Multitap)'}
                    {multitapCycleChars.length > 0
                      ? ` · ${multitapCycleChars[multitapActiveIdx] ?? ''}`
                      : ''}
                  </div>
                ) : settings.keyboardLayoutMode === 't9' && t9Digits.length > 0 ? (
                  <div
                    data-testid="t9-digits-indicator"
                    className="text-[11px] font-semibold font-mono tabular-nums px-2 py-0.5 rounded-md truncate"
                    style={{
                      backgroundColor: tokens.primaryContainer,
                      color: tokens.onPrimaryContainer,
                    }}
                  >
                    T9: {t9Digits}
                  </div>
                ) : effectiveAiEnabled && aiError ? (
                  <div className="text-[10px] truncate text-amber-700 dark:text-amber-300">
                    {aiError}
                  </div>
                ) : effectiveAiEnabled && quickReplies.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {quickReplies.map((reply, idx) => (
                      <button
                        key={`${reply}-${idx}`}
                        type="button"
                        onClick={() => {
                          emitFeedback('flick');
                          onAcceptPrediction(reply, 'quick-reply');
                        }}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-transform active:scale-95 border"
                        style={{
                          borderColor: tokens.keyBorder,
                          backgroundColor: tokens.keyBg,
                          color: tokens.keyText,
                        }}
                      >
                        <Sparkles
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ color: tokens.primary }}
                          aria-hidden="true"
                        />
                        <span>{reply}</span>
                      </button>
                    ))}
                  </div>
                ) : settings.keyboardLayoutMode === 't9' && t9InputMode === 'numpad' ? (
                  <span
                    className="text-[10px] truncate"
                    style={{ color: tokens.keySubText }}
                  >
                    123 (NumPad) · удержание = знак
                  </span>
                ) : effectiveAiEnabled && aiLoading ? (
                  <span
                    className="text-[10px] font-medium"
                    style={{ color: tokens.keySubText }}
                  >
                    ИИ подбирает…
                  </span>
                ) : allowSuggestions && policyNotice ? (
                  <span
                    data-testid="policy-subbar-notice"
                    className="inline-flex items-center gap-1 text-[10px] font-medium truncate"
                    style={{ color: tokens.primary }}
                  >
                    <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{policyNotice}</span>
                  </span>
                ) : settings.keyboardLayoutMode === 't9' ? (
                  <span
                    className="text-[10px] truncate"
                    style={{ color: tokens.keySubText }}
                  >
                    {layer === 'symbols'
                      ? 'XT9 Символы · 1/2 ↔ 2/2 · удержание = ещё'
                      : t9InputMode === 'numpad'
                        ? '123 (NumPad) · удержание = знак'
                        : t9InputMode === 'multitap'
                          ? lang === 'ru'
                            ? 'АБВ (Multitap) · удержание = цифра'
                            : 'ABC (Multitap) · hold = digit'
                          : 'XT9 3×4 · * выбор · 0 пробел'}
                  </span>
                ) : layer === 'symbols' ? (
                  <span
                    className="text-[10px] truncate"
                    style={{ color: tokens.keySubText }}
                  >
                    Символы · стр. {symbolsPage + 1}/2 · удержание = ещё
                  </span>
                ) : (
                  <span
                    className="text-[10px] truncate"
                    style={{ color: tokens.keySubText }}
                  >
                    {settings.predictionMode === 'strip'
                      ? 'Свайп вправо → 123 · Фразы'
                      : 'Свайп вправо → 123 · Свайп вверх → слово'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="subbar-t9-toggle"
                  onClick={() => {
                    emitFeedback('tap');
                    setLayer('alpha');
                    setExtensionPanel('keys');
                    onUpdateSetting(
                      'keyboardLayoutMode',
                      settings.keyboardLayoutMode === 't9' ? 'qwerty' : 't9'
                    );
                  }}
                  aria-pressed={settings.keyboardLayoutMode === 't9'}
                  title="Переключить QWERTY / T9 (3×4)"
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors"
                  style={{
                    backgroundColor:
                      settings.keyboardLayoutMode === 't9'
                        ? tokens.primaryContainer
                        : 'transparent',
                    color:
                      settings.keyboardLayoutMode === 't9'
                        ? tokens.onPrimaryContainer
                        : tokens.keySubText,
                  }}
                >
                  {settings.keyboardLayoutMode === 't9' ? 'T9 3×4' : 'T9'}
                </button>
                {(settings.keyboardLayoutMode === 't9' || settings.swipeExtensionsEnabled) && (
                  <button
                    type="button"
                    data-testid="subbar-123-toggle"
                    onClick={() => {
                      emitFeedback('tap');
                      if (settings.keyboardLayoutMode === 't9') {
                        setLayer('alpha');
                        setExtensionPanel('keys');
                        onSelectT9InputMode?.(t9InputMode === 'numpad' ? 't9' : 'numpad');
                      } else {
                        setExtensionPanel((p) => (p === 'numpad' ? 'keys' : 'numpad'));
                      }
                    }}
                    aria-pressed={
                      settings.keyboardLayoutMode === 't9'
                        ? t9InputMode === 'numpad' && extensionPanel === 'keys'
                        : extensionPanel === 'numpad'
                    }
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors"
                    style={{
                      backgroundColor: (
                        settings.keyboardLayoutMode === 't9'
                          ? t9InputMode === 'numpad' && extensionPanel === 'keys'
                          : extensionPanel === 'numpad'
                      )
                        ? tokens.primaryContainer
                        : 'transparent',
                      color: (
                        settings.keyboardLayoutMode === 't9'
                          ? t9InputMode === 'numpad' && extensionPanel === 'keys'
                          : extensionPanel === 'numpad'
                      )
                        ? tokens.onPrimaryContainer
                        : tokens.keySubText,
                    }}
                  >
                    123
                  </button>
                )}
                {settings.swipeExtensionsEnabled && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        emitFeedback('tap');
                        setExtensionPanel((p) => (p === 'phrases' ? 'keys' : 'phrases'));
                      }}
                      aria-pressed={extensionPanel === 'phrases'}
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors"
                      style={{
                        backgroundColor:
                          extensionPanel === 'phrases'
                            ? tokens.primaryContainer
                            : 'transparent',
                        color:
                          extensionPanel === 'phrases'
                            ? tokens.onPrimaryContainer
                            : tokens.keySubText,
                      }}
                    >
                      Фразы
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {settings.swipeExtensionsEnabled && extensionPanel === 'numpad' ? (
            <div
              className="flex-1 min-h-0"
              onPointerDown={(e) => {
                panelSwipeStartXRef.current = e.clientX;
              }}
              onPointerUp={(e) => {
                if (panelSwipeStartXRef.current !== null) {
                  const dx = e.clientX - panelSwipeStartXRef.current;
                  panelSwipeStartXRef.current = null;
                  if (dx <= -Math.round(gestureThresholds.extensionSwipeThresholdPx * 0.85)) {
                    emitFeedback('flick');
                    setExtensionPanel('keys');
                  }
                }
              }}
            >
              <NumpadPanel
                tokens={tokens}
                physicalEmulation={physicalEmulation}
                darkMode={darkMode}
                keyHeightPx={metrics.keyHeightPx}
                onCharInput={(ch) => {
                  emitFeedback('tap');
                  onInsertText(ch);
                }}
                onBackspace={() => {
                  emitFeedback('delete');
                  onBackspace();
                }}
                onEnter={() => {
                  emitFeedback('enter');
                  onEnter();
                }}
                enterAction={enterAction}
                onReturnToKeys={() => setExtensionPanel('keys')}
              />
            </div>
          ) : settings.swipeExtensionsEnabled && extensionPanel === 'phrases' ? (
            <div
              className="flex-1 min-h-0"
              onPointerDown={(e) => {
                panelSwipeStartXRef.current = e.clientX;
              }}
              onPointerUp={(e) => {
                if (panelSwipeStartXRef.current !== null) {
                  const dx = e.clientX - panelSwipeStartXRef.current;
                  panelSwipeStartXRef.current = null;
                  if (dx >= Math.round(gestureThresholds.extensionSwipeThresholdPx * 0.85)) {
                    emitFeedback('flick');
                    setExtensionPanel('keys');
                  }
                }
              }}
            >
              <QuickPhrasesPanel
                tokens={tokens}
                lang={lang}
                phrases={quickPhrases}
                onInsertPhrase={(phrase) => {
                  emitFeedback('flick');
                  onInsertText(`${phrase} `);
                  setExtensionPanel('keys');
                }}
                onAddPhrase={onAddQuickPhrase}
                onRemovePhrase={onRemoveQuickPhrase}
                onReturnToKeys={() => setExtensionPanel('keys')}
              />
            </div>
          ) : settings.keyboardLayoutMode === 't9' ? (
            <div
              className={`flex-1 min-h-0 flex ${
                formFactor.compactLandscape ? 'mx-auto w-full max-w-[540px]' : 'w-full'
              }`}
            >
            <T9KeypadGrid
              lang={lang}
              langSwitchMode={langSwitchMode}
              shiftMode={shiftMode}
              enterAction={enterAction}
              enterAccent={enterMeta.isActionAccent}
              physicalEmulation={physicalEmulation}
              darkMode={darkMode}
              keyMagnification={settings.keyMagnification}
              swipeSensitivity={settings.swipeSensitivity}
              longPressDelayMs={settings.longPressDelayMs}
              t9Digits={t9Digits}
              t9InputMode={t9InputMode}
              keyTypography={keyTypography}
              tokens={tokens}
              fretHeightPx={metrics.fretHeightPx}
              allowSuggestions={allowSuggestions}
              isSymbols={layer === 'symbols'}
              activeDrawer={activeDrawer}
              onDigitPress={(d) => onT9DigitPress?.(d)}
              onLongDigit={(ch) => onT9LongDigit?.(ch)}
              onChar={onCharInput}
              onPunctuationTap={() => onT9Punctuation?.()}
              onCycleCandidate={() => onT9CycleCandidate?.()}
              onToggleT9InputMode={onToggleT9InputMode}
              onToggleLang={onToggleLang}
              onSpace={onSpace}
              onBackspace={onBackspace}
              onDeleteWord={onDeleteWord}
              onChangeShiftMode={onChangeShiftMode}
              onShiftSelection={onShiftSelection}
              onOpenSymbols={() => {
                onT9Commit?.();
                setLayer('symbols');
              }}
              onCloseSymbols={() => setLayer('alpha')}
              onOpenSettings={() => toggleDrawer('settings')}
              onOpenEditor={() => toggleDrawer('editor')}
              onOpenClipboard={() => toggleDrawer('clipboard')}
              onOpenEmoji={() => toggleDrawer('emoji')}
              onLearnT9Word={() => {
                const candidate =
                  stripSuggestions[
                    stripSuggestions.length > 0 ? t9CycleIndex % stripSuggestions.length : 0
                  ]?.word;
                if (candidate && onLearnSpaceWord) {
                  onLearnSpaceWord(candidate);
                }
                onT9Commit?.();
              }}
              onEnter={onEnter}
              onCursorMove={onCursorMove}
              emitFeedback={emitFeedback}
            />
            </div>
          ) : (
            /* Keyboard Rows + Iconic BlackBerry Horizontal Fret Bars (Unified or Split) */
            <div
              ref={keysContainerRef}
              className="flex-1 min-h-0 flex flex-col relative"
              style={{
                gap: `${metrics.rowGapPx}px`,
                paddingTop: `${metrics.rowsTopPadPx}px`,
              }}
            >
        {formFactor.splitActive && effectiveSplitGapPx >= 28 && (
          <div
            aria-hidden={false}
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 z-[25] flex items-center justify-center"
            style={{ width: `${effectiveSplitGapPx}px` }}
          >
            <button
              type="button"
              data-testid="split-merge-btn"
              aria-label="Объединить клавиатуру"
              title="Вернуть обычную раскладку"
              onClick={() => {
                emitFeedback('tap');
                onUpdateSetting('splitLayoutMode', 'off');
              }}
              className="pointer-events-auto rounded-xl border flex items-center justify-center transition-transform active:scale-90 opacity-80 hover:opacity-100"
              style={{
                width: `${Math.min(30, effectiveSplitGapPx - 6)}px`,
                height: `${Math.min(44, Math.max(28, metrics.keyHeightPx + 6))}px`,
                backgroundColor: tokens.stripBg,
                borderColor: tokens.keyBorder,
                color: tokens.keySubText,
              }}
            >
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        {rows.map((row, rowIdx) => {
          const rowGapAbovePx =
            rowIdx === 0
              ? metrics.rowsTopPadPx
              : physicalEmulation
                ? metrics.rowTopPadPx + metrics.fretHeightPx + metrics.rowGapPx * 2
                : metrics.rowTopPadPx + metrics.rowGapPx;
          const renderKeyCell = (key: KeyDef, rowLen: number, suppressSpaceLearn = false) => {
                const flickTarget =
                  layer === 'alpha' &&
                  settings.predictionMode !== 'strip' &&
                  key.type === 'char'
                    ? flickMap[key.id]
                    : undefined;
                const isPressed =
                  activeKeyId === key.id ||
                  pressedKeyFlash?.toLowerCase() === key.id.toLowerCase();
                const isAltPopupOpen = altPopup?.keyId === key.id;
                const isPopupVisible =
                  settings.keyMagnification &&
                  popupKeyId === key.id &&
                  key.type === 'char' &&
                  !isAltPopupOpen;
                const isAction =
                  key.type === 'shift' ||
                  key.type === 'backspace' ||
                  key.type === 'layer' ||
                  key.type === 'sym-page' ||
                  key.type === 'globe';
                const isEnter = key.type === 'enter';
                const isShiftOnce = key.type === 'shift' && shiftMode === 'once';
                const isShiftCaps = key.type === 'shift' && shiftMode === 'caps';
                const isFlickPrimed = flickHighlightKey === key.id;

                let bg = tokens.keyBg;
                let fg = tokens.keyText;
                if (isEnter) {
                  bg = enterMeta.isActionAccent ? tokens.primary : tokens.primaryContainer;
                  fg = enterMeta.isActionAccent ? tokens.onPrimary : tokens.onPrimaryContainer;
                } else if (isShiftCaps) {
                  bg = tokens.primary;
                  fg = tokens.onPrimary;
                } else if (isShiftOnce) {
                  bg = tokens.primaryContainer;
                  fg = tokens.onPrimaryContainer;
                } else if (isAction) {
                  bg = tokens.actionKeyBg;
                  fg = tokens.actionKeyText;
                }

                const weight = key.widthWeight ?? 1;

                return (
                  <div
                    key={key.id}
                    className="relative flex flex-col items-stretch"
                    style={{ flex: `${weight} 1 0%` }}
                  >
                    {/* Long-Press Alternative Characters / Contextual Domains Popup Menu */}
                    {isAltPopupOpen && altPopup && (
                      <div
                        ref={altPopupElRef}
                        data-testid="alt-chars-popup"
                        data-contextual={altPopup.isContextualDomain ? 'true' : undefined}
                        role="listbox"
                        aria-label={
                          altPopup.isContextualDomain
                            ? 'Быстрые домены и почтовые сервисы'
                            : `Альтернативные символы для ${key.label}`
                        }
                        className={`pointer-events-none absolute z-40 rounded-2xl border shadow-xl p-1 flex ${
                          altPopup.isMultiChar
                            ? 'bottom-[calc(100%+6px)] flex-wrap gap-1 w-[268px] sm:w-[310px]'
                            : '-top-[48px] items-center gap-0.5'
                        } ${
                          altPopup.align === 'left'
                            ? altPopup.isMultiChar
                              ? 'left-0 justify-start'
                              : 'left-0'
                            : altPopup.align === 'right'
                              ? altPopup.isMultiChar
                                ? 'right-0 justify-end'
                                : 'right-0'
                              : altPopup.isMultiChar
                                ? 'left-1/2 -translate-x-1/2 justify-center'
                                : 'left-1/2 -translate-x-1/2'
                        }`}
                        style={{
                          backgroundColor: tokens.stripBg,
                          borderColor: tokens.primary,
                        }}
                      >
                        {altPopup.chars.map((ch, idx) => {
                          const selected = idx === altPopup.selectedIndex;
                          return (
                            <span
                              key={`${ch}-${idx}`}
                              data-testid="alt-char-option"
                              data-char={ch}
                              data-selected={selected ? 'true' : 'false'}
                              className={`rounded-xl flex items-center justify-center font-semibold leading-none transition-transform duration-75 ${
                                altPopup.isMultiChar
                                  ? 'px-2 h-7 whitespace-nowrap'
                                  : 'w-8 h-9'
                              } ${selected ? 'scale-105 shadow-sm' : ''}`}
                              style={{
                                fontSize: altPopup.isMultiChar
                                  ? '11px'
                                  : `${metrics.letterFontPx + 2}px`,
                                backgroundColor: selected
                                  ? tokens.primary
                                  : tokens.keyBg,
                                color: selected ? tokens.onPrimary : tokens.keyText,
                              }}
                            >
                              {ch}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Key Magnification Preview Popup */}
                    {isPopupVisible && (
                      <div
                        data-testid="key-magnification-popup"
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-[42px] left-1/2 -translate-x-1/2 z-30 w-10 h-10 rounded-xl border shadow-md flex items-center justify-center font-bold"
                        style={{
                          backgroundColor: tokens.primaryContainer,
                          color: tokens.onPrimaryContainer,
                          borderColor: tokens.primary,
                          fontSize: `${metrics.letterFontPx + 6}px`,
                        }}
                      >
                        {key.label}
                      </div>
                    )}

                    {/* Iconic BlackBerry Floating Flick-Up Prediction Word (Swipe-only, non-interactive overlay) */}
                    {flickTarget && !isPopupVisible && !isAltPopupOpen && (() => {
                      const chip = resolveFlickChipMetrics(settings, metrics.flickFontPx);
                      const chipAccent = isFlickPrimed ? tokens.primary : tokens.flickBg;
                      return (
                        <div
                          data-testid="flick-prediction-chip"
                          aria-hidden="true"
                          className={`pointer-events-none select-none absolute left-1/2 z-20 flex items-center justify-center rounded-[6px] font-semibold leading-none whitespace-nowrap text-center transition-transform duration-150 ${
                            chip.widthPx ? 'px-[4px] overflow-hidden' : 'px-[8px]'
                          } ${chip.heightPx ? 'py-0' : 'py-[2px]'} ${
                            chip.outlined ? 'shadow-none border-[1.5px]' : 'shadow'
                          }`}
                          style={{
                            top: `${-(rowGapAbovePx / 2)}px`,
                            fontSize: `${chip.fontSizePx}px`,
                            width: chip.widthPx ? `${chip.widthPx}px` : undefined,
                            height: chip.heightPx ? `${chip.heightPx}px` : undefined,
                            backgroundColor: chip.outlined
                              ? 'transparent'
                              : chipAccent,
                            borderColor: chip.outlined ? chipAccent : undefined,
                            color: chip.outlined
                              ? chipAccent
                              : isFlickPrimed
                                ? tokens.onPrimary
                                : tokens.flickText,
                            transform: isFlickPrimed
                              ? 'translate(-50%, calc(-50% - 4px)) scale(1.12)'
                              : 'translate(-50%, -50%)',
                          }}
                        >
                          <span className={chip.widthPx ? 'truncate max-w-full' : undefined}>
                            {flickTarget.word}
                          </span>
                        </div>
                      );
                    })()}

                    {/* BlackBerry Floating Spacebar Swipe-Up Add-to-Dictionary Word (Swipe-only, non-interactive overlay) */}
                    {key.type === 'space' &&
                      settings.predictionMode !== 'strip' &&
                      !suppressSpaceLearn &&
                      spaceLearnWord &&
                      !spaceScrubbing &&
                      !spaceLangPrimed && (() => {
                        const chip = resolveFlickChipMetrics(settings, metrics.flickFontPx);
                        const chipAccent = spaceUpPrimed ? tokens.primary : tokens.flickBg;
                        return (
                          <div
                            data-testid="space-learn-chip"
                            aria-hidden="true"
                            className={`pointer-events-none select-none absolute left-1/2 z-20 flex items-center justify-center rounded-[6px] font-semibold leading-none whitespace-nowrap text-center transition-transform duration-150 ${
                              chip.widthPx ? 'px-[4px] overflow-hidden' : 'px-[9px]'
                            } ${chip.heightPx ? 'py-0' : 'py-[2px]'} ${
                              chip.outlined ? 'shadow-none border-[1.5px]' : 'shadow'
                            }`}
                            style={{
                              top: `${-(rowGapAbovePx / 2)}px`,
                              fontSize: `${chip.fontSizePx}px`,
                              width: chip.widthPx ? `${chip.widthPx}px` : undefined,
                              height: chip.heightPx ? `${chip.heightPx}px` : undefined,
                              backgroundColor: chip.outlined
                                ? 'transparent'
                                : chipAccent,
                              borderColor: chip.outlined ? chipAccent : undefined,
                              color: chip.outlined
                                ? chipAccent
                                : spaceUpPrimed
                                  ? tokens.onPrimary
                                  : tokens.flickText,
                              transform: spaceUpPrimed
                                ? 'translate(-50%, calc(-50% - 4px)) scale(1.12)'
                                : 'translate(-50%, -50%)',
                            }}
                          >
                            <span className={chip.widthPx ? 'truncate max-w-full' : undefined}>
                              {spaceAutocorrectWord
                                ? spaceLearnWord
                                : `+ ${spaceLearnWord}`}
                            </span>
                          </div>
                        );
                      })()}

                    {/* Physical / Material You Keycap */}
                    <button
                      type="button"
                      onPointerDown={(e) => handlePointerDown(e, key, rowLen)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerCancel}
                      aria-label={
                        key.type === 'backspace'
                          ? 'Удалить символ (удержание — быстрое удаление, свайп влево — слово)'
                          : key.type === 'space'
                            ? 'Пробел и трекпад курсора'
                            : key.type === 'enter'
                              ? enterMeta.ariaLabel
                              : key.type === 'shift'
                                ? shiftMode === 'caps'
                                  ? 'Регистр: CAPS LOCK (нажмите для выключения)'
                                  : shiftMode === 'once'
                                    ? 'Регистр: заглавная буква (2× или удержание для Caps Lock)'
                                    : 'Регистр: строчные (нажмите для заглавной, 2× для Caps Lock)'
                                : key.type === 'globe'
                                  ? 'Сменить язык RU/EN'
                                  : key.type === 'sym-page'
                                    ? `Страница символов ${symbolsPage + 1} из 2`
                                    : `Клавиша ${key.label}`
                      }
                      title={
                        key.type === 'enter'
                          ? enterMeta.ariaLabel
                          : key.type === 'shift'
                            ? '1×: строчные / Заглавная · 2× или удержание: CAPS LOCK'
                            : key.type === 'sym-page'
                              ? `Переключить страницу символов (${symbolsPage + 1}/2)`
                              : undefined
                      }
                      data-key-id={key.id}
                      data-glide-char={
                        layer === 'alpha' &&
                        key.type === 'char' &&
                        key.label.length === 1 &&
                        settings.keyboardLayoutMode !== 't9'
                          ? key.label.toLowerCase()
                          : undefined
                      }
                      data-testid={key.type === 'sym-page' ? 'sym-page-toggle' : undefined}
                      data-sym-page={key.type === 'sym-page' ? String(symbolsPage + 1) : undefined}
                      data-number-row={key.isNumberRow ? 'true' : undefined}
                      data-enter-action={key.type === 'enter' ? enterAction : undefined}
                      data-shift-mode={key.type === 'shift' ? shiftMode : undefined}
                      className={`relative w-full flex items-center justify-center transition-all duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 ${
                        physicalEmulation
                          ? 'rounded-[10px] border'
                          : 'rounded-2xl border border-transparent'
                      }`}
                      style={{
                        height: `${key.isNumberRow ? metrics.numberRowHeightPx : metrics.keyHeightPx}px`,
                        backgroundColor: bg,
                        color: fg,
                        borderColor: physicalEmulation
                          ? tokens.keyBorder
                          : 'transparent',
                        boxShadow: physicalEmulation
                          ? isPressed
                            ? `inset 0 2px 4px rgba(0,0,0,0.22)`
                            : `0 3px 0 ${tokens.keyShadow}, inset 0 1px 0 rgba(255,255,255,${darkMode ? '0.09' : '0.8'})`
                          : isPressed
                            ? 'inset 0 1px 2px rgba(0,0,0,0.12)'
                            : '0 1px 2px rgba(0,0,0,0.06)',
                        transform: isPressed
                          ? 'translateY(2px) scale(0.97)'
                          : 'translateY(0) scale(1)',
                      }}
                    >
                      {key.type === 'char' &&
                      key.label === '.' &&
                      (inputPolicy?.fieldKind === 'email' ||
                        inputPolicy?.fieldKind === 'url') ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-[2px] right-[3px] font-bold leading-none pointer-events-none"
                          style={{
                            color: tokens.primary,
                            fontSize: '7.5px',
                          }}
                        >
                          {inputPolicy.fieldKind === 'email'
                            ? '@'
                            : lang === 'ru'
                              ? '.ru'
                              : '.com'}
                        </span>
                      ) : key.altChar && layer === 'alpha' && keyTypography.showQwertyAltLabels ? (
                        <span
                          className="absolute top-[2px] right-[4px] font-medium leading-none pointer-events-none"
                          style={{
                            color: tokens.keySubText,
                            fontSize: `${scaleKeyFont(
                              metrics.altFontPx,
                              keyTypography.subLabelScale,
                              6.5,
                              13.5
                            )}px`,
                          }}
                        >
                          {key.altChar}
                        </span>
                      ) : (
                        key.type === 'char' &&
                        ((key.popupChars && key.popupChars.length > 0) ||
                          (Boolean(key.altChar) && layer === 'alpha' && !keyTypography.showQwertyAltLabels)) && (
                          <span
                            aria-hidden="true"
                            className="absolute top-[4px] right-[5px] w-[3px] h-[3px] rounded-full opacity-55 pointer-events-none"
                            style={{ backgroundColor: tokens.keySubText }}
                          />
                        )
                      )}

                      {key.type === 'backspace' ? (
                        <Delete
                          style={{
                            width: `${metrics.iconSizePx}px`,
                            height: `${metrics.iconSizePx}px`,
                          }}
                          aria-hidden="true"
                        />
                      ) : key.type === 'enter' ? (
                        enterAction === 'search' ? (
                          <Search
                            style={{
                              width: `${metrics.iconSizePx}px`,
                              height: `${metrics.iconSizePx}px`,
                            }}
                            aria-hidden="true"
                          />
                        ) : enterAction === 'send' ? (
                          <Send
                            style={{
                              width: `${Math.round(metrics.iconSizePx * 0.92)}px`,
                              height: `${Math.round(metrics.iconSizePx * 0.92)}px`,
                            }}
                            aria-hidden="true"
                          />
                        ) : enterAction === 'go' ? (
                          <ArrowRight
                            style={{
                              width: `${metrics.iconSizePx}px`,
                              height: `${metrics.iconSizePx}px`,
                            }}
                            aria-hidden="true"
                          />
                        ) : enterAction === 'next' ? (
                          <ArrowRightToLine
                            style={{
                              width: `${metrics.iconSizePx}px`,
                              height: `${metrics.iconSizePx}px`,
                            }}
                            aria-hidden="true"
                          />
                        ) : enterAction === 'previous' ? (
                          <ArrowLeft
                            style={{
                              width: `${metrics.iconSizePx}px`,
                              height: `${metrics.iconSizePx}px`,
                            }}
                            aria-hidden="true"
                          />
                        ) : enterAction === 'done' ? (
                          <Check
                            style={{
                              width: `${metrics.iconSizePx}px`,
                              height: `${metrics.iconSizePx}px`,
                            }}
                            aria-hidden="true"
                          />
                        ) : (
                          <CornerDownLeft
                            style={{
                              width: `${metrics.iconSizePx}px`,
                              height: `${metrics.iconSizePx}px`,
                            }}
                            aria-hidden="true"
                          />
                        )
                      ) : key.type === 'globe' ? (
                        <span
                          className="flex items-center gap-0.5 font-bold"
                          style={{
                            fontSize: `${Math.max(10, metrics.altFontPx + 2)}px`,
                          }}
                        >
                          <Globe
                            style={{
                              width: `${Math.round(metrics.iconSizePx * 0.78)}px`,
                              height: `${Math.round(metrics.iconSizePx * 0.78)}px`,
                            }}
                            aria-hidden="true"
                          />
                          <span>{key.label}</span>
                        </span>
                      ) : key.type === 'space' ? (
                        <span
                          data-space-autocorrect={spaceAutocorrectWord ?? undefined}
                          className={`tracking-tight truncate px-1.5 ${
                            spaceAutocorrectWord || spaceUpPrimed
                              ? 'font-semibold'
                              : 'font-medium'
                          }`}
                          style={{
                            fontSize: `${
                              spaceAutocorrectWord
                                ? Math.max(metrics.spaceLabelFontPx + 1, 12)
                                : effectiveOneHandedMode !== 'off' || formFactor.splitActive
                                  ? Math.max(9, metrics.spaceLabelFontPx - 1)
                                  : metrics.spaceLabelFontPx
                            }px`,
                            color:
                              spaceLangPrimed || spaceUpPrimed || spaceAutocorrectWord
                                ? tokens.primary
                                : tokens.keySubText,
                          }}
                        >
                          {spaceScrubbing
                            ? '◀ Трекпад курсора ▶'
                            : spaceLangPrimed
                              ? lang === 'ru'
                                ? '◀ EN ▶'
                                : '◀ RU ▶'
                              : spaceUpPrimed && spaceLearnWord
                                ? `↑ В словарь: ${spaceLearnWord}`
                                : spaceAutocorrectWord
                                  ? spaceAutocorrectWord
                                  : formFactor.splitActive
                                    ? key.id.endsWith('-right')
                                      ? lang === 'ru'
                                        ? 'Пробел'
                                        : 'Space'
                                      : lang === 'ru'
                                        ? '◀ RU ▶'
                                        : '◀ EN ▶'
                                    : key.label}
                        </span>
                      ) : key.type === 'shift' ? (
                        <ShiftKeyIcon
                          mode={shiftMode}
                          sizePx={metrics.iconSizePx}
                        />
                      ) : key.type === 'sym-page' ? (
                        <span
                          className="flex flex-col items-center justify-center gap-[6px]"
                          aria-hidden="true"
                        >
                          <span
                            className="rounded-full transition-colors"
                            style={{
                              width: '6px',
                              height: '6px',
                              backgroundColor:
                                symbolsPage === 0
                                  ? tokens.primary
                                  : tokens.keySubText,
                              opacity: symbolsPage === 0 ? 1 : 0.45,
                            }}
                          />
                          <span
                            className="rounded-full transition-colors"
                            style={{
                              width: '6px',
                              height: '6px',
                              backgroundColor:
                                symbolsPage === 1
                                  ? tokens.primary
                                  : tokens.keySubText,
                              opacity: symbolsPage === 1 ? 1 : 0.45,
                            }}
                          />
                        </span>
                      ) : (
                        <span
                          className={`${
                            key.type === 'layer'
                              ? 'font-semibold'
                              : keyTypography.bold
                                ? 'font-bold'
                                : 'font-medium'
                          } leading-none whitespace-nowrap`}
                          style={{
                            fontSize: `${
                              key.type === 'layer'
                                ? scaleKeyFont(
                                    settings.oneHandedMode !== 'off'
                                      ? Math.max(10, metrics.actionFontPx - 2)
                                      : metrics.actionFontPx,
                                    keyTypography.fontScale,
                                    8.5,
                                    16
                                  )
                                : key.isNumberRow
                                  ? scaleKeyFont(
                                      Math.max(13, metrics.letterFontPx - 2),
                                      keyTypography.fontScale,
                                      10,
                                      20
                                    )
                                  : scaleKeyFont(
                                      metrics.letterFontPx,
                                      keyTypography.fontScale,
                                      11,
                                      24
                                    )
                            }px`,
                          }}
                        >
                          {key.label}
                        </span>
                      )}
                    </button>
                  </div>
                );
              };

          const splitData = formFactor.splitActive ? splitKeyboardRow(row) : null;
          return (
          <React.Fragment key={rowIdx}>
            {splitData ? (
              <div
                data-split-row={rowIdx}
                className="flex items-stretch justify-between px-0.5"
                style={{
                  gap: `${effectiveSplitGapPx}px`,
                  paddingTop: rowIdx === 0 ? '0px' : `${metrics.rowTopPadPx}px`,
                }}
              >
                <div
                  className="flex items-stretch min-w-0"
                  style={{
                    flex: `${splitData.leftWeight} 1 0%`,
                    gap: `${metrics.keyGapPx}px`,
                  }}
                >
                  {splitData.left.map((k) => renderKeyCell(k, row.length, false))}
                </div>
                <div
                  className="flex items-stretch min-w-0"
                  style={{
                    flex: `${splitData.rightWeight} 1 0%`,
                    gap: `${metrics.keyGapPx}px`,
                  }}
                >
                  {splitData.right.map((k) => renderKeyCell(k, row.length, true))}
                </div>
              </div>
            ) : (
              <div
                className="flex items-stretch justify-center px-0.5"
                style={{
                  gap: `${metrics.keyGapPx}px`,
                  paddingTop: rowIdx === 0 ? '0px' : `${metrics.rowTopPadPx}px`,
                }}
              >
                {row.map((k) => renderKeyCell(k, row.length, false))}
              </div>
            )}

            {/* Classic BlackBerry Sculpted Metallic Horizontal Fret Bar */}
            {physicalEmulation && rowIdx < rows.length - 1 && (
              splitData ? (
                <div
                  aria-hidden="true"
                  className="flex items-center px-1"
                  style={{ gap: `${effectiveSplitGapPx}px` }}
                >
                  <div
                    className="rounded-full opacity-90"
                    style={{
                      flex: `${splitData.leftWeight} 1 0%`,
                      background: tokens.fretBar,
                      height: `${metrics.fretHeightPx}px`,
                    }}
                  />
                  <div
                    className="rounded-full opacity-90"
                    style={{
                      flex: `${splitData.rightWeight} 1 0%`,
                      background: tokens.fretBar,
                      height: `${metrics.fretHeightPx}px`,
                    }}
                  />
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="mx-1 rounded-full opacity-90"
                  style={{
                    background: tokens.fretBar,
                    height: `${metrics.fretHeightPx}px`,
                  }}
                />
              )
            )}
          </React.Fragment>
          );
        })}
            {glideActive && glideTrail.length >= 2 && (
              <svg
                data-testid="glide-trail-svg"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 overflow-visible w-full h-full"
              >
                <polyline
                  points={glideTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke={tokens.primary}
                  strokeWidth={12}
                  strokeOpacity={0.22}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={glideTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke={tokens.primary}
                  strokeWidth={6}
                  strokeOpacity={0.55}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={glideTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke={tokens.primary}
                  strokeWidth={3}
                  strokeOpacity={0.95}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx={glideTrail[glideTrail.length - 1].x}
                  cy={glideTrail[glideTrail.length - 1].y}
                  r={5.5}
                  fill={tokens.primary}
                  fillOpacity={0.9}
                />
              </svg>
            )}
        </div>
          )}
        </div>
      )}
      {gestureBadge && (activeDrawer !== 'none' || !hasSubBarSlot) && (
        <div
          className="pointer-events-none absolute top-1 left-1 z-30 text-[11px] font-semibold px-2 py-0.5 rounded-md shadow-sm truncate max-w-[90%]"
          style={{
            backgroundColor: tokens.primaryContainer,
            color: tokens.onPrimaryContainer,
          }}
        >
          {gestureBadge}
        </div>
      )}
      </div>
      </div>

      {effectiveOneHandedMode === 'left' && (
        <div
          data-testid="one-handed-gutter"
          className="w-[42px] shrink-0 rounded-xl border flex flex-col items-center justify-center gap-2 py-2"
          style={{
            backgroundColor: tokens.stripBg,
            borderColor: tokens.keyBorder,
          }}
        >
          <button
            type="button"
            data-testid="one-handed-expand"
            aria-label="Развернуть на всю ширину"
            title="Развернуть на всю ширину"
            onClick={() => {
              emitFeedback('tap');
              onUpdateSetting('oneHandedMode', 'off');
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
            style={{
              backgroundColor: tokens.keyBg,
              color: tokens.keyText,
            }}
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="one-handed-flip"
            aria-label="Сдвинуть клавиатуру вправо"
            title="Переместить вправо"
            onClick={() => {
              emitFeedback('tap');
              onUpdateSetting('oneHandedMode', 'right');
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95"
            style={{
              backgroundColor: tokens.primaryContainer,
              color: tokens.onPrimaryContainer,
            }}
          >
            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
      </div>

      {/* Android 15/16 Gesture Navigation Handle */}
      <div className="mt-1.5 flex justify-center">
        <div
          className="w-24 h-1 rounded-full opacity-40"
          style={{ backgroundColor: tokens.keySubText }}
        />
      </div>
    </div>
  );
};
