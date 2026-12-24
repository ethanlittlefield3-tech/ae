// ---------- DRONE STRIKE: a backyard barbecue, one drone full of water balloons, and nowhere good to hide ----------
// The TV is the drone's camera, looking straight down on the yard. One friend flies it from the deck (DROP a balloon, SCAN in
// thermal); everyone else hides under the tables, the trees, the trampoline and the gazebo. Under cover you vanish from the
// TV, but run under there and the cover rustles. Beers on the open grass score points, so nobody can sit still forever.
// Balloons break covers, too. A new pilot every round. No physics engine: hiders are circles, covers are boxes and circles.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, X0 = -13, X1 = 13, Z0 = -7.6, Z1 = 6.6, RAD = 0.38;
const RUN = 4.4, SNEAK = 2.1, DIVE_V = 11, DIVE_T = 0.3, DIVE_CD = 1.5;
const FLY = 9, DRONE_Y = 5.2, FALL = 0.7, SPLASH = 1.3, BALLS = 3, RELOAD = 1.15, SCANS = 3, SCAN_T = 1.7, SCAN_CD = 3;
const CANS = 3, CAN_R = 0.8, CAN_EVERY = 2.6;
// the covers: a rect (w, d) or a circle (r); hp = balloons it takes; how it breaks
const COVERS = [
  { k: 'gazebo', name: 'THE GAZEBO', x: -9.2, z: -4.3, w: 3.6, d: 3.4, hp: 5 },
  { k: 'tree', name: 'THE BIG OAK', x: -2.6, z: -4.9, r: 2.1, hp: 4 },
  { k: 'tramp', name: 'THE TRAMPOLINE', x: 3.6, z: -4.1, r: 1.75, hp: 3 },
  { k: 'tree', name: 'THE MAPLE', x: 9.8, z: -4.9, r: 1.9, hp: 4 },
  { k: 'table', name: 'THE PICNIC TABLE', x: -5.6, z: 1.4, w: 2.8, d: 1.5, hp: 3 },
  { k: 'bush', name: 'THE HEDGE', x: 0.6, z: 0.2, r: 1.15, hp: 2 },
  { k: 'umbrella', name: 'THE UMBRELLA', x: 5.6, z: 2, r: 1.55, hp: 2 },
  { k: 'house', name: 'THE PLAYHOUSE', x: 10.6, z: 2.3, w: 2.2, d: 1.9, hp: 3 },
  { k: 'bush', name: 'THE ROSE BUSH', x: -11.4, z: 2.6, r: 1.1, hp: 2 },
  { k: 'table', name: 'THE KIDS TABLE', x: -1.4, z: 4.4, w: 2.4, d: 1.3, hp: 2 },
];
const SAY = {
  soak: (a, b) => [`${a} SOAKED ${b}`, `${b} IS DRENCHED`, `DIRECT HIT ON ${b}`, `${b} WILL NEED A TOWEL`, `${a} GOT ${b}`],
  miss: ['MISSED', 'JUST THE LAWN', 'THE GRASS SAYS THANKS', 'SPLASH. NOBODY.'],
  wreck: c => [`${c} IS DOWN`, `${c} IS GONE`, `BYE BYE ${c}`],
  can: n => [`${n} GRABBED A BEER`, `${n} WENT FOR THE COLD ONE`, `${n} RISKED IT FOR A BEER`],
  heckle: n => [`${n}: YOU MISSED`, `${n}: MY GRANDMA FLIES BETTER`, `${n}: TO THE LEFT`, `${n}: NOT EVEN CLOSE`, `${n}: BOO`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const inside = (c, x, z, m = 0.12) => c.r ? Math.hypot(x - c.x, z - c.z) < c.r - m : Math.abs(x - c.x) < c.w / 2 - m && Math.abs(z - c.z) < c.d / 2 - m;

export default {
  id: 'dronestrike', title: 'DRONE STRIKE', color: '#4FE3FF', phoneBg: '#06121A', music: 'buzzkill', musicVol: 0.4,
  tagline: 'One drone. Forty water balloons. Nowhere good to hide.',
  tags: ['Top-down', 'One pilot vs everyone', 'A pilot each round'],
  story: 'One of you flies a drone full of water balloons. Everyone else hides.',
  how: ['THE PILOT: fly over people and DROP balloons. SCAN shows who is hiding.', 'EVERYONE ELSE: hide under trees and tables. Move slowly, or they shake.', 'Grab the beers on the grass for points.', 'Balloon shadow on you? DIVE.'],
  phone: 'PILOT\nStick: fly\nDROP: a balloon\nSCAN: see who is hiding\n\nHIDING\nStick: run (a little: creep)\nDIVE: jump out of the way',
  drinks: 'Soaked: drink 1. Pilot who soaks nobody: drink 2. Most points hands out 2.',
  wins: 'Most points. Grab beers and stay dry. Pilots score by soaking friends.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('dsr', Math.min(n, 4)))), CLOCK = Math.max(10, ctx.opt('dst', 60)), HIDE = TEST ? 1 : Math.max(2, ctx.opt('dshide', 8));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2c4a22);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 80);
    scene.add(new THREE.HemisphereLight(0xd8ecff, 0x40552a, 1.7));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-9, 22, -6); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 13, bottom: -13, near: 1, far: 60 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['ds-splash', 'kenney-impact/impactSoft_heavy_002.ogg'], ['ds-wreck', 'kenney-impact/impactPlank_medium_002.ogg'], ['ds-can', 'kenney-impact/impactGlass_light_001.ogg'], ['ds-scan', 'kenney-scifi/computerNoise_000.ogg'], ['ds-win', 'kenney-jingles/jingles_PIZZI07.ogg']]) ctx.sound(nm, f);

    // ----- the yard: mown grass, a fence, the deck and the back of the house -----
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#4f8a35' : '#5a983c'; x.fillRect(i * 32, 0, 32, 256); }
      for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.5 ? '#3f7a2c' : '#6aa848'; x.fillRect(Math.random() * 512, Math.random() * 256, 2, 2 + Math.random() * 3); }
      for (let i = 0; i < 40; i++) { x.fillStyle = Math.random() < 0.5 ? '#f4f0c8' : '#ffd23a'; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 256, 1.6, 0, 7); x.fill(); } // dandelions and daisies
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(X1 - X0 + 2, Z1 - Z0 + 1.6)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -PI / 2; g.position.set(0, 0, (Z0 + Z1) / 2 + 0.3); g.receiveShadow = true; scene.add(g);
      const yard = new THREE.Group();
      // the neighbours' lawns past the fence, darker
      yard.add(P(new THREE.BoxGeometry(60, 0.05, 30), 0x2f5a24, [0, -0.06, -14]), P(new THREE.BoxGeometry(30, 0.05, 40), 0x2f5a24, [-29, -0.06, 0]), P(new THREE.BoxGeometry(30, 0.05, 40), 0x2f5a24, [29, -0.06, 0]));
      // the fence: rails and pickets on three sides
      const F = 0xd9c9a8, fence = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; yard.add(P(new THREE.BoxGeometry(l, 0.12, 0.1), F, [cx, 0.9, cz], { r: [0, -a, 0] }), P(new THREE.BoxGeometry(l, 0.12, 0.1), F, [cx, 0.35, cz], { r: [0, -a, 0] })); for (let i = 0; i <= l / 0.55; i++) { const t = i * 0.55 / l; yard.add(P(new THREE.BoxGeometry(0.22, 1.25, 0.06), 0xe8dcc0, [x0 + (x1 - x0) * t, 0.62, z0 + (z1 - z0) * t], { r: [0, -a, 0] })); } };
      fence(X0 - 0.6, Z0 - 0.6, X1 + 0.6, Z0 - 0.6); fence(X0 - 0.6, Z0 - 0.6, X0 - 0.6, Z1 + 0.6); fence(X1 + 0.6, Z0 - 0.6, X1 + 0.6, Z1 + 0.6);
      // the deck: boards along x, a rail, the grill, the cooler, the back door
      for (let i = 0; i < 9; i++) yard.add(P(new THREE.BoxGeometry(28, 0.18, 0.36), i % 2 ? 0x9a6a42 : 0xa87650, [0, 0.09, Z1 + 0.85 + i * 0.4]));
      yard.add(P(new THREE.BoxGeometry(0.16, 0.7, 0.16), 0x7a5232, [-13.5, 0.5, Z1 + 0.7]), P(new THREE.BoxGeometry(0.16, 0.7, 0.16), 0x7a5232, [13.5, 0.5, Z1 + 0.7]));
      yard.add(P(new THREE.BoxGeometry(30, 3.6, 1), 0xc9d4dc, [0, 1.8, Z1 + 4.9]), P(new THREE.BoxGeometry(1.4, 2.4, 0.1), 0x5a4030, [0, 1.3, Z1 + 4.35]), P(new THREE.BoxGeometry(2.4, 1.4, 0.1), 0x9fd4ff, [-5, 1.9, Z1 + 4.35]), P(new THREE.BoxGeometry(2.4, 1.4, 0.1), 0x9fd4ff, [5, 1.9, Z1 + 4.35]));
      yard.add(P(new THREE.CylinderGeometry(0.42, 0.3, 0.5, 12), 0x222222, [7.6, 0.95, Z1 + 2]), P(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), 0x333333, [7.6, 0.45, Z1 + 2]), P(new THREE.BoxGeometry(0.9, 0.5, 0.55), 0xd63a2a, [9.2, 0.43, Z1 + 2]), P(new THREE.BoxGeometry(0.92, 0.12, 0.57), 0xf4f4f4, [9.2, 0.72, Z1 + 2]));
      // a kiddie pool, a hose and some lawn chairs out in the open (they hide nobody)
      yard.add(P(new THREE.CylinderGeometry(1.2, 1.2, 0.32, 24), 0x3aa8ff, [-7, 0.16, 4.6]), P(new THREE.CylinderGeometry(1.05, 1.05, 0.33, 24), 0x8fdcff, [-7, 0.17, 4.6]));
      for (const [x, z, a] of [[3, 4.6, 0.3], [7.8, -1.4, -0.5], [-10.6, -0.6, 1.2]]) yard.add(P(new THREE.BoxGeometry(0.7, 0.08, 1.3), 0x3fc6ff, [x, 0.38, z], { r: [0.3, a, 0] }), P(new THREE.BoxGeometry(0.7, 0.08, 0.6), 0x3fc6ff, [x, 0.25, z + 0.1], { r: [0, a, 0] }));
      bake(yard, [], { shadows: false }); yard.children.forEach(m => { m.receiveShadow = true; }); scene.add(yard);
    }

    // ----- the covers: a base that stays (legs, trunk) and a top that hides you, shakes, and breaks -----
    const Cv = COVERS.map(d => {
      const c = { ...d, hpMax: d.hp, wrecked: false, rus: 0, hit: 0, fall: 0 }, base = new THREE.Group(), top = new THREE.Group();
      if (d.k === 'tree' || d.k === 'bush') {
        const tall = d.k === 'tree';
        if (tall) base.add(P(new THREE.CylinderGeometry(0.28, 0.4, 4, 8), 0x6a4a2a, [0, 2, 0]));
        for (let i = 0; i < (tall ? 7 : 4); i++) { const a = i / (tall ? 7 : 4) * PI * 2, rr = i === 0 ? 0 : d.r * 0.5; top.add(P(new THREE.IcosahedronGeometry(d.r * (i === 0 ? 0.72 : 0.55), 1), [0x2f7a2a, 0x3a8a30, 0x2a6a26][i % 3], [Math.cos(a) * rr, (tall ? 4.2 : 0.75) + (i % 2) * 0.25, Math.sin(a) * rr], { s: [1, 0.7, 1] })); }
        if (d.name === 'THE ROSE BUSH') for (let i = 0; i < 6; i++) top.add(P(new THREE.SphereGeometry(0.12, 6, 4), 0xff4a6a, [Math.cos(i) * 0.7, 1.15, Math.sin(i * 1.7) * 0.7]));
      } else if (d.k === 'gazebo') {
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) base.add(P(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 6), 0xf4f0e6, [sx * (d.w / 2 - 0.15), 1.3, sz * (d.d / 2 - 0.15)]));
        top.add(P(new THREE.ConeGeometry(d.w * 0.78, 1.2, 4), 0xc8503a, [0, 3.2, 0], { r: [0, PI / 4, 0] }), P(new THREE.BoxGeometry(d.w + 0.1, 0.18, d.d + 0.1), 0xf4f0e6, [0, 2.62, 0]));
      } else if (d.k === 'tramp') {
        for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; base.add(P(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5), 0x444444, [Math.cos(a) * d.r * 0.9, 0.45, Math.sin(a) * d.r * 0.9])); }
        top.add(P(new THREE.CylinderGeometry(d.r, d.r, 0.08, 28), 0x1a1a22, [0, 0.92, 0]), P(new THREE.TorusGeometry(d.r, 0.12, 6, 28), 0x2b7fd9, [0, 0.95, 0], { r: [PI / 2, 0, 0] }));
      } else if (d.k === 'table') {
        top.add(P(new THREE.BoxGeometry(d.w, 0.1, d.d * 0.62), 0xb07a48, [0, 0.82, 0]), P(new THREE.BoxGeometry(d.w * 0.95, 0.07, 0.28), 0xa06a3e, [0, 0.48, -d.d / 2 + 0.12]), P(new THREE.BoxGeometry(d.w * 0.95, 0.07, 0.28), 0xa06a3e, [0, 0.48, d.d / 2 - 0.12]));
        top.add(P(new THREE.BoxGeometry(d.w * 0.9, 0.02, d.d * 0.5), 0xe84a3a, [0, 0.88, 0])); // the checked cloth
        for (const sx of [-1, 1]) base.add(P(new THREE.BoxGeometry(0.1, 0.8, d.d * 0.9), 0x8a5a32, [sx * (d.w / 2 - 0.3), 0.4, 0], { r: [0, 0, sx * 0.08] }));
        top.add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), 0xffffff, [-0.5, 0.9, 0]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), 0xd63a2a, [0.4, 0.98, 0.1]));
      } else if (d.k === 'umbrella') {
        base.add(P(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), 0xdddddd, [0, 1.3, 0]), P(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 16), 0xf4f4f4, [0, 0.74, 0]));
        const um = new THREE.Group(); for (let i = 0; i < 8; i++) um.add(P(new THREE.ConeGeometry(d.r, 0.55, 3, 1, true, i / 8 * PI * 2, PI / 4), i % 2 ? 0xffd23a : 0xffffff, [0, 2.7, 0])); top.add(um);
      } else if (d.k === 'house') {
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) base.add(P(new THREE.BoxGeometry(0.14, 1.4, 0.14), 0xf4e4c8, [sx * (d.w / 2 - 0.1), 0.7, sz * (d.d / 2 - 0.1)]));
        base.add(P(new THREE.BoxGeometry(d.w, 0.9, 0.06), 0xff9ac8, [0, 0.45, -d.d / 2 + 0.05]));
        top.add(P(new THREE.ConeGeometry(d.w * 0.82, 0.9, 4), 0x7b5cff, [0, 1.85, 0], { r: [0, PI / 4, 0], s: [1, 1, d.d / d.w] }));
      }
      bake(base, [], { shadows: L.sh }); bake(top, [], { shadows: L.sh });
      base.position.set(d.x, 0, d.z); top.position.set(d.x, 0, d.z); scene.add(base, top);
      c.top = top; c.base = base; return c;
    });
    const coverOf = (x, z) => Cv.find(c => !c.wrecked && inside(c, x, z)) || null;

    // ----- the beers, the drone, its balloons and the splashes -----
    const canG = bake(Gp(P(new THREE.CylinderGeometry(0.17, 0.17, 0.46, 10), 0xd8dde2, [0, 0.23, 0]), P(new THREE.CylinderGeometry(0.175, 0.175, 0.28, 10), 0xd63a2a, [0, 0.24, 0]), P(new THREE.CylinderGeometry(0.13, 0.17, 0.05, 10), 0xbfc4c8, [0, 0.48, 0])), [], { shadows: false });
    const canGlowM = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })), canGlowG = keep(new THREE.RingGeometry(0.35, 0.62, 20));
    const cans = []; for (let i = 0; i < CANS; i++) { const g = new THREE.Group(), body = canG.clone(); body.scale.setScalar(1.5); g.add(body); const r = new THREE.Mesh(canGlowG, canGlowM); r.rotation.x = -PI / 2; r.position.y = 0.04; g.add(r); g.visible = false; scene.add(g); cans.push({ g, on: false, x: 0, z: 0, t: 0 }); }
    const drone = { x: 0, z: 2, vx: 0, vz: 0, balls: BALLS, rl: 0, scans: SCANS, scanT: 0, scanCd: 0, cool: 0, g: new THREE.Group(), tilt: 0 };
    {
      const body = new THREE.Group(); body.add(P(new THREE.BoxGeometry(0.7, 0.2, 0.7), 0x2a2e36, [0, 0, 0]), P(new THREE.BoxGeometry(0.4, 0.12, 0.4), 0x4fe3ff, [0, 0.14, 0]), P(new THREE.SphereGeometry(0.26, 10, 8), 0x6ac8ff, [0, -0.3, 0]));
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) body.add(P(new THREE.BoxGeometry(0.75, 0.06, 0.08), 0x2a2e36, [sx * 0.35, 0, sz * 0.35], { r: [0, sx * sz > 0 ? -PI / 4 : PI / 4, 0] }), P(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), 0xff3b30, [sx * 0.62, 0.06, sz * 0.62]));
      bake(body, [], { shadows: false }); drone.g.add(body);
      const propM = keep(new THREE.MeshBasicMaterial({ color: 0xdde8f0, transparent: true, opacity: 0.35, depthWrite: false }));
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(keep(new THREE.CircleGeometry(0.36, 16)), propM); p.rotation.x = -PI / 2; p.position.set(sx * 0.62, 0.13, sz * 0.62); drone.g.add(p); }
      drone.g.scale.setScalar(1.35); scene.add(drone.g);
    }
    const shadowM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })), discG = keep(new THREE.CircleGeometry(1, 24));
    const dShadow = new THREE.Mesh(discG, shadowM); dShadow.rotation.x = -PI / 2; dShadow.position.y = 0.03; dShadow.scale.setScalar(0.7); scene.add(dShadow);
    const retM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false })), ret = new THREE.Group();
    { const ring = new THREE.Mesh(keep(new THREE.RingGeometry(SPLASH - 0.08, SPLASH, 40)), retM); ret.add(ring); for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.08, 0.5)), retM); const a = i / 4 * PI * 2; t.position.set(Math.cos(a) * (SPLASH + 0.15), Math.sin(a) * (SPLASH + 0.15), 0); t.rotation.z = a + PI / 2; ret.add(t); } }
    ret.rotation.x = -PI / 2; ret.position.y = 0.06; ret.renderOrder = 5; ret.children.forEach(m => { m.renderOrder = 5; }); scene.add(ret);
    const balloonM = [0xff4a6a, 0x4fe3ff, 0xffd23a, 0x9dff5a].map(c => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }))), balloonG = keep(new THREE.SphereGeometry(0.3, 12, 9));
    { const d = new THREE.Mesh(balloonG, balloonM[0]); d.visible = false; scene.add(d); } // (a hidden balloon from the start, so the balloons' shader is made as the game comes up, not at the first drop)
    const fallM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    const balls = []; // { x, z, t, m, sh }
    const splashM = keep(new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.8, depthWrite: false })), ringG = keep(new THREE.RingGeometry(0.8, 1, 32));
    const wetM = keep(new THREE.MeshBasicMaterial({ color: 0x1a3a3a, transparent: true, opacity: 0.35, depthWrite: false }));
    const fx = []; // splash rings and wet patches
    function splashFx(x, z, y = 0.05) {
      const r = new THREE.Mesh(ringG, splashM.clone()); r.rotation.x = -PI / 2; r.position.set(x, y + 0.02, z); scene.add(r); fx.push({ m: r, t: 0, life: 0.5, k: 'ring' });
      if (y < 0.2) { const w = new THREE.Mesh(discG, wetM.clone()); w.rotation.x = -PI / 2; w.position.set(x, 0.025, z); w.scale.setScalar(SPLASH * 0.9); scene.add(w); fx.push({ m: w, t: 0, life: 7, k: 'wet' }); }
    }

    // ----- the people: everyone is a hider except this round's pilot, who stands on the deck with the controller -----
    const ringMk = col => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.42, 0.56, 24)), keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false }))); m.rotation.x = -PI / 2; m.position.y = 0.05; return m; };
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(1.25);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.9 }); tag.position.y = ch.height + 0.6; ch.root.add(tag); ch.root.add(ringMk(ctx.color(seat)));
      scene.add(ch.root);
      return { seat, i, ch, tag, x: 0, z: 0, h: PI, vx: 0, vz: 0, out: false, pilot: false, hid: null, dive: 0, cd: 0, score: 0, soaked: 0, cans: 0, soaks: 0, rounds: 0, heck: 0, ui: '', botT: 0, botGoal: null };
    });
    const order = shuffle(Cs, rnd); // who flies, in turn

    // ----- the HUD: the drone's viewfinder -----
    hud.innerHTML = `<div class="vf"></div><div class="top"><span class="rec"><i></i>REC</span><span class="cam">DRONE CAM</span><b class="pil"></b></div>
      <div class="clk"></div><div class="rnd"></div><div class="ammo"><div class="bl"></div><div class="sc"></div></div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><b></b></span>`).join('')}</div>
      <div class="say"></div><div class="heat"></div><div class="peek"><b>PILOT: DO NOT LOOK</b><small>Everyone else: hide</small><i></i></div>`;
    const el = { pil: hud.querySelector('.pil'), clk: hud.querySelector('.clk'), rnd: hud.querySelector('.rnd'), bl: hud.querySelector('.bl'), sc: hud.querySelector('.sc'), say: hud.querySelector('.say'), heat: hud.querySelector('.heat'), peek: hud.querySelector('.peek'), peekN: hud.querySelector('.peek i'), roster: [...hud.querySelectorAll('.roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const blobs = Cs.map(() => { const b = document.createElement('i'); el.heat.appendChild(b); return b; });
    let lastAmmo = '';
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('out', c.out); e.classList.toggle('pil', c.pilot); e.querySelector('b').textContent = (c.pilot ? ' ✈' : c.out ? ' 💦' : '') + ' ' + c.score; });

    let T = 0, phase = 'hide', pt = 0, round = 0, clock = CLOCK, pilot = null, canT = 0, shake = 0, roundSoaks = 0;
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
    const outScreen = c => { c.ui = 'out'; ctx.screen(c.seat, { kind: 'one', label: { label: 'HECKLE', sub: 'you are out: boo the pilot' } }); };

    function startRound() {
      round++; phase = 'hide'; pt = HIDE; clock = CLOCK; roundSoaks = 0; canT = 0.4;
      pilot = house ? null : order[(round - 1) % n];
      for (const c of Cs) { c.pilot = c === pilot; c.out = false; c.hid = null; c.dive = 0; c.cd = 0; c.vx = c.vz = 0; c.ch.root.visible = true; c.ch.st.move = 'stand'; c.botGoal = null; }
      hiders().forEach((c, k, a) => { c.x = -10 + (a.length > 1 ? k / (a.length - 1) : 0.5) * 20; c.z = Z1 - 0.4; c.h = PI; });
      if (pilot) { pilot.x = 0; pilot.z = Z1 + 1.7; pilot.h = PI; pilot.ch.st.move = 'stand'; }
      Object.assign(drone, { x: 0, z: 2, vx: 0, vz: 0, balls: BALLS, rl: 0, scans: SCANS, scanT: 0, scanCd: 0, cool: 0 });
      for (const b of balls) { scene.remove(b.m, b.sh); } balls.length = 0;
      for (const k of cans) { k.on = false; k.g.visible = false; }
      for (const c of Cv) { c.wrecked = false; c.hp = c.hpMax; c.fall = 0; c.rus = 0; c.hit = 0; c.top.rotation.set(0, 0, 0); c.top.position.set(c.x, 0, c.z); c.top.scale.setScalar(1); }
      for (const c of hiders()) { c.ui = ''; hiderScreen(c, true); ctx.status(c.seat, { msg: 'HIDE AND STAY DRY' }); }
      if (pilot) { ctx.screen(pilot.seat, { kind: 'wait', title: 'DO NOT LOOK AT THE TV', body: 'Your friends are hiding. Look again when your buttons show up here.' }); ctx.status(pilot.seat, { msg: 'SOAK YOUR FRIENDS' }); pilot.ui = 'peek'; }
      el.pil.textContent = pilot ? `PILOT: ${pilot.seat.name}` : 'IT FLIES ITSELF'; el.pil.style.color = pilot ? ctx.color(pilot.seat) : '#EDF3EA'; el.rnd.textContent = `ROUND ${round} / ${ROUNDS}`;
      el.peek.classList.toggle('on', !!pilot); hud.classList.add('hiding');
      roster(); ctx.banner('HIDE NOW', pilot ? `${pilot.seat.name}: do not look` : 'The drone is coming', TEST ? 0.8 : 2.6);
      ctx.brief({ title: pilot ? `${pilot.seat.name} FLIES THE DRONE` : 'THE DRONE FLIES ITSELF', text: 'Everyone else: hide under trees and tables. Grab beers for points.', each: s => pilot && s === pilot.seat ? { title: 'YOU FLY THE DRONE', body: 'First look away while they hide.\nThen soak your friends.\n\nStick: fly\nDROP: a balloon\nSCAN: see who is hiding' } : { title: 'HIDE FROM THE DRONE', body: 'Get under a tree or a table.\n\nStick: run (push a little: creep)\nDIVE: dodge a balloon\nBeers on the grass: points' } });
    }
    function launch() {
      phase = 'strike'; el.peek.classList.remove('on'); hud.classList.remove('hiding');
      ctx.banner('DRONE UP', 'Pilot: look now', TEST ? 0.9 : 1.4); say('THE DRONE IS UP'); ctx.tone({ type: 'sawtooth', f0: 180, f1: 420, dur: 0.6, vol: 0.08 });
      if (pilot) { pilotScreen(pilot); ctx.vibrate(pilot.seat, 300); }
    }
    function endRound() {
      phase = 'over'; pt = TEST ? 1.2 : 3.4;
      const left = live();
      for (const c of left) { c.score += 3; c.rounds++; c.ch.st.move = 'cheer'; }
      if (pilot) { if (!left.length && hiders().length) pilot.score += 3; pilot.ch.st.move = roundSoaks ? 'cheer' : 'sulk'; if (!roundSoaks) pilot.dry = (pilot.dry || 0) + 1; }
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
      if (phase !== 'strike' || drone.balls <= 0 || drone.cool > 0) return false;
      drone.balls--; drone.cool = 0.25; if (drone.rl <= 0) drone.rl = RELOAD;
      const m = new THREE.Mesh(balloonG, balloonM[(T * 7 | 0) % 4]), sh = new THREE.Mesh(discG, fallM.clone()); sh.rotation.x = -PI / 2; sh.position.set(drone.x, 0.04, drone.z); sh.scale.setScalar(0.2);
      m.position.set(drone.x, DRONE_Y - 0.4, drone.z); scene.add(m, sh); balls.push({ x: drone.x, z: drone.z, t: 0, m, sh });
      ctx.tone({ type: 'sine', f0: 900, f1: 300, dur: FALL, vol: 0.06 });
      return true;
    }
    function scan() {
      if (phase !== 'strike' || drone.scans <= 0 || drone.scanT > 0 || drone.scanCd > 0) return false;
      drone.scans--; drone.scanT = SCAN_T; drone.scanCd = SCAN_T + SCAN_CD; hud.classList.add('scan'); ctx.canvas.style.filter = 'grayscale(1) brightness(.5) contrast(1.35)';
      ctx.sfx(ctx.hasSound('ds-scan') ? 'ds-scan' : 'click', 0.5); ctx.tone({ type: 'square', f0: 1400, f1: 1500, dur: 0.15, vol: 0.05 }); say('SCANNING');
      for (const c of live()) if (c.hid && !c.seat.bot) ctx.vibrate(c.seat, 200);
      return true;
    }
    function soak(c, x, z) {
      c.out = true; c.soaked++; roundSoaks++; c.dive = 0; c.ch.root.visible = true; c.hid = null; c.ch.st.move = 'sit'; c.ch.st.squash = 1;
      if (pilot) { pilot.score += 2; pilot.soaks++; }
      ctx.vibrate(c.seat, 500); say(pickOf(SAY.soak(pilot ? pilot.seat.name : 'THE DRONE', c.seat.name))); shake = 0.4;
      c.wet = { x, z, t: 0 }; outScreen(c); ctx.status(c.seat, { msg: 'SOAKED' }); roster();
      if (!live().length) endRound();
    }
    function land(b) {
      const cv = Cv.find(c => !c.wrecked && inside(c, b.x, b.z, -0.1));
      ctx.sfx(ctx.hasSound('ds-splash') ? 'ds-splash' : 'thud', 0.7); ctx.noise && ctx.noise({ dur: 0.25, vol: 0.08 });
      if (cv) { // the cover takes it: whoever is under there is dry, for now
        cv.hp--; cv.hit = 0.4; splashFx(b.x, b.z, cv.k === 'tree' ? 4 : cv.k === 'gazebo' ? 3 : 1);
        if (cv.hp <= 0) { cv.wrecked = true; cv.fall = 0.001; say(pickOf(SAY.wreck(cv.name))); ctx.sfx(ctx.hasSound('ds-wreck') ? 'ds-wreck' : 'thud', 0.9); shake = 0.3; for (const c of live()) if (c.hid === cv) { c.hid = null; ctx.vibrate(c.seat, 250); } }
        return;
      }
      splashFx(b.x, b.z); let got = 0;
      for (const c of live()) if (!c.hid && Math.hypot(c.x - b.x, c.z - b.z) < SPLASH) { soak(c, b.x, b.z); got++; if (phase !== 'strike') break; }
      if (!got && phase === 'strike') { say(pickOf(SAY.miss)); for (const c of live()) if (Math.hypot(c.x - b.x, c.z - b.z) < SPLASH + 1.2 && !c.seat.bot) ctx.vibrate(c.seat, 60); }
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
    G.drop = (x, z) => { if (x != null) { drone.x = x; drone.z = z; } drone.cool = 0; drone.balls = Math.max(1, drone.balls); return drop(); };
    G.coverAt = (x, z) => coverOf(x, z);
    G.scan = () => { drone.scanCd = 0; drone.scans = Math.max(1, drone.scans); return scan(); };
    G.end = () => { if (phase === 'strike') endRound(); };

    // ----- bots -----
    function hiderBot(c) {
      // dodge: a balloon is coming down near me
      const b = balls.find(b => !c.hid && Math.hypot(c.x - b.x, c.z - b.z) < SPLASH + 0.5);
      if (b) { const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: c.cd <= 0 }; }
      c.botT -= 1 / 60;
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
    function pilotBot() {
      const seen = live().filter(c => !c.hid || drone.scanT > 0);
      let tx = drone.x, tz = drone.z, fire = false, sc = false;
      if (seen.length) {
        const t = seen.sort((a, b) => Math.hypot(a.x - drone.x, a.z - drone.z) - Math.hypot(b.x - drone.x, b.z - drone.z))[0];
        tx = t.x + t.vx * 0.55; tz = t.z + t.vz * 0.55; fire = Math.hypot(tx - drone.x, tz - drone.z) < 0.8;
      } else {
        const r = Cv.filter(v => !v.wrecked && v.rus > 0)[0]; if (r) { tx = r.x; tz = r.z; fire = Math.hypot(tx - drone.x, tz - drone.z) < 0.6 && drone.balls >= 2; }
        else { tx = Math.sin(T * 0.37) * 9; tz = Math.sin(T * 0.53) * 4; sc = Math.random() < 0.004; }
      }
      const dx = tx - drone.x, dz = tz - drone.z, d = Math.hypot(dx, dz), k = Math.min(1, d / 1.5);
      return { x: d > 0.01 ? dx / d * k : 0, y: d > 0.01 ? -dz / d * k : 0, a: fire, b: sc };
    }

    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'hide') { el.peekN.textContent = Math.max(0, Math.ceil(pt)); if (pt <= 0) launch(); }
      else if (phase === 'strike') { clock -= dt; if (clock <= 0) { clock = 0; endRound(); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      if (G.done) return;
      const playing = phase === 'strike', moving = phase === 'hide' || playing;
      { const t = Math.ceil(clock); el.clk.textContent = phase === 'hide' ? 'HIDE' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; } el.clk.classList.toggle('hot', playing && clock < 10);

      // the drone
      if (playing) {
        const k = pilot && !pilot.seat.bot ? ctx.ctl(pilot.seat) : null, b = k ? null : pilotBot();
        const sx = k ? k.x : b.x, sy = k ? k.y : b.y;
        drone.vx += (sx * FLY - drone.vx) * Math.min(1, dt * 5); drone.vz += (-sy * FLY - drone.vz) * Math.min(1, dt * 5);
        drone.x = Math.max(X0, Math.min(X1, drone.x + drone.vx * dt)); drone.z = Math.max(Z0, Math.min(Z1, drone.z + drone.vz * dt));
        drone.cool -= dt; if (drone.balls < BALLS) { drone.rl -= dt; if (drone.rl <= 0) { drone.balls++; drone.rl = drone.balls < BALLS ? RELOAD : 0; } }
        if (k ? k.pressed(0) : b.a) drop(); if (k ? k.pressed(1) : b.b) scan();
        if (drone.scanT > 0) { drone.scanT -= dt; if (drone.scanT <= 0) { hud.classList.remove('scan'); ctx.canvas.style.filter = ''; } }
        drone.scanCd -= dt;
      } else { drone.vx *= 0.9; drone.vz *= 0.9; }
      const ammo = `${drone.balls}|${drone.scans}|${drone.scanCd > 0 ? 1 : 0}`;
      if (ammo !== lastAmmo) { lastAmmo = ammo; el.bl.innerHTML = Array.from({ length: BALLS }, (_, i) => `<i class="${i < drone.balls ? 'on' : ''}"></i>`).join('') + '<span>DROP</span>'; el.sc.innerHTML = Array.from({ length: SCANS }, (_, i) => `<i class="${i < drone.scans ? 'on' : ''}"></i>`).join('') + `<span>SCAN${drone.scanCd > 0 && drone.scans ? ' …' : ''}</span>`; }
      drone.g.position.set(drone.x, DRONE_Y + Math.sin(T * 3) * 0.12, drone.z); drone.g.rotation.set(-drone.vz * 0.03, 0, drone.vx * -0.03); drone.g.visible = phase !== 'hide';
      dShadow.position.set(drone.x + 0.6, 0.03, drone.z + 0.4); dShadow.visible = drone.g.visible;
      ret.position.set(drone.x, 0.06, drone.z); ret.visible = playing; ret.rotation.z = T * 0.6; retM.opacity = drone.balls ? 0.85 : 0.3;

      // balloons falling
      for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; b.t += dt; const k = Math.min(1, b.t / FALL); b.m.position.y = (DRONE_Y - 0.4) * (1 - k * k); b.sh.scale.setScalar(0.2 + k * (SPLASH - 0.2)); b.sh.material.opacity = 0.12 + k * 0.3; if (k >= 1) { scene.remove(b.m, b.sh); b.sh.material.dispose(); balls.splice(i, 1); if (phase === 'strike') land(b); } }
      for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const k = f.t / f.life; if (f.k === 'ring') { f.m.scale.setScalar(0.4 + k * SPLASH * 1.3); f.m.material.opacity = 0.8 * (1 - k); } else f.m.material.opacity = 0.35 * Math.min(1, (1 - k) * 3); if (k >= 1) { scene.remove(f.m); f.m.material.dispose(); fx.splice(i, 1); } }

      // beers
      if (playing) { canT -= dt; if (canT <= 0) { canT = CAN_EVERY; const k = cans.find(k => !k.on); if (k) spawnCan(k); } }
      for (const k of cans) if (k.on) { k.t += dt; k.g.children[0].position.y = 0.15 + Math.abs(Math.sin(k.t * 3)) * 0.2; k.g.children[0].rotation.y = k.t * 2; }

      // the hiders
      for (const c of Cs) {
        if (c.pilot) { c.ch.root.position.set(c.x, 0.18, c.z); c.ch.root.rotation.y = playing ? Math.atan2(drone.x - c.x, drone.z - c.z) : PI; if (playing) c.ch.st.move = 'stand'; c.ch.update(T, dt); continue; }
        if (c.out) {
          // soaked: walk dripping to the deck and sit on the wet bench; HECKLE from the phone
          const k = Cs.filter(o => o.out && !o.pilot).indexOf(c), bx = -11 + k * 1.3, bz = Z1 + 1.4;
          const dx = bx - c.x, dz = bz - c.z, d = Math.hypot(dx, dz);
          if (c.wet && (c.wet.t += dt) < 0.9) c.ch.st.move = 'sit';
          else if (d > 0.15) { c.x += dx / d * Math.min(d, 5 * dt); c.z += dz / d * Math.min(d, 5 * dt); c.h = Math.atan2(dx, dz); c.ch.st.move = 'run'; c.ch.st.rate = 8; }
          else { c.h = PI; c.ch.st.move = 'sulk'; }
          c.heck -= dt; const press = c.seat.bot ? Math.random() < dt * 0.05 : ctx.ctl(c.seat).pressed(0);
          if (press && c.heck <= 0 && playing) { c.heck = 3; say(pickOf(SAY.heckle(c.seat.name))); c.ch.st.squash = 0.8; ctx.tone({ type: 'square', f0: 300, f1: 200, dur: 0.15, vol: 0.05 }); }
          c.ch.root.position.set(c.x, d < 0.2 ? 0.18 : 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt); continue;
        }
        const k = ctx.ctl(c.seat), b = c.seat.bot && moving ? hiderBot(c) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, press = b ? b.press : k.pressed(0);
        c.cd -= dt;
        if (!moving) { c.vx = c.vz = 0; }
        else {
          const m = Math.min(1, Math.hypot(sx, sy)), sp = m < 0.55 ? SNEAK * Math.min(1, m / 0.55) : RUN * m;
          if (c.dive > 0) { c.dive -= dt; }
          else { const nx = m > 0.08 ? sx / m : 0, ny = m > 0.08 ? sy / m : 0; c.vx += (nx * sp - c.vx) * Math.min(1, dt * 12); c.vz += (-ny * sp - c.vz) * Math.min(1, dt * 12); if (m > 0.12) c.h = Math.atan2(sx, -sy); }
          if (press && c.cd <= 0 && c.dive <= 0) { c.dive = DIVE_T; c.cd = DIVE_CD; const hx = Math.sin(c.h), hz = Math.cos(c.h); c.vx = hx * DIVE_V; c.vz = hz * DIVE_V; c.ch.st.squash = 0.7; c.ch.jump(3.6); ctx.tone({ type: 'triangle', f0: 500, f1: 250, dur: 0.15, vol: 0.05 }); }
          c.x += c.vx * dt; c.z += c.vz * dt;
          const spd = Math.hypot(c.vx, c.vz); c.ch.st.move = c.dive > 0 ? 'air' : spd > 0.4 ? 'run' : 'stand'; c.ch.st.rate = spd > SNEAK + 0.3 ? 13 : 7;
        }
        c.x = Math.max(X0, Math.min(X1, c.x)); c.z = Math.max(Z0, Math.min(phase === 'hide' ? Z1 : Z1, c.z));
        // cover: vanish under it; run under it and it rustles
        const was = c.hid; c.hid = coverOf(c.x, c.z);
        if (c.hid && Math.hypot(c.vx, c.vz) > SNEAK + 0.25 && playing) c.hid.rus = 0.45;
        if (was !== c.hid && !c.seat.bot) hiderScreen(c); else if (c.seat.bot) c.ui = '';
        c.ch.root.visible = !c.hid;
        // beers
        if (playing) for (const kk of cans) if (kk.on && Math.hypot(kk.x - c.x, kk.z - c.z) < CAN_R) { kk.on = false; kk.g.visible = false; c.score++; c.cans++; say(pickOf(SAY.can(c.seat.name))); ctx.sfx(ctx.hasSound('ds-can') ? 'ds-can' : 'ding', 0.6); ctx.vibrate(c.seat, 80); roster(); }
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
      }
      // hiders push each other apart (under a table too)
      const lv = live();
      for (let i = 0; i < lv.length; i++) for (let j = i + 1; j < lv.length; j++) { const a = lv[i], b = lv[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }

      // covers: shake when hit or rustled; broken ones fall over (trees lose their leaves)
      for (const c of Cv) {
        c.rus -= dt; c.hit -= dt;
        if (c.wrecked) {
          c.fall = Math.min(1, c.fall + dt * 2.2); const e = 1 - (1 - c.fall) ** 3;
          if (c.k === 'tree' || c.k === 'bush') c.top.scale.setScalar(1 - e * 0.72);
          else { c.top.rotation.z = e * 1.45; c.top.position.x = c.x + e * (c.w || c.r * 2) * 0.55; c.top.position.y = e * 0.2; }
          continue;
        }
        const w = Math.max(0, c.rus) * 0.12 * Math.sin(T * 40) + Math.max(0, c.hit) * 0.25 * Math.sin(T * 30);
        c.top.rotation.set(w * 0.6, 0, w); if (c.k === 'tree' || c.k === 'bush') c.top.scale.setScalar(1 + Math.max(0, c.hit) * 0.15);
      }
      // thermal: everyone still in the game shows as a hot blob, cover or not
      if (drone.scanT > 0) { const v = new THREE.Vector3(); Cs.forEach((c, i) => { const on = !c.pilot && !c.out; blobs[i].style.display = on ? 'block' : 'none'; if (!on) return; v.set(c.x, 0.9, c.z).project(camera); blobs[i].style.left = ((v.x + 1) / 2 * 100) + '%'; blobs[i].style.top = ((1 - v.y) / 2 * 100) + '%'; }); }
      else if (el.heat.dataset.on) { /* nothing */ }
      // the camera: straight down from high up, drifting a little after the drone
      shake = Math.max(0, shake - dt * 1.4); const s = shake * 0.5;
      const cx = drone.x * 0.08 + (Math.random() - 0.5) * s, cz = drone.z * 0.05 + (Math.random() - 0.5) * s;
      camera.position.set(cx, 27.5, 7.6 + cz); camera.lookAt(cx, 0, 1.05 + cz);
    };
    G.resize = () => { const a = camera.aspect, need = Math.max(1, (16 / 9) / a); camera.fov = Math.min(70, 2 * Math.atan(Math.tan(20 * PI / 180) * need) * 180 / PI); camera.updateProjectionMatrix(); };
    G.dispose = () => { ctx.canvas.style.filter = ''; for (const c of Cs) c.ch.dispose(); for (const f of fx) f.m.material.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
