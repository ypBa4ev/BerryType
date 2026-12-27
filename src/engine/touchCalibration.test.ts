import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTouchBiasSample,
  clampTouchOffset,
  computeGuidedCalibrationOffset,
  describeTouchBiasDirection,
  formatTouchBiasSummary,
  resolveCalibratedKeyId,
  type TouchKeyRectCenter,
} from './touchCalibration';

const SAMPLE_KEYS: TouchKeyRectCenter[] = [
  { id: 'f', x: 100, y: 100, width: 32, height: 44 },
  { id: 'g', x: 132, y: 100, width: 32, height: 44 },
  { id: 'h', x: 164, y: 100, width: 32, height: 44 },
  { id: 'c', x: 112, y: 144, width: 32, height: 44 },
  { id: 'v', x: 144, y: 144, width: 32, height: 44 },
];

test('clampTouchOffset bounds values to [-12, 12] on 0.5 steps', () => {
  assert.equal(clampTouchOffset(-25), -12);
  assert.equal(clampTouchOffset(25), 12);
  assert.equal(clampTouchOffset(3.26), 3.5);
  assert.equal(clampTouchOffset(-0.1), 0);
  assert.equal(clampTouchOffset(Number.NaN), 0);
});

test('applyTouchBiasSample learns finger drift gradually and rejects outliers', () => {
  let state = { offsetX: 0, offsetY: 0, sampleCount: 0 };
  for (let i = 0; i < 30; i++) {
    state = applyTouchBiasSample(state, -4, 5, 32, 44);
  }
  assert.ok(state.offsetX < -2.5 && state.offsetX > -4.5);
  assert.ok(state.offsetY > 3.2 && state.offsetY < 5.5);
  assert.equal(state.sampleCount, 30);

  // Huge slip outlier is ignored completely
  const afterOutlier = applyTouchBiasSample(state, 99, -99, 32, 44);
  assert.deepEqual(afterOutlier, state);
});

test('computeGuidedCalibrationOffset uses trimmed mean to ignore one mis-tap', () => {
  const result = computeGuidedCalibrationOffset([
    { dx: -4, dy: 5 },
    { dx: -3.5, dy: 4.5 },
    { dx: -4.2, dy: 5.1 },
    { dx: -3.8, dy: 4.8 },
    { dx: -4.1, dy: 5.0 },
    { dx: -3.9, dy: 4.9 },
    { dx: 18, dy: -16 }, // outlier
    { dx: -4.0, dy: 5.0 },
  ]);
  assert.ok(result);
  assert.ok(Math.abs(result.offsetX - -3.5) <= 1.0);
  assert.ok(Math.abs(result.offsetY - 4.5) <= 1.0);
  assert.equal(result.sampleCount, 8);
});

test('resolveCalibratedKeyId compensates finger landing below and left of key center', () => {
  // User's finger lands 6px left and 8px below the intended key 'g' (center 132, 100)
  // Raw touch lands at (126, 108), wait — test boundary right near 'f' / 'g' edge (116)
  // Intended 'g' (132, 100), finger lands -10px left -> raw touch x = 122? Better: x = 113 (on 'f' side)
  const hitCalibrated = resolveCalibratedKeyId(
    113,
    102,
    SAMPLE_KEYS,
    -6, // finger hits left of center
    2,  // finger hits slightly below center
    true,
    'f'
  );
  // adjX = 113 - (-6) = 119 -> closer to 'g' (132) than 'f' (100)? |119-132|=13 vs |119-100|=19 -> 'g'!
  assert.equal(hitCalibrated, 'g');

  // Disabled calibration preserves fallback key
  assert.equal(
    resolveCalibratedKeyId(113, 102, SAMPLE_KEYS, -6, 2, false, 'f'),
    'f'
  );

  // Zero offset preserves fallback key
  assert.equal(
    resolveCalibratedKeyId(113, 102, SAMPLE_KEYS, 0, 0, true, 'f'),
    'f'
  );
});

test('summary and direction helpers produce concise Russian descriptions', () => {
  assert.equal(formatTouchBiasSummary(-2.5, 3.0, true), 'X -2.5 · Y +3.0');
  assert.equal(formatTouchBiasSummary(0, 0, true), 'По центру');
  assert.equal(formatTouchBiasSummary(-2.5, 3.0, false), 'Выкл');
  assert.equal(describeTouchBiasDirection(-2, 3), 'Палец обычно попадает левее и ниже центра');
  assert.equal(describeTouchBiasDirection(0, 0), 'Касания точно по центру клавиши');
});
