import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_APP_LAYOUT_PROFILES,
  formatAppDisplayLabel,
  inferDefaultAppLang,
  normalizeAppLayoutProfiles,
  normalizePackageName,
  removeAppLayoutProfile,
  resolvePerAppProfile,
  upsertAppLayoutProfile,
} from './perAppMemory';

test('normalizePackageName trims, lowercases, strips invalid chars, and enforces length bounds', () => {
  assert.equal(normalizePackageName('  Org.Telegram.Messenger!  '), 'org.telegram.messenger');
  assert.equal(normalizePackageName('a'), '');
  assert.equal(normalizePackageName(''), '');
  assert.equal(normalizePackageName(null), '');
  assert.equal(normalizePackageName('com.' + 'x'.repeat(200)).length, 160);
});

test('inferDefaultAppLang picks EN for terminals/code editors and RU for browsers/messengers', () => {
  // Terminals / SSH / code editors -> EN
  assert.equal(inferDefaultAppLang('com.termux'), 'en');
  assert.equal(inferDefaultAppLang('com.server.auditor.ssh.client'), 'en');
  assert.equal(inferDefaultAppLang('com.foxdebug.acode'), 'en');
  assert.equal(inferDefaultAppLang('com.github.android'), 'en');
  assert.equal(inferDefaultAppLang('org.connectbot'), 'en');
  assert.equal(inferDefaultAppLang('ru.iiec.pydroid3'), 'en');
  assert.equal(inferDefaultAppLang('com.rhmsoft.code'), 'en');

  // Browsers (address bar doubles as search) -> RU
  assert.equal(inferDefaultAppLang('com.android.chrome'), 'ru');
  assert.equal(inferDefaultAppLang('org.mozilla.firefox'), 'ru');
  assert.equal(inferDefaultAppLang('org.mozilla.fenix'), 'ru');
  assert.equal(inferDefaultAppLang('com.yandex.browser'), 'ru');
  assert.equal(inferDefaultAppLang('com.brave.browser'), 'ru');
  assert.equal(inferDefaultAppLang('com.sec.android.app.sbrowser'), 'ru');
  assert.equal(inferDefaultAppLang('com.microsoft.emmx'), 'ru');
  assert.equal(inferDefaultAppLang('com.duckduckgo.mobile.android'), 'ru');

  // Messengers / social -> RU
  assert.equal(inferDefaultAppLang('org.telegram.messenger'), 'ru');
  assert.equal(inferDefaultAppLang('com.radolyn.ayugram'), 'ru');
  assert.equal(inferDefaultAppLang('com.whatsapp'), 'ru');
  assert.equal(inferDefaultAppLang('com.vkontakte.android'), 'ru');
  assert.equal(inferDefaultAppLang('com.discord'), 'ru');
  assert.equal(inferDefaultAppLang('com.android.mms'), 'ru');
  assert.equal(inferDefaultAppLang('ru.max.messenger'), 'ru');

  // Generic / unknown -> null
  assert.equal(inferDefaultAppLang('com.google.android.keep'), null);
  assert.equal(inferDefaultAppLang('com.example.calculator'), null);
  assert.equal(inferDefaultAppLang('com.example.climax'), null); // short token boundary check for 'max'
  assert.equal(inferDefaultAppLang(''), null);
});

test('resolvePerAppProfile prioritizes saved profiles, falls back to heuristics, and skips sensitive fields', () => {
  const saved = upsertAppLayoutProfile(
    [],
    'com.android.chrome',
    { isRussian: false, layoutMode: 't9' },
    MAX_APP_LAYOUT_PROFILES,
    1000
  );

  // Saved overrides heuristic
  assert.deepEqual(
    resolvePerAppProfile({
      packageName: 'com.android.chrome',
      profiles: saved,
      enabled: true,
      fallbackIsRussian: true,
      fallbackLayoutMode: 'qwerty',
    }),
    {
      packageName: 'com.android.chrome',
      isRussian: false,
      layoutMode: 't9',
      source: 'saved',
    }
  );

  // Heuristic for browser URI field still defaults to RU
  assert.deepEqual(
    resolvePerAppProfile({
      packageName: 'org.mozilla.firefox',
      profiles: saved,
      enabled: true,
      fieldKind: 'uri',
      fallbackIsRussian: false,
      fallbackLayoutMode: 'qwerty',
    }),
    {
      packageName: 'org.mozilla.firefox',
      isRussian: true,
      layoutMode: 'qwerty',
      source: 'heuristic',
    }
  );

  // Heuristic for terminal defaults to EN
  assert.deepEqual(
    resolvePerAppProfile({
      packageName: 'com.termux',
      profiles: saved,
      enabled: true,
      fallbackIsRussian: true,
      fallbackLayoutMode: 'qwerty',
    }),
    {
      packageName: 'com.termux',
      isRussian: false,
      layoutMode: 'qwerty',
      source: 'heuristic',
    }
  );

  // Disabled / incognito / password / otp -> null
  assert.equal(
    resolvePerAppProfile({
      packageName: 'org.telegram.messenger',
      profiles: saved,
      enabled: false,
      fallbackIsRussian: false,
      fallbackLayoutMode: 'qwerty',
    }),
    null
  );
  assert.equal(
    resolvePerAppProfile({
      packageName: 'com.android.chrome',
      profiles: saved,
      enabled: true,
      isIncognito: true,
      fallbackIsRussian: true,
      fallbackLayoutMode: 'qwerty',
    }),
    null
  );
  assert.equal(
    resolvePerAppProfile({
      packageName: 'com.android.chrome',
      profiles: saved,
      enabled: true,
      fieldKind: 'password',
      fallbackIsRussian: true,
      fallbackLayoutMode: 'qwerty',
    }),
    null
  );
  assert.equal(
    resolvePerAppProfile({
      packageName: 'com.android.chrome',
      profiles: saved,
      enabled: true,
      fieldKind: 'otp',
      fallbackIsRussian: true,
      fallbackLayoutMode: 'qwerty',
    }),
    null
  );

  // Unknown app without saved profile -> null
  assert.equal(
    resolvePerAppProfile({
      packageName: 'com.google.android.keep',
      profiles: saved,
      enabled: true,
      fallbackIsRussian: true,
      fallbackLayoutMode: 'qwerty',
    }),
    null
  );
});

test('upsertAppLayoutProfile enforces LRU order and max capacity, and remove works', () => {
  let list = upsertAppLayoutProfile([], 'app.one', { isRussian: true, layoutMode: 'qwerty' }, 3, 1);
  list = upsertAppLayoutProfile(list, 'app.two', { isRussian: false, layoutMode: 't9' }, 3, 2);
  list = upsertAppLayoutProfile(list, 'app.three', { isRussian: true, layoutMode: 'qwerty' }, 3, 3);
  list = upsertAppLayoutProfile(list, 'app.one', { isRussian: false }, 3, 4);
  list = upsertAppLayoutProfile(list, 'app.four', { isRussian: true, layoutMode: 't9' }, 3, 5);

  assert.deepEqual(
    list.map((p) => p.packageName),
    ['app.four', 'app.one', 'app.three']
  );
  assert.equal(list[1].isRussian, false);
  assert.equal(list[1].layoutMode, 'qwerty');

  const afterRemove = removeAppLayoutProfile(list, 'APP.ONE');
  assert.deepEqual(
    afterRemove.map((p) => p.packageName),
    ['app.four', 'app.three']
  );
});

test('normalizeAppLayoutProfiles deduplicates and sorts by updatedAt desc', () => {
  const normalized = normalizeAppLayoutProfiles([
    { packageName: 'com.termux', isRussian: false, layoutMode: 'qwerty', updatedAt: 10 },
    { packageName: 'COM.TERMUX', isRussian: true, layoutMode: 't9', updatedAt: 99 },
    { packageName: 'org.telegram.messenger', isRussian: true, layoutMode: 'qwerty', updatedAt: 50 },
    { packageName: 'x', isRussian: true, layoutMode: 'qwerty', updatedAt: 100 },
  ]);
  assert.deepEqual(
    normalized.map((p) => p.packageName),
    ['org.telegram.messenger', 'com.termux']
  );
  assert.equal(formatAppDisplayLabel('com.android.chrome'), 'Chrome');
  assert.equal(formatAppDisplayLabel('org.custom.notes'), 'Notes');
});
