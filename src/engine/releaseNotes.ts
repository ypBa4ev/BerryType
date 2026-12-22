/**
 * Pure helpers for parsing GitHub release notes into crisp plain-language
 * changelog entries and detecting RU/EN translation direction.
 */

export type TranslateSourceLang = 'auto' | 'ru' | 'en';
export type TranslateTargetLang = 'ru' | 'en';

export function detectTranslateLanguage(text: string): TranslateTargetLang {
  const cyrillicMatches = text.match(/[а-яА-ЯёЁ]/g)?.length ?? 0;
  const latinMatches = text.match(/[a-zA-Z]/g)?.length ?? 0;
  if (cyrillicMatches > 0 && cyrillicMatches >= latinMatches) {
    return 'en';
  }
  return 'ru';
}

export function resolveTranslatePair(
  text: string,
  sourceLang: TranslateSourceLang,
  explicitTarget?: TranslateTargetLang
): { source: TranslateTargetLang; target: TranslateTargetLang } {
  if (sourceLang === 'ru') {
    return { source: 'ru', target: explicitTarget === 'ru' ? 'en' : 'en' };
  }
  if (sourceLang === 'en') {
    return { source: 'en', target: explicitTarget === 'en' ? 'ru' : 'ru' };
  }
  const target = detectTranslateLanguage(text);
  return { source: target === 'en' ? 'ru' : 'en', target };
}

function stripMarkdownInline(raw: string): string {
  return raw
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]+\)/g, '$1')
    // Strip bold/italic/code markers
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*]+)\*(?=\s|$|[.,!?;:])/g, '$1$2')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseReleaseNotes(rawBody: string, maxItems = 8): string[] {
  if (!rawBody || !rawBody.trim()) return [];
  const lines = rawBody.replace(/\r\n/g, '\n').split('\n');
  const items: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Skip markdown horizontal rules, HTML comments, checksum tables, or bare URLs
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) continue;
    if (/^<!--.*-->$/.test(trimmed)) continue;
    if (/^\|.*\|$/.test(trimmed)) continue;
    if (/^https?:\/\/\S+$/.test(trimmed)) continue;
    if (/^full changelog\s*:/i.test(trimmed)) continue;
    if (/^полный список изменений\s*:/i.test(trimmed)) continue;
    // Skip pure markdown headings like "## What's Changed"
    if (/^#{1,6}\s+/.test(trimmed)) continue;
    // Skip SHA-256 verification boilerplate lines
    if (/^sha[- ]?256\s*:/i.test(trimmed)) continue;

    // Remove bullet / numbered list prefix
    const withoutBullet = trimmed
      .replace(/^([-*+•]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s+/, '');
    const cleaned = stripMarkdownInline(withoutBullet);
    if (cleaned.length < 3) continue;
    const clipped = cleaned.length > 180 ? `${cleaned.slice(0, 177).trimEnd()}…` : cleaned;
    const key = clipped.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(clipped);
    if (items.length >= maxItems) break;
  }

  return items;
}
