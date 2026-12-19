import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAltPopupDisplayChars,
  classifyKeyGesture,
  classifySpacebarSwipe,
  computeBackspaceRepeatDelayMs,
  computeTrackpadCursorDelta,
  resolveAltPopupAlign,
  resolveAltPopupIndexFromRange,
  resolveGestureConfig,
} from './gestures';

test('computeBackspaceRepeatDelayMs accelerates smoothly down to minimum floor', () => {
  const delays = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12].map(computeBackspaceRepeatDelayMs);
  assert.equal(delays[0], 115);
  assert.ok(delays[1] < delays[0]);
  assert.ok(delays[3] < delays[1]);
  assert.ok(delays[6] < delays[3]);
  assert.equal(delays[8], 28);
  assert.equal(delays[9], 28);
});

test('resolveAltPopupAlign anchors edge keys inward so popups never clip', () => {
  assert.equal(resolveAltPopupAlign(1, 5, 'comma'), 'left');
  assert.equal(resolveAltPopupAlign(0, 11, 'й'), 'left');
  assert.equal(resolveAltPopupAlign(4, 11, 'е'), 'center');
  assert.equal(resolveAltPopupAlign(10, 11, 'х'), 'right');
  assert.equal(resolveAltPopupAlign(4, 6, 'period'), 'right');
});

test('buildAltPopupDisplayChars places primary option adjacent to finger on right-aligned keys', () => {
  const left = buildAltPopupDisplayChars(['!', '?', ';'], 'left');
  assert.deepEqual(left.displayChars, ['!', '?', ';']);
  assert.equal(left.defaultIndex, 0);

  const right = buildAltPopupDisplayChars(['ъ', '[', ']'], 'right');
  assert.deepEqual(right.displayChars, [']', '[', 'ъ']);
  assert.equal(right.defaultIndex, 2);
  assert.equal(right.displayChars[right.defaultIndex], 'ъ');
});

test('resolveAltPopupIndexFromRange preserves default until drag threshold then tracks pointer', () => {
  // Within deadzone -> keeps right-aligned default (index 2)
  assert.equal(
    resolveAltPopupIndexFromRange(310, 220, 102, 3, -5, 2),
    2
  );
  // Drag left to middle pill -> index 1
  assert.equal(
    resolveAltPopupIndexFromRange(271, 220, 102, 3, -44, 2),
    1
  );
  // Drag left to first pill -> index 0
  assert.equal(
    resolveAltPopupIndexFromRange(235, 220, 102, 3, -80, 2),
    0
  );
  // Clamps outside bounds
  assert.equal(
    resolveAltPopupIndexFromRange(100, 220, 102, 3, -150, 2),
    0
  );
  assert.equal(
    resolveAltPopupIndexFromRange(400, 220, 102, 3, 40, 2),
    2
  );
});

test('resolveGestureConfig scales swipe thresholds strictly (high < medium < low)', () => {
  const high = resolveGestureConfig('high');
  const med = resolveGestureConfig('medium');
  const low = resolveGestureConfig('low');

  assert.ok(high.flickUpThresholdPx < med.flickUpThresholdPx && med.flickUpThresholdPx < low.flickUpThresholdPx);
  assert.ok(high.swipeDownThresholdPx < med.swipeDownThresholdPx && med.swipeDownThresholdPx < low.swipeDownThresholdPx);
  assert.ok(high.swipeLeftThresholdPx < med.swipeLeftThresholdPx && med.swipeLeftThresholdPx < low.swipeLeftThresholdPx);
  assert.ok(high.spacebarSwipeThresholdPx < med.spacebarSwipeThresholdPx && med.spacebarSwipeThresholdPx < low.spacebarSwipeThresholdPx);
  assert.ok(high.spacebarUpThresholdPx < med.spacebarUpThresholdPx && med.spacebarUpThresholdPx < low.spacebarUpThresholdPx);
  assert.ok(high.trackpadStepPx < med.trackpadStepPx && med.trackpadStepPx < low.trackpadStepPx);

  // 17px upward swipe triggers flick-up in high sensitivity, stays tap in medium/low
  assert.equal(classifyKeyGesture(0, -17, high), 'flick-up');
  assert.equal(classifyKeyGesture(0, -17, med), 'tap');
  assert.equal(classifyKeyGesture(0, -17, low), 'tap');

  // 28px horizontal spacebar swipe switches lang in high sensitivity only
  assert.equal(
    classifySpacebarSwipe(28, 0, high.spacebarSwipeThresholdPx, high.spacebarUpThresholdPx),
    'switch-lang'
  );
  assert.equal(
    classifySpacebarSwipe(28, 0, med.spacebarSwipeThresholdPx, med.spacebarUpThresholdPx),
    'none'
  );

  // Trackpad speed adjusts with stepPx
  assert.equal(computeTrackpadCursorDelta(20, high.trackpadStepPx).steps, 2);
  assert.equal(computeTrackpadCursorDelta(20, low.trackpadStepPx).steps, 1);
});
