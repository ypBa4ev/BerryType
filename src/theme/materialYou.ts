export type MonetSeedId = 'sage' | 'cobalt' | 'terracotta' | 'amethyst' | 'obsidian';
export type ThemeVariant = 'light' | 'dark' | 'amoled';

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'emerald', name: 'Изумруд', hex: '#00A878' },
  { id: 'sapphire', name: 'Сапфир', hex: '#2563EB' },
  { id: 'cyan', name: 'Бирюза', hex: '#06B6D4' },
  { id: 'crimson', name: 'Малина', hex: '#E11D48' },
  { id: 'amber', name: 'Мандарин', hex: '#F97316' },
  { id: 'violet', name: 'Ультра', hex: '#7C3AED' },
  { id: 'rose', name: 'Фуксия', hex: '#EC4899' },
  { id: 'gold', name: 'Золото', hex: '#EAB308' },
];

export interface MonetTokens {
  id: MonetSeedId;
  name: string;
  swatchHex: string;
  light: {
    keyboardBg: string;
    keyBg: string;
    keyBorder: string;
    keyShadow: string;
    keyText: string;
    keySubText: string;
    actionKeyBg: string;
    actionKeyText: string;
    primary: string;
    onPrimary: string;
    primaryContainer: string;
    onPrimaryContainer: string;
    fretBar: string;
    stripBg: string;
    flickBg: string;
    flickText: string;
    phoneHeaderBg: string;
    bubbleIncoming: string;
    bubbleOutgoing: string;
    bubbleOutgoingText: string;
  };
  dark: {
    keyboardBg: string;
    keyBg: string;
    keyBorder: string;
    keyShadow: string;
    keyText: string;
    keySubText: string;
    actionKeyBg: string;
    actionKeyText: string;
    primary: string;
    onPrimary: string;
    primaryContainer: string;
    onPrimaryContainer: string;
    fretBar: string;
    stripBg: string;
    flickBg: string;
    flickText: string;
    phoneHeaderBg: string;
    bubbleIncoming: string;
    bubbleOutgoing: string;
    bubbleOutgoingText: string;
  };
}

export const MONET_THEMES: Record<MonetSeedId, MonetTokens> = {
  sage: {
    id: 'sage',
    name: 'Шалфей',
    swatchHex: '#4A7C59',
    light: {
      keyboardBg: '#EBF2EC',
      keyBg: '#FFFFFF',
      keyBorder: '#D2DFD4',
      keyShadow: '#B9CABB',
      keyText: '#172119',
      keySubText: '#5F7163',
      actionKeyBg: '#D4E4D7',
      actionKeyText: '#1E3524',
      primary: '#2E6A44',
      onPrimary: '#FFFFFF',
      primaryContainer: '#B7F0C7',
      onPrimaryContainer: '#092B15',
      fretBar: 'linear-gradient(180deg, #F8FBF8 0%, #B4C3B7 55%, #DCE5DD 100%)',
      stripBg: '#E1ECE3',
      flickBg: '#2E6A44',
      flickText: '#FFFFFF',
      phoneHeaderBg: '#EEF4EF',
      bubbleIncoming: '#FFFFFF',
      bubbleOutgoing: '#2E6A44',
      bubbleOutgoingText: '#FFFFFF',
    },
    dark: {
      keyboardBg: '#161D18',
      keyBg: '#273129',
      keyBorder: '#38463B',
      keyShadow: '#0B100C',
      keyText: '#E7F0E9',
      keySubText: '#96AA9A',
      actionKeyBg: '#324236',
      actionKeyText: '#CFE7D4',
      primary: '#8CD5A3',
      onPrimary: '#082914',
      primaryContainer: '#1D4D2E',
      onPrimaryContainer: '#C8F7D6',
      fretBar: 'linear-gradient(180deg, #4B5B4E 0%, #101511 60%, #2A352C 100%)',
      stripBg: '#1D2720',
      flickBg: '#8CD5A3',
      flickText: '#082914',
      phoneHeaderBg: '#1B241D',
      bubbleIncoming: '#242F27',
      bubbleOutgoing: '#255B38',
      bubbleOutgoingText: '#E9F8ED',
    },
  },
  cobalt: {
    id: 'cobalt',
    name: 'Кобальт',
    swatchHex: '#3563A8',
    light: {
      keyboardBg: '#EAEFF8',
      keyBg: '#FFFFFF',
      keyBorder: '#CED8EB',
      keyShadow: '#B2C1DE',
      keyText: '#141B29',
      keySubText: '#5C6982',
      actionKeyBg: '#D3E0F5',
      actionKeyText: '#1A2D4F',
      primary: '#2B5CA8',
      onPrimary: '#FFFFFF',
      primaryContainer: '#D6E3FF',
      onPrimaryContainer: '#082047',
      fretBar: 'linear-gradient(180deg, #F7FAFF 0%, #B0C0DC 55%, #D9E3F5 100%)',
      stripBg: '#DFE7F5',
      flickBg: '#2B5CA8',
      flickText: '#FFFFFF',
      phoneHeaderBg: '#EDF2FA',
      bubbleIncoming: '#FFFFFF',
      bubbleOutgoing: '#2B5CA8',
      bubbleOutgoingText: '#FFFFFF',
    },
    dark: {
      keyboardBg: '#141923',
      keyBg: '#252E3E',
      keyBorder: '#364359',
      keyShadow: '#0A0D14',
      keyText: '#E8EEF9',
      keySubText: '#95A4C0',
      actionKeyBg: '#2E3B52',
      actionKeyText: '#D2E0FA',
      primary: '#9ECAFF',
      onPrimary: '#0A244D',
      primaryContainer: '#1B4482',
      onPrimaryContainer: '#D8E7FF',
      fretBar: 'linear-gradient(180deg, #4B5B78 0%, #0D111A 60%, #2A3548 100%)',
      stripBg: '#1A2230',
      flickBg: '#9ECAFF',
      flickText: '#0A244D',
      phoneHeaderBg: '#18202C',
      bubbleIncoming: '#222B3B',
      bubbleOutgoing: '#1E4A8C',
      bubbleOutgoingText: '#ECF3FF',
    },
  },
  terracotta: {
    id: 'terracotta',
    name: 'Терракота',
    swatchHex: '#A64B2A',
    light: {
      keyboardBg: '#F4ECE8',
      keyBg: '#FFFDFC',
      keyBorder: '#E3D1C9',
      keyShadow: '#CEB6AB',
      keyText: '#261813',
      keySubText: '#785D53',
      actionKeyBg: '#EBD7CE',
      actionKeyText: '#442419',
      primary: '#9A4423',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FFDBCE',
      onPrimaryContainer: '#3B1103',
      fretBar: 'linear-gradient(180deg, #FFF9F6 0%, #CBB3A8 55%, #E7D6CE 100%)',
      stripBg: '#EDE0DA',
      flickBg: '#9A4423',
      flickText: '#FFFFFF',
      phoneHeaderBg: '#F6EFEA',
      bubbleIncoming: '#FFFFFF',
      bubbleOutgoing: '#9A4423',
      bubbleOutgoingText: '#FFFFFF',
    },
    dark: {
      keyboardBg: '#201714',
      keyBg: '#322521',
      keyBorder: '#473630',
      keyShadow: '#120C0A',
      keyText: '#F5EAE6',
      keySubText: '#B79C93',
      actionKeyBg: '#412F29',
      actionKeyText: '#F2D7CE',
      primary: '#FFB59B',
      onPrimary: '#471504',
      primaryContainer: '#732D13',
      onPrimaryContainer: '#FFE0D5',
      fretBar: 'linear-gradient(180deg, #624A42 0%, #140D0B 60%, #392A25 100%)',
      stripBg: '#281D1A',
      flickBg: '#FFB59B',
      flickText: '#471504',
      phoneHeaderBg: '#261B18',
      bubbleIncoming: '#30231F',
      bubbleOutgoing: '#7B3218',
      bubbleOutgoingText: '#FFF0EB',
    },
  },
  amethyst: {
    id: 'amethyst',
    name: 'Аметист',
    swatchHex: '#6B539C',
    light: {
      keyboardBg: '#EFEBF6',
      keyBg: '#FFFFFF',
      keyBorder: '#DBD2EA',
      keyShadow: '#C4B7DA',
      keyText: '#1D1729',
      keySubText: '#6A5E80',
      actionKeyBg: '#DFD5F0',
      actionKeyText: '#2F2249',
      primary: '#644B96',
      onPrimary: '#FFFFFF',
      primaryContainer: '#E8DDFF',
      onPrimaryContainer: '#220E4B',
      fretBar: 'linear-gradient(180deg, #FAF8FF 0%, #BEB0D4 55%, #E2D9F0 100%)',
      stripBg: '#E6DFF2',
      flickBg: '#644B96',
      flickText: '#FFFFFF',
      phoneHeaderBg: '#F2EEF9',
      bubbleIncoming: '#FFFFFF',
      bubbleOutgoing: '#644B96',
      bubbleOutgoingText: '#FFFFFF',
    },
    dark: {
      keyboardBg: '#191622',
      keyBg: '#2A2538',
      keyBorder: '#3D3650',
      keyShadow: '#0C0A12',
      keyText: '#EFEBF8',
      keySubText: '#A89DC0',
      actionKeyBg: '#37304A',
      actionKeyText: '#E2D8F7',
      primary: '#CEBDFF',
      onPrimary: '#281354',
      primaryContainer: '#4B347A',
      onPrimaryContainer: '#EDE4FF',
      fretBar: 'linear-gradient(180deg, #534A6C 0%, #0F0C17 60%, #312B42 100%)',
      stripBg: '#201C2B',
      flickBg: '#CEBDFF',
      flickText: '#281354',
      phoneHeaderBg: '#1E1A28',
      bubbleIncoming: '#282334',
      bubbleOutgoing: '#523A82',
      bubbleOutgoingText: '#F3EEFF',
    },
  },
  obsidian: {
    id: 'obsidian',
    name: 'Графит',
    swatchHex: '#3B3F45',
    light: {
      keyboardBg: '#EBECEF',
      keyBg: '#FFFFFF',
      keyBorder: '#D2D5DC',
      keyShadow: '#B7BCC6',
      keyText: '#15171A',
      keySubText: '#5F646E',
      actionKeyBg: '#D8DCE3',
      actionKeyText: '#22262C',
      primary: '#2F343B',
      onPrimary: '#FFFFFF',
      primaryContainer: '#DDE1E8',
      onPrimaryContainer: '#15181C',
      fretBar: 'linear-gradient(180deg, #FAFAFC 0%, #B4B9C2 55%, #E2E5EA 100%)',
      stripBg: '#E1E3E8',
      flickBg: '#2F343B',
      flickText: '#FFFFFF',
      phoneHeaderBg: '#F0F1F4',
      bubbleIncoming: '#FFFFFF',
      bubbleOutgoing: '#2F343B',
      bubbleOutgoingText: '#FFFFFF',
    },
    dark: {
      keyboardBg: '#101214',
      keyBg: '#22252A',
      keyBorder: '#343941',
      keyShadow: '#060708',
      keyText: '#F0F2F5',
      keySubText: '#979DA8',
      actionKeyBg: '#2D3138',
      actionKeyText: '#E0E3E8',
      primary: '#D0D6E0',
      onPrimary: '#15181C',
      primaryContainer: '#3B414B',
      onPrimaryContainer: '#F2F5FA',
      fretBar: 'linear-gradient(180deg, #59606C 0%, #090A0C 60%, #2C3036 100%)',
      stripBg: '#17191C',
      flickBg: '#E4E8EE',
      flickText: '#121417',
      phoneHeaderBg: '#16181B',
      bubbleIncoming: '#202328',
      bubbleOutgoing: '#343942',
      bubbleOutgoingText: '#F5F7FA',
    },
  },
};

export function normalizeAccentHex(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;
  if (cleaned.startsWith('#')) cleaned = cleaned.slice(1);
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    cleaned = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  return `#${cleaned.toUpperCase()}`;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const normalized = normalizeAccentHex(hex);
  if (!normalized) return 0;
  const { r, g, b } = hexToRgb(normalized);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const light = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (light + 0.05) / (dark + 0.05);
}

export function pickReadableOnColor(bgHex: string): string {
  const whiteContrast = getContrastRatio(bgHex, '#FFFFFF');
  const darkContrast = getContrastRatio(bgHex, '#111315');
  return darkContrast >= whiteContrast ? '#111315' : '#FFFFFF';
}

export function ensureReadableText(
  bgHex: string,
  preferredTextHex: string,
  minRatio = 4.5
): string {
  if (getContrastRatio(bgHex, preferredTextHex) >= minRatio) {
    return preferredTextHex;
  }
  return pickReadableOnColor(bgHex);
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export function hexToHsl(rawHex: string): HslColor | null {
  const normalized = normalizeAccentHex(rawHex);
  if (!normalized) return null;
  const { r, g, b } = hexToRgb(normalized);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return {
    h: Math.round(h) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (hue < 60) {
    rn = c; gn = x; bn = 0;
  } else if (hue < 120) {
    rn = x; gn = c; bn = 0;
  } else if (hue < 180) {
    rn = 0; gn = c; bn = x;
  } else if (hue < 240) {
    rn = 0; gn = x; bn = c;
  } else if (hue < 300) {
    rn = x; gn = 0; bn = c;
  } else {
    rn = c; gn = 0; bn = x;
  }
  return rgbToHex({
    r: (rn + m) * 255,
    g: (gn + m) * 255,
    b: (bn + m) * 255,
  });
}

export function isLightOnColor(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.4;
}

export interface DerivedAccentTokens {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  flickBg: string;
  flickText: string;
  bubbleOutgoing: string;
  bubbleOutgoingText: string;
}

export function deriveAccentTokens(
  rawHex: string,
  isDark: boolean
): DerivedAccentTokens | null {
  const hex = normalizeAccentHex(rawHex);
  if (!hex) return null;

  const base = hexToRgb(hex);
  const white: Rgb = { r: 255, g: 255, b: 255 };
  const black: Rgb = { r: 14, g: 16, b: 20 };

  if (!isDark) {
    // Keep very light / acid colors readable on light surfaces while preserving hue and enforcing WCAG AA text
    let primaryRgb = base;
    let primaryHex = rgbToHex(primaryRgb);
    if (getRelativeLuminance(primaryHex) > 0.42) {
      primaryRgb = mixRgb(base, black, 0.24);
      primaryHex = rgbToHex(primaryRgb);
    }
    const onPrimary = pickReadableOnColor(primaryHex);
    const primaryContainer = rgbToHex(mixRgb(base, white, 0.78));
    const onPrimaryContainer = ensureReadableText(
      primaryContainer,
      rgbToHex(mixRgb(base, black, 0.72)),
      4.5
    );
    const flickBg = primaryHex;
    const flickText = onPrimary;
    const bubbleOutgoing = primaryHex;
    const bubbleOutgoingText = onPrimary;
    return {
      primary: primaryHex,
      onPrimary,
      primaryContainer,
      onPrimaryContainer,
      flickBg,
      flickText,
      bubbleOutgoing,
      bubbleOutgoingText,
    };
  }

  // Dark / AMOLED mode: gently lift very dark colors so the accent stays vivid against #000/#141816
  let primaryRgb = base;
  let primaryHex = rgbToHex(primaryRgb);
  if (getRelativeLuminance(primaryHex) < 0.16) {
    primaryRgb = mixRgb(base, white, 0.42);
    primaryHex = rgbToHex(primaryRgb);
  }
  const onPrimary = pickReadableOnColor(primaryHex);
  const primaryContainer = rgbToHex(mixRgb(base, black, 0.58));
  const onPrimaryContainer = ensureReadableText(
    primaryContainer,
    rgbToHex(mixRgb(base, white, 0.8)),
    4.5
  );
  const bubbleOutgoing = rgbToHex(mixRgb(base, black, 0.35));
  const bubbleOutgoingText = pickReadableOnColor(bubbleOutgoing);
  return {
    primary: primaryHex,
    onPrimary,
    primaryContainer,
    onPrimaryContainer,
    flickBg: primaryHex,
    flickText: onPrimary,
    bubbleOutgoing,
    bubbleOutgoingText,
  };
}

export function resolveMonetTokens(
  seedId: MonetSeedId,
  variant: ThemeVariant,
  customAccentHex?: string
): MonetTokens['light'] {
  const palette = MONET_THEMES[seedId];
  const base =
    variant === 'light'
      ? palette.light
      : variant === 'dark'
        ? palette.dark
        : {
            ...palette.dark,
            keyboardBg: '#000000',
            stripBg: '#000000',
            keyBg: '#0B0B0D',
            keyBorder: '#232327',
            keyShadow: '#000000',
            actionKeyBg: '#16161A',
            fretBar: 'linear-gradient(180deg, #2D2D32 0%, #000000 60%, #17171A 100%)',
            phoneHeaderBg: '#000000',
            bubbleIncoming: '#121215',
          };

  const accent = deriveAccentTokens(customAccentHex ?? '', variant !== 'light');
  if (!accent) return base;

  return {
    ...base,
    primary: accent.primary,
    onPrimary: accent.onPrimary,
    primaryContainer: accent.primaryContainer,
    onPrimaryContainer: accent.onPrimaryContainer,
    flickBg: accent.flickBg,
    flickText: accent.flickText,
    bubbleOutgoing: accent.bubbleOutgoing,
    bubbleOutgoingText: accent.bubbleOutgoingText,
  };
}
