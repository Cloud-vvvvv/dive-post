// DIVE POST — simulation tests. Run: node test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const S = createRequire(import.meta.url)('./game/src/sim.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (extra ? ' — ' + extra : '')); }
}
const DT = 1 / 60;
function fly(f, input, seconds) {
  for (let t = 0; t < seconds && f.state === 'flying'; t += DT) S.step(f, input, DT);
  return f;
}
// A simple autopilot: aim at the next ring, then at the strip. Proves a
// human-plausible line through the course wins.
function autopilot(f, maxSeconds) {
  for (let t = 0; t < maxSeconds && f.state === 'flying'; t += DT) {
    const next = f.course.rings.find(r => !r.hit && !r.missed && !r.bonus);
    let tx, ty, tz;
    if (next && f.ringsHit < f.sortie.quota + 2 && f.z > f.course.runway.z + 900) {
      tx = next.x; ty = next.y; tz = next.z;
    } else {
      const rw = f.course.runway;
      tx = rw.x; tz = rw.z - 170;
      const dist = Math.max(0, f.z - rw.z);
      ty = Math.max(3, dist * 0.085);
    }
    const desiredHeading = Math.atan2(tx - f.x, -(tz - f.z));
    let dh = desiredHeading - f.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    let desiredPitch = Math.max(-0.5, Math.min(0.42, (ty - f.y) / 170 - (f.vy || 0) * 0.006));
    const landing = !next || f.z < f.course.runway.z + 900;
    if (f.speed < 31 && !landing) desiredPitch = Math.min(desiredPitch, -0.3); // dive to re-earn speed
    if (f.speed > 52 && ty > f.y - 10) desiredPitch = Math.max(desiredPitch, 0.12);
    if (landing && f.speed > 37) desiredPitch = Math.max(desiredPitch, 0.16);  // flare: bleed speed, kill thrust
    if (landing && f.z < f.course.runway.z + 380 && f.speed <= 40) desiredPitch = Math.min(desiredPitch, -0.13); // commit to touchdown
    const ground = S.terrainHeight(f.sortie.valley, f.x, f.z);
    if (!landing && f.y < ground + 42) desiredPitch = Math.max(desiredPitch, 0.3);
    S.step(f, {
      pitch: Math.max(-1, Math.min(1, desiredPitch / 0.52)),
      bank: Math.max(-1, Math.min(1, dh * 2.3)),
      brake: landing && f.speed > 36,
    }, DT);
  }
  return f;
}

console.log('content');
ok('24 hand-authored sorties', S.SORTIES.length === 24);
ok('262 authored rings across sorties', S.SORTIES.reduce((a,x)=>a+x.rings,0) === 262);
ok('18 refits, 28 feats, 6 valleys, 3 planes, 3 weather fronts', S.REFITS.length === 18 && S.FEATS.length === 28 && Object.keys(S.VALLEYS).length === 6 && S.PLANES.length === 3 && Object.keys(S.WEATHER).length === 3);
ok('every quota reachable', S.SORTIES.every(s => s.quota <= s.rings));
ok('every course builds with gates+runway', S.SORTIES.every(s => {
  const c = S.buildCourse(s);
  return c.rings.length === s.rings && c.gates.length >= 1 && c.runway.len > 0;
}));

console.log('the mechanic: engine only runs downhill');
{
  const f = S.newFlight(S.SORTIES[0], []);
  f.pitch = 0.3; S.step(f, { pitch: 1, bank: 0 }, DT);
  ok('climbing: thrust is zero', f.thrust === 0, 'thrust=' + f.thrust);
  f.pitch = 0; S.step(f, { pitch: 0, bank: 0 }, DT);
  ok('level: thrust is zero', f.thrust === 0, 'thrust=' + f.thrust);
  f.pitch = -0.4; S.step(f, { pitch: -1, bank: 0 }, DT);
  ok('diving: engine bites hard', f.thrust > 9, 'thrust=' + f.thrust.toFixed(1));
  const g = S.newFlight(S.SORTIES[0], []); g.y = 400;
  fly(g, { pitch: -1, bank: 0 }, 4);
  ok('a 4s dive gains real speed', g.speed > 62, 'speed=' + g.speed.toFixed(1));
  const h = S.newFlight(S.SORTIES[0], []); h.y = 300; h.speed = 55;
  fly(h, { pitch: 1, bank: 0 }, 4);
  ok('climbing spends speed', h.speed < 40, 'speed=' + h.speed.toFixed(1));
}

console.log('stall');
{
  const f = S.newFlight(S.SORTIES[0], []);
  f.y = 500; f.speed = 20; f.pitch = 0.4;
  fly(f, { pitch: 1, bank: 0 }, 1.2);
  ok('slow + nose up stalls', f.stalls >= 1, `stalls=${f.stalls} pitch=${f.pitch.toFixed(2)}`);
  fly(f, { pitch: -1, bank: 0 }, 3);
  ok('dive recovers from stall', !f.stalled && f.speed > 34, 'speed=' + f.speed.toFixed(1));
}

console.log('rings and choice gates');
{
  const f = S.newFlight(S.SORTIES[0], []);
  const r = f.course.rings[0];
  f.x = r.x; f.y = r.y; f.z = r.z + 30; f.pitch = 0; f.speed = 45;
  fly(f, { pitch: 0, bank: 0 }, 1.2);
  ok('threading a ring counts it', f.ringsHit === 1 && r.hit);
  const g = S.newFlight(S.SORTIES[3], []);
  const gate = g.course.gates[0];
  g.x = gate.ridge.x; g.y = gate.ridge.y; g.z = gate.z + 25; g.pitch = 0; g.speed = 45;
  const ringsBefore = g.course.rings.length, windBefore = g.wind;
  fly(g, { pitch: 0, bank: 0 }, 1);
  ok('ridge gate: +2 bonus rings, more wind',
    g.choiceLog.includes('ridge') && g.course.rings.length === ringsBefore + 2 && g.wind > windBefore);
  const h = S.newFlight(S.SORTIES[3], []);
  const gate2 = h.course.gates[0];
  h.x = gate2.river.x; h.y = gate2.river.y; h.z = gate2.z + 25; h.pitch = 0; h.speed = 45;
  const fogBefore = h.fogLeft;
  fly(h, { pitch: 0, bank: 0 }, 1);
  ok('river gate: +20s of fog', h.choiceLog.includes('river') && h.fogLeft > fogBefore + 18);
}

console.log('win / lose');
{
  const f = autopilot(S.newFlight(S.SORTIES[0], ['brake']), 240);
  ok('autopilot delivers sortie 1 (WIN)', f.state === 'win',
    `state=${f.state} rings=${f.ringsHit}/${f.sortie.quota} reason=${f.endReason}`);
  ok('win pays stamps', f.stamps >= 2, 'stamps=' + f.stamps);
  const g = autopilot(S.newFlight(S.SORTIES[3], ['brake', 'prop', 'wing']), 240);
  ok('autopilot delivers a canyon sortie', g.state === 'win',
    `state=${g.state} rings=${g.ringsHit}/${g.sortie.quota} reason=${g.endReason}`);
  const crash = S.newFlight(S.SORTIES[0], []);
  crash.y = 30; crash.pitch = -0.5;
  fly(crash, { pitch: -1, bank: 0 }, 6);
  ok('diving into the ground loses', crash.state === 'lose');
  const fog = S.newFlight(S.SORTIES[0], []);
  fog.fogLeft = 0.5; fog.y = 400;
  fly(fog, { pitch: 0, bank: 0 }, 2);
  ok('fog clock running out loses', fog.state === 'lose' && /fog/i.test(fog.endReason));
  const short = S.newFlight(S.SORTIES[0], []);
  const rw = short.course.runway;
  short.x = 0; short.y = 26; short.z = rw.z + 240; short.speed = 36; short.pitch = -0.06; short.ringsHit = 1;
  fly(short, { pitch: -0.1, bank: 0 }, 14);
  ok('landing short of quota loses', short.state === 'lose' && /rings/.test(short.endReason), short.endReason);
}

console.log('endless + refits + feats');
{
  const f = S.newEndless([], 7);
  const r = f.course.rings[0];
  f.x = r.x; f.y = r.y; f.z = r.z + 30; f.pitch = 0; f.speed = 45;
  const fogBefore = f.fogLeft;
  fly(f, { pitch: 0, bank: 0 }, 1.2);
  ok('endless ring buys fog time', f.ringsHit === 1 && f.fogLeft > fogBefore);
  const tank = S.newFlight(S.SORTIES[0], ['tank']);
  ok('Fog Margin refit adds 20s', tank.fogLeft === S.SORTIES[0].fog + 20);
  const prop = S.newFlight(S.SORTIES[0], ['prop']);
  prop.pitch = -0.4; S.step(prop, { pitch: -1, bank: 0 }, DT);
  const plain = S.newFlight(S.SORTIES[0], []);
  plain.pitch = -0.4; S.step(plain, { pitch: -1, bank: 0 }, DT);
  ok('Big Prop refit thrusts harder', prop.thrust > plain.thrust);
  const win = autopilot(S.newFlight(S.SORTIES[0], ['brake']), 240);
  const feats = S.featsFor(win, { delivered: 1, stamps: 3 });
  ok('first delivery feat awarded', feats.includes('first'), feats.join(','));
}

console.log('polish systems: gold rings, weather, planes, report');
{
  const f = S.newFlight(S.SORTIES[0], []);
  const gold = f.course.rings.find(r => r.gold);
  ok('gold rings exist and are smaller', !!gold && gold.r === 20);
  f.x = gold.x; f.y = gold.y; f.z = gold.z + 30; f.pitch = 0; f.speed = 45;
  const fogB = f.fogLeft; fly(f, { pitch: 0, bank: 0 }, 1.2);
  ok('gold ring pays +5s fog', f.goldHit === 1 && f.fogLeft > fogB + 3);
  const front = S.newFlight(S.SORTIES[22], []);
  ok('closing front eats fog faster', front.weather.fogRate > 1);
  front.y = 400; const fb = front.fogLeft; fly(front, { pitch: 0, bank: 0 }, 5);
  ok('front fog clock >5s in 5s', fb - front.fogLeft > 5.4, (fb-front.fogLeft).toFixed(2));
  const kes = S.newFlight(S.SORTIES[0], [], 'kestrel'); kes.pitch = -0.4;
  S.step(kes, { pitch: -1, bank: 0 }, DT);
  const spa = S.newFlight(S.SORTIES[0], [], 'sparrow'); spa.pitch = -0.4;
  S.step(spa, { pitch: -1, bank: 0 }, DT);
  ok('Kestrel dives harder than Sparrow', kes.thrust > spa.thrust);
  const win = autopilot(S.newFlight(S.SORTIES[12], ['brake','prop','wing']), 300);
  ok('autopilot delivers Ember Gorge sortie', win.state === 'win', win.endReason + ' ' + win.ringsHit + '/' + win.sortie.quota);
  ok('post-flight report graded', !!win.report && 'SABC'.includes(win.report.grade) && win.report.what.length > 20);
  const feats = S.featsFor(win, { delivered: 12, stamps: 20, refits: 10 });
  ok('new feats awarded (gorge/half/rich20/refitter)', ['gorge','half','rich20','refitter'].every(id => feats.includes(id)), feats.join(','));
  const bell = S.newFlight(S.SORTIES[0], ['bell']);
  const r0 = bell.course.rings[0];
  bell.x = r0.x + r0.r + 3; bell.y = r0.y; bell.z = r0.z + 30; bell.pitch = 0; bell.speed = 45;
  fly(bell, { pitch: 0, bank: 0 }, 1.2);
  ok('Ring Bell forgives wide miss', bell.ringsHit === 1);
}

console.log('coverage: patterns, cargo, fog feasibility, endless gold');
{
  const pats = new Set(S.SORTIES.map(x => x.pattern));
  ok('8 ring patterns all used', pats.size === 8, [...pats].join(','));
  const cargoUsed = new Set(S.SORTIES.map(x => x.cargo));
  ok('all 12 cargoes carried', S.CARGO.every(c => cargoUsed.has(c)));
  ok('every sortie fog-feasible at cruise', S.SORTIES.every(x => {
    const c = S.buildCourse(x);
    const dist = Math.abs(c.runway.z) + 200;
    const effFog = x.fog / (S.WEATHER[x.weather || 'calm'].fogRate);
    return dist / effFog < 48; // required average m/s stays under cruise
  }));
  const e = S.newEndless([], 7);
  ok('endless gold rings exist', e.course.rings.some(r => r.gold && r.r === 20));
  ok('figure8 course builds in bounds', S.buildCourse(S.SORTIES[15]).rings.every(r => Math.abs(r.x) <= 135 && r.y >= 70 && r.y <= 175));
}


console.log('audit regressions');
{
  ok('two choice gates on every sortie', S.SORTIES.every(x => S.buildCourse(x).gates.length === 2));
  // heading accumulated through left circles still lands aligned
  const h = S.newFlight(S.SORTIES[0], []); const hrw = h.course.runway;
  h.x = 0; h.y = 14; h.z = hrw.z + 120; h.speed = 34; h.pitch = -0.1; h.heading = -Math.PI * 2; h.ringsHit = 6;
  fly(h, { pitch: -0.2, bank: 0 }, 8);
  ok('landing aligned after full left circle (heading -2pi)', h.state === 'win', h.endReason);
  // bonus rings never push the report past 100%
  const b = S.newFlight(S.SORTIES[0], []);
  b.course.rings.forEach(r => r.hit = true); b.ringsHit = 8; b.bonusHit = 2; b.goldHit = 1;
  const brw = b.course.runway; b.x = 0; b.y = 20; b.z = brw.z + 200; b.speed = 36; b.pitch = -0.08;
  fly(b, { pitch: -0.15, bank: 0 }, 15);
  ok('report ring % capped at 100 with bonus rings', b.state === 'win' && b.report.ringPct === 100, JSON.stringify(b.report));
  // bonus rings alone (both ridge gates, no mail line) cannot deliver
  const q = S.newFlight(S.SORTIES[0], []);
  q.ringsHit = 4; q.bonusHit = 4;
  const qrw = q.course.runway; q.x = 0; q.y = 20; q.z = qrw.z + 200; q.speed = 36; q.pitch = -0.08;
  fly(q, { pitch: -0.15, bank: 0 }, 15);
  ok('four bonus rings alone do not meet quota', q.state === 'lose' && /rings/.test(q.endReason), q.endReason);
  // endless report has no fake quota
  const e = S.newEndless([], 7); e.ringsHit = 12; e.fogLeft = 0.2; e.y = 400;
  fly(e, { pitch: 0, bank: 0 }, 1);
  ok('endless report shows no /999 quota', e.state === 'lose' && !/999/.test(e.report.what), e.report.what);
  // Wax Polish alone really raises dive speed (not just an unreachable cap)
  const diveSpeed = refits => { const f = S.newFlight(S.SORTIES[0], refits); f.y = 3000; fly(f, { pitch: -1, bank: 0 }, 14); return f.speed; };
  ok('Wax Polish alone dives faster than base', diveSpeed(['polish']) > diveSpeed([]) + 3,
    diveSpeed(['polish']).toFixed(1) + ' vs ' + diveSpeed([]).toFixed(1));
  // idle putter cannot sustain a real climb: 15-degree climb bleeds speed
  const c = S.newFlight(S.SORTIES[0], []); c.y = 400; c.speed = 42;
  fly(c, { pitch: 0.5, bank: 0 }, 12);
  ok('sustained climb bleeds toward stall (no free altitude)', c.speed < 30, 'speed=' + c.speed.toFixed(1));
  // Fog Margin is not eaten by the endless fog cap
  const t = S.newEndless(['tank'], 7); S.step(t, { pitch: 0, bank: 0 }, DT);
  ok('endless Fog Margin survives the fog cap', t.fogLeft > 60, 'fog=' + t.fogLeft.toFixed(1));
  // gate cannot be collected retroactively after crossing far from both lines
  const g = S.newFlight(S.SORTIES[3], []); const gate = g.course.gates[0];
  g.x = 0; g.y = 120; g.z = gate.z + 10; g.speed = 45; g.pitch = 0;
  fly(g, { pitch: 0, bank: 0 }, 1);
  g.x = gate.river.x; g.y = gate.river.y; S.step(g, { pitch: 0, bank: 0 }, DT);
  ok('gate not retro-collected 45m past its plane', gate.taken === 'none' && g.choiceLog.length === 0, String(gate.taken));
  // Hedge Hopper is not awarded for a fast final approach over the strip
  const l = S.newFlight(S.SORTIES[0], []); const lrw = l.course.runway;
  l.x = 0; l.y = 10; l.z = lrw.z + 300; l.speed = 50; l.pitch = 0;
  fly(l, { pitch: 0, bank: 0 }, 1);
  ok('low-clearance feat excludes final approach', l.minClear > 18, 'minClear=' + l.minClear);
}

console.log('audit regressions 2: ceiling, stall farming, robustness, landing, endless ramp');
{
  // shallow climb cannot farm altitude: idle putter has a service ceiling
  const c = S.newFlight(S.SORTIES[0], []); c.y = 150; c.fogLeft = 9999;
  let maxY = 0;
  for (let t = 0; t < 90 && c.state === 'flying'; t += DT) { S.step(c, { pitch: 0.3, bank: 0 }, DT); maxY = Math.max(maxY, c.y); }
  ok('90s shallow climb stays under the ceiling (no free altitude)', maxY < 330, 'maxY=' + maxY.toFixed(0));
  // holding the nose up porpoises but does not farm stall count
  const st = S.newFlight(S.SORTIES[0], []); st.y = 600; st.fogLeft = 9999;
  fly(st, { pitch: 1, bank: 0 }, 10);
  ok('held climb does not farm stalls', st.stalls <= 2, 'stalls=' + st.stalls);
  // hostile input/dt cannot poison the flight
  const n = S.newFlight(S.SORTIES[0], []);
  S.step(n, { pitch: NaN, bank: Infinity }, NaN);
  S.step(n, null, -5);
  fly(n, { pitch: 99, bank: -99 }, 2);
  ok('NaN/negative/oversized input sanitized', Number.isFinite(n.speed) && Number.isFinite(n.y) && Math.abs(n.pitch) <= 0.53 && n.fogLeft <= 150,
    `spd=${n.speed} pitch=${n.pitch} fog=${n.fogLeft}`);
  ok('missing refits list tolerated', !!S.newFlight(S.SORTIES[0]));
  // opposite-direction landing (go-around) is a landing, not "sideways"
  const o = S.newFlight(S.SORTIES[0], []); const orw = o.course.runway;
  o.x = 0; o.y = 16; o.z = orw.z - orw.len - 160; o.heading = Math.PI; o.speed = 36; o.pitch = -0.08; o.ringsHit = 6;
  fly(o, { pitch: -0.15, bank: 0 }, 12);
  ok('landing the opposite way down the strip wins', o.state === 'win', o.endReason);
  // climbing through strip height is a go-around, not a touchdown
  const ga = S.newFlight(S.SORTIES[0], []); const grw = ga.course.runway;
  ga.x = 0; ga.y = 5; ga.z = grw.z - 100; ga.speed = 44; ga.pitch = 0.3; ga.ringsHit = 6;
  S.step(ga, { pitch: 0.6, bank: 0 }, DT);
  ok('climbing through the strip does not end the flight', ga.state === 'flying', ga.state + ' ' + ga.endReason);
  // scarf bounces even a fast arrival (desc promises one crash -> bounce)
  const sc = S.newFlight(S.SORTIES[0], ['scarf']); sc.y = 20; sc.pitch = -0.5; sc.speed = 60;
  fly(sc, { pitch: -1, bank: 0 }, 2);
  ok('Lucky Scarf bounces a fast crash', sc.bounced && sc.state === 'flying', sc.state + ' bounced=' + sc.bounced);
  // gate choice gives feedback
  const gt = S.newFlight(S.SORTIES[3], []); const gate = gt.course.gates[0];
  gt.x = gate.river.x; gt.y = gate.river.y; gt.z = gate.z + 25; gt.speed = 45; gt.pitch = 0;
  fly(gt, { pitch: 0, bank: 0 }, 1);
  ok('river gate flashes its reward', /River line/.test(gt.flash || ''), gt.flash);
  // quota-impossible is announced, not discovered at touchdown
  const q = S.newFlight(S.SORTIES[0], []);
  q.course.rings.forEach((r, i) => { if (i < 5) { r.missed = true; } });
  q.x = 0; q.y = 140; q.z = q.course.rings[5].z + 30; q.speed = 45; q.pitch = 0;
  fly(q, { pitch: 0, bank: 0 }, 1.5);
  ok('quota out of reach is flashed', q.quotaWarned && /quota is out of reach/.test(q.flash || ''), q.flash);
  // endless fog quickens with rings (all-refits endless used to never end)
  const drain = rings => { const f = S.newEndless([], 7); f.y = 400; f.ringsHit = rings; const b = f.fogLeft; fly(f, { pitch: 0, bank: 0 }, 5); return b - f.fogLeft; };
  ok('endless fog drains faster at 60 rings', drain(60) > drain(0) + 1.5, drain(60).toFixed(1) + ' vs ' + drain(0).toFixed(1));
  // valley floor never sinks below the river / through the strip
  let floorMin = 1e9;
  for (const v of Object.keys(S.VALLEYS)) for (let x = -300; x <= 300; x += 20) for (let z = 0; z >= -6000; z -= 200)
    floorMin = Math.min(floorMin, S.terrainHeight(v, x, z));
  ok('terrain never below zero', floorMin >= 0, 'min=' + floorMin.toFixed(1));
  // ring judged at its plane, not 6 m past it (climbing through the edge)
  const rp = S.newFlight(S.SORTIES[0], []); const rr = rp.course.rings[0];
  rp.x = rr.x; rp.y = rr.y + 24; rp.z = rr.z + 1; rp.speed = 60; rp.pitch = 0.5;
  fly(rp, { pitch: 1, bank: 0 }, 0.5);
  ok('ring hit judged at the ring plane', rr.hit === true, 'hit=' + rr.hit + ' missed=' + rr.missed);
  // perfect feat: a missed bonus ring breaks it
  const pf = S.newFlight(S.SORTIES[0], []);
  pf.course.rings.forEach(r => r.hit = true);
  pf.course.rings.push({ x: 0, y: 100, z: -9999, r: 26, hit: false, missed: true, bonus: true });
  pf.state = 'win'; pf.touchdown = { descent: 2, speed: 120 };
  ok('missed bonus ring breaks Clean Sack', !S.featsFor(pf, { delivered: 1, stamps: 0, refits: 0 }).includes('perfect'));
  ok('greased touchdown feat from recorded descent', S.featsFor(pf, { delivered: 1, stamps: 0, refits: 0 }).includes('grease'));
  // heading stays wrapped on long turning flights
  const hd = S.newFlight(S.SORTIES[0], []); hd.y = 500; hd.fogLeft = 9999;
  fly(hd, { pitch: 0, bank: 1 }, 30);
  ok('heading stays wrapped', Math.abs(hd.heading) <= Math.PI, 'heading=' + hd.heading.toFixed(2));
}

console.log('audit regressions 3: quota ceiling, scarf runway, storm weather, endless prune');
{
  // both gates river + 3 missed: max credit 3 < quota 4, must warn now
  const q = S.newFlight(S.SORTIES[0], []);
  q.course.gates.forEach(g => g.taken = 'river'); q.choiceLog = ['river', 'river'];
  q.course.rings.forEach((r, i) => { if (i < 3) r.missed = true; });
  q.y = 140; q.z = -900; q.speed = 45; S.step(q, { pitch: 0, bank: 0 }, DT);
  ok('quota warning accounts for river gates taken', q.quotaWarned === true);
  const q2 = S.newFlight(S.SORTIES[0], []);
  q2.course.gates.forEach(g => g.taken = 'river');
  q2.course.rings.forEach((r, i) => { if (i < 2) r.missed = true; });
  q2.y = 140; q2.z = -900; q2.speed = 45; S.step(q2, { pitch: 0, bank: 0 }, DT);
  ok('no quota warning while quota still reachable', q2.quotaWarned === false);
  // scarf saves a steep runway arrival once, not twice
  const sc = S.newFlight(S.SORTIES[0], ['scarf']); const srw = sc.course.runway;
  sc.x = 0; sc.y = 25; sc.z = srw.z - 100; sc.speed = 48; sc.pitch = -0.45; sc.ringsHit = 6;
  fly(sc, { pitch: -1, bank: 0 }, 2);
  ok('Lucky Scarf bounces a steep runway crash', sc.bounced && sc.state === 'flying', sc.state + ' ' + sc.endReason);
  sc.x = 0; sc.y = 25; sc.z = srw.z - 100; sc.speed = 48; sc.pitch = -0.45; sc.heading = 0;
  fly(sc, { pitch: -1, bank: 0 }, 3);
  ok('second steep runway crash still loses', sc.state === 'lose', sc.endReason);
  ok('Storm Post is not Steady Air', S.SORTIES[10].weather === 'gusts');
  // endless prunes resolved rings behind without regenerating duplicates
  const e = S.newEndless([], 7);
  for (let t = 0; t < 400 && e.state === 'flying' && e.ringsHit < 45; t += DT) {
    const next = e.course.rings.find(r => !r.hit && !r.missed); if (!next) break;
    const dhA = Math.atan2(next.x - e.x, -(next.z - e.z));
    const dh = Math.atan2(Math.sin(dhA - e.heading), Math.cos(dhA - e.heading));
    let dp = Math.max(-0.5, Math.min(0.42, (next.y - e.y) / 150 - (e.vy || 0) * 0.008));
    if (e.speed < 32) dp = Math.min(dp, -0.3);
    if (e.y < S.terrainHeight(e.sortie.valley, e.x, e.z) + 42) dp = Math.max(dp, 0.3);
    e.fogLeft = 55; // keep the run alive: this checks pruning, not fog balance
    S.step(e, { pitch: Math.max(-1, Math.min(1, dp / 0.52)), bank: Math.max(-1, Math.min(1, dh * 2.3)) }, DT);
  }
  const zs = e.course.rings.map(r => r.z);
  ok('endless rings pruned, no duplicate ring planes',
    e.ringsHit >= 40 && e.course.rings.length < 45 && new Set(zs).size === zs.length,
    `hit=${e.ringsHit} kept=${e.course.rings.length}`);
}

console.log('audit regressions 4: speed stack, ceiling feats, gate plane, grader, endless steps');
{
  // the full refit stack must help, not hurt: ungoverned idle + slick
  // drag cruised at 43 m/s and dove at 91, and this autopilot won
  // 8/24 with every refit vs 14/24 with a brake alone
  const allWins = S.SORTIES.filter(s => autopilot(S.newFlight(s, S.REFITS.map(r => r.id)), 300).state === 'win').length;
  ok('all-refits autopilot delivers most sorties', allWins >= 18, 'wins=' + allWins + '/24');
  // optimal shallow climb cannot farm altitude / Thin Air (was 273 m)
  const c = S.newFlight(S.SORTIES[0], []); c.y = 150; c.fogLeft = 9999;
  let maxY = 0;
  for (let t = 0; t < 120 && c.state === 'flying'; t += DT) { S.step(c, { pitch: 0.1, bank: 0 }, DT); maxY = Math.max(maxY, c.y); }
  ok('optimal shallow climb stays under 240 m', maxY < 240, 'maxY=' + maxY.toFixed(0));
  // idle-putter climb does not farm On Credit climb credit
  const ic = S.newFlight(S.SORTIES[0], []); ic.y = 60; ic.climbBase = 60; ic.speed = 35; ic.fogLeft = 999;
  fly(ic, { pitch: 0.18, bank: 0 }, 40);
  ok('idle climb earns no climb credit', ic.climbCredit < 30, 'credit=' + ic.climbCredit.toFixed(0) + ' y=' + ic.y.toFixed(0));
  // gate judged at its plane: already past it, centred, collects nothing
  const g = S.newFlight(S.SORTIES[3], []); const gate = g.course.gates[0];
  g.x = gate.river.x; g.y = gate.river.y; g.z = gate.z - 19; g.speed = 45; g.pitch = 0;
  S.step(g, { pitch: 0, bank: 0 }, DT);
  ok('gate not collected past its plane', gate.taken === null && g.choiceLog.length === 0, String(gate.taken));
  // landing grader counts speed: 57 m/s level skim is not an A
  const l = S.newFlight(S.SORTIES[0], []); const lrw = l.course.runway;
  l.x = 0; l.y = 5.9; l.z = lrw.z - 100; l.speed = 57; l.pitch = 0; l.ringsHit = 6;
  S.step(l, { pitch: 0, bank: 0 }, DT);
  ok('fast level skim grades C, not A', l.state === 'win' && l.landingGrade === 'C', l.state + ' ' + l.landingGrade);
  // endless ring steps are flyable, not coin flips (was up to 254 m)
  let worst = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const rs = S.newEndless([], seed).course.rings;
    for (let i = 1; i < rs.length; i++) worst = Math.max(worst, Math.hypot(rs[i].x - rs[i - 1].x, rs[i].y - rs[i - 1].y));
  }
  ok('endless ring steps bounded', worst <= 170, 'worst=' + worst.toFixed(0));
  // zero-length step passes no time and triggers nothing
  const z = S.newFlight(S.SORTIES[0], []); z.y = 1; S.step(z, { pitch: 0, bank: 0 }, 0);
  ok('dt=0 does not crash or land', z.state === 'flying', z.state);
}

console.log('audit regressions 5: fog ties, touchdown honesty, refit/plane balance');
{
  // touching down in the step the fog clock hits zero is a delivery
  const ft = S.newFlight(S.SORTIES[0], []); const frw = ft.course.runway;
  ft.x = 0; ft.y = 6.05; ft.z = frw.z - 100; ft.speed = 36; ft.pitch = -0.1; ft.ringsHit = 6; ft.fogLeft = 0.01;
  S.step(ft, { pitch: -0.2, bank: 0 }, DT);
  ok('touchdown as fog hits zero still delivers (+feat)',
    ft.state === 'win' && S.featsFor(ft, { delivered: 1, stamps: 0, refits: 0 }).includes('fog'), ft.state + ' ' + ft.endReason);
  // threading a gold ring in the expiry step buys its 5 s
  const gr = S.newFlight(S.SORTIES[0], []); const gold = gr.course.rings.find(r => r.gold);
  gr.x = gold.x; gr.y = gold.y; gr.z = gold.z + 1.4; gr.speed = 45; gr.pitch = 0; gr.fogLeft = 0.02;
  fly(gr, { pitch: 0, bank: 0 }, 0.5);
  ok('gold ring threaded as fog expires rescues the flight', gr.state === 'flying' && gr.goldHit === 1 && gr.fogLeft > 3,
    gr.state + ' fog=' + gr.fogLeft.toFixed(2));
  // 28 degrees off the strip axis is sideways; 15 is a landing
  const landAt = deg => { const f = S.newFlight(S.SORTIES[0], []); const rw = f.course.runway;
    f.x = 0; f.y = 6.5; f.z = rw.z - 100; f.speed = 36; f.pitch = -0.05;
    f.heading = deg * Math.PI / 180; f.ringsHit = 6; return fly(f, { pitch: -0.1, bank: 0 }, 2); };
  ok('28-degree touchdown is sideways, 15-degree lands',
    landAt(28).state === 'lose' && /sideways/.test(landAt(28).endReason) && landAt(15).state === 'win');
  // well off the shoulder / short of the threshold is the pines, not the strip
  const off = S.newFlight(S.SORTIES[0], []); const orw = off.course.runway;
  off.x = 44; off.y = 5.9; off.z = orw.z - 100; off.speed = 36; off.pitch = -0.1; off.ringsHit = 6;
  fly(off, { pitch: -0.15, bank: 0 }, 3);
  const short = S.newFlight(S.SORTIES[0], []); const srw = short.course.runway;
  short.x = 0; short.y = 3; short.z = srw.z + 60; short.speed = 40; short.pitch = -0.3; short.ringsHit = 6;
  fly(short, { pitch: -0.5, bank: 0 }, 2);
  ok('off-shoulder and short-of-threshold touchdowns crash',
    off.state === 'lose' && short.state === 'lose', off.endReason + ' / ' + short.endReason);
  // Wax Polish out-slicks Feather Cowl (identical drag made it a duplicate)
  const diveSpeed = (refits, plane) => { const f = S.newFlight(S.SORTIES[0], refits, plane); f.y = 3000; fly(f, { pitch: -1, bank: 0 }, 10); return f.speed; };
  ok('Wax Polish dives faster than Feather Cowl', diveSpeed(['polish']) > diveSpeed(['feather']) + 0.5,
    diveSpeed(['polish']).toFixed(1) + ' vs ' + diveSpeed(['feather']).toFixed(1));
  // Albatross float is paid for in thrust (full stack used to erase it)
  ok('Albatross dive is honestly slower than Sparrow', diveSpeed([], 'albatross') < diveSpeed([], 'sparrow') - 2,
    diveSpeed([], 'albatross').toFixed(1) + ' vs ' + diveSpeed([], 'sparrow').toFixed(1));
  // endless fog cap trims time banked by the ring that earned it
  const ec = S.newEndless([], 7); const eg = ec.course.rings.find(r => r.gold);
  ec.x = eg.x; ec.y = eg.y; ec.z = eg.z + 30; ec.speed = 45; ec.pitch = 0; ec.fogLeft = 59.9;
  fly(ec, { pitch: 0, bank: 0 }, 1.2);
  ok('endless fog never sits over its cap after a gold ring', ec.ringsHit === 1 && ec.fogLeft <= 60,
    'fog=' + ec.fogLeft.toFixed(2));
  // a C touchdown caps the report grade even on a perfect line
  const rc = S.newFlight(S.SORTIES[0], []); const rrw = rc.course.runway;
  rc.course.rings.forEach(r => r.hit = true); rc.ringsHit = 6;
  rc.x = 0; rc.y = 5.9; rc.z = rrw.z - 100; rc.speed = 57; rc.pitch = 0;
  S.step(rc, { pitch: 0, bank: 0 }, DT);
  ok('C touchdown caps report at B despite 100% rings',
    rc.state === 'win' && rc.landingGrade === 'C' && rc.report.grade === 'B', rc.report && rc.report.grade);
  // river time grows fogMax so the HUD bar stays honest
  const fm = S.newFlight(S.SORTIES[3], []); const gate = fm.course.gates[0];
  fm.x = gate.river.x; fm.y = gate.river.y; fm.z = gate.z + 25; fm.speed = 45; fm.pitch = 0;
  fly(fm, { pitch: 0, bank: 0 }, 1);
  ok('river gate grows fogMax with the time it buys', fm.fogMax >= fm.fogLeft && fm.fogMax > fm.sortie.fog,
    'fog=' + fm.fogLeft.toFixed(1) + ' max=' + fm.fogMax.toFixed(1));
  // duplicate/bogus refit ids cannot stack
  ok('duplicate refit ids are deduped', S.newFlight(S.SORTIES[0], ['prop', 'prop', 'bogus']).refits.length === 1);
  // Extra Mail Sack does what its card now says: quota minus one
  const sk = S.newFlight(S.SORTIES[0], ['sack']); const krw = sk.course.runway;
  sk.x = 0; sk.y = 20; sk.z = krw.z + 200; sk.speed = 36; sk.pitch = -0.08; sk.ringsHit = sk.sortie.quota - 1;
  fly(sk, { pitch: -0.15, bank: 0 }, 15);
  ok('Extra Mail Sack delivers at quota-1, as described',
    sk.state === 'win' && /quota/i.test(S.REFITS.find(r => r.id === 'sack').desc), sk.endReason);
  // the scarf bounce does not outrun an expired fog clock
  const sb = S.newFlight(S.SORTIES[0], ['scarf']); const brw = sb.course.runway;
  sb.x = 0; sb.y = 25; sb.z = brw.z - 100; sb.speed = 48; sb.pitch = -0.45; sb.ringsHit = 6; sb.fogLeft = 0.78;
  fly(sb, { pitch: -1, bank: 0 }, 2);
  ok('scarf bounce into closed fog still loses', sb.bounced && sb.state === 'lose' && /fog/i.test(sb.endReason),
    sb.state + ' ' + sb.endReason);
}

console.log('audit regressions 6: feat reachability, main-screen guards');
{
  // On Credit was 120 m of above-cruise climb credit: the best line found
  // (full hangar, Kestrel, pre-climb, pull at 18 m) earns ~85, a base
  // Sparrow dive-zoom 41-44, an idle-putter climb under 6. Threshold is
  // now 40, between the idle farm and the committed dive-zoom.
  const zoom = S.newFlight(S.SORTIES[0], []);
  let phase = 'dive';
  for (let t = 0; t < 60 && zoom.state === 'flying'; t += DT) {
    if (zoom.y < 35) phase = 'climb';
    S.step(zoom, { pitch: phase === 'dive' ? -1 : 1, bank: 0 }, DT);
    if (phase === 'climb' && zoom.speed < 24) break;
  }
  ok('On Credit reachable by a base-plane dive-zoom',
    zoom.climbCredit >= 40 && S.featsFor(zoom, { delivered: 0, stamps: 0, refits: 0 }).includes('climber'),
    'credit=' + zoom.climbCredit.toFixed(0));
  const idle = S.newFlight(S.SORTIES[23], []); idle.fogLeft = 99999;
  fly(idle, { pitch: 0.18, bank: 0.55 }, 60);
  ok('idle-putter climb does not earn On Credit',
    idle.climbCredit < 40 && !S.featsFor(idle, { delivered: 0, stamps: 0, refits: 0 }).includes('climber'),
    'credit=' + idle.climbCredit.toFixed(0));
  // Thin Air 260 m is endgame-only: base ceiling ~228, full-hangar
  // Albatross circling climb reaches it in ~140 s. Prove it is not fake.
  const thin = S.newFlight(S.SORTIES[23], S.REFITS.map(r => r.id), 'albatross');
  thin.fogLeft = 99999;
  fly(thin, { pitch: 0.25, bank: 0.55 }, 180);
  ok('Thin Air reachable with the full hangar',
    thin.maxY >= 260 && S.featsFor(thin, { delivered: 0, stamps: 0, refits: 18 }).includes('high'),
    'maxY=' + thin.maxY.toFixed(0));
  // main.js guards (no DOM in Node: assert the wiring stays in place)
  const mainSrc = readFileSync(new URL('./game/src/main.js', import.meta.url), 'utf8');
  ok('window blur auto-pauses a flight (fog cannot drain while away)',
    /addEventListener\('blur'[^\n]*paused = true/.test(mainSrc));
  ok('result screen scales with the window like menu/hangar',
    /function drawResult\(\) \{[\s\S]{0,300}?uiBegin\(\)/.test(mainSrc) && /HANGAR'[\s\S]{0,200}?uiEnd\(\)/.test(mainSrc));
}

console.log('audit regressions 7: flash priority, endless fog bar, result mail count');
{
  // taking the river line that makes the quota impossible warns in the
  // same step, and the warning appends to the gate flash instead of
  // replacing it a frame later
  const q = S.newFlight(S.SORTIES[0], []);
  q.course.rings.forEach((r, i) => { if (i < 3) r.missed = true; });
  q.course.gates[1].taken = 'river'; q.choiceLog = ['river'];
  const gate = q.course.gates[0];
  q.x = gate.river.x; q.y = gate.river.y; q.z = gate.z + 0.5; q.speed = 45; q.pitch = 0;
  S.step(q, { pitch: 0, bank: 0 }, DT);
  ok('quota warning same step as river gate, flash keeps both',
    q.quotaWarned && /River line/.test(q.flash || '') && /quota is out of reach/.test(q.flash || ''), q.flash);
  // endless HUD fog bar denominator is the cap, not the starting clock
  const e = S.newEndless(['tank'], 7);
  ok('endless fogMax is the fog cap', e.fogMax === 80 && S.newEndless([], 7).fogMax === 60,
    'fogMax=' + e.fogMax);
  // result screen mail count is quota credit capped at the quota,
  // never "8 / 3 needed" (main.js wiring, no DOM in Node)
  const mainSrc = readFileSync(new URL('./game/src/main.js', import.meta.url), 'utf8');
  ok('result mail count capped at quota credit',
    /Mail rings \$\{Math\.min\(f\.sortie\.quota/.test(mainSrc));
}

console.log('audit regressions 8: skim feat honesty, menu next sortie');
{
  // a fast dive into the pines is a crash, not a hedge-hop: the crash
  // step used to record ~2 m clearance and award the feat on a loss
  const crash = S.newFlight(S.SORTIES[0], []);
  crash.y = 60; crash.speed = 55; crash.pitch = -0.4;
  fly(crash, { pitch: -1, bank: 0 }, 4);
  ok('fast crash does not earn Hedge Hopper',
    crash.state === 'lose' && crash.minClear >= 18 &&
    !S.featsFor(crash, { delivered: 0, stamps: 0, refits: 0 }).includes('low'),
    'minClear=' + crash.minClear.toFixed(1));
  const scarf = S.newFlight(S.SORTIES[0], ['scarf']);
  scarf.y = 60; scarf.speed = 55; scarf.pitch = -0.4;
  fly(scarf, { pitch: -1, bank: 0 }, 2);
  ok('scarf crash-bounce does not earn Hedge Hopper either',
    scarf.bounced && scarf.minClear >= 18, 'minClear=' + scarf.minClear.toFixed(1));
  // a genuine level skim at speed still earns it once it climbs away
  // (clearance is pending until the plane is back above 30 m)
  const skim = S.newFlight(S.SORTIES[0], []);
  skim.y = 12; skim.speed = 50; skim.pitch = 0;
  fly(skim, { pitch: 0.1, bank: 0 }, 1);
  fly(skim, { pitch: 1, bank: 0 }, 3);
  ok('level skim at speed earns Hedge Hopper',
    skim.state === 'flying' && skim.minClear < 18 &&
    S.featsFor(skim, { delivered: 0, stamps: 0, refits: 0 }).includes('low'),
    'minClear=' + skim.minClear.toFixed(1));
  // main.js wiring: menu flies the first undelivered sortie, and the
  // endless result does not claim stalls were recovered
  const mainSrc = readFileSync(new URL('./game/src/main.js', import.meta.url), 'utf8');
  ok('menu flies first undelivered sortie; no fake stall recovery claim',
    /FLY SORTIE ' \+ nextSortie\.id/.test(mainSrc) && !/stalls recovered/.test(mainSrc));
}

console.log('audit regressions 9: slope-crash skim, result wrap, wind arrow, abandon save');
{
  // level/climbing flight straight into a rising slope: the last steps
  // read 2-14 m clearance, but impact is not a hedge-hop
  const slope = S.newFlight(S.SORTIES[3], []);
  slope.x = 180; slope.y = S.terrainHeight('canyon', 180, 0) + 14; slope.z = 0;
  slope.heading = Math.PI / 2; slope.pitch = 0.1; slope.speed = 52;
  fly(slope, { pitch: 0.3, bank: 0 }, 8);
  ok('climbing into a slope does not earn Hedge Hopper',
    slope.state === 'lose' && slope.minClear >= 18 &&
    !S.featsFor(slope, { delivered: 0, stamps: 0, refits: 0 }).includes('low'),
    'minClear=' + slope.minClear.toFixed(1));
  // but a skim that ends in fog (no crash) still counts
  const fogged = S.newFlight(S.SORTIES[0], []);
  fogged.y = 12; fogged.speed = 50; fogged.pitch = 0; fogged.fogLeft = 0.8;
  fly(fogged, { pitch: 0.1, bank: 0 }, 3);
  ok('skim ending in fog still earns Hedge Hopper',
    fogged.state === 'lose' && /fog/i.test(fogged.endReason) &&
    S.featsFor(fogged, { delivered: 0, stamps: 0, refits: 0 }).includes('low'),
    'minClear=' + fogged.minClear.toFixed(1) + ' ' + fogged.endReason);
  // main.js wiring: result feats wrap inside the panel, the wind arrow
  // is screen-relative, and abandoning banks feats/endless best
  const mainSrc = readFileSync(new URL('./game/src/main.js', import.meta.url), 'utf8');
  ok('result feat list wraps; wind arrow screen-relative; abandon saves',
    /reportEndY \+ 30/.test(mainSrc) && /wCross/.test(mainSrc) &&
    /beforeunload', abandonSave/.test(mainSrc) && /abandonSave\(\); screen = 'menu'/.test(mainSrc));
}

console.log('audit regressions 10: ridge line is a real choice, not a trap');
{
  // river strictly dominated ridge (starter autopilot 20/24 river vs
  // 2/24 ridge): bonus rings now buy +6 s of fog each and the wind
  // penalty is +2 a gate, still under river's guaranteed +20 s
  const g = S.newFlight(S.SORTIES[3], []);
  const gate = g.course.gates[0];
  const windBefore = g.wind;
  g.x = gate.ridge.x; g.y = gate.ridge.y; g.z = gate.z + 25; g.speed = 45; g.pitch = 0;
  fly(g, { pitch: 0, bank: 0 }, 1);
  const bonus = g.course.rings.filter(r => r.bonus);
  ok('ridge gate: wind +2, bonus rings wider than authored',
    g.choiceLog.includes('ridge') && g.wind === windBefore + 2 &&
    bonus.length === 2 && bonus.every(r => r.r === 29),
    'wind=' + g.wind + ' bonus=' + bonus.map(r => r.r).join(','));
  const b = bonus[0];
  g.x = b.x; g.y = b.y; g.z = b.z + 30; g.speed = 45; g.pitch = 0; g.heading = 0;
  const fogBefore = g.fogLeft;
  fly(g, { pitch: 0, bank: 0 }, 1.2);
  ok('bonus ring pays +6 s of fog',
    b.hit && g.bonusHit === 1 && g.fogLeft > fogBefore + 4,
    'fog ' + fogBefore.toFixed(1) + ' -> ' + g.fogLeft.toFixed(1));
}

console.log('audit regressions 11: bounce credit, grease speed, help freeze');
{
  // the scarf bounce teleports +26 m: with the full refit stack that
  // teleport plus the pull-up used to clear the 40 m On Credit bar —
  // crashing must not earn a climb feat
  const b = S.newFlight(S.SORTIES[0], S.REFITS.map(r => r.id));
  b.y = 140; b.speed = 70; b.pitch = -0.52;
  for (let t = 0; t < 10 && b.state === 'flying'; t += DT)
    S.step(b, { pitch: b.bounced ? 1 : -1, bank: 0 }, DT); // pull up the instant it bounces
  ok('scarf bounce does not earn On Credit',
    b.bounced && b.climbCredit < 40 &&
    !S.featsFor(b, { delivered: 0, stamps: 0, refits: 18 }).includes('climber'),
    'credit=' + b.climbCredit.toFixed(1));
  // Greased It is soft AND slow: a 173 km/h skim (landing grade B)
  // used to earn it on descent alone
  const fast = S.newFlight(S.SORTIES[0], []);
  const rw = fast.course.runway;
  fast.x = 0; fast.z = rw.z - 100; fast.y = 7; fast.speed = 57;
  fast.pitch = -0.02; fast.heading = 0; fast.ringsHit = 6;
  fly(fast, { pitch: -0.04, bank: 0 }, 4);
  ok('fast skim touchdown is not Greased It',
    fast.state === 'win' && fast.touchdown.descent < 3 && fast.touchdown.speed >= 144 &&
    !S.featsFor(fast, { delivered: 1, stamps: 0, refits: 0 }).includes('grease'),
    JSON.stringify(fast.touchdown));
  const soft = S.newFlight(S.SORTIES[0], ['brake']);
  soft.x = 0; soft.z = rw.z + 500; soft.y = 45; soft.speed = 36;
  soft.pitch = -0.08; soft.ringsHit = 6;
  for (let t = 0; t < 30 && soft.state === 'flying'; t += DT) {
    const dist = Math.max(0, soft.z - rw.z);
    const ty = Math.max(4, dist * 0.075);
    const dp = Math.max(-0.3, Math.min(0.3, (ty - soft.y) / 120 - (soft.vy || 0) * 0.01));
    S.step(soft, { pitch: dp / 0.52, bank: Math.max(-1, Math.min(1, -soft.x / 60)), brake: soft.speed > 34 }, DT);
  }
  ok('soft slow touchdown still earns Greased It',
    soft.state === 'win' && soft.landingGrade === 'S' &&
    S.featsFor(soft, { delivered: 1, stamps: 0, refits: 1 }).includes('grease'),
    soft.state + ' ' + soft.landingGrade + ' ' + JSON.stringify(soft.touchdown));
  // Stall Dancer counts stall entries (rearm needs speed rebuilt), so
  // its description must not promise 3 recoveries
  ok('Stall Dancer description matches what is counted',
    S.FEATS.find(f => f.id === 'stall').desc === 'Stall 3 times in one sortie.');
  // main.js wiring: help freezes the flight, blur clears stale mouse,
  // array-shaped best is sanitized, result button label is honest
  const mainSrc = readFileSync(new URL('./game/src/main.js', import.meta.url), 'utf8');
  ok('help freezes flight; blur clears mouse; save best sanitized',
    /!paused && !showHelp && !shot/.test(mainSrc) &&
    /mouse\.seen = false; if \(screen === 'fly'/.test(mainSrc) &&
    /Array\.isArray\(career\.best\)/.test(mainSrc) &&
    !/HANGAR \/ MENU/.test(mainSrc) && /hangarToggleAt/.test(mainSrc));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
