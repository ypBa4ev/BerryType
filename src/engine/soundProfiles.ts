export type SoundProfileId = 'blackberry' | 'nokia' | 'soft' | 'mechanical';
export type SoundKeyRole = 'standard' | 'flick' | 'space' | 'enter' | 'backspace';
export type TactileSoundKind = 'tap' | 'space' | 'flick' | 'delete' | 'enter';

export interface SoundKeySpec {
  baseFreq: number;
  overtoneFreq: number;
  durationMs: number;
  decay: number;
  snapAmp: number;
  volumeScale: number;
  rate: number;
  waveType: 'triangle' | 'sine' | 'square';
  webStartFreq: number;
  webEndFreq: number;
}

export interface SoundProfilePreset {
  id: SoundProfileId;
  label: string;
  shortLabel: string;
  description: string;
  roles: Record<SoundKeyRole, SoundKeySpec>;
}

export const DEFAULT_SOUND_PROFILE: SoundProfileId = 'blackberry';
export const DEFAULT_SOUND_SPECIAL_KEY_TONES = true;

export const SOUND_PROFILE_IDS: readonly SoundProfileId[] = [
  'blackberry',
  'nokia',
  'soft',
  'mechanical',
];

export const SOUND_KEY_ROLES: readonly SoundKeyRole[] = [
  'standard',
  'flick',
  'space',
  'enter',
  'backspace',
];

export const SOUND_PROFILE_PRESETS: readonly SoundProfilePreset[] = [
  {
    id: 'blackberry',
    label: 'BlackBerry',
    shortLabel: 'BB',
    description: 'Классический чёткий щелчок клавиши',
    roles: {
      standard: {
        baseFreq: 1350,
        overtoneFreq: 2900,
        durationMs: 16,
        decay: 280,
        snapAmp: 0.55,
        volumeScale: 1.0,
        rate: 1.0,
        waveType: 'triangle',
        webStartFreq: 235,
        webEndFreq: 68,
      },
      flick: {
        baseFreq: 1850,
        overtoneFreq: 3400,
        durationMs: 12,
        decay: 280,
        snapAmp: 0.55,
        volumeScale: 0.85,
        rate: 1.0,
        waveType: 'sine',
        webStartFreq: 290,
        webEndFreq: 420,
      },
      space: {
        baseFreq: 760,
        overtoneFreq: 1480,
        durationMs: 22,
        decay: 210,
        snapAmp: 0.42,
        volumeScale: 1.12,
        rate: 0.94,
        waveType: 'triangle',
        webStartFreq: 145,
        webEndFreq: 54,
      },
      enter: {
        baseFreq: 1020,
        overtoneFreq: 2150,
        durationMs: 19,
        decay: 240,
        snapAmp: 0.5,
        volumeScale: 1.05,
        rate: 0.98,
        waveType: 'triangle',
        webStartFreq: 185,
        webEndFreq: 64,
      },
      backspace: {
        baseFreq: 980,
        overtoneFreq: 1820,
        durationMs: 14,
        decay: 310,
        snapAmp: 0.36,
        volumeScale: 0.9,
        rate: 0.96,
        waveType: 'triangle',
        webStartFreq: 160,
        webEndFreq: 58,
      },
    },
  },
  {
    id: 'nokia',
    label: 'Nokia',
    shortLabel: 'Nokia',
    description: 'Звонкий короткий тон кнопочного телефона',
    roles: {
      standard: {
        baseFreq: 1950,
        overtoneFreq: 3900,
        durationMs: 14,
        decay: 320,
        snapAmp: 0.35,
        volumeScale: 0.95,
        rate: 1.0,
        waveType: 'sine',
        webStartFreq: 520,
        webEndFreq: 340,
      },
      flick: {
        baseFreq: 2450,
        overtoneFreq: 4600,
        durationMs: 11,
        decay: 350,
        snapAmp: 0.3,
        volumeScale: 0.82,
        rate: 1.04,
        waveType: 'sine',
        webStartFreq: 680,
        webEndFreq: 860,
      },
      space: {
        baseFreq: 1120,
        overtoneFreq: 2240,
        durationMs: 18,
        decay: 250,
        snapAmp: 0.28,
        volumeScale: 1.05,
        rate: 0.96,
        waveType: 'sine',
        webStartFreq: 340,
        webEndFreq: 210,
      },
      enter: {
        baseFreq: 1520,
        overtoneFreq: 3040,
        durationMs: 17,
        decay: 260,
        snapAmp: 0.32,
        volumeScale: 1.02,
        rate: 1.0,
        waveType: 'sine',
        webStartFreq: 440,
        webEndFreq: 540,
      },
      backspace: {
        baseFreq: 1320,
        overtoneFreq: 2640,
        durationMs: 12,
        decay: 360,
        snapAmp: 0.22,
        volumeScale: 0.86,
        rate: 0.94,
        waveType: 'sine',
        webStartFreq: 410,
        webEndFreq: 250,
      },
    },
  },
  {
    id: 'soft',
    label: 'Мягкий тап',
    shortLabel: 'Мягкий',
    description: 'Тихий и округлый отклик без резкости',
    roles: {
      standard: {
        baseFreq: 680,
        overtoneFreq: 1260,
        durationMs: 14,
        decay: 290,
        snapAmp: 0.08,
        volumeScale: 0.78,
        rate: 1.0,
        waveType: 'sine',
        webStartFreq: 190,
        webEndFreq: 95,
      },
      flick: {
        baseFreq: 980,
        overtoneFreq: 1780,
        durationMs: 10,
        decay: 340,
        snapAmp: 0.06,
        volumeScale: 0.68,
        rate: 1.0,
        waveType: 'sine',
        webStartFreq: 240,
        webEndFreq: 320,
      },
      space: {
        baseFreq: 420,
        overtoneFreq: 780,
        durationMs: 20,
        decay: 220,
        snapAmp: 0.05,
        volumeScale: 0.92,
        rate: 0.92,
        waveType: 'sine',
        webStartFreq: 125,
        webEndFreq: 70,
      },
      enter: {
        baseFreq: 540,
        overtoneFreq: 1020,
        durationMs: 17,
        decay: 240,
        snapAmp: 0.07,
        volumeScale: 0.86,
        rate: 0.96,
        waveType: 'sine',
        webStartFreq: 155,
        webEndFreq: 88,
      },
      backspace: {
        baseFreq: 480,
        overtoneFreq: 860,
        durationMs: 12,
        decay: 340,
        snapAmp: 0.04,
        volumeScale: 0.72,
        rate: 0.95,
        waveType: 'sine',
        webStartFreq: 140,
        webEndFreq: 82,
      },
    },
  },
  {
    id: 'mechanical',
    label: 'Механика',
    shortLabel: 'Мех.',
    description: 'Лёгкий тактильный свитч с чётким кликом',
    roles: {
      standard: {
        baseFreq: 1620,
        overtoneFreq: 3560,
        durationMs: 19,
        decay: 230,
        snapAmp: 0.78,
        volumeScale: 1.0,
        rate: 1.0,
        waveType: 'square',
        webStartFreq: 310,
        webEndFreq: 84,
      },
      flick: {
        baseFreq: 2150,
        overtoneFreq: 4300,
        durationMs: 13,
        decay: 270,
        snapAmp: 0.68,
        volumeScale: 0.86,
        rate: 1.04,
        waveType: 'triangle',
        webStartFreq: 410,
        webEndFreq: 560,
      },
      space: {
        baseFreq: 640,
        overtoneFreq: 1750,
        durationMs: 26,
        decay: 185,
        snapAmp: 0.72,
        volumeScale: 1.15,
        rate: 0.9,
        waveType: 'triangle',
        webStartFreq: 140,
        webEndFreq: 46,
      },
      enter: {
        baseFreq: 880,
        overtoneFreq: 2320,
        durationMs: 22,
        decay: 205,
        snapAmp: 0.76,
        volumeScale: 1.08,
        rate: 0.95,
        waveType: 'square',
        webStartFreq: 215,
        webEndFreq: 62,
      },
      backspace: {
        baseFreq: 1180,
        overtoneFreq: 2760,
        durationMs: 16,
        decay: 260,
        snapAmp: 0.62,
        volumeScale: 0.94,
        rate: 0.97,
        waveType: 'triangle',
        webStartFreq: 245,
        webEndFreq: 76,
      },
    },
  },
];

const PRESET_BY_ID = new Map<SoundProfileId, SoundProfilePreset>(
  SOUND_PROFILE_PRESETS.map((p) => [p.id, p])
);

export function normalizeSoundProfile(raw: unknown): SoundProfileId {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase() as SoundProfileId;
    if (PRESET_BY_ID.has(clean)) {
      return clean;
    }
  }
  return DEFAULT_SOUND_PROFILE;
}

export function getSoundProfilePreset(raw: unknown): SoundProfilePreset {
  return PRESET_BY_ID.get(normalizeSoundProfile(raw)) ?? SOUND_PROFILE_PRESETS[0];
}

export function resolveSoundKeyRoleFromKind(kind: TactileSoundKind): SoundKeyRole {
  switch (kind) {
    case 'space':
      return 'space';
    case 'enter':
      return 'enter';
    case 'delete':
      return 'backspace';
    case 'flick':
      return 'flick';
    default:
      return 'standard';
  }
}

export function resolveSoundKeySpec(
  profileRaw: unknown,
  role: SoundKeyRole,
  specialKeyTones = true
): SoundKeySpec {
  const preset = getSoundProfilePreset(profileRaw);
  const isSpecial = role === 'space' || role === 'enter' || role === 'backspace';
  const effectiveRole: SoundKeyRole = isSpecial && !specialKeyTones ? 'standard' : role;
  return preset.roles[effectiveRole];
}
