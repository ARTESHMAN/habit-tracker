let ac: AudioContext | null = null;
function ctx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ac) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctor) ac = new Ctor();
  }
  if (ac?.state === "suspended") ac.resume().catch(() => {});
  return ac;
}

function tone(freq: number, offset: number, dur: number, peak = 0.08, type: OscillatorType = "sine") {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime + offset;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export const playChime = (enabled: boolean) => { if (enabled) tone(587.33, 0, 0.16, 0.05); };
export const playComplete = (enabled: boolean) => {
  if (!enabled) return;
  tone(523.25, 0, 0.22, 0.09);
  tone(659.25, 0.12, 0.25, 0.09);
  tone(783.99, 0.24, 0.4, 0.1);
};
export const playLevelUp = (enabled: boolean) => {
  if (!enabled) return;
  tone(440, 0, 0.18, 0.09, "triangle");
  tone(554.37, 0.11, 0.18, 0.09, "triangle");
  tone(659.25, 0.22, 0.2, 0.1, "triangle");
  tone(880, 0.34, 0.45, 0.12, "triangle");
};
