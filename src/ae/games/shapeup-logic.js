// ---------- SHAPE UP: the walls, the poses and the score, as rules with no browser in them ----------
// A neon game show. Everyone stands in their own lane on a stage over a pool. Walls slide down the stage at the crew,
// each with a hole cut in every lane. Four buttons set four poses; the hole is the shape of one of them. Match it when
// the wall arrives and it passes round you. Miss it and the wall sweeps you off the stage into the pool.
// The walls speed up; from the third wall each lane gets its own hole, and later walls come in pairs (two poses in a row).
// Three rounds. The last one dry wins a round. The first one in the pool each round drinks.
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

// how fast wall k (from 0) of a round comes, in units a second: about 7 s for the first, under 3 by the tenth
export const speedOf = (round, k, mul = 1) => Math.min(10.5, (3.4 + 0.55 * k + 0.6 * (round - 1)) * mul);
// the second wall of a pair follows this far behind the first: never less than 0.7 s to change pose
export const gapOf = v => Math.max(2.4, v * 0.75);

// The plan of wall k in a round: a pose per lane, and for a pair a second pose per lane (always a different pose).
// Seeded: the same seed plans the same walls.
export function planWall(round, k, lanes, rnd) {
  const mixed = k >= 2 || round >= 2;
  const one = Math.floor(rnd() * POSES.length);
  const a = Array.from({ length: lanes }, () => (mixed ? Math.floor(rnd() * POSES.length) : one));
  const pairs = k >= 5 || (k >= (round === 1 ? 3 : 2) && rnd() < 0.5);
  const b = pairs ? a.map(p => (p + 1 + Math.floor(rnd() * (POSES.length - 1))) % POSES.length) : null;
  return { a, b };
}
export function planRound(round, lanes, seed) { const r = rng(seed + round * 7919); return Array.from({ length: MAXW }, (_, k) => planWall(round, k, lanes, r)); }

// does a body get through a hole: the right pose, held long enough to have settled
export const fits = (pose, hole, held) => pose === hole && held >= POSE_T;

// After a wall (or a pair) has passed: is the round over, and who won it.
// dry: still on the stage. fell: those who went in on this wall. n: players.
export function roundOver({ dry, fell, n, k }) {
  if (n <= 1) return dry.length === 0 || k + 1 >= MAXW ? { over: true, won: dry.slice() } : { over: false };
  if (dry.length <= 1) return { over: true, won: dry.length ? dry.slice() : fell.slice() }; // nobody left dry: the ones who fell last share it
  if (k + 1 >= MAXW) return { over: true, won: dry.slice() };
  return { over: false };
}

// A bot's pose for the hole coming at it, rolled once per wall: how long before the wall it reacts, and whether it fumbles.
export function botRoll(k, second, rnd) {
  return { react: 0.32 + rnd() * 0.75 - (second ? 0.15 : 0), miss: rnd() < Math.min(0.55, 0.04 + 0.035 * k + (second ? 0.12 : 0)) };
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
export function holeOf(pose, { hip, arm, s = 1, half = 1 }) {
  const sh = hip + 0.56, top = hip + 1.32, lim = half - 0.1, c = x => Math.max(-lim, Math.min(lim, x));
  let pts;
  if (pose === 0) { // REACH: a tall slot, arms straight up
    const h = Math.max(top, sh + arm) + 0.25; pts = [[-0.45, 0], [0.45, 0], [0.45, h], [-0.45, h]];
  } else if (pose === 1) { // STAR: an X
    const fo = 0.14 + hip * Math.sin(0.45) + 0.3, fi = Math.max(0.05, fo - 0.55), tx = 0.31 + 0.746 * arm, ty = sh + 0.666 * arm;
    const R = [[fi, 0], [fo, 0], [0.47, hip + 0.1], [0.47, sh - 0.12], [tx + 0.22, ty - 0.22], [tx + 0.04, ty + 0.3], [0.42, sh + 0.42], [0.42, top + 0.15]];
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
