// DIVE POST — rendering, input, screens. Simulation lives in sim.js.
// Chase view over a flat-shaded valley, drawn with plain Canvas 2D and a
// small software projector: no assets, no network, works from file://.
'use strict';
const S = window.DivePostSim;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

// ------------------------------------------------------------- career
let career = { stamps: 6, delivered: [], refits: [], owned: [], feats: [], best: {}, plane: 'sparrow' };
try { const raw = localStorage.getItem('divepost'); if (raw) career = Object.assign(career, JSON.parse(raw)); } catch (e) { /* file:// private mode */ }
function save() { if (shot) return; try { localStorage.setItem('divepost', JSON.stringify(career)); } catch (e) {} } // staged screenshots never overwrite a real career
if (!S.PLANES.some(pl => pl.id === career.plane)) career.plane = 'sparrow';
const cleanIds = (list, valid) => Array.isArray(list) ? [...new Set(list.filter(id => valid.includes(id)))] : [];
career.delivered = cleanIds(career.delivered, S.SORTIES.map(x => x.id));
career.refits = cleanIds(career.refits, S.REFITS.map(x => x.id)); // fitted
career.owned = cleanIds(career.owned, S.REFITS.map(x => x.id));
for (const id of career.refits) if (!career.owned.includes(id)) career.owned.push(id); // old saves: fitted meant owned
career.feats = cleanIds(career.feats, S.FEATS.map(x => x.id));
if (!career.best || typeof career.best !== 'object' || Array.isArray(career.best)) career.best = {}; // an array best would silently drop endless on save
career.best.endless = Number.isFinite(career.best.endless) ? Math.max(0, Math.min(9999, Math.floor(career.best.endless))) : 0;
career.stamps = Number.isFinite(career.stamps) ? Math.max(0, Math.min(9999, Math.floor(career.stamps))) : 6;

// ------------------------------------------------------------- state
let screen = 'menu';           // menu | fly | result | hangar
let flight = null, paused = false, resultInfo = null, showHelp = false;
let keys = {}, mouse = { x: 0, y: 0, down: false, seen: false };
let buttons = [], tGlobal = 0, flashMsg = '', flashUntil = 0;
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

function startSortie(sortie) {
  mouse.seen = false;
  flight = S.newFlight(sortie, career.refits, career.plane);
  screen = 'fly'; paused = false; showHelp = false;
  flash(sortie.name + ' — ' + sortie.cargo + ' · ' + S.WEATHER[sortie.weather || 'calm'].label + '. Dive to run the engine!', 3.2);
}
function startEndless() {
  mouse.seen = false;
  flight = S.newEndless(career.refits, (Date.now() % 997) + 1, career.plane);
  screen = 'fly'; paused = false; showHelp = false;
  flash('Endless Fog — rings buy time, but the fog quickens.', 3.2);
}
function flash(msg, secs) { flashMsg = msg; flashUntil = tGlobal + (secs || 2.4); }

function finishFlight() {
  const f = flight;
  if (!f || f.finished) return;
  f.finished = true;
  const before = career.delivered.length;
  if (f.state === 'win') {
    f.replay = career.delivered.includes(f.sortie.id);
    if (f.replay) f.stamps = Math.ceil(f.stamps / 2);
    career.stamps += f.stamps;
    if (!f.replay) career.delivered.push(f.sortie.id);
  }
  if (f.mode === 'endless') career.best.endless = Math.max(career.best.endless || 0, f.ringsHit);
  const newFeats = S.featsFor(f, { delivered: career.delivered.length, stamps: career.stamps, refits: (career.owned || career.refits).length })
    .filter(id => !career.feats.includes(id));
  career.feats.push(...newFeats);
  save();
  resultInfo = { f, newFeats, firstClear: f.state === 'win' && career.delivered.length > before };
  screen = 'result';
}
// Abandoning a flight (Esc to menu, closing the tab) still banks the
// feats already earned and the endless best — no delivery, no stamps,
// but a 30-ring fog run must not vanish because the player quit cleanly
// instead of crashing.
function abandonSave() {
  const f = flight;
  if (shot || screen !== 'fly' || !f || f.finished || f.state !== 'flying') return;
  f.finished = true;
  if (f.mode === 'endless') career.best.endless = Math.max(career.best.endless || 0, f.ringsHit);
  const newFeats = S.featsFor(f, { delivered: career.delivered.length, stamps: career.stamps, refits: (career.owned || career.refits).length })
    .filter(id => !career.feats.includes(id));
  career.feats.push(...newFeats);
  save();
}
window.addEventListener('beforeunload', abandonSave);

// ------------------------------------------------------------- audio (tiny, optional)
let AC = null, engOsc = null, engGain = null, muted = false;
function audioInit() {
  if (muted) return;
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engOsc = AC.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 55;
    engGain = AC.createGain(); engGain.gain.value = 0;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    engOsc.connect(lp).connect(engGain).connect(AC.destination); engOsc.start();
  } catch (e) { AC = null; }
}
function chime(good) {
  if (!AC || muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = good ? 880 : 220;
  g.gain.setValueAtTime(0.12, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.35);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + 0.4);
}

// ------------------------------------------------------------- input
window.addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true; audioInit();
  if (!e.repeat) { // holding P/H/M must not machine-gun the toggles
    if (e.key === 'Escape') {
      if (screen === 'fly' && showHelp) showHelp = false;  // Esc closes help before it pauses/leaves
      else if (screen === 'fly' && !paused) paused = true; // first Esc pauses, second leaves
      else { abandonSave(); screen = 'menu'; paused = false; }
    }
    if ((e.key === 'p' || e.key === 'P') && screen === 'fly') paused = !paused;
    if ((e.key === 'h' || e.key === 'H') && screen === 'fly') showHelp = !showHelp;
    if (e.key === 'm' || e.key === 'M') { muted = !muted; if (engGain) engGain.gain.value = 0; if (!muted) audioInit(); }
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { keys = {}; mouse.down = false; mouse.seen = false; if (screen === 'fly' && !shot) paused = true; }); // alt-tab: no stuck key, no stale mouse steering on resume, fog must not drain while away (shot staging exempt)
document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'fly') paused = true; });
cv.style.touchAction = 'none';
cv.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' && !mouse.down) return;
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
});
cv.addEventListener('pointerdown', e => {
  audioInit(); mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
  for (const b of buttons) if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) { b.fn(); buttons = []; return; } // clear: stale buttons must not click through to the next screen
});
window.addEventListener('pointerup', () => mouse.down = false);
window.addEventListener('pointercancel', () => mouse.down = false);
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse.seen = false; });

function readInput() {
  let pitch = 0, bank = 0;
  if (keys['w'] || keys['arrowup']) pitch -= 1;      // W = nose down (dive!)
  if (keys['s'] || keys['arrowdown']) pitch += 1;    // S = pull up
  if (keys['a'] || keys['arrowleft']) bank -= 1;
  if (keys['d'] || keys['arrowright']) bank += 1;
  if (mouse.seen && screen === 'fly') { // per-axis: holding A must not kill mouse pitch (and vice versa)
    if (bank === 0) bank = Math.max(-1, Math.min(1, (mouse.x - W / 2) / (W * 0.32)));
    if (pitch === 0) pitch = Math.max(-1, Math.min(1, -(mouse.y - H / 2) / (H * 0.34)));
  }
  return { pitch, bank, brake: !!(keys['b'] || keys[' ']) };
}

// ------------------------------------------------------------- projector
let cam = null;
function setCamera(f) {
  const yaw = f.heading, cp = f.pitch * 0.5;
  const fwd = [Math.sin(yaw) * Math.cos(cp), Math.sin(cp), -Math.cos(yaw) * Math.cos(cp)];
  const right = [Math.cos(yaw), 0, Math.sin(yaw)];
  const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  cam = { x: f.x - fwd[0] * 38, y: f.y - fwd[1] * 38 + 14, z: f.z - fwd[2] * 38, fwd, right, up,
          focal: (H / 2) / Math.tan(0.60) * (1 + Math.min(0.10, Math.max(0, (f.speed - 48) / 180))) }; // speed widens the lens: ground edges pull apart in a dive
}
function proj(x, y, z) {
  const rx = x - cam.x, ry = y - cam.y, rz = z - cam.z;
  const cz = rx * cam.fwd[0] + ry * cam.fwd[1] + rz * cam.fwd[2];
  if (cz < 2) return null;
  const cx = rx * cam.right[0] + ry * cam.right[1] + rz * cam.right[2];
  const cy = rx * cam.up[0] + ry * cam.up[1] + rz * cam.up[2];
  return { x: W / 2 + cx / cz * cam.focal, y: H / 2 - cy / cz * cam.focal, z: cz, s: cam.focal / cz };
}
function poly(pts, fill, stroke, lw) {
  if (pts.some(p => !p)) return;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
function mix(hexA, hexB, t) {
  // accepts '#rrggbb' and its own 'rgb(r,g,b)' output (chained mixes)
  const parse = c => c[0] === '#' ? parseInt(c.slice(1), 16)
    : c.match(/\d+/g).reduce((v, n) => (v << 8) + (+n), 0);
  const a = parse(hexA), b = parse(hexB);
  const r = ((a >> 16) + (((b >> 16) - (a >> 16)) * t)) | 0;
  const g = (((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t)) | 0;
  const bl = ((a & 255) + (((b & 255) - (a & 255)) * t)) | 0;
  return `rgb(${r},${g},${bl})`;
}
function hash2(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }

// ------------------------------------------------------------- world render
function drawWorld(f) {
  const V = S.VALLEYS[f.sortie.valley];
  setCamera(f);
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, V.sky[0]); sky.addColorStop(0.62, V.sky[1]); sky.addColorStop(1, V.fog);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const gnd = ctx.createLinearGradient(0, H * 0.46, 0, H);
  gnd.addColorStop(0, mix(V.sky[1], V.mid, 0.55)); gnd.addColorStop(0.35, V.mid); gnd.addColorStop(1, V.low);
  ctx.fillStyle = gnd; ctx.fillRect(0, H * 0.46, W, H * 0.54);
  // sun
  const duskValley = f.sortie.valley === 'dusk' || f.sortie.valley === 'gorge';
  const sunDir = Math.atan2(duskValley ? 0.02 : 0.20, 1); // dusk sun sits in the valley notch, poster-style
  let rel = ((sunDir - f.heading) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  let sunPos = null;
  if (Math.abs(rel) < 1.2) {
    const sx = W / 2 + Math.tan(rel) * cam.focal, sy = duskValley ? H * 0.25 - f.pitch * 34 : H * 0.27 - f.pitch * 84;
    sunPos = { x: sx, y: sy };
    const glowR = duskValley ? 215 : 84; // day glare washed the choice gates white where they flank the sun
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, glowR);
    glow.addColorStop(0, V.sun); glow.addColorStop(0.25, V.sun + 'cc'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, glowR, 0, 7); ctx.fill();
    const sunR = duskValley ? 56 : 20; // poster disc at dusk, a pale coin by day
    const disc = ctx.createRadialGradient(sx, sy - sunR * 0.25, 4, sx, sy, sunR);
    disc.addColorStop(0, '#fff6d8'); disc.addColorStop(0.72, duskValley ? '#ffd98a' : '#fffbe8');
    disc.addColorStop(1, duskValley ? '#ff9a4d' : '#f4ecd2');
    ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(sx, sy, sunR, 0, 7); ctx.fill();
    if (duskValley) { // horizontal cloud bands sliced across the disc: sunset-poster, not a lamp
      ctx.fillStyle = 'rgba(74,42,84,0.10)';
      for (const [dy, bw, bh] of [[20, 132, 4], [42, 96, 4]]) {
        roundRect(sx - bw / 2, sy + dy, bw, bh, bh / 2); ctx.fill();
      }
    }
  }
  // distant poster ridges: two jagged ranges with lit crests behind the mesh,
  // parallaxing against heading — depth the flat mesh alone cannot give
  for (const [base, amp, col, seed] of [[0.50, 74, mix(V.high, V.fog, 0.55), 3.1], [0.56, 56, mix(V.mid, V.fog, 0.38), 7.7]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-40, H * 0.62);
    for (let x = -40; x <= W + 40; x += 26) {
      const u = x / W * 9 + seed - f.heading * 2.2;
      const peak = Math.abs(Math.sin(u * 1.7) * 0.62 + Math.sin(u * 4.3 + 1.3) * 0.38);
      ctx.lineTo(x, H * base - peak * amp);
    }
    ctx.lineTo(W + 40, H * 0.62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,214,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  }
  const fogAmt = f.mode === 'endless' ? Math.max(0, 1 - f.fogLeft / 45) : Math.max(0, 1 - f.fogLeft / 60) * 0.85;
  const fogDist = 2600 - fogAmt * 1500 + (f.refits.includes('lamp') ? 750 : 0); // Fog Lamp refit

  // terrain mesh, far rows first — vertex-coloured and averaged per cell
  // (Gouraud-style): height ramp, slope light, rock strata, fields, river
  // banks and fog are all continuous functions sampled at grid vertices, so
  // neighbouring cells share corner values and the old alternating
  // light/dark diamond checkerboard cannot form. One fill per cell (was up
  // to three plus string mixes), so the finer grid is not a perf cost.
  const cols = 96, rows = [];
  for (let i = 0; i <= 48; i++) { const d = 6 * Math.pow(1.15, i); rows.push(d); if (d > fogDist + 520) break; }
  const yaw = f.heading, fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw);
  const grid = rows.map(d => {
    const half = 112 + d * 1.20, row = [];
    for (let j = 0; j <= cols; j++) {
      const lat = -half + (2 * half * j) / cols;
      const wx = f.x + fx * d + rx * lat, wz = f.z + fz * d + rz * lat;
      const wy = S.terrainHeight(f.sortie.valley, wx, wz);
      row.push({ p: proj(wx, wy, wz), h: wy, wx, wz, d, r: 0, g: 0, b: 0 });
    }
    return row;
  });
  // numeric palette (parsed once per frame, no per-cell string work)
  const rgbOf = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const P = { low: rgbOf(V.low), mid: rgbOf(V.mid), high: rgbOf(V.high), rock: rgbOf(V.rock), fog: rgbOf(V.fog),
              sand: rgbOf('#e8d9ae'), wheat: rgbOf('#e9c46a'), green: rgbOf('#5d8a4a'), plough: rgbOf('#8a6b42'),
              sunTint: rgbOf('#ffdfae'), shadeTint: rgbOf('#2a1e4e'), pale: rgbOf('#fff3d8') };
  P.strataLight = P.rock.map((v, i) => v + (P.pale[i] - v) * 0.16); // faint: strong strata read as ruled contour terraces
  P.strataDark = P.rock.map((v, i) => v + (P.shadeTint[i] - v) * 0.18);
  if (duskValley) { const warmFog = rgbOf('#ff9a5c'); for (let i = 0; i < 3; i++) P.fog[i] += (warmFog[i] - P.fog[i]) * 0.28; } // peach haze, not grey wash
  P.apron = P.low.map((v, i) => v + (P.mid[i] - v) * 0.35);
  P.water = rgbOf(V.water);
  const blendTo = (c, src, t) => { if (t <= 0) return; const k = t > 1 ? 1 : t;
    c[0] += (src[0] - c[0]) * k; c[1] += (src[1] - c[1]) * k; c[2] += (src[2] - c[2]) * k; };
  if (duskValley) { blendTo(P.water, rgbOf('#ff8a3d'), 0.66); blendTo(P.water, P.low, 0.38); } // dusk river carries the sunset
  else { blendTo(P.water, rgbOf('#2e7fb8'), 0.30); blendTo(P.water, P.low, 0.46); }              // softened: saturated cells read as blue tiles
  const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rw = f.mode === 'campaign' ? f.course.runway : null;
  const fieldValley = f.sortie.valley !== 'snow' && f.sortie.valley !== 'gorge';
  const c = [0, 0, 0];
  for (let i = 0; i < grid.length; i++) {
    for (let j = 0; j <= cols; j++) {
      const v = grid[i][j], h = v.h;
      // world gradient from grid neighbours (central differences along the
      // lateral / forward axes, rotated back into world space)
      const vL = grid[i][Math.max(0, j - 1)], vR = grid[i][Math.min(cols, j + 1)];
      const vU = grid[Math.max(0, i - 1)][j], vD = grid[Math.min(grid.length - 1, i + 1)][j];
      const dLat = (vR.h - vL.h) / Math.max(6, Math.hypot(vR.wx - vL.wx, vR.wz - vL.wz));
      const dFwd = (vD.h - vU.h) / Math.max(6, Math.hypot(vD.wx - vU.wx, vD.wz - vU.wz));
      const gx = rx * dLat + fx * dFwd, gz = rz * dLat + fz * dFwd;
      const slope = Math.hypot(gx, gz);
      const detail = clamp01(1.25 - v.d / 1350); // fine texture melts with distance, never aliases far away
      // continuous height ramp — no hard colour cliffs between bands;
      // steep ground turns rocky whatever its height
      c[0] = P.low[0]; c[1] = P.low[1]; c[2] = P.low[2];
      blendTo(c, P.mid, sstep(8, 66, h));
      blendTo(c, P.high, sstep(62, 158, h));
      blendTo(c, P.rock, Math.min(1, sstep(150, 240, h) * 0.85 + sstep(0.55, 1.15, slope) * 0.38));
      // rock strata, barely-there: phase is dragged sideways by several
      // incommensurate wobbles and amplitude is patchy in plan view, so
      // bands break up and wander instead of tracing height contours as
      // regular horizontal stripes (the terrace look). Only steep, high
      // walls, and an order of magnitude weaker than the first pass.
      const strataAmt = sstep(65, 130, h) * sstep(0.38, 0.85, slope) * (0.03 + 0.09 * detail);
      if (strataAmt > 0.005) {
        const patch = 0.30 + 0.70 * clamp01(0.5 + 0.5 *
          Math.sin(v.wx * 0.011 + Math.sin(v.wz * 0.007) * 2.2) *
          Math.sin(v.wz * 0.009 + Math.sin(v.wx * 0.005) * 2.0));
        const band = Math.sin(h * 0.11 + Math.sin(v.wx * 0.020) * 2.6 +
          Math.sin(v.wz * 0.013 + v.wx * 0.004) * 2.2 + Math.sin((v.wx + v.wz) * 0.0035) * 3.0);
        blendTo(c, band > 0 ? P.strataLight : P.strataDark, Math.pow(Math.abs(band), 1.5) * strataAmt * patch);
      }
      // gully streaks running down steep faces + broad continuous mottling
      // (replaces the old per-cell hash jitter that tiled the foreground);
      // slightly stronger now that strata no longer carries the texture
      let texK = 1;
      if (detail > 0.04) { // far vertices skip texture trig entirely
        const streak = Math.sin(v.wx * 0.055 + Math.sin(v.wz * 0.016) * 2.4) * sstep(0.35, 0.90, slope);
        const mottle = Math.sin(v.wx * 0.021 + Math.sin(v.wz * 0.017) * 3) * Math.sin(v.wz * 0.019 + Math.sin(v.wx * 0.013) * 3);
        texK = 1 + streak * 0.042 * detail + mottle * 0.028 * detail;
      }
      c[0] *= texK; c[1] *= texK; c[2] *= texK;
      // meandering river: centreline wanders, width breathes — and every
      // bank transition is a smooth blend, so no tiled hard edge
      const riverX = Math.sin(v.wz * 0.0026 + 1.2) * 52 + Math.sin(v.wz * 0.00071) * 34;
      const riverW = 18 + Math.sin(v.wz * 0.0021) * 5;
      const riverD = Math.abs(v.wx - riverX);
      const lowLand = 1 - sstep(20, 31, h);
      let waterAmt = (1 - sstep(riverW - 7, riverW + 9, riverD)) * lowLand;
      if (f.sortie.valley === 'coast') waterAmt = Math.max(waterAmt, sstep(222, 268, v.wx) * (1 - sstep(22, 33, h)));
      // field patchwork on the flat floor: world-anchored plots with soft
      // hedgerow edges (blend fades near plot borders), open near the river
      if (fieldValley && h < 38 && waterAmt < 0.4) {
        const px = v.wx / 165, pz = v.wz / 215;
        const edge = Math.min(Math.min(px - Math.floor(px), Math.ceil(px) - px) * 165,
                              Math.min(pz - Math.floor(pz), Math.ceil(pz) - pz) * 215);
        const plot = hash2(Math.floor(px), Math.floor(pz));
        const amt = sstep(2, 30, edge) * (1 - sstep(0.16, 0.38, slope)) *
                    sstep(riverW + 16, riverW + 58, riverD) * clamp01(1.35 - v.d / 2300);
        if (amt > 0.01) {
          if (plot > 0.62) { blendTo(c, P.wheat, 0.20 * amt);
            const rowsK = 1 + Math.sin((v.wx + v.wz) * 0.22) * 0.022 * clamp01(1 - v.d / 520); // crop rows, near only
            c[0] *= rowsK; c[1] *= rowsK; c[2] *= rowsK; }
          else if (plot < 0.24) blendTo(c, P.green, 0.18 * amt);
          else if (plot > 0.46 && plot < 0.52) blendTo(c, P.plough, 0.24 * amt);
        }
      }
      // wet meadow, then pale sand bank, then water — layered soft rings
      blendTo(c, P.water, sstep(riverW + 12, riverW + 22, riverD) * (1 - sstep(riverW + 30, riverW + 58, riverD)) * lowLand * 0.16);
      blendTo(c, P.sand, sstep(riverW + 1, riverW + 9, riverD) * (1 - sstep(riverW + 15, riverW + 34, riverD)) * lowLand * 0.38);
      if (waterAmt > 0.01) {
        blendTo(c, P.water, waterAmt);
        // centre sheen + slow downstream flow streaks, both continuous
        const sheen = Math.max(0, 1 - riverD / riverW) * 0.10 +
          Math.sin(v.wz * 0.055 - tGlobal * 1.6 + Math.sin(v.wx * 0.20) * 1.5) * 0.028 * clamp01(1 - v.d / 900);
        blendTo(c, P.pale, Math.max(0, sheen) * waterAmt);
      }
      // grass apron around the strip, feathered so the runway never sits
      // on the river and the apron edge is not a ruled rectangle
      if (rw) {
        const stripAmt = (1 - sstep(62, 86, Math.abs(v.wx))) *
          sstep(rw.z - rw.len - 78, rw.z - rw.len - 30, v.wz) * (1 - sstep(rw.z + 18, rw.z + 58, v.wz));
        blendTo(c, P.apron, stripAmt * 0.92);
      }
      // two-axis slope light, sun from the east: smooth because the
      // gradient is, so it can be strong enough to model relief
      const light = Math.max(-1, Math.min(1, gx * 1.25 - gz * 0.40));
      if (light > 0) blendTo(c, P.sunTint, light * 0.27); else blendTo(c, P.shadeTint, -light * 0.26); // valley walls get real light/shade faces
      const lightK = 1 + light * 0.12;
      // concave ground (gullies, valley crease) holds a little shadow
      const lap = (vL.h + vR.h + vU.h + vD.h) / 4 - h;
      const aoK = 1 - Math.min(0.10, Math.max(0, lap * 0.004));
      c[0] *= lightK * aoK; c[1] *= lightK * aoK; c[2] *= lightK * aoK;
      // sunset grade at the vertex: saturation + a touch of contrast (and
      // warmth at dusk) BEFORE fog, so near ground stays rich and only
      // distance melts — the old stack fogged everything toward grey
      const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      const satK = duskValley ? 1.14 : 1.17, conK = duskValley ? 1.10 : 1.03; // dusk ground steps back so red plane + gold ring own the hue
      for (let i = 0; i < 3; i++) c[i] = 128 + (lum + (c[i] - lum) * satK - 128) * conK;
      if (duskValley) { c[0] *= 1.05; c[2] *= 0.93; }
      for (let i = 0; i < 3; i++) c[i] = c[i] < 0 ? 0 : c[i] > 255 ? 255 : c[i];
      // aerial perspective: exponential fog plus low mist pooling on the
      // valley floor; water keeps more of its colour than land. Much
      // lighter than the first pass (was ~43% fog at 1000 m, now ~22%)
      // so the sunset saturation survives into the mid-ground.
      let fogF = (1 - Math.exp(-v.d / (fogDist * 1.05))) * (1 - 0.40 * waterAmt);
      fogF += (1 - sstep(4, 64, h)) * 0.05 * sstep(350, 1200, v.d);
      blendTo(c, P.fog, Math.min(0.82, fogF) * 0.72);
      v.r = c[0]; v.g = c[1]; v.b = c[2];
    }
  }
  // soften facet steps: one neighbour-blur pass over vertex colours, so
  // adjacent cells no longer step hard against each other (that step,
  // plus antialiasing hairlines between fills, read as a wireframe grid)
  const srcC = grid.map(row => row.map(v => [v.r, v.g, v.b]));
  for (let i = 0; i < grid.length; i++) {
    for (let j = 0; j <= cols; j++) {
      const v = grid[i][j];
      const nL = srcC[i][Math.max(0, j - 1)], nR = srcC[i][Math.min(cols, j + 1)];
      const nU = srcC[Math.max(0, i - 1)][j], nD = srcC[Math.min(grid.length - 1, i + 1)][j];
      v.r = v.r * 0.58 + (nL[0] + nR[0] + nU[0] + nD[0]) * 0.105;
      v.g = v.g * 0.58 + (nL[1] + nR[1] + nU[1] + nD[1]) * 0.105;
      v.b = v.b * 0.58 + (nL[2] + nR[2] + nU[2] + nD[2]) * 0.105;
    }
  }
  for (let i = rows.length - 2; i >= 0; i--) {
    for (let j = 0; j < cols; j++) {
      const a = grid[i][j], b = grid[i][j + 1], cc = grid[i + 1][j + 1], d = grid[i + 1][j];
      if (!a.p || !b.p || !cc.p || !d.p) continue;
      const minX = Math.min(a.p.x, b.p.x, cc.p.x, d.p.x), maxX = Math.max(a.p.x, b.p.x, cc.p.x, d.p.x);
      const minY = Math.min(a.p.y, b.p.y, cc.p.y, d.p.y), maxY = Math.max(a.p.y, b.p.y, cc.p.y, d.p.y);
      if (maxX < -30 || minX > W + 30 || maxY < -30 || minY > H + 30) continue; // truly off-screen only
      // Gouraud subdivision: large on-screen cells (the foreground) are
      // split 2x2 / 3x3 with bilinear position+colour interpolation, so
      // colour flows across the mesh instead of stepping cell to cell —
      // that step was the low-poly diamond checkerboard. Small far cells
      // stay one fill. Each sub-quad is inflated ~0.7px about its
      // centroid so neighbours overlap instead of leaving an
      // antialiased hairline seam — no stroke, no wireframe.
      const span = Math.max(maxX - minX, maxY - minY);
      const sub = span > 96 ? 3 : span > 46 ? 2 : 1;
      const at = (u, v) => { // bilinear sample of the quad at (u,v) in [0,1]^2
        const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = u * v, w3 = (1 - u) * v;
        return { x: a.p.x * w0 + b.p.x * w1 + cc.p.x * w2 + d.p.x * w3,
                 y: a.p.y * w0 + b.p.y * w1 + cc.p.y * w2 + d.p.y * w3,
                 r: a.r * w0 + b.r * w1 + cc.r * w2 + d.r * w3,
                 g: a.g * w0 + b.g * w1 + cc.g * w2 + d.g * w3,
                 b: a.b * w0 + b.b * w1 + cc.b * w2 + d.b * w3 };
      };
      for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++) {
        const q = [at(sx / sub, sy / sub), at((sx + 1) / sub, sy / sub),
                   at((sx + 1) / sub, (sy + 1) / sub), at(sx / sub, (sy + 1) / sub)];
        const cx4 = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy4 = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
        ctx.fillStyle = `rgb(${((q[0].r + q[1].r + q[2].r + q[3].r) / 4) | 0},${((q[0].g + q[1].g + q[2].g + q[3].g) / 4) | 0},${((q[0].b + q[1].b + q[2].b + q[3].b) / 4) | 0})`;
        ctx.beginPath();
        q.forEach((pt, k) => {
          const dx = pt.x - cx4, dy = pt.y - cy4, len = Math.hypot(dx, dy) || 1;
          const ex = pt.x + dx / len * 0.7, ey = pt.y + dy / len * 0.7;
          if (k === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
        });
        ctx.closePath(); ctx.fill();
      }
    }
  }

  if (sunPos) { // sunset atmosphere over the mesh: the disc may sit behind a ridge, the light must not
    const pg = ctx.createRadialGradient(sunPos.x, sunPos.y, 10, sunPos.x, sunPos.y, duskValley ? 370 : 220);
    pg.addColorStop(0, duskValley ? 'rgba(255,190,110,0.18)' : 'rgba(255,240,190,0.11)');
    pg.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = pg; ctx.fillRect(0, 0, W, H);
  }
  drawScatter(f, V, fogDist);
  if (f.mode === 'campaign') drawRunway(f, V);
  drawGates(f);
  drawRings(f, V);
  drawClouds(f, V);
  // sunset-poster grade under the plane: corners darken, hero exempt
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.40, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(255,150,80,0)'); vg.addColorStop(0.62, 'rgba(40,16,40,0)');
  vg.addColorStop(1, 'rgba(40,16,40,0.40)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  drawPlane(f);
}

function drawScatter(f, V, fogDist) {
  // pines + valley houses on a deterministic lattice around the course.
  // Every tree is an individual: height, girth, lean, tier count, hue and
  // silhouette all come from its own hash seeds, density follows groves /
  // slope / treeline, and near trees get jagged tier edges with a lit and
  // a shaded half — no more rows of identical triangles.
  const valley = f.sortie.valley;
  const pinePalette = valley === 'snow' ? ['#2c5a4c', '#3d6b5a', '#4a7d68', '#356354']
    : valley === 'meadow' ? ['#1a6334', '#26854e', '#359544', '#5fa336']
    : valley === 'dusk' ? ['#1d4a2c', '#2a5f33', '#235239', '#4d6d2f'] // deep saturated green against the orange walls
    : ['#17452c', '#1f5c36', '#276b38', '#357d33'];
  const roofPalette = ['#b5502f', '#9a4430', '#c46a3d', '#7d4a3a'];
  const pineColorCache = new Map();
  const fogF = z => Math.min(0.80, (1 - Math.exp(-z / (fogDist * 1.05))) * 0.72); // same (lightened) aerial perspective as the terrain

  // one pine at screen (px, py), world height hgt, scale s, seeded by sd.
  // simple = far LOD: two plain tiers, single fill each.
  function pine(px, py, s, hgt, sd, z, simple) {
    const h1 = hash2(sd, 11), h2 = hash2(sd, 23), h3 = hash2(sd, 37), h4 = hash2(sd, 53), h5 = hash2(sd, 71);
    const h = hgt * s, w = h * (0.38 + h1 * 0.24);            // girth varies: spires and umbrellas, fuller canopy
    const lean = (h2 - 0.5) * h * 0.12;                       // apex drifts off the trunk line
    let base = pinePalette[Math.min(3, (h3 * 4) | 0)];
    if (h4 > 0.93 && valley !== 'snow') base = mix(base, '#b8763a', 0.55); // rare autumn tree in the green
    const ff = fogF(z);
    const ckey = base + '|' + ((ff * 15) | 0);                // fog-quantised colour cache: mix() parses strings
    let cols3 = pineColorCache.get(ckey);
    if (!cols3) { cols3 = [mix(mix(base, '#ffe0ae', 0.27), V.fog, ff),   // sun side (east / screen right), warmer
                           mix(mix(base, '#14263e', 0.22), V.fog, ff),
                           mix('#5d4028', V.fog, ff)]; pineColorCache.set(ckey, cols3); }
    const lit = cols3[0], shade = cols3[1];
    ctx.fillStyle = `rgba(24,30,44,${0.20 * (1 - ff)})`;      // long tree shadow: ground contact, poster light
    ctx.beginPath(); ctx.ellipse(px + h * (0.24 + h5 * 0.16), py + 1.5 * s, h * 0.34, Math.max(1.2, h * 0.055), 0, 0, 7); ctx.fill();
    const trunkH = h * (0.08 + h5 * 0.09);
    ctx.fillStyle = cols3[2];
    ctx.fillRect(px - (1.1 + h1 * 1.1) * s, py - trunkH, (2.2 + h1 * 2.2) * s, trunkH + 1);
    const tiers = simple ? 2 : z < 430 ? 4 + (h3 > 0.6 ? 1 : 0) : 3;
    const jagged = !simple && z < 430;
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / tiers;
      const baseY = py - trunkH - h * t * 0.72;               // tier skirt line
      const apexY = baseY - h * (0.52 - t * 0.14) * (0.9 + hash2(sd, tier * 7 + 3) * 0.25);
      const tw = w * (1 - t * 0.62) * (0.88 + hash2(sd, tier * 13 + 5) * 0.28);
      const cx = px + lean * (0.3 + t * 0.7);
      if (simple) {
        ctx.fillStyle = mix(base, V.fog, ff);
        ctx.beginPath(); ctx.moveTo(cx, apexY); ctx.lineTo(cx - tw / 2, baseY); ctx.lineTo(cx + tw / 2, baseY); ctx.fill();
      } else {
        // two halves meeting at the spine; jagged skirt notches near up
        for (const dir of [-1, 1]) {
          ctx.fillStyle = dir < 0 ? shade : lit;
          ctx.beginPath(); ctx.moveTo(cx, apexY);
          if (jagged) {
            const n1 = 0.30 + hash2(sd, tier * 17 + dir + 9) * 0.16, n2 = 0.62 + hash2(sd, tier * 19 + dir + 9) * 0.16;
            ctx.lineTo(cx + dir * tw * 0.5 * n1 * 0.82, apexY + (baseY - apexY) * n1);
            ctx.lineTo(cx + dir * tw * 0.5 * n2 * 0.88, apexY + (baseY - apexY) * n2);
          }
          ctx.lineTo(cx + dir * tw / 2, baseY);
          ctx.lineTo(cx + dir * tw * 0.10, baseY - h * 0.018); // skirt lifts at the spine
          ctx.closePath(); ctx.fill();
        }
      }
    }
    if (valley === 'snow' && h5 > 0.32) {                     // snow cap, not on every tree, never the same size
      const capW = w * (0.16 + h2 * 0.16), capY = py - trunkH - h * (0.86 + h3 * 0.10);
      ctx.fillStyle = `rgba(255,255,255,${0.88 * (1 - ff * 0.7)})`;
      ctx.beginPath(); ctx.moveTo(px + lean, capY - h * 0.14); ctx.lineTo(px + lean - capW, capY); ctx.lineTo(px + lean + capW, capY); ctx.fill();
    }
    if (valley === 'meadow' && h4 > 0.86) {                   // blossom dots at the skirt
      ctx.fillStyle = '#ff8ab0';
      for (let k = 0; k < 3; k++) { ctx.beginPath();
        ctx.arc(px + (hash2(sd, k * 29 + 1) - 0.5) * w, py - (2 + hash2(sd, k * 31 + 2) * 6) * s, Math.max(1.3, 2.2 * s), 0, 7); ctx.fill(); }
    }
  }

  const cell = 46, z0 = Math.floor((f.z + 1900) / cell), z1 = Math.floor((f.z - 1900) / cell);
  const strip = f.mode === 'campaign' && f.course.runway ? f.course.runway : null;
  const onStrip = (x, z) => strip && Math.abs(x) < 58 && z < strip.z + 46 && z > strip.z - strip.len - 46;
  for (let gz = z0; gz >= z1; gz--) {
    for (let gx = -11; gx <= 11; gx++) {
      const r = hash2(gx * 31, gz * 17);
      if (r < 0.04) continue;
      const wx = gx * cell + r * 52 - 26, wz = gz * cell + hash2(gz, gx) * 52;
      const wy = S.terrainHeight(valley, wx, wz);
      // keep the river itself clear, but let trees come down to the bank;
      // keep the strip clear now that the floor is forested again
      const riverX = Math.sin(wz * 0.0026 + 1.2) * 52 + Math.sin(wz * 0.00071) * 34;
      if (wy < 30 && Math.abs(wx - riverX) < 27) continue;
      if (onStrip(wx, wz)) continue;
      const p = proj(wx, wy, wz);
      if (!p || p.z < 105 || p.z > fogDist || p.x < -90 || p.x > W + 90 || p.y < -90 || p.y > H + 130) continue;
      const s = p.s, ff = fogF(p.z);
      const isHouse = Math.abs(wx) < 170 && r > 0.82 && wy < 60;
      // density: groves and clearings from a coarse cluster hash, but the
      // baseline is forest everywhere below the treeline — the old
      // thresholds (floor 0.55, slope clearings 0.42) plus a third of
      // candidates diverted to bushes left the valley floor near-empty
      const grove = hash2(Math.floor(gx / 3) + 40, Math.floor(gz / 3));
      let thresh = 0.03;
      if (wy < 34 && Math.abs(wx) > 90) thresh = grove > 0.62 ? 0.02 : 0.22;
      else if (wy >= 34 && wy < 165) thresh = grove > 0.58 ? 0.0 : grove < 0.18 ? 0.22 : 0.03;
      else if (wy >= 165) thresh = Math.min(0.80, 0.04 + (wy - 165) / 110);
      if (!isHouse && hash2(gx * 57 + 9, gz * 23 + 4) < thresh) continue;
      if (isHouse) {                                          // house, sized and roofed per seed
        const hs = 0.8 + hash2(gx * 3, gz * 5) * 0.55, w = 16 * s * hs, h = 11 * s * hs;
        ctx.fillStyle = `rgba(24,30,44,${0.18 * (1 - ff)})`;
        ctx.beginPath(); ctx.ellipse(p.x + w * 0.42, p.y + 1.5 * s, w * 0.62, Math.max(1.2, h * 0.10), 0, 0, 7); ctx.fill();
        ctx.fillStyle = mix(hash2(gx, gz * 3) > 0.5 ? '#f4e3c2' : '#eeddbe', V.fog, ff);
        ctx.fillRect(p.x - w / 2, p.y - h, w, h);
        ctx.fillStyle = mix(roofPalette[Math.min(3, (hash2(gx * 7, gz) * 4) | 0)], V.fog, ff);
        ctx.beginPath(); ctx.moveTo(p.x - w * 0.62, p.y - h); ctx.lineTo(p.x + (hash2(gz, gx * 9) - 0.5) * w * 0.2, p.y - h * (1.65 + hash2(gx, gz * 11) * 0.35)); ctx.lineTo(p.x + w * 0.62, p.y - h); ctx.fill();
        ctx.fillStyle = '#ffd94d'; ctx.fillRect(p.x - w * 0.22, p.y - h * 0.62, Math.max(1.5, w * 0.16), Math.max(1.5, h * 0.22)); // lit window
      } else if (valley === 'gorge') {                        // cactus / red rock, arms and height per seed
        const sd = gx * 131 + gz * 17, h = (13 + hash2(sd, 3) * 17) * s, arm = hash2(sd, 5) > 0.5 ? 1 : -1;
        ctx.fillStyle = mix(hash2(sd, 7) > 0.4 ? '#3d7d4a' : '#4a8a52', V.fog, ff);
        ctx.fillRect(p.x - 2.2 * s, p.y - h, 4.4 * s, h);
        ctx.fillRect(p.x + arm * 2 * s, p.y - h * (0.55 + hash2(sd, 9) * 0.2), arm * 6 * s, 3 * s);
        if (hash2(sd, 13) > 0.45) ctx.fillRect(p.x - arm * 8 * s, p.y - h * 0.72, arm * 6 * s, 3 * s);
      } else if ((r < 0.17 && wy < 110) || wy >= 235) {       // bush / boulder detail (all that grows above the treeline)
        const sd = gx * 41 + gz * 7, bs = 0.7 + hash2(sd, 3) * 0.8;
        if (wy < 235 && hash2(gx * 7, gz * 13) > 0.28) {
          const bankBush = Math.abs(wx - riverX) < 62 && wy < 34; // round willow-green canopy by the water
          ctx.fillStyle = mix(bankBush ? '#4a8a4a' : valley === 'dusk' ? '#7d6a35' : '#2f7d4a', V.fog, ff);
          ctx.beginPath(); ctx.ellipse(p.x, p.y - 3.4 * s * bs, 7.5 * s * bs, (bankBush ? 6.0 : 4.6) * s * bs, 0, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,240,200,0.35)';
          ctx.beginPath(); ctx.ellipse(p.x - 2.4 * s * bs, p.y - 5.4 * s * bs, 3.4 * s * bs, 2 * s * bs, 0, 0, 7); ctx.fill();
        } else {
          ctx.fillStyle = mix(mix('#8d8578', V.mid, 0.45), V.fog, ff);
          ctx.beginPath(); ctx.moveTo(p.x - 5.6 * s * bs, p.y); ctx.lineTo(p.x - 1.6 * s * bs, p.y - 6.2 * s * bs);
          ctx.lineTo(p.x + 3.2 * s * bs, p.y - 5 * s * bs); ctx.lineTo(p.x + 6 * s * bs, p.y); ctx.closePath(); ctx.fill();
        }
      } else {                                                // pine (+ grove satellites for forest texture)
        const sd = gx * 131 + gz * 17;
        const shrink = 1 - Math.min(0.38, Math.max(0, (wy - 150) / 260)); // treeline trees grow stunted
        const hgt = (23 + Math.pow(hash2(sd, 1), 1.35) * 42) * shrink; // mean ~41 (was ~30), still wide per-tree spread
        if (grove > 0.50 && wy > 16 && p.z > 260 && p.z < 1900) {
          for (let k = 0; k < 3; k++) {                       // satellite pines fill the grove, far LOD
            const ox = (k - 1 || 1) * (18 + hash2(sd, k * 3 + 21) * 22), oz = (hash2(sd, k * 5 + 22) - 0.5) * 60;
            const sx2 = wx + ox, sz2 = wz + oz, sy2 = S.terrainHeight(valley, sx2, sz2);
            const riverX2 = Math.sin(sz2 * 0.0026 + 1.2) * 52 + Math.sin(sz2 * 0.00071) * 34;
            if ((sy2 < 30 && Math.abs(sx2 - riverX2) < 24) || onStrip(sx2, sz2)) continue;
            const q = proj(sx2, sy2, sz2);
            if (q && q.z > 105 && q.x > -60 && q.x < W + 60)
              pine(q.x, q.y, q.s, hgt * (0.62 + hash2(sd, k * 7 + 23) * 0.42), sd + k * 977 + 5, q.z, true);
          }
        }
        pine(p.x, p.y, s, hgt, sd, p.z, p.z > 950);
      }
    }
  }
  // lighthouse on the coast
  if (f.sortie.valley === 'coast') {
    const lx = 258, lz = (f.course.runway ? f.course.runway.z - 130 : -1500), ly = S.terrainHeight('coast', lx, lz);
    const p = proj(lx, ly, lz), top = proj(lx, ly + 46, lz);
    if (p && top) {
      const wB = Math.min(46, 17 * p.s), wT = wB * 0.52; // tapered tower, capped: never a billboard pole
      ctx.fillStyle = '#6e6257'; // rock plinth the tower stands on
      ctx.beginPath(); ctx.moveTo(p.x - wB * 0.95, p.y + 10 * p.s); ctx.lineTo(p.x - wB * 0.62, p.y - 4 * p.s);
      ctx.lineTo(p.x + wB * 0.62, p.y - 4 * p.s); ctx.lineTo(p.x + wB * 0.95, p.y + 10 * p.s); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#f7f2e6' : '#c33d2e';
        const y0 = p.y - (p.y - top.y) * i / 4, y1 = p.y - (p.y - top.y) * (i + 1) / 4;
        const wa = wB + (wT - wB) * i / 4, wb = wB + (wT - wB) * (i + 1) / 4;
        ctx.beginPath(); ctx.moveTo(p.x - wa / 2, y0 + (i === 0 ? 22 * p.s : 0)); ctx.lineTo(p.x - wb / 2, y1);
        ctx.lineTo(p.x + wb / 2, y1); ctx.lineTo(p.x + wa / 2, y0 + (i === 0 ? 22 * p.s : 0)); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#33414f'; ctx.fillRect(top.x - wT * 0.85, top.y - 5 * p.s, wT * 1.7, 5 * p.s); // gallery deck
      ctx.fillStyle = '#ffe98a'; ctx.fillRect(top.x - wT * 0.34, top.y - 17 * p.s, wT * 0.68, 12 * p.s); // lamp room
      ctx.strokeStyle = '#33414f'; ctx.lineWidth = Math.max(1.2, 1.4 * p.s);
      ctx.strokeRect(top.x - wT * 0.34, top.y - 17 * p.s, wT * 0.68, 12 * p.s);
      ctx.fillStyle = '#33414f';
      ctx.beginPath(); ctx.moveTo(top.x - wT * 0.62, top.y - 17 * p.s); ctx.lineTo(top.x, top.y - 30 * p.s); ctx.lineTo(top.x + wT * 0.62, top.y - 17 * p.s); ctx.fill(); // cap roof
    }
  }
}

function drawRunway(f, V) {
  const rw = f.course.runway;
  for (let i = 0; i < 10; i++) { // segmented so the strip survives corners passing behind the camera
    const za = rw.z - i * (rw.len / 10), zb = rw.z - (i + 1) * (rw.len / 10);
    poly([proj(rw.x - rw.wid / 2, 2, za), proj(rw.x + rw.wid / 2, 2, za),
          proj(rw.x + rw.wid / 2, 2, zb), proj(rw.x - rw.wid / 2, 2, zb)], '#3d434c'); // fill only: per-segment stroke read as piano-key rungs
  }
  for (const sx of [-rw.wid / 2, rw.wid / 2]) { // two long cream edge lines, threshold to far end
    ctx.strokeStyle = 'rgba(245,242,228,0.95)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.beginPath(); // bold edges: the strip must read from final-approach distance, not just overhead
    let started = false;
    for (let i = 0; i <= 10; i++) { const p = proj(rw.x + sx, 2.2, rw.z - i * (rw.len / 10)); if (!p) continue;
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y); }
    ctx.stroke();
  }
  // centreline dashes + threshold bars
  for (let i = 0; i < 9; i++) {
    const z = rw.z - 30 - i * 44;
    poly([proj(-3.4, 2.4, z), proj(3.4, 2.4, z), proj(3.4, 2.4, z - 22), proj(-3.4, 2.4, z - 22)], '#f5f2e4');
  }
  for (let i = -3; i <= 3; i++) {
    if (!i) continue;
    poly([proj(i * 6 - 1.6, 2.4, rw.z - 4), proj(i * 6 + 1.6, 2.4, rw.z - 4),
          proj(i * 6 + 1.6, 2.4, rw.z - 34), proj(i * 6 - 1.6, 2.4, rw.z - 34)], '#ffffff');
  }
  // edge lights + hangar + windsock
  for (let i = 0; i <= 10; i++) {
    const z = rw.z - i * (rw.len / 10);
    for (const sx of [-rw.wid / 2 - 3, rw.wid / 2 + 3]) {
      const p = proj(sx, 3.5, z); if (!p) continue;
      ctx.fillStyle = '#ffd94d'; ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(7, Math.max(4.2, 3.2 * p.s)), 0, 7); ctx.fill(); ctx.shadowBlur = 0; // capped: near lights glow, never balloon
    }
  }
  for (let i = 0; i < 5; i++) { // centreline approach lights marching to the threshold
    if (rw.z + 22 + i * 34 > f.z - 135) continue; // never giant orbs under the nose
    const p = proj(0, 4, rw.z + 22 + i * 34); if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff5c4d'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(6, Math.max(3.4, 2.8 * p.s)), 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    if (i === 1) for (const sx of [-14, 14]) { const q = proj(sx, 4, rw.z + 22 + i * 34); if (q) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(q.x, q.y, Math.min(5, Math.max(3, 2.6 * q.s)), 0, 7); ctx.fill(); } }
  }
  const hp = proj(-154, 0, rw.z - 185), ht = proj(-154, 36, rw.z - 185); // clear of the strip edge
  if (hp && ht) {
    const w = 80 * hp.s;
    ctx.fillStyle = '#8a4b34'; ctx.fillRect(hp.x - w / 2, ht.y, w, hp.y - ht.y);
    ctx.fillStyle = '#4a2c1e'; ctx.fillRect(hp.x - w * 0.30, ht.y + (hp.y - ht.y) * 0.34, w * 0.60, (hp.y - ht.y) * 0.66); // hangar door
    ctx.strokeStyle = 'rgba(247,232,200,0.5)'; ctx.lineWidth = Math.max(1, hp.s);
    for (let i = 1; i < 4; i++) { const dy = ht.y + (hp.y - ht.y) * (0.34 + i * 0.165);
      ctx.beginPath(); ctx.moveTo(hp.x - w * 0.30, dy); ctx.lineTo(hp.x + w * 0.30, dy); ctx.stroke(); }
    ctx.fillStyle = '#5d3222'; ctx.beginPath();
    ctx.moveTo(hp.x - w * 0.58, ht.y); ctx.lineTo(hp.x, ht.y - 20 * hp.s); ctx.lineTo(hp.x + w * 0.58, ht.y); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,170,0.28)'; // lit roof slope
    ctx.beginPath(); ctx.moveTo(hp.x, ht.y - 20 * hp.s); ctx.lineTo(hp.x + w * 0.58, ht.y); ctx.lineTo(hp.x, ht.y); ctx.fill();
    ctx.fillStyle = '#ffd94d'; // lit side windows
    for (const wx of [-0.42, 0.36]) ctx.fillRect(hp.x + w * wx, ht.y + (hp.y - ht.y) * 0.42, Math.max(2, w * 0.07), Math.max(2, (hp.y - ht.y) * 0.16));
    if (hp.s > 0.42) { // lettering only when close enough to read — no occluded micro-text
      ctx.fillStyle = '#f7e8c8'; ctx.font = `900 ${Math.max(10, 14 * hp.s)}px Arial`; ctx.textAlign = 'center';
      ctx.fillText('POST', hp.x, ht.y + (hp.y - ht.y) * 0.26);
    }
  }
  const wp = proj(52, 0, rw.z - 60), wt = proj(52, 26, rw.z - 60);
  // the sock streams downwind in world space (gusts can reverse it):
  // it used to point screen-right whatever the wind was doing
  const ws = proj(52 + ((f.windEff || 0) >= 0 ? 22 : -22), 22, rw.z - 60);
  if (wp && wt && ws) {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = Math.max(1.5, 1.2 * wp.s);
    ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wt.x, wt.y); ctx.stroke();
    const fl = Math.sin(tGlobal * 6) * 3 * wp.s;
    ctx.fillStyle = '#e8762c'; ctx.beginPath();
    ctx.moveTo(wt.x, wt.y); ctx.lineTo(ws.x, ws.y + fl); ctx.lineTo(wt.x, wt.y + 9 * wp.s); ctx.fill();
  }
  // approach beacon column so the strip reads from far off; fades out on
  // final approach, where the strip itself is the landmark (no laser line)
  const bp = proj(0, 90, rw.z - 60);
  const beaconA = Math.max(0, Math.min(1, (f.z - rw.z - 420) / 700));
  if (bp && beaconA > 0.02) {
    const grad = ctx.createLinearGradient(0, bp.y, 0, H);
    grad.addColorStop(0, `rgba(255,217,77,${0.5 * beaconA})`); grad.addColorStop(1, 'rgba(255,217,77,0)');
    ctx.fillStyle = grad; ctx.fillRect(bp.x - 3, bp.y, 6, H - bp.y);
  }
}

function ringCircle(r, scale) {
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2;
    pts.push(proj(r.x + Math.cos(a) * r.r * (scale || 1), r.y + Math.sin(a) * r.r * (scale || 1), r.z));
  }
  return pts;
}
function drawRings(f, V) {
  const next = f.course.rings.find(r => !r.hit && !r.missed);
  // threaded/missed rings only flash as you pass, never loom over gates/HUD;
  // far rings paint first so the near ring draws over them (the sort used
  // to sit inside the comment and never ran)
  const sorted = f.course.rings.filter(r => Math.abs(r.z - f.z) < (f.refits.includes('lamp') ? 2600 : 1900) && (!(r.hit || r.missed) || Math.abs(r.z - f.z) < 60))
    .sort((a, b) => Math.abs(b.z - f.z) - Math.abs(a.z - f.z));
  for (const r of sorted) {
    const c = proj(r.x, r.y, r.z); if (!c) continue;
    const isNext = r === next;
    const pulse = isNext ? 1 + Math.sin(tGlobal * 4) * 0.045 : 1;
    const pts = ringCircle(r, pulse);
    if (pts.some(p => !p)) continue;
    const col = r.hit ? '#57d977' : r.missed ? 'rgba(160,160,160,0.55)' : r.gold ? '#ffb400' : isNext ? '#ffcf3f' : (r.bonus ? '#ff8a5c' : '#2fd4c4');
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, (isNext ? 3.4 : 2.2) * c.s);
    const gateNear0 = f.course.gates.some(g => !g.taken && g.z < f.z && g.z > f.z - 750);
    ctx.globalAlpha = isNext ? (gateNear0 ? 0.22 : 1) : gateNear0 ? 0.07 : Math.min(1, Math.max(0.10, 0.52 - (f.z - r.z) / 1600)); // at a fork, far rings must not glow as a third choice // near a fork the gates are the story, the mail ring waits
    ctx.shadowColor = col; ctx.shadowBlur = isNext ? 22 : 8; ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    // balloon holding the ring up
    const bp = proj(r.x, r.y + r.r + 31, r.z); // basket hangs clear above the ring's mouth, never plugging the hole you aim through
    const gateNear = f.course.gates.some(g => !g.taken && g.z < f.z && g.z > f.z - 750);
    if (bp && !r.hit && isNext && !gateNear) { // one balloon: the target. Far/gate-screen balloons are clutter
      const bs = isNext ? 1 : 0.55;
      const brx = Math.min(22, 9 * c.s + 3) * bs, bry = Math.min(20, 8.4 * c.s + 3) * bs; // round envelope, capped: a balloon, not a red rocket — and never wider than the ring it marks
      ctx.strokeStyle = 'rgba(60,50,40,0.65)'; ctx.lineWidth = Math.max(1, c.s);
      ctx.beginPath(); ctx.moveTo(c.x - 6, c.y - r.r * c.s); ctx.lineTo(bp.x - brx * 0.38, bp.y + bry + 4);
      ctx.moveTo(c.x + 6, c.y - r.r * c.s); ctx.lineTo(bp.x + brx * 0.38, bp.y + bry + 4); ctx.stroke(); // twin rigging lines
      ctx.fillStyle = isNext ? '#e8452c' : '#3a7bd5';
      ctx.beginPath(); ctx.ellipse(bp.x, bp.y, brx, bry, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(247,242,230,0.92)'; // cream gore stripes
      for (const go of [-0.52, 0, 0.52]) { ctx.beginPath(); ctx.ellipse(bp.x + brx * go, bp.y, brx * (go ? 0.17 : 0.24), bry * (go ? 0.86 : 0.98), 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(bp.x - brx * 0.42, bp.y - bry * 0.38, brx * 0.20, bry * 0.30, -0.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#8a6b42'; // little mail basket under the envelope
      ctx.beginPath(); ctx.moveTo(bp.x - brx * 0.48, bp.y + bry + 4); ctx.lineTo(bp.x + brx * 0.48, bp.y + bry + 4);
      ctx.lineTo(bp.x + brx * 0.34, bp.y + bry + 4 + bry * 0.52); ctx.lineTo(bp.x - brx * 0.34, bp.y + bry + 4 + bry * 0.52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f7e8c8'; ctx.font = `900 ${Math.max(9, brx * 0.62)}px Arial`; ctx.textAlign = 'center';
      ctx.fillText('✉', bp.x, bp.y + bry + 4 + bry * 0.40); // mail basket, labelled
    }
    // star marks a gold ring still to come; the target ring has the balloon
    // (a giant star stamped over the balloon was pure clutter up close)
    if (r.gold && !r.hit && !isNext && f.z - r.z < 460) { ctx.fillStyle = '#ffb400'; ctx.font = `900 ${Math.min(30, Math.max(13, 22 * c.s))}px Arial`; ctx.textAlign = 'center'; ctx.fillText('★', c.x, c.y - r.r * c.s - 8); }
    if (r.hit) {
      ctx.fillStyle = '#57d977'; ctx.font = `900 ${Math.max(14, 26 * c.s)}px Arial`; ctx.textAlign = 'center';
      ctx.fillText('✓', c.x, c.y + 9 * c.s);
    }
    if (isNext) { // light column (far only — up close it reads as a pole) + distance tag
      const dist = Math.round(Math.hypot(f.x - r.x, f.y - r.y, f.z - r.z));
      const colA = Math.max(0, Math.min(1, (dist - 300) / 500));
      if (colA > 0.02) {
        const grad = ctx.createLinearGradient(0, c.y, 0, H);
        grad.addColorStop(0, `rgba(255,207,63,${0.35 * colA})`); grad.addColorStop(1, 'rgba(255,207,63,0)');
        ctx.fillStyle = grad; ctx.fillRect(c.x - 2.5, c.y, 5, H - c.y);
      }
      ctx.font = '800 15px Arial'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,34,0.72)';
      const label = 'MAIL RING · ' + dist + ' m'; if (dist < 270 || gateNear) { /* too close: ring speaks for itself */ } else {
      const tw = ctx.measureText(label).width + 18;
      roundRect(c.x - tw / 2, c.y + r.r * c.s + 14, tw, 24, 12); ctx.fill();
      ctx.fillStyle = '#ffdf7e'; ctx.fillText(label, c.x, c.y + r.r * c.s + 31); }
    }
  }
}
function drawGates(f) {
  for (const g of f.course.gates) {
    if (g.taken || g.z > f.z - 12 || f.z - g.z > 780) continue; // only the fork you are approaching; gates stay visible until you fly through them (60 m pop-out read as vanishing)
    // fork ribbons: two dashed lines diverging from your nose to the gates,
    // so the choice reads as a fork in the road, not two floating rings
    const forkYs = Math.min(W, H) / 620 * (1 + f.pitch * (f.pitch < 0 ? 0.95 : 0.42));
    const fork = f.z - g.z > 320 ? { x: W / 2 + 63 * forkYs * Math.sin(f.bank * 0.9), y: H * 0.60 - f.pitch * 46 - 63 * forkYs * Math.cos(f.bank * 0.9) } : null; // ribbons fork from your own prop hub
    for (const [key, col, rgb, label] of [['ridge', '#ff8a5c', '255,138,92', 'RIDGE · +2 RINGS'], ['river', '#2fd4c4', '47,212,196', 'RIVER · +' + (f.refits.includes('map') ? 30 : 20) + 's FOG']]) {
      const gate = g[key];
      const pts = ringCircle({ x: gate.x, y: gate.y, z: g.z, r: gate.r });
      if (pts.some(p => !p)) continue;
      const gc = proj(gate.x, gate.y, g.z);
      if (gc) { // light column gate→ground: the ridge gate stands on the ridge, the river gate over the river — not two floating rings
        const gp = proj(gate.x, S.terrainHeight(f.sortie.valley, gate.x, g.z) + 2, g.z);
        if (gp && gp.y > gc.y + 24) {
          const colW = Math.max(14, gate.r * gc.s * 0.85);
          const grad = ctx.createLinearGradient(0, gc.y, 0, gp.y);
          grad.addColorStop(0, `rgba(${rgb},0.20)`); grad.addColorStop(1, `rgba(${rgb},0.02)`);
          ctx.fillStyle = grad; ctx.fillRect(gc.x - colW / 2, gc.y, colW, gp.y - gc.y);
          ctx.fillStyle = `rgba(${rgb},0.30)`;
          ctx.beginPath(); ctx.ellipse(gp.x, gp.y, colW * 0.72, Math.max(3, colW * 0.16), 0, 0, 7); ctx.fill();
        }
      }
      if (fork && gc) {
        const rim = Math.min(1, (gate.r * gc.s * 0.9) / Math.max(1, Math.hypot(fork.x - gc.x, fork.y - gc.y)));
        const ex = gc.x + (fork.x - gc.x) * rim, ey = gc.y + (fork.y - gc.y) * rim;
        ctx.save(); ctx.setLineDash([11, 8]); ctx.lineCap = 'round';
        for (const [stroke, lw, alpha] of [['rgba(16,24,34,0.40)', 8, 1], [col, 4.8, 0.95]]) { // dark halo: dashed colour alone washed out on green slopes; slimmer: fat dashes read as sausages
          ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.globalAlpha = alpha;
          ctx.beginPath(); ctx.moveTo(fork.x, fork.y);
          ctx.quadraticCurveTo((fork.x + gc.x) / 2, Math.min(fork.y, gc.y) - 54, ex, ey); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.closePath(); ctx.fillStyle = col; ctx.globalAlpha = 0.11; ctx.fill(); ctx.globalAlpha = 1; // sheer tint: a solid disc read as a UI button
      ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.stroke(); ctx.shadowBlur = 0;
      const c = proj(gate.x, gate.y + gate.r + 16, g.z);
      if (c) {
        // labels pushed outward in screen space so the two lines never collide
        const lx = c.x + (key === 'ridge' ? -24 : 24), ly = c.y - 14; // near-centred: label belongs to its gate
        ctx.font = '900 18px Arial'; ctx.textAlign = 'center';
        const tw = ctx.measureText(label).width + 32;
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.7; // leader whispers; the label does the talking
        ctx.beginPath(); ctx.moveTo(c.x, c.y + 6); ctx.lineTo(lx, ly + 16); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(20,26,34,0.82)'; roundRect(lx - tw / 2, ly - 17, tw, 30, 15); ctx.fill();
        ctx.fillStyle = col; ctx.fillText(label, lx, ly + 4);
      }
      if (gc) { const bt = key === 'ridge' ? '+2' : '+' + (f.refits.includes('map') ? 30 : 20) + 's';
        ctx.fillStyle = 'rgba(16,24,34,0.46)'; ctx.beginPath(); ctx.arc(gc.x, gc.y, 19, 0, 7); ctx.fill(); // small translucent disc: bargain reads, gate stays a ring not a button
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.font = '900 21px Arial'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
        ctx.fillText(bt, gc.x, gc.y + 7); } // the bargain inside the gate itself (Map-aware, like the label)
    }
    const mid = proj(0, 282, g.z); // clear of the ridge label
    if (mid) {
      ctx.font = '900 21px Arial'; ctx.textAlign = 'center'; // the decision is the headline of this screen, not a caption
      ctx.fillStyle = 'rgba(20,26,34,0.82)';
      const t = 'CHOOSE YOUR LINE'; const tw = ctx.measureText(t).width + 34;
      roundRect(mid.x - tw / 2, mid.y - 19, tw, 36, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,77,0.55)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillText(t, mid.x, mid.y + 7);
    }
  }
}
function drawClouds(f, V) {
  // cloud shadows + clouds are anchored to a world lattice: positions
  // used to be plane-relative, so the sky travelled with you and never
  // passed overhead. Each cloud wraps one lattice period ahead.
  for (let i = 0; i < 7; i++) {
    const off = (i * 911 + 600) % 2600;
    const cz = Math.floor((f.z - off) / 2600) * 2600 + off, cx = Math.sin(i * 7.3) * 420;
    const p = proj(cx, S.terrainHeight(f.sortie.valley, cx, cz) + 3, cz);
    if (p && p.y > H * 0.44) { ctx.fillStyle = 'rgba(30,40,70,0.08)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 68 * p.s + 12, 16 * p.s + 4, 0, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(30,30,50,0.38)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const bx = W * 0.72 + Math.sin(tGlobal * 0.7 + i) * 26 + (i % 3) * 34, by = H * 0.20 + Math.floor(i / 3) * 22 + Math.sin(tGlobal * 6 + i * 2) * 3;
    const flap = Math.sin(tGlobal * 9 + i * 1.7) * 5;
    ctx.beginPath(); ctx.moveTo(bx - 9, by - flap); ctx.quadraticCurveTo(bx - 4, by + 2, bx, by);
    ctx.quadraticCurveTo(bx + 4, by + 2, bx + 9, by - flap); ctx.stroke(); // two wings, centre dip
  }
  for (let i = 0; i < 17; i++) {
    const off = (i * 733 + 400) % 3200;
    const cz = Math.floor((f.z + 200 - off) / 3200) * 3200 + off;
    const cx = Math.sin(i * 12.9898) * 760, cy = 265 + (i % 5) * 46;
    const p = proj(cx, cy, cz);
    if (!p || p.x < -260 || p.x > W + 260 || p.y < 118 || p.y > H * 0.42) continue; // sky only: never plates on the mountains, never under the HUD
    const s = Math.min(64, Math.max(0.4, p.s * 22));
    ctx.fillStyle = 'rgba(255,244,230,0.40)';
    for (const [ox, oy, r] of [[0, 0, 1], [-0.9, 0.18, 0.72], [0.95, 0.15, 0.78], [0.2, -0.35, 0.66]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.5, r * s, r * s * 0.42, 0, 0, 7); ctx.fill();
    }
  }
  // fog wall creeping behind/below as the clock runs down
  const fogAmt = Math.max(0, 1 - f.fogLeft / 45);
  if (fogAmt > 0.25) {
    const grad = ctx.createLinearGradient(0, H * (1 - fogAmt * 0.55), 0, H);
    grad.addColorStop(0, 'rgba(240,246,250,0)'); grad.addColorStop(1, `rgba(240,246,250,${0.55 * fogAmt})`);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  }
}

// ------------------------------------------------------------- the plane (screen-space, big)
function drawPlane(f) {
  // soft shadow on the terrain below — altitude you can feel
  const gy = S.terrainHeight(f.sortie.valley, f.x, f.z - 30);
  const sp = proj(f.x, gy + 2, f.z - 30);
  if (sp) { const a = Math.max(0.08, 0.34 - (f.y - gy) / 650);
    ctx.fillStyle = `rgba(20,30,50,${a})`; ctx.beginPath();
    ctx.ellipse(sp.x - 22 * sp.s, sp.y, 72 * sp.s + 18, 13 * sp.s + 4, 0, 0, 7); ctx.fill(); }
  const cx = W / 2, cy = H * 0.60 + Math.sin(tGlobal * 2.1) * 3 - f.pitch * 46;
  const sc = Math.min(W, H) / 535; // hero scale: wingspan ~40% of frame
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.bank * 0.9); // bank>0 rolls right, into the turn
  // nose-down foreshortens hard (we see the top of her, tail nearest):
  // a dive must read from the silhouette alone, before any banner
  ctx.scale(sc, sc * Math.max(0.52, 1 + f.pitch * (f.pitch < 0 ? 0.95 : 0.42))); // floor: deep dive never flattens to a sticker // dive foreshortens hard: tail up, nose away-down
  const thrust = f.thrust || 0;
  // ---- wings: airfoil planform with thickness, ailerons, panel seams ----
  const sweep = Math.max(0, -f.pitch) * 46; // wings rake back in a dive
  const wing = (dir) => {
    ctx.save(); // dihedral: tips rise toward the viewer, span/chord trimmed so she is a plane, not a red board
    ctx.translate(0, 8); ctx.transform(0.93, -dir * 0.085, 0, 0.94, 0, 0); ctx.translate(0, -8);
    const plan = (dy) => { // tapered, rounded tip, slightly concave trailing edge
      ctx.beginPath();
      ctx.moveTo(dir * 13, -25 + dy);
      ctx.quadraticCurveTo(dir * 104, -17 + sweep * 0.55 + dy, dir * 178, -3 + sweep + dy);
      ctx.quadraticCurveTo(dir * 203, 8 + sweep + dy, dir * 197, 30 + sweep + dy);
      ctx.quadraticCurveTo(dir * 192, 43 + sweep + dy, dir * 168, 42 + sweep * 0.94 + dy);
      ctx.quadraticCurveTo(dir * 96, 39 + sweep * 0.55 + dy, dir * 17, 40 + dy);
      ctx.closePath();
    };
    plan(5); ctx.fillStyle = 'rgba(74,20,14,0.55)'; ctx.fill(); // underside thickness peeking at trailing edge/tip
    const wg = ctx.createLinearGradient(0, -26, 0, 48 + sweep);
    wg.addColorStop(0, '#d84c36'); wg.addColorStop(0.45, '#bc3828'); wg.addColorStop(1, '#8c271c');
    plan(0); ctx.fillStyle = wg; ctx.fill();
    ctx.save(); plan(0); ctx.clip();
    // sunlit leading-edge band + shaded trailing third: camber, not a flat board
    ctx.strokeStyle = 'rgba(255,214,170,0.52)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dir * 16, -23); ctx.quadraticCurveTo(dir * 104, -15 + sweep * 0.55, dir * 182, -1 + sweep); ctx.stroke();
    ctx.fillStyle = 'rgba(66,14,10,0.20)';
    ctx.beginPath(); ctx.moveTo(dir * 14, 24); ctx.quadraticCurveTo(dir * 100, 27 + sweep * 0.6, dir * 198, 30 + sweep);
    ctx.lineTo(dir * 198, 52 + sweep); ctx.lineTo(dir * 14, 52); ctx.closePath(); ctx.fill();
    // rib bays alternate light/shade so the surface breaks into segments
    const bayY = (x) => [-24 + (x - 13) * 0.125 + sweep * (x / 200), 40 + sweep * (x / 220)];
    [[24, 52], [52, 84], [84, 116], [116, 146], [146, 178]].forEach(([x0, x1], i) => {
      const [t0, b0] = bayY(x0), [t1, b1] = bayY(x1);
      ctx.fillStyle = i % 2 ? 'rgba(255,196,150,0.10)' : 'rgba(64,14,10,0.13)';
      ctx.beginPath(); ctx.moveTo(dir * x0, t0); ctx.lineTo(dir * x1, t1);
      ctx.lineTo(dir * x1, b1); ctx.lineTo(dir * x0, b0); ctx.closePath(); ctx.fill();
    });
    // spar shadow band + highlight above it: the airfoil crown
    ctx.strokeStyle = 'rgba(70,16,10,0.20)'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dir * 18, 4); ctx.quadraticCurveTo(dir * 100, 6 + sweep * 0.55, dir * 186, 13 + sweep); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,180,0.30)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(dir * 18, -6); ctx.quadraticCurveTo(dir * 100, -4 + sweep * 0.55, dir * 186, 4 + sweep); ctx.stroke();
    // flap + aileron surfaces sit darker than the fixed wing, hinge gap in shadow
    ctx.fillStyle = 'rgba(66,15,10,0.30)';
    ctx.beginPath(); ctx.moveTo(dir * 24, 25); ctx.lineTo(dir * 104, 27 + sweep * 0.55);
    ctx.lineTo(dir * 104, 42 + sweep * 0.5); ctx.lineTo(dir * 24, 41); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(dir * 112, 26 + sweep * 0.6);
    ctx.quadraticCurveTo(dir * 156, 28 + sweep * 0.85, dir * 192, 31 + sweep);
    ctx.lineTo(dir * 190, 45 + sweep); ctx.quadraticCurveTo(dir * 150, 42 + sweep * 0.8, dir * 112, 41 + sweep * 0.55);
    ctx.closePath(); ctx.fill();
    // cream tip band following the taper, with a thin postal-red stripe inboard
    ctx.fillStyle = 'rgba(247,240,222,0.94)';
    ctx.beginPath(); ctx.moveTo(dir * 170, -4 + sweep * 0.92); ctx.lineTo(dir * 206, 2 + sweep);
    ctx.lineTo(dir * 206, 50 + sweep); ctx.lineTo(dir * 174, 44 + sweep * 0.94); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(140,39,28,0.85)'; ctx.fillRect(dir > 0 ? 164 : -170, -8 + sweep * 0.9, 6, 58);
    ctx.fillStyle = 'rgba(90,40,20,0.13)'; // grime wash over the tip so it is painted metal, not a sticker
    ctx.beginPath(); ctx.moveTo(dir * 170, -4 + sweep * 0.92); ctx.lineTo(dir * 206, 2 + sweep);
    ctx.lineTo(dir * 206, 50 + sweep); ctx.lineTo(dir * 174, 44 + sweep * 0.94); ctx.closePath(); ctx.fill();
    // flap (root) + aileron (outer) hinge lines and end gaps
    ctx.strokeStyle = 'rgba(48,10,8,0.75)'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(dir * 24, 25); ctx.lineTo(dir * 104, 27 + sweep * 0.55); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dir * 112, 26 + sweep * 0.6); ctx.quadraticCurveTo(dir * 156, 28 + sweep * 0.85, dir * 190, 31 + sweep); ctx.stroke();
    ctx.lineWidth = 1.4;
    for (const gx of [104, 112, 188]) { const gy = 26 + sweep * (gx / 210);
      ctx.beginPath(); ctx.moveTo(dir * gx, gy); ctx.lineTo(dir * gx, gy + 15); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(62,14,10,0.38)'; // trim tab on the aileron
    ctx.strokeRect(dir > 0 ? 146 : -172, 31 + sweep * 0.78, 26, 9);
    // rib / panel seams running chordwise
    ctx.strokeStyle = 'rgba(70,18,12,0.30)'; ctx.lineWidth = 1.3;
    for (const px of [52, 84, 116, 146]) {
      const ty = -24 + (px - 13) * 0.125 + sweep * (px / 200), by = 40 + sweep * (px / 220);
      ctx.beginPath(); ctx.moveTo(dir * px, ty); ctx.quadraticCurveTo(dir * (px + 3), (ty + by) / 2, dir * px, by); ctx.stroke();
    }
    // rivet rows along the spar and the hinge line
    ctx.fillStyle = 'rgba(60,16,10,0.42)';
    for (let i = 0; i < 12; i++) { const rx = 34 + i * 13.5;
      ctx.beginPath(); ctx.arc(dir * rx, -13 + i * 1.55 + sweep * (rx / 200), 1.35, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(dir * rx, 21 + i * 0.75 + sweep * (rx / 210), 1.2, 0, 7); ctx.fill(); }
    // weather streaks blown back over the paint
    ctx.fillStyle = 'rgba(70,34,18,0.10)';
    for (const [sx, sy, ln] of [[58, 2, 30], [96, -4, 38], [138, 6, 30], [76, 14, 24]]) {
      ctx.beginPath(); ctx.ellipse(dir * sx, sy + sweep * (sx / 200), ln, 3.2, dir * 0.10, 0, 7); ctx.fill(); }
    // muted roundel: cream ring, deep blue, small red centre — painted on, weathered
    const rcx = dir * 156, rcy = 13 + sweep * 0.62;
    ctx.fillStyle = 'rgba(244,236,216,0.92)'; ctx.beginPath(); ctx.arc(rcx, rcy, 12.5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(38,62,86,0.94)'; ctx.beginPath(); ctx.arc(rcx, rcy, 8.6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(176,52,38,0.94)'; ctx.beginPath(); ctx.arc(rcx, rcy, 3.6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,18,0.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(rcx, rcy, 12.5, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(150,60,36,0.20)'; // paint wear flecks over the roundel
    for (const [fx, fy] of [[-6, -4], [5, 6], [8, -6], [-3, 8]]) {
      ctx.beginPath(); ctx.arc(rcx + fx, rcy + fy, 1.7, 0, 7); ctx.fill(); }
    if (dir > 0) { // stencil registration along the spar
      ctx.save(); ctx.translate(106, 10 + sweep * 0.35); ctx.rotate(0.04); // whole word clear of fuselage, fairing and mail pannier
      ctx.font = '900 15px Arial'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(64,16,10,0.45)'; ctx.fillText('POST-1', 0, 6.5);
      ctx.fillStyle = 'rgba(250,243,226,0.94)'; ctx.fillText('POST-1', 0, 5); ctx.restore();
    }
    ctx.restore();
    plan(0); ctx.strokeStyle = 'rgba(66,18,12,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    // navigation lamp at the tip: red port, green starboard, with a lit core
    const lamp = dir < 0 ? '#ff5040' : '#3fe6a8';
    ctx.save(); ctx.shadowColor = lamp; ctx.shadowBlur = 12;
    ctx.fillStyle = lamp; ctx.beginPath(); ctx.arc(dir * 195, 24 + sweep, 4.6, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(dir * 195, 24 + sweep, 1.7, 0, 7); ctx.fill();
    ctx.restore();
  };
  wing(-1); wing(1);
  // ---- fuselage: slender, nose-to-tail taper, cylindrical shading ----
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.bezierCurveTo(20, -66, 31, -54, 33, -34);   // cowl shoulder
    ctx.bezierCurveTo(34, -14, 31, 8, 25, 30);     // widest at the wing, then waist
    ctx.bezierCurveTo(20, 48, 13, 64, 0, 74);      // long tail cone
    ctx.bezierCurveTo(-13, 64, -20, 48, -25, 30);
    ctx.bezierCurveTo(-31, 8, -34, -14, -33, -34);
    ctx.bezierCurveTo(-31, -54, -20, -66, 0, -68);
    ctx.closePath();
  };
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#b3a07c'); body.addColorStop(0.20, '#e7d9ba'); body.addColorStop(0.44, '#fff7e0');
  body.addColorStop(0.64, '#f2e5c8'); body.addColorStop(0.86, '#d3bf98'); body.addColorStop(1, '#a38a63');
  bodyPath(); ctx.fillStyle = body; ctx.fill();
  ctx.save(); bodyPath(); ctx.clip();
  const belly = ctx.createLinearGradient(0, -68, 0, 74); // tail falls into shade
  belly.addColorStop(0, 'rgba(255,250,235,0.10)'); belly.addColorStop(0.65, 'rgba(120,90,50,0)');
  belly.addColorStop(1, 'rgba(96,68,38,0.30)');
  ctx.fillStyle = belly; ctx.fillRect(-36, -70, 72, 146);
  for (const dir of [-1, 1]) { // postal cheatlines sweeping nose→tail along each flank
    ctx.strokeStyle = 'rgba(172,48,34,0.92)'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dir * 29, -48);
    ctx.bezierCurveTo(dir * 32, -16, dir * 27, 18, dir * 14, 60); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,176,64,0.85)'; ctx.lineWidth = 1.8; // gold pinstripe inboard
    ctx.beginPath(); ctx.moveTo(dir * 24, -48);
    ctx.bezierCurveTo(dir * 27, -16, dir * 22, 18, dir * 10, 58); ctx.stroke();
    // exhaust soot blown back from the stack
    ctx.fillStyle = 'rgba(52,38,28,0.20)';
    ctx.beginPath(); ctx.ellipse(dir * 28, -14, 4.5, 26, dir * 0.08, 0, 7); ctx.fill();
  }
  // spine highlight: the rounded top catching the sun
  ctx.fillStyle = 'rgba(255,253,244,0.38)';
  ctx.beginPath(); ctx.moveTo(-5, -62); ctx.quadraticCurveTo(-9, 0, -3, 62);
  ctx.quadraticCurveTo(1, 66, 3, 60); ctx.quadraticCurveTo(4, 0, 2, -60);
  ctx.quadraticCurveTo(-1, -66, -5, -62); ctx.closePath(); ctx.fill();
  // transverse panel seams + rivets
  ctx.strokeStyle = 'rgba(102,76,44,0.38)'; ctx.lineWidth = 1.4;
  for (const [py, pw] of [[-40, 32], [-8, 33], [22, 28], [46, 20]]) {
    ctx.beginPath(); ctx.moveTo(-pw, py); ctx.quadraticCurveTo(0, py + 5, pw, py); ctx.stroke();
    ctx.fillStyle = 'rgba(102,76,44,0.45)';
    for (let i = -4; i <= 4; i++) { if (!i) continue;
      ctx.beginPath(); ctx.arc(i * pw / 5, py + 3.4 - Math.abs(i) * 0.55, 1.15, 0, 7); ctx.fill(); }
  }
  // access panels on the flanks
  ctx.strokeStyle = 'rgba(102,76,44,0.42)'; ctx.lineWidth = 1.3;
  for (const dir of [-1, 1]) { ctx.strokeRect(dir > 0 ? 15 : -27, -34, 12, 17); }
  // angled tail band
  ctx.fillStyle = 'rgba(172,48,34,0.92)';
  ctx.beginPath(); ctx.moveTo(-24, 50); ctx.lineTo(24, 44); ctx.lineTo(20, 56); ctx.lineTo(-20, 62); ctx.closePath(); ctx.fill();
  ctx.restore();
  bodyPath(); ctx.strokeStyle = 'rgba(80,54,30,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // wing-root fairings blending wing into fuselage
  for (const dir of [-1, 1]) {
    ctx.fillStyle = 'rgba(243,231,204,0.95)';
    ctx.beginPath(); ctx.ellipse(dir * 27, 10, 13, 27, dir * 0.12, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(102,76,44,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  // exhaust stacks on the cowl flanks (flame roots)
  for (const dir of [-1, 1]) {
    ctx.save(); ctx.translate(dir * 31, -41); ctx.rotate(dir * 0.35);
    const sg = ctx.createLinearGradient(-5, 0, 5, 0);
    sg.addColorStop(0, '#4c3a30'); sg.addColorStop(0.5, '#8a6a52'); sg.addColorStop(1, '#3c2c24');
    ctx.fillStyle = sg; ctx.fillRect(-4.5, -7, 9, 13);
    ctx.fillStyle = '#17110d'; ctx.beginPath(); ctx.ellipse(0, 6, 4.5, 2.6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(210,170,130,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  }
  // ---- twin side exhaust flames, drawn over the wing roots so full
  // thrust reads at a glance: dark halo for contrast on the red wing,
  // bright core, tongues angled out and back in the slipstream — the
  // tailplane (drawn next) clips their tips, so they never read as a rocket
  if (thrust > 1.5) {
    const fl = 30 + thrust * 3.0 + Math.sin(tGlobal * 43) * 5; // landing putter ≠ full-dive torch
    const fw = 5.2 + thrust * 0.32;
    for (const dir of [-1, 1]) {
      const bx = dir * 33, by = -39, tx = dir * (52 + thrust * 0.3), ty = by + fl;
      const tongue = (w, grow) => {
        ctx.beginPath(); ctx.moveTo(bx - w, by - grow);
        ctx.quadraticCurveTo(dir * 50 - w * 0.45, by + fl * 0.52, tx, ty + grow);
        ctx.quadraticCurveTo(dir * 50 + w * 0.45, by + fl * 0.52, bx + w, by - grow);
        ctx.closePath();
      };
      ctx.fillStyle = 'rgba(58,20,12,0.42)'; tongue(fw + 5.5, 3); ctx.fill(); // soot halo silhouette
      const grad = ctx.createLinearGradient(0, by, 0, ty);
      grad.addColorStop(0, 'rgba(255,248,205,1)'); grad.addColorStop(0.35, 'rgba(255,170,52,0.98)');
      grad.addColorStop(0.75, 'rgba(244,96,30,0.94)'); grad.addColorStop(1, 'rgba(214,60,22,0.72)');
      ctx.save(); ctx.shadowColor = 'rgba(255,140,40,0.95)'; ctx.shadowBlur = 20;
      ctx.fillStyle = grad; tongue(fw, 0); ctx.fill(); ctx.restore();
      ctx.fillStyle = 'rgba(255,253,238,0.98)'; // white-hot core
      ctx.beginPath(); ctx.moveTo(bx - fw * 0.46, by + 1);
      ctx.quadraticCurveTo(dir * 44, by + fl * 0.32, dir * 47, by + fl * 0.55);
      ctx.quadraticCurveTo(dir * 42, by + fl * 0.30, bx + fw * 0.46, by + 1);
      ctx.closePath(); ctx.fill();
      ctx.save(); ctx.shadowColor = 'rgba(255,180,70,1)'; ctx.shadowBlur = 16; // lit stack mouth
      ctx.fillStyle = 'rgba(255,226,150,0.95)';
      ctx.beginPath(); ctx.ellipse(bx, by + 1, fw * 0.62, 4.6, dir * 0.3, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  // ---- vertical fin: two faces meeting at a lit leading edge, rudder hinge
  ctx.fillStyle = '#c03a2a';
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(-9, 26, -7, 66); ctx.lineTo(0, 70); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c271c';
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(10, 28, 7, 66); ctx.lineTo(0, 70); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,160,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(1, 30, 0, 68); ctx.stroke(); // spine crest light
  ctx.strokeStyle = 'rgba(62,14,10,0.55)'; ctx.lineWidth = 1.5; // rudder hinge + trim tab
  ctx.beginPath(); ctx.moveTo(-6, 40); ctx.quadraticCurveTo(0, 44, 6, 40); ctx.stroke();
  ctx.strokeRect(-4, 52, 8, 9);
  ctx.fillStyle = 'rgba(247,240,222,0.92)'; // cream fin flash above the tailplane
  ctx.beginPath(); ctx.moveTo(-7.5, 30); ctx.lineTo(8.5, 30); ctx.lineTo(7.5, 38); ctx.lineTo(-6.5, 38); ctx.closePath(); ctx.fill();
  // ---- tailplane: swept, tapered, elevator hinge, thickness shadow.
  // Nearest the chase camera; its bar across the tail is half the dive silhouette
  const tailPath = (dy) => {
    ctx.beginPath();
    ctx.moveTo(-85, 52 + dy); ctx.quadraticCurveTo(-40, 44 + dy, -14, 44 + dy);
    ctx.lineTo(14, 44 + dy); ctx.quadraticCurveTo(40, 44 + dy, 85, 52 + dy);
    ctx.quadraticCurveTo(88, 62 + dy, 70, 72 + dy); ctx.lineTo(15, 67 + dy);
    ctx.lineTo(-15, 67 + dy); ctx.lineTo(-70, 72 + dy);
    ctx.quadraticCurveTo(-88, 62 + dy, -85, 52 + dy); ctx.closePath();
  };
  tailPath(4); ctx.fillStyle = 'rgba(66,18,12,0.50)'; ctx.fill();
  const tg2 = ctx.createLinearGradient(0, 44, 0, 74);
  tg2.addColorStop(0, '#c9402f'); tg2.addColorStop(1, '#8c271c');
  tailPath(0); ctx.fillStyle = tg2; ctx.fill();
  ctx.save(); tailPath(0); ctx.clip();
  ctx.fillStyle = 'rgba(247,240,222,0.94)'; // cream tips
  ctx.fillRect(-88, 42, 20, 34); ctx.fillRect(68, 42, 20, 34);
  ctx.fillStyle = 'rgba(90,40,20,0.13)'; ctx.fillRect(-88, 42, 20, 34); ctx.fillRect(68, 42, 20, 34);
  ctx.strokeStyle = 'rgba(62,14,10,0.55)'; ctx.lineWidth = 1.7; // elevator hinge
  ctx.beginPath(); ctx.moveTo(-80, 61); ctx.quadraticCurveTo(0, 56, 80, 61); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,18,12,0.32)'; ctx.lineWidth = 1.3; // rib seams
  for (const px of [-52, -30, 30, 52]) {
    ctx.beginPath(); ctx.moveTo(px, 46); ctx.lineTo(px * 0.92, 71); ctx.stroke(); }
  ctx.fillStyle = 'rgba(60,16,10,0.42)';
  for (let i = 0; i < 11; i++) { ctx.beginPath(); ctx.arc(-62 + i * 12.4, 52 - Math.abs(i - 5) * -0.4, 1.2, 0, 7); ctx.fill(); }
  ctx.restore();
  tailPath(0); ctx.strokeStyle = 'rgba(66,18,12,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#a83226'; ctx.beginPath(); ctx.ellipse(0, 58, 13, 12, 0, 0, 7); ctx.fill(); // centre fairing over the tail cone
  ctx.strokeStyle = 'rgba(255,205,160,0.4)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, 58, 13, 12, 0, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  if (f.mode === 'campaign' && f.y - S.terrainHeight(f.sortie.valley, f.x, f.z) < 72) { // gear down on final: landing reads at a glance
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#e9dcbf'; // faired leg
      ctx.beginPath(); ctx.moveTo(dir * 26, 26); ctx.lineTo(dir * 46, 58); ctx.lineTo(dir * 54, 60); ctx.lineTo(dir * 36, 28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(80,54,30,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#20262d'; ctx.beginPath(); ctx.ellipse(dir * 51, 68, 10, 13, 0, 0, 7); ctx.fill(); // tyre
      ctx.fillStyle = '#39434d'; ctx.beginPath(); ctx.ellipse(dir * 51, 68, 6.5, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c8cfd6'; ctx.beginPath(); ctx.arc(dir * 51, 68, 3.6, 0, 7); ctx.fill(); // hub
    }
    ctx.strokeStyle = '#33414f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -8); ctx.stroke();
    ctx.fillStyle = '#20262d'; ctx.beginPath(); ctx.ellipse(0, -2, 7, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8cfd6'; ctx.beginPath(); ctx.arc(0, -2, 2.8, 0, 7); ctx.fill();
  }
  // scarf streaming from the cockpit, two ribbons
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(199,94,36,0.95)'; ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.moveTo(9, -13);
  ctx.quadraticCurveTo(28 + Math.sin(tGlobal * 9) * 5, 0, 23 + Math.sin(tGlobal * 9 + 1.4) * 8, 24); ctx.stroke();
  ctx.strokeStyle = 'rgba(224,122,48,0.9)'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(8, -10);
  ctx.quadraticCurveTo(24 + Math.sin(tGlobal * 9 + 0.7) * 5, 4, 17 + Math.sin(tGlobal * 9 + 2.1) * 7, 27); ctx.stroke();
  // mail pannier: canvas sack with flap, strap and stencil
  ctx.save(); ctx.translate(27, 30); ctx.rotate(0.18); // tucked inboard: clears POST-1 and the right exhaust flame
  const sack = ctx.createLinearGradient(-13, 0, 13, 0);
  sack.addColorStop(0, '#7d5f38'); sack.addColorStop(0.5, '#a07c4c'); sack.addColorStop(1, '#6b4f2e');
  ctx.fillStyle = sack;
  ctx.beginPath(); ctx.moveTo(-11, -13); ctx.quadraticCurveTo(0, -17, 11, -13);
  ctx.quadraticCurveTo(14, 2, 10, 13); ctx.quadraticCurveTo(0, 17, -10, 13);
  ctx.quadraticCurveTo(-14, 2, -11, -13); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(62,44,24,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = 'rgba(88,64,36,0.9)'; ctx.fillRect(-11, -14, 22, 8); // flap
  ctx.strokeStyle = 'rgba(247,232,200,0.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); // stitching
  ctx.beginPath(); ctx.moveTo(-11, -5); ctx.lineTo(11, -5); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#4c3822'; ctx.fillRect(-2.5, -14, 5, 27); // strap
  ctx.fillStyle = 'rgba(250,240,216,0.92)'; ctx.font = '900 8.5px Arial'; ctx.textAlign = 'center';
  ctx.fillText('MAIL', 0, 9);
  ctx.restore();
  // ---- canopy: teardrop glass, pilot silhouette inside, framed pillars ----
  ctx.fillStyle = 'rgba(80,54,30,0.28)'; ctx.beginPath(); ctx.ellipse(2, -22, 19, 29, 0, 0, 7); ctx.fill(); // cast shadow on spine
  const canopyPath = (inset) => {
    const w = 15.5 - inset, top = -54 + inset, bot = 4 - inset * 0.6;
    ctx.beginPath(); ctx.moveTo(0, top);
    ctx.bezierCurveTo(w * 0.92, top + 7, w, -30, w * 0.88, -12);
    ctx.bezierCurveTo(w * 0.72, bot - 5, w * 0.36, bot, 0, bot);
    ctx.bezierCurveTo(-w * 0.36, bot, -w * 0.72, bot - 5, -w * 0.88, -12);
    ctx.bezierCurveTo(-w, -30, -w * 0.92, top + 7, 0, top);
    ctx.closePath();
  };
  canopyPath(0);
  const frame = ctx.createLinearGradient(-18, 0, 18, 0);
  frame.addColorStop(0, '#d9c9a6'); frame.addColorStop(0.5, '#fdf6e2'); frame.addColorStop(1, '#c4ae84');
  ctx.fillStyle = frame; ctx.fill();
  ctx.strokeStyle = 'rgba(80,54,30,0.5)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.save(); canopyPath(3.2); ctx.clip();
  const glass = ctx.createLinearGradient(-14, -54, 14, 2);
  glass.addColorStop(0, '#8fc3d4'); glass.addColorStop(0.38, '#38617c');
  glass.addColorStop(0.75, '#1d3a4f'); glass.addColorStop(1, '#142c3e');
  ctx.fillStyle = glass; ctx.fillRect(-18, -56, 36, 62);
  // pilot from behind/above: leather helmet, goggle strap, jacket shoulders
  ctx.fillStyle = '#54402c'; ctx.beginPath(); ctx.ellipse(0, -8, 12, 9, 0, 0, 7); ctx.fill(); // shoulders
  ctx.fillStyle = '#6b5138'; ctx.beginPath(); ctx.ellipse(0, -11, 9, 6.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a5a3a'; ctx.beginPath(); ctx.arc(0, -26, 8.2, 0, 7); ctx.fill(); // helmet
  ctx.fillStyle = '#5d422a'; ctx.beginPath(); ctx.arc(0, -26, 8.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); // helmet crown shade
  ctx.strokeStyle = 'rgba(40,28,18,0.8)'; ctx.lineWidth = 2.6; // goggle strap across the back of the head
  ctx.beginPath(); ctx.moveTo(-8, -28); ctx.quadraticCurveTo(0, -24.5, 8, -28); ctx.stroke();
  ctx.fillStyle = '#d96c2c'; ctx.beginPath(); ctx.ellipse(6, -16, 5, 3.4, 0.5, 0, 7); ctx.fill(); // scarf knot
  ctx.fillStyle = 'rgba(28,42,54,0.55)'; ctx.beginPath(); ctx.ellipse(0, -43, 10, 6, 0, 0, 7); ctx.fill(); // instrument coaming shadow ahead
  // glass reflections: one long sky streak, one small glint
  ctx.fillStyle = 'rgba(225,245,252,0.50)';
  ctx.beginPath(); ctx.moveTo(-11, -50); ctx.lineTo(-4, -52); ctx.lineTo(3, -14); ctx.lineTo(-3, -12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.ellipse(7, -38, 2.6, 6, 0.35, 0, 7); ctx.fill();
  ctx.restore();
  canopyPath(3.2); ctx.strokeStyle = 'rgba(24,38,50,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(247,240,222,0.9)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; // frame pillars
  ctx.beginPath(); ctx.moveTo(0, -53); ctx.lineTo(0, -40); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(-13, -26); ctx.moveTo(0, -40); ctx.lineTo(13, -26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-14, -6); ctx.quadraticCurveTo(0, 1, 14, -6); ctx.stroke(); // rear frame hoop
  // ---- cowl + propeller disc (hub stays at (0,-63): dive-line origin) ----
  const cowl = ctx.createLinearGradient(-20, 0, 20, 0);
  cowl.addColorStop(0, '#6e281c'); cowl.addColorStop(0.38, '#b1442f');
  cowl.addColorStop(0.62, '#9c3a28'); cowl.addColorStop(1, '#5f2117');
  ctx.fillStyle = cowl; ctx.beginPath(); ctx.ellipse(0, -57, 19.5, 14.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(62,20,14,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = 'rgba(50,18,12,0.55)'; ctx.lineWidth = 1.6; // cooling slots
  for (const sx of [-12, -7, 7, 12]) {
    ctx.beginPath(); ctx.moveTo(sx, -64); ctx.quadraticCurveTo(sx * 1.12, -57, sx, -50); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,205,160,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -57, 19.5, 14.5, 0, Math.PI * 1.08, Math.PI * 1.55); ctx.stroke(); // cowl rim light
  const spinning = thrust > 1.5;
  // Vertical prop disc in front of the nose, centred on the hub (0,-63).
  // The dive foreshortening already applied to the plane would squash it
  // into a horizontal rotor ellipse, so compensate: on screen it stays a
  // near-circle the fuselage sits behind, seen through the translucent arc.
  const yF = 1 + f.pitch * (f.pitch < 0 ? 0.95 : 0.42);
  const pr = spinning ? 35 : 33; // disc radius in screen units
  ctx.save(); ctx.translate(0, -63); ctx.scale(1, Math.min(2.2, 1 / Math.max(0.42, yF)));
  const discA = spinning ? 0.10 : 0.07;
  const disc = ctx.createRadialGradient(0, 0, 5, 0, 0, pr); // denser toward the tip arc
  disc.addColorStop(0, `rgba(40,34,28,${discA * 0.35})`);
  disc.addColorStop(0.55, `rgba(40,34,28,${discA * 0.7})`);
  disc.addColorStop(0.86, `rgba(40,34,28,${discA})`);
  disc.addColorStop(1, `rgba(40,34,28,${discA + 0.14})`);
  ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(0, 0, pr, 0, 7); ctx.fill();
  ctx.strokeStyle = `rgba(36,30,26,${discA + 0.20})`; ctx.lineWidth = 2.0; // tip arc rim
  ctx.beginPath(); ctx.arc(0, 0, pr, 0, 7); ctx.stroke();
  ctx.strokeStyle = `rgba(36,30,26,${discA + 0.16})`; ctx.lineWidth = 1.8; // inner arc
  ctx.beginPath(); ctx.arc(0, 0, pr - 6, Math.PI * 0.15, Math.PI * 1.55); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,210,0.38)'; ctx.lineWidth = 2.4; // sunlit arc segment
  ctx.beginPath(); ctx.arc(0, 0, pr - 1.5, Math.PI * 1.12, Math.PI * 1.62); ctx.stroke();
  // two blades sweeping the disc, plus a fainter trailing ghost pair
  const bang = tGlobal * (spinning ? 39 : 7.5);
  for (const [off, fade] of [[-0.55, 0.45], [0, 1]]) {
    for (let k = 0; k < 2; k++) {
      ctx.save(); ctx.rotate(bang + off + k * Math.PI);
      ctx.fillStyle = `rgba(34,29,25,${(spinning ? 0.36 : 0.60) * fade})`;
      ctx.beginPath(); ctx.moveTo(6, -4.6); ctx.quadraticCurveTo(28, -7.5, pr - 7, -5);
      ctx.quadraticCurveTo(pr - 1, 0, pr - 7, 5); ctx.quadraticCurveTo(28, 7.5, 6, 4.6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(247,240,222,${(spinning ? 0.42 : 0.78) * fade})`; // cream blade tip
      ctx.beginPath(); ctx.moveTo(pr - 13, -6.2); ctx.quadraticCurveTo(pr - 3, -3.4, pr - 1.5, 0);
      ctx.quadraticCurveTo(pr - 3, 3.4, pr - 13, 6.2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
  // spinner cone pointing the way she flies
  const spinG = ctx.createLinearGradient(-8, 0, 8, 0);
  spinG.addColorStop(0, '#7c2d20'); spinG.addColorStop(0.45, '#d0583c'); spinG.addColorStop(1, '#6e281c');
  ctx.fillStyle = spinG;
  ctx.beginPath(); ctx.moveTo(0, -73); ctx.quadraticCurveTo(8, -66, 8.5, -57);
  ctx.quadraticCurveTo(0, -53.5, -8.5, -57); ctx.quadraticCurveTo(-8, -66, 0, -73); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(62,20,14,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,180,0.6)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2.5, -71); ctx.quadraticCurveTo(-5, -64, -4.5, -58); ctx.stroke();
  ctx.fillStyle = '#e8b64c'; ctx.beginPath(); ctx.arc(0, -63, 4.6, 0, 7); ctx.fill(); // hub cap on the dive-line origin
  ctx.fillStyle = '#6e4a16'; ctx.beginPath(); ctx.arc(0, -63, 1.8, 0, 7); ctx.fill();
  ctx.restore();
  // dotted dive line from nose to the next ring: the trajectory is the tutorial
  const nxt = f.course && f.course.rings.find(r => !r.hit && !r.missed);
  const gateFork = f.course && f.course.gates.some(g => !g.taken && g.z < f.z && f.z - g.z < 750);
  if (nxt && (f.thrust || 0) > 1.5 && !gateFork) { // at a fork the two gate ribbons are the story; a third dotted line muddies the choice
    const rp = proj(nxt.x, nxt.y, nxt.z);
    if (rp && rp.z < 700) {
      const ys = sc * (1 + f.pitch * (f.pitch < 0 ? 0.95 : 0.42)), roll = f.bank * 0.9; // start exactly on the prop hub, bank and foreshortening included — a floating start read as decoration
      const nx = cx + 63 * ys * Math.sin(roll), ny = cy - 63 * ys * Math.cos(roll);
      const qx = W / 2 + (rp.x - W / 2) * 0.35, qy = (H * 0.60 + rp.y) / 2 - 30;
      ctx.save(); ctx.setLineDash([2, 8]); ctx.lineCap = 'round';
      for (const [col, lw] of [['rgba(60,30,10,0.40)', 7.5], ['rgba(255,224,102,0.92)', 4.2]]) { // dark halo: yellow dots vanished on orange dusk ground; slimmer: fat dots read as a string of beads
        ctx.strokeStyle = col; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.quadraticCurveTo(qx, qy, rp.x, rp.y); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,224,102,0.95)'; // arrowhead into the ring: trajectory, not decoration
      const ang = Math.atan2(rp.y - qy, rp.x - qx);
      ctx.beginPath(); ctx.moveTo(rp.x + Math.cos(ang) * 11, rp.y + Math.sin(ang) * 11);
      ctx.lineTo(rp.x + Math.cos(ang + 2.55) * 12, rp.y + Math.sin(ang + 2.55) * 12);
      ctx.lineTo(rp.x + Math.cos(ang - 2.55) * 12, rp.y + Math.sin(ang - 2.55) * 12);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  // speed lines: short tapered streaks hugging the airframe's periphery —
  // long white sticks scattered over the terrain read as fallen poles in a
  // still frame; motion is sold by proximity to the plane, not by length
  if (f.speed > 48) {
    ctx.lineCap = 'round';
    const tick = Math.floor(tGlobal * 9);
    for (let i = 0; i < 9; i++) for (const dir of [-1, 1]) {
      const r0 = 250 + hash2(i * 3 + (dir > 0 ? 40 : 0), tick) * 170;
      const y0 = cy - 150 + i * 34 + hash2(i, tick) * 16;
      if (y0 < 192 || y0 > H - 215) continue; // keep clear of banner + instrument panels
      const x0 = cx + dir * r0, len = (52 + hash2(i + 9, tick) * 52) * Math.min(1.5, f.speed / 52);
      const grad = ctx.createLinearGradient(x0, y0, x0 + dir * len * 0.5, y0 + len);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.45, `rgba(255,255,255,${Math.min(0.55, 0.22 + f.speed / 300)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)'); // tapered both ends: a streak, not a stick
      ctx.strokeStyle = grad; ctx.lineWidth = 3.1;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dir * len * 0.5, y0 + len); ctx.stroke();
    }
  }
}

// ------------------------------------------------------------- HUD
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function hudPanel(x, y, w, h) {
  ctx.fillStyle = 'rgba(16,24,34,0.72)'; roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,77,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawHUD(f) {
  const alt = Math.max(0, Math.round(f.y - S.terrainHeight(f.sortie.valley, f.x, f.z)));
  const spd = Math.round(f.speed * 3.6);
  const hdg = ((Math.round(f.heading * 180 / Math.PI) % 360) + 360) % 360;
  // objective, top-left — one line only
  ctx.textAlign = 'left'; ctx.font = '800 17px Arial';
  const objText = (f.mode === 'endless' ? 'ENDLESS FOG' : f.sortie.name.toUpperCase()) + ' · ' + f.sortie.cargo;
  ctx.fillStyle = 'rgba(16,24,34,0.80)'; roundRect(18, 16, ctx.measureText(objText).width + 34, 40, 12); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(objText, 34, 42);
  // wind chip: crosswind you must crab against, gusts included
  ctx.font = '800 15px Arial'; ctx.textAlign = 'left';
  // arrow is screen-relative: the drift is east in world space, so on a
  // southbound final it pushes screen-left, and eastbound it is a tailwind
  const wCross = (f.windEff || 0) * Math.cos(f.heading), wAlong = (f.windEff || 0) * Math.sin(f.heading);
  const wArrow = Math.abs(wCross) >= Math.abs(wAlong) ? (wCross >= 0 ? '→' : '←') : (wAlong >= 0 ? '↑' : '↓');
  const windText = 'WIND ' + wArrow + ' ' + Math.abs(Math.round((f.windEff || 0) * 3.6)) + ' km/h · ' + f.weather.label;
  ctx.fillStyle = 'rgba(16,24,34,0.80)'; roundRect(18, 64, ctx.measureText(windText).width + 34, 34, 12); ctx.fill();
  ctx.fillStyle = '#8fd8ff';
  ctx.fillText(windText, 34, 86);
  // left instruments: ALT / SPD, lit
  hudPanel(18, H - 196, 168, 178);
  ctx.fillStyle = '#8fd8ff'; ctx.font = '800 15px Arial'; ctx.fillText('ALTITUDE', 36, H - 164);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 46px Arial'; ctx.fillText(alt + '', 34, H - 118);
  ctx.font = '700 15px Arial'; ctx.fillStyle = '#cfe6f5'; ctx.fillText('m', 42 + String(alt).length * 27, H - 118);
  ctx.fillStyle = '#8fd8ff'; ctx.font = '800 15px Arial'; ctx.fillText('SPEED', 36, H - 84);
  ctx.fillStyle = f.stalled ? '#ff5c4d' : '#ffffff'; ctx.font = '900 46px Arial'; ctx.fillText(spd + '', 34, H - 38);
  ctx.font = '700 15px Arial'; ctx.fillStyle = '#cfe6f5'; ctx.fillText('km/h', 42 + String(spd).length * 27, H - 38);
  // right instruments: HDG / FOG / MAIL
  hudPanel(W - 186, H - 196, 168, 178);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd8ff'; ctx.font = '800 15px Arial'; ctx.fillText('HEADING', W - 168, H - 164);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 30px Arial'; // compass already carries heading; this is the receipt, not the headline
  ctx.fillText(String(hdg).padStart(3, '0') + '°', W - 168, H - 126);
  ctx.fillStyle = '#8fd8ff'; ctx.font = '800 15px Arial'; ctx.fillText('FOG CLOSES IN', W - 168, H - 90);
  const fogFrac = Math.max(0, Math.min(1, f.fogLeft / (f.fogMax || f.sortie.fog || 60))); // bar = share of the whole fog clock
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(W - 168, H - 80, 132, 14, 7); ctx.fill();
  ctx.fillStyle = f.fogLeft < 18 ? '#ff5c4d' : '#2fd4c4';
  roundRect(W - 168, H - 80, 132 * fogFrac, 14, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 21px Arial';
  ctx.fillText(Math.max(0, Math.ceil(f.fogLeft)) + 's', W - 168, H - 40);
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 21px Arial'; ctx.textAlign = 'right';
  // mail chip shows quota credit (bonus rings past the cap of 2 do not
  // count, and the chip must not read 7/4 once the quota is met)
  const mailQuota = f.sortie.quota - (f.refits.includes('sack') ? 1 : 0);
  const mailCredit = Math.min(mailQuota, f.ringsHit - Math.max(0, f.bonusHit - 2));
  ctx.fillText('✉ ' + (f.mode === 'campaign' ? mailCredit + '/' + mailQuota : f.ringsHit), W - 36, H - 40);
  ctx.textAlign = 'left';
  // compass strip, top centre
  const cw = 340, cx0 = W / 2 - cw / 2;
  ctx.fillStyle = 'rgba(16,24,34,0.80)'; roundRect(cx0, 16, cw, 40, 12); ctx.fill();
  ctx.font = '900 17px Arial'; ctx.textAlign = 'center';
  const card = {0:'N',45:'45',90:'E',135:'135',180:'S',225:'225',270:'W',315:'315'};
  for (let deg = 0; deg < 360; deg += 15) {
    let d = ((deg - hdg + 540) % 360) - 180;      // signed offset from nose
    if (Math.abs(d) > 62) continue;
    const x = W / 2 + d * 2.6;
    ctx.fillStyle = deg === 0 ? '#ffd94d' : '#dbe9f2';
    ctx.fillText(card[deg] || '·', x, 43);
  }
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 58); ctx.lineTo(W / 2 + 7, 58); ctx.lineTo(W / 2, 68); ctx.fill();
  // thrust gauge, bottom centre — the mechanic, always lit
  const gw = 380, gx = W / 2 - gw / 2, gy = H - 74;
  hudPanel(gx, gy, gw, 56);
  const thrustFrac = Math.min(1, (f.thrust || 0) / 15);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(gx + 16, gy + 30, gw - 32, 14, 7); ctx.fill();
  const tg = ctx.createLinearGradient(gx, 0, gx + gw, 0);
  tg.addColorStop(0, '#ff8a5c'); tg.addColorStop(1, '#ffd94d');
  ctx.fillStyle = tg; roundRect(gx + 16, gy + 30, (gw - 32) * thrustFrac, 14, 7); ctx.fill();
  ctx.font = '900 16px Arial'; ctx.textAlign = 'center';
  ctx.fillStyle = thrustFrac > 0.08 ? '#ffd94d' : '#9fb4c4';
  ctx.fillText(thrustFrac > 0.08 ? '▼ ENGINE ON — DIVE = THRUST' : 'ENGINE OFF — DIVE TO RUN IT', W / 2, gy + 22);
  // artificial horizon, small, above thrust gauge left
  const hx = gx - 88, hy = gy + 28;
  ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, 37, 0, 7); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-f.bank * 0.7);
  ctx.fillStyle = '#4a90c4'; ctx.fillRect(-44, -44 + f.pitch * 46, 88, 44);
  ctx.fillStyle = '#8a6b42'; ctx.fillRect(-44, f.pitch * 46, 88, 44);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; // horizon + pitch ladder
  for (const off of [-22, 0, 22]) {
    const wHalf = off === 0 ? 40 : 15;
    ctx.beginPath(); ctx.moveTo(-wHalf, f.pitch * 46 + off); ctx.lineTo(wHalf, f.pitch * 46 + off); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx, hy, 37, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx - 18, hy); ctx.lineTo(hx - 5, hy); ctx.lineTo(hx, hy + 5); ctx.lineTo(hx + 5, hy); ctx.lineTo(hx + 18, hy); ctx.stroke();
  if (f.braking) {
    ctx.font = '900 15px Arial'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(160,44,30,0.85)'; roundRect(W / 2 - 74, gy - 36, 148, 28, 14); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText('▼ DIVE BRAKE', W / 2, gy - 17);
  }
  // warnings + flash
  if (f.stalled && Math.floor(tGlobal * 3) % 2 === 0) {
    ctx.font = '900 30px Arial'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(160,20,10,0.82)'; roundRect(W / 2 - 170, 86, 340, 46, 14); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText('STALL — NOSE DOWN!', W / 2, 118);
  }
  if (flashMsg && tGlobal < flashUntil) {
    ctx.font = '900 24px Arial'; ctx.textAlign = 'center'; // the banner carries the one-line rule: readable at thumbnail size
    const tw = Math.min(W - 32, ctx.measureText(flashMsg).width + 44);
    ctx.fillStyle = 'rgba(16,24,34,0.88)'; roundRect(W / 2 - tw / 2, 100, tw, 48, 16); ctx.fill(); // clear of the sun disc below
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(flashMsg, W / 2, 133);
  }
  if (showHelp) { // help freezes the flight (frame loop), so it must draw even over pause
    ctx.fillStyle = 'rgba(16,24,34,0.85)'; roundRect(W / 2 - 330, 96, 660, 150, 18); ctx.fill();
    ctx.fillStyle = '#ffd94d'; ctx.font = '900 22px Arial'; ctx.textAlign = 'center';
    ctx.fillText('THE ENGINE ONLY RUNS DOWNHILL', W / 2, 134);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 18px Arial';
    ctx.fillText('W dive to run the engine · S climb to spend speed', W / 2, 168);
    ctx.fillText('Thread mail rings, pick a gate line, land on the strip before the fog', W / 2, 196);
    ctx.fillText('A/D or mouse steer · B brake · P pause · H help · M mute', W / 2, 224);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(10,16,24,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 44px Arial'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.font = '700 19px Arial'; ctx.fillText('P to resume · Esc for menu', W / 2, H / 2 + 40);
    ctx.font = '700 18px Arial'; ctx.fillStyle = '#ffe9a8';
    ctx.fillText('W dive (engine on) · S climb · A/D or mouse steer · B brake · M mute', W / 2, H / 2 + 76);
  }
}

// ------------------------------------------------------------- screens
let uiS = 1;
function uiBegin() { uiS = Math.min(1, W / 980, H / 760); ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(uiS, uiS); ctx.translate(-W / 2, -H / 2); }
function uiEnd() { ctx.restore(); uiS = 1; }
function button(x, y, w, h, label, fn, opts) {
  opts = opts || {};
  ctx.fillStyle = opts.fill || 'rgba(16,24,34,0.78)';
  roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = opts.stroke || 'rgba(255,217,77,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = opts.color || '#ffffff';
  ctx.font = `900 ${opts.size || 19}px Arial`; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + (opts.size || 19) * 0.36);
  buttons.push({ x: W / 2 + (x - W / 2) * uiS, y: H / 2 + (y - H / 2) * uiS, w: w * uiS, h: h * uiS, fn });
}
function backdrop(valley, noSun) { // hangar passes noSun: a white disc inside a building read as a moon through the wall
  const V = S.VALLEYS[valley];
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, V.sky[0]); sky.addColorStop(0.6, V.sky[1]); sky.addColorStop(1, V.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // rolling ridge silhouettes (no ground rect: its top edge drew a hard line)
  for (const [base, amp, col] of [[0.66, 46, V.high], [0.78, 38, V.mid], [0.9, 30, V.low]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) ctx.lineTo(x, H * base + Math.sin(x * 0.006 + base * 40) * amp + Math.sin(x * 0.017) * amp * 0.4);
    ctx.lineTo(W, H); ctx.fill();
  }
  if (!noSun) {
    const sunGlow = ctx.createRadialGradient(W * 0.925, H * 0.16, 4, W * 0.925, H * 0.16, 120);
    sunGlow.addColorStop(0, 'rgba(255,240,190,0.85)'); sunGlow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = sunGlow; ctx.beginPath(); ctx.arc(W * 0.925, H * 0.16, 120, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,251,232,0.95)'; ctx.beginPath(); ctx.arc(W * 0.925, H * 0.16, 30, 0, 7); ctx.fill();
  }
}
function drawMenu() {
  backdrop('coast');
  buttons = []; uiBegin();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,24,34,0.55)'; roundRect(W / 2 - 470, 26, 940, 168, 24); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 86px Arial';
  ctx.fillText('DIVE POST', W / 2, 118);
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 27px Arial';
  ctx.fillText('THE ENGINE ONLY RUNS DOWNHILL', W / 2, 162);
  ctx.fillStyle = '#e8f2f8'; ctx.font = '700 18px Arial';
  ctx.fillText('Dive to earn speed · climb to spend it · thread the mail rings · land before the fog', W / 2, 190);
  // sortie grid: 24 hand-authored, 6 valleys, 3 weather fronts
  ctx.fillStyle = '#ffffff'; ctx.font = '900 19px Arial'; ctx.textAlign = 'center';
  ctx.fillText('24 SORTIES · 6 VALLEYS · 3 WEATHER FRONTS · 18 REFITS · 28 FEATS · 3 PLANES', W / 2, 218);
  const gw = 146, gh = 58, gap = 8, x0 = W / 2 - (gw * 6 + gap * 5) / 2, y0 = 232;
  S.SORTIES.forEach((s, i) => {
    const x = x0 + (i % 6) * (gw + gap), y = y0 + Math.floor(i / 6) * (gh + gap);
    const done = career.delivered.includes(s.id);
    button(x, y, gw, gh, '', () => startSortie(s), { fill: done ? 'rgba(24,74,44,0.85)' : 'rgba(16,24,34,0.78)' });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff'; ctx.font = s.name.length > 14 ? '900 11px Arial' : '900 12.5px Arial';
    ctx.fillText((done ? '✓ ' : '') + s.id + '. ' + s.name, x + 9, y + 23);
    ctx.fillStyle = '#bcd6e6'; ctx.font = '700 11.5px Arial';
    ctx.fillText(S.VALLEYS[s.valley].label.replace('Spring ','').replace('Ember ','') + ' · ' + s.rings + ' rings', x + 9, y + 43);
  });
  const by = y0 + 4 * (gh + gap) + 8;
  button(W / 2 - 452, by, 290, 56, '🌫 ENDLESS FOG', startEndless, { fill: 'rgba(90,40,120,0.85)', size: 21 });
  button(W / 2 - 146, by, 290, 56, '🛠 HANGAR · ' + career.stamps + ' stamps', () => screen = 'hangar', { size: 21 });
  const nextSortie = S.SORTIES.find(s => !career.delivered.includes(s.id)) || S.SORTIES[0];
  button(W / 2 + 162, by, 290, 56, '✈ FLY SORTIE ' + nextSortie.id, () => startSortie(nextSortie), { fill: 'rgba(160,44,30,0.9)', size: 21 }); // first undelivered, not always sortie 1
  ctx.fillStyle = 'rgba(16,24,34,0.72)'; roundRect(W / 2 - 452, by + 70, 904, 44, 12); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 17px Arial'; ctx.textAlign = 'center';
  ctx.fillText('Plane: ' + S.PLANES.find(pl => pl.id === career.plane).name + ' (change in Hangar) · Mouse/A/D steer · W dive · S climb · B brake · P pause', W / 2, by + 98);
  uiEnd();
}
function hangarPlane(x, y, sc, col, name) {
  // side / three-quarter hero mail plane: tail left, prop right, pilot +
  // streaming scarf, livery in the selected plane's colour. Local box is
  // about 640x125, so sc 0.8 fills the header banner (~512px long).
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(18,12,30,0.30)'; ctx.beginPath(); ctx.ellipse(0, 62, 265, 9, 0, 0, 7); ctx.fill(); // ground shadow
  // far wing, darker, peeking above the fuselage (the 3/4 cue)
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(-6, -20); ctx.lineTo(-112, -54); ctx.lineTo(-82, -63); ctx.lineTo(48, -30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,14,26,0.42)'; ctx.fill();
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); // far wingtip band
  ctx.moveTo(-112, -54); ctx.lineTo(-82, -63); ctx.lineTo(-68, -58); ctx.lineTo(-94, -48); ctx.closePath(); ctx.fill();
  // tail fin + rudder stripe + mail roundel
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(-322, -12); ctx.quadraticCurveTo(-318, -52, -292, -61);
  ctx.quadraticCurveTo(-258, -62, -244, -44); ctx.lineTo(-232, -18); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,110,0.85)'; ctx.lineWidth = 3.5; // sunset rim on the fin
  ctx.beginPath(); ctx.moveTo(-322, -12); ctx.quadraticCurveTo(-318, -52, -292, -61); ctx.stroke();
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath();
  ctx.moveTo(-306, -20); ctx.quadraticCurveTo(-304, -48, -290, -56); ctx.lineTo(-276, -54);
  ctx.quadraticCurveTo(-288, -44, -289, -20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); ctx.arc(-262, -34, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#c33d2e'; ctx.font = '900 15px Arial'; ctx.textAlign = 'center'; ctx.fillText('✉', -262, -29);
  // horizontal stabiliser
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(-322, 0); ctx.lineTo(-252, 6); ctx.lineTo(-238, 20); ctx.lineTo(-306, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,14,26,0.25)'; ctx.fill();
  // fuselage: cream body, tapered tail, rounded nose
  const body = ctx.createLinearGradient(0, -36, 0, 38);
  body.addColorStop(0, '#fff6e0'); body.addColorStop(0.55, '#f3e3c2'); body.addColorStop(1, '#d9b98c');
  ctx.fillStyle = body; ctx.beginPath();
  ctx.moveTo(-322, -13);
  ctx.quadraticCurveTo(-200, -31, -70, -34);
  ctx.quadraticCurveTo(90, -35, 218, -26);
  ctx.quadraticCurveTo(296, -18, 300, 3);
  ctx.quadraticCurveTo(294, 25, 205, 31);
  ctx.quadraticCurveTo(40, 38, -150, 24);
  ctx.quadraticCurveTo(-270, 12, -322, -13);
  ctx.closePath(); ctx.fill();
  // coloured top deck following the spine
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(-320, -13); ctx.quadraticCurveTo(-200, -31, -70, -34);
  ctx.quadraticCurveTo(90, -35, 218, -26); ctx.lineTo(214, -14);
  ctx.quadraticCurveTo(80, -22, -80, -21); ctx.quadraticCurveTo(-210, -19, -306, -4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,110,0.9)'; ctx.lineWidth = 3; // rim light along the spine
  ctx.beginPath(); ctx.moveTo(-318, -14); ctx.quadraticCurveTo(-200, -32, -70, -35);
  ctx.quadraticCurveTo(90, -36, 218, -27); ctx.stroke();
  // cheatlines
  ctx.strokeStyle = col; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-298, 4); ctx.quadraticCurveTo(-60, 14, 228, 10); ctx.stroke();
  ctx.strokeStyle = '#e9a13b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-292, 12); ctx.quadraticCurveTo(-60, 21, 222, 17); ctx.stroke();
  // cabin windows + cargo door
  ctx.fillStyle = '#2c4a63';
  for (const wx of [-196, -158, -120]) { roundRect(wx, -15, 24, 15, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; roundRect(wx + 3, -13, 8, 5, 2); ctx.fill(); ctx.fillStyle = '#2c4a63'; }
  ctx.strokeStyle = 'rgba(90,64,40,0.65)'; ctx.lineWidth = 2.5; roundRect(-82, -16, 38, 34, 6); ctx.stroke();
  ctx.fillStyle = '#8a6b42'; ctx.beginPath(); ctx.arc(-52, 2, 3, 0, 7); ctx.fill();
  // fuselage roundel
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); ctx.arc(-232, -1, 17, 0, 7); ctx.fill();
  ctx.fillStyle = '#2c6e8f'; ctx.beginPath(); ctx.arc(-232, -1, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8452c'; ctx.beginPath(); ctx.arc(-232, -1, 6, 0, 7); ctx.fill();
  // plane name on the forward fuselage
  if (name) { ctx.save(); ctx.translate(98, -7); ctx.rotate(-0.015);
    ctx.fillStyle = '#33302e'; ctx.font = '900 22px Arial'; ctx.textAlign = 'center';
    ctx.fillText(name.toUpperCase() + ' ✉', 0, 0); ctx.restore(); }
  // cockpit canopy, pilot, streaming scarf
  ctx.fillStyle = '#e8762c'; ctx.beginPath(); // scarf first, behind the canopy
  ctx.moveTo(-34, -38); ctx.quadraticCurveTo(-84, -46, -138, -34);
  ctx.quadraticCurveTo(-112, -28, -140, -20); ctx.quadraticCurveTo(-84, -30, -36, -28);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c95a1e'; ctx.beginPath();
  ctx.moveTo(-36, -31); ctx.quadraticCurveTo(-84, -36, -126, -27);
  ctx.quadraticCurveTo(-84, -29, -36, -27); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c4a63'; ctx.beginPath(); ctx.ellipse(2, -33, 40, 16, 0, Math.PI, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = 'rgba(190,230,250,0.75)'; ctx.beginPath(); ctx.ellipse(-8, -40, 20, 7, -0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(-24, -40, 10.5, 0, 7); ctx.fill(); // pilot head
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(-25, -46, 11, 6.5, -0.15, Math.PI, 2 * Math.PI); ctx.fill(); // cap
  ctx.strokeStyle = '#33302e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-34, -42); ctx.lineTo(-14, -42); ctx.stroke(); // goggle strap
  // near wing sweeping down toward the viewer, cream tip, roundel, aileron
  ctx.fillStyle = col; ctx.beginPath(); // tapered wing: wide root chord, narrow rounded tip
  ctx.moveTo(96, -2);
  ctx.quadraticCurveTo(150, 24, 186, 50); // leading edge sweeping down-forward
  ctx.quadraticCurveTo(192, 56, 182, 58); // rounded tip
  ctx.quadraticCurveTo(140, 58, 96, 44); // trailing edge back toward the root
  ctx.quadraticCurveTo(56, 32, 30, 22);
  ctx.quadraticCurveTo(58, 6, 96, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,14,26,0.20)'; ctx.beginPath(); // shaded trailing strip
  ctx.moveTo(30, 22); ctx.quadraticCurveTo(56, 32, 96, 44);
  ctx.quadraticCurveTo(140, 58, 182, 58); ctx.quadraticCurveTo(138, 50, 98, 36);
  ctx.quadraticCurveTo(60, 24, 42, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); // slim wingtip band following the taper
  ctx.moveTo(162, 38); ctx.quadraticCurveTo(178, 46, 186, 50);
  ctx.quadraticCurveTo(192, 56, 182, 58); ctx.quadraticCurveTo(164, 57, 148, 53);
  ctx.quadraticCurveTo(154, 45, 162, 38); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,110,0.85)'; ctx.lineWidth = 3.5; // leading-edge rim
  ctx.beginPath(); ctx.moveTo(96, -2); ctx.quadraticCurveTo(150, 24, 186, 50); ctx.stroke();
  ctx.strokeStyle = 'rgba(10,14,26,0.45)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(58, 24); ctx.quadraticCurveTo(104, 40, 148, 50); ctx.stroke(); // aileron hinge
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); ctx.arc(122, 33, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#2c6e8f'; ctx.beginPath(); ctx.arc(122, 33, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8452c'; ctx.beginPath(); ctx.arc(122, 33, 3.5, 0, 7); ctx.fill();
  // landing gear: struts, spatted main wheel, tail wheel
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(66, 28); ctx.lineTo(102, 52); ctx.moveTo(128, 30); ctx.lineTo(104, 52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-282, 12); ctx.lineTo(-276, 26); ctx.stroke();
  ctx.fillStyle = '#2b2622'; ctx.beginPath(); ctx.ellipse(-275, 30, 8, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); // wheel spat
  ctx.moveTo(76, 52); ctx.quadraticCurveTo(84, 34, 106, 34); ctx.quadraticCurveTo(128, 36, 130, 52);
  ctx.quadraticCurveTo(104, 60, 76, 52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b2622'; ctx.beginPath(); ctx.ellipse(103, 55, 17, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); ctx.arc(103, 55, 5, 0, 7); ctx.fill();
  // engine cowling + exhaust
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(212, -26); ctx.quadraticCurveTo(296, -18, 300, 3);
  ctx.quadraticCurveTo(294, 25, 205, 31); ctx.lineTo(202, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,14,26,0.28)'; ctx.beginPath();
  ctx.moveTo(202, 12); ctx.lineTo(294, 14); ctx.quadraticCurveTo(290, 25, 205, 31); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); ctx.ellipse(252, -8, 16, 7, -0.1, 0, 7); ctx.fill(); // cowling flash
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(228, 30); ctx.quadraticCurveTo(246, 38, 262, 36); ctx.stroke();
  // prop: blur disc, two blades with cream tips, gold spinner
  ctx.fillStyle = 'rgba(46,34,30,0.30)'; ctx.beginPath(); ctx.ellipse(308, 2, 10, 59, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5d3822';
  for (const dir of [-1, 1]) { ctx.beginPath();
    ctx.moveTo(304, 2); ctx.quadraticCurveTo(300, dir * 34, 306, dir * 56);
    ctx.quadraticCurveTo(314, dir * 56, 313, dir * 30); ctx.quadraticCurveTo(312, dir * 12, 311, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7f2e6'; ctx.beginPath(); ctx.ellipse(308, dir * 50, 5, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5d3822'; }
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(307, 2, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#c33d2e'; ctx.beginPath(); ctx.arc(307, 2, 4, 0, 7); ctx.fill();
  ctx.restore();
}
let hangarToggleAt = {};
function drawHangar() {
  backdrop('dusk', true);
  // hangar interior: arched ribs, hanging lamps, string lights over the floor
  ctx.strokeStyle = 'rgba(30,24,54,0.20)'; ctx.lineWidth = 5;
  for (const rx of [0.06, 0.5, 0.94]) {
    ctx.beginPath(); ctx.ellipse(W * rx, H * 1.02, W * 0.30, H * 0.98, 0, Math.PI, 2 * Math.PI); ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const lx = W * (0.04 + i * 0.037), ly = 30 + Math.sin(i * 0.9) * 8 + (i % 2) * 12;
    ctx.strokeStyle = 'rgba(30,24,54,0.4)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, ly); ctx.stroke();
    const lg = ctx.createRadialGradient(lx, ly + 5, 1, lx, ly + 5, 26);
    lg.addColorStop(0, 'rgba(255,224,150,0.9)'); lg.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly + 5, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(lx, ly + 5, 3.4, 0, 7); ctx.fill();
  }
  const floor = ctx.createLinearGradient(0, H * 0.80, 0, H); // hangar floor, not empty sunset waves
  floor.addColorStop(0, 'rgba(34,24,48,0)'); floor.addColorStop(1, 'rgba(34,24,48,0.55)');
  ctx.fillStyle = floor; ctx.fillRect(0, H * 0.80, W, H * 0.20);
  ctx.fillStyle = 'rgba(255,217,77,0.35)';
  for (let i = 0; i < 7; i++) ctx.fillRect(W / 2 - 3, H * 0.845 + i * 17, 6, 9);
  // side density: crates, mail sacks, barrels, tool board, ladder — the
  // margins were empty sunset; a working hangar fills its corners
  ctx.strokeStyle = 'rgba(30,24,54,0.35)'; ctx.lineWidth = 2;
  for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 46, H * 0.845); ctx.lineTo(W / 2 + i * 118, H); ctx.stroke(); }
  const crate = (x, y, w2, h2, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w2, h2);
    ctx.strokeStyle = 'rgba(60,38,20,0.55)'; ctx.lineWidth = 2.5; ctx.strokeRect(x, y, w2, h2);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w2, y + h2); ctx.moveTo(x + w2, y); ctx.lineTo(x, y + h2); ctx.stroke(); };
  crate(20, H - 122, 88, 80, '#7d532e'); crate(42, H - 186, 64, 64, '#96683a'); crate(108, H - 96, 60, 54, '#6e4826');
  ctx.fillStyle = '#8a6b42'; ctx.beginPath(); ctx.ellipse(140, H - 118, 26, 32, 0.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7e8c8'; ctx.font = '900 20px Arial'; ctx.textAlign = 'center'; ctx.fillText('✉', 140, H - 110);
  for (const [bx, by2] of [[W - 92, H - 104], [W - 140, H - 88]]) {
    ctx.fillStyle = '#5d3822'; ctx.beginPath(); ctx.ellipse(bx, by2, 30, 42, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,160,0.35)'; ctx.beginPath(); ctx.ellipse(bx - 12, by2 - 8, 7, 30, 0.15, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(40,24,16,0.6)'; ctx.lineWidth = 3;
    for (const dy of [-24, 0, 24]) { ctx.beginPath(); ctx.ellipse(bx, by2 + dy, 30 - Math.abs(dy) * 0.22, 7, 0, 0, Math.PI); ctx.stroke(); }
    ctx.fillStyle = '#a06844'; ctx.beginPath(); ctx.ellipse(bx, by2 - 42, 24, 7, 0, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(30,24,54,0.30)'; roundRect(12, 196, 138, 330, 12); ctx.fill(); // side wall the stores hang on, down to the crates
  ctx.fillStyle = 'rgba(30,24,54,0.30)'; roundRect(W - 96, 196, 86, 360, 12); ctx.fill(); // ladder wall
  ctx.fillStyle = 'rgba(30,24,54,0.55)'; roundRect(22, 210, 118, 150, 10); ctx.fill(); // tool board
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 15px Arial'; ctx.fillText('STORES', 81, 234);
  for (const sy2 of [268, 306, 344]) { ctx.fillStyle = '#8a6b42'; ctx.fillRect(30, sy2, 102, 6);
    for (let i = 0; i < 4; i++) { const jx = 40 + i * 26;
      ctx.fillStyle = ['#c33d2e', '#2c6e8f', '#e9c46a', '#57d977'][(i + sy2) % 4];
      ctx.fillRect(jx, sy2 - 20, 15, 20); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(jx + 2, sy2 - 18, 4, 16); } }
  ctx.strokeStyle = 'rgba(50,36,24,0.8)'; ctx.lineWidth = 6; // ladder, right wall
  ctx.beginPath(); ctx.moveTo(W - 58, 250); ctx.lineTo(W - 84, H - 150); ctx.moveTo(W - 18, 250); ctx.lineTo(W - 44, H - 150); ctx.stroke(); // feet on the floor by the barrels
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) { const ly2 = 286 + i * 36; ctx.beginPath(); ctx.moveTo(W - 61 - i * 3.1, ly2); ctx.lineTo(W - 21 - i * 3.1, ly2); ctx.stroke(); }
  // visual centre behind the card wall: hangar-door arch rings and one
  // giant ghost of the mail plane, tail and prop reaching into the side
  // margins; the translucent cards let it show through without touching
  // any text or click area
  ctx.strokeStyle = 'rgba(255,196,96,0.16)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(W / 2, 430, 580, 430, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,196,96,0.09)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(W / 2, 430, 540, 395, 0, 0, 7); ctx.stroke();
  ctx.save(); ctx.globalAlpha = 0.40; // strong enough that tail, wing and prop read in the margins
  hangarPlane(W / 2, 392, 2.05, '#c33d2e', '');
  ctx.restore();
  buttons = []; uiBegin();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,24,34,0.88)'; roundRect(W / 2 - 470, 18, 940, 108, 22); ctx.fill();
  // sunset-arch banner inside the same header panel: dark title block on
  // the left, one big mail plane as the hero on the right
  ctx.save(); roundRect(W / 2 - 470, 18, 940, 108, 22); ctx.clip();
  const banner = ctx.createLinearGradient(W / 2 - 470, 0, W / 2 + 470, 0);
  banner.addColorStop(0, '#141e2e'); banner.addColorStop(0.42, '#3a2440');
  banner.addColorStop(0.72, '#8a3b34'); banner.addColorStop(1, '#c96a35');
  ctx.fillStyle = banner; ctx.fillRect(W / 2 - 470, 18, 940, 108);
  const sun = ctx.createRadialGradient(858, 82, 4, 858, 82, 120); // low sun behind the plane
  sun.addColorStop(0, 'rgba(255,226,150,0.95)'); sun.addColorStop(0.45, 'rgba(255,178,92,0.55)');
  sun.addColorStop(1, 'rgba(255,178,92,0)');
  ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(858, 82, 120, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,196,0.9)'; ctx.beginPath(); ctx.arc(858, 82, 34, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.30)'; ctx.lineWidth = 3; // hangar-door arch ribs
  for (const rr of [150, 212, 274]) { ctx.beginPath(); ctx.arc(800, 132, rr, Math.PI, 2 * Math.PI); ctx.stroke(); }
  ctx.fillStyle = 'rgba(20,14,34,0.55)'; ctx.fillRect(W / 2 - 470, 112, 940, 14); // banner floor line
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,217,77,0.55)'; ctx.lineWidth = 2;
  roundRect(W / 2 - 470, 18, 940, 108, 22); ctx.stroke();
  const heroPlane = S.PLANES.find(pl => pl.id === career.plane);
  hangarPlane(800, 72, 0.74, { sparrow: '#c33d2e', kestrel: '#2c6e8f', albatross: '#7a5aa0' }[career.plane] || '#c33d2e', heroPlane.name);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 12.5px Arial';
  ctx.fillText('✉  DIVE POST AIR MAIL', 204, 33);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 40px Arial';
  ctx.fillText('THE HANGAR', 202, 75);
  ctx.fillStyle = '#e8452c'; ctx.fillRect(204, 82, 228, 4);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '900 16px Arial';
  ctx.fillText(career.stamps + ' stamps · ' + career.delivered.length + '/24 sorties · ' + career.feats.length + '/28 feats · ' + (career.owned || career.refits).length + '/18 refits owned', 204, 103);
  ctx.fillStyle = 'rgba(255,240,210,0.85)'; ctx.font = '700 14px Arial';
  const stowedN = (career.owned || career.refits).length - career.refits.length;
  ctx.fillText('BUILD: ' + heroPlane.name.toUpperCase() + ' · ' + career.refits.length + ' fitted · ' + stowedN + ' stowed for the landing · swap free both ways', 204, 120);
  ctx.textAlign = 'center';
  // plane selector: 3 mail-planes, honest trade-offs
  S.PLANES.forEach((pl, i) => {
    const x = W / 2 - 452 + i * 308, sel = career.plane === pl.id;
    button(x, 132, 296, 48, '', () => { career.plane = pl.id; save(); },
      { fill: sel ? 'rgba(160,44,30,0.9)' : 'rgba(16,24,34,0.8)', size: 14 });
    ctx.fillStyle = '#ffffff'; ctx.font = '900 15px Arial'; ctx.textAlign = 'center';
    ctx.fillText((sel ? '✓ ' : '') + pl.name.toUpperCase() + ' — ' + pl.desc, x + 148, 152);
    ctx.fillStyle = '#ffd94d'; ctx.font = '900 13px Arial';
    const pct = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
    ctx.fillText('DIVE ' + (pl.thrust === 1 ? '—' : pct(pl.thrust - 1)) + ' · STALL ' + (pl.stall === 0 ? '—' : (pl.stall > 0 ? '+' : '') + pl.stall) + ' · TURN ' + (pl.turn === 1 ? '—' : pct(pl.turn - 1)), x + 148, 171);
  });
  const gw = 296, gh = 47, gap = 6, x0 = W / 2 - 452, y0 = 198;
  const colHeads = ['ENGINE & SPEED', 'FOG & TIME', 'STAYING ALIVE'];
  colHeads.forEach((h, ci) => { ctx.fillStyle = 'rgba(255,233,168,0.9)'; ctx.font = '900 11.5px Arial'; ctx.textAlign = 'left';
    ctx.fillText(h, x0 + ci * (gw + gap) + 4, y0 - 6); });
  const colOrder = ['prop','lamp','wing','feather','tank','flask','polish','goggles','scarf','trim','map','skids','rudder','crate','bell','brake','sack','boots']; // row-major interleave of the 3 build columns
  colOrder.map(id => S.REFITS.find(r => r.id === id)).forEach((r, i) => {
    const x = x0 + (i % 3) * (gw + gap), y = y0 + Math.floor(i / 3) * (gh + gap);
    const fitted = career.refits.includes(r.id);
    const owned = (career.owned || career.refits).includes(r.id);
    const afford = career.stamps >= r.cost;
    // refits are stowable: a fitted refit that fights your flying style
    // (speed stack, scarf bounce) must not be a permanent purchase trap.
    button(x, y, gw, gh, '', () => {
      if (Date.now() - (hangarToggleAt[r.id] || 0) < 450) return; // double-click must not buy-then-stow
      hangarToggleAt[r.id] = Date.now();
      if (fitted) career.refits = career.refits.filter(id => id !== r.id);
      else if (owned) career.refits.push(r.id);
      else if (afford) {
        career.stamps -= r.cost; career.owned.push(r.id); career.refits.push(r.id);
        if (career.owned.length >= 10 && !career.feats.includes('refitter')) career.feats.push('refitter');
      } else return;
      save();
    }, { fill: fitted ? 'rgba(24,74,44,0.82)' : owned ? 'rgba(74,58,24,0.82)' : 'rgba(16,24,34,0.74)',
         stroke: fitted ? '#57d977' : owned || afford ? 'rgba(255,217,77,0.7)' : 'rgba(255,255,255,0.25)' });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff'; ctx.font = '900 17px Arial';
    ctx.fillText((fitted ? '✓ ' : '') + r.name, x + 12, y + 21);
    ctx.fillStyle = '#bcd6e6'; ctx.font = '700 12.5px Arial'; ctx.fillText(r.desc.slice(0, 44), x + 12, y + 39);
    ctx.textAlign = 'right'; ctx.fillStyle = fitted ? '#57d977' : '#ffd94d'; ctx.font = '900 15px Arial';
    ctx.fillText(fitted ? 'FITTED' : owned ? 'STOWED · fit free' : r.cost + ' stamps', x + gw - 12, y + 21);
  });
  const fy = y0 + 6 * (gh + gap) + 6;
  ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(16,24,34,0.72)';
  roundRect(W / 2 - 452, fy, 904, 74, 14); ctx.fill();
  ctx.fillStyle = '#ffd94d'; ctx.font = '900 19px Arial';
  ctx.fillText('★ ' + career.feats.length + '/28 feats · ' + career.delivered.length + '/24 sorties · Endless best ' + (career.best.endless || 0), W / 2, fy + 30);
  const nextFeats = S.FEATS.filter(ft => !career.feats.includes(ft.id)).slice(0, 3);
  ctx.fillStyle = 'rgba(255,240,210,0.88)'; ctx.font = '800 15px Arial';
  ctx.fillText('Next: ' + nextFeats.map(ft => ft.name + ' — ' + ft.desc.replace(/\.$/, '')).join('   ·   '), W / 2, fy + 56);
  button(W / 2 - 150, fy + 84, 300, 44, '← BACK TO SORTIES', () => screen = 'menu', { size: 20 });
  uiEnd();
}
function drawResult() {
  const { f, newFeats } = resultInfo;
  drawWorld(f);
  ctx.fillStyle = 'rgba(10,16,24,0.45)'; ctx.fillRect(0, 0, W, H);
  buttons = []; uiBegin(); // scale like menu/hangar: the fixed 720px panel clipped in small windows
  const win = f.state === 'win';
  ctx.fillStyle = 'rgba(16,24,34,0.88)'; roundRect(W / 2 - 360, 72, 720, 510, 26); ctx.fill(); // tall enough for a many-feat flight, wrapped below
  ctx.strokeStyle = win ? '#57d977' : '#ff5c4d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = win ? '#57d977' : '#ff8a7a'; ctx.font = '900 64px Arial';
  ctx.fillText(win ? 'DELIVERED! ✉' : (f.mode === 'endless' && /fog closed/i.test(f.endReason) ? 'FOG GOT YOU' : 'NOT DELIVERED'), W / 2, 176);
  ctx.fillStyle = '#ffffff';
  let reasonSize = 21;
  ctx.font = '700 ' + reasonSize + 'px Arial';
  while (ctx.measureText(f.endReason).width > 660 && reasonSize > 14) { reasonSize--; ctx.font = '700 ' + reasonSize + 'px Arial'; }
  ctx.fillText(f.endReason, W / 2, 216);
  ctx.font = '800 22px Arial'; ctx.fillStyle = '#ffe9a8';
  const lines = f.mode === 'endless'
    ? [`Rings threaded: ${f.ringsHit}   ·   Best: ${career.best.endless || 0}`, `Top speed ${Math.round(f.maxSpeed * 3.6)} km/h · stalls ${f.stalls}`]
    : [`Mail rings ${Math.min(f.sortie.quota - (f.refits.includes('sack') ? 1 : 0), f.ringsHit - Math.max(0, f.bonusHit - 2))} / ${f.sortie.quota - (f.refits.includes('sack') ? 1 : 0)} needed   ·   Fog left ${Math.max(0, Math.ceil(f.fogLeft))}s`,
       win ? `+${f.stamps} stamps${f.replay ? ' (replay rate)' : ''} · grade ${f.report ? f.report.grade : 'A'} · ${career.delivered.length}/24 sorties` : `Top speed ${Math.round(f.maxSpeed * 3.6)} km/h · choices: ${f.choiceLog.join(', ') || 'none'}`];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 266 + i * 36));
  let reportEndY = 326;
  if (f.report) {
    ctx.fillStyle = '#bcd6e6'; ctx.font = '700 17px Arial';
    const words = ('WHAT HAPPENED — ' + f.report.what).split(' ');
    let line = '', ly = 326;
    for (const w of words) {
      if (ctx.measureText(line + ' ' + w).width > 660 && line) { ctx.fillText(line, W / 2, ly); ly += 24; line = w; }
      else line = line ? line + ' ' + w : w;
    }
    if (line) ctx.fillText(line, W / 2, ly);
    reportEndY = ly;
  }
  if (newFeats.length) {
    // wrapped, below the report: one flight can earn a dozen feats and
    // the old single line ran several panel-widths off both edges
    ctx.fillStyle = '#ffd94d'; ctx.font = '900 18px Arial';
    const featText = '★ New feat' + (newFeats.length > 1 ? 's' : '') + ': ' +
      newFeats.map(id => S.FEATS.find(x => x.id === id).name).join(' · ');
    let line = '', ly = Math.max(398, reportEndY + 30);
    for (const w of featText.split(' ')) {
      if (ctx.measureText(line + ' ' + w).width > 660 && line) { ctx.fillText(line, W / 2, ly); ly += 23; line = w; }
      else line = line ? line + ' ' + w : w;
    }
    if (line) ctx.fillText(line, W / 2, ly);
  }
  const next = S.SORTIES.find(s => !career.delivered.includes(s.id));
  if (win && next && f.mode === 'campaign')
    button(W / 2 - 330, 500, 320, 58, 'NEXT: ' + next.name.toUpperCase(), () => startSortie(next), { fill: 'rgba(24,100,54,0.92)', size: 19 });
  else
    button(W / 2 - 330, 500, 320, 58, f.mode === 'endless' ? 'FLY THE FOG AGAIN' : 'TRY AGAIN', () => f.mode === 'endless' ? startEndless() : startSortie(f.sortie), { fill: 'rgba(160,44,30,0.92)', size: 20 });
  button(W / 2 + 10, 500, 320, 58, '🛠 HANGAR', () => screen = 'hangar', { size: 20 });
  uiEnd();
}

// ------------------------------------------------------------- shot staging (real renders, scripted state)
function stageShot(n) {
  career = { stamps: 9, delivered: [1, 2, 3, 4, 5, 6], refits: ['prop', 'wing', 'lamp', 'bell', 'trim'], owned: ['prop', 'wing', 'lamp', 'bell', 'trim'], feats: ['first', 'diver', 'gold'], best: { endless: 14 }, plane: 'sparrow' };
  if (n === '4') { // hangar proof: a mid-career save, so depth reads at a glance (17/24, 11/28, refits fitted)
    // Kestrel control build: Long Wing buys back its early stall, the two
    // pure-speed refits stay stowed — she dives hard enough, landing is
    // where speed kills. The build, not a shopping list.
    career = { stamps: 14, delivered: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17],
      refits: ['prop', 'wing', 'brake', 'lamp', 'rudder', 'trim', 'skids', 'map'],
      owned: ['prop', 'wing', 'brake', 'lamp', 'rudder', 'trim', 'skids', 'map', 'polish', 'feather'],
      feats: ['first', 'perfect', 'diver', 'ridge', 'river', 'grease', 'rich', 'swift', 'careful', 'half', 'gold', 'refitter'],
      best: { endless: 14 }, plane: 'kestrel' };
    screen = 'hangar'; return;
  }
  if (n === '1') {           // hero: diving at the giant gold ring, engine lit
    flight = S.newFlight(S.SORTIES[6], career.refits, career.plane); // Wheat Dusk: sunset-poster hero
    const r = flight.course.rings[4]; // the gold ring (every 5th), dead ahead
    flight.course.rings.forEach((q, i) => { if (i < 4) q.hit = true; });
    flight.x = r.x + 34; flight.y = r.y + 26; flight.z = r.z + 128; // offset line: whole gold ring clears wing AND nose, dotted dive line aims at it
    flight.pitch = -0.50; flight.bank = -0.48; // steep banked dive: foreshortened airframe + diagonal wings read as falling, not hovering
    flight.speed = 66; flight.thrust = 15;
    flight.ringsHit = 4; flight.goldHit = 0; flash('THE ENGINE ONLY RUNS DOWNHILL', 99);
  } else if (n === '2') {    // canyon choice gates, both lines labelled
    flight = S.newFlight(S.SORTIES[3], career.refits);
    const g = flight.course.gates[0];
    flight.course.rings.forEach((q, i) => { if (i < 3) q.hit = true; else if (i < 5) q.missed = true; }); // no third target between the gates
    flight.x = -20; flight.y = 122; flight.z = g.z + 470; // river gate clears the nose, both gates read as one fork
    flight.pitch = -0.30; flight.bank = -0.14; flight.speed = 49; flight.thrust = 8;
    flight.ringsHit = 3; flash('', 0);
  } else if (n === '3') {    // landing approach, runway ahead, mail aboard
    flight = S.newFlight(S.SORTIES[1], career.refits);
    const rw = flight.course.runway;
    flight.course.rings.forEach((q, i) => { if (i < 5) q.hit = true; else q.missed = true; });
    flight.x = 155; flight.y = 32; flight.z = rw.z + 115; flight.heading = -0.17; // aligned final: strip runs centre-frame to the vanishing point // turning onto final: strip fully clear of the wing, threshold/centreline/edge lights all read
    flight.pitch = -0.08; flight.bank = -0.18; flight.speed = 28; flight.thrust = 0.6; // glide: gauge reads ENGINE OFF, the dive rule proven from the other side
    flight.ringsHit = 5; flight.fogLeft = 38; flash('FINAL APPROACH — EASE HER DOWN', 99); // caps like the hero banner: the landing reads in the same 3 seconds
  }
  screen = 'fly';
}

// ------------------------------------------------------------- main loop
let last = performance.now(), prevRings = 0, acc = 0, brakeHintAt = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused && !showHelp) tGlobal += dt; // flash/stall timers must not drain under pause/help
  if (screen === 'fly' && flight && !paused && !showHelp && !shot) { // reading help must not drain fog or fly into the pines
    const input = readInput();
    const before = flight.ringsHit;
    acc = Math.min(acc + dt, 0.12);
    while (acc >= 1 / 60 && flight.state === 'flying') { S.step(flight, input, 1 / 60); acc -= 1 / 60; }
    if (input.brake && !flight.refits.includes('brake') && tGlobal > brakeHintAt) {
      flash('No dive brake fitted — the Hangar sells one for 2 stamps.', 2.2); brakeHintAt = tGlobal + 7;
    }
    if (flight.ringsHit > before) { chime(true); flash('✉ Ring ' + flight.ringsHit + ' — mail away!', 1.6); }
    if (flight.flash) { flash(flight.flash, 2.6); flight.flash = ''; }
    if (AC && engGain && !muted) {
      engGain.gain.value = 0.015 + Math.min(1, (flight.thrust || 0) / 15) * 0.05;
      engOsc.frequency.value = 48 + flight.speed * 0.9 + (flight.thrust || 0) * 3;
    }
    if (flight.state !== 'flying') { chime(flight.state === 'win'); finishFlight(); }
  } else if (engGain) engGain.gain.value = 0;
  if (screen === 'menu') drawMenu();
  else if (screen === 'hangar') drawHangar();
  else if (screen === 'result') drawResult();
  else if (screen === 'fly' && flight) { buttons = []; drawWorld(flight); drawHUD(flight); }
  if (shot) window.__ready = true;
  requestAnimationFrame(frame);
}
if (shot) stageShot(shot);
window.__game = { get screen() { return screen; }, get flight() { return flight; }, startSortie, S };
requestAnimationFrame(frame);
