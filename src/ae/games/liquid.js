// ---------- LIQUID: somebody spiked the punch, the boys turned into it, and the first puddle down the mountain wins ----------
// A chase camera low behind the last of the pack, looking down one huge mountain (liquid-course.js; how it all looks is in
// liquid-look.js). Every racer is a blob of liquid in their own colour with a face, and leaves a wet stripe of it behind. Gravity does the work: the stick steers, UP flows faster.
// Two forms: WATER grips and turns, rides the creek, fits down storm drains, soaks up snow (and gets bigger), but
// drags in snow and boils away on hot rock. Hold FREEZE and you are an ICE CUBE: fast on snow and ice, steers like a
// fridge, and a hard knock or a long fall shatters it. HOP is a little jump (beaver dams, rocks, jumps).
// Any route down counts: the creek winds but flows; the ridges are straight but end in cliffs (land on rock and you
// SPLAT, land in the creek and you are fine); the road has storm drains that spit you out far below; the ski run is
// ice with jumps, and goes on down the village street. The rule of the mountain: the creek is the safe way, ICE LANES are
// the fast one (two chutes off the summit, hot rock, the piste, the street), drains are the lucky one. First into the punch bowl at the bottom wins, then LAST DROP counts down for everyone else.
// No physics engine: a racer is a point sliding on the height field, with its own simple rules.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { makeCourse, S, GW, WALL, SKIX, SKIW, STREET, LANE } from './liquid-course.js';
import { makeLook, makeTrails, liquidMat, iceMat, SKY } from './liquid-look.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const ORD = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
// slope pull, air gravity, quadratic drag, top speed, steering (water, ice, air), flow, hop, the hardest landing that is not a splat
const GRAV = 26, GAIR = 30, C2 = 0.0095, VMAX = 38, STEER = [19, 5.5, 4], PUSH = 3.6, BRAKE = 7, CUR = 2.2, HOP = 8.5, IMPACT = 16, SHATTER = 13, BEHIND = 56, TURN = [1.6, 0.5], SURGE = 3.2, INTRO = 5.2;
// linear drag on each surface for [water, ice]: water soaks into snow, ice flies on it, and on hot rock it skates on its own steam
const DRAG = [[0.9, 0.12], [0.35, 0.06], [0.42, 0.18], [0.42, 0.03], [0.5, 0.38], [0.25, 0.18], [0.55, 0.42], [0.42, 0.32], [0.3, 0.2]];
const SAY = {
  start: ['Somebody spiked the punch.', 'You ARE the punch now.', 'Downhill. Any way you like.'],
  splat: n => [`${n} went SPLAT`, `${n} is a puddle. Was always a puddle.`, `Mop up on aisle ${n}`, `${n} found the rocks`],
  shatter: n => [`${n} shattered like a cheap glass`, `${n}: ice to meet you. Bye.`, `${n} is crushed ice now`],
  evap: n => [`${n} evaporated. See you in the clouds.`, `${n} is a sad little cloud`, `${n} boiled off`],
  goat: n => [`A goat drank ${n}`, `${n} got slurped by a goat`, `That goat is ${n} now`],
  drain: n => [`${n} went down the drain. On purpose.`, `${n} took the sewer. Bold.`, `${n} is in the pipes`],
  absorb: (a, b) => [`${a} absorbed a bit of ${b}`, `${a} drank some ${b}. Rude.`, `${a} and ${b} merged. Briefly.`],
  lead: n => [`${n} takes the lead`, `${n} is out in front`, `${n} is the fastest liquid on the mountain`],
  left: n => [`${n} got left behind. The sky gives you a lift.`, `${n} rained down further on. That is a sip.`],
  plow: n => [`The plow got ${n}`, `${n} got plowed`],
  dam: n => [`${n} hit the beaver dam`, `The beavers stopped ${n}`],
  drop: ['THE BIG DROP. Aim for the water.'],
  fin: n => [`${n} is in the punch bowl!`, `${n} is home. In a bowl.`],
};

export default {
  id: 'liquid', title: 'LIQUID', color: '#5CF2E0', phoneBg: '#04161A', music: 'liquid', musicVol: 0.42,
  tagline: 'Somebody spiked the punch. Now you are the punch.',
  tags: ['Downhill race', 'Everyone for themselves', 'One big mountain'],
  story: 'Somebody spiked the punch at the summit lodge, and the boys turned into it. Seven puddles, one very big mountain, and a punch bowl at the bottom. Flow, freeze, splat and evaporate your way down. Any route counts. First one back in the bowl wins.',
  how: ['You are liquid: gravity does the work. Steer with the stick, push UP to flow faster.', 'Hold FREEZE to be an ice cube: much faster on snow and ice, but you barely steer, and a hard knock or a long fall shatters you.', 'Water grips, rides the creek and fits down storm drains (big shortcuts). Hot rocks boil it, goats drink it. Tap HOP over dams and rocks.', 'Fall off a cliff onto rock and you SPLAT. Land in the creek and you are fine. Any route down counts.'],
  phone: 'Stick: steer, UP to flow faster.\nFREEZE (hold): turn into ice.\nHOP: a little jump.',
  drinks: 'Every splat, shatter or evaporation is a sip (3 at most). Fall too far behind and the sky drops you back in: a sip. Last into the bowl drinks 1, anyone who never gets there drinks 2. First into the bowl hands out 3.',
  wins: 'First into the punch bowl at the bottom wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, rich = !ctx.test;
    let L = ctx.quality.L();
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), rnd = rng(seed);
    const CO = makeCourse(ctx.opt('liqlen', 2400)), { LEN, FIN, BOWL, BOWL_R, c, h, g, surf } = CO;
    const LEASH = ctx.opt('liqleash', BEHIND), LAST = Math.max(3, ctx.opt('liqlast', 30)), RACE_MAX = Math.max(30, ctx.opt('liqtime', 330));
    const own = [], keep = o => { own.push(o); return o; };

    // ================= the scene =================
    const scene = new THREE.Scene(); scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 60, 230);
    const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.3, 236);
    // a low morning sun from behind the camera's left shoulder; the shade is filled by the blue sky and the snow's own light
    const hemi = new THREE.HemisphereLight(0xb9d6ff, 0x8d95a4, 1.85); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe9c8, 3.3); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 170 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; scene.add(sun, sun.target);
    if (rich) for (const [nm, f] of [['lq-splat', 'kenney-impact/impactSoft_heavy_002.ogg'], ['lq-shatter', 'kenney-impact/impactGlass_heavy_002.ogg'], ['lq-ice', 'kenney-impact/impactGlass_light_001.ogg'], ['lq-drop', 'kenney-interface/drop_002.ogg'], ['lq-bump', 'kenney-impact/impactSoft_medium_000.ogg'], ['lq-fin', 'kenney-jingles/jingles_PIZZI09.ogg'], ['lq-bell', 'kenney-impact/impactBell_heavy_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.8, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v, r);
    const bloop = (f = 1) => ctx.tone({ type: 'sine', f0: 260 * f, f1: 720 * f, dur: 0.12, vol: 0.06 });

    const look = makeLook({ keep, scene, CO, L, rnd }), THINGS = look.things, col = new THREE.Color();

    // ================= things on the mountain. Each kind is one shape repeated (one draw call per 110 units) =================
    const obs = new Map(), BK = 10; // obstacles by 10-unit bucket of s: { x, s, r, h, k }
    const addObs = o => { const b = Math.floor(o.s / BK); if (!obs.has(b)) obs.set(b, []); obs.get(b).push(o); return o; };
    const NEAR = []; // (one list, filled again on every ask: it is asked for hundreds of times a second)
    const near = (s, ahead = 0) => { NEAR.length = 0; for (let b = Math.floor((s - 3) / BK); b <= Math.floor((s + 3 + ahead) / BK); b++) { const a = obs.get(b); if (a) for (const o of a) NEAR.push(o); } return NEAR; };
    const free = (x, s, r) => Math.abs(x) < WALL - 3 && !near(s).some(o => Math.hypot(o.x - x, o.s - s) < o.r + r) && Math.abs(x - c(s)) > GW + 1.5 + r;
    const inLane = (x, s, r) => CO.lanes.some(l => s > l.s0 - 4 && s < l.s1 + 4 && Math.abs(x - l.x(s)) < LANE + 0.6 + r); // (nothing stands on an ice lane)
    const shape = group => { const b = bake(group, [], { shadows: false }); const m = b.children.find(ch => ch.userData.baked); return keep(m.geometry); };
    const sets = {}; const put = (kind, x, s, sc = 1, ry = 0, tint) => (sets[kind] ||= []).push({ x, s, sc, ry, tint });
    const gable = (w, hh, d) => { const g = new THREE.CylinderGeometry(1, 1, d, 3, 1).rotateX(PI / 2).rotateZ(PI); g.computeBoundingBox(); const b = g.boundingBox; g.translate(0, -b.min.y, 0).scale(w / (b.max.x - b.min.x), hh / (b.max.y - b.min.y), 1); g.computeVertexNormals(); return g; }; // a roof: a three-sided bar, point up
    const GEO = {
      tree: look.pine(false), stree: look.pine(true), rock: look.boulder(1.3, false), srock: look.boulder(2.1, true),
      flag: shape(Gp(P(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), 0xf4f4f4, [0, 1.2, 0]), P(new THREE.BoxGeometry(1.1, 0.7, 0.05), 0xe8263f, [0.58, 2.0, 0]))),
      flagb: shape(Gp(P(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), 0xf4f4f4, [0, 1.2, 0]), P(new THREE.BoxGeometry(1.1, 0.7, 0.05), 0x1f6fe0, [0.58, 2.0, 0]))),
      fence: shape(Gp(P(new THREE.BoxGeometry(0.16, 1.1, 0.16), 0x7a5232, [-1.5, 0.5, 0]), P(new THREE.BoxGeometry(0.16, 1.1, 0.16), 0x7a5232, [1.5, 0.5, 0]), P(new THREE.BoxGeometry(3.4, 0.14, 0.08), 0x946842, [0, 0.85, 0]), P(new THREE.BoxGeometry(3.4, 0.14, 0.08), 0x946842, [0, 0.45, 0]))),
      snowman: shape(Gp(P(new THREE.SphereGeometry(0.7, 10, 7), 0xf4f7fb, [0, 0.6, 0]), P(new THREE.SphereGeometry(0.5, 10, 7), 0xf4f7fb, [0, 1.45, 0]), P(new THREE.SphereGeometry(0.36, 10, 7), 0xf4f7fb, [0, 2.1, 0]), P(new THREE.ConeGeometry(0.07, 0.4, 6), 0xff7a1a, [0, 2.1, 0.45], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 10), 0x1a1a1a, [0, 2.55, 0]), P(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12), 0x1a1a1a, [0, 2.38, 0]), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [-0.12, 2.2, 0.31]), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [0.12, 2.2, 0.31]), P(new THREE.TorusGeometry(0.42, 0.08, 6, 14), 0xd23a3a, [0, 1.85, 0], { r: [PI / 2, 0, 0] }))),
      tower: shape(Gp(P(new THREE.CylinderGeometry(0.28, 0.4, 11, 8), 0x8a8f96, [0, 5.5, 0]), P(new THREE.BoxGeometry(5, 0.35, 0.35), 0x5c6168, [0, 11, 0]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 10), 0x2a2d31, [-2.3, 11.2, 0], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 10), 0x2a2d31, [2.3, 11.2, 0], { r: [0, 0, PI / 2] }))),
      // a chalet: stone below, timber above, a deep roof with snow on it, lit windows, a balcony with flowers
      house: shape(Gp(P(new THREE.BoxGeometry(5, 1.8, 4.4), 0xd9cdb8, [0, 0.9, 0]), P(new THREE.BoxGeometry(5.3, 1.7, 4.7), 0x8a5a34, [0, 2.6, 0]), P(gable(5.3, 2.3, 4.5), 0x9c6a40, [0, 3.4, 0]), P(gable(7.4, 3.0, 6), 0x5a3524, [0, 3.3, -0.1], { s: [1, 1, 0.98] }), P(gable(7.5, 3.05, 5.7), 0xf2f7ff, [0, 3.62, -0.1]),
        P(new THREE.BoxGeometry(1.1, 1.6, 0.1), 0x4a2c1a, [0, 0.8, 2.24]), P(new THREE.BoxGeometry(5.5, 0.14, 0.9), 0x6a4528, [0, 1.85, 2.7]), P(new THREE.BoxGeometry(5.5, 0.12, 0.1), 0x6a4528, [0, 2.45, 3.1]), P(new THREE.BoxGeometry(5.2, 0.24, 0.22), 0xd8344a, [0, 2.6, 3.14]),
        ...[-1.6, 0, 1.6].map(x => P(new THREE.BoxGeometry(0.95, 0.9, 0.12), 0xffd98a, [x, 2.75, 2.36])), ...[-1.7, 1.7].map(x => P(new THREE.BoxGeometry(0.9, 0.8, 0.1), 0xffd98a, [x, 1.05, 2.24])), ...[-1.4, 1.4].map(z => P(new THREE.BoxGeometry(0.12, 0.9, 1), 0xffd98a, [2.66, 2.7, z])), ...[-1.4, 1.4].map(z => P(new THREE.BoxGeometry(0.12, 0.9, 1), 0xffd98a, [-2.66, 2.7, z])),
        P(new THREE.BoxGeometry(0.7, 1.8, 0.7), 0x776a62, [1.5, 5.6, -0.9]), P(new THREE.BoxGeometry(0.85, 0.2, 0.85), 0xf2f7ff, [1.5, 6.55, -0.9]))),
      // somebody who came out to watch, in two parts: a coat (it takes the colour) and the rest
      coat: shape(Gp(P(new THREE.CapsuleGeometry(0.34, 0.55, 3, 8), 0xffffff, [0, 0.95, 0]), P(new THREE.CapsuleGeometry(0.1, 0.5, 2, 5), 0xffffff, [-0.46, 1.5, 0], { r: [0, 0, 0.5] }), P(new THREE.CapsuleGeometry(0.1, 0.5, 2, 5), 0xffffff, [0.46, 1.5, 0], { r: [0, 0, -0.5] }), P(new THREE.SphereGeometry(0.31, 8, 5, 0, PI * 2, 0, PI / 2), 0xffffff, [0, 2.0, 0]))),
      folk: shape(Gp(P(new THREE.SphereGeometry(0.29, 9, 7), 0xf0c09a, [0, 1.92, 0]), P(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 5), 0x2a2d38, [-0.16, 0.25, 0]), P(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 5), 0x2a2d38, [0.16, 0.25, 0]), P(new THREE.SphereGeometry(0.11, 6, 5), 0xf4f4f4, [0, 2.34, 0]), P(new THREE.CylinderGeometry(0.13, 0.09, 0.26, 7), 0xe8263f, [0.68, 1.98, 0]), P(new THREE.SphereGeometry(0.04, 5, 4), 0x111111, [-0.1, 1.95, 0.27]), P(new THREE.SphereGeometry(0.04, 5, 4), 0x111111, [0.1, 1.95, 0.27]))),
      goat: shape(Gp(P(new THREE.BoxGeometry(0.5, 0.5, 1.0), 0xece6da, [0, 0.85, 0]), P(new THREE.BoxGeometry(0.32, 0.36, 0.44), 0xece6da, [0, 1.2, 0.6], { r: [0.4, 0, 0] }), P(new THREE.ConeGeometry(0.06, 0.4, 5), 0x4a4038, [-0.1, 1.5, 0.5], { r: [-0.7, 0, 0] }), P(new THREE.ConeGeometry(0.06, 0.4, 5), 0x4a4038, [0.1, 1.5, 0.5], { r: [-0.7, 0, 0] }), P(new THREE.BoxGeometry(0.08, 0.2, 0.08), 0xd9d2c4, [0, 0.95, 0.85]), ...[[-0.18, 0.35], [0.18, 0.35], [-0.18, -0.35], [0.18, -0.35]].map(([x, z]) => P(new THREE.BoxGeometry(0.1, 0.6, 0.1), 0x3a332c, [x, 0.3, z])), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [-0.12, 1.28, 0.8]), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [0.12, 1.28, 0.8]))),
    };
    const n2v = v => ((Math.sin(v * 0.37) * 43758.5) % 1 + 1) % 1;
    // ----- where things go, section by section -----
    const rb = (a, b) => a + rnd() * (b - a);
    for (const sc of CO.secs) {
      const len = sc.s1 - sc.s0, area = len * WALL * 1.8;
      const scatter = (kind, count, r, hgt, sc0 = 0.8, sc1 = 1.25, ok = () => true) => {
        for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
          const x = rb(-WALL + 3, WALL - 3), s = rb(sc.s0 + 6, sc.s1 - 6), k = rb(sc0, sc1);
          if (!free(x, s, r * k) || !ok(x, s) || CO.apron(x, s) || inLane(x, s, r * k) || CO.cliffs.some(cl => Math.abs(s - cl.s) < 3)) continue;
          put(kind, x, s, k, rnd() * PI * 2); addObs({ x, s, r: r * k, h: hgt * k, k: kind }); i++;
        }
      };
      if (sc.id === 'snow') { scatter('snowman', Math.round(area / 1400), 0.75, 2.6); scatter('rock', Math.round(area / 1100), 1.25, 1.4); scatter('stree', Math.round(area / 420), 0.7, 5, 1, 1.5, x => Math.abs(x) > 14); }
      if (sc.id === 'pines' || sc.id === 'creek') { scatter('tree', Math.round(area / 85), 0.7, 5, 0.95, 1.7, (x, s) => !(s > CO.exitS - 6 && s < CO.exitS + 14)); scatter('rock', Math.round(area / 1800), 1.25, 1.4); }
      if (sc.id === 'hot') { const cold = (x, s) => !CO.hot(x, s) && !CO.hot(x, s - 7); /* (nothing stands on the glow: it is a slide for ice) */ scatter('rock', Math.round(area / 480), 1.25, 1.4, 0.8, 1.8, cold); scatter('tree', Math.round(area / 1500), 0.7, 5, 0.8, 1.25, cold); }
      if (sc.id === 'ski') { scatter('stree', Math.round(area / 230), 0.7, 5, 1, 1.5, x => Math.abs(x - SKIX) > SKIW + 3); scatter('snowman', Math.round(area / 4000), 0.75, 2.6, 0.8, 1.2, x => Math.abs(x - SKIX) > SKIW + 2); }
      if (sc.id === 'village') { scatter('house', Math.round(area / 1900), 3.1, 6, 0.9, 1.15, (x, s) => s < FIN - 30 && s > sc.s0 + 16 && x < c(s) - GW - 6); /* (all on the far side of the creek: between it and the street they stood in front of the racers) */ scatter('tree', Math.round(area / 700), 0.7, 5, 0.8, 1.3, (x, s) => s < FIN - 20); }
    }
    for (let s = CO.secs.find(x => x.id === 'ski').s0 + 14; s < CO.cliffs[5].s - 8; s += 34) { put('tower', SKIX + 13, s, 1, 0); addObs({ x: SKIX + 13, s, r: 0.5, h: 12, k: 'tower' }); }
    // only to look at: gate flags along the piste and the lips of the ice chutes, fences in the village, and woods and boulders up both walls of the valley
    { const ski = CO.secs.find(x => x.id === 'ski'), vil = CO.secs.find(x => x.id === 'village');
      for (let s = ski.s0 + 10, k = 0; s < CO.cliffs[5].s - 6; s += 11, k++) for (const side of [-1, 1]) put(k % 2 ? 'flag' : 'flagb', SKIX + side * (SKIW + 0.6), s, 1, 0);
      for (const l of CO.lanes) for (let s = l.s0 + 8, k = 0; s < l.s1 - 10; s += 13, k++) for (const side of [-1, 1]) if (Math.abs(l.x(s) + side * LANE - c(s)) > GW + 2) put(k % 2 ? 'flag' : 'flagb', l.x(s) + side * LANE, s, 0.9, 0);
      for (let s = vil.s0 + 24; s < FIN - 26; s += 3.4) for (const side of [-1, 1]) if (n2v(s * side) > 0.3) put('fence', c(s) + side * (GW + 2.6), s, 1, Math.PI / 2 - Math.atan(CO.dc(s)));
      for (let s = 6; s < LEN + 20; s += 2.6) for (const side of [-1, 1]) { const id = CO.secAt(s).id, a = rnd(), x = side * (WALL + 2 + rnd() * rnd() * 24), white = id === 'snow' || id === 'ski' || id === 'summit' || id === 'drop' || Math.abs(x) > WALL + 13; if (id === 'hot' ? a < 0.5 : a < 0.25) put(white ? 'srock' : 'rock', x, s, 1 + rnd() * 2.6, rnd() * 6); else if (id !== 'hot' && a < 0.92) put(white ? 'stree' : 'tree', x, s, 1.1 + rnd() * 1.1, rnd() * 6); } }
    // the village: a row of chalets along the street, and people out on both sides of the last stretch, jumping up and down
    const vil = CO.secs.find(x => x.id === 'village'), crowd = [];
    for (let s = vil.s0 + 40, k = 0; s < FIN - 44; s += 21, k++) { put('house', STREET + 10.2, s, 0.86 + rnd() * 0.12, -PI / 2, [0xffffff, 0xffe2cf, 0xd6e6ff, 0xfff0c0][k % 4]); addObs({ x: STREET + 10.2, s, r: 2.9, h: 6, k: 'house' }); }
    for (let s = FIN - 78; s < FIN - 3; s += 1.5) for (const side of [-1, 1]) { const a = rnd(), x = c(s) + side * (GW + 4.6 + rnd() * 2.2); if (a < 0.62 && Math.abs(x) < 16.4) crowd.push({ x, s, ry: side > 0 ? -PI / 2 : PI / 2, ph: rnd() * 6, sp: 5 + rnd() * 4, tint: [0xe8465a, 0x3a86e0, 0xf2b632, 0x3fae6a, 0x9a5fd0, 0xf07a34, 0xf2f2f2][Math.floor(rnd() * 7)] }); }
    // goats on the hot rocks, each beside a rock, looking at the racing lines
    const hotSec = CO.secs.find(x => x.id === 'hot'), goats = [];
    for (let i = 0, tries = 0; i < Math.max(4, Math.round((hotSec.s1 - hotSec.s0) / 28)) && tries < 400; tries++) {
      const x = rb(-WALL + 6, WALL - 6), s = rb(hotSec.s0 + 10, hotSec.s1 - 10); if (!free(x, s, 1.2)) continue;
      goats.push({ x, s, ry: rnd() * PI * 2, cd: 0, chew: 0, i: goats.length }); addObs({ x, s, r: 0.6, h: 1.6, k: 'goat' }); i++;
    }
    // instanced sets, one mesh per kind per 110 units of mountain
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const trees = [];
    for (const [kind, list] of Object.entries(sets)) {
      const bands = new Map(); for (const it of list) { const b = Math.floor(it.s / 110); if (!bands.has(b)) bands.set(b, []); bands.get(b).push(it); }
      for (const items of bands.values()) {
        const m = new THREE.InstancedMesh(GEO[kind], THINGS, items.length), SH = kind !== 'snowman' && kind !== 'fence';
        items.forEach((it, i) => { V.set(it.x, h(it.x, it.s) - 0.05, -it.s); Q.setFromAxisAngle(UP, it.ry); SC.setScalar(it.sc); m.setMatrixAt(i, M4.compose(V, Q, SC)); const v = 0.82 + rnd() * 0.3; m.setColorAt(i, it.tint ? col.setHex(it.tint) : col.setRGB(v * (0.95 + rnd() * 0.1), v, v)); });
        m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = SH && L.sh; m.receiveShadow = true; m.userData.sh = SH; scene.add(m); trees.push(m);
      }
    }
    const goatM = new THREE.InstancedMesh(GEO.goat, THINGS, Math.max(1, goats.length)); goatM.count = goats.length; scene.add(goatM);

    const coatM = new THREE.InstancedMesh(GEO.coat, THINGS, crowd.length), folkM = new THREE.InstancedMesh(GEO.folk, THINGS, crowd.length); crowd.forEach((p, i) => { coatM.setColorAt(i, col.setHex(p.tint)); folkM.setColorAt(i, col.setHex(0xffffff)); });
    for (const m of [coatM, folkM]) { m.frustumCulled = false; scene.add(m); }
    const cheer = () => { crowd.forEach((p, i) => { const up = Math.abs(Math.sin(T * p.sp + p.ph)); V.set(p.x, h(p.x, p.s) + up * 0.5, -p.s); Q2.setFromAxisAngle(UP, p.ry + Math.sin(T * 2 + p.ph) * 0.3); M4.compose(V, Q2, SC.set(1.25, 1.25 * (0.94 + up * 0.1), 1.25)); coatM.setMatrixAt(i, M4); folkM.setMatrixAt(i, M4); }); coatM.instanceMatrix.needsUpdate = folkM.instanceMatrix.needsUpdate = true; };

    // ----- one-off pieces: the summit lodge, cliff signs, the road with its drains and the plow, culverts, beaver dams, the finish -----
    const deco = new THREE.Group();
    {
      const sy = h(0, 4);
      const pr = gable;
      deco.add(P(new THREE.BoxGeometry(20, 0.5, 13), 0x9a6b44, [0, sy - 0.22, -0.6]));
      for (let x = -9.5; x <= 9.6; x += 1) deco.add(P(new THREE.BoxGeometry(0.05, 0.03, 13), 0x6a4528, [x, sy + 0.03, -0.6]));
      for (const x of [-9.7, 9.7]) { deco.add(P(new THREE.BoxGeometry(0.16, 0.14, 13), 0x7a5232, [x, sy + 1.05, -0.6])); for (let z = -7; z <= 5.8; z += 2.55) deco.add(P(new THREE.BoxGeometry(0.18, 1.1, 0.18), 0x6a4528, [x, sy + 0.55, z])); }
      // the lodge: logs, a deep roof under a foot of snow, warm windows
      for (let i = 0; i < 9; i++) deco.add(P(new THREE.CylinderGeometry(0.34, 0.34, 15, 8), i % 2 ? 0x8a5a34 : 0x7a4e2c, [0, sy + 0.32 + i * 0.6, 8.2], { r: [0, 0, PI / 2] }));
      deco.add(P(new THREE.BoxGeometry(15, 5.6, 7), 0x6a4226, [0, sy + 2.8, 12]), P(pr(19, 6.2, 9.6), 0x4a2f1e, [0, sy + 5.3, 12]), P(pr(19.8, 6.4, 9.2), 0xf3f8ff, [0, sy + 5.75, 12.3]), P(pr(12, 3.9, 0.3), 0x8a5a34, [0, sy + 5.55, 7.1]));
      deco.add(P(new THREE.BoxGeometry(2.3, 3.4, 0.3), 0x2e1b10, [0, sy + 1.7, 7.85]), P(new THREE.BoxGeometry(1.9, 3.0, 0.3), 0xffc766, [0, sy + 1.6, 7.8]), P(new THREE.BoxGeometry(1.2, 3.6, 1.2), 0x6f6a68, [5.4, sy + 10, 12]), P(new THREE.BoxGeometry(1.5, 0.4, 1.5), 0xf3f8ff, [5.4, sy + 11.9, 12]));
      for (const x of [-4.7, 4.7]) deco.add(P(new THREE.BoxGeometry(3, 2, 0.3), 0x2e1b10, [x, sy + 3, 7.8]), P(new THREE.BoxGeometry(2.6, 1.6, 0.34), 0xffd98a, [x, sy + 3, 7.76]), P(new THREE.BoxGeometry(0.12, 1.7, 0.4), 0x2e1b10, [x, sy + 3, 7.74]), P(new THREE.BoxGeometry(2.7, 0.12, 0.4), 0x2e1b10, [x, sy + 3, 7.74]), P(new THREE.BoxGeometry(3.1, 0.22, 0.5), 0xf3f8ff, [x, sy + 1.9, 7.65]));
      // the table and the (spiked) punch bowl on it
      deco.add(P(new THREE.BoxGeometry(5, 0.15, 1.6), 0xe9e1cf, [0, sy + 0.95, 2.6]), P(new THREE.BoxGeometry(0.12, 0.95, 0.12), 0x5a3a24, [-2.3, sy + 0.47, 2.6]), P(new THREE.BoxGeometry(0.12, 0.95, 0.12), 0x5a3a24, [2.3, sy + 0.47, 2.6]));
      deco.add(P(new THREE.SphereGeometry(0.62, 14, 8, 0, PI * 2, PI / 2, PI / 2), 0xd6f0ff, [0, sy + 1.6, 2.6]), P(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 16), 0xe03a6a, [0, sy + 1.52, 2.6]), P(new THREE.BoxGeometry(0.5, 0.36, 0.36), 0x3b8a3b, [1.6, sy + 1.2, 2.6]), P(new THREE.BoxGeometry(0.16, 0.16, 0.16), 0xf2f2f2, [1.6, sy + 1.42, 2.6]), P(new THREE.CylinderGeometry(0.12, 0.09, 0.66, 8), 0x2a7a3a, [-1.7, sy + 1.36, 2.4]));
      // cliff warnings on the ridges
      for (const cl of CO.cliffs) for (let x = -30; x <= 30; x += 15) { if (Math.abs(x - c(cl.s)) < GW + 3) continue; const y = h(x, cl.s - 3); deco.add(P(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 5), 0x5a5a5a, [x, y + 0.9, -(cl.s - 3)]), P(new THREE.BoxGeometry(0.9, 0.9, 0.06), 0xffc928, [x, y + 1.7, -(cl.s - 3)], { r: [0, 0, PI / 4] })); }
      // the road's centre line (the tarmac is the ground's own colour)
      const rs = CO.road.mid;
      for (let x = -WALL + 2; x < WALL - 2; x += 8) { if (Math.abs(x - c(rs)) < GW + 1) continue; const y = Math.max(h(x - 1, rs), h(x + 1, rs)); deco.add(P(new THREE.BoxGeometry(2.4, 0.1, 0.28), 0xffd23a, [x, y + 0.06, -rs], { r: [0, 0, Math.atan2(h(x + 1, rs) - h(x - 1, rs), 2)] })); }
      // beaver dams across the creek
      for (const d of CO.dams) { const cc = c(d.s), y = CO.waterY(d.s); for (let i = 0; i < 3; i++) deco.add(P(new THREE.CylinderGeometry(0.32, 0.32, GW * 2.1, 7), i === 1 ? 0x6b4a2e : 0x5a3c24, [cc, y + 0.25 + i * 0.42, -d.s - (i - 1) * 0.15], { r: [0, 0, PI / 2 + (i - 1) * 0.08] })); deco.add(P(new THREE.ConeGeometry(1.1, 1.3, 7), 0x4a3320, [cc + GW + 0.6, y + 0.5, -d.s])); }
      // bunting over the village street
      for (let s = vil.s0 + 54, q = 0; s < FIN - 60; s += 42, q++) { const ya = h(STREET - 6.4, s) + 5.4, yb = h(STREET + 6.4, s) + 5.4; for (const [x, y] of [[STREET - 6.4, ya], [STREET + 6.4, yb]]) deco.add(P(new THREE.CylinderGeometry(0.09, 0.11, 5.6, 6), 0x6a4528, [x, y - 2.7, -s])); for (let i = 1; i < 12; i++) { const u = i / 12; deco.add(P(new THREE.ConeGeometry(0.42, 0.9, 3), [0xe8263f, 0xffc83a, 0x5cf2e0, 0xff3b6b, 0xf4f4f4][(i + q) % 5], [STREET - 6.4 + 12.8 * u, ya + (yb - ya) * u - Math.sin(u * PI) * 1.1 - 0.4, -s], { r: [PI, 0, 0], s: [1, 1, 0.12] })); } }
      // the finish: an arch, then the giant punch bowl with a giant ladle
      const fy = h(0, FIN);
      deco.add(P(new THREE.BoxGeometry(0.7, 14, 0.7), 0xe03a6a, [-17, fy + 7, -FIN]), P(new THREE.BoxGeometry(0.7, 14, 0.7), 0xe03a6a, [17, fy + 7, -FIN]));
      const by = h(0, BOWL);
      deco.add(P(new THREE.CylinderGeometry(3, 4.4, 1.4, 20), 0xbfe6f7, [0, by + 0.7, -BOWL]), P(new THREE.CylinderGeometry(BOWL_R + 1.2, BOWL_R + 1.2, 0.3, 32), 0x8a5e3a, [0, by + 0.1, -BOWL]));
      deco.add(P(new THREE.CylinderGeometry(0.5, 0.5, 14, 10), 0xc7ccd2, [BOWL_R - 3, by + 9, -BOWL + 3], { r: [0.35, 0, -0.4] }), P(new THREE.SphereGeometry(2, 14, 8, 0, PI * 2, PI / 2, PI / 2), 0xc7ccd2, [BOWL_R - 6.4, by + 3.4, -BOWL + 0.6]));
      // what floats in the punch: orange slices and ice cubes
      const py = by + 5.4; for (let i = 0; i < 15; i++) { const a = i * 2.4, q = 3 + (i * 37 % 80) / 10, x = Math.cos(a) * q, z = -BOWL + Math.sin(a) * q; if (i % 3) deco.add(P(new THREE.CylinderGeometry(1, 1, 0.16, 18), 0xff8a1f, [x, py + 0.06, z], { r: [0.08, a, 0.06] }), P(new THREE.CylinderGeometry(0.86, 0.86, 0.18, 18), 0xffc46b, [x, py + 0.07, z], { r: [0.08, a, 0.06] }), ...[0, 1, 2].map(k => P(new THREE.BoxGeometry(1.66, 0.19, 0.07), 0xfff0d0, [x, py + 0.075, z], { r: [0.08, a + k * PI / 3, 0.06] }))); else deco.add(P(new THREE.BoxGeometry(0.9, 0.9, 0.9), 0xe8f8ff, [x, py + 0.1, z], { r: [0.3, a, 0.4] })); }
      bake(deco, [], { shadows: false }); scene.add(deco);
    }
    // the giant bowl: glass, punch inside, a rim
    const bowlY = h(0, BOWL), PUNCH = bowlY + 5.4;
    {
      const prof = [[0.01, 1.2], [5, 1.2], [9, 2.4], [12, 4.4], [BOWL_R, 6.4], [BOWL_R + 0.5, 6.6]].map(([r, y]) => new THREE.Vector2(r, y));
      const glass = new THREE.Mesh(keep(new THREE.LatheGeometry(prof, 36)), keep(new THREE.MeshStandardMaterial({ color: 0xd6f0ff, transparent: true, opacity: 0.4, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false })));
      glass.position.set(0, bowlY, -BOWL); glass.renderOrder = 3; scene.add(glass);
      const punch = new THREE.Mesh(keep(new THREE.CircleGeometry(12.6, 36)), keep(new THREE.MeshStandardMaterial({ color: 0xff3b6b, roughness: 0.2, emissive: 0x5a0a20, emissiveIntensity: 0.6 })));
      punch.rotation.x = -PI / 2; punch.position.set(0, PUNCH, -BOWL); scene.add(punch);
    }
    // the finish banner and the drain rings (things with words or a glow, not baked)
    const label = (text, w, hgt, bg, fg, font = 72) => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * hgt / w); const x = cv.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${font}px Oxanium, system-ui, sans-serif`; x.fillText(text, cv.width / 2, cv.height / 2 + 4, cv.width - 40); const t = keep(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(keep(new THREE.PlaneGeometry(w, hgt)), keep(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }))); };
    { const b = label('THE PUNCH BOWL · FINISH', 34, 3, '#e03a6a', '#fff6f9', 110); b.position.set(0, h(0, FIN) + 13, -FIN); b.material.side = THREE.FrontSide; scene.add(b);
      const t = label('SUMMIT 11,000 FT · FREE PUNCH', 9, 1.1, '#3d2516', '#ffd77a', 64); t.position.set(0, h(0, 4) + 5.1, 7.4); t.rotation.y = PI; t.material.side = THREE.FrontSide; scene.add(t); }
    // the storm drains on the road (glowing rings, so you can see them from far up) and the pipes they lead to
    const grates = [];
    {
      const cand = [-31, -20, -8, 8, 20, 31].filter(x => Math.abs(x - c(CO.road.mid)) > GW + 4);
      for (let i = 0; i < cand.length && grates.length < 3; i += Math.max(1, Math.floor(cand.length / 3))) grates.push({ x: cand[i], s: CO.road.mid });
      const ringM = keep(new THREE.MeshBasicMaterial({ color: 0x5cf2e0 })), gr = new THREE.Group(), pipes = new THREE.Group();
      for (const gt of grates) {
        const y = g(gt.x, gt.s);
        const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(2.1, 0.2, 6, 28)), ringM); ring.rotation.x = -PI / 2; ring.position.set(gt.x, y + 0.14, -gt.s); scene.add(ring); gt.ring = ring;
        gr.add(P(new THREE.BoxGeometry(2.9, 0.1, 2.9), 0x1a1c1f, [gt.x, y + 0.08, -gt.s])); for (let k = -2; k <= 2; k++) gr.add(P(new THREE.BoxGeometry(0.16, 0.14, 2.7), 0x7d838a, [gt.x + k * 0.55, y + 0.12, -gt.s]));
        const ey = h(gt.x, CO.exitS + 2); gt.ey = ey;
        pipes.add(P(new THREE.CylinderGeometry(1.7, 1.7, 3, 16, 1, true), 0x7a7f86, [gt.x, ey + 1.4, -(CO.exitS - 0.6)], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(1.7, 0.28, 6, 20), 0x5a5f66, [gt.x, ey + 1.4, -(CO.exitS + 0.9)]), P(new THREE.CircleGeometry(1.65, 16), 0x101214, [gt.x, ey + 1.4, -(CO.exitS - 1.8)]));
      }
      const signs = new THREE.Group(); for (const gt of grates) signs.add(P(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), 0x5a5a5a, [gt.x + 2.2, g(gt.x, gt.s) + 1.1, -gt.s + 1.5]), P(new THREE.BoxGeometry(1.4, 0.7, 0.06), 0x1f6fd0, [gt.x + 2.2, g(gt.x, gt.s) + 2.1, -gt.s + 1.5]));
      scene.add(bake(gr, [], { shadows: false }), bake(pipes, [], { shadows: false }), bake(signs, [], { shadows: false }));
    }
    // the snow plow: drives back and forth along the road
    const plow = { x: -WALL + 6, dir: 1, s: CO.road.mid, v: 11, honk: 0 };
    const plowM = bake(Gp(P(new THREE.BoxGeometry(2.4, 1.6, 4.6), 0xf2a91f, [0, 1.3, 0]), P(new THREE.BoxGeometry(2.2, 1.3, 1.8), 0xf2a91f, [0, 2.6, -0.9]), P(new THREE.BoxGeometry(2.0, 0.8, 0.1), 0x8fd0ff, [0, 2.7, -1.82]), P(new THREE.BoxGeometry(3.6, 1.2, 0.3), 0x9aa0a6, [0, 0.7, -2.7], { r: [0.3, 0, 0] }), ...[[-1.2, 1.4], [1.2, 1.4], [-1.2, -1.4], [1.2, -1.4]].map(([x, z]) => P(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), 0x1a1a1a, [x, 0.55, z], { r: [0, 0, PI / 2] })), P(new THREE.BoxGeometry(0.4, 0.25, 0.4), 0xff3b2e, [0, 3.35, -0.9])), [], { shadows: true });
    scene.add(plowM);
    // ================= the racers: a wobbly blob each, an ice cube for FREEZE, googly eyes, a name =================
    const blobGeo = keep(new THREE.IcosahedronGeometry(1, 4)), iceGeo = keep(new THREE.BoxGeometry(1.5, 1.5, 1.5, 1, 1, 1));
    const eyeW = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 12, 8)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })), n * 2);
    const eyeP = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0x111111 })), n * 2);
    // a mouth each (it opens in the air and at speed), and a skirt of liquid where the blob meets the ground
    const mouth = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 12, 8)), eyeP.material, n);
    const skirt = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 20).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })), n); skirt.receiveShadow = true;
    for (const m of [eyeW, eyeP, mouth, skirt]) { m.frustumCulled = false; scene.add(m); }
    const R = players.map((seat, i) => {
      const color = new THREE.Color(ctx.color(seat));
      const blob = new THREE.Mesh(blobGeo, keep(liquidMat(color))); blob.castShadow = L.sh; scene.add(blob);
      const ice = new THREE.Mesh(iceGeo, keep(iceMat(color))); ice.castShadow = L.sh; ice.visible = false; scene.add(ice);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); scene.add(tag); skirt.setColorAt(i, color);
      const x0 = (i - (n - 1) / 2) * 2.8, s0 = 6.5;
      return {
        seat, i, color, blob, ice, tag, x: x0, s: s0, y: g(x0, s0), vx: 0, vs: 0, vy: 0, vyg: 0, air: false, form: 0, frz: 0, vol: 1, st: 'race', t: 0,
        grow: 1, place: 0, finT: 0, splats: 0, shatters: 0, evaps: 0, lefts: 0, drains: 0, goats: 0, hopCd: 0, hopB: 0, airT: 0, hopped: false, jump: false, slow: 0, ooze: 0, damAt: 0, damLast: -9, plowHops: 0, inv: 0, peak: 0, drip: 0, msgT: 0, msg: '', lastMsg: '', fromX: 0, fromY: 0, fromS: 0, toX: 0, toS: 0, rot: 0, rotV: 0, sq: 0, lx: 0, lz: 0, open: 0, big: 1, push: 0, surgeCd: 0, wet: false, bump: new Map(),
        bot: { t: 0, x: 0, y: 0.7, frz: false, hop: false, style: i % 3 === 0 ? 'creek' : i % 3 === 1 ? 'ridge' : 'mix', off: (i % 2 ? 1 : -1) * (8 + (i * 5) % 11), hopT: 0, brave: 1 },
        in: { x: 0, y: 0, frz: false, hop: false },
      };
    });

    // ================= particles: drips, splashes, steam, shards, rain. One mesh, packed arrays =================
    const PN = Math.round(140 + 220 * (L.draw ?? 1)), pp = { x: new Float32Array(PN), y: new Float32Array(PN), z: new Float32Array(PN), vx: new Float32Array(PN), vy: new Float32Array(PN), vz: new Float32Array(PN), life: new Float32Array(PN), max: new Float32Array(PN), size: new Float32Array(PN), grav: new Float32Array(PN), col: [] };
    let pc = 0;
    const partM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 1)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 })), PN); partM.count = 0; partM.frustumCulled = false; scene.add(partM);
    for (let i = 0; i < PN; i++) partM.setColorAt(i, col.setHex(0xffffff));
    function spawnP(x, y, z, vx, vy, vz, life, size, color, grav = 1) {
      if (pc >= PN) return; const i = pc++;
      pp.x[i] = x; pp.y[i] = y; pp.z[i] = z; pp.vx[i] = vx; pp.vy[i] = vy; pp.vz[i] = vz; pp.life[i] = life; pp.max[i] = life; pp.size[i] = size; pp.grav[i] = grav; pp.col[i] = color; partM.setColorAt(i, color);
    }
    const burst = (r, count, speed, color, size = 0.18, up = 6, life = 0.9) => { for (let k = 0; k < count; k++) { const a = Math.random() * PI * 2, sp = speed * (0.4 + Math.random() * 0.6); spawnP(r.x, r.y + 0.4, -r.s, Math.cos(a) * sp + r.vx * 0.2, up * (0.5 + Math.random()), Math.sin(a) * sp - r.vs * 0.2, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), color); } };
    const WHITE = new THREE.Color(0xffffff), STEAM = new THREE.Color(0xe8eef2), PINK = new THREE.Color(0xff3b6b), CYAN = new THREE.Color(0xbff4ff);
    // clouds: four puffs a cloud, one mesh
    const cloudM = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 10, 7)), keep(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.9, transparent: true, opacity: 0.92 })), n * 4); cloudM.count = 0; cloudM.frustumCulled = false; scene.add(cloudM);
    // splat stains: a puddle of your colour where you burst, shrinking away (one mesh)
    const SN = 28, stains = [], stainM = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 14).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 })), SN); stainM.count = 0; stainM.frustumCulled = false; stainM.receiveShadow = true; scene.add(stainM);
    for (let i = 0; i < SN; i++) stainM.setColorAt(i, col.setHex(0xffffff));
    // rings that run out over the punch when somebody lands in it
    const waveM = new THREE.InstancedMesh(keep(new THREE.TorusGeometry(1, 0.05, 6, 28).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffb3c8 })), 7); waveM.count = 0; waveM.frustumCulled = false; scene.add(waveM);
    let stainI = 0; const stain = (r, color, size) => { const st = { x: r.x, s: r.s, size: size * (0.8 + Math.random() * 0.4), t: 0, life: 14, rot: Math.random() * PI, color }; stains[stainI % SN] = st; stainI++; };
    const trails = makeTrails({ keep, scene, colors: R.map(r => r.color), g });
    // the leader's gold crown, floating over the front blob
    const crown = (() => { const parts = [new THREE.CylinderGeometry(0.5, 0.42, 0.28, 10, 1, true).toNonIndexed()]; for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; parts.push(new THREE.ConeGeometry(0.13, 0.34, 5).translate(Math.cos(a) * 0.46, 0.28, Math.sin(a) * 0.46).toNonIndexed()); } const geo = mergeGeometries(parts); parts.forEach(q => q.dispose()); return new THREE.Mesh(keep(geo), keep(new THREE.MeshStandardMaterial({ color: 0xffc83a, emissive: 0x5a3a00, roughness: 0.3, metalness: 0.7, side: THREE.DoubleSide }))); })(); crown.visible = false; scene.add(crown);
    // screen shake: kick(amount), it settles in about half a second
    let shake = 0, fovT = 58; const kick = a => { shake = Math.min(1.2, shake + a); };

    // ================= the HUD: a section card, the standings, a mountain tube, LAST DROP, the commentator =================
    hud.innerHTML = `<div class="lq-sec"><small>NOW ENTERING</small><b>THE SUMMIT</b><i></i></div>
      <div class="lq-board"></div><div class="lq-tube"><i></i>${R.map(r => `<span style="--pc:${ctx.color(r.seat)}"></span>`).join('')}<em>🥣</em></div>
      <div class="lq-clock"><small>LAST DROP</small><b>30</b></div><div class="lq-say"></div>`;
    const el = { sec: hud.querySelector('.lq-sec'), secB: hud.querySelector('.lq-sec b'), secI: hud.querySelector('.lq-sec i'), board: hud.querySelector('.lq-board'), dots: [...hud.querySelectorAll('.lq-tube span')], tube: hud.querySelector('.lq-tube'), clock: hud.querySelector('.lq-clock'), clockB: hud.querySelector('.lq-clock b'), say: hud.querySelector('.lq-say') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const waves = []; const stain2 = r => { waves.push({ x: r.toX, s: r.toS, t: 0 }); if (waves.length > 7) waves.shift(); };
    const tell = (r, msg, secs = 1.8) => { r.msg = msg; r.msgT = secs; };

    // ================= the race =================
    let T = 0, firstT = 0, lead0 = 0, second0 = 0, phase = 'intro', pt = ctx.test ? 1.2 : INTRO, raceT = 0, lastT = -1, finished = 0, secShown = '', leadI = -1, crownPop = 0, boardT = 0, shown = '', camS = -14, camV = 0, camX = 0, camXV = 0, camY = h(0, -14) + 9, camYV = 0, camUp = 0, packV = 0, aimX = 0, aimS = 20, aimY = 0, said = {};
    const chars = [];
    const G = {
      scene, camera, done: false, results: [], headline: '', R, CO, grates, goats, plow, LEN, FIN, BOWL,
      get phase() { return phase; }, get raceT() { return raceT; }, get lastT() { return lastT; }, get finished() { return finished; },
      place(i, x, s, o = {}) { const r = R[i]; r.x = x; r.s = s; r.y = g(x, s) + (o.up || 0); r.vx = o.vx || 0; r.vs = o.vs || 0; r.vy = 0; r.vyg = 0; r.air = !!o.up; r.st = 'race'; r.inv = 0; r.grace = 6; r.peak = r.y; if (o.vol) r.vol = o.vol; },
      ground: g, surf, skip() { pt = 0; }, drive(i, f) { R[i].force = f; },
    };

    for (const r of R) { ctx.screen(r.seat, { kind: 'stick', hint: 'steer · UP flows faster', buttons: [{ label: 'FREEZE', sub: 'hold: ice cube' }, { label: 'HOP', sub: 'tap: jump' }] }); ctx.status(r.seat, { msg: 'Drink the punch…' }); }

    // ----- the intro: everyone at the summit table, drinking the punch, then melting into it -----
    for (const r of R) {
      const ch = ctx.makeChar(r.seat.spec, { shadows: L.sh ? 'lite' : false }); ch.root.position.set(r.x, h(r.x, 6.5), -6.5); ch.root.rotation.y = PI; ch.st.move = 'drink'; scene.add(ch.root); chars.push(ch);
      r.grow = 0.001; r.tag.visible = false;
    }
    ctx.banner('LIQUID', 'somebody spiked the punch', ctx.test ? 0.8 : 2.6);

    // ---------- the rules of one racer for one small step ----------
    const radius = r => 1.25 * Math.cbrt(r.vol);
    let gx = 0, gs = 0; // the slope where grad was last asked
    function grad(x, s) { const e = 0.45; gx = (g(x + e, s) - g(x - e, s)) / (2 * e); gs = (g(x, s + e) - g(x, s - e)) / (2 * e); }
    // off a ski jump (a landing from one is forgiven: it is there to be hit flat out)
    const onRamp = (x, s) => (Math.abs(x - SKIX) < 6.5 && CO.kickers.some(k => Math.abs(s - k) < 1.6)) || (Math.abs(x - STREET) < 5 && CO.ramps.some(k => Math.abs(s - k) < 1.6));
    function stepRacer(r, dt) {
      const ice = r.form === 1, inp = r.in;
      if (r.air) {
        r.vy -= GAIR * dt; r.vx += inp.x * STEER[2] * dt; r.x += r.vx * dt; r.s += r.vs * dt; r.y += r.vy * dt; r.peak = Math.max(r.peak, r.y);
        const gy = g(r.x, r.s);
        if (r.y <= gy) {
          grad(r.x, r.s); const ln = Math.sqrt(gx * gx + 1 + gs * gs), nx = -gx / ln, ny = 1 / ln, ns = -gs / ln;
          const vn = r.vx * nx + r.vy * ny + r.vs * ns, water = surf(r.x, r.s) === S.WATER;
          r.y = gy; r.air = false; if (r.jump && vn < -IMPACT) { kick(0.25); burst(r, 14, 6, WHITE, 0.2, 5, 0.8); tell(r, 'STUCK THE LANDING!', 1.2); } r.vx -= nx * vn; r.vs -= ns * vn; r.vyg = 0;
          if (water) { burst(r, vn < -8 ? 20 : 10, vn < -8 ? 7 : 4, CYAN, 0.24, vn < -8 ? 9 : 5, 0.8); r.vx *= 0.8; r.vs *= 0.8; if (vn < -IMPACT) { bloop(0.7); kick(0.2); } }
          else if (r.inv <= 0 && vn < -IMPACT - (r.jump ? 16 : 0)) { splat(r, ice ? 'shatter' : 'fall'); return; }
          else { r.sq = Math.min(1, -vn / 11); if (vn < -6) { burst(r, 8, 4, r.color, 0.2, 4, 0.6); kick(0.12); if (!r.seat.bot) ctx.vibrate(r.seat, 40); } }
        }
        return;
      }
      grad(r.x, r.s); const k = 1 / (1 + gx * gx + gs * gs), sf = surf(r.x, r.s);
      let ax = -GRAV * gx * k, as = -GRAV * gs * k;
      // steering against the way you are drifting bites harder, so a turn starts the moment the stick moves
      ax += inp.x * STEER[r.form] * (inp.x * r.vx < 0 ? 1.5 : 0.8); as += Math.max(0, inp.y) * PUSH - (inp.y < 0 ? -inp.y * BRAKE * Math.sign(r.vs) : 0);
      if (sf === S.WATER && !ice) { const t = CO.dc(r.s), tl = Math.hypot(t, 1); ax += (t / tl) * CUR; as += (1 / tl) * CUR; ax += (c(r.s) - r.x) * 0.6; }
      r.vx += ax * dt; r.vs += as * dt;
      // carving: the stick also turns the way you are already flowing, so a turn keeps its speed
      { const sp0 = Math.hypot(r.vx, r.vs); if (sp0 > 2 && inp.x) { const a = inp.x * TURN[r.form] * (r.seat.bot && !r.force ? 0.3 : 1) * Math.min(1, sp0 / 8) * dt, ca = Math.cos(a), sa = Math.sin(a), vx = r.vx; r.vx = vx * ca + r.vs * sa; r.vs = r.vs * ca - vx * sa; } }
      const sp = Math.hypot(r.vx, r.vs);
      if (sp > 0.001) { const band = 1 - clamp((lead0 - r.s - 6) / 62, 0, 0.5) + (r.s >= lead0 ? clamp((r.s - second0 - 10) / 80, 0, 0.16) : 0), drag = (DRAG[sf][r.form] * sp + C2 * sp * sp / Math.cbrt(r.vol)) * band, ns = Math.max(0, sp - drag * dt), cap = Math.min(ns, VMAX) / sp; r.vx *= cap; r.vs *= cap; }
      const oy = r.y; r.x = clamp(r.x + r.vx * dt, -WALL - 9, WALL + 9); r.s += r.vs * dt;
      const gy = g(r.x, r.s);
      if (gy < oy + r.vyg * dt - 0.3) { r.air = true; r.vy = r.vyg; r.y = oy + r.vyg * dt; r.peak = r.y; r.jump = onRamp(r.x, r.s); if (r.jump && r.vs > 14) { r.vs = Math.min(VMAX, r.vs + 1); bloop(1.5); } }
      else { r.vyg = clamp((gy - oy) / dt, -30, 14); r.y = gy; }
    }
    // splat (a hard landing or the plow), shatter (ice hit hard): the racer bursts and comes back together where it lies
    function splat(r, why) {
      const ice = r.form === 1, sh = ice || why === 'shatter';
      r.st = 'splat'; r.t = sh ? 1.35 : 0.95; r.vx = r.vs = r.vy = 0; r.air = false; r.y = g(r.x, r.s);
      if (sh) { r.shatters++; burst(r, 24, 9, CYAN, 0.34, 8, 1.2); burst(r, 10, 6, r.color, 0.3, 7, 1); snd('lq-shatter', 'thud', 0.9, 0.9 + Math.random() * 0.2); tell(r, 'SHATTERED! Thawing…'); if (Math.random() < 0.7) say(pickOf(SAY.shatter(r.seat.name))); }
      else { r.splats++; burst(r, 34, 10, r.color, 0.36, 9, 1.2); snd('lq-splat', 'thud', 1, 0.8 + Math.random() * 0.3); tell(r, why === 'plow' ? 'PLOWED! Pulling yourself together…' : 'SPLAT! Pulling yourself together…'); if (Math.random() < 0.7) say(pickOf(why === 'plow' ? SAY.plow(r.seat.name) : SAY.splat(r.seat.name))); }
      r.form = 0; r.frz = -0.8; ctx.vibrate(r.seat, 300); kick(why === 'plow' ? 0.9 : 0.55); stain(r, r.color, sh ? 1.8 : 3);
    }
    // where the sky puts down somebody it carried forward: just behind the last of the pack, never past it (or falling behind would pay)
    function liftS(r) { const m = leadS(); let rear = m; for (const o of R) if (o !== r && (o.st === 'race' || o.st === 'splat' || o.st === 'pipe') && o.s > m - LEASH * 0.8) rear = Math.min(rear, o.s); return Math.max(r.toS, Math.min(m - 14, rear - 3)); }
    function evaporate(r, why) {
      r.st = 'cloud'; r.t = ctx.test ? 1.2 : 2.6; r.evaps += why === 'heat' ? 1 : 0; r.fromX = r.x; r.fromS = r.s; r.fromY = r.y + 2;
      r.why = why; r.toS = r.s; r.toS = why === 'behind' ? liftS(r) : r.s + 10; r.toX = c(r.toS) + (Math.random() - 0.5) * 2; r.vx = r.vs = r.vy = 0; r.form = 0; r.air = false;
      if (why === 'behind') { r.lefts++; tell(r, 'Left behind! The sky gives you a lift (sip)'); if (Math.random() < 0.8) say(pickOf(SAY.left(r.seat.name))); }
      else { burst(r, 14, 2, STEAM, 0.28, 3, 1.2); tell(r, 'You EVAPORATED. Raining back down…'); say(pickOf(SAY.evap(r.seat.name))); ctx.vibrate(r.seat, 250); }
      ctx.tone({ type: 'sine', f0: 900, f1: 1500, dur: 0.4, vol: 0.05 });
    }
    function finishRacer(r) {
      finished++; r.place = finished; r.st = 'fin'; r.finT = 0; r.form = 0; r.fromX = r.x; r.fromS = r.s; r.fromY = r.y;
      const a = r.i / Math.max(1, n) * PI * 2 + 0.4, rad = 3.5 + (r.i % 3) * 2.9; r.toX = Math.cos(a) * rad; r.toS = BOWL + Math.sin(a) * rad;
      snd('lq-bell', 'ding', 0.8); tell(r, `${ORD(r.place)} into the bowl!`, 99); ctx.vibrate(r.seat, 200);
      confetti(finished === 1 ? 46 : 14);
      if (finished === 1) { firstT = raceT; kick(0.35); lastT = LAST; ctx.banner(`${r.seat.name} WINS`, 'LAST DROP: everyone else, hurry', ctx.test ? 1 : 2.6); snd('lq-fin', 'ding', 0.9); for (const o of R) if (o !== r && o.st !== 'fin') tell(o, `LAST DROP! ${LAST} seconds to the bowl`, 3); }
      else if (finished === 2 && raceT - firstT < 0.7) { ctx.banner('PHOTO FINISH!', `${r.seat.name} by a drop`, ctx.test ? 0.6 : 1.6); snd('lq-bell', 'ding', 0.9, 1.3); }
      else say(pickOf(SAY.fin(r.seat.name)));
    }
    const GOLD = new THREE.Color(0xffc83a), CONF = [PINK, GOLD, CYAN, WHITE];
    function confetti(nc) { for (let k = 0; k < nc; k++) { const a = Math.random() * PI * 2, sp = 2 + Math.random() * 5; spawnP(Math.cos(a) * 2, PUNCH + 1, -BOWL + Math.sin(a) * 2, Math.cos(a) * sp, 9 + Math.random() * 7, Math.sin(a) * sp, 1.6 + Math.random(), 0.12 + Math.random() * 0.1, CONF[k % 4], 0.45); } }
    const leadS = () => { let m = -1e9; for (const r of R) if (r.st !== 'fin' && r.st !== 'out') m = Math.max(m, r.st === 'cloud' ? r.toS : r.s); return m; };

    // ---------- a bot: picks a line (the creek, a ridge, or the best of both), freezes on the fast bits, hops dams ----------
    const nextCliff = s => CO.cliffs.find(cl => cl.s > s - 1);
    function bot(r, dt) {
      const b = r.bot; b.t -= dt; b.hop = false; b.hopT -= dt;
      if (b.t > 0) return b;
      b.t = 0.1; const sp = Math.hypot(r.vx, r.vs), look = r.s + 9 + sp * 0.45, sc = CO.secAt(look).id, cl = nextCliff(r.s);
      // the ice lanes are fast, the creek is safe: a bot takes the ones its nerve says, and most of them remember that a cliff wants water
      if (sc !== b.sec) { b.sec = sc; b.brave = Math.random() < (b.style === 'creek' ? 0.25 : b.style === 'mix' ? 0.6 : 0.85); b.sharp = Math.random() < 0.8; }
      const lane = b.brave && CO.lanes.find(l => look > l.s0 && look < l.s1 && (l.x(look) > 0) === (sc === 'snow' ? b.off > 0 : true)), funnel = cl && !cl.lane && cl.d >= 6 && cl.s - r.s < 26 + sp * 1.7 && b.sharp;
      let tx = c(look), icy = false;
      if (lane) { tx = lane.x(look); icy = true; } else if (sc === 'ski' && b.brave) { tx = SKIX + b.off * 0.2; icy = true; } else if (sc === 'hot' && b.brave) { tx = c(look) + Math.sign(b.off) * (GW + 9); icy = true; }
      if (b.style !== 'creek' && r.s > CO.road.s0 - 70 && r.s < CO.road.mid && grates.length) { let best = grates[0]; for (const gt of grates) if (Math.abs(gt.x - r.x) < Math.abs(best.x - r.x)) best = gt; tx = best.x; icy = false; }
      else if (funnel) { tx = c(look); icy = false; }
      let block = false; for (const o of near(r.s, 14)) if (o.s > r.s && o.s < look + 4 && Math.abs(o.x - tx) < o.r + 1.5) { tx = o.x + (tx >= o.x ? 1 : -1) * (o.r + 1.9); if (o.s - r.s < 12) block = true; }
      b.x = clamp((tx - r.x) * 0.22 - r.vx * 0.12, -1, 1); b.y = 0.65;
      const sf = surf(r.x, r.s);
      b.frz = icy && !block && r.s > 24 && (sf === S.ICE || sf === S.HOT || (sf === S.SNOW && Math.abs(tx - r.x) < 7) || (r.form === 1 && sf === S.ROCK && Math.abs(tx - r.x) < 7));
      const dam = CO.dams.find(d => d.s - r.s > 0.4 && d.s - r.s < 2.6 + sp * 0.25);
      if (dam && Math.abs(r.x - c(dam.s)) < GW + 1 && b.hopT <= 0) { b.hop = true; b.hopT = 1; }
      if (!b.hop && b.hopT <= 0 && Math.random() < 0.01) { b.hop = true; b.hopT = 1.5; }
      return b;
    }

    // ---------- the obstacles, the goats, the plow, the drains: what happens where a racer is ----------
    function hazards(r, dt) {
      const rad = radius(r) * 0.8, ice = r.form === 1; // (what a blob knocks into is a little smaller than what you see: a near miss is a miss)
      const above = r.y - g(r.x, r.s);
      // wedged between two trees or in a hollow: a second of that and it oozes through
      r.ooze -= dt; if (!r.air && r.vx * r.vx + r.vs * r.vs < 3) { if ((r.slow += dt) > 1) { r.slow = 0; r.ooze = 0.7; r.vs = 9; r.sq = 0.6; bloop(0.8); } } else r.slow = Math.max(0, r.slow - dt);
      for (const o of near(r.s)) {
        if (above > o.h || r.ooze > 0) continue;
        const dx = r.x - o.x, ds = r.s - o.s, d = Math.hypot(dx, ds), min = o.r + rad * 0.85;
        if (d >= min || d < 1e-4) continue;
        const nx = dx / d, ns = ds / d, vn = r.vx * nx + r.vs * ns; r.x = o.x + nx * min; r.s = o.s + ns * min;
        if (vn < 0) {
          if (ice && -vn > SHATTER && r.inv <= 0) { splat(r, 'shatter'); return; }
          const e = ice ? 0.55 : 0.05; r.vx -= (1 + e) * vn * nx; r.vs -= (1 + e) * vn * ns; if (-vn > 5) { snd('lq-bump', 'thud', 0.4, 1.2); r.sq = 0.6; }
          if (ds < 0 && Math.abs(r.vx) < 5) r.vx += (dx < 0 ? -1 : 1) * 40 * dt; // (square on it: it flows round, nobody stands behind a tree)
        }
      }
      // beaver dams: a wall across the creek, low enough to HOP
      for (const d of CO.dams) {
        if (Math.abs(r.s - d.s) > rad + 1 || Math.abs(r.x - c(d.s)) > GW + 0.6 || above > 0.75) continue;
        if (r.vs > 0 && r.s < d.s + 0.4) {
          // held against it for a second, liquid finds a way through (and an ice cube breaks one)
          if (T - r.damLast > 1.5) r.damAt = T; r.damLast = T; if (T - r.damAt > 1) { r.s = d.s + rad + 1.1; r.vs = 7; r.damLast = -9; burst(r, 14, 4, CYAN, 0.2, 5, 0.8); bloop(0.8); tell(r, r.form ? 'You broke through the dam' : 'You leaked through the dam', 1.4); continue; }
          r.s = d.s - rad - 0.05; if (r.vs > 6) { snd('lq-bump', 'thud', 0.6, 0.8); burst(r, 8, 3, CYAN, 0.14, 4, 0.6); if (!r.bumpDam || T - r.bumpDam > 4) { r.bumpDam = T; tell(r, 'Beaver dam! HOP over it'); if (Math.random() < 0.5) say(pickOf(SAY.dam(r.seat.name))); } } r.vs = -r.vs * 0.15; }
      }
      const sf = surf(r.x, r.s);
      if (!r.air) {
        // water soaks up snow and creek water (gets bigger); hot rock boils it away
        if (!ice && sf === S.SNOW) r.vol = Math.min(1.5, r.vol + 0.05 * dt);
        if (!ice && sf === S.WATER) r.vol = Math.min(1.3, r.vol + 0.03 * dt);
        if (sf === S.HOT) { if (!ice) { r.vol -= 0.2 * dt; if (Math.random() < dt * 14) spawnP(r.x + (Math.random() - 0.5), r.y + 0.6, -r.s, r.vx * 0.3, 2 + Math.random() * 2, -r.vs * 0.3, 1, 0.22 + Math.random() * 0.2, STEAM, -0.15); if (r.msgT <= 0) tell(r, 'HOT ROCK! You are boiling. FREEZE!', 1); } else { if (Math.random() < dt * 16) spawnP(r.x + (Math.random() - 0.5) * 1.6, r.y + 0.3, -r.s + 0.8, (Math.random() - 0.5) * 3, 1.5, 2, 0.8, 0.28, STEAM, -0.1); if (r.msgT <= 0) tell(r, 'Skating on steam!', 0.8); } }
        if (r.vol < 0.32) { evaporate(r, 'heat'); return; }
        // goats drink water that comes close
        if (!ice) for (const gt of goats) if (gt.cd <= 0 && Math.hypot(gt.x - r.x, gt.s - r.s) < 2.6) { gt.cd = 7; gt.chew = 1.2; r.vol -= 0.32; r.goats++; burst(r, 10, 3, r.color, 0.14, 3, 0.6); ctx.tone({ type: 'sawtooth', f0: 520, f1: 300, dur: 0.35, vol: 0.06 }); tell(r, 'A GOAT DRANK YOU'); say(pickOf(SAY.goat(r.seat.name))); ctx.vibrate(r.seat, 200); if (r.vol < 0.32) { evaporate(r, 'heat'); return; } }
        // the storm drains: water goes down, ice rolls over
        for (const gt of grates) if (Math.hypot(gt.x - r.x, gt.s - r.s) < 2) {
          if (!ice) { r.st = 'pipe'; r.t = ctx.test ? 0.8 : 1.4; r.drains++; r.toX = gt.x; r.toS = CO.exitS + 1.6; r.toY = gt.ey + 1.4; snd('lq-drop', 'click', 0.9); ctx.tone({ type: 'sine', f0: 600, f1: 120, dur: 0.5, vol: 0.07 }); tell(r, 'DOWN THE DRAIN! Wheee…'); if (Math.random() < 0.8) say(pickOf(SAY.drain(r.seat.name))); return; }
          else if (r.msgT <= 0) tell(r, 'Too solid for the drain. MELT (let go)!', 1.2);
        }
      }
      // the plow
      if (Math.abs(r.s - plow.s) < 2.4 && Math.abs(r.x - plow.x) < 1.8 + rad && above < 3.4 && r.inv <= 0) {
        if (above > 0.8) { r.plowHops++; r.air = true; r.hopped = true; r.y = g(r.x, r.s) + 3.4; r.vy = 8; r.vs = Math.max(r.vs, 15) + 6; r.inv = 2; r.sq = 1; kick(0.3); snd('lq-bump', 'thud', 0.9, 0.7); burst(r, 12, 5, r.color, 0.2, 5, 0.7); tell(r, 'OFF THE PLOW! Big air', 1.6); ctx.vibrate(r.seat, 80); say(`${r.seat.name} jumped off the plow`); }
        else { splat(r, ice ? 'shatter' : 'plow'); r.vx = plow.dir * 6; }
      }
    }
    function bumps(dt) {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = R[i], b = R[j]; if (a.st !== 'race' || b.st !== 'race') continue;
        const dx = b.x - a.x, ds = b.s - a.s, dy = b.y - a.y, d = Math.hypot(dx, ds), min = radius(a) + radius(b);
        if (d >= min || Math.abs(dy) > min || d < 1e-4) continue;
        const nx = dx / d, ns = ds / d, ma = a.vol * (a.form ? 1.6 : 1), mb = b.vol * (b.form ? 1.6 : 1), push = (min - d) / (ma + mb);
        a.x -= nx * push * mb; a.s -= ns * push * mb; b.x += nx * push * ma; b.s += ns * push * ma;
        const rv = (b.vx - a.vx) * nx + (b.vs - a.vs) * ns;
        if (rv < 0) { const j2 = -(1.4) * rv / (1 / ma + 1 / mb); a.vx -= j2 / ma * nx; a.vs -= j2 / ma * ns; b.vx += j2 / mb * nx; b.vs += j2 / mb * ns; a.sq = b.sq = 0.7; }
        // water touching water: the bigger one takes a sip of the smaller one
        const key = j, last = a.bump.get(key) || -9;
        if (!a.form && !b.form && T - last > 0.8 && Math.abs(a.vol - b.vol) > 0.05) {
          a.bump.set(key, T); const [big, small] = a.vol > b.vol ? [a, b] : [b, a], take = Math.min(0.06, small.vol - 0.4);
          if (take > 0) { big.vol = Math.min(1.6, big.vol + take); small.vol -= take; bloop(1.3); if (Math.random() < 0.25) say(pickOf(SAY.absorb(big.seat.name, small.seat.name))); }
        } else if (T - last > 0.8 && -rv > 4) { a.bump.set(key, T); snd('lq-bump', 'thud', 0.5, 1.1); }
      }
    }

    // ---------- results ----------
    function endRace() {
      phase = 'over'; pt = ctx.test ? 1.6 : 6; lastT = -1;
      const done = R.filter(r => r.st === 'fin').sort((a, b) => a.place - b.place);
      for (const r of R) if (r.st !== 'fin') { r.st = 'out'; }
      const lastIn = done.length > 1 ? done[done.length - 1] : null;
      G.results = R.map(r => {
        const oops = Math.min(3, r.splats + r.shatters + r.evaps + r.lefts), made = r.st === 'fin';
        const take = Math.min(5, oops + (!made ? 2 : r === lastIn && n > 1 ? 1 : 0)), give = made && r.place === 1 ? 3 : made && r.place === 2 && n >= 4 ? 1 : 0;
        const bits = [r.splats && `${r.splats} splat${r.splats > 1 ? 's' : ''}`, r.shatters && `${r.shatters} shattered`, r.evaps && `${r.evaps} boiled off`, r.drains && 'took the drain', r.goats && 'goat food'].filter(Boolean);
        return { id: r.seat.uid, take, give, win: made && r.place === 1, note: (made ? `${ORD(r.place)} into the bowl` : 'Never made it down') + (bits.length ? ' · ' + bits.slice(0, 2).join(' · ') : '') };
      });
      G.headline = done.length ? `${done[0].seat.name} hit the punch bowl first` + (done.length < n ? ` · ${n - done.length} never made it` : '') : 'Nobody made it down. The mountain drank them all.';
      ctx.banner(done.length ? 'BOTTOMS UP' : 'DRIED UP', done.length ? `${done[0].seat.name} wins` : 'nobody made it', ctx.test ? 1 : 2.4);
      for (const e of [el.sec, el.board, el.tube, el.clock]) e.style.display = 'none'; // (the last picture is theirs)
      // everybody climbs back out of the punch, solid again
      const byPlace = [...R].sort((a, b) => (a.st === 'fin' ? a.place : 99 + a.i) - (b.st === 'fin' ? b.place : 99 + b.i)), mid = (n - 1) / 2;
      const rowOf = r => { const k = byPlace.indexOf(r); return Math.round(mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2)) ; };
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.75, 0.28, 10, 24)), keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, roughness: 0.4 }))); ring.rotation.x = -PI / 2; ring.visible = false; scene.add(ring);
      for (const r of R) { r.blob.visible = r.ice.visible = false; r.tag.visible = false; }
      chars.forEach(ch => { scene.remove(ch.root); ch.dispose(); }); chars.length = 0;
      R.forEach((r, i) => {
        // in a row across the near side of the bowl, waist deep in punch: the winner in the middle on a float, the ones who never made it at the ends, sulking
        const ch = ctx.makeChar(r.seat.spec, { shadows: false }), made = r.st === 'fin', slot = rowOf(r), x = (slot - (n - 1) / 2) * 1.85, s = BOWL + 5.5 - Math.abs(slot - (n - 1) / 2) * 0.5;
        ch.root.position.set(x, PUNCH - (made && r.place === 1 ? -0.5 : 0.7), -s); ch.st.move = !made ? 'sulk' : r.place === 1 ? 'cheer' : 'dance';
        if (made && r.place === 1) { ring.visible = true; ring.position.set(x, PUNCH + 0.12, -s); } r.tag.visible = true; r.tag.position.set(x, PUNCH + (made && r.place === 1 ? 3.7 : 2.6), -s);
        ch.root.scale.setScalar(1.25); ch.root.rotation.y = PI; scene.add(ch.root); chars.push(ch);
      });
      for (const r of R) ctx.screen(r.seat, { kind: 'wait', title: r.st === 'fin' ? `${ORD(r.place)} into the bowl` : 'You dried up', body: r.st === 'fin' && r.place === 1 ? 'First in. Hand out sips.' : 'Bottoms up.' });
    }

    // ================= every frame =================
    const QI = new THREE.Quaternion(), QG = new THREE.Quaternion(), SNOWY = { summit: 1, snow: 1, ski: 1, drop: 1 };
    const damp = (v, to, vel, time, dt) => { const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = v - to, t = (vel + w * d) * dt; dampV = (vel - w * t) * e; return to + (d + t) * e; }; let dampV = 0; // a spring that never overshoots
    const E = new THREE.Euler(), M2 = new THREE.Matrix4(), Q2 = new THREE.Quaternion();
    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      look.uT.value = T;
      // ----- phases -----
      if (phase === 'intro') {
        const it = (ctx.test ? 1.2 : INTRO) - pt, melt = ctx.test ? 0.3 : 2.1, mdur = ctx.test ? 0.5 : 1.2;
        chars.forEach((ch, i) => { const k = clamp((it - melt - i * 0.06) / mdur, 0, 1); ch.root.scale.set(1 + k * 0.7, Math.max(0.02, 1 - k), 1 + k * 0.7); ch.st.move = k > 0 ? 'panic' : 'drink'; ch.update(T, dt); R[i].grow = Math.max(0.001, (k - 0.4) / 0.6); });
        if (!said.melt && it > melt) { said.melt = 1; ctx.banner('YOU ARE THE PUNCH NOW', '', ctx.test ? 0.6 : 1.8); bloop(0.6); for (const r of R) burst(r, 8, 2.5, r.color, 0.14, 3, 0.7); }
        if (pt <= 0) { phase = 'count'; pt = ctx.test ? 0.5 : 1.95; chars.forEach(ch => { scene.remove(ch.root); ch.dispose(); }); chars.length = 0; for (const r of R) { r.tag.visible = true; ctx.status(r.seat, { msg: 'Get ready to flow' }); } }
      } else if (phase === 'count') {
        const k = Math.ceil(pt / 0.65); if (!ctx.test && k !== said.count && k > 0) { said.count = k; ctx.banner(String(k), '', 0.55); ctx.tone({ type: 'square', f0: 440, f1: 440, dur: 0.12, vol: 0.06 }); }
        if (pt <= 0) { phase = 'race'; ctx.banner('FLOW!', 'any route down', ctx.test ? 0.5 : 1.2); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.25, vol: 0.07 }); say(pickOf(SAY.start)); for (const r of R) { r.vs = 7; tell(r, 'Creek in the middle, ice lanes at the sides', 2.4); } }
      } else if (phase === 'race') {
        raceT += dt;
        if (lastT >= 0) { lastT -= dt; if (lastT <= 0) endRace(); }
        if (phase === 'race' && (raceT >= RACE_MAX || R.every(r => r.st === 'fin'))) endRace();
      } else if (phase === 'over' && pt <= 0) G.done = true;
      const racing = phase === 'race';

      // ----- input -----
      for (const r of R) {
        if (r.force) { r.in.x = r.force.x || 0; r.in.y = r.force.y || 0; r.in.frz = !!r.force.frz; r.in.hop = !!r.force.hop; r.force.hop = false; }
        else if (racing && r.seat.bot) { const b = bot(r, dt); r.in.x = b.x; r.in.y = b.y; r.in.frz = b.frz; r.in.hop = b.hop; }
        else { const k = ctx.ctl(r.seat); r.in.x = k.x; r.in.y = k.y; r.in.frz = k.down(0); r.in.hop = k.pressed(1); }
        // the body answers the stick on the very next frame: it leans, and a fresh push UP is a small surge you can see
        const ka = Math.min(1, dt * 22); r.lx += (r.in.x * 0.55 - r.lx) * ka; r.lz += (clamp(r.in.y, -1, 1) * 0.5 - r.lz) * ka; r.surgeCd -= dt;
        if (racing && r.st === 'race' && !r.air && r.in.y > 0.5 && r.push < 0.35 && r.surgeCd <= 0) { r.surgeCd = 1.1; r.vs += r.form ? SURGE * 0.5 : SURGE; r.sq = Math.max(r.sq, 0.55); for (let k = 0; k < 5; k++) spawnP(r.x + (Math.random() - 0.5) * 1.4, r.y + 0.4, -r.s + 1, (Math.random() - 0.5) * 4, 3 + Math.random() * 2, 2 + Math.random() * 3, 0.5, 0.24, r.color); }
        r.push = r.in.y;
        r.hopCd -= dt; r.inv -= dt; r.msgT -= dt; r.sq = Math.max(0, r.sq - dt * 3);
        if (!racing || r.st !== 'race') continue;
        // FREEZE: hold to be ice (it takes a moment to set), let go to melt at once
        if (r.in.frz && r.frz >= 0) { r.frz += dt; if (r.frz > 0.15 && r.form === 0) { r.form = 1; snd('lq-ice', 'click', 0.6, 1.3); burst(r, 6, 2, WHITE, 0.1, 2, 0.5); } }
        else { if (r.frz < 0) r.frz = Math.min(0, r.frz + dt); else r.frz = 0; if (r.form === 1) { r.form = 0; bloop(0.9); } }
        // (a press a moment too early waits for the ground, and one a moment after the edge still counts)
        if (r.in.hop) r.hopB = 0.2; else r.hopB -= dt; r.airT = r.air ? r.airT + dt : 0; if (!r.air) r.hopped = false;
        if (r.hopB > 0 && (!r.air || (r.airT < 0.13 && !r.hopped)) && r.hopCd <= 0) { r.jump = !r.air ? onRamp(r.x, r.s) : r.jump; r.air = r.hopped = true; r.hopB = 0; r.vy = Math.max(0, r.vyg) + HOP; r.peak = r.y; r.hopCd = 0.72; r.sq = 0.5; bloop(1.1); }
      }

      // ----- physics, in small steps -----
      if (racing) {
        lead0 = second0 = -1e9; for (const r of R) if (r.st === 'race') { if (r.s > lead0) { second0 = lead0; lead0 = r.s; } else if (r.s > second0) second0 = r.s; } if (second0 < -1e8) second0 = lead0;
        const steps = Math.ceil(dt / (1 / 60)), h1 = dt / steps;
        for (let k = 0; k < steps; k++) { for (const r of R) if (r.st === 'race') { stepRacer(r, h1); if (r.st === 'race') hazards(r, h1); } bumps(h1); }
        for (const gt of goats) { gt.cd -= dt; gt.chew = Math.max(0, gt.chew - dt); }
        plow.x += plow.dir * plow.v * dt; if (Math.abs(plow.x) > WALL - 4) { plow.dir = -Math.sign(plow.x); plow.x = clamp(plow.x, -WALL + 4, WALL - 4); }
        // it leans on the horn for whoever is about to be under it
        plow.honk -= dt; for (const r of R) if (r.st === 'race' && plow.s - r.s > 6 && plow.s - r.s < 34 && r.plowed !== 1 && Math.abs(plow.x + plow.dir * plow.v * (plow.s - r.s) / Math.max(8, r.vs) - r.x) < 7) { r.plowed = 1; tell(r, 'PLOW! Dodge it, or HOP onto it', 1.8); ctx.vibrate(r.seat, 120); if (plow.honk <= 0) { plow.honk = 1.2; for (const f of [311, 370]) ctx.tone({ type: 'sawtooth', f0: f, f1: f, dur: 0.5, vol: 0.05 }); } }
        // the racers who are not racing for a moment
        for (const r of R) {
          if (r.st === 'splat' && (r.t -= dt) <= 0) { r.st = 'race'; r.vs = 8; r.inv = 0.6; r.vol = Math.max(r.vol, 0.6); tell(r, 'Back together. GO!', 1.2); }
          else if (r.st === 'cloud') { r.t -= dt; if (r.why === 'behind') { r.toS = liftS(r); r.toX = c(r.toS); } if (Math.random() < dt * 18 && r.t < 1) spawnP(r.x + (Math.random() - 0.5) * 2, r.y + 2.2, -r.s, 0, -8, 0, 0.5, 0.08, CYAN); if (r.t <= 0) { r.st = 'race'; r.x = r.toX; r.s = r.toS; r.y = g(r.x, r.s) + 3; r.air = true; r.vy = -2; r.vs = Math.max(6, packV * 0.9); r.vx = 0; /* (back in at the pack's own pace, or the same cloud comes again) */ r.vol = Math.max(r.vol, 0.75); r.inv = 0.8; r.grace = 6; r.peak = r.y; tell(r, 'Rained back down. GO!', 1.2); } }
          else if (r.st === 'pipe' && (r.t -= dt) <= 0) { r.st = 'race'; r.x = r.toX; r.s = r.toS; r.y = r.toY; r.air = true; r.vy = 3; r.vs = 15; r.vx = 0; r.peak = r.y; r.inv = 0.8; burst(r, 16, 5, CYAN, 0.16, 4, 0.8); kick(0.25); snd('lq-splat', 'thud', 0.6, 1.4); tell(r, 'SHOT OUT OF THE PIPE!', 1.2); }
          if (r.st === 'race' && r.s >= FIN) finishRacer(r);
        }
        // anyone far behind whoever is in front gets carried forward by a cloud (a sip), so the camera can keep everyone
        const ls = leadS();
        if (ls > 120 && LEASH > 0) for (const r of R) { r.grace = (r.grace || 0) - dt; if (r.st === 'race' && r.grace <= 0 && ls - r.s > LEASH) evaporate(r, 'behind'); }
        // who leads, and the section the leader is in
        let li = -1, best = -1e9; for (const r of R) if (r.st !== 'out') { const v = r.st === 'fin' ? 1e9 - r.place : r.s; if (v > best) { best = v; li = r.i; } }
        if (li !== leadI && li >= 0 && raceT > 4 && R[li].st !== 'fin') { if (leadI >= 0) { ctx.tone({ type: 'triangle', f0: 1320, f1: 1760, dur: 0.12, vol: 0.04 }); crownPop = 1; if (Math.random() < 0.6) say(pickOf(SAY.lead(R[li].seat.name))); } } leadI = li;
        // heads-up on the phone before the big things: a cliff off the creek, the road's drains, hot rocks
        for (const r of R) if (r.st === 'race') {
          const w = r.warned || (r.warned = {});
          const cl = nextCliff(r.s); if (cl && cl.d >= 6 && !w['c' + cl.s] && cl.s - r.s < 38 && cl.s - r.s > 6) { w['c' + cl.s] = 1; if (Math.abs(r.x - c(cl.s)) > GW && !(cl.lane && CO.chute(r.x, r.s) > 0)) { tell(r, cl.d > 15 ? 'BIG DROP! Only the creek (waterfall) is safe 💧' : 'CLIFF AHEAD! Get in the creek 💧 or SPLAT', 2.4); ctx.vibrate(r.seat, 80); } }
          if (!w.road && CO.road.s0 - r.s < 45 && CO.road.s0 > r.s) { w.road = 1; tell(r, 'ROAD: drains swallow water and shoot it way down 🕳️', 2.4); }
          if (!w.hot && hotSec.s0 - r.s < 40 && hotSec.s0 > r.s) { w.hot = 1; tell(r, 'HOT ROCKS: ice 🧊 skates on them, water boils', 2.4); ctx.vibrate(r.seat, 80); }
        }
        const sc = CO.secAt(clamp(ls, 0, FIN - 1)); if (ls > -1e8 && sc.id !== secShown) { secShown = sc.id; el.secB.textContent = sc.name; el.secI.textContent = sc.tip; el.sec.classList.remove('pop'); void el.sec.offsetWidth; el.sec.classList.add('pop'); if (sc.id === 'drop') say(SAY.drop[0]); }
      }
      // ----- finished racers fly into the bowl and float -----
      for (const r of R) if (r.st === 'fin') {
        r.finT += dt; const k = Math.min(1, r.finT / 1.1);
        if (k < 1) { r.x = r.fromX + (r.toX - r.fromX) * k; r.s = r.fromS + (r.toS - r.fromS) * k; r.y = r.fromY + (PUNCH - r.fromY) * k + Math.sin(k * PI) * 9; }
        else { if (!r.landed) { r.landed = 1; burst(r, 34, 6, PINK, 0.34, 13, 1.4); burst(r, 14, 9, PINK, 0.26, 5, 1); stain2(r); kick(0.4); bloop(0.8); } r.x = r.toX + Math.sin(T * 0.6 + r.i) * 0.6; r.s = r.toS + Math.cos(T * 0.5 + r.i) * 0.6; r.y = PUNCH + 0.1 + Math.sin(T * 2 + r.i) * 0.1; }
      }

      // ----- drawing the racers -----
      let ei = 0, ci = 0, bi = 0;
      for (const r of R) {
        const vis = (r.st === 'race' || r.st === 'fin') && phase !== 'over', dcx = r.x - camera.position.x, dcs = -r.s - camera.position.z; r.big += (clamp(Math.sqrt(dcx * dcx + dcs * dcs) / 25, 1, 1.7) - r.big) * Math.min(1, dt * 3);
        const rad = radius(r) * r.grow * (racing ? r.big : 1); // (drawn bigger the farther it is from the camera, so the leader is as easy to find as the last)
        r.blob.visible = vis && r.form === 0; r.ice.visible = vis && r.form === 1;
        r.tag.visible = phase === 'over' || (phase !== 'intro' && r.st !== 'pipe');
        const sp = Math.sqrt(r.vx * r.vx + r.vs * r.vs), stretch = Math.min(0.42, sp / 62), flow = racing && r.st === 'race';
        r.blob.material.userData.t.value = T + r.i; r.blob.material.userData.k.value = 0.045 + Math.min(0.07, sp / 330) + r.sq * 0.1;
        if (vis) {
          const yaw = sp > 0.5 ? Math.atan2(r.vx, -r.vs) : PI, float = r.st === 'fin' || r.air;
          if (float) QG.identity(); else { grad(r.x, r.s); QG.setFromUnitVectors(UP, V.set(-gx, 1, gs).normalize()); } // it lies on the slope
          Q.setFromAxisAngle(UP, yaw).premultiply(QG);
          const tall = 0.86 - r.sq * 0.34 + (r.air ? 0.16 : 0), long = 1 + stretch + (r.air ? 0.1 : 0), y = r.y + rad * tall * 0.8;
          r.blob.position.set(r.x, y, -r.s); r.blob.quaternion.copy(Q); r.blob.scale.set(rad * (1 - stretch * 0.3 + r.sq * 0.3), rad * tall, rad * long);
          { const cs = Math.cos(yaw), sn = Math.sin(yaw), lx = r.lx, lz = -r.lz; r.blob.material.userData.l.value.set(lx * cs - lz * sn, 0, (lx * sn + lz * cs) / long); }
          if (r.form === 1) { // a cube slides flat, and tumbles only in the air
            r.rot = r.air ? r.rot - dt * 5 : r.rot * Math.exp(-dt * 9); E.set(r.rot, r.lx * -0.5 + Math.sin(T * 5 + r.i) * 0.05, r.lx * -0.35); r.ice.quaternion.setFromEuler(E).premultiply(QG); r.ice.position.set(r.x, r.y + rad * 0.76, -r.s); r.ice.scale.setScalar(rad); }
          // a face that looks back up the hill at the ones behind (and at the sofa): eyes that roll with the stick, a mouth that opens at speed
          const ez = -r.s + rad * (r.form ? 0.74 : 0.66 * long), ey = r.y + rad * (r.form ? 1.05 : tall * 1.2), ws = rad * 0.31, ox = r.x + r.lx * rad * (r.form ? 0.1 : 0.55), oz = ez - r.lz * rad * (r.form ? 0 : 0.5), tuck = r.form && r.air ? 0 : 1;
          for (const side of [-1, 1]) {
            V.set(ox + side * rad * 0.35, ey, oz); M4.compose(V, QI, SC.setScalar(ws * tuck)); eyeW.setMatrixAt(ei, M4);
            const jx = (r.lx * 0.7 + Math.sin(T * 9 + r.i * 3 + side) * 0.06) * ws, jy = (r.lz * 0.55 - 0.1 + Math.cos(T * 7 + r.i) * 0.05) * ws; V.set(ox + side * rad * 0.35 + jx, ey + jy, oz + ws * 0.72); M4.compose(V, QI, SC.setScalar(ws * 0.52 * tuck)); eyeP.setMatrixAt(ei, M4); ei++;
          }
          r.open += ((r.air || sp > 21 ? 1 : r.sq > 0.4 ? 0.7 : 0) - r.open) * Math.min(1, dt * 10);
          V.set(ox - r.lx * rad * 0.2, ey - rad * 0.44, -r.s + rad * (r.form ? 0.76 : 0.9 * long) - r.lz * rad * 0.25); M4.compose(V, QI, SC.set(rad * (0.17 - r.open * 0.03), rad * (0.045 + r.open * 0.13), rad * 0.07 * tuck)); mouth.setMatrixAt(bi, M4);
          V.set(r.x, r.y + 0.05, -r.s); const w = r.form || float ? 0.001 : rad * (1.22 + r.sq * 0.5 + Math.sin(T * 6 + r.i) * 0.04); M4.compose(V, Q, SC.set(w, 1, w * (1 + stretch * 0.8))); skirt.setMatrixAt(bi, M4); skirt.setColorAt(bi, r.color); bi++;
          r.tag.position.set(r.x, r.y + rad * (r.form ? 1.9 : 2.1) + 0.9, -r.s);
          const wet = flow && !r.air && surf(r.x, r.s) === S.WATER;
          if (flow) trails.add(r.i, r.x, r.s, rad * (r.form ? 0.42 : 0.62), r.air ? 0 : r.form ? 0.4 : wet ? 0.5 : 0.85);
          if (wet && !r.wet && sp > 6) burst(r, 9, 4, CYAN, 0.22, 5, 0.7); r.wet = wet;
          // speed spray: ice throws snow powder, water throws a rooster tail in the creek
          if (flow && !r.air && sp > 9 && (r.spr = (r.spr || 0) - dt) <= 0) { r.spr = 0.045; const side = Math.random() < 0.5 ? -1 : 1, turn = Math.abs(r.in.x) > 0.4 ? -Math.sign(r.in.x) : side; spawnP(r.x + turn * rad * 0.8, r.y + 0.2, -r.s + rad * 0.7, turn * (2 + Math.random() * 3) + r.vx * 0.3, 2.5 + Math.random() * 3, -r.vs * 0.35, 0.6, 0.16 + Math.random() * 0.14, wet ? CYAN : r.form || SNOWY[CO.secAt(r.s).id] ? WHITE : r.color, 0.9); }
        } else if (r.st === 'cloud') {
          const k = 1 - clamp(r.t / (ctx.test ? 1.2 : 2.6), 0, 1); r.x = r.fromX + (r.toX - r.fromX) * k; r.s = r.fromS + (r.toS - r.fromS) * k; r.y = Math.max(r.fromY, g(r.x, r.s) + 5) + Math.sin(k * PI) * 2;
          const cs = clamp((camera.position.z + r.s - 6) / 16, 0.25, 1); // (small while it is right in front of the lens)
          for (let p = 0; p < 4; p++) { V.set(r.x + (p - 1.5) * cs, r.y + (p % 2) * 0.5, -r.s + Math.sin(p * 2.1) * 0.5); M4.compose(V, QI, SC.setScalar((1 + (p % 2) * 0.4) * cs)); cloudM.setMatrixAt(ci++, M4); }
          r.tag.position.set(r.x, r.y + 2.4, -r.s);
        } else if (r.st === 'splat') { r.tag.position.set(r.x, r.y + 1.5, -r.s); }
      }
      { let wi = 0; for (const w of waves) { if ((w.t += dt) > 1.6) continue; const k = 0.8 + w.t * 5; V.set(w.x, PUNCH + 0.06, -w.s); M4.compose(V, QI, SC.set(k, 1.6 - w.t, k)); waveM.setMatrixAt(wi++, M4); } waveM.count = wi; waveM.instanceMatrix.needsUpdate = true; }
      trails.draw(); trails.show(phase !== 'over'); mouth.count = skirt.count = bi; mouth.instanceMatrix.needsUpdate = skirt.instanceMatrix.needsUpdate = true; if (skirt.instanceColor) skirt.instanceColor.needsUpdate = true;
      { let si = 0; for (const st of stains) { if (!st || (st.t += dt) > st.life) continue; const k = st.t < 0.25 ? st.t / 0.25 : 1 - Math.max(0, (st.t - st.life * 0.6) / (st.life * 0.4)); V.set(st.x, g(st.x, st.s) + 0.04, -st.s); Q2.setFromAxisAngle(UP, st.rot); M4.compose(V, Q2, SC.set(st.size * k * 1.4, 1, st.size * k)); stainM.setMatrixAt(si, M4); stainM.setColorAt(si, st.color); si++; } stainM.count = si; stainM.instanceMatrix.needsUpdate = true; if (stainM.instanceColor) stainM.instanceColor.needsUpdate = true; }
      { const ld = R[leadI]; crownPop = Math.max(0, crownPop - dt * 2.5); crown.visible = racing && !!ld && ld.st === 'race'; if (crown.visible) { const rad = radius(ld) * ld.big; crown.position.set(ld.x, ld.y + rad * (ld.form ? 1.7 : 1.75) + 0.35 + Math.sin(T * 4) * 0.08, -ld.s); crown.rotation.set(Math.sin(T * 3) * 0.12, T * 1.6, 0); crown.scale.setScalar((1 + rad * 0.4) * (1 + crownPop * 0.8)); } }
      eyeW.count = eyeP.count = ei; eyeW.instanceMatrix.needsUpdate = eyeP.instanceMatrix.needsUpdate = true; cloudM.count = ci; cloudM.instanceMatrix.needsUpdate = true;
      // goats: chew when they drink; the plow
      { const on = phase === 'over' || camS > FIN - 330; coatM.visible = folkM.visible = on; if (on) cheer(); }
      goats.forEach((gt, i) => { V.set(gt.x, h(gt.x, gt.s), -gt.s); E.set(gt.chew > 0 ? Math.sin(T * 30) * 0.08 : 0, gt.ry + Math.sin(T * 0.4 + i) * 0.3, 0); Q2.setFromEuler(E); goatM.setMatrixAt(i, M2.compose(V, Q2, SC.setScalar(1.2))); }); goatM.instanceMatrix.needsUpdate = true;
      plowM.position.set(plow.x, h(plow.x, plow.s), -plow.s); plowM.rotation.y = plow.dir > 0 ? -PI / 2 : PI / 2;
      for (const gt of grates) gt.ring.scale.setScalar(1 + Math.sin(T * 4) * 0.08);

      // ----- particles -----
      for (let i = 0; i < pc; i++) {
        pp.life[i] -= dt;
        if (pp.life[i] <= 0) { const j = --pc; for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'life', 'max', 'size', 'grav']) pp[key][i] = pp[key][j]; pp.col[i] = pp.col[j]; partM.setColorAt(i, pp.col[i]); i--; continue; }
        pp.vy[i] -= 20 * pp.grav[i] * dt; pp.x[i] += pp.vx[i] * dt; pp.y[i] += pp.vy[i] * dt; pp.z[i] += pp.vz[i] * dt;
        const fy = g(pp.x[i], -pp.z[i]); if (pp.grav[i] > 0 && pp.y[i] < fy) { pp.y[i] = fy; pp.vx[i] *= 0.5; pp.vz[i] *= 0.5; pp.vy[i] = 0; }
        const k = pp.life[i] / pp.max[i], sz = pp.size[i] * (pp.grav[i] < 0 ? 1 + (1 - k) * 2 : Math.min(1, k * 2.5)), flat = pp.grav[i] === 0 ? 0.25 : 1;
        V.set(pp.x[i], pp.y[i], pp.z[i]); M4.compose(V, Q.identity(), SC.set(sz, sz * flat, sz)); partM.setMatrixAt(i, M4);
      }
      partM.count = pc; partM.instanceMatrix.needsUpdate = true; if (partM.instanceColor) partM.instanceColor.needsUpdate = true;

      // ----- camera: low behind the last of the pack, looking down the line -----
      let nearD = 0; const tanH = Math.tan(camera.fov * PI / 360) * camera.aspect;
      if (phase === 'intro') {
        // the deck of the lodge from the front, then a cut to the mountain they are about to go down
        const it = (ctx.test ? 1.2 : INTRO) - pt, t1 = ctx.test ? 0.8 : 3.6;
        if (it < t1) { const k = it / t1, y = h(0, 6); camera.position.set(Math.sin(k * 1.2 - 0.6) * 4, y + 3.0 - k * 0.5, -17.5 + k * 1.6); camera.lookAt(V.set(0, y + 2.5, -5)); }
        else { const k = clamp((it - t1) / (ctx.test ? 0.4 : 1.6), 0, 1), kk = k * k * (3 - 2 * k), y = h(0, 6); camera.position.set(0, y + 13 - kk * 6, 3.8 + (1 - kk) * 2.6); camera.lookAt(V.set(0, h(0, 40) + 2, -40)); }
        camS = -4; camX = 0; camV = camXV = 0; camY = h(0, 6) + 7; camYV = 0; camUp = 0; aimX = 0; aimS = 44; aimY = h(0, 40) + 2;
      } else if (phase === 'over') {
        if (!said.overCam) { said.overCam = 1; camera.position.set(0, PUNCH + 4.2, -(BOWL + 17)); } camera.position.lerp(V.set(Math.sin(T * 0.4) * 1.2, PUNCH + 2.0, -(BOWL + 6.4 + Math.max(4.6, n * 1.06))), Math.min(1, dt * 1.6)); camera.lookAt(V2.set(0, PUNCH + 1.75, -(BOWL + 5)));
      } else {
        let lead = -1e9, last = 1e9, x0 = 1e9, x1 = -1e9, ns = 0, vsum = 0, vn = 0, want = 1e9;
        for (const r of R) {
          if (r.st === 'fin' || r.st === 'out' || r.st === 'cloud') continue;
          lead = Math.max(lead, r.s); last = Math.min(last, r.s); x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x); ns++;
          want = Math.min(want, r.s - Math.max(12, Math.abs(r.x - camX) / (0.84 * tanH))); // far enough back that everyone is inside the frame's sides
          if (r.st === 'race') { vsum += Math.sqrt(r.vx * r.vx + r.vs * r.vs); vn++; }
        }
        if (!ns) { lead = last = Math.min(FIN + 2, camS + 14); want = Math.min(FIN - 12, camS); x0 = x1 = 0; }
        want = Math.min(want, FIN - 12); const pace = vn ? vsum / vn : 0; packV += (pace - packV) * Math.min(1, dt * 2);
        camS = damp(camS, camS + clamp(want + packV * 0.3 - camS, -16, 16), camV, 0.34, dt); camV = dampV;
        camX = damp(camX, clamp((x0 + x1) / 2, -24, 24), camXV, 0.5, dt); camXV = dampV;
        // how high: over the ground under it, and high enough to see every racer over the lip of a cliff or a bank
        const D = Math.max(6, last - camS), up = 5 + D * 0.36; let gy = -1e9, lift = 0; for (let k = 0; k < 3; k++) gy = Math.max(gy, g(camX, camS + k * 3.5) + (k ? 2.4 - up : 0));
        const cy = gy + up; for (const r of R) if (r.st === 'race' || r.st === 'splat') for (let t = 0.3; t < 0.95; t += 0.13) { const y = g(camX + (r.x - camX) * t, camS + (r.s - camS) * t) + 0.5 - (cy + (r.y + 1 - cy) * t); if (y > 0) lift = Math.max(lift, y / (1 - t)); }
        lift = Math.min(lift, 15); camUp += (lift - camUp) * Math.min(1, dt * (lift > camUp ? 6 : 1.5));
        camY = damp(camY, cy + camUp, camYV, 0.3, dt); camYV = dampV; camera.position.set(camX, Math.max(camY, gy + 2), -camS);
        const as = (last + lead) / 2 - camS + 17, ka = Math.min(1, dt * 3.2); aimS += (as - aimS) * ka; aimX += ((x0 + x1) / 2 * 0.65 + c(clamp(lead + 16, 0, FIN)) * 0.35 - aimX) * ka; const s1 = camS + aimS; aimY += (g(aimX, s1) + 2.5 + clamp((camS - FIN + 40) / 30, 0, 1) * 3 - aimY) * Math.min(1, dt * 4.5);
        camera.lookAt(V.set(aimX, aimY, -s1)); nearD = D - 1.6;
        // speed you can feel: the lens widens as the pack flies, and big hits shake the picture
        fovT = 57 + clamp((pace - 10) / 14, 0, 1) * 11;
        if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake * 0.7; camera.position.y += (Math.random() - 0.5) * shake * 0.55; shake *= Math.exp(-dt * 6); } else shake = 0;
      }
      if (phase !== 'race') fovT = phase === 'over' ? 55 : 58; if (Math.abs(camera.fov - fovT) > 0.03) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 1.6); camera.updateProjectionMatrix(); }
      look.uF.value.set(nearD, tanH); look.far.position.copy(camera.position);
      // the sun follows in steps, so the edges of the shadows do not crawl
      { const back = phase === 'over' || (phase === 'intro' && camera.position.z < -8), fx = Math.round(camera.position.x / 4) * 4, fz = Math.round((camera.position.z + (back ? 12 : -26)) / 4) * 4, fy = h(clamp(fx, -30, 30), -fz); sun.target.position.set(fx, fy, fz); sun.position.set(fx - 46, fy + 62, fz + (back ? -36 : 34)); }

      // ----- the HUD (ten times a second is plenty) -----
      if ((boardT -= dt) <= 0) {
        boardT = 0.1;
        const order = [...R].sort((a, b) => (b.st === 'fin' ? 1e9 - b.place : b.st === 'out' ? -1e9 : b.st === 'cloud' ? b.toS : b.s) - (a.st === 'fin' ? 1e9 - a.place : a.st === 'out' ? -1e9 : a.st === 'cloud' ? a.toS : a.s));
        const rows = order.map((r, i) => { const ic = r.st === 'fin' ? '🥣' : r.st === 'cloud' ? '☁️' : r.st === 'pipe' ? '🕳️' : r.st === 'splat' ? '💦' : r.form ? '🧊' : '💧'; return `<div style="--pc:${ctx.color(r.seat)}"><b>${i + 1}</b><span>${r.seat.name.replace(/[<>&]/g, '')}</span><em style="--v:${clamp(r.vol, 0.3, 1.6).toFixed(2)}"></em><i>${ic}</i></div>`; }).join(''); if (rows !== shown) el.board.innerHTML = shown = rows;
        R.forEach(r => { const s = r.st === 'fin' ? FIN : r.st === 'cloud' ? r.toS : r.s; el.dots[r.i].style.top = (clamp(s / FIN, 0, 1) * 100).toFixed(1) + '%'; el.dots[r.i].className = r.st === 'fin' ? 'fin' : r.st === 'race' ? '' : 'down'; });
        el.clock.classList.toggle('on', lastT >= 0); if (lastT >= 0) el.clockB.textContent = Math.ceil(lastT);
        // what each phone says: your place and form, or the last thing that happened to you
        if (racing) order.forEach((r, i) => { const m = r.msgT > 0 ? r.msg : r.st === 'fin' ? `${ORD(r.place)} into the bowl!` : `${ORD(i + 1)} · ${r.form ? 'ICE 🧊' : 'WATER 💧'}${lastT >= 0 ? ` · ${Math.ceil(lastT)}s` : ''}`; if (m !== r.lastMsg) { r.lastMsg = m; ctx.status(r.seat, { msg: m }); } });
      }
    };
    G.onQuality = (lv, Lq) => { L = Lq; sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } for (const r of R) r.blob.castShadow = r.ice.castShadow = Lq.sh; for (const m of trees) m.castShadow = Lq.sh && m.userData.sh; };
    G.dispose = () => {
      chars.forEach(ch => ch.dispose());
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
      for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};
