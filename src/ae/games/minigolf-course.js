// ---------- MINI GOLF CHAOS: the three holes and the ball physics, with no THREE in it (the logic test runs it in node) ----------
// The course is flat ground in x (tee on the left, cup on the right) and z. Every ball is a circle of radius R.
// Walls are segments, bumpers are circles that kick, water and lava are boxes and rings, sand is a box that drags,
// ramps are boxes that push, the volcano is a cone that pushes out. The windmill's blades and the gator's jaw are
// segments that are only there part of the time.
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
    water: [{ x0: -3.2, z0: -3.4, x1: 0.2, z1: -0.65 }, { x0: -3.2, z0: 0.65, x1: 0.2, z1: 5 }],
    sand: [{ x0: 8.2, z0: 2.6, x1: 10, z1: 5 }, { x0: 8.2, z0: -5, x1: 10, z1: -2.6 }],
    ramps: [{ x0: -3.2, z0: -5, x1: 0.2, z1: -3.4, ax: -4.2, az: 0, belt: true }],
    cones: [], rings: [],
    paths: [[{ x: -4.0, z: 0 }, { x: 1.0, z: 0 }, { x: 4.9, z: 0 }, { x: 7.5, z: 0 }], [{ x: -4.2, z: -4.2 }, { x: 1.2, z: -4.2 }, { x: 4.9, z: 0 }, { x: 7.5, z: 0 }]],
  },
];

// ----- the moving parts: where they are at time t -----
export function windmillShut(W, t) { // a blade hangs across the tunnel's mouth
  const a = t * W.spin; let m = 9; for (let k = 0; k < 4; k++) m = Math.min(m, Math.abs(wrap(a + k * PI / 2))); return m < 0.3;
}
export function gatorOpen(G, t) { const p = t % (G.open + G.shut); return { open: p < G.open, p, left: p < G.open ? G.open - p : G.open + G.shut - p }; }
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
  return { H, walls, balls, t: 0 };
}
export function putt(S, b, ang, power) {
  const v = Math.max(0, Math.min(1, power)) * VMAX; b.lx = b.x; b.lz = b.z; b.vx = Math.cos(ang) * v; b.vz = Math.sin(ang) * v; b.strokes++; b.by = -1; b.rest = 0;
}
export const speed = b => Math.hypot(b.vx, b.vz);
export const canPutt = b => !b.in && speed(b) < PUTTABLE;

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
export function step(S, dt) {
  const H = S.H, ev = [], live = S.balls.filter(b => !b.in);
  let left = dt;
  while (left > 1e-6) {
    const h = Math.min(1 / 240, left); left -= h; S.t += h;
    const mv = movers(H, S.t);
    for (const b of live) {
      if (b.in) continue;
      b.byT -= h; if (b.byT <= 0) b.by = -1;
      // ramps and the volcano push; then rolling friction (sand drags a lot)
      for (const r of H.ramps) if (inBox(r, b.x, b.z)) { b.vx += r.ax * h; b.vz += r.az * h; }
      for (const c of H.cones) { const dx = b.x - c.x, dz = b.z - c.z, d = Math.sqrt(dx * dx + dz * dz); if (d > c.r0 && d < c.r1) { b.vx += dx / d * c.k * h; b.vz += dz / d * c.k * h; } }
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
  for (const b of live) if (!b.in) { if (speed(b) < STILL) { b.vx = b.vz = 0; b.rest += dt; } else b.rest = 0; }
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
// play a shot out alone (no other balls) to see where it ends
export function simShot(S, b, ang, power, T = 4) {
  const c = { ...b }, S2 = { H: S.H, walls: S.walls, balls: [c], t: S.t }; putt(S2, c, ang, power); let haz = null;
  for (let t = 0; t < T && !c.in; t += 1 / 30) { for (const e of step(S2, 1 / 30)) if (e.k === 'water' || e.k === 'lava' || e.k === 'chomp' || e.k === 'whack') haz = e.k; if (haz || speed(c) === 0 && t > 0.2) break; }
  return { in: c.in, haz, x: c.x, z: c.z };
}
export function botPlan(S, b, rnd = Math.random) {
  const path = S.H.paths[b.i % S.H.paths.length]; let k0 = -1;
  for (let k = path.length - 1; k >= 0; k--) if (clear(S, b.x, b.z, path[k].x, path[k].z)) { k0 = k; break; }
  if (k0 < 0) { // nothing in sight: nudge toward the nearest path point, off whatever it is stuck on
    const tgt = path.reduce((a, p) => Math.hypot(p.x - b.x, p.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? p : a, path[0]);
    return { ang: Math.atan2(tgt.z - b.z, tgt.x - b.x) + (rnd() - 0.5) * 1.2, power: 0.25 + rnd() * 0.2, tgt };
  }
  const tgt = path[k0], last = k0 === path.length - 1, ang = Math.atan2(tgt.z - b.z, tgt.x - b.x), d = Math.hypot(tgt.x - b.x, tgt.z - b.z);
  // try a range of powers round the flat-ground guess, keep the one that ends best (in the cup, or nearest the point, never in a hazard)
  let best = null; const p0 = powerFor(last ? d + 0.3 : d);
  for (let k = 0; k < 16; k++) {
    const p = Math.min(1, Math.max(0.06, p0 * (0.7 + k * 0.07))), r = simShot(S, b, ang, p);
    const cost = r.in ? -1 + p * 0.01 : (r.haz ? 50 : 0) + Math.hypot(r.x - tgt.x, r.z - tgt.z);
    if (!best || cost < best.cost) best = { cost, power: p };
  }
  return { ang: ang + (rnd() - 0.5) * (last ? 0.04 : 0.08), power: Math.min(1, best.power * (0.96 + rnd() * 0.08)), tgt, last };
}
// is now a good moment to go through the windmill or into the gator's mouth? (bots wait for the gap)
export function goodMoment(S, b, plan) {
  const H = S.H, t = S.t;
  if (H.windmill) { const W = H.windmill, mx = W.x - W.len; // the blade must stay clear while the ball gets there
    if (b.x < mx && plan.tgt.x > mx) { const v = Math.max(2, plan.power * VMAX * 0.8), at = Math.max(0, (mx - b.x) / v); for (let k = -1; k <= 3; k++) if (windmillShut(W, t + at + k * 0.08)) return false; } }
  if (H.gator && plan.last) { const g = H.gator, v = Math.max(2, plan.power * VMAX * 0.8), at = Math.max(0, (g.x - b.x) / v), o = gatorOpen(g, t + at); if (!o.open || o.left < 0.25) return false; }
  return true;
}
