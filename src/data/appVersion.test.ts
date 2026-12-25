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
  assert.equal(APP_VERSION, '0.0.32');
  assert.ok(APP_VERSION_CODE >= 262);
  assert.equal(DEFAULT_GITHUB_REPO, 'ypBa4ev/BerryType');
});
