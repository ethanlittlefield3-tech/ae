// ---------- DR. NOBODY: the rules that need no screen (the holes in the patient, the junk in them, the bots, the drinks) ----------
// Everything here is in the belly's own flat coordinates: x along the body (the head is at -x, the feet at +x), z across it.
// A hole is a winding channel: a line of points from where the junk lies to the way out, and a half width. The junk is a
// disc of radius r. It touches the side when its middle is further than (half width - r) from the channel's line. The side
// stops it (slide): it scrapes along for a moment (SCRAPE) and only then is it a BZZT, so a thumb that is a tenth of a
// second late over the wifi has time to come off the wall. Slamming into the side is a BZZT at once.

export const BELLY = { ax: 3.15, az: 1.95 }; // the belly is an ellipse this wide and this tall
export const TOOLS = ['tweezers', 'magnet', 'plunger'];
export const TOOL = {
  tweezers: { name: 'TWEEZERS', grab: 0.16, col: '#D9E3EA', how: 'Hold GRAB right on it. Let go to put it down.' },
  magnet: { name: 'MAGNET', grab: 0.32, col: '#FF4A3D', how: 'Hold GRAB near it. It swings: go slow.' },
  plunger: { name: 'PLUNGER', grab: 0.2, col: '#FFB020', how: 'Hold GRAB still on it until it sticks. THWOP.' },
};
// the junk: which tool lifts it, and how big it is
export const JUNK = {
  dice: { name: 'A DIE', tool: 'tweezers', r: 0.11 }, ticket: { name: 'A LOTTERY TICKET', tool: 'tweezers', r: 0.11 }, pick: { name: 'A GUITAR PICK', tool: 'tweezers', r: 0.1 },
  tooth: { name: "SOMEONE ELSE'S TOOTH", tool: 'tweezers', r: 0.1 }, domino: { name: 'A DOMINO', tool: 'tweezers', r: 0.11 }, worm: { name: 'A GUMMY WORM', tool: 'tweezers', r: 0.11 },
  keys: { name: 'THE CAR KEYS', tool: 'magnet', r: 0.13 }, fork: { name: 'A FORK', tool: 'magnet', r: 0.12 }, cap: { name: 'A BOTTLE CAP', tool: 'magnet', r: 0.11 },
  harmonica: { name: 'A HARMONICA', tool: 'magnet', r: 0.13 }, wrench: { name: 'A WRENCH', tool: 'magnet', r: 0.13 }, spoon: { name: 'A SPOON', tool: 'magnet', r: 0.12 },
  eight: { name: 'THE 8 BALL', tool: 'plunger', r: 0.14 }, duck: { name: 'A RUBBER DUCK', tool: 'plunger', r: 0.15 }, egg: { name: 'A WHOLE EGG', tool: 'plunger', r: 0.13 },
  puck: { name: 'A HOCKEY PUCK', tool: 'plunger', r: 0.14 }, globe: { name: 'A SNOW GLOBE', tool: 'plunger', r: 0.15 }, buds: { name: 'AN EARBUD CASE', tool: 'plunger', r: 0.13 },
  chicken: { name: 'A WHOLE ROTISSERIE CHICKEN', big: true, r: 0.27 }, gnome: { name: 'A GARDEN GNOME', big: true, r: 0.26 }, bowl: { name: 'A BOWLING BALL', big: true, r: 0.27 },
};
// the five holes. clear = room left round the junk on each side (the half width is r + clear). The middle one is for the big thing.
export const HOLES = [
  { id: 'throat', name: 'THROAT', pts: [[-2.15, -0.42], [-1.85, -0.95], [-1.5, -0.45], [-1.15, -0.95], [-0.95, -0.55]], label: [-1.55, -1.42], clear: 0.12 },
  { id: 'lung', name: 'LEFT LUNG', pts: [[-1.2, 0.48], [-2.05, 0.4], [-2.15, 0.85], [-1.85, 1.15], [-1.1, 1.12]], label: [-1.62, -0.02], clear: 0.12 },
  { id: 'gut', name: 'THE GUT', pts: [[0.15, 0.62], [-0.33, 0.25], [-0.1, -0.3], [0.38, -0.6], [0.42, -1.12]], label: [-0.42, -1.0], clear: 0.17, big: true },
  { id: 'liver', name: 'LIVER', pts: [[1.45, -0.35], [2.05, -0.3], [2.15, -0.8], [1.75, -1.15], [1.25, -0.98]], label: [1.62, -1.5], clear: 0.11 },
  { id: 'bladder', name: 'BLADDER', pts: [[0.98, 0.42], [1.32, 0.9], [1.7, 0.42], [2.06, 0.88], [2.4, 0.48]], label: [1.7, 1.38], clear: 0.1 },
];

// ----- a channel's line: its length, the nearest point on it, the point a distance along it -----
export function lengthOf(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
export function nearest(pts, x, z) {
  let best = { d: Infinity, s: 0, x: pts[0][0], z: pts[0][1] }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d - 1e-9) best = { d, s: acc + L * t, x: px, z: pz };
    acc += L;
  }
  return best;
}
export function pointAt(pts, s) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
    if (s <= acc + L || i === pts.length - 1) { const t = Math.max(0, Math.min(1, (s - acc) / L)); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t }; }
    acc += L;
  }
  return { x: pts[0][0], z: pts[0][1] };
}
// (a hole two things come out of, one after the other, is cut once, for the bigger one: its half width is then its own, w)
export const halfWidth = (hole, r) => hole.w ?? r + hole.clear;
// where a piece of junk at x, z stands in its hole: 'out' (it reached the way out), 'touch' (it hit the side) or 'ok'
export function check(hole, r, x, z) {
  const n = nearest(hole.pts, x, z), L = lengthOf(hole.pts), w = halfWidth(hole, r);
  if (n.s >= L - 0.05 && n.d <= w + 0.02) return { k: 'out', n };
  return { k: n.d > w - r ? 'touch' : 'ok', n };
}
// a move from a to b, looked at in steps of at most 0.025 so a quick flick can't hop over a wall. off(t) is how far the body
// itself has moved at that point of the step (it twitches). Answers the first thing that happened.
export function sweep(hole, r, ax, az, bx, bz, offA = [0, 0], offB = [0, 0]) {
  const n = Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(offB[0] - offA[0], offB[1] - offA[1])) / 0.025));
  for (let i = 1; i <= n; i++) {
    const t = i / n, ox = offA[0] + (offB[0] - offA[0]) * t, oz = offA[1] + (offB[1] - offA[1]) * t;
    const x = ax + (bx - ax) * t - ox, z = az + (bz - az) * t - oz, c = check(hole, r, x, z);
    if (c.k !== 'ok') return { k: c.k, x, z, t };
  }
  return { k: 'ok', x: bx - offB[0], z: bz - offB[1], t: 1 };
}
// a move from a to b along the hole, as a hand feels it: the side stops the junk and it slides along. over = how far past the
// wall the hand has got (a scrape is a little, a slam is a lot). Small steps, so it cannot hop into the next leg.
export const SCRAPE = { grace: 0.2, heal: 0.7, slam: 0.16 };
export function slide(hole, r, ax, az, bx, bz) {
  const lim = halfWidth(hole, r) - r, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.025)), dx = (bx - ax) / n, dz = (bz - az) / n;
  let x = ax, z = az, touch = false;
  for (let i = 0; i < n; i++) {
    x += dx; z += dz; const c = check(hole, r, x, z);
    if (c.k === 'out') return { k: 'out', x, z, over: 0 };
    if (c.k === 'touch') { touch = true; const k = (lim - 1e-6) / c.n.d; x = c.n.x + (x - c.n.x) * k; z = c.n.z + (z - c.n.z) * k; }
  }
  return { k: touch ? 'touch' : 'ok', x, z, over: Math.hypot(bx - x, bz - z) };
}
// where a dropped thing lands: the last bend it has properly come round (the bottom, if it never came round one)
export function backTo(hole, s) {
  let acc = 0, b = 0;
  for (let i = 1; i < hole.pts.length - 1; i++) { acc += Math.hypot(hole.pts[i][0] - hole.pts[i - 1][0], hole.pts[i][1] - hole.pts[i - 1][1]); if (s > acc + 0.12) b = acc; }
  return b;
}
// is every hole, with the biggest junk that can go in it, well inside the belly
export function fits(hole, r) { const w = halfWidth(hole, r); for (const [x, z] of hole.pts) for (let a = 0; a < 6.283; a += 0.4) { const px = x + Math.cos(a) * w, pz = z + Math.sin(a) * w; if ((px / BELLY.ax) ** 2 + (pz / BELLY.az) ** 2 > 0.92) return false; } return true; }

// ----- what is in the patient tonight: one thing per hole, the big one in the gut, and every tool gets at least one -----
// Six surgeons empty five holes in half a minute, and half of them never get a turn. So for three surgeons and up some of
// the small holes have something else under the first thing (under: true), one more for each tool.
export const extrasFor = surgeons => surgeons >= 4 ? 3 : surgeons === 3 ? 2 : 0;
export function deal(rnd = Math.random, surgeons = 1) {
  const by = t => Object.keys(JUNK).filter(k => JUNK[k].tool === t), bigs = Object.keys(JUNK).filter(k => JUNK[k].big);
  const tools = shuffle([...TOOLS, TOOLS[Math.floor(rnd() * 3)]], rnd), used = new Set(), out = [];
  let ti = 0;
  for (const h of HOLES) {
    let k;
    if (h.big) k = bigs[Math.floor(rnd() * bigs.length)];
    else { const list = by(tools[ti++]).filter(x => !used.has(x)); k = list[Math.floor(rnd() * list.length)]; }
    used.add(k); out.push({ hole: h.id, k });
  }
  const under = shuffle(HOLES.filter(h => !h.big), rnd), more = shuffle([...TOOLS], rnd);
  for (let i = 0; i < extrasFor(surgeons); i++) { const list = by(more[i]).filter(x => !used.has(x)), k = list[Math.floor(rnd() * list.length)]; used.add(k); out.push({ hole: under[i].id, k, under: true }); }
  return out;
}
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// which tool each surgeon holds: by seat order, round the three
export const toolFor = i => TOOLS[i % TOOLS.length];
// can this surgeon lift that junk? Its own tool always; any tool when nobody awake holds the right one (a phone gone to
// sleep must not leave a hole nobody can empty)
export function canLift(junkKey, tool, awakeTools) { const j = JUNK[junkKey]; if (j.big) return true; return j.tool === tool || !awakeTools.includes(j.tool); }
// how many hands the big one takes: two when two surgeons are awake, else one
export const handsFor = awake => Math.min(2, Math.max(1, awake));

// ----- a bot surgeon: the point to aim the tip at while carrying, a little way along the channel -----
export function botAim(hole, s, look = 0.16) { return pointAt(hole.pts, Math.min(lengthOf(hole.pts), s + look)); }

// ----- the body: a spring that pulls the belly back to where the patient's squirm wants it. A twitch is a kick to it. -----
export const BODY = { k: 70, c: 7.5, kick: 3.1, squirm: 0.07, tell: 0.7, gap: 6, first: 8, twitches: 3 };
export function stepBody(b, dt, tx = 0, tz = 0) {
  const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
  for (let i = 0; i < n; i++) { b.vx += ((tx - b.x) * BODY.k - b.vx * BODY.c) * h; b.vz += ((tz - b.z) * BODY.k - b.vz * BODY.c) * h; b.x += b.vx * h; b.z += b.vz * h; }
  return b;
}

// a surgeon with nothing to pull holds the patient down: how much of a squirm or a twitch is left with n of them on (two at most count)
export const heldDown = n => [1, 0.62, 0.42][Math.min(2, Math.max(0, n))];

// ----- the drinks -----
// end: 'all' (all five out), 'flat' (flatline) or 'time'. surgeons: [{ id, out, zaps, active }]. patient: { id, active, twitches, caused }.
// A seat that never did a thing is never handed a win.
// One twitch can catch everybody at once: the first BZZT of it costs the full price, the others `chain`. A thing out does the patient good.
export const HP = { start: 100, zap: 12, chain: 6, out: 4 };
export function tally(end, surgeons, patient, killer = null) {
  const res = [];
  const mvp = end === 'all' ? [...surgeons].filter(s => s.active).sort((a, b) => b.out - a.out || a.zaps - b.zaps)[0] : null;
  for (const s of surgeons) {
    const r = { id: s.id, take: 0, give: 0, win: false, note: `${s.out} out${s.zaps ? ` · ${s.zaps} buzz${s.zaps > 1 ? 'es' : ''}` : ''}` };
    if (end === 'all') { r.win = !!s.active; if (s === mvp) { r.give = 2; r.note += ' · MVP'; } }
    else { r.take = end === 'flat' && killer === s.id ? 2 : 1; if (end === 'flat' && killer === s.id) r.note += ' · last buzz'; }
    res.push(r);
  }
  if (patient) {
    const p = { id: patient.id, take: 0, give: 0, win: false, note: `the patient · ${patient.twitches} twitch${patient.twitches === 1 ? '' : 'es'}` };
    if (end === 'all') p.take = 2;
    else if (patient.active) { p.win = true; p.give = end === 'flat' ? 2 : 1; }
    res.push(p);
  }
  return res;
}
