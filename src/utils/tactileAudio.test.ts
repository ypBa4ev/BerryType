import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHapticPulseMs } from './tactileAudio';

test('computeHapticPulseMs differentiates haptic feedback mode and custom durations', () => {
  assert.equal(computeHapticPulseMs(0, 'tap', true), 10);
  assert.equal(computeHapticPulseMs(0, 'flick', true), 14);
  assert.equal(computeHapticPulseMs(0, 'enter', true), 14);

  assert.equal(computeHapticPulseMs(0, 'tap', false), 16);
  assert.equal(computeHapticPulseMs(0, 'flick', false), 21);

  assert.equal(computeHapticPulseMs(20, 'tap', true), 20);
  assert.equal(computeHapticPulseMs(20, 'flick', true), 23);
  assert.equal(computeHapticPulseMs(20, 'tap', false), 20);
  assert.equal(computeHapticPulseMs(20, 'flick', false), 26);

  assert.equal(computeHapticPulseMs(55, 'flick', false), 60);
});
