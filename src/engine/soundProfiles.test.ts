import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SOUND_PROFILE,
  SOUND_KEY_ROLES,
  SOUND_PROFILE_IDS,
  SOUND_PROFILE_PRESETS,
  getSoundProfilePreset,
  normalizeSoundProfile,
  resolveSoundKeyRoleFromKind,
  resolveSoundKeySpec,
} from './soundProfiles';

test('all four sound profile presets define valid acoustic parameters for every role', () => {
  assert.deepEqual(SOUND_PROFILE_IDS, ['blackberry', 'nokia', 'soft', 'mechanical']);
  assert.equal(SOUND_PROFILE_PRESETS.length, 4);

  for (const preset of SOUND_PROFILE_PRESETS) {
    assert.ok(preset.label.length > 0);
    assert.ok(preset.shortLabel.length > 0);
    for (const role of SOUND_KEY_ROLES) {
      const spec = preset.roles[role];
      assert.ok(spec.baseFreq >= 200 && spec.baseFreq <= 4000);
      assert.ok(spec.overtoneFreq > spec.baseFreq);
      assert.ok(spec.durationMs >= 8 && spec.durationMs <= 40);
      assert.ok(spec.decay >= 100 && spec.decay <= 500);
      assert.ok(spec.snapAmp >= 0 && spec.snapAmp <= 1);
      assert.ok(spec.volumeScale >= 0.5 && spec.volumeScale <= 1.3);
      assert.ok(spec.rate >= 0.8 && spec.rate <= 1.2);
    }
  }
});

test('normalizeSoundProfile falls back to blackberry on unknown values', () => {
  assert.equal(normalizeSoundProfile('nokia'), 'nokia');
  assert.equal(normalizeSoundProfile(' SOFT '), 'soft');
  assert.equal(normalizeSoundProfile('mechanical'), 'mechanical');
  assert.equal(normalizeSoundProfile('unknown'), DEFAULT_SOUND_PROFILE);
  assert.equal(normalizeSoundProfile(null), DEFAULT_SOUND_PROFILE);
  assert.equal(getSoundProfilePreset('invalid').id, 'blackberry');
});

test('resolveSoundKeySpec distinguishes space, enter, and backspace when special tones are enabled', () => {
  for (const id of SOUND_PROFILE_IDS) {
    const std = resolveSoundKeySpec(id, 'standard', true);
    const space = resolveSoundKeySpec(id, 'space', true);
    const enter = resolveSoundKeySpec(id, 'enter', true);
    const bs = resolveSoundKeySpec(id, 'backspace', true);
    const flick = resolveSoundKeySpec(id, 'flick', true);

    assert.notEqual(space.baseFreq, std.baseFreq, `${id}: space should differ from standard`);
    assert.notEqual(enter.baseFreq, std.baseFreq, `${id}: enter should differ from standard`);
    assert.notEqual(bs.baseFreq, std.baseFreq, `${id}: backspace should differ from standard`);
    assert.ok(space.baseFreq < std.baseFreq, `${id}: space should sound deeper than standard`);
    assert.notEqual(flick.baseFreq, std.baseFreq, `${id}: flick should differ from standard`);

    // When disabled, special keys reuse standard click while flick stays distinct
    assert.deepEqual(resolveSoundKeySpec(id, 'space', false), std);
    assert.deepEqual(resolveSoundKeySpec(id, 'enter', false), std);
    assert.deepEqual(resolveSoundKeySpec(id, 'backspace', false), std);
    assert.deepEqual(resolveSoundKeySpec(id, 'flick', false), flick);
  }
});

test('resolveSoundKeyRoleFromKind maps tactile kinds to sound roles', () => {
  assert.equal(resolveSoundKeyRoleFromKind('tap'), 'standard');
  assert.equal(resolveSoundKeyRoleFromKind('flick'), 'flick');
  assert.equal(resolveSoundKeyRoleFromKind('space'), 'space');
  assert.equal(resolveSoundKeyRoleFromKind('enter'), 'enter');
  assert.equal(resolveSoundKeyRoleFromKind('delete'), 'backspace');
});
