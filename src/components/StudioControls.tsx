import React from 'react';
import {
  ArrowUp,
  ArrowLeft,
  ArrowDown,
  MoveHorizontal,
  Trash2,
  FolderGit2,
} from 'lucide-react';
import {
  resolveMonetTokens,
  type MonetSeedId,
  type ThemeVariant,
} from '../theme/materialYou';
import {
  type LangSwitchMode,
  type LanguageCode,
} from '../engine/keyboardLayouts';
import type { KeyboardSettings } from '../engine/keyboardSettings';
import type { ExternalDictionary } from '../engine/userDictionary';
import type { TextShortcut } from '../engine/textShortcuts';
import { BlackBerrySettingsCard } from './BlackBerrySettingsCard';
import type {
  BackupCounts,
  BackupDiffReport,
  BackupImportMode,
} from '../engine/backup';
import type { AppLayoutProfile } from '../engine/perAppMemory';

export type AiTone = 'casual' | 'work' | 'concise';

export interface SessionStats {
  charsTyped: number;
  flicksAccepted: number;
  autocorrections: number;
  wordsDeleted: number;
}

interface StudioControlsProps {
  monetSeed: MonetSeedId;
  onSelectMonet: (id: MonetSeedId) => void;
  darkMode: boolean;
  themeMode: ThemeVariant;
  onSelectThemeMode: (mode: ThemeVariant) => void;
  physicalEmulation: boolean;
  onTogglePhysical: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  aiEnabled: boolean;
  onToggleAi: () => void;
  aiTone: AiTone;
  onSelectAiTone: (tone: AiTone) => void;
  lang: LanguageCode;
  langSwitchMode: LangSwitchMode;
  onSelectLangSwitchMode: (mode: LangSwitchMode) => void;
  onToggleLang: () => void;
  stats: SessionStats;
  learnedWords: string[];
  onAddLearnedWord: (word: string) => boolean;
  onRemoveLearnedWord: (word: string) => void;
  onClearLearned: () => void;
  externalDictionaries: ExternalDictionary[];
  onAddExternalDictionary: (dict: ExternalDictionary) => void;
  onToggleExternalDictionary: (id: string) => void;
  onRemoveExternalDictionary: (id: string) => void;
  onUpdateExternalDictionaryWords: (id: string, words: string[]) => void;
  blockedWords?: string[];
  onUnblockWord?: (word: string) => void;
  onClearBlocked?: () => void;
  onInsertDemoText: (text: string, targetLang?: LanguageCode) => void;
  onTriggerAiRefresh: () => void;
  aiLoading: boolean;
  aiLastStatus?: {
    usedModel: string;
    fallbackFromModel?: string | null;
    fallbackReason?: string | null;
  } | null;
  onExportProject: () => void;
  exportingProject: boolean;
  keyboardHeight: number;
  onChangeKeyboardHeight: (heightPercent: number) => void;
  settings: KeyboardSettings;
  onUpdateSetting: <K extends keyof KeyboardSettings>(
    key: K,
    value: KeyboardSettings[K]
  ) => void;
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
  activeAppPackage?: string;
  appLayoutProfiles?: AppLayoutProfile[];
  onSelectAppPackage?: (packageName: string) => void;
  onUpdateAppProfile?: (
    packageName: string,
    patch: { isRussian?: boolean; layoutMode?: KeyboardSettings['keyboardLayoutMode'] }
  ) => void;
  onRemoveAppProfile?: (packageName: string) => void;
  onClearAppProfiles?: () => void;
}

export const StudioControls: React.FC<StudioControlsProps> = ({
  monetSeed,
  onSelectMonet,
  darkMode,
  themeMode,
  onSelectThemeMode,
  physicalEmulation,
  onTogglePhysical,
  soundEnabled,
  onToggleSound,
  aiEnabled,
  onToggleAi,
  aiTone,
  onSelectAiTone,
  lang,
  langSwitchMode,
  onSelectLangSwitchMode,
  onToggleLang,
  stats,
  learnedWords,
  onAddLearnedWord,
  onRemoveLearnedWord,
  onClearLearned,
  externalDictionaries,
  onAddExternalDictionary,
  onToggleExternalDictionary,
  onRemoveExternalDictionary,
  onUpdateExternalDictionaryWords,
  blockedWords = [],
  onUnblockWord,
  onClearBlocked,
  onInsertDemoText,
  onTriggerAiRefresh,
  aiLoading,
  aiLastStatus = null,
  onExportProject,
  exportingProject,
  keyboardHeight,
  onChangeKeyboardHeight,
  settings,
  onUpdateSetting,
  textShortcuts,
  onUpsertTextShortcut,
  onRemoveTextShortcut,
  onResetTextShortcuts,
  backupSummary,
  onExportBackup,
  onPreviewBackup,
  onImportBackup,
  previewOrientation,
  onChangePreviewOrientation,
  activeAppPackage = '',
  appLayoutProfiles = [],
  onSelectAppPackage,
  onUpdateAppProfile,
  onRemoveAppProfile,
  onClearAppProfiles,
}) => {
  const activeTokens = resolveMonetTokens(
    monetSeed,
    themeMode,
    settings.customAccentHex
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Live Session Metrics (Tabular Numerals, Unboxed) */}
      <section className="rounded-3xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Активность ввода
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Текущая сессия · {lang === 'ru' ? 'ЙЦУКЕН' : 'QWERTY'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {stats.flicksAccepted}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Слов свайпом
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {stats.autocorrections}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Автоисправлений
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {stats.wordsDeleted}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Удалений слова
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {stats.charsTyped}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Нажатий клавиш
            </div>
          </div>
        </div>
      </section>

      {/* BlackBerry Keyboard Settings (Prediction, Feedback, Extensions, Dictionary, Themes & Layout, AI, About) */}
      <BlackBerrySettingsCard
        settings={settings}
        onUpdateSetting={onUpdateSetting}
        monetSeed={monetSeed}
        onSelectMonet={onSelectMonet}
        themeMode={themeMode}
        onSelectThemeMode={onSelectThemeMode}
        physicalEmulation={physicalEmulation}
        onTogglePhysical={onTogglePhysical}
        keyboardHeight={keyboardHeight}
        onChangeKeyboardHeight={onChangeKeyboardHeight}
        lang={lang}
        langSwitchMode={langSwitchMode}
        onSelectLangSwitchMode={onSelectLangSwitchMode}
        onToggleLang={onToggleLang}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        darkMode={darkMode}
        activeTokens={activeTokens}
        learnedWords={learnedWords}
        onAddLearnedWord={onAddLearnedWord}
        onRemoveLearnedWord={onRemoveLearnedWord}
        onClearLearnedWords={onClearLearned}
        externalDictionaries={externalDictionaries}
        onAddExternalDictionary={onAddExternalDictionary}
        onToggleExternalDictionary={onToggleExternalDictionary}
        onRemoveExternalDictionary={onRemoveExternalDictionary}
        onUpdateExternalDictionaryWords={onUpdateExternalDictionaryWords}
        blockedWords={blockedWords}
        onUnblockWord={onUnblockWord}
        onClearBlockedWords={onClearBlocked}
        aiEnabled={aiEnabled}
        onToggleAi={onToggleAi}
        aiTone={aiTone}
        onSelectAiTone={onSelectAiTone}
        onTriggerAiRefresh={onTriggerAiRefresh}
        aiLoading={aiLoading}
        aiLastStatus={aiLastStatus}
        onExportProject={onExportProject}
        exportingProject={exportingProject}
        textShortcuts={textShortcuts}
        onUpsertTextShortcut={onUpsertTextShortcut}
        onRemoveTextShortcut={onRemoveTextShortcut}
        onResetTextShortcuts={onResetTextShortcuts}
        backupSummary={backupSummary}
        onExportBackup={onExportBackup}
        onPreviewBackup={onPreviewBackup}
        onImportBackup={onImportBackup}
        previewOrientation={previewOrientation}
        onChangePreviewOrientation={onChangePreviewOrientation}
        activeAppPackage={activeAppPackage}
        appLayoutProfiles={appLayoutProfiles}
        onSelectAppPackage={onSelectAppPackage}
        onUpdateAppProfile={onUpdateAppProfile}
        onRemoveAppProfile={onRemoveAppProfile}
        onClearAppProfiles={onClearAppProfiles}
      />

      {/* Iconic Gestures & Instant Autocorrect Tests */}
      <section className="rounded-3xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Культовые жесты и быстрая проверка
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <ArrowUp className="w-4 h-4 mt-0.5 shrink-0 text-slate-700 dark:text-slate-200" aria-hidden="true" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Свайп вверх по клавише
              </div>
              <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                Потяните клавишу вверх (или Tab), чтобы вбросить слово — тап по плашке отключён, чтобы избежать случайных нажатий
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <ArrowLeft className="w-4 h-4 mt-0.5 shrink-0 text-slate-700 dark:text-slate-200" aria-hidden="true" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Свайп влево по клавиатуре
              </div>
              <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                Смахните влево с любой буквы — мгновенно удаляет последнее слово целиком
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <MoveHorizontal className="w-4 h-4 mt-0.5 shrink-0 text-slate-700 dark:text-slate-200" aria-hidden="true" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {langSwitchMode === 'button' ? 'Трекпад на пробеле' : 'Свайп по пробелу (RU/EN)'}
              </div>
              <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                {langSwitchMode === 'button'
                  ? 'Ведите пальцем по пробелу влево или вправо для точного сдвига курсора'
                  : 'Проведите по пробелу влево или вправо — мгновенно сменит раскладку RU/EN'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <ArrowDown className="w-4 h-4 mt-0.5 shrink-0 text-slate-700 dark:text-slate-200" aria-hidden="true" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Свайп вниз (Alt-символ)
              </div>
              <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                Потяните букву вниз для быстрого ввода цифры, ъ, ё или знака препинания
              </div>
            </div>
          </div>
        </div>

        <div className="pt-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Проверьте толковый автокоррект (затем нажмите пробел):
          </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onInsertDemoText('приыет', 'ru')}
                className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Опечатка «приыет» → привет
              </button>
              <button
                type="button"
                onClick={() => onInsertDemoText('ghbdtn', 'ru')}
                className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Раскладка «ghbdtn» → привет
              </button>
              <button
                type="button"
                onClick={() => onInsertDemoText('keybaord', 'en')}
                className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                EN «keybaord» → keyboard
              </button>
            </div>
          </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Сборка проекта на GitHub
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Архив с Android Gradle/Kotlin проектом, GitHub Actions APK и исходниками
            </div>
          </div>
          <button
            type="button"
            onClick={onExportProject}
            disabled={exportingProject}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FolderGit2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {exportingProject ? 'Сборка архива…' : 'Скачать проект (.zip)'}
            </span>
          </button>
        </div>

        {learnedWords.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
              Изучено слов ({learnedWords.length}): {learnedWords.slice(0, 6).join(' · ')}
            </div>
            <button
              type="button"
              onClick={onClearLearned}
              className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Очистить</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
