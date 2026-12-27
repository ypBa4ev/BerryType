export const APP_VERSION = '0.0.34';
export const APP_VERSION_CODE = 264;
export const DEFAULT_GITHUB_REPO = 'ypBa4ev/BerryType';

export const ALLOWED_GITHUB_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

export function normalizeGithubRepo(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const owner = parts[0];
  const repo = parts[1];
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    return '';
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return '';
  }
  return `${owner}/${repo}`;
}

export function isSafeGithubReleaseUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_GITHUB_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isSafeDictionaryHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]'
    ) {
      return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a === 10 || a === 127 || a === 0) return false;
      if (a === 169 && b === 254) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && b === 168) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function parseSemverTuple(tag: string): [number, number, number] | null {
  const match = tag.trim().match(/v?(\d+)\.(\d+)\.(\d+)/i);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isNewerVersion(latestTag: string, currentVersion: string): boolean {
  const latest = parseSemverTuple(latestTag);
  const current = parseSemverTuple(currentVersion);
  if (!latest || !current) return false;
  for (let i = 0; i < 3; i++) {
    if (latest[i] > current[i]) return true;
    if (latest[i] < current[i]) return false;
  }
  return false;
}

export const AUTO_UPDATE_INTERVAL_OPTIONS = [0, 1, 6, 12, 24] as const;
export type AutoUpdateIntervalHours = (typeof AUTO_UPDATE_INTERVAL_OPTIONS)[number];
export const DEFAULT_AUTO_UPDATE_INTERVAL_HOURS: AutoUpdateIntervalHours = 24;

export function normalizeAutoUpdateIntervalHours(raw: unknown): AutoUpdateIntervalHours {
  const num = Number(raw);
  if (num === 0 || num === 1 || num === 6 || num === 12 || num === 24) {
    return num;
  }
  return DEFAULT_AUTO_UPDATE_INTERVAL_HOURS;
}

export function formatAutoUpdateIntervalLabel(hours: number): string {
  const normalized = normalizeAutoUpdateIntervalHours(hours);
  return normalized === 0 ? 'Выкл' : `${normalized} ч`;
}

export function shouldAutoCheckUpdate(params: {
  intervalHours: number;
  lastCheckedAtMs: number;
  nowMs?: number;
}): boolean {
  const interval = normalizeAutoUpdateIntervalHours(params.intervalHours);
  if (interval <= 0) return false;
  const now = params.nowMs ?? Date.now();
  if (!Number.isFinite(params.lastCheckedAtMs) || params.lastCheckedAtMs <= 0) {
    return true;
  }
  if (params.lastCheckedAtMs > now) return false;
  return now - params.lastCheckedAtMs >= interval * 3_600_000;
}

export function formatLastCheckedRelative(
  lastCheckedAtMs: number | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!lastCheckedAtMs || !Number.isFinite(lastCheckedAtMs) || lastCheckedAtMs <= 0) {
    return 'никогда';
  }
  const diffMs = Math.max(0, nowMs - lastCheckedAtMs);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'только что';
  if (diffMin < 60) return `${diffMin} мин назад`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} ч назад`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} дн назад`;
}

