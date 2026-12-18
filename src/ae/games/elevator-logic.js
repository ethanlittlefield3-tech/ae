// ---------- ELEVATOR: the tower and the two elevator cars, as rules with no browser in them ----------
// The tower is a side cut of an office block: floors 0 (the lobby) to NF-1 (the roof party), FH units apart.
// Every floor runs from x -11 to 11; the stairwells are the two columns outside that (|x| over 11).
// Stairs zig-zag: the flight from floor a up to a+1 is on the left when a is even, on the right when a is odd.
// Two glass elevators: LOCAL (every floor, 3 riders, slow) and EXPRESS (lobby, every 4th floor and the floor under the
// roof, 2 riders, quick). Each race starts with both cars at the far end of the building, so they must be called first.
// Vents are ducts in the back wall from floor a up to a+2: a grate in floor a's ceiling and one in floor a+2's floor.
import { rng } from '../rng.js';

export const FH = 3, XIN = 11, XOUT = 13.2, FIN = 1.4, DOOR = 0.9, GRATE = 0.6;
export const STAIR_T = 1.1, VENT_T = 1.7;
export const flightSide = a => (a % 2 === 0 ? -1 : 1); // the side of the flight from floor a up to a+1
export const flightPos = (a, t) => { const s = flightSide(a); return { x: s * (XIN + 0.3 + (XOUT - XIN - 0.3) * t), y: (a + t) * FH }; };

export function makeCars(NF) {
  const exp = [0]; for (let f = 4; f < NF - 2; f += 4) exp.push(f); exp.push(NF - 2);
  return [
    { k: 'local', name: 'LOCAL', x: -4.6, w: 2.2, cap: 3, speed: 1.0, floors: Array.from({ length: NF }, (_, i) => i) },
    { k: 'express', name: 'EXPRESS', x: 4.6, w: 2.0, cap: 2, speed: 1.8, floors: exp },
  ].map(c => ({ ...c, y: 0, dir: 0, state: 'open', t: 1, stall: 0, riders: [], calls: new Set() }));
}

// Seeded: the same seed builds the same tower on any machine
export function makeTower(NF, seed = 1) {
  const r = rng(seed), cars = makeCars(NF), vents = [], furn = [];
  const nearDoor = (x, f) => cars.some(c => c.floors.includes(f) && Math.abs(x - c.x) < c.w / 2 + 1.0);
  const nearVent = (x, f, gap) => vents.some(v => (v.a === f || v.a + 2 === f || v.a + 1 === f) && Math.abs(v.x - x) < gap);
  const finZone = (x, f) => (f === 0 || f === NF - 1) && Math.abs(x) < FIN + 1.2;
  for (let a = 0; a + 2 < NF; a++) {
    if (r() > 0.55 && vents.length >= Math.floor((a + 1) / 3)) continue;
    for (let tries = 0; tries < 30; tries++) {
      const x = -9.6 + r() * 19.2;
      if (nearDoor(x, a) || nearDoor(x, a + 2) || finZone(x, a) || finZone(x, a + 2) || nearVent(x, a, 2.4) || nearVent(x, a + 2, 2.4)) continue;
      vents.push({ i: vents.length, a, x, by: null }); break;
    }
  }
  const KINDS = [['desk', 0.85, 0.78], ['copier', 0.55, 0.95], ['cooler', 0.3, 1.0], ['plant', 0.35, 0.9], ['cart', 0.6, 0.85]]; // all low enough to jump
  for (let f = 0; f < NF - 1; f++) {
    const want = f === 0 ? 1 : 2 + (r() < 0.4 ? 1 : 0);
    for (let k = 0, tries = 0; k < want && tries < 60; tries++) {
      const [kind, hw, h] = KINDS[Math.floor(r() * KINDS.length)], x = -9.4 + r() * 18.8;
      if (nearDoor(x, f) || finZone(x, f) || vents.some(v => (v.a === f || v.a + 2 === f) && Math.abs(v.x - x) < hw + GRATE + 0.9)) continue;
      if (furn.some(b => b.f === f && Math.abs(b.x - x) < b.hw + hw + 1.6)) continue;
      furn.push({ f, x, hw, h, kind }); k++;
    }
  }
  return { NF, cars, vents, furn };
}

// what the riders want: each rider's stick pushes up (+1) or down (-1); the car follows the sum
export const voteOf = sticks => sticks.reduce((s, y) => s + (y > 0.5 ? 1 : y < -0.5 ? -1 : 0), 0);
const top = c => c.floors[c.floors.length - 1], bottom = c => c.floors[0];
// the next floor this car serves past y, going dir (or null)
export function nextStop(c, y, dir) {
  if (dir > 0) { for (const f of c.floors) if (f > y + 1e-6) return f; return null; }
  for (let i = c.floors.length - 1; i >= 0; i--) if (c.floors[i] < y - 1e-6) return c.floors[i]; return null;
}
export function call(c, f) { if (c.floors.includes(f) && !(c.state === 'open' && Math.abs(c.y - f) < 1e-6)) c.calls.add(f); }

// One step of a car. vote: the riders' sum. Answers what happened: 'open' (doors opened at a floor), 'move', or ''.
// Rules: riders steer by the sum of their sticks. A car with riders stops at a floor when nobody pushes on (or they
// cancel out), when someone called it to that floor (going either way: anyone can slow the car down), or at the end
// of its run. An empty car goes to the nearest call.
export function stepCar(c, dt, vote) {
  const want = Math.sign(vote);
  if (c.stall > 0) { c.stall -= dt; return ''; }
  if (c.state === 'open') {
    c.t += dt; c.calls.delete(Math.round(c.y));
    let go = 0;
    if (c.riders.length) { if (want && c.t > 1.0 && nextStop(c, c.y, want) != null) go = want; }
    else if (c.calls.size && c.t > 0.8) { let best = null; for (const f of c.calls) if (best == null || Math.abs(f - c.y) < Math.abs(best - c.y)) best = f; go = Math.sign(best - c.y); }
    if (go) { c.state = 'closing'; c.t = 0.6; c.dir = go; }
    return '';
  }
  if (c.state === 'closing') { c.t -= dt; if (c.t <= 0) { c.state = 'moving'; c.y = Math.round(c.y); c.next = nextStop(c, c.y, c.dir); } return ''; }
  if (c.state === 'moving') {
    const nx = c.next;
    if (nx == null) { c.y = c.dir > 0 ? top(c) : bottom(c); return open(c); }
    const ny = c.y + c.dir * c.speed * dt;
    if ((ny - nx) * c.dir >= 0) {
      // arriving at a floor this car serves: stop or carry on
      const ridersStop = c.riders.length && want !== c.dir, emptyStop = !c.riders.length && (c.calls.has(nx) || !c.calls.size);
      if (c.calls.has(nx) || ridersStop || emptyStop || nx === top(c) || nx === bottom(c)) { c.y = nx; return open(c); }
      c.y = ny; c.next = nextStop(c, nx, c.dir); return 'move';
    }
    c.y = ny; return 'move';
  }
  return '';
}
function open(c) { c.state = 'open'; c.t = 0; c.dir = 0; c.calls.delete(Math.round(c.y)); return 'open'; }

// drinks for a whole game: per race, whoever finished last (and anyone still in the building) drinks 1, the winner hands out 2
export function tally(ids, races) {
  const out = Object.fromEntries(ids.map(id => [id, { take: 0, give: 0, wins: 0, lasts: 0 }]));
  for (const { order } of races) {
    const left = ids.filter(id => !order.includes(id));
    if (order.length) { out[order[0]].wins++; out[order[0]].give += 2; }
    const losers = left.length ? left : order.length > 1 ? [order[order.length - 1]] : [];
    for (const id of losers) { out[id].lasts++; out[id].take += 1; }
  }
  return out;
}
