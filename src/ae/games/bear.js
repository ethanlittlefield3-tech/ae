// ---------- BEAR CAMP: a black forest, one campfire, one bear. Don't be the closest. ----------
// A lake, two tents, one fire, filmed by a camcorder somebody left recording. The stick moves you; the button SHOVES whoever
// is in front of you (they sit for a moment, which is a great time for the bear), or DIVES when nobody is. The bear walks
// after whoever is closest; every few seconds it rears up, roars, and charges in a straight line: get off the red strip.
// A charge into a rock or a tree leaves it seeing stars, and nothing stands up to it for long: a tent goes flat, a tree or
// the logs go flying at the first hit, a rock at the second, and once it has burned itself it jumps the fire. So nobody can
// run rings round one thing all night. Eaten campers come back as raccoons: the button TRIPS people. The last camper standing wins a round. No physics engine: everyone is a circle.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { glowTex, halos, pools, motes } from '../dress.js';
import { rng } from '../rng.js';
import { framer } from '../shot.js';

const AX = 11.4, AZ = 7.2, RAD = 0.5, PI = Math.PI; // the clearing is an oval, as wide as the screen
const NAP = 1.25, UPT = 1.4, WINDED = 0.3, DIVE = 0.36, FLY = 0.95; // seconds: sat down by a shove, back on their feet before they can be put down again, slow after a dive, a dive, the flight of somebody the bear threw
const REAR = 0.95, LOCK = 0.3, RUNLEN = 11; // the bear's warning, how long before the charge its line is fixed, how far a charge goes
const SAY = {
  start: ['IT SMELLS THE HOT DOGS', 'NOBODY PANIC', 'WHO BROUGHT THE HONEY'],
  eat: n => [`${n} GOT EATEN`, `THE BEAR ATE ${n}`, `${n} IS NOW BEAR FOOD`, `RIP ${n}. MOSTLY.`],
  shove: (a, b) => [`${a} SHOVED ${b} AT THE BEAR`, `${a} SACRIFICED ${b}`, `${a} CHOSE VIOLENCE`],
  smash: { rock: ['SO MUCH FOR THAT ROCK', 'HIDE BEHIND SOMETHING ELSE'], logs: ['THERE GOES THE FIREWOOD'], tree: ['TIMBER', 'THAT TREE WAS THERE FIRST'] },
  jump: ['IT JUMPS THE FIRE NOW', 'IT LEARNED ABOUT FIRE'], fast: ['IT IS FASTER THAN YOU NOW'],
  rock: ['THE BEAR HIT A ROCK', 'BONK', 'IT IS SEEING STARS. GO.', 'THE ROCK WON'],
  fire: ['THE BEAR FOUND THE FIRE', 'SMELLS LIKE BURNT BEAR'],
  tent: ['THAT WAS SOMEBODY\'S TENT', 'NO DEPOSIT BACK ON THAT TENT'],
  trip: (a, b) => [`RACCOON ${a} TRIPPED ${b}`, `${a} THE RACCOON STRIKES`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'bear', title: 'BEAR CAMP', color: '#7BD389', phoneBg: '#07120B', music: 'bear', musicVol: 0.45,
  tagline: 'There is a bear. Be faster than one friend.',
  tags: ['Top-down', 'Last camper standing', '3 rounds'],
  story: 'Somebody left the hot dogs out, and now there is a bear in the campsite. You do not have to outrun the bear. You only have to outrun your friends, and the forest is very, very dark.',
  how: ['Move with the stick. The bear goes for whoever is closest, and it gets faster.', 'When it REARS UP it is about to charge in a straight line. Get off the red strip.', 'The button SHOVES the friend in front of you onto their backside. Nobody there? You DIVE.', 'Eaten? You come back as a RACCOON. Run into people and press TRIP.', 'The last camper standing wins the round. Three rounds.'],
  phone: 'Stick: run.\nButton: SHOVE a friend, or DIVE (as a raccoon: TRIP).',
  drinks: 'The first one eaten each round drinks 1. Whoever wins the most rounds hands out 2.',
  wins: 'Most rounds survived wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, ROUNDS = Math.max(1, ctx.opt('rounds', 3)), LIMIT = Math.max(10, ctx.opt('round', 90)), L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    const NIGHT = 0x0d1c30, scene = new THREE.Scene(); scene.background = new THREE.Color(NIGHT); scene.fog = new THREE.Fog(NIGHT, 24, 62);
    const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 1, 110);
    // three lights: a cold moon from behind the lake (it rims everybody and throws their shadows at us), a blue fill, the fire.
    // The fire casts no shadow: a point light's shadow draws everything six times
    scene.add(new THREE.HemisphereLight(0x9db8f0, 0x2c3a34, 1.8));
    const moon = new THREE.DirectionalLight(0xa9c4ff, 2.3); moon.position.set(-9, 17, -13); moon.castShadow = L.sh; moon.shadow.mapSize.set(L.map, L.map);
    Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 }); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03; scene.add(moon);
    const fire = new THREE.PointLight(0xff8a3a, 120, 26, 1.45); fire.position.set(0, 2.3, 0.4); scene.add(fire);
    if (!ctx.test) for (const [nm, f] of [['bc-roar', 'kenney-impact/impactSoft_heavy_004.ogg'], ['bc-shove', 'kenney-impact/impactSoft_medium_002.ogg'], ['bc-win', 'kenney-jingles/jingles_PIZZI09.ogg'], ['bc-bonk', 'kenney-impact/impactPlank_medium_002.ogg']]) ctx.sound(nm, f);

    // ----- what stands in the clearing. low: people walk round it, the bear steps over it. tent: a charge flattens it.
    // kind: how many charges it takes (hp) and what is left of it; it stands on its own, not in the merged set, so it can go -----
    const blocks = [{ x: 0, z: 0, r: 0.95, fire: 1 }, { x: -6.6, z: 1.7, r: 1.2, kind: 'rock', hp: 2 }, { x: 6.1, z: 2.7, r: 1.05, kind: 'rock', hp: 2 }, { x: 8.4, z: -1.9, r: 0.45, kind: 'tree', hp: 1 }, { x: -8.6, z: -2.1, r: 0.45, kind: 'tree', hp: 1 }, { x: -2.9, z: 4.4, r: 0.95, kind: 'logs', hp: 1 }, { x: 2.6, z: 1.2, r: 0.5, low: 1 }, { x: 3.4, z: -3.2, r: 0.5, low: 1 }];
    for (const [x, z] of [[-2.3, 0.35], [-2.25, -0.4], [1.0, -2.1], [1.75, -1.75], [0.2, 2.35], [0.95, 2.2]]) blocks.push({ x, z, r: 0.34, low: 1 }); // the log seats, two circles each
    const tents = [{ x: -4.6, z: -5, r: 1.35, tent: 1, h: 0.35, c: 0xf07a2a, d: 0xa8481a }, { x: 6, z: -4.9, r: 1.35, tent: 1, h: -0.4, c: 0x3b8fe6, d: 0x20569a }]; for (const t of tents) { t.up = 1; t.flat = false; blocks.push(t); }
    const loose = blocks.filter(t => t.kind); // (flat: gone, for good or until the next round)
    const inOval = (x, z, k = 0) => (x / (AX + k)) ** 2 + (z / (AZ + k)) ** 2 < 1;

    // ----- the ground: grass, a worn clearing with a scorched middle, a trail out to each side, sand down to the lake -----
    {
      const S = 1024, U = 44, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), k = S / U, px = v => (v + U / 2) * k;
      x.fillStyle = '#2f5136'; x.fillRect(0, 0, S, S);
      const blob = (cx, cz, r, col, a) => { const g = x.createRadialGradient(px(cx), px(cz), 0, px(cx), px(cz), r * k); g.addColorStop(0, col + a + ')'); g.addColorStop(0.6, col + a * 0.75 + ')'); g.addColorStop(1, col + '0)'); x.fillStyle = g; x.fillRect(px(cx - r), px(cz - r), 2 * r * k, 2 * r * k); };
      for (let i = 0; i < 160; i++) blob((rnd() - 0.5) * U, (rnd() - 0.5) * U, 1 + rnd() * 2.6, rnd() < 0.5 ? 'rgba(66,104,58,' : 'rgba(30,60,48,', 0.35);
      for (let i = 0; i < 230; i++) { const a = rnd() * PI * 2, r = Math.sqrt(rnd()) * 0.86; blob(Math.cos(a) * AX * r, Math.sin(a) * AZ * r, 1 + rnd() * 1.6, rnd() < 0.6 ? 'rgba(128,98,66,' : 'rgba(108,84,60,', 0.3); }
      for (const s of [-1, 1]) for (let i = 0; i < 26; i++) blob(s * (AX - 1 + i * 0.5), Math.sin(i * 0.4) * 0.7 + (rnd() - 0.5), 1.1 + rnd() * 0.5, 'rgba(118,90,62,', 0.4);
      for (let i = 0; i < 60; i++) blob((rnd() - 0.5) * 30, -AZ - 1.7 - rnd() * 1.1, 1 + rnd() * 0.7, 'rgba(176,152,110,', 0.5);
      blob(0, 0, 2.3, 'rgba(34,26,22,', 0.85);
      for (let i = 0; i < 5200; i++) { const wx = (rnd() - 0.5) * U, wz = (rnd() - 0.5) * U, dirt = inOval(wx, wz, -0.5); x.fillStyle = dirt ? (rnd() < 0.5 ? 'rgba(58,42,30,.5)' : 'rgba(186,154,112,.4)') : (rnd() < 0.5 ? 'rgba(108,150,84,.5)' : 'rgba(18,40,30,.5)'); const w = 1 + rnd() * 2.5; x.fillRect(px(wx), px(wz), w, dirt ? w : w * 2.2); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(U, U)), keep(new THREE.MeshLambertMaterial({ map: tx }))); g.rotation.x = -PI / 2; g.receiveShadow = true; scene.add(g);
      const far = new THREE.Mesh(keep(new THREE.PlaneGeometry(150, 110)), keep(new THREE.MeshLambertMaterial({ color: 0x1c3a2a }))); far.rotation.x = -PI / 2; far.position.y = -0.06; scene.add(far);
    }
    // the lake: dark at the edges, the moon's road down the middle, and glints that wander on it
    const LZ0 = -AZ - 2.6;
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#20456b'); g.addColorStop(0.7, '#17364f'); g.addColorStop(1, '#2b5560'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 420; i++) { const y = rnd() * 124, w = 6 + (1 - y / 128) * 14, cx = 92 + (rnd() + rnd() + rnd() - 1.5) * (22 + y * 0.12); x.fillStyle = `rgba(214,230,255,${0.12 + rnd() * 0.4})`; x.fillRect(cx - w / 2, y, w * rnd(), 1); }
      for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(150,190,230,${rnd() * 0.16})`; x.fillRect(rnd() * 256, rnd() * 128, 5 + rnd() * 16, 1); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const sh = new THREE.Shape(), W = 17; sh.moveTo(-W, 0); for (let i = 0; i <= 24; i++) { const u = i / 24; sh.lineTo(-W + u * W * 2, Math.sin(u * 9) * 0.35 - Math.pow(Math.abs(u * 2 - 1), 6) * -5); } sh.lineTo(W + 2, 22); sh.lineTo(-W - 2, 22); sh.closePath();
      const geo = keep(new THREE.ShapeGeometry(sh)), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (W * 2 + 4) + 0.5, p.getY(i) / 22);
      const m = new THREE.Mesh(geo, keep(new THREE.MeshBasicMaterial({ map: tx }))); m.rotation.x = -PI / 2; m.position.set(0, 0.02, LZ0); scene.add(m);
    }
    const soft = glowTex(keep), glint = motes(keep, 46, { box: [-12, 0.12, LZ0 - 13, 11, 0.13, LZ0 - 0.8], color: 0xcfe2ff, size: 0.42, wander: 0.25, seed: 21, tex: soft });
    const embers = motes(keep, 34, { box: [-0.5, 0.6, -0.5, 0.5, 5.4, 0.5], color: 0xffa040, size: 0.26, rise: 1.9, wander: 0.6, seed: 11, tex: soft });
    const flies = motes(keep, 44, { box: [-17, 0.5, -11, 17, 2.4, 9], color: 0xd4ff7a, size: 0.5, wander: 0.7, seed: 5, tex: soft });
    scene.add(glint, embers, flies);
    // light lying on the ground: the fire's, a lantern's in each tent, the moon on the shore
    const warmth = pools(keep, [[0, 0, 7.5, 5.8, 0xff7a2a, 0.3], [0, 0, 3, 2.6, 0xffa850, 0.35]], { tex: soft, y: 0.035 }), lamps = pools(keep, tents.map(t => [t.x + Math.sin(t.h) * 1.5, t.z + Math.cos(t.h) * 1.5, 1.9, 1.6, 0xffb060, 0.5]), { tex: soft, y: 0.036 }), glowT = halos(keep, tents.map(t => [t.x + Math.sin(t.h) * 0.9, 0.9, t.z + Math.cos(t.h) * 0.9, 1.6, 0xffb050, 0.4]), { at: [0, 20, 16], tex: soft });
    scene.add(warmth, lamps, glowT); const lampC = [lamps, glowT].map(m => [m.geometry.attributes.color, m.geometry.attributes.color.array.slice()]);
    const lit = () => { for (const [a, full] of lampC) { for (let v = 0; v < full.length; v++) a.array[v] = tents[Math.floor(v / 12)].flat ? 0 : full[v]; a.needsUpdate = true; } }; // a flat tent's lantern is out

    // ----- the set: library models, their flat colours repainted for the night, all merged into one mesh -----
    const setM = keep(new THREE.MeshLambertMaterial({ vertexColors: true })), PAINT = { leafsDark: 0x2c6a4c, leafsGreen: 0x4b8a4a, grass: 0x4f8a4c, woodBarkDark: 0x5a4030, woodBark: 0x7a5236, woodInner: 0xd8b184, woodDark: 0x6a452c, wood: 0xa8754a, stone: 0x8b95a0, dirt: 0x7d828c, dirtDark: 0x6a5240, leafsFall: 0xd8503a, colorYellow: 0xffd25a, colorRed: 0xd8443a, _defaultMat: 0xeee8dc };
    const _c = new THREE.Color(), _o = new THREE.Object3D();
    function paint(geo, m4, hex, k = 1) { // a copy of a shape, moved, in one colour
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.applyMatrix4(m4); const N = g.attributes.position.count, col = new Float32Array(N * 3); _c.set(hex).multiplyScalar(k); for (let i = 0; i < N; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    }
    const place = (x, y, z, s, ry = 0, rx = 0, rz = 0) => { _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); if (Array.isArray(s)) _o.scale.set(...s); else _o.scale.setScalar(s); _o.updateMatrix(); return _o.matrix.clone(); };
    const merged = (geos, sh = true) => { const g = keep(mergeGeometries(geos, false)); geos.forEach(o => o.dispose()); const m = new THREE.Mesh(g, setM); m.castShadow = sh; m.receiveShadow = true; return m; };
    const PINES = ['tree_pineTallA_detailed', 'tree_pineTallB_detailed', 'tree_pineTallC_detailed', 'tree_pineRoundC', 'tree_pineDefaultA', 'tree_pineRoundE'], put = []; // [file, matrix, brightness, whose]
    const add = (f, x, z, s, ry = rnd() * 6.3, o = {}) => put.push([f, place(x, o.y || 0, z, s, ry, o.rx || 0, o.rz || 0), o.k || 1, o.of]); // (of: the thing in the clearing it belongs to)
    const pine = (x, z, s, k = 1) => add(PINES[Math.floor(rnd() * PINES.length)], x, z, s, undefined, { k });
    add(PINES[0], 8.4, -1.9, 3, undefined, { of: loose[2] }); add(PINES[2], -8.6, -2.1, 3.1, undefined, { of: loose[3] }); // the two that stand in the clearing
    for (let i = 0; i < 900 && put.length < 86; i++) { // the woods: both sides and the corners, clear of the trails, the lake and the picture's front edge
      const x = (rnd() - 0.5) * 46, z = -13 + rnd() * 28, side = Math.abs(x); if (inOval(x, z, 1.5) || (side > AX - 1 && Math.abs(z) < 2.3)) continue;
      if (z < -AZ - 1.4 && side < 15.5) continue; if (z > 5 && side < 12.5) continue; if (put.some(p => Math.hypot(p[1].elements[12] - x, p[1].elements[14] - z) < 1.35)) continue;
      pine(x, z, 3.3 + rnd() * 1.7, 0.75 + rnd() * 0.4);
    }
    for (let i = 0; i < 26; i++) pine(-26 + i * 2.1 + rnd(), -29 - rnd() * 4, 4 + rnd() * 2, 0.5); // the far shore
    add('rock_largeC', -6.6, 1.7, 2.3, 0.4, { k: 1.1, of: loose[0] }); add('rock_largeA', 6.1, 2.7, 2.3, 1.2, { k: 1.1, of: loose[1] }); add('rock_smallC', -7.9, 2.7, 2.4); add('rock_smallC', 7.4, 3.3, 2);
    add('log_stackLarge', -2.9, 4.4, 2.9, 1.35, { of: loose[4] }); add('stump_roundDetailed', 3.4, -3.2, 2.7); add('campfire_stones', 0, 0, 3.5, 0); add('campfire_logs', 0, 0, 4.6, 0.4, { y: 0.05 });
    for (const [x, z, a] of [[-2.27, -0.02, 0.03], [1.38, -1.92, 1.15], [0.58, 2.28, 1.75]]) add('log', x, z, 2.5, a);
    add('canoe', -2.6, LZ0 + 0.9, 3.4, 1.2); add('canoe_paddle', -1.2, LZ0 + 1.7, 3, 0.5); add('sign', 10.6, -3.1, 3.4, -0.5); add('mushroom_redGroup', -9.4, 4, 2.6); add('mushroom_redGroup', 5, 6.6, 2.2); add('bed_floor', -8.1, -4.4, 3, 0.9);
    for (let i = 0; i < 5; i++) add('lily_large', 3 + rnd() * 8, LZ0 - 1.5 - rnd() * 5, 2.6);
    for (let i = 0; i < 74; i++) { const a = rnd() * PI * 2, r = 1.02 + rnd() * 0.3, x = Math.cos(a) * (AX + 0.4) * r, z = Math.sin(a) * (AZ + 0.4) * r; if (Math.abs(x) > AX - 1 && Math.abs(z) < 1.8 || z < -AZ - 1.2) continue; add(['plant_bush', 'grass', 'plant_flatTall', 'plant_bushLarge', 'flower_yellowA'][Math.floor(rnd() * 5)], x, z, 2 + rnd() * 1.1); }
    const woodsAt = () => { // everything the code builds itself: the dock, the cooler and its hot dogs, a line of lanterns between the pines
      const B = (w, h, d, x, y, z, hex, ry = 0, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d), o = paint(g, place(x, y, z, 1, ry, rx, rz), hex); g.dispose(); return o; }, a = [];
      for (let i = 0; i < 13; i++) a.push(B(1.9, 0.1, 0.42, 1.2, 0.34, LZ0 + 1.2 - i * 0.5, i % 3 ? 0x8a6a4c : 0x765a40, (rnd() - 0.5) * 0.05)); for (const s of [-1, 1]) for (const z of [0.6, -2, -4.6]) a.push(B(0.18, 0.9, 0.18, 1.2 + s * 0.95, 0.3, LZ0 + z, 0x5a4432));
      a.push(B(1, 0.6, 0.62, 2.6, 0.3, 1.2, 0x2f9be8, 0.4), B(1.04, 0.12, 0.66, 2.6, 0.62, 1.2, 0xf4f4f4, 0.4)); for (let i = 0; i < 3; i++) a.push(B(0.42, 0.1, 0.13, 2.42 + i * 0.17, 0.73, 1.12 + i * 0.1, 0xe8b878, 0.4), B(0.5, 0.09, 0.07, 2.42 + i * 0.17, 0.79, 1.12 + i * 0.1, 0xc23c26, 0.4));
      a.push(B(0.07, 0.8, 0.07, 3.4, 0.95, -3.2, 0x8a5a34, 0, 0, 0.6), B(0.4, 0.22, 0.06, 3.72, 0.72, -3.2, 0xb8c2cc, 0, 0, 0.6)); // the axe in the stump
      return a;
    };
    const stand = (f) => { const t = /tree/.test(f), g = t ? new THREE.ConeGeometry(0.26, 1.5, 6).translate(0, 0.85, 0) : new THREE.IcosahedronGeometry(0.3, 0).translate(0, 0.15, 0); return [[g, t ? 'leafsDark' : 'dirt']]; }; // a file that would not load: a plain shape in its place
    for (const t of loose) { t.geos = []; t.g = new THREE.Group(); t.g.position.set(t.x, 0, t.z); scene.add(t.g); }
    const parts = new Map(), tentsG = tents.map(t => { const g = new THREE.Group(); g.position.set(t.x, 0, t.z); g.rotation.y = t.h; scene.add(g); return g; });
    Promise.all([...new Set([...put.map(p => p[0]), 'tent_detailedOpen'])].map(f => ctx.lib(`kenney-nature/${f}.glb`, { shadows: false }).then(m => {
      const a = []; m.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); a.push([g, o.material.name]); } }); parts.set(f, a);
    }).catch(() => { parts.set(f, stand(f)); }))).then(() => {
      if (!dead) {
        const geos = woodsAt(); for (const [f, m4, k, of] of put) for (const [g, nm] of parts.get(f)) (of ? of.geos : geos).push(paint(g, m4, PAINT[nm] ?? 0x888888, k));
        const set = merged(geos); ctx.ready(set, scene, camera); scene.add(set);
        for (const t of loose) { for (const g of t.geos) g.translate(-t.x, 0, -t.z); const m = merged(t.geos); t.geos = []; ctx.ready(m, scene, camera); t.g.add(m); }
        tents.forEach((t, i) => { const m = merged(parts.get('tent_detailedOpen').map(([g, nm]) => paint(g, place(0, 0, 0, 4), nm === 'colorRed' ? t.c : nm === 'colorRedDark' ? t.d : 0xe8dcc0))); ctx.ready(m, scene, camera); tentsG[i].add(m); });
      }
      for (const a of parts.values()) for (const [g] of a) g.dispose();
    }).catch(e => console.warn('bear camp', e));

    // ----- the fire -----
    const FL = [[0, 0, 1.15, 0xff6a1f], [0.28, 0.12, 0.7, 0xff6a1f], [-0.26, 0.05, 0.75, 0xff6a1f], [0.02, 0.14, 0.85, 0xffa030], [-0.12, 0.2, 0.5, 0xffa030], [0.03, 0.26, 0.5, 0xffe08a]]; // x, z, size, colour
    const flames = new THREE.InstancedMesh(keep(new THREE.ConeGeometry(0.42, 1.5, 7).translate(0, 0.75, 0)), keep(new THREE.MeshBasicMaterial({ fog: false })), FL.length); flames.frustumCulled = false; FL.forEach((f, i) => flames.setColorAt(i, _c.set(f[3]))); scene.add(flames);

    // ----- the bear: fur in rough lumps, a hump, a long snout, legs that walk. It stands 2.4 on all fours, 4.5 reared up -----
    const bear = { x: 0, z: -AZ - 3, h: 0, v: 0, tgt: null, eats: 0, on: false, st: 'stalk', t: 0, next: 4, hid: 0, wise: 0, leap: 0, fast: 0, dx: 0, dz: 1, run: 0, ph: 0, up: 0, open: 0, roll: 0, swipe: 0, lean: 0, g: new THREE.Group() };
    {
      const fur = (r, sx, sy, sz, amp = 0.05, d = 3) => { // a ball pushed about by its own place, so the outline is shaggy
        const o = new THREE.IcosahedronGeometry(r, d); o.deleteAttribute('uv'); o.deleteAttribute('normal'); const g = mergeVertices(o, 1e-4), p = g.attributes.position; o.dispose(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.sin(x * 41 + y * 23) * Math.sin(y * 37 + z * 29) * Math.sin(z * 43 + x * 17), k = 1 + q * amp / r * 1.6; p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz); }
        g.computeVertexNormals(); return g;
      };
      const B = 0x7a4a2a, D = 0x4e2e1a, T1 = 0xb98a5c, K = 0x140e0c, W = 0xf3ead6;
      const tilt = new THREE.Group(), head = new THREE.Group(), jaw = new THREE.Group(), legs = []; tilt.position.set(0, 1.5, -1.05); bear.g.add(tilt);
      const torso = Gp(P(fur(1, 0.98, 0.94, 1.55, 0.07), B, [0, 0.1, 0.95]), P(fur(0.82, 1, 0.9, 1, 0.08), D, [0, 0.62, 1.75]), P(fur(0.96, 1, 0.98, 0.95, 0.07), B, [0, 0.04, 0]), P(fur(0.7, 1, 0.9, 1.7, 0.05), 0x94633c, [0, -0.36, 0.95]), P(fur(0.74, 0.95, 1, 0.9, 0.07), B, [0, 0.3, 2.25]), P(fur(0.2, 1, 1, 1), D, [0, 0.35, -0.95])); tilt.add(torso);
      head.position.set(0, 0.42, 2.75); tilt.add(head);
      const skull = Gp(P(fur(0.66, 1.05, 0.95, 0.98, 0.05), B, [0, 0.05, 0]), P(fur(0.4, 1, 1, 1, 0.05), B, [0.4, -0.12, 0.08]), P(fur(0.4, 1, 1, 1, 0.05), B, [-0.4, -0.12, 0.08]), P(fur(0.34, 1, 0.74, 1.45, 0.02), T1, [0, -0.08, 0.68]), P(new THREE.SphereGeometry(0.15, 10, 8), K, [0, 0.03, 1.12], { s: [1.15, 0.8, 0.8] }));
      for (const s of [-1, 1]) { skull.add(P(fur(0.24, 1, 1, 0.6, 0.03, 2), D, [s * 0.5, 0.6, -0.06]), P(new THREE.SphereGeometry(0.14, 8, 6), T1, [s * 0.5, 0.6, 0.06], { s: [1, 1, 0.5] }), P(new THREE.ConeGeometry(0.05, 0.2, 5), W, [s * 0.17, -0.32, 0.98], { r: [PI, 0, 0] }), P(new THREE.BoxGeometry(0.3, 0.09, 0.14), D, [s * 0.27, 0.36, 0.53], { r: [0.3, 0, -s * 0.38] })); }
      head.add(skull); jaw.position.set(0, -0.26, 0.3); jaw.add(P(fur(0.27, 1, 0.45, 1.5, 0.02), T1, [0, -0.05, 0.36]), P(new THREE.SphereGeometry(0.22, 8, 6), 0xb5303a, [0, 0.03, 0.36], { s: [0.9, 0.3, 1.5] })); for (const s of [-1, 1]) jaw.add(P(new THREE.ConeGeometry(0.045, 0.17, 5), W, [s * 0.15, 0.1, 0.64])); head.add(jaw);
      const leg = (s, front) => { const g = new THREE.Group(), y = front ? 0 : 0.05; g.position.set(s * 0.62, front ? -0.22 : 1.3, front ? 1.8 : -1.1); g.add(P(fur(front ? 0.42 : 0.56, 0.85, 1.35, 1, 0.05), B, [0, -0.3 + y, 0]), P(new THREE.CapsuleGeometry(0.29, 0.5, 4, 9), D, [0, -0.72, 0.03]), P(fur(0.36, 1, 0.6, 1.3, 0.02, 2), D, [0, -1.1, 0.14])); for (const a of [-0.2, -0.07, 0.07, 0.2]) g.add(P(new THREE.ConeGeometry(0.045, 0.22, 5), W, [a, -1.14, 0.62], { r: [PI / 2 + 0.3, 0, 0] })); (front ? tilt : bear.g).add(g); legs.push(g); };
      leg(-1, true); leg(1, true); leg(-1, false); leg(1, false);
      bake(bear.g, [tilt, head, jaw, ...legs], { shadows: true }); Object.assign(bear, { tilt, head, jaw, legs });
      // eyeshine: a trail cam catches a bear's eyes before anything else
      const eyeM = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a, fog: false })), eg = [-1, 1].map(s => new THREE.SphereGeometry(0.1, 8, 6).translate(s * 0.27, 0.2, 0.6)), eyes = new THREE.Mesh(keep(mergeGeometries(eg)), eyeM); eg.forEach(g => g.dispose()); head.add(eyes); bear.eyeM = eyeM;
      bear.shine = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: soft, color: 0xfff27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6, fog: false }))); bear.shine.scale.set(1.7, 0.8, 1); bear.shine.position.set(0, 0.2, 0.75); head.add(bear.shine);
      const st = Array.from({ length: 5 }, (_, i) => new THREE.OctahedronGeometry(0.17).translate(Math.cos(i / 5 * PI * 2) * 0.85, Math.sin(i * 2) * 0.1, Math.sin(i / 5 * PI * 2) * 0.85)); bear.stars = new THREE.Mesh(keep(mergeGeometries(st)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14a, fog: false }))); st.forEach(g => g.dispose()); bear.stars.visible = false; scene.add(bear.stars);
      scene.add(bear.g);
    }
    // the strip a charge will run down: pale chevrons on red, brighter as the moment comes. It shows the ground the bear will
    // really cover, so it stops at the rock that will stop the bear: behind it is safe (lanePut)
    const LANE = RUNLEN + 1.2; let lane;
    {
      const c = document.createElement('canvas'); c.width = 64; c.height = 320; const x = c.getContext('2d'); x.fillStyle = 'rgba(255,30,16,.5)'; x.fillRect(0, 0, 64, 320); x.fillStyle = 'rgba(255,60,40,1)'; x.fillRect(0, 0, 5, 320); x.fillRect(59, 0, 5, 320);
      x.strokeStyle = '#fff0d8'; x.lineWidth = 9; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(13, 312 - i * 46); x.lineTo(32, 290 - i * 46); x.lineTo(51, 312 - i * 46); x.stroke(); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; lane = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.4, LANE).rotateX(-PI / 2).rotateY(PI).translate(0, 0, LANE / 2)), keep(new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0, depthWrite: false, fog: false }))); lane.position.y = 0.05; lane.renderOrder = 1; lane.visible = false; scene.add(lane);
    }

    // ----- dust, dirt, smoke: one pool of little lumps -----
    const NP = 90, puffs = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), keep(new THREE.MeshLambertMaterial({ emissive: 0x20242c })), NP), Pf = Array.from({ length: NP }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, t: 0, d: 1, s: 0, g: 0 })), DUST = new THREE.Color(0x9a7c5a), WHITE = new THREE.Color(0xf4efe6), ROCKC = new THREE.Color(), ASH = new THREE.Color(0xffa040); let pi = 0;
    puffs.frustumCulled = false; for (let i = 0; i < NP; i++) puffs.setColorAt(i, DUST); scene.add(puffs);
    function puff(x, y, z, k, sp, s, col = DUST, up = 1.5, g = 0) { for (let i = 0; i < k; i++) { const p = Pf[pi], a = Math.random() * PI * 2, v = sp * (0.4 + Math.random() * 0.6); p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v; p.vy = up * (0.4 + Math.random()); p.t = 0; p.d = 0.45 + Math.random() * 0.4; p.s = s * (0.6 + Math.random() * 0.7); p.g = g; puffs.setColorAt(pi, col); pi = (pi + 1) % NP; } puffs.instanceColor.needsUpdate = true; }

    // ----- the campers: a flashlight beam and a ring each (light and paint on the ground, one draw call for all of them) -----
    const beams = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(3, 18, -0.4, 0.8).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xfff0c0, map: glowTex(keep, { falloff: 1.2 }), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })), n);
    const rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.6, 0.8, 28).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, fog: false })), n); beams.frustumCulled = rings.frustumCulled = false; rings.renderOrder = 1; scene.add(beams, rings);
    const coonG = () => bake(Gp(P(new THREE.SphereGeometry(0.3, 12, 9), 0x8d9096, [0, 0.32, 0], { s: [1, 0.85, 1.4] }), P(new THREE.SphereGeometry(0.23, 12, 9), 0xa6a9ae, [0, 0.46, 0.42]), P(new THREE.BoxGeometry(0.42, 0.1, 0.12), 0x15161a, [0, 0.5, 0.56]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xe8e8e8, [0, 0.4, 0.6]), P(new THREE.SphereGeometry(0.05, 6, 5), 0x111111, [0, 0.43, 0.7]), ...[-1, 1].flatMap(s => [P(new THREE.SphereGeometry(0.04, 6, 5), 0xffffff, [s * 0.1, 0.51, 0.62]), P(new THREE.ConeGeometry(0.08, 0.17, 5), 0x6a6d72, [s * 0.14, 0.7, 0.36]), P(new THREE.SphereGeometry(0.08, 6, 5), 0x2a2b30, [s * 0.18, 0.07, 0.24]), P(new THREE.SphereGeometry(0.08, 6, 5), 0x2a2b30, [s * 0.18, 0.07, -0.22])]), ...[0, 1, 2, 3, 4].map(i => P(new THREE.CylinderGeometry(0.11 - i * 0.01, 0.11 - i * 0.01, 0.14, 8), i % 2 ? 0x24252a : 0xa6a9ae, [0, 0.42 + i * 0.06, -0.45 - i * 0.12], { r: [PI / 2 - 0.5, 0, 0] }))), [], { shadows: true });
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(1.35);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.y = ch.height + 0.42; ch.root.add(tag);
      const coon = new THREE.Group(); coon.add(coonG()); coon.scale.setScalar(1.5); const ctag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.1 }); ctag.position.y = 1.15; coon.add(ctag); coon.visible = false; scene.add(coon, ch.root);
      const warn = ctx.nameTag('!!', '#FF3B30', { scale: 1.6 }); warn.position.y = ch.height + 0.95; warn.visible = false; ch.root.add(warn);
      return { seat, ch, coon, ctag, warn, col: new THREE.Color(ctx.color(seat)), x: 0, z: 0, h: 0, vx: 0, vz: 0, out: false, stun: 0, up: 0, wind: 0, rh: 0, cool: 0, want: 0, act: 0, dive: 0, ddx: 0, ddz: 1, fly: 0, fx: 0, fz: 0, tx: 0, tz: 0, hop: 0, step: 0, wins: 0, first: 0, eaten: 0, shoves: 0, botA: rnd() * 6, nerve: 0.25 + rnd() * 0.45, b: { x: 0, y: 0, press: false } };
    });

    // ----- the camcorder -----
    hud.innerHTML = `<div class="rec"><i></i>REC</div><div class="stamp"></div><div class="batt"><b></b></div><div class="mode">NIGHT MODE · CAM 2</div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}">${c.seat.name}<b></b></span>`).join('')}</div><div class="say"></div><div class="claw"><i></i><i></i><i></i></div>`;
    const el = { stamp: hud.querySelector('.stamp'), say: hud.querySelector('.say'), batt: hud.querySelector('.batt b'), claw: hud.querySelector('.claw'), roster: [...hud.querySelectorAll('.roster span')] };
    let hot = null; const mark = c => { if (c === hot) return; const tell = (o, msg) => { if (o && !o.out) ctx.status(o.seat, { msg }); }; tell(hot, `ROUND ${round} OF ${ROUNDS}`); hot = c; tell(hot, 'IT WANTS YOU'); el.roster.forEach((e, i) => e.classList.toggle('hot', Cs[i] === hot)); }; // whose turn it is to run: on their phone and in the list
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('out', c.out); e.querySelector('b').textContent = (c.out ? ' 🦝' : '') + (c.wins ? ' ' + '★'.repeat(c.wins) : ''); });

    let T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, firstOut = null, shake = 0, beatT = 0, growlT = 0, slow = 0, stamp = -1;
    const RED = new THREE.Color(0xff2a2a), EYE = new THREE.Color(0xfff27a), RAGE = new THREE.Color(0xff3020);
    const G = { scene, camera, done: false, results: [], headline: '', Cs, bear, tents, stands: loose, restand: () => restand(), get phase() { return phase; }, get round() { return round; } };
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dist = (ax, az, bx, bz) => { const x = ax - bx, z = az - bz; return Math.sqrt(x * x + z * z); };
    const roar = (v = 1) => { ctx.sfx(ctx.hasSound('bc-roar') ? 'bc-roar' : 'thud', v, 0.6); ctx.tone({ type: 'sawtooth', f0: 125, f1: 52, dur: 0.8, vol: 0.18 * v }); ctx.noise({ dur: 0.6, vol: 0.12 * v, f: 420 }); };

    const humanScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Run', buttons: [{ label: 'SHOVE', sub: 'a friend in front · nobody there: DIVE' }] });
    function restand() { // everything the bear broke stands again
      for (const t of tents) { t.flat = false; t.up = 1; }
      for (const t of loose) { t.flat = false; t.hp = t.kind === 'rock' ? 2 : 1; t.v = null; t.jolt = 0; t.g.visible = true; t.g.position.set(t.x, 0, t.z); t.g.rotation.set(0, 0, 0); t.g.scale.set(1, 1, 1); } lit(); layStones();
    }
    function startRound() {
      round++; phase = 'intro'; pt = ctx.test ? 1 : 3; tR = 0; firstOut = null; lane.visible = false; slow = 0; mark(null);
      Cs.forEach((c, i) => { const a = i / n * PI * 2 + 0.3; Object.assign(c, { x: Math.cos(a) * 4, z: Math.sin(a) * 3.3, h: a, vx: 0, vz: 0, out: false, stun: 0, up: 0, wind: 0, rh: a, cool: 0, want: 0, act: 0, dive: 0, fly: 0, hop: 0 }); c.ch.root.visible = true; c.coon.visible = false; c.ctag.visible = true; c.ch.st.move = 'stand'; c.ch.st.spin = 0; c.warn.visible = false; humanScreen(c); ctx.status(c.seat, { msg: `ROUND ${round} OF ${ROUNDS}` }); });
      restand(); way.t = 0;
      const s = rnd() < 0.5 ? -1 : 1; Object.assign(bear, { x: s * (AX + 3), z: (rnd() - 0.5) * 3, h: -s * PI / 2, v: 0, tgt: null, eats: 0, on: false, st: 'watch', t: 0, next: 4.5, hid: 0, wise: 0, leap: 0, fast: 0, up: 0, open: 0, roll: 0, swipe: 0, lean: 0 }); // it comes up one of the two trails
      roster(); say(round === 1 ? 'SOMETHING IS IN THE TREES' : `ROUND ${round}. IT IS STILL HUNGRY.`); ctx.banner(`ROUND ${round}`, 'do not be the closest one', ctx.test ? 0.8 : 2.4);
    }
    function eat(c) { // a swipe, and they fly: they land across the camp as a raccoon
      c.out = true; c.eaten++; c.stun = c.dive = 0; c.warn.visible = false; c.fly = FLY; c.fx = c.x; c.fz = c.z;
      const a = Math.atan2(c.x - bear.x, c.z - bear.z) + (Math.random() - 0.5) * 0.9; c.tx = c.x + Math.sin(a) * 5.5; c.tz = c.z + Math.cos(a) * 5.5; const q = Math.sqrt((c.tx / (AX - 0.6)) ** 2 + (c.tz / (AZ - 0.6)) ** 2); if (q > 1) { c.tx /= q; c.tz /= q; }
      if (!firstOut) { firstOut = c; c.first++; }
      bear.eats++; bear.st = 'eat'; bear.t = 1.35; bear.swipe = 1; bear.v = 0; bear.tgt = null; bear.next = Math.max(bear.next, 2); lane.visible = false; shake = 0.9; slow = 0.22; roar(); ctx.sfx('thud', 0.9); ctx.vibrate(c.seat, 500); puff(c.x, 0.7, c.z, 10, 3.5, 0.2);
      el.claw.classList.remove('on'); void el.claw.offsetWidth; el.claw.classList.add('on'); say(pickOf(SAY.eat(c.seat.name))); roster();
      ctx.screen(c.seat, { kind: 'stick', hint: 'You are a raccoon now', buttons: [{ label: 'TRIP', sub: 'run into a camper' }] }); ctx.status(c.seat, { msg: 'RACCOON' });
    }
    function endRound() {
      const left = Cs.filter(c => !c.out); phase = 'over'; hot = null; for (const c of Cs) c.ctag.visible = false; pt = ctx.test ? 1.2 : 3.4; lane.visible = false;
      for (const c of left) { c.wins++; c.dive = c.stun = c.act = 0; c.ch.st.spin = 0; c.ch.st.move = 'cheer'; }
      ctx.banner(left.length ? `${left.map(c => c.seat.name).join(' & ')} SURVIVED` : 'THE BEAR ATE EVERYONE', firstOut ? `${firstOut.seat.name} went first: that is a sip` : '', pt);
      ctx.sfx(ctx.hasSound('bc-win') ? 'bc-win' : 'ding', 0.8); roster(); bear.on = false;
      for (const c of Cs) { c.warn.visible = false; ctx.screen(c.seat, { kind: 'wait', title: c.out ? 'Eaten' : 'You survived', body: c === firstOut ? 'You went first. Drink.' : c.out ? 'Mmm. Crunchy.' : 'For now.' }); }
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.wins)), top = Cs.filter(c => c.wins === best && best > 0);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: c.first, give: top.includes(c) ? 2 : 0, win: top.includes(c), note: top.includes(c) ? `Survived ${c.wins} round${c.wins === 1 ? '' : 's'}` : c.first ? `Eaten first ${c.first}×` : c.eaten ? `Eaten ${c.eaten}×` : 'Never eaten' }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} outran ${top.length > 1 ? 'everyone' : 'their friends'}` : 'The bear won';
      G.done = true;
    }
    // how far a camper is off the bear's line (to its left or right) and how far down it
    const offX = c => (c.x - bear.x) * bear.dz - (c.z - bear.z) * bear.dx, offD = c => (c.x - bear.x) * bear.dx + (c.z - bear.z) * bear.dz;
    // bots: keep away from the bear, get off its strip when it rears up, and shove anyone between them and it
    function bot(c) {
      const o = c.b; o.press = false;
      if (c.out) { let h = null, hd = 99; for (const q of Cs) if (!q.out) { const d = dist(q.x, q.z, c.x, c.z); if (d < hd) { hd = d; h = q; } } if (!h) { o.x = o.y = 0; return o; } o.x = (h.x - c.x) / (hd || 1); o.y = -(h.z - c.z) / (hd || 1); o.press = hd < 1.1 && Math.random() < 0.1; return o; }
      let ax = c.x - bear.x, az = c.z - bear.z; const bd = Math.sqrt(ax * ax + az * az) || 1; ax /= bd; az /= bd;
      if (bear.st === 'rear' && bear.t < REAR * (1 - c.nerve) || bear.st === 'charge') { const s = offX(c), d = offD(c); if (d > -1 && d < RUNLEN + 2 && Math.abs(s) < 2.3) { const k = s >= 0 ? 1 : -1; o.x = bear.dz * k; o.y = bear.dx * k; o.press = bear.st === 'charge' && d < 6 && Math.random() < c.nerve * 0.12; return o; } }
      const sw = Math.sin(T * 0.7 + c.botA); let mx = ax * 0.8 - az * sw * 0.6, mz = az * 0.8 + ax * sw * 0.6; const ex = c.x / AX, ez = c.z / AZ, r = Math.sqrt(ex * ex + ez * ez); if (r > 0.78) { mx -= ex / r * 1.1; mz -= ez / r * 1.1; }
      let near = false; for (const q of Cs) if (q !== c && !q.out && dist(q.x, q.z, c.x, c.z) < 1.3) near = true;
      const m = (Math.sqrt(mx * mx + mz * mz) || 1) * (bd > 7 ? 2 : 1); o.x = mx / m; o.y = -mz / m; o.press = near && bd < 5 && Math.random() < 0.06; return o;
    }
    // push a circle out of whatever stands there and keep it in the clearing; answers what it hit
    function circleOut(o, r, big) {
      let hit = null;
      for (const t of blocks) { if (big && (t.low || t.fire && bear.wise && bear.st === 'charge') || t.flat) continue; const dx = o.x - t.x, dz = o.z - t.z, m = t.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2); o.x = t.x + dx / d * m; o.z = t.z + dz / d * m; hit = t; } }
      const q = Math.sqrt((o.x / AX) ** 2 + (o.z / AZ) ** 2); if (q > 1) { o.x /= q; o.z /= q; } return hit;
    }
    const caught = (c, r) => { const hx = Math.sin(bear.h), hz = Math.cos(bear.h), dx = c.x - bear.x, dz = c.z - bear.z, k = clamp(dx * hx + dz * hz, 0, 1.9), ex = dx - hx * k, ez = dz - hz * k; return ex * ex + ez * ez < r * r; };
    const shoveAt = c => { const fx = Math.sin(c.h), fz = Math.cos(c.h); let v = null, vd = 1.6; for (const o of Cs) if (o !== c && !o.out) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.sqrt(dx * dx + dz * dz); if (d < vd && dx * fx + dz * fz > 0) { v = o; vd = d; } } return v; };

    // ----- the bear's way round what stands in the clearing: a ring of stepping stones round each thing, joined where it can walk
    // straight from one to the next. It heads for the camper if the way is open, else for the first stone of the shortest way.
    const BODY = 0.8, stones = []; let links = [], far = new Float32Array(0), seen = new Uint8Array(0);
    function open(ax, az, bx, bz, pad, from = 0) { // nothing within `pad` of the straight line (from: it may be standing closer than that to something already)
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6;
      for (const t of blocks) {
        if (t.low || t.flat) continue; let m = t.r + pad; if (from) { const d = dist(ax, az, t.x, t.z) - 0.03; if (d < m) m = d; }
        const k = clamp(((t.x - ax) * dx + (t.z - az) * dz) / l2, 0, 1), ex = ax + dx * k - t.x, ez = az + dz * k - t.z; if (ex * ex + ez * ez < m * m) return false;
      }
      return true;
    }
    function layStones() { // (again when a tent goes down: there is a new way through)
      stones.length = 0;
      for (const t of blocks) if (!t.low && !t.flat) for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, x = t.x + Math.sin(a) * (t.r + BODY + 0.35), z = t.z + Math.cos(a) * (t.r + BODY + 0.35); if (inOval(x, z, -0.1) && open(x, z, x, z, BODY + 0.05)) stones.push({ x, z }); }
      links = stones.map((a, i) => stones.flatMap((b, j) => j !== i && open(a.x, a.z, b.x, b.z, BODY) ? [[j, dist(a.x, a.z, b.x, b.z)]] : [])); far = new Float32Array(stones.length); seen = new Uint8Array(stones.length);
    }
    const way = { x: 0, z: 0, t: 0, straight: true };
    function findWay(c) {
      const B = bear; way.x = c.x; way.z = c.z; way.straight = open(B.x, B.z, c.x, c.z, 0.45, 1); if (way.straight) return;
      for (let i = 0; i < stones.length; i++) { const s = stones[i]; seen[i] = 0; far[i] = open(s.x, s.z, c.x, c.z, 0.45) ? dist(s.x, s.z, c.x, c.z) : 1e9; }
      for (;;) { let at = -1, m = 1e9; for (let i = 0; i < stones.length; i++) if (!seen[i] && far[i] < m) { m = far[i]; at = i; } if (at < 0) break; seen[at] = 1; for (const [j, d] of links[at]) if (m + d < far[j]) far[j] = m + d; }
      let best = null, bd = 1e9; for (let i = 0; i < stones.length; i++) { const s = stones[i], d = dist(B.x, B.z, s.x, s.z); if (d < 0.35 || far[i] + d >= bd) continue; const k = far[i] + d + Math.abs(wrap(Math.atan2(s.x - B.x, s.z - B.z) - B.h)) * 0.5; if (k < bd && open(B.x, B.z, s.x, s.z, BODY, 1)) { bd = k; best = s; } } // (turning round costs it something, so it does not dither between left and right)
      if (best) { way.x = best.x; way.z = best.z; }
    }

    function hunt(dt) { // the bear's turn: walk, rear up, charge, see stars, eat
      const B = bear; B.t -= dt; B.next -= dt;
      const top = Math.min(6.2, 2.3 + tR * 0.045 + B.eats * 0.22); // starts slower than a camper (4.6), catches up in under a minute
      if (B.st === 'watch') { B.v = 0; if (B.t <= 0) B.st = 'stalk'; return; }
      if (tR > 6 && !B.fast && top > 4.6) { B.fast = 1; say(SAY.fast[0]); }
      if (B.st === 'eat' || B.st === 'dizzy') { B.v *= 1 - Math.min(1, dt * 9); const q = Math.hypot(B.x, B.z); if (B.st === 'eat' && q < 1.8) { B.x += (q > 0.01 ? B.x / q : B.dx) * dt * 3; B.z += (q > 0.01 ? B.z / q : B.dz) * dt * 3; } // (it does not eat sitting in the fire)
        if (B.t <= 0) B.st = 'stalk'; return; }
      if (B.st === 'charge') {
        B.v += (Math.min(14, 11 + tR * 0.05) - B.v) * Math.min(1, dt * 9); const step = B.v * dt, k = Math.max(1, Math.ceil(step / 0.3)); B.run += step;
        for (let i = 0; i < k; i++) {
          B.x += B.dx * step / k; B.z += B.dz * step / k; const px = B.x, pz = B.z, hit = circleOut(B, 0.75, true);
          for (const c of Cs) if (!c.out && caught(c, c.dive > 0 ? 0.95 : 1.2)) { eat(c); return; }
          if (hit && hit.tent) { hit.flat = true; lit(); layStones(); shake = 0.7; puff(hit.x, 0.8, hit.z, 16, 4, 0.22, WHITE, 3, 5); say(pickOf(SAY.tent)); ctx.sfx('thud', 0.9); ctx.noise({ dur: 0.35, vol: 0.16, f: 900 }); }
          else if (hit) { B.st = 'dizzy'; B.t = 1.7; B.v = 0; B.next = 3; shake = 1; puff(B.x + B.dx * 1.2, 0.9, B.z + B.dz * 1.2, 12, 3.6, 0.2, hit.fire ? ASH : DUST, 3, 5); say(pickOf(hit.fire ? SAY.fire : SAY.rock)); if (hit.fire) B.wise = 1; else if (hit.kind) smash(hit, B.dx, B.dz); ctx.sfx(ctx.hasSound('bc-bonk') ? 'bc-bonk' : 'thud', 1, 0.7); ctx.tone({ type: 'triangle', f0: 520, f1: 180, dur: 0.5, vol: 0.12 }); return; }
          else if (dist(px, pz, B.x, B.z) > 0.02) B.run = RUNLEN; // the edge of the clearing: it skids
        }
        if (B.wise && !B.leap && Math.hypot(B.x, B.z) < 2) { B.leap = 1; say(pickOf(SAY.jump)); puff(0, 0.6, 0, 14, 3, 0.16, ASH, 4, 4); ctx.noise({ dur: 0.4, vol: 0.14, f: 900 }); }
        if (Math.random() < dt * 26) puff(B.x - B.dx * 1.2, 0.2, B.z - B.dz * 1.2, 1, 1.4, 0.26);
        if (B.run >= RUNLEN && !(B.wise && Math.hypot(B.x, B.z) < 1.8)) { B.leap = 0; B.st = 'stalk'; B.v = 1; puff(B.x, 0.2, B.z, 6, 2.6, 0.26); } return;
      }
      // it goes for the closest camper (it is lazy, it sticks with a choice for a bit)
      if (!B.tgt || B.tgt.out || (B.st === 'stalk' && Math.random() < dt * 0.8)) {
        const was = B.tgt; let bd = 1e9; B.tgt = null; for (const c of Cs) if (!c.out) { const d = dist(c.x, c.z, B.x, B.z) - (c === was ? (B.hid > 4 ? -4 : 1.2) : 0); if (d < bd) { bd = d; B.tgt = c; } }
        if (B.tgt && B.tgt !== was) { B.hid = 0; way.t = 0; ctx.vibrate(B.tgt.seat, 60); if (was && growlT <= 0) { growlT = 1.2; ctx.tone({ type: 'sawtooth', f0: 98, f1: 66, dur: 0.38, vol: 0.07 }); } } // (a low growl when it picks somebody new)
      }
      const c = B.tgt; if (!c) return; const dx = c.x - B.x, dz = c.z - B.z, d = Math.sqrt(dx * dx + dz * dz) || 1, turn = wrap(Math.atan2(dx, dz) - B.h);
      if (B.st === 'rear') { // up on its hind legs: it keeps turning after you until just before it goes
        B.v = 0; if (B.t > LOCK) { B.h += clamp(turn, -dt * 4, dt * 4); B.dx = Math.sin(B.h); B.dz = Math.cos(B.h); }
        if (B.t <= 0) { B.st = 'charge'; B.v = 5; B.run = 0; B.next = Math.max(2.4, 5 - tR * 0.04); shake = Math.max(shake, 0.45); puff(B.x, 0.2, B.z, 8, 3, 0.28); ctx.noise({ dur: 0.3, vol: 0.16, f: 300 }); } return;
      }
      // somebody who keeps a rock between them and it: it walks faster and faster, tries a charge anyway (the rock wins), and in the end takes whoever else is near
      B.hid = way.straight ? Math.max(0, B.hid - dt * 2) : Math.min(6, B.hid + dt);
      if (B.next <= 0 && d > 2.6 && d < 10 && Math.abs(turn) < (B.hid > 2 ? 2 : 0.6) && inOval(B.x, B.z, 0.1) && (B.hid > 2 || open(B.x, B.z, c.x, c.z, 0.5, 1))) { B.st = 'rear'; B.t = REAR; B.dx = Math.sin(B.h); B.dz = Math.cos(B.h); shake = Math.max(shake, 0.35); roar(0.9); ctx.vibrate(c.seat, 220); return; }
      if ((way.t -= dt) <= 0) { way.t = 0.1; findWay(c); } else if (way.straight) { way.x = c.x; way.z = c.z; }
      const veer = wrap(Math.atan2(way.x - B.x, way.z - B.z) - B.h), pace = (top + Math.min(2.4, Math.max(0, B.hid - 1) * 0.6)) * clamp(1.25 - Math.abs(veer) * 0.55, 0.4, 1); // it slows to turn sharply, so it comes round a rock instead of swinging wide
      B.h += clamp(veer * 7, -4, 4) * dt; B.v += (pace - B.v) * Math.min(1, dt * (pace < B.v ? 6 : 2.8)); B.x += Math.sin(B.h) * B.v * dt; B.z += Math.cos(B.h) * B.v * dt;
      if (inOval(B.x, B.z, 0.2)) circleOut(B, BODY, true);
      if (caught(c, 1)) eat(c); else for (const o of Cs) if (!o.out && caught(o, 0.95)) { eat(o); break; }
    }
    function lanePut() { // how far this charge can go: to the first thing that stops it, or the edge of the clearing, or its breath
      const B = bear; let far = RUNLEN;
      for (const t of blocks) { if (t.low || t.flat || t.tent || t.fire && B.wise) continue; const along = (t.x - B.x) * B.dx + (t.z - B.z) * B.dz, side = (t.x - B.x) * B.dz - (t.z - B.z) * B.dx, m = t.r + 0.75; if (along > 0 && Math.abs(side) < m) far = Math.min(far, along - Math.sqrt(m * m - side * side)); }
      const a = (B.dx / AX) ** 2 + (B.dz / AZ) ** 2, b = B.x * B.dx / AX ** 2 + B.z * B.dz / AZ ** 2, c = (B.x / AX) ** 2 + (B.z / AZ) ** 2 - 1, q = b * b - a * c; if (q > 0) far = Math.min(far, Math.max(0, (Math.sqrt(q) - b) / a));
      const k = Math.max(1.2, far + 1.2) / LANE; lane.position.set(B.x + B.dx * 1.2, 0.05, B.z + B.dz * 1.2); lane.rotation.y = B.h; lane.scale.z = k; lane.material.map.repeat.y = k;
    }
    // a charge met something that stands on its own: a rock cracks and then breaks up, a tree or the logs go flying at once
    function smash(t, dx, dz) {
      t.hp--; t.jolt = 1; ROCKC.set(t.kind === 'rock' ? 0x8b95a0 : 0x7a5236);
      if (t.hp > 0) { puff(t.x, 1, t.z, 10, 3, 0.2, ROCKC, 3, 6); return; }
      t.flat = true; layStones(); say(pickOf(SAY.smash[t.kind])); puff(t.x, 1, t.z, t.kind === 'rock' ? 26 : 12, 5, t.kind === 'rock' ? 0.42 : 0.24, ROCKC, 5, 9); ctx.noise({ dur: 0.45, vol: 0.2, f: t.kind === 'rock' ? 500 : 1300 });
      if (t.kind === 'rock') t.g.visible = false; else t.v = { x: dx * 11, y: 9, z: dz * 11, a: 0 };
    }
    function stepLoose(dt) {
      for (const t of loose) {
        if (t.v) { const v = t.v; v.y -= 20 * dt; v.a += dt * 5; t.g.position.x += v.x * dt; t.g.position.y += v.y * dt; t.g.position.z += v.z * dt; t.g.rotation.set(v.z * v.a * 0.09, 0, -v.x * v.a * 0.09); if (t.g.position.y < -1.5) { t.v = null; t.g.visible = false; puff(t.g.position.x, 0.3, t.g.position.z, 8, 2.5, 0.3); } }
        else if (t.jolt > 0) { t.jolt = Math.max(0, t.jolt - dt * 3); t.g.rotation.z = Math.sin(t.jolt * 30) * 0.12 * t.jolt; const k = 0.86 + 0.14 * t.jolt; t.g.scale.set(1, k, 1); }
      }
    }
    function poseBear(dt) {
      const B = bear, e = Math.min(1, dt * 9), rear = B.st === 'rear' || (B.st === 'watch' && phase === 'hunt'), over = phase === 'over'; B.ph += B.v * dt * (B.st === 'charge' ? 0.95 : 1.55);
      B.up += ((rear ? 1 : B.st === 'dizzy' ? 0.42 : over ? 0.5 : 0) - B.up) * Math.min(1, dt * (rear ? 9 : 7)); B.open += ((rear || B.st === 'eat' ? 1 : B.st === 'charge' ? 0.7 : 0.12) - B.open) * e; B.swipe = Math.max(0, B.swipe - dt * 2.4); B.lean += ((B.st === 'charge' ? 1 : 0) - B.lean) * e;
      const s = Math.sin(B.ph), s2 = Math.sin(B.ph + 0.9), amp = Math.min(0.75, B.v * 0.17), gal = B.lean, shiver = rear ? Math.sin(T * 46) * 0.03 : 0, sw = Math.sin(B.swipe * PI);
      B.g.position.set(B.x, Math.abs(gal > 0.5 ? s : Math.sin(B.ph * 2) * 0.4) * Math.min(0.35, B.v * 0.028) + (B.wise && B.st === 'charge' ? Math.max(0, 1 - (B.x * B.x + B.z * B.z) / 7) * 1.7 : 0), B.z); B.g.rotation.set(0, B.h + sw * 0.5, B.st === 'dizzy' ? Math.sin(T * 5) * 0.06 : 0);
      B.tilt.rotation.set(-1.02 * B.up + s * 0.14 * gal + shiver, 0, Math.sin(B.ph) * 0.05 * (1 - gal)); B.head.rotation.set(0.72 * B.up + 0.1 + Math.sin(B.ph * 2) * 0.04 - 0.3 * B.open * (1 - B.up) + (B.st === 'eat' ? Math.sin(T * 17) * 0.14 : 0), B.st === 'eat' ? Math.sin(T * 11) * 0.3 : Math.sin(T * 1.3) * 0.12, B.st === 'dizzy' ? Math.sin(T * 6) * 0.35 : 0); B.jaw.rotation.x = 0.06 + B.open * 0.62;
      const wave = rear ? Math.sin(T * 13) * 0.25 : 0; B.legs[0].rotation.x = (gal > 0.5 ? -s : s) * amp - 0.5 * B.up - wave; B.legs[1].rotation.x = (gal > 0.5 ? -s2 : -s) * amp - 0.5 * B.up + wave - sw * 1.7; B.legs[2].rotation.x = (gal > 0.5 ? s2 : -s) * amp; B.legs[3].rotation.x = s * amp; B.legs[1].rotation.z = -sw * 0.5;
      B.eyeM.color.copy(EYE).lerp(RAGE, B.st === 'charge' || rear ? 1 : clamp((B.v - 3.4) / 2.6, 0, 1)); B.shine.material.color.copy(B.eyeM.color);
      B.stars.visible = B.st === 'dizzy'; if (B.stars.visible) { B.stars.position.set(B.x + Math.sin(B.h) * 1.1, 3.5, B.z + Math.cos(B.h) * 1.1); B.stars.rotation.y = T * 4; }
      lane.visible = B.st === 'rear' && phase === 'hunt'; if (lane.visible) { const k = 1 - B.t / REAR; lanePut(); lane.material.opacity = (0.5 + 0.5 * k) * (B.t < LOCK ? 0.8 + 0.2 * Math.sin(T * 40) : 1); }
      if (Math.floor(B.ph / PI) !== B.foot) { B.foot = Math.floor(B.ph / PI); if (phase === 'hunt' && B.v > 0.5) { const k = clamp((B.v - 2.3) / 6, 0, 1); ctx.tone({ type: 'sine', f0: 58, f1: 34, dur: 0.1, vol: 0.05 + k * 0.09 }); ctx.noise({ dur: 0.05, vol: 0.02 + k * 0.04, f: 320 }); if (B.v > 3) puff(B.x, 0.15, B.z, 1, 0.8, 0.2); if (B.st === 'charge') shake = Math.max(shake, 0.22); } } // a thud a stride: you hear it gaining
    }
    function stepCamper(c, dt, hunting) {
      const k = ctx.ctl(c.seat), b = c.seat.bot && hunting ? bot(c) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, m = Math.min(1, Math.sqrt(sx * sx + sy * sy)), st = c.ch.st;
      c.cool -= dt; c.want -= dt; c.act -= dt; c.up -= dt; c.wind -= dt; c.hop = Math.max(0, c.hop - dt * 4); if (b ? b.press : k.pressed(0)) c.want = 0.25; // a press a hair early still counts
      if (c.fly > 0) { c.fly -= dt; if (c.fly <= 0) { c.x = c.tx; c.z = c.tz; c.vx = c.vz = 0; c.ch.root.visible = false; c.ch.st.spin = 0; c.coon.visible = true; c.hop = 1; circleOut(c, 0.35); puff(c.x, 0.4, c.z, 12, 2.6, 0.26, WHITE); ctx.tone({ type: 'square', f0: 500, f1: 1100, dur: 0.12, vol: 0.06 }); } return; }
      if (!hunting) { c.vx = c.vz = 0; c.dive = 0; return; }
      if (c.out) { // raccoon: fast, low, trips people
        c.x += sx * 5.8 * dt; c.z -= sy * 5.8 * dt; circleOut(c, 0.35); c.step = m > 0.2 ? 1 : 0; if (m > 0.2) c.h = Math.atan2(sx, -sy);
        if (c.want > 0 && c.cool <= 0) { c.want = 0; c.cool = 0.5; c.hop = 1; ctx.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.06, vol: 0.04 }); let h = null; for (const o of Cs) if (!o.out && o.stun <= 0 && o.up <= 0 && dist(o.x, o.z, c.x, c.z) < 1.2) { h = o; break; } if (h) { h.stun = 1; h.dive = 0; h.ch.st.spin = 0; c.cool = 3; puff(h.x, 0.3, h.z, 7, 2, 0.18); ctx.vibrate(h.seat, 120); ctx.vibrate(c.seat, 60); say(pickOf(SAY.trip(c.seat.name, h.seat.name))); ctx.tone({ type: 'square', f0: 900, f1: 400, dur: 0.12, vol: 0.08 }); } }
        return;
      }
      if (c.stun > 0) { c.stun -= dt; if (c.stun <= 0) c.up = UPT; st.move = 'sit'; st.spin = 0; const f = 1 - Math.min(1, dt * 5); c.vx *= f; c.vz *= f; }
      else if (c.dive > 0) { c.dive -= dt; const u = 1 - c.dive / DIVE; st.move = 'tumble'; st.spin = u * PI * 2; const v = 10.5 * (1 - u * 0.5); c.vx = c.ddx * v; c.vz = c.ddz * v; if (c.dive <= 0) { st.spin = 0; st.squash = 1; c.wind = WINDED; c.vx *= 0.35; c.vz *= 0.35; } }
      else {
        const a = Math.min(1, dt * 14), top = c.wind > 0 ? 1.6 : 4.6; c.vx += (sx * top - c.vx) * a; c.vz += (-sy * top - c.vz) * a; if (m > 0.15) c.h = Math.atan2(sx, -sy);
        if (c.act > 0) { st.move = 'swing'; st.swingT = 1 - c.act / 0.28; } else { st.move = m > 0.15 ? 'run' : c === bear.tgt ? 'panic' : 'stand'; st.rate = 13; }
        if (m > 0.6 && (c.step -= dt) <= 0) { c.step = 0.24; puff(c.x, 0.1, c.z, 1, 0.5, 0.1, DUST, 0.8); }
        if (c.want > 0 && c.cool <= 0) {
          c.want = 0; const v = shoveAt(c);
          if (v) { const fx = Math.sin(c.h), fz = Math.cos(c.h); c.cool = 1.1; c.act = 0.28; st.squash = 0.6; const down = v.up <= 0 && v.stun <= 0, push = down ? 8 : 5; if (down) v.stun = NAP; v.dive = 0; v.ch.st.squash = 1; v.vx = fx * push; v.vz = fz * push; if (down) v.h = Math.atan2(-fx, -fz); c.shoves++; puff(v.x, 0.8, v.z, 8, 2.6, 0.16, WHITE); shake = Math.max(shake, 0.25); ctx.vibrate(v.seat, 150); ctx.vibrate(c.seat, 40); if (down) say(pickOf(SAY.shove(c.seat.name, v.seat.name))); ctx.sfx(ctx.hasSound('bc-shove') ? 'bc-shove' : 'thud', 0.8); }
          else { c.dive = DIVE; c.cool = 1.3; if (m > 0.15) { c.ddx = sx / m; c.ddz = -sy / m; } else { c.ddx = Math.sin(c.h); c.ddz = Math.cos(c.h); } const q = Math.sqrt(c.ddx * c.ddx + c.ddz * c.ddz) || 1; c.ddx /= q; c.ddz /= q; c.h = Math.atan2(c.ddx, c.ddz); puff(c.x, 0.2, c.z, 5, 1.8, 0.16); ctx.noise({ dur: 0.16, vol: 0.09, f: 1500 }); }
        }
      }
      c.x += c.vx * dt; c.z += c.vz * dt; bearOut(c); circleOut(c, RAD);
    }
    function bearOut(c) { // while it is busy (up on its hind legs, eating, seeing stars) nobody walks through it
      const B = bear; if (B.st === 'stalk' || B.st === 'charge') return; const hx = Math.sin(B.h), hz = Math.cos(B.h), k = clamp((c.x - B.x) * hx + (c.z - B.z) * hz, 0, B.st === 'rear' || B.st === 'watch' ? 0.3 : 1.7), dx = c.x - B.x - hx * k, dz = c.z - B.z - hz * k, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 1.25 && d > 1e-4) { c.x += dx / d * (1.25 - d); c.z += dz / d * (1.25 - d); }
    }

    // The camera looks down at 50 degrees and stands as close as it can with everybody still in, and the bear, in the picture.
    const shot = framer(camera, { pitch: 0.9, side: 0.78, top: 0.76, bottom: 0.84, out: 5, into: 1.5, pan: 3.4 });
    function film(dt) {
      shot.clear(); const over = phase === 'over';
      for (const c of Cs) if (!c.out) { shot.add(c.x, 0, c.z); shot.add(c.x, 3.3, c.z); } else if (c.fly > 0 && !over) { const u = 1 - c.fly / FLY; shot.add(c.fx + (c.tx - c.fx) * u, 1, c.fz + (c.tz - c.fz) * u); }
      if (!over || !shot.count) { const q = Math.max(1, Math.sqrt((bear.x / (AX + 1)) ** 2 + (bear.z / (AZ + 1)) ** 2)); shot.add(bear.x / q, 0, bear.z / q); shot.add(bear.x / q, 2.6 + bear.up * 2, bear.z / q); }
      shake = Math.max(0, shake - dt * 2); const one = over && Cs.filter(c => !c.out); if (over) shot.aim(dt, one.length === 1 ? { near: 13.5, far: 20, shake, fx: one[0].x, fz: one[0].z - 3.2 } : { near: 13.5, far: 20, shake }); // (the winner stands under the words, not behind them)
      else shot.aim(dt, { near: 13.5, far: 30, cx: 5, cz0: -3.2, cz1: 2.4, shake });
    }

    G.update = dt0 => {
      let dt = dt0; if (slow > 0) { slow -= dt0; dt = dt0 * 0.25; } // a catch lands in slow motion for a blink
      T += dt; pt -= dt0;
      _o.rotation.set(0, 0, 0); FL.forEach(([x, z, s], i) => { const q = x * 40; _o.position.set(x, 0.12, z); _o.scale.set(s * (0.9 + Math.sin(T * 7 + q) * 0.12), s * (0.85 + Math.sin(T * 11 + q) * 0.2 + Math.random() * 0.1), s); _o.updateMatrix(); flames.setMatrixAt(i, _o.matrix); }); flames.instanceMatrix.needsUpdate = true;
      fire.intensity = 112 + Math.sin(T * 13) * 12 + Math.sin(T * 7.3) * 10; warmth.material.opacity = 0.9 + Math.sin(T * 9) * 0.1; embers.userData.step(dt); flies.userData.step(dt); glint.userData.step(dt);
      const secs = Math.floor(T); if (secs !== stamp) { stamp = secs; el.stamp.textContent = `DEC 14 · 11:${String(47 + Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')} PM`; el.batt.style.width = Math.max(8, 100 - T * 0.4) + '%'; }
      if (sayT > 0 && (sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'hunt'; bear.on = true; bear.t = 1; ctx.banner('RUN', '', 0.8); say(pickOf(SAY.start)); shake = 0.6; roar(); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else { startRound(); } } }
      const hunting = phase === 'hunt'; if (hunting) { tR += dt; growlT -= dt; hunt(dt); for (const c of Cs) c.warn.visible = c === bear.tgt && !c.out; mark(bear.tgt); } stepLoose(dt);
      for (const c of Cs) stepCamper(c, dt, hunting);
      // campers push each other apart
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Cs[i], b = Cs[j]; if (a.out || b.out) continue; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 < RAD * RAD * 4 && d2 > 1e-6) { const d = Math.sqrt(d2), p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // raccoons do not stand in each other, and make room for whoever is left once it is over
      for (let i = 0; i < n; i++) { const a = Cs[i]; if (!a.out || a.fly > 0) continue; for (let j = 0; j < n; j++) { const b = Cs[j]; if (j === i || b.out && (b.fly > 0 || j < i) || !b.out && phase !== 'over') continue; const dx = a.x - b.x || 0.01, dz = a.z - b.z, m = b.out ? 1.1 : 2.4, d = Math.sqrt(dx * dx + dz * dz); if (d < m && d > 1e-4) { const p = Math.min(m - d, dt * 5) * (b.out ? 0.5 : 1); a.x += dx / d * p; a.z += dz / d * p; if (b.out) { b.x -= dx / d * p; b.z -= dz / d * p; } } } if (phase === 'over' && a.hop <= 0 && Math.random() < dt * 1.5) a.hop = 1; }
      if (hunting) { let left = 0; for (const c of Cs) if (!c.out) left++; if (left <= (n > 1 ? 1 : 0) || tR >= LIMIT) endRound(); }
      if (phase !== 'hunt' && bear.st !== 'watch') { bear.v = 0; if (bear.st === 'rear' || bear.st === 'charge') bear.st = 'stalk'; if (phase === 'over' && bear.st === 'eat') { bear.t -= dt; if (bear.t <= 0) bear.st = 'stalk'; } }
      poseBear(dt);
      Cs.forEach((c, i) => {
        const hot = c === bear.tgt && hunting, on = !c.out || c.fly <= 0;
        if (c.fly > 0) { const u = 1 - c.fly / FLY; c.ch.root.position.set(c.fx + (c.tx - c.fx) * u, Math.sin(u * PI) * 3.4, c.fz + (c.tz - c.fz) * u); c.ch.st.move = 'tumble'; c.ch.st.spin = u * PI * 4; c.ch.update(T, dt); }
        else if (c.out) { c.coon.position.set(c.x, Math.sin(Math.min(1, c.hop) * PI) * 0.7 + (c.step ? Math.abs(Math.sin(T * 15 + i)) * 0.12 : 0), c.z); c.rh += wrap(c.h - c.rh) * Math.min(1, dt * 18); c.coon.rotation.set(0, c.rh, c.step ? Math.sin(T * 15 + i) * 0.14 : 0); }
        else { c.ch.root.position.set(c.x, 0, c.z); c.rh += wrap(c.h - c.rh) * Math.min(1, dt * 18); c.ch.root.rotation.y = c.rh; c.ch.update(T, dt); }
        _o.rotation.set(0, c.rh - PI / 2, 0); _o.position.set(c.x + Math.sin(c.rh) * 0.4, 0.045, c.z + Math.cos(c.rh) * 0.4); _o.scale.setScalar(c.out ? 0.0001 : 1); _o.updateMatrix(); beams.setMatrixAt(i, _o.matrix);
        // the bear's pick: its ring throbs red
        _o.rotation.set(0, 0, 0); _o.position.set(c.x, 0.055, c.z); _o.scale.setScalar(!on ? 0.0001 : c.out ? 0.8 : hot ? 1.1 + Math.abs(Math.sin(T * 7)) * 0.4 : 1); _o.updateMatrix(); rings.setMatrixAt(i, _o.matrix); rings.setColorAt(i, hot ? RED : c.col);
      });
      beams.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true;
      tents.forEach((t, i) => { t.up += ((t.flat ? 0.09 : 1) - t.up) * Math.min(1, dt * 11); tentsG[i].scale.set(1 + (1 - t.up) * 0.25, t.up, 1 + (1 - t.up) * 0.2); });
      _o.rotation.set(0, 0, 0); for (let i = 0; i < NP; i++) { const p = Pf[i]; if (p.t < p.d) { p.t += dt; p.vy -= (1.5 + p.g) * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.vx *= 1 - dt * 2; p.vz *= 1 - dt * 2; } const u = p.t / p.d; _o.position.set(p.x, p.y, p.z); _o.scale.setScalar(u < 1 ? p.s * Math.sin(Math.min(1, u * 0.85 + 0.15) * PI) + 0.001 : 0.0001); _o.updateMatrix(); puffs.setMatrixAt(i, _o.matrix); } puffs.instanceMatrix.needsUpdate = true;
      // a heartbeat when it is right behind someone: faster the closer it gets
      if (hunting && bear.tgt && bear.st === 'stalk') { const d = dist(bear.tgt.x, bear.tgt.z, bear.x, bear.z); if (d < 5) { beatT -= dt; if (beatT <= 0) { beatT = 0.24 + d * 0.11; ctx.tone({ type: 'sine', f0: 70, f1: 42, dur: 0.12, vol: 0.16 }); if (!bear.tgt.seat.bot) ctx.vibrate(bear.tgt.seat, 35); } } }
      if (phase !== 'over' && Math.random() < dt * 2.5) ctx.noise({ dur: 0.025, vol: 0.012 + Math.random() * 0.016, f: 2400 + Math.random() * 2600 }); // the fire crackles
      film(dt0);
    };
    G.dispose = () => { dead = true; for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); for (const m of [beams, rings, puffs, flames]) m.dispose(); parts.clear(); };
    startRound(); film(0); shot.cam.d += 7; // the first picture: everybody round the fire, from a little further off
    return G;
  },
};
