// ---------- STRUNG OUT: the town and the swing (strungout.js plays the race and draws it) ----------
// Plain sums, no three.js and no page, so tests/logic.test.mjs can race through whole towns in a moment.
// One string of party lights hangs over the whole town, LINE above the roofs, a bulb every STEP. A racer runs by
// themselves; the only thing to do is HOLD (the string sticks to the bulb ahead, always) and LET GO (fly).
// What makes one swing like the last one:
//   - there is always a bulb in reach, wherever and whenever the button goes down (`bulbAhead`);
//   - the string is never slack and never jerks: it takes a racer's own speed over and eases to a length (a spring, REEL)
//     that lets the bottom of the swing clear whatever is under it (`reach`), so every swing is one round curve;
//   - a swing has a speed of its own (V0 at the bottom), and a racer who comes in slower is pulled up to it;
//   - a wall is run up, never bumped into, and a roof is run along. Only a wide street can be fallen into.
// Skill is the moment of letting go: between GOLD0 and GOLD1 on the way up the string glows, and that release is the
// fast one, the more so the sooner it comes. Every glowing release in a row (c.chain, FLOW of them at most count) makes the racer faster still; any other
// release, a roof or a wall ends the row, and the speed runs out over the next second. Hold on past SNAP and the string lets go by itself, slowly.
import { rng } from '../rng.js';

export const LINE = 14, STEP = 2, HW = 0.45, BODY = 2.7, RUN = 11.5, V0 = 22, VMAX = 34, FLOW = 7, LMAX = 12, LMIN = 5, GOLD0 = 0.25, GOLD1 = 1.2, SNAP = 1.5, WIRE = 0.1;
const G_UP = 25, G_DN = 32, FALL = 26, HOP = 10, CLIMB = 15, VROOF = 11, REEL = 5;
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
  { const i = blds.indexOf(bar), y = Math.max(bar.top, blds[i - 1].top - 3) + LINE; masts[i * 2].y = masts[i * 2 + 1].y = y; } // (the bar is low: over a high town its lights hang higher, or the last swing would have nothing above it)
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
export function bulbAhead(T, c) { const dy = lineAt(T, c.x + 8) - c.y; return bulbNear(T, c.x + clamp(dy * 1.25, 6, 10.5) + clamp((c.vx - 18) * 0.2, 0, 3)); }
// how long a string from this bulb may be: the bottom of the swing passes over every roof on the way
function reach(T, x, a) { let top = 0; for (const b of T.blds) { if (b.x0 > a.x + LMAX * 0.8) break; if (b.x1 > x && b.top > top) top = b.top; } return clamp(a.y - top - 1.3, LMIN, LMAX); }

export const newRacer = () => ({ x: 0, y: 0, vx: 0, vy: 0, att: null, len: 0, want: 0, th: 0, v: 0, ground: null, wall: null, need: false, cool: 0, hot: 0, chain: 0, flow: 0, face: 1, vr: 0, keep: 0, since: 9 });
export function putRacer(c, x, y) { Object.assign(c, { x, y, vx: 0, vy: 0, att: null, ground: null, wall: null, cool: 0, hot: 0, th: 0, need: false, chain: 0, flow: 0 }); }

// One small step (h seconds, 1/120 or so). hold: the button. o: { boost: speed times this, wind: push along x, still: do
// not run (a phone that is asleep), v: fast from a BOLT }. What happened goes to on(what, ...): 'stick' (from a roof?),
// 'let' ('gold' | 'early' | 'late' | 'snap'), 'land' (speed), 'wall' (speed), 'top', 'hop'.
export function step(T, c, h, hold, o, on) {
  const f1 = Math.min(FLOW, c.chain); c.flow += clamp(f1 - c.flow, -4 * h, 6 * h); // (how fast this racer goes: their row of good releases, the BOLT, being behind)
  const k = (o.boost || 1) * (o.v || 1) * (1 + 0.05 * c.flow), vmax = VMAX * (o.v || 1);
  c.cool -= h; if (c.hot > 0) c.hot -= h; if (!hold) c.need = false;
  if (hold && !c.att && !c.need && !c.wall && c.cool <= 0) { // the string always finds a bulb
    const roof = !!c.ground; if (roof) { c.vy = Math.max(c.vy, 9); c.ground = null; } else if (c.vy < 0) c.vy *= 0.75;
    const a = bulbAhead(T, c), dx = c.x - a.x, dy = a.y - c.y, r = Math.hypot(dx, dy) || 1, sp = Math.hypot(c.vx, c.vy);
    c.att = a; c.need = true; c.len = r; c.want = reach(T, c.x, a); c.th = Math.atan2(dx, dy); c.vr = (c.vx * dx - c.vy * dy) / r; c.v = (c.vx * dy + c.vy * dx) / r; c.keep = sp * 0.96; c.since = 9; // (its speed, along the string and round the bulb)
    on('stick', roof);
  }
  const let_ = how => {
    c.att = null; c.cool = 0.07; c.since = 9; const gold = how === 'gold', s = Math.hypot(c.vx, c.vy) || 1;
    c.chain = gold ? c.chain + 1 : 0;
    if (gold) { const v = Math.min(vmax, Math.max(s, V0 * 0.9 * k) * (1.16 - 0.16 * clamp((c.th - GOLD0) / (GOLD1 - GOLD0), 0, 1))), an = clamp(c.th, 0.38, 0.62); c.vx = v * Math.cos(an); c.vy = v * Math.sin(an) + 1; c.hot = 0.9; } // (the sooner after the glow begins the faster; more of it forward than the string alone would give)
    else if (how === 'early') { c.vx *= 0.82; c.vy = Math.max(c.vy, 5); } else { c.vx = Math.max(c.vx, 7); c.vy = Math.min(c.vy, 9); }
    const room = lineAt(T, c.x + 6) - 2.5 - c.y; c.vy = Math.min(c.vy, room > 0 ? Math.sqrt(2 * G_UP * room) : 3); // never over the lights: the next bulb must be above
    on('let', how);
  };
  if (!hold && c.att) let_(c.th < GOLD0 ? 'early' : c.th <= GOLD1 || c.since <= WIRE ? 'gold' : 'late'); // (a thumb is WIRE seconds late on the TV, and that is not its fault)
  const px = c.x, py = c.y;
  if (c.wall) { // up the wall, and over the edge at a run
    const b = c.wall; c.vx = 0; c.vy = Math.max(c.vy - 20 * h, CLIMB * k); c.y += c.vy * h;
    if (c.y >= b.top) { c.y = b.top; c.x = b.x0 + 0.1; c.wall = null; c.ground = b; c.vx = VROOF * k; c.vy = 0; on('top'); }
    return;
  }
  if (c.att) { // round the bulb: the string eases to its length, the swing has a speed of its own
    const a = c.att, sn = Math.sin(c.th), cs = Math.cos(c.th), v0 = V0 * k, own = Math.sqrt(Math.max(v0 * v0 - 2 * G_DN * c.len * (1 - cs), 100));
    c.vr += (REEL * REEL * (c.want - c.len) - 2 * REEL * c.vr) * h; c.len += c.vr * h; c.keep = Math.max(0, c.keep - 6 * h);
    c.v = Math.min(vmax, c.v - G_DN * sn * h); const to = Math.max(own, c.th < 0 ? c.keep : 0); if (c.v < to) c.v = Math.min(to, c.v + 80 * Math.max(0.35, cs) * h); c.v += (o.wind || 0) * cs * h;
    c.th += c.v / c.len * h; const s1 = Math.sin(c.th), c1 = Math.cos(c.th); c.x = a.x + s1 * c.len; c.y = a.y - c1 * c.len; c.vx = c.v * c1 + c.vr * s1; c.vy = c.v * s1 - c.vr * c1;
    if (c.th > GOLD1) c.since = c.since > 8 ? 0 : c.since + h; if (c.th > SNAP) let_('snap');
  } else {
    if (c.ground) {
      const go = o.still ? 0 : RUN * k; c.vx += clamp(go - c.vx, -(o.still ? 60 : 9) * h, 40 * h); c.vy = 0;
      if (c.x + c.vx * h > c.ground.x1 - 0.2 && !o.still) { c.ground = null; c.vy = HOP; on('hop'); } // off the edge with a hop
    } else { c.vy = Math.max(-FALL, c.vy - (c.vy > 0 ? G_UP : G_DN) * h); c.vx += ((c.vx < 11 * k ? 12 : -1.5) + (o.wind || 0)) * h; }
    const sp = Math.hypot(c.vx, c.vy); if (sp > vmax) { c.vx *= vmax / sp; c.vy *= vmax / sp; }
    c.x += c.vx * h; c.y += c.vy * h;
  }
  const sp = Math.hypot(c.vx, c.vy);
  // roofs and walls
  const was = c.ground; c.ground = null;
  for (const b of T.blds) {
    if (b.x0 > c.x + HW) break; if (c.x - HW >= b.x1) continue;
    if (c.y > b.top || c.y === b.top && was !== b && c.vy > 0) continue;
    if (c.att && c.th > -1.35 && py >= b.top - 0.02) { c.y = b.top; c.len = Math.hypot(c.x - c.att.x, c.att.y - c.y); c.th = Math.atan2(c.x - c.att.x, c.att.y - c.y); if (c.vr > 0) c.vr = 0; continue; } // boots over the roof, still on the string
    if (py >= b.top - 0.02 || was === b) { if (c.vy > 0.01 && was !== b) continue; c.y = b.top; c.ground = b; if (was !== b) { c.chain = 0; on('land', sp); c.vy = 0; c.att = null; } continue; }
    if (px < b.x0 + 1) { c.x = b.x0 - HW; c.wall = b; c.att = null; c.vy = Math.max(CLIMB, Math.min(24, sp)); c.vx = 0; c.chain = 0; on('wall', sp); }
    else { c.y = b.top; c.vy = 0; c.ground = b; c.att = null; on('land', sp); }
  }
  if (c.vx > 0.5) c.face = 1;
}
