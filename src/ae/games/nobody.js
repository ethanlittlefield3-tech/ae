// ---------- DR. NOBODY: one friend is the patient, the rest each hold one tool. Five things out in four minutes. ----------
// Seen straight down from the lamp over the operating table. The patient is that friend's own body, lying on its back, with
// a belly full of holes, and in every hole something they swallowed at the party. Each surgeon holds one tool (TWEEZERS,
// MAGNET or PLUNGER) and the thing in each hole says which tool lifts it. Carry it along its winding hole to the way out
// without touching the sides: a touch is a BZZT, the thing falls back to the bottom, and the heart monitor takes a hit.
// Too many and the patient flatlines. The patient is wide awake: the stick squirms (a little), and three times a game
// the button TWITCHES the whole body (after a short warning everyone can see). The big thing in the gut takes two hands.
//   rules, holes, bots' aim and the drinks: nobody-logic.js
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { BELLY, TOOLS, TOOL, JUNK, HOLES, lengthOf, nearest, pointAt, halfWidth, sweep, deal, toolFor, canLift, handsFor, botAim, BODY, stepBody, HP, tally } from './nobody-logic.js';
import { rng } from '../rng.js';

const PI = Math.PI, TOP = 0.34, BX = 0.35, SPEED = 2.1, CARRY = 0.95;
const BOUND = { x0: -5.4, x1: 6.2, z0: -2.9, z1: 2.45 };
const TRAY = { x: 5.25, z: 2.15 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pick = a => a[(Math.random() * a.length) | 0];
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph: (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cap: (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s), tor: (r, t, s = 16, arc = PI * 2) => new THREE.TorusGeometry(r, t, 6, s, arc) };

const DOC = {
  intro: ['This is Dr. Nobody. I am on a boat. You will be fine. Probably.', 'Dr. Nobody here, on speakerphone. Whoever has the tweezers: you are the doctor now.', 'Dr. Nobody. I cannot come in. Just get the stuff out and do not touch the sides.'],
  go: 'Five things. Four minutes. Do NOT touch the sides.',
  zap: ['I heard that from the boat.', 'The SIDES. What did I say about the sides.', 'That is coming out of your pay. You do not get paid.', 'Again? He is not a toaster.', 'Steady hands, people.'],
  out: ['One out. Put it in the dish, not your pocket.', 'Lovely. Do not tell me what that was.', 'Out! Somebody frame that.', 'Nice. Keep going.'],
  twitch: 'HE IS GOING TO TWITCH! Hands still!',
  low: 'His heart is not happy. Neither am I. I am on a boat.',
  late: 'Thirty seconds. Pull faster. Carefully. Faster.',
  all: 'All five out. He is cured. Send him the bill.',
  flat: 'Flatline. I was never here. Nobody was here.',
  time: 'Time is up. He keeps whatever is still in there. It is his now.',
};
const OW = ['OW', 'THAT TICKLES', 'IS THAT A FORK', 'I CAN FEEL THAT', 'MOM?', 'NOT THE SPLEEN', 'WHO IS DRIVING', 'BZZT YOURSELF', 'MY INSURANCE', 'HURRY UP'];
const GROAN = ['ARE YOU EVEN A DOCTOR', 'I WANT A SECOND OPINION', 'I CAN SEE YOU SHAKING', 'IS THIS COVERED', 'I AM SO HUNGRY', 'WHO SAID TWEEZERS', 'DO NOT DROP IT', 'I REGRET EVERYTHING', 'TICKLE TICKLE', 'MAKE IT QUICK'];

// ---------- the things in the holes: built from a few shapes, sized to the hole's radius ----------
function junkMesh(k) {
  const W = 0xf4f4f4, s = JUNK[k].r / 0.13;
  let g;
  if (k === 'dice') g = Gp(P(G_.box(0.15, 0.15, 0.15), W, [0, 0.075, 0], { r: [0, 0.5, 0] }), P(G_.sph(0.025, 6, 4), 0xe0313b, [0, 0.155, 0]), P(G_.sph(0.022, 6, 4), 0x111111, [0.04, 0.155, 0.04]), P(G_.sph(0.022, 6, 4), 0x111111, [-0.04, 0.155, -0.04]));
  else if (k === 'ticket') g = Gp(P(G_.box(0.24, 0.02, 0.13), 0xff8ad8, [0, 0.01, 0], { r: [0, 0.3, 0] }), P(G_.box(0.16, 0.025, 0.03), 0x7a1f6a, [0, 0.015, 0], { r: [0, 0.3, 0] }));
  else if (k === 'pick') g = Gp(P(G_.cyl(0.13, 0.13, 0.03, 3), 0xb07cff, [0, 0.015, 0]));
  else if (k === 'tooth') g = Gp(P(G_.cap(0.07, 0.08), W, [0, 0.07, 0], { r: [0, 0, PI / 2] }), P(G_.cone(0.04, 0.09, 6), 0xf0e6c8, [-0.05, 0.03, 0], { r: [0, 0, PI] }), P(G_.cone(0.04, 0.09, 6), 0xf0e6c8, [0.05, 0.03, 0], { r: [0, 0, PI] }));
  else if (k === 'domino') g = Gp(P(G_.box(0.13, 0.05, 0.25), 0x16161a, [0, 0.025, 0]), P(G_.box(0.12, 0.052, 0.012), W, [0, 0.026, 0]), P(G_.sph(0.018, 6, 4), W, [0, 0.05, 0.06]), P(G_.sph(0.018, 6, 4), W, [0.03, 0.05, -0.06]), P(G_.sph(0.018, 6, 4), W, [-0.03, 0.05, -0.06]));
  else if (k === 'worm') g = Gp(P(G_.tor(0.08, 0.035, 12, PI * 1.3), 0x57d26b, [0, 0.035, 0], { r: [PI / 2, 0, 0] }), P(G_.sph(0.036, 8, 6), 0xff6a2b, [0.08, 0.035, 0]));
  else if (k === 'keys') g = Gp(P(G_.tor(0.06, 0.016), 0xc9ced4, [-0.05, 0.02, -0.04], { r: [PI / 2, 0, 0] }), P(G_.box(0.05, 0.02, 0.17), 0xd4b24a, [0.04, 0.02, 0.06], { r: [0, 0.5, 0] }), P(G_.box(0.05, 0.02, 0.15), 0xc9ced4, [-0.03, 0.02, 0.08], { r: [0, -0.3, 0] }), P(G_.box(0.09, 0.04, 0.12), 0x111111, [0.06, 0.03, -0.08]));
  else if (k === 'fork') g = Gp(P(G_.box(0.03, 0.02, 0.18), 0xd8dee4, [0, 0.015, 0.05]), P(G_.box(0.09, 0.02, 0.04), 0xd8dee4, [0, 0.015, -0.05]), ...[-0.035, 0, 0.035].map(x => P(G_.box(0.014, 0.02, 0.08), 0xd8dee4, [x, 0.015, -0.1])));
  else if (k === 'cap') g = Gp(P(G_.cyl(0.11, 0.11, 0.04, 14), 0xffc93c, [0, 0.02, 0]), P(G_.cyl(0.08, 0.08, 0.045, 12), 0xe0313b, [0, 0.022, 0]));
  else if (k === 'harmonica') g = Gp(P(G_.box(0.26, 0.06, 0.09), 0xc9ced4, [0, 0.03, 0]), P(G_.box(0.22, 0.062, 0.03), 0x2a2f33, [0, 0.031, 0.035]));
  else if (k === 'wrench') g = Gp(P(G_.box(0.04, 0.03, 0.2), 0x9aa4ae, [0, 0.02, 0.03], { r: [0, 0.6, 0] }), P(G_.tor(0.05, 0.022, 10), 0x9aa4ae, [-0.07, 0.02, -0.07], { r: [PI / 2, 0, 0] }));
  else if (k === 'spoon') g = Gp(P(G_.sph(0.07, 10, 6), 0xd8dee4, [0, 0.02, -0.07], { s: [0.8, 0.35, 1.1] }), P(G_.box(0.03, 0.02, 0.18), 0xd8dee4, [0, 0.02, 0.07]));
  else if (k === 'eight') g = Gp(P(G_.sph(0.13, 16, 12), 0x111114, [0, 0.13, 0]), P(G_.cyl(0.055, 0.055, 0.01, 12), W, [0, 0.255, 0]), P(G_.box(0.02, 0.012, 0.04), 0x111114, [0, 0.262, 0]));
  else if (k === 'duck') g = Gp(P(G_.sph(0.13), 0xffd21f, [0, 0.1, 0], { s: [1.25, 0.85, 1] }), P(G_.sph(0.08), 0xffd21f, [0.1, 0.22, 0]), P(G_.cone(0.04, 0.09, 8), 0xff7a1a, [0.2, 0.21, 0], { r: [0, 0, -PI / 2] }), P(G_.sph(0.016, 6, 5), 0x111111, [0.15, 0.27, 0.05]), P(G_.sph(0.016, 6, 5), 0x111111, [0.15, 0.27, -0.05]));
  else if (k === 'egg') g = Gp(P(G_.sph(0.11, 14, 10), 0xfff3dc, [0, 0.09, 0], { s: [1, 0.85, 1.3] }));
  else if (k === 'puck') g = Gp(P(G_.cyl(0.13, 0.13, 0.06, 18), 0x18181c, [0, 0.03, 0]), P(G_.cyl(0.1, 0.1, 0.062, 16), 0x2a2a30, [0, 0.031, 0]));
  else if (k === 'globe') g = Gp(P(G_.cyl(0.11, 0.13, 0.06, 14), 0x6b4426, [0, 0.03, 0]), P(G_.sph(0.12, 14, 10), 0xcfeeff, [0, 0.16, 0]), P(G_.cone(0.05, 0.1, 6), 0x2f8a4a, [0, 0.16, 0]));
  else if (k === 'buds') g = Gp(P(G_.cap(0.08, 0.1), W, [0, 0.08, 0], { r: [0, 0, PI / 2] }), P(G_.box(0.25, 0.01, 0.005), 0xb8c0c8, [0, 0.1, 0.081]));
  else if (k === 'chicken') g = Gp(P(G_.sph(0.24, 16, 12), 0xc8782e, [0, 0.14, 0], { s: [1.2, 0.7, 1] }), P(G_.cap(0.06, 0.16), 0xb0661f, [0.26, 0.12, 0.12], { r: [0, 0.6, PI / 2] }), P(G_.cap(0.06, 0.16), 0xb0661f, [0.26, 0.12, -0.12], { r: [0, -0.6, PI / 2] }), P(G_.sph(0.05, 8, 6), W, [0.4, 0.12, 0.2]), P(G_.sph(0.05, 8, 6), W, [0.4, 0.12, -0.2]), P(G_.sph(0.12, 10, 8), 0xd88a3e, [0, 0.24, 0], { s: [1.3, 0.4, 0.8] }));
  else if (k === 'gnome') g = Gp(P(G_.cyl(0.2, 0.24, 0.2, 14), 0x3aa8ff, [0, 0.1, 0]), P(G_.sph(0.12, 12, 10), 0xf0c4a0, [0, 0.26, 0]), P(G_.cone(0.15, 0.26, 12), 0xe0313b, [-0.12, 0.3, 0], { r: [0, 0, PI / 2] }), P(G_.sph(0.12, 10, 8), W, [0.1, 0.22, 0], { s: [0.8, 0.9, 1.1] }));
  else g = Gp(P(G_.sph(0.26, 18, 14), 0x23308a, [0, 0.26, 0]), ...[[0.06, -0.08], [-0.02, 0.02], [0.1, 0.06]].map(([x, z]) => P(G_.cyl(0.035, 0.035, 0.02, 8), 0x0a0d24, [x, 0.52, z])));
  g.scale.setScalar(JUNK[k].big ? 1 : s);
  return g;
}
// a tool in a gloved hand. The tip is at the group's origin; the handle leans back toward the bottom of the screen
function toolMesh(k, color) {
  const glove = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.2), m = 0xd8dee4;
  let g;
  if (k === 'tweezers') g = Gp(P(G_.box(0.035, 0.85, 0.02), m, [-0.04, 0.42, 0], { r: [0, 0, -0.08] }), P(G_.box(0.035, 0.85, 0.02), m, [0.04, 0.42, 0], { r: [0, 0, 0.08] }), P(G_.box(0.13, 0.08, 0.04), 0x8c96a0, [0, 0.82, 0]));
  else if (k === 'magnet') g = Gp(P(G_.tor(0.13, 0.05, 14, PI), 0xe0313b, [0, 0.2, 0], { r: [0, 0, 0] }), P(G_.box(0.1, 0.12, 0.1), 0xd8dee4, [-0.13, 0.13, 0]), P(G_.box(0.1, 0.12, 0.1), 0xd8dee4, [0.13, 0.13, 0]), P(G_.cyl(0.03, 0.03, 0.55, 8), 0x6b4426, [0, 0.6, 0]));
  else g = Gp(P(G_.cyl(0.09, 0.16, 0.16, 16), 0xe0313b, [0, 0.08, 0]), P(G_.cyl(0.03, 0.03, 0.8, 8), 0xc8964a, [0, 0.55, 0]));
  g.add(P(G_.sph(0.17, 14, 10), glove, [0, 0.95, 0], { s: [1, 0.85, 0.7] }), P(G_.cyl(0.13, 0.15, 0.2, 12), glove, [0, 1.12, 0]), P(G_.cap(0.05, 0.12), glove, [0.15, 0.92, 0.05], { r: [0, 0, -0.8] }));
  return g;
}
// a fat line: a strip under every leg of the line and a disc at every point, all in one geometry, flat on y
function fatLine(pts, w, y, seg = 18) {
  const gs = [];
  for (let i = 0; i < pts.length; i++) {
    const c = new THREE.CircleGeometry(w, seg).rotateX(-PI / 2); c.translate(pts[i][0], y, pts[i][1]); gs.push(c);
    if (i) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), p = new THREE.PlaneGeometry(L, w * 2).rotateX(-PI / 2); p.rotateY(-Math.atan2(bz - az, bx - ax)); p.translate((ax + bx) / 2, y, (az + bz) / 2); gs.push(p); }
  }
  const out = mergeGeometries(gs); gs.forEach(g => g.dispose()); return out;
}

export default {
  id: 'nobody', title: 'DR. NOBODY', color: '#3FE6D0', phoneBg: '#04201E', music: 'grampa', musicVol: 0.34,
  tagline: 'One of you swallowed five things. The rest of you are the doctor now.',
  tags: ['Steady hands', 'Surgeons vs the patient', '4 minutes'],
  story: 'Somebody at the party swallowed five things they should not have. The hospital is shut, and the doctor on call is Dr. Nobody, on speakerphone, from a boat. So the crew operates, live on the kitchen table. One of you is the patient, wide awake and very ticklish. Everyone else gets one tool from the drawer.',
  how: ['One friend is the PATIENT. Everyone else is a surgeon with one tool: TWEEZERS, MAGNET or PLUNGER.', 'Each thing in a hole says which tool lifts it. Hold GRAB on it, then carry it along its hole to the green way out.', 'Touch the side and BZZT: it drops back to the bottom and the heart monitor takes a hit. Too many and he flatlines.', 'The patient squirms with the stick and has three TWITCHES. The big thing in the gut takes two surgeons at once.'],
  phone: 'Surgeons: stick moves your tool, hold GRAB to carry, let go to put it down.\nPatient: stick squirms, TWITCH (3 a game), GROAN.',
  drinks: 'All five out: the patient drinks 2, and the surgeon who pulled the most hands out 2. A flatline: every surgeon drinks 1 (the last buzz drinks 2) and the patient hands out 2. Out of time: every surgeon drinks 1, the patient hands out 1.',
  wins: 'Surgeons: all five out before the clock. Patient: a flatline, or the clock.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), LIMIT = Math.max(20, ctx.opt('nbt', 240)), R = rng(ctx.opt('seed', (Math.random() * 1e9) | 0) | 0);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x072624);
    const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 60);
    camera.position.set(0.3, 12.6, 0.25); camera.up.set(0, 0, -1); camera.lookAt(0.3, 0, 0.25);
    const frame = (w, h) => { camera.aspect = w / h; const k = w / h < 1.6 ? 1.6 / (w / h) : 1; camera.position.y = 12.6 * k; camera.setViewOffset(w, h, 0, -0.035 * h, w, h); camera.updateProjectionMatrix(); }; frame(innerWidth, innerHeight);
    scene.add(new THREE.HemisphereLight(0xdff8f2, 0x0b2a26, 0.95));
    const sun = new THREE.DirectionalLight(0xfff4e6, 1.7); sun.position.set(-2.5, 12, 3.5); sun.target.position.set(0.3, 0, 0.3);
    sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map); sun.shadow.bias = -0.0008; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5, near: 1, far: 25 }); scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };

    // ----- who is who: one patient (the seed's pick, or ?nbpat=N), everyone else a surgeon with a tool by seat order -----
    const pIdx = clamp(ctx.opt('nbpat', Math.floor(R() * n)) | 0, 0, n - 1), patSeat = players[pIdx], docs = players.filter((_, i) => i !== pIdx);

    // ----- the room: floor tiles, the table, its sheet, a tray for what comes out, the monitor cart -----
    {
      const g = new THREE.Group();
      g.add(P(G_.box(30, 0.1, 20), 0x0d3d39, [0, -0.62, 0]));
      for (let i = -14; i <= 14; i += 1.4) g.add(P(G_.box(0.04, 0.01, 20), 0x0a302d, [i, -0.56, 0]), P(G_.box(30, 0.01, 0.04), 0x0a302d, [0, -0.56, i * 0.7]));
      g.add(P(G_.box(11.6, 0.4, 5.6), 0x9fb0ba, [0.3, -0.25, 0]), P(G_.box(11.3, 0.06, 5.3), 0x2fa596, [0.3, -0.02, 0]), P(G_.box(11.3, 0.01, 0.12), 0x6fd8c8, [0.3, 0.012, -2.4]), P(G_.box(11.3, 0.01, 0.12), 0x6fd8c8, [0.3, 0.012, 2.4]));
      // the kidney dish everything goes into
      g.add(P(G_.cyl(0.95, 0.8, 0.12, 24), 0xc9d2d9, [TRAY.x, 0.06, TRAY.z], { s: [1, 1, 0.62] }), P(G_.cyl(0.85, 0.85, 0.02, 24), 0x9aa8b2, [TRAY.x, 0.125, TRAY.z], { s: [1, 1, 0.62] }));
      // a little trolley of spare tools at the top, and the pillow
      g.add(P(G_.box(2.6, 0.1, 0.7), 0xc9d2d9, [-3.3, 0.05, -2.75]), P(G_.box(0.6, 0.04, 0.12), 0xd8dee4, [-4.1, 0.12, -2.7], { r: [0, 0.3, 0] }), P(G_.box(0.12, 0.04, 0.5), 0xe0313b, [-3.5, 0.12, -2.75]), P(G_.cyl(0.12, 0.12, 0.08, 10), 0xffb020, [-2.8, 0.13, -2.7]), P(G_.box(0.5, 0.06, 0.2), 0x6b4426, [-2.4, 0.12, -2.85], { r: [0, -0.4, 0] }));
      g.add(P(G_.box(1.3, 0.22, 2.0), 0xe8eef2, [-4.55, 0.11, 0], { r: [0, 0, 0] }));
      scene.add(bake(g, [], { shadows: false })); g.children.forEach(m => { m.receiveShadow = true; });
    }

    // ----- the patient: a belly with holes in it, and that friend's own head, arms and legs round it -----
    const pat = new THREE.Group(); pat.position.set(BX, 0, 0); scene.add(pat);
    const pcol = new THREE.Color(ctx.color(patSeat)), skin = new THREE.Color(0xf2c9a6).lerp(pcol, 0.22); // a body colour, warmed by the patient's own
    {
      const belly = P(G_.cyl(1, 1, TOP, 56), skin, [0, TOP / 2, 0], { s: [BELLY.ax, 1, BELLY.az] });
      const bits = Gp(belly, P(G_.cyl(0.11, 0.11, 0.01, 14), skin.clone().multiplyScalar(0.7), [0.75, TOP + 0.003, -0.1]), P(G_.cyl(0.07, 0.07, 0.01, 12), 0xe8909a, [-1.65, TOP + 0.003, -1.25]), P(G_.cyl(0.07, 0.07, 0.01, 12), 0xe8909a, [-1.65, TOP + 0.003, 1.25]));
      // boxer shorts where the legs start, in the patient's colour with dots
      const sh = P(G_.cyl(1, 1, TOP + 0.04, 40, 1), pcol, [BELLY.ax - 0.45, TOP / 2 + 0.01, 0], { s: [0.75, 1, BELLY.az * 0.62] }); bits.add(sh);
      for (let i = 0; i < 7; i++) bits.add(P(G_.cyl(0.06, 0.06, 0.01, 8), 0xffffff, [BELLY.ax - 0.85 + (i % 3) * 0.35, TOP + 0.03, -0.75 + i * 0.25]));
      pat.add(bake(bits, [], { shadows: L.sh })); bits.children.forEach(m => { m.receiveShadow = true; });
    }
    // the friend's own build, lying on its back: char "up" goes to -x (the head end), its face looks up at the lamp
    const ch = ctx.makeChar(patSeat.spec || {}, { shadows: 'lite' }), S = 2.35, lie = new THREE.Group(); lie.rotation.y = PI / 2; lie.scale.setScalar(S); lie.add(ch.root); ch.root.rotation.x = -PI / 2; pat.add(lie);
    const [torso, headP, armA, armB, legA, legB] = ch.body.children; torso.visible = false;
    {
      const hip = ch.hip, Ox = BELLY.ax - 0.55 + S * (hip + 0.02); lie.position.set(Ox, 0.32, 0); // the legs start under the shorts
      headP.position.y = (Ox + BELLY.ax - 0.05) / S - hip; // the neck at the head end of the belly
      const shY = (Ox + BELLY.ax - 0.85) / S - hip;
      for (const [a, s] of [[armA, -1], [armB, 1]]) a.position.set(s * 1.15 / S, shY, 0);
      for (const [l, s] of [[legA, -1], [legB, 1]]) l.position.set(s * 0.34 / S, 0.02, 0);
    }
    const ptag = ctx.nameTag(patSeat.name, ctx.color(patSeat), { scale: 1.1 }); ptag.position.set(-BELLY.ax - 0.9, 1.4, 1.05); pat.add(ptag);

    // ----- the holes: a steel rim, the dark inside, a darker middle, and a green ring at the way out. Each hole's rim is its own mesh (it flashes) -----
    const tonight = deal(R), holes = HOLES.map((h, i) => {
      const it = tonight[i], r = JUNK[it.k].r, w = halfWidth(h, r), Lh = lengthOf(h.pts), end = h.pts[h.pts.length - 1];
      const rimMat = keep(new THREE.MeshStandardMaterial({ color: 0xc4ced6, metalness: 0.55, roughness: 0.35, emissive: 0x000000 }));
      const rim = new THREE.Mesh(keep(fatLine(h.pts, w + 0.06, TOP + 0.004)), rimMat); rim.receiveShadow = true; pat.add(rim);
      const exitM = new THREE.Mesh(keep(new THREE.RingGeometry(w + 0.01, w + 0.08, 28).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0x3bff7a, transparent: true, opacity: 0.9, depthWrite: false })));
      exitM.position.set(end[0], TOP + 0.02, end[1]); pat.add(exitM);
      return { ...h, i, r, w, len: Lh, rim, rimMat, exitM, flash: 0 };
    });
    // the inside, darkest at the walls and lighter toward the middle, so it reads as a hole from straight above
    [[1, 0x1e0307, 0.008], [0.78, 0x430a12, 0.011], [0.5, 0x6a1420, 0.014], [0.22, 0x86202c, 0.017]].forEach(([k, col, y]) => { const gs = holes.map(h => fatLine(h.pts, h.w * k, TOP + y)), m = new THREE.Mesh(keep(mergeGeometries(gs)), keep(new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }))); gs.forEach(g => g.dispose()); m.receiveShadow = true; pat.add(m); });

    // ----- the junk -----
    const items = tonight.map((t, i) => {
      const h = holes[i], j = JUNK[t.k], mesh = bake(junkMesh(t.k), [], { shadows: L.sh }); scene.add(mesh);
      return { i, k: t.k, name: j.name, tool: j.tool || null, big: !!j.big, r: j.r, hole: h, lx: h.pts[0][0], lz: h.pts[0][1], state: 'in', by: [], mesh, wx: 0, wz: 0, vx: 0, vz: 0, fly: 0, rot: R() * PI * 2, zaps: 0 };
    });
    for (const it of items) it.mesh.rotation.y = it.rot;

    // ----- the surgeons: a tool in a glove, a ring under the tip, a name -----
    const ringM = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.09, 0.14, 20).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })), 8); ringM.frustumCulled = false; ringM.count = 0; scene.add(ringM);
    const F = docs.map((seat, i) => {
      const tool = toolFor(i), root = new THREE.Group(), mesh = bake(toolMesh(tool, ctx.color(seat)), [], { shadows: L.sh }); mesh.rotation.x = 0.95; root.add(mesh); scene.add(root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.8 }); tag.position.set(0, 0.9, 1.05); root.add(tag);
      const x = -2.6 + i * 1.15, z = 2.25;
      return { seat, i, tool, root, mesh, tag, x, z, vx: 0, vz: 0, held: null, suck: 0, stun: 0, dip: 0, out: 0, zaps: 0, active: !!seat.bot, auto: !!seat.bot, msg: '', b: { t: 1 + Math.random() * 2, nap: 1 + Math.random() * 2, slip: 0, drop: 0 } };
    });
    const awakeDocs = () => F.filter(f => f.seat.bot || f.seat.kb || f.auto || f.seat.on !== false);
    const awakeTools = () => [...new Set(awakeDocs().map(f => f.tool))];

    // ----- the HUD -----
    hud.insertAdjacentHTML('beforeend', `<div class="flash"></div><div class="vign"></div>
      <div class="mon"><canvas width="360" height="96"></canvas><div class="bpm"><b>72</b><small>BPM</small></div><div class="hp"><i></i></div></div>
      <div class="chart"><h3>PATIENT</h3><h2>${esc(patSeat.name)}</h2><p>SWALLOWED:</p><ul></ul></div>
      <div class="clock"><b>4:00</b><div class="tw"></div><small>TWITCHES LEFT</small></div>
      <div class="say"></div><div class="tell">!!</div><div class="bubble"></div><div class="stamp"></div>${Array.from({ length: 10 }, () => '<div class="pop"></div>').join('')}`);
    const el = { mon: hud.querySelector('.mon'), cv: hud.querySelector('.mon canvas'), bpm: hud.querySelector('.bpm b'), hp: hud.querySelector('.hp i'), list: hud.querySelector('.chart ul'), clock: hud.querySelector('.clock b'), clockBox: hud.querySelector('.clock'), tw: hud.querySelector('.clock .tw'), say: hud.querySelector('.say'), tell: hud.querySelector('.tell'), bubble: hud.querySelector('.bubble'), stamp: hud.querySelector('.stamp'), flash: hud.querySelector('.flash'), vign: hud.querySelector('.vign'), pops: [...hud.querySelectorAll('.pop')] };
    const g2 = el.cv.getContext('2d'), trace = new Float32Array(160); let tracei = 0, beatPh = 0, traceAcc = 0, spike = 0;
    const say = t => { el.say.textContent = t; el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); };
    const pops = []; let popI = 0;
    const pop = (x, z, text, kind = '', y = 0.6) => { const d = el.pops[popI++ % el.pops.length]; d.textContent = text; d.className = 'pop ' + kind; void d.offsetWidth; d.classList.add('on'); pops.push({ d, x, y, z, t: 1.5 }); };
    const flash = col => { el.flash.style.background = col; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); };
    let bubbleT = 0; const bubble = (t, secs = 1.6) => { el.bubble.textContent = t; el.bubble.classList.add('on'); bubbleT = secs; };

    // ----- the state -----
    let phase = 'intro', pt = ctx.test ? 1 : 5, T = 0, left = LIMIT, hp = HP.start, end = '', killer = null, tw = BODY.twitches, tell = 0, twGap = 0, twLast = -9, tdir = [0, 0], lateSaid = false, lowSaid = false;
    const body = { x: 0, z: 0, vx: 0, vz: 0 }, squirm = { x: 0, z: 0 }, P_ = { seat: patSeat, active: !!patSeat.bot, twitches: 0, caused: 0, groanT: 0, b: { t: 2 }, auto: !!patSeat.bot };
    const G = { scene, camera, done: false, results: [], headline: '', F, items, holes, patient: P_, get phase() { return phase; }, get hp() { return hp; }, set hp(v) { hp = v; }, get left() { return left; }, set left(v) { left = v; }, get body() { return body; }, get twitches() { return tw; }, get tell() { return tell; }, get end() { return end; } };
    const worldOf = it => ({ x: BX + body.x + it.lx, z: body.z + it.lz });
    const tipOf = f => ({ x: f.x, z: f.z });
    const surfY = (x, z) => (((x - BX - body.x) / BELLY.ax) ** 2 + ((z - body.z) / BELLY.az) ** 2 < 1 ? TOP : 0.02);

    if (!ctx.test) for (const [nm, f] of [['nb-thwop', 'kenney-impact/impactSoft_medium_002.ogg'], ['nb-clink', 'kenney-impact/impactMetal_light_001.ogg'], ['nb-out', 'kenney-interface/confirmation_002.ogg'], ['nb-win', 'kenney-jingles/jingles_PIZZI09.ogg'], ['nb-lose', 'kenney-jingles/jingles_SAX07.ogg'], ['nb-groan', 'kenney-interface/question_002.ogg']]) ctx.sound(nm, f);
    const buzz = () => { ctx.tone({ type: 'square', f0: 118, f1: 96, dur: 0.38, vol: 0.09 }); ctx.tone({ type: 'sawtooth', f0: 236, f1: 190, dur: 0.3, vol: 0.05 }); };

    // ----- the phones -----
    function docScreen(f) {
      const lab = f.held ? { label: 'LET GO', sub: 'puts it down' } : { label: 'GRAB', sub: TOOL[f.tool].name.toLowerCase() };
      ctx.screen(f.seat, { kind: 'stick', hint: 'Move the ' + TOOL[f.tool].name.toLowerCase(), buttons: [lab] });
    }
    function patScreen() { ctx.screen(patSeat, { kind: 'stick', hint: 'Squirm', buttons: [{ label: 'TWITCH', sub: tw ? `${tw} left` : 'none left' }, { label: 'GROAN', sub: 'say something' }] }); }
    for (const f of F) docScreen(f);
    patScreen();
    function docMsg(f) {
      if (phase === 'intro') return `${TOOL[f.tool].name}. ${TOOL[f.tool].how}`;
      if (f.stun > 0) return 'BZZT! Hands shaking…';
      if (f.held) return `Carry ${f.held.name} to the green ring. Slowly.`;
      const at = awakeTools(), mine = items.filter(it => it.state === 'in' && !it.big && canLift(it.k, f.tool, at)), big = items.find(it => it.big && it.state === 'in');
      if (mine.length) return `${TOOL[f.tool].name}: ${mine.map(it => `${it.name} (${it.hole.name})`).join(', ')}`;
      if (big) return `Help with ${big.name} in ${big.hole.name}: it takes two hands.`;
      return 'Nothing left for your tool. Keep your hands out of the way.';
    }
    function paint() {
      const at = awakeTools();
      el.list.innerHTML = items.map(it => {
        const who = it.big ? `${handsFor(awakeDocs().length)} HANDS` : canLift(it.k, it.tool, at) && !at.includes(it.tool) ? 'ANY TOOL' : TOOL[it.tool].name;
        const col = it.big ? '#FFFFFF' : TOOL[it.tool].col, st = it.state === 'out' ? ' out' : it.by.length ? ' held' : '';
        return `<li class="${st}"><span class="tl" style="--tc:${col}">${who}</span><span class="nm">${esc(it.name)}</span><span class="wh">${it.state === 'out' ? 'OUT' : esc(it.hole.name)}</span></li>`;
      }).join('');
      el.tw.innerHTML = Array.from({ length: BODY.twitches }, (_, i) => `<i class="${i < tw ? 'on' : ''}">⚡</i>`).join('');
      for (const f of F) { const m = docMsg(f); if (m !== f.msg) { f.msg = m; ctx.status(f.seat, { msg: m }); } }
      const pm = phase === 'intro' ? 'You are the PATIENT. Squirm with the stick, TWITCH three times, GROAN whenever.' : tell > 0 ? 'TWITCHING…' : tw ? `TWITCH when they are carrying something. ${tw} left.` : 'No twitches left. Squirm. Groan.';
      if (pm !== P_.msg) { P_.msg = pm; ctx.status(patSeat, { msg: pm }); }
    }

    // ----- grabbing, carrying, the BZZT, out -----
    function release(f, quiet) {
      const it = f.held; if (!it) return; f.held = null; it.by = it.by.filter(x => x !== f); if (!quiet) docScreen(f);
      if (!it.by.length) { it.vx = it.vz = 0; }
    }
    function grab(f, it) {
      if (it.by.includes(f)) return; it.by.push(f); f.held = it; f.suck = 0; docScreen(f);
      if (!it.big) { const w = worldOf(it); it.wx = w.x; it.wz = w.z; it.vx = it.vz = 0; }
      ctx.sfx(f.tool === 'plunger' ? 'nb-thwop' : 'nb-clink', 0.6, f.tool === 'magnet' ? 0.8 : 1.3); ctx.vibrate(f.seat, 30);
      if (it.big && it.by.length < handsFor(awakeDocs().length)) pop(worldOf(it).x, worldOf(it).z, 'NEEDS ANOTHER HAND', 'warn');
    }
    function zap(it, f, at) {
      const w = { x: BX + body.x + at.x, z: body.z + at.z };
      for (const o of [...it.by]) { release(o); o.stun = 0.7; }
      it.lx = it.hole.pts[0][0]; it.lz = it.hole.pts[0][1]; it.zaps++; it.hole.flash = 1;
      f.zaps++; hp = Math.max(0, hp - HP.zap); killer = f.seat.uid; spike = 1; if (T - twLast < 1) P_.caused++;
      buzz(); flash('#ff2a3a'); ctx.vibrate(f.seat, 320); ctx.vibrate(patSeat, 120);
      pop(w.x, w.z, 'BZZT!', 'bad'); bubble(pick(OW), 1.4); if (Math.random() < 0.5) say(pick(DOC.zap));
      if (hp <= 0) finish('flat');
      else if (hp <= HP.start * 0.35 && !lowSaid) { lowSaid = true; say(DOC.low); }
      paint();
    }
    function takeOut(it) {
      if (it.state !== 'in') return;
      const w = worldOf(it), credit = [...it.by]; for (const o of credit) { o.out++; release(o); }
      it.state = 'fly'; it.fly = 0; it.wx = w.x; it.wz = w.z; it.fx = w.x; it.fz = w.z; it.slot = items.filter(x => x.state === 'out' || x.state === 'fly').length - 1;
      ctx.sfx('nb-out', 0.8); ctx.tone({ type: 'triangle', f0: 660, f1: 1320, dur: 0.18, vol: 0.06 });
      pop(w.x, w.z, `${it.name}: OUT`, 'good'); say(pick(DOC.out)); for (const o of credit) ctx.vibrate(o.seat, 60);
      if (items.every(x => x.state !== 'in')) finish('all');
      paint();
    }
    // carry: move a held thing toward where its hands want it, through the hole, a small step at a time
    function carry(it, dt) {
      const need = it.big ? handsFor(awakeDocs().length) : 1;
      if (it.by.length < need) return;
      let tx, tz;
      if (it.big) { tx = it.by.reduce((a, f) => a + f.x, 0) / it.by.length; tz = it.by.reduce((a, f) => a + f.z, 0) / it.by.length; }
      else if (it.by[0].tool === 'magnet') { const f = it.by[0]; it.vx += ((f.x - it.wx) * 70 - it.vx * 9) * dt; it.vz += ((f.z - it.wz) * 70 - it.vz * 9) * dt; it.wx += it.vx * dt; it.wz += it.vz * dt; tx = it.wx; tz = it.wz; } // it hangs off the magnet and swings
      else { tx = it.by[0].x; tz = it.by[0].z; }
      let nx = tx - BX - body.x, nz = tz - body.z;
      if (it.big) { const dx = nx - it.lx, dz = nz - it.lz, d = Math.hypot(dx, dz), mx = 1.3 * dt; if (d > mx) { nx = it.lx + dx / d * mx; nz = it.lz + dz / d * mx; } } // heavy: it follows at its own pace
      const r = sweep(it.hole, it.r, it.lx, it.lz, nx, nz);
      if (r.k === 'touch') return zap(it, it.big ? it.by.reduce((a, f) => Math.hypot(f.x - BX - body.x - it.lx, f.z - body.z - it.lz) > Math.hypot(a.x - BX - body.x - it.lx, a.z - body.z - it.lz) ? f : a) : it.by[0], r);
      it.lx = r.x; it.lz = r.z;
      if (r.k === 'out') return takeOut(it);
      if (it.big) for (const f of [...it.by]) if (Math.hypot(f.x - BX - body.x - it.lx, f.z - body.z - it.lz) > 0.55) { release(f); pop(f.x, f.z, 'SLIPPED', 'warn'); }
    }
    // the twitch: a warning everyone sees, then a kick to the whole body
    function startTwitch(dx, dz) {
      if (phase !== 'op' || tw <= 0 || tell > 0 || twGap > 0) return false;
      tw--; P_.twitches++; tell = BODY.tell; twGap = BODY.gap; const d = Math.hypot(dx, dz);
      if (d < 0.3) { const a = Math.random() * PI * 2; tdir = [Math.cos(a), Math.sin(a)]; } else tdir = [dx / d, dz / d];
      say(DOC.twitch); patScreen(); ctx.tone({ type: 'sine', f0: 1500, f1: 1500, dur: 0.12, vol: 0.05 }); for (const f of F) ctx.vibrate(f.seat, 80); paint();
      return true;
    }
    function kick() { body.vx += tdir[0] * BODY.kick; body.vz += tdir[1] * BODY.kick; twLast = T; bubble(pick(['HNNNG', 'EEP', 'AAAH', 'SORRY NOT SORRY']), 1.2); ctx.noise({ dur: 0.18, vol: 0.06, f: 300 }); }

    // ----- bots (and the test's autopilot): a surgeon goes for something its tool lifts, then walks it out along the hole -----
    function botDoc(f, dt) {
      const b = f.b; let tx = f.x, tz = f.z, hold = false, slow = 1;
      if ((b.drop -= dt) > 0) return { x: 0, y: 0, down: false };
      if (tell > 0 && f.held && !f.held.big && b.react !== P_.twitches) { b.react = P_.twitches; if (Math.random() < 0.55) { b.drop = 0.9; return { x: 0, y: 0, down: false }; } }
      const at = awakeTools();
      if (f.held) {
        const it = f.held, nn = nearest(it.hole.pts, it.lx, it.lz), need = it.big ? handsFor(awakeDocs().length) : 1;
        if (it.by.length < need) { const w = worldOf(it); tx = w.x; tz = w.z; hold = true; }
        else { const a = botAim(it.hole, nn.s, it.big ? 0.12 : 0.15); tx = BX + body.x + a.x; tz = body.z + a.z; hold = true; slow = it.big ? 0.12 : 0.13; const perp = Math.sin(T * 2.1 + f.i * 1.7) * 0.05; tx += -Math.sin(nn.s * 3) * perp; tz += Math.cos(nn.s * 3) * perp; } // a drunk hand wanders a little
        if (!it.big && it.by[0] === f && f.tool === 'magnet') slow *= 0.7;
      } else {
        const mine = items.filter(it => it.state === 'in' && (it.big ? it.by.length < 2 : !it.by.length && canLift(it.k, f.tool, at)) && !F.some(o => o !== f && o.b.goal === it && !it.big));
        mine.sort((a, c) => (a.big - c.big) || Math.hypot(worldOf(a).x - f.x, worldOf(a).z - f.z) - Math.hypot(worldOf(c).x - f.x, worldOf(c).z - f.z));
        const it = mine[0]; b.goal = it || null;
        if (it) { const w = worldOf(it), d = Math.hypot(w.x - f.x, w.z - f.z); tx = w.x; tz = w.z; hold = d < TOOL[f.tool].grab * 0.6; if (f.tool === 'plunger' && d < 0.1) slow = 0; }
        else { tx = f.home ? f.home[0] : f.x; tz = 2.7; }
      }
      // a bot stops to think now and then, and once in a while its hand slips
      if ((b.t -= dt) <= 0) { b.t = 2 + Math.random() * 3; b.nap = (f.held ? 0.3 : 0.4) + Math.random() * 1.2; if (f.held && Math.random() < (ctx.test ? 0 : 0.3)) b.slip = 0.14; }
      if ((b.nap -= dt) > 0) return { x: 0, y: 0, down: !!f.held };
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), k = slow * Math.min(1, d * (f.held ? 5 : 3)) / Math.max(d, 1e-4);
      let ox = 0, oz = 0; if ((b.slip -= dt) > 0) { ox = -dz / Math.max(d, 1e-4) * 0.9; oz = dx / Math.max(d, 1e-4) * 0.9; }
      return { x: dx * k + ox, y: -(dz * k + oz), down: hold };
    }
    function botPat(dt) {
      const b = P_.b; if ((b.t -= dt) <= 0) { b.t = 1 + Math.random() * 2; b.x = (Math.random() - 0.5) * 1.2; b.y = (Math.random() - 0.5) * 1.2; }
      let press = false;
      if (phase === 'op' && tw > 0 && T > BODY.first + 2) {
        const busy = items.some(it => it.by.length && it.state === 'in' && nearest(it.hole.pts, it.lx, it.lz).s > 0.4);
        if (busy && Math.random() < dt * 0.14) press = true;
      }
      return { x: b.x || 0, y: b.y || 0, tw: press, groan: Math.random() < dt * 0.08 };
    }

    function finish(k) {
      if (phase !== 'op' && phase !== 'intro') return;
      end = k; phase = 'end'; pt = ctx.test ? 1.2 : 4.2; tell = 0;
      for (const f of F) release(f, true);
      const surg = F.map(f => ({ id: f.seat.uid, out: f.out, zaps: f.zaps, active: f.active })), pat = { id: patSeat.uid, active: P_.active, twitches: P_.twitches };
      G.results = tally(k, surg, pat, killer);
      const kf = F.find(f => f.seat.uid === killer), stillIn = items.filter(it => it.state === 'in');
      G.headline = k === 'all' ? `All five out. ${patSeat.name} drinks 2.` : k === 'flat' ? `FLATLINE. ${kf ? kf.seat.name : 'Somebody'} had the last buzz.` : `Time. ${patSeat.name} keeps ${stillIn[0] ? stillIn[0].name.toLowerCase() : 'the lot'}${stillIn.length > 1 ? ` and ${stillIn.length - 1} more` : ''}.`;
      say(k === 'all' ? DOC.all : k === 'flat' ? DOC.flat : DOC.time);
      el.stamp.innerHTML = k === 'all' ? `CURED<small>all five out</small>` : k === 'flat' ? `FLATLINE<small>${esc(patSeat.name)} wins</small>` : `TIME<small>${stillIn.length} still inside</small>`; el.stamp.className = 'stamp on ' + (k === 'all' ? 'ok' : 'dead');
      ctx.sfx(k === 'all' ? 'nb-win' : 'nb-lose', 0.8); if (k === 'flat') ctx.tone({ type: 'sine', f0: 1000, f1: 1000, dur: 1.6, vol: 0.05 });
      bubble(k === 'all' ? 'I FEEL AMAZING' : k === 'flat' ? 'x_x' : 'STILL GOT IT IN ME', 3);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: k === 'all' ? 'Cured!' : k === 'flat' ? 'Flatline' : 'Out of time', body: `You got ${f.out} out${f.zaps ? ` and buzzed ${f.zaps} time${f.zaps > 1 ? 's' : ''}` : ''}.` });
      ctx.screen(patSeat, { kind: 'wait', title: k === 'all' ? 'Cured. Drink 2.' : 'You win', body: k === 'all' ? 'They got all five out of you.' : k === 'flat' ? 'You flatlined on them.' : 'Some of it is still in there. It is yours now.' });
      paint();
    }

    ctx.banner('DR. NOBODY', `the patient: ${patSeat.name}`, 2.6); say(pick(DOC.intro)); paint();
    for (const f of F) f.home = [f.x, f.z];

    const v3 = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color();
    G.update = dt => {
      T += dt;
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'op'; say(DOC.go); ctx.sfx('ding'); paint(); } }
      else if (phase === 'op') {
        left -= dt; twGap -= dt;
        if (left <= 30 && !lateSaid) { lateSaid = true; say(DOC.late); }
        if (left <= 0) { left = 0; finish('time'); }
      } else if (phase === 'end') { if ((pt -= dt) <= 0) G.done = true; }
      const live = phase === 'op';

      // the patient
      {
        const c = ctx.ctl(patSeat), inp = P_.auto ? botPat(dt) : { x: c.x, y: c.y, tw: c.pressed(0), groan: c.pressed(1) };
        if (!P_.auto && (Math.abs(c.x) + Math.abs(c.y) > 0.2 || inp.tw || inp.groan)) P_.active = true;
        const sx = live ? inp.x * BODY.squirm : 0, sz = live ? -inp.y * BODY.squirm : 0, mv = 0.12 * dt; // the squirm creeps, it never jumps
        squirm.x += clamp(sx - squirm.x, -mv, mv); squirm.z += clamp(sz - squirm.z, -mv, mv);
        if (inp.tw) { if (!startTwitch(inp.x, -inp.y) && live && !P_.auto) ctx.status(patSeat, { msg: tw ? 'Not yet: wait a moment.' : 'No twitches left.' }); }
        if (inp.groan && P_.groanT <= 0 && phase !== 'end') { P_.groanT = 2.5; bubble(pick(GROAN), 1.8); ctx.sfx('nb-groan', 0.5, 0.7); }
        P_.groanT -= dt;
        if (tell > 0 && (tell -= dt) <= 0) { tell = 0; kick(); paint(); }
      }
      stepBody(body, dt, squirm.x, squirm.z);
      pat.position.set(BX + body.x, 0, body.z);

      // the surgeons
      for (const f of F) {
        const c = ctx.ctl(f.seat);
        let inp = f.steer ? { ...f.steer } : f.auto ? botDoc(f, dt) : { x: c.x, y: c.y, down: c.down(0) };
        if (!f.auto && (Math.abs(c.x) + Math.abs(c.y) > 0.2 || c.down(0))) f.active = true;
        if (f.stun > 0) { f.stun -= dt; inp = { x: 0, y: 0, down: false }; }
        if (!live) inp.down = false;
        const sp = f.held ? CARRY : SPEED;
        f.vx += (inp.x * sp - f.vx) * Math.min(1, dt * 14); f.vz += (-inp.y * sp - f.vz) * Math.min(1, dt * 14);
        f.x = clamp(f.x + f.vx * dt, BOUND.x0, BOUND.x1); f.z = clamp(f.z + f.vz * dt, BOUND.z0, BOUND.z1);
        if (f.held && !inp.down) release(f);
        else if (!f.held && inp.down && live) {
          const at = awakeTools(); let best = null, bd = TOOL[f.tool].grab;
          for (const it of items) { if (it.state !== 'in' || !canLift(it.k, f.tool, at) || (!it.big && it.by.length) || (it.big && it.by.length >= 2)) continue; const w = worldOf(it), d = Math.hypot(w.x - f.x, w.z - f.z); if (d < bd) { bd = d; best = it; } }
          if (best && f.tool === 'plunger' && !best.big) { if (Math.hypot(f.vx, f.vz) < 0.6) f.suck += dt; else f.suck = Math.max(0, f.suck - dt * 2); if (f.suck >= 0.35) grab(f, best); }
          else if (best) grab(f, best);
          else f.suck = 0;
        } else if (!inp.down) f.suck = 0;
        f.dip += ((f.held || (inp.down && live) ? 1 : 0) - f.dip) * Math.min(1, dt * 12);
        if (f.seat.on === false && !f.auto && f.held) release(f, true); // a phone that went to sleep lets go
      }
      // the junk
      for (const it of items) {
        if (it.state === 'in' && live && it.by.length) carry(it, dt);
        if (it.state === 'fly') {
          it.fly = Math.min(1, it.fly + dt * 1.5); const k = it.fly, tx = TRAY.x - 0.45 + (it.slot % 3) * 0.42, tz = TRAY.z - 0.15 + Math.floor(it.slot / 3) * 0.3;
          it.mesh.position.set(it.fx + (tx - it.fx) * k, 0.15 + Math.sin(k * PI) * 2.2, it.fz + (tz - it.fz) * k); it.mesh.rotation.y = it.rot + k * 9;
          if (k >= 1) { it.state = 'out'; ctx.tone({ type: 'triangle', f0: 1400, f1: 1100, dur: 0.06, vol: 0.04 }); }
          continue;
        }
        if (it.state === 'out') continue;
        const w = worldOf(it), held = it.by.length > 0;
        it.mesh.position.set(w.x, TOP + (held ? 0.14 + Math.sin(T * 8 + it.i) * 0.01 : 0.01), w.z);
        if (held && !it.big && it.by[0].tool === 'magnet') it.mesh.rotation.z = clamp(it.vx * 0.3, -0.5, 0.5); else it.mesh.rotation.z = 0;
      }
      if (phase === 'end' && end === 'flat') for (const f of F) f.dip = 0;
      // where the tools are drawn: high when empty, down in the hole while grabbing; a buzzed tool shakes
      ringM.count = 0;
      for (const f of F) {
        const y = surfY(f.x, f.z), sh = f.stun > 0 ? (Math.random() - 0.5) * 0.08 : 0;
        f.root.position.set(f.x + sh, y + 0.42 - f.dip * 0.34, f.z + sh); f.mesh.rotation.z = -f.vx * 0.06; f.mesh.rotation.x = 0.95 - f.vz * 0.05;
        M4.compose(V.set(f.x, y + 0.006, f.z), Q.identity(), S3.setScalar(0.85 + f.dip * 0.3)); ringM.setMatrixAt(ringM.count, M4); ringM.setColorAt(ringM.count++, C.set(ctx.color(f.seat)));
      }
      ringM.instanceMatrix.needsUpdate = true; if (ringM.instanceColor) ringM.instanceColor.needsUpdate = true;
      // the holes: the rim flashes red after a BZZT; the way out pulses green while something is on its way
      for (const h of holes) {
        h.flash = Math.max(0, h.flash - dt * 2.2); h.rimMat.emissive.setRGB(h.flash * 0.9, 0, 0); h.rimMat.color.setRGB(0.77 + h.flash * 0.2, 0.81 - h.flash * 0.6, 0.84 - h.flash * 0.6);
        const it = items[h.i], on = it.state === 'in'; h.exitM.visible = on; if (on) { const k = it.by.length ? 1 + Math.sin(T * 10) * 0.12 : 1; h.exitM.scale.set(k, 1, k); h.exitM.material.opacity = it.by.length ? 1 : 0.55; }
      }
      // the patient's body: arms and legs splayed out, flailing in a twitch or a BZZT; the head shakes
      {
        const pan = tell > 0 || T - twLast < 0.6 || spike > 0.4, flail = pan ? Math.sin(T * 26) * 0.35 : Math.sin(T * 1.3) * 0.04;
        armA.rotation.set(0, 0, -0.95 - flail); armB.rotation.set(0, 0, 0.95 + flail);
        legA.rotation.set(0, 0, -0.18 + (pan ? Math.sin(T * 22) * 0.2 : 0)); legB.rotation.set(0, 0, 0.18 - (pan ? Math.sin(T * 22 + 1) * 0.2 : 0));
        headP.rotation.set(0, 0, pan ? Math.sin(T * 30) * 0.25 : end === 'flat' ? 0.5 : Math.sin(T * 0.7) * 0.08);
        lie.position.y = 0.32 + (end === 'all' && phase === 'end' ? Math.abs(Math.sin(T * 7)) * 0.25 : 0);
        ch.body.position.y = ch.hip;
      }

      // the HUD: clock, monitor, the warning, the speech bubble, pop-ups
      const sec = Math.ceil(left); el.clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; el.clockBox.classList.toggle('late', left <= 30 && live);
      const flat = end === 'flat', bpm = flat ? 0 : clamp(70 + (HP.start - hp) * 0.9 + (tell > 0 ? 40 : 0) + spike * 50, 55, 190);
      spike = Math.max(0, spike - dt * 1.5);
      if (!flat) { beatPh += dt * bpm / 60; if (beatPh >= 1) { beatPh -= 1; if (live) ctx.tone({ type: 'sine', f0: hp < 35 ? 1250 : 980, dur: 0.06, vol: 0.03 }); } }
      traceAcc += dt * 80; while (traceAcc >= 1) { traceAcc--; const p = beatPh; let v = 0; if (!flat) { if (p < 0.08) v = Math.sin(p / 0.08 * PI) * 0.12; else if (p > 0.16 && p < 0.19) v = -0.15; else if (p >= 0.19 && p < 0.23) v = 1; else if (p >= 0.23 && p < 0.27) v = -0.35; else if (p > 0.42 && p < 0.58) v = Math.sin((p - 0.42) / 0.16 * PI) * 0.22; } v += (Math.random() - 0.5) * (0.04 + spike * 0.8); trace[tracei++ % trace.length] = v; }
      { const W = 360, H = 96; g2.fillStyle = '#031512'; g2.fillRect(0, 0, W, H); g2.strokeStyle = '#0b3328'; g2.lineWidth = 1; for (let x = 0; x < W; x += 24) { g2.beginPath(); g2.moveTo(x, 0); g2.lineTo(x, H); g2.stroke(); }
        const col = flat ? '#FF3B4A' : hp < 35 ? '#FFD23A' : '#3BFF9A'; g2.strokeStyle = col; g2.lineWidth = 2.5; g2.shadowColor = col; g2.shadowBlur = 8; g2.beginPath();
        for (let i = 0; i < trace.length; i++) { const v = trace[(tracei + i) % trace.length], x = i / (trace.length - 1) * W, y = H * 0.6 - v * H * 0.48; i ? g2.lineTo(x, y) : g2.moveTo(x, y); } g2.stroke(); g2.shadowBlur = 0; }
      el.bpm.textContent = flat ? '---' : Math.round(bpm); el.hp.style.transform = `scaleX(${hp / HP.start})`; el.mon.className = 'mon' + (flat ? ' flat' : hp < 35 ? ' low' : '');
      el.vign.style.opacity = flat ? 0.85 : hp < 40 ? (40 - hp) / 40 * 0.7 : 0;
      el.tell.classList.toggle('on', tell > 0);
      const headW = () => v3.set(BX + body.x - BELLY.ax - 1.0, 0.9, body.z - 0.2).project(camera);
      if (tell > 0) { headW(); el.tell.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; el.tell.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; }
      if (bubbleT > 0) { bubbleT -= dt; headW(); el.bubble.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; el.bubble.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; if (bubbleT <= 0) el.bubble.classList.remove('on'); }
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t -= dt; if (p.t <= 0) { p.d.classList.remove('on'); pops.splice(i, 1); continue; } v3.set(p.x, p.y, p.z - (1.5 - p.t) * 0.3).project(camera); p.d.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; p.d.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; }
      if (Math.floor(T * 3) !== Math.floor((T - dt) * 3)) paint();
    };

    // ----- test hooks -----
    Object.assign(G, {
      place(i, x, z) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; },
      tip: i => tipOf(F[i]), where: k => worldOf(items[k]),
      auto(i, on = true) { if (i < 0) P_.auto = on; else F[i].auto = on; },
      grab(i, k) { grab(F[i], items[k]); }, drop(i) { release(F[i]); },
      steer(i, x = 0, y = 0, down = false) { F[i].steer = x === null ? null : { x, y, down }; }, // the test's own thumb: null gives the hand back
      pull(k) { takeOut(items[k]); }, // straight out, as if carried there
      zap(i, k = null) { const f = F[i], it = items[k ?? items.findIndex(x => x.state === 'in')]; if (it) zap(it, f, { x: it.lx, z: it.lz }); },
      twitch(dx = 1, dz = 0) { twGap = 0; return startTwitch(dx, dz); }, finish,
      setItem(k, lx, lz) { items[k].lx = lx; items[k].lz = lz; },
      ptAt: (k, s) => pointAt(items[k].hole.pts, s), lenOf: k => items[k].hole.len,
      docOf: seat => F.findIndex(f => f.seat === seat),
    });
    G.dispose = () => {
      for (const f of F) { f.tag.material.map.dispose(); f.tag.material.dispose(); f.root.traverse(o => o.isMesh && o.geometry.dispose()); }
      ptag.material.map.dispose(); ptag.material.dispose(); ch.dispose();
      for (const it of items) it.mesh.traverse(o => o.isMesh && o.geometry.dispose());
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose();
    };
    G.resize = (w, h) => frame(w, h);
    G.onQuality = (lv, Lq) => { sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    return G;
  },
};
