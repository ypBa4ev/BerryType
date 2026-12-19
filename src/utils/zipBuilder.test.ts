import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, createZipArchive } from './zipBuilder';

test('crc32 matches standard IEEE 802.3 checksum for ASCII input', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('createZipArchive generates valid PKZIP local header, central directory, and EOCD', () => {
  const zip = createZipArchive([
    { path: 'README.md', content: '# BerryType\n' },
    { path: 'android/settings.gradle.kts', content: 'rootProject.name = "BerryType"\n' },
  ]);

  const view = new DataView(zip.buffer);
  // Local file header magic PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);

  // Locate EOCD at the end (22 bytes)
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2); // 2 entries
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  const decoded = new TextDecoder().decode(zip);
  assert.ok(decoded.includes('README.md'));
  assert.ok(decoded.includes('android/settings.gradle.kts'));
});
