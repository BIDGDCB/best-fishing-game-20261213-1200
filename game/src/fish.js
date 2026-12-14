// The cove's fish: eight original species, where and when they bite, what they
// are worth, and how each one is drawn. Rarity, depth and the clock all matter:
// dawn favours the shallows, dusk wakes the deep, and the Crown Salmon only
// shows for a lantern after dark.

export const SPECIES = [
  { id: 'goby',    name: 'Pebble Goby',    spots: ['pier', 'reeds'], depth: [0.15, 0.45], hours: [6, 20],  weight: [0.1, 0.6],  price: 4,   fight: 0.35, body: '#9db38a', belly: '#e6e3c8', fin: '#71835c', pattern: 'spots',  blurb: 'A round little tenant of the pier posts.' },
  { id: 'perch',   name: 'Ember Perch',    spots: ['pier', 'reeds'], depth: [0.3, 0.65],  hours: [6, 18],  weight: [0.4, 1.6],  price: 11,  fight: 0.55, body: '#e07840', belly: '#f6d9a8', fin: '#b34a26', pattern: 'stripes', blurb: 'Striped like banked coals, quick to anger.' },
  { id: 'trout',   name: 'Sunspot Trout',  spots: ['reeds', 'deep'], depth: [0.35, 0.7],  hours: [6, 12],  weight: [0.6, 2.4],  price: 18,  fight: 0.75, body: '#7fb069', belly: '#f2e8b5', fin: '#4c7a45', pattern: 'spots',  blurb: 'Only rises while the morning is young.' },
  { id: 'carp',    name: 'Bramble Carp',   spots: ['reeds'],         depth: [0.5, 0.9],   hours: [8, 20],  weight: [1.2, 4.5],  price: 16,  fight: 0.85, body: '#8a6d4b', belly: '#d9c39a', fin: '#5f4a30', pattern: 'scales', blurb: 'Slow, broad and stubborn in the reeds.' },
  { id: 'koi',     name: 'Moon Koi',       spots: ['pier', 'deep'],  depth: [0.25, 0.6],  hours: [16, 20], weight: [0.8, 3.0],  price: 34,  fight: 0.7,  body: '#f3ede0', belly: '#ffffff', fin: '#d96f4e', pattern: 'patches', blurb: 'White as a lantern, blotched with vermilion.' },
  { id: 'catfish', name: 'Velvet Catfish', spots: ['deep'],          depth: [0.65, 1.0],  hours: [12, 20], weight: [2.0, 7.5],  price: 30,  fight: 1.1,  body: '#4a4e69', belly: '#9a8fb5', fin: '#2e3150', pattern: 'whiskers', blurb: 'Whiskers first, opinions later. Heavy.' },
  { id: 'eel',     name: 'Glass Eel',      spots: ['deep', 'reeds'], depth: [0.55, 0.95], hours: [17, 20], weight: [0.5, 1.8],  price: 42,  fight: 0.95, body: '#a8dadc', belly: '#eaf6f6', fin: '#5e9ea6', pattern: 'ribbon', blurb: 'Half water, half ribbon. Slips every grip.' },
  { id: 'salmon',  name: 'Crown Salmon',   spots: ['deep'],          depth: [0.4, 0.8],   hours: [18, 20], weight: [3.0, 9.0],  price: 95,  fight: 1.45, body: '#c94f6d', belly: '#f4c6c6', fin: '#7e2a44', pattern: 'crown',  blurb: 'The cove\'s royalty. Lantern-light only.' },
];

export const SPOTS = [
  { id: 'pier',  name: 'Old Pier',    note: 'Shallow and friendly. Gobies and perch.' },
  { id: 'reeds', name: 'Reed Beds',   note: 'Carp country. Watch the snags.' },
  { id: 'deep',  name: 'Lantern Deep', note: 'Dark water. Catfish, eels — and royalty.' },
];

export const BAITS = [
  { id: 'crumb', name: 'Bread Crumb', price: 0,  lure: 1.0,  note: 'Free, honest, unremarkable.' },
  { id: 'worm',  name: 'Garden Worm', price: 15, lure: 1.35, note: 'Bites come sooner; perch approve.' },
  { id: 'moth',  name: 'Dusk Moth',   price: 40, lure: 1.7,  note: 'Evening fish cannot resist it.' },
  { id: 'pearl', name: 'Pearl Lure',  price: 90, lure: 2.1,  note: 'It glitters like a second moon.' },
];

// Pick who bites: spot, cast depth (0 shallow .. 1 deep), hour and bait all vote.
export function rollSpecies(rng, spotId, depth, hour, baitId, hasLantern) {
  const pool = [];
  for (const s of SPECIES) {
    if (!s.spots.includes(spotId)) continue;
    if (hour < s.hours[0] || hour > s.hours[1]) continue;
    if (s.id === 'salmon' && !hasLantern) continue;
    const mid = (s.depth[0] + s.depth[1]) / 2;
    let w = Math.max(0.05, 1.15 - Math.abs(depth - mid) * 1.7);
    if (s.price > 30) w *= 0.42;                    // the good ones stay rare
    if (baitId === 'moth' && hour >= 16) w *= s.price > 25 ? 1.8 : 1.1;
    if (baitId === 'pearl') w *= s.price > 25 ? 2.0 : 0.9;
    if (baitId === 'worm' && (s.id === 'perch' || s.id === 'carp')) w *= 1.6;
    pool.push([s, w]);
  }
  if (!pool.length) return SPECIES[0];
  let total = pool.reduce((a, [, w]) => a + w, 0);
  let r = rng() * total;
  for (const [s, w] of pool) { r -= w; if (r <= 0) return s; }
  return pool[pool.length - 1][0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.weight;
  const t = Math.pow(rng(), 1.6);                    // big ones are earned
  return Math.round((lo + (hi - lo) * t) * 10) / 10;
}

export function fishValue(species, weightKg) {
  const mid = (species.weight[0] + species.weight[1]) / 2;
  return Math.max(1, Math.round(species.price * (0.55 + weightKg / (mid * 1.4))));
}

// Draw one fish centred at (x, y), `len` pixels nose-to-tail, facing `dir`
// (+1 right, -1 left), tail beating with `wiggle` radians of phase.
export function drawFish(ctx, species, x, y, len, dir, wiggle, alpha = 1) {
  const h = len * 0.34;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;
  const sway = Math.sin(wiggle) * len * 0.06;

  // tail
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.38, 0);
  ctx.quadraticCurveTo(-len * 0.62, -h * 0.75 + sway, -len * 0.66, -h * 0.95 + sway);
  ctx.quadraticCurveTo(-len * 0.52, sway * 0.4, -len * 0.66, h * 0.95 + sway);
  ctx.quadraticCurveTo(-len * 0.62, h * 0.75 + sway, -len * 0.38, 0);
  ctx.fill();

  // body
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, species.body);
  grad.addColorStop(1, species.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.quadraticCurveTo(len * 0.28, -h * 0.62, -len * 0.08, -h * 0.5);
  ctx.quadraticCurveTo(-len * 0.4, -h * 0.34, -len * 0.44, 0);
  ctx.quadraticCurveTo(-len * 0.4, h * 0.34, -len * 0.08, h * 0.5);
  ctx.quadraticCurveTo(len * 0.28, h * 0.62, len * 0.5, 0);
  ctx.fill();

  // pattern, clipped to the body
  ctx.save();
  ctx.clip();
  ctx.fillStyle = species.fin;
  ctx.globalAlpha = alpha * 0.55;
  if (species.pattern === 'stripes') {
    for (let i = 0; i < 4; i++) {
      const bx = len * (0.22 - i * 0.17);
      ctx.beginPath();
      ctx.moveTo(bx, -h * 0.6); ctx.lineTo(bx - len * 0.07, h * 0.6);
      ctx.lineTo(bx - len * 0.15, h * 0.6); ctx.lineTo(bx - len * 0.08, -h * 0.6);
      ctx.fill();
    }
  } else if (species.pattern === 'spots') {
    const dots = [[0.2, -0.18], [0.02, 0.12], [-0.16, -0.1], [0.3, 0.16], [-0.3, 0.14], [0.1, -0.3]];
    for (const [dx, dy] of dots) {
      ctx.beginPath(); ctx.arc(len * dx, h * dy, len * 0.045, 0, Math.PI * 2); ctx.fill();
    }
  } else if (species.pattern === 'patches' || species.pattern === 'crown') {
    ctx.fillStyle = species.fin;
    for (const [dx, dy, r] of [[0.18, -0.15, 0.16], [-0.12, 0.12, 0.13], [-0.32, -0.12, 0.1]]) {
      ctx.beginPath(); ctx.ellipse(len * dx, h * dy, len * r, h * r * 1.5, 0.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (species.pattern === 'scales') {
    ctx.strokeStyle = species.fin; ctx.lineWidth = Math.max(1, len * 0.012);
    for (let row = -1; row <= 1; row++) for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(len * (0.3 - i * 0.13), h * row * 0.3, len * 0.07, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  } else if (species.pattern === 'ribbon') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = len * 0.03; ctx.globalAlpha = alpha * 0.7;
    ctx.beginPath();
    ctx.moveTo(len * 0.45, 0);
    ctx.quadraticCurveTo(0, -h * 0.3, -len * 0.45, sway * 0.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = alpha;

  // dorsal + pectoral fins
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -h * 0.48);
  ctx.quadraticCurveTo(-len * 0.05, -h * 0.95, -len * 0.26, -h * 0.42);
  ctx.quadraticCurveTo(-len * 0.05, -h * 0.34, len * 0.12, -h * 0.48);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(len * 0.08, h * 0.22, len * 0.11, h * 0.16, 0.7 + Math.sin(wiggle * 1.4) * 0.25, 0, Math.PI * 2);
  ctx.fill();

  if (species.pattern === 'whiskers') {
    ctx.strokeStyle = species.belly; ctx.lineWidth = Math.max(1.2, len * 0.014); ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.46, h * 0.08 * s);
      ctx.quadraticCurveTo(len * 0.66, h * 0.3 * s, len * 0.6, h * 0.62 * s);
      ctx.stroke();
    }
  }
  if (species.pattern === 'crown') {
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    const cx = len * 0.3, cy = -h * 0.52, w = len * 0.16;
    ctx.moveTo(cx - w / 2, cy); ctx.lineTo(cx - w / 2, cy - h * 0.22); ctx.lineTo(cx - w / 6, cy - h * 0.08);
    ctx.lineTo(cx, cy - h * 0.3); ctx.lineTo(cx + w / 6, cy - h * 0.08); ctx.lineTo(cx + w / 2, cy - h * 0.22);
    ctx.lineTo(cx + w / 2, cy); ctx.closePath(); ctx.fill();
  }

  // gill curve, eye, mouth
  ctx.strokeStyle = 'rgba(20,30,40,0.35)'; ctx.lineWidth = Math.max(1, len * 0.014);
  ctx.beginPath(); ctx.arc(len * 0.3, 0, h * 0.42, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(len * 0.36, -h * 0.14, len * 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16222e';
  ctx.beginPath(); ctx.arc(len * 0.375, -h * 0.14, len * 0.028, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.55)';
  ctx.beginPath(); ctx.arc(len * 0.47, h * 0.06, len * 0.045, 0.4, 2.2); ctx.stroke();
  ctx.restore();
}
