/**
 * Zero-dependency Web Audio API sound chimes (focus completion, level up, subtle click).
 */

let ctx = null;

function getCtx() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function playTone(freq, startOffset, duration, gainPeak = 0.12, type = "sine") {
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime + startOffset;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playFocusComplete(enabled = true) {
  if (!enabled) return;
  playTone(523.25, 0, 0.25, 0.12);
  playTone(659.25, 0.14, 0.28, 0.12);
  playTone(783.99, 0.28, 0.45, 0.14);
}

export function playLevelUp(enabled = true) {
  if (!enabled) return;
  playTone(440, 0, 0.18, 0.1, "triangle");
  playTone(554.37, 0.12, 0.18, 0.1, "triangle");
  playTone(659.25, 0.24, 0.2, 0.12, "triangle");
  playTone(880, 0.36, 0.5, 0.14, "triangle");
}

export function playSubtleChime(enabled = true) {
  if (!enabled) return;
  playTone(587.33, 0, 0.16, 0.06);
}
