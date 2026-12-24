// ---------- ABDUCTION: a saucer over a cow field at night, seen through its own green night-vision camera ----------
// One friend flies the saucer. Everyone else is a person in a cow costume, hiding in a herd of real cows.
// The pilot has a few beams. Beam up a friend: they drink. Beam up a real cow: the pilot drinks.
// Your phone tells you which cow is yours (its coat, its markings, what it wears, and what it stands near) and buzzes
// when you move. A cow has a belly to fill: GRAZE on fresh grass, walk on, graze again. The stick only ever walks; RUN is
// a button of its own, because running is what gives you away. A belly that fills is also the pilot's clue (the roster).
// The picture is one colour (night vision), so a cow's coat, markings and what it wears must read by light and shape alone.
// No physics engine: cows are circles. Every cow is drawn with a dozen InstancedMeshes (about 30 draw calls in all).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const hyp = (x, z) => Math.sqrt(x * x + z * z); // (Math.hypot makes garbage)
const PI = Math.PI, FX = 15, FZ = 8.6, CR = 0.7, WALK = 1.4, TROT = 3.4, BEAM_R = 1.2, LIFT_T = 2.1, CHARGE_T = 0.75, UFO_H = 15, WRIGGLE = 6;
const BITE_T = 1.7, FRESH = 1.9, BELLY = 4; // seconds of grazing to a mouthful, how far on the next one is, and how many fill a cow
const COATS = [{ n: 'BLACK', c: 0x24242a, o: 'WHITE' }, { n: 'GRAY', c: 0x5e5e62, o: 'WHITE' }, { n: 'WHITE', c: 0xe4e0d8, o: 'BLACK' }];
const MARKS = ['SPOTS', 'BELT', 'FACE', 'STRIPE', 'PLAIN'], EXTRAS = ['HAT', 'HORNS', 'COLLAR', 'NONE'];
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
  tags: ['One vs the rest', 'Hide in the herd', '3 rounds'],
  story: 'A UFO wants a person. You are all hiding in a cow herd, dressed as cows.',
  how: ['THE PILOT: fly over a cow and press BEAM to pull it up.', 'COWS: act real. Hold GRAZE to eat, then walk to fresh grass. RUN shows up on the UFO\'s sensor.', 'Beamed up? Mash WRIGGLE to fall out.', 'Caught? You are BAIT now. Make the pilot beam you again.'],
  phone: 'COW\nStick: walk\nGRAZE: eat (hold it)\nRUN: fast, but it shows\n\nPILOT\nStick: fly\nBEAM: pull up a cow',
  drinks: 'Beamed up: drink 1. The pilot drinks 1 for every wrong cow, 3 a round at most.',
  wins: 'Most points: not caught 1, full belly 1, friend beamed up 1, beam wasted as BAIT 1.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, LIFT = TEST ? 2.6 : LIFT_T;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? Math.max(1, ctx.opt('abr', 2)) : Math.max(1, Math.min(n, ctx.opt('abr', 3))), LIMIT = Math.max(10, ctx.opt('abt', 60)), INTRO = TEST ? 1.5 : 6.5;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a); scene.fog = new THREE.Fog(0x05070a, 60, 110);
    const camera = new THREE.PerspectiveCamera(21, innerWidth / innerHeight, 5, 160);
    scene.add(new THREE.HemisphereLight(0xc4cede, 0x2c3a24, 1.35));
    const moon = new THREE.DirectionalLight(0xdfe6f6, 1.7); moon.position.set(-10, 20, -8); scene.add(moon);
    const own = [], keep = o => { own.push(o); return o; };
    // the night-vision look: the whole picture goes green, grainy and a little blown out (the HUD sits on top, unfiltered)
    const NIGHT = 'grayscale(1) sepia(1) hue-rotate(52deg) saturate(2.6) brightness(1.18) contrast(1.12)', LAMP = 'sepia(.18) saturate(1.5) brightness(1.35)';
    ctx.canvas.style.filter = NIGHT;
    if (!TEST) for (const [nm, f] of [['ab-beam', 'kenney-scifi/forceField_000.ogg'], ['ab-scan', 'kenney-scifi/computerNoise_001.ogg'], ['ab-hatch', 'kenney-scifi/doorOpen_000.ogg'], ['ab-thud', 'kenney-impact/impactSoft_heavy_004.ogg'], ['ab-win', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const moo = (v = 0.06) => { ctx.tone({ type: 'sawtooth', f0: 150 + Math.random() * 40, f1: 105, dur: 0.75, vol: v }); ctx.tone({ type: 'triangle', f0: 118, f1: 86, dur: 0.8, vol: v * 0.8 }); };

    // ----- the farm: grass with mow stripes, a crop circle, a fence, a barn, a pond. The ground is painted, the rest is one mesh. -----
    {
      const CW = 2048, CH = 1204, U = CW / (FX * 2 + 1), px = x => (x + FX + 0.5) * U, pz = z => (z + FZ + 0.5) * U;
      const c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d');
      x.fillStyle = '#23401c'; x.fillRect(0, 0, CW, CH);
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#294a21' : '#213c1a'; x.fillRect(i * 128, 0, 128, CH); }
      for (let i = 0; i < 9000; i++) { const g = Math.random(); x.fillStyle = g < 0.5 ? '#1d3617' : g < 0.85 ? '#325829' : '#3c4a28'; x.fillRect(Math.random() * CW, Math.random() * CH, 2 + Math.random() * 3, 4 + Math.random() * 7); }
      const blot = (bx, bz, rx, rz, col, n = 5) => { x.fillStyle = col; for (let i = 0; i < n; i++) { const k = 1 - i / n; x.globalAlpha = 0.3; x.beginPath(); x.ellipse(px(bx), pz(bz), rx * U * (0.7 + k * 0.5), rz * U * (0.7 + k * 0.5), 0, 0, PI * 2); x.fill(); } x.globalAlpha = 1; };
      // worn dirt: the path from the barn door to the trough, the mud round the trough, the tractor's ruts, the pond's bank
      x.strokeStyle = '#7a6a4c'; x.lineCap = 'round'; for (const [w, a] of [[56, 0.25], [40, 0.35], [22, 0.4]]) { x.lineWidth = w; x.globalAlpha = a; x.beginPath(); x.moveTo(px(-8.9), pz(-5.4)); x.bezierCurveTo(px(-5.5), pz(-4.6), px(-6), pz(2.2), px(-2.6), pz(3.6)); x.stroke(); }
      x.lineWidth = 9; x.globalAlpha = 0.4; for (const o of [-0.6, 0.6]) { x.beginPath(); x.moveTo(px(-11.4 + o), pz(5)); x.bezierCurveTo(px(-11.4 + o), pz(1), px(-10.2 + o), pz(0), px(-9.4 + o), pz(-3)); x.stroke(); } x.globalAlpha = 1;
      blot(-2.2, 3.8, 1.9, 1.1, '#4e4430'); blot(10, 4.6, 3, 2.5, '#5a5038'); blot(11.4, 5.6, 2, 1.9, '#5a5038'); blot(3, -5.4, 1.9, 1.3, '#6a5c36');
      // the crop circle (they have been here before)
      x.strokeStyle = '#4b7a3a'; const ccx = px(3.9), ccz = pz(0.1); for (const [r, w] of [[160, 15], [114, 10], [58, 9]]) { x.lineWidth = w; x.beginPath(); x.arc(ccx, ccz, r, 0, PI * 2); x.stroke(); }
      x.lineWidth = 9; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, r = i % 2 ? 24 : 38; x.beginPath(); x.arc(ccx + Math.cos(a) * 222, ccz + Math.sin(a) * 222, r, 0, PI * 2); x.stroke(); x.beginPath(); x.moveTo(ccx + Math.cos(a) * 160, ccz + Math.sin(a) * 160); x.lineTo(ccx + Math.cos(a) * (222 - r), ccz + Math.sin(a) * (222 - r)); x.stroke(); }
      // what the moon throws on the grass, painted small and laid over big, so its edges are soft
      const s = document.createElement('canvas'); s.width = CW / 8; s.height = CH / 8; const y = s.getContext('2d'); y.scale(1 / 8, 1 / 8); y.fillStyle = '#060c08';
      const cast = (sx, sz, w, d, h) => { for (let k = 0; k <= 8; k++) y.fillRect(px(sx - w / 2 + h * 0.45 * k / 8), pz(sz - d / 2 + h * 0.36 * k / 8), w * U, d * U); };
      const castO = (sx, sz, r, h) => { for (let k = 0; k <= 10; k++) { y.beginPath(); y.arc(px(sx + h * 0.45 * k / 10), pz(sz + h * 0.36 * k / 10), r * U, 0, PI * 2); y.fill(); } };
      cast(-11.1, -5.4, 4.6, 3.6, 4); castO(-7.4, -6.9, 0.85, 5); castO(11.8, -6, 0.22, 5.4); castO(14, -4.2, 1.3, 0); cast(-11.4, 5.4, 1.5, 2.2, 2); cast(-2.2, 3.8, 2.2, 0.6, 0.6); castO(4.6, 5.6, 0.12, 2.4); cast(5.4, 6.3, 1.6, 0.16, 0); castO(2.4, -5.4, 0.75, 1.4); castO(3.7, -5.9, 0.75, 1.4); castO(3.1, -4.7, 0.75, 1.4);
      x.globalAlpha = 0.5; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, CW, CH); x.globalAlpha = 1;
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const field = new THREE.Mesh(keep(new THREE.PlaneGeometry(FX * 2 + 1, FZ * 2 + 1)), keep(new THREE.MeshLambertMaterial({ map: tx }))); field.rotation.x = -PI / 2; scene.add(field);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(120, 90)), keep(new THREE.MeshLambertMaterial({ color: 0x18290f }))); out.rotation.x = -PI / 2; out.position.y = -0.02; scene.add(out);
      // tufts of grass, one draw for all of them
      const N = 900, bl = []; for (let i = 0; i < 4; i++) { const g = new THREE.BufferGeometry(), a = i * 1.7, w = 0.05, l = 0.13; g.setAttribute('position', new THREE.Float32BufferAttribute([-Math.cos(a) * w, 0, Math.sin(a) * w, Math.cos(a) * w, 0, -Math.sin(a) * w, Math.sin(a) * l, 0.34, Math.cos(a) * l], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); bl.push(g); }
      const tufts = new THREE.InstancedMesh(keep(mergeGeometries(bl)), keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), N), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tc = new THREE.Color();
      for (let i = 0; i < N; i++) { let gx = 0, gz = 0; for (let k = 0; k < 20; k++) { gx = (rnd() - 0.5) * 2 * FX; gz = (rnd() - 0.5) * 2 * FZ; if (!SOLID.some(o => hyp(o.x - gx, o.z - gz) < o.r + 0.2)) break; } const sc = 0.7 + rnd() * 0.9; tufts.setMatrixAt(i, tm.compose(new THREE.Vector3(gx, 0, gz), tq.setFromAxisAngle(up, rnd() * 6.3), new THREE.Vector3(sc, sc, sc))); tufts.setColorAt(i, tc.setHex(rnd() < 0.5 ? 0x2f5226 : 0x3f6a32)); }
      scene.add(tufts); keep({ dispose: () => tufts.dispose() });
      const farm = new THREE.Group(), add = (...m) => farm.add(...m);
      // the fence: posts and two rails all round
      for (const [ax, az, bx, bz] of [[-FX, -FZ, FX, -FZ], [FX, -FZ, FX, FZ], [FX, FZ, -FX, FZ], [-FX, FZ, -FX, -FZ]]) {
        const len = hyp(bx - ax, bz - az), steps = Math.round(len / 2.4), a = Math.atan2(bx - ax, bz - az);
        for (let i = 0; i <= steps; i++) add(P(new THREE.BoxGeometry(0.2, 1, 0.2), 0xa08a66, [ax + (bx - ax) * i / steps, 0.5, az + (bz - az) * i / steps]));
        for (const h of [0.45, 0.85]) add(P(new THREE.BoxGeometry(0.1, 0.12, len), 0xb09a74, [(ax + bx) / 2, h, (az + bz) / 2], { r: [0, a, 0] }));
      }
      // the road along the bottom, with its dashes
      add(P(new THREE.BoxGeometry(80, 0.02, 3.2), 0x3a3a3e, [0, 0.01, FZ + 3.2]));
      for (let i = -16; i <= 16; i++) add(P(new THREE.BoxGeometry(1.2, 0.03, 0.14), 0xd8c86a, [i * 2.5, 0.02, FZ + 3.2]));
      // the barn: red walls, a tin roof with its seams and a hay loft, a white X on the doors
      add(P(new THREE.BoxGeometry(4.4, 2.4, 3.4), 0xa8382c, [-11.1, 1.2, -5.4]), P(new THREE.BoxGeometry(4.36, 0.9, 1.5), 0xa8382c, [-11.1, 2.7, -5.4]));
      for (const sd of [-1, 1]) {
        add(P(new THREE.BoxGeometry(4.9, 0.1, 2.35), sd < 0 ? 0x7f858c : 0xa0a6ad, [-11.1, 3.05, -5.4 + sd * 0.98], { r: [sd * 0.62, 0, 0] }));
        for (let i = 0; i < 7; i++) add(P(new THREE.BoxGeometry(0.07, 0.06, 2.3), 0x646a72, [-13.3 + i * 0.73, 3.13, -5.4 + sd * 0.99], { r: [sd * 0.62, 0, 0] }));
        add(P(new THREE.BoxGeometry(0.1, 2.3, 0.14), 0xf6f3ea, [-8.84, 1.15, -5.4], { r: [sd * 0.7, 0, 0] }), P(new THREE.BoxGeometry(0.1, 2.2, 0.12), 0xf6f3ea, [-8.84, 1.1, -5.4 + sd * 1]));
      }
      add(P(new THREE.BoxGeometry(5, 0.14, 0.2), 0xdfe3e6, [-11.1, 3.75, -5.4]), P(new THREE.BoxGeometry(0.08, 2.2, 2), 0x6a1e18, [-8.88, 1.1, -5.4]), P(new THREE.BoxGeometry(0.7, 0.6, 0.06), 0xfff2a8, [-11.9, 1.4, -3.68]), P(new THREE.BoxGeometry(0.7, 0.6, 0.06), 0xfff2a8, [-10.3, 1.4, -3.68]), P(new THREE.CylinderGeometry(0.1, 0.34, 0.6, 8), 0xdfe3e6, [-11.1, 4, -5.4]));
      add(P(new THREE.CylinderGeometry(0.85, 0.85, 4.4, 18), 0xc4c9ce, [-7.4, 2.2, -6.9]), P(new THREE.SphereGeometry(0.87, 18, 9, 0, PI * 2, 0, PI / 2), 0xe2e6e8, [-7.4, 4.4, -6.9])); for (const h of [0.9, 1.9, 2.9, 3.9]) add(P(new THREE.CylinderGeometry(0.88, 0.88, 0.08, 18), 0x7d848b, [-7.4, h, -6.9]));
      // the pond: water, the moon lying in it, lily pads, reeds
      add(P(new THREE.CylinderGeometry(2.6, 2.6, 0.04, 36), 0x3a5f78, [10, 0.02, 4.6], { s: [1, 1, 0.8] }), P(new THREE.CylinderGeometry(1.7, 1.7, 0.045, 28), 0x3a5f78, [11.4, 0.02, 5.6]), P(new THREE.CylinderGeometry(1.9, 1.9, 0.05, 30), 0x2c4d66, [10, 0.025, 4.6], { s: [1, 1, 0.76] }), P(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20), 0xffffff, [9.2, 0.03, 4.1], { s: [1, 1, 0.8] }));
      for (const [lx, lz, r] of [[10.8, 5.1, 0.26], [11.3, 4.8, 0.2], [10.6, 5.7, 0.22], [8.6, 5.3, 0.2], [11.9, 6.1, 0.24]]) add(P(new THREE.CylinderGeometry(r, r, 0.07, 10, 1, false, 0.4, 5.5), 0x9ccc74, [lx, 0.04, lz]));
      for (let i = 0; i < 26; i++) { const a = rnd() * PI * 2; add(P(new THREE.CylinderGeometry(0.03, 0.04, 0.9, 4), 0x9ab86a, [10 + Math.cos(a) * 2.7, 0.45, 4.6 + Math.sin(a) * 2.2], { r: [(rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.4] })); }
      // the windmill: a braced tower and its tail (the wheel turns: below)
      for (const sx of [-1, 1]) for (const t of [-1, 1]) add(P(new THREE.CylinderGeometry(0.06, 0.09, 5.2, 5), 0xc8ccd0, [11.8 + sx * 0.38, 2.6, -6 + t * 0.38], { r: [-t * 0.09, 0, sx * 0.09] }));
      for (const h of [1.2, 2.5, 3.8]) for (const t of [-1, 1]) add(P(new THREE.BoxGeometry(1.24 - h * 0.17, 0.07, 0.07), 0xc8ccd0, [11.8, h, -6 + t * (0.6 - h * 0.085)]), P(new THREE.BoxGeometry(0.07, 0.07, 1.24 - h * 0.17), 0xc8ccd0, [11.8 + t * (0.6 - h * 0.085), h, -6]));
      add(P(new THREE.BoxGeometry(0.1, 0.1, 1.5), 0xc8ccd0, [11.8, 5.2, -6.6]), P(new THREE.BoxGeometry(0.06, 0.7, 0.8), 0xe8ecee, [11.8, 5.35, -7.4], { r: [0, 0, 0.7] }));
      // the tractor, hay bales, the trough, the scarecrow
      add(P(new THREE.BoxGeometry(0.95, 0.75, 1.5), 0x5aa84e, [-11.4, 1.05, 5.9]), P(new THREE.BoxGeometry(1.15, 0.5, 1), 0x4b9040, [-11.4, 0.95, 4.8]), P(new THREE.BoxGeometry(1.3, 0.09, 1.15), 0xe9ecdc, [-11.4, 2.25, 4.75]), P(new THREE.BoxGeometry(1.05, 0.75, 0.9), 0x24343a, [-11.4, 1.8, 4.75]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), 0xc0c0c0, [-11.05, 1.8, 6.2]));
      for (const sd of [-1, 1]) add(P(new THREE.CylinderGeometry(0.72, 0.72, 0.42, 16), 0x1c1c20, [-11.4 + sd * 0.8, 0.72, 4.75], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.32, 0.32, 0.46, 10), 0xe8d860, [-11.4 + sd * 0.8, 0.72, 4.75], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), 0x1c1c20, [-11.4 + sd * 0.62, 0.42, 6.3], { r: [0, 0, PI / 2] }));
      for (const [bx, bz, r] of [[2.4, -5.4, 0.3], [3.7, -5.9, -0.4], [3.1, -4.7, 1.2]]) { add(P(new THREE.CylinderGeometry(0.72, 0.72, 1.3, 18), 0xe0c068, [bx, 0.72, bz], { r: [0, r, PI / 2] })); for (const o of [-0.35, 0.35]) add(P(new THREE.CylinderGeometry(0.735, 0.735, 0.07, 18), 0x8a7236, [bx + Math.cos(r) * o, 0.72, bz - Math.sin(r) * o], { r: [0, r, PI / 2] })); }
      add(P(new THREE.BoxGeometry(2.3, 0.5, 0.75), 0xb4babf, [-2.2, 0.25, 3.8]), P(new THREE.BoxGeometry(2.1, 0.05, 0.55), 0x3f6d92, [-2.2, 0.49, 3.8]));
      add(P(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 5), 0x9a8258, [4.6, 1.1, 5.6]), P(new THREE.BoxGeometry(2, 0.26, 0.28), 0xa04a3c, [4.6, 1.7, 5.6]), P(new THREE.BoxGeometry(0.7, 0.9, 0.36), 0xa04a3c, [4.6, 1.5, 5.6]), P(new THREE.SphereGeometry(0.26, 12, 9), 0xf0dc9a, [4.6, 2.3, 5.6]), P(new THREE.CylinderGeometry(0.55, 0.58, 0.06, 18), 0xe8c874, [4.6, 2.48, 5.6]), P(new THREE.CylinderGeometry(0.2, 0.28, 0.32, 14), 0xe8c874, [4.6, 2.64, 5.6])); for (const sd of [-1, 1]) add(P(new THREE.ConeGeometry(0.17, 0.4, 6), 0xf0dc9a, [4.6 + sd * 1.1, 1.7, 5.6], { r: [0, 0, sd * PI / 2] }));
      // the farmhouse past the fence, with its lights on, and dark trees all round
      add(P(new THREE.BoxGeometry(4, 2.4, 3), 0xd8d2c2, [10, 1.2, -FZ - 3.4]), P(new THREE.CylinderGeometry(0.01, 2.9, 1.5, 4), 0x7a6262, [10, 3.15, -FZ - 3.4], { r: [0, PI / 4, 0], s: [1, 1, 0.78] })); for (const wx of [9, 11]) add(P(new THREE.BoxGeometry(0.7, 0.7, 0.05), 0xffffff, [wx, 1.3, -FZ - 1.88]));
      for (let i = 0; i < 76; i++) {
        const side = i % 4, t = rnd() * 2 - 1, d = 2.2 + rnd() * 6; let tx2, tz2;
        if (side === 0) { tx2 = t * 34; tz2 = -FZ - d - (Math.abs(tx2 - 10) < 4 ? 5 : 0); } else if (side === 1) { tx2 = t * 34; tz2 = FZ + 5.5 + d; } else { tx2 = (side === 2 ? -1 : 1) * (FX + d); tz2 = t * 16; }
        const k = 0.9 + rnd() * 0.9; add(P(new THREE.CylinderGeometry(0.12 * k, 0.16 * k, 0.9 * k, 5), 0x4a3a2c, [tx2, 0.45 * k, tz2])); for (let l = 0; l < 3; l++) add(P(new THREE.ConeGeometry((1.2 - l * 0.32) * k, 1.3 * k, 8), l === 2 ? 0x4c7a50 : l ? 0x376240 : 0x284c32, [tx2, (1.3 + l * 0.72) * k, tz2]));
      }
      bake(farm, [], { shadows: false }); scene.add(farm);
    }
    const blades = new THREE.Group(); { const b = new THREE.Group(); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.add(P(new THREE.BoxGeometry(0.34, 0.95, 0.05), i % 2 ? 0xe8ecee : 0xb4babf, [-Math.sin(a) * 0.95, Math.cos(a) * 0.95, 0], { r: [0, 0.35, a] })); } b.add(P(new THREE.TorusGeometry(1.42, 0.05, 5, 30), 0xe8ecee), P(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 10), 0x6a7076, [0, 0, 0], { r: [PI / 2, 0, 0] })); bake(b, [], { shadows: false }); blades.add(b); blades.position.set(11.8, 5.3, -5.6); blades.rotation.order = 'YXZ'; blades.rotation.x = -0.75; scene.add(blades); }

    // ----- the herd: every cow from twelve InstancedMeshes -----
    const total = Math.min(30, 14 + Math.max(1, n - 1) * 2);
    // every cow has a rim of light: seen from above at night, a black cow on dark grass was a hole with spots floating in it
    const mat = keep(new THREE.MeshLambertMaterial({ color: 0xffffff }));
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rimK = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));\noutgoingLight += vec3(0.5) * rimK * rimK;\n#include <opaque_fragment>'); }; mat.customProgramCacheKey = () => 'ab-rim';
    const PARTS = {}; // name -> { mesh, per }
    const part = (name, geo, per, color) => { const m = new THREE.InstancedMesh(keep(geo), mat, total * per); if (color != null) for (let i = 0; i < total * per; i++) m.setColorAt(i, new THREE.Color(color)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); PARTS[name] = { m, per }; return m; };
    const rbox = (x, y, z) => { const g = new THREE.BoxGeometry(x, y, z, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 0.9 + 0.1 * Math.cos(v.y / y * PI); p.setXYZ(i, v.x * k, v.y, v.z * (0.94 + 0.06 * Math.cos(v.x / x * PI))); } g.computeVertexNormals(); return g; };
    const torso = () => { const g = new THREE.CapsuleGeometry(0.33, 0.72, 6, 12); g.rotateX(PI / 2); g.scale(1.05, 0.95, 1); return g; };
    part('body', torso(), 1); { const g = new THREE.CylinderGeometry(0.35, 0.35, 0.4, 14); g.rotateX(PI / 2); g.scale(1.05, 0.96, 1); part('belt', g, 1); } part('spot', new THREE.SphereGeometry(0.2, 10, 6), 4);
    part('head', rbox(0.42, 0.4, 0.5), 1); part('stripe', new THREE.CapsuleGeometry(0.12, 0.8, 3, 8).rotateX(PI / 2), 1); part('muzzle', rbox(0.34, 0.24, 0.2), 1, 0xf0b4a8);
    part('ear', new THREE.BoxGeometry(0.2, 0.06, 0.11), 2); part('horn', new THREE.ConeGeometry(0.075, 0.42, 7), 2, 0xfff8e0);
    part('hat', mergeGeometries([new THREE.CylinderGeometry(0.4, 0.42, 0.05, 18), new THREE.CylinderGeometry(0.17, 0.22, 0.2, 14).translate(0, 0.11, 0)]), 1, 0xffeeb0); part('band', new THREE.CylinderGeometry(0.228, 0.232, 0.07, 14), 1, 0x14141a); part('collar', new THREE.TorusGeometry(0.29, 0.075, 6, 18), 1);
    part('leg', new THREE.BoxGeometry(0.15, 0.56, 0.15), 4); part('tail', new THREE.BoxGeometry(0.06, 0.56, 0.06), 1);
    const shadowM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
    const shadows = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.62, 16)), shadowM, total); shadows.frustumCulled = false; shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shadows);

    // every cow gets a different look: 3 coats x 5 markings x 4 things to wear = 60, never two the same
    const combos = []; for (let a = 0; a < COATS.length; a++) for (let b = 0; b < MARKS.length; b++) for (let e = 0; e < EXTRAS.length; e++) combos.push([a, b, e]);
    const cows = [];
    for (let i = 0; i < total; i++) cows.push({ i, x: 0, z: 0, h: 0, v: 0, g: 0, look: 0, wantH: 0, wantV: 0, wantG: 0, coat: 0, mark: 0, extra: 0, F: null, gone: false, husk: 0, jolt: 0, y: 0, vy: 0, spin: 0, lift: 0, walkP: rnd() * 10, tailP: rnd() * 10, aiT: 0, mode: 'graze', dx: 0, dz: 0, spook: 0, freeze: 0, trot: 0, susp: 0, spots: [0, 1, 2, 3].map(() => [(rnd() - 0.5) * 0.42, (rnd() - 0.5) * 0.9, 0.7 + rnd() * 0.5]) });
    const L_DOWN = new THREE.Matrix4().makeTranslation(0, -0.28, 0);
    const desc = c => { const co = COATS[c.coat]; return [`${co.n} COW`, MARKS[c.mark] === 'PLAIN' ? 'NO MARKS' : `${co.o} ${MARKS[c.mark]}`, ...(EXTRAS[c.extra] === 'NONE' ? [] : [EXTRAS[c.extra]])].join(' · '); };
    const tmpC = new THREE.Color();
    function paintCows() {
      for (const c of cows) {
        const co = COATS[c.coat], other = co.o === 'WHITE' ? 0xfaf6ee : 0x141418, face = MARKS[c.mark] === 'FACE' ? other : co.c;
        PARTS.body.m.setColorAt(c.i, tmpC.set(co.c)); PARTS.head.m.setColorAt(c.i, tmpC.set(face)); PARTS.belt.m.setColorAt(c.i, tmpC.set(other)); PARTS.stripe.m.setColorAt(c.i, tmpC.set(other)); PARTS.collar.m.setColorAt(c.i, tmpC.set(other));
        for (let k = 0; k < 4; k++) PARTS.spot.m.setColorAt(c.i * 4 + k, tmpC.set(other));
        for (let k = 0; k < 2; k++) PARTS.ear.m.setColorAt(c.i * 2 + k, tmpC.set(face));
        for (let k = 0; k < 4; k++) PARTS.leg.m.setColorAt(c.i * 4 + k, tmpC.set(co.c).multiplyScalar(0.7));
        PARTS.tail.m.setColorAt(c.i, tmpC.set(co.c));
      }
      for (const k of ['body', 'head', 'belt', 'stripe', 'spot', 'collar', 'ear', 'leg', 'tail']) PARTS[k].m.instanceColor.needsUpdate = true;
    }
    // matrices: cow -> parts
    const M = new THREE.Matrix4(), H = new THREE.Matrix4(), T = new THREE.Matrix4(), R = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    const local = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    for (const c of cows) c.spotM = c.spots.map(s => local(s[0], 1.15, s[1], 0, s[2], 0, 1.05, 0.32, 1.35));
    const L_BODY = local(0, 0.88, 0), L_BELT = local(0, 0.88, 0.04), L_MUZ = local(0, -0.06, 0.31), L_STRIPE = local(0, 1.16, 0, 0, 0, 0, 1.15, 0.5, 1), L_HAT = local(0, 0.24, -0.04, -0.12), L_BAND = local(0, 0.3, -0.05, -0.12), L_COLLAR = local(0, 0.94, 0.58, 0.35, 0, 0, 1.05, 1.05, 1.3);
    const L_EAR = [local(-0.26, 0.1, -0.1, 0, 0, 0.3), local(0.26, 0.1, -0.1, 0, 0, -0.3)], L_HORN = [local(-0.3, 0.26, -0.08, 0, 0, 1.05), local(0.3, 0.26, -0.08, 0, 0, -1.05)];
    const LEGS = [[-0.21, 0.5], [0.21, 0.5], [-0.21, -0.48], [0.21, -0.48]];
    const set = (name, idx, m, show = true) => PARTS[name].m.setMatrixAt(idx, show ? m : Z);
    function drawCow(c, t) {
      const i = c.i, show = !c.gone || c.husk > 0, flat = c.gone ? 0.22 : 1;
      if (!show) { for (const k in PARTS) for (let j = 0; j < PARTS[k].per; j++) PARTS[k].m.setMatrixAt(i * PARTS[k].per + j, Z); shadows.setMatrixAt(i, Z); return; }
      const moving = Math.min(1, c.v / 1.2), sw = Math.sin(c.walkP) * 0.55 * moving, lifted = c.y > 0.02;
      const bob = Math.abs(Math.sin(c.walkP)) * 0.04 * moving;
      e3.set(lifted ? Math.sin(t * 3 + i) * 0.25 : 0, c.h + c.spin, lifted ? Math.cos(t * 2.3 + i) * 0.2 : 0); q.setFromEuler(e3);
      { const j = 1.3 * (1 + 0.22 * c.jolt), w = flat < 1 ? 1.45 : j; M.compose(v3.set(c.x, c.y + bob, c.z), q, s3.set(w, j * flat, w)); }
      set('body', i, T.multiplyMatrices(M, L_BODY)); set('belt', i, T.multiplyMatrices(M, L_BELT), MARKS[c.mark] === 'BELT');
      for (let k = 0; k < 4; k++) { set('spot', i * 4 + k, T.multiplyMatrices(M, c.spotM[k]), MARKS[c.mark] === 'SPOTS'); }
      set('stripe', i, T.multiplyMatrices(M, L_STRIPE), MARKS[c.mark] === 'STRIPE'); set('collar', i, T.multiplyMatrices(M, L_COLLAR), EXTRAS[c.extra] === 'COLLAR');
      // the head goes down to graze and turns to look around
      const g = c.g; H.multiplyMatrices(M, R.compose(v3.set(0, 1.06 - g * 0.46, 0.8 + g * 0.1), q.setFromEuler(e3.set(g * 0.95 + (lifted ? -0.5 : 0), c.look * (1 - g), 0)), s3.set(1, 1, 1)));
      set('head', i, H); set('muzzle', i, T.multiplyMatrices(H, L_MUZ)); set('hat', i, T.multiplyMatrices(H, L_HAT), EXTRAS[c.extra] === 'HAT'); set('band', i, T.multiplyMatrices(H, L_BAND), EXTRAS[c.extra] === 'HAT');
      for (let k = 0; k < 2; k++) { set('ear', i * 2 + k, T.multiplyMatrices(H, L_EAR[k])); set('horn', i * 2 + k, T.multiplyMatrices(H, L_HORN[k]), EXTRAS[c.extra] === 'HORNS'); }
      for (let k = 0; k < 4; k++) { const [lx, lz] = LEGS[k], a = flat < 1 ? (k < 2 ? -1.2 : 1.2) : lifted ? Math.sin(t * 14 + k * 1.7) * (0.6 + c.jolt * 0.5) : (k === 0 || k === 3 ? sw : -sw); set('leg', i * 4 + k, T.multiplyMatrices(M, R.compose(v3.set(lx, 0.56, lz), q.setFromEuler(e3.set(a, 0, 0)), s3.set(1, 1, 1))).multiply(L_DOWN)); }
      set('tail', i, T.multiplyMatrices(M, R.compose(v3.set(0, 1.08, -0.68), q.setFromEuler(e3.set(0.28, 0, Math.sin(c.tailP) * 0.45)), s3.set(1, 1, 1))).multiply(L_DOWN));
      const sh = Math.max(0.15, 1 - c.y / 9); shadows.setMatrixAt(i, M.compose(v3.set(c.x + 0.28 + c.y * 0.3, 0.03, c.z + 0.2 + c.y * 0.24), q.setFromEuler(e3.set(-PI / 2, 0, c.h)), s3.set(sh * 0.95, sh * 1.6, 1)));
    }

    // ----- the saucer: its reticle on the ground, its searchlight, its beam -----
    const ufo = { x: 0, z: 0, vx: 0, vz: 0, on: false, lock: 0 };
    const retM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })), ret = new THREE.Group();
    { const gs = [new THREE.RingGeometry(BEAM_R, BEAM_R + 0.13, 40)]; for (let k = 0; k < 4; k++) { const g = new THREE.PlaneGeometry(0.14, 0.6); g.translate(0, BEAM_R + 0.45, 0); g.rotateZ(k * PI / 2); gs.push(g); } gs.push(new THREE.CircleGeometry(0.07, 10)); const g = keep(mergeGeometries(gs)); gs.forEach(x => x.dispose()); const m = new THREE.Mesh(g, retM); m.rotation.x = -PI / 2; ret.add(m); ret.position.y = 0.06; scene.add(ret); ret.visible = false; }
    const chargeM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })), charge = new THREE.Mesh(keep(new THREE.RingGeometry(0.92, 1, 40)), chargeM); charge.rotation.x = -PI / 2; charge.position.y = 0.07; scene.add(charge);
    const spot = new THREE.SpotLight(0xffffff, 0, 0, 0.16, 0.55, 0); spot.position.set(0, 22, 0); scene.add(spot, spot.target);
    const lockM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })), lockMesh = new THREE.Mesh(keep(mergeGeometries([0, 1, 2, 3].flatMap(k => [new THREE.PlaneGeometry(0.5, 0.1).translate(-0.83, 1.03, 0).rotateZ(k * PI / 2), new THREE.PlaneGeometry(0.1, 0.5).translate(-1.03, 0.83, 0).rotateZ(k * PI / 2)]))), lockM); lockMesh.rotation.x = -PI / 2; lockMesh.position.y = 0.09; scene.add(lockMesh);
    const under = (x, z) => { let best = null, bd = BEAM_R + 0.25; for (const c of cows) { if (c.gone || c.y > 0) continue; const d = hyp(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } } return best; };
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
    const F = players.map(seat => ({ seat, cow: null, role: 'cow', caught: 0, survived: 0, bellies: 0, bites: 0, biteT: 0, bx: 0, bz: 0, ate: false, alarm: false, sent: '', catches: 0, wasted: 0, baits: 0, escapes: 0, take: 0, roundTake: 0, mash: 0, lastMove: 0, zone: '', hint: '' }));
    const order = shuffle(players.map((_, i) => i), rnd);
    let T0 = 0, phase = 'intro', pt = 0, round = 0, tR = 0, pilot = null, beams = 0, beam = null, cool = 0, stirT = 0, herd = { x: 0, z: 0, t: 0 }, lastBeep = 99, shake = 0, camX = 0, camZ = 0, aiTgt = null, aiRe = 0, sinceBeam = 0, shownLeft = -1, clockHot = false;
    // who fell out of the costume: every player's own body, seen in the beam when their cow turns out to be a person
    for (const f of F) { f.ch = ctx.makeChar(f.seat.spec, { shadows: false }); f.ch.root.scale.setScalar(3); f.ch.root.visible = false; f.ch.st.move = 'tumble'; scene.add(f.ch.root); }
    let shown = null;
    const score = f => f.catches + f.survived + f.bellies + f.baits;
    const FULL = LIMIT < 55 ? BELLY - 1 : BELLY; // (a SHORT pass)
    const hiders = () => F.filter(f => f !== pilot);
    const BEAMS = () => Math.max(2, Math.min(ctx.opt('abbeams', 5), hiders().length + 2));

    // ----- the HUD: the saucer's porthole, its scanner readouts -----
    hud.innerHTML = `<div class="ab-scan"></div><div class="ab-port"></div>
      <div class="ab-top"><span class="ab-pilot"></span><span class="ab-pass"></span><span class="ab-clock">1:00</span></div>
      <div class="ab-beams"><span>BEAMS</span><b></b></div><div class="ab-spec">CAUGHT <b>0</b>/<i>0</i></div>
      <div class="ab-lock">LOCKING</div><div class="ab-card"></div><div class="ab-log"></div><div class="ab-roster"></div><div class="ab-moos"></div><div class="ab-flash"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { pilot: $('.ab-pilot'), pass: $('.ab-pass'), clock: $('.ab-clock'), beams: $('.ab-beams b'), spec: $('.ab-spec b'), specN: $('.ab-spec i'), lock: $('.ab-lock'), card: $('.ab-card'), log: $('.ab-log'), roster: $('.ab-roster'), moos: $('.ab-moos') };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let logT = 0; const log = (t, hot) => { el.log.textContent = '> ' + t; el.log.className = 'ab-log pop' + (hot ? ' hot' : ''); void el.log.offsetWidth; logT = 3.2; };
    let cardT = 0; const card = (big, small, color, kind) => { el.card.innerHTML = `<b style="color:${color || '#9DFF5A'}">${esc(big)}</b><small>${esc(small || '')}</small>`; el.card.className = 'ab-card on ' + (kind || ''); cardT = TEST ? 0.8 : 2.4; };
    const paintBeams = () => { el.beams.innerHTML = Array.from({ length: BEAMS() }, (_, k) => `<i class="${k < beams ? 'on' : ''}"></i>`).join(''); };
    const paintRoster = () => { el.roster.innerHTML = hiders().map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.role === 'bait' ? 'out' : ''}"><em>${esc(f.seat.name)}</em>${f.role === 'bait' ? '<b>BAIT</b>' : `<i>${Array.from({ length: FULL }, (_, k) => `<u class="${k < f.bites ? 'on' : ''}"></u>`).join('')}</i>`}</span>`).join(''); };
    const paintSpec = () => { const h = hiders(); el.spec.textContent = h.filter(f => f.role === 'bait').length; el.specN.textContent = h.length; };
    // a few MOO labels floating over real cows
    const mooEls = [0, 1, 2].map(() => { const d = document.createElement('div'); d.className = 'ab-moo'; d.textContent = 'MOO'; el.moos.appendChild(d); return { d, c: null, t: 0 }; });
    const sayMoo = c => { const m = mooEls.find(m => m.t <= 0); if (!m) return; m.c = c; m.t = 1.4; m.d.textContent = pickOf(['MOO', 'MOOO', 'mrrRRUH', 'MOO?']); m.d.classList.remove('pop'); void m.d.offsetWidth; m.d.classList.add('pop'); moo(0.035); };

    const G = {
      scene, camera, done: false, results: [], headline: '', F, cows, ufo,
      get phase() { return phase; }, get round() { return round; }, get beams() { return beams; }, get beam() { return beam; }, get pilot() { return pilot ? F.indexOf(pilot) : -1; }, get tR() { return tR; }, get ready() { return phase === 'hunt' && !beam && cool <= 0 && beams > 0; },
      cowOf: i => F[i].cow, place(i, x, z) { const c = F[i].cow; if (c) { c.x = x; c.z = z; c.v = 0; } }, aim(x, z) { ufo.x = x; ufo.z = z; ufo.vx = ufo.vz = 0; }, fire: () => fire(), skip() { tR = LIMIT; }, dropBeams(k) { beams = Math.min(beams, k); paintBeams(); },
    };

    // ----- screens -----
    // The top bar says which cow is yours and where it stands, always: it used to take turns, and the one you needed was the other one.
    // Both of a cow's buttons stay where they are whatever they say, so a thumb already on one of them keeps counting.
    const cowScreen = f => {
      const c = f.cow; if (!c) return; const bait = f.role === 'bait', lift = !!beam && beam.cow === c && beam.st === 'lift', up = lift && !bait; // (bait wants to go up: no WRIGGLE)
      const food = bait ? 'head down' : f.bites >= FULL ? 'belly full' : f.ate ? `walk to fresh grass ${f.bites}/${FULL}` : `hold to eat ${f.bites}/${FULL}`;
      const ui = up ? { kind: 'stick', hint: 'YOU ARE GOING UP', buttons: [{ label: 'WRIGGLE!', sub: 'mash it to fall out' }, { label: 'WRIGGLE!', sub: 'both thumbs' }] }
        : { kind: 'stick', hint: (bait ? 'BAIT: ' : 'YOU: ') + desc(c), body: desc(c) /* (the keyboard seat's card) */, buttons: [{ label: 'GRAZE', sub: food }, { label: 'RUN', sub: f.alarm ? 'IT IS ON YOU!' : 'they will see it' }] };
      const msg = up ? 'WRIGGLE!' : lift ? 'YOU FOOLED THE PILOT' : bait && Math.floor(T0 / 3) % 2 ? 'BAIT: GET BEAMED UP AGAIN' : f.alarm ? 'THE BEAM IS ON YOU' : zoneOf(c); // (the hint over the stick says which cow is yours)
      const k = JSON.stringify(ui.buttons) + ui.hint; if (k !== f.sent) { f.sent = k; ctx.screen(f.seat, ui); } if (msg !== f.zone) { f.zone = msg; ctx.status(f.seat, { msg }); }
    };
    const pilotScreen = () => { if (!pilot) return; ctx.screen(pilot.seat, { kind: 'stick', hint: 'Fly the UFO', buttons: [{ label: 'BEAM', sub: beams ? `${beams} left` : 'none left' }] }); ctx.status(pilot.seat, { msg: 'PILOT: FIND YOUR FRIENDS' }); };
    function zoneOf(c) {
      let best = null, bd = 1e9; for (const l of LANDMARKS) { const d = hyp(l.x - c.x, l.z - c.z); if (d < bd) { bd = d; best = l; } }
      const side = (c.z < -3 ? 'TOP' : c.z > 3 ? 'BOTTOM' : 'MIDDLE') + (c.x < -5 ? ' LEFT' : c.x > 5 ? ' RIGHT' : '');
      return bd < 4.2 ? `NEAR ${best.n}` : side === 'MIDDLE' ? 'MIDDLE OF THE FIELD' : `${side} OF THE FIELD`;
    }

    // ----- rounds -----
    function freeSpot() {
      for (let k = 0; k < 200; k++) {
        const x = herd.x + (rnd() - 0.5) * 21, z = herd.z + (rnd() - 0.5) * 13;
        if (Math.abs(x) > FX - 1.2 || Math.abs(z) > FZ - 1.2) continue;
        if (SOLID.some(s => hyp(s.x - x, s.z - z) < s.r + CR + 0.2)) continue;
        if (cows.some(c => !c.gone && c.x !== undefined && c.placed && hyp(c.x - x, c.z - z) < 1.35)) continue;
        return [x, z];
      }
      return [(rnd() - 0.5) * 20, (rnd() - 0.5) * 10];
    }
    function startRound() {
      hud.classList.remove('ab-hot'); round++; phase = 'intro'; pt = INTRO; tR = 0; beam = null; cool = 0; stirT = 14 + rnd() * 5; lastBeep = 99; aiTgt = null; sinceBeam = 0;
      pilot = n === 1 ? null : F[order[(round - 1) % n]];
      for (const f of F) { f.role = f === pilot ? 'pilot' : 'cow'; f.cow = null; f.roundTake = 0; f.mash = 0; f.bites = 0; f.biteT = 0; f.ate = false; f.alarm = false; f.bx = 99; f.sent = ''; f.zone = ''; f.ch.root.visible = false; } shown = null;
      const hs = HERD_SPOTS[Math.floor(rnd() * HERD_SPOTS.length)]; herd = { x: hs[0], z: hs[1], t: 16 };
      const looks = shuffle(combos, rnd);
      for (const c of cows) { c.placed = false; }
      for (const c of cows) {
        const [a, b, e] = looks[c.i]; Object.assign(c, { coat: a, mark: b, extra: e, F: null, gone: false, husk: 0, jolt: 0, y: 0, vy: 0, spin: 0, lift: 0, v: 0, g: 0, look: 0, ox: (rnd() - 0.5) * 20, oz: (rnd() - 0.5) * 13, spook: 0, freeze: 0, trot: 0, susp: 0, mode: 'walk', aiT: rnd() * 1.5 });
        const [x, z] = freeSpot(); c.x = x; c.z = z; c.h = rnd() * PI * 2; c.wantH = c.h; c.placed = true; c.dx = x; c.dz = z;
      }
      paintCows();
      const free = shuffle(cows, rnd); let k = 0;
      for (const f of F) if (f !== pilot) { f.cow = free[k++]; f.cow.F = f; f.lastMove = 0; f.bx = 99; }
      beams = BEAMS(); ufo.x = 0; ufo.z = 0; ufo.vx = ufo.vz = 0; ufo.on = false; ufo.lock = 0;
      for (const f of F) { if (f === pilot) pilotScreen(); else { f.sent = ''; cowScreen(f); ctx.vibrate(f.seat, 120); } }
      el.pilot.innerHTML = pilot ? `PILOT <b style="color:${ctx.color(pilot.seat)}">${esc(pilot.seat.name)}</b>` : 'PILOT <b>AUTOPILOT</b>';
      el.pass.textContent = `ROUND ${round}/${ROUNDS}`; paintBeams(); paintRoster(); paintSpec(); el.card.className = 'ab-card';
      ctx.banner(`ROUND ${round}`, 'Find your cow. Your phone says which one.', TEST ? 0.8 : 2.2);
      ctx.brief({ title: pilot ? `${pilot.seat.name} IS THE PILOT` : 'THE UFO FLIES ITSELF', text: 'Everyone else is a cow. Do not get beamed up.', each: s => pilot && s === pilot.seat ? { title: 'YOU ARE THE PILOT', body: 'Find your friends. They are dressed as cows.\n\nStick: fly\nBEAM: pull up a cow\nA real cow: you drink' } : { title: 'YOU ARE A COW', body: 'Act like the real cows.\n\nStick: walk\nGRAZE: hold to eat, then walk on\nRUN: fast, but the UFO sees it\nBeamed up? Mash WRIGGLE' } });
      log('INCOMING. THE HERD IS RESTLESS.'); ctx.sfx(ctx.hasSound('ab-hatch') ? 'ab-hatch' : 'ding', 0.6);
    }
    function endRound(why) {
      phase = 'over'; pt = TEST ? 1.5 : 4.2; hud.classList.remove('ab-hot'); beam = null; ufo.on = false; lampOff(); el.lock.classList.remove('on'); chargeM.opacity = 0;
      const hid = hiders(), free = hid.filter(f => f.role !== 'bait');
      for (const f of free) { if (f.bites) f.survived++; if (f.bites >= FULL) f.bellies++; } // (a phone nobody touched has not eaten, and wins nothing)
      if (pilot) pilot.take += Math.min(3, pilot.roundTake);
      ctx.banner(free.length ? (free.length === hid.length ? 'NOBODY GOT TAKEN' : free.length > 2 ? `${free.length} STAYED COWS` : `${free.map(f => f.seat.name).join(' & ')} STAYED ${free.length > 1 ? 'COWS' : 'A COW'}`) : 'EVERY HUMAN TAKEN', why, pt);
      ctx.sfx(ctx.hasSound('ab-win') ? 'ab-win' : 'ding', 0.8);
      el.card.innerHTML = `<b>POINTS</b>${[...F].sort((a, b) => score(b) - score(a)).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${score(f)}</em></p>`).join('')}`; el.card.className = 'ab-card on board'; cardT = pt;
      for (const f of F) {
        const body = f === pilot ? `Friends caught: ${pilot.catches}. ${f.roundTake ? `Wrong cows: ${f.roundTake}. Drink ${Math.min(3, f.roundTake)}.` : 'No wrong cows. No drinks.'}` : f.role === 'bait' ? 'You got caught. Drink 1.' : f.bites >= FULL ? 'Not caught, and a full belly: 2 points.' : f.bites ? `Not caught: 1 point. Belly ${f.bites}/${FULL}: fill it for 1 more.` : 'You did not eat. No points.';
        ctx.screen(f.seat, { kind: 'wait', title: f === pilot ? 'Round over' : f.role === 'bait' ? 'Caught' : 'You made it', body });
      }
      for (const c of cows) { c.spook = 0; }
    }
    function finish() {
      const best = Math.max(...F.map(score)), top = F.filter(f => score(f) === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.catches ? `beamed up ${f.catches}` : '', f.survived ? `hid ${f.survived}×` : '', f.bellies ? `full belly ${f.bellies}×` : '', f.caught ? `taken ${f.caught}×` : '', f.baits ? `bait ${f.baits}×` : ''].filter(Boolean).join(' · ') || 'a cow' }));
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
      for (const c of cows) { if (c.gone || c.F) continue; const d = hyp(c.x - beam.x, c.z - beam.z); if (d < 4.6) { if (rnd() < 0.35) c.freeze = 1.2 + rnd(); else { c.spook = 1.4 + rnd() * 1.2; c.freeze = 0.15 + rnd() * 0.6; c.dx = c.x - beam.x; c.dz = c.z - beam.z; } } }
      return true;
    }
    function stepBeam(dt) {
      if (!beam) return; beam.t += dt;
      if (beam.st === 'charge') {
        const k = Math.min(1, beam.t / CHARGE_T); for (const f of F) if (f.cow && f.cow.F === f) { const on = hyp(f.cow.x - beam.x, f.cow.z - beam.z) < BEAM_R + 0.45; if (on !== f.alarm) { f.alarm = on; if (on) ctx.vibrate(f.seat, 220); cowScreen(f); } } // whoever is under it is told, in time to run for it
        charge.position.set(beam.x, 0.07, beam.z); charge.scale.setScalar(3.2 - k * (3.2 - BEAM_R)); chargeM.opacity = 0.4 + k * 0.6;
        if (beam.t >= CHARGE_T) {
          chargeM.opacity = 0; el.lock.classList.remove('on');
          const best = under(beam.x, beam.z);
          ctx.sfx(ctx.hasSound('ab-beam') ? 'ab-beam' : 'buzz', 0.8); shake = 0.25;
          if (!best) { beam.st = 'miss'; beam.t = 0; log(pickOf(SAY.miss)); }
          else { beam.st = 'lift'; beam.t = 0; beam.cow = best; best.lift = 0; best.v = 0; if (best.F) { best.F.mash = 0; ctx.vibrate(best.F.seat, 400); } }
          for (const f of F) if (f.cow && f !== pilot) { f.alarm = false; cowScreen(f); }
        }
      } else if (beam.st === 'miss') {
        if (beam.t > 0.7) { beam = null; cool = 0.8; checkEnd(); }
      } else if (beam.st === 'lift') {
        const c = beam.cow, k = Math.min(1, beam.t / LIFT); c.y = (k * k * (3 - 2 * k)) * 9.5; c.spin += dt * (1.5 + k * 5); c.x += (beam.x - c.x) * Math.min(1, dt * 3); c.z += (beam.z - c.z) * Math.min(1, dt * 3);
        if (c.F && c.F.role !== 'bait' && c.F.mash >= WRIGGLE && k < 0.92) { // fell out!
          beam.st = 'drop'; beam.t = 0; c.vy = 0; c.F.escapes++; log(pickOf(SAY.free(c.F.seat.name)), true); card('IT FELL OUT', `${c.F.seat.name} wriggled free`, ctx.color(c.F.seat), 'human'); ctx.vibrate(c.F.seat, 200); cowScreen(c.F);
          ctx.tone({ type: 'square', f0: 700, f1: 120, dur: 0.5, vol: 0.08 });
        } else if (beam.t >= LIFT) reveal(c);
      } else if (beam.st === 'drop') {
        const c = beam.cow; c.vy -= 30 * dt; c.y = Math.max(0, c.y + c.vy * dt); c.spin *= 0.9;
        if (c.y <= 0) { c.y = 0; c.spin = 0; shake = 0.4; ctx.sfx(ctx.hasSound('ab-thud') ? 'ab-thud' : 'thud', 0.9); for (const o of cows) if (!o.gone && !o.F && o !== c && hyp(o.x - c.x, o.z - c.z) < 4) { o.spook = 1.2 + rnd(); o.dx = o.x - c.x; o.dz = o.z - c.z; } beam = null; cool = 1; checkEnd(); }
      } else if (beam.st === 'reveal') {
        if (beam.t > (TEST ? 0.5 : shown ? 1.8 : 1.1)) { beam = null; lampOff(); cool = 1; checkEnd(); }
      }
    }
    function reveal(c) {
      beam.st = 'reveal'; beam.t = 0; c.gone = true; c.y = 0; const f = c.F; shake = 0.35; { const fl = hud.querySelector('.ab-flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
      if (f && f.role === 'cow') {
        f.caught++; f.take++; f.role = 'bait'; if (pilot) pilot.catches++; c.F = null; c.husk = 5; c.y = 9;
        log(pickOf(SAY.human(f.seat.name)), true); card('HUMAN', f.seat.name, ctx.color(f.seat), 'human'); ctx.sfx(ctx.hasSound('ab-hatch') ? 'ab-hatch' : 'ding', 0.8); ctx.tone({ type: 'square', f0: 520, f1: 1040, dur: 0.25, vol: 0.08 });
        // they come back down as BAIT inside some other real cow (nobody sees which)
        const spare = cows.filter(o => !o.gone && !o.F && o.y === 0); if (spare.length) { f.cow = spare[Math.floor(rnd() * spare.length)]; f.cow.F = f; cowScreen(f); ctx.vibrate(f.seat, 300); } else { f.cow = null; ctx.screen(f.seat, { kind: 'wait', title: 'Caught', body: 'You are out. Watch the TV.' }); }
      } else if (f && f.role === 'bait') {
        f.baits++; if (pilot) { pilot.wasted++; pilot.roundTake++; } c.F = null; log(pickOf(SAY.bait(f.seat.name))); card('BAIT', `${f.seat.name} fooled the pilot`, ctx.color(f.seat), 'cow'); moo(0.08);
        const spare = cows.filter(o => !o.gone && !o.F && o.y === 0); if (spare.length) { f.cow = spare[Math.floor(rnd() * spare.length)]; f.cow.F = f; cowScreen(f); ctx.vibrate(f.seat, 300); } else f.cow = null;
      } else {
        if (pilot) { pilot.wasted++; pilot.roundTake++; } log(pickOf(SAY.cow)); card('COW', 'a real cow. the pilot drinks', '#EDF3EA', 'cow'); moo(0.09);
      }
      paintSpec(); paintRoster();
      if (f && f.role === 'bait' && c.husk > 0) { shown = f; f.ch.root.visible = true; ctx.canvas.style.filter = LAMP; } // a person: the saucer's lamp comes on, in colour
      if (pilot) { ctx.status(pilot.seat, { msg: `CAUGHT ${pilot.catches} · WRONG COWS ${pilot.roundTake}` }); }
    }
    const lampOff = () => { if (shown) { shown.ch.root.visible = false; shown = null; ctx.canvas.style.filter = NIGHT; } };
    function checkEnd() {
      if (phase !== 'hunt') return;
      const left = hiders().filter(f => f.role === 'cow').length;
      if (!left) endRound('The pilot caught everyone');
      else if (beams <= 0 && !beam) endRound('The pilot is out of beams');
    }

    // ----- cows: what a real cow does (and a bot in a costume, with the odd human slip) -----
    function cowAI(c, dt, bot) {
      if (c.freeze > 0) { c.freeze -= dt; c.wantV = 0; c.wantG = 0; return; }
      if (c.spook > 0) { c.spook -= dt; c.wantH = Math.atan2(c.dx, c.dz); c.wantV = TROT * 0.92; c.wantG = 0; return; }
      if ((c.aiT -= dt) <= 0) {
        const r = rnd(), calm = phase === 'hunt';
        if (r < (calm ? 0.42 : 0.25)) { c.mode = 'graze'; c.aiT = 2 + rnd() * 3.5; }
        else if (r < 0.88) { c.mode = 'walk'; c.aiT = 1.5 + rnd() * 3.5; c.dx = herd.x + c.ox + (rnd() - 0.5) * 3; c.dz = herd.z + c.oz + (rnd() - 0.5) * 2; c.spd = 0.95 + rnd() * 0.5; if (bot && rnd() < 0.06) c.trot = 0.8 + rnd() * 0.8; }
        else { c.mode = 'look'; c.aiT = 1 + rnd() * 2; c.lookTo = (rnd() - 0.5) * 1.6; if (rnd() < 0.18) sayMoo(c); }
      }
      if (c.mode === 'graze') { c.wantV = 0; c.wantG = 1; }
      else if (c.mode === 'look') { c.wantV = 0; c.wantG = 0; c.look += ((c.lookTo || 0) - c.look) * Math.min(1, dt * 2); }
      else { const dx = c.dx - c.x, dz = c.dz - c.z, d = hyp(dx, dz); c.wantG = 0; if (d < 0.6) { c.mode = 'graze'; c.aiT = 2 + rnd() * 3; c.wantV = 0; } else { c.wantH = Math.atan2(dx, dz); c.wantV = c.trot > 0 ? TROT : c.spd || 0.8; } }
      if (c.trot > 0) c.trot -= dt;
    }
    function cowInput(f, dt) {
      const c = f.cow, k = ctx.ctl(f.seat), m = Math.min(1, hyp(k.x, k.y)), graze = k.down(0), run = k.down(1);
      if (graze) { c.wantV = 0; c.wantG = 1; }
      else if (m > 0.15) { c.wantH = Math.atan2(k.x, -k.y); c.wantV = run ? TROT : WALK * Math.min(1, 0.3 + m * 0.8); c.wantG = 0; }
      else if (run) { c.wantH = c.h; c.wantV = TROT; c.wantG = 0; } // (RUN with the stick at rest: straight ahead)
      else { c.wantV = 0; c.wantG = 0; }
      if (c.wantV > 0 && f.lastMove <= 0) { ctx.vibrate(f.seat, 35); f.lastMove = 1.4; } if (c.wantV > 0) f.lastMove -= dt; else f.lastMove = 0;
    }
    const wriggle = (c, f) => { f.mash++; c.jolt = 1; ctx.vibrate(f.seat, 25); ctx.tone({ type: 'square', f0: 240 + f.mash * 60, f1: 200, dur: 0.07, vol: 0.05 }); };
    // a mouthful: head down on fresh grass for a moment. Then the grass here is gone and the cow has to walk on, like a cow
    function eat(f, dt) {
      const c = f.cow; if (f.role !== 'cow' || f.bites >= FULL || c.y > 0) return;
      const ate = hyp(c.x - f.bx, c.z - f.bz) < FRESH; if (ate !== f.ate) { f.ate = ate; cowScreen(f); }
      if (ate || c.g < 0.55 || c.v > 0.3) { f.biteT = 0; return; }
      if ((f.biteT += dt) < BITE_T) return;
      f.biteT = 0; f.bites++; f.bx = c.x; f.bz = c.z; f.ate = true; ctx.vibrate(f.seat, f.bites >= FULL ? 260 : 60); cowScreen(f); paintRoster(); ctx.noise && ctx.tone({ type: 'triangle', f0: 190, f1: 120, dur: 0.09, vol: 0.03 });
    }
    function moveCow(c, dt) {
      const turn = c.wantV > 2.2 ? 5.5 : 3.6, dh = ang(c.wantH - c.h);
      if (c.wantV > 0.05) c.h += Math.max(-turn * dt, Math.min(turn * dt, dh));
      const want = c.wantV * Math.max(0.15, Math.cos(Math.min(PI / 2, Math.abs(dh)))); // a cow turns before it walks
      c.v += (want - c.v) * Math.min(1, dt * (want > c.v ? 4.5 : 6)); if (c.v < 0.01) c.v = 0;
      c.g += ((c.wantG && c.v < 0.2 ? 1 : 0) - c.g) * Math.min(1, dt * 3.5); if (c.g > 0.05) c.look *= 1 - Math.min(1, dt * 3);
      c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt; c.walkP += dt * (c.v > 2 ? 12 : 7) * Math.min(1, c.v * 1.5); c.tailP += dt * (2 + c.v * 2);
      for (const s of SOLID) { const dx = c.x - s.x, dz = c.z - s.z, d = hyp(dx, dz), mn = s.r + CR; if (d < mn && d > 1e-4) { c.x = s.x + dx / d * mn; c.z = s.z + dz / d * mn; if (c.mode === 'walk' && !c.spook && !(c.F && !c.F.seat.bot)) c.aiT = Math.min(c.aiT, 0.25); } } // (a real cow that meets a wall thinks of something else)
      c.x = Math.max(-FX + 1.2, Math.min(FX - 1.2, c.x)); c.z = Math.max(-FZ + 1.2, Math.min(FZ - 1.2, c.z));
    }

    // ----- the autopilot (no pilot or a bot pilot): it watches for cows that act human, and sometimes guesses -----
    function autopilot(dt) {
      for (const c of cows) { if (c.gone) continue; const odd = (c.v > 2.2 && c.spook <= 0 ? 2.2 : 0) + (c.F ? 0.02 : 0); c.susp = c.susp * Math.pow(0.85, dt) + odd * dt; }
      if ((aiRe -= dt) <= 0 || !aiTgt || aiTgt.gone) { aiRe = 2 + rnd() * 2; let best = null, bs = -1; for (const c of cows) { if (c.gone) continue; const s = c.susp + rnd() * 0.9; if (s > bs) { bs = s; best = c; } } aiTgt = best; }
      if (!aiTgt) return { x: 0, y: 0, press: false };
      const dx = aiTgt.x - ufo.x, dz = aiTgt.z - ufo.z, d = hyp(dx, dz) || 1, sp = Math.min(1, d / 2);
      return { x: dx / d * sp, y: -dz / d * sp, press: d < 0.5 && sinceBeam > (TEST ? 4 : 6.5) && tR > (TEST ? 1 : 4) };
    }

    const proj = new THREE.Vector3(), COS = Math.cos(0.36), SIN = Math.sin(0.36);
    function fitCam(dt) {
      const a = camera.aspect, tf = Math.tan(camera.fov * PI / 360), h = Math.max((FZ + 2) / tf, (FX + 1.6) / (tf * a));
      camX += (ufo.x * 0.1 - camX) * Math.min(1, dt * 2); camZ += (ufo.z * 0.08 - camZ) * Math.min(1, dt * 2);
      const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0, sz = shake > 0 ? (Math.random() - 0.5) * shake : 0;
      camera.position.set(camX + sx, h * COS, camZ + h * SIN + sz + 0.75); camera.lookAt(camX + sx * 0.5, 0, camZ + 0.75 + sz * 0.5);
    }
    G.resize = () => fitCam(1);

    G.update = dt => {
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt);
      blades.rotation.z += dt * 1.4;
      if ((logT -= dt) <= 0) el.log.classList.remove('pop');
      if ((cardT -= dt) <= 0) el.card.classList.remove('on');
      if (phase === 'intro') { if (pt <= 0) { phase = 'hunt'; ufo.on = true; ctx.banner('IT IS HERE', 'Act like a cow', TEST ? 0.6 : 1.4); log('THE SAUCER IS OVERHEAD. ACT NATURAL.', true); ctx.tone({ type: 'sine', f0: 90, f1: 400, dur: 1.4, vol: 0.12 }); for (const c of cows) if (!c.F && rnd() < 0.5) { c.mode = 'graze'; c.aiT = 1 + rnd() * 3; } } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const hunting = phase === 'hunt';
      if (hunting) {
        tR += dt; sinceBeam += dt; cool -= dt;
        // the herd wanders to a new part of the field now and then, so whoever stands still ends up alone
        if ((herd.t -= dt) <= 0) { const hs = HERD_SPOTS[Math.floor(rnd() * HERD_SPOTS.length)]; herd = { x: hs[0], z: hs[1], t: 14 + rnd() * 8 }; }
        // a dog barks: the whole herd moves at once (cover for anyone who needs to go somewhere)
        if ((stirT -= dt) <= 0) { stirT = 15 + rnd() * 6; const s = pickOf(STIRS); log(`${s[0]}: ${s[1]}`, true); for (const c of cows) if (!c.F && !c.gone && c.y === 0) { c.mode = 'walk'; c.aiT = 2 + rnd() * 2; c.dx = herd.x + c.ox + (rnd() - 0.5) * 4; c.dz = herd.z + c.oz + (rnd() - 0.5) * 3; c.spd = 1.35 + rnd() * 0.45; c.freeze = rnd() * 0.4; if (rnd() < 0.25) sayMoo(c); } for (const f of hiders()) if (f.cow) ctx.vibrate(f.seat, 90); ctx.tone({ type: 'square', f0: 330, f1: 260, dur: 0.2, vol: 0.05 }); }
        const left = LIMIT - tR; if (left <= 10 && Math.ceil(left) !== lastBeep && left > 0) { if (lastBeep > 10) { log('THE MOTHERSHIP IS CALLING. 10 SECONDS.', true); hud.classList.add('ab-hot'); } lastBeep = Math.ceil(left); ctx.tone({ type: 'square', f0: 1200, f1: 1200, dur: 0.06, vol: 0.06 }); }
        if (tR >= LIMIT && !beam) endRound('Time is up');
      }
      // the saucer
      if (ufo.on) {
        let sx = 0, sy = 0, press = false;
        if (!pilot || pilot.seat.bot) { const a = autopilot(dt); sx = a.x; sy = a.y; press = a.press; } else { const k = ctx.ctl(pilot.seat); sx = k.x; sy = k.y; press = k.pressed(0); }
        const top = left10() ? 10 : 8.6; // (it answers in about a tenth of a second: a beam has to be put on a cow that walks)
        ufo.vx += (sx * top - ufo.vx) * Math.min(1, dt * 9); ufo.vz += (-sy * top - ufo.vz) * Math.min(1, dt * 9);
        ufo.x = Math.max(-FX, Math.min(FX, ufo.x + ufo.vx * dt)); ufo.z = Math.max(-FZ, Math.min(FZ, ufo.z + ufo.vz * dt));
        if (press) fire();
      }
      stepBeam(dt);
      // the reticle and the searchlight follow the saucer; the beam stands where it was fired
      ret.visible = ufo.on; ret.position.set(ufo.x, 0.06, ufo.z); ret.rotation.y = T0 * 0.6; retM.opacity = beam ? 0.35 : 0.7 + Math.sin(T0 * 6) * 0.15;
      const sweep = phase === 'intro' && round > 0, sk = sweep ? Math.max(0, pt / INTRO) : 0, swx = sweep ? Math.sin(T0 * 1.7) * 10 * sk : 0, swz = sweep ? Math.cos(T0 * 1.1) * 5 * sk : 0;
      spot.intensity = ufo.on ? 1.9 : sweep ? 1.9 * (1 - sk * 0.4) : 0; spot.position.set(ufo.x + swx, 22, ufo.z + swz + 0.01); spot.target.position.set(ufo.x + swx, 0, ufo.z + swz);
      const bOn = beam && (beam.st === 'lift' || beam.st === 'reveal' || beam.st === 'miss') ? 1 : 0, bf = bOn ? Math.min(1, beam.t * 6) * (beam.st === 'reveal' ? Math.max(0, 1 - beam.t) : 1) : 0;
      if (beam) { beamMesh.position.set(beam.x, UFO_H / 2, beam.z); pool.position.set(beam.x, 0.05, beam.z); }
      beamM.opacity = bf * (0.2 + Math.sin(T0 * 30) * 0.04); poolM.opacity = bf * 0.4; beamMesh.rotation.y += dt * 2;
      { const c = ufo.on && !beam && beams > 0 && cool <= 0 ? under(ufo.x, ufo.z) : beam && beam.st === 'charge' ? under(beam.x, beam.z) : null; lockM.opacity = c ? 0.9 : 0; if (c) { lockMesh.position.set(c.x, 0.09, c.z); lockMesh.scale.setScalar(1.15 + Math.sin(T0 * 9) * 0.05); } }
      if (shown) { const k = beam ? beam.t : 0, r = shown.ch.root; r.position.set(beam ? beam.x * 0.8 : 0, 0, beam ? beam.z * 0.6 : 0).lerp(camera.position, 0.3 + k * 0.06); // (up the line to the camera: it stays over its beam)
        r.rotation.set(-1.05 + Math.sin(k * 5) * 0.25, Math.sin(k * 3.1) * 0.5, Math.sin(k * 4) * 0.4); shown.ch.update(T0, dt); }
      riseM.opacity = bf * 0.5; for (let k = 0; k < RISE; k++) { const y = ((T0 * 4 + k * UFO_H / RISE) % UFO_H), w = BEAM_R + 0.2 - (BEAM_R - 0.15) * y / UFO_H; riseMesh.setMatrixAt(k, M.compose(v3.set(beam ? beam.x : 0, y, beam ? beam.z : 0), q.setFromEuler(e3.set(-PI / 2, 0, 0)), s3.set(w, w, w))); } riseMesh.instanceMatrix.needsUpdate = true;
      // the cows
      for (const f of F) if (f.cow && f.cow.F === f) { if (hunting || phase === 'intro') { if (f.seat.bot) cowAI(f.cow, dt, true); else if (!(beam && beam.cow === f.cow)) cowInput(f, dt); if (hunting) eat(f, dt); } }
      for (const c of cows) {
        c.jolt = Math.max(0, c.jolt - dt * 6); if (c.gone) { if (c.husk > 0) { c.husk -= dt; c.vy -= 9 * dt; c.y = Math.max(0, c.y + c.vy * dt); c.spin += c.y > 0 ? dt * 2 : 0; } continue; }
        const up = beam && beam.cow === c && beam.st !== 'reveal';
        if (up) { if (c.F && c.F.role === 'cow' && beam.st === 'lift') { const fl = c.F; if (fl.seat.bot) { if (rnd() < dt * 2.2) wriggle(c, fl); } else { const k = ctx.ctl(fl.seat); if (k.pressed(0) || k.pressed(1)) wriggle(c, fl); } } continue; }
        if (!c.F) { if (phase === 'over') { c.wantV = 0; c.wantG = 1; } else cowAI(c, dt, false); }
        if (!c.F && c.wantV > 0 && c.spook <= 0) { // a real cow does not walk into another cow: it stops and grazes instead
          const fx = Math.sin(c.wantH), fz = Math.cos(c.wantH);
          for (const o of cows) { if (o === c || o.gone || o.y > 0) continue; const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * fx + dz * fz; if (ahead > 0 && ahead < 1.9 && Math.abs(dx * fz - dz * fx) < 0.9) { c.wantV = 0; if (c.mode === 'walk') { c.mode = 'graze'; c.aiT = 1.5 + rnd() * 3; } break; } }
        }
        else if (phase === 'over') { c.wantV = 0; }
        moveCow(c, dt);
        if (phase === 'hunt' && c.v > 2.2 && (c.pingT = (c.pingT || 0) - dt) <= 0) { c.pingT = 0.8; ping(c); }
      }
      // cows push each other apart: each cow is two circles (front half, back half), since a cow is long
      for (const c of cows) { const fx = Math.sin(c.h) * 0.62, fz = Math.cos(c.h) * 0.62; c.px0 = c.x + fx; c.pz0 = c.z + fz; c.px1 = c.x - fx; c.pz1 = c.z - fz; }
      for (let i = 0; i < cows.length; i++) { const a = cows[i]; if (a.gone || a.y > 0) continue; for (let j = i + 1; j < cows.length; j++) { const b = cows[j]; if (b.gone || b.y > 0 || Math.abs(b.x - a.x) > 2.4 || Math.abs(b.z - a.z) > 2.4) continue;
        for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) { const dx = (w ? b.px1 : b.px0) - (u ? a.px1 : a.px0), dz = (w ? b.pz1 : b.pz0) - (u ? a.pz1 : a.pz0), d = hyp(dx, dz); if (d < 0.98 && d > 1e-4) { const p = Math.min(0.04, (0.98 - d) / 2); a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } } } }
      for (const c of cows) drawCow(c, T0); drawPings(dt);
      for (const k in PARTS) PARTS[k].m.instanceMatrix.needsUpdate = true; shadows.instanceMatrix.needsUpdate = true;
      // phones: where your cow is, once a second (and only when it changes)
      if (Math.floor(T0 * 2) !== Math.floor((T0 - dt) * 2)) for (const f of F) if (f.cow && f !== pilot && phase !== 'over') cowScreen(f);
      // the HUD
      const left = Math.max(0, Math.ceil(hunting ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); if (left !== shownLeft) { shownLeft = left; el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; } { const hot = hunting && left <= 10; if (hot !== clockHot) { clockHot = hot; el.clock.classList.toggle('hot', hot); } }
      for (const m of mooEls) { if (m.t <= 0) continue; m.t -= dt; if (m.t <= 0 || !m.c || m.c.gone) { m.d.classList.remove('pop'); m.t = 0; continue; } proj.set(m.c.x, 2.2, m.c.z).project(camera); m.d.style.translate = `${(proj.x * 50 + 50).toFixed(2)}vw ${(-proj.y * 50 + 50).toFixed(2)}vh`; }
      fitCam(dt);
    };
    const left10 = () => phase === 'hunt' && LIMIT - tR <= 10;
    G.dispose = () => { ctx.canvas.style.filter = ''; scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const k in PARTS) PARTS[k].m.dispose(); shadows.dispose(); pingMesh.dispose(); riseMesh.dispose(); for (const o of own) o.dispose && o.dispose(); for (const f of F) f.ch.dispose(); };
    for (const c of cows) c.placed = false;
    startRound(); fitCam(1);
    return G;
  },
};
