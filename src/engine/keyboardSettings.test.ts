import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KEYBOARD_SETTINGS,
  resolveFlickChipMetrics,
} from './keyboardSettings';

test('resolveFlickChipMetrics uses auto defaults and clamps custom dimensions', () => {
  assert.deepEqual(resolveFlickChipMetrics(DEFAULT_KEYBOARD_SETTINGS, 18), {
    fontSizePx: 18,
    widthPx: null,
    heightPx: null,
    outlined: false,
  });

  assert.deepEqual(
    resolveFlickChipMetrics(
      {
        flickChipFontSize: 22,
        flickChipWidthPx: 120,
        flickChipHeightPx: 30,
        flickChipOutlined: true,
      },
      18
    ),
    {
      fontSizePx: 22,
      widthPx: 120,
      heightPx: 30,
      outlined: true,
    }
  );

  assert.deepEqual(
    resolveFlickChipMetrics(
      {
        flickChipFontSize: 40,
        flickChipWidthPx: 12,
        flickChipHeightPx: 99,
        flickChipOutlined: false,
      },
      18
    ),
    {
      fontSizePx: 26,
      widthPx: 36,
      heightPx: 48,
      outlined: false,
    }
  );
});
