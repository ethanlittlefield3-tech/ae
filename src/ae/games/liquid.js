// ---------- LIQUID: somebody spiked the punch, the boys turned into it, and the first puddle down the mountain wins ----------
// A chase camera from above and behind the pack, looking down one huge mountain (liquid-course.js). Every racer is a
// blob of liquid in their own colour with googly eyes. Gravity does the work: the stick steers, UP flows faster.
// Two forms: WATER grips and turns, rides the creek, fits down storm drains, soaks up snow (and gets bigger), but
// drags in snow and boils away on hot rock. Hold FREEZE and you are an ICE CUBE: fast on snow and ice, steers like a
// fridge, and a hard knock or a long fall shatters it. HOP is a little jump (beaver dams, rocks, jumps).
// Any route down counts: the creek winds but flows; the ridges are straight but end in cliffs (land on rock and you
// SPLAT, land in the creek and you are fine); the road has storm drains that spit you out far below; the ski run is
// ice with jumps. First into the punch bowl at the bottom wins, then LAST DROP counts down for everyone else.
// No physics engine: a racer is a point sliding on the height field, with its own simple rules.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { makeCourse, S, GW, WALL, SKIX, n2 } from './liquid-course.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const ORD = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
// slope pull, air gravity, quadratic drag, top speed, steering (water, ice, air), flow, hop, the hardest landing that is not a splat
const GRAV = 26, GAIR = 30, C2 = 0.011, VMAX = 34, STEER = [17, 4.5, 3], PUSH = 3.6, BRAKE = 7, CUR = 1.6, HOP = 8.5, IMPACT = 15, SHATTER = 12, BEHIND = 46, TURN = [1.3, 0.3];
// linear drag on each surface for [water, ice]: water soaks into snow, ice flies on it
const DRAG = [[1.0, 0.12], [0.35, 0.06], [0.42, 0.24], [0.42, 0.24], [0.5, 0.38], [0.28, 0.18], [0.55, 0.42], [0.42, 0.32], [0.3, 0.2]];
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
    const scene = new THREE.Scene(), SKY = 0x9ccff2; scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 70, 190);
    const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 260);
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x5a6470, 1.5); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.1); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 120 }); sun.shadow.bias = -0.0008; scene.add(sun, sun.target);
    if (rich) for (const [nm, f] of [['lq-splat', 'kenney-impact/impactSoft_heavy_002.ogg'], ['lq-shatter', 'kenney-impact/impactGlass_heavy_002.ogg'], ['lq-ice', 'kenney-impact/impactGlass_light_001.ogg'], ['lq-drop', 'kenney-interface/drop_002.ogg'], ['lq-bump', 'kenney-impact/impactSoft_medium_000.ogg'], ['lq-fin', 'kenney-jingles/jingles_PIZZI09.ogg'], ['lq-bell', 'kenney-impact/impactBell_heavy_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.8, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v, r);
    const bloop = (f = 1) => ctx.tone({ type: 'sine', f0: 260 * f, f1: 720 * f, dur: 0.12, vol: 0.06 });

    // ================= the mountain: one mesh every 100 units (so the ones out of view are not drawn) =================
    const COLS = []; for (let x = -78; x <= 78.01; x += 1.6) COLS.push(+x.toFixed(2));
    const SCOL = [0xf3f7fc, 0xcfeeff, 0x7c766f, 0xa8462a, 0x5d6b3a, 0x3a3c40, 0x74b04c, 0x2f6f86, 0x9a6a42];
    const groundMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    const cliffRows = CO.cliffs.flatMap(cl => [cl.s - 0.32, cl.s + 0.32]).concat(CO.kickers.flatMap(k => [k - 0.05, k + 0.4]));
    const col = new THREE.Color(), col2 = new THREE.Color();
    for (let s0 = -60; s0 < LEN + 40; s0 += 100) {
      const rows = []; for (let s = s0; s <= s0 + 100.01; s += 2) rows.push(s);
      for (const r of cliffRows) if (r > s0 && r < s0 + 100) rows.push(r); rows.sort((a, b) => a - b);
      const pos = [], cols = [], idx = [], W = COLS.length;
      for (const s of rows) for (const x of COLS) {
        const y = h(x, s), sf = surf(x, s), j = ((Math.sin(x * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1, ax = Math.abs(x);
        col.setHex(SCOL[sf === S.WATER ? 7 : sf]);
        if (ax > WALL + 1) { col.setHex(y > h(0, s) + 26 ? 0xf2f5fa : 0x6f6a64); }
        if (sf === S.HOT) col2.setHex(0xff7a2e), col.lerp(col2, 0.35 * n2(x * 3, s * 3));
        if (sf === S.SNOW) col2.setHex(0xb8d2ee), col.lerp(col2, Math.max(0, n2(x * 0.4, s * 0.35) - 0.35) * 0.85); // drifts: blue where the wind piled the snow, so the field has shape
        if (sf === S.ICE && CO.kickers.some(k => s > k - 6 && s < k + 0.4 && Math.abs(x - SKIX) < 5.5)) col.setHex(0xff8a3c);
        col.multiplyScalar(0.88 + j * 0.2); pos.push(x, y, -s); cols.push(col.r, col.g, col.b);
      }
      for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i, b = a + 1, d = a + W, e = d + 1; idx.push(a, b, d, b, e, d); }
      const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, groundMat); m.receiveShadow = true; scene.add(m);
    }
    // ----- the creek's water: a ribbon a little below the banks, with foam that runs downhill -----
    const foamTex = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#3cb7e4'; x.fillRect(0, 0, 64, 128); x.fillStyle = 'rgba(235,252,255,.55)'; for (let i = 0; i < 26; i++) { const px = Math.random() * 64, py = Math.random() * 128; x.fillRect(px, py, 2 + Math.random() * 8, 1 + Math.random() * 2); } const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return keep(t); })();
    const waterMat = keep(new THREE.MeshStandardMaterial({ map: foamTex, color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.82, emissive: 0x0b4a62, emissiveIntensity: 0.5 }));
    for (let s0 = 16; s0 < FIN; s0 += 100) {
      const pos = [], uv = [], idx = [], XS = [-0.86, -0.43, 0, 0.43, 0.86]; let r = 0;
      for (let s = s0; s <= Math.min(FIN, s0 + 100); s += 1.2, r++) { const cc = c(s), wy = CO.waterY(s) + 0.04, f = CO.gf(s); for (const k of XS) { pos.push(cc + k * GW * f, wy, -s); uv.push(k * 0.5 + 0.5, s / 7); } }
      for (let i = 0; i < r - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, b = a + 1, d = a + 5, e = d + 1; idx.push(a, b, d, b, e, d); }
      const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, waterMat); m.receiveShadow = true; scene.add(m);
    }

    // ================= things on the mountain. Each kind is one shape repeated (one draw call per 200 units) =================
    const obs = new Map(), BK = 10; // obstacles by 10-unit bucket of s: { x, s, r, h, k }
    const addObs = o => { const b = Math.floor(o.s / BK); if (!obs.has(b)) obs.set(b, []); obs.get(b).push(o); return o; };
    const near = (s, ahead = 0) => { const out = []; for (let b = Math.floor((s - 3) / BK); b <= Math.floor((s + 3 + ahead) / BK); b++) { const a = obs.get(b); if (a) out.push(...a); } return out; };
    const free = (x, s, r) => Math.abs(x) < WALL - 3 && !near(s).some(o => Math.hypot(o.x - x, o.s - s) < o.r + r) && Math.abs(x - c(s)) > GW + 1.5 + r;
    const shape = group => { const b = bake(group, [], { shadows: false }); const m = b.children.find(ch => ch.userData.baked); return keep(m.geometry); };
    const sets = {}; const put = (kind, x, s, sc = 1, ry = 0, tint) => (sets[kind] ||= []).push({ x, s, sc, ry, tint });
    const GEO = {
      tree: shape(Gp(P(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6), 0x4a3526, [0, 0.7, 0]), P(new THREE.ConeGeometry(1.25, 2.4, 7), 0x23452c, [0, 2.2, 0]), P(new THREE.ConeGeometry(0.9, 2.0, 7), 0x2c5636, [0, 3.3, 0]), P(new THREE.ConeGeometry(0.48, 1.1, 7), 0xeef3f6, [0, 4.25, 0]))),
      rock: shape(Gp(P(new THREE.DodecahedronGeometry(1, 0), 0x7d7871, [0, 0.35, 0], { s: [1.2, 0.8, 1] }), P(new THREE.DodecahedronGeometry(0.6, 0), 0x8a857e, [0.6, 0.7, 0.2]))),
      snowman: shape(Gp(P(new THREE.SphereGeometry(0.7, 10, 7), 0xf4f7fb, [0, 0.6, 0]), P(new THREE.SphereGeometry(0.5, 10, 7), 0xf4f7fb, [0, 1.45, 0]), P(new THREE.SphereGeometry(0.36, 10, 7), 0xf4f7fb, [0, 2.1, 0]), P(new THREE.ConeGeometry(0.07, 0.4, 6), 0xff7a1a, [0, 2.1, 0.45], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 10), 0x1a1a1a, [0, 2.55, 0]), P(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12), 0x1a1a1a, [0, 2.38, 0]), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [-0.12, 2.2, 0.31]), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [0.12, 2.2, 0.31]), P(new THREE.TorusGeometry(0.42, 0.08, 6, 14), 0xd23a3a, [0, 1.85, 0], { r: [PI / 2, 0, 0] }))),
      tower: shape(Gp(P(new THREE.CylinderGeometry(0.28, 0.4, 11, 8), 0x8a8f96, [0, 5.5, 0]), P(new THREE.BoxGeometry(5, 0.35, 0.35), 0x5c6168, [0, 11, 0]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 10), 0x2a2d31, [-2.3, 11.2, 0], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 10), 0x2a2d31, [2.3, 11.2, 0], { r: [0, 0, PI / 2] }))),
      house: shape(Gp(P(new THREE.BoxGeometry(5, 3.4, 4.4), 0xe9dcc4, [0, 1.7, 0]), P(new THREE.CylinderGeometry(0.01, 3.9, 2.4, 4, 1), 0x9b3b2e, [0, 4.6, 0], { r: [0, PI / 4, 0], s: [1.0, 1, 0.82] }), P(new THREE.BoxGeometry(1, 1.8, 0.1), 0x5a3a24, [0, 0.9, 2.24]), P(new THREE.BoxGeometry(0.9, 0.8, 0.1), 0x8fd0ff, [-1.5, 2.1, 2.24]), P(new THREE.BoxGeometry(0.9, 0.8, 0.1), 0x8fd0ff, [1.5, 2.1, 2.24]), P(new THREE.BoxGeometry(0.6, 1.4, 0.6), 0x6a5a50, [1.4, 5.2, -0.6]))),
      goat: shape(Gp(P(new THREE.BoxGeometry(0.5, 0.5, 1.0), 0xece6da, [0, 0.85, 0]), P(new THREE.BoxGeometry(0.32, 0.36, 0.44), 0xece6da, [0, 1.2, 0.6], { r: [0.4, 0, 0] }), P(new THREE.ConeGeometry(0.06, 0.4, 5), 0x4a4038, [-0.1, 1.5, 0.5], { r: [-0.7, 0, 0] }), P(new THREE.ConeGeometry(0.06, 0.4, 5), 0x4a4038, [0.1, 1.5, 0.5], { r: [-0.7, 0, 0] }), P(new THREE.BoxGeometry(0.08, 0.2, 0.08), 0xd9d2c4, [0, 0.95, 0.85]), ...[[-0.18, 0.35], [0.18, 0.35], [-0.18, -0.35], [0.18, -0.35]].map(([x, z]) => P(new THREE.BoxGeometry(0.1, 0.6, 0.1), 0x3a332c, [x, 0.3, z])), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [-0.12, 1.28, 0.8]), P(new THREE.SphereGeometry(0.05, 6, 4), 0x111111, [0.12, 1.28, 0.8]))),
    };
    // ----- where things go, section by section -----
    const rb = (a, b) => a + rnd() * (b - a);
    for (const sc of CO.secs) {
      const len = sc.s1 - sc.s0, area = len * 100;
      const scatter = (kind, count, r, hgt, sc0 = 0.8, sc1 = 1.25, ok = () => true) => {
        for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
          const x = rb(-WALL + 4, WALL - 4), s = rb(sc.s0 + 6, sc.s1 - 6), k = rb(sc0, sc1);
          if (!free(x, s, r * k) || !ok(x, s) || CO.cliffs.some(cl => Math.abs(s - cl.s) < 3)) continue;
          put(kind, x, s, k, rnd() * PI * 2); addObs({ x, s, r: r * k, h: hgt * k, k: kind }); i++;
        }
      };
      if (sc.id === 'snow') { scatter('snowman', Math.round(area / 1400), 0.75, 2.6); scatter('rock', Math.round(area / 900), 1.25, 1.4); scatter('tree', Math.round(area / 500), 0.7, 5, 0.9, 1.4, x => Math.abs(x) > 34); }
      if (sc.id === 'pines' || sc.id === 'creek') { scatter('tree', Math.round(area / 52), 0.7, 5, 0.8, 1.5, (x, s) => !(s > CO.exitS - 6 && s < CO.exitS + 14)); scatter('rock', Math.round(area / 1800), 1.25, 1.4); }
      if (sc.id === 'hot') { scatter('rock', Math.round(area / 420), 1.25, 1.4, 0.8, 1.8); scatter('tree', Math.round(area / 1500), 0.7, 5); }
      if (sc.id === 'ski') { scatter('tree', Math.round(area / 260), 0.7, 5, 0.9, 1.4, x => Math.abs(x - SKIX) > 16); scatter('snowman', Math.round(area / 4000), 0.75, 2.6, 0.8, 1.2, x => Math.abs(x - SKIX) > 15); }
      if (sc.id === 'village') { scatter('house', Math.round(area / 2600), 3.1, 6, 0.9, 1.15, (x, s) => s < FIN - 30 && Math.abs(x) > 8); scatter('tree', Math.round(area / 700), 0.7, 5, 0.8, 1.3, (x, s) => s < FIN - 20); }
    }
    for (let s = CO.secs.find(x => x.id === 'ski').s0 + 14; s < CO.cliffs[5].s - 8; s += 34) { put('tower', SKIX + 14, s, 1, 0); addObs({ x: SKIX + 14, s, r: 0.5, h: 12, k: 'tower' }); }
    // goats on the hot rocks, each beside a rock, looking at the racing lines
    const hotSec = CO.secs.find(x => x.id === 'hot'), goats = [];
    for (let i = 0, tries = 0; i < Math.max(4, Math.round((hotSec.s1 - hotSec.s0) / 28)) && tries < 400; tries++) {
      const x = rb(-44, 44), s = rb(hotSec.s0 + 10, hotSec.s1 - 10); if (!free(x, s, 1.2)) continue;
      goats.push({ x, s, ry: rnd() * PI * 2, cd: 0, chew: 0, i: goats.length }); addObs({ x, s, r: 0.6, h: 1.6, k: 'goat' }); i++;
    }
    // instanced sets, one mesh per kind per 200 units of mountain
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    for (const [kind, list] of Object.entries(sets)) {
      const bands = new Map(); for (const it of list) { const b = Math.floor(it.s / 200); if (!bands.has(b)) bands.set(b, []); bands.get(b).push(it); }
      for (const items of bands.values()) {
        const m = new THREE.InstancedMesh(GEO[kind], SKIN, items.length);
        items.forEach((it, i) => { V.set(it.x, h(it.x, it.s) - 0.05, -it.s); Q.setFromAxisAngle(UP, it.ry); SC.setScalar(it.sc); m.setMatrixAt(i, M4.compose(V, Q, SC)); });
        m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = false; m.receiveShadow = true; scene.add(m);
      }
    }
    const goatM = new THREE.InstancedMesh(GEO.goat, SKIN, Math.max(1, goats.length)); goatM.count = goats.length; scene.add(goatM);

    // ----- one-off pieces: the summit lodge, cliff signs, the road with its drains and the plow, culverts, beaver dams, the finish -----
    const deco = new THREE.Group();
    {
      const sy = h(0, 4);
      deco.add(P(new THREE.BoxGeometry(22, 0.4, 14), 0x8a5e3a, [0, sy - 0.18, -1]));
      for (let x = -10; x <= 10; x += 2.5) deco.add(P(new THREE.BoxGeometry(0.16, 1, 0.16), 0x6a4528, [x, sy + 0.5, 5.8]));
      deco.add(P(new THREE.BoxGeometry(14, 6, 8), 0x7a4e2e, [0, sy + 3, 12]), P(new THREE.CylinderGeometry(0.01, 9.6, 4.2, 4, 1), 0x3d2a1c, [0, sy + 8.1, 12], { r: [0, PI / 4, 0], s: [1.1, 1, 0.66] }), P(new THREE.BoxGeometry(2, 3, 0.2), 0x3d2516, [0, sy + 1.5, 7.9]), P(new THREE.BoxGeometry(2.4, 1.4, 0.2), 0xffd77a, [-4, sy + 3.4, 7.9]), P(new THREE.BoxGeometry(2.4, 1.4, 0.2), 0xffd77a, [4, sy + 3.4, 7.9]));
      // the table and the (spiked) punch bowl on it
      deco.add(P(new THREE.BoxGeometry(5, 0.15, 1.6), 0xe9e1cf, [0, sy + 0.95, 2.6]), P(new THREE.BoxGeometry(0.12, 0.95, 0.12), 0x5a3a24, [-2.3, sy + 0.47, 2.6]), P(new THREE.BoxGeometry(0.12, 0.95, 0.12), 0x5a3a24, [2.3, sy + 0.47, 2.6]));
      deco.add(P(new THREE.SphereGeometry(0.62, 14, 8, 0, PI * 2, PI / 2, PI / 2), 0xd6f0ff, [0, sy + 1.6, 2.6]), P(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 16), 0xe03a6a, [0, sy + 1.52, 2.6]), P(new THREE.BoxGeometry(0.5, 0.36, 0.36), 0x3b8a3b, [1.6, sy + 1.2, 2.6]), P(new THREE.BoxGeometry(0.16, 0.16, 0.16), 0xf2f2f2, [1.6, sy + 1.42, 2.6]), P(new THREE.CylinderGeometry(0.12, 0.09, 0.66, 8), 0x2a7a3a, [-1.7, sy + 1.36, 2.4]));
      // cliff warnings on the ridges
      for (const cl of CO.cliffs) for (let x = -44; x <= 44; x += 22) { if (Math.abs(x - c(cl.s)) < GW + 4) continue; const y = h(x, cl.s - 3); deco.add(P(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 5), 0x5a5a5a, [x, y + 0.9, -(cl.s - 3)]), P(new THREE.BoxGeometry(0.9, 0.9, 0.06), 0xffc928, [x, y + 1.7, -(cl.s - 3)], { r: [0, 0, PI / 4] })); }
      // the road's centre line (the tarmac is the ground's own colour)
      const rs = CO.road.mid;
      for (let x = -WALL + 2; x < WALL - 2; x += 8) { if (Math.abs(x - c(rs)) < GW + 1) continue; const y = Math.max(h(x - 1, rs), h(x + 1, rs)); deco.add(P(new THREE.BoxGeometry(2.4, 0.1, 0.28), 0xffd23a, [x, y + 0.06, -rs], { r: [0, 0, Math.atan2(h(x + 1, rs) - h(x - 1, rs), 2)] })); }
      // beaver dams across the creek
      for (const d of CO.dams) { const cc = c(d.s), y = CO.waterY(d.s); for (let i = 0; i < 3; i++) deco.add(P(new THREE.CylinderGeometry(0.32, 0.32, GW * 2.1, 7), i === 1 ? 0x6b4a2e : 0x5a3c24, [cc, y + 0.25 + i * 0.42, -d.s - (i - 1) * 0.15], { r: [0, 0, PI / 2 + (i - 1) * 0.08] })); deco.add(P(new THREE.ConeGeometry(1.1, 1.3, 7), 0x4a3320, [cc + GW + 0.6, y + 0.5, -d.s])); }
      // the finish: an arch, then the giant punch bowl with a giant ladle
      const fy = h(0, FIN);
      deco.add(P(new THREE.BoxGeometry(0.7, 14, 0.7), 0xe03a6a, [-17, fy + 7, -FIN]), P(new THREE.BoxGeometry(0.7, 14, 0.7), 0xe03a6a, [17, fy + 7, -FIN]));
      const by = h(0, BOWL);
      deco.add(P(new THREE.CylinderGeometry(3, 4.4, 1.4, 20), 0xbfe6f7, [0, by + 0.7, -BOWL]), P(new THREE.CylinderGeometry(BOWL_R + 1.2, BOWL_R + 1.2, 0.3, 32), 0x8a5e3a, [0, by + 0.1, -BOWL]));
      deco.add(P(new THREE.CylinderGeometry(0.5, 0.5, 14, 10), 0xc7ccd2, [BOWL_R - 3, by + 9, -BOWL + 3], { r: [0.35, 0, -0.4] }), P(new THREE.SphereGeometry(2, 14, 8, 0, PI * 2, PI / 2, PI / 2), 0xc7ccd2, [BOWL_R - 6.4, by + 3.4, -BOWL + 0.6]));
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
      const t = label('SUMMIT 11,000 FT · FREE PUNCH', 9, 1.1, '#3d2516', '#ffd77a', 64); t.position.set(0, h(0, 4) + 6.6, 7.85); t.rotation.y = PI; t.material.side = THREE.FrontSide; scene.add(t); }
    // the storm drains on the road (glowing rings, so you can see them from far up) and the pipes they lead to
    const grates = [];
    {
      const cand = [-38, -22, -8, 8, 22, 38].filter(x => Math.abs(x - c(CO.road.mid)) > GW + 7);
      for (let i = 0; i < cand.length && grates.length < 3; i += Math.max(1, Math.floor(cand.length / 3))) grates.push({ x: cand[i], s: CO.road.mid });
      const ringM = keep(new THREE.MeshBasicMaterial({ color: 0x5cf2e0 })), gr = new THREE.Group(), pipes = new THREE.Group();
      for (const gt of grates) {
        const y = g(gt.x, gt.s);
        const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.6, 0.14, 6, 24)), ringM); ring.rotation.x = -PI / 2; ring.position.set(gt.x, y + 0.14, -gt.s); scene.add(ring); gt.ring = ring;
        gr.add(P(new THREE.BoxGeometry(2.2, 0.1, 2.2), 0x1a1c1f, [gt.x, y + 0.08, -gt.s])); for (let k = -2; k <= 2; k++) gr.add(P(new THREE.BoxGeometry(0.12, 0.14, 2.1), 0x6a6e74, [gt.x + k * 0.42, y + 0.12, -gt.s]));
        const ey = h(gt.x, CO.exitS + 2); gt.ey = ey;
        pipes.add(P(new THREE.CylinderGeometry(1.3, 1.3, 3, 14, 1, true), 0x7a7f86, [gt.x, ey + 1.4, -(CO.exitS - 0.6)], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(1.3, 0.22, 6, 18), 0x5a5f66, [gt.x, ey + 1.4, -(CO.exitS + 0.9)]), P(new THREE.CircleGeometry(1.2, 14), 0x101214, [gt.x, ey + 1.4, -(CO.exitS - 1.8)]));
      }
      const signs = new THREE.Group(); for (const gt of grates) signs.add(P(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), 0x5a5a5a, [gt.x + 2.2, g(gt.x, gt.s) + 1.1, -gt.s + 1.5]), P(new THREE.BoxGeometry(1.4, 0.7, 0.06), 0x1f6fd0, [gt.x + 2.2, g(gt.x, gt.s) + 2.1, -gt.s + 1.5]));
      scene.add(bake(gr, [], { shadows: false }), bake(pipes, [], { shadows: false }), bake(signs, [], { shadows: false }));
    }
    // the snow plow: drives back and forth along the road
    const plow = { x: -WALL + 6, dir: 1, s: CO.road.mid, v: 11, honk: 0 };
    const plowM = bake(Gp(P(new THREE.BoxGeometry(2.4, 1.6, 4.6), 0xf2a91f, [0, 1.3, 0]), P(new THREE.BoxGeometry(2.2, 1.3, 1.8), 0xf2a91f, [0, 2.6, -0.9]), P(new THREE.BoxGeometry(2.0, 0.8, 0.1), 0x8fd0ff, [0, 2.7, -1.82]), P(new THREE.BoxGeometry(3.6, 1.2, 0.3), 0x9aa0a6, [0, 0.7, -2.7], { r: [0.3, 0, 0] }), ...[[-1.2, 1.4], [1.2, 1.4], [-1.2, -1.4], [1.2, -1.4]].map(([x, z]) => P(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), 0x1a1a1a, [x, 0.55, z], { r: [0, 0, PI / 2] })), P(new THREE.BoxGeometry(0.4, 0.25, 0.4), 0xff3b2e, [0, 3.35, -0.9])), [], { shadows: true });
    scene.add(plowM);
    // far peaks along both sides, and the valley far below
    {
      const pk = new THREE.Group();
      for (let s = -40; s < LEN + 200; s += 120) for (const side of [-1, 1]) { const x = side * (130 + rnd() * 50), r = 40 + rnd() * 30, ht = 70 + rnd() * 60, y = h(0, Math.min(s, LEN)) + ht / 2 - 30; pk.add(P(new THREE.ConeGeometry(r, ht, 7), 0x6e7480, [x, y, -s]), P(new THREE.ConeGeometry(r * 0.34, ht * 0.34, 7), 0xf2f5fa, [x, y + ht * 0.33, -s])); }
      bake(pk, [], { shadows: false }); scene.add(pk);
    }

    // ================= the racers: a wobbly blob each, an ice cube for FREEZE, googly eyes, a name =================
    const blobGeo = keep(new THREE.IcosahedronGeometry(1, 3)), iceGeo = keep(new THREE.IcosahedronGeometry(1, 0));
    const blobMat = color => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.1, metalness: 0.05, emissive: color, emissiveIntensity: 0.14 });
      m.userData.t = { value: 0 }; m.userData.k = { value: 0.08 };
      m.onBeforeCompile = sh => { sh.uniforms.uT = m.userData.t; sh.uniforms.uK = m.userData.k; sh.vertexShader = 'uniform float uT; uniform float uK;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float lqw = sin(position.x * 4.0 + uT * 7.0) * sin(position.y * 5.0 + uT * 5.3) + sin(position.z * 4.5 - uT * 6.1) * 0.6;\n transformed += normal * lqw * uK;'); };
      m.customProgramCacheKey = () => 'lq-blob'; return keep(m);
    };
    const eyeW = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 12, 8)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })), n * 2);
    const eyeP = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0x111111 })), n * 2);
    eyeW.frustumCulled = eyeP.frustumCulled = false; scene.add(eyeW, eyeP);
    const R = players.map((seat, i) => {
      const color = new THREE.Color(ctx.color(seat));
      const blob = new THREE.Mesh(blobGeo, blobMat(color)); blob.castShadow = L.sh; scene.add(blob);
      const ice = new THREE.Mesh(iceGeo, keep(new THREE.MeshStandardMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.15), roughness: 0.05, transparent: true, opacity: 0.9, flatShading: true, emissive: 0x99ddff, emissiveIntensity: 0.15 }))); ice.castShadow = L.sh; ice.visible = false; scene.add(ice);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); scene.add(tag);
      const x0 = (i - (n - 1) / 2) * 1.9, s0 = 6.5;
      return {
        seat, i, color, blob, ice, tag, x: x0, s: s0, y: g(x0, s0), vx: 0, vs: 0, vy: 0, vyg: 0, air: false, form: 0, frz: 0, vol: 1, st: 'race', t: 0,
        grow: 1, place: 0, finT: 0, splats: 0, shatters: 0, evaps: 0, lefts: 0, drains: 0, goats: 0, hopCd: 0, inv: 0, peak: 0, drip: 0, msgT: 0, msg: '', lastMsg: '', fromX: 0, fromY: 0, fromS: 0, toX: 0, toS: 0, rot: 0, rotV: 0, sq: 0, lean: 0, bump: new Map(),
        bot: { t: 0, x: 0, y: 0.7, frz: false, hop: false, style: i % 3 === 0 ? 'creek' : i % 3 === 1 ? 'ridge' : 'mix', off: (i % 2 ? 1 : -1) * (8 + (i * 5) % 13), hopT: 0 },
        in: { x: 0, y: 0, frz: false, hop: false },
      };
    });

    // ================= particles: drips, splashes, steam, shards, rain. One mesh, packed arrays =================
    const PN = Math.round(140 + 220 * (L.draw ?? 1)), pp = { x: new Float32Array(PN), y: new Float32Array(PN), z: new Float32Array(PN), vx: new Float32Array(PN), vy: new Float32Array(PN), vz: new Float32Array(PN), life: new Float32Array(PN), max: new Float32Array(PN), size: new Float32Array(PN), grav: new Float32Array(PN), col: [] };
    let pc = 0;
    const partM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, flatShading: true })), PN); partM.count = 0; partM.frustumCulled = false; scene.add(partM);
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
    let stainI = 0; const stain = (r, color, size) => { const st = { x: r.x, s: r.s, size: size * (0.8 + Math.random() * 0.4), t: 0, life: 14, rot: Math.random() * PI, color }; stains[stainI % SN] = st; stainI++; };
    // the leader's gold crown, floating over the front blob
    const crown = (() => { const parts = [new THREE.CylinderGeometry(0.5, 0.42, 0.28, 10, 1, true).toNonIndexed()]; for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; parts.push(new THREE.ConeGeometry(0.13, 0.34, 5).translate(Math.cos(a) * 0.46, 0.28, Math.sin(a) * 0.46).toNonIndexed()); } const geo = mergeGeometries(parts); parts.forEach(q => q.dispose()); return new THREE.Mesh(keep(geo), keep(new THREE.MeshStandardMaterial({ color: 0xffc83a, emissive: 0x5a3a00, roughness: 0.3, metalness: 0.7, side: THREE.DoubleSide }))); })(); crown.visible = false; scene.add(crown);
    // screen shake: kick(amount), it settles in about half a second
    let shake = 0, fovT = 55; const kick = a => { shake = Math.min(1.2, shake + a); };

    // ================= the HUD: a section card, the standings, a mountain tube, LAST DROP, the commentator =================
    hud.innerHTML = `<div class="lq-sec"><small>NOW ENTERING</small><b>THE SUMMIT</b><i></i></div>
      <div class="lq-board"></div><div class="lq-tube"><i></i>${R.map(r => `<span style="--pc:${ctx.color(r.seat)}"></span>`).join('')}<em>🥣</em></div>
      <div class="lq-clock"><small>LAST DROP</small><b>30</b></div><div class="lq-say"></div>`;
    const el = { sec: hud.querySelector('.lq-sec'), secB: hud.querySelector('.lq-sec b'), secI: hud.querySelector('.lq-sec i'), board: hud.querySelector('.lq-board'), dots: [...hud.querySelectorAll('.lq-tube span')], clock: hud.querySelector('.lq-clock'), clockB: hud.querySelector('.lq-clock b'), say: hud.querySelector('.lq-say') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const tell = (r, msg, secs = 1.8) => { r.msg = msg; r.msgT = secs; };

    // ================= the race =================
    let T = 0, firstT = 0, lead0 = 0, phase = 'intro', pt = ctx.test ? 1.2 : 6.6, raceT = 0, lastT = -1, finished = 0, secShown = '', leadI = -1, crownPop = 0, boardT = 0, camS = -14, camSp = 0, camX = 0, camY = h(0, -14) + 9, said = {};
    const chars = [];
    const G = {
      scene, camera, done: false, results: [], headline: '', R, CO, grates, goats, plow, LEN, FIN, BOWL,
      get phase() { return phase; }, get raceT() { return raceT; }, get lastT() { return lastT; }, get finished() { return finished; },
      place(i, x, s, o = {}) { const r = R[i]; r.x = x; r.s = s; r.y = g(x, s) + (o.up || 0); r.vx = o.vx || 0; r.vs = o.vs || 0; r.vy = 0; r.vyg = 0; r.air = !!o.up; r.st = 'race'; r.inv = 0; r.peak = r.y; if (o.vol) r.vol = o.vol; },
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
    const radius = r => 0.9 * Math.cbrt(r.vol);
    function grad(x, s) { const e = 0.45; return [(g(x + e, s) - g(x - e, s)) / (2 * e), (g(x, s + e) - g(x, s - e)) / (2 * e)]; }
    function stepRacer(r, dt) {
      const ice = r.form === 1, inp = r.in;
      if (r.air) {
        r.vy -= GAIR * dt; r.vx += inp.x * STEER[2] * dt; r.x += r.vx * dt; r.s += r.vs * dt; r.y += r.vy * dt; r.peak = Math.max(r.peak, r.y);
        const gy = g(r.x, r.s);
        if (r.y <= gy) {
          const [gx, gs] = grad(r.x, r.s), ln = Math.hypot(gx, 1, gs), nx = -gx / ln, ny = 1 / ln, ns = -gs / ln;
          const vn = r.vx * nx + r.vy * ny + r.vs * ns, water = surf(r.x, r.s) === S.WATER;
          r.y = gy; r.air = false; r.vx -= nx * vn; r.vs -= ns * vn; r.vyg = 0;
          if (water) { burst(r, 10, 4, CYAN, 0.16, 5, 0.7); r.vx *= 0.8; r.vs *= 0.8; if (vn < -IMPACT) { bloop(0.7); kick(0.2); } }
          else if (r.inv <= 0 && vn < -IMPACT) { splat(r, ice ? 'shatter' : 'fall'); return; }
          else { r.sq = Math.min(1, -vn / 14); if (vn < -6) burst(r, 5, 3, r.color, 0.12, 3, 0.5); }
        }
        return;
      }
      const [gx, gs] = grad(r.x, r.s), k = 1 / (1 + gx * gx + gs * gs), sf = surf(r.x, r.s);
      let ax = -GRAV * gx * k, as = -GRAV * gs * k;
      ax += inp.x * STEER[r.form] * 0.75; as += Math.max(0, inp.y) * PUSH - (inp.y < 0 ? -inp.y * BRAKE * Math.sign(r.vs) : 0);
      if (sf === S.WATER && !ice) { const t = CO.dc(r.s), tl = Math.hypot(t, 1); ax += (t / tl) * CUR; as += (1 / tl) * CUR; ax += (c(r.s) - r.x) * 0.6; }
      r.vx += ax * dt; r.vs += as * dt;
      // carving: the stick also turns the way you are already flowing, so a turn keeps its speed
      { const sp0 = Math.hypot(r.vx, r.vs); if (sp0 > 2 && inp.x) { const a = inp.x * TURN[r.form] * (r.seat.bot && !r.force ? 0.3 : 1) * Math.min(1, sp0 / 8) * dt, ca = Math.cos(a), sa = Math.sin(a), vx = r.vx; r.vx = vx * ca + r.vs * sa; r.vs = r.vs * ca - vx * sa; } }
      const sp = Math.hypot(r.vx, r.vs);
      if (sp > 0.001) { const band = 1 - clamp((lead0 - r.s - 14) / 90, 0, 0.3), drag = (DRAG[sf][r.form] * sp + C2 * sp * sp / Math.cbrt(r.vol)) * band, ns = Math.max(0, sp - drag * dt), cap = Math.min(ns, VMAX) / sp; r.vx *= cap; r.vs *= cap; }
      const oy = r.y; r.x = clamp(r.x + r.vx * dt, -WALL - 14, WALL + 14); r.s += r.vs * dt;
      const gy = g(r.x, r.s);
      if (gy < oy + r.vyg * dt - 0.3) { r.air = true; r.vy = r.vyg; r.y = oy + r.vyg * dt; r.peak = r.y; }
      else { r.vyg = clamp((gy - oy) / dt, -30, 14); r.y = gy; }
    }
    // splat (a hard landing or the plow), shatter (ice hit hard): the racer bursts and comes back together where it lies
    function splat(r, why) {
      const ice = r.form === 1, sh = ice || why === 'shatter';
      r.st = 'splat'; r.t = sh ? 1.8 : 1.15; r.vx = r.vs = r.vy = 0; r.air = false; r.y = g(r.x, r.s);
      if (sh) { r.shatters++; burst(r, 22, 7, CYAN, 0.2, 6, 1.1); burst(r, 6, 5, WHITE, 0.14, 7, 0.9); snd('lq-shatter', 'thud', 0.9, 0.9 + Math.random() * 0.2); tell(r, 'SHATTERED! Thawing…'); if (Math.random() < 0.7) say(pickOf(SAY.shatter(r.seat.name))); }
      else { r.splats++; burst(r, 26, 8, r.color, 0.22, 7, 1.1); snd('lq-splat', 'thud', 1, 0.8 + Math.random() * 0.3); tell(r, why === 'plow' ? 'PLOWED! Pulling yourself together…' : 'SPLAT! Pulling yourself together…'); if (Math.random() < 0.7) say(pickOf(why === 'plow' ? SAY.plow(r.seat.name) : SAY.splat(r.seat.name))); }
      r.form = 0; r.frz = -0.8; ctx.vibrate(r.seat, 300); kick(why === 'plow' ? 0.9 : 0.55); stain(r, sh ? CYAN : r.color, sh ? 1.4 : 2);
    }
    function evaporate(r, why) {
      r.st = 'cloud'; r.t = ctx.test ? 1.2 : 2.6; r.evaps += why === 'heat' ? 1 : 0; r.fromX = r.x; r.fromS = r.s; r.fromY = r.y + 2;
      r.why = why; r.toS = why === 'behind' ? Math.max(r.s, leadS() - 24) : r.s + 10; r.toX = c(r.toS) + (Math.random() - 0.5) * 2; r.vx = r.vs = r.vy = 0; r.form = 0; r.air = false;
      if (why === 'behind') { r.lefts++; tell(r, 'Left behind! The sky gives you a lift (sip)'); if (Math.random() < 0.8) say(pickOf(SAY.left(r.seat.name))); }
      else { burst(r, 14, 2, STEAM, 0.28, 3, 1.2); tell(r, 'You EVAPORATED. Raining back down…'); say(pickOf(SAY.evap(r.seat.name))); ctx.vibrate(r.seat, 250); }
      ctx.tone({ type: 'sine', f0: 900, f1: 1500, dur: 0.4, vol: 0.05 });
    }
    function finishRacer(r) {
      finished++; r.place = finished; r.st = 'fin'; r.finT = 0; r.form = 0; r.fromX = r.x; r.fromS = r.s; r.fromY = r.y;
      const a = r.i / Math.max(1, n) * PI * 2 + 0.4, rad = 3.5 + (r.i % 3) * 2.6; r.toX = Math.cos(a) * rad; r.toS = BOWL + Math.sin(a) * rad;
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
      const ridge = (b.style === 'ridge' && (sc === 'snow' || sc === 'ski' || sc === 'hot')) || (b.style === 'mix' && (sc === 'snow' || sc === 'ski'));
      // the ridge line is straight down its own lane (it crosses the creek now and then); the creek line follows the water
      let tx = ridge ? b.off * 2 : c(look);
      if (sc === 'ski' && b.style !== 'creek') tx = SKIX + b.off * 0.25;
      if (b.style !== 'creek' && r.s > CO.road.s0 - 70 && r.s < CO.road.mid && grates.length) { let best = grates[0]; for (const gt of grates) if (Math.abs(gt.x - r.x) < Math.abs(best.x - r.x)) best = gt; tx = best.x; }
      if (sc === 'hot' && !ridge) tx = c(look);
      let block = false; for (const o of near(r.s, 14)) if (o.s > r.s && o.s < look + 4 && Math.abs(o.x - tx) < o.r + 1.3) { tx = o.x + (tx >= o.x ? 1 : -1) * (o.r + 1.6); if (o.s - r.s < 12) block = true; }
      b.x = clamp((tx - r.x) * 0.22 - r.vx * 0.12, -1, 1); b.y = 0.65;
      const cliffNear = cl && cl.s - r.s < 16 && cl.s - r.s > -2;
      b.frz = ridge && !cliffNear && !block && (sc === 'snow' || sc === 'ski' || sc === 'hot') && Math.abs(tx - r.x) < 5 && r.s > 24 && !(r.s > CO.road.s0 - 80 && r.s < CO.road.s1);
      const dam = CO.dams.find(d => d.s - r.s > 1.5 && d.s - r.s < 2 + sp * 0.25);
      if (dam && Math.abs(r.x - c(dam.s)) < GW + 1 && b.hopT <= 0) { b.hop = true; b.hopT = 1; }
      if (!b.hop && b.hopT <= 0 && Math.random() < 0.01) { b.hop = true; b.hopT = 1.5; }
      return b;
    }

    // ---------- the obstacles, the goats, the plow, the drains: what happens where a racer is ----------
    function hazards(r, dt) {
      const rad = radius(r), ice = r.form === 1;
      const above = r.y - g(r.x, r.s);
      for (const o of near(r.s)) {
        if (above > o.h) continue;
        const dx = r.x - o.x, ds = r.s - o.s, d = Math.hypot(dx, ds), min = o.r + rad * 0.85;
        if (d >= min || d < 1e-4) continue;
        const nx = dx / d, ns = ds / d, vn = r.vx * nx + r.vs * ns; r.x = o.x + nx * min; r.s = o.s + ns * min;
        if (vn < 0) {
          if (ice && -vn > SHATTER && r.inv <= 0) { splat(r, 'shatter'); return; }
          const e = ice ? 0.55 : 0.05; r.vx -= (1 + e) * vn * nx; r.vs -= (1 + e) * vn * ns; if (-vn > 5) { snd('lq-bump', 'thud', 0.4, 1.2); r.sq = 0.6; }
        }
      }
      // beaver dams: a wall across the creek, low enough to HOP
      for (const d of CO.dams) {
        if (Math.abs(r.s - d.s) > rad + 1 || Math.abs(r.x - c(d.s)) > GW + 0.6 || above > 1.35) continue;
        if (r.vs > 0 && r.s < d.s + 0.4) { r.s = d.s - rad - 0.05; if (r.vs > 6) { snd('lq-bump', 'thud', 0.6, 0.8); burst(r, 8, 3, CYAN, 0.14, 4, 0.6); if (!r.bumpDam || T - r.bumpDam > 4) { r.bumpDam = T; tell(r, 'Beaver dam! HOP over it'); if (Math.random() < 0.5) say(pickOf(SAY.dam(r.seat.name))); } } r.vs = -r.vs * 0.15; }
      }
      const sf = surf(r.x, r.s);
      if (!r.air) {
        // water soaks up snow and creek water (gets bigger); hot rock boils it away
        if (!ice && sf === S.SNOW) r.vol = Math.min(1.5, r.vol + 0.05 * dt);
        if (!ice && sf === S.WATER) r.vol = Math.min(1.3, r.vol + 0.03 * dt);
        if (sf === S.HOT) { if (!ice) { r.vol -= 0.2 * dt; if (Math.random() < dt * 14) spawnP(r.x + (Math.random() - 0.5), r.y + 0.6, -r.s, r.vx * 0.3, 2 + Math.random() * 2, -r.vs * 0.3, 1, 0.22 + Math.random() * 0.2, STEAM, -0.15); if (r.msgT <= 0) tell(r, 'HOT ROCK! You are boiling. FREEZE!', 1); } else if (Math.random() < dt * 4) spawnP(r.x, r.y + 0.6, -r.s, 0, 1.5, 0, 0.8, 0.2, STEAM, -0.1); }
        if (r.vol < 0.32) { evaporate(r, 'heat'); return; }
        // goats drink water that comes close
        if (!ice) for (const gt of goats) if (gt.cd <= 0 && Math.hypot(gt.x - r.x, gt.s - r.s) < 2.6) { gt.cd = 7; gt.chew = 1.2; r.vol -= 0.32; r.goats++; burst(r, 10, 3, r.color, 0.14, 3, 0.6); ctx.tone({ type: 'sawtooth', f0: 520, f1: 300, dur: 0.35, vol: 0.06 }); tell(r, 'A GOAT DRANK YOU'); say(pickOf(SAY.goat(r.seat.name))); ctx.vibrate(r.seat, 200); if (r.vol < 0.32) { evaporate(r, 'heat'); return; } }
        // the storm drains: water goes down, ice rolls over
        for (const gt of grates) if (Math.hypot(gt.x - r.x, gt.s - r.s) < 1.5) {
          if (!ice) { r.st = 'pipe'; r.t = ctx.test ? 0.8 : 1.4; r.drains++; r.toX = gt.x; r.toS = CO.exitS + 1.6; r.toY = gt.ey + 1.4; snd('lq-drop', 'click', 0.9); ctx.tone({ type: 'sine', f0: 600, f1: 120, dur: 0.5, vol: 0.07 }); tell(r, 'DOWN THE DRAIN! Wheee…'); if (Math.random() < 0.8) say(pickOf(SAY.drain(r.seat.name))); return; }
          else if (r.msgT <= 0) tell(r, 'Too solid for the drain. MELT (let go)!', 1.2);
        }
      }
      // the plow
      if (Math.abs(r.s - plow.s) < 2.4 && Math.abs(r.x - plow.x) < 1.8 + rad && above < 3 && r.inv <= 0) { splat(r, ice ? 'shatter' : 'plow'); r.vx = plow.dir * 6; }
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
      phase = 'over'; pt = ctx.test ? 1.6 : 7; lastT = -1;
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
      ctx.banner(done.length ? 'BOTTOMS UP' : 'DRIED UP', done.length ? `${done[0].seat.name} wins` : 'nobody made it', pt);
      // everybody climbs back out of the punch, solid again
      const byPlace = [...R].sort((a, b) => (a.st === 'fin' ? a.place : 99 + a.i) - (b.st === 'fin' ? b.place : 99 + b.i)), mid = (n - 1) / 2;
      const rowOf = r => { const k = byPlace.indexOf(r); return Math.round(mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2)) ; };
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.75, 0.28, 10, 24)), keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, roughness: 0.4 }))); ring.rotation.x = -PI / 2; ring.position.set(0, PUNCH + 0.12, -(BOWL + 5.5)); scene.add(ring);
      for (const r of R) { r.blob.visible = r.ice.visible = false; r.tag.visible = false; }
      chars.forEach(ch => { scene.remove(ch.root); ch.dispose(); }); chars.length = 0;
      R.forEach((r, i) => {
        // in a row across the near side of the bowl, waist deep in punch: the winner in the middle on a float, the ones who never made it at the ends, sulking
        const ch = ctx.makeChar(r.seat.spec, { shadows: false }), made = r.st === 'fin', slot = rowOf(r), x = (slot - (n - 1) / 2) * 2.1, s = BOWL + 5.5 - Math.abs(slot - (n - 1) / 2) * 0.5;
        ch.root.position.set(x, PUNCH - (made && r.place === 1 ? -0.5 : 0.7), -s); ch.st.move = !made ? 'sulk' : r.place === 1 ? 'cheer' : 'dance';
        ch.root.scale.setScalar(1.25); ch.root.rotation.y = PI; scene.add(ch.root); chars.push(ch);
      });
      for (const r of R) ctx.screen(r.seat, { kind: 'wait', title: r.st === 'fin' ? `${ORD(r.place)} into the bowl` : 'You dried up', body: r.st === 'fin' && r.place === 1 ? 'First in. Hand out sips.' : 'Bottoms up.' });
    }

    // ================= every frame =================
    const E = new THREE.Euler(), M2 = new THREE.Matrix4(), DIR = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Q2 = new THREE.Quaternion();
    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      waterMat.map.offset.y += dt * 0.9;
      // ----- phases -----
      if (phase === 'intro') {
        const it = (ctx.test ? 1.2 : 6.6) - pt, melt = ctx.test ? 0.3 : 2.8, mdur = ctx.test ? 0.5 : 1.4;
        chars.forEach((ch, i) => { const k = clamp((it - melt - i * 0.06) / mdur, 0, 1); ch.root.scale.set(1 + k * 0.7, Math.max(0.02, 1 - k), 1 + k * 0.7); ch.st.move = k > 0 ? 'panic' : 'drink'; ch.update(T, dt); R[i].grow = Math.max(0.001, (k - 0.4) / 0.6); });
        if (!said.melt && it > melt) { said.melt = 1; ctx.banner('YOU ARE THE PUNCH NOW', '', ctx.test ? 0.6 : 1.8); bloop(0.6); for (const r of R) burst(r, 8, 2.5, r.color, 0.14, 3, 0.7); }
        if (pt <= 0) { phase = 'count'; pt = ctx.test ? 0.5 : 2.4; chars.forEach(ch => { scene.remove(ch.root); ch.dispose(); }); chars.length = 0; for (const r of R) { r.tag.visible = true; ctx.status(r.seat, { msg: 'Get ready to flow' }); } }
      } else if (phase === 'count') {
        const k = Math.ceil(pt / 0.8); if (!ctx.test && k !== said.count && k > 0) { said.count = k; ctx.banner(String(k), '', 0.7); ctx.tone({ type: 'square', f0: 440, f1: 440, dur: 0.12, vol: 0.06 }); }
        if (pt <= 0) { phase = 'race'; ctx.banner('FLOW!', 'any route down', ctx.test ? 0.5 : 1.2); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.25, vol: 0.07 }); say(pickOf(SAY.start)); for (const r of R) tell(r, 'Downhill! Any route.', 2); }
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
        r.hopCd -= dt; r.inv -= dt; r.msgT -= dt; r.sq = Math.max(0, r.sq - dt * 3);
        if (!racing || r.st !== 'race') continue;
        // FREEZE: hold to be ice (it takes a moment to set), let go to melt at once
        if (r.in.frz && r.frz >= 0) { r.frz += dt; if (r.frz > 0.15 && r.form === 0) { r.form = 1; snd('lq-ice', 'click', 0.6, 1.3); burst(r, 6, 2, WHITE, 0.1, 2, 0.5); } }
        else { if (r.frz < 0) r.frz = Math.min(0, r.frz + dt); else r.frz = 0; if (r.form === 1) { r.form = 0; bloop(0.9); } }
        if (r.in.hop && !r.air && r.hopCd <= 0) { r.air = true; r.vy = Math.max(0, r.vyg) + HOP; r.peak = r.y; r.hopCd = 0.9; r.sq = 0.5; bloop(1.1); }
      }

      // ----- physics, in small steps -----
      if (racing) {
        lead0 = -1e9; for (const r of R) if (r.st === 'race') lead0 = Math.max(lead0, r.s);
        const steps = Math.ceil(dt / (1 / 60)), h1 = dt / steps;
        for (let k = 0; k < steps; k++) { for (const r of R) if (r.st === 'race') { stepRacer(r, h1); if (r.st === 'race') hazards(r, h1); } bumps(h1); }
        for (const gt of goats) { gt.cd -= dt; gt.chew = Math.max(0, gt.chew - dt); }
        plow.x += plow.dir * plow.v * dt; if (Math.abs(plow.x) > WALL - 4) { plow.dir = -Math.sign(plow.x); plow.x = clamp(plow.x, -WALL + 4, WALL - 4); }
        // the racers who are not racing for a moment
        for (const r of R) {
          if (r.st === 'splat' && (r.t -= dt) <= 0) { r.st = 'race'; r.inv = 0.6; r.vol = Math.max(r.vol, 0.6); tell(r, 'Back together. GO!', 1.2); }
          else if (r.st === 'cloud') { r.t -= dt; if (r.why === 'behind') { let m = -1e9; for (const o of R) if (o.st === 'race' || o.st === 'pipe' || o.st === 'splat') m = Math.max(m, o.s); if (m > -1e9) { r.toS = Math.max(r.toS, m - 24); r.toX = c(r.toS); } } if (Math.random() < dt * 18 && r.t < 1) spawnP(r.x + (Math.random() - 0.5) * 2, r.y + 2.2, -r.s, 0, -8, 0, 0.5, 0.08, CYAN); if (r.t <= 0) { r.st = 'race'; r.x = r.toX; r.s = r.toS; r.y = g(r.x, r.s) + 3; r.air = true; r.vy = -2; r.vs = 6; r.vx = 0; r.vol = Math.max(r.vol, 0.75); r.inv = 0.8; r.grace = 6; r.peak = r.y; tell(r, 'Rained back down. GO!', 1.2); } }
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
          const cl = nextCliff(r.s); if (cl && cl.d >= 6 && !w['c' + cl.s] && cl.s - r.s < 38 && cl.s - r.s > 6) { w['c' + cl.s] = 1; if (Math.abs(r.x - c(cl.s)) > GW) { tell(r, cl.d > 15 ? 'BIG DROP! Only the creek (waterfall) is safe 💧' : 'CLIFF AHEAD! Get in the creek 💧 or SPLAT', 2.4); ctx.vibrate(r.seat, 80); } }
          if (!w.road && CO.road.s0 - r.s < 45 && CO.road.s0 > r.s) { w.road = 1; tell(r, 'ROAD: drains swallow water and shoot it way down 🕳️', 2.4); }
          if (!w.hot && hotSec.s0 - r.s < 40 && hotSec.s0 > r.s) { w.hot = 1; tell(r, 'HOT ROCKS ahead! Hold FREEZE 🧊 or stay in the creek', 2.4); ctx.vibrate(r.seat, 80); }
        }
        const sc = CO.secAt(clamp(ls, 0, FIN - 1)); if (ls > -1e8 && sc.id !== secShown) { secShown = sc.id; el.secB.textContent = sc.name; el.secI.textContent = sc.tip; el.sec.classList.remove('pop'); void el.sec.offsetWidth; el.sec.classList.add('pop'); if (sc.id === 'drop') say(SAY.drop[0]); }
      }
      // ----- finished racers fly into the bowl and float -----
      for (const r of R) if (r.st === 'fin') {
        r.finT += dt; const k = Math.min(1, r.finT / 1.1);
        if (k < 1) { r.x = r.fromX + (r.toX - r.fromX) * k; r.s = r.fromS + (r.toS - r.fromS) * k; r.y = r.fromY + (PUNCH - r.fromY) * k + Math.sin(k * PI) * 9; }
        else { if (!r.landed) { r.landed = 1; burst(r, 18, 5, PINK, 0.2, 6, 1); bloop(0.8); } r.x = r.toX + Math.sin(T * 0.6 + r.i) * 0.6; r.s = r.toS + Math.cos(T * 0.5 + r.i) * 0.6; r.y = PUNCH + 0.1 + Math.sin(T * 2 + r.i) * 0.1; }
      }

      // ----- drawing the racers -----
      let ei = 0, ci = 0;
      for (const r of R) {
        const vis = (r.st === 'race' || r.st === 'fin') && phase !== 'over', rad = radius(r) * r.grow;
        r.blob.visible = vis && r.form === 0; r.ice.visible = vis && r.form === 1;
        r.tag.visible = phase !== 'intro' && phase !== 'over' && r.st !== 'pipe';
        const sp = Math.hypot(r.vx, r.vs), stretch = Math.min(0.45, sp / 60);
        r.blob.material.userData.t.value = T + r.i; r.blob.material.userData.k.value = 0.06 + Math.min(0.12, sp / 220) + r.sq * 0.08;
        if (vis) {
          const y = r.y + rad * 0.62;
          r.blob.position.set(r.x, y, -r.s);
          if (sp > 0.5) { DIR.set(r.vx, 0, -r.vs).normalize(); Q.setFromUnitVectors(Z, DIR); } else Q.identity();
          r.blob.quaternion.copy(Q); r.blob.scale.set(rad * (1 - stretch * 0.4 + r.sq * 0.25), rad * (0.72 - r.sq * 0.25 + (r.air ? 0.15 : 0)), rad * (1 + stretch + (r.air ? 0.1 : 0)));
          if (r.form === 1) { r.rotV += (sp * 0.5 - r.rotV) * Math.min(1, dt * 3); r.rot += r.rotV * dt; r.ice.position.set(r.x, r.y + rad * 0.85, -r.s); r.ice.rotation.set(r.rot, Math.atan2(r.vx, -r.vs), 0); r.ice.scale.setScalar(rad * 1.25); }
          // two googly eyes on top, looking back up the hill at the chasers
          const ey = r.form ? r.y + rad * 1.4 : y + rad * 0.5, ez = -r.s + rad * 0.55, ws = rad * 0.3;
          for (const side of [-1, 1]) {
            V.set(r.x + side * rad * 0.34, ey, ez); M4.compose(V, Q.identity(), SC.setScalar(ws)); eyeW.setMatrixAt(ei, M4);
            const jx = Math.sin(T * 9 + r.i * 3 + side) * 0.06 * ws - clamp(r.vx * 0.01, -0.3, 0.3) * ws; V.set(r.x + side * rad * 0.34 + jx, ey - ws * 0.15 + Math.cos(T * 7 + r.i) * 0.05 * ws, ez + ws * 0.72); M4.compose(V, Q, SC.setScalar(ws * 0.5)); eyeP.setMatrixAt(ei, M4); ei++;
          }
          r.tag.position.set(r.x, r.y + rad * 2 + 1.1, -r.s);
          // drips left behind a water blob
          if (racing && r.st === 'race' && !r.air && r.form === 0 && sp > 3 && (r.drip -= dt) <= 0) { r.drip = 0.07; spawnP(r.x + (Math.random() - 0.5) * rad, r.y + 0.05, -r.s + 0.3, 0, 0, 0, 1.3, rad * 0.32, r.color, 0); }
          // speed spray: ice throws snow powder, water throws a rooster tail in the creek
          if (racing && r.st === 'race' && !r.air && sp > 12 && (r.spr = (r.spr || 0) - dt) <= 0) { r.spr = 0.05; const wet = surf(r.x, r.s) === S.WATER, side = Math.random() < 0.5 ? -1 : 1; spawnP(r.x + side * rad * 0.6, r.y + 0.2, -r.s + rad, side * (1.5 + Math.random() * 2) + r.vx * 0.3, 2.5 + Math.random() * 2.5, r.vs * 0.25, 0.55, (wet ? 0.13 : 0.1) + Math.random() * 0.06, wet ? CYAN : WHITE, 0.9); }
        } else if (r.st === 'cloud') {
          const k = 1 - clamp(r.t / (ctx.test ? 1.2 : 2.6), 0, 1); r.x = r.fromX + (r.toX - r.fromX) * k; r.s = r.fromS + (r.toS - r.fromS) * k; r.y = Math.max(r.fromY, g(r.x, r.s) + 5) + Math.sin(k * PI) * 2;
          for (let p = 0; p < 4; p++) { V.set(r.x + (p - 1.5) * 0.8, r.y + (p % 2) * 0.4, -r.s + Math.sin(p * 2.1) * 0.4); M4.compose(V, Q.identity(), SC.setScalar(0.8 + (p % 2) * 0.35)); cloudM.setMatrixAt(ci++, M4); }
          r.tag.position.set(r.x, r.y + 2, -r.s);
        } else if (r.st === 'splat') { r.tag.position.set(r.x, r.y + 1.5, -r.s); }
      }
      { let si = 0; for (const st of stains) { if (!st || (st.t += dt) > st.life) continue; const k = st.t < 0.25 ? st.t / 0.25 : 1 - Math.max(0, (st.t - st.life * 0.6) / (st.life * 0.4)); V.set(st.x, g(st.x, st.s) + 0.04, -st.s); Q2.setFromAxisAngle(UP, st.rot); M4.compose(V, Q2, SC.set(st.size * k * 1.4, 1, st.size * k)); stainM.setMatrixAt(si, M4); stainM.setColorAt(si, st.color); si++; } stainM.count = si; stainM.instanceMatrix.needsUpdate = true; if (stainM.instanceColor) stainM.instanceColor.needsUpdate = true; }
      { const ld = R[leadI]; crownPop = Math.max(0, crownPop - dt * 2.5); crown.visible = racing && !!ld && ld.st === 'race'; if (crown.visible) { const rad = radius(ld) * ld.grow; crown.position.set(ld.x, ld.y + rad * (ld.form ? 2.1 : 1.55) + 0.45 + Math.sin(T * 4) * 0.08, -ld.s); crown.rotation.set(Math.sin(T * 3) * 0.12, T * 1.6, 0); crown.scale.setScalar((1 + rad * 0.4) * (1 + crownPop * 0.8)); } }
      eyeW.count = eyeP.count = ei; eyeW.instanceMatrix.needsUpdate = eyeP.instanceMatrix.needsUpdate = true; cloudM.count = ci; cloudM.instanceMatrix.needsUpdate = true;
      // goats: chew when they drink; the plow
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

      // ----- camera: above and behind the pack, looking down the mountain -----
      let fs, fx = 0;
      if (phase === 'intro') {
        const it = (ctx.test ? 1.2 : 6.6) - pt, k = clamp((it - (ctx.test ? 0.8 : 4.3)) / (ctx.test ? 0.4 : 2.3), 0, 1), kk = k * k * (3 - 2 * k);
        const front = [0, h(0, 15) + 2.6, -15.5], back = [0, h(0, -12) + 10, 12], at0 = [0, h(0, 6) + 1.3, -6], at1 = [0, h(0, 22) + 0.5, -22];
        camera.position.set(front[0], front[1] + (back[1] - front[1]) * kk, front[2] + (back[2] - front[2]) * kk);
        V.set(0, at0[1] + (at1[1] - at0[1]) * kk, at0[2] + (at1[2] - at0[2]) * kk); camera.lookAt(V); camS = -12; camY = camera.position.y;
        fs = 6;
      } else if (phase === 'over') {
        if (!said.overCam) { said.overCam = 1; camera.position.set(0, PUNCH + 4.2, -(BOWL + 17)); } camera.position.lerp(V.set(0, PUNCH + 4.6, -(BOWL + 14.5)), Math.min(1, dt * 1.2)); camera.lookAt(V2.set(0, PUNCH + 1.2, -(BOWL + 5))); fs = BOWL;
      } else {
        const live = R.filter(r => r.st !== 'fin' && r.st !== 'out');
        let lead = -1e9, last = 1e9, sx = 0, ns = 0;
        for (const r of live) { if (r.st === 'cloud') continue; lead = Math.max(lead, r.s); last = Math.min(last, r.s); sx += r.x; ns++; }
        // the camera pulls back as the pack spreads out, so the last one is still in the picture
        let spread = 0; if (ns) { spread = clamp(lead - last, 0, 44); fs = (lead + last) / 2; fx = sx / ns; } else { fs = FIN; fx = 0; }
        fs = Math.min(fs, FIN + 2); camSp += (spread - camSp) * Math.min(1, dt * 1.5);
        const back = 8 + camSp * 0.5, up = 9 + camSp * 0.5 + clamp((fs - FIN + 50) / 50, 0, 1) * 7;
        camS += (fs - back - camS) * Math.min(1, dt * 3.5); camX += (clamp(fx * 0.85, -36, 36) - camX) * Math.min(1, dt * 2.5);
        const wantY = Math.max(g(camX, camS), g(camX, camS + back) + 3) + up; camY += (wantY - camY) * Math.min(1, dt * 3);
        camera.position.set(camX, camY, -camS); V.set(camX + (fx - camX) * 0.5, g(fx, fs + 5) + 0.5, -(fs + 5)); camera.lookAt(V);
        // speed you can feel: the lens widens as the pack flies, and big hits shake the picture
        let vsum = 0, vn = 0; for (const r of live) if (r.st === 'race') { vsum += Math.hypot(r.vx, r.vs); vn++; } fovT = 55 + clamp(((vn ? vsum / vn : 0) - 9) / 15, 0, 1) * 12;
        if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake * 0.9; camera.position.y += (Math.random() - 0.5) * shake * 0.7; shake *= Math.exp(-dt * 5); } else shake = 0;
      }
      if (phase !== 'race') fovT = 55; if (Math.abs(camera.fov - fovT) > 0.03) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 1.6); camera.updateProjectionMatrix(); }
      sun.position.set(camera.position.x - 18, camera.position.y + 30, camera.position.z + 6); sun.target.position.set(camera.position.x, camera.position.y - 18, camera.position.z - 30);

      // ----- the HUD (ten times a second is plenty) -----
      if ((boardT -= dt) <= 0) {
        boardT = 0.1;
        const order = [...R].sort((a, b) => (b.st === 'fin' ? 1e9 - b.place : b.st === 'out' ? -1e9 : b.st === 'cloud' ? b.toS : b.s) - (a.st === 'fin' ? 1e9 - a.place : a.st === 'out' ? -1e9 : a.st === 'cloud' ? a.toS : a.s));
        el.board.innerHTML = order.map((r, i) => { const ic = r.st === 'fin' ? '🥣' : r.st === 'cloud' ? '☁️' : r.st === 'pipe' ? '🕳️' : r.st === 'splat' ? '💦' : r.form ? '🧊' : '💧'; return `<div style="--pc:${ctx.color(r.seat)}"><b>${i + 1}</b><span>${r.seat.name.replace(/[<>&]/g, '')}</span><em style="--v:${clamp(r.vol, 0.3, 1.6).toFixed(2)}"></em><i>${ic}</i></div>`; }).join('');
        R.forEach(r => { const s = r.st === 'fin' ? FIN : r.st === 'cloud' ? r.toS : r.s; el.dots[r.i].style.top = (clamp(s / FIN, 0, 1) * 100).toFixed(1) + '%'; el.dots[r.i].className = r.st === 'fin' ? 'fin' : r.st === 'race' ? '' : 'down'; });
        el.clock.classList.toggle('on', lastT >= 0); if (lastT >= 0) el.clockB.textContent = Math.ceil(lastT);
        // what each phone says: your place and form, or the last thing that happened to you
        if (racing) order.forEach((r, i) => { const m = r.msgT > 0 ? r.msg : r.st === 'fin' ? `${ORD(r.place)} into the bowl!` : `${ORD(i + 1)} · ${r.form ? 'ICE 🧊' : 'WATER 💧'}${lastT >= 0 ? ` · ${Math.ceil(lastT)}s` : ''}`; if (m !== r.lastMsg) { r.lastMsg = m; ctx.status(r.seat, { msg: m }); } });
      }
    };
    G.onQuality = (lv, Lq) => { L = Lq; sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } for (const r of R) r.blob.castShadow = r.ice.castShadow = Lq.sh; };
    G.dispose = () => {
      chars.forEach(ch => ch.dispose());
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
      for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};
