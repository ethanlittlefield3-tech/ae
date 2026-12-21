// ---------- HOSTAGE: Big Ronnie took Gary the pizza guy hostage in a closed-down fun centre. Sneak in, find him, walk him out ----------
// The TV is the crew's tactical map: a blueprint of the MEGA FUN BARN seen from above. The map only shows what the crew can
// see: a little pool of light round each friend. Whoever holds the RADIO is also the HELMET CAM, a first-person window in the
// corner of the TV that sees much further down the dark halls. SPOT puts what the helmet cam sees on the map for everyone
// for a few seconds; PASS throws the radio to the nearest friend. Big Ronnie talks on the radio too, and now and then lets
// slip where Gary is: the TV bleeps the room, only the radio holder's phone shows it. Shout it.
// Goons in ski masks patrol with flashlights: stand in a beam too long and you get ZIP-TIED until a friend frees you. BONK
// knocks a goon out for a while. Find Gary, untie him, and he follows the nearest friend out to the van. Gary is slow.
// No physics engine: everyone is a circle on a grid of one-unit cells. Two cameras draw the same world each frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, GW = 36, GH = 22, OUT0 = -6; // the grid: GW x GH cells inside; a parking strip outside the west door (cols OUT0..-1, rows 8..12)
const RAD = 0.34, RUN = 4.3, SNEAK = 1.9, LAMP = 3.0, FREE_R = 1.25, FREE_T = 1.3, BONK_R = 1.35, KO_T = 9, INV_T = 1.8;
const WRIG_N = 20, WRIG_LOSE = 0.05, WATCH_R = 2.6; // zip-tied: about twenty taps of WRIGGLE get you loose alone (it slips back slowly), but not while an awake goon stands within WATCH_R
const G_RANGE = 6.2, G_HALF = 0.56, G_V = 1.7, G_RATE = 1.15, LOOK_T = 1.1, GRAB_T = 1.3;
const CAM_RANGE = 10, CAM_HALF = 0.62, SPOT_T = 6, SPOT_CD = 2.5, PASS_R = 6;
const H_V = 3.1, UNTIE_T = 2.4, WALL_H = 2.2, MAP_WALL = 0.42, CH_S = 1.15;
const ROOMS = [
  { k: 'arcade', name: 'ARCADE', c0: 1, r0: 1, c1: 11, r1: 7, spot: [11, 1], floor: '#1a1f3a' },
  { k: 'ballpit', name: 'BALL PIT', c0: 13, r0: 1, c1: 22, r1: 7, spot: [22, 1], floor: '#1c2a30' },
  { k: 'party', name: 'PARTY ROOM', c0: 24, r0: 1, c1: 34, r1: 7, spot: [34, 7], floor: '#2a1c30' },
  { k: 'prize', name: 'PRIZE COUNTER', c0: 1, r0: 13, c1: 8, r1: 20, spot: [1, 17], floor: '#2a2618' },
  { k: 'kitchen', name: 'PIZZA KITCHEN', c0: 10, r0: 13, c1: 18, r1: 20, spot: [18, 17], floor: '#262626' },
  { k: 'office', name: "MANAGER'S OFFICE", c0: 20, r0: 13, c1: 26, r1: 20, spot: [24, 17], floor: '#2a2220' },
  { k: 'mascot', name: 'MASCOT CLOSET', c0: 28, r0: 13, c1: 34, r1: 20, spot: [34, 17], floor: '#1e2a1e' },
];
// goon beats, in cells; the first ones are always used, more goons for a bigger crew
const ROUTES = [
  [[2, 10], [33, 10]], // the corridor
  [[11, 14], [17, 14], [17, 20], [11, 20]], // kitchen
  [[25, 2], [33, 2], [33, 6], [25, 6]], // party room
  [[3, 3], [9, 3], [9, 6], [3, 6]], // arcade
  [[2, 14], [7, 14], [7, 20], [2, 20]], // prize counter
  [[21, 14], [25, 14], [25, 20], [21, 20]], // office
  [[14, 2], [21, 2], [21, 6], [14, 6]], // ball pit
  [[29, 14], [33, 14], [33, 20], [29, 20]], // mascot closet
];
const SAY = {
  demand: [
    'I want a helicopter. A small one. A toy one is fine.',
    'Nobody leaves until somebody fixes the claw machine.',
    'I want ten thousand dollars. In prize tickets.',
    'Gary is fine. Gary is eating the pizza he was delivering.',
    'Do NOT come through the ball pit. Nobody has cleaned it since 2004.',
    'I want my mom to call me. Not like that. Nicely.',
    'If anybody sings happy birthday, the deal is off.',
    'I can hear you breathing on this channel, Kevin.',
    'Gary says the pizza is cold. Gary says that is on you.',
  ],
  clue: [
    r => `Gary is fine. He is in the ${r} and he is VERY comfortable.`,
    r => `Stop asking. He is in the ${r}. Was that a clue? That was not a clue.`,
    r => `Me and Gary are NOT in the ${r}. Gary, stop telling them we are in the ${r}.`,
    r => `Gary would like you to know the ${r} smells like feet.`,
  ],
  caught: n => [`${n} GOT ZIP-TIED`, `${n} IS TIED UP`, `GOONS GOT ${n}`, `${n}: CAUGHT`],
  free: (a, b) => [`${a} CUT ${b} LOOSE`, `${b} IS FREE (THANKS ${a})`],
  bonk: n => [`${n} BONKED A GOON`, `BONK! (${n})`, `${n}: NIGHT NIGHT, GOON`],
};
const IDLE = { x: 0, y: 0, pressed: () => false };
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };
const wx = c => c - GW / 2 + 0.5, wz = r => r - GH / 2 + 0.5;

// the building, in cells: '#' wall, '.' floor, 'o' furniture (blocks feet, not eyes)
export function makeGrid() {
  const g = Array.from({ length: GH }, () => Array(GW).fill('#'));
  const rect = (c0, r0, c1, r1, ch) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch; };
  for (const R of ROOMS) rect(R.c0, R.r0, R.c1, R.r1, '.');
  rect(1, 9, 34, 11, '.'); rect(0, 9, 0, 11, '.'); // the corridor and the west door
  for (const [c, r] of [[5, 8], [6, 8], [17, 8], [18, 8], [29, 8], [30, 8], [12, 3], [12, 4], [23, 5], [23, 6], [4, 12], [5, 12], [14, 12], [15, 12], [22, 12], [23, 12], [31, 12], [32, 12], [9, 16], [9, 17], [19, 18], [19, 19], [27, 14], [27, 15]]) g[r][c] = '.';
  for (const c of [2, 4, 6, 8, 10]) g[1][c] = 'o'; // arcade cabinets on the back wall
  rect(5, 4, 7, 5, 'o'); rect(16, 3, 19, 5, 'o'); rect(27, 4, 31, 4, 'o'); // a row of cabinets, the ball pit, the party table
  rect(3, 18, 6, 18, 'o'); rect(13, 16, 15, 17, 'o'); rect(22, 16, 23, 16, 'o'); rect(22, 18, 23, 18, 'o'); rect(30, 17, 32, 17, 'o');
  return g;
}

export default {
  id: 'hostage', title: 'HOSTAGE', color: '#4FD1FF', phoneBg: '#04101A', music: 'heist', musicVol: 0.4,
  tagline: 'Big Ronnie has Gary the pizza guy. Whoever has the radio is the helmet cam.',
  tags: ['Top-down + helmet cam', 'Co-op rescue', '3 minutes'],
  story: 'Gary went to deliver a large pepperoni to the closed-down MEGA FUN BARN at two in the morning, and Big Ronnie and his goons kept him. Ronnie\'s demands keep getting worse. Nobody else is coming, so it\'s you lot: sneak in, find Gary, untie him and get him to the van. One of you has the radio and a camera taped to your helmet. That camera is the only thing that can see down the dark halls.',
  how: ['The map only shows what your crew can see. The RADIO holder is the HELMET CAM, the window on the right: it sees much further.', 'Radio holder: SPOT puts every goon the cam sees on the map for a few seconds. PASS throws the radio to the nearest friend.', 'Goons\' flashlights catch you if you stand in them too long. Push the stick only halfway to SNEAK. BONK a goon from behind to knock him out.', 'Zip-tied? A friend cuts you loose in a second, or tap WRIGGLE fast to get out by yourself (not while a goon stands over you).', 'Ronnie lets slip where Gary is. Only the radio holder\'s phone shows the room. Untie Gary, and he follows the nearest friend out to the van.'],
  phone: 'Stick moves (halfway = sneak). BONK knocks out a goon. Zip-tied: WRIGGLE. Radio holder: SPOT and PASS. Read out what Ronnie says.',
  drinks: 'Every time you get zip-tied is a sip (3 at most). If Gary doesn\'t make it out, everyone drinks 2.',
  wins: 'Most points: 3 for walking Gary to the van, 2 for untying him, 1 for every friend freed, goon bonked and goon spotted.',

  create(ctx) {
    const { players, hud, renderer } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const LIMIT = Math.max(20, ctx.opt('hgt', 180)), INTRO = TEST ? 1 : 5;
    const NG = clamp(ctx.opt('hggoons', n <= 2 ? 4 : n <= 4 ? 5 : n <= 6 ? 6 : 7), 0, ROUTES.length);
    const ROOM = ROOMS[clamp(ctx.opt('hgroom', [0, 1, 2, 4, 5, 6][Math.floor(rnd() * 6)]), 0, ROOMS.length - 1)]; // never the prize counter: it's next to the van
    const grid = makeGrid();
    const wall = (c, r) => c < 0 ? !(c >= OUT0 && r >= 8 && r <= 12) : c >= GW || r < 0 || r >= GH || grid[r][c] === '#';
    const blocked = (c, r) => wall(c, r) || (c >= 0 && c < GW && r >= 0 && r < GH && grid[r][c] === 'o');
    const cellOf = (x, z) => [Math.floor(x + GW / 2), Math.floor(z + GH / 2)];
    const los = (ax, az, bx, bz) => { const d = Math.hypot(bx - ax, bz - az), k = Math.ceil(d / 0.2); for (let i = 1; i < k; i++) { const t = i / k, [c, r] = cellOf(ax + (bx - ax) * t, az + (bz - az) * t); if (wall(c, r)) return false; } return true; };
    const rayLen = (x, z, a, max) => { const dx = Math.sin(a), dz = Math.cos(a); for (let s = 0.2; s < max; s += 0.2) { const [c, r] = cellOf(x + dx * s, z + dz * s); if (wall(c, r)) return s; } return max; };
    const roomAt = (x, z) => { const [c, r] = cellOf(x, z); return ROOMS.find(R => c >= R.c0 && c <= R.c1 && r >= R.r0 && r <= R.r1) || null; };

    // ----- path fields for bots and Gary: BFS from a target cell over the whole grid plus the parking strip -----
    const EW = GW - OUT0, idx = (c, r) => r * EW + (c - OUT0), FIELDS = new Map();
    const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const field = (tc, tr) => {
      const key = tc + ',' + tr; let f = FIELDS.get(key); if (f) return f;
      f = new Int16Array(EW * GH).fill(-1); const q = [[tc, tr]]; if (tc < OUT0 || tc >= GW || tr < 0 || tr >= GH) { FIELDS.set(key, f); return f; } f[idx(tc, tr)] = 0;
      for (let h = 0; h < q.length; h++) { const [c, r] = q[h], d = f[idx(c, r)]; for (const [dc, dr] of N8) { const c2 = c + dc, r2 = r + dr; if (c2 < OUT0 || c2 >= GW || r2 < 0 || r2 >= GH || blocked(c2, r2) || f[idx(c2, r2)] >= 0) continue; if (dc && dr && (blocked(c + dc, r) || blocked(c, r + dr))) continue; f[idx(c2, r2)] = d + 1; q.push([c2, r2]); } }
      FIELDS.set(key, f); return f;
    };
    // where to step next on the way to (tx, tz): the centre of the best neighbour cell, or the target itself in its own cell
    const steer = (x, z, tx, tz) => {
      const [c, r] = cellOf(x, z), [tc, tr] = cellOf(tx, tz); if (c === tc && r === tr) return [tx, tz];
      const f = field(tc, tr); let best = null, bd = c >= OUT0 && c < GW && r >= 0 && r < GH && f[idx(c, r)] >= 0 ? f[idx(c, r)] : 1e9;
      for (const [dc, dr] of N8) { const c2 = c + dc, r2 = r + dr; if (c2 < OUT0 || c2 >= GW || r2 < 0 || r2 >= GH) continue; const v = f[idx(c2, r2)]; if (v < 0 || v >= bd) continue; if (dc && dr && (blocked(c + dc, r) || blocked(c, r + dr))) continue; bd = v; best = [c2, r2]; }
      return best ? [wx(best[0]), wz(best[1])] : [tx, tz];
    };

    // ----- the world: everything lives in `world`; the game's own scene is empty and draws the two views after itself -----
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03070d);
    const world = new THREE.Scene(); world.background = new THREE.Color(0x03070d);
    const camera = new THREE.PerspectiveCamera(28, 1, 1, 200), mapCam = new THREE.PerspectiveCamera(28, 1, 1, 200), pipCam = new THREE.PerspectiveCamera(74, 1.6, 0.05, 15);
    world.add(new THREE.HemisphereLight(0xb8d8ff, 0x101820, 1.35));
    const sun = new THREE.DirectionalLight(0xdfeaff, 0.8); sun.position.set(-8, 20, 10); world.add(sun);
    const darkFog = new THREE.Fog(0x070b12, 2.5, 15);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['hg-bonk', 'kenney-impact/impactPunch_heavy_002.ogg'], ['hg-zip', 'kenney-impact/impactSoft_medium_001.ogg'], ['hg-radio', 'kenney-scifi/computerNoise_002.ogg'], ['hg-win', 'kenney-jingles/jingles_SAX04.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.7) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);
    const flat = geo => { geo.rotateX(-PI / 2); return geo; };
    const basic = (color, op = 1, add = false) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }));
    let walls = null; // squashed to a low outline for the map, full height for the helmet cam
    const X0 = OUT0 - GW / 2 - 1.5, X1 = GW / 2 + 0.5, Z0 = -GH / 2 - 0.5, Z1 = GH / 2 + 0.5; // the map's edges in the world
    {
      // the floor: a blueprint. Rooms in their own tones, a grid, the names painted on
      const S = 26, Wd = X1 - X0, Hd = Z1 - Z0, c = document.createElement('canvas'); c.width = Math.round(Wd * S); c.height = Math.round(Hd * S); const x = c.getContext('2d');
      const X = v => (v - X0) * S, Z = v => (v - Z0) * S;
      x.fillStyle = '#0b1622'; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#151d24'; x.fillRect(X(wx(1) - 0.5), Z(wz(9) - 0.5), 34 * S, 3 * S); // the corridor carpet
      x.fillStyle = '#18202a'; x.fillRect(X(wx(OUT0) - 0.5), Z(wz(8) - 0.5), (-OUT0) * S, 5 * S); // the car park
      for (const R of ROOMS) { x.fillStyle = R.floor; x.fillRect(X(wx(R.c0) - 0.5), Z(wz(R.r0) - 0.5), (R.c1 - R.c0 + 1) * S, (R.r1 - R.r0 + 1) * S); }
      // the corridor's carpet pattern (the kind every fun centre has), arcade tiles
      for (let i = 0; i < 260; i++) { x.fillStyle = ['#ff6a2b33', '#4fd1ff2a', '#ffd23a2a', '#b07cff2a'][i % 4]; const px = X(wx(1 + rnd() * 33)), pz = Z(wz(9 + rnd() * 2.6) - 0.5); x.beginPath(); x.arc(px, pz, 2 + rnd() * 5, 0, PI * 2); x.fill(); }
      x.strokeStyle = '#4fd1ff18'; x.lineWidth = 1; for (let i = 0; i <= Wd; i++) { x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, c.height); x.stroke(); } for (let i = 0; i <= Hd; i++) { x.beginPath(); x.moveTo(0, i * S); x.lineTo(c.width, i * S); x.stroke(); }
      x.fillStyle = '#e8e8e2'; for (let k = 0; k < 4; k++) x.fillRect(X(wx(OUT0 + 1) + k * 1.3), Z(wz(8)), 4, 3.6 * S); // parking lines
      x.textAlign = 'center'; x.font = `900 ${0.62 * S}px Oxanium, sans-serif`; x.fillStyle = '#4fd1ff55';
      for (const R of ROOMS) x.fillText(R.name, X((wx(R.c0) + wx(R.c1)) / 2), Z(wz(R.r0) + 0.25));
      x.font = `900 ${0.5 * S}px Oxanium, sans-serif`; x.fillStyle = '#ffd23a66'; x.fillText('MEGA FUN BARN', X(0), Z(wz(10) + 0.2)); x.fillStyle = '#7cff6b66'; x.fillText('VAN', X(wx(OUT0) + 1.2), Z(wz(12) + 0.9));
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(Wd, Hd)), keep(new THREE.MeshLambertMaterial({ map: tx }))); g.rotation.x = -PI / 2; g.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2); world.add(g);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(200, 140)), keep(new THREE.MeshLambertMaterial({ color: 0x05090f }))); out.rotation.x = -PI / 2; out.position.y = -0.02; world.add(out);

      // walls (only the ones next to floor), furniture, the van: one baked mesh
      const wg = new THREE.Group(), b = new THREE.Group(), add = (...m) => b.add(...m), wallCol = 0x3a4a5c, capCol = 0x9fd8ee;
      for (let r = 0; r < GH; r++) for (let cc = 0; cc < GW; cc++) {
        if (grid[r][cc] !== '#') continue; if (!N8.some(([dc, dr]) => { const c2 = cc + dc, r2 = r + dr; return c2 >= 0 && c2 < GW && r2 >= 0 && r2 < GH && grid[r2][c2] !== '#'; }) && cc !== 0) continue;
        wg.add(P(new THREE.BoxGeometry(1, WALL_H, 1), wallCol, [wx(cc), WALL_H / 2, wz(r)]), P(new THREE.BoxGeometry(1, 0.04, 1), capCol, [wx(cc), WALL_H + 0.02, wz(r)]));
      }
      // arcade cabinets: a body, a glowing screen, a marquee
      const cab = (c, r, face) => { const x0 = wx(c), z0 = wz(r), col = [0xd83a3a, 0x3a6ad8, 0xe0b020, 0x30b060][(c + r) % 4]; add(P(new THREE.BoxGeometry(0.8, 1.7, 0.75), col, [x0, 0.85, z0]), P(new THREE.BoxGeometry(0.6, 0.45, 0.04), 0x9ffcff, [x0, 1.25, z0 + face * 0.38]), P(new THREE.BoxGeometry(0.8, 0.22, 0.8), 0xffe8a0, [x0, 1.75, z0])); };
      for (const c of [2, 4, 6, 8, 10]) cab(c, 1, 1); for (let c = 5; c <= 7; c++) { cab(c, 4, -1); cab(c, 5, 1); }
      // the ball pit: a padded rim and a heap of balls
      add(P(new THREE.BoxGeometry(4, 0.5, 3), 0x2a7ad8, [(wx(16) + wx(19)) / 2, 0.25, wz(4)]));
      { const bc = [0xff3d5a, 0xffd23a, 0x3fa0ff, 0x57d26b, 0xb07cff]; for (let i = 0; i < 90; i++) add(P(new THREE.SphereGeometry(0.15, 6, 4), bc[i % 5], [(wx(16) + wx(19)) / 2 + (rnd() - 0.5) * 3.6, 0.5 + rnd() * 0.12, wz(4) + (rnd() - 0.5) * 2.6])); }
      // the party table with hats, the prize counter with a giant bear, the kitchen island, desks, mascot racks
      add(P(new THREE.BoxGeometry(5, 0.7, 1), 0xe8e0d0, [(wx(27) + wx(31)) / 2, 0.35, wz(4)])); for (let k = 0; k < 5; k++) add(P(new THREE.ConeGeometry(0.16, 0.4, 8), [0xff3d5a, 0xffd23a, 0x3fa0ff, 0x57d26b, 0xb07cff][k], [wx(27 + k), 0.9, wz(4)]));
      add(P(new THREE.BoxGeometry(4, 1.0, 0.9), 0x6a8aa0, [(wx(3) + wx(6)) / 2, 0.5, wz(18)]), P(new THREE.BoxGeometry(4, 0.05, 0.9), 0xbfefff, [(wx(3) + wx(6)) / 2, 1.03, wz(18)]), P(new THREE.SphereGeometry(0.45, 10, 8), 0xc08850, [wx(3), 1.5, wz(18)]), P(new THREE.SphereGeometry(0.3, 10, 8), 0xc08850, [wx(3), 2.1, wz(18)]));
      add(P(new THREE.BoxGeometry(3, 0.95, 2), 0x9aa4ac, [wx(14), 0.47, (wz(16) + wz(17)) / 2]), P(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 14), 0xffc060, [wx(14), 1.0, (wz(16) + wz(17)) / 2]));
      for (const r of [16, 18]) add(P(new THREE.BoxGeometry(2, 0.75, 0.9), 0x7a5a3a, [(wx(22) + wx(23)) / 2, 0.38, wz(r)]), P(new THREE.BoxGeometry(0.5, 0.35, 0.05), 0x9ffcff, [(wx(22) + wx(23)) / 2, 0.95, wz(r)]));
      add(P(new THREE.BoxGeometry(3, 0.08, 0.5), 0x888888, [wx(31), 1.7, wz(17)])); for (let k = 0; k < 3; k++) add(P(new THREE.SphereGeometry(0.38, 12, 9), [0xff9a2b, 0xb07cff, 0x57d26b][k], [wx(30 + k), 1.2, wz(17)]), P(new THREE.SphereGeometry(0.08, 6, 4), 0xffffff, [wx(30 + k) - 0.12, 1.3, wz(17) + 0.34]), P(new THREE.SphereGeometry(0.08, 6, 4), 0xffffff, [wx(30 + k) + 0.12, 1.3, wz(17) + 0.34]));
      // the van: a minivan with RESCUE on it in marker (sort of)
      const vx = wx(OUT0) - 1.1, vz = wz(10);
      add(P(new THREE.BoxGeometry(1.8, 1.3, 3.6), 0xd8d4c8, [vx, 0.95, vz]), P(new THREE.BoxGeometry(1.7, 0.5, 1.2), 0x223040, [vx, 1.4, vz - 1.0]), P(new THREE.BoxGeometry(1.82, 0.12, 2.0), 0xff6a2b, [vx, 1.0, vz + 0.5]));
      for (const [a, c2] of [[-0.95, -1.1], [0.95, -1.1], [-0.95, 1.1], [0.95, 1.1]]) add(P(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 12), 0x161616, [vx + a, 0.35, vz + c2], { r: [0, 0, PI / 2] }));
      bake(b, [], { shadows: false }); world.add(b); bake(wg, [], { shadows: false }); world.add(wg); walls = wg;
    }

    // ----- moving things -----
    const Z0m = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    // lamp pools under the crew (what the map can see), and coloured rings
    const lamps = new THREE.InstancedMesh(keep(flat(new THREE.CircleGeometry(LAMP, 32))), basic(0xfff2c0, 0.09, true), n + 1); lamps.frustumCulled = false; lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(lamps);
    // flashlight cones, one merged mesh for the map (goons the crew can see) and one for the helmet cam (every goon)
    const SEG = 12, coneMesh = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, NG) * SEG * 9), 3)); const m = new THREE.Mesh(g, basic(0xfff0a0, 0.22, true)); m.frustumCulled = false; world.add(m); own.push(g); return m; };
    const coneMap = coneMesh(), conePip = coneMesh();
    const writeCones = (mesh, pick) => {
      const a = mesh.geometry.attributes.position.array; let k = 0;
      for (const g of goons) {
        if (!pick(g) || g.ko > 0) continue;
        let px = g.x, pz = g.z, first = true, lx = 0, lz = 0;
        for (let s = 0; s <= SEG; s++) {
          const an = g.h - G_HALF + (2 * G_HALF) * s / SEG, L = rayLen(g.x, g.z, an, G_RANGE), x = g.x + Math.sin(an) * L, z = g.z + Math.cos(an) * L;
          if (!first) { a[k++] = px; a[k++] = 0.05; a[k++] = pz; a[k++] = lx; a[k++] = 0.05; a[k++] = lz; a[k++] = x; a[k++] = 0.05; a[k++] = z; }
          first = false; lx = x; lz = z;
        }
      }
      a.fill(0, k); mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.setDrawRange(0, k / 3);
    };
    // goons: a hoodie, a ski mask with eye holes, a flashlight. One baked mesh each
    const goonGeo = k => {
      const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
      body.add(P(new THREE.CapsuleGeometry(0.3, 0.5, 4, 10), 0x1c1c22, [0, 0.62, 0], { s: [1.1, 1, 0.85] }), P(new THREE.SphereGeometry(0.26, 12, 9), 0x111114, [0, 1.3, 0]), P(new THREE.BoxGeometry(0.34, 0.09, 0.06), 0xf2e6d0, [0, 1.34, 0.23]), P(new THREE.SphereGeometry(0.045, 6, 4), 0x000000, [-0.08, 1.34, 0.27]), P(new THREE.SphereGeometry(0.045, 6, 4), 0x000000, [0.08, 1.34, 0.27]), P(new THREE.BoxGeometry(0.16, 0.05, 0.05), 0xd84040, [0, 1.2, 0.25]), P(new THREE.SphereGeometry(0.08, 8, 6), [0xff3d5a, 0xffd23a, 0x3fa0ff, 0x57d26b, 0xff6a2b, 0xb07cff, 0xffffff, 0xff6fb5][k % 8], [0, 1.58, 0]),
        P(new THREE.CapsuleGeometry(0.08, 0.4, 3, 6), 0x1c1c22, [0.34, 0.8, 0.2], { r: [PI / 2.4, 0, 0] }), P(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), 0x444444, [0.34, 0.78, 0.5], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 8), 0xfff6c0, [0.34, 0.78, 0.66], { r: [PI / 2, 0, 0] }),
        P(new THREE.CapsuleGeometry(0.1, 0.3, 3, 6), 0x2a2a30, [-0.13, 0.2, 0]), P(new THREE.CapsuleGeometry(0.1, 0.3, 3, 6), 0x2a2a30, [0.13, 0.2, 0]));
      bake(body, [], { shadows: false }); world.add(g); return { g, body };
    };
    // the helmet cam sees each flashlight as a beam of light in the dark
    const beamGeo = keep(new THREE.ConeGeometry(Math.tan(G_HALF) * G_RANGE * 0.7, G_RANGE * 0.7, 16, 1, true)); beamGeo.translate(0, -G_RANGE * 0.35, 0); beamGeo.rotateX(-PI / 2 + 0.12);
    const beamMat = basic(0xfff0a0, 0.13, true);
    const goons = ROUTES.slice(0, NG).map((rt, k) => {
      const pts = rt.map(([c, r]) => [wx(c), wz(r)]), m = goonGeo(k); m.g.scale.setScalar(CH_S * 0.95); const s = Math.floor(rnd() * pts.length);
      const tags = { q: keep(ctx.nameTag('?', '#FFD23A', { scale: 1.5 })), x: keep(ctx.nameTag('!', '#FF4A3D', { scale: 1.8 })), z: keep(ctx.nameTag('zZz', '#9FD8EE', { scale: 1.3 })) };
      for (const t of Object.values(tags)) { t.position.y = 2.1; t.visible = false; m.g.add(t); }
      const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(0.34, 0.78, 0.66); beam.visible = false; m.g.add(beam); m.beam = beam;
      return { k, pts, i: (s + 1) % pts.length, x: pts[s][0], z: pts[s][1], h: 0, st: 'patrol', t: 0, base: 0, ko: 0, grab: null, sus: new Map(), seenT: 0, tags, ...m, wob: rnd() * 6 };
    });
    // a coloured ring under every friend, a red one under every goon the map shows: one instanced mesh
    const rings = new THREE.InstancedMesh(keep(flat(new THREE.RingGeometry(0.4, 0.54, 24))), basic(0xffffff, 0.92), n + NG); rings.frustumCulled = false; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(rings);
    const RED = new THREE.Color('#FF4A3D'), _c = new THREE.Color();
    for (let k = 0; k < n + NG; k++) { rings.setMatrixAt(k, Z0m); rings.setColorAt(k, RED); }
    // Gary: a body of his own, a pizza box, a chair and ropes where he is tied
    const H = { x: wx(ROOM.spot[0]), z: wz(ROOM.spot[1]), h: 0, st: 'tied', untie: 0, lead: null, known: false, seenT: 0, sneak: false, vx: 0, vz: 0, grabs: 0 };
    H.ch = ctx.makeChar({ head: 0, arms: 0, legs: 0, color: 0 }, { shadows: false }); H.ch.root.scale.setScalar(CH_S * 0.95); world.add(H.ch.root);
    { const box = new THREE.Group(); box.add(P(new THREE.BoxGeometry(0.5, 0.08, 0.5), 0xf0e2c0, [0, 0, 0.1]), P(new THREE.BoxGeometry(0.2, 0.01, 0.2), 0xd83a3a, [0, 0.045, 0.1])); bake(box, [], { shadows: false }); H.ch.hold(box); }
    H.tag = keep(ctx.nameTag('GARY', '#FFD23A', { scale: 1.4 })); H.tag.position.y = H.ch.height + 0.5; H.ch.root.add(H.tag);
    H.help = keep(ctx.nameTag('HELP', '#FF4A3D', { scale: 1.1 })); H.help.position.y = H.ch.height + 0.95; H.ch.root.add(H.help);
    const chair = new THREE.Group(); chair.add(P(new THREE.BoxGeometry(0.6, 0.08, 0.6), 0x6a4a2a, [0, 0.45, 0]), P(new THREE.BoxGeometry(0.6, 0.7, 0.08), 0x6a4a2a, [0, 0.8, -0.28]), ...[[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].map(([a, c]) => P(new THREE.BoxGeometry(0.06, 0.45, 0.06), 0x4a3020, [a, 0.22, c])), P(new THREE.TorusGeometry(0.32, 0.04, 6, 18), 0xd8c890, [0, 0.75, 0], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.3, 0.04, 6, 18), 0xd8c890, [0, 0.95, 0], { r: [PI / 2, 0, 0] }));
    bake(chair, [], { shadows: false }); world.add(chair);
    // the radio: in someone's hand, or on the floor with a ring round it
    const radioGeo = () => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(0.16, 0.28, 0.1), 0x2a2f36, [0, 0, 0]), P(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 5), 0x111111, [0.05, 0.28, 0]), P(new THREE.BoxGeometry(0.1, 0.06, 0.02), 0x7cff6b, [0, 0.06, 0.06])); bake(g, [], { shadows: false }); return g; };
    const radioHand = radioGeo(), radioFloor = radioGeo(); radioFloor.rotation.x = -PI / 2; radioFloor.position.y = 0.06; radioFloor.visible = false; world.add(radioFloor);
    const radioRing = new THREE.Mesh(keep(flat(new THREE.RingGeometry(0.4, 0.5, 24))), basic(0x7cff6b, 0.9, true)); radioRing.position.y = 0.04; radioRing.visible = false; world.add(radioRing);
    const R = { holder: null, x: 0, z: 0, spotCd: 0, chatter: 0, line: 0, clues: 0, clueT: 0, alarm: false };

    // ----- the crew -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(CH_S); world.add(ch.root);
      const tag = keep(ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.4 })); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const help = keep(ctx.nameTag('HELP!', '#FF4A3D', { scale: 1.2 })); help.position.y = ch.height + 1.0; help.visible = false; ch.root.add(help);
      const ring = new THREE.Color(ctx.color(seat));
      const sx = wx(OUT0 + 1 + (i % 4)) + 0.3, sz = wz(9 + Math.floor(i / 4) * 2);
      return { i, seat, ch, tag, help, ring, x: sx, z: sz, h: PI / 2, vx: 0, vz: 0, down: false, rev: 0, wrig: 0, wriggles: 0, inv: 0, sneak: false, helpT: 0, warn: 0, caught: 0, frees: 0, bonks: 0, spots: 0, unties: 0, pts: 0, lastMsg: '', screenKey: '', botRooms: shuffle(ROOMS.map((_, k) => k), rnd), botT: rnd(), botSpot: 0 };
    });
    const standing = () => F.filter(f => !f.down);
    let T0 = 0, phase = 'intro', pt = INTRO, tR = 0, won = false, W = innerWidth, Hh = innerHeight, layout = null, shake = 0;

    // ----- the HUD: a tactical screen. The map on the left, the helmet cam and the radio on the right -----
    hud.innerHTML = `<div class="hg-scan"></div>
      <div class="hg-side"><div class="hg-title"><b>HOSTAGE</b><small>MEGA FUN BARN · 2:13 AM</small></div><div class="hg-clock"><small>PIZZA GETS COLD IN</small><b>3:00</b></div></div>
      <div class="hg-pip"><div class="hg-vig"></div><div class="hg-cam"><i></i><span>HELMET CAM</span></div><div class="hg-nosig">NO SIGNAL<small>somebody pick up the radio</small></div><div class="hg-cross"></div></div>
      <div class="hg-radio"><small>BIG RONNIE ON THE RADIO</small><p>…</p></div>
      <div class="hg-goal"></div><div class="hg-roster"></div><div class="hg-card"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { clock: $('.hg-clock b'), clockBox: $('.hg-clock'), side: $('.hg-side'), pip: $('.hg-pip'), cam: $('.hg-cam span'), nosig: $('.hg-nosig'), radio: $('.hg-radio'), radioP: $('.hg-radio p'), goal: $('.hg-goal'), roster: $('.hg-roster'), card: $('.hg-card') };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let cardT = 0; const card = (big, small, color) => { el.card.innerHTML = `<b style="color:${color || '#4FD1FF'}">${esc(big)}</b><small>${esc(small || '')}</small>`; el.card.className = 'hg-card on'; cardT = TEST ? 0.8 : 2.2; };
    let rosterKey = ''; const paintRoster = () => { const k = F.map(f => f.seat.name + f.down + (R.holder === f)).join(); if (k === rosterKey) return; rosterKey = k; el.roster.innerHTML = F.map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.down ? 'down' : ''}">${esc(f.seat.name)}<b>${f.down ? 'ZIP-TIED' : R.holder === f ? 'RADIO' : 'OK'}</b></span>`).join(''); };
    let goalKey = ''; const paintGoal = () => { const g = H.st === 'tied' ? (H.known ? 'UNTIE GARY' : 'FIND GARY') : H.st === 'free' ? 'WALK GARY TO THE VAN' : H.st === 'out' ? 'GARY IS OUT' : 'FIND GARY'; if (g !== goalKey) { goalKey = g; el.goal.textContent = g; } };
    const radioSay = (text, clue) => { el.radioP.innerHTML = esc(text).replace(/\[\[(.+?)\]\]/g, (_, r) => clue ? `<em>${'█'.repeat(Math.min(9, r.length))}</em>` : esc(r)); el.radio.classList.remove('pop'); void el.radio.offsetWidth; el.radio.classList.add('pop'); };
    // the right-hand column: the PiP's rectangle is worked out here and the CSS boxes follow it
    function place() {
      const mw = Math.round(W * 0.7), pad = Math.max(10, Math.round(W * 0.012)), pw = W - mw - pad * 2, ph = Math.round(pw * 0.66), top = Math.round(Hh * 0.17);
      layout = { mw, pip: [mw + pad, top, pw, ph] };
      Object.assign(el.pip.style, { left: layout.pip[0] + 'px', top: top + 'px', width: pw + 'px', height: ph + 'px' });
      Object.assign(el.side.style, { left: (mw + pad) + 'px', width: pw + 'px' });
      Object.assign(el.radio.style, { left: (mw + pad) + 'px', width: pw + 'px', top: (top + ph + pad) + 'px' });
      Object.assign(el.roster.style, { left: (mw + pad) + 'px', width: pw + 'px' });
      el.goal.style.width = mw + 'px';
      mapCam.aspect = mw / Hh; mapCam.updateProjectionMatrix(); pipCam.aspect = pw / ph; pipCam.updateProjectionMatrix();
      const tf = Math.tan(mapCam.fov * PI / 360), h = Math.max((Z1 - Z0) / 2 / tf * 1.06, (X1 - X0) / 2 / (tf * mapCam.aspect) * 1.04);
      mapCam.userData.h = h;
    }

    // ----- phones -----
    const phoneFor = f => {
      let key, ui;
      if (f.down) { key = 'down'; ui = { kind: 'stick', hint: 'ZIP-TIED: tap WRIGGLE fast, or a friend cuts you loose', buttons: [{ label: 'WRIGGLE', sub: 'not while a goon watches' }, { label: 'HELP!', sub: 'shout' }] }; }
      else if (R.holder === f) { const clue = R.clueT > 0; key = 'radio' + clue; ui = { kind: 'stick', hint: clue ? `RONNIE SAID GARY IS IN THE ${ROOM.name}. SAY IT OUT LOUD!` : 'You have the RADIO: you are the helmet cam', theme: { acc: '#7CFF6B' }, buttons: [{ label: 'SPOT', sub: 'mark what you see' }, { label: 'PASS', sub: 'radio to a friend' }] }; }
      else { key = 'run'; ui = { kind: 'stick', hint: 'Halfway on the stick = sneak', buttons: [{ label: 'BONK', sub: 'from behind' }] }; }
      if (key !== f.screenKey) { f.screenKey = key; ctx.screen(f.seat, ui); }
    };
    const status = (f, msg) => { if (msg !== f.lastMsg) { f.lastMsg = msg; ctx.status(f.seat, { msg }); } };
    const statusAll = () => {
      for (const f of F) {
        if (R.holder === f && R.clueT > 0) status(f, `RONNIE: GARY IS IN THE ${ROOM.name}. SAY IT OUT LOUD!`);
        else status(f, f.down ? 'ZIP-TIED · WRIGGLE, or wait for a friend' : R.holder === f ? 'RADIO · you are the helmet cam' : H.st === 'free' && H.lead === f ? 'GARY IS FOLLOWING YOU · get to the van' : `${goalKey || 'FIND GARY'} · ${Math.max(0, Math.ceil(LIMIT - tR))}s`);
      }
    };

    // ----- the radio -----
    function giveRadio(f) {
      if (R.holder) R.holder.ch.hold(null);
      R.holder = f || null; radioFloor.visible = radioRing.visible = !f;
      if (f) { f.ch.hold(radioHand); el.cam.textContent = `HELMET CAM · ${f.seat.name}`; ctx.vibrate(f.seat, 150); }
      el.nosig.classList.toggle('on', !f); el.pip.classList.toggle('dead', !f);
      for (const o of F) phoneFor(o); paintRoster();
    }
    function dropRadio(f) { R.x = f.x; R.z = f.z; radioFloor.position.set(f.x, 0.06, f.z); radioRing.position.set(f.x, 0.04, f.z); giveRadio(null); card('RADIO DOWN', 'somebody grab it', '#7CFF6B'); }
    function pass() {
      const f = R.holder; if (!f) return false;
      const to = standing().filter(o => o !== f).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
      if (!to || Math.hypot(to.x - f.x, to.z - f.z) > PASS_R) { ctx.tone({ type: 'square', f0: 200, f1: 150, dur: 0.1, vol: 0.05 }); return false; }
      giveRadio(to); snd('hg-radio', 'ding', 0.5); ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.12, vol: 0.06 }); return true;
    }
    // what the helmet cam sees: inside its cone, in range, with nothing solid in between
    const camSees = (x, z) => { const f = R.holder; if (!f) return false; const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d > CAM_RANGE || d < 0.01) return d < 0.01; if (Math.abs(wrap(Math.atan2(dx, dz) - f.h)) > CAM_HALF) return false; return los(f.x, f.z, x, z); };
    function spot() {
      const f = R.holder; if (!f || R.spotCd > 0 || phase !== 'sneak') return 0;
      R.spotCd = SPOT_CD; let k = 0;
      for (const g of goons) if (camSees(g.x, g.z + 0.001)) { if (g.seenT <= 0) k++; g.seenT = SPOT_T; }
      if (camSees(H.x, H.z + 0.001) && !H.known) { H.known = true; k += 2; card('GARY FOUND', `${f.seat.name} spotted him in the ${roomAt(H.x, H.z)?.name || 'dark'}`, '#FFD23A'); }
      f.spots += k; f.pts += Math.min(3, k);
      ctx.tone({ type: 'sine', f0: 1200, f1: 1600, dur: 0.08, vol: 0.06 }); el.pip.classList.remove('flash'); void el.pip.offsetWidth; el.pip.classList.add('flash');
      return k;
    }

    // ----- getting caught, freed, bonking -----
    function catchCrew(f, g) {
      f.down = true; f.rev = 0; f.caught++; f.pts = Math.max(0, f.pts - 1); f.vx = f.vz = 0; f.ch.st.move = 'sit';
      if (g) { g.st = 'grab'; g.t = GRAB_T; g.seenT = Math.max(g.seenT, 3); }
      if (R.holder === f) dropRadio(f);
      shake = 0.3; ctx.vibrate(f.seat, 500); snd('hg-zip', 'thud', 0.9); card('ZIP-TIED', pickOf(SAY.caught(f.seat.name)), ctx.color(f.seat)); f.screenKey = ''; f.wrig = 0; phoneFor(f); paintRoster();
      // (the goons getting everyone used to end it on the spot; now everyone can still wriggle out, and only the clock ends a rescue)
    }
    function looseF(f) { f.down = false; f.rev = 0; f.wrig = 0; f.inv = INV_T; f.ch.st.move = 'stand'; ctx.vibrate(f.seat, 200); ctx.tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.3, vol: 0.08 }); phoneFor(f); paintRoster(); }
    function catchGary(g) {
      H.st = 'tied'; H.untie = 0; H.lead = null; H.grabs++; chair.position.set(H.x, 0, H.z); chair.visible = true; g.st = 'grab'; g.t = GRAB_T; g.seenT = Math.max(g.seenT, 3);
      card('GARY GOT GRABBED', 'tie him loose again', '#FF4A3D'); snd('hg-zip', 'thud', 0.9);
    }
    function bonk(f) {
      let best = null, bd = BONK_R; for (const g of goons) { if (g.ko > 0) continue; const d = Math.hypot(g.x - f.x, g.z - f.z); if (d < bd) { bd = d; best = g; } }
      if (!best) { ctx.tone({ type: 'triangle', f0: 300, f1: 220, dur: 0.08, vol: 0.04 }); f.ch.st.squash = 0.4; return false; }
      best.ko = KO_T; best.st = 'ko'; best.sus.clear(); if (best.grab) best.grab = null; best.seenT = Math.max(best.seenT, 2.5);
      f.bonks++; f.pts++; shake = 0.25; snd('hg-bonk', 'thud', 1); ctx.tone({ type: 'square', f0: 180, f1: 60, dur: 0.18, vol: 0.1 }); card('BONK', pickOf(SAY.bonk(f.seat.name)), ctx.color(f.seat));
      return true;
    }
    function end(ok, why) {
      if (phase === 'over') return;
      phase = 'over'; won = ok; pt = TEST ? 1.5 : 5;
      for (const f of F) { if (!ok) f.take = Math.min(5, Math.min(3, f.caught) + 2); else f.take = Math.min(3, f.caught); f.ch.st.move = ok ? (f.down ? 'sit' : 'cheer') : f.down ? 'sit' : 'sulk'; }
      if (ok) { H.st = 'out'; H.ch.st.move = 'cheer'; snd('hg-win', 'ding', 0.8); }
      ctx.banner(ok ? 'GARY IS SAFE' : 'RONNIE KEEPS GARY', ok ? '"...you guys didn\'t tip." — Gary' : why, pt);
      radioSay(ok ? 'Fine. FINE. Keep Gary. I never liked Gary. ...Can I at least keep the pizza?' : 'Gary lives here now. Gary is my best friend. Isn\'t that right, Gary? Gary?', false);
      el.card.innerHTML = `<b>CREW SCORES</b>${[...F].sort((a, b) => b.pts - a.pts).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${f.pts}</em></p>`).join('')}`; el.card.className = 'hg-card on board'; cardT = pt;
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: ok ? 'Gary is out' : 'Gary is still in there', body: `${f.caught ? `Zip-tied ${f.caught}×. ` : ''}Drink ${f.take}.` });
    }
    function finish() {
      const best = Math.max(...F.map(f => f.pts)), top = won ? F.filter(f => f.pts === best) : [];
      G.results = F.map(f => ({ id: f.seat.uid, take: f.take, give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.unties ? 'untied Gary' : '', f.frees ? `freed ${f.frees}` : '', f.bonks ? `bonked ${f.bonks}` : '', f.spots ? `spotted ${f.spots}` : '', f.caught ? `zip-tied ${f.caught}×` : ''].filter(Boolean).join(' · ') || 'stayed in the shadows' }));
      G.headline = won ? `${top.map(f => f.seat.name).join(' & ')} got Gary out` : 'Big Ronnie keeps Gary (and the pizza)';
      G.done = true;
    }

    // ----- goons -----
    function stepGoons(dt) {
      const targets = [...standing().filter(f => f.inv <= 0)]; if (H.st === 'free') targets.push(H);
      for (const g of goons) {
        g.seenT = Math.max(0, g.seenT - dt);
        if (g.ko > 0) { g.ko -= dt; if (g.ko <= 0) { g.st = 'look'; g.t = LOOK_T * 1.5; g.base = g.h; } continue; }
        if (g.st === 'grab') { g.t -= dt; if (g.t <= 0) { g.st = 'look'; g.t = LOOK_T; g.base = g.h; } continue; }
        // eyes first: who is in the beam, and for how long
        let top = null, topV = 0;
        for (const t of targets) {
          const dx = t.x - g.x, dz = t.z - g.z, d = Math.hypot(dx, dz); let v = g.sus.get(t) || 0, seen = false;
          if (d < G_RANGE && (d < 0.8 || Math.abs(wrap(Math.atan2(dx, dz) - g.h)) < G_HALF) && los(g.x, g.z, t.x, t.z)) {
            const moving = Math.hypot(t.vx, t.vz) > 0.3; seen = true;
            v += dt * G_RATE * (t.sneak ? 0.45 : 1) * (moving ? 1 : 0.6) * (1 + 1.7 * (1 - d / G_RANGE));
          }
          if (!seen) v -= dt * 0.45;
          if (v <= 0) { g.sus.delete(t); continue; } g.sus.set(t, v);
          if (v > topV) { topV = v; top = t; }
        }
        if (top && topV >= 1) { g.sus.delete(top); if (top === H) catchGary(g); else catchCrew(top, g); continue; }
        if (top && topV > 0.3) { // something is there: stop and stare at it
          const want = Math.atan2(top.x - g.x, top.z - g.z); g.h += clamp(wrap(want - g.h), -3 * dt, 3 * dt); g.stare = true; continue;
        }
        g.stare = false;
        if (G.hold) continue;
        if (g.st === 'look') { g.t -= dt; g.h = g.base + Math.sin((LOOK_T - g.t) / LOOK_T * PI * 2) * 0.9; if (g.t <= 0) g.st = 'patrol'; continue; }
        const [tx, tz] = g.pts[g.i], dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
        if (d < 0.08) { g.x = tx; g.z = tz; g.i = (g.i + 1) % g.pts.length; g.st = 'look'; g.t = LOOK_T * (R.alarm ? 0.5 : 1); g.base = g.h; continue; }
        const want = Math.atan2(dx, dz), dh = wrap(want - g.h); g.h += clamp(dh, -4 * dt, 4 * dt);
        if (Math.abs(dh) < 0.6) { const s = Math.min(d, G_V * (R.alarm ? 1.45 : 1) * dt); g.x += dx / d * s; g.z += dz / d * s; }
      }
    }

    // ----- moving people -----
    function circleOut(o, r) {
      for (let it = 0; it < 2; it++) {
        const [c0, r0] = cellOf(o.x, o.z);
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const c = c0 + dc, rr = r0 + dr; if (!blocked(c, rr)) continue;
          const bx0 = wx(c) - 0.5, bz0 = wz(rr) - 0.5, px = clamp(o.x, bx0, bx0 + 1), pz = clamp(o.z, bz0, bz0 + 1), dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz);
          if (d < r) { if (d > 1e-5) { o.x = px + dx / d * r; o.z = pz + dz / d * r; } else { o.x = wx(c0); o.z = wz(r0); } }
        }
      }
    }
    // bots: go to Gary if they know where he is, free friends, else search rooms; back off when a beam is on them
    function botMove(f) {
      let tx = null, tz = null, press = false, sneak = false;
      let fear = null, fv = 0; for (const g of goons) { const v = g.sus.get(f) || 0; if (v > fv) { fv = v; fear = g; } }
      if (fear && fv > 0.12) { const dx = f.x - fear.x, dz = f.z - fear.z, d = Math.hypot(dx, dz) || 1; const s = steer(f.x, f.z, f.x + dx / d * 3, f.z + dz / d * 3); return { x: (s[0] - f.x), y: -(s[1] - f.z), press: false, sneak: false, norm: true }; }
      const knowG = H.known || R.clues > 0 && f.botT > 0.3;
      const downF = F.filter(o => o.down && o !== f).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
      if (H.st === 'free' && H.lead === f) { tx = wx(OUT0 + 1); tz = wz(10); }
      else if (downF && Math.hypot(downF.x - f.x, downF.z - f.z) < 9) { tx = downF.x + 0.6; tz = downF.z; }
      else if (H.st === 'tied' && knowG) { tx = H.x; tz = H.z; }
      else if (H.st === 'free') { tx = H.x; tz = H.z; }
      else { while (f.botRooms.length && roomAt(f.x, f.z) === ROOMS[f.botRooms[0]] && Math.hypot(f.x - wx((ROOMS[f.botRooms[0]].c0 + ROOMS[f.botRooms[0]].c1) / 2), f.z - wz((ROOMS[f.botRooms[0]].r0 + ROOMS[f.botRooms[0]].r1) / 2)) < 2) f.botRooms.push(f.botRooms.shift()); const Rm = ROOMS[f.botRooms[0]]; tx = wx(Math.round((Rm.c0 + Rm.c1) / 2)); tz = wz(Math.round((Rm.r0 + Rm.r1) / 2)); if (blocked(...cellOf(tx, tz))) { tx = wx(Rm.spot[0]); tz = wz(Rm.spot[1]); } }
      for (const g of goons) if (g.ko <= 0 && Math.hypot(g.x - f.x, g.z - f.z) < BONK_R * 0.9 && Math.abs(wrap(Math.atan2(f.x - g.x, f.z - g.z) - g.h)) > 1.6) press = true;
      sneak = goons.some(g => g.ko <= 0 && Math.hypot(g.x - f.x, g.z - f.z) < 5);
      if (Math.hypot(tx - f.x, tz - f.z) < 0.5) return { x: 0, y: 0, press, sneak };
      const s = steer(f.x, f.z, tx, tz); return { x: s[0] - f.x, y: -(s[1] - f.z), press, sneak, norm: true };
    }
    function moveCrew(dt, hunting) {
      for (const f of F) {
        const k = f.seat.bot && G.botsOff ? IDLE : ctx.ctl(f.seat), bot = f.seat.bot && hunting && !G.botsOff ? botMove(f) : null;
        let sx = bot ? bot.x : k.x, sy = bot ? bot.y : k.y; const press = bot ? (f.down ? Math.random() < dt * 4 : bot.press) : k.pressed(0), press2 = bot ? false : k.pressed(1); // (a zip-tied bot wriggles about four times a second)
        if (bot && bot.norm) { const m = Math.hypot(sx, sy) || 1; sx /= m; sy /= m; if (bot.sneak) { sx *= 0.5; sy *= 0.5; } }
        f.inv = Math.max(0, f.inv - dt); f.helpT -= dt;
        if (!hunting) { f.vx = f.vz = 0; continue; }
        if (f.down) {
          if (press2 && f.helpT <= 0) { f.helpT = 1.5; ctx.tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.15, vol: 0.06 }); }
          f.wrig = Math.max(0, f.wrig - dt * WRIG_LOSE); // (slips back before this frame's tap, or a full bar would never reach 1)
          if (press) { // WRIGGLE: a tap works the zip-ties loose, unless a goon is standing right there
            if (goons.some(g => g.ko <= 0 && Math.hypot(g.x - f.x, g.z - f.z) < WATCH_R)) { if (f.helpT <= 0.9) { ctx.tone({ type: 'square', f0: 160, f1: 120, dur: 0.07, vol: 0.04 }); f.helpT = Math.max(f.helpT, 0.9); } }
            else { f.wrig = Math.min(1, f.wrig + 1 / WRIG_N); f.ch.st.squash = 0.3; ctx.tone({ type: 'triangle', f0: 240 + f.wrig * 500, f1: 300 + f.wrig * 500, dur: 0.05, vol: 0.035 }); }
          }
          if (f.wrig >= 1) { looseF(f); f.wriggles++; card('LOOSE', `${f.seat.name} wriggled out of the zip-ties`, ctx.color(f.seat)); continue; }
          const helper = standing().find(o => Math.hypot(o.x - f.x, o.z - f.z) < FREE_R);
          if (helper) f.rev += dt; else f.rev = Math.max(0, f.rev - dt * 0.5);
          if (f.rev >= FREE_T) { looseF(f); helper.frees++; helper.pts++; card('FREE', pickOf(SAY.free(helper.seat.name, f.seat.name)), ctx.color(f.seat)); }
          continue;
        }
        const m = Math.min(1, Math.hypot(sx, sy)); f.sneak = m > 0.1 && m < 0.62;
        const sp = f.sneak ? SNEAK : RUN * Math.min(1, m * 1.15);
        if (m > 0.1) { f.vx += (sx / m * sp - f.vx) * Math.min(1, dt * 12); f.vz += (-sy / m * sp - f.vz) * Math.min(1, dt * 12); f.h += clamp(wrap(Math.atan2(sx, -sy) - f.h), -9 * dt, 9 * dt); }
        else { f.vx *= Math.max(0, 1 - dt * 14); f.vz *= Math.max(0, 1 - dt * 14); }
        f.x += f.vx * dt; f.z += f.vz * dt;
        f.ch.st.move = m > 0.1 ? (f.sneak ? 'duck' : 'run') : 'stand'; f.ch.st.rate = f.sneak ? 7 : 13;
        if (R.holder === f) { if (press) spot(); if (press2) pass(); if (bot && (f.botSpot -= dt) <= 0) { f.botSpot = 2.5; if (goons.some(g => camSees(g.x, g.z)) || camSees(H.x, H.z)) spot(); } }
        else if (press) bonk(f);
        if (!R.holder && Math.hypot(R.x - f.x, R.z - f.z) < 0.9) { giveRadio(f); card('GOT THE RADIO', f.seat.name, '#7CFF6B'); }
      }
      // crew push each other apart
      const live = standing();
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      for (const f of F) circleOut(f, RAD);
    }
    function stepGary(dt, hunting) {
      if (!hunting) return;
      // anyone with a lamp on him (or the cam's SPOT) knows where he is
      if (!H.known && H.st === 'tied' && standing().some(f => Math.hypot(f.x - H.x, f.z - H.z) < LAMP && los(f.x, f.z, H.x, H.z))) { H.known = true; card('GARY FOUND', `in the ${roomAt(H.x, H.z)?.name || 'dark'}`, '#FFD23A'); }
      if (H.st === 'tied') {
        const near = standing().filter(f => Math.hypot(f.x - H.x, f.z - H.z) < FREE_R + 0.2);
        if (near.length) { H.known = true; H.untie += dt * (1 + 0.5 * (near.length - 1)); } else H.untie = Math.max(0, H.untie - dt * 0.3);
        if (H.untie >= UNTIE_T) { H.st = 'free'; H.untie = 0; chair.visible = false; for (const f of near) { f.unties++; f.pts += 2; } card('GARY IS LOOSE', 'he follows the nearest friend · get him to the van', '#FFD23A'); if (!R.alarm) { R.alarm = true; radioSay('Hey. HEY. Where is Gary? Boys! Somebody took my hostage! That is MY hostage!', false); R.chatter = TEST ? 6 : 14; hud.classList.add('hg-hunt'); } ctx.tone({ type: 'sine', f0: 300, f1: 900, dur: 0.4, vol: 0.08 }); }
        H.vx = H.vz = 0; return;
      }
      if (H.st !== 'free') return;
      // follow the nearest friend who is standing (the leader keeps him while close)
      if (!H.lead || H.lead.down || Math.hypot(H.lead.x - H.x, H.lead.z - H.z) > 6) { H.lead = standing().filter(f => Math.hypot(f.x - H.x, f.z - H.z) < 5).sort((a, b) => Math.hypot(a.x - H.x, a.z - H.z) - Math.hypot(b.x - H.x, b.z - H.z))[0] || null; }
      const L = H.lead; let mx = 0, mz = 0;
      if (L && Math.hypot(L.x - H.x, L.z - H.z) > 1.0) { const [sx, sz] = steer(H.x, H.z, L.x, L.z), dx = sx - H.x, dz = sz - H.z, d = Math.hypot(dx, dz) || 1; const sp = L.sneak ? SNEAK : H_V; mx = dx / d * sp; mz = dz / d * sp; H.sneak = L.sneak; }
      H.vx += (mx - H.vx) * Math.min(1, dt * 10); H.vz += (mz - H.vz) * Math.min(1, dt * 10);
      H.x += H.vx * dt; H.z += H.vz * dt; circleOut(H, RAD * 0.9);
      if (Math.hypot(H.vx, H.vz) > 0.2) H.h = Math.atan2(H.vx, H.vz);
      if (H.x < wx(OUT0 + 3)) { const lead = H.lead; if (lead) { lead.pts += 3; } end(true, ''); }
    }

    // ----- drawing: the map on the left, the helmet cam on the right -----
    const seenMap = o => o.seenT > 0 || standing().some(f => Math.hypot(f.x - o.x, f.z - o.z) < LAMP && los(f.x, f.z, o.x, o.z));
    let mapSeen = [];
    function drawViews(r) {
      if (!layout) return;
      const ac = r.autoClear, ar = r.info.autoReset, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.autoClear = false; r.info.autoReset = false; r.setScissorTest(true);
      // the map: only what the crew can see
      const mw = layout.mw;
      goons.forEach((g, k) => { g.g.visible = mapSeen[k]; }); H.ch.root.visible = H.known || H.st !== 'tied' || seenMap(H); chair.visible = H.st === 'tied' && H.ch.root.visible;
      coneMap.visible = true; conePip.visible = false; world.fog = null; walls.scale.y = MAP_WALL;
      r.setViewport(0, 0, mw, Hh); r.setScissor(0, 0, mw, Hh); r.render(world, mapCam);
      // the helmet cam: everything, in the dark
      const f = R.holder, [px, py, pw, ph] = layout.pip;
      if (f) {
        goons.forEach(g => { g.g.visible = true; }); H.ch.root.visible = true; chair.visible = H.st === 'tied'; coneMap.visible = false; conePip.visible = true; world.fog = darkFog; for (const g of goons) g.beam.visible = g.ko <= 0;
        for (const o of F) { o.tag.visible = false; o.help.visible = false; } f.ch.root.visible = false; lamps.visible = false; walls.scale.y = 1; rings.visible = false;
        const tagsWas = goons.map(g => [g.tags.q.visible, g.tags.x.visible, g.tags.z.visible]); for (const g of goons) g.tags.q.visible = g.tags.x.visible = g.tags.z.visible = false; const gt = [H.tag.visible, H.help.visible]; H.tag.visible = H.help.visible = false;
        r.setViewport(px, Hh - py - ph, pw, ph); r.setScissor(px, Hh - py - ph, pw, ph); r.setClearColor(0x020408, 1); r.clear(); r.render(world, pipCam);
        for (const o of F) { o.tag.visible = true; o.ch.root.visible = true; } rings.visible = true; lamps.visible = true; world.fog = null; for (const g of goons) g.beam.visible = false;
        goons.forEach((g, k) => { [g.tags.q.visible, g.tags.x.visible, g.tags.z.visible] = tagsWas[k]; }); [H.tag.visible, H.help.visible] = gt;
      }
      r.setScissorTest(false); r.setViewport(0, 0, W, Hh); r.autoClear = ac; r.info.autoReset = ar; r.setClearColor(cc, ca);
    }
    scene.onAfterRender = r => { try { drawViews(r); } catch (e) { console.warn('[hostage] draw', e); } };

    function stepCams(dt) {
      const h = mapCam.userData.h || 40, sx = shake > 0 ? (Math.random() - 0.5) * shake : 0, cx = (X0 + X1) / 2 + sx, cz = (Z0 + Z1) / 2;
      mapCam.position.set(cx, h, cz + h * 0.3); mapCam.lookAt(cx, 0, cz + 0.6);
      const f = R.holder; if (f) { const bob = Math.hypot(f.vx, f.vz) > 0.3 ? Math.sin(T0 * (f.sneak ? 7 : 12)) * 0.03 : 0, ey = (f.sneak ? 1.05 : 1.4) + bob; pipCam.position.set(f.x - Math.sin(f.h) * 0.12, ey, f.z - Math.cos(f.h) * 0.12); pipCam.lookAt(f.x + Math.sin(f.h) * 5, ey - 0.35, f.z + Math.cos(f.h) * 5); }
    }

    const G = {
      scene, camera, world, done: false, results: [], headline: '', F, goons, H, R, ROOM, ROOMS, grid, hold: false, botsOff: false,
      get phase() { return phase; }, get tR() { return tR; }, get won() { return won; }, get layout() { return layout; }, get mapSeen() { return mapSeen; },
      place(i, x, z, h) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; if (h != null) f.h = h; },
      goon(i, o) { Object.assign(goons[i], o); }, tie: i => { if (!F[i].down) catchCrew(F[i], null); }, untie: i => { if (F[i].down) looseF(F[i]); }, cell: (c, r) => [wx(c), wz(r)], cellOf, los, wall, blocked, spot, pass, giveRadio: i => giveRadio(i == null ? null : F[i]),
      skip() { tR = LIMIT; }, win() { if (phase === 'sneak') { H.st = 'free'; H.x = wx(OUT0 + 2); H.z = wz(10); } },
      // every patrol beat walks in a straight line over open floor
      routesOk() { return ROUTES.every(rt => rt.every(([c, r], k) => { const [c2, r2] = rt[(k + 1) % rt.length]; if (blocked(c, r)) return false; const n2 = Math.ceil(Math.hypot(c2 - c, r2 - r) / 0.1); for (let i = 0; i <= n2; i++) { const t = i / n2, x = wx(c) + (wx(c2) - wx(c)) * t, z = wz(r) + (wz(r2) - wz(r)) * t; for (const [ox, oz] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) if (blocked(...cellOf(x + ox, z + oz))) return false; } return true; })); },
    };
    G.resize = (w, h) => { W = w; Hh = h; place(); };

    G.update = dt => {
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt * 1.5);
      if ((cardT -= dt) <= 0) el.card.classList.remove('on');
      if (phase === 'intro' && pt <= 0) { phase = 'sneak'; ctx.banner('GO GO GO', 'quietly', TEST ? 0.6 : 1.4); radioSay('Who is this? How did you get this channel? ...Is that the pizza place? Tell them Gary is fine.', false); snd('hg-radio', 'ding', 0.5); R.chatter = TEST ? 4 : 9; }
      else if (phase === 'over' && pt <= 0 && !G.done) finish();
      const hunting = phase === 'sneak';
      if (hunting) {
        tR += dt; if (tR >= LIMIT) end(false, 'Gary ate the whole pizza out of boredom');
        R.spotCd = Math.max(0, R.spotCd - dt); if (R.clueT > 0 && (R.clueT -= dt) <= 0) { R.clueT = 0; if (R.holder) phoneFor(R.holder); }
        if ((R.chatter -= dt) <= 0) { // Ronnie talks: two demands, then a clue (the TV bleeps the room; the radio holder's phone shows it)
          R.chatter = TEST ? 6 : 16 + rnd() * 6; R.line++;
          if (R.line % 3 === 2) { const line = pickOf(SAY.clue)(`[[${ROOM.name}]]`); radioSay(line, true); R.clues++; R.clueT = 9; if (R.holder) { R.holder.lastMsg = ''; ctx.vibrate(R.holder.seat, 250); phoneFor(R.holder); } }
          else radioSay(SAY.demand[(R.line + Math.floor(rnd() * 3)) % SAY.demand.length], false);
          snd('hg-radio', 'ding', 0.35); ctx.tone({ type: 'square', f0: 1400, f1: 1400, dur: 0.05, vol: 0.03 });
        }
      }
      moveCrew(dt, hunting);
      if (hunting) stepGoons(dt);
      stepGary(dt, hunting);
      // what the map shows: goons near a lamp, or marked by the helmet cam
      mapSeen = goons.map(g => seenMap(g));
      // the crew: warning colour when a beam is on you
      let li = 0;
      for (const f of F) {
        let v = 0; for (const g of goons) v = Math.max(v, g.sus.get(f) || 0);
        if (v > 0.35 && f.warn <= 0.35 && hunting) ctx.vibrate(f.seat, 80); f.warn = v;
        f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.h; f.ch.update(T0, dt); f.ch.root.visible = !(f.inv > 0 && Math.floor(T0 * 12) % 2);
        f.help.visible = f.down && f.helpT > 0;
        const rs = f.down ? 1.5 - Math.max(f.rev / FREE_T, f.wrig) * 0.8 + Math.sin(T0 * 7) * 0.08 : 1 + clamp(v, 0, 1) * 0.4;
        rings.setMatrixAt(f.i, M.compose(v3.set(f.x, 0.05, f.z), q.identity(), s3.set(rs, 1, rs))); rings.setColorAt(f.i, f.down ? RED : _c.copy(f.ring).lerp(RED, clamp(v, 0, 1)));
        lamps.setMatrixAt(li++, f.down ? Z0m : M.compose(v3.set(f.x, 0.02, f.z), q.identity(), s3.set(1, 1, 1)));
      }
      lamps.setMatrixAt(li++, Z0m); lamps.instanceMatrix.needsUpdate = true;
      // goons
      for (const g of goons) {
        const v = Math.max(0, ...g.sus.values());
        g.g.position.set(g.x, 0, g.z); g.g.rotation.y = g.h; rings.setMatrixAt(n + g.k, mapSeen[g.k] && g.ko <= 0 ? M.compose(v3.set(g.x, 0.05, g.z), q.identity(), s3.setScalar(1 + clamp(v, 0, 1) * 0.5)) : Z0m); g.body.rotation.x = g.ko > 0 ? -PI / 2 : 0; g.body.position.y = g.ko > 0 ? 0.3 : Math.abs(Math.sin(T0 * 7 + g.wob)) * 0.04;
        g.tags.z.visible = g.ko > 0; g.tags.x.visible = g.st === 'grab' || v > 0.75; g.tags.q.visible = !g.tags.x.visible && g.ko <= 0 && v > 0.2;
      }
      rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true;
      writeCones(coneMap, g => mapSeen[goons.indexOf(g)]); writeCones(conePip, () => true);
      // Gary
      H.ch.root.position.set(H.x, H.st === 'tied' ? 0.12 : 0, H.z); H.ch.root.rotation.y = H.h; H.ch.st.move = H.st === 'tied' ? 'sit' : H.st === 'out' ? 'cheer' : Math.hypot(H.vx, H.vz) > 0.3 ? (H.sneak ? 'duck' : 'run') : 'panic'; H.ch.st.rate = 12; H.ch.update(T0, dt);
      H.help.visible = H.st === 'tied' && Math.floor(T0 * 1.5) % 2 === 0; if (H.st === 'tied') chair.position.set(H.x, 0, H.z);
      if (!R.holder) { radioRing.scale.setScalar(1 + Math.sin(T0 * 6) * 0.15); }
      // the HUD
      const left = Math.max(0, Math.ceil(hunting ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.clockBox.classList.toggle('hot', hunting && left <= 20);
      paintGoal(); paintRoster(); hud.classList.toggle('hg-alarm', F.some(f => f.warn > 0.5));
      if (hunting && Math.floor(T0 * 2) !== Math.floor((T0 - dt) * 2)) statusAll();
      stepCams(dt);
    };
    G.dispose = () => {
      scene.onAfterRender = () => { }; renderer.setScissorTest(false);
      // baked props first, while the pizza box and the radio are still in hands (hold(null) takes them out of the world)
      world.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.userData.baked) o.geometry.dispose(); }); radioHand.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      for (const f of F) { f.ch.hold(null); f.ch.dispose(); } H.ch.hold(null); H.ch.dispose();
      lamps.dispose(); rings.dispose(); for (const o of own) { if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } else if (o.dispose) o.dispose(); }
    };
    // start: the crew at the van, the radio with someone, a word from Ronnie
    giveRadio(F[Math.floor(rnd() * n)]); for (const f of F) phoneFor(f);
    ctx.banner('BIG RONNIE HAS GARY', 'sneak in · find him · walk him to the van', TEST ? 0.8 : 4);
    radioSay('This is Big Ronnie. I have Gary. Gary is the pizza guy. Nobody come in here.', false);
    place(); stepCams(1);
    // the helmet cam draws the same rooms in its fog, with shaders of their own: made now (the shell makes the map's), not
    // the first time the radio's holder is on the screen
    ctx.warmView(world, pipCam, null, darkFog);
    return G;
  },
};
