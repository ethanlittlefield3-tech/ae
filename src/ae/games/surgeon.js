// ---------- DRUNK SURGEON: one patient on the table, a crew of drunk surgeons, one tool each ----------
// Seen from the big lamp over the table. Every player is a rubber-gloved hand holding one tool, and every hand sways
// (more with every sip they have had tonight, and more after every patient). The crew works through three patients:
// cut along the dotted line, get the junk out, swap the bad organ, keep him asleep, keep his heart going, staple him
// shut. Mistakes bleed. The heart monitor in the corner says how it is going.
//   SCALPEL  cuts the line, cuts loose whatever is stuck in the belly        TONGS    grab, carry, let go over the bin
//   SPONGE   blood hides the line, makes things slip and costs him vitals    STAPLER  shuts bleeders, then the patient
//   PADDLES  knock out the live thing he swallowed, restart the heart        SYRINGE  tops up the ASLEEP meter, not over the top
// Everything happens at once, at a pace set by how many are playing (LOAD), so no tool stands idle. Between patients the
// tools move on by one. A hand whose phone is asleep is moved by the nurse (f.nap), or one sleeper would stop the night.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';

const PI = Math.PI, CX = -0.3, RX = 1.55, RZ = 0.66, FLOOR = 1.45, LINE0 = CX - 1.3, LINE1 = CX + 1.3, SEGS = 12, MARKS = 8;
const BIN = { x: 2.55, z: 1.62, r: 0.5 }, COOLER = { x: -2.55, z: 1.62, r: 0.5 }, PORT = { x: -1.05, z: 1.02 };
const BOUND = { x0: -3.3, x1: 3.35, z0: -1.25, z1: 2.05 };
const TOOLS = ['scalpel', 'tongs', 'sponge', 'stapler', 'paddles', 'syringe'];
const TOOL = {
  scalpel: { name: 'SCALPEL', act: 'CUT', sub: 'hold it on the line', job: 'Cut the patient open. Later, cut things loose.', how: 'hold it along the dotted line', col: '#D9E3EA' },
  tongs: { name: 'TONGS', act: 'GRAB', sub: 'hold, carry, let go', job: 'Take out what does not belong.', how: 'hold it, carry, let go over the bin', col: '#9FB3C2' },
  sponge: { name: 'SPONGE', act: 'MOP', sub: 'hold it over blood', job: 'Clean up the blood.', how: 'hold it over the blood', col: '#FFD23A' },
  stapler: { name: 'STAPLER', act: 'STAPLE', sub: 'tap on each spot', job: 'Staple the bleeding spots. At the end, staple the patient shut.', how: 'tap it on each spot', col: '#8C96A0' },
  paddles: { name: 'PADDLES', act: 'ZAP', sub: 'hold, then let go', job: 'Knock out live things. Restart a stopped heart.', how: 'hold it on the spot, then let go. Not near friends!', col: '#FF8A2B' },
  syringe: { name: 'SYRINGE', act: 'JAB', sub: 'hold it on the IV', job: 'Keep the patient asleep.', how: 'hold it on the IV in the arm. Let go when it is full', col: '#5FE0FF' },
};
const ORGANS = {
  heart: { name: 'HEART', x: -1.05, z: -0.18, col: 0xc8202c },
  liver: { name: 'LIVER', x: -0.5, z: -0.3, col: 0x7a1f1f },
  stomach: { name: 'STOMACH', x: -0.45, z: 0.3, col: 0xe98c96 },
  guts: { name: 'GUTS', x: 0.3, z: 0.0, col: 0xf0a3a0 },
  kidneyL: { name: 'KIDNEY', x: 0.98, z: -0.33, col: 0x9c2f3a },
  kidneyR: { name: 'KIDNEY', x: 0.98, z: 0.33, col: 0x9c2f3a },
  appendix: { name: 'APPENDIX', x: 0.72, z: 0.04, col: 0xe0a070 },
};
const OBJ = { duck: 'RUBBER DUCK', keys: 'CAR KEYS', shot: 'SHOT GLASS', remote: 'TV REMOTE', golf: 'GOLF BALL', ring: 'WEDDING RING', phone: 'PHONE', dice: 'DICE', gnome: 'GARDEN GNOME', fork: 'FORK' };
const LIVE = { crab: { name: 'CRAB', bite: 'PINCHED' }, rat: { name: 'RAT', bite: 'BIT' } }; // swallowed, and not happy about it: the paddles first, then the tongs
const SLOTS = [[-1.15, 0.32], [-0.05, -0.4], [-0.02, 0.4], [0.38, 0.36], [0.42, -0.36], [-0.82, 0.06], [1.28, 0.0]];
const HE = { he: 'he', him: 'him', his: 'his' }, SHE = { he: 'she', him: 'her', his: 'her' };
const CASES = [
  // objs: the first few by how many play. doze: seconds from fast asleep to awake. flat / spont: seconds between those events
  // once the belly is open (the first comes sooner); 0 = never. All of them for a crew of six (see LOAD).
  { name: 'GARY', age: 41, who: HE, why: 'Swallowed his car keys. And a rubber duck. And a live crab.', objs: ['keys', 'duck', 'shot', 'golf', 'fork', 'dice'], live: ['crab'], cut: 'appendix', amp: 0, waves: 0, doze: 10, flat: 26, spont: 9, look: { skin: 0xf0c4a0, sheet: 0x4aa3c8, hair: 'tache' } },
  { name: 'DORIS', age: 67, who: SHE, why: 'Sold a kidney online, bought a used one. There is also a rat.', objs: ['remote', 'dice', 'ring', 'fork', 'golf'], live: ['rat'], swap: 'kidneyL', amp: 0.2, waves: 2, doze: 9, flat: 22, spont: 8, look: { skin: 0xf4d6c0, sheet: 0xc86a9a, hair: 'curls' } },
  { name: 'BIG RON', age: 52, who: HE, why: 'Broken heart. Actually broken, in two bits. The phone in there is ringing.', objs: ['phone', 'duck', 'keys', 'shot', 'gnome'], live: ['crab', 'rat'], swap: 'heart', amp: 0.27, waves: 3, doze: 8, flat: 0, spont: 7, look: { skin: 0xb98058, sheet: 0x4f8a4a, hair: 'beard' } },
  { name: 'KEVIN', age: 23, who: HE, why: 'Four words: gas station sushi dare. Needs a new liver by Monday.', objs: ['gnome', 'fork', 'phone', 'ring', 'dice'], live: ['crab', 'rat'], swap: 'liver', amp: 0.24, waves: 4, doze: 8, flat: 20, spont: 7, look: { skin: 0xe8b48c, sheet: 0xd8862e, hair: 'mohawk' } },
];
const LOAD = [0.24, 0.44, 0.62, 0.78, 0.9, 1, 1.1]; // how much goes on at once for 1 to 7 players: every clock below runs by it
const SAY = {
  intro: ['Scrub in, everybody. Try not to breathe on {him}.', 'Who had the tequila? Never mind. Gloves on.', 'Last one of the night. Probably. Gloves on.'],
  cut: 'SCALPEL. Along the dotted line. The DOTTED line.',
  open: '{He} is open. Junk out. Do not touch anything that looks important.',
  wake: '{He} is AWAKE! Syringe, the IV in {his} arm!',
  flat: 'FLATLINE! Paddles on the heart. Everybody else, hands OFF.',
  beat: '{He} is back. Nobody tell {his} family.',
  close: 'Close {him} up. STAPLER, every mark.',
  saved: ['{He} will live. {He} will be weird about it, but {he} will live.', 'Saved! Send {him} the bill.', '{He} is fine. Mostly. Some of {him} is in the bucket.'],
  dead: ['Time of death: now. Tell the family {he} died doing what {he} loved. Lying down.', 'We lost {him}. Act natural.'],
  round: 'Drink up, then pass your tool along.',
  noheart: 'Where is {his} heart? WHERE IS {his} HEART? New one, from the cooler!',
  od: 'That was the WHOLE bottle. Paddles! PADDLES!',
};
const WAKE_LINES = ['WHERE ARE MY PANTS', 'IS THAT MY KIDNEY', 'WHY IS IT COLD', 'ARE YOU DRUNK?', 'I CAN SEE MY LUNCH', 'MOM?'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pick = a => a[(Math.random() * a.length) | 0];
const inLid = (x, z) => ((x - CX) / RX) ** 2 + (z / RZ) ** 2 < 1;
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph: (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cap: (r, l, k = 10) => new THREE.CapsuleGeometry(r, l, k > 10 ? 8 : 4, k), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s), tor: (r, t, s = 16) => new THREE.TorusGeometry(r, t, 6, s) };

// ---------- the things you can grab ----------
function organMesh(k, old) {
  const c = ORGANS[k].col, oc = old ? 0x6f7a3a : c;
  if (k === 'heart') return old
    ? Gp(P(G_.sph(0.13), 0x6a2a35, [-0.09, 0.1, -0.02], { s: [1, 0.9, 1] }), P(G_.cone(0.11, 0.2), 0x6a2a35, [-0.07, 0.0, 0.07], { r: [PI * 0.55, 0, 0.3] }), P(G_.sph(0.13), 0x7d3340, [0.11, 0.08, 0.04], { s: [1, 0.9, 1] }), P(G_.box(0.02, 0.2, 0.18), 0x222222, [0.02, 0.08, 0.02], { r: [0, 0, 0.3] }), P(G_.cyl(0.04, 0.04, 0.14), 0x8a8a9a, [0.0, 0.2, -0.08]))
    : Gp(P(G_.sph(0.14), c, [-0.08, 0.1, -0.03]), P(G_.sph(0.14), c, [0.08, 0.1, -0.03]), P(G_.cone(0.18, 0.24, 12), c, [0, 0.06, 0.14], { r: [PI * 0.5, 0, 0] }), P(G_.cyl(0.045, 0.045, 0.16), 0x5b7fd6, [-0.06, 0.22, -0.1]), P(G_.cyl(0.04, 0.04, 0.14), 0xd84a4a, [0.06, 0.22, -0.12]));
  if (k === 'liver') return Gp(P(G_.sph(0.24), oc, [0, 0.07, 0], { s: [1.35, 0.42, 0.85] }), P(G_.sph(0.16), oc, [0.2, 0.06, 0.08], { s: [1.1, 0.4, 0.8] }));
  if (k === 'stomach') return Gp(P(G_.cap(0.13, 0.2), c, [0, 0.1, 0], { r: [0, 0.5, PI / 2] }), P(G_.sph(0.12), c, [-0.18, 0.11, -0.08]));
  if (k === 'guts') return Gp(P(G_.tor(0.2, 0.065, 20), c, [0, 0.07, 0], { r: [PI / 2, 0, 0] }), P(G_.tor(0.12, 0.06, 16), 0xe8928e, [0.02, 0.14, 0.02], { r: [PI / 2, 0, 0] }), P(G_.sph(0.07), 0xe8928e, [0, 0.16, 0]));
  if (k === 'appendix') return Gp(P(G_.cap(0.045, 0.16), c, [0, 0.07, 0], { r: [PI / 2, 0, 0.4] }), P(G_.sph(0.06), c, [0.04, 0.07, 0.1]));
  return Gp(P(G_.sph(0.13), oc, [0, 0.08, 0], { s: [0.8, 0.6, 1.3] }), P(G_.sph(0.05), old ? 0x4f5a2a : 0xd8b070, [k === 'kidneyL' ? 0.07 : -0.07, 0.1, 0]));
}
function objMesh(k) {
  if (k === 'duck') return Gp(P(G_.sph(0.13), 0xffd21f, [0, 0.1, 0], { s: [1.25, 0.85, 1] }), P(G_.sph(0.08), 0xffd21f, [0.1, 0.22, 0]), P(G_.cone(0.04, 0.09, 8), 0xff7a1a, [0.2, 0.21, 0], { r: [0, 0, -PI / 2] }), P(G_.sph(0.016, 6, 5), 0x111111, [0.15, 0.25, 0.05]), P(G_.sph(0.016, 6, 5), 0x111111, [0.15, 0.25, -0.05]));
  if (k === 'keys') return Gp(P(G_.tor(0.07, 0.014), 0xc9ced4, [0, 0.03, 0], { r: [PI / 2, 0, 0] }), P(G_.box(0.05, 0.02, 0.2), 0xd4b24a, [0.05, 0.03, 0.12], { r: [0, 0.4, 0] }), P(G_.box(0.05, 0.02, 0.18), 0xc9ced4, [-0.08, 0.03, 0.1], { r: [0, -0.5, 0] }), P(G_.box(0.1, 0.05, 0.14), 0x111111, [0.02, 0.04, -0.12]));
  if (k === 'shot') return Gp(P(G_.cyl(0.07, 0.055, 0.14), 0xbfe3f2, [0, 0.07, 0]), P(G_.cyl(0.06, 0.06, 0.02), 0xd88a1a, [0, 0.12, 0]));
  if (k === 'remote') return Gp(P(G_.box(0.12, 0.05, 0.36), 0x1c1c22, [0, 0.03, 0]), P(G_.cyl(0.025, 0.025, 0.02), 0xe03a3a, [0, 0.065, -0.12]), P(G_.box(0.07, 0.01, 0.12), 0x555566, [0, 0.06, 0.05]));
  if (k === 'golf') return Gp(P(G_.sph(0.08), 0xf4f4f4, [0, 0.08, 0]));
  if (k === 'ring') return Gp(P(G_.tor(0.07, 0.02), 0xffc93c, [0, 0.03, 0], { r: [PI / 2, 0, 0] }), P(G_.cone(0.04, 0.06, 6), 0xd8f6ff, [0, 0.08, -0.07], { r: [PI, 0, 0] }));
  if (k === 'phone') return Gp(P(G_.box(0.16, 0.03, 0.3), 0x111114, [0, 0.02, 0]), P(G_.box(0.13, 0.01, 0.25), 0x3fa0ff, [0, 0.04, 0]));
  if (k === 'gnome') return Gp(P(G_.cone(0.09, 0.2, 10), 0xe03a3a, [0, 0.07, -0.13], { r: [-PI / 2, 0, 0] }), P(G_.sph(0.07), 0xf0c4a0, [0, 0.08, 0]), P(G_.cone(0.07, 0.12, 8), 0xf4f4f4, [0, 0.1, 0.07], { r: [PI / 2, 0, 0] }), P(G_.cap(0.09, 0.1), 0x2f6fd0, [0, 0.07, 0.13], { r: [PI / 2, 0, 0] }), P(G_.sph(0.025, 6, 5), 0xe8907a, [0, 0.16, 0]));
  if (k === 'fork') return Gp(P(G_.box(0.035, 0.02, 0.26), 0xd8dee4, [0, 0.03, 0.08]), P(G_.box(0.12, 0.02, 0.05), 0xd8dee4, [0, 0.03, -0.06]), ...[-0.045, 0, 0.045].map(x => P(G_.box(0.018, 0.02, 0.13), 0xd8dee4, [x, 0.03, -0.13])));
  if (k === 'crab') { const g = Gp(P(G_.sph(0.14), 0xff5a1f, [0, 0.1, 0], { s: [1.3, 0.55, 1] }), P(G_.sph(0.03, 8, 6), 0xffffff, [-0.05, 0.2, 0.1]), P(G_.sph(0.03, 8, 6), 0xffffff, [0.05, 0.2, 0.1]), P(G_.sph(0.015, 6, 5), 0x111111, [-0.05, 0.225, 0.115]), P(G_.sph(0.015, 6, 5), 0x111111, [0.05, 0.225, 0.115]));
    for (const q of [-1, 1]) { g.add(P(G_.sph(0.07), 0xff7a3a, [q * 0.2, 0.1, 0.16], { s: [0.8, 0.6, 1.3], r: [0, q * -0.4, 0] }), P(G_.cyl(0.02, 0.02, 0.14, 6), 0xff5a1f, [q * 0.17, 0.1, 0.06], { r: [PI / 2, 0, 0] })); for (let i = 0; i < 3; i++) g.add(P(G_.cyl(0.015, 0.008, 0.16, 5), 0xd8441a, [q * 0.21, 0.05, -0.08 + i * 0.05], { r: [0, 0, q * 1.1] })); } return g; }
  if (k === 'rat') return Gp(P(G_.sph(0.13), 0x7a7480, [0, 0.1, -0.02], { s: [0.8, 0.7, 1.35] }), P(G_.cone(0.075, 0.16, 10), 0x7a7480, [0, 0.1, 0.2], { r: [PI / 2, 0, 0] }), P(G_.sph(0.022, 6, 5), 0xff9ab0, [0, 0.1, 0.285]), ...[-1, 1].flatMap(q => [P(G_.sph(0.05, 10, 6), 0xff9ab0, [q * 0.075, 0.19, 0.09], { s: [1, 1, 0.4] }), P(G_.sph(0.017, 6, 5), 0x111111, [q * 0.045, 0.155, 0.19])]), P(G_.cyl(0.014, 0.006, 0.32, 5), 0xff9ab0, [0.03, 0.06, -0.32], { r: [PI / 2, 0, 0.25] }));
  return Gp(P(G_.box(0.1, 0.1, 0.1), 0xf4f4f4, [-0.06, 0.05, 0], { r: [0, 0.3, 0] }), P(G_.box(0.1, 0.1, 0.1), 0xe03a3a, [0.07, 0.05, 0.05], { r: [0.2, 0.8, 0] }));
}
// the strings that hold a stuck thing down until the scalpel has been there
const stringMesh = () => Gp(...[0.6, -0.7].map(r => P(G_.tor(0.17, 0.02, 14), 0xd95f74, [0, 0.03, 0], { r: [0, r, 0] })));
// a tool in a glove: the tip is at the group's origin, the handle goes up into the hand
function toolMesh(k) {
  const m = 0xd8dee4;
  if (k === 'scalpel') return Gp(P(G_.box(0.025, 0.16, 0.06), m, [0, 0.08, 0.01]), P(G_.cone(0.03, 0.06, 4), m, [0, 0.0, 0.0], { r: [PI, 0, 0], s: [0.6, 1, 1] }), P(G_.cyl(0.03, 0.03, 0.34, 8), 0x2a6fd8, [0, 0.33, 0]));
  if (k === 'tongs') return Gp(P(G_.box(0.03, 0.5, 0.02), m, [-0.05, 0.25, 0], { r: [0, 0, -0.18] }), P(G_.box(0.03, 0.5, 0.02), m, [0.05, 0.25, 0], { r: [0, 0, 0.18] }), P(G_.sph(0.035), m, [0, 0.5, 0]));
  if (k === 'sponge') return Gp(P(G_.box(0.3, 0.14, 0.22), 0xffd23a, [0, 0.07, 0]), P(G_.box(0.3, 0.04, 0.22), 0x3fb55a, [0, 0.16, 0]), P(G_.cyl(0.03, 0.03, 0.26, 8), 0x8c96a0, [0, 0.3, 0]));
  if (k === 'stapler') return Gp(P(G_.box(0.12, 0.08, 0.34), 0x5a636c, [0, 0.04, 0]), P(G_.box(0.13, 0.08, 0.36), 0xd83a3a, [0, 0.14, 0.01], { r: [0.12, 0, 0] }), P(G_.cyl(0.03, 0.03, 0.2, 8), 0x333333, [0, 0.28, 0]));
  if (k === 'paddles') return Gp(P(G_.cyl(0.16, 0.16, 0.04, 16), 0xb8c0c8, [0, 0.02, 0]), P(G_.cyl(0.11, 0.13, 0.12, 14), 0xff8a2b, [0, 0.1, 0]), P(G_.box(0.06, 0.24, 0.08), 0xff8a2b, [0, 0.27, 0]), P(G_.cyl(0.012, 0.012, 0.5, 5), 0x222222, [0.12, 0.35, -0.1], { r: [0.6, 0, -0.4] }));
  return Gp(P(G_.cyl(0.006, 0.006, 0.14, 5), 0xeeeeee, [0, 0.07, 0]), P(G_.cyl(0.04, 0.04, 0.26, 10), 0xbfefff, [0, 0.27, 0]), P(G_.cyl(0.035, 0.035, 0.2, 10), 0x5fe0ff, [0, 0.23, 0]), P(G_.box(0.14, 0.02, 0.04), 0xeeeeee, [0, 0.41, 0]), P(G_.cyl(0.012, 0.012, 0.16, 6), 0xeeeeee, [0, 0.48, 0]));
}
function gloveMesh(color) {
  const c = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25), cuff = new THREE.Color(color).multiplyScalar(0.55);
  const g = Gp(P(G_.sph(0.2, 16, 12), c, [0, 0.62, 0], { s: [1.05, 0.8, 0.62] }), P(G_.cyl(0.15, 0.17, 0.24, 14), c, [0, 0.86, -0.04], { r: [0.15, 0, 0] }), P(G_.cyl(0.18, 0.18, 0.09, 14), cuff, [0, 0.98, -0.06], { r: [0.15, 0, 0] }));
  for (let i = 0; i < 4; i++) g.add(P(G_.cap(0.045, 0.16), c, [-0.12 + i * 0.08, 0.46, 0.06], { r: [0.5, 0, (i - 1.5) * 0.08] }));
  g.add(P(G_.cap(0.05, 0.12), c, [0.2, 0.56, 0.06], { r: [0.3, 0, -0.9] }));
  return g;
}

export default {
  id: 'surgeon', title: 'DRUNK SURGEON', color: '#2EE6C8', phoneBg: '#062220', music: 'surgeon', musicVol: 0.36,
  tagline: 'One patient. Seven surgeons. Nobody is sober.',
  tags: ['Co-op', 'One patient each time', '3 patients'],
  story: 'You are the doctors tonight. Your hands shake. Good luck.',
  how: ['You each hold ONE tool. You get a new one with every patient.', 'An arrow in your color shows where your tool is needed.', 'Go slow. Cutting off the line is bad.', 'PADDLES knock out live things and restart the heart. Hands off when they ZAP!'],
  phone: 'Stick: move your hand\nBig button: hold to use your tool\nSWAP: get the tool that is needed',
  drinks: 'Mess up: drink 1 (3 at most). Lose a patient: everyone drinks 1. The best doctor hands out 2.',
  wins: 'Save most of the patients. You all win together.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), NCASE = clamp(ctx.opt('surcases', 3) | 0, 1, CASES.length), WOB = ctx.opt('surwob', 1), load = LOAD[clamp(n, 1, 7) - 1];
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14403c); scene.fog = new THREE.Fog(0x14403c, 14, 30);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 40), CAM = new THREE.Vector3(0.05, 8.35, 4.25), LOOK = new THREE.Vector3(0.05, 0.9, 0.3);
    const frame = (w, h) => { camera.aspect = w / h; camera.fov = w / h > 1.7 ? 40 : 2 * Math.atan(Math.tan(PI / 9) * 1.7778 / (w / h)) * 180 / PI; camera.setViewOffset(w, h, -0.105 * w, 0.015 * h, w, h); camera.updateProjectionMatrix(); }; frame(innerWidth, innerHeight);
    scene.add(new THREE.HemisphereLight(0xb8f0e4, 0x2a4a48, 1.0));
    const lamp = new THREE.SpotLight(0xfff2dc, 84, 16, 0.66, 0.75, 1.1); lamp.position.set(0.3, 7.2, 1.6); lamp.target.position.set(-0.1, 1, 0.2);
    lamp.castShadow = L.sh; lamp.shadow.mapSize.set(L.map, L.map); lamp.shadow.bias = -0.0006; scene.add(lamp, lamp.target);
    const alarmL = new THREE.PointLight(0xff2030, 0, 14, 1.2); alarmL.position.set(0, 4, -2.5); scene.add(alarmL);
    const own = [], keep = o => { own.push(o); return o; };

    // ----- the theatre: tiles, the table, the trolley, the bin, the cooler, a monitor cart, an IV pole -----
    {
      const g = new THREE.Group(), cart = new THREE.Group();
      g.add(P(G_.box(22, 0.1, 16), 0x3a8078, [0, -0.05, -1]), P(G_.box(22, 8, 0.2), 0x2a5d56, [0, 4, -4.2]));
      for (let i = 0; i < 17; i++) for (let j = 0; j < 11; j++) if ((i + j) % 2) g.add(P(new THREE.PlaneGeometry(1.1, 1.1), 0x2f6e67, [-8.8 + i * 1.1, 0.006, -4.2 + j * 1.1], { r: [-PI / 2, 0, 0] }));
      for (let i = 0; i < 5; i++) g.add(P(G_.box(0.5, 1.0, 0.03), 0x35746c, [-7 + i * 0.62, 3.2, -4.08]));
      g.add(P(G_.box(7.8, 0.14, 2.7), 0xb9c4cc, [0, 0.83, 0]), P(G_.box(7.6, 0.08, 2.5), 0x8fd8cc, [0, 0.93, 0]), P(G_.cyl(0.3, 0.45, 0.8, 12), 0x6b7882, [0, 0.4, 0]));
      cart.add(P(G_.box(7, 0.06, 0.8), 0xa3b2bb, [0, 0.98, 1.68]), P(G_.box(0.05, 0.98, 0.05), 0x8c96a0, [-3.4, 0.49, 1.95]), P(G_.box(0.05, 0.98, 0.05), 0x8c96a0, [3.4, 0.49, 1.95]));
      // the bin and the cooler on the trolley
      cart.add(P(G_.cyl(0.42, 0.34, 0.42, 16), 0xa7b0b8, [BIN.x, 1.22, BIN.z]), P(G_.cyl(0.38, 0.38, 0.02, 16), 0x2a2f33, [BIN.x, 1.455, BIN.z]), P(G_.tor(0.42, 0.035), 0x8c96a0, [BIN.x, 1.46, BIN.z], { r: [PI / 2, 0, 0] }));
      cart.add(P(G_.box(0.95, 0.4, 0.7), 0xe8eef2, [COOLER.x, 1.2, COOLER.z]), P(G_.box(0.96, 0.08, 0.71), 0xd83a3a, [COOLER.x, 1.03, COOLER.z]), P(G_.box(0.85, 0.02, 0.6), 0xcfeeff, [COOLER.x, 1.4, COOLER.z]), P(G_.box(0.95, 0.45, 0.06), 0xd83a3a, [COOLER.x, 1.6, COOLER.z - 0.4], { r: [-0.5, 0, 0] }));
      for (let i = 0; i < 6; i++) cart.add(P(G_.box(0.12, 0.08, 0.12), 0xe6f8ff, [COOLER.x - 0.3 + (i % 3) * 0.3, 1.43, COOLER.z - 0.18 + (i >> 1) * 0.06], { r: [0.2 * i, i, 0] }));
      // the monitor cart and the IV pole at the back
      g.add(P(G_.box(1.4, 1.7, 0.6), 0x3b4650, [-3.8, 0.85, -2.6]), P(G_.box(1.2, 0.8, 0.1), 0x0a1a10, [-3.8, 2.1, -2.35], { r: [-0.15, 0.3, 0] }));
      g.add(P(G_.cyl(0.025, 0.025, 3.2, 6), 0x8c96a0, [-3.75, 1.6, 1.0]), P(G_.box(0.3, 0.45, 0.08), 0xcfeeff, [-3.75, 3.0, 1.0]), P(G_.box(0.22, 0.2, 0.09), 0xf4d03a, [-3.75, 2.92, 1.0]), P(G_.cyl(0.3, 0.3, 0.04, 10), 0x8c96a0, [-3.75, 0.02, 1.0]));
      g.add(P(G_.cyl(0.012, 0.012, 3.0, 4), 0xcfeeff, [-2.4, 2.15, 1.0], { r: [0, 0, 1.08] }));
      // posters and a sad clock on the wall
      g.add(P(G_.box(1.4, 1.0, 0.05), 0xe8eef2, [2.6, 3.0, -4.08]), P(G_.box(1.1, 0.1, 0.06), 0xd83a3a, [2.6, 3.3, -4.05]), P(G_.box(0.9, 0.06, 0.06), 0x2a5d56, [2.6, 3.05, -4.05]), P(G_.box(0.9, 0.06, 0.06), 0x2a5d56, [2.6, 2.85, -4.05]));
      g.add(P(G_.cyl(0.42, 0.42, 0.06, 20), 0xf4f4f4, [-0.6, 3.4, -4.08], { r: [PI / 2, 0, 0] }), P(G_.box(0.04, 0.32, 0.02), 0x111111, [-0.6, 3.5, -4.03]), P(G_.box(0.24, 0.04, 0.02), 0x111111, [-0.52, 3.4, -4.03]));
      scene.add(bake(g, [], { shadows: false })); scene.add(bake(cart, [], { shadows: L.sh })); for (const m of [...g.children, ...cart.children]) m.receiveShadow = true;
    }
    // what the crew has drunk so far stands on the trolley: a few more after every patient
    const empties = [0, 1, 2, 3].map(r => {
      const g = new THREE.Group(), at = [[-1.5, 1.86], [-1.2, 1.74], [-0.85, 1.9], [-0.5, 1.8], [-0.1, 1.92], [0.25, 1.78], [0.6, 1.9], [0.95, 1.8], [1.3, 1.9], [1.6, 1.78]].filter((_, i) => i % 4 === r);
      at.forEach(([x, z], i) => { if ((i + r) % 2) g.add(P(G_.cyl(0.075, 0.075, 0.24, 12), 0xd8a01e, [x, 1.13, z]), P(G_.cyl(0.066, 0.075, 0.02, 12), 0xd8dee4, [x, 1.26, z])); else g.add(P(G_.cyl(0.07, 0.075, 0.24, 10), 0x2f7a34, [x, 1.13, z]), P(G_.cyl(0.026, 0.03, 0.16, 8), 0x2f7a34, [x, 1.32, z]), P(G_.cyl(0.078, 0.078, 0.1, 10), 0xf4e4c1, [x, 1.12, z])); });
      bake(g, [], { shadows: false }); g.visible = r === 0; scene.add(g); return g;
    });
    // a nurse at the back with a clipboard, and the anesthetist at the head end with a bottle
    const nurse = ctx.makeChar({ head: 9, arms: 4, legs: 0, color: 3 }, { shadows: false }); nurse.root.position.set(0.75, 0, -2.2); nurse.root.rotation.y = 0.1; scene.add(nurse.root);
    const gas = ctx.makeChar({ head: 6, arms: 0, legs: 4, color: 2 }, { shadows: false }); gas.root.position.set(-4.4, 0, 0.2); gas.root.rotation.y = PI / 2; scene.add(gas.root);
    const bottle = Gp(P(G_.cyl(0.06, 0.08, 0.3, 10), 0x3e8a2a, [0, -0.1, 0]), P(G_.cyl(0.025, 0.03, 0.12, 8), 0x3e8a2a, [0, 0.1, 0])); bake(bottle); gas.hold(bottle);

    // ----- the patient: body, head and arms that move when he wakes up, a sheet over the legs -----
    const pat = new THREE.Group(); scene.add(pat);
    const skinOf = c => c.look.skin, bodies = CASES.slice(0, NCASE).map(c => {
      const g = new THREE.Group(), headG = new THREE.Group(), lids = new THREE.Group(), armA = new THREE.Group(), armB = new THREE.Group(), skin = skinOf(c), sheet = c.look.sheet, fold = new THREE.Color(sheet).multiplyScalar(0.7), h = c.look.hair; pat.add(g);
      g.add(P(G_.cap(0.62, 2.2, 20), skin, [-0.2, 1.12, 0], { r: [0, 0, PI / 2], s: [0.5, 1, 1.25] }));
      g.add(P(G_.box(2.1, 0.42, 1.6), sheet, [2.4, 1.12, 0]), P(G_.sph(0.2), sheet, [3.4, 1.38, -0.32], { s: [0.8, 1.3, 1] }), P(G_.sph(0.2), sheet, [3.4, 1.38, 0.32], { s: [0.8, 1.3, 1] }), P(G_.box(0.34, 0.45, 1.64), fold, [1.38, 1.12, 0]));
      for (const q of [-1, 1]) g.add(P(G_.cap(0.24, 1.5), sheet, [2.4, 1.24, q * 0.34], { r: [0, 0, PI / 2], s: [1, 1, 1.25] })); // his legs show under the sheet
      g.add(P(G_.cyl(0.2, 0.22, 0.3, 12), skin, [-2.25, 1.15, 0], { r: [0, 0, PI / 2] }));
      headG.position.set(-2.4, 1.2, 0); g.add(headG);
      headG.add(P(G_.sph(0.5, 18, 14), skin, [-0.42, 0.12, 0], { s: [1, 0.85, 0.95] }), P(G_.sph(0.14), new THREE.Color(skin).multiplyScalar(0.86), [-0.2, 0.48, 0], { s: [1, 0.8, 0.8] }), ...[-1, 1].map(q => P(G_.sph(0.12), skin, [-0.36, 0.16, q * 0.48], { s: [1, 1, 0.5] })));
      if (h === 'curls') for (let i = 0; i < 11; i++) { const a = -1.35 + i * 0.27; headG.add(P(G_.sph(0.17, 10, 8), 0xe9e6f2, [-0.62 - Math.cos(a) * 0.28, 0.2 + (i % 2) * 0.1, Math.sin(a) * 0.47])); }
      else if (h === 'mohawk') for (let i = 0; i < 6; i++) headG.add(P(G_.cone(0.1, 0.34, 8), i % 2 ? 0x35e06a : 0x1fb552, [-0.62 - i * 0.075, 0.54 - i * i * 0.022, 0], { r: [0, 0, 0.35 + i * 0.22] }));
      else headG.add(P(G_.sph(0.52, 16, 10), h === 'beard' ? 0x3a2a20 : 0x3f8fd0, [-0.6, 0.22, 0], { s: [0.9, 0.75, 1] }));
      if (h === 'tache') headG.add(...[-1, 1].map(q => P(G_.cap(0.05, 0.16), 0xb5561e, [-0.07, 0.5, q * 0.13], { r: [PI / 2, 0, 0], s: [1, 1, 1] })));
      if (h === 'beard') for (let i = 0; i < 7; i++) headG.add(P(G_.sph(0.13, 10, 8), 0x3a2a20, [0.02 - Math.abs(i - 3) * 0.05, 0.22 + (i % 2) * 0.05, (i - 3) * 0.13]));
      if (h === 'curls') headG.add(...[-1, 1].map(q => P(G_.tor(0.15, 0.022, 18), 0xd8304a, [-0.33, 0.6, q * 0.17], { r: [PI / 2, 0, 0] })));
      headG.add(P(G_.cyl(0.17, 0.21, 0.12, 14), 0x7fd8b0, [-0.04, 0.42, 0]), P(G_.cyl(0.03, 0.03, 0.8, 6), 0x7fd8b0, [-0.5, 0.55, -0.55], { r: [0.8, 0, 0.3] }));
      for (const q of [-1, 1]) headG.add(P(G_.sph(0.12), 0xffffff, [-0.34, 0.5, q * 0.17]), P(G_.sph(0.06), 0x111111, [-0.3, 0.6, q * 0.17]));
      lids.position.set(-0.34, 0.5, 0); headG.add(lids);
      for (const q of [-1, 1]) lids.add(P(new THREE.SphereGeometry(0.13, 12, 6, 0, PI * 2, 0, PI / 2), new THREE.Color(skin).multiplyScalar(0.9), [0, 0, q * 0.17]));
      const thick = h === 'beard' ? 1.3 : h === 'curls' ? 0.85 : 1;
      for (const [a, q] of [[armA, 1], [armB, -1]]) {
        a.position.set(-1.65, 1.15, q * 0.98); g.add(a);
        a.add(P(G_.cap(0.16 * thick, 0.8), skin, [0.5, 0, 0], { r: [0, 0, PI / 2] }), P(G_.cap(0.14 * thick, 0.7), skin, [1.35, -0.04, 0], { r: [0, 0, PI / 2] }), P(G_.sph(0.15), skin, [1.85, -0.04, 0], { s: [1.2, 0.7, 1] }));
        for (let i = 0; i < 3; i++) a.add(P(G_.cap(0.045, 0.1), skin, [2.02, -0.04, (i - 1) * 0.09], { r: [0, 0, PI / 2] }));
      }
      if (h === 'beard') armA.add(P(G_.sph(0.07), 0xd8304a, [1.2, 0.13, -0.05], { s: [1, 0.3, 1] }), P(G_.sph(0.07), 0xd8304a, [1.2, 0.13, 0.05], { s: [1, 0.3, 1] }), P(G_.cone(0.09, 0.14, 8), 0xd8304a, [1.29, 0.12, 0], { r: [0, 0, -PI / 2], s: [1, 1, 1] }));
      if (h === 'mohawk') armA.add(P(G_.cyl(0.155, 0.155, 0.08, 14), 0xff4fa0, [1.66, -0.03, 0], { r: [0, 0, PI / 2] }), P(G_.cyl(0.155, 0.155, 0.06, 14), 0xffd23a, [1.55, -0.03, 0], { r: [0, 0, PI / 2] }));
      armA.add(P(G_.box(0.24, 0.04, 0.2), 0xffffff, [PORT.x + 1.65, 0.16 * thick, 0]), P(G_.cyl(0.055, 0.055, 0.1, 10), 0x5fe0ff, [PORT.x + 1.65, 0.16 * thick + 0.05, 0]));
      bake(g, [headG, lids, armA, armB], { shadows: L.sh }); g.visible = c === CASES[0]; return { g, headG, lids, armA, armB };
    });
    let bd = bodies[0];
    // the belly lid (two flaps that open along the line) and the open belly under it
    const flapGeo = s => { const g = new THREE.SphereGeometry(1, 30, 12, s > 0 ? 0 : PI, PI, 0, PI / 2); g.scale(RX, 0.32, RZ); return g; };
    const skinMat = keep(new THREE.MeshStandardMaterial({ color: skinOf(CASES[0]), roughness: 0.6, transparent: true }));
    const flaps = [1, -1].map(s => { const piv = new THREE.Group(); piv.position.set(CX, 1.3, s * RZ); const m = new THREE.Mesh(keep(flapGeo(s)), skinMat); m.position.z = -s * RZ; m.castShadow = L.sh; piv.add(m); pat.add(piv); return { piv, s }; });
    const cavity = new THREE.Group(); cavity.visible = false; pat.add(cavity);
    { const c = Gp(P(new THREE.CircleGeometry(1, 28), 0x5a0e14, [CX, 1.44, 0], { r: [-PI / 2, 0, 0], s: [RX * 0.97, RZ * 0.97, 1] }), P(G_.tor(1, 0.06, 32), 0xd8747a, [CX, 1.44, 0], { r: [PI / 2, 0, 0], s: [RX, RZ, 1] }), P(G_.sph(0.3, 10, 6), 0xb7c0c8, [CX - 1.3, 1.44, 0], { s: [0.5, 0.25, 2.1] })); bake(c, [], { shadows: false }); cavity.add(c); }
    const lidY = (x, z) => { const u = 1 - ((x - CX) / RX) ** 2 - (z / RZ) ** 2; return 1.3 + 0.32 * Math.sqrt(Math.max(0, u)); };
    const surfY = (x, z) => {
      if (inLid(x, z)) return cavity.visible ? FLOOR : lidY(x, z);
      if (Math.hypot(x - BIN.x, z - BIN.z) < 0.42) return 1.42;
      if (Math.abs(x - COOLER.x) < 0.48 && Math.abs(z - COOLER.z) < 0.35) return 1.42;
      if (x > -2.1 && x < 1.2 && Math.abs(z) < 0.78) return 1.36;
      if (x >= 1.2 && x < 3.6 && Math.abs(z) < 0.8) return 1.34;
      if (Math.abs(z) < 1.26) return 0.97;
      return 1.01;
    };

    // ----- instanced bits: the dotted line, staples, blood, bleeders, sparks, and the rings under each hand -----
    const mk = (geo, mat, max) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), max); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    const dashes = mk(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), SEGS * 2 + MARKS + 40);
    const blood = mk(new THREE.CircleGeometry(1, 18).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a0710, roughness: 0.18, metalness: 0.1 }), 48);
    const bleedM = mk(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff1a2a, emissive: 0x7a0008, roughness: 0.3 }), 16);
    const spark = mk(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), 120);
    const rings = mk(new THREE.RingGeometry(0.15, 0.2, 20).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), 8);
    const chargeRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.93, 1, 40).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, depthWrite: false }))); chargeRing.visible = false; scene.add(chargeRing);
    const arrows = mk(new THREE.ConeGeometry(0.15, 0.36, 4).rotateX(PI), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }), 8); // over the spot each hand is wanted at, in its player's colour
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3();
    const setI = (im, i, x, y, z, sx, sy, sz, col, ry = 0) => { Q.setFromAxisAngle(UP, ry); im.setMatrixAt(i, M4.compose(V.set(x, y, z), Q, S3.set(sx, sy, sz))); if (col != null) im.setColorAt(i, C.set(col)); };
    const sparks = []; // { x, y, z, vx, vy, vz, t, col, s }
    const burst = (x, y, z, col, k = 12, sp = 2.2, s = 0.04) => { for (let i = 0; i < k && sparks.length < 120; i++) { const a = Math.random() * PI * 2; sparks.push({ x, y, z, vx: Math.cos(a) * sp * Math.random(), vy: 1 + Math.random() * sp, vz: Math.sin(a) * sp * Math.random(), t: 0.5 + Math.random() * 0.4, col, s }); } };

    // ----- the surgeons: a glove, a tool, a name, a ring on the patient under the tip -----
    const F = players.map((seat, i) => {
      const root = new THREE.Group(), glove = bake(gloveMesh(ctx.color(seat)), [], { shadows: L.sh }); glove.scale.setScalar(0.72); glove.position.y = 0.06; root.add(glove); scene.add(root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.7 }); tag.position.y = 1.0; root.add(tag);
      const home = [-2.4 + i * 0.85, 0.9 + (i % 2) * 0.35];
      return { seat, i, root, glove, tag, tool: i < 6 ? TOOLS[i] : 'tongs', mesh: null, x: home[0], z: home[1], vx: 0, vz: 0, tx: home[0], tz: home[1], ox: 0, oz: 0, ph: [0, 1, 2, 3].map(() => Math.random() * 9), hicT: 3 + Math.random() * 5, dip: 0,
        held: null, charge: 0, jab: 0, over: 0, spent: false, fill: 1, wetT: 0, steady: 1, idle: 0, nap: false, touched: !!seat.bot, called: false, cleared: false, nickT: 0, cool: 0, stun: 0, was: false, jobs: 0, blunders: 0, sips: seat.sips || 0, msg: '', bt: 0, bx: 0, bz: 0 };
    });
    const RING = [...TOOLS, 'tongs'].slice(0, n); // the tools in play: after every patient each hand takes the next one along
    const sway = f => (0.05 + Math.min(0.2, f.sips * 0.025) + round * 0.045) * WOB;
    function setTool(f, k) {
      if (f.mesh) { f.root.remove(f.mesh); f.mesh.traverse(o => o.isMesh && o.geometry.dispose()); }
      if (f.held) drop(f); f.tool = k; f.mesh = bake(toolMesh(k), [], { shadows: L.sh }); f.mesh.scale.setScalar(0.85); f.root.add(f.mesh); f.charge = 0; f.jab = 0;
      const t = TOOL[k], btn = { label: t.act, sub: t.sub };
      ctx.screen(f.seat, { kind: 'stick', hint: 'Move your hand', buttons: n >= 6 ? [btn] : [btn, { label: 'SWAP', sub: 'for what is needed' }] }); f.msg = '';
    }
    let round = 0;
    for (const f of F) setTool(f, f.tool);
    const holders = k => F.filter(f => f.tool === k), helped = f => f.nap && !f.seat.bot;

    // ----- the HUD: a case card, the orders, the heart monitor, the chief's lines, pop-ups over the hands -----
    hud.insertAdjacentHTML('beforeend', `<div class="vign"></div><div class="flash"></div><div class="case"></div><div class="orders"></div>
      <div class="mon"><canvas width="300" height="110"></canvas><div class="bpm"><b>72</b><small>BPM</small></div><div class="vit"><i></i></div><div class="vl">VITALS</div><div class="slp"><i></i></div><div class="vl sl">ASLEEP</div></div>
      <div class="say"></div><div class="xray">X-RAY</div><div class="bubble"></div><div class="stamp"></div>${Array.from({ length: 10 }, () => '<div class="pop"></div>').join('')}`);
    const el = { case: hud.querySelector('.case'), orders: hud.querySelector('.orders'), cv: hud.querySelector('.mon canvas'), bpm: hud.querySelector('.bpm b'), vit: hud.querySelector('.vit i'), slp: hud.querySelector('.slp i'), mon: hud.querySelector('.mon'), say: hud.querySelector('.say'), bubble: hud.querySelector('.bubble'), xray: hud.querySelector('.xray'), stamp: hud.querySelector('.stamp'), flash: hud.querySelector('.flash'), vign: hud.querySelector('.vign'), pops: [...hud.querySelectorAll('.pop')] };
    const g2 = el.cv.getContext('2d'), trace = new Float32Array(150), hudWas = {}; let tracei = 0, beatPh = 0, traceAcc = 0;
    const say = t => { el.say.textContent = t.replace(/\{(\w+)\}/g, (m, k) => { const w = (cs || CASES[0]).who[k.toLowerCase()]; return k[0] === 'H' ? w[0].toUpperCase() + w.slice(1) : w; }); el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); };
    const pops = []; let popI = 0;
    const pop = (x, z, text, kind = '') => { const d = el.pops[popI++ % el.pops.length]; d.textContent = text; d.className = 'pop ' + kind; void d.offsetWidth; d.classList.add('on'); pops.push({ d, x, y: surfY(x, z) + 0.6, z, t: 1.6 }); };
    const flash = (col = '#fff') => { el.flash.style.background = col; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); };
    if (!ctx.test) for (const [nm, f] of [['sg-zap', 'kenney-scifi/forceField_000.ogg'], ['sg-squish', 'kenney-impact/impactSoft_medium_002.ogg'], ['sg-clank', 'kenney-impact/impactMetal_light_001.ogg'], ['sg-bin', 'kenney-impact/impactMetal_heavy_001.ogg'], ['sg-win', 'kenney-jingles/jingles_PIZZI09.ogg'], ['sg-lose', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);

    // ----- one patient -----
    let babies = 0, babyT = 0, phase = 'intro', pt = ctx.test ? 1 : 4.5, caseI = -1, cs = null, hp = 100, work = 0, cut = [], marks = [], items = [], bleeders = [], puddles = [], awake = 0, sleep = 1, flat = 0, phT = 0, oozeT = 0, px = 0, slide = 0, monT = 0, shocks = 0, saved = 0, lost = 0, spontT = 0, flatIn = 0, shake = 0, T = 0, openK = 0, done = false, bubbleT = 0, heartGone = false;
    const G = { scene, camera, done: false, results: [], headline: '', F, TOOLS, get phase() { return phase; }, get caseI() { return caseI; }, get hp() { return hp; }, set hp(v) { hp = v; }, get items() { return items; }, get bleeders() { return bleeders; }, get puddles() { return puddles; }, get awake() { return awake; }, get sleep() { return sleep; }, set sleep(v) { sleep = v; }, get flat() { return flat; }, get shocks() { return shocks; }, get saved() { return saved; }, get lost() { return lost; }, get cut() { return cut; }, get marks() { return marks; }, BIN, COOLER, PORT, CX };

    function startCase() {
      caseI++; cs = CASES[caseI]; hp = 100; work = 0; awake = 0; flat = 0; shocks = 0; sleep = 1; phT = 0; oozeT = 2; flatIn = cs.flat * 0.5 / load; spontT = cs.spont * 0.4 / load; heartGone = false; bodies.forEach((b, i) => { b.g.visible = i === caseI; }); bd = bodies[caseI]; if (!ctx.test && caseI) px = 9; slide = 0;
      cut = Array(SEGS).fill(false); marks = Array(MARKS).fill(false); bleeders = []; puddles = []; openK = 0; cavity.visible = false; bd.lids.scale.y = 1;
      for (const it of items) { if (it.mesh.parent) it.mesh.parent.remove(it.mesh); it.mesh.traverse(o => o.isMesh && o.geometry.dispose()); } items = [];
      for (const k of Object.keys(ORGANS)) { const o = ORGANS[k]; addItem({ k, kind: 'organ', name: o.name, x: CX + o.x, z: o.z, home: { x: CX + o.x, z: o.z }, attached: true, old: k === cs.swap, loose: false }); }
      if (cs.swap) addItem({ k: cs.swap, kind: 'organ', name: 'NEW ' + ORGANS[cs.swap].name, x: COOLER.x + 0.1, z: COOLER.z, isNew: true, slot: { x: CX + ORGANS[cs.swap].x, z: ORGANS[cs.swap].z }, attached: false });
      const slots = SLOTS.slice().sort(() => Math.random() - 0.5), no = Math.min(cs.objs.length, 2 + Math.ceil(n / 2)), stuck = n > 5 ? 4 : n > 4 ? 3 : n > 1 ? 2 : 1;
      cs.objs.slice(0, no).forEach((k, j) => addItem({ k, kind: 'obj', name: OBJ[k], x: CX + slots[j][0], z: slots[j][1], attached: false, stuck: j < stuck }));
      cs.live.slice(0, n > 2 ? 2 : 1).forEach((k, j) => addLive(k, slots[SLOTS.length - 1 - j])); babies = n > 5 ? 2 : n > 3 ? 1 : 0; babyT = 5;
      phase = 'intro'; pt = ctx.test ? 1 : 4.4;
      el.case.innerHTML = `<b>PATIENT ${caseI + 1}<i> of ${NCASE}</i></b><h2>${esc(cs.name)}, ${cs.age}</h2><p>${esc(cs.why)}</p>`; el.case.classList.remove('on', 'mini'); void el.case.offsetWidth; el.case.classList.add('on');
      el.stamp.className = 'stamp'; say(SAY.intro[caseI % SAY.intro.length]); ctx.sfx('ding', 0.6); // (no banner: the X-ray is what there is to look at)
    }
    const addLive = (k, p) => addItem({ k, kind: 'live', name: LIVE[k].name, x: CX + p[0], z: p[1], attached: false, dazed: 0, tx: CX + p[0], tz: p[1], idleT: 1, nipT: 6 / load + Math.random() * 3, dir: 0 });
    function addItem(o) {
      const mesh = bake(o.kind === 'organ' ? organMesh(o.k, o.old) : objMesh(o.k), [], { shadows: L.sh }); if (o.stuck) { o.net = bake(stringMesh(), [], { shadows: false }); mesh.add(o.net); }
      if (o.kind === 'organ') mesh.scale.setScalar(o.k === 'appendix' ? 1.3 : 1.45); else mesh.scale.setScalar(o.kind === 'live' ? 1.45 : 1.3); o.sc = mesh.scale.x;
      o.mesh = mesh; o.y = 0; o.state = 'in'; o.by = null; o.wig = Math.random() * 9; o.cutT = 0; o.drop = 0;
      if (!o.isNew) cavity.add(mesh); else scene.add(mesh);
      if (o.kind === 'obj') o.mesh.rotation.y = Math.random() * PI * 2;
      items.push(o); return o;
    }
    // the dotted line: straight on the first patient, a wave on the second, a zigzag on the third
    const segX = s => LINE0 + (s + 0.5) * (LINE1 - LINE0) / SEGS, markX = j => LINE0 + 0.15 + j * (LINE1 - LINE0 - 0.3) / (MARKS - 1);
    const lineZ = x => cs && cs.amp ? cs.amp * Math.sin((x - LINE0) / (LINE1 - LINE0) * PI * cs.waves) : 0;
    const slope = x => cs && cs.amp ? cs.amp * Math.cos((x - LINE0) / (LINE1 - LINE0) * PI * cs.waves) * PI * cs.waves / (LINE1 - LINE0) : 0;
    const junk = it => it.kind !== 'organ' || it.old || (!!cs.cut && it.k === cs.cut && it.kind === 'organ');
    const near = (x, z, a, r) => Math.hypot(x - a.x, z - a.z) < r;
    const tipOf = f => ({ x: f.x + f.ox, z: f.z + f.oz });
    const earn = (f, k) => { if (!helped(f)) f.jobs += k; };
    const wetAt = (x, z) => puddles.find(p => p.r > 0.1 && Math.hypot(p.x - x, p.z - z) < p.r * 0.85); // under blood: nothing here can be seen, or held
    const blunder = (f, x, z, text, dmg = 0) => { if (!helped(f)) f.blunders++; hp -= dmg; pop(x, z, text, 'bad'); ctx.vibrate(f.seat, 250); shake = Math.max(shake, 0.25); if (dmg) addBleed(x, z, 0.5); };
    const good = (f, x, z, text) => { earn(f, 1); pop(x, z, text, 'good'); ctx.vibrate(f.seat, 40); };
    const addBleed = (x, z, size = 1) => { if (bleeders.length < 16) bleeders.push({ x, z, t: 0, size }); addPuddle(x, z, 0.12 * size); ctx.sfx('sg-squish', 0.6, 0.9 + Math.random() * 0.3); burst(x, surfY(x, z) + 0.05, z, 0xc8101c, 10, 1.6, 0.035); };
    const addPuddle = (x, z, r) => {
      for (const p of puddles) if (Math.hypot(p.x - x, p.z - z) < p.r * 0.7) { p.r = Math.min(0.42, p.r + r * 0.6); return; }
      if (puddles.length < 48) puddles.push({ x: x + (Math.random() - 0.5) * 0.05, z: z + (Math.random() - 0.5) * 0.05, r });
    };
    // ----- what each tool does with the tip where it is -----
    function grab(f, tip) {
      let best = null, bd = 0.42;
      for (const it of items) { if (it.state !== 'in' || it.by) continue; if (it.kind === 'organ' && it.attached && !it.isNew) continue; const d = Math.hypot(it.x - tip.x, it.z - tip.z); if (d < bd) { bd = d; best = it; } }
      if (best && best.kind === 'live' && best.dazed <= 0) { bite(best, f); return; }
      if (best && best.stuck) { if (f.cool <= 0) { f.cool = 1; pop(best.x, best.z, 'STUCK: SCALPEL FIRST', 'warn'); } return; }
      if (best && !best.slid && cavity.visible && wetAt(best.x, best.z) && inLid(best.x, best.z)) { // once: it shoots out from under the tongs
        best.slid = true; const a = Math.random() * PI * 2; for (let k = 0; k < 8; k++) { const x = best.x + Math.cos(a + k * 0.8) * 0.5, z = best.z + Math.sin(a + k * 0.8) * 0.3; if (((x - CX) / RX) ** 2 + (z / RZ) ** 2 < 0.7 && !wetAt(x, z)) { best.x = x; best.z = z; break; } }
        pop(best.x, best.z, 'SLIPPERY!', 'warn'); ctx.sfx('sg-squish', 0.6, 1.4); return;
      }
      if (!best && cavity.visible) for (const it of items) { if (it.state !== 'in' || it.by || it.kind !== 'organ' || !it.attached) continue; if (Math.hypot(it.x - tip.x, it.z - tip.z) < 0.2) { if (junk(it)) { if (f.cool <= 0) { f.cool = 1; pop(it.x, it.z, 'CUT IT LOOSE FIRST', 'warn'); } return; } best = it; it.attached = false; blunder(f, it.x, it.z, `THAT WAS THE ${it.name}`, 8); break; } }
      if (!best) return;
      best.by = f; f.held = best; ctx.sfx('sg-clank', 0.5, 1.3); if (best.old && best.k === 'heart' && !heartGone) { heartGone = true; flat = 1; shocks = 0; say(SAY.noheart); alarm(); }
    }
    // something alive and wide awake: it gets whoever reaches for it
    function bite(it, f) { f.stun = 0.9; f.why = `${it.name}!`; pop(it.x, it.z, `${LIVE[it.k].bite} ${f.seat.name}`, 'bad'); ctx.vibrate(f.seat, 300); ctx.sfx('sg-clank', 0.7, 1.6); burst(it.x, FLOOR + 0.3, it.z, 0xffd23a, 8, 1.6, 0.03); it.idleT = 0; }
    function drop(f) {
      const it = f.held; if (!it) return; f.held = null; it.by = null; const tip = tipOf(f);
      if (near(tip.x, tip.z, BIN, BIN.r) && junk(it)) { it.state = 'binned'; it.drop = 0.5; good(f, BIN.x, BIN.z, 'OUT'); ctx.sfx('sg-bin', 0.7); ctx.tone({ type: 'triangle', f0: 660, f1: 990, dur: 0.15, vol: 0.06 }); return; }
      if (it.isNew && near(tip.x, tip.z, it.slot, 0.4)) {
        const old = items.find(o => o.old && o.k === it.k && o.state === 'in' && near(o.x, o.z, it.slot, 0.3));
        if (!old) { it.state = 'installed'; it.x = it.slot.x; it.z = it.slot.z; it.attached = true; if (it.mesh.parent !== cavity) { scene.remove(it.mesh); cavity.add(it.mesh); } good(f, it.x, it.z, `NEW ${ORGANS[it.k].name}: IN`); ctx.tone({ type: 'triangle', f0: 520, f1: 1040, dur: 0.2, vol: 0.06 }); if (it.k === 'heart') say('New heart is in. Now it needs a ZAP. Paddles!'); return; }
        pop(tip.x, tip.z, 'THERE IS ONE IN THERE ALREADY', 'warn');
      }
      if (it.kind === 'organ' && !junk(it) && !it.isNew && near(tip.x, tip.z, it.home, 0.4)) { it.x = it.home.x; it.z = it.home.z; it.attached = true; pop(it.x, it.z, `${it.name}: BACK IN`, 'good'); return; }
      it.x = clamp(tip.x, BOUND.x0, BOUND.x1); it.z = clamp(tip.z, BOUND.z0, BOUND.z1);
    }
    function zap(f, tip) {
      flash('#dff6ff'); ctx.sfx('sg-zap', 0.8); ctx.tone({ type: 'sawtooth', f0: 90, f1: 40, dur: 0.3, vol: 0.12 }); burst(tip.x, surfY(tip.x, tip.z) + 0.1, tip.z, 0x9fe8ff, 24, 3, 0.03); shake = 0.5;
      for (const o of F) if (o !== f && !o.stun && Math.hypot(o.x + o.ox - tip.x, o.z + o.oz - tip.z) < 0.95) { o.stun = 1.4; o.why = 'ZAPPED!'; if (o.held) drop(o); blunder(f, o.x, o.z, `ZAPPED ${o.seat.name}`); ctx.vibrate(o.seat, 500); }
      let hitLive = false; for (const it of items) if (it.kind === 'live' && it.state === 'in' && near(tip.x, tip.z, it, 0.55)) { hitLive = true; if (it.dazed <= 0) good(f, it.x, it.z, 'OUT COLD'); it.dazed = 7 + (7 - n) * 0.8; }
      const heart = items.find(it => it.k === 'heart' && it.state !== 'binned' && !it.old && (it.state === 'installed' || !it.isNew));
      const onBody = Math.abs(tip.z) < 0.85 && tip.x > -3.1 && tip.x < 3.6; if (!onBody) return;
      pat.position.y = 0.12;
      if (flat && heart && heart.attached && near(tip.x, tip.z, heart, 0.5)) { shocks++; pop(tip.x, tip.z, shocks >= 2 ? 'IT IS BEATING!' : 'CLEAR! AGAIN!', shocks >= 2 ? 'good' : 'warn'); if (shocks >= 2) { flat = 0; earn(f, 2); say(SAY.beat); alarmL.intensity = 0; } }
      else if (flat && !heart) pop(tip.x, tip.z, 'NO HEART TO ZAP', 'warn');
      else if (!flat && !hitLive) blunder(f, tip.x, tip.z, 'NOTHING WRONG THERE', 5);
    }
    function alarm() { flash('#ff2030'); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.5, vol: 0.06 }); }
    function wakeUp() { awake = 1; sleep = 0; say(SAY.wake); shake = 0.4; bubbleT = 0; ctx.tone({ type: 'sawtooth', f0: 180, f1: 120, dur: 0.6, vol: 0.06 }); }
    function flatline() { if (flat) return; flat = 1; shocks = 0; say(SAY.flat); alarm(); }

    // ----- what is left to do: one line for each tool, the urgent ones first, for the TV and for each phone -----
    const loose = x => x.kind === 'organ' && !junk(x) && !x.isNew && x.state === 'in' && !x.attached && !x.by && !near(x.x, x.z, x.home, 0.05);
    const cutLoose = x => x.state === 'in' && (x.stuck || (x.kind === 'organ' && x.attached && junk(x))); // the scalpel's work once the belly is open
    const oldIn = x => items.some(y => y.old && y.k === x.k && y.state === 'in'); // the bad one still sits where the new one goes
    const ripe = x => x.state === 'in' && !x.by && !x.stuck && (x.kind === 'live' ? x.dazed > 0 : x.kind === 'obj' || (x.isNew ? !oldIn(x) : !x.attached)); // the tongs can take it now
    const newHeartIn = () => items.some(x => x.isNew && x.state === 'installed' && x.k === 'heart');
    function orders() {
      const o = [], it = items, W = cs.who, add = (k, t, hot = 0) => o.push({ k, t, hot });
      if (phase !== 'cut' && phase !== 'work' && phase !== 'close') return o;
      if (awake) add('syringe', `${W.he.toUpperCase()} IS AWAKE! Hold JAB on the IV`, 1);
      if (flat && heartGone && !newHeartIn()) add('tongs', 'NO HEART! Put the new one in', 1); else if (flat) add('paddles', `HEART STOPPED! Zap it <em>${shocks}/2</em>`, 1);
      if (phase === 'work') {
        const l = it.find(loose); if (l) add('tongs', `PUT THE ${l.name} BACK!`, 1);
        const z = it.find(x => x.kind === 'live' && x.state === 'in' && x.dazed > 0 && !x.by); if (z) add('tongs', `The ${z.name} is knocked out. Bin it!`, 1);
      }
      if (!awake && sleep < 0.3) add('syringe', 'WAKING UP! Hold JAB on the IV', 1);
      if (bleeders.length) add('stapler', `Staple the bleeding spots <em>${bleeders.length}</em>`, +(bleeders.length > 2));
      if (phase === 'cut') add('scalpel', `Cut along the dotted line <em>${cut.filter(Boolean).length}/${SEGS}</em>`);
      if (phase === 'work') {
        const c = it.filter(cutLoose); if (c.length) add('scalpel', `Cut loose: ${c.slice(0, 2).map(x => (x.old ? 'OLD ' : '') + x.name).join(', ')}${c.length > 2 ? ` <em>+${c.length - 2}</em>` : ''}`);
        const nw = it.find(x => x.isNew && x.state === 'in' && !x.by && !oldIn(x)); if (nw) add('tongs', `Put the ${nw.name} in <small>from the cooler</small>`);
        const g = it.filter(x => junk(x) && x.kind !== 'live' && ripe(x)); if (g.length) add('tongs', `Put in the bin: ${g.slice(0, 2).map(x => (x.old ? 'OLD ' : '') + x.name).join(', ')}${g.length > 2 ? ` <em>+${g.length - 2}</em>` : ''}`);
        const v = it.filter(x => x.kind === 'live' && x.state === 'in' && x.dazed <= 0); if (v.length) add('paddles', `Zap the ${v.map(x => x.name).join(' and the ')}`);
      }
      if (phase === 'close') add('stapler', `Staple ${W.him} shut <em>${marks.filter(Boolean).length}/${MARKS}</em>`);
      const wet = puddles.reduce((a, p) => a + p.r, 0); if (wet > 0.12) add('sponge', 'Mop up the blood', +(wet > 1.6));
      if (!awake && sleep >= 0.3 && sleep < 0.7) add('syringe', `Hold JAB on the IV: more sleep`);
      const seen = {}; return o.filter(x => !seen[x.k] && (seen[x.k] = 1)).sort((a, b) => b.hot - a.hot);
    }
    // everyone holds a different tool, and another one with every patient: before the first cut each phone says what its own is for
    function toolBrief() { ctx.brief({ title: caseI ? 'NEW PATIENT, NEW TOOLS' : 'EVERYONE HAS ONE TOOL', text: 'The list on the left says what to do. Follow your arrow.', each: s => { const t = TOOL[F.find(f => f.seat === s).tool]; return { title: `YOU HAVE THE ${t.name}`, body: `${t.job}\n\nStick: move your hand\n${t.act}: ${t.how}${n < 6 ? '\nSWAP: get the tool that is needed' : ''}` }; } }); }
    const TIPS = { scalpel: 'hold CUT on the dotted line', tongs: 'hold GRAB, let go over the bin', sponge: 'hold MOP over the blood', stapler: 'tap STAPLE on each spot', paddles: 'hold ZAP, then let go', syringe: 'hold JAB until it is full' };
    let ordersHtml = '', lastOrders = [], rows = 0;
    const wanted = f => lastOrders.find(x => x.k !== f.tool && !holders(x.k).length); // the tool SWAP would bring
    function paintOrders() {
      const o = orders(); lastOrders = o;
      el.xray.classList.toggle('on', phase === 'intro'); el.case.classList.toggle('mini', phase === 'cut' || phase === 'work' || phase === 'close');
      const h = o.map(x => { const hs = holders(x.k); return `<div class="row${x.hot ? ' hot' : ''}"><span class="tl" style="--tc:${TOOL[x.k].col}">${TOOL[x.k].name}</span><span class="tx">${x.t}</span><span class="who">${hs.length ? hs.map(f => `<i style="color:${ctx.color(f.seat)}">${esc(f.seat.name)}</i>`).join(' ') : '<i class="none">NOBODY: SWAP!</i>'}</span></div>`; }).join('');
      if (h !== ordersHtml) { ordersHtml = h; el.orders.innerHTML = h ? `<h3>ORDERS</h3>${h}` : ''; }
      for (const f of F) {
        const mine = o.find(x => x.k === f.tool), t = TOOL[f.tool].name; f.order = !!mine;
        if (mine && mine.hot && !f.called && !f.seat.bot) ctx.vibrate(f.seat, 90); f.called = !!(mine && mine.hot); // an urgent order for this tool: the phone buzzes once
        const w = !mine && n < 6 && wanted(f), m = f.stun > 0 ? `${f.why} Wait…` : f.nap ? 'Move your stick to take your hand back' : mine ? `${t}: ${mine.t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')}` : w ? `SWAP for the ${TOOL[w.k].name}!` : `${t}: ${TIPS[f.tool]}`;
        if (m !== f.msg) { f.msg = m; ctx.status(f.seat, { msg: m }); }
      }
    }

    // ----- where a hand is wanted right now: the arrow over the table shows it to its player, and a bot (or the nurse) goes there -----
    const nearest = (list, t) => { let b = null, bd = 1e9; for (const p of list) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < bd) { bd = d; b = p; } } return b; };
    function aim(f, tip) {
      const k = f.tool, A = f.aim || (f.aim = { x: 0, z: 0, tol: 0.12, it: null }); A.it = null; A.tol = 0.12;
      const at = (p, tol) => { if (!p) return null; A.x = p.x; A.z = p.z; A.tol = tol; A.it = p; return A; };
      if (k === 'scalpel') {
        if (phase === 'cut') { const s = cut.indexOf(false); if (s < 0) return null; A.x = segX(s); A.z = lineZ(A.x); A.tol = 0.1; return A; }
        return phase === 'work' ? at(nearest(items.filter(cutLoose), tip), 0.2) : null;
      }
      if (k === 'tongs') {
        if (f.held) { const it = f.held; return at(it.isNew ? it.slot : it.kind === 'organ' && !junk(it) ? it.home : BIN, 0.22); }
        if (phase !== 'work') return null;
        const free = items.filter(x => ripe(x) && !F.some(o => o !== f && o.tool === 'tongs' && o.seat.bot && o.aim && o.aim.it === x)), hot = free.filter(x => x.kind === 'live' || loose(x) || (x.isNew && x.k === 'heart'));
        return at(nearest(hot.length ? hot : free, tip), 0.16);
      }
      if (k === 'sponge') { let b = null, bs = -1e9; for (const p of puddles) { const v = p.r * 4 - Math.hypot(p.x - tip.x, p.z - tip.z) * 0.8 + ((phase === 'cut' || phase === 'close') && Math.abs(p.z - lineZ(p.x)) < p.r ? 2 : 0); if (p.r > 0.05 && v > bs) { bs = v; b = p; } } return b && at(b, b.r + 0.08); }
      if (k === 'stapler') {
        if (bleeders.length) return at(nearest(bleeders, tip), 0.12);
        if (phase !== 'close') return null; let m = -1, md = 1e9; for (let j = 0; j < MARKS; j++) if (!marks[j]) { const d = Math.hypot(markX(j) - tip.x, lineZ(markX(j)) - tip.z); if (d < md) { md = d; m = j; } }
        if (m < 0) return null; A.x = markX(m); A.z = lineZ(A.x); A.tol = 0.1; return A;
      }
      if (k === 'paddles') {
        if (flat) return at(items.find(x => x.k === 'heart' && !x.old && x.attached && x.state !== 'binned'), 0.3);
        return phase === 'work' ? at(nearest(items.filter(x => x.kind === 'live' && x.state === 'in' && x.dazed <= 0), tip), 0.3) : null;
      }
      return awake || sleep < 0.7 || (f.was && sleep < 0.93) ? at(PORT, 0.2) : null;
    }
    // ----- bots: drunk but keen. The nurse moves a sleeping friend's hand the same way, only slower -----
    const REST = { scalpel: [-2.2, -1.1], tongs: [2.5, 0.9], sponge: [1.7, 1.2], stapler: [0.9, 1.35], paddles: [-1.5, -1.15], syringe: [PORT.x - 0.5, 1.4] };
    function botIn(f, tip, dt) {
      const k = f.tool, a = aim(f, tip); let tx = REST[k][0] - (f.i === 6 ? 0.8 : 0), tz = REST[k][1], hold = false;
      if (a) {
        const d = Math.hypot(tip.x - a.x, tip.z - a.z), on = d < a.tol; tx = a.x; tz = a.z; hold = on;
        if (k === 'tongs' && f.held) hold = !on; else if (k === 'tongs' && on && f.was) hold = false; // (a grab that missed: let go, try again)
        else if (k === 'stapler' && on) hold = !f.was;
        else if (k === 'paddles') { const crowd = F.some(o => o !== f && !o.stun && Math.hypot(o.x + o.ox - tip.x, o.z + o.oz - tip.z) < 0.95); f.wait = crowd && f.charge > 0.8 ? (f.wait || 0) + dt : 0; hold = d < 0.7 && (f.charge < 0.9 || d > 0.42 || (crowd && f.wait < 1.2)); }
        else if (k === 'syringe') hold = on && !f.spent;
      }
      // swap if this tool has nothing to do and a needed tool is lying free
      if (n < 6 && (f.swapT = (f.swapT || 0) - dt) <= 0 && !f.held && !f.charge && !lastOrders.some(x => x.k === k) && wanted(f)) { f.swapT = 1.5; return { x: 0, y: 0, down: false, swap: true }; }
      // a bot is a little slow on the uptake: it stops to think now and then
      if ((f.bthink = (f.bthink || 2) - dt) <= 0) { f.bthink = 2 + Math.random() * 3; f.bnap = 0.3 + Math.random() * 0.7; }
      if ((f.bnap = (f.bnap || 0) - dt) > 0 && !f.held && !f.charge) return { x: 0, y: 0, down: false, swap: false };
      const dx = tx - tip.x, dz = tz - tip.z, d = Math.hypot(dx, dz), g = Math.min(f.nap ? 0.5 : 0.8, d * 2) / Math.max(d, 1e-3);
      return { x: dx * g, y: -dz * g, down: hold, swap: false };
    }
    // SWAP brings the free tool that is needed most; with nothing needed, the next free one along
    function swapTool(f) {
      const w = wanted(f), i = TOOLS.indexOf(f.tool); let k = w && w.k; for (let s = 1; !k && s < TOOLS.length; s++) { const q = TOOLS[(i + s) % TOOLS.length]; if (!holders(q).length) k = q; }
      if (!k) { pop(f.x, f.z, 'NO FREE TOOLS', 'warn'); return false; }
      setTool(f, k); pop(f.x, f.z, TOOL[k].name, 'tool'); ctx.sfx('click', 0.6); paintOrders(); return true;
    }

    for (const f of F) ctx.status(f.seat, { msg: 'Get ready' });
    startCase();

    // ----- the clock -----
    const v3 = new THREE.Vector3();
    const HURT = [0.45, 0.75, 1.1, 1.25, 1.4, 1.5, 1.5][clamp(n, 1, 7) - 1]; // how fast vitals run out: a small crew gets longer
    // between two patients: one more round, everyone's tool moves on to the next hand, and the table is cleared
    function nextRound() {
      phase = 'round'; phT = 0; el.stamp.className = 'stamp'; pt = ctx.test ? 0.6 : 2.6; round++; slide = 1; say(SAY.round); ctx.banner('ANOTHER ROUND', n > 1 ? 'everyone gets a new tool' : 'for the nerves', 2.2);
      empties.forEach((g, i) => { g.visible = i <= round; });
      for (const f of F) { const k = RING[(f.i + round) % RING.length]; if (k !== f.tool) { setTool(f, k); ctx.vibrate(f.seat, 90); } pop(f.x, f.z, n > 1 ? TOOL[k].name : 'GLUG', 'tool'); }
      paintOrders();
    }
    // the live things in his belly: they scuttle about, and now and then they take it out on an organ
    function stepLive(it, dt) {
      if (it.by) return; if (it.dazed > 0) { it.dazed -= dt; if (Math.random() < dt * 3) burst(it.x, FLOOR + 0.35, it.z, 0xffe08a, 1, 0.7, 0.025); return; }
      if (ctx.test) return;
      if ((it.idleT -= dt) <= 0) { it.idleT = 0.7 + Math.random() * 1.1; const a = Math.random() * PI * 2, r = Math.sqrt(Math.random()) * 0.74; it.tx = CX + Math.cos(a) * r * RX; it.tz = Math.sin(a) * r * RZ; }
      const dx = it.tx - it.x, dz = it.tz - it.z, d = Math.hypot(dx, dz), v = Math.min(1.15 * dt, d); if (d > 0.02) { it.x += dx / d * v; it.z += dz / d * v; it.dir = Math.atan2(dx, dz) + (it.k === 'crab' ? PI / 2 : 0); } it.run = d > 0.04;
      if (phase === 'work' && (it.nipT -= dt) <= 0) { it.nipT = (6 + Math.random() * 4) / load; if (bleeders.length < 4) { const o = nearest(items.filter(x => x.kind === 'organ' && x.attached && x.state !== 'binned'), it); if (o) { addBleed(o.x + (Math.random() - 0.5) * 0.2, o.z + (Math.random() - 0.5) * 0.16); pop(o.x, o.z, `${it.name} ${LIVE[it.k].bite} THE ${ORGANS[o.k].name}`, 'warn'); } } }
    }
    G.update = dt => {
      T += dt; const busy = phase === 'cut' || phase === 'work' || phase === 'close'; phT += dt;
      const go = p => { phase = p; phT = 0; };
      // phases
      if (phase === 'intro') { if ((pt -= dt) <= 0) { go('cut'); say(SAY.cut); ctx.sfx('ding'); paintOrders(); if (!caseI || n > 1) toolBrief(); } }
      else if (phase === 'cut') { if (cut.every(Boolean)) { go('work'); work = 0; say(SAY.open); ctx.sfx('sg-squish', 1, 0.7); cavity.visible = true; for (const p of puddles) p.r *= 0.6; } }
      else if (phase === 'work') {
        work += dt;
        // the heart gives up, something springs a leak: on their own clocks (never in a test, which calls them itself)
        if (cs.flat && !ctx.test && !flat && (flatIn -= dt) <= 0) { flatIn = cs.flat * (0.8 + Math.random() * 0.4) / load; flatline(); }
        if (cs.spont && !ctx.test && (spontT -= dt) <= 0) { spontT = cs.spont * (0.7 + Math.random() * 0.6) / load; const o = pick(items.filter(x => x.kind === 'organ' && x.attached && x.state !== 'binned')); if (o && bleeders.length < 5) { addBleed(o.x + (Math.random() - 0.5) * 0.3, o.z + (Math.random() - 0.5) * 0.2); pop(o.x, o.z, 'A LEAK!', 'warn'); } }
        // a full crew finds out that the live thing was not alone (its mesh and shaders are the same as the first one's)
        if (babies && !ctx.test && (babyT -= dt) <= 0 && !items.some(x => x.kind === 'live' && x.state === 'in')) { babies--; babyT = 3; const k = cs.live[babies % cs.live.length], p = pick(SLOTS); addLive(k, p); pop(CX + p[0], p[1], `ANOTHER ${LIVE[k].name}!`, 'bad'); ctx.sfx('sg-squish', 0.7, 0.6); }
        const left = babies > 0 || items.some(x => x.state === 'in' && (junk(x) || (x.kind === 'organ' && !x.isNew && !x.attached))) || items.some(x => x.isNew && x.state !== 'installed');
        if (!left && !awake && !flat && !bleeders.length && !F.some(f => f.held)) { go('close'); say(SAY.close); ctx.sfx('ding'); for (const p of puddles) p.r = 0; puddles = []; }
      } else if (phase === 'close') { openK = Math.max(0, openK - dt * 1.6); if (openK === 0) cavity.visible = false; if (marks.every(Boolean)) endCase(true); }
      else if (phase === 'saved' || phase === 'dead') { if ((pt -= dt) <= 0) { if (caseI + 1 < NCASE) nextRound(); else end(); } }
      else if (phase === 'round') { if ((pt -= dt) <= 0) startCase(); }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      if (phase === 'work') openK = Math.min(1, openK + dt * 1.4);
      // blood wells up by itself: over the line while he is cut and closed, all over the belly while he is open
      if (busy && !ctx.test && (oozeT -= dt) <= 0) {
        oozeT = (phase === 'work' ? 1.7 : 2.1) * (0.7 + Math.random() * 0.6) / load;
        if (phase === 'work') { const a = Math.random() * PI * 2, r = Math.sqrt(Math.random()) * 0.8; addPuddle(CX + Math.cos(a) * r * RX, Math.sin(a) * r * RZ, 0.14 + Math.random() * 0.08); }
        else { const todo = phase === 'cut' ? cut.map((c, i) => c ? null : segX(i)) : marks.map((m, j) => m ? null : markX(j)), xs = todo.filter(x => x != null); if (xs.length > 1) { const x = xs[1 + ((Math.random() * (xs.length - 1)) | 0)]; addPuddle(x, lineZ(x), 0.16); } }
      }

      // the patient's body: drains, wakes, flatlines
      if (busy) {
        let drain = 0.12 + Math.max(0, phT - (phase === 'work' ? 75 : 40)) * 0.03; // (and it runs out for good if nobody gets on with it)
        drain += bleeders.length * 0.4 + puddles.reduce((a, p) => a + p.r * p.r, 0) * 0.9;
        for (const it of items) { if (loose(it) || (it.by && it.kind === 'organ' && !junk(it) && !it.isNew)) drain += 1.1; if (it.kind === 'live' && it.state === 'in') stepLive(it, dt); }
        if (!ctx.test && !awake) { sleep -= dt * load / cs.doze * (phase === 'work' ? 1 : 0.7); if (sleep <= 0) wakeUp(); }
        if (awake) { drain += 0.9; if (Math.random() < dt * 3) shake = Math.max(shake, 0.15); }
        if (flat) drain += heartGone && !newHeartIn() ? 2.2 : 1.6;
        hp -= drain * HURT * (1 + caseI * 0.12) * dt * (ctx.test ? 0.2 : 1);
        for (const b of bleeders) { b.t += dt; if (Math.random() < dt * 1.2) addPuddle(b.x + (Math.random() - 0.5) * 0.2, b.z + (Math.random() - 0.5) * 0.2, 0.05); if (Math.random() < dt * 6) burst(b.x, surfY(b.x, b.z) + 0.05, b.z, 0xd0101c, 1, 1.2, 0.03); }
        if (hp <= 0 && !G.immortal) endCase(false);
      }
      hp = clamp(hp, 0, 100);

      // hands
      for (const f of F) {
        const tip = tipOf(f), c = ctx.ctl(f.seat), A = sway(f), bot = f.seat.bot;
        // a phone that is asleep, or lies untouched while its tool is needed: the nurse takes the hand until its player is back
        if (!bot) {
          if (Math.hypot(c.x, c.y) > 0.15 || c.down(0) || c.pressed(0) || c.pressed(1)) { f.idle = 0; f.touched = true; if (f.nap) { f.nap = false; pop(f.x, f.z, `${f.seat.name} IS BACK`, 'tool'); } }
          else if (busy && (f.order || !f.seat.on) && (!ctx.test || G.nurse)) f.idle += dt;
          if (!f.nap && f.idle > (f.seat.on ? 9 : 1.5)) { f.nap = true; pop(f.x, f.z, `NURSE HELPS ${f.seat.name}`, 'tool'); }
        }
        let inp = bot || f.nap ? botIn(f, tip, dt) : { x: c.x, y: c.y, down: c.down(0), tap: c.pressed(0), swap: c.pressed(1) };
        if (f.stun > 0) { f.stun -= dt; inp = { x: 0, y: 0, down: false }; }
        if (inp.swap && busy && n < 6) swapTool(f);
        if (!busy) inp.down = false;
        // the hand: a stick sets where it wants to go; the drink adds a lazy follow, a sway and the odd hiccup
        const sp = 3.4, follow = 11 / (1 + A * 9);
        // what the thumb does shows at once: near half of a push (or a let go) lands in the hand right away, only the rest is drunk
        const kx = (inp.x - (f.ix || 0)) * sp * 0.45, kz = -(inp.y - (f.iy || 0)) * sp * 0.45; f.ix = inp.x; f.iy = inp.y; if (Math.abs(inp.x * sp - f.vx) > Math.abs(kx)) f.vx += kx; if (Math.abs(-inp.y * sp - f.vz) > Math.abs(kz)) f.vz += kz;
        f.vx += (inp.x * sp - f.vx) * Math.min(1, dt * follow); f.vz += (-inp.y * sp - f.vz) * Math.min(1, dt * follow);
        if ((f.hicT -= dt) <= 0) { f.hicT = 4 + Math.random() * 6; if (A > 0.08) { const a = Math.random() * PI * 2, k = Math.min(1.5, A * 9); f.vx += Math.cos(a) * k; f.vz += Math.sin(a) * k; pop(f.x, f.z, 'HIC', 'hic'); } }
        if (awake && Math.random() < dt * 2.5) { const a = Math.random() * PI * 2; f.vx += Math.cos(a) * 1.4; f.vz += Math.sin(a) * 1.4; }
        f.x = clamp(f.x + f.vx * dt, BOUND.x0, BOUND.x1); f.z = clamp(f.z + f.vz * dt, BOUND.z0, BOUND.z1);
        f.steady += ((inp.down ? 0.5 : 1) - f.steady) * Math.min(1, dt * 6); const As = A * f.steady; // a hand that presses down leans on something: half the sway
        f.ox = As * (Math.sin(T * 1.7 + f.ph[0]) * 0.75 + Math.sin(T * 3.3 + f.ph[1]) * 0.35); f.oz = As * 0.8 * (Math.sin(T * 1.3 + f.ph[2]) * 0.75 + Math.sin(T * 2.7 + f.ph[3]) * 0.35);
        const t = tipOf(f), down = !!inp.down, press = (down && !f.was) || (!!inp.tap && busy && !f.stun), rel = !down && f.was; f.was = down; f.cool -= dt; // a quick tap can start and end between two frames: the phone's press count still sees it
        // the tools
        if (f.tool === 'scalpel' && down) {
          const onLine = phase === 'cut' && Math.abs(t.z - lineZ(t.x)) < 0.17 && t.x > LINE0 - 0.1 && t.x < LINE1 + 0.1;
          if (onLine) {
            const s = clamp(Math.floor((t.x - LINE0) / (LINE1 - LINE0) * SEGS), 0, SEGS - 1); f.nickT = 0;
            if (!cut[s] && wetAt(segX(s), lineZ(segX(s))) && (f.wetT += dt) < 0.7) { if (f.cool <= 0) { f.cool = 1.6; pop(t.x, t.z, 'BLOOD ON THE LINE', 'warn'); } } // slow going until the sponge has been there
            else if (!cut[s]) { cut[s] = true; f.wetT = 0; earn(f, 0.25); ctx.tone({ type: 'triangle', f0: 1200 + s * 40, f1: 900, dur: 0.05, vol: 0.03 }); burst(t.x, lidY(t.x, t.z) + 0.02, t.z, 0xc8101c, 2, 0.8, 0.025); }
          } else if (phase === 'work') {
            const tgt = nearest(items.filter(x => cutLoose(x) && near(t.x, t.z, x, 0.32)), t);
            if (tgt) {
              tgt.cutT = Math.min(1, tgt.cutT + dt * (tgt.stuck ? 1.3 : 0.8)); f.nickT = 0; if (Math.random() < dt * 8) burst(t.x, FLOOR + 0.1, t.z, 0xc8101c, 1, 1, 0.025);
              if (tgt.cutT >= 1) { if (tgt.stuck) { tgt.stuck = false; tgt.mesh.remove(tgt.net); tgt.net.traverse(o => o.isMesh && o.geometry.dispose()); tgt.net = null; } else tgt.attached = false; good(f, tgt.x, tgt.z, 'LOOSE'); ctx.sfx('sg-squish', 0.8, 1.2); }
            } else { const hit = items.find(x => x.kind === 'organ' && x.attached && x.state !== 'binned' && near(t.x, t.z, x, 0.2)); if (hit && (f.nickT += dt) > 0.45) { f.nickT = 0; blunder(f, t.x, t.z, `NICKED THE ${hit.name}`, 4); } }
          } else if (phase === 'cut' && inLid(t.x, t.z) && (f.nickT += dt) > 0.45) { f.nickT = 0; blunder(f, t.x, t.z, 'OFF THE LINE', 4); }
        } else if (f.tool === 'scalpel') f.nickT = 0;
        if (f.tool === 'tongs') { if (press && !f.held) grab(f, t); else if (f.held && !down) drop(f); }
        if (f.tool === 'sponge' && down) { let any = false, dry = false; for (const p of puddles) if (Math.hypot(p.x - t.x, p.z - t.z) < p.r + 0.24) { p.r -= dt * 0.55; any = true; if (p.r <= 0.02) { dry = true; earn(f, 0.35); } } if (dry) puddles = puddles.filter(p => p.r > 0.02); if (any && Math.random() < dt * 10) ctx.noise({ dur: 0.06, vol: 0.03, f: 900 }); }
        if (f.tool === 'stapler' && press && f.cool <= 0) {
          f.cool = 0.12; ctx.tone({ type: 'square', f0: 300, f1: 180, dur: 0.05, vol: 0.05 }); let hitAny = false;
          const b = bleeders.findIndex(b => Math.hypot(b.x - t.x, b.z - t.z) < 0.26); if (b >= 0) { const bb = bleeders.splice(b, 1)[0]; good(f, bb.x, bb.z, 'SHUT'); hitAny = true; }
          else if (phase === 'close') {
            let m = -1, md = 0.2; for (let j = 0; j < MARKS; j++) if (!marks[j]) { const d = Math.hypot(t.x - markX(j), t.z - lineZ(markX(j))); if (d < md) { md = d; m = j; } }
            if (m >= 0 && wetAt(markX(m), lineZ(markX(m))) && f.slip !== m) { f.slip = m; pop(t.x, t.z, 'TOO WET: AGAIN', 'warn'); }
            else if (m >= 0) { marks[m] = true; f.slip = -1; earn(f, 0.5); hitAny = true; burst(t.x, lidY(t.x, t.z) + 0.02, t.z, 0xd8dee4, 4, 1, 0.02); }
          }
          if (!hitAny && Math.abs(t.z) < 0.9 && t.x > -3 && t.x < 1.3 && phase !== 'close') pop(t.x, t.z, 'OW', 'hic');
        }
        if (f.tool === 'paddles') {
          if (down) { f.charge = Math.min(1.1, f.charge + dt * 1.25); if (f.charge > 0.45 && !f.cleared) { f.cleared = true; pop(t.x, t.z, 'CLEAR!', 'warn'); ctx.tone({ type: 'sawtooth', f0: 300, f1: 900, dur: 0.4, vol: 0.04 }); } }
          else { if (rel) { if (f.charge >= 0.8) zap(f, t); else pop(t.x, t.z, 'HOLD IT LONGER', 'warn'); } f.charge = 0; f.cleared = false; }
        }
        if (f.tool === 'syringe') {
          if (!down) f.spent = false; // (one push does one thing: let go before the next)
          if (down && !f.spent && near(t.x, t.z, PORT, 0.34)) {
            if (f.jab === 0) f.fill = sleep; f.jab += dt;
            if (awake) { if (f.jab > 0.5) { awake = 0; sleep = 0.75; earn(f, 2); f.spent = true; f.jab = 0; pop(PORT.x, PORT.z, 'OUT LIKE A LIGHT', 'good'); say('Night night.'); ctx.tone({ type: 'sine', f0: 700, f1: 200, dur: 0.6, vol: 0.06 }); } }
            else if (sleep < 1) { sleep = Math.min(1, sleep + dt * 0.7); if (sleep >= 1) { if (f.fill < 0.7) good(f, PORT.x, PORT.z, 'FULL: LET GO'); else pop(PORT.x, PORT.z, 'FULL: LET GO', 'warn'); } }
            else if ((f.over += dt) > 0.7) { f.over = 0; f.spent = true; if (!flat && phase === 'work') { blunder(f, PORT.x, PORT.z, 'OVERDOSE'); flatline(); say(SAY.od); } }
          } else { if (f.jab > 0 && !awake && f.fill < 0.7 && sleep > 0.8 && sleep < 1) good(f, PORT.x, PORT.z, 'SLEEP TIGHT'); f.jab = 0; f.over = 0; }
          if (press && !near(t.x, t.z, PORT, 0.34) && Math.abs(t.z) < 0.85 && t.x > -3.1 && t.x < 1.2 && busy) blunder(f, t.x, t.z, 'WRONG PLACE', 2);
        }
        // where the hand is drawn: up high, dipping down while the button is held; stunned hands spin
        f.dip += ((down ? 1 : 0) - f.dip) * Math.min(1, dt * 12);
        const y = surfY(t.x, t.z) + 0.42 - f.dip * 0.34 + (f.held ? 0.12 : 0);
        f.root.position.set(t.x, y, t.z); f.root.rotation.set(-0.25 + f.vz * 0.04, f.stun > 0 ? Math.sin(T * 30) * 0.5 : 0, -f.vx * 0.05);
        if (f.stun > 0 && Math.random() < dt * 8) burst(t.x, y + 0.6, t.z, 0x555555, 1, 0.5, 0.05);
      }
      // the held and the loose things
      for (const it of items) {
        if (it.state === 'binned') { if (it.drop > 0) { it.drop -= dt; it.mesh.position.set(BIN.x, 1.45 + it.drop * 1.2, BIN.z); it.mesh.scale.setScalar(Math.max(0.01, it.drop * 2 * it.sc)); } else it.mesh.visible = false; continue; }
        if (it.by) { const t = tipOf(it.by); it.x = t.x; it.z = t.z; it.mesh.position.set(t.x, it.by.root.position.y - 0.2, t.z); it.mesh.rotation.z = Math.sin(T * 6 + it.wig) * 0.25 + (it.kind === 'live' ? PI : 0); if (it.kind === 'live' && (it.dazed -= dt) <= 0 && !ctx.test) { const f = it.by; drop(f); if (it.state === 'in') bite(it, f); } continue; }
        const y = surfY(it.x, it.z) + (it.kind === 'obj' && inLid(it.x, it.z) ? 0.12 : 0);
        it.y += (y - it.y) * Math.min(1, dt * 10); it.mesh.position.set(it.x, it.y + (it.attached && it.kind === 'organ' && it.k === 'heart' && !flat && !it.old ? Math.max(0, Math.sin(T * (60 + (100 - hp)) / 60 * PI * 2)) * 0.03 : 0), it.z); if (it.kind === 'live') { // awake it runs, zapped it lies on its back with its legs in the air
          const out = it.dazed > 0; it.roll = (it.roll || 0) + ((out ? PI : 0) - (it.roll || 0)) * Math.min(1, dt * 14); it.mesh.rotation.set(0, it.dir + (it.run && !out ? Math.sin(T * 24) * 0.14 : 0), it.roll); it.mesh.position.y += 0.1 + it.roll / PI * 0.26 + (it.run && !out ? Math.abs(Math.sin(T * 18)) * 0.04 : 0); continue;
        }
        it.mesh.rotation.z = 0; if (it.stuck) it.mesh.rotation.z = Math.sin(T * 3 + it.wig) * 0.08;
        if (it.kind === 'organ' && it.attached && !it.old) { const b = it.sc * (1 + (awake ? Math.sin(T * 13 + it.wig) * 0.06 : Math.sin(T * 2 + it.wig) * 0.015)); it.mesh.scale.set(b, it.sc, b); }
      }
      // the patient: breathing, waking, the flaps
      pat.position.y *= Math.exp(-dt * 10);
      if (slide) px = Math.min(9, px + dt * (1 + px * 5)); else px *= Math.exp(-dt * 4.5); if (px < 0.004) px = 0; pat.position.x = px; // the last one is wheeled off to the right, the next one comes in from there
      const breathe = Math.sin(T * (awake ? 4 : 1.1)) * 0.012; pat.scale.y = 1 + breathe;
      const { headG, lids, armA, armB } = bd, drowsy = busy && !awake && sleep < 0.3;
      headG.rotation.z = awake ? -0.3 - Math.sin(T * 9) * 0.12 : 0; headG.rotation.x = awake ? Math.sin(T * 7) * 0.25 : drowsy ? Math.sin(T * 3) * 0.12 : 0; const up = awake || phase === 'saved'; lids.scale.y += ((up ? 0.15 : drowsy ? 0.55 + Math.sin(T * 5) * 0.2 : 1) - lids.scale.y) * Math.min(1, dt * 10); // saved: he opens his eyes and waves
      armA.rotation.y = awake ? Math.sin(T * 11) * 0.5 : 0; armB.rotation.y = awake ? Math.sin(T * 10 + 1) * 0.5 : 0; armB.rotation.z = awake ? 0.5 + Math.sin(T * 8) * 0.4 : phase === 'saved' ? 1.2 + Math.sin(T * 9) * 0.35 : 0;
      for (const fl of flaps) fl.piv.rotation.x = fl.s * openK * 2.55;
      // the X-ray while the case card is up: the belly goes see-through so everyone sees what is in there
      const xray = phase === 'intro'; cavity.visible = openK > 0.05 || xray; skinMat.opacity = xray ? 0.3 + Math.sin(T * 5) * 0.05 : 1; skinMat.depthWrite = !xray; skinMat.color.set(xray ? 0x8fd0ff : skinOf(cs));
      if (awake) { if ((bubbleT -= dt) <= 0) { bubbleT = 1.8; el.bubble.textContent = pick(WAKE_LINES); el.bubble.classList.add('on'); } } else el.bubble.classList.remove('on');
      nurse.st.move = flat || awake ? 'panic' : phase === 'saved' ? 'cheer' : 'stand'; nurse.update(T, dt); gas.st.move = phase === 'round' ? 'drink' : phase === 'dead' ? 'sulk' : 'drink'; gas.update(T * (phase === 'round' ? 2 : 0.6), dt);

      // instanced bits
      let di = 0;
      if (phase === 'intro' || phase === 'cut') for (let s = 0; s < SEGS; s++) { const x = segX(s), z = lineZ(x), k = Math.hypot(1, slope(x)); setI(dashes, di++, x + px, lidY(x, z) + 0.012, z, (LINE1 - LINE0) / SEGS * (cut[s] ? 1 : 0.55) * k, 0.012, cut[s] ? 0.07 : 0.045, cut[s] ? 0xb0101a : 0x223040, -Math.atan(slope(x))); }
      if (phase === 'close' || phase === 'saved') for (let j = 0; j < MARKS; j++) { const x = markX(j), z = lineZ(x), y = lidY(x, z) + 0.015, a = -Math.atan(slope(x)); if (marks[j]) setI(dashes, di++, x, y, z, 0.05, 0.03, 0.26, 0xd8dee4, a); else setI(dashes, di++, x, y, z, 0.13, 0.012, 0.13, 0xffffff, PI / 4 + a); }
      if (phase === 'close' || phase === 'saved') for (let s = 0; s < SEGS; s++) { const x = segX(s), z = lineZ(x); setI(dashes, di++, x, lidY(x, z) + 0.008, z, (LINE1 - LINE0) / SEGS * Math.hypot(1, slope(x)), 0.01, 0.03, 0x8a1a20, -Math.atan(slope(x))); }
      dashes.count = di; dashes.instanceMatrix.needsUpdate = true; if (dashes.instanceColor) dashes.instanceColor.needsUpdate = true;
      blood.count = 0; for (const p of puddles) { // on the closed belly a puddle lies along the curve of the skin
        if (inLid(p.x, p.z) && !cavity.visible) { const h = (lidY(p.x, p.z) - 1.3) / 0.32 || 1; N.set((p.x - CX) / (RX * RX) * 0.32 / h, 1, p.z / (RZ * RZ) * 0.32 / h).normalize(); Q.setFromUnitVectors(UP, N); } else { N.copy(UP); Q.identity(); }
        blood.setMatrixAt(blood.count++, M4.compose(V.set(p.x, surfY(p.x, p.z) + 0.006 + blood.count * 0.0004, p.z).addScaledVector(N, N.y < 1 ? 0.02 : 0), Q, S3.set(p.r, 1, p.r * 0.85)));
      } blood.instanceMatrix.needsUpdate = true;
      bleedM.count = 0; for (const b of bleeders) { const s = 0.065 + Math.abs(Math.sin(T * 6 + b.x * 9)) * 0.05 * b.size; setI(bleedM, bleedM.count++, b.x, surfY(b.x, b.z) + 0.03, b.z, s, s * 0.7, s); } bleedM.instanceMatrix.needsUpdate = true;
      for (const s of sparks) { s.t -= dt; s.vy -= 9 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t <= 0) sparks.splice(i, 1);
      spark.count = 0; for (const s of sparks) setI(spark, spark.count++, s.x, s.y, s.z, s.s, s.s, s.s, s.col); spark.instanceMatrix.needsUpdate = true; if (spark.instanceColor) spark.instanceColor.needsUpdate = true;
      rings.count = 0; for (const f of F) { const t = tipOf(f), k = 0.8 + f.dip * 0.4; setI(rings, rings.count++, t.x, surfY(t.x, t.z) + 0.02, t.z, k, 1, k, ctx.color(f.seat)); } rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      const pad = F.find(f => f.tool === 'paddles' && f.charge > 0);
      chargeRing.visible = !!pad; if (pad) { const t = tipOf(pad), k = 0.3 + 0.65 * Math.min(1, pad.charge / 0.8); chargeRing.position.set(t.x, surfY(t.x, t.z) + 0.03, t.z); chargeRing.scale.set(k, 1, k); chargeRing.material.color.set(pad.charge >= 0.8 ? 0x9fe8ff : 0xffd23a); chargeRing.rotation.y = T * 6; } // full, it is as wide as the zap reaches: friends can see whether they stand in it
      arrows.count = 0; if (busy) for (const f of F) { const t = tipOf(f), a = f.stun > 0 ? null : aim(f, t); if (a && (Math.hypot(a.x - t.x, a.z - t.z) > 0.42 || (f.held && f.tool === 'tongs'))) setI(arrows, arrows.count++, a.x, surfY(a.x, a.z) + 0.55 + Math.abs(Math.sin(T * 5 + f.i)) * 0.16, a.z, 1, 1, 1, ctx.color(f.seat), T * 2); } arrows.instanceMatrix.needsUpdate = true; if (arrows.instanceColor) arrows.instanceColor.needsUpdate = true;

      // the monitor: the beat, the trace, the beep, the alarm
      const bpm = flat ? 0 : clamp(64 + (100 - hp) * 0.9 + (awake ? 35 : 0), 50, 190);
      if (!flat) { beatPh += dt * bpm / 60; if (beatPh >= 1) { beatPh -= 1; if (busy) ctx.tone({ type: 'sine', f0: hp < 30 ? 1250 : 980, dur: 0.07, vol: 0.035 }); } }
      else if (busy && Math.floor(T * 2) !== Math.floor((T - dt) * 2)) ctx.tone({ type: 'sine', f0: 1000, dur: 0.5, vol: 0.04 });
      traceAcc += dt * 75; while (traceAcc >= 1) { traceAcc--; const p = beatPh; let v = 0; if (!flat) { if (p < 0.08) v = Math.sin(p / 0.08 * PI) * 0.12; else if (p > 0.16 && p < 0.19) v = -0.15; else if (p >= 0.19 && p < 0.23) v = 1; else if (p >= 0.23 && p < 0.27) v = -0.35; else if (p > 0.42 && p < 0.58) v = Math.sin((p - 0.42) / 0.16 * PI) * 0.22; } v += (Math.random() - 0.5) * 0.04; trace[tracei++ % trace.length] = v; }
      if ((monT -= dt) <= 0) { // thirty times a second is plenty for a heart monitor
        monT = 1 / 30; const W = 300, H = 110, col = flat ? '#FF3B4A' : hp < 30 ? '#FFD23A' : '#3BFF7A';
        g2.fillStyle = '#04100c'; g2.fillRect(0, 0, W, H); g2.strokeStyle = '#0d2a20'; g2.lineWidth = 1; g2.beginPath(); for (let x = 0; x < W; x += 25) { g2.moveTo(x, 0); g2.lineTo(x, H); } g2.stroke();
        g2.beginPath(); for (let i = 0; i < trace.length; i++) { const x = i / (trace.length - 1) * W, y = H * 0.62 - trace[(tracei + i) % trace.length] * H * 0.5; i ? g2.lineTo(x, y) : g2.moveTo(x, y); }
        g2.strokeStyle = col; g2.globalAlpha = 0.25; g2.lineWidth = 8; g2.stroke(); g2.globalAlpha = 1; g2.lineWidth = 2.5; g2.stroke();
        const b = flat ? '---' : String(Math.round(bpm)), v = `scaleX(${(hp / 100).toFixed(3)})`, z = `scaleX(${sleep.toFixed(3)})`, m = 'mon' + (flat ? ' flat' : hp < 30 ? ' low' : '') + (awake || sleep < 0.3 ? ' stir' : sleep >= 1 ? ' full' : ''), o = flat ? '0.9' : hp < 35 ? ((35 - hp) / 35 * 0.8).toFixed(2) : '0';
        if (b !== hudWas.b) el.bpm.textContent = hudWas.b = b; if (v !== hudWas.v) el.vit.style.transform = hudWas.v = v; if (z !== hudWas.z) el.slp.style.transform = hudWas.z = z; if (m !== hudWas.m) el.mon.className = hudWas.m = m;
        if (o !== hudWas.o) { hudWas.o = o; el.vign.style.opacity = o; el.vign.classList.toggle('on', o !== '0'); }
      }
      alarmL.intensity = flat || hp < 25 ? (Math.sin(T * 10) > 0 ? 30 : 0) : 0;
      if (Math.floor(T * 4) !== Math.floor((T - dt) * 4)) paintOrders();

      // the camera: a slow drift, and a shake for the bad bits
      shake = Math.max(0, shake - dt * 1.2); const sh = shake * shake;
      camera.position.set(CAM.x + Math.sin(T * 0.21) * (0.15 + round * 0.08) + (Math.random() - 0.5) * sh * 0.6, CAM.y + (Math.random() - 0.5) * sh * 0.6, CAM.z + Math.sin(T * 0.17) * (0.1 + round * 0.06)); camera.lookAt(LOOK); camera.rotateZ(Math.sin(T * 0.37) * 0.008 * round); // the room sways a little more after every round
      // pop-ups follow their spot
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t -= dt; if (p.t <= 0) { p.d.classList.remove('on'); pops.splice(i, 1); continue; } v3.set(p.x, p.y + (1.6 - p.t) * 0.3, p.z).project(camera); p.d.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; p.d.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; }
      if (el.bubble.classList.contains('on')) { v3.set(bd.headG.position.x - 0.3, 2.2, 0).project(camera); el.bubble.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; el.bubble.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; }
    };
    function endCase(ok) {
      if (phase === 'saved' || phase === 'dead' || phase === 'over') return;
      for (const f of F) if (f.held) drop(f);
      awake = 0; flat = 0; bleeders = []; phase = ok ? 'saved' : 'dead'; phT = 0; pt = ctx.test ? 1 : 2.9; alarmL.intensity = 0;
      if (ok) { saved++; say(pick(SAY.saved)); ctx.sfx('sg-win', 0.8); el.stamp.innerHTML = `SAVED<small>${esc(cs.name)} will live</small>`; el.stamp.className = 'stamp on ok'; for (const f of F) ctx.vibrate(f.seat, 120); }
      else { lost++; hp = 0; say(pick(SAY.dead)); ctx.sfx('sg-lose', 0.8); el.stamp.innerHTML = `TIME OF DEATH<small>${esc(cs.name)}, ${cs.age}</small>`; el.stamp.className = 'stamp on dead'; flash('#000'); for (const f of F) ctx.vibrate(f.seat, 400); }
      paintOrders();
    }
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 4; el.orders.innerHTML = '';
      const score = f => f.touched ? f.jobs - f.blunders : -1e9, best = Math.max(...F.map(score)), mvp = F.find(f => score(f) === best && f.jobs > 0 && f.touched) || null, all = saved === NCASE, win = saved * 2 >= NCASE + (NCASE > 1 ? 1 : 0);
      G.mvp = mvp ? mvp.i : -1;
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(5, Math.min(3, f.blunders) + lost), give: (all && f.touched ? 1 : 0) + (f === mvp ? 2 : 0), win: win && f.touched, note: !f.touched ? 'slept through it' : `${Math.round(f.jobs)} jobs · ${f.blunders} blunder${f.blunders === 1 ? '' : 's'}${f === mvp ? ' · MVP' : ''}` }));
      G.headline = `${saved} of ${NCASE} patients saved${mvp ? ` · MVP ${mvp.seat.name}` : ''}`;
      el.stamp.innerHTML = all ? `SHIFT OVER<small>everybody lived. somehow.</small>` : `SHIFT OVER<small>${saved} of ${NCASE} saved</small>`; el.stamp.className = 'stamp on ' + (win ? 'ok' : 'dead');
      say(all ? 'Every one of them lived. Nobody look at the bin.' : saved ? 'Some of them lived. That counts.' : 'Nobody lived. Hand in your gloves.');
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: win ? 'Shift over' : 'Malpractice', body: `${Math.round(f.jobs)} jobs, ${f.blunders} blunders.${f === mvp ? ' You were the MVP.' : ''}` });
    }
    // test hooks
    Object.assign(G, {
      place(i, x, z) { const f = F[i]; f.x = x - f.ox; f.z = z - f.oz; f.vx = f.vz = 0; },
      tip: i => tipOf(F[i]), setTool: (i, k) => setTool(F[i], k),
      finishCut() { cut.fill(true); }, wake: wakeUp, flatline, addLive: (k, p) => addLive(k, p), bleed: (x, z) => addBleed(x, z), clearWork() { babies = 0; for (const it of items) { if (it.kind !== 'organ' || it.old || it.k === cs.cut) { it.state = 'binned'; it.drop = 0; } if (it.isNew) { it.state = 'installed'; it.x = it.slot.x; it.z = it.slot.z; it.attached = true; } if (it.kind === 'organ' && !it.old && !it.isNew) { it.attached = true; it.x = it.home.x; it.z = it.home.z; } } awake = 0; flat = 0; bleeders = []; },
      staple() { marks.fill(true); }, overdose: i => { F[i].over = 1; }, aim: i => aim(F[i], tipOf(F[i])), puddle: (x, z, r) => addPuddle(x, z, r), nurse: false, kill() { hp = 0; }, orders, linePt: s => [segX(s), lineZ(segX(s))], markPt: j => [markX(j), lineZ(markX(j))], heart: () => items.find(x => x.k === 'heart' && !x.old && x.attached), immortal: false,
    });
    G.onPick = () => { };
    G.dispose = () => {
      for (const f of F) { f.tag.material.map.dispose(); f.tag.material.dispose(); f.root.traverse(o => o.isMesh && o.geometry.dispose()); }
      for (const it of items) it.mesh.traverse(o => o.isMesh && o.geometry.dispose());
      items = []; puddles = []; bleeders = []; sparks.length = 0;
      nurse.dispose(); gas.dispose(); bottle.traverse(o => o.isMesh && o.geometry.dispose());
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); lamp.dispose();
    };
    G.resize = (w, h) => frame(w, h);
    G.onQuality = (lv, Lq) => { lamp.castShadow = Lq.sh; lamp.shadow.mapSize.set(Lq.map, Lq.map); if (lamp.shadow.map) { lamp.shadow.map.dispose(); lamp.shadow.map = null; } };
    return G;
  },
};
