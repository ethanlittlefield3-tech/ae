// ---------- BATTLE: two drunk space navies, one keg, three (or four) admirals a side ----------
// A top-down space battle on one TV. The crew splits into the RED EYES and the BLUE MOONS. Every admiral commands a
// different kind of fleet: a DREADNOUGHT (one huge slow ship with a mega beam), a CARRIER (a mother ship and a cloud of
// fighters), a WOLF PACK of four fast destroyers (homing torpedoes), and with four a side, three FRIGATES (a shield
// bubble that fixes friends). Fleets shoot by themselves; an admiral only steers, picks the moment for the SPECIAL and
// BOOSTs. Empty admiral chairs are flown by the computer, so it is always a full fleet against a full fleet.
// The beam stops at an asteroid (so rocks are cover) and does not reach the other station from a fleet's own end.
// Win: blow up the other team's station. In the middle floats the last keg in the galaxy: park more ships next to it
// than they do and it fills; full, it fires the KEG CANNON down the middle into their station.
// No physics engine: circles, a few sums, and instanced meshes (one draw call per kind of ship).
import * as THREE from 'three';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { glowTex } from '../dress.js';
import { softPuffs } from '../puffs.js';

const PI = Math.PI, TAU = PI * 2, AX = 54, AZ = 28, SX = 47;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const wrapA = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const TEAMS = [
  { name: 'RED EYES', short: 'RED', col: '#FF4A3D', hull: 0xf0523f, bolt: 0xff7a5a, dark: '#2a0806' },
  { name: 'BLUE MOONS', short: 'BLUE', col: '#3FA0FF', hull: 0x3d92ff, bolt: 0x6ad0ff, dark: '#06122a' },
];
// what each kind of ship is: hit points, size (a circle), guns, how much it counts at the keg
const TYPES = {
  dread: { hp: 700, r: 3.4, n: 2, dmg: 14, rate: 1.05, rng: 17, w: 2, cap: 2 },
  carrier: { hp: 600, r: 3, n: 1, dmg: 12, rate: 1, rng: 12, w: 1.5, cap: 2 },
  destroyer: { hp: 150, r: 1.4, n: 1, dmg: 7, rate: 0.45, rng: 13, w: 1, cap: 8 },
  frigate: { hp: 190, r: 1.7, n: 1, dmg: 10, rate: 0.55, rng: 15, w: 1, cap: 6 },
  fighter: { hp: 18, r: 0.6, n: 1, dmg: 3.6, rate: 0.45, rng: 6, w: 0.2, cap: 32 },
};
// what each admiral flies. o: where each ship sits in the formation (forward, right)
const ROLES = {
  dread: { name: 'DREADNOUGHT', nick: 'THE BIG BOY', sp: 5, turn: 1.15, special: 'MEGA BEAM', sub: 'aim the nose, then fire', cd: 15, ships: [['dread', 0, 0]], scale: 2.2, deck: 1.75 },
  carrier: { name: 'CARRIER', nick: 'MOTHER HEN', sp: 6.2, turn: 1.5, special: 'SCRAMBLE', sub: 'every fighter, angry', cd: 14, ships: [['carrier', 0, 0]], scale: 1.9, deck: 0.95 },
  wolves: { name: 'DESTROYERS', nick: 'THE WOLF PACK', sp: 9.5, turn: 2.6, special: 'TORPEDOES', sub: 'two each, they chase', cd: 10, ships: [['destroyer', 1.6, 0], ['destroyer', -1.6, -3], ['destroyer', -1.6, 3], ['destroyer', -4.4, 0]], scale: 1.5, deck: 0.7 },
  shield: { name: 'FRIGATES', nick: 'THE HALL MONITORS', sp: 7.5, turn: 2, special: 'BUBBLE', sub: 'shield and fix friends', cd: 16, ships: [['frigate', 0, 0], ['frigate', -3, -3.4], ['frigate', -3, 3.4]], scale: 1.6, deck: 0.85 },
};
const ROLE_ORDER = ['dread', 'carrier', 'wolves', 'shield'];
const AI_NAMES = ['AUTOPILOT', 'DESIGNATED DRIVER', 'THE INTERN', 'SPACE GRANDPA', 'CPT. SOBER', 'SOME GUY', 'THE ROOMBA', 'MOM'];
const FIGHTERS = 8, FIGHTERS_MAX = 16, BOOST_T = 1.6, BOOST_CD = 6, BOOST_K = 2.1, BEAM_LEN = 56, BEAM_CHARGE = 1.1, BEAM_DMG = 240, BEAM_SHIP = 170, BEAM_HELP = 0.1;
const BUBBLE_R = 11, BUBBLE_T = 6, KEG_R = 11, KEG_FILL = 14, KEG_LOCK = 8, KEG_DMG = 650, KEG_SHIP = 240, REGEN_R = 18;
const SAY = {
  start: ['FOR THE KEG', 'ALL HANDS TO BATTLE STATIONS', 'NOBODY TOUCH THE KEG BUT US', 'SPACE IS LOUD TONIGHT'],
  wipe: (k, v) => [`${k} SANK ${v}'S WHOLE FLEET`, `${v} IS SPACE DUST`, `${v}'S FLEET WENT TO THE BIG BAR IN THE SKY`, `${k} DELETED ${v}`],
  kegged: v => [`${v} GOT KEGGED`, `${v} STOOD ON THE MIDDLE LINE`, `${v} TOOK A KEG TO THE FACE`],
  wipe0: v => [`${v} IS SPACE DUST`, `${v} FLEW INTO A TURRET`, `${v}'S FLEET POPPED`],
  beam: (k, n) => [`${k} PARKED A MEGA BEAM ON ${n} SHIPS`, `${k} COOKED ${n} SHIPS AT ONCE`, `${k}: ${n} WITH ONE BEAM`],
  keg: t => [`THE ${t} TAPPED THE KEG`, `KEG CANNON: ${t}`, `THE ${t} ARE POURING`],
  low: t => [`THE ${t} STATION IS ON FIRE`, `${t} STATION: MAYDAY`, `${t} STATION IS LEAKING`],
};

export default {
  id: 'battle', title: 'BATTLE', color: '#5AE0FF', phoneBg: '#050A14', music: 'battle', musicVol: 0.42,
  tagline: 'Two navies. One keg. Every admiral is drunk.',
  tags: ['Space battle', 'Team vs team', 'Blow up their station'],
  story: 'Somewhere past the moon there is one keg left in the whole galaxy, and two navies of idiots want it. Split into the RED EYES and the BLUE MOONS. Every admiral gets a different fleet: a dreadnought with a mega beam, a carrier full of angry little fighters, a pack of fast destroyers with torpedoes. Hold the keg and it fires itself at their station. Blow their station up and the keg is yours.',
  how: ['Two teams. Each admiral commands a different fleet. Your ships shoot by themselves: you steer.', 'Stick: fly your fleet (big ships turn slow). SPECIAL: your fleet\'s big move. BOOST: burn the engines.', 'Park more ships by the keg than they do: it fills, then the KEG CANNON fires down the middle into their station.', 'Fleet sunk? It is rebuilt at your station in a few seconds. Ships next to your own station get fixed.', 'Blow up their station to win. If time runs out, the healthier station wins.'],
  phone: 'Stick: fly your fleet.\nSPECIAL: your fleet\'s big move.\nBOOST: go fast for a moment.',
  drinks: 'The losing team drinks 2 each. Every time your fleet is sunk, 1 more (2 at most). Winners hand out 1 each; whoever did the most damage hands out 3.',
  wins: 'The team that blows up the other station wins (or has the healthier station when time runs out).',

  create(ctx) {
    const { players, hud, THREE: _T } = ctx; void _T;
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), R = rng(seed * 13 + 7);
    const LIMIT = Math.max(20, ctx.opt('btt', 240)), HPK = clamp(ctx.opt('bthp', 1), 0.05, 5), RESPAWN = clamp(ctx.opt('btres', 8), 0.5, 30), INTRO = ctx.test ? 1 : 4.2;
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03050b);
    const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 1, 600);
    scene.add(new THREE.HemisphereLight(0xd8e4ff, 0x2a2436, 2.1));
    const sun = new THREE.DirectionalLight(0xfff2e0, 2.8); sun.position.set(-30, 60, 25); scene.add(sun, sun.target);
    if (!ctx.test) for (const [nm, f] of [['bt-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['bt-boom2', 'kenney-scifi/explosionCrunch_003.ogg'], ['bt-big', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['bt-big2', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['bt-shield', 'kenney-scifi/forceField_000.ogg'], ['bt-hit', 'kenney-scifi/impactMetal_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, g = 1, r = 1, alt = 'thud') => ctx.sfx(ctx.hasSound(nm) ? nm : alt, g, r);

    // everything that glows is a soft round card. The camera never turns, so a card is built already facing it: two triangles,
    // no sums a frame (the sparks and booms were little solid balls, which read as beads)
    const TILT = Math.atan2(90, 46.5), VIEW = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)), card3 = s => new THREE.PlaneGeometry(s, s).rotateX(-TILT);
    const GLOW = glowTex(keep, { size: 64, falloff: 1.7 });

    // ================= the backdrop: a nebula far below, stars, a tactical grid, the arena's edge =================
    {
      // clouds of gas from layered noise: red on the red side, violet in the middle, blue on the blue side, dark lanes through it
      const NW = 384, NH = 192, c = document.createElement('canvas'); c.width = NW; c.height = NH; const x = c.getContext('2d'), r = rng(seed + 3), img = x.createImageData(NW, NH);
      const lat = Array.from({ length: 64 * 64 }, () => r()), at = (i, j) => lat[(j & 63) * 64 + (i & 63)], sm = t => t * t * (3 - 2 * t);
      const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = sm(u - i), b = sm(v - j), p = at(i, j) + (at(i + 1, j) - at(i, j)) * a, q = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * a; return p + (q - p) * b; };
      const fbm = (u, v) => { let s = 0, a = 0.5; for (let o = 0; o < 5; o++) { s += noise(u, v) * a; u = u * 2.03 + 7.1; v = v * 2.03 + 3.7; a *= 0.5; } return s; };
      for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
        const u = i / NW, w = j / NH * 0.5, warp = fbm(u * 5 + 9, w * 5 + 2), n = fbm(u * 6 + warp * 1.8, w * 6 + warp * 1.4), lane = fbm(u * 9 + 31, w * 9 + 17), side = (u - 0.5) * 2;
        const g = Math.pow(clamp((n - 0.36) * 2.3, 0, 1), 1.7) * clamp(1.5 - lane * 1.6, 0.15, 1), rd = clamp(-side * 1.5 + 0.35, 0, 1), bl = clamp(side * 1.5 + 0.35, 0, 1), md = 1 - Math.abs(side) * 0.8, o = (j * NW + i) * 4;
        img.data[o] = 6 + g * (92 * rd + 44 * md + 6 * bl); img.data[o + 1] = 8 + g * (20 * rd + 20 * md + 56 * bl); img.data[o + 2] = 18 + g * (34 * rd + 78 * md + 112 * bl); img.data[o + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      // light round the stations and the keg, painted into the sky where the camera sees it behind them (no see-through layers to draw)
      x.globalCompositeOperation = 'lighter'; for (const [wx, rad, col] of [[-SX, 34, '216,40,30'], [SX, 34, '24,84,200'], [0, 25, '150,86,18']]) { const px = (wx * 150 / 90 / 300 + 0.5) * NW, py = ((50 - 50 * 150 / 90 + 8) / 150 + 0.5) * NH, pr = rad / 300 * NW, g = x.createRadialGradient(px, py, 0, px, py, pr); for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, `rgba(${col},${(0.8 * Math.pow(1 - k / 6, 1.8)).toFixed(3)})`); x.fillStyle = g; x.fillRect(px - pr, py - pr, pr * 2, pr * 2); }
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
      const neb = new THREE.Mesh(keep(new THREE.PlaneGeometry(300, 150)), keep(new THREE.MeshBasicMaterial({ map: t, depthWrite: false }))); neb.rotation.x = -PI / 2; neb.position.set(0, -60, -8); neb.renderOrder = -3; scene.add(neb);
      // stars are soft and mostly faint: hard white squares looked like shots
      const NS = 620, p = new Float32Array(NS * 3), sc = new Float32Array(NS * 3);
      for (let i = 0; i < NS; i++) { p[i * 3] = (r() - 0.5) * 300; p[i * 3 + 1] = -24 - r() * 32; p[i * 3 + 2] = (r() - 0.5) * 170; const w = 0.12 + 0.88 * Math.pow(r(), 3.5), tint = r(); sc[i * 3] = w * (tint < 0.25 ? 1 : 0.8); sc[i * 3 + 1] = w * 0.88; sc[i * 3 + 2] = w * (tint > 0.6 ? 1 : 0.8); }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(sc, 3));
      const stars = new THREE.Points(g, keep(new THREE.PointsMaterial({ size: 1.5, map: GLOW, vertexColors: true, sizeAttenuation: true, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }))); stars.renderOrder = -2; scene.add(stars);
      const grid = new THREE.GridHelper(120, 30, 0x1d4a5c, 0x0e2230); grid.position.y = -1.2; grid.scale.z = 0.5; grid.material.transparent = true; grid.material.opacity = 0.4; keep(grid.geometry); keep(grid.material); scene.add(grid);
      // the arena's edge: corner brackets and a faint frame
      const e = [], L = 7, bx = AX + 2, bz = AZ + 2;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) e.push(sx * bx, -1, sz * bz, sx * (bx - L), -1, sz * bz, sx * bx, -1, sz * bz, sx * bx, -1, sz * (bz - L));
      for (let k = -1; k <= 1; k += 2) for (let x0 = -bx + L + 2; x0 < bx - L - 2; x0 += 4) e.push(x0, -1, k * bz, x0 + 1.6, -1, k * bz);
      const eg = keep(new THREE.BufferGeometry()); eg.setAttribute('position', new THREE.Float32BufferAttribute(e, 3));
      scene.add(new THREE.LineSegments(eg, keep(new THREE.LineBasicMaterial({ color: 0x5ae0ff, transparent: true, opacity: 0.55 }))));
    }

    // ================= shapes: every kind of ship is two instanced meshes, a hull in the team's colour and glowing trim in the admiral's =================
    const hullM = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 }));
    const trimM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    // the stations and the keg are plain meshes: their own copies, since one material drawn both instanced and plain makes three
    // work its shader out again at every switch, every frame
    const hullP = keep(hullM.clone()), trimP = keep(trimM.clone());
    const geoOf = parts => { const g = new THREE.Group(); parts.forEach(p => g.add(p)); bake(g, [], { shadows: false }); const m = g.children.find(c => c.userData.baked); return keep(m.geometry); };
    const B = (x, y, z) => new THREE.BoxGeometry(x, y, z), C = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s), Co = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
    const rz = [0, 0, -PI / 2]; // a cylinder or cone pointing forward (+x)
    const W1 = 0xffffff, G1 = 0xd8d8d8, G2 = 0x9a9a9a, G3 = 0x5a5a5a;
    const SHAPES = {
      dread: [
        [P(B(7.2, 1.1, 2.6), G1, [-0.6, 0.55, 0]), P(Co(1.35, 2.6, 4), G1, [4.2, 0.55, 0], { r: [PI / 4, 0, -PI / 2], s: [1, 1, 0.7] }), P(B(5.4, 0.7, 3.6), G2, [-1.2, 0.2, 0]), P(B(2, 1.4, 1.4), G1, [-1.6, 1.6, 0]), P(B(1.1, 0.5, 1.9), G2, [-1.7, 2.45, 0]),
          P(C(0.55, 0.65, 0.45), G3, [1.6, 1.3, 0]), P(B(1.6, 0.22, 0.22), G3, [2.4, 1.38, -0.18]), P(B(1.6, 0.22, 0.22), G3, [2.4, 1.38, 0.18]), P(C(0.55, 0.65, 0.45), G3, [-3.4, 1.3, 0]), P(B(1.6, 0.22, 0.22), G3, [-2.6, 1.38, 0]), P(B(1.5, 0.9, 1.2), G2, [-4.6, 0.55, -1.4]), P(B(1.5, 0.9, 1.2), G2, [-4.6, 0.55, 1.4]),
          P(B(2.6, 0.5, 0.7), G1, [1, 0.45, -1.75]), P(B(2.6, 0.5, 0.7), G1, [1, 0.45, 1.75]), P(Co(0.35, 1, 4), G2, [2.8, 0.45, -1.75], { r: rz }), P(Co(0.35, 1, 4), G2, [2.8, 0.45, 1.75], { r: rz }), P(B(3.4, 0.1, 0.5), G3, [-0.2, 1.14, -0.75]), P(B(3.4, 0.1, 0.5), G3, [-0.2, 1.14, 0.75]), P(B(0.3, 0.9, 0.12), G3, [-4.6, 1.3, -1.4]), P(B(0.3, 0.9, 0.12), G3, [-4.6, 1.3, 1.4]), P(C(0.07, 0.07, 1.3, 5), G3, [-2.1, 3.2, 0.6]), P(C(0.3, 0.45, 0.9, 8), G3, [4.6, 0.62, 0], { r: rz })],
        [P(C(0.42, 0.42, 0.3, 10), W1, [-5.45, 0.55, -1.4], { r: rz }), P(C(0.42, 0.42, 0.3, 10), W1, [-5.45, 0.55, 1.4], { r: rz }), P(C(0.55, 0.55, 0.3, 10), W1, [-4.3, 0.6, 0], { r: rz }), P(B(6, 0.12, 0.12), W1, [-0.6, 0.85, 1.32]), P(B(6, 0.12, 0.12), W1, [-0.6, 0.85, -1.32]), P(B(0.9, 0.16, 1.7), W1, [-1.7, 2.5, 0]), P(C(0.24, 0.24, 0.2, 8), W1, [5.1, 0.62, 0], { r: rz }), P(B(0.3, 0.1, 0.3), W1, [1.9, 0.75, -1.75]), P(B(0.3, 0.1, 0.3), W1, [1.9, 0.75, 1.75])]],
      carrier: [
        [P(B(7, 0.45, 3.4), G1, [0, 0.8, 0]), P(B(6.2, 0.9, 2.4), G2, [-0.2, 0.25, 0]), P(Co(1.2, 1.6, 4), G2, [3.6, 0.3, 0], { r: [PI / 4, 0, -PI / 2], s: [1, 1, 0.6] }), P(B(1.4, 1.5, 0.8), G1, [-0.6, 1.7, 1.25]), P(B(0.6, 0.5, 0.5), G3, [-0.6, 2.6, 1.25]), P(B(1.8, 0.8, 1), G2, [-3.6, 0.5, -0.9]), P(B(1.8, 0.8, 1), G2, [-3.6, 0.5, 0.9]),
          P(B(4.6, 0.5, 0.5), G1, [0.2, 0.45, -1.9]), P(B(4.6, 0.5, 0.5), G1, [0.2, 0.45, 1.9]), P(B(6.4, 0.04, 1.5), G3, [0.1, 1.04, -0.55]), P(B(1.1, 0.04, 0.8), G2, [-2.4, 1.07, -0.55]), P(B(1.1, 0.04, 0.8), G2, [1.6, 1.07, -0.55]), P(C(0.4, 0.12, 0.16, 10), G3, [-0.9, 2.62, 1.25]), P(C(0.05, 0.05, 1, 5), G3, [-0.3, 3, 1.4])],
        [P(B(5.6, 0.06, 0.18), W1, [0.3, 1.05, 0]), P(B(0.5, 0.06, 0.5), W1, [3.1, 1.05, 0]), P(C(0.36, 0.36, 0.3, 10), W1, [-4.55, 0.5, -0.9], { r: rz }), P(C(0.36, 0.36, 0.3, 10), W1, [-4.55, 0.5, 0.9], { r: rz }), P(B(0.3, 0.3, 0.84), W1, [-0.2, 1.75, 1.25]), ...[-2.4, -1.2, 0, 1.2, 2.4].flatMap(x => [P(B(0.3, 0.06, 0.1), W1, [x, 1.05, -1.5]), P(B(0.3, 0.06, 0.1), W1, [x, 0.74, 2.1])])]],
      destroyer: [
        [P(Co(0.75, 3.4, 4), G1, [0.2, 0.4, 0], { r: [PI / 4, 0, -PI / 2], s: [1, 1, 0.55] }), P(B(1.3, 0.55, 2.2), G2, [-1, 0.3, 0]), P(B(0.8, 0.5, 0.5), G1, [-0.6, 0.85, 0]), P(B(1.5, 0.22, 0.3), G1, [-0.7, 0.35, -1.15]), P(B(1.5, 0.22, 0.3), G1, [-0.7, 0.35, 1.15]), P(B(0.7, 0.5, 0.08), G3, [-1.5, 0.85, 0]), P(C(0.1, 0.1, 1, 6), G3, [0.5, 0.35, -1.15], { r: rz }), P(C(0.1, 0.1, 1, 6), G3, [0.5, 0.35, 1.15], { r: rz })],
        [P(C(0.22, 0.22, 0.2, 8), W1, [-1.7, 0.3, -0.7], { r: rz }), P(C(0.22, 0.22, 0.2, 8), W1, [-1.7, 0.3, 0.7], { r: rz }), P(B(1.6, 0.06, 0.08), W1, [0.4, 0.62, 0])]],
      frigate: [
        [P(C(0.9, 1.1, 2.8, 10), G1, [0, 0.55, 0], { r: rz }), P(B(2.2, 0.3, 2.8), G2, [-0.5, 0.35, 0]), P(C(0.6, 0.15, 0.25, 12), G3, [0.4, 1.4, 0]), P(B(0.12, 0.5, 0.12), G3, [0.4, 1.15, 0]), P(C(0.95, 0.95, 0.3, 10), G3, [0.7, 0.55, 0], { r: rz }), P(C(0.4, 0.5, 1.4, 8), G2, [-0.6, 0.4, -1.4], { r: rz }), P(C(0.4, 0.5, 1.4, 8), G2, [-0.6, 0.4, 1.4], { r: rz })],
        [P(C(0.5, 0.5, 0.2, 10), W1, [-1.5, 0.55, 0], { r: rz }), P(C(0.15, 0.15, 0.2, 8), W1, [0.4, 1.58, 0]), P(B(0.12, 0.1, 2.6), W1, [-0.5, 0.52, 0])]],
      fighter: [
        [P(Co(0.3, 1.1, 4), G1, [0.1, 0.2, 0], { r: [PI / 4, 0, -PI / 2], s: [1, 1, 0.5] }), P(B(0.5, 0.08, 1.1), G2, [-0.25, 0.2, 0])],
        [P(B(0.16, 0.16, 0.3), W1, [-0.5, 0.2, 0])]],
    };
    const INST = {};
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), CL = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [k, [h, t]] of Object.entries(SHAPES)) {
      const cap = TYPES[k].cap, hull = new THREE.InstancedMesh(geoOf(h), hullM, cap), trim = new THREE.InstancedMesh(geoOf(t), trimM, cap);
      for (let i = 0; i < cap; i++) { hull.setMatrixAt(i, ZERO); trim.setMatrixAt(i, ZERO); hull.setColorAt(i, CL.set(0xffffff)); trim.setColorAt(i, CL); }
      hull.frustumCulled = trim.frustumCulled = false; scene.add(hull, trim); INST[k] = { hull, trim, n: 0 };
    }

    // ================= the stations: one at each end, two meshes each =================
    const ST = TEAMS.map((tm, t) => {
      const sx = t ? SX : -SX, dir = t ? -1 : 1, tc = new THREE.Color(tm.hull), dk = tc.clone().multiplyScalar(0.45), lt = tc.clone().lerp(new THREE.Color(0xffffff), 0.35);
      // a hub, a ring of modules round it, four spokes, sun panels behind. The ring turns; the guns stand still on it and swing at what they shoot
      const hp = [P(C(3.2, 3.8, 2.2, 16), 0x9aa2b0, [0, 0.7, 0]), P(C(3.35, 3.35, 0.35, 16), 0x4a505c, [0, 1.7, 0]), P(new THREE.SphereGeometry(2.6, 20, 8, 0, TAU, 0, PI / 2), lt, [0, 1.9, 0], { s: [1, 0.8, 1] }), P(C(0.5, 1, 2.6, 8), 0x6a707c, [0, 4.6, 0]), P(C(1.1, 0.3, 0.45, 14), 0xc8ccd4, [0, 6, 0]), P(new THREE.TorusGeometry(6.2, 0.4, 8, 40), 0x6a707c, [0, 1, 0], { r: [PI / 2, 0, 0] })];
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12; hp.push(P(B(1.5, 1.2, 2.3), i % 2 ? lt : tc, [Math.cos(a) * 6.2, 1, Math.sin(a) * 6.2], { r: [0, -a, 0] }), P(B(1.1, 0.25, 1.5), dk, [Math.cos(a) * 6.2, 1.7, Math.sin(a) * 6.2], { r: [0, -a, 0] })); }
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; hp.push(P(B(3.4, 0.5, 0.9), 0x7a808c, [Math.cos(a) * 4.1, 1, Math.sin(a) * 4.1], { r: [0, -a, 0] })); }
      const turrets = [];
      for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.9 + (t ? PI : 0); turrets.push({ x: sx + Math.cos(a) * 6.2, z: Math.sin(a) * 6.2, a, kick: 0, cd: Math.random(), tgt: null, tt: 0 }); }
      const gl = [P(C(1.15, 1.15, 0.1, 14), 0xffffff, [0, 6.26, 0]), P(new THREE.TorusGeometry(3.42, 0.09, 6, 40), lt, [0, 1.7, 0], { r: [PI / 2, 0, 0] })];
      for (let i = 0; i < 24; i++) { const a = (i + 0.5) * TAU / 24, w = i % 3 ? 0xffe2a8 : 0xffffff; gl.push(P(B(0.12, 0.3, 0.5), w, [Math.cos(a) * 6.98, 1.1, Math.sin(a) * 6.98], { r: [0, -a, 0] }), P(B(0.5, 0.06, 0.5), i % 2 ? lt : 0x000000, [Math.cos(a) * 6.2, 1.84, Math.sin(a) * 6.2], { r: [0, -a, 0] })); }
      for (let i = 0; i < 10; i++) { const a = i * TAU / 10; gl.push(P(B(0.12, 0.3, 0.55), 0xffe2a8, [Math.cos(a) * 3.62, 0.9, Math.sin(a) * 3.62], { r: [0, -a, 0] })); }
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; gl.push(P(B(2.6, 0.06, 0.16), lt, [Math.cos(a) * 4.1, 1.28, Math.sin(a) * 4.1], { r: [0, -a, 0] })); }
      const g1 = new THREE.Mesh(geoOf(hp), hullP), g2 = new THREE.Mesh(geoOf(gl), trimP), root = new THREE.Group(); root.add(g1, g2); root.position.set(sx, 0, 0); scene.add(root);
      const back = t ? 1 : -1, wing = []; for (const sg of [-1, 1]) { wing.push(P(B(0.4, 0.4, 5), 0x6a707c, [back * 5.4, 0.2, sg * 7.6])); for (let i = 0; i < 3; i++) wing.push(P(B(2.5, 0.12, 4.6), 0x24407a, [back * 5.4 + (i - 1) * 2.8, 0.3, sg * 12]), P(B(2.6, 0.06, 0.14), 0xb8c4d8, [back * 5.4 + (i - 1) * 2.8, 0.38, sg * 11.2]), P(B(2.6, 0.06, 0.14), 0xb8c4d8, [back * 5.4 + (i - 1) * 2.8, 0.38, sg * 12.8])); }
      const fix = new THREE.Mesh(geoOf(wing), hullP); fix.position.set(sx, 0, 0); scene.add(fix);
      return { team: t, x: sx, z: 0, r: 7, hp: Math.round(2900 * HPK), max: Math.round(2900 * HPK), turrets, root, fix, dir, station: true, alive: true, flash: 0, warn: 0 };
    });

    // the ring that says "ships are fixed in here", and the stations' six guns
    { const z = new THREE.InstancedMesh(keep(new THREE.RingGeometry(REGEN_R - 0.16, REGEN_R, 96).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false })), 2); ST.forEach((st, i) => { z.setMatrixAt(i, new THREE.Matrix4().makeTranslation(st.x, -0.9, 0)); z.setColorAt(i, CL.set(TEAMS[i].col)); }); scene.add(z); keep({ dispose: () => z.dispose() }); }
    const gunM = new THREE.InstancedMesh(geoOf([P(C(0.85, 1.05, 0.9, 10), G1, [0, 0, 0]), P(B(1.1, 0.6, 1), G2, [0.1, 0.6, 0]), P(B(1.7, 0.24, 0.24), G3, [1.3, 0.65, -0.26]), P(B(1.7, 0.24, 0.24), G3, [1.3, 0.65, 0.26])]), hullM, 6); gunM.frustumCulled = false;
    for (let i = 0; i < 6; i++) { gunM.setMatrixAt(i, ZERO); gunM.setColorAt(i, CL.set(TEAMS[i < 3 ? 0 : 1].hull)); } scene.add(gunM);

    // ================= the keg, and the ring that shows who is pouring =================
    const keg = { m: 0, lock: 0, to: 0, fire: null, root: new THREE.Group() };
    {
      const wood = 0x8a5a2e, steel = 0xc8ccd4, parts = [P(C(3, 3, 5.6, 18), wood, [0, 0, 0]), P(C(3.25, 3.25, 0.4, 18), steel, [0, 2.2, 0]), P(C(3.25, 3.25, 0.4, 18), steel, [0, -2.2, 0]), P(C(3.45, 3.45, 0.5, 18), steel, [0, 0, 0]), P(C(2.6, 2.6, 0.2, 18), 0xa8aeb8, [0, 2.85, 0]), P(C(0.4, 0.4, 0.9, 8), steel, [0, 3.3, 0]), P(B(1.4, 0.25, 0.25), 0x202020, [0.6, 3.7, 0])];
      const km = new THREE.Mesh(geoOf(parts), hullP); km.rotation.z = PI / 2; km.position.y = 2; keg.root.add(km);
      const ringMat = o => keep(new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: o, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }));
      keg.ring = new THREE.Mesh(keep(new THREE.RingGeometry(KEG_R - 0.3, KEG_R, 72)), ringMat(0.5)); keg.ring.rotation.x = -PI / 2; keg.ring.position.y = -0.8;
      // how full it is, on the ring itself: the arc grows from the pouring team's side, and closes as the cannon fires
      keg.arc = new THREE.Mesh(keep(new THREE.RingGeometry(KEG_R - 1.15, KEG_R - 0.45, 72)), ringMat(0.9)); keg.arc.rotation.x = -PI / 2; keg.arc.position.y = -0.78; keg.arc.geometry.setDrawRange(0, 0); keg.arc.frustumCulled = false;
      scene.add(keg.root, keg.ring, keg.arc); keg.km = km;
    }
    // ================= asteroids: in the way, and cover from a MEGA BEAM =================
    const ROCKS = [];
    {
      const r = rng(seed * 3 + 11);
      for (let tries = 0; ROCKS.length < 9 && tries < 200; tries++) {
        const x = (r() - 0.5) * 2 * 36, z = (r() - 0.5) * 2 * 24, rad = 1.6 + r() * 2.2;
        if (Math.hypot(x, z) < KEG_R + 5 + rad || Math.abs(z) < 4 + rad || ROCKS.some(o => Math.hypot(o.x - x, o.z - z) < o.r + rad + 7)) continue;
        ROCKS.push({ x, z, r: rad, a: r() * TAU, s: (r() - 0.5) * 0.4 });
      }
      // lumps, not dice: every corner pushed in or out (the same corner of two faces by the same amount), darker in the dents
      const g = keep(new THREE.IcosahedronGeometry(1, 2)), gp = g.attributes.position, gc = new Float32Array(gp.count * 3);
      for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i), k = 0.9 + 0.13 * Math.sin(x * 3.1 + y * 2.3 + 1) + 0.1 * Math.sin(z * 4.7 - y * 3.9) + 0.07 * Math.sin(x * 7.3 + z * 6.1 + y * 5); gp.setXYZ(i, x * k, y * k * 0.85, z * k); const c = clamp((k - 0.66) * 2.1, 0.25, 1); gc[i * 3] = c; gc[i * 3 + 1] = c * 0.94; gc[i * 3 + 2] = c * 0.88; }
      g.setAttribute('color', new THREE.BufferAttribute(gc, 3)); g.computeVertexNormals();
      const DUST = 46, rocks = new THREE.InstancedMesh(g, keep(new THREE.MeshStandardMaterial({ color: 0xa8957c, vertexColors: true, roughness: 0.95, flatShading: true })), ROCKS.length), specks = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), keep(new THREE.MeshLambertMaterial({ color: 0x7d6f5e, flatShading: true })), DUST), ax = new THREE.Vector3(); rocks.frustumCulled = specks.frustumCulled = false;
      for (const o of ROCKS) { o.ax = new THREE.Vector3(r() - 0.5, 1, r() - 0.5).normalize(); o.s = (o.s < 0 ? -1 : 1) * (0.05 + Math.abs(o.s) * 0.35); }
      for (let i = 0; i < DUST; i++) { M4.compose(V.set((r() - 0.5) * 118, -9 - r() * 10, (r() - 0.5) * 66), Q.setFromAxisAngle(ax.set(r(), r(), r()).normalize(), r() * TAU), S.setScalar(0.18 + r() * r() * 0.7)); specks.setMatrixAt(i, M4); }
      ROCKS.turn = dt => { ROCKS.forEach((o, i) => { o.a += o.s * dt; M4.compose(V.set(o.x, 0, o.z), Q.setFromAxisAngle(o.ax, o.a), S.setScalar(o.r)); rocks.setMatrixAt(i, M4); }); rocks.instanceMatrix.needsUpdate = true; }; ROCKS.turn(0); scene.add(rocks, specks); keep({ dispose: () => { rocks.dispose(); specks.dispose(); } });
    }

    // ================= the admirals and their fleets =================
    // teams: the players shuffled and dealt out; then the computer fills chairs until both sides have the same fleets
    const order = shuffle(players, R), teamSeats = [[], []]; order.forEach((s, i) => teamSeats[i % 2].push(s));
    if (R() < 0.5) teamSeats.reverse();
    const size = Math.max(3, teamSeats[0].length, teamSeats[1].length), roles = ROLE_ORDER.slice(0, size);
    const F = [], aiNames = shuffle(AI_NAMES, R);
    for (let t = 0; t < 2; t++) {
      const rs = shuffle(roles, R);
      for (let k = 0; k < size; k++) {
        const seat = teamSeats[t][k] || null, role = rs[k], RL = ROLES[role], f = {
          i: F.length, team: t, role, RL, seat, name: seat ? seat.name : aiNames.pop() || 'AI', col: seat ? ctx.color(seat) : '#9AA6A0', slotZ: (k - (size - 1) / 2) * (size > 3 ? 11 : 13),
          ax: 0, az: 0, head: 0, ships: [], fighters: [], dead: 0, cd: 0, bcd: 0, boost: 0, charge: 0, bubble: 0, aggro: 0, wipes: 0, dmg: 0, saved: 0, pour: 0, kegs: 0, wantT: 0, wantB: 0, lock: 0, build: 0, mash: 0, kills: 0, swats: 0, beams: 0, ui: '', st: 0, think: 0, goal: null, wantHead: null, aiK: 0.7 + R() * 0.6,
        };
        f.c3 = new THREE.Color(f.col);
        for (const [type, ox, oz] of RL.ships) f.ships.push(makeShip(f, type, ox, oz));
        if (role === 'carrier') for (let j = 0; j < FIGHTERS_MAX; j++) { const s = makeShip(f, 'fighter', 0, 0); s.alive = false; s.ph = j * 2.399; f.fighters.push(s); }
        f.ch = seat ? ctx.makeChar(seat.spec, { shadows: false }) : null; if (f.ch) { f.ch.root.scale.setScalar(RL.scale); scene.add(f.ch.root); }
        f.tag = ctx.nameTag(f.name, seat ? f.col : TEAMS[t].col, { scale: seat ? 3.4 : 5 }); scene.add(f.tag);
        F.push(f);
      }
    }
    function makeShip(f, type, ox, oz) {
      const T = TYPES[type], I = INST[type], idx = I.n++;
      I.trim.setColorAt(idx, f.c3);
      return { f, type, T, idx, x: 0, z: 0, vx: 0, vz: 0, a: 0, hp: T.hp, max: T.hp, r: T.r, cd: Math.random() * T.rate, tgt: null, tt: Math.random() * 0.3, alive: true, flash: 0, fc: 0, ox, oz, ph: 0, bob: Math.random() * TAU };
    }
    // the ships still flying close up from the front, so what is left of a pack flies at the pack's full speed (the flagship used
    // to sit in the back row then, which counted as lagging behind, and the pack crawled at a quarter speed)
    function regroup(f) { let k = 0; for (const s of f.ships) if (s.alive) { s.ox = f.RL.ships[k][1]; s.oz = f.RL.ships[k][2]; k++; } }
    const live = f => f.ships.filter(s => s.alive);
    const flag = f => { for (const s of f.ships) if (s.alive) return s; return null; };
    const fleetHp = f => { let h = 0, m = 0; for (const s of f.ships) { m += s.max; if (s.alive) h += s.hp; } return m ? h / m : 0; };
    function spawnFleet(f, launch = false) {
      const st = ST[f.team]; f.head = f.team ? PI : 0; f.ax = st.x + st.dir * 13; f.az = f.slotZ; f.dead = 0; f.charge = 0; f.boost = launch ? 1.3 : 0; f.bubble = 0; f.aggro = 0; f.wantT = f.wantB = 0; // (a new fleet leaves the station with its engines on)
      for (const s of f.ships) s.alive = true; regroup(f);
      for (const s of f.ships) { s.hp = s.max; s.tgt = null; s.vx = s.vz = 0; s.a = f.head; const [wx, wz] = slot(f, s); s.x = wx - st.dir * 3; s.z = wz; }
      f.fighters.forEach((s, j) => { s.alive = j < FIGHTERS; s.hp = s.max; s.x = f.ax + Math.cos(s.ph) * 3; s.z = f.az + Math.sin(s.ph) * 3; s.vx = s.vz = 0; s.tgt = null; });
      f.fz = 0; if (f.ch) f.ch.root.visible = true; f.tag.visible = true; phone(f, true);
    }
    const slot = (f, s) => { const c = Math.cos(f.head), si = Math.sin(f.head); return [f.ax + s.ox * c - s.oz * si, f.az + s.ox * si + s.oz * c]; };

    // ================= shots, torpedoes, booms, beams, bubbles: pools drawn as one mesh each =================
    const pool = (geo, mat, cap) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), cap); m.frustumCulled = false; for (let i = 0; i < cap; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, CL.set(0)); } scene.add(m); return m; };
    const ADD = o => new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...o });
    const BOLTS = [], BOLT_CAP = 420, boltM = pool(new THREE.BoxGeometry(1, 0.34, 0.34), ADD({}), BOLT_CAP);
    const TORPS = [], TORP_CAP = 48, torpM = pool(new THREE.SphereGeometry(0.35, 8, 6), ADD({}), TORP_CAP);
    const BOOMS = [], BOOM_CAP = 90, boomM = pool(card3(2.9), ADD({ map: fireTex() }), BOOM_CAP);
    // a fireball: a hot core with ragged edges, painted once
    function fireTex() {
      const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(77); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 38, rad = 9 + r() * 15 * (1 - d / 60), px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); }
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 40); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n);
      return keep(new THREE.CanvasTexture(c));
    }
    // the shield bubble: thin in the middle, bright at its rim, so the ships inside stay readable
    const bubbleMat = ADD({}); bubbleMat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNo, vVi;').replace('#include <project_vertex>', '#include <project_vertex>\nvVi = -mvPosition.xyz; vNo = normalMatrix * normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNo, vVi;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 0.12 + pow(1.0 - abs(dot(normalize(vNo), normalize(vVi))), 2.0);');
    }; bubbleMat.customProgramCacheKey = () => 'bt-bubble';
    const bubbleM = pool(new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, PI / 2), bubbleMat, 4);
    // the ring under a flagship is its fleet's health: bright for what is left, faint for what is gone (from the top, clockwise)
    const ringMat2 = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }), ringK = new THREE.InstancedBufferAttribute(new Float32Array(8), 1); ringMat2.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; varying float vK; varying vec2 vP;').replace('#include <project_vertex>', '#include <project_vertex>\nvK = aK; vP = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK; varying vec2 vP;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= fract(atan(vP.x, -vP.y) / 6.2831853) < vK ? 0.95 : 0.16;');
    }; ringMat2.customProgramCacheKey = () => 'bt-ring';
    const ringG = new THREE.RingGeometry(0.87, 1, 56).rotateX(-PI / 2); ringG.setAttribute('aK', ringK); const ringM = pool(ringG, ringMat2, 8);
    // sparks: one pool for engine trails, muzzle flashes, hit sparks, debris and station fires
    // sparks are kept and used again (the engine trails made hundreds of objects and colours a second for the collector)
    const SPARKS = [], SPARE = [], SPARK_CAP = 700, sparkM = pool(card3(3.4), ADD({ map: GLOW }), SPARK_CAP);
    function spark(x, y, z, vx, vy, vz, size, col, life, grow = 0) { if (SPARKS.length >= SPARK_CAP) return; const p = SPARE.pop() || { col: new THREE.Color() }; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.t = 0; p.life = life; p.grow = grow; if (col.isColor) p.col.copy(col); else p.col.set(col); SPARKS.push(p); }
    function burst(x, z, n, speed, col, size = 0.35, life = 0.5, y = 0.8) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.8); spark(x, y, z, Math.cos(a) * v, (Math.random() - 0.2) * speed * 0.4, Math.sin(a) * v, size * (0.6 + Math.random() * 0.8), col, life * (0.6 + Math.random() * 0.8)); } }
    // a chevron in front of every admiral's lead ship: which way the fleet points (and so where the beam goes)
    const chevM = pool(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0.7), new THREE.Vector2(1.1, 0), new THREE.Vector2(0, -0.7), new THREE.Vector2(0.35, 0)])).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }), 8);
    // pings: rings that grow and fade (a special is ready, a big ship went down)
    const PINGS = [], pingM = pool(new THREE.RingGeometry(0.95, 1, 56).rotateX(-PI / 2), ADD({ side: THREE.DoubleSide }), 24);
    function ping(x, z, r0, r1, col, life = 0.6) { if (PINGS.length >= 24) PINGS.shift(); PINGS.push({ x, z, r0, r1, col: new THREE.Color(col), t: 0, life }); }
    // smoke that hangs after a blast, and bits of hull that tumble away
    const SMOKE_CAP = 44, SMOKE = [], PUFF = softPuffs(SMOKE_CAP, keep, { detail: 8, fog: false }); scene.add(PUFF.mesh);
    for (let i = 0; i < SMOKE_CAP; i++) SMOKE.push({ t: 1, life: 1, on: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, size: 1 }); let smokeN = 0;
    function smoke(x, z, size, life = 1.4, y = 1) { const p = SMOKE[smokeN = (smokeN + 1) % SMOKE_CAP]; p.on = true; p.t = 0; p.life = life * (0.8 + Math.random() * 0.4); p.x = x; p.y = y; p.z = z; p.vx = (Math.random() - 0.5) * 1.6; p.vz = (Math.random() - 0.5) * 1.6; p.size = size * (0.7 + Math.random() * 0.6); }
    const WRECK_CAP = 90, WRECK = [], wreckM = pool(new THREE.BoxGeometry(1, 0.35, 0.7), hullM, WRECK_CAP);
    function wreck(x, z, n, speed, col, size = 0.5) { for (let i = 0; i < n; i++) { if (WRECK.length >= WRECK_CAP) WRECK.shift(); const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.8); WRECK.push({ x, y: 0.8, z, vx: Math.cos(a) * v, vy: (Math.random() - 0.3) * speed * 0.4, vz: Math.sin(a) * v, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), a: Math.random() * TAU, w: (Math.random() - 0.5) * 14, size: size * (0.5 + Math.random()), col: Math.random() < 0.35 ? 0x7a808c : col, t: 0, life: 1.2 + Math.random() * 1.1 }); } }
    const BEAMS = []; // { f, x, z, a, t, kind: 'aim' | 'charge' | 'fire' | 'keg' }
    const BEAM_CAP = 14, beamM = pool(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0), ADD({}), BEAM_CAP);
    const teamBolt = TEAMS.map(t => new THREE.Color(t.bolt));
    const OLD = []; // bolts are used again, and a spent one's place is taken by the last (hundreds a second went to the collector)
    const spent = i => { const b = BOLTS[i], l = BOLTS.pop(); if (l !== b) BOLTS[i] = l; b.tgt = b.by = null; OLD.push(b); };
    function fireBolt(from, x, z, tgt, dmg, team, small) { if (BOLTS.length >= BOLT_CAP) return; const b = OLD.pop() || {}; b.x = x; b.z = z; b.tgt = tgt; b.dmg = dmg; b.team = team; b.by = from; b.small = small; b.life = 1.4; b.a = Math.atan2(tgt.z - z, tgt.x - x); BOLTS.push(b); if (!small) spark(x, 1, z, 0, 0, 0, 0.55, teamBolt[team], 0.09); }
    function boom(x, z, size, col = 0xffa040, life = 0.55) { if (BOOMS.length >= BOOM_CAP) BOOMS.shift(); BOOMS.push({ x, z, y: 0.6, size, col: new THREE.Color(col), t: 0, life, a: Math.random() * TAU }); }

    // ================= hurting things =================
    // things that happen a moment later go by the game's own clock (a page timer runs on while the game is held)
    const LATER = [], later = (t, fn) => LATER.push({ t, fn });
    let kegging = false, surge = false, soundT = 0, shake = 0, phase = 'intro', pt = INTRO, T = 0, clock = LIMIT, winner = -1, why = '', ts = 1, feedQ = [];
    function bubbled(s) { for (const f of F) if (f.team === s.f.team && f.bubble > 0) { const c = flag(f); if (c && Math.hypot(c.x - s.x, c.z - s.z) < BUBBLE_R) return f; } return null; } // whose bubble it sits in
    function hurt(tg, amt, by) {
      if (!tg.alive || phase !== 'fight') return;
      if (tg.station) {
        tg.hp = Math.max(0, tg.hp - amt); tg.flash = 0.12; if (by) { by.dmg += amt; by.stDmg = (by.stDmg || 0) + amt; }
        if (tg.hp / tg.max < 0.3 && !tg.warn) { tg.warn = 1; say(pickOf(SAY.low(TEAMS[tg.team].short))); ping(tg.x, tg.z, 8, 22, 0xff3020, 1); for (let i = 0; i < 3; i++) ctx.tone({ type: 'square', f0: 700, f1: 500, dur: 0.18, vol: 0.06, at: i * 0.3 }); }
        if (tg.hp <= 0) { tg.alive = false; win(1 - tg.team, 'boom'); }
        return;
      }
      { const b = bubbled(tg); if (b) { b.saved += Math.min(amt, tg.hp) * 0.65; amt *= 0.35; } }
      tg.hp -= amt; if (amt >= 7 && tg.fc <= 0) { tg.flash = 0.07; tg.fc = 0.35; } if (by) by.dmg += Math.min(amt, tg.hp + amt);
      if (tg.hp <= 0) kill(tg, by);
    }
    function kill(s, by) {
      s.alive = false; s.hp = 0; const f = s.f;
      boom(s.x, s.z, s.r * 1.6, s.type === 'fighter' ? 0xffc060 : 0xff8a30, s.type === 'fighter' ? 0.4 : 0.8);
      burst(s.x, s.z, s.type === 'fighter' ? 5 : 10 + s.r * 5, 6 + s.r * 3, 0xffb050, 0.3 + s.r * 0.08, 0.9); if (s.type !== 'fighter') { burst(s.x, s.z, 6 + s.r * 2, 4 + s.r * 2, BC[s.f.team].clone().multiplyScalar(0.9), 0.35 + s.r * 0.1, 1.4); ping(s.x, s.z, s.r, s.r * 4, 0xffd8a0, 0.5); wreck(s.x, s.z, Math.round(3 + s.r * 3), 5 + s.r * 1.5, TEAMS[s.f.team].hull, 0.35 + s.r * 0.16); for (let i = 0; i < 1 + s.r; i++) smoke(s.x + (Math.random() - 0.5) * s.r * 1.6, s.z + (Math.random() - 0.5) * s.r * 1.6, 0.9 + s.r * 0.6, 1.5); }
      if (s.type !== 'fighter') { boom(s.x + (Math.random() - 0.5) * s.r, s.z + (Math.random() - 0.5) * s.r, s.r, 0xffffff, 0.3); if (soundT <= 0) { snd(Math.random() < 0.5 ? 'bt-boom' : 'bt-boom2', 0.7, 0.9 + Math.random() * 0.2); soundT = 0.08; } if (by) by.kills++; shake = Math.max(shake, s.r * 0.08); }
      else if (by) by.swats++;
      if (f.seat && s.type !== 'fighter' && f.ships.some(o => o.alive)) ctx.vibrate(f.seat, 120);
      if (s.type !== 'fighter') regroup(f);
      if (s.type === 'carrier') f.fighters.forEach((g, j) => { if (g.alive) { g.alive = false; later(0.06 * j, () => boom(g.x, g.z, 1.6, 0xffc060, 0.4)); } }); // the fighters have nowhere to land
      if (!f.dead && !f.ships.some(o => o.alive)) wipe(f, by);
    }
    function wipe(f, by) {
      f.dead = f.build = surge ? Math.min(RESPAWN, 5) : RESPAWN; f.mash = 0; f.wipes++; f.charge = 0; f.bubble = 0; f.boost = 0; f.aggro = 0;
      if (f.ch) f.ch.root.visible = false; f.tag.visible = false;
      feed(by ? `<b style="color:${by.col}">${esc(by.name)}</b> sank <b style="color:${f.col}">${esc(f.name)}</b>` : `<b style="color:${f.col}">${esc(f.name)}</b> was sunk`);
      say(pickOf(by ? SAY.wipe(by.name, f.name) : kegging ? SAY.kegged(f.name) : SAY.wipe0(f.name)));
      if (f.seat) { ctx.vibrate(f.seat, 400); phone(f, true); f.st = 0; }
    }
    function win(t, how) {
      if (phase !== 'fight') return; winner = t; why = how; phase = 'end'; pt = ctx.test ? 1.5 : 5;
      const lost = ST[1 - t];
      if (how === 'boom') { ts = 0.35; for (let i = 0; i < 14; i++) later(i * 0.12, () => { const x = lost.x + (Math.random() - 0.5) * 12, z = lost.z + (Math.random() - 0.5) * 12; boom(x, z, 3 + Math.random() * 4, i % 3 ? 0xff7a20 : 0xffe0c0, 0.9); smoke(x, z, 3, 1.6); shake = Math.max(shake, 0.9); });
        later(0.9, () => { lost.gone = true; lost.root.visible = false; boom(lost.x, lost.z, 17, 0xffc080, 1.3); boom(lost.x, lost.z, 8, 0xffffff, 0.5); ping(lost.x, lost.z, 6, 46, 0xffd8a0, 1.5); wreck(lost.x, lost.z, 26, 16, TEAMS[lost.team].hull, 1.1); for (let i = 0; i < 9; i++) smoke(lost.x + (Math.random() - 0.5) * 12, lost.z + (Math.random() - 0.5) * 12, 5, 2.6); snd('bt-big2', 1); }); snd('bt-big', 1); }
      ctx.banner(`THE ${TEAMS[t].name} WIN`, how === 'boom' ? `the ${TEAMS[1 - t].name} station is a fireball` : 'healthier station when the clock ran out', ctx.test ? 1 : 4);
      for (const f of F) { if (f.ch) f.ch.st.move = f.team === t ? 'dance' : 'sulk'; if (f.seat) ctx.screen(f.seat, { kind: 'wait', title: f.team === t ? 'VICTORY' : 'DEFEAT', body: f.team === t ? 'The keg is yours. Hand out some sips.' : 'Drink up, admiral.', theme: { acc: TEAMS[f.team].col } }); }
    }

    // ================= the specials =================
    function special(f) {
      if (f.dead || f.cd > 0 || phase !== 'fight') return false;
      const c = flag(f); if (!c) return false; f.cd = f.RL.cd;
      if (f.role === 'dread') { f.charge = BEAM_CHARGE; ctx.tone({ type: 'sawtooth', f0: 120, f1: 900, dur: BEAM_CHARGE, vol: 0.05 }); }
      else if (f.role === 'carrier') { const car = f.ships[0]; let k = 0; for (const g of f.fighters) if (!g.alive && k < 8) { g.alive = true; g.hp = g.max; g.x = car.x; g.z = car.z; g.vx = Math.cos(f.head) * 10; g.vz = Math.sin(f.head) * 10; k++; } f.aggro = 7; ctx.tone({ type: 'square', f0: 400, f1: 800, dur: 0.3, vol: 0.06 }); }
      else if (f.role === 'wolves') { for (const s of live(f)) for (let j = 0; j < 2; j++) { const tg = nearestFoe(s, 40, j); TORPS.length < TORP_CAP && TORPS.push({ x: s.x, z: s.z, a: s.a + (j ? 0.5 : -0.5), tgt: tg, team: f.team, by: f, life: 4, sp: 16 }); } ctx.tone({ type: 'triangle', f0: 300, f1: 140, dur: 0.35, vol: 0.08 }); }
      else if (f.role === 'shield') { f.bubble = BUBBLE_T; snd('bt-shield', 0.7, 1, 'ding'); }
      if (f.seat) ctx.vibrate(f.seat, 80);
      return true;
    }
    // how far a beam from (x, z) toward (dx, dz) gets: an asteroid stops it
    function beamEnd(x, z, dx, dz) { let end = BEAM_LEN; for (const o of ROCKS) { const px = o.x - x, pz = o.z - z, u = px * dx + pz * dz, off = Math.abs(px * dz - pz * dx); if (u > 0 && off < o.r) end = Math.min(end, u - Math.sqrt(o.r * o.r - off * off) + 0.4); } return Math.max(1, end); }
    const onBeam = (x0, z0, dx, dz, len, o) => { const px = o.x - x0, pz = o.z - z0, u = px * dx + pz * dz; return u > -o.r && u < len + o.r && Math.abs(px * dz - pz * dx) < 1.3 + o.r; };
    // what a beam from this fleet would be worth at a heading: big ships and the station count more
    function beamWorth(f, a) {
      const c = flag(f); if (!c) return 0; const dx = Math.cos(a), dz = Math.sin(a), x0 = c.x + dx * 4.5, z0 = c.z + dz * 4.5, len = beamEnd(x0, z0, dx, dz); let n = 0;
      for (const g of F) if (g.team !== f.team && !g.dead) for (const s of g.ships) if (s.alive && onBeam(x0, z0, dx, dz, len, s)) n += s.r > 2 ? 1.5 : 1;
      return n + (onBeam(x0, z0, dx, dz, len, ST[1 - f.team]) ? 1.8 : 0);
    }
    // the gunner helps: the best shot within a few degrees of where the nose points
    function beamAim(f) { let best = f.head, bw = beamWorth(f, f.head); for (let k = 1; k <= 5; k++) for (const sg of [1, -1]) { const a = f.head + sg * k * BEAM_HELP / 5, w = beamWorth(f, a); if (w > bw + 0.1) { bw = w; best = a; } } return [best, bw]; }
    function fireBeam(f) {
      const c = flag(f); if (!c) return; f.head = wrapA(beamAim(f)[0]); const dx = Math.cos(f.head), dz = Math.sin(f.head), x0 = c.x + dx * 4.5, z0 = c.z + dz * 4.5, len = beamEnd(x0, z0, dx, dz);
      BEAMS.push({ f, x: x0, z: z0, a: f.head, len, t: 0.7, life: 0.7, kind: 'fire', w: 2.4, col: new THREE.Color(TEAMS[f.team].bolt).lerp(new THREE.Color(0xffffff), 0.4) });
      let hits = 0;
      for (const g of F) if (g.team !== f.team) for (const s of [...g.ships, ...g.fighters]) if (s.alive && onBeam(x0, z0, dx, dz, len, s)) { hurt(s, BEAM_SHIP, f); if (s.type !== 'fighter') hits++; }
      const st = ST[1 - f.team]; if (onBeam(x0, z0, dx, dz, len, st)) { hurt(st, BEAM_DMG, f); hits++; }
      f.beams++; shake = Math.max(shake, 0.8); snd('bt-big2', 0.8, 1.2); flash(TEAMS[f.team].col, 0.22); if (len < BEAM_LEN - 1) { const hx = x0 + dx * len, hz = z0 + dz * len; boom(hx, hz, 2.6, 0xffe0c0, 0.5); burst(hx, hz, 12, 11, 0xb09a80, 0.4, 0.8); } for (let u = 0; u < len; u += 3) spark(x0 + dx * u, 1, z0 + dz * u, (Math.random() - 0.5) * 6, 2, (Math.random() - 0.5) * 6, 0.6, TEAMS[f.team].bolt, 0.5);
      if (hits >= 2) say(pickOf(SAY.beam(f.name, hits)));
    }
    function kegFire(t) {
      keg.m = 0; keg.lock = KEG_LOCK; keg.fire = { t, c: ctx.test ? 0.6 : 2.2, by: F.filter(f => f.team === t && f.pour > 0).map(f => [f, f.pour]) }; for (const f of F) f.pour = 0;
      ctx.banner('KEG CANNON', `${TEAMS[t].short} is pouring · off the middle line!`, ctx.test ? 0.6 : 2.2); say(pickOf(SAY.keg(TEAMS[t].short)));
      ctx.tone({ type: 'sawtooth', f0: 80, f1: 600, dur: ctx.test ? 0.6 : 2.2, vol: 0.06 });
    }
    function kegBlast(t, by = []) {
      const a = ST[t], b = ST[1 - t], x0 = a.x + a.dir * 7, len = Math.abs(b.x - x0);
      BEAMS.push({ f: null, x: x0, z: 0, a: t ? PI : 0, len, t: 1.1, life: 1.1, kind: 'keg', w: 5, col: new THREE.Color(0xffc23a) });
      kegging = true; for (const g of F) if (g.team !== t) for (const s of [...g.ships, ...g.fighters]) if (s.alive && Math.abs(s.z) < 2.6 + s.r) hurt(s, KEG_SHIP, null); kegging = false;
      // whoever stood there pouring shares the credit for what it does to the station
      { const h0 = b.hp, all = by.reduce((s, x) => s + x[1], 0); hurt(b, KEG_DMG, null); for (const [f, p] of by) { f.dmg += (h0 - b.hp) * p / all; f.kegs++; } }
      for (let i = 0; i < 6; i++) boom(b.x + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 4 + Math.random() * 3, 0xffc23a, 1);
      shake = 1.6; snd('bt-big', 1); flash(TEAMS[t].col); for (let x = -40; x <= 40; x += 4) burst(x, (Math.random() - 0.5) * 2, 2, 8, 0xffd060, 0.5, 0.8);
    }

    // ================= finding things to shoot =================
    function nearestFoe(s, range, skip = 0) {
      let best = null, bd = 1e9, second = null, sd = 1e9;
      for (const g of F) { if (g.team === s.f.team || g.dead) continue; for (const o of g.ships) if (o.alive) { const d = Math.hypot(o.x - s.x, o.z - s.z) - o.r; if (d < bd) { second = best; sd = bd; best = o; bd = d; } else if (d < sd) { second = o; sd = d; } } if (s.type === 'fighter' || s.type === 'destroyer') for (const o of g.fighters) if (o.alive) { const d = Math.hypot(o.x - s.x, o.z - s.z) - o.r + 2; if (d < bd) { second = best; sd = bd; best = o; bd = d; } } }
      const st = ST[1 - s.f.team], d = Math.hypot(st.x - s.x, st.z - s.z) - st.r; if (d < bd) { second = best; sd = bd; best = st; bd = d; }
      const pick = skip && second && sd <= range ? second : best; return pick && Math.hypot(pick.x - s.x, pick.z - s.z) - pick.r <= range ? pick : null;
    }
    const foeFighterNear = (t, x, z, r) => { for (const g of F) if (g.team !== t) for (const o of g.fighters) if (o.alive && Math.hypot(o.x - x, o.z - z) < r) return o; return null; };

    // ================= the computer admirals (also the bots) =================
    function aiThink(f) {
      const c = flag(f); if (!c) return; const st = ST[f.team], foe = ST[1 - f.team], d = st.dir;
      const hpF = fleetHp(f), foes = [], allies = [];
      for (const g of F) { if (g.dead || g === f) continue; const h = flag(g); if (h) (g.team === f.team ? allies : foes).push({ g, h, d: Math.hypot(h.x - c.x, h.z - c.z) }); }
      foes.sort((a, b) => a.d - b.d);
      const mine = keg.m * (f.team ? 1 : -1); // how full the keg is for us (-100..100)
      f.wantHead = null; f.wantSp = false;
      // most of them see the KEG CANNON coming and get off the middle line
      if (keg.fire && keg.fire.t !== f.team && Math.abs(c.z) < 4 + c.r && f.aiK > 0.85) { f.goal = { x: c.x, z: (c.z || f.slotZ || 1) < 0 ? -11 : 11 }; if (f.bcd <= 0) f.wantBoost = true; return; }
      if (hpF < 0.3 * f.aiK && Math.hypot(st.x - c.x, st.z - c.z) > REGEN_R - 4) { f.goal = { x: st.x + d * 10, z: f.slotZ * 0.6 }; if (f.bcd <= 0) f.wantBoost = true; return; }
      if (f.role === 'dread') {
        const gx = foe.x - d * (34 + f.aiK * 10); let gz = f.slotZ * 0.5; // somewhere no asteroid stands between it and the station
        for (const z of [gz, -gz, 9, -9, 14, -14, 5, -5]) { const a = Math.atan2(foe.z - z, foe.x - gx); if (beamEnd(gx, z, Math.cos(a), Math.sin(a)) > BEAM_LEN - 1) { gz = z; break; } }
        f.goal = { x: gx, z: gz }; f.wantHead = Math.atan2(foe.z - c.z, foe.x - c.x);
        const near = foes.find(o => o.d < 26); if (near) { f.goal = { x: c.x, z: c.z }; f.wantHead = Math.atan2(near.h.z - c.z, near.h.x - c.x); }
      } else if (f.role === 'carrier') {
        f.goal = mine > 70 ? { x: foe.x - d * 26, z: f.slotZ } : { x: -d * 3, z: f.slotZ * 0.4 };
        if (foes[0] && foes[0].d < 22 && f.cd <= 0) f.wantSp = true;
      } else if (f.role === 'wolves') {
        const tg = foes[0]; f.goal = tg && (tg.d < 30 || mine > 30) ? { x: tg.h.x, z: tg.h.z } : { x: d * 2, z: f.slotZ * 0.3 };
        // torpedoes ready and nobody close: a run at the station, then home
        if (f.cd <= 1 && hpF > 0.6 && f.aiK > 0.9 && (!tg || tg.d > 16)) f.goal = { x: foe.x - d * 19, z: f.slotZ < 0 ? -9 : 9 };
        if (f.cd <= 0 && (tg && tg.d < 28 || Math.hypot(foe.x - c.x, foe.z - c.z) < 34)) f.wantSp = true;
      } else {
        const buddy = allies.filter(a => a.g.team === f.team).sort((a, b) => fleetHp(a.g) - fleetHp(b.g))[0];
        f.goal = buddy ? { x: buddy.h.x - d * 4, z: buddy.h.z } : { x: 0, z: 0 };
        if (f.cd <= 0 && foes[0] && foes[0].d < 22 && allies.some(a => a.d < BUBBLE_R)) f.wantSp = true;
      }
      if (f.goal && f.bcd <= 0 && Math.hypot(f.goal.x - c.x, f.goal.z - c.z) > 30 && Math.random() < 0.3) f.wantBoost = true;
    }
    function aiStick(f) {
      const c = flag(f); if (!c || !f.goal) return { x: 0, y: 0, sp: false, bo: false };
      let dx = f.goal.x - c.x, dz = f.goal.z - c.z; const d = Math.hypot(dx, dz), k = d < 2.5 ? 0 : Math.min(1, d / 6);
      // round an asteroid instead of into it
      if (k) for (const o of ROCKS) { const px = o.x - c.x, pz = o.z - c.z, u = (px * dx + pz * dz) / d, off = (px * dz - pz * dx) / d, m = o.r + c.r + 1.5; if (u > 0 && u < m + 5 && u < d && Math.abs(off) < m) { const sg = off < 0 ? 1 : -1; const nx = -dz * sg, nz = dx * sg; dx = dx * 0.4 - nx; dz = dz * 0.4 - nz; break; } }
      const dl = Math.hypot(dx, dz) || 1;
      let sp = f.wantSp; f.wantSp = false; const bo = !!f.wantBoost; f.wantBoost = false;
      if (f.role === 'dread' && f.cd <= 0 && !f.charge) { // fire when the station or two ships sit in front of the nose
        if (f.worth >= 1.5) sp = true;
      }
      return { x: dx / dl * k, y: -dz / dl * k, sp, bo };
    }

    // ================= the HUD: a tactical holo look; station bars and the keg up top, the admirals along the bottom =================
    const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    const card = f => `<div class="bt-adm${f.seat ? '' : ' ai'}" style="--pc:${f.col}"><div class="nm"><span>${esc(f.name)}</span><i>${f.RL.nick.replace(/^THE /, '')}</i></div><div class="hp"><i></i></div><div class="sp"><em>${f.RL.special}</em><b></b></div><div class="dead">SUNK <b></b></div></div>`;
    hud.innerHTML = `<div class="bt-scan"></div>
      <div class="bt-top"><div class="bt-st red"><div class="tn">${TEAMS[0].name}</div><div class="bar"><i></i><u></u></div><small>STATION</small></div>
        <div class="bt-mid"><div class="bt-clock">4:00</div><div class="bt-keg"><span class="l">◀</span><div class="kbar"><i></i><b>🍺</b></div><span class="r">▶</span></div><small class="bt-kegtxt">THE KEG</small></div>
        <div class="bt-st blue"><div class="tn">${TEAMS[1].name}</div><div class="bar"><i></i><u></u></div><small>STATION</small></div></div>
      <div class="bt-side red${size > 3 ? ' four' : ''}">${F.filter(f => f.team === 0).map(card).join('')}</div><div class="bt-side blue${size > 3 ? ' four' : ''}">${F.filter(f => f.team === 1).map(card).join('')}</div>
      <div class="bt-feed"></div><div class="bt-say"></div>`;
    const el = { clock: hud.querySelector('.bt-clock'), kbar: hud.querySelector('.kbar i'), kmug: hud.querySelector('.kbar b'), ktxt: hud.querySelector('.bt-kegtxt'), st: [...hud.querySelectorAll('.bt-st')], feed: hud.querySelector('.bt-feed'), say: hud.querySelector('.bt-say') };
    const cards = [...hud.querySelectorAll('.bt-adm')]; // F is red first, then blue: the same order as the cards
    F.forEach(f => { const e = cards[f.i]; f.el = { root: e, hp: e.querySelector('.hp i'), sp: e.querySelector('.sp'), spb: e.querySelector('.sp b'), dead: e.querySelector('.dead b') }; });
    const flashEl = document.createElement('div'); flashEl.className = 'bt-flash'; hud.appendChild(flashEl);
    function flash(col, o = 0.5) { flashEl.style.background = col; flashEl.style.setProperty('--fo', o); flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
    let sayT = 0; function say(t) { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.8; }
    function feed(html) { const d = document.createElement('div'); d.innerHTML = html; el.feed.prepend(d); feedQ.push({ d, t: 6 }); while (el.feed.children.length > 2) el.feed.lastChild.remove(); }
    const setW = (e, v) => { const s = (v * 100).toFixed(1) + '%'; if (e._w !== s) { e._w = s; e.style.width = s; } };
    let hudT = 0;
    function paintHud() {
      const ls = Math.max(0, Math.ceil(clock)), txt = `${Math.floor(ls / 60)}:${String(ls % 60).padStart(2, '0')}`; if (el.clock.textContent !== txt) el.clock.textContent = txt;
      el.clock.classList.toggle('low', clock < 60);
      ST.forEach((s, t) => { setW(el.st[t].querySelector('.bar i'), s.hp / s.max); el.st[t].classList.toggle('hit', s.flash > 0); el.st[t].classList.toggle('low', s.hp / s.max < 0.3); });
      const m = keg.m / 100; el.kbar.style.left = (m < 0 ? 50 + m * 50 : 50).toFixed(1) + '%'; setW(el.kbar, Math.abs(m) * 0.5);
      el.kbar.className = m < 0 ? 'red' : 'blue'; el.kmug.style.left = (50 + m * 50).toFixed(1) + '%';
      const kt = keg.fire ? 'KEG CANNON!' : keg.lock > 0 ? `KEG REFILLING ${Math.ceil(keg.lock)}` : keg.cont ? 'FIGHT FOR THE KEG' : keg.to ? `${TEAMS[keg.to < 0 ? 0 : 1].short} IS POURING` : 'THE KEG';
      if (el.ktxt.textContent !== kt) el.ktxt.textContent = kt;
      for (const f of F) {
        setW(f.el.hp, f.dead ? 0 : fleetHp(f)); f.el.root.classList.toggle('sunk', f.dead > 0); if (f.dead > 0) { const s = String(Math.ceil(f.dead)); if (f.el.dead.textContent !== s) f.el.dead.textContent = s; }
        const ready = f.cd <= 0 && !f.dead; f.el.sp.classList.toggle('ready', ready); f.el.sp.classList.toggle('on', f.charge > 0 || f.bubble > 0 || f.aggro > 0); setW(f.el.spb, ready ? 1 : 1 - f.cd / f.RL.cd);
      }
    }
    // the phone: a stick, SPECIAL and BOOST; the small print under a button says if it is ready
    function phone(f, force) {
      if (!f.seat) return;
      // sunk: the same kind of screen, so a thumb on the stick stays on it; every tap builds the new fleet a little faster
      if (f.dead > 0) { if (force || f.ui !== 'dead') { f.ui = 'dead'; ctx.screen(f.seat, { kind: 'stick', hint: 'SPACE DUST · a new fleet is on its way', theme: { acc: TEAMS[f.team].col }, buttons: [{ label: 'BUILD FASTER', sub: 'tap tap tap' }, { label: 'BUILD FASTER', sub: 'this one too' }] }); } return; }
      const ready = f.cd <= 0, bready = f.bcd <= 0, key = `stick${ready}${bready}${f.lock}`;
      if (!force && f.ui === key) return; f.ui = key;
      ctx.screen(f.seat, { kind: 'stick', hint: `${TEAMS[f.team].name} · ${f.RL.name}`, theme: { acc: TEAMS[f.team].col }, buttons: [{ label: f.RL.special, sub: ready ? (f.lock ? 'LOCKED ON · FIRE' : f.RL.sub) : 'recharging…' }, { label: 'BOOST', sub: bready ? 'engines to max' : 'cooling down…' }] });
    }

    // ================= the camera: the whole arena from above, a swoop in at the start, a shake on big hits =================
    const cam = { x: 0, z: 0, k: 1, tx: 0, tz: 0, tk: 1 };
    const fit = () => { const a = camera.aspect, want = 16 / 9; return a < want ? Math.pow(want / a, 0.85) : 1; };

    // ================= one frame =================
    const G = { scene, camera, done: false, results: [], headline: '', F, ST, keg, BOLTS, TORPS, get phase() { return phase; }, get T() { return T; }, get winner() { return winner; }, get clock() { return clock; }, TEAMS, ROCKS };
    function stepFleet(f, dt) {
      const RL = f.RL, ctl = ctx.ctl(f.seat), auto = !f.seat || f.seat.bot || !f.seat.on;
      let sx = 0, sy = 0, sp = false, bo = false;
      if (phase === 'fight' && !f.dead) {
        if (auto) { if ((f.think -= dt) <= 0) { f.think = 0.45 + Math.random() * 0.3; aiThink(f); } const a = aiStick(f); sx = a.x; sy = a.y; sp = a.sp; bo = a.bo; }
        else {
          // a press a moment too early is kept until the special is ready (it was lost, and the thumb thinks it pressed)
          sx = ctl.x; sy = ctl.y; f.wantT -= dt; f.wantB -= dt;
          if (ctl.pressed(0)) { f.wantT = 0.6; if (f.cd > 0.6) ctx.vibrate(f.seat, 15); } if (ctl.pressed(1)) f.wantB = 0.6;
          if (f.wantT > 0 && f.cd <= 0) { sp = true; f.wantT = 0; } if (f.wantB > 0 && f.bcd <= 0) { bo = true; f.wantB = 0; }
        }
      }
      if (f.cd > 0 && f.cd - dt <= 0 && !f.dead) { const c = flag(f); if (c) ping(c.x, c.z, c.r + 1, c.r + 6, f.col, 0.7); if (f.seat) ctx.vibrate(f.seat, 40); }
      f.cd = Math.max(0, f.cd - dt); f.bcd = Math.max(0, f.bcd - dt); f.boost = Math.max(0, f.boost - dt); f.bubble = Math.max(0, f.bubble - dt); f.aggro = Math.max(0, f.aggro - dt);
      if (f.dead > 0) {
        if (phase !== 'fight') return;
        if (!auto) { const n = (ctl.pressed(0) ? 1 : 0) + (ctl.pressed(1) ? 1 : 0), cut = Math.min(n * 0.35, f.build * 0.5 - f.mash); if (cut > 0) { f.mash += cut; f.dead -= cut; ctx.tone({ type: 'square', f0: 260 + f.mash * 90, dur: 0.04, vol: 0.03 }); } }
        f.dead -= dt; if (f.dead <= 0) spawnFleet(f, true);
        else if (f.seat && (f.st -= dt) <= 0) { f.st = 0.3; ctx.status(f.seat, { msg: `NEW FLEET IN ${Math.ceil(f.dead)}`, hp: 1 - f.dead / f.build, color: TEAMS[f.team].col }); }
        return;
      }
      // would the beam hit something? the aim line and the phone say so
      if (f.role === 'dread' && (f.lt = (f.lt || 0) - dt) <= 0) { f.lt = 0.2; f.worth = f.cd <= 0 && phase === 'fight' ? beamAim(f)[1] : 0; f.lock = f.worth > 0 ? 1 : 0; }
      if (sp) special(f);
      if (bo && f.bcd <= 0) { f.boost = BOOST_T; f.bcd = BOOST_CD; ctx.tone({ type: 'sawtooth', f0: 90, f1: 260, dur: 0.4, vol: 0.05 }); }
      if (f.charge > 0) { f.charge -= dt; if (f.charge <= 0) { f.charge = 0; fireBeam(f); } }
      // steer: the stick says where to go and which way to point
      const mag = Math.min(1, Math.hypot(sx, sy)), slow = f.charge > 0 ? 0.3 : 1, spd = RL.sp * (f.boost > 0 ? BOOST_K : 1) * slow;
      const want = auto && f.wantHead != null && mag < 0.2 ? f.wantHead : mag > 0.25 ? Math.atan2(-sy, sx) : null;
      if (want != null) { const d = wrapA(want - f.head), tr = RL.turn * (f.charge > 0 ? 0.35 : 1) * (f.boost > 0 ? 1.4 : 1) * dt; f.head = wrapA(f.head + clamp(d, -tr, tr)); }
      const c = flag(f), [lx, lz] = c ? slot(f, c) : [0, 0], lag = c ? Math.hypot(c.x - lx, c.z - lz) : 0, go = lag > 5 ? 0.25 : 1;
      f.ax += sx * spd * go * dt; f.az += -sy * spd * go * dt;
      f.ax = clamp(f.ax, -AX, AX); f.az = clamp(f.az, -AZ, AZ);
      for (const st of ST) { const dx = f.ax - st.x, dz = f.az - st.z, d = Math.hypot(dx, dz), m = st.r + 4; if (d < m) { f.ax = st.x + dx / (d || 1) * m; f.az = st.z + dz / (d || 1) * m; } }
      // the ships chase their places in the formation: stiff enough that a push of the stick shows in a third of a second and a
      // fleet coasts a little when let go (it trailed by 0.4 s and took over a second to reach full speed, which read as a dead stick)
      const vmax = RL.sp * 1.4 * (f.boost > 0 ? BOOST_K : 1);
      for (const s of f.ships) {
        if (!s.alive) continue; const [wx, wz] = slot(f, s); let dvx = (wx - s.x) * 6, dvz = (wz - s.z) * 6; const m = Math.sqrt(dvx * dvx + dvz * dvz); if (m > vmax) { dvx *= vmax / m; dvz *= vmax / m; }
        const k = Math.min(1, dt * 10); s.vx += (dvx - s.vx) * k; s.vz += (dvz - s.vz) * k; s.x += s.vx * dt; s.z += s.vz * dt;
        const da = wrapA(f.head - s.a) * Math.min(1, dt * 5); s.a += da; s.roll = (s.roll || 0) + (clamp(-da / Math.max(dt, 1e-3) * 0.35, -0.4, 0.4) - (s.roll || 0)) * Math.min(1, dt * 4);
      }
      // fighters: circle the carrier, dive at anything close (anything at all while scrambled)
      const car = f.ships[0];
      if (f.role === 'carrier' && car.alive) {
        let up = 0; for (const g of f.fighters) if (g.alive) up++; if (up < FIGHTERS) { f.fz += dt; if (f.fz > 1.7) { f.fz = 0; const g = f.fighters.find(g => !g.alive); if (g) { g.alive = true; g.hp = g.max; g.x = car.x; g.z = car.z; g.vx = g.vz = 0; } } }
        for (const g of f.fighters) {
          if (!g.alive) continue; g.tt -= dt;
          if (g.tt <= 0) { g.tt = 0.3; const t = nearestFoe(g, f.aggro > 0 ? 40 : 18); g.chase = t && (f.aggro > 0 || Math.hypot(t.x - car.x, t.z - car.z) < 22) ? t : null; }
          if (g.chase && !g.chase.alive) g.chase = null;
          const o = T * 1.3 + g.ph, tx = g.chase ? g.chase.x + Math.cos(o * 1.7) * (g.chase.r + 2.5) : car.x + Math.cos(o) * 6, tz = g.chase ? g.chase.z + Math.sin(o * 1.7) * (g.chase.r + 2.5) : car.z + Math.sin(o) * 6;
          const sp2 = f.aggro > 0 ? 22 : 15; let dvx = tx - g.x, dvz = tz - g.z; const m = Math.hypot(dvx, dvz) || 1; dvx = dvx / m * sp2; dvz = dvz / m * sp2;
          const k = Math.min(1, dt * 2.6); g.vx += (dvx - g.vx) * k; g.vz += (dvz - g.vz) * k; g.x += g.vx * dt; g.z += g.vz * dt; g.a = Math.atan2(g.vz, g.vx);
          g.x = clamp(g.x, -AX - 4, AX + 4); g.z = clamp(g.z, -AZ - 4, AZ + 4);
        }
      }
      // the admiral rides the first ship still flying
      if (f.ch) { const h = flag(f); if (h) { f.ch.root.position.set(h.x, RL.deck + Math.sin(T * 2 + h.bob) * 0.12, h.z); f.ch.root.rotation.y = PI / 2 - h.a; f.ch.st.move = f.charge > 0 || f.aggro > 0 || f.bubble > 0 ? 'cheer' : f.boost > 0 ? 'panic' : phase === 'fight' ? 'stand' : f.ch.st.move; } }
      if (f.seat && phase === 'fight') { phone(f); if ((f.st -= dt) <= 0) { f.st = 0.3; ctx.status(f.seat, { msg: `${f.RL.nick} · ${Math.round(fleetHp(f) * 100)}%`, hp: fleetHp(f), color: TEAMS[f.team].col }); } }
    }
    const ALL = [], BIG = [];
    function guns(dt) {
      const all = ALL; all.length = 0;
      for (const f of F) if (!f.dead) { for (const s of f.ships) if (s.alive) all.push(s); for (const s of f.fighters) if (s.alive) all.push(s); }
      for (const s of all) {
        s.tt -= dt; if (s.tt <= 0 || (s.tgt && !s.tgt.alive)) { s.tt = 0.3; s.tgt = nearestFoe(s, s.T.rng); }
        s.cd -= dt; if (!s.tgt || s.cd > 0) continue;
        if (Math.hypot(s.tgt.x - s.x, s.tgt.z - s.z) - s.tgt.r > s.T.rng) { s.tgt = null; continue; }
        s.cd = s.T.rate * (0.85 + Math.random() * 0.3);
        for (let j = 0; j < s.T.n; j++) { const off = s.T.n > 1 ? (j ? 2 : -2.6) : 0.6 * s.r; fireBolt(s.f, s.x + Math.cos(s.a) * off, s.z + Math.sin(s.a) * off, s.tgt, s.T.dmg, s.f.team, s.type === 'fighter'); }
        if (soundT <= 0 && s.type !== 'fighter') { ctx.tone({ type: 'square', f0: 1400 - s.r * 200, f1: 300, dur: 0.06, vol: 0.018 }); soundT = 0.06; }
      }
      // the stations' turrets
      for (const st of ST) { if (!st.alive) continue; for (const tu of st.turrets) { tu.tt -= dt; tu.cd -= dt; if (tu.tt <= 0 || (tu.tgt && !tu.tgt.alive)) { tu.tt = 0.4; tu.tgt = nearestFoe({ f: { team: st.team }, x: tu.x, z: tu.z, type: 'turret' }, 22); } if (tu.tgt) tu.a += wrapA(Math.atan2(tu.tgt.z - tu.z, tu.tgt.x - tu.x) - tu.a) * Math.min(1, dt * 9); if (tu.tgt && tu.cd <= 0) { tu.cd = 0.5; tu.kick = 1; fireBolt(null, tu.x + Math.cos(tu.a) * 2, tu.z + Math.sin(tu.a) * 2, tu.tgt, 12, st.team, false); } } }
      // ships next to their own station get fixed
      for (const s of all) { const st = ST[s.f.team]; if (Math.hypot(s.x - st.x, s.z - st.z) < REGEN_R) s.hp = Math.min(s.max, s.hp + 20 * dt); }
      for (const f of F) if (f.bubble > 0) { const c = flag(f); if (c) for (const s of all) if (s.f.team === f.team && Math.hypot(s.x - c.x, s.z - c.z) < BUBBLE_R) { const h = Math.min(s.max - s.hp, 14 * dt); s.hp += h; f.saved += h; } }
      return all;
    }
    function bump(all) { // ships never sit inside each other, rocks or stations
      const big = BIG; big.length = 0; for (const s of all) if (s.type !== 'fighter') big.push(s);
      for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
        const a = big[i], b = big[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = (a.r + b.r) * 0.85; if (d >= m || d === 0) continue;
        const p = (m - d) / d * 0.5; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p;
      }
      for (const s of big) {
        for (const o of ROCKS) { const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz), m = o.r + s.r * 0.8; if (d < m) { s.x = o.x + dx / (d || 1) * m; s.z = o.z + dz / (d || 1) * m; } }
        for (const o of ST) { const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz), m = o.r + s.r; if (d < m) { s.x = o.x + dx / (d || 1) * m; s.z = o.z + dz / (d || 1) * m; } }
        s.x = clamp(s.x, -AX - 3, AX + 3); s.z = clamp(s.z, -AZ - 3, AZ + 3);
      }
    }
    function stepShots(dt) {
      for (let i = BOLTS.length - 1; i >= 0; i--) {
        const b = BOLTS[i], t = b.tgt; b.life -= dt;
        if (!t.alive || b.life <= 0) { spent(i); continue; }
        const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz), sp = 48 * dt;
        b.a = Math.atan2(dz, dx);
        if (d - t.r * 0.7 <= sp) { hurt(t, b.dmg, b.by); { const hx = t.x - dx / d * t.r * 0.7, hz = t.z - dz / d * t.r * 0.7; burst(hx, hz, b.small ? 1 : 3, 9, b.team ? 0x9ad8ff : 0xffb080, 0.22, 0.28, 1); if (Math.random() < 0.2) boom(hx, hz, b.small ? 0.4 : 0.7, b.team ? 0x9ad8ff : 0xffa080, 0.2); } spent(i); continue; }
        b.x += dx / d * sp; b.z += dz / d * sp;
      }
      for (let i = TORPS.length - 1; i >= 0; i--) {
        const p = TORPS[i]; p.life -= dt; p.sp = Math.min(30, p.sp + dt * 14);
        if (p.tgt && !p.tgt.alive) p.tgt = nearestFoe({ f: { team: p.team }, x: p.x, z: p.z, type: 'torp' }, 30);
        if (p.tgt) { const want = Math.atan2(p.tgt.z - p.z, p.tgt.x - p.x); p.a += clamp(wrapA(want - p.a), -3.2 * dt, 3.2 * dt); }
        p.x += Math.cos(p.a) * p.sp * dt; p.z += Math.sin(p.a) * p.sp * dt;
        if (p.tgt && Math.hypot(p.tgt.x - p.x, p.tgt.z - p.z) < p.tgt.r + 0.5) { hurt(p.tgt, 45, p.by); boom(p.x, p.z, 2.2, 0xffd060, 0.5); if (soundT <= 0) { snd('bt-hit', 0.5, 1.3); soundT = 0.05; } TORPS.splice(i, 1); continue; }
        if (p.life <= 0 || Math.abs(p.x) > AX + 10 || Math.abs(p.z) > AZ + 10) { boom(p.x, p.z, 0.8, 0xffd060, 0.3); TORPS.splice(i, 1); }
      }
    }
    function stepKeg(dt, all) {
      if (keg.fire) { keg.fire.c -= dt; if (keg.fire.c <= 0) { kegBlast(keg.fire.t, keg.fire.by); keg.fire = null; } return; }
      if (keg.lock > 0) { keg.lock -= dt; keg.cont = false; return; }
      if (keg.m <= -100) return kegFire(0); if (keg.m >= 100) return kegFire(1);
      // the side with more by the keg pours, faster the more it has over the other (one stray fighter used to stop it for everybody)
      const w = [0, 0]; for (const s of all) if (Math.hypot(s.x, s.z) < KEG_R) { w[s.f.team] += s.T.w; s.f.near = T; }
      const d = w[1] - w[0]; keg.cont = w[0] > 0 && w[1] > 0 && Math.abs(d) < 0.5; keg.to = keg.cont ? 0 : Math.sign(d);
      if (keg.cont) return;
      if (d) { keg.m += Math.sign(d) * 100 / KEG_FILL * dt * Math.min(1.6, 0.5 + Math.abs(d) * 0.22) * (surge ? 2 : 1); for (const f of F) if (f.near === T && f.team === (d > 0 ? 1 : 0)) f.pour += dt; }
      else keg.m -= Math.sign(keg.m) * Math.min(Math.abs(keg.m), 3 * dt);
      if (keg.m <= -100) kegFire(0); else if (keg.m >= 100) kegFire(1);
    }

    // ================= drawing =================
    const BC = TEAMS.map(t => new THREE.Color(t.hull)), WHITE = new THREE.Color(0xffffff), HOT = new THREE.Color(0xffa850).multiplyScalar(0.55);
    function draw(dt) {
      const put = (s, y = 0) => {
        const I = INST[s.type]; if (!s.alive) { I.hull.setMatrixAt(s.idx, ZERO); I.trim.setMatrixAt(s.idx, ZERO); return; }
        const bob = Math.sin(T * 1.6 + s.bob) * 0.15, bank = s.type === 'fighter' ? clamp(wrapA(Math.atan2(s.vz, s.vx) - s.a) * 2, -0.6, 0.6) : s.roll || 0;
        Q.setFromEuler(EU.set(bank, -s.a, 0, 'YXZ')); M4.compose(V.set(s.x, y + bob, s.z), Q, S.setScalar(1)); I.hull.setMatrixAt(s.idx, M4); I.trim.setMatrixAt(s.idx, M4);
        s.flash = Math.max(0, s.flash - dt); s.fc -= dt; I.hull.setColorAt(s.idx, CL.copy(BC[s.f.team]).lerp(WHITE, s.flash > 0 ? 0.45 : 0));
      };
      for (const f of F) { for (const s of f.ships) put(s); for (const s of f.fighters) put(s, 0.8); }
      for (const I of Object.values(INST)) { I.hull.instanceMatrix.needsUpdate = I.trim.instanceMatrix.needsUpdate = true; I.hull.instanceColor.needsUpdate = true; }
      // bolts: short bright streaks
      let n = 0; for (const b of BOLTS) { Q.setFromAxisAngle(Y, -b.a); M4.compose(V.set(b.x, 0.9, b.z), Q, S.set(b.small ? 1.1 : 2.4, b.small ? 0.7 : 1, b.small ? 0.7 : 1)); boltM.setMatrixAt(n, M4); boltM.setColorAt(n, teamBolt[b.team]); n++; }
      boltM.count = n; boltM.instanceMatrix.needsUpdate = true; if (n) boltM.instanceColor.needsUpdate = true;
      n = 0; for (const p of TORPS) { M4.compose(V.set(p.x, 0.9, p.z), Q.setFromAxisAngle(Y, -p.a), S.set(2.2, 1, 1)); torpM.setMatrixAt(n, M4); torpM.setColorAt(n, CL.set(p.team ? 0x9af0ff : 0xffd080)); n++; }
      torpM.count = n; torpM.instanceMatrix.needsUpdate = true; if (n) torpM.instanceColor.needsUpdate = true;
      n = 0; for (let i = BOOMS.length - 1; i >= 0; i--) { const b = BOOMS[i]; b.t += dt; const k = b.t / b.life; if (k >= 1) { BOOMS.splice(i, 1); continue; } M4.compose(V.set(b.x, b.y, b.z), Q.setFromAxisAngle(VIEW, b.a), S.setScalar(b.size * (0.35 + 0.65 * Math.sqrt(k)))); boomM.setMatrixAt(n, M4); boomM.setColorAt(n, CL.copy(b.col).multiplyScalar(Math.pow(1 - k, 2.2))); n++; }
      boomM.count = n; boomM.instanceMatrix.needsUpdate = true; if (n) boomM.instanceColor.needsUpdate = true;
      // bubbles
      n = 0; for (const f of F) if (f.bubble > 0) { const c = flag(f); if (!c) continue; const k = Math.min(1, f.bubble * 3, (BUBBLE_T - f.bubble) * 5); M4.compose(V.set(c.x, 0, c.z), Q.identity(), S.set(BUBBLE_R * k, BUBBLE_R * 0.38 * k, BUBBLE_R * k)); bubbleM.setMatrixAt(n, M4); bubbleM.setColorAt(n, CL.set(TEAMS[f.team].bolt).multiplyScalar(0.6 + Math.sin(T * 8) * 0.1)); n++; }
      bubbleM.count = n; bubbleM.instanceMatrix.needsUpdate = true; if (n) bubbleM.instanceColor.needsUpdate = true;
      // a ring under every admiral's lead ship, in their colour
      n = 0; for (const f of F) { const c = flag(f); if (f.dead || !c) continue; M4.compose(V.set(c.x, -0.6, c.z), Q.identity(), S.setScalar(c.r + 1.5)); ringM.setMatrixAt(n, M4); const k = fleetHp(f); ringK.array[n] = k; ringM.setColorAt(n, k < 0.3 && Math.floor(T * 5) % 2 ? WHITE : f.c3); n++; }
      ringK.needsUpdate = true; ringM.count = n; ringM.instanceMatrix.needsUpdate = true; if (n) ringM.instanceColor.needsUpdate = true;
      // beams: the dreadnought's aim line while it is ready, the charge, the shot, the keg cannon
      n = 0; const beam = (x, z, a, len, w, col, y = 1) => { if (n >= BEAM_CAP) return; Q.setFromAxisAngle(Y, -a); M4.compose(V.set(x, y, z), Q, S.set(len, w * 0.5, w)); beamM.setMatrixAt(n, M4); beamM.setColorAt(n, col); n++; };
      for (const f of F) if (f.role === 'dread' && !f.dead && phase === 'fight') { const c = flag(f); if (!c) continue; const x0 = c.x + Math.cos(f.head) * 4.5, z0 = c.z + Math.sin(f.head) * 4.5, len = beamEnd(x0, z0, Math.cos(f.head), Math.sin(f.head));
        if (f.charge > 0) { const k = 1 - f.charge / BEAM_CHARGE; beam(x0, z0, f.head, len, 0.15 + k * 0.6, CL.set(TEAMS[f.team].bolt).multiplyScalar(0.4 + k * 0.6 + Math.sin(T * 40) * 0.15)); }
        else if (f.cd <= 0) beam(x0, z0, f.head, len, f.lock ? 0.42 : 0.24, CL.set(TEAMS[f.team].bolt).lerp(WHITE, f.lock ? 0.5 : 0).multiplyScalar(f.lock ? 0.75 + Math.sin(T * 14) * 0.2 : 0.22)); }
      for (let i = BEAMS.length - 1; i >= 0; i--) { const b = BEAMS[i]; b.t -= dt; if (b.t <= 0) { BEAMS.splice(i, 1); continue; } const k = b.t / b.life; const w = b.w * (0.4 + 0.6 * k) * (1 + Math.sin(T * 50) * 0.08); beam(b.x, b.z, b.a, b.len, w * 1.6, CL.copy(b.col).multiplyScalar(0.3 * k)); beam(b.x, b.z, b.a, b.len, w, CL.copy(b.col).multiplyScalar(0.45 + 0.4 * k)); beam(b.x, b.z, b.a, b.len, w * 0.35, CL.set(0xffffff).multiplyScalar(k)); }
      if (keg.fire) { const st = ST[keg.fire.t], k = 1 - keg.fire.c / (ctx.test ? 0.6 : 2.2); const x0 = st.x + st.dir * 7, a = st.team ? PI : 0, L = Math.abs(ST[1 - st.team].x - st.x) - 7, blink = Math.floor(T * 7) % 2 ? 1 : 0.45;
        for (const z of [-4, 4]) beam(x0, z, a, L, 0.22, CL.set(0xff4030).multiplyScalar(blink), -0.7); beam(x0, 0, a, L, 8, CL.set(0xff4030).multiplyScalar(0.1 * blink), -2.6); // the lane it will burn: get out of it
        beam(x0, 0, a, L, 0.3 + k * 1.2, CL.set(0xffc23a).multiplyScalar(0.25 + k * 0.5 + Math.sin(T * 30) * 0.1)); }
      for (let i = n; i < BEAM_CAP; i++) beamM.setMatrixAt(i, ZERO);
      beamM.instanceMatrix.needsUpdate = true; beamM.instanceColor.needsUpdate = true;
      // engine trails: every ship leaves a short glowing wake in its admiral's colour (longer and hotter on BOOST)
      trailT -= dt; const emit = trailT <= 0; if (emit) trailT = 0.028;
      if (emit && phase !== 'end') for (const f of F) { if (f.dead) continue; const hot = f.boost > 0;
        for (const s of f.ships) if (s.alive) { const sp2 = Math.hypot(s.vx, s.vz); if (sp2 < 0.6 && !hot) continue; const bx = s.x - Math.cos(s.a) * s.r * 1.15, bz = s.z - Math.sin(s.a) * s.r * 1.15; spark(bx + (Math.random() - 0.5) * 0.3, 0.6, bz + (Math.random() - 0.5) * 0.3, -Math.cos(s.a) * (hot ? 6 : 2), 0, -Math.sin(s.a) * (hot ? 6 : 2), (hot ? 0.42 : 0.32) * (0.6 + s.r * 0.25), hot ? HOT : f.c3, hot ? 0.5 : 0.35, -0.4); }
        if (Math.random() < 0.5) for (const g of f.fighters) if (g.alive) spark(g.x - Math.cos(g.a) * 0.6, 1.3, g.z - Math.sin(g.a) * 0.6, 0, 0, 0, 0.2, f.c3, 0.25, -0.5); }
      // a ship on its last legs trails smoke and flames
      if (emit && phase !== 'end') for (const f of F) for (const s of f.ships) if (s.alive && s.hp < s.max * 0.4 && Math.random() < 0.3) { spark(s.x + (Math.random() - 0.5) * s.r, 1.3, s.z + (Math.random() - 0.5) * s.r, 0, 1.5, 0, 0.3 + s.r * 0.09, Math.random() < 0.6 ? 0xff7a20 : 0xffd060, 0.4, -0.4); if (Math.random() < 0.22) smoke(s.x - Math.cos(s.a) * s.r * 0.6, s.z - Math.sin(s.a) * s.r * 0.6, 0.4 + s.r * 0.22, 0.8, 1.5); }
      // a hurt station smokes, then burns
      for (const st of ST) { const k = st.hp / st.max; if (!st.alive || k > 0.6 || Math.random() > (k < 0.3 ? 0.7 : 0.3) * dt * 30) continue; const a = Math.random() * TAU, r = Math.random() * 5;
        spark(st.x + Math.cos(a) * r, 2, st.z + Math.sin(a) * r, (Math.random() - 0.5) * 1.5, 3 + Math.random() * 3, (Math.random() - 0.5) * 1.5, 0.5 + Math.random() * 0.5, Math.random() < 0.6 ? 0xff7a20 : 0xffd060, 0.8, 0.4); if (Math.random() < 0.35) smoke(st.x + Math.cos(a) * r, st.z + Math.sin(a) * r, k < 0.3 ? 2 : 1.3, 1.6, 3); }
      n = 0; for (let i = SPARKS.length - 1; i >= 0; i--) { const p = SPARKS[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { SPARE.push(p); SPARKS[i] = SPARKS[SPARKS.length - 1]; SPARKS.pop(); continue; }
        const dr = Math.max(0, 1 - dt * 2.5); p.vx *= dr; p.vz *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        M4.compose(V.set(p.x, p.y, p.z), Q.identity(), S.setScalar(Math.max(0.01, p.size * (1 + p.grow * k)))); sparkM.setMatrixAt(n, M4); sparkM.setColorAt(n, CL.copy(p.col).multiplyScalar(1 - k)); n++; }
      sparkM.count = n; sparkM.instanceMatrix.needsUpdate = true; if (n) sparkM.instanceColor.needsUpdate = true;
      n = 0; for (const f of F) { const c = flag(f); if (f.dead || !c || phase !== 'fight') continue; const r = c.r + 2.2 + Math.sin(T * 6) * 0.15; Q.setFromAxisAngle(Y, -f.head); M4.compose(V.set(c.x + Math.cos(f.head) * r, -0.55, c.z + Math.sin(f.head) * r), Q, S.setScalar(f.role === 'dread' ? 1.4 : 1)); chevM.setMatrixAt(n, M4); chevM.setColorAt(n, f.c3); n++; }
      chevM.count = n; chevM.instanceMatrix.needsUpdate = true; if (n) chevM.instanceColor.needsUpdate = true;
      n = 0; for (let i = PINGS.length - 1; i >= 0; i--) { const p = PINGS[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { PINGS.splice(i, 1); continue; } M4.compose(V.set(p.x, -0.5, p.z), Q.identity(), S.setScalar(p.r0 + (p.r1 - p.r0) * Math.sqrt(k))); pingM.setMatrixAt(n, M4); pingM.setColorAt(n, CL.copy(p.col).multiplyScalar(1 - k)); n++; }
      pingM.count = n; pingM.instanceMatrix.needsUpdate = true; if (n) pingM.instanceColor.needsUpdate = true;
      // stations, keg
      let gi = 0; for (const st of ST) { st.flash = Math.max(0, st.flash - dt); st.root.rotation.y += dt * 0.12 * (st.team ? -1 : 1); st.root.position.y = st.flash > 0 ? 0.25 : 0; if (st.gone) st.fix.visible = false;
        for (const tu of st.turrets) { tu.kick = Math.max(0, tu.kick - dt * 6); if (st.gone) gunM.setMatrixAt(gi++, ZERO); else { M4.compose(V.set(tu.x - Math.cos(tu.a) * tu.kick * 0.4, 2.1 + st.root.position.y, tu.z - Math.sin(tu.a) * tu.kick * 0.4), Q.setFromAxisAngle(Y, -tu.a), S.setScalar(1)); gunM.setMatrixAt(gi++, M4); } } }
      gunM.instanceMatrix.needsUpdate = true; ROCKS.turn(dt);
      // smoke and wreckage
      let puffs = 0; for (let i = 0; i < SMOKE_CAP; i++) { const p = SMOKE[i]; if (!p.on) continue; puffs++; p.t += dt; const k = p.t / p.life; if (k >= 1) { p.on = false; PUFF.set(i, 0, 0, 0, 0, null, 0); continue; } p.x += p.vx * dt; p.z += p.vz * dt; PUFF.set(i, p.x, p.y + k * 1.5, p.z, p.size * (0.6 + k * 1.1), k < 0.18 ? 0x8a5a3a : 0x3a3640, 0.62 * (1 - k)); }
      PUFF.mesh.visible = puffs > 0; PUFF.flush();
      n = 0; for (let i = WRECK.length - 1; i >= 0; i--) { const p = WRECK[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { WRECK.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; M4.compose(V.set(p.x, p.y, p.z), Q.setFromAxisAngle(p.ax, p.a), S.setScalar(p.size * (1 - k * k))); wreckM.setMatrixAt(n, M4); wreckM.setColorAt(n, CL.set(p.col)); n++; }
      wreckM.count = n; wreckM.instanceMatrix.needsUpdate = true; if (n) wreckM.instanceColor.needsUpdate = true;
      keg.root.rotation.y += dt * 0.3; keg.km.position.y = 2 + Math.sin(T * 1.2) * 0.3;
      const km = keg.m / 100, seg = keg.fire ? 72 : Math.round(Math.abs(km) * 72); keg.arc.geometry.setDrawRange(0, seg * 6); keg.arc.rotation.z = (keg.fire ? 0 : km < 0 ? PI : 0) - seg / 72 * PI; keg.arc.material.color.set(keg.fire ? 0xffe08a : TEAMS[km < 0 ? 0 : 1].col);
      keg.ring.material.color.set(keg.fire || keg.lock > 0 ? 0x553a10 : keg.cont ? (Math.floor(T * 6) % 2 ? 0xffffff : 0xffc23a) : keg.to < 0 ? TEAMS[0].col : keg.to > 0 ? TEAMS[1].col : 0xffc23a);
      for (const f of F) { f.tag.visible = !f.dead; const c = flag(f); if (c) f.tag.position.set(c.x, 6.5 + (f.role === 'dread' ? 2 : 0), c.z - c.r - 1.5); if (f.ch) f.ch.update(T, dt); }
    }
    const EU = new THREE.Euler(); let trailT = 0;

    // ================= start =================
    F.forEach(spawnFleet);
    for (const f of F) if (f.seat) ctx.status(f.seat, { msg: `${TEAMS[f.team].name} · ${f.RL.name}`, color: TEAMS[f.team].col });
    ctx.banner('RED vs BLUE', `${TEAMS[0].name} vs ${TEAMS[1].name} · blow up their station`, ctx.test ? 0.8 : 3.4);
    G.update = dt0 => {
      for (let i = LATER.length - 1; i >= 0; i--) if ((LATER[i].t -= dt0) <= 0) LATER.splice(i, 1)[0].fn();
      const dt = Math.min(0.05, dt0) * ts; T += dt; soundT -= dt0; pt -= dt0;
      if ((sayT -= dt0) <= 0) el.say.classList.remove('pop');
      for (let i = feedQ.length - 1; i >= 0; i--) { if ((feedQ[i].t -= dt0) <= 0) { feedQ[i].d.remove(); feedQ.splice(i, 1); } }
      if (phase === 'intro' && pt <= 0) { phase = 'fight'; ctx.banner('FIGHT', '', 0.8); say(pickOf(SAY.start)); ctx.tone({ type: 'square', f0: 440, f1: 880, dur: 0.3, vol: 0.1 }); }
      if (phase === 'fight') { const c0 = clock; clock -= dt;
        if (c0 > 60 && clock <= 60 && LIMIT > 90) { surge = true; ctx.banner('LAST MINUTE', 'the keg fills twice as fast · fleets rebuild faster', ctx.test ? 0.8 : 2.4); hud.classList.add('surge'); ctx.tone({ type: 'sawtooth', f0: 220, f1: 660, dur: 0.6, vol: 0.08 }); }
        if (clock <= 10 && Math.ceil(c0) !== Math.ceil(clock)) ctx.tone({ type: 'square', f0: clock <= 3 ? 1320 : 880, dur: 0.08, vol: 0.06 });
        if (clock <= 0) { clock = 0; const a = ST[0].hp / ST[0].max, b = ST[1].hp / ST[1].max; const d = [0, 1].map(t => F.filter(f => f.team === t).reduce((s, f) => s + f.dmg, 0)); win(Math.abs(a - b) > 0.005 ? (a > b ? 0 : 1) : (d[0] >= d[1] ? 0 : 1), 'time'); } }
      if (phase === 'end') { ts = Math.min(1, ts + dt0 * 0.25); if (pt <= 0 && !G.done) finish(); }
      for (const f of F) stepFleet(f, dt);
      let all = [];
      if (phase === 'fight') { all = guns(dt); bump(all); stepShots(dt); stepKeg(dt, all); }
      else if (phase === 'end') stepShots(dt);
      draw(dt);
      if (phase !== 'intro' && (hudT -= dt0) <= 0) { hudT = 0.1; paintHud(); }
      // camera
      if (phase === 'intro') { const k = 1 - Math.max(0, pt) / INTRO; cam.x = (1 - k) * -30; cam.z = 0; cam.k = 0.45 + 0.55 * k * k * (3 - 2 * k); }
      else if (phase === 'end' && why === 'boom') { const lost = ST[1 - winner]; cam.x += (lost.x * 0.7 - cam.x) * Math.min(1, dt0 * 1.5); cam.k += (0.72 - cam.k) * Math.min(1, dt0 * 1.5); }
      else { // a little closer while everybody is near the middle; both stations stay in the picture
        let w = 0.94; for (const f of F) { const c = !f.dead && flag(f); if (c) w = Math.max(w, (Math.abs(c.x) + c.r + 5) / 60, (Math.abs(c.z) + c.r + 7) / 37); }
        cam.x += (0 - cam.x) * Math.min(1, dt0 * 2); cam.k += (Math.min(1, w) - cam.k) * Math.min(1, dt0 * (w > cam.k ? 1.6 : 0.5)); }
      shake = Math.max(0, shake - dt0 * 2.2); const sh = shake * shake * 1.4, kk = cam.k * fit();
      camera.position.set(cam.x + (Math.random() - 0.5) * sh, 90 * kk, cam.z + 50 * kk + (Math.random() - 0.5) * sh); camera.lookAt(cam.x, 0, cam.z + 3.5);
    };
    function finish() {
      const t = winner < 0 ? 0 : winner, did = f => f.dmg + f.saved, crew = F.filter(f => f.seat), mvp = (crew.some(f => f.seat.on) ? crew.filter(f => f.seat.on) : crew).sort((a, b) => did(b) - did(a))[0]; // (a phone that is asleep is flown by the computer: that is nobody's MVP)
      G.results = crew.map(f => { const won = f.team === t; return { id: f.seat.uid, take: Math.min(4, (won ? 0 : 2) + Math.min(2, f.wipes)), give: f === mvp ? 3 : won ? 1 : 0, win: won, note: f === mvp ? f.saved > f.dmg ? `MVP · soaked up ${Math.round(f.saved)} damage` : `MVP · ${Math.round(f.dmg)} damage` : f.wipes ? `Sunk ${f.wipes}×` : `${f.kills} ships sunk` }; });
      G.headline = why === 'boom' ? `The ${TEAMS[t].name} blew up the ${TEAMS[1 - t].name} station` : `The ${TEAMS[t].name} win on the clock (${Math.round(ST[t].hp / ST[t].max * 100)}% station left)`;
      G.done = true;
    }
    // test hooks
    G.special = i => special(F[i]); G.kill = t => { ST[t].hp = 1; hurt(ST[t], 10, null); }; G.wipe = i => { for (const s of [...F[i].ships, ...F[i].fighters]) if (s.alive) kill(s, null); };
    G.sink = (i, n) => { for (const s of live(F[i]).slice(0, n)) kill(s, null); };
    G.place = (i, x, z, a) => { const f = F[i]; f.ax = x; f.az = z; if (a != null) f.head = a; for (const s of f.ships) { const [wx, wz] = slot(f, s); s.x = wx; s.z = wz; s.vx = s.vz = 0; s.a = f.head; } };
    G.fx = { beamM, boltM, torpM, boomM };
    G.hurtStation = (t, amt) => hurt(ST[t], amt, null); G.setKeg = m => { keg.m = m; }; G.worth = i => beamAim(F[i])[1]; G.beamEnd = beamEnd; G.hp = i => fleetHp(F[i]);
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.dispose = () => { for (const f of F) { if (f.ch) f.ch.dispose(); f.tag.material.map.dispose(); f.tag.material.dispose(); } for (const I of Object.values(INST)) { I.hull.dispose(); I.trim.dispose(); } PUFF.mesh.dispose(); for (const m of [gunM, wreckM, boltM, torpM, boomM, bubbleM, ringM, beamM, sparkM, chevM, pingM]) m.dispose(); for (const o of own) o.dispose && o.dispose(); };
    G.resize(innerWidth, innerHeight);
    return G;
  },
};
