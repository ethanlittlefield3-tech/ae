// ---------- STRUNG OUT: the town and the swing (strungout.js plays the race and draws it) ----------
// Plain sums, no three.js and no page, so tests/logic.test.mjs can race through whole towns in a moment.
// One string of party lights hangs over the whole town, LINE above the roofs, a bulb every STEP. A racer runs by
// themselves; the only thing to do is HOLD (the string sticks to the bulb ahead, always) and LET GO (fly).
// What makes one swing like the last one:
//   - there is always a bulb in reach, wherever and whenever the button goes down (`bulbAhead`);
//   - the string reels itself in until the bottom of the swing clears whatever is under it (`reach`);
//   - a swing has a speed of its own (V0 at the bottom), and a racer who comes in slower is pulled up to it;
//   - a wall is run up, never bumped into, and a roof is run along. Only a wide street can be fallen into.
// Skill is the moment of letting go: between GOLD0 and GOLD1 on the way up the string glows, and that release is the
// fast one. Every glowing release in a row (c.chain, FLOW of them at most count) makes the racer faster still; any other
// release, a roof or a wall ends the row, and the speed runs out over the next second. Hold on past SNAP and the string lets go by itself, slowly.
import { rng } from '../rng.js';

export const LINE = 13, STEP = 2, HW = 0.45, BODY = 2.7, RUN = 11.5, V0 = 18.5, VMAX = 32, FLOW = 7, LMAX = 11.5, LMIN = 5, GOLD0 = 0.45, GOLD1 = 1.14, SNAP = 1.36;
const G_UP = 25, G_DN = 32, FALL = 26, HOP = 10, CLIMB = 15, VROOF = 11;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// the three legs' towns: DOWNTOWN, THE DOCKS, UPTOWN (len: how far the bar is; dh: how much one roof differs from the next)
export const TOWNS = [
  { h0: 11, h1: 27, dh: 6, w0: 14, w1: 28, g0: 5, g1: 8, s0: 22, s1: 36, len: 840 },
  { h0: 6, h1: 13, dh: 5, w0: 14, w1: 26, g0: 6, g1: 8.5, s0: 26, s1: 42, len: 840 },
  { h0: 20, h1: 36, dh: 6, w0: 12, w1: 24, g0: 5, g1: 8, s0: 24, s1: 40, len: 880 },
];
// The town of one leg. D: heights h0..h1, roofs w0..w1 wide, alleys g0..g1 (a runner hops them), streets s0..s1 (nobody does).
export function makeTown(seed, D, LEN) {
  const r = rng(seed), rr = (a, b) => a + r() * (b - a), blds = [{ x0: -34, x1: 8, top: clamp(14, D.h0, D.h1), kind: 'start' }];
  let x = 8, alleys = 0;
  while (x < LEN) {
    const prev = blds[blds.length - 1], wide = blds.length > 1 && (alleys >= 2 || r() < 0.5); alleys = wide ? 0 : alleys + 1;
    const x0 = x + (wide ? rr(D.s0, D.s1) : rr(D.g0, D.g1)), w = rr(D.w0, D.w1);
    blds.push({ x0, x1: x0 + w, top: clamp(prev.top + rr(-D.dh, D.dh), D.h0, D.h1), kind: '' }); x = x0 + w;
  }
  const END = x + rr(D.g0, D.g1), bar = { x0: END, x1: END + 26, top: 12, kind: 'bar' }; blds.push(bar);
  for (let i = 0; i < 3; i++) { const ex = END + 30 + i * 18; blds.push({ x0: ex, x1: ex + 12, top: rr(D.h0, D.h1), kind: 'past' }); }
  // the string of lights: a mast near each edge of every roof, and the wire sagging a little from one to the next
  const masts = []; for (const b of blds) masts.push({ x: b.x0 + 0.7, y: b.top + LINE, b }, { x: b.x1 - 0.7, y: b.top + LINE, b });
  const T = { blds, bar, END, LEN, masts, bulbs: [] };
  let m = 0; for (let bx = masts[0].x + 1; bx < masts[masts.length - 1].x; bx += STEP) {
    while (masts[m + 1].x < bx) m++; const a = masts[m], b = masts[m + 1], u = (bx - a.x) / (b.x - a.x); T.bulbs.push({ i: T.bulbs.length, x: bx, y: a.y + (b.y - a.y) * u - Math.min(1.2, (b.x - a.x) * 0.05) * 4 * u * (1 - u) });
  }
  return T;
}
export const bldAt = (T, x) => { for (const b of T.blds) { if (b.x0 > x) return null; if (x <= b.x1) return b; } return null; };
const bulbNear = (T, x) => T.bulbs[clamp(Math.round((x - T.bulbs[0].x) / STEP), 0, T.bulbs.length - 1)];
export const lineAt = (T, x) => bulbNear(T, x).y;
// the bulb a string would stick to now: up ahead, further ahead the more there is above
export function bulbAhead(T, c) { const dy = lineAt(T, c.x + 8) - c.y; return bulbNear(T, c.x + clamp(dy * 0.95, 7, 10.5) + clamp((c.vx - 16) * 0.25, 0, 4)); }
// how long a string from this bulb may be: the bottom of the swing passes over every roof on the way
function reach(T, x, a) { let top = 0; for (const b of T.blds) { if (b.x0 > a.x + LMAX * 0.8) break; if (b.x1 > x && b.top > top) top = b.top; } return clamp(a.y - top - 1.3, LMIN, LMAX); }

export const newRacer = () => ({ x: 0, y: 0, vx: 0, vy: 0, att: null, taut: false, len: 0, want: 0, th: 0, ground: null, wall: null, need: false, cool: 0, hot: 0, chain: 0, flow: 0, face: 1 });
export function putRacer(c, x, y) { Object.assign(c, { x, y, vx: 0, vy: 0, att: null, ground: null, wall: null, cool: 0, hot: 0, th: 0, need: false, chain: 0, flow: 0 }); }

// One small step (h seconds, 1/120 or so). hold: the button. o: { boost: speed times this, wind: push along x, still: do
// not run (a phone that is asleep), v: fast from a BOLT }. What happened goes to on(what, ...): 'stick' (from a roof?),
// 'let' ('gold' | 'early' | 'late' | 'snap'), 'land' (speed), 'wall' (speed), 'top', 'hop'.
export function step(T, c, h, hold, o, on) {
  const f1 = Math.min(FLOW, c.chain); c.flow += clamp(f1 - c.flow, -4 * h, 6 * h); // (how fast this racer goes: their row of good releases, the BOLT, being behind)
  const k = (o.boost || 1) * (o.v || 1) * (1 + 0.05 * c.flow), vmax = VMAX * (o.v || 1);
  c.cool -= h; if (c.hot > 0) c.hot -= h; if (!hold) c.need = false;
  if (hold && !c.att && !c.need && !c.wall && c.cool <= 0) { // the string always finds a bulb
    const a = bulbAhead(T, c), roof = !!c.ground; c.att = a; c.len = Math.hypot(a.x - c.x, a.y - c.y); c.want = reach(T, c.x, a); c.need = true; c.ground = null; c.taut = false;
    if (roof) c.vy = Math.max(c.vy, 9); else if (c.vy < 0) c.vy *= 0.6;
    on('stick', roof);
  }
  const let_ = how => {
    c.att = null; c.cool = 0.07; const gold = how === 'gold', s = Math.hypot(c.vx, c.vy) || 1;
    c.chain = gold ? c.chain + 1 : 0;
    if (gold) { const v = Math.min(vmax, Math.max(s * 1.1, V0 * 1.05 * k)); const an = Math.min(c.th, 0.62); c.vx = v * Math.cos(an); c.vy = v * Math.sin(an) + 1; c.hot = 0.9; } // (more of it forward than the string alone would give)
    else if (how === 'early') { c.vx *= 0.92; c.vy = Math.max(c.vy, 5); } else { c.vx = Math.max(c.vx, 7); c.vy = Math.min(c.vy, 9); }
    const room = lineAt(T, c.x) + 1.5 - c.y; c.vy = Math.min(c.vy, room > 0 ? Math.sqrt(2 * G_UP * room) : 2); // never far over the lights
    on('let', how);
  };
  if (!hold && c.att) let_(c.th < GOLD0 ? 'early' : c.th <= GOLD1 ? 'gold' : 'late');
  const px = c.x, py = c.y;
  if (c.wall) { // up the wall, and over the edge at a run
    const b = c.wall; c.vx = 0; c.vy = Math.max(c.vy - 20 * h, CLIMB * k); c.y += c.vy * h;
    if (c.y >= b.top) { c.y = b.top; c.x = b.x0 + 0.1; c.wall = null; c.ground = b; c.vx = VROOF * k; c.vy = 0; on('top'); }
    return;
  }
  if (c.ground) {
    const go = o.still ? 0 : RUN * k; c.vx += clamp(go - c.vx, -(o.still ? 60 : 9) * h, 40 * h); c.vy = 0;
    if (c.x + c.vx * h > c.ground.x1 - 0.2 && !o.still) { c.ground = null; c.vy = HOP; on('hop'); } // off the edge with a hop
  } else {
    c.vy = Math.max(-FALL, c.vy - (c.vy > 0 ? G_UP : G_DN) * h); if (!c.att) { c.vx += (c.vx < 11 * k ? 12 : -1.5) * h; } c.vx += (o.wind || 0) * h;
  }
  const sp = Math.hypot(c.vx, c.vy); if (sp > vmax) { c.vx *= vmax / sp; c.vy *= vmax / sp; }
  c.x += c.vx * h; c.y += c.vy * h;
  if (c.att) {
    const a = c.att; if (c.len > c.want) c.len = Math.max(c.want, c.len - 15 * h);
    let dx = c.x - a.x, dy = a.y - c.y; const r = Math.hypot(dx, dy) || 1; c.th = Math.atan2(dx, dy);
    if (r >= c.len) { // taut: round the bulb, at the swing's own speed or faster
      const s = dx / r, q = dy / r; c.x = a.x + s * c.len; c.y = a.y - q * c.len;
      let v = c.vx * q + c.vy * s; if (!c.taut) { c.taut = true; if (c.vx > 0) v = Math.max(v, sp * 0.96); } // (the string takes the speed round the corner, it does not eat it)
      const v0 = V0 * k, need = Math.sqrt(Math.max(v0 * v0 - 2 * G_DN * c.len * (1 - q), 81)); if (v < need) v = Math.min(need, v + 75 * h);
      c.vx = v * q; c.vy = v * s;
    }
    if (c.th > SNAP && (c.taut || dx > 6)) let_('snap');
  }
  // roofs and walls
  const was = c.ground; c.ground = null;
  for (const b of T.blds) {
    if (b.x0 > c.x + HW) break; if (c.x - HW >= b.x1) continue;
    if (c.y > b.top || c.y === b.top && was !== b && c.vy > 0) continue;
    if (c.att && py >= b.top - 0.02) { c.y = b.top; c.vy = Math.max(0, c.vy); c.vx = Math.max(c.vx, RUN * k); continue; } // boots over the roof, still on the string
    if (py >= b.top - 0.02 || was === b) { if (c.vy > 0.01 && was !== b) continue; c.y = b.top; c.ground = b; if (was !== b) { c.chain = 0; on('land', sp); c.vy = 0; c.att = null; } continue; }
    if (px < b.x0 + 1) { c.x = b.x0 - HW; c.wall = b; c.att = null; c.vy = Math.max(CLIMB, Math.min(24, sp)); c.vx = 0; c.chain = 0; on('wall', sp); }
    else { c.y = b.top; c.vy = 0; c.ground = b; c.att = null; on('land', sp); }
  }
  if (c.vx > 0.5) c.face = 1;
}
