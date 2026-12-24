// ---------- DR. NOBODY: one friend is the patient, the rest each hold one tool. Five things out in four minutes. ----------
// Seen straight down from the lamp over the operating table. The patient is that friend's own body, lying on its back, with
// a belly full of holes, and in every hole something they swallowed at the party (with a big crew, some have two). Each surgeon holds one tool (TWEEZERS,
// MAGNET or PLUNGER) and the thing in each hole says which tool lifts it. Carry it along its winding hole to the way out
// without touching the sides: a scrape throws sparks, a moment more is a BZZT: the thing falls back a bend, and the heart
// monitor takes a hit. A surgeon with nothing to pull holds the patient down by an arm or a leg.
// Too many and the patient flatlines. The patient is wide awake: the stick squirms (a little), and three times a game
// the button TWITCHES the whole body (after a short warning everyone can see). The big thing in the gut takes two hands.
//   rules, holes, bots' aim and the drinks: nobody-logic.js
import * as THREE from 'three';
import { P, Gp, bake, COLORS } from '../chars.js';
import { BELLY, TOOL, JUNK, HOLES, lengthOf, nearest, pointAt, halfWidth, SCRAPE, slide, backTo, deal, toolFor, canLift, handsFor, heldDown, BODY, stepBody, HP, tally } from './nobody-logic.js';
import { rng } from '../rng.js';

const PI = Math.PI, TOP = 0.34, BX = 0.3, SPEED = 2.3, CARRY = 0.72, SHORTS = 3.55; // SHORTS: where the patient's shorts sit, clear of the last hole
const IDLE = 25, TWZAP = 0.5; // seconds: an untouched phone counts as asleep; how long after a twitch any touch is a BZZT
const BOUND = { x0: -4.6, x1: 5.3, z0: -2.7, z1: 2.6 }, BIGCOL = '#C08BFF';
const TRAY = { x: 4.5, z: 2.12 }, PHONE = { x: -4.1, z: 2.25, r: 0.28 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pick = a => a[(Math.random() * a.length) | 0];
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph: (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cap: (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s), tor: (r, t, s = 16, arc = PI * 2) => new THREE.TorusGeometry(r, t, 6, s, arc) };

const DOC = {
  intro: ['This is Dr. Nobody. I am on a boat. You will be fine. Probably.', 'Dr. Nobody here, on speakerphone. Whoever has the tweezers: you are the doctor now.', 'Dr. Nobody. I cannot come in. Just get the stuff out and do not touch the sides.'],
  zap: ['I heard that from the boat.', 'The SIDES. What did I say about the sides.', 'That is coming out of your pay. You do not get paid.', 'Again? That is a person, not a toaster.', 'Steady hands, people.'],
  out: ['One out. Put it in the dish, not your pocket.', 'Lovely. Do not tell me what that was.', 'Out! Somebody frame that.', 'Nice. Keep going.'],
  under: ['There is something UNDER it. Of course there is.', 'And another one. What kind of party was this.', 'That one had a friend. Go get the friend.'],
  hold: 'Good. Sit on the patient. That is real medicine.',
  twitch: 'TWITCH COMING! Let go or hold on tight!',
  low: 'That heart is not happy. Neither am I. I am on a boat.',
  late: 'Thirty seconds. Pull faster. Carefully. Faster.',
  all: 'That is everything. Cured. Send the bill.',
  flat: 'Flatline. I was never here. Nobody was here.',
  time: 'Time is up. Whatever is still in there lives there now.',
};
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'], goLine = (n, secs) => `${WORDS[n] || n} things. ${secs % 60 ? secs + ' seconds' : `${WORDS[secs / 60] || secs / 60} minute${secs === 60 ? '' : 's'}`}. Do NOT touch the sides.`;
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

export default {
  id: 'nobody', title: 'DR. NOBODY', color: '#3FE6D0', phoneBg: '#04201E', music: 'grampa', musicVol: 0.34,
  tagline: 'One of you swallowed five things. The rest of you are the doctor now.',
  tags: ['Steady hands', 'Surgeons vs the patient', 'Beat the clock'],
  story: 'Somebody at the party swallowed five things they should not have. The hospital is shut, and the doctor on call is Dr. Nobody, on speakerphone, from a boat. So the crew operates, live on the kitchen table. One of you is the patient, wide awake and very ticklish. Everyone else gets one tool from the drawer.',
  how: ['One friend is the PATIENT. Everyone else is a surgeon with one tool: TWEEZERS, MAGNET or PLUNGER.', 'Each thing in a hole says which tool lifts it. Hold GRAB on it, then carry it along its hole to the green way out.', 'Touch the side and BZZT: it drops back to the bottom and the heart monitor takes a hit. Too many and he flatlines.', 'The patient squirms with the stick and has three TWITCHES. The big thing in the gut takes two surgeons at once.'],
  phone: 'Surgeons: stick moves your tool, hold GRAB to carry, let go to put it down.\nPatient: stick squirms, TWITCH (3 a game), GROAN.',
  drinks: 'All five out: the patient drinks 2, and the surgeon who pulled the most hands out 2. A flatline: every surgeon drinks 1 (the last buzz drinks 2) and the patient hands out 2. Out of time: every surgeon drinks 1, the patient hands out 1.',
  wins: 'Surgeons: all five out before the clock. Patient: a flatline, or the clock.',

  create(ctx) {
    const { hud } = ctx, alone = ctx.players.length === 1, L = ctx.quality.L(), R = rng(ctx.opt('seed', (Math.random() * 1e9) | 0) | 0);
    // a friend alone is the surgeon: the patient is a neighbour of the house's own, with no seat and no drinks
    const HOUSE = { uid: '', name: 'THE NEIGHBOR', bot: true, on: true, house: true, spec: { head: 4, arms: 1, legs: 2, color: (ctx.players[0].spec.color + 3) % 7 } }, players = alone ? [ctx.players[0], HOUSE] : ctx.players, n = players.length;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a1a10);
    // straight down. The picture is as close as it can be with a head at one end, legs at the other and both hands in it
    const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 60), CX = 0.42, CZ = 0.1, CAM = 11.05; let camK = 1, zoom = 1, lookX = CX;
    camera.up.set(0, 0, -1);
    const aim = () => { camera.position.set(lookX, CAM * camK * zoom, CZ); camera.lookAt(lookX, 0, CZ); };
    const frame = (w, h) => { camera.aspect = w / h; camK = w / h < 1.72 ? 1.72 / (w / h) : 1; aim(); camera.updateProjectionMatrix(); }; frame(innerWidth, innerHeight);
    scene.add(new THREE.HemisphereLight(0xfff2e0, 0x5a3a2a, 1.05));
    const sun = new THREE.DirectionalLight(0xfff0dc, 1.75); sun.position.set(-2.8, 12, -3.2); sun.target.position.set(0.3, 0, 0.3);
    sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map); sun.shadow.bias = -0.0008; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5, near: 1, far: 25 }); scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };
    const canvasTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const hexA = (c, a) => { const q = new THREE.Color(c); return `rgba(${(q.r ** (1 / 2.2) * 255) | 0},${(q.g ** (1 / 2.2) * 255) | 0},${(q.b ** (1 / 2.2) * 255) | 0},${a})`; };

    // ----- who is who: one patient (the seed's pick, or ?nbpat=N), everyone else a surgeon with a tool by seat order -----
    const pIdx = alone ? 1 : clamp(ctx.opt('nbpat', Math.floor(R() * n)) | 0, 0, n - 1), patSeat = players[pIdx], docs = players.filter((_, i) => i !== pIdx), crew = docs.length, LIMIT = Math.max(20, Math.round(ctx.opt('nbt', 240) * (crew >= 4 ? 0.625 : crew === 3 ? 0.8 : 1) / 5) * 5), colorOf = s => s.house ? COLORS[s.spec.color] : ctx.color(s);

    // ----- the room is somebody's kitchen table: boards, a checked cloth, and what was on it when he went down -----
    {
      const TW = 19, TH = 9.4, tex = canvasTex(2048, 1013, (g, w, h) => {
        const k = w / TW; g.scale(k, k); g.fillStyle = '#6f4425'; g.fillRect(0, 0, TW, TH);
        for (let y = 0, i = 0; y < TH; y += 1.18, i++) {
          const l = 0.86 + R() * 0.26; g.fillStyle = `rgb(${128 * l | 0},${80 * l | 0},${45 * l | 0})`; g.fillRect(0, y + 0.02, TW, 1.14);
          for (let j = 0; j < 26; j++) { const yy = y + 0.08 + R() * 1, x = R() * TW, len = 1.5 + R() * 5; g.strokeStyle = `rgba(50,24,8,${0.08 + R() * 0.16})`; g.lineWidth = 0.012 + R() * 0.02; g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (R() - 0.5) * 0.12, x + len * 0.6, yy + (R() - 0.5) * 0.12, x + len, yy); g.stroke(); }
        }
        // the cloth, a little crooked: checks, a hem, its own shadow
        g.save(); g.translate(TW / 2 - 0.1, TH / 2 - 0.02); g.rotate(-0.012); const cw = 9.7, ch = 5.0;
        g.fillStyle = 'rgba(20,8,0,.45)'; g.fillRect(-cw / 2 + 0.08, -ch / 2 + 0.1, cw, ch); g.fillStyle = '#e6f1ea'; g.fillRect(-cw / 2, -ch / 2, cw, ch);
        const q = cw / 22; g.fillStyle = 'rgba(32,140,128,.5)'; for (let i = 0; i < 22; i += 2) g.fillRect(-cw / 2 + i * q, -ch / 2, q, ch); for (let y = 0; y < ch; y += q * 2) g.fillRect(-cw / 2, -ch / 2 + y, cw, Math.min(q, ch - y));
        g.strokeStyle = '#1d7a70'; g.lineWidth = 0.06; g.strokeRect(-cw / 2 + 0.07, -ch / 2 + 0.07, cw - 0.14, ch - 0.14); g.restore();
        // rings where the cups stood, and one spill
        for (const [x, y, r] of [[3.4, 1.05, 0.26], [3.75, 1.3, 0.26], [15.3, 8.2, 0.24], [6.9, 8.75, 0.25], [13.9, 0.8, 0.25]]) { g.strokeStyle = 'rgba(30,12,4,.35)'; g.lineWidth = 0.035; g.beginPath(); g.arc(x, y, r, 0.4, 6); g.stroke(); }
        // the lamp hangs over the middle: the corners fall away
        const v = g.createRadialGradient(TW / 2, TH / 2, 2.6, TW / 2, TH / 2, 8.6); v.addColorStop(0, 'rgba(10,4,0,0)'); v.addColorStop(1, 'rgba(10,4,0,.82)'); g.fillStyle = v; g.fillRect(0, 0, TW, TH);
      });
      const top = new THREE.Mesh(keep(new THREE.PlaneGeometry(TW, TH).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }))); top.position.set(0.4, 0, 0.1); top.receiveShadow = true; scene.add(top);
      const g = new THREE.Group(), cup = (x, z, tip) => tip ? g.add(P(G_.cyl(0.2, 0.15, 0.46, 16), 0xd8262e, [x, 0.19, z], { r: [PI / 2, 0, tip] }), P(G_.cyl(0.185, 0.185, 0.01, 16), 0xf4f0ea, [x - Math.sin(tip) * 0.232, 0.19, z + Math.cos(tip) * 0.232], { r: [PI / 2, 0, tip] })) : g.add(P(G_.cyl(0.2, 0.15, 0.46, 16), 0xd8262e, [x, 0.23, z]), P(G_.cyl(0.18, 0.18, 0.01, 16), 0xf4f0ea, [x, 0.461, z]), P(G_.cyl(0.15, 0.15, 0.012, 16), 0xe0a63a, [x, 0.463, z]));
      // the mixing bowl everything goes into
      g.add(P(G_.cyl(0.86, 0.6, 0.2, 32), 0xb9c4cc, [TRAY.x, 0.1, TRAY.z]), P(G_.tor(0.84, 0.05, 32), 0xeef3f6, [TRAY.x, 0.2, TRAY.z], { r: [PI / 2, 0, 0] }), P(G_.cyl(0.79, 0.79, 0.01, 32), 0x8b99a3, [TRAY.x, 0.205, TRAY.z]), P(G_.cyl(0.6, 0.6, 0.01, 28), 0xa3b0b9, [TRAY.x, 0.21, TRAY.z]));
      // the pizza that was dinner, cups, a roll of tape, the kitchen drawer's own instruments
      g.add(P(G_.box(1.5, 0.07, 1.5), 0xcaa06a, [-0.9, 0.035, -2.95], { r: [0, 0.2, 0] }), P(G_.cyl(0.62, 0.62, 0.05, 28), 0xe0a04a, [-0.9, 0.09, -2.95]), P(G_.cyl(0.55, 0.55, 0.05, 28), 0xf0c45a, [-0.9, 0.1, -2.95]));
      for (let i = 0; i < 7; i++) g.add(P(G_.cyl(0.085, 0.085, 0.02, 10), 0xc23a26, [-0.9 + Math.cos(i * 2.4) * (0.12 + i * 0.055), 0.13, -2.95 + Math.sin(i * 2.4) * (0.12 + i * 0.055)]));
      cup(0.75, -2.62); cup(1.22, -2.78); cup(1.75, 2.72, 1.1); cup(-5.1, -1.3);
      g.add(P(G_.tor(0.24, 0.1, 20), 0x9aa4ac, [2.55, 0.1, -2.62], { r: [PI / 2, 0, 0] }), P(G_.box(0.1, 0.03, 0.75), 0xd8dee4, [2.0, 0.03, -2.55], { r: [0, 0.35, 0] }), P(G_.box(0.13, 0.06, 0.4), 0x2a2a30, [2.14, 0.03, -2.2], { r: [0, 0.35, 0] }));
      // the pillow is a rolled-up beach towel
      g.add(P(G_.cap(0.34, 1.7), 0xffb84a, [-4.05, 0.2, 0], { r: [PI / 2, 0, 0] }), ...[-0.7, -0.23, 0.23, 0.7].map(z => P(G_.cyl(0.347, 0.347, 0.14, 16), 0xf4f0ea, [-4.05, 0.2, z], { r: [PI / 2, 0, 0] })));
      // Dr. Nobody, on speakerphone
      g.add(P(G_.box(0.72, 0.09, 1.3), 0x15181c, [PHONE.x, 0.05, PHONE.z], { r: [0, PHONE.r, 0] }));
      scene.add(bake(g, [], { shadows: L.sh })); g.children.forEach(m => { m.receiveShadow = true; });
      const call = canvasTex(256, 480, (c, w, h) => {
        const b = c.createLinearGradient(0, 0, 0, h); b.addColorStop(0, '#0c5a52'); b.addColorStop(1, '#04201e'); c.fillStyle = b; c.fillRect(0, 0, w, h); c.textAlign = 'center';
        c.fillStyle = '#9fe9dd'; c.font = '700 24px Oxanium, system-ui, sans-serif'; c.fillText('ON SPEAKER', w / 2, 56);
        c.fillStyle = '#f2c9a6'; c.beginPath(); c.arc(w / 2, 170, 62, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(w / 2 - 50, 138); c.quadraticCurveTo(w / 2, 84, w / 2 + 50, 138); c.fill(); c.fillRect(w / 2 - 58, 134, 116, 13); // a captain's hat: he is on a boat
        c.fillStyle = '#10201e'; c.fillRect(w / 2 - 42, 156, 36, 20); c.fillRect(w / 2 + 6, 156, 36, 20); c.fillRect(w / 2 - 8, 160, 16, 5); c.lineWidth = 5; c.strokeStyle = '#7a3b22'; c.beginPath(); c.arc(w / 2, 192, 17, 0.2, PI - 0.2); c.stroke();
        c.fillStyle = '#fff'; c.font = '800 34px Oxanium, system-ui, sans-serif'; c.fillText('DR. NOBODY', w / 2, 290); c.fillStyle = '#ff3b4a'; c.beginPath(); c.arc(w / 2, 392, 40, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(w / 2 - 20, 386, 40, 12);
      });
      const scr = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.64, 1.2).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: call }))); scr.position.set(PHONE.x, 0.1, PHONE.z); scr.rotation.y = PHONE.r; scene.add(scr);
    }

    // ----- what is in there tonight: a thing in every hole, and with a bigger crew something else under some of them -----
    const tonight = deal(R, docs.length), holes = HOLES.map((h, i) => {
      const r = Math.max(...tonight.filter(t => t.hole === h.id).map(t => JUNK[t.k].r)), w = halfWidth(h, r); return { ...h, i, r, w, len: lengthOf(h.pts), flash: 0, warn: 0, cur: null };
    });

    // ----- the patient: a belly with holes in it, and that friend's own head, arms and legs round it -----
    const pat = new THREE.Group(); pat.position.set(BX, 0, 0); scene.add(pat);
    const pcol = new THREE.Color(colorOf(patSeat)), skin = new THREE.Color(0xf6c8a0).lerp(pcol, 0.13); // a body colour, warmed by the patient's own
    {
      // the belly's top is one painting (skin, freckles, marker lines, and every hole with its depth in it): one draw, where the
      // holes used to be five flat layers, and a hole in it is exactly the line and the width the rules use
      const ax = BELLY.ax, az = BELLY.az, W = 2048, Hh = Math.round(W * az / ax), line = (g, pts, w, dx = 0, dz = 0) => { g.lineWidth = w * 2; g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(x + dx, z + dz) : g.moveTo(x + dx, z + dz)); g.stroke(); };
      const tex = canvasTex(W, Hh, (g, w, h) => {
        const k = w / (ax * 2); g.setTransform(k, 0, 0, k, w / 2, h / 2); g.lineCap = g.lineJoin = 'round';
        const base = '#' + skin.getHexString(); g.fillStyle = base; g.fillRect(-ax, -az, ax * 2, az * 2);
        g.save(); g.scale(ax / az, 1); let q = g.createRadialGradient(-0.35, -0.45, 0.1, 0, 0, az); q.addColorStop(0, 'rgba(255,246,226,.5)'); q.addColorStop(0.55, 'rgba(255,240,220,0)'); q.addColorStop(0.86, 'rgba(150,60,30,.12)'); q.addColorStop(1, 'rgba(110,35,20,.55)'); g.fillStyle = q; g.fillRect(-az, -az, az * 2, az * 2); g.restore();
        for (let i = 0; i < 90; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.93; g.fillStyle = `rgba(150,80,45,${0.12 + R() * 0.2})`; g.beginPath(); g.arc(Math.cos(a) * d * ax, Math.sin(a) * d * az, 0.008 + R() * 0.014, 0, 7); g.fill(); }
        for (const z of [-1.3, 1.36]) { g.fillStyle = 'rgba(205,95,95,.8)'; g.beginPath(); g.arc(-2.02, z * 0.98, 0.1, 0, 7); g.fill(); g.fillStyle = 'rgba(170,65,70,.9)'; g.beginPath(); g.arc(-2.02, z * 0.98, 0.045, 0, 7); g.fill(); }
        // the belly button, and the few hairs round it
        { const bx = 0.86, bz = -0.1; g.strokeStyle = 'rgba(70,35,15,.55)'; g.lineWidth = 0.012; for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = 0.1 + R() * 0.16; g.beginPath(); g.moveTo(bx + Math.cos(a) * d, bz + Math.sin(a) * d); g.quadraticCurveTo(bx + Math.cos(a + 0.4) * (d + 0.05), bz + Math.sin(a + 0.4) * (d + 0.05), bx + Math.cos(a + 0.7) * (d + 0.06), bz + Math.sin(a + 0.7) * (d + 0.06)); g.stroke(); }
          q = g.createRadialGradient(bx, bz, 0.01, bx, bz, 0.13); q.addColorStop(0, 'rgba(70,20,12,.95)'); q.addColorStop(0.6, 'rgba(130,55,35,.6)'); q.addColorStop(1, 'rgba(150,70,45,0)'); g.fillStyle = q; g.beginPath(); g.arc(bx, bz, 0.13, 0, 7); g.fill(); }
        // the doctor's marker: a dashed line round every hole and its name
        const ink = 'rgba(28,52,150,.85)';
        for (const o of holes) {
          g.strokeStyle = 'rgba(214,70,70,.16)'; line(g, o.pts, o.w + 0.17); line(g, o.pts, o.w + 0.12);
          g.save(); g.translate(...o.label); g.rotate((R() - 0.5) * 0.08); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 20px 'Marker Felt', 'Comic Sans MS', 'Segoe Print', cursive`; g.scale(0.0095, 0.0095); g.fillText(o.name.replace('THE ', ''), 0, 0); g.restore();
        }
        // the holes themselves, on a sheet of their own first so the inside can be painted without spilling
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, w / 2, h / 2); c.lineCap = c.lineJoin = 'round';
        c.strokeStyle = '#160205'; for (const o of holes) line(c, o.pts, o.w); c.globalCompositeOperation = 'source-atop';
        const deep = new THREE.Color('#230409'), floor = new THREE.Color('#b23a45'), mix = new THREE.Color();
        for (const o of holes) { for (let i = 0; i <= 14; i++) { const t = i / 14; c.strokeStyle = '#' + mix.copy(deep).lerp(floor, t ** 1.25).getHexString(); line(c, o.pts, o.w * (0.97 - t * 0.68), 0.035 * (1 - t * 0.4), 0.05 * (1 - t * 0.4)); }
          // arrows on the floor, from the bottom to the way out
          for (let s = 0.34; s < o.len - 0.3; s += 0.3) { const a = pointAt(o.pts, s - 0.02), b = pointAt(o.pts, s + 0.02), an = Math.atan2(b.z - a.z, b.x - a.x), m = Math.min(0.1, o.w * 0.34); c.save(); c.translate(a.x, a.z); c.rotate(an); c.strokeStyle = 'rgba(255,214,190,.5)'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(-m * 0.5, -m); c.lineTo(m * 0.5, 0); c.lineTo(-m * 0.5, m); c.stroke(); c.restore(); }
          const [ex, ez] = o.pts[o.pts.length - 1], q2 = c.createRadialGradient(ex, ez, 0.02, ex, ez, o.w); q2.addColorStop(0, 'rgba(120,255,170,.85)'); q2.addColorStop(0.7, 'rgba(40,200,110,.45)'); q2.addColorStop(1, 'rgba(10,90,50,.2)'); c.fillStyle = q2; c.beginPath(); c.arc(ex, ez, o.w, 0, 7); c.fill(); }
        // the steel edge round each: dark outside, bright lip, a glint from the lamp's side
        for (const o of holes) { g.strokeStyle = 'rgba(70,25,20,.55)'; line(g, o.pts, o.w + 0.075, 0.02, 0.03); g.strokeStyle = '#75828c'; line(g, o.pts, o.w + 0.062); g.strokeStyle = '#dfe8ee'; line(g, o.pts, o.w + 0.05); g.strokeStyle = '#ffffff'; line(g, o.pts, o.w + 0.02, -0.02, -0.02); }
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cv, 0, 0);
      });
      const rk = [0, 0.6, 0.9, 0.955, 0.975, 0.99, 1, 1], ry = [1, 1, 1, 0.97, 0.9, 0.78, 0.58, 0], SEG = 72, pos = [], uv = [], ix = [];
      rk.forEach((k, j) => { for (let i = 0; i <= SEG; i++) { const a = i / SEG * PI * 2, x = Math.cos(a) * k, z = Math.sin(a) * k; pos.push(x * ax, ry[j] * TOP, z * az); uv.push(x * 0.5 + 0.5, 0.5 - z * 0.5); if (j && i < SEG) { const p = (j - 1) * (SEG + 1) + i, q = j * (SEG + 1) + i; ix.push(p, p + 1, q, q, p + 1, q + 1); } } });
      const bg = keep(new THREE.BufferGeometry()); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(ix); bg.computeVertexNormals();
      const belly = new THREE.Mesh(bg, keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }))); belly.castShadow = L.sh; belly.receiveShadow = true; pat.add(belly);
      // boxer shorts where the legs start, in the patient's colour with dots: clear of every hole (they used to lie over two ways out)
      const bits = Gp(P(G_.sph(1, 32, 16), pcol, [SHORTS, 0.04, 0], { s: [0.74, 0.4, 1.32] }), P(G_.cap(0.42, 0.5), pcol, [SHORTS + 0.55, 0.12, 0.62], { r: [0, 0, PI / 2], s: [0.85, 1, 1] }), P(G_.cap(0.42, 0.5), pcol, [SHORTS + 0.55, 0.12, -0.62], { r: [0, 0, PI / 2], s: [0.85, 1, 1] }));
      for (let i = 0; i < 11; i++) bits.add(P(G_.cyl(0.055, 0.055, 0.01, 10), 0xffffff, [SHORTS - 0.3 + (i % 3) * 0.33, 0.44 - Math.abs(i % 3 - 1) * 0.02, -0.85 + i * 0.17]));
      pat.add(bake(bits, [], { shadows: L.sh })); bits.children.forEach(m => { m.receiveShadow = true; });
    }
    // the friend's own build, lying on its back: char "up" goes to -x (the head end), its face looks up at the lamp
    const ch = ctx.makeChar(patSeat.spec || {}, { shadows: 'lite' }), S = 2.35, lie = new THREE.Group(); lie.rotation.y = PI / 2; lie.scale.setScalar(S); lie.add(ch.root); ch.root.rotation.x = -PI / 2; pat.add(lie);
    const [torso, headP, armA, armB, legA, legB] = ch.body.children; torso.visible = false;
    {
      const hip = ch.hip, Ox = SHORTS + 0.25 + S * (hip + 0.02); lie.position.set(Ox, 0.32, 0); // the legs start under the shorts
      headP.position.y = (Ox + BELLY.ax - 0.05) / S - hip; // the neck at the head end of the belly
      const shY = (Ox + BELLY.ax - 0.62) / S - hip;
      for (const [a, s] of [[armA, -1], [armB, 1]]) a.position.set(s * 1.34 / S, shY, -0.1); // beside the belly and a little under it: an arm over a hole hides it
      for (const [l, s] of [[legA, -1], [legB, 1]]) l.position.set(s * 0.55 / S, 0.02, 0);
    }
    const ptag = ctx.nameTag(patSeat.name, colorOf(patSeat), { scale: 1.1 }); ptag.position.set(-BELLY.ax - 0.42, 1.4, 1.2); pat.add(ptag);

    // ----- over the holes: a glow each (yellow while something scrapes, red after a BZZT) and a green ring at the way out -----
    for (const h of holes) {
      const xs = h.pts.map(p => p[0]), zs = h.pts.map(p => p[1]), m = h.w + 0.2, x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, z0 = Math.min(...zs) - m, z1 = Math.max(...zs) + m, end = h.pts[h.pts.length - 1];
      const tex = canvasTex(160, 160, (g, w) => { g.setTransform(w / (x1 - x0), 0, 0, w / (z1 - z0), -x0 * w / (x1 - x0), -z0 * w / (z1 - z0)); g.lineCap = g.lineJoin = 'round'; for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(255,255,255,${0.1 + i * 0.09})`; g.lineWidth = (h.w + 0.17 - i * 0.025) * 2; g.beginPath(); h.pts.forEach(([x, z], j) => j ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); } });
      h.glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: tex, color: 0xff2030, transparent: true, opacity: 0, depthWrite: false }))); h.glow.position.set((x0 + x1) / 2, TOP + 0.008, (z0 + z1) / 2); h.glow.visible = false; pat.add(h.glow);
      h.exitM = new THREE.Mesh(keep(new THREE.RingGeometry(h.w + 0.01, h.w + 0.085, 36).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0x3bff7a, transparent: true, opacity: 0.9, depthWrite: false }))); h.exitM.position.set(end[0], TOP + 0.02, end[1]); pat.add(h.exitM);
    }

    // ----- the junk: each lies on a pale disc as big as the rules think it is, ringed in the colour of the tool that lifts it -----
    const items = tonight.map((t, i) => {
      const h = holes.find(x => x.id === t.hole), j = JUNK[t.k], mesh = bake(junkMesh(t.k), [], { shadows: L.sh }); scene.add(mesh); mesh.visible = !t.under;
      const it = { i, k: t.k, name: j.name, tool: j.tool || null, big: !!j.big, r: j.r, hole: h, lx: h.pts[0][0], lz: h.pts[0][1], dx: 0, dz: 0, state: t.under ? 'under' : 'in', by: [], mesh, wx: 0, wz: 0, vx: 0, vz: 0, fly: 0, rot: R() * PI * 2, zaps: 0, scr: 0, pop: 1 };
      it.mesh.rotation.y = it.rot; if (!t.under) h.cur = it; return it;
    });
    const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), count); m.frustumCulled = false; m.count = 0; scene.add(m); own.push(m); return m; };
    const flat = o => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, ...o });
    const discM = inst(new THREE.CircleGeometry(1, 28).rotateX(-PI / 2), flat({ opacity: 0.3 }), 5), rimM = inst(new THREE.RingGeometry(0.88, 1.06, 32).rotateX(-PI / 2), flat({ opacity: 0.95 }), 5);

    // ----- where a surgeon with nothing to pull can hold the patient down: both hands and the legs -----
    const SPOTS = [{ x: -1.95, z: -2.08, name: 'an arm' }, { x: -1.95, z: 2.08, name: 'an arm' }, { x: 4.05, z: 0.85, name: 'a leg' }], spotM = inst(new THREE.PlaneGeometry(0.86, 0.86).rotateX(-PI / 2), flat({ map: canvasTex(128, 128, g => { g.translate(64, 64); g.strokeStyle = '#fff'; g.lineWidth = 7; g.setLineDash([17, 11]); g.beginPath(); g.arc(0, 0, 54, 0, 7); g.stroke(); g.fillStyle = 'rgba(8,24,22,.62)'; g.beginPath(); g.arc(0, 0, 49, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 32px Oxanium, system-ui, sans-serif'; g.fillText('HOLD', 0, 2); }) }), 3);

    // ----- the surgeons: a tool in a glove, a ring under the tip, a name -----
    const ringM = inst(new THREE.RingGeometry(0.09, 0.14, 20).rotateX(-PI / 2), flat({ opacity: 0.9 }), 8);
    const F = docs.map((seat, i) => {
      const tool = toolFor(i), root = new THREE.Group(), mesh = bake(toolMesh(tool, ctx.color(seat)), [], { shadows: L.sh }); mesh.rotation.x = 0.95; root.add(mesh); scene.add(root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.8 }); tag.position.set(0, 0.9, 1.05); root.add(tag);
      const x = (i - (docs.length - 1) / 2) * 1.05, z = 1.3;
      return { seat, i, tool, root, mesh, tag, x, z, px: x, pz: z, vx: 0, vz: 0, held: null, spot: null, ox: 0, lean: 0, suck: 0, stun: 0, dip: 0, out: 0, zaps: 0, idle: 0, active: !!seat.bot, auto: !!seat.bot, msg: '', b: { t: 1 + Math.random() * 2, nap: 0.4 + Math.random() * 2.2, slip: 0, drop: 0 } };
    });
    // (a phone that is on but has not been touched for a while counts as asleep here too: its things are then anybody's)
    const awakeDocs = () => F.filter(f => f.auto || f.seat.bot || (f.seat.on !== false && f.idle < IDLE));
    const awakeTools = () => [...new Set(awakeDocs().map(f => f.tool))];

    // ----- sparks: off a scrape, a BZZT, and the party at the end -----
    const SPN = 90, sparkM = inst(new THREE.BoxGeometry(0.05, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }), SPN), sp = [];
    const sparks = (x, z, k, cols, v = 1.6, life = 0.5) => { for (let i = 0; i < k && sp.length < SPN; i++) { const a = Math.random() * PI * 2, u = v * (0.35 + Math.random() * 0.65); sp.push({ x, y: TOP + 0.1, z, vx: Math.cos(a) * u, vy: 1.2 + Math.random() * 2, vz: Math.sin(a) * u, t: life * (0.6 + Math.random() * 0.4), l: life, s: 0.7 + Math.random() * 1.1, r: a, c: new THREE.Color(pick(cols)) }); } };

    // ----- the HUD -----
    hud.insertAdjacentHTML('beforeend', `<div class="lamp"></div><div class="flash"></div><div class="vign"></div><div class="edge"></div>
      <div class="mon"><canvas width="360" height="96"></canvas><div class="bpm"><b>72</b><small>BPM</small></div><div class="hp"><i></i></div></div>
      <div class="chart"><h3></h3><ul></ul></div>
      <div class="clock"><b>4:00</b><div class="tw"></div><small>TWITCHES LEFT</small></div>
      <div class="say"></div><div class="tell">!!<i>➤</i></div><div class="bubble"></div><div class="stamp"></div>${Array.from({ length: 10 }, () => '<div class="pop"></div>').join('')}`);
    const el = { mon: hud.querySelector('.mon'), cv: hud.querySelector('.mon canvas'), bpm: hud.querySelector('.bpm b'), hp: hud.querySelector('.hp i'), list: hud.querySelector('.chart ul'), count: hud.querySelector('.chart h3'), clock: hud.querySelector('.clock b'), clockBox: hud.querySelector('.clock'), tw: hud.querySelector('.clock .tw'), say: hud.querySelector('.say'), tell: hud.querySelector('.tell'), arrow: hud.querySelector('.tell i'), edge: hud.querySelector('.edge'), bubble: hud.querySelector('.bubble'), stamp: hud.querySelector('.stamp'), flash: hud.querySelector('.flash'), vign: hud.querySelector('.vign'), pops: [...hud.querySelectorAll('.pop')] };
    const g2 = el.cv.getContext('2d'), trace = new Float32Array(160); let tracei = 0, beatPh = 0, traceAcc = 0, spike = 0, monT = 0;
    const put = (d, k, v) => { if (d['_' + k] !== v) { d['_' + k] = v; if (k === 'html') d.innerHTML = v; else if (k === 'text') d.textContent = v; else if (k === 'cls') d.className = v; else d.style[k] = v; } }; // writes to the page only what changed
    const say = t => { el.say.textContent = t; el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); };
    const pops = []; let popI = 0;
    const pop = (x, z, text, kind = '', y = 0.6) => { const d = el.pops[popI++ % el.pops.length], was = pops.findIndex(p => p.d === d); if (was >= 0) pops.splice(was, 1); d.textContent = text; d.className = 'pop ' + kind; void d.offsetWidth; d.classList.add('on'); pops.push({ d, x, y, z, t: 1.5 }); };
    const flash = col => { el.flash.style.background = col; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); };
    let bubbleT = 0; const bubble = (t, secs = 1.6) => { el.bubble.textContent = t; el.bubble.classList.add('on'); bubbleT = secs; };

    // ----- the state -----
    let phase = 'intro', pt = ctx.test ? 1 : 4, T = 0, left = LIMIT, hp = HP.start, end = '', killer = null, tw = BODY.twitches, tell = 0, twGap = 0, twLast = -9, twHits = 0, tdir = [0, 0], lateSaid = false, lowSaid = false, idleSaid = false, scrT = 0;
    const body = { x: 0, z: 0, vx: 0, vz: 0 }, squirm = { x: 0, z: 0 }, P_ = { seat: patSeat, active: !!patSeat.bot, twitches: 0, groanT: 0, gone: 0, b: { t: 2 }, auto: !!patSeat.bot };
    const G = { scene, camera, done: false, results: [], headline: '', F, items, holes, spots: SPOTS, patient: P_, get phase() { return phase; }, get hp() { return hp; }, set hp(v) { hp = v; }, get left() { return left; }, set left(v) { left = v; }, get body() { return body; }, get twitches() { return tw; }, get tell() { return tell; }, get end() { return end; } };
    const worldOf = it => ({ x: BX + body.x + it.lx, z: body.z + it.lz });
    const tipOf = f => ({ x: f.x, z: f.z });
    const surfY = (x, z) => (((x - BX - body.x) / BELLY.ax) ** 2 + ((z - body.z) / BELLY.az) ** 2 < 1 ? TOP : 0.02);
    const holders = () => F.filter(f => f.spot != null).length, inside = () => items.filter(it => it.state === 'in' || it.state === 'under').length;

    if (!ctx.test) for (const [nm, f] of [['nb-thwop', 'kenney-impact/impactSoft_medium_002.ogg'], ['nb-clink', 'kenney-impact/impactMetal_light_001.ogg'], ['nb-out', 'kenney-interface/confirmation_002.ogg'], ['nb-win', 'kenney-jingles/jingles_PIZZI09.ogg'], ['nb-lose', 'kenney-jingles/jingles_SAX07.ogg'], ['nb-groan', 'kenney-interface/question_002.ogg']]) ctx.sound(nm, f);
    const buzz = () => { ctx.tone({ type: 'square', f0: 118, f1: 96, dur: 0.38, vol: 0.09 }); ctx.tone({ type: 'sawtooth', f0: 236, f1: 190, dur: 0.3, vol: 0.05 }); };

    // ----- the phones -----
    const work = f => { const at = awakeTools(); return { mine: items.filter(it => it.state === 'in' && !it.big && canLift(it.k, f.tool, at) && (!it.by.length || it.by[0] === f)), big: items.find(it => it.big && it.state === 'in' && (it.by.length < handsFor(awakeDocs().length) || it.by.includes(f))) }; };
    function docScreen(f) {
      const lab = f.held || f.spot != null ? { label: 'LET GO', sub: f.spot != null ? 'of ' + SPOTS[f.spot].name : 'puts it down' } : { label: 'GRAB', sub: 'hold it' };
      ctx.screen(f.seat, { kind: 'stick', hint: 'Move the ' + TOOL[f.tool].name.toLowerCase(), buttons: [lab] });
    }
    function patScreen() { ctx.screen(patSeat, { kind: 'stick', hint: 'Squirm', buttons: [{ label: 'TWITCH', sub: tw ? `${tw} left` : 'none left' }, { label: 'GROAN', sub: 'say something' }] }); }
    for (const f of F) docScreen(f);
    patScreen();
    function docMsg(f) {
      if (phase === 'intro') return `${TOOL[f.tool].name}. ${TOOL[f.tool].how}`;
      if (f.stun > 0) return 'BZZT! Hands shaking…';
      if (f.held) return `Carry ${f.held.name} to the green ring. Slowly.`;
      if (f.spot != null) return 'Holding. The patient moves less while you do.';
      const { mine, big } = work(f);
      if (mine.length) return `${TOOL[f.tool].name}: ${mine.slice(0, 2).map(it => `${it.name} (${it.hole.name})`).join(', ')}${mine.length > 2 ? ` +${mine.length - 2} more` : ''}`;
      if (big) return `Help with ${big.name} in ${big.hole.name}: it takes two hands.`;
      return 'Nothing for your tool right now. Hold the patient down: GRAB on a HOLD ring.';
    }
    function paint() {
      const at = awakeTools(), hands = handsFor(awakeDocs().length);
      put(el.count, 'html', `<b>${items.length - inside()}</b> OF ${items.length} OUT`);
      put(el.list, 'html', holes.map(h => {
        const it = h.cur; if (!it) return `<li class="out"><span class="tl"></span><span class="nm">${esc(h.name)}</span><span class="wh">EMPTY</span></li>`;
        const who = it.big ? `${hands} HAND${hands > 1 ? 'S' : ''}` : at.includes(it.tool) ? TOOL[it.tool].name : 'ANY TOOL', col = it.big ? BIGCOL : TOOL[it.tool].col;
        return `<li class="${it.by.length ? 'held' : ''}"><span class="tl" style="--tc:${col}"></span><span class="nm">${esc(it.name)}</span><span class="wh">${it.by.length ? 'ON ITS WAY' : who}</span></li>`;
      }).join(''));
      put(el.tw, 'html', Array.from({ length: BODY.twitches }, (_, i) => `<i class="${i < tw ? 'on' : ''}">⚡</i>`).join(''));
      for (const f of F) { const m = docMsg(f); if (m !== f.msg) { f.msg = m; ctx.status(f.seat, { msg: m }); } }
      const hn = holders(), pm = phase === 'intro' ? 'You are the PATIENT. Squirm with the stick, TWITCH three times, GROAN whenever.' : tell > 0 ? 'TWITCHING…' : hn && tw ? `${hn === 1 ? 'Somebody is' : 'They are'} holding you down. A TWITCH throws them off. ${tw} left.` : tw ? `TWITCH when they are carrying something. ${tw} left.` : 'No twitches left. Squirm. Groan.';
      if (pm !== P_.msg) { P_.msg = pm; ctx.status(patSeat, { msg: pm }); }
    }

    // ----- grabbing, carrying, the BZZT, out -----
    function release(f, quiet) {
      if (f.spot != null) { f.spot = null; if (!quiet) docScreen(f); }
      const it = f.held; if (!it) return; f.held = null; f.ox = 0; it.by = it.by.filter(x => x !== f); if (!quiet) docScreen(f);
      if (!it.by.length) { it.vx = it.vz = 0; it.scr = 0; }
    }
    function grab(f, it) {
      if (it.by.includes(f)) return; it.by.push(f); f.held = it; f.suck = 0; docScreen(f);
      // the tool snaps onto the thing. (It used to be the thing that jumped to the tool, straight into the side of its hole:
      // a GRAB a finger's width off was a BZZT before anybody had moved.) Two on the big one stand either side of it
      const w = worldOf(it); f.ox = it.big ? (it.by[0] !== f ? -it.by[0].ox : f.x < w.x ? -0.17 : 0.17) : 0; f.x = w.x + f.ox; f.z = w.z; f.vx = f.vz = 0;
      if (!it.big) { it.wx = w.x; it.wz = w.z; it.vx = it.vz = 0; }
      ctx.sfx(f.tool === 'plunger' ? 'nb-thwop' : 'nb-clink', 0.6, f.tool === 'magnet' ? 0.8 : 1.3); ctx.vibrate(f.seat, 30);
      if (it.big && it.by.length < handsFor(awakeDocs().length)) pop(w.x, w.z, 'NEEDS ANOTHER HAND', 'warn');
    }
    function hold(f, s) { f.spot = s; f.suck = 0; docScreen(f); ctx.sfx('nb-thwop', 0.4, 0.7); ctx.vibrate(f.seat, 30); if (!idleSaid) { idleSaid = true; say(DOC.hold); } paint(); }
    function zap(it, f, at) {
      const w = { x: BX + body.x + at.x, z: body.z + at.z }, byTwitch = T - twLast < TWZAP;
      for (const o of [...it.by]) { release(o); o.stun = 0.7; }
      const b = pointAt(it.hole.pts, backTo(it.hole, nearest(it.hole.pts, it.lx, it.lz).s)); it.dx += it.lx - b.x; it.dz += it.lz - b.z; // (drawn sliding back, not jumping)
      it.lx = b.x; it.lz = b.z; it.zaps++; it.scr = 0; it.hole.flash = 1;
      f.zaps++; hp = Math.max(0, hp - (byTwitch && twHits > 0 ? HP.chain : HP.zap)); if (byTwitch) twHits++; killer = f.seat.uid; spike = 1;
      buzz(); flash('#ff2a3a'); ctx.vibrate(f.seat, 320); ctx.vibrate(patSeat, 120); sparks(w.x, w.z, 14, ['#fff6c0', '#ffd23a', '#ff5a3a'], 2.4);
      pop(w.x, w.z, 'BZZT!', 'bad'); bubble(pick(OW), 1.4); if (Math.random() < 0.5) say(pick(DOC.zap));
      if (hp <= 0) finish('flat');
      else if (hp <= HP.start * 0.35 && !lowSaid) { lowSaid = true; say(DOC.low); }
      paint();
    }
    function takeOut(it) {
      if (it.state !== 'in') return;
      const w = worldOf(it), credit = [...it.by]; for (const o of credit) { o.out++; release(o); }
      it.state = 'fly'; it.fly = 0; it.wx = w.x; it.wz = w.z; it.fx = w.x; it.fz = w.z; it.slot = items.filter(x => x.state === 'out' || x.state === 'fly').length - 1; hp = Math.min(HP.start, hp + HP.out);
      ctx.sfx('nb-out', 0.8); ctx.tone({ type: 'triangle', f0: 660, f1: 1320, dur: 0.18, vol: 0.06 }); sparks(w.x, w.z, 10, ['#3bff9a', '#eafff2'], 1.6);
      pop(w.x, w.z, `${it.name}: OUT`, 'good'); for (const o of credit) ctx.vibrate(o.seat, 60);
      const nx = items.find(x => x.state === 'under' && x.hole === it.hole); it.hole.cur = nx || null;
      if (nx) { nx.state = 'in'; nx.pop = 0; nx.mesh.visible = true; const p = worldOf(nx); pop(p.x, p.z, `UNDER IT: ${nx.name}`, 'warn'); say(pick(DOC.under)); } else say(pick(DOC.out));
      if (!inside()) finish('all');
      paint();
    }
    // carry: move a held thing toward where its hands want it, through the hole, a small step at a time. The side stops it:
    // it scrapes along, sparks fly, and a moment later (SCRAPE.grace, over the whole carry) or in a slam or a twitch it is a BZZT
    function carry(it, dt) {
      const need = it.big ? handsFor(awakeDocs().length) : 1;
      if (it.by.length < need) return;
      let tx = 0, tz = 0; const f0 = it.by[0], mag = !it.big && f0.tool === 'magnet';
      if (mag) { it.vx += ((f0.x - it.wx) * 70 - it.vx * 9) * dt; it.vz += ((f0.z - it.wz) * 70 - it.vz * 9) * dt; it.wx += it.vx * dt; it.wz += it.vz * dt; tx = it.wx; tz = it.wz; } // it hangs off the magnet and swings
      else for (const f of it.by) { tx += (f.x - f.ox) / it.by.length; tz += f.z / it.by.length; }
      let nx = tx - BX - body.x, nz = tz - body.z; const tz_ = T - twLast < TWZAP;
      if (it.big && !tz_) { const dx = nx - it.lx, dz = nz - it.lz, d = Math.hypot(dx, dz), mx = 1.3 * dt; if (d > mx) { nx = it.lx + dx / d * mx; nz = it.lz + dz / d * mx; } } // heavy: it follows at its own pace
      const r = slide(it.hole, it.r, it.lx, it.lz, nx, nz); it.lx = r.x; it.lz = r.z;
      if (r.k === 'out') return takeOut(it);
      if (r.k === 'touch') {
        it.scr += dt; it.hole.warn = 1; if (r.over > SCRAPE.slam || tz_ || it.scr >= SCRAPE.grace) return zap(it, it.big ? it.by.reduce((a, f) => Math.hypot(f.x - f.ox - BX - body.x - it.lx, f.z - body.z - it.lz) > Math.hypot(a.x - a.ox - BX - body.x - it.lx, a.z - body.z - it.lz) ? f : a) : f0, r);
        if (T > scrT) { scrT = T + 0.07; const w = worldOf(it); sparks(w.x, w.z, 3, ['#ffe27a', '#ffffff'], 1.1, 0.3); ctx.tone({ type: 'square', f0: 1900, f1: 900, dur: 0.05, vol: 0.03 }); for (const f of it.by) ctx.vibrate(f.seat, 40); }
        if (mag) { it.vx *= 0.6; it.vz *= 0.6; }
      } else it.scr = Math.max(0, it.scr - dt * SCRAPE.heal);
      // the hand is where the thing is: a wall that stops one stops the other, so nobody has to come back from far past it
      const w = worldOf(it);
      if (mag) { it.wx = w.x; it.wz = w.z; const dx = f0.x - w.x, dz = f0.z - w.z, d = Math.hypot(dx, dz); if (d > 0.14) { f0.x = w.x + dx / d * 0.14; f0.z = w.z + dz / d * 0.14; } }
      else if (!it.big) { f0.x = w.x; f0.z = w.z; }
      else for (const f of [...it.by]) if (Math.hypot(f.x - f.ox - w.x, f.z - w.z) > 0.55) { release(f); pop(f.x, f.z, 'SLIPPED', 'warn'); }
    }
    // the twitch: a warning everyone sees (and which way it will go), then a kick to the whole body
    function startTwitch(dx, dz) {
      if (phase !== 'op' || tw <= 0 || tell > 0 || twGap > 0) return false;
      tw--; P_.twitches++; tell = BODY.tell; twGap = BODY.gap; const d = Math.hypot(dx, dz);
      if (d < 0.3) { const a = Math.random() * PI * 2; tdir = [Math.cos(a), Math.sin(a)]; } else tdir = [dx / d, dz / d];
      el.arrow.style.transform = `rotate(${(Math.atan2(tdir[1], tdir[0]) * 180 / PI).toFixed(0)}deg)`;
      say(DOC.twitch); patScreen(); ctx.tone({ type: 'sine', f0: 1500, f1: 1500, dur: 0.12, vol: 0.05 }); for (const f of F) ctx.vibrate(f.seat, 80); paint();
      return true;
    }
    function kick() {
      const k = BODY.kick * heldDown(holders()); body.vx += tdir[0] * k; body.vz += tdir[1] * k; twLast = T; twHits = 0;
      for (const f of F) if (f.spot != null) { pop(f.x, f.z, 'THROWN OFF', 'warn'); release(f); f.stun = 0.6; f.vx = tdir[0] * 3; f.vz = tdir[1] * 3; }
      bubble(pick(['HNNNG', 'EEP', 'AAAH', 'SORRY NOT SORRY']), 1.2); ctx.noise({ dur: 0.18, vol: 0.06, f: 300 });
    }

    // ----- bots (and the test's autopilot): a surgeon goes for something its tool lifts, then walks it out along the hole -----
    function botDoc(f, dt) {
      const b = f.b; let tx = f.x, tz = f.z, down = false, slow = 1;
      if ((b.drop -= dt) > 0) return { x: 0, y: 0, down: false };
      if (tell > 0 && f.held && !f.held.big && b.react !== P_.twitches) { b.react = P_.twitches; if (Math.random() < 0.6) { b.drop = 1.1; return { x: 0, y: 0, down: false }; } }
      const at = awakeTools(), hands = handsFor(awakeDocs().length);
      if (f.held) {
        const it = f.held, nn = nearest(it.hole.pts, it.lx, it.lz);
        if (it.by.length < hands && it.big) { tx = f.x; tz = f.z; down = true; }
        else { const a = pointAt(it.hole.pts, Math.min(it.hole.len, nn.s + (it.big ? 0.12 : 0.14))); tx = BX + body.x + a.x + f.ox; tz = body.z + a.z; down = true; slow = 0.42; const perp = Math.sin(T * 2.1 + f.i * 1.7) * 0.045; tx += -Math.sin(nn.s * 3) * perp; tz += Math.cos(nn.s * 3) * perp; } // a drunk hand wanders a little
        if (!it.big && f.tool === 'magnet') slow *= 0.8;
      } else {
        const mine = items.filter(it => it.state === 'in' && (it.big ? it.by.length < hands : !it.by.length && canLift(it.k, f.tool, at)) && !F.some(o => o !== f && o.b.goal === it && !it.big));
        mine.sort((a, c) => (a.big - c.big) || Math.hypot(worldOf(a).x - f.x, worldOf(a).z - f.z) - Math.hypot(worldOf(c).x - f.x, worldOf(c).z - f.z));
        const it = mine[0]; b.goal = it || null;
        if (it) { const w = worldOf(it), d = Math.hypot(w.x - f.x, w.z - f.z); tx = w.x; tz = w.z; down = d < TOOL[f.tool].grab * 0.6; if (f.tool === 'plunger' && d < 0.1) slow = 0; }
        else if (f.spot != null) return { x: 0, y: 0, down: true };
        else { const s = SPOTS.findIndex((_, i) => !F.some(o => o !== f && (o.spot === i || (!o.b.goal && !o.held && o.auto && o.i < f.i && o.b.sp === i)))); b.sp = s; if (s >= 0) { tx = BX + body.x + SPOTS[s].x; tz = body.z + SPOTS[s].z; down = Math.hypot(tx - f.x, tz - f.z) < 0.25; slow = 0.8; } else { tx = f.home[0]; tz = 2.6; } }
      }
      // a bot stops to think now and then, and once in a while its hand slips
      if ((b.t -= dt) <= 0) { b.t = 2 + Math.random() * 3; b.nap = (f.held ? 0.3 : 0.4) + Math.random() * 1.2; if (f.held && Math.random() < (ctx.test ? 0 : 0.6)) b.slip = 0.25 + Math.random() * 0.32; }
      if ((b.nap -= dt) > 0) return { x: 0, y: 0, down: !!f.held || f.spot != null };
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), k = slow * Math.min(1, d * (f.held ? 8 : 3)) / Math.max(d, 1e-4);
      let ox = 0, oz = 0; if ((b.slip -= dt) > 0) { ox = -dz / Math.max(d, 1e-4) * 0.9; oz = dx / Math.max(d, 1e-4) * 0.9; }
      return { x: dx * k + ox, y: -(dz * k + oz), down };
    }
    function botPat(dt) {
      const b = P_.b; if ((b.t -= dt) <= 0) { b.t = 1 + Math.random() * 2; b.x = (Math.random() - 0.5) * 1.2; b.y = (Math.random() - 0.5) * 1.2; }
      let press = false;
      if (phase === 'op' && tw > 0 && T > BODY.first + 2) {
        const busy = items.filter(it => it.by.length && it.state === 'in' && nearest(it.hole.pts, it.lx, it.lz).s > 0.4).length;
        if (busy && Math.random() < dt * 0.05 * busy) press = true;
      }
      return { x: b.x || 0, y: b.y || 0, tw: press, groan: Math.random() < dt * 0.08 };
    }

    function finish(k) {
      if (phase !== 'op' && phase !== 'intro') return;
      end = k; phase = 'end'; pt = ctx.test ? 1.2 : 4.2; tell = 0;
      for (const f of F) release(f, true);
      const surg = F.map(f => ({ id: f.seat.uid, out: f.out, zaps: f.zaps, active: f.active })), pat = patSeat.house ? null : { id: patSeat.uid, active: P_.active, twitches: P_.twitches };
      G.results = tally(k, surg, pat, killer);
      const kf = F.find(f => f.seat.uid === killer), stillIn = items.filter(it => it.state === 'in' || it.state === 'under'), all = items.length;
      G.headline = k === 'all' ? `All ${all} out. ${patSeat.name} ${patSeat.house ? 'walks home' : 'drinks 2'}.` : k === 'flat' ? `FLATLINE. ${kf ? kf.seat.name : 'Somebody'} had the last buzz.` : `Time. ${patSeat.name} keeps ${stillIn[0] ? stillIn[0].name.toLowerCase() : 'the lot'}${stillIn.length > 1 ? ` and ${stillIn.length - 1} more` : ''}.`;
      say(k === 'all' ? DOC.all : k === 'flat' ? DOC.flat : DOC.time);
      el.stamp.innerHTML = k === 'all' ? `CURED<small>all ${all} out</small>` : k === 'flat' ? `FLATLINE<small>${esc(patSeat.name)} wins</small>` : `TIME<small>${stillIn.length} still inside</small>`; el.stamp.className = 'stamp on ' + (k === 'all' ? 'ok' : 'dead');
      ctx.sfx(k === 'all' ? 'nb-win' : 'nb-lose', 0.8); if (k === 'flat') ctx.tone({ type: 'sine', f0: 1000, f1: 1000, dur: 1.6, vol: 0.05 });
      if (k === 'all') for (const x of [-1.8, 0.3, 2.2]) sparks(x, 0, 28, COLORS, 3.4, 1.5);
      bubble(k === 'all' ? 'I FEEL AMAZING' : k === 'flat' ? 'x_x' : 'STILL GOT IT IN ME', 3);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: k === 'all' ? 'Cured!' : k === 'flat' ? 'Flatline' : 'Out of time', body: `You got ${f.out} out${f.zaps ? ` and buzzed ${f.zaps} time${f.zaps > 1 ? 's' : ''}` : ''}.` });
      ctx.screen(patSeat, { kind: 'wait', title: k === 'all' ? 'Cured. Drink 2.' : 'You win', body: k === 'all' ? 'They got everything out of you.' : k === 'flat' ? 'You flatlined on them.' : 'Some of it is still in there. It is yours now.' });
      paint();
    }

    ctx.banner('DR. NOBODY', `the patient: ${patSeat.name}`, 2.6); say(pick(DOC.intro)); paint();
    for (const f of F) f.home = [f.x, f.z];

    const v3 = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
    const spot = (m, x, y, z, s, col, q = Q) => { M4.compose(V.set(x, y, z), q, S3.setScalar(s)); m.setMatrixAt(m.count, M4); m.setColorAt(m.count++, C.set(col)); }, sent = m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
    const pin = (d, x, y, z, lo = 0, hi = 1) => { v3.set(x, y, z).project(camera); d.style.left = (clamp(v3.x * 0.5 + 0.5, lo, hi) * innerWidth).toFixed(1) + 'px'; d.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; };
    G.update = dt => {
      T += dt;
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'op'; say(goLine(items.length, LIMIT)); ctx.sfx('ding'); paint(); } }
      else if (phase === 'op') {
        left -= dt; twGap -= dt;
        if (left <= 30 && !lateSaid) { lateSaid = true; say(DOC.late); }
        if (left <= 0) { left = 0; finish('time'); }
      } else if (phase === 'end') { if ((pt -= dt) <= 0) G.done = true; }
      const live = phase === 'op';

      // the patient (one whose phone has gone to sleep goes on twitching by itself, and wins nothing for it)
      {
        P_.gone = patSeat.on === false ? P_.gone + dt : 0;
        const c = ctx.ctl(patSeat), self = P_.auto || P_.gone > 8, inp = self ? botPat(dt) : { x: c.x, y: c.y, tw: c.pressed(0), groan: c.pressed(1) };
        if (!self && (Math.abs(c.x) + Math.abs(c.y) > 0.2 || inp.tw || inp.groan)) P_.active = true;
        const sq = BODY.squirm * heldDown(holders()), sx = live ? inp.x * sq : 0, sz = live ? -inp.y * sq : 0, mv = 0.12 * dt; // the squirm creeps, it never jumps
        squirm.x += clamp(sx - squirm.x, -mv, mv); squirm.z += clamp(sz - squirm.z, -mv, mv);
        if (inp.tw) { if (!startTwitch(inp.x, -inp.y) && live && !self) { P_.msg = tw ? 'Not yet: wait a moment.' : 'No twitches left.'; P_.msgT = 1.5; ctx.status(patSeat, { msg: P_.msg }); } }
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
        const busy = Math.abs(inp.x) + Math.abs(inp.y) > 0.2 || inp.down; if (!f.auto && busy) f.active = true; f.idle = busy ? 0 : f.idle + dt;
        if (f.stun > 0) { f.stun -= dt; inp = { x: 0, y: 0, down: false }; }
        if (!live) inp.down = false;
        if (f.spot != null) { // both hands on an arm or a leg: the stick waits
          const s = SPOTS[f.spot]; if (!inp.down || f.seat.on === false && !f.auto) release(f); else { f.x = BX + body.x + s.x; f.z = body.z + s.z; f.vx = f.vz = 0; }
        } else {
          let k = SPEED; if (f.held) { const m = Math.min(1, Math.hypot(inp.x, inp.y)); k = CARRY * (0.45 + 0.55 * m) * (f.seat.kb ? 0.5 : 1); } // carrying is slow, and slower still for a small push: keys have no small push, so they get half
          const a = Math.min(1, dt * (f.stun > 0 ? 4 : 14)); f.vx += (inp.x * k - f.vx) * a; f.vz += (-inp.y * k - f.vz) * a;
          f.x = clamp(f.x + f.vx * dt, BOUND.x0, BOUND.x1); f.z = clamp(f.z + f.vz * dt, BOUND.z0, BOUND.z1);
        }
        if (f.held && !inp.down) release(f);
        else if (!f.held && f.spot == null && inp.down && live) {
          const at = awakeTools(), hands = handsFor(awakeDocs().length); let best = null, bd = 9;
          for (const it of items) { if (it.state !== 'in' || !canLift(it.k, f.tool, at) || it.by.length >= (it.big ? hands : 1)) continue; const w = worldOf(it), d = Math.hypot(w.x - f.x, w.z - f.z); if (d < (it.big ? Math.max(0.32, TOOL[f.tool].grab) : TOOL[f.tool].grab) && d < bd) { bd = d; best = it; } }
          if (best && f.tool === 'plunger' && !best.big) { if (Math.hypot(f.vx, f.vz) < 0.6) f.suck += dt; else f.suck = Math.max(0, f.suck - dt * 2); if (f.suck >= 0.35) grab(f, best); }
          else if (best) grab(f, best);
          else {
            f.suck = 0; let s = -1, sd = 0.45; SPOTS.forEach((p, i) => { const d = Math.hypot(BX + body.x + p.x - f.x, body.z + p.z - f.z); if (d < sd && !F.some(o => o.spot === i)) { sd = d; s = i; } }); if (s >= 0) hold(f, s);
            else if (!f.auto && !f.missed) { // GRAB on something its tool cannot lift says so, instead of doing nothing
              const no = items.find(it => it.state === 'in' && !it.big && !it.by.length && !canLift(it.k, f.tool, at) && Math.hypot(worldOf(it).x - f.x, worldOf(it).z - f.z) < it.r + 0.08); if (no) { f.missed = true; pop(f.x, f.z, `NEEDS THE ${TOOL[no.tool].name}`, 'warn'); }
            }
          }
        } else if (!inp.down) { f.suck = 0; f.missed = false; }
        f.dip += ((f.held || f.spot != null || (inp.down && live) ? 1 : 0) - f.dip) * Math.min(1, dt * 12);
        if (f.seat.on === false && !f.auto && f.held) release(f, true); // a phone that went to sleep lets go
      }
      // the junk
      for (const h of holes) h.warn = Math.max(0, h.warn - dt * 6);
      discM.count = rimM.count = 0;
      for (const it of items) {
        if (it.state === 'in' && live && it.by.length) carry(it, dt);
        if (it.state === 'fly') {
          it.fly = Math.min(1, it.fly + dt * 1.5); const k = it.fly, a = it.slot * 2.4, rr = it.slot ? 0.18 + (it.slot % 3) * 0.13 : 0, tx = TRAY.x + Math.cos(a) * rr, tz = TRAY.z + Math.sin(a) * rr;
          it.mesh.position.set(it.fx + (tx - it.fx) * k, 0.22 + it.slot * 0.02 + Math.sin(k * PI) * 2.2, it.fz + (tz - it.fz) * k); it.mesh.rotation.y = it.rot + k * 9;
          if (k >= 1) { it.state = 'out'; ctx.tone({ type: 'triangle', f0: 1400, f1: 1100, dur: 0.06, vol: 0.04 }); }
          continue;
        }
        if (it.state !== 'in') continue;
        const w = worldOf(it), held = it.by.length > 0, e = Math.min(1, dt * 12); it.dx -= it.dx * e; it.dz -= it.dz * e; it.pop = Math.min(1, it.pop + dt * 3);
        const x = w.x + it.dx, z = w.z + it.dz, sc = 0.3 + 0.7 * it.pop + Math.sin(it.pop * PI) * 0.35;
        it.mesh.position.set(x, TOP + (held ? 0.14 + Math.sin(T * 8 + it.i) * 0.01 : 0.02), z); it.mesh.scale.setScalar(sc * (it.big ? 1 : it.r / 0.13));
        it.mesh.rotation.z = held && !it.big && it.by[0].tool === 'magnet' ? clamp(it.vx * 0.3, -0.5, 0.5) : 0;
        spot(discM, x, TOP + 0.012, z, it.r, '#fff3e6'); spot(rimM, x, TOP + 0.014, z, it.r, it.scr > 0.02 ? (Math.sin(T * 40) > 0 ? '#ffffff' : '#ff3b4a') : it.big ? BIGCOL : TOOL[it.tool].col);
      }
      sent(discM); sent(rimM);
      if (phase === 'end' && end === 'flat') for (const f of F) f.dip = 0;
      // where the tools are drawn: high when empty, down in the hole while grabbing; a buzzed tool shakes; two on one thing lean apart
      ringM.count = 0; const ez = Math.min(1, dt * 28);
      for (const f of F) {
        f.px += (f.x - f.px) * ez; f.pz += (f.z - f.pz) * ez; f.lean += ((f.ox ? Math.sign(f.ox) * 0.75 : f.spot != null && SPOTS[f.spot].z < 0 ? 2.6 : 0) - f.lean) * Math.min(1, dt * 9);
        const y = surfY(f.px, f.pz), sh = f.stun > 0 ? (Math.random() - 0.5) * 0.08 : 0;
        f.root.position.set(f.px + sh, y + 0.42 - f.dip * 0.34, f.pz + sh); f.root.rotation.y = f.lean; f.mesh.rotation.z = -f.vx * 0.06; f.mesh.rotation.x = 0.95 - f.vz * 0.05;
        if (!f.held && f.spot == null) spot(ringM, f.px, y + 0.03, f.pz, 0.85 + f.dip * 0.3 + (f.suck > 0 ? 0.8 - f.suck * 2 : 0), ctx.color(f.seat));
      }
      sent(ringM);
      // the rings to hold the patient by: bright once somebody has nothing else to do
      if (live && T > spotAt) { spotAt = T + 0.4; spare = F.some(f => { if (f.held || f.spot != null) return false; const w = work(f); return !w.mine.length && !w.big; }); }
      spotM.count = 0; if (live) SPOTS.forEach((s, i) => { const on = F.find(f => f.spot === i); if (on || spare) spot(spotM, BX + body.x + s.x, 0.62, body.z + s.z, on ? 0.9 : 1 + Math.sin(T * 5) * 0.06, on ? ctx.color(on.seat) : '#ffffff'); }); sent(spotM);
      // the holes: yellow while something scrapes, red after a BZZT; the way out pulses green while something is on its way
      for (const h of holes) {
        h.flash = Math.max(0, h.flash - dt * 2.2); const a = Math.max(h.flash * 0.95, h.warn * 0.6); h.glow.visible = a > 0.01; if (a > 0.01) { h.glow.material.opacity = a; h.glow.material.color.set(h.flash > 0.05 ? 0xff1428 : 0xffc21a); }
        const it = h.cur, on = !!it && it.state === 'in'; h.exitM.visible = on; if (on) { const k = it.by.length ? 1 + Math.sin(T * 10) * 0.1 : 1; h.exitM.scale.set(k, 1, k); h.exitM.material.opacity = it.by.length ? 1 : 0.6; }
      }
      // sparks
      sparkM.count = 0;
      for (let i = sp.length - 1; i >= 0; i--) { const p = sp[i]; if ((p.t -= dt) <= 0) { sp.splice(i, 1); continue; } p.vy -= 9 * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; spot(sparkM, p.x, p.y, p.z, p.s * Math.min(1, p.t / p.l * 2.5), p.c, Q2.setFromAxisAngle(UP, p.r + p.t * 9)); }
      sent(sparkM);
      // the patient's body: arms and legs splayed out, flailing in a twitch or a BZZT (not the ones somebody holds); the head shakes
      {
        const pan = tell > 0 || T - twLast < 0.6 || spike > 0.4, held = i => F.some(f => f.spot === i) ? 0.12 : 1, fl = pan ? Math.sin(T * 26) * 0.35 : Math.sin(T * 1.3) * 0.04;
        armA.rotation.set(0, 0, -1.12 - fl * held(1)); armB.rotation.set(0, 0, 1.12 + fl * held(0));
        legA.rotation.set(0, 0, -0.2 + (pan ? Math.sin(T * 22) * 0.2 * held(2) : 0)); legB.rotation.set(0, 0, 0.2 - (pan ? Math.sin(T * 22 + 1) * 0.2 : 0));
        headP.rotation.set(0, 0, pan ? Math.sin(T * 30) * 0.25 : end === 'flat' ? 0.5 : Math.sin(T * 0.7) * 0.08);
        lie.position.y = 0.32 + (end === 'all' && phase === 'end' ? Math.abs(Math.sin(T * 7)) * 0.25 : 0);
        ch.body.position.y = ch.hip;
      }
      // the end leans in: over the belly for a cure, over the face for the rest
      if (phase === 'end') { const k = Math.min(1, dt * 2.2); zoom += ((end === 'all' ? 0.9 : 0.8) - zoom) * k; lookX += ((end === 'all' ? CX : -0.9) - lookX) * k; aim(); }

      // the HUD: clock, monitor, the warning, the speech bubble, pop-ups
      const sec = Math.ceil(left); put(el.clock, 'text', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`); put(el.clockBox, 'cls', 'clock' + (left <= 30 && live ? ' late' : ''));
      const dead = end === 'flat', bpm = dead ? 0 : clamp(70 + (HP.start - hp) * 0.9 + (tell > 0 ? 40 : 0) + spike * 50, 55, 190);
      spike = Math.max(0, spike - dt * 1.5);
      if (!dead) { beatPh += dt * bpm / 60; if (beatPh >= 1) { beatPh -= 1; if (live) ctx.tone({ type: 'sine', f0: hp < 35 ? 1250 : 980, dur: 0.06, vol: 0.03 }); } }
      traceAcc += dt * 80; while (traceAcc >= 1) { traceAcc--; const p = beatPh; let v = 0; if (!dead) { if (p < 0.08) v = Math.sin(p / 0.08 * PI) * 0.12; else if (p > 0.16 && p < 0.19) v = -0.15; else if (p >= 0.19 && p < 0.23) v = 1; else if (p >= 0.23 && p < 0.27) v = -0.35; else if (p > 0.42 && p < 0.58) v = Math.sin((p - 0.42) / 0.16 * PI) * 0.22; } v += (Math.random() - 0.5) * (0.04 + spike * 0.8); trace[tracei++ % trace.length] = v; }
      if ((monT -= dt) <= 0) { // thirty times a second is plenty, and the glow is a second, wider line (a blurred shadow on a canvas is slow)
        monT = 0.032; const W = 360, H = 96, col = dead ? '#FF3B4A' : hp < 35 ? '#FFD23A' : '#3BFF9A'; g2.fillStyle = '#031512'; g2.fillRect(0, 0, W, H); g2.strokeStyle = '#0b3328'; g2.lineWidth = 1; g2.beginPath(); for (let x = 0; x < W; x += 24) { g2.moveTo(x, 0); g2.lineTo(x, H); } g2.stroke();
        g2.lineJoin = 'round'; g2.beginPath(); for (let i = 0; i < trace.length; i++) { const v = trace[(tracei + i) % trace.length], x = i / (trace.length - 1) * W, y = H * 0.6 - v * H * 0.48; i ? g2.lineTo(x, y) : g2.moveTo(x, y); }
        g2.strokeStyle = col; g2.globalAlpha = 0.25; g2.lineWidth = 8; g2.stroke(); g2.globalAlpha = 1; g2.lineWidth = 2.5; g2.stroke();
      }
      put(el.bpm, 'text', dead ? '---' : String(Math.round(bpm))); put(el.hp, 'transform', `scaleX(${(hp / HP.start).toFixed(3)})`); put(el.mon, 'cls', 'mon' + (dead ? ' flat' : hp < 35 ? ' low' : ''));
      put(el.vign, 'opacity', (dead ? 0.85 : hp < 40 ? (40 - hp) / 40 * 0.7 : 0).toFixed(2));
      put(el.tell, 'cls', 'tell' + (tell > 0 ? ' on' : '')); put(el.edge, 'cls', 'edge' + (tell > 0 ? ' on' : ''));
      const hx = BX + body.x - BELLY.ax - 0.75;
      if (tell > 0) pin(el.tell, BX + body.x, 0.9, body.z + 0.35);
      if (bubbleT > 0) { bubbleT -= dt; pin(el.bubble, hx, 0.9, body.z - 0.75, 0.125, 0.875); if (bubbleT <= 0) el.bubble.classList.remove('on'); }
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t -= dt; if (p.t <= 0) { p.d.classList.remove('on'); pops.splice(i, 1); continue; } pin(p.d, p.x, p.y, p.z - (1.5 - p.t) * 0.3, 0.1, 0.9); }
      if (P_.msgT > 0) P_.msgT -= dt; else if (Math.floor(T * 3) !== Math.floor((T - dt) * 3)) paint();
    };
    let spotAt = 0, spare = false;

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
      ptAt: (k, s) => pointAt(items[k].hole.pts, s), lenOf: k => items[k].hole.len, holders,
      docOf: seat => F.findIndex(f => f.seat === seat),
    });
    G.dispose = () => {
      for (const f of F) { f.tag.material.map.dispose(); f.tag.material.dispose(); f.root.traverse(o => o.isMesh && o.geometry.dispose()); }
      ptag.material.map.dispose(); ptag.material.dispose(); ch.dispose();
      for (const it of items) it.mesh.traverse(o => o.isMesh && o.geometry.dispose());
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose();
      own.length = items.length = sp.length = pops.length = 0;
    };
    G.resize = (w, h) => frame(w, h);
    G.onQuality = (lv, Lq) => { sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    return G;
  },
};
