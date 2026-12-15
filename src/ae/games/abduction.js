// ---------- ABDUCTION: a saucer over a cow field at night, seen through its own green night-vision camera ----------
// One friend flies the saucer. Everyone else is a person in a cow costume, hiding in a herd of real cows.
// The pilot has a few beams. Beam up a friend: they drink. Beam up a real cow: the pilot drinks.
// Your phone tells you which cow is yours (its coat, its markings, what it wears, and what it stands near) and buzzes
// when you move. Walk like a cow: cows amble, stop, graze, and only run when something scares them.
// No physics engine: cows are circles. Every cow is drawn with a dozen InstancedMeshes (about 30 draw calls in all).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, FX = 15, FZ = 8.6, CR = 0.6, WALK = 1.05, TROT = 2.5, BEAM_R = 1.2, LIFT_T = 1.7, CHARGE_T = 0.6, UFO_H = 15, WRIGGLE = 6;
const COATS = [{ n: 'BLACK', c: 0x35353a, dark: true }, { n: 'BROWN', c: 0x7a4a2a, dark: true }, { n: 'WHITE', c: 0xefebe2, dark: false }, { n: 'TAN', c: 0xc9a066, dark: false }];
const MARKS = ['SPOTS', 'BELT', 'PATCH', 'PLAIN'], EXTRAS = ['BELL', 'HORNS', 'NONE'];
const LANDMARKS = [
  { n: 'THE BARN', x: -11.2, z: -5.4 }, { n: 'THE SILO', x: -7.4, z: -6.9 }, { n: 'THE POND', x: 10, z: 4.6 }, { n: 'THE WINDMILL', x: 11.8, z: -6 },
  { n: 'THE TRACTOR', x: -11.4, z: 5.4 }, { n: 'THE HAY BALES', x: 3, z: -5.6 }, { n: 'THE TROUGH', x: -2.2, z: 3.8 }, { n: 'THE SCARECROW', x: 4.6, z: 5.6 },
];
const SOLID = [ // circles nobody walks through
  { x: -12.2, z: -5.4, r: 1.9 }, { x: -10, z: -5.4, r: 1.9 }, { x: -7.4, z: -6.9, r: 0.95 }, { x: 10, z: 4.6, r: 2.5 }, { x: 11.3, z: 5.6, r: 1.6 }, { x: 11.8, z: -6, r: 0.6 },
  { x: -11.4, z: 5.4, r: 1.2 }, { x: 2.4, z: -5.4, r: 0.75 }, { x: 3.7, z: -5.9, r: 0.75 }, { x: -2.9, z: 3.8, r: 0.55 }, { x: -1.5, z: 3.8, r: 0.55 }, { x: 4.6, z: 5.6, r: 0.35 },
];
const HERD_SPOTS = [[-4, 0], [4, 0.5], [-5.5, 2.5], [6, -2], [0, -2], [1, 3], [-3, -3.5], [7.5, 1.5]];
const STIRS = [['A DOG BARKS', 'the herd is restless'], ['A TRUCK HONKS ON THE ROAD', 'the herd is moving'], ['THUNDER', 'the herd is jumpy'], ['THE FARMER OPENS A DOOR', 'the herd is looking around']];
const SAY = {
  human: n => [`HUMAN DETECTED: ${n}`, `${n} WAS NEVER A COW`, `SPECIMEN: ${n}. VERY MOIST.`, `${n}. TERRIBLE COSTUME.`],
  cow: ['JUST A COW', 'THAT WAS A REAL COW', 'MOO. (A REAL ONE)', 'THE COW IS CONFUSED'],
  bait: n => [`ALREADY PROBED: ${n}`, `${n} WAS BAIT`, `${n} IS BACK FOR MORE`],
  miss: ['BEAM HIT DIRT', 'NOTHING THERE', 'THE PILOT BEAMED UP GRASS'],
  free: n => [`${n} WRIGGLED FREE`, `A COW FELL OUT OF THE SKY`, `${n} IS NOT GOING`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const ang = a => Math.atan2(Math.sin(a), Math.cos(a));

export default {
  id: 'abduction', title: 'ABDUCTION', color: '#9DFF5A', phoneBg: '#061208', music: 'abduction', musicVol: 0.42,
  tagline: 'One of you has a flying saucer. The rest of you are cows. Badly.',
  tags: ['One vs the rest', 'Hide in the herd', '3 passes'],
  story: 'Something is hovering over the Hendersons\' field, and it wants a person. Luckily you are all wearing cow costumes. Unluckily, so is nobody else: the rest of the herd is real. Walk slow. Eat grass. Do not look up.',
  how: ['One friend flies the SAUCER: the stick moves the beam, BEAM pulls up whatever is under it.', 'Everyone else is a cow in the herd. Your phone says which cow you are and what you are near.', 'Act like a cow: walk slow, stop, GRAZE. Push the stick all the way and you trot: the saucer\'s motion sensor pings anything that runs. Real cows only run when something scares them.', 'Beamed up? Mash WRIGGLE to fall out. Caught? You come back as BAIT: make the pilot waste beams.'],
  phone: 'Cows: stick walks (all the way = trot), GRAZE puts your head down.\nPilot: stick flies, BEAM pulls up what is under it.',
  drinks: 'Every friend beamed up drinks 1. The pilot drinks 1 for every real cow taken (bait counts as a cow).',
  wins: 'Most points: a point for every pass you were never caught, every friend you beamed up, and every beam your bait wasted.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, LIFT = TEST ? 2.6 : LIFT_T;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? Math.max(1, ctx.opt('abr', 2)) : Math.max(1, Math.min(n, ctx.opt('abr', 3))), LIMIT = Math.max(10, ctx.opt('abt', 60)), INTRO = TEST ? 1.5 : 5;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a); scene.fog = new THREE.Fog(0x05070a, 60, 110);
    const camera = new THREE.PerspectiveCamera(21, innerWidth / innerHeight, 5, 160);
    scene.add(new THREE.HemisphereLight(0x9fb4d8, 0x1c2a16, 1.25));
    const moon = new THREE.DirectionalLight(0xc8d6ff, 1.1); moon.position.set(-10, 20, -8); scene.add(moon);
    const own = [], keep = o => { own.push(o); return o; };
    // the night-vision look: the whole picture goes green, grainy and a little blown out (the HUD sits on top, unfiltered)
    ctx.canvas.style.filter = 'grayscale(1) sepia(1) hue-rotate(52deg) saturate(2.6) brightness(1.18) contrast(1.12)';
    if (!TEST) for (const [nm, f] of [['ab-beam', 'kenney-scifi/forceField_000.ogg'], ['ab-scan', 'kenney-scifi/computerNoise_001.ogg'], ['ab-hatch', 'kenney-scifi/doorOpen_000.ogg'], ['ab-thud', 'kenney-impact/impactSoft_heavy_004.ogg'], ['ab-win', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const moo = (v = 0.06) => { ctx.tone({ type: 'sawtooth', f0: 150 + Math.random() * 40, f1: 105, dur: 0.75, vol: v }); ctx.tone({ type: 'triangle', f0: 118, f1: 86, dur: 0.8, vol: v * 0.8 }); };

    // ----- the farm: grass with mow stripes, a crop circle, a fence, a barn, a pond. All baked into one mesh. -----
    {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d');
      x.fillStyle = '#2c4a22'; x.fillRect(0, 0, 1024, 640);
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#33552a' : '#2a4621'; x.fillRect(i * 64, 0, 64, 640); }
      for (let i = 0; i < 5200; i++) { const g = Math.random(); x.fillStyle = g < 0.5 ? '#2f5226' : g < 0.85 ? '#3a5f2e' : '#4a4a2a'; x.fillRect(Math.random() * 1024, Math.random() * 640, 2 + Math.random() * 4, 2 + Math.random() * 4); }
      // worn dirt: the path from the barn gate, and the mud round the trough
      x.strokeStyle = '#5a4a32'; x.lineWidth = 26; x.lineCap = 'round'; x.beginPath(); x.moveTo(170, 210); x.bezierCurveTo(320, 260, 330, 420, 430, 450); x.stroke();
      x.fillStyle = '#4e4430'; x.beginPath(); x.ellipse(440, 445, 70, 40, 0, 0, PI * 2); x.fill();
      // the crop circle (they have been here before)
      x.strokeStyle = '#3d6531'; x.lineWidth = 7; for (const [r, w] of [[80, 7], [58, 5], [30, 4]]) { x.lineWidth = w; x.beginPath(); x.arc(640, 300, r, 0, PI * 2); x.stroke(); }
      for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; x.beginPath(); x.arc(640 + Math.cos(a) * 110, 300 + Math.sin(a) * 110, 18, 0, PI * 2); x.stroke(); x.beginPath(); x.moveTo(640 + Math.cos(a) * 80, 300 + Math.sin(a) * 80); x.lineTo(640 + Math.cos(a) * 92, 300 + Math.sin(a) * 92); x.stroke(); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const field = new THREE.Mesh(keep(new THREE.PlaneGeometry(FX * 2 + 1, FZ * 2 + 1)), keep(new THREE.MeshLambertMaterial({ map: tx }))); field.rotation.x = -PI / 2; scene.add(field);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(120, 90)), keep(new THREE.MeshLambertMaterial({ color: 0x1b2a14 }))); out.rotation.x = -PI / 2; out.position.y = -0.02; scene.add(out);
      const farm = new THREE.Group(), add = (...m) => farm.add(...m);
      // the fence: posts and two rails all round
      for (const [ax, az, bx, bz] of [[-FX, -FZ, FX, -FZ], [FX, -FZ, FX, FZ], [FX, FZ, -FX, FZ], [-FX, FZ, -FX, -FZ]]) {
        const len = Math.hypot(bx - ax, bz - az), steps = Math.round(len / 2.4), a = Math.atan2(bx - ax, bz - az);
        for (let i = 0; i <= steps; i++) add(P(new THREE.BoxGeometry(0.16, 1, 0.16), 0x6a5236, [ax + (bx - ax) * i / steps, 0.5, az + (bz - az) * i / steps]));
        for (const y of [0.45, 0.85]) add(P(new THREE.BoxGeometry(0.07, 0.1, len), 0x7d6342, [(ax + bx) / 2, y, (az + bz) / 2], { r: [0, a, 0] }));
      }
      // the road along the bottom, with its dashes
      add(P(new THREE.BoxGeometry(80, 0.02, 3.2), 0x2a2a2c, [0, 0.01, FZ + 3.2]));
      for (let i = -16; i <= 16; i++) add(P(new THREE.BoxGeometry(1.2, 0.03, 0.14), 0xd8c86a, [i * 2.5, 0.02, FZ + 3.2]));
      // the barn (red, a big white X on its doors), and the silo
      add(P(new THREE.BoxGeometry(4.4, 2.6, 3.4), 0x8a2a22, [-11.1, 1.3, -5.4]), P(new THREE.CylinderGeometry(2.05, 2.05, 4.7, 3), 0x3a3a3e, [-11.1, 3.05, -5.4], { r: [0, 0, PI / 2], s: [0.62, 1, 0.95] }), P(new THREE.BoxGeometry(4.8, 0.1, 0.12), 0x6a6a6e, [-11.1, 4.32, -5.4]));
      for (const s of [-1, 1]) add(P(new THREE.BoxGeometry(0.12, 2.3, 0.12), 0xf2efe6, [-8.86, 1.2, -5.4 + s * 0.02], { r: [s * 0.55, 0, 0] }));
      add(P(new THREE.BoxGeometry(0.1, 2.2, 1.9), 0x6a1e18, [-8.88, 1.1, -5.4]), P(new THREE.BoxGeometry(0.4, 0.4, 0.06), 0xfff2a8, [-11.1, 2.1, -3.68]));
      add(P(new THREE.CylinderGeometry(0.85, 0.85, 4.4, 14), 0xb8bcc0, [-7.4, 2.2, -6.9]), P(new THREE.SphereGeometry(0.86, 14, 8, 0, PI * 2, 0, PI / 2), 0x8e9296, [-7.4, 4.4, -6.9]));
      // the pond: a dark disc with reeds
      add(P(new THREE.CylinderGeometry(2.6, 2.6, 0.04, 28), 0x27404e, [10, 0.02, 4.6], { s: [1, 1, 0.8] }), P(new THREE.CylinderGeometry(1.7, 1.7, 0.05, 20), 0x27404e, [11.4, 0.02, 5.6]));
      for (let i = 0; i < 16; i++) { const a = rnd() * PI * 2; add(P(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 4), 0x4a6a2a, [10 + Math.cos(a) * 2.7, 0.3, 4.6 + Math.sin(a) * 2.2])); }
      // the windmill tower
      for (const s of [-1, 1]) for (const t of [-1, 1]) add(P(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 4), 0x9a9a9a, [11.8 + s * 0.35, 2.5, -6 + t * 0.35], { r: [t * 0.08, 0, -s * 0.08] }));
      // the tractor, hay bales, the trough, the scarecrow
      add(P(new THREE.BoxGeometry(1.2, 0.9, 2), 0x2f7a2f, [-11.4, 0.95, 5.4]), P(new THREE.BoxGeometry(0.9, 0.9, 0.9), 0x2f7a2f, [-11.4, 1.8, 5.0]), P(new THREE.CylinderGeometry(0.7, 0.7, 0.4, 14), 0x1a1a1a, [-12.05, 0.7, 4.9], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.7, 0.7, 0.4, 14), 0x1a1a1a, [-10.75, 0.7, 4.9], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), 0x1a1a1a, [-12, 0.42, 6.2], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), 0x1a1a1a, [-10.8, 0.42, 6.2], { r: [0, 0, PI / 2] }));
      for (const [bx, bz, r] of [[2.4, -5.4, 0.3], [3.7, -5.9, -0.4], [3.1, -4.7, 1.2]]) add(P(new THREE.CylinderGeometry(0.72, 0.72, 1.3, 16), 0xd4b25a, [bx, 0.72, bz], { r: [0, r, PI / 2] }));
      add(P(new THREE.BoxGeometry(2.2, 0.5, 0.6), 0x8a8e92, [-2.2, 0.25, 3.8]), P(new THREE.BoxGeometry(2, 0.05, 0.45), 0x2a4a6a, [-2.2, 0.48, 3.8]));
      add(P(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), 0x6a5236, [4.6, 1.1, 5.6]), P(new THREE.BoxGeometry(1.6, 0.08, 0.08), 0x6a5236, [4.6, 1.7, 5.6]), P(new THREE.SphereGeometry(0.24, 10, 8), 0xd4b25a, [4.6, 2.3, 5.6]), P(new THREE.ConeGeometry(0.4, 0.35, 10), 0x6a4a2a, [4.6, 2.55, 5.6]), P(new THREE.BoxGeometry(0.6, 0.7, 0.3), 0x5a6aa0, [4.6, 1.55, 5.6]));
      // the farmhouse past the fence, with a lit window, and dark trees all round
      add(P(new THREE.BoxGeometry(4, 2.4, 3), 0xd8d2c2, [-6, 1.2, -FZ - 3.6]), P(new THREE.CylinderGeometry(0.01, 2.9, 1.5, 4), 0x4a3a3a, [-6, 3.15, -FZ - 3.6], { r: [0, PI / 4, 0], s: [1, 1, 0.78] }), P(new THREE.BoxGeometry(0.7, 0.6, 0.05), 0xfff0a0, [-5, 1.4, -FZ - 2.08]));
      for (let i = 0; i < 64; i++) {
        const side = i % 4, t = rnd() * 2 - 1, d = 2.5 + rnd() * 6; let tx2, tz2;
        if (side === 0) { tx2 = t * 34; tz2 = -FZ - d - (Math.abs(tx2 + 6) < 4 ? 5 : 0); } else if (side === 1) { tx2 = t * 34; tz2 = FZ + 5.5 + d; } else { tx2 = (side === 2 ? -1 : 1) * (FX + d); tz2 = t * 16; }
        const s = 0.9 + rnd() * 0.9; add(P(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 0.9 * s, 5), 0x3a2a1c, [tx2, 0.45 * s, tz2]), P(new THREE.ConeGeometry(1.1 * s, 2.6 * s, 7), 0x163a20, [tx2, 2 * s, tz2]));
      }
      bake(farm, [], { shadows: false }); scene.add(farm);
    }
    const blades = new THREE.Group(); { const b = new THREE.Group(); for (let i = 0; i < 4; i++) b.add(P(new THREE.BoxGeometry(0.22, 1.7, 0.04), 0xb0b0b0, [0, 0.85, 0], { r: [0, 0, 0] })); b.children.forEach((m, i) => { m.rotation.z = i * PI / 2; m.position.set(Math.sin(-i * PI / 2) * 0.85, Math.cos(i * PI / 2) * 0.85, 0); }); bake(b, [], { shadows: false }); blades.add(b); blades.position.set(11.8, 5.2, -5.55); scene.add(blades); }

    // ----- the herd: every cow from twelve InstancedMeshes -----
    const total = Math.min(30, 14 + Math.max(1, n - 1) * 2);
    const mat = keep(new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const PARTS = {}; // name -> { mesh, per }
    const part = (name, geo, per, color) => { const m = new THREE.InstancedMesh(keep(geo), color != null ? keep(new THREE.MeshLambertMaterial({ color })) : mat, total * per); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); PARTS[name] = { m, per }; return m; };
    const rbox = (x, y, z) => { const g = new THREE.BoxGeometry(x, y, z, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 0.9 + 0.1 * Math.cos(v.y / y * PI); p.setXYZ(i, v.x * k, v.y, v.z * (0.94 + 0.06 * Math.cos(v.x / x * PI))); } g.computeVertexNormals(); return g; };
    const torso = () => { const g = new THREE.CapsuleGeometry(0.33, 0.72, 6, 12); g.rotateX(PI / 2); g.scale(1.05, 0.95, 1); return g; };
    part('body', torso(), 1); { const g = new THREE.CylinderGeometry(0.35, 0.35, 0.4, 14); g.rotateX(PI / 2); g.scale(1.05, 0.96, 1); part('belt', g, 1); } part('spot', new THREE.SphereGeometry(0.2, 10, 6), 4);
    part('head', rbox(0.42, 0.4, 0.5), 1); part('patch', new THREE.BoxGeometry(0.2, 0.4, 0.3), 1); part('muzzle', rbox(0.34, 0.24, 0.2), 1, 0xf0b4a8);
    part('ear', new THREE.BoxGeometry(0.2, 0.06, 0.11), 2); part('horn', new THREE.ConeGeometry(0.05, 0.26, 6), 2, 0xeee3c2); part('bell', new THREE.SphereGeometry(0.1, 8, 6), 1, 0xe2b83a);
    part('leg', new THREE.BoxGeometry(0.15, 0.56, 0.15), 4); part('tail', new THREE.BoxGeometry(0.06, 0.56, 0.06), 1);
    const shadowM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
    const shadows = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.62, 16)), shadowM, total); shadows.frustumCulled = false; shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shadows);

    // every cow gets a different look: 4 coats x 4 markings x 3 extras = 48, never two the same
    const combos = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let e = 0; e < 3; e++) combos.push([a, b, e]);
    const cows = [];
    for (let i = 0; i < total; i++) cows.push({ i, x: 0, z: 0, h: 0, v: 0, g: 0, look: 0, wantH: 0, wantV: 0, wantG: 0, coat: 0, mark: 0, extra: 0, F: null, gone: false, y: 0, vy: 0, spin: 0, lift: 0, walkP: rnd() * 10, tailP: rnd() * 10, aiT: 0, mode: 'graze', dx: 0, dz: 0, spook: 0, freeze: 0, trot: 0, susp: 0, spots: [0, 1, 2, 3].map(() => [(rnd() - 0.5) * 0.42, (rnd() - 0.5) * 0.9, 0.7 + rnd() * 0.5]) });
    const L_DOWN = new THREE.Matrix4().makeTranslation(0, -0.28, 0);
    const desc = c => { const co = COATS[c.coat], other = co.dark ? 'WHITE' : 'BLACK'; return [co.n, MARKS[c.mark] === 'PLAIN' ? 'NO MARKS' : `${other} ${MARKS[c.mark]}`, EXTRAS[c.extra] === 'NONE' ? 'NOTHING ON' : EXTRAS[c.extra]].join(' · '); };
    const tmpC = new THREE.Color();
    function paintCows() {
      for (const c of cows) {
        const co = COATS[c.coat], other = co.dark ? 0xf2eee6 : 0x1e1e20;
        PARTS.body.m.setColorAt(c.i, tmpC.set(co.c)); PARTS.head.m.setColorAt(c.i, tmpC.set(co.c)); PARTS.belt.m.setColorAt(c.i, tmpC.set(other)); PARTS.patch.m.setColorAt(c.i, tmpC.set(other));
        for (let k = 0; k < 4; k++) PARTS.spot.m.setColorAt(c.i * 4 + k, tmpC.set(other));
        for (let k = 0; k < 2; k++) PARTS.ear.m.setColorAt(c.i * 2 + k, tmpC.set(co.c));
        for (let k = 0; k < 4; k++) PARTS.leg.m.setColorAt(c.i * 4 + k, tmpC.set(co.c).multiplyScalar(0.7));
        PARTS.tail.m.setColorAt(c.i, tmpC.set(co.c));
      }
      for (const k of ['body', 'head', 'belt', 'patch', 'spot', 'ear', 'leg', 'tail']) PARTS[k].m.instanceColor.needsUpdate = true;
    }
    // matrices: cow -> parts
    const M = new THREE.Matrix4(), H = new THREE.Matrix4(), T = new THREE.Matrix4(), R = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    const local = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    for (const c of cows) c.spotM = c.spots.map(s => local(s[0], 1.15, s[1], 0, s[2], 0, 1.05, 0.32, 1.35));
    const L_BODY = local(0, 0.88, 0), L_BELT = local(0, 0.88, 0.04), L_MUZ = local(0, -0.06, 0.31), L_PATCH = local(0.1, 0.01, 0.04), L_BELL = local(0, 0.6, 0.62);
    const L_EAR = [local(-0.26, 0.1, -0.1, 0, 0, 0.3), local(0.26, 0.1, -0.1, 0, 0, -0.3)], L_HORN = [local(-0.15, 0.26, -0.1, 0, 0, 0.5), local(0.15, 0.26, -0.1, 0, 0, -0.5)];
    const LEGS = [[-0.21, 0.5], [0.21, 0.5], [-0.21, -0.48], [0.21, -0.48]];
    const set = (name, idx, m, show = true) => PARTS[name].m.setMatrixAt(idx, show ? m : Z);
    function drawCow(c, t) {
      const i = c.i, show = !c.gone;
      if (!show) { for (const k in PARTS) for (let j = 0; j < PARTS[k].per; j++) PARTS[k].m.setMatrixAt(i * PARTS[k].per + j, Z); shadows.setMatrixAt(i, Z); return; }
      const moving = Math.min(1, c.v / 1.2), sw = Math.sin(c.walkP) * 0.55 * moving, lifted = c.y > 0.02;
      const bob = Math.abs(Math.sin(c.walkP)) * 0.04 * moving;
      e3.set(lifted ? Math.sin(t * 3 + i) * 0.25 : 0, c.h + c.spin, lifted ? Math.cos(t * 2.3 + i) * 0.2 : 0); q.setFromEuler(e3);
      M.compose(v3.set(c.x, c.y + bob, c.z), q, s3.set(1.3, 1.3, 1.3));
      set('body', i, T.multiplyMatrices(M, L_BODY)); set('belt', i, T.multiplyMatrices(M, L_BELT), MARKS[c.mark] === 'BELT');
      for (let k = 0; k < 4; k++) { set('spot', i * 4 + k, T.multiplyMatrices(M, c.spotM[k]), MARKS[c.mark] === 'SPOTS'); }
      set('bell', i, T.multiplyMatrices(M, L_BELL), EXTRAS[c.extra] === 'BELL');
      // the head goes down to graze and turns to look around
      const g = c.g; H.multiplyMatrices(M, R.compose(v3.set(0, 1.06 - g * 0.46, 0.8 + g * 0.1), q.setFromEuler(e3.set(g * 0.95 + (lifted ? -0.5 : 0), c.look * (1 - g), 0)), s3.set(1, 1, 1)));
      set('head', i, H); set('muzzle', i, T.multiplyMatrices(H, L_MUZ)); set('patch', i, T.multiplyMatrices(H, L_PATCH), MARKS[c.mark] === 'PATCH');
      for (let k = 0; k < 2; k++) { set('ear', i * 2 + k, T.multiplyMatrices(H, L_EAR[k])); set('horn', i * 2 + k, T.multiplyMatrices(H, L_HORN[k]), EXTRAS[c.extra] === 'HORNS'); }
      for (let k = 0; k < 4; k++) { const [lx, lz] = LEGS[k], a = lifted ? Math.sin(t * 14 + k * 1.7) * 0.6 : (k === 0 || k === 3 ? sw : -sw); set('leg', i * 4 + k, T.multiplyMatrices(M, R.compose(v3.set(lx, 0.56, lz), q.setFromEuler(e3.set(a, 0, 0)), s3.set(1, 1, 1))).multiply(L_DOWN)); }
      set('tail', i, T.multiplyMatrices(M, R.compose(v3.set(0, 1.08, -0.68), q.setFromEuler(e3.set(0.28, 0, Math.sin(c.tailP) * 0.45)), s3.set(1, 1, 1))).multiply(L_DOWN));
      const sh = Math.max(0.15, 1 - c.y / 9); shadows.setMatrixAt(i, M.compose(v3.set(c.x, 0.03, c.z), q.setFromEuler(e3.set(-PI / 2, 0, -c.h)), s3.set(sh * 0.9, sh * 1.35, 1)));
    }

    // ----- the saucer: its reticle on the ground, its searchlight, its beam -----
    const ufo = { x: 0, z: 0, vx: 0, vz: 0, on: false, lock: 0 };
    const retM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })), ret = new THREE.Group();
    { const gs = [new THREE.RingGeometry(BEAM_R, BEAM_R + 0.09, 40)]; for (let k = 0; k < 4; k++) { const g = new THREE.PlaneGeometry(0.09, 0.55); g.translate(0, BEAM_R + 0.45, 0); g.rotateZ(k * PI / 2); gs.push(g); } gs.push(new THREE.CircleGeometry(0.07, 10)); const g = keep(mergeGeometries(gs)); gs.forEach(x => x.dispose()); const m = new THREE.Mesh(g, retM); m.rotation.x = -PI / 2; ret.add(m); ret.position.y = 0.06; scene.add(ret); ret.visible = false; }
    const chargeM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })), charge = new THREE.Mesh(keep(new THREE.RingGeometry(0.92, 1, 40)), chargeM); charge.rotation.x = -PI / 2; charge.position.y = 0.07; scene.add(charge);
    const spot = new THREE.SpotLight(0xffffff, 0, 0, 0.16, 0.55, 0); spot.position.set(0, 22, 0); scene.add(spot, spot.target);
    const beamM = keep(new THREE.MeshBasicMaterial({ color: 0xe8ffe0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const beamMesh = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.35, BEAM_R + 0.2, UFO_H, 28, 1, true)), beamM); beamMesh.position.y = UFO_H / 2; scene.add(beamMesh);
    const RISE = 6, riseM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), riseMesh = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.9, 1, 32)), riseM, RISE); riseMesh.frustumCulled = false; riseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(riseMesh);
    const poolM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), pool = new THREE.Mesh(keep(new THREE.CircleGeometry(BEAM_R + 0.35, 32)), poolM); pool.rotation.x = -PI / 2; pool.position.y = 0.05; scene.add(pool);

    // the motion sensor: anything that runs gets a ping ring (real cows run when scared, people run when they panic)
    const PINGS = 10, pingM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const pingMesh = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.66, 1, 32)), pingM, PINGS); pingMesh.frustumCulled = false; pingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(pingMesh);
    const pings = Array.from({ length: PINGS }, () => ({ x: 0, z: 0, t: 9 })); let pingI = 0;
    for (let k = 0; k < PINGS; k++) { pingMesh.setMatrixAt(k, Z); pingMesh.setColorAt(k, tmpC.set(0)); }
    const ping = c => { const p = pings[pingI++ % PINGS]; p.x = c.x; p.z = c.z; p.t = 0; };
    function drawPings(dt) {
      for (let k = 0; k < PINGS; k++) { const p = pings[k]; p.t += dt; if (p.t > 0.9) { pingMesh.setMatrixAt(k, Z); continue; } const r = 0.5 + p.t * 1.1; pingMesh.setMatrixAt(k, M.compose(v3.set(p.x, 0.08, p.z), q.setFromEuler(e3.set(-PI / 2, 0, 0)), s3.set(r, r, r))); pingMesh.setColorAt(k, tmpC.setRGB(0.8, 0.28, 0.24).multiplyScalar(1 - p.t / 0.9)); }
      pingMesh.instanceMatrix.needsUpdate = true; pingMesh.instanceColor.needsUpdate = true;
    }

    // ----- the players -----
    const F = players.map(seat => ({ seat, cow: null, role: 'cow', caught: 0, survived: 0, catches: 0, wasted: 0, baits: 0, escapes: 0, take: 0, roundTake: 0, mash: 0, lastMove: 0, zone: '', hint: '' }));
    const order = shuffle(players.map((_, i) => i), rnd);
    let T0 = 0, phase = 'intro', pt = 0, round = 0, tR = 0, pilot = null, beams = 0, beam = null, cool = 0, stirT = 0, herd = { x: 0, z: 0, t: 0 }, lastBeep = 99, shake = 0, camX = 0, camZ = 0, aiTgt = null, aiRe = 0, sinceBeam = 0;
    const hiders = () => F.filter(f => f !== pilot);
    const BEAMS = () => Math.max(2, Math.min(ctx.opt('abbeams', 5), hiders().length + 2));

    // ----- the HUD: the saucer's porthole, its scanner readouts -----
    hud.innerHTML = `<div class="ab-scan"></div><div class="ab-port"></div>
      <div class="ab-top"><span class="ab-pilot"></span><span class="ab-pass"></span><span class="ab-clock">1:00</span></div>
      <div class="ab-beams"><span>BEAMS</span><b></b></div><div class="ab-spec">HUMANS FOUND <b>0</b>/<i>0</i></div>
      <div class="ab-coord"></div><div class="ab-lock">LOCKING</div><div class="ab-card"></div><div class="ab-log"></div><div class="ab-roster"></div><div class="ab-moos"></div><div class="ab-flash"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { pilot: $('.ab-pilot'), pass: $('.ab-pass'), clock: $('.ab-clock'), beams: $('.ab-beams b'), spec: $('.ab-spec b'), specN: $('.ab-spec i'), coord: $('.ab-coord'), lock: $('.ab-lock'), card: $('.ab-card'), log: $('.ab-log'), roster: $('.ab-roster'), moos: $('.ab-moos') };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let logT = 0; const log = (t, hot) => { el.log.textContent = '> ' + t; el.log.className = 'ab-log pop' + (hot ? ' hot' : ''); void el.log.offsetWidth; logT = 3.2; };
    let cardT = 0; const card = (big, small, color, kind) => { el.card.innerHTML = `<b style="color:${color || '#9DFF5A'}">${esc(big)}</b><small>${esc(small || '')}</small>`; el.card.className = 'ab-card on ' + (kind || ''); cardT = TEST ? 0.8 : 2.4; };
    const paintBeams = () => { el.beams.innerHTML = Array.from({ length: BEAMS() }, (_, k) => `<i class="${k < beams ? 'on' : ''}"></i>`).join(''); };
    const paintRoster = () => { el.roster.innerHTML = hiders().map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.role === 'bait' ? 'out' : ''}">${esc(f.seat.name)}<b>${f.role === 'bait' ? ' PROBED' : ''}</b></span>`).join(''); };
    const paintSpec = () => { const h = hiders(); el.spec.textContent = h.filter(f => f.role === 'bait').length; el.specN.textContent = h.length; };
    // a few MOO labels floating over real cows
    const mooEls = [0, 1, 2].map(() => { const d = document.createElement('div'); d.className = 'ab-moo'; d.textContent = 'MOO'; el.moos.appendChild(d); return { d, c: null, t: 0 }; });
    const sayMoo = c => { const m = mooEls.find(m => m.t <= 0); if (!m) return; m.c = c; m.t = 1.4; m.d.textContent = pickOf(['MOO', 'MOOO', 'mrrRRUH', 'MOO?']); m.d.classList.remove('pop'); void m.d.offsetWidth; m.d.classList.add('pop'); moo(0.035); };

    const G = {
      scene, camera, done: false, results: [], headline: '', F, cows, ufo,
      get phase() { return phase; }, get round() { return round; }, get beams() { return beams; }, get beam() { return beam; }, get pilot() { return pilot ? F.indexOf(pilot) : -1; }, get tR() { return tR; }, get ready() { return phase === 'hunt' && !beam && cool <= 0 && beams > 0; },
      cowOf: i => F[i].cow, place(i, x, z) { const c = F[i].cow; if (c) { c.x = x; c.z = z; c.v = 0; } }, aim(x, z) { ufo.x = x; ufo.z = z; ufo.vx = ufo.vz = 0; }, fire: () => fire(), skip() { tR = LIMIT; },
    };

    // ----- screens -----
    const cowScreen = f => {
      const bait = f.role === 'bait', d = desc(f.cow);
      ctx.screen(f.seat, { kind: 'stick', hint: (bait ? 'BAIT: ' : 'YOU: ') + d, buttons: [{ label: 'GRAZE', sub: 'head down' }] });
      ctx.status(f.seat, { msg: bait ? 'PROBED. NOW WASTE HIS BEAMS.' : 'HIDE. YOU ARE A COW.' }); f.zone = '';
    };
    const pilotScreen = () => { if (!pilot) return; ctx.screen(pilot.seat, { kind: 'stick', hint: 'Fly the saucer', buttons: [{ label: 'BEAM', sub: `${beams} left` }] }); ctx.status(pilot.seat, { msg: 'PILOT · FIND THE HUMANS' }); };
    function zoneOf(c) {
      let best = null, bd = 1e9; for (const l of LANDMARKS) { const d = Math.hypot(l.x - c.x, l.z - c.z); if (d < bd) { bd = d; best = l; } }
      const side = (c.z < -3 ? 'TOP' : c.z > 3 ? 'BOTTOM' : 'MIDDLE') + (c.x < -5 ? ' LEFT' : c.x > 5 ? ' RIGHT' : '');
      return bd < 4.2 ? `NEAR ${best.n}` : `${side === 'MIDDLE' ? 'THE MIDDLE' : side} OF THE FIELD`;
    }

    // ----- rounds -----
    function freeSpot() {
      for (let k = 0; k < 200; k++) {
        const x = herd.x + (rnd() - 0.5) * 18, z = herd.z + (rnd() - 0.5) * 11;
        if (Math.abs(x) > FX - 1.2 || Math.abs(z) > FZ - 1.2) continue;
        if (SOLID.some(s => Math.hypot(s.x - x, s.z - z) < s.r + CR + 0.2)) continue;
        if (cows.some(c => !c.gone && c.x !== undefined && c.placed && Math.hypot(c.x - x, c.z - z) < 1.35)) continue;
        return [x, z];
      }
      return [(rnd() - 0.5) * 20, (rnd() - 0.5) * 10];
    }
    function startRound() {
      hud.classList.remove('ab-hot'); round++; phase = 'intro'; pt = INTRO; tR = 0; beam = null; cool = 0; stirT = 14 + rnd() * 5; lastBeep = 99; aiTgt = null; sinceBeam = 0;
      pilot = n === 1 ? null : F[order[(round - 1) % n]];
      for (const f of F) { f.role = f === pilot ? 'pilot' : 'cow'; f.cow = null; f.roundTake = 0; f.mash = 0; }
      const hs = HERD_SPOTS[Math.floor(rnd() * HERD_SPOTS.length)]; herd = { x: hs[0], z: hs[1], t: 16 };
      const looks = shuffle(combos, rnd);
      for (const c of cows) { c.placed = false; }
      for (const c of cows) {
        const [a, b, e] = looks[c.i]; Object.assign(c, { coat: a, mark: b, extra: e, F: null, gone: false, y: 0, vy: 0, spin: 0, lift: 0, v: 0, g: 0, look: 0, ox: (rnd() - 0.5) * 16, oz: (rnd() - 0.5) * 10, spook: 0, freeze: 0, trot: 0, susp: 0, mode: 'walk', aiT: rnd() * 1.5 });
        const [x, z] = freeSpot(); c.x = x; c.z = z; c.h = rnd() * PI * 2; c.wantH = c.h; c.placed = true; c.dx = x; c.dz = z;
      }
      paintCows();
      const free = shuffle(cows, rnd); let k = 0;
      for (const f of F) if (f !== pilot) { f.cow = free[k++]; f.cow.F = f; f.lastMove = 0; }
      beams = BEAMS(); ufo.x = 0; ufo.z = 0; ufo.vx = ufo.vz = 0; ufo.on = false; ufo.lock = 0;
      for (const f of F) { if (f === pilot) pilotScreen(); else { cowScreen(f); ctx.vibrate(f.seat, 120); } }
      el.pilot.innerHTML = pilot ? `PILOT <b style="color:${ctx.color(pilot.seat)}">${esc(pilot.seat.name)}</b>` : 'PILOT <b>AUTOPILOT</b>';
      el.pass.textContent = `PASS ${round}/${ROUNDS}`; paintBeams(); paintRoster(); paintSpec(); el.card.className = 'ab-card';
      ctx.banner(`PASS ${round}`, pilot ? `${pilot.seat.name} is flying the saucer · everyone else: find your cow` : 'the saucer is on autopilot · find your cow', TEST ? 0.8 : 3.2);
      log('INCOMING. THE HERD IS RESTLESS.'); ctx.sfx(ctx.hasSound('ab-hatch') ? 'ab-hatch' : 'ding', 0.6);
    }
    function endRound(why) {
      phase = 'over'; pt = TEST ? 1.5 : 4.2; hud.classList.remove('ab-hot'); beam = null; ufo.on = false;
      const hid = hiders(), free = hid.filter(f => f.role !== 'bait');
      for (const f of free) f.survived++;
      if (pilot) pilot.take += Math.min(3, pilot.roundTake);
      ctx.banner(free.length ? (free.length === hid.length ? 'NOBODY GOT TAKEN' : free.length > 2 ? `${free.length} STAYED COWS` : `${free.map(f => f.seat.name).join(' & ')} STAYED ${free.length > 1 ? 'COWS' : 'A COW'}`) : 'EVERY HUMAN TAKEN', why, pt);
      ctx.sfx(ctx.hasSound('ab-win') ? 'ab-win' : 'ding', 0.8);
      const pts = f => f.catches + f.survived + f.baits;
      el.card.innerHTML = `<b>MISSION LOG</b>${[...F].sort((a, b) => pts(b) - pts(a)).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${pts(f)}</em></p>`).join('')}`; el.card.className = 'ab-card on board'; cardT = pt;
      for (const f of F) {
        const body = f === pilot ? `${pilot.catches} found so far. ${f.roundTake ? `${Math.min(3, f.roundTake)} real cow${f.roundTake === 1 ? '' : 's'}: drink.` : 'No real cows. Nice.'}` : f.role === 'bait' ? 'You got probed. Drink.' : 'Still a cow. Moo.';
        ctx.screen(f.seat, { kind: 'wait', title: f === pilot ? 'Saucer landed' : f.role === 'bait' ? 'Probed' : 'You made it', body });
      }
      for (const c of cows) { c.spook = 0; }
    }
    function finish() {
      const score = f => f.catches + f.survived + f.baits;
      const best = Math.max(...F.map(score)), top = F.filter(f => score(f) === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.catches ? `beamed up ${f.catches}` : '', f.survived ? `hid ${f.survived}×` : '', f.caught ? `taken ${f.caught}×` : '', f.baits ? `bait ${f.baits}×` : ''].filter(Boolean).join(' · ') || 'a cow' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'win' : 'wins'} the field` : 'The cows win';
      G.done = true;
    }

    // ----- the beam -----
    function fire() {
      if (phase !== 'hunt' || beams <= 0 || beam || cool > 0) return false;
      beams--; paintBeams(); pilotScreen(); sinceBeam = 0;
      beam = { st: 'charge', t: 0, x: ufo.x, z: ufo.z, cow: null };
      el.lock.classList.add('on'); ctx.sfx(ctx.hasSound('ab-scan') ? 'ab-scan' : 'buzz', 0.5); ctx.tone({ type: 'sine', f0: 220, f1: 880, dur: CHARGE_T, vol: 0.1 });
      // the herd notices: real cows near the light startle (some bolt, some freeze), after a moment's thought
      for (const c of cows) { if (c.gone || c.F) continue; const d = Math.hypot(c.x - beam.x, c.z - beam.z); if (d < 4.6) { if (rnd() < 0.35) c.freeze = 1.2 + rnd(); else { c.spook = 1.4 + rnd() * 1.2; c.freeze = 0.15 + rnd() * 0.6; c.dx = c.x - beam.x; c.dz = c.z - beam.z; } } }
      return true;
    }
    function stepBeam(dt) {
      if (!beam) return; beam.t += dt;
      if (beam.st === 'charge') {
        const k = Math.min(1, beam.t / CHARGE_T); charge.position.set(beam.x, 0.07, beam.z); charge.scale.setScalar(3.2 - k * (3.2 - BEAM_R)); chargeM.opacity = 0.4 + k * 0.6;
        if (beam.t >= CHARGE_T) {
          chargeM.opacity = 0; el.lock.classList.remove('on');
          let best = null, bd = BEAM_R + 0.25; for (const c of cows) { if (c.gone || c.y > 0) continue; const d = Math.hypot(c.x - beam.x, c.z - beam.z); if (d < bd) { bd = d; best = c; } }
          ctx.sfx(ctx.hasSound('ab-beam') ? 'ab-beam' : 'buzz', 0.8); shake = 0.25;
          if (!best) { beam.st = 'miss'; beam.t = 0; log(pickOf(SAY.miss)); }
          else { beam.st = 'lift'; beam.t = 0; beam.cow = best; best.lift = 0; best.v = 0; if (best.F) { best.F.mash = 0; ctx.screen(best.F.seat, { kind: 'stick', hint: 'YOU ARE GOING UP', buttons: [{ label: 'WRIGGLE!', sub: `mash it ×${WRIGGLE}` }] }); ctx.vibrate(best.F.seat, 400); } }
        }
      } else if (beam.st === 'miss') {
        if (beam.t > 0.7) { beam = null; cool = 0.8; }
      } else if (beam.st === 'lift') {
        const c = beam.cow, k = Math.min(1, beam.t / LIFT); c.y = (k * k * (3 - 2 * k)) * 9.5; c.spin += dt * (1.5 + k * 5); c.x += (beam.x - c.x) * Math.min(1, dt * 3); c.z += (beam.z - c.z) * Math.min(1, dt * 3);
        if (c.F && c.F.role !== 'bait' && c.F.mash >= WRIGGLE && k < 0.92) { // fell out!
          beam.st = 'drop'; beam.t = 0; c.vy = 0; c.F.escapes++; log(pickOf(SAY.free(c.F.seat.name)), true); ctx.vibrate(c.F.seat, 200); cowScreen(c.F);
          ctx.tone({ type: 'square', f0: 700, f1: 120, dur: 0.5, vol: 0.08 });
        } else if (beam.t >= LIFT) reveal(c);
      } else if (beam.st === 'drop') {
        const c = beam.cow; c.vy -= 30 * dt; c.y = Math.max(0, c.y + c.vy * dt); c.spin *= 0.9;
        if (c.y <= 0) { c.y = 0; c.spin = 0; shake = 0.4; ctx.sfx(ctx.hasSound('ab-thud') ? 'ab-thud' : 'thud', 0.9); for (const o of cows) if (!o.gone && !o.F && o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 4) { o.spook = 1.2 + rnd(); o.dx = o.x - c.x; o.dz = o.z - c.z; } beam = null; cool = 1; }
      } else if (beam.st === 'reveal') {
        if (beam.t > (TEST ? 0.5 : 1.3)) { beam = null; cool = 1; checkEnd(); }
      }
    }
    function reveal(c) {
      beam.st = 'reveal'; beam.t = 0; c.gone = true; c.y = 0; const f = c.F; shake = 0.35; { const fl = hud.querySelector('.ab-flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
      if (f && f.role === 'cow') {
        f.caught++; f.take++; f.role = 'bait'; if (pilot) pilot.catches++; c.F = null;
        log(pickOf(SAY.human(f.seat.name)), true); card('HUMAN', f.seat.name, ctx.color(f.seat), 'human'); ctx.sfx(ctx.hasSound('ab-hatch') ? 'ab-hatch' : 'ding', 0.8); ctx.tone({ type: 'square', f0: 520, f1: 1040, dur: 0.25, vol: 0.08 });
        // they come back down as BAIT inside some other real cow (nobody sees which)
        const spare = cows.filter(o => !o.gone && !o.F && o.y === 0); if (spare.length) { f.cow = spare[Math.floor(rnd() * spare.length)]; f.cow.F = f; cowScreen(f); ctx.vibrate(f.seat, 300); } else { f.cow = null; ctx.screen(f.seat, { kind: 'wait', title: 'Probed', body: 'You are on the ship now. Watch the big screen.' }); }
      } else if (f && f.role === 'bait') {
        f.baits++; if (pilot) { pilot.wasted++; pilot.roundTake++; } c.F = null; log(pickOf(SAY.bait(f.seat.name))); card('BAIT', `${f.seat.name} fooled the pilot`, ctx.color(f.seat), 'cow'); moo(0.08);
        const spare = cows.filter(o => !o.gone && !o.F && o.y === 0); if (spare.length) { f.cow = spare[Math.floor(rnd() * spare.length)]; f.cow.F = f; cowScreen(f); ctx.vibrate(f.seat, 300); } else f.cow = null;
      } else {
        if (pilot) { pilot.wasted++; pilot.roundTake++; } log(pickOf(SAY.cow)); card('COW', 'just a cow. the pilot drinks', '#EDF3EA', 'cow'); moo(0.09);
      }
      paintSpec(); paintRoster();
      if (pilot) { ctx.status(pilot.seat, { msg: `PILOT · ${pilot.catches} FOUND · ${pilot.roundTake} COW${pilot.roundTake === 1 ? '' : 'S'}` }); }
    }
    function checkEnd() {
      if (phase !== 'hunt') return;
      const left = hiders().filter(f => f.role === 'cow').length;
      if (!left) endRound('the saucer got every human');
      else if (beams <= 0 && !beam) endRound('out of beams: the saucer goes home');
    }

    // ----- cows: what a real cow does (and a bot in a costume, with the odd human slip) -----
    function cowAI(c, dt, bot) {
      if (c.freeze > 0) { c.freeze -= dt; c.wantV = 0; c.wantG = 0; return; }
      if (c.spook > 0) { c.spook -= dt; c.wantH = Math.atan2(c.dx, c.dz); c.wantV = TROT * 0.95; c.wantG = 0; return; }
      if ((c.aiT -= dt) <= 0) {
        const r = rnd(), calm = phase === 'hunt';
        if (r < (calm ? 0.5 : 0.25)) { c.mode = 'graze'; c.aiT = 2.5 + rnd() * 5; }
        else if (r < 0.88) { c.mode = 'walk'; c.aiT = 1.5 + rnd() * 3.5; c.dx = herd.x + c.ox + (rnd() - 0.5) * 3; c.dz = herd.z + c.oz + (rnd() - 0.5) * 2; c.spd = 0.55 + rnd() * 0.45; if (bot && rnd() < 0.06) c.trot = 0.8 + rnd() * 0.8; }
        else { c.mode = 'look'; c.aiT = 1 + rnd() * 2; c.lookTo = (rnd() - 0.5) * 1.6; if (rnd() < 0.18) sayMoo(c); }
      }
      if (c.mode === 'graze') { c.wantV = 0; c.wantG = 1; }
      else if (c.mode === 'look') { c.wantV = 0; c.wantG = 0; c.look += ((c.lookTo || 0) - c.look) * Math.min(1, dt * 2); }
      else { const dx = c.dx - c.x, dz = c.dz - c.z, d = Math.hypot(dx, dz); c.wantG = 0; if (d < 0.6) { c.mode = 'graze'; c.aiT = 2 + rnd() * 4; c.wantV = 0; } else { c.wantH = Math.atan2(dx, dz); c.wantV = c.trot > 0 ? TROT : c.spd || 0.8; } }
      if (c.trot > 0) c.trot -= dt;
    }
    function cowInput(f, dt) {
      const c = f.cow, k = ctx.ctl(f.seat), m = Math.min(1, Math.hypot(k.x, k.y)), graze = k.down(0);
      if (graze) { c.wantV = 0; c.wantG = 1; }
      else if (m > 0.15) { c.wantH = Math.atan2(k.x, -k.y); c.wantV = m > 0.9 ? TROT : WALK * Math.min(1, 0.35 + m * 0.75); c.wantG = 0; }
      else { c.wantV = 0; c.wantG = 0; }
      if (c.wantV > 0 && f.lastMove <= 0) { ctx.vibrate(f.seat, 35); f.lastMove = 1.4; } if (c.wantV > 0) f.lastMove -= dt; else f.lastMove = 0;
    }
    function moveCow(c, dt) {
      const turn = c.wantV > 1.6 ? 3.6 : 2.4, dh = ang(c.wantH - c.h);
      if (c.wantV > 0.05) c.h += Math.max(-turn * dt, Math.min(turn * dt, dh));
      const want = c.wantV * Math.max(0.15, Math.cos(Math.min(PI / 2, Math.abs(dh)))); // a cow turns before it walks
      c.v += (want - c.v) * Math.min(1, dt * (want > c.v ? 2.4 : 4)); if (c.v < 0.01) c.v = 0;
      c.g += ((c.wantG && c.v < 0.2 ? 1 : 0) - c.g) * Math.min(1, dt * 3.5); if (c.g > 0.05) c.look *= 1 - Math.min(1, dt * 3);
      c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt; c.walkP += dt * (c.v > 1.6 ? 9 : 5.6) * Math.min(1, c.v * 1.5); c.tailP += dt * (2 + c.v * 2);
      for (const s of SOLID) { const dx = c.x - s.x, dz = c.z - s.z, d = Math.hypot(dx, dz), mn = s.r + CR; if (d < mn && d > 1e-4) { c.x = s.x + dx / d * mn; c.z = s.z + dz / d * mn; } }
      c.x = Math.max(-FX + 0.8, Math.min(FX - 0.8, c.x)); c.z = Math.max(-FZ + 0.8, Math.min(FZ - 0.8, c.z));
    }

    // ----- the autopilot (no pilot or a bot pilot): it watches for cows that act human, and sometimes guesses -----
    function autopilot(dt) {
      for (const c of cows) { if (c.gone) continue; const odd = (c.v > 1.5 && c.spook <= 0 ? 2.2 : 0) + (c.F ? 0.08 : 0); c.susp = c.susp * Math.pow(0.85, dt) + odd * dt; }
      if ((aiRe -= dt) <= 0 || !aiTgt || aiTgt.gone) { aiRe = 2 + rnd() * 2; let best = null, bs = -1; for (const c of cows) { if (c.gone) continue; const s = c.susp + rnd() * 0.9; if (s > bs) { bs = s; best = c; } } aiTgt = best; }
      if (!aiTgt) return { x: 0, y: 0, press: false };
      const dx = aiTgt.x - ufo.x, dz = aiTgt.z - ufo.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(1, d / 2);
      return { x: dx / d * sp, y: -dz / d * sp, press: d < 0.5 && sinceBeam > (TEST ? 4 : 6.5) && tR > (TEST ? 1 : 4) };
    }

    const proj = new THREE.Vector3();
    function fitCam(dt) {
      const a = camera.aspect, tf = Math.tan(camera.fov * PI / 360), h = Math.max((FZ + 1.4) / tf, (FX + 1.4) / (tf * a));
      camX += (ufo.x * 0.1 - camX) * Math.min(1, dt * 2); camZ += (ufo.z * 0.08 - camZ) * Math.min(1, dt * 2);
      const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0, sz = shake > 0 ? (Math.random() - 0.5) * shake : 0;
      camera.position.set(camX + sx, h, camZ + h * 0.12 + sz); camera.lookAt(camX + sx * 0.5, 0, camZ + 0.6 + sz * 0.5);
    }
    G.resize = () => fitCam(1);

    G.update = dt => {
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt);
      blades.rotation.z += dt * 1.4;
      if ((logT -= dt) <= 0) el.log.classList.remove('pop');
      if ((cardT -= dt) <= 0) el.card.classList.remove('on');
      if (phase === 'intro') { if (pt <= 0) { phase = 'hunt'; ufo.on = true; ctx.banner('IT IS HERE', 'act natural', TEST ? 0.6 : 1.4); log('THE SAUCER IS OVERHEAD. ACT NATURAL.', true); ctx.tone({ type: 'sine', f0: 90, f1: 400, dur: 1.4, vol: 0.12 }); for (const c of cows) if (!c.F && rnd() < 0.5) { c.mode = 'graze'; c.aiT = 1 + rnd() * 3; } } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const hunting = phase === 'hunt';
      if (hunting) {
        tR += dt; sinceBeam += dt; cool -= dt;
        // the herd wanders to a new part of the field now and then, so whoever stands still ends up alone
        if ((herd.t -= dt) <= 0) { const hs = HERD_SPOTS[Math.floor(rnd() * HERD_SPOTS.length)]; herd = { x: hs[0], z: hs[1], t: 14 + rnd() * 8 }; }
        // a dog barks: the whole herd moves at once (cover for anyone who needs to go somewhere)
        if ((stirT -= dt) <= 0) { stirT = 15 + rnd() * 6; const s = pickOf(STIRS); log(`${s[0]}: ${s[1]}`, true); for (const c of cows) if (!c.F && !c.gone && c.y === 0) { c.mode = 'walk'; c.aiT = 2 + rnd() * 2; c.dx = herd.x + c.ox + (rnd() - 0.5) * 4; c.dz = herd.z + c.oz + (rnd() - 0.5) * 3; c.spd = 1.1 + rnd() * 0.5; c.freeze = rnd() * 0.4; if (rnd() < 0.25) sayMoo(c); } for (const f of hiders()) if (f.cow) ctx.vibrate(f.seat, 90); ctx.tone({ type: 'square', f0: 330, f1: 260, dur: 0.2, vol: 0.05 }); }
        const left = LIMIT - tR; if (left <= 10 && Math.ceil(left) !== lastBeep && left > 0) { if (lastBeep > 10) { log('THE MOTHERSHIP IS CALLING. 10 SECONDS.', true); hud.classList.add('ab-hot'); } lastBeep = Math.ceil(left); ctx.tone({ type: 'square', f0: 1200, f1: 1200, dur: 0.06, vol: 0.06 }); }
        if (tR >= LIMIT && !beam) endRound('time is up: the saucer goes home');
      }
      // the saucer
      if (ufo.on) {
        let sx = 0, sy = 0, press = false;
        if (!pilot || pilot.seat.bot) { const a = autopilot(dt); sx = a.x; sy = a.y; press = a.press; } else { const k = ctx.ctl(pilot.seat); sx = k.x; sy = k.y; press = k.pressed(0); }
        const lock = beam && beam.st !== 'miss'; const acc = lock ? 0 : 26, top = left10() ? 8.4 : 7;
        ufo.vx += (sx * top - ufo.vx) * Math.min(1, dt * (lock ? 8 : acc / top)); ufo.vz += (-sy * top - ufo.vz) * Math.min(1, dt * (lock ? 8 : acc / top));
        ufo.x = Math.max(-FX, Math.min(FX, ufo.x + ufo.vx * dt)); ufo.z = Math.max(-FZ, Math.min(FZ, ufo.z + ufo.vz * dt));
        if (press) fire();
      }
      stepBeam(dt);
      // the reticle and the searchlight follow the saucer; the beam stands where it was fired
      ret.visible = ufo.on; ret.position.set(ufo.x, 0.06, ufo.z); ret.rotation.y = T0 * 0.6; retM.opacity = beam ? 0.35 : 0.7 + Math.sin(T0 * 6) * 0.15;
      const sweep = phase === 'intro' && round > 0, sk = sweep ? Math.max(0, pt / INTRO) : 0, swx = sweep ? Math.sin(T0 * 1.7) * 10 * sk : 0, swz = sweep ? Math.cos(T0 * 1.1) * 5 * sk : 0;
      spot.intensity = ufo.on ? 2.6 : sweep ? 2.6 * (1 - sk * 0.4) : 0; spot.position.set(ufo.x + swx, 22, ufo.z + swz + 0.01); spot.target.position.set(ufo.x + swx, 0, ufo.z + swz);
      const bOn = beam && (beam.st === 'lift' || beam.st === 'reveal' || beam.st === 'miss') ? 1 : 0, bf = bOn ? Math.min(1, beam.t * 6) * (beam.st === 'reveal' ? Math.max(0, 1 - beam.t) : 1) : 0;
      if (beam) { beamMesh.position.set(beam.x, UFO_H / 2, beam.z); pool.position.set(beam.x, 0.05, beam.z); }
      beamM.opacity = bf * (0.32 + Math.sin(T0 * 30) * 0.06); poolM.opacity = bf * 0.5; beamMesh.rotation.y += dt * 2;
      riseM.opacity = bf * 0.7; for (let k = 0; k < RISE; k++) { const y = ((T0 * 4 + k * UFO_H / RISE) % UFO_H), w = BEAM_R + 0.2 - (BEAM_R - 0.15) * y / UFO_H; riseMesh.setMatrixAt(k, M.compose(v3.set(beam ? beam.x : 0, y, beam ? beam.z : 0), q.setFromEuler(e3.set(-PI / 2, 0, 0)), s3.set(w, w, w))); } riseMesh.instanceMatrix.needsUpdate = true;
      // the cows
      for (const f of F) if (f.cow && f.cow.F === f) { if (hunting || phase === 'intro') { if (f.seat.bot) cowAI(f.cow, dt, true); else if (!(beam && beam.cow === f.cow)) cowInput(f, dt); } }
      for (const c of cows) {
        if (c.gone) continue;
        const up = beam && beam.cow === c && beam.st !== 'reveal';
        if (up) { if (c.F && c.F.role === 'cow' && beam.st === 'lift') { const fl = c.F; if (fl.seat.bot) { if (rnd() < dt * 1.6) fl.mash++; } else if (ctx.ctl(fl.seat).pressed(0)) { fl.mash++; ctx.vibrate(fl.seat, 25); } } continue; }
        if (!c.F) { if (phase === 'over') { c.wantV = 0; c.wantG = 1; } else cowAI(c, dt, false); }
        if (!c.F && c.wantV > 0 && c.spook <= 0) { // a real cow does not walk into another cow: it stops and grazes instead
          const fx = Math.sin(c.wantH), fz = Math.cos(c.wantH);
          for (const o of cows) { if (o === c || o.gone || o.y > 0) continue; const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * fx + dz * fz; if (ahead > 0 && ahead < 1.9 && Math.abs(dx * fz - dz * fx) < 0.9) { c.wantV = 0; if (c.mode === 'walk') { c.mode = 'graze'; c.aiT = 1.5 + rnd() * 3; } break; } }
        }
        else if (phase === 'over') { c.wantV = 0; }
        moveCow(c, dt);
        if (phase === 'hunt' && c.v > 1.6 && (c.pingT = (c.pingT || 0) - dt) <= 0) { c.pingT = 0.8; ping(c); }
      }
      // cows push each other apart: each cow is two circles (front half, back half), since a cow is long
      for (const c of cows) { const fx = Math.sin(c.h) * 0.5, fz = Math.cos(c.h) * 0.5; c.px0 = c.x + fx; c.pz0 = c.z + fz; c.px1 = c.x - fx; c.pz1 = c.z - fz; }
      for (let i = 0; i < cows.length; i++) { const a = cows[i]; if (a.gone || a.y > 0) continue; for (let j = i + 1; j < cows.length; j++) { const b = cows[j]; if (b.gone || b.y > 0 || Math.abs(b.x - a.x) > 2.2 || Math.abs(b.z - a.z) > 2.2) continue;
        for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) { const dx = (w ? b.px1 : b.px0) - (u ? a.px1 : a.px0), dz = (w ? b.pz1 : b.pz0) - (u ? a.pz1 : a.pz0), d = Math.hypot(dx, dz); if (d < 0.86 && d > 1e-4) { const p = Math.min(0.04, (0.86 - d) / 2); a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } } } }
      for (const c of cows) drawCow(c, T0); drawPings(dt);
      for (const k in PARTS) PARTS[k].m.instanceMatrix.needsUpdate = true; shadows.instanceMatrix.needsUpdate = true;
      // phones: where your cow is, once a second (and only when it changes)
      if (Math.floor(T0 * 2) !== Math.floor((T0 - dt) * 2)) for (const f of F) { if (!f.cow || f === pilot || phase === 'over') continue; const z = zoneOf(f.cow); const flip = Math.floor(T0 / 3) % 2, msg = flip ? (f.role === 'bait' ? 'BAIT: ' : 'YOU: ') + desc(f.cow) : (f.role === 'bait' ? 'BAIT · ' : '') + z; if (msg !== f.zone) { f.zone = msg; ctx.status(f.seat, { msg }); } }
      // the HUD
      const left = Math.max(0, Math.ceil(hunting ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.clock.classList.toggle('hot', hunting && left <= 10);
      el.coord.textContent = `LAT ${(41.62 + ufo.z * 0.0013).toFixed(4)}  LON ${(-88.21 + ufo.x * 0.0013).toFixed(4)}  ALT ${phase === 'intro' ? Math.round(300 + Math.max(0, pt) * 900) : 300}M  SPECIMENS IN VIEW ${cows.filter(c => !c.gone).length}`;
      for (const m of mooEls) { if (m.t <= 0) continue; m.t -= dt; if (m.t <= 0 || !m.c || m.c.gone) { m.d.classList.remove('pop'); m.t = 0; continue; } proj.set(m.c.x, 2.2, m.c.z).project(camera); m.d.style.left = (proj.x * 50 + 50) + '%'; m.d.style.top = (-proj.y * 50 + 50) + '%'; }
      fitCam(dt);
    };
    const left10 = () => phase === 'hunt' && LIMIT - tR <= 10;
    G.dispose = () => { ctx.canvas.style.filter = ''; scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const k in PARTS) PARTS[k].m.dispose(); shadows.dispose(); pingMesh.dispose(); riseMesh.dispose(); for (const o of own) o.dispose && o.dispose(); };
    for (const c of cows) c.placed = false;
    startRound(); fitCam(1);
    return G;
  },
};
