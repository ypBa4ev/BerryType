import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_POPULAR_EMOJIS,
  EMOJI_CATEGORIES,
  deletePreviousGrapheme,
  pushRecentEmoji,
  searchEmojis,
} from './emojiCatalog';

test('EMOJI_CATEGORIES exposes full Telegram-style category groups with non-empty unique entries', () => {
  const expectedIds = [
    'popular',
    'smileys',
    'animals',
    'food',
    'activities',
    'travel',
    'objects',
    'symbols',
    'flags',
  ];
  assert.deepEqual(
    EMOJI_CATEGORIES.map((c) => c.id),
    expectedIds
  );

  for (const category of EMOJI_CATEGORIES) {
    assert.ok(category.label.length > 0, `Category ${category.id} needs label`);
    assert.ok(
      category.items.length >= 20,
      `Category ${category.id} should have rich items`
    );
    assert.equal(
      new Set(category.items).size,
      category.items.length,
      `Category ${category.id} should not contain duplicates`
    );
  }
});

test('pushRecentEmoji moves tapped emoji to front without duplicates and respects limit', () => {
  const updated = pushRecentEmoji(DEFAULT_POPULAR_EMOJIS, '🦊', 24);
  assert.equal(updated[0], '🦊');
  assert.equal(updated.length, 24);
  assert.equal(updated.filter((e) => e === '🦊').length, 1);

  const reordered = pushRecentEmoji(updated, '🔥', 24);
  assert.equal(reordered[0], '🔥');
  assert.equal(reordered.filter((e) => e === '🔥').length, 1);
  assert.equal(reordered.length, 24);
});

test('deletePreviousGrapheme removes full surrogate-pair and ZWJ emojis in one step', () => {
  const text1 = 'Привет🦊!';
  const res1 = deletePreviousGrapheme(text1, 'Привет🦊'.length);
  assert.equal(res1.nextText, 'Привет!');
  assert.equal(res1.nextCursor, 'Привет'.length);

  const text2 = 'Мишка🐻‍❄️';
  const res2 = deletePreviousGrapheme(text2, text2.length);
  assert.equal(res2.nextText, 'Мишка');
  assert.equal(res2.nextCursor, 'Мишка'.length);
});

test('searchEmojis finds emojis by Russian, English, prefix, and multi-word keywords', () => {
  const fireRu = searchEmojis('огонь');
  assert.ok(fireRu.includes('🔥'));
  assert.equal(fireRu[0], '🔥');

  const catEn = searchEmojis('Cat');
  assert.ok(catEn.includes('🐱'));

  const coffeePrefix = searchEmojis('коф');
  assert.ok(coffeePrefix.includes('☕'));

  const heartMulti = searchEmojis('сердце огонь');
  assert.ok(heartMulti.includes('❤️‍🔥'));

  const flagRu = searchEmojis('россия');
  assert.ok(flagRu.includes('🇷🇺'));

  assert.deepEqual(searchEmojis('несуществующийзапрос123'), []);
  assert.ok(searchEmojis('  ').length > 0);
});

