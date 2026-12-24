// ---------- THE FLOOR IS QUESO: the shape of the house (numbers only, no pictures: the game and tests/logic.test.mjs read it) ----------
// Six floors, FH apart. x runs along the house, z from the back wall (-HZQ) to the cut-open front (HZQ), y is up.
// Stairs climb in a band along the back wall; the slab above has a hole over them. Furniture and walls are boxes.
export const FH = 3, NF = 6, HXQ = 9, HZQ = 1.5, R = 0.3, STEP = 0.42, BAND = [-1.5, -0.66], RAIL = BAND[1] + 0.02;
export const NAMES = ['BASEMENT', 'KITCHEN', 'BEDROOMS', 'BATHROOM', 'ATTIC', 'ROOF'];
export const DOOR = [0.15, 0.95], DOORZ = 0.55; // every inside wall has its doorway here, one body wide
const FLOOR_Y = -14, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// stairs from floor i up to floor i+1: up the back of the house, a ladder from the attic to the roof. d: which way they climb
export const STAIRS = [];
for (let i = 0; i < NF - 1; i++) { const d = i % 2 ? -1 : 1, ladder = i === NF - 2; STAIRS.push({ i, d, xa: d * (ladder ? 7.0 : 3.5), xb: d * (ladder ? 8.4 : 7.5), y0: i * FH, ladder }); }
export const rampAt = (s, x) => s.y0 + FH * clamp((x - s.xa) / (s.xb - s.xa), 0, 1);
export const inBand = z => z > BAND[0] - 0.05 && z < BAND[1] + 0.05;
// the hole a staircase leaves in the floor above it: open until the steps are a step below the floor
export const holeOf = s => { const e = s.xa + (s.xb - s.xa) * (1 - 0.36 / FH); return { x0: Math.min(s.xa, e) - 0.05, x1: Math.max(s.xa, e) + 0.05 }; };
const HOLES = STAIRS.map(holeOf);
export const inHole = (i, x, z) => i > 0 && inBand(z) && x > HOLES[i - 1].x0 && x < HOLES[i - 1].x1;

// furniture and walls: a wall with a doorway at the front is two pieces
export const BLOCKS = [];
const box = (f, x, z, hx, hz, h, k) => BLOCKS.push({ f, x, z, hx, hz, y0: f * FH, y1: f * FH + h, k });
const wall = (f, x) => { box(f, x, -0.675, 0.1, 0.825, FH, 'wall'); box(f, x, 1.225, 0.1, 0.275, FH, 'wall'); };
wall(0, 1.2); box(0, -6, -1.0, 0.5, 0.45, 1.0, 'washer'); box(0, -8.3, -1.0, 0.5, 0.45, 2.0, 'boiler'); box(0, -1.5, 0.9, 0.45, 0.4, 0.6, 'boxes');
wall(1, 1.0); box(1, 4.2, 0.4, 0.9, 0.55, 1.0, 'island'); box(1, 8.35, 0.9, 0.5, 0.5, 2.1, 'fridge'); box(1, -6.2, 1.0, 0.9, 0.4, 0.5, 'table');
wall(2, -1.0); box(2, -5.0, 0.4, 1.1, 0.9, 0.7, 'bed'); box(2, 1.6, -1.05, 0.6, 0.4, 1.2, 'dresser'); box(2, 5.6, 1.0, 0.5, 0.4, 0.5, 'toybox');
wall(3, 1.0); box(3, 4.6, 0.9, 1.0, 0.55, 0.8, 'tub'); box(3, -1.0, -1.05, 0.35, 0.4, 0.7, 'toilet'); box(3, -5.8, 1.0, 0.6, 0.4, 0.9, 'sink');
wall(4, 0); box(4, -3.0, 0.6, 0.5, 0.5, 0.6, 'boxes'); box(4, 3.8, -0.9, 0.6, 0.5, 1.0, 'trunk'); box(4, -6.4, 0.8, 0.4, 0.4, 1.0, 'lamp');
box(5, -4.4, 0, 0.5, 0.5, 1.1, 'crate'); box(5, -6.1, 0, 0.6, 0.6, 2.2, 'chimney');
export const SPAWN = [[-7.6, 0.6], [-6.6, -0.2], [-5.4, 0.9], [-4.2, 0.1], [-3.2, -0.3], [-2.4, 0.8], [-0.6, -0.5]];
export const floorOf = y => clamp(Math.floor((y + 0.6) / FH), 0, NF - 1);

export function groundAt(x, z, y) { // the highest thing at (x, z) that feet at y can stand on
  let g = FLOOR_Y; const band = inBand(z);
  for (let i = 0; i < NF; i++) { const sy = i * FH; if (sy <= y + STEP && sy > g && !inHole(i, x, z)) g = sy; }
  if (band) for (const s of STAIRS) if (x >= Math.min(s.xa, s.xb) - 0.05 && x <= Math.max(s.xa, s.xb) + 0.05) { const r = rampAt(s, x); if (r <= y + STEP && r > g) g = r; }
  for (const b of BLOCKS) if (b.y1 <= y + STEP && b.y1 > g && Math.abs(x - b.x) < b.hx + 0.12 && Math.abs(z - b.z) < b.hz + 0.12) g = b.y1;
  return g;
}
export function ceilAt(x, z, y) { let c = 99; for (let i = 1; i < NF; i++) { const sy = i * FH - 0.3; if (sy > y + 0.6 && sy < c && !inHole(i, x, z)) c = sy; } return c; }

// a body (x, z, y, head, vx, vz, kx, kz) against walls, furniture, the outside of the house and the stairs. A staircase is
// solid from the side: its rail keeps a climber on it, and nobody walks through it from the room (a jump clears the rail
// at its foot). The ladder is only rungs.
export function collide(f) {
  for (const b of BLOCKS) {
    if (f.y >= b.y1 - STEP || f.y + f.head <= b.y0) continue;
    const dx = f.x - b.x, dz = f.z - b.z, ox = b.hx + R - Math.abs(dx), oz = b.hz + R - Math.abs(dz);
    if (ox > 0 && oz > 0) { if (ox < oz) { f.x += Math.sign(dx || 1) * ox; f.vx = f.kx = 0; } else { f.z += Math.sign(dz || 1) * oz; f.vz = f.kz = 0; } }
  }
  for (const s of STAIRS) {
    if (s.ladder || f.y < s.y0 - 0.1 || f.y > s.y0 + FH + 0.5) continue;
    const u = (f.x - s.xa) * s.d, len = Math.abs(s.xb - s.xa); if (u < 0.35 || u > len + R) continue;
    const r = rampAt(s, f.x), out = RAIL + 0.24;
    if (f.y + STEP < r) { // in the room beside the stairs, or behind their high end
      if (f.z >= out) continue; const oz = out - f.z, ox = len + R - u;
      if (ox < oz) { f.x += s.d * ox; f.vx = f.kx = 0; } else { f.z = out; f.vz = Math.max(0, f.vz); f.kz = Math.max(0, f.kz); }
    } else if (u < len * 0.88 && f.y < r + 0.55) { // the rail
      if (f.z < RAIL) { if (f.z > RAIL - 0.1) { f.z = RAIL - 0.1; f.vz = Math.min(0, f.vz); f.kz = Math.min(0, f.kz); } }
      else if (f.z < out) { f.z = out; f.vz = Math.max(0, f.vz); f.kz = Math.max(0, f.kz); }
    }
  }
  f.x = clamp(f.x, -HXQ + R, HXQ - R); f.z = clamp(f.z, -HZQ + R, HZQ - R);
}

// What a thumb means in a house seen from the side. The stick is mostly pushed left or right, so the way through is found
// for it: toward the doorway of the wall ahead, onto the stairs ahead, round the hole the stairs came up through. On stairs
// and on the ladder UP is up. Fills out { x, z } (z toward the front) from the stick's sx, sy; a pull the other way wins.
export function steer(f, sx, sy, out) {
  out.x = sx; out.z = -sy; if (!f.ground) return out;
  const i = clamp(Math.floor((f.y + 0.1) / FH), 0, NF - 1), s = STAIRS[i], band = f.z < RAIL, mid = (BAND[0] + BAND[1]) / 2;
  if (s && band && f.y > s.y0 + 0.1 && f.y < s.y0 + FH - 0.05 && Math.abs(f.y - rampAt(s, f.x)) < 0.2) { // on the stairs
    out.x = clamp(sx + s.d * sy, -1, 1); out.z = clamp((mid - f.z) * 3, -1, 1); return out;
  }
  if (Math.abs(f.y - i * FH) > 0.1) return out;
  if (s && sy > 0.5 && Math.abs(sx) < 0.4 && Math.abs(f.x - s.xa) < (s.ladder ? 1.8 : 1)) { out.x = clamp((s.xa + s.d * (s.ladder ? 0.12 : 0.25) - f.x) * 4, -1, 1); return out; } // UP beside the foot of the ladder or the stairs
  if (Math.abs(sx) < 0.3) return out;
  const dir = Math.sign(sx), pull = (z, k) => { out.z = clamp((z - f.z) * k, -1, 1); };
  for (const b of BLOCKS) { // a wall ahead: line up with its doorway
    if (b.k !== 'wall' || b.f !== i || b.z > 0) continue; const gap = (b.x - f.x) * dir;
    if (gap > -0.2 && gap < 1.5 && Math.abs(sy) < 0.8) { pull(DOORZ, 5); return out; }
  }
  if (i > 0) { // just up the stairs and turning back: walk round the hole, not down into it
    const p = STAIRS[i - 1], past = (f.x - p.xa) * p.d - Math.abs(p.xb - p.xa) * 0.88;
    if (dir === -p.d && past > -0.1 && past < 1.4 && f.z < RAIL + 0.3 && sy < 0.6) { out.z = 1; if (past < 0.45) out.x = 0; return out; }
  }
  if (s && dir === s.d && sy > -0.35) { const to = (s.xa - f.x) * s.d; if (to > -0.3 && to < 2.4) { pull(mid, 4); if (to < 0.7 && f.z > RAIL + 0.1) out.x *= 0.3; } } // the foot of the stairs
  return out;
}
