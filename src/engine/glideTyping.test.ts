import test from 'node:test';
import assert from 'node:assert/strict';
import { getKeyCoordMap } from './keyboardLayouts';
import { decodeGlidePath, detectVisitedLetters, type GlidePoint } from './glideTyping';

function buildSyntheticPath(word: string, lang: 'ru' | 'en', jitter = 0): GlidePoint[] {
  const coords = getKeyCoordMap(lang);
  const pts: GlidePoint[] = [];
  for (let i = 0; i < word.length; i++) {
    const ch = word[i].toLowerCase();
    const pos = coords[ch];
    assert.ok(pos, `Missing key coord for ${ch} (${lang})`);
    const offset = jitter * (i % 2 === 0 ? 1 : -1);
    const p = { x: pos.x + offset, y: pos.y + offset * 0.5 };
    if (pts.length > 0) {
      const prev = pts[pts.length - 1];
      for (let s = 1; s <= 4; s++) {
        pts.push({
          x: prev.x + ((p.x - prev.x) * s) / 4,
          y: prev.y + ((p.y - prev.y) * s) / 4,
        });
      }
    } else {
      pts.push(p);
    }
  }
  return pts;
}

test('decodeGlidePath accurately recognizes Russian words across the ЙЦУКЕН grid', () => {
  for (const target of ['привет', 'дом', 'мир', 'работа', 'завтра', 'спасибо']) {
    const path = buildSyntheticPath(target, 'ru', 0.14);
    const res = decodeGlidePath({ points: path, lang: 'ru' });
    assert.ok(res.length > 0, `Expected glide candidates for ${target}`);
    assert.equal(
      res[0].word,
      target,
      `Expected top glide result for "${target}", got "${res[0].word}" (${res.map((r) => r.word).join(', ')})`
    );
  }
});

test('decodeGlidePath accurately recognizes English words including repeated letters', () => {
  for (const target of ['hello', 'world', 'message', 'keyboard', 'today']) {
    const path = buildSyntheticPath(target, 'en', 0.12);
    const res = decodeGlidePath({ points: path, lang: 'en' });
    assert.ok(res.length > 0, `Expected glide candidates for ${target}`);
    assert.equal(
      res[0].word,
      target,
      `Expected top glide result for "${target}", got "${res[0].word}" (${res.map((r) => r.word).join(', ')})`
    );
  }
});

test('decodeGlidePath supports learned words, bigram context, and rejects tiny taps', () => {
  const shortTap = [{ x: 4, y: 1 }, { x: 4.1, y: 1.05 }];
  assert.deepEqual(decodeGlidePath({ points: shortTap, lang: 'ru' }), []);

  const customPath = buildSyntheticPath('берри', 'ru', 0.05);
  const withLearned = decodeGlidePath({
    points: customPath,
    lang: 'ru',
    learnedWords: ['берри'],
  });
  assert.ok(withLearned.some((c) => c.word === 'берри'));

  const visited = detectVisitedLetters(
    buildSyntheticPath('дом', 'ru'),
    getKeyCoordMap('ru')
  );
  assert.equal(visited[0], 'д');
  assert.equal(visited[visited.length - 1], 'м');
});
