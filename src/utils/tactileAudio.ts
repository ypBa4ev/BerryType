import {
  DEFAULT_SOUND_PROFILE,
  DEFAULT_SOUND_SPECIAL_KEY_TONES,
  resolveSoundKeyRoleFromKind,
  resolveSoundKeySpec,
  type SoundProfileId,
  type TactileSoundKind,
} from '../engine/soundProfiles';

export type { TactileSoundKind };

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTactileClick(
  kind: TactileSoundKind,
  enabled: boolean,
  volumeLevel = 8,
  soundProfile: SoundProfileId = DEFAULT_SOUND_PROFILE,
  specialKeyTones: boolean = DEFAULT_SOUND_SPECIAL_KEY_TONES
): void {
  if (!enabled || volumeLevel <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const clampedVol = Math.max(1, Math.min(10, volumeLevel)) / 10;
  const role = resolveSoundKeyRoleFromKind(kind);
  const spec = resolveSoundKeySpec(soundProfile, role, specialKeyTones);

  // Body tone (oscillator shaped per preset & key role)
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const duration = Math.max(0.016, Math.min(0.055, (spec.durationMs * 2) / 1000));
  const baseGain = 0.1 * spec.volumeScale;
  const peakGain = Math.max(0.004, Math.min(0.22, baseGain * clampedVol));

  osc.type = spec.waveType;
  osc.frequency.setValueAtTime(spec.webStartFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(28, spec.webEndFreq), now + duration);

  gain.gain.setValueAtTime(peakGain, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.006);

  // Short crisp snap/overtone transient for dome/mechanical presets
  if (spec.snapAmp >= 0.2) {
    const snapOsc = ctx.createOscillator();
    const snapGain = ctx.createGain();
    const snapDur = Math.max(0.006, Math.min(0.014, spec.durationMs / 1600));
    const snapPeak = Math.max(0.002, Math.min(0.14, 0.055 * spec.snapAmp * spec.volumeScale * clampedVol));

    snapOsc.type = soundProfile === 'mechanical' ? 'square' : 'triangle';
    snapOsc.frequency.setValueAtTime(spec.baseFreq, now);
    snapOsc.frequency.exponentialRampToValueAtTime(
      Math.max(200, spec.baseFreq * 0.45),
      now + snapDur
    );
    snapGain.gain.setValueAtTime(snapPeak, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + snapDur);

    snapOsc.connect(snapGain);
    snapGain.connect(ctx.destination);
    snapOsc.start(now);
    snapOsc.stop(now + snapDur + 0.003);
  }
}

export function computeHapticPulseMs(
  durationMs = 0,
  kind: TactileSoundKind = 'tap',
  hapticFeedbackEnabled = true
): number {
  const isAccent = kind === 'flick' || kind === 'enter';
  if (hapticFeedbackEnabled) {
    const baseMs = durationMs > 0 ? durationMs : 10;
    return isAccent
      ? Math.min(60, Math.round(baseMs * (durationMs > 0 ? 1.15 : 1.4)))
      : baseMs;
  }
  const baseMs = durationMs > 0 ? durationMs : 16;
  return isAccent ? Math.min(60, Math.round(baseMs * 1.3)) : baseMs;
}

export function triggerHapticFeedback(
  enabled: boolean,
  durationMs = 0,
  kind: TactileSoundKind = 'tap',
  hapticFeedbackEnabled = true
): void {
  if (!enabled || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate !== 'function') return;
  const pulse = computeHapticPulseMs(durationMs, kind, hapticFeedbackEnabled);
  try {
    navigator.vibrate(pulse);
  } catch {
    // Ignore vibration errors in restricted browser contexts
  }
}
