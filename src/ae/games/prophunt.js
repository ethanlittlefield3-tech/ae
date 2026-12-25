// ---------- PROP HUNT: Uncle Dale's cabin wall, one rifle, and a lot of friends pretending to be a mounted fish ----------
// The TV shows one flat, painted wall (the same wall every round, every night). Each round one player holds the rifle.
// HIDE (30 s): the hunter turns their back on the TV. Everyone else steers a thing on the wall with the stick, SWAPs it
//   for another kind of thing (the kind nearest to it first), and LOCKs IN when it blends in (all locked in: the hide ends early).
// HUNT (30 s): the hunter turns round and steers a sniper scope with the stick: FIRE. Shots are few (hiders + 2).
//   A miss shatters whatever was there. Nothing on the wall ever moves by itself: a hidden thing holds still until its
//   player creeps (slowly, and only with a stick pushed well over) or TAUNTs (your thing shakes and squeaks: +2 points,
//   three a round). Shot? You fall out of the wall as a ghost: HAUNT shakes something real near the scope, and if the
//   hunter shoots it within 3 seconds, that's +2 for you. So a thing that shakes is a show-off or a ghost's trick.
// LIGHTS OUT: once, halfway through the hunt, the room goes dark for a moment. The rifle and the clock stop, and whoever
//   is still hidden can run for it.
// The rifle goes round until everyone has had it. Points: a hit 3, clearing the wall 4, surviving 4, a taunt 2.
// 2D on purpose: every thing on the wall is a flat painted sprite from one atlas; all the wall's things are ONE
// instanced draw (a per-instance rectangle of the atlas), the hiders another, so a busy wall costs a handful of draws.
// The scope is a second, zoomed render of the same scene into a small target, shown on a disc.
import * as THREE from 'three';
import { randomSpec } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, WW = 32, WH = 18, X0 = -16, X1 = 16, FLOOR = 1.3, PAD = 0.14, BAND_T = 1.55, BAND_B = 1.15, TAG_TOP = WH - 0.35;
const CH = 1.05, HSPEED = 7.5, CREEP = 0.8, CREEP_AT = 0.45, RUN = 5, DARK = 2.8, AIM = 12, RS = 2.6, ZOOM = 2.4, CELL = 320, COLS = 5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.ceil(s) % 60)).padStart(2, '0')}`;

// ----- the kinds of thing on a cabin wall. hang: anywhere on the wall; sit: on a shelf, the mantel, the sill or the floor -----
const KINDS = [
  { id: 'deer', name: 'DEER HEAD', w: 3.0, h: 2.7, hang: 1, snd: 'wood', chip: ['#b37a44', '#efe3c4', '#5b3620'] },
  { id: 'fish', name: 'SINGING BASS', w: 2.8, h: 1.2, hang: 1, snd: 'wood', chip: ['#5f9a3a', '#6e4326', '#d8e6a0'] },
  { id: 'antlers', name: 'ANTLERS', w: 2.2, h: 1.3, hang: 1, snd: 'wood', chip: ['#efe3c4', '#5b3620'] },
  { id: 'clock', name: 'CLOCK', w: 1.4, h: 1.4, hang: 1, snd: 'glass', chip: ['#7a4a26', '#f3ead2'] },
  { id: 'frame', name: 'PAINTING', w: 1.4, h: 1.7, hang: 1, snd: 'glass', chip: ['#c9952f', '#8fc3e0', '#5d7a5a'] },
  { id: 'dart', name: 'DARTBOARD', w: 1.5, h: 1.5, hang: 1, snd: 'wood', chip: ['#1d130b', '#f0e2bb', '#c23a2c', '#2f8a4a'] },
  { id: 'sign', name: 'NEON SIGN', w: 2.6, h: 1.1, hang: 1, snd: 'glass', chip: ['#ff4fd8', '#5ad8ff', '#2a1a2e'] },
  { id: 'shoe', name: 'SNOWSHOE', w: 0.9, h: 2.0, hang: 1, snd: 'wood', chip: ['#e9d3a8', '#7a4a22'] },
  { id: 'skull', name: 'COW SKULL', w: 1.8, h: 1.3, hang: 1, snd: 'wood', chip: ['#efe6cf', '#d8c9a0'] },
  { id: 'plate', name: 'LICENSE PLATE', w: 1.6, h: 0.8, hang: 1, snd: 'metal', chip: ['#f2e6b8', '#1f4e8a'] },
  { id: 'bottle', name: 'BOTTLE', w: 0.45, h: 1.3, sit: 1, snd: 'glass', chip: ['#2f7a3f', '#f0e2bb'] },
  { id: 'jug', name: 'MOONSHINE JUG', w: 0.95, h: 1.05, sit: 1, snd: 'glass', chip: ['#c9a47a', '#f1dcb9'] },
  { id: 'can', name: 'BEER CAN', w: 0.42, h: 0.62, sit: 1, snd: 'metal', chip: ['#c8302a', '#d9d9d9'] },
  { id: 'duck', name: 'DUCK DECOY', w: 1.3, h: 0.85, sit: 1, snd: 'wood', chip: ['#7a5232', '#2f7a4a', '#e0a020'] },
  { id: 'mug', name: 'BEER MUG', w: 0.62, h: 0.62, sit: 1, snd: 'glass', chip: ['#e8b33a', '#ffffff'] },
  { id: 'lantern', name: 'LANTERN', w: 0.75, h: 1.2, sit: 1, snd: 'metal', chip: ['#3a3a3a', '#ffd36a'] },
  { id: 'boot', name: 'OLD BOOT', w: 0.95, h: 1.0, sit: 1, snd: 'wood', chip: ['#7a4a26', '#2a1a10'] },
  { id: 'jar', name: 'PICKLED EGGS', w: 0.55, h: 0.75, sit: 1, snd: 'glass', chip: ['#b9d98a', '#c9a227', '#f3ead2'] },
];
const KI = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));
// ----- the wall: the same every time. Surfaces things can sit on (the floor first), and the decor that lives here -----
const SURF = [
  { x0: X0 + 0.3, x1: X1 - 0.3, y: FLOOR }, { x0: -15.2, x1: -8.2, y: 5.0 }, { x0: -14.6, x1: -9.0, y: 9.6 }, { x0: -3.9, x1: 3.9, y: 8.15 },
  { x0: 8.6, x1: 15.2, y: 4.6 }, { x0: 11.2, x1: 15.4, y: 9.0 }, { x0: -14.0, x1: -4.0, y: 14.4 }, { x0: 10.6, x1: 15.2, y: 15.6 }, { x0: 6.0, x1: 10.5, y: 8.4, sill: 1 },
];
const HANG = [['deer', 0, 11.6], ['fish', -11.8, 12.2], ['antlers', -6.2, 11.8], ['clock', -6.0, 6.8], ['frame', -7.0, 9.4], ['dart', 4.6, 9.9], ['sign', 7.0, 15.3],
  ['shoe', 4.9, 6.2], ['shoe', 5.8, 6.2], ['skull', 13.6, 12.0], ['plate', -11.0, 3.4], ['plate', 12.0, 2.95], ['frame', 14.6, 6.9], ['antlers', 8.3, 7.4], ['clock', -13.6, 7.3], ['fish', -2.0, 16.4]];
const SIT = [ // [surface, kind, x]
  [1, 'bottle', -14.6], [1, 'bottle', -14.0], [1, 'jug', -13.0], [1, 'can', -12.1], [1, 'can', -11.6], [1, 'mug', -10.9], [1, 'jar', -10.1], [1, 'bottle', -9.3], [1, 'lantern', -8.7],
  [2, 'duck', -13.7], [2, 'jar', -12.6], [2, 'jar', -12.0], [2, 'lantern', -10.8], [2, 'bottle', -9.7],
  [3, 'lantern', -3.2], [3, 'bottle', -2.4], [3, 'can', -1.8], [3, 'duck', 0.1], [3, 'mug', 1.7], [3, 'jug', 2.6], [3, 'bottle', 3.4],
  [4, 'jug', 9.3], [4, 'can', 10.2], [4, 'can', 10.65], [4, 'can', 11.1], [4, 'bottle', 11.8], [4, 'mug', 12.6], [4, 'jar', 13.4], [4, 'duck', 14.5],
  [5, 'bottle', 11.7], [5, 'bottle', 12.3], [5, 'lantern', 13.3], [5, 'mug', 14.2], [5, 'can', 14.9],
  [6, 'duck', -13.2], [6, 'jug', -11.8], [6, 'bottle', -10.6], [6, 'jar', -9.8], [6, 'can', -9.2], [6, 'boot', -8.1], [6, 'mug', -7.0], [6, 'lantern', -5.2],
  [7, 'jar', 11.2], [7, 'bottle', 12.0], [7, 'duck', 13.2], [7, 'can', 14.4],
  [8, 'can', 7.0], [8, 'jar', 9.6],
  [0, 'boot', -14.8], [0, 'boot', -14.0], [0, 'jug', -12.4], [0, 'duck', -9.5], [0, 'lantern', -6.0], [0, 'can', -4.6], [0, 'jug', 3.9], [0, 'boot', 6.5], [0, 'can', 7.6], [0, 'bottle', 9.0], [0, 'duck', 13.5], [0, 'jar', 15.2],
];
const DECOR = [...HANG.map(([k, x, y]) => ({ k: KI[k], x, y })), ...SIT.map(([s, k, x]) => ({ k: KI[k], x, y: SURF[s].y + KINDS[KI[k]].h / 2 }))];
// the highest surface at or below a bottom height, under x (the floor if nothing else)
function surfUnder(x, by, w) { let best = SURF[0]; for (const s of SURF) if (s.y <= by + 0.35 && s.y > best.y && x >= s.x0 + w * 0.3 && x <= s.x1 - w * 0.3) best = s; return best; }

const SAY = {
  hit: (h, p, k) => [`${h} SHOT ${p}`, `${p} WAS THE ${k}`, `${p} IS OFF THE WALL`, `NICE SHOT ${h}`, `${p} HELD STILL. NOT STILL ENOUGH`],
  miss: k => [`THAT WAS A REAL ${k}`, `RIP ${k}`, `UNCLE DALE LOVED THAT ${k}`, `JUST A ${k}`],
  framed: (g, k) => [`GHOST ${g} FRAMED THE ${k}`, `${g} HAUNTED THAT ${k}`, `GOTCHA. LOVE, ${g}`],
  clear: h => [`${h} CLEARED THE WALL`, `NOBODY HIDES FROM ${h}`, `${h} IS UNCLE DALE NOW`],
  none: h => [`${h} HIT NOTHING`, `${h} NEEDS GLASSES`, `THE WALL WINS`],
};

// ================= the drawings: one atlas of flat painted things (cached for the whole night) =================
let ART = null;
function art() {
  if (ART) return ART;
  const AW = COLS * CELL, AH = Math.ceil(KINDS.length / COLS) * CELL;
  const spr = document.createElement('canvas'); spr.width = AW; spr.height = AH; const x = spr.getContext('2d');
  const OUT = '#1d130b', rect = [];
  for (let i = 0; i < KINDS.length; i++) {
    const K = KINDS[i], bw = K.w + PAD * 2, bh = K.h + PAD * 2, s = (CELL - 24) / Math.max(bw, bh), pw = bw * s, ph = bh * s;
    const left = (i % COLS) * CELL + (CELL - pw) / 2, top = Math.floor(i / COLS) * CELL + (CELL - ph) / 2;
    rect.push({ left, top, pw, ph, s, cx: (i % COLS) * CELL, cy: Math.floor(i / COLS) * CELL });
    x.save(); x.translate(left + PAD * s, top + PAD * s); x.scale(s, s); x.lineJoin = 'round'; x.lineCap = 'round';
    paint(x, K.id, OUT); x.restore();
  }
  // a soft drop shadow under every thing (painted in: things and hiders look exactly alike)
  const dark = document.createElement('canvas'); dark.width = AW; dark.height = AH; { const d = dark.getContext('2d'); d.drawImage(spr, 0, 0); d.globalCompositeOperation = 'source-in'; d.fillStyle = 'rgba(15,8,3,.38)'; d.fillRect(0, 0, AW, AH); }
  const main = document.createElement('canvas'); main.width = AW; main.height = AH; const m = main.getContext('2d');
  const sil = document.createElement('canvas'); sil.width = AW; sil.height = AH; const g = sil.getContext('2d');
  rect.forEach(r => {
    for (const [c, ox, oy] of [[m, 0.05 * r.s, 0.08 * r.s]]) { c.save(); c.beginPath(); c.rect(r.cx, r.cy, CELL, CELL); c.clip(); c.drawImage(dark, ox, oy); c.restore(); }
    m.save(); m.beginPath(); m.rect(r.cx, r.cy, CELL, CELL); m.clip(); m.drawImage(spr, 0, 0); m.restore();
    const R = 0.11 * r.s; g.save(); g.beginPath(); g.rect(r.cx, r.cy, CELL, CELL); g.clip(); for (let a = 0; a < 16; a++) g.drawImage(spr, Math.cos(a / 16 * PI * 2) * R, Math.sin(a / 16 * PI * 2) * R); g.restore();
  });
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, AW, AH);
  const uv = rect.map(r => [r.left / AW, 1 - (r.top + r.ph) / AH, r.pw / AW, r.ph / AH]);
  ART = { main, sil, uv, wall: wallCanvas(), hole: holeCanvas(), ring: ringCanvas(), glow: glowCanvas(), flame: flameCanvas() };
  return ART;
}
function paint(x, id, OUT) {
  const sh = (path, fill, lw = 0.055) => { x.beginPath(); path(); x.fillStyle = fill; x.fill(); if (lw) { x.lineWidth = lw; x.strokeStyle = OUT; x.stroke(); } };
  const el = (cx, cy, rx, ry, r = 0) => () => x.ellipse(cx, cy, rx, ry, r, 0, PI * 2);
  const ci = (cx, cy, r) => el(cx, cy, r, r);
  const rr = (a, b, w, h, r) => () => x.roundRect(a, b, w, h, r);
  const po = p => () => { x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); };
  const sticks = (lines, col, lw) => { for (const [c, w] of [[OUT, lw + 0.08], [col, lw]]) for (const p of lines) { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.strokeStyle = c; x.lineWidth = w; x.stroke(); } };
  const mir = (lines, W) => [...lines, ...lines.map(p => p.map((v, i) => i % 2 ? v : W - v))];
  const eye = (cx, cy, r) => { sh(ci(cx, cy, r), OUT, 0); sh(ci(cx - r * 0.3, cy - r * 0.35, r * 0.32), '#fff', 0); };
  const text = (t, cx, cy, size, fill, stroke, lw = 0) => { x.font = `900 ${size}px Oxanium, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.strokeText(t, cx, cy); } x.fillStyle = fill; x.fillText(t, cx, cy); };
  switch (id) {
    case 'deer':
      sh(rr(0.95, 2.0, 1.1, 0.62, 0.18), '#5b3620'); sh(rr(1.08, 2.1, 0.84, 0.4, 0.12), '#6e4326', 0);
      sh(po([1.12, 2.15, 1.88, 2.15, 1.78, 1.45, 1.22, 1.45]), '#9a6235');
      sticks(mir([[1.28, 0.98, 0.95, 0.62, 0.55, 0.42, 0.22, 0.18], [0.95, 0.62, 0.9, 0.18], [0.55, 0.42, 0.42, 0.05], [0.75, 0.52, 0.58, 0.66]], 3.0), '#efe3c4', 0.13);
      sh(el(1.0, 1.08, 0.3, 0.12, -0.35), '#a86d3c'); sh(el(2.0, 1.08, 0.3, 0.12, 0.35), '#a86d3c');
      sh(el(1.02, 1.08, 0.16, 0.05, -0.35), '#e6a58a', 0); sh(el(1.98, 1.08, 0.16, 0.05, 0.35), '#e6a58a', 0);
      sh(el(1.5, 1.3, 0.43, 0.52), '#b37a44'); sh(el(1.5, 1.08, 0.12, 0.2), '#c99460', 0);
      sh(el(1.5, 1.72, 0.27, 0.22), '#e2c196'); sh(el(1.5, 1.83, 0.13, 0.08), OUT, 0);
      eye(1.3, 1.22, 0.075); eye(1.7, 1.22, 0.075); break;
    case 'fish':
      sh(rr(0.06, 0.1, 2.68, 1.0, 0.45), '#6e4326'); sh(rr(0.16, 0.2, 2.48, 0.8, 0.38), '#7d4d2c', 0);
      sh(ci(0.32, 0.6, 0.05), '#d8c39a', 0.03); sh(ci(2.48, 0.6, 0.05), '#d8c39a', 0.03);
      sh(po([0.62, 0.6, 0.3, 0.3, 0.34, 0.9]), '#4f7d31'); sh(po([1.05, 0.36, 1.25, 0.16, 1.62, 0.2, 1.75, 0.38]), '#3f6a27');
      sh(el(1.4, 0.6, 0.92, 0.3), '#5f9a3a'); sh(el(1.45, 0.71, 0.7, 0.13), '#d8e6a0', 0);
      for (const [a, b] of [[1.0, 0.5], [1.3, 0.47], [1.6, 0.5], [1.15, 0.6], [1.45, 0.58]]) sh(el(a, b, 0.09, 0.05), '#3f6a27', 0);
      sh(po([2.33, 0.5, 2.12, 0.62, 2.33, 0.72]), '#7a1f1f', 0.04); sh(ci(2.02, 0.5, 0.08), '#fff', 0.03); eye(2.03, 0.5, 0.045); break;
    case 'antlers':
      sticks(mir([[0.95, 0.88, 0.6, 0.6, 0.25, 0.42, 0.08, 0.12], [0.6, 0.6, 0.55, 0.15], [0.25, 0.42, 0.32, 0.08], [0.78, 0.74, 0.7, 0.4]], 2.2), '#efe3c4', 0.12);
      sh(el(1.1, 1.0, 0.4, 0.24), '#5b3620'); sh(el(1.1, 0.9, 0.24, 0.14), '#e8dcbf'); break;
    case 'clock':
      sh(ci(0.7, 0.7, 0.66), '#7a4a26'); sh(ci(0.7, 0.7, 0.52), '#f3ead2');
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, r0 = i % 3 ? 0.44 : 0.38; x.beginPath(); x.moveTo(0.7 + Math.cos(a) * r0, 0.7 + Math.sin(a) * r0); x.lineTo(0.7 + Math.cos(a) * 0.49, 0.7 + Math.sin(a) * 0.49); x.strokeStyle = OUT; x.lineWidth = i % 3 ? 0.03 : 0.06; x.stroke(); }
      sticks([[0.7, 0.7, 0.7, 0.34], [0.7, 0.7, 0.96, 0.78]], OUT, 0.02); sh(ci(0.7, 0.7, 0.05), '#c23a2c', 0.02); break;
    case 'frame':
      sh(rr(0.02, 0.02, 1.36, 1.66, 0.06), '#c9952f'); sh(rr(0.11, 0.11, 1.18, 1.48, 0.03), '#a87a22', 0);
      sh(rr(0.18, 0.18, 1.04, 1.34, 0.02), '#8fc3e0'); sh(ci(0.95, 0.42, 0.11), '#ffd25a', 0);
      sh(po([0.18, 1.12, 0.5, 0.62, 0.72, 0.92, 0.96, 0.55, 1.22, 1.02, 1.22, 1.52, 0.18, 1.52]), '#5d7a5a', 0);
      sh(po([0.43, 0.73, 0.5, 0.62, 0.57, 0.72]), '#fff', 0); sh(po([0.88, 0.67, 0.96, 0.55, 1.04, 0.67]), '#fff', 0);
      sh(po([0.18, 1.3, 1.22, 1.24, 1.22, 1.52, 0.18, 1.52]), '#3e5a3a', 0); break;
    case 'dart':
      for (const [r, c] of [[0.72, OUT], [0.6, '#f0e2bb'], [0.48, '#c23a2c'], [0.36, '#f0e2bb'], [0.24, '#2f8a4a'], [0.1, '#c23a2c']]) sh(ci(0.75, 0.75, r), c, r === 0.72 ? 0.055 : 0);
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; x.beginPath(); x.moveTo(0.75 + Math.cos(a) * 0.1, 0.75 + Math.sin(a) * 0.1); x.lineTo(0.75 + Math.cos(a) * 0.6, 0.75 + Math.sin(a) * 0.6); x.strokeStyle = '#1d130b88'; x.lineWidth = 0.02; x.stroke(); }
      sticks([[0.92, 0.6, 1.3, 0.22]], '#9aa0a6', 0.04); sh(po([1.24, 0.2, 1.42, 0.06, 1.4, 0.3]), '#ff8a1f', 0.03); break;
    case 'sign':
      sh(rr(0.05, 0.05, 2.5, 1.0, 0.16), '#2a1a2e'); x.save(); x.shadowColor = '#5ad8ff'; x.shadowBlur = 14; x.beginPath(); x.roundRect(0.16, 0.16, 2.28, 0.78, 0.1); x.strokeStyle = '#9ff0ff'; x.lineWidth = 0.04; x.stroke(); x.restore();
      x.save(); x.shadowColor = '#ff4fd8'; x.shadowBlur = 18; text('COLD BEER', 1.3, 0.56, 0.42, '#ffd6f5', '#ff4fd8', 0.05); x.restore(); break;
    case 'shoe':
      x.save(); x.beginPath(); x.ellipse(0.45, 0.72, 0.39, 0.66, 0, 0, PI * 2); x.moveTo(0.2, 1.2); x.lineTo(0.45, 1.95); x.lineTo(0.7, 1.2); x.fillStyle = '#e9d3a8'; x.fill(); x.clip();
      x.strokeStyle = '#8a5a2b'; x.lineWidth = 0.025; for (let i = -2; i < 3; i += 0.25) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 1.2, 2); x.moveTo(i + 1.2, 0); x.lineTo(i, 2); x.stroke(); } x.restore();
      x.beginPath(); x.ellipse(0.45, 0.72, 0.39, 0.66, 0, 0, PI * 2); x.moveTo(0.2, 1.24); x.lineTo(0.45, 1.95); x.lineTo(0.7, 1.24); x.lineWidth = 0.15; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 0.08; x.strokeStyle = '#7a4a22'; x.stroke();
      sh(rr(0.2, 0.6, 0.5, 0.14, 0.04), '#5b3620', 0.03); break;
    case 'skull':
      sticks(mir([[0.58, 0.42, 0.3, 0.36, 0.12, 0.14, 0.06, 0.04]], 1.8), '#d8c9a0', 0.15);
      sh(el(0.9, 0.5, 0.4, 0.32), '#efe6cf'); sh(rr(0.66, 0.55, 0.48, 0.66, 0.2), '#efe6cf'); sh(el(0.9, 0.55, 0.32, 0.2), '#efe6cf', 0);
      sh(el(0.74, 0.56, 0.1, 0.08), '#2a1d12', 0); sh(el(1.06, 0.56, 0.1, 0.08), '#2a1d12', 0); sh(el(0.82, 1.08, 0.04, 0.06), '#2a1d12', 0); sh(el(0.98, 1.08, 0.04, 0.06), '#2a1d12', 0);
      x.beginPath(); x.moveTo(0.9, 0.3); x.lineTo(0.85, 0.4); x.lineTo(0.93, 0.46); x.strokeStyle = '#b8a888'; x.lineWidth = 0.025; x.stroke(); break;
    case 'plate':
      sh(rr(0.04, 0.04, 1.52, 0.72, 0.08), '#f2e6b8'); x.beginPath(); x.roundRect(0.1, 0.1, 1.4, 0.6, 0.05); x.strokeStyle = '#1f4e8a'; x.lineWidth = 0.035; x.stroke();
      text('BACKWOODS', 0.8, 0.2, 0.1, '#c23a2c'); text('MOONSHN', 0.8, 0.47, 0.3, '#1f4e8a'); sh(ci(0.24, 0.2, 0.03), '#888', 0); sh(ci(1.36, 0.2, 0.03), '#888', 0); break;
    case 'bottle':
      sh(() => { x.moveTo(0.16, 0.12); x.lineTo(0.29, 0.12); x.lineTo(0.29, 0.42); x.quadraticCurveTo(0.41, 0.48, 0.41, 0.62); x.lineTo(0.41, 1.22); x.quadraticCurveTo(0.41, 1.28, 0.35, 1.28); x.lineTo(0.1, 1.28); x.quadraticCurveTo(0.04, 1.28, 0.04, 1.22); x.lineTo(0.04, 0.62); x.quadraticCurveTo(0.04, 0.48, 0.16, 0.42); x.closePath(); }, '#2f7a3f');
      sh(rr(0.13, 0.02, 0.19, 0.12, 0.03), '#c9a227', 0.04); sh(rr(0.06, 0.78, 0.33, 0.3, 0.02), '#f0e2bb', 0.03); sh(rr(0.11, 0.86, 0.23, 0.06, 0.01), '#c23a2c', 0);
      x.beginPath(); x.moveTo(0.1, 0.65); x.lineTo(0.1, 0.74); x.strokeStyle = '#ffffff88'; x.lineWidth = 0.04; x.stroke(); break;
    case 'jug':
      x.beginPath(); x.arc(0.82, 0.45, 0.16, -PI * 0.6, PI * 0.5); x.lineWidth = 0.13; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 0.07; x.strokeStyle = '#c9a47a'; x.stroke();
      sh(rr(0.33, 0.06, 0.28, 0.26, 0.05), '#a8865c'); sh(el(0.47, 0.64, 0.43, 0.39), '#c9a47a'); sh(el(0.47, 0.42, 0.34, 0.12), '#f1dcb9', 0);
      sh(rr(0.31, 0.02, 0.32, 0.08, 0.03), '#6b4a2a', 0.03); text('XXX', 0.47, 0.72, 0.24, '#5a2a14'); break;
    case 'can':
      sh(rr(0.03, 0.05, 0.36, 0.55, 0.05), '#c8302a'); sh(rr(0.05, 0.05, 0.32, 0.07, 0.03), '#d9d9d9', 0); sh(rr(0.05, 0.53, 0.32, 0.06, 0.03), '#d9d9d9', 0);
      sh(rr(0.03, 0.26, 0.36, 0.12, 0), '#fff', 0); sh(rr(0.08, 0.29, 0.26, 0.06, 0), '#1f4e8a', 0); break;
    case 'duck':
      sh(po([0.1, 0.42, 0.04, 0.3, 0.32, 0.46]), '#5e3e22'); sh(el(0.62, 0.58, 0.56, 0.24), '#7a5232'); sh(el(0.6, 0.5, 0.3, 0.1), '#a87a50', 0);
      sh(po([0.18, 0.74, 1.08, 0.74, 1.0, 0.82, 0.26, 0.82]), '#3a2614', 0.035);
      sh(rr(0.88, 0.36, 0.2, 0.16, 0.04), '#f3ead2', 0); sh(ci(1.02, 0.27, 0.17), '#2f7a4a'); sh(po([1.15, 0.27, 1.32, 0.31, 1.15, 0.36]), '#e0a020', 0.035); eye(1.04, 0.23, 0.035); break;
    case 'mug':
      x.beginPath(); x.arc(0.46, 0.36, 0.12, -PI / 2, PI / 2); x.lineWidth = 0.12; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 0.06; x.strokeStyle = '#d8e8ee'; x.stroke();
      sh(rr(0.04, 0.12, 0.42, 0.48, 0.05), '#e8b33a'); sh(rr(0.08, 0.2, 0.06, 0.34, 0.03), '#fff2c8', 0);
      sh(() => { x.arc(0.12, 0.13, 0.09, PI, 0); x.arc(0.25, 0.1, 0.1, PI, 0); x.arc(0.38, 0.13, 0.09, PI, 0); x.lineTo(0.46, 0.18); x.lineTo(0.04, 0.18); x.closePath(); }, '#fff'); break;
    case 'lantern':
      x.beginPath(); x.arc(0.375, 0.24, 0.22, PI, 0); x.lineWidth = 0.09; x.strokeStyle = OUT; x.stroke(); x.lineWidth = 0.04; x.strokeStyle = '#5a5a5a'; x.stroke();
      x.save(); x.shadowColor = '#ffb84a'; x.shadowBlur = 22; sh(rr(0.15, 0.32, 0.45, 0.6, 0.1), '#ffd36a'); x.restore();
      sh(el(0.375, 0.66, 0.08, 0.14), '#fff6d0', 0);
      sh(po([0.1, 0.33, 0.65, 0.33, 0.55, 0.22, 0.2, 0.22]), '#3a3a3a', 0.04); sh(rr(0.08, 0.9, 0.59, 0.26, 0.06), '#3a3a3a', 0.04);
      sticks([[0.25, 0.34, 0.25, 0.9], [0.5, 0.34, 0.5, 0.9]], '#3a3a3a', 0.02); break;
    case 'boot':
      sh(rr(0.12, 0.05, 0.42, 0.62, 0.06), '#7a4a26'); sh(po([0.12, 0.6, 0.54, 0.6, 0.62, 0.7, 0.88, 0.76, 0.91, 0.96, 0.08, 0.96]), '#6a3f20');
      sh(rr(0.07, 0.9, 0.85, 0.08, 0.02), '#2a1a10', 0.03); sticks([[0.2, 0.2, 0.46, 0.26], [0.2, 0.33, 0.46, 0.39], [0.2, 0.46, 0.46, 0.52]], '#d8c39a', 0.02);
      sh(rr(0.1, 0.03, 0.46, 0.08, 0.02), '#5b3620', 0.03); break;
    case 'jar':
      sh(rr(0.04, 0.14, 0.47, 0.58, 0.1), '#b9d98a'); for (const [a, b] of [[0.17, 0.36], [0.36, 0.33], [0.26, 0.5], [0.16, 0.6], [0.39, 0.57]]) sh(el(a, b, 0.09, 0.075), '#f3ead2', 0.02);
      sh(rr(0.07, 0.03, 0.41, 0.13, 0.03), '#c9a227', 0.04); x.beginPath(); x.moveTo(0.1, 0.25); x.lineTo(0.1, 0.6); x.strokeStyle = '#ffffff66'; x.lineWidth = 0.035; x.stroke(); break;
  }
}
const W2C = 64, VX0 = -20, VX1 = 20, VY0 = -1.3, VY1 = 19.7; // the painting: pixels per unit, and how far it goes past the wall things hang on (the corner posts, the ceiling beam and the floor lie behind the HUD's two bands)
function wallCanvas() {
  const c = document.createElement('canvas'); c.width = Math.round((VX1 - VX0) * W2C); c.height = Math.round((VY1 - VY0) * W2C); const x = c.getContext('2d'), r = rng(20261215);
  const X = v => (v - VX0) * W2C, Y = v => (VY1 - v) * W2C;
  // logs, one on top of the other, with chinking between
  x.fillStyle = '#d6c49a'; x.fillRect(0, 0, c.width, c.height);
  for (let y = FLOOR, i = 0; y < VY1; y += 0.92, i++) {
    const g = x.createLinearGradient(0, Y(y + 0.86), 0, Y(y)); g.addColorStop(0, '#9a6538'); g.addColorStop(0.35, '#8a5630'); g.addColorStop(1, '#4e2e18');
    x.fillStyle = g; x.beginPath(); x.roundRect(-20, Y(y + 0.86), c.width + 40, 0.86 * W2C, 26); x.fill();
    x.strokeStyle = '#3a2112'; x.lineWidth = 2; for (let k = 0; k < 7; k++) { const a = r() * c.width, l = 60 + r() * 220, yy = Y(y + 0.18 + r() * 0.55); x.globalAlpha = 0.35; x.beginPath(); x.moveTo(a, yy); x.lineTo(a + l, yy + (r() - 0.5) * 4); x.stroke(); }
    x.globalAlpha = 1; for (let k = 0; k < 2; k++) { const a = r() * c.width, yy = Y(y + 0.25 + r() * 0.4); x.fillStyle = '#4a2a16'; x.beginPath(); x.ellipse(a, yy, 9 + r() * 7, 6 + r() * 4, 0, 0, PI * 2); x.fill(); x.strokeStyle = '#6b3d20'; x.lineWidth = 2; x.beginPath(); x.ellipse(a, yy, 15 + r() * 6, 9 + r() * 3, 0, 0, PI * 2); x.stroke(); }
  }
  // the floor and the baseboard
  x.fillStyle = '#4a2f1c'; x.fillRect(0, Y(FLOOR), c.width, c.height - Y(FLOOR));
  x.strokeStyle = '#2e1c10'; x.lineWidth = 3; for (let a = 0; a < c.width; a += 150 + r() * 80) { x.beginPath(); x.moveTo(a, Y(FLOOR)); x.lineTo(a + (a - c.width / 2) * 0.14, c.height); x.stroke(); }
  for (let yy = Y(FLOOR) + 26; yy < c.height; yy += 26) { x.globalAlpha = 0.4; x.beginPath(); x.moveTo(0, yy); x.lineTo(c.width, yy); x.stroke(); } x.globalAlpha = 1;
  x.fillStyle = '#2e1c10'; x.fillRect(0, Y(FLOOR + 0.16), c.width, 0.16 * W2C);
  // the stone fireplace and chimney
  const stones = (a0, a1, b0, b1) => {
    x.fillStyle = '#3e3a35'; x.fillRect(X(a0), Y(b1), (a1 - a0) * W2C, (b1 - b0) * W2C);
    for (let yy = b0; yy < b1; yy += 0.55) for (let xx = a0 + (Math.round(yy / 0.55) % 2) * 0.35; xx < a1; xx += 0.62 + r() * 0.3) {
      const w = Math.min(0.55 + r() * 0.35, a1 - xx), h = Math.min(0.5, b1 - yy); if (w < 0.15) continue;
      x.fillStyle = ['#8a8680', '#9c968c', '#77736e', '#a39d92', '#6e6a64'][Math.floor(r() * 5)]; x.beginPath(); x.roundRect(X(xx) + 2, Y(yy + h) + 2, w * W2C - 4, h * W2C - 4, 9); x.fill();
      x.fillStyle = '#ffffff14'; x.beginPath(); x.roundRect(X(xx) + 5, Y(yy + h) + 4, w * W2C - 12, h * W2C * 0.35, 6); x.fill();
    }
  };
  stones(-2.3, 2.3, 8.0, VY1); stones(-3.3, 3.3, FLOOR, 7.75);
  x.fillStyle = '#140905'; x.beginPath(); x.moveTo(X(-1.9), Y(FLOOR)); x.lineTo(X(-1.9), Y(3.5)); x.quadraticCurveTo(X(0), Y(5.3), X(1.9), Y(3.5)); x.lineTo(X(1.9), Y(FLOOR)); x.closePath(); x.fill();
  { const g = x.createRadialGradient(X(0), Y(1.6), 10, X(0), Y(2), 2.6 * W2C); g.addColorStop(0, '#ff9a2a'); g.addColorStop(0.45, '#a8360e88'); g.addColorStop(1, '#14090500'); x.fillStyle = g; x.fill(); }
  x.fillStyle = '#3a2112'; x.beginPath(); x.roundRect(X(-1.3), Y(FLOOR + 0.42), 2.6 * W2C, 0.3 * W2C, 10); x.fill(); x.beginPath(); x.roundRect(X(-1.0), Y(FLOOR + 0.66), 2.0 * W2C, 0.26 * W2C, 10); x.fill();
  // the mantel beam
  x.fillStyle = '#6a3f22'; x.strokeStyle = '#1d130b'; x.lineWidth = 4; x.beginPath(); x.roundRect(X(-3.9), Y(8.15), 7.8 * W2C, 0.45 * W2C, 6); x.fill(); x.stroke();
  x.fillStyle = '#ffffff18'; x.fillRect(X(-3.8), Y(8.15) + 4, 7.6 * W2C, 6);
  // the window: night, the moon, pines
  { const a0 = 6.0, a1 = 10.5, b0 = 8.4, b1 = 13.6;
    const g = x.createLinearGradient(0, Y(b1), 0, Y(b0)); g.addColorStop(0, '#0a1530'); g.addColorStop(1, '#23466e'); x.fillStyle = g; x.fillRect(X(a0), Y(b1), (a1 - a0) * W2C, (b1 - b0) * W2C);
    x.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { x.globalAlpha = 0.3 + r() * 0.7; x.fillRect(X(a0 + r() * (a1 - a0)), Y(b0 + 1.6 + r() * 3.4), 2, 2); } x.globalAlpha = 1;
    x.fillStyle = '#f6efd0'; x.beginPath(); x.arc(X(9.3), Y(12.5), 0.45 * W2C, 0, PI * 2); x.fill(); x.fillStyle = '#0a1530'; x.beginPath(); x.arc(X(9.5), Y(12.62), 0.4 * W2C, 0, PI * 2); x.fill();
    x.fillStyle = '#071224'; for (let i = 0; i < 7; i++) { const px = a0 + 0.2 + i * 0.68 + r() * 0.2, ph = 1.4 + r() * 1.6; x.beginPath(); x.moveTo(X(px - 0.45), Y(b0)); x.lineTo(X(px), Y(b0 + ph)); x.lineTo(X(px + 0.45), Y(b0)); x.fill(); }
    x.fillStyle = '#5a361e'; x.strokeStyle = '#1d130b'; x.lineWidth = 4;
    for (const [p, q, w, h] of [[a0 - 0.25, b0 - 0.1, a1 - a0 + 0.5, 0.25], [a0 - 0.25, b1 - 0.1, a1 - a0 + 0.5, 0.25], [a0 - 0.25, b0, 0.25, b1 - b0], [a1, b0, 0.25, b1 - b0], [(a0 + a1) / 2 - 0.08, b0, 0.16, b1 - b0], [a0, (b0 + b1) / 2 - 0.08, a1 - a0, 0.16]]) { x.beginPath(); x.rect(X(p), Y(q + h), w * W2C, h * W2C); x.fill(); x.stroke(); }
    x.fillStyle = '#6e4326'; x.beginPath(); x.rect(X(a0 - 0.4), Y(b0), (a1 - a0 + 0.8) * W2C, 0.22 * W2C); x.fill(); x.stroke(); }
  // the shelves, with brackets
  for (const s of SURF.slice(1)) {
    if (s.sill || s.y === 8.15) continue;
    for (const bx of [s.x0 + 0.5, s.x1 - 0.5]) { x.fillStyle = '#3e2414'; x.beginPath(); x.moveTo(X(bx - 0.12), Y(s.y - 0.2)); x.lineTo(X(bx + 0.12), Y(s.y - 0.2)); x.lineTo(X(bx + 0.12), Y(s.y - 0.75)); x.closePath(); x.fill(); x.stroke(); }
    x.fillStyle = '#7a4a28'; x.beginPath(); x.roundRect(X(s.x0), Y(s.y), (s.x1 - s.x0) * W2C, 0.24 * W2C, 4); x.fill(); x.stroke();
    x.fillStyle = '#ffffff1c'; x.fillRect(X(s.x0) + 4, Y(s.y) + 3, (s.x1 - s.x0) * W2C - 8, 4);
    x.fillStyle = '#00000030'; x.fillRect(X(s.x0) + 6, Y(s.y - 0.24), (s.x1 - s.x0) * W2C - 12, 10);
  }
  // nails on the wall where things could hang, a few cobwebs, and the warm light of the fire
  x.fillStyle = '#2a1a10'; for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(X(-15 + r() * 30), Y(3 + r() * 14), 3, 0, PI * 2); x.fill(); }
  x.strokeStyle = '#ffffff30'; x.lineWidth = 1.5; for (const [cx, cy, s] of [[X0 + 0.07, WH, 1], [X1 - 0.07, WH, -1]]) for (let k = 1; k < 5; k++) { x.beginPath(); x.moveTo(X(cx + s * k * 0.35), Y(cy)); x.quadraticCurveTo(X(cx + s * k * 0.22), Y(cy - k * 0.22), X(cx), Y(cy - k * 0.35)); x.stroke(); }
  // a bear rug on the boards in front of the fire
  x.fillStyle = '#5d2320'; x.strokeStyle = '#1d130b'; x.lineWidth = 4; x.beginPath(); x.ellipse(X(0), Y(0.15), 4.6 * W2C, 0.62 * W2C, 0, 0, PI * 2); x.fill(); x.stroke();
  x.strokeStyle = '#c9952f'; x.lineWidth = 5; x.beginPath(); x.ellipse(X(0), Y(0.15), 4.1 * W2C, 0.48 * W2C, 0, 0, PI * 2); x.stroke(); x.strokeStyle = '#8a3a2a'; x.lineWidth = 8; x.beginPath(); x.ellipse(X(0), Y(0.15), 3.2 * W2C, 0.33 * W2C, 0, 0, PI * 2); x.stroke();
  // the corners of the room: a round post each side, and the side walls going off into the dark
  for (const s of [-1, 1]) {
    { const g = x.createLinearGradient(X(s * 16.1), 0, X(s * 20), 0); g.addColorStop(0, '#120a0699'); g.addColorStop(1, '#120a06'); x.fillStyle = g; x.fillRect(Math.min(X(s * 16.1), X(s * 20)), 0, 3.9 * W2C, c.height); }
    const px = s * 16.62, g = x.createLinearGradient(X(px - 0.55), 0, X(px + 0.55), 0); g.addColorStop(0, '#3a2112'); g.addColorStop(s < 0 ? 0.7 : 0.3, '#99663a'); g.addColorStop(1, '#4a2b17');
    x.fillStyle = g; x.strokeStyle = '#1d130b'; x.lineWidth = 4; x.beginPath(); x.rect(X(px - 0.55), Y(VY1), 1.1 * W2C, (VY1 - 0.55) * W2C); x.fill(); x.stroke();
    x.strokeStyle = '#3a211299'; x.lineWidth = 3; for (let i = 0; i < 16; i++) { const a = X(px - 0.4 + r() * 0.8), b = Y(1 + r() * 17); x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 6, b + 40 + r() * 90); x.stroke(); }
  }
  // the beam under the ceiling
  { const g = x.createLinearGradient(0, Y(VY1), 0, Y(WH + 0.05)); g.addColorStop(0, '#24140a'); g.addColorStop(1, '#4a2c18'); x.fillStyle = g; x.fillRect(0, 0, c.width, Y(WH + 0.05)); x.fillStyle = '#1d130b'; x.fillRect(0, Y(WH + 0.05), c.width, 5); x.fillStyle = '#00000044'; x.fillRect(0, Y(WH + 0.05) + 5, c.width, 14); }
  // the warm light of the fire, the moon coming in, and the dark at the edges
  { const g = x.createRadialGradient(X(0), Y(3), 40, X(0), Y(4), 17 * W2C); g.addColorStop(0, '#ff9a3a30'); g.addColorStop(0.5, '#ff7a1a10'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  { const g = x.createRadialGradient(X(8.6), Y(11), 30, X(8.6), Y(11), 6 * W2C); g.addColorStop(0, '#8fc3ff26'); g.addColorStop(1, '#8fc3ff00'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  { const g = x.createRadialGradient(X(0), Y(9), 8.1 * W2C, X(0), Y(9), 20 * W2C); g.addColorStop(0, '#00000000'); g.addColorStop(1, '#0d060399'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  { const g = x.createLinearGradient(0, 0, c.width, 0); g.addColorStop(0, '#120a06'); g.addColorStop(0.05, '#120a0600'); g.addColorStop(0.95, '#120a0600'); g.addColorStop(1, '#120a06'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  return c;
}
function holeCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.strokeStyle = '#e8d2a6'; x.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + Math.random() * 0.5; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * (14 + Math.random() * 14), 32 + Math.sin(a) * (14 + Math.random() * 14)); x.stroke(); }
  x.fillStyle = '#0b0503'; x.beginPath(); x.arc(32, 32, 9, 0, PI * 2); x.fill(); x.strokeStyle = '#3a2112'; x.lineWidth = 3; x.stroke(); return c;
}
function ringCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), m = 256;
  x.fillStyle = '#050403'; x.beginPath(); x.arc(m, m, 256, 0, PI * 2); x.arc(m, m, 232, 0, PI * 2, true); x.fill();
  { const g = x.createRadialGradient(m, m, 180, m, m, 232); g.addColorStop(0, '#00000000'); g.addColorStop(1, '#000000aa'); x.fillStyle = g; x.beginPath(); x.arc(m, m, 232, 0, PI * 2); x.fill(); }
  x.fillStyle = '#0a0806'; for (const [a, b, w, h] of [[0, m - 5, 150, 10], [512 - 150, m - 5, 150, 10], [m - 5, 0, 10, 150], [m - 5, 512 - 150, 10, 150]]) x.fillRect(a, b, w, h);
  x.fillRect(150, m - 1, 362 - 150, 2); x.fillRect(m - 1, 150, 2, 362 - 150);
  for (let i = -4; i <= 4; i++) if (i) { x.beginPath(); x.arc(m + i * 22, m, 2.6, 0, PI * 2); x.arc(m, m + i * 22, 2.6, 0, PI * 2); x.fill(); }
  x.fillStyle = '#ff3a2a'; x.beginPath(); x.arc(m, m, 4, 0, PI * 2); x.fill();
  return c;
}
function flameCanvas() { // one tongue of fire, drawn from its foot up: the hearth is five of these, swaying
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  for (const [k, col] of [[1, '#ff7a1a'], [0.72, '#ffab2e'], [0.42, '#ffe88a']]) { const w = 58 * k, h = 246 * k; x.fillStyle = col; x.beginPath(); x.moveTo(64 - w * 0.75, 254); x.bezierCurveTo(64 - w * 1.35, 254 - h * 0.45, 64 - w * 0.2, 254 - h * 0.6, 64 + w * 0.1, 254 - h); x.bezierCurveTo(64 + w * 0.35, 254 - h * 0.62, 64 + w * 1.35, 254 - h * 0.4, 64 + w * 0.75, 254); x.closePath(); x.fill(); }
  return c;
}
function glowCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, '#ffb050'); g.addColorStop(0.5, '#ff6a1a55'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
}

export default {
  id: 'prophunt', title: 'PROP HUNT', color: '#FF8A1F', phoneBg: '#1A110A', music: 'prophunt', musicVol: 0.35,
  tagline: 'Hold still. Uncle Dale has a scope.',
  tags: ['Hide and shoot', 'Everyone gets the rifle', 'A round each'],
  story: 'You all hide as things on a cabin wall. One of you is the hunter.',
  how: ['THE HUNTER: turn away from the TV while the others hide.', 'HIDING: move next to things that look like you, then LOCK IN. SWAP changes what you are.', 'Then the hunter looks for you with a few bullets. TAUNT shakes you for points.', 'Shot? You are a ghost. HAUNT shakes things to fool the hunter.'],
  phone: 'HIDING\nStick: move\nSWAP: be something else\nLOCK IN: stay there\nTAUNT: shake for 2 points\n\nHUNTER\nStick: aim\nFIRE: shoot',
  drinks: 'Shot: drink 1. Hunter who hits nobody: drink 2. Most points hands out 3.',
  wins: 'Most points. Stay hidden, and hit friends as the hunter.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const HIDE = Math.max(5, ctx.opt('phhide', 30)), HUNT = Math.max(5, ctx.opt('phhunt', 30)), TURN = 3, REVEAL = ctx.test ? 3.5 : 5;
    const ROUNDS = Math.max(1, Math.min(14, ctx.opt('phrounds', n))), BLACKOUT = ctx.opt('phdark', ctx.test ? 0 : 1) && HUNT >= 14; // (a test asks for the dark itself: G.dark)
    const A = art(), own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['ph-hit', 'kenney-impact/impactPunch_heavy_001.ogg'], ['ph-glass', 'kenney-impact/impactGlass_heavy_000.ogg'], ['ph-wood', 'kenney-impact/impactPlank_medium_000.ogg'], ['ph-metal', 'kenney-impact/impactMetal_medium_000.ogg'], ['ph-bell', 'kenney-impact/impactBell_heavy_001.ogg'], ['ph-win', 'kenney-jingles/jingles_PIZZI03.ogg']]) ctx.sound(nm, f);
    const sfx = (k, alt, v = 1) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);
    const gun = () => { ctx.noise({ dur: 0.5, vol: 0.55, f: 2600 }); ctx.tone({ type: 'square', f0: 150, f1: 38, dur: 0.28, vol: 0.22 }); ctx.noise({ dur: 0.6, vol: 0.12, f: 500, at: 0.12 }); };
    const bolt = () => { ctx.noise({ dur: 0.04, vol: 0.12, f: 2200, at: 0.3 }); ctx.noise({ dur: 0.05, vol: 0.14, f: 1500, at: 0.46 }); }; // working the bolt: the next shot is ready when it has clacked
    const squeak = () => { ctx.tone({ type: 'triangle', f0: 720, f1: 1350, dur: 0.11, vol: 0.12 }); ctx.tone({ type: 'triangle', f0: 1300, f1: 680, dur: 0.12, vol: 0.1, at: 0.13 }); };

    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120a06);
    const camera = new THREE.OrthographicCamera(-16, 16, 18, 0, 0.1, 100); camera.position.set(0, 9, 50);
    const zcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100); zcam.position.z = 50;
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2414, 1.7)); { const d = new THREE.DirectionalLight(0xffe2b8, 1.4); d.position.set(-4, 10, 20); scene.add(d); }
    const tex = (c, srgb = true) => { const t = keep(new THREE.CanvasTexture(c)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    // the wall
    const wallM = keep(new THREE.MeshBasicMaterial({ map: tex(A.wall) })), wallG = keep(new THREE.PlaneGeometry(VX1 - VX0, VY1 - VY0));
    const wall = new THREE.Mesh(wallG, wallM); wall.position.set((VX0 + VX1) / 2, (VY0 + VY1) / 2, 0); scene.add(wall);
    // on a window wider than the painting the dark goes on: a sheet, not the background colour, which skips the tone curve and showed the painting's edge
    const farM = keep(new THREE.MeshBasicMaterial({ color: 0x120a06 })), farG = keep(new THREE.PlaneGeometry(120, 60)), far = new THREE.Mesh(farG, farM); far.position.set(0, 9, -1); far.renderOrder = -1; scene.add(far);
    const glowM = keep(new THREE.MeshBasicMaterial({ map: tex(A.glow), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 })), glowG = keep(new THREE.PlaneGeometry(6, 5));
    const glow = new THREE.Mesh(glowG, glowM); glow.position.set(0, FLOOR + 1.3, 0.04); glow.renderOrder = 1; scene.add(glow);
    // the fire burns: its tongues sway and its light breathes over the whole room
    const quad = keep(new THREE.PlaneGeometry(1, 1)), FL = [[-0.62, 1.35, 0.85, 0], [0.68, 1.25, 0.8, 1.7], [0.08, 1.85, 1.05, 3.1], [-0.25, 1.05, 0.7, 4.4], [0.36, 0.95, 0.65, 5.6]];
    const flameM = keep(new THREE.MeshBasicMaterial({ map: tex(A.flame), transparent: true, depthWrite: false })), flames = new THREE.InstancedMesh(quad, flameM, FL.length); flames.renderOrder = 1; flames.position.z = 0.03; flames.frustumCulled = false; scene.add(flames);
    const roomM = keep(new THREE.MeshBasicMaterial({ map: glowM.map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.1 })), room = new THREE.Mesh(quad, roomM); room.scale.set(26, 17, 1); room.position.set(0, 4, 2); room.renderOrder = 6; scene.add(room);
    // the things: one atlas, a per-instance rectangle of it (uvr), drawn as instances of one square
    const thingMat = (map, extra = {}) => {
      const m = keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...extra }));
      m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 uvr;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uvr.xy + uv * uvr.zw;'); };
      m.customProgramCacheKey = () => 'ph-uvr'; return m;
    };
    const mainTex = tex(A.main), silTex = tex(A.sil);
    function things(count, mat, order, z) {
      const g = keep(quad.clone()), uvr = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); g.setAttribute('uvr', uvr);
      const m = new THREE.InstancedMesh(g, mat, count); m.renderOrder = order; m.position.z = z; m.frustumCulled = false; scene.add(m); return m;
    }
    const setUv = (m, i, k) => { const a = m.geometry.attributes.uvr, u = A.uv[k]; a.setXYZW(i, u[0], u[1], u[2], u[3]); a.needsUpdate = true; };
    const D = DECOR.map((d, i) => ({ ...d, i, broken: false, wob: 0, hauntBy: null, hauntT: -9 }));
    const decorM = things(D.length, thingMat(mainTex), 3, 0.1); D.forEach(d => setUv(decorM, d.i, d.k));
    const MAXP = Math.max(3, n); const propM = things(MAXP, thingMat(mainTex), 5, 0.3), silM = things(MAXP, thingMat(silTex, { color: 0xffffff }), 4, 0.2);
    silM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
    // bullet holes and flying chips
    const holeM = keep(new THREE.MeshBasicMaterial({ map: tex(A.hole), transparent: true, depthWrite: false })), holes = new THREE.InstancedMesh(quad, holeM, 40); holes.renderOrder = 2; holes.position.z = 0.05; holes.frustumCulled = false; scene.add(holes);
    const chipM = keep(new THREE.MeshBasicMaterial()), chipsM = new THREE.InstancedMesh(quad, chipM, 160); chipsM.position.z = 3.5; chipsM.frustumCulled = false; chipsM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3), 3); scene.add(chipsM);
    const Z = new THREE.Matrix4().makeScale(0, 0, 0), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), ZA = new THREE.Vector3(0, 0, 1), col = new THREE.Color();
    for (let i = 0; i < 40; i++) holes.setMatrixAt(i, Z); for (let i = 0; i < 160; i++) chipsM.setMatrixAt(i, Z);
    let nHole = 0, decorDirty = true; const chips = [];
    // the scope: a zoomed render of the same wall on a disc, a ring and crosshair over it, the rest of the room dimmed
    // its picture is as sharp as the disc on the screen and a quarter more: it was 1024 across at High whatever the screen,
    // ten times the pixels the disc shows (each drawn four times for smooth edges), and every frame of the hunt cost five
    const dbs = new THREE.Vector2(), rtSize = () => { const px = 2 * RS / Math.max(1, camera.top - camera.bottom) * ctx.renderer.getDrawingBufferSize(dbs).y; return Math.min(1024, Math.max(256, Math.ceil(px * 1.25 / 64) * 64)); };
    const rt = keep(new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 }));
    const discM = keep(new THREE.MeshBasicMaterial({ map: rt.texture, depthWrite: false, transparent: true })), discG = keep(new THREE.CircleGeometry(RS, 56));
    const disc = new THREE.Mesh(discG, discM); disc.renderOrder = 8; disc.position.z = 6.1; scene.add(disc);
    const ringM = keep(new THREE.MeshBasicMaterial({ map: tex(A.ring), transparent: true, depthWrite: false })), ringG = keep(new THREE.PlaneGeometry(RS * 2, RS * 2));
    const ring = new THREE.Mesh(ringG, ringM); ring.renderOrder = 9; ring.position.z = 6.2; scene.add(ring);
    const dimM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })), dimG = keep(new THREE.PlaneGeometry(200, 200));
    const dim = new THREE.Mesh(dimG, dimM); dim.renderOrder = 7; dim.position.set(0, 9, 6); scene.add(dim);
    const scopeOn = on => { disc.visible = ring.visible = dim.visible = on; };
    scopeOn(false);

    // ----- the players: a thing on the wall each (when hiding), and their body, for falling out of it -----
    const E = players.map((seat, i) => ({ i, seat, name: seat.name, color: ctx.color(seat), spec: seat.spec }));
    if (n === 1) for (let j = 0; j < 3; j++) E.push({ i: E.length, seat: null, name: ['RANDY', 'DOUG', 'GARY'][j], color: '#c9b79a', spec: randomSpec(j) });
    for (const e of E) {
      Object.assign(e, { pts: 0, shotN: 0, hits: 0, blanks: 0, k: 0, x: 0, cy: 0, y: 0, locked: false, shot: false, wob: 0, cd: 0, taunts: 0, dy: 0, vy: 0, seen: 0, act: false });
      e.ch = ctx.makeChar(e.spec, { shadows: false }); e.ch.root.scale.setScalar(CH); e.ch.root.visible = false; e.ch.root.position.z = 3; scene.add(e.ch.root);
      e.tag = ctx.nameTag(e.name, e.color, { scale: 1.6 }); e.tag.visible = false; e.tag.position.z = 7; scene.add(e.tag);
      e.fall = null; e.bot = !e.seat || !!e.seat.bot;
    }
    const order = shuffle(E.filter(e => e.seat), Math.random), queue = Array.from({ length: ROUNDS }, (_, i) => order[i % order.length]); // whose turn with the rifle, round by round
    const asleep = e => !!e.seat && !e.bot && !e.seat.kb && !e.seat.on;
    // the next with the rifle is somebody whose phone is awake: a sleeping phone keeps its place in line, and if nobody else is left the game is over
    const nextHunter = () => { const i = queue.findIndex(e => !asleep(e)); return i < 0 ? null : queue[i]; };
    let phase = 'intro', phaseT = 2.2, round = 0, hunter = null, hiders = [], ammo = 0, fireCd = 0, scope = { x: 0, y: 9 }, t = 0, endDelay = 0, lastHaunt = null, stepT = 0, dark = 0, darkDone = false, dimA = 0.32, gone = 0, hudT = 0, hudP = '', hurried = false;
    const bot = { t: 0, tx: 0, ty: 9, fire: false };
    // feel: the scope glides, kicks on a shot, the room shakes; the fire throws embers; the clock ticks near the end
    const sv = { x: 0, y: 0 }, cam0 = { x: 0, y: 9 }; let tockAt = -1, kick = 0, shake = 0, emberT = 0, tickAt = -1;

    // ----- the HUD: blaze-orange tape and carved wood -----
    // the wall sits between a band at the top (round, what is going on, the clock, the hunter) and one at the bottom (the board),
    // so nothing on the HUD ever covers a place to hide
    hud.innerHTML = `<div class="ph-top"><div class="ph-round"><small>ROUND</small><b>1</b></div><div class="ph-note"></div><div class="ph-gun"><small>HUNTER</small><b></b><div class="ammo"></div></div></div>
      <div class="ph-clock"><small>HIDE</small><b>0:30</b></div><div class="ph-mid"></div><div class="ph-board"></div><div class="ph-say"></div><div class="ph-flash"></div><div class="ph-edge"></div>`;
    const el = { round: hud.querySelector('.ph-round b'), note: hud.querySelector('.ph-note'), clock: hud.querySelector('.ph-clock'), cs: hud.querySelector('.ph-clock small'), cb: hud.querySelector('.ph-clock b'), gun: hud.querySelector('.ph-gun'), gname: hud.querySelector('.ph-gun b'), ammo: hud.querySelector('.ph-gun .ammo'), mid: hud.querySelector('.ph-mid'), board: hud.querySelector('.ph-board'), say: hud.querySelector('.ph-say'), flash: hud.querySelector('.ph-flash') };
    const html = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } };
    let sayT = 0; const say = s => { el.say.textContent = s; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const flash = () => { el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); };

    const G = {
      scene, camera, done: false, results: [], headline: '', E, D, get phase() { return phase; }, get round() { return round; }, get hunter() { return hunter; }, get hiders() { return hiders; },
      get ammo() { return ammo; }, scope, get lastHaunt() { return lastHaunt; }, get darkness() { return dark; }, KINDS,
    };
    // ----- phones -----
    // the line at the top of each phone, written when it changes. The hunter has their back to the TV: theirs says how the hiding goes
    function line(e) {
      if (!e.seat || e.bot) return; const me = `YOU ARE: ${KINDS[e.k].name}`; let m = `${e.pts} PTS`;
      if (phase === 'hide') m = e === hunter ? `${hiders.filter(h => h.locked).length} OF ${hiders.length} HIDDEN · ${mmss(phaseT)}` : me;
      else if (phase === 'turn' || phase === 'hunt') {
        if (e === hunter) m = dark > 0 ? 'LIGHTS OUT. You can not fire.' : `HUNTER · ${e.pts} PTS`;
        else if (e.shot) m = e.cd > 0 ? `HAUNT AGAIN IN ${Math.ceil(e.cd)}` : `GHOST · ${e.pts} PTS`;
        else m = dark > 0 ? 'RUN! NOBODY CAN SHOOT' : e.onMe ? 'SCOPE ON YOU. STAY STILL.' : e.cd > 0 && e.taunts < 3 ? `TAUNT AGAIN IN ${Math.ceil(e.cd)}` : `${me} · ${e.pts} PTS`;
      }
      if (e.msg !== m) ctx.status(e.seat, { msg: e.msg = m });
    }
    function screen(e) {
      if (!e.seat) return; line(e);
      if (phase === 'hide') {
        if (e === hunter) ctx.screen(e.seat, { kind: 'wait', title: 'TURN AROUND', body: 'Do not look at the TV until the bell rings. Then shoot your friends.', sub: `${hiders.length} ${hiders.length === 1 ? 'friend is' : 'friends are'} hiding` });
        else ctx.screen(e.seat, { kind: 'stick', hint: e.locked ? 'Locked in' : 'Move', buttons: [{ label: 'SWAP', sub: `now a ${KINDS[e.k].name}` }, { label: e.locked ? 'UNLOCK' : 'LOCK IN', sub: e.locked ? 'move again' : 'stay here' }] });
      } else if (phase === 'turn' || phase === 'hunt') {
        if (e === hunter) ctx.screen(e.seat, { kind: 'stick', hint: 'Aim the scope', buttons: [{ label: 'FIRE', sub: `${ammo} bullet${ammo === 1 ? '' : 's'} left` }] });
        else if (e.shot) ctx.screen(e.seat, { kind: 'one', label: { label: 'HAUNT', sub: 'shake a thing, fool the hunter' }, theme: { acc: '#9FE8FF' } });
        else ctx.screen(e.seat, { kind: 'stick', hint: dark > 0 ? 'RUN!' : 'Push hard to creep', buttons: [{ label: 'TAUNT', sub: e.taunts < 3 ? `shake: 2 points, ${3 - e.taunts} left` : 'none left' }] });
      } else if (phase === 'reveal') {
        ctx.screen(e.seat, { kind: 'wait', title: e === hunter ? `${e.hits} hit${e.hits === 1 ? '' : 's'}` : e.shot ? 'You got shot' : e.idle ? 'You did not play' : 'You survived!', body: e === hunter ? (e.hits === hiders.length && hiders.length ? 'You got everyone. +4 points.' : 'Next round: a new hunter.') : e.shot ? 'Drink 1 at the end.' : e.idle ? 'Touch your phone to get points.' : `+4 points. ${e.seen ? `The scope went over you ${e.seen === 1 ? 'once' : e.seen + ' times'}.` : 'The scope never found you.'}`, sub: `${e.pts} points so far` });
      } else ctx.screen(e.seat, { kind: 'wait', title: 'PROP HUNT', body: phase === 'intro' ? 'Who is the hunter? Watch the TV.' : 'Final scores on the TV.' });
    }
    const screens = () => E.forEach(screen);

    // ----- where a hider's thing is: hang things anywhere, sit things drop onto what is under them -----
    function settle(e) {
      const K = KINDS[e.k]; e.x = clamp(e.x, X0 + K.w / 2 + 0.1, X1 - K.w / 2 - 0.1);
      if (K.sit) { e.cy = clamp(e.cy, FLOOR, WH - K.h - 0.2); e.y = surfUnder(e.x, e.cy, K.w).y + K.h / 2; }
      else { e.cy = clamp(e.cy, FLOOR + K.h / 2 + 0.05, WH - K.h / 2 - 0.1); e.y = e.cy; }
    }
    // SWAP: the kind of the thing nearest on the wall, and on every further press the next nearest, until it has moved away.
    // (It went through all eighteen in one fixed order: up to seventeen presses to become the duck you stand next to.)
    function nextKind(e) {
      if (!e.near || Math.hypot(e.x - e.nx, e.dy - e.ny) > 1) { e.near = [...new Set([...D].sort((a, b) => Math.hypot(a.x - e.x, a.y - e.dy) - Math.hypot(b.x - e.x, b.y - e.dy)).map(d => d.k))]; e.ni = -1; }
      do e.ni = (e.ni + 1) % e.near.length; while (e.near[e.ni] === e.k); return e.near[e.ni];
    }
    function swap(e, k) {
      const near = k == null, old = KINDS[e.k], K = KINDS[e.k = near ? nextKind(e) : k]; e.cy = K.sit ? e.dy - old.h / 2 : e.dy; e.dy += K.sit ? (K.h - old.h) / 2 : 0; settle(e); if (!K.sit) e.dy = e.y;
      if (near) { e.nx = e.x; e.ny = e.y; } setUv(propM, e.slot, e.k); setUv(silM, e.slot, e.k);
    }
    // the stick moves a thing: one that hangs slides on the wall; one that sits is lifted off its shelf and dropped where the stick lets go
    // (x, y: where it is; dy: where it is drawn, on its way up or falling)
    function steer(e, x, y, speed, dt) { e.x += x * speed * dt; e.cy += y * speed * dt; settle(e); }
    function drift(e, held, dt) {
      const K = KINDS[e.k]; if (!K.sit) { e.dy = e.y; e.vy = 0; return; }
      const to = held ? Math.max(e.y, e.cy + K.h / 2 + 0.2) : e.y; if (!held) e.cy = e.y - K.h / 2;
      if (e.dy <= to + 0.01) { e.dy += (to - e.dy) * Math.min(1, dt * 18); e.vy = 0; }
      else if (held) { e.dy += (to - e.dy) * Math.min(1, dt * 18); e.vy = 0; }
      else { e.vy -= 90 * dt; e.dy += e.vy * dt; if (e.dy <= to) { if (e.vy < -6) { e.sq = 0.45; ctx.noise({ dur: 0.05, vol: 0.05, f: 420 }); } e.dy = to; e.vy = 0; } }
    }
    const land = e => { e.dy = e.y; e.vy = 0; };
    const crowd = (x, y, K, me) => { let o = 0; const at = (x2, y2, K2) => { o += Math.max(0, (K.w + K2.w) / 2 - Math.abs(x - x2)) * Math.max(0, (K.h + K2.h) / 2 - Math.abs(y - y2)); }; for (const d of D) at(d.x, d.y, KINDS[d.k]); for (const h of hiders) if (h !== me && h.goal) at(h.goal.x, h.goal.y, KINDS[h.k]); return o; };
    function clearSpot(e) { // a bot takes the emptiest of a few places: half on top of a real thing gives it away at a glance
      const K = KINDS[e.k]; let best = null, bo = 1e9; for (let i = 0; i < 10; i++) { const p = spot(K), y = K.sit ? p.cy + K.h / 2 : p.cy, o = crowd(p.x, y, K, e); if (o < bo) { bo = o; best = { x: p.x, cy: p.cy, y }; } } return best;
    }
    function spot(K) { // somewhere a thing like this could plausibly be (bots and the computer's props)
      if (K.sit) { const s = pickOf(SURF.filter(s => s.x1 - s.x0 > K.w + 0.4)); return { x: s.x0 + K.w / 2 + 0.1 + Math.random() * (s.x1 - s.x0 - K.w - 0.2), cy: s.y }; }
      return { x: -14.5 + Math.random() * 29, cy: FLOOR + K.h / 2 + 0.6 + Math.random() * (WH - FLOOR - K.h - 1.2) };
    }

    // ----- a round -----
    function newRound() {
      round++; hunter = nextHunter() || queue[0]; queue.splice(queue.indexOf(hunter), 1); dark = 0; darkDone = hurried = false; gone = 0; hiders = E.filter(e => e !== hunter); ammo = Math.max(3, hiders.length + 2); fireCd = 0; endDelay = 0; lastHaunt = null;
      for (const d of D) { d.broken = false; d.wob = 0; d.hauntBy = null; } decorDirty = true;
      for (let i = 0; i < 40; i++) holes.setMatrixAt(i, Z); holes.instanceMatrix.needsUpdate = true; nHole = 0; chips.length = 0;
      hunter.hits = 0;
      const spread = shuffle(hiders, Math.random);
      for (const e of E) { e.shot = false; e.locked = false; e.wob = 0; e.cd = 0; e.taunts = 0; e.fall = null; e.tilt = 0; e.sq = 0; e.aimed = -9; e.onMe = false; e.seen = 0; e.act = e.idle = false; e.near = null; e.goal = null; e.ch.root.visible = false; e.tag.visible = false; e.slot = -1; }
      hiders.forEach((e, j) => {
        e.slot = j; e.k = Math.floor(Math.random() * KINDS.length); const K = KINDS[e.k];
        const sx = -12 + 24 * (spread.indexOf(e) + 0.5) / hiders.length; e.x = sx; e.cy = K.sit ? FLOOR + 3.2 : 4.4; settle(e); land(e);
        setUv(propM, j, e.k); setUv(silM, j, e.k); col.set(e.color); silM.setColorAt(j, col); e.tag.visible = true;
        if (e.bot) { e.goal = { ...clearSpot(e), lockAt: HIDE * (0.25 + Math.random() * 0.4) }; }
      });
      silM.instanceColor.needsUpdate = true;
      scope.x = 0; scope.y = 9; phase = 'hide'; phaseT = HIDE; scopeOn(false);
      el.round.textContent = `${round}/${round + queue.length}`; el.gname.textContent = hunter.name; el.gun.style.setProperty('--pc', hunter.color);
      screens(); sfx('ph-bell', 'ding', 0.7); ctx.banner(`${hunter.name} IS THE HUNTER`, '', 2.6);
      ctx.brief({ title: `${hunter.name} IS THE HUNTER`, text: `${hunter.name}: turn around now. Everyone else: hide.`, each: s => s === hunter.seat ? { title: 'YOU ARE THE HUNTER', body: 'Turn around. Do not look until the bell rings.\n\nThen:\nStick: aim\nFIRE: shoot your friends' } : { title: 'YOU ARE HIDING', body: 'Go next to things that look like you.\n\nStick: move\nSWAP: be something else\nLOCK IN: stay there\nTAUNT, later: shake for 2 points' } });
    }
    function startTurn() {
      phase = 'turn'; phaseT = TURN; sv.x = sv.y = 0; for (const e of hiders) { e.locked = true; e.tag.visible = false; e.tilt = 0; e.sq = 0; if (KINDS[e.k].sit) e.cy = e.y - KINDS[e.k].h / 2; land(e); }
      if (hunter.seat) ctx.vibrate(hunter.seat, 500); screens(); sfx('ph-bell', 'ding', 0.9); scopeOn(true);
      if (hunter.bot) { bot.t = 0.6; bot.tx = scope.x; bot.ty = scope.y; }
    }
    function endHunt() {
      phase = 'reveal'; phaseT = REVEAL; dark = 0; scopeOn(false); el.say.classList.remove('pop'); sayT = 0;
      const left = hiders.filter(e => !e.shot);
      for (const e of left) { land(e); e.idle = !e.bot && !e.act; if (!e.idle) e.pts += 4; // (a phone nobody touched all round survives, but not for points)
        e.ch.root.visible = true; e.ch.st.move = 'cheer'; e.ch.root.position.set(e.x, e.y - KINDS[e.k].h / 2, 3); e.pop = 0; e.ch.st.vy = 5.5; e.ch.st.y = 0.01; burst(e.x, e.y, KINDS[e.k], 8); e.tag.visible = true; e.tag.position.set(e.x, Math.min(TAG_TOP, e.y - KINDS[e.k].h / 2 + e.ch.height * CH + 0.35), 7); }
      if (hiders.length && !left.length) { hunter.pts += 4; say(pickOf(SAY.clear(hunter.name))); }
      if (!hunter.hits && hiders.length && !asleep(hunter)) { hunter.blanks++; say(pickOf(SAY.none(hunter.name))); }
      ctx.banner(left.length ? `${left.length} SURVIVED` : 'WALL CLEARED', left.length ? left.map(e => e.name).join(' · ') : `${hunter.name} GOT EVERYONE`, 2.6);
      if (!left.length) sfx('ph-win', 'ding', 0.8); else sfx('ph-bell', 'ding', 0.6);
      screens();
    }
    function finish() {
      phase = 'final'; phaseT = ctx.test ? 3 : 5.5; scopeOn(false); hud.querySelectorAll('.ae-banner').forEach(b => b.remove()); el.say.classList.remove('pop');
      for (const e of E) { e.ch.root.visible = false; e.tag.visible = false; }
      for (const e of E.filter(e => e.seat)) screen(e);
      const best = Math.max(...E.filter(e => e.seat).map(e => e.pts)), top = E.filter(e => e.seat && best > 0 && e.pts === best);
      G.results = E.filter(e => e.seat).map(e => ({ id: e.seat.uid, take: Math.min(4, e.shotN + e.blanks * 2), give: top.includes(e) ? 3 : 0, win: top.includes(e), note: top.includes(e) ? `${e.pts} points` : e.shotN ? `Shot ${e.shotN}×` : `${e.pts} points` }));
      G.headline = !top.length ? 'The wall wins. Nobody got a point' : `${top.map(e => e.name).join(' & ')} ${top.length > 1 ? 'share' : 'takes'} the wall (${best} points)`;
      sfx('ph-win', 'ding', 0.9);
    }

    // ----- the rifle -----
    function aimPoint() { const sw = phase === 'hunt' ? 1 : 0; return { x: scope.x + Math.sin(t * 1.3) * 0.06 * sw, y: scope.y + Math.sin(t * 1.9 + 1) * 0.045 * sw + kick * 0.9 }; }
    const over = (dx, dy, K) => Math.abs(dx) < Math.max(0.27, K.w / 2 * 0.92) && Math.abs(dy) < Math.max(0.27, K.h / 2 * 0.92); // (a can is as small as a thumb can aim at)
    function under(px, py) {
      for (let j = hiders.length - 1; j >= 0; j--) { const e = hiders[j], K = KINDS[e.k]; if (!e.shot && over(px - e.x, py - e.dy, K)) return { e }; }
      for (let j = D.length - 1; j >= 0; j--) { const d = D[j], K = KINDS[d.k]; if (!d.broken && over(px - d.x, py - d.y, K)) return { d }; }
      return null;
    }
    function burst(x, y, K, nn = 16) { for (let i = 0; i < nn; i++) chips.push({ g: 22, x: x + (Math.random() - 0.5) * K.w * 0.6, y: y + (Math.random() - 0.5) * K.h * 0.6, vx: (Math.random() - 0.5) * 9, vy: 3 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 16, s: 0.08 + Math.random() * 0.14, c: pickOf(K.chip), life: 1.4 }); while (chips.length > 160) chips.shift(); }
    function fire() {
      if (phase !== 'hunt' || ammo <= 0 || fireCd > 0 || dark > 0) return false;
      ammo--; fireCd = 0.65; gun(); bolt(); flash(); const p = aimPoint(), hit = under(p.x, p.y); kick = 1; shake = 0.35; chips.push({ g: 20, x: p.x + RS * 0.8, y: p.y - RS * 0.7, vx: 4 + Math.random() * 2, vy: 6, r: 0, vr: 14, s: 0.3, c: '#e0b04a', life: 1.5 });
      if (hunter.seat) ctx.vibrate(hunter.seat, 60);
      if (hit && hit.e) {
        const e = hit.e, K = KINDS[e.k]; e.shot = true; e.shotN++; hunter.hits++; hunter.pts += 3; burst(e.x, e.y, K, 22);
        e.fall = { x: e.x, y: e.dy - K.h / 2, vx: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 2), vy: 8, spin: 0 }; e.ch.root.visible = true; e.ch.st.move = 'tumble';
        shake = 0.6; sfx('ph-hit', 'thud', 1); say(pickOf(SAY.hit(hunter.name, e.name, K.name))); if (e.seat) ctx.vibrate(e.seat, 400); screen(e);
        if (hiders.every(h => h.shot)) endDelay = 1.3;
      } else if (hit && hit.d) {
        const d = hit.d, K = KINDS[d.k]; d.broken = true; decorDirty = true; burst(d.x, d.y, K); sfx('ph-' + K.snd, 'thud', 0.9);
        if (d.hauntBy && t - d.hauntT < 3 && d.hauntBy.shot) { d.hauntBy.pts += 2; say(pickOf(SAY.framed(d.hauntBy.name, K.name))); } else if (Math.random() < 0.6) say(pickOf(SAY.miss(K.name)));
        holeAt(p.x, p.y);
      } else { holeAt(p.x, p.y); sfx('ph-wood', 'thud', 0.6); }
      if (hunter.seat) screen(hunter);
      if (ammo <= 0 && !endDelay) endDelay = 1.0;
      return true;
    }
    function holeAt(x, y) { mtx.compose(v.set(x, y, 0), q.setFromAxisAngle(ZA, Math.random() * 6), sc.set(0.42, 0.42, 1)); holes.setMatrixAt(nHole % 40, mtx); nHole++; holes.instanceMatrix.needsUpdate = true; }
    function taunt(e) { if (e.shot || e.taunts >= 3 || e.cd > 0 || phase !== 'hunt' || dark > 0) return false; e.taunts++; e.pts += 2; e.cd = 4; e.wob = 0.9; squeak(); screen(e); return true; }
    function haunt(e) {
      if (!e.shot || e.cd > 0 || phase !== 'hunt' || dark > 0) return false;
      const near = D.filter(d => !d.broken && Math.hypot(d.x - scope.x, d.y - scope.y) > 1.0 && Math.hypot(d.x - scope.x, d.y - scope.y) < 6.5), pool = near.length ? near : D.filter(d => !d.broken);
      if (!pool.length) return false; const d = pickOf(pool); d.wob = 0.9; d.hauntBy = e; d.hauntT = t; e.cd = 4; squeak(); lastHaunt = d; return true;
    }

    // ----- lights out -----
    function lightsOut() {
      if (phase !== 'hunt' || dark > 0) return false; dark = DARK; darkDone = true; sv.x = sv.y = 0; scopeOn(false); dim.visible = true;
      for (const e of hiders) { e.onMe = false; if (e.shot) continue; if (e.seat) ctx.vibrate(e.seat, 250); if (e.bot && Math.random() < 0.6) { const p = clearSpot(e); if (Math.hypot(p.x - e.x, p.y - e.y) < RUN * DARK * 0.9) e.goal = p; } }
      ctx.tone({ type: 'sawtooth', f0: 210, f1: 40, dur: 0.5, vol: 0.14 }); say('LIGHTS OUT! PROPS, RUN!'); screens(); return true;
    }
    function lightsOn() { dark = 0; for (const e of hiders) if (!e.shot) e.tilt = 0; scopeOn(true); ctx.noise({ dur: 0.05, vol: 0.2, f: 3000 }); sfx('ph-metal', 'ding', 0.4); screens(); }

    // ----- bots -----
    function botHider(e, dt) {
      if (phase === 'hide' && e.goal && !e.locked) {
        const dx = e.goal.x - e.x, dy = e.goal.cy - e.cy, d = Math.hypot(dx, dy);
        e.held = d > 0.1; if (e.held) { const s = Math.min(d, HSPEED * 0.7 * dt) / d; e.x += dx * s; e.cy += dy * s; settle(e); e.tilt += (-Math.sign(dx) * 0.12 - e.tilt) * Math.min(1, dt * 10); } else { e.tilt *= 0.8; if (HIDE - phaseT > e.goal.lockAt) { e.locked = true; e.sq = 0.5; } }
      } else if (dark > 0) { if (!e.shot && e.goal) { const dx = e.goal.x - e.x, dy = e.goal.cy - e.cy, d = Math.hypot(dx, dy); e.held = d > 0.1; if (e.held) { const s = Math.min(d, RUN * dt) / d; e.x += dx * s; e.cy += dy * s; settle(e); } } }
      else if (phase === 'hunt' && !e.shot && Math.random() < dt * 0.12) taunt(e);
      else if (phase === 'hunt' && e.shot && Math.random() < dt * 0.2) haunt(e);
    }
    function botHunter(dt) {
      bot.t -= dt;
      if (bot.t <= 0) {
        bot.t = 1.3 + Math.random() * 1.4; const alive = hiders.filter(e => !e.shot), real = D.filter(d => !d.broken);
        const tg = alive.length && Math.random() < 0.45 ? pickOf(alive) : pickOf(real.length ? real : alive);
        if (tg) { bot.tx = tg.x + (Math.random() - 0.5) * 0.3; bot.ty = tg.y + (Math.random() - 0.5) * 0.3; bot.fire = true; }
      }
      if (dark > 0) return; const dx = bot.tx - scope.x, dy = bot.ty - scope.y, d = Math.hypot(dx, dy);
      if (d > 0.05) { const s = Math.min(d, AIM * 0.8 * dt) / d; scope.x += dx * s; scope.y += dy * s; }
      if (bot.fire && d < 0.2 && phase === 'hunt') { bot.fire = false; fire(); }
    }

    // ----- drawing the things -----
    function put(m, i, x, y, K, rot, pivot, s = 1, sq = 0) {
      const w = (K.w + PAD * 2) * s * (1 + sq * 0.6), h = (K.h + PAD * 2) * s * (1 - sq), dy = pivot * K.h / 2; // pivot: +1 swings from the top (a nail), -1 rocks on the bottom
      mtx.compose(v.set(x + Math.sin(rot) * dy, y + dy - Math.cos(rot) * dy, 0), q.setFromAxisAngle(ZA, rot), sc.set(w, h, 1)); m.setMatrixAt(i, mtx);
    }
    const wobRot = w => w > 0 ? Math.sin((0.9 - w) * 30) * 0.2 * (w / 0.9) : 0;
    function drawThings(dt) {
      for (const d of D) {
        if (d.wob > 0) { d.wob = Math.max(0, d.wob - dt); decorDirty = true; }
      }
      if (decorDirty) { decorDirty = D.some(d => d.wob > 0); for (const d of D) { const K = KINDS[d.k]; if (d.broken) decorM.setMatrixAt(d.i, Z); else put(decorM, d.i, d.x, d.y, K, wobRot(d.wob), K.sit ? -1 : 1); } decorM.instanceMatrix.needsUpdate = true; }
      const hidePulse = 0.75 + Math.sin(t * 8) * 0.25;
      for (let j = 0; j < MAXP; j++) {
        const e = hiders[j], show = e && !e.shot && (phase === 'hide' || phase === 'turn' || phase === 'hunt' || (phase === 'reveal' && (e.pop ?? 1) < 0.5));
        if (!show) { propM.setMatrixAt(j, Z); silM.setMatrixAt(j, Z); continue; }
        const K = KINDS[e.k]; e.wob = Math.max(0, e.wob - dt); e.sq = Math.max(0, (e.sq || 0) - dt * 2.5); put(propM, j, e.x, e.dy, K, wobRot(e.wob) + (e.tilt || 0), K.sit ? -1 : 1, 1, Math.sin(e.sq * 12) * e.sq * 0.6);
        if (phase === 'hide') put(silM, j, e.x, e.dy, K, e.tilt || 0, K.sit ? -1 : 1, e.locked ? 1.04 : 1.02 + hidePulse * 0.04, Math.sin(e.sq * 12) * e.sq * 0.6); else silM.setMatrixAt(j, Z);
        if (e.tag.visible && phase === 'hide') { const up = e.dy + K.h / 2 + 0.6; e.tag.position.set(e.x, up > TAG_TOP ? e.dy - K.h / 2 - 0.6 : up, 7); } // (near the ceiling the name goes underneath)
      }
      propM.instanceMatrix.needsUpdate = silM.instanceMatrix.needsUpdate = true;
      // chips
      for (let i = chips.length - 1; i >= 0; i--) if ((chips[i].life -= dt) <= 0) chips.splice(i, 1);
      while (chips.length > 160) chips.shift();
      chipsM.count = chips.length; if (chips.length) {
        chips.forEach((c, i) => {
          c.vy -= c.g * dt; if (c.g < 0) c.vx += Math.sin(t * 3 + c.r) * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.vr * dt;
          if (c.g > 0 && c.y < FLOOR - 0.6) { c.y = FLOOR - 0.6; c.vy *= -0.3; c.vx *= 0.6; }
          const k = c.g < 0 ? Math.min(1, c.life) : Math.min(1, c.life * 4); mtx.compose(v.set(c.x, c.y, 0), q.setFromAxisAngle(ZA, c.r), sc.set(c.s * k, c.s * 0.7 * k, 1)); chipsM.setMatrixAt(i, mtx); chipsM.setColorAt(i, col.set(c.c));
        });
        chipsM.instanceMatrix.needsUpdate = true; chipsM.instanceColor.needsUpdate = true;
      }
    }

    // ----- the frame -----
    G.update = (dt, draw = true) => {
      t += dt; phaseT -= dt; fireCd = Math.max(0, fireCd - dt); if (sayT > 0 && (sayT -= dt) <= 0) el.say.classList.remove('pop');
      glowM.opacity = 0.5 + Math.sin(t * 7) * 0.06 + Math.sin(t * 17.3) * 0.05; roomM.opacity = 0.1 + Math.sin(t * 5.1) * 0.02 + Math.sin(t * 11.7) * 0.015;
      FL.forEach(([fx, fh, fw, ph], i) => { const h = fh * (1 + Math.sin(t * 7.3 + ph) * 0.13 + Math.sin(t * 12.1 + ph * 2) * 0.07), lean = Math.sin(t * 4.7 + ph) * 0.11; mtx.compose(v.set(fx - Math.sin(lean) * h / 2, FLOOR + 0.5 + h / 2, 0), q.setFromAxisAngle(ZA, lean), sc.set(fw, h, 1)); flames.setMatrixAt(i, mtx); }); flames.instanceMatrix.needsUpdate = true;
      if (phase === 'intro') { if (phaseT <= 0) newRound(); }
      else if (phase === 'hide') {
        for (const e of hiders) {
          if (e.bot) { botHider(e, dt); continue; }
          if (asleep(e)) { e.held = false; e.tilt = 0; continue; }
          const c = ctx.ctl(e.seat);
          if (c.pressed(1)) { e.act = true; e.locked = !e.locked; e.sq = 0.5; if (e.locked) ctx.tone({ type: 'triangle', f0: 520, f1: 900, dur: 0.12, vol: 0.08 }); else sfx('click', 'click', 0.6); screen(e); }
          if (c.pressed(0)) { e.act = true; swap(e); e.sq = 0.5; if (e.locked) e.locked = false; sfx('click', 'click', 0.5); screen(e); }
          e.held = !e.locked && !!(c.x || c.y); if (e.held) { e.act = true; steer(e, c.x, c.y, HSPEED, dt); }
          e.tilt += ((e.locked ? 0 : -c.x * 0.16) - e.tilt) * Math.min(1, dt * 10);
        }
        for (const e of hiders) drift(e, e.held, dt);
        const open = hiders.filter(e => !e.locked && !asleep(e));
        if (hiders.length && !open.length && phaseT > 3) { phaseT = 3; say('EVERYBODY IS HIDDEN'); }
        else if (open.length === 1 && hiders.length > 2 && phaseT > 8 && !hurried) { hurried = true; phaseT = 8; say(`HURRY UP, ${open[0].name}`); } // the rest of the room does not wait half a minute for one
        if (phaseT <= 0) startTurn();
      } else if (phase === 'turn' || phase === 'hunt') {
        if (phase === 'turn' && phaseT <= 0) { phase = 'hunt'; phaseT = HUNT; ctx.banner('OPEN FIRE', `${ammo} BULLETS`, 1.2); screens(); }
        if (hunter.bot) botHunter(dt);
        else {
          // the scope drags a little over anything it could hit, real or not (so the drag tells the hunter nothing): fast across the wall, slow enough to stop on a can
          const c = ctx.ctl(hunter.seat), a = Math.min(1, dt * 14), p = aimPoint(), m = Math.hypot(c.x, c.y), k = AIM * Math.pow(m, 0.3) * (under(p.x, p.y) ? 0.55 : 1);
          sv.x += (c.x * k - sv.x) * a; sv.y += (c.y * k - sv.y) * a; if (dark <= 0) { scope.x += sv.x * dt; scope.y += sv.y * dt; if (c.pressed(0)) fire(); }
          gone = asleep(hunter) ? gone + dt : 0; if (phase === 'hunt' && gone > 5 && !endDelay) { say(`${hunter.name} DROPPED THE RIFLE`); endDelay = 1.2; }
        }
        scope.x = clamp(scope.x, X0 + 0.3, X1 - 0.3); scope.y = clamp(scope.y, 0.3, WH - 0.3);
        for (const e of hiders) {
          e.cd = Math.max(0, e.cd - dt);
          if (e.bot) { botHider(e, dt); continue; }
          const c = ctx.ctl(e.seat);
          if (e.shot) { if (c.pressed(0)) haunt(e); continue; }
          e.held = false; if (phase !== 'hunt') continue;
          if (c.pressed(0)) { e.act = true; taunt(e); }
          const m = Math.hypot(c.x, c.y);
          if (dark > 0) { e.held = m > 0; if (e.held) { e.act = true; steer(e, c.x, c.y, RUN, dt); e.tilt = -c.x * 0.16; } }
          else if (m > CREEP_AT) { // a thumb that only rests on the stick moves nothing; on a shelf you creep along it, never off it (it dropped to the next shelf in one frame)
            e.act = true; const K = KINDS[e.k], g = CREEP * (m - CREEP_AT) / (1 - CREEP_AT) / m * dt;
            if (K.sit) { const S = surfUnder(e.x, e.y - K.h / 2, K.w); e.x = clamp(e.x + c.x * g, Math.min(e.x, S.x0 + K.w * 0.3), Math.max(e.x, S.x1 - K.w * 0.3)); } else { e.x += c.x * g; e.cy += c.y * g; }
            settle(e);
          }
        }
        if (phase === 'hunt') {
          for (const e of hiders) if (!e.shot) drift(e, dark > 0 && e.held, dt);
          if (dark > 0) {
            phaseT += dt; if ((stepT -= dt) <= 0) { stepT = 0.11; if (hiders.some(e => e.held && !e.shot)) ctx.noise({ dur: 0.03, vol: 0.07, f: 500 + Math.random() * 500 }); }
            if ((dark -= dt) <= 0) lightsOn();
          } else if (BLACKOUT && !darkDone && phaseT <= HUNT / 2 && ammo > 0 && !endDelay) lightsOut();
          if (endDelay > 0 && (endDelay -= dt) <= 0) endHunt(); else if (phaseT <= 0) endHunt();
        }
      } else if (phase === 'reveal') {
        for (const e of hiders) if (!e.shot && e.pop != null) { e.pop = Math.min(1, e.pop + dt * 4); e.ch.root.scale.setScalar(CH * e.pop); }
        if (phaseT <= 0) { for (const e of E) { e.ch.root.visible = false; e.ch.root.scale.setScalar(CH); e.pop = null; e.tag.visible = false; } if (!nextHunter()) finish(); else newRound(); }
      } else if (phase === 'final') { if (phaseT <= 0 && !G.done) G.done = true; }
      // people falling out of the wall
      for (const e of E) {
        if (e.fall) { const f = e.fall; f.vy -= 20 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.spin += dt * 7 * Math.sign(f.vx); e.ch.root.position.set(f.x, f.y, 3); e.ch.root.rotation.z = -f.spin * 0.5; e.ch.st.spin = f.spin; if (f.y < -4) { e.fall = null; e.ch.root.visible = false; e.ch.root.rotation.z = 0; e.ch.st.spin = 0; } }
        if (e.ch.root.visible) e.ch.update(t, dt);
      }
      // the fire's embers, recoil, shake, the ticking clock, and the buzz when the scope is on you
      if ((emberT -= dt) <= 0) { emberT = 0.12 + Math.random() * 0.2; chips.push({ g: -1.2, x: (Math.random() - 0.5) * 2.6, y: FLOOR + 0.9, vx: (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random() * 1.2, r: 0, vr: 3, s: 0.05 + Math.random() * 0.05, c: pickOf(['#ffb84a', '#ff7a1a', '#ffe27a']), life: 1.2 + Math.random() * 1.4 }); }
      kick = Math.max(0, kick - dt * 5); shake = Math.max(0, shake - dt);
      const sh = shake * shake * 0.5; camera.position.x = cam0.x + (Math.random() - 0.5) * sh; camera.position.y = cam0.y + (Math.random() - 0.5) * sh;
      const tick = (phase === 'hunt' || phase === 'hide') && phaseT <= 10 && phaseT > 0 ? Math.ceil(phaseT) : phase === 'turn' ? Math.ceil(phaseT) : -1;
      // the cabin clock: a quiet tick-tock every second of the hide and the hunt, until the last ten count down out loud
      const tock = (phase === 'hunt' || phase === 'hide') && phaseT > 10 ? Math.ceil(phaseT) : -1;
      if (tock !== tockAt) { tockAt = tock; if (tock > 0) ctx.noise({ dur: 0.02, vol: 0.022, f: tock % 2 ? 3300 : 2300 }); }
      if (tick !== tickAt) { tickAt = tick; if (tick > 0) ctx.tone(phase === 'turn' ? { type: 'square', f0: 660, dur: 0.12, vol: 0.09 } : { type: 'sine', f0: tick <= 3 ? 1200 : 900, dur: 0.05, vol: tick <= 3 ? 0.09 : 0.05 }); }
      if (phase === 'hunt' && dark <= 0) { const p = aimPoint(); for (const e of hiders) { if (e.shot) continue; const K = KINDS[e.k], on = Math.abs(p.x - e.x) < K.w / 2 + 0.7 && Math.abs(p.y - e.dy) < K.h / 2 + 0.7; if (on !== e.onMe) { e.onMe = on; if (on && t - e.aimed > 1.5) { e.seen++; if (e.seat) ctx.vibrate(e.seat, 90); } e.aimed = t; } } }
      for (const e of E) line(e);
      glow.renderOrder = dark > 0 ? 7.5 : 1; dimA += ((dark > 0 ? 0.87 : 0.32) - dimA) * Math.min(1, dt * 14); dimM.opacity = dimA;
      drawThings(dt);
      // the scope: aim, then a zoomed render of the wall for the disc (only for a frame that is drawn: a slow frame is made up in steps, and each step drew the wall again)
      if (disc.visible && draw) {
        const p = aimPoint(); disc.position.x = ring.position.x = p.x; disc.position.y = ring.position.y = p.y;
        const r = RS / ZOOM; Object.assign(zcam, { left: p.x - r, right: p.x + r, top: p.y + r, bottom: p.y - r }); zcam.updateProjectionMatrix();
        scopeOn(false); const shown = E.filter(e => e.tag.visible); for (const e of shown) e.tag.visible = false;
        const rs = rtSize(); if (rs !== rt.width) rt.setSize(rs, rs); // (the window, the quality level or the picture's pixel budget may have changed)
        renderer.setRenderTarget(rt); renderer.render(scene, zcam); renderer.setRenderTarget(null);
        scopeOn(true); for (const e of shown) e.tag.visible = true;
      }
      if ((hudT -= dt) <= 0 || phase !== hudP) { hudT = 0.08; hudP = phase; hudFrame(); }
    };
    const renderer = ctx.renderer;

    // ----- the HUD each frame (only what changed is written) -----
    function hudFrame() {
      const label = { intro: 'GET READY', hide: 'HIDE', turn: 'TURN AROUND', hunt: 'HUNT', reveal: 'ROUND OVER', final: 'FINAL' }[phase];
      if (el.cs.textContent !== label) el.cs.textContent = label;
      const clock = phase === 'hide' || phase === 'hunt' ? mmss(phaseT) : phase === 'turn' ? String(Math.max(1, Math.ceil(phaseT))) : phase === 'reveal' ? `${hiders.filter(e => !e.shot).length} LEFT` : '';
      if (el.cb.textContent !== clock) el.cb.textContent = clock;
      el.clock.className = 'ph-clock p-' + phase + ((phase === 'hunt' || phase === 'hide') && phaseT < 10 ? ' low' : '');
      const tense = phase === 'hunt' && (phaseT < 10 || ammo === 1); if (hud._tense !== tense) { hud._tense = tense; hud.classList.toggle('ph-tense', tense); }
      html(el.ammo, phase === 'hunt' || phase === 'turn' ? Array.from({ length: Math.max(3, hiders.length + 2) }, (_, i) => `<i class="${i < ammo ? '' : 'gone'}"></i>`).join('') : '');
      const left = hiders.filter(e => !e.shot).length, nh = phase === 'reveal' ? nextHunter() : null, close = phase === 'reveal' ? hiders.filter(e => !e.shot).sort((a, b) => b.seen - a.seen)[0] : null;
      html(el.note, phase === 'hide' ? `<span><b style="color:${esc(hunter.color)}">${esc(hunter.name)}</b>: TURN AROUND. NO PEEKING.</span><small>Everyone else: hide, then LOCK IN.</small>`
        : phase === 'hunt' || phase === 'turn' ? `<span><b>${left}</b> ${left === 1 ? 'PROP' : 'PROPS'} ON THE WALL</span><small>${dark > 0 ? 'Lights out. Nobody can shoot now.' : `Bullets left: ${ammo}. Shaking? A friend, or a ghost's trick.`}</small>`
        : phase === 'reveal' ? `<span>${nh ? `<b style="color:${esc(nh.color)}">${esc(nh.name)}</b> IS THE NEXT HUNTER` : 'THAT WAS THE LAST ROUND'}</span><small>${close && close.seen > 1 ? `${esc(close.name)} was in the scope ${close.seen} times and got away.` : ''}</small>` : '');
      let mid = '';
      if (phase === 'turn') mid = `<h2 class="big">${Math.max(1, Math.ceil(phaseT))}</h2><p><b style="color:${esc(hunter.color)}">${esc(hunter.name)}</b>, TURN BACK. SHOOT YOUR FRIENDS.</p>`;
      else if (phase === 'final') { const rows = [...E.filter(e => e.seat)].sort((a, b) => b.pts - a.pts); mid = `<h2>FINAL SCORES</h2><div class="final">${rows.map((e, i) => `<div style="--pc:${esc(e.color)}"><em>${i + 1}</em><span>${esc(e.name)}</span><b>${e.pts}</b></div>`).join('')}</div>`; }
      html(el.mid, mid); el.mid.className = 'ph-mid p-' + phase;
      const rows = phase === 'hide' ? E : [...E].sort((a, b) => b.pts - a.pts);
      html(el.board, phase === 'final' ? '' : rows.map(e => `<div style="--pc:${esc(e.color)}" class="${e === hunter ? 'hunter' : phase === 'hide' ? (e.locked ? 'ok' : 'busy') : (phase === 'hunt' || phase === 'turn') && e.shot ? 'shot' : ''}"><span>${esc(e.name)}</span><b>${phase === 'hide' ? (e === hunter ? 'RIFLE' : e.locked ? '✓' : '…') : e.pts}</b></div>`).join(''));
    }
    hudFrame();

    // ----- test hooks -----
    G.place = (i, x, y, k) => { const e = E[i]; if (k != null) swap(e, typeof k === 'string' ? KI[k] : k); e.x = x; e.cy = KINDS[e.k].sit ? y - KINDS[e.k].h / 2 : y; settle(e); if (KINDS[e.k].sit) e.cy = e.y - KINDS[e.k].h / 2; land(e); };
    G.aimAt = (x, y) => { scope.x = x; scope.y = y; };
    G.dark = lightsOut; G.fire = fire; G.taunt = i => taunt(E[i]); G.haunt = i => haunt(E[i]);
    G.skip = () => { if (phase === 'intro') newRound(); else if (phase === 'hide') { phaseT = 0; } else if (phase === 'turn') { phaseT = 0; } else if (phase === 'hunt') endHunt(); else if (phase === 'reveal') phaseT = 0; };
    G.resize = (w, h) => {
      const a = w / h, Y0 = -BAND_B, Y1 = WH + BAND_T, cy = (Y0 + Y1) / 2, wa = (WW + 0.6) / (Y1 - Y0); // the whole wall always shows, with a band above and below
      const hh = a >= wa ? (Y1 - Y0) / 2 : (WW + 0.6) / 2 / a, ww = hh * a;
      Object.assign(camera, { left: -ww, right: ww, top: hh, bottom: -hh }); camera.position.set(0, cy, 50); cam0.x = 0; cam0.y = cy;
      camera.updateProjectionMatrix();
    };
    G.resize(innerWidth, innerHeight);
    G.dispose = () => {
      for (const e of E) { e.ch.dispose(); e.tag.material.map.dispose(); e.tag.material.dispose(); }
      for (const m of [decorM, propM, silM, holes, chipsM, flames]) m.dispose();
      for (const o of own) o.dispose && o.dispose();
    };
    // the scope draws the wall into a picture of its own, which needs its own shaders (no tone mapping, plain colour): made
    // now, while the game comes up. Made when the hunter first opened the scope, they froze the picture for half a second.
    try { const rs = rtSize(); rt.setSize(rs, rs); ctx.warmView(scene, zcam, rt); } catch (e) { }
    screens();
    return G;
  },
};
