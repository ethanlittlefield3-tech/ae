// ---------- INSIDE GRAMPA: everything it draws ----------
// The pill (a sightseeing sub the size of a vitamin, with the crew in a glass bubble on top), grampa himself in his
// recliner, the living room, every cell, germ, crumb and booger, the textures (drawn on canvases, nothing downloaded)
// and the tube builder that makes his throat, his veins and his nose: a path through the body, and a wet wall around it.
// Shapes of one rigid thing are baked into one mesh with its colours in the vertices (chars.js bake), so a germ, a pill or
// a slice of cake is one draw call, and a hundred germs are one more (InstancedMesh).
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';

const PI = Math.PI, V = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const G_ = {
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 16, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open),
  sph: (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h), cap: (r, l, s = 12) => new THREE.CapsuleGeometry(r, l, 5, s), cone: (r, h, s = 12) => new THREE.ConeGeometry(r, h, s),
  tor: (r, t, s = 18, arc = PI * 2) => new THREE.TorusGeometry(r, t, 8, s, arc), half: (r, w = 20, h = 10) => new THREE.SphereGeometry(r, w, h, 0, PI * 2, 0, PI / 2),
};
// a little noise that tiles: a sum of sines (cheap, and the same on every machine)
const wob = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.sin(y * 2.3 - z * 2.9) * Math.sin(z * 1.9 + x * 2.2);
export const wobble = wob;
export const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// the geometry of a group of shapes, baked into one (vertex colours), centred where the group's origin is
export function geoOf(group) { bake(group, [], { shadows: false }); const m = group.children.find(c => c.userData.baked); const g = m.geometry; group.remove(m); return g; }

// ---------- textures drawn on canvases ----------
export function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h, c);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
// a seeded random for the drawings, so every TV draws the same veins
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// wet flesh: light with darker branching veins and pale blotches. Grey-ish, so the wall's own colour tints it
export function veinTex(seed = 3, { veins = 7, base = '#e0cfd3', vein = '#7a2f44', blot = '#fff6f6', dark = '#a8707e' } = {}) {
  const r = rnd(seed);
  return canvasTex(512, 512, (x, W, H) => {
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    // soft light and shade first (tiles: every blot is drawn on all sides)
    const soft = (px, py, rr, col, a) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { const cx = px + ox, cy = py + oy; if (cx + rr < 0 || cx - rr > W || cy + rr < 0 || cy - rr > H) continue; const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, col + a); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); } };
    for (let i = 0; i < 22; i++) soft(r() * W, r() * H, 60 + r() * 110, dark, '50');
    for (let i = 0; i < 70; i++) soft(r() * W, r() * H, 8 + r() * 34, blot, 'a0');
    // a few veins that taper and fork once or twice: a wide faint stroke under a thin one reads as soft without a blur
    x.lineCap = 'round'; x.strokeStyle = vein;
    const seg = (ax, ay, bx, by) => {
      const m = x.lineWidth + 2, nearX = Math.min(ax, bx) < m || Math.max(ax, bx) > W - m, nearY = Math.min(ay, by) < m || Math.max(ay, by) > H - m;
      for (const ox of nearX ? [-W, 0, W] : [0]) for (const oy of nearY ? [-H, 0, H] : [0]) { x.beginPath(); x.moveTo(ax + ox, ay + oy); x.lineTo(bx + ox, by + oy); x.stroke(); }
    };
    const branch = (px, py, a, w, n, depth) => {
      for (let s = 0; s < n && w > 0.6; s++) {
        const nx = px + Math.cos(a) * 7, ny = py + Math.sin(a) * 7;
        x.lineWidth = w * 2.6; x.globalAlpha = 0.08; seg(px, py, nx, ny);
        x.lineWidth = w; x.globalAlpha = 0.2 + Math.min(0.35, w / 14); seg(px, py, nx, ny);
        px = ((nx % W) + W) % W; py = ((ny % H) + H) % H; a += (r() - 0.5) * 0.5; w *= 0.982;
        if (depth < 2 && r() < 0.045) branch(px, py, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), w * 0.6, (n - s) * 0.7 | 0, depth + 1);
      }
    };
    for (let i = 0; i < veins; i++) branch(r() * W, r() * H, r() * PI * 2, 3.5 + r() * 4.5, 40 + (r() * 40 | 0), 0);
    x.globalAlpha = 1;
    // a fine wet grain
    for (let i = 0; i < 1800; i++) { x.fillStyle = r() < 0.55 ? '#ffffff20' : '#4a102018'; const s = 1 + r() * 2; x.fillRect(r() * W, r() * H, s, s); }
  }, [1, 1]);
}
// heart muscle: long fibres, a little wavy
export function muscleTex(seed = 7) {
  const r = rnd(seed);
  return canvasTex(512, 512, (x, W, H) => {
    x.fillStyle = '#d6c4c8'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 150; i++) {
      const y0 = r() * H, a = 3 + r() * 6, f = 0.01 + r() * 0.02, ph = r() * 9; x.strokeStyle = r() < 0.5 ? '#8c4a5a' : '#f2e6e8'; x.globalAlpha = 0.25 + r() * 0.35; x.lineWidth = 1 + r() * 3; x.beginPath();
      for (let px = -10; px <= W + 10; px += 8) { const py = y0 + Math.sin(px * f + ph) * a; px < 0 ? x.moveTo(px, py) : x.lineTo(px, py); } x.stroke();
    }
    x.globalAlpha = 1;
  }, [1, 1]);
}
// the wallpaper in grampa's living room: stripes and little flowers
export function wallpaperTex() {
  return canvasTex(256, 256, (x, W, H) => {
    x.fillStyle = '#7f9a76'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { x.fillStyle = '#6f8a66'; x.fillRect(i * 64 + 26, 0, 12, H); }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const px = j * 64 + 10, py = i * 32 + (j % 2) * 16 + 8; x.fillStyle = '#e8d9a8'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(px + Math.cos(k * 1.26) * 3, py + Math.sin(k * 1.26) * 3, 2.4, 0, 7); x.fill(); } x.fillStyle = '#c0583e'; x.beginPath(); x.arc(px, py, 1.6, 0, 7); x.fill(); }
  }, [6, 2]);
}
// a sign or a banner: big letters on a coloured board
export function textTex(lines, { w = 512, h = 256, bg = '#FFD23A', fg = '#20110a', font = 'Oxanium, system-ui, sans-serif', size = 96, border = '' } = {}) {
  return canvasTex(w, h, (x, W, H) => {
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
    if (border) { x.strokeStyle = border; x.lineWidth = 14; x.strokeRect(10, 10, W - 20, H - 20); }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => { const s = l.size || size; x.font = `800 ${s}px ${font}`; x.fillText(l.t ?? l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * s * 1.05, W - 30); });
  });
}
// the X painted on grampa's stomach wall: where to drill
export function drillTex() {
  return canvasTex(256, 256, (x, W) => {
    const c = W / 2; x.clearRect(0, 0, W, W);
    x.strokeStyle = '#ffe24a'; x.lineWidth = 14; x.setLineDash([22, 14]); x.beginPath(); x.arc(c, c, 108, 0, 7); x.stroke(); x.setLineDash([]);
    x.lineWidth = 26; x.lineCap = 'round'; x.strokeStyle = '#ff3b2f'; x.beginPath(); x.moveTo(c - 60, c - 60); x.lineTo(c + 60, c + 60); x.moveTo(c + 60, c - 60); x.lineTo(c - 60, c + 60); x.stroke();
    x.fillStyle = '#ffe24a'; x.font = '800 30px Oxanium, sans-serif'; x.textAlign = 'center'; x.fillText('DRILL HERE', c, c + 96);
  });
}

// a weak spot on the wall of fat: red hot in the middle, a dark crust round it, so it stands out on the yellow
export function spotTex() {
  return canvasTex(128, 128, (x, W) => {
    const c = W / 2, g = x.createRadialGradient(c, c, 0, c, c, c); for (const [k, col] of [[0, '#fffbe0'], [0.22, '#ffe24a'], [0.42, '#ff5a1a'], [0.62, '#d01808'], [0.7, '#3a0a04'], [0.84, '#3a0a04e0'], [1, '#3a0a0400']]) g.addColorStop(k, col);
    x.fillStyle = g; x.fillRect(0, 0, W, W);
  });
}

// stomach acid: green, with paler foam in rings and rafts, tiled over the lake
export function acidTex() {
  const r = rnd(77);
  return canvasTex(512, 512, (x, W, H) => {
    x.fillStyle = '#7fb51e'; x.fillRect(0, 0, W, H);
    const all = (px, py, rr, f) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) if (px + ox + rr > 0 && px + ox - rr < W && py + oy + rr > 0 && py + oy - rr < H) f(px + ox, py + oy); };
    for (let i = 0; i < 26; i++) { const rr = 40 + r() * 90, dark = r() < 0.5; all(r() * W, r() * H, rr, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, rr); g.addColorStop(0, dark ? '#4c7c0c90' : '#b4e63c80'); g.addColorStop(1, dark ? '#4c7c0c00' : '#b4e63c00'); x.fillStyle = g; x.fillRect(a - rr, b - rr, rr * 2, rr * 2); }); }
    for (let i = 0; i < 26; i++) { let px = r() * W, py = r() * H; const k = 5 + r() * 12 | 0; for (let j = 0; j < k; j++) { const rr = 3 + r() * 11; all(px, py, rr, (a, b) => { x.beginPath(); x.arc(a, b, rr, 0, 7); x.fillStyle = '#c8ee5a40'; x.fill(); x.lineWidth = 1.4; x.strokeStyle = '#e4ff9a80'; x.stroke(); }); px += (r() - 0.5) * 36; py += (r() - 0.5) * 24; } }
  }, [4, 2.7]);
}
// a scorch mark: soft at the edge, so it reads as burnt skin and not as a hole
export const scorchTex = () => canvasTex(64, 64, (x, W) => { const c = W / 2, g = x.createRadialGradient(c, c, 0, c, c, c); for (const [k, col] of [[0, '#2a0c06ff'], [0.35, '#4a160cd0'], [0.7, '#7a281860'], [1, '#7a281800']]) g.addColorStop(k, col); x.fillStyle = g; x.fillRect(0, 0, W, W); });
// what is behind the heart valve: dark, with a red glow deep down
export const deepTex = () => canvasTex(256, 256, (x, W) => { const c = W / 2, g = x.createRadialGradient(c, c * 1.05, 0, c, c, c); for (const [k, col] of [[0, '#ff6a6a'], [0.2, '#d0283c'], [0.6, '#6a0a1a'], [1, '#2a0408']]) g.addColorStop(k, col); x.fillStyle = g; x.fillRect(0, 0, W, W); });
// the way out: the party seen through a nostril, out of focus
export const partyTex = () => canvasTex(256, 256, (x, W) => {
  const r = rnd(5), c = W / 2, g = x.createRadialGradient(c, c * 0.8, 10, c, c, c); g.addColorStop(0, '#fff8e4'); g.addColorStop(0.55, '#ffe2a8'); g.addColorStop(1, '#e8a860'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  for (let i = 0; i < 26; i++) { const px = 20 + r() * 216, py = 40 + r() * 180, rr = 8 + r() * 20, col = ['#ff8fb8', '#ffd23a', '#57d26b', '#3aa8ff', '#ffffff'][i % 5], q = x.createRadialGradient(px, py, rr * 0.6, px, py, rr); q.addColorStop(0, col + '88'); q.addColorStop(1, col + '00'); x.fillStyle = q; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
});

// ---------- a path through the body, and the wall around it ----------
// run: a smooth path through points, sampled every `seg` units with a frame at each sample (t forward, u up, r right).
// The frames are carried along the path without twisting (parallel transport), so "up" on the screen stays up.
// level: the frame's up is the world's up instead (for a run that never points straight up or down)
export function makeRun(pts, { seg = 0.5, up0 = [0, 1, 0], tension = 0.5, level = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new V(p[0], p[1], p[2])), false, 'catmullrom', tension);
  const len = curve.getLength(), N = Math.max(3, Math.ceil(len / seg) + 1), step = len / (N - 1);
  const Pp = [], T = [], U = [], R = [];
  for (let i = 0; i < N; i++) { const u = i / (N - 1); Pp.push(curve.getPointAt(u)); T.push(curve.getTangentAt(u).normalize()); }
  let up = new V(up0[0], up0[1], up0[2]); if (Math.abs(up.dot(T[0])) > 0.95) up.set(0, 0, -1);
  up.addScaledVector(T[0], -up.dot(T[0])).normalize();
  const q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    if (level) up.set(0, 1, 0).addScaledVector(T[i], -T[i].y).normalize();
    else if (i) { q.setFromUnitVectors(T[i - 1], T[i]); up = up.clone().applyQuaternion(q); up.addScaledVector(T[i], -up.dot(T[i])).normalize(); }
    U.push(up.clone()); R.push(new V().crossVectors(T[i], up).normalize());
  }
  return { curve, len, N, step, P: Pp, T, U, R };
}
export const frame = () => ({ p: new V(), t: new V(), u: new V(), r: new V() });
export function runAt(run, d, o) {
  const f = clamp(d / run.step, 0, run.N - 1.0001), i = Math.floor(f), k = f - i;
  o.p.lerpVectors(run.P[i], run.P[i + 1], k); o.t.lerpVectors(run.T[i], run.T[i + 1], k).normalize();
  o.u.lerpVectors(run.U[i], run.U[i + 1], k).normalize(); o.r.lerpVectors(run.R[i], run.R[i + 1], k).normalize();
  if (d > run.len) o.p.addScaledVector(o.t, d - run.len); else if (d < 0) o.p.addScaledVector(o.t, d);
  return o;
}
// a point on the run: d along it, x right, y up of its centre
export function runPoint(run, d, x, y, out = new V(), F = frame()) { runAt(run, d, F); return out.copy(F.p).addScaledVector(F.r, x).addScaledVector(F.u, y); }

// the wet wall's material. Its shader pushes the wall in along its normal: a wave down the tube (uAmp, uK, uW: a
// throat swallowing) and a squeeze all at once (uBeat: a heartbeat). U holds the uniforms; the scene sets them.
export const wallUniforms = () => ({ uT: { value: 0 }, uAmp: { value: 0 }, uK: { value: 0.35 }, uW: { value: 3 }, uBeat: { value: 0 } });
export function wallMat(U, { map, bump = 1.3, rough = 0.46, emissive = 0x000000, ei = 0.35, side = THREE.FrontSide, metal = 0.04 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: bump, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei, side });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float aAlong;\nuniform float uT;\nuniform float uAmp;\nuniform float uK;\nuniform float uW;\nuniform float uBeat;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normal * (uAmp * (0.5 + 0.5 * sin(aAlong * uK - uT * uW)) + uBeat);');
  };
  return m;
}
const _C = new THREE.Color();
// a point on the wall at ring i (clamped to the run) and angle a
function ringPos(run, rad, i, a, out) { i = Math.max(0, Math.min(run.N - 1, i)); const d = i * run.step, P = run.P[i], R = run.R[i], U = run.U[i], r = rad(d, a), ca = Math.cos(a), sa = Math.sin(a); return out.set(P.x + r * (ca * R.x + sa * U.x), P.y + r * (ca * R.y + sa * U.y), P.z + r * (ca * R.z + sa * U.z)); }
// vertices that sit on the same spot (a sphere's seam and poles) share one normal
export function smoothSeams(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e3)},${Math.round(p.getY(i) * 1e3)},${Math.round(p.getZ(i) * 1e3)}`; let a = map.get(k); if (!a) map.set(k, a = []); a.push(i); }
  for (const a of map.values()) if (a.length > 1) { let x = 0, y = 0, z = 0; for (const i of a) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const l = Math.hypot(x, y, z) || 1; for (const i of a) n.setXYZ(i, x / l, y / l, z / l); }
  n.needsUpdate = true; return geo;
}
// the wall around a run. rad(d, a): radius at distance d and angle a (0 is right, PI/2 up); col(d, a, color): its colour.
// Built in chunks along the run, so the parts behind the camera are not drawn
export function tubeMesh(run, rad, col, mat, { M = 30, d0 = 0, d1 = run.len, chunk = 36, uv = [2, 0.18] } = {}) {
  const g = new THREE.Group(), i0 = Math.max(0, Math.floor(d0 / run.step)), i1 = Math.min(run.N - 1, Math.ceil(d1 / run.step));
  for (let s = i0; s < i1; s += chunk) {
    const e = Math.min(i1, s + chunk), rings = e - s + 1, nv = rings * (M + 1);
    const pos = new Float32Array(nv * 3), uvs = new Float32Array(nv * 2), cl = new Float32Array(nv * 3), al = new Float32Array(nv); let v = 0;
    for (let i = s; i <= e; i++) {
      const d = i * run.step, Pp = run.P[i], R = run.R[i], U = run.U[i];
      for (let j = 0; j <= M; j++) {
        const a = j / M * PI * 2, r = rad(d, a), ca = Math.cos(a), sa = Math.sin(a);
        pos[v * 3] = Pp.x + r * (ca * R.x + sa * U.x); pos[v * 3 + 1] = Pp.y + r * (ca * R.y + sa * U.y); pos[v * 3 + 2] = Pp.z + r * (ca * R.z + sa * U.z);
        uvs[v * 2] = j / M * uv[0]; uvs[v * 2 + 1] = d * uv[1]; col(d, a, _C); cl[v * 3] = _C.r; cl[v * 3 + 1] = _C.g; cl[v * 3 + 2] = _C.b; al[v] = d; v++;
      }
    }
    const idx = [];
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); geo.setAttribute('aAlong', new THREE.BufferAttribute(al, 1));
    // normals from the shape itself (the rings either side, the angles either side), so they agree across the seam and
    // from one chunk to the next: the wall's wobble pushes along them, and two different normals would open a crack
    const nr = new Float32Array(nv * 3), pa = new V(), pb = new V(), pc = new V(), pd = new V(), nn = new V(), da = 0.02; v = 0;
    for (let i = s; i <= e; i++) for (let j = 0; j <= M; j++) {
      const a = j / M * PI * 2; ringPos(run, rad, i + 1, a, pa); ringPos(run, rad, i - 1, a, pb); ringPos(run, rad, i, a + da, pc); ringPos(run, rad, i, a - da, pd);
      nn.crossVectors(pa.sub(pb), pc.sub(pd)).normalize(); ringPos(run, rad, i, a, pb); if (nn.dot(pa.copy(run.P[i]).sub(pb)) < 0) nn.negate();
      nr[v * 3] = nn.x; nr[v * 3 + 1] = nn.y; nr[v * 3 + 2] = nn.z; v++;
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
    // faces must look inward (we are inside): if the first triangle faces out, turn every triangle round
    { const p0 = new V().fromBufferAttribute(geo.attributes.position, idx[0]), p1 = new V().fromBufferAttribute(geo.attributes.position, idx[1]), p2 = new V().fromBufferAttribute(geo.attributes.position, idx[2]); const fn = p1.sub(p0).cross(p2.sub(p0)); if (fn.dot(new V().fromBufferAttribute(geo.attributes.normal, idx[0])) < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } }
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = false; g.add(m);
  }
  return g;
}
// a room in the body (the stomach, the heart): an egg seen from inside. bump(nx, ny, nz) pushes the wall in or out
export function chamber(rx, ry, rz, mat, { w = 64, h = 40, bump = () => 0, col = (x, y, z, c) => c.set(0xffffff) } = {}) {
  const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position, n = p.count, cl = new Float32Array(n * 3), al = new Float32Array(n), q = new V();
  for (let i = 0; i < n; i++) { q.fromBufferAttribute(p, i); const k = 1 + bump(q.x, q.y, q.z); p.setXYZ(i, q.x * rx * k, q.y * ry * k, q.z * rz * k); col(q.x, q.y, q.z, _C); cl[i * 3] = _C.r; cl[i * 3 + 1] = _C.g; cl[i * 3 + 2] = _C.b; al[i] = q.y * ry; }
  const idx = g.index.array; for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  g.index.needsUpdate = true; g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('aAlong', new THREE.BufferAttribute(al, 1)); g.computeVertexNormals(); smoothSeams(g);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
  return new THREE.Mesh(g, mat);
}

// ---------- the pill: a vitamin-sized sightseeing sub. Forward is -z, up is +y. The crew sits on a deck in the bubble ----------
export const PILL = { r: 0.5, half: 1.2, deck: 0.32, hit: 0.72 };
export function makePill() {
  const root = new THREE.Group(), RED = 0xe8343f, WHITE = 0xf3efe6, STEEL = 0x8c96a2;
  const body = Gp(
    P(G_.half(0.5, 26, 12), RED, [0, 0, -0.7], { r: [-PI / 2, 0, 0] }), P(G_.cyl(0.5, 0.5, 0.7, 26, true), RED, [0, 0, -0.35], { r: [PI / 2, 0, 0] }),
    P(G_.half(0.5, 26, 12), WHITE, [0, 0, 0.7], { r: [PI / 2, 0, 0] }), P(G_.cyl(0.5, 0.5, 0.7, 26, true), WHITE, [0, 0, 0.35], { r: [PI / 2, 0, 0] }),
    P(G_.tor(0.5, 0.035, 30), STEEL, [0, 0, 0]),
    P(G_.cyl(0.47, 0.47, 0.05, 26), 0x39424c, [0, PILL.deck, -0.05], { s: [1, 1, 1.28] }), P(G_.tor(0.47, 0.04, 30), STEEL, [0, PILL.deck + 0.02, -0.05], { r: [PI / 2, 0, 0], s: [1, 1.28, 1] }),
    // fins, gun pods, a little antenna, port holes
    P(G_.box(0.05, 0.42, 0.42), RED, [0, 0.42, 0.95], { r: [0.35, 0, 0] }), P(G_.box(0.9, 0.05, 0.36), RED, [0, -0.1, 1.0], { r: [0, 0, 0] }),
    ...[-1, 1].flatMap(s => [P(G_.cyl(0.11, 0.13, 0.62, 12), 0x2b3138, [s * 0.5, -0.06, -0.55], { r: [PI / 2, 0, 0] }), P(G_.cyl(0.05, 0.05, 0.3, 8), 0x15181c, [s * 0.5, -0.06, -0.92], { r: [PI / 2, 0, 0] }), P(G_.tor(0.09, 0.025, 12), WHITE, [s * 0.5, -0.06, -0.3])]),
    ...[-0.32, 0, 0.32].map(z => P(G_.tor(0.07, 0.02, 12), STEEL, [0.47, -0.15, z + 0.35], { r: [0, PI / 2, 0] })),
    ...[-0.32, 0, 0.32].map(z => P(G_.tor(0.07, 0.02, 12), STEEL, [-0.47, -0.15, z + 0.35], { r: [0, PI / 2, 0] })),
    P(G_.cyl(0.012, 0.012, 0.5, 5), 0x222222, [0.22, 0.78, 0.55]),
  );
  bake(body, [], { shadows: false }); root.add(body);
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const lamps = Gp(new THREE.Mesh(G_.sph(0.075, 10, 8), glow), new THREE.Mesh(G_.sph(0.075, 10, 8), glow)); lamps.children[0].position.set(-0.22, 0.12, -1.13); lamps.children[1].position.set(0.22, 0.12, -1.13); root.add(lamps);
  const tip = new THREE.Mesh(G_.sph(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a2a })); tip.position.set(0.22, 1.04, 0.55); root.add(tip);
  // the propeller and the drill spin on their own
  const prop = Gp(P(G_.cone(0.09, 0.2, 10), STEEL, [0, 0, 0.1], { r: [PI / 2, 0, 0] }), ...[0, 1, 2].map(k => P(G_.box(0.07, 0.36, 0.02), 0xffd23a, [Math.cos(k * 2.09) * 0.17, Math.sin(k * 2.09) * 0.17, 0], { r: [0, 0.5, k * 2.09 - PI / 2] })));
  prop.position.set(0, 0, 1.2); bake(prop, [], { shadows: false }); root.add(prop);
  const drill = Gp(P(G_.cone(0.3, 0.75, 16), 0xc9ced6, [0, 0, -0.32], { r: [-PI / 2, 0, 0] }), ...[0, 1, 2].map(k => P(G_.box(0.05, 0.5, 0.04), 0x7a828c, [Math.cos(k * 2.09) * 0.13, Math.sin(k * 2.09) * 0.13, -0.3], { r: [-PI / 2 + 0.2, 0, k * 2.09] })));
  drill.position.set(0, 0, -1.05); bake(drill, [], { shadows: false }); drill.visible = false; root.add(drill);
  // the bubble: glass over the deck
  const glass = new THREE.MeshStandardMaterial({ color: 0xcff2ff, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.4, depthWrite: false });
  const dome = new THREE.Mesh(G_.half(0.5, 28, 12), glass); dome.position.set(0, PILL.deck, -0.05); dome.scale.set(0.98, 1.0, 1.28); dome.renderOrder = 2; root.add(dome);
  // the guns' muzzles, for the lasers
  const muzzles = [new V(-0.5, -0.06, -1.08), new V(0.5, -0.06, -1.08)];
  // seven seats: four in front, three behind
  const seats = [[-0.3, -0.33], [-0.1, -0.38], [0.1, -0.38], [0.3, -0.33], [-0.2, 0.12], [0, 0.16], [0.2, 0.12]].map(([x, z]) => new V(x, PILL.deck + 0.025, z));
  return { root, body, prop, drill, dome, lamps, tip, muzzles, seats, glass };
}

// ---------- grampa, in his recliner. Faces +z. Movers: head (with jaw), both arms, the whole body (to stand and dance) ----------
export function makeGrampa() {
  const SKIN = 0xf0c09c, CARD = 0xc79a3c, SHIRT = 0xf4f1e8, PANT = 0x5d6a7e, HAIR = 0xf4f4f0, SLIP = 0x6b4a32;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // the chair (stays put)
  const chair = Gp(
    P(G_.box(2.5, 0.55, 1.6), 0x7a4a2b, [0, 0.62, 0]), P(G_.box(2.5, 0.3, 1.7), 0x5a3420, [0, 0.2, 0]),
    P(G_.box(2.6, 2.3, 0.5), 0x7a4a2b, [0, 1.75, -0.85], { r: [-0.18, 0, 0] }), P(G_.cap(0.28, 2.0), 0x86532f, [0, 2.92, -1.02], { r: [0, 0, PI / 2] }),
    P(G_.box(0.45, 0.8, 1.8), 0x86532f, [-1.42, 1.05, 0.05]), P(G_.box(0.45, 0.8, 1.8), 0x86532f, [1.42, 1.05, 0.05]),
    P(G_.cap(0.24, 1.35), 0x8f5a34, [-1.42, 1.48, 0.05], { r: [PI / 2, 0, 0] }), P(G_.cap(0.24, 1.35), 0x8f5a34, [1.42, 1.48, 0.05], { r: [PI / 2, 0, 0] }),
    P(G_.box(1.9, 0.26, 1.2), 0x7a4a2b, [0, 0.72, 1.45]), P(G_.box(0.1, 0.5, 0.1), 0x3a2416, [0, 0.4, 1.4]),
    P(G_.cyl(0.55, 0.55, 0.02, 16), 0xf4efe2, [0, 2.75, -0.62], { r: [1.4, 0, 0] }),
  );
  bake(chair, [], { shadows: false }); root.add(chair);
  // the body: belly, cardigan, legs out on the footrest, slippers
  body.add(
    P(G_.sph(0.78, 22, 16), CARD, [0, 1.45, 0.05], { s: [1.15, 1.0, 0.95] }), P(G_.cap(0.62, 0.5), CARD, [0, 1.95, -0.15], { s: [1.25, 1, 0.9] }),
    P(G_.box(0.34, 1.1, 0.1), SHIRT, [0, 1.75, 0.68], { r: [0.12, 0, 0] }), ...[0, 1, 2, 3].map(k => P(G_.sph(0.045, 8, 6), 0x6b4a20, [0.2, 2.05 - k * 0.26, 0.73 - k * 0.04])),
    ...[-1, 1].flatMap(s => [P(G_.cap(0.24, 0.95), PANT, [s * 0.36, 1.0, 0.72], { r: [PI / 2, 0, 0] }), P(G_.cap(0.2, 0.8), PANT, [s * 0.36, 0.95, 1.62], { r: [PI / 2, 0, 0] }),
      P(G_.cap(0.2, 0.3), SLIP, [s * 0.36, 1.12, 2.12], { r: [0.2, 0, 0], s: [1.1, 1, 1] }), P(G_.sph(0.2, 10, 8), 0xe8dcc8, [s * 0.36, 1.25, 2.1], { s: [1.2, 0.45, 1] })]),
    P(G_.cyl(0.3, 0.38, 0.35, 16), SKIN, [0, 2.45, -0.1]),
  );
  // the head (a mover), with a jaw (a mover of its own) and eyes that can go X when he dies
  const head = new THREE.Group(); head.position.set(0, 2.55, -0.05); body.add(head);
  head.add(
    P(G_.sph(0.62, 24, 18), SKIN, [0, 0.55, 0], { s: [1, 1.05, 0.98] }), P(G_.tor(0.5, 0.15, 20, PI * 1.25), HAIR, [0, 0.45, -0.05], { r: [PI / 2 + 0.25, 0, PI * 0.875 + PI / 2] }),
    ...[-1, 1].flatMap(s => [P(G_.sph(0.17, 12, 10), SKIN, [s * 0.62, 0.5, 0.0], { s: [0.6, 1.25, 1] }), P(G_.sph(0.1, 8, 6), HAIR, [s * 0.6, 0.72, -0.12], { s: [1.3, 1, 1.2] }),
      P(G_.sph(0.14, 14, 10), 0xffffff, [s * 0.22, 0.66, 0.5]), P(G_.box(0.28, 0.08, 0.12), HAIR, [s * 0.23, 0.86, 0.52], { r: [0, 0, -s * 0.18] }),
      P(G_.tor(0.17, 0.028, 18), 0x2a2a2a, [s * 0.22, 0.66, 0.6]), P(G_.box(0.2, 0.025, 0.025), 0x2a2a2a, [s * 0.53, 0.68, 0.42], { r: [0, s * 0.9, 0] })]),
    P(G_.box(0.12, 0.025, 0.025), 0x2a2a2a, [0, 0.68, 0.62]),
    P(G_.sph(0.2, 14, 12), 0xe8907a, [0, 0.46, 0.64], { s: [0.9, 1, 1.05] }), ...[-1, 1].map(s => P(G_.sph(0.05, 8, 6), 0x7a3428, [s * 0.07, 0.36, 0.74])),
    P(G_.cap(0.08, 0.36), HAIR, [0, 0.27, 0.6], { r: [0, 0, PI / 2], s: [1, 1, 0.9] }),
  );
  const pupils = Gp(...[-1, 1].map(s => P(G_.sph(0.06, 10, 8), 0x111111, [s * 0.22, 0.66, 0.63])));
  const xeyes = Gp(...[-1, 1].flatMap(s => [P(G_.box(0.2, 0.04, 0.02), 0x111111, [s * 0.22, 0.66, 0.65], { r: [0, 0, 0.8] }), P(G_.box(0.2, 0.04, 0.02), 0x111111, [s * 0.22, 0.66, 0.65], { r: [0, 0, -0.8] })]));
  const jaw = Gp(P(G_.sph(0.42, 20, 10, 0), SKIN, [0, -0.02, 0.18], { s: [1, 0.5, 0.95] }), P(G_.sph(0.2, 18, 12), 0x4a0c18, [0, 0.1, 0.44], { s: [1.1, 0.5, 0.7] }), P(G_.cap(0.035, 0.24), 0xfafaf0, [0, 0.03, 0.57], { r: [0, 0, PI / 2] }));
  jaw.position.set(0, 0.25, 0.08); head.add(pupils, xeyes, jaw); xeyes.visible = false;
  // the arms: shoulders are pivots; at rest the hands sit on the chair arms
  const arm = s => { const a = new THREE.Group(); a.position.set(s * 0.95, 2.05, -0.1); a.add(P(G_.cap(0.2, 0.6), CARD, [0, -0.42, 0.1], { r: [0.25, 0, s * 0.15] }), P(G_.cap(0.17, 0.5), CARD, [s * 0.05, -0.78, 0.58], { r: [PI / 2 - 0.2, 0, 0] }), P(G_.sph(0.17, 12, 10), SKIN, [s * 0.06, -0.8, 0.98], { s: [1, 0.85, 1.15] })); body.add(a); return a; };
  const armL = arm(-1), armR = arm(1);
  for (const m of [jaw, pupils, xeyes]) bake(m, [], { shadows: false });
  bake(head, [jaw, pupils, xeyes], { shadows: false }); bake(body, [head, armL, armR], { shadows: false });
  // the hand that holds the glass
  const hand = new THREE.Group(); hand.position.set(0.06, -0.8, 1.0); armR.add(hand);
  return { root, body, head, jaw, armL, armR, pupils, xeyes, hand, chair };
}

// a glass of prune juice
export function makeGlass() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(G_.cyl(0.24, 0.2, 0.62, 18, true), new THREE.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide })));
  g.children[0].position.y = 0.31;
  const juice = Gp(P(G_.cyl(0.22, 0.19, 0.46, 18), 0x4a1838, [0, 0.24, 0]), P(G_.cyl(0.2, 0.2, 0.03, 18), 0x6a2450, [0, 0.48, 0]), P(G_.cyl(0.015, 0.015, 0.7, 5), 0xff4a8a, [0.1, 0.62, 0], { r: [0, 0, -0.35] }));
  bake(juice, [], { shadows: false }); g.add(juice); return g;
}
// the birthday cake: pink icing, candles, a 9 and a 0
export function makeCake() {
  const g = Gp(P(G_.cyl(0.72, 0.75, 0.5, 26), 0xf4e6c8, [0, 0.25, 0]), P(G_.cyl(0.74, 0.74, 0.12, 26), 0xff8fb8, [0, 0.54, 0]), P(G_.tor(0.72, 0.07, 26), 0xffffff, [0, 0.56, 0], { r: [PI / 2, 0, 0] }),
    P(G_.cyl(0.9, 0.9, 0.04, 26), 0xe8e8ec, [0, 0.02, 0]), ...[...Array(9)].map((_, k) => P(G_.cyl(0.025, 0.025, 0.22, 6), k % 2 ? 0x57d26b : 0x3aa8ff, [Math.cos(k * 0.7) * 0.5, 0.72, Math.sin(k * 0.7) * 0.5])),
    P(G_.tor(0.1, 0.035, 12), 0xffd23a, [-0.14, 0.98, 0]), P(G_.box(0.04, 0.22, 0.04), 0xffd23a, [-0.06, 0.84, 0], { r: [0, 0, 0.2] }), P(G_.tor(0.1, 0.035, 12, PI * 2), 0xffd23a, [0.14, 0.9, 0], { s: [0.8, 1.35, 1] }));
  bake(g, [], { shadows: false });
  const flames = new THREE.InstancedMesh(G_.sph(0.04, 8, 6).scale(1, 1.8, 1), new THREE.MeshBasicMaterial({ color: 0xffc040 }), 9);
  for (let k = 0; k < 9; k++) flames.setMatrixAt(k, new THREE.Matrix4().makeTranslation(Math.cos(k * 0.7) * 0.5, 0.87, Math.sin(k * 0.7) * 0.5)); g.add(flames);
  return g;
}
// the vet's shrink ray: a toy ray gun with a dish
export function makeRay() {
  const g = Gp(P(G_.cyl(0.08, 0.1, 0.5, 12), 0x5ac8ff, [0, 0, 0.2], { r: [PI / 2, 0, 0] }), P(G_.tor(0.12, 0.03, 12), 0xffd23a, [0, 0, 0.45]), P(G_.cone(0.16, 0.14, 14), 0xc9ced6, [0, 0, 0.55], { r: [-PI / 2, 0, 0] }), P(G_.box(0.06, 0.2, 0.08), 0x333333, [0, -0.14, 0.05]));
  bake(g, [], { shadows: false }); return g;
}

// ---------- the things in there ----------
// food falling down the throat with you. Each is about a pill's size, which makes the pill look small
export const FOODS = {
  cake: { name: 'CAKE', hp: 2, r: 0.62 }, prune: { name: 'PRUNE', hp: 2, r: 0.6 }, candy: { name: 'BUTTERSCOTCH', hp: 1, r: 0.45 },
  peanut: { name: 'PEANUT', hp: 1, r: 0.5 }, vitamin: { name: 'VITAMIN', hp: 1, r: 0.48 }, teeth: { name: 'HIS TEETH', hp: 3, r: 0.62 },
};
export function foodGeo(k) {
  if (k === 'cake') return geoOf(Gp(P(G_.box(0.9, 0.42, 0.55), 0xf4e2b8, [0, 0, 0]), P(G_.box(0.92, 0.1, 0.57), 0xff8fb8, [0, 0.26, 0]), P(G_.box(0.92, 0.06, 0.57), 0xc06a3a, [0, -0.02, 0]), P(G_.sph(0.09, 10, 8), 0xd8102a, [0.2, 0.38, 0])));
  if (k === 'prune') return geoOf(Gp(P(G_.sph(0.48, 16, 12), 0x3d1a3c, [0, 0, 0], { s: [1, 0.72, 0.85] }), ...[0, 1, 2].map(i => P(G_.tor(0.36, 0.05, 16), 0x2a0f28, [0, 0, 0], { r: [PI / 2 + i * 0.5, i, 0], s: [1.1, 1, 0.8] }))));
  if (k === 'candy') return geoOf(Gp(P(G_.sph(0.3, 16, 12), 0xe8a92a, [0, 0, 0], { s: [1.2, 0.9, 1] }), P(G_.cone(0.18, 0.3, 8), 0xf5d27a, [0.48, 0, 0], { r: [0, 0, PI / 2] }), P(G_.cone(0.18, 0.3, 8), 0xf5d27a, [-0.48, 0, 0], { r: [0, 0, -PI / 2] })));
  if (k === 'peanut') return geoOf(Gp(P(G_.sph(0.27, 14, 10), 0xd8b07a, [-0.2, 0, 0]), P(G_.sph(0.25, 14, 10), 0xd8b07a, [0.2, 0.02, 0]), P(G_.cyl(0.2, 0.2, 0.2, 12), 0xc9a06a, [0, 0, 0], { r: [0, 0, PI / 2] })));
  if (k === 'vitamin') return geoOf(Gp(P(G_.cap(0.2, 0.4), 0xffb020, [0, 0, 0], { r: [0, 0, PI / 2] }), P(G_.cyl(0.205, 0.205, 0.3, 14), 0xff6a2b, [0.14, 0, 0], { r: [0, 0, PI / 2] })));
  return geoOf(Gp(P(G_.tor(0.34, 0.12, 16, PI), 0xe87a8a, [0, 0, 0], { r: [PI / 2, 0, 0] }), ...[...Array(8)].map((_, i) => { const a = (i + 0.5) / 8 * PI; return P(G_.box(0.1, 0.16, 0.08), 0xfafaf0, [Math.cos(a) * 0.34, 0.12, Math.sin(a) * 0.34], { r: [0, -a, 0] }); })));
}
// the stuff grampa swallowed over the years, bobbing in the stomach
export const JUNK = [
  { k: 'aid', name: 'HIS HEARING AID' }, { k: 'ticket', name: 'A 1987 LOTTERY TICKET' }, { k: 'harmonica', name: 'A HARMONICA' }, { k: 'chip', name: 'A BINGO CHIP' },
  { k: 'watch', name: 'A POCKET WATCH' }, { k: 'brick', name: 'A TOY BRICK' }, { k: 'teeth', name: 'HIS OTHER TEETH' }, { k: 'keys', name: "GRANDMA'S CAR KEYS" },
];
export function junkGeo(k) {
  if (k === 'aid') return geoOf(Gp(P(G_.tor(0.22, 0.09, 12, PI * 1.3), 0xe8c8a8, [0, 0, 0]), P(G_.sph(0.12, 10, 8), 0xd8b898, [0.2, -0.12, 0])));
  if (k === 'ticket') return geoOf(Gp(P(G_.box(0.8, 0.02, 0.42), 0xfaf4e0, [0, 0, 0]), P(G_.box(0.6, 0.025, 0.08), 0xd8303a, [0, 0, -0.1]), P(G_.box(0.4, 0.025, 0.05), 0x3a6ad8, [-0.1, 0, 0.08])));
  if (k === 'harmonica') return geoOf(Gp(P(G_.box(0.8, 0.16, 0.24), 0xc9ced6, [0, 0, 0]), P(G_.box(0.82, 0.06, 0.2), 0x7a4a2b, [0, 0, 0]), ...[...Array(6)].map((_, i) => P(G_.box(0.06, 0.05, 0.05), 0x222222, [-0.3 + i * 0.12, 0, 0.12]))));
  if (k === 'chip') return geoOf(Gp(P(G_.cyl(0.3, 0.3, 0.06, 18), 0xd83a3a, [0, 0, 0]), P(G_.cyl(0.2, 0.2, 0.065, 18), 0xffffff, [0, 0, 0])));
  if (k === 'watch') return geoOf(Gp(P(G_.cyl(0.3, 0.3, 0.08, 18), 0xd8b040, [0, 0, 0]), P(G_.cyl(0.24, 0.24, 0.085, 18), 0xfaf8f0, [0, 0, 0]), P(G_.tor(0.08, 0.025, 10), 0xd8b040, [0, 0, -0.36], { r: [PI / 2, 0, 0] })));
  if (k === 'brick') return geoOf(Gp(P(G_.box(0.6, 0.24, 0.3), 0xd8303a, [0, 0, 0]), ...[...Array(4)].map((_, i) => P(G_.cyl(0.07, 0.07, 0.08, 10), 0xd8303a, [-0.22 + i * 0.15, 0.16, 0]))));
  if (k === 'keys') return geoOf(Gp(P(G_.tor(0.12, 0.025, 12), 0xc9ced6, [0, 0, 0], { r: [PI / 2, 0, 0] }), P(G_.box(0.08, 0.03, 0.36), 0xd4b24a, [0.1, 0, 0.2], { r: [0, 0.4, 0] }), P(G_.box(0.16, 0.08, 0.2), 0x111111, [-0.08, 0, -0.18])));
  return foodGeo('teeth');
}
// a red blood cell: a dimpled disc
export function rbcGeo() {
  const pts = [[0.001, 0.07], [0.18, 0.09], [0.36, 0.17], [0.46, 0.13], [0.5, 0], [0.46, -0.13], [0.36, -0.17], [0.18, -0.09], [0.001, -0.07]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 20); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.computeVertexNormals(); return g;
}
// a germ: a green ball with spikes and a bad attitude
export function germGeo() {
  const g = Gp(P(new THREE.IcosahedronGeometry(0.32, 1), 0x7ccf3a, [0, 0, 0]));
  const ico = new THREE.IcosahedronGeometry(1, 0), p = ico.attributes.position, seen = new Set();
  for (let i = 0; i < p.count; i++) { const v = new V().fromBufferAttribute(p, i), key = v.toArray().map(x => x.toFixed(2)).join(); if (seen.has(key)) continue; seen.add(key); const m = P(G_.cone(0.07, 0.26, 6), 0x5aa82a, v.clone().multiplyScalar(0.4).toArray()); m.quaternion.setFromUnitVectors(new V(0, 1, 0), v); g.add(m, P(G_.sph(0.06, 8, 6), 0xd8ff6a, v.clone().multiplyScalar(0.55).toArray())); }
  for (const s of [-1, 1]) g.add(P(G_.sph(0.1, 10, 8), 0xffffff, [s * 0.12, 0.08, 0.26]), P(G_.sph(0.05, 8, 6), 0x111111, [s * 0.11, 0.06, 0.34]), P(G_.box(0.16, 0.04, 0.04), 0x1a3a0a, [s * 0.12, 0.2, 0.3], { r: [0, 0, s * 0.5] }));
  return geoOf(g);
}
// a white blood cell: a lumpy white blob with googly eyes and a patrol cap. The immune system, doing its job
export function wbcGeo() {
  const blob = new THREE.IcosahedronGeometry(0.78, 3), p = blob.attributes.position, q = new V();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 1 + 0.09 * wob(q.x * 2.2, q.y * 2.2, q.z * 2.2) + 0.05 * Math.sin(q.x * 9) * Math.sin(q.z * 8); p.setXYZ(i, q.x * k, q.y * k * 0.92, q.z * k); }
  blob.computeVertexNormals();
  return geoOf(Gp(P(blob, 0xeeeaf6, [0, 0, 0]), ...[-1, 1].flatMap(s => [P(G_.sph(0.2, 12, 10), 0xffffff, [s * 0.24, 0.24, 0.62]), P(G_.sph(0.09, 10, 8), 0x111111, [s * 0.22, 0.22, 0.8])]),
    P(G_.cyl(0.34, 0.36, 0.16, 16), 0x1c2a5a, [0, 0.74, 0.08]), P(G_.cyl(0.36, 0.36, 0.04, 16), 0x10183a, [0, 0.66, 0.2], { s: [1, 1, 1.25] }), P(G_.sph(0.07, 8, 6), 0xffd23a, [0, 0.76, 0.42]),
    P(G_.tor(0.12, 0.03, 10, PI), 0x6a2a3a, [0, 0.0, 0.72], { r: [0, 0, PI] })));
}
// a fat glob, a bacon strip, a weak spot, a nose hair, a booger
export const globGeo = () => geoOf(Gp(P(new THREE.IcosahedronGeometry(0.3, 1), 0xf0d060, [0, 0, 0], { s: [1, 0.8, 1.1] })));
export const hairGeo = () => { const g = new THREE.CylinderGeometry(0.035, 0.11, 1, 7, 6); g.translate(0, 0.5, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 3) * 0.08 * y); } g.computeVertexNormals(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; };
export const boogerGeo = () => { const g = new THREE.IcosahedronGeometry(0.42, 2), p = g.attributes.position, q = new V(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 1 + 0.22 * wob(q.x * 3, q.y * 3, q.z * 3); p.setXYZ(i, q.x * k, q.y * k * 0.85, q.z * k); } g.computeVertexNormals(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; };
// the peanut stuck in his heart valve: big, because you are small
export const bigPeanutGeo = () => geoOf(Gp(P(G_.sph(0.95, 18, 14), 0xd8b07a, [-0.75, 0, 0]), P(G_.sph(0.88, 18, 14), 0xd8b07a, [0.72, 0.05, 0]), P(G_.cyl(0.72, 0.72, 0.7, 16), 0xc9a06a, [0, 0, 0], { r: [0, 0, PI / 2] }), ...[...Array(10)].map((_, i) => P(G_.sph(0.08, 6, 5), 0xb08a58, [-1.4 + i * 0.3, Math.sin(i * 2) * 0.5, 0.75 + Math.cos(i) * 0.1]))));
export const bubbleGeo = () => new THREE.SphereGeometry(1, 16, 12);
