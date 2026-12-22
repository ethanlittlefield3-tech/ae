// ---------- BAD TRIP: one friend is the TRIP SITTER, everyone else is tripping ----------
// The crew walks a hallway that breathes, each in their own first-person view on the TV. The TV lies to them: floor
// that is really a hole, a hole that is really floor, a pillar that is not drawn, the real door bricked up and two
// painted-on doors that look open. The sitter's phone shows the truth as a little map, and the sitter talks the crew
// to the exit, out loud. The sitter can also FLASH the truth onto the TV for a moment, or yell HOLD IT, which stops
// everybody where they stand. Every few seconds the walls move (a new lie), and every trip is another universe with a
// new sitter. Friends look like lizards. Out is points; the worst friend of each trip drinks.
// Each view is drawn by its own camera after the shell's (empty) scene, like BODYCAM. No physics engine: tiles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P as Part, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { COLS, NZ, START, F, H, W, D, P, X, doorRow, roomOf, realDoor, makeHall, makeLie, truthView, phoneMap, scoreTrip } from './badtrip-logic.js';

const PI = Math.PI, S = 2, EYE = 1.5, CEIL = 3.4, RAD = 0.32, WALK = 3.3, TIP = 0.4, FALL_T = 1.1, BONK_CD = 0.8;
const HFOV = 96 * PI / 180, FLASH_T = 1.7, HOLD_T = 1.5, CHARGES = 2;
const xOf = c => (c - (COLS - 1) / 2) * S, zOf = r => -r * S;
const colAt = x => Math.round(x / S + (COLS - 1) / 2), rowAt = z => Math.round(-z / S);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pickOf = a => a[Math.floor(Math.random() * a.length)];

const WORLDS = [
  { name: 'THE BREATHING MOTEL', pat: 'stripes', wall: 0x9a6aa8, floorA: 0x5a2a4a, floorB: 0x7e3e62, ceil: 0x3a2034, fog: 0x2a1030, pit: 0x12040f, glow: 0xffd27a, dots: 0xff9adf, amp: 0.13 },
  { name: 'CANDY LAND', pat: 'dots', wall: 0xff8fc8, floorA: 0x8fe8c8, floorB: 0xfff0a8, ceil: 0xffc4e4, fog: 0xe88ac0, pit: 0x5a1040, glow: 0x7affea, dots: 0xffffff, amp: 0.09 },
  { name: 'THE DEEP END', pat: 'waves', wall: 0x2f74a6, floorA: 0x1d4f6e, floorB: 0x2a6a88, ceil: 0x0d2a40, fog: 0x0a3050, pit: 0x020a14, glow: 0x8affff, dots: 0xbfefff, amp: 0.11 },
  { name: "HELL'S KITCHEN", pat: 'tiles', wall: 0x9a2e1a, floorA: 0xe8e0d0, floorB: 0x2a2a2a, ceil: 0x3a0a06, fog: 0x4a0a04, pit: 0xff5a14, glow: 0xffb04a, dots: 0xffb04a, amp: 0.07 },
  { name: 'LOST IN SPACE', pat: 'stars', wall: 0x4a4a72, floorA: 0x5a5a7a, floorB: 0x8a8aa8, ceil: 0x0a0a1a, fog: 0x05051a, pit: 0x000005, glow: 0xb09aff, dots: 0xffffff, amp: 0.06 },
  { name: "GRANDMA'S HOUSE", pat: 'flowers', wall: 0xc9b48a, floorA: 0x5a7a3a, floorB: 0x6a8a4a, ceil: 0xe8dcc0, fog: 0x6a5a40, pit: 0x1a1208, glow: 0xfff0b0, dots: 0xffe0f0, amp: 0.11 },
];
const SAY = {
  fall: n => [`${n} FELL THROUGH THE FLOOR`, `${n} TRUSTED THE CARPET`, `THE FLOOR ATE ${n}`, `${n} IS IN THE BASEMENT NOW`],
  bonk: n => [`${n} WALKED INTO A WALL`, `${n} TRIED THE PAINTED DOOR`, `BONK. ${n}.`, `${n} HIT SOMETHING INVISIBLE`],
  out: n => [`${n} GOT OUT`, `${n} FOUND THE DOOR`, `${n} IS FREE`],
  shift: ['THE WALLS MOVED', 'THE HALLWAY SHIFTED', 'EVERYTHING JUST CHANGED', 'IT IS BREATHING AGAIN'],
};

export default {
  id: 'badtrip', title: 'BAD TRIP', color: '#C77DFF', phoneBg: '#160B22', music: 'surgeon', musicVol: 0.4,
  tagline: 'The TV is lying to you. One friend is sober. Listen to them.',
  tags: ['First person', 'One sober sitter', 'A new universe each trip'],
  story: 'Somebody spiked the punch. Everybody drank it except one friend, who is now the TRIP SITTER. The hallway out of this party breathes, the floor has holes that are not there and floor where there are holes, and all your friends are lizards. The sitter\'s phone shows what is real. Do what the sitter says.',
  how: ['Everyone but the TRIP SITTER walks the hallway in their own first-person view. Find the real door at the end.', 'The TV lies: floor can be a hole, a hole can be floor, a door can be painted on, a wall can be the way through.', 'The sitter\'s phone shows the truth. Sitter: talk them through it. FLASH shows the truth on the TV for a moment, HOLD IT freezes everybody.', 'Hold TIPTOE to walk slowly: you cannot fall, but the clock keeps going. Every trip is a new universe and a new sitter.'],
  phone: 'Tripping: stick walks (up is forward), hold TIPTOE to creep.\nSitter: the real map, FLASH and HOLD IT. Talk!',
  drinks: 'The worst friend of every trip drinks 1, and so does everyone who never got out. A sitter who gets the whole crew out hands out 1; one who gets nobody out drinks 1. Most points hands out 2.',
  wins: 'Most points: out is 3, first out 2 more, second out 1 more. The sitter gets a point for every friend they get out.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const TRIPS = n === 1 ? 2 : clamp(ctx.opt('bttrips', 5), 1, n), LIMIT = Math.max(10, ctx.opt('bttime', 40)), SHIFT = Math.max(4, ctx.opt('btshift', 11)), INTRO = TEST ? 1 : 3.5, AFTER = TEST ? 1.2 : 3.6;
    const own = [], keep = o => { own.push(o); return o; };

    // ===== the world every view looks at =====
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // what the shell draws: nothing
    const world = new THREE.Scene(); world.background = new THREE.Color(0x000000); world.fog = new THREE.Fog(0x000000, 6, 30);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444466, 1.6); world.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(3, 8, 4); world.add(sun);
    const U = { t: { value: 0 }, amp: { value: 0.1 } };
    // the hallway breathes: walls swell along their normals, the floor heaves, in the vertex shader (no extra draws)
    const breathe = (mat, kind) => {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uT = U.t; sh.uniforms.uAmp = U.amp;
        sh.vertexShader = 'uniform float uT;\nuniform float uAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float ph = instanceMatrix[3].z * 0.55 + instanceMatrix[3].x * 0.3;
          #else
            float ph = 0.0;
          #endif
          ${kind === 'floor' ? 'transformed.y += sin(uT * 2.1 + ph) * uAmp * 0.9;' : 'transformed += normal * (0.5 + 0.5 * sin(uT * 1.7 + ph + position.y * 1.3)) * uAmp * 1.2;'}`);
      };
      mat.customProgramCacheKey = () => 'bt-' + kind; return mat;
    };
    // wallpaper: a small pattern drawn once per universe, in greys, so the wall colour tints it
    let wallTex = null;
    function paper(pat) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
      g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#b4b4b4'; g.strokeStyle = '#b4b4b4'; g.lineWidth = 6;
      if (pat === 'stripes') { for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 12, 128); g.fillStyle = '#fff'; for (let x = 16; x < 128; x += 32) g.fillRect(x, 0, 3, 128); }
      else if (pat === 'dots') { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 32 + (y % 2) * 16 + 8, y * 32 + 16, 7, 0, PI * 2); g.fill(); } }
      else if (pat === 'waves') { for (let y = 12; y < 128; y += 26) { g.beginPath(); for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + Math.sin(x / 128 * PI * 4) * 6); g.stroke(); } }
      else if (pat === 'tiles') { g.lineWidth = 4; for (let k = 0; k <= 128; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 128); g.moveTo(0, k); g.lineTo(128, k); g.stroke(); } }
      else if (pat === 'stars') { g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect((i * 53) % 128, (i * 97) % 128, i % 5 ? 2 : 4, i % 5 ? 2 : 4); }
      else { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 32 + (y % 2) * 16 + 8, cy = y * 32 + 16; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(cx + Math.cos(k * 1.256) * 5, cy + Math.sin(k * 1.256) * 5, 4, 0, PI * 2); g.fill(); } } }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); return t;
    }
    const floorMat = keep(breathe(new THREE.MeshLambertMaterial({ color: 0xffffff }), 'floor'));
    const wallMat = keep(breathe(new THREE.MeshLambertMaterial({ color: 0xffffff }), 'wall'));
    const frameMat = keep(breathe(new THREE.MeshLambertMaterial({ color: 0xffffff }), 'wall'));
    const glowMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false }));
    const floorGeo = keep(new THREE.BoxGeometry(S * 0.98, 0.24, S * 0.98).translate(0, -0.12, 0));
    const wallGeo = keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    const frameGeo = keep((() => { const g = [new THREE.BoxGeometry(0.26, 2.4, 0.9).translate(-0.87, 1.2, 0), new THREE.BoxGeometry(0.26, 2.4, 0.9).translate(0.87, 1.2, 0), new THREE.BoxGeometry(S, CEIL - 2.4, 0.9).translate(0, 2.4 + (CEIL - 2.4) / 2, 0)]; const m = mergeGeometries(g, false); g.forEach(x => x.dispose()); return m; })());
    const glowGeo = keep(new THREE.PlaneGeometry(1.48, 2.36).translate(0, 1.18, 0));
    const MAXT = NZ * COLS + 2 * (NZ + 4) + 2 * COLS + 8;
    const mkSet = () => {
      const im = (g, m, k) => { const x = new THREE.InstancedMesh(g, m, k); x.frustumCulled = false; x.count = 0; world.add(x); return x; };
      const s = { floor: im(floorGeo, floorMat, NZ * COLS), wall: im(wallGeo, wallMat, MAXT), frame: im(frameGeo, frameMat, NZ), glow: im(glowGeo, glowMat, NZ) };
      s.floor.setColorAt(0, new THREE.Color()); s.glow.setColorAt(0, new THREE.Color()); s.list = [s.floor, s.wall, s.frame, s.glow]; return s;
    };
    const setL = mkSet(), setT = mkSet();
    const ceil = new THREE.Mesh(keep(new THREE.PlaneGeometry(COLS * S + 4, NZ * S + 12)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })));
    ceil.rotation.x = PI / 2; ceil.position.set(0, CEIL, zOf(NZ / 2)); world.add(ceil);
    const pitMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000 })), pit = new THREE.Mesh(keep(new THREE.PlaneGeometry(COLS * S + 30, NZ * S + 40)), pitMat);
    pit.rotation.x = -PI / 2; pit.position.set(0, -4.5, zOf(NZ / 2)); world.add(pit);
    // floaters: motes, bubbles, embers or stars, by universe
    const NP = 180, ppos = new Float32Array(NP * 3), pseed = new Float32Array(NP);
    for (let i = 0; i < NP; i++) { ppos[i * 3] = (Math.random() - 0.5) * (COLS * S + 2); ppos[i * 3 + 1] = Math.random() * CEIL; ppos[i * 3 + 2] = 4 - Math.random() * (NZ * S + 8); pseed[i] = Math.random() * 9; }
    const pgeo = keep(new THREE.BufferGeometry()); pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
    const pmat = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 0.045, transparent: true, opacity: 0.75, depthWrite: false })); world.add(new THREE.Points(pgeo, pmat));

    // ===== friends are lizards: one baked lizard, one instance each, tinted by the player's colour =====
    const lizGeo = (() => {
      const root = Gp(
        Part(new THREE.CapsuleGeometry(0.27, 0.55, 4, 10), 0xffffff, [0, 0.95, 0]),
        Part(new THREE.SphereGeometry(0.2, 10, 8), 0xf2f2e4, [0, 0.9, -0.12], { s: [1, 1.5, 0.8] }),
        Part(new THREE.SphereGeometry(0.23, 12, 9), 0xffffff, [0, 1.55, -0.05], { s: [1, 0.85, 1.25] }),
        Part(new THREE.BoxGeometry(0.26, 0.13, 0.32), 0xffffff, [0, 1.5, -0.3]),
        Part(new THREE.SphereGeometry(0.075, 8, 6), 0xfff36a, [-0.15, 1.66, -0.16]), Part(new THREE.SphereGeometry(0.075, 8, 6), 0xfff36a, [0.15, 1.66, -0.16]),
        Part(new THREE.SphereGeometry(0.035, 6, 5), 0x111111, [-0.17, 1.67, -0.22]), Part(new THREE.SphereGeometry(0.035, 6, 5), 0x111111, [0.17, 1.67, -0.22]),
        Part(new THREE.ConeGeometry(0.17, 0.95, 8), 0xffffff, [0, 0.5, 0.42], { r: [PI / 2 + 0.6, 0, 0] }),
        Part(new THREE.CylinderGeometry(0.07, 0.06, 0.62, 6), 0xffffff, [-0.13, 0.31, 0]), Part(new THREE.CylinderGeometry(0.07, 0.06, 0.62, 6), 0xffffff, [0.13, 0.31, 0]),
        Part(new THREE.CylinderGeometry(0.05, 0.045, 0.5, 6), 0xffffff, [-0.33, 1.1, -0.1], { r: [0.6, 0, 0.5] }), Part(new THREE.CylinderGeometry(0.05, 0.045, 0.5, 6), 0xffffff, [0.33, 1.1, -0.1], { r: [0.6, 0, -0.5] }),
        Part(new THREE.ConeGeometry(0.05, 0.16, 5), 0xff5a7a, [0, 1.45, -0.5], { r: [-PI / 2, 0, 0] }), // the tongue
      );
      bake(root, [], { shadows: false }); const m = root.children.find(o => o.userData.baked); return m.geometry;
    })();
    keep(lizGeo);
    const lizI = new THREE.InstancedMesh(lizGeo, keep(new THREE.MeshLambertMaterial({ vertexColors: true })), Math.max(1, n)); lizI.frustumCulled = false; world.add(lizI);
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

    // ===== the friends =====
    const Fs = players.map((seat, i) => ({ seat, i, x: 0, z: 0, face: 0, out: false, outT: 0, best: 0, falls: 0, bonks: 0, fall: 0, bonkCd: 0, shake: 0, tip: false, cp: { x: 0, z: 0 }, msg: '', msgT: 0, bob: 0, spd: 0,
      pts: 0, take: 0, give: 0, outs: 0, worsts: 0, sat: 0, totalFalls: 0, know: new Set(), path: null, pathT: 0, think: 0, lazy: 0.85 + rnd() * 0.2 }));
    Fs.forEach(f => lizI.setColorAt(f.i, _c.set(ctx.color(f.seat))));
    if (lizI.instanceColor) lizI.instanceColor.needsUpdate = true;
    const order = shuffle(Fs.map(f => f.i), rnd), worlds = shuffle(WORLDS.map((_, i) => i), rnd);
    let trip = -1, sitter = null, crew = [], Wd = WORLDS[0], T = null, Lv = null, Tv = null, phase = 'intro', pt = 0, tT = 0, shiftT = 0, flashT = 0, holdT = 0;
    let flashes = 0, holds = 0, sitOn = 0, voiceT = 0, outCount = 0, lastSec = -1, tripRows = [];

    // ===== the TV =====
    hud.innerHTML = `<div class="bt-views"></div><div class="bt-spare"></div><div class="bt-side"><div class="bt-trip"></div><div class="bt-uni"></div><div class="bt-clock">0:40</div>
      <div class="bt-sit"></div><div class="bt-mapbox"><canvas class="bt-map"></canvas></div><div class="bt-board"></div></div><div class="bt-say"></div><div class="bt-flash"></div><div class="bt-stop">HOLD IT!</div>`;
    const $ = s => hud.querySelector(s), el = { spare: $('.bt-spare'), views: $('.bt-views'), side: $('.bt-side'), trip: $('.bt-trip'), uni: $('.bt-uni'), clock: $('.bt-clock'), sit: $('.bt-sit'), map: $('.bt-map'), box: $('.bt-mapbox'), board: $('.bt-board'), say: $('.bt-say'), flash: $('.bt-flash'), stop: $('.bt-stop') };
    const g2 = el.map.getContext('2d');
    let views = [], Wpx = innerWidth, Hpx = innerHeight, sideW = 0, sayT = 0, uiT = 0;
    const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.4; };
    const note = (f, t, s = 1.2) => { f.msg = t; f.msgT = s; };

    function gridFor(k, w, h) { let best = [1, 1], bs = 0; for (let c = 1; c <= k; c++) { const r = Math.ceil(k / c), cw = w / c, ch = h / r, s = Math.min(cw, ch * 1.25); if (s > bs) { bs = s; best = [c, r]; } } return best; }
    function buildViews() {
      el.views.innerHTML = ''; el.views.appendChild(el.spare); views = crew.map(f => {
        const cam = new THREE.PerspectiveCamera(74, 1, 0.05, 40); cam.rotation.order = 'YXZ';
        const d = document.createElement('div'); d.className = 'bt-v'; d.style.setProperty('--pc', ctx.color(f.seat));
        d.innerHTML = `<div class="nm"><b>${esc(f.seat.name)}</b><span class="fl"></span></div><div class="ms"></div><div class="ok">OUT<small>you see what is real now: help them</small></div>`;
        el.views.appendChild(d); return { f, cam, d, nm: d.querySelector('.fl'), ms: d.querySelector('.ms'), rect: [0, 0, 1, 1], txt: {} };
      });
      place();
    }
    function place() {
      sideW = Math.round(clamp(Wpx * 0.2, 180, 420)); el.side.style.width = sideW + 'px'; el.views.style.right = sideW + 'px';
      const vw = Wpx - sideW, vh = Hpx, [cols, rows] = gridFor(Math.max(1, views.length), vw, vh);
      views.forEach((v, k) => { const c = k % cols, r = Math.floor(k / cols), w = vw / cols, h = vh / rows; v.rect = [c * w, r * h, w, h]; v.cam.aspect = w / h; v.cam.updateProjectionMatrix();
        Object.assign(v.d.style, { left: (c * w / vw * 100) + '%', top: (r * h / vh * 100) + '%', width: (100 / cols) + '%', height: (100 / rows) + '%' }); v.d.classList.toggle('small', w * h < vw * vh * 0.2); });
      // an empty cell in the grid: the sitter's face, so nobody forgets who to listen to
      const k = views.length; el.spare.style.display = k < cols * rows && sitter ? '' : 'none';
      if (k < cols * rows) Object.assign(el.spare.style, { left: ((k % cols) / cols * 100) + '%', top: (Math.floor(k / cols) / rows * 100) + '%', width: (100 / cols) + '%', height: (100 / rows) + '%' });
      const bw = el.box.clientWidth || sideW - 24, bh = el.box.clientHeight || Hpx * 0.5, cell = Math.max(4, Math.floor(Math.min(bw / COLS, bh / (NZ - START + 1))));
      el.map.width = cell * COLS; el.map.height = cell * (NZ - START + 1); el.map.style.width = el.map.width + 'px'; el.map.style.height = el.map.height + 'px';
    }

    // ===== a trip =====
    function fillSet(s, G) {
      let nf = 0, nw = 0, nd = 0;
      const wall = (x, z, sx, sz) => { s.wall.setMatrixAt(nw++, _m.compose(_p.set(x, 0, z), _q.identity(), _s.set(sx, CEIL, sz))); };
      for (let r = -1; r <= NZ; r++) { wall(xOf(-1), zOf(r), S, S); wall(xOf(COLS), zOf(r), S, S); }
      for (let c = 0; c < COLS; c++) { wall(xOf(c), zOf(-1), S, S); wall(xOf(c), zOf(NZ), S, S); }
      for (let r = 0; r < NZ; r++) for (let c = 0; c < COLS; c++) {
        const t = G[r][c], x = xOf(c), z = zOf(r);
        if (t === W) { if (doorRow(r)) wall(x, z, S, 0.9); else wall(x, z, 1.3, 1.3); if (!doorRow(r)) { s.floor.setMatrixAt(nf, _m.makeTranslation(x, 0, z)); s.floor.setColorAt(nf++, _c.setHex((r + c) % 2 ? Wd.floorA : Wd.floorB)); } else { s.floor.setMatrixAt(nf, _m.makeTranslation(x, 0, z)); s.floor.setColorAt(nf++, _c.setHex(Wd.floorA)); } continue; }
        if (t !== H) { s.floor.setMatrixAt(nf, _m.makeTranslation(x, 0, z)); s.floor.setColorAt(nf++, _c.setHex((r + c) % 2 ? Wd.floorA : Wd.floorB)); }
        if (t === D || t === X) { _m.makeTranslation(x, 0, z); s.frame.setMatrixAt(nd, _m); s.glow.setMatrixAt(nd, _m); s.glow.setColorAt(nd++, _c.setHex(t === X ? 0x7dff9a : Wd.glow)); }
      }
      s.floor.count = nf; s.wall.count = nw; s.frame.count = nd; s.glow.count = nd;
      for (const m of s.list) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    function newLie(first) { Lv = makeLie(T, rnd, trip); fillSet(setL, Lv); for (const f of crew) if (f.seat.bot && !first) f.path = null; if (!first) { say(pickOf(SAY.shift)); ctx.tone({ type: 'sawtooth', f0: 70, f1: 220, dur: 0.9, vol: 0.09 }); } }
    function paintWorld() {
      if (wallTex) wallTex.dispose(); wallTex = paper(Wd.pat); wallMat.map = wallTex; wallMat.needsUpdate = true; world.background.setHex(Wd.fog); world.fog.color.setHex(Wd.fog); wallMat.color.setHex(Wd.wall); frameMat.color.setHex(Wd.wall).multiplyScalar(0.8); ceil.material.color.setHex(Wd.ceil); pitMat.color.setHex(Wd.pit); pmat.color.setHex(Wd.dots); U.amp.value = Wd.amp;
      hemi.color.setHex(0xffffff); hemi.groundColor.setHex(Wd.fog);
      hud.style.setProperty('--bt', '#' + Wd.glow.toString(16).padStart(6, '0'));
    }
    function startTrip() {
      trip++; phase = 'intro'; pt = INTRO; tT = 0; shiftT = SHIFT; flashT = holdT = 0; flashes = holds = CHARGES; sitOn = 0; voiceT = 7; outCount = 0; lastSec = -1;
      sitter = n === 1 ? null : Fs[order[trip % n]]; crew = Fs.filter(f => f !== sitter); sitter && sitter.sat++;
      Wd = WORLDS[worlds[trip % WORLDS.length]]; T = makeHall(rnd, trip); Tv = truthView(T); paintWorld(); fillSet(setT, Tv); newLie(true);
      crew.forEach((f, k) => { const c = clamp(Math.round((k + 0.5) / crew.length * COLS - 0.5), 0, COLS - 1), r = k % 2; f.x = xOf(c) + (k % 3 - 1) * 0.3; f.z = zOf(r) + 0.3; f.cp = { x: f.x, z: f.z };
        Object.assign(f, { out: false, outT: 0, best: 0, falls: 0, bonks: 0, fall: 0, bonkCd: 0, shake: 0, face: 0, msg: '', msgT: 0, spd: 0, know: new Set(), path: null, pathT: 0 }); });
      el.spare.innerHTML = sitter ? `<small>the only sober one</small><b style="color:${ctx.color(sitter.seat)}">${esc(sitter.seat.name)}</b><small>listen to them</small>` : '';
      buildViews(); screens();
      el.trip.textContent = `TRIP ${trip + 1} / ${TRIPS}`; el.uni.textContent = Wd.name;
      el.sit.innerHTML = sitter ? `<small>TRIP SITTER</small><b style="color:${ctx.color(sitter.seat)}">${esc(sitter.seat.name)}</b><span class="ch">FLASH <i>${flashes}</i> · HOLD IT <i>${holds}</i></span>` : `<small>TRIP SITTER</small><b>THE VOICE IN YOUR HEAD</b><span class="ch">flashes the truth now and then</span>`;
      ctx.banner(`TRIP ${trip + 1}: ${Wd.name}`, sitter ? `${sitter.seat.name} is sober · listen to them` : 'nobody is sober · good luck', INTRO);
      ctx.tone({ type: 'sine', f0: 220, f1: 660, dur: 1.2, vol: 0.08 }); ctx.tone({ type: 'sine', f0: 330, f1: 990, dur: 1.2, vol: 0.05 });
      board();
    }
    // ----- phones -----
    function sitterScreen() {
      if (!sitter) return;
      ctx.screen(sitter.seat, { kind: 'pick', title: 'YOU ARE SOBER', body: phoneMap(T), keep: true, stay: true, cols: 2,
        options: [{ id: 'flash', label: `FLASH (${flashes})`, sub: 'the truth on the TV', off: flashes <= 0 || phase !== 'play' }, { id: 'hold', label: `HOLD IT (${holds})`, sub: 'everybody freezes', off: holds <= 0 || phase !== 'play' }],
        sub: '⬛ hole · 🧱 wall · 🚪 the real door · 🏁 the way out. The exit is at the top. Tell them!' });
      ctx.status(sitter.seat, { msg: 'TRIP SITTER: TALK THEM OUT' });
    }
    function crewScreen(f) {
      if (f.out) { ctx.screen(f.seat, { kind: 'text', title: 'YOU GOT OUT', body: 'Your view on the TV shows what is real now.\nShout. Help the others.' }); ctx.status(f.seat, { msg: 'OUT' }); return; }
      ctx.screen(f.seat, { kind: 'stick', hint: 'Walk · up is forward', buttons: [{ label: 'TIPTOE', sub: 'hold: slow, no falling' }] });
      ctx.status(f.seat, { msg: sitter ? `${sitter.seat.name} IS SOBER` : 'NOBODY IS SOBER' });
    }
    function screens() { sitterScreen(); for (const f of crew) crewScreen(f); }
    function doFlash(by) { if (phase !== 'play') return false; flashT = FLASH_T; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); ctx.tone({ type: 'sine', f0: 1600, f1: 400, dur: 0.5, vol: 0.09 });
      for (const f of crew) if (f.seat.bot) { for (let r = rowAt(f.z); r < Math.min(NZ, rowAt(f.z) + 6); r++) for (let c = 0; c < COLS; c++) f.know.add(r * 9 + c); f.path = null; }
      say(by ? `${by} FLASHED THE TRUTH` : 'A MOMENT OF CLARITY'); return true; }
    function doHold(by) { if (phase !== 'play') return false; holdT = HOLD_T; el.stop.classList.add('on'); ctx.tone({ type: 'square', f0: 300, f1: 300, dur: 0.3, vol: 0.1 }); say(`${by} SAID HOLD IT`); for (const f of crew) f.seat.bot || ctx.vibrate(f.seat, 200); return true; }
    function sitterPick(id) {
      if (!sitter || phase !== 'play') return;
      if (id === 'flash' && flashes > 0 && doFlash(sitter.seat.name)) { flashes--; sitterScreen(); }
      else if (id === 'hold' && holds > 0 && doHold(sitter.seat.name)) { holds--; sitterScreen(); }
      el.sit.querySelector('.ch').innerHTML = `FLASH <i>${flashes}</i> · HOLD IT <i>${holds}</i>`;
    }

    // ----- moving through the hallway -----
    const solidAt = (r, c) => r < 0 || r >= NZ || c < 0 || c >= COLS || T[r][c] === W || T[r][c] === P;
    // the solid boxes near a point: tiles, and the thinner walls of a door row
    function boxAt(r, c) {
      if (!solidAt(r, c)) return null; const x = xOf(c), z = zOf(r);
      if (r >= 0 && r < NZ && c >= 0 && c < COLS && doorRow(r)) return [x - 1, x + 1, z - 0.45, z + 0.45];
      if (r >= 0 && r < NZ && c >= 0 && c < COLS) return [x - 0.65, x + 0.65, z - 0.65, z + 0.65]; // a pillar
      return [x - 1, x + 1, z - 1, z + 1];
    }
    const looksOpen = (f, r, c) => { const g = (f.out || flashT > 0) ? Tv : Lv; if (r < 0 || r >= NZ || c < 0 || c >= COLS) return false; const t = g[r][c]; return t === F || t === H || t === D || t === X; };
    function collide(f) {
      let hit = null; const r0 = rowAt(f.z), c0 = colAt(f.x);
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
        const b = boxAt(r, c); if (!b) continue;
        const qx = clamp(f.x, b[0], b[1]), qz = clamp(f.z, b[2], b[3]), dx = f.x - qx, dz = f.z - qz, d = Math.hypot(dx, dz);
        if (d < RAD) { if (d > 1e-5) { f.x = qx + dx / d * RAD; f.z = qz + dz / d * RAD; } else { f.z = b[3] + RAD; } hit = [r, c]; }
      }
      return hit;
    }
    const overHole = (x, z) => { const r = rowAt(z), c = colAt(x); return r >= 0 && r < NZ && c >= 0 && c < COLS && T[r][c] === H && Math.abs(x - xOf(c)) < 0.72 && Math.abs(z - zOf(r)) < 0.72; };
    function step(f, ix, iy, tip, dt) {
      const sp = WALK * (tip ? TIP : 1), want = Math.min(1, Math.hypot(ix, iy)); f.spd += (want * sp - f.spd) * Math.min(1, dt * 10);
      if (want < 0.1) return;
      const l = Math.hypot(ix, iy) || 1, vx = ix / l * f.spd, vz = -iy / l * f.spd; f.face = Math.atan2(-vx, -vz); f.bob += f.spd * dt * 2.2;
      const ox = f.x, oz = f.z; f.x += vx * dt; if (tip && overHole(f.x, f.z)) { f.x = ox; note(f, 'NO FLOOR!', 0.8); }
      f.z += vz * dt; if (tip && overHole(f.x, f.z)) { f.z = oz; note(f, 'NO FLOOR!', 0.8); }
      const hit = collide(f);
      if (hit && f.bonkCd <= 0 && f.spd > 1.2 && looksOpen(f, hit[0], hit[1])) { f.bonks++; f.bonkCd = BONK_CD; f.shake = 0.35; note(f, 'BONK'); ctx.sfx('thud', 0.5, 0.8); ctx.vibrate(f.seat, 120); if (f.seat.bot) { f.know.add(hit[0] * 9 + hit[1]); f.path = null; } if (Math.random() < 0.5) say(pickOf(SAY.bonk(f.seat.name))); }
    }
    function fallIn(f) { f.fall = FALL_T; f.falls++; f.totalFalls++; note(f, 'YOU FELL', FALL_T); ctx.tone({ type: 'sine', f0: 700, f1: 90, dur: 0.9, vol: 0.09 }); ctx.vibrate(f.seat, 400); say(pickOf(SAY.fall(f.seat.name))); if (f.seat.bot) { f.know.add(rowAt(f.z) * 9 + colAt(f.x)); f.path = null; } }
    function escape(f) { f.out = true; f.outT = tT; outCount++; note(f, '', 0); ctx.sfx('ding', 0.7); say(pickOf(SAY.out(f.seat.name))); crewScreen(f); board(); }

    // ----- bots: they walk what they believe, learn from falls and bumps, and the sitter (or a flash) tells them more -----
    function believe(f, r, c) { if (r < 0 || r >= NZ || c < 0 || c >= COLS) return W; return (f.know.has(r * 9 + c) || f.out) ? Tv[r][c] : Lv[r][c]; }
    function plan(f) {
      const r0 = clamp(rowAt(f.z), 0, NZ - 1), c0 = clamp(colAt(f.x), 0, COLS - 1), prev = new Map(), q = [[r0, c0]]; prev.set(r0 * 9 + c0, -1);
      while (q.length) { const [r, c] = q.shift(); if (r === NZ - 1 && believe(f, r, c) === X) { const p = []; let k = r * 9 + c; while (k !== -1) { p.push([Math.floor(k / 9), k % 9]); k = prev.get(k); } return p.reverse(); }
        for (const [dr, dc] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { const rr = r + dr, cc = c + dc, t = believe(f, rr, cc); if (prev.has(rr * 9 + cc) || t === W || t === H) continue; prev.set(rr * 9 + cc, r * 9 + c); q.push([rr, cc]); } }
      return null;
    }
    function bot(f, dt) {
      f.think -= dt;
      if (f.think <= 0) { f.think = 1; // the sitter is talking: now and then they learn what is really around them
        if (sitter || voiceT < 2) { const r0 = rowAt(f.z), c0 = colAt(f.x); for (let r = r0 - 1; r <= r0 + 2; r++) for (let c = c0 - 1; c <= c0 + 1; c++) if (rnd() < 0.45) f.know.add(r * 9 + c); f.path = null; } }
      if (!f.path || (f.pathT -= dt) <= 0) { f.path = plan(f); f.pathT = 0.6;
        if (!f.path) { const r0 = rowAt(f.z); for (let r = r0 - 1; r < Math.min(NZ, r0 + 8); r++) for (let c = 0; c < COLS; c++) f.know.add(r * 9 + c); f.path = plan(f); } } // stuck: the sitter talks them through the next stretch
      if (!f.path) return { x: 0, y: 0 };
      if (f.path.length < 2) return { x: (xOf(f.path[0][1]) - f.x) * 2, y: 1 }; // in the exit's doorway: on through it
      let k = 1; while (k < f.path.length - 1 && Math.hypot(xOf(f.path[k][1]) - f.x, zOf(f.path[k][0]) - f.z) < 0.35) k++;
      const tx = xOf(f.path[k][1]), tz = zOf(f.path[k][0]) - (f.path[k][0] === NZ - 1 ? 0.9 : 0), dx = tx - f.x, dz = tz - f.z, l = Math.hypot(dx, dz) || 1; // the exit: walk on through it
      return { x: dx / l * f.lazy, y: -dz / l * f.lazy };
    }
    function botSitter(dt) {
      if (!sitter || !sitter.seat.bot || phase !== 'play') return;
      if (flashes > 0 && tT > 9 + (CHARGES - flashes) * 12 && rnd() < dt * 0.4) sitterPick('flash');
      if (holds > 0 && rnd() < dt * 0.6) for (const f of crew) if (!f.out && f.fall <= 0 && f.spd > 1.5) { const ax = f.x - Math.sin(f.face) * 0.9, az = f.z - Math.cos(f.face) * 0.9; if (overHole(ax, az) && Lv[rowAt(az)][colAt(ax)] === F) { sitterPick('hold'); break; } }
    }

    // ===== drawing: every friend gets their own view =====
    function drawViews(rr) {
      if (!views.length) return;
      const ac = rr.autoClear, ar = rr.info.autoReset, cc = rr.getClearColor(new THREE.Color()), ca = rr.getClearAlpha();
      rr.autoClear = false; rr.info.autoReset = false; rr.setScissorTest(true); rr.setClearColor(world.background, 1);
      world.updateMatrixWorld(); world.matrixWorldAutoUpdate = false; // once for all the views
      for (const v of views) {
        const [x, y, w, h] = v.rect, gap = 2, truth = v.f.out || flashT > 0 || phase === 'after';
        rr.setViewport(x + gap, Hpx - y - h + gap, w - gap * 2, h - gap * 2); rr.setScissor(x + gap, Hpx - y - h + gap, w - gap * 2, h - gap * 2);
        for (const m of setL.list) m.visible = !truth; for (const m of setT.list) m.visible = truth;
        lizI.setMatrixAt(v.f.i, ZERO); lizI.instanceMatrix.needsUpdate = true;
        rr.clear(); rr.render(world, v.cam);
        lizI.setMatrixAt(v.f.i, v.f.lm || ZERO);
      }
      world.matrixWorldAutoUpdate = true;
      lizI.instanceMatrix.needsUpdate = true;
      rr.setScissorTest(false); rr.setViewport(0, 0, Wpx, Hpx); rr.autoClear = ac; rr.info.autoReset = ar; rr.setClearColor(cc, ca);
    }
    scene.onAfterRender = rr => { try { drawViews(rr); } catch (e) { console.warn('[badtrip] draw', e); } };

    // the map on the side of the TV: what the crew sees (the lie, or the truth in a flash), and where everyone is
    const hex = v => '#' + v.toString(16).padStart(6, '0');
    function drawMap() {
      const cw = el.map.width / COLS, rows = NZ - START + 1, g = (flashT > 0 || phase === 'after') ? Tv : Lv; if (!g) return;
      g2.fillStyle = '#05030a'; g2.fillRect(0, 0, el.map.width, el.map.height);
      const yOf = r => (NZ - 1 - Math.max(r, START - 1)) * cw; // the start rows fold into one strip at the bottom
      for (let r = START - 1; r < NZ; r++) for (let c = 0; c < COLS; c++) {
        const t = r < START ? F : g[r][c], x = c * cw, y = yOf(r);
        g2.fillStyle = t === H ? '#000' : t === W ? '#3a3046' : t === X ? '#7dff9a' : t === D ? hex(Wd.glow) : (r + c) % 2 ? hex(Wd.floorA) : hex(Wd.floorB);
        g2.fillRect(x + 1, y + 1, cw - 2, cw - 2);
        if (t === H) { g2.strokeStyle = '#ffffff22'; g2.strokeRect(x + 3, y + 3, cw - 6, cw - 6); }
      }
      for (const f of crew) { if (f.out) continue; const c = (f.x / S + (COLS - 1) / 2) * cw + cw / 2, r = clamp(-f.z / S, START - 1.4, NZ - 1), y = (NZ - 1 - r) * cw + cw / 2;
        g2.beginPath(); g2.arc(c, y, cw * (f.fall > 0 ? 0.18 : 0.3), 0, PI * 2); g2.fillStyle = ctx.color(f.seat); g2.fill(); g2.lineWidth = 2; g2.strokeStyle = '#000'; g2.stroke(); }
    }
    function board() {
      const rows = [...Fs].sort((a, b) => b.pts - a.pts);
      el.board.innerHTML = rows.map(f => `<div style="--pc:${ctx.color(f.seat)}" class="${f === sitter ? 'sit' : f.out ? 'out' : ''}"><span>${esc(f.seat.name)}</span><em>${f.pts}</em></div>`).join('');
    }
    function stepViews(dt) {
      for (const v of views) {
        const f = v.f, cam = v.cam, k = Math.min(1, f.spd / WALK), bob = Math.sin(f.bob * PI) * 0.05 * k, sh = f.shake * 0.25;
        let y = EYE + bob, pitch = -0.2;
        if (f.fall > 0) { const t = FALL_T - f.fall; y -= 5 * t * t; pitch = -0.2 - t * 1.4; }
        cam.position.set(f.x + (Math.random() - 0.5) * sh, y, f.z + 0.15);
        cam.rotation.set(pitch + Math.sin(tT * 0.9 + f.i) * 0.02, Math.sin(tT * 0.6 + f.i) * 0.05 + (f.out ? 0 : 0), Math.sin(tT * 0.7 + f.i * 2) * Wd.amp * 0.35);
        cam.fov = clamp(2 * Math.atan(Math.tan(HFOV / 2) / cam.aspect) * 180 / PI, 52, 96) + Math.sin(tT * 1.3 + f.i) * 5 * (Wd.amp / 0.1); cam.updateProjectionMatrix(); // the same width of hallway in a tall view as in a wide one
      }
      if ((uiT -= dt) > 0) return; uiT = 0.1;
      for (const v of views) { const f = v.f, set = (k, val) => { if (v.txt[k] !== val) { v.txt[k] = val; v[k].textContent = val; } };
        set('nm', f.falls ? `fell ${f.falls}×` : ''); set('ms', f.msgT > 0 ? f.msg : (phase === 'intro' ? 'GET READY' : ''));
        v.d.classList.toggle('out', f.out); v.d.classList.toggle('fell', f.fall > 0); v.d.classList.toggle('truth', flashT > 0 && !f.out); }
      const left = Math.max(0, LIMIT - tT), s = Math.ceil(left); if (s !== lastSec) { lastSec = s; el.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.clock.classList.toggle('low', s <= 10 && phase === 'play'); }
      drawMap();
    }

    // ===== end of a trip, end of the night =====
    function endTrip() {
      phase = 'after'; pt = AFTER;
      const sc = scoreTrip(crew.map(f => ({ id: f.i, out: f.out, outT: f.outT, best: f.best, falls: f.falls })), sitter ? { id: sitter.i, onFrac: tT > 0 ? sitOn / tT : 1 } : null);
      for (const [i, r] of sc.res) { const f = Fs[i]; f.pts += r.pts; f.take += r.take; f.give += r.give; if (r.worst) f.worsts++; }
      for (const f of crew) if (f.out) f.outs++;
      const worst = crew.length ? Fs[sc.rank[sc.rank.length - 1]] : null;
      tripRows.push({ trip, world: Wd.name, sitter: sitter ? sitter.i : -1, out: crew.filter(f => f.out).map(f => f.i), worst: worst ? worst.i : -1 });
      const nOut = crew.filter(f => f.out).length;
      ctx.banner(`${nOut} OF ${crew.length} GOT OUT`, worst ? `worst trip: ${worst.seat.name} · drink 1` : '', AFTER);
      for (const f of Fs) ctx.screen(f.seat, { kind: 'wait', title: f === sitter ? (nOut === crew.length ? 'Everybody got out' : nOut ? `${nOut} got out` : 'Nobody got out') : f.out ? 'You got out' : 'You did not get out', body: f === worst ? 'Worst trip. Drink 1.' : trip + 1 < TRIPS ? 'Next trip in a moment…' : 'That was the last trip.' });
      el.stop.classList.remove('on'); board();
    }
    function finish() {
      const best = Math.max(...Fs.map(f => f.pts)), top = Fs.filter(f => f.pts === best && best > 0);
      G.results = Fs.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: f.give + (top.includes(f) ? 2 : 0), win: top.includes(f),
        note: [f.outs ? `got out ${f.outs}×` : 'never got out', f.totalFalls ? `fell ${f.totalFalls}×` : '', f.worsts ? `worst trip ${f.worsts}×` : '', f.sat ? `sat ${f.sat}×` : ''].filter(Boolean).join(' · ') }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} came down first` : 'Nobody came down';
      G.done = true;
    }

    const G = { scene, camera, done: false, results: [], headline: '', declutter: false };
    G.onPick = (s, id) => { if (sitter && s === sitter.seat) sitterPick(id); };
    G.update = dt => {
      U.t.value += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; sitterScreen(); ctx.banner('WALK', 'find the real door', 0.9); } }
      else if (phase === 'after') { if (pt <= 0) { if (trip + 1 >= TRIPS) { if (!G.done) finish(); } else startTrip(); } }
      const play = phase === 'play';
      if (play) {
        tT += dt; if (sitter && sitter.seat.on) sitOn += dt;
        if ((shiftT -= dt) <= 0) { shiftT = SHIFT; newLie(false); }
        if (flashT > 0) flashT -= dt;
        if (holdT > 0 && (holdT -= dt) <= 0) el.stop.classList.remove('on');
        if (!sitter && (voiceT -= dt) <= 0) { voiceT = 9; doFlash(''); }
        botSitter(dt);
      }
      for (const f of crew) {
        f.bonkCd -= dt; f.shake = Math.max(0, f.shake - dt * 1.5); f.msgT -= dt;
        if (f.out) continue;
        if (f.fall > 0) { if ((f.fall -= dt) <= 0) { f.x = f.cp.x; f.z = f.cp.z; f.spd = 0; } continue; }
        let ix = 0, iy = 0, tip = false;
        if (play && holdT <= 0) { if (f.seat.bot) { const b = bot(f, dt); ix = b.x; iy = b.y; } else { const k = ctx.ctl(f.seat); ix = k.x; iy = k.y; tip = k.down(0); } }
        f.tip = tip; step(f, ix, iy, tip, dt);
        if (!play && f.spd > 0) f.spd *= Math.max(0, 1 - dt * 8);
        const r = rowAt(f.z); if (r > f.best) f.best = r;
        if (play && overHole(f.x, f.z)) fallIn(f);
        // through a real door: that is the new place you wake up after a fall
        const c = colAt(f.x); if (r >= START && r < NZ && doorRow(r) && (T[r][c] === D) && f.z < zOf(r) - 0.2) f.cp = { x: xOf(c), z: zOf(r + 1) };
        if (play && r === NZ - 1 && T[r][c] === X && f.z < zOf(r) - 0.1) escape(f);
      }
      // friends nudge each other apart
      for (let a = 0; a < crew.length; a++) for (let b = a + 1; b < crew.length; b++) { const p = crew[a], q = crew[b]; if (p.out || q.out || p.fall > 0 || q.fall > 0) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-4) { const k = (0.6 - d) / 2; p.x -= dx / d * k; p.z -= dz / d * k; q.x += dx / d * k; q.z += dz / d * k; collide(p); collide(q); } }
      if (play && (tT >= LIMIT || crew.every(f => f.out))) endTrip();
      // lizards
      for (const f of Fs) {
        if (!crew.includes(f) || f.out || f.fall > 0) { f.lm = null; lizI.setMatrixAt(f.i, ZERO); continue; }
        const wob = Math.sin(f.bob * PI) * 0.12 * Math.min(1, f.spd / 2);
        _e.set(0, f.face, wob); _q.setFromEuler(_e); _m.compose(_p.set(f.x, Math.abs(wob) * 0.4, f.z), _q, _s.set(1, 1, 1)); f.lm = (f.lm || new THREE.Matrix4()).copy(_m); lizI.setMatrixAt(f.i, _m);
      }
      lizI.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NP; i++) { ppos[i * 3 + 1] = (ppos[i * 3 + 1] + dt * (0.15 + (pseed[i] % 1) * 0.2)) % CEIL; ppos[i * 3] += Math.sin(U.t.value + pseed[i]) * dt * 0.1; }
      pgeo.attributes.position.needsUpdate = true;
      stepViews(dt);
    };
    G.resize = (w, h) => { Wpx = w; Hpx = h; place(); };
    G.onQuality = () => { };
    G.dispose = () => { scene.onAfterRender = () => { }; if (wallTex) wallTex.dispose(); ctx.renderer.setScissorTest(false); for (const o of own) o.dispose && o.dispose(); for (const s of [setL, setT]) for (const m of s.list) m.dispose(); lizI.dispose(); };
    // ----- test hooks -----
    Object.defineProperties(G, Object.getOwnPropertyDescriptors({
      Fs, COLS, NZ, xOf, zOf, rowAt, colAt,
      get phase() { return phase; }, get trip() { return trip; }, get TRIPS() { return TRIPS; }, get sitter() { return sitter ? sitter.i : -1; }, get crew() { return crew.map(f => f.i); }, get views() { return views.length; },
      get T() { return T; }, get L() { return Lv; }, get flashT() { return flashT; }, get holdT() { return holdT; }, get flashes() { return flashes; }, get holds() { return holds; }, get trips() { return tripRows; }, get world() { return Wd.name; },
      place(i, r, c, dz = 0) { const f = Fs[i]; f.x = xOf(c); f.z = zOf(r) + dz; f.spd = 0; f.fall = 0; },
      holes() { const o = []; for (let r = 0; r < NZ; r++) for (let c = 0; c < COLS; c++) if (T[r][c] === H) o.push([r, c]); return o; },
      exitCol() { return realDoor(T, NZ - 1); }, plan: i => plan(Fs[i]), believe: (i, r, c) => believe(Fs[i], r, c), door(r) { return realDoor(T, r); }, roomOf,
      flash() { return doFlash('TEST'); }, shift() { newLie(false); }, skip() { if (phase === 'play' || phase === 'intro') { phase = 'play'; tT = LIMIT; } }, escape(i) { const f = Fs[i]; if (!f.out && crew.includes(f)) escape(f); },
    }));
    startTrip();
    return G;
  },
};
