import React, { useState } from 'react';
import {
  Sliders,
  Sparkles,
  Volume2,
  Vibrate,
  Layers,
  BookText,
  Info,
  RefreshCw,
  ExternalLink,
  FolderGit2,
  CheckCircle2,
  Download,
  Upload,
  ShieldCheck,
  Palette,
  Sun,
  Moon,
  Keyboard,
  VolumeX,
  SlidersHorizontal,
  Check,
} from 'lucide-react';
import {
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
  resolveFlickChipMetrics,
  resolveFormFactorLayout,
  resolveKeyTypography,
  resolveLongPressDelayMs,
  scaleKeyFont,
  type KeySubLabelMode,
  type KeyboardSettings,
} from '../engine/keyboardSettings';
import { parseReleaseNotes } from '../engine/releaseNotes';
import {
  buildTranslatorChain,
  formatTranslatorChainLabel,
  type TranslatorPriority,
} from '../engine/translatorProviders';
import {
  CLIPBOARD_TTL_OPTIONS,
  normalizeClipboardTtlHours,
} from '../engine/clipboardHistory';
import {
  GEMINI_MODEL_OPTIONS,
  formatGeminiModelChainLabel,
  getGeminiModelOption,
} from '../engine/geminiModels';
import type { ExternalDictionary } from '../engine/userDictionary';
import {
  computeKeyboardMetrics,
  MAX_KEYBOARD_HEIGHT,
  MIN_KEYBOARD_HEIGHT,
  type LangSwitchMode,
  type LanguageCode,
} from '../engine/keyboardLayouts';
import {
  MONET_THEMES,
  getContrastRatio,
  hexToHsl,
  hslToHex,
  normalizeAccentHex,
  type MonetSeedId,
  type ThemeVariant,
  type MonetTokens,
} from '../theme/materialYou';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  DEFAULT_GITHUB_REPO,
  isNewerVersion,
  isSafeGithubReleaseUrl,
  normalizeGithubRepo,
} from '../data/appVersion';
import type { TextShortcut } from '../engine/textShortcuts';
import {
  ruPlural,
  type BackupCounts,
  type BackupDiffReport,
  type BackupImportMode,
} from '../engine/backup';
import { DictionaryManagerPanel } from './DictionaryManagerPanel';
import { TextShortcutsPanel } from './TextShortcutsPanel';

type SettingsTab =
  | 'prediction'
  | 'feedback'
  | 'extensions'
  | 'dictionary'
  | 'themes'
  | 'ai'
  | 'about';

export type SettingsAiTone = 'casual' | 'work' | 'concise';

interface BlackBerrySettingsCardProps {
  settings: KeyboardSettings;
  onUpdateSetting: <K extends keyof KeyboardSettings>(
    key: K,
    value: KeyboardSettings[K]
  ) => void;
  monetSeed: MonetSeedId;
  onSelectMonet: (id: MonetSeedId) => void;
  themeMode: ThemeVariant;
  onSelectThemeMode: (mode: ThemeVariant) => void;
  physicalEmulation: boolean;
  onTogglePhysical: () => void;
  keyboardHeight: number;
  onChangeKeyboardHeight: (heightPercent: number) => void;
  lang: LanguageCode;
  langSwitchMode: LangSwitchMode;
  onSelectLangSwitchMode: (mode: LangSwitchMode) => void;
  onToggleLang: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  darkMode: boolean;
  activeTokens: MonetTokens['light'];
  learnedWords: string[];
  onAddLearnedWord: (word: string) => boolean;
  onRemoveLearnedWord: (word: string) => void;
  onClearLearnedWords: () => void;
  externalDictionaries: ExternalDictionary[];
  onAddExternalDictionary: (dict: ExternalDictionary) => void;
  onToggleExternalDictionary: (id: string) => void;
  onRemoveExternalDictionary: (id: string) => void;
  onUpdateExternalDictionaryWords: (id: string, words: string[]) => void;
  blockedWords?: string[];
  onUnblockWord?: (word: string) => void;
  onClearBlockedWords?: () => void;
  aiEnabled: boolean;
  onToggleAi: () => void;
  aiTone: SettingsAiTone;
  onSelectAiTone: (tone: SettingsAiTone) => void;
  onTriggerAiRefresh: () => void;
  aiLoading: boolean;
  onExportProject: () => void;
  exportingProject: boolean;
  textShortcuts: TextShortcut[];
  onUpsertTextShortcut: (trigger: string, replacement: string) => string | null;
  onRemoveTextShortcut: (id: string) => void;
  onResetTextShortcuts: () => void;
  backupSummary: Omit<BackupCounts, 'settingsCount'>;
  onExportBackup: () => BackupCounts;
  onPreviewBackup?: (
    rawJson: string,
    mode: BackupImportMode
  ) => { ok: true; diff: BackupDiffReport } | { ok: false; error: string };
  onImportBackup: (
    rawJson: string,
    mode: BackupImportMode
  ) => { ok: true; counts: BackupCounts } | { ok: false; error: string };
  previewOrientation?: 'portrait' | 'landscape';
  onChangePreviewOrientation?: (orientation: 'portrait' | 'landscape') => void;
}

interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
  accentColor: string;
  darkMode: boolean;
}

const SettingsToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  disabled = false,
  onToggle,
  accentColor,
  darkMode,
}) => (
  <div
    className={`flex items-center justify-between gap-4 py-2 ${
      disabled ? 'opacity-45 pointer-events-none' : ''
    }`}
  >
    <div className="min-w-0">
      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
        {label}
      </div>
      {description && (
        <div className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
          {description}
        </div>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
      style={{
        backgroundColor: checked
          ? accentColor
          : darkMode
            ? '#334155'
            : '#CBD5E1',
      }}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

export const BlackBerrySettingsCard: React.FC<BlackBerrySettingsCardProps> = ({
  settings,
  onUpdateSetting,
  monetSeed,
  onSelectMonet,
  themeMode,
  onSelectThemeMode,
  physicalEmulation,
  onTogglePhysical,
  keyboardHeight,
  onChangeKeyboardHeight,
  lang,
  langSwitchMode,
  onSelectLangSwitchMode,
  onToggleLang,
  soundEnabled,
  onToggleSound,
  darkMode,
  activeTokens,
  learnedWords,
  onAddLearnedWord,
  onRemoveLearnedWord,
  onClearLearnedWords,
  externalDictionaries,
  onAddExternalDictionary,
  onToggleExternalDictionary,
  onRemoveExternalDictionary,
  onUpdateExternalDictionaryWords,
  blockedWords = [],
  onUnblockWord,
  onClearBlockedWords,
  aiEnabled,
  onToggleAi,
  aiTone,
  onSelectAiTone,
  onTriggerAiRefresh,
  aiLoading,
  onExportProject,
  exportingProject,
  textShortcuts,
  onUpsertTextShortcut,
  onRemoveTextShortcut,
  onResetTextShortcuts,
  backupSummary,
  onExportBackup,
  onPreviewBackup,
  onImportBackup,
  previewOrientation = 'portrait',
  onChangePreviewOrientation,
}) => {
  const [tab, setTab] = useState<SettingsTab>('prediction');
  const [accentHexDraft, setAccentHexDraft] = useState<string>(
    settings.customAccentHex || ''
  );
  React.useEffect(() => {
    setAccentHexDraft(settings.customAccentHex || '');
  }, [settings.customAccentHex]);
  const [backupMode, setBackupMode] = useState<BackupImportMode>('merge');
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    rawJson: string;
  } | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    kind: 'idle' | 'ok' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });
  const backupFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingBackupDiff = React.useMemo(() => {
    if (!pendingBackup || !onPreviewBackup) return null;
    const res = onPreviewBackup(pendingBackup.rawJson, backupMode);
    return res.ok ? res.diff : null;
  }, [pendingBackup, backupMode, onPreviewBackup]);
  const [githubRepo, setGithubRepo] = useState<string>(() => {
    try {
      return localStorage.getItem('berrytype_github_repo') || DEFAULT_GITHUB_REPO;
    } catch {
      return DEFAULT_GITHUB_REPO;
    }
  });
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<{
    kind: 'idle' | 'ok' | 'update' | 'error';
    message: string;
    releaseUrl?: string;
    apkUrl?: string;
    tag?: string;
    notes?: string[];
  }>({ kind: 'idle', message: '' });

  const handleRepoChange = (value: string) => {
    setGithubRepo(value);
    try {
      localStorage.setItem('berrytype_github_repo', value);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleCheckUpdate = async () => {
    const repo = normalizeGithubRepo(githubRepo);
    if (!repo) {
      setUpdateStatus({
        kind: 'error',
        message: 'Укажите репозиторий в формате owner/repo (например, ypBa4ev/BerryType).',
      });
      return;
    }
    setCheckingUpdate(true);
    setUpdateStatus({ kind: 'idle', message: 'Проверяем релизы на GitHub…' });
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.status === 404) {
        setUpdateStatus({
          kind: 'ok',
          message: 'Опубликованных релизов пока нет — готовый APK доступен во вкладке GitHub Actions.',
          releaseUrl: `https://github.com/${repo}/actions`,
        });
        return;
      }
      if (!res.ok) {
        setUpdateStatus({
          kind: 'error',
          message: `GitHub API вернул HTTP ${res.status}. Попробуйте позже или откройте Actions.`,
          releaseUrl: `https://github.com/${repo}/actions`,
        });
        return;
      }
      const data = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const tag = data.tag_name?.trim() || '';
      const notes = parseReleaseNotes(typeof data.body === 'string' ? data.body : '', 8);
      const apkAsset = data.assets?.find((a) =>
        typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
      );
      const rawApkUrl = apkAsset?.browser_download_url;
      const safeApkUrl =
        typeof rawApkUrl === 'string' && isSafeGithubReleaseUrl(rawApkUrl)
          ? rawApkUrl
          : undefined;
      const rawReleaseUrl = data.html_url;
      const safeReleaseUrl =
        typeof rawReleaseUrl === 'string' && isSafeGithubReleaseUrl(rawReleaseUrl)
          ? rawReleaseUrl
          : `https://github.com/${repo}/releases`;
      if (tag && isNewerVersion(tag, APP_VERSION)) {
        setUpdateStatus({
          kind: 'update',
          message: `Доступно обновление ${tag} (текущая: v${APP_VERSION}).`,
          releaseUrl: safeReleaseUrl,
          apkUrl: safeApkUrl,
          tag,
          notes,
        });
      } else {
        setUpdateStatus({
          kind: 'ok',
          message: tag
            ? `У вас актуальная версия v${APP_VERSION} (последний релиз: ${tag}).`
            : `У вас актуальная версия v${APP_VERSION}.`,
          releaseUrl: safeReleaseUrl,
          apkUrl: safeApkUrl,
          tag: tag || undefined,
          notes,
        });
      }
    } catch {
      setUpdateStatus({
        kind: 'error',
        message: 'Не удалось связаться с GitHub API. Проверьте подключение к интернету.',
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const normalizedRepoForLink =
    normalizeGithubRepo(githubRepo) || DEFAULT_GITHUB_REPO;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Параметры BlackBerry Keyboard
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Прогнозирование, отклик клавиш, расширения, словари, темы и макет, ИИ и обновления
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Разделы настроек клавиатуры"
          className="flex flex-wrap items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start"
        >
          {(
            [
              { id: 'prediction', label: 'Ввод и авто', icon: Sliders },
              { id: 'feedback', label: 'Отклик', icon: Vibrate },
              { id: 'extensions', label: 'Расширения', icon: Layers },
              { id: 'dictionary', label: 'Словарь', icon: BookText },
              { id: 'themes', label: 'Темы и макет', icon: Palette },
              { id: 'ai', label: 'ИИ', icon: Sparkles },
              { id: 'about', label: 'О приложении', icon: Info },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1 px-2 py-1.5 min-h-[32px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'prediction' && (
        <div
          role="tabpanel"
          aria-label="Прогнозирование и исправление"
          className="divide-y divide-slate-100 dark:divide-slate-800"
        >
          <SettingsToggleRow
            label="Автоисправление"
            description="Исправление слов с ошибками при нажатии клавиши пробела"
            checked={settings.autoCorrect}
            onToggle={() => onUpdateSetting('autoCorrect', !settings.autoCorrect)}
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Заглавные автоматически"
            description="Написание первого слова предложения с заглавной буквы"
            checked={settings.autoCapitalize}
            onToggle={() =>
              onUpdateSetting('autoCapitalize', !settings.autoCapitalize)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Точка по двойному нажатию клавиши пробела"
            description="Добавление точки с пробелом при двойном нажатии клавиши пробела"
            checked={settings.doubleSpacePeriod}
            onToggle={() =>
              onUpdateSetting('doubleSpacePeriod', !settings.doubleSpacePeriod)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Прогнозирование значков эмодзи"
            description="Вывод возможных вариантов предлагаемых значков эмодзи"
            checked={settings.emojiPrediction}
            onToggle={() =>
              onUpdateSetting('emojiPrediction', !settings.emojiPrediction)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Пользовательские словари"
            description="Анализ сообщений и данных для более эффективн. прогнозирования слов"
            checked={settings.userDictionaries}
            onToggle={() =>
              onUpdateSetting('userDictionaries', !settings.userDictionaries)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <div className="py-2 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Личных слов: {learnedWords.length} · Сторонних словарей:{' '}
              {externalDictionaries.filter((d) => d.enabled).length}
              {blockedWords.length > 0 ? ` · Скрытых: ${blockedWords.length}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setTab('dictionary')}
              className="text-xs font-medium hover:underline shrink-0"
              style={{ color: activeTokens.primary }}
            >
              Управление словарями →
            </button>
          </div>
          <SettingsToggleRow
            label="Предлагать имена"
            description="Использование имен из списка контактов для подсказок/исправлений"
            checked={settings.suggestContactNames}
            onToggle={() =>
              onUpdateSetting(
                'suggestContactNames',
                !settings.suggestContactNames
              )
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Движок XT9 (угадывание промахов и биграммы)"
            description="Префиксный поиск с допуском соседних опечаток, запоминание пар слов и поддержка T9"
            checked={settings.xt9Enabled}
            onToggle={() => onUpdateSetting('xt9Enabled', !settings.xt9Enabled)}
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
        </div>
      )}

      {tab === 'feedback' && (
        <div
          role="tabpanel"
          aria-label="Обратная связь по нажатию клавиш"
          className="divide-y divide-slate-100 dark:divide-slate-800"
        >
          <SettingsToggleRow
            label="Вибросигнал"
            checked={settings.hapticEnabled}
            onToggle={() =>
              onUpdateSetting('hapticEnabled', !settings.hapticEnabled)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />

          <div
            className={`pl-3 border-l-2 border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 ${
              !settings.hapticEnabled ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <SettingsToggleRow
              label="Haptic-вибросигнал"
              description="Короткий системный тактильный отклик"
              checked={settings.hapticFeedbackEnabled}
              disabled={!settings.hapticEnabled}
              onToggle={() =>
                onUpdateSetting(
                  'hapticFeedbackEnabled',
                  !settings.hapticFeedbackEnabled
                )
              }
              accentColor={activeTokens.primary}
              darkMode={darkMode}
            />

            <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Продолжительность вибрации
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {settings.hapticDurationMs === 0
                    ? 'Системное по умолчанию'
                    : `${settings.hapticDurationMs} мс`}
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
                {[
                  { val: 0, label: 'По умолч.' },
                  { val: 10, label: '10 мс' },
                  { val: 20, label: '20 мс' },
                  { val: 35, label: '35 мс' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={!settings.hapticEnabled}
                    onClick={() => onUpdateSetting('hapticDurationMs', opt.val)}
                    className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.hapticDurationMs === opt.val
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <SettingsToggleRow
            label="Звук"
            checked={soundEnabled}
            onToggle={onToggleSound}
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />

          <div
            className={`py-2.5 space-y-2 ${
              !soundEnabled ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                <Volume2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span>Громкость звука</span>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                {settings.soundVolume}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              disabled={!soundEnabled}
              value={settings.soundVolume}
              onChange={(e) =>
                onUpdateSetting('soundVolume', Number(e.target.value))
              }
              aria-label="Громкость звука"
              className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
              style={{ accentColor: activeTokens.primary }}
            />
          </div>

          <SettingsToggleRow
            label="Увеличение клавиш"
            checked={settings.keyMagnification}
            onToggle={() =>
              onUpdateSetting('keyMagnification', !settings.keyMagnification)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />

          <div
            className={`py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              !settings.keyMagnification ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Задержка закрытия
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {settings.popupDismissDelayMs === 0
                  ? 'По умолчанию'
                  : `${settings.popupDismissDelayMs} мс`}
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
              {[
                { val: 0, label: 'По умолч.' },
                { val: 60, label: '60 мс' },
                { val: 120, label: '120 мс' },
                { val: 200, label: '200 мс' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => onUpdateSetting('popupDismissDelayMs', opt.val)}
                  className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.popupDismissDelayMs === opt.val
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div
            data-testid="settings-long-press-delay"
            className="py-2.5 space-y-2"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Задержка долгого нажатия
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Сейчас: {resolveLongPressDelayMs(settings.longPressDelayMs)} мс · для доп. символов, Caps Lock и удаления
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto flex-wrap">
                {[250, 320, 380, 480, 600].map((ms) => {
                  const active = resolveLongPressDelayMs(settings.longPressDelayMs) === ms;
                  return (
                    <button
                      key={ms}
                      type="button"
                      data-testid={`settings-long-press-${ms}`}
                      aria-pressed={active}
                      onClick={() => onUpdateSetting('longPressDelayMs', ms)}
                      className={`px-2 py-1 rounded-lg text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ms} мс
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {LONG_PRESS_DELAY_MIN}
              </span>
              <input
                type="range"
                data-testid="settings-long-press-slider"
                min={LONG_PRESS_DELAY_MIN}
                max={LONG_PRESS_DELAY_MAX}
                step={10}
                value={resolveLongPressDelayMs(settings.longPressDelayMs)}
                onChange={(e) =>
                  onUpdateSetting('longPressDelayMs', Number(e.target.value))
                }
                aria-label="Задержка долгого нажатия (мс)"
                className="flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                style={{ accentColor: activeTokens.primary }}
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {LONG_PRESS_DELAY_MAX} мс
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'extensions' && (
        <div
          role="tabpanel"
          aria-label="Расширения клавиатуры"
          className="divide-y divide-slate-100 dark:divide-slate-800"
        >
          <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Режим раскладки
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {settings.keyboardLayoutMode === 't9'
                  ? 'Классическая цифровая сетка T9 (3×4) с угадыванием слов'
                  : 'Полная QWERTY / ЙЦУКЕН клавиатура с XT9 и свайпами'}
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
              {(
                [
                  { id: 'qwerty', label: 'QWERTY' },
                  { id: 't9', label: 'T9 (3×4)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`settings-layout-${opt.id}`}
                  aria-pressed={settings.keyboardLayoutMode === opt.id}
                  onClick={() => onUpdateSetting('keyboardLayoutMode', opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.keyboardLayoutMode === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <SettingsToggleRow
            label="Непрерывный ввод свайпом (Glide Typing)"
            description="Ввод слов скольжением пальца по буквам поверх XT9 (удаление слова свайпом влево — с Backspace)"
            checked={settings.glideTypingEnabled}
            onToggle={() =>
              onUpdateSetting('glideTypingEnabled', !settings.glideTypingEnabled)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Переводчик RU ↔ EN в панели инструментов"
            description="Показывать кнопку быстрого перевода текста прямо над клавиатурой"
            checked={settings.translatorEnabled}
            onToggle={() =>
              onUpdateSetting('translatorEnabled', !settings.translatorEnabled)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          {settings.translatorEnabled && (
            <div
              data-testid="translator-providers-panel"
              className="my-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/45 px-3 py-2.5 space-y-2"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Приоритет движков перевода
                  </div>
                  <div
                    data-testid="translator-chain-summary"
                    className="text-[11px] text-slate-500 dark:text-slate-400"
                  >
                    Порядок (Android):{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {formatTranslatorChainLabel(
                        buildTranslatorChain(settings, {
                          platform: 'android',
                          aiAllowed: true,
                          hasGeminiKey: true,
                        })
                      )}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'ai_first', label: 'Сначала ИИ' },
                      { id: 'online_first', label: 'Сначала Google' },
                      { id: 'offline_first', label: 'Сначала офлайн' },
                    ] as Array<{ id: TranslatorPriority; label: string }>
                  ).map((opt) => {
                    const active = settings.translatorPriority === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`translator-priority-${opt.id}`}
                        aria-pressed={active}
                        onClick={() =>
                          onUpdateSetting('translatorPriority', opt.id)
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'border-transparent'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        style={
                          active
                            ? { backgroundColor: activeTokens.primary, color: activeTokens.onPrimary }
                            : undefined
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                <SettingsToggleRow
                  label="Gemini ИИ"
                  description="Перевод с учётом тона, цифр и эмодзи (при наличии API-ключа)"
                  checked={settings.translatorAiEnabled}
                  onToggle={() =>
                    onUpdateSetting('translatorAiEnabled', !settings.translatorAiEnabled)
                  }
                  accentColor={activeTokens.primary}
                  darkMode={darkMode}
                />
                <SettingsToggleRow
                  label="Google Переводчик онлайн (без ключа)"
                  description="Быстрый неофициальный endpoint translate.googleapis.com как основной или резервный вариант"
                  checked={settings.translatorGoogleWebEnabled}
                  onToggle={() =>
                    onUpdateSetting(
                      'translatorGoogleWebEnabled',
                      !settings.translatorGoogleWebEnabled
                    )
                  }
                  accentColor={activeTokens.primary}
                  darkMode={darkMode}
                />
                <SettingsToggleRow
                  label="ML Kit офлайн (только Android APK)"
                  description="Локальный перевод на устройстве без сети и ключей (потребует разовой загрузки пакетов RU/EN ~30 МБ)"
                  checked={settings.translatorMlKitEnabled}
                  onToggle={() =>
                    onUpdateSetting('translatorMlKitEnabled', !settings.translatorMlKitEnabled)
                  }
                  accentColor={activeTokens.primary}
                  darkMode={darkMode}
                />
                <SettingsToggleRow
                  label="Кнопка «Открыть в Google Переводчике»"
                  description="Запасной переход в приложение/сайт Google Переводчика прямо из шторки"
                  checked={settings.translatorExternalIntentEnabled}
                  onToggle={() =>
                    onUpdateSetting(
                      'translatorExternalIntentEnabled',
                      !settings.translatorExternalIntentEnabled
                    )
                  }
                  accentColor={activeTokens.primary}
                  darkMode={darkMode}
                />
              </div>
            </div>
          )}
          <SettingsToggleRow
            label="Постоянный верхний ряд цифр (1–0)"
            description="Закрепить компактный ряд цифр над буквами без свайпа вниз"
            checked={settings.numberRowEnabled}
            onToggle={() =>
              onUpdateSetting('numberRowEnabled', !settings.numberRowEnabled)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Режим одной рукой
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {settings.oneHandedMode === 'off'
                  ? 'Полная ширина экрана'
                  : settings.oneHandedMode === 'left'
                    ? 'Сдвиг клавиатуры влево'
                    : 'Сдвиг клавиатуры вправо'}
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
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
                  data-testid={`settings-one-handed-${opt.id}`}
                  aria-pressed={settings.oneHandedMode === opt.id}
                  onClick={() => onUpdateSetting('oneHandedMode', opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.oneHandedMode === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Чувствительность свайпов
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {settings.swipeSensitivity === 'high'
                  ? 'Короткие быстрые свайпы (лёгкий флик и трекпад)'
                  : settings.swipeSensitivity === 'low'
                    ? 'Длиннее пороги — меньше случайных срабатываний'
                    : 'Сбалансированная дистанция свайпов по умолчанию'}
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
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
                  data-testid={`settings-swipe-sens-${opt.id}`}
                  aria-pressed={settings.swipeSensitivity === opt.id}
                  onClick={() => onUpdateSetting('swipeSensitivity', opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.swipeSensitivity === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <SettingsToggleRow
            label="Отображать быстрые режимы над клавиатурой"
            description="Быстрый доступ к эмодзи, режиму диктовки, выбору текста и буферу обмена"
            checked={settings.showQuickModesBar}
            onToggle={() =>
              onUpdateSetting('showQuickModesBar', !settings.showQuickModesBar)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <SettingsToggleRow
            label="Проведите пальцем по клавиатуре, чтобы использовать.."
            description="Передвиньте виртуальную клавиатуру влево или вправо, чтобы получить доступ к цифровой панели и быстрым фразам."
            checked={settings.swipeExtensionsEnabled}
            onToggle={() =>
              onUpdateSetting(
                'swipeExtensionsEnabled',
                !settings.swipeExtensionsEnabled
              )
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <div className="py-2">
            <SettingsToggleRow
              label="Текстовые сокращения (автозамена)"
              description="Подстановка текста по короткому триггеру и пробелу (например: почт → e-mail, тел → номер)"
              checked={settings.textShortcutsEnabled}
              onToggle={() =>
                onUpdateSetting(
                  'textShortcutsEnabled',
                  !settings.textShortcutsEnabled
                )
              }
              accentColor={activeTokens.primary}
              darkMode={darkMode}
            />
            <TextShortcutsPanel
              shortcuts={textShortcuts}
              enabled={settings.textShortcutsEnabled}
              accentColor={activeTokens.primary}
              onUpsert={onUpsertTextShortcut}
              onRemove={onRemoveTextShortcut}
              onResetDefaults={onResetTextShortcuts}
            />
          </div>
          <div className="py-2.5 space-y-2.5" data-testid="clipboard-privacy-settings">
            <SettingsToggleRow
              label="Не запоминать коды и номера карт"
              description="Автоматически пропускает одноразовые 2FA/SMS-коды и номера карт при копировании"
              checked={settings.clipboardFilterSensitive}
              onToggle={() =>
                onUpdateSetting(
                  'clipboardFilterSensitive',
                  !settings.clipboardFilterSensitive
                )
              }
              accentColor={activeTokens.primary}
              darkMode={darkMode}
            />
            <div className="space-y-1.5 px-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-medium ${
                    darkMode ? 'text-slate-200' : 'text-slate-800'
                  }`}
                >
                  Автоочистка незакреплённого буфера
                </span>
                <span
                  className={`text-[11px] ${
                    darkMode ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {(() => {
                    const ttl = normalizeClipboardTtlHours(
                      settings.clipboardTtlHours
                    );
                    const match = CLIPBOARD_TTL_OPTIONS.find(
                      (o) => o.hours === ttl
                    );
                    return match ? match.label : '24 ч';
                  })()}
                </span>
              </div>
              <div
                className="flex flex-wrap gap-1.5"
                role="radiogroup"
                aria-label="Срок хранения незакреплённого буфера обмена"
              >
                {CLIPBOARD_TTL_OPTIONS.map((opt) => {
                  const active =
                    normalizeClipboardTtlHours(settings.clipboardTtlHours) ===
                    opt.hours;
                  return (
                    <button
                      key={opt.hours}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`clipboard-ttl-${opt.hours}`}
                      onClick={() =>
                        onUpdateSetting('clipboardTtlHours', opt.hours)
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'border-transparent'
                          : darkMode
                          ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: activeTokens.primary,
                              color: activeTokens.onPrimary,
                            }
                          : undefined
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p
                className={`text-[11px] ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Закреплённые шаблоны хранятся бессрочно и не удаляются автоматически.
              </p>
            </div>
          </div>
          <div className="pt-2.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Sliders className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Свайп вправо по клавишам открывает цифровую панель, переключатель под строкой подсказок открывает быстрые фразы.
            </span>
          </div>
        </div>
      )}

      {tab === 'dictionary' && (
        <DictionaryManagerPanel
          learnedWords={learnedWords}
          onAddLearnedWord={onAddLearnedWord}
          onRemoveLearnedWord={onRemoveLearnedWord}
          onClearLearnedWords={onClearLearnedWords}
          externalDictionaries={externalDictionaries}
          onAddExternalDictionary={onAddExternalDictionary}
          onToggleExternalDictionary={onToggleExternalDictionary}
          onRemoveExternalDictionary={onRemoveExternalDictionary}
          onUpdateExternalDictionaryWords={onUpdateExternalDictionaryWords}
          blockedWords={blockedWords}
          onUnblockWord={onUnblockWord}
          onClearBlockedWords={onClearBlockedWords}
          accentColor={activeTokens.primary}
          darkMode={darkMode}
        />
      )}

      {tab === 'themes' && (() => {
        const heightMetrics = computeKeyboardMetrics(keyboardHeight);
        return (
          <div
            role="tabpanel"
            aria-label="Темы оформления и макет клавиатуры"
            className="space-y-4 py-1"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Динамическая тема Material You
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Палитра Monet синхронизирует клавиши, лады и подсказки с обоями Android
                </div>
              </div>
              <div
                role="group"
                aria-label="Тема оформления"
                className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto"
              >
                {(
                  [
                    { id: 'light', label: 'Светлая', icon: Sun },
                    { id: 'dark', label: 'Тёмная', icon: Moon },
                    { id: 'amoled', label: 'AMOLED', icon: null },
                  ] as const
                ).map((opt) => {
                  const active = themeMode === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`theme-mode-${opt.id}`}
                      aria-pressed={active}
                      onClick={() => onSelectThemeMode(opt.id)}
                      className={`flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? opt.id === 'amoled'
                            ? 'bg-black text-white shadow-sm ring-1 ring-white/25'
                            : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {Icon && <Icon className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {(Object.keys(MONET_THEMES) as MonetSeedId[]).map((seedId) => {
                const theme = MONET_THEMES[seedId];
                const active = monetSeed === seedId;
                return (
                  <button
                    key={seedId}
                    type="button"
                    data-testid={`monet-seed-${seedId}`}
                    onClick={() => onSelectMonet(seedId)}
                    aria-pressed={active}
                    className={`flex flex-col items-center gap-1.5 py-2.5 px-2 min-h-[44px] rounded-2xl border transition-all ${
                      active
                        ? 'border-slate-900 dark:border-slate-100 bg-slate-100 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full border border-black/15"
                      style={{ backgroundColor: theme.swatchHex }}
                    />
                    <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate max-w-full">
                      {theme.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Ручной акцент-цвет поверх Monet */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Ручной акцент поверх Monet
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Перекрывает акцент выбранной темы Monet. Выбор другой темы Monet сбрасывает ручной акцент
                  </div>
                </div>
                {normalizeAccentHex(settings.customAccentHex) && (
                  <button
                    type="button"
                    data-testid="custom-accent-reset"
                    onClick={() => {
                      setAccentHexDraft('');
                      onUpdateSetting('customAccentHex', '');
                    }}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2.5 py-1 rounded-lg border border-slate-300/80 dark:border-slate-600 bg-white dark:bg-slate-800 shrink-0"
                  >
                    Сбросить
                  </button>
                )}
              </div>

              {(() => {
                const normalizedCurrent = normalizeAccentHex(settings.customAccentHex);
                const fallbackHex = MONET_THEMES[monetSeed].swatchHex;
                const effectiveHex = normalizedCurrent ?? fallbackHex;
                const hsl = hexToHsl(effectiveHex) ?? { h: 150, s: 85, l: 48 };
                const sliderSat = hsl.s < 12 ? 90 : hsl.s;
                const contrast = getContrastRatio(activeTokens.primary, activeTokens.onPrimary);
                const usesDarkText = activeTokens.onPrimary.toUpperCase() === '#111315' ||
                  getContrastRatio(activeTokens.onPrimary, '#000000') < 2.2;
                const hueTrack =
                  'linear-gradient(90deg, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)';
                const lightnessTrack = `linear-gradient(90deg, ${hslToHex(
                  hsl.h,
                  sliderSat,
                  15
                )} 0%, ${hslToHex(hsl.h, sliderSat, 50)} 50%, ${hslToHex(
                  hsl.h,
                  sliderSat,
                  92
                )} 100%)`;

                return (
                  <>
                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                          <label htmlFor="custom-accent-hue">Оттенок</label>
                          <span className="font-mono tabular-nums">{hsl.h}°</span>
                        </div>
                        <input
                          id="custom-accent-hue"
                          type="range"
                          min={0}
                          max={360}
                          value={hsl.h}
                          data-testid="custom-accent-hue-slider"
                          aria-label="Оттенок ручного акцента"
                          onChange={(e) => {
                            const nextHue = Number(e.target.value);
                            const nextLight = Math.max(15, Math.min(92, hsl.l));
                            const nextHex = hslToHex(nextHue, sliderSat, nextLight);
                            setAccentHexDraft(nextHex);
                            onUpdateSetting('customAccentHex', nextHex);
                          }}
                          style={{ background: hueTrack }}
                          className="w-full h-3 rounded-full appearance-none cursor-pointer border border-black/10 dark:border-white/15 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-slate-900 [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-slate-900 [&::-moz-range-thumb]:shadow-sm"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                          <label htmlFor="custom-accent-lightness">Яркость</label>
                          <span className="font-mono tabular-nums">{hsl.l}%</span>
                        </div>
                        <input
                          id="custom-accent-lightness"
                          type="range"
                          min={15}
                          max={92}
                          value={Math.max(15, Math.min(92, hsl.l))}
                          data-testid="custom-accent-lightness-slider"
                          aria-label="Яркость ручного акцента"
                          onChange={(e) => {
                            const nextLight = Number(e.target.value);
                            const nextHex = hslToHex(hsl.h, sliderSat, nextLight);
                            setAccentHexDraft(nextHex);
                            onUpdateSetting('customAccentHex', nextHex);
                          }}
                          style={{ background: lightnessTrack }}
                          className="w-full h-3 rounded-full appearance-none cursor-pointer border border-black/10 dark:border-white/15 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-slate-900 [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-slate-900 [&::-moz-range-thumb]:shadow-sm"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                      <div className="flex items-center gap-2">
                        <label
                          className="relative w-9 h-9 rounded-xl border border-slate-300 dark:border-slate-600 overflow-hidden shrink-0 cursor-pointer"
                          title="Выбрать произвольный акцент"
                        >
                          <input
                            type="color"
                            aria-label="Выбрать произвольный акцент-цвет"
                            data-testid="custom-accent-color-picker"
                            value={effectiveHex}
                            onChange={(e) => {
                              const next = normalizeAccentHex(e.target.value);
                              if (next) {
                                setAccentHexDraft(next);
                                onUpdateSetting('customAccentHex', next);
                              }
                            }}
                            className="absolute -inset-2 w-14 h-14 cursor-pointer border-0 p-0"
                          />
                        </label>
                        <input
                          type="text"
                          value={accentHexDraft}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAccentHexDraft(val);
                            if (val.trim() === '') {
                              onUpdateSetting('customAccentHex', '');
                              return;
                            }
                            const normalized = normalizeAccentHex(val);
                            if (normalized && val.trim().replace(/^#/, '').length === 6) {
                              onUpdateSetting('customAccentHex', normalized);
                            }
                          }}
                          onBlur={() => {
                            const normalized = normalizeAccentHex(accentHexDraft);
                            if (accentHexDraft.trim() === '') {
                              setAccentHexDraft('');
                              onUpdateSetting('customAccentHex', '');
                            } else if (normalized) {
                              setAccentHexDraft(normalized);
                              onUpdateSetting('customAccentHex', normalized);
                            } else {
                              setAccentHexDraft(normalizedCurrent ?? '');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const normalized = normalizeAccentHex(accentHexDraft);
                              if (normalized) {
                                setAccentHexDraft(normalized);
                                onUpdateSetting('customAccentHex', normalized);
                              }
                            }
                          }}
                          placeholder="#RRGGBB (из Monet)"
                          aria-label="HEX код ручного акцента"
                          data-testid="custom-accent-hex-input"
                          className="w-40 px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/50"
                        />
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-1.5"
                        aria-label="Превью контраста акцента"
                        data-testid="custom-accent-preview"
                      >
                        <span
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                          style={{
                            backgroundColor: activeTokens.primary,
                            color: activeTokens.onPrimary,
                          }}
                        >
                          {normalizedCurrent ? 'Свой акцент' : 'Monet'}
                        </span>
                        <span
                          className="px-2 py-1 rounded-lg text-[11px] font-medium"
                          style={{
                            backgroundColor: activeTokens.primaryContainer,
                            color: activeTokens.onPrimaryContainer,
                          }}
                        >
                          Подсказка
                        </span>
                      </div>
                    </div>

                    <div
                      className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums"
                      data-testid="custom-accent-contrast-info"
                    >
                      WCAG {contrast.toFixed(1)}:1 ·{' '}
                      {usesDarkText ? 'автоподбор: тёмный текст' : 'автоподбор: светлый текст'}
                    </div>
                  </>
                );
              })()}
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Tactile & Sound Toggles */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 py-1">
                <div className="flex items-start gap-3">
                  <Keyboard className="w-5 h-5 mt-0.5 text-slate-600 dark:text-slate-300 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Физическая эмуляция клавиш
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Металлические лады (frets) и объёмный ход нажатия в стиле BlackBerry Key2
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={physicalEmulation}
                  aria-label="Переключить физическую эмуляцию клавиш"
                  onClick={onTogglePhysical}
                  className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
                  style={{
                    backgroundColor: physicalEmulation
                      ? activeTokens.primary
                      : darkMode
                        ? '#334155'
                        : '#CBD5E1',
                  }}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      physicalEmulation ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 py-1">
                <div className="flex items-start gap-3">
                  {soundEnabled ? (
                    <Volume2 className="w-5 h-5 mt-0.5 text-slate-600 dark:text-slate-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-5 h-5 mt-0.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Звук механического щелчка
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Синтез тактильного отклика мембранно-купольного переключателя
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  aria-label="Переключить звук механического щелчка"
                  onClick={onToggleSound}
                  className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
                  style={{
                    backgroundColor: soundEnabled
                      ? activeTokens.primary
                      : darkMode
                        ? '#334155'
                        : '#CBD5E1',
                  }}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      soundEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Keyboard Height & Key Scaling Control */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-3">
                  <SlidersHorizontal
                    className="w-5 h-5 mt-0.5 text-slate-600 dark:text-slate-300 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Высота клавиатуры и размер клавиш
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Клавиша {heightMetrics.keyHeightPx} px · буква {heightMetrics.letterFontPx} px · доп. символы {heightMetrics.altFontPx} px
                    </div>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Пресеты высоты клавиатуры"
                  className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto"
                >
                  {(
                    [
                      { val: 85, label: 'Компакт' },
                      { val: 100, label: 'Стандарт' },
                      { val: 120, label: 'Крупная' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      aria-pressed={keyboardHeight === preset.val}
                      onClick={() => onChangeKeyboardHeight(preset.val)}
                      className={`px-2.5 py-1.5 min-h-[32px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        keyboardHeight === preset.val
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pl-8">
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {MIN_KEYBOARD_HEIGHT}%
                </span>
                <input
                  type="range"
                  min={MIN_KEYBOARD_HEIGHT}
                  max={MAX_KEYBOARD_HEIGHT}
                  step={5}
                  value={keyboardHeight}
                  onChange={(e) => onChangeKeyboardHeight(Number(e.target.value))}
                  aria-label="Высота клавиатуры (%)"
                  className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                  style={{ accentColor: activeTokens.primary }}
                />
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 min-w-[40px] text-right">
                  {keyboardHeight}%
                </span>
              </div>
            </div>

            {/* Landscape Compact & Split Layout Controls */}
            {(() => {
              const ff = resolveFormFactorLayout(settings, {
                isLandscape: previewOrientation === 'landscape',
                isWideScreen: previewOrientation === 'landscape',
              });
              return (
                <div
                  data-testid="form-factor-settings"
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Альбомная ориентация и Split-раскладка
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {ff.compactLandscape && ff.splitActive
                          ? `Сейчас: компактная + split (зазор ${ff.splitGapPx} px)`
                          : ff.compactLandscape
                            ? 'Сейчас: компактный режим для альбомной ориентации'
                            : ff.splitActive
                              ? `Сейчас: split-раскладка (зазор ${ff.splitGapPx} px)`
                              : 'Сейчас: стандартная портретная раскладка'}
                      </div>
                    </div>
                    {onChangePreviewOrientation && (
                      <div
                        role="group"
                        aria-label="Ориентация предпросмотра"
                        className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto"
                      >
                        {(
                          [
                            { id: 'portrait', label: 'Портрет' },
                            { id: 'landscape', label: 'Альбом' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`settings-preview-orient-${opt.id}`}
                            aria-pressed={previewOrientation === opt.id}
                            onClick={() => onChangePreviewOrientation(opt.id)}
                            className={`px-2.5 py-1 min-h-[30px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                              previewOrientation === opt.id
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        Компактный режим (альбомная)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Снижает высоту клавиш и панелей, освобождая экран в landscape
                      </div>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto">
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
                          data-testid={`settings-landscape-compact-${opt.id}`}
                          aria-pressed={settings.landscapeCompactMode === opt.id}
                          onClick={() => onUpdateSetting('landscapeCompactMode', opt.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.landscapeCompactMode === opt.id
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        Split-раскладка (планшет / альбом)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {settings.keyboardLayoutMode === 't9'
                          ? 'Не применяется к сетке T9 (3×4)'
                          : 'Разделяет клавиши на две половины под большие пальцы (включая пробел)'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto">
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
                          data-testid={`settings-split-layout-${opt.id}`}
                          aria-pressed={settings.splitLayoutMode === opt.id}
                          onClick={() => {
                            onUpdateSetting('splitLayoutMode', opt.id);
                            if (opt.id === 'on' && settings.oneHandedMode !== 'off') {
                              onUpdateSetting('oneHandedMode', 'off');
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            settings.splitLayoutMode === opt.id
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.splitLayoutMode !== 'off' && (
                    <div className="flex items-center gap-3 pt-0.5">
                      <span className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        Зазор Split
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {SPLIT_GAP_MIN}
                      </span>
                      <input
                        type="range"
                        data-testid="settings-split-gap-slider"
                        min={SPLIT_GAP_MIN}
                        max={SPLIT_GAP_MAX}
                        step={4}
                        value={settings.splitGapPx}
                        onChange={(e) =>
                          onUpdateSetting('splitGapPx', Number(e.target.value))
                        }
                        aria-label="Зазор между половинами split-раскладки"
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                        style={{ accentColor: activeTokens.primary }}
                      />
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 min-w-[46px] text-right">
                        {settings.splitGapPx} px
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Floating Prediction Card Appearance & Size Controls */}
            {(() => {
              const previewChip = resolveFlickChipMetrics(
                settings,
                heightMetrics.flickFontPx
              );
              const hasCustomChip =
                settings.flickChipFontSize > 0 ||
                settings.flickChipWidthPx > 0 ||
                settings.flickChipHeightPx > 0 ||
                settings.flickChipOutlined;
              const chipAccent = activeTokens.flickBg;
              return (
                <div
                  data-testid="flick-chip-settings"
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Карточка предиктивного ввода
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Размер шрифта, габариты и контурный режим плашки над клавишей
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div
                        data-testid="flick-chip-preview"
                        className="flex items-center justify-center min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700"
                        style={{ backgroundColor: activeTokens.keyboardBg }}
                      >
                        <div
                          className={`inline-flex items-center justify-center rounded-[6px] font-semibold leading-none whitespace-nowrap text-center ${
                            previewChip.widthPx ? 'px-[4px] overflow-hidden' : 'px-[8px]'
                          } ${previewChip.heightPx ? 'py-0' : 'py-[2px]'} ${
                            previewChip.outlined ? 'shadow-none border-[1.5px]' : 'shadow'
                          }`}
                          style={{
                            fontSize: `${previewChip.fontSizePx}px`,
                            width: previewChip.widthPx ? `${previewChip.widthPx}px` : undefined,
                            height: previewChip.heightPx ? `${previewChip.heightPx}px` : undefined,
                            backgroundColor: previewChip.outlined ? 'transparent' : chipAccent,
                            borderColor: previewChip.outlined ? chipAccent : undefined,
                            color: previewChip.outlined ? chipAccent : activeTokens.flickText,
                          }}
                        >
                          <span className={previewChip.widthPx ? 'truncate max-w-full' : undefined}>
                            Привет
                          </span>
                        </div>
                      </div>

                      {hasCustomChip && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSetting('flickChipFontSize', 0);
                            onUpdateSetting('flickChipWidthPx', 0);
                            onUpdateSetting('flickChipHeightPx', 0);
                            onUpdateSetting('flickChipOutlined', false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Сбросить
                        </button>
                      )}
                    </div>
                  </div>

                  <SettingsToggleRow
                    label="Прозрачная карточка (только рамка)"
                    description="Убирает заливку и тень, оставляя контур и читаемый текст"
                    checked={settings.flickChipOutlined}
                    onToggle={() =>
                      onUpdateSetting(
                        'flickChipOutlined',
                        !settings.flickChipOutlined
                      )
                    }
                    accentColor={activeTokens.primary}
                    darkMode={darkMode}
                  />

                  <div className="space-y-2.5">
                    {/* Font size */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Размер шрифта
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {settings.flickChipFontSize > 0
                              ? `${previewChip.fontSizePx} px`
                              : `Авто (${heightMetrics.flickFontPx} px)`}
                          </span>
                          {settings.flickChipFontSize > 0 && (
                            <button
                              type="button"
                              onClick={() => onUpdateSetting('flickChipFontSize', 0)}
                              className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              Авто
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={FLICK_CHIP_FONT_MIN}
                        max={FLICK_CHIP_FONT_MAX}
                        step={1}
                        value={previewChip.fontSizePx}
                        onChange={(e) =>
                          onUpdateSetting('flickChipFontSize', Number(e.target.value))
                        }
                        aria-label="Размер шрифта карточки предиктивного ввода"
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                        style={{ accentColor: activeTokens.primary }}
                      />
                    </div>

                    {/* Width / Length */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Длина карточки
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {previewChip.widthPx ? `${previewChip.widthPx} px` : 'Авто'}
                          </span>
                          {previewChip.widthPx && (
                            <button
                              type="button"
                              onClick={() => onUpdateSetting('flickChipWidthPx', 0)}
                              className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              Авто
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={FLICK_CHIP_WIDTH_MIN}
                        max={FLICK_CHIP_WIDTH_MAX}
                        step={4}
                        value={previewChip.widthPx ?? 84}
                        onChange={(e) =>
                          onUpdateSetting('flickChipWidthPx', Number(e.target.value))
                        }
                        aria-label="Длина карточки предиктивного ввода"
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                        style={{ accentColor: activeTokens.primary }}
                      />
                    </div>

                    {/* Height */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Высота карточки
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {previewChip.heightPx ? `${previewChip.heightPx} px` : 'Авто'}
                          </span>
                          {previewChip.heightPx && (
                            <button
                              type="button"
                              onClick={() => onUpdateSetting('flickChipHeightPx', 0)}
                              className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              Авто
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={FLICK_CHIP_HEIGHT_MIN}
                        max={FLICK_CHIP_HEIGHT_MAX}
                        step={2}
                        value={previewChip.heightPx ?? 22}
                        onChange={(e) =>
                          onUpdateSetting('flickChipHeightPx', Number(e.target.value))
                        }
                        aria-label="Высота карточки предиктивного ввода"
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                        style={{ accentColor: activeTokens.primary }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Key Font & Engraving Labels (Separate from Prediction Card) */}
            {(() => {
              const keyTypo = resolveKeyTypography(settings);
              const hasCustomKeyTypo =
                keyTypo.fontScalePercent !== 100 ||
                keyTypo.subLabelFontPercent !== 100 ||
                keyTypo.subLabelMode !== 'both' ||
                keyTypo.bold;
              const subModeOptions: ReadonlyArray<{ id: KeySubLabelMode; label: string }> = [
                { id: 'both', label: 'Все (RU+EN)' },
                { id: 'primary', label: 'Только язык' },
                { id: 'digits', label: 'Минимум' },
              ];
              return (
                <div
                  data-testid="key-typography-settings"
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Шрифт и подписи клавиш
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Отдельно от карточки предикта — удобно для двойной гравировки T9 (RU + EN)
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div
                        data-testid="key-typography-preview"
                        className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700"
                        style={{ backgroundColor: activeTokens.keyboardBg }}
                      >
                        {/* QWERTY preview key */}
                        <div
                          className="relative w-10 h-10 rounded-lg border flex items-center justify-center overflow-hidden"
                          style={{
                            backgroundColor: activeTokens.keyBg,
                            borderColor: activeTokens.keyBorder,
                            color: activeTokens.keyText,
                          }}
                        >
                          {keyTypo.showQwertyAltLabels ? (
                            <span
                              className="absolute top-[2px] right-[3px] font-medium leading-none"
                              style={{
                                color: activeTokens.keySubText,
                                fontSize: `${scaleKeyFont(
                                  heightMetrics.altFontPx,
                                  keyTypo.subLabelScale,
                                  6.5,
                                  13
                                )}px`,
                              }}
                            >
                              @
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="absolute top-[3px] right-[4px] w-[3px] h-[3px] rounded-full opacity-60"
                              style={{ backgroundColor: activeTokens.keySubText }}
                            />
                          )}
                          <span
                            className={`${keyTypo.bold ? 'font-bold' : 'font-medium'} leading-none`}
                            style={{
                              fontSize: `${scaleKeyFont(
                                heightMetrics.letterFontPx,
                                keyTypo.fontScale,
                                11,
                                23
                              )}px`,
                            }}
                          >
                            А
                          </span>
                        </div>

                        {/* T9 preview key */}
                        <div
                          className="min-w-[66px] h-10 px-1.5 rounded-lg border flex flex-col items-center justify-center overflow-hidden"
                          style={{
                            backgroundColor: activeTokens.keyBg,
                            borderColor: activeTokens.keyBorder,
                            color: activeTokens.keyText,
                          }}
                        >
                          {!keyTypo.showT9PrimaryLetters ? (
                            <span
                              className="font-bold font-mono tabular-nums leading-none"
                              style={{
                                fontSize: `${scaleKeyFont(16.5, keyTypo.fontScale, 12, 23)}px`,
                              }}
                            >
                              2
                            </span>
                          ) : (
                            <>
                              <div className="flex items-baseline gap-1 leading-none whitespace-nowrap">
                                <span
                                  className="font-bold font-mono tabular-nums"
                                  style={{
                                    fontSize: `${scaleKeyFont(
                                      keyTypo.showT9SecondaryLegend ? 12.5 : 13.5,
                                      keyTypo.fontScale,
                                      9.5,
                                      18
                                    )}px`,
                                  }}
                                >
                                  2
                                </span>
                                <span
                                  className={`${keyTypo.bold ? 'font-bold' : 'font-semibold'} tracking-tight`}
                                  style={{
                                    fontSize: `${scaleKeyFont(
                                      keyTypo.showT9SecondaryLegend ? 10.5 : 11.5,
                                      keyTypo.fontScale,
                                      8,
                                      15.5
                                    )}px`,
                                  }}
                                >
                                  АБВГ
                                </span>
                              </div>
                              {keyTypo.showT9SecondaryLegend && (
                                <span
                                  className="mt-[2px] font-medium leading-none opacity-80"
                                  style={{
                                    color: activeTokens.keySubText,
                                    fontSize: `${scaleKeyFont(9.5, keyTypo.subLabelScale, 7, 13)}px`,
                                  }}
                                >
                                  abc
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {hasCustomKeyTypo && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSetting('keyFontSizePercent', 100);
                            onUpdateSetting('keySubLabelFontPercent', 100);
                            onUpdateSetting('keySubLabelMode', 'both');
                            onUpdateSetting('keyFontBold', false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Сбросить
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Sub-label mode */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Подписи и гравировка
                    </div>
                    <div
                      role="group"
                      aria-label="Режим подписей клавиш"
                      className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto"
                    >
                      {subModeOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`key-sublabel-mode-${opt.id}`}
                          aria-pressed={keyTypo.subLabelMode === opt.id}
                          onClick={() => onUpdateSetting('keySubLabelMode', opt.id)}
                          className={`px-2.5 py-1.5 min-h-[32px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            keyTypo.subLabelMode === opt.id
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SettingsToggleRow
                    label="Жирный шрифт клавиш"
                    description="Повышает читаемость букв и цифр на компактных экранах"
                    checked={keyTypo.bold}
                    onToggle={() => onUpdateSetting('keyFontBold', !keyTypo.bold)}
                    accentColor={activeTokens.primary}
                    darkMode={darkMode}
                  />

                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Размер шрифта клавиш
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {keyTypo.fontScalePercent}%
                          </span>
                          {keyTypo.fontScalePercent !== 100 && (
                            <button
                              type="button"
                              onClick={() => onUpdateSetting('keyFontSizePercent', 100)}
                              className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              100%
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={KEY_FONT_SCALE_MIN}
                        max={KEY_FONT_SCALE_MAX}
                        step={5}
                        value={keyTypo.fontScalePercent}
                        onChange={(e) =>
                          onUpdateSetting('keyFontSizePercent', Number(e.target.value))
                        }
                        aria-label="Размер шрифта клавиш"
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                        style={{ accentColor: activeTokens.primary }}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Размер доп. подписей и гравировки
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {keyTypo.subLabelFontPercent}%
                          </span>
                          {keyTypo.subLabelFontPercent !== 100 && (
                            <button
                              type="button"
                              onClick={() => onUpdateSetting('keySubLabelFontPercent', 100)}
                              className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              100%
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={KEY_SUB_FONT_SCALE_MIN}
                        max={KEY_SUB_FONT_SCALE_MAX}
                        step={5}
                        value={keyTypo.subLabelFontPercent}
                        onChange={(e) =>
                          onUpdateSetting('keySubLabelFontPercent', Number(e.target.value))
                        }
                        aria-label="Размер дополнительных подписей и гравировки"
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                        style={{ accentColor: activeTokens.primary }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Language Switch Mode Selector */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Переключение языка (RU / EN)
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {langSwitchMode === 'swipe'
                    ? 'Только свайпом по пробелу — кнопка RU/EN скрыта, пробел шире'
                    : langSwitchMode === 'button'
                      ? 'Кнопкой RU/EN, а свайп по пробелу работает как трекпад курсора'
                      : 'Работают оба способа: кнопка RU/EN и свайп влево/вправо по пробелу'}
                </div>
              </div>

              <div
                role="group"
                aria-label="Способ переключения языка"
                className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto"
              >
                {(
                  [
                    { id: 'button', label: 'Кнопка' },
                    { id: 'swipe', label: 'Свайп по пробелу' },
                    { id: 'both', label: 'Оба' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={langSwitchMode === opt.id}
                    onClick={() => onSelectLangSwitchMode(opt.id)}
                    className={`px-2.5 py-1.5 min-h-[34px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      langSwitchMode === opt.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Layout Language Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Активная раскладка клавиатуры в симуляторе
              </div>
              <button
                type="button"
                onClick={onToggleLang}
                className="px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Язык: {lang === 'ru' ? 'RU (ЙЦУКЕН)' : 'EN (QWERTY)'}
              </button>
            </div>
          </div>
        );
      })()}

      {tab === 'ai' && (
        <div
          role="tabpanel"
          aria-label="Функции искусственного интеллекта"
          className="divide-y divide-slate-100 dark:divide-slate-800"
        >
          <SettingsToggleRow
            label="ИИ-предсказания контекста"
            description="Учитывает входящее сообщение, предлагает быстрые ответы, завершает фразы и включает кнопку «ИИ-правка»"
            checked={aiEnabled}
            onToggle={onToggleAi}
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />

          {aiEnabled && (
            <div
              data-testid="ai-model-panel"
              className="my-2.5 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Модель Gemini (Free Tier)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {getGeminiModelOption(settings.aiModel).description}
                  </div>
                </div>
                <div
                  role="group"
                  aria-label="Модель Gemini (Free Tier)"
                  className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/60 self-start sm:self-auto"
                >
                  {GEMINI_MODEL_OPTIONS.map((opt) => {
                    const active = settings.aiModel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`ai-model-${opt.id}`}
                        aria-pressed={active}
                        onClick={() => onUpdateSetting('aiModel', opt.id)}
                        className={`px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: activeTokens.primary,
                                color: activeTokens.onPrimary,
                              }
                            : undefined
                        }
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                <SettingsToggleRow
                  label="Автопереключение при 429 / 404"
                  description="Если выбранная модель упёрлась в лимит или недоступна, запрос автоматически уйдёт на следующую модель из списка"
                  checked={settings.aiAutoFallback}
                  onToggle={() =>
                    onUpdateSetting('aiAutoFallback', !settings.aiAutoFallback)
                  }
                  accentColor={activeTokens.primary}
                  darkMode={darkMode}
                />
                <div
                  data-testid="ai-model-chain-summary"
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-1"
                >
                  Цепочка:{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatGeminiModelChainLabel(
                      settings.aiModel,
                      settings.aiAutoFallback
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  На бесплатном тарифе AI Studio запросы могут использоваться Google для улучшения моделей. Для приватных текстов можно отключить ИИ или перевести текст через ML Kit на Android.
                </div>
              </div>
            </div>
          )}

          <div
            className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              !aiEnabled ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Стиль ИИ-ответов
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Тон подсказок и перефразирования при нажатии «ИИ-правка»
              </div>
            </div>
            <div
              role="group"
              aria-label="Стиль ИИ-ответов"
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto"
            >
              {(
                [
                  { id: 'casual', label: 'Обычный' },
                  { id: 'work', label: 'Деловой' },
                  { id: 'concise', label: 'Краткий' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={aiTone === opt.id}
                  disabled={!aiEnabled}
                  onClick={() => onSelectAiTone(opt.id)}
                  className={`px-3 py-1.5 min-h-[32px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    aiTone === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
              При недоступности сети или исчерпании квоты клавиатура автоматически продолжает работу на локальном словаре и движке XT9.
            </div>
            <button
              type="button"
              onClick={onTriggerAiRefresh}
              disabled={!aiEnabled || aiLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity disabled:opacity-45"
              style={{
                backgroundColor: activeTokens.primaryContainer,
                color: activeTokens.onPrimaryContainer,
              }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{aiLoading ? 'Обновление…' : 'Обновить ИИ-прогноз'}</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'about' && (
        <div
          role="tabpanel"
          aria-label="О приложении и проверка обновлений"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                BerryType — Material You BlackBerry Keyboard
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                XT9 + T9 (3×4) · Словари 15 000+ RU/EN · Двухстраничные символы ?123 · Круглый джойстик
              </div>
            </div>
            <div className="text-right shrink-0">
              <div
                className="text-sm font-bold font-mono tabular-nums"
                style={{ color: activeTokens.primary }}
              >
                v{APP_VERSION}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                код сборки {APP_VERSION_CODE}+
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="about-github-repo"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              GitHub репозиторий для проверки обновлений (owner/repo)
            </label>
            <input
              id="about-github-repo"
              type="text"
              value={githubRepo}
              onChange={(e) => handleRepoChange(e.target.value)}
              placeholder={DEFAULT_GITHUB_REPO}
              className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2"
              style={{ ['--tw-ring-color' as string]: activeTokens.primary }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: activeTokens.primary,
                color: activeTokens.onPrimary,
              }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{checkingUpdate ? 'Проверка…' : 'Проверить обновление'}</span>
            </button>

            <a
              href={`https://github.com/${normalizedRepoForLink}/actions`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>GitHub Actions</span>
            </a>

            <button
              type="button"
              onClick={onExportProject}
              disabled={exportingProject}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportingProject ? 'Сборка…' : 'Экспорт проекта (.zip)'}</span>
            </button>
          </div>

          {updateStatus.message && (
            <div
              data-testid="about-update-status"
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs space-y-2"
            >
              <div className="flex items-start gap-2 text-slate-800 dark:text-slate-100">
                <CheckCircle2
                  className="w-4 h-4 mt-0.5 shrink-0"
                  style={{
                    color:
                      updateStatus.kind === 'error'
                        ? '#ef4444'
                        : activeTokens.primary,
                  }}
                  aria-hidden="true"
                />
                <span>{updateStatus.message}</span>
              </div>
              {updateStatus.notes && updateStatus.notes.length > 0 && (
                <div
                  data-testid="about-release-notes"
                  className="ml-6 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/60 p-2.5 space-y-1.5"
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{
                      color:
                        updateStatus.kind === 'update'
                          ? activeTokens.primary
                          : undefined,
                    }}
                  >
                    Что нового{updateStatus.tag ? ` в ${updateStatus.tag}` : ''}:
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-700 dark:text-slate-200 leading-snug">
                    {updateStatus.notes.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
              {(updateStatus.apkUrl || updateStatus.releaseUrl) && (
                <div className="flex flex-wrap gap-2 pl-6">
                  {updateStatus.apkUrl && (
                    <a
                      href={updateStatus.apkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold hover:underline"
                      style={{ color: activeTokens.primary }}
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Скачать APK {updateStatus.tag || ''}</span>
                    </a>
                  )}
                  {updateStatus.releaseUrl && (
                    <a
                      href={updateStatus.releaseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Открыть на GitHub</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <ShieldCheck
                    className="w-4 h-4 shrink-0"
                    style={{ color: activeTokens.primary }}
                    aria-hidden="true"
                  />
                  <span>Резервная копия (JSON)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Локальный перенос настроек, словаря, биграмм, сокращений, фраз и закреплённых шаблонов без облака.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2 py-1.5">
                <div className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {backupSummary.learnedWordsCount}
                </div>
                <div className="text-slate-500 dark:text-slate-400">личных слов</div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2 py-1.5">
                <div className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {backupSummary.bigramsCount}
                </div>
                <div className="text-slate-500 dark:text-slate-400">биграмм</div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2 py-1.5">
                <div className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {backupSummary.pinnedClipboardCount}
                </div>
                <div className="text-slate-500 dark:text-slate-400">шаблонов</div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Режим импорта:
              </span>
              <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(
                  [
                    { id: 'merge', label: 'Объединить' },
                    { id: 'replace', label: 'Заменить' },
                  ] as const
                ).map((opt) => {
                  const active = backupMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`backup-mode-${opt.id}`}
                      onClick={() => setBackupMode(opt.id)}
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              ref={backupFileInputRef}
              type="file"
              accept=".json,application/json"
              data-testid="backup-file-input"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const text = typeof reader.result === 'string' ? reader.result : '';
                  if (onPreviewBackup) {
                    const preview = onPreviewBackup(text, backupMode);
                    if (preview.ok) {
                      setPendingBackup({ fileName: file.name, rawJson: text });
                      setBackupStatus({ kind: 'idle', message: '' });
                    } else {
                      setPendingBackup(null);
                      setBackupStatus({ kind: 'error', message: preview.error });
                    }
                    return;
                  }
                  const res = onImportBackup(text, backupMode);
                  if (res.ok) {
                    const c = res.counts;
                    setBackupStatus({
                      kind: 'ok',
                      message: `Импорт (${backupMode === 'replace' ? 'замена' : 'объединение'}): слов ${c.learnedWordsCount}, биграмм ${c.bigramsCount}, словарей ${c.externalDictionariesCount}, сокращений ${c.textShortcutsCount}, шаблонов ${c.pinnedClipboardCount}.`,
                    });
                  } else {
                    setBackupStatus({ kind: 'error', message: res.error });
                  }
                };
                reader.onerror = () => {
                  setPendingBackup(null);
                  setBackupStatus({
                    kind: 'error',
                    message: 'Не удалось прочитать выбранный файл.',
                  });
                };
                reader.readAsText(file);
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="backup-export-btn"
                onClick={() => {
                  const c = onExportBackup();
                  setBackupStatus({
                    kind: 'ok',
                    message: `Сохранено: слов ${c.learnedWordsCount}, биграмм ${c.bigramsCount}, словарей ${c.externalDictionariesCount}, сокращений ${c.textShortcutsCount}, шаблонов ${c.pinnedClipboardCount}.`,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-opacity whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: activeTokens.primaryContainer,
                  color: activeTokens.onPrimaryContainer,
                }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Экспорт JSON</span>
              </button>
              <button
                type="button"
                data-testid="backup-import-btn"
                onClick={() => backupFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Импорт JSON</span>
              </button>
            </div>

            {pendingBackup && pendingBackupDiff && (() => {
              const changedRows = pendingBackupDiff.metrics.filter(
                (m) => m.added > 0 || m.removed > 0 || m.updated > 0
              );
              const exportDateLabel = (() => {
                const parsed = new Date(pendingBackupDiff.exportedAt);
                return Number.isNaN(parsed.getTime())
                  ? ''
                  : parsed.toLocaleDateString('ru-RU');
              })();
              const totalRemoved = pendingBackupDiff.metrics.reduce(
                (acc, m) => acc + m.removed,
                0
              );
              return (
                <div
                  data-testid="backup-diff-preview"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Предпросмотр: {pendingBackup.fileName}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        v{pendingBackupDiff.appVersion}
                        {exportDateLabel ? ` · ${exportDateLabel}` : ''}
                        {' · '}
                        {backupMode === 'replace' ? 'замена' : 'объединение'}
                      </div>
                    </div>
                  </div>

                  <div
                    data-testid="backup-diff-summary"
                    className="text-xs font-semibold text-slate-900 dark:text-slate-50"
                  >
                    {pendingBackupDiff.shortSummary}
                  </div>

                  {changedRows.length > 0 || pendingBackupDiff.changedSettingsCount > 0 ? (
                    <div className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                      {changedRows.map((m) => (
                        <div
                          key={m.key}
                          data-testid={`backup-diff-row-${m.key}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                        >
                          <span className="text-slate-700 dark:text-slate-200 truncate">
                            {m.label}
                          </span>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums font-mono">
                            <span className="text-slate-400 dark:text-slate-500">
                              {m.current} → {m.result}
                            </span>
                            {m.added > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                +{m.added}
                              </span>
                            )}
                            {m.updated > 0 && (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                ~{m.updated}
                              </span>
                            )}
                            {m.removed > 0 && (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                −{m.removed}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                      {pendingBackupDiff.changedSettingsCount > 0 && (
                        <div
                          data-testid="backup-diff-row-settings"
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                        >
                          <span className="text-slate-700 dark:text-slate-200">
                            Настройки клавиатуры
                          </span>
                          <span className="text-amber-600 dark:text-amber-400 font-semibold tabular-nums font-mono">
                            ~{pendingBackupDiff.changedSettingsCount}{' '}
                            {ruPlural(
                              pendingBackupDiff.changedSettingsCount,
                              'изм.',
                              'изм.',
                              'изм.'
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Данные в файле совпадают с текущими.
                    </div>
                  )}

                  {backupMode === 'replace' && totalRemoved > 0 && (
                    <div className="text-[10.5px] text-rose-600 dark:text-rose-400 leading-snug">
                      В режиме «Заменить» будут удалены записи, которых нет в файле (незакреплённый буфер и API-ключ сохранятся).
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      data-testid="backup-diff-confirm"
                      onClick={() => {
                        const res = onImportBackup(pendingBackup.rawJson, backupMode);
                        if (res.ok) {
                          setBackupStatus({
                            kind: 'ok',
                            message: `Применено (${backupMode === 'replace' ? 'замена' : 'объединение'}): ${pendingBackupDiff.shortSummary}.`,
                          });
                        } else {
                          setBackupStatus({ kind: 'error', message: res.error });
                        }
                        setPendingBackup(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
                      style={{
                        backgroundColor: activeTokens.primary,
                        color: activeTokens.onPrimary,
                      }}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {backupMode === 'replace'
                          ? 'Применить (Заменить)'
                          : 'Применить (Объединить)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="backup-diff-cancel"
                      onClick={() => {
                        setPendingBackup(null);
                        setBackupStatus({
                          kind: 'idle',
                          message: 'Импорт отменён — текущие данные не изменены.',
                        });
                      }}
                      className="px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              );
            })()}

            {backupStatus.message && (
              <div
                data-testid="backup-status"
                className={`p-2.5 rounded-xl border text-[11px] leading-snug ${
                  backupStatus.kind === 'error'
                    ? 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                }`}
              >
                {backupStatus.message}
              </div>
            )}

            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
              Для безопасности API-ключ Gemini и незакреплённая история буфера обмена в файл не включаются.
            </p>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Все Android APK подписываются постоянным ключом — новые сборки с GitHub устанавливаются поверх установленной версии с сохранением настроек, словаря, биграмм и закреплённых шаблонов.
          </p>
        </div>
      )}
    </section>
  );
};

