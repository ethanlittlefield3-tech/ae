// ---------- THE NARC: a costume party where everyone came as a bedsheet ghost, and one or two of you are undercover cops ----------
// Social deduction for the TV and phones. The TV shows the whole house from above, so it hides nothing but WHO is who:
// every guest is the same white sheet, and the house is full of sheets that nobody plays (randoms who wander, and scream).
// Your phone tells you your role, your room and your chores:
//   GUEST           holds USE at chores to fill the PARTY METER (two-stop chores: you carry the ice or the towels, on the TV)
//   NOSY NEIGHBOUR  a guest with a nose: once a round, ALARM next to a sheet sniffs it (BACON = narc, BOOZE = the uncle)
//   DRUNK UNCLE     on nobody's side: wins if the others throw him in the pool
//   NARC            taps USE by a sheet to BUST it (glitter on the sheet for a few seconds), ALARM to sabotage the room it
//                   stands in (every room has its own), ALARM at a dog door to crawl to the next one
// ALARM by a body, or at the kitchen table, calls a PARTY MEETING: masks off, the house's log of what it heard, every
// phone shows its owner's own night, phones vote, the loser is thrown in the pool (a little film). Then masks back on.
// No physics engine: walkers are circles, the house is boxes, sheets that nobody plays find their way on a grid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake, randomSpec } from '../chars.js';
import { rng } from '../rng.js';
import { starField, moonCard } from '../dress.js';

const PI = Math.PI, X0 = -13, X1 = 13, Z0 = -8, Z1 = 8, CELL = 0.5, GX = 52, GZ = 32, RAD = 0.34, SPEED = 3.6;
const TABLE = { id: 'TABLE', x: 0, z: 3.5 }, TSPOT = { id: 'TSPOT', x: 0, z: 5.0 };
// ----- the house: walls (thick lines) with door gaps, and the furniture that blocks -----
const BOX = [];
const wallV = (x, ...zs) => { for (let i = 0; i < zs.length; i += 2) BOX.push({ x0: x - 0.15, x1: x + 0.15, z0: zs[i], z1: zs[i + 1], wall: 1 }); };
const wallH = (z, ...xs) => { for (let i = 0; i < xs.length; i += 2) BOX.push({ x0: xs[i], x1: xs[i + 1], z0: z - 0.15, z1: z + 0.15, wall: 1 }); };
wallV(X0, Z0, Z1); wallV(X1, Z0, Z1); wallH(Z0, X0, X1); wallH(Z1, X0, X1);
wallV(-5, Z0, -4.2, -2.8, 2.8, 4.2, Z1); wallV(5, Z0, -4.2, -2.8, 2.8, 4.2, Z1);
wallH(0, X0, -9.7, -8.3, -5); wallH(0, 5, 8.3, 9.7, X1); wallH(-1, -5, -1.6, 1.6, 5);
// the inside doors: open gaps, until somebody locks the whole house (BEDROOM sabotage)
const DOORS = [
  { x0: -5.15, x1: -4.85, z0: -4.2, z1: -2.8 }, { x0: -5.15, x1: -4.85, z0: 2.8, z1: 4.2 }, { x0: 4.85, x1: 5.15, z0: -4.2, z1: -2.8 }, { x0: 4.85, x1: 5.15, z0: 2.8, z1: 4.2 },
  { x0: -9.7, x1: -8.3, z0: -0.15, z1: 0.15 }, { x0: 8.3, x1: 9.7, z0: -0.15, z1: 0.15 }, { x0: -1.6, x1: 1.6, z0: -1.15, z1: -0.85 },
];
const FURN = [
  { k: 'table', x0: -1.3, x1: 1.3, z0: 2.75, z1: 4.25 }, { k: 'keg', x0: -4.85, x1: -4.05, z0: 6.9, z1: 7.85 }, { k: 'counter', x0: 3.95, x1: 4.85, z0: -0.85, z1: 2.6 },
  { k: 'couch', x0: -3.6, x1: -0.4, z0: -5.4, z1: -4.45 }, { k: 'tv', x0: -3, x1: -1, z0: -7.85, z1: -7.45 }, { k: 'speaker', x0: 3.4, x1: 4.6, z0: -7.85, z1: -6.95 },
  { k: 'tub', x0: -12.85, x1: -10.4, z0: -3.0, z1: -0.15 }, { k: 'toilet', x0: -12.85, x1: -11.9, z0: -7.85, z1: -6.95 }, { k: 'sink', x0: -8.2, x1: -6.8, z0: -7.85, z1: -7.3 },
  { k: 'pong', x0: -10.6, x1: -8.4, z0: 4.3, z1: 5.5 }, { k: 'fridge', x0: -6.6, x1: -5.15, z0: 7.0, z1: 7.85 }, { k: 'fuse', x0: -12.85, x1: -12.6, z0: 6.1, z1: 6.9 },
  { k: 'bed', x0: 10, x1: 12.85, z0: -7.85, z1: -4.8 }, { k: 'pool', x0: 7, x1: 11.2, z0: 2.0, z1: 5.0 }, { k: 'grill', x0: 12.05, x1: 12.85, z0: 6.7, z1: 7.85 },
  { k: 'cooler', x0: 5.2, x1: 5.95, z0: 7.15, z1: 7.85 },
];
for (const f of FURN) BOX.push(f);
const ROOMS = [
  { id: 'BATHROOM', x0: X0, x1: -5, z0: Z0, z1: 0, col: '#9FC7CF' }, { id: 'GARAGE', x0: X0, x1: -5, z0: 0, z1: Z1, col: '#7C7F84' },
  { id: 'LIVING ROOM', x0: -5, x1: 5, z0: Z0, z1: -1, col: '#7B4E8E' }, { id: 'KITCHEN', x0: -5, x1: 5, z0: -1, z1: Z1, col: '#D9C9A3' },
  { id: 'BEDROOM', x0: 5, x1: X1, z0: Z0, z1: 0, col: '#4E6A9E' }, { id: 'BACKYARD', x0: 5, x1: X1, z0: 0, z1: Z1, col: '#3F7A3A' },
];
// close enough to the kitchen table to ring its bell (from the table's edge, so walking past it does not count)
const byTable = o => Math.hypot(Math.max(0, Math.abs(o.x) - 1.3), Math.max(0, Math.abs(o.z - 3.5) - 0.75)) < 0.9;
const roomOf = (x, z) => (ROOMS.find(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) || ROOMS[3]).id;
// ----- the places you hold USE at, and the chores made of them (two-stop chores carry something between the stops) -----
const SPOTS = [
  { id: 'KEG', x: -4.35, z: 6.3 }, { id: 'PIZZA', x: 3.35, z: 1.2 }, { id: 'REMOTE', x: -2, z: -3.75 }, { id: 'SPEAKER', x: 4, z: -6.3 },
  { id: 'TOILET', x: -11.35, z: -6.45 }, { id: 'MIRROR', x: -7.5, z: -6.75 }, { id: 'CUPS', x: -9.5, z: 3.7 }, { id: 'FRIDGE', x: -5.9, z: 6.4 },
  { id: 'DAVE', x: 9.4, z: -6.3 }, { id: 'COATS', x: 7.5, z: -1.7 }, { id: 'GRILL', x: 11.45, z: 7.1 }, { id: 'POOL', x: 9.1, z: 5.6 },
  { id: 'COOLER', x: 6.15, z: 6.55 }, { id: 'TOWELS', x: -9.95, z: -1.6 },
];
const SPOT = Object.fromEntries(SPOTS.map(s => [s.id, s]));
const JOBS = [
  { id: 'KEG', name: 'TAP THE KEG', steps: [['KEG', 3]] }, { id: 'PIZZA', name: 'NUKE THE PIZZA ROLLS', steps: [['PIZZA', 3]] },
  { id: 'REMOTE', name: 'FIND THE REMOTE', steps: [['REMOTE', 2.5]] }, { id: 'PLAYLIST', name: 'FIX THE PLAYLIST', steps: [['SPEAKER', 3]] },
  { id: 'TOILET', name: 'UNCLOG THE TOILET', steps: [['TOILET', 4]] }, { id: 'FACE', name: 'FIX YOUR FACE PAINT', steps: [['MIRROR', 2.5]] },
  { id: 'CUPS', name: 'RACK THE CUPS', steps: [['CUPS', 3]] }, { id: 'ICE', name: 'ICE THE COOLER', steps: [['FRIDGE', 1.5], ['COOLER', 2]], carry: 'ice' },
  { id: 'DAVE', name: 'CHECK ON DAVE', steps: [['DAVE', 3]] }, { id: 'COATS', name: 'HIDE THE COATS', steps: [['COATS', 2.5]] },
  { id: 'GRILL', name: 'FLIP THE BURGERS', steps: [['GRILL', 3]] }, { id: 'PHONE', name: 'FISH A PHONE OUT OF THE POOL', steps: [['POOL', 3.5]] },
  { id: 'TOWELS', name: 'TOWELS FOR THE POOL', steps: [['TOWELS', 1.5], ['POOL', 1.5]], carry: 'towels' },
];
const JOB = Object.fromEntries(JOBS.map(j => [j.id, j]));
// the fixes: the fuse box, and two fire extinguishers far apart (the kitchen fire needs both at once)
const FUSE = { id: 'FUSE', x: -12.1, z: 6.5 }, EXT = [{ id: 'EXT1', x: -4.3, z: 0.05 }, { id: 'EXT2', x: 5.75, z: 1.0 }];
// the dog doors: a narc crawls in one and comes out of the next (0 → 1 → 2 → 3 → 0). wx: the wall's face, s: into the room
const DOGS = [{ id: 'DOG0', x: -5.6, z: -7.2, wx: -5.15, s: -1 }, { id: 'DOG1', x: 12.35, z: 2.0, wx: 12.85, s: -1 }, { id: 'DOG2', x: -12.35, z: 2.0, wx: -12.85, s: 1 }, { id: 'DOG3', x: 12.35, z: -3.5, wx: 12.85, s: -1 }];
// every room has its own sabotage: the narc gets the one of the room it stands in
const SABS = {
  GARAGE: { k: 'lights', t: 25, need: 1.5, spots: [FUSE], say: 'THE FUSE BLEW' },
  'LIVING ROOM': { k: 'noise', t: 40, need: 2.5, spots: [SPOT.SPEAKER], lose: 1, say: 'THE NEIGHBOURS CALLED THE COPS' },
  KITCHEN: { k: 'fire', t: 35, need: 1.5, spots: EXT, lose: 1, say: 'GREASE FIRE IN THE KITCHEN' },
  BATHROOM: { k: 'flood', t: 25, need: 2, spots: [SPOT.TOILET], say: 'THE TOILET EXPLODED' },
  BEDROOM: { k: 'locks', t: 12, say: 'SOMEBODY LOCKED EVERY DOOR' },
  BACKYARD: { k: 'fireworks', t: 10, say: 'FIREWORKS!' },
};
const NAME = { lights: 'LIGHTS OUT', noise: 'NOISE COMPLAINT', fire: 'GREASE FIRE', flood: 'FLOOD', locks: 'LOCKDOWN', fireworks: 'FIREWORKS' };
const SHORT = { lights: 'LIGHTS', noise: 'COPS', fire: 'FIRE', flood: 'FLOOD', locks: 'LOCKS', fireworks: 'FIREWORKS' };
const FIXED = { lights: 'LIGHTS BACK ON', noise: 'MUSIC DOWN. COPS CALLED OFF.', fire: 'FIRE OUT. NOBODY SAW THAT.', flood: 'TOILET PLUNGED. GROSS.' };
const FW = [{ id: 'FW0', x: 6.6, z: 6.9 }, { id: 'FW1', x: 8.2, z: 7.2 }, { id: 'FW2', x: 10.6, z: 6.4 }, { id: 'FW3', x: 12.2, z: 5.0 }];
// where a spot's name is painted on the floor, when straight below it would hide under a wall or the furniture
const LBL = { FRIDGE: [-0.45, -0.8], TOWELS: [1.15, 0.1], CUPS: [0, -0.8], COOLER: [0.55, -0.8], EXT1: [0.65, 0.95], EXT2: [0.7, 0.95], DOG0: [-0.6, 0.85], DOG1: [-1.0, 0.85], DOG2: [0.65, 0.85], DOG3: [-0.65, 0.85] };
const ROLE_TAG = { narc: ['NARC', '#FF5A4A'], nosy: ['NOSY', '#57D26B'], uncle: ['UNCLE', '#FFB23A'], guest: ['GUEST', '#FFF4DE'] };
const GUEST_NAMES = ['GARY', 'TODD', 'KAREN', 'DOUG', 'BRENDA', 'CHAD', 'DENISE', 'RANDY'];
const SAY = {
  bust: ['SOMEBODY GOT BUSTED', 'A SHEET CAME OFF', 'ONE LESS GHOST', 'THE NARC STRIKES'],
  guest: n => [`${n} GOT BUSTED. WHO IS ${n}?`, `RIP ${n}. NOBODY KNEW ${n}.`, `${n} WAS JUST A GUEST`],
  meet: n => [`${n} CALLED A PARTY MEETING`, `${n} FOUND SOMEBODY`, `${n} IS FREAKING OUT`],
  chore: ['THE PARTY GOT BETTER', 'NICE', 'SOMEBODY IS HELPING', 'CHORE DONE'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ----- the grid every unplayed sheet walks on: one distance field per place it can want to go -----
const blocked = new Uint8Array(GX * GZ);
for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
  const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL;
  blocked[j * GX + i] = BOX.some(b => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z))) < RAD + 0.04) ? 1 : 0;
}
const cellOf = (x, z) => { const i = Math.max(0, Math.min(GX - 1, Math.floor((x - X0) / CELL))), j = Math.max(0, Math.min(GZ - 1, Math.floor((z - Z0) / CELL))); return j * GX + i; };
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function field(tx, tz) {
  const d = new Int16Array(GX * GZ).fill(-1), q = []; let c = cellOf(tx, tz);
  if (blocked[c]) { let best = -1, bd = 1e9; for (let k = 0; k < GX * GZ; k++) if (!blocked[k]) { const x = X0 + (k % GX + 0.5) * CELL, z = Z0 + ((k / GX | 0) + 0.5) * CELL, dd = Math.hypot(x - tx, z - tz); if (dd < bd) { bd = dd; best = k; } } c = best; }
  d[c] = 0; q.push(c);
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % GX, j = k / GX | 0;
    for (const [di, dj] of N8) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const n = b * GX + a;
      if (blocked[n] || d[n] >= 0) continue; if (di && dj && (blocked[j * GX + a] || blocked[b * GX + i])) continue; // no cutting corners
      d[n] = d[k] + 1; q.push(n);
    }
  }
  return d;
}
// fields are cached by the target's id: an id must always mean the same place (bodies use their position as the id)
const FIELDS = new Map();
const fieldFor = (id, x, z) => { if (!FIELDS.has(id)) FIELDS.set(id, field(x, z)); return FIELDS.get(id); };
// which way to walk from (x, z) to reach a field's target; null when there
function stepTo(fd, x, z, tx, tz) {
  const c = cellOf(x, z), here = fd[c];
  if (here >= 0 && here <= 1) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); return d < 0.15 ? null : { x: dx / d, z: dz / d, d }; }
  const i = c % GX, j = c / GX | 0; let best = -1, bv = here >= 0 ? here : 1e9;
  for (const [di, dj] of N8) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const n = b * GX + a, v = fd[n]; if (v >= 0 && v < bv && !(di && dj && (blocked[j * GX + a] || blocked[b * GX + i]))) { bv = v; best = n; } }
  if (best < 0) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d, d }; }
  const cx = X0 + (best % GX + 0.5) * CELL, cz = Z0 + ((best / GX | 0) + 0.5) * CELL, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d, z: dz / d, d: bv * CELL };
}
// the way to a place as an arrow for a phone: the farthest point of the path, up to three metres on, that a sheet reaches in a
// straight line (aimed at a point round a corner, the arrow walks a player into the corner). A spirit goes straight, through the
// walls. The mark behind each arrow keeps an iPhone from drawing it as a coloured emoji.
const ARROWS = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'].map(a => a + '\uFE0E');
const oct = (dx, dz) => Math.round(Math.atan2(-dz, dx) / (PI / 4)) & 7;
const T1 = { x: 0, z: 0 };
// can a sheet go l metres from (x, z) along (dx, dz) without a wall or furniture pushing it off its line?
function clearWay(x, z, dx, dz, l) {
  for (let t = 0.1; t < l + 0.1; t += 0.1) { const k = Math.min(t, l); T1.x = x + dx * k; T1.z = z + dz * k; const ax = T1.x, az = T1.z; pushOut(T1, RAD - 0.02); if (Math.abs(T1.x - ax) + Math.abs(T1.z - az) > 0.01) return false; }
  return true;
}
function arrowTo(o, s, straight) {
  if (straight) return ARROWS[oct(s.x - o.x, s.z - o.z)];
  const fd = fieldFor(s.id, s.x, s.z); let x = o.x, z = o.z, a = -1;
  for (let i = 0; i < 6; i++) {
    const st = stepTo(fd, x, z, s.x, s.z); if (!st) break; const k = Math.min(0.5, st.d); x += st.x * k; z += st.z * k;
    const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz); if (l < 0.05) continue; const w = oct(dx, dz), t = w * PI / 4;
    if (a < 0 || (clearWay(o.x, o.z, dx / l, dz / l, l) && clearWay(o.x, o.z, Math.cos(t), -Math.sin(t), 0.5))) a = w;
  }
  return ARROWS[a < 0 ? oct(s.x - o.x, s.z - o.z) : a];
}
function pushOff(o, r, list) {
  for (let i = 0; i < list.length; i++) { // (every sheet against every wall in every frame: most are far off, and cost four comparisons)
    const b = list[i]; if (o.x <= b.x0 - r || o.x >= b.x1 + r || o.z <= b.z0 - r || o.z >= b.z1 + r) continue;
    const cx = Math.max(b.x0, Math.min(b.x1, o.x)), cz = Math.max(b.z0, Math.min(b.z1, o.z)), dx = o.x - cx, dz = o.z - cz, d = Math.sqrt(dx * dx + dz * dz);
    if (d < r) { if (d > 1e-5) { o.x = cx + dx / d * r; o.z = cz + dz / d * r; } else { const l = o.x - b.x0, rr = b.x1 - o.x, t = o.z - b.z0, bb = b.z1 - o.z, m = Math.min(l, rr, t, bb); if (m === l) o.x = b.x0 - r; else if (m === rr) o.x = b.x1 + r; else if (m === t) o.z = b.z0 - r; else o.z = b.z1 + r; } }
  }
}
function pushOut(o, r, doors) { pushOff(o, r, BOX); if (doors) pushOff(o, r, DOORS); clampIn(o, r); }
function clampIn(o, r = 0.2) { o.x = Math.max(X0 + r, Math.min(X1 - r, o.x)); o.z = Math.max(Z0 + r, Math.min(Z1 - r, o.z)); }

export default {
  id: 'narc', title: 'THE NARC', color: '#B07CFF', phoneBg: '#120B1A', music: 'narc', musicVol: 0.4,
  tagline: 'Everyone came as a bedsheet. One of them is a cop.',
  tags: ['Who did it', 'Narcs vs guests', '5 minutes'],
  story: 'Costume party. Everybody came as a bedsheet ghost because nobody tried. Somewhere under one of those sheets is a NARC: an undercover cop who wants this party shut down. The nosy neighbour came over to sniff around. The drunk uncle just wants to go in the pool. The house is full of sheets, and most of them are randoms. Finish the chores before sunrise, and find the narc before the narc finds you.',
  how: ['Your phone tells you who you are: GUEST, NOSY NEIGHBOUR, DRUNK UNCLE or NARC. Keep it to yourself.', 'Every sheet looks the same, and most are randoms. Your phone says which room you are in.', 'Guests hold USE at chores (two-stop chores: you carry the stuff, and everyone sees it). Narcs tap USE by a sheet to BUST it, ALARM to sabotage the room they stand in, ALARM at a dog door to crawl through.', 'ALARM by a body (or at the kitchen table, once each): PARTY MEETING. Read what the house heard, argue, vote. The loser goes in the pool.'],
  phone: 'Stick: walk (you are a sheet. Find yourself).\nUSE: hold at a chore (narc: tap by a sheet to BUST).\nALARM: by a body or at the table: PARTY MEETING. Narc: sabotage this room, or crawl through a dog door. Nosy: sniff a sheet.',
  drinks: 'Narcs win: every guest drinks 2. Narc caught: each narc drinks 3. The drunk uncle in the pool hands out 3 (dry uncle drinks 1). Voting out an innocent: 1 sip. First one busted: 1. The best party animal hands out 2.',
  wins: 'Guests win by finishing the chores or catching every narc. Narcs win by thinning the herd, the cops, a kitchen fire, or sunrise. The drunk uncle wins by getting thrown in the pool.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = !!ctx.test, SPD = TEST ? 3 : 1;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const CLOCK = Math.max(30, ctx.opt('narct', 300)), VOTE = Math.max(5, ctx.opt('ncvote', 60)), COOL = Math.max(1, ctx.opt('nccool', 20)), PER = Math.max(1, Math.min(8, ctx.opt('nctasks', n <= 4 ? 7 : 6)));
    const SABC = Math.max(1, ctx.opt('ncsab', 30)), ROLES = ctx.opt('ncroles', 1) > 0;
    const NN = Math.max(0, Math.min(n - 1, ctx.opt('narcs', n >= 6 ? 2 : n >= 2 ? 1 : 0)));
    const GUESTS = Math.max(0, Math.min(8, ctx.opt('ncguests', Math.max(4, 12 - n))));
    const scene = new THREE.Scene(), NIGHT = new THREE.Color(0x0c0812), DAWN = new THREE.Color(0x5a2f4a); scene.background = NIGHT.clone();
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 120), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const CAM = {
      play: { p: V3(0, 23.9, 11.9), t: V3(0, 0, 0.75) }, find: { p: V3(0, 13.2, 13.4), t: V3(0, 0, 4.7) }, meet: { p: V3(0, 5.3, 12.0), t: V3(0, -0.15, 1.6) }, over: { p: V3(0, 3.7, 10.3), t: V3(0, 1.45, 1.6) },
      street: { p: V3(2.2, 2.0, 25.5), t: V3(-0.6, 3.3, 7.5) }, pool: { p: V3(9.1, 4.5, 11.4), t: V3(9.1, 1.1, 3.0) },
    };
    const camP = CAM.play.p.clone(), camT = CAM.play.t.clone(); camera.position.copy(camP); camera.lookAt(camT);
    const HEMI_N = new THREE.Color(0xe9e0ff), HEMI_D = new THREE.Color(0xffd2b0);
    const hemi = new THREE.HemisphereLight(0xe9e0ff, 0x2a2233, 1.5); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0dd, 1.3); sun.position.set(-6, 22, 9); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 }); sun.shadow.bias = -0.0008; scene.add(sun);
    // the kitchen fire's light is always there (at 0), so lighting it never makes the GPU rebuild every material
    const fireL = new THREE.PointLight(0xff7a2a, 0, 7, 1.6); fireL.position.set(4.1, 1.7, 1.2); scene.add(fireL);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['nc-bust', 'kenney-impact/impactPunch_heavy_001.ogg'], ['nc-bell', 'kenney-impact/impactBell_heavy_001.ogg'], ['nc-done', 'kenney-interface/confirmation_002.ogg'], ['nc-sab', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['nc-splash', 'kenney-impact/impactSoft_heavy_002.ogg'], ['nc-win', 'kenney-jingles/jingles_PIZZI03.ogg'], ['nc-flap', 'kenney-impact/impactPlank_medium_001.ogg'], ['nc-pop', 'kenney-scifi/explosionCrunch_002.ogg'], ['nc-door', 'kenney-scifi/doorClose_000.ogg']]) ctx.sound(nm, f);
    const sfx = (k, alt, v = 1) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the floor: one painted canvas (rooms, tiles, grass, confetti, the chores' names, the fixes, the dog doors) -----
    const YARD_N = new THREE.Color(0x2b4038), YARD_D = new THREE.Color(0x7a6a5c);
    const lawnTx = (() => { // mown grass, a tile of it
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#b9c4b4'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#ccd6c6'; x.fillRect(0, 0, 64, 128);
      for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < 0.5 ? '#a3b19d' : '#dbe3d4'; x.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 4); }
      const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 20); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const yardM = keep(new THREE.MeshStandardMaterial({ color: YARD_N.clone(), roughness: 1, map: lawnTx }));
    {
      const PX = 40, c = document.createElement('canvas'); c.width = (X1 - X0) * PX; c.height = (Z1 - Z0) * PX; const x = c.getContext('2d');
      const R = (x0, z0, x1, z1) => [(x0 - X0) * PX, (z0 - Z0) * PX, (x1 - x0) * PX, (z1 - z0) * PX];
      for (const r of ROOMS) {
        x.fillStyle = r.col; x.fillRect(...R(r.x0, r.z0, r.x1, r.z1));
        const [rx, rz, rw, rh] = R(r.x0, r.z0, r.x1, r.z1);
        if (r.id === 'BATHROOM' || r.id === 'KITCHEN') { x.fillStyle = '#00000018'; for (let a = 0; a < rw; a += 40) for (let b = 0; b < rh; b += 40) if (((a + b) / 40) % 2) x.fillRect(rx + a, rz + b, 40, 40); }
        else if (r.id === 'BACKYARD') { for (let i = 0; i < 1400; i++) { x.fillStyle = Math.random() < 0.5 ? '#4b8a43' : '#356b30'; x.fillRect(rx + Math.random() * rw, rz + Math.random() * rh, 2, 5); } }
        else if (r.id === 'GARAGE') { x.fillStyle = '#00000022'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(rx + Math.random() * rw, rz + Math.random() * rh, 10 + Math.random() * 26, 0, 7); x.fill(); } }
        else { x.strokeStyle = '#00000020'; x.lineWidth = 2; for (let a = 0; a < rh; a += 22) { x.beginPath(); x.moveTo(rx, rz + a); x.lineTo(rx + rw, rz + a); x.stroke(); } }
        x.save(); x.font = '800 56px Oxanium, system-ui, sans-serif'; x.fillStyle = '#ffffff20'; x.textAlign = 'center'; x.fillText(r.id, rx + rw / 2, rz + rh / 2 + 18, rw - 30); x.restore();
      }
      x.fillStyle = '#5a3b26'; x.fillRect(...R(-3.4, -6.9, 1.6, -2.4)); // the living room rug
      x.fillStyle = '#7B4E8E'; x.fillRect(...R(-3.25, -6.75, 1.45, -2.55));
      // confetti and spilled stuff, the night so far
      const CF = ['#FF6FB5', '#3AA8FF', '#57D26B', '#FFD23A', '#B07CFF', '#FF6A2B'];
      for (let i = 0; i < 420; i++) { const r = ROOMS[i % 3 === 0 ? 3 : 2]; x.fillStyle = CF[i % CF.length] + 'aa'; x.save(); x.translate((r.x0 + 0.3 + Math.random() * (r.x1 - r.x0 - 0.6) - X0) * PX, (r.z0 + 0.3 + Math.random() * (r.z1 - r.z0 - 0.6) - Z0) * PX); x.rotate(Math.random() * 3); x.fillRect(-3, -1.5, 6, 3); x.restore(); }
      for (const [sx, sz, sr] of [[-1.2, 6.6, 0.5], [2.4, -2.2, 0.4], [8.0, 6.9, 0.45], [-7.2, 2.2, 0.55]]) { x.fillStyle = '#00000022'; x.beginPath(); x.ellipse((sx - X0) * PX, (sz - Z0) * PX, sr * PX, sr * PX * 0.6, 0.4, 0, 7); x.fill(); }
      const marks = [...SPOTS.map(s => ({ ...s, c: 'job', label: s.id })), { ...FUSE, c: 'fix', label: 'FUSE BOX' }, ...EXT.map(e => ({ ...e, c: 'fix', label: 'FIRE EXT.' })), ...DOGS.map(d => ({ ...d, c: 'dog', label: 'DOG DOOR' }))];
      for (const s of marks) {
        const cx = (s.x - X0) * PX, cz = (s.z - Z0) * PX, col = s.c === 'fix' ? '#FF5A4A' : s.c === 'dog' ? '#C79A62' : '#FFE08A';
        x.strokeStyle = col; x.lineWidth = 4; x.setLineDash([8, 6]); x.beginPath(); if (s.c === 'dog') x.rect(cx - 16, cz - 16, 32, 32); else x.arc(cx, cz, 0.5 * PX, 0, 7); x.stroke(); x.setLineDash([]);
        if (s.c === 'dog') { x.fillStyle = col; x.beginPath(); x.arc(cx, cz + 4, 6, 0, 7); x.fill(); for (const [a, b] of [[-7, -6], [-2, -9], [3, -9], [8, -6]]) { x.beginPath(); x.arc(cx + a, cz + b, 2.6, 0, 7); x.fill(); } }
        const [ox, oz] = LBL[s.id] || [0, s.z > 6 ? -0.8 : 0.95], lx = cx + ox * PX, ly = cz + oz * PX;
        x.font = `800 ${s.c === 'job' ? 15 : 12}px Oxanium, system-ui, sans-serif`; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#120B1A'; x.strokeText(s.label, lx, ly); x.fillStyle = s.c === 'fix' ? '#FF8A7A' : s.c === 'dog' ? '#E9C79A' : '#FFE9B0'; x.fillText(s.label, lx, ly);
      }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 }))); fl.rotation.x = -PI / 2; fl.receiveShadow = true; scene.add(fl);
      // the street and the lawn around the house, so the house sits on something (it goes pink at sunrise)
      const yard = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 60)), yardM); yard.rotation.x = -PI / 2; yard.position.y = -0.02; scene.add(yard);
    }
    // ----- walls, furniture, party mess and the street out front: all baked into one mesh -----
    const house = new THREE.Group();
    {
      const WH = 1.05;
      for (const b of BOX) if (b.wall) { const w = b.x1 - b.x0, d = b.z1 - b.z0; house.add(P(new THREE.BoxGeometry(w, WH, d), 0xEDE3D2, [(b.x0 + b.x1) / 2, WH / 2, (b.z0 + b.z1) / 2]), P(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04), 0x3a2a4a, [(b.x0 + b.x1) / 2, WH + 0.04, (b.z0 + b.z1) / 2])); }
      const F = k => FURN.find(f => f.k === k), mid = f => [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2], sz = f => [f.x1 - f.x0, f.z1 - f.z0];
      const box = (k, h, col, y0 = 0) => { const f = F(k), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, h, d), col, [x, y0 + h / 2, z])); };
      const cup = (x, z, r = 0) => house.add(P(new THREE.CylinderGeometry(0.07, 0.05, 0.15, 7), 0xE23B3B, [x, r ? 0.06 : 0.075, z], r ? { r: [PI / 2, r, 0] } : undefined));
      // kitchen: the meeting table with its bell, chairs, the keg, the counter and microwave, the extinguisher
      box('table', 0.08, 0x7a4a2a, 0.72); for (const [sx, sz2] of [[-1.1, 2.9], [1.1, 2.9], [-1.1, 4.1], [1.1, 4.1]]) house.add(P(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), 0x4a2e1a, [sx, 0.36, sz2]));
      house.add(P(new THREE.SphereGeometry(0.22, 12, 8, 0, PI * 2, 0, PI / 2), 0xFFD23A, [0, 0.8, 3.5]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8), 0x222222, [0, 1.04, 3.5]));
      for (let i = 0; i < 6; i++) house.add(P(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), i % 2 ? 0xE23B3B : 0xEDEDED, [-0.9 + i * 0.36, 0.87, 3.1 + (i % 2) * 0.7]));
      { const f = F('keg'), [x, z] = mid(f); house.add(P(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 14), 0xB8BCC2, [x, 0.45, z]), P(new THREE.TorusGeometry(0.36, 0.04, 6, 18), 0x6a6e74, [x, 0.25, z], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.36, 0.04, 6, 18), 0x6a6e74, [x, 0.65, z], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), 0x222222, [x, 1.05, z])); }
      box('counter', 0.9, 0xE6E0D6); house.add(P(new THREE.BoxGeometry(0.6, 0.35, 0.5), 0x2a2a2e, [4.4, 1.08, 1.2]), P(new THREE.BoxGeometry(0.32, 0.22, 0.02), 0x5fd7ff, [4.12, 1.08, 1.2], { r: [0, PI / 2, 0] }));
      house.add(P(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14), 0x333338, [4.4, 0.96, 0.35]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14), 0x333338, [4.4, 0.96, 2.05])); // the stove's pans
      for (let i = 0; i < 3; i++) house.add(P(new THREE.BoxGeometry(0.62, 0.06, 0.62), 0xD9B27A, [2.2 + i * 0.06, 0.03 + i * 0.06, 6.9 - i * 0.05], { r: [0, i * 0.35, 0] })); // pizza boxes
      for (const [x, z, r] of [[-2.6, 5.8, 0], [1.6, 6.2, 0.6], [3.2, 4.4, 0], [-3.3, 1.8, 1.2]]) cup(x, z, r);
      // the extinguishers, hung by the two fire spots (one in the kitchen, one out on the patio)
      for (const [x, z] of [[-4.72, 0.05], [5.28, 1.0]]) house.add(P(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10), 0xD21F1F, [x, 0.32, z]), P(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), 0x222222, [x, 0.66, z]), P(new THREE.BoxGeometry(0.18, 0.04, 0.04), 0x222222, [x, 0.7, z]));
      // living room: couch, TV, the big speaker, the disco ball, pizza on the floor
      { const f = F('couch'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.42, d), 0xC0503A, [x, 0.21, z]), P(new THREE.BoxGeometry(w, 0.5, 0.24), 0xA8412F, [x, 0.55, f.z0 + 0.12]), P(new THREE.BoxGeometry(0.24, 0.6, d), 0xA8412F, [f.x0 + 0.12, 0.3, z]), P(new THREE.BoxGeometry(0.24, 0.6, d), 0xA8412F, [f.x1 - 0.12, 0.3, z])); }
      box('tv', 0.45, 0x3a2a20); house.add(P(new THREE.BoxGeometry(1.7, 0.95, 0.08), 0x111116, [-2, 0.95, -7.65]));
      { const f = F('speaker'), [x, z] = mid(f); house.add(P(new THREE.BoxGeometry(1.2, 1.4, 0.9), 0x1d1d22, [x, 0.7, z]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), 0x55555f, [x, 0.95, f.z1 + 0.01], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14), 0x55555f, [x, 0.4, f.z1 + 0.01], { r: [PI / 2, 0, 0] })); }
      house.add(P(new THREE.IcosahedronGeometry(0.3, 1), 0xD8D8E8, [-0.9, 2.3, -4.6]));
      house.add(P(new THREE.BoxGeometry(0.62, 0.06, 0.62), 0xD9B27A, [0.9, 0.03, -3.2], { r: [0, 0.5, 0] }), P(new THREE.BoxGeometry(0.62, 0.02, 0.3), 0xE8A33A, [0.9, 0.07, -3.0], { r: [0.3, 0.5, 0] }));
      for (const [x, z, r] of [[-3.9, -6.2, 0.4], [2.6, -5.6, 0], [-0.2, -2.1, 1.1], [3.9, -2.4, 0]]) cup(x, z, r);
      // bathroom: tub (with the towels on its edge), toilet, sink
      { const f = F('tub'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.55, d), 0xF4F4F4, [x, 0.28, z]), P(new THREE.BoxGeometry(w - 0.3, 0.04, d - 0.3), 0x8fd3ff, [x, 0.5, z])); }
      for (let i = 0; i < 3; i++) house.add(P(new THREE.BoxGeometry(0.42, 0.08, 0.34), [0xFF7FB8, 0x5FE0D0, 0xFFD23A][i], [-10.62, 0.6 + i * 0.085, -1.6], { r: [0, i * 0.2, 0] }));
      { const f = F('toilet'), [x, z] = mid(f); house.add(P(new THREE.BoxGeometry(0.9, 0.7, 0.35), 0xF4F4F4, [x, 0.35, f.z0 + 0.18]), P(new THREE.CylinderGeometry(0.3, 0.24, 0.42, 12), 0xF4F4F4, [x + 0.05, 0.21, z + 0.3])); }
      box('sink', 0.85, 0xF4F4F4); house.add(P(new THREE.BoxGeometry(1.1, 0.7, 0.04), 0xBFE6F2, [-7.5, 1.45, -7.82]));
      // garage: beer pong, fridge, fuse box, junk
      box('pong', 0.06, 0x2f6fb0, 0.76); for (const sx of [-10.4, -8.6]) for (const sz2 of [4.4, 5.4]) house.add(P(new THREE.BoxGeometry(0.06, 0.76, 0.06), 0x444444, [sx, 0.38, sz2]));
      for (let i = 0; i < 6; i++) house.add(P(new THREE.CylinderGeometry(0.07, 0.05, 0.14, 8), 0xE23B3B, [-10.35 + (i % 3) * 0.16, 0.89, 4.75 + (i / 3 | 0) * 0.16]));
      box('fridge', 1.7, 0xD9D9DE); house.add(P(new THREE.BoxGeometry(0.4, 0.06, 0.04), 0x888888, [-5.9, 1.2, 6.98]));
      house.add(P(new THREE.BoxGeometry(0.2, 0.6, 0.7), 0x9a9a9a, [-12.72, 1.0, 6.5]), P(new THREE.BoxGeometry(0.04, 0.1, 0.1), 0xFF3B30, [-12.6, 1.12, 6.5]));
      for (const [x, z, s] of [[-12.2, 1.0, 0.6], [-11.5, 1.1, 0.45], [-6, 1.1, 0.5]]) house.add(P(new THREE.BoxGeometry(s, s, s), 0xA98455, [x, s / 2, z], { r: [0, s * 3, 0] }));
      // bedroom: bed with Dave in it, the coat pile
      { const f = F('bed'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.45, d), 0x6b4a30, [x, 0.22, z]), P(new THREE.BoxGeometry(w - 0.1, 0.18, d - 0.1), 0xE8E2F0, [x, 0.54, z]), P(new THREE.BoxGeometry(w - 0.2, 0.2, d * 0.7), 0x5560a8, [x, 0.66, z + d * 0.12]), P(new THREE.BoxGeometry(0.8, 0.14, 0.5), 0xFFFFFF, [x, 0.68, f.z0 + 0.4]));
        house.add(P(new THREE.SphereGeometry(0.22, 12, 8), 0xF0C9A0, [x + 0.1, 0.84, f.z0 + 0.45]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xF0C9A0, [x + 0.85, 0.82, z + 0.8])); }
      for (let i = 0; i < 7; i++) house.add(P(new THREE.BoxGeometry(0.7, 0.08, 0.45), [0x2b2b2b, 0x8a3b2b, 0x2b4b8a, 0x6b6b3b, 0x4a2b5a][i % 5], [7.5 + (rnd() - 0.5) * 0.6, 0.05 + i * 0.05, -1.7 + (rnd() - 0.5) * 0.5], { r: [0, rnd() * 3, 0] }));
      // backyard: pool (deck, water), grill, the cooler, string lights, cups in the grass
      { const f = F('pool'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.1, d), 0xE9E4D8, [x, 0.05, z])); }
      box('grill', 0.95, 0x222226); house.add(P(new THREE.BoxGeometry(0.75, 0.05, 1.1), 0x777777, [12.45, 0.98, 7.27]));
      for (let i = 0; i < 4; i++) house.add(P(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10), 0x6a3a1a, [12.3 + (i % 2) * 0.28, 1.02, 7.0 + (i / 2 | 0) * 0.45]));
      { const f = F('cooler'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.5, d), 0x2F6FD0, [x, 0.25, z]), P(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04), 0xF4F4F4, [x, 0.54, z])); }
      for (let i = 0; i < 11; i++) house.add(P(new THREE.SphereGeometry(0.07, 6, 5), [0xFFD23A, 0xFF6FB5, 0x57D26B, 0x3AA8FF][i % 4], [5.3 + i * 0.72, 1.15 - Math.sin(i / 10 * PI) * 0.15, 7.85]));
      for (const [x, z, r] of [[7.3, 6.5, 0.8], [10.2, 1.2, 0], [12.2, 3.4, 1.4]]) cup(x, z, r);
      // the dog doors' frames (the flaps swing on their own)
      for (const g of DOGS) house.add(P(new THREE.BoxGeometry(0.04, 0.66, 0.74), 0x3a2414, [g.wx + g.s * 0.02, 0.33, g.z]));
      // balloons, tied to things
      for (const [bx, bz] of [[-4.5, -1.6], [2.6, 7.5], [12.4, 0.6], [-1.3, 8.7], [1.3, 8.7]]) for (let i = 0; i < 3; i++) {
        const a = i * 2.1, x = bx + Math.cos(a) * 0.18, z = bz + Math.sin(a) * 0.18, y = 1.55 + i * 0.12;
        house.add(P(new THREE.SphereGeometry(0.2, 10, 8), [0xFF6FB5, 0xFFD23A, 0xB07CFF][i], [x, y, z], { s: [1, 1.15, 1] }), P(new THREE.CylinderGeometry(0.008, 0.008, y - 0.2, 3), 0xEEEEEE, [(x + bx) / 2, (y - 0.2) / 2, (z + bz) / 2]));
      }
      // out front: the door, the mat, string lights, the sidewalk, the road, a parked car and the mailbox
      house.add(P(new THREE.BoxGeometry(1.0, 1.0, 0.05), 0x6b3a1e, [0, 0.5, 8.18]), P(new THREE.SphereGeometry(0.04, 6, 5), 0xFFD23A, [0.35, 0.5, 8.22]), P(new THREE.BoxGeometry(1.2, 0.02, 0.6), 0x8a5a2a, [0, 0.01, 8.6]));
      for (let i = 0; i < 18; i++) house.add(P(new THREE.SphereGeometry(0.06, 6, 5), [0xFFD23A, 0xFF6FB5, 0x57D26B, 0x3AA8FF][i % 4], [-6.8 + i * 0.8, 1.12 - Math.abs(Math.sin(i * 0.9)) * 0.12, 8.2]));
      house.add(P(new THREE.BoxGeometry(40, 0.03, 1.6), 0x6a6470, [0, 0.0, 9.9]), P(new THREE.BoxGeometry(40, 0.02, 6.5), 0x26222c, [0, -0.005, 13.95]));
      for (let i = 0; i < 9; i++) house.add(P(new THREE.BoxGeometry(1.4, 0.03, 0.14), 0xE9D9A0, [-17 + i * 4.2, 0.01, 13.9]));
      house.add(P(new THREE.BoxGeometry(3.2, 0.55, 1.5), 0xB8403A, [-6.2, 0.5, 12.2]), P(new THREE.BoxGeometry(1.8, 0.5, 1.3), 0x2a2630, [-6.4, 1.0, 12.2]));
      for (const [wx, wz] of [[-7.3, 11.45], [-5.1, 11.45], [-7.3, 12.95], [-5.1, 12.95]]) house.add(P(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 10), 0x141414, [wx, 0.3, wz], { r: [PI / 2, 0, 0] }));
      house.add(P(new THREE.BoxGeometry(0.08, 1.0, 0.08), 0x5a3a22, [3.6, 0.5, 9.4]), P(new THREE.BoxGeometry(0.45, 0.32, 0.3), 0x2b4b8a, [3.6, 1.1, 9.4]), P(new THREE.BoxGeometry(0.04, 0.2, 0.08), 0xD21F1F, [3.85, 1.25, 9.4]));
      // the garden round the house: a path to the door, hedges down both sides and along the back, a few trees
      house.add(P(new THREE.BoxGeometry(1.5, 0.02, 0.95), 0x8a8492, [0, 0.0, 8.65]));
      const bush = (x, z, k) => house.add(P(new THREE.IcosahedronGeometry(0.62 * k, 1), [0x2f5a3c, 0x376846, 0x2a5038][Math.abs(Math.round(x * 3 + z * 5)) % 3], [x, 0.35 * k, z], { s: [1.15, 1, 1.05] }));
      for (let i = 0; i < 15; i++) { bush(-14.2 - (i % 2) * 0.15, -8.4 + i * 1.15, 1); bush(14.2 + (i % 2) * 0.15, -8.4 + i * 1.15, 1); }
      for (let i = 0; i < 25; i++) bush(-13.8 + i * 1.15, -9.1 - (i % 2) * 0.12, 0.95);
      for (const [x, z, k] of [[-17.4, -5.5, 1.2], [-16.8, 3.6, 0.95], [17.3, -6.2, 1.1], [17.0, 2.4, 1.25]]) house.add(P(new THREE.CylinderGeometry(0.16, 0.22, 1.2 * k, 6), 0x4a3222, [x, 0.6 * k, z]), P(new THREE.IcosahedronGeometry(1.25 * k, 1), 0x2c5a40, [x, 1.9 * k, z]), P(new THREE.IcosahedronGeometry(0.85 * k, 1), 0x3a7050, [x - 0.35 * k, 2.75 * k, z + 0.2]));
      bake(house, [], { shadows: true }); house.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); scene.add(house);
      const water = new THREE.Mesh(keep(new THREE.BoxGeometry(3.8, 0.04, 2.6)), keep(new THREE.MeshStandardMaterial({ color: 0x37b6e8, roughness: 0.15, metalness: 0.1, emissive: 0x0a3a55, emissiveIntensity: 0.6 }))); water.position.set(9.1, 0.11, 3.5); scene.add(water);
    }
    // ----- the front of the house, only for the opening shot from the street: a real house with the party in its windows -----
    const front = new THREE.Group();
    {
      const f = new THREE.Group(), Z = 8.35, WALL = 0x6d5f93;
      f.add(P(new THREE.BoxGeometry(17.4, 4.3, 0.3), WALL, [0, 2.15, Z])); for (let i = 1; i < 9; i++) f.add(P(new THREE.BoxGeometry(17.44, 0.035, 0.32), 0x574a78, [0, i * 0.47, Z]));
      f.add(P(new THREE.ConeGeometry(0.7071, 1, 4).rotateY(PI / 4), 0x33263f, [0, 6.0, Z - 3.2], { s: [19.4, 3.4, 8.4] }), P(new THREE.BoxGeometry(18.4, 0.22, 0.9), 0xEDE3D2, [0, 4.35, Z + 0.1]), P(new THREE.BoxGeometry(0.9, 1.9, 0.9), 0x8a4a3e, [4.7, 6.3, Z - 2.6]), P(new THREE.BoxGeometry(1.1, 0.2, 1.1), 0x5e3029, [4.7, 7.3, Z - 2.6]));
      f.add(P(new THREE.BoxGeometry(2.6, 1.9, 1.2), WALL, [0, 5.15, Z - 0.5]), P(new THREE.ConeGeometry(0.7071, 1, 4).rotateY(PI / 4), 0x33263f, [0, 6.55, Z - 0.5], { s: [3.3, 1.1, 2.2] })); // the attic window's box
      f.add(P(new THREE.BoxGeometry(1.5, 2.5, 0.1), 0xEDE3D2, [0, 1.25, Z + 0.16]), P(new THREE.BoxGeometry(1.15, 2.25, 0.12), 0xB8322E, [0, 1.13, Z + 0.2]), P(new THREE.SphereGeometry(0.07, 8, 6), 0xFFD23A, [0.42, 1.1, Z + 0.3]), P(new THREE.BoxGeometry(2.2, 0.16, 0.8), 0x8a8492, [0, 0.08, Z + 0.5]), P(new THREE.BoxGeometry(2.6, 0.14, 1.0), 0xEDE3D2, [0, 2.75, Z + 0.55]));
      const WIN = [[-6.6, 1.95, 2.2, 1.7], [-3.3, 1.95, 2.2, 1.7], [3.3, 1.95, 2.2, 1.7], [6.6, 1.95, 2.2, 1.7], [0, 5.2, 1.5, 1.2]];
      for (const [x, y, w, h] of WIN) f.add(P(new THREE.BoxGeometry(w + 0.28, h + 0.28, 0.1), 0xEDE3D2, [x, y, Z + 0.13]), P(new THREE.BoxGeometry(w + 0.5, 0.12, 0.3), 0xEDE3D2, [x, y - h / 2 - 0.12, Z + 0.22]));
      for (let i = 0; i < 30; i++) f.add(P(new THREE.SphereGeometry(0.075, 6, 5), [0xFFD23A, 0xFF6FB5, 0x57D26B, 0x3AA8FF][i % 4], [-8.6 + i * 0.593, 4.12 - Math.abs(Math.sin(i * 0.63)) * 0.3, Z + 0.4]));
      for (const x of [-7.6, -6.4, -5.2, -4.0, -2.4, 2.4, 4.4, 5.6, 6.8, 7.9]) f.add(P(new THREE.IcosahedronGeometry(0.5, 1), 0x2f5a3c, [x, 0.3, Z + 0.6], { s: [1.3, 1, 0.9] }));
      bake(f, [], { shadows: false }); front.add(f);
      // the windows: light, and somebody in a sheet in most of them (one picture, five panes)
      const cv = document.createElement('canvas'); cv.width = 640; cv.height = 128; const x = cv.getContext('2d');
      const BG = [['#ffd98a', '#f0a545'], ['#ff9fd0', '#b3489a'], ['#a8d8ff', '#4f77d8'], ['#ffd98a', '#f0a545'], ['#c9f2a0', '#4ea85c']], WHO = [[[34, 1], [92, 0.8]], [[64, 1.1]], [[40, 0.85], [88, 1.05]], [[78, 1]], [[64, 1.15]]];
      WIN.forEach((_, i) => {
        x.save(); x.beginPath(); x.rect(i * 128, 0, 128, 128); x.clip(); x.translate(i * 128, 0); const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, BG[i][0]); g.addColorStop(1, BG[i][1]); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        for (const [gx, k] of WHO[i]) { x.fillStyle = '#2a1838'; x.beginPath(); x.moveTo(gx - 27 * k, 130); x.quadraticCurveTo(gx - 24 * k, 128 - 82 * k, gx, 128 - 84 * k); x.quadraticCurveTo(gx + 24 * k, 128 - 82 * k, gx + 27 * k, 130); x.fill(); x.fillStyle = BG[i][0]; for (const e of [-8, 8]) { x.beginPath(); x.ellipse(gx + e * k, 128 - 58 * k, 4 * k, 6.5 * k, 0, 0, 7); x.fill(); } }
        x.fillStyle = '#EDE3D2'; x.fillRect(61, 0, 6, 128); x.fillRect(0, 58, 128, 6); x.restore();
      });
      const wt = keep(new THREE.CanvasTexture(cv)); wt.colorSpace = THREE.SRGBColorSpace;
      const panes = keep(mergeGeometries(WIN.map(([wx, y, w, h], i) => { const g = new THREE.PlaneGeometry(w, h).translate(wx, y, Z + 0.2), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 5); return g; })));
      front.add(new THREE.Mesh(panes, keep(new THREE.MeshBasicMaterial({ map: wt }))), starField(keep, 220, { r: 60, size: 2 }), moonCard(keep, [9.6, 10.2, -4], 1.5, { at: [2.2, 2, 25.5] }));
      scene.add(front);
    }
    // a chore that is done gets a little gold ring over it; the PARTY METER counts them
    const chkM = keep(new THREE.MeshBasicMaterial({ color: 0xFFD23A, transparent: true, opacity: 0.0, depthWrite: false }));
    const chkG = keep(new THREE.TorusGeometry(0.42, 0.06, 6, 24)), flash = SPOTS.map(s => { const m = new THREE.Mesh(chkG, keep(chkM.clone())); m.rotation.x = -PI / 2; m.position.set(s.x, 0.06, s.z); m.visible = false; scene.add(m); return { m, t: 0 }; });
    // the party's moving bits: disco spots, the locked doors, the dog door flaps, the flood, the kitchen fire, the splash
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q0 = new THREE.Quaternion(), E3 = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), TC = new THREE.Color();
    const DC = [0xFF6FB5, 0x3AA8FF, 0x57D26B, 0xFFD23A, 0xB07CFF, 0xFF5A4A, 0x5FE0FF];
    const discoI = keep(new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.55, 18).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })), DC.length));
    DC.forEach((c, i) => discoI.setColorAt(i, TC.set(c))); discoI.frustumCulled = false; scene.add(discoI);
    // glows on the floor: the TV, the pool, the grill, the string lights, the fire, the cops out front (one additive mesh). In the dark they are what you see
    const softTx = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); return keep(new THREE.CanvasTexture(c)); };
    const glowTx = softTx(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#ffffff7a'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const GLOWS = [
      { k: 'tv', x: -2, z: -6.7, w: 2.8, d: 2.0, c: 0x4a7cff }, { k: 'pool', x: 9.1, z: 3.5, w: 5.8, d: 4.4, c: 0x2fd2ff, y: 0.14 }, { k: 'grill', x: 12.2, z: 6.7, w: 2.0, d: 1.7, c: 0xff6a1a },
      { k: 'fridge', x: -5.9, z: 6.5, w: 1.7, d: 1.3, c: 0xbfe6ff }, { k: 'mirror', x: -7.5, z: -7.0, w: 1.8, d: 1.2, c: 0xd8f4ff }, { k: 'speaker', x: 4, z: -6.3, w: 2.4, d: 1.8, c: 0xb07cff },
      { k: 'lamp', x: 6.6, z: 7.3, w: 2.4, d: 1.3, c: 0xffc76a }, { k: 'lamp', x: 9.4, z: 7.3, w: 2.4, d: 1.3, c: 0xff8ac8 }, { k: 'lamp', x: 12.0, z: 7.4, w: 1.8, d: 1.1, c: 0x9ad8ff },
      { k: 'lamp', x: -4.6, z: 8.9, w: 3.2, d: 1.4, c: 0xffc76a }, { k: 'lamp', x: 0, z: 8.9, w: 3.2, d: 1.4, c: 0xff8ac8 }, { k: 'lamp', x: 4.6, z: 8.9, w: 3.2, d: 1.4, c: 0x9ad8ff },
      { k: 'fuse', x: -12.3, z: 6.5, w: 1.5, d: 1.5, c: 0xff3b30 }, { k: 'fire', x: 3.6, z: 1.2, w: 4.2, d: 4.4, c: 0xff7a2a },
      { k: 'copR', x: -3.2, z: 9.9, w: 6.5, d: 2.8, c: 0xff2030 }, { k: 'copB', x: 3.2, z: 9.9, w: 6.5, d: 2.8, c: 0x2a5cff },
    ];
    const glowI = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: glowTx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })), GLOWS.length));
    GLOWS.forEach((g, i) => { V.set(g.x, g.y || 0.045, g.z); S.set(g.w, 1, g.d); M.compose(V, Q0, S); glowI.setMatrixAt(i, M); glowI.setColorAt(i, TC.set(0)); }); glowI.frustumCulled = false; glowI.renderOrder = 2; scene.add(glowI);
    // a sabotage's fix spots: rings pulsing out of the floor and a FIX HERE sign over each (red; green while somebody holds USE there)
    const beamI = keep(new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.4, 0.55, 32).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })), 4));
    for (let i = 0; i < 4; i++) beamI.setColorAt(i, TC.set(0)); beamI.visible = false; beamI.frustumCulled = false; beamI.renderOrder = 3; scene.add(beamI);
    const fixTags = [0, 1].map(() => { const t = ctx.nameTag('FIX HERE', '#ffffff', { scale: 1.5 }); t.visible = false; scene.add(t); keep(t.material.map); keep(t.material); return t; });
    const doorI = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.7 })), DOORS.length)); doorI.visible = false; doorI.frustumCulled = false; scene.add(doorI);
    const flapG = keep(new THREE.BoxGeometry(0.04, 0.5, 0.58)); flapG.translate(0, -0.25, 0);
    const flapI = keep(new THREE.InstancedMesh(flapG, keep(new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 })), DOGS.length)); flapI.frustumCulled = false; scene.add(flapI); const flapA = DOGS.map(() => 0);
    const floodM = keep(new THREE.MeshStandardMaterial({ color: 0x3fa9d8, transparent: true, opacity: 0, roughness: 0.1, metalness: 0.1, depthWrite: false }));
    const flood = new THREE.Mesh(keep(new THREE.PlaneGeometry(-5 - X0, Z1 - Z0)), floodM); flood.rotation.x = -PI / 2; flood.position.set((X0 - 5) / 2, 0.04, 0); flood.visible = false; scene.add(flood);
    const fireG = new THREE.Group(); fireG.visible = false; scene.add(fireG);
    { const at = [[4.4, 0.35], [4.3, 1.2], [4.45, 2.05]];
      fireG.add(new THREE.Mesh(keep(mergeGeometries(at.map(([x, z]) => new THREE.ConeGeometry(0.32, 0.95, 7).translate(x, 0.9 + 0.47, z)))), keep(new THREE.MeshBasicMaterial({ color: 0xFF5A1A }))),
        new THREE.Mesh(keep(mergeGeometries(at.map(([x, z]) => new THREE.ConeGeometry(0.17, 0.55, 6).translate(x, 0.9 + 0.28, z)))), keep(new THREE.MeshBasicMaterial({ color: 0xFFD23A })))); }
    const ringM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.5, 0.64, 28).rotateX(-PI / 2)), ringM); ring.position.set(9.1, 0.16, 3.5); ring.visible = false; scene.add(ring);
    // ----- particles: one instanced mesh for every puff, splash, sparkle, smoke and firework -----
    const PMAX = 160, PT = [];
    const partI = keep(new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.1, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), PMAX));
    for (let i = 0; i < PMAX; i++) partI.setColorAt(i, TC.set(0xffffff)); partI.frustumCulled = false; partI.count = 0; partI.visible = false; scene.add(partI);
    function emit(x, y, z, k, col, { sp = 2, up = 2, life = 0.8, size = 1, grav = 6, drag = 0 } = {}) {
      const c = new THREE.Color(col);
      for (let i = 0; i < k && PT.length < PMAX; i++) { const a = Math.random() * PI * 2, r = sp * (0.4 + Math.random() * 0.6); PT.push({ x, y, z, vx: Math.cos(a) * r, vy: up * (0.5 + Math.random() * 0.8), vz: Math.sin(a) * r, t: life * (0.6 + Math.random() * 0.5), life, size: size * (0.6 + Math.random() * 0.6), grav, drag, c }); }
    }

    // ----- the sheets: every guest and every friend is the same bedsheet ghost (one instanced mesh, one for the eyes) -----
    const sheetGeo = (() => {
      const pts = [[0.47, 0], [0.43, 0.12], [0.37, 0.45], [0.34, 0.78], [0.31, 0.96], [0.25, 1.1], [0.15, 1.2], [0.0, 1.24]].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(pts, 20), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.01) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, 0.05 + Math.sin(a * 7) * 0.05); }
      g.computeVertexNormals(); return keep(g);
    })();
    const eyeGeo = keep(mergeGeometries([-1, 1].map(s => { const e = new THREE.SphereGeometry(0.075, 8, 6); e.scale(1, 1.45, 0.6); e.translate(s * 0.11, 0.98, 0.29); return e; }).concat([(() => { const m = new THREE.SphereGeometry(0.05, 8, 6); m.scale(1.4, 0.8, 0.5); m.translate(0, 0.82, 0.32); return m; })()])));
    const W = [], MAXW = n + GUESTS, LOOSE = 8;
    const sheetM = keep(new THREE.MeshStandardMaterial({ color: 0xF3EFE7, roughness: 0.85 })), eyeM = keep(new THREE.MeshBasicMaterial({ color: 0x141018 }));
    const UT = { value: 0 };
    sheetM.onBeforeCompile = sh => {
      sh.uniforms.uT = UT;
      sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float hem = 1.0 - smoothstep(0.0, 0.62, position.y), a = atan(position.z, position.x);
          #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
          #else
          float ph = 0.0;
          #endif
          transformed.xz *= 1.0 + hem * 0.07 * sin(uT * 6.0 + a * 3.0 + ph);
          transformed.y += hem * 0.035 * sin(uT * 8.0 + a * 5.0 + ph); }`);
    };
    // the first MAXW sheets are worn; the last LOOSE are the ones that came off (they fly, then lie flat where the body is)
    const sheets = new THREE.InstancedMesh(sheetGeo, sheetM, Math.max(1, MAXW) + LOOSE), eyes = new THREE.InstancedMesh(eyeGeo, eyeM, Math.max(1, MAXW));
    for (let i = 0; i < Math.max(1, MAXW) + LOOSE; i++) { sheets.setColorAt(i, TC.set(0xffffff)); sheets.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
    const loose = Array.from({ length: LOOSE }, () => ({ t: -1, x0: 0, z0: 0, x1: 0, z1: 0, ry: 0, spin: 0 })); let looseK = 0;
    sheets.castShadow = L.sh; sheets.frustumCulled = eyes.frustumCulled = false; scene.add(sheets, eyes);
    const numTags = []; // the numbers over every sheet as each round of the party starts
    for (let i = 0; i < MAXW; i++) { const t = ctx.nameTag('#' + (i + 1), '#FFE9B0', { scale: 1.25 }); t.visible = false; scene.add(t); numTags.push(t); keep(t.material.map); keep(t.material); }
    const yell = Array.from({ length: 4 }, () => { const t = ctx.nameTag('!!', '#FF5A4A', { scale: 1.1 }); t.visible = false; scene.add(t); keep(t.material.map); keep(t.material); return t; });
    // what you carry between the two stops of a chore: a bag of ice, a stack of towels (everybody can see it)
    const iceI = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.4, 0.24, 0.3)), keep(new THREE.MeshStandardMaterial({ color: 0xBFEFFF, roughness: 0.3, emissive: 0x16303a })), Math.max(1, n)));
    const towelI = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.46, 0.14, 0.32)), keep(new THREE.MeshStandardMaterial({ color: 0xFF7FB8, roughness: 0.9 })), Math.max(1, n)));
    iceI.frustumCulled = towelI.frustumCulled = false; scene.add(iceI, towelI);
    // a passed-out friend's spirit: a little orb in their colour that can still do chores
    const orbG = keep(new THREE.SphereGeometry(0.26, 14, 10));

    // ----- the players and their roles -----
    const order = players.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const roleOf = players.map(() => 'guest'); let rk = 0;
    for (; rk < NN; rk++) roleOf[order[rk]] = 'narc';
    if (ROLES && n >= 4 && rk < n) roleOf[order[rk++]] = 'nosy';
    if (ROLES && n >= 5 && rk < n) roleOf[order[rk++]] = 'uncle';
    const teamOf = f => f.role === 'narc' ? 'narc' : f.role === 'uncle' ? 'uncle' : 'guest';
    const pickJobs = () => { const pool = JOBS.slice(); for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; } const out = []; let two = 0; for (const j of pool) { if (out.length >= PER) break; if (j.steps.length > 1) { if (two) continue; two = 1; } out.push(j.id); } return out; };
    const F = players.map((seat, i) => {
      const role = roleOf[i];
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.visible = false; scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const orb = new THREE.Group(), om = new THREE.Mesh(orbG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.7, depthWrite: false }))); orb.add(om);
      const otag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1 }); otag.position.y = 0.55; orb.add(otag); orb.visible = false; scene.add(orb);
      return { seat, i, role, ch, tag, orb, x: 0, z: 0, h: 0, vx: 0, vz: 0, alive: true, out: '', jobs: role === 'guest' || role === 'nosy' ? pickJobs() : [], step: {}, done: [], prog: 0, at: null, atKey: null, carry: null, fixAt: null,
        cool: Math.min(COOL, 18), bell: 1, num: 0, got: false, acted: !!seat.bot, goal: null, busts: 0, vote: null, wrong: 0, firstOut: 0, glit: 0, ventT: 0, sniff: 0, sniffs: [], sniffMsg: '', sniffT: 0, sniffNarc: null, booT: 0, room: '', trail: [], won: false, rtag: null,
        botT: 0, botRest: 0, botGo: null, botVoteT: null, w: null };
    });
    const guests = Array.from({ length: GUESTS }, (_, i) => ({ guest: true, name: GUEST_NAMES[i % GUEST_NAMES.length], x: 0, z: 0, h: 0, vx: 0, vz: 0, alive: true, go: null, wait: rnd() * 3, sp: 2.85 + rnd() * 0.8, num: 0, boost: 0, scream: 0, screamT: 0, ev: null, w: null }));
    // the sheets, in a shuffled order so the instance number tells nobody anything
    for (const o of [...F, ...guests]) { o.w = { o, bob: rnd() * 6, sway: 0, idle: 0, work: 0, style: Math.floor(rnd() * 3), groove: 0.6 + rnd() * 0.6, blink: 1 + rnd() * 4 }; W.push(o.w); }
    for (let i = W.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [W[i], W[j]] = [W[j], W[i]]; }
    const crew = () => F.filter(f => teamOf(f) === 'guest'), narcs = () => F.filter(f => f.role === 'narc');
    const partnerOf = f => F.find(o => o !== f && o.role === 'narc');
    // a phone that is asleep: nobody waits for its vote, and the chores it never did are not counted (they are again when it wakes)
    const awake = f => !!(f.seat.bot || f.seat.kb || f.seat.on);
    const meter = { done: 0, get total() { const c = crew(), any = c.some(awake); return c.reduce((a, f) => a + (any && !awake(f) ? f.done.length : f.jobs.length), 0); } };
    const won = f => f.role === 'narc' ? win === 'narcs' : f.role === 'uncle' ? f.won : win === 'guests';

    // ----- the HUD: a party flyer -----
    hud.innerHTML = `<div class="nc-meter"><span>PARTY METER</span><b><i></i></b><em>0%</em><small>full: the guests win</small></div>
      <div class="nc-clock"><span>SUNRISE IN</span><b></b>${NN ? '<small>0:00: the narcs win</small>' : ''}</div><div class="nc-say"></div><div class="nc-alarm hide"></div><div class="nc-dark hide"></div><div class="nc-flash"></div>
      <div class="nc-flyer hide"><small>YOU ARE INVITED</small><h1>GHOST PARTY</h1><p>Come as a bedsheet. BYOB.<br>Chores before sunrise.</p><em>NO COPS</em></div>
      <div class="nc-brief hide"><div class="rows">
        <div style="--rc:#57D26B"><b>GUESTS</b>Finish every chore, or vote the narcs into the pool.</div>
        ${NN ? `<div style="--rc:#FF5A4A"><b>${NN > 1 ? NN + ' NARCS' : '1 NARC'}</b>Bust the guests, or stall them until sunrise.</div>` : ''}
        ${roleOf.includes('nosy') ? '<div style="--rc:#5FE0FF"><b>NOSY NEIGHBOUR</b>A guest who can sniff out one sheet a round.</div>' : ''}
        ${roleOf.includes('uncle') ? '<div style="--rc:#FFB23A"><b>DRUNK UNCLE</b>Wants you to vote him into the pool.</div>' : ''}
      </div><p></p></div>
      <div class="nc-meet hide"><h2>PARTY MEETING</h2><p class="nc-why"></p><div class="nc-row"><div class="nc-cards"></div><div class="nc-log"><h3>WHAT THE HOUSE HEARD</h3><ol></ol></div></div><p class="nc-foot"></p></div>
      <div class="nc-roster">${NN ? '<em></em>' : ''}${F.map(f => `<span style="--pc:${ctx.color(f.seat)}">${esc(f.seat.name)}</span>`).join('')}</div>`;
    const $ = s => hud.querySelector(s), el = { meter: $('.nc-meter i'), pct: $('.nc-meter em'), clock: $('.nc-clock b'), say: $('.nc-say'), alarm: $('.nc-alarm'), dark: $('.nc-dark'), flash: $('.nc-flash'), flyer: $('.nc-flyer'), brief: $('.nc-brief'), briefP: $('.nc-brief p'), left: $('.nc-roster em'), meet: $('.nc-meet'), why: $('.nc-why'), cards: $('.nc-cards'), log: $('.nc-log ol'), foot: $('.nc-foot'), roster: [...hud.querySelectorAll('.nc-roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3.2; };
    const roster = () => { if (el.left) { const k = narcs().filter(f => f.alive).length; el.left.textContent = `NARCS LEFT: ${k}`; } return rosterChips(); };
    const rosterChips = () => el.roster.forEach((e, i) => { const f = F[i]; e.classList.toggle('out', !f.alive); e.dataset.out = f.out === 'pool' ? ' (POOL)' : f.out ? ' (BUSTED)' : ''; });
    const bump = () => { const m = el.meter.closest('.nc-meter'); m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); };
    const flashGo = () => { el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go'); };

    let T = 0, phase = 'intro', pt = 0, et = 0, EJ = {}, clock = CLOCK, sab = null, sabCool = Math.min(15, SABC), bellCool = 0, meetT = 0, meeting = null, ejected = null, verdict = '', win = null, why = '', firstOut = null, meetings = 0, dark = 0, round = 1;
    let wasStreet = false, introFirst = true, introT = 0, numT = 0, whereT = 0, locked = false, doorS = 0, floodK = 0, fwT = 0, ringT = 0, alarmHTML = '', briefLine = '', shake = 0, tick = 0, confT = 0;
    const M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), WORK = [...SPOTS, FUSE, ...EXT];
    const bodies = [], heard = [];
    // the house's ears: what happened where, with the clock, but never who (shown at every meeting)
    const hear = txt => { heard.push({ r: round, c: Math.max(0, clock), txt }); if (heard.length > 80) heard.shift(); };
    const G = { scene, camera, done: false, results: [], headline: '', F, guests, W, meter, bodies, heard, SPOTS, JOBS, FUSE, EXT, DOGS, TABLE,
      get phase() { return phase; }, get sab() { return sab; }, get sabCool() { return sabCool; }, set sabCool(v) { sabCool = v; }, get meeting() { return meeting; }, get win() { return win; }, get why() { return why; }, get round() { return round; },
      get clock() { return clock; }, set clock(v) { clock = v; } };

    // ----- the phones -----
    const jobText = id => { const j = JOB[id]; return j.steps.length > 1 ? `${j.steps[0][0]} then ${j.steps[1][0]}` : j.steps[0][0]; };
    const todo = f => f.jobs.filter(id => !f.done.includes(id)).map(id => { const j = JOB[id], s = f.step[id] || 0; return s ? j.steps[s][0] : jobText(id); });
    function roleText(f) {
      const doIt = `Your chores: ${f.jobs.map(jobText).join(', ')}.\nThe top button points the way. Stand on the ring and hold it.`;
      if (f.role === 'narc') { const p = partnerOf(f); return { title: 'YOU ARE THE NARC', body: `${p ? `Your partner is ${p.seat.name}.\n` : ''}Get next to a sheet when nobody is looking: BUST.\nSABOTAGE wrecks the room you stand in. A dog door is a way out.\nAt the meetings: lie.` }; }
      if (f.role === 'nosy') return { title: 'YOU ARE THE NOSY NEIGHBOUR', body: `${doIt}\nOnce a round you can SNIFF the sheet next to you. BACON is a narc.` };
      if (f.role === 'uncle') return { title: 'YOU ARE THE DRUNK UNCLE', body: 'Get voted into the pool and you win.\nSo act guilty, but not too guilty.\nYou have no chores. If a narc busts you, you lose.' };
      return { title: 'YOU ARE A GUEST', body: `${doIt}\n${NN ? 'See a body? Go to it and press REPORT.' : 'No narcs tonight.'}` };
    }
    // the chore a guest is sent to: the one in their hands first, then the nearest, and it only changes for one that is a lot nearer
    function goalOf(f) {
      let best = null, bd = 1e9;
      for (const id of f.jobs) {
        if (f.done.includes(id)) continue; const k = f.step[id] || 0, s = SPOT[JOB[id].steps[k][0]], v = f.alive ? fieldFor(s.id, s.x, s.z)[cellOf(f.x, f.z)] * CELL : Math.hypot(s.x - f.x, s.z - f.z);
        const d = (v < 0 ? 40 : v) - (k ? 100 : 0) - (f.goal === s ? 4 : 0); if (d < bd) { bd = d; best = s; }
      }
      return f.goal = best;
    }
    // what each button does right now, in plain words: the left one is your job (with an arrow that leads there), the right one everything else
    function padButtons(f) {
      const d = p => Math.hypot(p.x - f.x, p.z - f.z), guest = teamOf(f) === 'guest', close = !!nearestSheet(f, 1.15);
      let u, a;
      const fix = f.alive && sab && sab.need ? sab.spots.find(s => d(s) < 0.75) : null, c = guest && choreAt(f);
      if (fix && !(f.role === 'narc' && f.cool <= 0 && close)) u = { label: 'HOLD', sub: sab.k === 'fire' ? 'both extinguishers at once' : 'fix it' };
      else if (f.role === 'narc') u = !f.alive ? { label: 'NO HANDS', sub: 'spirits cannot bust' } : f.cool > 0 ? { label: 'BUST', sub: `ready in ${Math.ceil(f.cool)}` } : close ? { label: 'BUST!', sub: 'tap now' } : { label: 'BUST', sub: 'get next to a sheet' };
      else if (c) u = { label: 'HOLD', sub: f.prog > 0 && f.at ? `${c.s.id} ${Math.round(f.prog / f.at.t * 10) * 10}%` : c.s.id };
      else if (f.alive && sab && sab.need) { const s = sab.spots.slice().sort((p, q) => d(p) - d(q))[0]; u = { label: `FIX ${arrowTo(f, s)}`, sub: `${s === FUSE ? 'fuse box' : s.id.startsWith('EXT') ? 'extinguisher' : s.id}, ${roomOf(s.x, s.z)}` }; }
      else if (guest) { const s = goalOf(f); u = s ? { label: `${s.id} ${arrowTo(f, s, !f.alive)}`, sub: f.carry && f.alive ? `bring the ${f.carry}` : roomOf(s.x, s.z) } : { label: 'ALL DONE', sub: f.alive ? 'now find the narc' : 'good spirit' }; }
      else u = { label: 'USE', sub: f.alive ? 'pretend to do a chore' : 'nothing left to do' };
      const wreck = () => ({ label: 'SABOTAGE', sub: sab ? 'one is going on' : sabCool > 0 ? `ready in ${Math.ceil(sabCool)}` : NAME[SABS[roomOf(f.x, f.z)].k] }), di = f.role === 'narc' && f.alive ? DOGS.findIndex(g => d(g) < 0.8) : -1;
      if (!f.alive) a = f.role === 'narc' ? wreck() : { label: 'HAUNT', sub: f.booT > 0 ? 'catching breath' : 'scare the randoms' };
      else if (bodies.some(b => d(b) < 1.6)) a = { label: 'REPORT', sub: 'call a meeting' };
      else if (byTable(f) && f.bell > 0 && !sab) a = { label: 'MEETING', sub: bellCool > 0 ? `ready in ${Math.ceil(bellCool)}` : 'ring the bell, once' };
      else if (di >= 0) { const g = DOGS[(di + 1) % DOGS.length]; a = { label: 'CRAWL', sub: f.ventT > 0 ? `ready in ${Math.ceil(f.ventT)}` : `to the ${roomOf(g.x, g.z)}` }; }
      else if (f.role === 'narc') a = wreck();
      else if (f.role === 'nosy' && f.sniff > 0) a = { label: 'SNIFF', sub: close ? 'tap now' : 'get next to a sheet' };
      else a = { label: 'REPORT', sub: bodies.length ? 'get to the body' : 'when you find a body' };
      return [u, a];
    }
    // (the words change in place on the phone, so a thumb on the stick or a held button is never let go)
    function playScreen(f) {
      const ui = { kind: 'stick', hint: f.alive ? `You are #${f.num} · ${roomOf(f.x, f.z)}` : 'You are a spirit', buttons: padButtons(f), links: [{ id: 'where', label: 'WHERE AM I?' }] }, k = JSON.stringify(ui);
      f.btnT = 0.2; if (k === f.btnK) return; f.btnK = k; ctx.screen(f.seat, ui);
    }
    function statusOf(f) {
      if (phase === 'eject') return 'WATCH THE TV';
      if (phase === 'meeting') { const p = f.role === 'narc' && partnerOf(f); return !f.alive ? 'PASSED OUT' : f.role === 'uncle' ? 'VOTE · you WANT the pool' : f.role === 'narc' ? `VOTE · blame somebody else${p && p.alive ? `, not ${p.seat.name}` : ''}` : 'VOTE'; }
      if (phase === 'over') return won(f) ? 'YOU WIN' : 'YOU LOSE';
      if (phase === 'intro') return f.alive ? `YOU ARE SHEET #${f.num}` : 'SPIRIT';
      if (f.role === 'narc') { const p = partnerOf(f); return `${f.alive ? 'NARC' : 'GHOST COP'}${p ? ` · PARTNER ${p.seat.name}: ${p.alive ? roomOf(p.x, p.z) : 'OUT'}` : ''}`; }
      if (f.role === 'uncle') return f.alive ? 'DRUNK UNCLE · get voted into the pool' : 'SPIRIT · the uncle stayed dry';
      if (f.role === 'nosy' && f.sniffT > 0) return f.sniffMsg;
      const left = todo(f); return left.length ? 'TO DO: ' + left.join(', ') : 'TO DO: nothing. Find the narc.';
    }

    // ----- the party starts (and starts again after every meeting): everyone around the table, numbers up -----
    function spawn() {
      const ring = W.filter(w => w.o.alive); let k = 0; // (a new place and a new number every round: a number somebody saw last round is worth nothing now)
      for (let i = ring.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ring[i], ring[j]] = [ring[j], ring[i]]; }
      ring.forEach((w, i) => { const a = i / ring.length * PI * 2 + rnd() * 0.2, r = 2.35 + (i % 2) * 0.55; Object.assign(w.o, { x: TABLE.x + Math.cos(a) * r * 1.25, z: TABLE.z + Math.sin(a) * r, vx: 0, vz: 0, h: rnd() * PI * 2 }); pushOut(w.o, RAD); w.o.num = ++k; w.o.go = null; w.o.wait = 0.5 + rnd() * 2; });
      for (const f of F) { f.prog = 0; f.at = null; f.atKey = null; f.glit = 0; f.goal = null; f.btnK = ''; if (!f.alive) { f.x = TABLE.x + (f.i - 3) * 0.7; f.z = TABLE.z - 2.2; } }
      for (const g of guests) { g.boost = 0; g.scream = 0; g.screamT = 0; }
    }
    function startIntro(first) {
      phase = 'intro'; introFirst = first; introT = 0; spawn(); bellCool = TEST ? 0 : 12;
      // time to read who you are: 18 seconds, or until every phone has pressed GOT IT (a room of bots does not read)
      pt = TEST ? (first ? 1.5 : 1) : !first ? 4.5 : F.some(f => !f.seat.bot) ? 18 : 7.5;
      for (const f of F) {
        f.sniff = f.role === 'nosy' ? 1 : 0; f.trail = f.alive ? [roomOf(f.x, f.z)] : []; f.room = '';
        if (f.alive) ctx.screen(f.seat, first ? { kind: 'pick', ...roleText(f), title: `${roleText(f).title} · #${f.num}`, options: [{ id: '_got', label: 'GOT IT', sub: `you are sheet #${f.num} on the TV: find it` }] } : { kind: 'text', title: `YOU ARE SHEET #${f.num}`, body: f.role === 'narc' ? 'Back to work, officer.' : f.role === 'uncle' ? 'Back to the party. Be shady.' : 'Back to the party. Watch the sheets.', sub: 'Masks back on…' });
        else ctx.screen(f.seat, { kind: 'text', title: 'YOU ARE A SPIRIT', body: f.role === 'narc' ? 'You can still SABOTAGE the room you float in.' : 'You can still finish your chores. HAUNT scares the randoms away.\nNo telling who did it. (You will anyway.)' });
        ctx.status(f.seat, { msg: f.alive ? `SHEET #${f.num}` : 'SPIRIT' });
      }
      ctx.banner(first ? 'MASKS ON' : 'BACK TO THE PARTY', first ? 'everybody came as a bedsheet' : 'new places, new numbers. find yours', TEST ? 0.8 : 2.6);
      if (first) { say(NN ? (NN > 1 ? 'TWO OF THESE SHEETS ARE COPS' : 'ONE OF THESE SHEETS IS A COP') : 'NO NARCS TONIGHT. JUST CHORES.'); camP.copy(CAM.street.p); camT.copy(CAM.street.t); }
    }
    function startPlay() { phase = 'play'; numT = TEST ? 0.5 : 3; el.flyer.classList.add('hide'); el.brief.classList.add('hide'); for (const f of F) { if (f.role === 'narc') f.cool = Math.max(f.cool, Math.min(COOL, 12)); f.room = f.alive ? roomOf(f.x, f.z) : 'SPIRIT'; playScreen(f); } }

    // ----- busting, and the randoms who saw it -----
    const sheetsNear = (x, z, r, but) => W.filter(w => w.o.alive && w.o !== but && Math.hypot(w.o.x - x, w.o.z - z) < r);
    const nearestSheet = (f, r) => { let best = null, bd = r; for (const w of W) { const o = w.o; if (!o.alive || o === f) continue; const d = Math.hypot(o.x - f.x, o.z - f.z); if (d < bd) { bd = d; best = o; } } return best; };
    function bust(by, o) {
      o.alive = false; by.cool = COOL; by.busts++; by.glit = 6; if (by.w) { const dx = o.x - by.x, dz = o.z - by.z, d = Math.hypot(dx, dz) || 1; by.w.lunge = 0.3; by.w.lx = dx / d; by.w.lz = dz / d; }
      let ch;
      if (o.seat) { o.out = 'busted'; ch = o.ch; o.tag.scale.set(2.9, 0.725, 1); if (!firstOut) { firstOut = o; o.firstOut = 1; } ctx.vibrate(o.seat, 500); o.prog = 0; o.at = null; o.atKey = null; }
      else { ch = ctx.makeChar(randomSpec(Math.floor(rnd() * 7)), { shadows: false }); const tg = ctx.nameTag(o.name, '#cfc8bd', { scale: 1.7 }); tg.position.y = ch.height + 0.35; ch.root.add(tg); scene.add(ch.root); o.ch = ch; }
      ch.root.visible = true; ch.root.position.set(o.x, 0.25, o.z); ch.root.rotation.set(-PI / 2, 0, rnd() * PI * 2, 'YXZ'); ch.st.move = 'tumble';
      // the sheet comes off: it flies up, spins, and lands flat beside the body
      const sh = loose[looseK++ % LOOSE]; Object.assign(sh, { t: 0, x0: o.x, z0: o.z, x1: o.x + 0.6, z1: o.z + 0.25, ry: rnd() * PI * 2, spin: (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 4) });
      const room = roomOf(o.x, o.z);
      bodies.push({ o, x: o.x, z: o.z, ch, sh, room, spot: { id: `b${o.x.toFixed(1)},${o.z.toFixed(1)}`, x: o.x, z: o.z } });
      emit(o.x, 0.9, o.z, 16, 0xF3EFE7, { sp: 2.4, up: 2.6, life: 0.7, size: 0.9 }); emit(o.x, 1.3, o.z, 6, 0xFFD23A, { sp: 1.6, up: 3, life: 0.6, size: 0.6, grav: 4 }); shake = Math.max(shake, 0.22);
      sfx('nc-bust', 'thud', 0.9); ctx.tone({ type: 'square', f0: 220, f1: 70, dur: 0.35, vol: 0.12 });
      say(o.seat ? pickOf(SAY.bust) : pickOf(SAY.guest(o.name))); roster();
      // randoms in the same room who could see it (lights on) scream a moment later and run for the kitchen
      if (!(sab && sab.k === 'lights')) { const ev = { room, said: false }; for (const g of guests) if (g.alive && roomOf(g.x, g.z) === room && Math.hypot(g.x - o.x, g.z - o.z) < 5) { g.scream = 0.8 + rnd() * 0.5; g.ev = ev; } }
      if (o.seat) playScreen(o);
    }
    // ----- sabotage: the narc's room decides which -----
    function sabotage(by, room) {
      const d = SABS[room] || SABS.GARAGE;
      sab = { k: d.k, t: d.t, T: d.t, fix: 0, need: d.need || 0, spots: d.spots || [], lose: !!d.lose, room, by };
      sabCool = SABC; shake = Math.max(shake, 0.3); sfx('nc-sab', 'buzz', 0.8); ctx.tone({ type: 'sawtooth', f0: 300, f1: 90, dur: 0.6, vol: 0.12 });
      say(d.say); el.alarm.className = 'nc-alarm k-' + d.k; alarmHTML = ''; hear(`${NAME[d.k]} · started in the ${room}`);
      for (const f of F) if (f.alive) ctx.vibrate(f.seat, 150);
      if (d.k === 'locks') { locked = true; sfx('nc-door', 'thud', 0.8); }
      if (d.k === 'fireworks') { fwT = 0; guests.forEach((g, i) => { if (g.alive) { g.go = FW[i % FW.length]; g.boost = 4; g.wait = 2 + rnd() * 2; } }); }
      if (d.k === 'flood') emit(SPOT.TOILET.x, 0.6, SPOT.TOILET.z, 24, 0x8fd3ff, { sp: 2, up: 4, life: 0.9, size: 1 });
    }
    function clearSab() { if (sab && sab.k === 'locks') locked = false; sab = null; el.alarm.classList.add('hide'); }
    function endSab(fixed) {
      if (!sab) return;
      if (fixed) { say(FIXED[sab.k] || 'FIXED'); sfx('nc-done', 'ding', 0.8); hear(`${NAME[sab.k]} · fixed`); for (const s of sab.spots) emit(s.x, 0.8, s.z, 10, 0xFFD23A, { sp: 1.5, up: 2.5, life: 0.6, size: 0.7 }); }
      else if (sab.k === 'locks') say('THE DOORS CLICK OPEN');
      clearSab(); sabCool = SABC;
    }
    // ----- the narc's dog doors, the nosy's nose, the spirits' boo -----
    function vent(f, i) {
      const a = DOGS[i], b = DOGS[(i + 1) % DOGS.length];
      f.x = b.x; f.z = b.z; f.vx = f.vz = 0; f.ventT = 2.5; flapA[i] = 1; flapA[(i + 1) % DOGS.length] = 1;
      emit(a.x, 0.3, a.z, 8, 0x9a8a7a, { sp: 1.2, up: 1, life: 0.6, size: 1.2, grav: 1 }); emit(b.x, 0.3, b.z, 10, 0x9a8a7a, { sp: 1.4, up: 1.2, life: 0.7, size: 1.3, grav: 1 });
      sfx('nc-flap', 'thud', 0.5); ctx.vibrate(f.seat, 40); hear(`a dog door flapped · ${roomOf(b.x, b.z)}`);
    }
    function sniff(f, o) {
      f.sniff--; let r;
      if (!o.seat) r = 'a STRANGER. Nobody plays that sheet.';
      else if (o.role === 'narc') { r = `${o.seat.name} smells like BACON. NARC!`; f.sniffNarc = o.seat.uid; }
      else if (o.role === 'uncle') r = `${o.seat.name} smells like BOOZE.`;
      else r = `${o.seat.name} smells like a FRIEND.`;
      f.sniffs.push(r); f.sniffMsg = 'SNIFF: ' + r; f.sniffT = 8; ctx.vibrate(f.seat, 120); ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.15, vol: 0.06 });
    }
    function boo(f) {
      f.booT = 8; emit(f.x, 1, f.z, 12, ctx.color(f.seat), { sp: 2.2, up: 1.2, life: 0.6, size: 1, grav: 0 }); ctx.tone({ type: 'sine', f0: 300, f1: 140, dur: 0.4, vol: 0.08 });
      for (const g of guests) if (g.alive && Math.hypot(g.x - f.x, g.z - f.z) < 3.2) { const far = SPOTS.filter(s => roomOf(s.x, s.z) !== roomOf(g.x, g.z)); g.go = far[Math.floor(rnd() * far.length)]; g.boost = 2.5; g.wait = 1; }
    }
    function onAlarm(f) {
      const d = p => Math.hypot(p.x - f.x, p.z - f.z);
      if (f.alive) {
        const b = bodies.find(b => d(b) < 1.6); if (b) return callMeeting(f, b);
        if (byTable(f) && f.bell > 0 && !sab) { if (bellCool <= 0) { f.bell--; return callMeeting(f, null); } return nope(f); }
        if (f.role === 'narc') {
          const di = DOGS.findIndex(g => d(g) < 0.8); if (di >= 0 && f.ventT <= 0) return vent(f, di);
          if (!sab && sabCool <= 0) return sabotage(f, roomOf(f.x, f.z));
        }
        if (f.role === 'nosy' && f.sniff > 0) { const t = nearestSheet(f, 1.15); if (t) return sniff(f, t); }
      } else if (f.role === 'narc') { if (!sab && sabCool <= 0) return sabotage(f, roomOf(f.x, f.z)); }
      else if (f.booT <= 0) return boo(f);
      nope(f);
    }
    // a press that does nothing right now still says it was felt
    const nope = f => { ctx.vibrate(f.seat, 30); ctx.tone({ type: 'square', f0: 140, f1: 120, dur: 0.08, vol: 0.05 }); };
    // ----- chores -----
    function choreAt(f) {
      for (const id of f.jobs) { if (f.done.includes(id)) continue; const j = JOB[id], st = j.steps[f.step[id] || 0], s = SPOT[st[0]]; if (Math.hypot(s.x - f.x, s.z - f.z) < 0.75) return { j, s, t: st[1] }; }
      return null;
    }
    function stepDone(f, c) {
      const j = c.j, s = (f.step[j.id] || 0) + 1; f.step[j.id] = s; f.prog = 0; f.at = null; f.atKey = null;
      if (s >= j.steps.length) {
        f.done.push(j.id); meter.done++; f.carry = null; const fl = flash[SPOTS.indexOf(c.s)]; fl.t = 1.2; emit(c.s.x, 0.7, c.s.z, 10, DC[meter.done % DC.length], { sp: 1.6, up: 3.2, life: 0.9, size: 0.6, grav: 5 }); bump();
        sfx('nc-done', 'ding', 0.5); if (Math.random() < 0.35) say(pickOf(SAY.chore)); ctx.vibrate(f.seat, 80); hear(`a chore got done · ${roomOf(c.s.x, c.s.z)}`);
      } else { f.carry = j.carry; ctx.vibrate(f.seat, 50); ctx.sfx('click', 0.5); emit(c.s.x, 0.9, c.s.z, 6, j.carry === 'ice' ? 0xBFEFFF : 0xFF7FB8, { sp: 1, up: 1.5, life: 0.5, size: 0.7 }); }
    }

    // ----- the meeting -----
    // unmasked: everyone in the meeting stands in a row behind the kitchen table, facing the TV, names staggered
    function lineUp(list) {
      const k = list.length, gap = Math.min(1.15, 7.4 / Math.max(1, k));
      list.forEach((f, i) => { const r = f.ch.root; r.visible = true; r.position.set(TABLE.x + (i - (k - 1) / 2) * gap, 0, TABLE.z - 1.35 - Math.abs(i - (k - 1) / 2) * 0.12); r.rotation.set(0, 0, 0); f.tag.visible = true; f.tag.scale.set(1.25, 0.31, 1); f.tag.position.y = f.ch.height + 0.3 + (i % 2) * 0.38; });
    }
    function callMeeting(by, body) {
      phase = 'meeting'; meetings++; meetT = VOTE; meeting = { by, body: body ? body.o : null, votes: new Map(), reveal: false };
      clearSab(); sabCool = Math.max(sabCool, Math.min(10, SABC));
      sfx('nc-bell', 'ding', 1); ctx.tone({ type: 'triangle', f0: 990, f1: 990, dur: 0.5, vol: 0.12 });
      const whyT = body ? (body.o.seat ? `${by.seat.name} found ${body.o.seat.name}, busted, in the ${body.room}` : `${by.seat.name} found ${body.o.name} (a guest nobody knew) in the ${body.room}`) : `${by.seat.name} rang the bell at the table`;
      for (const b of bodies) { b.sh.t = -1; if (b.o.seat) b.ch.root.visible = false; else { scene.remove(b.ch.root); b.ch.dispose(); } }
      bodies.length = 0;
      const live = F.filter(f => f.alive);
      lineUp(live); for (const f of live) f.ch.st.move = 'stand'; if (by.alive) by.ch.st.move = 'panic'; meeting.panicT = 2.4;
      for (const f of F) { f.orb.visible = false; f.prog = 0; f.at = null; f.atKey = null; f.vote = null; f.botVoteT = null; }
      for (const g of guests) { g.scream = 0; g.screamT = 0; }
      el.why.textContent = whyT; paintLog(); el.meet.classList.remove('hide'); hud.classList.add('nc-in'); paintCards(); say(pickOf(SAY.meet(by.seat.name)));
      ctx.banner('PARTY MEETING', 'masks off. who is the narc?', TEST ? 0.8 : 2.2);
      for (const f of F) voteScreen(f);
    }
    function voteScreen(f) {
      if (!f.alive) return ctx.screen(f.seat, { kind: 'wait', title: 'You are passed out', body: 'Spirits do not vote. Drink quietly.' });
      const lines = [`Your night (#${f.num}): ${f.trail.join(' › ')}`];
      if (f.role === 'nosy') lines.push(f.sniffs.length ? 'Your nose: ' + f.sniffs.join(' / ') : 'You have not sniffed anybody yet.');
      ctx.screen(f.seat, { kind: 'pick', title: 'WHO IS THE NARC?', body: lines.join('\n'), sub: 'Argue out loud. You can change your vote until time is up.', sel: f.vote, cols: F.filter(o => o.alive).length > 4 ? 3 : 2, options: [...F.filter(o => o.alive && o !== f).map(o => ({ id: 'v:' + o.seat.uid, label: o.seat.name, color: ctx.color(o.seat) })), { id: 'skip', label: 'SKIP', sub: 'no idea' }] });
    }
    function paintLog() {
      const rows = heard.filter(h => h.r === round).slice(-8);
      el.log.innerHTML = rows.length ? rows.map(h => `<li><i>${mmss(h.c)}</i>${esc(h.txt)}</li>`).join('') : '<li class="none">Nothing. Suspiciously quiet.</li>';
    }
    function paintCards() {
      const m = meeting; if (!m) return; const by = new Map(); let k = 0;
      for (const [uid, v] of m.votes) { const o = F.find(o => o.seat.uid === uid); if (!by.has(v)) by.set(v, []); by.get(v).push(`<s style="--vc:${ctx.color(o.seat)};animation-delay:${(0.2 + k++ * 0.2).toFixed(2)}s"></s>`); }
      const dots = id => (by.get(id) || []).join('');
      el.cards.innerHTML = F.map(f => `<div class="nc-card${f.alive ? '' : ' dead'}${m.reveal && ejected === f ? ' out' : ''}" style="--pc:${ctx.color(f.seat)};--od:${(0.55 + m.votes.size * 0.2).toFixed(2)}s"><b>${esc(f.seat.name)}</b><small>${!f.alive && ejected !== f ? (f.out === 'pool' ? 'IN THE POOL' : 'BUSTED') : m.votes.has(f.seat.uid) ? 'VOTED' : 'thinking…'}</small>${m.reveal ? `<i>${dots(f.seat.uid)}</i>` : ''}</div>`).join('') + (m.reveal ? `<div class="nc-card skip"><b>SKIP</b><i>${dots('skip')}</i></div>` : '');
    }
    function onVote(f, id) {
      if (phase !== 'meeting' || !f.alive) return;
      const v = id === 'skip' ? 'skip' : id.startsWith('v:') ? id.slice(2) : null; if (!v || (v !== 'skip' && !F.some(o => o.alive && o.seat.uid === v && o !== f))) return;
      f.vote = v; meeting.votes.set(f.seat.uid, v); paintCards(); ctx.sfx('click', 0.6);
      hurry();
    }
    // everybody who is awake has voted: done. One last slowpoke gets fifteen seconds more. (Phones that are asleep are not waited for)
    function hurry() {
      const left = F.filter(o => o.alive && awake(o) && !meeting.votes.has(o.seat.uid)).length;
      if (!left) meetT = Math.min(meetT, TEST ? 0.5 : 2.5); else if (left === 1 && meeting.votes.size > 2) meetT = Math.min(meetT, 15);
    }
    function endVote() {
      const counts = new Map(); let skip = 0; for (const v of meeting.votes.values()) { if (v === 'skip') skip++; else counts.set(v, (counts.get(v) || 0) + 1); }
      let top = null, best = 0, tie = false; for (const [k, c] of counts) { if (c > best) { best = c; top = k; tie = false; } else if (c === best) tie = true; }
      ejected = top && !tie && best > skip ? F.find(f => f.seat.uid === top) : null;
      for (const f of F) if (f.alive) {
        const v = meeting.votes.get(f.seat.uid), o = v && v !== 'skip' && F.find(o => o.seat.uid === v), r = f.ch.root;
        if (o) { const dx = o.ch.root.position.x - r.position.x, dz = o.ch.root.position.z - r.position.z; r.rotation.y = Math.atan2(dx, dz + 2.4) + 0.3; f.ch.st.move = 'swing'; f.ch.st.swingT = 0.215; }
        else { r.rotation.y = 0; f.ch.st.move = v === 'skip' ? 'sulk' : 'stand'; }
      }
      meeting.reveal = true; phase = 'eject'; et = 0; EJ = { cut: 0, splash: 0, said: 0, drum: 0, nv: meeting.votes.size }; paintCards();
      if (ejected) {
        const narc = ejected.role === 'narc', uncle = ejected.role === 'uncle';
        ejected.alive = false; ejected.out = 'pool'; ejected.carry = null; if (uncle) ejected.won = true;
        if (!narc) for (const f of F) if (f.vote === ejected.seat.uid) f.wrong++;
        const left = narcs().filter(f => f.alive).length;
        verdict = narc ? 'WAS A NARC' : uncle ? 'WANTED THAT' : 'WAS NOT A NARC';
        EJ.foot = `<b>${esc(ejected.seat.name)}</b> goes in the pool…`;
        EJ.sub = narc ? (left ? `${left} narc left` : 'no narcs left') : uncle ? 'the drunk uncle wins. the party goes on' : `${left} narc${left === 1 ? '' : 's'} still out there`;
      } else EJ.foot = tie ? 'A tie. Nobody goes in the pool.' : 'Skipped. Nobody goes in the pool.';
      el.foot.textContent = 'The votes are in…';
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: 'The votes are in', body: 'Watch the TV.' });
      if (!ejected) roster();
    }
    // what they really were: on the phones, the name list and the count of narcs only once the TV has said it
    function tellPhones() {
      roster();
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: `${ejected.seat.name} ${verdict}`, body: ejected === f ? (f.role === 'uncle' ? 'Cannonball! You win.' : 'Swim.') : ejected.role === 'narc' ? (f.role === 'narc' ? 'There goes your partner.' : 'One cop less.') : ejected.role === 'uncle' ? 'That was the drunk uncle.' : 'Oops. Innocent.' });
    }
    // the pool film: the crew lines up behind the pool, the loser is thrown in, splash, the verdict
    function poolScene() {
      const others = F.filter(f => f.alive), k = others.length, gap = Math.min(0.85, 4.8 / Math.max(1, k)), happy = ejected.role !== 'guest' && ejected.role !== 'nosy';
      others.forEach((f, i) => { const r = f.ch.root; r.visible = true; r.position.set(9.1 + (i - (k - 1) / 2) * gap, 0, 1.25 - (i % 2) * 0.12); r.rotation.set(0, 0, 0); f.ch.st.move = happy ? 'cheer' : 'stand'; f.tag.visible = false; });
      const r = ejected.ch.root; r.visible = true; r.position.set(6.3, 0, 3.5); r.rotation.set(0, PI / 2, 0); ejected.ch.st.move = ejected.role === 'uncle' ? 'cheer' : 'panic'; ejected.tag.visible = true; ejected.tag.position.y = ejected.ch.height + 0.35;
      camP.copy(CAM.pool.p); camT.copy(CAM.pool.t);
    }
    // the pool film's clock starts at the cut: the throw, the splash, back to the party
    const EJ_CUT = 2.4, EJ_T0 = 0.7, EJ_SPL = 1.6, EJ_END = 4.6;
    function ejectTick(dt) {
      const r = ejected.ch.root, e = et - EJ.at;
      if (e >= EJ_T0 && e < EJ_SPL) { const u = (e - EJ_T0) / (EJ_SPL - EJ_T0); ejected.ch.st.move = 'tumble'; r.position.set(6.3 + 2.8 * u, Math.sin(PI * u) * 2.4, 3.5); r.rotation.z += dt * SPD * 9; }
      else if (e >= EJ_SPL) {
        if (!EJ.splash) { EJ.splash = 1; r.rotation.set(-PI / 2, 0, 0); ringT = 1; shake = 0.25; emit(9.1, 0.3, 3.5, 44, 0xBFEFFF, { sp: 2.6, up: 5, life: 1, size: 1.1, grav: 9 }); sfx('nc-splash', 'thud', 1); tellPhones(); ctx.tone({ type: 'sine', f0: 180, f1: 60, dur: 0.4, vol: 0.12 }); ctx.banner(`${ejected.seat.name} ${verdict}`, EJ.sub, (EJ_END - EJ_SPL) / SPD); }
        r.position.set(9.1, 0.02 + Math.sin(T * 3) * 0.04, 3.5);
      }
    }
    function backToParty() {
      el.meet.classList.add('hide'); hud.classList.remove('nc-in'); el.foot.textContent = ''; meeting = null;
      for (const f of F) { f.ch.root.visible = false; f.tag.visible = true; f.vote = null; }
      round++; if (ejected) hear(`${ejected.seat.name} went in the pool (${verdict.toLowerCase()})`);
      ejected = null; if (check()) return; startIntro(false);
    }

    // ----- who won -----
    function check() {
      if (win) return true; const nonNarc = F.filter(f => f.alive && f.role !== 'narc').length, narcLive = narcs().filter(f => f.alive).length;
      if (meter.total > 0 && meter.done >= meter.total) return over('guests', 'THE PARTY IS LEGENDARY. Every chore done.');
      if (NN > 0 && narcLive === 0) return over('guests', 'EVERY NARC IS IN THE POOL.');
      if (NN > 0 && (nonNarc === 0 || (n >= 4 && narcLive >= nonNarc))) return over('narcs', 'THE NARCS OUTNUMBER THE GUESTS. Party\'s over.');
      if (sab && sab.lose && sab.t <= 0) return over('narcs', sab.k === 'fire' ? 'THE KITCHEN BURNED DOWN. Party\'s over.' : 'THE COPS SHOWED UP. Nobody turned the music down.');
      if (clock <= 0) return over(NN ? 'narcs' : 'guests', NN ? 'THE SUN CAME UP. The narcs outlasted the party.' : 'SUNRISE. Good enough.');
      return false;
    }
    function over(w, txt) {
      win = w; why = txt; phase = 'over'; pt = TEST ? 1.5 : 7; clearSab(); el.meet.classList.add('hide'); hud.classList.remove('nc-in'); hud.classList.add('nc-over'); el.flyer.classList.add('hide');
      for (const b of bodies) { b.sh.t = -1; if (!b.o.seat) { scene.remove(b.ch.root); b.ch.dispose(); } } bodies.length = 0;
      // unmask everybody in the kitchen, with what they really were: the winners cheer
      lineUp(F);
      for (const f of F) {
        f.orb.visible = false; f.carry = null; f.ch.st.move = won(f) ? 'cheer' : 'sulk';
        if (!f.rtag) { const [t, c] = ROLE_TAG[f.role]; f.rtag = ctx.nameTag(t, c, { scale: 1.05 }); keep(f.rtag.material.map); keep(f.rtag.material); f.ch.root.add(f.rtag); }
        f.rtag.position.set(0, 0.16, 0.55); f.rtag.visible = false; // on the floor at their feet; they come up one by one
      }
      const nn = narcs().map(f => f.seat.name).join(' & '), unc = F.find(f => f.role === 'uncle');
      confT = 2.4; ctx.banner(w === 'narcs' ? 'THE NARCS WIN' : 'THE GUESTS WIN', NN ? `the narc${NN > 1 ? 's were' : ' was'} ${nn}` : txt, pt); say(txt); sfx('nc-win', 'ding', 0.9);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: won(f) ? 'YOU WIN' : 'YOU LOSE', body: `${txt}${NN ? `\nThe narc${NN > 1 ? 's were' : ' was'}: ${nn}.` : ''}${unc ? `\nThe drunk uncle was ${unc.seat.name}${unc.won ? ' (and he got his swim)' : ''}.` : ''}` });
      return true;
    }
    function finish() {
      const best = Math.max(0, ...crew().map(f => f.done.length));
      G.results = F.map(f => {
        const tm = teamOf(f), w = won(f), did = f.acted, star = tm === 'guest' && w && did && best > 0 && f.done.length === best;
        let take = (tm === 'narc' && !w ? 3 : 0) + (tm === 'guest' && !w ? 2 : 0) + (tm === 'uncle' && !w ? 1 : 0) + Math.min(2, f.wrong) + f.firstOut;
        const give = (tm === 'narc' && w && did ? 2 : 0) + (tm === 'uncle' && w ? 3 : 0) + (star ? 2 : 0);
        const note = tm === 'narc' ? (w ? `Narc. Busted ${f.busts}. Got away with it.` : 'Narc. Caught.') : tm === 'uncle' ? (w ? 'Drunk uncle. Got his swim.' : 'Drunk uncle. Stayed dry.') : `${f.role === 'nosy' ? 'Nosy. ' : ''}${f.done.length}/${f.jobs.length} chores${f.wrong ? ` · voted out an innocent ×${f.wrong}` : ''}${f.firstOut ? ' · busted first' : ''}`;
        return { id: f.seat.uid, take, give, win: w && did, note }; // (a phone that slept all night wins nothing)
      });
      const unc = F.find(f => f.role === 'uncle' && f.won);
      G.headline = (win === 'narcs' ? `${narcs().map(f => f.seat.name).join(' & ')} shut the party down` : NN ? `The guests caught ${narcs().map(f => f.seat.name).join(' & ')}` : 'The party was legendary') + (unc ? `, and ${unc.seat.name} got his swim` : '');
      G.done = true;
    }

    // ----- bots: guests do chores, fix sabotage and report bodies; narcs wander, bust the lonely, sabotage, use dog doors -----
    function botWant(f, dt) {
      f.botT -= dt; f.botRest -= dt; const d = s => Math.hypot(s.x - f.x, s.z - f.z), tm = teamOf(f);
      if (f.alive && tm !== 'narc') { const b = bodies.find(b => d(b) < 3.5 || (d(b) < 7 && roomOf(b.x, b.z) === roomOf(f.x, f.z))); if (b) return { go: b.spot, alarm: d(b) < 1.4 }; }
      if (f.alive && tm === 'guest' && sab && sab.need) { const s = sab.k === 'fire' ? EXT[f.i % 2] : sab.spots[0]; if (d(s) < 13) return { go: s, use: d(s) < 0.6 }; }
      if (tm === 'guest') {
        if (f.role === 'nosy' && f.alive && f.sniff > 0 && d(TABLE) > 3 && nearestSheet(f, 1.0) && rnd() < dt * 1.2) return { go: null, alarm: true };
        if (f.done.length !== f.botDone) { f.botDone = f.done.length; f.botRest = 1.5 + rnd() * 5; } // a breather after each chore, like people
        const s = G.spot(f.i); if (s) return f.botRest > 0 && !f.carry ? { go: null } : { go: s, use: d(s) < 0.6 };
        if (!f.alive) return { go: null, alarm: f.booT <= 0 && rnd() < dt * 0.18 };
      }
      if (!f.botGo || f.botT <= 0 || d(f.botGo) < 0.5) { 
        f.botGo = tm === 'narc' && rnd() < 0.2 ? DOGS[Math.floor(rnd() * DOGS.length)] : SPOTS[Math.floor(rnd() * SPOTS.length)]; f.botT = 4 + rnd() * 5;
        if (tm === 'narc' && f.alive && f.cool <= 3) { // time to hunt: go where some friend is on their own
          const lone = F.filter(o => o.alive && o.role !== 'narc' && sheetsNear(o.x, o.z, 4, o).length <= 1), o = lone[Math.floor(rnd() * lone.length)];
          if (o) { f.botGo = SPOTS.reduce((m, q) => Math.hypot(q.x - o.x, q.z - o.z) < Math.hypot(m.x - o.x, m.z - o.z) ? q : m); f.botT = 3; }
        }
      }
      if (tm !== 'narc') return { go: f.botGo, use: d(f.botGo) < 0.6 };
      if (!f.alive) return { go: f.botGo, alarm: !sab && sabCool <= 0 && rnd() < dt * 0.24 };
      let use = false; if (f.cool <= 0) { const t = nearestSheet(f, 1.1); if (t && !(t.seat && t.role === 'narc') && sheetsNear(f.x, f.z, 4, f).length <= 1) use = true; }
      const dog = DOGS.find(g => d(g) < 0.7), far = d(TABLE) > 2.6;
      return { go: f.botGo, use, alarm: far && ((dog && f.ventT <= 0 && rnd() < dt * 3) || (!sab && sabCool <= 0 && rnd() < dt * 0.24)) };
    }
    function walkTo(o, go, dt, sp) {
      if (!go) { o.vx *= 0.8; o.vz *= 0.8; return true; }
      const fd = fieldFor(go.id, go.x, go.z), s = stepTo(fd, o.x, o.z, go.x, go.z);
      const tx = s ? s.x * sp : 0, tz = s ? s.z * sp : 0; o.vx += (tx - o.vx) * Math.min(1, dt * 8); o.vz += (tz - o.vz) * Math.min(1, dt * 8);
      return !s || s.d < 0.2;
    }
    const slow = o => sab && sab.k === 'flood' && o.x < -5 ? 0.5 : 1;

    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      // lights out and sunrise
      dark += ((sab && sab.k === 'lights' ? 1 : 0) - dark) * Math.min(1, dt * 3);
      hemi.intensity = 1.5 - dark * 1.3; sun.intensity = 1.3 * (1 - dark); eyeM.color.setRGB(0.08 + dark * 0.9, 0.06 + dark * 0.95, 0.09 + dark * 0.3); el.dark.classList.toggle('hide', dark < 0.05); el.dark.style.opacity = dark;
      const dawn = Math.pow(Math.max(0, 1 - clock / CLOCK), 2); yardM.color.copy(YARD_N).lerp(YARD_D, dawn); scene.background.copy(NIGHT).lerp(DAWN, dawn); hemi.color.copy(HEMI_N).lerp(HEMI_D, dawn);
      // the camera: the street, the house from above, the kitchen table, the pool
      const meetView = phase === 'meeting' || phase === 'eject' || phase === 'over', onStreet = phase === 'intro' && introFirst && introT < (TEST ? 0.5 : 2.9);
      let cv = CAM.play, rate = 2.5; if (phase === 'intro') introT += dt; front.visible = onStreet;
      if (phase === 'intro') { cv = onStreet ? CAM.street : CAM.find; if (wasStreet && !onStreet) { camP.copy(CAM.play.p); camT.copy(CAM.play.t); } rate = 1.8; }
      else if (phase === 'meeting') cv = CAM.meet; else if (phase === 'over') cv = CAM.over;
      else if (phase === 'eject') cv = EJ.cut && ejected ? CAM.pool : CAM.meet;
      wasStreet = onStreet;
      camP.lerp(cv.p, Math.min(1, dt * rate)); camT.lerp(cv.t, Math.min(1, dt * rate)); camera.position.copy(camP);
      shake = Math.max(0, shake - dt * 1.8); if (shake > 0.002) camera.position.add(V.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).multiplyScalar(shake)); camera.lookAt(camT);
      el.flyer.classList.toggle('hide', !onStreet); hud.classList.toggle('nc-low', phase === 'intro' || phase === 'eject');
      // the phases
      if (phase === 'intro') {
        if (introFirst) {
          el.brief.classList.toggle('hide', onStreet); const read = F.filter(f => !f.seat.bot && awake(f)), got = read.filter(f => f.got).length;
          if (read.length && got === read.length && introT > 4.5 && !TEST) pt = Math.min(pt, 0.8);
          const line = `Read your phone and find your number. Starts in ${Math.max(0, Math.ceil(pt))}${read.length ? ` · ${got} of ${read.length} got it` : ''}`; if (line !== briefLine) el.briefP.textContent = briefLine = line;
        }
        if (pt <= 0) startPlay();
      }
      else if (phase === 'meeting') {
        meetT -= dt; hurry(); el.foot.textContent = `Vote on your phone · ${Math.max(0, Math.ceil(meetT))}`;
        if (meeting.panicT > 0 && (meeting.panicT -= dt) <= 0 && meeting.by.alive) meeting.by.ch.st.move = 'stand';
        for (const f of F) if (f.alive) f.ch.root.rotation.y = Math.sin(T * 0.6 + f.i * 1.9) * 0.4 * Math.max(0, Math.sin(T * 0.23 + f.i));
        if (meetT <= 0) endVote();
      }
      else if (phase === 'eject') {
        et += dt * SPD;
        // a drum roll while the dots drop in, then the name
        const roll = 0.3 + EJ.nv * 0.2;
        if (et < roll && (EJ.drum -= dt * SPD) <= 0) { EJ.drum = 0.085; ctx.tone({ type: 'triangle', f0: 120 + et * 50, f1: 80, dur: 0.06, vol: 0.05 }); }
        if (et >= roll + 0.25 && !EJ.said) { EJ.said = 1; el.foot.innerHTML = EJ.foot; ctx.tone({ type: 'square', f0: ejected ? 330 : 520, f1: ejected ? 165 : 520, dur: 0.3, vol: 0.08 }); if (ejected) { ejected.ch.st.move = 'panic'; ejected.ch.root.rotation.y = 0; } }
        if (et >= Math.max(EJ_CUT, roll + 1.3) && !EJ.cut) { EJ.cut = 1; EJ.at = et; el.meet.classList.add('hide'); hud.classList.remove('nc-in'); if (ejected) poolScene(); else ctx.banner('NOBODY GOES IN', 'the party goes on', 2 / SPD); }
        if (ejected && EJ.cut) ejectTick(dt);
        if (EJ.cut && et - EJ.at >= (ejected ? EJ_END : 1.8)) backToParty();
      }
      else if (phase === 'over') {
        const since = (TEST ? 1.5 : 7) - pt;
        F.forEach((f, k) => { if (f.rtag && !f.rtag.visible && since >= (TEST ? 0.1 : 0.8) + k * (TEST ? 0.05 : 0.4)) { f.rtag.visible = true; f.rtag.scale.set(1.6 * 1.05 * 1.4, 0.4 * 1.05 * 1.4, 1); if (!TEST) ctx.tone({ type: 'triangle', f0: f.role === 'narc' ? 220 : 520 + k * 40, f1: f.role === 'narc' ? 110 : 520 + k * 40, dur: 0.12, vol: 0.06 }); } });
        F.forEach(f => { if (f.rtag && f.rtag.visible && f.rtag.scale.x > 1.68) f.rtag.scale.multiplyScalar(Math.max(1.68 / f.rtag.scale.x, 1 - dt * 6)); });
        if (pt <= 0 && !G.done) finish();
      }
      const play = phase === 'play';
      if (play) {
        clock -= dt; numT -= dt; whereT -= dt; sabCool -= dt; bellCool -= dt;
        for (const f of F) { if (f.role === 'narc') f.cool -= dt; f.ventT -= dt; f.booT -= dt; f.sniffT -= dt; f.glit -= dt; }
        if (sab) { sab.t -= dt; if (!sab.lose && sab.t <= 0) endSab(false); }
      }
      el.clock.textContent = mmss(Math.max(0, clock)); el.clock.parentElement.classList.toggle('late', clock < 60);
      if (sab) {
        const t = Math.max(0, Math.ceil(sab.t)), bar = sab.need ? `<i style="--k:${(sab.fix / sab.need).toFixed(2)}"></i>` : `<i style="--k:${(sab.t / sab.T).toFixed(2)}"></i>`;
        const h = sab.k === 'lights' ? `<b>LIGHTS OUT</b> fix the FUSE BOX (GARAGE) ${bar}`
          : sab.k === 'noise' ? `<b>COPS IN ${t}</b> turn the SPEAKER down (LIVING ROOM) ${bar}`
          : sab.k === 'fire' ? `<b>GREASE FIRE ${t}</b> BOTH extinguishers at once ${bar}`
          : sab.k === 'flood' ? `<b>FLOOD</b> plunge the TOILET (BATHROOM) ${bar}`
          : sab.k === 'locks' ? `<b>LOCKDOWN ${t}</b> every door is locked ${bar}`
          : `<b>FIREWORKS ${t}</b> everybody looks up ${bar}`;
        if (h !== alarmHTML) { alarmHTML = h; el.alarm.innerHTML = h; }
      }
      // ----- the players -----
      for (const f of F) {
        const k = ctx.ctl(f.seat), bot = f.seat.bot && play ? botWant(f, dt) : null, sl = slow(f);
        let sx = 0, sy = 0, use = false, tap = false, alarm = false;
        if (bot) { walkTo(f, bot.go, dt, (f.alive ? SPEED * 0.92 : 4) * sl); use = !!bot.use; tap = use; alarm = !!bot.alarm; }
        else {
          // a slow frame is played as a few short steps, and a phone's tap reads as pressed in every one of them: count it once
          const p0 = k.pressed(0), p1 = k.pressed(1); sx = k.x; sy = k.y; use = k.down(0); tap = p0 && !f.pp0; alarm = p1 && !f.pp1; f.pp0 = p0; f.pp1 = p1;
        }
        f.fixAt = null;
        if (!play) { f.vx = f.vz = 0; }
        else if (!bot) { const sp = (f.alive ? SPEED : 4.2) * sl; f.vx += (sx * sp - f.vx) * Math.min(1, dt * 12); f.vz += (-sy * sp - f.vz) * Math.min(1, dt * 12); }
        if (play) {
          f.x += f.vx * dt; f.z += f.vz * dt; if (f.alive) pushOut(f, RAD, locked); else clampIn(f); // spirits float through walls
          if (Math.hypot(f.vx, f.vz) > 0.3) f.h = Math.atan2(f.vx, f.vz);
          const rm = f.alive ? roomOf(f.x, f.z) : 'SPIRIT';
          if (rm !== f.room) { f.room = rm; if (f.alive && f.trail[f.trail.length - 1] !== rm) { f.trail.push(rm); if (f.trail.length > 7) f.trail.shift(); } playScreen(f); }
          // USE: a narc's tap busts the closest sheet; anyone's hold works a fix, a guest's hold works a chore
          let busted = false;
          if (f.alive && f.role === 'narc' && tap && f.cool <= 0) {
            const t = nearestSheet(f, 1.15);
            if (t && t.seat && t.role === 'narc') ctx.vibrate(f.seat, 60);
            else if (t) { bust(f, t); busted = true; } else ctx.vibrate(f.seat, 30);
          }
          const fx = !busted && use && f.alive && sab && sab.need ? sab.spots.find(s => Math.hypot(s.x - f.x, s.z - f.z) < 0.75) : null;
          if (fx) { f.fixAt = fx; f.prog = 0; f.at = null; f.atKey = null; }
          else if (!busted && use && teamOf(f) === 'guest') {
            const c = choreAt(f), key = c ? c.j.id + ':' + (f.step[c.j.id] || 0) : null;
            if (key !== f.atKey) { f.atKey = key; f.at = c; f.prog = 0; }
            if (c) { f.prog += dt; if (f.prog >= c.t) stepDone(f, c); }
          } else { f.prog = 0; f.at = null; f.atKey = null; }
          if (alarm && phase === 'play') onAlarm(f);
          if (!f.seat.bot && phase === 'play') {
            if ((f.btnT -= dt) <= 0) playScreen(f);
            if (!f.acted && (use || alarm || sx || sy)) f.acted = true;
            const here = !!((sab && sab.need && sab.spots.some(s => Math.hypot(s.x - f.x, s.z - f.z) < 0.75)) || (teamOf(f) === 'guest' && choreAt(f)));
            if (here && !f.here) ctx.vibrate(f.seat, 25); f.here = here;
            if (f.role === 'narc' && f.alive && f.cool <= 0 && f.coolWas > 0) ctx.vibrate(f.seat, 70); f.coolWas = f.cool;
          }
        }
        if (!f.seat.bot && (f.statT = (f.statT || 0) - dt) <= 0) { f.statT = 0.15; ctx.status(f.seat, { msg: statusOf(f) }); }
      }
      // a fix fills while somebody holds USE at it (the fire needs both extinguishers at once), and drains when nobody does
      if (sab && sab.need && phase === 'play') {
        const on = sab.k === 'fire' ? EXT.every(e => F.some(f => f.fixAt === e)) : F.some(f => f.fixAt);
        if (on) { sab.fix += dt; if (sab.fix >= sab.need) endSab(true); } else sab.fix = Math.max(0, sab.fix - dt * 0.5);
      }
      // ----- the guests nobody plays: wander from chore to chore, stand around, pretend, scream, flee, watch fireworks -----
      for (const g of guests) {
        if (!g.alive || !play) { g.vx = g.vz = 0; continue; }
        g.boost -= dt; g.screamT -= dt;
        if (g.scream > 0 && (g.scream -= dt) <= 0) {
          g.screamT = 2.6; g.go = TSPOT; g.boost = 3.5; g.wait = 3;
          if (g.ev && !g.ev.said) { g.ev.said = true; hear(`a scream · ${g.ev.room}`); say(`SOMEBODY SCREAMED IN THE ${g.ev.room}`); ctx.tone({ type: 'sawtooth', f0: 900, f1: 1300, dur: 0.35, vol: 0.06 }); }
        }
        const sp = g.sp * (g.boost > 0 ? 1.55 : 1) * slow(g);
        if (!g.go) { g.wait -= dt; g.vx *= 0.8; g.vz *= 0.8; if (g.wait <= 0) { const k = Math.floor(rnd() * (SPOTS.length + 2)); g.go = k < SPOTS.length ? SPOTS[k] : TSPOT; g.wait = 1.5 + rnd() * 5; } }
        else if (walkTo(g, g.go, dt, sp) || (g.boost <= 0 && rnd() < dt * 0.03)) { g.go = null; }
        g.x += g.vx * dt; g.z += g.vz * dt; pushOut(g, RAD, locked); if (Math.hypot(g.vx, g.vz) > 0.3) g.h = Math.atan2(g.vx, g.vz);
      }
      // sheets lean off each other (spirits float through)
      const live = W.filter(w => w.o.alive);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i].o, b = live[j].o, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-4) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; pushOut(a, RAD, locked); pushOut(b, RAD, locked); } }
      if (phase === 'play') check();
      // fireworks over the backyard
      if (sab && sab.k === 'fireworks' && (fwT -= dt) <= 0) { fwT = 0.55; shake = Math.max(shake, 0.08); emit(6.5 + Math.random() * 5.5, 3.6 + Math.random() * 1.6, 1 + Math.random() * 6, 22, DC[Math.floor(Math.random() * DC.length)], { sp: 3.4, up: 0.8, life: 1.1, size: 0.9, grav: 2.2 }); flashGo(); sfx('nc-pop', 'thud', 0.4); }
      // ----- draw: sheets (glitter on a narc that just busted somebody), numbers, spirits, carried stuff, bodies -----
      UT.value = T;
      W.forEach((w, i) => {
        const o = w.o, on = o.alive && !meetView, sp = Math.hypot(o.vx, o.vz); w.sway += ((sp > 0.3 ? 0.14 : 0) - w.sway) * Math.min(1, dt * 6);
        // standing still: dance to the music, or fiddle with whatever is there (a real chore and a pretend one look the same)
        const still = on && sp < 0.35 && phase === 'play'; let at = false; if (still) for (const s of WORK) if (Math.abs(s.x - o.x) < 0.8 && Math.abs(s.z - o.z) < 0.8) { at = true; break; }
        w.idle += ((still ? 1 : 0) - w.idle) * Math.min(1, dt * 4); w.work += ((at ? 1 : 0) - w.work) * Math.min(1, dt * 5);
        const beat = T * PI * 2.1 + w.bob, dance = w.idle * (1 - w.work) * w.groove, hop = dance * Math.pow(Math.abs(Math.sin(beat)), 3) * 0.1;
        const roll = Math.sin(T * 9 + w.bob) * w.sway * 0.4 + dance * Math.sin(beat) * (w.style === 1 ? 0.2 : 0.11) + w.work * Math.sin(T * 17 + w.bob) * 0.05;
        const yaw = o.h + dance * Math.sin(beat * 0.5) * (w.style === 2 ? 0.7 : 0.18);
        if (!on) S.set(0, 0, 0); else S.set(1.25, 1.25 * (1 + Math.sin(T * 3 + w.bob) * 0.03 - dance * Math.pow(Math.abs(Math.cos(beat)), 4) * 0.07), 1.25);
        E3.set(w.sway + w.work * 0.24, yaw, roll, 'YXZ'); Q.setFromEuler(E3); V.set(o.x, on ? Math.abs(Math.sin(T * 10 + w.bob)) * 0.05 * Math.min(1, sp) + hop : -5, o.z);
        if (w.lunge > 0) { w.lunge -= dt; const k = Math.sin(PI * Math.max(0, w.lunge) / 0.3) * 0.45; V.x += w.lx * k; V.z += w.lz * k; S.y *= 1 - k * 0.25; }
        M.compose(V, Q, S); sheets.setMatrixAt(i, M);
        if ((w.blink -= dt) < -0.14) w.blink = 1.5 + Math.random() * 4.5; const bl = w.blink < 0 ? 0.22 : 1; // a blink squints the eyes for a moment
        if (bl < 1) { M2.makeScale(1, bl, 1); M2.elements[13] = 0.98 * (1 - bl); eyes.setMatrixAt(i, M3.multiplyMatrices(M, M2)); } else eyes.setMatrixAt(i, M);
        if (on && floodK > 0.5 && o.x < -5 && sp > 0.6 && Math.random() < dt * 5) emit(o.x, 0.12, o.z, 2, 0x8fd3ff, { sp: 0.9, up: 1.3, life: 0.45, size: 0.5, grav: 8 });
        const gl = on && o.seat && o.glit > 0 && dark < 0.5 ? (0.55 + 0.45 * Math.sin(T * 13 + w.bob)) * Math.min(1, o.glit / 1.5) : 0;
        sheets.setColorAt(i, TC.setRGB(1, 1 - gl * 0.16, 1 - gl * 0.72));
        if (gl > 0.3 && Math.random() < dt * 14) emit(o.x + (Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.9, o.z + (Math.random() - 0.5) * 0.6, 1, 0xFFD23A, { sp: 0.3, up: 0.8, life: 0.6, size: 0.55, grav: 1 });
        const nt = numTags[i]; nt.visible = on && !!o.num && ((phase === 'intro' && !onStreet) || (phase === 'play' && numT > 0 && dark < 0.3)); if (nt.visible) { const nk = phase === 'play' ? 2 : 1.45; nt.scale.set(1.6 * nk, 0.4 * nk, 1); nt.position.set(o.x, 2.05, o.z); const c = nt.material.map.image.getContext('2d'); if (nt.userData.n !== o.num) { nt.userData.n = o.num; c.clearRect(0, 0, 256, 64); c.font = '800 38px Oxanium, system-ui, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = '#0E1512'; c.strokeText('#' + o.num, 128, 45); c.fillStyle = '#FFE9B0'; c.fillText('#' + o.num, 128, 45); nt.material.map.needsUpdate = true; } }
      });
      loose.forEach((l, k) => {
        const i = Math.max(1, MAXW) + k;
        if (l.t < 0 || meetView) { M.makeScale(0, 0, 0); sheets.setMatrixAt(i, M); return; }
        l.t = Math.min(1, l.t + dt / 0.9); const u = l.t, fl = u < 0.72 ? 0 : (u - 0.72) / 0.28;
        V.set(l.x0 + (l.x1 - l.x0) * u, Math.max(0.02, Math.sin(PI * Math.min(1, u * 1.15)) * 1.8), l.z0 + (l.z1 - l.z0) * u);
        E3.set(Math.sin(u * PI) * 0.7 * (1 - fl), l.ry + l.spin * u, 0, 'YXZ'); Q.setFromEuler(E3);
        S.set(1.25 + fl * 0.4, 1.25 * (1 - fl * 0.95) * (1 + Math.sin(u * PI * 4) * 0.12 * (1 - fl)), 1.25 + fl * 0.4); M.compose(V, Q, S); sheets.setMatrixAt(i, M);
      });
      sheets.instanceMatrix.needsUpdate = true; eyes.instanceMatrix.needsUpdate = true; sheets.instanceColor.needsUpdate = true;
      let yi = 0; if (play) for (const g of guests) if (g.alive && g.screamT > 0 && yi < yell.length) { const t = yell[yi++]; t.visible = true; t.position.set(g.x, 2.0 + Math.abs(Math.sin(T * 12)) * 0.15, g.z); }
      for (; yi < yell.length; yi++) yell[yi].visible = false;
      let anyIce = false, anyTowel = false;
      for (const f of F) {
        f.orb.visible = !f.alive && !meetView; if (f.orb.visible) { f.orb.position.set(f.x, 0.9 + Math.sin(T * 2 + f.i) * 0.12, f.z); f.orb.children[0].scale.setScalar(1 + Math.sin(T * 5 + f.i) * 0.08); if (Math.random() < dt * 7) emit(f.x + (Math.random() - 0.5) * 0.3, 0.8, f.z + (Math.random() - 0.5) * 0.3, 1, ctx.color(f.seat), { sp: 0.15, up: 0.35, life: 0.8, size: 0.55, grav: -0.5 }); }
        if (f.ch.root.visible) f.ch.update(T, dt);
        const show = !!f.carry && !meetView, y = f.alive ? 1.66 : 1.3 + Math.sin(T * 2 + f.i) * 0.12;
        E3.set(0, f.h, 0); Q.setFromEuler(E3); V.set(f.x, y, f.z);
        S.setScalar(show && f.carry === 'ice' ? 1 : 0); M.compose(V, Q, S); iceI.setMatrixAt(f.i, M); anyIce ||= show && f.carry === 'ice';
        S.setScalar(show && f.carry === 'towels' ? 1 : 0); M.compose(V, Q, S); towelI.setMatrixAt(f.i, M); anyTowel ||= show && f.carry === 'towels';
      }
      iceI.visible = anyIce; towelI.visible = anyTowel; if (anyIce) iceI.instanceMatrix.needsUpdate = true; if (anyTowel) towelI.instanceMatrix.needsUpdate = true;
      for (const b of bodies) b.ch.update(T, dt);
      flash.forEach(fl => { fl.t -= dt; fl.m.visible = fl.t > 0; if (fl.m.visible) { fl.m.material.opacity = Math.min(1, fl.t); fl.m.scale.setScalar(1 + (1.2 - fl.t) * 0.8); } });
      // the party's moving bits
      for (let i = 0; i < DC.length; i++) { V.set(-0.5 + 3.8 * Math.sin(T * 0.7 + i * 1.7), 0.035, -4.6 + 2.5 * Math.sin(T * 0.9 + i * 2.3)); S.setScalar(0.8 + 0.25 * Math.sin(T * 2 + i)); M.compose(V, Q0, S); discoI.setMatrixAt(i, M); }
      discoI.instanceMatrix.needsUpdate = true;
      doorS += ((locked ? 1 : 0) - doorS) * Math.min(1, dt * 12); doorI.visible = doorS > 0.02;
      if (doorI.visible) { DOORS.forEach((d, i) => { V.set((d.x0 + d.x1) / 2, 0.525 * doorS, (d.z0 + d.z1) / 2); S.set(d.x1 - d.x0, 1.05 * doorS, d.z1 - d.z0); M.compose(V, Q0, S); doorI.setMatrixAt(i, M); }); doorI.instanceMatrix.needsUpdate = true; }
      DOGS.forEach((g, i) => { flapA[i] = Math.max(0, flapA[i] - dt * 1.3); E3.set(0, 0, Math.sin(T * 16) * flapA[i] * 0.9); Q.setFromEuler(E3); V.set(g.wx + g.s * 0.05, 0.62, g.z); S.set(1, 1, 1); M.compose(V, Q, S); flapI.setMatrixAt(i, M); });
      flapI.instanceMatrix.needsUpdate = true;
      floodK += ((sab && sab.k === 'flood' ? 1 : 0) - floodK) * Math.min(1, dt * 2); flood.visible = floodK > 0.01; floodM.opacity = floodK * 0.55; flood.position.y = 0.03 + floodK * 0.06;
      const fireOn = !!(sab && sab.k === 'fire'); fireG.visible = fireOn;
      if (fireOn) {
        const g = 1 - sab.t / sab.T, w = 0.8 + g * 0.55, sy = (0.75 + g * 0.7) * (1 + Math.sin(T * 23) * 0.08 + Math.sin(T * 37) * 0.05);
        fireG.scale.set(w, sy, w); fireG.position.set(4.4 * (1 - w), 0.9 * (1 - sy), 1.2 * (1 - w)); fireL.intensity = (5 + g * 6) * (0.8 + Math.random() * 0.4);
        if (Math.random() < dt * 10) emit(4.3 + (Math.random() - 0.5) * 0.5, 1.9, 1.2 + (Math.random() - 0.5) * 1.6, 1, 0x3a3236, { sp: 0.3, up: 0.6, life: 1.6, size: 2.2, grav: -1.2, drag: 0.5 });
      } else fireL.intensity = 0;
      // the glows: brighter in the dark; the speaker thumps, the TV flickers, the cops' lights come up the street as the noise runs on
      const dk = 0.42 + dark * 0.8, cops = sab && sab.k === 'noise' ? Math.min(1, Math.max(0, 1.25 - sab.t / sab.T * 1.6)) : 0, thump = Math.pow(Math.max(0, Math.sin(T * PI * 4.2)), 6);
      GLOWS.forEach((g, i) => {
        const a = g.k === 'tv' ? 0.55 + 0.3 * Math.sin(T * 13) * Math.sin(T * 3.1) : g.k === 'pool' ? 0.45 + 0.12 * Math.sin(T * 1.7) : g.k === 'grill' ? 0.5 + 0.2 * Math.sin(T * 9 + Math.sin(T * 23))
          : g.k === 'fridge' ? 0.32 : g.k === 'mirror' ? 0.22 : g.k === 'lamp' ? 0.5 + 0.15 * Math.sin(T * 2 + i) : g.k === 'speaker' ? (cops ? 1.1 : 0.4) * (0.45 + 0.55 * thump)
          : g.k === 'fuse' ? (sab && sab.k === 'lights' ? (Math.sin(T * 9) > 0 ? 1.3 : 0.15) : 0) : g.k === 'fire' ? (fireOn ? 1.1 * (0.75 + Math.random() * 0.4) : 0)
          : g.k === 'copR' ? cops * (Math.sin(T * 11) > 0 ? 1.2 : 0.04) : g.k === 'copB' ? cops * (Math.sin(T * 11) > 0 ? 0.04 : 1.2) : 0;
        glowI.setColorAt(i, TC.set(g.c).multiplyScalar(Math.max(0, a) * (g.k === 'fire' || g.k === 'copR' || g.k === 'copB' ? 1 : dk)));
      });
      glowI.instanceColor.needsUpdate = true;
      if (cops > 0.2 && Math.random() < dt * 5) emit(4 + (Math.random() - 0.5) * 0.8, 1.5, -6.85, 1, DC[Math.floor(Math.random() * DC.length)], { sp: 0.5, up: 1.6, life: 1.1, size: 0.85, grav: -0.2 }); // the music, made visible
      // the fix spots' lights (red; green while somebody holds USE there), and sparks off whoever is fixing
      const bOn = !!(sab && sab.need) && !meetView; beamI.visible = bOn; fixTags.forEach((t, k) => { t.visible = bOn && k < sab.spots.length; });
      if (bOn) {
        beamI.count = sab.spots.length * 2;
        sab.spots.forEach((sp, k) => {
          const held = F.some(f => f.fixAt === sp), pr = Math.min(1, sab.fix / sab.need);
          for (let r = 0; r < 2; r++) {
            const u = (T * (held ? 1.8 : 1.1) + r * 0.5) % 1; V.set(sp.x, 0.07, sp.z); S.setScalar(1 + u * 1.8); M.compose(V, Q0, S); beamI.setMatrixAt(k * 2 + r, M);
            beamI.setColorAt(k * 2 + r, (held ? TC.setRGB(0.3 + 0.4 * (1 - pr), 1, 0.4) : TC.setRGB(1, 0.25, 0.18)).multiplyScalar((1 - u) * 1.4));
          }
          const tg = fixTags[k]; tg.position.set(sp.x, 1.9 + Math.abs(Math.sin(T * 4 + k)) * 0.3, sp.z); tg.material.color.set(held ? 0x6BFF8A : 0xFF6A5A);
          if (held && Math.random() < dt * 14) emit(sp.x + (Math.random() - 0.5) * 0.4, 0.7, sp.z + (Math.random() - 0.5) * 0.4, 1, sab.k === 'fire' ? 0xEFF6FF : 0xFFD23A, { sp: 0.8, up: 2, life: 0.4, size: 0.45, grav: 7 });
        });
        beamI.instanceMatrix.needsUpdate = true; beamI.instanceColor.needsUpdate = true;
      }
      // the last ten seconds tick (the clock, or a sabotage that ends the party)
      const urgent = play && ((sab && sab.lose && sab.t < 10) || clock < 10.5), sec = Math.ceil(sab && sab.lose && sab.t < 10 ? sab.t : clock);
      if (urgent && sec !== tick) { tick = sec; ctx.tone({ type: 'square', f0: sec <= 3 ? 1180 : 880, f1: sec <= 3 ? 1180 : 880, dur: 0.05, vol: 0.05 }); }
      el.alarm.classList.toggle('urgent', !!(sab && sab.lose && sab.t < 10));
      // the winners' confetti
      if (confT > 0) { confT -= dt; if (Math.random() < dt * 30) emit(TABLE.x + (Math.random() - 0.5) * 7, 3.6, TABLE.z - 1.6 + (Math.random() - 0.5) * 1.2, 1, DC[Math.floor(Math.random() * DC.length)], { sp: 0.6, up: 0.2, life: 2.2, size: 0.6, grav: 1.4, drag: 0.6 }); }
      if (ringT > 0) { ringT -= dt * SPD * 0.8; ring.visible = ringT > 0; ring.scale.setScalar(1 + (1 - ringT) * 4); ringM.opacity = Math.max(0, ringT) * 0.9; }
      for (let i = PT.length - 1; i >= 0; i--) { const p = PT[i]; p.t -= dt; if (p.t <= 0) { PT.splice(i, 1); continue; } p.vy -= p.grav * dt; if (p.drag) { const kk = Math.max(0, 1 - p.drag * dt); p.vx *= kk; p.vz *= kk; p.vy *= kk; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; } }
      partI.count = PT.length; partI.visible = PT.length > 0;
      if (PT.length) { PT.forEach((p, i) => { V.set(p.x, p.y, p.z); S.setScalar(p.size * Math.min(1, p.t / p.life * 2)); M.compose(V, Q0, S); partI.setMatrixAt(i, M); partI.setColorAt(i, p.c); }); partI.instanceMatrix.needsUpdate = true; partI.instanceColor.needsUpdate = true; }
      const pc = meter.total ? meter.done / meter.total : 0; el.meter.style.transform = `scaleX(${pc})`; el.pct.textContent = Math.round(pc * 100) + '%';
      // bots vote too: a moment after the meeting opens, a bot picks someone (the nosy one trusts its nose)
      if (phase === 'meeting') for (const f of F) if (f.seat.bot && f.alive && !meeting.votes.has(f.seat.uid)) {
        f.botVoteT = (f.botVoteT ?? 1 + rnd() * 3) - dt;
        if (f.botVoteT <= 0) {
          f.botVoteT = null; const others = F.filter(o => o.alive && o !== f); if (!others.length) { onVote(f, 'skip'); continue; }
          const sn = f.sniffNarc && others.find(o => o.seat.uid === f.sniffNarc), nk = others.filter(o => o.role === 'narc' && teamOf(f) === 'guest'), r = rnd();
          onVote(f, sn ? 'v:' + sn.seat.uid : r < 0.3 ? 'skip' : 'v:' + (nk.length && r < 0.45 ? nk[0] : others[Math.floor(rnd() * others.length)]).seat.uid);
        }
      }
    };
    // a window narrower than the house's shape sees it from further away, so no room is ever cut off
    G.resize = (w, h) => { const a = w && h ? w / h : camera.aspect; camera.fov = 2 * Math.atan(Math.tan(20 * PI / 180) * Math.max(1, 1.72 / a)) * 180 / PI; camera.updateProjectionMatrix(); };
    G.resize(innerWidth, innerHeight);
    // bot seats vote through their own logic below (the seats' random picks would undo it)
    G.onPick = (seat, id) => {
      const f = F.find(f => f.seat === seat); if (!f || seat.bot) return; f.acted = true;
      if (id === '_got') { f.got = true; ctx.sfx('click', 0.4); return; }
      // WHERE AM I?: every sheet shows its number for a moment. Only you know which one is yours, so it gives nobody away
      if (id === 'where') { if (phase !== 'play') return; if (whereT > 0 || (sab && sab.k === 'lights')) return nope(f); numT = 2.2; whereT = 5; ctx.tone({ type: 'triangle', f0: 620, f1: 880, dur: 0.12, vol: 0.05 }); return; }
      onVote(f, id);
    };
    // ----- test hooks -----
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; };
    G.vote = (i, j) => { const f = F[i], o = F[j]; if (f && o) onVote(f, 'v:' + o.seat.uid); };
    G.spot = i => { const f = F[i]; for (const id of f.jobs) if (!f.done.includes(id)) return SPOT[JOB[id].steps[f.step[id] || 0][0]]; return null; };
    G.bust = (i, j) => { const f = F[i], o = F[j]; if (phase !== 'play' || !f || !o || !o.alive) return false; o.x = f.x + 0.6; o.z = f.z; bust(f, o); return true; };
    G.meet = i => { if (phase === 'play') callMeeting(F[i], bodies[0] || null); };
    G.sabotage = (room = 'GARAGE') => { if (phase === 'play' && !sab) sabotage(narcs()[0] || F[0], room); };
    G.chores = () => { for (const f of crew()) for (const j of f.jobs) if (!f.done.includes(j)) { f.done.push(j); f.step[j] = JOB[j].steps.length; meter.done++; } };
    // walks a pretend guest by nothing but the arrow on the phone, from each room to each place, and says where it got to
    G.follow = (i, dir) => ROOMS.flatMap(rm => SPOTS.map(sp => {
      const o = { x: (rm.x0 + rm.x1) / 2, z: (rm.z0 + rm.z1) / 2 + 1.2 }; pushOut(o, RAD); let t = 0;
      for (; t < 30 && Math.hypot(sp.x - o.x, sp.z - o.z) > 0.7; t += 0.2) { const d = dir[arrowTo(o, sp)[0]], l = Math.hypot(d[0], d[1]); for (let k = 0; k < 6; k++) { o.x += d[0] / l * SPEED / 30; o.z += d[1] / l * SPEED / 30; pushOut(o, RAD); } }
      return { ok: t < 30, from: rm.id, to: sp.id, t: +t.toFixed(1), at: [+o.x.toFixed(1), +o.z.toFixed(1)] };
    }));
    G.dispose = () => { for (const f of F) f.ch.dispose(); for (const b of bodies) if (!b.o.seat) b.ch.dispose(); for (const g of guests) if (g.ch && g.ch.root.parent) g.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); sheets.dispose(); eyes.dispose(); for (const o of own) o.dispose && o.dispose(); };
    roster(); startIntro(true);
    return G;
  },
};
