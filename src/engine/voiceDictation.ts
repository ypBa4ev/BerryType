import type { LanguageCode } from './keyboardLayouts';

export interface VoiceInsertionResult {
  nextText: string;
  nextCursor: number;
  insertedSegment: string;
  replaceStart: number;
  replaceEnd: number;
  undoDraft: string;
  undoCursor: number;
}

const RU_MULTI_COMMANDS: Array<[RegExp, string]> = [
  [/(^|[\s,«"(])вопросительный\s+знак(?=$|[\s.,!?;:»")])/gi, '$1?'],
  [/(^|[\s,«"(])восклицательный\s+знак(?=$|[\s.,!?;:»")])/gi, '$1!'],
  [/(^|[\s,«"(])точка\s+с\s+запятой(?=$|[\s.,!?;:»")])/gi, '$1;'],
  [/(^|[\s,«"(])новая\s+строка(?=$|[\s.,!?;:»")])/gi, '$1\n'],
  [/(^|[\s,«"(])новый\s+абзац(?=$|[\s.,!?;:»")])/gi, '$1\n'],
];

const RU_SINGLE_COMMANDS: Array<[RegExp, string]> = [
  [/(^|[\s,«"(])запятая(?=$|[\s.,!?;:»")])/gi, '$1,'],
  [/(^|[\s,«"(])точка(?=$|[\s.,!?;:»")])/gi, '$1.'],
  [/(^|[\s,«"(])вопрос(?=$|[\s.,!?;:»")])/gi, '$1?'],
  [/(^|[\s,«"(])двоеточие(?=$|[\s.,!?;:»")])/gi, '$1:'],
  [/(^|[\s,«"(])тире(?=$|[\s.,!?;:»")])/gi, '$1 — '],
  [/(^|[\s,«"(])многоточие(?=$|[\s.,!?;:»")])/gi, '$1...'],
  [/(^|[\s,«"(])абзац(?=$|[\s.,!?;:»")])/gi, '$1\n'],
];

const EN_MULTI_COMMANDS: Array<[RegExp, string]> = [
  [/(^|[\s,«"(])question\s+mark(?=$|[\s.,!?;:»")])/gi, '$1?'],
  [/(^|[\s,«"(])exclamation\s+(?:mark|point)(?=$|[\s.,!?;:»")])/gi, '$1!'],
  [/(^|[\s,«"(])full\s+stop(?=$|[\s.,!?;:»")])/gi, '$1.'],
  [/(^|[\s,«"(])new\s+line(?=$|[\s.,!?;:»")])/gi, '$1\n'],
  [/(^|[\s,«"(])new\s+paragraph(?=$|[\s.,!?;:»")])/gi, '$1\n'],
];

const EN_SINGLE_COMMANDS: Array<[RegExp, string]> = [
  [/(^|[\s,«"(])comma(?=$|[\s.,!?;:»")])/gi, '$1,'],
  [/(^|[\s,«"(])period(?=$|[\s.,!?;:»")])/gi, '$1.'],
  [/(^|[\s,«"(])colon(?=$|[\s.,!?;:»")])/gi, '$1:'],
  [/(^|[\s,«"(])semicolon(?=$|[\s.,!?;:»")])/gi, '$1;'],
  [/(^|[\s,«"(])dash(?=$|[\s.,!?;:»")])/gi, '$1 — '],
];

function capitalizeVoiceSentences(text: string): string {
  return text.replace(
    /(^|[.!?…]\s+|\n\s*)([a-zа-яё])/gi,
    (_m, prefix: string, letter: string) => prefix + letter.toUpperCase()
  );
}

/**
 * Преобразует голосовые команды пунктуации («запятая», «точка», «новая строка» / comma, period, new line),
 * чистит пробелы перед знаками препинания и расставляет заглавные буквы в начале предложений.
 */
export function applyVoiceCommands(rawText: string, lang: LanguageCode): string {
  let out = rawText.replace(/\r\n/g, '\n').trim();
  if (!out) return '';

  const patterns =
    lang === 'ru'
      ? [...RU_MULTI_COMMANDS, ...RU_SINGLE_COMMANDS, ...EN_MULTI_COMMANDS]
      : [...EN_MULTI_COMMANDS, ...EN_SINGLE_COMMANDS];

  for (const [re, replacement] of patterns) {
    out = out.replace(re, replacement);
  }

  // Collapse extra horizontal spaces before punctuation marks
  out = out.replace(/[ \t]+([.,!?;:…])/g, '$1');
  // Ensure single space after punctuation if immediately followed by a word char
  out = out.replace(/([.,!?;:])(?=[A-Za-zА-Яа-яЁё0-9])/g, '$1 ');
  // Normalize spaces around newlines and multiple spaces
  out = out.replace(/[ \t]*\n[ \t]*/g, '\n');
  out = out.replace(/[ \t]{2,}/g, ' ').trim();

  return capitalizeVoiceSentences(out);
}

function capitalizeFirstChar(text: string): string {
  if (!text) return text;
  const firstIdx = text.search(/[a-zа-яёA-ZА-ЯЁ]/);
  if (firstIdx < 0) return text;
  return (
    text.slice(0, firstIdx) +
    text.charAt(firstIdx).toUpperCase() +
    text.slice(firstIdx + 1)
  );
}

/**
 * Аккуратно вставляет надиктованный фрагмент в позицию курсора,
 * учитывая пробелы слева/справа и заглавную букву в начале предложения.
 */
export function buildVoiceInsertion(
  draft: string,
  cursorPos: number,
  dictatedText: string
): VoiceInsertionResult {
  const safePos = Math.max(0, Math.min(draft.length, cursorPos));
  const before = draft.slice(0, safePos);
  const after = draft.slice(safePos);
  let clean = dictatedText.trim();
  if (!clean) {
    return {
      nextText: draft,
      nextCursor: safePos,
      insertedSegment: '',
      replaceStart: safePos,
      replaceEnd: safePos,
      undoDraft: draft,
      undoCursor: safePos,
    };
  }

  const shouldCap =
    before.trim().length === 0 ||
    /[.!?…]\s*$/.test(before) ||
    /\n\s*$/.test(before);
  if (shouldCap) {
    clean = capitalizeFirstChar(clean);
  }

  const startsWithPunct = /^[.,!?;:…)\]»"'\n]/.test(clean);
  const needsLeadingSpace =
    before.length > 0 &&
    !/[\s\n(\[«"']$/.test(before) &&
    !startsWithPunct;
  const endsWithNewline = clean.endsWith('\n');
  const needsTrailingSpace =
    !endsWithNewline &&
    (after.length === 0 || !/^[\s.,!?;:\n]/.test(after));

  const insertedSegment = `${needsLeadingSpace ? ' ' : ''}${clean}${needsTrailingSpace ? ' ' : ''}`;
  const nextText = before + insertedSegment + after;
  const nextCursor = safePos + insertedSegment.length;

  return {
    nextText,
    nextCursor,
    insertedSegment,
    replaceStart: safePos,
    replaceEnd: safePos + insertedSegment.length,
    undoDraft: draft,
    undoCursor: safePos,
  };
}
