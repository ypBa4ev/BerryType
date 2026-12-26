import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Smartphone,
  Cpu,
  Vibrate,
  FolderGit2,
} from 'lucide-react';
import { KOTLIN_BERRY_IME_SERVICE } from '../data/androidTemplate/kotlinUi';

const KOTLIN_IME_SOURCE = KOTLIN_BERRY_IME_SERVICE;

export const AndroidImeBlueprint: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(KOTLIN_IME_SOURCE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadKotlin = () => {
    const blob = new Blob([KOTLIN_IME_SOURCE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'BerryImeService.kt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportProjectZip = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(`/api/export-project?v=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Не удалось сформировать архив проекта');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'berrytype-github-project-v0.0.33.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'Ошибка скачивания архива'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="rounded-3xl p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Архитектура и сборка Android-проекта на GitHub
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
              Скачайте готовый репозиторий: внутри — нативный проект Android (Gradle + Kotlin +
              Jetpack Compose IME), workflow для автоматической сборки APK через GitHub Actions
              и исходники этой веб-студии.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportProjectZip}
            disabled={exporting}
            className="flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-2xl text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity shrink-0 disabled:opacity-50"
          >
            <FolderGit2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {exporting ? 'Упаковка архива…' : 'Скачать проект для GitHub (.zip)'}
            </span>
          </button>
        </div>

        {exportError && (
          <div className="mt-3 text-xs text-red-600 dark:text-red-400">
            {exportError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <Smartphone className="w-5 h-5 text-slate-700 dark:text-slate-200 mb-2" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Material You Dynamic Color
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              <code>dynamicDarkColorScheme(context)</code> автоматически красит клавиши, лады и
              всплывающие свайп-подсказки в тон системных обоев пользователя.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <Vibrate className="w-5 h-5 text-slate-700 dark:text-slate-200 mb-2" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Физическая эмуляция HD Haptics
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              <code>PRIMITIVE_CLICK</code> и <code>PRIMITIVE_TICK</code> через <code>VibratorManager</code>{' '}
              воспроизводят упругий щелчок механического купола BlackBerry.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <Cpu className="w-5 h-5 text-slate-700 dark:text-slate-200 mb-2" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              GitHub Actions (.apk)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Файл <code>.github/workflows/android-apk.yml</code> прогоняет тесты и проверку сборки на PR/ветках, а подписанный{' '}
              <code>app-release.apk</code> публикует только на <code>main</code>/тегах.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              BerryImeService.kt
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Jetpack Compose IME · Kotlin · Android API 34+
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Копировать код</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadKotlin}
              className="flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скачать .kt</span>
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto bg-slate-950 text-slate-100">
          <code>{KOTLIN_IME_SOURCE}</code>
        </pre>
      </div>
    </div>
  );
};
