import React from 'react';
import {
  Volume2,
  VolumeX,
  Moon,
  Sun,
  Keyboard,
  ArrowUp,
  ArrowLeft,
  ArrowDown,
  MoveHorizontal,
  Trash2,
  FolderGit2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  MONET_THEMES,
  resolveMonetTokens,
  type MonetSeedId,
  type ThemeVariant,
} from '../theme/materialYou';
import {
  computeKeyboardMetrics,
  MAX_KEYBOARD_HEIGHT,
  MIN_KEYBOARD_HEIGHT,
  type LangSwitchMode,
  type LanguageCode,
} from '../engine/keyboardLayouts';
import type { KeyboardSettings } from '../engine/keyboardSettings';
import type { ExternalDictionary } from '../engine/userDictionary';
import { BlackBerrySettingsCard } from './BlackBerrySettingsCard';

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
  onInsertDemoText: (text: string, targetLang?: LanguageCode) => void;
  onTriggerAiRefresh: () => void;
  aiLoading: boolean;
  onExportProject: () => void;
  exportingProject: boolean;
  keyboardHeight: number;
  onChangeKeyboardHeight: (heightPercent: number) => void;
  settings: KeyboardSettings;
  onUpdateSetting: <K extends keyof KeyboardSettings>(
    key: K,
    value: KeyboardSettings[K]
  ) => void;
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
  onInsertDemoText,
  onTriggerAiRefresh,
  aiLoading,
  onExportProject,
  exportingProject,
  keyboardHeight,
  onChangeKeyboardHeight,
  settings,
  onUpdateSetting,
}) => {
  const activeTokens = resolveMonetTokens(monetSeed, themeMode);
  const heightMetrics = computeKeyboardMetrics(keyboardHeight);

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

      {/* Material You Monet Theme & Physical Emulation */}
      <section className="rounded-3xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Динамическая тема Material You
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Палитра Monet синхронизирует клавиши, лады и подсказки с обоями Android
            </p>
          </div>
          <div
            role="group"
            aria-label="Тема оформления"
            className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0"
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

        {/* Monet Swatches */}
        <div className="grid grid-cols-5 gap-2">
          {(Object.keys(MONET_THEMES) as MonetSeedId[]).map((seedId) => {
            const theme = MONET_THEMES[seedId];
            const active = monetSeed === seedId;
            return (
              <button
                key={seedId}
                type="button"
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

        <hr className="border-slate-100 dark:border-slate-800" />

        {/* Tactile & AI Toggles */}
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
        <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Настройки ИИ и проверка обновлений перенесены в отдельные вкладки ниже.
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Язык: {lang === 'ru' ? 'RU (ЙЦУКЕН)' : 'EN (QWERTY)'}
          </button>
        </div>
      </section>

      {/* BlackBerry Keyboard Settings (Prediction, Feedback, Extensions, Dictionary, AI, About) */}
      <BlackBerrySettingsCard
        settings={settings}
        onUpdateSetting={onUpdateSetting}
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
        aiEnabled={aiEnabled}
        onToggleAi={onToggleAi}
        aiTone={aiTone}
        onSelectAiTone={onSelectAiTone}
        onTriggerAiRefresh={onTriggerAiRefresh}
        aiLoading={aiLoading}
        onExportProject={onExportProject}
        exportingProject={exportingProject}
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
