// Junkyard Rumble — an original top-down car-combat arena game.
// Plain JavaScript + canvas. No libraries, no assets, no build step.
(() => {
'use strict';

// ---------------------------------------------------------------- setup
const W = 960, H = 640, TOP = 52, PAD = 16;
const B = { x0: PAD, y0: TOP + 4, x1: W - PAD, y1: H - PAD }; // arena bounds
const STEP = 1 / 60;
const R = 14;                       // car collision radius
const ACC = 520, BRAKE = 700, REV = 320, MAXF = 270, MAXR = 150, TURN = 3.3;
const BSPD = 560, BDMG = 7, START_AMMO = 40, MAX_AMMO = 70, START_MINES = 2, MAX_MINES = 5;
const ROUND_TIME = 75;

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
let view = 1, cssScale = 1;
function resize() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  const d = Math.min(window.devicePixelRatio || 1, 2);
  cssScale = s;
  cv.width = Math.round(W * s * d); cv.height = Math.round(H * s * d);
  cv.style.width = Math.round(W * s) + 'px'; cv.style.height = Math.round(H * s) + 'px';
  view = s * d;
}
addEventListener('resize', resize); resize();

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function seeded(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ---------------------------------------------------------------- players
const PLAYERS = [
  { name: 'Rustbucket', color: '#e8553f', dark: '#8a2a1c', hint: 'WASD drive · F fire · G mine',
    keys: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire: ['KeyF'], mine: ['KeyG'] } },
  { name: 'Bluebolt', color: '#3f8ee8', dark: '#1c4a8a', hint: 'Arrows drive · . fire · / mine',
    keys: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], fire: ['Period'], mine: ['Slash'] } },
  { name: 'Mustard', color: '#f0c23a', dark: '#8a6a14', hint: 'IJKL drive · U fire · O mine',
    keys: { up: ['KeyI'], down: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], fire: ['KeyU'], mine: ['KeyO'] } },
  { name: 'Pickle', color: '#4cc36b', dark: '#1f6b35', hint: 'Numpad 8 4 5 6 · 0 fire · Enter mine',
    keys: { up: ['Numpad8'], down: ['Numpad5', 'Numpad2'], left: ['Numpad4'], right: ['Numpad6'], fire: ['Numpad0'], mine: ['NumpadEnter', 'NumpadDecimal'] } },
];
const GAME_KEYS = new Set();
PLAYERS.forEach(p => Object.values(p.keys).forEach(a => a.forEach(k => GAME_KEYS.add(k))));
['Space', 'Enter', 'Escape'].forEach(k => GAME_KEYS.add(k));

const slots = ['human', 'human', 'bot', 'bot'];
const MODES = ['human', 'bot', 'off'];
const ROUND_OPTS = [1, 3, 5];
let roundsToWin = 3;

// ---------------------------------------------------------------- arenas (original layouts)
const SPAWNS = [[80, 106, 0.6], [W - 80, 106, Math.PI - 0.6], [80, H - 46, -0.6], [W - 80, H - 46, Math.PI + 0.6]];
const ARENAS = [
  { name: 'The Scrapyard', ground: '#3b3326', speck: ['#4a4030', '#2f281d', '#544733'],
    obs: [['crate', 230, 170, 56, 56], ['crate', 286, 170, 56, 56], ['crate', 674, 414, 56, 56], ['crate', 618, 414, 56, 56],
          ['tires', 440, 300, 80, 80], ['drums', 660, 170, 40, 40], ['drums', 260, 430, 40, 40],
          ['wall', 130, 330, 110, 22], ['wall', 720, 330, 110, 22]],
    oil: [[480, 170, 34], [480, 530, 34]] },
  { name: 'Tire Ring', ground: '#2f3a2b', speck: ['#3a4734', '#262f22', '#44533d'],
    obs: [['tires', 380, 250, 40, 40], ['tires', 540, 250, 40, 40], ['tires', 380, 390, 40, 40], ['tires', 540, 390, 40, 40],
          ['wall', 200, 329, 150, 22], ['wall', 610, 329, 150, 22], ['wall', 469, 100, 22, 120], ['wall', 469, 460, 22, 120],
          ['crate', 460, 320, 40, 40]],
    oil: [[290, 200, 30], [670, 480, 30], [670, 200, 24], [290, 480, 24]] },
  { name: 'Crusher Lanes', ground: '#34302e', speck: ['#403b38', '#2a2624', '#4a4441'],
    obs: [['wall', 140, 210, 300, 22], ['wall', 520, 210, 300, 22], ['wall', 140, 450, 300, 22], ['wall', 520, 450, 300, 22],
          ['crate', 455, 315, 50, 50], ['drums', 230, 320, 40, 40], ['drums', 690, 320, 40, 40]],
    oil: [[480, 140, 30], [480, 540, 30], [330, 341, 22], [630, 341, 22]] },
];

// ---------------------------------------------------------------- sound (WebAudio beeps)
const sfx = (() => {
  let ac = null, master = null, nb = null, muted = false, lastShot = 0;
  function init() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.3; master.connect(ac.destination); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
  }
  function tone(f, d, type, v, f2) {
    if (!ac || muted) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v || 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
  }
  function noise(d, v, lp) {
    if (!ac || muted) return;
    if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = nb; f.type = 'lowpass'; f.frequency.setValueAtTime(lp, t); f.frequency.exponentialRampToValueAtTime(60, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + d);
  }
  return {
    init, get muted() { return muted; }, toggle() { muted = !muted; },
    shoot() { if (!ac) return; const n = ac.currentTime; if (n - lastShot < 0.03) return; lastShot = n; tone(rand(620, 700), 0.06, 'square', 0.07, 300); },
    click() { tone(180, 0.04, 'square', 0.06); },
    hit() { tone(220, 0.07, 'sawtooth', 0.08, 110); },
    bump() { noise(0.12, 0.25, 900); },
    drop() { tone(300, 0.1, 'triangle', 0.15, 160); },
    boom() { noise(0.6, 0.7, 1800); tone(90, 0.5, 'sine', 0.3, 35); },
    pickup() { tone(520, 0.07, 'square', 0.1); setTimeout(() => tone(780, 0.1, 'square', 0.1), 70); },
    beep(f) { tone(f || 440, 0.15, 'square', 0.12); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'square', 0.12), i * 120)); },
  };
})();

// ---------------------------------------------------------------- input
const keys = new Set();
let isTouch = false;
addEventListener('keydown', e => {
  sfx.init();
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  keys.add(e.code);
  if (!e.repeat) onKey(e.code);
});
addEventListener('keyup', e => { keys.delete(e.code); });
addEventListener('blur', () => keys.clear());

function toLogical(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  return { x: (clientX - r.left) / r.width * W, y: (clientY - r.top) / r.height * H };
}
let uiButtons = [];
cv.addEventListener('pointerdown', e => {
  sfx.init();
  if (e.pointerType === 'touch') isTouch = true;
  const p = toLogical(e.clientX, e.clientY);
  for (const b of uiButtons) if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.act(); e.preventDefault(); return; }
  if (state === 'roundEnd' && endWait > 1) nextRound();
});

// on-screen pad for player 1 (touch screens)
const pad = { joy: null, bx: 0, by: 0, jx: 0, jy: 0, fire: null, mine: null };
const FIRE_BTN = { x: W - 84, y: H - 96, r: 44 }, MINE_BTN = { x: W - 190, y: H - 62, r: 34 };
const PAUSE_BTN = { x: W / 2 - 22, y: 4, w: 44, h: 22 };
function inPause(p) { return p.x >= PAUSE_BTN.x && p.x <= PAUSE_BTN.x + PAUSE_BTN.w && p.y >= PAUSE_BTN.y && p.y <= PAUSE_BTN.y + PAUSE_BTN.h; }
cv.addEventListener('touchstart', e => {
  isTouch = true;
  if (state !== 'play' || paused) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    const p = toLogical(t.clientX, t.clientY);
    if (inPause(p)) continue;
    if (p.x < W / 2) { pad.joy = t.identifier; pad.bx = p.x; pad.by = p.y; pad.jx = 0; pad.jy = 0; }
    else if (Math.hypot(p.x - MINE_BTN.x, p.y - MINE_BTN.y) < Math.hypot(p.x - FIRE_BTN.x, p.y - FIRE_BTN.y)) pad.mine = t.identifier;
    else pad.fire = t.identifier;
  }
}, { passive: false });
cv.addEventListener('touchmove', e => {
  if (state !== 'play') return;
  e.preventDefault();
  for (const t of e.changedTouches) if (t.identifier === pad.joy) {
    const p = toLogical(t.clientX, t.clientY);
    let dx = p.x - pad.bx, dy = p.y - pad.by; const m = Math.hypot(dx, dy);
    if (m > 60) { dx *= 60 / m; dy *= 60 / m; }
    pad.jx = dx / 60; pad.jy = dy / 60;
  }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === pad.joy) { pad.joy = null; pad.jx = pad.jy = 0; }
    if (t.identifier === pad.fire) pad.fire = null;
    if (t.identifier === pad.mine) pad.mine = null;
  }
}
cv.addEventListener('touchend', touchEnd); cv.addEventListener('touchcancel', touchEnd);

function humanInput(c) {
  const k = c.p.keys, on = a => a.some(code => keys.has(code));
  const inp = { up: on(k.up), down: on(k.down), left: on(k.left), right: on(k.right), fire: on(k.fire), mine: on(k.mine) };
  if (c.i === 0 && isTouch) {
    if (pad.fire !== null) inp.fire = true;
    if (pad.mine !== null) inp.mine = true;
    const m = Math.hypot(pad.jx, pad.jy);
    if (pad.joy !== null && m > 0.3) {     // point the stick where you want to go
      const want = Math.atan2(pad.jy, pad.jx), d = angDiff(want, c.a);
      if (Math.abs(d) < 2.3) { inp.up = true; if (d > 0.12) inp.right = true; else if (d < -0.12) inp.left = true; }
      else { inp.down = true; const back = angDiff(want, c.a + Math.PI); if (back > 0.12) inp.left = true; else if (back < -0.12) inp.right = true; }
    }
  }
  return inp;
}

// ---------------------------------------------------------------- game state
let state = 'menu', paused = false;
let arena = ARENAS[0], obs = [], oil = [], ground = null;
let cars = [], bullets = [], mines = [], pickups = [], parts = [], texts = [];
let wins = [0, 0, 0, 0], kills = [0, 0, 0, 0];
let round = 0, roundTime = 0, introT = 0, endT = 0, endWait = 0, pickupT = 0, shake = 0;
let roundWinner = null, matchWinner = null, storm = false;

function buildGround(a, seed) {
  const g = document.createElement('canvas'); g.width = W * 2; g.height = H * 2;
  const c = g.getContext('2d'); c.scale(2, 2);
  const rnd = seeded(seed);
  c.fillStyle = '#15120e'; c.fillRect(0, 0, W, H);
  c.fillStyle = a.ground; c.fillRect(B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0);
  for (let i = 0; i < 1400; i++) { c.fillStyle = a.speck[(rnd() * 3) | 0]; const s = 1 + rnd() * 3; c.fillRect(B.x0 + rnd() * (B.x1 - B.x0), B.y0 + rnd() * (B.y1 - B.y0), s, s); }
  for (let i = 0; i < 18; i++) { // scattered bolts and scraps
    c.fillStyle = 'rgba(160,150,130,' + (0.15 + rnd() * 0.2) + ')';
    c.save(); c.translate(B.x0 + rnd() * (B.x1 - B.x0), B.y0 + rnd() * (B.y1 - B.y0)); c.rotate(rnd() * TAU); c.fillRect(-4, -1, 8, 2); c.restore();
  }
  // fence around the arena
  c.strokeStyle = '#6b6258'; c.lineWidth = 4; c.strokeRect(B.x0 - 2, B.y0 - 2, B.x1 - B.x0 + 4, B.y1 - B.y0 + 4);
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1;
  for (let x = B.x0; x < B.x1; x += 12) { c.beginPath(); c.moveTo(x, B.y0 - 4); c.lineTo(x + 6, B.y0); c.stroke(); c.beginPath(); c.moveTo(x, B.y1); c.lineTo(x + 6, B.y1 + 4); c.stroke(); }
  return { canvas: g, ctx: c };
}

function makeCar(i) {
  const s = SPAWNS[i];
  return { i, p: PLAYERS[i], human: slots[i] === 'human', x: s[0], y: s[1], a: s[2], vx: 0, vy: 0, hp: 100,
    ammo: START_AMMO, mines: START_MINES, cd: 0, mcd: 0, alive: true, flash: 0, hitT: 0, lastHit: -1, smokeT: 0,
    ai: { t: 0, target: null, goal: null, jit: rand(-0.07, 0.07), stuck: 0, rev: 0, revDir: 1, react: 0 } };
}

function startMatch() { wins = [0, 0, 0, 0]; kills = [0, 0, 0, 0]; round = 0; matchWinner = null; startRound(); }
function startRound() {
  arena = ARENAS[round % ARENAS.length];
  obs = arena.obs.map(o => ({ kind: o[0], x: o[1], y: o[2], w: o[3], h: o[4] }));
  oil = arena.oil.map(o => ({ x: o[0], y: o[1], r: o[2] }));
  ground = buildGround(arena, 1234 + round);
  cars = []; for (let i = 0; i < 4; i++) if (slots[i] !== 'off') cars.push(makeCar(i));
  bullets = []; mines = []; pickups = []; parts = []; texts = [];
  roundTime = 0; introT = 1.6; endT = 0; endWait = 0; pickupT = 2.5; storm = false; roundWinner = null; paused = false;
  state = 'play'; sfx.beep(440);
}
function nextRound() { if (state !== 'roundEnd') return; round++; startRound(); }
function toMenu() { state = 'menu'; paused = false; }

function onKey(code) {
  if (state === 'menu') {
    const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
    if (n >= 0) cycleSlot(n);
    else if (code === 'KeyR') cycleRounds();
    else if (code === 'Enter' || code === 'Space') tryStart();
    else if (code === 'KeyM') sfx.toggle();
  } else if (state === 'play') {
    if (code === 'Escape' || code === 'KeyP') paused = !paused;
    else if (paused && code === 'KeyQ') toMenu();
    else if (paused && code === 'Enter') paused = false;
    else if (code === 'KeyM') sfx.toggle();
  } else if (state === 'roundEnd') {
    if ((code === 'Enter' || code === 'Space') && endWait > 1) nextRound();
    else if (code === 'Escape') toMenu();
  } else if (state === 'matchEnd') {
    if ((code === 'Enter' || code === 'Space') && endWait > 1) startMatch();
    else if (code === 'Escape') toMenu();
  }
}
function cycleSlot(n) { slots[n] = MODES[(MODES.indexOf(slots[n]) + 1) % MODES.length]; sfx.beep(520); }
function cycleRounds() { roundsToWin = ROUND_OPTS[(ROUND_OPTS.indexOf(roundsToWin) + 1) % ROUND_OPTS.length]; sfx.beep(600); }
function activeCount() { return slots.filter(s => s !== 'off').length; }
function tryStart() { if (activeCount() >= 2) startMatch(); else sfx.click(); }

// ---------------------------------------------------------------- world queries
function solidAt(x, y, pad) {
  if (x < B.x0 + pad || x > B.x1 - pad || y < B.y0 + pad || y > B.y1 - pad) return true;
  for (const o of obs) if (x > o.x - pad && x < o.x + o.w + pad && y > o.y - pad && y < o.y + o.h + pad) return true;
  return false;
}
function inOil(x, y) { for (const o of oil) if (Math.hypot(x - o.x, y - o.y) < o.r) return true; return false; }
function los(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 12);
  for (let i = 1; i < n; i++) { const t = i / n; if (solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0)) return false; }
  return true;
}
function rayBlocked(c, a, len) {
  const fx = Math.cos(a), fy = Math.sin(a);
  for (let s = 16; s <= len; s += 10) {
    const px = c.x + fx * s, py = c.y + fy * s;
    if (solidAt(px, py, 8)) return true;
    for (const m of mines) if (m.arm <= 0 && Math.hypot(px - m.x, py - m.y) < 18) return true;
  }
  return false;
}

// ---------------------------------------------------------------- AI
function aiInput(c, dt) {
  const inp = { up: false, down: false, left: false, right: false, fire: false, mine: false };
  const ai = c.ai;
  ai.t -= dt;
  if (ai.t <= 0 || !ai.target || !ai.target.alive || (ai.goal && !pickups.includes(ai.goal))) {
    ai.t = 0.5 + Math.random() * 0.4;
    let best = 1e9; ai.target = null;
    for (const o of cars) { if (o === c || !o.alive) continue; const d = dist(o, c) * (o.human ? 0.85 : 1); if (d < best) { best = d; ai.target = o; } }
    const need = c.hp < 45 ? 'repair' : c.ammo < 6 ? 'ammo' : c.mines < 1 ? 'mines' : null;
    ai.goal = null;
    if (need) { let bd = 1e9; for (const p of pickups) if (p.type === need) { const d = dist(p, c); if (d < bd) { bd = d; ai.goal = p; } } }
    else { for (const p of pickups) if (dist(p, c) < 140) ai.goal = p; }
  }
  const tg = ai.target;
  let gx = W / 2, gy = (B.y0 + B.y1) / 2;
  if (ai.goal) { gx = ai.goal.x; gy = ai.goal.y; }
  else if (tg) { const lead = dist(tg, c) / BSPD * 0.8; gx = tg.x + tg.vx * lead; gy = tg.y + tg.vy * lead; }
  let diff = angDiff(Math.atan2(gy - c.y, gx - c.x), c.a);
  const sp = Math.hypot(c.vx, c.vy), look = 55 + sp * 0.25;
  const fC = rayBlocked(c, c.a, look), fL = rayBlocked(c, c.a - 0.55, look * 0.8), fR = rayBlocked(c, c.a + 0.55, look * 0.8);
  if (fL && !fR) diff = 0.8; else if (fR && !fL) diff = -0.8;
  else if (fC) diff = rayBlocked(c, c.a - 1.2, look) ? 1 : -1;
  if (ai.rev > 0) {
    ai.rev -= dt; inp.down = true; if (ai.revDir > 0) inp.right = true; else inp.left = true;
  } else {
    inp.up = true;
    if (diff > 0.1) inp.right = true; else if (diff < -0.1) inp.left = true;
    if (sp < 25) ai.stuck += dt; else ai.stuck = Math.max(0, ai.stuck - dt * 2);
    if (ai.stuck > 0.7) { ai.stuck = 0; ai.rev = 0.5 + Math.random() * 0.4; ai.revDir = Math.random() < 0.5 ? 1 : -1; }
  }
  if (tg && introT <= 0) {
    const dx = tg.x - c.x, dy = tg.y - c.y, d = Math.hypot(dx, dy), lead = d / BSPD * 0.8;
    const aim = Math.abs(angDiff(Math.atan2(tg.y + tg.vy * lead - c.y, tg.x + tg.vx * lead - c.x), c.a) + ai.jit);
    if (d < 460 && aim < 0.15 && los(c.x, c.y, tg.x, tg.y)) { ai.react += dt; if (ai.react > 0.18) inp.fire = true; } else ai.react = 0;
    const back = Math.abs(angDiff(Math.atan2(dy, dx), c.a + Math.PI));
    if (c.mines > 0 && d < 170 && back < 0.6 && Math.random() < dt * 2.5) inp.mine = true;
  }
  return inp;
}

// ---------------------------------------------------------------- simulation
function damage(c, amt, by) {
  if (!c.alive) return;
  c.hp -= amt; c.hitT = 0.1;
  if (by !== null && by !== undefined && by !== c.i) c.lastHit = by;
  if (c.hp <= 0) {
    c.hp = 0; c.alive = false; c.vx *= 0.3; c.vy *= 0.3;
    if (c.lastHit >= 0) { kills[c.lastHit]++; addText(c.x, c.y - 30, PLAYERS[c.lastHit].name + ' scrapped ' + c.p.name, '#fff'); }
    else addText(c.x, c.y - 30, c.p.name + ' is scrap!', '#fff');
    burst(c.x, c.y, 40, ['#ffd34d', '#ff8a2a', '#e8553f', '#555'], 260, 1.1, 4);
    burst(c.x, c.y, 12, [c.p.color, c.p.dark, '#222'], 200, 1.6, 6);
    shake = 12; sfx.boom();
  }
}
function burst(x, y, n, colors, spd, life, size) {
  for (let i = 0; i < n && parts.length < 600; i++) {
    const a = Math.random() * TAU, s = Math.random() * spd;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.4 + Math.random() * 0.6), max: life, c: colors[(Math.random() * colors.length) | 0], s: size * (0.5 + Math.random()) });
  }
}
function smoke(x, y, dark) { if (parts.length < 600) parts.push({ x, y, vx: rand(-15, 15), vy: rand(-30, -10), life: 1, max: 1, c: dark ? '#222' : '#777', s: rand(4, 8), smoke: true }); }
function addText(x, y, t, c) { texts.push({ x, y, t, c, life: 1.6 }); }

function explode(x, y, owner) {
  burst(x, y, 30, ['#ffd34d', '#ff8a2a', '#fff', '#666'], 240, 0.8, 4);
  shake = Math.max(shake, 8); sfx.boom();
  for (const c of cars) {
    if (!c.alive) continue;
    const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy) || 1;
    if (d < 78) { const f = 1 - d / 78; damage(c, 12 + 30 * f, owner); c.vx += dx / d * 300 * f; c.vy += dy / d * 300 * f; }
  }
  for (const m of mines) if (!m.dead && Math.hypot(m.x - x, m.y - y) < 60) { m.dead = true; m.chain = 0.08; }
}

function resolveRect(c, o) {
  const nx = clamp(c.x, o.x, o.x + o.w), ny = clamp(c.y, o.y, o.y + o.h);
  let dx = c.x - nx, dy = c.y - ny, d = Math.hypot(dx, dy);
  if (d >= R) return;
  if (d < 0.001) { // centre inside the box: push out the shortest way
    const l = c.x - o.x, r2 = o.x + o.w - c.x, t = c.y - o.y, b = o.y + o.h - c.y, m = Math.min(l, r2, t, b);
    dx = m === l ? -1 : m === r2 ? 1 : 0; dy = m === t ? -1 : m === b ? 1 : 0; d = 0;
    c.x += dx * (m + R); c.y += dy * (m + R);
  } else { dx /= d; dy /= d; c.x += dx * (R - d); c.y += dy * (R - d); }
  impact(c, dx, dy);
}
function impact(c, nx, ny) {
  const vn = c.vx * nx + c.vy * ny;
  if (vn < 0) {
    c.vx -= 1.45 * vn * nx; c.vy -= 1.45 * vn * ny;
    if (-vn > 170) { damage(c, (-vn - 170) * 0.04, null); sfx.bump(); burst(c.x - nx * R, c.y - ny * R, 5, ['#ccc', '#ffd34d'], 120, 0.3, 2); }
  }
}

function updateCar(c, inp, dt) {
  c.flash = Math.max(0, c.flash - dt); c.hitT = Math.max(0, c.hitT - dt);
  c.cd -= dt; c.mcd -= dt;
  if (!c.alive) { c.vx *= 1 - 3 * dt; c.vy *= 1 - 3 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.smokeT -= dt; if (c.smokeT <= 0) { c.smokeT = 0.15; smoke(c.x, c.y, true); } return; }
  const fx = Math.cos(c.a), fy = Math.sin(c.a);
  let fwd = c.vx * fx + c.vy * fy, lat = -c.vx * fy + c.vy * fx;
  const oily = inOil(c.x, c.y);
  const thr = (inp.up ? 1 : 0) - (inp.down ? 1 : 0);
  if (thr > 0) fwd += (fwd < 0 ? BRAKE : ACC) * dt;
  else if (thr < 0) fwd -= (fwd > 0 ? BRAKE : REV) * dt;
  fwd *= 1 - (thr ? 0.5 : 1.8) * dt;
  fwd = clamp(fwd, -MAXR, MAXF);
  lat *= Math.max(0, 1 - (oily ? 0.9 : 8) * dt);
  const steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const k = clamp(Math.abs(fwd) / 100, 0, 1), dir = fwd < -5 ? -1 : 1;
  c.a += steer * TURN * (0.35 + 0.65 * k) * dir * (oily ? 1.3 : 1) * dt;
  c.vx = fx * fwd - fy * lat; c.vy = fy * fwd + fx * lat;
  c.x += c.vx * dt; c.y += c.vy * dt;
  // skid marks on the ground
  if (Math.abs(lat) > 70 && ground) {
    const g = ground.ctx; g.fillStyle = 'rgba(15,12,9,.25)';
    const bx = c.x - fx * 10, by = c.y - fy * 10;
    g.fillRect(bx - fy * 9 - 1.5, by + fx * 9 - 1.5, 3, 3); g.fillRect(bx + fy * 9 - 1.5, by - fx * 9 - 1.5, 3, 3);
  }
  // walls and boxes
  for (const o of obs) resolveRect(c, o);
  if (c.x < B.x0 + R) { c.x = B.x0 + R; impact(c, 1, 0); }
  if (c.x > B.x1 - R) { c.x = B.x1 - R; impact(c, -1, 0); }
  if (c.y < B.y0 + R) { c.y = B.y0 + R; impact(c, 0, 1); }
  if (c.y > B.y1 - R) { c.y = B.y1 - R; impact(c, 0, -1); }
  // weapons
  if (inp.fire && c.cd <= 0) {
    if (c.ammo > 0) {
      c.ammo--; c.cd = 0.17; c.flash = 0.05;
      const sx = fx * 0.035, sy = fy * 0.035, spr = rand(-0.03, 0.03);
      const bx = Math.cos(c.a + spr), by = Math.sin(c.a + spr);
      bullets.push({ x: c.x + fx * 22, y: c.y + fy * 22, vx: bx * BSPD + c.vx * 0.5 + sx, vy: by * BSPD + c.vy * 0.5 + sy, life: 0.9, o: c.i });
      sfx.shoot();
    } else { c.cd = 0.4; sfx.click(); if (c.human) addText(c.x, c.y - 30, 'out of ammo', '#ccc'); }
  }
  if (inp.mine && c.mcd <= 0 && c.mines > 0) {
    c.mines--; c.mcd = 0.6;
    mines.push({ x: c.x - fx * 26, y: c.y - fy * 26, arm: 0.7, o: c.i, t: 0 });
    sfx.drop();
  }
  if (c.hp < 35) { c.smokeT -= dt; if (c.smokeT <= 0) { c.smokeT = c.hp < 15 ? 0.06 : 0.14; smoke(c.x - fx * 12, c.y - fy * 12, c.hp < 15); } }
}

function carCollisions() {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= R * 2 || d < 0.001) continue;
    const nx = dx / d, ny = dy / d, push = (R * 2 - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    const aIn = a.vx * nx + a.vy * ny, bIn = -(b.vx * nx + b.vy * ny);
    const rel = aIn + bIn;
    if (rel > 0) {
      const imp = rel * 0.9;
      a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
      if (rel > 110) {
        if (a.alive && b.alive) {
          damage(b, Math.max(0, aIn - 40) * 0.09, a.i);
          damage(a, Math.max(0, bIn - 40) * 0.09, b.i);
        }
        sfx.bump(); burst((a.x + b.x) / 2, (a.y + b.y) / 2, 8, ['#ccc', '#ffd34d', '#888'], 160, 0.4, 2);
      }
    }
  }
}

function spawnPickup() {
  const types = ['repair', 'ammo', 'mines', 'repair', 'ammo'];
  for (let tries = 0; tries < 40; tries++) {
    const x = rand(B.x0 + 30, B.x1 - 30), y = rand(B.y0 + 30, B.y1 - 30);
    if (solidAt(x, y, 18) || inOil(x, y)) continue;
    if (cars.some(c => Math.hypot(c.x - x, c.y - y) < 70)) continue;
    if (pickups.some(p => Math.hypot(p.x - x, p.y - y) < 60)) continue;
    pickups.push({ x, y, type: types[(Math.random() * types.length) | 0], life: 16, t: Math.random() * 6 });
    return;
  }
}

function update(dt) {
  // particles and floating text run in every state, for flavour
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; const f = p.smoke ? 0.6 : 3; p.vx *= 1 - f * dt; p.vy *= 1 - f * dt; p.life -= dt; if (p.smoke) p.s += 8 * dt; }
  parts = parts.filter(p => p.life > 0);
  for (const t of texts) { t.y -= 20 * dt; t.life -= dt; }
  texts = texts.filter(t => t.life > 0);
  shake = Math.max(0, shake - 30 * dt);

  if (state === 'roundEnd' || state === 'matchEnd') { endWait += dt; if (state === 'roundEnd' && endWait > 4.5) nextRound(); return; }
  if (state !== 'play' || paused) return;

  roundTime += dt;
  if (introT > 0) { const before = introT; introT -= dt; if (before > 0.4 && introT <= 0.4) sfx.beep(880); }
  const frozen = introT > 0.4;
  if (!storm && roundTime > ROUND_TIME + 1.6) { storm = true; addText(W / 2, H / 2, 'SCRAP STORM!', '#ffd34d'); sfx.beep(220); }

  for (const c of cars) {
    const inp = !c.alive || frozen ? {} : c.human ? humanInput(c) : aiInput(c, dt);
    updateCar(c, inp, dt);
    if (storm && c.alive) damage(c, 3 * dt, null);
  }
  carCollisions();

  // bullets
  for (const b of bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (solidAt(b.x, b.y, 0)) { b.life = 0; burst(b.x, b.y, 4, ['#ffd34d', '#ccc'], 90, 0.25, 2); continue; }
    for (const m of mines) if (!m.dead && Math.hypot(b.x - m.x, b.y - m.y) < 9) { b.life = 0; m.dead = true; m.chain = 0; m.by = b.o; }
    if (b.life <= 0) continue;
    for (const c of cars) {
      if (!c.alive || c.i === b.o) continue;
      if (Math.hypot(b.x - c.x, b.y - c.y) < R + 2) {
        b.life = 0; damage(c, BDMG, b.o); sfx.hit();
        c.vx += b.vx * 0.04; c.vy += b.vy * 0.04;
        burst(b.x, b.y, 5, ['#fff', '#ffd34d', c.p.color], 120, 0.3, 2);
        break;
      }
    }
  }
  bullets = bullets.filter(b => b.life > 0);

  // mines
  for (const m of mines) {
    m.t += dt; m.arm -= dt;
    if (m.dead) { m.chain = (m.chain || 0) - dt; if (m.chain <= 0 && !m.gone) { m.gone = true; explode(m.x, m.y, m.by !== undefined ? m.by : m.o); } continue; }
    if (m.arm <= 0) for (const c of cars) if (c.alive && Math.hypot(c.x - m.x, c.y - m.y) < R + 8) { m.dead = true; m.chain = 0; m.by = m.o; break; }
  }
  mines = mines.filter(m => !m.gone);

  // pickups
  pickupT -= dt;
  if (pickupT <= 0) { pickupT = rand(4.5, 7); if (pickups.length < 4) spawnPickup(); }
  for (const p of pickups) {
    p.t += dt; p.life -= dt;
    for (const c of cars) {
      if (!c.alive || Math.hypot(c.x - p.x, c.y - p.y) > R + 12) continue;
      if (p.type === 'repair') { c.hp = Math.min(100, c.hp + 35); addText(p.x, p.y - 16, '+35 repair', '#7dffa0'); }
      else if (p.type === 'ammo') { c.ammo = Math.min(MAX_AMMO, c.ammo + 25); addText(p.x, p.y - 16, '+25 ammo', '#ffe27a'); }
      else { c.mines = Math.min(MAX_MINES, c.mines + 2); addText(p.x, p.y - 16, '+2 mines', '#ff8f7a'); }
      p.life = 0; sfx.pickup(); break;
    }
  }
  pickups = pickups.filter(p => p.life > 0);

  // round end
  const alive = cars.filter(c => c.alive);
  if (alive.length <= 1) {
    endT += dt;
    if (endT > 1.6) {
      roundWinner = alive[0] || null;
      if (roundWinner) wins[roundWinner.i]++;
      endWait = 0;
      if (roundWinner && wins[roundWinner.i] >= roundsToWin) { matchWinner = roundWinner; state = 'matchEnd'; sfx.win(); }
      else { state = 'roundEnd'; sfx.beep(660); }
    }
  }
}

// ---------------------------------------------------------------- drawing
function drawObstacle(o) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(o.x + 4, o.y + 5, o.w, o.h);
  if (o.kind === 'crate') {
    const n = Math.max(1, Math.round(o.w / 28)), m = Math.max(1, Math.round(o.h / 28)), cw = o.w / n, ch = o.h / m;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = o.x + i * cw, y = o.y + j * ch;
      ctx.fillStyle = (i + j) % 2 ? '#8f5f2e' : '#9b6a35'; ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = '#5a3a18'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
      ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + cw - 3, y + ch - 3); ctx.moveTo(x + cw - 3, y + 3); ctx.lineTo(x + 3, y + ch - 3); ctx.stroke();
    }
  } else if (o.kind === 'tires') {
    const n = Math.max(1, Math.round(o.w / 20)), m = Math.max(1, Math.round(o.h / 20)), cw = o.w / n, ch = o.h / m;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = o.x + cw * (i + 0.5), y = o.y + ch * (j + 0.5), r = Math.min(cw, ch) / 2;
      ctx.fillStyle = '#161616'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(x, y, r * 0.28, 0, TAU); ctx.fill();
    }
  } else if (o.kind === 'drums') {
    const n = Math.max(1, Math.round(o.w / 20)), m = Math.max(1, Math.round(o.h / 20)), cw = o.w / n, ch = o.h / m;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = o.x + cw * (i + 0.5), y = o.y + ch * (j + 0.5), r = Math.min(cw, ch) / 2 - 0.5;
      ctx.fillStyle = (i + j) % 2 ? '#c0562a' : '#2f6fa0'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r * 0.65, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.2, 0, TAU); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#7d7a74'; ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.save(); ctx.beginPath(); ctx.rect(o.x, o.y, o.w, o.h); ctx.clip();
    ctx.fillStyle = '#e0b52c';
    for (let s = -o.h; s < o.w + o.h; s += 18) { ctx.beginPath(); ctx.moveTo(o.x + s, o.y); ctx.lineTo(o.x + s + 9, o.y); ctx.lineTo(o.x + s + 9 - o.h, o.y + o.h); ctx.lineTo(o.x + s - o.h, o.y + o.h); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = '#3e3c39'; ctx.lineWidth = 2; ctx.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
  }
}

function drawCarShape(c, alive, hit) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(-15, -8, 34, 22, 5); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.fillRect(-13, -13, 9, 5); ctx.fillRect(6, -13, 9, 5); ctx.fillRect(-13, 8, 9, 5); ctx.fillRect(6, 8, 9, 5);
  ctx.fillStyle = !alive ? '#2b2724' : hit ? '#ffffff' : c.p.color; rr(-17, -10, 34, 20, 5); ctx.fill();
  ctx.fillStyle = alive ? c.p.dark : '#1a1714'; ctx.fillRect(-17, -2, 34, 4);
  ctx.fillStyle = alive ? c.p.dark : '#1f1c19'; rr(-9, -7, 11, 14, 2); ctx.fill();
  ctx.fillStyle = alive ? '#bfe3f0' : '#333'; ctx.fillRect(3, -7, 5, 14);
  ctx.fillStyle = '#8a8a8a'; ctx.fillRect(-20, -8, 3, 16);           // rear bumper
  ctx.fillStyle = '#4a4a4a'; ctx.fillRect(9, -2.5, 14, 5);           // roof cannon
  ctx.fillStyle = '#ffeb99'; ctx.fillRect(15, -9, 2, 3); ctx.fillRect(15, 6, 2, 3); // headlights
}
function drawCar(c) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
  drawCarShape(c, c.alive, c.hitT > 0);
  if (c.flash > 0) { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(26, 0, 6, 0, TAU); ctx.fill(); }
  ctx.restore();
  if (!c.alive) return;
  const w = 36, x = c.x - w / 2, y = c.y - 27;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
  ctx.fillStyle = c.hp > 50 ? '#5fd86f' : c.hp > 25 ? '#f0c23a' : '#e8553f'; ctx.fillRect(x, y, w * c.hp / 100, 4);
  ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = c.p.color;
  ctx.fillText(c.human ? 'P' + (c.i + 1) : 'CPU', c.x, y - 3);
}

function drawPickup(p) {
  if (p.life < 3 && Math.floor(p.life * 8) % 2) return;
  const y = p.y + Math.sin(p.t * 4) * 2;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 9, 11, 4, 0, 0, TAU); ctx.fill();
  if (p.type === 'repair') {
    ctx.fillStyle = '#2f9e4b'; rr(p.x - 11, y - 11, 22, 22, 5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 2.5, y - 7, 5, 14); ctx.fillRect(p.x - 7, y - 2.5, 14, 5);
  } else if (p.type === 'ammo') {
    ctx.fillStyle = '#c99a1c'; rr(p.x - 12, y - 9, 24, 18, 3); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; for (let i = 0; i < 3; i++) { ctx.fillRect(p.x - 8 + i * 6, y - 5, 3, 10); }
  } else {
    ctx.fillStyle = '#9c2a1c'; ctx.beginPath(); ctx.arc(p.x, y, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(p.x, y, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff6a4d'; ctx.beginPath(); ctx.arc(p.x, y, 2.5, 0, TAU); ctx.fill();
  }
}

function drawMine(m) {
  ctx.fillStyle = '#1d1d1d'; ctx.beginPath(); ctx.arc(m.x, m.y, 8, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, 8, 0, TAU); ctx.stroke();
  const blink = m.arm > 0 ? 0.25 : (Math.floor(m.t * 4) % 2 ? 1 : 0.3);
  ctx.globalAlpha = blink; ctx.fillStyle = PLAYERS[m.o].color; ctx.beginPath(); ctx.arc(m.x, m.y, 3, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
}

function drawWorld() {
  ctx.drawImage(ground.canvas, 0, 0, W, H);
  for (const o of oil) {
    ctx.fillStyle = 'rgba(8,8,14,.85)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.75, 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,200,.18)'; ctx.beginPath(); ctx.ellipse(o.x - o.r * 0.25, o.y - o.r * 0.2, o.r * 0.45, o.r * 0.2, 0.3, 0, TAU); ctx.fill();
  }
  for (const m of mines) drawMine(m);
  for (const p of pickups) drawPickup(p);
  for (const c of cars) if (!c.alive) drawCar(c);
  for (const o of obs) drawObstacle(o);
  for (const c of cars) if (c.alive) drawCar(c);
  ctx.lineCap = 'round';
  for (const b of bullets) {
    ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1) * (p.smoke ? 0.5 : 1);
    ctx.fillStyle = p.c;
    if (p.smoke) { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill(); }
    else ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const t of texts) {
    ctx.globalAlpha = clamp(t.life, 0, 1); ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#000'; ctx.fillText(t.t, t.x + 1, t.y + 1); ctx.fillStyle = t.c; ctx.fillText(t.t, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

const PANEL_X = [8, 219, 536, 747];
function drawHUD() {
  ctx.fillStyle = '#100d0a'; ctx.fillRect(0, 0, W, TOP);
  for (let i = 0; i < 4; i++) {
    const x = PANEL_X[i], y = 5, w = 205, h = 42;
    const c = cars.find(k => k.i === i);
    ctx.fillStyle = '#211c17'; rr(x, y, w, h, 6); ctx.fill();
    ctx.fillStyle = PLAYERS[i].color; ctx.fillRect(x, y + 4, 4, h - 8);
    ctx.textAlign = 'left'; ctx.font = 'bold 13px sans-serif';
    if (!c) { ctx.fillStyle = '#5a524a'; ctx.fillText(PLAYERS[i].name + ' · empty', x + 12, y + 26); continue; }
    ctx.fillStyle = c.alive ? '#f3ece2' : '#7a7068';
    ctx.fillText(PLAYERS[i].name, x + 12, y + 16);
    const nameW = ctx.measureText(PLAYERS[i].name).width;
    ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = PLAYERS[i].color;
    ctx.fillText(c.human ? 'P' + (i + 1) : 'CPU', x + 12 + nameW + 6, y + 16);
    for (let s = 0; s < roundsToWin; s++) {            // round wins as pips
      ctx.fillStyle = s < wins[i] ? '#ffd34d' : '#3b342d';
      ctx.beginPath(); ctx.arc(x + w - 12 - s * 13, y + 12, 4.5, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#000'; ctx.fillRect(x + 12, y + 24, 104, 9);
    ctx.fillStyle = c.hp > 50 ? '#5fd86f' : c.hp > 25 ? '#f0c23a' : '#e8553f';
    ctx.fillRect(x + 13, y + 25, 102 * c.hp / 100, 7);
    if (!c.alive) { ctx.fillStyle = '#e8553f'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('SCRAPPED', x + 36, y + 32); }
    ctx.font = '11px sans-serif'; ctx.fillStyle = c.ammo ? '#ffe27a' : '#e8553f';
    ctx.fillText('ammo ' + c.ammo, x + 126, y + 28);
    ctx.fillStyle = '#ff8f7a'; ctx.fillText('mines ' + c.mines, x + 126, y + 39);
  }
  // centre block: round and clock, doubles as the pause button
  ctx.textAlign = 'center';
  const left = Math.max(0, ROUND_TIME - Math.max(0, roundTime - 1.6));
  ctx.fillStyle = '#211c17'; rr(430, 5, 100, 42, 6); ctx.fill();
  ctx.fillStyle = '#a99d90'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('ROUND ' + (round + 1), W / 2, 18);
  ctx.font = 'bold 18px sans-serif'; ctx.fillStyle = storm ? '#ffd34d' : left < 10 ? '#e8553f' : '#f3ece2';
  ctx.fillText(storm ? 'STORM' : Math.ceil(left) + 's', W / 2, 39);
  if (isTouch) { ctx.fillStyle = '#a99d90'; ctx.fillRect(W / 2 + 34, 10, 3, 9); ctx.fillRect(W / 2 + 40, 10, 3, 9); }
}

function drawTouchPad() {
  if (!isTouch || state !== 'play') return;
  const p1 = cars.find(c => c.i === 0 && c.human);
  if (!p1) return;
  ctx.globalAlpha = 0.35;
  const bx = pad.joy !== null ? pad.bx : 110, by = pad.joy !== null ? pad.by : H - 100;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 60, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.6; ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(bx + pad.jx * 60, by + pad.jy * 60, 26, 0, TAU); ctx.fill();
  for (const [btn, label, on] of [[FIRE_BTN, 'FIRE', pad.fire !== null], [MINE_BTN, 'MINE', pad.mine !== null]]) {
    ctx.globalAlpha = on ? 0.7 : 0.4; ctx.fillStyle = label === 'FIRE' ? '#e8553f' : '#f0c23a';
    ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, btn.x, btn.y + 5);
  }
  ctx.globalAlpha = 1;
}

function bigText(t, y, size, color) {
  ctx.textAlign = 'center'; ctx.font = '900 ' + size + 'px Impact, "Arial Black", sans-serif';
  ctx.fillStyle = '#000'; ctx.fillText(t, W / 2 + 3, y + 3); ctx.fillStyle = color; ctx.fillText(t, W / 2, y);
}
function button(x, y, w, h, label, act, primary) {
  ctx.fillStyle = primary ? '#e8553f' : '#3a322b'; rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = primary ? '#ffb19f' : '#6b6258'; ctx.lineWidth = 2; rr(x, y, w, h, 8); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  uiButtons.push({ x, y, w, h, act });
}

let menuGround = null, menuT = 0;
function drawMenu() {
  if (!menuGround) menuGround = buildGround(ARENAS[0], 99);
  ctx.drawImage(menuGround.canvas, 0, 0, W, H);
  ctx.fillStyle = 'rgba(16,13,10,.72)'; ctx.fillRect(0, 0, W, H);
  // a little parade of cars along the top
  menuT += STEP;
  for (let i = 0; i < 4; i++) {
    const x = ((menuT * 90 + i * 240) % (W + 80)) - 40;
    ctx.save(); ctx.translate(x, 150); ctx.scale(1.2, 1.2); drawCarShape({ p: PLAYERS[i] }, true, false); ctx.restore();
  }
  bigText('JUNKYARD RUMBLE', 100, 64, '#ffd34d');
  ctx.font = '15px sans-serif'; ctx.fillStyle = '#d8cfc4';
  ctx.fillText('Drive, shoot and drop mines. The last car running wins the round.', W / 2, 192);

  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 215, y = 214, w = 195, h = 190, mode = slots[i];
    ctx.fillStyle = mode === 'off' ? '#1d1915' : '#2a241e'; rr(x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = mode === 'off' ? '#3a332c' : PLAYERS[i].color; ctx.lineWidth = 3; rr(x, y, w, h, 10); ctx.stroke();
    ctx.globalAlpha = mode === 'off' ? 0.3 : 1;
    ctx.save(); ctx.translate(x + w / 2, y + 50); ctx.scale(2, 2); ctx.rotate(-Math.PI / 2); drawCarShape({ p: PLAYERS[i] }, true, false); ctx.restore();
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.font = 'bold 17px sans-serif'; ctx.fillStyle = '#f3ece2';
    ctx.fillText((i + 1) + '  ' + PLAYERS[i].name, x + w / 2, y + 112);
    ctx.font = '900 22px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = mode === 'human' ? PLAYERS[i].color : mode === 'bot' ? '#a99d90' : '#5a524a';
    ctx.fillText(mode === 'human' ? 'PLAYER' : mode === 'bot' ? 'BOT' : 'OFF', x + w / 2, y + 142);
    ctx.font = '11px sans-serif'; ctx.fillStyle = mode === 'human' ? '#cfc6bb' : '#6b6258';
    ctx.fillText(i === 0 && isTouch ? 'on-screen pad or ' + PLAYERS[i].hint : PLAYERS[i].hint, x + w / 2, y + 170);
    uiButtons.push({ x, y, w, h, act: () => cycleSlot(i) });
  }
  ctx.font = '13px sans-serif'; ctx.fillStyle = '#a99d90'; ctx.textAlign = 'center';
  ctx.fillText(isTouch ? 'Tap a card to switch between player, bot and off.' : 'Click a card, or press 1 to 4, to switch between player, bot and off.', W / 2, 428);

  button(250, 446, 210, 46, 'First to ' + roundsToWin + ' (R)', cycleRounds, false);
  const ok = activeCount() >= 2;
  button(500, 446, 210, 46, ok ? 'START (Enter)' : 'Need 2 cars', tryStart, ok);

  ctx.font = '13px sans-serif'; ctx.fillStyle = '#cfc6bb'; ctx.textAlign = 'center';
  ctx.fillText('Pickups:  green box = repair   ·   yellow box = ammo   ·   red disc = 2 more mines', W / 2, 526);
  ctx.fillText('Ramming hurts the car you hit. Oil slicks make you slide. After ' + ROUND_TIME + ' seconds a scrap storm wears everyone down.', W / 2, 548);
  ctx.fillStyle = '#8a7f74';
  ctx.fillText('Esc or P pauses · M sound ' + (sfx.muted ? 'off' : 'on'), W / 2, 576);
  uiButtons.push({ x: W / 2 - 120, y: 560, w: 240, h: 24, act: () => sfx.toggle() });
  ctx.fillStyle = '#5a524a'; ctx.font = '11px sans-serif'; ctx.fillText('Junkyard Rumble · an original game', W / 2, 620);
}

function drawScores(y) {
  const active = [0, 1, 2, 3].filter(i => slots[i] !== 'off');
  const colW = 170, x0 = W / 2 - active.length * colW / 2;
  active.forEach((i, k) => {
    const x = x0 + k * colW + colW / 2;
    ctx.textAlign = 'center'; ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = PLAYERS[i].color;
    ctx.fillText(PLAYERS[i].name, x, y);
    ctx.font = '900 34px Impact, "Arial Black", sans-serif'; ctx.fillStyle = '#f3ece2'; ctx.fillText(wins[i], x, y + 40);
    ctx.font = '12px sans-serif'; ctx.fillStyle = '#a99d90'; ctx.fillText('wins · ' + kills[i] + ' kills', x, y + 60);
  });
}

function draw() {
  uiButtons = [];
  ctx.setTransform(view, 0, 0, view, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state === 'menu') { drawMenu(); return; }
  if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
  drawWorld();
  ctx.setTransform(view, 0, 0, view, 0, 0);
  drawHUD();
  drawTouchPad();
  if (state === 'play') {
    if (isTouch) uiButtons.push({ x: 430, y: 5, w: 100, h: 42, act: () => { paused = !paused; } });
    if (introT > 0.4) { bigText('ROUND ' + (round + 1), H / 2 - 20, 56, '#ffd34d'); ctx.font = 'bold 18px sans-serif'; ctx.fillStyle = '#f3ece2'; ctx.fillText(arena.name, W / 2, H / 2 + 14); }
    else if (introT > 0) bigText('GO!', H / 2, 72, '#7dffa0');
    if (paused) {
      ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(0, 0, W, H);
      bigText('PAUSED', H / 2 - 60, 56, '#ffd34d');
      button(W / 2 - 110, H / 2 - 20, 220, 46, 'Resume (Enter)', () => { paused = false; }, true);
      button(W / 2 - 110, H / 2 + 40, 220, 46, 'Quit to setup (Q)', toMenu, false);
    }
  } else if (state === 'roundEnd' || state === 'matchEnd') {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, W, H);
    const w = state === 'matchEnd' ? matchWinner : roundWinner;
    if (state === 'matchEnd') {
      bigText(w.p.name.toUpperCase() + ' WINS!', 200, 64, w.p.color);
      ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#f3ece2'; ctx.fillText('Champion of the junkyard', W / 2, 236);
      drawScores(300);
      if (endWait > 1) {
        button(W / 2 - 230, 430, 210, 46, 'Rematch (Enter)', startMatch, true);
        button(W / 2 + 20, 430, 210, 46, 'Setup (Esc)', toMenu, false);
      }
    } else {
      bigText(w ? w.p.name.toUpperCase() + ' TAKES ROUND ' + (round + 1) : 'DRAW: EVERYONE IS SCRAP', 200, 48, w ? w.p.color : '#f3ece2');
      drawScores(270);
      if (endWait > 1) { ctx.font = '14px sans-serif'; ctx.fillStyle = '#a99d90'; ctx.textAlign = 'center'; ctx.fillText(isTouch ? 'Tap for the next round' : 'Enter for the next round', W / 2, 420); }
    }
  }
}

// ---------------------------------------------------------------- loop
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) { isTouch = matchMedia('(pointer: coarse)').matches; if (isTouch) slots[1] = 'bot'; }
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// small hook for automated tests
window.JR = { get state() { return state; }, get cars() { return cars; }, get wins() { return wins; }, get round() { return round; },
  slots, start: startMatch, step: n => { for (let i = 0; i < n; i++) update(STEP); draw(); } };
})();
