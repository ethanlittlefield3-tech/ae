// ---------- Set dressing the games share: night skies, stars, glows, light pools ----------
// Each helper is one draw call however many things it holds, and draws without lights (the colours are the light).
// Pass the game's keep(): whatever reaches the GPU goes through it, so the game's dispose() frees it.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _c = new THREE.Color();

// a soft round spot: full in the middle, nothing at the rim (the falloff is how a glow fades)
export function glowTex(keep, { size = 64, falloff = 2 } = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'), img = g.createImageData(size, size), h = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h, i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = d >= 1 ? 0 : Math.round(255 * Math.pow(1 - d, falloff));
  }
  g.putImageData(img, 0, 0);
  return keep(new THREE.CanvasTexture(cv));
}

// a sky: a sphere painted from the bottom (-1) to the top (1) by colour stops [[y, hex], ...], with an optional patch of
// light over the horizon (a town, a sunset) toward dir [x, z]. Never fogged; follow the camera with sky.position if it travels.
export function skyDome(keep, stops, { r = 50, glow = null } = {}) {
  const geo = new THREE.SphereGeometry(r, 32, 16), p = geo.attributes.position, col = new Float32Array(p.count * 3), st = stops.map(([y, h]) => [y, new THREE.Color(h)]);
  const gc = glow && new THREE.Color(glow.color), gl = glow && Math.hypot(glow.dir[0], glow.dir[1]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    let k = 0; while (k < st.length - 2 && y > st[k + 1][0]) k++;
    const [y0, a] = st[k], [y1, b] = st[k + 1]; _c.copy(a).lerp(b, clamp((y - y0) / (y1 - y0), 0, 1));
    if (glow) { const side = (x * glow.dir[0] + z * glow.dir[1]) / gl / Math.max(1e-4, Math.hypot(x, z)); _c.lerp(gc, clamp(Math.pow(Math.max(0, side), glow.spread || 3) * Math.exp(-Math.max(0, y) * (glow.height || 6)) * (glow.amount || 0.8), 0, 1)); }
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(keep(geo), keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  m.renderOrder = -2; m.frustumCulled = false; return m;
}

// stars over the upper sky: a few bright, most faint; size in screen pixels (they don't grow when the camera nears)
export function starField(keep, n, { r = 46, minY = 0.06, size = 2.2, seed = 7, color = 0xdfe8ff } = {}) {
  let s = seed >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const y = minY + (1 - minY) * Math.pow(rnd(), 1.6), a = rnd() * Math.PI * 2, rr = Math.sqrt(1 - y * y), b = 0.18 + 0.82 * Math.pow(rnd(), 4);
    pos[i * 3] = Math.cos(a) * rr * r; pos[i * 3 + 1] = y * r; pos[i * 3 + 2] = Math.sin(a) * rr * r;
    col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(keep(geo), keep(new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending })));
  m.renderOrder = -1; m.frustumCulled = false; return m;
}

// soft halos round lights, as flat cards turned to face one spot (where the camera mostly stands):
// list [[x, y, z, radius, hex, brightness], ...]. Quads, not points, so a big one is never clipped or cut at the frame's edge.
export function halos(keep, list, { at = [0, 2, 10], tex, fog = false } = {}) {
  const pos = new Float32Array(list.length * 12), uv = new Float32Array(list.length * 8), col = new Float32Array(list.length * 12), idx = [];
  const f = new THREE.Vector3(), up = new THREE.Vector3(), rt = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, y, z, r, hex, k = 1], i) => {
    f.set(at[0] - x, at[1] - y, at[2] - z).normalize(); rt.crossVectors(Y, f).normalize(); if (rt.lengthSq() < 1e-6) rt.set(1, 0, 0); up.crossVectors(f, rt);
    _c.set(hex).multiplyScalar(k);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => {
      const o = i * 12 + j * 3; pos[o] = x + (rt.x * a + up.x * b) * r; pos[o + 1] = y + (rt.y * a + up.y * b) * r; pos[o + 2] = z + (rt.z * a + up.z * b) * r;
      uv[i * 8 + j * 2] = (a + 1) / 2; uv[i * 8 + j * 2 + 1] = (b + 1) / 2; col[o] = _c.r; col[o + 1] = _c.g; col[o + 2] = _c.b;
    });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const m = additive(keep, pos, uv, col, idx, tex, fog), base = col.slice();
  // twinkle(t): each halo breathes on its own beat; amount is how far it dims at the bottom of a breath
  m.userData.twinkle = (t, amount = 0.35, speed = 2.2) => {
    const c = m.geometry.attributes.color;
    for (let i = 0; i < list.length; i++) { const f = 1 - amount + amount * (0.5 + 0.5 * Math.sin(t * speed + i * 2.39)); for (let j = 0; j < 12; j++) c.array[i * 12 + j] = base[i * 12 + j] * f; }
    c.needsUpdate = true;
  };
  return m;
}

// light on the ground: flat ovals lying at height y, list [[x, z, rx, rz, hex, brightness, y?, turn?], ...] (a lamp's pool,
// headlights on the road; turn swings the oval about the up axis, in radians)
export function pools(keep, list, { y = 0.02, tex, fog = false } = {}) {
  const pos = new Float32Array(list.length * 12), uv = new Float32Array(list.length * 8), col = new Float32Array(list.length * 12), idx = [];
  list.forEach(([x, z, rx, rz, hex, k = 1, py = y, turn = 0], i) => {
    _c.set(hex).multiplyScalar(k); const cs = Math.cos(turn), sn = Math.sin(turn);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => {
      const o = i * 12 + j * 3, lx = a * rx, lz = -b * rz; pos[o] = x + lx * cs + lz * sn; pos[o + 1] = py; pos[o + 2] = z - lx * sn + lz * cs;
      uv[i * 8 + j * 2] = (a + 1) / 2; uv[i * 8 + j * 2 + 1] = (b + 1) / 2; col[o] = _c.r; col[o + 1] = _c.g; col[o + 2] = _c.b;
    });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  return additive(keep, pos, uv, col, idx, tex, fog);
}

function additive(keep, pos, uv, col, idx, tex, fog) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeBoundingSphere();
  const m = new THREE.Mesh(keep(geo), keep(new THREE.MeshBasicMaterial({ map: tex || glowTex(keep), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog })));
  m.renderOrder = 2; return m;
}

// little lights that drift (fireflies, embers, dust in a beam): one Points; step(dt) moves them. size in world units.
export function motes(keep, n, { box = [-5, 0.2, -5, 5, 3, 5], color = 0xffe08a, size = 0.12, seed = 3, rise = 0, wander = 0.4, tex } = {}) {
  let s = seed >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const [x0, y0, z0, x1, y1, z1] = box, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), base = new THREE.Color(color), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = x0 + rnd() * (x1 - x0); pos[i * 3 + 1] = y0 + rnd() * (y1 - y0); pos[i * 3 + 2] = z0 + rnd() * (z1 - z0); ph[i] = rnd() * 100; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(keep(geo), keep(new THREE.PointsMaterial({ size, sizeAttenuation: true, vertexColors: true, map: tex || glowTex(keep), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  m.frustumCulled = false; let t = 0;
  m.userData.step = dt => {
    t += dt;
    for (let i = 0; i < n; i++) {
      const o = i * 3, p = ph[i];
      pos[o] += Math.sin(t * 0.7 + p) * wander * dt; pos[o + 2] += Math.cos(t * 0.6 + p * 1.3) * wander * dt; pos[o + 1] += (rise + Math.sin(t * 1.1 + p) * wander * 0.5) * dt;
      if (pos[o + 1] > y1) { pos[o + 1] = y0; pos[o] = x0 + rnd() * (x1 - x0); pos[o + 2] = z0 + rnd() * (z1 - z0); }
      if (pos[o + 1] < y0) pos[o + 1] = y0;
      const life = rise > 0 ? 1 - (pos[o + 1] - y0) / (y1 - y0) : 1, b = life * Math.max(0, 0.35 + 0.65 * Math.sin(t * 2.3 + p * 7));
      col[o] = base.r * b; col[o + 1] = base.g * b; col[o + 2] = base.b * b;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  m.userData.step(0);
  return m;
}

// the moon: one card facing a spot, a pale disc with a few dark seas in a soft halo; it covers the stars behind it
export function moonCard(keep, [x, y, z], r, { at = [0, 2, 10], color = '#e9edf5', halo = 'rgba(150,175,225,', phase = 0 } = {}) {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), h = S / 2, d = S * 0.17;
  const hg = g.createRadialGradient(h, h, d * 0.9, h, h, h); hg.addColorStop(0, halo + '0.42)'); hg.addColorStop(0.35, halo + '0.12)'); hg.addColorStop(1, halo + '0)');
  g.fillStyle = hg; g.fillRect(0, 0, S, S);
  g.fillStyle = color; g.beginPath(); g.arc(h, h, d, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(120,130,150,.35)'; for (const [a, b, c] of [[-0.3, -0.25, 0.32], [0.28, 0.1, 0.24], [-0.05, 0.38, 0.2], [0.35, -0.38, 0.14]]) { g.beginPath(); g.arc(h + a * d, h + b * d, c * d, 0, Math.PI * 2); g.fill(); }
  if (phase) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(h + phase * d, h - 0.08 * d, d * 1.02, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; }
  const tex = keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(r * 2 / 0.34, r * 2 / 0.34)), keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })));
  m.position.set(x, y, z); m.lookAt(at[0], at[1], at[2]); m.renderOrder = 0; m.frustumCulled = false; return m;
}
