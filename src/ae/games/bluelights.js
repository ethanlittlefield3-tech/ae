// ---------- BLUE LIGHTS: a side-scrolling backyard chase that only gets faster. Last one not in handcuffs wins. ----------
// Everyone runs across the yards in seven lanes. Stick left/right: drop back or push ahead; up/down: change lanes. Buttons: jump, duck.
// JUMP waits a moment if it comes early, a tap on DUCK lasts, and DUCK in the air drops you to the ground (fence, then clothesline).
// A hit throws you back toward the flashlights on the left; reach them and you are busted. Busted players pick a lane for the police dogs.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { HEADS, LEGS, ARMS } from '../chars.js';
import { glowTex, halos, pools } from '../dress.js';
import { softPuffs } from '../puffs.js';

const LANES = 7, LANE_GAP = 0.85, LANE_Z0 = 0.8, COPS = -8.1, FRONT = 7.2, laneZ = l => LANE_Z0 - l * LANE_GAP;
const BUFFER = 0.16, TAP_DUCK = 0.34, DIVE = -11, SAFE = 0.45, SOLO = 60; // a jump pressed this early still counts; how long a tap ducks; how fast DUCK drops you; nothing hits right after a tumble; a run alone is won after this long
const KIND = {
  fence: { hw: 0.12, clear: 0.42, push: 7, word: 'JUMP', bits: [0xfbf8ee, 0xf4f1e6] },
  hedge: { hw: 0.42, clear: 0.5, push: 7, word: 'JUMP', bits: [0x349447, 0x2a7a3c, 0x5cc06a] },
  pool: { hw: 0.8, clear: 0.16, push: 3.4, soft: true, word: 'JUMP', bits: [0x9fe3ff, 0x39b7ff, 0xffffff] },
  line: { hw: 0.1, duck: true, push: 7, word: 'DUCK', bits: [0xff6fb5, 0xffffff, 0xffd23a, 0x3aa8ff] },
  gnome: { hw: 0.2, clear: 0.34, push: 6, lane: true, word: 'JUMP', bits: [0xe0322d, 0x2f6bd0, 0xffffff] }, // only in a couple of lanes
};
// stuff lying in single lanes: run over it to use it
const ITEM = { tramp: 'TRAMPOLINE', donut: 'DONUT', can: 'ENERGY DRINK' };
const CHATTER = [
  p => `ALL UNITS: ${p.n} SUSPECT${p.n === 1 ? '' : 'S'} STILL ON FOOT`,
  p => `SUSPECT ${p.name} HAS A ${HEADS[p.spec.head].name.toUpperCase()} FOR A HEAD`,
  p => `BE ADVISED: ${p.name} IS FLEEING ON ${LEGS[p.spec.legs].name.toUpperCase()}`,
  p => `${p.name} IS ARMED WITH ${ARMS[p.spec.arms].name.toUpperCase()}`,
  () => 'NOISE COMPLAINT UPGRADED TO "WHAT IS WRONG WITH THESE PEOPLE"',
  () => 'NEIGHBOR REPORTS FIREWORKS. INDOORS.',
  () => 'REQUESTING MORE DONUTS. FOR EVIDENCE.',
  p => `${p.name} JUST HURDLED A GRANDMA. SHE IS FINE. SHE IS FURIOUS.`,
];

export default {
  id: 'bluelights', title: 'BLUE LIGHTS', color: '#3FA0FF', phoneBg: '#081020', music: 'bluelights', musicVol: 0.42,
  tagline: 'The party got loud. The cops got called. Run.',
  tags: ['Side-scroller', 'Last one running', '3 runs'],
  story: 'Somebody set off fireworks indoors, and now the whole street is flashing red and blue. Cut through the backyards in the dark. Every run brings more cops: a helicopter, sprinklers, and an officer who really wants to use his taser. The last one not in handcuffs wins the run.',
  how: ['You run by yourself. Stick UP and DOWN to change lanes, LEFT and RIGHT to drop back or push ahead.', 'JUMP fences, hedges, pools and gnomes. DUCK under the clotheslines.', 'Grab stuff in your lane: a TRAMPOLINE launches you, a DONUT buys off one hit, an ENERGY DRINK sends you flying ahead.', 'Run 2 brings the helicopter (its light slows you) and sprinklers. Run 3 brings the taser: when your lane glows red, JUMP.', 'Every hit throws you back toward the flashlights. Reach them and you are busted. Busted? You get the police dog.'],
  phone: 'Stick: left and right to drop back or push ahead, up and down to change lanes.\nButtons: JUMP and DUCK.',
  drinks: 'Busted in a run: 1 sip. Whoever gets away the most hands out 2.',
  wins: 'Whoever gets away the most wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, RUNS = Math.max(1, ctx.opt('runs', 3)), rich = !ctx.test;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b18); scene.fog = new THREE.Fog(0x070b18, 26, 62);
    const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 140);
    scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x0c1424, 1.25));
    const moon = new THREE.DirectionalLight(0xc8d6ff, 1.5); moon.castShadow = ctx.quality.L().sh; moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -13, right: 16, top: 9, bottom: -8, near: 1, far: 40 }); moon.shadow.bias = -0.0005; scene.add(moon, moon.target);
    const flash = new THREE.PointLight(0xff2a2a, 170, 30, 1.5); scene.add(flash); // the squad car's bar: one light that changes colour (two taking turns cost every pixel twice)
    const own = []; const keep = o => { own.push(o); return o; }; // things to throw away at the end

    const sky = new THREE.Group(); scene.add(sky); // the stars and the moon ride along with the camera
    // ----- the ground: mown stripes so the speed shows -----
    {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#23553a'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#2e6a47'; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 900; i++) { const px = Math.random() * 256, lit = px < 128; x.fillStyle = Math.random() < 0.5 ? (lit ? '#3b7d55' : '#2f6a48') : (lit ? '#265b3c' : '#1b4630'); x.fillRect(px, Math.random() * 256, 1.5, 4 + Math.random() * 5); }
      for (let i = 0; i < 26; i++) { x.fillStyle = Math.random() < 0.6 ? '#e8e4c8' : '#ffd86a'; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3200 / 5, 6); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(3200, 30)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -Math.PI / 2; g.position.set(1500, 0, -6); g.receiveShadow = true; scene.add(g);
      const stars = new Float32Array(160 * 3); for (let i = 0; i < 160; i++) { stars[i * 3] = (Math.random() - 0.5) * 90; stars[i * 3 + 1] = 9 + Math.random() * 22; stars[i * 3 + 2] = -34; }
      const sg = keep(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.BufferAttribute(stars, 3));
      sky.add(new THREE.Points(sg, keep(new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.22, fog: false }))));
      const mo = new THREE.Mesh(keep(new THREE.CircleGeometry(1.7, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xf4f1d8, fog: false }))); mo.position.set(11, 15.5, -33); sky.add(mo);
    }
    // ----- the street behind the yards: houses, trees and a back fence, in chunks that are reused as they scroll off -----
    const CH = 13, chunks = [], glow = glowTex(keep);
    // nearest the camera: a flower bed along the front lawns, the sidewalk, the kerb and the road, with what stands out there
    function front(g, i) {
      g.add(P(new THREE.BoxGeometry(CH, 0.05, 1.3), 0x8d93a6, [0, 0.025, 2.95])); for (let k = 0; k < 7; k++) g.add(P(new THREE.BoxGeometry(0.05, 0.056, 1.3), 0x5f6578, [-CH / 2 + k * (CH / 7), 0.028, 2.95]));
      g.add(P(new THREE.BoxGeometry(CH, 0.09, 0.18), 0xb9bfd0, [0, 0.045, 3.7]), P(new THREE.BoxGeometry(CH, 0.03, 5), 0x2a2e3d, [0, 0.0, 6.28])); for (let k = 0; k < 3; k++) g.add(P(new THREE.BoxGeometry(1.7, 0.034, 0.14), 0xd8c26a, [-CH / 3 + k * (CH / 3), 0.004, 5.2]));
      const cols = [0xff6fb5, 0xffd23a, 0xffffff, 0xff8a4a, 0xb58cff];
      for (let k = 0; k < 9; k++) { const x = -CH / 2 + 0.5 + k * (CH / 9) + Math.random() * 0.5; if ((k + i) % 4 === 3) continue; const s = 0.2 + Math.random() * 0.12; g.add(P(new THREE.SphereGeometry(s, 7, 5), k % 2 ? 0x2f7d49 : 0x3b9157, [x, s * 0.5, 1.95], { s: [1.5, 0.9, 1] })); for (let q = 0; q < 3; q++) g.add(P(new THREE.SphereGeometry(0.055, 5, 4), cols[(k + q + i) % 5], [x - 0.2 + q * 0.2, s * 1.15, 1.98 + (q % 2) * 0.1])); }
      const mb = -4.6 + (i % 3) * 1.4; g.add(P(new THREE.BoxGeometry(0.09, 0.8, 0.09), 0x7a5a3c, [mb, 0.4, 2.36]), P(new THREE.BoxGeometry(0.3, 0.24, 0.46), [0xc8ccd8, 0x4a78c8, 0xc84a4a][i % 3], [mb, 0.9, 2.36]), P(new THREE.CylinderGeometry(0.15, 0.15, 0.46, 10), [0xc8ccd8, 0x4a78c8, 0xc84a4a][i % 3], [mb, 1.02, 2.36], { r: [Math.PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.03, 0.2, 0.1), 0xff3b30, [mb + 0.17, 1.1, 2.3]));
      if (i % 2) g.add(P(new THREE.CylinderGeometry(0.13, 0.16, 0.5, 10), 0xe0382c, [3.6, 0.27, 3.42]), P(new THREE.SphereGeometry(0.14, 9, 6), 0xe0382c, [3.6, 0.53, 3.42]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), 0xf0c040, [3.6, 0.36, 3.42], { r: [0, 0, Math.PI / 2] }));
      else for (const [dx, c] of [[0, 0x2f6b4a], [0.62, 0x3a4a78]]) g.add(P(new THREE.BoxGeometry(0.46, 0.66, 0.44), c, [2.6 + dx, 0.36, 3.3]), P(new THREE.BoxGeometry(0.5, 0.07, 0.5), c === 0x2f6b4a ? 0x245238 : 0x2c3a60, [2.6 + dx, 0.72, 3.3], { r: [0.05, 0, 0] }));
      g.add(P(new THREE.CylinderGeometry(0.05, 0.08, 4.6, 8), 0x3a4052, [5.6, 2.3, -5.9]), P(new THREE.BoxGeometry(0.08, 0.08, 1.1), 0x3a4052, [5.6, 4.6, -5.4]), P(new THREE.BoxGeometry(0.26, 0.1, 0.5), 0xffe7b0, [5.6, 4.53, -4.95])); // a lamp over the yard
      if (rich) for (const [dx, w, h] of [[-1.7, 1.1, 0.5], [1.9, 0.8, 0.6]]) g.add(P(new THREE.BoxGeometry(w, h, 0.5), 0x2f7d49, [dx * 1.6, h / 2, -10.2])); // bushes by the door
    }
    // the light it all stands in: a lamp's pool on the grass, a porch light, a lit doorstep
    const porch = i => { const g = new THREE.Group(); g.add(pools(keep, [[5.6, -3.6, 3.6, 2.9, 0xffc878, 0.34], [0, -9.6, 3, 1.5, 0xffb860, 0.5]], { tex: glow, y: 0.03, fog: true }), halos(keep, [[5.6, 4.45, -4.8, 1.1, 0xffd08a, 0.8], [i % 2 ? 0.9 : -0.9, 2.1, -10.4, 1.2, 0xffb45a, 0.75]], { tex: glow, at: [0, 6, 12], fog: true })); return g; };
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(), parts = new THREE.Group();
      if (!rich) { const w = 5.5 + Math.random() * 2, h = 3.4 + Math.random() * 1.6; parts.add(P(new THREE.BoxGeometry(w, h, 4), 0x3a4468, [0, h / 2, -14]), P(new THREE.ConeGeometry(w * 0.78, 2, 4), 0x2a3150, [0, h + 1, -14], { r: [0, Math.PI / 4, 0] })); }
      for (let k = 0; k < 2; k++) { const tx = -5 + k * 8.5 + Math.random() * 2, th = 2.7 + Math.random() * 1.4; parts.add(P(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 6), 0x5a4030, [tx, 0.8, -9.4]), P(new THREE.SphereGeometry(1.2, 8, 6), 0x2c7a45, [tx, th, -9.4], { s: [1, 1.25, 1] }), P(new THREE.SphereGeometry(0.8, 7, 5), 0x39935a, [tx + 0.5, th + 0.9, -9.2])); }
      parts.add(P(new THREE.BoxGeometry(CH, 1.2, 0.12), 0x6a5a48, [0, 0.6, -6.2])); for (let k = 0; k < 6; k++) parts.add(P(new THREE.BoxGeometry(0.16, 1.4, 0.16), 0x574838, [-CH / 2 + k * (CH / 6), 0.7, -6.15]));
      front(parts, i); g.add(bake(parts, [], { shadows: false }), porch(i)); g.position.x = i * CH - CH; scene.add(g); chunks.push(g);
    }
    // the library's houses replace the plain boxes once they are in (never in the headless test)
    if (rich) {
      const types = ['a', 'c', 'f', 'h', 'k'];
      types.forEach((ty, i) => ctx.lib(`kenney-suburban/building-type-${ty}.glb`, { shadows: false }).then(m => { if (dead) return; m.scale.setScalar(5.6); m.position.set(0, 0, -13.5); m.traverse(o => { if (o.isMesh) { o.receiveShadow = false; } }); chunks[i].add(m); }).catch(() => { }));
      ctx.lib('kenney-car-kit/police.glb', { shadows: false }).then(m => { if (dead) return; m.scale.setScalar(1.25); m.rotation.y = Math.PI / 2; car.add(m); carBox.visible = false; }).catch(() => { });
      for (const [nm, f] of [['bl-hit', 'kenney-impact/impactWood_medium_001.ogg'], ['bl-soft', 'kenney-impact/impactSoft_heavy_001.ogg'], ['bl-bust', 'kenney-impact/impactMetal_heavy_002.ogg'], ['bl-win', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    }
    // the squad car, ploughing along behind the yards with its lights on
    const car = new THREE.Group(), carBox = bake(Gp(P(new THREE.BoxGeometry(3.4, 0.8, 1.7), 0xf2f2f2, [0, 0.75, 0]), P(new THREE.BoxGeometry(1.8, 0.6, 1.5), 0x1a1a1a, [-0.1, 1.4, 0])), [], { shadows: false });
    const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.2, 1.1)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a }))); bar.position.set(0, 1.95, 0); car.add(carBox, bar); car.position.z = -7.9; scene.add(car);
    // the officers on foot at the left edge: reach them and it is over. Two on the first run, one more on each run after it
    const beamM = keep(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })), beamG = keep(new THREE.ConeGeometry(0.9, 4.2, 12, 1, true));
    const cops = [1, 5, 3, 6].map((lane, i) => {
      const ch = ctx.makeChar({ head: 0, arms: 1, legs: 4, color: 3 }, { shadows: false }); ch.root.rotation.y = Math.PI / 2;
      ch.body.add(bake(Gp(P(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 12), 0x16244a, [0, 1.3, 0]), P(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 12), 0x16244a, [0, 1.23, 0.08]), P(new THREE.SphereGeometry(0.05, 6, 5), 0xffd23a, [0, 1.3, 0.2])), [], { shadows: false }));
      const beam = new THREE.Mesh(beamG, beamM); beam.rotation.x = Math.PI / 2 + 0.28; beam.position.set(0, 0.55, 2.5); ch.root.add(beam);
      ch.st.move = 'run'; scene.add(ch.root); return { ch, z: laneZ(lane), ph: i * 2, t: i * 2, back: i > 1 ? 0.9 : 0 };
    });
    // ----- obstacles: three of each kind, built once and reused -----
    const Z_MID = LANE_Z0 - (LANES - 1) * LANE_GAP / 2, SPAN = LANES * LANE_GAP + 0.6;
    function build(kind) {
      const g = new THREE.Group();
      if (kind === 'fence') { for (const y of [0.25, 0.6]) g.add(P(new THREE.BoxGeometry(0.06, 0.09, SPAN), 0xf4f1e6, [0, y, Z_MID])); for (let z = -SPAN / 2; z <= SPAN / 2; z += 0.3) g.add(P(new THREE.BoxGeometry(0.07, 0.78, 0.14), 0xfbf8ee, [0.04, 0.39, Z_MID + z])); }
      else if (kind === 'hedge') { g.add(P(new THREE.BoxGeometry(0.85, 0.8, SPAN), 0x2a7a3c, [0, 0.4, Z_MID])); for (let z = -SPAN / 2 + 0.4; z < SPAN / 2; z += 0.75) g.add(P(new THREE.SphereGeometry(0.42, 8, 6), 0x349447, [(Math.random() - 0.5) * 0.3, 0.8, Z_MID + z])); }
      else if (kind === 'pool') { for (let i = 0; i < 3; i++) { const z = Z_MID + (i - 1) * (SPAN / 3); g.add(P(new THREE.CylinderGeometry(0.86, 0.86, 0.3, 18), 0x39b7ff, [0, 0.15, z], { s: [1, 1, 0.98] }), P(new THREE.CylinderGeometry(0.74, 0.74, 0.32, 18), 0x9fe3ff, [0, 0.15, z]), P(new THREE.SphereGeometry(0.16, 8, 6), 0xffd23a, [0.3, 0.38, z + 0.2])); } }
      else if (kind === 'gnome') { for (const dz of [-0.18, 0.18]) g.add(P(new THREE.ConeGeometry(0.15, 0.22, 8), 0x2f6bd0, [0, 0.11, dz]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xf1c9a5, [0, 0.27, dz]), P(new THREE.SphereGeometry(0.08, 8, 6), 0xffffff, [0.05, 0.22, dz], { s: [0.7, 1, 1] }), P(new THREE.ConeGeometry(0.11, 0.24, 8), 0xe0322d, [0, 0.45, dz])); }
      else { for (const z of [SPAN / 2, -SPAN / 2]) g.add(P(new THREE.CylinderGeometry(0.05, 0.05, 2, 6), 0x9a9a9a, [0, 1, Z_MID + z]), P(new THREE.BoxGeometry(0.06, 0.06, 0.7), 0x9a9a9a, [0, 1.95, Z_MID + z])); g.add(P(new THREE.BoxGeometry(0.03, 0.03, SPAN), 0xeeeeee, [0, 1.72, Z_MID])); const cols = [0xff6fb5, 0xffffff, 0xffd23a, 0x57d26b, 0xff6a2b, 0x3aa8ff, 0xf4f4f4]; for (let i = 0; i < LANES; i++) g.add(P(new THREE.BoxGeometry(0.05, 0.62 + (i % 3) * 0.08, 0.5), cols[i], [0, 1.72 - 0.34 - (i % 3) * 0.04, laneZ(i)])); }
      bake(g, [], { shadows: true }); g.visible = false; scene.add(g); return g;
    }
    const pool = {}; for (const k of Object.keys(KIND)) pool[k] = Array.from({ length: KIND[k].lane ? 6 : 3 }, () => build(k));
    // ----- things lying in a lane: trampolines, donuts, energy drinks -----
    function buildItem(kind) {
      const g = new THREE.Group();
      if (kind === 'tramp') { g.add(P(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), 0x111111, [0, 0.3, 0]), P(new THREE.TorusGeometry(0.42, 0.05, 6, 18), 0x3aa8ff, [0, 0.3, 0], { r: [Math.PI / 2, 0, 0] })); for (const a of [0, 1, 2, 3]) g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5), 0x9a9a9a, [Math.cos(a * 1.57 + 0.78) * 0.36, 0.15, Math.sin(a * 1.57 + 0.78) * 0.36])); }
      else if (kind === 'donut') g.add(P(new THREE.TorusGeometry(0.16, 0.08, 8, 14), 0xd9a066, [0, 0.45, 0]), P(new THREE.TorusGeometry(0.16, 0.05, 6, 14), 0xff6fb5, [0, 0.5, 0], { s: [1, 1, 0.6] }));
      else g.add(P(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 10), 0x9dff5a, [0, 0.45, 0]), P(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 10), 0x111111, [0, 0.45, 0]));
      bake(g, [], { shadows: false }); g.visible = false; scene.add(g); return g;
    }
    const itemPool = { tramp: [0, 1, 2, 3].map(() => buildItem('tramp')), donut: [0, 1, 2, 3].map(() => buildItem('donut')), can: [0, 1, 2, 3].map(() => buildItem('can')) };
    const items = []; // { kind, x, lane, mesh, used }
    // ----- the sprinkler: a plume of drops sweeping up and down the lanes, and the wet patch that shows where it reaches -----
    const DROPS = 46, sprinkler = { on: false, x: 0, z: 0, t: 0, g: new THREE.Group() }, M4 = new THREE.Matrix4(), OFF = new THREE.Matrix4().makeScale(0, 0, 0);
    sprinkler.g.add(bake(Gp(P(new THREE.CylinderGeometry(0.06, 0.1, 0.2, 8), 0x8a8f98, [0, 0.1, 0]), P(new THREE.SphereGeometry(0.07, 8, 6), 0xffb23a, [0, 0.22, 0])), [], { shadows: false }));
    { const wet = new THREE.Mesh(keep(new THREE.CircleGeometry(0.66, 20)), keep(new THREE.MeshBasicMaterial({ color: 0x5fc4ff, transparent: true, opacity: 0.3, depthWrite: false }))); wet.rotation.x = -Math.PI / 2; wet.position.y = 0.035; wet.scale.x = 0.75; sprinkler.g.add(wet); }
    sprinkler.drops = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.045, 6, 4)), keep(new THREE.MeshBasicMaterial({ color: 0xc4ecff })), DROPS); sprinkler.drops.frustumCulled = false; sprinkler.g.add(sprinkler.drops); sprinkler.g.visible = false; scene.add(sprinkler.g);
    function spray() { // each drop goes up and falls back inside the patch, on its own beat
      for (let i = 0; i < DROPS; i++) { const u = (sprinkler.t * 1.7 + i * 0.6180) % 1, a = i * 2.39996, r = 0.62 * Math.sqrt((i + 0.5) / DROPS) * u; M4.makeScale(1, 1.5, 1).setPosition(Math.cos(a) * r * 0.75, 0.22 + 4.2 * u * (1 - u) * (0.75 + (i % 5) * 0.08), Math.sin(a) * r); sprinkler.drops.setMatrixAt(i, M4); }
      sprinkler.drops.instanceMatrix.needsUpdate = true;
    }
    // ----- bits that fly off whatever gets hit (planks, leaves, washing, water), and dust off the lawn: one draw call each -----
    const BITS = 72, bits = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.16, 0.05, 0.09)), keep(new THREE.MeshLambertMaterial()), BITS), bit = Array.from({ length: BITS }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, s: 1 })), Q = new THREE.Quaternion(), AX = new THREE.Vector3(0.5, 0.3, 0.81).normalize(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), C1 = new THREE.Color(); let bitI = 0;
    bits.frustumCulled = false; bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < BITS; i++) { bits.setMatrixAt(i, OFF); bits.setColorAt(i, C1.set(0xffffff)); } scene.add(bits);
    function burst(x, y, z, cols, k = 9, up = 3.2) {
      for (let i = 0; i < k; i++) { const j = bitI = (bitI + 1) % BITS; Object.assign(bit[j], { t: 0.8 + Math.random() * 0.4, x: x + (Math.random() - 0.5) * 0.4, y: y + Math.random() * 0.4, z: z + (Math.random() - 0.5) * 0.6, vx: v * (0.35 + Math.random() * 0.6), vy: up * (0.5 + Math.random() * 0.7), vz: (Math.random() - 0.5) * 3.4, r: Math.random() * 6, w: (Math.random() - 0.5) * 22, s: 0.7 + Math.random() * 0.8 }); bits.setColorAt(j, C1.set(cols[i % cols.length])); }
      bits.instanceColor.needsUpdate = true;
    }
    function flyBits(dt) {
      let any = false;
      for (let i = 0; i < BITS; i++) { const b = bit[i]; if (b.t <= 0) continue; any = true; b.t -= dt; if (b.t <= 0) { bits.setMatrixAt(i, OFF); continue; } b.vy -= 12 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.w * dt; if (b.y < 0.05) { b.y = 0.05; b.vy *= -0.35; b.vx *= 0.5; b.vz *= 0.5; b.w *= 0.5; } const k = b.s * Math.min(1, b.t * 4); M4.compose(V1.set(b.x, b.y, b.z), Q.setFromAxisAngle(AX, b.r), V2.set(k, k, k)); bits.setMatrixAt(i, M4); }
      if (any) bits.instanceMatrix.needsUpdate = true;
    }
    const DUST = 26, dust = softPuffs(DUST, keep), dusty = Array.from({ length: DUST }, () => ({ t: 0, d: 1, x: 0, z: 0, s: 1, a: 0 })); let dustI = 0; scene.add(dust.mesh);
    function puff(x, z, s = 0.3, a = 0.3, d = 0.5) { dustI = (dustI + 1) % DUST; Object.assign(dusty[dustI], { t: d, d, x, z, s, a }); }
    function blowDust(dt) { for (let i = 0; i < DUST; i++) { const u = dusty[i]; if (u.t <= 0) continue; u.t -= dt; const k = 1 - Math.max(0, u.t) / u.d; dust.set(i, u.x, 0.1 + k * 0.3, u.z, u.s * (0.5 + k), 0xa9b79a, u.t > 0 ? u.a * (1 - k) : 0, 0.7); } dust.flush(); }
    // ----- the helicopter and its spotlight (run 2 on) -----
    const heli = { on: false, px: 2, z: 0, t: 0, y: 3, g: new THREE.Group() }; heli.g.scale.setScalar(0.8);
    heli.g.add(bake(Gp(P(new THREE.SphereGeometry(0.9, 12, 9), 0x3d5276, [0, 0, 0], { s: [1.6, 0.9, 0.9] }), P(new THREE.BoxGeometry(2.2, 0.2, 0.2), 0x3d5276, [-2, 0.1, 0]), P(new THREE.BoxGeometry(1.5, 0.16, 0.04), 0xf4f7ff, [-0.1, 0.02, 0.8]), P(new THREE.BoxGeometry(0.1, 0.6, 0.5), 0xf4f7ff, [-3.05, 0.3, 0]), P(new THREE.BoxGeometry(1.6, 0.06, 0.12), 0x1c2633, [0, -0.85, 0.5]), P(new THREE.BoxGeometry(1.6, 0.06, 0.12), 0x1c2633, [0, -0.85, -0.5]), P(new THREE.SphereGeometry(0.5, 10, 8), 0x9fd0ff, [0.75, 0.1, 0], { s: [1, 0.8, 0.9] })), [], { shadows: false }));
    heli.rotor = new THREE.Mesh(keep(new THREE.BoxGeometry(4.2, 0.04, 0.22)), keep(new THREE.MeshBasicMaterial({ color: 0x0b0f14 }))); heli.rotor.position.y = 0.75; heli.g.add(heli.rotor);
    { const disc = new THREE.Mesh(keep(new THREE.CircleGeometry(2.1, 28)), keep(new THREE.MeshBasicMaterial({ color: 0xbfd0ee, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }))); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.76; heli.g.add(disc); }
    heli.lamp = new THREE.Mesh(keep(new THREE.SphereGeometry(0.13, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0xff3b30 }))); heli.lamp.position.set(-3.05, 0.66, 0); heli.g.add(heli.lamp);
    const spotM = keep(new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    heli.beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.25, 1.15, 7, 16, 1, true)), spotM); heli.ring = new THREE.Mesh(keep(new THREE.CircleGeometry(1.15, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })));
    const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
    heli.ring.rotation.x = -Math.PI / 2; scene.add(heli.g, heli.beam, heli.ring); heli.g.visible = heli.beam.visible = heli.ring.visible = false;
    // ----- the taser: a red line down one lane, then ZAP (run 3 on) -----
    const taser = { on: false, lane: 0, t: 0, cool: 4, n: 0 }; // n: how often it has been out
    { // the lane it is aimed at glows from edge to edge of the lane; the bolt itself is a jagged strip
      const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.44, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.56, 'rgba(255,255,255,.55)'); g.addColorStop(0.82, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64);
      taser.mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, LANE_GAP * 1.05)), keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(cv)), color: 0xff2a2a, transparent: true, opacity: 0.5, depthWrite: false }))); taser.mesh.rotation.x = -Math.PI / 2;
      const K = 34, pos = [], ix = []; for (let i = 0; i <= K; i++) { const z = i % 2 ? 0.17 : -0.17, w = 0.035 + (i % 3) * 0.02, px = (i + (i * 7 % 5) * 0.12) / K - 0.5; pos.push(px, (i * 5 % 4) * 0.07, z - w, px, (i * 5 % 4) * 0.07 + 0.09, z + w); if (i < K) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      const bg = keep(new THREE.BufferGeometry()); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(ix); taser.bolt = new THREE.Mesh(bg, keep(new THREE.MeshBasicMaterial({ color: 0xe8f7ff, side: THREE.DoubleSide }))); taser.bolt.frustumCulled = false;
    }
    taser.mesh.visible = taser.bolt.visible = false; scene.add(taser.mesh, taser.bolt);
    const obs = []; // { kind, x, mesh, hit: Set }
    // ----- the police dogs: two of them, shared by everybody who is busted -----
    const caught = [], dogs = [0, 1].map(() => {
      const g = bake(Gp(P(new THREE.BoxGeometry(0.75, 0.34, 0.3), 0x96673d, [0, 0.42, 0]), P(new THREE.BoxGeometry(0.3, 0.3, 0.28), 0x96673d, [0.46, 0.62, 0]), P(new THREE.BoxGeometry(0.2, 0.12, 0.16), 0x2a1c12, [0.66, 0.56, 0]), P(new THREE.BoxGeometry(0.4, 0.2, 0.34), 0x1c3faa, [0, 0.5, 0]), P(new THREE.ConeGeometry(0.07, 0.16, 5), 0x2a1c12, [0.4, 0.83, 0.09]), P(new THREE.ConeGeometry(0.07, 0.16, 5), 0x2a1c12, [0.4, 0.83, -0.09]), P(new THREE.SphereGeometry(0.03, 6, 5), 0xffffff, [0.6, 0.67, 0.1]), P(new THREE.SphereGeometry(0.03, 6, 5), 0xffffff, [0.6, 0.67, -0.1]),
        ...[[-0.28, 0.1], [0.28, 0.1], [-0.28, -0.1], [0.28, -0.1]].map(([x, z]) => P(new THREE.BoxGeometry(0.1, 0.3, 0.08), 0x4a3320, [x, 0.15, z])), P(new THREE.BoxGeometry(0.08, 0.26, 0.06), 0x96673d, [-0.42, 0.62, 0], { r: [0, 0, 0.6] })), [], { shadows: true });
      g.visible = false; scene.add(g); return { on: false, px: 0, lane: 0, hit: false, cool: 0, by: null, g };
    }), dog = dogs[0];

    // ----- the runners -----
    const blob = keep(new THREE.CircleGeometry(0.42, 14)), blobM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    const R = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: moon.castShadow && 'lite' }); ch.root.rotation.y = Math.PI / 2;
      const lane = i + Math.floor((LANES - n) / 2), tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.95 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      if (!moon.castShadow) { const b = new THREE.Mesh(blob, blobM); b.rotation.x = -Math.PI / 2; b.position.y = 0.02; ch.root.add(b); }
      scene.add(ch.root); const donut = bake(Gp(P(new THREE.TorusGeometry(0.16, 0.07, 8, 14), 0xd9a066, [0, 0, 0], { r: [Math.PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.16, 0.045, 6, 14), 0xff6fb5, [0, 0.04, 0], { r: [Math.PI / 2, 0, 0] })), [], { shadows: false }); donut.position.y = ch.height + 0.18; donut.visible = false; ch.root.add(donut);
      return { seat, ch, lane, home: lane, z: laneZ(lane), px: 0, wx: 0, t: Math.random() * 9, buf: 0, duckT: 0, safe: 0, aim: 3, want: 3, eye: null, flub: false, msg: '', near: false, out: false, stun: 0, push: 0, duck: false, wins: 0, busts: 0, shield: false, donut, boost: 0, flick: 0, wet: 0 };
    });
    // a ring in your colour on the grass under your runner; once you are busted, an arrow at the left on the lane your dog will take
    const rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.34, 0.45, 26).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false })), n);
    const arrows = new THREE.InstancedMesh(keep(new THREE.ShapeGeometry(new THREE.Shape([[-0.42, 0.3], [0.05, 0.3], [0.42, 0], [0.05, -0.3], [-0.42, -0.3], [-0.12, 0]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })), n);
    for (const m of [rings, arrows]) { m.frustumCulled = false; m.renderOrder = 3; R.forEach((p, i) => { m.setColorAt(i, C1.set(ctx.color(p.seat))); m.setMatrixAt(i, OFF); }); scene.add(m); }

    // ----- the scanner -----
    hud.innerHTML = `<div class="speed"><i></i></div><div class="cops r"></div><div class="cops b"></div><div class="cue"></div><div class="scan"><i class="led"></i><div class="msg"></div><div class="run"></div><div class="mph">0<small>MPH</small></div></div><div class="perps">${R.map(p => `<span style="--pc:${ctx.color(p.seat)}">${p.seat.name}<b></b></span>`).join('')}</div>`;
    const el = { msg: hud.querySelector('.msg'), run: hud.querySelector('.run'), mph: hud.querySelector('.mph'), red: hud.querySelector('.cops.r'), blue: hud.querySelector('.cops.b'), cue: hud.querySelector('.cue'), speed: hud.querySelector('.speed'), perps: [...hud.querySelectorAll('.perps span')] };
    const say = m => { el.msg.textContent = m; };
    const tell = (p, msg) => { if (p.msg !== msg) { p.msg = msg; ctx.status(p.seat, { msg }); } }; // the line at the top of a phone, sent only when it changes

    const frame = { x: 0.6, w: 14 };
    let shake = 0, dead = false, phase = 'intro', pt = 0, run = 0, camX = 0, v = 0, tRun = 0, nextX = 0, T = 0, chat = 0, lastKind = '', lastX = 0, level = 0, lit = -1, mph = -1, cue = '';
    const G = { scene, camera, done: false, results: [], headline: '', R, obs, dog, dogs, items, heli, taser, sprinkler, get level() { return level; }, get phase() { return phase; }, get run() { return run; }, get speed() { return v; }, get camX() { return camX; } };

    function startRun() {
      run++; phase = 'intro'; pt = ctx.test ? 1 : 3; camX = 0; v = 0; tRun = 0; nextX = 24; lastKind = ''; for (const d of dogs) { d.on = false; d.g.visible = false; d.cool = 2; }
      chunks.forEach((g, i) => { g.position.x = i * CH - CH; }); // the street starts over with the run (it had scrolled far ahead: runs 2 and 3 had no houses)
      level = RUNS === 1 ? 2 : Math.min(2, run - 1);
      for (const o of obs) o.mesh.visible = false; obs.length = 0; for (const it of items) it.mesh.visible = false; items.length = 0;
      sprinkler.on = false; sprinkler.g.visible = false; taser.on = false; taser.mesh.visible = taser.bolt.visible = false; taser.cool = ctx.test ? 1 : 6;
      heli.on = level >= 1; heli.g.visible = heli.beam.visible = heli.ring.visible = heli.on; heli.px = 3; heli.t = 0; cops.forEach((c, i) => { c.ch.root.visible = i < 2 + level; });
      R.forEach((p, i) => { p.out = false; p.stun = 0; p.push = 0; p.px = n === 1 ? 0 : -2.4 + i * (4.8 / (n - 1)); p.lane = p.home; p.z = laneZ(p.lane); p.wx = p.px; p.buf = p.duckT = p.safe = 0; p.eye = null; p.duck = false; p.vz = 0; p.vx = 0; p.flick = 0; p.held = false; p.ch.root.rotation.x = 0; p.shield = false; p.donut.visible = false; p.boost = 0; p.wet = 0; p.ch.st.spin = 0; p.ch.st.y = 0; p.ch.st.vy = 0; p.ch.root.visible = true; ctx.screen(p.seat, { kind: 'stick', hint: 'Back / ahead · up / down: lane', buttons: ['JUMP', 'DUCK'] }); tell(p, `RUN ${run} OF ${RUNS}`); });
      el.run.textContent = `RUN ${run}/${RUNS}`; el.perps.forEach((e, i) => { e.classList.remove('out', 'near'); R[i].near = false; e.querySelector('b').textContent = R[i].wins ? '★'.repeat(R[i].wins) : ''; });
      say(level >= 2 ? 'TASER AUTHORIZED. HE HAS BEEN WAITING ALL NIGHT.' : level >= 1 ? 'AIR UNIT IS UP. STAY OUT OF THE LIGHT.' : 'NOISE COMPLAINT. UNITS RESPONDING.');
      ctx.banner(run === 1 ? 'GET READY' : `RUN ${run}`, level >= 2 ? 'the taser is out · jump when your lane glows red' : level >= 1 ? 'helicopter up · sprinklers on' : 'jump the fences · duck the clotheslines', ctx.test ? 0.8 : 2.4);
    }
    // twin: this one belongs with the one before it (one jump over both, or over the first and DUCK down under the washing)
    function spawn(twin = false) {
      if (level >= 1 && tRun > 5 && !sprinkler.on && Math.random() < 0.22) { Object.assign(sprinkler, { on: true, x: nextX, t: Math.random() * 6 }); lastX = nextX; lastKind = 'water'; sprinkler.g.visible = true; sprinkler.g.position.set(nextX, 0, 0); return; }
      const kinds = tRun < 6 ? ['fence', 'hedge', 'gnome'] : ['fence', 'hedge', 'pool', 'line', 'line', 'fence', 'gnome', 'gnome'];
      let kind = kinds[Math.floor(Math.random() * kinds.length)]; if (kind === lastKind && Math.random() < 0.6) kind = kinds[(kinds.indexOf(kind) + 1) % kinds.length];
      if (!pool[kind].some(m => !m.visible)) kind = kinds.find(k => pool[k].some(m => !m.visible)); // all of that kind are out: another one, not a hole in the course
      const mesh = kind && pool[kind].find(m => !m.visible); if (!mesh) return;
      // a jump lasts 0.79 s: two things to jump are either close enough for one jump or far enough apart for two (in between nobody could clear both)
      if (lastKind && lastKind !== 'line') nextX = KIND[kind].duck ? Math.max(nextX, lastX + v * 0.5) : twin ? lastX + v * 0.36 : Math.max(nextX, lastX + v * 0.84);
      lastKind = kind; lastX = nextX;
      if (KIND[kind].lane) { // gnomes stand in two or three lanes: change lanes to go round them
        const lanes = new Set(); const k = 2 + Math.floor(Math.random() * 2) + (v > 11 ? 1 : 0); while (lanes.size < k) lanes.add(Math.floor(Math.random() * LANES));
        for (const lane of lanes) { const m = pool[kind].find(m => !m.visible); if (!m) break; m.visible = true; m.rotation.set(0, 0, 0); m.position.set(nextX, 0, laneZ(lane)); obs.push({ kind, x: nextX, lane, mesh: m, hit: new Set() }); }
        return;
      }
      mesh.visible = true; mesh.rotation.z = 0; mesh.position.x = nextX; obs.push({ kind, x: nextX, mesh, hit: new Set() });
    }
    function spawnItem(x) {
      const r = Math.random(), kind = r < 0.4 ? 'tramp' : r < 0.7 ? 'donut' : 'can', mesh = itemPool[kind].find(m => !m.visible); if (!mesh) return;
      const lane = Math.floor(Math.random() * LANES); mesh.visible = true; mesh.position.set(x, 0, laneZ(lane)); items.push({ kind, x, lane, mesh, used: false });
    }
    function bust(p) {
      p.out = true; p.busts++; p.ch.st.move = 'sit'; shake = 0.75; el.perps[R.indexOf(p)].classList.add('out'); ctx.vibrate(p.seat, 300);
      ctx.sfx(ctx.hasSound('bl-bust') ? 'bl-bust' : 'buzz', 0.8); say(`${p.seat.name} IS IN CUSTODY`); chat = 3;
      p.aim = p.want = p.lane; p.held = true; p.flick = 0.3; p.shield = false; p.donut.visible = false; p.ch.st.spin = 0; p.ch.root.rotation.x = 0; for (let i = 0; i < 4; i++) puff(camX + p.px + i * 0.2, p.z, 0.45, 0.4, 0.7);
      ctx.screen(p.seat, { kind: 'stick', hint: 'Up / down: pick a lane', buttons: ['SIC \'EM'] }); tell(p, 'BUSTED');
    }
    function knock(p, kind) {
      if (p.shield && kind !== 'water' && kind !== 'light') { p.shield = false; p.donut.visible = false; say(`${p.seat.name} BRIBED AN OFFICER WITH A DONUT`); chat = 3; ctx.tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.12, vol: 0.12 }); return; }
      const K = KIND[kind] || { push: kind === 'taser' ? 8 : kind === 'water' ? 3 : 7, soft: kind === 'water' };
      if (kind === 'taser') { p.ch.st.spin = 0; say(`${p.seat.name} GOT TASED. VERY HAPPY ABOUT IT.`); chat = 3; } p.stun = K.soft ? 0.4 : 0.5; p.push = K.push * Math.max(1, v / 9); shake = Math.max(shake, K.soft ? 0.18 : kind === 'taser' ? 0.55 : 0.38); p.ch.st.squash = 1; ctx.vibrate(p.seat, K.soft ? 40 : 90);
      ctx.sfx(K.soft ? (ctx.hasSound('bl-soft') ? 'bl-soft' : 'thud') : (ctx.hasSound('bl-hit') ? 'bl-hit' : 'thud'), 0.8, 0.9 + Math.random() * 0.3);
    }
    // somebody busted lets a dog go down the lane their arrow is on
    function release(p) {
      const d = dogs.find(d => !d.on && d.cool <= 0); if (!d) return;
      Object.assign(d, { on: true, px: COPS - 1.4, lane: p.aim, hit: false, cool: 5.2, by: p }); d.g.visible = true;
      const t = R.filter(q => !q.out && q.lane === p.aim).map(q => q.seat.name); say(`K-9 UNIT RELEASED BY ${p.seat.name}. ${t.length ? 'TARGET: ' + t.join(' & ') : 'LANE ' + (p.aim + 1)}`); chat = 3;
      for (const q of R) if (!q.out && q.lane === p.aim) ctx.vibrate(q.seat, 120);
      ctx.tone({ type: 'square', f0: 520, f1: 300, dur: 0.12, vol: 0.2 }); ctx.tone({ type: 'square', f0: 560, f1: 300, dur: 0.12, vol: 0.2, at: 0.18 });
    }
    // up or down on the stick is a step of one lane: one right away, then one every 0.17 s while it is held. A push that is mostly sideways is not a step
    function laneStep(p, x, y, dt) {
      p.flick -= dt; const a = Math.abs(y);
      if (a > 0.5 && a > Math.abs(x) * 0.7) { if (p.flick <= 0) { p.flick = p.held ? 0.17 : 0.24; p.held = true; return Math.sign(y); } }
      else if (a < 0.35) { p.flick = 0; p.held = false; }
      return 0;
    }
    function endRun() {
      const left = R.filter(p => !p.out); phase = 'over'; pt = ctx.test ? 1.2 : 3.2; taser.on = false; taser.mesh.visible = taser.bolt.visible = false; for (const d of dogs) { d.on = false; d.g.visible = false; }
      if (left.length) { for (const p of left) { p.wins++; p.ch.st.move = 'cheer'; } ctx.banner(`${left.map(p => p.seat.name).join(' & ')} GOT AWAY`, n > 1 ? 'everyone else: that is a sip' : '', pt); ctx.sfx(ctx.hasSound('bl-win') ? 'bl-win' : 'ding', 0.8); say('SUSPECT LOST. REPEAT, SUSPECT LOST.'); }
      else { ctx.banner('EVERYBODY IS BUSTED', '', pt); say('ALL SUSPECTS IN CUSTODY. GOOD WORK.'); }
      for (const p of R) ctx.screen(p.seat, { kind: 'wait', title: p.out ? 'Busted' : 'You got away', body: p.out ? 'The back of a squad car is not that bad.' : 'Like a greased raccoon.' });
    }
    function finish() {
      const best = Math.max(...R.map(p => p.wins)), top = R.filter(p => p.wins === best && best > 0);
      G.results = R.map(p => ({ id: p.seat.uid, take: p.busts, give: top.includes(p) ? 2 : 0, win: top.includes(p), note: top.includes(p) ? `Got away ${p.wins}×` : p.busts ? `Busted ${p.busts}×` : 'Never caught' }));
      G.headline = top.length ? `${top.map(p => p.seat.name).join(' & ')} got away the most` : 'Nobody got away. Not once.';
      G.done = true;
    }
    // what a bot does: jump and duck on time, most of the time (it makes up its mind once for each thing that comes at it)
    function botCtl(p) {
      const x = camX + p.px, st = p.ch.st, o = obs.find(o => o.x > x - KIND[o.kind].hw - 0.27 && !o.hit.has(p) && !o.gone && (o.lane == null || o.lane === p.lane)), c = { x: p.px < -1.2 + p.home * 0.75 ? 0.7 : -0.1, y: 0, jump: false, duck: false, dive: false };
      const slip = k => { if (p.eye !== k) { p.eye = k; p.flub = Math.random() < 0.05 + Math.max(0, v - 9) * 0.012; } return p.flub; };
      if (o) { const d = o.x - x, K = KIND[o.kind]; if (d < v * 0.4 + 0.7 && !slip(o)) { if (K.duck) { if (d < v * 0.35 + 0.6) { c.duck = true; c.dive = st.y > 0; } } else if (d < v * 0.26 + K.hw + 0.2 && d > 0) c.jump = true; } }
      if (taser.on && taser.lane === p.lane && !taser.zap && taser.t < 0.3 && p.home % 4) c.jump = true;
      if (sprinkler.on && p.home % 3 && sprinkler.x > x && sprinkler.x - x < v * 0.2 && Math.abs(sprinkler.z - p.z) < 0.8) c.jump = true;
      if (heli.on && Math.abs(heli.z - p.z) < 1 && Math.abs(heli.px - p.px) < 2 && p.home % 2) c.y = p.lane < 3 ? 1 : -1;
      for (const d of dogs) if (d.on && !d.hit && d.lane === p.lane && d.px < p.px && p.px - d.px < 1.7 && p.home % 3 !== 1) c.jump = true;
      return c;
    }

    function flyHeli(dt) {
      heli.t += dt; heli.px = 1.5 + Math.sin(heli.t * 0.37) * 4.6; heli.z = Z_MID + Math.sin(heli.t * 0.61 + 1) * 2.4; heli.rotor.rotation.y += dt * 30;
      heli.lamp.visible = Math.sin(heli.t * 9) > 0; heli.g.position.set(camX + heli.px - 0.8, heli.y + Math.sin(heli.t * 1.3) * 0.12, -7.3); heli.g.rotation.z = Math.sin(heli.t * 0.37) * 0.12;
      heli.ring.position.set(camX + heli.px, 0.03, heli.z);
      // the beam runs from the nose to the circle on the grass
      _a.set(heli.g.position.x + 0.9, heli.g.position.y - 0.5, heli.g.position.z); _b.copy(heli.ring.position); _d.subVectors(_a, _b); const L = _d.length();
      heli.beam.position.addVectors(_a, _b).multiplyScalar(0.5); heli.beam.quaternion.setFromUnitVectors(_up, _d.normalize()); heli.beam.scale.set(1, L / 7, 1);
    }

    G.update = dt => {
      T += dt; pt -= dt;
      // the blue lights
      const fl = Math.floor(T * 5) % 2; if (fl !== lit) { lit = fl; flash.color.setHex(fl ? 0x2a5bff : 0xff2a2a); bar.material.color.copy(flash.color); el.red.style.opacity = fl ? 0 : 0.5; el.blue.style.opacity = fl ? 0.5 : 0; }
      if (phase === 'intro') { v = 0; if (heli.on) flyHeli(dt); if (pt <= 0) { phase = 'run'; ctx.banner('RUN!', '', 0.9); ctx.sfx('ding'); } }
      else if (phase === 'run') {
        tRun += dt; v = Math.min(15, 6 + tRun * 0.17) + Math.max(0, tRun - 75) * 0.5; camX += v * dt;
        while (nextX < camX + 26) { spawn(); if (v > 10.5 && Math.random() < Math.min(0.5, (v - 10.5) * 0.12)) { nextX += v * 0.46; spawn(true); } const gap = v * (Math.max(0.62, 2.0 - tRun * 0.026) + Math.random() * 0.45); if (Math.random() < (v > 11 ? 0.3 : 0.55)) spawnItem(nextX + gap / 2); nextX += gap; } // at top speed: tighter gaps, jump-then-duck combos, fewer goodies
        while (obs.length && obs[0].x < camX - 14) { obs[0].mesh.visible = false; obs.shift(); }
        while (items.length && items[0].x < camX - 14) { items[0].mesh.visible = false; items.shift(); }
        for (const it of items) if (!it.used) { it.mesh.rotation.y = T * 2.5; if (it.kind !== 'tramp') it.mesh.position.y = Math.sin(T * 4 + it.x) * 0.06; }
        // the sprinkler sweeps up and down the lanes
        if (sprinkler.on) {
          sprinkler.t += dt; sprinkler.z = Z_MID + Math.sin(sprinkler.t * 1.4) * (SPAN / 2 - 0.55); sprinkler.g.position.z = sprinkler.z; spray();
          if (sprinkler.x < camX - 14) { sprinkler.on = false; sprinkler.g.visible = false; }
        }
        // the helicopter drifts over the yards; its light slows whoever it lands on
        if (heli.on) flyHeli(dt);
        // the taser: one lane glows red, then ZAP. Jump it.
        if (level >= 2 && tRun > (ctx.test ? 2 : 4)) {
          if (!taser.on && (taser.cool -= dt) <= 0) {
            const alive = R.filter(p => !p.out), tgt = alive[Math.floor(Math.random() * alive.length)];
            if (tgt) { taser.n++; Object.assign(taser, { on: true, lane: tgt.lane, t: 1.25, zap: false }); taser.mesh.visible = true; taser.mesh.material.color.setHex(0xff2a2a); say(`TASER ON LANE ${tgt.lane + 1}. ${tgt.seat.name}, THIS IS PERSONAL.`); chat = 3; for (const p of alive) if (p.lane === tgt.lane) ctx.vibrate(p.seat, 120); ctx.tone({ type: 'sawtooth', f0: 900, f1: 1300, dur: 0.5, vol: 0.06 }); }
          }
          if (taser.on) {
            taser.t -= dt; const z = laneZ(taser.lane), len = FRONT - COPS + 6;
            taser.mesh.position.set(camX + (COPS + FRONT) / 2 + 2, 0.06, z); taser.mesh.scale.x = len; if (taser.zap) { taser.bolt.position.set(taser.mesh.position.x + Math.random() * 0.5, 0.2, z); taser.bolt.scale.set(len, 1, Math.floor(T * 30) % 2 ? 1 : -1); }
            if (!taser.zap) { taser.mesh.material.opacity = Math.floor(T * 10) % 2 ? 0.65 : 0.25;
              if (taser.t <= 0) { taser.zap = true; taser.t = 0.24; taser.bolt.visible = true; taser.mesh.material.color.setHex(0xbfe6ff); taser.mesh.material.opacity = 0.95; ctx.noise({ dur: 0.25, vol: 0.18 }); for (const p of R) if (!p.out && p.lane === taser.lane && p.ch.st.y < 0.3 && p.stun <= 0) knock(p, 'taser'); }
            } else if (taser.t <= 0) { taser.on = false; taser.mesh.visible = taser.bolt.visible = false; taser.cool = 3.6 + Math.random() * 2.4; }
          }
        }
        for (const d of dogs) {
          d.cool -= dt; if (!d.on) continue; d.px += 6.8 * dt; let up = Math.abs(Math.sin(T * 14)) * 0.12;
          for (const o of obs) { const dx = Math.abs(o.x - camX - d.px); if (dx < 1.3 && !KIND[o.kind].duck && (o.lane == null || o.lane === d.lane)) up = Math.max(up, 0.95 * (1 - dx * dx / 1.7)); } // (it clears the fences like a runner)
          d.g.position.set(camX + d.px, up, laneZ(d.lane)); d.g.rotation.z = Math.sin(T * 14) * 0.12; if (d.px > 11) { d.on = false; d.g.visible = false; }
        }
        if ((chat -= dt) <= 0) { chat = 4.5; const alive = R.filter(p => !p.out), p = alive[Math.floor(Math.random() * alive.length)]; if (p) say(CHATTER[Math.floor(Math.random() * CHATTER.length)]({ n: alive.length, name: p.seat.name, spec: p.seat.spec })); }
      } else if (phase === 'over') { v = Math.max(0, v - dt * 12); camX += v * dt; if (pt <= 0) { if (run >= RUNS) finish(); else startRun(); } }

      const kennel = dogs.some(d => !d.on && d.cool <= 0), rate = (9 + v * 0.55) / 14;
      for (const p of R) {
        const st = p.ch.st, c = ctx.ctl(p.seat), bot = p.seat.bot ? botCtl(p) : null, air = st.y > 0.001;
        if (p.out) {
          p.px -= (v * 0.9 + 1) * dt; if (p.px < -13) { p.px = -13; p.ch.root.visible = false; }
          if (phase === 'run') {
            if (p.seat.bot) { if ((p.flick -= dt) <= 0) { p.flick = 0.22; p.aim += Math.sign(p.want - p.aim); } if (Math.random() < dt * 0.25) { if (p.aim === p.want) release(p); const a = R.filter(q => !q.out); if (a.length) p.want = a[Math.floor(Math.random() * a.length)].lane; } }
            else { p.aim = Math.max(0, Math.min(LANES - 1, p.aim + laneStep(p, c.rx ?? c.x, c.ry ?? c.y, dt))); if (c.pressed(0)) release(p); }
            tell(p, kennel ? 'BUSTED: DOG READY' : 'BUSTED: DOGS OUT');
          }
        } else if (phase === 'run') {
          const sx = bot ? bot.x : c.x, duck = bot ? bot.duck : c.down(1);
          const nl = Math.max(0, Math.min(LANES - 1, p.lane + (bot ? laneStep(p, 0, bot.y, dt) : laneStep(p, c.rx ?? c.x, c.ry ?? c.y, dt)))); if (nl !== p.lane) { p.lane = nl; ctx.tone({ type: 'sine', f0: 420, f1: 500, dur: 0.05, vol: 0.04 }); }
          p.buf = (bot ? bot.jump : c.pressed(0)) ? BUFFER : p.buf - dt; p.duckT -= dt; // a jump pressed just before the feet are down (or the tumble is over) still counts
          if (bot ? bot.dive : c.pressed(1)) { p.duckT = TAP_DUCK; if (air && p.stun <= 0) st.vy = Math.min(st.vy, DIVE); }
          { const tz = laneZ(p.lane), dz = tz - p.z; p.vz = (p.vz || 0) + (dz * 160 - (p.vz || 0) * 22) * Math.min(dt, 0.05); p.z += p.vz * dt; if (Math.abs(dz) < 0.002 && Math.abs(p.vz) < 0.05) { p.z = tz; p.vz = 0; } p.ch.root.rotation.x = Math.max(-0.3, Math.min(0.3, -p.vz * 0.05)); } // a quick spring between lanes, leaning into it
          if (p.boost > 0) { p.boost -= dt; p.px += 3.4 * dt; if (Math.random() < dt * 22) puff(camX + p.px - 0.3, p.z, 0.3, 0.35, 0.4); } p.wet = Math.max(0, p.wet - dt); p.safe = Math.max(0, p.safe - dt);
          if (p.stun > 0) { p.stun -= dt; p.px -= p.push * dt; st.move = 'tumble'; st.spin += dt * 13; if (p.stun <= 0) { st.spin = 0; p.safe = SAFE; } }
          else {
            p.vx = (p.vx || 0) + (sx * 5.6 - (p.vx || 0)) * Math.min(1, dt * 10); p.px += (p.vx - 0.35) * dt; p.duck = !air && (duck || p.duckT > 0);
            if (p.buf > 0 && !air) { p.buf = 0; p.duckT = 0; p.ch.jump(5.5); p.duck = false; puff(camX + p.px, p.z, 0.3, 0.32); ctx.tone({ type: 'sine', f0: 300, f1: 620, dur: 0.12, vol: 0.08 }); }
            st.move = air ? 'air' : p.duck ? 'duck' : 'run';
            if (p.aloft && !air) { st.squash = Math.max(st.squash, 0.45); puff(camX + p.px, p.z, 0.42, 0.4); } else if (!air && Math.random() < dt * v * 0.12) puff(camX + p.px - 0.2, p.z, 0.2, 0.22, 0.4);
          }
          p.aloft = air;
          // two in one lane do not stand inside each other: they shoulder apart, a little
          for (const q of R) if (q !== p && !q.out && q.lane === p.lane && Math.abs(q.px - p.px) < 0.62 && p.px > COPS + 1.5) p.px += ((p.px - q.px) || (R.indexOf(p) - R.indexOf(q)) * 0.01 > 0 ? 1 : -1) * 0.9 * dt;
          p.px = Math.min(FRONT, p.px);
          const x = camX + p.px, xa = Math.min(x, p.wx), xb = Math.max(x, p.wx); p.wx = x; // (all the ground covered since the last frame: at full speed on a slow TV a frame is longer than a clothesline is wide)
          for (const o of obs) {
            const K = KIND[o.kind]; if (o.gone || o.hit.has(p) || xa > o.x + K.hw + 0.27 || xb < o.x - K.hw - 0.27 || (o.lane != null && o.lane !== p.lane)) continue;
            if (K.duck ? !(p.duck && !air) : st.y < K.clear) { o.hit.add(p); if (p.stun <= 0 && p.safe <= 0) { knock(p, o.kind); burst(o.x, K.duck ? 1.1 : 0.3, p.z, K.bits, K.lane ? 5 : 10); if (K.lane) { o.gone = true; o.vy = 5; } else if (!K.soft) o.wob = 1; } }
          }
          for (const d of dogs) if (d.on && !d.hit && d.lane === p.lane && Math.abs(d.px - p.px) < 0.55 && st.y < 0.35 && p.stun <= 0 && p.safe <= 0) { d.hit = true; const free = p.shield; knock(p, 'dog'); if (!free) { burst(x, 0.5, p.z, [0x6b4a2f, 0xffffff, C1.set(ctx.color(p.seat)).getHex()], 7); say(`K-9 GOT A PIECE OF ${p.seat.name}`); chat = 3; } }
          for (const it of items) {
            if (it.used || it.lane !== p.lane || xa > it.x + 0.45 || xb < it.x - 0.45 || st.y > 0.5) continue;
            it.used = true; it.mesh.visible = it.kind === 'tramp'; ctx.vibrate(p.seat, 50);
            if (it.kind === 'tramp') { st.vy = 8.4; st.y = Math.max(st.y, 0.01); st.spin = 0; p.stun = 0; say(`${p.seat.name} FOUND A TRAMPOLINE. OH NO. OH YES.`); chat = 2.5; ctx.tone({ type: 'sine', f0: 200, f1: 900, dur: 0.3, vol: 0.12 }); }
            else if (it.kind === 'donut') { p.shield = true; p.donut.visible = true; ctx.tone({ type: 'triangle', f0: 600, f1: 800, dur: 0.1, vol: 0.1 }); }
            else { p.boost = 1.6; say(`${p.seat.name} SHOTGUNNED AN ENERGY DRINK`); chat = 2.5; ctx.tone({ type: 'square', f0: 300, f1: 1200, dur: 0.25, vol: 0.06 }); }
          }
          if (sprinkler.on && !p.wet && p.stun <= 0 && p.safe <= 0 && xa < sprinkler.x + 0.3 && xb > sprinkler.x - 0.3 && Math.abs(p.z - sprinkler.z) < 0.62 && st.y < 0.55) { p.wet = 1; knock(p, 'water'); burst(x, 0.4, p.z, KIND.pool.bits, 8); }
          if (heli.on && Math.hypot(heli.px - p.px, heli.z - p.z) < 1.15) { p.px -= 1.8 * dt; if (Math.random() < dt * 0.6) { say(`AIR ONE HAS EYES ON ${p.seat.name}`); chat = 2; } }
          if (p.px < COPS) caught.push(p);
          const near = p.px < COPS + 3; if (near !== p.near) { p.near = near; el.perps[R.indexOf(p)].classList.toggle('near', near); }
          tell(p, taser.on && !taser.zap && taser.lane === p.lane ? 'TASER! JUMP!' : dogs.some(d => d.on && !d.hit && d.lane === p.lane && d.px < p.px) ? 'DOG! JUMP!' : near ? 'RIGHT BEHIND YOU!' : p.shield ? 'DONUT: ONE FREE HIT' : `RUN ${run} OF ${RUNS}`);
        } else if (phase === 'intro') { st.move = 'panic'; }
        st.rate = 14; p.t += dt * (phase === 'run' && !p.out ? rate : 1); p.ch.root.position.set(camX + p.px, 0, p.z); p.ch.update(p.t, dt); // (the legs run on a clock of their own: a rate that rises with the speed, times a clock that has run for minutes, spun them far too fast)
      }
      // several caught in the same moment: the one furthest ahead slips away if nobody else is left
      if (caught.length) { const free = R.filter(p => !p.out).length - caught.length; if (n > 1 && free <= 0) { caught.sort((a, b) => b.px - a.px); const lucky = caught.shift(); lucky.px = COPS + 0.4; } for (const p of caught) bust(p); caught.length = 0; }
      if (phase === 'run') { const left = R.filter(p => !p.out).length; if (left <= (n > 1 ? 1 : 0) || (n === 1 && tRun > SOLO)) endRun(); }
      for (const o of obs) { if (o.gone) { o.vy -= 14 * dt; o.mesh.position.x += (v + 4) * dt; o.mesh.position.y = Math.max(-1, o.mesh.position.y + o.vy * dt); o.mesh.rotation.z -= 14 * dt; } else if (o.wob > 0) { o.wob = Math.max(0, o.wob - dt * 2.2); o.mesh.rotation.z = Math.sin(o.wob * 22) * 0.16 * o.wob; } }
      flyBits(dt); blowDust(dt);
      // the street scrolls by in chunks
      for (const g of chunks) if (g.position.x < camX - CH * 2.2) g.position.x += CH * chunks.length;
      car.position.x = camX - 8.6 + Math.sin(T * 1.7) * 0.5; car.position.y = Math.abs(Math.sin(T * 9)) * 0.08; flash.position.set(camX - 10.5, 3.4, -3);
      cops.forEach(c => { if (!c.ch.root.visible) return; c.ch.st.rate = 14; c.t += dt * (v > 0.5 ? (8 + v * 0.5) / 14 : 1); c.ch.st.move = v > 0.5 ? 'run' : 'stomp'; c.ch.root.position.set(camX + COPS - 0.9 - c.back + Math.sin(T * 1.3 + c.ph) * 0.3, 0, c.z); c.ch.update(c.t, dt); });
      sky.position.x = camX;
      // faster = wider lens and streaks; hits shake the camera
      const fov = 36 + Math.max(0, v - 8) * 0.9; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 2); camera.updateProjectionMatrix(); }
      shake = Math.max(0, shake - dt * 1.8); const sh = shake * shake * 0.9, jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh;
      // the picture holds everybody still running, with room ahead to see what is coming: it closes in on a tight pack
      let x0 = 9, x1 = -9; for (const p of R) if (!p.out) { x0 = Math.min(x0, p.px); x1 = Math.max(x1, p.px); } if (x0 > x1) { x0 = -3; x1 = 3; } const lead = x1;
      for (const d of dogs) if (d.on && !d.hit) x0 = Math.min(x0, Math.max(COPS + 1.2, d.px + 1)); // a dog on its way is in the picture before it bites
      x0 = Math.max(COPS - 1.2, x0 - 2.6); x1 = Math.min(FRONT + 1.6 + v * 0.42, x1 + 3.6 + v * 0.42); const wide = Math.max(11.8, x1 - x0), ck = 1 - Math.exp(-dt * 2.2); frame.w += (wide - frame.w) * ck; frame.x += ((x0 + x1) / 2 - frame.x) * ck;
      const D = frame.w / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 1.2, lx = camX + frame.x, lz = Z_MID - 0.2;
      camera.position.set(lx + jx, 1.45 + D * 0.39 + jy, lz + D * 0.92); camera.lookAt(lx + jx * 0.5, 1.9 + Math.max(0, D - 11) * -0.03 + jy * 0.5, lz - Math.max(0, D - 11) * 0.12);
      { const h = D * 0.92 + 5.35, tilt = Math.atan((D * 0.39 - 0.45) / (D * 0.92)) - Math.atan(0.54 * Math.tan(camera.fov * Math.PI / 360)); heli.y = Math.max(2.5, Math.min(6, 1.45 + D * 0.39 - h * Math.tan(tilt))); } // the helicopter hangs just under the scanner, however far back the camera is
      const edge = frame.x - frame.w / 2, right = frame.x + frame.w / 2; let word = ''; if (phase === 'run') for (const o of obs) { const d = o.x - camX; if (d > right && o.lane == null && d - lead < v * 1.35) { word = KIND[o.kind].word; break; } }
      if (word !== cue) { cue = word; el.cue.textContent = word; el.cue.className = 'cue' + (word ? ' on ' + word.toLowerCase() : ''); } // what is coming, before it is in the picture
      R.forEach((p, i) => {
        const run = !p.out && phase !== 'over'; if (run) M4.makeScale(1 - Math.min(0.5, p.ch.st.y * 0.25), 1, 1 - Math.min(0.5, p.ch.st.y * 0.25)).setPosition(camX + p.px, 0.04, p.z); rings.setMatrixAt(i, run ? M4 : OFF);
        const d = p.out && phase === 'run' ? dogs.find(d => d.on && d.by === p) : null, k = kennel ? 1 + Math.sin(T * 7 + i) * 0.1 : 0.62; if (p.out && phase === 'run') { if (d) M4.makeScale(0.8, 1, 0.8).setPosition(camX + d.px + 1.1, 0.05, laneZ(d.lane)); else M4.makeScale(k, 1, k).setPosition(camX + edge + 1 + i * 0.22, 0.05, laneZ(p.aim)); } arrows.setMatrixAt(i, p.out && phase === 'run' ? M4 : OFF);
      }); rings.instanceMatrix.needsUpdate = arrows.instanceMatrix.needsUpdate = true;
      const sp = Math.max(0, Math.min(0.85, (v - 10.5) / 5)); if (Math.abs((el.speed._o || 0) - sp) > 0.02) { el.speed._o = sp; el.speed.style.opacity = sp.toFixed(2); el.speed.style.display = sp > 0.02 ? 'block' : 'none'; }
      moon.position.set(camX + 7, 13, 9); moon.target.position.set(camX, 0, -2);
      const m = Math.round(v * 2.237); if (m !== mph) { mph = m; el.mph.firstChild.textContent = m; }
    };
    G.dispose = () => { dead = true; for (const p of R) p.ch.dispose(); for (const c of cops) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRun();
    return G;
  },
};
