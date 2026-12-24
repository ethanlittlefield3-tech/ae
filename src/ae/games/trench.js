// ---------- TRENCH: the boys walk into the wrong field, and the sergeant hands them his war ----------
// A gritty top-down battle in three pushes, with a cinematic between each: OVER THE TOP (cut the wire, silence two
// machine-gun nests), THE CROSSROADS (take it and hold it against counterattacks) and OLD THUNDER (plant three charges
// on the big gun, then run). Everyone gets a different job (rifle, machine gun, medic, grenades, wire cutters, radio,
// sniper), dealt at random, and the phone is one stick and two buttons: DIVE, and the job's own move on a clock. The gun
// fires by itself at the closest enemy, sooner at one you walk toward. Red rings on the mud are shells. Downed players crawl
// to a friend and are picked up, or come back from the rear while the reinforcements last; a new push brings everyone back.
// Draw calls: the ground is one mesh, the scenery a few baked meshes, the enemy army four instanced meshes, every
// tracer, grenade, ring, puff and scorch mark an instanced mesh each. About 100-130 with seven players.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { skyDome } from '../dress.js';

const PI = Math.PI, HX = 12.5, TX = 27, Z0 = 15, Z1 = -126, RES = 0.5;
const GX = Math.round(TX * 2 / RES) + 1, GZ = Math.round((Z0 - Z1) / RES) + 1;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const angTo = (a, b) => { let d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), sph: (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h) };

// ----- the jobs: seat 1 gets the first, and so on -----
const ROLES = [
  { k: 'rifle', name: 'RIFLEMAN', cd: 0.42, dmg: 3, range: 14, sp: 5.0, spread: 0.03, act: ['GRENADE', 'lob one at them', 9], tip: 'Rifle: steady shots' },
  { k: 'mg', name: 'GUNNER', cd: 0.085, dmg: 1.1, range: 12, sp: 4.3, spread: 0.13, act: ['FULL AUTO', 'three seconds of it', 12], tip: 'Machine gun: hose them' },
  { k: 'medic', name: 'MEDIC', cd: 0.34, dmg: 1.5, range: 10, sp: 5.4, spread: 0.06, act: ['PATCH UP', 'gets friends near you up', 13], tip: 'Quick revives; friends near you heal' },
  { k: 'bomb', name: 'BOMBER', cd: 1.25, dmg: 9, range: 11, sp: 4.9, spread: 0, act: ['BIG ONE', 'a whole crate of it', 11], tip: 'Grenades: lob them at crowds' },
  { k: 'sapper', name: 'SAPPER', cd: 0.75, dmg: 1.6, range: 6.5, sp: 5.0, spread: 0.32, pellets: 5, act: ['DYNAMITE', 'clears wire and nests', 10], tip: 'Shotgun; cuts wire and plants charges faster' },
  { k: 'radio', name: 'RADIO', cd: 0.3, dmg: 1.4, range: 11, sp: 5.0, spread: 0.07, act: ['CALL SHELLS', 'on the crowd ahead', 15], tip: 'Shells on the biggest crowd' },
  { k: 'sniper', name: 'SNIPER', cd: 1.25, dmg: 13, range: 21, sp: 4.6, spread: 0, pierce: 3, act: ['BIG SHOT', 'through all of them', 9], tip: 'Long shots, through three of them' },
];
// ----- the other side: the Greycoats -----
const ET = {
  rifle: { hp: 3, sp: 2.4, range: 15, cd: [1.5, 2.6], dmg: 12, body: 0x93a0b2, s: 1, pts: 1 },
  rush: { hp: 2, sp: 4.3, melee: 46, body: 0x74849e, s: 0.95, pts: 1, mask: true },
  nade: { hp: 3, sp: 2.2, range: 10.5, cd: [3.6, 5.2], body: 0xb3a88c, s: 1, pts: 1 },
  officer: { hp: 12, sp: 2.1, range: 13, cd: [1.9, 2.5], dmg: 9, burst: 3, body: 0x505a78, s: 1.18, pts: 3 },
};
const DIVE = 0.34, DIVE_CD = 1.1; // s: how long a dive lasts (bullets miss you), and how soon the next one
const SOFT = [1, 0.5, 0.7, 0.86, 1.15, 1.36, 1.5, 1.62]; // how hard the war hits a squad of 1 to 7: a small one has nobody to pick it up
// who gets which job: at random, a medic in every squad of three or more, and not the job you had last time if it can be helped
const hadJob = new Map(); let showings = 0;
function dealJobs(players, fixed) {
  const n = players.length; if (fixed) return players.map((s, i) => i % ROLES.length);
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let best = null, bs = 99;
  for (let t = 0; t < 14 && bs > 0; t++) { const set = n === 1 ? mix([0, 1]).slice(0, 1) : n === 2 ? mix([0, 1, 3, 4]).slice(0, 2) : [2, ...mix([0, 1, 3, 4, 5, 6]).slice(0, n - 1)], a = mix(set), k = players.filter((s, i) => hadJob.get(s.uid) === a[i]).length; if (k < bs) { bs = k; best = a; } }
  players.forEach((s, i) => hadJob.set(s.uid, best[i])); return best;
}
const SKINS = [0xf1c7a5, 0xd9a47c, 0xb07650, 0x7a4b31, 0xffdcc0].map(c => new THREE.Color(c));

// ----- the battlefield, from our trench (z 8) north to the big gun (z -100) -----
const zig = (x0, x1, z, a = 0.6, step = 3) => { const p = []; for (let x = x0, i = 0; x <= x1 + 0.01; x += step, i++) p.push([x, z + (i % 2 ? a : -a)]); return p; };
const TRENCHES = [
  { pts: [[-TX, 8], [TX, 8]], w: 1.3, d: 0.9 },
  { pts: zig(-TX, TX, -40), w: 1.3, d: 0.9 },
  { pts: [[0, -40], [-4, -47], [3, -54], [0, -62]], w: 0.95, d: 0.8 },
  { pts: zig(-TX, TX, -62, 0.6, 3.5), w: 1.2, d: 0.85 },
  { pts: [[0, -62], [2.5, -70], [-1, -78], [0, -84]], w: 0.95, d: 0.8 },
  { pts: zig(-TX, TX, -84, 0.5, 3), w: 1.2, d: 0.85 },
];
const GUN = { x: 0, z: -100 }, PIT_R = 6.6;
const WIRE_Z = [-6, -18, -30], WALL_Z = [-44.5, -80.5]; // the belts that close the next push off
const NESTS1 = [[-6, -36.4], [6, -36.4]], NESTS3 = [[-9, -88.6], [9, -88.6]];
const CAP = { x: 0, z: -62, r: 3.4 };
const CHARGES = [[-3.7, -98.4], [3.7, -98.4], [0, -104.9]];
const BREACH = 3.9; // x of the two gaps in the pit's back wall (z -107.5), left and right: their second line comes in there
const LIMIT = [0, -43.6, -80, -113]; // how far north each push may go
const START = [0, 8, -38.5, -76.5];  // where stragglers are brought up to when a push starts
const HOLD = [[],
  [...[-11, -9.5, -8, -2.8, -1.4, 0, 1.4, 2.8, 8, 9.5, 11].map(x => [x, -38.7]), [-4, -40.6], [4, -40.6], [-10.6, -41], [10.6, -41]],
  [[-6, -56.4], [-9.5, -54.6], [-7, -51.6], [6, -61], [-6, -62.7], [9.5, -62.6], [-10, -63], [2.4, -69], [7.6, -68.6], [8.6, -72], [-1, -75], [4, -58.6]],
  [[-4.5, -89.5], [4.5, -89.5], [-2, -93.5], [2, -93.5], [-6, -106], [6, -106], [-11, -96], [11, -96], [-11, -104], [11, -104]],
];

function solids() {
  const S = [], bag = (x, z, hx, hz) => S.push({ x, z, hx, hz, k: 'bag', low: true }), hi = (x, z, hx, hz, k) => S.push({ x, z, hx, hz, k, low: false });
  for (const [a, b] of [[-12.5, -8.5], [-5.5, -1.5], [1.5, 5.5], [8.5, 12.5]]) bag((a + b) / 2, 5.9, (b - a) / 2, 0.35); // our parapet: three gaps to climb out
  hi(-6.5, -13, 1.35, 2.2, 'tank'); hi(5.6, -24, 2.1, 0.3, 'wall'); bag(-1.5, -9.6, 1.1, 0.35); bag(8.5, -15.4, 1.0, 0.35); bag(-9.8, -26.5, 1.1, 0.35); bag(2.5, -31.8, 1.0, 0.35);
  for (const [a, b] of [[-12.5, -9.1], [-3.3, 3.3], [9.1, 12.5]]) bag((a + b) / 2, -37.5, (b - a) / 2, 0.35); // their parapet
  for (const [x, z] of [...NESTS1, ...NESTS3]) { bag(x, z + 0.55, 1.2, 0.35); bag(x - 1.35, z - 0.35, 0.35, 0.9); bag(x + 1.35, z - 0.35, 0.35, 0.9); }
  hi(-8, -55.6, 3, 0.3, 'house'); hi(-11, -53, 0.3, 2.6, 'house'); hi(-9.9, -50.6, 1.4, 0.3, 'house'); hi(-5, -54.6, 0.3, 1.0, 'house');
  hi(8, -70, 1.6, 1.4, 'pill'); bag(-3.6, -58.4, 1.2, 0.35); bag(3.6, -65.6, 1.2, 0.35); bag(-4.4, -66.2, 0.35, 1.0); bag(4.6, -57.8, 0.35, 1.0); bag(9.5, -59.5, 1.2, 0.35); bag(-9.5, -71, 1.2, 0.35);
  hi(0, -107.5, 2.5, 0.5, 'pit'); hi(-6.7, -107.5, 1.4, 0.5, 'pit'); hi(6.7, -107.5, 1.4, 0.5, 'pit'); hi(-7.6, -100, 0.5, 7.5, 'pit'); hi(7.6, -100, 0.5, 7.5, 'pit'); hi(-5.1, -92.5, 2.5, 0.5, 'pit'); hi(5.1, -92.5, 2.5, 0.5, 'pit');
  hi(GUN.x, GUN.z, 1.8, 3.2, 'gun'); bag(-4, -85.8, 1.2, 0.35); bag(4, -85.8, 1.2, 0.35); bag(0, -90.2, 1.0, 0.35);
  return S;
}

function weaponProp(k) { // upright, handle at the bottom: the hand turns it forward
  const wood = 0x6b4a2b, steel = 0x2b2d30;
  if (k === 'mg') return Gp(P(G_.box(0.16, 0.9, 0.16), steel, [0, 0.45, 0]), P(G_.cyl(0.13, 0.13, 0.12, 12), 0x3e4a33, [0.13, 0.35, 0], { r: [0, 0, PI / 2] }), P(G_.box(0.12, 0.28, 0.14), wood, [0, 0.05, 0]), P(G_.cyl(0.03, 0.03, 0.35, 6), steel, [0, 1.05, 0]));
  if (k === 'medic') return Gp(P(G_.box(0.1, 0.28, 0.1), steel, [0, 0.14, 0]), P(G_.box(0.1, 0.1, 0.22), steel, [0, 0.3, 0.06]));
  if (k === 'bomb') return Gp(P(G_.cyl(0.04, 0.04, 0.4, 6), wood, [0, 0.2, 0]), P(G_.cyl(0.09, 0.09, 0.2, 10), 0x4a5240, [0, 0.48, 0]), P(G_.cyl(0.04, 0.04, 0.35, 6), wood, [0.15, 0.17, 0.05], { r: [0, 0, 0.3] }), P(G_.cyl(0.09, 0.09, 0.2, 10), 0x4a5240, [0.25, 0.42, 0.05], { r: [0, 0, 0.3] }));
  if (k === 'sapper') return Gp(P(G_.box(0.1, 0.35, 0.12), wood, [0, 0.17, 0]), P(G_.cyl(0.045, 0.045, 0.55, 8), steel, [0.03, 0.6, 0]), P(G_.cyl(0.045, 0.045, 0.55, 8), steel, [-0.03, 0.6, 0]));
  if (k === 'sniper') return Gp(P(G_.box(0.1, 0.5, 0.12), wood, [0, 0.25, 0]), P(G_.cyl(0.03, 0.03, 0.95, 6), steel, [0, 0.95, 0]), P(G_.cyl(0.05, 0.05, 0.35, 8), 0x111111, [0, 0.55, 0.1]));
  return Gp(P(G_.box(0.1, 0.45, 0.12), wood, [0, 0.22, 0]), P(G_.cyl(0.03, 0.03, 0.6, 6), steel, [0, 0.72, 0]), P(G_.box(0.03, 0.06, 0.03), steel, [0, 1.0, 0.04]));
}

export default {
  id: 'trench', title: 'TRENCH', color: '#C9A050', phoneBg: '#15120C', music: 'trench', musicVol: 0.42,
  tagline: 'Wrong field. Wrong century. Take the hill.',
  tags: ['Top-down war', 'Whole squad together', '3 pushes'],
  story: 'The boys went looking for the paintball place and walked into fog. When it cleared they had helmets, rifles and a sergeant screaming at them. Then the sergeant caught one. Somebody has to finish his war: three pushes, one big gun, a lot of mud.',
  how: ['The stick walks. Your gun fires BY ITSELF at the closest enemy. Walk toward one to aim at it.', 'Everyone has a job with its own move on the second button. It comes back after a few seconds.', 'Red rings on the mud are shells coming in: DIVE out. Craters, trenches and sandbags save you. Stand in the wire to cut it.', 'Down? A friend stands next to you. Nobody comes? You come back from the rear, while the reinforcements last.'],
  phone: 'Stick: walk. Your gun fires by itself.\nDIVE: dodge. The other button is your job\'s move.\nRed rings are shells: move!',
  drinks: 'Every time you go down, drink 1 (max 3). Lose the battle: everybody drinks 1 more. The hero of the squad hands out 3 if you take the hill (1 if you don\'t).',
  wins: 'Take the hill together. The hero (most kills and objectives) wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), rich = !ctx.test;
    const R = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), HARD = ctx.opt('trenchhard', 1), CINE = ctx.opt('trenchcine', 1) > 0;
    const scene = new THREE.Scene(), FOG = 0x6a5a4c; scene.background = new THREE.Color(FOG); scene.fog = new THREE.Fog(FOG, 34, 88); // dusk: a low red sun under heavy cloud
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 120);
    const hemi = new THREE.HemisphereLight(0xb4c2d4, 0x54463a, 1.6); scene.add(hemi);
    const flareL = new THREE.PointLight(0xffe6b0, 0, 34, 1); scene.add(flareL); // star shells light the field (no shadow)
    const sun = new THREE.DirectionalLight(0xffd3a4, 2.6); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 }); sun.shadow.bias = -0.0008; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };
    const sky = skyDome(keep, [[-1, FOG], [-0.05, FOG], [0, 0xc08052], [0.2, 0x6a5e6c], [0.4, 0x444858], [1, 0x262a34]], { r: 100, glow: { dir: [-0.5, -1], color: 0xffa45c, spread: 5, height: 9, amount: 0.9 } }); scene.add(sky);
    { // the far country: a low ridge along the horizon (only the scenes ever look that way)
      const q = rng(17), pos = [], ix = [], N = 180; for (let i = 0; i <= N; i++) { const a = i / N * PI * 2, h = 2.0 + Math.sin(a * 3) * 0.8 + Math.sin(a * 7 + 1) * 0.5 + Math.sin(a * 17) * 0.22 + q() * 0.3; pos.push(Math.sin(a) * 92, -26, Math.cos(a) * 92, Math.sin(a) * 92, h, Math.cos(a) * 92); if (i < N) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ color: 0x62504a, fog: false, side: THREE.DoubleSide }))); m.frustumCulled = false; sky.add(m);
    }
    const SOL = solids();

    // ================= the ground: one heightmap =================
    const FLORA = [];
    const hgt = new Float32Array(GX * GZ), CRATERS = [];
    {
      const place = (z0, z1, k, rMin, rMax) => { for (let i = 0, tries = 0; i < k && tries < 400; tries++) { const c = { x: (R() * 2 - 1) * (HX + 4), z: lerp(z0, z1, R()), r: lerp(rMin, rMax, R()) }; if (SOL.some(b => Math.abs(c.x - b.x) < b.hx + c.r && Math.abs(c.z - b.z) < b.hz + c.r) || TRENCHES.some(t => segD(t.pts, c.x, c.z) < t.w + c.r + 0.4) || CRATERS.some(o => Math.hypot(o.x - c.x, o.z - c.z) < (o.r + c.r) * 0.85) || Math.hypot(c.x - GUN.x, c.z - GUN.z) < PIT_R + c.r + 1) continue; c.d = c.r * (0.3 + R() * 0.12); c.wet = c.r > 1.7 && R() < 0.55; CRATERS.push(c); i++; } };
      place(3.5, -35, 24, 1.1, 2.6); place(-45, -78, 12, 1.0, 2.2); place(-86, -116, 8, 1.0, 2.0); place(11, 13.5, 4, 0.8, 1.6);
      for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
        const x = -TX + i * RES, z = Z0 - j * RES;
        let h = Math.sin(x * 0.37 + z * 0.21) * 0.07 + Math.sin(x * 1.3 - z * 0.9) * 0.035 + Math.sin(z * 0.53) * 0.05;
        for (const c of CRATERS) { const dx = x - c.x, dz = z - c.z, q = (dx * dx + dz * dz) / (c.r * c.r); if (q < 1) h -= c.d * (1 - q); else if (q < 1.7) h += 0.16 * Math.sin((q - 1) / 0.7 * PI); }
        let tr = 0; for (const t of TRENCHES) { const d = segD(t.pts, x, z); if (d < t.w) tr = Math.max(tr, t.d); else if (d < t.w + 0.7) tr = Math.max(tr, t.d * (1 - (d - t.w) / 0.7)); }
        const pd = Math.hypot(x - GUN.x, z - GUN.z); if (pd < PIT_R) tr = Math.max(tr, 1.0); else if (pd < PIT_R + 0.8) tr = Math.max(tr, 1.0 * (1 - (pd - PIT_R) / 0.8));
        hgt[j * GX + i] = h - tr;
      }
    }
    function segD(pts, x, z) { let best = 1e9; for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1), d = Math.hypot(x - ax - vx * t, z - az - vz * t); if (d < best) best = d; } return best; }
    function H(x, z) { const fi = clamp((x + TX) / RES, 0, GX - 1.001), fj = clamp((Z0 - z) / RES, 0, GZ - 1.001), i = fi | 0, j = fj | 0, a = fi - i, b = fj - j, k = j * GX + i; return (hgt[k] * (1 - a) + hgt[k + 1] * a) * (1 - b) + (hgt[k + GX] * (1 - a) + hgt[k + GX + 1] * a) * b; }
    const inCover = (x, z) => H(x, z) < -0.32; // a crater or a trench: shots hurt about half as much
    {
      // churned mud, painted once and tiled: clods, puddled ruts and boot prints. The vertex colours say where it is wet, dry or grassy
      const tx = keep((() => {
        const c = document.createElement('canvas'), W = c.width = c.height = 512, x = c.getContext('2d'), r = rng(41); x.fillStyle = '#c9c2b6'; x.fillRect(0, 0, W, W);
        const wrap = (px, py, q, f) => { for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) if (px + ox > -q && px + ox < W + q && py + oy > -q && py + oy < W + q) { x.save(); x.translate(px + ox, py + oy); f(); x.restore(); } };
        for (let i = 0; i < 420; i++) { const px = r() * W, py = r() * W, q = 6 + r() * 26, a = r() * 6, l = r() < 0.5, k = 0.05 + r() * 0.12, e = 0.4 + r() * 0.6; wrap(px, py, 40, () => { x.rotate(a); x.fillStyle = l ? `rgba(255,248,232,${k})` : `rgba(40,30,22,${k})`; x.beginPath(); x.ellipse(0, 0, q, q * e, 0, 0, 7); x.fill(); }); }
        for (let i = 0; i < 900; i++) { const px = r() * W, py = r() * W, q = 1 + r() * 3.2; wrap(px, py, 8, () => { x.fillStyle = 'rgba(30,22,16,.4)'; x.beginPath(); x.arc(1, 1.4, q, 0, 7); x.fill(); x.fillStyle = 'rgba(255,246,226,.5)'; x.beginPath(); x.arc(0, 0, q * 0.8, 0, 7); x.fill(); }); }
        for (let i = 0; i < 9; i++) { let px = r() * W, py = r() * W; const a = r() * 6.28; for (let k = 0; k < 7; k++) { px += Math.cos(a) * 30; py += Math.sin(a) * 30; const sd = k % 2 ? 7 : -7; wrap((px - Math.sin(a) * sd + W * 4) % W, (py + Math.cos(a) * sd + W * 4) % W, 16, () => { x.rotate(a); x.fillStyle = 'rgba(38,28,20,.34)'; x.beginPath(); x.ellipse(0, 0, 9, 4.4, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(-11, 0, 4, 3.6, 0, 0, 7); x.fill(); }); } }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
      })());
      const mat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, map: tx }));
      const c = new THREE.Color(), mud = new THREE.Color(0x92754f), dark = new THREE.Color(0x3a2c20), dry = new THREE.Color(0xb59a6e), grass = new THREE.Color(0x7d8248), plank = new THREE.Color(0x8a6c44);
      const n2 = (x, z) => Math.sin(x * 0.31 + 1.3 * Math.sin(z * 0.17)) * Math.sin(z * 0.27 + 1.7 * Math.sin(x * 0.23)); // slow drifts, no grid in them
      // in strips across the field: only the ones in the picture are drawn (one sheet of 61,000 triangles was drawn whole, always)
      const STEP = 28; for (let j0 = 0; j0 < GZ - 1; j0 += STEP) {
        const rows = Math.min(STEP, GZ - 1 - j0) + 1, pos = new Float32Array(rows * GX * 3), nor = new Float32Array(rows * GX * 3), col = new Float32Array(rows * GX * 3), uv = new Float32Array(rows * GX * 2), idx = []; let v = 0;
        for (let j = 0; j < rows; j++) for (let i = 0; i < GX; i++, v++) {
          const J = j0 + j, x = -TX + i * RES, z = Z0 - J * RES, h = hgt[J * GX + i], hx = hgt[J * GX + Math.max(0, i - 1)] - hgt[J * GX + Math.min(GX - 1, i + 1)], hz = hgt[Math.min(GZ - 1, J + 1) * GX + i] - hgt[Math.max(0, J - 1) * GX + i], l = Math.sqrt(hx * hx + 4 * RES * RES + hz * hz);
          pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = z; nor[v * 3] = hx / l; nor[v * 3 + 1] = 2 * RES / l; nor[v * 3 + 2] = hz / l; uv[v * 2] = x / 7; uv[v * 2 + 1] = z / 7;
          const g = n2(x, z); c.copy(mud).lerp(dry, clamp(0.3 + n2(z * 1.7, x * 1.9) * 0.5, 0, 1)).lerp(grass, clamp(g * 1.6 - 0.25, 0, 0.75) * clamp(1 + h * 3, 0, 1)).lerp(dark, clamp(-h * 1.15 - 0.05, 0, 0.8));
          if (h < -0.7 && TRENCHES.some(t => segD(t.pts, x, z) < t.w * 0.6)) c.lerp(plank, Math.floor(z * 2.5 + x * 0.4) % 2 ? 0.4 : 0.22);
          col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
        }
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < GX - 1; i++) { const a = j * GX + i, b = a + 1, d = a + GX, e = d + 1; idx.push(a, b, d, b, e, d); }
        const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
        const g = new THREE.Mesh(geo, mat); g.receiveShadow = true; scene.add(g);
      }
      // the field goes on: four plain sheets round it, so a scene never sees where the ground ends
      for (const [x0, x1, z0, z1] of [[-130, 130, Z0, 120], [-130, 130, -230, Z1], [-130, -TX, Z1, Z0], [TX, 130, Z1, Z0]]) {
        const g = keep(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2).translate((x0 + x1) / 2, -0.03, (z0 + z1) / 2)), a = g.attributes.position, uv = g.attributes.uv, cc = new Float32Array(a.count * 3); c.copy(mud).lerp(dry, 0.3).lerp(grass, 0.2);
        for (let i = 0; i < a.count; i++) { uv.setXY(i, a.getX(i) / 7, a.getZ(i) / 7); cc.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); scene.add(new THREE.Mesh(g, mat));
      }
      // what still grows: poppies in drifts, and tufts of dead grass (one draw call each)
      const tuft = (() => { const p = [], q = []; for (let k = 0; k < 5; k++) { const a = k * 1.26, w = 0.045, h = 0.34 + (k % 3) * 0.1, cs = Math.cos(a), sn = Math.sin(a); p.push(-sn * w, 0, cs * w, sn * w, 0, -cs * w, cs * 0.2, h, sn * 0.2); q.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); return g; })();
      const bloom = keep(new THREE.CircleGeometry(0.13, 6).rotateX(-PI / 2 + 0.35)), o = new THREE.Object3D();
      const scatter = (geo, color, max, clumps, per, spread, y, sz) => {
        const m = new THREE.InstancedMesh(geo, keep(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })), max), r = rng(clumps * 31); let k = 0;
        for (let i = 0; i < clumps; i++) { const cx = (r() * 2 - 1) * (HX + 5), cz = lerp(8, -116, r()); for (let j = 0; j < per && k < max; j++) { const x = cx + (r() + r() - 1) * spread, z = cz + (r() + r() - 1) * spread, h = H(x, z); if (h < -0.2 || Math.hypot(x - GUN.x, z - GUN.z) < PIT_R + 1 || SOL.some(b => Math.abs(x - b.x) < b.hx + 0.2 && Math.abs(z - b.z) < b.hz + 0.2)) continue; o.position.set(x, h + y, z); o.rotation.set(0, r() * 6.28, 0); o.scale.setScalar(sz * (0.7 + r() * 0.6)); o.updateMatrix(); m.setMatrixAt(k++, o.matrix); } }
        m.count = k; m.computeBoundingSphere(); scene.add(m); FLORA.push(m);
      };
      scatter(tuft, 0x9a9458, 900, 150, 6, 2.2, 0, 1.15); scatter(bloom, 0xe0301e, 560, 44, 13, 1.7, 0.24, 1);
    }

    // ================= scenery, baked into a few meshes (one per push, so the far ones get culled) =================
    const bakeIn = (grp, sh = true) => { const m = bake(grp, [], { shadows: sh }); scene.add(m); return m; };
    {
      const parts = [Gp(), Gp(), Gp(), Gp()], who = z => z > -42 ? 0 : z > -81 ? 1 : 2, BAGC = [0x8a7b58, 0x7a6c4c, 0x938463];
      const bags = (b, g) => { const along = b.hx > b.hz, len = (along ? b.hx : b.hz) * 2, k = Math.max(2, Math.round(len / 0.6)); for (let row = 0; row < 2; row++) for (let i = 0; i < k; i++) { const t = -len / 2 + (i + 0.5 + (row ? 0.5 : 0)) * len / k; if (row && i === k - 1) continue; const x = along ? b.x + t : b.x, z = along ? b.z : b.z + t; g.add(P(G_.box(along ? 0.56 : 0.5, 0.26, along ? 0.5 : 0.56), BAGC[(i + row) % 3], [x, H(x, z) + 0.15 + row * 0.25, z], { r: [0, (R() - 0.5) * 0.2, 0] })); } };
      for (const b of SOL) {
        const g = parts[who(b.z)], y = H(b.x, b.z);
        if (b.k === 'bag') bags(b, g);
        else if (b.k === 'tank') { // a wrecked landship, nose in the mud
          g.add(P(G_.box(2.5, 1.5, 4.2), 0x47493f, [b.x, y + 0.6, b.z], { r: [0.12, 0.2, 0.05] }), P(G_.box(2.8, 0.7, 4.6), 0x2f302b, [b.x, y + 0.2, b.z], { r: [0.12, 0.2, 0.05] }), P(G_.cyl(0.12, 0.12, 1.6, 8), 0x2f302b, [b.x + 0.4, y + 1.4, b.z - 1.4], { r: [1.2, 0.2, 0] }), P(G_.box(1.2, 0.6, 1.2), 0x3a3c33, [b.x, y + 1.55, b.z + 0.3], { r: [0.12, 0.6, 0.05] }));
        } else if (b.k === 'wall' || b.k === 'house') { const len = Math.max(b.hx, b.hz) * 2; for (let i = 0; i < Math.round(len / 0.7); i++) { const t = -len / 2 + (i + 0.5) * 0.7, x = b.hx > b.hz ? b.x + t : b.x, z = b.hx > b.hz ? b.z : b.z + t, hh = 0.8 + ((i * 7) % 5) * 0.32; g.add(P(G_.box(b.hx > b.hz ? 0.68 : 0.6, hh, b.hx > b.hz ? 0.6 : 0.68), (i % 2 ? 0x8c8070 : 0x7a6e60), [x, H(x, z) + hh / 2, z])); } }
        else if (b.k === 'pill') g.add(P(G_.box(3.2, 1.3, 2.8), 0x77756c, [b.x, y + 0.6, b.z]), P(G_.box(2.2, 0.18, 0.25), 0x111111, [b.x, y + 0.95, b.z + 1.41]), P(G_.box(3.5, 0.25, 3.1), 0x66645b, [b.x, y + 1.3, b.z]));
        else if (b.k === 'pit') g.add(P(G_.box(b.hx * 2, 1.6, b.hz * 2), 0x8d8a80, [b.x, H(b.x, b.z) + 0.6, b.z]), P(G_.box(b.hx * 2 + 0.1, 0.16, b.hz * 2 + 0.1), 0x6e6b62, [b.x, H(b.x, b.z) + 1.42, b.z]));
      }
      // duckboards in the trenches, posts and splintered trees on the field
      for (const t of TRENCHES) for (let k = 0; k < t.pts.length - 1; k++) { const [ax, az] = t.pts[k], [bx, bz] = t.pts[k + 1], len = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az); for (let s = 0.4; s < len; s += 0.7) { const x = ax + (bx - ax) * s / len, z = az + (bz - az) * s / len; if (Math.abs(x) > HX + 6) continue; parts[who(z)].add(P(G_.box(0.9, 0.05, 0.22), 0x5e4a33, [x, H(x, z) + 0.03, z], { r: [0, a + PI / 2, 0] })); } }
      for (let i = 0; i < 22; i++) { const x = (R() * 2 - 1) * (HX + 7), z = lerp(4, -118, R()); if (Math.abs(x) < HX - 1 && R() < 0.6) continue; if (Math.hypot(x - GUN.x, z - GUN.z) < PIT_R + 2) continue; const h = 1.6 + R() * 2.2; parts[who(z)].add(P(G_.cyl(0.1, 0.2, h, 6), 0x3b3128, [x, H(x, z) + h / 2, z], { r: [(R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3] }), P(G_.cyl(0.04, 0.07, 1, 5), 0x3b3128, [x + 0.3, H(x, z) + h * 0.7, z], { r: [0, 0, -0.9] })); }
      for (const z of [...WIRE_Z, ...WALL_Z]) for (let x = -HX; x <= HX + 0.01; x += 2.5) parts[who(z)].add(P(G_.box(0.08, 1.1, 0.08), 0x3e342a, [x, H(x, z) + 0.45, z], { r: [0, 0, 0.25] }), P(G_.box(0.08, 1.1, 0.08), 0x3e342a, [x, H(x, z) + 0.45, z], { r: [0, 0, -0.25] }));
      // the crossroads sign and the gun pit's rails
      parts[1].add(P(G_.cyl(0.06, 0.06, 2.4, 6), 0x4a3b2b, [CAP.x + 1.9, H(CAP.x + 1.9, CAP.z + 1.9) + 1.2, CAP.z + 1.9]), P(G_.box(1.2, 0.22, 0.05), 0x9b8a68, [CAP.x + 2.3, H(CAP.x, CAP.z) + 2.0, CAP.z + 1.9], { r: [0, 0, 0.1] }), P(G_.box(1.0, 0.22, 0.05), 0x9b8a68, [CAP.x + 1.5, H(CAP.x, CAP.z) + 1.65, CAP.z + 1.95], { r: [0, 0.5, -0.1] }));
      for (const s of [-0.8, 0.8]) parts[2].add(P(G_.box(0.12, 0.1, 22), 0x5a5148, [GUN.x + s, H(GUN.x, GUN.z) + 0.06, GUN.z - 4]));
      for (let z = GUN.z - 14; z < GUN.z + 6; z += 0.7) parts[2].add(P(G_.box(2.2, 0.07, 0.28), 0x4a3b2b, [GUN.x, H(GUN.x, z) + 0.02, z]));
      parts[3].add(P(G_.box(0.4, 0.1, 0.4), 0x000000, [0, -5, 0]));
      for (const g of parts) bakeIn(g);
    }
    // water in the deep craters (one draw call)
    {
      const wet = CRATERS.filter(c => c.wet), m = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 20).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: keep((() => { // the evening sky lying in a shell hole, muddy at the rim
        const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 40, 128); g.addColorStop(0, '#93765a'); g.addColorStop(0.35, '#62564a'); g.addColorStop(0.75, '#3f3c37'); g.addColorStop(1, '#2d2b28'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        for (const [a, b, q, w, l] of [[58, 30, 26, 9, 0.12], [54, 28, 18, 5, 0.14], [80, 48, 16, 3, 0.1], [70, 88, 36, 14, -0.12]]) { x.fillStyle = l > 0 ? `rgba(255,226,190,${l})` : `rgba(20,18,20,${-l})`; x.beginPath(); x.ellipse(a, b, q, w, -0.12, 0, 7); x.fill(); }
        x.globalCompositeOperation = 'destination-in'; const m = x.createRadialGradient(64, 64, 30, 64, 64, 64); m.addColorStop(0, 'rgba(0,0,0,.92)'); m.addColorStop(0.72, 'rgba(0,0,0,.8)'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, 128, 128);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      })()) })), Math.max(1, wet.length));
      const d = new THREE.Object3D(); wet.forEach((c, i) => { d.position.set(c.x, -c.d * 0.62, c.z); d.scale.setScalar(c.r * 0.72); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.count = wet.length; scene.add(m);
    }

    // ================= barbed wire: helix coils, one instanced mesh; a segment cut is a coil hidden =================
    const WIRE = [], WSEG = 2.5;
    // the coil is a flat ribbon wound round the belt, two triangles a step (as round tubes the wire was a quarter of the whole picture's triangles, twice with its shadow)
    const coilG = keep((() => { const N = 100, p = [], q = [], ix = []; for (let i = 0; i <= N; i++) { const t = i / N, a = t * PI * 2 * 9, x = -WSEG / 2 + t * WSEG, y = Math.sin(a), z = Math.cos(a); for (const e of [-0.026, 0.026]) { p.push(x + e, 0.4 + y * 0.38, z * 0.38); q.push(0, y, z); } if (i < N) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix); return g; })());
    for (const [r, z] of [...WIRE_Z, ...WALL_Z].entries()) for (let x = -HX + WSEG / 2, i = 0; x < HX; x += WSEG, i++) WIRE.push({ x, z, row: r, cut: false, prog: 0, gate: r >= WIRE_Z.length });
    const wireM = new THREE.InstancedMesh(coilG, keep(new THREE.MeshLambertMaterial({ color: 0x4a4742, side: THREE.DoubleSide })), WIRE.length); wireM.castShadow = L.sh; scene.add(wireM);
    function paintWire() { const d = new THREE.Object3D(); WIRE.forEach((w, i) => { d.position.set(w.x, H(w.x, w.z), w.z); d.rotation.set(0, (i % 3 - 1) * 0.06, 0); d.scale.setScalar(w.cut ? 0 : 1); d.updateMatrix(); wireM.setMatrixAt(i, d.matrix); }); wireM.instanceMatrix.needsUpdate = true; }
    paintWire();
    const wireAt = (x, z) => { for (const w of WIRE) if (!w.cut && Math.abs(z - w.z) < 0.62 && Math.abs(x - w.x) < WSEG / 2) return w; return null; };
    function cutWire(w, by) { if (w.cut) return; w.cut = true; paintWire(); puff(w.x, H(w.x, w.z) + 0.4, w.z, 3, 'dust'); if (by) { by.score += 3; by.cuts++; } ctx.tone({ type: 'square', f0: 1800, f1: 900, dur: 0.06, vol: 0.03 }); }

    // ================= solids: a coarse grid of which boxes are near =================
    const SG = 2, SGX = Math.ceil((TX * 2) / SG), SGZ = Math.ceil((Z0 - Z1) / SG), SCELL = Array.from({ length: SGX * SGZ }, () => []);
    const sc = (x, z) => clamp(Math.floor((x + TX) / SG), 0, SGX - 1) + clamp(Math.floor((Z0 - z) / SG), 0, SGZ - 1) * SGX;
    for (const b of SOL) for (let x = b.x - b.hx - 0.6; x <= b.x + b.hx + 0.6 + SG; x += SG) for (let z = b.z - b.hz - 0.6; z <= b.z + b.hz + 0.6 + SG; z += SG) { const k = sc(Math.min(x, b.x + b.hx + 0.6), Math.min(z, b.z + b.hz + 0.6)); if (!SCELL[k].includes(b)) SCELL[k].push(b); }
    const solidAt = (x, z) => { for (const b of SCELL[sc(x, z)]) if (Math.abs(x - b.x) < b.hx && Math.abs(z - b.z) < b.hz) return b; return null; };
    function push(o, rad) { for (const b of SCELL[sc(o.x, o.z)]) { const dx = o.x - b.x, dz = o.z - b.z, ox = b.hx + rad - Math.abs(dx), oz = b.hz + rad - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) o.x += Math.sign(dx || 1) * ox; else o.z += Math.sign(dz || 1) * oz; } } }
    // can this shooter see that spot? (sandbags you can see over; walls, steel and concrete you can't; right behind cover you shoot over it)
    function los(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), k = Math.ceil(d / 0.45); for (let i = 1; i < k; i++) { const t = i / k; if (t * d < 1.6) continue; const b = solidAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (b && !b.low) return false; } return true; }

    // ================= instanced pools: puffs, glows, tracers, grenades, rings, scorch marks =================
    const dum = new THREE.Object3D(), col = new THREE.Color();
    const soft = keep((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })());
    const inst = (geo, mat, max, opts = {}) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = !!opts.sh; if (opts.order) m.renderOrder = opts.order; m.setColorAt(0, col.set(0xffffff)); scene.add(m); return m; };
    const MAXP = 300, puffM = inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, opacity: 0.6 }), MAXP, { order: 3 });
    const glowM = inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 200, { order: 4 });
    const footM = inst(new THREE.RingGeometry(0.46, 0.6, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, fog: false }), 8, { order: 1 });
    const aimM = inst(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.2, 0), new THREE.Vector2(0, 0.3), new THREE.Vector2(0.2, 0), new THREE.Vector2(0, 0.1)])).rotateX(-PI / 2).rotateY(PI), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, fog: false, side: THREE.DoubleSide }), 8, { order: 1 });
    const flareM = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: soft, color: 0xfff0c8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); flareM.renderOrder = 5; flareM.visible = false; scene.add(flareM);
    const tracerM = inst(new THREE.BoxGeometry(0.07, 0.07, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 420, { order: 2 });
    const nadeM = inst(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), 40);
    // the shells' rings and the scorch marks lie ON the mud, bump for bump: as flat discs half of every ring was buried in it
    const drape = (slots, per, mat, order) => { const g = keep(new THREE.BufferGeometry()), pa = new THREE.BufferAttribute(new Float32Array(slots * per * 3), 3), ca = new THREE.BufferAttribute(new Float32Array(slots * per * 4), 4); pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('color', ca); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...mat }))); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return { m, g, pa, ca, per }; };
    // a sheet of rows x (seg + 1) points: row k at radius rad[k], as solid as al[k]
    const sheetIx = (ix, base, rows, seg) => { for (let k = 0; k < rows - 1; k++) for (let i = 0; i < seg; i++) { const q = base + k * (seg + 1) + i; ix.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); } };
    const lay = (D, v, x, z, rad, al, seg, c, turn = 0, wob = 0) => { for (let k = 0; k < rad.length; k++) for (let i = 0; i <= seg; i++, v++) { const a = i / seg * PI * 2 + turn, q = rad[k] * (1 + wob * Math.sin(a * 5 + turn) * (k / rad.length)), px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q; D.pa.array[v * 3] = px; D.pa.array[v * 3 + 1] = H(px, pz) + 0.05; D.pa.array[v * 3 + 2] = pz; D.ca.array[v * 4] = c.r; D.ca.array[v * 4 + 1] = c.g; D.ca.array[v * 4 + 2] = c.b; D.ca.array[v * 4 + 3] = al[k]; } return v; };
    const upload = (D, v0, k) => { for (const a of [D.pa, D.ca]) { a.addUpdateRange(v0 * a.itemSize, k * a.itemSize); a.needsUpdate = true; } };
    const RSEG = 32, RPER = (RSEG + 1) * 6, RMAX = 40, ringD = drape(RMAX, RPER, { fog: false }, 1); { const ix = []; for (let i = 0; i < RMAX; i++) { sheetIx(ix, i * RPER, 2, RSEG); sheetIx(ix, i * RPER + (RSEG + 1) * 2, 4, RSEG); } ringD.g.setIndex(ix); }
    let rings = 0; const RIX = RSEG * 6 * 4;
    function ringAt(x, z, r, k, hex) { if (rings >= RMAX) return; const v = lay(ringD, rings * RPER, x, z, [r * 0.88, r], [0.95, 0.95], RSEG, col.setHex(hex)); lay(ringD, v, x, z, [0, r * k * 0.33, r * k * 0.66, r * k], [0.2, 0.24, 0.3, 0.42], RSEG, col); rings++; }
    const SSEG = 14, SPER = (SSEG + 1) * 4, SMAX = 70, scorchD = drape(SMAX, SPER, {}, 0); { const ix = []; for (let i = 0; i < SMAX; i++) sheetIx(ix, i * SPER, 4, SSEG); scorchD.g.setIndex(ix); }
    let scorchI = 0; function scorch(x, z, r) { const v = (scorchI++ % SMAX) * SPER; lay(scorchD, v, x, z, [0, r * 0.45, r * 0.75, r * 1.1], [0.8, 0.66, 0.4, 0], SSEG, col.setHex(0x140f0a), Math.random() * 6, 0.22); upload(scorchD, v, SPER); }
    const P_ = [];
    function puff(x, y, z, k, kind, o = {}) {
      for (let i = 0; i < k; i++) {
        if (P_.length >= MAXP + 160) P_.shift();
        const a = Math.random() * PI * 2, s = Math.random();
        const p = kind === 'dust' ? { c: 0x6a5a44, add: false, L: 0.9 + s * 0.6, s0: 0.5, s1: 1.6 + s, v: 1.6, vy: 2.2 } : kind === 'smoke' ? { c: 0x2a2724, add: false, L: 1.6 + s * 1.1, s0: 0.9, s1: 3.0 + s * 1.2, v: 0.6, vy: 1.3 } : kind === 'fire' ? { c: 0xff7a2a, add: true, L: 0.45 + s * 0.3, s0: 0.9, s1: 0.2, v: 0.4, vy: 1.6 } : kind === 'flash' ? { c: 0xffc56a, add: true, L: 0.22, s0: (o.r || 2) * 1.5, s1: (o.r || 2) * 2.4, v: 0, vy: 0 } : kind === 'muzzle' ? { c: 0xffd27a, add: true, L: 0.06, s0: 0.55, s1: 0.3, v: 0, vy: 0 } : kind === 'heal' ? { c: 0x6dff9a, add: true, L: 0.7, s0: 0.3, s1: 0.05, v: 0.2, vy: 1.4 } : kind === 'green' ? { c: 0x5dff8a, add: false, L: 2.4, s0: 0.6, s1: 2.6, v: 0.3, vy: 0.9 } : kind === 'hit' ? { c: 0x4a3c2c, add: false, L: 0.4, s0: 0.3, s1: 0.9, v: 1.4, vy: 1.2 } : kind === 'spark2' ? { c: 0xffd890, add: true, L: 0.12, s0: 0.35, s1: 0.1, v: 2, vy: 1 } : { c: 0xd8d2c0, add: false, L: 0.5, s0: 0.25, s1: 0.8, v: 1, vy: 0.6 };
        const sp = p.v * (0.4 + Math.random()) * (o.sp || 1);
        P_.push({ x: x + (o.jx || 0) * (Math.random() - 0.5), y, z: z + (o.jx || 0) * (Math.random() - 0.5), vx: Math.cos(a) * sp, vy: p.vy * (0.5 + Math.random() * 0.8), vz: Math.sin(a) * sp, t: 0, ...p, c: o.c || p.c });
      }
    }
    // ----- tracers: everyone's bullets in one list -----
    const B = [];
    function fire(x, z, a, sp, dmg, own, f, o = {}) { if (B.length >= 400) return; B.push({ x, z, px: x, pz: z, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, life: (o.range || 15) / sp, dmg, own, f, trav: 0, pierce: o.pierce || 1, c: o.c || (own === 'p' ? 0xffe9a8 : 0xff6a3a), hit: null }); }
    const NADES = [], SHELLS = [];
    function lob(x, z, tx, tz, own, f, o = {}) { NADES.push({ x0: x, z0: z, x, z, tx, tz, y: 0.9, t: 0, T: o.T || 0.75, fuse: o.fuse ?? 0, own, f, r: o.r || 2.6, dmg: o.dmg || 9, landed: false }); }
    function shell(x, z, o = {}) { SHELLS.push({ x: clamp(x, -HX - 2, HX + 2), z, t: o.T || 1.7, T: o.T || 1.7, r: o.r || 2.3, dmg: o.dmg ?? 55, own: o.own || 'e', f: o.f || null, big: !!o.big, c: o.own === 'p' ? 0x58ffb0 : 0xff3b2a }); if (rich && !o.quiet) ctx.tone({ type: 'sine', f0: o.big ? 900 : 1500, f1: o.big ? 260 : 420, dur: (o.T || 1.7) * 0.9, vol: o.big ? 0.03 : 0.018 }); }
    let shake = 0, sndT = 0, boomK = 0, boomR = 0, boomX = 0, boomZ = 0; // (the newest blast lights the mud for a moment)
    const snd = (name, vol = 0.7, rate = 1) => ctx.sfx(ctx.hasSound(name) ? name : 'thud', vol, rate * (0.92 + Math.random() * 0.16));
    function boom(x, z, r, dmg, own, f, o = {}) {
      const y = H(x, z); puff(x, y + 0.5, z, 1, 'flash', { r }); puff(x, y + 0.3, z, Math.round(4 + r * 2), 'dust', { sp: r * 0.8, jx: r * 0.5 }); puff(x, y + 0.6, z, Math.round(2 + r), 'smoke', { jx: r * 0.6 }); puff(x, y + 0.4, z, 3, 'fire', { jx: r * 0.4 });
      scorch(x, z, r * (0.7 + Math.random() * 0.3)); if (r > 1.5 && r >= boomR) { boomR = r; boomK = 1; boomX = x; boomZ = z; }
      shake = Math.min(1.4, shake + r * (o.big ? 0.28 : 0.13)); if (sndT <= 0) { sndT = 0.05; snd(o.big || r > 2.8 ? 'tr-big' : 'tr-boom', o.big ? 0.95 : 0.55); }
      // the blast
      near(x, z, r + 0.5, e => { const d = Math.hypot(e.x - x, e.z - z); if (d < r) hurtE(e, dmg * (1 - d / r * 0.5), own === 'p' ? f : null, (e.x - x) / (d || 1) * 7, (e.z - z) / (d || 1) * 7); });
      for (const nst of NESTS) if (!nst.dead && nst.on && Math.hypot(nst.x - x, nst.z - z) < r + 0.6) hurtNest(nst, dmg * (own === 'p' ? 1.3 : 0.5), own === 'p' ? f : null);
      for (const p of F) { if (p.down || p.out) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < r) { const k = own === 'p' ? (o.ff ?? 0.4) : 1; hurtP(p, dmg * k * (1 - d / r * 0.55), 'blast', (p.x - x) / (d || 1) * 6, (p.z - z) / (d || 1) * 6); } }
      if (dmg > 0) for (const w of WIRE) if (!w.cut && !w.gate && Math.abs(w.z - z) < r * 0.8 && Math.abs(w.x - x) < r * 0.8 + 0.6) cutWire(w, own === 'p' ? f : null);
    }

    // ================= the Greycoats: four instanced meshes =================
    const MAXE = 150, E = [], free = [];
    // a long coat, a belt, a pack, arms round a rifle, a rimmed helmet and two legs that walk. The coat's colour is each man's own (grey-blue on brown mud, so they can be seen)
    const part = (g, r, gg = r, b = r) => { const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = r; c[i + 1] = gg; c[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const mix = l => { const g = BufferGeometryMerge(l); for (const x of l) x.dispose(); return g; }, coat = () => new THREE.MeshLambertMaterial({ vertexColors: true });
    const bodyM = inst(mix([part(G_.cyl(0.17, 0.33, 0.74, 10).translate(0, 0.73, 0), 1), part(G_.sph(0.22, 9, 6).scale(1.2, 0.62, 0.85).translate(0, 1.04, 0), 1), part(G_.cyl(0.262, 0.278, 0.07, 10).translate(0, 0.68, 0), 0.2, 0.15, 0.1), part(G_.box(0.3, 0.32, 0.17).translate(0, 0.9, -0.27), 0.5, 0.42, 0.32),
      part(G_.box(0.12, 0.4, 0.12).rotateX(-1.05).rotateY(-0.35).translate(0.27, 0.9, 0.17), 0.86), part(G_.box(0.12, 0.44, 0.12).rotateX(-1.2).rotateY(0.6).translate(-0.17, 0.92, 0.22), 0.86), part(G_.box(0.07, 0.09, 1.0).translate(0.12, 0.88, 0.46), 0.3, 0.2, 0.12), part(G_.box(0.03, 0.03, 0.34).translate(0.12, 0.9, 1.1), 1.2, 1.2, 1.2)]), coat(), MAXE, { sh: L.sh });
    const legM = inst(mix([part(G_.box(0.16, 0.4, 0.17).translate(0, -0.19, 0), 0.72), part(G_.box(0.17, 0.13, 0.28).translate(0, -0.38, 0.05), 0.16, 0.12, 0.09)]), coat(), MAXE * 2);
    const headM = inst(new THREE.SphereGeometry(0.2, 10, 8).translate(0, 1.22, 0), new THREE.MeshLambertMaterial(), MAXE);
    const helmM = inst(mix([new THREE.SphereGeometry(0.25, 12, 6, 0, PI * 2, 0, PI / 2).translate(0, 1.32, 0), G_.cyl(0.33, 0.35, 0.05, 14).translate(0, 1.33, 0)]), new THREE.MeshLambertMaterial(), MAXE);
    const legX = [-0.13, 0.13].map(x => new THREE.Matrix4().makeTranslation(x, 0.44, 0)), legR = new THREE.Matrix4(), legW = new THREE.Matrix4();
    for (let i = 0; i < MAXE; i++) { E.push({ on: false, i }); free.push(MAXE - 1 - i); }
    let live = 0;
    function spawnE(k, x, z, o = {}) {
      if (!free.length) return null; const t = ET[k], e = E[free.pop()];
      Object.assign(e, { on: true, k, t, hp: t.hp * (o.hpK || 1), x, z, vx: 0, vz: 0, kx: 0, kz: 0, face: o.face ?? 0, st: o.st || 'push', ax: o.ax ?? x, az: o.az ?? z, goal: o.goal || null, cd: t.cd ? lerp(t.cd[0], t.cd[1], Math.random()) * 0.6 : 0, burst: 0, fall: 0, side: 0, stuck: 0, amp: 0, see: true, seeT: Math.random() * 0.3, ph: Math.random() * 6, sk: SKINS[(Math.random() * SKINS.length) | 0], tg: null }); live++;
      return e;
    }
    function killE(e, by) { if (e.fall) return; e.fall = 0.001; e.hp = 0; puff(e.x, H(e.x, e.z) + 0.4, e.z, 2, 'hit', { jx: 0.4 }); if (by) { by.kills++; by.score += e.t.pts; } if (Math.random() < 0.5) ctx.tone({ type: 'triangle', f0: 260, f1: 120, dur: 0.08, vol: 0.025 }); }
    function hurtE(e, dmg, by, kx = 0, kz = 0) { if (!e.on || e.fall) return; e.hp -= dmg; e.kx += kx; e.kz += kz; e.fl = 0.14; if (e.hp <= 0) killE(e, by); }
    // spatial hash for the army
    const HC = 2, HGX = Math.ceil(TX * 2 / HC), HGZ = Math.ceil((Z0 - Z1) / HC), HEAD = new Int32Array(HGX * HGZ), NEXT = new Int32Array(MAXE);
    const hk = (x, z) => clamp(Math.floor((x + TX) / HC), 0, HGX - 1) + clamp(Math.floor((Z0 - z) / HC), 0, HGZ - 1) * HGX;
    function hash() { HEAD.fill(-1); for (const e of E) if (e.on && !e.fall) { const k = hk(e.x, e.z); NEXT[e.i] = HEAD[k]; HEAD[k] = e.i; } }
    function near(x, z, r, fn) { const i0 = clamp(Math.floor((x - r + TX) / HC), 0, HGX - 1), i1 = clamp(Math.floor((x + r + TX) / HC), 0, HGX - 1), j0 = clamp(Math.floor((Z0 - z - r) / HC), 0, HGZ - 1), j1 = clamp(Math.floor((Z0 - z + r) / HC), 0, HGZ - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let q = HEAD[j * HGX + i]; q >= 0; q = NEXT[q]) fn(E[q]); }

    // ================= machine-gun nests (and the big gun's guards) =================
    const NESTS = [...NESTS1.map(([x, z]) => ({ x, z, stage: 1 })), ...NESTS3.map(([x, z]) => ({ x, z, stage: 3 }))].map(o => {
      const gun = Gp(P(G_.cyl(0.05, 0.05, 1.3, 6), 0x1e1f1c, [0, 0, 0.55], { r: [PI / 2, 0, 0] }), P(G_.box(0.26, 0.26, 0.6), 0x2b2d28, [0, 0, -0.1]), P(G_.box(0.5, 0.42, 0.05), 0x3c4136, [0, 0.05, 0.25]), P(G_.box(0.04, 0.5, 0.04), 0x1e1f1c, [0, -0.3, 0]));
      bake(gun, [], { shadows: L.sh }); gun.position.set(o.x, H(o.x, o.z) + 0.75, o.z - 0.1); gun.rotation.y = 0; scene.add(gun);
      const crew = spawnE('rifle', o.x, o.z - 0.6, { st: 'gunner', face: 0 }); crew.hp = 1e9;
      return { ...o, gun, crew, hp: 60 + n * 9, max: 60 + n * 9, face: 0, cd: 0, on: false, dead: false, fireT: 2.2, rest: 0, smoke: 0 };
    });
    function hurtNest(nst, dmg, by) {
      if (nst.dead || !nst.on) return; nst.hp -= dmg; nst.hit = 0.15;
      if (nst.hp <= 0) {
        nst.dead = true; nst.crew.hp = 0; killE(nst.crew, null); nst.gun.rotation.x = 0.6; boom(nst.x, nst.z - 0.3, 1.6, 0, 'p', null); nst.smoke = 1; puff(nst.x, 1.2, nst.z, 6, 'fire', { jx: 1.2, sp: 2 }); shake = Math.min(1.4, shake + 0.5); if (!ctx.test) slow = Math.max(slow, 0.35); if (by) ctx.vibrate(by.seat, 160);
        if (stage === 1 && !pushed.has(1)) bigPush(1);
        if (by) { by.score += 6; by.nests++; } dispatch(by ? `${by.seat.name} silenced a machine gun` : 'A machine gun went quiet', by);
      }
    }

    // ================= the squad =================
    const BACKPACK = () => Gp(P(G_.box(0.42, 0.5, 0.24), 0x4b4a33, [0, 0, 0]), P(G_.cyl(0.015, 0.015, 0.9, 4), 0x111111, [0.14, 0.55, 0]), P(G_.box(0.3, 0.12, 0.05), 0x2a2a22, [0, 0.1, 0.13]));
    const JOBS = dealJobs(players, ctx.test || ctx.opt('trenchjobs', 1) < 1);
    const F = players.map((seat, i) => {
      const r = ROLES[JOBS[i]], ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); ch.root.scale.setScalar(1.15); ch.root.rotation.order = 'YXZ'; scene.add(ch.root);
      const prop = bake(weaponProp(r.k), [], { shadows: false }); prop.rotation.set(PI / 2, 0, 0); ch.hold(prop);
      let pack = null; if (r.k === 'radio' || r.k === 'medic') { pack = bake(r.k === 'radio' ? BACKPACK() : Gp(P(G_.box(0.36, 0.34, 0.2), 0xe8e2d0, [0, 0, 0]), P(G_.box(0.37, 0.08, 0.21), 0x3a8a4a, [0, 0, 0])), [], { shadows: false }); pack.position.set(0, ch.hip + 0.45, -0.3); ch.root.add(pack); }
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.45 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const help = ctx.nameTag(`${seat.name} IS DOWN`, '#FF5A48', { scale: 1.6 }); help.userData.aeTag = 1; help.position.y = ch.height + 0.35; help.visible = false; ch.root.add(help);
      return { seat, ch, r, prop, pack, tag, help, idx: i, x: (i - (n - 1) / 2) * 1.7, z: 8, vx: 0, vz: 0, face: PI, hp: 100, hurtT: 9, down: false, out: false, rev: 0, bleed: 0, downs: 0, kills: 0, score: 0, cuts: 0, nests: 0, revives: 0, plants: 0, cd: Math.random() * 0.3, inv: 0, aimT: 0, actT: 4 + i * 0.6, want: 0, wantD: 0, dive: 0, diveT: 0, dx: 0, dz: 0, auto: 0, downT: 0, callT: 0, buzzT: 0, ringed: false, stuck: 0, lx: 0, lz: 0, sideT: 0, sd: 1, msg: '', hpK: -1, padK: '', tg: null, tgT: Math.random() * 0.2, kb: 0, bt: Math.random() };
    });
    // a phone's top bar: its line of words, and how much life is left
    function tell(f, msg) { f.msg = msg; f.hpK = -1; bar(f); }
    function bar(f) { const k = f.out || f.down ? 0 : Math.ceil(f.hp / 10) / 10; if (k === f.hpK) return; f.hpK = k; ctx.status(f.seat, { msg: f.msg, hp: k }); }
    function hurtP(p, dmg, why, kx = 0, kz = 0) {
      if (p.down || p.out || p.inv > 0 || phase !== 'play') return; if (p.dive > 0) { if (why !== 'blast') return; dmg *= 0.5; }
      if (why !== 'blast' && inCover(p.x, p.z)) dmg *= 0.55; dmg *= (SOFT[n] ?? 1) * heat();
      p.hp -= dmg; p.hurtT = 0; p.hitT = 0.25; p.vx += kx; p.vz += kz; p.ch.st.squash = Math.min(1, p.ch.st.squash + 0.5); if (p.buzzT <= 0) { p.buzzT = 0.35; ctx.vibrate(p.seat, dmg > 25 ? 160 : 60); }
      if (p.hp <= 0) downP(p, why);
    }
    function downP(p, why) {
      p.hp = 0; p.down = true; p.downs++; p.rev = 0; p.bleed = 0; p.downT = 0; p.dive = 0; p.auto = 0; ctx.vibrate(p.seat, 320); snd('tr-down', 0.5);
      tell(p, 'DOWN! Crawl to a friend'); dispatch(`${p.seat.name} is down${why === 'wire' ? ' in the wire' : ''}`, p, true);
    }
    function getUp(f, by, hp = 55) { f.down = false; f.hp = hp; f.inv = 2; f.rev = 0; f.bleed = 0; f.help.visible = false; if (by) { by.score += 4; by.revives++; dispatch(`${by.seat.name} got ${f.seat.name} back up`, by); } tell(f, 'Back in it'); ctx.vibrate(f.seat, 80); puff(f.x, 1, f.z, 6, 'heal', { jx: 0.6 }); }

    // ================= the sergeant (opening scene only), the flag and the big gun =================
    const sarge = ctx.makeChar({ head: 7, arms: 2, legs: 1, color: 6 }, { shadows: false }); sarge.root.position.set(-8.4, H(-8.4, 8.2), 8.2); sarge.root.rotation.y = PI / 2; scene.add(sarge.root);
    
    const flag = (() => {
      const g = new THREE.Group(), pole = P(G_.cyl(0.05, 0.05, 3.2, 6), 0x5b4a35, [0, 1.6, 0]); g.add(pole); bake(g, [], { shadows: L.sh });
      const c = document.createElement('canvas'); c.width = 128; c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#FF6A2B'; x.fillRect(0, 0, 128, 80); x.fillStyle = '#0E1512'; x.font = '800 54px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('AE', 64, 60);
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
      const cloth = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.4, 0.85, 8, 1).translate(0.72, 0, 0)), keep(new THREE.MeshLambertMaterial({ color: 0x6c6c62, side: THREE.DoubleSide, map: t }))); cloth.position.y = 1.0; g.add(cloth);
      g.position.set(CAP.x, H(CAP.x, CAP.z), CAP.z); scene.add(g); return { g, cloth, mat: cloth.material, base: cloth.geometry.attributes.position.array.slice() };
    })();
    const thunder = (() => { // OLD THUNDER: a railway gun in a concrete pit
      const base = Gp(P(G_.box(3.4, 1.4, 6.2), 0x4a4d45, [0, 0.9, 0]), ...[-2.4, -0.8, 0.8, 2.4].flatMap(z => [-1, 1].map(s => P(G_.cyl(0.45, 0.45, 0.3, 14), 0x232420, [s * 1.6, 0.45, z], { r: [0, 0, PI / 2] }))), P(G_.box(3.0, 0.5, 4.4), 0x3d4039, [0, 1.85, 0.4]));
      bake(base, [], { shadows: L.sh }); const y = H(GUN.x, GUN.z); base.position.set(GUN.x, y, GUN.z); scene.add(base);
      const turret = Gp(P(G_.box(2.6, 1.5, 3.0), 0x575a50, [0, 0.4, -0.4]), P(G_.cyl(0.5, 0.62, 10, 16), 0x3c3f38, [0, 0.35, 5.2], { r: [PI / 2, 0, 0] }), P(G_.cyl(0.66, 0.66, 0.8, 16), 0x2f322c, [0, 0.35, 10.0], { r: [PI / 2, 0, 0] }), P(G_.box(2.8, 0.25, 0.6), 0x2f322c, [0, 1.2, -1.6]));
      bake(turret, [], { shadows: L.sh }); turret.position.set(GUN.x, y + 2.5, GUN.z + 0.4); turret.rotation.set(-0.34, 0, 0); scene.add(turret);
      return { turret, cd: 6, dead: false, yaw: 0 };
    })();
    const CH = CHARGES.map(([x, z]) => {
      const m = bake(Gp(P(G_.box(0.55, 0.4, 0.4), 0x7a2a1a, [0, 0.2, 0]), P(G_.box(0.56, 0.06, 0.41), 0x222222, [0, 0.25, 0]), P(G_.sph(0.06), 0xff2a1a, [0.15, 0.44, 0.1])), [], { shadows: false });
      m.position.set(x, H(x, z), z); m.visible = false; scene.add(m); return { x, z, p: 0, done: false, on: false, m, by: null };
    });
    // objective markers (tall beams) and progress rings, one instanced mesh each
    const beamM = inst(new THREE.CylinderGeometry(0.2, 0.32, 5, 10, 1, true).translate(0, 2.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), 6, { order: 1 });
    const tickM = inst(new THREE.BoxGeometry(0.16, 0.05, 0.42), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 420, { order: 1 });

    const SIGN = {}; for (const [k, t] of [['gun', 'MACHINE GUN'], ['flag', 'THE FLAG'], ['charge', 'CHARGE HERE']]) SIGN[k] = Array.from({ length: k === 'charge' ? 3 : k === 'gun' ? 2 : 1 }, () => { const o = ctx.nameTag(t, '#FFB36B', { scale: 1.7 }); o.visible = false; o.userData.aeTag = 1; scene.add(o); return o; });

    // ================= rain and drifting ash: one line set that follows the camera =================
    const RAIN = 700, rainPos = new Float32Array(RAIN * 6), rainSeed = new Float32Array(RAIN * 3);
    for (let i = 0; i < RAIN; i++) { rainSeed[i * 3] = (Math.random() - 0.5) * 44; rainSeed[i * 3 + 1] = Math.random() * 16; rainSeed[i * 3 + 2] = (Math.random() - 0.5) * 40; }
    const rainG = keep(new THREE.BufferGeometry()); rainG.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
    const rain = new THREE.LineSegments(rainG, keep(new THREE.LineBasicMaterial({ color: 0x9fa6a8, transparent: true, opacity: 0.32, depthWrite: false }))); rain.frustumCulled = false; scene.add(rain);

    // ================= the HUD: a field dispatch =================
    hud.innerHTML = `<div class="vig"></div><div class="lb t"></div><div class="lb b"></div>
      <div class="ord"><i>FIELD ORDERS · <span class="pu">PUSH 1 OF 3</span></i><b>OVER THE TOP</b><em></em><div class="bar"><u></u></div></div>
      <div class="tix"><i>REINFORCEMENTS</i><div class="tg"></div></div>
      <div class="feed"></div>
      <div class="squad">${F.map(f => `<div style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${f.r.name}</em><i><b></b></i><u>0</u><s><b></b></s></div>`).join('')}</div>
      <div class="card"><em></em><h2></h2><p></p></div><div class="sub"></div><div class="skip"></div><div class="flash"></div><div class="warn"></div><div class="way"><b></b><span></span></div>`;
    const $ = s => hud.querySelector(s), el = { ordP: $('.ord .pu'), ordB: $('.ord b'), ordE: $('.ord em'), bar: $('.ord .bar u'), tix: $('.tix .tg'), feed: $('.feed'), rows: [...hud.querySelectorAll('.squad div')], card: $('.card'), sub: $('.sub'), skip: $('.skip'), flash: $('.flash'), warn: $('.warn'), way: $('.way'), wayT: $('.way span') };
    let subT = 0, cardT = 0;
    function say(who, text, secs = 2.6) { el.sub.innerHTML = (who ? `<b>${esc(who)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = secs; }
    function card(k, h, p = '', secs = 2.6) { el.card.querySelector('em').textContent = k; el.card.querySelector('h2').textContent = h; el.card.querySelector('p').textContent = p; el.card.style.animationDuration = (secs + 0.4) + 's'; el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on'); cardT = secs + 0.4; }
    function flashScr(a = 0.5, c = '#fff') { el.flash.style.background = c; el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .45s'; el.flash.style.opacity = 0; }
    function dispatch(text, p, bad) { const d = document.createElement('div'); if (bad) d.className = 'bad'; if (p) d.style.setProperty('--pc', ctx.color(p.seat)); d.textContent = text; el.feed.prepend(d); while (el.feed.children.length > 5) el.feed.lastChild.remove(); setTimeout(() => d.remove(), 4200); }
    let hudKey = '', wayK = '';
    function orders() {
      const s = Math.max(1, stage); let head = '', line = '', k = 0;
      if (s === 1) { const left = NESTS.filter(o => o.stage === 1 && !o.dead).length; head = 'SILENCE THE GUNS'; line = `${2 - left} / 2 MACHINE GUNS`; k = (2 - left) / 2; }
      else if (s === 2) { head = capT > 0 ? 'HOLD THE CROSSROADS' : 'TAKE THE CROSSROADS'; line = capFoe ? 'CONTESTED: CLEAR THEM OUT' : capIn ? `${capIn} OF YOU ON THE FLAG` : 'STAND BY THE FLAG'; k = cap; }
      else if (s === 3) { const d = CH.filter(c => c.done).length; head = fuse > 0 ? 'GET CLEAR!' : 'PLANT THE CHARGES'; line = fuse > 0 ? `${Math.ceil(fuse)}… GET OUT OF THE PIT` : `${d} / 3 CHARGES`; k = fuse > 0 ? 1 - fuse / FUSE : (d + Math.max(...CH.map(c => c.done ? 0 : c.p))) / 3; }
      const key = `${s}|${head}|${line}|${(k * 50) | 0}`; if (key === hudKey) return; hudKey = key;
      el.ordP.textContent = `PUSH ${s} OF 3`; el.ordB.textContent = head; el.ordE.textContent = line; el.bar.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; hud.classList.toggle('alarm', s === 3 && fuse > 0);
    }
    let tixKey = '';
    function paintTix() { const key = `${tickets}/${TIX}`; if (key === tixKey) return; tixKey = key; el.tix.innerHTML = Array.from({ length: Math.max(TIX, tickets) }, (_, i) => `<b class="${i < tickets ? '' : 'gone'}"></b>`).join('') + `<span>${tickets}</span>`; }

    // ================= the camera: gameplay framing, shake, and cinematic shots =================
    const cam = { x: 0, z: 8, h: 24 }, gp = new THREE.Vector3(), gl = new THREE.Vector3();
    function gameCam(pos, look) {
      const up = F.filter(f => !f.out); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of (up.length ? up : F)) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
      const tx = clamp((x0 + x1) / 2 * 0.55, -5, 5), th = clamp(12.6 + Math.max(z1 - z0, (x1 - x0) * 0.62) * 0.72, 15, 25), foot = th * 0.25, tz = clamp((z0 + z1) / 2 - 2.2 + clamp((z1 - z0) / 2 + 2.6 - foot, 0, 3), LIMIT[stage] + 6, 5); // close when they stick together, back when they scatter (the last soldier is kept above the cards, but one who stands still must never hold the rest back)
      return { tx, tz, th, foot, set(p, l) { p.set(tx, th, tz + th * 0.68); l.set(tx, 0, tz - 1.2); } };
    }
    const shots = []; let shotI = 0, shotT = 0, cineAfter = null, cineName = '', skipVotes = new Set(), cineFrom = null;
    const cp = new THREE.Vector3(), cl = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    function cine(name, list, after) {
      if (!CINE && name !== 'end') { for (const s of list) if (s.at) s.at(); after && after(); return; }
      phase = 'cine'; cineName = name; shots.length = 0; shots.push(...list.map(s => ({ ...s, d: s.d * (ctx.test ? 0.4 : 1) }))); shotI = 0; shotT = 0; cineAfter = after; skipVotes = new Set(); cineFrom = null;
      hud.classList.add('cine'); for (const f of F) if (!f.out) f.padK = '', ctx.screen(f.seat, { kind: 'one', label: { label: 'SKIP', sub: 'half the squad skips the scene' } });
      paintSkip(); startShot();
    }
    function startShot() { const s = shots[shotI]; if (!s) return; s.done = new Set(); if (s.at) s.at(); if (s.sub) say(s.sub[0], s.sub[1], s.d + 0.2); if (s.card) card(...s.card); cineFrom = { p: camera.position.clone(), l: cl.clone() }; }
    function endCine() {
      if (phase !== 'cine') return; for (let i = shotI; i < shots.length; i++) for (const [t, fn] of shots[i].ev || []) if (!(shots[i].done && shots[i].done.has(t))) { if (shots[i].must) fn(); }
      hud.classList.remove('cine'); el.skip.textContent = ''; phase = 'play'; const a = cineAfter; cineAfter = null; a && a(); if (phase === 'play' && !ending) playScreens();
    }
    const humans = () => F.filter(f => !f.seat.bot && !f.out && f.seat.on !== false);
    function paintSkip() { const h = humans().length, need = Math.max(1, Math.ceil(h / 2)); el.skip.textContent = h ? `SKIP ${skipVotes.size} / ${need}` : ''; }
    function cineStep(dt) {
      const s = shots[shotI]; if (!s) { endCine(); return; }
      shotT += dt; const k = clamp(shotT / s.d, 0, 1), e = ease(k);
      for (const [t, fn] of s.ev || []) if (shotT >= t * (ctx.test ? 0.4 : 1) && !s.done.has(t)) { s.done.add(t); fn(); }
      if (s.toGame) { const g = gameCam(); g.set(tmpA, tmpB); cp.copy(cineFrom.p).lerp(tmpA, e); cl.copy(cineFrom.l).lerp(tmpB, e); }
      else { cp.set(...s.p0).lerp(tmpA.set(...s.p1), e); cl.set(...s.l0).lerp(tmpB.set(...(s.l1 || s.l0)), e); }
      if (shotT >= s.d) { shotI++; shotT = 0; if (shotI >= shots.length) endCine(); else startShot(); }
      // skip votes from people (bots never skip)
      for (const f of humans()) { const c = ctx.ctl(f.seat); if (c.pressed(0) && !skipVotes.has(f.seat.uid)) { skipVotes.add(f.seat.uid); paintSkip(); ctx.sfx('click', 0.5); } }
      if (humans().length && skipVotes.size >= Math.ceil(humans().length / 2) && phase === 'cine') endCine();
    }
    // a phone in the battle: the stick, DIVE and the job's move; down, it crawls, shouts, or gives up and comes back from the rear
    function padFor(f) {
      const key = f.out ? 'out' : f.down ? `down${tickets > 0}` : `up${f.actT <= 0}`; if (key === f.padK || phase !== 'play') return; f.padK = key;
      if (f.out) ctx.screen(f.seat, { kind: 'wait', title: 'OUT OF THE FIGHT', body: stage < 3 ? 'No reinforcements left. You are back when the next push starts.' : 'No reinforcements left. Cheer the boys on.' });
      else if (f.down) ctx.screen(f.seat, { kind: 'stick', hint: 'Crawl to a friend', buttons: [{ label: 'HELP!', sub: 'shout' }, tickets > 0 ? { label: 'COME BACK', sub: 'uses a reinforcement' } : { label: 'HOLD ON', sub: 'no reinforcements left' }] });
      else ctx.screen(f.seat, { kind: 'stick', hint: `${f.r.name} · your gun fires by itself`, buttons: [{ label: 'DIVE', sub: 'dodge the shells' }, { label: f.r.act[0], sub: f.actT <= 0 ? f.r.act[1] : 'not ready yet' }] });
    }
    function playScreens() { for (const f of F) { f.padK = ''; padFor(f); if (!f.out) tell(f, `${['', 'Silence both guns', 'Stand on the flag', 'Stand on a charge'][Math.max(1, stage)]}`); } }

    // ================= the battle's state =================
    let idleT = 0, idleK = '', reach = 99;
    let flare = null, flareT = 7, farT = 3, farK = 0;
    let T = 0, phase = 'intro', stage = 0, cleared = false, later = null, slow = 0, overT = 0, won = false, artT = 6, waveT = 0, capIn = 0, capFoe = false, cap = 0, capT = 0, fuse = 0, overHow = '';
    const BLEED = 10, FUSE = ctx.test ? 3 : 8, TIX = Math.max(1, ctx.opt('trenchtix', (n > 2 ? 2 : 3) + Math.ceil(n * 0.55))); let tickets = TIX;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, E, NESTS, WIRE, CH, CAP, SOL, CHARGES,
      get phase() { return phase; }, get stage() { return stage; }, get cap() { return cap; }, set cap(v) { cap = v; }, get tickets() { return tickets; }, get fuse() { return fuse; }, get live() { return live; }, get cineName() { return cineName; }, get won() { return won; },
      place(i, x, z) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; }, skip: () => endCine(), shell: (x, z, o) => shell(x, z, o), spawn: (k, x, z, o) => spawnE(k, x, z, o), down: i => downP(F[i], 'test'), get idle() { return idleT; }, set idle(v) { idleT = v; }, act: i => { F[i].actT = 0; F[i].want = 0.3; }, dive: i => { F[i].diveT = 0; F[i].wantD = 0.3; },
      goto(s) { setStage(s); }, clear: () => clearArmy(), H, wireAt, inCover,
    };

    // ----- the pushes -----
    function clearArmy() { for (const e of E) if (e.on && e.st !== 'gunner') { e.on = false; free.push(e.i); live--; } NADES.length = 0; SHELLS.length = 0; B.length = 0; }
    function bringUp(z) { F.forEach((f, i) => { if (f.z > z) { f.x = clamp(f.x, -HX + 1, HX - 1); f.z = z + (i % 2) * 0.8; f.vx = f.vz = 0; } }); }
    function defenders(s, k) { const spots = HOLD[s]; for (let i = 0; i < k; i++) { const [x, z] = spots[i % spots.length], jx = i >= spots.length ? (Math.random() - 0.5) * 1.6 : 0; spawnE(i % 9 === 4 ? 'officer' : i % 5 === 3 ? 'nade' : 'rifle', x + jx, z, { st: 'hold', face: 0, hpK: 1 + (s - 1) * 0.25 }); } }
    function setStage(s) {
      if (s > 1 && stage > 0) { // a fresh push: everybody is back on their feet, and a few more come up from the rear
        tickets += 1 + (n / 4 | 0); for (const f of F) if (f.down || f.out) { f.out = false; getUp(f, null, 100); f.ch.root.visible = true; } else f.hp = 100;
      }
      reach = 99; stage = s; cleared = false; later = null; clearArmy(); for (const nst of NESTS) nst.on = nst.stage === s && !nst.dead; artT = 5;
      for (const w of WIRE) if (w.gate && w.row - WIRE_Z.length < s - 1 && !w.cut) w.cut = true; paintWire();
      if (s >= 2) for (const w of WIRE) if (!w.gate) w.cut = true;
      if (s >= 2) for (const nst of NESTS) if (nst.stage === 1 && !nst.dead) { nst.dead = true; nst.crew.hp = 0; killE(nst.crew, null); nst.gun.rotation.x = 0.6; nst.smoke = 1; }
      paintWire(); bringUp(START[s]);
      if (s === 1) defenders(1, Math.round((6 + n * 2.5) * HARD));
      else if (s === 2) { defenders(2, Math.round((5 + n * 1.7) * HARD)); waveT = 10; cap = 0; capT = 0; }
      else if (s === 3) { defenders(3, Math.round((4 + n * 1.5) * HARD)); waveT = 8; thunder.cd = 5; fuse = 0; }
      hudKey = ''; orders();
    }
    // the opening scene
    function opening() {
      F.forEach((f, i) => { f.x = -4.6 + i * (9.6 / Math.max(1, n - 1 || 1)) * (n > 1 ? 1 : 0); f.z = 8.3; f.face = PI; });
      const shellsEv = [[0.5, () => shell(-3, -12, { T: 0.6, quiet: true, dmg: 0 })], [1.6, () => shell(5, -22, { T: 0.6, quiet: true, dmg: 0 })], [2.7, () => shell(-7, -4, { T: 0.6, quiet: true, dmg: 0 })]];
      const again = !ctx.test && showings++ > 0; if (again) { sarge.st.move = 'sit'; sarge.root.rotation.z = 0.2; } // the second time tonight only the whistle blows
      cine('open', [
        { d: 4.2, p0: [9, 13, -44], l0: [0, 0, -22], p1: [3, 10, -24], l1: [0, 0, 2], card: ['A NUNCHUCK WAR PICTURE', 'TRENCH', 'somewhere in the mud · 05:58', 3.6], ev: shellsEv, long: true },
        { d: 4.4, p0: [-7, 1.3, 5.3], l0: [-5, 0.55, 8.4], p1: [5, 1.3, 5.3], l1: [7, 0.55, 8.4], sub: ['SARGE', 'Right, lads. When the whistle goes, we go. Any questions? No? Good.'], long: true },
        { d: 3.4, p0: [-5.4, 1.0, 7.7], l0: [-8.4, 0.45, 8.2], p1: [-6.2, 0.8, 7.9], l1: [-8.4, 0.3, 8.2], sub: ['SARGE', 'Remember: keep your head d…'], ev: [[1.2, () => { shell(-9.6, 6.6, { T: 0.35, quiet: true, dmg: 0 }); }], [1.6, () => { sarge.st.move = 'sit'; sarge.root.rotation.z = 0.2; say('SARGE', '…ah. Bother. You lot are in charge now.', 2); }]], must: true, long: true },
        { d: 3.2, p0: [0, 2.8, 3.6], l0: [0, 1.3, 8.2], p1: [0, 3.6, 2.6], l1: [0, 1.0, 8.2], sub: ['', '[ somebody finds the whistle ]'], ev: [[0.5, whistle], [1.1, () => card('PUSH 1 OF 3', 'OVER THE TOP', 'cut the wire · silence the guns', 2.4)]] },
        { d: 1.7, toGame: true },
      ].filter(q => !(again && q.long)), () => { setStage(1); snd('tr-big', 0.5); });
    }
    function whistle() { if (!rich && ctx.test) return; for (let i = 0; i < 3; i++) ctx.tone({ type: 'sine', f0: 2300, f1: 2500, dur: 0.18, vol: 0.05, at: i * 0.22 }); ctx.tone({ type: 'sine', f0: 2400, f1: 2350, dur: 0.6, vol: 0.05, at: 0.7 }); }
    function toStage2() {
      setStage(2);
      cine('s2', [
        { d: 3.4, p0: [0, 18, -30], l0: [0, 0, -44], p1: [0, 13, -50], l1: [0, 0, -63], sub: ['RADIO', 'The guns are quiet. Good show, whoever you are.'], card: ['PUSH 2 OF 3', 'THE CROSSROADS', 'take the flag · hold it', 2.8] },
        { d: 2.8, p0: [-3.6, 2.3, -57], l0: [0, 1.6, -62], p1: [3.4, 2.0, -57.4], l1: [0, 1.4, -62], sub: ['RADIO', 'Take the crossroads and hold it till that flag is ours.'] },
        { d: 1.6, toGame: true },
      ]);
    }
    function toStage3() {
      setStage(3);
      cine('s3', [
        { d: 3.6, p0: [-6, 12, -74], l0: [0, 2, -92], p1: [-9, 9, -86], l1: [0, 3, -100], sub: ['RADIO', 'Hear that? That is OLD THUNDER. It has been shelling the valley all morning.'], ev: [[1.1, () => thunderFire(true)]] },
        { d: 3.0, p0: [9, 6, -93], l0: [0, 2.5, -100], p1: [7, 4.6, -105], l1: [0, 2, -100], sub: ['RADIO', 'Three charges on the gun. Then run.'], card: ['PUSH 3 OF 3', 'OLD THUNDER', 'plant three charges · then run', 2.8] },
        { d: 1.6, toGame: true },
      ]);
    }
    function thunderFire(show) {
      const t = thunder.turret, m = new THREE.Vector3(0, 0.35, 10.4).applyMatrix4(t.matrixWorld);
      puff(m.x, m.y, m.z, 1, 'flash', { r: 3 }); puff(m.x, m.y, m.z, 5, 'dust', { jx: 1.5, sp: 2 }); shake = Math.min(1.6, shake + 0.8); flashScr(0.35, '#ffd9a0'); snd('tr-big', 0.9, 0.7);
      t.position.z = GUN.z + 0.4 + 0.8; // recoil
      if (show) return;
      const up = F.filter(f => !f.down && !f.out); if (!up.length) return; const p = up[(Math.random() * up.length) | 0];
      shell(p.x + (Math.random() - 0.5) * 2, p.z + (Math.random() - 0.5) * 2, { T: 2.4, r: 3.3, dmg: 70, big: true });
    }
    function win() {
      if (phase === 'over' || won) return; won = true; fuse = 0;
      for (const f of F) if (!f.down && !f.out && Math.hypot(f.x - GUN.x, f.z - GUN.z) < PIT_R + 1.5) downP(f, 'blast');
      for (const e of E) if (e.on && !e.fall && Math.hypot(e.x - GUN.x, e.z - GUN.z) < 16) killE(e, null);
      const lineup = () => { const up = F; up.forEach((f, i) => { f.x = (i - (n - 1) / 2) * 1.25; f.z = -88.2 - (i % 2) * 0.4; f.face = 0; f.down = false; f.out = false; f.hp = 100; f.help.visible = false; f.vx = f.vz = 0; }); flag.g.position.set(0.6, H(0.6, -89.6), -89.6); flag.mat.color.set(0xffffff); flag.g.scale.setScalar(1); };
      slow = 1.4; ending = true;
      cine('end', [
        { d: 3.0, p0: [-12, 9, -84], l0: [0, 2, -100], p1: [-10, 7.5, -88], l1: [0, 2.5, -100], ev: [[0, () => boom(GUN.x - 2, GUN.z + 1, 3, 0, 'p', null, { big: true })], [0.35, () => boom(GUN.x + 2, GUN.z + 1, 3, 0, 'p', null, { big: true })], [0.7, () => { boom(GUN.x, GUN.z - 4, 3.4, 0, 'p', null, { big: true }); flashScr(0.7, '#ffe0a0'); thunder.dead = true; }], [1.2, () => boom(GUN.x, GUN.z + 5, 4, 0, 'p', null, { big: true })]], must: true },
        { d: 4.6, p0: [0, 2.0, -81.2], l0: [0, 1.3, -88.6], p1: [0, 2.9, -79.6], l1: [0, 1.5, -89], at: lineup, sub: ['RADIO', '…hello? Who IS this? Who ARE you people?'], ev: [[1.6, () => card('THE BOYS', 'TOOK THE HILL', heroLine(), 3)]], must: true },
      ], () => finish(true));
    }
    let ending = false;
    function lose(why) {
      if (phase === 'over' || ending) return; ending = true; overHow = why;
      const g = gameCam(); g.set(tmpA, tmpB);
      cine('end', [{ d: 4.6, p0: tmpA.toArray(), l0: tmpB.toArray(), p1: [tmpB.x, 36, tmpB.z + 9], l1: tmpB.toArray(), card: ['THE PUSH FAILED', 'NOT TODAY', why, 3.4], sub: ['RADIO', 'Right. Send the next lot.'] }], () => finish(false));
    }
    const hero = () => F.reduce((a, f) => f.score > a.score ? f : a, F[0]);
    const heroLine = () => { const h = hero(); return `hero of the day: ${h.seat.name} (${h.r.name.toLowerCase()})`; };
    function finish(ok) {
      for (const f of F) { f.hpK = -1; ctx.status(f.seat, { msg: ok ? 'We took the hill' : 'The push failed', hp: null }); } phase = 'over'; overT = ctx.test ? 1 : 2.2; won = ok; const h = hero();
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(4, Math.min(3, f.downs) + (ok ? 0 : 1)), give: f === h && h.score > 0 ? (ok ? 3 : 1) : 0, win: f === h && h.score > 0, note: `${f.r.name} · took out ${f.kills} · down ${f.downs}x` }));
      G.headline = ok ? `The boys took the hill. ${h.seat.name} (${h.r.name.toLowerCase()}) was the hero` : `The push failed at ${['the start', 'the wire', 'the crossroads', 'the big gun'][stage]}`;
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: ok ? 'WE TOOK THE HILL' : 'THE PUSH FAILED', body: `${f.r.name}. You put ${f.kills} of them down and went down ${f.downs} time${f.downs === 1 ? '' : 's'}.` });
    }

    // ================= the people's controls, and the bots =================
    function botCtl(f) {
      let tx = f.x, tz = f.z; const slot = f.idx - (n - 1) / 2;
      const downed = F.filter(o => o !== f && o.down).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
      if (downed && Math.hypot(downed.x - f.x, downed.z - f.z) < 14) { tx = downed.x; tz = downed.z; }
      else if (stage === 1) { const left = NESTS.filter(o => o.stage === 1 && !o.dead), nst = left.sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0]; if (nst) { tx = nst.x + slot * 0.9; tz = Math.max(nst.z + 1.6, f.z - 6); if (Math.abs(f.z - nst.z) < 7) { tx = nst.x + (slot < 0 ? -1 : 1) * 2.4; tz = nst.z - 1.6; } } }
      else if (stage === 2) { const a = f.idx / n * PI * 2 + T * 0.1; tx = CAP.x + Math.cos(a) * 1.7; tz = CAP.z + Math.sin(a) * 1.7; }
      else if (stage === 3) { if (fuse > 0) { tx = slot * 1.4; tz = -86; if (f.z < GUN.z + 3.4 && Math.abs(f.x - GUN.x) < 2.6) { tx = GUN.x + (f.x < GUN.x ? -3.4 : 3.4); tz = f.z + 1; } } else { const todo = CH.filter(c => !c.done), c = todo[f.idx % Math.max(1, todo.length)]; if (c) { tx = c.x + (f.r.k === 'sapper' ? 0 : slot * 0.3); tz = c.z + 0.4; if (Math.abs(f.z - GUN.z) > 8 && Math.abs(f.x) > 2.4) tx = slot * 0.5; } } }
      let ax = tx - f.x, az = tz - f.z; const m = Math.hypot(ax, az); if (m > 0.35) { ax /= m; az /= m; } else ax = az = 0;
      for (const s of SHELLS) if (s.own === 'e') { const dx = f.x - s.x, dz = f.z - s.z, d = Math.hypot(dx, dz); if (d < s.r + 0.6) { ax += dx / (d || 1) * 2; az += dz / (d || 1) * 2; } }
      const q = Math.hypot(ax, az); if (q > 1) { ax /= q; az /= q; } 
      if (q > 0.5 && phase === 'play') { if (T > f.stuck) { const held = f.stuck > 0 && Math.hypot(f.x - f.lx, f.z - f.lz) < 0.7 && !wireAt(f.x, f.z); f.stuck = T + 0.5; f.lx = f.x; f.lz = f.z; if (held) { f.sideT = T + 0.7; f.sd = Math.abs(f.x) > HX - 2 ? Math.sign(f.x) * Math.sign(az || -1) : Math.random() < 0.5 ? -1 : 1; } } if (T < f.sideT) { const s = f.sd; [ax, az] = [ax * 0.25 - az * s, az * 0.25 + ax * s]; } }
      const hot = SHELLS.some(s => s.own === 'e' && s.t < 0.7 && Math.hypot(f.x - s.x, f.z - s.z) < s.r + 0.2), t = f.tg && !f.tg.fall && !f.tg.dead, hurt = F.filter(o => Math.hypot(o.x - f.x, o.z - f.z) < 5 && !o.out);
      return { x: ax, y: -az, dive: hot && Math.random() < 0.1, act: f.actT <= 0 && Math.random() < 0.04 && (f.r.k === 'medic' ? hurt.some(o => o.down) || hurt.filter(o => o.hp < 60).length > 1 : t || f.r.k === 'sapper' && !!wireAhead(f)) };
    }
    function target(f, ax, az) { // the closest enemy it can see; one you walk toward counts as nearer than it is
      const cand = [], m = Math.hypot(ax, az), see = (x, z, e) => { const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d < f.r.range) cand.push([d * (1 - (m > 0.3 && d > 0.1 ? 0.35 * Math.max(0, (dx * ax + dz * az) / d / m) : 0)), e, x, z]); };
      near(f.x, f.z, f.r.range, e => { if (e.st !== 'gunner') see(e.x, e.z, e); }); for (const nst of NESTS) if (nst.on && !nst.dead) see(nst.x, nst.z - 0.6, nst);
      cand.sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(5, cand.length); i++) if (los(f.x, f.z, cand[i][2], cand[i][3])) return cand[i][1];
      return null;
    }
    // ----- the job's own move, on a clock -----
    const wireAhead = f => { let best = null, bd = 7; for (const w of WIRE) if (!w.cut && !w.gate && w.z < f.z + 0.5) { const d = Math.hypot(w.x - f.x, w.z - f.z); if (d < bd) { bd = d; best = w; } } return best; };
    function act(f) {
      const k = f.r.k, t = f.tg && !f.tg.fall && !f.tg.dead ? f.tg : null, a = t ? Math.atan2(t.x - f.x, t.z - f.z) : f.face, sn = Math.sin(a), cs = Math.cos(a), at = (max, bare) => { const d = t ? Math.min(max, Math.hypot(t.x - f.x, t.z - f.z)) : bare; return [f.x + sn * d, f.z + cs * d]; };
      const toss = (x, z, o) => { lob(f.x + sn * 0.5, f.z + cs * 0.5, x, z, 'p', f, o); ctx.tone({ type: 'sine', f0: 420, f1: 170, dur: 0.14, vol: 0.05 }); };
      if (k === 'rifle') toss(...at(12, 7), { dmg: 12, r: 2.9, T: 0.7 });
      else if (k === 'bomb') toss(...at(12, 8), { dmg: 24, r: 4.2, T: 0.95 });
      else if (k === 'sapper') { const w = wireAhead(f); if (w && !(t && t.crew)) toss(w.x, w.z, { dmg: 18, r: 3.6, T: 0.7 }); else toss(...at(9, 5), { dmg: 20, r: 3.4, T: 0.7 }); }
      else if (k === 'mg') { f.auto = 3; f.cd = 0; }
      else if (k === 'sniper') { f.face = a; f.kick = 0.4; fire(f.x + sn * 0.55, f.z + cs * 0.55, a, 70, 45, 'p', f, { range: 28, pierce: 99, c: 0xffffff }); for (const q of [-0.35, 0.35]) fire(f.x + cs * q, f.z - sn * q, a, 70, 20, 'p', f, { range: 28, pierce: 99, c: 0xfff0b0 }); puff(f.x + sn, 0.95, f.z + cs, 1, 'flash', { r: 0.7 }); shake = Math.min(1.4, shake + 0.35); snd('tr-boom', 0.5, 1.6); }
      else if (k === 'radio') radio(f, sn, cs);
      else if (k === 'medic') {
        const who = F.filter(o => !o.out && (o.down || o.hp < 95) && Math.hypot(o.x - f.x, o.z - f.z) < 5.5); if (!who.length) { tell(f, 'Nobody near you is hurt'); return; }
        for (const o of who) if (o.down) getUp(o, f, 75); else { f.score += Math.min(50, 100 - o.hp) * 0.03; o.hp = Math.min(100, o.hp + 50); puff(o.x, 1.2, o.z, 4, 'heal', { jx: 0.7 }); } ctx.sfx('ding', 0.4, 1.2);
      }
      f.actT = f.r.act[2]; ctx.vibrate(f.seat, 50);
    }
    function shoot(f, a) {
      const r = f.r, fx = Math.sin(a), fz = Math.cos(a), x = f.x + fx * 0.55, z = f.z + fz * 0.55; f.kick = r.k === 'sniper' ? 0.16 : r.k === 'bomb' || r.k === 'sapper' ? 0.11 : 0.05;
      if (r.k === 'bomb') { const t = f.tg, d = t ? Math.hypot(t.x - f.x, t.z - f.z) : 8; lob(x, z, f.x + fx * clamp(d, 3, r.range), f.z + fz * clamp(d, 3, r.range), 'p', f, { dmg: r.dmg, r: 2.6 }); ctx.tone({ type: 'sine', f0: 380, f1: 160, dur: 0.1, vol: 0.03 }); }
      else { for (let k = 0; k < (r.pellets || 1); k++) fire(x, z, a + (Math.random() - 0.5) * r.spread * 2, r.k === 'sniper' ? 60 : 42, r.dmg, 'p', f, { range: r.range + 1, pierce: r.pierce, c: r.k === 'sniper' ? 0xfff6d0 : 0xffe39a }); gunSnd(r.k); }
      puff(x + fx * 0.3, H(f.x, f.z) + 0.95, z + fz * 0.3, 1, 'muzzle');
    }
    let gunT = 0; function gunSnd(k) { if (gunT > 0) return; gunT = k === 'mg' ? 0.07 : 0.05; ctx.noise({ dur: k === 'sniper' ? 0.16 : k === 'sapper' ? 0.12 : 0.05, vol: k === 'sniper' ? 0.06 : 0.035, f: k === 'mg' ? 1800 : k === 'sniper' ? 2600 : 2200 }); }

    // ================= the frame =================
    if (rich) for (const [nm, f] of [['tr-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['tr-big', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['tr-down', 'kenney-impact/impactPunch_heavy_001.ogg']]) ctx.sound(nm, f);
    for (const f of F) tell(f, `${f.r.name}: ${f.r.tip}`);
    paintTix(); orders();
    const st0 = ctx.opt('trenchstage', 1) | 0;
    if (st0 > 1) { phase = 'play'; sarge.root.visible = false; setStage(clamp(st0, 1, 3)); playScreens(); } else { if (CINE) opening(); else { phase = 'play'; sarge.st.move = 'sit'; setStage(1); playScreens(); } }
    { const g = gameCam(); g.set(gp, gl); if (phase !== 'cine') { camera.position.copy(gp); camera.lookAt(gl); } }

    G.update = dtReal => {
      const ts = slow > 0 ? 0.32 : 1; slow -= dtReal; const dt = Math.min(dtReal, 0.05) * ts; T += dt; gunT -= dtReal; sndT -= dtReal;
      if ((subT -= dtReal) <= 0) el.sub.classList.remove('on'); if ((cardT -= dtReal) <= 0) el.card.classList.remove('on');
      if (phase === 'over') { if ((overT -= dtReal) <= 0) G.done = true; }
      const play = phase === 'play' && !ending;
      if (phase === 'cine') cineStep(dtReal);
      if (later && phase === 'play' && (later.t -= dtReal) <= 0) { const l = later; later = null; if (!ending) l.fn(); }
      if (play) { director(dt); pushStep(dt); }
      hash();
      // ----- the squad -----
      const gc = gameCam();
      for (const f of F) {
        const st = f.ch.st;
        f.inv -= dt; f.hurtT += dt; f.cd -= dt; f.tgT -= dt; f.diveT -= dt; f.auto -= dt; f.want -= dt; f.wantD -= dt; f.callT -= dt; f.buzzT -= dt; if (play && f.actT > 0 && (f.actT -= dt) <= 0) ctx.vibrate(f.seat, 30);
        if (play) { padFor(f); bar(f); }
        if (f.out) { f.ch.root.visible = false; continue; }
        if (f.down) {
          st.move = 'sit'; f.downT += dt; { const c = ctx.ctl(f.seat), idle = f.seat.bot || f.seat.on === false; let sx = idle ? 0 : c.x, sy = idle ? 0 : c.y; if (idle) { const o = F.filter(o => o !== f && !o.down && !o.out).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0], d = o ? Math.hypot(o.x - f.x, o.z - f.z) : 0; if (d > 1.2) { sx = (o.x - f.x) / d; sy = -(o.z - f.z) / d; } }
            const gr = Math.min(1, dt * 8); f.vx += ((play ? sx * 1.1 : 0) - f.vx) * gr; f.vz += ((play ? -sy * 1.1 : 0) - f.vz) * gr; if (Math.hypot(sx, sy) > 0.3) f.face += angTo(f.face, Math.atan2(sx, -sy)) * Math.min(1, dt * 6);
            if (play && !idle && c.pressed(0) && f.callT <= 0) { f.callT = 1.2; ctx.tone({ type: 'square', f0: 700, f1: 980, dur: 0.16, vol: 0.05 }); for (const o of F.filter(o => !o.down && !o.out).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z)).slice(0, 2)) { ctx.vibrate(o.seat, 120); tell(o, `${f.seat.name} needs you: stand next to them`); } }
            if (play && !idle && c.pressed(1) && f.downT > 1.2 && tickets > 0) { respawn(f); continue; } }
          const helpers = F.filter(o => o !== f && !o.down && !o.out && Math.hypot(o.x - f.x, o.z - f.z) < (o.r.k === 'medic' ? 2.3 : 1.7)), medic = helpers.some(o => o.r.k === 'medic');
          if (play) { f.rev = helpers.length ? f.rev + dt * (medic ? 2.8 : 1) : Math.max(0, f.rev - dt * 0.5); if (!helpers.length) f.bleed += dt * (F.some(o => !o.down && !o.out) ? 1 : 5); }
          f.help.visible = phase === 'play'; if (play) { const q = f.callT > 0 ? 1.35 + Math.sin(T * 30) * 0.12 : 1; f.help.scale.set(1.6 * 1.6 * q, 0.4 * 1.6 * q, 1); }
          if (f.rev >= 2) getUp(f, helpers.find(o => o.r.k === 'medic') || helpers[0]);
          else if (f.bleed >= BLEED) respawn(f);
        } else if (!play) { if (!(phase === 'cine' && cineName === 'end')) st.move = 'stand'; f.vx = f.vz = 0; if (phase === 'cine' && cineName === 'end' && won) st.move = 'cheer'; if (phase === 'over') st.move = won ? 'cheer' : 'sulk'; }
        else {
          const c = ctx.ctl(f.seat), bot = f.seat.bot || f.seat.on === false ? botCtl(f) : null; let sx = bot ? bot.x : c.x, sy = bot ? bot.y : c.y; const sm = Math.hypot(sx, sy); if (sm > 1) { sx /= sm; sy /= sm; }
          const w = wireAt(f.x, f.z), wet = H(f.x, f.z) < -0.45 && CRATERS.some(k => k.wet && Math.hypot(k.x - f.x, k.z - f.z) < k.r * 0.6);
          const sp = f.r.sp * (w ? 0.32 : 1) * (wet ? 0.75 : 1);
          if (bot ? bot.dive : c.pressed(0)) f.wantD = 0.25; if (bot ? bot.act : c.pressed(1)) f.want = 0.4;
          if (f.wantD > 0 && f.diveT <= 0) { const a = sm > 0.15 ? Math.atan2(sx, -sy) : f.face; f.wantD = 0; f.dive = DIVE; f.diveT = DIVE + DIVE_CD; f.dx = Math.sin(a); f.dz = Math.cos(a); puff(f.x, H(f.x, f.z) + 0.2, f.z, 3, 'dust', { sp: 0.7 }); ctx.noise({ dur: 0.14, vol: 0.05, f: 700 }); if (w) hurtP(f, 8, 'wire'); }
          if (f.want > 0 && f.actT <= 0) { f.want = 0; act(f); }
          const gr = Math.min(1, dt * (sm > 0.1 ? 15 : 24)); f.vx += (sx * sp - f.vx) * gr; f.vz += (-sy * sp - f.vz) * gr; if (f.dive > 0) { const u = f.dive / DIVE, v = (5 + 7 * u) * (w ? 0.6 : 1); f.vx = f.dx * v; f.vz = f.dz * v; f.face += angTo(f.face, Math.atan2(f.dx, f.dz)) * Math.min(1, dt * 30); if ((f.dive -= dt) <= 0) puff(f.x, H(f.x, f.z) + 0.15, f.z, 3, 'dust', { sp: 0.8 }); } // boots grip: away at once, and stopped when the thumb lets go
          if (w && f.dive <= 0) { w.prog += dt / (f.r.k === 'sapper' ? 0.5 : 1.5); if (Math.random() < dt * 2) hurtP(f, 3, 'wire'); if (w.prog >= 1) { cutWire(w, f); dispatch(`${f.seat.name} cut the wire`, f); } }
          // the gun
          if (f.tgT <= 0 || (f.tg && (f.tg.fall || f.tg.dead || !f.tg.on && !f.tg.crew))) { f.tgT = 0.18; f.tg = target(f, sx, -sy); }
          let fireIt = false, dx = 0, dz = 0; if (f.dive <= 0 && f.tg && !(f.tg.fall || f.tg.dead)) { dx = f.tg.x - f.x; dz = (f.tg.crew ? f.tg.z - 0.6 : f.tg.z) - f.z; fireIt = true; }
          if (fireIt) { f.aimT = 0.4; f.face += angTo(f.face, Math.atan2(dx, dz)) * Math.min(1, dt * 16); }
          else if (Math.hypot(f.vx, f.vz) > 0.4 && (f.aimT -= dt) <= 0) f.face += angTo(f.face, Math.atan2(f.vx, f.vz)) * Math.min(1, dt * 10);
          if (fireIt && f.cd <= 0 && Math.abs(angTo(f.face, Math.atan2(dx, dz))) < 0.35) { f.cd = f.r.cd * (f.auto > 0 ? 0.45 : 1); shoot(f, f.r.pellets ? f.face : Math.atan2(dx, dz)); }
          // jobs that do things by themselves
          if (f.r.k === 'medic') for (const o of F) if (o !== f && !o.down && !o.out && o.hp < 100 && Math.hypot(o.x - f.x, o.z - f.z) < 2.6) { o.hp = Math.min(100, o.hp + 9 * dt); f.score += dt * 0.25; if (Math.random() < dt * 3) puff(o.x, 1.4, o.z, 1, 'heal'); }
          st.move = f.dive > 0 ? 'tumble' : f.diveT > DIVE_CD - 0.12 ? 'duck' : Math.hypot(f.vx, f.vz) > 0.5 ? 'run' : 'stand'; st.rate = w ? 6 : 12;
          if (f.hurtT > 2.5) f.hp = Math.min(100, f.hp + 14 * dt);
          { const hot = SHELLS.some(q => q.own === 'e' && Math.hypot(f.x - q.x, f.z - q.z) < q.r); if (hot && !f.ringed) ctx.vibrate(f.seat, 45); f.ringed = hot; }
        }
        f.x += f.vx * dt; f.z += f.vz * dt; push(f, 0.38);
        if (play || phase === 'over') { f.x = clamp(f.x, -HX + 0.4, HX - 0.4); f.z = clamp(f.z, Math.max(LIMIT[stage], gc.tz - 11.5), Math.min(11, gc.tz + gc.foot + 1.4)); }
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = F[i], b = F[j]; if (a.out || b.out) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.72 && d > 1e-4) { const k = (0.72 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
      if (play) objectives(dt);
      army(dt, play);
      nestsStep(dt, play);
      bullets(dt);
      throwables(dt);
      // ----- the people's bodies on the screen -----
      for (const f of F) { if (f.out) continue; const r = f.ch.root, kk = f.kick || 0; f.kick = kk * Math.max(0, 1 - dt * 18); { const u = f.dive > 0 ? Math.sin(PI * clamp(f.dive / DIVE, 0, 1)) : 0; r.position.set(f.x - Math.sin(f.face) * kk, H(f.x, f.z) + u * 0.45, f.z - Math.cos(f.face) * kk); r.rotation.y = f.face; r.rotation.x = f.down ? -0.35 : u * 1.25; } r.visible = !(f.inv > 0 && Math.floor(T * 14) % 2 === 0); f.tag.visible = phase !== 'cine' && !f.down; f.ch.update(T, dt); }
      if (sarge.root.visible) { sarge.update(T, dt); if (stage >= 1 && phase === 'play') { sarge.root.visible = false; } }
      thunderStep(dt);
      fx(dtReal, dt);
      camStep(dtReal);
      hudStep(dtReal);
    };

    // ----- radio: shells on the biggest crowd -----
    function radio(f, sn, cs) {
      let best = null, bk = 1;
      for (const nst of NESTS) if (nst.on && !nst.dead && Math.hypot(nst.x - f.x, nst.z - f.z) < 26) { best = { x: nst.x, z: nst.z - 0.5 }; bk = 99; }
      if (!best) for (const e of E) { if (!e.on || e.fall || e.st === 'gunner' || Math.hypot(e.x - f.x, e.z - f.z) > 24) continue; let k = 0; near(e.x, e.z, 3, o => { if (Math.hypot(o.x - e.x, o.z - e.z) < 3) k++; }); if (k > bk && F.every(p => p.down || p.out || Math.hypot(p.x - e.x, p.z - e.z) > 3.5)) { bk = k; best = { x: e.x, z: e.z }; } }
      if (!best) best = { x: f.x + sn * 9, z: f.z + cs * 9 };
      puff(best.x, H(best.x, best.z) + 0.3, best.z, 4, 'green', { jx: 0.8 });
      for (let i = 0; i < 3; i++) shell(best.x + (Math.random() - 0.5) * 3, best.z + (Math.random() - 0.5) * 3, { own: 'p', f, T: 1.6 + i * 0.35, r: 2.7, dmg: 14, quiet: i > 0 });
      dispatch(`${f.seat.name} called in the guns`, f);
    }
    function respawn(f) {
      if (tickets <= 0) { f.down = false; f.out = true; f.help.visible = false; dispatch(`${f.seat.name} is out of the fight`, f, true); return; }
      tickets--; paintTix(); const g = gameCam(); f.down = false; f.hp = 100; f.inv = 2.5; f.bleed = 0; f.rev = 0; f.help.visible = false; f.x = clamp((Math.random() - 0.5) * 10, -HX + 1, HX - 1); f.z = Math.min(11, g.tz + g.foot); f.vx = 0; f.vz = -3;
      dispatch(`${f.seat.name} comes up from the rear`, f); tell(f, `Back from the rear (${tickets} reinforcements left)`);
    }

    // ----- each push's goal, the waves, the shelling -----
    function director(dt) {
      artT -= dt; waveT -= dt;
      const upF = F.filter(f => !f.down && !f.out);
      if (artT <= 0 && upF.length) {
        artT = (stage === 3 ? 5.5 : 3.2 + Math.random() * 2.2) / (0.5 + n * 0.115) / HARD / heat();
        const p = upF[(Math.random() * upF.length) | 0], a = Math.random() * PI * 2, d = Math.random() * 3.6;
        shell(p.x + Math.cos(a) * d + p.vx * 0.8, p.z + Math.sin(a) * d + p.vz * 0.8, { T: 1.75, r: 2.3, dmg: 55 });
        if (stage < 3 && Math.random() < 0.12) { const q = upF[(Math.random() * upF.length) | 0]; shell(q.x, q.z, { T: 2.6, r: 3.2, dmg: 70, big: true }); dispatch('OLD THUNDER is firing on the valley', null, true); }
      }
      const cap0 = Math.round((28 + n * 5) * HARD);
      if (stage === 1) {
        if (waveT <= 0) { waveT = 5.5 / HARD; const k = 1 + Math.round(n / 2.5); for (let i = 0; i < k && live < cap0; i++) { const x = (Math.random() - 0.5) * 22, z = -43 - Math.random(); spawnE(Math.random() < 0.55 ? 'rush' : 'rifle', x, z, { st: 'push' }); } }
      } else if (stage === 2) {
        if (waveT <= 0) { waveT = (capT > 0 ? 7.5 : 11) / HARD; const k = 1 + Math.round(n * 1.05); for (let i = 0; i < k && live < cap0; i++) { const side = i % 3, x = side === 0 ? (Math.random() - 0.5) * 16 : side === 1 ? -HX + 0.5 : HX - 0.5, z = side === 0 ? -79 : -60 - Math.random() * 12; spawnE(['rifle', 'rush', 'rifle', 'nade', 'rush', 'officer'][(i + ((T * 3) | 0)) % 6], x, z, { st: 'push', goal: CAP }); } }
      } else if (stage === 3) {
        if (waveT <= 0) { waveT = 6.5 / HARD; const k = 1 + Math.round(n * 1.15); for (let i = 0; i < k && live < cap0; i++) { const x = (Math.random() - 0.5) * 20, z = -111 - Math.random() * 2; spawnE(['rush', 'rifle', 'rush', 'nade', 'officer'][i % 5], x, z, { st: 'push' }); } }
        if (!thunder.dead && (thunder.cd -= dt) <= 0) { thunder.cd = 9.5 / HARD; thunderFire(false); }
      }
    }
    // a squad that gets nowhere: after a minute their gunners have the range (it hurts more and more, the shells come faster), and after three the push is called off
    const heat = () => 1 + clamp((idleT - 60) / 40, 0, 3);
    function stall(dt) {
      if (cleared || fuse > 0) { idleT = 0; return false; }
      for (const f of F) if (!f.down && !f.out) reach = Math.min(reach, f.z);
      const k = `${stage}|${Math.floor(reach / 4)}|${WIRE.reduce((a, w) => a + w.cut, 0)}|${NESTS.map(o => o.dead ? 0 : Math.ceil(o.hp / o.max * 5)).join('')}|${Math.floor(cap * 12)}|${CH.map(c => c.done ? 9 : Math.floor(c.p * 4)).join('')}`;
      if (k !== idleK) { idleK = k; idleT = 0; return false; }
      const was = idleT; idleT += dt; if (was < 60 && idleT >= 60) { dispatch('HQ: get moving! They have found your range', null, true); for (const f of F) if (!f.out) tell(f, 'GET MOVING! They have found your range'); }
      if (idleT < 180) return false; lose('nobody went over the top'); return true;
    }
    function objectives(dt) {
      if (stall(dt)) return;
      if (!cleared && fuse <= 0 && (!F.some(f => !f.out) || (tickets <= 0 && F.every(f => f.out || f.down)))) { lose(stage === 1 ? 'the wire and the guns held' : stage === 2 ? 'the crossroads held' : 'OLD THUNDER is still firing'); return; }
      if (cleared) return;
      if (stage === 1) { if (NESTS.every(o => o.stage !== 1 || o.dead)) { stage1Done(); } }
      else if (stage === 2) {
        capIn = F.filter(f => !f.down && !f.out && Math.hypot(f.x - CAP.x, f.z - CAP.z) < CAP.r).length; capFoe = false; near(CAP.x, CAP.z, CAP.r, e => { if (e.st !== 'gunner' && Math.hypot(e.x - CAP.x, e.z - CAP.z) < CAP.r) capFoe = true; });
        if (capIn && !capFoe) { cap += dt * (0.55 + 0.45 * Math.min(capIn, 3)) / 60; capT += dt; for (const f of F) if (!f.down && !f.out && Math.hypot(f.x - CAP.x, f.z - CAP.z) < CAP.r) f.score += dt * 0.15; }
        else if (!capIn && capFoe) cap = Math.max(0, cap - dt / 45);
        if (cap >= 0.5 && !pushed.has(2)) bigPush(2);
        if (cap >= 1) { cap = 1; stage2Done(); }
      } else if (stage === 3) {
        if (fuse > 0) { fuse -= dt; if (Math.floor(fuse * 2) !== Math.floor((fuse + dt) * 2)) ctx.tone({ type: 'square', f0: 1400, f1: 1400, dur: 0.07, vol: 0.04 }); if (fuse <= 0) win(); return; }
        for (const c of CH) {
          if (c.done) continue; const who = F.filter(f => !f.down && !f.out && Math.hypot(f.x - c.x, f.z - c.z) < 1.3); c.on = who.length > 0;
          if (who.length) { const sap = who.find(f => f.r.k === 'sapper'); c.p += dt / 7 * (sap ? 2.5 : 1) * Math.min(1.6, 0.6 + who.length * 0.4); if (c.p >= 1) { c.done = true; c.m.visible = true; const b = sap || who[0]; c.by = b; b.score += 6; b.plants++; dispatch(`${b.seat.name} planted a charge`, b); ctx.sfx('ding', 0.6, 0.8); if (!pushed.has(3)) bigPush(3); } }
          else c.p = Math.max(0, c.p - dt * 0.1);
        }
        if (CH.every(c => c.done)) { fuse = FUSE; card('', 'GET CLEAR!', 'eight seconds · out of the pit', 2); snd('tr-down', 0.6); for (const f of F) ctx.vibrate(f.seat, 200); }
      }
    }
    // a big push: their whistles, a warning, then a crowd over the top (once in each push)
    const pushed = new Set(); let pushQ = null;
    function bigPush(s) {
      pushed.add(s); dispatch(s === 2 ? 'COUNTERATTACK! Hold the flag!' : s === 3 ? 'They\'re pouring down the hill!' : 'Whistles! They\'re coming over!', null, true);
      if (rich) for (let i = 0; i < 3; i++) ctx.tone({ type: 'sine', f0: 1700, f1: 1650, dur: 0.22, vol: 0.035, at: i * 0.3 });
      for (const f of F) if (!f.out) tell(f, s === 2 ? 'COUNTERATTACK! Stay on the flag' : 'HERE THEY COME!');
      pushQ = { s, t: 1.6, left: 2 };
    }
    function pushStep(dt) {
      if (!pushQ || cleared) { if (cleared) pushQ = null; return; } if ((pushQ.t -= dt) > 0) return;
      const s = pushQ.s, k = Math.round((1.5 + n) * HARD), cap0 = Math.round((34 + n * 6) * HARD); pushQ.t = 2.2; if (--pushQ.left <= 0) pushQ = null; shake = Math.min(1.4, shake + 0.3);
      for (let i = 0; i < k && live < cap0; i++) {
        const x = (i / Math.max(1, k - 1) - 0.5) * 20 + (Math.random() - 0.5) * 1.5;
        if (s === 1) spawnE(i % 3 === 2 ? 'rifle' : 'rush', x, -42.5 - Math.random(), { st: 'push' });
        else if (s === 2) { const side = i % 2 ? 1 : -1; spawnE(i % 4 === 3 ? 'officer' : i % 2 ? 'rush' : 'rifle', side * (HX - 0.5), -58 - Math.random() * 14, { st: 'push', goal: CAP }); }
        else spawnE(i % 4 === 1 ? 'nade' : 'rush', x, -111 - Math.random() * 2, { st: 'push' });
      }
    }
    function stage1Done() { cleared = true; slow = 1.1; card('', 'FIRST TRENCH TAKEN', 'the guns are quiet', 1.8); later = { t: ctx.test ? 0.3 : 1.4, fn: toStage2 }; }
    function stage2Done() { cleared = true; slow = 1.1; card('', 'THE CROSSROADS ARE OURS', 'up goes the flag', 1.8); later = { t: ctx.test ? 0.3 : 1.4, fn: toStage3 }; }

    // ----- the army -----
    const hitP = new Float32Array(8);
    function army(dt, play) {
      hitP.fill(0); let bi = 0;
      const upF = F.filter(f => !f.down && !f.out);
      for (const e of E) {
        if (!e.on) continue;
        if (e.fall) {
          e.fall += dt; const k = Math.min(1, e.fall / 0.35); if (e.fall < 0.6) { const dm = Math.exp(-dt * 5); e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= dm; e.kz *= dm; }
          if (e.fall > 3.2) { e.on = false; free.push(e.i); live--; continue; }
          dum.position.set(e.x, H(e.x, e.z) - Math.max(0, e.fall - 2.4) * 0.8, e.z); dum.rotation.set(-k * PI / 2 * 0.95, e.face, 0, 'YXZ');
        } else {
          const t = e.t; let tx = 0, tz = 0, want = 0;
          let tg = null, td = 1e9; for (const f of upF) { const d = Math.hypot(f.x - e.x, f.z - e.z); if (d < td) { td = d; tg = f; } }
          if (e.st === 'gunner') { /* manned by its nest */ }
          else if (e.st === 'hold') { tx = e.ax - e.x; tz = e.az - e.z; want = Math.hypot(tx, tz) > 0.3 ? t.sp * 0.6 : 0; if (tg && td < 3.5 && e.k !== 'rifle') e.st = 'push'; }
          else if (e.k === 'rush') { if (tg) { tx = tg.x - e.x; tz = tg.z - e.z; want = t.sp; } }
          else { // rifles, grenadiers and officers walk in to their range, then shoot
            const gl = e.goal && (!tg || td > 9) ? e.goal : tg; if (gl) { tx = gl.x - e.x; tz = gl.z - e.z; const d = Math.hypot(tx, tz); want = d > (e.goal && gl === e.goal ? 1.5 : t.range * 0.72) || (gl === tg && !e.see) ? t.sp : 0; }
          }
          if ((e.seeT -= dt) <= 0) { e.seeT = 0.3 + Math.random() * 0.15; e.see = !tg || !t.range || td > t.range + 4 || los(e.x, e.z, tg.x, tg.z); } // nobody shoots at a wall: he walks on till he sees you
          if (stage === 3 && want > 0 && e.z < -106.6 && e.z + tz > -107) { const gx = Math.sign(e.x || 1) * BREACH; if (Math.abs(e.x - gx) > 0.6) { tx = gx - e.x; tz = Math.max(-1, -109 - e.z); } else { tx = gx - e.x; tz = 3; } }
          if (play && phase === 'play') {
            const w = wireAt(e.x, e.z); if (w) want *= 0.35;
            e.ph += dt * (want > 0 ? 7 + t.sp : 0); e.amp += ((want > 0 ? 0.75 : 0) - e.amp) * Math.min(1, dt * 9);
            const tm = Math.hypot(tx, tz) || 1; e.vx += (tx / tm * want - e.vx) * Math.min(1, dt * 6); e.vz += (tz / tm * want - e.vz) * Math.min(1, dt * 6);
            let px = 0, pz = 0; near(e.x, e.z, 0.7, o => { if (o === e) return; const dx = e.x - o.x, dz = e.z - o.z, d2 = dx * dx + dz * dz; if (d2 < 0.36 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.6 - d) / d; px += dx * k; pz += dz * k; } });
            if (e.side > 0) { e.side -= dt; const sx = -tz / tm * e.sd, sz = tx / tm * e.sd; e.vx += (sx * want - e.vx) * Math.min(1, dt * 8); e.vz += (sz * want - e.vz) * Math.min(1, dt * 8); }
            if (e.st !== 'gunner') { const ox = e.x, oz = e.z; e.x += (e.vx + e.kx) * dt + px * 0.5; e.z += (e.vz + e.kz) * dt + pz * 0.5; push(e, 0.3); e.x = clamp(e.x, -HX - 1, HX + 1); if (want > 1 && Math.hypot(e.x - ox, e.z - oz) < want * dt * 0.25) { if ((e.stuck = (e.stuck || 0) + dt) > 0.35) { e.stuck = 0; e.side = 0.7; e.sd = Math.random() < 0.5 ? -1 : 1; } } else e.stuck = 0; }
            const damp = Math.exp(-dt * 6); e.kx *= damp; e.kz *= damp;
            // face and fire
            if (tg && e.st !== 'gunner') { const a = Math.atan2(tg.x - e.x, tg.z - e.z); if (td < (t.range || 2) + 2 || want > 0) e.face += angTo(e.face, td < (t.range || 2) + 2 ? a : Math.atan2(e.vx, e.vz)) * Math.min(1, dt * 7); }
            if (tg && e.see && t.range && td < t.range && e.st !== 'gunner') {
              e.cd -= dt;
              if (e.cd <= 0) {
                if (e.k === 'nade') { e.cd = lerp(t.cd[0], t.cd[1], Math.random()); lob(e.x, e.z, tg.x + (Math.random() - 0.5) * 2, tg.z + (Math.random() - 0.5) * 2, 'e', null, { T: 0.9, fuse: 1.3, r: 2.2, dmg: 50 }); }
                else { if (t.burst && e.burst <= 0) e.burst = t.burst; const a = Math.atan2(tg.x - e.x, tg.z - e.z) + (Math.random() - 0.5) * (0.075 + td * 0.006) * 2; fire(e.x + Math.sin(a) * 0.5, e.z + Math.cos(a) * 0.5, a, 21, t.dmg, 'e', null, { range: t.range + 3 }); puff(e.x + Math.sin(a) * 0.8, H(e.x, e.z) + 0.85, e.z + Math.cos(a) * 0.8, 1, 'muzzle'); if (e.burst > 1) { e.burst--; e.cd = 0.16; } else { e.burst = 0; e.cd = lerp(t.cd[0], t.cd[1], Math.random()); } if (Math.random() < 0.3) ctx.noise({ dur: 0.04, vol: 0.02, f: 1400 }); }
              }
            }
            if (t.melee && tg && td < 0.8) hitP[F.indexOf(tg)] += t.melee;
          }
          e.fl = (e.fl || 0) - dt; dum.position.set(e.x, H(e.x, e.z) + Math.abs(Math.sin(e.ph)) * 0.06, e.z); dum.rotation.set(e.fl > 0 ? -0.32 : 0, e.face, Math.sin(e.ph) * 0.06, 'YXZ');
        }
        dum.scale.setScalar(e.t.s); dum.updateMatrix();
        bodyM.setMatrixAt(bi, dum.matrix); bodyM.setColorAt(bi, col.setHex(e.fl > 0 && !e.fall ? 0xffe9d0 : e.t.body));
        for (let q = 0; q < 2; q++) { legW.multiplyMatrices(dum.matrix, legX[q]).multiply(legR.makeRotationX(Math.sin(e.ph + q * PI) * e.amp)); legM.setMatrixAt(bi * 2 + q, legW); legM.setColorAt(bi * 2 + q, col.setHex(e.t.body)); }
        headM.setMatrixAt(bi, dum.matrix); headM.setColorAt(bi, e.t.mask ? col.setHex(0x2a2b26) : e.sk);
        helmM.setMatrixAt(bi, dum.matrix); helmM.setColorAt(bi, col.setHex(e.k === 'officer' ? 0xb23a26 : 0x59626e)); bi++;
      }
      legM.count = bi * 2; for (const m of [bodyM, headM, helmM]) m.count = bi;
      for (const m of [bodyM, headM, helmM, legM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      if (play) F.forEach((f, q) => { if (hitP[q] > 0) hurtP(f, Math.min(hitP[q], 70) * dt, 'bayonet'); });
    }
    function nestsStep(dt, play) {
      for (const nst of NESTS) {
        if (nst.smoke > 0 && Math.random() < dt * 4) puff(nst.x, 1, nst.z, 1, Math.random() < 0.3 ? 'fire' : 'smoke');
        if (!nst.on || nst.dead) continue; nst.hit = (nst.hit || 0) - dt;
        let tg = null, td = 24; for (const f of F) { if (f.down || f.out || f.z < nst.z - 1) continue; const d = Math.hypot(f.x - nst.x, f.z - nst.z); if (d < td) { td = d; tg = f; } }
        if (tg) nst.face += clamp(angTo(nst.face, Math.atan2(tg.x - nst.x, tg.z - nst.z)), -1.8 * dt, 1.8 * dt); else nst.face += angTo(nst.face, Math.sin(T * 0.5) * 0.6) * dt;
        nst.gun.rotation.y = nst.face; nst.gun.rotation.x = nst.hit > 0 ? -0.1 : 0; nst.crew.face = nst.face;
        if (!play || !tg) continue;
        if (nst.rest > 0) { nst.rest -= dt; continue; }
        nst.fireT -= dt; if (nst.fireT <= 0) { nst.rest = 1.3; nst.fireT = 2.3; continue; }
        nst.cd -= dt;
        if (nst.cd <= 0 && Math.abs(angTo(nst.face, Math.atan2(tg.x - nst.x, tg.z - nst.z))) < 0.3) { nst.cd = 0.11 / (stage === 3 ? 1.15 : 1); const a = nst.face + (Math.random() - 0.5) * 0.12; fire(nst.x + Math.sin(a) * 1.0, nst.z + Math.cos(a) * 1.0, a, 25, 8, 'e', null, { range: 26, c: 0xffa03a }); puff(nst.x + Math.sin(a) * 1.3, H(nst.x, nst.z) + 0.85, nst.z + Math.cos(a) * 1.3, 1, 'muzzle'); if (gunT <= 0) { gunT = 0.06; ctx.noise({ dur: 0.05, vol: 0.03, f: 1100 }); } }
      }
    }
    function bullets(dt) {
      let ti = 0;
      for (let k = B.length - 1; k >= 0; k--) {
        const b = B[k]; b.life -= dt; let gone = b.life <= 0; const sp = Math.hypot(b.vx, b.vz), steps = Math.max(1, Math.ceil(sp * dt / 0.35));
        b.px = b.x; b.pz = b.z;
        for (let s = 0; s < steps && !gone; s++) {
          b.x += b.vx * dt / steps; b.z += b.vz * dt / steps; b.trav += sp * dt / steps;
          if (b.trav > 1.6) { const o = solidAt(b.x, b.z); if (o && (!o.low || (b.hit !== o && Math.random() < 0.7))) { gone = true; puff(b.x, 0.7, b.z, 1, 'spark'); break; } if (o) b.hit = o; else b.hit = null; }
          if (b.own === 'p') {
            near(b.x, b.z, 0.6, e => { if (gone || e.fall || e.st === 'gunner' || e === b.last) return; if (Math.hypot(e.x - b.x, e.z - b.z) < 0.42 * e.t.s) { puff(b.x, 0.9 + H(b.x, b.z), b.z, 1, 'hit'); hurtE(e, b.dmg, b.f, b.vx * (e.hp <= b.dmg ? 0.09 : 0.02), b.vz * (e.hp <= b.dmg ? 0.09 : 0.02)); b.last = e; if (--b.pierce <= 0) gone = true; } });
            for (const nst of NESTS) if (!gone && nst.on && !nst.dead && Math.hypot(nst.x - b.x, nst.z - 0.6 - b.z) < 0.55) { hurtNest(nst, b.dmg, b.f); puff(b.x, 0.8, b.z, 1, 'spark2'); gone = true; }
          } else {
            for (const f of F) if (!gone && !f.down && !f.out && f.dive <= 0 && Math.hypot(f.x - b.x, f.z - b.z) < 0.42) { hurtP(f, b.dmg, 'shot', b.vx * 0.01, b.vz * 0.01); gone = true; }
          }
        }
        if (gone) { B.splice(k, 1); continue; }
        dum.position.set(b.x, 0.95 + H(b.x, b.z) * 0.5, b.z); dum.rotation.set(0, Math.atan2(b.vx, b.vz), 0); dum.scale.set(1, 1, Math.min(1.6, sp * 0.03)); dum.updateMatrix(); tracerM.setMatrixAt(ti, dum.matrix); tracerM.setColorAt(ti, col.setHex(b.c)); ti++;
      }
      tracerM.count = ti; tracerM.instanceMatrix.needsUpdate = true; if (tracerM.instanceColor) tracerM.instanceColor.needsUpdate = true;
    }
    function throwables(dt) {
      let ni = 0; rings = 0;
      for (let k = NADES.length - 1; k >= 0; k--) {
        const g = NADES[k]; g.t += dt;
        if (!g.landed) { const u = Math.min(1, g.t / g.T); g.x = lerp(g.x0, g.tx, u); g.z = lerp(g.z0, g.tz, u); g.y = H(g.x, g.z) + 0.15 + Math.sin(u * PI) * (1.2 + Math.hypot(g.tx - g.x0, g.tz - g.z0) * 0.15); if (u >= 1) { g.landed = true; g.t = 0; if (g.fuse <= 0) { boom(g.x, g.z, g.r, g.dmg, g.own, g.f, { ff: 0.25 }); NADES.splice(k, 1); continue; } } }
        else if (g.t >= g.fuse) { boom(g.x, g.z, g.r, g.dmg, g.own, g.f); NADES.splice(k, 1); continue; }
        dum.position.set(g.x, g.y, g.z); dum.rotation.set(g.t * 9, 0, 0); dum.scale.set(1, 1, g.own === 'e' ? 2.2 : 1); dum.updateMatrix(); nadeM.setMatrixAt(ni, dum.matrix); nadeM.setColorAt(ni, col.setHex(g.own === 'e' ? 0x3d3a2e : 0x4a5a3a)); ni++;
        if (g.landed && g.own === 'e') { ringAt(g.x, g.z, g.r, clamp(g.t / g.fuse, 0, 1), 0xff3b2a); }
      }
      for (let k = SHELLS.length - 1; k >= 0; k--) {
        const s = SHELLS[k]; s.t -= dt;
        if (s.t <= 0) { boom(s.x, s.z, s.r, s.dmg, s.own, s.f, { big: s.big, ff: 0.4 }); SHELLS.splice(k, 1); continue; }
        const kk = 1 - s.t / s.T; ringAt(s.x, s.z, s.r * (1 + Math.sin(T * 18) * 0.03 * kk), kk, s.c);
      }
      nadeM.count = ni; ringD.g.setDrawRange(0, rings * RIX); if (rings) upload(ringD, 0, rings * RPER);
      for (const m of [nadeM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    function thunderStep(dt) {
      const t = thunder.turret; t.position.z += (GUN.z + 0.4 - t.position.z) * Math.min(1, dt * 1.6);
      if (thunder.dead) { t.rotation.x += (0.32 - t.rotation.x) * Math.min(1, dt * 2); t.rotation.z += (0.25 - t.rotation.z) * Math.min(1, dt * 2); if (Math.random() < dt * 6) puff(GUN.x + (Math.random() - 0.5) * 3, 2.5, GUN.z + (Math.random() - 0.5) * 4, 1, Math.random() < 0.4 ? 'fire' : 'smoke'); return; }
      if (stage >= 3) { const pre = phase === 'play' && !ending ? clamp(1 - thunder.cd / 1.4, 0, 1) : 0; t.rotation.x += (-0.34 - pre * 0.14 - t.rotation.x) * Math.min(1, dt * 5); if (pre > 0 && Math.random() < dt * 14) { const m = new THREE.Vector3(0, 0.35, 10.4).applyMatrix4(t.matrixWorld); puff(m.x, m.y, m.z, 1, 'spark2'); }
        const up = F.filter(f => !f.out); const mx = up.reduce((a, f) => a + f.x, 0) / Math.max(1, up.length); thunder.yaw += (clamp(mx * 0.03, -0.35, 0.35) - thunder.yaw) * Math.min(1, dt); t.rotation.y = thunder.yaw; }
    }
    // ----- particles, marks, beams, the flag, the rain -----
    const camQ = new THREE.Quaternion();
    function fx(dtReal, dt) {
      camQ.copy(camera.quaternion); let pi = 0, gi = 0;
      for (let k = P_.length - 1; k >= 0; k--) {
        const p = P_[k]; p.t += dt; if (p.t >= p.L) { P_.splice(k, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - dt * 1.5; p.vz *= 1 - dt * 1.5; p.vy -= (p.add ? 0 : 0.6) * dt;
        const u = p.t / p.L, s = lerp(p.s0, p.s1, u);
        dum.position.set(p.x, p.y, p.z); dum.quaternion.copy(camQ); dum.scale.set(s, s, s); dum.updateMatrix();
        if (p.add) { if (gi >= 200) continue; glowM.setMatrixAt(gi, dum.matrix); glowM.setColorAt(gi, col.setHex(p.c).multiplyScalar(1 - u * 0.8)); gi++; }
        else { if (pi >= MAXP) continue; puffM.setMatrixAt(pi, dum.matrix); puffM.setColorAt(pi, col.setHex(p.c).lerp(_fog, u * 0.5)); pi++; }
      }
      puffM.count = pi; glowM.count = gi;
      for (const m of [puffM, glowM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      // the objective beams and rings
      let bi = 0, ki = 0; const beam = (x, z, c) => { dum.position.set(x, H(x, z), z); dum.rotation.set(0, 0, 0); dum.scale.set(1, 1, 1); dum.updateMatrix(); beamM.setMatrixAt(bi, dum.matrix); beamM.setColorAt(bi++, col.setHex(c)); };
      const ring = (x, z, r, k, c) => { const N = 36, on = Math.round(N * clamp(k, 0, 1)); for (let i = 0; i < N && ki < 420; i++) { const a = i / N * PI * 2; dum.position.set(x + Math.sin(a) * r, H(x + Math.sin(a) * r, z + Math.cos(a) * r) + 0.07, z + Math.cos(a) * r); dum.rotation.set(0, a, 0); dum.scale.set(1, 1, 1); dum.updateMatrix(); tickM.setMatrixAt(ki, dum.matrix); tickM.setColorAt(ki++, col.setHex(i < on ? c : 0x3a332a)); } };
      if (phase === 'play' && !ending) {
        for (const nst of NESTS) if (nst.on && !nst.dead) { if (stage === 1) beam(nst.x, nst.z, 0xff6a2b); if (nst.hp < nst.max) ring(nst.x, nst.z, 1.9, nst.hp / nst.max, 0xff6a2b); }
        for (const f of F) if (f.down && !f.out && f.rev > 0) ring(f.x, f.z, 1.15, f.rev / 2, 0x6dff9a);
        if (stage === 2) { beam(CAP.x, CAP.z, 0xff6a2b); ring(CAP.x, CAP.z, CAP.r, cap, capFoe ? 0xff3b2a : 0xffb040); }
        if (stage === 3) { for (const c of CH) if (!c.done) { beam(c.x, c.z, 0xff6a2b); ring(c.x, c.z, 1.3, c.p, 0xffb040); } if (fuse > 0) ring(GUN.x, GUN.z, PIT_R + 1.5, fuse / FUSE, 0xff3b2a); }
      }
      beamM.count = bi; tickM.count = ki; for (const m of [beamM, tickM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      for (const c of CH) if (c.m.visible) c.m.children[0] && (c.m.rotation.y = Math.floor(T * 3) % 2 ? 0.02 : 0);
      { // each goal says what it is; one that is still ahead of the picture gets an arrow at the top of the screen
        const on = phase === 'play' && !ending && !cleared, goals = !on ? [] : stage === 1 ? NESTS.filter(o => o.stage === 1).map(o => !o.dead && [o.x, o.z]) : stage === 2 ? [[CAP.x, CAP.z]] : fuse > 0 ? [] : CH.map(c => !c.done && [c.x, c.z]), key = ['', 'gun', 'flag', 'charge'][stage] || '';
        for (const k in SIGN) SIGN[k].forEach((o, i) => { const g = k === key && goals[i]; o.visible = !!g && !(k === 'flag' ? capIn : k === 'charge' && CH[i].on); if (g) o.position.set(g[0], H(g[0], g[1]) + (k === 'flag' ? 3.9 : 2.5) + Math.sin(T * 3 + i) * 0.12, g[1]); });
        let far = null, fd = 1e9; const lead = F.reduce((a, f) => f.down || f.out ? a : Math.min(a, f.z), 99); for (const g of goals) if (g) { tmpA.set(g[0], H(g[0], g[1]) + 1, g[1]).project(camera); if (tmpA.y < 0.92) { far = null; break; } const d = lead - g[1]; if (d < fd) { fd = d; far = g; } }
        const txt = far && fd < 200 ? `${['', 'MACHINE GUNS', 'THE CROSSROADS', 'OLD THUNDER'][stage]} ${Math.max(1, Math.round(fd / 2) * 2)} m` : ''; if (txt !== wayK) { wayK = txt; el.way.classList.toggle('on', !!txt); if (txt) el.wayT.textContent = txt; }
      }
      // the flag: grey, turning to ours as the crossroads fall, and waving
      if (stage <= 2) { const k = stage === 2 ? cap : 0; flag.mat.color.setRGB(lerp(0.42, 1, k), lerp(0.42, 1, k), lerp(0.38, 1, k)); flag.cloth.position.y = 1.0 + k * 1.8; }
      { const a = flag.cloth.geometry.attributes.position, b0 = flag.base; for (let i = 0; i < a.count; i++) { const x = b0[i * 3]; a.array[i * 3 + 2] = Math.sin(x * 4 - T * 6) * 0.12 * x; } a.needsUpdate = true; }
      // each player's ring and aim mark in their colour (find yourself among seven)
      let fi = 0; if (phase === 'play' && !ending) for (const f of F) { if (f.out) continue; const y = H(f.x, f.z) + 0.05, dn = f.down, pul = dn ? 1 + Math.sin(T * 10) * 0.12 : 1; dum.position.set(f.x, y, f.z); dum.rotation.set(0, 0, 0); dum.scale.setScalar(pul); dum.updateMatrix(); footM.setMatrixAt(fi, dum.matrix); footM.setColorAt(fi, col.set(dn ? '#ff3b2a' : ctx.color(f.seat))); if (!dn) { dum.position.set(f.x + Math.sin(f.face) * 0.85, y + 0.01, f.z + Math.cos(f.face) * 0.85); dum.rotation.set(0, f.face, 0); dum.scale.setScalar(1); dum.updateMatrix(); } else dum.scale.setScalar(0), dum.updateMatrix(); aimM.setMatrixAt(fi, dum.matrix); aimM.setColorAt(fi, col.set(ctx.color(f.seat))); fi++; }
      footM.count = aimM.count = fi; for (const m of [footM, aimM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      // star shells: one goes up over their lines now and then and floats down, lighting the mud
      if (phase === 'play' && !ending && !flare && (flareT -= dt) <= 0) { flareT = 10 + Math.random() * 7; const gz = gl.z; flare = { x: (Math.random() - 0.5) * 16, z: gz - 6 - Math.random() * 6, x0: 0, z0: gz - 12, t: 0 }; flare.x0 = flare.x * 0.4; if (rich) ctx.tone({ type: 'sawtooth', f0: 300, f1: 1400, dur: 0.7, vol: 0.012 }); }
      if (flare) { const q = flare; q.t += dt; const up = Math.min(1, q.t / 0.8), y = q.t < 0.8 ? lerp(1, 11, 1 - (1 - up) * (1 - up)) : Math.max(1.2, 11 - (q.t - 0.8) * 1.25), x = lerp(q.x0, q.x, up) + Math.sin(q.t * 1.3) * 0.6, z = lerp(q.z0, q.z, up) + (q.t - 0.8 > 0 ? (q.t - 0.8) * 0.35 : 0), life = q.t < 0.8 ? 0.35 : Math.min(1, 8.6 - q.t), fl = 0.85 + Math.sin(T * 31) * 0.08 + Math.sin(T * 13) * 0.07;
        flareM.visible = true; flareM.position.set(x, y, z); flareM.quaternion.copy(camQ); flareM.scale.setScalar((q.t < 0.8 ? 0.5 : 1.4) * fl); flareL.position.set(x, y, z); flareL.intensity = Math.max(0, life) * 26 * fl; if (q.t > 0.8 && Math.random() < dt * 9) puff(x, y - 0.2, z, 1, 'smoke', { c: 0x3a3630 });
        if (q.t >= 8.6) { flare = null; flareM.visible = false; flareL.intensity = 0; } }
      else { flareM.visible = false; flareL.intensity = 0; }
      if (boomK > 0) { boomK -= dtReal * 5; if (boomK <= 0) boomR = 0; else { flareL.position.set(boomX, H(boomX, boomZ) + 1.6, boomZ); flareL.intensity = boomK * boomK * boomR * 26; } }
      // the guns far off: the sky flickers and the ground rumbles
      if (phase !== 'over' && (farT -= dtReal) <= 0) { farT = 3.5 + Math.random() * 5; farK = 0.5 + Math.random() * 0.4; if (rich) ctx.noise({ dur: 0.9, vol: 0.022, f: 90 }); }
      farK = Math.max(0, farK - dtReal * 2.6); hemi.intensity = 1.45 + farK * (Math.random() < 0.5 ? 0.55 : 0.3);
      // rain around the camera's spot
      const cx = cl.x, cz = cl.z, fall = (T * 16) % 16;
      for (let i = 0, o = 0; i < RAIN; i++, o += 6) { const x = cx + rainSeed[i * 3], z = cz + rainSeed[i * 3 + 2], y = ((rainSeed[i * 3 + 1] - fall) % 16 + 16) % 16; rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x - 0.12; rainPos[o + 4] = y + 0.7; rainPos[o + 5] = z + 0.05; }
      rainG.attributes.position.needsUpdate = true;
    }
    const _fog = new THREE.Color(FOG);
    function camStep(dtReal) {
      if (phase !== 'cine') { const g = gameCam(); g.set(tmpA, tmpB); const k = Math.min(1, dtReal * 3); gp.lerp(tmpA, k); gl.lerp(tmpB, k); cp.copy(gp); cl.copy(gl); }
      else { gp.copy(cp); gl.copy(cl); }
      shake = Math.max(0, shake - dtReal * 1.6); const s = shake * shake * 0.5;
      camera.position.set(cp.x + (Math.random() - 0.5) * s, cp.y + (Math.random() - 0.5) * s, cp.z + (Math.random() - 0.5) * s); camera.lookAt(cl); sky.position.copy(camera.position);
      sun.position.set(cl.x - 17, 24, cl.z + 7); sun.target.position.set(cl.x, 0, cl.z - 2); sun.target.updateMatrixWorld();
    }
    function hudStep(dtReal) {
      orders(); paintTix();
      F.forEach((f, i) => { const r = el.rows[i]; const hp = f.out ? 0 : f.down ? Math.max(0, 1 - f.bleed / BLEED) : f.hp / 100; r.children[2].firstChild.style.transform = `scaleX(${hp.toFixed(3)})`; if (r._k !== f.kills) { r._k = f.kills; r.children[3].textContent = f.kills; } { const k = f.down || f.out ? 0 : clamp(1 - f.actT / f.r.act[2], 0, 1), q = (k * 40) | 0; if (r._a !== q) { r._a = q; r.children[4].firstChild.style.transform = `scaleX(${q / 40})`; r.classList.toggle('act', q === 40); } } r.classList.toggle('down', f.down); r.classList.toggle('out', f.out); r.classList.toggle('hit', (f.hitT = (f.hitT || 0) - dtReal) > 0 && !f.down); r.classList.toggle('low', !f.down && !f.out && f.hp < 35); });
      const inRing = F.some(f => !f.down && !f.out && !f.seat.bot && SHELLS.some(s => s.own === 'e' && Math.hypot(f.x - s.x, f.z - s.z) < s.r)); el.warn.classList.toggle('on', inRing && phase === 'play');
    }

    G.dispose = () => {
      for (const f of F) { f.ch.hold(null); f.ch.dispose(); f.prop.traverse(o => o.isMesh && o.geometry.dispose()); if (f.pack) f.pack.traverse(o => o.isMesh && o.geometry.dispose()); for (const t of [f.tag, f.help]) { t.material.map.dispose(); t.material.dispose(); } }
      sarge.dispose(); for (const k in SIGN) for (const o of SIGN[k]) { o.material.map.dispose(); o.material.dispose(); }
      for (const f of F) ctx.status(f.seat, { msg: '', hp: null });
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const m of [bodyM, headM, helmM, legM, puffM, glowM, tracerM, nadeM, beamM, tickM, wireM, footM, aimM, ...FLORA]) m.dispose();
      for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};

// merge a few plain geometries (position + normal, and color when they have one) into one
function BufferGeometryMerge(list) {
  let n = 0, idx = 0; for (const g of list) { n += g.attributes.position.count; idx += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tint = list[0].attributes.color ? new Float32Array(n * 3) : null, ind = []; let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (tint) tint.set(g.attributes.color.array, o * 3); if (g.index) for (const i of g.index.array) ind.push(i + o); else for (let i = 0; i < g.attributes.position.count; i++) ind.push(i + o); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (tint) out.setAttribute('color', new THREE.BufferAttribute(tint, 3)); out.setIndex(ind); return out;
}
