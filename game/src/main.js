// Lantern Cove — a day's fishing. Cast into three spots from dawn to dusk,
// read the nibble, hook on the bite, and play the fish in against the tension
// of the line. Every catch is counted in the basket, written in the log, and
// sold at the shop for better bait, a stronger rod and a lantern for the deep.
//
// Controls: mouse aims · hold click / Space to charge and cast · click / Space
// on the bite to hook · hold to reel, release to give line · ←/→ change spot ·
// ↑/↓ change bait · L log · B shop · H help · R reel in empty.

import { SPECIES, SPOTS, BAITS, rollSpecies, rollWeight, fishValue, drawFish } from './fish.js';
import { paletteAt, drawSky, drawWater, drawPierAndAngler, LAYOUT } from './scene.js';
import { ensureAudio, sfx, ambience } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Seeded rng so screenshot states (and a lucky day) are reproducible.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const params = new URLSearchParams(location.search);
const rng = mulberry(Number(params.get('seed') || 7));

const UPGRADES = [
  { id: 'rod',     name: 'Willow Rod',    price: 60,  note: 'Bends deeper: tension climbs 35% slower.' },
  { id: 'line',    name: 'Braided Line',  price: 80,  note: 'Nearly unbreakable. Reel faster, fear less.' },
  { id: 'lantern', name: 'Cove Lantern',  price: 120, note: 'Lights the deep after dark. Royalty notices.' },
];

const S = {
  t: 0, frozen: false,
  day: 1, hour: 7.1, coins: 24,
  spotIdx: 0, baitIdx: 0, ownedBait: ['crumb'], ownedUpgrades: [],
  phase: 'idle',            // idle charge cast wait bite fight caught dayend
  overlay: null,            // log shop help
  power: 0, powerDir: 1,
  bobber: null,             // {x,y,vx,vy,depth}
  hooked: null,             // {species, weight, value}
  tension: 0, distance: 0, surge: 0, surgeTimer: 2, leapT: -1,
  biteTimer: 0, nibbles: 0, biteWindow: 0,
  basket: [],               // today's unsold catches
  log: [],                  // every catch this session
  message: '', messageT: 0,
  shadows: [], ripples: [], particles: [],
  mouse: { x: 820, y: 300, down: false },
  hitboxes: [],
  reelClickT: 0,
};

function say(text, seconds = 3.2) {
  S.message = text; S.messageT = seconds;
  statusEl.textContent = text;
}
const spot = () => SPOTS[S.spotIdx];
const bait = () => BAITS[S.baitIdx];
const has = (id) => S.ownedUpgrades.includes(id);
const basketWorth = () => S.basket.reduce((a, c) => a + c.value, 0);
const clockText = () => {
  const h = Math.floor(S.hour), m = Math.floor((S.hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

function spawnShadows() {
  S.shadows = [];
  for (let i = 0; i < 7; i++) {
    const pool = SPECIES.filter((s) => s.spots.includes(spot().id));
    S.shadows.push({
      species: pool[Math.floor(rng() * pool.length)],
      x: 430 + rng() * 780, y: LAYOUT.waterY + 46 + rng() * 165,
      dir: rng() < 0.5 ? -1 : 1, speed: 14 + rng() * 26,
      len: 52 + rng() * 66, phase: rng() * 9,
    });
  }
}
spawnShadows();

// ---------- the fishing loop ----------

function startCharge() {
  if (S.phase !== 'idle' || S.overlay) return;
  S.phase = 'charge'; S.power = 0; S.powerDir = 1;
}

function releaseCast() {
  if (S.phase !== 'charge') return;
  const p = Math.max(0.12, S.power);
  const targetX = 470 + p * 700;
  S.bobber = { x: 470, y: 300, vx: (targetX - 470) / 0.85, vy: -330 - p * 130, depth: p, settled: false };
  S.phase = 'cast';
  sfx.cast();
  say(p < 0.35 ? 'A gentle cast into the shallows…' : p < 0.7 ? 'Out into the middle water…' : 'A long cast, into the deep…', 2.2);
}

function settleBobber() {
  S.bobber.y = LAYOUT.waterY + 4;
  S.bobber.settled = true;
  S.phase = 'wait';
  S.nibbles = 0;
  const lure = bait().lure;
  S.biteTimer = (3.2 + rng() * 5.5) / lure;
  ripple(S.bobber.x, LAYOUT.waterY + 6, 46);
  splash(S.bobber.x, LAYOUT.waterY + 2, 10, '#cfe8f5');
  sfx.plip();
}

function beginBite() {
  const species = rollSpecies(rng, spot().id, S.bobber.depth, S.hour, bait().id, has('lantern'));
  const weight = rollWeight(rng, species);
  S.hooked = { species, weight, value: fishValue(species, weight) };
  S.phase = 'bite';
  S.biteWindow = 1.05;
  ripple(S.bobber.x, LAYOUT.waterY + 6, 70);
  splash(S.bobber.x, LAYOUT.waterY, 16, '#e8f6ff');
  sfx.bite();
  say('BITE! Click or press Space — now!', 1.4);
}

function hookFish() {
  if (S.phase !== 'bite') return;
  S.phase = 'fight';
  S.distance = 12 + S.bobber.depth * 22;
  S.tension = 34;
  S.surge = 0; S.surgeTimer = 1.6 + rng() * 1.6;
  S.leapT = -1;
  splash(S.bobber.x, LAYOUT.waterY, 26, '#ffffff');
  sfx.splash();
  say(`Hooked — something with opinions! Hold to reel, release when it runs.`, 3.4);
}

function landFish() {
  const c = { ...S.hooked, spot: spot().name, hour: clockText(), day: S.day };
  S.basket.push(c); S.log.push(c);
  S.phase = 'caught';
  S.bobber = null;
  sfx.caught();
  say(`Landed a ${c.species.name}! Basket: ${S.basket.length} fish, worth ${basketWorth()} coins.`, 4);
}

function loseFish(why) {
  S.phase = 'idle'; S.hooked = null; S.bobber = null; S.tension = 0;
  if (why === 'snap') { sfx.snap(); say('SNAP — the line parted. A stronger line would have held…', 3.6); }
  else say('It slipped the hook and is gone. The cove keeps its secrets.', 3.2);
}

function reelInEmpty() {
  if (S.phase === 'wait' || S.phase === 'bite') {
    S.phase = 'idle'; S.bobber = null; S.hooked = null;
    say('Reeled in empty. Pick a new spot or cast again.', 2.4);
  }
}

function endDay() {
  S.phase = 'dayend';
  sfx.bell();
  say(`Dusk settles over Lantern Cove. ${S.basket.length} fish in the basket, worth ${basketWorth()} coins.`, 6);
}

function nextDay() {
  const earned = basketWorth();
  S.coins += earned;
  S.basket = [];
  S.day++; S.hour = 6.2; S.phase = 'idle'; S.bobber = null; S.hooked = null;
  spawnShadows();
  say(`Day ${S.day} dawns. Yesterday's catch sold for ${earned} coins.`, 4);
}

// ---------- particles & ripples ----------

function ripple(x, y, maxR) { S.ripples.push({ x, y, r: 6, maxR, a: 0.75 }); }
function splash(x, y, n, colour) {
  for (let i = 0; i < n; i++) {
    S.particles.push({ x, y, vx: (rng() - 0.5) * 190, vy: -60 - rng() * 190, life: 0.5 + rng() * 0.5, colour, r: 1.6 + rng() * 2.6 });
  }
}

// ---------- update ----------

function update(dt) {
  S.t += dt;
  if (S.messageT > 0) S.messageT -= dt;
  const pal = paletteAt(S.hour);
  ambience(dt, pal.dusk > 0.3);

  for (const sh of S.frozen ? [] : S.shadows) {
    sh.x += sh.dir * sh.speed * dt;
    if (sh.x > 1230) sh.dir = -1;
    if (sh.x < 400) sh.dir = 1;
    sh.phase += dt * 5;
  }
  // during the wait, one shadow drifts in to inspect the bait
  if (!S.frozen && (S.phase === 'wait' || S.phase === 'bite') && S.bobber) {
    const curious = S.shadows[0];
    const tx = S.bobber.x - 46, ty = LAYOUT.waterY + 44 + S.bobber.depth * 90;
    curious.x += (tx - curious.x) * Math.min(1, dt * 0.55);
    curious.y += (ty - curious.y) * Math.min(1, dt * 0.55);
    curious.dir = tx >= curious.x ? 1 : -1;
  }
  S.ripples = S.ripples.filter((r) => (r.r += dt * 52) < r.maxR);
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0 && p.y < LAYOUT.waterY + 26);

  if (S.frozen || S.overlay || S.phase === 'caught' || S.phase === 'dayend') return;

  // the day flows: an hour of cove time every 42 seconds of ours
  S.hour += dt / 42;
  if (S.hour >= 20) { S.hour = 20; endDay(); return; }

  if (S.phase === 'charge') {
    S.power += S.powerDir * dt * 0.85;
    if (S.power >= 1) { S.power = 1; S.powerDir = -1; }
    if (S.power <= 0) { S.power = 0; S.powerDir = 1; }
  } else if (S.phase === 'cast' && S.bobber) {
    const b = S.bobber;
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 720 * dt;
    if (b.y >= LAYOUT.waterY + 4 && b.vy > 0) settleBobber();
  } else if (S.phase === 'wait' && S.bobber) {
    S.bobber.y = LAYOUT.waterY + 4 + Math.sin(S.t * 2.4) * 2.4;
    S.biteTimer -= dt;
    if (S.biteTimer < 1.5 && S.nibbles === 0) { S.nibbles = 1; ripple(S.bobber.x, LAYOUT.waterY + 6, 34); sfx.nibble(); say('A nibble… wait for the real bite.', 1.6); }
    if (S.biteTimer < 0.7 && S.nibbles === 1) { S.nibbles = 2; ripple(S.bobber.x, LAYOUT.waterY + 6, 42); sfx.nibble(); }
    if (S.biteTimer <= 0) beginBite();
  } else if (S.phase === 'bite' && S.bobber) {
    S.bobber.y = LAYOUT.waterY + 16 + Math.sin(S.t * 26) * 3;
    if (rng() < dt * 9) splash(S.bobber.x, LAYOUT.waterY, 4, '#e8f6ff');
    S.biteWindow -= dt;
    if (S.biteWindow <= 0) { S.phase = 'wait'; S.hooked = null; S.biteTimer = 2.5 + rng() * 3; S.nibbles = 0; say('Too slow — it spat the bait and left.', 2.6); }
  } else if (S.phase === 'fight' && S.hooked) {
    const strength = S.hooked.species.fight * (0.7 + S.hooked.weight / 6);
    S.surgeTimer -= dt;
    if (S.surgeTimer <= 0) { S.surge = 0.85; S.surgeTimer = 1.9 + rng() * 2.1; if (rng() < 0.55) S.leapT = 0; }
    if (S.surge > 0) S.surge -= dt;
    if (S.leapT >= 0) { S.leapT += dt * 1.5; if (S.leapT >= 1) { S.leapT = -1; splash(fightFishX(), LAYOUT.waterY, 20, '#ffffff'); sfx.splash(); } }

    const reeling = S.mouse.down || keys.has(' ');
    const tensionRate = has('rod') ? 0.65 : 1;
    if (reeling) {
      S.distance -= dt * (has('line') ? 4.6 : 3.6) / (0.75 + strength * 0.4);
      S.tension += dt * (S.surge > 0 ? 46 : 17) * strength * tensionRate;
      S.reelClickT -= dt;
      if (S.reelClickT <= 0) { S.reelClickT = 0.09; sfx.reel(); }
    } else {
      S.tension -= dt * 34;
      S.distance += dt * (S.surge > 0 ? 2.6 : 0.55) * strength;
    }
    S.tension = Math.max(0, S.tension);
    S.distance = Math.min(38, S.distance);
    if (rng() < dt * 6) ripple(fightFishX(), LAYOUT.waterY + 6, 52);
    const cap = has('line') ? 118 : 100;
    if (S.tension >= cap) loseFish('snap');
    else if (S.distance <= 0) landFish();
  }
}

function fightFishX() {
  // distance 0 = at the pier, 34 = far out where it was hooked
  const startX = S.bobber ? S.bobber.x : 900;
  return 392 + (startX - 392) * Math.min(1, S.distance / 30);
}

// ---------- drawing helpers ----------

function pill(x, y, w, h, fill = 'rgba(10,24,38,0.72)') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();
}
function text(str, x, y, size = 17, colour = '#f4f1e6', weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}
function panel(x, y, w, h, title, subtitle) {
  ctx.fillStyle = 'rgba(6,16,28,0.55)'; ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#fdf6e3'); grad.addColorStop(1, '#f3e5c3');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#8a6742'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#8a6742'; ctx.fillRect(x, y + 58, w, 2);
  text(title, x + 28, y + 30, 27, '#4a3520', 800);
  if (subtitle) text(subtitle, x + w - 28, y + 32, 16, '#8a6742', 700, 'right');
}

// ---------- HUD & panels ----------

function drawHud() {
  pill(16, 14, 300, 46);
  text('🏮 Lantern Cove', 34, 38, 21, '#ffd98a', 800);
  text(`Day ${S.day}`, 238, 38, 16, '#cfe3ef', 700);

  pill(330, 14, 196, 46);
  const pal = paletteAt(S.hour);
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(356, 37, 10, 0, Math.PI * 2); ctx.fill();
  text(clockText(), 376, 38, 21, '#ffffff', 800);
  // day progress bar
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.roundRect(438, 33, 72, 8, 4); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.roundRect(438, 33, 72 * Math.min(1, (S.hour - 6) / 14), 8, 4); ctx.fill();

  pill(540, 14, 238, 46);
  text(`📍 ${spot().name}`, 558, 38, 18, '#ffffff', 700);
  text('← →', 762, 38, 13, '#9fc3d8', 600, 'right');

  pill(792, 14, 218, 46);
  text(`🐟 Caught: ${S.basket.length}`, 810, 38, 18, '#a8e6b0', 800);
  text(`worth ${basketWorth()}`, 994, 38, 14, '#cfe3ef', 600, 'right');

  pill(1024, 14, 240, 46);
  text(`🪙 ${S.coins}`, 1042, 38, 19, '#ffd98a', 800);
  text(`${bait().name} bait`, 1248, 38, 13.5, '#cfe3ef', 600, 'right');

  // contextual hint bar
  const hints = {
    idle: 'Hold click / Space to charge your cast · ←/→ spot · ↑/↓ bait · L log · B shop',
    charge: 'Release to cast — further is deeper, and deeper is stranger…',
    cast: '…',
    wait: 'Watch the bobber. A nibble is a promise; the dunk is the bite. R reels in.',
    bite: 'BITE! Click or Space, NOW!',
    fight: 'Hold to reel · release while it surges or the line will snap!',
    caught: 'Click to keep fishing.',
    dayend: 'Click to sell the day and sleep.',
  };
  pill(240, H - 52, 800, 38, 'rgba(10,24,38,0.66)');
  text(hints[S.phase] || '', W / 2, H - 32, 16.5, S.phase === 'bite' ? '#ffd166' : '#e8f1f6', 700, 'center');

  if (S.messageT > 0 && S.message) {
    ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(S.message).width + 44;
    pill((W - w) / 2, 76, w, 42, S.phase === 'bite' ? 'rgba(120,40,20,0.85)' : 'rgba(10,24,38,0.78)');
    text(S.message, W / 2, 98, 20, '#fff7e0', 700, 'center');
  }

  if (S.phase === 'charge') {
    const bw = 340, bx = (W - bw) / 2, by = H - 108;
    pill(bx - 14, by - 16, bw + 28, 52);
    text('CAST', bx, by + 10, 14, '#cfe3ef', 800);
    const grad = ctx.createLinearGradient(bx + 58, 0, bx + bw, 0);
    grad.addColorStop(0, '#7fd08a'); grad.addColorStop(0.6, '#ffd166'); grad.addColorStop(1, '#e76f51');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.roundRect(bx + 58, by, bw - 58, 18, 9); ctx.fill();
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(bx + 58, by, (bw - 58) * S.power, 18, 9); ctx.fill();
    text(S.power < 0.35 ? 'shallows' : S.power < 0.7 ? 'middle water' : 'the deep', bx + bw, by + 10, 14, '#ffd98a', 700, 'right');
  }

  if (S.phase === 'fight' && S.hooked) {
    // tension gauge, right side
    const gx = W - 86, gy = 120, gh = 360;
    pill(gx - 16, gy - 44, 68, gh + 96);
    text('TENSION', gx + 18, gy - 24, 12.5, '#cfe3ef', 800, 'center');
    const grad = ctx.createLinearGradient(0, gy + gh, 0, gy);
    grad.addColorStop(0, '#57b368'); grad.addColorStop(0.62, '#ffd166'); grad.addColorStop(0.85, '#e76f51'); grad.addColorStop(1, '#c1121f');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.roundRect(gx, gy, 34, gh, 10); ctx.fill();
    const fillH = gh * Math.min(1, S.tension / 100);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(gx, gy, 34, gh, 10); ctx.clip();
    ctx.fillStyle = grad; ctx.fillRect(gx, gy + gh - fillH, 34, fillH);
    ctx.restore();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gx - 5, gy + gh * 0.15); ctx.lineTo(gx + 39, gy + gh * 0.15); ctx.stroke();
    text('SNAP', gx + 17, gy + gh * 0.15 - 13, 11, '#ffb3ab', 800, 'center');
    text(`${Math.round(S.tension)}%`, gx + 17, gy + gh + 22, 16, S.tension > 75 ? '#ff8fa3' : '#ffffff', 800, 'center');
    if (S.surge > 0) text('IT RUNS!', gx + 17, gy + gh + 44, 13, '#ffd166', 800, 'center');

    // distance + hooked banner
    pill(396, 128, 488, 74);
    text(`🎣 ${S.hooked.species.name} on the line!`, W / 2, 150, 21, '#ffd98a', 800, 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.roundRect(436, 174, 408, 12, 6); ctx.fill();
    ctx.fillStyle = '#7fd0e8';
    ctx.beginPath(); ctx.roundRect(436, 174, 408 * Math.max(0, 1 - S.distance / 34), 12, 6); ctx.fill();
    text(`${S.distance.toFixed(1)} m out`, W / 2, 194, 13.5, '#cfe3ef', 700, 'center');
  }
}

function drawLogPanel() {
  const x = 290, y = 86, w = 700, h = 548;
  panel(x, y, w, h, '📖 The Day\'s Log', `Day ${S.day} · ${clockText()}`);
  const rows = S.log.slice(-9).reverse();
  if (!rows.length) text('No fish yet. The page is patient; the cove is not.', x + 28, y + 110, 17, '#6b543a', 600);
  rows.forEach((c, i) => {
    const ry = y + 92 + i * 44;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(138,103,66,0.10)'; ctx.fillRect(x + 16, ry - 19, w - 32, 40); }
    drawFish(ctx, c.species, x + 66, ry, 74, 1, S.t * 4 + i);
    text(c.species.name, x + 122, ry - 8, 17.5, '#3d2c1a', 800);
    text(`${c.spot} · ${c.hour}`, x + 122, ry + 12, 13, '#8a6f4d', 600);
    text(`${c.weight.toFixed(1)} kg`, x + w - 150, ry, 16, '#5a4630', 700, 'right');
    text(`${c.value} 🪙`, x + w - 30, ry, 17, '#9a6a12', 800, 'right');
  });
  const ty = y + h - 58;
  ctx.fillStyle = '#8a6742'; ctx.fillRect(x + 16, ty - 26, w - 32, 2);
  const best = S.log.reduce((a, c) => (!a || c.value > a.value ? c : a), null);
  text(`Basket: ${S.basket.length} fish · worth ${basketWorth()} coins`, x + 28, ty, 18, '#3d2c1a', 800);
  text(best ? `Best of the day: ${best.species.name}, ${best.weight.toFixed(1)} kg (${best.value} 🪙)` : '', x + w - 28, ty, 15, '#8a6f4d', 700, 'right');
  text('L or click to close · B for the shop, where the day becomes coins', W / 2, y + h + 26, 15, '#e8f1f6', 700, 'center');
}

function shopRow(x, y, w, icon, name, note, right, enabled, action) {
  ctx.fillStyle = enabled ? 'rgba(255,255,255,0.55)' : 'rgba(120,100,70,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 52, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(138,103,66,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(icon, x + 26, y + 27, 24, '#3d2c1a', 700, 'center');
  text(name, x + 52, y + 17, 17.5, enabled ? '#3d2c1a' : '#8a7a5f', 800);
  text(note, x + 52, y + 38, 13.5, '#8a6f4d', 600);
  text(right, x + w - 18, y + 27, 16.5, enabled ? '#9a6a12' : '#a08b68', 800, 'right');
  if (enabled && action) S.hitboxes.push({ x, y, w, h: 52, action });
}

function drawShopPanel() {
  const x = 265, y = 48, w = 750, h = 592;
  panel(x, y, w, h, '🏪 Cove Shop', `🪙 ${S.coins} coins`);
  let ry = y + 76;
  shopRow(x + 24, ry, w - 48, '🧺', `Sell the basket — ${S.basket.length} fish`,
    S.basket.length ? 'Turn today\'s catch into coins, right now.' : 'Empty. Go and catch something first.',
    S.basket.length ? `+${basketWorth()} 🪙` : '—', S.basket.length > 0, sellBasket);
  ry += 66;
  text('BAIT', x + 28, ry + 4, 14, '#8a6742', 800); ry += 16;
  BAITS.forEach((b, i) => {
    const owned = S.ownedBait.includes(b.id);
    const selected = S.baitIdx === i;
    shopRow(x + 24, ry, w - 48, ['🍞', '🪱', '🦋', '🫧'][i], b.name + (selected ? '  ✓ on the hook' : ''),
      b.note, owned ? (selected ? 'equipped' : 'equip') : `${b.price} 🪙`,
      owned ? !selected : S.coins >= b.price,
      () => { if (owned) { S.baitIdx = i; sfx.buy(); say(`${b.name} on the hook.`, 2); } else buyBait(i); });
    ry += 57;
  });
  text('GEAR', x + 28, ry + 4, 14, '#8a6742', 800); ry += 16;
  UPGRADES.forEach((u, i) => {
    const owned = has(u.id);
    shopRow(x + 24, ry, w - 48, ['🎣', '🧵', '🏮'][i], u.name, u.note,
      owned ? 'owned ✓' : `${u.price} 🪙`, !owned && S.coins >= u.price, () => buyUpgrade(u));
    ry += 57;
  });
  text('B or click outside to close · the Crown Salmon only rises for lantern-light', W / 2, y + h + 26, 15, '#e8f1f6', 700, 'center');
}

function sellBasket() {
  if (!S.basket.length) return;
  const earned = basketWorth();
  S.coins += earned; S.basket = [];
  sfx.coin();
  say(`Sold! +${earned} coins. The day was worth it.`, 3);
}
function buyBait(i) {
  const b = BAITS[i];
  if (S.coins < b.price) { sfx.denied(); return; }
  S.coins -= b.price; S.ownedBait.push(b.id); S.baitIdx = i;
  sfx.buy(); say(`${b.name} bought and on the hook.`, 2.6);
}
function buyUpgrade(u) {
  if (S.coins < u.price || has(u.id)) { sfx.denied(); return; }
  S.coins -= u.price; S.ownedUpgrades.push(u.id);
  sfx.buy(); say(`${u.name} is yours. ${u.note}`, 3.4);
}

function drawCaughtCard() {
  const c = S.basket[S.basket.length - 1];
  if (!c) return;
  const x = 365, y = 150, w = 550, h = 380;
  panel(x, y, w, h, '🎉 Landed!', `${c.spot} · ${c.hour}`);
  const rare = c.value >= 40;
  if (rare) { // sunburst for a prize fish
    ctx.save(); ctx.translate(W / 2, y + 168);
    ctx.fillStyle = 'rgba(242,193,78,0.35)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(190, -26); ctx.lineTo(190, 26); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  drawFish(ctx, c.species, W / 2, y + 168, 300, 1, S.t * 5);
  text(c.species.name, W / 2, y + 262, 34, '#3d2c1a', 800, 'center');
  text(c.species.blurb, W / 2, y + 296, 16, '#8a6f4d', 600, 'center');
  pill(x + 70, y + 318, 190, 42, 'rgba(74,53,32,0.9)');
  text(`⚖ ${c.weight.toFixed(1)} kg`, x + 165, y + 340, 18, '#fff7e0', 800, 'center');
  pill(x + w - 260, y + 318, 190, 42, 'rgba(74,53,32,0.9)');
  text(`🪙 worth ${c.value}`, x + w - 165, y + 340, 18, '#ffd98a', 800, 'center');
  text(`Basket: ${S.basket.length} fish · worth ${basketWorth()} coins — click to cast again`, W / 2, y + h + 28, 16, '#e8f1f6', 700, 'center');
}

function drawDayEnd() {
  const x = 340, y = 120, w = 600, h = 460;
  panel(x, y, w, h, `🌇 Day ${S.day} at Lantern Cove`, 'the lantern is lit');
  const todays = S.log.filter((c) => c.day === S.day);
  const best = todays.reduce((a, c) => (!a || c.value > a.value ? c : a), null);
  const speciesSeen = new Set(todays.map((c) => c.species.id)).size;
  const lines = [
    ['Fish caught today', `${todays.length}`],
    ['Species met', `${speciesSeen} of ${SPECIES.length}`],
    ['In the basket', `${S.basket.length} fish · ${basketWorth()} coins`],
    ['Coins in pocket', `${S.coins}`],
  ];
  lines.forEach(([k, v], i) => {
    const ry = y + 112 + i * 46;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(138,103,66,0.10)'; ctx.fillRect(x + 16, ry - 20, w - 32, 42); }
    text(k, x + 30, ry, 18, '#5a4630', 700);
    text(v, x + w - 30, ry, 19, '#3d2c1a', 800, 'right');
  });
  if (best) {
    drawFish(ctx, best.species, W / 2, y + 330, 190, 1, S.t * 4);
    text(`Fish of the day: ${best.species.name}, ${best.weight.toFixed(1)} kg — ${best.value} coins`, W / 2, y + 392, 17, '#9a6a12', 800, 'center');
  } else {
    text('An empty basket, but the sunset was free.', W / 2, y + 340, 18, '#8a6f4d', 700, 'center');
  }
  text('Click to sell the basket and sleep — tomorrow the cove restocks itself.', W / 2, y + h + 28, 16, '#e8f1f6', 700, 'center');
}

function drawHelp() {
  const x = 330, y = 110, w = 620, h = 500;
  panel(x, y, w, h, '🏮 How to fish Lantern Cove', 'H to close');
  const rows = [
    ['Hold click / Space', 'Charge the cast. Further = deeper water.'],
    ['Release', 'Cast. Shallows are friendly; the deep is strange.'],
    ['Wait', 'Nibbles tease. When the bobber dunks, that is the bite.'],
    ['Click / Space', 'Hook it — you have about a second.'],
    ['Hold / release', 'Reel in, but give line when it surges or it snaps.'],
    ['← / →', 'Move spot: Old Pier, Reed Beds, Lantern Deep.'],
    ['↑ / ↓', 'Change bait. Better bait, sooner and rarer bites.'],
    ['L / B', 'The day\'s log, and the shop that prices it.'],
    ['The clock', 'Dawn trout, dusk koi, eels at last light. 20:00 ends the day.'],
    ['The lantern', 'Buy it, and the Crown Salmon may rise after dark.'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 96 + i * 42;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(138,103,66,0.10)'; ctx.fillRect(x + 16, ry - 18, w - 32, 38); }
    text(k, x + 30, ry, 16.5, '#3d2c1a', 800);
    text(v, x + 238, ry, 15.5, '#5a4630', 600);
  });
}

// ---------- render ----------

function render() {
  const sx = canvas.width / W, sy = canvas.height / H;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  S.hitboxes = [];
  const pal = paletteAt(S.hour);
  const { sunX } = drawSky(ctx, W, H, pal, S.hour, S.t);
  drawWater(ctx, W, H, pal, S.t, sunX, spot().id);

  // fish shadows under the surface
  for (const sh of S.frozen ? [] : S.shadows) {
    drawFish(ctx, sh.species, sh.x, sh.y + Math.sin(S.t * 1.6 + sh.phase) * 5, sh.len, sh.dir, sh.phase, 0.5);
  }
  // ripples
  for (const r of S.ripples) {
    ctx.strokeStyle = `rgba(230,246,255,${0.75 * (1 - r.r / r.maxR)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
  }

  const rodBend = S.phase === 'fight' ? 0.35 + S.tension / 130 : S.phase === 'charge' ? -S.power * 0.4 : 0.06;
  const rodAngle = S.phase === 'charge' ? -0.95 - S.power * 0.35 : S.phase === 'fight' ? -0.62 : -0.78;
  const { tipX, tipY } = drawPierAndAngler(ctx, W, H, pal, S.t, spot().id, rodBend, rodAngle, has('lantern'));

  // aim marker while idle / charging
  if ((S.phase === 'idle' || S.phase === 'charge') && !S.overlay) {
    const p = S.phase === 'charge' ? Math.max(0.12, S.power) : 0.45;
    const ax = 470 + p * 700;
    ctx.strokeStyle = 'rgba(255,217,138,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.ellipse(ax, LAYOUT.waterY + 8, 44, 11, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    text(S.phase === 'charge' ? (p < 0.35 ? 'shallows' : p < 0.7 ? 'middle water' : 'the deep') : 'hold to cast',
      ax, LAYOUT.waterY - 22, 14, '#ffd98a', 800, 'center');
  }

  // line + bobber + hooked fish
  const lineTo = (x, y, sag) => {
    ctx.strokeStyle = S.phase === 'fight' && S.tension > 78 ? 'rgba(255,140,120,0.95)' : 'rgba(240,248,255,0.9)';
    ctx.lineWidth = S.phase === 'fight' ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo((tipX + x) / 2, Math.min(tipY, y) + sag, x, y);
    ctx.stroke();
  };
  if (S.bobber && S.phase === 'cast') {
    lineTo(S.bobber.x, S.bobber.y, 26);
    drawBobber(S.bobber.x, S.bobber.y);
  } else if (S.bobber && (S.phase === 'wait' || S.phase === 'bite')) {
    lineTo(S.bobber.x, S.bobber.y, 74);
    drawBobber(S.bobber.x, S.bobber.y);
    if (S.phase === 'bite') {
      const bounce = Math.abs(Math.sin(S.t * 10)) * 12;
      ctx.fillStyle = '#e63946';
      ctx.beginPath(); ctx.arc(S.bobber.x, LAYOUT.waterY - 64 - bounce, 21, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      text('!', S.bobber.x, LAYOUT.waterY - 63 - bounce, 30, '#ffffff', 900, 'center');
    }
  } else if (S.phase === 'fight' && S.hooked) {
    const fx = fightFishX();
    const leaping = S.leapT >= 0;
    const fy = leaping ? LAYOUT.waterY - Math.sin(S.leapT * Math.PI) * 128 : LAYOUT.waterY + 30 + Math.sin(S.t * 3) * 7;
    const angle = leaping ? (S.leapT - 0.5) * 1.5 : Math.sin(S.t * 2.2) * 0.14;
    // wake + thrash
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(fx, LAYOUT.waterY + 7, 40 + i * 22 + Math.sin(S.t * 6 + i) * 5, 8 + i * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const fishLen = 118 + S.hooked.weight * 13;
    lineTo(fx - fishLen * 0.47, fy - 6, Math.max(4, 40 - S.tension * 0.4));
    ctx.save();
    ctx.translate(fx, fy); ctx.rotate(angle); ctx.translate(-fx, -fy);
    drawFish(ctx, S.hooked.species, fx, fy, fishLen, -1, S.t * 13);
    ctx.restore();
    // the hook in its lip
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(fx - fishLen * 0.47, fy - 6, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (S.phase === 'idle' || S.phase === 'charge') {
    lineTo(tipX + 26, tipY + 92 + Math.sin(S.t * 2) * 4, 8);
    drawBobber(tipX + 26, tipY + 96 + Math.sin(S.t * 2) * 4);
  }

  for (const p of S.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.8));
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawHud();
  if (S.overlay === 'log') drawLogPanel();
  else if (S.overlay === 'shop') drawShopPanel();
  else if (S.overlay === 'help') drawHelp();
  else if (S.phase === 'caught') drawCaughtCard();
  else if (S.phase === 'dayend') drawDayEnd();
}

function drawBobber(x, y) {
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.arc(x, y, 9, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#37474f'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 17); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, y - 19, 3.4, 0, Math.PI * 2); ctx.fill();
}

// ---------- input ----------

const keys = new Set();
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}

function press(x, y) {
  ensureAudio();
  if (S.overlay) {
    const hit = S.hitboxes.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) { hit.action(); return; }
    if (S.overlay !== 'shop') S.overlay = null;
    else if (x < 265 || x > 1015 || y < 48 || y > 648) S.overlay = null;
    return;
  }
  if (S.phase === 'caught') { S.phase = 'idle'; return; }
  if (S.phase === 'dayend') { nextDay(); return; }
  if (S.phase === 'bite') { hookFish(); return; }
  if (S.phase === 'idle') startCharge();
}
function release() {
  if (S.phase === 'charge') releaseCast();
}

canvas.addEventListener('pointerdown', (e) => { const p = toGame(e); S.mouse = { ...p, down: true }; press(p.x, p.y); });
window.addEventListener('pointerup', () => { S.mouse.down = false; release(); });
canvas.addEventListener('pointermove', (e) => { const p = toGame(e); S.mouse.x = p.x; S.mouse.y = p.y; });

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === ' ') { e.preventDefault(); if (!keys.has(' ')) { keys.add(' '); press(S.mouse.x, S.mouse.y); } return; }
  keys.add(k);
  ensureAudio();
  if (k === 'l' || k === 'L') S.overlay = S.overlay === 'log' ? null : 'log';
  else if (k === 'b' || k === 'B') S.overlay = S.overlay === 'shop' ? null : 'shop';
  else if (k === 'h' || k === 'H') S.overlay = S.overlay === 'help' ? null : 'help';
  else if (k === 'Escape') { S.overlay = null; reelInEmpty(); }
  else if (k === 'r' || k === 'R') reelInEmpty();
  else if ((k === 'ArrowLeft' || k === 'ArrowRight') && S.phase === 'idle' && !S.overlay) {
    S.spotIdx = (S.spotIdx + (k === 'ArrowRight' ? 1 : SPOTS.length - 1)) % SPOTS.length;
    spawnShadows();
    say(`${spot().name} — ${spot().note}`, 3);
  } else if ((k === 'ArrowUp' || k === 'ArrowDown') && !S.overlay) {
    const owned = BAITS.map((b, i) => i).filter((i) => S.ownedBait.includes(BAITS[i].id));
    const at = owned.indexOf(S.baitIdx);
    S.baitIdx = owned[(at + (k === 'ArrowUp' ? 1 : owned.length - 1)) % owned.length];
    say(`${bait().name} on the hook.`, 2);
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') { keys.delete(' '); release(); }
  keys.delete(e.key);
});

// ---------- screenshot states (?shot=…) & opening ----------

function seedBasket(entries) {
  S.basket = entries.map(([id, weight, spotName, hour]) => {
    const species = SPECIES.find((s) => s.id === id);
    return { species, weight, value: fishValue(species, weight), spot: spotName, hour, day: 1 };
  });
  S.log = [...S.basket];
}

const shot = params.get('shot');
if (shot === 'fight') {
  S.frozen = true; S.hour = 18.62; S.spotIdx = 2; S.coins = 132;
  S.ownedBait = ['crumb', 'worm', 'moth']; S.baitIdx = 2; S.ownedUpgrades = ['lantern'];
  seedBasket([['perch', 1.1, 'Old Pier', '07:40'], ['trout', 1.8, 'Reed Beds', '09:15'], ['carp', 3.2, 'Reed Beds', '11:02'],
              ['goby', 0.4, 'Old Pier', '12:30'], ['catfish', 4.6, 'Lantern Deep', '15:48'], ['koi', 2.1, 'Old Pier', '17:20'],
              ['eel', 1.3, 'Lantern Deep', '18:05']]);
  spawnShadows();
  S.bobber = { x: 1010, y: LAYOUT.waterY + 4, depth: 0.86, settled: true };
  const salmon = SPECIES.find((s) => s.id === 'salmon');
  S.hooked = { species: salmon, weight: 6.4, value: fishValue(salmon, 6.4) };
  S.phase = 'fight'; S.distance = 16.5; S.tension = 63; S.surge = 0.6; S.leapT = 0.42;
  say('The Crown Salmon rises for the lantern-light!', 99);
} else if (shot === 'cast') {
  S.frozen = true; S.hour = 9.35; S.spotIdx = 1; S.coins = 47;
  S.ownedBait = ['crumb', 'worm']; S.baitIdx = 1;
  seedBasket([['perch', 0.9, 'Old Pier', '07:22'], ['trout', 2.2, 'Reed Beds', '08:41'], ['goby', 0.3, 'Old Pier', '09:02']]);
  spawnShadows();
  S.bobber = { x: 905, y: LAYOUT.waterY + 4, depth: 0.62, settled: true };
  S.phase = 'wait';
  S.shadows[0].x = 838; S.shadows[0].y = LAYOUT.waterY + 96; S.shadows[0].dir = 1;
  S.shadows[0].species = SPECIES.find((s) => s.id === 'trout'); S.shadows[0].len = 104;
  ripple(905, LAYOUT.waterY + 6, 60); ripple(905, LAYOUT.waterY + 6, 34);
  say('A Sunspot Trout is circling the worm…', 99);
} else if (shot === 'log') {
  S.frozen = true; S.hour = 17.4; S.spotIdx = 0; S.coins = 88;
  S.ownedBait = ['crumb', 'worm', 'moth']; S.baitIdx = 2;
  seedBasket([['goby', 0.4, 'Old Pier', '06:58'], ['perch', 1.3, 'Old Pier', '07:46'], ['trout', 2.0, 'Reed Beds', '09:12'],
              ['carp', 3.8, 'Reed Beds', '11:37'], ['perch', 0.8, 'Old Pier', '13:05'], ['catfish', 5.1, 'Lantern Deep', '15:22'],
              ['koi', 2.4, 'Old Pier', '16:48'], ['eel', 1.1, 'Lantern Deep', '17:21']]);
  spawnShadows();
  S.bobber = { x: 820, y: LAYOUT.waterY + 4, depth: 0.5, settled: true };
  S.phase = 'wait'; S.overlay = 'log';
} else if (shot === 'shop') {
  S.frozen = true; S.hour = 12.6; S.spotIdx = 0; S.coins = 164;
  S.ownedBait = ['crumb', 'worm']; S.baitIdx = 1; S.ownedUpgrades = ['rod'];
  seedBasket([['perch', 1.0, 'Old Pier', '08:10'], ['carp', 2.9, 'Reed Beds', '10:44'], ['trout', 1.6, 'Reed Beds', '11:30'],
              ['goby', 0.5, 'Old Pier', '12:02']]);
  spawnShadows();
  S.phase = 'idle'; S.overlay = 'shop';
} else {
  say('Dawn at Lantern Cove. Hold click to cast — L for the log, B for the shop, H for help.', 6);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
