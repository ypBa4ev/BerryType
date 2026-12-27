export const TOUCH_OFFSET_MIN = -12;
export const TOUCH_OFFSET_MAX = 12;
export const TOUCH_OFFSET_STEP = 0.5;
export const TOUCH_CALIBRATION_MIN_ACTIVE_OFFSET = 0.25;
export const TOUCH_CALIBRATION_MAX_SAMPLES = 5000;
export const DEFAULT_TOUCH_CALIBRATION_ENABLED = true;
export const DEFAULT_TOUCH_CALIBRATION_AUTO = true;

export interface TouchCalibrationOffset {
  offsetX: number;
  offsetY: number;
}

export interface TouchCalibrationState extends TouchCalibrationOffset {
  sampleCount: number;
}

export interface TouchKeyRectCenter {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface TouchSampleDelta {
  dx: number;
  dy: number;
}

export function clampTouchOffset(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const clamped = Math.max(TOUCH_OFFSET_MIN, Math.min(TOUCH_OFFSET_MAX, raw));
  const rounded = Math.round(clamped * 2) / 2;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function clampTouchCalibrationSamples(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(TOUCH_CALIBRATION_MAX_SAMPLES, Math.round(raw)));
}

export function applyTouchBiasSample(
  current: TouchCalibrationState,
  dx: number,
  dy: number,
  keyWidth: number,
  keyHeight: number
): TouchCalibrationState {
  if (
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    !Number.isFinite(keyWidth) ||
    !Number.isFinite(keyHeight) ||
    keyWidth <= 4 ||
    keyHeight <= 4
  ) {
    return current;
  }

  // Reject edge drags or accidental slips far outside key surface
  if (Math.abs(dx) > keyWidth * 0.65 || Math.abs(dy) > keyHeight * 0.65) {
    return current;
  }

  const count = clampTouchCalibrationSamples(current.sampleCount);
  const alpha =
    count < 20
      ? Math.max(0.06, Math.min(0.25, 1 / (count + 1)))
      : 0.05;

  const rawX = current.offsetX + (dx - current.offsetX) * alpha;
  const rawY = current.offsetY + (dy - current.offsetY) * alpha;
  const nextX = Math.max(TOUCH_OFFSET_MIN, Math.min(TOUCH_OFFSET_MAX, rawX));
  const nextY = Math.max(TOUCH_OFFSET_MIN, Math.min(TOUCH_OFFSET_MAX, rawY));

  return {
    offsetX: Math.round(nextX * 100) / 100,
    offsetY: Math.round(nextY * 100) / 100,
    sampleCount: Math.min(TOUCH_CALIBRATION_MAX_SAMPLES, count + 1),
  };
}

export function computeGuidedCalibrationOffset(
  samples: readonly TouchSampleDelta[]
): TouchCalibrationState | null {
  const valid = samples.filter(
    (s) =>
      Number.isFinite(s.dx) &&
      Number.isFinite(s.dy) &&
      Math.abs(s.dx) <= 32 &&
      Math.abs(s.dy) <= 32
  );
  if (valid.length === 0) return null;

  const trimmedMean = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => a - b);
    if (sorted.length >= 6) {
      const slice = sorted.slice(1, sorted.length - 1);
      return slice.reduce((acc, v) => acc + v, 0) / slice.length;
    }
    return sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
  };

  return {
    offsetX: clampTouchOffset(trimmedMean(valid.map((s) => s.dx))),
    offsetY: clampTouchOffset(trimmedMean(valid.map((s) => s.dy))),
    sampleCount: valid.length,
  };
}

/**
 * Given a raw touch point and the user's measured finger bias (offsetX, offsetY),
 * returns the nearest key ID after compensating (adjX = touchX - offsetX, adjY = touchY - offsetY).
 */
export function resolveCalibratedKeyId(
  touchX: number,
  touchY: number,
  keys: readonly TouchKeyRectCenter[],
  offsetX: number,
  offsetY: number,
  enabled: boolean,
  fallbackKeyId: string,
  defaultKeyWidth = 36,
  defaultKeyHeight = 46
): string {
  if (!enabled || keys.length === 0) return fallbackKeyId;
  const ox = clampTouchOffset(offsetX);
  const oy = clampTouchOffset(offsetY);
  if (
    Math.abs(ox) < TOUCH_CALIBRATION_MIN_ACTIVE_OFFSET &&
    Math.abs(oy) < TOUCH_CALIBRATION_MIN_ACTIVE_OFFSET
  ) {
    return fallbackKeyId;
  }

  // Compensate systematic finger landing bias
  const adjX = touchX - ox;
  const adjY = touchY - oy;

  let bestId = fallbackKeyId;
  let bestDist = Infinity;

  for (const key of keys) {
    const kw = key.width && key.width > 4 ? key.width : defaultKeyWidth;
    const kh = key.height && key.height > 4 ? key.height : defaultKeyHeight;
    const nx = (adjX - key.x) / kw;
    const ny = (adjY - key.y) / kh;
    if (Math.abs(nx) > 0.72 || Math.abs(ny) > 0.72) continue;
    const dist = nx * nx + ny * ny;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = key.id;
    }
  }

  return bestId;
}

export function formatTouchBiasSummary(
  offsetX: number,
  offsetY: number,
  enabled: boolean
): string {
  if (!enabled) return 'Выкл';
  const ox = clampTouchOffset(offsetX);
  const oy = clampTouchOffset(offsetY);
  if (Math.abs(ox) < 0.25 && Math.abs(oy) < 0.25) {
    return 'По центру';
  }
  const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  return `X ${fmt(ox)} · Y ${fmt(oy)}`;
}

export function describeTouchBiasDirection(offsetX: number, offsetY: number): string {
  const ox = clampTouchOffset(offsetX);
  const oy = clampTouchOffset(offsetY);
  const parts: string[] = [];
  if (ox <= -0.5) parts.push('левее');
  else if (ox >= 0.5) parts.push('правее');
  if (oy <= -0.5) parts.push('выше');
  else if (oy >= 0.5) parts.push('ниже');

  if (parts.length === 0) return 'Касания точно по центру клавиши';
  return `Палец обычно попадает ${parts.join(' и ')} центра`;
}
