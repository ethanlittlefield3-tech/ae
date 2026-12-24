// ---------- MINI GOLF CHAOS: the five holes and the ball physics, with no THREE in it (the logic test runs it in node) ----------
// The course is flat ground in x (tee on the left, cup on the right) and z. Every ball is a circle of radius R.
// Walls are segments, bumpers are circles that kick, water and lava are boxes and rings, sand is a box that drags,
// ramps are boxes that push, the volcano is a cone that pushes out. The windmill's blades and the gator's jaw are
// segments that are only there part of the time; the pinball's bats turn and the trains drive through, and hit back.
export const R = 0.2, CUP = 0.3, VMAX = 12.5, DECEL = 3.4, DRAG = 0.22, STILL = 0.12, PUTTABLE = 0.45;
const PI = Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// a box of four walls round the course, with the course's own walls added
const box = (w, d) => { const x = w / 2, z = d / 2; return [[-x, -z, x, -z], [x, -z, x, z], [x, z, -x, z], [-x, z, -x, -z]]; };

export const HOLES = [
  { // ----- 1. THE WINDMILL: one tunnel through the windmill, or the long way round on a strip between two ponds -----
    id: 'windmill', name: 'THE WINDMILL', par: 3, w: 18, d: 9,
    tee: { x: -7.3, z: 0 }, cup: { x: 6.6, z: -1.1 },
    walls: [...box(18, 9), [0, -4.5, 0, -1.3], [0, 1.3, 0, 3.3]],
    windmill: { x: 0, z: 0, half: 0.5, len: 1, depth: 1.3, spin: 1.5 },
    posts: [{ x: 3.9, z: -2.6, r: 0.42, kick: 3 }, { x: 4.6, z: 1.0, r: 0.42, kick: 3 }, { x: 7.8, z: 1.7, r: 0.42, kick: 3 }, { x: -3.6, z: -2.7, r: 0.35 }, { x: -4.2, z: 2.7, r: 0.35 }],
    water: [{ x0: -4.2, z0: 1.55, x1: -0.15, z1: 3.3 }, { x0: 0.15, z0: 1.55, x1: 4.0, z1: 3.3 }],
    sand: [{ x0: 7.6, z0: -4.5, x1: 9, z1: -2.7 }, { x0: -1.6, z0: -4.5, x1: -0.15, z1: -2.6 }],
    ramps: [], cones: [], rings: [],
    paths: [[{ x: -2.3, z: 0 }, { x: 1.7, z: 0 }, { x: 6.6, z: -1.1 }], [{ x: -4.7, z: 3.9 }, { x: 4.5, z: 3.9 }, { x: 6.6, z: -1.1 }], [{ x: -2.3, z: 0 }, { x: 1.7, z: 0 }, { x: 6.6, z: -1.1 }]],
  },
  { // ----- 2. THE VOLCANO: the cup is on the top, the slope rolls you back, and there is a moat of lava with two bridges -----
    id: 'volcano', name: 'THE VOLCANO', par: 3, w: 18, d: 10,
    tee: { x: -7.3, z: 0 }, cup: { x: 3.5, z: 0 },
    walls: [...box(18, 10)],
    posts: [{ x: -3.2, z: -2.4, r: 0.5 }, { x: -2.2, z: 2.6, r: 0.45 }, { x: -4.6, z: 0.6, r: 0.4 }, { x: -1.0, z: -0.2, r: 0.5, kick: 2.5 }],
    water: [], sand: [{ x0: -6.0, z0: -5, x1: -4.2, z1: -3.6 }],
    ramps: [],
    cones: [{ x: 3.5, z: 0, r0: 0.45, r1: 2.6, k: 2.4, h: 0.7 }],
    rings: [{ x: 3.5, z: 0, r0: 3.05, r1: 3.95, lava: true, gaps: [PI * 140 / 180, PI * 220 / 180], gap: 0.15 }],
    paths: [[{ x: -0.03, z: 2.95 }, { x: 3.5, z: 0 }], [{ x: -0.03, z: -2.95 }, { x: 3.5, z: 0 }]],
  },
  { // ----- 3. THE GATOR: a log over the pond (or the conveyor that runs backwards), then into the gator's mouth while it is open -----
    id: 'gator', name: 'THE GATOR', par: 4, w: 20, d: 10,
    tee: { x: -8.3, z: 0 }, cup: { x: 7.5, z: 0 },
    walls: [...box(20, 10),
      [6, -1.4, 6, -0.6], [6, 0.6, 6, 1.4], [6, -0.6, 8.4, -0.6], [6, 0.6, 8.4, 0.6], [8.4, -0.6, 8.4, 0.6], [6, -1.4, 9.6, -1.4], [6, 1.4, 9.6, 1.4], [9.6, -1.4, 9.6, 1.4]],
    gator: { x: 6, z: 0, half: 0.6, open: 1.5, shut: 1.1 },
    posts: [{ x: 3.1, z: 1.9, r: 0.42, kick: 3.5 }, { x: 3.1, z: -1.9, r: 0.42, kick: 3.5 }, { x: 1.7, z: 3.7, r: 0.42, kick: 3.5 }, { x: 1.7, z: -3.7, r: 0.42, kick: 3.5 }, { x: -6.0, z: 2.6, r: 0.4 }, { x: -6.0, z: -2.6, r: 0.4 }],
    water: [{ x0: -3.2, z0: -3.2, x1: 0.2, z1: -0.95 }, { x0: -3.2, z0: 0.95, x1: 0.2, z1: 5 }],
    sand: [{ x0: 8.2, z0: 2.6, x1: 10, z1: 5 }, { x0: 8.2, z0: -5, x1: 10, z1: -2.6 }],
    ramps: [{ x0: -3.2, z0: -5, x1: 0.2, z1: -3.2, ax: -4.2, az: 0, belt: true }],
    cones: [], rings: [],
    paths: [[{ x: -4.0, z: 0 }, { x: 1.0, z: 0 }, { x: 4.9, z: 0 }, { x: 7.5, z: 0 }], [{ x: -4.2, z: -4.2 }, { x: 1.2, z: -4.2 }, { x: 4.9, z: 0 }, { x: 7.5, z: 0 }]],
  },
  { // ----- 4. THE PINBALL: two bats that never stop turning, bumpers all over, and a funnel round the cup -----
    id: 'pinball', name: 'THE PINBALL', par: 3, w: 18, d: 10,
    tee: { x: -7.3, z: 0 }, cup: { x: 6.9, z: 0 },
    walls: [...box(18, 10), [6.4, -5, 9, -2.2], [9, 2.2, 6.4, 5], [5.6, -1.9, 7.6, -0.75], [7.6, 0.75, 5.6, 1.9]],
    bats: [{ x: -2.4, z: -2.15, len: 1.35, spin: 1.9 }, { x: -2.4, z: 2.15, len: 1.35, spin: -1.9 }],
    posts: [{ x: 1.0, z: 0, r: 0.5, kick: 4 }, { x: 2.7, z: -1.75, r: 0.45, kick: 4 }, { x: 2.7, z: 1.75, r: 0.45, kick: 4 }, { x: 0.6, z: -3.4, r: 0.42, kick: 3.5 }, { x: 0.6, z: 3.4, r: 0.42, kick: 3.5 }, { x: 8.3, z: 0, r: 0.35, kick: 2 }],
    water: [{ x0: 3.6, z0: -5, x1: 5.2, z1: -3.3 }, { x0: 3.6, z0: 3.3, x1: 5.2, z1: 5 }],
    sand: [], ramps: [], cones: [], rings: [],
    paths: [[{ x: 1.0, z: -1.25 }, { x: 4.4, z: 0 }, { x: 6.9, z: 0 }], [{ x: 1.0, z: 1.25 }, { x: 4.4, z: 0 }, { x: 6.9, z: 0 }]],
  },
  { // ----- 5. THE CROSSING: two railway lines over the green, a train on each, and a pond between them -----
    id: 'train', name: 'THE CROSSING', par: 3, w: 20, d: 9,
    tee: { x: -8.3, z: 0 }, cup: { x: 7.7, z: 0.6 },
    walls: [...box(20, 9)],
    trains: [{ x: -2.6, dir: 1, v: 5, len: 4.4, every: 4.6, at: 0 }, { x: 3.6, dir: -1, v: 6, len: 4.4, every: 4.1, at: 2.4 }],
    posts: [{ x: -5.4, z: -2.2, r: 0.4 }, { x: -5.2, z: 2.5, r: 0.4 }, { x: 5.6, z: -1.6, r: 0.42, kick: 3 }, { x: 5.8, z: 2.7, r: 0.42, kick: 3 }],
    water: [{ x0: -0.8, z0: -1.25, x1: 1.8, z1: 1.25 }],
    sand: [{ x0: 8.6, z0: -4.5, x1: 10, z1: -2.2 }, { x0: -1.2, z0: 3.4, x1: 2.2, z1: 4.5 }],
    ramps: [], cones: [], rings: [],
    paths: [[{ x: 0.5, z: -2.2 }, { x: 5.0, z: 0.4 }, { x: 7.7, z: 0.6 }], [{ x: 0.5, z: 2.2 }, { x: 5.0, z: 0.9 }, { x: 7.7, z: 0.6 }]],
  },
];

// ----- the moving parts: where they are at time t -----
export function windmillShut(W, t) { // a blade hangs across the tunnel's mouth
  const a = t * W.spin; let m = 9; for (let k = 0; k < 4; k++) m = Math.min(m, Math.abs(wrap(a + k * PI / 2))); return m < 0.3;
}
export function gatorOpen(G, t) { const p = t % (G.open + G.shut); return { open: p < G.open, p, left: p < G.open ? G.open - p : G.open + G.shut - p }; }
// a bat's angle, and where a train is: z of its nose and its tail (it comes out of one tunnel and goes into the other)
export const batAt = (B, t) => t * B.spin;
export const TRAIN = 0.36; // half as wide as a train
export function trainAt(H, L, t) { const p = (t + L.at) % L.every, z0 = H.d / 2 + 1.2, nose = -z0 + p * L.v; return { nose: nose * L.dir, tail: (nose - L.len) * L.dir, on: nose - L.len < z0, p }; }
// the extra walls in play at time t (each with what it does when hit). The list is the same one every time: asked for 240
// times a second, so read it at once and keep nothing of it
const MV = [], WHACK = { s: [0, 0, 0, 0], k: 'whack' }, CHOMP = { s: [0, 0, 0, 0], k: 'chomp' };
export function movers(H, t) {
  const out = MV; out.length = 0;
  if (H.windmill && windmillShut(H.windmill, t)) { const W = H.windmill, x = W.x - W.len - 0.12; const s = WHACK.s; s[0] = s[2] = x; s[1] = W.z - W.half; s[3] = W.z + W.half; out.push(WHACK); }
  if (H.gator && !gatorOpen(H.gator, t).open) { const g = H.gator; const s = CHOMP.s; s[0] = s[2] = g.x; s[1] = g.z - g.half; s[3] = g.z + g.half; out.push(CHOMP); }
  return out;
}
// windmill house walls are fixed; they are added to the hole's walls once
export function wallsOf(H) {
  const w = H.walls.slice();
  if (H.windmill) { const { x, z, half, len, depth } = H.windmill; w.push([x - len, z - depth, x - len, z - half], [x - len, z + half, x - len, z + depth], [x + len, z - depth, x + len, z - half], [x + len, z + half, x + len, z + depth], [x - len, z - half, x + len, z - half], [x - len, z + half, x + len, z + half], [x - len, z - depth, x + len, z - depth], [x - len, z + depth, x + len, z + depth]); }
  return w;
}

// ----- what is under a point -----
const inBox = (b, x, z, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
export function hazardAt(H, x, z, m = 0) {
  for (const b of H.water) if (inBox(b, x, z, m)) return 'water';
  for (const r of H.rings) { const d = Math.hypot(x - r.x, z - r.z); if (d > r.r0 - m && d < r.r1 + m) { const a = Math.atan2(z - r.z, x - r.x); if (!r.gaps.some(g => Math.abs(wrap(a - g)) < r.gap - m / d)) return r.lava ? 'lava' : 'water'; } }
  return null;
}
export const sandAt = (H, x, z) => H.sand.some(b => inBox(b, x, z));
export function heightAt(H, x, z) { // only the volcano has height (for the picture: the physics push does the climbing)
  for (const c of H.cones) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r1) return c.h * Math.min(1, (c.r1 - d) / (c.r1 - c.r0)); }
  return 0;
}

// ----- one hole being played -----
export function makeHole(H, n) {
  const walls = wallsOf(H), balls = [];
  for (let i = 0; i < n; i++) { const z = H.tee.z + (i - (n - 1) / 2) * 0.78, x = H.tee.x + (i % 2 ? 0.5 : -0.2); balls.push({ i, x, z, vx: 0, vz: 0, lx: x, lz: z, in: false, sx: NaN, sz: NaN, by: -1, byT: 0, strokes: 0, rest: 0 }); }
  return { H, walls, balls, t: 0, gust: null };
}
export function putt(S, b, ang, power) {
  const v = Math.max(0, Math.min(1, power)) * VMAX; b.lx = b.x; b.lz = b.z; b.vx = Math.cos(ang) * v; b.vz = Math.sin(ang) * v; b.strokes++; b.by = -1; b.rest = 0;
}
export const speed = b => Math.hypot(b.vx, b.vz);
export const canPutt = b => !b.in && speed(b) < PUTTABLE;

// a thing that moves and hits back: the bar from (x1, z1) to (x2, z2), `r` thick, whose touching point moves at (vx, vz)
function hitBar(b, x1, z1, x2, z2, r) {
  const m = R + r; if (b.x < Math.min(x1, x2) - m || b.x > Math.max(x1, x2) + m || b.z < Math.min(z1, z2) - m || b.z > Math.max(z1, z2) + m) return null;
  const dx = x2 - x1, dz = z2 - z1, u = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.z - z1) * dz) / (dx * dx + dz * dz || 1)));
  const px = x1 + dx * u, pz = z1 + dz * u, ox = b.x - px, oz = b.z - pz, d = Math.sqrt(ox * ox + oz * oz); if (d >= m || d < 1e-7) return null;
  const nx = ox / d, nz = oz / d; b.x = px + nx * m; b.z = pz + nz * m; return { nx, nz, px, pz };
}
function bats(S, b, ev) {
  const H = S.H;
  if (H.bats) for (const B of H.bats) {
    if (Math.abs(b.x - B.x) > B.len + 0.4 || Math.abs(b.z - B.z) > B.len + 0.4) continue;
    const a = batAt(B, S.t), cx = Math.cos(a) * B.len, cz = Math.sin(a) * B.len, h = hitBar(b, B.x - cx, B.z - cz, B.x + cx, B.z + cz, 0.09); if (!h) continue;
    const vx = -(h.pz - B.z) * B.spin * 1.6, vz = (h.px - B.x) * B.spin * 1.6, vn = (b.vx - vx) * h.nx + (b.vz - vz) * h.nz; if (vn >= 0) continue; // (1.6: it bats harder than it turns)
    b.vx -= 1.7 * vn * h.nx; b.vz -= 1.7 * vn * h.nz; if (vn < -1.2 && !ev.some(e => e.k === 'bat' && e.i === b.i)) ev.push({ k: 'bat', i: b.i, v: -vn });
  }
  if (H.trains) for (const L of H.trains) {
    if (Math.abs(b.x - L.x) > 0.7) continue; const T = trainAt(H, L, S.t); if (!T.on) continue;
    const h = hitBar(b, L.x, T.tail + L.dir * TRAIN, L.x, T.nose - L.dir * TRAIN, TRAIN); if (!h) continue;
    const side = b.x > L.x + 0.02 ? 1 : -1; b.vx = side * (5.5 + (b.i * 37 % 10) / 5); b.vz = b.vz * 0.3 + L.dir * L.v * 0.55; // tossed off the line, on the side it was on
    if (!ev.some(e => e.k === 'train' && e.i === b.i)) ev.push({ k: 'train', i: b.i, by: b.by });
  }
}
// somebody who is in blows on the balls that are not: a push over everything on the grass for half a second
export const GUST = { a: 9.5, t: 0.55 };
export function gust(S, ang, by) { S.gust = { x: Math.cos(ang) * GUST.a, z: Math.sin(ang) * GUST.a, t: GUST.t, by }; for (const b of S.balls) if (!b.in && b.i !== by) { b.by = by; b.byT = 3; } }

function hitSeg(b, s, e) { // push a ball out of a segment; returns the speed it hit with (0 if it did not)
  const x1 = s[0], z1 = s[1], x2 = s[2], z2 = s[3];
  if (b.x < Math.min(x1, x2) - R || b.x > Math.max(x1, x2) + R || b.z < Math.min(z1, z2) - R || b.z > Math.max(z1, z2) + R) return 0; // nowhere near it
  const dx = x2 - x1, dz = z2 - z1, L = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.z - z1) * dz) / (L || 1)));
  const px = x1 + dx * u, pz = z1 + dz * u, ox = b.x - px, oz = b.z - pz, d = Math.sqrt(ox * ox + oz * oz);
  if (d >= R || d < 1e-7) return 0;
  const nx = ox / d, nz = oz / d; b.x = px + nx * R; b.z = pz + nz * R;
  const vn = b.vx * nx + b.vz * nz; if (vn >= 0) return 0;
  b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz; return -vn;
}

// step the hole by dt; returns what happened, for the TV to show and score
const NONE = [];
export function step(S, dt) { // (S.quiet: nothing on the course moves, for a bot thinking a shot through; S.h: how fine the steps are)
  const H = S.H, ev = [], live = S.balls.filter(b => !b.in);
  let left = dt;
  while (left > 1e-6) {
    const h = Math.min(S.h || 1 / 240, left); left -= h; S.t += h;
    const mv = S.quiet ? NONE : movers(H, S.t), gu = S.gust; if (gu && (gu.t -= h) <= 0) S.gust = null;
    for (const b of live) {
      if (b.in) continue;
      b.byT -= h; if (b.byT <= 0) b.by = -1;
      // ramps and the volcano push; then rolling friction (sand drags a lot)
      for (const r of H.ramps) if (inBox(r, b.x, b.z)) { b.vx += r.ax * h; b.vz += r.az * h; }
      for (const c of H.cones) { const dx = b.x - c.x, dz = b.z - c.z, d = Math.sqrt(dx * dx + dz * dz); if (d > c.r0 && d < c.r1) { b.vx += dx / d * c.k * h; b.vz += dz / d * c.k * h; } }
      if (gu) { b.vx += gu.x * h; b.vz += gu.z * h; }
      // a ball lying still where it lay a moment ago: nothing here but a blade or the jaw can change that
      const still = b.vx === 0 && b.vz === 0 && b.x === b.sx && b.z === b.sz;
      let sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
      if (!still) {
        const dec = (DECEL + DRAG * sp + (sandAt(H, b.x, b.z) ? 12 : 0)) * h;
        if (sp <= dec) { b.vx = 0; b.vz = 0; } else { b.vx -= b.vx / sp * dec; b.vz -= b.vz / sp * dec; }
        b.x += b.vx * h; b.z += b.vz * h;
        // walls, bumpers and the moving parts
        for (const s of S.walls) { const v = hitSeg(b, s, 0.72); if (v > 1.5 && !ev.some(e => e.k === 'wall' && e.i === b.i)) ev.push({ k: 'wall', i: b.i, v }); }
        for (const p of H.posts) {
          const dx = b.x - p.x, dz = b.z - p.z, m = p.r + R, d2 = dx * dx + dz * dz; if (d2 >= m * m || d2 < 1e-14) continue; const d = Math.sqrt(d2);
          const nx = dx / d, nz = dz / d; b.x = p.x + nx * m; b.z = p.z + nz * m; const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vz -= 1.75 * vn * nz; if (p.kick) { b.vx += nx * p.kick; b.vz += nz * p.kick; ev.push({ k: 'bump', i: b.i, p }); } }
        }
      }
      for (const m of mv) {
        const v = hitSeg(b, m.s, 0.5); if (!v) continue;
        if (m.k === 'whack') { b.vx = -(5.5 + (b.i * 37 % 10) / 5); b.vz += ((b.i * 53 + Math.floor(S.t * 10)) % 7 - 3) * 0.8; ev.push({ k: 'whack', i: b.i, by: b.by }); }
        else { ev.push({ k: 'chomp', i: b.i, by: b.by }); hazard(b); }
      }
      if (!S.quiet && (H.bats || H.trains)) bats(S, b, ev);
      if (still && b.x === b.sx && b.z === b.sz) continue;
      b.sx = b.x; b.sz = b.z;
      // the cup: slow enough and you drop; too fast and it lips out
      const cx = b.x - H.cup.x, cz = b.z - H.cup.z, cd = Math.sqrt(cx * cx + cz * cz);
      if (cd < CUP) { sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz); if (sp < 4.6) { b.in = true; b.vx = b.vz = 0; ev.push({ k: 'sink', i: b.i }); continue; } else if (cd > 0.02) { b.vx -= cx / cd * 9 * h; b.vz -= cz / cd * 9 * h; } }
      // water and lava
      const hz = hazardAt(H, b.x, b.z); if (hz) { ev.push({ k: hz, i: b.i, by: b.by, x: b.x, z: b.z }); hazard(b); }
    }
    // balls knock each other about (who knocked whom is kept for 3 s, for the blame)
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], c = live[j]; if (a.in || c.in) continue; const dx = c.x - a.x, dz = c.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 >= R * R * 4 || d2 < 1e-14) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d, p = (R * 2 - d) / 2; a.x -= nx * p; a.z -= nz * p; c.x += nx * p; c.z += nz * p;
      const rv = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz; if (rv <= 0) continue;
      // the one that was moving faster before they met is the knocker
      const sa = Math.hypot(a.vx, a.vz), sc = Math.hypot(c.vx, c.vz);
      const J = rv * (1 + 0.92) / 2; a.vx -= J * nx; a.vz -= J * nz; c.vx += J * nx; c.vz += J * nz;
      if (J > 0.6) { if (sa >= sc) { c.by = a.i; c.byT = 3; } else { a.by = c.i; a.byT = 3; } ev.push({ k: 'clack', i: a.i, j: c.i, v: J }); }
    }
  }
  for (const b of live) if (!b.in) {
    if (speed(b) < STILL && !S.gust && !H.ramps.some(r => inBox(r, b.x, b.z))) { b.vx = b.vz = 0; b.rest += dt; if (!hazardAt(H, b.x, b.z, 0.02)) { b.lx = b.x; b.lz = b.z; } } else b.rest = 0; // (the wind and the conveyor start a ball off slower than STILL in one frame at 60 a second: it was stopped again every time, and lay on the belt for good. It goes back to where it last lay: a ball a friend had knocked on used to go back to the tee)
    const mx = H.w / 2 - R, mz = H.d / 2 - R; if (Math.abs(b.x) > mx) b.x = Math.sign(b.x) * mx; if (Math.abs(b.z) > mz) b.z = Math.sign(b.z) * mz; // (a pile-up in a corner may not squeeze one out)
  }
  return ev;
}
function hazard(b) { b.x = b.lx; b.z = b.lz; b.vx = b.vz = 0; b.strokes++; b.rest = 0; }

// ----- bots: aim at the farthest point on the hole's path they can see, hard enough to get there -----
function clear(S, x0, z0, x1, z1) {
  const H = S.H, L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.15);
  for (const s of S.walls) if (segDist(x0, z0, x1, z1, s) < R * 1.1) return false;
  for (const p of H.posts) if (pointSeg(p.x, p.z, x0, z0, x1, z1) < p.r + R) return false;
  for (let k = 1; k < n; k++) { const u = k / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u; if (hazardAt(H, x, z, 0.25)) return false; }
  return true;
}
const pointSeg = (px, pz, x1, z1, x2, z2) => { const dx = x2 - x1, dz = z2 - z1, L = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / (L || 1))); return Math.hypot(px - x1 - dx * u, pz - z1 - dz * u); };
function segDist(ax, az, bx, bz, s) {
  const [cx, cz, dx, dz] = s, cr = (ox, oz, px, pz, qx, qz) => (px - ox) * (qz - oz) - (pz - oz) * (qx - ox);
  const d1 = cr(ax, az, bx, bz, cx, cz), d2 = cr(ax, az, bx, bz, dx, dz), d3 = cr(cx, cz, dx, dz, ax, az), d4 = cr(cx, cz, dx, dz, bx, bz);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(pointSeg(cx, cz, ax, az, bx, bz), pointSeg(dx, dz, ax, az, bx, bz), pointSeg(ax, az, cx, cz, dx, dz), pointSeg(bx, bz, cx, cz, dx, dz));
}
// how far a putt at speed v rolls on the flat (dv/dx = -(DECEL + DRAG v) / v), and the power that rolls d units
export const rollOf = v => v / DRAG - DECEL / (DRAG * DRAG) * Math.log(1 + DRAG * v / DECEL);
export const powerFor = d => { let lo = 0, hi = VMAX; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (rollOf(m) < d) lo = m; else hi = m; } return Math.min(1, hi / VMAX); };
// play a shot out alone (no other balls) to see where it ends. quiet: the course stands still; lead: hit that many seconds from now
export function simShot(S, b, ang, power, { T = 4, quiet = false, lead = 0, h = 1 / 120 } = {}) {
  const c = { ...b, i: b.i }, S2 = { H: S.H, walls: S.walls, balls: [c], t: S.t + lead, quiet, h, gust: null }; putt(S2, c, ang, power); let haz = null, bat = false;
  for (let t = 0; t < T && !c.in; t += 1 / 30) { for (const e of step(S2, 1 / 30)) if (e.k === 'water' || e.k === 'lava' || e.k === 'chomp' || e.k === 'whack' || e.k === 'train') haz = e.k; else if (e.k === 'bat') bat = true; if (haz || speed(c) === 0 && t > 0.2) break; }
  return { in: c.in, haz, bat, x: c.x, z: c.z };
}
// the way a putt will roll on an empty course, for the dots on the TV: a point every GAP along it, up to a little past its
// first bounce. Written into out as x, z pairs; answers how many.
export function trace(S, b, ang, power, out, max = 22, gap = 0.42) {
  const c = { ...b }, S2 = { H: S.H, walls: S.walls, balls: [c], t: 0, quiet: true, h: 1 / 120, gust: null }; putt(S2, c, ang, power);
  let n = 0, run = 0, px = c.x, pz = c.z, stop = 1e9, dir = ang, all = 0;
  for (let k = 0; k < 480 && n < max; k++) {
    const ev = step(S2, 1 / 120); if (c.in || ev.some(e => e.k === 'water' || e.k === 'lava')) { if (c.in) { out[n * 2] = S.H.cup.x; out[n * 2 + 1] = S.H.cup.z; n++; } break; }
    const d = Math.hypot(c.x - px, c.z - pz); run += d; all += d; px = c.x; pz = c.z;
    if (stop > 1e8 && speed(c) > 0.3 && Math.abs(wrap(Math.atan2(c.vz, c.vx) - dir)) > 0.25) stop = all + 1.3;
    if (run >= gap) { run = 0; out[n * 2] = c.x; out[n * 2 + 1] = c.z; n++; }
    if (all > stop || speed(c) === 0) break;
  }
  return n;
}
// how far it is to the cup from anywhere on the grass, round the walls and the water: a grid, worked out once a hole
const CELL = 0.2;
export function field(H) {
  if (H.field) return H.field;
  const nx = Math.round(H.w / CELL), nz = Math.round(H.d / CELL), far = new Float32Array(nx * nz).fill(1e9), shut = new Uint8Array(nx * nz), walls = wallsOf(H);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5) * CELL - H.w / 2, z = (j + 0.5) * CELL - H.d / 2; if (hazardAt(H, x, z, 0.12) || walls.some(s => pointSeg(x, z, s[0], s[1], s[2], s[3]) < R) || H.posts.some(p => Math.hypot(x - p.x, z - p.z) < p.r + R)) shut[j * nx + i] = 1; }
  const at = (x, z) => Math.max(0, Math.min(nz - 1, Math.floor((z + H.d / 2) / CELL))) * nx + Math.max(0, Math.min(nx - 1, Math.floor((x + H.w / 2) / CELL)));
  const q = [at(H.cup.x, H.cup.z)]; far[q[0]] = 0;
  for (let h = 0; h < q.length; h++) { // (a queue that may look at a cell twice: quick enough for a few thousand cells)
    const c = q[h], ci = c % nx, cj = (c - ci) / nx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if ((!di && !dj) || i < 0 || j < 0 || i >= nx || j >= nz) continue; const k = j * nx + i, d = far[c] + (di && dj ? 1.414 : 1) * CELL; if (!shut[k] && d < far[k] - 1e-4) { far[k] = d; q.push(k); } }
  }
  return H.field = { at: (x, z) => { let d = far[at(x, z)]; if (d > 1e8) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) d = Math.min(d, far[at(x + a * CELL * 1.5, z + b * CELL * 1.5)] + 0.4); return Math.min(d, 60); } };
}
// roughly how many putts are left from here
const togo = (S, x, z) => 0.75 + field(S.H).at(x, z) * 0.09 + (clear(S, x, z, S.H.cup.x, S.H.cup.z) ? 0 : 0.75);
// A bot thinks a shot through a few tries at a time, so that seven of them never hold a frame up. It tries the way to the
// cup (its route's points it can see) and all round, at several powers, then the best few again a little off: a shot that only
// works to the hair is not a good one. think.more(k) plays k tries and says when it has made up its mind.
export function think(S, b, rnd = Math.random) {
  const H = S.H, path = H.paths[b.i % H.paths.length], tries = [], done = [], add = (ang, power, tgt, last) => tries.push({ ang, power: Math.max(0.05, Math.min(1, power)), tgt, last });
  const cup = path[path.length - 1];
  for (const p of path) { const d = Math.hypot(p.x - b.x, p.z - b.z), a = Math.atan2(p.z - b.z, p.x - b.x), last = p === cup; if (d < 0.5 || !clear(S, b.x, b.z, p.x, p.z)) continue; const p0 = powerFor(last ? d + 0.4 : d); for (const k of [0.92, 1, 1.12, 1.25]) add(a, p0 * k, p, last); if (last) for (const s of [-1, 1]) add(a + s * 0.5 * CUP / d, p0 * 1.1, p, true); }
  const turn = rnd() * 0.4; for (let k = 0; k < 16; k++) for (const p of [0.28, 0.5, 0.78]) add(turn + k * PI / 8, p, cup, false);
  const cost = (a, p) => { const r = simShot(S, b, a, p, { quiet: true }); return r.in ? 0 : r.haz ? 3.2 : togo(S, r.x, r.z); };
  let at = 0, phase = 0, best = [], plan = null;
  return {
    get plan() { return plan; },
    more(k = 4) {
      while (k-- > 0 && !plan) {
        if (!phase) { const t = tries[at++]; t.cost = cost(t.ang, t.power); done.push(t); if (at >= tries.length) { phase = 1; at = 0; best = done.sort((p, q) => p.cost - q.cost).slice(0, 4); for (const q of best) { q.sum = q.cost; } } }
        else { const t = best[at >> 2], [da, dp] = [[0.035, 1.04], [-0.035, 0.96], [0.035, 0.96], [-0.035, 1.04]][at & 3]; t.sum += cost(t.ang + da, t.power * dp); if (++at >= best.length * 4) { best.sort((p, q) => p.sum - q.sum); const t = best[0]; plan = { ang: t.ang + (rnd() - 0.5) * 0.07, power: Math.min(1, t.power * (0.96 + rnd() * 0.08)), tgt: t.tgt, last: t.last }; } }
      }
      return plan;
    },
  };
}
export const botPlan = (S, b, rnd = Math.random) => think(S, b, rnd).more(1e6);
// is now a good moment (or `lead` seconds from now)? Bots wait for the gap in the blades, the jaw to open, the train to pass.
export function goodMoment(S, b, plan, lead = 0) {
  const H = S.H; if (!H.windmill && !H.gator && !H.trains) return true;
  const r = simShot(S, b, plan.ang, plan.power, { lead }); return !(r.haz === 'whack' || r.haz === 'chomp' || r.haz === 'train');
}
