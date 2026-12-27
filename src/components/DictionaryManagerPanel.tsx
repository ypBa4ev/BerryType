import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILTIN_EXTERNAL_DICT_PACKS,
  detectDictionaryLanguage,
  normalizeDictionaryWord,
  parseDictionaryContent,
  type DictionaryLanguage,
  type ExternalDictionary,
} from '../engine/userDictionary';
import { EN_LEXICON, RU_LEXICON } from '../engine/lexicons';
import { isSafeDictionaryHttpsUrl } from '../data/appVersion';

interface DictionaryManagerPanelProps {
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
  accentColor: string;
  darkMode: boolean;
}

type DictSubTab = 'personal' | 'external' | 'blocked';
type CreateMode = 'none' | 'custom' | 'url';

const LANG_LABEL: Record<DictionaryLanguage, string> = {
  ru: 'RU',
  en: 'EN',
  all: 'RU+EN',
};

const SOURCE_LABEL: Record<ExternalDictionary['sourceType'], string> = {
  file: 'Файл',
  url: 'URL',
  custom: 'Свой список',
  pack: 'Встроенный набор',
};

export const DictionaryManagerPanel: React.FC<DictionaryManagerPanelProps> = ({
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
  accentColor,
  darkMode,
}) => {
  const [subTab, setSubTab] = useState<DictSubTab>('personal');
  const [personalQuery, setPersonalQuery] = useState('');
  const [blockedQuery, setBlockedQuery] = useState('');
  const [newWordInput, setNewWordInput] = useState('');
  const [personalFeedback, setPersonalFeedback] = useState<string | null>(null);
  const [blockedFeedback, setBlockedFeedback] = useState<string | null>(null);

  const [createMode, setCreateMode] = useState<CreateMode>('none');
  const [customName, setCustomName] = useState('');
  const [customLang, setCustomLang] = useState<DictionaryLanguage>('all');
  const [customText, setCustomText] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [urlName, setUrlName] = useState('');
  const [urlLang, setUrlLang] = useState<DictionaryLanguage>('all');
  const [urlLoading, setUrlLoading] = useState(false);
  const [externalFeedback, setExternalFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const [expandedDictId, setExpandedDictId] = useState<string | null>(null);
  const [dictWordFilter, setDictWordFilter] = useState('');
  const [dictNewWord, setDictNewWord] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredLearned = useMemo(() => {
    const q = personalQuery.trim().toLowerCase();
    if (!q) return learnedWords;
    return learnedWords.filter((w) => w.toLowerCase().includes(q));
  }, [learnedWords, personalQuery]);

  const filteredBlocked = useMemo(() => {
    const q = blockedQuery.trim().toLowerCase();
    if (!q) return blockedWords;
    return blockedWords.filter((w) => w.toLowerCase().includes(q));
  }, [blockedWords, blockedQuery]);

  const installedIds = useMemo(
    () => new Set(externalDictionaries.map((d) => d.id)),
    [externalDictionaries]
  );

  const availablePacks = useMemo(
    () => BUILTIN_EXTERNAL_DICT_PACKS.filter((p) => !installedIds.has(p.id)),
    [installedIds]
  );

  const handlePersonalAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeDictionaryWord(newWordInput);
    if (!norm) {
      setPersonalFeedback('Введите слово от 2 букв без пробелов и цифр');
      return;
    }
    const added = onAddLearnedWord(norm);
    if (!added) {
      setPersonalFeedback(`Слово «${norm}» уже есть в словаре`);
      return;
    }
    setNewWordInput('');
    setPersonalFeedback(`Добавлено слово «${norm}»`);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const content = await file.text();
      const words = parseDictionaryContent(content, file.name);
      if (words.length === 0) {
        setExternalFeedback({
          type: 'error',
          text: `В файле «${file.name}» не найдено подходящих слов`,
        });
        return;
      }
      const detectedLang = detectDictionaryLanguage(words);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Импорт словаря';
      const dict: ExternalDictionary = {
        id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: baseName,
        lang: detectedLang,
        enabled: true,
        words,
        sourceType: 'file',
        sourceLabel: file.name,
        updatedAt: Date.now(),
      };
      onAddExternalDictionary(dict);
      setExternalFeedback({
        type: 'ok',
        text:
          words.length > 50_000
            ? `Добавлен словарь «${baseName}» (${words.length.toLocaleString('ru-RU')} слов). В веб-версии хранится только в текущей сессии; на Android сохраняется полностью в файл.`
            : `Добавлен словарь «${baseName}» (${words.length.toLocaleString('ru-RU')} слов)`,
      });
    } catch {
      setExternalFeedback({
        type: 'error',
        text: 'Не удалось прочитать выбранный файл словаря',
      });
    }
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const words = parseDictionaryContent(customText);
    if (!name) {
      setExternalFeedback({ type: 'error', text: 'Укажите название словаря' });
      return;
    }
    if (words.length === 0) {
      setExternalFeedback({
        type: 'error',
        text: 'Добавьте хотя бы одно слово от 2 букв',
      });
      return;
    }
    const dict: ExternalDictionary = {
      id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      lang: customLang,
      enabled: true,
      words,
      sourceType: 'custom',
      updatedAt: Date.now(),
    };
    onAddExternalDictionary(dict);
    setCustomName('');
    setCustomText('');
    setCreateMode('none');
    setExternalFeedback({
      type: 'ok',
      text: `Создан словарь «${name}» (${words.length} слов)`,
    });
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = urlInput.trim();
    if (!isSafeDictionaryHttpsUrl(trimmedUrl)) {
      setExternalFeedback({
        type: 'error',
        text: 'Укажите публичную ссылку https:// (локальные адреса и незашифрованный http:// заблокированы)',
      });
      return;
    }
    setUrlLoading(true);
    setExternalFeedback(null);
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);
      let resp: Response;
      try {
        resp = await fetch(trimmedUrl, {
          signal: controller.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const maxBytes = 64 * 1024 * 1024;
      const contentLen = Number(resp.headers.get('content-length') || 0);
      if (contentLen > maxBytes) {
        setExternalFeedback({
          type: 'error',
          text: 'Файл словаря превышает лимит 64 МБ',
        });
        return;
      }
      const rawText = await resp.text();
      if (rawText.length > maxBytes) {
        setExternalFeedback({
          type: 'error',
          text: 'Файл словаря превышает лимит 64 МБ',
        });
        return;
      }
      const guessedFilename = trimmedUrl.split('/').pop()?.split('?')[0] ?? 'url.txt';
      const words = parseDictionaryContent(rawText, guessedFilename);
      if (words.length === 0) {
        setExternalFeedback({
          type: 'error',
          text: 'По ссылке не найдено подходящих слов (.txt, .dic, .csv, .json)',
        });
        return;
      }
      const finalName =
        urlName.trim() ||
        guessedFilename.replace(/\.[^.]+$/, '') ||
        'Словарь по ссылке';
      const dict: ExternalDictionary = {
        id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: finalName,
        lang: urlLang,
        enabled: true,
        words,
        sourceType: 'url',
        sourceLabel: trimmedUrl,
        updatedAt: Date.now(),
      };
      onAddExternalDictionary(dict);
      setUrlInput('');
      setUrlName('');
      setCreateMode('none');
      setExternalFeedback({
        type: 'ok',
        text: `Загружен словарь «${finalName}» (${words.length} слов)`,
      });
    } catch {
      setExternalFeedback({
        type: 'error',
        text: 'Не удалось загрузить словарь по ссылке (ошибка сети или CORS — используйте импорт файла)',
      });
    } finally {
      setUrlLoading(false);
    }
  };

  const handleInstallPack = (pack: ExternalDictionary) => {
    onAddExternalDictionary({
      ...pack,
      enabled: true,
      updatedAt: Date.now(),
    });
    setExternalFeedback({
      type: 'ok',
      text: `Подключён набор «${pack.name}» (${pack.words.length} слов)`,
    });
  };

  return (
    <div
      role="tabpanel"
      aria-label="Управление словарями"
      className="space-y-4 pt-1"
    >
      {/* Sub-tabs: Personal vs External */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Типы словарей"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'personal'}
            onClick={() => setSubTab('personal')}
            className={`px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'personal'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Личный словарь ({learnedWords.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'external'}
            onClick={() => setSubTab('external')}
            className={`px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'external'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Сторонние ({externalDictionaries.length})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="dict-tab-blocked"
            aria-selected={subTab === 'blocked'}
            title="Забытые и скрытые слова из подсказок"
            onClick={() => setSubTab('blocked')}
            className={`px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'blocked'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Скрытые ({blockedWords.length})
          </button>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          База: RU {RU_LEXICON.length.toLocaleString('ru-RU')} · EN {EN_LEXICON.length.toLocaleString('ru-RU')}
        </span>
      </div>

      {subTab === 'personal' && (
        <div className="space-y-3">
          <form onSubmit={handlePersonalAdd} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={personalQuery}
                onChange={(e) => setPersonalQuery(e.target.value)}
                placeholder="Поиск в личном словаре…"
                aria-label="Поиск в личном словаре"
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newWordInput}
                onChange={(e) => {
                  setNewWordInput(e.target.value);
                  if (personalFeedback) setPersonalFeedback(null);
                }}
                placeholder="Новое слово…"
                aria-label="Добавить слово в личный словарь"
                className="w-full sm:w-36 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-xl text-xs font-semibold text-white shrink-0 inline-flex items-center gap-1 hover:opacity-90 transition-opacity"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Добавить</span>
              </button>
            </div>
          </form>

          {personalFeedback && (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {personalFeedback}
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {personalQuery.trim()
                ? `Найдено: ${filteredLearned.length} из ${learnedWords.length}`
                : `Изучено слов: ${learnedWords.length}`}
            </span>
            {learnedWords.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearLearnedWords();
                  setPersonalFeedback('Личный словарь очищен');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Очистить все</span>
              </button>
            )}
          </div>

          {filteredLearned.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-6 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {learnedWords.length === 0
                ? 'Личный словарь пока пуст. Смахните вверх по пробелу при наборе или добавьте слово вручную выше.'
                : 'По вашему запросу слова не найдены.'}
            </div>
          ) : (
            <div
              className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800"
              data-testid="personal-dictionary-list"
            >
              {filteredLearned.map((word) => (
                <div
                  key={word}
                  className="flex items-center justify-between px-3 min-h-[40px] text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                    {word}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveLearnedWord(word)}
                    aria-label={`Удалить слово «${word}»`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'external' && (
        <div className="space-y-4">
          {/* Import & Create actions */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.dic,.csv,.tsv,.json,text/plain"
              onChange={handleFileImport}
              className="hidden"
              aria-label="Выбрать файл словаря"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Файл (.txt / .dic / .csv / .json)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setCreateMode((m) => (m === 'custom' ? 'none' : 'custom'))
              }
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Свой список</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setCreateMode((m) => (m === 'url' ? 'none' : 'url'))
              }
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>По ссылке (URL)</span>
            </button>
          </div>

          {externalFeedback && (
            <div
              className={`text-xs ${
                externalFeedback.type === 'error'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {externalFeedback.text}
            </div>
          )}

          {/* Create custom word list form */}
          {createMode === 'custom' && (
            <form
              onSubmit={handleCreateCustom}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Название (например, Проектные термины)"
                  aria-label="Название пользовательского словаря"
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  value={customLang}
                  onChange={(e) =>
                    setCustomLang(e.target.value as DictionaryLanguage)
                  }
                  aria-label="Язык словаря"
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">RU + EN</option>
                  <option value="ru">Русский (RU)</option>
                  <option value="en">English (EN)</option>
                </select>
              </div>
              <textarea
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                rows={3}
                placeholder="Вставьте слова через пробел, запятую или с новой строки"
                aria-label="Список слов для словаря"
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateMode('none')}
                  className="h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  Сохранить словарь
                </button>
              </div>
            </form>
          )}

          {/* Import by URL form */}
          {createMode === 'url' && (
            <form
              onSubmit={handleImportUrl}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={urlName}
                  onChange={(e) => setUrlName(e.target.value)}
                  placeholder="Название (необязательно)"
                  aria-label="Название словаря по ссылке"
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  value={urlLang}
                  onChange={(e) =>
                    setUrlLang(e.target.value as DictionaryLanguage)
                  }
                  aria-label="Язык словаря по ссылке"
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">RU + EN</option>
                  <option value="ru">Русский (RU)</option>
                  <option value="en">English (EN)</option>
                </select>
              </div>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/dictionary.txt (.dic / .json)"
                aria-label="URL файла словаря"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateMode('none')}
                  className="h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={urlLoading}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: accentColor }}
                >
                  {urlLoading ? 'Загрузка…' : 'Загрузить'}
                </button>
              </div>
            </form>
          )}

          {/* Installed External Dictionaries */}
          {externalDictionaries.length > 0 ? (
            <div
              className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800"
              data-testid="external-dictionaries-list"
            >
              {externalDictionaries.map((dict) => {
                const isExpanded = expandedDictId === dict.id;
                const filteredWords: string[] = [];
                if (isExpanded) {
                  const needle = dictWordFilter.trim().toLowerCase();
                  for (let i = 0; i < dict.words.length && filteredWords.length < 120; i++) {
                    const w = dict.words[i];
                    if (!needle || w.includes(needle)) {
                      filteredWords.push(w);
                    }
                  }
                }

                return (
                  <div key={dict.id} className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {dict.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {LANG_LABEL[dict.lang]} · {dict.words.length.toLocaleString('ru-RU')} слов ·{' '}
                          {SOURCE_LABEL[dict.sourceType]}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedDictId((cur) =>
                              cur === dict.id ? null : dict.id
                            );
                            setDictWordFilter('');
                            setDictNewWord('');
                          }}
                          aria-expanded={isExpanded}
                          aria-label={`Слова словаря «${dict.name}»`}
                          className="h-7 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <span>Слова</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={dict.enabled}
                          aria-label={`Включить словарь «${dict.name}»`}
                          onClick={() => onToggleExternalDictionary(dict.id)}
                          className="relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors"
                          style={{
                            backgroundColor: dict.enabled
                              ? accentColor
                              : darkMode
                                ? '#334155'
                                : '#CBD5E1',
                          }}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              dict.enabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (expandedDictId === dict.id) {
                              setExpandedDictId(null);
                            }
                            onRemoveExternalDictionary(dict.id);
                          }}
                          aria-label={`Удалить словарь «${dict.name}»`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <div className="flex flex-col sm:flex-row gap-1.5">
                          <input
                            type="search"
                            value={dictWordFilter}
                            onChange={(e) => setDictWordFilter(e.target.value)}
                            placeholder="Фильтр слов…"
                            aria-label={`Поиск в словаре ${dict.name}`}
                            className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={dictNewWord}
                              onChange={(e) => setDictNewWord(e.target.value)}
                              placeholder="Добавить слово…"
                              aria-label={`Добавить слово в ${dict.name}`}
                              className="w-32 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const norm = normalizeDictionaryWord(dictNewWord);
                                if (!norm || dict.words.includes(norm)) return;
                                onUpdateExternalDictionaryWords(dict.id, [
                                  norm,
                                  ...dict.words,
                                ]);
                                setDictNewWord('');
                              }}
                              aria-label={`Сохранить слово в ${dict.name}`}
                              className="h-8 px-2.5 rounded-lg text-xs font-medium text-white"
                              style={{ backgroundColor: accentColor }}
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                          {filteredWords.slice(0, 120).map((w) => (
                            <div
                              key={w}
                              className="flex items-center justify-between px-2.5 min-h-[34px] text-xs"
                            >
                              <span className="text-slate-800 dark:text-slate-100 truncate">
                                {w}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateExternalDictionaryWords(
                                    dict.id,
                                    dict.words.filter((item) => item !== w)
                                  )
                                }
                                aria-label={`Удалить слово «${w}» из ${dict.name}`}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                          {filteredWords.length === 0 && (
                            <div className="py-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                              Слова не найдены
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Подключённых сторонних словарей нет. Импортируйте .txt/.dic файл или добавьте тематический набор ниже.
            </div>
          )}

          {/* Built-in downloadable / ready packs */}
          {availablePacks.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Готовые тематические наборы</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {availablePacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {pack.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {LANG_LABEL[pack.lang]} · {pack.words.length} слов ·{' '}
                        {pack.words.slice(0, 4).join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInstallPack(pack)}
                      className="h-8 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 transition-colors"
                    >
                      Подключить
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'blocked' && (
        <div className="space-y-3" data-testid="blocked-dictionary-panel">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={blockedQuery}
              onChange={(e) => setBlockedQuery(e.target.value)}
              placeholder="Поиск среди скрытых слов…"
              aria-label="Поиск среди скрытых слов"
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          {blockedFeedback && (
            <p
              className="text-xs text-emerald-700 dark:text-emerald-400"
              role="status"
              data-testid="blocked-feedback"
            >
              {blockedFeedback}
            </p>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {blockedQuery.trim()
                ? `Найдено: ${filteredBlocked.length} из ${blockedWords.length}`
                : `Скрыто (забыто) слов: ${blockedWords.length}`}
            </span>
            {blockedWords.length > 0 && onClearBlockedWords && (
              <button
                type="button"
                onClick={() => {
                  onClearBlockedWords();
                  setBlockedFeedback('Список скрытых слов очищен');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Очистить все</span>
              </button>
            )}
          </div>

          {filteredBlocked.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-6 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {blockedWords.length === 0
                ? 'Скрытых слов пока нет. Удерживайте любую подсказку в строке над клавиатурой, чтобы забыть опечатку или ненужное слово.'
                : 'По вашему запросу скрытые слова не найдены.'}
            </div>
          ) : (
            <div
              className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800"
              data-testid="blocked-dictionary-list"
            >
              {filteredBlocked.map((word) => (
                <div
                  key={word}
                  className="flex items-center justify-between px-3 min-h-[40px] text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <span className="font-medium text-slate-700 dark:text-slate-200 line-through decoration-slate-400/70 truncate">
                    {word}
                  </span>
                  {onUnblockWord && (
                    <button
                      type="button"
                      data-testid={`unblock-word-${word}`}
                      onClick={() => {
                        onUnblockWord(word);
                        setBlockedFeedback(`Слово «${word}» возвращено в подсказки`);
                      }}
                      aria-label={`Разблокировать слово «${word}»`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Вернуть</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
