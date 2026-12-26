import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderGit2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  DEFAULT_GITHUB_REPO,
  isNewerVersion,
  isSafeGithubReleaseUrl,
  normalizeGithubRepo,
} from '../../data/appVersion';
import {
  ruPlural,
  type BackupCounts,
  type BackupDiffReport,
  type BackupImportMode,
} from '../../engine/backup';
import { parseReleaseNotes } from '../../engine/releaseNotes';
import type { MonetTokens } from '../../theme/materialYou';
import { SettingsSection } from './SettingsSection';

export interface AboutSettingsTabProps {
  activeTokens: MonetTokens['light'];
  onExportProject: () => void;
  exportingProject: boolean;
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
}

export const AboutSettingsTab: React.FC<AboutSettingsTabProps> = ({
  activeTokens,
  onExportProject,
  exportingProject,
  backupSummary,
  onExportBackup,
  onPreviewBackup,
  onImportBackup,
}) => {
  const [backupMode, setBackupMode] = useState<BackupImportMode>('merge');
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    rawJson: string;
  } | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    kind: 'idle' | 'ok' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingBackupDiff = useMemo(() => {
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

      <SettingsSection
        id="about-updates"
        title="Обновления с GitHub"
        summary={`${normalizedRepoForLink} · v${APP_VERSION}`}
        defaultOpen
      >
        <div className="pt-2 space-y-3">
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

        </div>
      </SettingsSection>

      <SettingsSection
        id="about-backup"
        title="Резервная копия (JSON)"
        summary={`Слов: ${backupSummary.learnedWordsCount} · Биграмм: ${backupSummary.bigramsCount} · Шаблонов: ${backupSummary.pinnedClipboardCount}`}
        icon={<ShieldCheck className="w-4 h-4" style={{ color: activeTokens.primary }} />}
      >
        <div className="pt-2 space-y-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            Локальный перенос настроек, словаря, биграмм, сокращений, фраз и закреплённых шаблонов без облака.
          </p>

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
      </SettingsSection>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Все Android APK подписываются постоянным ключом — новые сборки с GitHub устанавливаются поверх установленной версии с сохранением настроек, словаря, биграмм и закреплённых шаблонов.
      </p>
    </div>
  );
};
