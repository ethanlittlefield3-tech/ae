// ---------- THE NARC: a costume party where everyone came as a bedsheet ghost, and one or two of you are undercover cops ----------
// Social deduction for the TV and phones. The TV shows the whole house from above, so it hides nothing but WHO is who:
// every guest is the same white sheet, and the house is full of sheets that nobody plays (other guests who wander).
// Your phone tells you your role, your room and your chores. Guests hold USE at chores to fill the PARTY METER.
// A narc taps USE next to a sheet to BUST it (the sheet comes off: there is the body), and ALARM away from anything to
// sabotage (the fuse, or a noise complaint). Anyone presses ALARM by a body, or at the kitchen table, for a PARTY MEETING:
// everyone unmasks, argues, and votes on their phone. The loser goes in the pool.
// No physics engine: walkers are circles, the house is boxes, sheets that nobody plays find their way on a grid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, randomSpec } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, X0 = -13, X1 = 13, Z0 = -8, Z1 = 8, CELL = 0.5, GX = 52, GZ = 32, RAD = 0.34, SPEED = 3.2;
const TABLE = { x: 0, z: 3.5 };
// ----- the house: walls (thick lines) with door gaps, and the furniture that blocks -----
const BOX = [];
const wallV = (x, ...zs) => { for (let i = 0; i < zs.length; i += 2) BOX.push({ x0: x - 0.15, x1: x + 0.15, z0: zs[i], z1: zs[i + 1], wall: 1 }); };
const wallH = (z, ...xs) => { for (let i = 0; i < xs.length; i += 2) BOX.push({ x0: xs[i], x1: xs[i + 1], z0: z - 0.15, z1: z + 0.15, wall: 1 }); };
wallV(X0, Z0, Z1); wallV(X1, Z0, Z1); wallH(Z0, X0, X1); wallH(Z1, X0, X1);
wallV(-5, Z0, -4.2, -2.8, 2.8, 4.2, Z1); wallV(5, Z0, -4.2, -2.8, 2.8, 4.2, Z1);
wallH(0, X0, -9.7, -8.3, -5); wallH(0, 5, 8.3, 9.7, X1); wallH(-1, -5, -1.6, 1.6, 5);
const FURN = [
  { k: 'table', x0: -1.3, x1: 1.3, z0: 2.75, z1: 4.25 }, { k: 'keg', x0: -4.85, x1: -4.05, z0: 6.9, z1: 7.85 }, { k: 'counter', x0: 3.95, x1: 4.85, z0: -0.85, z1: 2.6 },
  { k: 'couch', x0: -3.6, x1: -0.4, z0: -5.4, z1: -4.45 }, { k: 'tv', x0: -3, x1: -1, z0: -7.85, z1: -7.45 }, { k: 'speaker', x0: 3.4, x1: 4.6, z0: -7.85, z1: -6.95 },
  { k: 'tub', x0: -12.85, x1: -10.4, z0: -3.0, z1: -0.15 }, { k: 'toilet', x0: -12.85, x1: -11.9, z0: -7.85, z1: -6.95 }, { k: 'sink', x0: -8.2, x1: -6.8, z0: -7.85, z1: -7.3 },
  { k: 'pong', x0: -10.6, x1: -8.4, z0: 4.3, z1: 5.5 }, { k: 'fridge', x0: -6.6, x1: -5.15, z0: 7.0, z1: 7.85 }, { k: 'fuse', x0: -12.85, x1: -12.6, z0: 6.1, z1: 6.9 },
  { k: 'bed', x0: 10, x1: 12.85, z0: -7.85, z1: -4.8 }, { k: 'pool', x0: 7, x1: 11.2, z0: 2.0, z1: 5.0 }, { k: 'grill', x0: 12.05, x1: 12.85, z0: 6.7, z1: 7.85 },
];
for (const f of FURN) BOX.push(f);
const ROOMS = [
  { id: 'BATHROOM', x0: X0, x1: -5, z0: Z0, z1: 0, col: '#9FC7CF' }, { id: 'GARAGE', x0: X0, x1: -5, z0: 0, z1: Z1, col: '#7C7F84' },
  { id: 'LIVING ROOM', x0: -5, x1: 5, z0: Z0, z1: -1, col: '#7B4E8E' }, { id: 'KITCHEN', x0: -5, x1: 5, z0: -1, z1: Z1, col: '#D9C9A3' },
  { id: 'BEDROOM', x0: 5, x1: X1, z0: Z0, z1: 0, col: '#4E6A9E' }, { id: 'BACKYARD', x0: 5, x1: X1, z0: 0, z1: Z1, col: '#3F7A3A' },
];
const roomOf = (x, z) => (ROOMS.find(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) || ROOMS[3]).id;
// ----- the chores (and the two fixes). t: seconds of holding USE -----
const STATIONS = [
  { id: 'KEG', job: 'TAP THE KEG', x: -4.35, z: 6.3, t: 3 }, { id: 'PIZZA', job: 'NUKE THE PIZZA ROLLS', x: 3.35, z: 1.2, t: 3 },
  { id: 'REMOTE', job: 'FIND THE REMOTE', x: -2, z: -3.75, t: 2.5 }, { id: 'SPEAKER', job: 'FIX THE PLAYLIST', x: 4, z: -6.3, t: 3 },
  { id: 'TOILET', job: 'UNCLOG THE TOILET', x: -11.35, z: -6.45, t: 4 }, { id: 'MIRROR', job: 'FIX YOUR FACE PAINT', x: -7.5, z: -6.75, t: 2.5 },
  { id: 'CUPS', job: 'RACK THE CUPS', x: -9.5, z: 3.7, t: 3 }, { id: 'FRIDGE', job: 'ICE THE BEER', x: -5.9, z: 6.4, t: 3 },
  { id: 'DAVE', job: 'CHECK ON DAVE', x: 9.4, z: -6.3, t: 3 }, { id: 'COATS', job: 'HIDE THE COATS', x: 7.5, z: -1.7, t: 2.5 },
  { id: 'GRILL', job: 'FLIP THE BURGERS', x: 11.45, z: 7.1, t: 3 }, { id: 'POOL', job: 'FISH A PHONE OUT OF THE POOL', x: 9.1, z: 5.6, t: 3.5 },
];
const FUSE = { id: 'FUSE', x: -12.1, z: 6.5, t: 1.5 }, SPK = STATIONS.find(s => s.id === 'SPEAKER');
const GUEST_NAMES = ['GARY', 'TODD', 'KAREN', 'DOUG', 'BRENDA', 'CHAD', 'DENISE', 'RANDY'];
const SAY = {
  bust: ['SOMEBODY GOT BUSTED', 'A SHEET CAME OFF', 'ONE LESS GHOST', 'THE NARC STRIKES'],
  guest: n => [`${n} GOT BUSTED. WHO IS ${n}?`, `RIP ${n}. NOBODY KNEW ${n}.`, `${n} WAS JUST A GUEST`],
  meet: n => [`${n} CALLED A PARTY MEETING`, `${n} FOUND SOMEBODY`, `${n} IS FREAKING OUT`],
  chore: ['THE PARTY GOT BETTER', 'NICE', 'SOMEBODY IS HELPING', 'CHORE DONE'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ----- the grid every unplayed sheet walks on: one distance field per place it can want to go -----
const blocked = new Uint8Array(GX * GZ);
for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
  const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL;
  blocked[j * GX + i] = BOX.some(b => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z))) < RAD + 0.04) ? 1 : 0;
}
const cellOf = (x, z) => { const i = Math.max(0, Math.min(GX - 1, Math.floor((x - X0) / CELL))), j = Math.max(0, Math.min(GZ - 1, Math.floor((z - Z0) / CELL))); return j * GX + i; };
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function field(tx, tz) {
  const d = new Int16Array(GX * GZ).fill(-1), q = []; let c = cellOf(tx, tz);
  if (blocked[c]) { let best = -1, bd = 1e9; for (let k = 0; k < GX * GZ; k++) if (!blocked[k]) { const x = X0 + (k % GX + 0.5) * CELL, z = Z0 + ((k / GX | 0) + 0.5) * CELL, dd = Math.hypot(x - tx, z - tz); if (dd < bd) { bd = dd; best = k; } } c = best; }
  d[c] = 0; q.push(c);
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % GX, j = k / GX | 0;
    for (const [di, dj] of N8) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const n = b * GX + a;
      if (blocked[n] || d[n] >= 0) continue; if (di && dj && (blocked[j * GX + a] || blocked[b * GX + i])) continue; // no cutting corners
      d[n] = d[k] + 1; q.push(n);
    }
  }
  return d;
}
const FIELDS = new Map();
const fieldFor = (id, x, z) => { if (!FIELDS.has(id)) FIELDS.set(id, field(x, z)); return FIELDS.get(id); };
// which way to walk from (x, z) to reach a field's target; null when there
function stepTo(fd, x, z, tx, tz) {
  const c = cellOf(x, z), here = fd[c];
  if (here >= 0 && here <= 1) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); return d < 0.15 ? null : { x: dx / d, z: dz / d, d }; }
  const i = c % GX, j = c / GX | 0; let best = -1, bv = here >= 0 ? here : 1e9;
  for (const [di, dj] of N8) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GX || b >= GZ) continue; const n = b * GX + a, v = fd[n]; if (v >= 0 && v < bv && !(di && dj && (blocked[j * GX + a] || blocked[b * GX + i]))) { bv = v; best = n; } }
  if (best < 0) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d, d }; }
  const cx = X0 + (best % GX + 0.5) * CELL, cz = Z0 + ((best / GX | 0) + 0.5) * CELL, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d, z: dz / d, d: bv * CELL };
}
function pushOut(o, r) {
  for (const b of BOX) {
    const cx = Math.max(b.x0, Math.min(b.x1, o.x)), cz = Math.max(b.z0, Math.min(b.z1, o.z)), dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz);
    if (d < r) { if (d > 1e-5) { o.x = cx + dx / d * r; o.z = cz + dz / d * r; } else { const l = o.x - b.x0, rr = b.x1 - o.x, t = o.z - b.z0, bb = b.z1 - o.z, m = Math.min(l, rr, t, bb); if (m === l) o.x = b.x0 - r; else if (m === rr) o.x = b.x1 + r; else if (m === t) o.z = b.z0 - r; else o.z = b.z1 + r; } }
  }
  o.x = Math.max(X0 + r, Math.min(X1 - r, o.x)); o.z = Math.max(Z0 + r, Math.min(Z1 - r, o.z));
}

export default {
  id: 'narc', title: 'THE NARC', color: '#B07CFF', phoneBg: '#120B1A', music: 'narc', musicVol: 0.4,
  tagline: 'Everyone came as a bedsheet. One of them is a cop.',
  tags: ['Who did it', 'Narcs vs guests', '5 minutes'],
  story: 'Costume party. Everybody came as a bedsheet ghost because nobody tried. Somewhere under one of those sheets is a NARC: an undercover cop who wants this party shut down. The house is full of sheets. Some are your friends. Most are randoms. Finish the chores before sunrise, and find the narc before the narc finds you.',
  how: ['Your phone tells you who you are. Keep it to yourself.', 'Every sheet looks the same. Wiggle the stick to find yours. Your phone says which room you are in.', 'Guests: hold USE at your chores to fill the PARTY METER. Narcs: tap USE next to a sheet to BUST it, and ALARM anywhere to sabotage.', 'Found a body? ALARM calls a PARTY MEETING (so does the kitchen table, once each). Unmask, argue, vote. The loser goes in the pool.'],
  phone: 'Stick: walk (you are a sheet. Find yourself).\nUSE: hold at a chore (narc: tap by a sheet to BUST).\nALARM: by a body or at the table: PARTY MEETING (narc: anywhere else to sabotage).',
  drinks: 'Narcs win: every guest drinks 2. Narc caught: each narc drinks 3. Voting out an innocent friend: 1 sip. First one busted: 1. The best party animal hands out 2.',
  wins: 'Guests win by finishing the chores or catching every narc. Narcs win by thinning the herd, the cops, or sunrise.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const CLOCK = Math.max(30, ctx.opt('narct', 300)), VOTE = Math.max(5, ctx.opt('ncvote', 45)), COOL = Math.max(1, ctx.opt('nccool', 25)), PER = Math.max(1, Math.min(8, ctx.opt('nctasks', 4)));
    const NN = Math.max(0, Math.min(n - 1, ctx.opt('narcs', n >= 6 ? 2 : n >= 2 ? 1 : 0)));
    const GUESTS = Math.max(0, Math.min(8, ctx.opt('ncguests', Math.max(4, 12 - n))));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c0812);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 120);
    const CAM = { play: { p: new THREE.Vector3(0, 27, 13.2), t: new THREE.Vector3(0, 0, 0.7) }, meet: { p: new THREE.Vector3(0, 4.6, 10.6), t: new THREE.Vector3(0, 0.55, 1.6) } };
    const camP = CAM.play.p.clone(), camT = CAM.play.t.clone(); camera.position.copy(camP); camera.lookAt(camT);
    const hemi = new THREE.HemisphereLight(0xe9e0ff, 0x2a2233, 1.5); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0dd, 1.3); sun.position.set(-6, 22, 9); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['nc-bust', 'kenney-impact/impactPunch_heavy_001.ogg'], ['nc-bell', 'kenney-impact/impactBell_heavy_001.ogg'], ['nc-done', 'kenney-interface/confirmation_002.ogg'], ['nc-sab', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['nc-splash', 'kenney-impact/impactSoft_heavy_002.ogg'], ['nc-win', 'kenney-jingles/jingles_PIZZI03.ogg']]) ctx.sound(nm, f);
    const sfx = (k, alt, v = 1) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the floor: one painted canvas (rooms, tiles, grass, the chores' names) -----
    {
      const PX = 40, c = document.createElement('canvas'); c.width = (X1 - X0) * PX; c.height = (Z1 - Z0) * PX; const x = c.getContext('2d');
      const R = (x0, z0, x1, z1) => [(x0 - X0) * PX, (z0 - Z0) * PX, (x1 - x0) * PX, (z1 - z0) * PX];
      for (const r of ROOMS) {
        x.fillStyle = r.col; x.fillRect(...R(r.x0, r.z0, r.x1, r.z1));
        const [rx, rz, rw, rh] = R(r.x0, r.z0, r.x1, r.z1);
        if (r.id === 'BATHROOM' || r.id === 'KITCHEN') { x.fillStyle = '#00000018'; for (let a = 0; a < rw; a += 40) for (let b = 0; b < rh; b += 40) if (((a + b) / 40) % 2) x.fillRect(rx + a, rz + b, 40, 40); }
        else if (r.id === 'BACKYARD') { for (let i = 0; i < 1400; i++) { x.fillStyle = Math.random() < 0.5 ? '#4b8a43' : '#356b30'; x.fillRect(rx + Math.random() * rw, rz + Math.random() * rh, 2, 5); } }
        else if (r.id === 'GARAGE') { x.fillStyle = '#00000022'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(rx + Math.random() * rw, rz + Math.random() * rh, 10 + Math.random() * 26, 0, 7); x.fill(); } }
        else { x.strokeStyle = '#00000020'; x.lineWidth = 2; for (let a = 0; a < rh; a += 22) { x.beginPath(); x.moveTo(rx, rz + a); x.lineTo(rx + rw, rz + a); x.stroke(); } }
        x.save(); x.font = '800 56px Oxanium, system-ui, sans-serif'; x.fillStyle = '#ffffff20'; x.textAlign = 'center'; x.fillText(r.id, rx + rw / 2, rz + rh / 2 + 18, rw - 30); x.restore();
      }
      x.fillStyle = '#5a3b26'; x.fillRect(...R(-3.4, -6.9, 1.6, -2.4)); // the living room rug
      x.fillStyle = '#7B4E8E'; x.fillRect(...R(-3.25, -6.75, 1.45, -2.55));
      for (const s of [...STATIONS, { ...FUSE, job: 'FUSE BOX' }]) {
        const cx = (s.x - X0) * PX, cz = (s.z - Z0) * PX; x.strokeStyle = s.id === 'FUSE' ? '#FF5A4A' : '#FFE08A'; x.lineWidth = 4; x.setLineDash([8, 6]); x.beginPath(); x.arc(cx, cz, 0.5 * PX, 0, 7); x.stroke(); x.setLineDash([]);
        x.font = '800 15px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#120B1A'; const ly = cz + (s.z > 6 ? -0.8 : 0.95) * PX; x.strokeText(s.id, cx, ly); x.fillStyle = s.id === 'FUSE' ? '#FF8A7A' : '#FFE9B0'; x.fillText(s.id, cx, ly);
      }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 }))); fl.rotation.x = -PI / 2; fl.receiveShadow = true; scene.add(fl);
      // the street and the lawn around the house, so the house sits on something
      const yard = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 60)), keep(new THREE.MeshStandardMaterial({ color: 0x1c1626, roughness: 1 }))); yard.rotation.x = -PI / 2; yard.position.y = -0.02; scene.add(yard);
    }
    // ----- walls and furniture: all baked into one mesh -----
    const house = new THREE.Group();
    {
      const WH = 1.05;
      for (const b of BOX) if (b.wall) { const w = b.x1 - b.x0, d = b.z1 - b.z0; house.add(P(new THREE.BoxGeometry(w, WH, d), 0xEDE3D2, [(b.x0 + b.x1) / 2, WH / 2, (b.z0 + b.z1) / 2]), P(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04), 0x3a2a4a, [(b.x0 + b.x1) / 2, WH + 0.04, (b.z0 + b.z1) / 2])); }
      const F = k => FURN.find(f => f.k === k), mid = f => [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2], sz = f => [f.x1 - f.x0, f.z1 - f.z0];
      const box = (k, h, col, y0 = 0) => { const f = F(k), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, h, d), col, [x, y0 + h / 2, z])); };
      // kitchen: the meeting table with its bell, chairs, the keg, the counter and microwave
      box('table', 0.08, 0x7a4a2a, 0.72); for (const [sx, sz2] of [[-1.1, 2.9], [1.1, 2.9], [-1.1, 4.1], [1.1, 4.1]]) house.add(P(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), 0x4a2e1a, [sx, 0.36, sz2]));
      house.add(P(new THREE.SphereGeometry(0.22, 12, 8, 0, PI * 2, 0, PI / 2), 0xFFD23A, [0, 0.8, 3.5]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8), 0x222222, [0, 1.04, 3.5]));
      for (let i = 0; i < 6; i++) house.add(P(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), i % 2 ? 0xE23B3B : 0xEDEDED, [-0.9 + i * 0.36, 0.87, 3.1 + (i % 2) * 0.7]));
      { const f = F('keg'), [x, z] = mid(f); house.add(P(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 14), 0xB8BCC2, [x, 0.45, z]), P(new THREE.TorusGeometry(0.36, 0.04, 6, 18), 0x6a6e74, [x, 0.25, z], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.36, 0.04, 6, 18), 0x6a6e74, [x, 0.65, z], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), 0x222222, [x, 1.05, z])); }
      box('counter', 0.9, 0xE6E0D6); house.add(P(new THREE.BoxGeometry(0.6, 0.35, 0.5), 0x2a2a2e, [4.4, 1.08, 1.2]), P(new THREE.BoxGeometry(0.32, 0.22, 0.02), 0x5fd7ff, [4.12, 1.08, 1.2], { r: [0, PI / 2, 0] }));
      // living room: couch, TV, the big speaker
      { const f = F('couch'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.42, d), 0xC0503A, [x, 0.21, z]), P(new THREE.BoxGeometry(w, 0.5, 0.24), 0xA8412F, [x, 0.55, f.z0 + 0.12]), P(new THREE.BoxGeometry(0.24, 0.6, d), 0xA8412F, [f.x0 + 0.12, 0.3, z]), P(new THREE.BoxGeometry(0.24, 0.6, d), 0xA8412F, [f.x1 - 0.12, 0.3, z])); }
      box('tv', 0.45, 0x3a2a20); house.add(P(new THREE.BoxGeometry(1.7, 0.95, 0.08), 0x111116, [-2, 0.95, -7.65]));
      { const f = F('speaker'), [x, z] = mid(f); house.add(P(new THREE.BoxGeometry(1.2, 1.4, 0.9), 0x1d1d22, [x, 0.7, z]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), 0x55555f, [x, 0.95, f.z1 + 0.01], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14), 0x55555f, [x, 0.4, f.z1 + 0.01], { r: [PI / 2, 0, 0] })); }
      // bathroom: tub, toilet, sink
      { const f = F('tub'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.55, d), 0xF4F4F4, [x, 0.28, z]), P(new THREE.BoxGeometry(w - 0.3, 0.04, d - 0.3), 0x8fd3ff, [x, 0.5, z])); }
      { const f = F('toilet'), [x, z] = mid(f); house.add(P(new THREE.BoxGeometry(0.9, 0.7, 0.35), 0xF4F4F4, [x, 0.35, f.z0 + 0.18]), P(new THREE.CylinderGeometry(0.3, 0.24, 0.42, 12), 0xF4F4F4, [x + 0.05, 0.21, z + 0.3])); }
      box('sink', 0.85, 0xF4F4F4); house.add(P(new THREE.BoxGeometry(1.1, 0.7, 0.04), 0xBFE6F2, [-7.5, 1.45, -7.82]));
      // garage: beer pong, fridge, fuse box, junk
      box('pong', 0.06, 0x2f6fb0, 0.76); for (const sx of [-10.4, -8.6]) for (const sz2 of [4.4, 5.4]) house.add(P(new THREE.BoxGeometry(0.06, 0.76, 0.06), 0x444444, [sx, 0.38, sz2]));
      for (let i = 0; i < 6; i++) house.add(P(new THREE.CylinderGeometry(0.07, 0.05, 0.14, 8), 0xE23B3B, [-10.35 + (i % 3) * 0.16, 0.89, 4.75 + (i / 3 | 0) * 0.16]));
      box('fridge', 1.7, 0xD9D9DE); house.add(P(new THREE.BoxGeometry(0.4, 0.06, 0.04), 0x888888, [-5.9, 1.2, 6.98]));
      house.add(P(new THREE.BoxGeometry(0.2, 0.6, 0.7), 0x9a9a9a, [-12.72, 1.0, 6.5]), P(new THREE.BoxGeometry(0.04, 0.1, 0.1), 0xFF3B30, [-12.6, 1.12, 6.5]));
      for (const [x, z, s] of [[-12.2, 1.0, 0.6], [-11.5, 1.1, 0.45], [-6, 1.1, 0.5]]) house.add(P(new THREE.BoxGeometry(s, s, s), 0xA98455, [x, s / 2, z], { r: [0, s * 3, 0] }));
      // bedroom: bed with Dave in it, the coat pile
      { const f = F('bed'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.45, d), 0x6b4a30, [x, 0.22, z]), P(new THREE.BoxGeometry(w - 0.1, 0.18, d - 0.1), 0xE8E2F0, [x, 0.54, z]), P(new THREE.BoxGeometry(w - 0.2, 0.2, d * 0.7), 0x5560a8, [x, 0.66, z + d * 0.12]), P(new THREE.BoxGeometry(0.8, 0.14, 0.5), 0xFFFFFF, [x, 0.68, f.z0 + 0.4]));
        house.add(P(new THREE.SphereGeometry(0.22, 12, 8), 0xF0C9A0, [x + 0.1, 0.84, f.z0 + 0.45]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xF0C9A0, [x + 0.85, 0.82, z + 0.8])); }
      for (let i = 0; i < 7; i++) house.add(P(new THREE.BoxGeometry(0.7, 0.08, 0.45), [0x2b2b2b, 0x8a3b2b, 0x2b4b8a, 0x6b6b3b, 0x4a2b5a][i % 5], [7.5 + (rnd() - 0.5) * 0.6, 0.05 + i * 0.05, -1.7 + (rnd() - 0.5) * 0.5], { r: [0, rnd() * 3, 0] }));
      // backyard: pool (deck, water), grill, string lights, a fence of hedges
      { const f = FURN.find(f => f.k === 'pool'), [x, z] = mid(f), [w, d] = sz(f); house.add(P(new THREE.BoxGeometry(w, 0.1, d), 0xE9E4D8, [x, 0.05, z])); }
      box('grill', 0.95, 0x222226); house.add(P(new THREE.BoxGeometry(0.75, 0.05, 1.1), 0x777777, [12.45, 0.98, 7.27]));
      for (let i = 0; i < 4; i++) house.add(P(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10), 0x6a3a1a, [12.3 + (i % 2) * 0.28, 1.02, 7.0 + (i / 2 | 0) * 0.45]));
      for (let i = 0; i < 11; i++) house.add(P(new THREE.SphereGeometry(0.07, 6, 5), [0xFFD23A, 0xFF6FB5, 0x57D26B, 0x3AA8FF][i % 4], [5.3 + i * 0.72, 1.15 - Math.sin(i / 10 * PI) * 0.15, 7.85]));
      bake(house, [], { shadows: true }); house.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); scene.add(house);
      const water = new THREE.Mesh(keep(new THREE.BoxGeometry(3.8, 0.04, 2.6)), keep(new THREE.MeshStandardMaterial({ color: 0x37b6e8, roughness: 0.15, metalness: 0.1, emissive: 0x0a3a55, emissiveIntensity: 0.6 }))); water.position.set(9.1, 0.11, 3.5); scene.add(water);
    }
    // a chore that is done gets a little gold check floating over it; the PARTY METER counts them
    const chkM = keep(new THREE.MeshBasicMaterial({ color: 0xFFD23A, transparent: true, opacity: 0.0, depthWrite: false }));
    const chkG = keep(new THREE.TorusGeometry(0.42, 0.06, 6, 24)), flash = STATIONS.map(s => { const m = new THREE.Mesh(chkG, chkM.clone()); keep(m.material); m.rotation.x = -PI / 2; m.position.set(s.x, 0.06, s.z); m.visible = false; scene.add(m); return { m, t: 0 }; });

    // ----- the sheets: every guest and every friend is the same bedsheet ghost (one instanced mesh, one for the eyes) -----
    const sheetGeo = (() => {
      const pts = [[0.47, 0], [0.43, 0.12], [0.37, 0.45], [0.34, 0.78], [0.31, 0.96], [0.25, 1.1], [0.15, 1.2], [0.0, 1.24]].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(pts, 20), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.01) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, 0.05 + Math.sin(a * 7) * 0.05); }
      g.computeVertexNormals(); return keep(g);
    })();
    const eyeGeo = keep(mergeGeometries([-1, 1].map(s => { const e = new THREE.SphereGeometry(0.075, 8, 6); e.scale(1, 1.45, 0.6); e.translate(s * 0.11, 0.98, 0.29); return e; }).concat([(() => { const m = new THREE.SphereGeometry(0.05, 8, 6); m.scale(1.4, 0.8, 0.5); m.translate(0, 0.82, 0.32); return m; })()])));
    const W = [], MAXW = n + GUESTS;
    const sheetM = keep(new THREE.MeshStandardMaterial({ color: 0xF3EFE7, roughness: 0.85 })), eyeM = keep(new THREE.MeshBasicMaterial({ color: 0x141018 }));
    const sheets = new THREE.InstancedMesh(sheetGeo, sheetM, Math.max(1, MAXW)), eyes = new THREE.InstancedMesh(eyeGeo, eyeM, Math.max(1, MAXW));
    sheets.castShadow = L.sh; sheets.frustumCulled = eyes.frustumCulled = false; scene.add(sheets, eyes);
    const numTags = []; // the numbers over every sheet as each round of the party starts
    for (let i = 0; i < MAXW; i++) { const t = ctx.nameTag('#' + (i + 1), '#FFE9B0', { scale: 1.25 }); t.visible = false; scene.add(t); numTags.push(t); keep(t.material.map); keep(t.material); }
    // a flat sheet left on the floor where somebody got busted
    const flatG = keep(new THREE.CircleGeometry(0.62, 14)), flatM = keep(new THREE.MeshStandardMaterial({ color: 0xF3EFE7, roughness: 0.9 }));
    // a passed-out friend's spirit: a little orb in their colour that can still do chores
    const orbG = keep(new THREE.SphereGeometry(0.26, 14, 10));

    // ----- the players -----
    const order = players.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const narcSet = new Set(order.slice(0, NN));
    const F = players.map((seat, i) => {
      const role = narcSet.has(i) ? 'narc' : 'guest', pool = STATIONS.map(s => s.id); for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.visible = false; scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const orb = new THREE.Group(), om = new THREE.Mesh(orbG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.7, depthWrite: false }))); orb.add(om);
      const otag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1 }); otag.position.y = 0.55; orb.add(otag); orb.visible = false; scene.add(orb);
      return { seat, i, role, ch, tag, orb, x: 0, z: 0, h: 0, vx: 0, vz: 0, alive: true, out: '', jobs: pool.slice(0, PER), done: [], prog: 0, at: null, cool: Math.min(COOL, 10), bell: 1, num: 0, busts: 0, vote: null, wrong: 0, firstOut: 0, botT: 0, botGo: null, botHold: 0, w: null };
    });
    const guests = Array.from({ length: GUESTS }, (_, i) => ({ guest: true, name: GUEST_NAMES[i % GUEST_NAMES.length], x: 0, z: 0, h: 0, vx: 0, vz: 0, alive: true, go: null, wait: rnd() * 3, sp: 2.5 + rnd() * 0.7, num: 0, w: null }));
    // the sheets, in a shuffled order so the instance number tells nobody anything
    for (const o of [...F, ...guests]) { o.w = { o, bob: rnd() * 6, sway: 0 }; W.push(o.w); }
    for (let i = W.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [W[i], W[j]] = [W[j], W[i]]; }
    const crew = () => F.filter(f => f.role === 'guest'), narcs = () => F.filter(f => f.role === 'narc');
    const meter = { done: 0, total: crew().length * PER };

    // ----- the HUD: a party flyer -----
    hud.innerHTML = `<div class="nc-meter"><span>PARTY METER</span><b><i></i></b><em>0%</em></div>
      <div class="nc-clock"><span>SUNRISE IN</span><b></b></div><div class="nc-say"></div><div class="nc-alarm hide"></div><div class="nc-dark hide"></div>
      <div class="nc-meet hide"><h2>PARTY MEETING</h2><p class="nc-why"></p><div class="nc-cards"></div><p class="nc-foot"></p></div>
      <div class="nc-roster">${F.map(f => `<span style="--pc:${ctx.color(f.seat)}">${esc(f.seat.name)}</span>`).join('')}</div>`;
    const $ = s => hud.querySelector(s), el = { meter: $('.nc-meter i'), pct: $('.nc-meter em'), clock: $('.nc-clock b'), say: $('.nc-say'), alarm: $('.nc-alarm'), dark: $('.nc-dark'), meet: $('.nc-meet'), why: $('.nc-why'), cards: $('.nc-cards'), foot: $('.nc-foot'), roster: [...hud.querySelectorAll('.nc-roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3.2; };
    const roster = () => el.roster.forEach((e, i) => { const f = F[i]; e.classList.toggle('out', !f.alive); e.dataset.out = f.out === 'pool' ? ' (POOL)' : f.out ? ' (BUSTED)' : ''; });

    let T = 0, phase = 'intro', pt = 0, clock = CLOCK, sab = null, sabCool = Math.min(15, COOL), sabNext = 'lights', meetT = 0, meeting = null, ejected = null, win = null, why = '', firstOut = null, meetings = 0, dark = 0;
    const bodies = [];
    const G = { scene, camera, done: false, results: [], headline: '', F, guests, W, meter, bodies, STATIONS, FUSE, TABLE, get phase() { return phase; }, get sab() { return sab; }, get meeting() { return meeting; }, get win() { return win; }, get why() { return why; }, get clock() { return clock; }, set clock(v) { clock = v; } };

    // ----- the phones -----
    const roleText = f => f.role === 'narc'
      ? { title: 'YOU ARE THE NARC', body: `${NN > 1 ? 'There are two of you. You do not know which sheet is your partner.\n' : ''}Shut this party down. Tap USE next to a sheet to BUST it (then wait ${COOL}s). ALARM anywhere else: sabotage (lights, or a noise complaint). Fake your chores. Lie at the meetings.` }
      : { title: 'YOU ARE A GUEST', body: `${NN ? `${NN > 1 ? 'Two narcs are' : 'A narc is'} under one of these sheets.\n` : ''}Hold USE at your chores: ${f.jobs.join(', ')}. ALARM by a body, or at the kitchen table, calls a PARTY MEETING.` };
    const playScreen = f => f.alive
      ? ctx.screen(f.seat, { kind: 'stick', hint: 'Walk', buttons: [{ label: 'USE', sub: 'hold at a chore' }, { label: 'ALARM', sub: 'body? meeting!' }] })
      : ctx.screen(f.seat, { kind: 'stick', hint: 'Float', buttons: [{ label: 'USE', sub: 'you can still do chores' }] });
    function statusOf(f) {
      const room = f.alive ? roomOf(f.x, f.z) : 'SPIRIT';
      if (phase === 'meeting' || phase === 'eject') return f.alive ? 'VOTE' : 'PASSED OUT';
      if (f.at && f.prog > 0) return `${room} · ${f.at.job} ${Math.round(f.prog / f.at.t * 100)}%`;
      if (f.role === 'narc') return f.alive ? `${room} · NARC · BUST ${f.cool > 0 ? Math.ceil(f.cool) + 's' : 'READY'} · SABOTAGE ${sab ? 'ON' : sabCool > 0 ? Math.ceil(sabCool) + 's' : 'READY'}` : 'BUSTED. Drink and watch.';
      const left = f.jobs.filter(j => !f.done.includes(j));
      return `${room} · ${left.length ? 'TO DO: ' + left.join(', ') : 'ALL DONE. Blend in.'}`;
    }

    // ----- the party starts (and starts again after every meeting): everyone around the table, numbers up -----
    function spawn() {
      const ring = W.filter(w => w.o.alive); let k = 0;
      ring.forEach((w, i) => { const a = i / ring.length * PI * 2 + rnd() * 0.2, r = 2.35 + (i % 2) * 0.55; Object.assign(w.o, { x: TABLE.x + Math.cos(a) * r * 1.25, z: TABLE.z + Math.sin(a) * r, vx: 0, vz: 0, h: rnd() * PI * 2 }); pushOut(w.o, RAD); w.o.num = ++k; w.o.go = null; w.o.wait = 0.5 + rnd() * 2; });
      for (const f of F) { f.prog = 0; f.at = null; if (!f.alive) { f.x = TABLE.x + (f.i - 3) * 0.7; f.z = TABLE.z - 2.2; } }
    }
    function startIntro(first) {
      phase = 'intro'; pt = ctx.test ? (first ? 1.5 : 1) : first ? 6 : 3.5; spawn();
      for (const f of F) {
        if (f.alive) ctx.screen(f.seat, first ? { kind: 'text', ...roleText(f), sub: `You are sheet #${f.num} on the TV. Remember it.` } : { kind: 'text', title: `YOU ARE SHEET #${f.num}`, body: f.role === 'narc' ? 'Back to work, officer.' : 'Back to the party. Watch the sheets.', sub: 'Masks back on…' });
        else ctx.screen(f.seat, { kind: 'text', title: 'YOU ARE A SPIRIT', body: 'You got busted. You can still float around and finish chores. No talking about who did it. (You will anyway.)' });
        ctx.status(f.seat, { msg: f.alive ? `SHEET #${f.num}` : 'SPIRIT' });
      }
      ctx.banner(first ? 'MASKS ON' : 'BACK TO THE PARTY', 'find your number', ctx.test ? 0.8 : 2.6);
      if (first) say(NN ? (NN > 1 ? 'TWO OF THESE SHEETS ARE COPS' : 'ONE OF THESE SHEETS IS A COP') : 'NO NARCS TONIGHT. JUST CHORES.');
    }
    function startPlay() { phase = 'play'; for (const f of F) playScreen(f); for (const t of numTags) t.visible = false; }

    // ----- busting -----
    const sheetsNear = (x, z, r, but) => W.filter(w => w.o.alive && w.o !== but && Math.hypot(w.o.x - x, w.o.z - z) < r);
    function bust(by, o) {
      o.alive = false; by.cool = COOL; by.busts++; by.ch.st.squash = 0.6;
      let ch;
      if (o.seat) { o.out = 'busted'; ch = o.ch; if (!firstOut) { firstOut = o; o.firstOut = 1; } ctx.vibrate(o.seat, 500); }
      else { ch = ctx.makeChar(randomSpec(Math.floor(rnd() * 7)), { shadows: false }); const tg = ctx.nameTag(o.name, '#cfc8bd', { scale: 1.3 }); tg.position.y = ch.height + 0.35; ch.root.add(tg); ch.guestTag = tg; scene.add(ch.root); o.ch = ch; }
      ch.root.visible = true; ch.root.position.set(o.x, 0.25, o.z); ch.root.rotation.set(-PI / 2, 0, rnd() * PI * 2, 'YXZ'); ch.st.move = 'tumble';
      const flat = new THREE.Mesh(flatG, flatM); flat.rotation.x = -PI / 2; flat.position.set(o.x + 0.55, 0.03, o.z + 0.2); flat.scale.set(1, 0.7, 1); scene.add(flat);
      bodies.push({ o, x: o.x, z: o.z, ch, flat });
      sfx('nc-bust', 'thud', 0.9); ctx.tone({ type: 'square', f0: 220, f1: 70, dur: 0.35, vol: 0.12 });
      say(o.seat ? pickOf(SAY.bust) : pickOf(SAY.guest(o.name))); roster();
      if (o.seat) { o.prog = 0; o.at = null; ctx.screen(o.seat, { kind: 'stick', hint: 'Float', buttons: [{ label: 'USE', sub: 'you got busted: do chores as a spirit' }] }); }
    }
    // ----- sabotage -----
    function sabotage(by) {
      const k = sabNext; sabNext = k === 'lights' ? 'noise' : 'lights';
      sab = k === 'lights' ? { k, t: 25, fix: 0, need: FUSE.t, by } : { k, t: 40, fix: 0, need: 2.5, by };
      sfx('nc-sab', 'buzz', 0.8); ctx.tone({ type: 'sawtooth', f0: 300, f1: 90, dur: 0.6, vol: 0.12 });
      say(k === 'lights' ? 'THE FUSE BLEW' : 'THE NEIGHBOURS CALLED THE COPS'); el.alarm.classList.remove('hide'); el.alarm.classList.toggle('noise', k === 'noise');
      for (const f of F) if (f.alive) ctx.vibrate(f.seat, 150);
    }
    function endSab(fixed) { if (!sab) return; if (fixed) { say(sab.k === 'lights' ? 'LIGHTS BACK ON' : 'MUSIC DOWN. COPS CALLED OFF.'); sfx('nc-done', 'ding', 0.8); } sab = null; sabCool = COOL; el.alarm.classList.add('hide'); }

    // ----- the meeting -----
    // unmasked: everyone in the meeting stands in a row behind the kitchen table, facing the TV, names staggered
    function lineUp(list) {
      const k = list.length, gap = Math.min(1.15, 7.4 / Math.max(1, k));
      list.forEach((f, i) => { const r = f.ch.root; r.visible = true; r.position.set(TABLE.x + (i - (k - 1) / 2) * gap, 0, TABLE.z - 1.35 - Math.abs(i - (k - 1) / 2) * 0.12); r.rotation.set(0, 0, 0); f.tag.visible = true; f.tag.scale.set(1.25, 0.31, 1); f.tag.position.y = f.ch.height + 0.3 + (i % 2) * 0.38; });
    }
    function callMeeting(by, body) {
      phase = 'meeting'; meetings++; meetT = VOTE; meeting = { by, body: body ? body.o : null, votes: new Map(), reveal: false };
      if (sab) { sab = null; el.alarm.classList.add('hide'); } sabCool = Math.max(sabCool, 10);
      sfx('nc-bell', 'ding', 1); ctx.tone({ type: 'triangle', f0: 990, f1: 990, dur: 0.5, vol: 0.12 });
      for (const b of bodies) { scene.remove(b.flat); if (b.o.seat) b.ch.root.visible = false; else { scene.remove(b.ch.root); b.ch.dispose(); } }
      bodies.length = 0;
      const live = F.filter(f => f.alive);
      lineUp(live); for (const f of live) f.ch.st.move = 'stand';
      for (const f of F) { f.orb.visible = false; f.prog = 0; f.at = null; f.vote = null; }
      const whyT = body ? (body.o.seat ? `${by.seat.name} found ${body.o.seat.name}, busted, in the ${roomOf(body.x, body.z)}` : `${by.seat.name} found ${body.o.name} (a guest nobody knew) in the ${roomOf(body.x, body.z)}`) : `${by.seat.name} rang the bell at the table`;
      el.why.textContent = whyT; el.meet.classList.remove('hide'); hud.classList.add('nc-in'); paintCards(); say(pickOf(SAY.meet(by.seat.name)));
      ctx.banner('PARTY MEETING', 'masks off. who is the narc?', ctx.test ? 0.8 : 2.2);
      for (const f of F) voteScreen(f);
    }
    function voteScreen(f) {
      if (!f.alive) return ctx.screen(f.seat, { kind: 'wait', title: 'You are passed out', body: 'Spirits do not vote. Drink quietly.' });
      ctx.screen(f.seat, { kind: 'pick', title: 'WHO IS THE NARC?', body: 'Argue out loud. Vote here. You can change it until time is up.', sel: f.vote, options: [...F.filter(o => o.alive && o !== f).map(o => ({ id: 'v:' + o.seat.uid, label: o.seat.name, color: ctx.color(o.seat) })), { id: 'skip', label: 'SKIP', sub: 'no idea' }] });
    }
    function paintCards() {
      const m = meeting; if (!m) return; const counts = new Map(); let skip = 0;
      for (const v of m.votes.values()) { if (v === 'skip') skip++; else counts.set(v, (counts.get(v) || 0) + 1); }
      el.cards.innerHTML = F.map(f => `<div class="nc-card${f.alive ? '' : ' dead'}${m.reveal && ejected === f ? ' out' : ''}" style="--pc:${ctx.color(f.seat)}"><b>${esc(f.seat.name)}</b><small>${!f.alive ? (f.out === 'pool' ? 'IN THE POOL' : 'BUSTED') : m.votes.has(f.seat.uid) ? 'VOTED' : 'thinking…'}</small>${m.reveal ? `<i>${'●'.repeat(counts.get(f.seat.uid) || 0)}</i>` : ''}</div>`).join('') + (m.reveal ? `<div class="nc-card skip"><b>SKIP</b><i>${'●'.repeat(skip)}</i></div>` : '');
    }
    function onVote(f, id) {
      if (phase !== 'meeting' || !f.alive) return;
      const v = id === 'skip' ? 'skip' : id.startsWith('v:') ? id.slice(2) : null; if (!v || (v !== 'skip' && !F.some(o => o.alive && o.seat.uid === v && o !== f))) return;
      f.vote = v; meeting.votes.set(f.seat.uid, v); paintCards(); ctx.sfx('click', 0.6);
      if (F.filter(o => o.alive).every(o => meeting.votes.has(o.seat.uid))) meetT = Math.min(meetT, ctx.test ? 0.5 : 2.5);
    }
    function endVote() {
      const counts = new Map(); let skip = 0; for (const v of meeting.votes.values()) { if (v === 'skip') skip++; else counts.set(v, (counts.get(v) || 0) + 1); }
      let top = null, best = 0, tie = false; for (const [k, c] of counts) { if (c > best) { best = c; top = k; tie = false; } else if (c === best) tie = true; }
      ejected = top && !tie && best > skip ? F.find(f => f.seat.uid === top) : null;
      meeting.reveal = true; phase = 'eject'; pt = ctx.test ? 1.5 : 5.5; paintCards();
      if (ejected) {
        ejected.alive = false; ejected.out = 'pool'; ejected.ch.st.move = 'tumble'; ejected.fly = 0;
        if (ejected.role !== 'narc') for (const f of F) if (f.vote === ejected.seat.uid) f.wrong++;
        el.foot.innerHTML = `<b>${esc(ejected.seat.name)}</b> goes in the pool. ${ejected.role === 'narc' ? '<em>THEY WERE A NARC.</em>' : '<u>They were NOT the narc.</u>'}${ejected.role === 'narc' && narcs().some(f => f.alive) ? ' One narc left.' : ''}`;
        ctx.banner(`${ejected.seat.name} → POOL`, ejected.role === 'narc' ? 'was a narc' : 'was not a narc', pt); sfx('nc-splash', 'thud', 1);
      } else { el.foot.innerHTML = tie ? 'A tie. Nobody goes in the pool.' : 'Skipped. Nobody goes in the pool.'; ctx.banner('NOBODY', 'the party goes on', pt * 0.8); }
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: ejected ? `${ejected.seat.name} goes in the pool` : 'Nobody goes in', body: ejected ? (ejected === f ? 'Swim.' : ejected.role === 'narc' ? 'It WAS a narc!' : 'Oops. Innocent.') : 'Back to the party.' });
      roster();
    }
    function backToParty() {
      el.meet.classList.add('hide'); hud.classList.remove('nc-in'); el.foot.textContent = ''; meeting = null;
      for (const f of F) { f.ch.root.visible = false; f.tag.visible = true; f.fly = null; f.vote = null; }
      ejected = null; if (check()) return; startIntro(false);
    }

    // ----- who won -----
    function check() {
      if (win) return true; const crewLive = crew().filter(f => f.alive).length, narcLive = narcs().filter(f => f.alive).length;
      if (meter.total > 0 && meter.done >= meter.total) return over('guests', 'THE PARTY IS LEGENDARY. Every chore done.');
      if (NN > 0 && narcLive === 0) return over('guests', 'EVERY NARC IS IN THE POOL.');
      if (NN > 0 && (crewLive === 0 || (n >= 4 && narcLive >= crewLive))) return over('narcs', 'THE NARCS OUTNUMBER THE GUESTS. Party\'s over.');
      if (sab && sab.k === 'noise' && sab.t <= 0) return over('narcs', 'THE COPS SHOWED UP. Nobody turned the music down.');
      if (clock <= 0) return over(NN ? 'narcs' : 'guests', NN ? 'THE SUN CAME UP. The narcs outlasted the party.' : 'SUNRISE. Good enough.');
      return false;
    }
    function over(w, txt) {
      win = w; why = txt; phase = 'over'; pt = ctx.test ? 1.5 : 6; endSab(false); el.meet.classList.add('hide'); hud.classList.remove('nc-in');
      for (const b of bodies) { scene.remove(b.flat); if (!b.o.seat) { scene.remove(b.ch.root); b.ch.dispose(); } } bodies.length = 0;
      // unmask everybody in the kitchen: the winners cheer
      lineUp(F); for (const f of F) { f.orb.visible = false; f.ch.st.move = (f.role === 'narc') === (w === 'narcs') ? 'cheer' : 'sulk'; }
      const nn = narcs().map(f => f.seat.name).join(' & ');
      ctx.banner(w === 'narcs' ? 'THE NARCS WIN' : 'THE GUESTS WIN', NN ? `the narc${NN > 1 ? 's were' : ' was'} ${nn}` : txt, pt); say(txt); sfx('nc-win', 'ding', 0.9);
      for (const f of F) { const won = (f.role === 'narc') === (w === 'narcs'); ctx.screen(f.seat, { kind: 'wait', title: won ? 'YOU WIN' : 'YOU LOSE', body: `${txt}${NN ? `\nThe narc${NN > 1 ? 's were' : ' was'}: ${nn}.` : ''}` }); }
      return true;
    }
    function finish() {
      const best = Math.max(0, ...crew().map(f => f.done.length));
      G.results = F.map(f => {
        const narc = f.role === 'narc', won = narc === (win === 'narcs'), star = !narc && win === 'guests' && best > 0 && f.done.length === best;
        let take = (narc && !won ? 3 : 0) + (!narc && !won ? 2 : 0) + Math.min(2, f.wrong) + f.firstOut, give = (narc && won ? 2 : 0) + (star ? 2 : 0);
        const note = narc ? (won ? `Narc. Busted ${f.busts}. Got away with it.` : `Narc. Caught.`) : `${f.done.length}/${f.jobs.length} chores${f.wrong ? ` · voted out an innocent ×${f.wrong}` : ''}${f.firstOut ? ' · busted first' : ''}`;
        return { id: f.seat.uid, take, give, win: won, note };
      });
      G.headline = win === 'narcs' ? `${narcs().map(f => f.seat.name).join(' & ')} shut the party down` : NN ? `The guests caught ${narcs().map(f => f.seat.name).join(' & ')}` : 'The party was legendary';
      G.done = true;
    }

    // ----- bots: guests do their chores and report bodies; narcs wander, bust the lonely and sabotage now and then -----
    function botWant(f) {
      f.botT -= 1 / 60;
      if (!f.alive || f.role === 'guest') {
        if (f.alive) { const b = bodies.find(b => Math.hypot(b.x - f.x, b.z - f.z) < 6); if (b) return { go: { id: `b${b.x.toFixed(1)},${b.z.toFixed(1)}`, x: b.x, z: b.z }, use: false, alarm: Math.hypot(b.x - f.x, b.z - f.z) < 1.4 }; }
        if (sab && f.alive) { const s = sab.k === 'lights' ? FUSE : SPK; if (Math.hypot(s.x - f.x, s.z - f.z) < 9) return { go: s, use: Math.hypot(s.x - f.x, s.z - f.z) < 0.6, alarm: false }; }
        const left = f.jobs.filter(j => !f.done.includes(j)); if (!left.length) return { go: f.botGo || (f.botGo = STATIONS[Math.floor(rnd() * STATIONS.length)]), use: false };
        const s = left.map(id => STATIONS.find(s => s.id === id)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
        return { go: s, use: Math.hypot(s.x - f.x, s.z - f.z) < 0.6, alarm: false };
      }
      // a narc bot
      if (!f.botGo || f.botT <= 0 || Math.hypot(f.botGo.x - f.x, f.botGo.z - f.z) < 0.5) { f.botGo = STATIONS[Math.floor(rnd() * STATIONS.length)]; f.botT = 4 + rnd() * 5; }
      let use = false; if (f.cool <= 0) { const t = sheetsNear(f.x, f.z, 1.1, f).find(w => !(w.o.seat && w.o.role === 'narc')); if (t && sheetsNear(f.x, f.z, 4, f).length <= 1) use = true; }
      return { go: f.botGo, use, alarm: !sab && sabCool <= 0 && rnd() < 0.004 };
    }
    function walkTo(o, go, dt, sp) {
      const fd = fieldFor(go.id || 'x', go.x, go.z), s = stepTo(fd, o.x, o.z, go.x, go.z);
      const tx = s ? s.x * sp : 0, tz = s ? s.z * sp : 0; o.vx += (tx - o.vx) * Math.min(1, dt * 8); o.vz += (tz - o.vz) * Math.min(1, dt * 8);
      return !s || s.d < 0.2;
    }

    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      // lights: lerp toward dark while the fuse is out
      dark += ((sab && sab.k === 'lights' ? 1 : 0) - dark) * Math.min(1, dt * 3);
      hemi.intensity = 1.5 - dark * 1.42; sun.intensity = 1.3 * (1 - dark); eyeM.color.setRGB(0.08 + dark * 0.9, 0.06 + dark * 0.95, 0.09 + dark * 0.3); el.dark.classList.toggle('hide', dark < 0.05); el.dark.style.opacity = dark;
      const meet = phase === 'meeting' || phase === 'eject' || phase === 'over', cv = meet ? CAM.meet : CAM.play;
      camP.lerp(cv.p, Math.min(1, dt * 2.5)); camT.lerp(cv.t, Math.min(1, dt * 2.5)); camera.position.copy(camP); camera.lookAt(camT);
      if (phase === 'intro') { if (pt <= 0) startPlay(); }
      else if (phase === 'meeting') { meetT -= dt; el.foot.textContent = `Vote on your phone · ${Math.max(0, Math.ceil(meetT))}`; if (meetT <= 0) endVote(); }
      else if (phase === 'eject') { if (ejected) { ejected.fly += dt; const r = ejected.ch.root; r.position.y = ejected.fly * 7 - ejected.fly * ejected.fly * 4; r.position.x += dt * 5; r.position.z -= dt * 1.5; r.rotation.z += dt * 9; } if (pt <= 0) backToParty(); }
      else if (phase === 'over') { if (pt <= 0 && !G.done) finish(); }
      const play = phase === 'play';
      if (play) {
        clock -= dt; sabCool -= dt; for (const f of narcs()) f.cool -= dt;
        if (sab) { sab.t -= dt; if (sab.k === 'lights' && sab.t <= 0) endSab(false); }
      }
      el.clock.textContent = mmss(Math.max(0, clock)); el.clock.parentElement.classList.toggle('late', clock < 60);
      if (sab) el.alarm.innerHTML = sab.k === 'lights' ? `<b>FUSE BLEW</b> fix it in the GARAGE <i style="--k:${sab.fix / sab.need}"></i>` : `<b>COPS ON THE WAY ${Math.max(0, Math.ceil(sab.t))}</b> turn the SPEAKER down (LIVING ROOM) <i style="--k:${sab.fix / sab.need}"></i>`;
      // ----- the players -----
      if (sab) sab.fixing = false;
      for (const f of F) {
        const k = ctx.ctl(f.seat), bot = f.seat.bot && play ? botWant(f) : null;
        let sx = 0, sy = 0, use = false, tap = false, alarm = false;
        if (bot) { walkTo(f, bot.go, dt, f.alive ? SPEED * 0.92 : 4); use = bot.use; tap = bot.use; alarm = bot.alarm; }
        else { sx = k.x; sy = k.y; use = k.down(0); tap = k.pressed(0); alarm = k.pressed(1); }
        if (!play) { f.vx = f.vz = 0; }
        else if (!bot) { const sp = f.alive ? SPEED : 4.2; f.vx += (sx * sp - f.vx) * Math.min(1, dt * 12); f.vz += (-sy * sp - f.vz) * Math.min(1, dt * 12); }
        if (play) {
          f.x += f.vx * dt; f.z += f.vz * dt; pushOut(f, f.alive ? RAD : 0.2);
          if (Math.hypot(f.vx, f.vz) > 0.3) f.h = Math.atan2(f.vx, f.vz);
          // USE: a narc's tap busts the closest sheet; anyone's hold works a chore or a fix
          let busted = false;
          if (f.alive && f.role === 'narc' && tap && f.cool <= 0) {
            const t = sheetsNear(f.x, f.z, 1.15, f).sort((a, b) => Math.hypot(a.o.x - f.x, a.o.z - f.z) - Math.hypot(b.o.x - f.x, b.o.z - f.z))[0];
            if (t && t.o.seat && t.o.role === 'narc') { ctx.vibrate(f.seat, 60); }
            else if (t) { bust(f, t.o); busted = true; }
          }
          const fix = sab && f.alive ? (sab.k === 'lights' ? FUSE : SPK) : null;
          if (!busted && use && fix && Math.hypot(fix.x - f.x, fix.z - f.z) < 0.75) { sab.fix += dt; sab.fixing = true; if (sab.fix >= sab.need) endSab(true); f.prog = 0; f.at = null; }
          else if (!busted && use && f.role === 'guest') {
            const s = STATIONS.find(s => Math.hypot(s.x - f.x, s.z - f.z) < 0.75 && f.jobs.includes(s.id) && !f.done.includes(s.id));
            if (s !== f.at) { f.at = s || null; f.prog = 0; }
            if (s) { f.prog += dt; if (f.prog >= s.t) { f.done.push(s.id); meter.done++; f.prog = 0; f.at = null; const fl = flash[STATIONS.indexOf(s)]; fl.t = 1.2; sfx('nc-done', 'ding', 0.5); if (rnd() < 0.35) say(pickOf(SAY.chore)); ctx.vibrate(f.seat, 80); } }
          } else { f.prog = 0; f.at = null; }
          // ALARM: a body close by, or the table, calls the meeting; a narc anywhere else sabotages
          if (alarm && f.alive && phase === 'play') {
            const b = bodies.find(b => Math.hypot(b.x - f.x, b.z - f.z) < 1.6);
            if (b) callMeeting(f, b);
            else if (Math.hypot(TABLE.x - f.x, TABLE.z - f.z) < 2.3 && f.bell > 0 && !sab) { f.bell--; callMeeting(f, null); }
            else if (f.role === 'narc' && !sab && sabCool <= 0) sabotage(f);
            else ctx.vibrate(f.seat, 30);
          }
        }
        ctx.status(f.seat, { msg: statusOf(f) });
      }
      if (sab && !sab.fixing) sab.fix = Math.max(0, sab.fix - dt * 0.5);
      // ----- the guests nobody plays: wander from chore to chore, stand around, pretend -----
      for (const g of guests) {
        if (!g.alive || !play) { g.vx = g.vz = 0; continue; }
        if (!g.go) { g.wait -= dt; g.vx *= 0.8; g.vz *= 0.8; if (g.wait <= 0) { const opts = [...STATIONS, { id: 'TABLE', x: TABLE.x + (rnd() - 0.5) * 2, z: TABLE.z + 1.4 }]; g.go = opts[Math.floor(rnd() * opts.length)]; g.wait = 1.5 + rnd() * 5; } }
        else if (walkTo(g, g.go, dt, g.sp) || (rnd() < dt * 0.03)) { g.go = null; }
        g.x += g.vx * dt; g.z += g.vz * dt; pushOut(g, RAD); if (Math.hypot(g.vx, g.vz) > 0.3) g.h = Math.atan2(g.vx, g.vz);
      }
      // sheets lean off each other (spirits float through)
      const live = W.filter(w => w.o.alive);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i].o, b = live[j].o, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-4) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; pushOut(a, RAD); pushOut(b, RAD); } }
      if (play && check()) { /* over */ }
      // ----- draw: sheets, numbers, spirits, bodies, chores done -----
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
      W.forEach((w, i) => {
        const o = w.o, on = o.alive && !meet, sp = Math.hypot(o.vx, o.vz); w.sway += ((sp > 0.3 ? 0.14 : 0) - w.sway) * Math.min(1, dt * 6);
        if (!on) S.set(0, 0, 0); else S.set(1.25, 1.25 * (1 + Math.sin(T * 3 + w.bob) * 0.03), 1.25);
        E.set(w.sway, o.h, Math.sin(T * 9 + w.bob) * w.sway * 0.4, 'YXZ'); Q.setFromEuler(E); V.set(o.x, on ? Math.abs(Math.sin(T * 10 + w.bob)) * 0.05 * Math.min(1, sp) : -5, o.z);
        M.compose(V, Q, S); sheets.setMatrixAt(i, M); eyes.setMatrixAt(i, M);
        const nt = numTags[i]; nt.visible = phase === 'intro' && on && !!o.num; if (nt.visible) { nt.position.set(o.x, 2.05, o.z); const c = nt.material.map.image.getContext('2d'); if (nt.userData.n !== o.num) { nt.userData.n = o.num; c.clearRect(0, 0, 256, 64); c.font = '800 38px Oxanium, system-ui, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = '#0E1512'; c.strokeText('#' + o.num, 128, 45); c.fillStyle = '#FFE9B0'; c.fillText('#' + o.num, 128, 45); nt.material.map.needsUpdate = true; } }
      });
      sheets.instanceMatrix.needsUpdate = true; eyes.instanceMatrix.needsUpdate = true;
      for (const f of F) {
        f.orb.visible = !f.alive && !meet; if (f.orb.visible) { f.orb.position.set(f.x, 0.9 + Math.sin(T * 2 + f.i) * 0.12, f.z); }
        if (f.ch.root.visible) f.ch.update(T, dt);
      }
      for (const b of bodies) b.ch.update(T, dt);
      flash.forEach(fl => { fl.t -= dt; fl.m.visible = fl.t > 0; if (fl.m.visible) { fl.m.material.opacity = Math.min(1, fl.t); fl.m.scale.setScalar(1 + (1.2 - fl.t) * 0.8); } });
      const pc = meter.total ? meter.done / meter.total : 0; el.meter.style.transform = `scaleX(${pc})`; el.pct.textContent = Math.round(pc * 100) + '%';
    };
    G.resize = () => { };
    G.onPick = (seat, id) => { const f = F.find(f => f.seat === seat); if (f) onVote(f, id); };
    // bots vote too: a moment after the meeting opens, a bot picks someone (now and then the right someone)
    const _upd = G.update; G.update = dt => {
      _upd(dt);
      if (phase === 'meeting') for (const f of F) if (f.seat.bot && f.alive && !meeting.votes.has(f.seat.uid)) {
        f.botVoteT = (f.botVoteT ?? 1 + rnd() * 3) - dt;
        if (f.botVoteT <= 0) { f.botVoteT = null; const others = F.filter(o => o.alive && o !== f), nk = others.filter(o => o.role === 'narc' && f.role !== 'narc'); const r = rnd(); onVote(f, r < 0.25 ? 'skip' : 'v:' + (nk.length && r < 0.6 ? nk[0] : others[Math.floor(rnd() * others.length)]).seat.uid); }
      }
    };
    // ----- test hooks -----
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; };
    G.bust = (i, j) => { const f = F[i], o = F[j]; if (phase !== 'play' || !f || !o || !o.alive) return false; o.x = f.x + 0.6; o.z = f.z; bust(f, o); return true; };
    G.meet = i => { if (phase === 'play') callMeeting(F[i], bodies[0] || null); };
    G.sabotage = (k = 'lights') => { if (phase === 'play' && !sab) { sabNext = k; sabotage(narcs()[0] || F[0]); } };
    G.chores = () => { for (const f of crew()) for (const j of f.jobs) if (!f.done.includes(j)) { f.done.push(j); meter.done++; } };
    G.dispose = () => { for (const f of F) f.ch.dispose(); for (const b of bodies) if (!b.o.seat) b.ch.dispose(); for (const g of guests) if (g.ch && g.ch.root.parent) g.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); sheets.dispose(); eyes.dispose(); for (const o of own) o.dispose && o.dispose(); };
    startIntro(true);
    return G;
  },
};
