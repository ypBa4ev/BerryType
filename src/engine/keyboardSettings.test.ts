import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KEYBOARD_SETTINGS,
  resolveFlickChipMetrics,
  resolveKeyTypography,
  scaleKeyFont,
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

test('resolveKeyTypography resolves label modes, clamps scales, and scales fonts safely', () => {
  assert.deepEqual(resolveKeyTypography(DEFAULT_KEYBOARD_SETTINGS), {
    fontScalePercent: 100,
    subLabelFontPercent: 100,
    fontScale: 1,
    subLabelScale: 1,
    subLabelMode: 'both',
    showQwertyAltLabels: true,
    showT9PrimaryLetters: true,
    showT9SecondaryLegend: true,
    bold: false,
  });

  assert.deepEqual(
    resolveKeyTypography({
      keyFontSizePercent: 120,
      keySubLabelFontPercent: 85,
      keySubLabelMode: 'primary',
      keyFontBold: true,
    }),
    {
      fontScalePercent: 120,
      subLabelFontPercent: 85,
      fontScale: 1.2,
      subLabelScale: 0.85,
      subLabelMode: 'primary',
      showQwertyAltLabels: true,
      showT9PrimaryLetters: true,
      showT9SecondaryLegend: false,
      bold: true,
    }
  );

  assert.deepEqual(
    resolveKeyTypography({
      keyFontSizePercent: 999,
      keySubLabelFontPercent: 10,
      keySubLabelMode: 'digits',
      keyFontBold: false,
    }),
    {
      fontScalePercent: 135,
      subLabelFontPercent: 70,
      fontScale: 1.35,
      subLabelScale: 0.7,
      subLabelMode: 'digits',
      showQwertyAltLabels: false,
      showT9PrimaryLetters: false,
      showT9SecondaryLegend: false,
      bold: false,
    }
  );

  assert.equal(scaleKeyFont(16, 1.25, 11, 24), 20);
  assert.equal(scaleKeyFont(16, 2, 11, 24), 24);
  assert.equal(scaleKeyFont(10, 0.5, 7, 15), 7);
});

