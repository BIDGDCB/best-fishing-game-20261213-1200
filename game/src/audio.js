// Tiny WebAudio sound kit: every noise is synthesised, nothing is loaded.
// A cast whoosh, a plip, a bite bell, reel clicks, a splash, a coin chime,
// and soft water lapping under it all. Starts on the first user gesture.

let ctx = null;
let master = null;
let lapTimer = 0;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, vol, filterFreq, delay = 0, sweepTo = null) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(filterFreq, t0);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  cast()    { noise(0.35, 0.16, 500, 0, 2400); },
  plip()    { tone(620, 0.16, 'sine', 0.22, 180); noise(0.12, 0.1, 900); },
  nibble()  { tone(880, 0.07, 'triangle', 0.1); },
  bite()    { tone(1320, 0.28, 'triangle', 0.26); tone(1760, 0.34, 'triangle', 0.2, null, 0.09); noise(0.2, 0.14, 1200); },
  reel()    { noise(0.045, 0.07, 3200); },
  splash()  { noise(0.4, 0.24, 700, 0, 300); tone(300, 0.25, 'sine', 0.12, 90); },
  snap()    { noise(0.09, 0.3, 4200); tone(1400, 0.2, 'square', 0.06, 300, 0.02); },
  caught()  { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.2, null, i * 0.09)); },
  coin()    { tone(1568, 0.12, 'square', 0.08); tone(2093, 0.3, 'square', 0.08, null, 0.08); },
  buy()     { tone(784, 0.14, 'triangle', 0.18); tone(1175, 0.26, 'triangle', 0.18, null, 0.1); },
  denied()  { tone(220, 0.22, 'square', 0.1, 170); },
  bell()    { tone(1047, 0.7, 'sine', 0.16); tone(1568, 0.5, 'sine', 0.07); },
};

// Called every frame; keeps a slow lap of water under the scene.
export function ambience(dt, dusk) {
  if (!ctx) return;
  lapTimer -= dt;
  if (lapTimer <= 0) {
    lapTimer = 1.6 + Math.random() * 2.2;
    noise(0.9, 0.035, 420 + Math.random() * 260);
    if (dusk && Math.random() < 0.4) tone(2400 + Math.random() * 600, 0.09, 'sine', 0.025); // crickets
  }
}
