// Lantern Cove itself: sky that runs dawn to dusk, layered hills, a wooden
// pier, the angler, and water that sparkles where the sun touches it. The
// three spots dress the same cove differently — reeds crowd in at the Reed
// Beds, and the Lantern Deep is darker water under a lit post.

const SKY_KEYS = [
  // hour, skyTop, skyMid, skyLow, sun, waterTop, waterDeep, hillFar, hillNear
  [6,  '#3d5a80', '#7fa6c9', '#f2c99b', '#ffd9a0', '#4a7fa5', '#1d3a52', '#5d7d99', '#33506b'],
  [9,  '#4a90c4', '#8fc7e8', '#dcefe8', '#fff3c4', '#3f8fb5', '#17455f', '#6d9db8', '#3a6b7a'],
  [13, '#3f8fd2', '#93d2f2', '#e8f6ee', '#fff8d6', '#3593b8', '#12455e', '#74a8c4', '#356a72'],
  [16, '#4a7fb8', '#a8c4e0', '#f6d9a8', '#ffe3a3', '#3d84a8', '#173f58', '#64839e', '#33556b'],
  [18.5, '#3b4470', '#b06a7a', '#f59e6c', '#ffb26b', '#46648c', '#16283f', '#4c5578', '#2b3550'],
  [20, '#141d38', '#3c3f63', '#8a5a6b', '#e8906b', '#27395c', '#0c1626', '#2c3350', '#1a2138'],
];

function hexLerp(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

export function paletteAt(hour) {
  const h = Math.max(6, Math.min(20, hour));
  let i = 0;
  while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] < h) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
  const t = (h - a[0]) / (b[0] - a[0]);
  const mix = (j) => hexLerp(a[j], b[j], t);
  return { skyTop: mix(1), skyMid: mix(2), skyLow: mix(3), sun: mix(4),
           waterTop: mix(5), waterDeep: mix(6), hillFar: mix(7), hillNear: mix(8),
           dusk: Math.max(0, (h - 17) / 3) };
}

// Deterministic pseudo-random from an integer seed, for stable scenery.
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

export const LAYOUT = { waterY: 470, pierDeckY: 408, anglerX: 232, pierEndX: 330 };

export function drawSky(ctx, W, H, pal, hour, t) {
  const { waterY } = LAYOUT;
  const grad = ctx.createLinearGradient(0, 0, 0, waterY);
  grad.addColorStop(0, pal.skyTop); grad.addColorStop(0.55, pal.skyMid); grad.addColorStop(1, pal.skyLow);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, waterY + 2);

  // stars fade in with dusk
  if (pal.dusk > 0.05) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      const x = hash(i * 3 + 1) * W, y = hash(i * 7 + 2) * waterY * 0.55;
      ctx.globalAlpha = pal.dusk * (0.35 + 0.65 * hash(i)) * (0.7 + 0.3 * Math.sin(t * 2 + i));
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // sun travels the arc; the moon takes the evening shift
  const dayT = (hour - 6) / 14;
  const sunX = 140 + dayT * (W - 280);
  const sunY = waterY - 60 - Math.sin(dayT * Math.PI) * 300;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, pal.sun); glow.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.globalAlpha = 0.55; ctx.fillStyle = glow;
  ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
  if (pal.dusk > 0.25) {
    const mx = W - 190, my = 92;
    ctx.fillStyle = '#f4ecd8';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.skyTop;
    ctx.beginPath(); ctx.arc(mx + 11, my - 6, 20, 0, Math.PI * 2); ctx.fill();
  }

  // clouds drifting
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) {
    const cx = ((hash(i * 13) * (W + 300) + t * (6 + i * 2)) % (W + 300)) - 150;
    const cy = 52 + hash(i * 29) * 130;
    const s = 0.7 + hash(i * 7) * 0.9;
    ctx.globalAlpha = 0.35 + 0.4 * (1 - pal.dusk);
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [12, -14, 24]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // hills, two layers, with pine silhouettes on the near one
  hillLayer(ctx, W, waterY, pal.hillFar, 150, 0.7, 3);
  hillLayer(ctx, W, waterY, pal.hillNear, 92, 1.4, 11);
  ctx.fillStyle = pal.hillNear;
  for (let i = 0; i < 26; i++) {
    const x = hash(i * 17 + 5) * W;
    const y = waterY - 34 - Math.abs(Math.sin(x * 0.004 + 11)) * 58;
    pine(ctx, x, y, 16 + hash(i * 3) * 20);
  }

  // birds heading home at dusk
  if (hour > 15) {
    ctx.strokeStyle = 'rgba(30,40,60,0.7)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((t * 26 + i * 90) % (W + 200)) - 100;
      const by = 90 + i * 22 + Math.sin(t * 2 + i) * 6;
      const flap = Math.sin(t * 9 + i * 2) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + flap); ctx.quadraticCurveTo(bx, by - 4, bx + 1, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 11, by + flap);
      ctx.stroke();
    }
  }
  return { sunX };
}

function hillLayer(ctx, W, waterY, colour, amp, freq, seed) {
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.moveTo(0, waterY);
  for (let x = 0; x <= W; x += 16) {
    const y = waterY - 26 - Math.abs(Math.sin(x * 0.0022 * freq + seed)) * amp
            - Math.sin(x * 0.011 * freq + seed * 2) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, waterY); ctx.closePath(); ctx.fill();
}

function pine(ctx, x, y, h) {
  ctx.beginPath();
  ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.32, y); ctx.lineTo(x - h * 0.32, y);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(x - 1.5, y - 2, 3, 5);
}

export function drawWater(ctx, W, H, pal, t, sunX, spotId) {
  const { waterY } = LAYOUT;
  const grad = ctx.createLinearGradient(0, waterY, 0, H);
  grad.addColorStop(0, pal.waterTop); grad.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = grad; ctx.fillRect(0, waterY, W, H - waterY);

  // sun glitter path
  for (let i = 0; i < 70; i++) {
    const row = hash(i * 19) ;
    const y = waterY + 6 + row * (H - waterY - 16);
    const spread = 26 + row * 130;
    const x = sunX + (hash(i * 23 + Math.floor(t * 1.5)) - 0.5) * 2 * spread;
    const w = 8 + hash(i * 31) * 30 * (0.4 + row);
    ctx.globalAlpha = 0.10 + 0.30 * hash(i * 37 + Math.floor(t * 2)) * (1 - pal.dusk * 0.55);
    ctx.fillStyle = pal.sun;
    ctx.fillRect(x - w / 2, y, w, 2.4);
  }
  ctx.globalAlpha = 1;

  // slow wave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const y = waterY + 14 + hash(i * 41) * (H - waterY - 30);
    const x = ((hash(i * 43) * (W + 160) + t * (10 + hash(i) * 14)) % (W + 160)) - 80;
    const w = 26 + hash(i * 47) * 54;
    ctx.globalAlpha = 0.35 + 0.4 * hash(i * 53);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w / 2, y - 3.5, x + w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // depth shading toward the deep spot + lily pads in the reeds
  if (spotId === 'deep') {
    const g = ctx.createLinearGradient(W * 0.45, 0, W, 0);
    g.addColorStop(0, 'rgba(4,10,24,0)'); g.addColorStop(1, 'rgba(4,10,24,0.42)');
    ctx.fillStyle = g; ctx.fillRect(0, waterY, W, H - waterY);
  }
  if (spotId === 'reeds') {
    for (let i = 0; i < 9; i++) {
      const x = 420 + hash(i * 59) * (W - 520);
      const y = waterY + 26 + hash(i * 61) * 120 + Math.sin(t * 1.3 + i) * 2;
      ctx.fillStyle = '#3e7d4e';
      ctx.beginPath(); ctx.ellipse(x, y, 26, 8, 0, 0.35, Math.PI * 2 - 0.35); ctx.lineTo(x, y); ctx.fill();
      if (i % 3 === 0) {
        ctx.fillStyle = '#f2a7c3';
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * 5, y - 4 + Math.sin(a) * 3, 5, 3.4, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f6d365';
        ctx.beginPath(); ctx.arc(x, y - 4, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

export function drawPierAndAngler(ctx, W, H, pal, t, spotId, rodBend, rodAngle, hasLantern) {
  const { waterY, pierDeckY, anglerX, pierEndX } = LAYOUT;

  // posts into the water, with reflections
  ctx.fillStyle = '#4c3826';
  for (const px of [40, 150, 262, pierEndX - 14]) {
    ctx.fillRect(px, pierDeckY, 13, waterY - pierDeckY + 66);
    ctx.globalAlpha = 0.22;
    ctx.fillRect(px + Math.sin(t * 2 + px) * 2, waterY + 40, 13, 60);
    ctx.globalAlpha = 1;
  }
  // deck planks
  for (let x = 0; x < pierEndX; x += 34) {
    ctx.fillStyle = x % 68 === 0 ? '#8a6742' : '#7a5a38';
    ctx.fillRect(x, pierDeckY - 10, 32, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, pierDeckY - 10, 32, 2.5);
  }
  ctx.fillStyle = '#5f452c';
  ctx.fillRect(0, pierDeckY + 2, pierEndX, 7);

  // tackle crate + bucket of the day's catch
  ctx.fillStyle = '#a9743f'; ctx.fillRect(96, pierDeckY - 38, 44, 28);
  ctx.strokeStyle = '#7a5228'; ctx.lineWidth = 2; ctx.strokeRect(96, pierDeckY - 38, 44, 28);
  ctx.beginPath(); ctx.moveTo(96, pierDeckY - 24); ctx.lineTo(140, pierDeckY - 24); ctx.stroke();
  ctx.fillStyle = '#546e7a';
  ctx.beginPath();
  ctx.moveTo(152, pierDeckY - 34); ctx.lineTo(186, pierDeckY - 34);
  ctx.lineTo(182, pierDeckY - 10); ctx.lineTo(156, pierDeckY - 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#37474f'; ctx.stroke();
  ctx.fillStyle = 'rgba(160,210,235,0.85)';
  ctx.beginPath(); ctx.ellipse(169, pierDeckY - 34, 17, 4.5, 0, 0, Math.PI * 2); ctx.fill();

  // lantern post: lit at dusk, brighter once you own the lantern
  const lx = 52;
  ctx.fillStyle = '#3d2c1c'; ctx.fillRect(lx, pierDeckY - 128, 7, 118);
  ctx.fillRect(lx, pierDeckY - 128, 30, 6);
  const lit = pal.dusk > 0.08 || hasLantern;
  if (lit) {
    const flicker = 0.9 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23) * 0.04;
    const r = (hasLantern ? 150 : 95) * flicker;
    const g = ctx.createRadialGradient(lx + 26, pierDeckY - 106, 4, lx + 26, pierDeckY - 106, r);
    g.addColorStop(0, 'rgba(255,196,96,0.55)'); g.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = g; ctx.fillRect(lx + 26 - r, pierDeckY - 106 - r, r * 2, r * 2);
  }
  ctx.fillStyle = '#2c2118'; ctx.fillRect(lx + 17, pierDeckY - 122, 18, 26);
  ctx.fillStyle = lit ? '#ffd27a' : '#8fa3ad';
  ctx.fillRect(lx + 20, pierDeckY - 119, 12, 20);
  ctx.fillStyle = '#2c2118'; ctx.fillRect(lx + 15, pierDeckY - 126, 22, 5);

  // reeds at the waterline (dense at the Reed Beds, sparse elsewhere)
  const reedCount = spotId === 'reeds' ? 46 : 14;
  ctx.lineCap = 'round';
  for (let i = 0; i < reedCount; i++) {
    const x = spotId === 'reeds' ? 380 + hash(i * 67) * (W - 430) : hash(i * 67) * 130;
    const hgt = 52 + hash(i * 71) * 74;
    const sway = Math.sin(t * 1.4 + i * 1.7) * 6;
    ctx.strokeStyle = i % 3 ? '#3f7a4a' : '#2f6238';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x, waterY + 16);
    ctx.quadraticCurveTo(x + sway * 0.4, waterY - hgt * 0.6, x + sway, waterY - hgt);
    ctx.stroke();
    if (i % 4 === 0) { // cattail head
      ctx.fillStyle = '#6d4a2f';
      ctx.beginPath(); ctx.ellipse(x + sway, waterY - hgt - 7, 4.5, 13, sway * 0.02, 0, Math.PI * 2); ctx.fill();
    }
  }

  // the angler: hat, coat, boots — a silhouette with a warm rim
  const ax = anglerX, ay = pierDeckY - 10;
  const bob = Math.sin(t * 1.8) * 1.2;
  ctx.fillStyle = '#243447';
  ctx.fillRect(ax - 13, ay - 52 + bob, 10, 52);           // legs
  ctx.fillRect(ax + 4, ay - 52 + bob, 10, 52);
  ctx.fillStyle = '#17242f';
  ctx.fillRect(ax - 16, ay - 6, 15, 6); ctx.fillRect(ax + 2, ay - 6, 16, 6); // boots
  const coat = ctx.createLinearGradient(ax - 20, 0, ax + 22, 0);
  coat.addColorStop(0, '#b5533c'); coat.addColorStop(1, '#8c3d2b');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(ax - 19, ay - 48 + bob);
  ctx.quadraticCurveTo(ax - 22, ay - 96 + bob, ax - 6, ay - 104 + bob);
  ctx.lineTo(ax + 14, ay - 104 + bob);
  ctx.quadraticCurveTo(ax + 24, ay - 80 + bob, ax + 19, ay - 48 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8b98a';                               // head
  ctx.beginPath(); ctx.arc(ax + 4, ay - 116 + bob, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9c46a';                               // sou'wester hat
  ctx.beginPath(); ctx.ellipse(ax + 4, ay - 124 + bob, 24, 6.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ax + 4, ay - 126 + bob, 13, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c9973f'; ctx.fillRect(ax - 9, ay - 129 + bob, 26, 4);

  // arms to the rod grip
  const gripX = ax + 30, gripY = ay - 78 + bob;
  ctx.strokeStyle = '#9c4630'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax + 12, ay - 96 + bob); ctx.lineTo(gripX, gripY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 8, ay - 88 + bob); ctx.lineTo(gripX - 14, gripY + 12); ctx.stroke();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(gripX, gripY, 6, 0, Math.PI * 2); ctx.fill();

  // the rod: a tapered curve that bends under load
  const rodLen = 215;
  const tipX = gripX + Math.cos(rodAngle) * rodLen;
  const tipY = gripY + Math.sin(rodAngle) * rodLen + rodBend * 46;
  const midX = gripX + Math.cos(rodAngle) * rodLen * 0.55;
  const midY = gripY + Math.sin(rodAngle) * rodLen * 0.55 + rodBend * 15;
  ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(gripX - 16, gripY + 9); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
  ctx.strokeStyle = '#8a6742'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(midX, midY); ctx.quadraticCurveTo((midX + tipX) / 2, (midY + tipY) / 2 + rodBend * 8, tipX, tipY); ctx.stroke();
  // reel
  ctx.fillStyle = '#37474f';
  ctx.beginPath(); ctx.arc(gripX - 4, gripY + 13, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#90a4ae';
  ctx.beginPath(); ctx.arc(gripX - 4, gripY + 13, 4.5, 0, Math.PI * 2); ctx.fill();

  return { gripX, gripY, tipX, tipY };
}
