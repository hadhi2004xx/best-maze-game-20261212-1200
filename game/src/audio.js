// Tiny WebAudio synth: no assets, no network. Sounds start after the first
// user gesture, as browsers require; every cue is a short oscillator blip.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.05, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(220, 0.05, 'triangle', 0.012); },
  bump() { tone(90, 0.09, 'square', 0.03, 60); },
  shard() { tone(880, 0.12, 'sine', 0.045); tone(1320, 0.16, 'sine', 0.035, null, 0.06); },
  key() { [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.05, null, i * 0.07)); },
  ghost() { tone(392, 0.3, 'sine', 0.04, 784); },
  caught() { tone(320, 0.35, 'sawtooth', 0.05, 80); },
  cleared() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.055, null, i * 0.09)); },
  failed() { [392, 330, 262].forEach((f, i) => tone(f, 0.26, 'triangle', 0.05, null, i * 0.13)); },
  toggleMute() { muted = !muted; return muted; },
  unlock() { ensure(); },
};
