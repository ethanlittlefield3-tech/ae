// ---------- BUZZKILL: one runner on foot, everyone else flies a firework drone. All first person, split screen ----------
// One player is THE RUNNER: first person on foot, trying to get across town to the last bus. Everyone else is a
// first-person drone with a fistful of fireworks taped under it. A drone flies itself: it follows the street a dozen
// metres behind the runner, over and round whatever is in the way, and walls only bump it. Its pilot slides it left,
// right, up and down to line up, then DIVES. Touch the runner and it goes off (a heart); BOOM sets it off early. A dive
// that misses flies over and falls back in behind. The runner has a few hearts, a sprint, a rear-view mirror and a bat
// that swings all the way round (SWAT). The course runs through six places: the block party, a narrow alley, a
// parking garage, the park, under the highway, the night market, and ends at the bus stop. It runs straight down -z.
// Every player gets their own view on the TV (up to 7): the runner's view is the big one. The whole town is a handful
// of merged meshes (one draw each per 60 m), drones are one instanced mesh, so seven views stay near 120 draw calls.
// No physics engine: the town is a list of boxes, the drones are points in the street, the runner a circle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skyDome } from '../dress.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const hyp3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z); // (Math.hypot makes garbage)
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// the course, start (z 0) to the bus (z -398). w is half the street's width
const SECS = [ // top: how high a drone may fly there
  { id: 'block', name: 'THE BLOCK PARTY', z0: 10, z1: -70, w: 9, top: 7.5 },
  { id: 'alley', name: 'THE ALLEY', z0: -70, z1: -130, w: 3.4, top: 8 },
  { id: 'garage', name: 'THE PARKING GARAGE', z0: -130, z1: -190, w: 13, top: 3.25 },
  { id: 'park', name: 'THE PARK', z0: -190, z1: -262, w: 20, top: 7 },
  { id: 'under', name: 'UNDER THE HIGHWAY', z0: -262, z1: -322, w: 10, top: 5.7 },
  { id: 'market', name: 'THE NIGHT MARKET', z0: -322, z1: -384, w: 7, top: 6 },
  { id: 'bus', name: 'THE BUS STOP', z0: -384, z1: -412, w: 10, top: 7 },
];
const FIN = -398, LEN = -FIN, CH = 60;
// runner: jog, sprint, turn. drone: metres behind the runner, sideways, up and down, how fast a dive closes in
const RUN = 6.8, SPRINT = 10.6, BACK = 4, TURN = 2.7, R_RAD = 0.4;
const HANG = 12, SIDE = 9.5, LIFT = 6.5, DIVE = 15, D_RAD = 0.42, HIT = 1.35, BLAST = 3, DOWN = 1.5, Z_MAX = 8.5, HOVER = 3.2;
// what makes a fight fair: seconds a dive takes to charge, sideways speed and pull toward the runner in a dive,
// the seconds a runner is left alone after a hit
const K = { charge: 3.6, steer: 3, pull: 1, grace: 3.5 };
const SWAT_R = 3.3, SWAT_T = 0.32, SWAT_CD = 1, HEAD = 3, MIR = [0.34, 0.115, 0.44, 0.17]; // (the mirror's place in the runner's view: x, y, w, h)

const SAY = {
  start: n => [`${n} IS LATE FOR THE BUS`, `${n} OWES EVERYONE MONEY`, `${n} ATE THE LAST SLICE`, `GET ${n}`],
  hit: (a, b) => [`${a} TAGGED ${b}`, `${a} LIT UP ${b}`, `DIRECT HIT, ${a}`],
  kill: (a, b) => [`${a} FINISHED ${b}`, `${b} IS CONFETTI. THANKS ${a}`, `${a} SENT ${b} TO THE MOON`],
  swat: (a, b) => [`${a} SWATTED ${b}`, `HOME RUN ON ${b}`, `${a} BATTED ${b} INTO A WALL`, `BONK. BYE ${b}`],
  shove: (a, b) => [`${a} BLEW ${b} OFF COURSE`, `THANKS A LOT, ${a}. LOVE, ${b}`],
  esc: n => [`${n} MADE THE BUS`, `${n} IS ON THE BUS. LOSERS`, `${n} GOT AWAY`],
  late: n => [`THE BUS LEFT WITHOUT ${n}`, `${n} MISSED THE BUS`],
};

export default {
  id: 'buzzkill', title: 'BUZZKILL', color: '#B6FF3B', phoneBg: '#0A120C', music: 'buzzkill', musicVol: 0.38,
  tagline: 'One of you is running for the bus. Everyone else is a drone full of fireworks.',
  tags: ['First person', 'One runner vs drones', '3 rounds'],
  story: 'Somebody ate the last slice of birthday cake and is running for the 2 AM bus. Everyone else just got a racing drone with a fistful of fireworks taped under it. Every screen on the TV is somebody\'s eyes. The runner has a bat, legs, and no friends.',
  how: ['One player is THE RUNNER (the big screen). Stick UP runs, left and right turn. HOLD SPRINT. Low things you hop by yourself.', 'Everyone else flies a DRONE. It follows the runner by itself: line up with the stick, then tap DIVE.', 'Touch the runner and you go off. BOOM blows you up early, for a near miss. Walls only bump you.', 'Runner: watch the mirror, dodge, and SWAT as a drone dives in. Reach the bus before your hearts run out. A new runner each round.'],
  phone: 'Runner: stick UP to run, turn left and right. SPRINT (hold), SWAT (tap when a drone dives in).\nDrone: it follows by itself. Stick lines you up, DIVE goes for the runner, BOOM blows you up.',
  drinks: 'Blown up runner drinks 3, missed the bus 2. Every time your drone gets swatted, a sip (2 at most). Runner who makes the bus hands out 3. The drone that finishes the runner hands out 2.',
  wins: 'Most points wins: making the bus 5 (+1 per heart left), 1 per swat; drones 1 per heart taken, 2 for the finish.',

  create(ctx) {
    const { players, hud, renderer } = ctx, n = players.length, L0 = ctx.quality.L();
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), R0 = rng(seed);
    const ROUNDS = clamp(Math.round(ctx.opt('bzr', Math.min(n, 3))), 1, Math.max(1, n)), LIMIT = Math.max(20, ctx.opt('bzt', 75));
    const own = [], keep = o => { own.push(o); return o; };
    const G = { results: [], headline: '', done: false, hold: -1 };
    const scene = keep(new THREE.Scene()), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // what the shell draws: nothing. Our views draw after it
    const world = new THREE.Scene(); const FOG = 0x5e4466; world.fog = new THREE.Fog(FOG, 32, 106);
    world.add(new THREE.HemisphereLight(0xffe0c8, 0x4a4060, 2.3));
    const sun = new THREE.DirectionalLight(0xffb070, 2.2); sun.position.set(-30, 26, -60); world.add(sun, sun.target);
    const flash = new THREE.PointLight(0xffa040, 0, 18, 1.6); world.add(flash);
    if (!ctx.test) for (const [nm, f] of [['bz-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['bz-boom2', 'kenney-scifi/explosionCrunch_002.ogg'], ['bz-big', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['bz-swat', 'kenney-scifi/impactMetal_001.ogg'], ['bz-bus', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (nm, fb, v = 1, rate = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : fb, v, rate);

    // ================= the town: boxes. Each 40 m of course is ONE mesh (walls, windows, props, lamps) =================
    const tex = (() => { // 4 x 4 windows, 3 m each; a plain band (floor slab) over each row. Lit windows have alpha 0.5 (= glow)
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = rng(seed ^ 0x51);
      x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512);
      for (let j = 0; j < 4; j++) { x.fillStyle = '#d9d6dc'; x.fillRect(0, j * 128, 512, 26); for (let i = 0; i < 4; i++) {
        const v = r(), X = i * 128 + 26, Y = j * 128 + 40; x.fillStyle = '#c8c4cc'; x.fillRect(X - 6, Y - 6, 88, 94);
        x.clearRect(X, Y, 76, 82); x.fillStyle = v < 0.34 ? (v < 0.07 ? 'rgba(120,220,255,0.5)' : v < 0.12 ? 'rgba(255,120,190,0.5)' : 'rgba(255,205,120,0.5)') : 'rgba(96,104,158,0.84)'; x.fillRect(X, Y, 76, 82); // (a dark window still has some of the evening sky in it)
       
        x.fillStyle = v < 0.34 ? 'rgba(90,60,40,0.5)' : '#3a3f4e'; x.fillRect(X + 36, Y, 4, 82); } }
      const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const PLAIN = [0.5, 1 - 10 / 512];
    const glowMat = m => { m.onBeforeCompile = s => {
      s.vertexShader = 'attribute float glow;\nvarying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
      s.fragmentShader = 'varying float vGlow;\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 tx = texture2D( map, vMapUv ); float wg = ( 1.0 - tx.a ) * 2.0; diffuseColor.rgb *= tx.rgb;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow + tx.rgb * wg * 1.1;'); }; return m; };
    const townM = keep(glowMat(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true })));
    const boxes = [], BK = new Map(), BS = 8; // collision boxes, bucketed every 8 m of z. kind 1: thin (wires, lamps), a drone slips by; 2: low, a runner hops it
    const bucket = z => Math.floor((20 - z) / BS);
    const chunks = new Map(), col = new THREE.Color();
    function paint(g, color, glow, uvs) {
      const p = g.attributes.position, nv = p.count, c = new Float32Array(nv * 3), gl = new Float32Array(nv); col.set(color);
      for (let i = 0; i < nv; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; gl[i] = glow; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
      const uv = g.attributes.uv; if (!uvs) for (let i = 0; i < nv; i++) uv.setXY(i, PLAIN[0], PLAIN[1]); else uvs(uv);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'glow'].includes(k)) g.deleteAttribute(k);
      if (!g.index) g.setIndex([...Array(nv).keys()]);
      return g;
    }
    const put = (g, z) => { const k = Math.floor((10 - z) / CH); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(g); };
    function solid(x0, x1, y0, y1, z0, z1, kind = 0) {
      const b = { x0, x1, y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), kind }; boxes.push(b);
      for (let k = bucket(b.z1 + 2); k <= bucket(b.z0 - 2); k++) { if (!BK.has(k)) BK.set(k, []); BK.get(k).push(b); }
      return b;
    }
    // a box: o.win = building walls with windows, o.glow = lit, o.solid false = looks only
    function blk(x0, x1, y0, y1, z0, z1, color, o = {}) {
      if (z0 > z1) [z0, z1] = [z1, z0]; const w = x1 - x0, h = y1 - y0, d = z1 - z0;
      const g = new THREE.BoxGeometry(w, h, d);
      paint(g, color, o.glow || 0, o.win ? uv => { for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i, u = uv.getX(k), v = uv.getY(k);
        if (f === 2 || f === 3) uv.setXY(k, PLAIN[0], PLAIN[1]); else uv.setXY(k, u * (f < 2 ? d : w) / 12 + (f < 2 ? z0 : x0) / 12, (y0 + v * h) / 12); } } : null);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); put(g, (z0 + z1) / 2);
      if (o.solid !== false) solid(x0, x1, y0, y1, z0, z1, o.kind || 0);
    }
    function cyl(x, y0, y1, z, r, color, o = {}) { const g = new THREE.CylinderGeometry(o.r2 ?? r, r, y1 - y0, o.seg || 10); paint(g, color, o.glow || 0); g.translate(x, (y0 + y1) / 2, z); put(g, z); if (o.solid) solid(x - r * 0.8, x + r * 0.8, y0, y1, z - r * 0.8, z + r * 0.8); }
    function ball(x, y, z, r, color, o = {}) { const g = new THREE.IcosahedronGeometry(r, o.det ?? 1); g.deleteAttribute('uv'); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); paint(g, color, o.glow || 0); if (o.sy) g.scale(1, o.sy, 1); g.translate(x, y, z); put(g, z); if (o.solid) solid(x - r * 0.75, x + r * 0.75, y - r * 0.75 * (o.sy || 1), y + r * 0.75 * (o.sy || 1), z - r * 0.75, z + r * 0.75); }
    const r = R0;
    const WALLS = { block: ['#d98b6a', '#c76a5a', '#e0b07a', '#9a7fb0', '#7fa0b0'], alley: ['#7a6a72', '#5e6170', '#8a5a4a', '#6a7a6a'], garage: ['#9a8f88', '#7f8a96', '#a89a7a'], park: ['#c79a7a', '#8a9ac0', '#b08ab0', '#d0b080'], under: ['#7a7680', '#8a7a6a', '#6a7480'], market: ['#e0a070', '#c07080', '#80a0a0', '#d0c080'], bus: ['#9a8ab0', '#c09070', '#80908a'] };
    const CARS = ['#e04040', '#3a7ad0', '#e0e0e0', '#2a2a30', '#e0b030', '#40a070', '#8040a0'];
    function car(x, z, along = true, c = pickOf(CARS, r)) {
      const [hw, hl] = along ? [0.95, 2.1] : [2.1, 0.95];
      blk(x - hw, x + hw, 0.25, 1.05, z - hl, z + hl, c); const cx = hw * (along ? 0.85 : 0.55), cz = hl * (along ? 0.5 : 0.85); // (its roof is under a runner's eyes: a dark box at eye height filled the screen as a black slab)
      blk(x - cx, x + cx, 1.05, 1.34, z - cz, z + cz, '#5f7694', { glow: 0.12 }); blk(x - cx, x + cx, 1.34, 1.42, z - cz, z + cz, c, { solid: false });
      blk(x - hw * 0.9, x + hw * 0.9, 0.55, 0.75, z - hl - 0.02, z - hl + 0.04, '#ffe8b0', { glow: 1.4, solid: false });
    }
    function side(s, w, hMin, hMax, pal) { // a row of buildings along one section, both sides
      for (const sd of [-1, 1]) { let z = s.z0;
        while (z > s.z1 + 0.01) {
          let ze = Math.max(s.z1, z - (9 + r() * 13)); if (ze - s.z1 < 5) ze = s.z1;
          const h = hMin + r() * (hMax - hMin), x0 = sd > 0 ? w : -w - 24, c = pickOf(pal, r);
          blk(x0, x0 + 24, 0, h, ze, z, c, { win: true });
          const fx = sd > 0 ? w : -w; // the face toward the street
          if (r() < 0.5) { const y = 3 + r() * Math.min(6, h - 4), zz = ze + 2 + r() * Math.max(0.5, z - ze - 5); blk(Math.min(fx, fx - sd * 0.3), Math.max(fx, fx - sd * 0.3), y, y + 0.9, zz - 1.6, zz + 1.6, pickOf(['#ff3d7f', '#3dd8ff', '#b6ff3b', '#ffb13d'], r), { glow: 1.6, solid: false }); }
          if (r() < 0.4 && h > 6) blk(x0 + 6, x0 + 9, h, h + 2.2 + r() * 2, (z + ze) / 2 - 1.5, (z + ze) / 2 + 1.5, '#5a5560'); // a box on the roof
          z = ze;
        } }
      blk(-w, w, -0.3, 0, s.z1, s.z0, s.id === 'park' ? '#4a8a46' : s.id === 'garage' ? '#8a8894' : '#686476', { solid: false, glow: s.id === 'garage' ? 0.16 : 0 });
      blk(-70, 70, -0.6, -0.3, s.z1, s.z0, '#2a2632', { solid: false });
    }
    function lamp(x, z, sd) { blk(x - 0.1, x + 0.1, 0, 6.2, z - 0.1, z + 0.1, '#30303a', { kind: 1 }); blk(Math.min(x, x - sd * 1.6), Math.max(x, x - sd * 1.6), 6.1, 6.25, z - 0.08, z + 0.08, '#30303a'); blk(x - sd * 1.6 - 0.3, x - sd * 1.6 + 0.3, 5.9, 6.1, z - 0.2, z + 0.2, '#fff0c0', { glow: 2 }); }
    function lights(x0, x1, y, z, c = '#ffd890') { blk(x0, x1, y - 0.04, y + 0.04, z - 0.04, z + 0.04, '#222', { solid: false }); solid(x0, x1, y - 0.15, y + 0.15, z - 0.15, z + 0.15, 1); for (let x = x0 + 0.8; x < x1; x += 1.6) ball(x, y - 0.12, z, 0.11, pickOf([c, '#ff7ab0', '#7ae0ff'], r), { glow: 2.2, det: 0 }); }
    // the sky: a sunset with the town's glow under it and the first stars. It travels with whoever is looking
    const sky = skyDome(keep, [[-1, FOG], [0.0, FOG], [0.1, 0xc06a72], [0.24, 0x7a4a86], [0.6, 0x34285e], [1, 0x171538]], { r: 100, glow: { dir: [-30, -60], color: 0xffa45c, spread: 2.4, height: 5, amount: 0.85 } });
    sky.onBeforeRender = (_r, _s, cam) => { sky.matrixWorld.setPosition(cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]); }; world.add(sky);
    const S = Object.fromEntries(SECS.map(s => [s.id, s]));
    // ----- the block party -----
    { const s = S.block; side(s, s.w, 7, 15, WALLS.block);
      blk(-40, 40, 0, 13, 10, 34, '#7a5a7a', { win: true }); // the party house behind the start
      blk(-4, 4, 0, 0.02, 1.4, 2.2, '#b6ff3b', { glow: 1.5, solid: false });
      for (const sd of [-1, 1]) { for (let z = -6; z > -66; z -= 8 + r() * 4) if (r() < 0.75) car(sd * (s.w - 1.7), z); for (let z = -10; z > -68; z -= 18) lamp(sd * (s.w - 0.4), z, sd); blk(sd * (s.w - 2.4), sd * s.w, 0, 0.14, s.z1, 6, '#6a6670', { solid: false }); }
      for (let z = -12; z > -68; z -= 13) lights(-s.w, s.w, 6.4 + r() * 1.2, z);
      for (let i = 0; i < 8; i++) ball(-5 + r() * 10, 3 + r() * 2.5, 6 + r() * 3, 0.35, pickOf(['#ff3d7f', '#ffd23a', '#3dd8ff', '#b6ff3b'], r), { glow: 0.6, sy: 1.2 });
    }
    // ----- the alley: tight, tall, fire escapes and laundry -----
    { const s = S.alley; side(s, s.w, 14, 30, WALLS.alley);
      let sd = 1; for (let z = -76; z > -126; z -= 7 + r() * 5) { blk(sd * 2.0, sd * 3.4, 0, 1.35, z - 1.1, z + 1.1, pickOf(['#2f6a4a', '#2a4a7a', '#6a3a2a'], r)); sd = -sd; }
      for (let z = -78; z > -126; z -= 10 + r() * 6) { const s2 = r() < 0.5 ? -1 : 1; for (const y of [4, 7.5, 11, 14.5]) if (r() < 0.8) { blk(Math.min(s2 * 3.4, s2 * 2.05), Math.max(s2 * 3.4, s2 * 2.05), y, y + 0.15, z - 2, z + 2, '#2a2a30'); blk(Math.min(s2 * 2.05, s2 * 2.15), Math.max(s2 * 2.05, s2 * 2.15), y + 0.15, y + 1.1, z - 2, z + 2, '#2a2a30', { solid: false }); } }
      for (let z = -82; z > -126; z -= 9 + r() * 5) { const y = 5 + r() * 5; blk(-3.4, 3.4, y - 0.03, y + 0.03, z - 0.03, z + 0.03, '#ddd', { solid: false }); solid(-3.4, 3.4, y - 0.2, y + 0.1, z - 0.2, z + 0.2, 1);
        for (let x = -2.8; x < 2.8; x += 0.9 + r() * 0.6) if (r() < 0.7) blk(x, x + 0.5 + r() * 0.4, y - 0.7 - r() * 0.4, y, z - 0.04, z + 0.04, pickOf(['#ffffff', '#ff6a8a', '#6ab0ff', '#ffe06a'], r)); }
      for (let i = 0; i < 14; i++) { const s2 = r() < 0.5 ? -1 : 1, y = 3 + r() * 16, z = -74 - r() * 52; blk(Math.min(s2 * 3.4, s2 * 2.75), Math.max(s2 * 3.4, s2 * 2.75), y, y + 0.7, z - 0.5, z + 0.5, '#8a8f96'); }
    }
    // ----- the parking garage: a low concrete lid and a forest of pillars -----
    { const s = S.garage; side(s, s.w, 8, 14, WALLS.garage);
      blk(-s.w, s.w, 3.8, 4.4, -186, -134, '#8a8790', { glow: 0.3 });
      for (const sd of [-1, 1]) blk(Math.min(sd * s.w, sd * (s.w - 0.3)), Math.max(sd * s.w, sd * (s.w - 0.3)), 4.4, 5.4, -186, -134, '#8a8790');
      blk(-s.w, s.w, 4.4, 5.4, -134.3, -134, '#8a8790'); blk(-1.6, 1.6, 2.6, 3.7, -134.4, -134.1, '#3dd8ff', { glow: 1.6, solid: false });
      for (let z = -138; z > -184; z -= 8) { for (const x of [-8.2, -2.9, 2.9, 8.2]) blk(x - 0.45, x + 0.45, 0, 3.8, z - 0.45, z + 0.45, '#a8a4ae', { glow: 0.22 }), blk(x - 0.47, x + 0.47, 0.5, 1.15, z - 0.47, z + 0.47, '#ffc83a', { glow: 0.35, solid: false });
        blk(-10.5, 10.5, 0.002, 0.01, z - 5.4, z - 2.6, '#c9c2a8', { glow: 0.4, solid: false }); // the light it throws on the floor
        blk(-11, 11, 3.72, 3.8, z - 4.15, z - 3.85, '#fffbe0', { glow: 1.8, solid: false });
        for (const sd of [-1, 1]) if (r() < 0.7) car(sd * (5.5 + r() * 0.3), z - 4, true); if (r() < 0.6) car((r() < 0.5 ? -1 : 1) * 10.8, z - 4, true); }
      for (let i = 0; i < 6; i++) car(-10 + r() * 20, -140 - r() * 40, r() < 0.5);
      for (let z = -136; z > -186; z -= 2) blk(-0.08, 0.08, 0.001, 0.012, z - 0.6, z + 0.6, '#e8d060', { solid: false });
    }
    // ----- the park: open sky, trees, a fountain. The scariest part -----
    { const s = S.park; side(s, s.w + 1.2, 10, 24, WALLS.park);
      for (const sd of [-1, 1]) blk(Math.min(sd * s.w, sd * (s.w + 1.2)), Math.max(sd * s.w, sd * (s.w + 1.2)), 0, 1.3, s.z1, s.z0, '#2f5a2a');
      blk(-2, 2, 0, 0.02, s.z1, s.z0, '#b8a888', { solid: false });
      cyl(0, 0, 0.9, -226, 3.5, '#9a96a0', { seg: 20 }); solid(-2.7, 2.7, 0, 0.9, -228.7, -223.3); cyl(0, 0.9, 0.95, -226, 3.1, '#3ab0ff', { glow: 0.9, seg: 20 }); cyl(0, 0.9, 3.4, -226, 0.25, '#bfeaff', { glow: 1.2, r2: 0.08 });
      const trees = [];
      for (let k = 0; k < 400 && trees.length < 26; k++) { const x = -18 + r() * 36, z = -196 - r() * 60; if (Math.hypot(x, z + 226) < 6.5 || (Math.abs(x) < 2.2 && r() < 0.7) || trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 5.2)) continue; trees.push([x, z]); }
      for (const [x, z] of trees) { const h = 3.4 + r() * 1.4, cr = 2 + r() * 0.8; blk(x - 0.25, x + 0.25, 0, h, z - 0.25, z + 0.25, '#5a3a2a'); ball(x, h + cr * 0.6, z, cr, pickOf(['#3f8a3a', '#2f7a4a', '#5a9a3a'], r), { det: 1, sy: 0.85 }); solid(x - cr * 0.7, x + cr * 0.7, h + cr * 0.6 - cr * 0.6, h + cr * 0.6 + cr * 0.6, z - cr * 0.7, z + cr * 0.7); }
      for (let z = -198; z > -258; z -= 15) for (const sd of [-1, 1]) lamp(sd * 3.2, z, sd);
      for (let i = 0; i < 6; i++) { const x = (r() < 0.5 ? -1 : 1) * (4.5 + r() * 12), z = -200 - r() * 55; if (Math.hypot(x, z + 226) > 6) blk(x - 1, x + 1, 0, 0.5, z - 0.3, z + 0.3, '#6a4a3a', { kind: 2 }); }
    }
    // ----- under the highway: a deck overhead, pillars, barriers, trucks -----
    { const s = S.under; side(s, s.w, 6, 16, WALLS.under);
      blk(-70, 70, 6.4, 7.6, -302, -280, '#6a6670'); for (const z of [-280, -302]) blk(-70, 70, 7.6, 8.5, z - 0.2, z + 0.2, '#7a7680');
      for (let x = -9; x < 10; x += 6) blk(x - 0.1, x + 0.1, 6.3, 6.4, -301, -281, '#ffd890', { glow: 1.6, solid: false });
      for (const z of [-284, -291, -298]) for (const x of [-5, 5]) blk(x - 0.7, x + 0.7, 0, 6.4, z - 0.7, z + 0.7, '#8a8690');
      for (const [x0, x1, z] of [[-3, 1, -268], [-1, 4, -275], [-8, -4, -306], [2, 7, -311], [-4, 0, -316]]) blk(x0, x1, 0, 0.85, z - 0.3, z + 0.3, '#c8c0b0', { kind: 2 });
      for (const [x, z] of [[-7.6, -287], [7.6, -296], [-7.6, -312]]) { blk(x - 1.25, x + 1.25, 0.4, 3.4, z - 3.6, z + 3.6, pickOf(['#e0e0e0', '#c04040', '#4060a0'], r)); blk(x - 1.2, x + 1.2, 0.3, 2.6, z - 5.2, z - 3.6, '#30303a'); }
      for (let z = -265; z > -320; z -= 6) blk(-0.1, 0.1, 0.001, 0.012, z - 1.4, z + 1.4, '#f0f0f0', { solid: false });
    }
    // ----- the night market: stalls, awnings, string lights -----
    { const s = S.market; side(s, s.w, 6, 12, WALLS.market);
      for (const sd of [-1, 1]) for (let z = -326; z > -380; z -= 5.6) { if (r() < 0.12) continue; const x0 = Math.min(sd * 2.9, sd * 6.6), x1 = Math.max(sd * 2.9, sd * 6.6), c = pickOf(['#ff4f6a', '#ffb13d', '#3dd8ff', '#b6ff3b', '#b07cff'], r);
        blk(x0, x1, 0, 0.95, z - 2, z + 2, '#7a5a3a'); blk(x0 - 0.2, x1 + 0.2, 2.45, 2.65, z - 2.3, z + 2.3, c); blk(sd > 0 ? x0 : x1 - 0.1, sd > 0 ? x0 + 0.1 : x1, 0.95, 2.45, z - 2, z - 1.9, '#555', { solid: false });
        for (let i = 0; i < 3; i++) ball(x0 + 0.6 + r() * (x1 - x0 - 1.2), 1.1, z - 1.4 + r() * 2.8, 0.2, pickOf(['#ffcc66', '#ff7a5a', '#aaff66'], r), { det: 0 });
        ball(sd * 3, 2.2, z, 0.22, '#ffd27a', { glow: 2, det: 0 }); }
      for (let z = -328; z > -382; z -= 7) lights(-s.w, s.w, 4.2 + r() * 1.4, z, '#ffcf7a');
      for (let i = 0; i < 7; i++) { const z = -330 - i * 7.5 - r() * 3, x = (r() - 0.5) * 3; blk(x - 0.5, x + 0.5, 0, 0.9, z - 0.5, z + 0.5, '#9a7a4a', { kind: 2 }); }
    }
    // ----- the bus stop: the bus, a shelter, the end wall -----
    { const s = S.bus; side(s, s.w, 8, 12, WALLS.bus);
      blk(-40, 40, 0, 16, -436, -412, '#6a5a7a', { win: true });
      blk(-8, 6, 0.45, 3.5, -405.6, -402.8, '#ffc93c'); blk(-7.6, 5.6, 1.9, 2.9, -402.82, -402.75, '#bff2ff', { glow: 1.3, solid: false }); blk(-1.1, 0.9, 0.5, 3.2, -402.78, -402.7, '#3a3a44', { solid: false });
      blk(-7, 5, 3.5, 3.7, -405.4, -403, '#e0a020'); blk(-6, -2, 3.7, 4.6, -404.6, -404.4, '#ff3d7f', { glow: 1.8, solid: false });
      for (const x of [-7.2, 4.8]) cyl(x, 0, 0.9, -402.7, 0.45, '#1a1a1a', { seg: 12 });
      blk(-9.6, -6.4, 2.4, 2.6, -399.5, -397, '#7a8a96'); blk(-9.6, -6.4, 0, 2.4, -399.5, -399.3, '#3dd8ff', { glow: 0.8 });
      blk(-6, 6, 0.001, 0.03, FIN - 0.4, FIN + 0.4, '#b6ff3b', { glow: 2, solid: false });
    }
    // merge each chunk into one mesh
    const meshes = [];
    for (const [, geos] of chunks) { const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); g.computeBoundingSphere(); const m = new THREE.Mesh(g, townM); world.add(m); meshes.push(m); own.push(g); }
    chunks.clear(); // (the pieces are let go of once joined: the browser may keep this function's variables after the game, and they
                    // stayed on the TV for the rest of the night after a second play)

    // ----- what is solid where -----
    const near = z => BK.get(bucket(z)) || [];
    function inBox(x, y, z, rad) { for (const b of near(z)) if (x > b.x0 - rad && x < b.x1 + rad && y > b.y0 - rad && y < b.y1 + rad && z > b.z0 - rad && z < b.z1 + rad) return b; return null; }
    function pushRunner(p) { // a circle on the floor against every box at body height
      for (let it = 0; it < 2; it++) for (const b of near(p.z)) {
        if (b.y0 > 1.7 || b.y1 < 0.3 || b.kind === 2) continue;
        const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= R_RAD * R_RAD) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R_RAD - d) / d; p.x += dx * k; p.z += dz * k; }
        else { const o = [[b.x0 - R_RAD - p.x, 0], [b.x1 + R_RAD - p.x, 0], [0, b.z0 - R_RAD - p.z], [0, b.z1 + R_RAD - p.z]].sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]))[0]; p.x += o[0]; p.z += o[1]; }
      }
    }
    const blockedAt = (x, z) => { for (const b of near(z)) if (b.kind !== 2 && b.y0 < 1.7 && b.y1 > 0.3 && x > b.x0 - R_RAD && x < b.x1 + R_RAD && z > b.z0 - R_RAD && z < b.z1 + R_RAD) return true; return false; };
    // what a drone cannot be in, and the room it has at z: half the street's width, and the lid (looking a little ahead, so a
    // narrower or lower stretch is flown into and not met)
    const hitB = (x, y, z) => { for (const b of near(z)) if (b.kind !== 1 && x > b.x0 - D_RAD && x < b.x1 + D_RAD && y > b.y0 - D_RAD && y < b.y1 + D_RAD && z > b.z0 - D_RAD && z < b.z1 + D_RAD) return b; return null; };
    const roomW = z => Math.min(secAt(z).w, secAt(z - 6).w) - 0.8, roomH = z => Math.min(secAt(z).top, secAt(z - 6).top);
    const secAt = z => SECS.find(s => z <= s.z0 && z > s.z1) || SECS[SECS.length - 1];

    // ================= the drones: one instanced mesh =================
    const droneGeo = (() => {
      const parts = [], add = (g, c, glow = 0, [x, y, z] = [0, 0, 0], rot) => { if (g.attributes.uv == null) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); paint(g, c, glow); if (rot) g.rotateY(rot); g.translate(x, y, z); parts.push(g); };
      add(new THREE.BoxGeometry(0.42, 0.13, 0.62), '#ffffff');
      add(new THREE.BoxGeometry(0.3, 0.1, 0.2), '#20222a', 0, [0, 0.11, -0.12]);
      add(new THREE.BoxGeometry(0.16, 0.1, 0.06), '#ffffff', 2.2, [0, 0.02, -0.33]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const a = new THREE.BoxGeometry(0.06, 0.05, 0.62); add(a, '#2a2c34', 0, [sx * 0.24, 0.02, sz * 0.22], sx * sz * PI / 4);
        add(new THREE.CylinderGeometry(0.26, 0.26, 0.025, 16), '#9aa0aa', 0, [sx * 0.46, 0.09, sz * 0.43]);
        add(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), '#111111', 0, [sx * 0.46, 0.06, sz * 0.43]);
        add(new THREE.BoxGeometry(0.05, 0.05, 0.05), sz < 0 ? '#ffffff' : '#ff2a2a', 2.5, [sx * 0.46, 0.0, sz * 0.43]);
      }
      for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8).rotateX(PI / 2), i % 2 ? '#ff3a3a' : '#ffd23a', 0, [-0.12 + i * 0.06, -0.12, 0.02]);
      add(new THREE.BoxGeometry(0.34, 0.06, 0.2), '#d8d8d8', 0, [0, -0.1, 0.02]);
      const g = mergeGeometries(parts, false); parts.forEach(p => p.dispose()); g.scale(1.6, 1.6, 1.6); return keep(g);
    })();
    const MAXD = 9, droneIM = new THREE.InstancedMesh(droneGeo, townM, MAXD); droneIM.frustumCulled = false; droneIM.count = 0; world.add(droneIM);
    for (let i = 0; i < MAXD; i++) droneIM.setColorAt(i, col.set('#fff'));
    // blob shadows (drones and the runner), explosions (fire, additive), smoke
    const blobM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }));
    const blobs = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.8, 16).rotateX(-PI / 2)), blobM, MAXD + 1); blobs.frustumCulled = false; blobs.renderOrder = 1; world.add(blobs);
    const fireM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const smokeM = keep(new THREE.MeshLambertMaterial({ color: 0x8c7c84, transparent: true, opacity: 0.4, depthWrite: false }));
    const puffG = keep(new THREE.IcosahedronGeometry(1, 1));
    const NF = 64, NS = 72, fireIM = new THREE.InstancedMesh(puffG, fireM, NF), smokeIM = new THREE.InstancedMesh(puffG, smokeM, NS);
    for (const im of [fireIM, smokeIM]) { im.frustumCulled = false; im.count = 0; world.add(im); for (let i = 0; i < im.instanceMatrix.count; i++) im.setColorAt(i, col.set('#fff')); }
    const fires = [], smokes = [];
    // drone glows: a soft additive ball on every drone, so the runner can pick them out against the sky
    const glowIM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.75, 1)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.55 })), MAXD);
    glowIM.frustumCulled = false; glowIM.count = 0; world.add(glowIM); for (let i = 0; i < MAXD; i++) glowIM.setColorAt(i, col.set('#fff'));
    // scorch marks where things went off near the ground (they stay for the round)
    const NSC = 48, scorchIM = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 14).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0x0a0806, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), NSC);
    scorchIM.frustumCulled = false; scorchIM.count = 0; scorchIM.renderOrder = 1; world.add(scorchIM); let scN = 0;
    function scorch(x, z, s) { _m.makeRotationY(Math.random() * TAU).scale(_s.set(s, 1, s)).setPosition(x, 0.03, z); scorchIM.setMatrixAt(scN % NSC, _m); scN++; scorchIM.count = Math.min(NSC, scN); scorchIM.instanceMatrix.needsUpdate = true; }
    // traffic on the highway overhead: looks only
    const carGeo = (() => { const parts = []; const add = (g, c, glow, p) => { paint(g, c, glow); g.translate(...p); parts.push(g); };
      add(new THREE.BoxGeometry(4.2, 0.8, 1.9), '#ffffff', 0, [0, 0.7, 0]); add(new THREE.BoxGeometry(2.2, 0.6, 1.7), '#30384a', 0, [-0.2, 1.4, 0]);
      add(new THREE.BoxGeometry(0.08, 0.25, 1.5), '#fff2c0', 2.5, [2.12, 0.75, 0]); add(new THREE.BoxGeometry(0.08, 0.2, 1.5), '#ff2a2a', 2.5, [-2.12, 0.8, 0]);
      const g = mergeGeometries(parts, false); parts.forEach(x => x.dispose()); return keep(g); })();
    const TRAF = [], NT = 10, trafIM = new THREE.InstancedMesh(carGeo, townM, NT); trafIM.frustumCulled = false; world.add(trafIM);
    for (let i = 0; i < NT; i++) { const lane = i % 4, dir = lane < 2 ? 1 : -1; TRAF.push({ x: -70 + Math.random() * 140, z: [-284.5, -288, -294, -297.5][lane], dir, v: 15 + Math.random() * 8 }); trafIM.setColorAt(i, col.set(pickOf(CARS, r))); }
    function stepTraffic(dt) { trafIM.visible = !!R && R.z < -170 && R.z > -325; if (trafIM.visible) TRAF.forEach((c, i) => { c.x += c.dir * c.v * dt; if (c.x > 70) c.x = -70; if (c.x < -70) c.x = 70; _m.makeRotationY(c.dir > 0 ? 0 : PI).setPosition(c.x, 7.6, c.z); trafIM.setMatrixAt(i, _m); }); trafIM.instanceMatrix.needsUpdate = true; }
    // the crowd: partygoers on the block party's sidewalks and shoppers behind the market stalls. One instanced mesh, looks only
    const folkGeo = (() => { const parts = []; const add = (g, c, p) => { paint(g, c, 0); g.translate(...p); parts.push(g); };
      add(new THREE.CapsuleGeometry(0.27, 0.6, 3, 8), '#ffffff', [0, 0.75, 0]); add(new THREE.SphereGeometry(0.22, 10, 8), '#ffe2c8', [0, 1.5, 0]); add(new THREE.BoxGeometry(0.12, 0.5, 0.12), '#ffffff', [0.3, 1.25, 0]);
      const g = mergeGeometries(parts, false); parts.forEach(x => x.dispose()); return keep(g); })();
    const FOLK = [[], []];
    for (let k = 0; k < 200 && FOLK[0].length < 14; k++) { const x = (r() < 0.5 ? -1 : 1) * (2.6 + r() * 3.6), z = -2 - r() * 16; if (FOLK[0].some(f => Math.hypot(f.x - x, f.z - z) < 1.4)) continue; FOLK[0].push({ x, z, dance: 1 }); solid(x - 0.3, x + 0.3, 0, 1.75, z - 0.3, z + 0.3); }
    for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) FOLK[1].push({ x: sd * 6.85, z: -328 - i * 11 - r() * 4, dance: 0 });
    const folkIMs = FOLK.map(list => { const im = new THREE.InstancedMesh(folkGeo, townM, list.length); world.add(im);
      list.forEach((f, i) => { f.ph = r() * 10; f.h = Math.atan2(-f.x, 0) + (r() - 0.5); im.setColorAt(i, col.set(pickOf(['#ff6a2b', '#ffd23a', '#57d26b', '#3aa8ff', '#b07cff', '#ff6fb5', '#edf3ea'], r))); }); return im; });
    function stepFolk() { FOLK.forEach((list, g) => { const im = folkIMs[g]; list.forEach((f, i) => { const k = f.dance ? Math.abs(Math.sin(T * 7 + f.ph)) * 0.18 : 0;
      _e.set(0, f.h + (f.dance ? Math.sin(T * 3.5 + f.ph) * 0.5 : Math.sin(T * 0.7 + f.ph) * 0.3), f.dance ? Math.sin(T * 7 + f.ph) * 0.12 : 0); _q.setFromEuler(_e); _m.compose(_p.set(f.x, k, f.z), _q, _s.set(1, 1, 1)); im.setMatrixAt(i, _m); }); im.instanceMatrix.needsUpdate = true; }); }
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    function boomFx(x, y, z, big = 1, hue = '#ffb040') {
      if (y < 3 && big >= 0.9) scorch(x, z, 1.1 * big + Math.random() * 0.6);
      for (let i = 0; i < 7 * big; i++) { if (fires.length >= NF) fires.shift(); const a = Math.random() * TAU, u = Math.random() * 2 - 1, sp = (2 + Math.random() * 4) * big, k = Math.sqrt(1 - u * u);
        fires.push({ x, y, z, vx: Math.cos(a) * k * sp, vy: u * sp + 1.5, vz: Math.sin(a) * k * sp, t: 0, life: 0.35 + Math.random() * 0.35, s: (0.6 + Math.random() * 0.7) * big, c: new THREE.Color(i % 3 ? hue : '#fff3c0') }); }
      // (small, light and quickly up and away: every drone flies through here a moment later)
      for (let i = 0; i < 5 * big; i++) { if (smokes.length >= NS) smokes.shift(); smokes.push({ x: x + (Math.random() - 0.5) * big, y: y + Math.random() * big * 0.6, z: z + (Math.random() - 0.5) * big, vy: 4 + Math.random() * 3, t: 0, life: 0.5 + Math.random() * 0.5, s: (0.4 + Math.random() * 0.45) * big }); }
      flash.position.set(x, y + 0.5, z); flash.intensity = 60 * big;
    }
    function sparks(x, y, z) { for (let i = 0; i < 8; i++) { if (fires.length >= NF) fires.shift(); const a = Math.random() * TAU; fires.push({ x, y, z, vx: Math.cos(a) * 6, vy: 2 + Math.random() * 4, vz: Math.sin(a) * 6, t: 0, life: 0.25 + Math.random() * 0.2, s: 0.18, c: new THREE.Color('#fff7a0') }); } }
    function stepFx(dt) {
      flash.intensity = Math.max(0, flash.intensity - dt * 220);
      for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i]; f.t += dt; if (f.t >= f.life) { fires.splice(i, 1); continue; } f.vy -= 4 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vx *= 0.92; f.vz *= 0.92; }
      for (let i = smokes.length - 1; i >= 0; i--) { const f = smokes[i]; f.t += dt; if (f.t >= f.life) { smokes.splice(i, 1); continue; } f.y += f.vy * dt; f.vy *= 0.97; }
      fires.forEach((f, i) => { const k = f.t / f.life, s = f.s * (0.6 + k * 1.4); _m.makeScale(s, s, s).setPosition(f.x, f.y, f.z); fireIM.setMatrixAt(i, _m); fireIM.setColorAt(i, col.copy(f.c).multiplyScalar(Math.pow(1 - k, 1.5) * 1.6)); });
      smokes.forEach((f, i) => { const k = f.t / f.life, s = f.s * (0.5 + k * 1.6) * (k > 0.7 ? (1 - k) / 0.3 : 1); _m.makeScale(s, s, s).setPosition(f.x, f.y, f.z); smokeIM.setMatrixAt(i, _m); });
      fireIM.count = fires.length; smokeIM.count = smokes.length; fireIM.instanceMatrix.needsUpdate = smokeIM.instanceMatrix.needsUpdate = true; if (fireIM.instanceColor) fireIM.instanceColor.needsUpdate = true;
    }

    // ================= the people =================
    const score = new Map(players.map(s => [s, { pts: 0, swatted: 0, kills: 0, hits: 0, ran: null }]));
    const order = shuffle(players, R0);
    let cdLast = 0, stretch = false, beatT = 0, round = -1, phase = 'intro', pt = 0, T = 0, tR = 0, R = null, D = [], views = [], lay = null, W = innerWidth, H = innerHeight, sayT = 0, buzzT = 0, uiT = 0;
    // the runner's own hands and bat: only the runner's camera sees them (layer 2)
    const runCam = new THREE.PerspectiveCamera(78, 1, 0.06, 108); runCam.rotation.order = 'YXZ'; runCam.layers.enable(2); world.add(runCam);
    const mirCam = new THREE.PerspectiveCamera(38, 3, 0.3, 60); mirCam.rotation.order = 'YXZ'; // the runner's mirror
    const vmM = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const bat = new THREE.Group(); runCam.add(bat); bat.position.set(0.42, -0.42, -0.7);
    let batMesh = null;
    function makeBat(color) {
      if (batMesh) { bat.remove(batMesh); batMesh.geometry.dispose(); }
      const parts = []; const add = (g, c, p, rx = 0) => { g.deleteAttribute('uv'); const nv = g.attributes.position.count, a = new Float32Array(nv * 3); col.set(c); for (let i = 0; i < nv; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (rx) g.rotateX(rx); g.translate(...p); parts.push(g); };
      add(new THREE.CylinderGeometry(0.045, 0.03, 0.42, 10), '#2a1a10', [0, 0.06, 0]); add(new THREE.CylinderGeometry(0.075, 0.045, 0.62, 12), '#c89060', [0, 0.58, 0]); add(new THREE.SphereGeometry(0.075, 10, 8), '#c89060', [0, 0.89, 0]);
      add(new THREE.SphereGeometry(0.07, 12, 10), color, [0, 0.02, 0.02]); add(new THREE.BoxGeometry(0.09, 0.11, 0.16), color, [0.01, -0.03, 0.1]);
      batMesh = new THREE.Mesh(mergeGeometries(parts, false), vmM); parts.forEach(p => p.dispose()); batMesh.rotation.set(-0.75, 0, -0.5); batMesh.scale.setScalar(0.8); batMesh.traverse(o => o.layers.set(2)); bat.add(batMesh);
    }
    const sayEl = () => hud.querySelector('.bz-say');
    function say(t, hot = false) { const el = sayEl(); if (!el) return; const d = document.createElement('div'); d.textContent = t; if (hot) d.className = 'hot'; el.prepend(d); while (el.children.length > 3) el.lastChild.remove(); sayT = 3.5; setTimeout(() => d.classList.add('old'), 2600); }

    function newRunner(seat) {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.traverse(o => o.layers.set(1)); world.add(ch.root); makeBat(ctx.color(seat));
      return { seat, ch, x: 0, z: 0, h: 0, vx: 0, vz: 0, kx: 0, kz: 0, spd: 0, hearts: 3, maxH: 3, stam: 1, grace: 0, stun: 0, swatT: 0, swatCd: 0, out: false, bob: 0, shake: 0, sec: '', fwd: 0, hop: 0, whiff: false, botT: 0, botX: 0, botS: null };
    }
    // st: 'hang' behind the runner, 'dive' at them, 'past' (a miss: over the top and back in behind)
    function newDrone(seat, i) { return { seat, i, ai: !seat, x: 0, y: HOVER, z: 6, vx: 0, vy: 0, h: 0, p: 0, roll: 0, spd: 0, st: 'hang', cd: 0, ask: 0, alive: true, dead: 0, cause: '', back: HANG + (i % 3) * 1.3, bumpT: 0, stuck: 0, botT: 1 + Math.random() * 3, botE: 0, botET: 0 }; }
    function launch(d, first = false, only = false) { // only: move it to where it comes back, still down (its pilot watches from there)
      const rx = R ? R.x : 0, rz = R ? R.z : 0; d.z = first ? 5 + (d.i % 3) * 1.6 : Math.min(rz + d.back + 1.5, Z_MAX);
      const w = roomW(d.z), top = roomH(d.z) - 0.2;
      for (let k = 0; k < 24; k++) { // a clear spot behind the runner: near their line first, then anywhere in the street
        d.x = first ? (d.i % 2 ? 1 : -1) * (1.2 + (d.i >> 1) * 2.3) : k < 12 ? clamp(rx + (Math.random() - 0.5) * (4 + k), -w, w) : (Math.random() * 2 - 1) * w; d.y = Math.min(top, HOVER + (d.i % 3) * 0.5); if (first || !hitB(d.x, d.y, d.z)) break;
        if (k > 18) d.y = 1 + Math.random() * (top - 1);
      }
      d.h = d.p = d.roll = d.vx = d.vy = d.stuck = d.ask = 0; d.st = 'hang'; d.cd = first ? d.i * 0.35 : K.charge * 0.7; d.spd = R ? R.fwd : 0; if (only) return; d.alive = true; d.dead = 0;
      if (d.seat) ctx.vibrate(d.seat, 40);
    }

    // ================= views: a rectangle of the TV each, the runner's the biggest =================
    function layoutFor(k) {
      const t = 1 / 3, q = 2 / 3;
      switch (k) {
        case 1: return { v: [[0, 0, 1, 1]], map: null };
        case 2: return { v: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]], map: null };
        case 3: return { v: [[0, 0, 0.62, 1], [0.62, 0, 0.38, 0.5], [0.62, 0.5, 0.38, 0.5]], map: null };
        case 4: return { v: [[0, 0, q, q], [q, 0, t, t], [q, t, t, t], [q, q, t, t]], map: [0, q, q, t] };
        case 5: return { v: [[0, 0, q, q], [q, 0, t, t], [q, t, t, t], [q, q, t, t], [0, q, t, t]], map: [t, q, t, t] };
        case 6: return { v: [[0, 0, q, q], [q, 0, t, t], [q, t, t, t], [q, q, t, t], [0, q, t, t], [t, q, t, t]], map: null };
        default: return { v: [[0, 0, 0.5, q], [0.5, 0, 0.25, t], [0.75, 0, 0.25, t], [0.5, t, 0.25, t], [0.75, t, 0.25, t], [0, q, 0.25, t], [0.25, q, 0.25, t]], map: [0.5, q, 0.5, t] };
      }
    }
    hud.innerHTML = `<div class="bz-panels"></div><canvas class="bz-map"></canvas>
      <div class="bz-top"><div class="bz-round"></div><div class="bz-clock"><small>BUS LEAVES IN</small><b>1:15</b></div><div class="bz-track"><i></i><em>🚌</em></div></div><div class="bz-say"></div><div class="bz-big"></div>`;
    const el = { panels: hud.querySelector('.bz-panels'), map: hud.querySelector('.bz-map'), round: hud.querySelector('.bz-round'), clock: hud.querySelector('.bz-clock b'), clockBox: hud.querySelector('.bz-clock'), track: hud.querySelector('.bz-track'), bar: hud.querySelector('.bz-top'), big: hud.querySelector('.bz-big') };
    const noise = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), im = x.createImageData(96, 96); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); return c.toDataURL(); })();
    hud.style.setProperty('--bz-noise', `url(${noise})`);
    function buildViews() {
      const vs = [R, ...D.filter(d => d.seat)]; lay = layoutFor(vs.length);
      el.panels.innerHTML = ''; views = vs.map((who, i) => {
        const isR = who === R, cam = isR ? runCam : new THREE.PerspectiveCamera(64, 1, 0.1, 108);
        if (!isR) { cam.rotation.order = 'YXZ'; cam.layers.enable(1); }
        const p = document.createElement('div'); p.className = 'bz-p ' + (isR ? 'run' : 'drone'); p.style.setProperty('--pc', ctx.color(who.seat));
        p.innerHTML = isR
          ? `<div class="tag"><b>${esc(who.seat.name)}</b> THE RUNNER</div><div class="hearts"></div><div class="stam"><i></i></div><div class="sec"></div><div class="mir"></div><div class="warn"></div><div class="hurt"></div><div class="msg"></div>`
          : `<div class="tag"><b>${esc(who.seat.name)}</b><span class="rec">● REC</span></div><div class="osd tr"></div><div class="osd bl"></div><div class="tgt"><i></i></div><div class="xh"></div><div class="static"><b>NO SIGNAL</b><small></small></div><div class="msg"></div>`;
        el.panels.appendChild(p);
        return { who, cam, p, q: Object.fromEntries([...p.querySelectorAll('[class]')].map(e => { const c = e.className.split(' '); return [c[c.length > 1 ? 1 : 0], e]; })), rect: null, warn: [], txt: {} };
      });
      place();
    }
    function place() {
      if (!lay) return;
      views.forEach((v, i) => { const [x, y, w, h] = lay.v[i]; v.rect = [x * W, y * H, w * W, h * H]; v.cam.aspect = (w * W) / (h * H); v.cam.updateProjectionMatrix();
        if (!i) { mirCam.aspect = (w * W * MIR[2]) / (h * H * MIR[3]); mirCam.updateProjectionMatrix(); Object.assign(v.q.mir.style, { left: MIR[0] * 100 + '%', top: MIR[1] * 100 + '%', width: MIR[2] * 100 + '%', height: MIR[3] * 100 + '%' }); }
        Object.assign(v.p.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); v.p.classList.toggle('small', w * h < 0.15); });
      { const [x, y, w, h] = lay.v[0]; el.big.style.left = (x + w / 2) * 100 + '%'; el.big.style.top = (y + h * 0.42) * 100 + '%'; el.big.style.setProperty('--w', w * 92 + 'vw'); el.big.style.fontSize = `clamp(26px, ${(6 * Math.max(0.55, w)).toFixed(2)}vw, 110px)`; }
      { const [x, , w] = lay.v[0], in1 = w < 0.9; el.bar.style.left = in1 ? (x + w) * 100 + '%' : ''; el.bar.style.transform = in1 ? 'translateX(-100%)' : ''; el.bar.classList.toggle('half', w <= 0.5); views[0].p.classList.toggle('half', w <= 0.5); } // the clock stays inside the runner's picture, off the next friend's name
      el.map.style.display = lay.map ? '' : 'none';
      if (lay.map) { const [x, y, w, h] = lay.map; Object.assign(el.map.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); el.map.width = Math.max(64, Math.round(w * W)); el.map.height = Math.max(32, Math.round(h * H)); mapBg = null; }
    }

    // ----- the minimap (a spare cell): the course from above, left to right -----
    let mapBg = null;
    function drawMap() {
      if (!lay || !lay.map) return; const c = el.map, x = c.getContext('2d'), w = c.width, h = c.height, pad = 14, sx = (w - pad * 2) / (LEN + 14), cy = h / 2, sz = Math.min((h - 30) / 44, sx * 2.2);
      const X = z => pad + (10 - z) * sx, Y = xx => cy + xx * sz;
      if (!mapBg) { mapBg = document.createElement('canvas'); mapBg.width = w; mapBg.height = h; const b = mapBg.getContext('2d'); b.fillStyle = '#0c1210'; b.fillRect(0, 0, w, h);
        for (const s of SECS) { b.fillStyle = s.id === 'park' ? '#1d3a22' : '#1c2226'; b.fillRect(X(s.z0), Y(-s.w), (s.z0 - s.z1) * sx, s.w * 2 * sz); }
        b.fillStyle = '#4a525c'; for (const bx of boxes) if (bx.y0 < 1.7 && bx.y1 > 0.3 && bx.x0 < secAt((bx.z0 + bx.z1) / 2).w - 0.01 && bx.x1 > -secAt((bx.z0 + bx.z1) / 2).w + 0.01) b.fillRect(X(bx.z1), Y(bx.x0), Math.max(1, (bx.z1 - bx.z0) * sx), Math.max(1, (bx.x1 - bx.x0) * sz));
        b.fillStyle = '#b6ff3b'; b.fillRect(X(FIN) - 1, Y(-6), 3, 12 * sz); b.font = `800 ${Math.max(10, h * 0.09) | 0}px Oxanium, sans-serif`; b.fillStyle = '#b6ff3b99';
        SECS.slice(0, -1).forEach((s, i) => { b.fillRect(X(s.z0), 0, 1, h); b.fillText(['BLOCK', 'ALLEY', 'GARAGE', 'PARK', 'HIGHWAY', 'MARKET'][i], X(s.z0) + 4, i % 2 ? h - 6 : (h * 0.09 | 0) + 8); }); }
      x.drawImage(mapBg, 0, 0);
      for (const d of D) if (d.alive) { x.fillStyle = d.seat ? ctx.color(d.seat) : '#aaa'; x.beginPath(); x.arc(X(d.z), Y(d.x), 3.5, 0, TAU); x.fill(); }
      if (R) { x.fillStyle = '#fff'; x.strokeStyle = ctx.color(R.seat); x.lineWidth = 3; x.beginPath(); x.arc(X(R.z), Y(R.x), 6, 0, TAU); x.fill(); x.stroke(); }
    }

    // ================= rounds =================
    function startRound() {
      round++; tR = 0; phase = 'intro'; pt = ctx.test ? 1.2 : 3.6; cdLast = 0; stretch = false; scN = 0; scorchIM.count = 0;
      if (R) { world.remove(R.ch.root); R.ch.dispose(); }
      R = newRunner(order[round % order.length]); score.get(R.seat).ran = 'running';
      const drs = players.filter(s => s !== R.seat); D = drs.map((s, i) => newDrone(s, i));
      for (let k = D.length; k < (n === 1 ? 3 : 2); k++) D.push(newDrone(null, k)); // nobody to fly? the house sends a couple of its own
      R.maxH = R.hearts = clamp(2 + Math.ceil(D.length * 0.6), 3, 6); R.per = clamp(D.length, 3, 6); // (so many swats win a heart back)
      D.forEach(d => launch(d, true)); droneIM.count = glowIM.count = D.length; D.forEach((d, i) => { droneIM.setColorAt(i, col.set(d.seat ? ctx.color(d.seat) : '#9a9aa0')); glowIM.setColorAt(i, col.multiplyScalar(0.55)); });
      droneIM.instanceColor.needsUpdate = true; glowIM.instanceColor.needsUpdate = true;
      buildViews(); el.round.innerHTML = `ROUND ${round + 1}/${ROUNDS} · <b style="color:${ctx.color(R.seat)}">${esc(R.seat.name)}</b> RUNS`;
      el.track.querySelectorAll('span').forEach(s => s.remove()); { const sp = document.createElement('span'); sp.style.setProperty('--pc', ctx.color(R.seat)); el.track.appendChild(sp); }
      ctx.screen(R.seat, { kind: 'stick', hint: 'UP runs, left / right turns', buttons: [{ label: 'SPRINT', sub: 'hold' }, { label: 'SWAT', sub: 'as one dives in' }] }); ctx.status(R.seat, { msg: 'YOU ARE THE RUNNER' });
      for (const d of D) if (d.seat) { ctx.screen(d.seat, { kind: 'stick', hint: 'Line up behind the runner', buttons: [{ label: 'DIVE', sub: 'at the runner' }, { label: 'BOOM', sub: 'blow up now' }] }); ctx.status(d.seat, { msg: `GET ${R.seat.name}` }); }
      big(`${R.seat.name} RUNS`, 'GET TO THE BUS · EVERYONE ELSE: GET THEM', ctx.test ? 1.2 : 3.4);
      say(pickOf(SAY.start(R.seat.name)), true); ctx.vibrate(R.seat, 300);
    }
    let bigT = 0;
    function big(t, s = '', secs = 2) { el.big.innerHTML = `${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}`; el.big.classList.remove('pop'); void el.big.offsetWidth; el.big.classList.add('pop'); bigT = secs; }
    function endRound(how, by = null) {
      if (phase !== 'run') return; phase = 'end'; pt = ctx.test ? 2 : 4.5; const sR = score.get(R.seat);
      R.out = how !== 'esc'; sR.ran = how;
      const sum = [...D.filter(d => d.rh && d.seat).sort((a, b) => b.rh - a.rh).map(d => `${d.seat.name} ${d.rh} HIT${d.rh > 1 ? 'S' : ''}`).slice(0, 2), R.swats ? `${R.swats} SWATTED` : ''].filter(Boolean).join(' · ');
      if (how === 'esc') { sR.pts += 5 + R.hearts; big('ESCAPED!', sum || `${R.seat.name} made the bus`, 4); say(pickOf(SAY.esc(R.seat.name)), true); snd('bz-bus', 'ding', 0.8); ctx.vibrate(R.seat, 400); R.ch.st.move = 'cheer'; }
      else if (how === 'late') { big('MISSED THE BUS', sum || `${R.seat.name} is walking home`, 4); say(pickOf(SAY.late(R.seat.name)), true); snd('bz-boom', 'buzz', 0.5); R.ch.st.move = 'sulk'; }
      else { big('BLOWN UP', `${by && by.seat ? by.seat.name : 'The drones'} finished ${R.seat.name}${sum ? ' · ' + sum : ''}`, 4); R.ch.st.move = 'tumble'; }
      for (const s of players) ctx.screen(s, { kind: 'wait', title: how === 'esc' ? `${R.seat.name} made the bus` : how === 'late' ? `${R.seat.name} missed the bus` : `${R.seat.name} got blown up`, body: round + 1 < ROUNDS ? 'Next runner in a moment…' : 'That was the last round.' });
    }
    function finish() {
      phase = 'over'; const rows = players.map(s => ({ s, ...score.get(s) }));
      const best = Math.max(...rows.map(r => r.pts)), top = best > 0 ? rows.filter(r => r.pts === best) : [];
      G.results = rows.map(r => {
        const take = Math.min(5, (r.ran === 'boom' ? 3 : r.ran === 'late' ? 2 : 0) + Math.min(2, r.swatted)), give = (r.ran === 'esc' ? 3 : 0) + (r.kills > 0 ? 2 : 0);
        const note = r.ran === 'esc' ? 'Made the bus' : r.ran === 'boom' ? 'Got blown up' : r.ran === 'late' ? 'Missed the bus' : r.kills ? `Finished the runner${r.kills > 1 ? ' ×' + r.kills : ''}` : r.swatted ? `Swatted ${r.swatted}×` : `${r.pts} points`;
        return { id: r.s.uid, take, give, win: top.includes(r), note };
      });
      const esc1 = rows.filter(r => r.ran === 'esc'), killers = rows.filter(r => r.kills > 0);
      G.headline = esc1.length ? `${esc1.map(r => r.s.name).join(' & ')} made the bus${killers.length ? `. ${killers[0].s.name} blew somebody up` : ''}` : killers.length ? `Nobody made the bus. ${killers.map(r => r.s.name).join(' & ')} did the blowing up` : 'Nobody made the bus';
      G.done = true;
    }

    // ================= what happens =================
    function hurt(by, x, z) {
      if (phase !== 'run' || R.grace > 0 || R.out) return false;
      R.hearts--; R.grace = K.grace; R.stun = 0.45; R.shake = 1; const dx = R.x - x, dz = R.z - z, d = Math.hypot(dx, dz) || 1; R.kx = dx / d * 9; R.kz = dz / d * 9;
      const v = views[0]; if (v) { v.q.hurt.classList.remove('on'); void v.q.hurt.offsetWidth; v.q.hurt.classList.add('on'); }
      ctx.vibrate(R.seat, 350); snd('bz-big', 'thud', 0.8);
      if (by) by.rh = (by.rh || 0) + 1;
      if (by && by.seat) { const s = score.get(by.seat); s.pts++; s.hits++; }
      if (R.hearts <= 0) { if (by && by.seat) { const s = score.get(by.seat); s.pts += 2; s.kills++; } say(pickOf(by && by.seat ? SAY.kill(by.seat.name, R.seat.name) : [`${R.seat.name} IS CONFETTI`]), true); endRound('boom', by); boomFx(R.x, 1, R.z, 2.2, '#ff7a30'); }
      else say(pickOf(by && by.seat ? SAY.hit(by.seat.name, R.seat.name) : [`${R.seat.name} GOT HIT`]));
      return true;
    }
    function stage(d) { d.dead0 = d.dead; d.stageT = 0.45; d.staged = false; } // a moment of the crash, then the picture from where it comes back
    function crash(d, why) {
      if (!d.alive) return; d.alive = false; d.dead = DOWN + (why === 'swat' ? 0.7 : 0); d.cause = why; d.got = false;
      if (why === 'swat') { sparks(d.x, d.y, d.z); boomFx(d.x, d.y, d.z, 0.5, '#9ad0ff'); snd('bz-swat', 'click', 1); if (d.seat) { score.get(d.seat).swatted++; ctx.vibrate(d.seat, 250); } score.get(R.seat).pts++; R.swats = (R.swats || 0) + 1; say(pickOf(SAY.swat(R.seat.name, d.seat ? d.seat.name : 'A DRONE')));
        if (R.swats % R.per === 0 && R.hearts < R.maxH) { R.hearts++; big('+1 ♥', `${R.per} drones swatted`, 1.2); snd('bz-heart', 'ding', 0.6); } stage(d); return; }
      boomFx(d.x, d.y, d.z, 1, d.seat ? ctx.color(d.seat) : '#ffb040'); snd(Math.random() < 0.5 ? 'bz-boom' : 'bz-boom2', 'thud', 0.75, 0.9 + Math.random() * 0.25);
      if (d.seat) ctx.vibrate(d.seat, 200);
      // the blast: the runner, and drones close by are thrown aside (never blown up: six of them share one street)
      if (R && !R.out && hyp3(R.x - d.x, 1.1 - d.y, R.z - d.z) < BLAST) d.got = hurt(d, d.x, d.z);
      for (const o of D) { const gx = o.x - d.x; if (o === d || !o.alive || hyp3(gx, o.y - d.y, o.z - d.z) > 3) continue; o.vx += (gx < 0 ? -1 : 1) * 14; o.vy += 5; if (o.st === 'dive') { o.st = 'past'; o.cd = K.charge * 0.5; } if (o.seat) ctx.vibrate(o.seat, 80); if (d.seat && o.seat && Math.random() < 0.5) say(pickOf(SAY.shove(d.seat.name, o.seat.name))); }
      stage(d);
    }
    function dive(d) { // off it goes
      d.st = 'dive'; d.cd = K.charge; if (d.seat) ctx.vibrate(d.seat, 30); ctx.vibrate(R.seat, 60);
      ctx.tone({ type: 'sawtooth', f0: 240, f1: 760, dur: 0.42, vol: 0.05 });
    }

    // the way to the bus, for a bot runner: steps left from every spot a body fits, flooded back from the finish once. (It used
    // to feel its way with a few probes, and a ring of parked cars in the garage held it until the bus had gone.)
    const WC = 0.6, WX = 21, WNX = Math.ceil(WX * 2 / WC), WNZ = Math.ceil((LEN + 14) / WC); let way = null;
    const wayI = (x, z) => clamp(Math.floor((x + WX) / WC), 0, WNX - 1) + clamp(Math.floor((9 - z) / WC), 0, WNZ - 1) * WNX;
    function makeWay() {
      way = new Int32Array(WNX * WNZ).fill(-1); const shut = new Uint8Array(WNX * WNZ), q = new Int32Array(WNX * WNZ); let a = 0, b = 0;
      for (let j = 0; j < WNZ; j++) for (let i = 0; i < WNX; i++) { const x = (i + 0.5) * WC - WX, z = 9 - (j + 0.5) * WC; if (Math.abs(x) > secAt(z).w - 0.3 || blockedAt(x, z)) shut[i + j * WNX] = 1; }
      { const j = Math.floor((9 - FIN + 0.6) / WC); for (let i = 0; i < WNX; i++) { const k = i + j * WNX; if (!shut[k] && Math.abs((i + 0.5) * WC - WX) < 6) { way[k] = 0; q[b++] = k; } } }
      while (a < b) { const k = q[a++], i = k % WNX; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, m = k + di + dj * WNX; if (ni < 0 || ni >= WNX || m < 0 || m >= way.length || shut[m] || way[m] >= 0) continue; way[m] = way[k] + 1; q[b++] = m; } }
    }
    const clearTo = (x0, z0, x1, z1) => { const d = Math.sqrt((x1 - x0) ** 2 + (z1 - z0) ** 2), k = Math.ceil(d / 0.4); for (let i = 1; i <= k; i++) if (way[wayI(x0 + (x1 - x0) * i / k, z0 + (z1 - z0) * i / k)] < 0) return false; return true; };
    // the farthest spot down the way that can be walked to in a straight line
    function wayAhead(x, z) {
      let k = wayI(x, z); if (way[k] < 0) { let bk = -1, bd = 1e9; const i0 = k % WNX, j0 = Math.floor(k / WNX); for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const i = i0 + di, j = j0 + dj; if (i < 0 || i >= WNX || j < 0 || j >= WNZ) continue; const m = i + j * WNX; if (way[m] >= 0 && di * di + dj * dj < bd) { bd = di * di + dj * dj; bk = m; } } if (bk < 0) return null; k = bk; }
      let ox = (k % WNX + 0.5) * WC - WX, oz = 9 - (Math.floor(k / WNX) + 0.5) * WC;
      for (let s = 0; s < 22 && way[k] > 0; s++) { const i = k % WNX; let n2 = k; for (const m of [k + WNX, i > 0 ? k - 1 : k, i < WNX - 1 ? k + 1 : k, k - WNX]) if (m >= 0 && m < way.length && way[m] >= 0 && way[m] < way[n2]) { n2 = m; break; } if (n2 === k) break; k = n2; const nx = (k % WNX + 0.5) * WC - WX, nz = 9 - (Math.floor(k / WNX) + 0.5) * WC; if (s > 2 && !clearTo(x, z, nx, nz)) break; ox = nx; oz = nz; }
      return [ox, oz];
    }
    // bots: the runner follows the street, weaves, sprints when buzzed and swats what is in its face
    function runnerBot() {
      if (!way) makeWay();
      const s = secAt(R.z - 6), lim = Math.max(0.6, Math.min(s.w, secAt(R.z).w) - 2);
      if ((R.botT -= 1 / 30) <= 0) { R.botT = 0.8 + Math.random() * 1.2; R.botX = (Math.random() * 2 - 1) * lim * 0.6; }
      const tz = R.z - 9, to = clearTo(R.x, R.z, R.botX, tz) ? [R.botX, tz] : wayAhead(R.x, R.z) || [R.botX, tz]; // weave where the street is open, go round what is in it
      const want = Math.atan2(-(to[0] - R.x), -(to[1] - R.z));
      const inc = D.find(d => d.alive && d.st === 'dive' && d.z - R.z < 6 && d.z > R.z - 1); // one is coming: some it sees in the mirror, some it does not
      if (inc && R.botS !== inc) { R.botS = inc; R.botSw = Math.random() < 0.45; } else if (!inc) R.botS = null;
      const swat = !!inc && R.botSw && inc.z - R.z < 4.6;
      const off = Math.abs(wrap(want - R.h)); return { x: clamp(-wrap(want - R.h) * 2.6, -1, 1), y: off > 1.2 ? 0.15 : off > 0.6 ? 0.6 : 1, a: !!inc || R.stam > 0.5, b: swat };
    }
    // bots: a drone lines up behind the runner, never quite, and dives every few seconds
    function droneBot(d, dt) {
      if ((d.botET -= dt) <= 0) { d.botET = 0.7 + Math.random(); d.botE = (Math.random() * 2 - 1) * 2.4; }
      const dx = R.x + (R.vx || 0) * 0.25 + d.botE - d.x; d.botT -= dt; let go = false;
      if (d.st === 'hang' && d.botT <= 0 && Math.abs(dx) < 1.2 && d.cd <= 0) { d.botT = 4.5 + Math.random() * 3.5; go = true; }
      return { x: clamp(dx * 0.6, -1, 1), y: 0, a: go, b: d.st === 'dive' && Math.abs(d.z - R.z) < 1 && Math.abs(d.x - R.x) > 1.2 && Math.abs(d.x - R.x) < 2.2 };
    }

    function stepRunner(dt) {
      const k = R.seat.bot ? null : ctx.ctl(R.seat); let sx = 0, sy = 0, sprint = false, swat = false;
      if (phase === 'run' && !R.out) { if (k) { sx = k.x; sy = k.y; sprint = k.down(0); swat = k.pressed(1); } else { const b = runnerBot(); sx = b.x; sy = b.y; sprint = b.a; swat = b.b; } }
      R.grace = Math.max(0, R.grace - dt); R.stun = Math.max(0, R.stun - dt); R.swatT = Math.max(0, R.swatT - dt); R.swatCd = Math.max(0, R.swatCd - dt); R.shake = Math.max(0, R.shake - dt * 2.2);
      if (R.stun > 0) { sx *= 0.3; sy *= 0.3; }
      const sprinting = sprint && R.stam > 0.02 && sy > 0.2;
      R.stam = clamp(R.stam + (sprinting ? -dt / 4.2 : dt / 7), 0, 1);
      R.h = wrap(R.h - sx * TURN * (sprinting ? 0.8 : 1) * dt);
      if (sy > 0.3 && Math.abs(sx) < 0.12 && Math.abs(R.h) < 1.2) R.h -= R.h * Math.min(1, dt * 1.6); // let the turn go and the street straightens you out
      if (phase === 'end' && !R.out) R.h += wrap(PI - R.h) * Math.min(1, dt * 2.5); // made it: turn round on the bus step and look at them
      const want = sy > 0 ? sy * (sprinting ? SPRINT : RUN) : sy * BACK; R.spd += (want - R.spd) * Math.min(1, dt * 7);
      const fx = -Math.sin(R.h), fz = -Math.cos(R.h); R.vx = fx * R.spd + R.kx; R.vz = fz * R.spd + R.kz; R.kx *= Math.pow(0.02, dt); R.kz *= Math.pow(0.02, dt);
      R.x += R.vx * dt; R.z += R.vz * dt; pushRunner(R); R.z = Math.min(R.z, 8);
      R.fwd += (clamp(-R.vz, 0, SPRINT) - R.fwd) * Math.min(1, dt * 5); // how fast the street goes by: the drones keep to it
      let up = 0; for (const b of near(R.z)) if (b.kind === 2 && R.x > b.x0 - 0.5 && R.x < b.x1 + 0.5 && R.z > b.z0 - 0.9 && R.z < b.z1 + 0.9) up = b.y1; // a low thing: over it
      R.hop += (up - R.hop) * Math.min(1, dt * (up > R.hop ? 13 : 8)); if (up > 0) R.spd = Math.min(R.spd, RUN);
      if (swat && R.swatCd <= 0 && phase === 'run') { R.swatT = SWAT_T; R.swatCd = SWAT_CD; ctx.tone({ type: 'triangle', f0: 420, f1: 180, dur: 0.14, vol: 0.06 }); }
      if (R.swatT > 0 && phase === 'run') for (const d of D) if (d.alive && d.st !== 'past' && hyp3(d.x - R.x, d.y - 1.3, d.z - R.z) < SWAT_R) crash(d, 'swat'); // the bat goes all the way round
      if (phase === 'run' && R.z <= FIN && Math.abs(R.x) < 7) endRound('esc');
      R.bob += Math.abs(R.spd) * dt * 1.6;
      const ch = R.ch; ch.root.position.set(R.x, R.hop, R.z); ch.root.rotation.y = R.h + PI;
      if (!R.out) { ch.st.move = R.swatT > 0 ? 'swing' : Math.abs(R.spd) > 0.6 ? 'run' : 'stand'; ch.st.swingT = 1 - R.swatT / SWAT_T; ch.st.rate = 7 + Math.abs(R.spd) * 0.9; }
      if (R.ch.st.move === 'tumble') { ch.st.spin = Math.min(PI / 2, ch.st.spin + dt * 5); }
      ch.root.visible = R.grace <= 0 || Math.floor(T * 14) % 2 === 0;
      ch.update(T, dt);
      // the runner's eyes
      const bobY = Math.sin(R.bob * 2) * 0.04 * Math.min(1, Math.abs(R.spd) / 6), sh = R.shake * 0.12;
      runCam.position.set(R.x + (Math.random() - 0.5) * sh, (R.out && R.ch.st.move === 'tumble' ? 0.5 : 1.62) + R.hop + bobY + (Math.random() - 0.5) * sh, R.z);
      R.fall = R.out && R.ch.st.move === 'tumble' ? Math.min(1, (R.fall || 0) + dt * 2.5) : 0;
      runCam.rotation.set(0.07 + (Math.random() - 0.5) * sh * 0.5 + R.fall * 0.5, R.h, -sx * 0.05 + Math.sin(R.bob) * 0.012 + R.fall * 0.5);
      runCam.fov = 78 + (sprinting ? 8 : 0) * 1; runCam.updateProjectionMatrix();
      const sw = R.swatT > 0 ? 1 - R.swatT / SWAT_T : 0, arc = sw < 0.3 ? -sw / 0.3 * 0.6 : -0.6 + (sw - 0.3) / 0.7 * 2.4;
      bat.rotation.set(sw ? arc * 0.7 : Math.sin(R.bob * 2) * 0.04, sw ? arc * 0.9 : 0, sw ? -arc * 0.6 : 0); bat.position.set(0.42 - sw * 0.25, -0.42 + Math.abs(Math.sin(R.bob)) * 0.02, -0.7);
      return sprinting;
    }
    function bump(d) { if (d.bumpT > 0) return; d.bumpT = 0.5; sparks(d.x, d.y, d.z); if (d.seat) { ctx.vibrate(d.seat, 45); ctx.sfx('click', 0.25, 0.7); } }
    // out of box b by the shortest way that is still in the street: sideways, over or under. Never back: the street goes on
    function slip(d, b, w, top, step) {
      let bx = 0, by = 0, bd = 1e9;
      for (const [dx, dy] of [[b.x0 - D_RAD - 0.02 - d.x, 0], [b.x1 + D_RAD + 0.02 - d.x, 0], [0, b.y1 + D_RAD + 0.02 - d.y], [0, b.y0 - D_RAD - 0.02 - d.y]]) {
        const nx = d.x + dx, ny = d.y + dy, l = Math.abs(dx) + Math.abs(dy); if (l >= bd || Math.abs(nx) > w || ny > top || ny < D_RAD) continue;
        const o = hitB(nx, ny, clamp(d.z, b.z0, b.z1)); if (o && o !== b) continue; bx = dx; by = dy; bd = l;
      }
      if (bd > 1e8) return false; const k = Math.min(1, step / bd); d.x += bx * k; d.y += by * k; if (bx && bx * d.vx < 0) d.vx = 0; if (by && by * d.vy < 0) d.vy = 0; return true;
    }
    function stepDrone(d, dt) {
      if (!d.alive) { d.dead -= dt; if (!d.staged && (d.stageT -= dt) <= 0) { launch(d, false, true); d.staged = true; } if (R && d.staged) { d.z = Math.min(R.z + d.back + 1.5, Z_MAX); look(d, dt); } // (it waits where it will come back, keeping up)
        if (d.dead <= 0 && phase === 'run') { launch(d); d.staged = false; } return; }
      const armed = phase === 'run' && tR > HEAD; d.cd = Math.max(0, d.cd - dt); d.bumpT = Math.max(0, d.bumpT - dt);
      let sx = 0, sy = 0, go = false, boom = false;
      if (phase === 'run' || phase === 'intro') { if (d.ai || d.seat.bot) { if (phase === 'run') { const b = droneBot(d, dt); sx = b.x; sy = b.y; go = b.a; boom = b.b; } } else { const k = ctx.ctl(d.seat); sx = k.x; sy = k.y; go = k.pressed(0); boom = k.pressed(1); } }
      const gap = d.z - R.z; if (G.hold === d.i) { if (boom && armed) crash(d, 'boom'); return; } // (a test holds it still)
      d.ask = go ? 0.7 : Math.max(0, d.ask - dt); // (a tap a moment too early is kept until the charge is there)
      if (d.ask > 0 && armed && d.st === 'hang' && d.cd <= 0 && !R.out) { d.ask = 0; dive(d); }
      // sideways and up: the stick. With the stick let go it hovers at its own height; in a dive it goes for the body
      let wx = sx * (d.st === 'dive' ? K.steer : SIDE), wy = sy * LIFT; const idle = Math.abs(sy) < 0.25;
      if (d.st === 'dive') { const t = clamp(gap / DIVE, 0, 0.6), lx = R.x + R.vx * t - d.x; if (Math.abs(lx) < 4) wx += clamp(lx * 2, -K.pull, K.pull); if (idle) wy = clamp((1.15 + R.hop - d.y) * 5, -8, 8); }
      else if (d.st === 'past') wy = clamp((Math.max(3, HOVER + 0.8) - d.y) * 5, -LIFT, LIFT);
      else if (idle) wy = clamp((HOVER + (d.i % 3) * 0.5 - d.y) * 1.6, -3, 3);
      if (d.st === 'hang') for (const o of D) if (o !== d && o.alive && Math.abs(o.z - d.z) < 1.6 && Math.abs(o.y - d.y) < 1.2) { const gx = d.x - o.x; if (Math.abs(gx) < 1.3) wx += (gx < 0 || (gx === 0 && d.i < o.i) ? -1 : 1) * (1.3 - Math.abs(gx)) * 3; } // (not inside each other)
      d.vx += (wx - d.vx) * Math.min(1, dt * 9); d.vy += (wy - d.vy) * Math.min(1, dt * 9);
      // along the street: keep a dozen metres back, close in fast in a dive, fall back after a miss
      let close = d.st === 'dive' ? DIVE : clamp((gap - d.back) * 1.8, -11, 14); if (d.st === 'past' && d.y < 2.75 && d.stuck <= 0 && roomH(d.z) > 3.4) close = 0;
      if (d.st === 'dive' && (gap < -2.2 || R.out)) { d.st = 'past'; d.cd = K.charge; } else if (d.st === 'past' && gap > 5) d.st = 'hang';
      const want = R.fwd + close; d.spd += (want - d.spd) * Math.min(1, dt * 7);
      const N = Math.max(1, Math.ceil(Math.max(Math.abs(d.spd), Math.abs(d.vx), Math.abs(d.vy)) * dt / 0.35)), st = dt / N;
      for (let k = 0; k < N; k++) {
        const w = roomW(d.z), top = roomH(d.z), free = d.stuck > 0.6; // held by something for too long: through it
        d.x += d.vx * st; d.y += d.vy * st;
        if (Math.abs(d.x) > w) { const over = Math.abs(d.x) - w, sg = Math.sign(d.x); d.x -= sg * Math.min(over, 18 * st); if (d.vx * sg > 0) { if (sx * sg > 0.5 && over < 0.4) bump(d); d.vx = 0; } }
        if (d.y > top) { d.y = Math.max(top, d.y - 14 * st); d.vy = Math.min(0, d.vy); } if (d.y < 0.6) { d.y = 0.6; d.vy = Math.max(0, d.vy); }
        const nz = clamp(d.z - d.spd * st, FIN - 3, Z_MAX); let b = free ? null : hitB(d.x, d.y, nz);
        if (b) { bump(d); slip(d, b, w, top, 16 * st); b = hitB(d.x, d.y, nz); }
        if (b) d.stuck += st; else { d.z = nz; if (!free || !hitB(d.x, d.y, d.z)) d.stuck = 0; const a = d.spd > 0 && !free && (hitB(d.x, d.y, d.z - 2.6) || hitB(d.x, d.y, d.z - 5) || hitB(d.x, d.y, d.z - 7.4)); if (a && !(d.st === 'dive' && d.z - R.z < 3)) slip(d, a, w, top, 9 * st); } // (and it leans out of the way of what is coming)
        if (!R.out && armed && d.st !== 'past' && hyp3(R.x - d.x, 1.1 + R.hop - d.y, R.z - d.z) < HIT) { if (R.grace > 0) { d.st = 'past'; d.cd = K.charge * 0.6; break; } crash(d, 'hit'); return; } // (a runner who was just hit is let be: it flies on over)
      }
      look(d, dt);
      if (boom && armed) crash(d, 'boom');
    }
    // its eyes stay on the runner, with a little lean and no more (a picture that rolls about makes people sick)
    function look(d, dt) {
      const gap = d.z - R.z, on = gap > 1 && d.st !== 'past', far = Math.max(7, gap), a = Math.min(1, dt * 5);
      d.h += ((on ? clamp(Math.atan2(-(R.x - d.x), far), -0.55, 0.55) : 0) - d.h) * a; d.p += ((on ? clamp(Math.atan2(1.5 - d.y, far), -0.5, 0.1) : -0.22) - d.p) * a;
      d.roll += (clamp(-d.vx * 0.016, -0.14, 0.14) - d.roll) * a;
    }

    // ================= drawing: each view gets its own rectangle =================
    const ndc = new THREE.Vector3();
    // the drones as one pair of eyes sees them: not itself, and one right in front of its nose shrinks away (six share a
    // street, and a neighbour filled a small picture)
    function putDrones(eye) {
      D.forEach((d, i) => {
        const k = !d.alive || d === eye ? 0 : eye === R ? 1 : clamp((hyp3(d.x - eye.x, d.y - eye.y, d.z - eye.z) - 2.6) / 2.4, 0, 1);
        if (!k) { droneIM.setMatrixAt(i, ZERO); glowIM.setMatrixAt(i, ZERO); return; }
        _e.set(d.p, d.h, d.roll); _q.setFromEuler(_e); _m.compose(_p.set(d.x, d.y + Math.sin(T * 9 + i) * 0.03, d.z), _q, _s.set(k, k, k)); droneIM.setMatrixAt(i, _m);
        const g = k * (d.st === 'dive' ? 1.25 : 0.8) * (1 + Math.sin(T * 12 + i) * 0.14); _m.makeScale(g, g, g).setPosition(d.x, d.y, d.z); glowIM.setMatrixAt(i, _m);
      });
      droneIM.instanceMatrix.needsUpdate = glowIM.instanceMatrix.needsUpdate = true;
    }
    function drawViews(r) {
      const ac = r.autoClear, ar = r.info.autoReset, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.autoClear = false; r.info.autoReset = false; r.setScissorTest(true); r.setClearColor(FOG, 1);
      world.updateMatrixWorld(); world.matrixWorldAutoUpdate = false; // once for all the views
      for (const v of views) {
        const [x, y, w, h] = v.rect, gap = 2; r.setViewport(x + gap, H - y - h + gap, w - gap * 2, h - gap * 2); r.setScissor(x + gap, H - y - h + gap, w - gap * 2, h - gap * 2);
        const me = v.who === R ? -1 : D.indexOf(v.who); putDrones(v.who);
        r.clear(); r.render(world, v.cam);
        if (me < 0) { // the runner's mirror: the whole world turned over left to right for one small picture, so left is left
          const mw = (w - gap * 2) * MIR[2], mh = (h - gap * 2) * MIR[3], mx = x + gap + (w - gap * 2) * MIR[0], my = y + gap + (h - gap * 2) * MIR[1];
          r.setViewport(mx, H - my - mh, mw, mh); r.setScissor(mx, H - my - mh, mw, mh);
          world.scale.x = -1; world.updateMatrixWorld(true); mirCam.position.set(-R.x, 2.5 + R.hop, R.z); mirCam.rotation.set(-0.06, PI - R.h, 0);
          r.clear(); r.render(world, mirCam); world.scale.x = 1; world.updateMatrixWorld(true);
        }
      }
      world.matrixWorldAutoUpdate = true;
      r.setScissorTest(false); r.setViewport(0, 0, W, H); r.autoClear = ac; r.info.autoReset = ar; r.setClearColor(cc, ca);
    }
    scene.onAfterRender = r => { try { drawViews(r); } catch (e) { console.warn('[buzzkill] draw', e); } };

    function mark(v, el, on, x, y, z) { // a marker of the HUD on a spot in the world, kept inside its picture
      el.style.display = on ? '' : 'none'; if (!on) return; ndc.set(x, y, z).project(v.cam);
      el.style.left = ((clamp(ndc.x, -0.93, 0.93) * 0.5 + 0.5) * 100).toFixed(1) + '%'; el.style.top = ((0.5 - clamp(ndc.y, -0.88, 0.88) * 0.5) * 100).toFixed(1) + '%';
    }
    function stepViews(sprinting) {
      for (const v of views) {
        const who = v.who;
        if (who !== R) { // a drone's eyes, and its OSD
          const d = who; v.cam.position.set(d.x, d.y, d.z); v.cam.rotation.set(d.p + 0.04, d.h, d.roll);
          v.cam.fov += ((d.st === 'dive' ? 76 : 64) - v.cam.fov) * 0.12; v.cam.updateProjectionMatrix();
          if (!d.alive) continue; v.cam.updateMatrixWorld(); // the diamond is the runner; the ring is where a dive would end up, and it turns green on them
          const gap = d.z - R.z, on = gap > 0.5; v.lock = on && d.st !== 'past' && !R.out && Math.abs(d.x + d.vx * 0.2 - R.x) < 1.2;
          mark(v, v.q.tgt, on, R.x, 1.15 + R.hop, R.z); mark(v, v.q.xh, on && d.st !== 'past', d.x + d.vx * 0.2, 1.15, R.z);
          v.q.xh.classList.toggle('lock', v.lock && d.cd <= 0); v.q.xh.classList.toggle('wait', d.cd > 0 && d.st === 'hang'); v.q.msg.classList.toggle('soft', d.cd > 0); v.q.tgt.classList.toggle('close', d.st === 'dive');
        }
      }
      if ((uiT -= 1 / 30) > 0) return; uiT = 0.08;
      const set = (v, k, val, prop = 'textContent') => { if (v.txt[k] !== val) { v.txt[k] = val; v.q[k][prop] = val; } };
      for (const v of views) {
        const who = v.who;
        if (who === R) {
          set(v, 'hearts', '♥'.repeat(Math.max(0, R.hearts)) + '<i>' + '♥'.repeat(Math.max(0, R.maxH - R.hearts)) + '</i>', 'innerHTML');
          v.q.stam.firstChild.style.transform = `scaleX(${R.stam.toFixed(3)})`; v.q.stam.classList.toggle('on', sprinting);
          const s = secAt(R.z); if (s.name !== R.sec) { R.sec = s.name; v.q.sec.textContent = s.name; v.q.sec.classList.remove('pop'); void v.q.sec.offsetWidth; v.q.sec.classList.add('pop'); }
          // drones on their way in: chevrons round the middle of the screen, pointing where they come from (the mirror shows the rest)
          let k = 0; const live = D.filter(d => d.alive && phase === 'run' && (d.st === 'dive' || d.z < R.z + 4)).map(d => ({ d, dist: hyp3(d.x - R.x, d.y - 1.6, d.z - R.z) })).filter(o => o.dist < 30).sort((a, b) => a.dist - b.dist).slice(0, 6);
          for (const o of live) {
            let a = v.warn[k]; if (!a) { a = document.createElement('div'); a.className = 'chev'; v.q.warn.appendChild(a); v.warn[k] = a; } k++;
            const rel = wrap(Math.atan2(-(o.d.x - R.x), -(o.d.z - R.z)) - R.h), up = o.d.y > 4 ? 1 : 0, ang = -rel; // 0 = straight ahead (top)
            const rad = 34, cx = 50 + Math.sin(ang) * rad * 0.62, cy = 50 - Math.cos(ang) * rad;
            a.style.left = cx + '%'; a.style.top = cy + '%'; a.style.transform = `translate(-50%,-50%) rotate(${ang}rad) scale(${(0.7 + (30 - o.dist) / 30 * 0.9).toFixed(2)})`;
            a.style.setProperty('--pc', o.d.seat ? ctx.color(o.d.seat) : '#ccc'); a.style.opacity = (0.35 + (30 - o.dist) / 30 * 0.65).toFixed(2); a.classList.toggle('hot', o.d.st === 'dive'); a.classList.toggle('up', !!up); a.style.display = '';
          }
          for (; k < v.warn.length; k++) v.warn[k].style.display = 'none';
          set(v, 'msg', phase === 'intro' ? '' : phase === 'run' && tR < HEAD ? `RUN! DRONES ARM IN ${Math.ceil(HEAD - tR)}` : '');
          v.p.classList.toggle('danger', live.some(o => o.d.st === 'dive')); v.p.classList.toggle('sprint', sprinting); v.p.classList.toggle('last', R.hearts === 1 && phase === 'run');
        } else {
          const d = who, dist = hyp3(R.x - d.x, 1.1 - d.y, R.z - d.z);
          v.p.classList.toggle('dead', !d.alive); v.p.classList.toggle('boost', d.alive && d.st === 'dive');
          if (!d.alive) { v.q.static.style.opacity = d.staged ? (0.3 + 0.3 * clamp(d.dead / (d.dead0 || 1), 0, 1)).toFixed(2) : '1'; set(v, 'static', `<b>${d.cause === 'swat' ? 'SWATTED' : d.got ? 'TARGET HIT' : 'BOOM'}</b><small>BACK IN ${Math.max(0, d.dead).toFixed(1)}</small>`, 'innerHTML'); continue; }
          set(v, 'tr', `${Math.round(dist)} m`);
          set(v, 'bl', `ALT ${Math.max(0, d.y).toFixed(0)}m · ${Math.round(Math.abs(d.spd) * 3.6)} km/h`);
          set(v, 'msg', phase === 'intro' || (phase === 'run' && tR < HEAD) ? `ARMING ${Math.max(1, Math.ceil((phase === 'intro' ? pt + HEAD : HEAD - tR)))}` : phase !== 'run' ? '' : d.st === 'past' ? 'MISSED' : d.st === 'dive' ? '' : d.cd > 0 ? 'CHARGING' : v.lock && R.grace < 0.8 ? 'DIVE!' : '');
        }
      }
      // the top bar
      const left = Math.max(0, LIMIT - tR), ls = Math.ceil(left); el.clock.textContent = `${Math.floor(ls / 60)}:${String(ls % 60).padStart(2, '0')}`; el.clockBox.classList.toggle('hot', left < 15 && phase === 'run');
      const sp = el.track.querySelector('span'); if (sp && R) sp.style.left = (clamp(-R.z / LEN, 0, 1) * 100).toFixed(1) + '%';
      drawMap();
    }

    // ----- the drone buzz: a quiet hum behind the runner, louder and higher as one dives in -----
    let rumT = 0;
    function buzz(dt) {
      if ((buzzT -= dt) > 0 || phase !== 'run' || !R) return; buzzT = 0.1;
      let in1 = 99; for (const d of D) if (d.alive) { const k = hyp3(d.x - R.x, d.y - 1.6, d.z - R.z); if (d.st === 'dive') in1 = Math.min(in1, k); }
      if ((rumT -= 0.1) <= 0 && in1 < 14) { rumT = 0.2; ctx.vibrate(R.seat, 25); } // the runner's phone buzzes while a drone dives in
      const k = Math.max(0, 18 - in1); ctx.tone({ type: 'sawtooth', f0: 170 + k * 20, f1: 150 + k * 19, dur: 0.09, vol: 0.004 + k / 18 * 0.026 });
    }

    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) { } if ((bigT -= dt) <= 0) el.big.classList.remove('pop');
      if (phase === 'intro' && round >= 0) { const c = Math.ceil(pt); if (c !== cdLast && c <= 3 && c >= 1 && pt < 3.05) { cdLast = c; big(String(c), '', 0.9); ctx.tone({ type: 'square', f0: 440, f1: 440, dur: 0.12, vol: 0.07 }); } }
      if (phase === 'intro' && pt <= 0) { phase = 'run'; tR = 0; ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.25, vol: 0.1 }); big('RUN!', '', 1); }
      else if (phase === 'end' && pt <= 0) { if (round + 1 >= ROUNDS) { finish(); return; } startRound(); }
      if (phase === 'run') { tR += dt; if (tR >= LIMIT) endRound('late'); }
      const sprinting = stepRunner(dt);
      for (const d of D) stepDrone(d, dt);
      stepFx(dt); buzz(dt); stepTraffic(dt); stepFolk();
      if (phase === 'run' && !stretch && R.z < FIN + 55) { stretch = true; say('LAST STRETCH: THE BUS IS RIGHT THERE', true); for (let k = 0; k < 2; k++) ctx.tone({ type: 'square', f0: 330, f1: 330, dur: 0.28, vol: 0.08, at: k * 0.36 }); }
      if (phase === 'run' && R.hearts === 1 && (beatT -= dt) <= 0) { beatT = 0.75; ctx.tone({ type: 'sine', f0: 70, f1: 45, dur: 0.12, vol: 0.25 }); ctx.tone({ type: 'sine', f0: 65, f1: 42, dur: 0.12, vol: 0.18, at: 0.17 }); }
      // shadows under the drones and the runner
      let bi = 0; for (const d of D) { if (!d.alive) continue; const s = clamp(1.2 - d.y * 0.04, 0.35, 1.1); _m.makeScale(s, 1, s).setPosition(d.x, 0.04, d.z); blobs.setMatrixAt(bi++, _m); }
      _m.makeScale(0.7, 1, 0.7).setPosition(R.x, 0.04, R.z); blobs.setMatrixAt(bi++, _m); blobs.count = bi; blobs.instanceMatrix.needsUpdate = true;
      stepViews(sprinting);
    };
    G.resize = (w, h) => { W = w; H = h; place(); };
    G.onQuality = () => { };
    G.dispose = () => {
      scene.onAfterRender = () => { };
      if (R) R.ch.dispose(); if (batMesh) batMesh.geometry.dispose();
      for (const m of meshes) world.remove(m);
      for (const o of own) o.dispose && o.dispose();
      meshes.length = own.length = 0; // (the joined town too: the same reason as the pieces)
      renderer.setScissorTest(false);
    };
    // ----- test hooks -----
    Object.defineProperties(G, Object.getOwnPropertyDescriptors({
      scene, camera, world, boxes, SECS, FIN, K,
      get R() { return R; }, get D() { return D; }, get phase() { return phase; }, get round() { return round; }, get rounds() { return ROUNDS; }, get views() { return views; }, get tR() { return tR; }, score,
      place(x, z, h = 0) { R.x = x; R.z = z; R.h = h; R.kx = R.kz = 0; }, // the runner
      putDrone(i, x, y, z, st = 'hang') { const d = D[i]; Object.assign(d, { x, y, z, st, vx: 0, vy: 0, h: 0, p: 0, alive: true, dead: 0, cd: 0, stuck: 0, spd: R.fwd }); }, // a drone
      arm() { if (phase === 'run') tR = Math.max(tR, HEAD + 0.01); },
      grace(v) { R.grace = v; }, wayFrom(x, z) { if (!way) makeWay(); return way[wayI(x, z)]; }, inBox, secAt,
    }));
    stepFolk(); folkIMs.forEach(im => im.computeBoundingSphere());
    startRound();
    return G;
  },
};
