// ---------- HEIST: the rules that need no browser. The bank's plan, who plays which role, what a guard can see, the payout ----------
// Kept apart from heist.js so tests/logic.test.mjs can check them with plain node.

// ----- the crew's roles, in the order they are handed out (fewer players: the first ones; the rest have fallbacks) -----
// act: the role button on the phone. Every role also has GRAB (bags, the keycard, the gold cart, a cuffed friend).
export const ROLES = [
  { id: 'driller', name: 'THE DRILLER', short: 'DRILLER', act: 'DRILL', job: 'Drill the vault open. The drill jams: tap DRILL again. It is LOUD: guards come to look.', tip: 'Hold DRILL at the vault (after the keycard swipe). Also drills a locked door, slowly and loudly.' },
  { id: 'hacker', name: 'THE HACKER', short: 'HACKER', act: 'HACK', job: 'Open the keypad doors. Tap HACK anywhere else to loop the cameras near you.', tip: 'Hold HACK at a keypad door. Tap HACK away from doors: nearby cameras go to static for 10 s.' },
  { id: 'muscle', name: 'THE MUSCLE', short: 'MUSCLE', act: 'PUNCH', job: 'Knock out guards from behind. Punch cops off your friends.', tip: 'Tap PUNCH next to a guard. From behind: out cold. From the front: he yells.' },
  { id: 'inside', name: 'THE INSIDE MAN', short: 'INSIDE MAN', act: 'SCHMOOZE', job: 'You wear a guard uniform: guards and cameras ignore you (unless you carry loot). Lift the keycard off the manager.', tip: 'Hold SCHMOOZE by the sleeping manager: keycard. Tap it by a guard: he goes on a break.' },
  { id: 'decoy', name: 'THE DISTRACTION', short: 'DISTRACTION', act: 'BANG', job: 'Throw firecrackers. Guards go look. Cameras turn. Cops flinch.', tip: 'Tap BANG: a firecracker flies the way you push the stick.' },
  { id: 'bagman', name: 'THE BAG MAN', short: 'BAG MAN', act: 'THROW', job: 'Carry three bags at once (everyone else carries one). THROW bags at the van.', tip: 'Tap THROW: one bag flies the way you push the stick. Lands near the van: loaded.' },
  { id: 'wheel', name: 'THE WHEELMAN', short: 'WHEELMAN', act: 'HONK', job: 'Drive the van round the bank. Park at a door, dodge the patrol, be where the cops are not.', tip: 'Stick: drive along the street. Park by a door to load. HONK pulls guards to the wall. In the getaway: GO.' },
];
export const roleOf = id => ROLES.find(r => r.id === id);
// n players get the first n roles, shuffled over the seats by the game
export const rolesFor = n => ROLES.slice(0, Math.max(0, Math.min(ROLES.length, n))).map(r => r.id);

// ----- the bank: walls (thick lines) with door gaps, three locked doors, furniture -----
export const B = { x0: -14, x1: 14, z0: -9, z1: 7 }; // the building
export const OUT = { x0: -18.6, x1: 18.6, z0: -10.6, z1: 11.8 }; // the whole lot: street, alley, dock
export const WALLS = [];
const wallV = (x, ...zs) => { for (let i = 0; i < zs.length; i += 2) WALLS.push({ x0: x - 0.15, x1: x + 0.15, z0: zs[i], z1: zs[i + 1] }); };
const wallH = (z, ...xs) => { for (let i = 0; i < xs.length; i += 2) WALLS.push({ x0: xs[i], x1: xs[i + 1], z0: z - 0.15, z1: z + 0.15 }); };
wallH(-9, -14.15, 14.15); wallH(7, -14.15, -1.5, 1.5, 14.15);        // north; south with the front doors
wallV(-14, -9, -2.6, -0.9, 7); wallV(14, -9, 3.2, 5.8, 7);           // west with the alley door; east with the dock door
wallV(-7, -9, -3.7, -2.3, -1.1, 0.6, 3.4, 5.0, 7);                    // west wing | middle (the security door at z -3)
wallH(-4.5, -14, -11, -9.6, -7); wallH(1, -14, -12, -10.6, -7);       // security room / staff hall / break room
wallH(-4.5, -4.5, -1.1, 1.1, 4.5); wallH(-1.5, -7, 7);                // the vault's front (vault door gap) and the teller wall
WALLS.push({ x0: -7, x1: -4.5, z0: -9, z1: -4.5, solid: 1 }, { x0: 4.5, x1: 7, z0: -9, z1: -4.5, solid: 1 }); // concrete either side of the vault
wallV(7, -9, -0.9, 0.7, 7);                                            // middle | east wing (open into the count room)
wallH(-3, 7, 9, 10.4, 14); wallH(2, 7, 9.5, 11.5, 14);                // office (keypad door) / count room / loading dock
// the locked doors: a box that blocks until it opens. at: where you stand to work it
export const DOORS = [
  { id: 'office', name: 'OFFICE DOOR', x0: 9, x1: 10.4, z0: -3.15, z1: -2.85, at: { x: 9.7, z: -2.2 }, kind: 'keypad' },
  { id: 'sec', name: 'SECURITY DOOR', x0: -7.15, x1: -6.85, z0: -3.7, z1: -2.3, at: { x: -7.75, z: -3 }, kind: 'keypad' },
  { id: 'vault', name: 'THE VAULT', x0: -1.1, x1: 1.1, z0: -4.65, z1: -4.35, at: { x: 0, z: -3.75 }, kind: 'vault' },
];
export const FURN = [
  { k: 'counter', x0: -4.6, x1: 4.6, z0: 0.35, z1: 1.0 }, { k: 'bench', x0: -4.2, x1: -1.6, z0: 4.3, z1: 4.75 }, { k: 'bench', x0: 1.6, x1: 4.2, z0: 4.3, z1: 4.75 },
  { k: 'plant', x0: -6.6, x1: -6.0, z0: 6.2, z1: 6.75 }, { k: 'plant', x0: 6.0, x1: 6.6, z0: 6.2, z1: 6.75 },
  { k: 'monitors', x0: -13.8, x1: -9.4, z0: -8.85, z1: -8.0 }, { k: 'desk', x0: 10.0, x1: 12.6, z0: -7.4, z1: -6.4 },
  { k: 'cashtable', x0: 9.4, x1: 12.6, z0: -1.1, z1: 0.3 }, { k: 'crates', x0: 8.0, x1: 9.6, z0: 5.3, z1: 6.8 }, { k: 'crates', x0: 11.6, x1: 13.7, z0: 2.3, z1: 3.3 },
  { k: 'vending', x0: -13.8, x1: -12.9, z0: 5.6, z1: 6.8 }, { k: 'breaktable', x0: -11.2, x1: -9.6, z0: 3.2, z1: 4.4 },
  { k: 'dumpster', x0: -18.4, x1: -17.3, z0: 2.6, z1: 4.6 }, { k: 'shelf', x0: -4.3, x1: 4.3, z0: -8.85, z1: -8.35 },
];
export const ROOMS = [
  { id: 'SECURITY', x0: -14, x1: -7, z0: -9, z1: -4.5, col: '#2c3a4e' }, { id: 'STAFF HALL', x0: -14, x1: -7, z0: -4.5, z1: 1, col: '#3b3f47' },
  { id: 'BREAK ROOM', x0: -14, x1: -7, z0: 1, z1: 7, col: '#4a4237' }, { id: 'VAULT', x0: -4.5, x1: 4.5, z0: -9, z1: -4.5, col: '#4a4f57' },
  { id: 'VAULT HALL', x0: -7, x1: 7, z0: -4.5, z1: -1.5, col: '#33363d' }, { id: 'LOBBY', x0: -7, x1: 7, z0: -1.5, z1: 7, col: '#5a2f33' },
  { id: 'OFFICE', x0: 7, x1: 14, z0: -9, z1: -3, col: '#3e3550' }, { id: 'COUNT ROOM', x0: 7, x1: 14, z0: -3, z1: 2, col: '#2f4a3c' },
  { id: 'LOADING DOCK', x0: 7, x1: 14, z0: 2, z1: 7, col: '#3d3d3d' },
];
export const roomOf = (x, z) => { const r = ROOMS.find(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1); return r ? r.id : 'OUTSIDE'; };
export const inside = (x, z) => x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1;

// the van's road: a U round the bank (alley, front street, the dock side). Parking spots are where a door is
export const ROAD = [{ x: -16.4, z: -8.2 }, { x: -16.4, z: 9.4 }, { x: 16.4, z: 9.4 }, { x: 16.4, z: -2.2 }];
export const SPOTS = [
  { id: 'alley', name: 'THE ALLEY', x: -16.4, z: -1.75, door: { x: -13.4, z: -1.75 } },
  { id: 'front', name: 'THE FRONT', x: 0, z: 9.4, door: { x: 0, z: 6.4 } },
  { id: 'dock', name: 'THE DOCK', x: 16.4, z: 4.5, door: { x: 13.4, z: 4.5 } },
];
const segLen = ROAD.slice(1).map((p, i) => Math.hypot(p.x - ROAD[i].x, p.z - ROAD[i].z));
export const ROAD_LEN = segLen.reduce((a, b) => a + b, 0);
// a distance along the road -> a place and the way the road runs there
export function roadAt(s) {
  s = Math.max(0, Math.min(ROAD_LEN, s));
  for (let i = 0; i < segLen.length; i++) {
    if (s <= segLen[i] || i === segLen.length - 1) { const a = ROAD[i], b = ROAD[i + 1], k = Math.min(1, s / segLen[i]); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: (b.x - a.x) / segLen[i], dz: (b.z - a.z) / segLen[i], seg: i }; }
    s -= segLen[i];
  }
}
// the road distance of the closest point to (x, z)
export function roadS(x, z) {
  let best = 0, bd = 1e9, acc = 0;
  for (let i = 0; i < segLen.length; i++) {
    const a = ROAD[i], b = ROAD[i + 1], dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (segLen[i] ** 2)));
    const d = Math.hypot(a.x + dx * k - x, a.z + dz * k - z); if (d < bd) { bd = d; best = acc + k * segLen[i]; }
    acc += segLen[i];
  }
  return best;
}

// ----- what a guard or a camera can see -----
// does the segment a-b cross the box? (slab test in 2D)
export function segHitsBox(ax, az, bx, bz, b) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  for (const [p, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
  }
  return true;
}
// a clear line between two points: no wall and no shut door in between (furniture is low: it hides nobody)
export const clear = (ax, az, bx, bz, shut = []) => !WALLS.some(w => segHitsBox(ax, az, bx, bz, w)) && !shut.some(d => segHitsBox(ax, az, bx, bz, d));
// is (x, z) inside a cone that starts at (ox, oz), faces angle h (0 = +z, as atan2(dx, dz)), reach len, half angle half?
export function inCone(ox, oz, h, len, half, x, z) {
  const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz); if (d > len) return false; if (d < 0.35) return true;
  let a = Math.atan2(dx, dz) - h; a = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(a) <= half;
}
// a guard seeing a crew member: in the cone and a clear line. The inside man is invisible to guards and cameras unless he carries loot
export const visible = f => !f.aboard && !f.cuffed && !f.van && !(f.role === 'inside' && !f.bags.length && !f.pushing);
export const sees = (o, f, shut) => visible(f) && inCone(o.x, o.z, o.h, o.len, o.half, f.x, f.z) && clear(o.x, o.z, f.x, f.z, shut);

// ----- the loot -----
// what is in the safe deposit boxes: mostly junk, some of it worth a lot
export const BOXES = [
  ['BEARER BONDS', 250000], ['GRANDMA\'S DENTURES', 12], ['A SIGNED PHOTO OF A MAGICIAN', 40], ['GOLD WATCH', 35000], ['A SINGLE DIAMOND', 180000],
  ['SOMEBODY\'S WILL', 0], ['RARE BASEBALL CARD', 90000], ['A JAR OF TOENAILS', 1], ['THE DEED TO A BOWLING ALLEY', 120000], ['CONFEDERATE MONEY', 3],
  ['EMERALD NECKLACE', 140000], ['A HAMSTER (ALIVE)', 20], ['CRYPTO ON A NAPKIN', 60000], ['GOLD TOOTH', 900],
];
export const target = n => 500000 + 75000 * Math.max(1, n);
export const money = v => v >= 1e6 ? '$' + (v / 1e6).toFixed(v >= 1e7 ? 0 : 2).replace(/\.?0+$/, '') + 'M' : v >= 1000 ? '$' + Math.round(v / 1000) + 'K' : '$' + Math.round(v);

// ----- the drinks -----
// crew: [{ id, role, cuffed, aboard, heat, take }], outcome: { take, n, wheel }
// cuffed: drink 2 and lose. Crew short of the target: everyone else drinks 1. The loudest (heat 20+) drinks 1 more.
// Most money carried to the van hands out 2. A good haul: the wheelman hands out 1 too.
export function payout(crew, { take }) {
  const n = crew.length, good = take >= target(n), loud = crew.reduce((a, f) => f.heat > (a ? a.heat : 19) ? f : a, null);
  const mvp = crew.reduce((a, f) => f.take > (a ? a.take : 0) ? f : a, null);
  return crew.map(f => {
    const caught = f.cuffed && !f.aboard;
    let tk = caught ? 2 : good ? 0 : 1, give = 0;
    if (f === loud) tk++;
    if (f === mvp) give += 2;
    if (good && f.role === 'wheel' && !caught) give += 1;
    const note = `${roleOf(f.role).short}${f.take ? ' · carried ' + money(f.take) : ''}${caught ? ' · CUFFED' : ''}${f === loud ? ' · the loud one' : ''}`;
    return { id: f.id, take: tk, give, win: good && !caught, note };
  });
}

// how far a ray from (ox, oz) along (dx, dz) (a unit vector) gets before a box stops it, at most len. Boxes it starts in do not count
export function rayHit(ox, oz, dx, dz, len, boxes) {
  let best = len;
  for (const b of boxes) {
    let t0 = 0, t1 = best, ok = true;
    for (const [p, d, lo, hi] of [[ox, dx, b.x0, b.x1], [oz, dz, b.z0, b.z1]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } continue; }
      let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 > 1e-6 && t0 < best) best = t0;
  }
  return best;
}
