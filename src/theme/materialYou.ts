export type MonetSeedId = 'sage' | 'cobalt' | 'terracotta' | 'amethyst' | 'obsidian';
export type ThemeVariant = 'light' | 'dark' | 'amoled';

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

export function resolveMonetTokens(
  seedId: MonetSeedId,
  variant: ThemeVariant
): MonetTokens['light'] {
  const palette = MONET_THEMES[seedId];
  if (variant === 'light') return palette.light;
  if (variant === 'dark') return palette.dark;
  return {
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
}

