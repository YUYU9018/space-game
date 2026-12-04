// Ember Reach Survey — an original deep-space survey game.
// Fly the survey ship SS Kestrel, visit six sites across the Ember Reach,
// scan them for fuel, crystals and data, and bring the survey home.
// Controls: Arrow keys / WASD to steer and thrust, mouse click to set a
// navigation waypoint (click a nearby site to survey it), E to survey,
// P to pause, M to mute, R to restart. No network requests: every asset
// is drawn on the canvas and every sound is synthesized with WebAudio.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280, H = 800;
const WORLD = { w: 2600, h: 1800 };
const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || '1') || 1;
const SHOT = params.get('shot'); // start | play | end — deterministic staged scene for screenshots

// ---- seeded random (mulberry32): the same seed always draws the same sky ----
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- audio: tiny synthesized blips, no audio files ----
let audioCtx = null, muted = false;
function audio() {
  if (muted) return null;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  } catch (e) { return null; }
}
function beep(freq, dur, type, vol, when) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + (when || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol || 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  scan() { beep(660, 0.12, 'sine', 0.09); beep(990, 0.18, 'sine', 0.09, 0.12); },
  collect() { beep(523, 0.1, 'triangle', 0.09); beep(659, 0.1, 'triangle', 0.09, 0.08); beep(784, 0.16, 'triangle', 0.09, 0.16); },
  dock() { beep(392, 0.15, 'sine', 0.08); beep(523, 0.2, 'sine', 0.08, 0.13); },
  bump() { beep(140, 0.15, 'sawtooth', 0.07); },
  win() { [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', 0.09, i * 0.16)); },
  lose() { [392, 330, 262].forEach((f, i) => beep(f, 0.25, 'sawtooth', 0.06, i * 0.18)); },
};

// ---- the six sites of the Ember Reach (original names, art and layout) ----
const SITES = [
  { id: 'haven',  name: 'Haven Station', kind: 'station', x: 300,  y: 900,  r: 34, color: '#ffd166', desc: 'Home base. Dock here to refuel.' },
  { id: 'vireo',  name: 'Vireo',         kind: 'planet',  x: 700,  y: 450,  r: 46, color: '#58c96b', desc: 'Verdant world, dense with survey data.' },
  { id: 'kessik', name: 'Kessik',        kind: 'planet',  x: 1250, y: 300,  r: 40, color: '#d96a4a', desc: 'Rust desert. Crystal fields glitter below.' },
  { id: 'ilyra',  name: 'Ilyra',         kind: 'planet',  x: 1900, y: 500,  r: 44, color: '#7fd4e8', desc: 'Ice world. Ancient readings under the frost.' },
  { id: 'solmar', name: 'Solmar',        kind: 'gas',     x: 2150, y: 1200, r: 72, color: '#e8a34c', desc: 'Gas giant. Scoop fuel from its upper clouds.' },
  { id: 'aurel',  name: 'Aurel Beacon',  kind: 'beacon',  x: 1050, y: 1450, r: 26, color: '#c58cff', desc: 'A silent beacon, older than the Reach.' },
];
const REWARDS = {
  haven:  { fuel: 0,  crystals: 0, data: 0,  note: 'Docked at Haven Station. Tanks refilled.' },
  vireo:  { fuel: 5,  crystals: 2, data: 6,  note: 'Vireo surveyed: spore forests mapped, +6 data, +2 crystals.' },
  kessik: { fuel: 0,  crystals: 8, data: 2,  note: 'Kessik surveyed: crystal fields harvested, +8 crystals.' },
  ilyra:  { fuel: 0,  crystals: 1, data: 8,  note: 'Ilyra surveyed: signals under the ice, +8 data.' },
  solmar: { fuel: 25, crystals: 0, data: 3,  note: 'Solmar scooped: +25 fuel from the cloud tops.' },
  aurel:  { fuel: 0,  crystals: 3, data: 12, note: 'Aurel Beacon decoded: star charts of a lost fleet, +12 data.' },
};
const SURVEY_SITES = SITES.filter(s => s.id !== 'haven');
const SCAN_RANGE = 78; // extra reach beyond a site's radius

function newWorld(seed) {
  const rng = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 320; i++) {
    stars.push({ x: rng() * WORLD.w, y: rng() * WORLD.h, r: 0.5 + rng() * 1.6, layer: 1 + Math.floor(rng() * 3), tw: rng() * Math.PI * 2 });
  }
  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({ x: rng() * WORLD.w, y: rng() * WORLD.h, r: 180 + rng() * 260,
      color: ['90,60,160', '30,90,120', '120,50,80', '40,80,60'][i % 4] });
  }
  const rocks = [];
  for (let i = 0; i < 14; i++) {
    let x, y, ok = false;
    while (!ok) {
      x = 200 + rng() * (WORLD.w - 400); y = 200 + rng() * (WORLD.h - 400);
      ok = SITES.every(s => Math.hypot(x - s.x, y - s.y) > s.r + 220);
    }
    rocks.push({ x, y, r: 12 + rng() * 16, vx: (rng() - 0.5) * 8, vy: (rng() - 0.5) * 8, rot: rng() * Math.PI * 2 });
  }
  return { rng, stars, nebulae, rocks };
}

function newGame(seed) {
  return {
    state: 'title', // title | play | paused | over | win
    time: 0, score: 0,
    ship: { x: 300, y: 820, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false },
    fuel: 100, crystals: 0, data: 0,
    surveyed: {}, log: [], waypoint: null,
    scan: null, // { site, t } while a survey channel is running
    stranded: 0, flash: 0,
    world: newWorld(seed),
    seed,
  };
}

let G = newGame(SEED);
let keys = {};
let mouse = { x: W / 2, y: H / 2, clicked: false };

function log(text) {
  G.log.push({ t: G.time, text });
  if (G.log.length > 30) G.log.shift();
  if (statusEl) statusEl.textContent = text;
}
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return m + ':' + String(ss).padStart(2, '0');
}
function surveyedCount() { return SURVEY_SITES.filter(s => G.surveyed[s.id]).length; }
function nearestSite(x, y, maxDist) {
  let best = null, bd = Infinity;
  for (const s of SITES) {
    const d = Math.hypot(s.x - x, s.y - y) - s.r;
    if (d < bd) { bd = d; best = s; }
  }
  return bd <= maxDist ? best : null;
}
function startSurvey(site) {
  if (site.id === 'haven' || G.surveyed[site.id] || G.scan) return; // home is for docking, not surveying
  G.scan = { site, t: 0 };
  sfx.scan();
}
function finishSurvey(site) {
  const rw = REWARDS[site.id];
  G.surveyed[site.id] = true;
  G.fuel = Math.min(100, G.fuel + rw.fuel);
  G.crystals += rw.crystals; G.data += rw.data;
  G.score += 100 + rw.crystals * 10 + rw.data * 5;
  log(rw.note);
  sfx.collect();
  if (site.id === 'aurel') log('The beacon hums a course home: return to Haven Station.');
  checkWin();
}
function checkWin() {
  if (surveyedCount() === SURVEY_SITES.length && G.state === 'play') {
    // all surveyable sites done; win triggers on docking home
    log('All sites surveyed. Return to Haven Station to complete the mission.');
  }
}
function dockCheck() {
  const haven = SITES[0];
  const d = Math.hypot(G.ship.x - haven.x, G.ship.y - haven.y);
  if (d < haven.r + 46) {
    if (G.fuel < 100) {
      G.fuel = Math.min(100, G.fuel + 30 * (1 / 60));
      if (G.fuel >= 100 && !G._refuelLogged) { G._refuelLogged = true; log('Tanks full.'); sfx.dock(); }
    } else G._refuelLogged = false;
    if (surveyedCount() === SURVEY_SITES.length && G.state === 'play') {
      G.state = 'win';
      G.score += Math.max(0, 600 - Math.floor(G.time) * 2);
      log('Mission complete. The survey of the Ember Reach is home.');
      sfx.win();
    }
  }
}

// ---- simulation step (fixed 1/60 s) ----
function step(dt) {
  const ship = G.ship;
  if (G.state !== 'play') return;
  G.time += dt;

  // steering
  const left = keys['arrowleft'] || keys['a'];
  const right = keys['arrowright'] || keys['d'];
  if (left) ship.angle -= 3.4 * dt;
  if (right) ship.angle += 3.4 * dt;
  ship.thrusting = false;
  if ((keys['arrowup'] || keys['w']) && G.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * 260 * dt;
    ship.vy += Math.sin(ship.angle) * 260 * dt;
    G.fuel = Math.max(0, G.fuel - 4 * dt);
    ship.thrusting = true;
  }
  if (keys['arrowdown'] || keys['s']) {
    ship.vx *= Math.pow(0.25, dt); ship.vy *= Math.pow(0.25, dt);
    G.fuel = Math.max(0, G.fuel - 1.5 * dt);
  }
  // mouse waypoint autopilot: steer toward the point, thrust when aligned
  if (G.waypoint) {
    const dx = G.waypoint.x - ship.x, dy = G.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 26) { G.waypoint = null; }
    else {
      const want = Math.atan2(dy, dx);
      let diff = want - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ship.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
      if (Math.abs(diff) < 0.5 && G.fuel > 0) {
        ship.vx += Math.cos(ship.angle) * 260 * dt;
        ship.vy += Math.sin(ship.angle) * 260 * dt;
        G.fuel = Math.max(0, G.fuel - 4 * dt);
        ship.thrusting = true;
      }
      if (dist < 120) { ship.vx *= Math.pow(0.2, dt); ship.vy *= Math.pow(0.2, dt); }
    }
  }
  ship.vx *= Math.pow(0.995, dt * 60); ship.vy *= Math.pow(0.995, dt * 60);
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > 420) { ship.vx *= 420 / sp; ship.vy *= 420 / sp; }
  ship.x += ship.vx * dt; ship.y += ship.vy * dt;
  ship.x = Math.max(30, Math.min(WORLD.w - 30, ship.x));
  ship.y = Math.max(30, Math.min(WORLD.h - 30, ship.y));

  // survey channel
  if (G.scan) {
    const s = G.scan.site;
    const d = Math.hypot(ship.x - s.x, ship.y - s.y) - s.r;
    G.scan.t += dt;
    if (d > SCAN_RANGE + 40) { G.scan = null; log('Survey interrupted — drifted out of range.'); }
    else if (G.scan.t >= 1.2) { const site = s; G.scan = null; finishSurvey(site); }
  }
  dockCheck();

  // asteroids drift and bump the ship
  for (const r of G.world.rocks) {
    r.x += r.vx * dt; r.y += r.vy * dt; r.rot += 0.2 * dt;
    if (r.x < 20 || r.x > WORLD.w - 20) r.vx *= -1;
    if (r.y < 20 || r.y > WORLD.h - 20) r.vy *= -1;
    const d = Math.hypot(ship.x - r.x, ship.y - r.y);
    if (d < r.r + 14 && G.flash <= 0) {
      const push = Math.atan2(ship.y - r.y, ship.x - r.x);
      ship.vx += Math.cos(push) * 160; ship.vy += Math.sin(push) * 160;
      G.fuel = Math.max(0, G.fuel - 4);
      G.flash = 1.0;
      r.vx = -Math.cos(push) * 30; r.vy = -Math.sin(push) * 30;
      log('Hull scrape on an asteroid — fuel -4.');
      sfx.bump();
    }
  }
  if (G.flash > 0) G.flash -= dt;

  // stranded: out of fuel and away from home
  const haven = SITES[0];
  const home = Math.hypot(ship.x - haven.x, ship.y - haven.y) < haven.r + 46;
  if (G.fuel <= 0 && !home) {
    G.stranded += dt;
    if (G.stranded > 3) {
      G.state = 'over';
      log('Out of fuel, adrift in the dark. The survey ends here.');
      sfx.lose();
    }
  } else G.stranded = 0;
}

// ---- deterministic autopilot: plays the real rules forward for ?shot= scenes ----
function autopilotStep() {
  const ship = G.ship;
  // low on fuel: detour home to refuel before pressing on
  const lowFuel = G.fuel < 30 && Math.hypot(ship.x - SITES[0].x, ship.y - SITES[0].y) > SITES[0].r + 60;
  const targets = lowFuel ? [] : SITES.filter(s => s.id !== 'haven' && !G.surveyed[s.id]);
  const target = targets[0] || SITES[0];
  const d = Math.hypot(target.x - ship.x, target.y - ship.y) - target.r;
  if (target.id !== 'haven' && d <= SCAN_RANGE && !G.scan) { startSurvey(target); return; }
  // seek controller: aim for a velocity toward the target that shrinks as
  // we close in, so the ship settles on the site instead of orbiting it.
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const wantSpeed = Math.min(280, Math.max(0, dist * 1.0));
  const wvx = dist > 0 ? ((target.x - ship.x) / dist) * wantSpeed : 0;
  const wvy = dist > 0 ? ((target.y - ship.y) / dist) * wantSpeed : 0;
  const ax = wvx - ship.vx, ay = wvy - ship.vy;
  const aMag = Math.hypot(ax, ay);
  keys = {};
  if (aMag > 20) {
    const want = Math.atan2(ay, ax);
    let diff = want - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > 0.12) keys['arrowright'] = true;
    else if (diff < -0.12) keys['arrowleft'] = true;
    if (Math.abs(diff) < 0.5) keys['arrowup'] = true;
  }
  // inside scan range: drift in, the survey triggers above.
}
function stageShot(kind) {
  G = newGame(SEED);
  if (kind === 'start') { G.state = 'title'; return; }
  G.state = 'play';
  log('SS Kestrel launched from Haven Station. Survey the Ember Reach.');
  const maxSteps = kind === 'end' ? 60 * 420 : 60 * 150;
  for (let i = 0; i < maxSteps; i++) {
    if (G.state === 'win' || G.state === 'over') break;
    if (kind === 'play' && surveyedCount() >= 3) break;
    autopilotStep();
    step(1 / 60);
    if (kind === 'play' && surveyedCount() >= 3) {
      // drift on toward Ilyra so the frame shows the ship under way
      for (let j = 0; j < 60 * 6; j++) { autopilotStep(); step(1 / 60); }
      break;
    }
  }
  if (kind === 'play') {
    // freeze mid-flight: ship under way, three sites surveyed, log full
    if (G.state === 'play' && surveyedCount() < 3) log('En route to the next survey site.');
  }
}

// ---- input ----
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'm') { muted = !muted; log(muted ? 'Sound muted.' : 'Sound on.'); return; }
  if (k === 'r' && (G.state === 'over' || G.state === 'win')) { restart(); return; }
  if (k === 'p' && (G.state === 'play' || G.state === 'paused')) {
    G.state = G.state === 'play' ? 'paused' : 'play';
    log(G.state === 'paused' ? 'Paused.' : 'Resumed.');
    return;
  }
  if (k === 'enter' && G.state === 'title') { launch(); return; }
  if ((k === 'e' || k === ' ') && G.state === 'play') {
    const site = nearestSite(G.ship.x, G.ship.y, SCAN_RANGE);
    if (site && !G.surveyed[site.id]) startSurvey(site);
    return;
  }
  keys[k] = true;
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top) * (H / r.height);
});
canvas.addEventListener('click', () => {
  audio();
  if (G.state === 'title') { launch(); return; }
  if (G.state === 'over' || G.state === 'win') { restart(); return; }
  if (G.state !== 'play') return;
  const cam = camera();
  const wx = mouse.x + cam.x, wy = mouse.y + cam.y;
  const site = nearestSite(wx, wy, SCAN_RANGE + 60);
  const shipSite = nearestSite(G.ship.x, G.ship.y, SCAN_RANGE);
  if (site && shipSite === site && !G.surveyed[site.id]) { startSurvey(site); return; }
  G.waypoint = { x: Math.max(30, Math.min(WORLD.w - 30, wx)), y: Math.max(30, Math.min(WORLD.h - 30, wy)) };
});
function launch() {
  G.state = 'play';
  log('SS Kestrel launched from Haven Station. Survey the Ember Reach.');
  sfx.dock();
}
function restart() {
  G = newGame(SEED);
  G.state = 'play';
  log('SS Kestrel launched from Haven Station. Survey the Ember Reach.');
}
function camera() {
  return {
    x: Math.max(0, Math.min(WORLD.w - W, G.ship.x - W / 2)),
    y: Math.max(0, Math.min(WORLD.h - H, G.ship.y - H / 2)),
  };
}

// ---- rendering ----
function siteCraters(site) {
  const rng = mulberry32(Math.floor(site.x) * 7 + Math.floor(site.y));
  const out = [];
  for (let i = 0; i < 6; i++) out.push({ dx: (rng() - 0.5) * site.r, dy: (rng() - 0.5) * site.r, r: 3 + rng() * 7 });
  return out;
}
const CRATERS = {};
for (const s of SITES) CRATERS[s.id] = siteCraters(s);

function drawSite(s, cam, t) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -160 || x > W + 160 || y < -160 || y > H + 160) return;
  ctx.save();
  ctx.translate(x, y);
  if (s.kind === 'station') {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fillStyle = '#ffe9a8'; ctx.fill();
    ctx.rotate(t * 0.4);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#ffd166'; ctx.fillRect(-2, 12, 4, 16);
    }
    ctx.restore();
    ctx.save(); ctx.translate(x, y);
    const blink = (Math.sin(t * 4) + 1) / 2;
    ctx.fillStyle = `rgba(255,80,80,${0.4 + blink * 0.6})`;
    ctx.beginPath(); ctx.arc(0, -30, 3, 0, Math.PI * 2); ctx.fill();
  } else if (s.kind === 'beacon') {
    const pulse = 1 + Math.sin(t * 3) * 0.15;
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = s.color;
    const r = s.r * pulse;
    ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
    ctx.strokeStyle = 'rgba(197,140,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, s.r + 14 + Math.sin(t * 3) * 4, 0, Math.PI * 2); ctx.stroke();
  } else {
    const g = ctx.createRadialGradient(-s.r * 0.35, -s.r * 0.35, s.r * 0.1, 0, 0, s.r);
    g.addColorStop(0, s.color);
    g.addColorStop(1, '#0a0a18');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const c of CRATERS[s.id]) { ctx.beginPath(); ctx.arc(c.dx, c.dy, c.r, 0, Math.PI * 2); ctx.fill(); }
    if (s.kind === 'gas') {
      ctx.strokeStyle = 'rgba(255,220,160,0.5)'; ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.ellipse(0, i * 18, s.r * 0.95, 8, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(232,163,76,0.8)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, s.r + 26, 12, -0.25, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
  // name + survey state
  ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = G.surveyed[s.id] ? '#8fe388' : '#e8ecff';
  ctx.fillText(s.name + (G.surveyed[s.id] ? ' ✓' : ''), x, y + s.r + 22);
  if (!G.surveyed[s.id] && s.id !== 'haven') {
    ctx.strokeStyle = 'rgba(232,236,255,0.35)'; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.arc(x, y, s.r + SCAN_RANGE, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function draw() {
  const t = G.time;
  const cam = camera();
  // deep space
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#050514'); bg.addColorStop(1, '#0b1030');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // nebulae (world space)
  for (const n of G.world.nebulae) {
    const x = n.x - cam.x, y = n.y - cam.y;
    if (x < -n.r || x > W + n.r || y < -n.r || y > H + n.r) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, n.r);
    g.addColorStop(0, `rgba(${n.color},0.20)`); g.addColorStop(1, `rgba(${n.color},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
  }
  // stars with parallax
  for (const s of G.world.stars) {
    const px = s.x - cam.x * (0.25 * s.layer);
    const py = s.y - cam.y * (0.25 * s.layer);
    const x = ((px % WORLD.w) + WORLD.w) % WORLD.w - 100;
    const y = ((py % WORLD.h) + WORLD.h) % WORLD.h - 100;
    if (x < -5 || x > W + 5 || y < -5 || y > H + 5) continue;
    const a = 0.45 + 0.4 * Math.sin(t * 1.5 + s.tw);
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  // asteroids
  for (const r of G.world.rocks) {
    const x = r.x - cam.x, y = r.y - cam.y;
    if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(r.rot);
    ctx.fillStyle = '#8a8fa3';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, rr = r.r * (0.8 + ((i * 37) % 10) / 40);
      i === 0 ? ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(-r.r * 0.2, -r.r * 0.2, r.r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // waypoint
  if (G.waypoint && G.state === 'play') {
    const x = G.waypoint.x - cam.x, y = G.waypoint.y - cam.y;
    ctx.strokeStyle = '#7fd4e8'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.ship.x - cam.x, G.ship.y - cam.y); ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const s of SITES) drawSite(s, cam, t);
  // survey channel ring
  if (G.scan) {
    const s = G.scan.site;
    const x = s.x - cam.x, y = s.y - cam.y;
    ctx.strokeStyle = '#8fe388'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, s.r + 14, -Math.PI / 2, -Math.PI / 2 + (G.scan.t / 1.2) * Math.PI * 2); ctx.stroke();
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#8fe388';
    ctx.fillText('SURVEYING ' + s.name.toUpperCase() + '…', x, y - s.r - 24);
  }
  drawShip(cam);
  drawHUD();
  drawLog();
  drawMinimap(cam);
  if (G.state === 'title') drawTitle();
  if (G.state === 'paused') drawOverlay('PAUSED', 'Press P to resume.  R restarts the mission.');
  if (G.state === 'over') drawOverlay('ADRIFT — OUT OF FUEL',
    'The Kestrel ran dry far from home. Score: ' + G.score + '.  Press R to fly again.');
  if (G.state === 'win') drawWin();
}

function drawShip(cam) {
  const ship = G.ship;
  const x = ship.x - cam.x, y = ship.y - cam.y;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const f = 14 + Math.sin(G.time * 40) * 4 + 4; // deterministic flicker: same seed, same frame
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(-12 - f, 0); ctx.lineTo(-12, 5); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#e8ecff';
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -10); ctx.lineTo(-6, 0); ctx.lineTo(-12, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#58c96b';
  ctx.beginPath(); ctx.arc(4, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (G.flash > 0) {
    ctx.strokeStyle = `rgba(255,120,120,${G.flash})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawHUD() {
  ctx.fillStyle = 'rgba(5,8,24,0.72)'; ctx.fillRect(0, 0, W, 46);
  ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  // fuel bar
  ctx.fillStyle = '#e8ecff'; ctx.fillText('FUEL', 16, 24);
  ctx.fillStyle = '#222a4a'; ctx.fillRect(70, 14, 150, 18);
  ctx.fillStyle = G.fuel < 25 ? '#ff6b6b' : '#ffb347';
  ctx.fillRect(70, 14, 150 * (G.fuel / 100), 18);
  ctx.fillStyle = '#e8ecff';
  ctx.fillText('◆ ' + G.crystals, 250, 24);
  ctx.fillText('▣ DATA ' + G.data, 330, 24);
  ctx.fillText('SCORE ' + G.score, 470, 24);
  ctx.fillText('TIME ' + fmtTime(G.time), 600, 24);
  const done = surveyedCount(), total = SURVEY_SITES.length;
  ctx.fillStyle = done === total ? '#8fe388' : '#e8ecff';
  ctx.fillText(done === total ? 'ALL SITES SURVEYED — DOCK AT HAVEN STATION' : 'SURVEYED ' + done + '/' + total, 730, 24);
  // prompt when a site is in range
  if (G.state === 'play') {
    const site = nearestSite(G.ship.x, G.ship.y, SCAN_RANGE);
    if (site && !G.surveyed[site.id] && site.id !== 'haven' && !G.scan) {
      ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#8fe388';
      ctx.fillText('Press E or click to survey ' + site.name + '  —  ' + REWARDS[site.id].note.split(':')[1].trim(), W / 2, 72);
    } else if (site && site.id === 'haven' && G.fuel < 99) {
      ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
      ctx.fillText('Docked at Haven Station — refuelling…', W / 2, 72);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

function drawLog() {
  const lines = G.log.slice(-5);
  ctx.fillStyle = 'rgba(5,8,24,0.66)';
  ctx.fillRect(14, H - 34 - lines.length * 22, 560, 24 + lines.length * 22);
  ctx.font = '14px sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb4ff'; ctx.fillText('— SHIP LOG —', 24, H - 34 - lines.length * 22 + 18);
  ctx.fillStyle = '#dfe6ff';
  lines.forEach((l, i) => ctx.fillText('[' + fmtTime(l.t) + '] ' + l.text, 24, H - 34 - lines.length * 22 + 40 + i * 22));
}

function drawMinimap(cam) {
  const mw = 190, mh = 132, mx = W - mw - 16, my = 58;
  ctx.fillStyle = 'rgba(5,8,24,0.66)'; ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
  ctx.strokeStyle = 'rgba(232,236,255,0.4)'; ctx.strokeRect(mx - 6, my - 6, mw + 12, mh + 12);
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  for (const s of SITES) {
    ctx.fillStyle = G.surveyed[s.id] ? '#8fe388' : s.color;
    ctx.beginPath(); ctx.arc(mx + s.x * sx, my + s.y * sy, s.id === 'haven' ? 5 : 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(mx + G.ship.x * sx, my + G.ship.y * sy);
  ctx.rotate(G.ship.angle);
  ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = '12px sans-serif'; ctx.fillStyle = '#9fb4ff'; ctx.textAlign = 'left';
  ctx.fillText('EMBER REACH — CHART', mx, my + mh + 18);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(3,4,16,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBER REACH', W / 2, 220);
  ctx.fillStyle = '#e8ecff'; ctx.font = 'bold 30px sans-serif';
  ctx.fillText('S U R V E Y', W / 2, 268);
  ctx.font = '18px sans-serif'; ctx.fillStyle = '#c6d2ff';
  ctx.fillText('Pilot the survey ship SS Kestrel across a lost stretch of space.', W / 2, 330);
  ctx.fillText('Scan all five frontier sites, gather crystals and data, and bring the survey home.', W / 2, 360);
  ctx.fillStyle = '#8fe388'; ctx.font = 'bold 19px sans-serif';
  ctx.fillText('↑ / W thrust    ← → / A D steer    S brake    Click: set course / survey', W / 2, 430);
  ctx.fillText('E survey    P pause    M mute    R restart', W / 2, 462);
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 24px sans-serif';
  ctx.fillText('— Press ENTER or click to launch —', W / 2, 540);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#7d89b8';
  ctx.fillText('An original game. Art and sound are drawn and synthesized in code; nothing is copied.', W / 2, 600);
}
function drawOverlay(title, body) {
  ctx.fillStyle = 'rgba(3,4,16,0.66)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8f8f'; ctx.font = 'bold 44px sans-serif';
  ctx.fillText(title, W / 2, 330);
  ctx.fillStyle = '#e8ecff'; ctx.font = '19px sans-serif';
  ctx.fillText(body, W / 2, 390);
}
function drawWin() {
  ctx.fillStyle = 'rgba(3,4,16,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fe388'; ctx.font = 'bold 52px sans-serif';
  ctx.fillText('MISSION COMPLETE', W / 2, 250);
  ctx.fillStyle = '#e8ecff'; ctx.font = '20px sans-serif';
  ctx.fillText('The survey of the Ember Reach is home. All five frontier sites charted.', W / 2, 310);
  ctx.fillText('Crystals ◆ ' + G.crystals + '    Data ▣ ' + G.data + '    Time ' + fmtTime(G.time), W / 2, 360);
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 30px sans-serif';
  ctx.fillText('FINAL SCORE  ' + G.score, W / 2, 420);
  ctx.fillStyle = '#e8ecff'; ctx.font = '19px sans-serif';
  ctx.fillText('Press R to fly again.', W / 2, 480);
}

// ---- main loop ----
let last = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
  last = ts;
  step(dt);
  draw();
  if (!SHOT) requestAnimationFrame(frame);
}
if (SHOT) {
  stageShot(SHOT);
  draw(); draw();
  window.__shotReady = true;
} else {
  log('SS Kestrel ready at Haven Station. Press ENTER to launch.');
  requestAnimationFrame(frame);
}
