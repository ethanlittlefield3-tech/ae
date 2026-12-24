// ---------- DRONE STRIKE: a backyard barbecue, one drone full of water balloons, and nowhere good to hide ----------
// The TV is a camera high over the yard. One friend flies the drone from the deck (DROP a balloon, SCAN in thermal);
// everyone else hides under the tables, the trees, the trampoline and the gazebo. Under cover you vanish from the TV, but
// run under there and the cover rustles. Beers on the open grass score points, so nobody can sit still forever. Balloons
// break covers, too. Whoever is soaked throws flip-flops at the drone from the deck. Everybody flies once.
// No physics engine: hiders are circles, covers are boxes and circles.
//
// What you see is where it is: the camera is far away with a long lens, and whatever stands high (a roof, a treetop, the
// drone) is moved along the camera's line of sight (lift) until it is drawn exactly over its own spot on the grass. Before,
// a treetop was drawn more than its own radius away from the place it hid you, and the drone up to four metres off its ring.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { glowTex } from '../dress.js';
import { softPuffs } from '../puffs.js';

const PI = Math.PI, X0 = -13, X1 = 13, Z0 = -7.6, Z1 = 6.6, RAD = 0.38;
const RUN = 4.4, SNEAK = 2.1, DIVE_V = 11, DIVE_T = 0.3, DIVE_CD = 1.5;
// (FALL and SPLASH are a pair: at full run you cover 1.1 m between seeing a balloon let go and its landing, so a straight hit has to be DIVEd out of)
const FLY = 9.5, DRONE_Y = 4.2, FALL = 0.6, SPLASH = 1.5, BALLS = 4, SCANS = 3, SCAN_T = 1.7, SCAN_CD = 3;
const CANS = 3, CAN_R = 0.8, CAN_EVERY = 2.6;
const FLOP_T = 0.55, FLOP_R = 1.15, FLOP_CD = 3.2, STUN = 0.8, GRACE = 2.4; // a soaked friend's flip-flop: how long it flies, how near is a hit, how often, how long the drone reels, and how long until the next can hit
const CAM_X = 1.25, CAM_Y = 61.2, CAM_Z = 19.0, LOOK_Z = 0.3, VIEW = 15.9; // the long lens: 73 degrees down from 64 m away, a step to the right so that the score list has the neighbours' side and covers no lawn
const lift = (g, x, z, y, up = 0) => g.position.set(x + (CAM_X - x) * y / CAM_Y, y, z + (CAM_Z - z) * y / CAM_Y - up); // put g at height y so that it is drawn over (x, z) on the grass (or `up` metres above it on the screen)
// the covers: a rect (w, d) or a circle (r); hp = balloons it takes; top: how high its roof is; how it breaks
const COVERS = [
  { k: 'gazebo', name: 'THE GAZEBO', y: 2.3, x: -9.2, z: -4.3, w: 3.6, d: 3.4, hp: 5 },
  { k: 'tree', name: 'THE BIG OAK', y: 2.9, x: -2.6, z: -4.9, r: 2.1, hp: 4 },
  { k: 'tramp', name: 'THE TRAMPOLINE', y: 0.9, x: 3.6, z: -4.1, r: 1.75, hp: 3 },
  { k: 'tree', name: 'THE MAPLE', y: 2.9, x: 9.8, z: -4.9, r: 1.9, hp: 4 },
  { k: 'table', name: 'THE PICNIC TABLE', y: 0.8, x: -5.6, z: 1.4, w: 2.8, d: 1.5, hp: 3 },
  { k: 'bush', name: 'THE HEDGE', y: 0.75, x: 0.6, z: 0.2, r: 1.15, hp: 2 },
  { k: 'umbrella', name: 'THE UMBRELLA', y: 2.2, x: 5.6, z: 2, r: 1.55, hp: 2 },
  { k: 'house', name: 'THE PLAYHOUSE', y: 1.5, x: 10.6, z: 2.3, w: 2.2, d: 1.9, hp: 3 },
  { k: 'bush', name: 'THE ROSE BUSH', y: 0.75, x: -11.4, z: 2.6, r: 1.1, hp: 2 },
  { k: 'table', name: 'THE KIDS TABLE', y: 0.8, x: -1.4, z: 4.4, w: 2.4, d: 1.3, hp: 2 },
];
const SAY = {
  soak: (a, b) => [`${a} SOAKED ${b}`, `${b} IS DRENCHED`, `DIRECT HIT ON ${b}`, `${b} WILL NEED A TOWEL`, `${a} GOT ${b}`],
  miss: ['MISSED', 'JUST THE LAWN', 'THE GRASS SAYS THANKS', 'SPLASH. NOBODY.'],
  wreck: c => [`${c} IS DOWN`, `${c} IS GONE`, `BYE BYE ${c}`],
  can: n => [`${n} GRABBED A BEER`, `${n} WENT FOR THE COLD ONE`, `${n} RISKED IT FOR A BEER`],
  hit: n => [`${n} HIT THE DRONE`, `A FLIP-FLOP FROM ${n}`, `${n} STILL HAS AN ARM`],
  heckle: n => [`${n}: YOU MISSED`, `${n}: MY GRANDMA FLIES BETTER`, `${n}: TO THE LEFT`, `${n}: NOT EVEN CLOSE`, `${n}: BOO`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const inside = (c, x, z, m = 0.12) => c.r ? Math.hypot(x - c.x, z - c.z) < c.r - m : Math.abs(x - c.x) < c.w / 2 - m && Math.abs(z - c.z) < c.d / 2 - m;

export default {
  id: 'dronestrike', title: 'DRONE STRIKE', color: '#4FE3FF', phoneBg: '#06121A', music: 'buzzkill', musicVol: 0.4,
  tagline: 'One drone. Forty water balloons. Nowhere good to hide.',
  tags: ['Top-down', 'One pilot vs everyone', 'A pilot each round'],
  story: 'One of you flies a drone full of water balloons. Everyone else hides.',
  how: ['THE PILOT: fly over people and DROP balloons. SCAN shows who is hiding. Everybody flies once.', 'EVERYONE ELSE: hide under trees and tables. Move slowly, or they shake.', 'Balloon shadow on you? DIVE.', 'Soaked? HECKLE throws a flip-flop. Hit the drone to make it spin.'],
  phone: 'PILOT\nStick: fly\nDROP: a balloon\nSCAN: see who is hiding\n\nHIDING\nStick: run (a little: creep)\nDIVE: jump out of the way\nSoaked: HECKLE',
  drinks: 'Soaked: drink 1. Pilot who soaks nobody: drink 2. Most points hands out 2.',
  wins: 'Most points: a beer 1, staying dry 3. The pilot: 2 a friend soaked, 3 more for everyone.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('dsr', n))); // everybody flies once: with more friends each flight is shorter
    const CLOCK = Math.max(10, ctx.opt('dst', Math.round(Math.max(36, Math.min(60, 230 / n))))), HIDE = TEST ? 1 : Math.max(2, ctx.opt('dshide', 7)), IDLE = ctx.opt('dsidle', TEST ? 1e9 : 9);
    // one friend to find wants fewer balloons than six: the more hide, the faster the drone loads and the sooner a cover gives
    const RELOAD = Math.max(0.6, 1.6 - n * 0.165), hpOf = d => n > 5 ? Math.round(d.hp * 0.55) : n > 4 ? Math.round(d.hp * 0.75) : d.hp;
    const deco = rng(11); // (the yard's own dice: the same yard every time)
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3c6a2c);
    const camera = new THREE.PerspectiveCamera(VIEW, innerWidth / innerHeight, 30, 90); camera.position.set(CAM_X, CAM_Y, CAM_Z); camera.lookAt(CAM_X, 0, LOOK_Z);
    scene.add(new THREE.HemisphereLight(0xd8ecff, 0x40552a, 1.7));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-8, 24, -3); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 13, bottom: -13, near: 1, far: 60 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['ds-splash', 'kenney-impact/impactSoft_heavy_002.ogg'], ['ds-wreck', 'kenney-impact/impactPlank_medium_002.ogg'], ['ds-can', 'kenney-impact/impactGlass_light_001.ogg'], ['ds-scan', 'kenney-scifi/computerNoise_000.ogg'], ['ds-win', 'kenney-jingles/jingles_PIZZI07.ogg']]) ctx.sound(nm, f);

    // ----- the yard: one painted picture for all the ground, then the fence, the deck and what stands about -----
    const still = new THREE.Group(); // everything that never moves and casts a shadow: one mesh
    {
      const GX = 19, GZ0 = -11, GZ1 = 8, c = document.createElement('canvas'), W = c.width = L.sh ? 1536 : 1024, S = W / (GX * 2), H = c.height = Math.round((GZ1 - GZ0) * S), x = c.getContext('2d');
      const u = v => (v + GX) * S, w = v => (v - GZ0) * S, box = (col, x0, z0, x1, z1) => { x.fillStyle = col; x.fillRect(u(x0), w(z0), (x1 - x0) * S, (z1 - z0) * S); };
      const spot = (px, pz, rx, rz, col, a) => { x.save(); x.translate(u(px), w(pz)); x.scale(rx * S, rz * S); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col + a + ')'); g.addColorStop(0.6, col + a * 0.7 + ')'); g.addColorStop(1, col + '0)'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); };
      const FX0 = X0 - 0.6, FX1 = X1 + 0.6, FZ = Z0 - 0.6;
      // next door: a drive on the left, somebody's longer grass on the other sides
      box('#4a7a30', -GX, GZ0, GX, GZ1); box('#a9a59b', -GX, GZ0, FX0 - 0.35, GZ1); for (let z = GZ0; z < GZ1; z += 3) box('#8f8b82', -GX, z, FX0 - 0.35, z + 0.07);
      // the lawn, mown in stripes, with a softer band across
      for (let i = 0; i < 17; i++) box(i % 2 ? '#548f39' : '#62a344', FX0 + i * 1.6, FZ, Math.min(FX1, FX0 + i * 1.6 + 1.6), GZ1);
      for (let i = 0; i < 5; i++) if (i % 2) { x.globalAlpha = 0.1; box('#fff6c0', FX0, FZ + i * 3.1, FX1, FZ + i * 3.1 + 3.1); x.globalAlpha = 1; }
      for (let i = 0; i < 9000; i++) { const px = deco() * W, pz = deco() * H; x.strokeStyle = deco() < 0.5 ? '#2f6a2255' : '#8ccc5a55'; x.lineWidth = 1 + deco(); x.beginPath(); x.moveTo(px, pz); x.lineTo(px + (deco() - 0.5) * 4, pz - 3 - deco() * 5); if (px > u(FX0 - 0.35)) x.stroke(); }
      for (const [px, pz, r] of [[-7, 4.6, 2], [3.6, -1.6, 1.8], [-4, -1.6, 2.4], [8, 0.4, 1.7], [1.6, 5.4, 2.4], [-11.5, 5, 1.6]]) spot(px, pz, r, r * 0.6, 'rgba(196,178,96,', 0.34); // where feet have worn it
      for (let i = 0; i < 90; i++) { x.fillStyle = ['#f7f3d4', '#ffd23a', '#ffffff'][i % 3]; x.beginPath(); x.arc(u(X0 + deco() * 26), w(Z0 + 1 + deco() * 13), 1.5 + deco() * 1.4, 0, 7); x.fill(); } // daisies and dandelions
      // the flower bed along the back fence and down the right side
      box('#5b3d26', FX0, FZ, FX1, FZ + 0.62); box('#5b3d26', FX1 - 0.55, FZ, FX1, GZ1);
      for (let i = 0; i < 420; i++) { const side = deco() < 0.3; x.fillStyle = ['#ff5a7a', '#ffd23a', '#f4f0ff', '#c77cff', '#ff8a3a', '#2f7a2a', '#3f9a38', '#2f7a2a'][Math.floor(deco() * 8)]; x.beginPath(); x.arc(side ? u(FX1 - 0.1 - deco() * 0.36) : u(FX0 + deco() * 27), side ? w(FZ + deco() * 14.5) : w(FZ + 0.1 + deco() * 0.42), 2 + deco() * 3, 0, 7); x.fill(); }
      // stepping stones from the deck to the gazebo
      for (let i = 0; i < 12; i++) { const t = i / 11, px = 2 - t * 9.6 + Math.sin(t * 7) * 0.5, pz = 6.2 - t * 8.2 + Math.sin(t * 5) * 0.7; x.fillStyle = '#2f5a2266'; x.beginPath(); x.ellipse(u(px) + 2, w(pz) + 3, 0.46 * S, 0.33 * S, t * 3, 0, 7); x.fill(); x.fillStyle = ['#b9b4a6', '#a7a396', '#c4bfb0'][i % 3]; x.beginPath(); x.ellipse(u(px), w(pz), 0.44 * S, 0.31 * S, t * 3, 0, 7); x.fill(); }
      // shade: under every cover, along the fence and at the foot of the deck
      for (const d of COVERS) spot(d.x, d.z, (d.r || d.w / 2) * 1.25, (d.r || d.d / 2) * 1.25, 'rgba(14,40,16,', 0.62);
      for (const [x0, z0, x1, z1, gx, gz] of [[FX0, FZ, FX1, FZ + 1.3, 0, 1], [FX0, FZ, FX0 + 1.1, GZ1, 1, 0]]) { const g = x.createLinearGradient(u(x0), w(z0), gx ? u(x1) : u(x0), gz ? w(z1) : w(z0)); g.addColorStop(0, 'rgba(10,30,12,.5)'); g.addColorStop(1, 'rgba(10,30,12,0)'); x.fillStyle = g; x.fillRect(u(x0), w(z0), (x1 - x0) * S, (z1 - z0) * S); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(GX * 2, GZ1 - GZ0)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -PI / 2; g.position.set(0, 0, (GZ0 + GZ1) / 2); g.receiveShadow = true; scene.add(g);

      const flat = new THREE.Group(), A = (...m) => still.add(...m); // flat: on the ground, takes shadows and casts none
      // the fence: two rails and pickets on three sides
      const fence = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (const y of [0.35, 0.95]) A(P(new THREE.BoxGeometry(l, 0.12, 0.1), 0xd9c9a8, [cx, y, cz], { r: [0, -a, 0] })); for (let i = 0; i <= l / 0.55; i++) { const t = i * 0.55 / l; A(P(new THREE.BoxGeometry(0.24, 1.25, 0.09), i % 7 ? 0xf0e6d0 : 0xe2d4b4, [x0 + (x1 - x0) * t, 0.62, z0 + (z1 - z0) * t], { r: [0, -a, 0] })); } };
      fence(FX0, FZ, FX1, FZ); fence(FX0, FZ, FX0, Z1 + 0.6); fence(FX1, FZ, FX1, Z1 + 0.6);
      // next door's bushes, looking over the fence
      for (let i = 0; i < 20; i++) A(P(new THREE.IcosahedronGeometry(0.75 + deco() * 0.4, 1), [0x2f6a2a, 0x3a7a30, 0x4a8a34][i % 3], [14.9 + (i % 2) * 1.5 + deco() * 0.5, 0.4, -8.6 + i * 0.86], { s: [1, 0.8, 1.1] }));
      // the deck: boards of a few browns, posts, and a string of lights along its edge
      for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) flat.add(P(new THREE.BoxGeometry(6.2, 0.18, 0.37), [0xa87650, 0x9a6a42, 0xb08058, 0xa07048][(i * 3 + k * 5) % 4], [-16.4 + k * 6.25 + (i % 2) * 1.6, 0.09, Z1 + 0.85 + i * 0.4]));
      flat.add(P(new THREE.BoxGeometry(37, 0.16, 0.12), 0x6a4528, [0, 0.08, Z1 + 0.6]));
      for (let i = 0; i < 6; i++) A(P(new THREE.BoxGeometry(0.2, 1.5, 0.2), 0x7a5232, [-13.5 + i * 5.4, 0.8, Z1 + 0.75]), P(new THREE.BoxGeometry(0.28, 0.08, 0.28), 0x8f6440, [-13.5 + i * 5.4, 1.56, Z1 + 0.75]));
      for (let i = 0; i < 5; i++) for (let k = 1; k < 9; k++) { const t = k / 9; A(P(new THREE.SphereGeometry(0.1, 6, 5), [0xffe08a, 0xff8a5a, 0x8fe0ff, 0xb6f08a][(i + k) % 4], [-13.5 + (i + t) * 5.4, 1.5 - Math.sin(t * PI) * 0.45, Z1 + 0.75])); }
      // on it: the grill, the open cooler, a table of food, and the bench for the wet
      A(P(new THREE.CylinderGeometry(0.55, 0.36, 0.5, 14), 0x25262b, [7.2, 0.95, Z1 + 1.9]), P(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 14), 0xff7a2a, [7.2, 1.18, Z1 + 1.9]), P(new THREE.BoxGeometry(0.3, 0.05, 0.12), 0x7a3a1c, [7.05, 1.24, Z1 + 1.75]), P(new THREE.BoxGeometry(0.3, 0.05, 0.12), 0x8a4420, [7.3, 1.24, Z1 + 2.02]), P(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 8), 0x6a3018, [7.42, 1.24, Z1 + 1.72]), P(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), 0x333333, [7.2, 0.45, Z1 + 1.9]));
      A(P(new THREE.BoxGeometry(1.2, 0.55, 0.75), 0xd63a2a, [9, 0.45, Z1 + 1.9]), P(new THREE.BoxGeometry(1.04, 0.05, 0.59), 0xe8f6ff, [9, 0.74, Z1 + 1.9]), P(new THREE.BoxGeometry(1.2, 0.08, 0.7), 0xf4f4f4, [9, 0.95, Z1 + 1.35], { r: [-1.1, 0, 0] })); for (let i = 0; i < 4; i++) A(P(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 8), i % 2 ? 0xffd23a : 0xd8dde2, [8.66 + i * 0.23, 0.79, Z1 + 1.82 + (i % 2) * 0.18]));
      A(P(new THREE.BoxGeometry(1.9, 0.1, 0.95), 0xf2ece0, [11.4, 0.85, Z1 + 1.9]), P(new THREE.CylinderGeometry(0.28, 0.2, 0.14, 12), 0xffb03a, [10.95, 0.96, Z1 + 1.9]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14), 0xffffff, [11.6, 0.93, Z1 + 1.9]), P(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 12), 0x8a4a2a, [11.6, 0.98, Z1 + 1.9]), P(new THREE.CylinderGeometry(0.07, 0.08, 0.3, 8), 0xd63a2a, [12.05, 1.02, Z1 + 1.7]), P(new THREE.CylinderGeometry(0.07, 0.08, 0.3, 8), 0xffd23a, [12.05, 1.02, Z1 + 2.05]));
      A(P(new THREE.BoxGeometry(8.6, 0.1, 0.5), 0xd8b486, [-3.7, 0.5, Z1 + 2.2])); for (const bx of [-7.7, -3.7, 0.3]) A(P(new THREE.BoxGeometry(0.12, 0.5, 0.44), 0x7a5232, [bx, 0.25, Z1 + 2.2])); for (let i = 0; i < 3; i++) A(P(new THREE.BoxGeometry(0.75, 0.04, 0.54), [0x8fe0ff, 0xffa0b8, 0xfff0a0][i], [-6.9 + i * 3, 0.57, Z1 + 2.2]));
      // the kiddie pool with its duck, a ball and some lawn chairs out in the open (they hide nobody)
      A(P(new THREE.TorusGeometry(1.15, 0.16, 6, 26), 0xff7ab0, [-7, 0.2, 4.6], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 26), 0x54c8ff, [-7, 0.1, 4.6]), P(new THREE.CylinderGeometry(0.62, 0.62, 0.21, 22), 0x7ad8ff, [-7.15, 0.105, 4.5]), P(new THREE.SphereGeometry(0.2, 10, 8), 0xffd23a, [-6.55, 0.3, 4.35], { s: [1.25, 0.8, 1] }), P(new THREE.SphereGeometry(0.13, 8, 6), 0xffd23a, [-6.4, 0.48, 4.38]), P(new THREE.ConeGeometry(0.05, 0.12, 6), 0xff7a2a, [-6.24, 0.47, 4.4], { r: [0, 0, -PI / 2] }));
      A(P(new THREE.IcosahedronGeometry(0.3, 2), 0xff5a3a, [-3.2, 0.3, 2.9]), P(new THREE.TorusGeometry(0.3, 0.04, 5, 16), 0xffffff, [-3.2, 0.3, 2.9], { r: [0.5, 0.4, 0] }));
      for (const [cx, cz, a, col] of [[3, 4.9, 0.3, 0x3fc6ff], [7.9, -1.4, -0.5, 0xffa03a], [-11.2, -0.6, 1.2, 0x9dff5a]]) { const g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(P(new THREE.BoxGeometry(0.74, 0.06, 0.17), i % 2 ? 0xffffff : col, [0, i < 2 ? 0.62 - i * 0.16 : 0.32, -0.55 + i * 0.21], { r: [i < 2 ? 0.6 : 0, 0, 0] })); for (const sx of [-1, 1]) g.add(P(new THREE.BoxGeometry(0.06, 0.06, 1.3), 0xe8ecef, [sx * 0.4, 0.28, 0]), P(new THREE.BoxGeometry(0.06, 0.28, 0.06), 0xe8ecef, [sx * 0.4, 0.14, 0.5])); g.position.set(cx, 0, cz); g.rotation.y = a; A(g); }
      bake(flat, [], { shadows: false }); flat.children.forEach(m => { m.receiveShadow = true; }); scene.add(flat);
    }
    const smoke = softPuffs(8, keep, { fog: false }); scene.add(smoke.mesh); // the grill's

    // ----- the covers: legs and trunks that stay (in `still`), and a top that hides you, shakes, and breaks -----
    // Everything in a top is built about its own height (d.y), and lift() then puts it over its hiding place.
    const shade = new THREE.Object3D(), Cv = COVERS.map(d => {
      const c = { ...d, hp: hpOf(d), hpMax: hpOf(d), wrecked: false, rus: 0, hit: 0, fall: 0 }, base = new THREE.Group(), top = new THREE.Group(), leafy = d.k === 'tree' || d.k === 'bush';
      const T1 = (g, col, [x, y, z], o) => top.add(P(g, col, [x, y - d.y, z], o)), B1 = (g, col, at, o) => base.add(P(g, col, at, o)), corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      if (leafy) {
        const tall = d.k === 'tree', greens = d.name === 'THE MAPLE' ? [0x9a7a1e, 0xb8862a, 0x7f8a2a, 0xc89a34] : tall ? [0x2f7a2a, 0x3a8a30, 0x2a6a26, 0x4a9a3a] : [0x357f30, 0x449238, 0x2f7230, 0x54a244], N = tall ? 9 : 7;
        if (tall) { B1(new THREE.CylinderGeometry(0.2, 0.4, 2.2, 8), 0x6a4a2a, [0, 1.1, 0]); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + 0.3; B1(new THREE.CylinderGeometry(0.05, 0.12, 1.3, 5), 0x6a4a2a, [Math.cos(a) * 0.5, 2.3, Math.sin(a) * 0.5], { r: [Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95] }); } }
        else for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; B1(new THREE.CylinderGeometry(0.03, 0.05, 0.6, 4), 0x6a4a2a, [Math.cos(a) * 0.25, 0.25, Math.sin(a) * 0.25], { r: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] }); }
        for (let i = 0; i < N; i++) { const a = i / (N - 1) * PI * 2, rr = i ? d.r * 0.62 : 0; T1(new THREE.IcosahedronGeometry(d.r * (i ? 0.44 : 0.72), 1), greens[i % 4], [Math.cos(a) * rr, d.y + (i ? (i % 2) * 0.2 - 0.1 : 0.1), Math.sin(a) * rr], { s: [1, 0.62, 1], r: [0, i, 0] }); }
        for (let i = 0; i < (tall ? 7 : 4); i++) { const a = i * 2.4, rr = d.r * (0.15 + 0.09 * i); T1(new THREE.IcosahedronGeometry(d.r * 0.22, 1), greens[3], [Math.cos(a) * rr, d.y + d.r * 0.34 - rr * 0.12, Math.sin(a) * rr], { s: [1, 0.6, 1] }); } // the sunlit tufts on top
        if (d.name === 'THE ROSE BUSH') for (let i = 0; i < 11; i++) T1(new THREE.SphereGeometry(0.14, 7, 5), i % 3 ? 0xff4a6a : 0xff9ab0, [Math.cos(i * 2.4) * (0.2 + i * 0.075), d.y + 0.52 - i * 0.02, Math.sin(i * 2.4) * (0.2 + i * 0.075)]);
      } else if (d.k === 'gazebo') {
        for (const [sx, sz] of corners) B1(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 8), 0xf4f0e6, [sx * (d.w / 2 - 0.2), 1.1, sz < 0 ? -d.d / 2 + 0.75 : d.d / 2 - 0.2]);
        B1(new THREE.BoxGeometry(d.w - 0.1, 0.08, d.d - 0.1), 0xc9a878, [0, 0.04, 0]);
        for (let i = 0; i < 5; i++) { const k = 1 - i * 0.2; T1(new THREE.CylinderGeometry((d.w * k) * 0.62, (d.w * k) * 0.735, 0.26, 4), i % 2 ? 0xb8432f : 0xd05a42, [0, d.y + i * 0.2, 0], { r: [0, PI / 4, 0], s: [1, 1, (d.d + 0.1) / d.w] }); } // tiles, course by course
        for (const [sx, sz] of corners) T1(new THREE.BoxGeometry(0.12, 0.1, Math.hypot(d.w, d.d) * 0.5), 0xf4e6d0, [sx * d.w * 0.25, d.y + 0.58, sz * d.d * 0.25], { r: [sz * 0.38, Math.atan2(sx * d.w, sz * d.d), 0] });
        T1(new THREE.BoxGeometry(d.w + 0.16, 0.14, d.d + 0.16), 0xf4f0e6, [0, d.y - 0.14, 0]); T1(new THREE.SphereGeometry(0.17, 8, 6), 0xffd23a, [0, d.y + 1.12, 0]);
      } else if (d.k === 'tramp') {
        for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; B1(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 5), 0x9aa2aa, [Math.cos(a) * d.r * 0.9, 0.42, Math.sin(a) * d.r * 0.9]); }
        T1(new THREE.CylinderGeometry(d.r * 0.9, d.r * 0.9, 0.06, 30), 0x23242e, [0, 0.9, 0]); T1(new THREE.TorusGeometry(d.r * 0.98, 0.17, 6, 32), 0x2b7fd9, [0, 0.92, 0], { r: [PI / 2, 0, 0], s: [1, 1, 0.6] }); T1(new THREE.TorusGeometry(d.r * 0.42, 0.05, 4, 26), 0x4a4d5e, [0, 0.93, 0], { r: [PI / 2, 0, 0] });
        for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; T1(new THREE.BoxGeometry(0.34, 0.06, 0.22), 0xffffff, [Math.cos(a) * d.r * 0.98, 1.02, Math.sin(a) * d.r * 0.98], { r: [0, -a, 0] }); T1(new THREE.BoxGeometry(0.5, 0.03, 0.07), 0x5a5d6e, [Math.cos(a) * d.r * 0.2, 0.935, Math.sin(a) * d.r * 0.2], { r: [0, -a, 0] }); }
      } else if (d.k === 'table') {
        const kids = d.name === 'THE KIDS TABLE', w1 = kids ? 0x58c4e8 : 0xb07a48, w2 = kids ? 0xffc83a : 0xa06a3e, cl = kids ? 0xff8ac0 : 0xe84a3a, tw = d.w * 0.86, td = d.d * 0.5;
        T1(new THREE.BoxGeometry(d.w, 0.1, d.d * 0.62), w1, [0, 0.82, 0]); for (const sz of [-1, 1]) T1(new THREE.BoxGeometry(d.w * 0.95, 0.07, 0.3), w2, [0, 0.48, sz * (d.d / 2 - 0.12)]);
        for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) T1(new THREE.BoxGeometry(tw / 8, 0.02, td / 3), (i + k) % 2 ? cl : 0xfff4ec, [-tw / 2 + (i + 0.5) * tw / 8, 0.885, -td / 2 + (k + 0.5) * td / 3]); // the checked cloth
        for (const sx of [-1, 1]) B1(new THREE.BoxGeometry(0.1, 0.8, d.d * 0.8), 0x8a5a32, [sx * (d.w / 2 - 0.3), 0.4, 0]);
        T1(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), 0xffffff, [-0.6, 0.92, 0]); T1(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 9), 0x8a4a2a, [-0.6, 0.96, 0]); T1(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 8), 0xd63a2a, [0.35, 1.01, 0.12]); T1(new THREE.SphereGeometry(0.24, 10, 6), 0x3f9a38, [0.75, 0.98, -0.08], { s: [1.3, 0.7, 0.9] });
      } else if (d.k === 'umbrella') {
        B1(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 6), 0xdddddd, [0, 1.05, 0]); B1(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 16), 0xf4f4f4, [0, 0.74, 0]);
        for (let i = 0; i < 8; i++) T1(new THREE.ConeGeometry(d.r * 1.04, 0.55, 3, 1, true, i / 8 * PI * 2, PI / 4), i % 2 ? 0xffd23a : 0xffffff, [0, d.y + 0.1, 0]); T1(new THREE.SphereGeometry(0.1, 8, 6), 0xff6a2b, [0, d.y + 0.42, 0]);
      } else if (d.k === 'house') {
        for (const [sx, sz] of corners) B1(new THREE.BoxGeometry(0.14, 1.3, 0.14), 0xf4e4c8, [sx * (d.w / 2 - 0.15), 0.65, sz < 0 ? -d.d / 2 + 0.5 : d.d / 2 - 0.15]);
        for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) T1(new THREE.BoxGeometry(d.w + 0.14, 0.07, d.d * 0.15), i % 2 ? 0x8f74ff : 0x7455f0, [0, d.y + 0.5 - i * 0.16, sz * (0.13 + i * d.d * 0.135)], { r: [sz * 0.55, 0, 0] }); // a pitched roof of planks
        T1(new THREE.BoxGeometry(d.w + 0.2, 0.1, 0.14), 0xf4e4ff, [0, d.y + 0.56, 0]); T1(new THREE.BoxGeometry(0.34, 0.5, 0.34), 0xff9ac8, [0.55, d.y + 0.5, -0.4]);
      }
      base.position.set(d.x, 0, d.z); still.add(base); bake(top, [], { shadows: L.sh }); top.children.forEach(m => { m.receiveShadow = L.sh; });
      lift(top, d.x, d.z, d.y); c.tx = top.position.x; c.tz = top.position.z; scene.add(top); c.top = top; return c;
    });
    bake(still, [], { shadows: L.sh }); still.children.forEach(m => { m.receiveShadow = L.sh; }); scene.add(still);
    // where a cover has come down: a bare patch on the grass, so nobody takes the wreck for a hiding place
    const bare = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.MeshBasicMaterial({ color: 0xc8b060, map: glowTex(keep, { falloff: 0.7 }), transparent: true, opacity: 0.5, depthWrite: false })), Cv.length)); bare.frustumCulled = false; scene.add(bare);
    const gone = () => { Cv.forEach((c, i) => { shade.position.set(c.x, 0.02, c.z); shade.rotation.set(-PI / 2, 0, 0); if (c.wrecked) shade.scale.set((c.r || c.w / 2) * 1.15, (c.r || c.d / 2) * 1.15, 1); else shade.scale.setScalar(0); shade.updateMatrix(); bare.setMatrixAt(i, shade.matrix); }); bare.instanceMatrix.needsUpdate = true; };
    const coverOf = (x, z) => Cv.find(c => !c.wrecked && inside(c, x, z)) || null;

    // ----- the beers, the drone, its balloons and the splashes -----
    const canG = bake(Gp(P(new THREE.CylinderGeometry(0.17, 0.17, 0.46, 10), 0xd8dde2, [0, 0.23, 0]), P(new THREE.CylinderGeometry(0.175, 0.175, 0.28, 10), 0xd63a2a, [0, 0.24, 0]), P(new THREE.CylinderGeometry(0.13, 0.17, 0.05, 10), 0xbfc4c8, [0, 0.48, 0])), [], { shadows: false });
    const canGlowM = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })), canGlowG = keep(new THREE.RingGeometry(0.35, 0.62, 20));
    const cans = []; for (let i = 0; i < CANS; i++) { const g = new THREE.Group(), body = canG.clone(); body.scale.setScalar(1.5); g.add(body); const r = new THREE.Mesh(canGlowG, canGlowM); r.rotation.x = -PI / 2; r.position.y = 0.04; g.add(r); g.visible = false; scene.add(g); cans.push({ g, on: false, x: 0, z: 0, t: 0 }); }
    const drone = { x: 0, z: 2, vx: 0, vz: 0, balls: BALLS, rl: 0, scans: SCANS, scanT: 0, scanCd: 0, cool: 0, stun: 0, grace: 0, auto: false, g: new THREE.Group() };
    // many of one thing in one draw call: put(i, x, y, z, sx, sy, sz, colour, rx, ry) and then show(n)
    const many = (geo, mat, n) => { const m = keep(new THREE.InstancedMesh(keep(geo), keep(mat), n)), o = new THREE.Object3D(), col = new THREE.Color(1, 1, 1); m.frustumCulled = false; for (let i = 0; i < n; i++) { m.setMatrixAt(i, o.matrix); m.setColorAt(i, col); } m.count = 0;
      m.put = (i, x, y, z, sx, sy = sx, sz = sx, c, rx = 0, ry = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (c !== undefined) { m.setColorAt(i, col.set(c)); m.instanceColor.needsUpdate = true; } };
      m.show = k => { m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = true; }; return m; };
    const BALLOON = [0xff4a6a, 0x4fe3ff, 0xffd23a, 0x9dff5a], ROTORS = [[-1, -1], [1, -1], [-1, 1], [1, 1]], balloonG = keep(new THREE.SphereGeometry(0.3, 12, 9)), rubber = keep(new THREE.MeshStandardMaterial({ roughness: 0.25 }));
    const slung = many(balloonG, rubber, BALLS), blades = many(new THREE.PlaneGeometry(0.98, 0.1), new THREE.MeshBasicMaterial({ color: 0x20242c, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }), 4);
    {
      const body = new THREE.Group(); body.add(P(new THREE.CylinderGeometry(0.42, 0.5, 0.24, 8), 0x2a2e36, [0, 0, 0]), P(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 8), 0x4fe3ff, [0, 0.16, 0]), P(new THREE.BoxGeometry(0.16, 0.06, 0.34), 0xf4f8fa, [0, 0.24, 0]), P(new THREE.SphereGeometry(0.2, 10, 8), 0x11151c, [0, -0.1, -0.46]));
      for (const [sx, sz] of ROTORS) body.add(P(new THREE.BoxGeometry(0.85, 0.09, 0.13), 0x3a404c, [sx * 0.42, 0.02, sz * 0.42], { r: [0, sx * sz > 0 ? -PI / 4 : PI / 4, 0] }), P(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8), sz < 0 ? 0x46ff7a : 0xff3b30, [sx * 0.72, 0.06, sz * 0.72]));
      bake(body, [], { shadows: false }); drone.g.add(body);
      const discs = keep(mergeGeometries(ROTORS.map(([sx, sz]) => new THREE.CircleGeometry(0.5, 18).rotateX(-PI / 2).translate(sx * 0.72, 0.17, sz * 0.72)))); drone.g.add(new THREE.Mesh(discs, keep(new THREE.MeshBasicMaterial({ color: 0xdde8f0, transparent: true, opacity: 0.3, depthWrite: false }))), blades, slung);
      drone.g.scale.setScalar(1.15); scene.add(drone.g);
    }
    // the drone hangs over its ring, always the same bit higher on the screen: the ring is where a balloon lands
    const setDrone = () => lift(drone.g, drone.x, drone.z, DRONE_Y + Math.sin(T * 3) * 0.1, 1.25);
    const flatM = o => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o }), discG = keep(new THREE.CircleGeometry(1, 28)), soft = glowTex(keep, { falloff: 0.8 });
    const dShadow = new THREE.Mesh(discG, keep(flatM({ color: 0x000000, opacity: 0.25 }))); dShadow.rotation.x = -PI / 2; dShadow.position.y = 0.035; dShadow.scale.setScalar(0.55); scene.add(dShadow);
    const RED = new THREE.Color(0xff3b30), YELLOW = new THREE.Color(0xffd23a), retM = keep(flatM({ color: 0xff3b30, opacity: 0.9, depthTest: false }));
    const ret = new THREE.Mesh(keep(mergeGeometries([new THREE.RingGeometry(SPLASH - 0.1, SPLASH, 44), new THREE.CircleGeometry(0.1, 10), ...[0, 1, 2, 3].map(i => new THREE.PlaneGeometry(0.1, 0.45).translate(0, SPLASH + 0.12, 0).rotateZ(i * PI / 2))])), retM); // the ring on the grass: red over open lawn, yellow over a cover
    ret.rotation.x = -PI / 2; ret.position.y = 0.06; ret.renderOrder = 5; scene.add(ret);
    // balloons on their way down: a dark spot that grows, inside an edge that shows from the start how far the splash will go
    const balls = [], FALLING = 14, ballI = many(balloonG, rubber, FALLING), spotI = many(discG, flatM({ color: 0x000000, opacity: 0.34 }), FALLING), edgeI = many(new THREE.RingGeometry(0.93, 1, 40), flatM({ color: 0xffffff, opacity: 0.6 }), FALLING); // balls: { x, z, t, fx, fz, col, auto }
    // splashes: rings that open, drops that fly, puddles that dry
    const rings = [], ringI = many(new THREE.RingGeometry(0.72, 1, 32), flatM({ color: 0xd8f6ff, opacity: 0.75 }), 10), wet = [], wetI = many(new THREE.PlaneGeometry(2, 2), flatM({ color: 0x1c4a3c, opacity: 0.4, map: soft }), 16), DROPS = L.sh ? 160 : 90, drops = [], dropI = many(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial(), DROPS);
    const flops = [], FLOPS = 6, flopI = many(new THREE.BoxGeometry(0.3, 0.09, 0.66), new THREE.MeshStandardMaterial({ roughness: 0.8 }), FLOPS); // flip-flops in the air: { c, t, x0, z0, x, z }
    scene.add(ballI, spotI, edgeI, ringI, wetI, dropI, flopI);
    function burst(x, y, z, k, col, sp, up) { for (let i = 0; i < k && drops.length < DROPS; i++) { const a = Math.random() * PI * 2, v = sp * (0.4 + Math.random() * 0.6); drops.push({ x, y: y + 0.15, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.5 + Math.random() * 0.7), s: 0.6 + Math.random() * 0.9, col }); } }
    function splashFx(x, z, y, col) {
      const p = new THREE.Object3D(); lift(p, x, z, y); // (on a roof the splash is drawn where the ring was)
      if (rings.length < 10) rings.push({ x: p.position.x, y: y + 0.08, z: p.position.z, t: 0 });
      burst(p.position.x, y, p.position.z, 16, 0xbfefff, 5.5, 4.5); burst(p.position.x, y, p.position.z, 5, col, 4.5, 4);
      if (!y) { if (wet.length >= 16) wet.shift(); wet.push({ x, z, t: 0, a: Math.random() * 6 }); }
    }
    function stepFx(dt) {
      let n = 0; for (const b of balls) { const k = Math.min(1, b.t / FALL), y = (DRONE_Y - 0.4) * (1 - k * k) + 0.2; if (n >= FALLING) break; ballI.put(n, b.fx + (b.x - b.fx) * k, y, b.fz + (b.z - b.fz) * k, 0.95, 1.15, 0.95, b.col); spotI.put(n, b.x, 0.045, b.z, 0.25 + k * (SPLASH - 0.25), 0.25 + k * (SPLASH - 0.25), 1, undefined, -PI / 2); edgeI.put(n, b.x, 0.05, b.z, SPLASH, SPLASH, 1, undefined, -PI / 2); n++; }
      ballI.show(n); spotI.show(n); edgeI.show(n);
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].t += dt * 2.2) >= 1) rings.splice(i, 1);
      n = 0; for (const r of rings) { const e = 1 - (1 - r.t) ** 2, s = 0.3 + e * SPLASH * 1.05; ringI.put(n++, r.x, r.y, r.z, s, s, 1, undefined, -PI / 2); } ringI.show(n); ringI.material.opacity = 0.75;
      for (let i = wet.length - 1; i >= 0; i--) if ((wet[i].t += dt) >= 9) wet.splice(i, 1);
      n = 0; for (const w of wet) { const s = SPLASH * 0.95 * Math.min(1, w.t * 6) * Math.min(1, (9 - w.t) / 4); wetI.put(n++, w.x, 0.022 + n * 0.0004, w.z, s, s, 1, undefined, -PI / 2); } wetI.show(n);
      for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.vy -= 15 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < 0) { drops[i] = drops[drops.length - 1]; drops.pop(); } }
      n = 0; for (const d of drops) dropI.put(n++, d.x, d.y, d.z, d.s, d.s, d.s, d.col); dropI.show(n);
      for (let i = flops.length - 1; i >= 0; i--) { const f = flops[i]; f.t += dt; if (f.t >= FLOP_T) { flops.splice(i, 1); flopLands(f); } }
      n = 0; for (const f of flops) { const k = f.t / FLOP_T, tx = f.x + (CAM_X - f.x) * DRONE_Y / CAM_Y, tz = f.z + (CAM_Z - f.z) * DRONE_Y / CAM_Y - 1.25; flopI.put(n++, f.x0 + (tx - f.x0) * k, 1.4 + (DRONE_Y - 1.4) * k + Math.sin(k * PI) * 1.2, f.z0 + (tz - f.z0) * k, 1.2, 1.2, 1.2, [0xff6fb5, 0xffd23a, 0x57d26b][f.c.i % 3], k * 9, k * 14); } flopI.show(n);
      if (drone.g.visible) { let i = 0; for (const [sx, sz] of ROTORS) { turnB.makeRotationY(T * 31 * sx * sz + i).setPosition(sx * 0.72, 0.19, sz * 0.72); blades.setMatrixAt(i++, turnB.multiply(flatB)); } blades.show(4); for (i = 0; i < drone.balls; i++) { const a = i / BALLS * PI * 2; slung.put(i, Math.sin(a) * 0.66, -0.12, Math.cos(a) * 0.66, 0.72, 0.8, 0.72, BALLOON[i % 4]); } slung.show(drone.balls); }
      for (let i = 0; i < 8; i++) { const k = (T * 0.22 + i / 8) % 1; smoke.set(i, 7.2 + k * 1.3 + Math.sin(T * 0.9 + i * 2) * 0.12, 1.4 + k * 2.4, Z1 + 1.9 - k * 0.5, 0.2 + k * 0.55, 0xf2f2ee, 0.4 * Math.sin(k * PI)); } smoke.flush();
    }
    const turnB = new THREE.Matrix4(), flatB = new THREE.Matrix4().makeRotationX(-PI / 2);

    // ----- the people: everyone is a hider except this round's pilot, who stands on the deck with the controller -----
    const ringMk = col => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.42, 0.56, 24)), keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false }))); m.rotation.x = -PI / 2; m.position.y = 0.05; return m; };
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(1.25);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.9 }); tag.position.y = ch.height + 0.6; ch.root.add(tag); const ring = ringMk(ctx.color(seat)); ch.root.add(ring);
      scene.add(ch.root);
      return { seat, i, ch, tag, ring, idle: 0, drip: 0, x: 0, z: 0, h: PI, vx: 0, vz: 0, out: false, pilot: false, hid: null, dive: 0, cd: 0, score: 0, soaked: 0, cans: 0, soaks: 0, rounds: 0, heck: 0, ui: '', botT: 0, botGoal: null };
    });
    const order = shuffle(Cs, rnd); // who flies, in turn

    // ----- the HUD: the drone's viewfinder -----
    hud.innerHTML = `<div class="vf"></div><div class="top"><span class="rec"><i></i>REC</span><span class="cam">DRONE CAM</span><b class="pil"></b></div>
      <div class="clk"></div><div class="rnd"></div><div class="ammo"><div class="bl"></div><div class="sc"></div></div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><b></b></span>`).join('')}</div>
      <div class="say"></div><div class="heat"></div><div class="pts">${'<u></u>'.repeat(8)}</div><div class="peek"><b>PILOT: TURN AROUND</b><i></i></div>`;
    const el = { pil: hud.querySelector('.pil'), clk: hud.querySelector('.clk'), rnd: hud.querySelector('.rnd'), bl: hud.querySelector('.bl'), sc: hud.querySelector('.sc'), say: hud.querySelector('.say'), heat: hud.querySelector('.heat'), peek: hud.querySelector('.peek'), peekN: hud.querySelector('.peek i'), roster: [...hud.querySelectorAll('.roster span')] };
    const put = (e, t) => { if (e.textContent !== t) e.textContent = t; }; // (writing the same words again still makes the browser lay the page out)
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const blobs = Cs.map(() => { const b = document.createElement('i'); el.heat.appendChild(b); return b; });
    // points float up from where they were made
    const pops = [...hud.querySelectorAll('.pts u')], pv = new THREE.Vector3(); let popI = 0;
    const onTV = (x, y, z) => { pv.set(x, y, z).project(camera); return [((pv.x + 1) * 50).toFixed(2) + '%', ((1 - pv.y) * 50).toFixed(2) + '%']; };
    const pop = (x, z, t, col) => { const e = pops[popI++ % pops.length], [l, tp] = onTV(x, 1.5, z); e.textContent = t; e.style.left = l; e.style.top = tp; e.style.color = col; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); };
    let lastAmmo = '';
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('out', c.out); e.classList.toggle('pil', c.pilot); e.querySelector('b').textContent = (c.pilot ? ' ✈' : c.out ? ' 💦' : '') + ' ' + c.score; });

    let T = 0, phase = 'hide', pt = 0, round = 0, clock = CLOCK, pilot = null, canT = 0, shake = 0, roundSoaks = 0, autoWas = null, hotWas = false;
    const house = n === 1; // one player: a house drone flies itself
    const G = { scene, camera, done: false, results: [], headline: '', Cs, drone, covers: Cv, cans, balls, get phase() { return phase; }, get round() { return round; }, get pilot() { return pilot; }, get clock() { return clock; }, set clock(v) { clock = v; } };
    const hiders = () => Cs.filter(c => !c.pilot);
    const live = () => Cs.filter(c => !c.pilot && !c.out);

    // ----- phone screens -----
    function hiderScreen(c, force) {
      const hint = c.hid ? `UNDER ${c.hid.name}` : 'Run and hide';
      if (!force && c.ui === hint) return; c.ui = hint;
      ctx.screen(c.seat, { kind: 'stick', hint, buttons: [{ label: 'DIVE', sub: 'dodge a balloon' }] });
    }
    const pilotScreen = c => { c.ui = 'pilot'; ctx.screen(c.seat, { kind: 'stick', hint: 'Fly the drone', buttons: [{ label: 'DROP', sub: 'a water balloon' }, { label: 'SCAN', sub: 'see who is hiding' }] }); };
    const outScreen = c => { c.ui = 'out'; ctx.screen(c.seat, { kind: 'one', label: { label: 'HECKLE', sub: 'throw a flip-flop' } }); };

    function startRound() {
      round++; phase = 'hide'; pt = HIDE; clock = CLOCK; roundSoaks = 0; canT = 0.4;
      pilot = house ? null : order[(round - 1) % n];
      for (const c of Cs) { c.pilot = c === pilot; c.out = false; c.hid = null; c.dive = 0; c.cd = 0; c.vx = c.vz = 0; c.ch.root.visible = true; c.ch.st.move = 'stand'; c.botGoal = null; }
      hiders().forEach((c, k, a) => { c.x = -10 + (a.length > 1 ? k / (a.length - 1) : 0.5) * 20; c.z = Z1 - 0.4; c.h = PI; });
      if (pilot) { pilot.idle = 0; pilot.x = 2; pilot.z = Z1 + 1.6; pilot.h = PI; pilot.ch.st.move = 'stand'; }
      Object.assign(drone, { x: 0, z: 2, vx: 0, vz: 0, balls: BALLS, rl: 0, scans: SCANS, scanT: 0, scanCd: 0, cool: 0, stun: 0, grace: 0, auto: false });
      balls.length = 0; flops.length = 0; sayT = 0; autoWas = null;
      for (const k of cans) { k.on = false; k.g.visible = false; }
      for (const c of Cv) { c.wrecked = false; c.hp = c.hpMax; c.fall = 0; c.rus = 0; c.hit = 0; c.top.rotation.set(0, 0, 0); c.top.position.set(c.tx, c.y, c.tz); c.top.scale.setScalar(1); } gone();
      for (const c of hiders()) { c.ui = ''; hiderScreen(c, true); ctx.status(c.seat, { msg: 'HIDE AND STAY DRY' }); }
      if (pilot) { ctx.screen(pilot.seat, { kind: 'wait', title: 'TURN AROUND', body: 'Do not look at the TV while they hide. Your phone buzzes when the drone is up.' }); ctx.status(pilot.seat, { msg: 'SOAK YOUR FRIENDS' }); pilot.ui = 'peek'; }
      el.pil.textContent = pilot ? `PILOT: ${pilot.seat.name}` : 'IT FLIES ITSELF'; el.pil.style.color = pilot ? ctx.color(pilot.seat) : '#EDF3EA'; el.rnd.textContent = `ROUND ${round} / ${ROUNDS}`;
      el.peek.classList.toggle('on', !!pilot); hud.classList.add('hiding');
      roster(); ctx.banner(pilot ? `${pilot.seat.name} FLIES` : 'THE DRONE FLIES ITSELF', 'Everyone else: hide', TEST ? 0.8 : 2.2);
      ctx.brief({ title: pilot ? `${pilot.seat.name} FLIES THE DRONE` : 'THE DRONE FLIES ITSELF', text: 'Everyone else: hide under trees and tables. Grab beers for points.', each: s => pilot && s === pilot.seat ? { title: 'YOU FLY THE DRONE', body: 'First turn around while they hide.\nThen soak your friends.\n\nStick: fly\nDROP: a balloon\nSCAN: see who is hiding' } : { title: 'HIDE FROM THE DRONE', body: 'Get under a tree or a table.\n\nStick: run (push a little: creep)\nDIVE: dodge a balloon\nBeers on the grass: points' } });
    }
    function launch() {
      phase = 'strike'; el.peek.classList.remove('on'); hud.classList.remove('hiding');
      ctx.banner('DRONE UP', '', 0.9); ctx.tone({ type: 'sawtooth', f0: 180, f1: 420, dur: 0.6, vol: 0.08 });
      if (pilot) { pilotScreen(pilot); ctx.vibrate(pilot.seat, 300); }
    }
    function endRound() {
      phase = 'over'; pt = TEST ? 1.2 : 3.4; sayT = 0;
      const left = live();
      for (const c of left) { c.score += 3; c.rounds++; pop(c.x, c.z, '+3 DRY', '#9DFF5A'); }
      if (pilot) { if (!left.length && hiders().length) { pilot.score += drone.auto ? 0 : 3; pop(pilot.x, pilot.z, '+3 ALL OF THEM', '#FFD23A'); } pilot.ch.st.move = roundSoaks ? 'cheer' : 'sulk'; if (!roundSoaks) pilot.dry = (pilot.dry || 0) + 1; }
      ctx.banner(!left.length ? 'EVERYBODY IS SOAKED' : `${left.map(c => c.seat.name).join(' & ')} STAYED DRY`, pilot ? `${pilot.seat.name} soaked ${roundSoaks}` : '', pt);
      ctx.sfx(ctx.hasSound('ds-win') ? 'ds-win' : 'ding', 0.8); roster(); hud.classList.remove('scan'); ctx.canvas.style.filter = '';
      for (const c of Cs) ctx.screen(c.seat, { kind: 'wait', title: c.pilot ? (roundSoaks ? `You soaked ${roundSoaks}` : 'You soaked nobody') : c.out ? 'Soaked' : 'You stayed dry', body: `Your points: ${c.score}` });
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.score)), top = Cs.filter(c => c.score === best && best > 0);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: Math.min(3, c.soaked) + (c.dry ? 2 : 0), give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${c.score} pts · ${c.cans} beer${c.cans === 1 ? '' : 's'} · soaked ${c.soaked}× · soaked ${c.soaks} as pilot` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'rule' : 'rules'} the backyard` : 'Everybody went home wet';
      G.done = true;
    }

    // ----- the drone's two buttons -----
    function drop() {
      if (phase !== 'strike' || clock <= 0 || drone.balls <= 0 || drone.cool > 0 || drone.stun > 0) return false;
      drone.balls--; drone.cool = 0.22; if (drone.rl <= 0) drone.rl = RELOAD;
      balls.push({ x: drone.x, z: drone.z, t: 0, fx: drone.g.position.x, fz: drone.g.position.z, col: BALLOON[(T * 7 | 0) % 4], auto: drone.auto });
      ctx.tone({ type: 'sine', f0: 900, f1: 300, dur: FALL, vol: 0.06 });
      return true;
    }
    function scan() {
      if (phase !== 'strike' || drone.scans <= 0 || drone.stun > 0 || drone.scanT > 0 || drone.scanCd > 0) return false;
      drone.scans--; drone.scanT = SCAN_T; drone.scanCd = SCAN_T + SCAN_CD; hud.classList.add('scan'); ctx.canvas.style.filter = 'grayscale(1) brightness(.5) contrast(1.35)';
      ctx.sfx(ctx.hasSound('ds-scan') ? 'ds-scan' : 'click', 0.5); ctx.tone({ type: 'square', f0: 1400, f1: 1500, dur: 0.15, vol: 0.05 }); say('SCANNING');
      for (const c of live()) if (c.hid && !c.seat.bot) ctx.vibrate(c.seat, 200);
      return true;
    }
    function soak(c, b) {
      c.out = true; c.soaked++; roundSoaks++; c.dive = 0; c.ch.root.visible = true; c.hid = null; c.ch.st.move = 'sit'; c.ch.st.squash = 1; c.heck = 1; c.wet = 0; c.drip = 4;
      const by = pilot && !b.auto; if (by) { pilot.score += 2; pilot.soaks++; ctx.vibrate(pilot.seat, 90); }
      ctx.vibrate(c.seat, 500); say(pickOf(SAY.soak(by ? pilot.seat.name : 'THE DRONE', c.seat.name))); pop(c.x, c.z, by ? 'SOAKED +2' : 'SOAKED', '#4FE3FF'); shake = 0.4;
      outScreen(c); ctx.status(c.seat, { msg: 'SOAKED: HIT THE DRONE' }); roster();
      if (!live().length) endRound();
    }
    function land(b) {
      const cv = Cv.find(c => !c.wrecked && inside(c, b.x, b.z, -0.1));
      ctx.sfx(ctx.hasSound('ds-splash') ? 'ds-splash' : 'thud', 0.7); ctx.noise && ctx.noise({ dur: 0.25, vol: 0.08 });
      splashFx(b.x, b.z, cv ? cv.y : 0, b.col);
      const open = live().filter(c => !c.hid); // (the balloon that breaks a cover leaves whoever was under it dry: they get a moment to run)
      if (cv) { // the cover takes it: whoever is under there is dry, for now
        cv.hp--; cv.hit = 0.4; if (cv.k === 'tree' || cv.k === 'bush') burst(b.x, cv.y, b.z, 8, 0x4a9a3a, 3, 2.5);
        if (cv.hp <= 0) { cv.wrecked = true; cv.fall = 0.001; gone(); say(pickOf(SAY.wreck(cv.name))); ctx.sfx(ctx.hasSound('ds-wreck') ? 'ds-wreck' : 'thud', 0.9); shake = 0.3; burst(cv.x, 1, cv.z, 16, cv.k === 'tree' || cv.k === 'bush' ? 0x3a8a30 : 0xc8a070, 5, 4); for (const c of live()) if (c.hid === cv) { c.hid = null; ctx.vibrate(c.seat, 250); } }
      }
      let got = 0; // whoever stands in the open beside it gets the splash, whatever the balloon broke on
      for (const c of open) if (Math.hypot(c.x - b.x, c.z - b.z) < SPLASH) { soak(c, b); got++; if (phase !== 'strike') return; }
      if (!got && !cv) { say(pickOf(SAY.miss)); for (const c of live()) if (Math.hypot(c.x - b.x, c.z - b.z) < SPLASH + 1.2) ctx.vibrate(c.seat, 60); }
    }
    // a soaked friend's flip-flop goes where the drone is heading now: a drone that turns away in time is missed
    function throwFlop(c) {
      if (flops.length >= FLOPS) return; c.heck = FLOP_CD; say(pickOf(SAY.heckle(c.seat.name))); c.ch.st.squash = 0.8;
      ctx.tone({ type: 'square', f0: 300, f1: 200, dur: 0.15, vol: 0.05 }); flops.push({ c, t: 0, x0: c.x, z0: c.z, x: drone.x + drone.vx * 0.3, z: drone.z + drone.vz * 0.3 });
    }
    function flopLands(f) {
      if (phase !== 'strike' || drone.grace > 0 || Math.hypot(drone.x - f.x, drone.z - f.z) > FLOP_R) return;
      drone.stun = STUN; drone.grace = STUN + GRACE; const dx = f.x - f.x0, dz = f.z - f.z0, d = Math.hypot(dx, dz) || 1; drone.vx = dx / d * 7; drone.vz = dz / d * 7;
      say(pickOf(SAY.hit(f.c.seat.name))); pop(drone.x, drone.z, 'BONK', '#FFD23A'); burst(drone.x, DRONE_Y, drone.z, 8, 0xffd23a, 4, 3); ctx.sfx('thud', 0.7); if (pilot) ctx.vibrate(pilot.seat, 200); ctx.vibrate(f.c.seat, 80);
    }
    function spawnCan(k, x, z) {
      if (x == null) for (let tries = 0; tries < 40; tries++) {
        x = X0 + 1 + rnd() * (X1 - X0 - 2); z = Z0 + 1 + rnd() * (Z1 - Z0 - 2.2);
        if (Cv.some(c => inside(c, x, z, -0.9))) { x = null; continue; } if (cans.some(o => o.on && Math.hypot(o.x - x, o.z - z) < 4)) { x = null; continue; } if (live().some(c => Math.hypot(c.x - x, c.z - z) < 2.5)) { x = null; continue; } break;
      }
      if (x == null) return; Object.assign(k, { on: true, x, z, t: 0 }); k.g.position.set(x, 0, z); k.g.visible = true;
    }
    G.spawnCan = (x, z) => { const k = cans.find(k => !k.on) || cans[0]; spawnCan(k, x, z); return cans.indexOf(k); };
    G.place = (i, x, z) => { const c = Cs[i]; c.x = x; c.z = z; c.vx = c.vz = 0; c.dive = 0; };
    G.drop = (x, z) => { if (x != null) { drone.x = x; drone.z = z; drone.vx = drone.vz = 0; setDrone(); } drone.cool = drone.stun = 0; drone.balls = Math.max(1, drone.balls); return drop(); };
    G.coverAt = (x, z) => coverOf(x, z);
    G.scan = () => { drone.scanCd = 0; drone.scans = Math.max(1, drone.scans); return scan(); };
    G.flop = i => { Cs[i].heck = 0; throwFlop(Cs[i]); };
    G.end = () => { if (phase === 'strike') endRound(); };

    // ----- bots -----
    function hiderBot(c, dt) {
      // dodge: a balloon is coming down near me
      const b = c.hid ? null : balls.find(b => b.t > 0.24 + c.i * 0.025 && Math.hypot(c.x - b.x, c.z - b.z) < SPLASH + 0.5);
      if (b) { const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: c.cd <= 0 && b.t > 0.36 }; }
      c.botT -= dt;
      if (c.botT <= 0 || (c.botGoal && c.botGoal.can && !c.botGoal.can.on)) {
        c.botT = 1.5 + Math.random() * 2.5; const dd = Math.hypot(drone.x - c.x, drone.z - c.z);
        const can = cans.filter(k => k.on && Math.hypot(drone.x - k.x, drone.z - k.z) > 5).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
        if (can && (Math.random() < 0.45 || !c.hid) && dd > 4) c.botGoal = { x: can.x, z: can.z, can };
        else { const cv = Cv.filter(v => !v.wrecked).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[c.hid ? 0 : Math.random() < 0.7 ? 0 : 1]; c.botGoal = cv ? { x: cv.x + (Math.random() - 0.5) * 0.6, z: cv.z + (Math.random() - 0.5) * 0.6, cv } : null; }
      }
      const g = c.botGoal; if (!g) return { x: 0, y: 0, press: false };
      const dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, dz); if (d < 0.25) return { x: 0, y: 0, press: false };
      const s = c.hid ? 0.4 : 1; return { x: dx / d * s, y: -dz / d * s, press: false };
    }
    function pilotBot(dt) {
      const seen = live().filter(c => !c.hid || drone.scanT > 0);
      let tx = drone.x, tz = drone.z, fire = false, sc = false;
      if (seen.length) {
        const t = seen.sort((a, b) => Math.hypot(a.x - drone.x, a.z - drone.z) - Math.hypot(b.x - drone.x, b.z - drone.z))[0];
        tx = t.x + t.vx * FALL; tz = t.z + t.vz * FALL; fire = Math.hypot(tx - drone.x, tz - drone.z) < 0.8;
      } else {
        const r = Cv.filter(v => !v.wrecked && v.rus > 0)[0]; if (r) { tx = r.x; tz = r.z; fire = Math.hypot(tx - drone.x, tz - drone.z) < 0.6 && drone.balls >= 2; }
        else { tx = Math.sin(T * 0.37) * 9; tz = Math.sin(T * 0.53) * 4; sc = Math.random() < dt * 0.24; }
      }
      const dx = tx - drone.x, dz = tz - drone.z, d = Math.hypot(dx, dz), k = Math.min(1, d / 1.5);
      return { x: d > 0.01 ? dx / d * k : 0, y: d > 0.01 ? -dz / d * k : 0, a: fire, b: sc };
    }

    // who flies: the pilot's phone; the house when the pilot is a bot, when their phone is gone, or when it has not been touched for a while
    function fly(dt) {
      const human = pilot && !pilot.seat.bot, k = human ? ctx.ctl(pilot.seat) : null;
      if (human) { const busy = Math.hypot(k.x, k.y) > 0.05 || k.down(0) || k.down(1) || k.pressed(0) || k.pressed(1); pilot.idle = busy ? 0 : pilot.idle + dt; }
      drone.auto = !!human && (!pilot.seat.on || pilot.idle > IDLE); // (what it soaks then is nobody's points)
      if (drone.auto !== autoWas) { autoWas = drone.auto; if (pilot) { el.pil.textContent = drone.auto ? `AUTOPILOT (${pilot.seat.name} IS ASLEEP)` : `PILOT: ${pilot.seat.name}`; } }
      const b = !human || drone.auto ? pilotBot(dt) : null; let sx = b ? b.x : k.x, sy = b ? b.y : k.y;
      if (drone.stun > 0) { drone.stun -= dt; sx = sy = 0; }
      const g = Math.min(1, dt * (drone.stun > 0 ? 2.5 : 8)); drone.vx += (sx * FLY - drone.vx) * g; drone.vz += (-sy * FLY - drone.vz) * g;
      drone.x = Math.max(X0, Math.min(X1, drone.x + drone.vx * dt)); drone.z = Math.max(Z0, Math.min(Z1, drone.z + drone.vz * dt)); setDrone();
      drone.cool -= dt; drone.grace -= dt; if (drone.balls < BALLS) { drone.rl -= dt; if (drone.rl <= 0) { drone.balls++; drone.rl = drone.balls < BALLS ? RELOAD : 0; } }
      if (b ? b.a : k.pressed(0)) drop(); if (b ? b.b : k.pressed(1)) scan();
      if (drone.scanT > 0) { drone.scanT -= dt; if (drone.scanT <= 0) { hud.classList.remove('scan'); ctx.canvas.style.filter = ''; } }
      drone.scanCd -= dt;
    }
    // soaked: a moment on your backside, then dripping to the deck, to throw flip-flops from the wet bench
    function outStep(c, k, dt, playing) {
      const bx = -6.9 + k * 1.45, bz = Z1 + 1.35, dx = bx - c.x, dz = bz - c.z, d = Math.hypot(dx, dz), st = c.ch.st;
      if ((c.wet += dt) < 0.8) st.move = 'sit';
      else if (d > 0.15) { const v = Math.min(d, 6 * dt); c.x += dx / d * v; c.z += dz / d * v; c.h = Math.atan2(dx, dz); st.move = 'run'; st.rate = 9; }
      else { c.h = playing ? Math.atan2(drone.x - c.x, drone.z - c.z) : PI; st.move = c.heck > FLOP_CD - 0.5 ? 'cheer' : 'sulk'; }
      if (c.drip > 0) { const was = Math.floor(c.drip * 9); c.drip -= dt; if (Math.floor(c.drip * 9) !== was) burst(c.x, 1, c.z, 1, 0x9fe4ff, 0.8, 1); }
      c.heck -= dt; if (playing && c.heck <= 0 && c.wet > 0.8 && (c.seat.bot ? Math.random() < dt * 0.22 : ctx.ctl(c.seat).pressed(0))) throwFlop(c);
      c.ch.root.position.set(c.x, c.z > Z1 + 0.6 ? 0.18 : 0, c.z);
    }
    function hideStep(c, dt, playing, moving) {
      const st = c.ch.st; c.cd -= dt;
      if (moving) {
        const b = c.seat.bot ? hiderBot(c, dt) : null, k = b || ctx.ctl(c.seat), sx = k.x, sy = k.y, m = Math.min(1, Math.hypot(sx, sy));
        // the first part of the stick creeps, the rest runs, with no step between; under a cover it takes a good shove to run, since that is what gives you away
        const edge = c.hid ? 0.8 : 0.55, sp = m < edge ? SNEAK * m / edge : SNEAK + (RUN - SNEAK) * (m - edge) / (1 - edge);
        if (c.dive > 0) c.dive -= dt;
        else { const q = m > 0.08 ? sp / m : 0, g = Math.min(1, dt * 14); c.vx += (sx * q - c.vx) * g; c.vz += (-sy * q - c.vz) * g; if (m > 0.12) c.h = Math.atan2(sx, -sy); }
        if ((b ? b.press : k.pressed(0)) && c.cd <= 0 && c.dive <= 0) { c.dive = DIVE_T; c.cd = DIVE_CD; c.vx = Math.sin(c.h) * DIVE_V; c.vz = Math.cos(c.h) * DIVE_V; st.squash = 0.7; c.ch.jump(3.6); ctx.tone({ type: 'triangle', f0: 500, f1: 250, dur: 0.15, vol: 0.05 }); }
        c.x += c.vx * dt; c.z += c.vz * dt;
        const v = Math.hypot(c.vx, c.vz); st.move = c.dive > 0 ? 'air' : v > 0.4 ? 'run' : 'stand'; st.rate = v > SNEAK + 0.3 ? 13 : 7;
      } else { // the round is over: whoever is dry comes out and says so
        const d = Z1 - 0.6 - c.z; if (d > 0.1) { c.z += Math.min(d, RUN * 1.7 * dt); c.h = 0; st.move = 'run'; st.rate = 13; } else { c.h = 0; st.move = 'cheer'; }
      }
      c.x = Math.max(X0, Math.min(X1, c.x)); c.z = Math.max(Z0, Math.min(Z1, c.z));
      // cover: vanish under it; run under it and it rustles
      const was = c.hid; c.hid = moving ? coverOf(c.x, c.z) : null;
      if (c.hid && playing && Math.hypot(c.vx, c.vz) > SNEAK + 0.25) c.hid.rus = 0.45;
      if (moving && was !== c.hid && !c.seat.bot) hiderScreen(c);
      c.ch.root.visible = !c.hid; c.ring.material.opacity = c.cd > 0 ? 0.35 : 0.9; // (a faint ring: no DIVE yet)
      if (playing) for (const q of cans) if (q.on && Math.hypot(q.x - c.x, q.z - c.z) < CAN_R) { q.on = false; q.g.visible = false; c.score++; c.cans++; pop(q.x, q.z, '+1', '#FFD23A'); say(pickOf(SAY.can(c.seat.name))); ctx.sfx(ctx.hasSound('ds-can') ? 'ds-can' : 'ding', 0.6); ctx.vibrate(c.seat, 80); roster(); }
      c.ch.root.position.set(c.x, 0, c.z);
    }

    G.update = dt => {
      T += dt; pt -= dt;
      if (sayT > 0 && (sayT -= dt) <= 0 || sayT === 0) { sayT = -1; el.say.classList.remove('pop'); }
      if (phase === 'hide') { put(el.peekN, String(Math.max(0, Math.ceil(pt)))); if (pt <= 0) launch(); }
      else if (phase === 'strike') { clock = Math.max(0, clock - dt); if (!clock && !balls.length) endRound(); } // (a balloon let go before the bell still counts)
      else if (phase === 'over' && pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); }
      if (G.done) return;
      const playing = phase === 'strike', moving = phase === 'hide' || playing;
      { const t = Math.ceil(clock); put(el.clk, phase === 'hide' ? 'HIDE' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); const hot = playing && clock < 10; if (hot !== hotWas) { hotWas = hot; el.clk.classList.toggle('hot', hot); } }

      if (playing) fly(dt); else if (phase === 'over') setDrone();
      const ammo = drone.balls * 100 + drone.scans * 10 + (drone.scanCd > 0 ? 1 : 0);
      if (ammo !== lastAmmo) { lastAmmo = ammo; el.bl.innerHTML = Array.from({ length: BALLS }, (_, i) => `<i class="${i < drone.balls ? 'on' : ''}"></i>`).join('') + '<span>DROP</span>'; el.sc.innerHTML = Array.from({ length: SCANS }, (_, i) => `<i class="${i < drone.scans ? 'on' : ''}"></i>`).join('') + `<span>SCAN${drone.scanCd > 0 && drone.scans ? ' …' : ''}</span>`; }
      drone.g.visible = phase !== 'hide'; drone.g.rotation.set(drone.vz * 0.035, drone.stun > 0 ? drone.stun * 14 : 0, -drone.vx * 0.035);
      dShadow.position.x = drone.x; dShadow.position.z = drone.z; dShadow.visible = drone.g.visible;
      ret.position.x = drone.x; ret.position.z = drone.z; ret.visible = playing; ret.rotation.z = T * 0.6; retM.opacity = drone.balls && drone.stun <= 0 ? 0.9 : 0.3; retM.color.copy(playing && coverOf(drone.x, drone.z) ? YELLOW : RED);

      for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; if (!b) continue; b.t += dt; if (b.t >= FALL) { balls.splice(i, 1); if (phase === 'strike') land(b); } }
      stepFx(dt);

      if (playing) { canT -= dt; if (canT <= 0) { canT = CAN_EVERY; const k = cans.find(k => !k.on); if (k) spawnCan(k); } }
      for (const k of cans) if (k.on) { k.t += dt; const m = k.g.children[0]; m.position.y = 0.15 + Math.abs(Math.sin(k.t * 3)) * 0.2; m.rotation.y = k.t * 2; k.g.scale.setScalar(Math.min(1, k.t * 5)); }

      let wetN = 0;
      for (const c of Cs) {
        if (c.pilot) { c.h = playing ? Math.atan2(drone.x - c.x, drone.z - c.z) : phase === 'hide' ? 0 : PI; if (playing) c.ch.st.move = 'stand'; c.ch.root.position.set(c.x, 0.18, c.z); }
        else if (c.out) outStep(c, wetN++, dt, playing); else hideStep(c, dt, playing, moving);
        c.ch.root.rotation.y = c.h; if (c.ch.root.visible) c.ch.update(T, dt);
      }
      // hiders push each other apart (under a table too)
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Cs[i], b = Cs[j]; if (a.pilot || a.out || b.pilot || b.out) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }

      // covers: shake when hit or rustled; broken ones fall over (trees and bushes lose their leaves)
      for (const c of Cv) {
        c.rus -= dt; c.hit -= dt; const leafy = c.k === 'tree' || c.k === 'bush';
        if (c.wrecked) {
          if (c.fall >= 1) continue; c.fall = Math.min(1, c.fall + dt * 2.2); const e = 1 - (1 - c.fall) ** 3;
          if (leafy) { c.top.scale.setScalar(1 - e * 0.8); c.top.position.y = c.y * (1 - e) + 0.15; c.top.position.x = c.tx + (c.x + 0.5 - c.tx) * e; c.top.position.z = c.tz + (c.z + 0.6 - c.tz) * e; }
          else { c.top.rotation.set(0, 0, e * 1.35); c.top.scale.setScalar(1 - e * 0.15); c.top.position.set(c.tx + e * (c.w || c.r * 2) * 0.5, c.y * (1 - e) + e * 0.75, c.tz); }
          continue;
        }
        if (c.rus <= 0 && c.hit <= 0) { if (c.shook) { c.shook = false; c.top.rotation.set(0, 0, 0); c.top.scale.setScalar(1); c.top.position.x = c.tx; } continue; }
        c.shook = true; const r = Math.max(0, c.rus), h = Math.max(0, c.hit), w = r * 0.2 * Math.sin(T * 40) + h * 0.25 * Math.sin(T * 30);
        c.top.rotation.set(w * 0.6, 0, w); c.top.position.x = c.tx + Math.sin(T * 44) * r * 0.22; if (leafy) c.top.scale.setScalar(1 + h * 0.15 + r * 0.12); // (straight from above a tilt hardly shows: a rustle also jumps sideways)
      }
      // thermal: everyone still in the game shows as a hot blob, cover or not
      if (drone.scanT > 0) for (let i = 0; i < n; i++) { const c = Cs[i], on = !c.pilot && !c.out, st = blobs[i].style; st.display = on ? 'block' : 'none'; if (on) [st.left, st.top] = onTV(c.x, 0.5, c.z); }
      // the camera hangs still, but for a knock when something breaks
      if (shake > 0) { shake = Math.max(0, shake - dt * 1.4); camera.position.set(CAM_X + (Math.random() - 0.5) * shake * 0.5, CAM_Y, CAM_Z + (Math.random() - 0.5) * shake * 0.5); }
    };
    G.resize = () => { const need = Math.max(1, (16 / 9) / camera.aspect); camera.fov = Math.min(70, 2 * Math.atan(Math.tan(VIEW / 2 * PI / 180) * need) * 180 / PI); camera.updateProjectionMatrix(); };
    G.dispose = () => { ctx.canvas.style.filter = ''; for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
