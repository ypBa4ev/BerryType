import type { LanguageCode } from './keyboardLayouts';
import type { KeyboardLayoutMode } from './keyboardSettings';

export const MAX_APP_LAYOUT_PROFILES = 60;
export const APP_LAYOUT_PROFILES_STORAGE_KEY = 'berrytype_app_layout_profiles_v1';

export interface AppLayoutProfile {
  packageName: string;
  isRussian: boolean;
  layoutMode: KeyboardLayoutMode;
  updatedAt: number;
}

export interface ResolvedAppProfile {
  packageName: string;
  isRussian: boolean;
  layoutMode: KeyboardLayoutMode;
  source: 'saved' | 'heuristic';
}

export interface SimulatorAppOption {
  packageName: string;
  label: string;
  hint: string;
}

export const SAMPLE_SIMULATOR_APPS: SimulatorAppOption[] = [
  { packageName: '', label: 'По умолчанию', hint: 'Глобальная раскладка' },
  { packageName: 'org.telegram.messenger', label: 'Telegram', hint: 'Мессенджер · авто RU' },
  { packageName: 'com.android.chrome', label: 'Chrome', hint: 'Браузер/поиск · авто RU' },
  { packageName: 'com.termux', label: 'Termux', hint: 'Терминал · авто EN' },
  { packageName: 'com.google.android.keep', label: 'Заметки', hint: 'Обычное приложение' },
];

const TERMINAL_CODE_TOKENS: readonly string[] = [
  'com.termux',
  'termux',
  'termius',
  'juicessh',
  'connectbot',
  'jackpal.androidterm',
  'com.server.auditor',
  'ssh',
  'terminal',
  'console',
  'shell',
  'bash',
  'coder',
  'acode',
  'spck',
  'droidvim',
  'replit',
  'vscode',
  'github',
  'gitlab',
  'com.foxdebug.acode',
  'ru.iiec.pydroid',
  'com.rhmsoft.code',
  'com.vscodium',
  'com.qedit',
];

const BROWSER_MESSENGER_RU_TOKENS: readonly string[] = [
  'chrome',
  'firefox',
  'fenix',
  'yandex.browser',
  'opera',
  'vivaldi',
  'brave',
  'duckduckgo',
  'kiwibrowser',
  'samsung.android.app.sbrowser',
  'microsoft.emmx',
  'mi.globalbrowser',
  'uc.browser',
  'torproject',
  'bromite',
  'cromite',
  'browser',
  'via.gp',
  'aloha',
  'soul',
  'yandex.searchplugin',
  'telegram',
  'ayugram',
  'exteragram',
  'nekogram',
  'plusmessenger',
  'whatsapp',
  'viber',
  'vkontakte',
  'vk.im',
  'max',
  'ok.android',
  'avito',
  'discord',
  'signal',
  'messenger',
  'icq',
  'tamtam',
  'imo',
  'mms',
  'messaging',
  'sms',
];

const SHORT_BOUNDARY_TOKENS = new Set([
  'ssh',
  'bash',
  'max',
  'icq',
  'imo',
  'mms',
  'sms',
  'soul',
]);

function matchesAppToken(pkg: string, token: string): boolean {
  if (SHORT_BOUNDARY_TOKENS.has(token)) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[._-])${escaped}([._-]|$)`).test(pkg);
  }
  return pkg.includes(token);
}

export function normalizePackageName(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '').slice(0, 160);
  return cleaned.length >= 2 ? cleaned : '';
}

export function inferDefaultAppLang(rawPackageName: string | null | undefined): LanguageCode | null {
  const pkg = normalizePackageName(rawPackageName);
  if (!pkg) return null;

  // Check terminals / SSH / code editors first so apps like "termux-ssh" stay EN
  if (TERMINAL_CODE_TOKENS.some((token) => matchesAppToken(pkg, token))) {
    return 'en';
  }
  // Browsers (address bar doubles as search) & messengers default to RU
  if (BROWSER_MESSENGER_RU_TOKENS.some((token) => matchesAppToken(pkg, token))) {
    return 'ru';
  }
  return null;
}

export function resolvePerAppProfile(args: {
  packageName: string | null | undefined;
  profiles: AppLayoutProfile[];
  enabled: boolean;
  isIncognito?: boolean;
  fieldKind?: string;
  fallbackIsRussian: boolean;
  fallbackLayoutMode: KeyboardLayoutMode;
}): ResolvedAppProfile | null {
  if (!args.enabled) return null;
  if (args.isIncognito) return null;
  if (args.fieldKind === 'password' || args.fieldKind === 'otp') return null;

  const pkg = normalizePackageName(args.packageName);
  if (!pkg) return null;

  const saved = args.profiles.find((p) => normalizePackageName(p.packageName) === pkg);
  if (saved) {
    return {
      packageName: pkg,
      isRussian: saved.isRussian,
      layoutMode: saved.layoutMode === 't9' ? 't9' : 'qwerty',
      source: 'saved',
    };
  }

  const inferred = inferDefaultAppLang(pkg);
  if (inferred !== null) {
    return {
      packageName: pkg,
      isRussian: inferred === 'ru',
      layoutMode: args.fallbackLayoutMode === 't9' ? 't9' : 'qwerty',
      source: 'heuristic',
    };
  }

  return null;
}

export function normalizeAppLayoutProfiles(
  raw: unknown,
  maxCount: number = MAX_APP_LAYOUT_PROFILES
): AppLayoutProfile[] {
  if (!Array.isArray(raw)) return [];
  const cap = Math.max(1, Math.min(200, Math.round(maxCount)));
  const seen = new Set<string>();
  const out: AppLayoutProfile[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const pkg = normalizePackageName(typeof obj.packageName === 'string' ? obj.packageName : '');
    if (!pkg || seen.has(pkg)) continue;
    seen.add(pkg);
    const isRussian = typeof obj.isRussian === 'boolean' ? obj.isRussian : true;
    const layoutMode: KeyboardLayoutMode = obj.layoutMode === 't9' ? 't9' : 'qwerty';
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt >= 0
        ? Math.round(obj.updatedAt)
        : 0;
    out.push({ packageName: pkg, isRussian, layoutMode, updatedAt });
  }

  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, cap);
}

export function upsertAppLayoutProfile(
  profiles: AppLayoutProfile[],
  rawPackageName: string,
  patch: {
    isRussian?: boolean;
    layoutMode?: KeyboardLayoutMode;
    fallbackIsRussian?: boolean;
    fallbackLayoutMode?: KeyboardLayoutMode;
  },
  maxCount: number = MAX_APP_LAYOUT_PROFILES,
  now: number = Date.now()
): AppLayoutProfile[] {
  const pkg = normalizePackageName(rawPackageName);
  if (!pkg) return profiles;
  const cap = Math.max(1, Math.min(200, Math.round(maxCount)));

  const existing = profiles.find((p) => normalizePackageName(p.packageName) === pkg);
  const nextEntry: AppLayoutProfile = {
    packageName: pkg,
    isRussian: patch.isRussian ?? existing?.isRussian ?? patch.fallbackIsRussian ?? true,
    layoutMode:
      patch.layoutMode === 't9' || patch.layoutMode === 'qwerty'
        ? patch.layoutMode
        : (existing?.layoutMode ?? patch.fallbackLayoutMode ?? 'qwerty'),
    updatedAt: now,
  };

  const rest = profiles.filter((p) => normalizePackageName(p.packageName) !== pkg);
  return [nextEntry, ...rest].slice(0, cap);
}

export function removeAppLayoutProfile(
  profiles: AppLayoutProfile[],
  rawPackageName: string
): AppLayoutProfile[] {
  const pkg = normalizePackageName(rawPackageName);
  if (!pkg) return profiles;
  return profiles.filter((p) => normalizePackageName(p.packageName) !== pkg);
}

export function formatAppDisplayLabel(rawPackageName: string): string {
  const pkg = normalizePackageName(rawPackageName);
  if (!pkg) return 'По умолчанию';
  const preset = SAMPLE_SIMULATOR_APPS.find((a) => a.packageName === pkg);
  if (preset) return preset.label;
  const parts = pkg.split('.').filter(Boolean);
  const last = parts[parts.length - 1] ?? pkg;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export function loadAppLayoutProfiles(): AppLayoutProfile[] {
  try {
    const raw = localStorage.getItem(APP_LAYOUT_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    return normalizeAppLayoutProfiles(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveAppLayoutProfiles(profiles: AppLayoutProfile[]): void {
  try {
    localStorage.setItem(
      APP_LAYOUT_PROFILES_STORAGE_KEY,
      JSON.stringify(normalizeAppLayoutProfiles(profiles))
    );
  } catch {
    // ignore storage errors
  }
}
