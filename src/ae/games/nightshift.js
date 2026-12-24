// ---------- NIGHT SHIFT: a gas station on Route 9, 1 AM to 6 AM. Keep the customers happy. Some of them are not customers. ----------
// The TV looks down into the store from behind the counter, like a dollhouse: the counter and the crew at the bottom, the
// aisles in the middle, the glass front and the door at the top, the pumps beyond, and the fog beyond the pumps.
// Customers walk in, queue at the counter and want things (coffee, a hot dog, smokes, ice, the bathroom key, gas or a lotto
// ticket at the register). The crew fetches and hands over. Some customers are mimics wearing a person. Every mimic has
// tells: the store cat hisses at it, it casts no shadow, it pays with teeth, its head turns all the way round, it glitches,
// it orders wrong, and the security camera always shows what it really is (but only while somebody watches the cams).
// Hold KICK OUT on one and it unfolds and runs. Kick out a real person and the review tanks. Serve a mimic, or let one wait
// too long, and the lights die and it hunts: if it touches you it drags you into the fog (bang on the glass to come back),
// and a few seconds later something wearing your face walks in asking for its job back.
// No physics engine: everyone is a circle, the furniture is boxes.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { softPuffs } from '../puffs.js';
import { glowTex, pools as poolsOf } from '../dress.js';

const PI = Math.PI, RAD = 0.36, SP = 5.2, REACH = 2.7, ST_R = 1.2, KICK_T = 0.9, SHOO_T = 0.45, FIGHT = 3.6, UNFOLD = 0.8;
// the building: interior x -10.9..10.9, z -4 (the glass front) .. 7.5 (the back wall, cut low so the TV sees in)
const FRONT = -4, BACK = 7.5;
const DI = { x: 0, z: -3.0 }, DO = { x: 0, z: -5.6 };                       // just inside and just outside the door
const COUNTER = { x0: 3.6, x1: 9.9, z0: 2.4, z1: 3.4 };
const RECTS = [
  COUNTER,
  { x0: -8, x1: -2, z0: -1.6, z1: -0.8 }, { x0: -8, x1: -2, z0: 1.6, z1: 2.4 },  // two aisles of shelves
  { x0: -11, x1: -10.2, z0: -3.6, z1: 1.2 },                                    // the coolers along the left wall
  { x0: -9.2, x1: -5.8, z0: 6.9, z1: 7.6 },                                     // the coffee bar on the back wall
  { x0: 4.2, x1: 7.4, z0: 7.0, z1: 7.6 },                                       // the smokes rack
  { x0: 10.3, x1: 11, z0: 5.4, z1: 7.2 },                                       // the camera desk
  { x0: -14, x1: -10.95, z0: -4.2, z1: 9 }, { x0: 10.95, x1: 14, z0: -4.2, z1: 9 }, { x0: -14, x1: 14, z0: 7.6, z1: 9 }, // side and back walls
  { x0: -11.2, x1: -1.15, z0: -4.15, z1: -3.85 }, { x0: 1.15, x1: 11.2, z0: -4.15, z1: -3.85 },                        // the glass front, and its door
  { x0: 2.9, x1: 4.3, z0: -5.3, z1: -4.3 },                                     // the ice chest outside
  ...[-8.5, -3, 3, 8.5].map(x => ({ x0: x - 0.7, x1: x + 0.7, z0: -10.5, z1: -9.5 })), // pump islands
];
const BOUND = { x0: -13, x1: 13, z0: -16, z1: 7.3 };
const ST = {
  coffee: { x: -7.5, z: 6.1, item: 'coffee', pour: 1.2, label: 'POUR COFFEE' },
  hotdog: { x: 8.8, z: 4.15, item: 'hotdog', label: 'GRAB A HOT DOG' },
  smokes: { x: 5.8, z: 6.5, item: 'smokes', label: 'GRAB SMOKES' },
  key: { x: 8.2, z: 6.7, item: 'key', label: 'GRAB THE KEY' },
  ice: { x: 3.6, z: -5.9, item: 'ice', label: 'GRAB ICE' },
  reg: { x: 4.6, z: 4.15, label: 'RING UP' },
  cams: { x: 9.7, z: 6.3, label: 'WATCHING' },
  breaker: { x: -9.5, z: -5.2, label: 'FIX THE POWER' },
};
const SLOTS = [3.95, 5.8, 7.65, 9.5].map(x => ({ x, z: 1.6 })), SLOT_ORDER = [1, 3, 0, 2]; // filled in this order, so two customers never stand (or show their tickets) side by side
const PUMPS = [-8.5, -3, 3, 8.5];
// the signs that say what is where: [word, x, y, z, width]. They light up when somebody at the counter wants it.
const SIGNS = {
  coffee: ['COFFEE', -7.5, 0.34, 7.85, 2.3], smokes: ['SMOKES', 5.6, 0.34, 7.85, 2.3], key: ['KEY', 7.75, 0.34, 7.85, 1.4], cams: ['CAMERAS', 9.75, 0.34, 7.85, 2.4],
  reg: ['REGISTER', 4.75, 0.5, 3.5, 2.5], hotdog: ['HOT DOGS', 8.6, 0.5, 3.5, 2.5], ice: ['ICE', 3.6, 1.55, -4.8, 1.2], breaker: ['BREAKER', -9.5, 2.5, -4.2, 2.3],
};
const TELL = { cat: 'THE CAT HISSED', shadow: 'NO SHADOW', twist: 'ITS HEAD WENT ALL THE WAY ROUND', glitch: 'IT FLICKERED', line: 'THAT ORDER MADE NO SENSE', walk: 'ITS LEGS NEVER MOVED' };
// what the thing wearing a friend's face says, now and then. (A real friend never has a speech bubble.)
const COPY = ['HELLO. I WORK HERE.', 'I LOVE MY JOB AND MY SKIN', 'WHERE DO WE KEEP THE PEOPLE', 'WHO MADE IT SO WARM', 'IT IS ME. YOU KNOW ME.', 'WHAT ARE THE HANDS FOR'];
const ITEMS = {
  coffee: { label: 'COFFEE', st: 'coffee' }, hotdog: { label: 'HOT DOG', st: 'hotdog' }, smokes: { label: 'SMOKES', st: 'smokes' },
  ice: { label: 'BAG OF ICE', st: 'ice' }, key: { label: 'BATHROOM KEY', st: 'key' }, gas: { label: 'GAS', st: 'reg' }, lotto: { label: 'LOTTO TICKET', st: 'reg' },
};
const WANTS = ['coffee', 'hotdog', 'smokes', 'ice', 'key', 'gas', 'lotto'];
// the bot crew's road map: points with clear lines between them
const NODES = [[6.6, 5.2], [3.0, 2.9], [10.45, 2.9], [3.0, 0.6], [0, -3.0], [0, -5.6], [-7, -5.8], [3.6, -6.4], [-1.2, 0.4], [-5, 4.6], [-5, -2.6], [-9.6, -2.6], [-1.2, 4.6], [3.0, 4.4], [10.45, 4.2], [10.45, 1.0]];
const EDGES = [[0, 13], [13, 1], [0, 14], [14, 2], [1, 3], [2, 15], [15, 3], [1, 12], [13, 12], [12, 9], [3, 4], [3, 8], [8, 4], [8, 12], [4, 5], [5, 6], [5, 7], [4, 10], [10, 11]];
// customers stand around here while the counter is full
const BROWSE = [[[-1.2, 0.4], [-5, 0.4]], [[-5, -2.6]], [[-9.4, -2.6], [-9.4, -1.2]], [[-1.2, 0.4], [-1.2, 4.6], [-4, 4.6]], [[-1.2, 0.4], [-1.2, 4.6], [-3, 5.6]], [[-6.5, -2.8]]];

// what they say. A real person at 3 AM is weird. A mimic is wrong.
const LINES = {
  coffee: ['BEEN DRIVING NINETEEN HOURS', 'BLACK. LIKE MY SOUL.', 'THE BURNT KIND IS FINE', 'FOR THE ROAD', 'EXTRA SUGAR. EXTRA. SUGAR.'],
  hotdog: ['THE ONE THAT\'S BEEN THERE LONGEST', 'DON\'T TELL MY WIFE', 'IS IT STILL TODAY\'S?', 'TWO. NO, ONE. NO, TWO.'],
  smokes: ['I QUIT TUESDAY', 'THE RED ONES', 'FOR A FRIEND', 'LONG NIGHT, MAN'],
  ice: ['DON\'T ASK', 'THE COOLER\'S MELTING', 'FISHING AT DAWN', 'FOR THE PARTY'],
  key: ['IT\'S AN EMERGENCY', 'PLEASE. HURRY.', 'HOW LONG IS THE LINE', 'I\'LL BRING IT BACK'],
  gas: ['$20 ON PUMP 1', '$20 ON PUMP 2', '$40 ON PUMP 3', '$10 ON PUMP 4'],
  lotto: ['FEELING LUCKY', 'SAME NUMBERS AS ALWAYS', 'THIS IS THE ONE', 'MY UNCLE SAID TONIGHT'],
};
const WRONG = {
  coffee: ['COFFEE. FOR THE MOUTH. THE OTHER ONE.', 'ONE (1) COFFEE, HUMAN SIZE', 'COLD. FROM YESTERDAY. FROM BEFORE.', 'POUR IT ON MY HANDS'],
  hotdog: ['RAW. FOR THE CHILD IN MY COAT', 'HOT DOG. IT IS A DOG?', 'THE MEAT. ONLY THE MEAT.', 'ALL OF THEM. TO HOLD.'],
  smokes: ['TO EAT', 'SMOKES. WHAT DO THEY DO.', 'FOR MY MOUTHS', 'THE ONES YOUR FATHER LIKED'],
  ice: ['TO LIE IN', 'ICE. I AM WARM. I SHOULD NOT BE.', 'FOR THE BODY. MINE.', 'COLDER THAN THE LAST ONE'],
  key: ['THE KEY TO YOUR HOUSE', 'WHICH ROOM DO YOU SLEEP IN', 'I WILL BRING IT BACK. I WILL BRING IT BACK.', 'LET ME IN'],
  gas: ['$20 ON PUMP 9', '$20 ON PUMP 0', 'FILL THE ONE WITH NO CAR', '$666 ON PUMP 3'],
  lotto: ['THE NUMBERS OF YOUR FAMILY', 'I ALREADY KNOW WHO WINS', 'TICKET. TICKET. TICKET.', 'PICK MINE. YOU WILL.'],
};
const PAYS = ['A FIVE', 'EXACT CHANGE', 'CARD', 'A CRUMPLED TWENTY', 'A JAR OF PENNIES', 'PHONE PAY', 'A FIFTY, SORRY', 'QUARTERS'];
const BAD_PAY = ['TEETH (3)', 'WET LEAVES', 'A WARM ROCK', 'A MOTH', 'COINS FROM 1887', 'A PHOTO OF YOU', 'SOMEBODY\'S WALLET', 'A FINGERNAIL'];
const RADIO = [ // [hour as a fraction of the night, line]
  [0.0, 'KNTE 1290, ALL NIGHT LONG. FOG ROLLING IN OFF THE RESERVOIR. DRIVE SAFE.'],
  [0.1, 'CALLERS REPORT A MAN WALKING ROUTE 9 WITH NO CAR. JUST WALKING. TOWARD THE LIGHTS.'],
  [0.2, 'MY GRANDMA SWORE BY ONE THING: ANIMALS KNOW. WATCH THE ANIMALS.'],
  [0.3, 'IF THEY DON\'T CAST A SHADOW, FOLKS, THEY ARE NOT FOLKS. CHECK THE FLOOR.'],
  [0.4, 'SHERIFF SAYS DO NOT ACCEPT PAYMENT IN TEETH. THAT IS A REAL BULLETIN.'],
  [0.5, 'IF YOU GOT CAMERAS, USE \'EM. CAMERAS SEE WHAT EYES DON\'T.'],
  [0.62, 'A LISTENER SAYS THE MAN AT HER DOOR TURNED HIS HEAD ALL THE WAY AROUND. ALL THE WAY.'],
  [0.74, 'IF SOMEBODY YOU WORK WITH COMES BACK IN FROM OUTSIDE... CHECK THEM TWICE.'],
  [0.88, 'SUN\'S UP IN THIRTY. HANG IN THERE, NIGHT OWLS.'],
];
const SAY = {
  start: ['ROUTE 9 FUEL & FOOD IS OPEN', 'CLOCK IN. IT IS GOING TO BE A LONG ONE.', 'THE FOG IS ROLLING IN'],
  served: n => [`${n} MADE A CUSTOMER HAPPY`, `FIVE STARS FROM ${n}'S CUSTOMER`, `${n}: SERVICE WITH A SMILE`],
  angry: ['A CUSTOMER WALKED OUT. ONE STAR.', '"I WAITED TWENTY MINUTES!"', 'ONE STAR: "NOBODY WORKS HERE"'],
  wrong: n => [`${n} THREW OUT A REAL PERSON`, `CORPORATE HEARD ABOUT ${n}`, `${n}: THAT WAS JUST A GUY`],
  caught: n => [`${n} CAUGHT ONE`, `GOOD EYE, ${n}`, `${n} SAW IT. IT RAN.`],
  hunt: ['THE LIGHTS ARE OUT. IT IS HUNTING.', 'RUN.', 'IT IS NOT A CUSTOMER'],
  taken: n => [`IT TOOK ${n} INTO THE FOG`, `${n} IS GONE`, `WHERE IS ${n}?`],
  back: n => [`${n} IS BACK. PROBABLY.`, `${n} CAME BACK IN FROM THE FOG`],
};
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];

// ---------- the townsfolk: built from plain shapes, baked to a body, a head and two legs (4 draw calls) ----------
const SKINS = [0xf0c8a8, 0xd8a886, 0xb07a52, 0x8a5a3a, 0x5a3a26, 0xf4d6be];
const cyl = (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), sph = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h), bx = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const arms = (b, col, hand, y = 1.36, x = 0.36) => [-1, 1].forEach(s => b.add(P(cyl(0.075, 0.065, 0.62, 8), col, [s * x, y - 0.3, 0], { r: [0, 0, s * 0.12] }), P(sph(0.075, 8, 6), hand, [s * (x + 0.04), y - 0.64, 0])));
const face = (h, z = 0.21, y = 0.03) => { for (const s of [-1, 1]) h.add(P(sph(0.032, 6, 5), 0x111111, [s * 0.08, y, z])); };
const LOOKS = [
  { name: 'TRUCKER', leg: 0x3a5a8a, shoe: 0x5a3a22, make(b, h, sk, r) {
    const cap = pickOf([0xd83a3a, 0x2a6ad8, 0x2f8a4a, 0xf2f2f2], r);
    b.add(P(cyl(0.34, 0.36, 0.78, 12), 0xb03a2e, [0, 1.22, 0]), P(sph(0.3, 12, 9), 0xb03a2e, [0, 1.02, 0.12], { s: [1, 0.9, 0.8] }), P(bx(0.7, 0.05, 0.05), 0x5a1a14, [0, 1.36, 0.33]));
    arms(b, 0xb03a2e, sk); h.add(P(sph(0.22), sk, [0, 0, 0]), P(sph(0.2, 10, 8, 0, PI * 2, PI / 2, PI / 2), 0x6a4a2a, [0, -0.04, 0.04], { s: [1.05, 1, 1.05] }), P(cyl(0.22, 0.23, 0.14, 12), cap, [0, 0.14, 0]), P(bx(0.3, 0.03, 0.2), cap, [0, 0.09, 0.22])); face(h);
  } },
  { name: 'NURSE', leg: 0x3fb8a8, shoe: 0xf2f2f2, make(b, h, sk) {
    b.add(P(cyl(0.28, 0.32, 0.78, 12), 0x3fb8a8, [0, 1.22, 0]), P(bx(0.12, 0.16, 0.02), 0xffffff, [0.14, 1.34, 0.3]), P(cyl(0.01, 0.01, 0.4, 4), 0x2a2a8a, [0, 1.4, 0.29]));
    arms(b, 0x3fb8a8, sk); h.add(P(sph(0.21), sk, [0, 0, 0]), P(sph(0.22, 12, 8, 0, PI * 2, 0, PI / 2), 0x2a1a10, [0, 0.02, -0.02]), P(sph(0.1, 8, 6), 0x2a1a10, [0, 0.12, -0.2])); face(h);
  } },
  { name: 'TEEN', leg: 0x2a3a5a, shoe: 0xe8e8e8, make(b, h, sk, r) {
    const hd = pickOf([0x6a4a9a, 0x5a5a62, 0x2a2a2a, 0x9a2a4a], r);
    b.add(P(cyl(0.3, 0.33, 0.8, 12), hd, [0, 1.2, 0]), P(bx(0.34, 0.16, 0.06), hd, [0, 1.02, 0.3]), P(sph(0.22, 10, 8, 0, PI * 2, 0, PI / 2), hd, [0, 1.6, -0.12], { r: [-0.9, 0, 0] }));
    arms(b, hd, sk); h.add(P(sph(0.21), sk, [0, 0, 0]), P(sph(0.22, 12, 8, 0, PI * 2, 0, PI / 2.2), 0x3a2a1a, [0, 0.02, 0]), P(new THREE.TorusGeometry(0.23, 0.025, 6, 14, PI), 0x111111, [0, 0.02, 0], { r: [0, PI / 2, 0] }), P(cyl(0.07, 0.07, 0.06, 10), 0xd83a3a, [0.23, 0, 0], { r: [0, 0, PI / 2] }), P(cyl(0.07, 0.07, 0.06, 10), 0xd83a3a, [-0.23, 0, 0], { r: [0, 0, PI / 2] })); face(h);
  } },
  { name: 'COWBOY', leg: 0x4a5a7a, shoe: 0x6a3a1a, make(b, h, sk) {
    b.add(P(cyl(0.3, 0.33, 0.78, 12), 0xd8c08a, [0, 1.22, 0]), P(cyl(0.31, 0.34, 0.6, 12, 1, true), 0x6a4a2a, [0, 1.28, 0]), P(bx(0.36, 0.08, 0.06), 0x2a1a0a, [0, 0.86, 0.3]), P(bx(0.12, 0.09, 0.07), 0xd8b04a, [0, 0.86, 0.33]));
    arms(b, 0xd8c08a, sk); h.add(P(sph(0.21), sk, [0, 0, 0]), P(cyl(0.44, 0.44, 0.03, 16), 0x8a5a2a, [0, 0.14, 0]), P(cyl(0.18, 0.22, 0.24, 12), 0x8a5a2a, [0, 0.26, 0]), P(bx(0.2, 0.04, 0.04), 0x4a2a1a, [0, -0.1, 0.19])); face(h);
  } },
  { name: 'GRANNY', leg: 0xe8c8b0, shoe: 0xff9ac8, make(b, h, sk) {
    b.add(P(new THREE.ConeGeometry(0.46, 1.1, 14), 0xf2a6c8, [0, 1.05, 0]), P(cyl(0.22, 0.28, 0.3, 12), 0xf2a6c8, [0, 1.45, 0]));
    for (let i = 0; i < 5; i++) b.add(P(sph(0.035, 6, 5), 0xffffff, [0, 0.7 + i * 0.16, 0.3 - i * 0.04]));
    arms(b, 0xf2a6c8, sk); h.add(P(sph(0.2), sk, [0, 0, 0]), P(sph(0.21, 12, 8, 0, PI * 2, 0, PI / 2), 0xd8d8e0, [0, 0.02, 0]));
    [[0, 0.2, 0.05, 0x3fa0ff], [-0.12, 0.17, 0, 0xffd23a], [0.12, 0.17, 0, 0xff6fb5], [-0.08, 0.15, -0.14, 0x57d26b], [0.08, 0.15, -0.14, 0x3fa0ff]].forEach(([x, y, z, c]) => h.add(P(cyl(0.05, 0.05, 0.12, 8), c, [x, y, z], { r: [0, 0, PI / 2] })));
    h.add(P(new THREE.TorusGeometry(0.06, 0.012, 5, 10), 0x111111, [-0.08, 0.03, 0.19]), P(new THREE.TorusGeometry(0.06, 0.012, 5, 10), 0x111111, [0.08, 0.03, 0.19])); face(h);
  } },
  { name: 'SUIT', leg: 0x1a1a22, shoe: 0x0a0a0a, make(b, h, sk) {
    b.add(P(cyl(0.3, 0.32, 0.8, 12), 0x22222a, [0, 1.22, 0]), P(bx(0.16, 0.5, 0.04), 0xffffff, [0, 1.36, 0.29]), P(bx(0.07, 0.4, 0.05), 0xc81a2a, [0, 1.32, 0.31]));
    arms(b, 0x22222a, sk); h.add(P(sph(0.21), sk, [0, 0, 0]), P(sph(0.215, 12, 8, 0, PI * 2, 0, PI / 2.4), 0x1a1208, [0, 0.03, 0])); face(h);
  } },
  { name: 'JOGGER', leg: 0xf0c8a8, shoe: 0x3fd0ff, make(b, h, sk, r) {
    const t = pickOf([0xd8ff3a, 0xff6a2b, 0x3fd0ff], r);
    b.add(P(cyl(0.27, 0.3, 0.62, 12), t, [0, 1.3, 0]), P(cyl(0.3, 0.3, 0.28, 12), 0x1a1a1a, [0, 0.9, 0]));
    arms(b, sk, sk); h.add(P(sph(0.21), sk, [0, 0, 0]), P(sph(0.215, 12, 8, 0, PI * 2, 0, PI / 2.2), 0x6a3a1a, [0, 0.02, 0]), P(cyl(0.22, 0.22, 0.06, 14), t, [0, 0.1, 0])); face(h);
  } },
  { name: 'CLOWN', leg: 0xd83a3a, shoe: 0xd83a3a, make(b, h, sk) {
    b.add(P(cyl(0.34, 0.38, 0.8, 12), 0xffd23a, [0, 1.2, 0]));
    for (let i = 0; i < 8; i++) { const a = i * 0.8, y = 0.95 + (i % 4) * 0.16; b.add(P(sph(0.06, 6, 5), [0x3fa0ff, 0xd83a3a, 0x57d26b][i % 3], [Math.sin(a) * 0.36, y, Math.cos(a) * 0.36])); }
    b.add(P(new THREE.TorusGeometry(0.24, 0.06, 6, 14), 0xffffff, [0, 1.6, 0], { r: [PI / 2, 0, 0] }));
    arms(b, 0xffd23a, 0xffffff); h.add(P(sph(0.21), 0xfaf4ee, [0, 0, 0]), P(sph(0.06, 8, 6), 0xff2020, [0, -0.01, 0.22]));
    for (const [x, y] of [[-0.2, 0.08], [0.2, 0.08], [-0.14, 0.18], [0.14, 0.18]]) h.add(P(sph(0.1, 8, 6), x < 0 ? 0xff6a2b : 0x3fd0ff, [x, y, -0.04]));
    face(h, 0.2, 0.06);
  } },
  { name: 'BATHROBE', leg: 0xf0c8a8, shoe: 0x6a5a8a, make(b, h, sk) {
    b.add(P(cyl(0.32, 0.42, 1.0, 12), 0x8ab8e8, [0, 1.1, 0]), P(bx(0.5, 0.06, 0.08), 0x5a88b8, [0, 1.0, 0.36]));
    arms(b, 0x8ab8e8, sk); b.add(P(cyl(0.08, 0.07, 0.16, 10), 0xffffff, [0.42, 0.78, 0.06]));
    h.add(P(sph(0.21), sk, [0, 0, 0]), P(sph(0.12, 8, 6), 0x3a2a1a, [0.08, 0.17, 0.02]), P(sph(0.1, 8, 6), 0x3a2a1a, [-0.1, 0.16, -0.06])); face(h);
  } },
  { name: 'HUNTER', leg: 0x4a5a3a, shoe: 0x3a2a1a, make(b, h, sk) {
    b.add(P(cyl(0.33, 0.36, 0.8, 12), 0x5a6a3a, [0, 1.2, 0]), P(cyl(0.34, 0.37, 0.55, 12, 1, true), 0xff7a1a, [0, 1.25, 0]));
    arms(b, 0x5a6a3a, sk); h.add(P(sph(0.21), sk, [0, 0, 0]), P(sph(0.22, 12, 8, 0, PI * 2, 0, PI / 2), 0xff7a1a, [0, 0.03, 0]), P(sph(0.06, 6, 5), 0xff7a1a, [0, 0.25, 0]), P(sph(0.2, 10, 8, 0, PI * 2, PI / 2, PI / 2), 0x8a6a4a, [0, -0.04, 0.04])); face(h);
  } },
];

export default {
  id: 'nightshift', title: 'NIGHT SHIFT', color: '#8CFFC1', phoneBg: '#061410', music: 'bear', musicVol: 0.3,
  tagline: 'A gas station at 3 AM. Keep the customers happy. Spot the one that is not human.',
  tags: ['Horror', 'Whole crew together', '1 AM to 6 AM'],
  story: 'You are the night shift at the only gas station on Route 9. The fog is in, the radio is weird, and the customers keep coming: coffee, hot dogs, smokes, gas on pump 3. Keep them happy or the review tanks. But some of them are not people. They are wearing people. The cat knows. The cameras know. If you serve one, the lights go out.',
  how: ['Move with the stick. USE grabs things (coffee, hot dogs, smokes, ice, the key) and hands them over. Gas and lotto: USE at the register.', 'Hold KICK OUT on a customer to throw them out. Throw out a real person and the review drops.', 'Not human: the cat hisses, no shadow, weird money, the head turns all the way round. Stand at the camera desk: the cams show what they really are.', 'Serve one, or let one wait, and it hunts. Taken into the fog? Mash BANG to come back. Power out? The breaker is outside.'],
  phone: 'Stick: move.\nUSE: grab, hand over, ring up.\nHold KICK OUT: throw a customer out.',
  drinks: 'Throw out a real customer: drink 1. Get taken: drink 2. Serve something that is not human: drink 1. Employee of the Month hands out 2.',
  wins: 'Most points at 6 AM is Employee of the Month (if the store is still open).',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), LEN = Math.max(30, ctx.opt('nslen', 300)), AUTO = !!ctx.opt('nsauto', 1), BANGS = Math.max(1, ctx.opt('nsbang', 10));
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080a); scene.fog = new THREE.Fog(0x05080a, 30, 52);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 120); camera.layers.enable(1); scene.add(camera);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['ns-chime', 'kenney-interface/bong_001.ogg'], ['ns-grab', 'kenney-interface/drop_002.ogg'], ['ns-ring', 'kenney-interface/confirmation_002.ogg'], ['ns-kick', 'kenney-impact/impactSoft_heavy_004.ogg'], ['ns-out', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['ns-glitch', 'kenney-interface/glitch_002.ogg'], ['ns-bang', 'kenney-impact/impactGlass_heavy_001.ogg'], ['ns-hum', 'kenney-scifi/computerNoise_001.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.8) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the lights: a cold, buzzing store, two lamps over the pumps, and nothing else for miles -----
    const hemi = new THREE.HemisphereLight(0xcfe6f0, 0x1c2822, 0.5); scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xe8fff4, 0.7); dir.position.set(-4, 20, 8); scene.add(dir);
    // (three lamps do the work of six: every one of them costs every pixel on the screen. The pools on the floor do the rest)
    const tubes = [[-5.2, 1.9], [6, 2.4]].map(([x, z]) => { const l = new THREE.PointLight(0xf0fff4, 26, 16, 1.25); l.position.set(x, 5, z); scene.add(l); return l; });
    const lamps = [0].map(x => { const l = new THREE.PointLight(0xffc27a, 46, 19, 1.4); l.position.set(x, 5.2, -9.6); scene.add(l); return l; });
    const LIGHT = { hemi: 0.5, dir: 0.42, tube: 26, lamp: 46 };
    const huntLight = new THREE.PointLight(0xff2a1a, 0, 7, 1.4); huntLight.position.set(0, -20, 0); scene.add(huntLight); // (always there, so the light count never changes)

    // ----- the lot and the store: everything rigid is ONE baked mesh -----
    {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#c8d2c4' : '#e8eee2'; x.fillRect(i * 32, j * 32, 32, 32); }
      x.fillStyle = '#0000000c'; for (let k = 0; k < 60; k++) x.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(5.5, 3); tx.colorSpace = THREE.SRGBColorSpace;
      const f = new THREE.Mesh(keep(new THREE.PlaneGeometry(22, 11.6)), keep(new THREE.MeshStandardMaterial({ map: tx, color: 0x9fb2aa, roughness: 0.5 }))); f.rotation.x = -PI / 2; f.position.set(0, 0.01, 1.8); scene.add(f);
      const a = document.createElement('canvas'); a.width = a.height = 128; const y = a.getContext('2d'); y.fillStyle = '#1c2024'; y.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 500; k++) { y.fillStyle = Math.random() < 0.5 ? '#24292e' : '#15181b'; y.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
      const at = keep(new THREE.CanvasTexture(a)); at.wrapS = at.wrapT = THREE.RepeatWrapping; at.repeat.set(10, 10); at.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 90)), keep(new THREE.MeshStandardMaterial({ map: at, roughness: 0.95 }))); g.rotation.x = -PI / 2; g.position.set(0, 0, -20); scene.add(g);
    }
    const set = new THREE.Group(), add = (...m) => m.forEach(o => set.add(o));
    const box = (w, h, d, col, x, y, z, r) => add(P(bx(w, h, d), col, [x, y, z], r ? { r } : undefined));
    // walls: low at the back (the TV looks over them), full height at the sides, glass at the front
    box(22.4, 0.7, 0.3, 0x8a9a92, 0, 0.35, 7.65); box(0.3, 3.2, 11.8, 0xb8c4bc, -11.05, 1.6, 1.8); box(0.3, 3.2, 11.8, 0xb8c4bc, 11.05, 1.6, 1.8);
    box(10.1, 0.5, 0.3, 0x5a6a62, -6.15, 0.25, -4); box(10.1, 0.5, 0.3, 0x5a6a62, 6.15, 0.25, -4); box(22.4, 0.4, 0.34, 0xd84a3a, 0, 3.0, -4);
    for (const x of [-11, -8.5, -6, -3.5, -1.15, 1.15, 3.5, 6, 8.5, 11]) box(0.14, 2.8, 0.18, 0x3a4a44, x, 1.4, -4);
    box(22.4, 0.08, 0.6, 0xd84a3a, 0, 0.04, -4.2);
    // the shelves: two aisles of junk food in bright boxes
    const JUNK = [0xd83a3a, 0xffd23a, 0x3fa0ff, 0x57d26b, 0xff7a1a, 0xb07cff, 0xff6fb5];
    for (const z of [-1.2, 2.0]) {
      box(6, 1.5, 0.8, 0x9aa6a0, -5, 0.75, z); box(6.1, 0.06, 0.86, 0x6a7670, -5, 1.52, z);
      for (let i = 0; i < 14; i++) for (const s of [-1, 1]) box(0.32, 0.36, 0.12, JUNK[(i * 3 + (s > 0 ? 1 : 0) + (z > 0 ? 2 : 0)) % JUNK.length], -7.6 + i * 0.4 + (s > 0 ? 0.1 : 0), 0.4 + (i % 3) * 0.42, z + s * 0.42);
    }
    // the coolers along the left wall: glass doors lit from inside
    box(0.8, 2.4, 4.8, 0x2a3a3a, -10.6, 1.2, -1.2);
    // the coffee bar, with a pot on the burner
    box(3.4, 1.0, 0.7, 0x5a3a2a, -7.5, 0.5, 7.25); box(1.0, 0.9, 0.5, 0x222226, -7.5, 1.45, 7.3); add(P(cyl(0.16, 0.13, 0.3, 10), 0x2a1408, [-7.5, 1.15, 7.05]), P(cyl(0.18, 0.18, 0.05, 10), 0x111111, [-7.5, 1.31, 7.05]));
    for (let i = 0; i < 4; i++) add(P(cyl(0.07, 0.06, 0.18, 8), 0xffffff, [-8.8 + i * 0.22, 1.09, 7.3]));
    // the counter: register, the hot dog roller (they never stop turning), lotto, a tip jar
    box(6.3, 1.05, 1.0, 0xc84a3a, 6.75, 0.525, 2.9); box(6.4, 0.07, 1.1, 0xe8e0d0, 6.75, 1.08, 2.9);
    box(0.7, 0.4, 0.5, 0x2a2a2e, 4.6, 1.32, 3.05); box(0.5, 0.3, 0.05, 0x111111, 4.6, 1.65, 3.0, [-0.3, 0, 0]);
    box(0.9, 0.12, 0.6, 0x8a8a90, 8.8, 1.17, 3.0); for (let i = 0; i < 6; i++) add(P(cyl(0.05, 0.05, 0.7, 8), 0xc8603a, [8.8, 1.27, 2.78 + i * 0.09], { r: [0, 0, PI / 2] }));
    add(P(cyl(0.12, 0.12, 0.26, 10), 0xd8f0f0, [5.6, 1.24, 2.6]));
    box(1.2, 0.6, 0.1, 0xffd23a, 7.6, 1.42, 3.3);
    // behind the counter: smokes rack, key hook, the camera desk
    // (low and tilted at the TV: the tall rack it was hid whoever stood at it, and showed the TV its black back)
    box(3.2, 0.62, 0.55, 0x4a3226, 5.8, 0.31, 7.35); box(3.3, 0.05, 0.6, 0x2a1c14, 5.8, 0.66, 7.34, [0.3, 0, 0]);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) box(0.3, 0.1, 0.16, [0xd83a3a, 0xf2f2f2, 0x2a6ad8, 0xffd23a, 0x2f8a4a][(i + j * 2) % 5], 4.5 + i * 0.37, 0.79 - j * 0.055, 7.16 + j * 0.18, [0.3, 0, 0]);
    box(0.8, 0.62, 0.5, 0x4a3226, 8.2, 0.31, 7.38); box(0.7, 0.05, 0.42, 0x8a6a4a, 8.2, 0.66, 7.36, [0.3, 0, 0]); add(P(bx(0.16, 0.05, 0.28), 0xff7a1a, [8.14, 0.73, 7.38], { r: [0.3, 0.2, 0] }), P(bx(0.07, 0.05, 0.18), 0xffd23a, [8.24, 0.74, 7.2], { r: [0.3, 0.2, 0] }));
    box(0.7, 0.9, 1.8, 0x4a4a52, 10.65, 0.45, 6.3); box(0.5, 0.5, 0.7, 0x222226, 10.65, 1.15, 6.3);
    // a mop bucket, the "WET FLOOR" sign, a bin by the door
    add(P(new THREE.ConeGeometry(0.3, 0.8, 4), 0xffd23a, [-1.6, 0.4, -2.2]), P(cyl(0.25, 0.22, 0.5, 10), 0x3a4a5a, [1.8, 0.25, -3.4]));
    // what makes it a gas station: mats and old spills, a slush machine, magazines, water jugs, a freezer, an ATM, posters
    const flat = (w, d, col, x, z, r = 0) => box(w, 0.012, d, col, x, 0.022, z, [0, r, 0]);
    flat(2.6, 1.3, 0x3a4640, 0, -3.1); flat(2.3, 1.0, 0x55645c, 0, -3.1); flat(6.2, 0.5, 0xe8c83a, 6.75, 1.95); for (let i = 0; i < 9; i++) flat(0.28, 0.5, 0x2a2a2a, 4 + i * 0.7, 1.95, 0.5);
    flat(5.6, 1.5, 0x2f3a36, 6.6, 4.9); add(P(cyl(0.55, 0.55, 0.012, 14), 0xa8b4a4, [-2.0, 0.022, 4.6]), P(cyl(0.34, 0.34, 0.012, 12), 0xa8b4a4, [-1.3, 0.022, 5.2]), P(cyl(0.42, 0.42, 0.012, 12), 0x8a5a3a, [-7.0, 0.022, 6.2]));
    box(1.5, 1.0, 0.6, 0x5a3a2a, -4.6, 0.5, 7.25); for (const [x, col] of [[-4.95, 0xff3a6a], [-4.3, 0x3aa0ff]]) { box(0.55, 0.75, 0.5, col, x, 1.45, 7.25); box(0.6, 0.12, 0.55, 0x222226, x, 1.88, 7.25); box(0.12, 0.12, 0.14, 0x222226, x, 1.12, 6.95); }
    box(3.0, 0.5, 0.45, 0x6a7670, -6.6, 0.25, -3.62); box(3.0, 0.9, 0.12, 0x6a7670, -6.6, 0.9, -3.74); for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) box(0.27, 0.36, 0.05, JUNK[(i * 5 + j * 3) % 7], -7.88 + i * 0.32, 0.72 + j * 0.42, -3.62 + j * -0.03, [-0.25, 0, 0]);
    for (let i = 0; i < 5; i++) for (let j = 0; j < (i % 2 ? 2 : 3); j++) add(P(cyl(0.17, 0.17, 0.34, 10), 0x9ad4f0, [5.4 + i * 0.4, 0.2 + j * 0.38, -3.6]), P(cyl(0.07, 0.07, 0.06, 8), 0x2a6ad8, [5.4 + i * 0.4, 0.4 + j * 0.38, -3.6]));
    box(1.0, 1.7, 0.6, 0x2a4ab8, 9.6, 0.85, -3.5); box(0.6, 0.4, 0.05, 0x9ad4ff, 9.6, 1.25, -3.18); box(0.5, 0.08, 0.2, 0xd8d8d8, 9.6, 0.9, -3.15); box(1.02, 0.22, 0.62, 0xffd23a, 9.6, 1.62, -3.5);
    box(0.7, 0.85, 2.6, 0xf0f4f4, -10.55, 0.43, 3.6); box(0.66, 0.05, 2.5, 0xa8dcec, -10.55, 0.88, 3.6); for (let i = 0; i < 7; i++) box(0.4, 0.08, 0.24, JUNK[(i * 2) % 7], -10.55, 0.92, 2.6 + i * 0.33);
    for (const [x, z, w, col, c2] of [[-10.88, 5.9, 1.1, 0xff6fb5, 0xffffff], [10.88, -1.6, 1.2, 0xffd23a, 0xd83a3a], [10.88, 0.2, 1.0, 0x3fa0ff, 0xffffff], [10.88, 3.6, 1.1, 0x57d26b, 0x173a22]]) { const t = x < 0 ? 0.03 : -0.03; box(0.04, 1.4, w, col, x, 2.0, z); box(0.05, 0.5, w * 0.7, c2, x + t, 2.15, z); box(0.05, 0.12, w * 0.8, c2, x + t, 1.6, z); }
    box(0.5, 0.45, 0.5, 0xe8c83a, -3.0, 0.23, 7.1); add(P(cyl(0.02, 0.02, 1.5, 5), 0xb08a5a, [-2.9, 0.9, 7.2], { r: [0.12, 0, 0.12] }));
    // outside: the ice chest, the breaker box, the pumps, two lamp posts, the price sign, the road
    box(1.4, 0.9, 0.9, 0xf2f6fa, 3.6, 0.45, -4.8); box(1.42, 0.2, 0.92, 0x2a6ad8, 3.6, 0.6, -4.8);
    box(0.9, 1.1, 0.25, 0x6a7276, -9.5, 1.4, -4.3); box(0.2, 0.5, 0.05, 0xffd23a, -9.5, 1.4, -4.45, [0, 0, 0.5]);
    for (const [i, x] of PUMPS.entries()) {
      box(1.4, 0.2, 1, 0xd8d8d0, x, 0.1, -10); box(0.6, 1.5, 0.4, [0xd84a3a, 0xd84a3a, 0x2a6ad8, 0x2a6ad8][i], x, 0.95, -10); box(0.46, 0.34, 0.05, 0x111111, x, 1.35, -9.78);
      add(P(cyl(0.18, 0.18, 0.05, 12), 0xffffff, [x, 1.8, -10], { r: [PI / 2, 0, 0] }));
    }
    for (const x of [-7.2, 7.2]) { box(0.2, 4.6, 0.2, 0x3a3a3a, x, 2.3, -12.2); box(0.5, 0.2, 1.6, 0x3a3a3a, x, 4.6, -11.5); }
    box(0.3, 7, 0.3, 0x3a3a3a, -12, 3.5, -12); box(3.4, 2.2, 0.3, 0x1a2a24, -12, 7.6, -12);
    for (let i = 0; i < 18; i++) box(1.6, 0.03, 0.18, 0xd8c84a, -34 + i * 4, 0.02, -17);
    bake(set, [], { shadows: false }); scene.add(set);
    // what glows: the tubes on the ceiling, the cooler doors, the sign, the pump screens, the EXIT sign (red, stays on in the dark)
    const glowM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })), glow = new THREE.Group();
    const gbox = (w, h, d, col, x, y, z) => glow.add(P(bx(w, h, d), col, [x, y, z]));
    for (const z of [-3.2, -2.0, -0.8, 0.4]) gbox(0.05, 0.62, 1.0, 0xdff8ff, -10.18, 1.3, z);
    for (const x of [-8.5, -3, 3, 8.5]) gbox(0.36, 0.22, 0.02, 0x8cffc1, x, 1.35, -9.75);
    gbox(3.0, 0.5, 0.02, 0xff5a3a, -12, 8.2, -11.82); gbox(3.0, 0.3, 0.02, 0xffd23a, -12, 7.6, -11.82); gbox(3.0, 0.3, 0.02, 0x8cffc1, -12, 7.0, -11.82);
    for (const x of [-7.2, 7.2]) gbox(0.4, 0.04, 1.0, 0xfff2c8, x, 4.49, -11.2);
    bake(glow, [], { shadows: false }); glow.children.forEach(m => { if (m.userData.baked) m.material = glowM; }); scene.add(glow);
    const exitS = new THREE.Mesh(keep(bx(0.9, 0.3, 0.05)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a }))); exitS.position.set(0, 3.45, -4); scene.add(exitS);
    // the glass front and the sliding doors
    const glassM = keep(new THREE.MeshStandardMaterial({ color: 0x9ad8d0, transparent: true, opacity: 0.13, roughness: 0.05, depthWrite: false }));
    const glass = new THREE.Mesh(keep(new THREE.PlaneGeometry(22, 2.3)), glassM); glass.position.set(0, 1.65, -4.02); scene.add(glass);
    const doors = [-1, 1].map(s => { const d = new THREE.Mesh(keep(bx(1.1, 2.6, 0.06)), keep(new THREE.MeshStandardMaterial({ color: 0xbfe8e0, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false }))); d.position.set(s * 0.55, 1.3, -3.9); scene.add(d); return d; });
    // pools of light on the ground under the lamps (cheap, and sell the dark around them)
    const soft = glowTex(keep);
    const lotPools = poolsOf(keep, [[-7, -10.6, 6.5, 5, 0xffb45a, 0.5], [7, -10.6, 6.5, 5, 0xffb45a, 0.5], [0, -6.2, 4.5, 2.4, 0x9affd8, 0.3], [-12, -11.4, 3.2, 1.6, 0xff6a4a, 0.4]], { y: 0.03, tex: soft }); scene.add(lotPools);
    const tubePools = poolsOf(keep, [[-5, 0.4, 5.4, 1.7, 0xc8f4e4, 0.1], [-5, 4.6, 5.6, 2.4, 0xc8f4e4, 0.12], [2.2, -1.2, 3.4, 3, 0xc8f4e4, 0.12], [6.8, 5.2, 4.4, 2, 0xffe2b0, 0.16], [-9.3, -1.2, 1.5, 2.6, 0x9fe8ff, 0.22]], { y: 0.03, tex: soft }); scene.add(tubePools);
    // the fog, rolling past the pumps (and closer, whenever something in it is awake)
    const FOGN = 15, fogP = softPuffs(FOGN, keep, { detail: 8, soft: 1.3, fog: false }), fogAt = Array.from({ length: FOGN }, (_, i) => ({ x: -24 + i * 48 / FOGN + Math.random() * 2, z: -14 - (i % 3) * 3.4 - Math.random() * 1.5, s: 3.6 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.4 }));
    fogP.mesh.layers.set(1); scene.add(fogP.mesh); let fogK = 0;
    // light thrown on the ground: a torch when it is dark, the headlights of whoever just pulled in (one draw call)
    const GLOWS = 11, glowI = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), GLOWS);
    glowI.frustumCulled = false; glowI.renderOrder = 2; glowI.layers.set(1); for (let i = 0; i < GLOWS; i++) glowI.setColorAt(i, new THREE.Color(0)); scene.add(glowI);
    // the signs: one picture, one draw call; how bright each is sits in its corners' colours
    const SK = Object.keys(SIGNS), signCol = new Float32Array(SK.length * 16), signOn = SK.map(() => 0);
    const signs = (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'), pos = [], uv = [], ix = []; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      SK.forEach((k, i) => {
        const [word, X, Y, Z, w] = SIGNS[k], cx = (i % 2) * 256, cy = (i >> 1) * 128, pw = Math.min(248, w * 98), h = 0.62;
        x.fillStyle = '#07130e'; x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.beginPath(); x.roundRect(cx + 128 - pw / 2 + 4, cy + 34, pw - 8, 60, 14); x.fill(); x.stroke();
        x.fillStyle = '#ffffff'; x.font = '800 40px Oxanium, system-ui, sans-serif'; x.fillText(word, cx + 128, cy + 66, pw - 34);
        const hw = pw / 98 / 2, s = Math.sin(0.85), q = Math.cos(0.85); // leaning back at the TV's angle
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(X + a * hw, Y + b * h / 2 * q, Z - b * h / 2 * s); uv.push((cx + 128 + a * pw / 2) / 512, 1 - (cy + 64 - b * 32) / 512); }
        ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      });
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(signCol, 4)); g.setIndex(ix);
      const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }))); m.renderOrder = 6; m.frustumCulled = false; m.layers.set(1); scene.add(m); return m;
    })();

    // ----- the store cat: black, on the counter, knows things -----
    const cat = { x: 6.95, z: 2.75, hiss: 0, at: null, g: new THREE.Group(), head: new THREE.Group(), tail: new THREE.Group() };
    cat.g.add(P(new THREE.CapsuleGeometry(0.16, 0.36, 4, 10), 0x16161a, [0, 0.22, 0], { r: [0, 0, PI / 2] }));
    for (const s of [-1, 1]) for (const f of [-1, 1]) cat.g.add(P(cyl(0.04, 0.035, 0.2, 6), 0x16161a, [f * 0.2, 0.08, s * 0.08]));
    cat.head.add(P(sph(0.15, 10, 8), 0x16161a, [0, 0, 0]), P(new THREE.ConeGeometry(0.06, 0.12, 4), 0x16161a, [-0.08, 0.14, 0]), P(new THREE.ConeGeometry(0.06, 0.12, 4), 0x16161a, [0.08, 0.14, 0]), P(sph(0.035, 6, 5), 0xd8f25a, [-0.06, 0.03, 0.12]), P(sph(0.035, 6, 5), 0xd8f25a, [0.06, 0.03, 0.12]));
    cat.head.position.set(0.32, 0.38, 0); cat.head.rotation.y = PI / 2; cat.g.add(cat.head);
    cat.tail.add(P(cyl(0.03, 0.025, 0.5, 6), 0x16161a, [0, 0.25, 0])); cat.tail.position.set(-0.3, 0.28, 0); cat.tail.rotation.z = 0.6; cat.g.add(cat.tail);
    bake(cat.g, [cat.head, cat.tail], { shadows: false }); cat.g.position.set(cat.x, 1.11, cat.z); cat.g.rotation.y = PI; scene.add(cat.g);

    // ----- the blobs under everybody's feet (one draw call). Mimics get none. -----
    const BLOBS = 52, blobs = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.42, 18)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })), BLOBS);
    blobs.frustumCulled = false; scene.add(blobs);
    const RINGS = 18, rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.44, 0.56, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })), RINGS);
    rings.frustumCulled = false; for (let i = 0; i < RINGS; i++) rings.setColorAt(i, new THREE.Color(0xffffff)); scene.add(rings);
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(-PI / 2, 0, 0), _flatQ = new THREE.Quaternion().setFromEuler(_e);
    // the ring that fills while someone holds KICK OUT
    const kickM = keep(new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    const kickRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.62, 0.8, 32, 1, 0, PI * 2)), kickM); kickRing.rotation.x = -PI / 2; kickRing.visible = false; scene.add(kickRing);

    // ----- things you carry -----
    const ITEM_MESH = {
      coffee: () => Gp(P(cyl(0.09, 0.07, 0.22, 10), 0xffffff, [0, 0, 0]), P(cyl(0.095, 0.095, 0.03, 10), 0x5a3a22, [0, 0.12, 0]), P(cyl(0.092, 0.08, 0.07, 10), 0xc8603a, [0, -0.02, 0])),
      hotdog: () => Gp(P(new THREE.CapsuleGeometry(0.06, 0.24, 3, 8), 0xe0b070, [0, 0, 0], { r: [0, 0, PI / 2] }), P(new THREE.CapsuleGeometry(0.035, 0.3, 3, 6), 0xb5452c, [0, 0.04, 0], { r: [0, 0, PI / 2] })),
      smokes: () => Gp(P(bx(0.16, 0.22, 0.06), 0xffffff, [0, 0, 0]), P(bx(0.165, 0.09, 0.065), 0xd83a3a, [0, 0.07, 0])),
      ice: () => Gp(P(bx(0.3, 0.4, 0.18), 0xcfe8ff, [0, -0.05, 0]), P(bx(0.31, 0.08, 0.19), 0x2a6ad8, [0, 0.05, 0])),
      key: () => Gp(P(bx(0.05, 0.16, 0.02), 0xd8c84a, [0, 0, 0]), P(bx(0.16, 0.3, 0.04), 0xff7a1a, [0, -0.2, 0])),
    };
    const itemMesh = k => { const g = ITEM_MESH[k](); bake(g, [], { shadows: false }); return g; };

    // ----- the crew -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(0.92);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.y = ch.height + 0.45; tag.layers.set(1); ch.root.add(tag);
      // a name badge and a little cap: you work here
      const cap = new THREE.Mesh(keep(new THREE.BoxGeometry(0.24, 0.14, 0.03)), keep(new THREE.MeshBasicMaterial({ color: 0x8cffc1 }))); cap.position.set(0.12, ch.hip + 0.52, 0.27); ch.body.add(cap);
      const torch = new THREE.Mesh(keep(new THREE.ConeGeometry(1.1, 4.4, 16, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xfff4c8, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
      torch.rotation.x = -PI / 2 - 0.2; torch.position.set(0, 1.0, 2.3); torch.visible = false; ch.root.add(torch);
      scene.add(ch.root);
      const x = 4.2 + (i % 4) * 1.6, z = 4.6 + Math.floor(i / 4) * 1.4;
      return { seat, i, ch, tag, torch, x, z, h: PI, vx: 0, vz: 0, hold: null, held: null, pour: 0, buf: 0, kick: 0, kickOn: null, kickLock: false, msgT: 3, wanted: null, spots: 0, brk: 0, stun: 0, taken: null, score: 0, served: 0, caught: 0, wrong: 0, fed: 0, takenN: 0, shoo: 0, ui: '', uiT: 0, bot: { path: null, pT: 0, goal: null, job: null, know: new Set(), bangT: 0, wob: rnd() * 6, think: 0 } };
    });

    // ----- customers -----
    const C = [];
    let custId = 0, mimicN = 0, sinceMimic = 0, doppelFor = null, doppelT = 0, lastDoppel = false;
    const glitchM = keep(new THREE.MeshBasicMaterial({ color: 0xff2030 }));
    function trueForm() { // what a mimic really is: three metres of something folded up very small
      const g = new THREE.Group(), dark = 0x8f8a86, rib = 0x4a4048;
      for (const s of [-1, 1]) g.add(P(cyl(0.05, 0.04, 1.2, 6), dark, [s * 0.18, 0.55, -0.15], { r: [0.4, 0, s * 0.08] }), P(cyl(0.045, 0.03, 1.0, 6), dark, [s * 0.18, 1.35, 0.05], { r: [-0.6, 0, s * 0.05] }));
      g.add(P(new THREE.CapsuleGeometry(0.22, 1.3, 4, 10), rib, [0, 2.2, 0], { s: [1, 1, 0.7] }), ...[0, 1, 2, 3, 4].map(i => P(bx(0.4 - i * 0.03, 0.045, 0.06), dark, [0, 2.7 - i * 0.2, 0.15])));
      for (const s of [-1, 1]) g.add(P(cyl(0.05, 0.035, 2.2, 6), dark, [s * 0.42, 1.75, 0.1], { r: [0.15, 0, s * 0.18] }), P(cyl(0.012, 0.008, 0.35, 4), dark, [s * 0.62, 0.62, 0.2], { r: [0.4, 0, s * 0.5] }));
      g.add(P(sph(0.26, 12, 10), 0xd8d4c8, [0, 3.15, 0.05], { s: [0.75, 1.3, 0.8] }), P(bx(0.26, 0.04, 0.05), 0x000000, [0, 2.98, 0.24]));
      bake(g, [], { shadows: false });
      const eyes = new THREE.Group(); for (const [x, y] of [[-0.08, 3.22], [0.08, 3.22], [-0.05, 3.34], [0.05, 3.34], [0, 3.1]]) eyes.add(P(sph(0.065, 6, 5), 0xff2030, [x, y, 0.25])); bake(eyes, [], { shadows: false }); eyes.children.forEach(m => { if (m.userData.baked) m.material = glitchM; });
      g.add(eyes); g.traverse(o => o.layers.set(2)); return g;
    }
    const layerAll = (g, on) => g.traverse(o => { if (on) o.layers.enable(0); else o.layers.disable(0); });
    function makePerson(look, mimic) { // (a real person's head never turns by itself: it is baked into the body, a draw call less each)
      const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); head.position.y = 1.66; body.add(head); root.add(body);
      const sk = pickOf(SKINS, rnd);
      const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.15, 0.86, 0); p.add(P(cyl(0.11, 0.1, 0.8, 8), look.leg, [0, -0.42, 0]), P(bx(0.17, 0.1, 0.3), look.shoe, [0, -0.82, 0.05])); root.add(p); bake(p, [], { shadows: false }); return p; });
      look.make(body, head, sk, rnd); bake(body, mimic ? [head] : [], { shadows: false });
      return { root, body, head: mimic ? head : null, legs };
    }
    // spawn a customer. o: { mimic, want: [...], look, tells: [...], at: 'slot'|'door'|'fog', slot, doppel: seat }
    function spawn(o = {}) {
      const hour = T / LEN, mimic = !!o.mimic || !!o.doppel;
      const c = { id: ++custId, mimic, doppel: o.doppel || null, st: 'in', t: 0, x: 0, z: -20, h: 0, path: [], speed: 2.6, slot: -1, wait: 0, patience: 0, pmax: 0, want: [], done: [], tells: new Set(), pay: '', line: '', car: null, onFoot: false, twist: 0, flick: 0, glitchT: 2 + rnd() * 4, hunt: null, drag: null, kickedBy: null, servedT: 0, el: null, gone: false, born: T };
      if (o.doppel) {
        const ch = ctx.makeChar(o.doppel.spec, { shadows: false }); ch.root.scale.setScalar(0.92); c.ch = ch; c.root = ch.root; c.head = null;
        const tag = ctx.nameTag(o.doppel.name, ctx.color(o.doppel), { scale: 1.5 }); tag.position.y = ch.height + 0.45; tag.layers.set(1); ch.root.add(tag); c.tag = tag;
        c.want = ['job']; c.line = 'LET ME BEHIND THE COUNTER'; c.pay = 'MY OWN FACE'; ['cat', 'shadow'].forEach(k => c.tells.add(k)); c.roam = o.roam ?? AUTO; c.talkT = 7; c.roamT = 2.5;
      } else {
        const look = LOOKS[o.look ?? Math.floor(rnd() * LOOKS.length)], pp = makePerson(look, mimic); Object.assign(c, pp, { look: look.name });
        const k = Math.min(2, 1 + (hour > 0.4 ? 1 : 0) + (rnd() < 0.25 ? 1 : 0));
        c.want = o.want ? o.want.slice() : Array.from({ length: k === 2 && rnd() < 0.5 ? 2 : 1 }, () => pickOf(WANTS, rnd)).filter((v, i, a) => a.indexOf(v) === i);
        if (mimic) {
          const all = ['cat', 'shadow', 'pay', 'twist', 'glitch', 'line', 'walk'], nT = o.tells ? 0 : hour < 0.6 ? 3 : 2; // the night gets harder: fewer tells after 4 AM
          (o.tells || all.sort(() => rnd() - 0.5).slice(0, nT)).forEach(t => c.tells.add(t));
          if (!o.tells && !c.tells.has('cat') && !c.tells.has('shadow')) c.tells.add(rnd() < 0.5 ? 'cat' : 'shadow');
        }
        c.line = (mimic && c.tells.has('line') ? pickOf(WRONG[c.want[0]], rnd) : pickOf(LINES[c.want[0]], rnd));
        c.pay = mimic && c.tells.has('pay') ? pickOf(BAD_PAY, rnd) : pickOf(PAYS, rnd);
      }
      c.done = c.want.map(() => false);
      if (mimic) {
        c.form = trueForm(); c.form.visible = true; c.root.add(c.form); c.form.scale.setScalar(0.62); mimicN++; sinceMimic = 0;
        c.eyes = new THREE.Group(); for (const s of [-1, 1]) c.eyes.add(P(sph(0.045, 6, 5), 0xff2030, [s * 0.08, 0.04, 0.215])); bake(c.eyes, [], { shadows: false }); c.eyes.children.forEach(m => { if (m.userData.baked) m.material = glitchM; }); c.eyes.visible = false;
        if (c.head) c.head.add(c.eyes); else { c.eyes.position.set(0, c.ch.hip + 1.0, 0); c.ch.body.add(c.eyes); }
      }
      c.pmax = c.patience = o.doppel ? 30 : (mimic ? 34 : 42) * (n === 1 ? 1.5 : n === 2 ? 1.2 : 1) - hour * 8;
      // how they get here: a car to a pump, or on foot out of the fog (mimics always walk)
      const at = o.at || 'auto';
      if (at === 'slot') { const s = o.slot ?? freeSlot(); c.slot = s; const S = SLOTS[s]; c.x = S.x; c.z = S.z; c.st = 'wait'; c.h = 0; }
      else if (at === 'door') { c.x = DI.x; c.z = DI.z; goIn(c); }
      else if (!mimic && (o.car || rnd() < 0.75)) { // a car
        const pump = PUMPS.findIndex((x, i) => !C.some(o => o.car && o.car.pump === i && !o.gone)); if (pump >= 0) { c.car = makeCar(pump); c.st = 'drive'; } else { c.onFoot = true; c.x = (rnd() - 0.5) * 16; c.z = -18; c.path = [[c.x * 0.4, -12], [DO.x, DO.z], [DI.x, DI.z]]; c.st = 'walk'; }
      } else { c.onFoot = true; c.x = (rnd() - 0.5) * 18; c.z = -18.5; c.path = [[c.x * 0.3, -13], [DO.x, DO.z], [DI.x, DI.z]]; c.st = 'walk'; }
      if (c.st === 'walk' && at !== 'door') c.next = 'inside'; // through the door already: keep where goIn() sent them
      if (o.doppel) c.speed = 2.4;
      // the bubble over their head
      c.el = document.createElement('div'); c.el.className = 'ns-bub' + (o.doppel ? ' dop' : '');
      c.el.innerHTML = `<b></b><i></i><u></u><s><em></em></s>`; bubs.appendChild(c.el); c.bq = { b: c.el.querySelector('b'), i: c.el.querySelector('i'), u: c.el.querySelector('u'), em: c.el.querySelector('em') };
      fillBubble(c);
      scene.add(c.root); C.push(c); return c;
    }
    function fillBubble(c) {
      c.bq.b.innerHTML = c.want.map((w, i) => `<span class="${c.done[i] ? 'ok' : ''}">${w === 'job' ? 'I WORK HERE' : w === 'gas' ? (c.line.match(/\$\d+ ON PUMP \d/) || ['GAS'])[0] : ITEMS[w].label}</span>`).join('');
      c.bq.i.textContent = c.want[0] === 'gas' && /PUMP/.test(c.line) ? (c.mimic && c.tells.has('line') ? 'THE PUMP WITH NO CAR' : 'AND A RECEIPT') : c.line;
      c.bq.u.textContent = 'PAYS WITH: ' + c.pay;
    }
    function makeCar(pump) {
      const col = pickOf([0x8a2a2a, 0x2a4a8a, 0x3a3a3a, 0xd8d8d0, 0x2a5a3a, 0x6a5a3a, 0x8a8a92], rnd), g = new THREE.Group();
      g.add(P(bx(3.8, 0.7, 1.8), col, [0, 0.6, 0]), P(bx(2.0, 0.6, 1.6), col, [-0.2, 1.2, 0]), P(bx(1.9, 0.45, 1.62), 0x1a2a3a, [-0.2, 1.2, 0]));
      for (const [x, z] of [[-1.2, -0.85], [1.2, -0.85], [-1.2, 0.85], [1.2, 0.85]]) g.add(P(cyl(0.34, 0.34, 0.25, 12), 0x111111, [x, 0.34, z], { r: [PI / 2, 0, 0] }));
      for (const z of [-0.6, 0.6]) g.add(P(bx(0.06, 0.16, 0.32), 0xfff8d0, [1.91, 0.7, z]), P(bx(0.06, 0.14, 0.3), 0xd82a2a, [-1.91, 0.7, z]));
      bake(g, [], { shadows: false }); const side = PUMPS[pump] < 0 ? -1 : 1;
      g.position.set(side * 24, 0, -14.5); scene.add(g);
      return { g, pump, x: side * 24, z: -14.5, v: 0, tx: PUMPS[pump] + 0.2, tz: -8.1, st: 'in', side };
    }
    function goIn(c) { // inside: a free spot at the counter, or a look round the aisles
      const s = c.doppel ? -2 : freeSlot();
      if (s === -2) { c.path = [[3.0, 1.0], [3.0, 3.0], [3.0, 4.4], [6.6, 5.3]]; c.st = 'walk'; c.next = 'work'; return; }
      if (s >= 0) { c.slot = s; c.path = [[SLOTS[s].x, SLOTS[s].z]]; c.st = 'walk'; c.next = 'wait'; }
      else { const b = pickOf(BROWSE, rnd); c.path = b.map(p => [p[0] + (rnd() - 0.5) * 0.6, p[1] + (rnd() - 0.5) * 0.4]); c.st = 'walk'; c.next = 'browse'; c.browse = b; }
    }
    const freeSlot = () => SLOT_ORDER.find(i => !C.some(c => !c.gone && c.slot === i && (c.st === 'wait' || (c.st === 'walk' && c.next === 'wait')))) ?? -1;
    function leave(c, mood) { // back out the door, to the car or into the fog
      if (c.st === 'leave' || c.gone) return;
      if (c.st === 'drive') { c.st = 'leave'; c.car.st = 'out'; c.car.a = c.car.side > 0 ? PI : 0; c.path = []; c.root.visible = false; return; } // still in the car: just drives on
      c.st = 'leave'; c.mood = mood; c.slot = -1; c.fade = 1.8; c.el.classList.add(mood === 'happy' ? 'ok' : 'mad');
      c.path = [...(c.z > FRONT ? route(c.x, c.z, DI.x, DI.z) : []), [DO.x, DO.z], c.car ? [c.car.tx - 1.6, -7.2] : [c.x * 0.2 + (rnd() - 0.5) * 10, -20]]; c.speed = mood === 'storm' ? 4.2 : 2.8;
    }
    function drop(c) { c.gone = true; scene.remove(c.root); if (c.tag) { c.tag.material.map.dispose(); c.tag.material.dispose(); c.tag = null; } if (c.ch) c.ch.dispose(); // (a copy's name tag is freed here: out of the scene, nothing else found it)
      else c.root.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); if (c.el) c.el.remove(); c.el = null; }

    // ----- HUD -----
    hud.innerHTML = `<div class="ns-dark"></div><div class="ns-bubs"></div>
      <div class="ns-sign"><small>ROUTE 9 · FUEL &amp; FOOD · OPEN 24 HRS</small><b>NIGHT SHIFT</b></div>
      <div class="ns-clock"><b>1:00</b><i>AM</i></div>
      <div class="ns-rev"><small>TONIGHT'S REVIEW</small><span class="ns-stars">${'<i><em></em></i>'.repeat(5)}</span><b>3.0</b></div>
      <div class="ns-cam off"><div class="ns-camtop"><i></i><span>CAM 2 · REGISTER</span><em>REC</em></div><div class="ns-camv"></div><div class="ns-static"><b>NO SIGNAL</b><small>NOBODY IS WATCHING THE CAMS</small></div></div>
      <div class="ns-cat"><small>THE CAT</small><b>IS ASLEEP</b></div>
      <div class="ns-card"><small>TIME CARDS</small>${F.map(f => `<span style="--pc:${ctx.color(f.seat)}"><em>${f.seat.name}</em><i></i><b>0</b></span>`).join('')}</div>
      <div class="ns-radio"><b>KNTE 1290 AM</b><span><i></i></span></div>
      <div class="ns-say"></div><div class="ns-tell"></div><div class="ns-power"><b>POWER'S OUT</b><small>THE BREAKER IS OUTSIDE · HOLD USE ON IT</small></div><div class="ns-flash"></div>`;
    const el = { dark: hud.querySelector('.ns-dark'), clock: hud.querySelector('.ns-clock b'), clockBox: hud.querySelector('.ns-clock'), stars: [...hud.querySelectorAll('.ns-stars em')], rev: hud.querySelector('.ns-rev b'), cam: hud.querySelector('.ns-cam'), camv: hud.querySelector('.ns-camv'),
      cat: hud.querySelector('.ns-cat b'), catBox: hud.querySelector('.ns-cat'), card: [...hud.querySelectorAll('.ns-card span')], radio: hud.querySelector('.ns-radio i'), say: hud.querySelector('.ns-say'), tell: hud.querySelector('.ns-tell'), power: hud.querySelector('.ns-power'), flash: hud.querySelector('.ns-flash') };
    const bubs = hud.querySelector('.ns-bubs'), cardB = el.card.map(e => e.querySelector('b')), cardI = el.card.map(e => e.querySelector('i'));
    const txt = (e, v) => { v = String(v); if (e._v !== v) { e._v = v; e.textContent = v; } }; // (writing the same words again still makes the browser lay the page out)
    let hudW = 0, hudH = 0; const measure = () => { hudW = hud.clientWidth; hudH = hud.clientHeight; };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3.2; };
    let radioI = -1; const radio = t => { el.radio.textContent = t; el.radio.parentElement.classList.remove('roll'); void el.radio.offsetWidth; el.radio.parentElement.classList.add('roll'); };
    // ...and how you could have told: what gave the last one away, so the next one is easier to spot
    let tellT = 0; const teach = c => { el.tell.innerHTML = `<b>NOT HUMAN</b>${[...c.tells].map(k => `<span>${k === 'pay' ? 'PAID WITH ' + c.pay : TELL[k]}</span>`).join('')}`; el.tell.classList.add('on'); tellT = 4.2; };
    const flash = (k = 'red') => { el.flash.className = 'ns-flash ' + k; void el.flash.offsetWidth; el.flash.classList.add('on'); };

    // ----- the security camera: renders into a small picture, shows what the mimics really are -----
    const RT = keep(new THREE.WebGLRenderTarget(320, 180)); RT.texture.colorSpace = THREE.SRGBColorSpace;
    const ccCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.3, 40); ccCam.position.set(7.4, 4.3, 7.2); ccCam.lookAt(4.2, 1.1, -1.2); ccCam.layers.set(0); ccCam.layers.enable(2);
    const camQ = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: RT.texture, color: 0xb8ffcc, depthTest: false, depthWrite: false, fog: false, transparent: true })));
    camQ.renderOrder = 999; camQ.layers.set(1); camQ.visible = false; camera.add(camQ);
    const deskQ = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.62, 0.42)), keep(new THREE.MeshBasicMaterial({ map: RT.texture, color: 0x9affb8 }))); deskQ.position.set(10.28, 1.18, 6.3); deskQ.rotation.y = -PI / 2; deskQ.layers.set(1); scene.add(deskQ);
    function fitCam() { // put the picture exactly inside the HUD's frame
      const r = el.camv.getBoundingClientRect(), cr = ctx.canvas ? ctx.canvas.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
      if (!r.width || !cr.width) return;
      const d = 2, hh = d * Math.tan(camera.fov * PI / 360), hw = hh * camera.aspect;
      const nx = ((r.left + r.width / 2 - cr.left) / cr.width) * 2 - 1, ny = 1 - ((r.top + r.height / 2 - cr.top) / cr.height) * 2;
      camQ.position.set(nx * hw, ny * hh, -d); camQ.scale.set(r.width / cr.width * 2 * hw, r.height / cr.height * 2 * hh, 1);
    }
    let ccOn = false, ccT = 0, ccN = 0, inCC = false; // ten pictures a second at most, and never more than one frame in four (a slow TV must not draw the store twice every time)
    scene.onAfterRender = r => {
      if (inCC || !ccOn || ++ccN < 4 || ccT < 0.1) return; ccT = ccN = 0; inCC = true;
      const ar = r.info.autoReset; r.info.autoReset = false; const hid = [];
      for (const c of C) if (c.mimic && !c.gone) { const d = c.ch ? c.ch.body : c.body; if (d.visible) { d.visible = false; hid.push(d); } for (const l of c.legs || []) if (l.visible) { l.visible = false; hid.push(l); } c.form.scale.setScalar(1); }
      for (const c of C) if (!c.gone) { if (c.root.visible && c.z < FRONT - 1) { c.root.visible = false; hid.push(c.root); } if (c.car) { c.car.g.visible = false; hid.push(c.car.g); } } // (CAM 2 is about the register, not the lot)
      blobs.visible = false; rings.visible = false;
      // who works near the register is in the picture; the rest of the crew only cost it (a body is eight draws)
      const crew = F.filter(f => f.ch.root.visible).sort((a, b) => Math.hypot(a.x - 5.5, a.z - 3) - Math.hypot(b.x - 5.5, b.z - 3)).slice(2); for (const f of crew) f.ch.root.visible = false;
      try { r.setRenderTarget(RT); r.clear(); r.render(scene, ccCam); } finally { r.setRenderTarget(null); }
      for (const f of crew) f.ch.root.visible = true;
      for (const d of hid) d.visible = true; for (const c of C) if (c.mimic && !c.gone && c.st !== 'reveal' && c.st !== 'flee' && c.st !== 'hunt' && c.st !== 'drag') c.form.scale.setScalar(0.62);
      blobs.visible = true; rings.visible = true; r.info.autoReset = ar; inCC = false;
    };

    // ----- state -----
    let T = 0, phase = 'intro', pt = ctx.test ? 1 : 3.2, stars = 3, spawnT = 2.5, rush = [0.2, 0.7], rushN = 0, rushT = 0, signT = 0, beatT = 0, wanted = '', power = 1, outage = false, outageAt = [], hunting = 0, stare = 0, staredDone = false, lastDop = false, closedAt = '', doorT = 0, flick = 0, bigT = 0;
    const ANGRY = n === 1 ? 0.25 : n === 2 ? 0.35 : 0.45; // one pair of hands can't be everywhere
    let served = 0, angry = 0, caught = 0, wrongN = 0, takenN = 0, fedN = 0;
    if (AUTO) for (let h = 1; h < 5; h++) outageAt.push((h + 0.25 + rnd() * 0.5) / 5); // one power cut an hour from 2 AM
    const G = { scene, camera, done: false, results: [], headline: '', F, C, cat, ST, SLOTS, get phase() { return phase; }, get T() { return T; }, get stars() { return stars; }, get caught() { return caught; }, get served() { return served; }, get wrong() { return wrongN; }, get power() { return power; }, get outage() { return outage; }, get cams() { return ccOn; }, get hunting() { return hunting; }, get fed() { return fedN; } };

    const clockStr = () => { const m = Math.min(300, Math.floor(T / LEN * 300)), hh = 1 + Math.floor(m / 60), mm = m % 60; return hh >= 6 ? '6:00' : `${hh}:${String(mm).padStart(2, '0')}`; };
    function rate(d, why) { stars = Math.max(0, Math.min(5, stars + d)); el.rev.textContent = stars.toFixed(1); el.stars.forEach((e, i) => { e.style.width = Math.max(0, Math.min(1, stars - i)) * 100 + '%'; }); el.rev.parentElement.classList.toggle('low', stars < 1.5); if (d < 0) { el.rev.parentElement.classList.remove('hit'); void el.rev.offsetWidth; el.rev.parentElement.classList.add('hit'); } if (stars <= 0 && phase === 'shift') { closedAt = clockStr(); finish(true); } }
    rate(0);
    function screen(f) {
      if (f.taken) { const u = 'taken'; if (f.ui !== u) { f.ui = u; ctx.screen(f.seat, { kind: 'one', label: { label: 'BANG ON THE GLASS', sub: 'mash it: get back inside' } }); } return; }
      if (phase === 'over') return;
      const st = near(f), give = f.hold && taker(f), use = give ? 'HAND OVER' : st ? (st === ST.cams ? 'WATCHING' : st === ST.breaker ? (outage ? 'FIX THE POWER' : 'BREAKER: OK') : st === ST.reg ? 'RING UP' : st.label) : 'USE';
      const sub = give ? ITEMS[f.hold].label.toLowerCase() : st === ST.breaker && outage ? 'hold it' : st === ST.coffee ? 'stand still while it pours' : st ? '' : 'grab / hand over';
      const hint = f.hold ? `Holding: ${ITEMS[f.hold].label}` : 'Move';
      // KICK OUT says who it would throw out (never who the copy is: that is for the crew to work out)
      const at = hunterBy(f) ? 'hunt' : kickable(f), kl = at === 'hunt' ? 'FIGHT IT' : 'KICK OUT', ks = at === 'hunt' ? 'hold when it is close!' : at && at.look ? 'hold: the ' + at.look.toLowerCase() : 'hold: not human!';
      const u = use + '|' + sub + '|' + hint + '|' + kl + ks; if (u === f.ui) return; f.ui = u;
      ctx.screen(f.seat, { kind: 'stick', hint, buttons: [{ label: use, sub }, { label: kl, sub: ks }] });
    }

    // ----- helpers -----
    const near = f => { let b = null, bd = ST_R; for (const k in ST) { const s = ST[k], d = Math.hypot(f.x - s.x, f.z - s.z); if (d < bd) { bd = d; b = s; } } return b; }; // the nearest one
    const custs = () => C.filter(c => !c.gone);
    const taker = f => { // the nearest waiting customer who wants what you hold
      let best = null, bd = REACH; for (const c of C) { if (c.gone || c.st !== 'wait' && c.st !== 'work') continue; const i = c.want.findIndex((w, k) => w === f.hold && !c.done[k]); if (i < 0) continue; const d = Math.hypot(c.x - f.x, c.z - f.z); if (d < bd) { bd = d; best = c; } } return best;
    };
    const noKick = new Set(['leave', 'flee', 'reveal', 'drive', 'drag']);
    const hunterBy = f => hunting > 0 && C.some(c => !c.gone && c.st === 'hunt' && Math.hypot(c.x - f.x, c.z - f.z) < 6);
    const kickable = f => { // who KICK OUT is about. With something hunting close by, only that. Whoever it was a moment ago stays it while they are in reach
      const fight = hunterBy(f); let best = null, bd = 99;
      for (const c of C) { if (c.gone || noKick.has(c.st) || fight && c.st !== 'hunt') continue; const d = Math.hypot(c.x - f.x, c.z - f.z), stay = c === f.kickOn ? 0.9 : 0; if (d < (fight ? FIGHT : REACH) + stay && d - stay < bd) { bd = d - stay; best = c; } }
      return best;
    };
    function rectPush(o, r) {
      for (const R of RECTS) {
        const cx = Math.max(R.x0, Math.min(R.x1, o.x)), cz = Math.max(R.z0, Math.min(R.z1, o.z)), dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.z += dz * k; }
        else { const l = o.x - R.x0, rr = R.x1 - o.x, t = o.z - R.z0, b = R.z1 - o.z, m = Math.min(l, rr, t, b); if (m === l) o.x = R.x0 - r; else if (m === rr) o.x = R.x1 + r; else if (m === t) o.z = R.z0 - r; else o.z = R.z1 + r; }
      }
      o.x = Math.max(BOUND.x0, Math.min(BOUND.x1, o.x)); o.z = Math.max(BOUND.z0 - 10, Math.min(BOUND.z1, o.z));
    }
    const blockedAt = (x, z, r) => RECTS.some(R => x > R.x0 - r && x < R.x1 + r && z > R.z0 - r && z < R.z1 + r);
    const clear = (ax, az, bx2, bz) => { const d = Math.hypot(bx2 - ax, bz - az), k = Math.max(1, Math.ceil(d / 0.25)); for (let i = 1; i < k; i++) { const t = i / k; if (blockedAt(ax + (bx2 - ax) * t, az + (bz - az) * t, 0.3)) return false; } return true; };
    function route(x, z, tx, tz) { // a list of points from here to there, round the furniture
      if (clear(x, z, tx, tz)) return [[tx, tz]];
      const near1 = NODES.map((p, i) => [i, Math.hypot(p[0] - x, p[1] - z)]).filter(([i]) => clear(x, z, NODES[i][0], NODES[i][1])).sort((a, b) => a[1] - b[1]);
      const near2 = new Set(NODES.map((p, i) => i).filter(i => clear(NODES[i][0], NODES[i][1], tx, tz)));
      if (!near1.length || !near2.size) return [[tx, tz]];
      const s = near1[0][0], prev = new Map([[s, -1]]), q = [s]; let goal = -1;
      while (q.length) { const u = q.shift(); if (near2.has(u)) { goal = u; break; } for (const [a, b] of EDGES) { const v = a === u ? b : b === u ? a : -1; if (v >= 0 && !prev.has(v)) { prev.set(v, u); q.push(v); } } }
      if (goal < 0) return [[tx, tz]];
      const out = [[tx, tz]]; for (let u = goal; u >= 0; u = prev.get(u)) out.unshift(NODES[u]);
      while (out.length > 1 && clear(x, z, out[1][0], out[1][1])) out.shift(); // no walking back to a point behind you
      return out;
    }
    function steer(o, path, sp) { // walk a path; answers the wanted velocity, and true when the path is done
      while (path.length && Math.hypot(path[0][0] - o.x, path[0][1] - o.z) < 0.3) path.shift();
      if (!path.length) return [0, 0, true];
      const dx = path[0][0] - o.x, dz = path[0][1] - o.z, d = Math.hypot(dx, dz) || 1, s = path.length === 1 ? Math.min(sp, d * 3) : sp; return [dx / d * s, dz / d * s, false];
    }

    // ----- what the crew does -----
    function give(f, c) {
      const i = c.want.findIndex((w, k) => w === f.hold && !c.done[k]); if (i < 0) return;
      c.done[i] = true; f.hold = null; f.ch.hold(null); if (f.held) { f.held.traverse(o => o.isMesh && o.geometry.dispose()); f.held = null; }
      fillBubble(c); after(f, c);
    }
    function after(f, c) { // one of their wants done: a mimic you just fed turns; a person with everything leaves happy
      snd('ns-ring', 'ding', 0.6);
      if (c.mimic) { f.fed++; f.score -= 1; fedN++; rate(-0.3); say(`${f.seat.name} FED IT. IT ATE THE BAG TOO.`); tellCrew(f, 'THAT WAS NOT A CUSTOMER'); teach(c); hunt(c, f); return; }
      if (c.done.every(Boolean)) { const fast = T - c.servedT < 0 ? 0 : c.pmax - c.patience < 12; served++; f.served++; f.score += 1; rate((fast ? 0.2 : 0.13) * (5.5 - stars) / 2.5); say(pickOf(SAY.served(f.seat.name))); tellCrew(f, `${f.served} SERVED`); leave(c, 'happy'); }
      card();
    }
    function tellCrew(f, msg) { f.msgT = 3; ctx.status(f.seat, { msg }); } // a word in the phone's top bar; after three seconds it says what is wanted again
    function ring(f) { // the register: the longest-waiting person who wants gas or a lotto ticket
      const c = C.filter(c => !c.gone && c.st === 'wait' && c.want.some((w, k) => (w === 'gas' || w === 'lotto') && !c.done[k])).sort((a, b) => a.born - b.born)[0];
      if (!c) { tellCrew(f, 'NOBODY TO RING UP'); return false; }
      const i = c.want.findIndex((w, k) => (w === 'gas' || w === 'lotto') && !c.done[k]); c.done[i] = true; fillBubble(c); after(f, c); return true;
    }
    function dropHeld(f) { if (f.held) f.held.traverse(o => o.isMesh && o.geometry.dispose()); f.held = null; f.hold = null; f.ch.hold(null); }
    function grab(f, k) { if (f.hold === k) return; if (f.held) f.held.traverse(o => o.isMesh && o.geometry.dispose()); f.hold = k; f.held = itemMesh(k); f.ch.hold(f.held); snd('ns-grab', 'click', 0.5); ctx.vibrate(f.seat, 40); }
    function kick(f, c) {
      f.kick = 0; f.kickOn = null; f.kickLock = true; if (c.gone) return; // (let go before the next one: a thumb held a second too long threw out the customer behind)
      if (c.st === 'hunt') { shoo(c, f); return; }
      snd('ns-kick', 'thud', 0.8); ctx.vibrate(f.seat, 200);
      if (c.mimic) { caught++; f.caught++; f.score += 3; rate(0.25); reveal(c); say(pickOf(SAY.caught(f.seat.name))); teach(c); tellCrew(f, 'GOOD EYE');
        for (const o of F) if (o !== f && !o.taken && near(o) === ST.cams) { o.score += 1; o.spots++; tellCrew(o, 'SPOTTED ON CAMERA: +1'); } } // whoever watches the cameras has a hand in it
      else { wrongN++; f.wrong++; f.score -= 2; rate(-0.7); leave(c, 'storm'); c.el.querySelector('i').textContent = 'I\'M CALLING CORPORATE'; say(pickOf(SAY.wrong(f.seat.name))); tellCrew(f, 'THAT WAS A REAL PERSON'); flash('red'); }
      card();
    }
    function reveal(c) { // it unfolds out of the person it was wearing and runs
      c.st = 'reveal'; c.t = 0; c.slot = -1; c.el.classList.add('gone'); layerAll(c.form, true); snd('ns-out', 'thud', 0.9);
      ctx.tone({ type: 'sawtooth', f0: 1400, f1: 180, dur: 0.9, vol: 0.12 }); ctx.noise({ dur: 0.7, vol: 0.2, f: 3000 }); flash('red');
    }
    function hunt(c, f) {
      if (c.st === 'hunt' || c.gone) return; c.st = 'hunt'; c.t = 0; c.slot = -1; c.el.classList.add('gone'); hunting++;
      layerAll(c.form, true); c.form.scale.setScalar(1); c.hunt = { tgt: f && !f.taken ? f : null, path: [], pT: 0 }; c.speed = 6.3;
      say(pickOf(SAY.hunt)); ctx.banner('RUN', 'the lights are out. it is hunting.', 1.6); flash('red'); snd('ns-out', 'thud', 1);
      ctx.tone({ type: 'sawtooth', f0: 220, f1: 1600, dur: 1.1, vol: 0.14 }); F.forEach(o => ctx.vibrate(o.seat, 400));
    }
    function shoo(c, f) { hunting = Math.max(0, hunting - 1); c.st = 'flee'; c.t = 0; c.hunt = null; f.score += 2; caught++; f.caught++; rate(0.1); say(`${f.seat.name} DROVE IT OFF`); tellCrew(f, 'YOU DROVE IT OFF'); snd('ns-kick', 'thud', 1); card(); }
    function take(c, f) { // it got you
      hunting = Math.max(0, hunting - 1); c.st = 'drag'; c.t = 0; c.drag = f; c.hunt = null; c.speed = 8;
      f.taken = { t: 0, bangs: 0, st: 'drag' }; f.takenN++; takenN++; f.score -= 1; f.hold = null; f.ch.hold(null); f.kick = 0; f.kickOn = null; rate(-0.3);
      say(pickOf(SAY.taken(f.seat.name))); ctx.banner('TAKEN', `${f.seat.name} is in the fog`, 2); flash('black'); ctx.vibrate(f.seat, 900); screen(f); card();
      tellCrew(f, 'YOU ARE IN THE FOG');
      if (AUTO) { doppelFor = f.seat; doppelT = 4 + rnd() * 3; } // something will be back soon wearing your face
    }
    function backIn(f) { f.taken = null; f.x = DI.x; f.z = DI.z + 0.4; f.stun = 0.6; f.ui = ''; screen(f); say(pickOf(SAY.back(f.seat.name))); tellCrew(f, 'BACK INSIDE'); card(); }
    function powerCut() { if (outage) return; outage = true; snd('ns-out', 'thud', 0.7); ctx.tone({ type: 'sine', f0: 120, f1: 40, dur: 1.2, vol: 0.2 }); say('THE POWER WENT OUT'); el.power.classList.add('on'); F.forEach(f => { f.ui = ''; }); }
    function powerOn(f) { outage = false; el.power.classList.remove('on'); snd('ns-hum', 'ding', 0.6); if (f) { f.score += 1; say(`${f.seat.name} GOT THE POWER BACK`); tellCrew(f, 'POWER BACK'); } F.forEach(o => { o.ui = ''; }); card(); }
    function card() { el.card.forEach((e, i) => { const f = F[i]; txt(cardB[i], f.score); txt(cardI[i], f.taken ? 'IN THE FOG' : f.hold ? ITEMS[f.hold].label : ''); e.classList.toggle('gone', !!f.taken); }); }

    function finish(closed = false) {
      if (phase === 'over') return; phase = 'over'; pt = ctx.test ? 1.2 : 4;
      for (const c of C) if (!c.gone && c.st !== 'flee') { if (c.mimic) { if (c.st !== 'reveal') reveal(c); } else leave(c, 'happy'); }
      hunting = 0; outage = false; el.power.classList.remove('on'); el.tell.classList.remove('on');
      const best = Math.max(...F.map(f => f.score)), top = !closed && best > 0 ? F.filter(f => f.score === best) : [];
      for (const f of F) { if (f.taken) { f.x = DI.x; f.z = DI.z + 0.4; } f.taken = null; f.ch.st.move = top.includes(f) ? 'cheer' : 'sulk'; ctx.screen(f.seat, { kind: 'wait', title: closed ? 'CORPORATE CLOSED THE STORE' : '6 AM. THE SUN IS UP.', body: `${f.served} served · ${f.caught} not-humans thrown out${f.wrong ? ` · ${f.wrong} real people thrown out` : ''}${f.takenN ? ` · taken ${f.takenN}×` : ''}` }); }
      ctx.banner(closed ? 'CLOSED' : '6:00 AM', closed ? `corporate closed the store at ${closedAt} AM` : `the day shift is here. ${caught} things that were not human, thrown out.`, pt);
      txt(el.clock, closed ? closedAt : '6:00');
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(3, f.wrong + f.takenN * 2 + f.fed + (closed ? 1 : 0)), give: top.includes(f) ? 2 : 0, win: top.includes(f), note: `${f.score} pts · ${f.served} served · ${f.caught} caught${f.wrong ? ` · ${f.wrong} wrong` : ''}${f.takenN ? ` · taken ${f.takenN}×` : ''}` }));
      G.headline = closed ? `Corporate closed the store at ${closedAt} AM` : top.length ? `${top.map(f => f.seat.name).join(' & ')}: Employee of the Month. The day shift has questions.` : 'Nobody is Employee of the Month';
      if (!closed) sunrise = 0.001;
    }
    let sunrise = 0;

    // test hooks
    G.spawn = o => spawn(o);
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; f.stun = 0; f.bot.path = null; };
    G.give = (i, k) => grab(F[i], k);
    G.hunt = (c, i) => hunt(c, i == null ? null : F[i]);
    G.cut = () => powerCut();
    G.kickOut = (i, c) => kick(F[i], c);
    G.send = c => leave(c, 'happy');
    G.signs = () => Object.fromEntries(SK.map((k, i) => [k, signOn[i]]));
    G.stare = () => { stare = 5; };
    G.end = () => { if (phase === 'shift') T = LEN; };
    G.close = () => { stars = 0.05; rate(-1); };
    G.layout = fitCam; G._cc = { camQ, RT, ccCam, deskQ };

    F.forEach(f => { screen(f); ctx.status(f.seat, { msg: 'CLOCKED IN' }); });
    say(pickOf(SAY.start)); ctx.banner('NIGHT SHIFT', 'keep them happy. spot the ones that are not human.', ctx.test ? 0.8 : 3);

    // ----- bots -----
    function botThink(f, dt) {
      const B = f.bot, k = { x: 0, y: 0, use: false, usePress: false, kick: false };
      if (f.taken) { B.bangT -= dt; if (B.bangT <= 0 && f.taken.st === 'fog') { B.bangT = 0.25 + Math.random() * 0.35; k.usePress = true; } return k; }
      // what this bot has noticed
      for (const c of C) {
        if (c.gone || !c.mimic || B.know.has(c.id) || c.st === 'drive') continue; const d = Math.hypot(c.x - f.x, c.z - f.z); if (d > 7) continue;
        let p = 0; if (cat.at === c) p += 0.5; if (c.tells.has('shadow')) p += 0.06; if (c.tells.has('twist') && c.twist > 1.5) p += 0.4; if (c.tells.has('pay') && c.st === 'wait') p += 0.12; if (c.tells.has('line') && c.st === 'wait') p += 0.06; if (c.flick > 0) p += 0.8; if (ccOn) p += 0.35; if (stare > 0) p += 0.3; if (outage || hunting) p += 0.5;
        if (Math.random() < p * dt) B.know.add(c.id);
      }
      for (const c of C) if (!c.gone && !c.mimic && !B.know.has(c.id) && c.st === 'wait' && Math.random() < 0.004 * dt * (c.look === 'CLOWN' ? 3 : 1)) B.know.add(c.id); // sometimes a bot is just wrong
      B.think -= dt;
      const hunter = C.find(c => !c.gone && c.st === 'hunt' && c.hunt && c.hunt.tgt === f);
      let goal = null, act = null;
      if (hunter) { const dh = Math.hypot(hunter.x - f.x, hunter.z - f.z); k.target = hunter; if (dh < 2.4) { goal = null; act = 'kick'; } else { const away = NODES.map(p => [p, Math.hypot(p[0] - hunter.x, p[1] - hunter.z)]).sort((a, b) => b[1] - a[1])[0][0]; goal = away; } }
      else {
        const huntOther = C.find(c => !c.gone && c.st === 'hunt' && Math.hypot(c.x - f.x, c.z - f.z) < 6);
        const known = C.filter(c => !c.gone && B.know.has(c.id) && (c.st === 'wait' || c.st === 'browse' || c.st === 'work' || c.st === 'walk' && c.z > FRONT)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
        const brkBot = outage && F.filter(o => !o.taken && (o.seat.bot ? o.bot.job === 'breaker' : Math.hypot(o.x - ST.breaker.x, o.z - ST.breaker.z) < 3)).sort((a, b) => a.i - b.i)[0];
        if (huntOther) { goal = [huntOther.x, huntOther.z]; k.target = huntOther; if (Math.hypot(huntOther.x - f.x, huntOther.z - f.z) < 1.8) act = 'kick'; }
        else if (outage && (!brkBot || brkBot === f)) { B.job = 'breaker'; goal = [ST.breaker.x, ST.breaker.z]; if (near(f) === ST.breaker) act = 'use'; }
        else if (known) { B.job = 'kick'; goal = [known.x, known.z]; k.target = known; if (Math.hypot(known.x - f.x, known.z - f.z) < REACH - 0.15) act = 'kick'; }
        else {
          if (B.job === 'breaker' || B.job === 'kick') B.job = null;
          const camBot = F.filter(o => o.seat.bot && !o.taken).sort((a, b) => a.i - b.i)[0];
          const humansAtCams = F.some(o => !o.seat.bot && near(o) === ST.cams);
          if (n >= 3 && camBot === f && !humansAtCams && custs().some(c => c.st !== 'drive' && c.z > FRONT - 2)) { goal = [ST.cams.x, ST.cams.z]; }
          else {
            // serving: carry what someone wants, or go and get it
            if (f.hold) { const c = C.filter(c => !c.gone && (c.st === 'wait' || c.st === 'work') && !B.know.has(c.id) && c.want.some((w, i) => w === f.hold && !c.done[i])).sort((a, b) => a.born - b.born)[0]; if (c) { B.holdT = 0; goal = c.st === 'wait' ? [c.x, 4.1] : [c.x, c.z]; if (Math.hypot(c.x - f.x, c.z - f.z) < REACH - 0.25) act = 'use'; } else { goal = [6.6, 5.2]; if ((B.holdT = (B.holdT || 0) + dt) > 3) { B.holdT = 0; dropHeld(f); } } }
            else {
              const claimed = new Set(F.filter(o => o !== f && o.bot.job && o.bot.job.c).map(o => o.bot.job.c.id + ':' + o.bot.job.w));
              if (!B.job || !B.job.c || B.job.c.gone || B.job.c.st !== 'wait' || B.job.c.done[B.job.i]) {
                B.job = null;
                for (const c of C.filter(c => !c.gone && c.st === 'wait' && !c.doppel && !B.know.has(c.id)).sort((a, b) => a.born - b.born)) { const i = c.want.findIndex((w, k2) => !c.done[k2] && !claimed.has(c.id + ':' + w)); if (i >= 0) { B.job = { c, w: c.want[i], i }; break; } }
              }
              if (B.job) { const s = ST[ITEMS[B.job.w].st]; goal = [s.x, s.z]; if (near(f) === s) act = 'use'; }
              else goal = [5 + (f.i % 4) * 1.4, 5.2 + Math.floor(f.i / 4) * 0.9];
            }
          }
        }
      }
      if (goal) {
        if (!B.path || B.think <= 0 || !B.goal || Math.hypot(B.goal[0] - goal[0], B.goal[1] - goal[1]) > 0.4) { B.path = route(f.x, f.z, goal[0], goal[1]); B.goal = goal; B.think = 1.2; }
        const [vx, vz] = steer(f, B.path, 1); k.x = vx + Math.sin(T * 0.9 + B.wob) * 0.05; k.y = -vz;
      }
      if (act === 'use') { k.use = true; if ((B.useT = (B.useT || 0) - dt) <= 0) { k.usePress = true; B.useT = 0.6; } } else B.useT = 0;
      if (act === 'kick') k.kick = true;
      return k;
    }

    // ----- the frame -----
    const v3 = new THREE.Vector3();
    G.update = dt => {
      if (phase === 'shift') T += dt; pt -= dt; bigT += dt;
      if (phase === 'intro' && pt <= 0) { phase = 'shift'; ctx.banner('1:00 AM', 'the shift starts', 1); radio(RADIO[0][1]); radioI = 0; }
      else if (phase === 'over' && pt <= 0 && !G.done) G.done = true;
      const live = phase === 'shift', frac = T / LEN;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase !== 'over') { const ck = clockStr(); if (ck !== el.clock._v) { txt(el.clock, ck); el.clockBox.classList.toggle('w', ck === '3:33'); } }
      if (tellT > 0 && (tellT -= dt) <= 0) el.tell.classList.remove('on');
      ccT += dt;
      if (live && T >= LEN) finish(false);
      // the night's events: customers, power cuts, 3:33, the doppelganger
      if (live && AUTO) {
        const inside = custs().filter(c => c.st !== 'leave' && c.st !== 'flee').length, cap = Math.min(9, 3 + Math.ceil(n * 0.85));
        spawnT -= dt; sinceMimic += dt;
        if (!C.some(c => !c.gone && (c.st === 'wait' || c.st === 'walk' || c.st === 'drive' || c.st === 'browse'))) spawnT = Math.min(spawnT, 0.8); // an empty store is a boring store
        // two rushes a night: a whole crowd through the door at once
        if (rush.length && frac >= rush[0]) { const first = rush.length === 2; rush.shift(); rushN = 2 + Math.ceil(n / 2); rushT = 0; ctx.banner(first ? '2 AM' : '4:30 AM', first ? 'the bars just closed. here they come.' : 'the mill let out. here they come.', 1.8); say('HERE THEY COME'); ctx.tone({ type: 'sine', f0: 660, dur: 0.3, vol: 0.1 }); ctx.tone({ type: 'sine', f0: 660, dur: 0.3, vol: 0.1, at: 0.25 }); }
        if (rushN > 0 && (rushT -= dt) <= 0) { rushT = 0.7; rushN--; spawn({ mimic: rushN === 1 }); }
        if (spawnT <= 0 && inside < cap) {
          spawnT = (9.5 - frac * 4.5) * (3.6 / (1.1 + n)) * (0.75 + rnd() * 0.5);
          const mimics = custs().filter(c => c.mimic && (c.st !== 'flee' && c.st !== 'reveal')).length, chance = [0.14, 0.24, 0.32, 0.34, 0.38][Math.min(4, frac * 5 | 0)];
          spawn({ mimic: mimics < (frac > 0.8 ? 3 : 2) && T > 14 && (rnd() < chance || (frac > 0.1 && sinceMimic > 40)) });
        }
        if (outageAt.length && frac >= outageAt[0]) { outageAt.shift(); powerCut(); }
        if (!staredDone && clockStr() === '3:33') { staredDone = true; G.stare(); }
        if (doppelFor && (doppelT -= dt) <= 0) { const s = doppelFor; doppelFor = null; spawn({ doppel: s }); }
        if (!lastDop && frac > 0.86) { lastDop = true; const f = F.filter(f => !f.taken)[Math.floor(rnd() * n)] || F[0]; spawn({ doppel: f.seat }); radio('...THE LAST CUSTOMER OF THE NIGHT IS ALWAYS THE STRANGEST. CHECK THEM TWICE.'); }
        while (radioI + 1 < RADIO.length && frac >= RADIO[radioI + 1][0]) { radioI++; radio(RADIO[radioI][1]); }
      }
      if (stare > 0) { const was = stare; stare -= dt; if (was >= 4.99) { radio('...[STATIC]... THEY ARE ALREADY INSIDE... [STATIC]'); ctx.noise({ dur: 1.4, vol: 0.18, f: 5000 }); say('3:33'); } }
      // the lights: a hunt or a power cut puts them out; the tubes buzz and flicker anyway
      const dark = outage || hunting > 0, wantP = dark ? 0.06 : 1; power += (wantP - power) * Math.min(1, dt * (dark ? 9 : 3));
      flick -= dt; if (flick <= 0) flick = 0.05 + (Math.random() < 0.04 ? 0 : 2 + Math.random() * 6);
      const buzz = flick < 0.06 && !dark ? 0.35 : 1, p = power * buzz;
      hemi.intensity = LIGHT.hemi * (0.25 + 0.75 * p); dir.intensity = LIGHT.dir * p; tubes.forEach(l => { l.intensity = LIGHT.tube * p; }); lamps.forEach(l => { l.intensity = LIGHT.lamp * (dark ? 0.15 : 1); }); tubePools.material.color.setScalar(p * p); lotPools.material.color.setScalar(dark ? 0.25 : 1);
      glowM.color.setScalar(0.15 + 0.85 * p); exitS.material.color.setRGB(1, 0.16 * (0.5 + 0.5 * Math.sin(bigT * 6)), 0.16);
      if (sunrise > 0) { sunrise = Math.min(1, sunrise + dt * 0.4); scene.background.setRGB(0.02 + sunrise * 0.5, 0.03 + sunrise * 0.3, 0.04 + sunrise * 0.25); scene.fog.color.copy(scene.background); hemi.intensity = LIGHT.hemi * (1 + sunrise); }
      { const o = (0.3 + (1 - power) * 0.45).toFixed(2); if (o !== el.dark._o) { el.dark._o = o; el.dark.style.opacity = o; } } hud.classList.toggle('dark', dark);
      if (hunting && live && (beatT -= dt) <= 0) { beatT = 0.62; ctx.tone({ type: 'sine', f0: 62, f1: 38, dur: 0.16, vol: 0.3 }); ctx.tone({ type: 'sine', f0: 56, f1: 36, dur: 0.16, vol: 0.22, at: 0.19 }); } // a heartbeat
      { const h = C.find(c => !c.gone && (c.st === 'hunt' || c.st === 'drag')); if (h) { huntLight.position.set(h.x, 2.6, h.z + 0.6); huntLight.intensity = 22 + Math.sin(bigT * 20) * 6; } else huntLight.intensity = 0; }
      // the doors slide open when anyone is near
      doorT += ((F.some(f => !f.taken && Math.hypot(f.x, f.z - FRONT) < 2.2) || C.some(c => !c.gone && Math.hypot(c.x, c.z - FRONT) < 2.4)) ? 1 : -1) * dt * 4; doorT = Math.max(0, Math.min(1, doorT));
      doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (0.55 + doorT * 1.05); });
      // ----- the crew -----
      for (const f of F) {
        if (f.taken) {
          const tk = f.taken; tk.t += dt;
          if (tk.st === 'fog') {
            const k = ctx.ctl(f.seat), b = f.seat.bot ? botThink(f, dt) : null;
            if (live && (b ? b.usePress : k.pressed(0))) { tk.bangs++; const dx = DO.x - f.x, dz = DO.z - f.z, d = Math.hypot(dx, dz) || 1, step = Math.min(d, (d + 0.5) / Math.max(1, BANGS - tk.bangs + 1)); f.x += dx / d * step; f.z += dz / d * step; f.h = Math.atan2(dx, dz); f.ch.st.move = 'run'; snd('ns-bang', 'thud', 0.5); ctx.vibrate(f.seat, 60); }
            else f.ch.st.move = 'panic';
            if ((tk.bangs >= BANGS || tk.t > 30 || phase === 'over') && tk.st === 'fog') backIn(f);
          }
          if (f.taken) { f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.h; f.ch.update(bigT, dt); f.torch.visible = false; }
          continue;
        }
        const k = ctx.ctl(f.seat), b = f.seat.bot && live ? botThink(f, dt) : null; f.buf = Math.max(0, f.buf - dt); if (f.msgT > 0) f.msgT -= dt;
        const sx = b ? b.x : k.x, sy = b ? b.y : k.y, useD = b ? b.use : k.down(0), tapped = b ? b.usePress : k.pressed(0), kickD = b ? b.kick : k.down(1);
        if (f.stun > 0) { f.stun -= dt; f.vx = f.vz = 0; }
        else if (!live) { f.vx = f.vz = 0; }
        else { const m = Math.min(1, Math.hypot(sx, sy)); f.vx += (sx * SP - f.vx) * Math.min(1, dt * 16); f.vz += (-sy * SP - f.vz) * Math.min(1, dt * 16); if (m > 0.15) f.h = Math.atan2(sx, -sy); }
        f.x += f.vx * dt; f.z += f.vz * dt; rectPush(f, RAD); if (f.z < -12.6) f.z = -12.6; // (the TV sees no further)
        const mv = Math.hypot(f.vx, f.vz) > 0.4; f.ch.st.move = !live && phase === 'over' ? f.ch.st.move : f.kickOn ? 'tug' : mv ? 'run' : f.pour > 0 ? 'drink' : 'stand'; f.ch.st.rate = 12;
        if (live) {
          const st = near(f);
          // USE
          if (tapped) f.buf = 0.3; // a tap just before getting there still counts
          const useP = f.buf > 0, tk = useP && f.hold ? taker(f) : null;
          if (tk) { f.buf = 0; give(f, tk); }
          else if (st && st.item && useP) { f.buf = 0; if (st.pour) { if (!f.pour && f.hold !== 'coffee') f.pour = 0.001; } else grab(f, st.item); }
          if (f.pour > 0) { if (st !== ST.coffee) f.pour = 0; else if ((f.pour += dt) >= ST.coffee.pour) { f.pour = 0; grab(f, 'coffee'); } }
          if (st === ST.reg && useP && !tk) { f.buf = 0; ring(f); }
          if (st === ST.breaker) { if (outage && useD) { f.brk += dt; if (f.brk >= 1.4) { f.brk = 0; powerOn(f); } } else f.brk = 0; } else f.brk = 0;
          // KICK OUT
          if (!kickD) f.kickLock = false;
          if (kickD && (!f.kickLock || hunting)) { const c = b && b.target && !b.target.gone && Math.hypot(b.target.x - f.x, b.target.z - f.z) < REACH ? b.target : kickable(f); if (c && f.kickLock && c.st !== 'hunt') { f.kick = 0; f.kickOn = null; } else { if (c !== f.kickOn) { f.kick = 0; f.kickOn = c; } if (c) { f.kick += dt; if (f.kick >= (c.st === 'hunt' ? SHOO_T : KICK_T)) kick(f, c); } } }
          else { f.kick = 0; f.kickOn = null; }
          f.torch.visible = dark;
        }
        f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.h; f.ch.update(bigT, dt);
        if ((f.uiT -= dt) <= 0) { f.uiT = 0.2; screen(f); if (live && f.msgT <= 0 && f.wanted !== wanted) { f.wanted = wanted; ctx.status(f.seat, { msg: wanted ? 'WANTED: ' + wanted : 'NOBODY WAITING' }); } else if (f.msgT > 0) f.wanted = null; }
      }
      // ----- the customers -----
      for (const c of C) {
        if (c.gone) continue; c.t += dt;
        let vx = 0, vz = 0, legs = false;
        if (c.st === 'drive') {
          const car = c.car; if (car.st === 'in') { const dx = car.tx - car.x; car.x += Math.sign(dx) * Math.min(Math.abs(dx), (2 + Math.abs(dx) * 0.6) * dt * 1.9); if (Math.abs(car.tx - car.x) < 0.05) { car.st = 'parked'; c.x = car.tx - 1.0; c.z = -7.2; c.path = [[c.x * 0.4, -6.4], [DO.x, DO.z], [DI.x, DI.z]]; c.st = 'walk'; c.next = 'inside'; } if (car.x !== car.tx) car.z += (car.tz - car.z) * Math.min(1, dt * 1.6); }
          car.g.position.set(car.x, 0, car.z); car.g.rotation.y = car.side > 0 ? PI : 0;
          c.root.visible = false; continue;
        }
        c.root.visible = true;
        if (c.st === 'walk') { const [a, b2, done] = steer(c, c.path, c.speed * (c.z < FRONT - 1 ? 1.5 : 1)); vx = a; vz = b2; legs = true; if (done) { if (c.next === 'inside') goIn(c); else if (c.next === 'wait') { c.st = 'wait'; c.servedT = T; } else if (c.next === 'work') { c.st = 'wait'; c.slot = -1; } else c.st = 'browse'; } if (c.next === 'inside' && c.z > FRONT - 1.4 && !c.chimed) { c.chimed = true; ctx.tone({ type: 'sine', f0: 660, dur: 0.35, vol: 0.08 }); ctx.tone({ type: 'sine', f0: 523, dur: 0.5, vol: 0.08, at: 0.3 }); } }
        else if (c.st === 'browse') { c.patience -= dt * 0.35 * (outage ? 1.5 : 1); const s = freeSlot(); if (s >= 0 && c.t > 1) { c.slot = s; c.path = route(c.x, c.z, SLOTS[s].x, SLOTS[s].z); c.st = 'walk'; c.next = 'wait'; c.browse = null; } }
        else if (c.st === 'wait') { c.patience -= dt * (outage ? 1.5 : 1); if (c.slot >= 0) { const S = SLOTS[c.slot]; vx = (S.x - c.x) * 3; vz = (S.z - c.z) * 3; } }
        else if (c.st === 'leave') {
          if (c.fade > 0 && (c.fade -= dt) <= 0) c.el.classList.add('gone');
          if (c.car && c.car.st === 'out') { // pulls out past the pumps, onto the road and away, nose first
            const K = c.car, want = Math.atan2(-14.5 - K.z, -K.side * 4), da = Math.atan2(Math.sin(want - K.a), Math.cos(want - K.a)); c.root.visible = false;
            K.v = Math.min(13, K.v + dt * 5.5); K.a += Math.max(-dt * 2.4, Math.min(dt * 2.4, da)); K.x += Math.cos(K.a) * K.v * dt; K.z += Math.sin(K.a) * K.v * dt; K.g.position.set(K.x, 0, K.z); K.g.rotation.y = -K.a;
            if (Math.abs(K.x) > 30) { scene.remove(K.g); K.g.traverse(o => o.isMesh && o.geometry.dispose()); c.car = null; drop(c); } continue;
          }
          const [a, b2, done] = steer(c, c.path, c.speed * (c.z < FRONT - 1 ? 1.4 : 1)); vx = a; vz = b2; legs = true;
          if (done) { if (c.car) { c.car.st = 'out'; c.car.v = 1; c.car.a = c.car.side > 0 ? PI : 0; c.root.visible = false; continue; } drop(c); continue; }
        }
        else if (c.st === 'reveal') { const k = Math.min(1, c.t / 0.9); c.form.scale.setScalar(0.62 + k * 0.5); const d = c.ch ? c.ch.body : c.body; d.scale.setScalar(Math.max(0.01, 1 - k)); (c.legs || []).forEach(l => l.scale.setScalar(Math.max(0.01, 1 - k))); if (c.t > 1.1) { c.st = 'flee'; c.t = 0; } }
        else if (c.st === 'flee' || c.st === 'drag') {
          if (!c.fpath) c.fpath = [...route(c.x, c.z, DI.x, DI.z), [DO.x, DO.z], [c.x * 0.3 + (rnd() - 0.5) * 8, -23.5]];
          const [a, b2, done] = steer(c, c.fpath, c.st === 'drag' ? 6.5 : 9); vx = a; vz = b2;
          const d = c.ch ? c.ch.body : c.body; d.visible = false; (c.legs || []).forEach(l => { l.visible = false; }); layerAll(c.form, true); c.form.scale.setScalar(1.12);
          if (c.st === 'drag' && c.drag) { const f = c.drag; f.x = c.x - Math.sin(c.h) * 0.9; f.z = c.z - Math.cos(c.h) * 0.9; f.ch.st.move = 'tumble'; if ((done || c.z < -18) && f.taken && f.taken.st === 'drag') { f.taken.st = 'fog'; f.x = (rnd() - 0.5) * 10; f.z = -19; f.h = 0; c.drag = null; ctx.screen(f.seat, { kind: 'one', label: { label: 'BANG ON THE GLASS', sub: 'mash it: get back inside' } }); } } // hand them to the fog once and let go: they may bang their way back in before it is gone
          if (done || c.z < -22) { if (c.drag && c.drag.taken && c.drag.taken.st === 'drag') { c.drag.taken.st = 'fog'; c.drag.x = 0; c.drag.z = -19; } drop(c); continue; }
        }
        else if (c.st === 'hunt') {
          const H = c.hunt; c.patience = 99;
          if (!H.tgt || H.tgt.taken) { const t = F.filter(f => !f.taken).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; H.tgt = t || null; }
          if (!H.tgt || c.t > 9.8 || phase !== 'shift') { hunting = Math.max(0, hunting - 1); c.st = 'flee'; c.t = 0; say('IT GAVE UP. FOR NOW.'); }
          else {
            if (c.t < UNFOLD) { c.form.scale.setScalar(0.62 + 0.5 * c.t / UNFOLD); c.h = Math.atan2(H.tgt.x - c.x, H.tgt.z - c.z); } // it stands up to its full height first: time to see it, and to run or fight
            else {
            if ((H.pT -= dt) <= 0) { H.path = route(c.x, c.z, H.tgt.x, H.tgt.z); H.pT = 0.3; }
            const held = F.some(f => f.kickOn === c && f.kick > 0); // it shies from whoever stands up to it (it used to cross the last steps faster than KICK OUT could fill: nobody it ran at could win)
            const [a, b2] = steer(c, H.path, (c.speed + c.t * 0.08) * (held ? 0.5 : 1)); vx = a; vz = b2; c.form.scale.setScalar(1.12);
            if (Math.hypot(H.tgt.x - c.x, H.tgt.z - c.z) < 0.85) take(c, H.tgt);
            }
          }
          const d = c.ch ? c.ch.body : c.body; d.visible = false; (c.legs || []).forEach(l => { l.visible = false; });
        }
        // the copy: wanders about behind the counter like anybody on the shift, says something wrong now and then, and in the end stops pretending
        if (c.doppel && (c.st === 'wait' || c.st === 'walk' && c.next === 'work') && c.z > 3.4 && live) {
          if (c.st === 'walk') c.patience -= dt;
          if (c.roam && c.st === 'wait' && (c.roamT -= dt) <= 0) { c.roamT = 2.2 + rnd() * 2.6; const to = pickOf([[4.7, 4.3], [6.6, 5.3], [8.7, 4.3], [5.8, 6.3], [8.2, 6.3], [7.6, 5.0]], rnd); c.path = route(c.x, c.z, to[0], to[1]); c.st = 'walk'; c.next = 'work'; }
          if ((c.talkT -= dt) <= 0) { c.talkT = 7; c.talk = 2.6; c.talkI = ((c.talkI ?? Math.floor(rnd() * COPY.length)) + 1) % COPY.length; txt(c.bq.i, COPY[c.talkI]); }
        }
        if (c.talk > 0) c.talk -= dt;
        // patience: people storm out; mimics stop pretending
        if ((c.st === 'wait' || c.st === 'browse') && c.patience <= 0 && live) { if (c.mimic) { teach(c); hunt(c, null); } else { angry++; rate(-ANGRY); say(pickOf(SAY.angry)); leave(c, 'storm'); } }
        if (vx || vz) { c.x += vx * dt; c.z += vz * dt; if (Math.hypot(vx, vz) > 0.3) c.h = Math.atan2(vx, vz); }
        if (c.st !== 'drag' && c.st !== 'flee' && c.st !== 'drive') rectPush(c, RAD);
        if (c.st === 'wait' && c.slot >= 0) c.h += (0 - c.h) * Math.min(1, dt * 4); // face the counter (and the TV)
        // the tells, acted out
        if (c.mimic && c.head) {
          if (c.tells.has('twist') && (c.st === 'wait' || c.st === 'browse')) { const ph = (c.t % 7) / 7; c.twist = ph > 0.55 && ph < 0.85 ? Math.min(PI, (ph - 0.55) * 30) : Math.max(0, c.twist - dt * 6); c.head.rotation.y = c.twist; } else c.head.rotation.y = 0;
        }
        if (c.mimic && c.tells.has('glitch') && c.st !== 'reveal' && c.st !== 'flee' && c.st !== 'hunt' && c.st !== 'drag') { c.glitchT -= dt; if (c.glitchT <= 0) { c.glitchT = 3 + rnd() * 4; c.flick = 0.12; snd('ns-glitch', 'click', 0.3); } if (c.flick > 0) { c.flick -= dt; layerAll(c.form, c.flick > 0); c.form.scale.setScalar(1); if (c.flick <= 0) c.form.scale.setScalar(0.62); } }
        if (c.mimic && c.eyes) c.eyes.visible = dark || stare > 0 && stare < 2.2;
        // stare at 3:33: everyone in the store turns to the TV; the mimics hold it longer
        if (stare > 0 && (c.st === 'wait' || c.st === 'browse') && (stare > 2 || c.mimic)) { c.h = Math.atan2(camera.position.x - c.x, camera.position.z - c.z); if (c.head && c.mimic) c.head.rotation.z = Math.sin(bigT * 3) * 0.4; } else if (c.head) c.head.rotation.z = 0;
        // legs: walking, or (a mimic with the 'walk' tell) gliding with legs dead still
        const sp = Math.hypot(vx, vz), still = c.mimic && c.tells.has('walk');
        if (c.legs) c.legs.forEach((l, i) => { l.rotation.x = legs && sp > 0.3 && !still ? Math.sin(c.t * 9 + i * PI) * 0.6 : 0; });
        if (c.body && c.st !== 'reveal') c.body.position.y = legs && sp > 0.3 && !still ? Math.abs(Math.sin(c.t * 9)) * 0.04 : 0;
        if (c.ch) { c.ch.st.move = sp > 0.3 ? 'run' : 'stand'; c.ch.st.rate = still ? 0 : 9; c.ch.update(bigT, dt); }
        c.root.position.set(c.x, 0, c.z); c.root.rotation.y = c.h;
        // the bubble
        if (c.el) {
          const wait = c.st === 'wait' && !c.doppel || c.talk > 0 && (c.st === 'wait' || c.st === 'walk'), on = wait || c.st === 'leave', up = wait && c.slot >= 0 && c.slot % 2 === 0;
          if (on !== c.elOn) { c.elOn = on; c.el.classList.toggle('on', on); } if (on && up !== !!c.elUp) { c.elUp = up; c.el.classList.toggle('up', up); }
          if (wait) { const w = Math.max(0, c.patience / c.pmax * 100).toFixed(0); if (w !== c.elW) { c.elW = w; c.bq.em.style.transform = `scaleX(${w / 100})`; c.el.classList.toggle('late', c.patience < c.pmax * 0.3); } }
          if (on) { if (!hudW) measure(); v3.set(c.x, (c.ch ? c.ch.height : 2.05) + 0.25, c.z).project(camera); c.el.style.translate = `${((v3.x * 0.5 + 0.5) * hudW).toFixed(1)}px ${((0.5 - v3.y * 0.5) * hudH).toFixed(1)}px`; }
        }
      }
      for (let i = C.length - 1; i >= 0; i--) if (C[i].gone) C.splice(i, 1);
      // nobody stands inside anybody
      const bodies = [...F.filter(f => !f.taken), ...C.filter(c => c.st === 'wait' || c.st === 'browse' || c.st === 'walk' || c.st === 'leave')];
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) { const a = bodies[i], b = bodies[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2, wa = a.st === 'wait' ? 0.2 : 1, wb = b.st === 'wait' ? 0.2 : 1; a.x -= dx / d * p * wa; a.z -= dz / d * p * wa; b.x += dx / d * p * wb; b.z += dz / d * p * wb; } }
      // ----- the cat -----
      cat.at = null; let cd = 3.3; for (const c of C) if (!c.gone && c.mimic && c.tells.has('cat') && c.st !== 'drive') { const d = Math.hypot(c.x - cat.x, c.z - cat.z); if (d < cd) { cd = d; cat.at = c; } }
      if (cat.at && (cat.hiss += dt) > 0.4 && !cat.said) { cat.said = true; ctx.noise({ dur: 0.6, vol: 0.12, f: 6000 }); }
      if (!cat.at) { cat.hiss = Math.max(0, cat.hiss - dt * 2); cat.said = false; }
      const arch = Math.min(1, cat.hiss * 3); cat.g.scale.set(1, 1 + arch * 0.35, 1); cat.tail.rotation.z = 0.6 - arch * 0.9 + Math.sin(bigT * (arch ? 20 : 1.5)) * (arch ? 0.1 : 0.2);
      if (cat.at) { const a = Math.atan2(cat.at.x - cat.x, cat.at.z - cat.z) - cat.g.rotation.y; cat.head.rotation.y = Math.atan2(Math.sin(a), Math.cos(a)) * 0.9 + PI / 2 - PI / 2; } else cat.head.rotation.y = PI / 2 + Math.sin(bigT * 0.4) * 0.3;
      const catTxt = cat.at && arch > 0.5 ? 'IS HISSING' : C.some(c => !c.gone && c.st === 'hunt') ? 'IS UNDER THE COUNTER' : outage ? 'IS STARING AT THE DARK' : 'IS ASLEEP';
      if (el.cat._v !== catTxt) { txt(el.cat, catTxt); el.catBox.classList.toggle('hot', catTxt === 'IS HISSING'); }
      // ----- the cams -----
      const watching = live && F.some(f => !f.taken && near(f) === ST.cams); if (watching !== ccOn) { ccOn = watching; el.cam.classList.toggle('off', !ccOn); camQ.visible = ccOn; if (ccOn) fitCam(); }
      deskQ.visible = ccOn;
      // ----- the blobs and the rings -----
      let bi = 0; const blob = (x, z, s) => { if (bi + 1 >= BLOBS) return; _m.compose(_p.set(x, 0.034, z), _flatQ, _s.set(s, s, s)); blobs.setMatrixAt(bi++, _m); _m.compose(_p.set(x - 0.62 * s, 0.036, z + 0.12), _flatQ, _s.set(s * 2.1, s * 0.8, s)); blobs.setMatrixAt(bi++, _m); }; // (under the feet, and a long one to the side: that somebody has none must be plain from a sofa)
      for (const f of F) if (!f.taken || f.taken.st === 'fog') blob(f.x, f.z, 1);
      for (const c of C) if (!c.gone && c.root.visible && !(c.mimic && (c.tells.has('shadow') || c.st === 'hunt' || c.st === 'flee' || c.st === 'reveal'))) blob(c.x, c.z, 1);
      for (; bi < BLOBS; bi++) { _m.makeScale(0, 0, 0); blobs.setMatrixAt(bi, _m); } blobs.instanceMatrix.needsUpdate = true;
      let ri = 0; const ringAt = (x, z, col, s = 1) => { if (ri >= RINGS) return; _m.compose(_p.set(x, 0.03, z), _flatQ, _s.set(s, s, s)); rings.setMatrixAt(ri, _m); rings.setColorAt(ri, _c.set(col)); ri++; };
      for (const f of F) if (!f.taken) ringAt(f.x, f.z, ctx.color(f.seat));
      for (const c of C) if (c.doppel && !c.gone && c.root.visible && c.st !== 'flee' && c.st !== 'reveal') ringAt(c.x, c.z, ctx.color(c.doppel), 0.95 + Math.sin(bigT * 13) * 0.05);
      // the signs: who is waiting for what (and the breaker, when the power is out)
      if ((signT -= dt) <= 0) {
        signT = 0.2; const w = {}; if (live) for (const c of C) if (!c.gone && c.st === 'wait') c.want.forEach((k, i) => { if (!c.done[i] && ITEMS[k]) w[k] = (w[k] || 0) + 1; });
        wanted = Object.keys(w).map(k => ITEMS[k].label + (w[k] > 1 ? ' ×' + w[k] : '')).join(', ');
        for (const f of F) if (f.hold && w[f.hold]) w[f.hold]--; // somebody has it in hand already
        SK.forEach((k, i) => { signOn[i] = k === 'breaker' ? (outage ? 1 : 0) : k === 'reg' ? (w.gas || w.lotto ? 1 : 0) : w[k] > 0 ? 1 : 0; });
      }
      SK.forEach((k, i) => {
        const on = signOn[i], b = on ? 1 : dark ? 0.25 : 0.5, a = on ? 1 : dark ? 0.35 : 0.62; for (let j = 0; j < 4; j++) { const o = i * 16 + j * 4; signCol[o] = b * (on ? 1 : 0.72); signCol[o + 1] = b * (on ? 0.82 : 1); signCol[o + 2] = b * (on ? 0.22 : 0.86); signCol[o + 3] = a; }
        if (on && ST[k]) ringAt(ST[k].x, ST[k].z, 0xffd23a, 1.15 + Math.sin(bigT * 5) * 0.12);
      }); signs.geometry.attributes.color.needsUpdate = true;
      // light on the ground
      let gi = 0; const glowAt = (x, z, sx, sz, col, k) => { if (gi >= GLOWS) return; _m.compose(_p.set(x, 0.045, z), _flatQ, _s.set(sx, sz, 1)); glowI.setMatrixAt(gi, _m); glowI.setColorAt(gi++, _c.set(col).multiplyScalar(k)); };
      if (dark && live) for (const f of F) if (!f.taken) glowAt(f.x + Math.sin(f.h) * 2.1, f.z + Math.cos(f.h) * 2.1, 2.3, 2.3, 0xffe9b0, 0.55);
      for (const c of C) if (c.car && !c.gone) { const K = c.car, a = K.st === 'out' ? K.a : K.side > 0 ? PI : 0; glowAt(K.x + Math.cos(a) * 3.9, K.z + Math.sin(a) * 3.9, 2.4, 1.5, 0xfff0c0, 0.6); }
      for (; gi < GLOWS; gi++) { _m.makeScale(0, 0, 0); glowI.setMatrixAt(gi, _m); } glowI.instanceMatrix.needsUpdate = true; glowI.instanceColor.needsUpdate = true;
      // the fog
      fogK += ((hunting || F.some(f => f.taken) ? 1 : 0) - fogK) * Math.min(1, dt * 0.8);
      fogAt.forEach((o, i) => { o.x += o.v * dt; if (o.x > 24) o.x -= 48; fogP.set(i, o.x, 0.7, o.z + fogK * 3.2, o.s, sunrise > 0 ? 0xc89a86 : 0x51636b, (0.2 + fogK * 0.14) * Math.min(1, (24 - Math.abs(o.x)) / 5), 0.5); }); fogP.flush();
      for (; ri < RINGS; ri++) { _m.makeScale(0, 0, 0); rings.setMatrixAt(ri, _m); } rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      const kf = F.filter(f => f.kickOn && f.kick > 0).sort((a, b) => b.kick - a.kick)[0];
      if (kf) { const c = kf.kickOn, k = kf.kick / (c.st === 'hunt' ? SHOO_T : KICK_T); kickRing.visible = true; kickRing.position.set(c.x, 0.06, c.z); kickRing.scale.setScalar(1 + (1 - k) * 0.5); kickM.opacity = 0.4 + k * 0.6; } else kickRing.visible = false;
      if ((bigT * 4 | 0) !== ((bigT - dt) * 4 | 0)) card();
      // ----- the camera: up over the back wall, a slow drift, a shake in a hunt -----
      const asp = Math.max(0.6, camera.aspect), back = Math.max(1, 1.7 / asp), shake = hunting ? 0.12 : 0;
      camera.position.set(Math.sin(bigT * 0.11) * 0.6 + (Math.random() - 0.5) * shake, 22.5 * back, 15 * back + 4.2 + (Math.random() - 0.5) * shake); camera.lookAt(0, 0, -0.6);
      // ...and it leans in on whoever there is to look at: the crew and the customers inside. The whole store (and the lot)
      // comes back when the power is out, something is loose, or a friend is out in the fog
      let x0 = 99, x1 = -99, z0 = 99, z1 = -99; const seen = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
      const wide = !live || outage || hunting || F.some(f => f.taken);
      if (!wide) { for (const f of F) seen(f.x, f.z); for (const c of C) if (!c.gone && c.z > FRONT && c.st !== 'leave') seen(c.x, c.z - 0.5); SK.forEach((k, i) => { if (signOn[i] && ST[k]) seen(ST[k].x, ST[k].z); }); z1 = Math.max(z1, 6.6); } // (and wherever somebody has to go: the coffee was off the picture just when it was wanted)
      const zs = wide || x0 > x1 ? 1 : clampN(Math.max((x1 - x0 + 7.5) / 25 * (1.78 / Math.min(1.78, asp)), (z1 - z0 + 6.5) / 14.5), 0.68, 1), free = 1 - zs;
      const wx = wide ? 0 : clampN((x0 + x1) / 2 - 0.4, -25 * free * 0.5, 25 * free * 0.5), wz = wide ? -0.6 : clampN((z0 + z1) / 2 - 0.5, -0.6 - 12 * free * 0.5, -0.6 + 15 * free * 0.5);
      const ck = Math.min(1, dt * (hunting ? 3.5 : 1.3)); view.s += (zs - view.s) * ck; view.x += (wx - view.x) * ck; view.z += (wz - view.z) * ck;
      camera.position.set(camera.position.x * view.s + view.x, camera.position.y * view.s, (camera.position.z + 0.6) * view.s + view.z); camera.lookAt(view.x, 0, view.z);
    };
    const _c = new THREE.Color(), view = { s: 1, x: 0, z: -0.6 }, clampN = (v, a, b) => Math.max(a, Math.min(b, v));
    G.view = view;
    G.resize = () => { requestAnimationFrame(() => { measure(); fitCam(); }); };
    G.dispose = () => {
      scene.onAfterRender = () => { };
      for (const f of F) { dropHeld(f); f.ch.dispose(); } // (what is still in hand is freed too: let go of first, it was out of reach of the character's own clean-up)
      for (const c of C) if (!c.gone) { if (c.car) { c.car.g.traverse(o => o.isMesh && o.geometry.dispose()); } drop(c); }
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const o of own) o.dispose && o.dispose();
    };
    // the security camera's picture needs shaders of its own (no tone mapping, plain colour): made now, while the game comes
    // up, not the first time somebody looks at the monitor (that froze the store for over a second)
    ctx.warmView(scene, ccCam, RT); try { ctx.renderer.setRenderTarget(RT); ctx.renderer.render(scene, ccCam); } catch (e) { } finally { ctx.renderer.setRenderTarget(null); } // (and one picture drawn: some browsers finish a shader only when it first draws)
    card(); measure(); setTimeout(() => { measure(); fitCam(); }, 50);
    if (AUTO) { spawn({ at: 'door' }); if (n > 2) spawn({ at: 'door' }).x += 0.8; } // the first ones come in with the crew: no standing about
    return G;
  },
};
