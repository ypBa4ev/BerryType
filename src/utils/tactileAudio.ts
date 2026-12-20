export type TactileSoundKind = 'tap' | 'space' | 'flick' | 'delete' | 'enter';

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
  volumeLevel = 8
): void {
  if (!enabled || volumeLevel <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const clampedVol = Math.max(1, Math.min(10, volumeLevel)) / 10;

  // Short damped dome-switch thump (oscillator)
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  const freqStart =
    kind === 'space'
      ? 145
      : kind === 'enter'
        ? 185
        : kind === 'flick'
          ? 290
          : kind === 'delete'
            ? 160
            : 235;
  const freqEnd = kind === 'flick' ? 420 : 68;
  const duration = kind === 'flick' ? 0.048 : 0.032;
  const baseGain = kind === 'space' ? 0.14 : 0.1;
  const peakGain = Math.max(0.005, baseGain * clampedVol);

  osc.type = kind === 'flick' ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);

  gain.gain.setValueAtTime(peakGain, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.005);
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
