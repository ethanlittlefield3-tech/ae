// ---------- THE FLOOR IS QUESO: what the house, the street behind it and the cheese look like ----------
// Everything that stands still is a handful of draws: the shell of the house, its painted walls, the furniture, the street.
// The cheese is one mesh whose waves run on the GPU (waveAt is the same sum, for whatever floats on it).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake, SKIN } from '../chars.js';
import { skyDome, starField, halos, moonCard, glowTex } from '../dress.js';
import { FH, NF, HXQ, HZQ, BAND, STAIRS, BLOCKS, holeOf } from './queso-house.js';

const PI = Math.PI, B = (x, y, z) => new THREE.BoxGeometry(x, y, z), C = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), S = r => new THREE.SphereGeometry(r, r > 0.5 ? 12 : 8, r > 0.5 ? 8 : 5);
const GROUND = 2.72; // the street: the basement is under it

// ----- the walls inside, painted on one canvas: a row for each floor -----
function wallpaper(keep) {
  const W = 1536, RH = 256, U = W / (HXQ * 2), cv = document.createElement('canvas'); cv.width = W; cv.height = RH * 5; const g = cv.getContext('2d');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const row = i => (4 - i) * RH, X = x => (x + HXQ) * U, box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const frame = (i, x, y, w, h, back, draw) => { const px = X(x), py = row(i) + RH - y * RH / FH, pw = w * U, ph = h * U; box('rgba(0,0,0,.25)', px + 4, py + 5, pw, ph); box('#c9a24a', px, py, pw, ph); box(back, px + 6, py + 6, pw - 12, ph - 12); g.save(); g.beginPath(); g.rect(px + 6, py + 6, pw - 12, ph - 12); g.clip(); draw(px + pw / 2, py + ph / 2, Math.min(pw, ph)); g.restore(); };
  const face = (c, hat) => (x, y, s) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y + s * 0.5, s * 0.42, s * 0.3, 0, 0, 7); g.arc(x, y, s * 0.24, 0, 7); g.fill(); for (const d of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + d * s * 0.09, y - s * 0.03, s * 0.075, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(x + d * s * 0.09 + s * 0.02, y - s * 0.02, s * 0.035, 0, 7); g.fill(); } if (hat) { g.fillStyle = hat; g.fillRect(x - s * 0.26, y - s * 0.24, s * 0.52, s * 0.06); g.fillRect(x - s * 0.16, y - s * 0.42, s * 0.32, s * 0.2); } };
  const wedge = (x, y, s) => { g.fillStyle = '#ffb020'; g.beginPath(); g.moveTo(x - s * 0.36, y + s * 0.2); g.lineTo(x + s * 0.36, y + s * 0.2); g.lineTo(x + s * 0.36, y - s * 0.22); g.closePath(); g.fill(); g.fillStyle = '#e07a00'; for (const [a, b, r] of [[0.05, 0.08, 0.06], [0.24, -0.02, 0.05], [0.22, 0.13, 0.04]]) { g.beginPath(); g.arc(x + a * s, y + b * s, r * s, 0, 7); g.fill(); } };
  { // basement: blocks, damp, pipes
    const y = row(0); box('#6b7078', 0, y, W, RH);
    for (let r = 0; r < 8; r++) for (let c = -1; c < 24; c++) { const k = 96 + Math.floor(rnd() * 20); box(`rgb(${k},${k + 5},${k + 13})`, c * 66 + (r % 2) * 33 + 2, y + r * 32 + 2, 62, 28); }
    for (let k = 0; k < 7; k++) { const x = rnd() * W, r = 40 + rnd() * 60, gr = g.createRadialGradient(x, y + RH, 4, x, y + RH, r); gr.addColorStop(0, 'rgba(40,46,40,.55)'); gr.addColorStop(1, 'rgba(40,46,40,0)'); g.fillStyle = gr; g.fillRect(x - r, y, r * 2, RH); }
    for (const [py, h, c] of [[26, 14, '#a8683a'], [50, 9, '#8d959e']]) { box('rgba(0,0,0,.3)', 0, y + py + 6, W, h); box(c, 0, y + py, W, h); box('rgba(255,255,255,.28)', 0, y + py + 2, W, 3); for (let x = 90; x < W; x += 210) box('#4a4f57', x, y + py - 3, 10, h + 6); }
    box('#8d959e', X(-2.4), y + 50, 9, RH); box('#c0392b', X(-2.4) - 10, y + 150, 29, 8); // a valve on the way down
  }
  { // kitchen: butter yellow over a tiled splashback
    const y = row(1); box('#f0d58c', 0, y, W, RH); for (let x = 0; x < W; x += 48) box('rgba(255,255,255,.22)', x, y, 22, RH);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 48; c++) box((r + c) % 2 ? '#f8f4e6' : '#d9573a', c * 32 + 1, y + 128 + r * 32 + 1, 30, 30); box('#fffaf0', 0, y + 120, W, 8);
    frame(1, -0.6, 2.35, 0.75, 0.75, '#2e5e4e', wedge); frame(1, 6.6, 2.35, 0.8, 0.8, '#3a5a8a', face('#7fc241', '#222'));
  }
  { // bedrooms: two rooms, a night sky and a pink one
    const y = row(2), m = X(-1); box('#4a6fae', 0, y, m, RH); box('#e58fb4', m, y, W - m, RH);
    g.fillStyle = '#ffe9a8'; for (let k = 0; k < 46; k++) { const x = rnd() * (m - 20) + 10, yy = y + 12 + rnd() * (RH - 60), s = 3 + rnd() * 5; g.beginPath(); for (let j = 0; j < 10; j++) { const a = j * PI / 5 - PI / 2, r = j % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * r, yy + Math.sin(a) * r); } g.fill(); }
    for (let x = m; x < W; x += 40) box('rgba(255,255,255,.2)', x, y, 14, RH);
    g.fillStyle = 'rgba(255,255,255,.55)'; for (let r = 0; r < 5; r++) for (let x = m + 20 + (r % 2) * 40; x < W; x += 80) { g.beginPath(); g.arc(x, y + 26 + r * 50, 5, 0, 7); g.fill(); }
    frame(2, -2.7, 2.4, 0.7, 0.9, '#ffd24a', face('#e0533a')); frame(2, 2.7, 2.4, 1.1, 0.8, '#7fd3ff', face('#b48ae0', '#ff6a2b'));
  }
  { // bathroom: mint tiles with a dark band
    const y = row(3); box('#7fb8a4', 0, y, W, RH);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 48; c++) { const k = rnd() * 14; box(r === 3 ? (c % 2 ? '#2f7f78' : '#e9f6ef') : `rgb(${184 + k},${224 + k * 0.6},${208 + k})`, c * 32 + 1, y + r * 32 + 1, 30, 30); }
    frame(3, 3.0, 2.5, 0.7, 0.7, '#fff', (x, yy, s) => { g.fillStyle = '#ffcf2e'; g.beginPath(); g.ellipse(x, yy + s * 0.12, s * 0.28, s * 0.18, 0, 0, 7); g.arc(x + s * 0.12, yy - s * 0.1, s * 0.13, 0, 7); g.fill(); g.fillStyle = '#ff8a1a'; g.fillRect(x + s * 0.22, yy - s * 0.11, s * 0.13, s * 0.05); });
  }
  { // attic: boards, knots and rafters
    const y = row(4); for (let c = 0; c < 32; c++) { const k = rnd() * 22; box(`rgb(${138 + k},${98 + k},${64 + k * 0.7})`, c * 48, y, 47, RH); box('#5a3c26', c * 48 + 46, y, 2, RH); if (rnd() < 0.5) { g.fillStyle = 'rgba(70,42,24,.7)'; g.beginPath(); g.ellipse(c * 48 + 12 + rnd() * 24, y + 40 + rnd() * 170, 4, 7, 0, 0, 7); g.fill(); } }
    for (let x = 0; x < W; x += 256) { box('rgba(0,0,0,.25)', x + 26, y, 6, RH); box('#6b4a30', x, y, 26, RH); } box('#6b4a30', 0, y, W, 18);
  }
  for (let i = 0; i < 5; i++) { const y = row(i), a = g.createLinearGradient(0, y, 0, y + RH); a.addColorStop(0, 'rgba(20,12,30,.38)'); a.addColorStop(0.3, 'rgba(20,12,30,0)'); a.addColorStop(0.85, 'rgba(20,12,30,0)'); a.addColorStop(1, 'rgba(20,12,30,.3)'); g.fillStyle = a; g.fillRect(0, y, W, RH); } // the corners of a room are darker
  g.globalCompositeOperation = 'soft-light'; for (const [i, x] of LAMPS) for (const k of [1, 0.6]) { const px = X(x), py = row(i) + 60, r = 250 * k, a = g.createRadialGradient(px, py, 6, px, py, r); a.addColorStop(0, 'rgba(255,226,150,.95)'); a.addColorStop(1, 'rgba(255,200,120,0)'); g.save(); g.beginPath(); g.rect(0, row(i), W, RH); g.clip(); g.fillStyle = a; g.fillRect(px - r, row(i), r * 2, RH); g.restore(); } g.globalCompositeOperation = 'source-over'; // each lamp's light on its wall
  const t = keep(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildHouse(scene, keep, ctx, { shadows, isDead }) {
  const h = new THREE.Group(), T_ = 0.3, zc = (BAND[0] + BAND[1]) / 2, bw = BAND[1] - BAND[0], add = (...a) => h.add(P(...a));
  const FLOORS = [0x7a7d84, 0xc98f54, 0xb47a48, 0xdfe6e4, 0x9a6d44, 0x5a5a66];
  for (let i = 0; i < NF; i++) {
    const y = i * FH, segs = [];
    if (i) { const ho = holeOf(STAIRS[i - 1]); segs.push([-HXQ - 0.3, ho.x0, -HZQ, HZQ], [ho.x1, HXQ + 0.3, -HZQ, HZQ], [ho.x0, ho.x1, BAND[1] + 0.05, HZQ]); } else segs.push([-HXQ - 0.3, HXQ + 0.3, -HZQ, HZQ]);
    for (const [x0, x1, z0, z1] of segs) { // the boards, the plaster under them, and the cut edge
      const w = x1 - x0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, d = z1 - z0; add(B(w, 0.12, d), FLOORS[i], [x, y - 0.06, z]); add(B(w, T_ - 0.12, d), i ? 0xe9ddc6 : 0x4a4d54, [x, y - 0.12 - (T_ - 0.12) / 2, z]);
      if (z1 === HZQ) { add(B(w, 0.07, 0.05), 0xfff6e2, [x, y - 0.035, z1 + 0.025]); add(B(w, T_ - 0.07, 0.03), 0x8a5a34, [x, y - 0.07 - (T_ - 0.07) / 2, z1 + 0.015]); }
    }
    if (i && i < 5) for (let x = -8.6; x < 9; x += 1.2) add(B(0.03, 0.004, HZQ * 1.3), 0x8a5c32, [x, y + 0.001, 0.52]); // board lines
    if (i < NF - 1) {
      add(B(HXQ * 2, 0.2, 0.07), 0xfff6e2, [0, y + 0.1, -HZQ + 0.035]);
      for (const wx of i ? [-4.5, 5.5] : [-3]) { // windows onto the night, with curtains
        const x = wx * (i % 2 ? -1 : 1), yy = y + 1.8, zz = -HZQ + 0.03; add(B(1.7, 1.2, 0.05), 0xfff6e2, [x, yy, zz]); add(B(1.5, 1.0, 0.03), 0x27386e, [x, yy, zz + 0.03]); add(B(0.5, 0.05, 0.02), 0x6f8fd0, [x - 0.35, yy + 0.2, zz + 0.045], { r: [0, 0, 0.7] }); add(B(0.07, 1.0, 0.05), 0xfff6e2, [x, yy, zz + 0.04]); add(B(1.5, 0.07, 0.05), 0xfff6e2, [x, yy, zz + 0.04]); add(B(1.9, 0.09, 0.16), 0xfff6e2, [x, yy - 0.62, zz + 0.05]);
        if (i && i < 4) for (const s of [-1, 1]) add(B(0.34, 1.35, 0.07), [0, 0xd9573a, 0xffd24a, 0x2f9a94][i], [x + s * 0.86, yy - 0.02, zz + 0.07]);
      }
      for (const s of [-1, 1]) { add(B(0.3, FH, HZQ * 2), 0xf1e2c4, [s * (HXQ + 0.15), y + FH / 2, 0]); add(B(0.3, FH, 0.05), 0xb8543c, [s * (HXQ + 0.15), y + FH / 2, HZQ + 0.02]); for (let k = 0; k < 5; k++) add(B(0.3, 0.03, 0.02), 0xe8c8a8, [s * (HXQ + 0.15), y + 0.3 + k * 0.6, HZQ + 0.05]); }
    }
  }
  // the roof deck: parapet, aerial, a vent and a string of lights
  add(B(HXQ * 2 + 0.6, 0.5, 0.2), 0xb8543c, [0, 15.25, -HZQ - 0.1]); add(B(HXQ * 2 + 0.7, 0.08, 0.3), 0xfff6e2, [0, 15.52, -HZQ - 0.1]); for (const s of [-1, 1]) { add(B(0.2, 0.5, HZQ * 2), 0xb8543c, [s * (HXQ + 0.2), 15.25, 0]); add(B(0.3, 0.08, HZQ * 2), 0xfff6e2, [s * (HXQ + 0.2), 15.52, 0]); add(C(0.05, 0.05, 2.4, 6), 0x6b4a30, [s * (HXQ + 0.1), 16.4, -HZQ]); }
  add(C(0.04, 0.04, 2.6, 6), 0x9aa0a8, [5.6, 16.3, -1.4]); add(B(1.4, 0.05, 0.05), 0x9aa0a8, [5.6, 17.4, -1.4]); add(B(1.0, 0.05, 0.05), 0x9aa0a8, [5.6, 17.0, -1.4]);
  // stairs: steps, the wall under them and a rail with posts; the ladder is rungs
  for (const s of STAIRS) {
    const n = s.ladder ? 8 : 11, len = Math.abs(s.xb - s.xa);
    if (s.ladder) { for (const k of [-0.32, 0.32]) add(B(0.09, 3.7, 0.09), 0xc98f54, [s.xa + s.d * len / 2, s.y0 + 1.6, zc + k], { r: [0, 0, -s.d * Math.atan2(len, FH)] }); for (let k = 1; k < n; k++) add(B(0.1, 0.07, 0.64), 0xe0a868, [s.xa + s.d * len * k / n, s.y0 + FH * k / n, zc]); continue; }
    for (let k = 0; k < n; k++) { const x = s.xa + s.d * len * (k + 0.5) / n, top = s.y0 + FH * (k + 1) / n - FH / n / 2; add(B(len / n + 0.05, 0.07, bw + 0.04), 0xe0a868, [x, top - 0.035, zc]); add(B(len / n, Math.min(0.5, top - s.y0 - 0.06), bw), 0xfff1d6, [x, top - 0.07 - Math.min(0.5, top - s.y0 - 0.06) / 2, zc]); }
    const a = s.d * Math.atan2(FH, len), sl = Math.hypot(FH, len); add(B(sl * 0.9, 0.09, 0.09), 0x7a4a2a, [s.xa + s.d * len * 0.48, s.y0 + FH * 0.48 + 0.82, BAND[1] + 0.03], { r: [0, 0, a] });
    for (let k = 1; k < 10; k += 2) add(B(0.05, 0.85, 0.05), 0xfff6e2, [s.xa + s.d * len * k / 10.4, s.y0 + FH * k / 10.4 + 0.42, BAND[1] + 0.03]);
  }
  // inside walls, their door frames, and the pieces no model covers
  for (const b of BLOCKS) {
    const hh = b.y1 - b.y0, top = b.y1;
    if (b.k === 'wall') { add(B(b.hx * 2, hh - 0.3, b.hz * 2), 0xefe4cc, [b.x, b.y0 + (hh - 0.3) / 2, b.z]); if (b.z < 0) { for (const z of [0.12, 0.98]) add(B(0.28, 2.2, 0.08), 0x7a4a2a, [b.x, b.y0 + 1.1, z]); add(B(0.28, 0.12, 0.94), 0x7a4a2a, [b.x, b.y0 + 2.2, 0.55]); add(B(0.2, 0.44, 0.8), 0xefe4cc, [b.x, b.y0 + 2.48, 0.55]); } }
    else if (b.k === 'boiler') { add(C(0.46, 0.46, 1.8, 18), 0xd9573a, [b.x, b.y0 + 1.0, b.z]); add(C(0.2, 0.46, 0.2, 18), 0xb8432c, [b.x, b.y0 + 2.0, b.z]); add(C(0.09, 0.09, 0.9, 8), 0x9aa0a8, [b.x, b.y0 + 2.45, b.z]); add(C(0.14, 0.14, 0.05, 14), 0xfff6e2, [b.x, b.y0 + 1.35, b.z + 0.46], { r: [PI / 2, 0, 0] }); add(B(0.02, 0.1, 0.02), 0xc01f2a, [b.x + 0.02, b.y0 + 1.38, b.z + 0.49], { r: [0, 0, -0.7] }); add(B(0.3, 0.2, 0.05), 0x2b2b2b, [b.x, b.y0 + 0.4, b.z + 0.45]); }
    else if (b.k === 'toybox') { add(B(b.hx * 2, hh, b.hz * 2), 0xff6fb5, [b.x, b.y0 + hh / 2, b.z]); add(B(b.hx * 2 + 0.06, 0.09, b.hz * 2 + 0.06), 0xffd24a, [b.x, top - 0.03, b.z]); add(S(0.13), 0xffd24a, [b.x, b.y0 + 0.24, b.z + b.hz], { s: [1, 1, 0.3] }); }
    else if (b.k === 'trunk') { add(B(b.hx * 2, hh, b.hz * 2), 0x8a5a34, [b.x, b.y0 + hh / 2, b.z]); for (const k of [-0.4, 0.4]) add(B(0.1, hh + 0.02, b.hz * 2 + 0.03), 0xc9a24a, [b.x + k, b.y0 + hh / 2, b.z]); add(B(b.hx * 2 + 0.03, 0.05, b.hz * 2 + 0.03), 0x5a3820, [b.x, top - 0.28, b.z]); add(B(0.16, 0.18, 0.05), 0xffd24a, [b.x, top - 0.3, b.z + b.hz + 0.02]); }
    else if (b.k === 'crate') { add(B(b.hx * 2 - 0.08, hh - 0.04, b.hz * 2 - 0.08), 0xa8743c, [b.x, b.y0 + hh / 2, b.z]); for (const k of [0.07, hh - 0.07]) add(B(b.hx * 2, 0.14, b.hz * 2), 0xd9a45e, [b.x, b.y0 + k, b.z]); add(B(1.2, 0.12, 0.04), 0xd9a45e, [b.x, b.y0 + hh / 2, b.z + b.hz - 0.01], { r: [0, 0, 0.78] }); }
    else if (b.k === 'chimney') { add(B(b.hx * 2 - 0.06, hh - 0.2, b.hz * 2 - 0.06), 0xb8543c, [b.x, b.y0 + hh / 2 - 0.1, b.z]); for (let r = 0; r < 7; r++) { add(B(b.hx * 2 - 0.04, 0.025, b.hz * 2 - 0.04), 0xe8c8a8, [b.x, b.y0 + 0.28 * (r + 1) - 0.1, b.z]); for (let c = 0; c < 3; c++) add(B(0.025, 0.26, 0.02), 0xe8c8a8, [b.x - 0.4 + c * 0.4 + (r % 2) * 0.2 - 0.1, b.y0 + 0.28 * r + 0.05 + 0.14, b.z + b.hz - 0.025]); } add(B(1.4, 0.2, 1.4), 0xe8dcc4, [b.x, top - 0.1, b.z]); }
  }
  scene.add(bake(h, [], { shadows })); h.children.forEach(m => { m.receiveShadow = true; keep(m.geometry); });

  { // the painted walls: five planes on one canvas
    const g = []; for (let i = 0; i < 5; i++) { const p = new THREE.PlaneGeometry(HXQ * 2, FH).translate(0, i * FH + FH / 2, -HZQ), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setY(k, (i + uv.getY(k)) / 5); g.push(p); }
    const m = new THREE.Mesh(keep(mergeGeometries(g, false)), keep(new THREE.MeshStandardMaterial({ map: wallpaper(keep), roughness: 0.9 }))); g.forEach(x => x.dispose()); m.receiveShadow = true; scene.add(m);
  }

  // ----- the furniture: library models pressed into the boxes the game plays with, all one mesh (plain blocks until they are here, in tests and if a file fails) -----
  // PAINT: the library's own colours are pale, so each piece gets this house's, by the name of the model's material
  // [file, floor, x, z, width, height, depth, turn, height off the floor, colour of the plain block]
  const TEAL = { wood: 0x2f8f86, woodDark: 0x1f5f5a }, PAINT = {
    table: { wood: 0x9a5230 }, bedSingle: { carpet: 0xff6a2b, wood: 0x7a4426 }, bookcaseClosedWide: { wood: 0x7a4426 }, kitchenCabinet: TEAL, kitchenStove: TEAL, kitchenCabinetUpperDouble: TEAL, kitchenFridge: { metalLight: 0x8fdcc8, metal: 0x6fbfae }, bathtub: { metalLight: 0xff9dbb },
    toilet: { metalLight: 0xffc2d2 }, kitchenSink: { wood: 0xb87440, woodDark: 0x7a4426 }, cardboardBoxClosed: { wood: 0xb98248, woodDark: 0x8a5c30 }, sideTable: { wood: 0x8a5230 }, bathroomMirror: { wood: 0xc9a24a, glass: 0xbfe6f2 }, rugRounded: { carpet: 0x3f8f7a, carpetDarker: 0xffd98a }, rugRectangle: { carpet: 0x7a4fb0, carpetDarker: 0xffd24a } };
  const FURN = []; let solid = true;
  const put = (file, f, x, z, w, hh, d, ry = 0, y = 0, col = 0xb08a5a) => FURN.push({ file, x, y: f * FH + y, z, w, h: hh, d, ry, col, solid });
  for (const b of BLOCKS) {
    const w = b.hx * 2, d = b.hz * 2, hh = b.y1 - b.y0, one = (file, col, ry = 0) => put(file, b.f, b.x, b.z, w, hh, d, ry, 0, col);
    if (b.k === 'washer') one('washer', 0xe8e8e8); else if (b.k === 'fridge') one('kitchenFridge', 0xdfe6ea); else if (b.k === 'table') one('table', 0xa8603a); else if (b.k === 'bed') one('bedSingle', 0x5e7dc2, PI / 2); else if (b.k === 'dresser') one('bookcaseClosedWide', 0x9a6a3a); else if (b.k === 'tub') one('bathtub', 0xffffff); else if (b.k === 'toilet') one('toilet', 0xf4f4f4); else if (b.k === 'sink') one('kitchenSink', 0xb8e0cf);
    else if (b.k === 'boxes') one('cardboardBoxClosed', 0xb08a5a);
    else if (b.k === 'island') { put('kitchenCabinet', b.f, b.x - w / 4, b.z, w / 2, hh, d, 0, 0, 0xf4f4f4); put('kitchenStove', b.f, b.x + w / 4, b.z, w / 2, hh, d, 0, 0, 0xc8ccd0); }
    else if (b.k === 'lamp') { put('sideTable', b.f, b.x, b.z, w, 0.62, d, 0, 0, 0x6b5a4a); put('lampRoundTable', b.f, b.x, b.z, 0.5, 0.62, 0.5, 0, 0.6, 0xffe9a8); }
  }
  solid = false; // only to look at: up on the wall or flat on the floor, where nobody bumps into it
  put('kitchenCabinetUpperDouble', 1, 2.6, -1.3, 1.3, 0.75, 0.4, 0, 1.9, 0xf4f4f4); put('kitchenCabinetUpperDouble', 1, 4.0, -1.3, 1.3, 0.75, 0.4, 0, 1.9, 0xf4f4f4); put('bathroomMirror', 3, 4.6, -1.42, 0.9, 1.1, 0.14, 0, 1.2, 0xcfe8f0);
  for (const [f, x, w] of [[1, -0.9, 2.4], [2, 3.9, 2.6], [3, 2.7, 1.8], [4, -5.0, 2.2]]) put(f % 2 ? 'rugRounded' : 'rugRectangle', f, x, 0.75, w, 0.02, 1.3, 0, 0.002, 0xc0504a);
  for (const [f, x] of LAMPS) put('lampSquareCeiling', f, x, 0.1, 0.42, 0.42, 0.42, 0, FH - 0.3 - 0.42, 0xffe9a8);
  let blocks = null; const plain = pick => { const g = new THREE.Group(); FURN.forEach((it, i) => { if (pick(it, i)) g.add(P(B(it.w, it.h, it.d), it.col, [it.x, it.y + it.h / 2, it.z])); }); if (!g.children.length) return null; bake(g, [], { shadows }); g.children.forEach(m => { m.receiveShadow = true; keep(m.geometry); }); scene.add(g); return g; };
  const furnish = models => {
    if (isDead()) return; const geos = [], bb = new THREE.Box3(), sz = new THREE.Vector3();
    FURN.forEach((it, i) => {
      const m = models[i]; if (!m) return;
      m.rotation.y = it.ry; m.updateMatrixWorld(true); const parts = [];
      m.traverse(o => {
        if (!o.isMesh) return; const s = o.geometry, g = new THREE.BufferGeometry(), n = s.attributes.position.count, mat = Array.isArray(o.material) ? o.material[0] : o.material, own = (PAINT[it.file] || {})[mat && mat.name], c = own !== undefined ? new THREE.Color(own) : mat && mat.color ? mat.color : new THREE.Color(it.col), col = new Float32Array(n * 3);
        g.setAttribute('position', s.attributes.position.clone()); if (s.attributes.normal) g.setAttribute('normal', s.attributes.normal.clone()); g.setIndex(s.index ? s.index.clone() : [...Array(n).keys()]); if (!s.attributes.normal) g.computeVertexNormals();
        for (let k = 0; k < n; k++) { col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.applyMatrix4(o.matrixWorld); parts.push(g);
      });
      bb.makeEmpty(); for (const g of parts) { g.computeBoundingBox(); bb.union(g.boundingBox); } bb.getSize(sz);
      for (const g of parts) { g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(it.w / (sz.x || 1), it.h / (sz.y || 1), it.d / (sz.z || 1)); g.translate(it.x, it.y, it.z); geos.push(g); }
    });
    if (geos.length) { const m = new THREE.Mesh(keep(mergeGeometries(geos, false)), SKIN); geos.forEach(g => g.dispose()); m.castShadow = shadows; m.receiveShadow = true; scene.add(m); }
    blocks.removeFromParent(); plain((it, i) => it.solid && !models[i]);
  };
  blocks = plain(it => it.solid || ctx.test); if (!ctx.test) Promise.all(FURN.map(it => ctx.lib(`kenney-furniture/${it.file}.glb`, { shadows: false }).catch(() => null))).then(furnish).catch(e => console.warn('[queso] furniture', e));
}
const LAMPS = [[0, -3.2], [0, 4.4], [1, -2.2], [1, 4.2], [2, -4.6], [2, 2.6], [3, -2.4], [3, 4.6], [4, -4.4], [4, 3.6]];

// ----- the street behind the house, the ground it stands in, and the lamps' light -----
export function buildStreet(scene, keep) {
  const sky = skyDome(keep, [[-1, 0x1a1a3c], [-0.12, 0x4a3560], [0.02, 0x6b4a72], [0.16, 0x33376e], [0.45, 0x171c46], [1, 0x0c1030]], { r: 70 }); sky.renderOrder = 1; scene.add(sky); // after the house: only what shows of it is painted
  const stars = starField(keep, 260, { r: 66, minY: 0.05, seed: 5 }), moon = moonCard(keep, [-17, 27, -40], 2.6, { at: [0, 14, 18], color: '#fff3c8', halo: 'rgba(255,225,160,' }); scene.add(stars, moon);
  const g = new THREE.Group(), add = (...a) => g.add(P(...a)), lit = []; let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  add(B(120, 0.3, 40), 0x24472f, [0, GROUND - 0.15, -22]); add(B(120, 0.06, 5), 0x34343f, [0, GROUND + 0.03, -9.5]); for (let x = -40; x < 40; x += 4) add(B(1.6, 0.02, 0.16), 0xd8c86a, [x, GROUND + 0.07, -9.5]);
  for (const s of [-1, 1]) { // the earth the basement is dug into, cut open like the house
    add(B(40, 14, 3.2), 0x5a3c2a, [s * (HXQ + 0.31 + 20), GROUND - 7.25, 0]); add(B(40, 0.25, 3.4), 0x3a7a3e, [s * (HXQ + 0.31 + 20), GROUND - 0.12, 0]); add(B(40, 0.5, 3.21), 0x744e34, [s * (HXQ + 0.31 + 20), GROUND - 2.4, 0.01]); add(B(40, 0.35, 3.21), 0x46301f, [s * (HXQ + 0.31 + 20), GROUND - 4.6, 0.01]);
    for (let k = 0; k < 26; k++) add(S(0.12 + rnd() * 0.2), k % 3 ? 0x8a7260 : 0xa39080, [s * (HXQ + 0.8 + rnd() * 12), GROUND - 0.8 - rnd() * 7, 1.55], { s: [1.4, 0.8, 0.5] });
    for (let k = 0; k < 9; k++) { const x = s * (HXQ + 1.1 + k * 0.62); add(B(0.12, 0.9, 0.05), 0xfff6e2, [x, GROUND + 0.45, 0.4]); } add(B(6, 0.08, 0.04), 0xfff6e2, [s * (HXQ + 3.6), GROUND + 0.62, 0.37]); add(B(6, 0.08, 0.04), 0xfff6e2, [s * (HXQ + 3.6), GROUND + 0.28, 0.37]);
    for (const [x, r, y] of [[1.5, 0.75, 0.5], [2.6, 0.95, 0.6], [4.0, 0.8, 0.5]]) add(S(r), 0x2f6a3a, [s * (HXQ + x), GROUND + y, -0.8]);
    add(C(0.16, 0.24, 2.6, 8), 0x5a3c26, [s * (HXQ + 5.2), GROUND + 1.2, -2.6]); for (const [x, y, r] of [[0, 3.4, 1.5], [-0.9, 2.8, 1.1], [0.95, 2.9, 1.15]]) add(S(r), 0x2a5a36, [s * (HXQ + 5.2) + x, GROUND + y, -2.6]);
  }
  add(B(HXQ * 2 + 0.64, 9, 0.3), 0x3f2a1d, [0, -4.8, -HZQ - 0.25]); for (let k = 0; k < 24; k++) add(S(0.14 + rnd() * 0.2), 0x5f4a3a, [-8.5 + rnd() * 17, -0.7 - rnd() * 4, -HZQ - 0.1], { s: [1.4, 0.8, 0.5] }); // the pit under the basement
  for (let k = 0; k < 11; k++) { // the neighbours, asleep or not
    const x = -35 + k * 7 + rnd() * 1.5, z = -15 - rnd() * 4, w = 4.4 + rnd() * 1.4, hh = 3.4 + rnd() * 3.4, c = [0x5a5078, 0x4c5a80, 0x6a4c66, 0x4a6670][k % 4]; add(B(w, hh, 4), c, [x, GROUND + hh / 2, z]);
    const r = new THREE.CylinderGeometry(0.01, 0.72, 1, 4, 1).rotateY(PI / 4).scale(w * 1.12, 2, 4.8); add(r, 0x35304e, [x, GROUND + hh + 1, z]); add(B(0.5, 1.3, 0.5), 0x35304e, [x + w * 0.28, GROUND + hh + 1.3, z]);
    for (let j = 0; j < Math.floor(hh / 1.7); j++) for (const s of [-1, 0, 1]) { const on = rnd() < 0.45; add(B(0.62, 0.8, 0.06), on ? 0xffd98a : 0x2a2a4a, [x + s * w * 0.3, GROUND + 1.1 + j * 1.7, z + 2.02]); if (on) lit.push([x + s * w * 0.3, GROUND + 1.1 + j * 1.7, z + 2.1, 0.8, 0xffb050, 0.35]); }
  }
  bake(g, [], { shadows: false }); const near = g.children[0]; near.material = keep(new THREE.MeshLambertMaterial({ vertexColors: true })); keep(near.geometry); scene.add(g);
  const tex = glowTex(keep), at = [0, 9, 17];
  for (const [f, x] of LAMPS) { const y = f * FH + FH - 0.55; lit.push([x, y, 0.1, 0.55, 0xffe0a0, 0.85]); }
  const bulbs = []; for (let k = 0; k <= 22; k++) { const u = k / 22, x = -9.1 + 18.2 * u, y = 17.5 - Math.sin((u * 2 % 1) * PI) * 0.75; bulbs.push([x, y, -HZQ, 0.32, [0xff7a4a, 0xffd24a, 0x7fd36a, 0x6fb8ff][k % 4], 1.1]); }
  scene.add(halos(keep, lit, { at, tex })); const string = halos(keep, bulbs, { at, tex }); scene.add(string);
  return { sky, stars, string };
}

// ----- the cheese -----
export const waveAt = (x, z, t, k) => (Math.sin(x * 1.3 + t * 2.2) * 0.07 + Math.cos(z * 2 + x * 0.5 - t * 1.7) * 0.05) * k;
export function buildCheese(scene, keep, { chips = 11, rings = 8 } = {}) {
  const uT = { value: 0 }, uH = { value: -3 }, uK = { value: 1 }, hw = HXQ + 0.3, hz = HZQ + 0.2, NX = 72, NZ = 10, pos = [], nor = [], w = [], idx = [];
  const grid = (nx, ny, f) => { const o = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [p, n, k] = f(i / nx, j / ny); pos.push(...p); nor.push(...n); w.push(k); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); } };
  grid(NX, NZ, (u, v) => [[-hw + 2 * hw * u, 0, hz - 2 * hz * v], [0, 1, 0], 1]); // the top
  grid(NX, 1, (u, v) => [[-hw + 2 * hw * u, 0, hz], [0, 0, 1], v]); // the front, from the bottom up to the waves
  for (const s of [-1, 1]) grid(NZ, 1, (u, v) => [[s * hw, 0, s * (hz - 2 * hz * u)], [s, 0, 0], v]);
  const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); geo.setIndex(idx);
  const mat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28 }));
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT, uH, uK });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW; uniform float uT, uH, uK; varying vec3 vQ;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; if (normal.y > 0.5) { float qa = cos(position.x * 1.3 + uT * 2.2) * 0.091, qb = -sin(position.z * 2.0 + position.x * 0.5 - uT * 1.7) * 0.05; objectNormal = normalize(vec3(-(qa + qb * 0.5) * uK, 1.0, -qb * 2.0 * uK)); }')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; float qw = (sin(position.x * 1.3 + uT * 2.2) * 0.07 + cos(position.z * 2.0 + position.x * 0.5 - uT * 1.7) * 0.05) * uK; transformed.y = mix(-9.0, uH + qw, aW); vQ = vec3(position.x, transformed.y - uH - qw, position.z); if (normal.y > 0.5) vQ.y = 1.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vQ;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vQ.y > 0.5 ? vQ.xz * vec2(0.8, 1.5) : vec2(vQ.x * 0.8, vQ.y * 0.7 + uT * 0.12); q += 0.55 * vec2(sin(q.y * 1.9 + uT * 0.5), cos(q.x * 1.4 - uT * 0.4)); q += 0.3 * vec2(sin(q.y * 3.7 - uT * 0.6), cos(q.x * 3.1 + uT * 0.3));
        float qs = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(q.x * 2.3 + q.y * 2.9)); vec3 qc = mix(vec3(1.0, 0.23, 0.006), vec3(1.0, 0.36, 0.016), qs);
        if (vQ.y <= 0.5) { float d = -vQ.y, lip = 0.16 + 0.10 * sin(vQ.x * 2.1) + 0.12 * max(0.0, sin(vQ.x * 5.3 + 1.0)); qc = mix(qc * mix(1.0, 0.45, clamp(d * 0.13, 0.0, 1.0)), vec3(1.0, 0.48, 0.05), smoothstep(lip + 0.05, lip - 0.02, d)); }
        diffuseColor.rgb = qc;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = diffuseColor.rgb * 0.36;');
  };
  mat.customProgramCacheKey = () => 'ae-queso-1';
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  // bubbles that swell and pop, chips and jalapeños that ride the waves, blobs that fly when somebody goes in: a draw each
  const std = (color, em = 0, k = 0.5, r = 0.3) => keep(new THREE.MeshStandardMaterial({ color, emissive: em, emissiveIntensity: k, roughness: r })), O = new THREE.Object3D();
  const inst = (g, m, n) => { const x = new THREE.InstancedMesh(keep(g), m, n); x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(x); return x; };
  const NB = 18, blub = inst(new THREE.SphereGeometry(0.16, 10, 7), std(0xffa628, 0xff6a00, 0.45, 0.2), NB), rndX = () => (Math.random() * 2 - 1) * HXQ, rndZ = () => -HZQ + 0.2 + Math.random() * (HZQ * 2 - 0.3);
  const bubs = Array.from({ length: NB }, () => ({ x: rndX(), z: rndZ(), t: Math.random(), sp: 0.5 + Math.random() * 0.7, r: 0.6 + Math.random() * 1.2 }));
  const chip = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 3), hoop = mergeGeometries([new THREE.TorusGeometry(0.17, 0.05, 6, 14).rotateX(PI / 2), new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12).toNonIndexed()].map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
  const float = (n, off) => Array.from({ length: n }, (_, i) => ({ x: -HXQ + 0.8 + (i + 0.5 + (Math.random() - 0.5) * 0.7) / n * (HXQ * 2 - 1.6), z: off - Math.random() * 1.9, a: Math.random() * 7, r: Math.random() * 7, s: 0.75 + Math.random() * 0.5 }));
  const CH = float(chips, 1.35), RI = float(rings, 1.3), cm = inst(chip, std(0xffc85a, 0x8a4a00, 0.35, 0.8), chips), rm = inst(hoop, std(0x5fae3a, 0x1f5a10, 0.4, 0.4), rings);
  const ND = 44, dm = inst(new THREE.SphereGeometry(0.13, 8, 6), std(0xffa020, 0xff6000, 0.45, 0.25), ND), drops = Array.from({ length: ND }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s: 0 })); let di = 0, live = 0;
  O.scale.setScalar(0); O.updateMatrix(); for (let i = 0; i < ND; i++) dm.setMatrixAt(i, O.matrix);
  const raft = new THREE.Mesh(chip, cm.material); raft.scale.setScalar(0); scene.add(raft); // the last one dry rides a chip
  return {
    mesh, raft,
    splash(x, y, z, n, up) { for (let i = 0; i < n; i++) { const d = drops[di]; di = (di + 1) % ND; const a = Math.random() * 7, v = 0.6 + Math.random() * 1.9; d.x = x; d.y = y + 0.1; d.z = z; d.vx = Math.cos(a) * v; d.vz = Math.sin(a) * v * 0.6; d.vy = up * (0.5 + Math.random() * 0.7); d.s = 0.6 + Math.random(); } live = 2; },
    update(dt, t, h, k) {
      uT.value = t; uH.value = h; uK.value = k;
      for (let i = 0; i < NB; i++) { const b = bubs[i]; b.t += dt * b.sp * k; if (b.t >= 1) { b.t = 0; b.x = rndX(); b.z = rndZ(); b.r = 0.6 + Math.random() * 1.2; } const s = Math.sin(b.t * PI) * b.r * (b.t > 0.9 ? 1.6 - (b.t - 0.9) * 16 : 1); O.position.set(b.x, h + waveAt(b.x, b.z, t, k), b.z); O.rotation.set(0, 0, 0); O.scale.set(s, s * 0.7, s); O.updateMatrix(); blub.setMatrixAt(i, O.matrix); }
      for (const [L, m, lift] of [[CH, cm, 0.07], [RI, rm, 0.04]]) { for (let i = 0; i < L.length; i++) { const c = L[i], y = waveAt(c.x, c.z, t, k); O.position.set(c.x + Math.sin(t * 0.3 + c.r) * 0.3, h + y + lift, c.z); O.rotation.set(0.32 + Math.sin(t * 1.4 + c.r) * 0.14, c.a + t * 0.1, Math.cos(t * 1.1 + c.r) * 0.16, 'XYZ'); O.scale.setScalar(c.s); O.updateMatrix(); m.setMatrixAt(i, O.matrix); } m.instanceMatrix.needsUpdate = true; }
      if (live > 0) { live -= dt; for (let i = 0; i < ND; i++) { const d = drops[i]; if (d.s <= 0) continue; d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.vy < 0 && d.y < h - 0.1 || live <= 0) d.s = 0; O.position.set(d.x, d.y, d.z); O.rotation.set(0, 0, 0); O.scale.setScalar(d.s); O.updateMatrix(); dm.setMatrixAt(i, O.matrix); } dm.instanceMatrix.needsUpdate = true; }
      blub.instanceMatrix.needsUpdate = true;
    },
  };
}
