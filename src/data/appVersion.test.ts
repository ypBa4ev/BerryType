import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  DEFAULT_GITHUB_REPO,
  isNewerVersion,
  isSafeDictionaryHttpsUrl,
  isSafeGithubReleaseUrl,
  normalizeGithubRepo,
  parseSemverTuple,
} from './appVersion';

test('normalizeGithubRepo accepts owner/repo and full GitHub URLs and rejects traversal', () => {
  assert.equal(normalizeGithubRepo('ypBa4ev/BerryType'), 'ypBa4ev/BerryType');
  assert.equal(
    normalizeGithubRepo('https://github.com/ypBa4ev/BerryType/'),
    'ypBa4ev/BerryType'
  );
  assert.equal(
    normalizeGithubRepo('https://github.com/ypBa4ev/BerryType.git'),
    'ypBa4ev/BerryType'
  );
  assert.equal(normalizeGithubRepo('not-a-repo'), '');
  assert.equal(normalizeGithubRepo('../evil/repo'), '');
  assert.equal(normalizeGithubRepo('owner/..'), '');
  assert.equal(normalizeGithubRepo('owner/repo?x=1'), '');
  assert.equal(normalizeGithubRepo(''), '');
});

test('isSafeGithubReleaseUrl and isSafeDictionaryHttpsUrl block unsafe URLs', () => {
  assert.equal(
    isSafeGithubReleaseUrl('https://github.com/ypBa4ev/BerryType/releases/download/v0.0.24/app.apk'),
    true
  );
  assert.equal(
    isSafeGithubReleaseUrl('https://objects.githubusercontent.com/some/asset'),
    true
  );
  assert.equal(isSafeGithubReleaseUrl('http://github.com/ypBa4ev/BerryType'), false);
  assert.equal(isSafeGithubReleaseUrl('https://evil.example/app.apk'), false);
  assert.equal(isSafeGithubReleaseUrl('javascript:alert(1)'), false);

  assert.equal(isSafeDictionaryHttpsUrl('https://example.com/dict.txt'), true);
  assert.equal(isSafeDictionaryHttpsUrl('http://example.com/dict.txt'), false);
  assert.equal(isSafeDictionaryHttpsUrl('https://localhost/dict.txt'), false);
  assert.equal(isSafeDictionaryHttpsUrl('https://127.0.0.1/dict.txt'), false);
  assert.equal(isSafeDictionaryHttpsUrl('https://169.254.169.254/latest'), false);
  assert.equal(isSafeDictionaryHttpsUrl('https://192.168.1.10/dict.txt'), false);
  assert.equal(isSafeDictionaryHttpsUrl('data:text/plain,hello'), false);
});

test('parseSemverTuple and isNewerVersion compare release tags accurately', () => {
  assert.deepEqual(parseSemverTuple('v0.0.28-b14'), [0, 0, 28]);
  assert.deepEqual(parseSemverTuple('0.0.27'), [0, 0, 27]);
  assert.equal(parseSemverTuple('latest'), null);

  assert.equal(isNewerVersion('v0.0.28-b1', '0.0.27'), true);
  assert.equal(isNewerVersion('v0.1.0', '0.0.27'), true);
  assert.equal(isNewerVersion('v0.0.27-b10', '0.0.27'), false);
  assert.equal(isNewerVersion('v0.0.26', '0.0.27'), false);
  assert.equal(APP_VERSION, '0.0.34');
  assert.ok(APP_VERSION_CODE >= 264);
  assert.equal(DEFAULT_GITHUB_REPO, 'ypBa4ev/BerryType');
});

test('auto-update interval helpers normalize values, gate due checks, and format timestamps', async () => {
  const mod = await import('./appVersion');
  assert.deepEqual([...mod.AUTO_UPDATE_INTERVAL_OPTIONS], [0, 1, 6, 12, 24]);
  assert.equal(mod.normalizeAutoUpdateIntervalHours(0), 0);
  assert.equal(mod.normalizeAutoUpdateIntervalHours(1), 1);
  assert.equal(mod.normalizeAutoUpdateIntervalHours(6), 6);
  assert.equal(mod.normalizeAutoUpdateIntervalHours(12), 12);
  assert.equal(mod.normalizeAutoUpdateIntervalHours(24), 24);
  assert.equal(mod.normalizeAutoUpdateIntervalHours(99), 24);
  assert.equal(mod.normalizeAutoUpdateIntervalHours('bad'), 24);

  assert.equal(mod.formatAutoUpdateIntervalLabel(0), 'Выкл');
  assert.equal(mod.formatAutoUpdateIntervalLabel(6), '6 ч');

  const now = 1_800_000_000_000;
  assert.equal(mod.shouldAutoCheckUpdate({ intervalHours: 0, lastCheckedAtMs: 0, nowMs: now }), false);
  assert.equal(mod.shouldAutoCheckUpdate({ intervalHours: 6, lastCheckedAtMs: 0, nowMs: now }), true);
  assert.equal(
    mod.shouldAutoCheckUpdate({ intervalHours: 6, lastCheckedAtMs: now - 5 * 3_600_000, nowMs: now }),
    false
  );
  assert.equal(
    mod.shouldAutoCheckUpdate({ intervalHours: 6, lastCheckedAtMs: now - 6 * 3_600_000, nowMs: now }),
    true
  );
  assert.equal(
    mod.shouldAutoCheckUpdate({ intervalHours: 1, lastCheckedAtMs: now + 10_000, nowMs: now }),
    false
  );

  assert.equal(mod.formatLastCheckedRelative(0, now), 'никогда');
  assert.equal(mod.formatLastCheckedRelative(now - 20_000, now), 'только что');
  assert.equal(mod.formatLastCheckedRelative(now - 14 * 60_000, now), '14 мин назад');
  assert.equal(mod.formatLastCheckedRelative(now - 3 * 3_600_000, now), '3 ч назад');
  assert.equal(mod.formatLastCheckedRelative(now - 2 * 86_400_000, now), '2 дн назад');
});

