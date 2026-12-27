import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Search,
  Send,
  Shield,
  Wifi,
  Battery,
  Signal,
} from 'lucide-react';
import { AndroidKeyboard } from './components/AndroidKeyboard';
import {
  StudioControls,
  type AiTone,
  type SessionStats,
} from './components/StudioControls';
import { AndroidImeBlueprint } from './components/AndroidImeBlueprint';
import {
  SEARCH_DEMO_ENTRIES,
  TYPING_SCENARIOS,
  type ChatMessage,
} from './data/scenarios';
import {
  DEFAULT_KEYBOARD_HEIGHT,
  MAX_KEYBOARD_HEIGHT,
  MIN_KEYBOARD_HEIGHT,
  type EnterActionType,
  type LangSwitchMode,
  type LanguageCode,
} from './engine/keyboardLayouts';
import {
  applyWordInsertion,
  correctTypo,
  deleteLastWord,
  extractCurrentToken,
  getFlickPredictions,
  resolveSpacebarLearnWord,
  type ShiftMode,
} from './engine/predictor';
import { deletePreviousGrapheme } from './data/emojiCatalog';
import {
  DEFAULT_KEYBOARD_SETTINGS,
  DEFAULT_QUICK_PHRASES,
  DOUBLE_SPACE_WINDOW_MS,
  applyBackspaceAutocorrectUndo,
  applyDoubleSpacePeriod,
  applySmartPunctuation,
  isSmartPunctuation,
  shouldAutoCapitalize,
  type KeyboardSettings,
  type PendingAutocorrectUndo,
} from './engine/keyboardSettings';
import {
  BLOCKED_WORDS_STORAGE_KEY,
  EXTERNAL_DICTS_STORAGE_KEY,
  addBlockedWord,
  collectActiveExternalWords,
  removeBlockedWord,
  type ExternalDictionary,
} from './engine/userDictionary';
import {
  DEFAULT_TEXT_SHORTCUTS,
  loadTextShortcuts,
  removeTextShortcut,
  resolveTextShortcut,
  saveTextShortcuts,
  upsertTextShortcut,
  type TextShortcut,
} from './engine/textShortcuts';
import {
  applyVoiceCommands,
  buildVoiceInsertion,
} from './engine/voiceDictation';
import {
  AiContextCache,
  buildAiContextKey,
  computeRateLimitCooldownMs,
  evaluateAiPredictionGate,
  type AiPredictionSnapshot,
} from './engine/aiRequestGate';
import { formatUsedModelStatus } from './engine/geminiModels';
import { resolveInputPolicy } from './engine/inputPolicy';
import {
  cycleSelectionCase,
  wrapSelectionWithPair,
} from './engine/selectionOps';
import {
  addPinnedClipboardTemplate,
  clearUnpinnedClipboardEntries,
  createQuickPasteClip,
  detectSensitiveClipboardKind,
  getQuickPasteRemainingMs,
  normalizeClipboardEntries,
  normalizeClipboardTtlHours,
  pruneExpiredClipboardEntries,
  pushClipboardEntry,
  removeClipboardEntry,
  togglePinClipboardEntry,
  type ClipboardEntry,
  type QuickPasteClip,
} from './engine/clipboardHistory';
import {
  BIGRAMS_STORAGE_KEY,
  MULTITAP_COMMIT_DELAY_MS,
  T9_PUNCT_CYCLE,
  applyMultitapKeyPress,
  isT9InputMode,
  nextT9InputMode,
  normalizeLearnedBigrams,
  queryT9Digits,
  recordBigramTransition,
  removeWordFromBigrams,
  type LearnedBigramsMap,
  type MultitapSession,
  type T9InputMode,
} from './engine/xt9';
import {
  MONET_THEMES,
  resolveMonetTokens,
  type MonetSeedId,
  type ThemeVariant,
} from './theme/materialYou';
import {
  applyBackupToState,
  buildBackupFilename,
  buildBackupPayload,
  computeBackupDiff,
  parseAndValidateBackup,
  serializeBackup,
  summarizeBackup,
  type BackupCounts,
  type BackupDiffReport,
  type BackupImportMode,
} from './engine/backup';
import { APP_VERSION } from './data/appVersion';
import {
  MAX_APP_LAYOUT_PROFILES,
  loadAppLayoutProfiles,
  removeAppLayoutProfile,
  resolvePerAppProfile,
  saveAppLayoutProfiles,
  upsertAppLayoutProfile,
  type AppLayoutProfile,
} from './engine/perAppMemory';

type ActiveView = 'studio' | 'ime';
type MobileTab = 'phone' | 'controls';
type FormFieldId = 'url' | 'email' | 'password' | 'otp';

const LEARNED_STORAGE_KEY = 'berrytype_learned_words_v1';
const CLIPBOARD_STORAGE_KEY = 'berrytype_clipboard_v2';
const LEGACY_CLIPBOARD_STORAGE_KEY = 'berrytype_clipboard_v1';
const KEYBOARD_HEIGHT_STORAGE_KEY = 'berrytype_keyboard_height_v1';
const BB_SETTINGS_STORAGE_KEY = 'berrytype_bb_settings_v1';
const QUICK_PHRASES_STORAGE_KEY = 'berrytype_quick_phrases_v1';
const EXTRA_CONTACT_NAMES = [
  'Алина',
  'Соколова',
  'Алексей',
  'Дмитрий',
  'Екатерина',
  'Максим',
  'Олег',
  'Мария',
  'Sam',
  'Rivera',
];
const DEFAULT_CLIPBOARD_SEED = [
  'Созвон в 15:30 — ссылка в календаре',
  'https://github.com/berrytype/android-ime',
];

function supportsTextSelection(
  el: HTMLTextAreaElement | HTMLInputElement | null
): el is HTMLTextAreaElement | HTMLInputElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  return /^(text|search|url|tel|password)$/i.test(el.type);
}

function trySetSelectionRange(
  el: HTMLTextAreaElement | HTMLInputElement | null,
  start: number,
  end: number
): void {
  if (!supportsTextSelection(el)) return;
  try {
    const len = el.value.length;
    const safeStart = Math.max(0, Math.min(len, start));
    const safeEnd = Math.max(safeStart, Math.min(len, end));
    el.setSelectionRange(safeStart, safeEnd);
  } catch {
    // ignore inputs that disallow selection ranges
  }
}

function getSafeSelectionRange(
  el: HTMLTextAreaElement | HTMLInputElement | null,
  fallback: number
): { start: number; end: number } {
  if (!supportsTextSelection(el)) {
    return { start: fallback, end: fallback };
  }
  try {
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : fallback;
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
    return { start, end };
  } catch {
    return { start: fallback, end: fallback };
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('studio');
  const [mobileTab, setMobileTab] = useState<MobileTab>('phone');

  const [monetSeed, setMonetSeed] = useState<MonetSeedId>('sage');
  const [themeMode, setThemeMode] = useState<ThemeVariant>(() => {
    try {
      const saved = localStorage.getItem('berrytype_theme_mode');
      return saved === 'light' || saved === 'dark' || saved === 'amoled'
        ? saved
        : 'light';
    } catch {
      return 'light';
    }
  });
  const darkMode = themeMode === 'dark' || themeMode === 'amoled';
  const [physicalEmulation, setPhysicalEmulation] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [aiEnabled, setAiEnabled] = useState<boolean>(true);
  const [aiTone, setAiTone] = useState<AiTone>('casual');
  const [langSwitchMode, setLangSwitchMode] = useState<LangSwitchMode>(() => {
    try {
      const saved = localStorage.getItem('berrytype_lang_switch_mode');
      return saved === 'button' || saved === 'swipe' || saved === 'both'
        ? saved
        : 'both';
    } catch {
      return 'both';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('berrytype_lang_switch_mode', langSwitchMode);
    } catch {
      // ignore storage errors
    }
  }, [langSwitchMode]);

  const [keyboardHeight, setKeyboardHeight] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(KEYBOARD_HEIGHT_STORAGE_KEY));
      if (
        Number.isFinite(saved) &&
        saved >= MIN_KEYBOARD_HEIGHT &&
        saved <= MAX_KEYBOARD_HEIGHT
      ) {
        return saved;
      }
      return DEFAULT_KEYBOARD_HEIGHT;
    } catch {
      return DEFAULT_KEYBOARD_HEIGHT;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(KEYBOARD_HEIGHT_STORAGE_KEY, String(keyboardHeight));
    } catch {
      // ignore storage errors
    }
  }, [keyboardHeight]);

  const [scenarioId, setScenarioId] = useState<string>(TYPING_SCENARIOS[0].id);
  const [previewOrientation, setPreviewOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const activeScenario = useMemo(
    () => TYPING_SCENARIOS.find((s) => s.id === scenarioId) ?? TYPING_SCENARIOS[0],
    [scenarioId]
  );

  const [messages, setMessages] = useState<ChatMessage[]>(
    TYPING_SCENARIOS[0].messages
  );
  const [lang, setLang] = useState<LanguageCode>(TYPING_SCENARIOS[0].defaultLang);
  const [draft, setDraft] = useState<string>(TYPING_SCENARIOS[0].starterDraft);
  const [cursorPos, setCursorPos] = useState<number>(
    TYPING_SCENARIOS[0].starterDraft.length
  );

  const [settings, setSettings] = useState<KeyboardSettings>(() => {
    try {
      const raw = localStorage.getItem(BB_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<KeyboardSettings>;
        return { ...DEFAULT_KEYBOARD_SETTINGS, ...parsed };
      }
      return DEFAULT_KEYBOARD_SETTINGS;
    } catch {
      return DEFAULT_KEYBOARD_SETTINGS;
    }
  });

  const [shiftMode, setShiftMode] = useState<ShiftMode>(() =>
    settings.autoCapitalize &&
    shouldAutoCapitalize(TYPING_SCENARIOS[0].starterDraft)
      ? 'once'
      : 'off'
  );

  useEffect(() => {
    try {
      localStorage.setItem(BB_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const [textShortcuts, setTextShortcuts] = useState<TextShortcut[]>(() =>
    loadTextShortcuts()
  );

  useEffect(() => {
    saveTextShortcuts(textShortcuts);
  }, [textShortcuts]);

  const handleUpsertTextShortcut = useCallback(
    (trigger: string, replacement: string): string | null => {
      const res = upsertTextShortcut(textShortcuts, trigger, replacement);
      if (res.error) return res.error;
      setTextShortcuts(res.list);
      return null;
    },
    [textShortcuts]
  );

  const handleRemoveTextShortcut = useCallback((id: string) => {
    setTextShortcuts((prev) => removeTextShortcut(prev, id));
  }, []);

  const handleResetTextShortcuts = useCallback(() => {
    setTextShortcuts(DEFAULT_TEXT_SHORTCUTS.map((s) => ({ ...s })));
  }, []);

  const [activeAppPackage, setActiveAppPackage] = useState<string>('');
  const [appLayoutProfiles, setAppLayoutProfiles] = useState<AppLayoutProfile[]>(() =>
    loadAppLayoutProfiles()
  );

  useEffect(() => {
    saveAppLayoutProfiles(appLayoutProfiles);
  }, [appLayoutProfiles]);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => {
      const next: LanguageCode = prev === 'ru' ? 'en' : 'ru';
      if (settings.perAppMemoryEnabled && activeAppPackage) {
        setAppLayoutProfiles((profiles) =>
          upsertAppLayoutProfile(
            profiles,
            activeAppPackage,
            {
              isRussian: next === 'ru',
              fallbackLayoutMode: settings.keyboardLayoutMode,
            },
            MAX_APP_LAYOUT_PROFILES
          )
        );
      }
      return next;
    });
  }, [activeAppPackage, settings.keyboardLayoutMode, settings.perAppMemoryEnabled]);

  const handleSelectAppPackage = useCallback(
    (pkg: string) => {
      setActiveAppPackage(pkg);
      if (!pkg) return;
      const resolved = resolvePerAppProfile({
        packageName: pkg,
        profiles: appLayoutProfiles,
        enabled: settings.perAppMemoryEnabled,
        fallbackIsRussian: lang === 'ru',
        fallbackLayoutMode: settings.keyboardLayoutMode,
      });
      if (resolved) {
        setLang(resolved.isRussian ? 'ru' : 'en');
        setSettings((prev) =>
          prev.keyboardLayoutMode === resolved.layoutMode
            ? prev
            : { ...prev, keyboardLayoutMode: resolved.layoutMode }
        );
      }
    },
    [appLayoutProfiles, lang, settings.keyboardLayoutMode, settings.perAppMemoryEnabled]
  );

  const handleUpdateAppProfile = useCallback(
    (
      pkg: string,
      patch: { isRussian?: boolean; layoutMode?: KeyboardSettings['keyboardLayoutMode'] }
    ) => {
      setAppLayoutProfiles((profiles) =>
        upsertAppLayoutProfile(
          profiles,
          pkg,
          {
            ...patch,
            fallbackIsRussian: lang === 'ru',
            fallbackLayoutMode: settings.keyboardLayoutMode,
          },
          MAX_APP_LAYOUT_PROFILES
        )
      );
      if (pkg === activeAppPackage) {
        if (typeof patch.isRussian === 'boolean') {
          setLang(patch.isRussian ? 'ru' : 'en');
        }
        if (patch.layoutMode) {
          setSettings((prev) =>
            prev.keyboardLayoutMode === patch.layoutMode
              ? prev
              : { ...prev, keyboardLayoutMode: patch.layoutMode! }
          );
        }
      }
    },
    [activeAppPackage, lang, settings.keyboardLayoutMode]
  );

  const handleRemoveAppProfile = useCallback((pkg: string) => {
    setAppLayoutProfiles((profiles) => removeAppLayoutProfile(profiles, pkg));
  }, []);

  const handleClearAppProfiles = useCallback(() => {
    setAppLayoutProfiles([]);
  }, []);

  const handleUpdateSetting = useCallback(
    <K extends keyof KeyboardSettings>(key: K, value: KeyboardSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        if (key === 'keyboardLayoutMode' && prev.perAppMemoryEnabled && activeAppPackage) {
          setAppLayoutProfiles((profiles) =>
            upsertAppLayoutProfile(
              profiles,
              activeAppPackage,
              {
                layoutMode: value as KeyboardSettings['keyboardLayoutMode'],
                fallbackIsRussian: lang === 'ru',
              },
              MAX_APP_LAYOUT_PROFILES
            )
          );
        }
        return next;
      });
    },
    [activeAppPackage, lang]
  );

  const handleSelectMonet = useCallback((seed: MonetSeedId) => {
    setMonetSeed(seed);
    setSettings((prev) =>
      prev.customAccentHex ? { ...prev, customAccentHex: '' } : prev
    );
  }, []);

  const [quickPhrasesByLang, setQuickPhrasesByLang] = useState<
    Record<LanguageCode, string[]>
  >(() => {
    try {
      const raw = localStorage.getItem(QUICK_PHRASES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<LanguageCode, string[]>>;
        return {
          ru: Array.isArray(parsed.ru) ? parsed.ru : DEFAULT_QUICK_PHRASES.ru,
          en: Array.isArray(parsed.en) ? parsed.en : DEFAULT_QUICK_PHRASES.en,
        };
      }
      return DEFAULT_QUICK_PHRASES;
    } catch {
      return DEFAULT_QUICK_PHRASES;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        QUICK_PHRASES_STORAGE_KEY,
        JSON.stringify(quickPhrasesByLang)
      );
    } catch {
      // ignore storage errors
    }
  }, [quickPhrasesByLang]);

  const [learnedWords, setLearnedWords] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LEARNED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [blockedWords, setBlockedWords] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BLOCKED_WORDS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((w): w is string => typeof w === 'string')
        : [];
    } catch {
      return [];
    }
  });

  const [externalDictionaries, setExternalDictionaries] = useState<
    ExternalDictionary[]
  >(() => {
    try {
      const raw = localStorage.getItem(EXTERNAL_DICTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ExternalDictionary[]) : [];
    } catch {
      return [];
    }
  });

  const [clipboardItems, setClipboardItems] = useState<ClipboardEntry[]>(() => {
    try {
      const rawV2 = localStorage.getItem(CLIPBOARD_STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as unknown;
        const normalized = normalizeClipboardEntries(parsed);
        if (Array.isArray(parsed)) return normalized;
      }
      const rawV1 = localStorage.getItem(LEGACY_CLIPBOARD_STORAGE_KEY);
      if (rawV1) {
        const parsed = JSON.parse(rawV1) as unknown;
        const normalized = normalizeClipboardEntries(parsed);
        if (Array.isArray(parsed)) return normalized;
      }
      return normalizeClipboardEntries(DEFAULT_CLIPBOARD_SEED);
    } catch {
      return normalizeClipboardEntries(DEFAULT_CLIPBOARD_SEED);
    }
  });

  // Strictly in-memory transient clip for the 60s quick-paste suggestion chip
  const [quickPasteClip, setQuickPasteClip] = useState<QuickPasteClip | null>(null);

  useEffect(() => {
    if (!quickPasteClip) return;
    const remaining = getQuickPasteRemainingMs(quickPasteClip.copiedAt);
    if (remaining <= 0) {
      setQuickPasteClip(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setQuickPasteClip((cur) =>
        cur && cur.copiedAt === quickPasteClip.copiedAt && cur.text === quickPasteClip.text
          ? null
          : cur
      );
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [quickPasteClip]);

  const [exportingProject, setExportingProject] = useState<boolean>(false);

  const [learnedBigrams, setLearnedBigrams] = useState<LearnedBigramsMap>(() => {
    try {
      const raw = localStorage.getItem(BIGRAMS_STORAGE_KEY);
      return raw ? normalizeLearnedBigrams(JSON.parse(raw) as unknown) : {};
    } catch {
      return {};
    }
  });

  const [t9Session, setT9Session] = useState<{
    start: number;
    replacedLen: number;
    digits: string;
    cycleIndex: number;
  } | null>(null);

  const [t9InputMode, setT9InputMode] = useState<T9InputMode>(() => {
    try {
      const saved = localStorage.getItem('berrytype_t9_input_mode_v1');
      return isT9InputMode(saved) ? saved : 't9';
    } catch {
      return 't9';
    }
  });
  const [multitapState, setMultitapState] = useState<{
    session: MultitapSession;
    cycleChars: string[];
  } | null>(null);

  const [stats, setStats] = useState<SessionStats>({
    charsTyped: 0,
    flicksAccepted: 0,
    autocorrections: 0,
    wordsDeleted: 0,
  });

  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [quickReplies, setQuickReplies] = useState<string[]>([]);
  const [aiSmartCorrection, setAiSmartCorrection] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLastStatus, setAiLastStatus] = useState<{
    usedModel: string;
    fallbackFromModel?: string | null;
    fallbackReason?: string | null;
  } | null>(null);
  const [rewriting, setRewriting] = useState<boolean>(false);
  const [voiceProcessing, setVoiceProcessing] = useState<boolean>(false);
  const [canUndoVoice, setCanUndoVoice] = useState<boolean>(false);
  const [lastCorrectionNotice, setLastCorrectionNotice] = useState<string | null>(
    null
  );
  const [suppressedAutocorrectWord, setSuppressedAutocorrectWord] = useState<string | null>(
    null
  );
  const [pressedKeyFlash, setPressedKeyFlash] = useState<string | null>(null);
  const [selectionRange, setSelectionRange] = useState<{
    start: number;
    end: number;
    text: string;
  } | null>(null);
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState<string | null>(null);
  const [incognitoMode, setIncognitoMode] = useState<boolean>(false);
  const [showFormPassword, setShowFormPassword] = useState<boolean>(false);
  const [formFields, setFormFields] = useState<Record<FormFieldId, string>>({
    url: 'berrytype.dev',
    email: 'alina@berrytype.dev',
    password: '',
    otp: '',
  });
  const [activeFormField, setActiveFormField] = useState<FormFieldId>('url');
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const formInputRefs = useRef<Record<FormFieldId, HTMLInputElement | null>>({
    url: null,
    email: null,
    password: null,
    otp: null,
  });
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiCacheRef = useRef<AiContextCache<AiPredictionSnapshot>>(new AiContextCache());
  const aiCooldownUntilRef = useRef<number>(0);
  const aiConsecutive429Ref = useRef<number>(0);
  const aiInFlightKeyRef = useRef<string | null>(null);
  const lastSpaceTapRef = useRef<number>(0);
  const pendingAutocorrectUndoRef = useRef<PendingAutocorrectUndo | null>(null);
  const voiceUndoRef = useRef<{
    undoDraft: string;
    undoCursor: number;
    replaceStart: number;
    replaceEnd: number;
    expectedText: string;
  } | null>(null);
  const pendingGlideUndoRef = useRef<{
    expectedText: string;
    expectedCursor: number;
    prevText: string;
    prevCursor: number;
    insertedStart: number;
    insertedEnd: number;
    leadingSpace: string;
    trailingSpace: string;
    word: string;
    prevWordBefore: string;
  } | null>(null);
  const pendingProgrammaticCursorRef = useRef<number | null>(null);
  const draftRef = useRef<string>(draft);
  const cursorPosRef = useRef<number>(cursorPos);
  const t9SessionRef = useRef(t9Session);
  const multitapStateRef = useRef(multitapState);
  const multitapTimerRef = useRef<number | null>(null);
  const lastT9PunctRef = useRef<{
    charIdx: number;
    punctIdx: number;
    ts: number;
  } | null>(null);

  const selectionAnchorRef = useRef<number | null>(null);
  const pendingProgrammaticSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const setProgrammaticCursor = useCallback((pos: number) => {
    selectionAnchorRef.current = null;
    pendingProgrammaticSelectionRef.current = null;
    pendingProgrammaticCursorRef.current = pos;
    cursorPosRef.current = pos;
    setCursorPos(pos);
  }, []);

  const setProgrammaticSelection = useCallback((start: number, end: number) => {
    selectionAnchorRef.current = null;
    pendingProgrammaticCursorRef.current = null;
    pendingProgrammaticSelectionRef.current = { start, end };
    cursorPosRef.current = end;
    setCursorPos(end);
  }, []);

  const palette = MONET_THEMES[monetSeed];
  const tokens = resolveMonetTokens(monetSeed, themeMode, settings.customAccentHex);

  // Sync Tailwind dark/amoled classes on <html> and persist selection
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.classList.toggle('amoled', themeMode === 'amoled');
    try {
      localStorage.setItem('berrytype_theme_mode', themeMode);
    } catch {
      // ignore storage quota errors
    }
  }, [darkMode, themeMode]);

  // Persist learned dictionary
  useEffect(() => {
    try {
      localStorage.setItem(LEARNED_STORAGE_KEY, JSON.stringify(learnedWords));
    } catch {
      // ignore storage quota errors
    }
  }, [learnedWords]);

  // Persist blocked words list
  useEffect(() => {
    try {
      localStorage.setItem(BLOCKED_WORDS_STORAGE_KEY, JSON.stringify(blockedWords));
    } catch {
      // ignore storage quota errors
    }
  }, [blockedWords]);

  // Persist external dictionaries
  useEffect(() => {
    try {
      localStorage.setItem(
        EXTERNAL_DICTS_STORAGE_KEY,
        JSON.stringify(externalDictionaries)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [externalDictionaries]);

  // Persist clipboard history
  useEffect(() => {
    try {
      localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(clipboardItems));
    } catch {
      // ignore storage quota errors
    }
  }, [clipboardItems]);

  // Auto-prune expired unpinned clipboard entries when TTL changes or every minute
  useEffect(() => {
    const ttlHours = normalizeClipboardTtlHours(settings.clipboardTtlHours);
    if (ttlHours <= 0) return;
    const pruneNow = () => {
      setClipboardItems((prev) =>
        pruneExpiredClipboardEntries(prev, ttlHours, Date.now())
      );
    };
    pruneNow();
    const timer = window.setInterval(pruneNow, 60_000);
    return () => window.clearInterval(timer);
  }, [settings.clipboardTtlHours]);

  // Persist learned bigrams
  useEffect(() => {
    try {
      localStorage.setItem(BIGRAMS_STORAGE_KEY, JSON.stringify(learnedBigrams));
    } catch {
      // ignore storage quota errors
    }
  }, [learnedBigrams]);

  useEffect(() => {
    if (settings.keyboardLayoutMode !== 't9') {
      setT9Session(null);
      t9SessionRef.current = null;
    }
  }, [settings.keyboardLayoutMode]);

  const getActiveInputEl = useCallback((): HTMLTextAreaElement | HTMLInputElement | null => {
    if (activeScenario.mode === 'search') return searchInputRef.current;
    if (activeScenario.mode === 'form') return formInputRefs.current[activeFormField];
    return textareaRef.current;
  }, [activeFormField, activeScenario.mode]);

  // Keep active input selection and mutable refs synced synchronously before browser events/paint
  useLayoutEffect(() => {
    draftRef.current = draft;
    cursorPosRef.current = cursorPos;
    t9SessionRef.current = t9Session;
    const el = getActiveInputEl();
    if (el) {
      if (pendingProgrammaticSelectionRef.current !== null) {
        trySetSelectionRange(
          el,
          pendingProgrammaticSelectionRef.current.start,
          pendingProgrammaticSelectionRef.current.end
        );
      } else if (document.activeElement === el) {
        if (pendingProgrammaticCursorRef.current !== null) {
          trySetSelectionRange(el, cursorPos, cursorPos);
        } else if (selectionAnchorRef.current !== null) {
          const start = Math.min(selectionAnchorRef.current, cursorPos);
          const end = Math.max(selectionAnchorRef.current, cursorPos);
          trySetSelectionRange(el, start, end);
        } else if (el.selectionStart === el.selectionEnd) {
          trySetSelectionRange(el, cursorPos, cursorPos);
        }
      }
    }
    pendingProgrammaticSelectionRef.current = null;
    pendingProgrammaticCursorRef.current = null;
  }, [cursorPos, draft, getActiveInputEl, t9Session]);

  useEffect(() => {
    if (activeScenario.mode === 'form') {
      setFormFields((prev) =>
        prev[activeFormField] === draft ? prev : { ...prev, [activeFormField]: draft }
      );
    }
  }, [activeFormField, activeScenario.mode, draft]);

  const textBeforeCursor = draft.slice(0, cursorPos);
  const { word: currentWord, prevWord } = useMemo(
    () => extractCurrentToken(textBeforeCursor),
    [textBeforeCursor]
  );

  useEffect(() => {
    if (
      suppressedAutocorrectWord &&
      currentWord.toLowerCase() !== suppressedAutocorrectWord
    ) {
      setSuppressedAutocorrectWord(null);
    }
  }, [currentWord, suppressedAutocorrectWord]);

  const inputPolicy = useMemo(() => {
    if (activeScenario.mode === 'form') {
      if (activeFormField === 'password') {
        return resolveInputPolicy({
          fieldKind: 'password',
          inputType: 'password',
          autoComplete: 'current-password',
          noPersonalizedLearning: incognitoMode,
        });
      }
      if (activeFormField === 'otp') {
        return resolveInputPolicy({
          fieldKind: 'otp',
          autoComplete: 'one-time-code',
          inputMode: 'numeric',
          noPersonalizedLearning: incognitoMode,
        });
      }
      if (activeFormField === 'email') {
        return resolveInputPolicy({
          fieldKind: 'email',
          inputType: 'email',
          inputMode: 'email',
          noPersonalizedLearning: incognitoMode,
        });
      }
      return resolveInputPolicy({
        fieldKind: 'url',
        inputType: 'url',
        inputMode: 'url',
        noPersonalizedLearning: incognitoMode,
      });
    }
    if (activeScenario.mode === 'search') {
      return resolveInputPolicy({
        fieldKind: 'search',
        inputType: 'search',
        noPersonalizedLearning: incognitoMode,
      });
    }
    return resolveInputPolicy({
      fieldKind: 'standard',
      noPersonalizedLearning: incognitoMode,
    });
  }, [activeFormField, activeScenario.mode, incognitoMode]);

  const lastIncomingMessage = useMemo(() => {
    const incoming = [...messages].reverse().find((m) => m.sender === 'them');
    return incoming?.text ?? '';
  }, [messages]);

  const fetchAiPredictions = useCallback(
    async (
      currentTextBefore: string,
      activePartial: string,
      activeLang: LanguageCode,
      tone: AiTone,
      incoming: string,
      scenarioTitle: string,
      options?: { force?: boolean }
    ) => {
      if (!aiEnabled || !inputPolicy.allowAi) {
        aiAbortRef.current?.abort();
        aiInFlightKeyRef.current = null;
        setAiSuggestions([]);
        setQuickReplies([]);
        setAiSmartCorrection(null);
        setAiError(null);
        setAiLoading(false);
        return;
      }

      const now = Date.now();
      const cacheKey = `${buildAiContextKey({
        language: activeLang,
        tone,
        scenarioTitle,
        lastIncomingMessage: incoming,
        textBeforeCursor: currentTextBefore,
        currentWord: activePartial,
      })}|m:${settings.aiModel}:${settings.aiAutoFallback ? 1 : 0}`;

      if (!options?.force) {
        const cached = aiCacheRef.current.get(cacheKey, now);
        if (cached) {
          aiAbortRef.current?.abort();
          aiInFlightKeyRef.current = null;
          setAiSuggestions(cached.nextWords);
          setQuickReplies(cached.quickReplies);
          setAiSmartCorrection(cached.smartCorrection);
          if (cached.usedModel) {
            setAiLastStatus({
              usedModel: cached.usedModel,
              fallbackFromModel: cached.fallbackFromModel ?? null,
              fallbackReason: cached.fallbackReason ?? null,
            });
          }
          setAiError(null);
          setAiLoading(false);
          return;
        }
        if (aiInFlightKeyRef.current === cacheKey) {
          return;
        }
      }

      if (aiCooldownUntilRef.current > now) {
        setAiLoading(false);
        setAiError('Лимит запросов ИИ — работает локальный словарь');
        return;
      }

      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;
      aiInFlightKeyRef.current = cacheKey;
      setAiLoading(true);
      setAiError(null);

      try {
        const res = await fetch('/api/predict', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            textBeforeCursor: currentTextBefore,
            currentWord: activePartial,
            lastIncomingMessage: incoming,
            scenarioTitle,
            language: activeLang,
            tone,
            model: settings.aiModel,
            autoFallback: settings.aiAutoFallback,
          }),
        });

        const data = (await res.json()) as {
          nextWords?: string[];
          smartCorrection?: string | null;
          quickReplies?: string[];
          usedModel?: string;
          fallbackFromModel?: string | null;
          fallbackReason?: string | null;
          error?: string;
        };

        if (!res.ok) {
          if (res.status === 429) {
            aiConsecutive429Ref.current += 1;
            const retryAfterSec = Number(res.headers.get('Retry-After'));
            const waitMs =
              Number.isFinite(retryAfterSec) && retryAfterSec > 0
                ? Math.min(60_000, Math.round(retryAfterSec * 1000))
                : computeRateLimitCooldownMs(aiConsecutive429Ref.current);
            aiCooldownUntilRef.current = Date.now() + waitMs;
            setAiError('Лимит запросов ИИ — пауза, работает локальный словарь');
          } else {
            setAiError(data.error || 'Не удалось получить ИИ-подсказку');
          }
          setAiLoading(false);
          return;
        }

        aiConsecutive429Ref.current = 0;
        aiCooldownUntilRef.current = 0;
        const snapshot: AiPredictionSnapshot = {
          nextWords: data.nextWords ?? [],
          quickReplies: data.quickReplies ?? [],
          smartCorrection: data.smartCorrection ?? null,
          usedModel: data.usedModel,
          fallbackFromModel: data.fallbackFromModel ?? null,
          fallbackReason: data.fallbackReason ?? null,
        };
        if (data.usedModel) {
          setAiLastStatus({
            usedModel: data.usedModel,
            fallbackFromModel: data.fallbackFromModel ?? null,
            fallbackReason: data.fallbackReason ?? null,
          });
        }
        aiCacheRef.current.set(cacheKey, snapshot);
        setAiSuggestions(snapshot.nextWords);
        setQuickReplies(snapshot.quickReplies);
        setAiSmartCorrection(snapshot.smartCorrection);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setAiError('Нет связи с сервером ИИ — работает локальный словарь');
      } finally {
        if (aiInFlightKeyRef.current === cacheKey) {
          aiInFlightKeyRef.current = null;
        }
        if (aiAbortRef.current === controller) {
          setAiLoading(false);
        }
      }
    },
    [aiEnabled, inputPolicy.allowAi, settings.aiModel, settings.aiAutoFallback]
  );

  // Smart debounced AI prediction: skips active T9/multitap/numpad typing,
  // serves cached contexts immediately, and respects 429 cooldown backoff.
  const isT9Layout = settings.keyboardLayoutMode === 't9';
  const hasActiveT9Session = Boolean(t9Session && t9Session.digits.length > 0);
  const hasActiveMultitap = Boolean(multitapState);

  useEffect(() => {
    if (!aiEnabled || !inputPolicy.allowAi) {
      aiAbortRef.current?.abort();
      aiInFlightKeyRef.current = null;
      setAiSuggestions([]);
      setQuickReplies([]);
      setAiSmartCorrection(null);
      setAiError(null);
      setAiLoading(false);
      return;
    }

    const decision = evaluateAiPredictionGate({
      aiEnabled,
      allowAi: inputPolicy.allowAi,
      textBeforeCursor,
      currentWord,
      lastIncomingMessage,
      isT9Layout,
      t9InputMode,
      hasActiveT9Session,
      hasActiveMultitap,
      cooldownUntilMs: aiCooldownUntilRef.current,
    });

    if (!decision.shouldRequest) {
      aiAbortRef.current?.abort();
      aiInFlightKeyRef.current = null;
      setAiLoading(false);
      return;
    }

    const cacheKey = `${buildAiContextKey({
      language: lang,
      tone: aiTone,
      scenarioTitle: activeScenario.title,
      lastIncomingMessage,
      textBeforeCursor,
      currentWord,
    })}|m:${settings.aiModel}:${settings.aiAutoFallback ? 1 : 0}`;
    const cached = aiCacheRef.current.get(cacheKey);
    if (cached) {
      aiAbortRef.current?.abort();
      aiInFlightKeyRef.current = null;
      setAiSuggestions(cached.nextWords);
      setQuickReplies(cached.quickReplies);
      setAiSmartCorrection(cached.smartCorrection);
      setAiError(null);
      setAiLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      fetchAiPredictions(
        textBeforeCursor,
        currentWord,
        lang,
        aiTone,
        lastIncomingMessage,
        activeScenario.title
      );
    }, decision.delayMs);
    return () => window.clearTimeout(timer);
  }, [
    aiEnabled,
    inputPolicy.allowAi,
    textBeforeCursor,
    currentWord,
    lang,
    aiTone,
    lastIncomingMessage,
    activeScenario.title,
    isT9Layout,
    t9InputMode,
    hasActiveT9Session,
    hasActiveMultitap,
    settings.aiModel,
    settings.aiAutoFallback,
    fetchAiPredictions,
  ]);

  const contactNames = useMemo(() => {
    if (!settings.suggestContactNames || !inputPolicy.allowUserDictionary) return [];
    const tokensFromScenarios = TYPING_SCENARIOS.flatMap((s) =>
      s.contactName.split(/\s+/).filter(Boolean)
    );
    return Array.from(new Set([...tokensFromScenarios, ...EXTRA_CONTACT_NAMES]));
  }, [inputPolicy.allowUserDictionary, settings.suggestContactNames]);

  const autoCapHint = useMemo(
    () =>
      settings.autoCapitalize &&
      inputPolicy.allowAutoCapitalize &&
      shouldAutoCapitalize(textBeforeCursor),
    [inputPolicy.allowAutoCapitalize, settings.autoCapitalize, textBeforeCursor]
  );

  useEffect(() => {
    if (!settings.autoCapitalize || !inputPolicy.allowAutoCapitalize) {
      setShiftMode((prev) => (prev === 'once' ? 'off' : prev));
      return;
    }
    if (t9Session) return;
    setShiftMode((prev) => {
      if (prev === 'caps') return prev;
      if (autoCapHint && prev === 'off') return 'once';
      if (!autoCapHint && prev === 'once') return 'off';
      return prev;
    });
  }, [autoCapHint, inputPolicy.allowAutoCapitalize, settings.autoCapitalize, t9Session]);

  const handleAddQuickPhrase = useCallback(
    (phrase: string) => {
      const clean = phrase.trim();
      if (!clean) return;
      setQuickPhrasesByLang((prev) => {
        const list = prev[lang] ?? [];
        if (list.includes(clean)) return prev;
        return { ...prev, [lang]: [clean, ...list].slice(0, 18) };
      });
    },
    [lang]
  );

  const handleRemoveQuickPhrase = useCallback(
    (index: number) => {
      setQuickPhrasesByLang((prev) => ({
        ...prev,
        [lang]: (prev[lang] ?? []).filter((_, i) => i !== index),
      }));
    },
    [lang]
  );

  const activeExternalWords = useMemo(
    () => collectActiveExternalWords(externalDictionaries, lang),
    [externalDictionaries, lang]
  );

  const activeLearnedBigrams = useMemo(
    () =>
      settings.userDictionaries && inputPolicy.allowUserDictionary
        ? learnedBigrams
        : {},
    [inputPolicy.allowUserDictionary, learnedBigrams, settings.userDictionaries]
  );

  const t9Candidates = useMemo(() => {
    if (
      settings.keyboardLayoutMode !== 't9' ||
      !t9Session ||
      !t9Session.digits ||
      !inputPolicy.allowSuggestions
    ) {
      return [];
    }
    const beforeStart = draft.slice(0, t9Session.start);
    const { word: prevBeforeT9 } = extractCurrentToken(beforeStart);
    return queryT9Digits({
      digits: t9Session.digits,
      lang,
      shiftMode,
      prevWord: prevBeforeT9,
      aiSuggestions: inputPolicy.allowAi ? aiSuggestions : [],
      learnedWords:
        settings.userDictionaries && inputPolicy.allowUserDictionary ? learnedWords : [],
      externalWords:
        settings.userDictionaries && inputPolicy.allowUserDictionary
          ? activeExternalWords
          : [],
      contactNames,
      learnedBigrams: activeLearnedBigrams,
      blockedWords,
    }).candidates;
  }, [
    activeExternalWords,
    activeLearnedBigrams,
    aiSuggestions,
    blockedWords,
    contactNames,
    draft,
    inputPolicy.allowAi,
    inputPolicy.allowSuggestions,
    inputPolicy.allowUserDictionary,
    lang,
    learnedWords,
    settings.keyboardLayoutMode,
    settings.userDictionaries,
    shiftMode,
    t9Session,
  ]);

  const predictions = useMemo(() => {
    if (!inputPolicy.allowSuggestions) {
      return {
        stripSuggestions: [],
        flickMap: {},
        autocorrectPreview: null,
      };
    }
    if (settings.keyboardLayoutMode === 't9' && t9Session && t9Session.digits) {
      const t9Strip =
        t9Candidates.length > 0
          ? t9Candidates.map((cand) => ({
              word: cand.word,
              score: cand.score,
              source: cand.source,
            }))
          : [
              {
                word: t9Session.digits,
                score: 10,
                source: 'local' as const,
              },
            ];
      return {
        stripSuggestions: t9Strip,
        flickMap: {},
        autocorrectPreview: null,
      };
    }
    const mergedAi = inputPolicy.allowAi
      ? aiSmartCorrection
        ? [aiSmartCorrection, ...aiSuggestions]
        : aiSuggestions
      : [];
    return getFlickPredictions({
      currentWord,
      prevWord,
      lang,
      shiftMode,
      aiSuggestions: mergedAi,
      learnedWords: inputPolicy.allowUserDictionary ? learnedWords : [],
      externalWords: inputPolicy.allowUserDictionary ? activeExternalWords : [],
      contactNames,
      emojiPrediction: settings.emojiPrediction && inputPolicy.allowEmojiPrediction,
      userDictionaries: settings.userDictionaries && inputPolicy.allowUserDictionary,
      allowAutocorrect: inputPolicy.allowAutocorrect,
      learnedBigrams: activeLearnedBigrams,
      xt9Enabled: settings.xt9Enabled,
      blockedWords,
    });
  }, [
    activeExternalWords,
    activeLearnedBigrams,
    blockedWords,
    currentWord,
    prevWord,
    lang,
    shiftMode,
    aiSuggestions,
    aiSmartCorrection,
    learnedWords,
    contactNames,
    settings.emojiPrediction,
    settings.keyboardLayoutMode,
    settings.userDictionaries,
    settings.xt9Enabled,
    t9Candidates,
    t9Session,
    inputPolicy.allowAi,
    inputPolicy.allowAutocorrect,
    inputPolicy.allowEmojiPrediction,
    inputPolicy.allowSuggestions,
    inputPolicy.allowUserDictionary,
  ]);

  const learnWord = useCallback(
    (word: string, force = false) => {
      if (!inputPolicy.allowLearning) return;
      if (!force && !settings.userDictionaries) return;
      const clean = word.trim().toLowerCase();
      const minLen = force ? 2 : 3;
      if (clean.length < minLen || clean.includes(' ')) return;
      setLearnedWords((prev) => {
        if (prev.includes(clean)) return prev;
        return [clean, ...prev].slice(0, 100);
      });
    },
    [inputPolicy.allowLearning, settings.userDictionaries]
  );

  const recordBigram = useCallback(
    (prevTok: string | undefined, nextTok: string) => {
      if (!inputPolicy.allowLearning || !settings.userDictionaries) return;
      if (!prevTok || !nextTok) return;
      setLearnedBigrams((prevMap) => recordBigramTransition(prevMap, prevTok, nextTok));
    },
    [inputPolicy.allowLearning, settings.userDictionaries]
  );

  const handleAddLearnedWordManual = useCallback((word: string): boolean => {
    const clean = word.trim().toLowerCase();
    if (clean.length < 2 || clean.includes(' ')) return false;
    setBlockedWords((prev) => removeBlockedWord(prev, clean));
    let added = false;
    setLearnedWords((prev) => {
      if (prev.includes(clean)) return prev;
      added = true;
      return [clean, ...prev].slice(0, 100);
    });
    return !learnedWords.includes(clean) || added;
  }, [learnedWords]);

  const handleRemoveLearnedWord = useCallback((word: string) => {
    const target = word.trim().toLowerCase();
    setLearnedWords((prev) => prev.filter((w) => w.toLowerCase() !== target));
  }, []);

  const handleAddExternalDictionary = useCallback((dict: ExternalDictionary) => {
    setExternalDictionaries((prev) => {
      const withoutSameId = prev.filter((d) => d.id !== dict.id);
      return [dict, ...withoutSameId];
    });
  }, []);

  const handleToggleExternalDictionary = useCallback((id: string) => {
    setExternalDictionaries((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, enabled: !d.enabled, updatedAt: Date.now() } : d
      )
    );
  }, []);

  const handleRemoveExternalDictionary = useCallback((id: string) => {
    setExternalDictionaries((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const handleUpdateExternalDictionaryWords = useCallback(
    (id: string, words: string[]) => {
      setExternalDictionaries((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, words, updatedAt: Date.now() } : d
        )
      );
    },
    []
  );

  const spaceAutocorrectWord = useMemo(() => {
    if (
      !settings.autoCorrect ||
      !inputPolicy.allowAutocorrect ||
      !inputPolicy.allowSuggestions ||
      currentWord.length < 2
    ) {
      return null;
    }
    if (
      suppressedAutocorrectWord &&
      currentWord.toLowerCase() === suppressedAutocorrectWord
    ) {
      return null;
    }
    if (
      predictions.autocorrectPreview &&
      predictions.autocorrectPreview.toLowerCase() !== currentWord.toLowerCase()
    ) {
      return predictions.autocorrectPreview;
    }
    if (
      inputPolicy.allowAi &&
      aiSmartCorrection &&
      !aiSmartCorrection.includes(' ') &&
      aiSmartCorrection.toLowerCase() !== currentWord.toLowerCase()
    ) {
      return aiSmartCorrection;
    }
    return null;
  }, [
    aiSmartCorrection,
    currentWord,
    inputPolicy.allowAi,
    inputPolicy.allowAutocorrect,
    inputPolicy.allowSuggestions,
    predictions.autocorrectPreview,
    settings.autoCorrect,
    suppressedAutocorrectWord,
  ]);

  const spaceLearnWord = useMemo(() => {
    if (!inputPolicy.allowLearning) return null;
    return resolveSpacebarLearnWord(
      currentWord,
      lang,
      learnedWords,
      contactNames,
      settings.userDictionaries,
      Boolean(spaceAutocorrectWord),
      activeExternalWords
    );
  }, [
    activeExternalWords,
    contactNames,
    currentWord,
    inputPolicy.allowLearning,
    lang,
    learnedWords,
    settings.userDictionaries,
    spaceAutocorrectWord,
  ]);

  const handleLearnSpaceWord = useCallback(
    (word: string) => {
      if (!inputPolicy.allowLearning) return;
      const clean = word.trim();
      if (!clean) return;
      lastSpaceTapRef.current = 0;
      pendingAutocorrectUndoRef.current = null;
      setSuppressedAutocorrectWord(null);
      learnWord(clean, true);
      const { nextText, nextCursor } = applyWordInsertion(
        draft,
        cursorPos,
        clean,
        true
      );
      setDraft(nextText);
      setProgrammaticCursor(nextCursor);
      setStats((s) => ({
        ...s,
        charsTyped: s.charsTyped + 1,
        flicksAccepted: s.flicksAccepted + 1,
      }));
      setLastCorrectionNotice(`В словарь добавлено: «${clean}»`);
      window.setTimeout(() => {
        setLastCorrectionNotice((cur) =>
          cur === `В словарь добавлено: «${clean}»` ? null : cur
        );
      }, 2400);
    },
    [cursorPos, draft, inputPolicy.allowLearning, learnWord, setProgrammaticCursor]
  );

  const showCorrectionBanner = useCallback(
    (from: string, to: string, label = 'Автокоррект') => {
      const msg = `${label}: «${from}» → «${to}»`;
      setLastCorrectionNotice(msg);
      window.setTimeout(() => {
        setLastCorrectionNotice((cur) => (cur === msg ? null : cur));
      }, 2400);
    },
    []
  );

  const clearMultitapTimer = useCallback(() => {
    if (multitapTimerRef.current !== null) {
      window.clearTimeout(multitapTimerRef.current);
      multitapTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    multitapStateRef.current = multitapState;
  }, [multitapState]);

  useEffect(() => {
    try {
      localStorage.setItem('berrytype_t9_input_mode_v1', t9InputMode);
    } catch {
      // ignore storage quota errors
    }
  }, [t9InputMode]);

  useEffect(() => {
    return () => {
      clearMultitapTimer();
    };
  }, [clearMultitapTimer]);

  const commitMultitapSession = useCallback((): boolean => {
    clearMultitapTimer();
    const cur = multitapStateRef.current;
    if (!cur) return false;
    multitapStateRef.current = null;
    setMultitapState(null);
    if (cur.session.shiftMode === 'once') {
      setShiftMode((prev) => (prev === 'once' ? 'off' : prev));
    }
    return true;
  }, [clearMultitapTimer]);

  const scheduleMultitapCommit = useCallback(() => {
    clearMultitapTimer();
    multitapTimerRef.current = window.setTimeout(() => {
      multitapTimerRef.current = null;
      const cur = multitapStateRef.current;
      if (!cur) return;
      multitapStateRef.current = null;
      setMultitapState(null);
      if (cur.session.shiftMode === 'once') {
        setShiftMode((prev) => (prev === 'once' ? 'off' : prev));
      }
    }, MULTITAP_COMMIT_DELAY_MS);
  }, [clearMultitapTimer]);

  const handleCommitT9Session = useCallback(() => {
    commitMultitapSession();
    const activeT9 = t9SessionRef.current;
    if (!activeT9 || activeT9.digits.length === 0 || !inputPolicy.allowSuggestions) {
      t9SessionRef.current = null;
      setT9Session(null);
      return;
    }
    const curDraft = draftRef.current;
    const committed =
      curDraft.slice(activeT9.start, activeT9.start + activeT9.replacedLen) ||
      activeT9.digits;
    const { word: prevBeforeT9 } = extractCurrentToken(
      curDraft.slice(0, activeT9.start)
    );
    t9SessionRef.current = null;
    setT9Session(null);
    if (inputPolicy.allowLearning) {
      learnWord(committed);
      recordBigram(prevBeforeT9, committed);
    }
  }, [commitMultitapSession, inputPolicy.allowLearning, inputPolicy.allowSuggestions, learnWord, recordBigram]);

  const handleToggleT9InputMode = useCallback(() => {
    handleCommitT9Session();
    lastT9PunctRef.current = null;
    setT9InputMode((prev) => nextT9InputMode(prev));
  }, [handleCommitT9Session]);

  const handleSelectT9InputMode = useCallback(
    (mode: T9InputMode) => {
      handleCommitT9Session();
      lastT9PunctRef.current = null;
      setT9InputMode(mode);
    },
    [handleCommitT9Session]
  );

  const handlePickMultitapChar = useCallback(
    (charIdx: number) => {
      const cur = multitapStateRef.current;
      if (!cur) return;
      const ch = cur.cycleChars[charIdx];
      if (!ch) return;
      const curDraft = draftRef.current;
      const pos = cur.session.charPos;
      if (pos >= 0 && pos < curDraft.length) {
        const nextText = curDraft.slice(0, pos) + ch + curDraft.slice(pos + 1);
        draftRef.current = nextText;
        setDraft(nextText);
        setProgrammaticCursor(pos + 1);
      }
      commitMultitapSession();
    },
    [commitMultitapSession, setProgrammaticCursor]
  );

  const handleCharInput = useCallback(
    (char: string) => {
      lastSpaceTapRef.current = 0;
      pendingAutocorrectUndoRef.current = null;
      pendingGlideUndoRef.current = null;
      commitMultitapSession();
      const activeT9 = t9SessionRef.current;
      const curDraft = draftRef.current;
      const el = getActiveInputEl();
      const sel = getSafeSelectionRange(el, cursorPosRef.current);
      if (sel.end > sel.start && sel.end <= curDraft.length) {
        const selected = curDraft.slice(sel.start, sel.end);
        const wrapped = wrapSelectionWithPair(selected, char);
        if (wrapped !== null) {
          const nextText =
            curDraft.slice(0, sel.start) + wrapped + curDraft.slice(sel.end);
          draftRef.current = nextText;
          setDraft(nextText);
          setProgrammaticSelection(sel.start, sel.start + wrapped.length);
          setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
          return;
        }
        const replaced =
          curDraft.slice(0, sel.start) + char + curDraft.slice(sel.end);
        draftRef.current = replaced;
        setDraft(replaced);
        setProgrammaticCursor(sel.start + char.length);
        setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
        return;
      }
      let curPos = cursorPosRef.current;
      if (activeT9 && activeT9.digits.length > 0 && inputPolicy.allowSuggestions) {
        handleCommitT9Session();
        curPos = activeT9.start + activeT9.replacedLen;
      }
      if (inputPolicy.fieldKind === 'standard') {
        const smart = applySmartPunctuation(curDraft, curPos, char);
        if (smart.applied) {
          draftRef.current = smart.nextText;
          setDraft(smart.nextText);
          setProgrammaticCursor(smart.nextCursor);
          setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
          return;
        }
      }
      const nextText =
        curDraft.slice(0, curPos) + char + curDraft.slice(curPos);
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(curPos + char.length);
      setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
    },
    [
      commitMultitapSession,
      getActiveInputEl,
      handleCommitT9Session,
      inputPolicy.allowSuggestions,
      inputPolicy.fieldKind,
      setProgrammaticCursor,
      setProgrammaticSelection,
    ]
  );

  const handleShiftSelection = useCallback((): string | null => {
    const el = getActiveInputEl();
    const curDraft = draftRef.current;
    const sel = getSafeSelectionRange(el, cursorPosRef.current);
    if (sel.end <= sel.start || sel.end > curDraft.length) return null;
    const selected = curDraft.slice(sel.start, sel.end);
    const transformed = cycleSelectionCase(selected);
    if (transformed === selected) return null;
    const nextText =
      curDraft.slice(0, sel.start) + transformed + curDraft.slice(sel.end);
    draftRef.current = nextText;
    setDraft(nextText);
    setProgrammaticSelection(sel.start, sel.start + transformed.length);
    return transformed;
  }, [getActiveInputEl, setProgrammaticSelection]);

  const handleSpace = useCallback(() => {
    commitMultitapSession();
    const activeT9 = t9SessionRef.current;
    if (activeT9 && activeT9.digits.length > 0 && inputPolicy.allowSuggestions) {
      const curDraft = draftRef.current;
      const word = curDraft.slice(activeT9.start, activeT9.start + activeT9.replacedLen) || activeT9.digits;
      const { word: prevBeforeT9 } = extractCurrentToken(curDraft.slice(0, activeT9.start));
      const nextBefore = curDraft.slice(0, activeT9.start) + word + ' ';
      const nextText = nextBefore + curDraft.slice(activeT9.start + activeT9.replacedLen);
      t9SessionRef.current = null;
      setT9Session(null);
      pendingAutocorrectUndoRef.current = null;
      setSuppressedAutocorrectWord(null);
      lastSpaceTapRef.current = Date.now();
      lastT9PunctRef.current = null;
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(nextBefore.length);
      if (inputPolicy.allowLearning) {
        learnWord(word);
        recordBigram(prevBeforeT9, word);
      }
      setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
      return;
    }

    const now = Date.now();
    if (
      settings.doubleSpacePeriod &&
      inputPolicy.allowDoubleSpacePeriod &&
      lastSpaceTapRef.current > 0 &&
      now - lastSpaceTapRef.current <= DOUBLE_SPACE_WINDOW_MS
    ) {
      const doubleSpaceResult = applyDoubleSpacePeriod(draft, cursorPos);
      if (doubleSpaceResult.applied) {
        lastSpaceTapRef.current = 0;
        pendingAutocorrectUndoRef.current = null;
        setSuppressedAutocorrectWord(null);
        setDraft(doubleSpaceResult.nextText);
        setProgrammaticCursor(doubleSpaceResult.nextCursor);
        setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
        return;
      }
    }
    lastSpaceTapRef.current = now;

    const before = draft.slice(0, cursorPos);
    const after = draft.slice(cursorPos);
    const { word, prevWord: prevBeforeWord, startIndex } = extractCurrentToken(before);
    const isSuppressed =
      Boolean(suppressedAutocorrectWord) &&
      word.toLowerCase() === suppressedAutocorrectWord;

    if (
      word.length >= 1 &&
      settings.textShortcutsEnabled &&
      inputPolicy.allowAutocorrect &&
      !isSuppressed
    ) {
      const shortcutMatch = resolveTextShortcut(word, textShortcuts);
      if (shortcutMatch) {
        const expanded = shortcutMatch.replacement;
        const nextBefore = draft.slice(0, startIndex) + expanded + ' ';
        const nextText = nextBefore + after;
        const nextPos = nextBefore.length;
        pendingAutocorrectUndoRef.current = {
          originalWord: word,
          correctedWord: expanded,
          expectedBeforeCursor: nextBefore,
        };
        setSuppressedAutocorrectWord(null);
        setDraft(nextText);
        setProgrammaticCursor(nextPos);
        setStats((s) => ({
          ...s,
          charsTyped: s.charsTyped + 1,
          autocorrections: s.autocorrections + 1,
        }));
        showCorrectionBanner(word, expanded, 'Автозамена');
        return;
      }
    }

    if (word.length >= 2) {
      if (settings.autoCorrect && inputPolicy.allowAutocorrect && !isSuppressed) {
        const activeLearned =
          settings.userDictionaries && inputPolicy.allowUserDictionary
            ? learnedWords
            : [];
        const activeExt = inputPolicy.allowUserDictionary
          ? activeExternalWords
          : [];
        const localFix = correctTypo(
          word,
          lang,
          activeLearned,
          contactNames,
          shiftMode,
          activeExt,
          blockedWords
        );
        const fix =
          localFix ??
          (inputPolicy.allowAi &&
          aiSmartCorrection &&
          aiSmartCorrection.toLowerCase() !== word.toLowerCase() &&
          !aiSmartCorrection.includes(' ')
            ? shiftMode === 'caps'
              ? aiSmartCorrection.toUpperCase()
              : aiSmartCorrection
            : null);

        if (fix) {
          const nextBefore = draft.slice(0, startIndex) + fix + ' ';
          const nextText = nextBefore + after;
          const nextPos = nextBefore.length;
          pendingAutocorrectUndoRef.current = {
            originalWord: word,
            correctedWord: fix,
            expectedBeforeCursor: nextBefore,
          };
          setSuppressedAutocorrectWord(null);
          setDraft(nextText);
          setProgrammaticCursor(nextPos);
          if (inputPolicy.allowLearning) {
            recordBigram(prevBeforeWord, fix);
          }
          setStats((s) => ({
            ...s,
            charsTyped: s.charsTyped + 1,
            autocorrections: s.autocorrections + 1,
          }));
          showCorrectionBanner(word, fix);
          return;
        }
      }
      if (!isSuppressed && inputPolicy.allowLearning) {
        learnWord(word);
        recordBigram(prevBeforeWord, word);
      }
    }

    pendingAutocorrectUndoRef.current = null;
    pendingGlideUndoRef.current = null;
    setSuppressedAutocorrectWord(null);
    const nextText = before + ' ' + after;
    setDraft(nextText);
    setProgrammaticCursor(cursorPos + 1);
    setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
  }, [
    activeExternalWords,
    aiSmartCorrection,
    contactNames,
    cursorPos,
    draft,
    inputPolicy.allowAi,
    inputPolicy.allowAutocorrect,
    inputPolicy.allowDoubleSpacePeriod,
    inputPolicy.allowLearning,
    inputPolicy.allowSuggestions,
    inputPolicy.allowUserDictionary,
    lang,
    learnWord,
    learnedWords,
    recordBigram,
    setProgrammaticCursor,
    settings.autoCorrect,
    settings.doubleSpacePeriod,
    settings.textShortcutsEnabled,
    settings.userDictionaries,
    shiftMode,
    showCorrectionBanner,
    suppressedAutocorrectWord,
    textShortcuts,
  ]);

  const handleBackspace = useCallback(() => {
    lastSpaceTapRef.current = 0;
    lastT9PunctRef.current = null;
    const curDraft = draftRef.current;
    const curPos = cursorPosRef.current;
    const activeMt = multitapStateRef.current;
    if (activeMt && curPos === activeMt.session.charPos + 1) {
      clearMultitapTimer();
      multitapStateRef.current = null;
      setMultitapState(null);
      const nextText =
        curDraft.slice(0, activeMt.session.charPos) +
        curDraft.slice(activeMt.session.charPos + 1);
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(activeMt.session.charPos);
      setStats((s) => ({ ...s, charsTyped: Math.max(0, s.charsTyped) }));
      return;
    }
    const activeT9 = t9SessionRef.current;

    if (
      activeT9 &&
      activeT9.digits.length > 0 &&
      curPos === activeT9.start + activeT9.replacedLen
    ) {
      const nextDigits = activeT9.digits.slice(0, -1);
      if (!nextDigits) {
        const nextText =
          curDraft.slice(0, activeT9.start) +
          curDraft.slice(activeT9.start + activeT9.replacedLen);
        t9SessionRef.current = null;
        setT9Session(null);
        draftRef.current = nextText;
        setDraft(nextText);
        setProgrammaticCursor(activeT9.start);
        return;
      }
      const { word: prevBeforeT9 } = extractCurrentToken(
        curDraft.slice(0, activeT9.start)
      );
      const nextCands = queryT9Digits({
        digits: nextDigits,
        lang,
        shiftMode,
        prevWord: prevBeforeT9,
        aiSuggestions: inputPolicy.allowAi ? aiSuggestions : [],
        learnedWords:
          settings.userDictionaries && inputPolicy.allowUserDictionary ? learnedWords : [],
        externalWords:
          settings.userDictionaries && inputPolicy.allowUserDictionary
            ? activeExternalWords
            : [],
        contactNames,
        learnedBigrams: activeLearnedBigrams,
      }).candidates;
      const nextWord = nextCands[0]?.word ?? nextDigits;
      const nextText =
        curDraft.slice(0, activeT9.start) +
        nextWord +
        curDraft.slice(activeT9.start + activeT9.replacedLen);
      const nextSession = {
        start: activeT9.start,
        replacedLen: nextWord.length,
        digits: nextDigits,
        cycleIndex: 0,
      };
      t9SessionRef.current = nextSession;
      setT9Session(nextSession);
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(activeT9.start + nextWord.length);
      return;
    }

    t9SessionRef.current = null;
    setT9Session(null);
    const undo = applyBackspaceAutocorrectUndo(
      curDraft,
      curPos,
      pendingAutocorrectUndoRef.current
    );
    pendingAutocorrectUndoRef.current = null;
    if (undo.reverted && undo.restoredWord) {
      setSuppressedAutocorrectWord(undo.restoredWord.toLowerCase());
      draftRef.current = undo.nextText;
      cursorPosRef.current = undo.nextCursor;
      setDraft(undo.nextText);
      setProgrammaticCursor(undo.nextCursor);
      setStats((s) => ({
        ...s,
        autocorrections: Math.max(0, s.autocorrections - 1),
      }));
      setLastCorrectionNotice(`Автокоррект отменён: «${undo.restoredWord}»`);
      window.setTimeout(() => {
        setLastCorrectionNotice((cur) =>
          cur === `Автокоррект отменён: «${undo.restoredWord}»` ? null : cur
        );
      }, 2200);
      return;
    }
    const gUndo = pendingGlideUndoRef.current;
    pendingGlideUndoRef.current = null;
    if (
      gUndo &&
      curDraft === gUndo.expectedText &&
      curPos === gUndo.expectedCursor
    ) {
      draftRef.current = gUndo.prevText;
      cursorPosRef.current = gUndo.prevCursor;
      setDraft(gUndo.prevText);
      setProgrammaticCursor(gUndo.prevCursor);
      setLastCorrectionNotice(`Жест отменён: «${gUndo.word}»`);
      window.setTimeout(() => {
        setLastCorrectionNotice((cur) =>
          cur === `Жест отменён: «${gUndo.word}»` ? null : cur
        );
      }, 1800);
      return;
    }
    if (curPos <= 0) return;
    const { nextText, nextCursor } = deletePreviousGrapheme(curDraft, curPos);
    draftRef.current = nextText;
    cursorPosRef.current = nextCursor;
    setDraft(nextText);
    setProgrammaticCursor(nextCursor);
  }, [
    activeExternalWords,
    activeLearnedBigrams,
    aiSuggestions,
    contactNames,
    inputPolicy.allowAi,
    inputPolicy.allowUserDictionary,
    lang,
    learnedWords,
    setProgrammaticCursor,
    settings.userDictionaries,
    shiftMode,
  ]);

  const handleDeleteWord = useCallback(() => {
    lastSpaceTapRef.current = 0;
    lastT9PunctRef.current = null;
    t9SessionRef.current = null;
    setT9Session(null);
    pendingAutocorrectUndoRef.current = null;
    pendingGlideUndoRef.current = null;
    setSuppressedAutocorrectWord(null);
    const { nextText, nextCursor, deletedSegment } = deleteLastWord(
      draft,
      cursorPos
    );
    if (!deletedSegment) return;
    setDraft(nextText);
    setProgrammaticCursor(nextCursor);
    setStats((s) => ({ ...s, wordsDeleted: s.wordsDeleted + 1 }));
  }, [cursorPos, draft, setProgrammaticCursor]);

  const handleAcceptPrediction = useCallback(
    (word: string, source: 'flick' | 'strip' | 'quick-reply') => {
      lastSpaceTapRef.current = 0;
      lastT9PunctRef.current = null;
      pendingAutocorrectUndoRef.current = null;
      pendingGlideUndoRef.current = null;
      setSuppressedAutocorrectWord(null);

      const activeT9 = t9SessionRef.current;
      if (activeT9 && source !== 'quick-reply') {
        const curDraft = draftRef.current;
        const { word: prevBeforeT9 } = extractCurrentToken(
          curDraft.slice(0, activeT9.start)
        );
        const nextBefore = curDraft.slice(0, activeT9.start) + word + ' ';
        const nextText = nextBefore + curDraft.slice(activeT9.start + activeT9.replacedLen);
        t9SessionRef.current = null;
        setT9Session(null);
        draftRef.current = nextText;
        setDraft(nextText);
        setProgrammaticCursor(nextBefore.length);
        if (inputPolicy.allowLearning) {
          learnWord(word);
          recordBigram(prevBeforeT9, word);
        }
        setStats((s) => ({ ...s }));
        return;
      }

      t9SessionRef.current = null;
      setT9Session(null);
      if (source === 'quick-reply') {
        const prefix = draft.trimEnd();
        const sep = prefix.length > 0 ? ' ' : '';
        const nextText = prefix + sep + word + ' ';
        setDraft(nextText);
        setProgrammaticCursor(nextText.length);
      } else {
        const { prevWord: prevBeforeInsert } = extractCurrentToken(
          draft.slice(0, cursorPos)
        );
        const { nextText, nextCursor } = applyWordInsertion(
          draft,
          cursorPos,
          word,
          true
        );
        setDraft(nextText);
        setProgrammaticCursor(nextCursor);
        if (inputPolicy.allowLearning) {
          recordBigram(prevBeforeInsert, word);
        }
      }
      if (inputPolicy.allowLearning) {
        learnWord(word);
      }
      setStats((s) => ({
        ...s,
        flicksAccepted:
          source === 'flick' ? s.flicksAccepted + 1 : s.flicksAccepted,
      }));
    },
    [cursorPos, draft, inputPolicy.allowLearning, learnWord, recordBigram, setProgrammaticCursor]
  );

  const handleGlideCommit = useCallback(
    (word: string, replacePrevious = false) => {
      const clean = word.trim();
      if (!clean) return;
      lastSpaceTapRef.current = 0;
      lastT9PunctRef.current = null;
      pendingAutocorrectUndoRef.current = null;
      setSuppressedAutocorrectWord(null);
      t9SessionRef.current = null;
      setT9Session(null);

      const curDraft = draftRef.current;
      const curPos = cursorPosRef.current;

      const formatCase = (raw: string, mode: ShiftMode): string => {
        if (mode === 'caps') return raw.toUpperCase();
        if (mode === 'once') return raw.charAt(0).toUpperCase() + raw.slice(1);
        return raw;
      };

      const prevGlide = pendingGlideUndoRef.current;
      if (
        replacePrevious &&
        prevGlide &&
        curDraft === prevGlide.expectedText &&
        curPos === prevGlide.expectedCursor
      ) {
        const hadCap =
          prevGlide.word.length > 0 &&
          prevGlide.word[0] === prevGlide.word[0].toUpperCase() &&
          prevGlide.word[0] !== prevGlide.word[0].toLowerCase();
        const isAllCaps =
          prevGlide.word.length > 1 &&
          prevGlide.word === prevGlide.word.toUpperCase() &&
          prevGlide.word !== prevGlide.word.toLowerCase();
        const altWord = isAllCaps
          ? clean.toUpperCase()
          : hadCap
            ? clean.charAt(0).toUpperCase() + clean.slice(1)
            : clean;
        const insertStr = prevGlide.leadingSpace + altWord + prevGlide.trailingSpace;
        const nextText =
          curDraft.slice(0, prevGlide.insertedStart) +
          insertStr +
          curDraft.slice(prevGlide.insertedEnd);
        const nextCursor = prevGlide.insertedStart + insertStr.length;
        draftRef.current = nextText;
        cursorPosRef.current = nextCursor;
        setDraft(nextText);
        setProgrammaticCursor(nextCursor);
        pendingGlideUndoRef.current = {
          ...prevGlide,
          expectedText: nextText,
          expectedCursor: nextCursor,
          insertedEnd: nextCursor,
          word: altWord,
        };
        if (inputPolicy.allowLearning) {
          learnWord(altWord);
          recordBigram(prevGlide.prevWordBefore, altWord);
        }
        return;
      }

      const before = curDraft.slice(0, curPos);
      const after = curDraft.slice(curPos);
      const { word: prevBeforeInsert } = extractCurrentToken(before);
      const finalWord = formatCase(clean, shiftMode);
      const leadingSpace =
        before.length > 0 && !/[\s([{«"“—\-/]$/.test(before) ? ' ' : '';
      const trailingSpace = !after.startsWith(' ') ? ' ' : '';
      const insertStr = leadingSpace + finalWord + trailingSpace;
      const nextText = before + insertStr + after;
      const nextCursor = curPos + insertStr.length;

      draftRef.current = nextText;
      cursorPosRef.current = nextCursor;
      setDraft(nextText);
      setProgrammaticCursor(nextCursor);
      pendingGlideUndoRef.current = {
        expectedText: nextText,
        expectedCursor: nextCursor,
        prevText: curDraft,
        prevCursor: curPos,
        insertedStart: curPos,
        insertedEnd: nextCursor,
        leadingSpace,
        trailingSpace,
        word: finalWord,
        prevWordBefore: prevBeforeInsert,
      };
      if (shiftMode === 'once') {
        setShiftMode('off');
      }
      if (inputPolicy.allowLearning) {
        learnWord(finalWord);
        recordBigram(prevBeforeInsert, finalWord);
      }
      setStats((s) => ({
        ...s,
        flicksAccepted: s.flicksAccepted + 1,
      }));
    },
    [inputPolicy.allowLearning, learnWord, recordBigram, setProgrammaticCursor, shiftMode]
  );

  const handleT9DigitPress = useCallback(
    (digit: string) => {
      if (t9InputMode === 'multitap') {
        lastSpaceTapRef.current = 0;
        lastT9PunctRef.current = null;
        pendingAutocorrectUndoRef.current = null;
        setSuppressedAutocorrectWord(null);
        const prevMt = multitapStateRef.current;
        const mtRes = applyMultitapKeyPress({
          draft: draftRef.current,
          cursorPos: cursorPosRef.current,
          digit,
          lang,
          shiftMode,
          session: prevMt?.session ?? null,
          nowMs: Date.now(),
        });
        draftRef.current = mtRes.nextText;
        setDraft(mtRes.nextText);
        setProgrammaticCursor(mtRes.nextCursor);
        if (mtRes.nextShiftMode !== shiftMode) {
          setShiftMode(mtRes.nextShiftMode);
        }
        if (mtRes.nextSession) {
          const nextMt = {
            session: mtRes.nextSession,
            cycleChars: mtRes.cycleChars,
          };
          multitapStateRef.current = nextMt;
          setMultitapState(nextMt);
          scheduleMultitapCommit();
        } else {
          clearMultitapTimer();
          multitapStateRef.current = null;
          setMultitapState(null);
        }
        if (!prevMt || mtRes.committedPrevious) {
          setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
        }
        return;
      }
      if (t9InputMode === 'numpad' || !inputPolicy.allowSuggestions) {
        handleCharInput(digit);
        return;
      }
      commitMultitapSession();
      lastSpaceTapRef.current = 0;
      lastT9PunctRef.current = null;
      pendingAutocorrectUndoRef.current = null;
      setSuppressedAutocorrectWord(null);

      const curDraft = draftRef.current;
      const curPos = cursorPosRef.current;
      const activeT9 = t9SessionRef.current;
      const continuing =
        Boolean(activeT9) &&
        activeT9 !== null &&
        curPos === activeT9.start + activeT9.replacedLen;

      const start = continuing && activeT9 ? activeT9.start : curPos;
      const oldEnd = continuing && activeT9 ? activeT9.start + activeT9.replacedLen : curPos;
      const nextDigits = continuing && activeT9 ? activeT9.digits + digit : digit;

      const { word: prevBeforeT9 } = extractCurrentToken(curDraft.slice(0, start));
      const cands = queryT9Digits({
        digits: nextDigits,
        lang,
        shiftMode,
        prevWord: prevBeforeT9,
        aiSuggestions: inputPolicy.allowAi ? aiSuggestions : [],
        learnedWords:
          settings.userDictionaries && inputPolicy.allowUserDictionary ? learnedWords : [],
        externalWords:
          settings.userDictionaries && inputPolicy.allowUserDictionary
            ? activeExternalWords
            : [],
        contactNames,
        learnedBigrams: activeLearnedBigrams,
      }).candidates;

      const previewWord = cands[0]?.word ?? nextDigits;
      const nextText = curDraft.slice(0, start) + previewWord + curDraft.slice(oldEnd);
      const nextCursor = start + previewWord.length;
      const nextSession = {
        start,
        replacedLen: previewWord.length,
        digits: nextDigits,
        cycleIndex: 0,
      };
      t9SessionRef.current = nextSession;
      setT9Session(nextSession);
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(nextCursor);
      setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
    },
    [
      activeExternalWords,
      activeLearnedBigrams,
      aiSuggestions,
      clearMultitapTimer,
      commitMultitapSession,
      contactNames,
      handleCharInput,
      inputPolicy.allowAi,
      inputPolicy.allowSuggestions,
      inputPolicy.allowUserDictionary,
      lang,
      learnedWords,
      scheduleMultitapCommit,
      setProgrammaticCursor,
      settings.userDictionaries,
      shiftMode,
      t9InputMode,
    ]
  );

  const handleT9CycleCandidate = useCallback(() => {
    const activeT9 = t9SessionRef.current;
    if (!activeT9 || !inputPolicy.allowSuggestions) {
      handleCharInput(',');
      return;
    }
    const curDraft = draftRef.current;
    const { word: prevBeforeT9 } = extractCurrentToken(curDraft.slice(0, activeT9.start));
    const cands = queryT9Digits({
      digits: activeT9.digits,
      lang,
      shiftMode,
      prevWord: prevBeforeT9,
      aiSuggestions: inputPolicy.allowAi ? aiSuggestions : [],
      learnedWords:
        settings.userDictionaries && inputPolicy.allowUserDictionary ? learnedWords : [],
      externalWords:
        settings.userDictionaries && inputPolicy.allowUserDictionary
          ? activeExternalWords
          : [],
      contactNames,
      learnedBigrams: activeLearnedBigrams,
    }).candidates;
    if (cands.length === 0) return;
    const nextIdx = (activeT9.cycleIndex + 1) % cands.length;
    const nextWord = cands[nextIdx].word;
    const nextText =
      curDraft.slice(0, activeT9.start) +
      nextWord +
      curDraft.slice(activeT9.start + activeT9.replacedLen);
    const nextSession = {
      ...activeT9,
      replacedLen: nextWord.length,
      cycleIndex: nextIdx,
    };
    t9SessionRef.current = nextSession;
    setT9Session(nextSession);
    draftRef.current = nextText;
    setDraft(nextText);
    setProgrammaticCursor(activeT9.start + nextWord.length);
  }, [
    activeExternalWords,
    activeLearnedBigrams,
    aiSuggestions,
    contactNames,
    handleCharInput,
    inputPolicy.allowAi,
    inputPolicy.allowSuggestions,
    inputPolicy.allowUserDictionary,
    lang,
    learnedWords,
    setProgrammaticCursor,
    settings.userDictionaries,
    shiftMode,
  ]);

  const handleT9Punctuation = useCallback(() => {
    commitMultitapSession();
    const activeT9 = t9SessionRef.current;
    let curDraft = draftRef.current;
    let curPos = cursorPosRef.current;

    if (activeT9 && activeT9.digits.length > 0 && inputPolicy.allowSuggestions) {
      const committed =
        curDraft.slice(activeT9.start, activeT9.start + activeT9.replacedLen) ||
        activeT9.digits;
      const { word: prevBeforeT9 } = extractCurrentToken(curDraft.slice(0, activeT9.start));
      t9SessionRef.current = null;
      setT9Session(null);
      if (inputPolicy.allowLearning) {
        learnWord(committed);
        recordBigram(prevBeforeT9, committed);
      }
      curPos = activeT9.start + activeT9.replacedLen;
    }

    const now = Date.now();
    const prevPunct = lastT9PunctRef.current;
    if (
      prevPunct &&
      now - prevPunct.ts <= 900 &&
      curPos >= prevPunct.charIdx + 1 &&
      T9_PUNCT_CYCLE[prevPunct.punctIdx] === curDraft[prevPunct.charIdx]
    ) {
      const nextPunctIdx = (prevPunct.punctIdx + 1) % T9_PUNCT_CYCLE.length;
      const nextPunct = T9_PUNCT_CYCLE[nextPunctIdx];
      const nextText =
        curDraft.slice(0, prevPunct.charIdx) +
        nextPunct +
        curDraft.slice(prevPunct.charIdx + 1);
      lastT9PunctRef.current = {
        charIdx: prevPunct.charIdx,
        punctIdx: nextPunctIdx,
        ts: now,
      };
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(curPos);
      return;
    }

    const smart =
      inputPolicy.fieldKind === 'standard'
        ? applySmartPunctuation(curDraft, curPos, '.')
        : { applied: false, nextText: curDraft, nextCursor: curPos };
    const nextText = smart.applied
      ? smart.nextText
      : curDraft.slice(0, curPos) + '.' + curDraft.slice(curPos);
    const nextCursor = smart.applied ? smart.nextCursor : curPos + 1;
    const insertedCharIdx = nextText.lastIndexOf('.', nextCursor - 1);
    lastT9PunctRef.current =
      insertedCharIdx >= 0 ? { charIdx: insertedCharIdx, punctIdx: 0, ts: now } : null;
    draftRef.current = nextText;
    setDraft(nextText);
    setProgrammaticCursor(nextCursor);
    setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
  }, [
    inputPolicy.allowLearning,
    inputPolicy.allowSuggestions,
    inputPolicy.fieldKind,
    learnWord,
    recordBigram,
    setProgrammaticCursor,
  ]);

  const handleT9LongDigit = useCallback(
    (ch: string) => {
      commitMultitapSession();
      const activeT9 = t9SessionRef.current;
      let curDraft = draftRef.current;
      let curPos = cursorPosRef.current;
      if (activeT9 && activeT9.digits.length > 0 && inputPolicy.allowSuggestions) {
        const committed =
          curDraft.slice(activeT9.start, activeT9.start + activeT9.replacedLen) ||
          activeT9.digits;
        const { word: prevBeforeT9 } = extractCurrentToken(
          curDraft.slice(0, activeT9.start)
        );
        t9SessionRef.current = null;
        setT9Session(null);
        if (inputPolicy.allowLearning) {
          learnWord(committed);
          recordBigram(prevBeforeT9, committed);
        }
        curPos = activeT9.start + activeT9.replacedLen;
      }
      lastT9PunctRef.current = null;
      const nextText = curDraft.slice(0, curPos) + ch + curDraft.slice(curPos);
      draftRef.current = nextText;
      setDraft(nextText);
      setProgrammaticCursor(curPos + ch.length);
      setStats((s) => ({ ...s, charsTyped: s.charsTyped + 1 }));
    },
    [
      inputPolicy.allowLearning,
      inputPolicy.allowSuggestions,
      learnWord,
      recordBigram,
      setProgrammaticCursor,
    ]
  );

  const applyCursorTarget = useCallback(
    (nextPos: number, extendSelection = false) => {
      const clamped = Math.max(0, Math.min(draftRef.current.length, nextPos));
      const el = getActiveInputEl();
      if (extendSelection) {
        if (selectionAnchorRef.current === null) {
          selectionAnchorRef.current = cursorPosRef.current;
        }
        const anchor = selectionAnchorRef.current;
        cursorPosRef.current = clamped;
        setCursorPos(clamped);
        if (el) {
          el.focus();
          trySetSelectionRange(el, Math.min(anchor, clamped), Math.max(anchor, clamped));
        }
      } else {
        selectionAnchorRef.current = null;
        cursorPosRef.current = clamped;
        setCursorPos(clamped);
        if (el) {
          el.focus();
          trySetSelectionRange(el, clamped, clamped);
        }
      }
    },
    [getActiveInputEl]
  );

  const handleCursorMove = useCallback(
    (delta: number, extendSelection = false) => {
      commitMultitapSession();
      lastSpaceTapRef.current = 0;
      pendingAutocorrectUndoRef.current = null;
      applyCursorTarget(cursorPosRef.current + delta, extendSelection);
    },
    [applyCursorTarget, commitMultitapSession]
  );

  const captureQuickPaste = useCallback(
    (text: string) => {
      if (inputPolicy.fieldKind === 'password' || inputPolicy.noPersonalizedLearning) {
        return;
      }
      const next = createQuickPasteClip(text, Date.now());
      if (next) {
        setQuickPasteClip(next);
      }
    },
    [inputPolicy.fieldKind, inputPolicy.noPersonalizedLearning]
  );

  const pushClipboardItem = useCallback(
    (text: string): boolean => {
      if (inputPolicy.isSensitiveField) return false;
      const clean = text.trim();
      if (!clean) return false;
      if (
        settings.clipboardFilterSensitive &&
        detectSensitiveClipboardKind(clean) !== null
      ) {
        return false;
      }
      const now = Date.now();
      const ttlHours = normalizeClipboardTtlHours(settings.clipboardTtlHours);
      setClipboardItems((prev) =>
        pushClipboardEntry(
          pruneExpiredClipboardEntries(prev, ttlHours, now),
          clean,
          undefined,
          now
        )
      );
      return true;
    },
    [
      inputPolicy.isSensitiveField,
      settings.clipboardFilterSensitive,
      settings.clipboardTtlHours,
    ]
  );

  // Automatic background clipboard tracking on copy/cut and permitted window focus
  useEffect(() => {
    const extractSelectedFromTarget = (target: EventTarget | null): string => {
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        if (
          target instanceof HTMLInputElement &&
          (target.type === 'password' || target.autocomplete === 'one-time-code')
        ) {
          return '';
        }
        const s = target.selectionStart ?? 0;
        const e = target.selectionEnd ?? 0;
        if (e > s) return target.value.slice(s, e);
      }
      return window.getSelection()?.toString() ?? '';
    };

    const handleDocCopyOrCut = (ev: ClipboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement &&
        (activeEl.type === 'password' || activeEl.autocomplete === 'one-time-code')
      ) {
        return;
      }
      const fromEvent = ev.clipboardData?.getData('text/plain') ?? '';
      const captured = fromEvent.trim() || extractSelectedFromTarget(ev.target).trim();
      if (captured) {
        captureQuickPaste(captured);
        pushClipboardItem(captured);
      }
    };

    const handleWindowFocus = async () => {
      if (inputPolicy.fieldKind === 'password' || inputPolicy.noPersonalizedLearning) return;
      try {
        if (!navigator.clipboard?.readText || !navigator.permissions?.query) return;
        const perm = await navigator.permissions.query({
          name: 'clipboard-read' as PermissionName,
        });
        if (perm.state === 'granted') {
          const clip = await navigator.clipboard.readText();
          if (clip.trim()) {
            captureQuickPaste(clip);
            if (!inputPolicy.isSensitiveField) {
              pushClipboardItem(clip);
            }
          }
        }
      } catch {
        // Ignore browser permission query restrictions
      }
    };

    document.addEventListener('copy', handleDocCopyOrCut);
    document.addEventListener('cut', handleDocCopyOrCut);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      document.removeEventListener('copy', handleDocCopyOrCut);
      document.removeEventListener('cut', handleDocCopyOrCut);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [
    captureQuickPaste,
    inputPolicy.fieldKind,
    inputPolicy.isSensitiveField,
    inputPolicy.noPersonalizedLearning,
    pushClipboardItem,
  ]);

  const showNotice = useCallback((text: string) => {
    setLastCorrectionNotice(text);
    window.setTimeout(() => {
      setLastCorrectionNotice((cur) => (cur === text ? null : cur));
    }, 2200);
  }, []);

  const handleForgetWord = useCallback(
    (word: string) => {
      const target = word.trim().toLowerCase();
      if (!target) return;
      setLearnedWords((prev) => prev.filter((w) => w.toLowerCase() !== target));
      setLearnedBigrams((prev) => removeWordFromBigrams(prev, target));
      setBlockedWords((prev) => addBlockedWord(prev, target).next);
      showNotice(`Слово «${target}» забыто и скрыто из подсказок`);
    },
    [showNotice]
  );

  const handleUnblockWord = useCallback(
    (word: string) => {
      const target = word.trim().toLowerCase();
      setBlockedWords((prev) => removeBlockedWord(prev, target));
      showNotice(`Слово «${target}» возвращено в подсказки`);
    },
    [showNotice]
  );

  const handleClearBlockedWords = useCallback(() => {
    setBlockedWords([]);
    showNotice('Список скрытых слов очищен');
  }, [showNotice]);

  const handleInsertText = useCallback(
    (text: string) => {
      if (!text) return;
      lastSpaceTapRef.current = 0;
      pendingAutocorrectUndoRef.current = null;
      setSuppressedAutocorrectWord(null);
      const el = getActiveInputEl();
      const isFocused = Boolean(el && document.activeElement === el);
      const { start, end } = isFocused
        ? getSafeSelectionRange(el, cursorPos)
        : { start: cursorPos, end: cursorPos };
      const safeStart = Math.max(0, Math.min(draft.length, start));
      const safeEnd = Math.max(safeStart, Math.min(draft.length, end));
      const nextText = draft.slice(0, safeStart) + text + draft.slice(safeEnd);
      const nextPos = safeStart + text.length;
      setDraft(nextText);
      setCursorPos(nextPos);
      setStats((s) => ({ ...s, charsTyped: s.charsTyped + text.length }));
    },
    [cursorPos, draft, getActiveInputEl]
  );

  const handleCursorLineMove = useCallback(
    (dir: -1 | 1, extendSelection = false) => {
      const curDraft = draftRef.current;
      const curPos = cursorPosRef.current;
      const lines = curDraft.split('\n');
      if (lines.length <= 1) {
        applyCursorTarget(curPos + dir * 24, extendSelection);
        return;
      }

      let remaining = curPos;
      let lineIdx = 0;
      let col = 0;
      for (let i = 0; i < lines.length; i += 1) {
        if (remaining <= lines[i].length) {
          lineIdx = i;
          col = remaining;
          break;
        }
        remaining -= lines[i].length + 1;
      }

      const targetIdx = Math.max(0, Math.min(lines.length - 1, lineIdx + dir));
      let offset = 0;
      for (let i = 0; i < targetIdx; i += 1) {
        offset += lines[i].length + 1;
      }
      offset += Math.min(col, lines[targetIdx].length);
      applyCursorTarget(offset, extendSelection);
    },
    [applyCursorTarget]
  );

  const handleCursorEdge = useCallback(
    (edge: 'start' | 'end', extendSelection = false) => {
      applyCursorTarget(edge === 'start' ? 0 : draftRef.current.length, extendSelection);
    },
    [applyCursorTarget]
  );

  const handleSelectAll = useCallback(() => {
    const el = getActiveInputEl();
    if (!el) return;
    const len = draftRef.current.length;
    selectionAnchorRef.current = 0;
    cursorPosRef.current = len;
    el.focus();
    trySetSelectionRange(el, 0, len);
    setCursorPos(len);
    setSelectionRange(
      len > 0 ? { start: 0, end: len, text: draftRef.current } : null
    );
    showNotice('Выделен весь текст');
  }, [getActiveInputEl, showNotice]);

  useEffect(() => {
    const handleSelectionChange = () => {
      const el = getActiveInputEl();
      if (!el || document.activeElement !== el) return;
      const start = typeof el.selectionStart === 'number' ? el.selectionStart : 0;
      const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
      if (end > start) {
        const text = el.value.slice(start, end);
        setSelectionRange((prev) =>
          prev && prev.start === start && prev.end === end && prev.text === text
            ? prev
            : { start, end, text }
        );
      } else {
        setSelectionRange((prev) => (prev === null ? prev : null));
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [getActiveInputEl]);

  const activeSelectedText =
    selectionRange &&
    selectionRange.end > selectionRange.start &&
    draft.slice(selectionRange.start, selectionRange.end) === selectionRange.text
      ? selectionRange.text
      : '';

  const handleReplaceSelection = useCallback(
    (replacement: string) => {
      if (
        !selectionRange ||
        selectionRange.end <= selectionRange.start ||
        draft.slice(selectionRange.start, selectionRange.end) !== selectionRange.text
      ) {
        handleInsertText(replacement);
        return;
      }
      t9SessionRef.current = null;
      setT9Session(null);
      const nextText =
        draft.slice(0, selectionRange.start) +
        replacement +
        draft.slice(selectionRange.end);
      const nextCursor = selectionRange.start + replacement.length;
      setDraft(nextText);
      setProgrammaticCursor(nextCursor);
      setSelectionRange(null);
      getActiveInputEl()?.focus();
    },
    [draft, getActiveInputEl, handleInsertText, selectionRange, setProgrammaticCursor]
  );

  const handleCopy = useCallback(() => {
    const el = getActiveInputEl();
    const { start: selStart, end: selEnd } = getSafeSelectionRange(el, 0);
    const target =
      selEnd > selStart ? draft.slice(selStart, selEnd) : draft;
    if (!target.trim()) {
      showNotice('Нет текста для копирования');
      return;
    }
    captureQuickPaste(target);
    const saved = pushClipboardItem(target);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(target).catch(() => {});
    }
    showNotice(
      saved
        ? 'Скопировано в буфер клавиатуры'
        : 'Скопировано (не сохранено в историю буфера)'
    );
  }, [captureQuickPaste, draft, getActiveInputEl, pushClipboardItem, showNotice]);

  const handleCut = useCallback(() => {
    const el = getActiveInputEl();
    const { start: selStart, end: selEnd } = getSafeSelectionRange(el, 0);
    const hasSelection = selEnd > selStart;
    const target = hasSelection ? draft.slice(selStart, selEnd) : draft;
    if (!target.trim()) {
      showNotice('Нет текста для вырезания');
      return;
    }
    captureQuickPaste(target);
    const saved = pushClipboardItem(target);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(target).catch(() => {});
    }
    if (hasSelection) {
      setDraft(draft.slice(0, selStart) + draft.slice(selEnd));
      setCursorPos(selStart);
    } else {
      setDraft('');
      setCursorPos(0);
    }
    showNotice(
      saved
        ? 'Вырезано в буфер клавиатуры'
        : 'Вырезано (не сохранено в историю буфера)'
    );
  }, [captureQuickPaste, draft, getActiveInputEl, pushClipboardItem, showNotice]);

  const handleReadSystemClipboard = useCallback(async () => {
    if (!navigator.clipboard?.readText) {
      showNotice('Чтение системного буфера ограничено браузером');
      return;
    }
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        captureQuickPaste(clip);
        const saved = pushClipboardItem(clip);
        showNotice(
          saved
            ? 'Буфер синхронизирован из ОС'
            : 'Пропущено (защищённое поле, код или карта)'
        );
      } else {
        showNotice('Системный буфер обмена пуст');
      }
    } catch {
      showNotice('Браузер заблокировал чтение системного буфера');
    }
  }, [captureQuickPaste, pushClipboardItem, showNotice]);

  const handleExportProject = useCallback(async () => {
    if (exportingProject) return;
    setExportingProject(true);
    try {
      const response = await fetch(`/api/export-project?v=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error('Export request failed');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'berrytype-github-project-v0.0.34.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice('Архив berrytype-github-project-v0.0.34.zip загружен');
    } catch {
      showNotice('Не удалось сформировать ZIP-архив');
    } finally {
      setExportingProject(false);
    }
  }, [exportingProject, showNotice]);

  const handleExportBackup = useCallback((): BackupCounts => {
    const payload = buildBackupPayload({
      appVersion: APP_VERSION,
      settings,
      physicalEmulation,
      keyboardHeight,
      langSwitchMode,
      soundEnabled,
      themeMode,
      monetSeed,
      lang,
      aiEnabled,
      aiTone,
      learnedWords,
      learnedBigrams,
      externalDictionaries,
      blockedWords,
      textShortcuts,
      quickPhrases: quickPhrasesByLang,
      clipboardItems,
    });
    const json = serializeBackup(payload);
    const filename = buildBackupFilename(APP_VERSION);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showNotice(`Бэкап ${filename} сохранён`);
    return summarizeBackup(payload);
  }, [
    aiEnabled,
    aiTone,
    blockedWords,
    clipboardItems,
    externalDictionaries,
    keyboardHeight,
    lang,
    langSwitchMode,
    learnedBigrams,
    learnedWords,
    monetSeed,
    physicalEmulation,
    quickPhrasesByLang,
    settings,
    showNotice,
    soundEnabled,
    textShortcuts,
    themeMode,
  ]);

  const handlePreviewBackup = useCallback(
    (
      rawJson: string,
      mode: BackupImportMode
    ): { ok: true; diff: BackupDiffReport } | { ok: false; error: string } => {
      const parsed = parseAndValidateBackup(rawJson);
      if (!parsed.ok) return parsed;
      const diff = computeBackupDiff(
        {
          settings,
          physicalEmulation,
          keyboardHeight,
          langSwitchMode,
          soundEnabled,
          themeMode,
          monetSeed,
          lang,
          aiEnabled,
          aiTone,
          learnedWords,
          learnedBigrams,
          externalDictionaries,
          blockedWords,
          textShortcuts,
          quickPhrases: quickPhrasesByLang,
          clipboardItems,
        },
        parsed.backup,
        mode
      );
      return { ok: true, diff };
    },
    [
      aiEnabled,
      aiTone,
      blockedWords,
      clipboardItems,
      externalDictionaries,
      keyboardHeight,
      lang,
      langSwitchMode,
      learnedBigrams,
      learnedWords,
      monetSeed,
      physicalEmulation,
      quickPhrasesByLang,
      settings,
      soundEnabled,
      textShortcuts,
      themeMode,
    ]
  );

  const handleImportBackup = useCallback(
    (
      rawJson: string,
      mode: BackupImportMode
    ): { ok: true; counts: BackupCounts } | { ok: false; error: string } => {
      const parsed = parseAndValidateBackup(rawJson);
      if (!parsed.ok) return parsed;
      const next = applyBackupToState(
        {
          settings,
          physicalEmulation,
          keyboardHeight,
          langSwitchMode,
          soundEnabled,
          themeMode,
          monetSeed,
          lang,
          aiEnabled,
          aiTone,
          learnedWords,
          learnedBigrams,
          externalDictionaries,
          blockedWords,
          textShortcuts,
          quickPhrases: quickPhrasesByLang,
          clipboardItems,
        },
        parsed.backup,
        mode
      );
      setSettings(next.settings);
      setPhysicalEmulation(next.physicalEmulation);
      setKeyboardHeight(next.keyboardHeight);
      setLangSwitchMode(next.langSwitchMode);
      setSoundEnabled(next.soundEnabled);
      if (next.themeMode !== 'system') {
        setThemeMode(next.themeMode);
      }
      setMonetSeed(next.monetSeed);
      setLang(next.lang);
      setAiEnabled(next.aiEnabled);
      setAiTone(next.aiTone);
      setLearnedWords(next.learnedWords);
      setLearnedBigrams(next.learnedBigrams);
      setExternalDictionaries(next.externalDictionaries);
      setBlockedWords(next.blockedWords ?? []);
      setTextShortcuts(next.textShortcuts);
      setQuickPhrasesByLang(next.quickPhrases);
      setClipboardItems(next.clipboardItems);
      showNotice(
        mode === 'replace'
          ? 'Резервная копия восстановлена (замена)'
          : 'Резервная копия объединена с текущими данными'
      );
      return { ok: true, counts: parsed.counts };
    },
    [
      aiEnabled,
      aiTone,
      blockedWords,
      clipboardItems,
      externalDictionaries,
      keyboardHeight,
      lang,
      langSwitchMode,
      learnedBigrams,
      learnedWords,
      monetSeed,
      physicalEmulation,
      quickPhrasesByLang,
      settings,
      showNotice,
      soundEnabled,
      textShortcuts,
      themeMode,
    ]
  );

  const handleSendMessage = useCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (settings.userDictionaries && inputPolicy.allowLearning) {
      trimmed.split(/\s+/).forEach((token) => {
        const cleanToken = token.replace(/[^a-zA-Zа-яА-ЯёЁ-]/g, '');
        if (cleanToken.length >= 3) {
          learnWord(cleanToken);
        }
      });
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    setMessages((prev) => [
      ...prev,
      {
        id: `me-${Date.now()}`,
        sender: 'me',
        text: trimmed,
        time: timeStr,
      },
    ]);
    setDraft('');
    setCursorPos(0);
    setAiSuggestions([]);
  }, [draft, inputPolicy.allowLearning, learnWord, settings.userDictionaries]);

  const activeEnterAction: EnterActionType = useMemo(() => {
    if (activeScenario.mode === 'search') return 'search';
    if (activeScenario.mode === 'multiline') return 'enter';
    if (activeScenario.mode === 'form') {
      if (activeFormField === 'url') return 'go';
      if (activeFormField === 'email' || activeFormField === 'password') return 'next';
      return 'done';
    }
    return 'send';
  }, [activeFormField, activeScenario.mode]);

  const filteredSearchEntries = useMemo(() => {
    const q = draft.trim().toLowerCase();
    if (!q) return SEARCH_DEMO_ENTRIES;
    return SEARCH_DEMO_ENTRIES.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.tag.toLowerCase().includes(q)
    );
  }, [draft]);

  const handleSelectFormField = useCallback(
    (nextField: FormFieldId) => {
      if (nextField === activeFormField) {
        formInputRefs.current[nextField]?.focus();
        return;
      }
      const updated = { ...formFields, [activeFormField]: draft };
      setFormFields(updated);
      setActiveFormField(nextField);
      const nextVal = updated[nextField];
      setDraft(nextVal);
      setCursorPos(nextVal.length);
      window.requestAnimationFrame(() => formInputRefs.current[nextField]?.focus());
    },
    [activeFormField, draft, formFields]
  );

  const handleAdaptiveEnter = useCallback(() => {
    lastSpaceTapRef.current = 0;
    if (activeEnterAction === 'enter') {
      const nextText = draft.slice(0, cursorPos) + '\n' + draft.slice(cursorPos);
      setDraft(nextText);
      setCursorPos(cursorPos + 1);
      return;
    }
    if (activeEnterAction === 'search') {
      const q = draft.trim();
      setSubmittedSearchQuery(q);
      showNotice(
        q
          ? `Поиск «${q}»: найдено ${filteredSearchEntries.length}`
          : `Показаны все записи (${filteredSearchEntries.length})`
      );
      return;
    }
    if (activeEnterAction === 'go') {
      const cleanUrl = draft.trim() || 'berrytype.dev';
      const normalized = /^https?:\/\//i.test(cleanUrl)
        ? cleanUrl
        : `https://${cleanUrl}`;
      setFormFeedback(`Переход на ${normalized}`);
      showNotice(`Переход: ${normalized}`);
      return;
    }
    if (activeEnterAction === 'next') {
      handleSelectFormField(activeFormField === 'email' ? 'password' : 'otp');
      return;
    }
    if (activeEnterAction === 'done') {
      const updated = { ...formFields, [activeFormField]: draft };
      setFormFields(updated);
      const otpBadge = updated.otp.trim() ? ` · код ${updated.otp.trim()}` : '';
      setFormFeedback(`Форма сохранена: ${updated.email || 'без адреса'}${otpBadge}`);
      showNotice('Готово: данные формы подтверждены');
      getActiveInputEl()?.blur();
      return;
    }
    handleSendMessage();
  }, [
    activeEnterAction,
    activeFormField,
    cursorPos,
    draft,
    filteredSearchEntries.length,
    formFields,
    getActiveInputEl,
    handleSelectFormField,
    handleSendMessage,
    showNotice,
  ]);

  const handleSwitchScenario = (id: string) => {
    pendingAutocorrectUndoRef.current = null;
    t9SessionRef.current = null;
    setT9Session(null);
    lastT9PunctRef.current = null;
    setSuppressedAutocorrectWord(null);
    const next = TYPING_SCENARIOS.find((s) => s.id === id);
    if (!next) return;
    setScenarioId(next.id);
    setMessages(next.messages);
    setLang(next.defaultLang);
    setSubmittedSearchQuery(null);
    setFormFeedback(null);
    if (next.mode === 'form') {
      setActiveFormField('url');
      setDraft(formFields.url);
      setCursorPos(formFields.url.length);
    } else {
      setDraft(next.starterDraft);
      setCursorPos(next.starterDraft.length);
    }
    setAiSuggestions([]);
    setQuickReplies([]);
    setAiSmartCorrection(null);
  };

  const handleResetChat = () => {
    pendingAutocorrectUndoRef.current = null;
    t9SessionRef.current = null;
    setT9Session(null);
    lastT9PunctRef.current = null;
    setSuppressedAutocorrectWord(null);
    setMessages(activeScenario.messages);
    setSubmittedSearchQuery(null);
    setFormFeedback(null);
    if (activeScenario.mode === 'form') {
      const initialForm: Record<FormFieldId, string> = {
        url: 'berrytype.dev',
        email: 'alina@berrytype.dev',
        password: '',
        otp: '',
      };
      setFormFields(initialForm);
      setActiveFormField('url');
      setDraft(initialForm.url);
      setCursorPos(initialForm.url.length);
    } else {
      setDraft(activeScenario.starterDraft);
      setCursorPos(activeScenario.starterDraft.length);
    }
    setLastCorrectionNotice(null);
  };

  const handleInsertDemoText = (demoWord: string, targetLang?: LanguageCode) => {
    if (targetLang) setLang(targetLang);
    const trimmed = draft.trimEnd();
    const nextText = trimmed ? `${trimmed} ${demoWord}` : demoWord;
    setDraft(nextText);
    setCursorPos(nextText.length);
    getActiveInputEl()?.focus();
  };

  const handleAiRewrite = async () => {
    if (!draft.trim() || rewriting || !aiEnabled || !inputPolicy.allowAi) return;
    setRewriting(true);
    setAiError(null);
    try {
      const res = await fetch('/api/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: draft,
          language: lang,
          tone: aiTone,
          model: settings.aiModel,
          autoFallback: settings.aiAutoFallback,
        }),
      });
      const data = (await res.json()) as {
        improvedText?: string;
        usedModel?: string;
        fallbackFromModel?: string | null;
        fallbackReason?: string | null;
        error?: string;
      };
      if (!res.ok) {
        setAiError(data.error || 'Не удалось выполнить ИИ-правку');
        return;
      }
      if (data.usedModel) {
        setAiLastStatus({
          usedModel: data.usedModel,
          fallbackFromModel: data.fallbackFromModel ?? null,
          fallbackReason: data.fallbackReason ?? null,
        });
        if (data.fallbackFromModel && data.fallbackFromModel !== data.usedModel) {
          const msg = `ИИ-правка: ${formatUsedModelStatus(
            data.usedModel,
            data.fallbackFromModel,
            data.fallbackReason
          )}`;
          setLastCorrectionNotice(msg);
          window.setTimeout(() => {
            setLastCorrectionNotice((cur) => (cur === msg ? null : cur));
          }, 3200);
        }
      }
      if (data.improvedText) {
        setDraft(data.improvedText);
        setCursorPos(data.improvedText.length);
      }
    } catch {
      setAiError('Ошибка соединения при ИИ-правке');
    } finally {
      setRewriting(false);
    }
  };

  const handleVoiceDictated = useCallback(
    async (rawText: string, options?: { skipAiRefine?: boolean }) => {
      const commandFormatted = applyVoiceCommands(rawText, lang);
      if (!commandFormatted) return;

      const curDraft = draftRef.current;
      const curPos = cursorPosRef.current;
      const initialInsert = buildVoiceInsertion(curDraft, curPos, commandFormatted);
      if (!initialInsert.insertedSegment) return;

      pendingAutocorrectUndoRef.current = null;
      setSuppressedAutocorrectWord(null);
      draftRef.current = initialInsert.nextText;
      cursorPosRef.current = initialInsert.nextCursor;
      setDraft(initialInsert.nextText);
      setProgrammaticCursor(initialInsert.nextCursor);
      setStats((s) => ({
        ...s,
        charsTyped: s.charsTyped + initialInsert.insertedSegment.length,
      }));
      voiceUndoRef.current = {
        undoDraft: initialInsert.undoDraft,
        undoCursor: initialInsert.undoCursor,
        replaceStart: initialInsert.replaceStart,
        replaceEnd: initialInsert.replaceEnd,
        expectedText: initialInsert.nextText,
      };
      setCanUndoVoice(true);

      if (options?.skipAiRefine || !aiEnabled || !inputPolicy.allowAi) {
        return;
      }

      setVoiceProcessing(true);
      try {
        const res = await fetch('/api/voice-dictate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawTranscript: rawText,
            textBeforeCursor: curDraft.slice(0, curPos),
            lastIncomingMessage,
            language: lang,
            tone: aiTone,
            contactNames: contactNames.slice(0, 30),
            model: settings.aiModel,
            autoFallback: settings.aiAutoFallback,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { refinedText?: string };
        const refined = data.refinedText?.trim();
        if (!refined) return;

        // Only replace if user has not edited draft in between
        if (draftRef.current !== initialInsert.nextText) return;
        const refinedInsert = buildVoiceInsertion(
          initialInsert.undoDraft,
          initialInsert.undoCursor,
          refined
        );
        if (
          !refinedInsert.insertedSegment ||
          refinedInsert.nextText === initialInsert.nextText
        ) {
          return;
        }
        draftRef.current = refinedInsert.nextText;
        cursorPosRef.current = refinedInsert.nextCursor;
        setDraft(refinedInsert.nextText);
        setProgrammaticCursor(refinedInsert.nextCursor);
        voiceUndoRef.current = {
          undoDraft: refinedInsert.undoDraft,
          undoCursor: refinedInsert.undoCursor,
          replaceStart: refinedInsert.replaceStart,
          replaceEnd: refinedInsert.replaceEnd,
          expectedText: refinedInsert.nextText,
        };
        showNotice('✨ Gemini уточнил диктовку по контексту');
      } catch {
        // Keep local voice insertion silently if offline/rate-limited
      } finally {
        setVoiceProcessing(false);
      }
    },
    [
      aiEnabled,
      aiTone,
      contactNames,
      inputPolicy.allowAi,
      lang,
      lastIncomingMessage,
      settings.aiModel,
      settings.aiAutoFallback,
      setProgrammaticCursor,
      showNotice,
    ]
  );

  const handleVoiceAudioCaptured = useCallback(
    async (audioBase64: string, audioMimeType: string) => {
      if (!aiEnabled || !inputPolicy.allowAi) {
        showNotice('Gemini Аудио отключён для этого поля ввода');
        return;
      }
      const curDraft = draftRef.current;
      const curPos = cursorPosRef.current;
      setVoiceProcessing(true);
      try {
        const res = await fetch('/api/voice-dictate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            audioMimeType,
            textBeforeCursor: curDraft.slice(0, curPos),
            lastIncomingMessage,
            language: lang,
            tone: aiTone,
            contactNames: contactNames.slice(0, 30),
            model: settings.aiModel,
            autoFallback: settings.aiAutoFallback,
          }),
        });
        const data = (await res.json()) as { refinedText?: string; error?: string };
        if (!res.ok) {
          setAiError(data.error || 'Не удалось расшифровать аудио через Gemini');
          return;
        }
        const textOut = data.refinedText?.trim();
        if (!textOut) {
          showNotice('Речь не распознана — попробуйте сказать громче');
          return;
        }
        const inserted = buildVoiceInsertion(
          draftRef.current,
          cursorPosRef.current,
          textOut
        );
        if (!inserted.insertedSegment) return;
        pendingAutocorrectUndoRef.current = null;
        setSuppressedAutocorrectWord(null);
        draftRef.current = inserted.nextText;
        cursorPosRef.current = inserted.nextCursor;
        setDraft(inserted.nextText);
        setProgrammaticCursor(inserted.nextCursor);
        setStats((s) => ({
          ...s,
          charsTyped: s.charsTyped + inserted.insertedSegment.length,
        }));
        voiceUndoRef.current = {
          undoDraft: inserted.undoDraft,
          undoCursor: inserted.undoCursor,
          replaceStart: inserted.replaceStart,
          replaceEnd: inserted.replaceEnd,
          expectedText: inserted.nextText,
        };
        setCanUndoVoice(true);
        showNotice('✨ Расшифровано Gemini Аудио');
      } catch {
        setAiError('Ошибка соединения с сервером Gemini Аудио');
      } finally {
        setVoiceProcessing(false);
      }
    },
    [
      aiEnabled,
      aiTone,
      contactNames,
      inputPolicy.allowAi,
      lang,
      lastIncomingMessage,
      setProgrammaticCursor,
      showNotice,
    ]
  );

  const handleUndoVoice = useCallback(() => {
    const snap = voiceUndoRef.current;
    voiceUndoRef.current = null;
    setCanUndoVoice(false);
    if (!snap) return;
    if (draftRef.current === snap.expectedText) {
      draftRef.current = snap.undoDraft;
      cursorPosRef.current = snap.undoCursor;
      setDraft(snap.undoDraft);
      setProgrammaticCursor(snap.undoCursor);
    } else {
      handleDeleteWord();
    }
    showNotice('Голосовой ввод отменён');
  }, [handleDeleteWord, setProgrammaticCursor, showNotice]);

  // Support real physical PC/Mac keyboard input when composer/input is focused
  const handleInputKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>
  ) => {
    if (e.key === 'Tab' && activeScenario.mode !== 'form') {
      const firstFlick = Object.values(predictions.flickMap)[0];
      const fallback = predictions.stripSuggestions[0];
      const pick = firstFlick?.word ?? fallback?.word;
      if (pick) {
        e.preventDefault();
        handleAcceptPrediction(pick, 'flick');
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'Backspace') {
      e.preventDefault();
      handleDeleteWord();
      return;
    }

    if (e.key === 'Backspace' && !e.shiftKey && !e.altKey) {
      const target = e.currentTarget;
      const selStart = target.selectionStart ?? cursorPos;
      const selEnd = target.selectionEnd ?? cursorPos;
      if (
        selStart === selEnd &&
        pendingAutocorrectUndoRef.current &&
        pendingAutocorrectUndoRef.current.expectedBeforeCursor ===
          draft.slice(0, selStart)
      ) {
        e.preventDefault();
        handleBackspace();
        setPressedKeyFlash('backspace');
        window.setTimeout(() => setPressedKeyFlash(null), 120);
        return;
      }
      pendingAutocorrectUndoRef.current = null;
    }

    if (e.key === ' ' && !e.shiftKey) {
      // Let autocorrect intercept Space smoothly
      e.preventDefault();
      handleSpace();
      setPressedKeyFlash('space');
      window.setTimeout(() => setPressedKeyFlash(null), 120);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAdaptiveEnter();
      return;
    }

    if (isSmartPunctuation(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      handleCharInput(e.key);
      const flashId = e.key === ',' ? 'comma' : e.key === '.' ? 'period' : e.key;
      setPressedKeyFlash(flashId);
      window.setTimeout(() => setPressedKeyFlash(null), 120);
      return;
    }

    if (e.key.length === 1) {
      lastSpaceTapRef.current = 0;
      setPressedKeyFlash(e.key);
      window.setTimeout(() => setPressedKeyFlash(null), 120);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar Contract: 3 zones (Brand — Nav links — 1 Primary Action) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('studio');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 font-display"
          >
            BerryType
          </a>

          <nav
            aria-label="Основная навигация"
            className="flex items-center gap-3 sm:gap-7 text-xs sm:text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => {
                setActiveView('studio');
                setMobileTab('phone');
              }}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeView === 'studio'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-50'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Клавиатура
            </button>
            <button
              type="button"
              onClick={() => setActiveView('ime')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeView === 'ime'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-50'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Android IME
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              className="px-3 sm:px-4 py-1.5 sm:py-2 min-h-[36px] text-xs font-semibold rounded-xl transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: tokens.primary,
                color: tokens.onPrimary,
              }}
            >
              Сбросить
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {activeView === 'ime' ? (
          <AndroidImeBlueprint />
        ) : (
          <>
            {/* Mobile Compact Segmented Switcher (<= 15% sticky rule respected: static in flow) */}
            <div className="flex lg:hidden items-center justify-between gap-2 mb-4 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setMobileTab('phone')}
                className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-colors ${
                  mobileTab === 'phone'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Экран Android
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('controls')}
                className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-colors ${
                  mobileTab === 'controls'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Тема и физика
              </button>
            </div>

            <div
              className={`grid grid-cols-1 gap-8 items-start ${
                previewOrientation === 'landscape'
                  ? ''
                  : 'lg:grid-cols-[430px_1fr]'
              }`}
            >
              {/* Primary Focal Anchor: Interactive Android 15/16 Phone + BerryType Keyboard */}
              <div
                className={`${
                  mobileTab === 'phone' ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5 max-w-[780px] mx-auto px-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {previewOrientation === 'landscape'
                      ? 'Альбомная ориентация / планшет'
                      : 'Портретный смартфон'}
                  </span>
                  <div
                    role="group"
                    aria-label="Ориентация экрана предпросмотра"
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800/90"
                  >
                    {(
                      [
                        { id: 'portrait', label: 'Портрет' },
                        { id: 'landscape', label: 'Альбомная' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`preview-orient-${opt.id}`}
                        aria-pressed={previewOrientation === opt.id}
                        onClick={() => setPreviewOrientation(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          previewOrientation === opt.id
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  data-testid="phone-mockup-frame"
                  data-orientation={previewOrientation}
                  className={`relative mx-auto rounded-[34px] p-2.5 shadow-xl border border-slate-300/80 dark:border-slate-700/80 bg-slate-900 overflow-hidden transition-all duration-200 ${
                    previewOrientation === 'landscape'
                      ? 'max-w-[780px]'
                      : 'max-w-[420px]'
                  }`}
                >
                  {/* Subtle Material You Wallpaper Backdrop inside bezel */}
                  <img
                    src="/src/assets/images/material_wallpaper_sage_1797097542454.jpg"
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
                  />

                  <div
                    className="relative rounded-[26px] overflow-hidden flex flex-col transition-colors duration-200"
                    style={{ backgroundColor: tokens.phoneHeaderBg }}
                  >
                    {/* Android Status Bar */}
                    <div className="flex items-center justify-between px-5 pt-2.5 pb-1.5 text-[11px] font-semibold">
                      <span className="font-mono tabular-nums">09:45</span>
                      <div className="w-16 h-3.5 rounded-full bg-black/85" aria-hidden="true" />
                      <div className="flex items-center gap-1.5 opacity-80">
                        <Signal className="w-3 h-3" aria-hidden="true" />
                        <Wifi className="w-3 h-3" aria-hidden="true" />
                        <Battery className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    </div>

                    {/* Scenario Selector Tabs */}
                    <div className="px-3 pb-2 flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-black/5 dark:border-white/5">
                      {TYPING_SCENARIOS.map((sc) => {
                        const active = sc.id === scenarioId;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => handleSwitchScenario(sc.id)}
                            className="px-2.5 py-1.5 min-h-[32px] rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                            style={{
                              backgroundColor: active
                                ? tokens.primaryContainer
                                : 'transparent',
                              color: active
                                ? tokens.onPrimaryContainer
                                : tokens.keySubText,
                            }}
                          >
                            {sc.title}
                          </button>
                        );
                      })}
                    </div>

                    {/* Contact Header */}
                    <div className="px-4 py-2.5 flex items-center gap-3 border-b border-black/5 dark:border-white/5">
                      {activeScenario.avatarUrl ? (
                        <img
                          src={activeScenario.avatarUrl}
                          alt={activeScenario.contactName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0 border border-black/10"
                        />
                      ) : (
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                          style={{
                            backgroundColor: tokens.primaryContainer,
                            color: tokens.onPrimaryContainer,
                          }}
                        >
                          {activeScenario.contactName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">
                          {activeScenario.contactName}
                        </div>
                        <div
                          className="text-[11px] truncate"
                          style={{ color: tokens.keySubText }}
                        >
                          {activeScenario.contactRole} · {activeScenario.appLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIncognitoMode((prev) => !prev)}
                        aria-pressed={incognitoMode}
                        title="Имитация Android IME_FLAG_NO_PERSONALIZED_LEARNING (приватный ввод)"
                        className="px-2 py-1 min-h-[28px] rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                        style={{
                          backgroundColor: incognitoMode
                            ? tokens.primary
                            : 'transparent',
                          color: incognitoMode
                            ? tokens.onPrimary
                            : tokens.keySubText,
                          borderColor: incognitoMode
                            ? tokens.primary
                            : tokens.keyBorder,
                        }}
                      >
                        <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Приватно</span>
                      </button>
                    </div>

                    {/* Main Scenario Content Area */}
                    {activeScenario.mode === 'search' ? (
                      <div className="px-3.5 py-2.5 space-y-2.5 h-[206px] sm:h-[234px] flex flex-col">
                        <div
                          className="flex items-center gap-2 rounded-2xl px-3 py-2 border shrink-0"
                          style={{
                            backgroundColor: tokens.keyBg,
                            borderColor: tokens.primary,
                          }}
                        >
                          <Search
                            className="w-4 h-4 shrink-0"
                            style={{ color: tokens.primary }}
                            aria-hidden="true"
                          />
                          <label htmlFor="android-search-input" className="sr-only">
                            Поле поиска
                          </label>
                          <input
                            id="android-search-input"
                            ref={searchInputRef}
                            type="search"
                            enterKeyHint="search"
                            value={draft}
                            onChange={(e) => {
                              pendingAutocorrectUndoRef.current = null;
                              setDraft(e.target.value);
                              setCursorPos(e.target.selectionStart ?? e.target.value.length);
                            }}
                            onSelect={(e) => {
                              if (pendingProgrammaticCursorRef.current !== null) return;
                              setCursorPos(e.currentTarget.selectionStart ?? draft.length);
                            }}
                            onKeyDown={handleInputKeyDown}
                            placeholder="Поиск контактов, заметок и настроек…"
                            className="w-full bg-transparent text-[13px] focus:outline-none"
                            style={{ color: tokens.keyText }}
                          />
                        </div>

                        {lastCorrectionNotice && (
                          <div
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0"
                            style={{
                              backgroundColor: tokens.primaryContainer,
                              color: tokens.onPrimaryContainer,
                            }}
                          >
                            {lastCorrectionNotice}
                          </div>
                        )}

                        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
                          {submittedSearchQuery !== null && (
                            <div
                              className="text-[11px] font-medium px-1"
                              style={{ color: tokens.primary }}
                            >
                              {submittedSearchQuery
                                ? `Результаты по «${submittedSearchQuery}»: ${filteredSearchEntries.length}`
                                : `Все записи: ${filteredSearchEntries.length}`}
                            </div>
                          )}
                          {filteredSearchEntries.length === 0 ? (
                            <div
                              className="text-xs px-2 py-3 rounded-xl text-center"
                              style={{
                                backgroundColor: tokens.bubbleIncoming,
                                color: tokens.keySubText,
                              }}
                            >
                              Ничего не найдено по запросу «{draft.trim()}»
                            </div>
                          ) : (
                            filteredSearchEntries.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 border"
                                style={{
                                  backgroundColor: tokens.bubbleIncoming,
                                  borderColor: tokens.keyBorder,
                                }}
                              >
                                <div className="min-w-0">
                                  <div
                                    className="text-xs font-semibold truncate"
                                    style={{ color: tokens.keyText }}
                                  >
                                    {item.title}
                                  </div>
                                  <div
                                    className="text-[11px] truncate"
                                    style={{ color: tokens.keySubText }}
                                  >
                                    {item.subtitle}
                                  </div>
                                </div>
                                <span
                                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0"
                                  style={{
                                    backgroundColor: tokens.primaryContainer,
                                    color: tokens.onPrimaryContainer,
                                  }}
                                >
                                  {item.tag}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ) : activeScenario.mode === 'form' ? (
                      <div className="px-3.5 py-2.5 space-y-2 h-[206px] sm:h-[234px] overflow-y-auto">
                        {lastCorrectionNotice && (
                          <div
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium"
                            style={{
                              backgroundColor: tokens.primaryContainer,
                              color: tokens.onPrimaryContainer,
                            }}
                          >
                            {lastCorrectionNotice}
                          </div>
                        )}

                        <div
                          className="rounded-xl px-2.5 py-1.5 border transition-colors"
                          style={{
                            backgroundColor: tokens.keyBg,
                            borderColor:
                              activeFormField === 'url' ? tokens.primary : tokens.keyBorder,
                          }}
                        >
                          <div className="flex items-center justify-between mb-0.5">
                            <label
                              htmlFor="android-form-url"
                              className="text-[10px] font-semibold flex items-center gap-1"
                              style={{ color: tokens.keySubText }}
                            >
                              <Globe className="w-3 h-3" aria-hidden="true" />
                              <span>Адресная строка (Enter → Перейти)</span>
                            </label>
                            <ArrowRight
                              className="w-3 h-3"
                              style={{ color: tokens.primary }}
                              aria-hidden="true"
                            />
                          </div>
                          <input
                            id="android-form-url"
                            ref={(el) => {
                              formInputRefs.current.url = el;
                            }}
                            type="url"
                            enterKeyHint="go"
                            value={activeFormField === 'url' ? draft : formFields.url}
                            onFocus={() => handleSelectFormField('url')}
                            onChange={(e) => {
                              pendingAutocorrectUndoRef.current = null;
                              setDraft(e.target.value);
                              setCursorPos(e.target.selectionStart ?? e.target.value.length);
                            }}
                            onSelect={(e) => {
                              if (pendingProgrammaticCursorRef.current !== null) return;
                              if (activeFormField === 'url') {
                                setCursorPos(e.currentTarget.selectionStart ?? draft.length);
                              }
                            }}
                            onKeyDown={handleInputKeyDown}
                            placeholder="https://berrytype.dev"
                            className="w-full bg-transparent text-xs focus:outline-none"
                            style={{ color: tokens.keyText }}
                          />
                        </div>

                        <div
                          className="rounded-xl px-2.5 py-1.5 border transition-colors"
                          style={{
                            backgroundColor: tokens.keyBg,
                            borderColor:
                              activeFormField === 'email' ? tokens.primary : tokens.keyBorder,
                          }}
                        >
                          <label
                            htmlFor="android-form-email"
                            className="block text-[10px] font-semibold mb-0.5"
                            style={{ color: tokens.keySubText }}
                          >
                            Эл. почта (Enter → Далее)
                          </label>
                          <input
                            id="android-form-email"
                            ref={(el) => {
                              formInputRefs.current.email = el;
                            }}
                            type="text"
                            inputMode="email"
                            enterKeyHint="next"
                            value={activeFormField === 'email' ? draft : formFields.email}
                            onFocus={() => handleSelectFormField('email')}
                            onChange={(e) => {
                              pendingAutocorrectUndoRef.current = null;
                              setDraft(e.target.value);
                              setCursorPos(e.target.selectionStart ?? e.target.value.length);
                            }}
                            onSelect={(e) => {
                              if (pendingProgrammaticCursorRef.current !== null) return;
                              if (activeFormField === 'email') {
                                setCursorPos(e.currentTarget.selectionStart ?? draft.length);
                              }
                            }}
                            onKeyDown={handleInputKeyDown}
                            placeholder="name@example.com"
                            className="w-full bg-transparent text-xs focus:outline-none"
                            style={{ color: tokens.keyText }}
                          />
                        </div>

                        <div
                          className="rounded-xl px-2.5 py-1.5 border transition-colors"
                          style={{
                            backgroundColor: tokens.keyBg,
                            borderColor:
                              activeFormField === 'password'
                                ? tokens.primary
                                : tokens.keyBorder,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <label
                              htmlFor="android-form-password"
                              className="text-[10px] font-semibold flex items-center gap-1"
                              style={{ color: tokens.keySubText }}
                            >
                              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>Пароль (Enter → Далее)</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => setShowFormPassword((v) => !v)}
                              aria-label={
                                showFormPassword ? 'Скрыть пароль' : 'Показать пароль'
                              }
                              aria-pressed={showFormPassword}
                              className="p-0.5 rounded opacity-75 hover:opacity-100"
                              style={{ color: tokens.keySubText }}
                            >
                              {showFormPassword ? (
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          <input
                            id="android-form-password"
                            ref={(el) => {
                              formInputRefs.current.password = el;
                            }}
                            type={showFormPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            enterKeyHint="next"
                            value={
                              activeFormField === 'password'
                                ? draft
                                : formFields.password
                            }
                            onFocus={() => handleSelectFormField('password')}
                            onChange={(e) => {
                              pendingAutocorrectUndoRef.current = null;
                              setDraft(e.target.value);
                              setCursorPos(
                                e.target.selectionStart ?? e.target.value.length
                              );
                            }}
                            onSelect={(e) => {
                              if (pendingProgrammaticCursorRef.current !== null) return;
                              if (activeFormField === 'password') {
                                setCursorPos(
                                  e.currentTarget.selectionStart ?? draft.length
                                );
                              }
                            }}
                            onKeyDown={handleInputKeyDown}
                            placeholder="Введите пароль…"
                            className="w-full bg-transparent text-xs focus:outline-none"
                            style={{ color: tokens.keyText }}
                          />
                        </div>

                        <div
                          className="rounded-xl px-2.5 py-1.5 border transition-colors"
                          style={{
                            backgroundColor: tokens.keyBg,
                            borderColor:
                              activeFormField === 'otp' ? tokens.primary : tokens.keyBorder,
                          }}
                        >
                          <label
                            htmlFor="android-form-otp"
                            className="block text-[10px] font-semibold mb-0.5"
                            style={{ color: tokens.keySubText }}
                          >
                            Одноразовый код (OTP · Enter → Готово)
                          </label>
                          <input
                            id="android-form-otp"
                            ref={(el) => {
                              formInputRefs.current.otp = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            enterKeyHint="done"
                            value={activeFormField === 'otp' ? draft : formFields.otp}
                            onFocus={() => handleSelectFormField('otp')}
                            onChange={(e) => {
                              pendingAutocorrectUndoRef.current = null;
                              setDraft(e.target.value);
                              setCursorPos(
                                e.target.selectionStart ?? e.target.value.length
                              );
                            }}
                            onSelect={(e) => {
                              if (pendingProgrammaticCursorRef.current !== null) return;
                              if (activeFormField === 'otp') {
                                setCursorPos(
                                  e.currentTarget.selectionStart ?? draft.length
                                );
                              }
                            }}
                            onKeyDown={handleInputKeyDown}
                            placeholder="6-значный код из SMS…"
                            className="w-full bg-transparent text-xs font-mono tracking-wider focus:outline-none"
                            style={{ color: tokens.keyText }}
                          />
                        </div>

                        {formFeedback && (
                          <div
                            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: tokens.primaryContainer,
                              color: tokens.onPrimaryContainer,
                            }}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{formFeedback}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* Chat / Multiline Messages Area */}
                        <div className="px-3.5 py-2.5 space-y-2 h-[116px] sm:h-[144px] overflow-y-auto">
                          {messages.map((msg) => (
                            <div
                              key={msg.id}
                              className={`flex ${
                                msg.sender === 'me' ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              <div
                                className="max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-snug shadow-xs whitespace-pre-line"
                                style={{
                                  backgroundColor:
                                    msg.sender === 'me'
                                      ? tokens.bubbleOutgoing
                                      : tokens.bubbleIncoming,
                                  color:
                                    msg.sender === 'me'
                                      ? tokens.bubbleOutgoingText
                                      : tokens.keyText,
                                }}
                              >
                                <p>{msg.text}</p>
                                <div className="text-[10px] opacity-70 mt-1 text-right font-mono tabular-nums">
                                  {msg.time}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Live Autocorrect Notification & Composer */}
                        <div className="px-3 pb-2.5">
                          {lastCorrectionNotice && (
                            <div
                              className="mb-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium"
                              style={{
                                backgroundColor: tokens.primaryContainer,
                                color: tokens.onPrimaryContainer,
                              }}
                            >
                              {lastCorrectionNotice}
                            </div>
                          )}

                          <div
                            className="flex items-end gap-2 rounded-2xl px-3 py-2 border"
                            style={{
                              backgroundColor: tokens.keyBg,
                              borderColor: tokens.keyBorder,
                            }}
                          >
                            <label htmlFor="android-composer" className="sr-only">
                              Поле ввода сообщения
                            </label>
                            <textarea
                              id="android-composer"
                              ref={textareaRef}
                              rows={2}
                              enterKeyHint={activeScenario.mode === 'multiline' ? 'enter' : 'send'}
                              value={draft}
                              onChange={(e) => {
                                pendingAutocorrectUndoRef.current = null;
                                setDraft(e.target.value);
                                setCursorPos(e.target.selectionStart ?? e.target.value.length);
                              }}
                              onSelect={(e) => {
                                if (pendingProgrammaticCursorRef.current !== null) return;
                                const target = e.currentTarget;
                                setCursorPos(target.selectionStart ?? draft.length);
                              }}
                              onKeyDown={handleInputKeyDown}
                              placeholder={
                                lang === 'ru'
                                  ? 'Введите текст или свайпните слово вверх…'
                                  : 'Type or flick up a predicted word…'
                              }
                              className="w-full resize-none bg-transparent text-[14px] leading-snug focus:outline-none"
                              style={{ color: tokens.keyText }}
                            />

                            <button
                              type="button"
                              onClick={handleSendMessage}
                              disabled={!draft.trim()}
                              aria-label="Отправить сообщение"
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-opacity disabled:opacity-35"
                              style={{
                                backgroundColor: tokens.primary,
                                color: tokens.onPrimary,
                              }}
                            >
                              <Send className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Interactive BerryType Material You Keyboard */}
                    <AndroidKeyboard
                      lang={lang}
                      langSwitchMode={langSwitchMode}
                      onToggleLang={() => {
                        commitMultitapSession();
                        t9SessionRef.current = null;
                        setT9Session(null);
                        lastT9PunctRef.current = null;
                        handleToggleLang();
                      }}
                      physicalEmulation={physicalEmulation}
                      soundEnabled={soundEnabled}
                      darkMode={darkMode}
                      themeMode={themeMode}
                      palette={palette}
                      stripSuggestions={predictions.stripSuggestions}
                      flickMap={predictions.flickMap}
                      autocorrectPreview={predictions.autocorrectPreview}
                      spaceAutocorrectWord={spaceAutocorrectWord}
                      spaceLearnWord={spaceLearnWord}
                      onLearnSpaceWord={handleLearnSpaceWord}
                      quickReplies={quickReplies}
                      aiEnabled={aiEnabled}
                      aiLoading={aiLoading}
                      aiError={aiError}
                      rewriting={rewriting}
                      canRewrite={Boolean(draft.trim())}
                      pressedKeyFlash={pressedKeyFlash}
                      onCharInput={handleCharInput}
                      onBackspace={handleBackspace}
                      onDeleteWord={handleDeleteWord}
                      onSpace={handleSpace}
                      onEnter={() => {
                        commitMultitapSession();
                        t9SessionRef.current = null;
                        setT9Session(null);
                        handleAdaptiveEnter();
                      }}
                      enterAction={activeEnterAction}
                      onAcceptPrediction={handleAcceptPrediction}
                      prevWord={prevWord}
                      learnedWords={
                        settings.userDictionaries && inputPolicy.allowUserDictionary
                          ? learnedWords
                          : []
                      }
                      externalWords={
                        settings.userDictionaries && inputPolicy.allowUserDictionary
                          ? activeExternalWords
                          : []
                      }
                      learnedBigrams={activeLearnedBigrams}
                      blockedWords={blockedWords}
                      onForgetWord={handleForgetWord}
                      onGlideCommit={handleGlideCommit}
                      onCursorMove={handleCursorMove}
                      onCursorLineMove={handleCursorLineMove}
                      onCursorEdge={handleCursorEdge}
                      onSelectAll={handleSelectAll}
                      onCopy={handleCopy}
                      onCut={handleCut}
                      onInsertText={handleInsertText}
                      clipboardItems={clipboardItems}
                      onTogglePinClipboardItem={(text) =>
                        setClipboardItems((prev) => togglePinClipboardEntry(prev, text))
                      }
                      onAddClipboardTemplate={(text) =>
                        setClipboardItems((prev) => addPinnedClipboardTemplate(prev, text))
                      }
                      onRemoveClipboardItem={(text) =>
                        setClipboardItems((prev) => removeClipboardEntry(prev, text))
                      }
                      onClearClipboard={() =>
                        setClipboardItems((prev) => clearUnpinnedClipboardEntries(prev))
                      }
                      onReadSystemClipboard={handleReadSystemClipboard}
                      quickPasteClip={quickPasteClip}
                      isMidWord={currentWord.trim().length > 0}
                      onAcceptQuickPaste={(clip) => {
                        handleInsertText(clip.text);
                        setQuickPasteClip(null);
                      }}
                      onDismissQuickPaste={() => setQuickPasteClip(null)}
                      selectedText={activeSelectedText}
                      onReplaceSelection={handleReplaceSelection}
                      onTogglePhysical={() => setPhysicalEmulation((p) => !p)}
                      onToggleSound={() => setSoundEnabled((s) => !s)}
                      onToggleAi={() => setAiEnabled((a) => !a)}
                      onSelectLangSwitchMode={setLangSwitchMode}
                      keyboardHeight={keyboardHeight}
                      onChangeKeyboardHeight={setKeyboardHeight}
                      settings={settings}
                      onUpdateSetting={handleUpdateSetting}
                      draftText={draft}
                      onReplaceDraft={(nextText) => {
                        t9SessionRef.current = null;
                        setT9Session(null);
                        setDraft(nextText);
                        setProgrammaticCursor(nextText.length);
                      }}
                      shiftMode={shiftMode}
                      onChangeShiftMode={setShiftMode}
                      onShiftSelection={handleShiftSelection}
                      quickPhrases={quickPhrasesByLang[lang] ?? []}
                      onAddQuickPhrase={handleAddQuickPhrase}
                      onRemoveQuickPhrase={handleRemoveQuickPhrase}
                      onAiRewrite={handleAiRewrite}
                      onVoiceDictated={handleVoiceDictated}
                      onVoiceAudioCaptured={handleVoiceAudioCaptured}
                      voiceProcessing={voiceProcessing}
                      canUndoVoice={canUndoVoice}
                      onUndoVoice={handleUndoVoice}
                      inputPolicy={inputPolicy}
                      t9Digits={t9Session?.digits ?? ''}
                      t9CycleIndex={t9Session?.cycleIndex ?? 0}
                      t9InputMode={t9InputMode}
                      multitapCycleChars={multitapState?.cycleChars ?? []}
                      multitapActiveIdx={multitapState?.session.charIdx ?? 0}
                      onT9DigitPress={handleT9DigitPress}
                      onT9CycleCandidate={handleT9CycleCandidate}
                      onT9LongDigit={handleT9LongDigit}
                      onT9Punctuation={handleT9Punctuation}
                      onT9Commit={handleCommitT9Session}
                      onToggleT9InputMode={handleToggleT9InputMode}
                      onSelectT9InputMode={handleSelectT9InputMode}
                      onPickMultitapChar={handlePickMultitapChar}
                      onMultitapCommit={commitMultitapSession}
                      isLandscape={previewOrientation === 'landscape'}
                      isWideScreen={previewOrientation === 'landscape'}
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Title Intro + Studio Controls */}
              <div
                className={`${
                  mobileTab === 'controls' ? 'block' : 'hidden lg:block'
                } space-y-6`}
              >
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
                    Современная клавиатура в духе BlackBerry с Material You и ИИ
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl leading-relaxed">
                    Печатайте прямо на экране слева или со своей физической клавиатуры:
                    подтягивайте слова свайпом вверх над клавишами, удаляйте слово целиком
                    свайпом влево и оценивайте контекстный автокоррект с подсказками Gemini.
                  </p>
                </div>

                <StudioControls
                  monetSeed={monetSeed}
                  onSelectMonet={handleSelectMonet}
                  darkMode={darkMode}
                  themeMode={themeMode}
                  onSelectThemeMode={setThemeMode}
                  physicalEmulation={physicalEmulation}
                  onTogglePhysical={() => setPhysicalEmulation((p) => !p)}
                  soundEnabled={soundEnabled}
                  onToggleSound={() => setSoundEnabled((s) => !s)}
                  aiEnabled={aiEnabled}
                  onToggleAi={() => setAiEnabled((a) => !a)}
                  aiTone={aiTone}
                  onSelectAiTone={setAiTone}
                  lang={lang}
                  langSwitchMode={langSwitchMode}
                  onSelectLangSwitchMode={setLangSwitchMode}
                  onToggleLang={handleToggleLang}
                  stats={stats}
                  learnedWords={learnedWords}
                  onAddLearnedWord={handleAddLearnedWordManual}
                  onRemoveLearnedWord={handleRemoveLearnedWord}
                  onClearLearned={() => setLearnedWords([])}
                  externalDictionaries={externalDictionaries}
                  onAddExternalDictionary={handleAddExternalDictionary}
                  onToggleExternalDictionary={handleToggleExternalDictionary}
                  onRemoveExternalDictionary={handleRemoveExternalDictionary}
                  onUpdateExternalDictionaryWords={handleUpdateExternalDictionaryWords}
                  blockedWords={blockedWords}
                  onUnblockWord={handleUnblockWord}
                  onClearBlocked={handleClearBlockedWords}
                  onInsertDemoText={handleInsertDemoText}
                  onTriggerAiRefresh={() =>
                    fetchAiPredictions(
                      textBeforeCursor,
                      currentWord,
                      lang,
                      aiTone,
                      lastIncomingMessage,
                      activeScenario.title,
                      { force: true }
                    )
                  }
                  aiLoading={aiLoading}
                  aiLastStatus={aiLastStatus}
                  onExportProject={handleExportProject}
                  exportingProject={exportingProject}
                  keyboardHeight={keyboardHeight}
                  onChangeKeyboardHeight={setKeyboardHeight}
                  settings={settings}
                  onUpdateSetting={handleUpdateSetting}
                  textShortcuts={textShortcuts}
                  onUpsertTextShortcut={handleUpsertTextShortcut}
                  onRemoveTextShortcut={handleRemoveTextShortcut}
                  onResetTextShortcuts={handleResetTextShortcuts}
                  backupSummary={{
                    learnedWordsCount: learnedWords.length,
                    bigramsCount: Object.values(learnedBigrams).reduce(
                      (acc, m) => acc + Object.keys(m).length,
                      0
                    ),
                    externalDictionariesCount: externalDictionaries.length,
                    blockedWordsCount: blockedWords.length,
                    textShortcutsCount: textShortcuts.length,
                    pinnedClipboardCount: clipboardItems.filter((c) => c.pinned).length,
                    quickPhrasesCount:
                      (quickPhrasesByLang.ru?.length ?? 0) +
                      (quickPhrasesByLang.en?.length ?? 0),
                  }}
                  onExportBackup={handleExportBackup}
                  onPreviewBackup={handlePreviewBackup}
                  onImportBackup={handleImportBackup}
                  previewOrientation={previewOrientation}
                  onChangePreviewOrientation={setPreviewOrientation}
                  activeAppPackage={activeAppPackage}
                  appLayoutProfiles={appLayoutProfiles}
                  onSelectAppPackage={handleSelectAppPackage}
                  onUpdateAppProfile={handleUpdateAppProfile}
                  onRemoveAppProfile={handleRemoveAppProfile}
                  onClearAppProfiles={handleClearAppProfiles}
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
