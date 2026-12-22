export interface WrapPair {
  open: string;
  close: string;
}

const SELECTION_WRAP_PAIRS: Record<string, WrapPair> = {
  '«': { open: '«', close: '»' },
  '»': { open: '«', close: '»' },
  '"': { open: '"', close: '"' },
  "'": { open: "'", close: "'" },
  '“': { open: '“', close: '”' },
  '”': { open: '“', close: '”' },
  '(': { open: '(', close: ')' },
  ')': { open: '(', close: ')' },
  '[': { open: '[', close: ']' },
  ']': { open: '[', close: ']' },
  '{': { open: '{', close: '}' },
  '}': { open: '{', close: '}' },
};

export function getSelectionWrapPair(ch: string): WrapPair | null {
  if (ch.length !== 1) return null;
  return SELECTION_WRAP_PAIRS[ch] ?? null;
}

export function wrapSelectionWithPair(
  selected: string,
  ch: string
): string | null {
  if (!selected) return null;
  const pair = getSelectionWrapPair(ch);
  if (!pair) return null;
  return `${pair.open}${selected}${pair.close}`;
}

export function toSentenceTitleCase(text: string): string {
  const lower = text.toLowerCase();
  const chars = Array.from(lower);
  for (let i = 0; i < chars.length; i += 1) {
    const c = chars[i];
    if (c.toLowerCase() !== c.toUpperCase()) {
      chars[i] = c.toUpperCase();
      break;
    }
  }
  return chars.join('');
}

export function hasCasedLetters(text: string): boolean {
  return text.toLowerCase() !== text.toUpperCase();
}

export function cycleSelectionCase(selected: string): string {
  if (!selected || !hasCasedLetters(selected)) return selected;
  const lower = selected.toLowerCase();
  const upper = selected.toUpperCase();
  const title = toSentenceTitleCase(selected);

  if (selected === upper) {
    return lower;
  }
  if (selected === title) {
    return upper;
  }
  if (selected === lower) {
    return title !== lower ? title : upper;
  }
  return title;
}
