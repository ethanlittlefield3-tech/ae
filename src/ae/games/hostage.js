// ---------- HOSTAGE: Big Ronnie took Gary the pizza guy hostage in a closed-down fun centre. Sneak in, find him, walk him out ----------
// The left of the TV is the MEGA FUN BARN with its roof off, seen from above at an angle: the camera frames the crew and
// moves in when they are close together. A room is dark until a friend is in it; a goon shows as his flashlight beam until
// somebody can see him. Whoever holds the RADIO is also the HELMET CAM, the big window on the right. SPOT marks what the
// cam sees for everyone (a marked goon is dazzled too, he notices half as fast); PASS throws the radio to the nearest friend.
// The job has three acts. 1: two key cards in the side rooms, then crank up the steel shutter. 2: find Gary in the back
// rooms, their doors jammed shut: put a shoulder to one, and it's loud (Ronnie lets slip where on the radio: the TV bleeps it, the radio holder's phone shows it), and Ronnie cuts the
// power: for a while the helmet cam is the big picture and the map the small one. 3: untie Gary, the fire doors open, and
// Big Ronnie himself comes after him in a bear suit. A few BONKS put him down for a nap. He has locked the front door too:
// some of the crew put their shoulders to it while the rest keep him off Gary.
// A goon who has seen you comes running: break his sight, or let a friend bonk him (you can't bonk the one who's after you).
// No physics engine: everyone is a circle on a grid of one-unit cells. Two cameras draw the same world each frame.
import * as THREE from 'three';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { glowTex, pools } from '../dress.js';

const PI = Math.PI, GW = 23, GH = 19, OUT = 5, ROWS = GH + OUT; // the grid: GW x GH cells inside, the car park south of the front door (rows GH..ROWS-1)
const RAD = 0.36, RUN = 4.1, SNEAK = 1.9, SEE_R = 6.5, FREE_R = 1.35, FREE_T = 1.3, BONK_R = 1.45, KO_T = 9, INV_T = 1.8;
const WRIG_N = 20, WRIG_LOSE = 0.05, WATCH_R = 2.6; // zip-tied: about twenty taps of WRIGGLE get you loose alone (it slips back slowly), but not while an awake goon stands within WATCH_R
const G_RANGE = 5.6, G_HALF = 0.5, G_V = 1.6, G_CHASE = 3.5, G_RATE = 1.15, LOOK_T = 1.1, GRAB_T = 1.3, CATCH_R = 0.85;
const CAM_RANGE = 10, CAM_HALF = 0.62, SPOT_T = 7, SPOT_CD = 2, PASS_R = 7;
const H_V = 3.1, UNTIE_T = 5, CRANK_T = 7, SHOVE_T = 2.4, FRONT_T = 8, WALL_H = 2.6, MAP_WALL = 0.36, CH_S = 1.3, DARK_T = 15;
const B_V = 2.65, B_NAP = 8, PITCH = 0.95;
const ROOMS = [
  { k: 'arcade', name: 'ARCADE', c0: 1, r0: 11, c1: 6, r1: 17 },
  { k: 'ballpit', name: 'BALL PIT', c0: 12, r0: 1, c1: 16, r1: 6, spot: [16, 1] },
  { k: 'party', name: 'PARTY ROOM', c0: 16, r0: 11, c1: 21, r1: 17 },
  { k: 'prize', name: 'PRIZE COUNTER', c0: 8, r0: 11, c1: 14, r1: 17 },
  { k: 'kitchen', name: 'PIZZA KITCHEN', c0: 1, r0: 1, c1: 5, r1: 6, spot: [5, 1] },
  { k: 'office', name: "MANAGER'S OFFICE", c0: 7, r0: 1, c1: 10, r1: 6, spot: [7, 1] },
  { k: 'mascot', name: 'MASCOT CLOSET', c0: 18, r0: 1, c1: 21, r1: 6, spot: [21, 1] },
  { k: 'hall', name: 'HALLWAY', c0: 1, r0: 8, c1: 21, r1: 9 },
];
const BACK = [1, 4, 5, 6]; // the rooms Gary can be in (as in ROOMS, and what the switch hgroom takes)
const KEY_AT = [[[1, 17], [6, 17], [1, 14], [4, 17]], [[21, 17], [16, 17], [21, 11], [21, 14]]]; // where a key card can lie: one in the arcade, one in the party room
// goon beats, in cells; the first ones are always used, more goons for a bigger crew
const ROUTES = [
  [[2, 8], [20, 8], [20, 9], [2, 9]], // the hallway
  [[9, 12], [13, 12], [13, 16], [9, 16]], // the prize counter
  [[17, 12], [20, 12], [20, 16], [17, 16]], // party room
  [[12, 5], [16, 5]], // ball pit
  [[2, 12], [5, 12], [5, 16], [2, 16]], // arcade
  [[2, 2], [4, 2], [4, 5], [2, 5]], // kitchen
  [[18, 4], [21, 4], [21, 6], [18, 6]], // mascot closet
  [[7, 2], [10, 2], [10, 5], [7, 5]], // office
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
const many = k => Math.min(2.2, 1 + 0.4 * (k - 1)); // several friends on one job: quicker, up to a point
const IDLE = { x: 0, y: 0, pressed: () => false };
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };
const far = (ax, az, bx, bz) => Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz)); // (Math.hypot makes garbage, and this runs hundreds of times a frame)
const wx = c => c - GW / 2 + 0.5, wz = r => r - GH / 2 + 0.5;
const DOORS = [[4, 3], [5, 8], [1, 14], [6, 19]]; // a back room and the first column of its door in the hallway's north wall
const DOOR = [10, 12], VAN = { x: wx(16), z: wz(21) + 0.4 }; // the front door's columns; where the van is parked

// the building, in cells: '#' wall, '.' floor, 'o' furniture (blocks feet, not eyes), 'G' the steel shutter, 'E' the fire doors, 'D' the jammed doors of the back rooms, 'F' the front door once Ronnie has locked it
export function makeGrid() {
  const g = Array.from({ length: GH }, () => Array(GW).fill('#'));
  const rect = (c0, r0, c1, r1, ch) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch; };
  for (const R of ROOMS) rect(R.c0, R.r0, R.c1, R.r1, '.');
  rect(DOOR[0], 18, DOOR[1], 18, '.'); // the front door
  for (const [c, r] of [[3, 7], [4, 7], [8, 7], [9, 7], [14, 7], [15, 7], [19, 7], [20, 7], [6, 3], [6, 4], [17, 4], [17, 5], [7, 13], [7, 14], [15, 13], [15, 14]]) g[r][c] = '.';
  for (const d of DOORS) rect(d[1], 7, d[1] + 1, 7, 'D'); rect(10, 10, 12, 10, 'G'); rect(3, 10, 4, 10, 'E'); rect(18, 10, 19, 10, 'E');
  for (const [c, r] of [[1, 11], [2, 11], [5, 11], [6, 11], [1, 13], [1, 15], [11, 14], [8, 11], [9, 11], [13, 11], [14, 11], [1, 1], [2, 1], [3, 1], [9, 1], [10, 1], [18, 1], [19, 1]]) g[r][c] = 'o'; // cabinets, the claw machine, the prize shelves, ovens, filing cabinets, costumes
  rect(3, 14, 4, 14, 'o'); rect(18, 13, 19, 15, 'o'); rect(3, 3, 3, 4, 'o'); rect(8, 3, 9, 4, 'o'); rect(13, 2, 15, 4, 'o'); rect(19, 5, 20, 5, 'o'); // the middle cabinets, the party table, the kitchen island, the desk, the ball pit, a costume rack
  return g;
}

export default {
  id: 'hostage', title: 'HOSTAGE', color: '#4FD1FF', phoneBg: '#04101A', music: 'heist', musicVol: 0.4,
  tagline: 'Big Ronnie has Gary the pizza guy. Whoever has the radio is the helmet cam.',
  tags: ['Top-down + helmet cam', 'Co-op rescue', '3 minutes'],
  story: 'Gary went to deliver a large pepperoni to the closed-down MEGA FUN BARN at two in the morning, and Big Ronnie and his goons kept him. Ronnie\'s demands keep getting worse. Nobody else is coming, so it\'s you lot: get through the shutter, find Gary, untie him and get him to the van. One of you has the radio and a camera taped to your helmet. If the lights go out, that camera is all you\'ve got.',
  how: ['Grab the two KEY CARDS from the side rooms, crank up the shutter together, then shoulder open the back rooms until you find Gary. It\'s all loud.', 'The RADIO holder is the HELMET CAM. SPOT marks and dazzles every goon the cam sees. PASS throws the radio to the nearest friend.', 'Stick halfway = SNEAK. A goon who sees you comes running: get out of his sight, or have a friend BONK him. You can\'t bonk the one chasing you.', 'Zip-tied? A friend cuts you loose in a second, or tap WRIGGLE fast to get out by yourself (not while a goon stands over you).', 'Ronnie lets slip where Gary is, but only the radio holder\'s phone shows it. Once Gary is loose, Ronnie comes for him in person.'],
  phone: 'Stick moves (halfway = sneak). BONK knocks out a goon. Zip-tied: WRIGGLE. Radio holder: SPOT and PASS. Read out what Ronnie says.',
  drinks: 'Every time you get zip-tied is a sip (3 at most). If Gary doesn\'t make it out, everyone drinks 2.',
  wins: 'Most points: 3 for walking Gary to the van, 2 for a key card or untying him, 1 for every friend freed, goon spotted and bonk.',

  create(ctx) {
    const { players, hud, renderer } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const LIMIT = Math.max(20, ctx.opt('hgt', 180)), INTRO = TEST ? 1 : 5;
    const NG = clamp(ctx.opt('hggoons', n <= 2 ? 4 : n <= 4 ? 5 : n <= 6 ? 6 : 7), 0, ROUTES.length);
    const pickR = ctx.opt('hgroom', BACK[Math.floor(rnd() * BACK.length)]), ROOM = ROOMS[BACK.includes(pickR) ? pickR : BACK[0]];
    const grid = makeGrid();
    // a cell of the car park is open ground between its kerbs
    const inLot = (c, r) => r >= GH && r < ROWS && c >= 3 && c <= 19;
    const wall = (c, r) => { if (r >= GH) return !inLot(c, r); if (c < 0 || c >= GW || r < 0) return true; const g = grid[r][c]; return g === '#' || g === 'G' || g === 'E' || g === 'D' || g === 'F'; };
    const blocked = (c, r) => wall(c, r) || (r < GH ? grid[r][c] === 'o' : c >= 15 && c <= 17 && r >= 20 && r <= 22); // (the van stands in the car park)
    const cellOf = (x, z) => [Math.floor(x + GW / 2), Math.floor(z + GH / 2)];
    const wallAt = (x, z) => wall(Math.floor(x + GW / 2), Math.floor(z + GH / 2));
    const los = (ax, az, bx, bz) => { const d = far(ax, az, bx, bz), k = Math.ceil(d / 0.25); for (let i = 1; i < k; i++) { const t = i / k; if (wallAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true; };
    const rayLen = (x, z, a, max) => { const dx = Math.sin(a), dz = Math.cos(a); for (let s = 0.25; s < max; s += 0.25) if (wallAt(x + dx * s, z + dz * s)) return s; return max; };
    const roomIdx = new Int8Array(GW * ROWS).fill(-1); ROOMS.forEach((R, k) => { for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) roomIdx[r * GW + c] = k; });
    const roomOf = (x, z) => { const c = Math.floor(x + GW / 2), r = Math.floor(z + GH / 2); return c < 0 || c >= GW || r < 0 || r >= GH ? -1 : roomIdx[r * GW + c]; };
    const roomAt = (x, z) => ROOMS[roomOf(x, z)] || null;

    // ----- path fields for bots, goons and Gary: BFS from a target cell over the whole grid and the car park. A gate that opens throws them away -----
    const idx = (c, r) => r * GW + c, FIELDS = new Map();
    const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const inside = (c, r) => c >= 0 && c < GW && r >= 0 && r < ROWS;
    const field = (tc, tr) => {
      const key = tr * 100 + tc; let f = FIELDS.get(key); if (f) return f;
      f = new Int16Array(GW * ROWS).fill(-1); FIELDS.set(key, f); if (!inside(tc, tr)) return f;
      const q = [[tc, tr]]; f[idx(tc, tr)] = 0;
      for (let h = 0; h < q.length; h++) { const [c, r] = q[h], d = f[idx(c, r)]; for (const [dc, dr] of N8) { const c2 = c + dc, r2 = r + dr; if (!inside(c2, r2) || blocked(c2, r2) || f[idx(c2, r2)] >= 0) continue; if (dc && dr && (blocked(c + dc, r) || blocked(c, r + dr))) continue; f[idx(c2, r2)] = d + 1; q.push([c2, r2]); } }
      return f;
    };
    // where to step next on the way to (tx, tz): the centre of the best neighbour cell, or the target itself in its own cell
    const ST = { x: 0, z: 0 };
    const steer = (x, z, tx, tz) => {
      const c = Math.floor(x + GW / 2), r = Math.floor(z + GH / 2), tc = Math.floor(tx + GW / 2), tr = Math.floor(tz + GH / 2); ST.x = tx; ST.z = tz; if (c === tc && r === tr) return ST;
      const f = field(tc, tr); let bd = inside(c, r) && f[idx(c, r)] >= 0 ? f[idx(c, r)] : 1e9;
      for (const o of N8) { const dc = o[0], dr = o[1], c2 = c + dc, r2 = r + dr; if (!inside(c2, r2)) continue; const v = f[idx(c2, r2)]; if (v < 0 || v >= bd) continue; if (dc && dr && (blocked(c + dc, r) || blocked(c, r + dr))) continue; bd = v; ST.x = wx(c2); ST.z = wz(r2); }
      return ST;
    };
    const steps = (x, z, tx, tz) => { const [c, r] = cellOf(x, z), [tc, tr] = cellOf(tx, tz); return inside(c, r) ? field(tc, tr)[idx(c, r)] : -1; }; // how many cells to walk, or -1: no way there

    // ----- the world: everything lives in `world`; the game's own scene is empty and draws the two views after itself -----
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03070d);
    const world = new THREE.Scene(), SKY = new THREE.Color(0x101c2a), DARK = new THREE.Color(0x0a1020); world.background = new THREE.Color().copy(SKY);
    const camera = new THREE.PerspectiveCamera(28, 1, 1, 200), mapCam = new THREE.PerspectiveCamera(30, 1, 4, 140), pipCam = new THREE.PerspectiveCamera(72, 1.4, 0.05, 34);
    const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a3a4a, 1.5); world.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe6c4, 1.6); sun.position.set(-9, 18, 12); world.add(sun);
    const rim = new THREE.DirectionalLight(0x6fb0ff, 0.9); rim.position.set(8, 9, -14); world.add(rim);
    const lamp = new THREE.SpotLight(0xfff0d0, 0, 0, 0.7, 1, 0); world.add(lamp, lamp.target); // the helmet's lamp: only the cam's picture turns it up
    const fog = world.fog = new THREE.Fog(0x101c2a, 300, 400); // one fog for both views, moved between them: a scene that gains and loses its fog has every shader worked out again on every draw
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['hg-bonk', 'kenney-impact/impactPunch_heavy_002.ogg'], ['hg-zip', 'kenney-impact/impactSoft_medium_001.ogg'], ['hg-radio', 'kenney-scifi/computerNoise_002.ogg'], ['hg-win', 'kenney-jingles/jingles_SAX04.ogg'], ['hg-door', 'kenney-impact/impactPlate_heavy_002.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.7) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);
    const flat = geo => { geo.rotateX(-PI / 2); return geo; };
    const basic = (color, op = 1, add = false) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }));

    // the light in the building: one texel a cell, worked out as people move. The floor, the walls and the furniture read it
    // in the map's picture; the helmet cam has its own lamp instead (uOn 0)
    const LM = new Uint8Array(GW * ROWS * 4).fill(255), lightNow = new Float32Array(GW * ROWS * 3).fill(0.4), lmTex = keep(new THREE.DataTexture(LM, GW, ROWS)); lmTex.magFilter = lmTex.minFilter = THREE.LinearFilter; lmTex.needsUpdate = true;
    const U = { uLm: { value: lmTex }, uOn: { value: 1 } };
    const lit = m => {
      m.onBeforeCompile = sh => {
        sh.uniforms.uLm = U.uLm; sh.uniforms.uOn = U.uOn;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCell;').replace('#include <project_vertex>', `#include <project_vertex>\nvec4 cw = modelMatrix * vec4(transformed, 1.0); vCell = vec2((cw.x + ${(GW / 2).toFixed(1)}) / ${GW.toFixed(1)}, (cw.z + ${(GH / 2).toFixed(1)}) / ${ROWS.toFixed(1)});`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCell; uniform sampler2D uLm; uniform float uOn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), texture2D(uLm, vCell).rgb * 1.5, uOn);');
      };
      m.customProgramCacheKey = () => 'hg-lit'; return keep(m);
    };
    const bMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true })), glowMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    const soft = glowTex(keep, { falloff: 1.6 });
    const walls = new THREE.Group(); world.add(walls); // squashed low for the map, full height for the helmet cam
    let shutter, fireDoors, jammed, frontDoor, ceiling;
    {
      // the floor, painted: every room its own carpet, the car park outside
      const S = 40, c = document.createElement('canvas'); c.width = GW * S; c.height = ROWS * S; const x = c.getContext('2d');
      const X = v => v * S, box = (R, col) => { x.fillStyle = col; x.fillRect(X(R.c0), X(R.r0), X(R.c1 - R.c0 + 1), X(R.r1 - R.r0 + 1)); }, by = k => ROOMS.find(R => R.k === k);
      const clip = (R, f) => { x.save(); x.beginPath(); x.rect(X(R.c0), X(R.r0), X(R.c1 - R.c0 + 1), X(R.r1 - R.r0 + 1)); x.clip(); f(X(R.c0), X(R.r0), X(R.c1 - R.c0 + 1), X(R.r1 - R.r0 + 1)); x.restore(); };
      const checks = (R, a, b, s) => clip(R, (px, py, w, h) => { for (let i = 0; i * s < w; i++) for (let j = 0; j * s < h; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(px + i * s, py + j * s, s, s); } });
      x.fillStyle = '#6b5f7c'; x.fillRect(0, 0, c.width, c.height);
      const squig = (R, cols, k) => clip(R, (px, py, w, h) => { for (let i = 0; i < k; i++) { x.strokeStyle = x.fillStyle = cols[i % cols.length]; const a = px + rnd() * w, b = py + rnd() * h, t = i % 4; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); if (t === 0) { x.moveTo(a, b); for (let q = 1; q < 4; q++) x.lineTo(a + q * 9, b + (q % 2 ? -10 : 0)); x.stroke(); } else if (t === 1) { x.arc(a, b, 8, 0, PI * 1.5); x.stroke(); } else if (t === 2) { x.moveTo(a, b - 9); x.lineTo(a + 9, b + 7); x.lineTo(a - 9, b + 7); x.fill(); } else { x.arc(a, b, 5, 0, PI * 2); x.fill(); } } });
      box(by('arcade'), '#3b2f86'); squig(by('arcade'), ['#ff5ab4', '#4fd1ff', '#ffd23a', '#7cff6b'], 64);
      checks(by('prize'), '#c8503f', '#e9d6b4', S); checks(by('kitchen'), '#d9dfdd', '#8fa7a8', S / 2);
      box(by('party'), '#b0568f'); clip(by('party'), (px, py, w, h) => { for (let i = 0; i < 130; i++) { x.fillStyle = ['#ffd23a', '#4fd1ff', '#fff', '#7cff6b'][i % 4]; x.save(); x.translate(px + rnd() * w, py + rnd() * h); x.rotate(rnd() * 3); x.fillRect(-5, -2.5, 10, 5); x.restore(); } });
      box(by('hall'), '#2c6f78'); squig(by('hall'), ['#ff9a4a', '#ffd23a', '#7fe0e0'], 46); clip(by('hall'), (px, py, w, h) => { x.strokeStyle = '#ffd23a'; x.lineWidth = 6; x.strokeRect(px + 5, py + 5, w - 10, h - 10); });
      box(by('office'), '#8a5f3e'); clip(by('office'), (px, py, w, h) => { for (let j = 0; j < h; j += 13) { x.fillStyle = j % 26 ? '#7d5436' : '#966946'; x.fillRect(px, py + j, w, 12); x.fillStyle = '#5f3f28'; for (let i = 0; i < 3; i++) x.fillRect(px + ((i * 70 + j * 5) % w), py + j, 2, 12); } x.fillStyle = '#7a2f3a'; x.fillRect(px + 22, py + 60, w - 44, 118); x.strokeStyle = '#e2b860'; x.lineWidth = 4; x.strokeRect(px + 28, py + 66, w - 56, 106); });
      checks(by('ballpit'), '#3f86c8', '#5aa3e0', S); checks(by('mascot'), '#4f8a57', '#5f9d66', S);
      // shade along the foot of every wall, a doormat in every doorway
      for (let r = 0; r < GH; r++) for (let cc = 0; cc < GW; cc++) {
        if (grid[r][cc] === '#') continue; if (roomIdx[idx(cc, r)] < 0) { x.fillStyle = '#4b4358'; x.fillRect(X(cc), X(r), S, S); x.fillStyle = '#5d546d'; x.fillRect(X(cc) + 3, X(r) + 3, S - 6, S - 6); }
        for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (r + dr < GH && grid[r + dr] && grid[r + dr][cc + dc] === '#') { const g = x.createLinearGradient(X(cc) + (dc > 0 ? S : 0), X(r) + (dr > 0 ? S : 0), X(cc) + (dc > 0 ? S * 0.5 : dc ? S * 0.5 : 0), X(r) + (dr > 0 ? S * 0.5 : dr ? S * 0.5 : 0)); g.addColorStop(0, '#0009'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(X(cc), X(r), S, S); }
      }
      // the car park: asphalt, bays, a crossing to the door, cracks and oil
      x.fillStyle = '#3c4653'; x.fillRect(0, X(GH), c.width, X(OUT)); for (let i = 0; i < 700; i++) { x.fillStyle = i % 2 ? '#ffffff0c' : '#00000022'; x.fillRect(rnd() * c.width, X(GH) + rnd() * X(OUT), 3, 3); }
      x.fillStyle = '#7e7a86'; x.fillRect(0, X(GH), c.width, S * 0.7); x.fillStyle = '#5b5762'; for (let i = 0; i < GW; i++) x.fillRect(X(i), X(GH), 2, S * 0.7);
      x.fillStyle = '#e9edf0cc'; for (let i = 0; i < 4; i++) x.fillRect(X(10) + 6, X(GH + 1) + i * 34, X(3) - 12, 15);
      for (const k of [3, 5.6, 8.2, 14.3, 18.7]) x.fillRect(X(k), X(GH + 1.4), 5, X(2.9));
      for (let i = 0; i < 6; i++) { x.fillStyle = '#1c232c66'; x.beginPath(); x.ellipse(X(4 + rnd() * 5), X(GH + 1.6 + rnd() * 3), 14 + rnd() * 16, 9 + rnd() * 8, 0, 0, PI * 2); x.fill(); }
      x.textAlign = 'center'; x.lineJoin = 'round'; const word = (t, a, b, px, col) => { x.font = `900 ${px}px Oxanium, sans-serif`; x.lineWidth = 9; x.strokeStyle = '#0b1018cc'; x.strokeText(t, a, b); x.fillStyle = col; x.fillText(t, a, b); };
      for (const R of ROOMS) { const [a, b] = { arcade: [4, 13.55], prize: [11.5, 16.9], party: [19, 16.9], kitchen: [3.5, 6.1], office: [9, 6.1], ballpit: [14.5, 6.1], mascot: [20, 3.7], hall: [11.5, 9.25] }[R.k], nm = R.k === 'office' ? 'OFFICE' : R.k === 'kitchen' ? 'KITCHEN' : R.k === 'mascot' ? 'MASCOTS' : R.k === 'party' ? 'PARTY' : R.name; word(nm, X(a), X(b), R.k === 'hall' ? 30 : 29, '#fff7e4'); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(GW, ROWS)), lit(new THREE.MeshLambertMaterial({ map: tx }))); fl.material.customProgramCacheKey = () => 'hg-floor'; fl.rotation.x = -PI / 2; fl.position.set(0, 0, wz(0) - 0.5 + ROWS / 2); world.add(fl);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(160, 120)), keep(new THREE.MeshLambertMaterial({ color: 0x24394a }))); out.rotation.x = -PI / 2; out.position.y = -0.03; world.add(out);

      // walls in runs: a skirting board, a stripe, a bright cap so the plan reads from the couch
      const wg = new THREE.Group(), b = new THREE.Group(), glow = new THREE.Group(), add = (...m) => b.add(...m), shine = (...m) => glow.add(...m);
      const isW = (cc, r) => r >= 0 && r < GH && cc >= 0 && cc < GW && grid[r][cc] === '#';
      const run = (c0, r0, c1, r1) => {
        const w = c1 - c0 + 1, d = r1 - r0 + 1, a = (wx(c0) + wx(c1)) / 2, z = (wz(r0) + wz(r1)) / 2; // cut into cells-long pieces along x so the light map colours them evenly
        wg.add(P(new THREE.BoxGeometry(w, WALL_H, d), 0x8a78ad, [a, WALL_H / 2, z]), P(new THREE.BoxGeometry(w + 0.04, 0.28, d + 0.04), 0x3a2f55, [a, 0.14, z]), P(new THREE.BoxGeometry(w + 0.03, 0.2, d + 0.03), 0xff9a4a, [a, 1.05, z]), P(new THREE.BoxGeometry(w, 0.1, d), 0xffe9c8, [a, WALL_H + 0.05, z]));
      };
      const done = new Set(); for (let r = 0; r < GH; r++) for (let cc = 0; cc < GW; cc++) { if (!isW(cc, r) || done.has(idx(cc, r))) continue; let e = cc; while (isW(e + 1, r) && !done.has(idx(e + 1, r))) e++; if (e > cc) { run(cc, r, e, r); for (let q = cc; q <= e; q++) done.add(idx(q, r)); } else { let f = r; while (isW(cc, f + 1) && !isW(cc + 1, f + 1) && !isW(cc - 1, f + 1)) f++; run(cc, r, cc, f); for (let q = r; q <= f; q++) done.add(idx(cc, q)); } }
      // arcade cabinets: a body, a lit screen, a marquee
      const cab = (cc, r, dx, dz) => { const x0 = wx(cc), z0 = wz(r), k = (cc * 3 + r) % 5, col = [0xd83a3a, 0x3a6ad8, 0xe0b020, 0x30b060, 0xb050d0][k], ry = Math.atan2(dx, dz); const g = new THREE.Group(); g.position.set(x0, 0, z0); g.rotation.y = ry; g.add(P(new THREE.BoxGeometry(0.82, 1.75, 0.6), col, [0, 0.87, -0.12]), P(new THREE.BoxGeometry(0.82, 0.8, 0.4), col, [0, 0.4, 0.22]), P(new THREE.BoxGeometry(0.76, 0.08, 0.34), 0x1b1b26, [0, 0.84, 0.24]), P(new THREE.SphereGeometry(0.06, 6, 5), 0xff4040, [-0.18, 0.95, 0.24]), P(new THREE.SphereGeometry(0.05, 6, 5), 0xffe040, [0.12, 0.9, 0.28])); b.add(g);
        const s = new THREE.Group(); s.position.copy(g.position); s.rotation.y = ry; s.add(P(new THREE.BoxGeometry(0.64, 0.5, 0.05), [0x59f0ff, 0xff7ad0, 0x9dff6b, 0xffd23a, 0x8fa0ff][k], [0, 1.24, 0.19]), P(new THREE.BoxGeometry(0.8, 0.22, 0.12), [0xffe98a, 0xff9ae0, 0x8affe0, 0xffb066, 0xb8ff8a][k], [0, 1.68, 0.2])); glow.add(s); };
      for (const [cc, r, dx, dz] of [[1, 11, 0, 1], [2, 11, 0, 1], [5, 11, 0, 1], [6, 11, 0, 1], [1, 13, 1, 0], [1, 15, 1, 0], [3, 14, 0, 1], [4, 14, 0, 1]]) cab(cc, r, dx, dz);
      // the claw machine in the lobby: a glass box of toys with a lit roof
      { const a = wx(11), z = wz(14); add(P(new THREE.BoxGeometry(0.95, 0.7, 0.95), 0xe0406a, [a, 0.35, z])); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(P(new THREE.BoxGeometry(0.08, 1.1, 0.08), 0xf4f0ff, [a + i * 0.43, 1.2, z + j * 0.43])); for (let i = 0; i < 12; i++) add(P(new THREE.SphereGeometry(0.15, 7, 6), [0xff5a7a, 0xffd23a, 0x4fa0ff, 0x57d26b][i % 4], [a + (rnd() - 0.5) * 0.62, 0.82 + rnd() * 0.12, z + (rnd() - 0.5) * 0.62])); shine(P(new THREE.BoxGeometry(1, 0.2, 1), 0xffe27a, [a, 1.84, z])); }
      // the prize shelves: bears in every size
      for (const cc of [8, 9, 13, 14]) { const a = wx(cc), z = wz(11) - 0.12; add(P(new THREE.BoxGeometry(0.98, 0.9, 0.7), 0x7a4a86, [a, 0.45, z]), P(new THREE.BoxGeometry(0.98, 0.06, 0.74), 0xffd98a, [a, 0.92, z])); const col = [0xc08850, 0xff8ac0, 0x8ac0ff, 0xf2f2f2][cc % 4]; add(P(new THREE.SphereGeometry(0.26, 9, 7), col, [a, 1.15, z]), P(new THREE.SphereGeometry(0.19, 9, 7), col, [a, 1.5, z]), P(new THREE.SphereGeometry(0.07, 6, 5), col, [a - 0.14, 1.66, z]), P(new THREE.SphereGeometry(0.07, 6, 5), col, [a + 0.14, 1.66, z])); }
      // the party table: a cloth, hats, a cake, balloons at the corners
      { const a = (wx(18) + wx(19)) / 2, z = wz(14); add(P(new THREE.BoxGeometry(1.9, 0.72, 2.9), 0xfff1f6, [a, 0.36, z]), P(new THREE.BoxGeometry(1.94, 0.1, 2.94), 0xff7ac0, [a, 0.7, z]), P(new THREE.CylinderGeometry(0.34, 0.38, 0.3, 14), 0xfff0d8, [a, 0.9, z]), P(new THREE.CylinderGeometry(0.22, 0.24, 0.2, 12), 0xff9ac8, [a, 1.14, z])); shine(P(new THREE.ConeGeometry(0.05, 0.14, 6), 0xffd060, [a, 1.36, z])); for (let k = 0; k < 6; k++) add(P(new THREE.ConeGeometry(0.14, 0.36, 8), [0xff3d5a, 0xffd23a, 0x3fa0ff, 0x57d26b, 0xb07cff, 0xff9a4a][k], [a + (k % 2 ? 0.62 : -0.62), 0.93, z - 1 + Math.floor(k / 2)])); for (const [i, j] of [[-0.95, -1.5], [0.95, 1.5]]) for (let k = 0; k < 3; k++) add(P(new THREE.SphereGeometry(0.22, 9, 7), [0xff3d5a, 0xffd23a, 0x3fa0ff][k], [a + i + (k - 1) * 0.24, 1.7 + (k % 2) * 0.24, z + j], { s: [1, 1.2, 1] })); }
      // the ball pit: a padded rim and a heap of balls
      { const a = wx(14), z = wz(3); add(P(new THREE.BoxGeometry(3, 0.42, 3), 0xffc83a, [a, 0.21, z])); const bc = [0xff3d5a, 0xffe05a, 0x3fa0ff, 0x57d26b, 0xb07cff]; for (let i = 0; i < 110; i++) add(P(new THREE.IcosahedronGeometry(0.17, 0), bc[i % 5], [a + (rnd() - 0.5) * 2.6, 0.42 + rnd() * 0.16, z + (rnd() - 0.5) * 2.6])); }
      // the kitchen: ovens with a fire in them, an island with a pizza on it
      for (const cc of [1, 2, 3]) { const a = wx(cc), z = wz(1) - 0.05; add(P(new THREE.BoxGeometry(0.96, 1.15, 0.85), cc === 3 ? 0xdfe7ea : 0x9a4a3a, [a, 0.57, z]), P(new THREE.BoxGeometry(0.98, 0.07, 0.88), 0xe8eef0, [a, 1.17, z])); if (cc < 3) shine(P(new THREE.BoxGeometry(0.6, 0.3, 0.05), 0xff9a3a, [a, 0.62, z + 0.43])); }
      add(P(new THREE.BoxGeometry(0.9, 0.9, 1.9), 0xb8c6cc, [wx(3), 0.45, wz(3.5)]), P(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 16), 0xe0a050, [wx(3), 0.94, wz(3.2)]), P(new THREE.CylinderGeometry(0.31, 0.31, 0.07, 16), 0xd8452a, [wx(3), 0.95, wz(3.2)]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 8), 0xffe08a, [wx(3) + 0.1, 0.96, wz(3.2)]));
      // the office: a desk with two screens, a chair, filing cabinets
      add(P(new THREE.BoxGeometry(1.9, 0.75, 1.5), 0x5f3a22, [(wx(8) + wx(9)) / 2, 0.38, wz(3.4)]), P(new THREE.BoxGeometry(2, 0.07, 1.6), 0xa8713f, [(wx(8) + wx(9)) / 2, 0.78, wz(3.4)])); for (const s of [-0.4, 0.4]) { add(P(new THREE.BoxGeometry(0.6, 0.44, 0.08), 0x20242c, [(wx(8) + wx(9)) / 2 + s, 1.1, wz(3.2)])); shine(P(new THREE.BoxGeometry(0.52, 0.36, 0.03), 0x7ff0ff, [(wx(8) + wx(9)) / 2 + s, 1.1, wz(3.2) + 0.055])); }
      for (const cc of [9, 10]) add(P(new THREE.BoxGeometry(0.85, 1.4, 0.7), 0x8fa39a, [wx(cc), 0.7, wz(1) - 0.1]), P(new THREE.BoxGeometry(0.4, 0.06, 0.05), 0x33403c, [wx(cc), 1.05, wz(1) + 0.27]), P(new THREE.BoxGeometry(0.4, 0.06, 0.05), 0x33403c, [wx(cc), 0.55, wz(1) + 0.27]));
      // mascot suits: heads on racks, looking at you
      const suit = (a, z, col) => add(P(new THREE.CapsuleGeometry(0.3, 0.5, 4, 9), col, [a, 0.62, z]), P(new THREE.SphereGeometry(0.4, 12, 9), col, [a, 1.4, z]), P(new THREE.SphereGeometry(0.12, 7, 5), col, [a - 0.28, 1.74, z]), P(new THREE.SphereGeometry(0.12, 7, 5), col, [a + 0.28, 1.74, z]), P(new THREE.SphereGeometry(0.09, 7, 5), 0xffffff, [a - 0.14, 1.48, z + 0.34]), P(new THREE.SphereGeometry(0.09, 7, 5), 0xffffff, [a + 0.14, 1.48, z + 0.34]), P(new THREE.SphereGeometry(0.04, 5, 4), 0x111111, [a - 0.14, 1.48, z + 0.43]), P(new THREE.SphereGeometry(0.04, 5, 4), 0x111111, [a + 0.14, 1.48, z + 0.43]));
      suit(wx(18), wz(1), 0xff9a2b); suit(wx(19), wz(1), 0xb07cff); suit(wx(19), wz(5), 0x57d26b); suit(wx(20), wz(5), 0xff6fa8);
      // posters and wall lamps for the helmet cam to pass (on the walls, so the map's low walls squash them away)
      for (const [cc, r, dz, col] of [[2, 7, 1, 0xff5a7a], [6, 7, 1, 0xffd23a], [12, 7, 1, 0x57d26b], [17, 7, 1, 0x4fa0ff], [8, 10, -1, 0xb07cff], [14, 10, -1, 0xff9a4a], [21, 10, -1, 0x4fd1ff], [1, 10, -1, 0xff6fb5]]) wg.add(P(new THREE.BoxGeometry(0.7, 0.9, 0.05), 0x14121c, [wx(cc), 1.7, wz(r) + dz * 0.51]), P(new THREE.BoxGeometry(0.58, 0.78, 0.07), col, [wx(cc), 1.7, wz(r) + dz * 0.51]), P(new THREE.SphereGeometry(0.17, 8, 6), 0xfff4e0, [wx(cc), 1.78, wz(r) + dz * 0.56], { s: [1, 1, 0.3] }));
      // outside: the van with RESCUE lights, a lamp post, a dead car, bins, hedges round the lot
      { const { x: vx, z: vz } = VAN; add(P(new THREE.BoxGeometry(2.5, 1.35, 1.7), 0xf0ead8, [vx + 0.1, 1.05, vz]), P(new THREE.BoxGeometry(1.0, 0.8, 1.66), 0xf0ead8, [vx - 1.5, 0.78, vz]), P(new THREE.BoxGeometry(0.1, 0.5, 1.4), 0x28425a, [vx - 1.2, 1.4, vz], { r: [0, 0, -0.3] }), P(new THREE.BoxGeometry(2.54, 0.2, 1.74), 0xff6a2b, [vx + 0.1, 0.95, vz]), P(new THREE.BoxGeometry(1.1, 0.42, 1.74), 0x28425a, [vx - 0.1, 1.42, vz]));
        for (const [i, j] of [[-1.35, -0.8], [0.95, -0.8], [-1.35, 0.8], [0.95, 0.8]]) add(P(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14), 0x16181c, [vx + i, 0.34, vz + j], { r: [PI / 2, 0, 0] })); shine(P(new THREE.SphereGeometry(0.12, 8, 6), 0xfff2b0, [vx - 2, 0.75, vz - 0.55]), P(new THREE.SphereGeometry(0.12, 8, 6), 0xfff2b0, [vx - 2, 0.75, vz + 0.55]), P(new THREE.BoxGeometry(0.5, 0.18, 0.3), 0x5affa0, [vx + 0.1, 1.82, vz])); }
      add(P(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 8), 0x55606c, [wx(2.2), 1.7, wz(19.7)]), P(new THREE.BoxGeometry(1.1, 0.1, 0.12), 0x55606c, [wx(2.7), 3.4, wz(19.7)])); shine(P(new THREE.BoxGeometry(0.6, 0.1, 0.3), 0xffe6a0, [wx(3.1), 3.34, wz(19.7)]));
      add(P(new THREE.BoxGeometry(1.3, 0.5, 2.3), 0x7d4a3a, [wx(6.4), 0.5, wz(21.3)]), P(new THREE.BoxGeometry(1.1, 0.45, 1.2), 0x53606c, [wx(6.4), 0.95, wz(21.4)])); for (const [i, j] of [[-0.6, -0.7], [0.6, -0.7], [-0.6, 0.7], [0.6, 0.7]]) add(P(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12), 0x16181c, [wx(6.4) + i, 0.27, wz(21.3) + j], { r: [0, 0, PI / 2] }));
      for (let i = 0; i < 26; i++) { const e = i % 2 ? 1 : -1, z = -9 + (i >> 1) * 2.1, s = 0.6 + rnd() * 0.5; add(P(new THREE.IcosahedronGeometry(s, 1), [0x2f6a4a, 0x3a7a50, 0x2a5a50][i % 3], [e * (13.2 + rnd() * 1.6), s * 0.55, z])); }
      for (let i = 0; i < 12; i++) { const s = 0.7 + rnd() * 0.5; add(P(new THREE.IcosahedronGeometry(s, 1), [0x2f6a4a, 0x3a7a50, 0x2a5a50][i % 3], [-12 + i * 2.2, s * 0.5, -11 - rnd()])); }
      for (const m of [b, wg]) { bake(m, [], { shadows: false }); m.children[0].material = bMat; } bake(glow, [], { shadows: false }); glow.children[0].material = glowMat; world.add(b, glow); walls.add(wg);
      // the sign over the front door, in lights
      const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 128; const sx = sc.getContext('2d'); sx.fillStyle = '#1b1230'; sx.fillRect(0, 0, 1024, 128); sx.strokeStyle = '#ffd23a'; sx.lineWidth = 8; sx.strokeRect(6, 6, 1012, 116); for (let i = 0; i < 40; i++) { sx.fillStyle = i % 2 ? '#fff6c8' : '#ff9a4a'; for (const y of [14, 114]) { sx.beginPath(); sx.arc(20 + i * 25.2, y, 5, 0, PI * 2); sx.fill(); } } sx.textAlign = 'center'; sx.font = '900 84px Oxanium, sans-serif'; [...'MEGA FUN BARN'].forEach((ch, i) => { sx.fillStyle = ['#ff5ab4', '#ffd23a', '#4fd1ff', '#7cff6b'][i % 4]; sx.fillText(ch, 110 + i * 67, 94); });
      const st = keep(new THREE.CanvasTexture(sc)); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 4; const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(8, 1)), keep(new THREE.MeshBasicMaterial({ map: st }))); sign.position.set(wx(4.6), 1.5, wz(18) + 0.56); sign.scale.y = 2.1; walls.add(sign);
      // the steel shutter and the two fire doors: they slide into the floor when they open
      const gate = (w, col, col2) => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(w, WALL_H, 0.4), col, [0, WALL_H / 2, 0])); for (let i = 0; i < w * 2; i++) g.add(P(new THREE.BoxGeometry(0.22, WALL_H + 0.04, 0.44), col2, [-w / 2 + 0.25 + i * 0.5, WALL_H / 2, 0])); bake(g, [], { shadows: false }); g.children[0].material = bMat; walls.add(g); return g; };
      shutter = gate(3, 0xffc23a, 0x2a2a34); shutter.position.set(wx(11), 0, wz(10)); fireDoors = [gate(2, 0xe04a3a, 0xf4e8e0), gate(2, 0xe04a3a, 0xf4e8e0)]; fireDoors[0].position.set(wx(3.5), 0, wz(10)); fireDoors[1].position.set(wx(18.5), 0, wz(10));
      jammed = DOORS.map(([, c]) => { const g = gate(2, 0x9c5a34, 0x7a4426); g.position.set(wx(c + 0.5), 0, wz(7)); return g; });
      frontDoor = gate(3, 0xe04a3a, 0x7a2018); frontDoor.position.set(wx(11), 0, wz(18)); frontDoor.scale.y = 0.02;
      // a ceiling of tiles, for the helmet cam only
      const cc2 = document.createElement('canvas'); cc2.width = cc2.height = 64; const cx = cc2.getContext('2d'); cx.fillStyle = '#6f6a80'; cx.fillRect(0, 0, 64, 64); cx.strokeStyle = '#3d394b'; cx.lineWidth = 3; cx.strokeRect(0, 0, 64, 64); for (let i = 0; i < 40; i++) { cx.fillStyle = '#5a566a'; cx.fillRect(rnd() * 60, rnd() * 60, 2, 2); }
      const ct = keep(new THREE.CanvasTexture(cc2)); ct.colorSpace = THREE.SRGBColorSpace; ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(GW, GH); ceiling = new THREE.Mesh(keep(new THREE.PlaneGeometry(GW, GH)), keep(new THREE.MeshLambertMaterial({ map: ct }))); ceiling.rotation.x = PI / 2; ceiling.position.set(0, WALL_H, 0); world.add(ceiling);
      world.add(pools(keep, [[wx(3.1), wz(20.2), 3.4, 2.6, 0xffd890, 0.55], [VAN.x - 3.6, VAN.z, 2.4, 1.3, 0xfff0b0, 0.4], [wx(11), wz(19.6), 3, 1.6, 0xff9ad0, 0.4]], { y: 0.03, tex: soft, fog: true }));
    }

    // ----- moving things -----
    const Z0m = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), QI = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), RED = new THREE.Color('#FF4A3D'), _c = new THREE.Color();
    const inst = (geo, mat, k) => { const m = new THREE.InstancedMesh(keep(geo), mat, k); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < k; i++) { m.setMatrixAt(i, Z0m); m.setColorAt(i, RED); } world.add(m); return m; };
    const put = (m, i, x, y, z, sx, sy = sx, sz = sx) => m.setMatrixAt(i, M.compose(v3.set(x, y, z), QI, s3.set(sx, sy, sz)));
    // soft shadows under everybody (crew, goons, Gary, Ronnie); a coloured ring under every friend, a red one under a goon in sight
    const blobs = inst(flat(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: soft, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false })), n + NG + 2);
    const rings = inst(flat(new THREE.RingGeometry(0.5, 0.68, 28)), basic(0xffffff, 0.95), n + NG);
    for (let k = 0; k < n + NG + 2; k++) blobs.setColorAt(k, _c.set(0xffffff));
    // flashlight beams on the floor, one mesh for all of them: bright at the torch, gone at the end, red when he has seen someone
    const SEG = 12, coneG = new THREE.BufferGeometry(); { const k = Math.max(1, NG) * SEG * 9; coneG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k), 3)); coneG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(k), 3)); } keep(coneG);
    const cones = new THREE.Mesh(coneG, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); cones.frustumCulled = false; world.add(cones);
    const writeCones = () => {
      const a = coneG.attributes.position.array, cl = coneG.attributes.color.array; let k = 0;
      for (const g of goons) {
        if (g.ko > 0) continue;
        const v = g.st === 'chase' ? 1 : clamp(g.top, 0, 1), b = (mapSeen[g.k] ? 0.85 : 0.5), cr = b, cg = b * (0.86 - v * 0.7), cb = b * (0.45 - v * 0.35), ox = g.x + Math.sin(g.h) * 0.4, oz = g.z + Math.cos(g.h) * 0.4;
        let lx = 0, lz = 0, lf = 0;
        for (let s = 0; s <= SEG; s++) {
          const an = g.h - G_HALF + (2 * G_HALF) * s / SEG, L = rayLen(g.x, g.z, an, G_RANGE), x = g.x + Math.sin(an) * L, z = g.z + Math.cos(an) * L, f = 0.06 + 0.5 * (1 - L / G_RANGE);
          if (s) { a[k] = ox; a[k + 1] = 0.06; a[k + 2] = oz; a[k + 3] = lx; a[k + 4] = 0.06; a[k + 5] = lz; a[k + 6] = x; a[k + 7] = 0.06; a[k + 8] = z; cl[k] = cr; cl[k + 1] = cg; cl[k + 2] = cb; cl[k + 3] = cr * lf; cl[k + 4] = cg * lf; cl[k + 5] = cb * lf; cl[k + 6] = cr * f; cl[k + 7] = cg * f; cl[k + 8] = cb * f; k += 9; }
          lx = x; lz = z; lf = f;
        }
      }
      coneG.attributes.position.needsUpdate = coneG.attributes.color.needsUpdate = true; coneG.setDrawRange(0, k / 3);
    };
    // bits that fly when something lands: stars for a BONK, confetti for good news
    const NB = 70, bits = inst(new THREE.TetrahedronGeometry(0.16), basic(0xffffff, 1), NB), BIT = Array.from({ length: NB }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1 })); let bi = 0;
    const burst = (x, y, z, cols, k = 12, v = 4) => { for (let i = 0; i < k; i++) { const b = BIT[bi], a = Math.random() * PI * 2, s = v * (0.4 + Math.random() * 0.6); b.t = 0.6 + Math.random() * 0.4; b.x = x; b.y = y; b.z = z; b.vx = Math.cos(a) * s; b.vz = Math.sin(a) * s; b.vy = 2.5 + Math.random() * v * 0.7; b.s = 0.7 + Math.random() * 0.8; bits.setColorAt(bi, _c.set(cols[i % cols.length])); bi = (bi + 1) % NB; } bits.instanceColor.needsUpdate = true; };
    // goons: a striped jumper, a ski mask with eye holes, a bobble, a flashlight. One baked mesh each
    const goonGeo = k => {
      const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const bob = [0xff3d5a, 0xffd23a, 0x3fa0ff, 0x57d26b, 0xff6a2b, 0xb07cff, 0xffffff, 0xff6fb5][k % 8];
      for (let i = 0; i < 5; i++) body.add(P(new THREE.CylinderGeometry(0.3 + Math.sin(i / 4 * PI) * 0.09, 0.3 + Math.sin(i / 4 * PI) * 0.09, 0.15, 14), i % 2 ? 0x23232e : 0xf4f0e6, [0, 0.42 + i * 0.145, 0]));
      body.add(P(new THREE.SphereGeometry(0.33, 14, 10), 0x2c2c3a, [0, 1.36, 0]), P(new THREE.BoxGeometry(0.44, 0.13, 0.1), 0xf2d6b8, [0, 1.41, 0.27]), P(new THREE.SphereGeometry(0.055, 6, 5), 0x000000, [-0.1, 1.41, 0.32]), P(new THREE.SphereGeometry(0.055, 6, 5), 0x000000, [0.1, 1.41, 0.32]), P(new THREE.BoxGeometry(0.2, 0.06, 0.06), 0xe05050, [0, 1.23, 0.31]), P(new THREE.SphereGeometry(0.13, 9, 7), bob, [0, 1.74, 0]), P(new THREE.TorusGeometry(0.31, 0.05, 6, 16), bob, [0, 1.56, 0], { r: [PI / 2, 0, 0], s: [0.85, 0.85, 1] }),
        P(new THREE.CapsuleGeometry(0.09, 0.4, 3, 7), 0xf4f0e6, [0.42, 0.85, 0.2], { r: [PI / 2.4, 0, 0] }), P(new THREE.CapsuleGeometry(0.09, 0.36, 3, 7), 0xf4f0e6, [-0.42, 0.72, 0]), P(new THREE.CylinderGeometry(0.08, 0.1, 0.36, 9), 0xffb020, [0.42, 0.84, 0.55], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10), 0xfffbe0, [0.42, 0.84, 0.75], { r: [PI / 2, 0, 0] }),
        P(new THREE.CapsuleGeometry(0.13, 0.2, 3, 7), 0x3a4a6a, [-0.16, 0.2, 0]), P(new THREE.CapsuleGeometry(0.13, 0.2, 3, 7), 0x3a4a6a, [0.16, 0.2, 0]), P(new THREE.SphereGeometry(0.15, 8, 6), 0x1a1a22, [-0.16, 0.08, 0.07], { s: [0.9, 0.55, 1.4] }), P(new THREE.SphereGeometry(0.15, 8, 6), 0x1a1a22, [0.16, 0.08, 0.07], { s: [0.9, 0.55, 1.4] }));
      bake(body, [], { shadows: false }); world.add(g); return { g, body };
    };
    // the helmet cam sees each flashlight as a beam of light in the dark
    const beamGeo = keep(new THREE.ConeGeometry(Math.tan(G_HALF) * G_RANGE * 0.6, G_RANGE * 0.6, 18, 1, true)); beamGeo.translate(0, -G_RANGE * 0.3, 0); beamGeo.rotateX(-PI / 2 + 0.12);
    const beamMat = basic(0xfff0a0, 0.12, true), tagOf = (t, col) => { const s = keep(ctx.nameTag(t, col)); s.visible = false; world.add(s); return s; };
    const goons = ROUTES.slice(0, NG).map((rt, k) => {
      const pts = rt.map(([c, r]) => [wx(c), wz(r)]), m = goonGeo(k); m.g.scale.setScalar(CH_S * 0.98); const s = Math.floor(rnd() * pts.length);
      const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(0.42, 0.84, 0.78); beam.visible = false; m.g.add(beam); m.beam = beam;
      return { k, pts, i: (s + 1) % pts.length, x: pts[s][0], z: pts[s][1], h: 0, st: 'patrol', t: 0, base: 0, ko: 0, tgt: null, lose: 0, run: 0, tx: 0, tz: 0, sus: new Map(), top: 0, seenT: 0, fall: 0, tags: { q: tagOf('?', '#FFD23A'), x: tagOf('!', '#FF4A3D'), z: tagOf('zZz', '#9FD8EE') }, ...m, wob: rnd() * 6 };
    });
    // Gary: a body of his own, a pizza box, a chair and ropes where he is tied
    const spot0 = ROOM.spot, H = { x: wx(spot0[0]), z: wz(spot0[1]), h: 0, st: 'tied', untie: 0, lead: null, known: false, seenT: 0, sneak: false, vx: 0, vz: 0, grabs: 0 };
    H.ch = ctx.makeChar({ head: 0, arms: 0, legs: 0, color: 0 }, { shadows: false }); H.ch.root.scale.setScalar(CH_S); world.add(H.ch.root);
    { const box = new THREE.Group(); box.add(P(new THREE.BoxGeometry(0.6, 0.1, 0.6), 0xf0e2c0, [0, 0, 0.1]), P(new THREE.BoxGeometry(0.26, 0.01, 0.26), 0xd83a3a, [0, 0.055, 0.1])); bake(box, [], { shadows: false }); H.ch.hold(box); }
    H.tag = tagOf('GARY', '#FFD23A'); H.help = tagOf('HELP!', '#FF4A3D');
    const chair = new THREE.Group(); chair.add(P(new THREE.BoxGeometry(0.8, 0.1, 0.8), 0x9a6a3a, [0, 0.45, 0]), P(new THREE.BoxGeometry(0.8, 0.9, 0.1), 0x9a6a3a, [0, 0.95, -0.38]), ...[[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]].map(([a, c]) => P(new THREE.BoxGeometry(0.08, 0.45, 0.08), 0x6a4020, [a, 0.22, c])), P(new THREE.TorusGeometry(0.42, 0.05, 6, 18), 0xf0e0a0, [0, 0.95, 0], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.4, 0.05, 6, 18), 0xf0e0a0, [0, 1.15, 0], { r: [PI / 2, 0, 0] }));
    bake(chair, [], { shadows: false }); world.add(chair);
    // Big Ronnie in his bear suit (out of sight under the floor until act three: his shapes are made with everything else)
    const bear = new THREE.Group(), bearArms = [new THREE.Group(), new THREE.Group()]; {
      const br = 0x9a5a2e, lt = 0xe0b078, b = new THREE.Group(); b.add(P(new THREE.SphereGeometry(0.62, 18, 14), br, [0, 0.95, 0], { s: [1.05, 1.15, 0.95] }), P(new THREE.SphereGeometry(0.45, 14, 10), lt, [0, 0.9, 0.24], { s: [1, 1.15, 0.9] }), P(new THREE.SphereGeometry(0.52, 18, 14), br, [0, 1.92, 0]), P(new THREE.SphereGeometry(0.26, 12, 9), lt, [0, 1.8, 0.4], { s: [1.1, 0.85, 0.8] }), P(new THREE.SphereGeometry(0.09, 8, 6), 0x1a1010, [0, 1.88, 0.62]), P(new THREE.SphereGeometry(0.11, 8, 6), 0xffffff, [-0.2, 2.06, 0.42]), P(new THREE.SphereGeometry(0.11, 8, 6), 0xffffff, [0.2, 2.06, 0.42]), P(new THREE.SphereGeometry(0.055, 6, 5), 0xff2020, [-0.18, 2.05, 0.52]), P(new THREE.SphereGeometry(0.055, 6, 5), 0xff2020, [0.18, 2.05, 0.52]), P(new THREE.BoxGeometry(0.26, 0.05, 0.05), 0x2a1408, [-0.2, 2.21, 0.45], { r: [0, 0, -0.4] }), P(new THREE.BoxGeometry(0.26, 0.05, 0.05), 0x2a1408, [0.2, 2.21, 0.45], { r: [0, 0, 0.4] }), P(new THREE.BoxGeometry(0.3, 0.07, 0.05), 0x4a1010, [0, 1.68, 0.6]));
      for (const s of [-1, 1]) b.add(P(new THREE.SphereGeometry(0.18, 10, 8), br, [s * 0.38, 2.36, 0]), P(new THREE.SphereGeometry(0.1, 8, 6), lt, [s * 0.38, 2.36, 0.11]), P(new THREE.CapsuleGeometry(0.22, 0.2, 4, 9), br, [s * 0.28, 0.3, 0]), P(new THREE.SphereGeometry(0.24, 9, 7), br, [s * 0.28, 0.13, 0.12], { s: [1, 0.55, 1.35] }), P(new THREE.ConeGeometry(0.14, 0.26, 4), 0xff3d5a, [s * 0.15, 1.42, 0.5], { r: [0, 0, s * PI / 2] }));
      bearArms.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(s * 0.6, 1.4, 0); g.add(P(new THREE.CapsuleGeometry(0.19, 0.55, 4, 9), br, [0, -0.38, 0]), P(new THREE.SphereGeometry(0.23, 9, 7), lt, [0, -0.78, 0])); b.add(g); });
      bake(b, bearArms, { shadows: false }); bear.add(b); bear.scale.setScalar(1.45); bear.position.y = -20; world.add(bear);
    }
    const B = { on: false, x: 0, z: 0, h: 0, hp: 0, max: clamp(2 + Math.floor(n / 2), 2, 5), nap: 0, rest: 0, wind: 0, tgt: null, naps: 0, hit: 0, tag: tagOf('BIG RONNIE', '#FF7A5A'), vx: 0, vz: 0 };
    // the radio: in someone's hand, or on the floor with a ring round it
    const radioGeo = () => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(0.2, 0.34, 0.12), 0x2a2f36, [0, 0, 0]), P(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 5), 0x111111, [0.06, 0.34, 0]), P(new THREE.BoxGeometry(0.13, 0.08, 0.02), 0x7cff6b, [0, 0.07, 0.07])); bake(g, [], { shadows: false }); return g; };
    const radioHand = radioGeo(), radioFloor = radioGeo(); radioFloor.rotation.x = -PI / 2; radioFloor.scale.setScalar(2); radioFloor.visible = false; world.add(radioFloor);
    const radioRing = new THREE.Mesh(keep(flat(new THREE.RingGeometry(0.6, 0.78, 28))), basic(0x7cff6b, 0.9, true)); radioRing.position.y = 0.07; radioRing.visible = false; world.add(radioRing);
    const JAM = DOORS.map(([room, c], k) => ({ k, room, x: wx(c + 0.5), z: wz(8), t: 0, open: false })); // the back rooms' doors: where to stand to shove one
    const R = { holder: null, x: 0, z: 0, spotCd: 0, chatter: 0, line: 0, clues: 0, clueT: 0, alarm: false, idle: 0 };
    // the key cards: a big card that turns over a pool of light
    const KEYS = KEY_AT.map((at, k) => { const [c, r] = at[Math.floor(rnd() * at.length)], g = new THREE.Group(), col = k ? 0xff5ab4 : 0x4fd1ff; g.add(P(new THREE.BoxGeometry(0.75, 0.5, 0.07), col, [0, 0, 0]), P(new THREE.BoxGeometry(0.75, 0.12, 0.09), 0x14121c, [0, 0.12, 0]), P(new THREE.BoxGeometry(0.18, 0.14, 0.1), 0xffe08a, [-0.2, -0.1, 0])); bake(g, [], { shadows: false }); g.children[0].material = glowMat; world.add(g); const halo = new THREE.Mesh(keep(flat(new THREE.PlaneGeometry(2.6, 2.6))), keep(new THREE.MeshBasicMaterial({ map: soft, color: col, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }))); halo.position.y = 0.07; world.add(halo); return { k, x: wx(c), z: wz(r), g, halo, got: false, known: false, by: null }; });
    // an arrow that bounces over the thing to do next, and a ring that fills while somebody works on it
    const arrow = new THREE.Group(); arrow.add(P(new THREE.ConeGeometry(0.42, 0.7, 4), 0xffd23a, [0, 0.35, 0], { r: [PI, 0, 0] }), P(new THREE.BoxGeometry(0.28, 0.5, 0.28), 0xffd23a, [0, 0.9, 0], { r: [0, PI / 4, 0] })); bake(arrow, [], { shadows: false }); arrow.children[0].material = glowMat; arrow.visible = false; world.add(arrow);
    const progG = keep(new THREE.RingGeometry(0.95, 1.25, 48, 1, PI / 2, -PI * 2)); progG.rotateX(-PI / 2); const prog = new THREE.Mesh(progG, basic(0x7cff6b, 0.95)); prog.position.y = 0.09; prog.visible = false; world.add(prog);

    // ----- the crew -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(CH_S); world.add(ch.root);
      const tag = tagOf(seat.name, ctx.color(seat)), help = tagOf('HELP!', '#FF4A3D'); tag.visible = true;
      const sx = wx(9.5 + (i % 4) * 1.0), sz = wz(20 + Math.floor(i / 4) * 1.3);
      return { i, seat, ch, tag, help, ring: new THREE.Color(ctx.color(seat)), x: sx, z: sz, h: PI, vx: 0, vz: 0, down: false, rev: 0, wrig: 0, wriggles: 0, inv: 0, sneak: false, helpT: 0, warn: 0, chased: null, caught: 0, frees: 0, bonks: 0, spots: 0, unties: 0, keys: 0, pts: 0, bonkCd: 0, swing: 0, still: 0, lastMsg: '', screenKey: '', note: '', noteT: 0, botRooms: shuffle(BACK, rnd), botT: rnd(), botSpot: 0, brave: false, braveT: 0, idleT: 1 + rnd() * 4, nav: null };
    });
    const standing = () => { up.length = 0; for (const f of F) if (!f.down) up.push(f); return up; }, up = [];
    const near = (x, z, r, list = F) => { let b = null, bd = r; for (const f of list) { if (f.down) continue; const d = far(f.x, f.z, x, z); if (d < bd) { bd = d; b = f; } } return b; };
    let T0 = 0, phase = 'intro', pt = INTRO, tR = 0, won = false, W = innerWidth, Hh = innerHeight, layout = null, shake = 0, act = 1, crank = 0, front = 0, dark = 0, darkIn = -1, cut = null, swap = false, camH = PI;

    // ----- the HUD: the job along the top of the map, the helmet cam and the radio on the right -----
    hud.innerHTML = `<div class="hg-map"></div>
      <div class="hg-pip"><div class="hg-vig"></div><div class="hg-marks"></div><div class="hg-cam"><i></i><span>HELMET CAM</span></div><div class="hg-nosig">NO SIGNAL<small>somebody pick up the radio</small></div><div class="hg-cross"></div></div>
      <div class="hg-side"><div class="hg-title"><b>HOSTAGE</b><small>MEGA FUN BARN</small></div><div class="hg-clock"><small>PIZZA GETS COLD</small><b>3:00</b></div></div>
      <div class="hg-radio"><small>BIG RONNIE ON THE RADIO</small><p>…</p></div>
      <div class="hg-goal"><ol><li>KEYS</li><li>GARY</li><li>OUT</li></ol><b></b></div><div class="hg-roster"></div><div class="hg-card"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { clock: $('.hg-clock b'), clockBox: $('.hg-clock'), side: $('.hg-side'), map: $('.hg-map'), pip: $('.hg-pip'), marks: $('.hg-marks'), cam: $('.hg-cam span'), nosig: $('.hg-nosig'), radio: $('.hg-radio'), radioP: $('.hg-radio p'), goal: $('.hg-goal'), goalB: $('.hg-goal b'), acts: [...hud.querySelectorAll('.hg-goal li')], roster: $('.hg-roster'), card: $('.hg-card') };
    const MK = Array.from({ length: NG + 2 }, () => { const e = document.createElement('i'); el.marks.appendChild(e); return { e, on: false, txt: '' }; });
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let cardT = 0; const card = (big, small, color) => { if (phase === 'over') return; el.card.innerHTML = `<b style="color:${color || '#4FD1FF'}">${esc(big)}</b><small>${esc(small || '')}</small>`; el.card.className = 'hg-card on'; cardT = 1.9; };
    let goalKey = ''; const paintGoal = () => {
      const got = KEYS.filter(k => k.got).length, g = act === 1 ? (got < 2 ? `FIND THE KEY CARDS ${got}/2` : 'CRANK UP THE SHUTTER') : act === 2 ? (H.known ? 'UNTIE GARY' : 'FIND GARY') : H.st === 'tied' ? 'UNTIE GARY AGAIN' : front > 0 ? 'BREAK DOWN THE FRONT DOOR' : 'WALK GARY TO THE VAN';
      if (g !== goalKey) { goalKey = g; el.goalB.textContent = g; el.acts.forEach((e, i) => { e.className = i + 1 < act ? 'did' : i + 1 === act ? 'now' : ''; }); el.goal.classList.remove('pop'); void el.goal.offsetWidth; el.goal.classList.add('pop'); }
    };
    let rosterKey = ''; const paintRoster = () => {
      const k = F.map(f => (f.down ? 'x' : f === R.holder ? 'r' : 'o') + f.pts).join(); if (k === rosterKey) return; rosterKey = k;
      el.roster.innerHTML = F.map(f => `<span class="${f.down ? 'down' : ''}" style="--pc:${ctx.color(f.seat)}">${esc(f.seat.name)}<b>${f.down ? 'TIED' : f === R.holder ? 'RADIO' : f.pts}</b></span>`).join('');
    };
    const radioSay = (line, clue) => { el.radioP.innerHTML = esc(line).replace(/\[\[(.*?)\]\]/g, clue ? (_, s) => `<em>${'█'.repeat(Math.min(9, s.length))}</em>` : '$1'); el.radio.classList.remove('pop'); void el.radio.offsetWidth; el.radio.classList.add('pop'); };
    // the two rectangles: the big one on the left and the window on the right. In the dark they trade places
    function place() {
      const mw = Math.round(W * 0.655), pad = Math.max(8, Math.round(W * 0.01)), pw = W - mw - pad * 2, ph = Math.round(Math.min(pw * 0.94, Hh * 0.53)), top = Math.round(Hh * 0.125);
      const big = [0, 0, mw, Hh], small = [mw + pad, top, pw, ph], bigIn = [pad, Math.round(Hh * 0.13), mw - pad * 2, Math.round(Hh * 0.85)];
      layout = { mw, map: swap ? small : big, pip: swap ? bigIn : small };
      const box = (e, r) => Object.assign(e.style, { left: r[0] + 'px', top: r[1] + 'px', width: r[2] + 'px', height: r[3] + 'px' });
      box(el.pip, layout.pip); box(el.map, layout.map); hud.classList.toggle('hg-swap', swap);
      for (const e of [el.side, el.radio, el.roster]) Object.assign(e.style, { left: (mw + pad) + 'px', width: pw + 'px' });
      el.radio.style.top = (top + ph + pad) + 'px'; el.goal.style.width = mw + 'px'; el.card.style.left = mw / 2 + 'px';
      mapCam.aspect = layout.map[2] / layout.map[3]; mapCam.updateProjectionMatrix(); pipCam.aspect = layout.pip[2] / layout.pip[3]; pipCam.updateProjectionMatrix();
    }

    // ----- phones -----
    const phoneFor = f => {
      let key, ui;
      if (f.down) { key = 'down'; ui = { kind: 'stick', hint: 'ZIP-TIED: tap WRIGGLE fast, or a friend cuts you loose', buttons: [{ label: 'WRIGGLE', sub: 'not while a goon watches' }, { label: 'HELP!', sub: 'shout' }] }; }
      else if (R.holder === f) { const clue = R.clueT > 0; key = 'radio' + clue + (dark > 0); ui = { kind: 'stick', hint: clue ? `RONNIE SAID GARY IS IN THE ${ROOM.name}. SAY IT OUT LOUD!` : dark > 0 ? 'LIGHTS OUT: everyone sees through YOUR camera' : 'You have the RADIO: you are the helmet cam', theme: { acc: '#7CFF6B' }, buttons: [{ label: 'SPOT', sub: 'mark and dazzle goons' }, { label: 'PASS', sub: 'radio to a friend' }] }; }
      else { key = 'run'; ui = { kind: 'stick', hint: 'Halfway on the stick = sneak', buttons: [{ label: 'BONK', sub: 'from behind' }] }; }
      if (key !== f.screenKey) { f.screenKey = key; ctx.screen(f.seat, ui); }
    };
    const status = (f, msg) => { if (msg !== f.lastMsg) { f.lastMsg = msg; ctx.status(f.seat, { msg }); } };
    const statusAll = () => {
      for (const f of F) {
        if (R.holder === f && R.clueT > 0) status(f, `RONNIE: GARY IS IN THE ${ROOM.name}. SAY IT OUT LOUD!`);
        else status(f, f.down ? 'ZIP-TIED · WRIGGLE, or wait for a friend' : f.chased ? 'HE\'S AFTER YOU · RUN!' : f.noteT > 0 ? f.note : R.holder === f ? 'RADIO · you are the helmet cam' : H.st === 'free' && H.lead === f ? 'GARY IS FOLLOWING YOU · get to the van' : `${goalKey || 'FIND THE KEY CARDS'} · ${Math.max(0, Math.ceil(LIMIT - tR))}s`);
      }
    };
    const note = (f, s) => { f.note = s; f.noteT = 1.6; };

    // ----- the radio -----
    function giveRadio(f) {
      if (R.holder) R.holder.ch.hold(null);
      R.holder = f || null; R.idle = 0; radioFloor.visible = radioRing.visible = !f;
      if (f) { f.ch.hold(radioHand); el.cam.textContent = `HELMET CAM · ${f.seat.name}`; ctx.vibrate(f.seat, 150); camH = f.h; }
      el.nosig.classList.toggle('on', !f); el.pip.classList.toggle('dead', !f);
      for (const o of F) phoneFor(o); paintRoster();
    }
    function dropRadio(f) { R.x = f.x; R.z = f.z; radioFloor.position.set(f.x, 0.12, f.z); radioRing.position.set(f.x, 0.07, f.z); giveRadio(null); card('RADIO DOWN', 'somebody grab it', '#7CFF6B'); }
    function pass() {
      const f = R.holder; if (!f) return false; let to = null, bd = PASS_R; for (const o of F) if (o !== f && !o.down) { const d = far(o.x, o.z, f.x, f.z); if (d < bd) { bd = d; to = o; } }
      if (!to) { ctx.tone({ type: 'square', f0: 200, f1: 150, dur: 0.1, vol: 0.05 }); note(f, 'NOBODY CLOSE ENOUGH TO CATCH IT'); return false; }
      f.ch.st.squash = 0.4; giveRadio(to); to.ch.st.squash = 0.5; snd('hg-radio', 'ding', 0.5); ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.12, vol: 0.06 }); return true;
    }
    // what the helmet cam sees: inside its cone, in range, with nothing solid in between
    const camSees = (x, z) => { const f = R.holder; if (!f) return false; const dx = x - f.x, dz = z - f.z, d = far(x, z, f.x, f.z); if (d > CAM_RANGE || d < 0.01) return d < 0.01; if (Math.abs(wrap(Math.atan2(dx, dz) - f.h)) > CAM_HALF) return false; return los(f.x, f.z, x, z); };
    function spot() {
      const f = R.holder; if (!f || R.spotCd > 0 || phase !== 'sneak') return 0;
      R.spotCd = SPOT_CD; let k = 0;
      for (const g of goons) if (camSees(g.x, g.z + 0.001)) { if (g.seenT <= 0) k++; g.seenT = SPOT_T; }
      for (const c of KEYS) if (!c.got && !c.known && camSees(c.x, c.z)) { c.known = true; k++; card('KEY CARD', `${f.seat.name} spotted it`, '#FFD23A'); }
      if (camSees(H.x, H.z + 0.001) && !H.known) { H.known = true; k += 2; card('GARY FOUND', `${f.seat.name} spotted him in the ${roomAt(H.x, H.z)?.name || 'dark'}`, '#FFD23A'); }
      f.spots += k; f.pts += Math.min(3, k); if (k) ctx.vibrate(f.seat, 60);
      ctx.tone({ type: 'sine', f0: 1200, f1: k ? 1900 : 1300, dur: 0.1, vol: 0.06 }); el.pip.classList.remove('flash'); void el.pip.offsetWidth; el.pip.classList.add('flash');
      return k;
    }

    // ----- getting caught, freed, bonking -----
    function letGo(f) { for (const g of goons) if (g.st === 'chase' && g.tgt === f) { g.st = 'look'; g.t = LOOK_T; g.base = g.h; g.tgt = null; } }
    function catchCrew(f, g) {
      f.down = true; f.rev = 0; f.caught++; f.pts = Math.max(0, f.pts - 1); f.vx = f.vz = 0; f.ch.st.move = 'sit'; f.ch.st.squash = 1; f.chased = null; letGo(f);
      if (g) { g.st = 'grab'; g.t = GRAB_T; g.seenT = Math.max(g.seenT, 3); }
      if (R.holder === f) dropRadio(f); burst(f.x, 1.2, f.z, ['#ffffff', '#FF4A3D'], 10, 3);
      shake = 0.45; ctx.vibrate(f.seat, 500); snd('hg-zip', 'thud', 0.9); card('ZIP-TIED', pickOf(SAY.caught(f.seat.name)), ctx.color(f.seat)); f.screenKey = ''; f.wrig = 0; phoneFor(f); paintRoster();
      // (the goons getting everyone used to end it on the spot; now everyone can still wriggle out, and only the clock ends a rescue)
    }
    function looseF(f) { f.down = false; f.rev = 0; f.wrig = 0; f.inv = INV_T; f.ch.st.move = 'stand'; f.ch.st.vy = 3; ctx.vibrate(f.seat, 200); ctx.tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.3, vol: 0.08 }); phoneFor(f); paintRoster(); }
    function catchGary(g) {
      H.st = 'tied'; H.untie = UNTIE_T * 0.4; H.lead = null; H.grabs++; if (g) { g.st = 'grab'; g.t = GRAB_T; g.tgt = null; g.seenT = Math.max(g.seenT, 3); } letGo(H);
      card('GARY GOT GRABBED', 'tie him loose again', '#FF4A3D'); snd('hg-zip', 'thud', 0.9); shake = 0.4; burst(H.x, 1.2, H.z, ['#FFD23A', '#FF4A3D'], 12, 3);
    }
    const facing = (g, x, z) => Math.abs(wrap(Math.atan2(x - g.x, z - g.z) - g.h)) < 1.1;
    function bonk(f) {
      if (f.bonkCd > 0) return false; f.bonkCd = 0.4; f.swing = 0.3;
      if (B.on && B.nap <= 0 && far(B.x, B.z, f.x, f.z) < 2.2) { // Big Ronnie takes a few
        f.h = Math.atan2(B.x - f.x, B.z - f.z); const d = far(B.x, B.z, f.x, f.z) || 1; B.hp--; B.hit = 1; B.wind = 0; B.rest = Math.max(B.rest, 0.35); B.vx = (B.x - f.x) / d * 5; B.vz = (B.z - f.z) / d * 5; f.bonks++; f.pts++; shake = 0.35; snd('hg-bonk', 'thud', 1); ctx.vibrate(f.seat, 60); burst(B.x, 2.6, B.z, ['#FFD23A', '#ffffff'], 10, 4); ctx.tone({ type: 'square', f0: 140, f1: 50, dur: 0.2, vol: 0.1 });
        if (B.hp <= 0) { B.nap = B_NAP; B.hp = B.max; B.naps++; B.wind = 0; shake = 0.8; burst(B.x, 2, B.z, ['#FFD23A', '#ffffff', '#4FD1FF'], 22, 6); card('RONNIE IS NAPPING', 'go go go', '#FFD23A'); snd('hg-door', 'thud', 1); }
        return true;
      }
      let best = null, bd = BONK_R; for (const g of goons) { if (g.ko > 0) continue; const d = far(g.x, g.z, f.x, f.z); if (d < bd) { bd = d; best = g; } }
      if (!best) { ctx.tone({ type: 'triangle', f0: 300, f1: 220, dur: 0.08, vol: 0.05 }); return false; }
      f.h = Math.atan2(best.x - f.x, best.z - f.z);
      if (best.st === 'chase' && best.tgt === f && facing(best, f.x, f.z) && standing().length > 1) { ctx.tone({ type: 'square', f0: 260, f1: 180, dur: 0.12, vol: 0.06 }); note(f, 'HE SEES YOU · a friend has to bonk him'); burst(f.x, 1.6, f.z, ['#8899aa'], 4, 2); return false; }
      best.ko = KO_T; best.st = 'ko'; best.sus.clear(); best.top = 0; best.tgt = null; best.fall = 0; best.seenT = Math.max(best.seenT, 2.5); best.away = Math.atan2(best.x - f.x, best.z - f.z);
      f.bonks++; f.pts++; shake = 0.35; ctx.vibrate(f.seat, 60); snd('hg-bonk', 'thud', 1); burst(best.x, 2, best.z, ['#FFD23A', '#ffffff', ctx.color(f.seat)], 14, 4.5); ctx.tone({ type: 'square', f0: 180, f1: 60, dur: 0.18, vol: 0.1 }); card('BONK', pickOf(SAY.bonk(f.seat.name)), ctx.color(f.seat));
      return true;
    }
    // a noise: goons who can walk there come and have a look
    function noise(x, z, r) { for (const g of goons) { if (g.ko > 0 || g.st === 'chase' || g.st === 'grab') continue; const k = steps(g.x, g.z, x, z); if (k >= 0 && k < r) { g.st = 'check'; g.tx = x; g.tz = z; g.t = 7; } } }
    function end(ok, why) {
      if (phase === 'over') return;
      el.card.className = 'hg-card'; el.goal.style.visibility = 'hidden'; dark = 0; phase = 'over'; won = ok; pt = TEST ? 1.5 : 5;
      for (const f of F) { if (!ok) f.take = Math.min(5, Math.min(3, f.caught) + 2); else f.take = Math.min(3, f.caught); f.ch.st.move = ok ? (f.down ? 'sit' : 'cheer') : f.down ? 'sit' : 'sulk'; }
      if (ok) { H.st = 'out'; H.ch.st.move = 'cheer'; snd('hg-win', 'ding', 0.8); burst(H.x, 1.5, H.z, ['#FFD23A', '#4FD1FF', '#FF5AB4', '#7CFF6B'], 40, 7); }
      ctx.banner(ok ? 'GARY IS SAFE' : 'RONNIE KEEPS GARY', ok ? '"...you guys didn\'t tip." — Gary' : why, pt);
      radioSay(ok ? 'Fine. FINE. Keep Gary. I never liked Gary. ...Can I at least keep the pizza?' : 'Gary lives here now. Gary is my best friend. Isn\'t that right, Gary? Gary?', false);
      el.card.innerHTML = `<b>CREW SCORES</b>${[...F].sort((a, b) => b.pts - a.pts).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${f.pts}</em></p>`).join('')}`; el.card.className = 'hg-card on board'; cardT = pt;
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: ok ? 'Gary is out' : 'Gary is still in there', body: `${f.caught ? `Zip-tied ${f.caught}×. ` : ''}Drink ${f.take}.` });
    }
    function finish() {
      const best = Math.max(...F.map(f => f.pts)), top = won ? F.filter(f => f.pts === best) : [];
      G.results = F.map(f => ({ id: f.seat.uid, take: f.take, give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.unties ? 'untied Gary' : '', f.keys ? 'found a key card' : '', f.frees ? `freed ${f.frees}` : '', f.bonks ? `${f.bonks} bonk${f.bonks > 1 ? 's' : ''}` : '', f.spots ? `spotted ${f.spots}` : '', f.caught ? `zip-tied ${f.caught}×` : ''].filter(Boolean).join(' · ') || 'stayed in the shadows' }));
      G.headline = won ? `${top.map(f => f.seat.name).join(' & ')} got Gary out` : 'Big Ronnie keeps Gary (and the pizza)';
      G.done = true;
    }

    // ----- the three acts -----
    const openDoor = d => { if (d.open) return; d.open = true; const c = DOORS[d.k][1]; if (grid[7][c] === 'D') grid[7][c] = grid[7][c + 1] = '.'; FIELDS.clear(); };
    const lockFront = on => { front = on ? 0.001 : 0; for (let c = DOOR[0]; c <= DOOR[1]; c++) grid[18][c] = on ? 'F' : '.'; FIELDS.clear(); if (on) for (const o of [...F, H]) if (Math.abs(o.z - wz(18)) < 0.9 && Math.abs(o.x - wx(11)) < 2) o.z = o.z > wz(18) ? wz(19) : wz(17); };
    const openCells = ch => { for (const row of grid) for (let c = 0; c < GW; c++) if (row[c] === ch) row[c] = '.'; FIELDS.clear(); };
    function toAct(k) {
      if (k >= 2 && act < 2) { act = 2; openCells('G'); snd('hg-door', 'thud', 1); shake = 0.6; R.line = 1; R.chatter = Math.min(R.chatter, TEST ? 4 : 5); darkIn = TEST ? -1 : 6 + rnd() * 3; for (const c of KEYS) c.got = true; }
      if (k >= 3 && act < 3) {
        act = 3; openCells('E'); for (const d of JAM) openDoor(d); lockFront(true); snd('hg-door', 'thud', 0.8); R.alarm = true; hud.classList.add('hg-hunt'); darkIn = -1; if (dark > 0) dark = 0.01;
        radioSay('Hey. HEY. Where is Gary? Boys! Somebody took my hostage! Hold my nachos. I am coming down there MYSELF.', false); R.chatter = TEST ? 6 : 14;
        // he comes in at the end of the hallway that is further from Gary
        B.on = true; B.x = wx(H.x > 0 ? 2 : 20); B.z = wz(8.5); B.h = H.x > 0 ? PI / 2 : -PI / 2; B.hp = B.max; B.rest = 0.6;
        cut = { t: TEST ? 0.3 : 2.8, x: B.x, z: B.z }; ctx.banner('BIG RONNIE', 'in a bear suit · he wants his hostage back', TEST ? 0.3 : 2.6); ctx.tone({ type: 'sawtooth', f0: 90, f1: 60, dur: 0.9, vol: 0.12 }); for (const f of F) ctx.vibrate(f.seat, 300);
      }
      paintGoal();
    }
    function stepJob(dt) {
      if (act === 1) {
        for (const c of KEYS) { if (c.got) continue;
          if (!c.known) { for (const f of standing()) if (far(f.x, f.z, c.x, c.z) < 4.5 && los(f.x, f.z, c.x, c.z)) c.known = true; }
          const f = near(c.x, c.z, 0.95); if (f) { c.got = true; c.by = f; f.keys++; f.pts += 2; f.ch.st.vy = 3.2; burst(c.x, 1.2, c.z, [c.k ? '#FF5AB4' : '#4FD1FF', '#ffffff'], 16, 4); ctx.tone({ type: 'sine', f0: 700, f1: 1500, dur: 0.22, vol: 0.09 }); ctx.vibrate(f.seat, 150); card('KEY CARD', KEYS.every(k => k.got) ? 'that\'s both · crank up the shutter' : `${f.seat.name} has one · one to go`, ctx.color(f.seat)); } }
        if (KEYS.every(c => c.got)) {
          let k = 0; for (const f of standing()) if (Math.abs(f.x - wx(11)) < 1.9 && f.z > wz(10) && f.z < wz(12) + 0.6) k++;
          if (k) { const was = Math.floor(crank * 2.5); crank += dt * many(k); if (Math.floor(crank * 2.5) !== was) { ctx.tone({ type: 'square', f0: 90 + crank * 22, f1: 70 + crank * 22, dur: 0.09, vol: 0.07 }); shake = Math.max(shake, 0.12); } if (crank - dt <= 0.6 && crank > 0.6) { noise(wx(11), wz(12), 14); radioSay('What is that noise? Boys. BOYS. Somebody is at the shutter.', false); } } else crank = Math.max(0, crank - dt * 0.4);
          if (crank >= CRANK_T) { toAct(2); card('SHUTTER UP', 'Gary is in one of the back rooms', '#FFD23A'); burst(wx(11), 1.5, wz(10), ['#FFC23A', '#ffffff'], 20, 5); }
        }
      }
      if (act === 2) for (const d of JAM) { if (d.open) continue; let k = 0; for (const f of up) if (!f.down && Math.abs(f.x - d.x) < 1.1 && Math.abs(f.z - d.z) < 0.75) { k++; f.shove = d; } // a shoulder to a jammed door
        if (!k) { d.t = Math.max(0, d.t - dt * 0.5); continue; } const was = Math.floor(d.t * 2.2); d.t += dt * many(k); if (Math.floor(d.t * 2.2) !== was) { ctx.tone({ type: 'square', f0: 110, f1: 60, dur: 0.1, vol: 0.09 }); shake = Math.max(shake, 0.15); for (const f of up) if (f.shove === d) f.ch.st.squash = 0.5; }
        if (d.t >= SHOVE_T) { openDoor(d); noise(d.x, d.z, 13); snd('hg-door', 'thud', 0.9); shake = 0.45; burst(d.x, 1, wz(7), ['#9c5a34', '#c88a54'], 16, 5); card('DOOR DOWN', ROOMS[d.room].name, '#FFD23A'); } }
      if (front > 0) { let k = 0; for (const f of up) if (!f.down && Math.abs(f.x - wx(11)) < 1.7 && Math.abs(f.z - wz(18)) < 1.55) { k++; f.shove = JAM; }
        if (k) { const was = Math.floor(front * 2.2); front += dt * many(k); if (Math.floor(front * 2.2) !== was) { ctx.tone({ type: 'square', f0: 100, f1: 50, dur: 0.12, vol: 0.1 }); shake = Math.max(shake, 0.2); for (const f of up) if (f.shove === JAM) f.ch.st.squash = 0.5; } } else front = Math.max(0.001, front - dt * 0.3);
        if (front >= FRONT_T) { lockFront(false); snd('hg-door', 'thud', 1); shake = 0.7; burst(wx(11), 1, wz(18), ['#e04a3a', '#f4e8e0', '#FFD23A'], 26, 6); card('FRONT DOOR DOWN', 'run for it', '#FFD23A'); } }
      for (const f of F) f.shove = null;
      // Ronnie finds the fuse box: the map goes dark and the helmet cam is the big picture
      if (act === 2 && darkIn > 0 && H.st === 'tied' && (darkIn -= dt) <= 0) lightsOut();
      if (dark > 0 && (dark -= dt) <= 0) { dark = 0; ctx.tone({ type: 'sine', f0: 200, f1: 800, dur: 0.3, vol: 0.08 }); card('LIGHTS ON', 'somebody found the fuse box', '#FFD23A'); for (const f of F) phoneFor(f); }
    }
    function lightsOut() { dark = TEST ? 4 : DARK_T; darkIn = -1; snd('hg-door', 'thud', 1); ctx.tone({ type: 'sawtooth', f0: 220, f1: 40, dur: 0.8, vol: 0.1 }); ctx.banner('LIGHTS OUT', R.holder ? `follow ${R.holder.seat.name}'s helmet cam` : 'find the radio', TEST ? 0.6 : 2.2); radioSay('I found the fuse box. Let\'s see how you like the dark. ...Boys, where are you. I can\'t see.', false); for (const f of F) { ctx.vibrate(f.seat, 200); phoneFor(f); } }

    // ----- goons -----
    const walk = (g, tx, tz, sp, dt) => { const s = steer(g.x, g.z, tx, tz), dx = s.x - g.x, dz = s.z - g.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 1e-4) return; const dh = wrap(Math.atan2(dx, dz) - g.h); g.h += clamp(dh, -7 * dt, 7 * dt); const m = Math.min(d, sp * (Math.abs(dh) < 0.9 ? 1 : 0.35) * dt); g.x += dx / d * m; g.z += dz / d * m; };
    const lookAbout = (g, k = 1) => { g.st = 'look'; g.t = LOOK_T * k; g.base = g.h; g.tgt = null; };
    function stepGoons(dt) {
      for (const f of F) f.chased = null;
      const fast = R.alarm ? 1.25 : 1;
      for (const g of goons) {
        g.seenT = Math.max(0, g.seenT - dt);
        if (g.ko > 0) { g.fall = Math.min(1, g.fall + dt * 5); g.ko -= dt; if (g.ko <= 0) { g.fall = 0; lookAbout(g, 1.5); } continue; }
        if (g.st === 'grab') { g.t -= dt; if (g.t <= 0) lookAbout(g); continue; }
        if (g.st === 'chase') { // he has seen somebody and comes running, until he has them or has lost them
          const t = g.tgt; g.run -= dt; g.top = 1;
          if (!t || (t === H ? H.st !== 'free' : t.down || t.inv > 0) || g.run <= 0 || t.z > wz(GH) - 0.3) { g.sus.clear(); lookAbout(g, 1.4); continue; }
          if (los(g.x, g.z, t.x, t.z)) { g.tx = t.x; g.tz = t.z; g.lose = 0; } else g.lose += dt;
          if (g.lose > 1.5) { g.sus.clear(); lookAbout(g, 1.6); if (t !== H) note(t, 'YOU LOST HIM'); continue; }
          if (t !== H) t.chased = g; const d = far(g.x, g.z, t.x, t.z);
          if (d < CATCH_R) { g.sus.clear(); if (t === H) catchGary(g); else catchCrew(t, g); continue; }
          walk(g, g.tx, g.tz, G_CHASE * (R.alarm ? 1.06 : 1) * (g.seenT > 0 ? 0.8 : 1), dt); continue;
        }
        // eyes first: who is in the beam, and for how long. Ears: somebody running close behind him
        let top = null, topV = 0;
        for (let i = 0; i <= F.length; i++) {
          const t = i < F.length ? F[i] : H; if (i < F.length ? t.down || t.inv > 0 : H.st !== 'free') { g.sus.delete(t); continue; }
          const d = far(t.x, t.z, g.x, g.z); let v = g.sus.get(t) || 0, seen = false;
          if (d < G_RANGE && t.z < wz(GH) - 0.4) {
            const inBeam = d < 0.8 || Math.abs(wrap(Math.atan2(t.x - g.x, t.z - g.z) - g.h)) < G_HALF, moving = t.vx * t.vx + t.vz * t.vz > 0.1, loud = moving && !t.sneak && d < 2.2;
            if ((inBeam || loud) && los(g.x, g.z, t.x, t.z)) { seen = true; v += dt * (inBeam ? G_RATE * (t.sneak ? 0.45 : 1) * (moving ? 1 : 0.6) * (1 + 1.7 * (1 - d / G_RANGE)) : 0.7) * (g.seenT > 0 ? 0.5 : 1) * (dark > 0 ? 0.7 : 1); }
          }
          if (!seen) { if (!v) continue; v -= dt * 0.45; }
          if (v <= 0) { g.sus.delete(t); continue; } g.sus.set(t, v);
          if (v > topV) { topV = v; top = t; }
        }
        g.top = topV;
        if (top && topV >= 1) { g.st = 'chase'; g.tgt = top; g.tx = top.x; g.tz = top.z; g.run = 6; g.lose = 0; g.hop = 1; if (top !== H) { ctx.vibrate(top.seat, 250); } ctx.tone({ type: 'square', f0: 420, f1: 700, dur: 0.16, vol: 0.09 }); continue; }
        if (top && topV > 0.3) { const want = Math.atan2(top.x - g.x, top.z - g.z); g.h += clamp(wrap(want - g.h), -3 * dt, 3 * dt); continue; } // something is there: stop and stare at it
        if (G.hold) continue;
        if (g.st === 'look') { g.t -= dt; g.h = g.base + Math.sin((LOOK_T - g.t) / LOOK_T * PI * 2) * 0.9; if (g.t <= 0) g.st = 'patrol'; continue; }
        if (g.st === 'check') { g.t -= dt; if (g.t <= 0 || far(g.x, g.z, g.tx, g.tz) < 1.2) lookAbout(g, 1.8); else walk(g, g.tx, g.tz, G_V * 1.5, dt); continue; }
        const p = g.pts[g.i];
        if (far(g.x, g.z, p[0], p[1]) < 0.08) { g.x = p[0]; g.z = p[1]; g.i = (g.i + 1) % g.pts.length; lookAbout(g, R.alarm ? 0.5 : 1); g.st = 'look'; continue; }
        walk(g, p[0], p[1], G_V * fast, dt);
      }
    }
    // Big Ronnie: he always knows where Gary is, he is slow, and he winds up before he grabs
    function stepBear(dt) {
      if (!B.on) return; B.hit = Math.max(0, B.hit - dt * 4);
      if (B.vx || B.vz) { B.x += B.vx * dt; B.z += B.vz * dt; const k = Math.max(0, 1 - dt * 9); B.vx *= k; B.vz *= k; if (B.vx * B.vx + B.vz * B.vz < 0.02) B.vx = B.vz = 0; circleOut(B, 0.48); }
      if (B.nap > 0) { B.nap -= dt; if (B.nap <= 0) { B.rest = 0.8; ctx.tone({ type: 'sawtooth', f0: 70, f1: 110, dur: 0.6, vol: 0.1 }); } return; }
      if (B.rest > 0) { B.rest -= dt; return; } if (G.hold) return;
      let t = null, bd = 1e9; for (const f of F) if (!f.down && f.inv <= 0) { const d = far(f.x, f.z, B.x, B.z); if (d < bd) { bd = d; t = f; } } if (H.st === 'free') { const d = far(H.x, H.z, B.x, B.z); if (d * 0.6 < bd) { bd = d; t = H; } }
      if (!t) return; const d = far(t.x, t.z, B.x, B.z);
      if (B.wind > 0) { B.wind -= dt; const want = Math.atan2(t.x - B.x, t.z - B.z); B.h += clamp(wrap(want - B.h), -3 * dt, 3 * dt); if (B.wind <= 0) { shake = Math.max(shake, 0.3); snd('hg-zip', 'thud', 0.7); if (d < 1.75) { if (t === H) { catchGary(null); B.rest = 3; } else { catchCrew(t, null); B.rest = 1.8; } } else B.rest = 0.9; } return; }
      if (d < 1.5) { B.wind = 0.55; ctx.tone({ type: 'sawtooth', f0: 110, f1: 190, dur: 0.4, vol: 0.09 }); return; }
      const s = steer(B.x, B.z, t.x, t.z), dx = s.x - B.x, dz = s.z - B.z, m = Math.sqrt(dx * dx + dz * dz) || 1, sp = Math.min(m, B_V * dt); B.x += dx / m * sp; B.z += dz / m * sp; B.h += clamp(wrap(Math.atan2(dx, dz) - B.h), -6 * dt, 6 * dt);
    }

    // ----- moving people -----
    function circleOut(o, r) {
      for (let it = 0; it < 2; it++) {
        const c0 = Math.floor(o.x + GW / 2), r0 = Math.floor(o.z + GH / 2);
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const c = c0 + dc, rr = r0 + dr; if (!blocked(c, rr)) continue;
          const bx0 = wx(c) - 0.5, bz0 = wz(rr) - 0.5, px = clamp(o.x, bx0, bx0 + 1), pz = clamp(o.z, bz0, bz0 + 1), dx = o.x - px, dz = o.z - pz, d = Math.sqrt(dx * dx + dz * dz);
          if (d < r) { if (d > 1e-5) { o.x = px + dx / d * r; o.z = pz + dz / d * r; } else { o.x = wx(c0); o.z = wz(r0); } }
        }
      }
    }
    // bots: do the act's job, free friends on the way, back off from a beam. They pick a job and stay on it a while, and they are not very brave
    const BM = { x: 0, y: 0, press: false, sneak: false };
    const go = (f, tx, tz, stop = 0.5) => { if (far(tx, tz, f.x, f.z) < stop) { BM.x = BM.y = 0; return; } const s = steer(f.x, f.z, tx, tz); BM.x = s.x - f.x; BM.y = -(s.z - f.z); };
    function botMove(f, dt) {
      BM.x = BM.y = 0; BM.press = BM.sneak = false; if ((f.braveT -= dt) <= 0) { f.braveT = 1.2; f.brave = Math.random() < 0.35; }
      let fear = f.chased, fv = fear ? 1 : 0; if (!fear) for (const g of goons) { const v = g.sus.get(f) || 0; if (v > fv) { fv = v; fear = g; } }
      if (B.on && B.nap <= 0 && far(B.x, B.z, f.x, f.z) < (B.wind > 0 ? 2.4 : 0)) { fear = B; fv = 1; }
      if (fear && fv > 0.25) { let bx = 0, bz = 0, bd = -1; const c = Math.floor(f.x + GW / 2), r = Math.floor(f.z + GH / 2); for (const [dc, dr] of N8) { if (blocked(c + dc, r + dr) || (dc && dr && (blocked(c + dc, r) || blocked(c, r + dr)))) continue; const x = wx(c + dc), z = wz(r + dr), d = far(x, z, fear.x, fear.z) + (blocked(c + dc * 2, r + dr * 2) ? 0 : 0.7); if (d > bd) { bd = d; bx = x; bz = z; } } BM.x = bx - f.x; BM.y = -(bz - f.z); return; }
      if ((f.idleT -= dt) <= 0) f.idleT = f.idleT < -1.4 ? 2.5 + Math.random() * 4 : f.idleT; if (f.idleT <= 0 && H.lead !== f) return; // (stops for a second now and then, the way people do)
      let downF = null, dd = 8; for (const o of F) if (o.down && o !== f) { const d = far(o.x, o.z, f.x, f.z); if (d < dd && (!(o.i % 2 === f.i % 2) || d < 4)) { dd = d; downF = o; } }
      if (H.st === 'free' && H.lead === f) go(f, wx(11), front > 0 ? wz(17) : wz(21), 0.3);
      else if (front > 0 && f.i % 3 === 0 && f.z < wz(18)) go(f, wx(10), wz(17), 0.3);
      else if (downF) go(f, downF.x + 0.6, downF.z);
      else if (act === 1) {
        if (KEYS.every(k => k.got)) go(f, wx(10 + f.i % 3), wz(11), 0.3);
        else { const k = KEYS[f.i % 2].got ? KEYS[1 - f.i % 2] : KEYS[f.i % 2]; if (k.known) go(f, k.x, k.z, 0.2); else { const at = KEY_AT[k.k], p = at[Math.floor(T0 / 6 + f.i) % at.length]; go(f, wx(p[0]), wz(p[1]), 1.2); } }
      } else if (H.st === 'tied' && (H.known || act === 3 || (R.clues > 0 && f.botT > 0.7)) && steps(f.x, f.z, H.x, H.z) >= 0) go(f, H.x + (f.i % 2 ? 0.7 : 0), H.z + (f.i % 2 ? 0 : 0.7), 0.4);
      else if (H.st === 'free') { if (B.on && B.nap <= 0 && f.i % 2 && far(B.x, B.z, f.x, f.z) < 9) go(f, B.x, B.z, 1.5); else go(f, H.x, H.z, 1.6); }
      else { const Rm = ROOMS[f.botRooms[0]], tx = wx(Rm.spot[0]), tz = wz(Rm.spot[1]); if (far(tx, tz, f.x, f.z) < 2.4) f.botRooms.push(f.botRooms.shift()); if (steps(f.x, f.z, tx, tz) >= 0) go(f, tx, tz, 1); else { const d = JAM.find(d => d.room === f.botRooms[0]); go(f, d.x + (f.i % 2 ? 0.4 : -0.4), d.z, 0.35); } }
      for (const g of goons) if (g.ko <= 0) { const d = far(g.x, g.z, f.x, f.z); if (d < 4.5) BM.sneak = !(g.st === 'chase'); if (f.brave && f.bonkCd <= 0 && d < BONK_R * 0.9 && g.tgt !== f && !facing(g, f.x, f.z)) BM.press = true; }
      if (B.on && B.nap <= 0 && f.bonkCd <= 0 && far(B.x, B.z, f.x, f.z) < 2 && Math.random() < dt * 1.6) BM.press = true;
      if (act === 3) BM.sneak = false;
    }
    function moveCrew(dt, hunting) {
      for (const f of F) {
        const isBot = f.seat.bot && !G.botsOff && hunting, k = f.seat.bot ? IDLE : ctx.ctl(f.seat); if (isBot) botMove(f, dt);
        let sx = isBot ? BM.x : k.x, sy = isBot ? BM.y : k.y; const press = isBot ? (f.down ? Math.random() < dt * 4 : BM.press) : k.pressed(0), press2 = isBot ? false : k.pressed(1); // (a zip-tied bot wriggles about four times a second)
        if (isBot) { const m = Math.sqrt(sx * sx + sy * sy); if (m > 0) { const s = (BM.sneak ? 0.5 : 0.72) / m; sx *= s; sy *= s; } }
        f.inv = Math.max(0, f.inv - dt); f.helpT -= dt; f.bonkCd -= dt; f.swing = Math.max(0, f.swing - dt); f.noteT -= dt;
        if (!hunting) { f.vx = f.vz = 0; if (phase !== 'over' && !f.down) f.ch.st.move = 'stand'; continue; }
        if (f.down) {
          if (press2 && f.helpT <= 0) { f.helpT = 1.5; ctx.tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.15, vol: 0.06 }); }
          f.wrig = Math.max(0, f.wrig - dt * WRIG_LOSE); // (slips back before this frame's tap, or a full bar would never reach 1)
          if (press) { // WRIGGLE: a tap works the zip-ties loose, unless a goon is standing right there
            if (goons.some(g => g.ko <= 0 && far(g.x, g.z, f.x, f.z) < WATCH_R)) { if (f.helpT <= 0.9) { ctx.tone({ type: 'square', f0: 160, f1: 120, dur: 0.07, vol: 0.04 }); f.helpT = Math.max(f.helpT, 0.9); } }
            else { f.wrig = Math.min(1, f.wrig + 1 / WRIG_N); f.ch.st.squash = 0.3; ctx.tone({ type: 'triangle', f0: 240 + f.wrig * 500, f1: 300 + f.wrig * 500, dur: 0.05, vol: 0.035 }); }
          }
          if (f.wrig >= 1) { looseF(f); f.wriggles++; card('LOOSE', `${f.seat.name} wriggled out of the zip-ties`, ctx.color(f.seat)); continue; }
          const helper = near(f.x, f.z, FREE_R);
          if (helper) f.rev += dt; else f.rev = Math.max(0, f.rev - dt * 0.5);
          if (f.rev >= FREE_T) { looseF(f); helper.frees++; helper.pts++; card('FREE', pickOf(SAY.free(helper.seat.name, f.seat.name)), ctx.color(f.seat)); }
          continue;
        }
        const m = Math.min(1, Math.sqrt(sx * sx + sy * sy)); f.sneak = m > 0.1 && m < 0.62; f.still = m > 0.1 || press || press2 ? 0 : f.still + dt;
        const sp = f.sneak ? SNEAK : RUN * Math.min(1, m * 1.15), a = Math.min(1, dt * 20);
        if (m > 0.1) { f.vx += (sx / m * sp - f.vx) * a; f.vz += (-sy / m * sp - f.vz) * a; if (f.swing <= 0) f.h += clamp(wrap(Math.atan2(sx, -sy) - f.h), -12 * dt, 12 * dt); }
        else { f.vx *= Math.max(0, 1 - dt * 18); f.vz *= Math.max(0, 1 - dt * 18); }
        f.x += f.vx * dt; f.z += f.vz * dt;
        if (R.holder === f) { if (press) spot(); if (press2) pass(); if (isBot && (f.botSpot -= dt) <= 0) { f.botSpot = 2.5; if (goons.some(g => camSees(g.x, g.z)) || camSees(H.x, H.z)) spot(); } }
        else if (press) bonk(f);
        if (f.swing > 0) { f.ch.st.move = 'swing'; f.ch.st.swingT = 1 - f.swing / 0.3; } else { f.ch.st.move = m > 0.1 ? (f.sneak ? 'duck' : f.chased ? 'panic' : 'run') : 'stand'; f.ch.st.rate = f.sneak ? 7 : 13; }
        if (!R.holder && far(R.x, R.z, f.x, f.z) < 1) { giveRadio(f); card('GOT THE RADIO', f.seat.name, '#7CFF6B'); snd('hg-radio', 'ding', 0.5); }
      }
      // a holder who has put the phone down: after a while the radio goes to whoever is closest
      if (hunting && R.holder && !G.hold && !R.holder.seat.bot && n > 1) { if (R.holder.still > 25 && (R.idle -= dt) <= 0) { R.idle = 2; pass(); } }
      // crew push each other apart
      const live = standing();
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      for (const f of F) circleOut(f, RAD);
    }
    function stepGary(dt, hunting) {
      if (!hunting) return;
      // anyone near enough to see him (or the cam's SPOT) knows where he is
      if (!H.known && H.st === 'tied' && standing().some(f => far(f.x, f.z, H.x, H.z) < 4 && los(f.x, f.z, H.x, H.z))) { H.known = true; card('GARY FOUND', `in the ${roomAt(H.x, H.z)?.name || 'dark'}`, '#FFD23A'); ctx.tone({ type: 'sine', f0: 500, f1: 1000, dur: 0.25, vol: 0.08 }); }
      if (H.st === 'tied') {
        let k = 0; for (const f of standing()) if (far(f.x, f.z, H.x, H.z) < FREE_R + 0.3) k++;
        if (k) { H.known = true; const was = Math.floor(H.untie * 3); H.untie += dt * many(k); if (Math.floor(H.untie * 3) !== was) ctx.tone({ type: 'triangle', f0: 300 + H.untie * 90, f1: 340 + H.untie * 90, dur: 0.06, vol: 0.05 }); } else H.untie = Math.max(0, H.untie - dt * 0.3);
        if (H.untie >= UNTIE_T) {
          H.st = 'free'; H.untie = 0; H.ch.st.vy = 3.5; for (const f of standing()) if (far(f.x, f.z, H.x, H.z) < FREE_R + 0.3 && !H.grabs) { f.unties++; f.pts += 2; }
          card('GARY IS LOOSE', 'he follows the nearest friend · get him to the van', '#FFD23A'); burst(H.x, 1.4, H.z, ['#FFD23A', '#ffffff'], 20, 5); ctx.tone({ type: 'sine', f0: 300, f1: 900, dur: 0.4, vol: 0.08 }); if (act < 3) { toAct(2); toAct(3); }
        }
        H.vx = H.vz = 0; return;
      }
      if (H.st !== 'free') return;
      // follow the nearest friend who is standing (the leader keeps him while close)
      if (!H.lead || H.lead.down || far(H.lead.x, H.lead.z, H.x, H.z) > 6) H.lead = near(H.x, H.z, 5.5);
      const L = H.lead; let mx = 0, mz = 0;
      if (L && far(L.x, L.z, H.x, H.z) > 1.15) { const s = steer(H.x, H.z, L.x, L.z), dx = s.x - H.x, dz = s.z - H.z, d = Math.sqrt(dx * dx + dz * dz) || 1, sp = L.sneak ? SNEAK : H_V; mx = dx / d * sp; mz = dz / d * sp; H.sneak = L.sneak; }
      H.vx += (mx - H.vx) * Math.min(1, dt * 10); H.vz += (mz - H.vz) * Math.min(1, dt * 10);
      H.x += H.vx * dt; H.z += H.vz * dt; circleOut(H, RAD * 0.9);
      if (H.vx * H.vx + H.vz * H.vz > 0.04) H.h = Math.atan2(H.vx, H.vz);
      if (H.z > wz(19) + 0.25) { if (H.lead) H.lead.pts += 3; end(true, ''); }
    }

    // ----- the light: a room with a friend in it is lit, the rest wait in the blue; in a power cut only the crew's lamps are left -----
    const roomLit = new Float32Array(ROOMS.length), who = new Float32Array(ROOMS.length), beside = new Uint8Array(GW * ROWS); // beside: the rooms a wall or doorway cell touches, a bit each
    for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) for (const [dc, dr] of N8) { const c2 = c + dc, r2 = r + dr; if (c2 < 0 || c2 >= GW || r2 < 0 || r2 >= GH) continue; const q = roomIdx[r2 * GW + c2]; if (q >= 0) beside[r * GW + c] |= 1 << q; }
    function stepLight(dt) {
      const k = Math.min(1, dt * 6); who.fill(0); for (const f of F) if (!f.down) { const r = roomOf(f.x, f.z); if (r >= 0) who[r] = 1; } if (H.st === 'tied' && H.known) { const r = roomOf(H.x, H.z); if (r >= 0) who[r] = Math.max(who[r], 0.8); }
      if (cut || phase === 'over') who.fill(1); for (let i = 0; i < who.length; i++) roomLit[i] += (who[i] - roomLit[i]) * k;
      const blk = dark > 0 && phase === 'sneak';
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < GW; c++) {
        const o = r * GW + c; let l; if (r >= GH) l = 0.62; else { const id = roomIdx[o]; if (id >= 0) l = 0.3 + 0.55 * roomLit[id]; else { l = 0; for (let m = beside[o], q = 0; m; m >>= 1, q++) if (m & 1 && roomLit[q] > l) l = roomLit[q]; l = 0.34 + 0.5 * l; } }
        if (blk) l *= 0.22; let warm = 0; const x = wx(c), z = wz(r);
        for (const f of F) { if (f.down) continue; const dx = f.x - x, dz = f.z - z, d2 = dx * dx + dz * dz; if (d2 < 9) { const w = (1 - d2 / 9) * (blk ? 0.6 : 0.2); if (w > warm) warm = w; } }
        const e = o * 3, cold = clamp((0.75 - l) * 0.9, 0, 0.5), a = l * (1 - cold * 0.75) + warm, b = l * (1 - cold * 0.5) + warm * 0.88, d = l + warm * 0.6;
        const red = R.alarm && r < GH && phase === 'sneak' ? 0.1 + 0.08 * Math.sin(T0 * 5) : 0;
        lightNow[e] += (a + red - lightNow[e]) * k; lightNow[e + 1] += (b - red * 0.4 - lightNow[e + 1]) * k; lightNow[e + 2] += (d - red * 0.4 - lightNow[e + 2]) * k;
        LM[o * 4] = clamp(lightNow[e], 0, 1) * 255; LM[o * 4 + 1] = clamp(lightNow[e + 1], 0, 1) * 255; LM[o * 4 + 2] = clamp(lightNow[e + 2], 0, 1) * 255;
      }
      lmTex.needsUpdate = true;
    }

    // ----- drawing: the building, then the helmet cam -----
    const seenMap = o => { if (o.seenT > 0) return true; for (const f of F) if (!f.down && far(f.x, f.z, o.x, o.z) < SEE_R && los(f.x, f.z, o.x, o.z)) return true; return false; };
    let mapSeen = goons.map(() => false); const NEAR = F.slice(), vis = [], ccol = new THREE.Color();
    function view(r, rect, cam) { const y = Hh - rect[1] - rect[3]; r.setViewport(rect[0], y, rect[2], rect[3]); r.setScissor(rect[0], y, rect[2], rect[3]); r.clear(); r.render(world, cam); }
    function drawViews(r) {
      if (!layout) return;
      const ac = r.autoClear, ar = r.info.autoReset, ca = r.getClearAlpha(); r.getClearColor(ccol); r.autoClear = false; r.info.autoReset = false; r.setScissorTest(true);
      const drawMap = () => {
        for (const g of goons) g.g.visible = mapSeen[g.k]; H.ch.root.visible = H.known || H.st !== 'tied' || (act > 1 && seenMap(H)); chair.visible = H.st === 'tied' && H.ch.root.visible;
        fog.near = 300; fog.far = 400; fog.color.copy(SKY); world.background.copy(SKY); walls.scale.y = MAP_WALL; ceiling.visible = false; U.uOn.value = 1; const k = dark > 0 ? 0.4 : 1; hemi.intensity = 1.5 * k; sun.intensity = 1.6 * k; rim.intensity = 0.9; lamp.intensity = 0;
        view(r, layout.map, mapCam);
      };
      const drawCam = () => {
        const f = R.holder; if (!f) return; vis.length = 0; const hide = (o, on) => { if (o.visible !== on) { vis.push(o, o.visible); o.visible = on; } };
        // only what the camera could see: anyone behind a wall, behind the lens or right up against it is left out
        const sees = (x, z) => { const dx = x - f.x, dz = z - f.z, d = Math.sqrt(dx * dx + dz * dz); return d > 1.15 && d < 21 && (dx * Math.sin(camH) + dz * Math.cos(camH)) > d * 0.45 && los(f.x, f.z, x, z); };
        for (const g of goons) { const s = sees(g.x, g.z); hide(g.g, s); g.beam.visible = s && g.ko <= 0; for (const t of [g.tags.q, g.tags.x, g.tags.z]) hide(t, false); }
        let friends = 0; for (const o of NEAR) o.nd = far(o.x, o.z, f.x, f.z); NEAR.sort((a, b) => a.nd - b.nd); for (const o of NEAR) { hide(o.ch.root, o !== f && friends < 2 && o.nd > 2 && o.ch.root.visible && sees(o.x, o.z) && !!++friends); hide(o.tag, false); hide(o.help, false); } { const s = sees(H.x, H.z); hide(H.ch.root, s); hide(chair, s && H.st === 'tied'); } hide(H.tag, false); hide(H.help, false); hide(B.tag, false); hide(rings, false); hide(arrow, false);
        fog.near = 5; fog.far = 22; fog.color.copy(DARK); world.background.copy(DARK); walls.scale.y = 1; ceiling.visible = true; U.uOn.value = 0; const k = dark > 0 ? 0.55 : 1; hemi.intensity = 0.85 * k; sun.intensity = 0.25 * k; rim.intensity = 0.3 * k; lamp.intensity = 2.6;
        view(r, layout.pip, pipCam);
        for (let i = vis.length - 2; i >= 0; i -= 2) vis[i].visible = vis[i + 1]; for (const g of goons) g.beam.visible = false;
      };
      drawMap(); drawCam();
      r.setScissorTest(false); r.setViewport(0, 0, W, Hh); r.autoClear = ac; r.info.autoReset = ar; r.setClearColor(ccol, ca);
    }
    scene.onAfterRender = r => { try { drawViews(r); } catch (e) { console.warn('[hostage] draw', e); } };

    // the map's camera frames whoever is playing, and what they are after when it is close; a scene (Ronnie's entrance) borrows it
    const cam = { x: wx(11), z: wz(19), d: 24, p: PITCH }, tanH = Math.tan(mapCam.fov * PI / 360);
    function stepCams(dt, snap) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, k = 0; const inc = (x, z, m) => { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); z0 = Math.min(z0, z - m); z1 = Math.max(z1, z + m * 0.7); k++; };
      if (cut) inc(cut.x, cut.z - 0.8, 3.2);
      else if (phase === 'over') { if (won) inc(H.x, H.z, 4.5); else inc(H.x, H.z, 4); }
      else { for (const f of F) if (f.still < 12) inc(f.x, f.z, 2.9); if (!k) for (const f of F) inc(f.x, f.z, 2.9); if (H.st === 'free') inc(H.x, H.z, 2.6); if (arrow.visible && k) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (far(mx, mz, arrow.position.x, arrow.position.z) < 9) inc(arrow.position.x, arrow.position.z, 1.6); } if (B.on && B.nap <= 0 && near(B.x, B.z, 7)) inc(B.x, B.z, 2); }
      x0 = Math.max(x0, -13); x1 = Math.min(x1, 13); z0 = Math.max(z0, wz(0) - 1.6); z1 = Math.min(z1, wz(ROWS - 1) + 1);
      const min = cut ? 9.5 : 12.5, w = Math.max(min, x1 - x0), h = Math.max(min * 0.7, z1 - z0), sp = Math.sin(PITCH), d = Math.max(w / 2 / (tanH * mapCam.aspect), (h / 2 * sp + 0.9) / tanH) + h / 2 * Math.cos(PITCH);
      const a = snap ? 1 : 1 - Math.exp(-dt * (cut ? 4.5 : 2.4)), tz = (z0 + z1) / 2 - 0.02 * cam.d; cam.x += ((x0 + x1) / 2 - cam.x) * a; cam.z += (tz - cam.z) * a; cam.d += (d - cam.d) * a;
      const jx = shake > 0 ? Math.sin(T0 * 71) * shake * 0.35 : 0, jz = shake > 0 ? Math.sin(T0 * 57) * shake * 0.35 : 0;
      mapCam.position.set(cam.x + jx, Math.sin(PITCH) * cam.d, cam.z + Math.cos(PITCH) * cam.d + jz); mapCam.lookAt(cam.x + jx, 0, cam.z + jz);
      const f = R.holder; if (f) { camH += wrap(f.h - camH) * Math.min(1, dt * 9); const mv = f.vx * f.vx + f.vz * f.vz > 0.1, bob = mv ? Math.sin(T0 * (f.sneak ? 7 : 12)) * 0.035 : 0, ey = (f.sneak ? 1.25 : 1.62) + bob; pipCam.position.set(f.x, ey, f.z); pipCam.lookAt(f.x + Math.sin(camH) * 5, ey - 0.5, f.z + Math.cos(camH) * 5); lamp.position.copy(pipCam.position); lamp.position.y += 0.25; lamp.target.position.set(f.x + Math.sin(camH) * 6, 0.7, f.z + Math.cos(camH) * 6); }
    }
    // tags keep their size on the screen however far the camera is, and stack where people crowd together
    const TS = [], tagAt = (t, x, y, z, k = 1) => { const h = 0.0205 * cam.d * k * (swap ? 1.7 : 1); t.scale.set(h * 4, h, 1); t.position.set(x, y, z); };
    function placeTags() {
      TS.length = 0; const h = 0.0205 * cam.d; for (const f of F) { f.tag.visible = f.ch.root.visible || f.inv > 0; tagAt(f.tag, f.x, f.ch.height * CH_S * (f.down ? 0.7 : 1) + 0.35 + h * 0.4, f.z); TS.push(f); }
      TS.sort((a, b) => b.z - a.z);
      for (let i = 0; i < TS.length; i++) { const a = TS[i]; let up2 = 0; for (let j = 0; j < i; j++) { const b = TS[j], ya = -a.z * 0.81 + a.tag.position.y * 0.58 + up2 * h * 0.62, yb = -b.z * 0.81 + b.tag.position.y * 0.58 + b.tagUp * h * 0.62; if (Math.abs(a.x - b.x) < h * 2 * (a.tag.userData.tw + b.tag.userData.tw) && Math.abs(ya - yb) < h * 0.6) { up2++; j = -1; if (up2 > 6) break; } } a.tagUp = up2; a.tag.center.y += (0.5 - up2 * 0.62 - a.tag.center.y) * 0.25; }
    }
    // red brackets on the helmet cam's picture: what SPOT would mark
    function paintMarks() {
      let i = 0; const f = R.holder, [, , pw, ph] = layout.pip; const mark = (x, y, z, txt, cls) => { v3.set(x, y, z).project(pipCam); if (v3.z > 1 || Math.abs(v3.x) > 1.05 || i >= MK.length) return; const m = MK[i++], d = far(x, z, f.x, f.z), s = clamp(ph * 0.95 / Math.max(1, d), ph * 0.09, ph * 0.62); m.e.style.cssText = `display:block;width:${(s * 0.62).toFixed(0)}px;height:${s.toFixed(0)}px;transform:translate(${((v3.x * 0.5 + 0.5) * pw - s * 0.31).toFixed(1)}px,${((0.5 - v3.y * 0.5) * ph - s / 2).toFixed(1)}px)`; if (m.txt !== cls + txt) { m.txt = cls + txt; m.e.className = cls; m.e.dataset.t = txt; } m.on = true; };
      if (f) { for (const g of goons) if (g.ko <= 0 && far(g.x, g.z, f.x, f.z) > 1.15 && camSees(g.x, g.z + 0.001)) mark(g.x, 1.15, g.z, g.seenT > 0 ? 'MARKED' : 'GOON', g.seenT > 0 ? 'hit' : 'goon'); if (H.st === 'tied' && camSees(H.x, H.z + 0.001)) mark(H.x, 1.1, H.z, 'GARY', 'gary'); if (B.on && camSees(B.x, B.z)) mark(B.x, 1.7, B.z, 'RONNIE', 'goon'); }
      for (; i < MK.length; i++) if (MK[i].on) { MK[i].on = false; MK[i].e.style.display = 'none'; }
    }

    const G = {
      scene, camera, world, declutter: false, done: false, results: [], headline: '', F, goons, H, R, B, KEYS, JAM, ROOM, ROOMS, grid, hold: false, botsOff: false,
      get phase() { return phase; }, get tR() { return tR; }, get won() { return won; }, get layout() { return layout; }, get mapSeen() { return mapSeen; }, get act() { return act; }, get dark() { return dark; }, get swap() { return swap; }, get crank() { return crank; }, get front() { return front; }, get cut() { return !!cut; }, cam,
      place(i, x, z, h) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; if (h != null) f.h = camH = h; },
      goon(i, o) { Object.assign(goons[i], o); }, tie: i => { if (!F[i].down) catchCrew(F[i], null); }, untie: i => { if (F[i].down) looseF(F[i]); }, cell: (c, r) => [wx(c), wz(r)], cellOf, los, wall, blocked, spot, pass, toAct, lightsOut, giveRadio: i => giveRadio(i == null ? null : F[i]),
      skip() { tR = LIMIT; }, win() { if (phase === 'sneak') { cut = null; if (front > 0) lockFront(false); H.st = 'free'; H.x = wx(11); H.z = wz(19) + 0.4; } },
      // every patrol beat walks in a straight line over open floor
      routesOk() { return ROUTES.every(rt => rt.every(([c, r], k) => { const [c2, r2] = rt[(k + 1) % rt.length]; if (blocked(c, r)) return false; const n2 = Math.ceil(far(c2, r2, c, r) / 0.1); for (let i = 0; i <= n2; i++) { const t = i / n2, x = wx(c) + (wx(c2) - wx(c)) * t, z = wz(r) + (wz(r2) - wz(r)) * t; for (const [ox, oz] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) if (blocked(...cellOf(x + ox, z + oz))) return false; } return true; })); },
    };
    G.resize = (w, h) => { W = w; Hh = h; place(); stepCams(0, true); };

    G.update = dt => {
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt * 1.6);
      if ((cardT -= dt) <= 0) el.card.classList.remove('on');
      if (phase === 'intro' && pt <= 0) { phase = 'sneak'; ctx.banner('GO GO GO', 'quietly', TEST ? 0.6 : 1.4); radioSay('Who is this? How did you get this channel? ...Is that the pizza place? Tell them Gary is fine.', false); snd('hg-radio', 'ding', 0.5); R.chatter = TEST ? 4 : 9; }
      else if (phase === 'over' && pt <= 0 && !G.done) finish();
      if (cut && (cut.t -= dt) <= 0) cut = null;
      const hunting = phase === 'sneak' && !cut; // (Ronnie's entrance holds everything, the clock too)
      if (hunting) {
        tR += dt; if (tR >= LIMIT) end(false, 'Gary ate the whole pizza out of boredom');
        R.spotCd = Math.max(0, R.spotCd - dt); if (R.clueT > 0 && (R.clueT -= dt) <= 0) { R.clueT = 0; if (R.holder) phoneFor(R.holder); }
        if ((R.chatter -= dt) <= 0) { // Ronnie talks. While Gary is lost in the back rooms every other line is a clue (the TV bleeps the room; the radio holder's phone shows it)
          R.chatter = TEST ? 6 : 13 + rnd() * 5; R.line++;
          if (R.line % 2 === 0 && act === 2 && !H.known) { const line = pickOf(SAY.clue)(`[[${ROOM.name}]]`); radioSay(line, true); R.clues++; R.clueT = 9; if (R.holder) { R.holder.lastMsg = ''; ctx.vibrate(R.holder.seat, 250); phoneFor(R.holder); } }
          else radioSay(SAY.demand[(R.line + Math.floor(rnd() * 3)) % SAY.demand.length], false);
          snd('hg-radio', 'ding', 0.35); ctx.tone({ type: 'square', f0: 1400, f1: 1400, dur: 0.05, vol: 0.03 });
        }
      }
      moveCrew(dt, hunting);
      if (hunting && phase === 'sneak') { stepGoons(dt); stepBear(dt); stepJob(dt); }
      stepGary(dt, hunting && phase === 'sneak');
      const sw = dark > 0 && !!R.holder && phase === 'sneak'; if (sw !== swap) { swap = sw; place(); }
      // what the map shows: a goon somebody can see, or one marked by the helmet cam
      for (const g of goons) mapSeen[g.k] = seenMap(g);
      // the crew: warning colour when a beam is on you
      let hot = false;
      for (const f of F) {
        let v = f.chased ? 1 : 0; for (const g of goons) { const s = g.sus.get(f) || 0; if (s > v) v = s; }
        if (v > 0.35 && f.warn <= 0.35 && hunting) { ctx.vibrate(f.seat, 80); ctx.tone({ type: 'triangle', f0: 500, f1: 560, dur: 0.07, vol: 0.04 }); } f.warn = v; if (f.chased) hot = true;
        f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.h; f.ch.update(T0, dt); f.ch.root.visible = !(f.inv > 0 && Math.floor(T0 * 12) % 2);
        f.help.visible = f.down && f.helpT > 0; if (f.help.visible) tagAt(f.help, f.x, f.ch.height * CH_S + 1.3, f.z, 1.1);
        const rs = f.down ? 1.6 - Math.max(f.rev / FREE_T, f.wrig) * 0.8 + Math.sin(T0 * 7) * 0.08 : 1 + clamp(v, 0, 1) * 0.4;
        put(rings, f.i, f.x, 0.08, f.z, rs); rings.setColorAt(f.i, f.down ? RED : _c.copy(f.ring).lerp(RED, clamp(v, 0, 1) * (0.5 + 0.5 * Math.sin(T0 * 14)))); put(blobs, f.i, f.x, 0.05, f.z, 1.9);
      }
      placeTags();
      for (const g of goons) {
        const v = g.top, on = mapSeen[g.k], out = g.ko > 0, mv = g.st === 'chase' ? 15 : 7; g.hop = Math.max(0, (g.hop || 0) - dt * 3.5);
        g.g.position.set(g.x, 0, g.z); g.g.rotation.y = out ? wrap(g.away || 0) : g.h; if (on && !out) put(rings, n + g.k, g.x, 0.08, g.z, 1 + clamp(v, 0, 1) * 0.35); else rings.setMatrixAt(n + g.k, Z0m); if (on) put(blobs, n + g.k, g.x, 0.05, g.z, 2); else blobs.setMatrixAt(n + g.k, Z0m);
        const fl = g.fall * g.fall; g.body.rotation.x = out ? PI / 2 * fl : g.st === 'chase' ? 0.22 : 0; g.body.rotation.z = out ? 0 : Math.sin(T0 * mv + g.wob) * (g.st === 'look' || g.st === 'grab' ? 0.02 : 0.13); g.body.position.y = out ? 0.3 * fl : Math.abs(Math.sin(T0 * mv + g.wob)) * 0.07 + Math.sin(g.hop * PI) * 0.6;
        const t = g.tags; t.z.visible = on && out; t.x.visible = on && !out && (g.st === 'grab' || g.st === 'chase' || v > 0.75); t.q.visible = on && !t.x.visible && !out && (v > 0.2 || g.st === 'check'); const tg = t.z.visible ? t.z : t.x.visible ? t.x : t.q.visible ? t.q : null; if (tg) tagAt(tg, g.x, out ? 1.4 : 3, g.z, tg === t.z ? 1.1 : 1.9);
      }
      if (hunting || cones.visible) { cones.visible = phase !== 'over' && NG > 0; writeCones(); }
      // Gary
      if (H.st === 'out' && far(H.x, H.z, VAN.x - 2.6, VAN.z) > 0.2) { const d = far(H.x, H.z, VAN.x - 2.6, VAN.z), s = Math.min(d, dt * 3.6); H.vx = (VAN.x - 2.6 - H.x) / d * 3.6; H.vz = (VAN.z - H.z) / d * 3.6; H.h = Math.atan2(H.vx, H.vz); H.x += H.vx / 3.6 * s; H.z += H.vz / 3.6 * s; } else if (H.st === 'out') { H.vx = H.vz = 0; H.h = 0; }
      H.ch.root.position.set(H.x, H.st === 'tied' ? 0.2 : 0, H.z); H.ch.root.rotation.y = H.h; H.ch.st.move = H.st === 'tied' ? 'sit' : H.st === 'out' && !H.vx ? 'cheer' : H.vx * H.vx + H.vz * H.vz > 0.1 ? (H.sneak ? 'duck' : 'run') : 'panic'; H.ch.st.rate = 12; H.ch.update(T0, dt); if (H.st === 'tied') chair.position.set(H.x, 0, H.z);
      const gv = H.known || H.st !== 'tied'; if (gv) put(blobs, n + NG, H.x, 0.05, H.z, 2); H.tag.visible = gv; H.help.visible = gv && H.st === 'tied' && Math.floor(T0 * 1.5) % 2 === 0; tagAt(H.tag, H.x, H.ch.height * CH_S + 0.7, H.z, 1.2); if (H.help.visible) tagAt(H.help, H.x, H.ch.height * CH_S + 0.7 + cam.d * 0.03, H.z);
      // Big Ronnie
      if (B.on) { const nap = B.nap > 0, w = cut ? 1 : B.wind > 0 ? 1 : 0; bear.position.set(B.x, cut ? Math.abs(Math.sin(T0 * 6)) * 0.35 : 0, B.z); bear.rotation.set(0, cut ? 0 : B.h, 0); const b = bear.children[0], k = Math.min(1, dt * 10); b.rotation.x += ((nap ? -PI / 2 : w ? -0.15 : 0.08) - b.rotation.x) * k; b.position.y += ((nap ? 0.55 : 0) - b.position.y) * k; b.rotation.z = nap ? 0 : Math.sin(T0 * 6.5) * 0.14; b.scale.setScalar(1 + B.hit * 0.14); bearArms.forEach((a, i) => { const s = i ? 1 : -1, tz = s * (w ? 2.7 : nap ? 1.4 : 0.35 + Math.sin(T0 * 6.5) * 0.1); a.rotation.z += (tz - a.rotation.z) * k * 1.6; }); put(blobs, n + NG + 1, B.x, 0.05, B.z, 3.6); B.tag.visible = true; tagAt(B.tag, B.x, nap ? 2 : 4.1, B.z, 1.2); }
      blobs.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true;
      if (!R.holder) radioRing.scale.setScalar(1 + Math.sin(T0 * 6) * 0.15);
      // the key cards, the gates, the arrow over the next thing to do, the ring that fills
      for (const c of KEYS) { c.g.visible = c.halo.visible = !c.got && c.known; if (c.g.visible) { c.g.position.set(c.x, 1 + Math.sin(T0 * 3 + c.k) * 0.12, c.z); c.g.rotation.y = T0 * 2.2; c.halo.position.set(c.x, 0.07, c.z); } }
      const sh = act >= 2 ? 0.02 : 1 - 0.55 * crank / CRANK_T; shutter.scale.y += (sh - shutter.scale.y) * Math.min(1, dt * 8); frontDoor.scale.y += ((front > 0 ? 1 : 0.02) - frontDoor.scale.y) * Math.min(1, dt * 14); frontDoor.position.z = wz(18) + Math.min(1, front) * Math.sin(T0 * 30) * (front > 0.1 ? 0.04 : 0); jammed.forEach((g, i) => { const d = JAM[i]; g.scale.y += ((d.open ? 0.02 : 1) - g.scale.y) * Math.min(1, dt * 12); g.position.z = wz(7) - (d.open ? 0 : Math.min(1, d.t) * Math.abs(Math.sin(T0 * 14)) * 0.09); }); for (const d of fireDoors) d.scale.y += ((act >= 3 ? 0.02 : 1) - d.scale.y) * Math.min(1, dt * 5);
      let ax = null, az = 0, ay = 2.6, p = 0; if (phase === 'sneak') { const k = act === 1 ? KEYS.find(c => !c.got && c.known) : null; if (k) { ax = k.x; az = k.z; ay = 2; } else if (act === 1 && KEYS.every(c => c.got)) { ax = wx(11); az = wz(11); p = crank / CRANK_T; } else if (act >= 2 && H.st === 'tied' && H.known) { ax = H.x; az = H.z; ay = 4 + cam.d * 0.03; p = H.untie / UNTIE_T; } else if (act === 2 && !H.known) { let b = null; for (const d of JAM) if (!d.open && d.t > 0.02 && (!b || d.t > b.t)) b = d; if (b) { ax = b.x; az = b.z; p = b.t / SHOVE_T; } } else if (act === 3 && H.st === 'free') { ax = wx(11); az = wz(front > 0 ? 17 : 20.4); if (front > 0) p = front / FRONT_T; } }
      arrow.visible = ax != null; if (arrow.visible) { arrow.position.set(ax, ay + Math.abs(Math.sin(T0 * 4)) * 0.4, az); arrow.rotation.y = T0 * 2; arrow.scale.setScalar(clamp(cam.d / 30, 0.8, 1.5)); } prog.visible = p > 0.01; if (prog.visible) { prog.position.set(ax, 0.09, az); progG.setDrawRange(0, Math.ceil(clamp(p, 0, 1) * 48) * 6); }
      for (let i = 0; i < NB; i++) { const b = BIT[i]; if (b.t <= 0) continue; b.t -= dt; if (b.t <= 0) { bits.setMatrixAt(i, Z0m); continue; } b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.1) { b.y = 0.1; b.vy *= -0.4; b.vx *= 0.7; b.vz *= 0.7; } const s = b.s * Math.min(1, b.t * 3); q.set(Math.sin(T0 * 9 + i), Math.cos(T0 * 7 + i), 0.3, 0.5).normalize(); bits.setMatrixAt(i, M.compose(v3.set(b.x, b.y, b.z), q, s3.set(s, s, s))); } bits.instanceMatrix.needsUpdate = true;
      // the HUD
      const left = Math.max(0, Math.ceil(phase === 'sneak' ? LIMIT - tR : phase === 'over' ? (won ? LIMIT - tR : 0) : LIMIT)); if (left !== G._left) { G._left = left; el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.clockBox.classList.toggle('hot', hunting && left <= 20); }
      paintGoal(); paintRoster(); if (hot !== G._hot) { G._hot = hot; hud.classList.toggle('hg-alarm', hot); }
      if (hunting && phase === 'sneak' && Math.floor(T0 * 3) !== Math.floor((T0 - dt) * 3)) statusAll();
      stepLight(dt); stepCams(dt); paintMarks();
    };
    G.dispose = () => {
      scene.onAfterRender = () => { }; renderer.setScissorTest(false);
      // baked props first, while the pizza box and the radio are still in hands (hold(null) takes them out of the world)
      world.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.userData.baked) o.geometry.dispose(); }); radioHand.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      for (const f of F) { f.ch.hold(null); f.ch.dispose(); } H.ch.hold(null); H.ch.dispose();
      blobs.dispose(); rings.dispose(); bits.dispose(); for (const o of own) { if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } else if (o.dispose) o.dispose(); }
      own.length = goons.length = MK.length = 0; FIELDS.clear();
    };
    // start: the crew at the van, the radio with a person rather than a bot, a word from Ronnie
    { const real = F.filter(f => !f.seat.bot), from = real.length ? real : F; giveRadio(from[Math.floor(rnd() * from.length)]); } for (const f of F) phoneFor(f);
    ctx.banner('BIG RONNIE HAS GARY', 'two key cards · up the shutter · get him out', TEST ? 0.8 : 4);
    radioSay('This is Big Ronnie. I have Gary. Gary is the pizza guy. Nobody come in here.', false);
    place(); paintGoal(); stepLight(1); if (!TEST) Object.assign(cam, { x: 0, z: 1, d: 47 }); stepCams(TEST ? 1 : 0, TEST);
    return G;
  },
};
