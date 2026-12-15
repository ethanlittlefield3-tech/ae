// ---------- HEIST: the whole crew robs the First Bank of Bad Decisions. Everybody has a different job ----------
// The TV shows the bank from above at night, cut open like a blueprint. Each phone is one crew member with one ROLE
// (driller, hacker, muscle, inside man, distraction, bag man, wheelman: see heist-logic.js) and the same GRAB button.
// The job, in order: lift the keycard off the sleeping manager (office: keypad door), get through the security door,
// swipe the card at the vault and drill it, bag the money, get it to the van. Guards walk rounds with flashlights,
// cameras sweep; being seen fills the HEAT meter. Full heat, or the morning shift, or the vault's silent alarm: cops.
// Then everybody gets in the van, or gets cuffed. No physics engine: walkers are circles, the bank is boxes, guards,
// cops and bots find their way on a grid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { roleOf, rolesFor, B, OUT, WALLS, DOORS, FURN, ROOMS, roomOf, SPOTS, ROAD_LEN, roadAt, roadS, clear, inCone, sees, visible, BOXES, target, money, payout, rayHit } from './heist-logic.js';

const PI = Math.PI, CELL = 0.5, GX = Math.ceil((OUT.x1 - OUT.x0) / CELL), GZ = Math.ceil((OUT.z1 - OUT.z0) / CELL), RAD = 0.34;
const SPEED = 3.4, VAN_V = 8.5, WH = 1.3;
const DRILL = { x: 0, z: -3.55 }, PANEL = { x: 2.05, z: -3.7 }, MANAGER = { x: 11.3, z: -5.55 }, BREAK = { x: -11.6, z: 5.2 };
const DEPOSIT = [{ x: -3, z: -7.75 }, { x: 0, z: -7.75 }, { x: 3, z: -7.75 }];
const ROUTES = [
  [{ x: -5, z: 5.7 }, { x: 5, z: 5.7 }, { x: 5.4, z: 2.0 }, { x: -5.4, z: 2.0 }],                                   // lobby
  [{ x: -5.6, z: -3 }, { x: 5.6, z: -3 }],                                                                         // vault hall
  [{ x: -10.3, z: -7 }, { x: -10.3, z: -2.8 }, { x: -8.2, z: -0.4 }, { x: -11.3, z: 2.6 }, { x: -9, z: 5.6 }, { x: -11.3, z: 2.6 }, { x: -10.3, z: -2.8 }], // west wing
  [{ x: 10.5, z: -1.9 }, { x: 12.8, z: 1.2 }, { x: 10.5, z: 4.4 }, { x: 12.6, z: 6.2 }, { x: 8.3, z: 1.4 }],          // count room and dock
];
const CAMS = [
  { x: 6.55, z: 6.55, aim: { x: 0, z: 2.5 }, sweep: 0.7, len: 7 }, { x: -6.6, z: -1.95, aim: { x: 0, z: -3.2 }, sweep: 0.95, len: 7.5 },
  { x: -13.6, z: -4.15, aim: { x: -9.5, z: -0.5 }, sweep: 0.5, len: 6.5 }, { x: 13.6, z: 6.6, aim: { x: 10, z: 3.2 }, sweep: 0.6, len: 6.5 },
];
const SAY = {
  spotted: ['HEY! YOU!', 'FREEZE!', 'WHO ARE YOU?', 'STOP RIGHT THERE'],
  cam: ['CAMERA SEES YOU', 'SMILE, YOU ARE ON CAMERA', 'THE CAMERA SAW THAT'],
  ko: ['NIGHTY NIGHT', 'GUARD DOWN', 'OUT COLD', 'SLEEPY TIME'],
  cuff: n => [`${n} GOT CUFFED`, `${n} IS IN ZIP TIES`, `THEY GOT ${n}`],
  bag: ['KA-CHING', 'IN THE VAN', 'MONEY IN THE BAG', 'CHA-CHING'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const turn = (h, to, k) => { let d = to - h; d = Math.atan2(Math.sin(d), Math.cos(d)); return h + d * Math.min(1, k); };

// ----- the grid that guards, cops and bots walk on. Rebuilt when a door opens -----
const cellOf = (x, z) => { const i = Math.max(0, Math.min(GX - 1, Math.floor((x - OUT.x0) / CELL))), j = Math.max(0, Math.min(GZ - 1, Math.floor((z - OUT.z0) / CELL))); return j * GX + i; };
const cx = k => OUT.x0 + (k % GX + 0.5) * CELL, cz = k => OUT.z0 + ((k / GX | 0) + 0.5) * CELL;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const near = (b, x, z) => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z)));

export default {
  id: 'heist', title: 'HEIST', color: '#3FE0A0', phoneBg: '#07151F', music: 'heist', musicVol: 0.42,
  tagline: 'One bank. One vault. Everybody has a job.',
  tags: ['Co-op heist', 'One job each', 'Get to the van'],
  story: 'The First Bank of Bad Decisions keeps a vault full of cash, a gold cart and a hundred safe deposit boxes nobody has opened since 1987. Tonight there are a few sleepy guards, some cameras and one manager who fell asleep at his desk with the keycard on him. You have a van, a drill, a laptop and a plan. Everybody has one job. Do yours.',
  how: ['Your phone says your role. Every role has its own button, plus GRAB (bags, the keycard, the gold cart, a cuffed friend).', 'The plan: keycard off the manager, through the security door, swipe and drill the vault, bags to the van.', 'Flashlights and cameras fill the HEAT meter. Full heat, the morning shift or the vault\'s silent alarm calls the cops.', 'Cops come in. GRAB by the van to GET IN. Whoever is not in the van when it leaves is cuffed.'],
  phone: 'Stick: sneak around.\nYour role button (DRILL, HACK, PUNCH, SCHMOOZE, BANG, THROW or HONK).\nGRAB: bags, the keycard, the gold cart, freeing a friend, getting in the van.',
  drinks: 'Cuffed: drink 2. Short of the target: everyone drinks 1. The loudest crook drinks 1 more. Whoever carried the most money hands out 2. A big haul: the wheelman hands out 1.',
  wins: 'The crew wins if the van gets away with the target. Cuffed crooks lose either way.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const SHIFT = Math.max(20, ctx.opt('hsshift', 210)), SILENT = Math.max(3, ctx.opt('hscops', 55)), LOUD = Math.max(3, ctx.opt('hsloud', 25)), ESC = Math.max(5, ctx.opt('hsesc', 45));
    const GOAL = target(n);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x060a12); scene.fog = null;
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 160);
    const CAM = { play: { p: new THREE.Vector3(0, 31, 17.5), t: new THREE.Vector3(0, 0, 0.9) }, plan: { p: new THREE.Vector3(0, 40, 6), t: new THREE.Vector3(0, 0, 0.4) } };
    const camP = CAM.plan.p.clone(), camT = CAM.plan.t.clone(); camera.position.copy(camP); camera.lookAt(camT);
    const hemi = new THREE.HemisphereLight(0xa9b8ff, 0x1a1420, 1.35); scene.add(hemi);
    const moon = new THREE.DirectionalLight(0xc9d6ff, 1.25); moon.position.set(-8, 26, 12); moon.castShadow = L.sh; moon.shadow.mapSize.set(L.map, L.map);
    Object.assign(moon.shadow.camera, { left: -21, right: 21, top: 14, bottom: -14, near: 1, far: 60 }); moon.shadow.bias = -0.0008; scene.add(moon);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!TEST) for (const [nm, f] of [['hs-punch', 'kenney-impact/impactPunch_heavy_000.ogg'], ['hs-bang', 'kenney-scifi/explosionCrunch_002.ogg'], ['hs-door', 'kenney-scifi/doorOpen_000.ogg'], ['hs-card', 'kenney-interface/confirmation_001.ogg'], ['hs-bad', 'kenney-interface/error_004.ogg'], ['hs-bag', 'kenney-interface/drop_002.ogg'], ['hs-loop', 'kenney-interface/glitch_001.ogg'], ['hs-vault', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['hs-win', 'kenney-jingles/jingles_SAX07.ogg'], ['hs-cash', 'kenney-interface/confirmation_003.ogg']]) ctx.sound(nm, f);
    const sfx = (k, alt, v = 1) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- doors, walls and the walking grid -----
    const D = DOORS.map(d => ({ ...d, open: false, prog: 0, mesh: null }));
    const door = id => D.find(d => d.id === id);
    const shut = () => D.filter(d => !d.open);
    let BOX = [], LOSBOX = [], blocked = new Uint8Array(GX * GZ); const FIELDS = new Map();
    function rebuild() {
      BOX = [...WALLS, ...FURN, ...shut()]; LOSBOX = [...WALLS, ...shut()];
      for (let k = 0; k < GX * GZ; k++) { const x = cx(k), z = cz(k); blocked[k] = x < OUT.x0 + RAD || x > OUT.x1 - RAD || z < OUT.z0 + RAD || z > OUT.z1 - RAD || BOX.some(b => near(b, x, z) < RAD + 0.04) ? 1 : 0; }
      FIELDS.clear();
    }
    rebuild();
    function field(tx, tz) {
      const d = new Int16Array(GX * GZ).fill(-1), q = []; let c = cellOf(tx, tz);
      if (blocked[c]) { let best = -1, bd = 1e9; for (let k = 0; k < GX * GZ; k++) if (!blocked[k]) { const dd = Math.hypot(cx(k) - tx, cz(k) - tz); if (dd < bd) { bd = dd; best = k; } } c = best; }
      d[c] = 0; q.push(c); bfs(d, q); return d;
    }
    function bfs(d, q) {
      for (let h = 0; h < q.length; h++) {
        const k = q[h], i = k % GX, j = k / GX | 0;
        for (const [di, dj] of N8) {
          const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const nb = b * GX + a;
          if (blocked[nb] || d[nb] >= 0) continue; if (di && dj && (blocked[j * GX + a] || blocked[b * GX + i])) continue;
          d[nb] = d[k] + 1; q.push(nb);
        }
      }
    }
    const fieldFor = (x, z) => { const k = 'c' + cellOf(x, z); let f = FIELDS.get(k); if (!f) { if (FIELDS.size > 160) FIELDS.clear(); f = field(x, z); FIELDS.set(k, f); } return f; };
    function stepOn(fd, x, z, tx, tz) {
      const c = cellOf(x, z), here = fd[c];
      if (here >= 0 && here <= 1) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); return d < 0.12 ? null : { x: dx / d, z: dz / d, d }; }
      const i = c % GX, j = c / GX | 0; let best = -1, bv = here >= 0 ? here : 1e9;
      for (const [di, dj] of N8) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const nb = b * GX + a, v = fd[nb]; if (v >= 0 && v < bv && !(di && dj && (blocked[j * GX + a] || blocked[b * GX + i]))) { bv = v; best = nb; } }
      if (best < 0) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d, d }; }
      const dx = cx(best) - x, dz = cz(best) - z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d, d: bv * CELL };
    }
    const wayTo = (o, t) => stepOn(fieldFor(t.x, t.z), o.x, o.z, t.x, t.z);
    function pushOut(o, r) {
      for (const b of BOX) {
        const px = Math.max(b.x0, Math.min(b.x1, o.x)), pz = Math.max(b.z0, Math.min(b.z1, o.z)), dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz);
        if (d < r) { if (d > 1e-5) { o.x = px + dx / d * r; o.z = pz + dz / d * r; } else { const l = o.x - b.x0, rr = b.x1 - o.x, t = o.z - b.z0, bb = b.z1 - o.z, m = Math.min(l, rr, t, bb); if (m === l) o.x = b.x0 - r; else if (m === rr) o.x = b.x1 + r; else if (m === t) o.z = b.z0 - r; else o.z = b.z1 + r; } }
      }
      o.x = Math.max(OUT.x0 + r, Math.min(OUT.x1 - r, o.x)); o.z = Math.max(OUT.z0 + r, Math.min(OUT.z1 - r, o.z));
    }

    // ----- the floor: one painted canvas (street, rooms, light pools, labels) -----
    {
      const PX = 32, W = OUT.x1 - OUT.x0, H = OUT.z1 - OUT.z0, c = document.createElement('canvas'); c.width = Math.round(W * PX); c.height = Math.round(H * PX); const x = c.getContext('2d');
      const R = (x0, z0, x1, z1) => [(x0 - OUT.x0) * PX, (z0 - OUT.z0) * PX, (x1 - x0) * PX, (z1 - z0) * PX], X = v => (v - OUT.x0) * PX, Z = v => (v - OUT.z0) * PX;
      x.fillStyle = '#161a20'; x.fillRect(0, 0, c.width, c.height); // asphalt
      for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.5 ? '#1c2028' : '#12151a'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
      x.fillStyle = '#2a2d33'; x.fillRect(...R(-15.2, -10.6, 15.2, 8.0)); // the sidewalk round the bank
      x.strokeStyle = '#e8c547'; x.lineWidth = 3; x.setLineDash([22, 18]); x.beginPath(); x.moveTo(X(-18.6), Z(10.6)); x.lineTo(X(18.6), Z(10.6)); x.stroke(); x.setLineDash([]);
      for (const s of SPOTS) { x.strokeStyle = '#ffffff55'; x.lineWidth = 3; const hz = s.id === 'front'; x.strokeRect(...R(s.x - (hz ? 1.8 : 1.0), s.z - (hz ? 1.0 : 1.8), s.x + (hz ? 1.8 : 1.0), s.z + (hz ? 1.0 : 1.8))); }
      for (const r of ROOMS) {
        x.fillStyle = r.col; x.fillRect(...R(r.x0, r.z0, r.x1, r.z1)); const [rx, rz, rw, rh] = R(r.x0, r.z0, r.x1, r.z1);
        if (r.id === 'LOBBY') { x.fillStyle = '#00000022'; for (let a = 0; a < rw; a += 32) for (let b = 0; b < rh; b += 32) if (((a + b) / 32) % 2) x.fillRect(rx + a, rz + b, 32, 32); x.fillStyle = '#8c2b33'; x.fillRect(...R(-1.4, 1.4, 1.4, 7)); }
        else if (r.id === 'VAULT') { x.strokeStyle = '#00000030'; x.lineWidth = 2; for (let a = 0; a < rw; a += 20) { x.beginPath(); x.moveTo(rx + a, rz); x.lineTo(rx + a, rz + rh); x.stroke(); } }
        else if (r.id === 'OFFICE') { x.fillStyle = '#5a4a72'; x.fillRect(...R(9.2, -8.4, 13.4, -4.6)); }
        else { x.strokeStyle = '#00000022'; x.lineWidth = 2; for (let a = 0; a < rh; a += 20) { x.beginPath(); x.moveTo(rx, rz + a); x.lineTo(rx + rw, rz + a); x.stroke(); } }
      }
      // pools of light from the ceiling lamps, so the rooms read at night
      for (const [lx, lz, r] of [[0, 3.2, 4.2], [-4, 5.6, 2.6], [4, 5.6, 2.6], [0, -3, 3], [0, -6.8, 3.4], [-10.5, -6.8, 2.6], [-10.5, -1.8, 2.4], [-10.5, 3.8, 2.6], [11, -6, 2.8], [11, -0.4, 2.6], [11, 4.5, 2.8], [0, 9.6, 3], [-16.4, -1.8, 2.4], [16.4, 4.5, 2.4]]) {
        const g = x.createRadialGradient(X(lx), Z(lz), 0, X(lx), Z(lz), r * PX); g.addColorStop(0, '#fff1c844'); g.addColorStop(1, '#fff1c800'); x.fillStyle = g; x.beginPath(); x.arc(X(lx), Z(lz), r * PX, 0, 7); x.fill();
      }
      x.font = '700 22px Oxanium, system-ui, sans-serif'; x.textAlign = 'center';
      for (const r of ROOMS) { const [rx, rz, rw, rh] = R(r.x0, r.z0, r.x1, r.z1); x.fillStyle = '#ffffff26'; x.fillText(r.id, rx + rw / 2, rz + (r.id === 'LOBBY' ? rh - 18 : r.id === 'VAULT' ? 26 : rh / 2 + 8), rw - 16); }
      x.fillStyle = '#ffffff30'; x.font = '800 28px Oxanium, system-ui, sans-serif'; for (const s of SPOTS) x.fillText('VAN', X(s.x), Z(s.z) + 10);
      // where the crew works: dashed rings
      const ring = (p, col, label) => { x.strokeStyle = col; x.lineWidth = 3; x.setLineDash([7, 5]); x.beginPath(); x.arc(X(p.x), Z(p.z), 0.5 * PX, 0, 7); x.stroke(); x.setLineDash([]); if (label) { x.font = '800 13px Oxanium, system-ui, sans-serif'; x.fillStyle = col; x.fillText(label, X(p.x), Z(p.z) + 0.95 * PX); } };
      ring(door('office').at, '#7ff0c8', 'KEYPAD'); ring(door('sec').at, '#7ff0c8', 'KEYPAD'); ring(PANEL, '#ffd23a', 'SWIPE'); ring(DRILL, '#ff9a3a', ''); for (const d of DEPOSIT) ring(d, '#c9b6ff', '');
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, H)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 }))); fl.rotation.x = -PI / 2; fl.position.set((OUT.x0 + OUT.x1) / 2, 0, (OUT.z0 + OUT.z1) / 2); fl.receiveShadow = true; scene.add(fl);
      const far = new THREE.Mesh(keep(new THREE.PlaneGeometry(140, 90)), keep(new THREE.MeshBasicMaterial({ color: 0x0a0d12 }))); far.rotation.x = -PI / 2; far.position.y = -0.03; scene.add(far);
    }

    // ----- the bank: walls, furniture, the vault's shelves, lamps outside. All baked into one mesh -----
    {
      const bank = new THREE.Group();
      for (const w of WALLS) { const ww = w.x1 - w.x0, d = w.z1 - w.z0, h = w.solid ? WH + 0.05 : WH; bank.add(P(new THREE.BoxGeometry(ww, h, d), w.solid ? 0x5d6168 : 0xd9d2c3, [(w.x0 + w.x1) / 2, h / 2, (w.z0 + w.z1) / 2])); if (!w.solid) bank.add(P(new THREE.BoxGeometry(ww + 0.04, 0.08, d + 0.04), 0x24303f, [(w.x0 + w.x1) / 2, WH + 0.04, (w.z0 + w.z1) / 2])); }
      const F = k => FURN.filter(f => f.k === k), mid = f => [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2], sz = f => [f.x1 - f.x0, f.z1 - f.z0];
      const box = (f, h, col, y0 = 0) => { const [x, z] = mid(f), [w, d] = sz(f); bank.add(P(new THREE.BoxGeometry(w, h, d), col, [x, y0 + h / 2, z])); };
      for (const f of F('counter')) { box(f, 1.0, 0x6b3b2a); box({ x0: f.x0 - 0.05, x1: f.x1 + 0.05, z0: f.z0 - 0.08, z1: f.z1 + 0.05 }, 0.06, 0xd8c9a8, 1.0); for (let i = 0; i < 4; i++) bank.add(P(new THREE.BoxGeometry(0.5, 0.3, 0.06), 0x1a1d22, [-3.3 + i * 2.2, 1.25, f.z0 + 0.25])); }
      for (const f of F('bench')) { box(f, 0.45, 0x3b2a1f); }
      for (const f of F('plant')) { const [x, z] = mid(f); bank.add(P(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 10), 0x8a5a3a, [x, 0.25, z]), P(new THREE.SphereGeometry(0.42, 10, 8), 0x2f7a3a, [x, 0.82, z])); }
      for (const f of F('monitors')) { box(f, 0.8, 0x2a2e36); for (let i = 0; i < 4; i++) bank.add(P(new THREE.BoxGeometry(0.9, 0.55, 0.06), 0x6fd2ff, [-13.3 + i * 1.1, 1.15, f.z1 - 0.1])); }
      for (const f of F('desk')) { box(f, 0.78, 0x5a3a22); bank.add(P(new THREE.BoxGeometry(0.5, 0.35, 0.06), 0x111111, [11.8, 0.98, -7.0])); }
      bank.add(P(new THREE.BoxGeometry(0.75, 0.55, 0.75), 0x2a2a30, [MANAGER.x, 0.28, MANAGER.z + 0.1])); // the manager's chair
      for (const f of F('cashtable')) { box(f, 0.8, 0x6a6e66); bank.add(P(new THREE.BoxGeometry(0.6, 0.25, 0.4), 0x3a3a3a, [9.9, 0.92, -0.4])); for (let i = 0; i < 5; i++) bank.add(P(new THREE.BoxGeometry(0.32, 0.08, 0.16), 0x6fae5a, [11.3 + (i % 3) * 0.36, 0.86 + (i / 3 | 0) * 0.08, -0.7 + (i % 2) * 0.2])); }
      for (const f of F('crates')) { const [x, z] = mid(f), [w, d] = sz(f); bank.add(P(new THREE.BoxGeometry(w, 0.9, d), 0x8a6a42, [x, 0.45, z]), P(new THREE.BoxGeometry(w * 0.5, 0.6, d * 0.6), 0x7a5a36, [x - w * 0.15, 1.2, z])); }
      for (const f of F('vending')) { box(f, 1.7, 0xc0392b); bank.add(P(new THREE.BoxGeometry(0.06, 0.9, 0.8), 0x9fe3ff, [f.x1 + 0.01, 1.05, (f.z0 + f.z1) / 2])); }
      for (const f of F('breaktable')) { box(f, 0.74, 0xb99d70); bank.add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), 0xffffff, [-10.6, 0.78, 3.6]), P(new THREE.BoxGeometry(0.4, 0.12, 0.4), 0xe8a23a, [-10.1, 0.8, 4.0])); }
      for (const f of F('dumpster')) { box(f, 1.2, 0x2f6a3a); }
      for (const f of F('shelf')) { box(f, 1.25, 0x8f9399); for (let i = 0; i < 24; i++) bank.add(P(new THREE.BoxGeometry(0.3, 0.26, 0.04), 0xc8a840, [-4.0 + (i % 12) * 0.72, 0.3 + (i / 12 | 0) * 0.45, f.z1 + 0.02])); }
      // the vault: gold bars on pallets along the sides, a cash stack, the wall of safe deposit boxes
      for (const sx of [-3.9, 3.9]) { bank.add(P(new THREE.BoxGeometry(0.9, 0.12, 2.6), 0x6a4a2a, [sx, 0.06, -6.6])); for (let i = 0; i < 6; i++) bank.add(P(new THREE.BoxGeometry(0.34, 0.14, 0.7), 0xE8B84A, [sx - 0.2 + (i % 2) * 0.4, 0.2, -7.4 + (i / 2 | 0) * 0.8])); }
      // outside: street lamps, a hydrant, the bank's sign over the front door
      for (const [lx, lz] of [[-9, 8.2], [9, 8.2], [-15.6, -6], [15.6, 0.5]]) bank.add(P(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 6), 0x30343a, [lx, 1.6, lz]), P(new THREE.BoxGeometry(0.5, 0.12, 0.3), 0xfff1c8, [lx, 3.2, lz]));
      bank.add(P(new THREE.CylinderGeometry(0.16, 0.18, 0.55, 8), 0xc0392b, [5.5, 0.28, 8.1]));
      for (const [px, pz] of [[-2.1, 7.55], [2.1, 7.55]]) bank.add(P(new THREE.CylinderGeometry(0.2, 0.24, 1.6, 10), 0xd9d2c3, [px, 0.8, pz]));
      bake(bank, [], { shadows: true }); bank.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); scene.add(bank);
      // the sign: a painted board over the front door
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 64; const sx = sc.getContext('2d'); sx.fillStyle = '#0d2a1f'; sx.fillRect(0, 0, 512, 64); sx.strokeStyle = '#E8B84A'; sx.lineWidth = 4; sx.strokeRect(4, 4, 504, 56);
      sx.font = '800 30px Oxanium, system-ui, sans-serif'; sx.textAlign = 'center'; sx.fillStyle = '#E8B84A'; sx.fillText('FIRST BANK OF BAD DECISIONS', 256, 44, 480);
      const st = keep(new THREE.CanvasTexture(sc)); st.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(6, 0.75)), keep(new THREE.MeshBasicMaterial({ map: st }))); sign.rotation.x = -PI / 2.6; sign.position.set(0, WH + 0.5, 7.25); scene.add(sign);
    }
    // ----- the locked doors: keypad doors slide away; the vault door swings open on its hinge -----
    const lockR = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30 })), lockG = keep(new THREE.MeshBasicMaterial({ color: 0x3bff8a })), doorM = keep(new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.5, roughness: 0.4 }));
    for (const d of D) {
      if (d.kind === 'keypad') {
        const g = new THREE.Mesh(keep(new THREE.BoxGeometry(d.x1 - d.x0, WH * 0.96, d.z1 - d.z0)), doorM); g.position.set((d.x0 + d.x1) / 2, WH * 0.48, (d.z0 + d.z1) / 2); g.castShadow = L.sh; scene.add(g); d.mesh = g;
        const pad = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.22, 0.22)), lockR); pad.position.set(d.at.x + (d.id === 'sec' ? 0.45 : 0.55), WH * 0.75, d.at.z + (d.id === 'sec' ? -0.55 : -0.6)); scene.add(pad); d.pad = pad;
      } else {
        const hinge = new THREE.Group(); hinge.position.set(d.x0, 0, (d.z0 + d.z1) / 2); scene.add(hinge);
        const disk = new THREE.Group(), body = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.1, 1.1, 0.32, 28)), keep(new THREE.MeshStandardMaterial({ color: 0xa8b0bb, metalness: 0.7, roughness: 0.32 }))); body.rotation.x = PI / 2; disk.add(body);
        const wheel = new THREE.Mesh(keep(new THREE.TorusGeometry(0.45, 0.06, 8, 20)), keep(new THREE.MeshStandardMaterial({ color: 0xE8B84A, metalness: 0.8, roughness: 0.3 }))); wheel.position.z = 0.2; disk.add(wheel);
        for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.9, 0.06, 0.06)), wheel.material); sp.rotation.z = i * PI / 3; sp.position.z = 0.2; disk.add(sp); }
        disk.position.set(1.1, 1.1, 0); disk.scale.set(1, 1, 1); hinge.add(disk); body.castShadow = L.sh; d.mesh = hinge; d.wheel = disk;
        const pad = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.4, 0.12)), lockR); pad.position.set(PANEL.x, 1.0, -4.3); scene.add(pad); d.pad = pad;
      }
    }
    // the drill rig waiting in front of the vault (the crew brought it)
    const rig = new THREE.Group();
    { const r = new THREE.Group(); r.add(P(new THREE.BoxGeometry(0.7, 0.5, 0.5), 0xffa13a, [0, 0.55, 0]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6), 0x555555, [0.25, 0.3, 0]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6), 0x555555, [-0.25, 0.3, 0]), P(new THREE.CylinderGeometry(0.08, 0.02, 0.5, 8), 0xdddddd, [0, 0.62, -0.45], { r: [PI / 2, 0, 0] })); bake(r, [], { shadows: true }); rig.add(r); rig.position.set(DRILL.x, 0, DRILL.z + 0.15); scene.add(rig); }
    const spark = new THREE.Mesh(keep(new THREE.SphereGeometry(0.16, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0xffe38a }))); spark.position.set(0, 0.6, -4.25); spark.visible = false; scene.add(spark);

    // ----- the figures nobody plays: guards, cops and the manager. One instanced mesh each, one draw call each -----
    function figure(kind) {
      const g = new THREE.Group(), cloth = kind === 'cop' ? 0x1d3a78 : kind === 'boss' ? 0x3a3a44 : 0x6f7f96, pants = kind === 'cop' ? 0x14244a : kind === 'boss' ? 0x2a2a30 : 0x2b3446;
      g.add(P(new THREE.BoxGeometry(0.16, 0.5, 0.18), pants, [-0.11, 0.25, 0]), P(new THREE.BoxGeometry(0.16, 0.5, 0.18), pants, [0.11, 0.25, 0]));
      g.add(P(new THREE.BoxGeometry(0.5, 0.56, 0.3), cloth, [0, 0.78, 0]), P(new THREE.BoxGeometry(0.52, 0.07, 0.32), 0x111111, [0, 0.53, 0]));
      g.add(P(new THREE.BoxGeometry(0.13, 0.46, 0.14), cloth, [-0.32, 0.8, 0.02]), P(new THREE.BoxGeometry(0.13, 0.46, 0.14), cloth, [0.32, 0.8, 0.06], { r: [-0.5, 0, 0] }));
      g.add(P(new THREE.SphereGeometry(0.2, 12, 10), 0xe0b08a, [0, 1.25, 0]), P(new THREE.SphereGeometry(0.035, 6, 5), 0x111111, [-0.07, 1.28, 0.18]), P(new THREE.SphereGeometry(0.035, 6, 5), 0x111111, [0.07, 1.28, 0.18]));
      if (kind === 'boss') { g.add(P(new THREE.BoxGeometry(0.08, 0.34, 0.02), 0xc0392b, [0, 0.84, 0.16])); g.add(P(new THREE.SphereGeometry(0.205, 12, 8, 0, PI * 2, 0, PI / 3), 0x6a5a4a, [0, 1.27, 0])); }
      else {
        g.add(P(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), kind === 'cop' ? 0x10183a : 0x2b3446, [0, 1.44, 0]), P(new THREE.BoxGeometry(0.34, 0.03, 0.18), 0x111111, [0, 1.39, 0.17]));
        if (kind === 'cop') g.add(P(new THREE.BoxGeometry(0.08, 0.08, 0.02), 0xE8B84A, [0, 1.45, 0.22]), P(new THREE.BoxGeometry(0.08, 0.1, 0.02), 0xE8B84A, [-0.14, 0.92, 0.16]));
        else g.add(P(new THREE.CylinderGeometry(0.05, 0.06, 0.28, 8), 0x222222, [0.33, 0.7, 0.3], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 8), 0xfff4b0, [0.33, 0.7, 0.45], { r: [PI / 2, 0, 0] }));
      }
      bake(g, [], { shadows: false }); const m = g.children.find(c => c.isMesh); const geo = m.geometry; own.push(geo); return geo;
    }
    const SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }); keep(SKIN);
    const NG = 4, NCOP = 7;
    const guardIM = new THREE.InstancedMesh(figure('guard'), SKIN, NG), copIM = new THREE.InstancedMesh(figure('cop'), SKIN, NCOP), bossIM = new THREE.InstancedMesh(figure('boss'), SKIN, 1);
    for (const im of [guardIM, copIM, bossIM]) { im.castShadow = L.sh; im.frustumCulled = false; scene.add(im); }
    // icons over heads: ? ! zzz BREAK @
    const iconTex = {}; for (const [k, txt, col] of [['q', '?', '#FFD23A'], ['ex', '!', '#FF3B30'], ['zz', 'zzz', '#9fd3ff'], ['brk', 'BREAK', '#7ff0c8'], ['daze', '@#!', '#FFD23A']]) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.font = `800 ${txt.length > 2 ? 30 : 50}px Oxanium, system-ui, sans-serif`; x.textAlign = 'center'; x.lineWidth = 8; x.strokeStyle = '#0a0d12'; x.lineJoin = 'round'; x.strokeText(txt, 64, 48); x.fillStyle = col; x.fillText(txt, 64, 48);
      iconTex[k] = keep(new THREE.CanvasTexture(c)); iconTex[k].colorSpace = THREE.SRGBColorSpace;
    }
    const icon = () => { const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: iconTex.q, depthTest: false, transparent: true }))); s.scale.set(1.0, 0.5, 1); s.renderOrder = 11; s.visible = false; scene.add(s); return s; };
    const setIcon = (s, k) => { if (!k) { s.visible = false; return; } s.visible = true; if (s.material.map !== iconTex[k]) { s.material.map = iconTex[k]; s.material.needsUpdate = true; } };
    // flashlights and camera views: flat fans on the floor
    // flashlights and camera views: flat fans on the floor, each ray cut short where a wall (or a shut door) stops it
    const FANN = 18;
    function fan(col, op, half) {
      const g = new THREE.BufferGeometry(), pos = new Float32Array((FANN + 2) * 3), idx = []; for (let i = 1; i <= FANN; i++) idx.push(0, i, i + 1);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); keep(g);
      const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }))); m.renderOrder = 2; m.frustumCulled = false; m.half = half; scene.add(m); return m;
    }
    function aimFan(m, ox, oz, h, len) {
      const p = m.geometry.attributes.position, a = p.array, boxes = LOSBOX; a[0] = ox; a[1] = 0.05; a[2] = oz;
      for (let i = 0; i <= FANN; i++) { const ang = h - m.half + 2 * m.half * i / FANN, dx = Math.sin(ang), dz = Math.cos(ang), d = rayHit(ox, oz, dx, dz, len, boxes); a[(i + 1) * 3] = ox + dx * d; a[(i + 1) * 3 + 1] = 0.05; a[(i + 1) * 3 + 2] = oz + dz * d; }
      p.needsUpdate = true;
    }
    // ----- the guards -----
    const NGUARD = Math.min(NG, 2 + (n >= 3 ? 1 : 0) + (n >= 5 ? 1 : 0));
    const guardOrder = [0, 1, 2, 3];
    const guards = guardOrder.slice(0, NGUARD).map((ri, i) => {
      const route = ROUTES[ri], p = route[0];
      const g = { i, route, wi: 1, x: p.x, z: p.z, h: 0, vx: 0, vz: 0, st: 'patrol', t: 0, pause: 0, sus: 0, at: null, f: null, ko: 0, stun: 0, hit: 0, reported: false, len: 5, half: 0.55, icon: icon(), cone: fan(0xfff0a0, 0.2, 0.55), bob: rnd() * 6, seen: null };
      return g;
    });
    const manager = { x: MANAGER.x, z: MANAGER.z, h: PI, card: true, awake: 0, icon: icon() };
    const cams = CAMS.map((c, i) => ({ ...c, i, base: angTo(c, c.aim), h: angTo(c, c.aim), half: 0.36, loop: 0, look: 0, lookAt: null, ph: rnd() * 6, see: false, cone: fan(0x9fd3ff, 0.16, 0.36), head: null }));
    const camHeadM = keep(new THREE.MeshStandardMaterial({ color: 0x2a2e36 })), camEyeM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    for (const c of cams) { const g = new THREE.Group(), b = new THREE.Mesh(keep(new THREE.BoxGeometry(0.28, 0.22, 0.5)), camHeadM), e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.07, 6, 5)), camEyeM); e.position.z = 0.27; g.add(b, e); g.position.set(c.x, WH + 0.2, c.z); scene.add(g); c.head = g; }

    // ----- the loot: bags (one instanced mesh for all of them), the gold cart, the keycard -----
    const bagGeo = (() => { const g = new THREE.Group(); g.add(P(new THREE.SphereGeometry(0.3, 12, 10), 0xD8C393, [0, 0.28, 0], { s: [1.05, 0.95, 0.85] }), P(new THREE.CylinderGeometry(0.07, 0.11, 0.16, 8), 0xB89F6A, [0, 0.58, 0]), P(new THREE.TorusGeometry(0.075, 0.03, 6, 12), 0x6a4a2a, [0, 0.52, 0], { r: [PI / 2, 0, 0] }), P(new THREE.CircleGeometry(0.15, 16), 0x2E9E5B, [0, 0.3, 0.262]), P(new THREE.CircleGeometry(0.15, 16), 0x2E9E5B, [0, 0.3, -0.262], { r: [0, PI, 0] }), P(new THREE.BoxGeometry(0.035, 0.2, 0.01), 0xF4F0E0, [0, 0.3, 0.27]), P(new THREE.BoxGeometry(0.035, 0.2, 0.01), 0xF4F0E0, [0, 0.3, -0.27])); bake(g, [], { shadows: false }); const geo = g.children[0].geometry; own.push(geo); return geo; })();
    const MAXBAG = 34, bagIM = new THREE.InstancedMesh(bagGeo, SKIN, MAXBAG); bagIM.castShadow = L.sh; bagIM.frustumCulled = false; scene.add(bagIM);
    const bags = [];
    const addBag = (x, z, v, name = '', y = 0) => { if (bags.length >= MAXBAG) return null; const b = { x, z, y, v, name, st: 'floor', by: null, vx: 0, vz: 0, vy: 0, from: null }; bags.push(b); return b; };
    for (let i = 0; i < 10; i++) addBag(-2.9 + (i % 5) * 1.45, -7.0 + (i / 5 | 0) * 1.35 + (i % 2) * 0.15, 80000 + Math.round(rnd() * 8) * 5000);
    addBag(10.3, -0.4, 40000, '', 0.8); addBag(11.6, -0.4, 40000, '', 0.8); // the count room's day takings
    const deposit = DEPOSIT.map(p => ({ ...p, left: 2, prog: 0 }));
    const boxPool = shuffle(BOXES, rnd);
    const cart = { x: 2.6, z: -5.6, vx: 0, vz: 0, v: 500000, gone: false, n: 0 };
    const cartMesh = new THREE.Group();
    { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(1.0, 0.1, 0.8), 0x555a60, [0, 0.35, 0]), P(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), 0x888888, [-0.5, 0.65, -0.35]), P(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), 0x888888, [-0.5, 0.65, 0.35]), P(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), 0x888888, [-0.5, 0.95, 0], { r: [PI / 2, 0, 0] }));
      for (const [wx, wz] of [[-0.4, -0.35], [0.4, -0.35], [-0.4, 0.35], [0.4, 0.35]]) g.add(P(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), 0x111111, [wx, 0.12, wz], { r: [PI / 2, 0, 0] }));
      for (let i = 0; i < 9; i++) g.add(P(new THREE.BoxGeometry(0.4, 0.13, 0.22), 0xF0C04A, [-0.22 + (i % 2) * 0.44, 0.47 + (i / 4 | 0) * 0.14, -0.26 + (i % 3) * 0.26]));
      bake(g, [], { shadows: true }); cartMesh.add(g); scene.add(cartMesh); }
    const cardMesh = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 0.04, 0.22)), keep(new THREE.MeshBasicMaterial({ color: 0x7ff0c8 }))); scene.add(cardMesh);
    const cardHalo = new THREE.Mesh(keep(new THREE.RingGeometry(0.28, 0.36, 20)), keep(new THREE.MeshBasicMaterial({ color: 0x7ff0c8, transparent: true, opacity: 0.7, depthWrite: false }))); cardHalo.rotation.x = -PI / 2; scene.add(cardHalo);
    let cardOn = null, cardFloor = null; // who carries the keycard; or where it lies

    // ----- the van, the patrol car, the cop cars (library models, one draw call each; boxes until they load) -----
    const van = { s: roadS(SPOTS[2].x, SPOTS[2].z), v: 0, x: 0, z: 0, h: 0, honk: 0, root: new THREE.Group(), gone: 0, out: 0 };
    const vanBox = new THREE.Mesh(keep(new THREE.BoxGeometry(1.5, 1.5, 3.0)), keep(new THREE.MeshStandardMaterial({ color: 0xE8E0CF }))); vanBox.position.y = 0.85; vanBox.castShadow = L.sh; van.root.add(vanBox); scene.add(van.root);
    const patrol = { x: -24, dir: 1, t: TEST ? 9999 : 22, on: false, saw: false, warn: false, root: new THREE.Group() };
    const patBox = new THREE.Mesh(keep(new THREE.BoxGeometry(1.5, 1.2, 3.0)), keep(new THREE.MeshStandardMaterial({ color: 0x1d2a44 }))); patBox.position.y = 0.7; patrol.root.add(patBox); patrol.root.visible = false; scene.add(patrol.root);
    const patCone = fan(0xfff6c8, 0.22, 0.45); patCone.visible = false;
    const sirenR = keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a })), sirenB = keep(new THREE.MeshBasicMaterial({ color: 0x2a6bff })), sirenG = keep(new THREE.BoxGeometry(0.5, 0.16, 0.3));
    const addSiren = root => { const r = new THREE.Mesh(sirenG, sirenR), b = new THREE.Mesh(sirenG, sirenB); r.position.set(-0.28, 1.5, 0); b.position.set(0.28, 1.5, 0); root.add(r, b); root.userData.siren = [r, b]; };
    addSiren(patrol.root);
    const copCars = [];
    async function loadCar(name, len) {
      const m = await ctx.lib(`kenney-car-kit/${name}.glb`, { shadows: false }); m.updateMatrixWorld(true); const geos = []; let mat = null;
      m.traverse(o => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); geos.push(g); mat = mat || o.material; } });
      const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); g.computeBoundingBox(); const b = g.boundingBox, l = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), alongX = b.max.x - b.min.x > b.max.z - b.min.z;
      g.translate(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2); if (alongX) g.rotateY(PI / 2); g.scale(len / l, len / l, len / l); own.push(g); return { g, mat };
    }
    loadCar('van', 3.2).then(({ g, mat }) => { if (dead) return; const m = new THREE.Mesh(g, mat); m.castShadow = L.sh; van.root.add(m); vanBox.visible = false; }).catch(() => { });
    let copCarGeo = null;
    loadCar('police', 3.1).then(({ g, mat }) => { if (dead) return; copCarGeo = { g, mat }; const m = new THREE.Mesh(g, mat); patrol.root.add(m); patBox.visible = false; for (const c of copCars) if (!c.model) { c.model = new THREE.Mesh(g, mat); c.root.add(c.model); c.box.visible = false; } }).catch(() => { });

    // ----- the crew -----
    const roleIds = rolesFor(n), order = shuffle(players.map((_, i) => i), rnd);
    function roleTag(name, role, color) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.textAlign = 'center'; x.lineJoin = 'round';
      x.font = '700 22px Oxanium, system-ui, sans-serif'; x.lineWidth = 6; x.strokeStyle = '#0a0d12'; x.strokeText(role, 128, 28, 240); x.fillStyle = '#d9fff0'; x.fillText(role, 128, 28, 240);
      x.font = '800 38px Oxanium, system-ui, sans-serif'; x.lineWidth = 9; x.strokeText(name, 128, 74, 240); x.fillStyle = color; x.fillText(name, 128, 74, 240);
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true }))); s.scale.set(1.75, 0.66, 1); s.renderOrder = 10; return s;
    }
    const F = players.map((seat, i) => {
      const role = roleIds[order.indexOf(i)] || 'bagman', r = roleOf(role);
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); scene.add(ch.root);
      const tag = roleTag(seat.name, r.short, ctx.color(seat)); tag.position.y = ch.height + 0.55; ch.root.add(tag);
      const start = role === 'wheel' ? { x: 0, z: 0 } : { x: 17.9 - (i % 2) * 0.1, z: 1.3 + i * 0.95 + (i > 2 ? 1.9 : 0) };
      return { seat, i, id: seat.uid, role, r, ch, tag, x: start.x, z: start.z, h: -PI / 2, vx: 0, vz: 0, bags: [], card: false, cuffed: false, aboard: false, van: role === 'wheel', pushing: false, cool: 0, work: null, prog: 0, heat: 0, take: 0, free: 0, punchT: 0, ui: '', uiT: 0, bot: { t: 0, go: null, tap: false, last: null, stuck: 0 } };
    });
    const crew = () => F.filter(f => !f.van);
    const wheel = F.find(f => f.role === 'wheel') || null; if (wheel) wheel.ch.root.visible = false;
    const has = role => F.some(f => f.role === role && !f.cuffed);
    const cap = f => f.role === 'bagman' ? 3 : 1;

    // ----- the cops -----
    const cops = [];
    let copField = null, copFieldT = 0;
    const copDoors = [];

    // ----- the HUD: a blueprint with a heat meter, the take, the plan, the crew -----
    hud.innerHTML = `<div class="hs-heat"><span>HEAT</span><b><i></i></b><em>0%</em></div>
      <div class="hs-take"><span>THE TAKE</span><b>$0</b><small>TARGET ${money(GOAL)}</small></div>
      <div class="hs-clock"><span>MORNING SHIFT IN</span><b></b></div>
      <ol class="hs-plan">${['LIFT THE KEYCARD <small>office · sleeping manager</small>', 'GET PAST THE SECURITY DOOR <small>keypad · staff hall</small>', 'SWIPE AND DRILL THE VAULT', 'BAG IT · LOAD THE VAN', 'EVERYBODY IN THE VAN'].map((t, i) => `<li data-i="${i}">${t}</li>`).join('')}</ol>
      <div class="hs-say"></div><div class="hs-siren hide"></div><div class="hs-alarm hide"></div><div class="hs-patrol hide">PATROL CAR COMING</div>
      <div class="hs-crew">${F.map(f => `<div class="hs-c" style="--pc:${ctx.color(f.seat)}"><small>${esc(f.r.short)}</small><b>${esc(f.seat.name)}</b><em></em></div>`).join('')}</div>
      <div class="hs-brief"><div class="hs-bp"><h1>THE JOB</h1><h2>FIRST BANK OF BAD DECISIONS · TONIGHT · TARGET ${money(GOAL)}</h2>
        <div class="hs-cards">${F.map(f => `<div class="hs-card" style="--pc:${ctx.color(f.seat)}"><small>${esc(f.r.name)}</small><b>${esc(f.seat.name)}</b><p>${esc(f.r.job)}</p></div>`).join('')}</div>
        <p class="hs-steps">KEYCARD → SECURITY DOOR → SWIPE + DRILL → BAGS TO THE VAN → GET IN</p></div></div>
      <div class="hs-paper hide"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { heat: $('.hs-heat i'), heatN: $('.hs-heat em'), heatBox: $('.hs-heat'), take: $('.hs-take b'), clock: $('.hs-clock b'), clockL: $('.hs-clock span'), clockBox: $('.hs-clock'), plan: [...hud.querySelectorAll('.hs-plan li')], say: $('.hs-say'), siren: $('.hs-siren'), alarm: $('.hs-alarm'), patrol: $('.hs-patrol'), crew: [...hud.querySelectorAll('.hs-c em')], crewBox: [...hud.querySelectorAll('.hs-c')], brief: $('.hs-brief'), paper: $('.hs-paper') };
    let sayT = 0; const say = (t, big) => { el.say.textContent = t; el.say.classList.toggle('big', !!big); el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };

    // ----- state -----
    let T = 0, phase = 'plan', pt = TEST ? 1.5 : 11, shift = SHIFT, heat = 0, quiet = 9, alarm = null, copsT = 0, raid = false, escT = ESC, take = 0, leaveT = 0, why = '', copQ = 0, copSpawnT = 0, hudT = 0, noiseT = 0;
    const vault = { swiped: false, drill: 0, open: false, jam: false, jamT: 3.5, by: null, ang: 0 };
    const crackers = [];
    const bangFx = new THREE.Mesh(keep(new THREE.RingGeometry(0.5, 0.9, 28)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0, depthWrite: false }))); bangFx.rotation.x = -PI / 2; bangFx.position.y = 0.1; scene.add(bangFx); let bangT = 0;
    const crackG = keep(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6)), crackM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    const G = { scene, camera, done: false, results: [], headline: '', F, guards, cams, cops, bags, cart, van, vault, D, manager, deposit, SPOTS, DRILL, PANEL, MANAGER,
      get phase() { return phase; }, get heat() { return heat; }, set heat(v) { heat = v; }, get alarm() { return alarm; }, get raid() { return raid; }, get take() { return take; }, get card() { return cardOn ? cardOn.i : cardFloor ? 'floor' : manager.card ? 'manager' : 'used'; }, get copsT() { return copsT; }, get escT() { return escT; }, get shift() { return shift; }, set shift(v) { shift = v; }, GOAL };

    // ----- the phones -----
    const roleBtn = f => {
      if (f.role === 'wheel') return (raid || alarm || vault.open) && F.some(o => o.aboard) ? { label: 'GO', sub: 'floor it' } : { label: 'HONK', sub: 'guards come to the wall' };
      const sub = { driller: 'hold at the vault · tap if jammed', hacker: 'hold at a keypad · tap: loop cameras', muscle: 'tap by a guard', inside: 'hold by the manager · tap by a guard', decoy: 'tap: throw a firecracker', bagman: 'tap: throw a bag' }[f.role];
      return { label: f.r.act, sub };
    };
    function grabWord(f) {
      if (canBoard() && dist(f, van) < 2.3 && !f.bags.length) return { label: 'GET IN', sub: 'into the van' };
      const fl = pickable(f); if (fl) return { label: 'GRAB', sub: fl === 'card' ? 'the keycard' : 'the bag' };
      if (f.bags.length) return { label: 'DROP', sub: f.bags.length > 1 ? `${f.bags.length} bags` : 'the bag' };
      if (!cart.gone && dist(f, cart) < 1.5) return { label: 'PUSH', sub: 'hold: the gold cart' };
      if (F.some(o => o !== f && o.cuffed && !o.aboard && dist(o, f) < 1.4)) return { label: 'FREE', sub: 'hold: cut the zip ties' };
      return { label: 'GRAB', sub: 'bags · keycard · cart' };
    }
    function playScreen(f, force) {
      let ui, key;
      if (f.cuffed) { key = 'cuffed'; ui = { kind: 'wait', title: 'CUFFED', body: 'Zip ties. A friend can hold GRAB next to you to cut them. Or the van leaves without you.' }; }
      else if (f.aboard) { key = 'aboard'; ui = { kind: 'wait', title: 'IN THE VAN', body: 'Duck down. Yell at the wheelman.' }; }
      else if (f.van) { const a = roleBtn(f); key = 'w' + a.label; ui = { kind: 'stick', hint: 'Drive', buttons: [a] }; }
      else { const a = roleBtn(f), b = grabWord(f); key = a.label + '|' + b.label; ui = { kind: 'stick', hint: 'Sneak', buttons: [a, b] }; }
      if (key !== f.ui || force) { f.ui = key; ctx.screen(f.seat, ui); }
    }
    function statusOf(f) {
      if (phase === 'plan') return f.r.name;
      if (f.cuffed) return 'CUFFED · a friend can hold GRAB by you';
      if (f.aboard) return 'IN THE VAN';
      const where = f.van ? (spotAt() ? 'PARKED AT ' + spotAt().name : 'DRIVING') : roomOf(f.x, f.z);
      if (f.work) return `${where} · ${f.work.toUpperCase()} ${Math.round(f.prog * 100)}%`;
      if (f.role === 'driller' && vault.jam && dist(f, DRILL) < 1.6) return 'JAMMED! TAP DRILL';
      if (f.van) return `${where}${patrol.warn ? ' · PATROL COMING: GET OFF THE FRONT' : ''}${raid ? ' · COPS AT ' + copDoors.map(d => d.name).join(' + ') : ''}`;
      const carry = f.bags.length ? ` · CARRYING ${money(f.bags.reduce((a, b) => a + b.v, 0))}` : f.card ? ' · KEYCARD' : '';
      const cd = f.cool > 0 && ['hacker', 'inside', 'decoy'].includes(f.role) ? ` · ${f.r.act} ${Math.ceil(f.cool)}s` : '';
      return `${f.r.short} · ${where}${carry}${cd}`;
    }

    // ----- helpers for the plan -----
    const canBoard = () => (vault.open || !!alarm) && !van.gone;
    const spotAt = () => SPOTS.find(s => Math.hypot(s.x - van.x, s.z - van.z) < 1.8) || null;
    function pickable(f) {
      if (cardFloor && !f.card && dist(f, cardFloor) < 1.15) return 'card';
      if (f.bags.length >= cap(f)) return null;
      return bags.filter(b => b.st === 'floor' && Math.hypot(b.x - f.x, b.z - f.z) < 1.35).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0] || null;
    }
    function openDoor(d, by) {
      if (d.open) return; d.open = true; d.prog = 1; rebuild(); sfx('hs-door', 'ding', 0.9);
      if (d.kind === 'keypad') { d.pad.material = lockG; say(`${d.name} OPEN`); }
      else { vault.open = true; d.pad.material = lockG; sfx('hs-vault', 'thud', 1); say('THE VAULT IS OPEN', true); ctx.banner('THE VAULT IS OPEN', alarm ? 'grab what you can' : 'silent alarm tripped · cops on the way', 2.4); if (!alarm) { alarm = 'silent'; copsT = SILENT; } for (const o of F) if (!o.cuffed) ctx.vibrate(o.seat, 200); }
      if (by) by.prog = 0;
    }
    function addHeat(v, f) { if (alarm === 'loud' || phase !== 'heist') return; heat = Math.min(100, heat + v); if (f) f.heat += v; if (heat >= 100) loudAlarm('THE ALARM IS GOING OFF'); }
    function loudAlarm(text) {
      if (alarm === 'loud') return; alarm = 'loud'; heat = 100; if (!raid) copsT = copsT > 0 ? Math.min(copsT, LOUD) : LOUD;
      for (const g of guards) if (g.ko <= 0) { g.st = 'alert'; g.f = null; }
      ctx.banner('ALARM', text.toLowerCase(), 2.2); say(text, true); sfx('hs-bad', 'buzz', 1); for (const o of F) ctx.vibrate(o.seat, 400);
    }
    function cuff(f, by) {
      if (f.cuffed || f.aboard || f.van) return; f.cuffed = true; f.free = 0; f.work = null; f.pushing = false;
      for (const b of f.bags) { b.st = 'floor'; b.by = null; b.x = f.x + (rnd() - 0.5) * 0.8; b.z = f.z + (rnd() - 0.5) * 0.8; b.y = 0; pushOut(b, 0.3); } f.bags = [];
      if (f.card) { f.card = false; cardOn = null; cardFloor = { x: f.x + 0.5, z: f.z }; pushOut(cardFloor, 0.3); }
      f.ch.st.move = 'sit'; say(pickOf(SAY.cuff(f.seat.name))); sfx('hs-bad', 'thud', 0.8); ctx.vibrate(f.seat, 500); addHeat(15, null);
      if (by) { by.t = 3; by.st = by.cop ? 'hold' : 'patrol'; }
    }
    function load(f) { // carried bags into the van
      let got = 0; for (const b of f.bags) { b.st = 'loaded'; got += b.v; } f.bags = []; if (!got) return;
      take += got; f.take += got; say(`${pickOf(SAY.bag)} +${money(got)}`); sfx('hs-cash', 'ding', 0.8); ctx.vibrate(f.seat, 80);
    }
    function board(f) { if (f.aboard || f.cuffed) return; load(f); f.aboard = true; f.pushing = false; f.work = null; f.ch.root.visible = false; say(`${f.seat.name} IS IN THE VAN`); sfx('hs-door', 'click', 0.5); }
    function drop(f) { const b = f.bags.pop(); if (!b) return; b.st = 'floor'; b.by = null; b.x = f.x + Math.sin(f.h) * 0.6; b.z = f.z + Math.cos(f.h) * 0.6; b.y = 0; pushOut(b, 0.3); sfx('hs-bag', 'click', 0.5); }
    function grabPress(f) {
      if (canBoard() && dist(f, van) < 2.3 && !f.bags.length) { board(f); return true; }
      const p = pickable(f);
      if (p === 'card') { f.card = true; cardOn = f; cardFloor = null; sfx('hs-card', 'ding', 0.6); return true; }
      if (p) { p.st = 'carried'; p.by = f; f.bags.push(p); sfx('hs-bag', 'click', 0.6); if (p.name) say(`${f.seat.name}: ${p.name} (${money(p.v)})`); return true; }
      if (f.bags.length) { drop(f); return true; }
      return false;
    }
    // a firecracker: flies, lands, pops. Guards go and look, cameras turn, cops flinch
    function throwCracker(f, dx, dz) {
      const d = Math.hypot(dx, dz) || 1, R = 5.2; crackers.push({ x: f.x, z: f.z, y: 1.1, vx: dx / d * R / 0.7, vz: dz / d * R / 0.7, vy: 3.2, t: 0, fuse: 0.6, by: f, m: (() => { const m = new THREE.Mesh(crackG, crackM); scene.add(m); return m; })() });
      ctx.tone({ type: 'triangle', f0: 600, f1: 900, dur: 0.15, vol: 0.06 });
    }
    function bang(c) {
      bangFx.position.set(c.x, 0.1, c.z); bangT = 0.5; sfx('hs-bang', 'thud', 1); ctx.noise({ dur: 0.25, vol: 0.25, f: 900 });
      for (const g of guards) if (g.ko <= 0 && g.st !== 'alert' && g.st !== 'chase' && Math.hypot(g.x - c.x, g.z - c.z) < 9) { g.st = 'look'; g.at = { x: c.x, z: c.z }; g.t = 4; pushOut(g.at, 0.4); setIcon(g.icon, 'q'); }
      for (const k of cams) if (Math.hypot(k.x - c.x, k.z - c.z) < 10 && clear(k.x, k.z, c.x, c.z, shut())) { k.look = 4.5; k.lookAt = { x: c.x, z: c.z }; }
      for (const p of cops) if (Math.hypot(p.x - c.x, p.z - c.z) < 4.5) p.stun = 2.5;
      for (const g of guards) if (g.st === 'alert' && Math.hypot(g.x - c.x, g.z - c.z) < 4.5) g.stun = 2;
      say('BANG!');
    }
    function punch(f) {
      f.ch.st.move = 'swing'; f.ch.st.swingT = 0; f.punchT = 0.4;
      const g = guards.filter(g => g.ko <= 0 && dist(g, f) < 1.35).sort((a, b) => dist(a, f) - dist(b, f))[0];
      const p = cops.filter(p => dist(p, f) < 1.35).sort((a, b) => dist(a, f) - dist(b, f))[0];
      if (g) {
        const fromBehind = !inCone(g.x, g.z, g.h, 9, 1.3, f.x, f.z);
        if ((fromBehind && g.st !== 'chase' && g.st !== 'alert') || g.hit >= 1) { g.ko = 45; g.st = 'ko'; g.hit = 0; g.sus = 0; say(pickOf(SAY.ko)); g.reported = false; }
        else { g.hit = 1; g.stun = 1.2; addHeat(8, f); say('HE SAW THAT COMING'); }
        sfx('hs-punch', 'thud', 1); ctx.vibrate(f.seat, 120); return;
      }
      if (p) { p.stun = 3; sfx('hs-punch', 'thud', 1); say('POW'); return; }
      ctx.tone({ type: 'sine', f0: 300, f1: 160, dur: 0.12, vol: 0.05 });
    }
    function honk() { ctx.tone({ type: 'square', f0: 330, f1: 320, dur: 0.35, vol: 0.12 }); ctx.tone({ type: 'square', f0: 415, f1: 405, dur: 0.35, vol: 0.1 }); const p = { x: Math.max(B.x0 + 1.3, Math.min(B.x1 - 1.3, van.x)), z: Math.max(B.z0 + 1.3, Math.min(B.z1 - 1.3, van.z)) }; pushOut(p, 0.4); for (const g of guards) if (g.ko <= 0 && (g.st === 'patrol' || g.st === 'look') && Math.hypot(g.x - van.x, g.z - van.z) < 12) { g.st = 'look'; g.at = p; g.t = 3.5; setIcon(g.icon, 'q'); } say('HONK HONK'); }

    // ----- one crew member's turn: stick, role button, GRAB -----
    function act(f, c, dt) {
      if (f.cuffed || f.aboard) { f.vx = f.vz = 0; f.work = null; return; }
      f.cool = Math.max(0, f.cool - dt); f.punchT = Math.max(0, f.punchT - dt);
      if (f.van) { // the wheelman drives
        const p = roadAt(van.s), along = c.x * p.dx + (-c.y) * p.dz, want = Math.abs(along) > 0.15 ? along * VAN_V : 0;
        van.v += (want - van.v) * Math.min(1, dt * 4);
        if (c.p0) { if ((raid || alarm || vault.open) && F.some(o => o.aboard)) leave('GO GO GO'); else if (f.cool <= 0) { honk(); f.cool = 5; } }
        return;
      }
      let work = null, rate = 0; f.pushing = false;
      if (c.p1) grabPress(f);
      // the role button
      if (f.role === 'driller') {
        if (vault.jam && c.p0 && dist(f, DRILL) < 1.6) { vault.jam = false; vault.jamT = 2.6 + rnd() * 2.6; sfx('hs-card', 'click', 0.5); }
        if (c.d0) {
          if (vault.swiped && !vault.open && dist(f, DRILL) < 1.5) { work = 'drilling'; rate = vault.jam ? 0 : 1 / 13; }
          else { const d = D.find(d => !d.open && d.kind === 'keypad' && dist(f, d.at) < 1.5); if (d) { work = 'drilling the door'; d.prog = Math.min(1, d.prog + dt / 6); f.prog = d.prog; if (d.prog >= 1) openDoor(d, f); noise(f, dt); } }
          const dp = !work && deposit.find(p => p.left > 0 && dist(f, p) < 1.25 && vault.open); if (dp) { work = 'cracking a box'; dp.prog += dt / 0.8; f.prog = dp.prog; if (dp.prog >= 1) openBox(f, dp); }
        }
      } else if (f.role === 'hacker') {
        const d = D.find(d => !d.open && d.kind === 'keypad' && dist(f, d.at) < 1.5);
        if (c.d0 && d) { work = 'hacking'; d.prog = Math.min(1, d.prog + dt / 2.4); f.prog = d.prog; if (d.prog >= 1) openDoor(d, f); }
        else if (c.p0 && !d) { if (f.cool <= 0) { let k = 0; for (const cm of cams) if (dist(cm, f) < 11) { cm.loop = 10; k++; } f.cool = 14; sfx('hs-loop', 'buzz', 0.7); say(k ? `CAMERAS LOOPED (${k})` : 'NO CAMERAS IN RANGE'); } else ctx.vibrate(f.seat, 30); }
      } else if (f.role === 'muscle') {
        if (c.p0 && f.punchT <= 0) punch(f);
      } else if (f.role === 'inside') {
        if (c.d0 && manager.card && door('office').open && dist(f, manager) < 1.6) { work = 'lifting the keycard'; manager.prog = (manager.prog || 0) + dt / 1.1; f.prog = manager.prog; if (manager.prog >= 1) liftCard(f); }
        else if (c.p0) { const g = guards.filter(g => g.ko <= 0 && dist(g, f) < 2.0).sort((a, b) => dist(a, f) - dist(b, f))[0]; if (g && f.cool <= 0 && g.st !== 'alert') { g.st = 'break'; g.t = 9; g.sus = 0; g.f = null; f.cool = 10; setIcon(g.icon, 'brk'); say('"TAKE FIVE, BUDDY"'); } else if (g && g.st === 'alert') say('THEY KNOW. NO MORE SCHMOOZING.'); else ctx.vibrate(f.seat, 30); }
      } else if (f.role === 'decoy') {
        if (c.p0) { if (f.cool <= 0) { const m = Math.hypot(c.rx ?? c.x, c.ry ?? c.y); throwCracker(f, m > 0.3 ? (c.rx ?? c.x) : Math.sin(f.h), m > 0.3 ? -(c.ry ?? c.y) : Math.cos(f.h)); f.cool = 5; } else ctx.vibrate(f.seat, 30); }
      } else if (f.role === 'bagman') {
        if (c.p0 && f.bags.length) { const b = f.bags.pop(), m = Math.hypot(c.x, c.y), dx = m > 0.3 ? c.x : Math.sin(f.h), dz = m > 0.3 ? -c.y : Math.cos(f.h), d = Math.hypot(dx, dz) || 1; b.st = 'flying'; b.by = null; b.from = f; b.x = f.x; b.z = f.z; b.y = 1.2; b.vx = dx / d * 7.5; b.vz = dz / d * 7.5; b.vy = 3.2; sfx('hs-bag', 'click', 0.7); }
      }
      // GRAB held: the jobs anybody can do (slower than the expert)
      if (!work && c.d1 && !c.p1) {
        const fr = F.find(o => o !== f && o.cuffed && !o.aboard && dist(o, f) < 1.4);
        const dk = D.find(d => !d.open && d.kind === 'keypad' && dist(f, d.at) < 1.5);
        const dp = deposit.find(p => p.left > 0 && dist(f, p) < 1.25 && vault.open);
        if (!f.bags.length && !cart.gone && dist(f, cart) < 1.5) { f.pushing = true; work = 'pushing the cart'; }
        else if (fr) { work = 'cutting zip ties'; fr.free += dt / 1.5; f.prog = fr.free; if (fr.free >= 1) { fr.cuffed = false; fr.free = 0; fr.ch.st.move = 'stand'; say(`${fr.seat.name} IS FREE`); playScreen(fr, true); } }
        else if (manager.card && door('office').open && dist(f, manager) < 1.6) { work = f.role === 'inside' ? 'lifting the keycard' : 'lifting the keycard (careful)'; manager.prog = (manager.prog || 0) + dt / (f.role === 'inside' ? 1.1 : 3.5); f.prog = manager.prog; if (f.role !== 'inside' && rnd() < dt * 0.12) wakeManager(f); if (manager.prog >= 1) liftCard(f); }
        else if (dk) { work = 'picking the lock'; dk.prog = Math.min(1, dk.prog + dt / 7); f.prog = dk.prog; if (dk.prog >= 1) openDoor(dk, f); }
        else if (vault.swiped && !vault.open && dist(f, DRILL) < 1.5) { work = 'drilling (badly)'; rate = vault.jam ? 0 : 1 / 34; if (vault.jam && c.p1) { vault.jam = false; vault.jamT = 3; } }
        else if (dp) { work = 'cracking a box'; dp.prog += dt / 2.2; f.prog = dp.prog; if (dp.prog >= 1) openBox(f, dp); }
      }
      if (vault.jam && f.role !== 'driller' && c.p1 && dist(f, DRILL) < 1.5) { vault.jam = false; vault.jamT = 3; }
      if (rate || (work && work.startsWith('drilling') && vault.swiped && !vault.open && dist(f, DRILL) < 1.5)) {
        vault.drill = Math.min(1, vault.drill + rate * dt); f.prog = vault.drill; vault.by = f; noise(f, dt);
        if (!vault.jam) { vault.jamT -= dt * (f.role === 'driller' ? 1 : 0.5); if (vault.jamT <= 0) { vault.jam = true; ctx.vibrate(f.seat, 300); say('THE DRILL JAMMED: TAP ' + (f.role === 'driller' ? 'DRILL' : 'GRAB')); sfx('hs-bad', 'buzz', 0.6); } }
        if (vault.drill >= 1) openDoor(door('vault'), f);
      }
      f.work = work; if (!work) f.prog = 0;
      // the stick (nobody walks while working; pushing moves with the cart)
      const sp = f.work && !f.pushing ? 0 : SPEED * (f.role === 'decoy' ? 1.1 : 1) * (f.bags.length ? (f.role === 'bagman' ? 0.92 : 0.84) : 1);
      if (f.pushing) { f.vx = f.vz = 0; f.push = { x: c.x, z: -c.y }; }
      else { f.vx += (c.x * sp - f.vx) * Math.min(1, dt * 12); f.vz += (-c.y * sp - f.vz) * Math.min(1, dt * 12); }
      // the keycard swipes by itself at the panel
      if (f.card && !vault.swiped && dist(f, PANEL) < 1.4) { vault.swiped = true; f.card = false; cardOn = null; manager.card = false; door('vault').pad.material = keep(new THREE.MeshBasicMaterial({ color: 0xffd23a })); sfx('hs-card', 'ding', 1); say('CARD SWIPED · NOW DRILL', true); }
      // carried bags go in the van by themselves when it is close and stopped
      if (f.bags.length && Math.abs(van.v) < 0.8 && dist(f, van) < 2.3) load(f);
      if (raid && dist(f, van) < 1.9 && Math.abs(van.v) < 0.8 && !f.bags.length) board(f);
    }
    function noise(f, dt) {
      noiseT -= dt; if (noiseT > 0) return; noiseT = 1.5;
      for (const g of guards) if (g.ko <= 0 && (g.st === 'patrol' || g.st === 'look') && dist(g, f) < 9) { g.st = 'look'; g.at = { x: f.x + (g.x - f.x) * 0.25, z: f.z + (g.z - f.z) * 0.25 }; pushOut(g.at, 0.4); g.t = 3; setIcon(g.icon, 'q'); }
    }
    function liftCard(f) { manager.card = false; manager.prog = 0; f.card = true; cardOn = f; sfx('hs-card', 'ding', 0.9); say(`${f.seat.name} HAS THE KEYCARD`, true); ctx.vibrate(f.seat, 150); }
    function wakeManager(f) { manager.awake = 3; manager.prog = 0; addHeat(30, f); say('THE MANAGER WOKE UP. HE IS GOING BACK TO SLEEP. FOR NOW.'); }
    function openBox(f, dp) {
      dp.left--; dp.prog = 0; const [name, v] = boxPool.length ? boxPool.pop() : ['AN EMPTY BOX', 0]; const b = addBag(dp.x, dp.z + 0.6, v, name); if (!b) return;
      if (f.bags.length < cap(f)) { b.st = 'carried'; b.by = f; f.bags.push(b); } say(`${f.seat.name} FOUND ${name}${v ? ' (' + money(v) + ')' : ''}`); sfx('hs-card', 'ding', 0.6);
    }

    // ----- bots: everyone does their own job first, then helps with the next step of the plan, then hauls loot -----
    function need() { // the next step of the plan
      if (!vault.swiped) { if (manager.card && !door('office').open) return 'office'; if (manager.card || cardFloor) return 'card'; if (!door('sec').open) return 'sec'; return 'swipe'; }
      if (!vault.open) return 'drill';
      return 'loot';
    }
    function botCtl(f, dt) {
      const B = f.bot, out = { x: 0, y: 0, d0: false, p0: false, d1: false, p1: false };
      const go = t => { const s = wayTo(f, t); if (s) { out.x = s.x; out.y = -s.z; } return !s || dist(f, t) < 0.35; };
      const tap = k => { if (B.tap === k) { B.tap = null; return; } B.tap = k; out[k] = true; out[k === 'p0' ? 'd0' : 'd1'] = true; };
      if (f.van) { // drive to the best spot: the dock until the cops come, then wherever they are not; GO when everyone is in
        const spot = bestSpot(), s = roadS(spot.x, spot.z); van.v = Math.max(-VAN_V, Math.min(VAN_V, (s - van.s) * 2.2));
        const free = crew().filter(o => !o.cuffed); if ((raid || alarm || vault.open) && free.length && free.every(o => o.aboard)) out.p0 = true;
        if (raid && escT < 2 && F.some(o => o.aboard)) out.p0 = true;
        return out;
      }
      if (f.cuffed || f.aboard) return out;
      const N = need(), here = (t, r = 1.2) => dist(f, t) < r;
      // the escape: everyone (with what they carry) to the van
      if (raid) { const v = { x: van.x, z: van.z }; go(v); if (here(v, 2.1)) { if (f.bags.length) { /* loads itself */ } else tap('p1'); } punchNear(f, out); return out; }
      // keep out of flashlights: a guard on his rounds facing this way, close: step away from him
      const eye = guards.find(g => g.ko <= 0 && (g.st === 'patrol' || g.st === 'look') && !(f.role === 'inside' && !f.bags.length) && inCone(g.x, g.z, g.h, g.len + 1.6, g.half + 0.25, f.x, f.z) && clear(g.x, g.z, f.x, f.z, shut()));
      if (eye && !(f.role === 'muscle' && !vault.open)) { const dx = f.x - eye.x, dz = f.z - eye.z, d = Math.hypot(dx, dz) || 1, side = Math.sin(eye.h) * dz - Math.cos(eye.h) * dx > 0 ? 1 : -1; out.x = dx / d * 0.5 + side * Math.cos(eye.h); out.y = -(dz / d * 0.5 - side * Math.sin(eye.h)); return out; }
      const freeMate = F.find(o => o !== f && o.cuffed && !o.aboard && dist(o, f) < 7 && !guards.some(g => g.ko <= 0 && g.stun <= 0 && dist(g, o) < 4) && !cops.some(p => dist(p, o) < 4));
      if (freeMate) { if (!here(freeMate, 1.2)) go(freeMate); else out.d1 = true; return out; }
      const mine = (role) => f.role === role || (!has(role) && f.i === F.filter(o => !o.van && !o.cuffed)[0]?.i) || (F.find(o => o.role === role)?.seat.bot === false && B.t > 25 && f.role !== 'muscle');
      // jobs by role
      if (f.role === 'muscle' && !vault.open) { const g = guards.filter(g => g.ko <= 0 && g.st !== 'break').sort((a, b) => dist(a, f) - dist(b, f))[0]; if (g) { const back = { x: g.x - Math.sin(g.h) * 0.9, z: g.z - Math.cos(g.h) * 0.9 }; pushOut(back, RAD); go(dist(f, g) < 1.6 ? g : back); if (dist(f, g) < 1.2) tap('p0'); return out; } }
      if (f.role === 'decoy') { const g = guards.find(g => g.ko <= 0 && g.sus > 0.25 && g.st !== 'alert'); if (g && f.cool <= 0) { const dx = g.x - f.x, dz = g.z - f.z; out.x = dx; out.y = -dz; tap('p0'); return out; } }
      if (f.role === 'hacker' && f.cool <= 0 && cams.some(k => k.see && dist(k, f) < 11)) { tap('p0'); return out; }
      if (N === 'office' && (mine('hacker') || f.role === 'driller' && !has('hacker'))) { const d = door('office'); go(d.at); if (here(d.at, 0.9)) out[f.role === 'hacker' || f.role === 'driller' ? 'd0' : 'd1'] = true; return out; }
      if (N === 'card' && (mine('inside') || (f.role === 'driller' && !has('inside')))) {
        if (cardFloor) { go(cardFloor); if (here(cardFloor, 1)) tap('p1'); return out; }
        const at = { x: MANAGER.x - 0.9, z: MANAGER.z + 0.55 }; go(at); if (here(manager, 1.5)) out[f.role === 'inside' ? 'd0' : 'd1'] = true; return out;
      }
      if (f.card) { if (door('sec').open) { go(PANEL); return out; } const d = door('sec'); go({ x: d.at.x - 1, z: d.at.z + 1.5 }); return out; }
      if ((N === 'sec' || (N === 'card' && f.role === 'hacker')) && (mine('hacker') || f.role === 'driller' && !has('hacker'))) { const d = door('sec'); if (!d.open) { go(d.at); if (here(d.at, 0.9)) out[f.role === 'hacker' || f.role === 'driller' ? 'd0' : 'd1'] = true; return out; } }
      if ((N === 'drill' || N === 'swipe') && (mine('driller'))) {
        if (!door('sec').open) { go({ x: -9, z: -1.5 }); return out; }
        go(DRILL); if (here(DRILL, 0.8) && vault.swiped) { if (vault.jam) { tap('p0'); if (f.role !== 'driller') { out.d1 = true; out.p1 = B.tap !== 'p1'; } } else out[f.role === 'driller' ? 'd0' : 'd1'] = true; } return out;
      }
      // loot: carry bags to the van; push the cart with anyone else; crack boxes now and then
      if (N === 'loot' || (bags.some(b => b.st === 'floor' && !inside2vault(b)) && f.role !== 'driller')) {
        if (f.bags.length && (f.bags.length >= cap(f) || !bags.some(b => b.st === 'floor' && dist(b, f) < 4))) {
          if (f.role === 'bagman' && dist(f, van) < 6 && dist(f, van) > 2.2 && clear(f.x, f.z, van.x, van.z, shut())) { out.x = van.x - f.x; out.y = -(van.z - f.z); tap('p0'); return out; }
          go({ x: van.x, z: van.z }); return out;
        }
        const b = bags.filter(b => b.st === 'floor' && (vault.open || !inside2vault(b))).sort((a, c) => dist(a, f) - dist(c, f))[0];
        if (b && !f.bags.length || (b && f.bags.length < cap(f))) { go(b); if (here(b, 1.3)) tap('p1'); return out; }
        if (f.role === 'driller' || !cart.gone) {
          const dp = deposit.find(p => p.left > 0); if (f.role === 'driller' && dp && vault.open) { go(dp); if (here(dp, 1)) out.d0 = true; return out; }
          if (!cart.gone && vault.open) { const v = { x: van.x, z: van.z }, s = wayTo(cart, v); if (s) { const behind = { x: cart.x - s.x * 0.9, z: cart.z - s.z * 0.9 }; pushOut(behind, RAD); if (dist(f, cart) < 1.35) { out.d1 = true; out.x = s.x; out.y = -s.z; } else go(behind); return out; } }
        }
        if (vault.open && crew().every(o => o.cuffed || o.aboard || o === f || !o.seat.bot || (!o.bags.length && !bags.some(b => b.st === 'floor')))) { go({ x: van.x, z: van.z }); if (dist(f, van) < 2.1) tap('p1'); return out; }
      }
      // nothing to do: lurk by the next job, out of the way
      const wait = f.role === 'hacker' && door('sec').open && !vault.open ? { x: -5.6, z: -2.2 } : !vault.open ? { x: 17.7, z: 0.8 + f.i * 0.8 } : { x: van.x + 1.5, z: van.z };
      go(wait); return out;
    }
    const inside2vault = b => b.z < -4.5 && b.x > -4.5 && b.x < 4.5;
    function punchNear(f, out) { if (f.role !== 'muscle') return; const p = [...cops, ...guards.filter(g => g.ko <= 0)].find(p => dist(p, f) < 1.2 && !(p.stun > 0)); if (p) { out.p0 = true; out.d0 = true; } }
    function bestSpot() {
      if (!raid && !alarm) return SPOTS[2];
      let best = SPOTS[2], bd = -1; for (const s of SPOTS) { const d = copDoors.length ? Math.min(...copDoors.map(c => Math.hypot(c.x - s.x, c.z - s.z))) : 99; const near = crew().filter(o => !o.cuffed && !o.aboard).reduce((a, o) => a + Math.hypot(o.x - s.x, o.z - s.z), 0); const score = Math.min(d, 20) * 3 - near * 0.05; if (copDoors.some(c => c.id === s.id)) continue; if (score > bd) { bd = score; best = s; } }
      return best;
    }

    // ----- the cops -----
    function startRaid() {
      if (raid) return; raid = true; escT = ESC; copsT = 0; if (alarm !== 'loud') { alarm = 'loud'; heat = 100; for (const g of guards) if (g.ko <= 0) { g.st = 'alert'; g.f = null; } }
      const others = shuffle(SPOTS.filter(s => s.id !== 'front'), rnd), list = [SPOTS[1], ...(n >= 4 ? [others[0]] : [])];
      for (const s of list) {
        copDoors.push(s); const root = new THREE.Group(), bx = new THREE.Mesh(patBox.geometry, patBox.material); bx.position.y = 0.7; root.add(bx); addSiren(root);
        const p = roadAt(roadS(s.x, s.z)); root.position.set(s.x, 0, s.z); root.rotation.y = Math.atan2(p.dx, p.dz) + PI / 2 * 0; scene.add(root);
        const car = { root, box: bx, model: null, s: roadS(s.x, s.z) }; if (copCarGeo) { car.model = new THREE.Mesh(copCarGeo.g, copCarGeo.mat); root.add(car.model); bx.visible = false; } copCars.push(car);
      }
      copQ = Math.min(NCOP, 2 + Math.ceil(crew().length / 2)); copSpawnT = 0.5;
      ctx.banner('COPS!', `at ${list.map(s => s.name.toLowerCase()).join(' and ')} · get in the van`, 2.4); say('EVERYBODY IN THE VAN', true);
      for (const f of F) { ctx.vibrate(f.seat, 400); playScreen(f, true); }
      patrol.on = false; patrol.root.visible = false; patCone.visible = false;
    }
    function spawnCop() {
      const s = copDoors[cops.length % copDoors.length], d = s.door, p = { x: (s.x + d.x) / 2 + (rnd() - 0.5), z: (s.z + d.z) / 2 + (rnd() - 0.5) };
      cops.push({ i: cops.length, cop: true, x: p.x, z: p.z, h: angTo(p, d), vx: 0, vz: 0, stun: 0, t: 0, st: 'chase', icon: icon(), bob: rnd() * 6 });
    }
    function copFlow() { // one map for every cop: steps to the closest free crook
      const d = new Int16Array(GX * GZ).fill(-1), q = [];
      for (const f of crew()) if (!f.cuffed && !f.aboard) { const k = cellOf(f.x, f.z); if (d[k] < 0) { d[k] = 0; q.push(k); } }
      if (!q.length) return null; bfs(d, q); return d;
    }

    // ----- the end -----
    function leave(text) {
      if (van.gone) return; van.gone = 1; why = text; phase = 'getaway'; pt = TEST ? 1.5 : 5;
      for (const f of crew()) if (!f.aboard) { if (!f.cuffed) { f.cuffed = true; f.ch.st.move = 'sit'; } f.left = true; }
      const caught = crew().filter(f => f.cuffed), good = take >= GOAL;
      ctx.banner(good ? 'CLEAN GETAWAY' : take > 0 ? 'GETAWAY' : 'NOTHING', `${money(take)}${caught.length ? ' · ' + caught.length + ' left behind' : ''}`, 2.6);
      sfx(good ? 'hs-win' : 'hs-bad', 'ding', 0.9); for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.cuffed ? 'CUFFED' : 'GETAWAY', body: f.cuffed ? 'The van left. You did not.' : `${money(take)} in the van.` });
    }
    function paper() {
      phase = 'over'; pt = TEST ? 1.5 : 7; const good = take >= GOAL, caught = crew().filter(f => f.cuffed), free = F.filter(f => !f.cuffed);
      const head = good ? `CROOKS GET AWAY WITH ${money(take)}` : take > 0 ? `BOTCHED BANK JOB NETS ${money(take)}` : caught.length === crew().length ? 'WHOLE GANG CUFFED IN BANK LOBBY' : 'WORST HEIST EVER: VAN LEAVES EMPTY';
      el.paper.innerHTML = `<div class="hs-np"><header>THE DAILY NOWHERE <small>LATE EDITION · 25¢</small></header><h1>${esc(head)}</h1>
        <p class="hs-sub">${esc(why)}. Police say the gang ${good ? 'hit their number' : `wanted ${money(GOAL)}`}${vault.open ? '' : ' and never got the vault open'}.</p>
        <div class="hs-shots">${F.map(f => `<div class="hs-shot ${f.cuffed ? 'in' : 'out'}" style="--pc:${ctx.color(f.seat)}"><i>${f.cuffed ? 'ARRESTED' : 'AT LARGE'}</i><b>${esc(f.seat.name)}</b><small>${esc(f.r.short)}${f.take ? ' · ' + money(f.take) : ''}</small></div>`).join('')}</div></div>`;
      el.paper.classList.remove('hide'); hud.classList.add('hs-end');
      G.headline = good ? `The crew got away with ${money(take)}` : take > 0 ? `Only ${money(take)} of ${money(GOAL)}` : 'The van left empty';
      void free;
    }
    function finish() {
      G.results = payout(F.map(f => ({ id: f.seat.uid, role: f.role, cuffed: f.cuffed, aboard: f.aboard || f.van, heat: f.heat, take: f.take })), { take });
      G.done = true;
    }

    // ----- the plan on the blueprint, then the job -----
    canvasFilter(true);
    function canvasFilter(on) { ctx.canvas.style.filter = on ? 'grayscale(1) sepia(1) hue-rotate(160deg) saturate(2.6) brightness(.75) contrast(1.2)' : ''; }
    for (const f of F) { ctx.screen(f.seat, { kind: 'text', title: `YOU ARE ${f.r.name}`, body: `${f.r.job}\n\n${f.r.tip}`, sub: 'Read it out. The job starts in a moment.' }); ctx.status(f.seat, { msg: f.r.name }); }
    function startHeist() {
      phase = 'heist'; canvasFilter(false); el.brief.classList.add('gone'); ctx.banner('GO', 'keycard first', TEST ? 0.6 : 1.6);
      for (const f of F) playScreen(f, true);
    }

    // ----- one frame -----
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    const want = { p: new THREE.Vector3(), t: new THREE.Vector3() };
    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      // the camera: the blueprint from straight above, the job from a tilt, the getaway follows the van
      if (phase === 'plan') { want.p.copy(CAM.plan.p); want.t.copy(CAM.plan.t); want.p.x = Math.sin(T * 0.2) * 1.5; }
      else if (phase === 'getaway' || phase === 'over') { want.p.set(van.x * 0.6, 22, van.z * 0.6 + 14); want.t.set(van.x * 0.7, 0, van.z * 0.7); }
      else { want.p.copy(CAM.play.p); want.t.copy(CAM.play.t); }
      camP.lerp(want.p, Math.min(1, dt * 1.8)); camT.lerp(want.t, Math.min(1, dt * 1.8)); camera.position.copy(camP); camera.lookAt(camT);
      if (phase === 'plan' && pt <= 0) startHeist();
      const live = phase === 'heist';
      if (live) {
        if (!alarm) { shift -= dt; if (shift <= 0) loudAlarm('THE MORNING SHIFT IS HERE'); }
        if (alarm && !raid) { copsT -= dt; if (copsT <= 0) startRaid(); }
        if (raid) { escT -= dt; copSpawnT -= dt; if (copQ > 0 && copSpawnT <= 0) { spawnCop(); copQ--; copSpawnT = 2.2; } if (escT <= 0) leave('THE VAN COULD NOT WAIT ANY LONGER'); }
      }
      // ----- the crew -----
      for (const f of F) {
        const k = ctx.ctl(f.seat);
        let c = live ? (f.seat.bot ? botCtl(f, dt) : { x: k.x, y: k.y, rx: k.rx, ry: k.ry, d0: k.down(0), p0: k.pressed(0), d1: k.down(1), p1: k.pressed(1) }) : { x: 0, y: 0, d0: false, p0: false, d1: false, p1: false };
        if (f.seat.bot) f.bot.t += dt;
        if (live) act(f, c, dt); else { f.vx *= 0.8; f.vz *= 0.8; }
        if (!f.van && !f.aboard) { f.x += f.vx * dt; f.z += f.vz * dt; pushOut(f, RAD); if (Math.hypot(f.vx, f.vz) > 0.3) f.h = Math.atan2(f.vx, f.vz); }
        if (live && (T * 4 | 0) !== ((T - dt) * 4 | 0)) playScreen(f);
        if ((T * 5 | 0) !== ((T - dt) * 5 | 0)) ctx.status(f.seat, { msg: statusOf(f) });
      }
      // crew lean off each other
      const walk = F.filter(f => !f.van && !f.aboard);
      for (let i = 0; i < walk.length; i++) for (let j = i + 1; j < walk.length; j++) { const a = walk[i], b = walk[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 1.6 && d > 1e-4) { const p = (RAD * 1.6 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // ----- the gold cart: as fast as the number of people pushing it -----
      if (!cart.gone) {
        const ps = F.filter(f => f.pushing); let ax = 0, az = 0; for (const f of ps) { ax += f.push.x; az += f.push.z; }
        const m = Math.hypot(ax, az), sp = [0, 1.3, 2.2, 2.7, 3.0][Math.min(4, ps.length)];
        const tx = m > 0.15 ? ax / m * sp * Math.min(1, m / Math.max(1, ps.length) * 1.4) : 0, tz = m > 0.15 ? az / m * sp * Math.min(1, m / Math.max(1, ps.length) * 1.4) : 0;
        cart.vx += (tx - cart.vx) * Math.min(1, dt * 5); cart.vz += (tz - cart.vz) * Math.min(1, dt * 5);
        const ox = cart.x, oz = cart.z; cart.x += cart.vx * dt; cart.z += cart.vz * dt; pushOut(cart, 0.45);
        const mx = cart.x - ox, mz = cart.z - oz; for (const f of ps) { f.x += mx; f.z += mz; }
        if (Math.hypot(cart.vx, cart.vz) > 0.2) cart.h = turn(cart.h || 0, Math.atan2(cart.vx, cart.vz), dt * 4);
        cart.n = ps.length;
        if (live && Math.abs(van.v) < 0.8 && dist(cart, van) < 2.6) { cart.gone = true; take += cart.v; const share = cart.v / Math.max(1, ps.length); for (const f of ps) { f.take += share; f.pushing = false; } say(`THE GOLD CART IS IN +${money(cart.v)}`, true); sfx('hs-win', 'ding', 0.8); }
      }
      // ----- the van: the wheelman (or the autopilot) drives it along the road -----
      if (!van.gone) {
        if (!wheel || wheel.seat.bot && !live) { if (live && !wheel) { const s = roadS(bestSpot().x, bestSpot().z); van.v = Math.max(-VAN_V, Math.min(VAN_V, (s - van.s) * 2.2)); const free = crew().filter(o => !o.cuffed); if (canBoard() && free.length && free.every(o => o.aboard)) leave('EVERYBODY GOT IN'); else if (raid && !free.length) leave('THE VAN BAILED'); } else van.v *= 0.9; }
        else if (wheel.seat.bot && live) { botCtl(wheel, dt); const free = crew().filter(o => !o.cuffed); if (canBoard() && free.length && free.every(o => o.aboard)) leave('EVERYBODY GOT IN'); else if (raid && (!free.length || escT < 2)) leave('THE WHEELMAN FLOORED IT'); }
        // never into a parked cop car
        let ns = van.s + van.v * dt; for (const c of copCars) { if (Math.abs(ns - c.s) < 3.4) { ns = van.s; van.v = 0; if (Math.abs(van.s - c.s) < 3.4) ns = van.s + Math.sign(van.s - c.s || 1) * dt * 4; } }
        van.s = Math.max(0, Math.min(ROAD_LEN, ns));
        if (live && raid && !wheel) { const free = crew().filter(o => !o.cuffed); if (free.length && free.every(o => o.aboard)) leave('EVERYBODY GOT IN'); }
        if (live && wheel && !wheel.seat.bot && raid && !crew().some(o => !o.cuffed && !o.aboard) && F.some(o => o.aboard)) { leaveT += dt; if (leaveT > 1.2) leave('EVERYBODY GOT IN'); }
        if (live && !raid && vault.open && crew().length && crew().every(o => o.aboard || o.cuffed) && F.some(o => o.aboard)) leave('IN AND OUT BEFORE THE COPS');
      } else { van.out += dt; van.v = Math.min(15, (van.v || 0) * 0 + 6 + van.out * 6); van.s += (van.s > ROAD_LEN / 2 ? 1 : -1) * van.v * dt; }
      { const p = roadAt(van.s), over = van.s <= 0 ? -van.s : van.s >= ROAD_LEN ? van.s - ROAD_LEN : 0; van.x = p.x + p.dx * over * (van.s <= 0 ? -1 : 1); van.z = p.z + p.dz * over * (van.s <= 0 ? -1 : 1); if (Math.abs(van.v) > 0.2) van.h = turn(van.h, Math.atan2(p.dx, p.dz) + (van.v < 0 && !van.gone ? PI : 0), dt * 8); van.root.position.set(van.x, 0, van.z); van.root.rotation.y = van.h; if (van.gone && van.out > 0.1 && van.s <= 0) { van.x = p.x; van.z = p.z - van.out * 6; van.root.position.set(van.x, 0, van.z); } }
      // ----- the patrol car: drives the front street now and then; seeing the van parked out front, or a crook outside, is heat -----
      if (live && !raid) {
        patrol.t -= dt; patrol.warn = !patrol.on && patrol.t < 4;
        if (!patrol.on && patrol.t <= 0) { patrol.on = true; patrol.dir = rnd() < 0.5 ? 1 : -1; patrol.x = -23 * patrol.dir; patrol.saw = false; patrol.root.visible = true; patCone.visible = true; }
        if (patrol.on) {
          patrol.x += patrol.dir * 7 * dt; patrol.root.position.set(patrol.x, 0, 10.75); patrol.root.rotation.y = patrol.dir > 0 ? PI / 2 : -PI / 2;
          aimFan(patCone, patrol.x + patrol.dir * 1.6, 10.75, patrol.dir > 0 ? PI / 2 : -PI / 2, 7);
          if (!patrol.saw && roadAt(van.s).seg === 1 && Math.abs(van.x - patrol.x) < 4) { patrol.saw = true; addHeat(25, wheel); say('THE PATROL CLOCKED THE VAN'); }
          for (const f of crew()) if (visible(f) && f.z > 7.2 && inCone(patrol.x, 10.75, patrol.dir > 0 ? PI / 2 : -PI / 2, 7, 0.45, f.x, f.z)) addHeat(30 * dt, f);
          if (Math.abs(patrol.x) > 24) { patrol.on = false; patrol.root.visible = false; patCone.visible = false; patrol.t = 20 + rnd() * 14; }
        }
      }
      el.patrol.classList.toggle('hide', !(live && !raid && (patrol.warn || patrol.on)));
      // ----- guards -----
      let seen = false; const sh = shut();
      for (const g of guards) {
        g.stun = Math.max(0, g.stun - dt);
        if (g.ko > 0) { if (alarm !== 'loud' || g.ko > 1) g.ko -= dt; if (g.ko <= 0) { g.st = alarm === 'loud' ? 'alert' : 'look'; g.at = { x: g.x, z: g.z }; g.t = 2; addHeat(12, null); say('A GUARD WOKE UP. HE IS NOT HAPPY.'); } }
        let goal = null, sp = 0;
        if (g.ko > 0 || g.stun > 0 || !live) { g.vx = g.vz = 0; }
        else if (g.st === 'patrol') { const w = g.route[g.wi]; if (g.pause > 0) { g.pause -= dt; g.h += Math.sin(T * 1.3 + g.bob) * dt * 1.2; } else if (dist(g, w) < 0.3) { g.pause = 1.3; g.wi = (g.wi + 1) % g.route.length; } else { goal = w; sp = 1.6; } }
        else if (g.st === 'look') { if (dist(g, g.at) < 0.5) { g.t -= dt; g.h += Math.sin(T * 2 + g.bob) * dt * 2; if (g.t <= 0) { g.st = 'patrol'; g.sus = 0; } } else { goal = g.at; sp = 2.5; } }
        else if (g.st === 'break') { g.t -= dt; if (dist(g, BREAK) > 0.4) { goal = BREAK; sp = 1.9; } else g.h = 0; if (g.t <= 0) g.st = 'patrol'; }
        else if (g.st === 'chase') { const f = g.f; g.t -= dt; if (!f || f.cuffed || f.aboard || g.t <= 0) { g.st = 'look'; g.at = f ? { x: f.x, z: f.z } : { x: g.x, z: g.z }; pushOut(g.at, 0.4); g.t = 2; g.f = null; } else { goal = f; sp = 3.05; if (dist(g, f) < 0.62) cuff(f, g); } }
        else if (g.st === 'alert') { const f = crew().filter(f => !f.cuffed && !f.aboard).sort((a, b) => dist(a, g) - dist(b, g))[0]; if (f) { goal = f; sp = 2.5; if (dist(g, f) < 0.62) { cuff(f, null); g.stun = 2.5; } } }
        if (goal) { const s = wayTo(g, goal); const tx = s ? s.x * sp : 0, tz = s ? s.z * sp : 0; g.vx += (tx - g.vx) * Math.min(1, dt * 6); g.vz += (tz - g.vz) * Math.min(1, dt * 6); }
        else { g.vx *= 0.7; g.vz *= 0.7; }
        g.x += g.vx * dt; g.z += g.vz * dt; pushOut(g, RAD);
        if (Math.hypot(g.vx, g.vz) > 0.3) g.h = turn(g.h, Math.atan2(g.vx, g.vz), dt * 8);
        // eyes
        g.seen = null; const looking = live && g.ko <= 0 && g.stun <= 0 && g.st !== 'break';
        g.len = g.st === 'alert' || g.st === 'chase' ? 6 : 5;
        if (looking) for (const f of crew()) {
          if (!sees(g, f, sh)) continue; g.seen = f; seen = true;
          const d = dist(g, f); g.sus += dt * (0.75 + Math.max(0, 5 - d) * 0.25); addHeat(12 * dt, f);
          if (g.sus >= 1 && g.st !== 'chase' && g.st !== 'alert') { g.st = 'chase'; g.f = f; g.t = 6; addHeat(18, f); say(pickOf(SAY.spotted)); sfx('hs-bad', 'buzz', 0.6); ctx.vibrate(f.seat, 250); }
          break;
        }
        if (!g.seen) g.sus = Math.max(0, g.sus - dt * 0.35);
        // a knocked-out friend on the floor is worth a look
        if (looking && g.st === 'patrol') for (const o of guards) if (o !== g && o.ko > 0 && !o.reported && inCone(g.x, g.z, g.h, 5, 0.6, o.x, o.z) && clear(g.x, g.z, o.x, o.z, sh)) { o.reported = true; addHeat(20, null); g.st = 'look'; g.at = { x: o.x, z: o.z }; g.t = 3; say('A GUARD FOUND A GUARD ON THE FLOOR'); }
        setIcon(g.icon, g.ko > 0 ? 'zz' : g.stun > 0 ? 'daze' : g.st === 'break' ? 'brk' : g.st === 'chase' || g.st === 'alert' ? 'ex' : g.sus > 0.15 || g.st === 'look' ? 'q' : null);
      }
      // ----- cameras -----
      for (const k of cams) {
        k.see = false; if (k.loop > 0) k.loop -= dt; if (k.look > 0) k.look -= dt;
        k.h = k.look > 0 && k.lookAt ? turn(k.h, angTo(k, k.lookAt), dt * 4) : turn(k.h, k.base + Math.sin(T * 0.55 + k.ph) * k.sweep, dt * 3);
        if (live && k.loop <= 0) for (const f of crew()) if (sees(k, f, sh)) { k.see = true; seen = true; k.seeT = (k.seeT || 0) + dt; if (k.seeT > 0.5) addHeat(8 * dt, f); if (k.seeT > 0.5 && (!k.said || T - k.said > 6)) { k.said = T; say(pickOf(SAY.cam)); } break; }
        if (!k.see) k.seeT = 0;
      }
      // ----- cops: one map to the closest crook, recomputed a few times a second -----
      if (raid && live) {
        copFieldT -= dt; if (copFieldT <= 0) { copFieldT = 0.3; copField = copFlow(); }
        for (const p of cops) {
          p.stun = Math.max(0, p.stun - dt); p.t = Math.max(0, p.t - dt);
          let tx = 0, tz = 0;
          if (p.stun <= 0 && p.t <= 0 && copField) { const tgt = crew().filter(f => !f.cuffed && !f.aboard).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (tgt) { const s = dist(tgt, p) < 1.2 ? { x: (tgt.x - p.x) / (dist(tgt, p) || 1), z: (tgt.z - p.z) / (dist(tgt, p) || 1) } : stepOn(copField, p.x, p.z, tgt.x, tgt.z); if (s) { tx = s.x * 3.0; tz = s.z * 3.0; } if (dist(tgt, p) < 0.6) { cuff(tgt, null); p.t = 3; } } }
          p.vx += (tx - p.vx) * Math.min(1, dt * 6); p.vz += (tz - p.vz) * Math.min(1, dt * 6); p.x += p.vx * dt; p.z += p.vz * dt; pushOut(p, RAD); if (Math.hypot(p.vx, p.vz) > 0.3) p.h = turn(p.h, Math.atan2(p.vx, p.vz), dt * 8);
          setIcon(p.icon, p.stun > 0 ? 'daze' : null);
        }
        if (!crew().some(f => !f.cuffed && !f.aboard) && !van.gone) { leaveT += dt; if (leaveT > 2 && (!wheel || wheel.seat.bot || !F.some(o => o.aboard))) leave(F.some(o => o.aboard) ? 'THE VAN FLOORED IT' : 'EVERYBODY GOT CUFFED'); }
      }
      // ----- heat -----
      if (live) { if (seen) quiet = 0; else quiet += dt; if (quiet > 1.5 && alarm !== 'loud') heat = Math.max(0, heat - dt * 3); }
      // ----- firecrackers and flying bags -----
      for (let i = crackers.length - 1; i >= 0; i--) { const c = crackers[i]; if (c.y > 0) { c.x += c.vx * dt; c.z += c.vz * dt; c.vy -= 12 * dt; c.y = Math.max(0, c.y + c.vy * dt); const o = { x: c.x, z: c.z }; pushOut(o, 0.15); if (o.x !== c.x || o.z !== c.z) { c.x = o.x; c.z = o.z; c.vx *= -0.3; c.vz *= -0.3; } } else { c.fuse -= dt; } c.m.position.set(c.x, c.y + 0.1, c.z); c.m.rotation.z += dt * 12; if (c.fuse <= 0) { bang(c); scene.remove(c.m); crackers.splice(i, 1); } }
      for (const b of bags) if (b.st === 'flying') {
        b.x += b.vx * dt; b.z += b.vz * dt; b.vy -= 12 * dt; b.y += b.vy * dt; const o = { x: b.x, z: b.z }; pushOut(o, 0.3); if (o.x !== b.x || o.z !== b.z) { b.x = o.x; b.z = o.z; b.vx *= -0.2; b.vz *= -0.2; }
        if (Math.abs(van.v) < 0.8 && dist(b, van) < 2.4 && !van.gone) { b.st = 'loaded'; take += b.v; if (b.from) b.from.take += b.v; say(`NOTHING BUT VAN +${money(b.v)}`); sfx('hs-cash', 'ding', 0.8); }
        else if (b.y <= 0) { b.y = 0; b.st = 'floor'; b.vx = b.vz = 0; }
      }
      if (bangT > 0) { bangT -= dt; bangFx.material.opacity = Math.max(0, bangT * 2); bangFx.scale.setScalar(1 + (0.5 - bangT) * 8); }
      // ----- the vault door swings, the drill sparks, keypad doors slide -----
      for (const d of D) { if (d.kind === 'keypad') { const k = d.open ? 1 : 0; d.mesh.position.y += ((k ? -WH * 0.47 : WH * 0.48) - d.mesh.position.y) * Math.min(1, dt * 4); } }
      { const vd = door('vault'); vault.ang += ((vault.open ? -1.9 : 0) - vault.ang) * Math.min(1, dt * 1.5); vd.mesh.rotation.y = vault.ang; vd.wheel.rotation.z = vault.drill * 9; }
      const drilling = F.some(f => f.work && f.work.startsWith('drilling') && vault.swiped && !vault.open);
      spark.visible = drilling && !vault.jam && (T * 20 | 0) % 2 === 0; spark.scale.setScalar(0.6 + Math.random() * 0.8);
      if (drilling && !vault.jam && (T * 6 | 0) !== ((T - dt) * 6 | 0) && !TEST) ctx.noise({ dur: 0.12, vol: 0.05, f: 2600 });
      // ----- the getaway, the newspaper -----
      if (phase === 'getaway' && pt <= 0) paper();
      else if (phase === 'over' && pt <= 0 && !G.done) finish();
      // ----- the alarm lights -----
      const flash = alarm === 'loud' ? (Math.sin(T * 9) > 0 ? 1 : 0) : 0;
      hemi.color.setRGB(0.66 + flash * 0.34, 0.72 - flash * 0.3, 1 - flash * 0.45);
      el.siren.classList.toggle('hide', alarm !== 'loud' || phase === 'over'); el.siren.classList.toggle('b', flash === 0);
      for (const r of [patrol.root, ...copCars.map(c => c.root)]) { const [a, b] = r.userData.siren || []; if (a) { const on = (T * 6 | 0) % 2; a.visible = !!on; b.visible = !on; } }
      draw(dt);
      // ----- the HUD, a few times a second -----
      hudT -= dt; if (hudT <= 0) { hudT = 0.12; paintHud(); }
    };
    function draw(dt) {
      // the crew
      for (const f of F) {
        const r = f.ch.root; if (f.van || f.aboard) { r.visible = false; continue; } r.visible = true;
        r.position.set(f.x, 0, f.z); r.rotation.y = f.h; const sp = Math.hypot(f.vx, f.vz);
        if (f.cuffed) f.ch.st.move = 'sit'; else if (f.punchT > 0) { f.ch.st.move = 'swing'; f.ch.st.swingT = 1 - f.punchT / 0.4; }
        else if (f.pushing) { f.ch.st.move = 'carry'; f.ch.st.rate = 8; if (cart.n) r.rotation.y = Math.atan2(cart.x - f.x, cart.z - f.z); }
        else if (f.work) f.ch.st.move = f.work.startsWith('drilling') ? 'tug' : 'duck';
        else if (f.bags.length) { f.ch.st.move = sp > 0.3 ? 'carry' : 'stand'; f.ch.st.rate = 11; }
        else { f.ch.st.move = sp > 0.3 ? 'run' : 'stand'; f.ch.st.rate = 12; }
        f.ch.update(T, dt);
      }
      // guards, cops, the manager
      let k = 0;
      for (const g of guards) {
        const ko = g.ko > 0, sp = Math.hypot(g.vx, g.vz), bob = ko ? 0 : Math.abs(Math.sin(T * 9 + g.bob)) * 0.06 * Math.min(1, sp);
        if (ko) E.set(-PI / 2, g.h, 0, 'YXZ'); else E.set(0, g.h, Math.sin(T * 9 + g.bob) * 0.08 * Math.min(1, sp), 'YXZ');
        Q.setFromEuler(E); V.set(g.x, ko ? 0.22 : bob, g.z); M.compose(V, Q, S); guardIM.setMatrixAt(k++, M);
        g.icon.position.set(g.x, ko ? 0.9 : 2.05, g.z);
        g.cone.visible = !ko && g.stun <= 0 && g.st !== 'break' && phase === 'heist'; if (g.cone.visible) aimFan(g.cone, g.x, g.z, g.h, g.len);
        g.cone.material.color.setHex(g.seen ? 0xff5a3a : g.st === 'chase' || g.st === 'alert' ? 0xff8a3a : 0xfff0a0);
      }
      guardIM.count = k; guardIM.instanceMatrix.needsUpdate = true;
      k = 0; for (const p of cops) { const sp = Math.hypot(p.vx, p.vz); E.set(p.stun > 0 ? 0.3 : 0, p.h + (p.stun > 0 ? Math.sin(T * 14) * 0.5 : 0), Math.sin(T * 10 + p.bob) * 0.08 * Math.min(1, sp), 'YXZ'); Q.setFromEuler(E); V.set(p.x, Math.abs(Math.sin(T * 10 + p.bob)) * 0.07 * Math.min(1, sp), p.z); M.compose(V, Q, S); copIM.setMatrixAt(k++, M); p.icon.position.set(p.x, 2.05, p.z); }
      copIM.count = k; copIM.instanceMatrix.needsUpdate = true;
      { const nod = manager.awake > 0 ? 0 : 0.55 + Math.sin(T * 1.4) * 0.05; if (manager.awake > 0) manager.awake -= dt; E.set(nod, PI, 0, 'YXZ'); Q.setFromEuler(E); V.set(MANAGER.x, -0.1, MANAGER.z); M.compose(V, Q, S); bossIM.setMatrixAt(0, M); bossIM.instanceMatrix.needsUpdate = true; manager.icon.position.set(MANAGER.x, 1.75, MANAGER.z); setIcon(manager.icon, manager.awake > 0 ? 'ex' : 'zz'); }
      // cameras
      for (const c of cams) { c.head.rotation.y = c.h; const on = c.loop <= 0 && phase === 'heist'; c.cone.visible = on; if (on) aimFan(c.cone, c.x, c.z, c.h, c.len); c.cone.material.color.setHex(c.see ? 0xff4a3a : 0x9fd3ff); camEyeM.color.setHex(0xff3b30); }
      // bags: on the floor, on backs, in the air
      k = 0;
      const perCarrier = new Map();
      for (const b of bags) {
        if (b.st === 'loaded') continue; let x = b.x, y = b.y, z = b.z, s = 1;
        if (b.st === 'carried' && b.by) { const f = b.by, j = perCarrier.get(f) || 0; perCarrier.set(f, j + 1); x = f.x - Math.sin(f.h) * 0.32; z = f.z - Math.cos(f.h) * 0.32; y = f.ch.hip + 0.55 + j * 0.42; s = 0.9; }
        E.set(0, b.st === 'flying' ? T * 8 : (b.v % 7), 0); Q.setFromEuler(E); V.set(x, y, z); M.compose(V, Q, V.clone().set(s, s, s)); bagIM.setMatrixAt(k++, M);
      }
      bagIM.count = k; bagIM.instanceMatrix.needsUpdate = true;
      // the cart, the keycard
      cartMesh.visible = !cart.gone; cartMesh.position.set(cart.x, 0, cart.z); cartMesh.rotation.y = cart.h || 0;
      const cp = cardOn ? { x: cardOn.x, y: cardOn.ch.height + 0.95, z: cardOn.z } : cardFloor ? { x: cardFloor.x, y: 0.1, z: cardFloor.z } : manager.card ? { x: MANAGER.x, y: 1.45, z: MANAGER.z } : null;
      cardMesh.visible = cardHalo.visible = !!cp && phase !== 'plan'; if (cp) { cardMesh.position.set(cp.x, cp.y + Math.sin(T * 4) * 0.06, cp.z); cardMesh.rotation.y = T * 2; cardHalo.position.set(cp.x, Math.max(0.06, cp.y - 0.05), cp.z); cardHalo.scale.setScalar(1 + Math.sin(T * 5) * 0.15); }
    }
    function paintHud() {
      el.heat.style.transform = `scaleX(${heat / 100})`; el.heatN.textContent = alarm === 'loud' ? 'ALARM' : Math.round(heat) + '%'; el.heatBox.classList.toggle('hot', heat > 70 || alarm === 'loud');
      el.take.textContent = money(take); el.take.parentElement.classList.toggle('hit', take >= GOAL);
      if (raid) { el.clockL.textContent = 'VAN LEAVES IN'; el.clock.textContent = mmss(Math.max(0, escT)); }
      else if (alarm) { el.clockL.textContent = 'COPS IN'; el.clock.textContent = mmss(Math.max(0, copsT)); }
      else { el.clockL.textContent = 'MORNING SHIFT IN'; el.clock.textContent = mmss(Math.max(0, shift)); }
      el.clockBox.classList.toggle('late', !!alarm || shift < 30);
      const step = !manager.card || vault.swiped ? (door('sec').open || vault.swiped ? (vault.open ? (raid || alarm === 'loud' ? 4 : 3) : 2) : 1) : 0;
      el.plan.forEach((li, i) => { li.classList.toggle('done', i < step); li.classList.toggle('now', i === step); });
      el.alarm.classList.toggle('hide', !alarm || phase === 'over'); if (alarm) el.alarm.innerHTML = raid ? `<b>COPS AT ${esc(copDoors.map(d => d.name).join(' + '))}</b>GRAB BY THE VAN TO GET IN` : alarm === 'silent' ? '<b>SILENT ALARM</b>COPS ARE ON THE WAY' : '<b>ALARM</b>COPS ARE ON THE WAY';
      F.forEach((f, i) => { el.crew[i].textContent = f.cuffed ? 'CUFFED' : f.aboard || f.van ? 'IN THE VAN' : f.bags.length ? money(f.bags.reduce((a, b) => a + b.v, 0)) : f.card ? 'KEYCARD' : f.work ? f.work.toUpperCase() : f.take ? 'BANKED ' + money(f.take) : ''; el.crewBox[i].classList.toggle('out', f.cuffed); });
    }
    G.resize = () => { };
    // ----- test hooks -----
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; };
    G.placeGuard = (i, x, z, h = 0) => { const g = guards[i]; g.x = x; g.z = z; g.h = h; g.vx = g.vz = 0; g.st = 'patrol'; g.pause = 99; g.sus = 0; g.ko = 0; g.stun = 0; g.hit = 0; };
    G.guardsOff = () => { for (const g of guards) { g.ko = 999; g.st = 'ko'; g.reported = true; } };
    G.openDoor = id => openDoor(door(id), null);
    G.giveCard = i => { manager.card = false; const f = F[i]; f.card = true; cardOn = f; cardFloor = null; };
    G.drillTo = v => { vault.swiped = true; vault.drill = v; manager.card = false; };
    G.loudAlarm = () => loudAlarm('TEST ALARM');
    G.startRaid = () => startRaid();
    G.parkAt = id => { const s = SPOTS.find(s => s.id === id); van.s = roadS(s.x, s.z); van.v = 0; };
    G.leave = () => leave('TEST');
    G.board = i => board(F[i]);
    G.bots = () => F.filter(f => f.seat.bot).length;
    G.dispose = () => {
      dead = true; canvasFilter(false);
      for (const f of F) f.ch.dispose();
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const im of [guardIM, copIM, bossIM, bagIM]) im.dispose();
      for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};
