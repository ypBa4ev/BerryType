import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MONET_THEMES,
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
