// ---------- BODYCAM SPLIT: everyone wears a helmet cam, the TV is every cam at once, and each of you is hunting a friend ----------
// The mall closed at nine. The gang hid in the changing rooms and now has the whole place to itself, every one of them
// wearing a helmet cam. Each phone shows one secret TARGET. Nobody gets a map: the TV is split into everyone's cams, so
// you find your target by watching THEIR feed (what store are they in?) or by spotting them walking through somebody
// else's. Get them in the middle of your viewfinder, close enough, and SNAP: a flash photo. Snap the right person and
// they lose the signal and wake up somewhere else in the mall; you get a point and a new target. Snap the wrong person
// and you only blind them for a moment (it gives you away, too).
// Half way the power goes out (night vision for twenty seconds), and for the last stretch the cams get SCRAMBLED:
// the feeds swap places and lose their names, so you first have to work out which one is you.
// No physics engine: the mall is a grid of 4 m cells (walls are whole cells), props are boxes, a player is a circle.
// The mall is one merged mesh per place, the signs one more; players hidden behind walls are not drawn in that view.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// the mall, from above. # wall, . concourse, W the fountain atrium, letters the stores. Each cell is 4 m
const MAP = [
  '###################',
  '#FFFFF#CCCCC#AAAAA#',
  '#FFFFF#CCCCC#AAAAA#',
  '#FFFFF.CCCCC.AAAAA#',
  '#FFFFF#CCCCC#AAAAA#',
  '###.#####.#####.###',
  '#.....WWWWWWW.....#',
  '#.###.WWWWWWW.###.#',
  '#.....WWWWWWW.....#',
  '###.#####.#####.###',
  '#DDDDD#KKKKK#GGGGG#',
  '#DDDDD#KKKKK#GGGGG#',
  '#DDDDD.KKKKK.GGGGG#',
  '#DDDDD#KKKKK#GGGGG#',
  '###################',
];
const COLS = MAP[0].length, ROWS = MAP.length, CELL = 4, X0 = -COLS * CELL / 2, Z0 = -ROWS * CELL / 2, WALL_H = 5;
const ZONES = {
  F: { name: 'FOOD COURT', floor: '#d6c4a4', wall: '#e8a35a', sign: '#ff7a3d', ceil: '#6a5040' },
  C: { name: 'CINEMA', floor: '#7a2230', wall: '#4a1a28', sign: '#ff3b4e', ceil: '#2a1018' },
  A: { name: 'ARCADE', floor: '#241a3e', wall: '#2e2456', sign: '#b07cff', ceil: '#140e24' },
  W: { name: 'THE FOUNTAIN', floor: '#e0dcd2', wall: '#c8c2b6', sign: '#3dd8ff', ceil: '#000000' },
  '.': { name: 'CONCOURSE', floor: '#b4aea2', wall: '#d8d2c6', sign: '#edf3ea', ceil: '#5a5650' },
  D: { name: 'DEPARTMENT STORE', floor: '#f0eee8', wall: '#f6f4f0', sign: '#ffffff', ceil: '#8a8884' },
  K: { name: 'TOY STORE', floor: '#3a70d8', wall: '#ffd23a', sign: '#ffd23a', ceil: '#3a3420' },
  G: { name: 'PET STORE', floor: '#4a6a44', wall: '#2f6a4a', sign: '#57d26b', ceil: '#1e2e22' },
};
const ROOMS = ['F', 'C', 'A', 'D', 'K', 'G', 'W', '.'];
// moving: walk, run (stamina), turn. snapping: reach, half the viewfinder's width, the wait between snaps
const WALK = 4.3, RUNV = 7, TURN = 2.5, RAD = 0.42, SNAP_R = 11, CONE = 0.3, SNAP_CD = 1.4, LOST_T = 2.4, GRACE = 4, BLIND_T = 1.5;
const HFOV = 96; // every cam sees this wide, whatever shape its cell on the TV is

const SAY = {
  got: (a, b) => [`${a} SNAPPED ${b}`, `${a} GOT ${b}'S BAD SIDE`, `CLICK. ${b} IS ON ${a}'S CAMERA ROLL`, `${b} WAS FOUND BY ${a}`, `${a} TOOK ${b}'S PICTURE. RUDE`],
  wrong: (a, b) => [`${a} FLASHED THE WRONG PERSON (${b})`, `${a} BLINDED ${b} FOR NOTHING`, `${b} SEES SPOTS. THANKS ${a}`],
  miss: a => [`${a} SNAPPED A WALL`, `${a} TOOK A NICE PHOTO OF NOTHING`],
  pa: ['ATTENTION SHOPPERS: THE MALL IS CLOSED', 'WILL THE OWNER OF A BEIGE MINIVAN PLEASE... NEVER MIND', 'CLEAN-UP IN THE FOOD COURT', 'THE FOUNTAIN IS NOT A POOL', 'SECURITY TO THE CHANGING ROOMS. AGAIN', 'LOST CHILD AT GUEST SERVICES. HE IS 34', 'PRETZELS HALF PRICE. NOBODY IS HERE TO SELL THEM'],
};

export default {
  id: 'bodycam', title: 'BODYCAM SPLIT', color: '#FF3B3B', phoneBg: '#0C0C10', music: 'narc', musicVol: 0.34,
  tagline: 'Everyone wears a helmet cam. Find your friend in somebody else\'s feed.',
  tags: ['First person', 'Everyone hunts someone', 'Split screen'],
  story: 'The mall closed at nine. You all hid in the changing rooms and now the whole place is yours, every one of you with a helmet cam. Each phone has one secret target. There is no map: the TV is everybody\'s cam at once. Find your target in their feed, or catch them walking through somebody else\'s, and get their picture.',
  how: ['Your phone shows your secret TARGET. Stick UP walks, left and right turn. HOLD RUN.', 'Watch the TV: your target\'s own cam shows where they are, and other cams show who walks past.', 'Get them in the middle of your viewfinder and SNAP. Right person: a point and a new target. Wrong person: you only blind them.', 'Half way the lights go out. At the end the cams get SCRAMBLED: work out which one is you.'],
  phone: 'Your target is on this phone. Stick: UP walks, turn left and right. SNAP takes the picture, RUN (hold) runs.',
  drinks: 'Every time somebody snaps you, a sip (4 at most). Most snaps hands out 3.',
  wins: 'Most snaps wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length;
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), R0 = rng(seed), r = R0;
    const LIMIT = Math.max(20, ctx.opt('bct', 180)), LIGHTS_AT = ctx.opt('bclights', Math.round(LIMIT * 0.45)), LIGHTS_LEN = 20, SCRAMBLE = Math.max(0, ctx.opt('bcscr', 40));
    const own = [], keep = o => { own.push(o); return o; };
    const G = { results: [], headline: '', done: false };
    const scene = keep(new THREE.Scene()), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // what the shell draws: nothing. Our cams draw after it
    const world = new THREE.Scene(); const FOG = new THREE.Color('#0d0c12'); world.background = FOG.clone(); world.fog = new THREE.Fog(FOG.clone(), 14, 46);
    const hemi = new THREE.HemisphereLight(0xfff2e0, 0x40384a, 2.4); world.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe8d0, 0.9); sun.position.set(10, 30, 6); world.add(sun, sun.target);
    if (!ctx.test) for (const [nm, f] of [['bc-snap', 'kenney-interface/maximize_006.ogg'], ['bc-got', 'kenney-interface/confirmation_002.ogg'], ['bc-lost', 'kenney-interface/glitch_002.ogg'], ['bc-dark', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['bc-scr', 'kenney-interface/glitch_004.ogg']]) ctx.sound(nm, f);
    const snd = (nm, fb, v = 1, rate = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : fb, v, rate);

    // ================= the grid =================
    const at = (c, rw) => (rw < 0 || rw >= ROWS || c < 0 || c >= COLS) ? '#' : MAP[rw][c];
    const cellOf = (x, z) => [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)];
    const zoneAt = (x, z) => { const [c, rw] = cellOf(x, z); return at(c, rw); };
    const wallAt = (x, z) => zoneAt(x, z) === '#';
    const cx = c => X0 + (c + 0.5) * CELL, cz = rw => Z0 + (rw + 0.5) * CELL;
    function los(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), k = Math.ceil(d / 0.35); for (let i = 1; i < k; i++) { const t = i / k; if (wallAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; } return true; }
    // a door: a walkable cell in a wall row or column, with something walkable on two opposite sides
    const isDoor = (c, rw) => at(c, rw) === '.' && ((at(c - 1, rw) === '#' && at(c + 1, rw) === '#') || (at(c, rw - 1) === '#' && at(c, rw + 1) === '#')) && !(at(c - 1, rw) === '#' && at(c + 1, rw) === '#' && at(c, rw - 1) === '#');
    const doors = []; for (let rw = 0; rw < ROWS; rw++) for (let c = 0; c < COLS; c++) if (isDoor(c, rw) && (rw === 3 || rw === 12 || rw === 5 || rw === 9)) doors.push([c, rw]);
    const nearDoor = (x, z, d = 3) => doors.some(([c, rw]) => Math.abs(cx(c) - x) < CELL / 2 + d && Math.abs(cz(rw) - z) < CELL / 2 + d);
    const box = {}; for (const k of ROOMS) box[k] = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    for (let rw = 0; rw < ROWS; rw++) for (let c = 0; c < COLS; c++) { const k = at(c, rw); if (!box[k] || (k === '.' && isDoor(c, rw))) continue; const b = box[k]; b.x0 = Math.min(b.x0, cx(c) - 2); b.x1 = Math.max(b.x1, cx(c) + 2); b.z0 = Math.min(b.z0, cz(rw) - 2); b.z1 = Math.max(b.z1, cz(rw) + 2); }

    // ----- solid boxes (the walls are cells; these are the props), bucketed by cell -----
    const solids = [], BK = new Map(), bk = (c, rw) => c + rw * COLS;
    function solid(x0, x1, z0, z1, h = 1.6) {
      const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), h }; solids.push(b);
      const [c0, r0] = cellOf(b.x0 - 0.5, b.z0 - 0.5), [c1, r1] = cellOf(b.x1 + 0.5, b.z1 + 0.5);
      for (let rw = r0; rw <= r1; rw++) for (let c = c0; c <= c1; c++) { const k = bk(c, rw); if (!BK.has(k)) BK.set(k, []); BK.get(k).push(b); }
      return b;
    }
    function pushOut(p) {
      const [c, rw] = cellOf(p.x, p.z);
      for (let it = 0; it < 2; it++) {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (at(c + dc, rw + dr) !== '#') continue;
          const x0 = X0 + (c + dc) * CELL, z0 = Z0 + (rw + dr) * CELL; push(p, x0, x0 + CELL, z0, z0 + CELL);
        }
        for (const b of BK.get(bk(c, rw)) || []) push(p, b.x0, b.x1, b.z0, b.z1);
      }
    }
    function push(p, x0, x1, z0, z1) {
      const qx = clamp(p.x, x0, x1), qz = clamp(p.z, z0, z1), dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= RAD * RAD) return;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (RAD - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const o = [[x0 - RAD - p.x, 0], [x1 + RAD - p.x, 0], [0, z0 - RAD - p.z], [0, z1 + RAD - p.z]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0]; p.x += o[0]; p.z += o[1]; }
    }
    const blocked = (x, z) => { if (wallAt(x, z)) return true; const [c, rw] = cellOf(x, z); for (const b of BK.get(bk(c, rw)) || []) if (x > b.x0 - RAD && x < b.x1 + RAD && z > b.z0 - RAD && z < b.z1 + RAD) return true; return false; };

    // ================= the look: one material for the whole mall (vertex colours + a glow per vertex), floor tiles =================
    const U = { glow: { value: 1 } };
    const tile = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#c9c6c0'; x.fillRect(0, 0, 64, 2); x.fillRect(0, 0, 2, 64);
      const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const mallM = keep(new THREE.MeshLambertMaterial({ map: tile, vertexColors: true }));
    mallM.onBeforeCompile = s => {
      s.uniforms.uGlow = U.glow;
      s.vertexShader = 'attribute float glow;\nvarying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
      s.fragmentShader = 'uniform float uGlow;\nvarying float vGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlow;');
    };
    const col = new THREE.Color(), PLAIN = 0.5;
    function paint(g, color, glow = 0, tileUv = false) {
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (g.index) g = g.toNonIndexed();
      const p = g.attributes.position, nv = p.count, c = new Float32Array(nv * 3), gl = new Float32Array(nv); col.set(color);
      for (let i = 0; i < nv; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; gl[i] = glow; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
      if (!tileUv) { const uv = g.attributes.uv; for (let i = 0; i < nv; i++) uv.setXY(i, PLAIN, PLAIN); }
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'glow'].includes(k)) g.deleteAttribute(k);
      return g;
    }
    const parts = new Map(); const add = (k, g) => { if (!parts.has(k)) parts.set(k, []); parts.get(k).push(g); };
    const zoneOfPt = (x, z) => { const k = zoneAt(x, z); return k === '#' ? '.' : k; };
    function blk(x0, x1, y0, y1, z0, z1, color, o = {}) { // a box: o.glow lights it, o.solid false = looks only
      const g = paint(new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), color, o.glow || 0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      add(o.zone || zoneOfPt((x0 + x1) / 2, (z0 + z1) / 2), g); if (o.solid) solid(x0, x1, z0, z1, y1);
    }
    function cyl(x, y0, y1, z, rad, color, o = {}) { const g = paint(new THREE.CylinderGeometry(o.r2 ?? rad, rad, y1 - y0, o.seg || 12), color, o.glow || 0); g.translate(x, (y0 + y1) / 2, z); add(zoneOfPt(x, z), g); if (o.solid) solid(x - rad * 0.85, x + rad * 0.85, z - rad * 0.85, z + rad * 0.85, y1); }
    function ball(x, y, z, rad, color, o = {}) { const g = paint(new THREE.IcosahedronGeometry(rad, o.det ?? 1), color, o.glow || 0); if (o.sy) g.scale(1, o.sy, 1); g.translate(x, y, z); add(zoneOfPt(x, z), g); }

    // ----- floors, ceilings, walls: each walkable cell builds its own, in its place's colours -----
    // every wall face is dressed in its place's trim (a darker dado, a rail, a pilaster every 4 m, a lit cove under the
    // ceiling), so a wall reads as a wall of THAT place even in a small cam; the concourse has lit ads, the arcade neon,
    // the toy store a frieze, the cinema sconces that wash the wall. All of it goes into the place's one mesh
    const TRIM = { // dado, rail, pilaster; the rail glows in the arcade
      F: ['#b45a2a', '#6a3418', '#d4863e'], C: ['#260c14', '#c8a060', '#3a1420'], A: ['#140e2a', '#3dd8ff', '#221a46'], W: ['#9a9488', '#6a645a', '#b4ada0'],
      '.': ['#9e968a', '#5e584e', '#c2bbae'], D: ['#d2cec6', '#a29e96', '#e4e2dc'], K: ['#3a70d8', '#ffffff', '#e8b82a'], G: ['#1c4630', '#c8a040', '#285a3e'],
    };
    const AD = ['#ff6a2b', '#3fc6ff', '#ffd23a', '#57d26b', '#b07cff', '#ff4fa0'], TOYS = ['#ff3b4e', '#3aa8ff', '#7bd389', '#b07cff', '#ff6fb5'];
    const hash3 = (a, b, c) => { let h = Math.imul(a + 7, 73856093) ^ Math.imul(b + 3, 19349663) ^ Math.imul(c + 11, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
    const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
    for (let rw = 0; rw < ROWS; rw++) for (let c = 0; c < COLS; c++) {
      const k = at(c, rw); if (k === '#') continue;
      const Z = ZONES[k], x = cx(c), z = cz(rw), zk = k;
      { const g = new THREE.PlaneGeometry(CELL, CELL).rotateX(-PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + (uv.getX(i) - 0.5) * CELL) / 2, (z - (uv.getY(i) - 0.5) * CELL) / 2); const pg = paint(g, Z.floor, 0, true); pg.translate(x, 0, z); add(zk, pg); }
      if (k !== 'W') { const lit = (c + rw) % 2 === 0; const g = paint(new THREE.PlaneGeometry(CELL, CELL).rotateX(PI / 2), Z.ceil); g.translate(x, WALL_H, z); add(zk, g);
        if (lit) { const lg = paint(new THREE.PlaneGeometry(2.4, 0.5).rotateX(PI / 2), '#fff6e0', 1.6); lg.translate(x, WALL_H - 0.02, z); add(zk, lg); } }
      let fi = 0;
      for (const [dc, dr, ry] of [[1, 0, -PI / 2], [-1, 0, PI / 2], [0, 1, PI], [0, -1, 0]]) {
        fi++; if (at(c + dc, rw + dr) !== '#') continue;
        const g = paint(new THREE.PlaneGeometry(CELL, WALL_H).rotateY(ry), Z.wall); g.translate(x + dc * CELL / 2, WALL_H / 2, z + dr * CELL / 2);
        { const p = g.attributes.position, cl = g.attributes.color; for (let i = 0; i < p.count; i++) { const f = 0.84 + 0.16 * p.getY(i) / WALL_H; cl.setXYZ(i, cl.getX(i) * f, cl.getY(i) * f, cl.getZ(i) * f); } } // darker low, lighter up by the cove
        add(zk, g);
        // a flat card on this face: u along the wall, y its middle, off how far out from the wall (the order of the layers)
        const put = (w, h, u, y, color, glow = 0, off = 0.006) => { const q = paint(new THREE.PlaneGeometry(w, h).rotateY(ry), color, glow); q.translate(x + dc * (CELL / 2 - off) + Math.cos(ry) * u, y, z + dr * (CELL / 2 - off) - Math.sin(ry) * u); add(zk, q); };
        const [dado, rail, pil] = TRIM[k];
        put(CELL, 1.1, 0, 0.55, dado); put(CELL, 0.07, 0, 1.12, rail, k === 'A' ? 1.8 : 0, 0.012); put(0.36, WALL_H, -CELL / 2 + 0.18, WALL_H / 2, pil, 0, 0.016);
        put(CELL, 0.08, 0, 4.85, Z.sign, 0.9, 0.03); // the cove, above every store's name sign
        put(CELL, 0.25, 0, 0.125, '#2a2630', 0, 0.026); // skirting
        if (k === 'F') for (let rr = 0; rr < 2; rr++) for (let j = 0; j < 8; j++) put(0.44, 0.39, -1.75 + j * 0.5, 0.47 + rr * 0.42, (j + rr) % 2 ? '#f2e6cc' : '#c8462a', 0, 0.01); // diner tiles, under the rail
        const h = k === '.' && !doors.some(d => d[0] === c && d[1] === rw) ? hash3(c, rw, fi) : 1, tint = AD[Math.floor(hash3(rw, fi, c) * AD.length)], flip = hash3(fi, c, rw) < 0.5 ? 1 : -1; // every concourse wall but a doorway's own sides (isDoor also says yes beside the kiosks)
        if (h < 0.5) { // a shop on the concourse, shut for the night: its shutter down, its name still lit over the top
          put(3.5, 3.4, 0, 1.7, '#2a2830', 0, 0.03); put(3.2, 2.95, 0, 1.6, '#9ca0a6', 0, 0.036);
          for (let j = 0; j < 16; j++) put(3.2, 0.035, 0, 0.2 + j * 0.18, '#5c6066', 0, 0.042);
          put(0.34, 0.18, 0, 0.32, '#3a3c40', 0, 0.046);
          put(3.5, 0.62, 0, 3.75, '#141218', 0, 0.03); put(3.3, 0.48, 0, 3.75, tint, 1.25, 0.04); put(1.8, 0.16, 0.2 * flip, 3.75, '#ffffff', 1.5, 0.05);
        } else if (h < 1) { // a lit ad: frame, panel, a headline, a line, a picture
          put(2.5, 1.7, 0, 2.35, '#17151c', 0, 0.03); put(2.3, 1.5, 0, 2.35, tint, 1.05, 0.04);
          put(1.3, 0.2, -0.35 * flip, 2.72, '#ffffff', 1.4, 0.05); put(0.9, 0.09, -0.55 * flip, 2.42, '#ffffff', 1, 0.05); put(0.8, 0.9, 0.62 * flip, 2.25, shade(tint, 0.35), 0.5, 0.05);
        }
        if (k === 'A') { put(CELL, 0.05, 0, 1.62, '#ff3b7f', 2.2, 0.022); put(CELL, 0.05, 0, 3.3, '#b07cff', 2.2, 0.022); } // neon
        if (k === 'D' && (c + rw + fi) % 2 === 0) { // a backlit fashion poster: a figure on a bright panel
          put(1.5, 2.5, 0, 2.55, '#1a1a1e', 0, 0.022); put(1.34, 2.34, 0, 2.55, tint, 0.55, 0.03);
          put(0.42, 1.5, 0.1 * flip, 2.25, shade(tint, 0.25), 0.2, 0.036); put(0.3, 0.3, 0.1 * flip, 3.22, shade(tint, 0.25), 0.2, 0.036); put(0.9, 0.12, 0, 1.55, '#ffffff', 1.2, 0.036);
        }
        if (k === 'K') for (let j = 0; j < 8; j++) put(0.38, 0.38, -1.75 + j * 0.5, 3.1, TOYS[(c + rw + j) % TOYS.length], 0.15, 0.022); // a frieze of toy-box squares
        if (k === 'C' && (c + rw + fi) % 2 === 0) { // a sconce and the warm light it throws up the wall
          put(0.34, 0.2, 0, 3.4, '#ffcf8a', 1.8, 0.05);
          const v = [0, 3.4, -1, 4.9, -0.3, 3.4, 0, 3.4, 1, 4.9, -1, 4.9, 0, 3.4, 0.3, 3.4, 1, 4.9], n = v.length / 2; // a fan, facing out
          const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = v[i * 2]; pos[i * 3 + 1] = v[i * 2 + 1]; nrm[i * 3 + 2] = 1; }
          let wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); wg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
          wg = paint(wg.rotateY(ry), Z.wall); const cl = wg.attributes.color, gl = wg.attributes.glow, warm = new THREE.Color('#ff9a5a');
          for (let i = 0; i < n; i++) if (v[i * 2] === 0 && v[i * 2 + 1] === 3.4) { cl.setXYZ(i, warm.r, warm.g, warm.b); gl.setX(i, 0.9); }
          wg.translate(x + dc * (CELL / 2 - 0.02), 0, z + dr * (CELL / 2 - 0.02)); add(zk, wg);
        }
      }
    }
    // the atrium has no ceiling, so its walls go higher, up to a glass roof (a dark frame against the night)
    { const b = box.W; for (const [x0, x1, z0, z1] of [[b.x0, b.x1, b.z0 - 0.3, b.z0], [b.x0, b.x1, b.z1, b.z1 + 0.3], [b.x0 - 0.3, b.x0, b.z0, b.z1], [b.x1, b.x1 + 0.3, b.z0, b.z1]]) blk(x0, x1, WALL_H, 11, z0, z1, '#bdb7aa', { zone: 'W' });
      for (let x = b.x0; x <= b.x1 + 0.01; x += 4) blk(x - 0.12, x + 0.12, 10.8, 11, b.z0, b.z1, '#2a2a30', { zone: 'W' });
      for (const sd of [-1, 1]) for (let x = b.x0 + 2; x < b.x1; x += 4) blk(x - 0.9, x + 0.9, 7.2, 7.9, sd < 0 ? b.z0 : b.z1 - 0.15, sd < 0 ? b.z0 + 0.15 : b.z1, '#fff1c8', { glow: 1.4, zone: 'W' }); }

    // ----- what fills each place (all of it helps you tell one feed from another) -----
    const B = box;
    { // FOOD COURT: counters with glowing menu boards along the top, round tables, a giant soda cup
      const b = B.F; for (let x = b.x0 + 1; x < b.x1 - 1; x += 3.6) { if (nearDoor(x, b.z0 + 1, 1)) continue; blk(x, x + 3, 0, 1.1, b.z0, b.z0 + 1.1, '#8a5a3a', { solid: true }); blk(x + 0.1, x + 2.9, 2.6, 3.6, b.z0 + 0.02, b.z0 + 0.12, pickOf(['#ffd23a', '#ff6a3d', '#ff3b7f', '#7bd389'], r), { glow: 1.5 }); }
      for (let i = 0; i < 9; i++) { const x = b.x0 + 3 + (i % 3) * 6.2 + (r() - 0.5), z = b.z0 + 5.5 + Math.floor(i / 3) * 3.6; cyl(x, 0, 0.72, z, 0.12, '#8a8a90', { seg: 8 }); solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6); cyl(x, 0.72, 0.8, z, 0.8, pickOf(['#ff6a3d', '#ffd23a', '#3aa8ff'], r), { seg: 14 });
        for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + r(); blk(x + Math.cos(a) * 1.1 - 0.22, x + Math.cos(a) * 1.1 + 0.22, 0, 0.5, z + Math.sin(a) * 1.1 - 0.22, z + Math.sin(a) * 1.1 + 0.22, '#c04030'); } }
      const sx = b.x0 + 2.4, sz = b.z1 - 2.4; cyl(sx, 0, 3.2, sz, 1, '#ff3b4e', { r2: 1.4, seg: 16, solid: true }); cyl(sx, 3.2, 3.35, sz, 1.45, '#ffffff', { seg: 16 }); cyl(sx + 0.4, 3.3, 5, sz, 0.1, '#ffffff', { seg: 8 }); }
    { // CINEMA: a huge glowing screen, rows of red seats, a popcorn machine
      const b = B.C; blk(b.x0 + 1.5, b.x1 - 1.5, 1.2, 4.4, b.z0 + 0.02, b.z0 + 0.2, '#cfe6ff', { glow: 1.25 });
      for (let rw = 0; rw < 3; rw++) { const z = b.z0 + 6 + rw * 3, y = 0.3 + rw * 0.25; for (const [x0, x1] of [[b.x0 + 2, (b.x0 + b.x1) / 2 - 1.2], [(b.x0 + b.x1) / 2 + 1.2, b.x1 - 2]]) { blk(x0, x1, 0, y, z - 0.5, z + 0.5, '#9a1a28', { solid: true }); blk(x0, x1, y, y + 0.7, z + 0.3, z + 0.5, '#b8202f'); } }
      blk(b.x1 - 3, b.x1 - 1.6, 0, 1.9, b.z1 - 2.2, b.z1 - 0.9, '#d02a2a', { solid: true }); blk(b.x1 - 2.95, b.x1 - 1.65, 1, 1.8, b.z1 - 2.25, b.z1 - 2.15, '#ffe27a', { glow: 1.6 });
      for (let x = b.x0 + 2; x < b.x1 - 1; x += 4.5) if (!nearDoor(x, b.z1 - 0.3, 1)) blk(x, x + 1.6, 1.4, 3.6, b.z1 - 0.12, b.z1 - 0.02, pickOf(['#ffd23a', '#3dd8ff', '#ff6fb5', '#7bd389'], r), { glow: 0.9 }); }
    { // ARCADE: rows of cabinets with glowing screens, a claw machine, air hockey
      const b = B.A; for (let rw = 0; rw < 2; rw++) for (let x = b.x0 + 3; x < b.x1 - 3; x += 1.5) { if (Math.abs(x - (b.x0 + b.x1) / 2) < 1) continue; const z = b.z0 + 4.5 + rw * 6;
        blk(x - 0.6, x + 0.6, 0, 2, z - 0.45, z + 0.45, '#16121e', { solid: true }); blk(x - 0.5, x + 0.5, 1.05, 1.75, z + 0.46, z + 0.5, pickOf(['#b07cff', '#3dd8ff', '#ff3b7f', '#b6ff3b', '#ffd23a'], r), { glow: 2.2 }); blk(x - 0.5, x + 0.5, 1.05, 1.75, z - 0.5, z - 0.46, pickOf(['#b07cff', '#3dd8ff', '#ff3b7f'], r), { glow: 2.2 }); blk(x - 0.55, x + 0.55, 2, 2.3, z - 0.5, z + 0.5, '#ff3b7f', { glow: 1.2 }); }
      blk(b.x1 - 3.2, b.x1 - 1.4, 0, 2.6, b.z1 - 3, b.z1 - 1.2, '#ff6fb5', { solid: true, glow: 0.3 }); blk(b.x1 - 3.1, b.x1 - 1.5, 1.2, 2.4, b.z1 - 3.02, b.z1 - 2.95, '#bff2ff', { glow: 1.2 });
      blk(b.x0 + 6, b.x0 + 9, 0, 0.9, b.z1 - 3, b.z1 - 1.4, '#3a8aff', { solid: true }); blk(b.x0 + 6.1, b.x0 + 8.9, 0.9, 0.92, b.z1 - 2.9, b.z1 - 1.5, '#e8f6ff', { glow: 0.8 }); }
    { // THE FOUNTAIN: a round pool with a glowing spout, benches, palms in planters
      const b = B.W, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      cyl(x, 0, 0.7, z, 3.6, '#a8a49a', { seg: 24 }); solid(x - 3, x + 3, z - 3, z + 3); cyl(x, 0.7, 0.72, z, 3.3, '#3ab0ff', { seg: 24, glow: 1 }); cyl(x, 0.7, 2.6, z, 0.5, '#c8c4ba', { seg: 12, r2: 0.3 }); cyl(x, 2.6, 2.75, z, 1.3, '#a8a49a', { seg: 16 }); cyl(x, 2.75, 4.4, z, 0.22, '#bfeaff', { glow: 1.8, r2: 0.06, seg: 8 });
      for (const [px, pz] of [[b.x0 + 2.5, b.z0 + 2.5], [b.x1 - 2.5, b.z0 + 2.5], [b.x0 + 2.5, b.z1 - 2.5], [b.x1 - 2.5, b.z1 - 2.5]]) { cyl(px, 0, 0.8, pz, 0.9, '#7a6a5a', { seg: 10, solid: true }); cyl(px, 0.8, 4.6, pz, 0.16, '#7a5a3a', { seg: 6 }); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; const g = paint(new THREE.ConeGeometry(0.35, 2.4, 4).rotateZ(PI / 2 + 0.5).rotateY(a), '#3f8a3a'); g.translate(px + Math.cos(a) * 1, 4.4, pz - Math.sin(a) * 1); add('W', g); } }
      for (const sd of [-1, 1]) for (const dx of [-7, 7]) blk(x + dx - 1.3, x + dx + 1.3, 0, 0.5, z + sd * 5 - 0.35, z + sd * 5 + 0.35, '#8a6a4a', { solid: true }); }
    { // CONCOURSE: kiosks are wall cells; benches, bins, potted plants, a photo booth
      for (const [c, rw] of [[1, 7], [17, 7]]) { const x = cx(c), z = cz(rw); blk(x - 0.4, x + 0.4, 0, 0.9, z - 0.4, z + 0.4, '#5a5a62', { solid: true }); }
      for (let c = 1; c < COLS - 1; c++) for (const rw of [6, 8]) { if (at(c, rw) !== '.' || r() > 0.45) continue; const x = cx(c), z = cz(rw) + (rw === 6 ? -1.4 : 1.4); if (nearDoor(x, z, 1)) continue; cyl(x, 0, 0.7, z, 0.45, '#9a6a4a', { seg: 8, solid: true }); ball(x, 1.15, z, 0.6, pickOf(['#3f8a3a', '#57a04a'], r), { det: 0 }); }
      { const x = cx(3), z = cz(7); blk(x - 0.9, x + 0.9, 0, 2.3, z - 2.05, z - 1.95, '#ff6fb5', { glow: 0.8 }); } }
    { // DEPARTMENT STORE: bright, white, clothes racks and MANNEQUINS (they look like people in a feed. That's the point)
      const b = B.D; for (let i = 0; i < 5; i++) { const x = b.x0 + 2.5 + i * 3.8, z = b.z0 + 3 + (i % 2) * 1.2; if (nearDoor(x, z, 0.5)) continue; blk(x - 1.3, x + 1.3, 1.5, 1.56, z - 0.05, z + 0.05, '#999'); for (let k = 0; k < 7; k++) blk(x - 1.2 + k * 0.38, x - 0.98 + k * 0.38, 0.6, 1.5, z - 0.3, z + 0.3, pickOf(['#ff3b4e', '#3aa8ff', '#ffd23a', '#7bd389', '#b07cff', '#ffffff', '#2a2a30'], r)); solid(x - 1.3, x + 1.3, z - 0.35, z + 0.35); }
      const mq = []; for (let k = 0; k < 400 && mq.length < 9; k++) { const x = b.x0 + 2 + r() * (b.x1 - b.x0 - 4), z = b.z0 + 6 + r() * (b.z1 - b.z0 - 8); if (mq.some(m => Math.hypot(m[0] - x, m[1] - z) < 2.6) || nearDoor(x, z, 0.8)) continue; mq.push([x, z]); }
      for (const [x, z] of mq) { const shirt = pickOf(['#ff3b4e', '#3aa8ff', '#ffd23a', '#7bd389', '#b07cff', '#ff6a2b', '#ff6fb5'], r); cyl(x, 0, 0.08, z, 0.35, '#888'); cyl(x, 0.08, 0.95, z, 0.06, '#ddd', { seg: 6 }); blk(x - 0.28, x + 0.28, 0.95, 1.65, z - 0.16, z + 0.16, shirt); ball(x, 1.86, z, 0.2, '#f2f0ec'); solid(x - 0.35, x + 0.35, z - 0.35, z + 0.35); }
      blk(b.x1 - 4.5, b.x1 - 1, 0, 1.1, b.z1 - 2.6, b.z1 - 1.6, '#e8e4dc', { solid: true }); }
    { // TOY STORE: a ball pit, a giant teddy, tall toy shelves
      const b = B.K, x = (b.x0 + b.x1) / 2, z = b.z0 + 5; blk(x - 3, x + 3, 0, 0.7, z - 2, z + 2, '#ff6fb5', { solid: true });
      for (let i = 0; i < 70; i++) ball(x - 2.7 + r() * 5.4, 0.7 + r() * 0.15, z - 1.7 + r() * 3.4, 0.2, pickOf(['#ff3b4e', '#3aa8ff', '#ffd23a', '#7bd389', '#ffffff'], r), { det: 0 });
      { const tx = b.x0 + 3, tz = b.z1 - 3; ball(tx, 1.2, tz, 1.3, '#a0683a', { sy: 1.1 }); ball(tx, 3, tz, 0.95, '#a0683a'); for (const sd of [-1, 1]) { ball(tx + sd * 0.75, 3.75, tz, 0.35, '#a0683a'); ball(tx + sd * 1.3, 1.7, tz + 0.3, 0.45, '#a0683a'); } ball(tx, 2.85, tz + 0.85, 0.35, '#e8c8a0'); solid(tx - 1.3, tx + 1.3, tz - 1.3, tz + 1.3); }
      for (let i = 0; i < 3; i++) { const sx = b.x0 + 8 + i * 4, sz = b.z1 - 4; blk(sx - 1.4, sx + 1.4, 0, 2.8, sz - 0.4, sz + 0.4, '#e8e2d6', { solid: true }); for (let y = 0.5; y < 2.8; y += 0.7) for (let k = 0; k < 5; k++) blk(sx - 1.3 + k * 0.52, sx - 0.95 + k * 0.52, y, y + 0.4, sz - 0.48, sz + 0.48, pickOf(['#ff3b4e', '#3aa8ff', '#ffd23a', '#7bd389', '#b07cff'], r)); } }
    { // PET STORE: glowing fish tanks along the walls, plants, a big bird cage
      const b = B.G; for (let x = b.x0 + 1; x < b.x1 - 2; x += 2.8) { if (nearDoor(x, b.z0, 1)) continue; blk(x, x + 2.4, 0, 0.9, b.z0, b.z0 + 1, '#2a2a30', { solid: true }); blk(x + 0.05, x + 2.35, 0.9, 2.3, b.z0 + 0.05, b.z0 + 0.95, '#3ae0c8', { glow: 1.3 }); for (let k = 0; k < 3; k++) ball(x + 0.4 + r() * 1.6, 1.2 + r() * 0.9, b.z0 + 0.98, 0.09, pickOf(['#ff8a2a', '#ffd23a', '#ff3b7f'], r), { det: 0, glow: 1 }); }
      for (let z = b.z0 + 3; z < b.z1 - 1; z += 2.8) { if (nearDoor(b.x1 - 0.5, z, 1)) continue; blk(b.x1 - 1, b.x1, 0, 0.9, z, z + 2.4, '#2a2a30', { solid: true }); blk(b.x1 - 0.95, b.x1 - 0.05, 0.9, 2.3, z + 0.05, z + 2.35, '#3ab0ff', { glow: 1.3 }); }
      const kx = (b.x0 + b.x1) / 2 - 2, kz = (b.z0 + b.z1) / 2 + 1; cyl(kx, 0, 0.2, kz, 1.2, '#c8a040', { seg: 16, solid: true }); for (let k = 0; k < 12; k++) { const a = k * TAU / 12; cyl(kx + Math.cos(a) * 1.1, 0.2, 3, kz + Math.sin(a) * 1.1, 0.03, '#c8a040', { seg: 4 }); } cyl(kx, 3, 3.6, kz, 0.05, '#c8a040', { r2: 1.2, seg: 16 }); ball(kx, 1.6, kz, 0.3, '#3dd86a', { sy: 1.4 }); ball(kx, 2.05, kz + 0.15, 0.18, '#ff3b4e');
      for (let i = 0; i < 6; i++) { const x = b.x0 + 3 + r() * (b.x1 - b.x0 - 8), z = b.z0 + 4 + r() * (b.z1 - b.z0 - 6); if (Math.hypot(x - kx, z - kz) < 2.6 || nearDoor(x, z, 0.8)) continue; cyl(x, 0, 0.6, z, 0.4, '#8a5a3a', { seg: 8, solid: true }); ball(x, 1.2, z, 0.75, pickOf(['#3f8a3a', '#2f7a4a', '#5a9a3a'], r), { det: 0, sy: 1.2 }); } }

    // ----- store signs: one atlas of names, one mesh. Over every door, telling you what is on the other side -----
    const signNames = [...new Set(ROOMS.map(k => ZONES[k].name))];
    const atlas = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96 * signNames.length; const x = c.getContext('2d');
      signNames.forEach((nm, i) => { const k = ROOMS.find(k => ZONES[k].name === nm), Z = ZONES[k]; x.fillStyle = '#0c0b10'; x.fillRect(0, i * 96, 512, 96); x.strokeStyle = Z.sign; x.lineWidth = 5; x.strokeRect(5, i * 96 + 5, 502, 86);
        x.font = '800 62px Oxanium, sans-serif'; const w = x.measureText(nm).width, s = Math.min(1, 470 / w); x.save(); x.translate(256, i * 96 + 50); x.scale(s, 1); x.fillStyle = Z.sign; x.shadowColor = Z.sign; x.shadowBlur = 10; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(nm, 0, 0); x.restore(); });
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const signM = keep(new THREE.MeshBasicMaterial({ map: atlas, fog: true }));
    const signGeos = [];
    function sign(name, x, y, z, ry, w = 3.9) {
      const i = signNames.indexOf(name), g = new THREE.PlaneGeometry(w, w * 96 / 512), uv = g.attributes.uv, n0 = signNames.length;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k), 1 - (i + 1 - uv.getY(k)) / n0);
      g.rotateY(ry); g.translate(x, y, z); signGeos.push(g);
    }
    for (const [c, rw] of doors) { // the sign faces the side you stand on and names the side beyond
      const x = cx(c), z = cz(rw), hor = at(c, rw - 1) === '#'; // a door in a wall column (walk east-west) or a wall row (walk north-south)
      if (hor) { const L = at(c - 1, rw), Rr = at(c + 1, rw); sign(ZONES[Rr].name, x - 2, 4.4, z, -PI / 2); sign(ZONES[L].name, x + 2, 4.4, z, PI / 2); blk(x - 2.05, x + 2.05, 4.75, 4.9, z - 1.9, z + 1.9, '#1a1820', { zone: '.' }); }
      else { const Up = at(c, rw - 1), Dn = at(c, rw + 1); sign(ZONES[Up].name, x, 4.4, z + 2, 0); sign(ZONES[Dn].name, x, 4.4, z - 2, PI); blk(x - 1.9, x + 1.9, 4.75, 4.9, z - 2.05, z + 2.05, '#1a1820', { zone: '.' }); }
    }
    for (const k of ['F', 'C', 'A', 'D', 'K', 'G']) { const b = B[k], top = b.z0 < 0, z = top ? b.z0 + 0.03 : b.z1 - 0.03; if (k === 'C') continue; sign(ZONES[k].name, (b.x0 + b.x1) / 2 + (k === 'F' ? 4 : 0), 4.1, z, top ? 0 : PI, 7); }
    sign(ZONES.C.name, (B.C.x0 + B.C.x1) / 2, 4.68, B.C.z0 + 0.25, 0, 2.6);
    const signMesh = new THREE.Mesh(keep(mergeGeometries(signGeos, false)), signM); signGeos.forEach(g => g.dispose()); signGeos.length = 0; world.add(signMesh);

    // merge each place into one mesh (after the signs: the header over each door is a piece of the concourse too). The pieces
    // are let go of once joined: the browser may keep this function's variables after the game, so 15,000 pieces of mall
    // left in a list stayed on the TV for the rest of the night after a second play
    const meshes = [];
    for (const [, geos] of parts) { const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); g.computeBoundingSphere(); g.computeBoundingBox(); const m = new THREE.Mesh(g, mallM); world.add(m); meshes.push(m); own.push(g); }
    parts.clear();

    // ================= the people =================
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), _p = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    // helmet cams: a little black box with a red light on everyone's head (one instanced mesh), the snap flash (another)
    const camGeo = (() => { const ps = []; const a = (g, c, glow, p) => { const q = paint(g, c, glow); q.translate(...p); ps.push(q); };
      a(new THREE.BoxGeometry(0.16, 0.12, 0.22), '#1a1a1e', 0, [0, 0, 0]); a(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10).rotateX(PI / 2), '#3a3a44', 0, [0, 0, -0.13]); a(new THREE.BoxGeometry(0.04, 0.04, 0.04), '#ff2020', 3, [0.05, 0.07, 0.05]);
      const g = mergeGeometries(ps, false); ps.forEach(x => x.dispose()); return keep(g); })();
    const camIM = new THREE.InstancedMesh(camGeo, mallM, Math.max(1, n)); camIM.frustumCulled = false; world.add(camIM);
    const flashIM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), Math.max(1, n)); flashIM.frustumCulled = false; world.add(flashIM);
    for (let i = 0; i < n; i++) flashIM.setColorAt(i, col.set('#000'));

    const score = new Map(players.map(s => [s, { snaps: 0, got: 0, wrong: 0, misses: 0 }]));
    // spawn points: walkable cells, not doors, nothing solid there
    const spots = []; for (let rw = 0; rw < ROWS; rw++) for (let c = 0; c < COLS; c++) { const k = at(c, rw); if (k === '#' || isDoor(c, rw)) continue; for (const [ox, oz] of [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = cx(c) + ox, z = cz(rw) + oz; if (!blocked(x, z) && !blocked(x + 0.5, z) && !blocked(x - 0.5, z)) { spots.push({ x, z, k }); break; } } }
    function farSpot(avoid, rnd = Math.random) { // a spot far from everyone in avoid, in a place none of them is in if it can
      let best = null, bs = -1; for (let t = 0; t < 40; t++) { const s = spots[Math.floor(rnd() * spots.length)]; let d = 1e9; for (const a of avoid) d = Math.min(d, Math.hypot(a.x - s.x, a.z - s.z) + (zoneAt(a.x, a.z) === s.k ? -10 : 0)); if (d > bs) { bs = d; best = s; } } return best;
    }
    const P = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); world.add(ch.root);
      // a stand-in: the whole body in one mesh, standing still, for when a friend is far off in a cam (one draw instead of ~9)
      let proxy = null; try {
        ch.st.move = 'stand'; ch.update(0, 0.016); ch.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(ch.root.matrixWorld).invert(), gs = []; let mat = null;
        ch.root.traverse(o => { if (!o.isMesh || !o.visible) return; if (!mat) mat = o.material; if (o.material !== mat) return; const g = o.geometry.clone(); g.applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld)); gs.push(g.index ? g.toNonIndexed() : g); });
        const mg = mergeGeometries(gs, false); gs.forEach(g => g.dispose()); if (mg) { proxy = new THREE.Mesh(keep(mg), mat); proxy.visible = false; world.add(proxy); }
      } catch (e) { proxy = null; }
      return { seat, i, ch, proxy, x: 0, z: 0, h: 0, eye: Math.max(1.3, ch.height - 0.18), spd: 0, stam: 1, tgt: -1, cd: 0, blind: 0, lost: 0, grace: 0, flash: 0, bob: 0, by: null, bot: !!seat.bot, botT: 0, botTurn: 0, botSeen: 0, botLast: [0, 0, 0], hunt: 3 + Math.random() * 6, field: null, fieldT: 0, run: false };
    });
    { const placed = []; for (const p of P) { const s = farSpot(placed, R0); p.x = s.x; p.z = s.z; p.h = R0() * TAU; placed.push(p); } }
    // targets: a ring, so everyone starts hunting one friend and hunted by one
    { const o = shuffle(P.map(p => p.i), R0); if (n > 1) o.forEach((pi, k) => { P[pi].tgt = o[(k + 1) % n]; }); }
    function newTarget(p, not = -1) { // whoever has the fewest hunters right now
      if (n < 2) { p.tgt = -1; return; } const hunters = i => P.filter(q => q.tgt === i).length;
      const opts = P.filter(q => q !== p && (q.i !== not || n < 3)); const lo = Math.min(...opts.map(q => hunters(q.i))); p.tgt = pickOf(opts.filter(q => hunters(q.i) === lo)).i;
    }

    // ================= the TV: a cell each, all the same size =================
    function gridFor(k) { if (k <= 1) return [1, 1]; if (k === 2) return [2, 1]; if (k <= 4) return [2, 2]; if (k <= 6) return [3, 2]; return [4, 2]; }
    let views = [], W = innerWidth, H = innerHeight, slots = [], spare = null, order = P.map(p => p.i), scrambled = false, lights = true, lightsT = 0, nv = 0;
    hud.innerHTML = `<div class="bc-panels"></div><div class="bc-board"><div class="bc-top"><b class="bc-clock">3:00</b><span class="bc-ev"></span></div><div class="bc-rows"></div></div><div class="bc-say"></div><div class="bc-big"></div>`;
    const el = { panels: hud.querySelector('.bc-panels'), board: hud.querySelector('.bc-board'), rows: hud.querySelector('.bc-rows'), clock: hud.querySelector('.bc-clock'), ev: hud.querySelector('.bc-ev'), top: hud.querySelector('.bc-top'), big: hud.querySelector('.bc-big'), say: hud.querySelector('.bc-say') };
    const noise = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), im = x.createImageData(96, 96); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); return c.toDataURL(); })();
    hud.style.setProperty('--bc-noise', `url(${noise})`);
    function buildViews() {
      const [cols, rows] = gridFor(n); slots = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) slots.push([i / cols, j / rows, 1 / cols, 1 / rows]);
      spare = slots.length > n ? slots[n] : null;
      if (!spare) for (const s of slots) { s[1] *= 0.925; s[3] *= 0.925; } // no spare cell: the clock and the snaps get a strip along the bottom, not a corner of somebody's cam
      views = P.map(p => {
        const cam = new THREE.PerspectiveCamera(70, 1, 0.08, 60); cam.rotation.order = 'YXZ';
        const d = document.createElement('div'); d.className = 'bc-p'; d.style.setProperty('--pc', ctx.color(p.seat));
        d.innerHTML = `<div class="vf"><i></i><i></i><i></i><i></i></div><div class="tag"><b>${esc(p.seat.name)}</b></div><div class="rec">● REC</div><div class="tr osd"></div><div class="bl osd"></div><div class="unit"></div><div class="nvl">NIGHT VISION</div><div class="blnd"></div><div class="static"><b>SIGNAL LOST</b><small></small></div><div class="msg"></div>`;
        el.panels.appendChild(d);
        const q = {}; for (const e of d.querySelectorAll('[class]')) q[e.classList[0]] = e;
        return { p, cam, d, q, rect: null, txt: {} };
      });
      place();
    }
    function place() {
      views.forEach((v, k) => { const [x, y, w, h] = slots[order.indexOf(v.p.i)] || slots[k]; v.rect = [x * W, y * H, w * W, h * H];
        const asp = (w * W) / (h * H); v.cam.aspect = asp; v.cam.fov = clamp(2 * Math.atan(Math.tan(HFOV / 2 * PI / 180) / asp) * 180 / PI, 58, 100); v.cam.updateProjectionMatrix();
        const hh = Math.tan(v.cam.fov / 2 * PI / 180) * asp; v.d.style.setProperty('--vf', (Math.tan(CONE) / hh * 100).toFixed(1) + '%'); // the viewfinder: exactly the snap's reach, side to side
        Object.assign(v.d.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); v.d.classList.toggle('small', w * h < 0.15); });
      el.board.style.display = spare ? '' : 'none';
      if (spare) { const [x, y, w, h] = spare; Object.assign(el.board.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); el.board.classList.remove('mini'); }
      else { Object.assign(el.board.style, { display: '', left: '', top: '', width: '', height: '' }); el.board.classList.add('mini'); }
    }
    const big = (t, s = '', secs = 2) => { el.big.innerHTML = `${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}`; el.big.classList.remove('pop'); void el.big.offsetWidth; el.big.classList.add('pop'); bigT = secs; };
    function say(t, hot = false) { const d = document.createElement('div'); d.textContent = t; if (hot) d.className = 'hot'; el.say.prepend(d); while (el.say.children.length > 3) el.say.lastChild.remove(); setTimeout(() => d.classList.add('old'), 3200); }

    // ----- phones -----
    function phoneFor(p) {
      const t = P[p.tgt];
      ctx.screen(p.seat, { kind: 'stick', hint: t ? `FIND ${t.seat.name}` : 'Look around', buttons: [{ label: 'SNAP', sub: t ? `photo ${t.seat.name}` : 'take a photo' }, { label: 'RUN', sub: 'hold' }] });
      ctx.status(p.seat, { msg: t ? `TARGET: ${t.seat.name}` : 'NO TARGET' });
    }

    // ================= what happens =================
    let phase = 'intro', pt = ctx.test ? 1.2 : 4, T = 0, tP = 0, bigT = 0, cdLast = 0, scrT = 0, endT = 0, uiT = 0, paT = 22;
    function inView(p, q) { // is q in p's viewfinder, and how far off the middle
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > SNAP_R || d < 0.01) return null;
      const off = Math.abs(wrap(Math.atan2(-dx, -dz) - p.h)); if (off > CONE + Math.atan(0.35 / d)) return null;
      if (!los(p.x, p.z, q.x, q.z)) return null; return { d, off };
    }
    function snap(p) {
      if (phase !== 'play' || p.lost > 0 || p.cd > 0) return false;
      p.cd = SNAP_CD; p.flash = 1; snd('bc-snap', 'click', 0.8, 1.3); ctx.noise({ dur: 0.08, vol: 0.12, f: 5000 }); ctx.vibrate(p.seat, 30);
      const v = views[p.i]; if (v) { v.d.classList.remove('flash'); void v.d.offsetWidth; v.d.classList.add('flash'); }
      let best = null; for (const q of P) { if (q === p || q.lost > 0) continue; const o = inView(p, q); if (o && (!best || o.off < best.o.off)) best = { q, o }; }
      if (!best) { score.get(p.seat).misses++; if (Math.random() < 0.25) say(pickOf(SAY.miss(p.seat.name))); return 'miss'; }
      const q = best.q;
      if (q.i === p.tgt && q.grace <= 0) { got(p, q); return 'got'; }
      if (q.i === p.tgt) return 'grace';
      q.blind = BLIND_T; score.get(p.seat).wrong++; ctx.vibrate(q.seat, 120); say(pickOf(SAY.wrong(p.seat.name, q.seat.name)));
      const vq = views[q.i]; if (vq) { vq.d.classList.remove('blind'); void vq.d.offsetWidth; vq.d.classList.add('blind'); }
      return 'wrong';
    }
    function got(p, q) {
      score.get(p.seat).snaps++; score.get(q.seat).got++;
      q.lost = LOST_T; q.by = p; q.spd = 0; snd('bc-got', 'ding', 0.8); snd('bc-lost', 'buzz', 0.5); ctx.vibrate(q.seat, 400); ctx.vibrate(p.seat, 200);
      say(pickOf(SAY.got(p.seat.name, q.seat.name)), true); q.ch.st.move = 'tumble';
      newTarget(p, q.i); p.hunt = 5 + Math.random() * 7; phoneFor(p); ctx.status(q.seat, { msg: `SNAPPED BY ${p.seat.name}` });
    }
    function respawn(q) {
      const s = farSpot(P.filter(o => o !== q)); q.x = s.x; q.z = s.z; q.h = Math.random() * TAU; q.lost = 0; q.grace = GRACE; q.ch.st.move = 'stand'; phoneFor(q);
    }
    function setLights(on) {
      lights = on; nv = on ? 0 : 1; U.glow.value = on ? 1 : 0.3;
      hemi.color.set(on ? 0xfff2e0 : 0x9aff9a); hemi.groundColor.set(on ? 0x40384a : 0x1a3a1a); hemi.intensity = on ? 2.4 : 2.0; sun.intensity = on ? 0.9 : 0;
      const f = on ? FOG : col.set('#041a08'); world.background.copy(f); world.fog.color.copy(f); world.fog.near = on ? 14 : 4; world.fog.far = on ? 46 : 22;
      signM.color.set(on ? 0xffffff : 0x8aff8a);
      for (const v of views) v.d.classList.toggle('nv', !on);
      if (!on) { big('LIGHTS OUT', 'night vision on · 20 seconds', 2.4); snd('bc-dark', 'thud', 0.7); for (const p of P) ctx.vibrate(p.seat, 200); }
      else if (phase === 'play') big('POWER BACK', '', 1.4);
    }
    function scramble() {
      scrambled = true; order = shuffle(P.map(p => p.i)); place(); snd('bc-scr', 'buzz', 0.6);
      views.forEach((v, k) => { v.d.classList.add('scr'); v.q.tag.innerHTML = `<b>CAM ${order.indexOf(v.p.i) + 1}</b>`; });
      big('CAMS SCRAMBLED', 'which one is you?', 2.6); for (const p of P) { ctx.vibrate(p.seat, 300); ctx.status(p.seat, { msg: `TARGET: ${P[p.tgt] ? P[p.tgt].seat.name : '-'} · WHICH CAM IS YOU?` }); }
    }
    function finish() {
      phase = 'over'; endT = ctx.test ? 1.5 : 4.5;
      const rows = P.map(p => ({ p, ...score.get(p.seat) })), best = Math.max(0, ...rows.map(x => x.snaps)), top = best > 0 ? rows.filter(x => x.snaps === best) : [];
      G.results = rows.map(x => ({ id: x.p.seat.uid, take: Math.min(4, x.got), give: top.includes(x) ? 3 : 0, win: top.includes(x), note: `${x.snaps} snap${x.snaps === 1 ? '' : 's'} · snapped ${x.got}×` }));
      const most = [...rows].sort((a, b) => b.got - a.got)[0];
      G.headline = top.length ? `${top.map(x => x.p.seat.name).join(' & ')} got the most shots (${best})${most && most.got > 1 ? `. ${most.p.seat.name} got snapped ${most.got} times` : ''}` : 'Nobody got a single picture';
      big('TIME', top.length ? `${top.map(x => x.p.seat.name).join(' & ')} · ${best} snap${best === 1 ? '' : 's'}` : 'nobody got a picture', 4);
      for (const p of P) ctx.screen(p.seat, { kind: 'wait', title: `You got ${score.get(p.seat).snaps} snap${score.get(p.seat).snaps === 1 ? '' : 's'}`, body: `Snapped ${score.get(p.seat).got} times.` });
      for (const v of views) { v.d.classList.remove('scr'); v.q.tag.innerHTML = `<b>${esc(v.p.seat.name)}</b>`; }
    }

    // ----- bots: they "watch the TV" (know where their target is), walk the halls by a distance map, and snap when lined up -----
    function fieldTo(x, z) { // steps to (x, z) from every walkable cell
      const f = new Int16Array(COLS * ROWS).fill(-1), [c0, r0] = cellOf(x, z), qq = [[c0, r0]]; f[bk(c0, r0)] = 0;
      for (let h = 0; h < qq.length; h++) { const [c, rw] = qq[h]; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = c + dc, b = rw + dr; if (at(a, b) === '#' || f[bk(a, b)] >= 0) continue; f[bk(a, b)] = f[bk(c, rw)] + 1; qq.push([a, b]); } }
      return f;
    }
    function botInput(p, dt) {
      const t = P[p.tgt]; let want = p.h, go = 0.8, run = false, press = false;
      if (t && t.lost <= 0 && (p.hunt -= dt) <= 0) {
        const d = Math.hypot(t.x - p.x, t.z - p.z), see = d < 14 && los(p.x, p.z, t.x, t.z);
        if (see) { want = Math.atan2(-(t.x - p.x), -(t.z - p.z)); go = d > 5 ? 1 : 0.4; run = d > 7 && p.stam > 0.3; p.botSeen += dt; if (p.botSeen > 0.45 && inView(p, t) && t.grace <= 0) press = true; }
        else {
          p.botSeen = 0; if ((p.fieldT -= dt) <= 0) { p.fieldT = 0.6; p.field = fieldTo(t.x, t.z); }
          const [c, rw] = cellOf(p.x, p.z); let bc = null, bv = 1e9; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = p.field ? p.field[bk(c + dc, rw + dr)] : -1; if (v >= 0 && v < bv && at(c + dc, rw + dr) !== '#') { bv = v; bc = [c + dc, rw + dr]; } }
          if (bc) want = Math.atan2(-(cx(bc[0]) - p.x), -(cz(bc[1]) - p.z)); run = p.stam > 0.7;
        }
      }
      // feelers: steer round props in the way
      for (const k of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2]) { const hh = want + k; if (!blocked(p.x - Math.sin(hh) * 1.1, p.z - Math.cos(hh) * 1.1)) { want = hh; break; } }
      if ((p.botT -= dt) <= 0) { p.botT = 1; const moved = Math.hypot(p.x - p.botLast[0], p.z - p.botLast[1]); if (moved < 0.5) p.botTurn = 0.7; p.botLast = [p.x, p.z]; }
      if (p.botTurn > 0) { p.botTurn -= dt; want = p.h + 1.6; }
      const e = wrap(want - p.h); return { x: clamp(-e * 2, -1, 1), y: Math.abs(e) > 1.2 ? 0.15 : go, run, press };
    }

    function stepPlayer(p, dt) {
      p.cd = Math.max(0, p.cd - dt); p.flash = Math.max(0, p.flash - dt * 4); p.blind = Math.max(0, p.blind - dt); p.grace = Math.max(0, p.grace - dt);
      if (p.lost > 0) { p.lost -= dt; if (p.lost <= 0 && phase === 'play') respawn(p); p.ch.update(T, dt); return; }
      let ix = 0, iy = 0, run = false, press = false;
      if (phase === 'play' && !p.held) {
        if (p.bot) { const b = botInput(p, dt); ix = b.x; iy = b.y; run = b.run; press = b.press; }
        else { const c = ctx.ctl(p.seat); ix = c.x; iy = c.y; run = c.down(1); press = c.pressed(0); }
      }
      if (press) snap(p);
      p.run = run && iy > 0.2 && p.stam > 0.05; p.stam = clamp(p.stam + (p.run ? -dt / 3.2 : dt / 5), 0, 1);
      const slow = p.blind > 0 ? 0.45 : 1, top = (p.run ? RUNV : WALK) * slow, want = iy >= 0 ? iy * top : iy * WALK * 0.6;
      p.spd += (want - p.spd) * Math.min(1, dt * 8); p.h = wrap(p.h - ix * TURN * (p.run ? 0.8 : 1) * dt);
      p.x += -Math.sin(p.h) * p.spd * dt; p.z += -Math.cos(p.h) * p.spd * dt; pushOut(p);
      p.bob += Math.abs(p.spd) * dt * 2.1;
      p.ch.st.move = Math.abs(p.spd) > 0.6 ? 'run' : 'stand'; p.ch.update(T, dt);
    }
    // per-cam culling: a friend behind a wall is not drawn in that cam (the walls are the big win in a mall)
    const seen = (v, q) => { const p = v.p; if (q === p) return false; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 46) return false; const sx = Math.cos(p.h) * 0.4, sz = -Math.sin(p.h) * 0.4;
      return los(p.x, p.z, q.x, q.z) || los(p.x + sx, p.z + sz, q.x + sx, q.z + sz) || los(p.x - sx, p.z - sz, q.x - sx, q.z - sz); };

    // ================= drawing: every cam gets its cell =================
    function drawViews(rr) {
      const ac = rr.autoClear, ar = rr.info.autoReset, cc = rr.getClearColor(new THREE.Color()), ca = rr.getClearAlpha();
      rr.autoClear = false; rr.info.autoReset = false; rr.setScissorTest(true); rr.setClearColor(world.background, 1);
      world.updateMatrixWorld(); world.matrixWorldAutoUpdate = false; // once for all the views
      for (const v of views) {
        const [x, y, w, h] = v.rect, gap = 2; rr.setViewport(x + gap, H - y - h + gap, w - gap * 2, h - gap * 2); rr.setScissor(x + gap, H - y - h + gap, w - gap * 2, h - gap * 2);
        // friends in this cam: the two nearest within 6 m drawn whole, the rest as their one-mesh stand-ins
        const vis = []; for (const q of P) { q.ch.root.visible = false; if (q.proxy) q.proxy.visible = false; if (q.lost <= 0 && seen(v, q)) vis.push([Math.hypot(q.x - v.p.x, q.z - v.p.z), q]); }
        vis.sort((a, b) => a[0] - b[0]).forEach(([d, q], k) => { if ((d < 6 && k < 2) || !q.proxy) q.ch.root.visible = true; else q.proxy.visible = true; });
        camIM.setMatrixAt(v.p.i, ZERO); camIM.instanceMatrix.needsUpdate = true;
        rr.clear(); rr.render(world, v.cam);
        camIM.setMatrixAt(v.p.i, v.p.lost > 0 ? ZERO : v.p.camM);
      }
      world.matrixWorldAutoUpdate = true;
      for (const q of P) { q.ch.root.visible = q.lost <= 0; if (q.proxy) q.proxy.visible = false; }
      rr.setScissorTest(false); rr.setViewport(0, 0, W, H); rr.autoClear = ac; rr.info.autoReset = ar; rr.setClearColor(cc, ca);
    }
    scene.onAfterRender = rr => { try { drawViews(rr); } catch (e) { console.warn('[bodycam] draw', e); } };

    const STAMP = () => { const s = Math.floor(T), m0 = 14 + Math.floor(s / 60); return `DEC 17  03:${String(m0 % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
    function stepViews() {
      for (const v of views) { const p = v.p, bob = Math.sin(p.bob * PI) * 0.05 * Math.min(1, Math.abs(p.spd) / 3), sway = Math.cos(p.bob * PI * 0.5) * 0.012 * Math.min(1, Math.abs(p.spd) / 3);
        v.cam.position.set(p.x, p.eye + bob, p.z); v.cam.rotation.set(-0.06 + bob * 0.2, p.h, sway); }
      if ((uiT -= 1 / 30) > 0) return; uiT = 0.1;
      const set = (v, k, val, prop = 'textContent') => { if (v.txt[k] !== val) { v.txt[k] = val; v.q[k][prop] = val; } };
      const stamp = STAMP();
      views.forEach((v, k) => { const p = v.p;
        set(v, 'tr', stamp); set(v, 'unit', `BODYCAM ${String((scrambled ? order.indexOf(p.i) : p.i) + 1).padStart(2, '0')}`); set(v, 'bl', `${p.run ? 'RUN' : Math.abs(p.spd) > 0.5 ? 'WALK' : 'STILL'} · BAT ${Math.round(100 - T / LIMIT * 60)}%`);
        v.d.classList.toggle('lost', p.lost > 0); v.d.classList.toggle('grace', p.grace > 0 && phase === 'play');
        if (p.lost > 0) set(v, 'static', `<b>SIGNAL LOST</b><small>${scrambled ? 'SNAPPED' : `SNAPPED BY ${esc(p.by ? p.by.seat.name : '')}`}</small>`, 'innerHTML');
        set(v, 'msg', phase === 'intro' ? 'CAM BOOTING…' : p.grace > 0 && phase === 'play' ? 'RECONNECTED' : '');
        // a friend in your viewfinder: the frame lights up (your target or not, you can't tell from the TV, only from your phone)
        let lined = false; if (phase === 'play' && p.lost <= 0) for (const q of P) if (q !== p && q.lost <= 0 && inView(p, q)) { lined = true; break; }
        if (lined && !p.lined && p.cd <= 0 && T - (p.chirpT || -9) > 1.2) { p.chirpT = T; ctx.tone({ type: 'square', f0: 1760, f1: 1760, dur: 0.035, vol: 0.03 }); ctx.tone({ type: 'square', f0: 1760, f1: 1760, dur: 0.035, vol: 0.03, at: 0.08 }); } // autofocus: somebody has a friend lined up
        p.lined = lined; v.d.classList.toggle('lined', lined); v.d.classList.toggle('cd', p.cd > 0.2);
      });
      const left = Math.max(0, LIMIT - tP), ls = Math.ceil(left); el.clock.textContent = `${Math.floor(ls / 60)}:${String(ls % 60).padStart(2, '0')}`; el.top.classList.toggle('hot', left < 15 && phase === 'play');
      el.ev.textContent = phase === 'intro' ? 'CAMS ON' : phase === 'over' ? 'TIME' : !lights ? 'LIGHTS OUT' : scrambled ? 'SCRAMBLED' : '';
      const rows = P.map(p => ({ p, s: score.get(p.seat) })).sort((a, b) => b.s.snaps - a.s.snaps || a.s.got - b.s.got);
      const html = `<h4>SNAPS</h4>` + rows.map(x => `<div style="--pc:${ctx.color(x.p.seat)}"><span>${esc(x.p.seat.name)}</span><em>${x.s.snaps}</em></div>`).join('');
      if (el.rows._h !== html) { el.rows._h = html; el.rows.innerHTML = html; }
    }

    G.update = dt => {
      T += dt; if ((bigT -= dt) <= 0) el.big.classList.remove('pop');
      if (phase === 'intro') { pt -= dt; const c = Math.ceil(pt); if (c !== cdLast && c <= 3 && c >= 1) { cdLast = c; big(String(c), '', 0.9); ctx.tone({ type: 'square', f0: 440, f1: 440, dur: 0.12, vol: 0.07 }); }
        if (pt <= 0) { phase = 'play'; tP = 0; big('FIND THEM', 'your target is on your phone', 1.6); ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.25, vol: 0.1 }); } }
      else if (phase === 'play') {
        tP += dt;
        // the mall's PA: a ding-dong and a line now and then (the closed mall's only other voice)
        if ((paT -= dt) <= 0) { paT = 30 + Math.random() * 18; ctx.tone({ type: 'sine', f0: 660, f1: 660, dur: 0.42, vol: 0.07 }); ctx.tone({ type: 'sine', f0: 523, f1: 523, dur: 0.6, vol: 0.07, at: 0.45 }); if (!ctx.test) say(pickOf(SAY.pa)); }
        if (LIGHTS_AT >= 0 && lights && lightsT === 0 && tP >= LIGHTS_AT && tP < LIMIT - SCRAMBLE - 2) { lightsT = LIGHTS_LEN; setLights(false); }
        if (lightsT > 0 && (lightsT -= dt) <= 0) { lightsT = -1; setLights(true); }
        if (SCRAMBLE > 0 && !scrambled && n > 1 && tP >= LIMIT - SCRAMBLE) { if (!lights) { lightsT = -1; setLights(true); } scramble(); }
        if (tP >= LIMIT) finish();
      } else if (phase === 'over') { if ((endT -= dt) <= 0 && !G.done) G.done = true; }
      for (const p of P) stepPlayer(p, dt);
      // bodies, helmet cams and flashes
      P.forEach((p, i) => {
        p.ch.root.position.set(p.x, 0, p.z); p.ch.root.rotation.y = p.h + PI; if (p.proxy) { p.proxy.position.set(p.x, Math.abs(Math.sin(p.bob * PI)) * 0.06 * Math.min(1, Math.abs(p.spd) / 3), p.z); p.proxy.rotation.y = p.h + PI; }
        _e.set(0, p.h, 0); _q.setFromEuler(_e); _m.compose(_p.set(p.x - Math.sin(p.h) * 0.05, p.eye + 0.3, p.z - Math.cos(p.h) * 0.05), _q, _s.set(1, 1, 1)); p.camM = (p.camM || new THREE.Matrix4()).copy(_m); camIM.setMatrixAt(i, p.lost > 0 ? ZERO : _m);
        const f = p.flash; _m.makeScale(f * 1.4 + 0.001, f * 1.4 + 0.001, f * 1.4 + 0.001).setPosition(p.x - Math.sin(p.h) * 0.5, p.eye + 0.2, p.z - Math.cos(p.h) * 0.5); flashIM.setMatrixAt(i, f > 0 ? _m : ZERO); flashIM.setColorAt(i, col.setScalar(f * 1.2));
      });
      camIM.instanceMatrix.needsUpdate = true; flashIM.instanceMatrix.needsUpdate = true; if (flashIM.instanceColor) flashIM.instanceColor.needsUpdate = true;
      stepViews();
    };
    G.resize = (w, h) => { W = w; H = h; place(); };
    G.onQuality = () => { };
    G.dispose = () => {
      scene.onAfterRender = () => { };
      for (const p of P) { world.remove(p.ch.root); p.ch.dispose(); if (p.proxy) { world.remove(p.proxy); p.proxy = null; } } // (each stand-in is a whole body: 2.4 MB for seven)
      for (const m of meshes) world.remove(m);
      for (const o of own) o.dispose && o.dispose();
      meshes.length = own.length = 0; // (the joined mall too: the same reason as the pieces)
      ctx.renderer.setScissorTest(false);
    };
    // ----- test hooks -----
    Object.defineProperties(G, Object.getOwnPropertyDescriptors({
      scene, camera, world, MAP, CELL, score, solids, doors,
      get P() { return P; }, get views() { return views; }, get phase() { return phase; }, get tP() { return tP; }, get lights() { return lights; }, get scrambled() { return scrambled; }, get order() { return order; },
      place(i, x, z, h = 0) { const p = P[i]; p.x = x; p.z = z; p.h = h; p.spd = 0; p.lost = 0; }, // h 0 looks toward -z
      snap(i) { return snap(P[i]); }, hold(on = true, but = -1) { for (const p of P) p.held = on && p.i !== but; }, setTarget(i, t) { P[i].tgt = t; phoneFor(P[i]); }, grace(i, v) { P[i].grace = v; }, cool(i) { P[i].cd = 0; },
      lightsOut() { if (phase === 'play' && lights) { lightsT = LIGHTS_LEN; setLights(false); } }, scramble() { if (!scrambled) scramble(); }, end() { if (phase === 'play') finish(); },
      cellOf, zoneAt, los, cx, cz, spots, inView: (i, j) => inView(P[i], P[j]),
    }));
    buildViews();
    for (const p of P) { phoneFor(p); p.ch.update(0, 0.016); }
    big('BODYCAM SPLIT', 'find your target on the other cams', ctx.test ? 1 : 2.4);
    return G;
  },
};
