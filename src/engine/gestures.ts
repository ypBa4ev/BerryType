import type { SwipeSensitivity } from './keyboardSettings';

export type KeyGestureKind =
  | 'tap'
  | 'flick-up'
  | 'swipe-down'
  | 'swipe-left-delete';

export interface GestureConfig {
  flickUpThresholdPx?: number;
  swipeDownThresholdPx?: number;
  swipeLeftThresholdPx?: number;
}

export interface ResolvedGestureThresholds {
  flickUpThresholdPx: number;
  swipeDownThresholdPx: number;
  swipeLeftThresholdPx: number;
  spacebarSwipeThresholdPx: number;
  spacebarUpThresholdPx: number;
  extensionSwipeThresholdPx: number;
  trackpadStepPx: number;
  holdCancelThresholdPx: number;
  altDragActivationPx: number;
}

export function resolveGestureConfig(
  sensitivity: SwipeSensitivity = 'medium'
): ResolvedGestureThresholds {
  switch (sensitivity) {
    case 'high':
      return {
        flickUpThresholdPx: 15,
        swipeDownThresholdPx: 17,
        swipeLeftThresholdPx: 44,
        spacebarSwipeThresholdPx: 26,
        spacebarUpThresholdPx: 16,
        extensionSwipeThresholdPx: 54,
        trackpadStepPx: 10,
        holdCancelThresholdPx: 11,
        altDragActivationPx: 11,
      };
    case 'low':
      return {
        flickUpThresholdPx: 32,
        swipeDownThresholdPx: 34,
        swipeLeftThresholdPx: 88,
        spacebarSwipeThresholdPx: 52,
        spacebarUpThresholdPx: 32,
        extensionSwipeThresholdPx: 98,
        trackpadStepPx: 20,
        holdCancelThresholdPx: 19,
        altDragActivationPx: 18,
      };
    case 'medium':
    default:
      return {
        flickUpThresholdPx: 22,
        swipeDownThresholdPx: 24,
        swipeLeftThresholdPx: 64,
        spacebarSwipeThresholdPx: 36,
        spacebarUpThresholdPx: 22,
        extensionSwipeThresholdPx: 75,
        trackpadStepPx: 14,
        holdCancelThresholdPx: 14,
        altDragActivationPx: 14,
      };
  }
}

export function classifyKeyGesture(
  dx: number,
  dy: number,
  config: GestureConfig = {}
): KeyGestureKind {
  const flickUp = config.flickUpThresholdPx ?? 22;
  const swipeDown = config.swipeDownThresholdPx ?? 24;
  const swipeLeft = config.swipeLeftThresholdPx ?? 64;

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (dx <= -swipeLeft && absX > absY * 1.25) {
    return 'swipe-left-delete';
  }
  if (dy <= -flickUp && absY >= absX * 0.8) {
    return 'flick-up';
  }
  if (dy >= swipeDown && absY >= absX * 0.8) {
    return 'swipe-down';
  }
  return 'tap';
}

export function computeTrackpadCursorDelta(
  accumulatedDx: number,
  stepPx = 14
): { steps: number; remainderPx: number } {
  if (Math.abs(accumulatedDx) < stepPx) {
    return { steps: 0, remainderPx: accumulatedDx };
  }
  const steps = Math.trunc(accumulatedDx / stepPx);
  const remainderPx = accumulatedDx - steps * stepPx;
  return { steps, remainderPx };
}

export type SpacebarGesture = 'swipe-up' | 'switch-lang' | 'none';

export function classifySpacebarSwipe(
  dx: number,
  dy: number,
  thresholdPx = 36,
  upThresholdPx = 22
): SpacebarGesture {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (dy <= -upThresholdPx && absY >= absX * 0.9) {
    return 'swipe-up';
  }
  if (absX >= thresholdPx && absX > absY * 1.1) {
    return 'switch-lang';
  }
  return 'none';
}

export const BACKSPACE_HOLD_INITIAL_DELAY_MS = 380;
export const KEY_HOLD_POPUP_DELAY_MS = 380;
export const HOLD_MOVE_CANCEL_THRESHOLD_PX = 14;

export function computeBackspaceRepeatDelayMs(repeatIndex: number): number {
  const safeIdx = Math.max(0, repeatIndex);
  return Math.max(28, Math.round(115 * Math.pow(0.82, safeIdx)));
}

export type AltPopupAlign = 'left' | 'center' | 'right';

export function resolveAltPopupAlign(
  col: number,
  rowLength: number,
  keyId?: string
): AltPopupAlign {
  if (keyId === 'comma' || col <= 1) return 'left';
  if (keyId === 'period' || (rowLength > 0 && col >= rowLength - 2)) {
    return 'right';
  }
  return 'center';
}

export function buildAltPopupDisplayChars(
  chars: readonly string[],
  align: AltPopupAlign
): { displayChars: string[]; defaultIndex: number } {
  if (chars.length === 0) {
    return { displayChars: [], defaultIndex: 0 };
  }
  if (align === 'right') {
    const reversed = [...chars].reverse();
    return { displayChars: reversed, defaultIndex: reversed.length - 1 };
  }
  return { displayChars: [...chars], defaultIndex: 0 };
}

export function resolveAltPopupIndexFromRange(
  pointerX: number,
  popupLeft: number,
  popupWidth: number,
  itemCount: number,
  dxFromStart: number,
  defaultIndex = 0,
  dragActivationPx = 14
): number {
  if (itemCount <= 1) return 0;
  const clampedDefault = Math.max(0, Math.min(itemCount - 1, defaultIndex));
  if (Math.abs(dxFromStart) < dragActivationPx || popupWidth <= 0) {
    return clampedDefault;
  }
  const ratio = (pointerX - popupLeft) / popupWidth;
  const idx = Math.floor(ratio * itemCount);
  return Math.max(0, Math.min(itemCount - 1, idx));
}

