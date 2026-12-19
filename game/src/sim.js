// DIVE POST — pure simulation + hand-authored content.
// The one-line mechanic: THE ENGINE ONLY RUNS DOWNHILL.
// Throttle is welded open, but the little mail-plane's engine only bites
// when the nose is below the horizon. Dive to earn speed, climb to spend
// it, thread the mail rings, and land before the valley fog closes in.
//
// This file has no DOM and no rendering. It runs in the browser and in
// Node (test.mjs imports it), so every rule below is unit-testable.

'use strict';

// ---------------------------------------------------------------- content
// 24 hand-authored sorties (two seasons of mail). Each names its valley, cargo, wind, fog budget
// and ring pattern; ring positions are laid out from the authored pattern
// (the patterns and counts are the hand-made part, placement is derived).
const SORTIES = [
  { id: 1,  name: 'First Post',        valley: 'coast',  cargo: 'Letters',    rings: 6,  wind: 0, fog: 150, pattern: 'gentle',  quota: 4,  note: 'Learn the dive. The sea does the rest.' },
  { id: 2,  name: 'Lighthouse Run',    valley: 'coast',  cargo: 'Parcels',    rings: 7,  wind: 2, fog: 145, pattern: 'sweep',   quota: 5,  note: 'Round the light, mind the crosswind.' },
  { id: 3,  name: 'Harbour Letters',   valley: 'coast',  cargo: 'Letters',    rings: 8,  wind: 3, fog: 140, pattern: 'steps',   quota: 6,  note: 'High ring, low ring. Spend, then earn.' },
  { id: 4,  name: 'Pine Canyon',       valley: 'canyon', cargo: 'Medicine',   rings: 8,  wind: 2, fog: 140, pattern: 'slalom',  quota: 6,  note: 'The canyon walls do the steering if you let them.' },
  { id: 5,  name: 'River Post',        valley: 'canyon', cargo: 'Parcels',    rings: 9,  wind: 4, fog: 135, pattern: 'sweep',   quota: 7,  note: 'Follow the river. It knows the way down.' },
  { id: 6,  name: 'Eagle Shelf',       valley: 'canyon', cargo: 'Film Reels', rings: 9,  wind: 5, fog: 130, pattern: 'steps',   quota: 7,  note: 'Climb on credit, pay it back in the dive.' },
  { id: 7,  name: 'Dusk Delivery',     valley: 'dusk',   cargo: 'Letters',    rings: 10, wind: 4, fog: 130, pattern: 'slalom',  quota: 8,  note: 'Last light over the wheat. Rings glow first.' },
  { id: 8,  name: 'Wheatfield Wire',   valley: 'dusk',   cargo: 'Telegrams',  rings: 10, wind: 6, fog: 125, pattern: 'sweep',   quota: 8,  note: 'A telegram cannot wait for the fog.' },
  { id: 9,  name: 'First Snow',        valley: 'snow',   cargo: 'Medicine',   rings: 10, wind: 5, fog: 125, pattern: 'steps',   quota: 8,  note: 'White valley, gold rings, no second chances.' },
  { id: 10, name: 'Frostline Pass',    valley: 'snow',   cargo: 'Parcels',    rings: 11, wind: 7, fog: 120, pattern: 'slalom',  quota: 9,  note: 'The pass funnels the wind. Ride it or fight it.' },
  { id: 11, name: 'Storm Post',        valley: 'dusk',   cargo: 'Medicine',   rings: 12, wind: 9, fog: 150, pattern: 'steps',   quota: 10, weather: 'gusts', note: 'Dive hard. The storm is diving too.' },
  { id: 12, name: 'The Long Downhill', valley: 'snow',   cargo: 'Letters',    rings: 14, wind: 8, fog: 150, pattern: 'sweep',   quota: 12, note: 'Every valley you know, one long fall home.' },
  { id: 13, name: 'Ember Gorge',       valley: 'gorge',  cargo: 'Glass Jars', rings: 10, wind: 4, fog: 150, pattern: 'zigzag',  quota: 8,  weather: 'gusts', note: 'Red rock, hot air rising. Dive through the shimmer.' },
  { id: 14, name: 'Cactus Wire',       valley: 'gorge',  cargo: 'Wedding Rings',  rings: 11, wind: 6, fog: 130, pattern: 'slalom',  quota: 9,  weather: 'gusts', note: 'The gorge breathes in gusts. Time your falls.' },
  { id: 15, name: 'Spring Meadow',     valley: 'meadow', cargo: 'Seed Packets', rings: 10, wind: 3, fog: 140, pattern: 'spiral', quota: 8,  weather: 'calm',  note: 'Blossom below, gold rings above. Gentle season.' },
  { id: 16, name: 'Bee Line',          valley: 'meadow', cargo: 'Honey Pots', rings: 11, wind: 5, fog: 130, pattern: 'figure8', quota: 9,  weather: 'gusts', note: 'Straight as a bee, if a bee dove for a living.' },
  { id: 17, name: 'Crown of Pines',    valley: 'canyon', cargo: 'Maps',       rings: 12, wind: 6, fog: 125, pattern: 'crown',   quota: 10, weather: 'gusts', note: 'High crown, low river. Altitude is money.' },
  { id: 18, name: 'Night Ferry',       valley: 'dusk',   cargo: 'Medicine',   rings: 12, wind: 7, fog: 155, pattern: 'spiral',  quota: 10, weather: 'front', note: 'The front is coming. Out-dive it.' },
  { id: 19, name: 'Harbour Storm',     valley: 'coast',  cargo: 'Parcels',    rings: 12, wind: 9, fog: 175, pattern: 'zigzag',  quota: 10, weather: 'front', note: 'Whitecaps below. The lighthouse counts your rings.' },
  { id: 20, name: 'Avalanche Post',    valley: 'snow',   cargo: 'Film Reels', rings: 13, wind: 8, fog: 155, pattern: 'crown',   quota: 11, weather: 'front', note: 'Quiet snow, loud wind. Land soft or not at all.' },
  { id: 21, name: 'Ember Crown',       valley: 'gorge',  cargo: 'Birthday Cake', rings: 13, wind: 8, fog: 155, pattern: 'crown', quota: 11, weather: 'front', note: 'A cake over a gorge. No pressure.' },
  { id: 22, name: 'Meadow Marathon',   valley: 'meadow', cargo: 'Sheet Music',    rings: 14, wind: 6, fog: 145, pattern: 'spiral',  quota: 12, weather: 'gusts', note: 'Fourteen rings of spring. Spend height wisely.' },
  { id: 23, name: 'The Front Runner',  valley: 'dusk',   cargo: 'Telegrams',  rings: 14, wind: 10, fog: 185, pattern: 'zigzag', quota: 12, weather: 'front', note: 'Race the weather front itself. Dive or be fog.' },
  { id: 24, name: 'Postmaster General', valley: 'gorge', cargo: 'Letters',   rings: 16, wind: 9, fog: 195, pattern: 'crown',   quota: 14, weather: 'front', note: 'Every valley, every gust, one last long downhill.' },
];

// 6 hand-built valleys (palette + terrain character), reused across sorties.
const VALLEYS = {
  coast:  { label: 'Dawn Coast',   sky: ['#7ec8e3', '#fde8c8'], sun: '#fff3b0', low: '#3e9c6b', mid: '#2e7d52', high: '#7fae56', rock: '#9a8a72', water: '#2e86ab', fog: '#eaf6fb' },
  canyon: { label: 'Pine Canyon',  sky: ['#8fd0f0', '#ffe9d2'], sun: '#fff7cc', low: '#4a9e57', mid: '#2f6e46', high: '#6b8f5a', rock: '#a9744f', water: '#3aa6a0', fog: '#eef7ee' },
  dusk:   { label: 'Wheat Dusk',   sky: ['#4a4a9f', '#ff9a5c'], sun: '#ffd27d', low: '#d99a4a', mid: '#b8763a', high: '#8a5a44', rock: '#6e4a52', water: '#5f83b4', fog: '#f7e3cf' },
  snow:   { label: 'Snow Pass',    sky: ['#a8c8e8', '#f2f6fb'], sun: '#ffffff', low: '#e8eef4', mid: '#cfdce8', high: '#aebfd2', rock: '#7e8ea3', water: '#9fc6dd', fog: '#ffffff' },
  gorge:  { label: 'Ember Gorge',  sky: ['#7a4a8f', '#ff9a5c'], sun: '#ffd27d', low: '#c46a3d', mid: '#a44e2e', high: '#7d3a2a', rock: '#5d2e33', water: '#4a7d8f', fog: '#f2c9a8' },
  meadow: { label: 'Spring Meadow', sky: ['#8fd8c8', '#fdf3c8'], sun: '#fff7cc', low: '#7ec850', mid: '#4da653', high: '#8fbf6a', rock: '#8a9a72', water: '#4ab8c8', fog: '#eef7e8' },
};

// 3 weather fronts: calm air, gusting crosswind, a closing front that
// also eats the fog clock faster. Named in the sortie briefing.
const WEATHER = {
  calm:  { label: 'Steady Air',      gust: 0,   fogRate: 1 },
  gusts: { label: 'Gusting Crosswind', gust: 3.2, fogRate: 1 },
  front: { label: 'Closing Front', gust: 5.5, fogRate: 1.18 },
};

// 3 mail-planes, picked in the hangar: honest trade-offs, no best one.
const PLANES = [
  { id: 'sparrow', name: 'Sparrow', desc: 'Balanced post plane.', thrust: 1, stall: 0, turn: 1 },
  { id: 'kestrel', name: 'Kestrel', desc: 'Dives hard, stalls early.', thrust: 1.18, stall: 3, turn: 0.92 },
  { id: 'albatross', name: 'Albatross', desc: 'Floats, turns wide.', thrust: 0.85, stall: -4, turn: 0.85 }, // float is its edge; thrust pays for it (at 0.88 the full refit stack erased the trade-off: 24/24 vs 22/24)
];

// 18 hand-authored refits, bought with stamps earned on deliveries.
const REFITS = [
  { id: 'prop',    name: 'Big Prop',      cost: 2, desc: 'Engine bites harder in a dive.' },
  { id: 'wing',    name: 'Long Wing',     cost: 2, desc: 'Stall comes later, climbs hold longer.' },
  { id: 'brake',   name: 'Dive Brake',    cost: 2, desc: 'Hold B to bleed speed on landing.' },
  { id: 'sack',    name: 'Extra Mail Sack', cost: 3, desc: 'Delivery quota drops by one ring.' },
  { id: 'lamp',    name: 'Fog Lamp',      cost: 3, desc: 'Rings glow through thicker fog.' },
  { id: 'rudder',  name: 'Big Rudder',    cost: 3, desc: 'Turns bite quicker in crosswind.' },
  { id: 'tank',    name: 'Fog Margin',    cost: 4, desc: '+20 seconds before the fog closes.' },
  { id: 'scarf',   name: 'Lucky Scarf',   cost: 4, desc: 'One crash per sortie becomes a bounce.' },
  { id: 'feather', name: 'Feather Cowl',  cost: 3, desc: 'Less drag at speed — harder to land slow.' },
  { id: 'trim',    name: 'Trim Tabs',     cost: 2, desc: 'Pitch answers quicker.' },
  { id: 'skids',   name: 'Meadow Skids',  cost: 3, desc: 'Forgiving touchdown: steeper/faster OK.' },
  { id: 'bell',    name: 'Ring Bell',     cost: 4, desc: 'Rings forgive a wider miss.' },
  { id: 'flask',   name: 'Thermos Flask', cost: 2, desc: 'Steady hands: stall comes later still.' },
  { id: 'map',     name: 'Valley Map',    cost: 3, desc: 'River gate buys +30 s instead of +20.' },
  { id: 'boots',   name: 'Heavy Boots',   cost: 3, desc: 'Crosswind drift halved.' },
  { id: 'polish',  name: 'Wax Polish',    cost: 4, desc: 'Higher dive top speed — harder to land slow.' },
  { id: 'goggles', name: 'Fog Goggles',   cost: 4, desc: 'Fog clock runs 10% slower.' },
  { id: 'crate',   name: 'Stamp Crate',   cost: 5, desc: '+1 stamp on every delivery.' },
];

// 28 hand-authored feats.
const FEATS = [
  { id: 'first',    name: 'First Delivery',   desc: 'Land one sortie with the mail.' },
  { id: 'perfect',  name: 'Clean Sack',       desc: 'Every ring, one sortie.' },
  { id: 'diver',    name: 'Full Dive',        desc: 'Hit 70 m/s in a dive.' },
  { id: 'climber',  name: 'On Credit',        desc: 'Climb 40 m on spent speed.' },
  { id: 'ridge',    name: 'Ridge Runner',     desc: 'Take the ridge gate and deliver.' },
  { id: 'river',    name: 'River Rat',        desc: 'Take the river gate and deliver.' },
  { id: 'grease',   name: 'Greased It',       desc: 'Soft, slow touchdown: under 3 m/s descent.' },
  { id: 'fog',      name: 'Beat the Fog',     desc: 'Land with under 10 s of fog left.' },
  { id: 'stall',    name: 'Stall Dancer',     desc: 'Stall 3 times in one sortie.' },
  { id: 'campaign', name: 'Postmaster',       desc: 'Deliver all 24 sorties.' },
  { id: 'endless',  name: 'Fog Runner',       desc: '20 rings in Endless Fog.' },
  { id: 'rich',     name: 'Stamp Collector',  desc: 'Hold 10 stamps at once.' },
  { id: 'swift',    name: 'Ahead of Fog',     desc: 'Deliver with 45+ s of fog left.' },
  { id: 'careful',  name: 'No Drama',         desc: 'Deliver without stalling once.' },
  { id: 'daredevil', name: 'Stone Fall',      desc: 'Hit 80 m/s in a dive.' },
  { id: 'high',     name: 'Thin Air',         desc: 'Climb above 260 m.' },
  { id: 'low',      name: 'Hedge Hopper',     desc: 'Skim under 18 m clearance at speed.' },
  { id: 'bothgates', name: 'Both Lines',      desc: 'Take ridge and river in one sortie.' },
  { id: 'half',     name: 'Season Half',      desc: 'Deliver 12 sorties.' },
  { id: 'endless10', name: 'Fog Dabbler',     desc: '10 rings in Endless Fog.' },
  { id: 'endless30', name: 'Fog Legend',      desc: '30 rings in Endless Fog.' },
  { id: 'rich20',   name: 'Stamp Baron',      desc: 'Hold 20 stamps at once.' },
  { id: 'bounce',   name: 'Scarf Save',       desc: 'Bounce off the pines and still deliver.' },
  { id: 'gorge',    name: 'Ember Runner',     desc: 'Deliver in Ember Gorge.' },
  { id: 'meadow',   name: 'Spring Post',      desc: 'Deliver in Spring Meadow.' },
  { id: 'front',    name: 'Front Runner',     desc: 'Deliver against a closing front.' },
  { id: 'gold',     name: 'Gold Thread',      desc: 'Thread 3 gold rings in one flight.' },
  { id: 'refitter', name: 'Full Hangar',      desc: 'Own 10 refits.' }, // awarded on owned count (stowed refits count), not fitted
];

const CARGO = ['Letters', 'Parcels', 'Medicine', 'Film Reels', 'Telegrams', 'Birthday Cake', 'Glass Jars', 'Seed Packets', 'Honey Pots', 'Maps', 'Sheet Music', 'Wedding Rings'];

// ---------------------------------------------------------------- terrain
// Analytic valley: floor near x=0 (river line), ridges rising to both sides,
// gentle undulation along the course. Deterministic, no assets.
function terrainHeight(valley, x, z) {
  const side = Math.pow(Math.min(Math.abs(x) / 400, 1.7), 2.1) * 135;
  // valley floor stays smooth and low so the river and the strip read clearly
  const floorFade = Math.min(1, Math.max(0, (Math.abs(x) - 55) / 110));
  const roll = (Math.sin(z * 0.004 + x * 0.002) * 9 + Math.cos(z * 0.011) * 5) * floorFade;
  const ridgeNoise = Math.sin(x * 0.021 + z * 0.006) * Math.min(Math.abs(x) / 90, 1) * 16 * floorFade;
  let h = side + roll + ridgeNoise;
  if (valley === 'coast') h += Math.max(0, (x - 190)) * 0.12; // sea shelf to the east stays low
  if (valley === 'snow') h *= 1.25;
  if (valley === 'gorge') h *= 1.35;            // steep red walls
  if (valley === 'meadow') h *= 0.72;           // soft rolling spring hills
  return Math.max(0, h);                        // valley floor never sinks below the river
}

// ---------------------------------------------------------------- course
// Ring layout from the sortie's authored pattern. Course runs toward -z.
function buildCourse(sortie) {
  const rings = [];
  const spacing = 340;
  for (let i = 0; i < sortie.rings; i++) {
    const t = sortie.rings === 1 ? 0 : i / (sortie.rings - 1);
    let x = 0, y = 120;
    if (sortie.pattern === 'gentle') { x = Math.sin(t * 3.1) * 55; y = 115 + Math.sin(t * 4.2) * 22; }
    if (sortie.pattern === 'sweep')  { x = Math.sin(t * 5.4) * 120; y = 125 + Math.cos(t * 3.6) * 34; }
    if (sortie.pattern === 'steps')  { x = (i % 2 ? 85 : -85); y = i % 2 ? 78 : 168; }
    if (sortie.pattern === 'slalom') { x = Math.sin(t * 9.0) * 105; y = 118 + Math.sin(t * 7.0) * 40; }
    if (sortie.pattern === 'zigzag') { x = (i % 2 ? 125 : -125); y = 105 + (i % 3) * 26; }
    if (sortie.pattern === 'spiral') { const a = t * Math.PI * 4; x = Math.cos(a) * 95; y = 125 + Math.sin(a) * 48; }
    if (sortie.pattern === 'crown')  { x = Math.sin(t * 6.3) * 70; y = 92 + Math.abs(Math.sin(t * 9.4)) * 96; }
    if (sortie.pattern === 'figure8'){ x = Math.sin(t * Math.PI * 2) * 130; y = 122 + Math.sin(t * Math.PI * 4) * 38; }
    // every 5th ring is gold: smaller, worth +5 s of fog (ringGrader)
    const gold = (i % 5 === 4);
    rings.push({ x, y, z: -420 - i * spacing, r: gold ? 20 : 26, gold, hit: false, missed: false, bonus: false });
  }
  const endZ = -420 - sortie.rings * spacing - 520;
  // Two mid-run choice gates: ridge (bonus rings, more wind) vs river
  // (calm air, +20 s of fog). After ring 3, then ring 7 — earlier on
  // short sorties so every sortie really offers both choices.
  const gates = [];
  for (const after of [...new Set([2, Math.min(6, sortie.rings - 3)])]) {
    if (sortie.rings > after + 2) {
      const gz = -420 - after * spacing - spacing / 2;
      gates.push({ z: gz, taken: null,
        ridge: { x: -150, y: 175, r: 34 }, river: { x: 130, y: 72, r: 34 } });
    }
  }
  return { rings, gates, runway: { x: 0, z: endZ, len: 420, wid: 56, heading: 0 }, endZ };
}

// ---------------------------------------------------------------- flight
const G = 9.81;
function newFlight(sortie, refitsOwned, planeId) {
  const plane = PLANES.find(pl => pl.id === planeId) || PLANES[0];
  refitsOwned = Array.isArray(refitsOwned) ? [...new Set(refitsOwned.filter(id => REFITS.some(r => r.id === id)))] : [];
  const course = buildCourse(sortie);
  return {
    mode: 'campaign', sortie, course,
    // cliff-ramp launch: airborne at speed, nose slightly down so the
    // engine is already biting — the mechanic teaches itself in second one.
    x: 0, y: 150, z: 60, heading: 0, pitch: -0.14, bank: 0, speed: 42,
    time: 0, fogLeft: sortie.fog + (refitsOwned.includes('tank') ? 20 : 0),
    fogMax: sortie.fog + (refitsOwned.includes('tank') ? 20 : 0),
    wind: sortie.wind, ringsHit: 0, bonusHit: 0, stalls: 0, wasStalled: false,
    maxSpeed: 0, climbCredit: 0, climbBase: 150, choiceLog: [],
    bounced: false, state: 'flying', endReason: '', stamps: 0,
    refits: refitsOwned.slice(), plane,
    goldHit: 0, maxY: 150, minClear: 999, pendingClear: 999,
    weather: WEATHER[sortie.weather] || WEATHER.calm, windEff: sortie.wind,
    braking: false, quotaWarned: false, stalled: false, stallArmed: true,
    landingGrade: '', report: null,
  };
}

function newEndless(refitsOwned, seed, planeId) {
  const sortie = { id: 0, name: 'Endless Fog', valley: 'dusk', cargo: 'Letters',
    rings: 999, wind: 4, fog: 45, pattern: 'sweep', quota: 999, note: '' };
  const f = newFlight(sortie, refitsOwned, planeId);
  f.mode = 'endless'; f.seed = Number.isFinite(seed) && seed ? Math.floor(seed) : 7;
  f.fogMax = f.refits.includes('tank') ? 80 : 60; // the endless cap: HUD bar must not sit full while ring time banks above the start
  f.course.rings = endlessRings(f.seed, 0, 14); f.spawned = 14;
  f.course.gates = [];
  return f;
}
function endlessRings(seed, from, count) {
  const out = [];
  let s = seed * 2654435761 >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let px = 0, py = 130;
  for (let i = 0; i < from + count; i++) {
    const gold = (i % 5 === 4);
    // clamp the step from the previous ring: independent uniform rings
    // could jump 250 m sideways in one 340 m spacing — a coin flip, not
    // a line. A hard-but-flyable step keeps endless about the diving.
    const x = Math.max(-130, Math.min(130, px + Math.max(-150, Math.min(150, (rnd() * 2 - 1) * 130 - px))));
    const y = Math.max(75, Math.min(185, py + Math.max(-70, Math.min(70, 75 + rnd() * 110 - py))));
    px = x; py = y;
    const r = { x, y, z: -420 - i * 340, r: gold ? 20 : 26, gold, hit: false, missed: false, bonus: false };
    if (i >= from) out.push(r);
  }
  return out;
}

// input: {pitch:-1..1 (pull up +), bank:-1..1, brake:bool}
function step(f, input, dt) {
  if (f.state !== 'flying') return f;
  dt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.05)) : 0;
  if (dt <= 0) return f; // no time passes: no landing, crash or collection
  input = input || {};
  const clampIn = v => Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
  input = { pitch: clampIn(input.pitch), bank: clampIn(input.bank), brake: !!input.brake };
  const prevX = f.x, prevY = f.y, prevZ = f.z;
  f.time += dt;
  const has = id => f.refits.includes(id);

  // --- diveThrust: the mechanic. Thrust only while diving; altitude is fuel.
  const dive = Math.max(0, -Math.sin(f.pitch));        // 0 level, 1 straight down
  const engine = (has('prop') ? 17 : 15.5) * f.plane.thrust * Math.min(1, dive * 2.6);
  f.thrust = engine;                                    // exposed for HUD/tests
  f.braking = input.brake && has('brake');
  // polish must out-slick feather: identical 0.90 drag made the pricier
  // refit a duplicate, and its 96 cap alone is unreachable (terminal ~77)
  const drag = 0.0038 * (has('feather') ? 0.90 : 1) * (has('polish') ? 0.87 : 1) * f.speed * f.speed + (input.brake && has('brake') ? 6 : 0);
  // idle putter holds level cruise ~36 m/s, but it has a service ceiling
  // (dies in the thin air above 190 m, gone by 240 m) and a governor: it
  // stops pushing as speed rises past cruise, so a shallow climb cannot
  // farm altitude or the Thin Air feat, drag refits cannot raise cruise
  // speed, and dive-earned speed is really spent in the climb. Real
  // height and speed are bought in dives, where the engine bites.
  // (Ungoverned, the full refit stack cruised at 43 m/s, dove at 91,
  // and a crude autopilot won FEWER sorties with every refit fitted
  // than with a brake alone — upgrades must not make the plane worse.)
  const idle = 5.2 * Math.max(0, Math.min(1, 1 - (f.y - 190) / 50)) * Math.max(0, Math.min(1, (44 - f.speed) / 8));
  const accel = engine - G * Math.sin(f.pitch) - drag + idle;
  f.speed = Math.max(8, Math.min(has('polish') ? 96 : 88, f.speed + accel * dt));
  f.maxSpeed = Math.max(f.maxSpeed, f.speed);

  // --- controls: authority fades at low speed, stall drops the nose
  const stallSpeed = (has('wing') ? 19 : 23) - (has('flask') ? 2 : 0) + f.plane.stall;
  // hysteresis: enter the stall below stallSpeed, leave it 4 m/s above,
  // so speed chattering on the threshold counts as one stall, not dozens.
  const stalled = f.wasStalled ? f.speed < stallSpeed + 4 : f.speed < stallSpeed;
  // count a stall once per genuine recovery: holding the nose up porpoises
  // through the threshold every few seconds and must not farm the feat.
  if (f.speed > stallSpeed + 12) f.stallArmed = true;
  if (stalled && !f.wasStalled && f.stallArmed) { f.stalls++; f.stallArmed = false; }
  f.wasStalled = stalled; f.stalled = stalled;
  const authority = Math.min(1, f.speed / 34);
  const targetPitch = stalled ? -0.42 : input.pitch * 0.52;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * (stalled ? 1.6 : has('trim') ? 3.4 : 2.6)) * (0.35 + authority * 0.65);
  const turnRate = (has('rudder') ? 0.62 : 0.5) * f.plane.turn * authority;
  f.bank += ((input.bank * 0.85) - f.bank) * Math.min(1, dt * 3.2);
  f.heading += Math.sin(f.bank) * turnRate * dt * 1.9;
  f.heading = Math.atan2(Math.sin(f.heading), Math.cos(f.heading));

  // --- integrate
  // weather front: gusting crosswind oscillates around the sortie wind
  f.windEff = f.wind + Math.sin(f.time * 0.55 + f.z * 0.001) * f.weather.gust;
  const vx = Math.sin(f.heading) * Math.cos(f.pitch) * f.speed + f.windEff * 0.48 * (has('boots') ? 0.5 : 1); // crosswind drift: crab against it
  const vz = -Math.cos(f.heading) * Math.cos(f.pitch) * f.speed;
  let vy = Math.sin(f.pitch) * f.speed;
  if (stalled) vy -= 7;
  f.x += vx * dt; f.z += vz * dt; f.y += vy * dt;
  f.vy = vy;
  f.maxY = Math.max(f.maxY, f.y);
  // a skim is level or climbing at low clearance AND getting away with
  // it: the clearance is only pending until the plane climbs back above
  // 30 m (or the flight ends without a crash, see end()). Recording it
  // outright handed Hedge Hopper to any fast dive into the pines — and
  // to level/climbing flight straight into a rising slope, whose last
  // steps read 2-14 m clearance before impact.
  const clearance = f.y - terrainHeight(f.sortie.valley, f.x, f.z);
  if (f.speed > 40 && vy >= 0 && (f.mode === 'endless' || f.z > f.course.runway.z + 600))
    f.pendingClear = Math.min(f.pendingClear, clearance);
  if (clearance > 30 && f.pendingClear < 999) {
    f.minClear = Math.min(f.minClear, f.pendingClear);
    f.pendingClear = 999;
  }
  // climb credit only counts while spending dive speed (above cruise):
  // an idle-putter climb must not farm the On Credit feat.
  if (vy > 0 && f.speed > 38) f.climbCredit = Math.max(f.climbCredit, f.y - f.climbBase);
  else if (vy <= 0) f.climbBase = Math.min(f.climbBase, f.y);

  // --- fog clock: expiry is judged AFTER rings/gates/landing below, so
  // threading a gold ring or touching down in the same step the clock
  // hits zero counts — the old order lost those flights on a tie.
  const endlessRamp = f.mode === 'endless' ? 1 + Math.min(1.2, Math.floor(f.ringsHit / 15) * 0.12) : 1;
  f.fogLeft -= dt * f.weather.fogRate * (has('goggles') ? 0.9 : 1) * endlessRamp;

  // --- rings
  for (const r of f.course.rings) {
    if (r.hit || r.missed) continue;
    if (prevZ >= r.z && f.z < r.z) { // crossed the ring plane this step
      const t = (prevZ - r.z) / Math.max(0.0001, prevZ - f.z);
      const d = Math.hypot(prevX + (f.x - prevX) * t - r.x, prevY + (f.y - prevY) * t - r.y);
      if (d <= r.r + (has('bell') ? 4 : 0)) {
        r.hit = true; f.ringsHit++; if (r.bonus) f.bonusHit++;
        // ridge bonus rings buy a little fog too: river was strictly
        // dominant (starter autopilot 20/24 river vs 2/24 ridge, all-refit
        // fog-left 107 s vs 28 s) because +20 s and calmer air beat quota
        // credit the player usually did not need, at +3 wind a gate.
        // +6 s a bonus ring (max +12 a gate, earned by threading both,
        // still well under river's guaranteed +20) makes ridge the
        // quota-and-some-time line instead of a trap.
        if (r.bonus) { f.fogLeft += 6; f.flash = 'Bonus ring — +6 s of fog!'; }
        if (r.gold) { f.goldHit++; f.fogLeft += 5; f.flash = '★ Gold ring — +5 s of fog!'; }
        if (f.mode === 'endless') f.fogLeft += 6;
      } else r.missed = true;
    }
  }
  if (f.mode === 'endless') {
    const last = f.course.rings[f.course.rings.length - 1];
    if (last && f.z < last.z + 1600) {
      const from = f.spawned != null ? f.spawned : f.course.rings.length;
      f.course.rings.push(...endlessRings(f.seed, from, 8));
      f.spawned = from + 8;
    }
    // prune resolved rings far behind: endless must not grow (or be
    // scanned by the renderer) without bound on a long run. Counters
    // (ringsHit/goldHit) are separate, so nothing is lost.
    if (f.course.rings.length > 40)
      f.course.rings = f.course.rings.filter(r => !(r.hit || r.missed) || r.z <= f.z + 600); // behind = larger z
  }

  // --- choice gates: judged at the gate plane, like the rings. The
  // old 20 m window past the plane let a late swerve collect a gate
  // already flown past; the choice is flown through, not near.
  for (const g of f.course.gates) {
    if (g.taken || !(prevZ >= g.z && f.z < g.z)) continue;
    const gt = (prevZ - g.z) / Math.max(0.0001, prevZ - f.z);
    const gx = prevX + (f.x - prevX) * gt, gy = prevY + (f.y - prevY) * gt;
    const dRidge = Math.hypot(gx - g.ridge.x, gy - g.ridge.y);
    const dRiver = Math.hypot(gx - g.river.x, gy - g.river.y);
    if (dRidge <= g.ridge.r + 14) {
      g.taken = 'ridge'; f.choiceLog.push('ridge'); f.wind += 2;
      // two bonus rings up on the ridge line, ahead of the gate; a
      // touch wider than authored rings (29 vs 26) — the ridge line
      // is flown in rising wind, off the authored line
      f.course.rings.push(
        { x: -125, y: 180, z: g.z - 300, r: 29, hit: false, missed: false, bonus: true },
        { x: -75, y: 145, z: g.z - 620, r: 29, hit: false, missed: false, bonus: true });
      f.course.rings.sort((a, b) => b.z - a.z);
      f.flash = 'Ridge line — +2 bonus rings, wind rising!';
    } else if (dRiver <= g.river.r + 14) {
      g.taken = 'river'; f.choiceLog.push('river'); f.fogLeft += has('map') ? 30 : 20; f.wind = Math.max(0, f.wind - 2);
      f.flash = 'River line — +' + (has('map') ? 30 : 20) + ' s of fog, calmer air.';
    } else g.taken = 'none';
  }

  if (f.mode === 'campaign' && !f.quotaWarned) {
    // Checked after the choice gates resolve, so a river line taken this
    // step already counts against the ceiling. Best achievable quota
    // credit from here: every authored ring not yet
    // missed, plus bonus credit capped at 2 — counting only bonus rings
    // still pending and ridge gates not yet flown past (a river/none gate
    // or a missed bonus ring really does shrink the ceiling).
    const authoredLeft = f.course.rings.filter(r => !r.bonus && !r.missed).length;
    const bonusPending = f.course.rings.filter(r => r.bonus && !r.hit && !r.missed).length;
    const gatesLeft = f.course.gates.filter(g => !g.taken).length;
    const maxCredit = authoredLeft + Math.min(2, f.bonusHit + bonusPending + gatesLeft * 2);
    if (maxCredit < f.sortie.quota - (has('sack') ? 1 : 0)) {
      f.quotaWarned = true;
      const warn = 'Too many rings missed — the quota is out of reach. Land her anyway.';
      // append, never overwrite: the gate/gold flash from this same step
      // is feedback the player just earned (it used to vanish in a frame)
      f.flash = f.flash && f.flash.length < 60 ? f.flash + ' ' + warn : warn;
    }
  }


  // fog bookkeeping after rewards: the endless cap must trim ring/gold
  // time banked this step (it used to clamp before rewards, so the clock
  // could sit 11 s over its own cap), and campaign fogMax must grow with
  // river/gold time or the HUD fog bar reads full long after it isn't.
  if (f.mode === 'endless') f.fogLeft = Math.min(f.fogLeft, has('tank') ? 80 : 60);
  else f.fogMax = Math.max(f.fogMax, f.fogLeft);

  // --- ground / landing
  const ground = terrainHeight(f.sortie.valley, f.x, f.z);
  const rw = f.course.runway;
  // touchdown on the strip or its grass shoulder (the drawn apron), not
  // 40 m short of the threshold in the pines as the old window allowed
  const onRunway = f.mode === 'campaign' &&
    Math.abs(f.x - rw.x) < rw.wid / 2 + 8 && f.z < rw.z + 20 && f.z > rw.z - rw.len;
  const floorY = onRunway ? Math.max(6, ground + 2) : ground + 2; // gear height over the strip
  if (f.y <= floorY && !(onRunway && vy > 0.5)) { // climbing through strip height = go-around, not touchdown
    if (onRunway) {
      const descent = -vy, aligned = Math.abs(Math.sin(f.heading)) < Math.sin(0.44); // either direction along the strip; ~29 deg off-axis (old 0.5) is sideways, not a landing — 0.38 made crabbed storm landings unfair
      // landingGrader: S greased, A firm, B rough, C sack-bursting.
      // Speed counts too: a level skim at 57 m/s (205 km/h) used to
      // grade A on descent alone.
      f.landingGrade = descent < 3 && f.speed < 40 ? 'S'
        : descent < 6 && f.speed < 48 ? 'A'
        : descent < 9 && f.speed < 54 ? 'B' : 'C';
      f.touchdown = { descent: Math.round(descent * 10) / 10, speed: Math.round(f.speed * 3.6) };
      if (descent > (has('skids') ? 15 : 11) || f.speed > (has('skids') ? 66 : 58) || !aligned) {
        // the scarf promises one crash -> bounce, runway crashes included
        if (has('scarf') && !f.bounced) {
          f.bounced = true; f.y = floorY + 26; f.pitch = 0.18; f.pendingClear = 999; f.climbBase = f.y; // a crash-bounce is not a skim, and its +26 m teleport is not climb credit (full stack earned On Credit by crashing)
          f.speed = Math.max(34, Math.min(46, f.speed * 0.55));
          f.flash = 'The lucky scarf caught a pine — bounce!';
          if (f.fogLeft <= 0) return end(f, 'lose', 'The fog closed over the valley.'); // bounce does not outrun the fog
          return f;
        }
        return end(f, 'lose', descent > (has('skids') ? 15 : 11) ? 'Came in too steep — the mail sack burst.' : !aligned ? 'Came in sideways — the strip is the other way.' : 'Too fast for the strip.');
      }
      const quota = f.sortie.quota - (has('sack') ? 1 : 0);
      const quotaCredit = f.ringsHit - Math.max(0, f.bonusHit - 2);
      if (quotaCredit >= quota) {
        f.stamps = 2 + Math.floor(f.ringsHit / 4) + (f.fogLeft > 30 ? 1 : 0) + (has('crate') ? 1 : 0) + f.goldHit;
        return end(f, 'win', 'Delivered. The valley gets its letters.');
      }
      return end(f, 'lose', `Landed safe, but only ${quotaCredit} of ${quota} rings — the mail stayed in the sack.`);
    }
    if (has('scarf') && !f.bounced) {
      f.bounced = true; f.y = floorY + 26; f.pitch = 0.18; f.pendingClear = 999; f.climbBase = f.y; // a crash-bounce is not a skim, and its +26 m teleport is not climb credit (full stack earned On Credit by crashing)
      f.speed = Math.max(34, Math.min(46, f.speed * 0.55)); // a fast arrival bounces harder and slower
      f.flash = 'The lucky scarf caught a pine — bounce!';
    } else {
      return end(f, 'lose', f.mode === 'endless' ? 'Down in the pines — the fog keeps the mail.' : 'Down in the pines. The mail is damp.');
    }
  }
  if (f.fogLeft <= 0) return end(f, 'lose', 'The fog closed over the valley.');
  if (f.mode === 'campaign' && f.z < rw.z - rw.len - 700)
    return end(f, 'lose', 'Overshot the valley — no strip, no delivery.');
  return f;
}

// postFlightReport + crashInvestigator: WHAT HAPPENED, in plain words.
function end(f, state, reason) {
  f.state = state; f.endReason = reason;
  // a pending skim counts only if the flight ended without crashing:
  // delivered, fogged out, overshot or landed short all got away with
  // it; flying into the slope did not.
  if (!/Down in the pines|too steep|sideways|Too fast/.test(reason))
    f.minClear = Math.min(f.minClear, f.pendingClear);
  f.pendingClear = 999;
  const total = f.course.rings.filter(r => !r.bonus).length;
  const authoredHit = f.course.rings.filter(r => r.hit && !r.bonus).length;
  const pct = f.mode === 'endless' ? 0 : total ? Math.min(100, Math.round(authoredHit / total * 100)) : 0;
  const grade = state !== 'win' ? '—'
    : pct >= 95 && f.landingGrade === 'S' ? 'S'
    : pct >= 85 && f.landingGrade !== 'C' ? 'A' // a sack-bursting touchdown caps the report, however clean the line
    : pct >= 70 ? 'B' : 'C';
  f.report = {
    grade, ringPct: pct,
    topSpeedKmh: Math.round(f.maxSpeed * 3.6),
    mail: state === 'win' ? (f.landingGrade === 'S' ? 'pristine' : 'delivered') : 'damp / undelivered',
    what: state === 'win'
      ? `Threaded ${f.ringsHit} rings (${pct}% of the mail line), ${f.goldHit} gold, landed grade ${f.landingGrade || 'A'} with ${Math.max(0, Math.ceil(f.fogLeft))} s of fog to spare.`
      : f.mode === 'endless'
        ? `${reason} Rings threaded ${f.ringsHit}, ${f.goldHit} gold, top speed ${Math.round(f.maxSpeed * 3.6)} km/h, stalls ${f.stalls}.`
        : `${reason} Rings ${f.ringsHit}/${f.sortie.quota - (f.refits.includes('sack') ? 1 : 0)}, top speed ${Math.round(f.maxSpeed * 3.6)} km/h, stalls ${f.stalls}, choices: ${f.choiceLog.join('+') || 'none'}.`,
  };
  return f;
}

// Feats earned by a finished (or endless) flight, given career totals.
function featsFor(f, career) {
  const got = [];
  const add = id => got.push(id);
  if (f.state === 'win') add('first');
  if (f.state === 'win' && f.course.rings.length && f.course.rings.every(r => r.hit)) add('perfect');
  if (f.maxSpeed >= 70) add('diver');
  // 40 m, not the old 120: credit only counts above cruise speed, and a
  // committed base-plane dive-zoom earns 41-44 m (full hangar ~80) while
  // an idle-putter climb earns under 6 — 120 was unreachable by any line.
  if (f.climbCredit >= 40) add('climber');
  if (f.state === 'win' && f.choiceLog.includes('ridge')) add('ridge');
  if (f.state === 'win' && f.choiceLog.includes('river')) add('river');
  if (f.state === 'win' && f.touchdown && f.touchdown.descent < 3 && f.touchdown.speed < 144) add('grease'); // soft AND slow: a 173 km/h skim graded B is not greased
  if (f.state === 'win' && f.fogLeft < 10) add('fog'); // touching down as the clock hits zero still beat it
  if (f.stalls >= 3) add('stall');
  if (f.state === 'win' && f.fogLeft >= 45) add('swift');
  if (f.state === 'win' && f.stalls === 0) add('careful');
  if (f.maxSpeed >= 80) add('daredevil');
  if (f.maxY >= 260) add('high');
  if (Math.min(f.minClear, f.state === 'flying' ? f.pendingClear : 999) < 18) add('low'); // abandoned mid-skim still got away with it
  if (f.state === 'win' && f.choiceLog.includes('ridge') && f.choiceLog.includes('river')) add('bothgates');
  if (career && career.delivered >= 12) add('half');
  if (f.mode === 'endless' && f.ringsHit >= 10) add('endless10');
  if (f.mode === 'endless' && f.ringsHit >= 30) add('endless30');
  if (career && career.stamps >= 20) add('rich20');
  if (f.state === 'win' && f.bounced) add('bounce');
  if (f.state === 'win' && f.sortie.valley === 'gorge') add('gorge');
  if (f.state === 'win' && f.sortie.valley === 'meadow') add('meadow');
  if (f.state === 'win' && f.sortie.weather === 'front') add('front');
  if (f.goldHit >= 3) add('gold');
  if (career && career.refits >= 10) add('refitter');
  if (career && career.delivered >= 24) add('campaign');
  if (f.mode === 'endless' && f.ringsHit >= 20) add('endless');
  if (career && career.stamps >= 10) add('rich');
  return got;
}

const api = { SORTIES, VALLEYS, REFITS, FEATS, CARGO, WEATHER, PLANES, terrainHeight, buildCourse, newFlight, newEndless, step, featsFor };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.DivePostSim = api;
