import {
  getKeyCoordMap,
  type LanguageCode,
} from './keyboardLayouts';
import {
  EN_BIGRAMS,
  EN_LEXICON,
  RU_BIGRAMS,
  RU_LEXICON,
} from './lexicons';
import { getLearnedNextWords, type LearnedBigramsMap } from './xt9';
import { buildBlockedSet } from './userDictionary';

export interface GlidePoint {
  x: number;
  y: number;
}

export interface GlideCandidate {
  word: string;
  cost: number;
}

export interface DecodeGlideOptions {
  points: GlidePoint[];
  lang: LanguageCode;
  keyCenters?: Readonly<Record<string, GlidePoint>>;
  keyUnitPx?: number;
  prevWord?: string;
  learnedWords?: string[];
  externalWords?: string[];
  blockedWords?: string[];
  learnedBigrams?: LearnedBigramsMap;
  maxResults?: number;
}

interface IndexedWord {
  word: string;
  rank: number;
  uniqueChars: string[];
  firstChar: string;
  lastChar: string;
}

const RESAMPLE_COUNT = 24;
const MAX_ACCEPT_COST = 1.45;

let cachedRuByFirst: Map<string, IndexedWord[]> | null = null;
let cachedEnByFirst: Map<string, IndexedWord[]> | null = null;

function buildWordIndex(lexicon: string[]): Map<string, IndexedWord[]> {
  const byFirst = new Map<string, IndexedWord[]>();
  for (let i = 0; i < lexicon.length; i++) {
    const word = lexicon[i].toLowerCase().trim();
    if (word.length < 2) continue;
    const firstChar = word[0];
    const lastChar = word[word.length - 1];
    // Collapse consecutive identical letters for path matching (e.g. hello -> helo)
    const uniqueChars: string[] = [];
    for (let j = 0; j < word.length; j++) {
      const ch = word[j];
      if (uniqueChars.length === 0 || uniqueChars[uniqueChars.length - 1] !== ch) {
        uniqueChars.push(ch);
      }
    }
    const entry: IndexedWord = { word, rank: i, uniqueChars, firstChar, lastChar };
    let bucket = byFirst.get(firstChar);
    if (!bucket) {
      bucket = [];
      byFirst.set(firstChar, bucket);
    }
    bucket.push(entry);
  }
  return byFirst;
}

function getByFirstMap(lang: LanguageCode): Map<string, IndexedWord[]> {
  if (lang === 'ru') {
    if (!cachedRuByFirst) cachedRuByFirst = buildWordIndex(RU_LEXICON);
    return cachedRuByFirst;
  }
  if (!cachedEnByFirst) cachedEnByFirst = buildWordIndex(EN_LEXICON);
  return cachedEnByFirst;
}

function computePathLength(pts: GlidePoint[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return len;
}

export function resamplePolyline(
  points: GlidePoint[],
  count = RESAMPLE_COUNT
): GlidePoint[] {
  if (points.length === 0) return [];
  if (points.length === 1 || count <= 1) {
    return Array.from({ length: Math.max(1, count) }, () => ({
      x: points[0].x,
      y: points[0].y,
    }));
  }

  const totalLen = computePathLength(points);
  if (totalLen < 1e-4) {
    return Array.from({ length: count }, () => ({
      x: points[0].x,
      y: points[0].y,
    }));
  }

  const step = totalLen / (count - 1);
  const out: GlidePoint[] = [{ x: points[0].x, y: points[0].y }];
  let acc = 0;
  let prevX = points[0].x;
  let prevY = points[0].y;
  let idx = 1;

  while (idx < points.length && out.length < count) {
    const curX = points[idx].x;
    const curY = points[idx].y;
    const segLen = Math.hypot(curX - prevX, curY - prevY);
    if (segLen < 1e-6) {
      idx++;
      continue;
    }
    if (acc + segLen >= step) {
      const t = (step - acc) / segLen;
      const nx = prevX + (curX - prevX) * t;
      const ny = prevY + (curY - prevY) * t;
      out.push({ x: nx, y: ny });
      prevX = nx;
      prevY = ny;
      acc = 0;
    } else {
      acc += segLen;
      prevX = curX;
      prevY = curY;
      idx++;
    }
  }

  const last = points[points.length - 1];
  while (out.length < count) {
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function minDistToPolyline(px: number, py: number, pts: GlidePoint[]): number {
  if (pts.length === 0) return Infinity;
  if (pts.length === 1) return Math.hypot(px - pts[0].x, py - pts[0].y);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const d = pointToSegmentDistance(
      px,
      py,
      pts[i - 1].x,
      pts[i - 1].y,
      pts[i].x,
      pts[i].y
    );
    if (d < best) best = d;
  }
  return best;
}

function nearestLetters(
  pt: GlidePoint,
  centers: Readonly<Record<string, GlidePoint>>,
  maxCount: number,
  maxDist: number
): Array<{ ch: string; dist: number }> {
  const hits: Array<{ ch: string; dist: number }> = [];
  for (const [ch, pos] of Object.entries(centers)) {
    const d = Math.hypot(pt.x - pos.x, pt.y - pos.y);
    if (d <= maxDist) {
      hits.push({ ch, dist: d });
    }
  }
  hits.sort((a, b) => a.dist - b.dist);
  return hits.slice(0, maxCount);
}

export function detectVisitedLetters(
  points: GlidePoint[],
  keyCenters: Readonly<Record<string, GlidePoint>>,
  hitRadius = 0.65
): string[] {
  const visited: string[] = [];
  const entries = Object.entries(keyCenters);
  if (entries.length === 0) return visited;
  for (const pt of points) {
    let bestCh = '';
    let bestD = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const [ch, pos] = entries[i];
      const d = Math.hypot(pt.x - pos.x, pt.y - pos.y);
      if (d < bestD) {
        bestD = d;
        bestCh = ch;
      }
    }
    if (bestCh && bestD <= hitRadius) {
      if (visited.length === 0 || visited[visited.length - 1] !== bestCh) {
        visited.push(bestCh);
      }
    }
  }
  return visited;
}

export function estimateKeyUnitDistance(
  keyCenters: Readonly<Record<string, GlidePoint>>
): number {
  const pts = Object.values(keyCenters);
  if (pts.length < 2) return 1;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < pts.length; i++) {
    let minD = Infinity;
    for (let j = 0; j < pts.length; j++) {
      if (i === j) continue;
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d > 4 && d < minD) minD = d;
    }
    if (Number.isFinite(minD)) {
      sum += minD;
      count++;
    }
  }
  return count > 0 ? sum / count : 1;
}

function buildDynamicEntries(words: string[]): IndexedWord[] {
  const out: IndexedWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i].toLowerCase().trim();
    if (word.length < 2) continue;
    const uniqueChars: string[] = [];
    for (let j = 0; j < word.length; j++) {
      const ch = word[j];
      if (uniqueChars.length === 0 || uniqueChars[uniqueChars.length - 1] !== ch) {
        uniqueChars.push(ch);
      }
    }
    out.push({
      word,
      rank: 0,
      uniqueChars,
      firstChar: word[0],
      lastChar: word[word.length - 1],
    });
  }
  return out;
}

export function decodeGlidePath(options: DecodeGlideOptions): GlideCandidate[] {
  const {
    points,
    lang,
    prevWord = '',
    learnedWords = [],
    externalWords = [],
    blockedWords = [],
    learnedBigrams,
    maxResults = 4,
  } = options;

  if (points.length < 2) return [];
  const blockedSet = buildBlockedSet(blockedWords);

  const rawCenters = options.keyCenters ?? getKeyCoordMap(lang);
  const unit = options.keyUnitPx && options.keyUnitPx > 0
    ? options.keyUnitPx
    : options.keyCenters
      ? estimateKeyUnitDistance(options.keyCenters)
      : 1;

  // Normalize key centers and user path into key-unit space (distance between adjacent keys ≈ 1.0)
  const normCenters: Record<string, GlidePoint> = {};
  for (const [ch, pos] of Object.entries(rawCenters)) {
    normCenters[ch.toLowerCase()] = { x: pos.x / unit, y: pos.y / unit };
  }
  // Support ё→е fallback on RU if ё has no dedicated key
  if (lang === 'ru' && !normCenters['ё'] && normCenters['е']) {
    normCenters['ё'] = normCenters['е'];
  }

  const normPoints = points.map((p) => ({ x: p.x / unit, y: p.y / unit }));
  const pathLen = computePathLength(normPoints);
  if (pathLen < 0.7) return [];

  const startPt = normPoints[0];
  const endPt = normPoints[normPoints.length - 1];
  const startHits = nearestLetters(startPt, normCenters, 2, 1.05);
  if (startHits.length === 0) return [];

  const userResampled = resamplePolyline(normPoints, RESAMPLE_COUNT);
  const byFirst = getByFirstMap(lang);
  const totalLexSize = lang === 'ru' ? RU_LEXICON.length : EN_LEXICON.length;

  // Prepare bigram boost set from static + learned bigrams
  const prevNorm = prevWord.toLowerCase().trim();
  const bigramSet = new Set<string>();
  if (prevNorm) {
    const staticMap = lang === 'ru' ? RU_BIGRAMS : EN_BIGRAMS;
    for (const w of staticMap[prevNorm] ?? []) bigramSet.add(w.toLowerCase());
    if (learnedBigrams) {
      for (const w of getLearnedNextWords(learnedBigrams, prevNorm, 6)) {
        bigramSet.add(w.word.toLowerCase());
      }
    }
  }

  const learnedSet = new Set(learnedWords.map((w) => w.toLowerCase().trim()));
  const startChars = new Set(startHits.map((h) => h.ch));

  const pool: Array<{ entry: IndexedWord; isLearned: boolean; isExternal: boolean }> = [];
  const seen = new Set<string>();

  for (const w of buildDynamicEntries(learnedWords)) {
    if (!startChars.has(w.firstChar) || seen.has(w.word)) continue;
    seen.add(w.word);
    pool.push({ entry: w, isLearned: true, isExternal: false });
  }
  for (const w of buildDynamicEntries(externalWords)) {
    if (!startChars.has(w.firstChar) || seen.has(w.word)) continue;
    seen.add(w.word);
    pool.push({ entry: w, isLearned: learnedSet.has(w.word), isExternal: true });
  }
  for (const startHit of startHits) {
    const bucket = byFirst.get(startHit.ch);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const entry = bucket[i];
      if (seen.has(entry.word)) continue;
      seen.add(entry.word);
      pool.push({
        entry,
        isLearned: learnedSet.has(entry.word),
        isExternal: false,
      });
    }
  }

  const results: GlideCandidate[] = [];
  const idealPts: GlidePoint[] = [];

  for (let i = 0; i < pool.length; i++) {
    const { entry, isLearned, isExternal } = pool[i];
    const startPos = normCenters[entry.firstChar];
    const endPos = normCenters[entry.lastChar];
    if (!startPos || !endPos) continue;

    // Fast endpoint gate
    const startDist = Math.hypot(startPos.x - startPt.x, startPos.y - startPt.y);
    const endDist = Math.hypot(endPos.x - endPt.x, endPos.y - endPt.y);
    if (startDist > 1.15 || endDist > 1.35) continue;

    // Build ideal polyline from word's unique consecutive letters
    idealPts.length = 0;
    let validCoords = true;
    for (let j = 0; j < entry.uniqueChars.length; j++) {
      const pos = normCenters[entry.uniqueChars[j]];
      if (!pos) {
        validCoords = false;
        break;
      }
      idealPts.push(pos);
    }
    if (!validCoords || idealPts.length === 0) continue;

    const idealLen = computePathLength(idealPts);
    // Reject wildly mismatched lengths (e.g. tiny word for huge multi-key loop)
    if (idealLen > 0.5 && pathLen > 0.8) {
      const ratio = idealLen / pathLen;
      if (ratio < 0.35 || ratio > 2.4) continue;
    }

    const idealResampled = resamplePolyline(idealPts, RESAMPLE_COUNT);
    let shapeSum = 0;
    for (let k = 0; k < RESAMPLE_COUNT; k++) {
      shapeSum += Math.hypot(
        userResampled[k].x - idealResampled[k].x,
        userResampled[k].y - idealResampled[k].y
      );
    }
    const shapeCost = shapeSum / RESAMPLE_COUNT;

    // Penalize letters in the word that the user's path never passed reasonably close to
    let missingCornerPenalty = 0;
    if (idealPts.length >= 3) {
      for (let j = 1; j < idealPts.length - 1; j++) {
        const d = minDistToPolyline(idealPts[j].x, idealPts[j].y, userResampled);
        if (d > 1.05) {
          missingCornerPenalty += (d - 1.05) * 0.45;
        }
      }
    }

    // Gentle length mismatch penalty
    const lenPenalty =
      pathLen > 0.5 ? Math.abs(Math.log(Math.max(0.4, idealLen) / pathLen)) * 0.14 : 0;

    // Frequency, learned, external, and bigram boosts
    const freqRatio =
      isLearned || isExternal
        ? 0.0
        : Math.min(1, entry.rank / Math.max(1, totalLexSize));
    const freqBonus = isLearned ? 0.18 : isExternal ? 0.1 : (1 - freqRatio) * 0.18;
    const bigramBonus = bigramSet.has(entry.word) ? 0.22 : 0;

    const cost =
      shapeCost +
      startDist * 0.45 +
      endDist * 0.55 +
      missingCornerPenalty +
      lenPenalty -
      freqBonus -
      bigramBonus;

    if (cost <= MAX_ACCEPT_COST) {
      results.push({ word: entry.word, cost });
    }
  }

  results.sort((a, b) => a.cost - b.cost);
  const filtered =
    blockedSet.size > 0
      ? results.filter((c) => !blockedSet.has(c.word.toLowerCase()))
      : results;
  return filtered.slice(0, maxResults);
}
