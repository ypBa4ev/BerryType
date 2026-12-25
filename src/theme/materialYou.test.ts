import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_PRESETS,
  MONET_THEMES,
  deriveAccentTokens,
  ensureReadableText,
  getContrastRatio,
  hexToHsl,
  hslToHex,
  normalizeAccentHex,
  pickReadableOnColor,
  resolveMonetTokens,
  type MonetSeedId,
} from './materialYou';

test('resolveMonetTokens returns light, dark, and true-black AMOLED tokens for all Monet seeds', () => {
  const seeds = Object.keys(MONET_THEMES) as MonetSeedId[];
  assert.ok(seeds.length >= 5);

  for (const seed of seeds) {
    const light = resolveMonetTokens(seed, 'light');
    const dark = resolveMonetTokens(seed, 'dark');
    const amoled = resolveMonetTokens(seed, 'amoled');

    assert.equal(light, MONET_THEMES[seed].light);
    assert.equal(dark, MONET_THEMES[seed].dark);
    assert.equal(amoled.keyboardBg, '#000000');
    assert.equal(amoled.stripBg, '#000000');
    assert.equal(amoled.phoneHeaderBg, '#000000');
    assert.equal(amoled.keyShadow, '#000000');
    assert.equal(amoled.keyBg, '#0B0B0D');
    assert.equal(amoled.primary, dark.primary);
    assert.equal(amoled.primaryContainer, dark.primaryContainer);
    assert.notEqual(amoled.keyboardBg, dark.keyboardBg);
  }
});

test('normalizeAccentHex normalizes shorthand and rejects invalid values', () => {
  assert.equal(normalizeAccentHex('#0af'), '#00AAFF');
  assert.equal(normalizeAccentHex('e11d48'), '#E11D48');
  assert.equal(normalizeAccentHex('  #2563eb  '), '#2563EB');
  assert.equal(normalizeAccentHex(''), null);
  assert.equal(normalizeAccentHex('   '), null);
  assert.equal(normalizeAccentHex('#12345'), null);
  assert.equal(normalizeAccentHex('not-a-color'), null);
});

test('customAccentHex overrides Monet accent while keeping base surfaces and strong contrast', () => {
  assert.ok(ACCENT_PRESETS.length >= 6);
  for (const preset of ACCENT_PRESETS) {
    const light = resolveMonetTokens('sage', 'light', preset.hex);
    const dark = resolveMonetTokens('sage', 'dark', preset.hex);
    const amoled = resolveMonetTokens('sage', 'amoled', preset.hex);

    assert.equal(light.keyboardBg, MONET_THEMES.sage.light.keyboardBg);
    assert.equal(dark.keyboardBg, MONET_THEMES.sage.dark.keyboardBg);
    assert.equal(amoled.keyboardBg, '#000000');

    assert.ok(getContrastRatio(light.primary, light.onPrimary) >= 4.5, `${preset.id} light primary contrast`);
    assert.ok(getContrastRatio(dark.primary, dark.onPrimary) >= 4.5, `${preset.id} dark primary contrast`);
    assert.ok(getContrastRatio(amoled.flickBg, amoled.flickText) >= 4.5, `${preset.id} amoled flick contrast`);
  }

  // Dark input gets lifted in dark mode; bright yellow gets darkened slightly in light mode and picks dark text
  const darkNavy = deriveAccentTokens('#101828', true)!;
  assert.notEqual(darkNavy.primary, '#101828');
  assert.ok(getContrastRatio(darkNavy.primary, '#000000') >= 4.5);

  const brightYellow = deriveAccentTokens('#FFEE00', false)!;
  assert.notEqual(brightYellow.primary, '#FFEE00');
  assert.equal(brightYellow.onPrimary, '#111315');
  assert.ok(getContrastRatio(brightYellow.primary, brightYellow.onPrimary) >= 4.5);

  // Invalid/empty customAccentHex leaves base Monet palette untouched
  assert.equal(resolveMonetTokens('cobalt', 'light', ''), MONET_THEMES.cobalt.light);
  assert.equal(resolveMonetTokens('cobalt', 'dark', 'zzz'), MONET_THEMES.cobalt.dark);
});

test('extreme acid, pastel, white, and black accents always pick readable text with WCAG >= 4.5', () => {
  const extremes = ['#FFFF00', '#00FF66', '#B6FF00', '#00FFFF', '#FFFFFF', '#F8FAFC', '#000000', '#1E293B', '#E11D48', '#2563EB'];
  for (const hex of extremes) {
    for (const isDark of [false, true]) {
      const derived = deriveAccentTokens(hex, isDark)!;
      assert.ok(derived, `derived missing for ${hex}`);
      assert.ok(
        getContrastRatio(derived.primary, derived.onPrimary) >= 4.5,
        `${hex} (dark=${isDark}) primary/onPrimary contrast`
      );
      assert.ok(
        getContrastRatio(derived.primaryContainer, derived.onPrimaryContainer) >= 4.5,
        `${hex} (dark=${isDark}) container contrast`
      );
      assert.ok(
        getContrastRatio(derived.flickBg, derived.flickText) >= 4.5,
        `${hex} (dark=${isDark}) flick contrast`
      );
      assert.ok(
        getContrastRatio(derived.bubbleOutgoing, derived.bubbleOutgoingText) >= 4.5,
        `${hex} (dark=${isDark}) bubble contrast`
      );
    }
  }
  assert.equal(pickReadableOnColor('#FFFF00'), '#111315');
  assert.equal(pickReadableOnColor('#00FF66'), '#111315');
  assert.equal(pickReadableOnColor('#00FFFF'), '#111315');
  assert.equal(pickReadableOnColor('#2563EB'), '#FFFFFF');
  assert.equal(ensureReadableText('#FFFF00', '#FFFFFF'), '#111315');
});

test('hexToHsl and hslToHex convert slider values cleanly', () => {
  assert.deepEqual(hexToHsl('#FF0000'), { h: 0, s: 100, l: 50 });
  assert.deepEqual(hexToHsl('#00FF00'), { h: 120, s: 100, l: 50 });
  assert.deepEqual(hexToHsl('#0000FF'), { h: 240, s: 100, l: 50 });
  assert.equal(hslToHex(0, 100, 50), '#FF0000');
  assert.equal(hslToHex(60, 100, 50), '#FFFF00');
  assert.equal(hslToHex(120, 100, 50), '#00FF00');
  assert.equal(hslToHex(240, 100, 50), '#0000FF');
  assert.equal(hexToHsl('not-hex'), null);
});

