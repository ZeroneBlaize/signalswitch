let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  return audioCtx;
}

function playTone(freq: number, duration: number, volume = 0.08, type: OscillatorType = 'sine'): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Gracefully skip audio on restricted devices.
  }
}

export function playPlaceSound(muted: boolean): void {
  if (!muted) playTone(520, 0.08, 0.06, 'triangle');
}

export function playRemoveSound(muted: boolean): void {
  if (!muted) playTone(260, 0.08, 0.05, 'sine');
}

export function playWinSound(muted: boolean): void {
  if (muted) return;
  playTone(523.25, 0.16, 0.08, 'sine');
  window.setTimeout(() => playTone(659.25, 0.18, 0.08, 'sine'), 85);
  window.setTimeout(() => playTone(783.99, 0.28, 0.09, 'triangle'), 170);
}
