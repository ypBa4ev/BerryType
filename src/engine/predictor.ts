import {
  convertWrongLayout,
  getKeyDistance,
  type LanguageCode,
} from './keyboardLayouts';
import {
  EN_BIGRAMS,
  EN_LEXICON,
  EN_TYPOS,
  RU_BIGRAMS,
  RU_LEXICON,
  RU_TYPOS,
} from './lexicons';
import {
  getLearnedNextWords,
  getXt9SloppyPredictions,
  type LearnedBigramsMap,
} from './xt9';
import { buildBlockedSet } from './userDictionary';

export interface PredictionCandidate {
  word: string;
  score: number;
  source: 'ai' | 'local' | 'learned' | 'autocorrect' | 'emoji';
}

export type ShiftMode = 'off' | 'once' | 'caps';

export interface FlickTarget {
  keyId: string;
  word: string;
  source: 'ai' | 'local' | 'learned';
}

export interface PredictionOutput {
  stripSuggestions: PredictionCandidate[];
  flickMap: Record<string, FlickTarget>;
  autocorrectPreview: string | null;
}

const RU_SET = new Set(RU_LEXICON);
const EN_SET = new Set(EN_LEXICON);

function computeWordMask(word: string): number {
  let mask = 0;
  for (let i = 0; i < word.length; i++) {
    mask |= 1 << (word.charCodeAt(i) & 31);
  }
  return mask >>> 0;
}

function popcount32(x: number): number {
  let v = x >>> 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function buildMaskArray(words: string[]): Uint32Array {
  const arr = new Uint32Array(words.length);
  for (let i = 0; i < words.length; i++) {
    arr[i] = computeWordMask(words[i]);
  }
  return arr;
}

function buildFirstCharBuckets(words: string[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    const ch = w[0];
    let list = map.get(ch);
    if (!list) {
      list = [];
      map.set(ch, list);
    }
    list.push(w);
  }
  return map;
}

const RU_MASKS = buildMaskArray(RU_LEXICON);
const EN_MASKS = buildMaskArray(EN_LEXICON);
const RU_BY_FIRST_CHAR = buildFirstCharBuckets(RU_LEXICON);
const EN_BY_FIRST_CHAR = buildFirstCharBuckets(EN_LEXICON);
const DP_STRIDE = 32;
const DP_SCRATCH = new Float64Array(DP_STRIDE * DP_STRIDE);

const EMOJI_PREDICTIONS_RU: Record<string, string[]> = {
  привет: ['👋', '😊'],
  здравствуйте: ['👋', '🤝'],
  спасибо: ['🙏', '😊'],
  благодарю: ['🙏', '✨'],
  пожалуйста: ['🙏', '😊'],
  хорошо: ['👍', '👌'],
  отлично: ['🔥', '🎉'],
  супер: ['🔥', '🚀'],
  круто: ['🔥', '👍'],
  готово: ['✅', '🚀'],
  готов: ['✅', '👍'],
  давай: ['🤝', '👍'],
  договорились: ['🤝', '✅'],
  созвон: ['📞', '📅'],
  созвонимся: ['📞', '⏰'],
  встреча: ['📅', '🤝'],
  завтра: ['📅', '⏰'],
  сегодня: ['📅', '⚡'],
  кофе: ['☕', '😊'],
  обед: ['🍽️', '☕'],
  макет: ['🎨', '📱'],
  дизайн: ['🎨', '✨'],
  идея: ['💡', '✨'],
  релиз: ['🚀', '🎉'],
  проект: ['🚀', '💻'],
  время: ['⏰', '📅'],
  минуту: ['⏳', '👍'],
  люблю: ['❤️', '😊'],
  пока: ['👋', '😊'],
};

const EMOJI_PREDICTIONS_EN: Record<string, string[]> = {
  hello: ['👋', '😊'],
  hey: ['👋', '😄'],
  hi: ['👋', '😊'],
  thanks: ['🙏', '😊'],
  thank: ['🙏', '✨'],
  good: ['👍', '😊'],
  great: ['🔥', '🎉'],
  awesome: ['🔥', '🚀'],
  perfect: ['✅', '👌'],
  done: ['✅', '🚀'],
  ready: ['✅', '⚡'],
  sure: ['👍', '👌'],
  meeting: ['📅', '📞'],
  call: ['📞', '⏰'],
  tomorrow: ['📅', '⏰'],
  today: ['📅', '⚡'],
  coffee: ['☕', '😊'],
  lunch: ['🍽️', '☕'],
  design: ['🎨', '✨'],
  idea: ['💡', '✨'],
  release: ['🚀', '🎉'],
  project: ['🚀', '💻'],
  love: ['❤️', '😊'],
  bye: ['👋', '😊'],
};

export function getEmojiPredictions(
  currentWord: string,
  prevWord: string,
  lang: LanguageCode
): string[] {
  const dict = lang === 'ru' ? EMOJI_PREDICTIONS_RU : EMOJI_PREDICTIONS_EN;
  const cur = currentWord.trim().toLowerCase();
  const prev = prevWord.trim().toLowerCase();

  if (cur && dict[cur]) return dict[cur];
  if (prev && dict[prev]) return dict[prev];
  if (cur.length >= 3) {
    for (const [kw, emojis] of Object.entries(dict)) {
      if (kw.startsWith(cur)) return emojis;
    }
  }
  return [];
}

export function extractCurrentToken(textBeforeCursor: string): {
  word: string;
  startIndex: number;
  prevWord: string;
} {
  const match = textBeforeCursor.match(/([a-zA-Zа-яА-ЯёЁ-]+)$/);
  const word = match ? match[1] : '';
  const startIndex = textBeforeCursor.length - word.length;
  const beforeWord = textBeforeCursor.slice(0, startIndex).trimEnd();
  const prevMatch = beforeWord.match(/([a-zA-Zа-яА-ЯёЁ-]+)$/);
  const prevWord = prevMatch ? prevMatch[1].toLowerCase() : '';
  return { word, startIndex, prevWord };
}

function weightedEditDistance(a: string, b: string, lang: LanguageCode): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;

  const stride = Math.max(m, n) + 1;
  const dp =
    stride <= DP_STRIDE ? DP_SCRATCH : new Float64Array(stride * stride);

  for (let i = 0; i <= m; i++) dp[i * stride] = i;
  for (let j = 0; j <= n; j++) dp[j] = j;

  for (let i = 1; i <= m; i++) {
    const ca = a[i - 1];
    const rowOff = i * stride;
    const prevOff = (i - 1) * stride;
    const prev2Off = (i - 2) * stride;
    for (let j = 1; j <= n; j++) {
      const cb = b[j - 1];
      const subCost =
        ca === cb
          ? 0
          : Math.min(1.0, 0.35 + getKeyDistance(ca, cb, lang) * 0.32);

      let best = Math.min(
        dp[prevOff + j] + 1,
        dp[rowOff + j - 1] + 1,
        dp[prevOff + j - 1] + subCost
      );

      if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) {
        const trans = dp[prev2Off + j - 2] + 0.55;
        if (trans < best) best = trans;
      }
      dp[rowOff + j] = best;
    }
  }
  return dp[m * stride + n];
}

function capitalizeFirst(word: string): string {
  if (!word) return word;
  return word[0].toUpperCase() + word.slice(1);
}

function preserveCase(
  source: string,
  replacement: string,
  shiftMode: ShiftMode = 'off'
): string {
  if (!replacement) return replacement;
  if (shiftMode === 'caps') {
    return replacement.toUpperCase();
  }
  if (!source) {
    return shiftMode === 'once' ? capitalizeFirst(replacement) : replacement;
  }
  const letters = source.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, '');
  if (letters.length > 1 && letters === letters.toUpperCase()) {
    return replacement.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return capitalizeFirst(replacement);
  }
  return replacement;
}

export function isKnownWord(
  rawWord: string,
  lang: LanguageCode,
  learnedWords: string[] = [],
  contactNames: string[] = [],
  externalWords: string[] = []
): boolean {
  const clean = rawWord.trim();
  if (clean.length < 2) return true;
  const lower = clean.toLowerCase();
  const lexSet = lang === 'ru' ? RU_SET : EN_SET;
  if (lexSet.has(lower)) return true;
  if (learnedWords.some((w) => w.trim().toLowerCase() === lower)) return true;
  if (externalWords.some((w) => w.trim().toLowerCase() === lower)) return true;
  if (contactNames.some((n) => n.trim().toLowerCase() === lower)) return true;
  return false;
}

export function resolveSpacebarLearnWord(
  rawWord: string,
  lang: LanguageCode,
  learnedWords: string[] = [],
  contactNames: string[] = [],
  userDictionaries = true,
  hasAutocorrect = false,
  externalWords: string[] = []
): string | null {
  const clean = rawWord.trim();
  if (clean.length < 2) return null;
  if (!userDictionaries && !hasAutocorrect) return null;
  if (isKnownWord(clean, lang, learnedWords, contactNames, externalWords)) return null;
  return clean;
}

export function correctTypo(
  rawWord: string,
  lang: LanguageCode,
  learnedWords: string[] = [],
  contactNames: string[] = [],
  shiftMode: ShiftMode = 'off',
  externalWords: string[] = [],
  blockedWords: string[] = []
): string | null {
  const clean = rawWord.trim();
  if (clean.length < 2) return null;

  const lower = clean.toLowerCase();
  const blockedSet = buildBlockedSet(blockedWords);
  const lexicon = lang === 'ru' ? RU_LEXICON : EN_LEXICON;
  const lexSet = lang === 'ru' ? RU_SET : EN_SET;
  const filteredLearned = learnedWords.filter(
    (w) => !blockedSet.has(w.trim().toLowerCase())
  );
  const learnedSet = new Set(filteredLearned.map((w) => w.toLowerCase()));
  const normalizedExternal = externalWords
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 2 && !blockedSet.has(w));
  const externalSet = new Set(normalizedExternal);
  const contactMap = new Map<string, string>();
  for (const name of contactNames) {
    const t = name.trim();
    const tl = t.toLowerCase();
    if (t.length >= 2 && !blockedSet.has(tl)) contactMap.set(tl, t);
  }

  if (lexSet.has(lower) || learnedSet.has(lower) || externalSet.has(lower)) {
    return null;
  }
  if (contactMap.has(lower)) {
    const canonical = contactMap.get(lower)!;
    const target = shiftMode === 'caps' ? canonical.toUpperCase() : canonical;
    return target !== clean ? target : null;
  }

  // 1. Check direct common typo map & wrong keyboard layout (e.g. "ghbdtn" -> "привет")
  const directTypo = (lang === 'ru' ? RU_TYPOS : EN_TYPOS)[lower];
  if (directTypo && !blockedSet.has(directTypo.toLowerCase())) {
    return preserveCase(clean, directTypo, shiftMode);
  }

  const converted = convertWrongLayout(lower, lang);
  if (converted && !blockedSet.has(converted.toLowerCase())) {
    if (contactMap.has(converted)) {
      const canonical = contactMap.get(converted)!;
      return shiftMode === 'caps' ? canonical.toUpperCase() : canonical;
    }
    if (lexSet.has(converted) || learnedSet.has(converted) || externalSet.has(converted)) {
      return preserveCase(clean, converted, shiftMode);
    }
  }

  // 2. Skip fuzzy edit-distance when input is < 3 chars or is already an active prefix
  if (lower.length < 3) {
    return null;
  }
  const firstBuckets = lang === 'ru' ? RU_BY_FIRST_CHAR : EN_BY_FIRST_CHAR;
  const bucket = firstBuckets.get(lower[0]);
  const hasPrefixMatch =
    (bucket ? bucket.some((w) => !blockedSet.has(w) && w.startsWith(lower)) : false) ||
    filteredLearned.some((w) => w.toLowerCase().startsWith(lower)) ||
    normalizedExternal.some((w) => w.startsWith(lower)) ||
    Array.from(contactMap.keys()).some((k) => k.startsWith(lower));
  if (hasPrefixMatch) {
    return null;
  }

  // 3. Weighted Damerau-Levenshtein over priority pool + pre-indexed frequency lexicon
  let bestWord: string | null = null;
  let bestScore = Infinity;
  const priorityPool = [
    ...Array.from(contactMap.keys()),
    ...filteredLearned.map((w) => w.toLowerCase()),
    ...normalizedExternal,
  ];
  const lowerMask = computeWordMask(lower);
  const lexMasks = lang === 'ru' ? RU_MASKS : EN_MASKS;

  const evalCandidate = (candidate: string, candMask: number, freqPenalty: number) => {
    if (blockedSet.has(candidate)) return;
    if (Math.abs(candidate.length - lower.length) > 2) return;
    if (
      popcount32(lowerMask & ~candMask) > 2 ||
      popcount32(candMask & ~lowerMask) > 2
    ) {
      return;
    }
    const dist = weightedEditDistance(lower, candidate, lang);
    if (dist > 1.65) return;
    const firstCharBonus = candidate[0] === lower[0] ? -0.15 : 0;
    const score = dist + freqPenalty + firstCharBonus;
    if (score < bestScore) {
      bestScore = score;
      bestWord = candidate;
    }
  };

  for (let i = 0; i < priorityPool.length; i++) {
    const candidate = priorityPool[i];
    evalCandidate(candidate, computeWordMask(candidate), i * 0.0005);
  }
  for (let i = 0; i < lexicon.length; i++) {
    evalCandidate(lexicon[i], lexMasks[i], Math.min(0.28, i * 0.00002));
  }

  // 4. Stem-prefix closest-word fallback for extended/diminutive unknown words (e.g. "андройдик" -> "андроид")
  if (!bestWord && lower.length >= 5) {
    let bestPrefixScore = Infinity;
    const evalStemCandidate = (candidate: string, candMask: number, freqPenalty: number) => {
      if (blockedSet.has(candidate)) return;
      if (candidate.length < 5 || candidate.length >= lower.length) return;
      const tailLen = lower.length - candidate.length;
      if (tailLen > 3) return;
      if (popcount32(candMask & ~lowerMask) > 2) return;
      const prefixDist = weightedEditDistance(
        lower.slice(0, candidate.length),
        candidate,
        lang
      );
      if (prefixDist > 1.05) return;
      const score = prefixDist + tailLen * 0.15 + freqPenalty;
      if (score < bestPrefixScore) {
        bestPrefixScore = score;
        bestWord = candidate;
      }
    };

    for (let i = 0; i < priorityPool.length; i++) {
      const candidate = priorityPool[i];
      evalStemCandidate(candidate, computeWordMask(candidate), i * 0.0003);
    }
    for (let i = 0; i < lexicon.length; i++) {
      evalStemCandidate(lexicon[i], lexMasks[i], Math.min(0.2, i * 0.000015));
    }
  }

  if (!bestWord) return null;
  if (contactMap.has(bestWord)) {
    const canonical = contactMap.get(bestWord)!;
    return shiftMode === 'caps' ? canonical.toUpperCase() : canonical;
  }
  return preserveCase(clean, bestWord, shiftMode);
}

export function getFlickPredictions(params: {
  currentWord: string;
  prevWord: string;
  lang: LanguageCode;
  shiftMode?: ShiftMode;
  aiSuggestions?: string[];
  learnedWords?: string[];
  externalWords?: string[];
  contactNames?: string[];
  blockedWords?: string[];
  learnedBigrams?: LearnedBigramsMap;
  xt9Enabled?: boolean;
  emojiPrediction?: boolean;
  userDictionaries?: boolean;
  allowAutocorrect?: boolean;
}): PredictionOutput {
  const {
    currentWord,
    prevWord,
    lang,
    shiftMode = 'off',
    aiSuggestions = [],
    learnedWords = [],
    externalWords = [],
    contactNames = [],
    blockedWords = [],
    learnedBigrams,
    xt9Enabled = true,
    emojiPrediction = true,
    userDictionaries = true,
    allowAutocorrect = true,
  } = params;

  const blockedSet = buildBlockedSet(blockedWords);
  const activeLearned = userDictionaries
    ? learnedWords.filter((w) => !blockedSet.has(w.trim().toLowerCase()))
    : [];
  const lower = currentWord.toLowerCase();
  const lexicon = lang === 'ru' ? RU_LEXICON : EN_LEXICON;
  const bigrams = lang === 'ru' ? RU_BIGRAMS : EN_BIGRAMS;
  const prevLower = prevWord.trim().toLowerCase();
  const learnedNextList = userDictionaries
    ? getLearnedNextWords(learnedBigrams, prevLower)
    : [];
  const learnedNextBoost = new Map<string, number>();
  for (const entry of learnedNextList) {
    learnedNextBoost.set(entry.word, Math.min(14, 4 + entry.count * 2));
  }
  const candidates: PredictionCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (
    word: string,
    score: number,
    source: PredictionCandidate['source']
  ) => {
    const norm = word.trim();
    if (!norm) return;
    const key = norm.toLowerCase();
    if (blockedSet.has(key) || seen.has(key)) return;
    seen.add(key);
    candidates.push({ word: norm, score, source });
  };

  // Autocorrect candidate when user has typed >= 2 chars
  const autocorrect = allowAutocorrect
    ? correctTypo(
        currentWord,
        lang,
        activeLearned,
        contactNames,
        shiftMode,
        externalWords,
        blockedWords
      )
    : null;
  if (autocorrect && autocorrect.toLowerCase() !== lower) {
    pushCandidate(autocorrect, 110, 'autocorrect');
  }

  // AI contextual predictions
  for (let i = 0; i < aiSuggestions.length; i++) {
    const s = aiSuggestions[i].trim();
    if (!s) continue;
    const sLower = s.toLowerCase();
    if (!lower || sLower.startsWith(lower)) {
      pushCandidate(
        preserveCase(currentWord, s, shiftMode),
        105 - i * 4,
        'ai'
      );
    }
  }

  // Contact names from Android contacts / scenarios
  for (const name of contactNames) {
    const cleanName = name.trim();
    if (!cleanName) continue;
    const nl = cleanName.toLowerCase();
    if (lower && nl.startsWith(lower) && nl !== lower) {
      pushCandidate(
        shiftMode === 'caps' ? cleanName.toUpperCase() : cleanName,
        98,
        'local'
      );
    }
  }

  // Learned user words (when userDictionaries setting is enabled)
  for (const w of activeLearned) {
    const wl = w.toLowerCase();
    if (!lower || (wl.startsWith(lower) && wl !== lower)) {
      pushCandidate(preserveCase(currentWord, wl, shiftMode), 92, 'learned');
    }
  }

  // Active external dictionary words (user-installed or built-in packs)
  let externalAdded = 0;
  for (const w of externalWords) {
    const wl = w.trim().toLowerCase();
    if (!wl) continue;
    if (!lower || (wl.startsWith(lower) && wl !== lower)) {
      pushCandidate(
        preserveCase(currentWord, wl, shiftMode),
        90 - externalAdded * 0.05,
        'local'
      );
      externalAdded++;
      if (!lower && externalAdded >= 4) break;
      if (externalAdded >= 12) break;
    }
  }

  // Bigram next-word suggestions when starting a new word (learned user bigrams first, then static)
  if (!lower && prevWord) {
    learnedNextList.forEach((entry, idx) => {
      pushCandidate(
        preserveCase(currentWord, entry.word, shiftMode),
        103 - idx * 3,
        'learned'
      );
    });
    const nextList = bigrams[prevLower] ?? [];
    nextList.forEach((w, idx) => {
      pushCandidate(preserveCase(currentWord, w, shiftMode), 95 - idx * 3, 'local');
    });
  }

  // XT9 Trie + Sloppy-Type + Frequency/Bigram prefix scoring
  if (lower) {
    if (xt9Enabled && lower.length >= 2) {
      const xt9Results = getXt9SloppyPredictions({
        currentWord: lower,
        prevWord: prevLower,
        lang,
        learnedBigrams: userDictionaries ? learnedBigrams : undefined,
        learnedWords: activeLearned,
        externalWords,
        contactNames,
        limit: 8,
      });
      const hasExactPrefix = xt9Results.some((item) => item.isExactPrefix);
      for (let i = 0; i < xt9Results.length; i++) {
        const item = xt9Results[i];
        const bBoost = learnedNextBoost.get(item.word.toLowerCase()) ?? 0;
        const baseScore = item.isExactPrefix
          ? 88 - i * 1.2 + bBoost
          : hasExactPrefix
            ? 80 - item.cost * 10 + bBoost
            : 103 - item.cost * 9 + bBoost;
        pushCandidate(
          preserveCase(currentWord, item.word, shiftMode),
          baseScore,
          'local'
        );
      }
    }

    for (let i = 0; i < lexicon.length; i++) {
      const w = lexicon[i];
      if (w.startsWith(lower) && w !== lower) {
        const bBoost = learnedNextBoost.get(w) ?? 0;
        pushCandidate(
          preserveCase(currentWord, w, shiftMode),
          85 - i * 0.05 + bBoost,
          'local'
        );
      }
      if (candidates.length >= 12) break;
    }
  } else {
    // Default quick starters if empty
    const starters =
      lang === 'ru'
        ? ['привет', 'хорошо', 'давай', 'спасибо', 'сегодня', 'завтра', 'можно', 'готово']
        : ['hello', 'thanks', 'sounds', 'sure', 'today', 'tomorrow', 'please', 'great'];
    starters.forEach((w, idx) =>
      pushCandidate(preserveCase(currentWord, w, shiftMode), 75 - idx * 2, 'local')
    );
  }

  candidates.sort((a, b) => b.score - a.score);

  // Build stripSuggestions, optionally inserting contextual emoji prediction
  const stripSuggestions: PredictionCandidate[] = candidates.slice(0, 4);
  if (emojiPrediction) {
    const emojis = getEmojiPredictions(currentWord, prevWord, lang);
    if (emojis.length > 0 && !seen.has(emojis[0])) {
      stripSuggestions.splice(Math.min(2, stripSuggestions.length), 0, {
        word: emojis[0],
        score: 96,
        source: 'emoji',
      });
      if (stripSuggestions.length > 4) {
        stripSuggestions.pop();
      }
    }
  }

  // Map top candidates to distinct keys for BlackBerry Flick-Up!
  const flickMap: Record<string, FlickTarget> = {};
  const MAX_FLICK_TARGETS = 3;

  for (const item of candidates) {
    if (Object.keys(flickMap).length >= MAX_FLICK_TARGETS) break;
    // Skip multi-word phrases for single-key flicks if we want crisp single-word chips,
    // or allow short 1-2 word AI phrases if needed — map onto distinguishing character.
    const wordLower = item.word.toLowerCase();
    if (wordLower === lower) continue;

    let targetChar = '';
    if (!lower) {
      targetChar = wordLower[0];
    } else if (wordLower.startsWith(lower) && wordLower.length > lower.length) {
      targetChar = wordLower[lower.length];
    } else {
      // For autocorrect / AI replacements, bind to the last typed character or first differing char
      targetChar = wordLower[Math.min(lower.length, wordLower.length - 1)];
    }

    if (!targetChar || !/^[a-zа-яё]$/.test(targetChar)) continue;
    // Normalize 'ё' to 'е' key on standard layout if 'ё' isn't primary key
    const keyId = targetChar === 'ё' ? 'е' : targetChar;

    if (!flickMap[keyId]) {
      flickMap[keyId] = {
        keyId,
        word: item.word,
        source:
          item.source === 'autocorrect' || item.source === 'emoji'
            ? 'local'
            : item.source,
      };
    }
  }

  return {
    stripSuggestions,
    flickMap,
    autocorrectPreview: autocorrect,
  };
}

export function applyWordInsertion(
  text: string,
  cursorPos: number,
  insertedWord: string,
  appendSpace = true
): { nextText: string; nextCursor: number } {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeCursor);
  const after = text.slice(safeCursor);
  const { startIndex } = extractCurrentToken(before);

  const prefix = text.slice(0, startIndex);
  const needsTrailingSpace = appendSpace && !after.startsWith(' ');
  const insertStr = insertedWord + (needsTrailingSpace ? ' ' : '');
  const nextText = prefix + insertStr + after;
  const nextCursor = prefix.length + insertStr.length;
  return { nextText, nextCursor };
}

export function deleteLastWord(
  text: string,
  cursorPos: number
): { nextText: string; nextCursor: number; deletedSegment: string } {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeCursor);
  const after = text.slice(safeCursor);

  if (!before) {
    return { nextText: text, nextCursor: safeCursor, deletedSegment: '' };
  }

  // Delete the last word (and any trailing spaces after it), keeping the space before it
  const match = before.match(/([a-zA-Zа-яА-ЯёЁ0-9-]+[^\s]*\s*|\S+\s*|\s+)$/);
  if (!match) {
    return { nextText: text, nextCursor: safeCursor, deletedSegment: '' };
  }

  const cutLen = match[0].length;
  const cutStart = before.length - cutLen;
  const deletedSegment = before.slice(cutStart);
  const nextText = before.slice(0, cutStart) + after;
  return {
    nextText,
    nextCursor: cutStart,
    deletedSegment,
  };
}
