// ---------- SHAPE UP: the walls, the poses and the score, as rules with no browser in them ----------
// A neon game show. Everyone stands in their own lane on a stage over a pool. Walls slide down the stage at the crew,
// each with a hole cut in every lane. Four buttons set four poses; the hole is the shape of one of them. Match it when
// the wall arrives and it passes round you. Miss it and the wall sweeps you off the stage into the pool.
// The walls speed up; from the third wall each lane gets its own hole, and later walls come in pairs (two poses in a row).
// Round 2 adds SHUTTERS (the holes stay shut until the wall is close), round 3 NO COLOURS (a white wall: read the shape).
// Three rounds. The last one dry wins a round. The first one in the pool each round drinks. Whoever is in the pool can
// splash somebody still dry: it washes the colour off the hole coming at them.
import { rng } from '../rng.js';

export const POSES = [
  { id: 'reach', label: 'REACH', sub: 'arms up, stand tall', color: '#FF4FD8' },
  { id: 'star', label: 'STAR', sub: 'arms and legs out', color: '#FFE14A' },
  { id: 'squat', label: 'SQUAT', sub: 'get low', color: '#4FF0FF' },
  { id: 'plane', label: 'PLANE', sub: 'arms out flat', color: '#7CFF6A' },
];
export const POSE_T = 0.14;   // seconds a body takes to settle into a pose: a pose struck later than that before the wall does not count
export const Z0 = 24;         // how far down the stage a wall starts
export const MAXW = 12;       // a round ends after this many walls even if more than one is still dry

// how fast wall k (from 0) of a round comes, in units a second: about 5 s for the first, about 2 by the last
export const VMAX = 11.5;
export const speedOf = (round, k, mul = 1) => Math.min(VMAX, (4.6 + 0.6 * k + 0.6 * (Math.min(round, 4) - 1)) * mul);
// the second wall of a pair follows this far behind the first: 0.95 s to change pose on the first wall, 0.62 s on the last
export const gapOf = (v, k = 0) => Math.max(2.4, v * Math.max(0.62, 0.95 - 0.035 * k));
// shutters: the holes open this many seconds before the wall is there (the wall's way is always longer than that)
export const openOf = (round, k) => Math.max(1.1, 2.2 - 0.1 * k - 0.05 * (round - 1));
// a splash washes the colour off a hole only while there is still this long to read its shape
export const WASH_T = 1.2;

// The plan of wall k in a round: a pose per lane, for a pair a second pose per lane (always a different pose), and its
// kind: '' (a wall), 'pair', 'shut' (shutters) or 'white' (no colours). One kind at a time. Seeded: the same seed plans the same walls.
export function planWall(round, k, lanes, rnd) {
  const mixed = k >= 2 || round >= 2;
  const one = Math.floor(rnd() * POSES.length);
  const a = Array.from({ length: lanes }, () => (mixed ? Math.floor(rnd() * POSES.length) : one)), x = rnd();
  let kind = '';
  if (round === 1) kind = k >= 5 || (k >= 3 && x < 0.5) ? 'pair' : '';
  else if (round === 2) kind = k === 1 || (k >= 3 && x < 0.5) ? 'shut' : k >= 4 || (k >= 2 && x > 0.6) ? 'pair' : ''; // (the new thing always comes as wall 2, so everybody sees it)
  else kind = k === 1 || (k >= 3 && x < 0.25) ? 'white' : k >= 3 && x < 0.6 ? 'shut' : k >= 4 || (k >= 2 && x > 0.6) ? 'pair' : '';
  const b = kind === 'pair' ? a.map(p => (p + 1 + Math.floor(rnd() * (POSES.length - 1))) % POSES.length) : null;
  return { a, b, kind };
}
export function planRound(round, lanes, seed) { const r = rng(seed + round * 7919); return Array.from({ length: MAXW }, (_, k) => planWall(round, k, lanes, r)); }

// does a body get through a hole: the right pose, held long enough to have settled
export const fits = (pose, hole, held) => pose === hole && held >= POSE_T;

// After one wall has passed (each half of a pair counts by itself): is the round over, and who won it.
// dry: still on the stage. fell: those who went in on this very wall. n: players. k: the wall's number, last: nothing follows it
// under that number (not the first half of a pair). been: those who have got through a wall this round; whoever has not
// (a phone asleep on the table) wins nothing for going in last.
export function roundOver({ dry, fell, n, k, last = true, been = null }) {
  if (dry.length <= (n <= 1 ? 0 : 1)) return { over: true, won: n <= 1 ? [] : dry.length ? dry.slice() : fell.filter(c => !been || been.includes(c)) }; // nobody left dry: the ones who fell last share it
  if (last && k + 1 >= MAXW) return { over: true, won: dry.slice() };
  return { over: false };
}

// A bot's pose for the hole coming at it, rolled once per wall: how long before the wall it reacts, and whether it fumbles.
// kind: what sort of wall it is; a hole with no colour (a white wall, a splash) and shutters are harder for them too.
export function botRoll(k, second, rnd, kind = '') {
  return { react: 0.32 + rnd() * 0.75 - (second ? 0.12 : 0), miss: rnd() < Math.min(0.55, 0.04 + 0.035 * k + (second ? 0.12 : 0) + (kind === 'white' || kind === 'shut' ? 0.07 : 0)) };
}
export function botPose(hole, tHit, roll) {
  if (tHit > roll.react) return -1; // not yet
  return roll.miss ? (hole + 1) % POSES.length : hole;
}

// The drinks: rounds = [{ first: [ids], won: [ids] }]; cleared = { id: walls passed }
// The first in the pool each round drinks 1 (all of them if they went in together). Most rounds won hands out 2.
export function tally(ids, rounds, cleared = {}) {
  const out = {}; for (const id of ids) out[id] = { take: 0, give: 0, win: false, wins: 0, firsts: 0, walls: cleared[id] || 0 };
  for (const r of rounds) { for (const id of r.first) if (out[id]) { out[id].take++; out[id].firsts++; } for (const id of r.won) if (out[id]) out[id].wins++; }
  const best = Math.max(0, ...ids.map(id => out[id].wins));
  if (best > 0) for (const id of ids) if (out[id].wins === best) { out[id].give = 2; out[id].win = true; }
  return out;
}

// The holes: one outline per pose, in the lane's own units (x across, y up from the stage, feet at 0, 0), sized to the
// body in that lane. hip = leg length, arm = arm length, s = the body's scale, half = half the lane's width.
// (a very short body still gets a hole tall and wide enough to tell a STAR from a PLANE across the room)
export function holeOf(pose, { hip, arm, s = 1, half = 1 }) {
  hip = Math.max(hip, 0.5); arm = Math.max(arm, 0.45);
  const sh = hip + 0.56, top = hip + 1.32, lim = half - 0.1, c = x => Math.max(-lim, Math.min(lim, x));
  let pts;
  if (pose === 0) { // REACH: a tall slot, arms straight up
    const h = Math.max(top, sh + arm) + 0.25; pts = [[-0.45, 0], [0.45, 0], [0.45, h], [-0.45, h]];
  } else if (pose === 1) { // STAR: an X
    const fo = 0.14 + hip * Math.sin(0.45) + 0.36, fi = Math.max(0.08, fo - 0.5), tx = 0.31 + 0.746 * arm, ty = sh + 0.666 * arm;
    const R = [[fi, 0], [fo, 0], [0.44, hip + 0.12], [0.44, sh - 0.16], [tx + 0.26, ty - 0.1], [tx + 0.12, ty + 0.34], [0.36, sh + 0.3], [0.36, top + 0.15]];
    pts = [[0, hip * 0.55], ...R, ...R.slice().reverse().map(([x, y]) => [-x, y])];
  } else if (pose === 2) { // SQUAT: a low arch
    const h = top - hip * (1 - Math.cos(1.0)) + 0.15, w = Math.max(0.62, 0.14 + hip * Math.sin(1.0) + 0.2), r = Math.min(w, h * 0.45);
    pts = [[-w, 0], [w, 0], [w, h - r]]; for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; pts.push([Math.cos(a) * w, h - r + Math.sin(a) * r]); } pts.push([-w, h - r]);
  } else { // PLANE: a T, arms out flat
    const arms = 0.31 + arm + 0.2;
    pts = [[-0.38, 0], [0.38, 0], [0.38, sh - 0.22], [arms, sh - 0.22], [arms, sh + 0.26], [0.4, sh + 0.26], [0.4, top + 0.15], [-0.4, top + 0.15], [-0.4, sh + 0.26], [-arms, sh + 0.26], [-arms, sh - 0.22], [-0.38, sh - 0.22]];
  }
  return pts.map(([x, y]) => [c(x * s), Math.max(0, y * s)]);
}

// The same outline as an SVG path in a 100 x 100 box, feet at the bottom: the picture on the phone's button and in the TV's key.
export function iconOf(pose) {
  const pts = holeOf(pose, { hip: 0.62, arm: 0.6, s: 1, half: 1.4 }), k = 92 / 2.45, f = v => Math.round(v * 10) / 10;
  return 'M' + pts.map(([x, y]) => `${f(50 + x * k)} ${f(96 - y * k)}`).join('L') + 'Z';
}
