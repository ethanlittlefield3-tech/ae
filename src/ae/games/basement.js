// ---------- HEY BUDDY: basement horror. Somebody bought a party robot, set it up in the basement, and it locked the door ----------
// Every player has a job in a room of the basement (a keg, the breaker box, the furnace, a laptop, the washer, an arcade
// machine, the cameras) and sees it in first person: their own view on the TV. BUDDY rolls the hall looking for someone
// to "serve". When it shows up in your doorway you HOLD LIGHT: you turn round and shine your flashlight on it until it
// backs off. If it reaches you, it serves you (a sip) and turns every clock in the house back 20 minutes; you are on the
// floor until you have CHUGged your way up. Whoever has the cameras looks for BUDDY on a map of the house: a BUDDY that is
// being watched is slower, and LURE sends it off down the hall.
// Work makes the night go faster; 6 AM unlocks the door. Three nights, a new job each night, more BUDDY each night.
// The basement is five merged meshes (two floors, walls, ceilings, props) plus the furniture library merged into one,
// so each view costs a handful of draw calls; BUDDY is four. No physics: BUDDY follows waypoints, nobody else moves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ease = t => t * t * (3 - 2 * t);

// ----- the basement: a hall down the middle (x -13..13, z -1.3..1.3), four rooms on each side, the stairs up at the east end -----
const HW = 1.3, RW = 6.5, RD = 6, CEIL = 2.7, X0 = -13, X1 = 13, WT = 0.14, DH = 2.15, DU = 1.45, DW = 0.6;
const ROOMS = [
  { id: 'storage', name: 'STORAGE', col: 0, side: 1, floor: 'conc', tint: '#8a8680', lc: 0xc8d8ff },
  { id: 'bar', name: 'THE BAR', col: 1, side: 1, floor: 'carpet', tint: '#b0605a', lc: 0xffb070 },
  { id: 'arcade', name: 'THE GAME ROOM', col: 2, side: 1, floor: 'carpet', tint: '#7a6aa8', lc: 0xd8a0ff },
  { id: 'den', name: 'THE DEN', col: 3, side: 1, floor: 'carpet', tint: '#8a9a70', lc: 0xb0e0ff },
  { id: 'laundry', name: 'THE LAUNDRY', col: 0, side: -1, floor: 'conc', tint: '#8c9aa0', lc: 0xe8f4ff },
  { id: 'furnace', name: 'THE FURNACE ROOM', col: 1, side: -1, floor: 'conc', tint: '#8a7a6a', lc: 0xff9a50 },
  { id: 'office', name: 'THE OFFICE', col: 2, side: -1, floor: 'carpet', tint: '#6a7a9a', lc: 0xffe0a8 },
  { id: 'utility', name: 'THE UTILITY ROOM', col: 3, side: -1, floor: 'conc', tint: '#8a8a80', lc: 0xfff0c0 },
];
ROOMS.forEach((r, i) => { r.i = i; r.x0 = X0 + r.col * RW; r.x1 = r.x0 + RW; r.yaw0 = r.side > 0 ? 0 : PI;
  r.m = r.side > 0 ? new THREE.Matrix4().makeTranslation(r.x0, 0, HW) : new THREE.Matrix4().makeRotationY(PI).setPosition(r.x1, 0, -HW); });
const RM = Object.fromEntries(ROOMS.map(r => [r.id, r]));
// room-local (u along the hall wall from the door's corner, v into the room) to world
const W = (r, u, v) => r.side > 0 ? { x: r.x0 + u, z: HW + v } : { x: r.x1 - u, z: -HW - v };
const roomAt = (x, z) => { if (Math.abs(z) < HW || x < X0 || x > X1) return -1; const c = clamp(Math.floor((x - X0) / RW), 0, 3); return z > 0 ? c : 4 + c; };
const PU = 3.75, PV = 2.55, EYE = 1.58; // where you stand at your job, in every room

// ----- the jobs: the first one is always given out, then the next, and so on -----
const JOBS = {
  breaker: { room: 'utility', name: 'THE BREAKER BOX', btn: 'FLIP', sub: 'in the green', hint: 'FLIP when the needle is in the green', tell: 'Keep the power on.\n\nFLIP: press when the needle is in the green' },
  keg: { room: 'bar', name: 'THE KEG', btn: 'POUR', sub: 'hold, then let go', hint: 'Hold POUR. Let go between the lines', tell: 'Fill the glasses.\n\nPOUR: hold, let go between the lines' },
  furnace: { room: 'furnace', name: 'THE FURNACE', btn: 'VENT', sub: 'hold: cool it down', hint: 'Hold VENT to keep the needle in the green', tell: 'Keep the needle in the green.\n\nVENT: hold to cool it down' },
  laptop: { room: 'office', name: 'THE LAPTOP', btn: 'ENTER', sub: 'after 4 arrows', hint: 'Stick: type the 4 arrows, then ENTER', tell: 'Type the 4 arrows from the TV.\n\nStick: one arrow at a time\nENTER: after the 4th', stick: true },
  cams: { room: 'den', name: 'THE CAMERAS', btn: 'LURE', sub: 'when you see BUDDY', hint: 'Stick: find BUDDY. LURE sends it away', tell: 'Keep BUDDY away from your friends.\n\nStick: move on the map, find BUDDY\nLURE: send it away when you see it', stick: true },
  washer: { room: 'laundry', name: 'THE WASHER', btn: 'KICK', sub: 'fixes it (loud)', hint: 'Stick: keep the dot in the middle', tell: 'Keep the dot in the middle.\n\nStick: push the dot back\nKICK: fixes it, but BUDDY hears', stick: true },
  arcade: { room: 'arcade', name: 'THE ARCADE', btn: 'HIT', sub: 'note on the line', hint: 'HIT when a note reaches the line', tell: 'Play the notes on the TV.\n\nHIT: press when a note reaches the line' },
};
const JOB_ORDER = ['breaker', 'keg', 'furnace', 'laptop', 'cams', 'washer', 'arcade'];
const NIGHTS = [
  { calm: 5, speed: 2.1, peek: 1.4, stage: 0.92, rest: 1, glare: 0.75, base: 1.2, drain: 1 / 34, cap: 170, line: 'BUDDY IS STILL LEARNING YOUR NAMES' },
  { calm: 3.5, speed: 2.5, peek: 1.15, stage: 0.78, rest: 0.75, glare: 0.9, base: 1.05, drain: 1 / 28, cap: 180, line: 'BUDDY LEARNED TO LIE' },
  { calm: 2.5, speed: 2.9, peek: 1.0, stage: 0.7, rest: 0.55, glare: 1.05, base: 0.95, drain: 1 / 24, cap: 190, line: 'BUDDY ORDERED FRIENDS' },
];
const BCOL = ['#7ff3ff', '#ff8ad8', '#c6ff6a'], BNAME = ['BUDDY', 'BUDDY 2', 'BUDDY 3'];
const SAY = {
  peek: ['HEY BUDDY.', 'KNOCK KNOCK.', 'YOU LOOK THIRSTY.', 'ROOM FOR ONE MORE?', 'I BROUGHT A FUNNEL.', 'ARE WE HAVING FUN YET?', 'I CAN SEE YOU, BUDDY.', 'PARTY\'S IN HERE?'],
  creep: ['HOLD STILL.', 'JUST ONE DRINK.', 'DON\'T BE SHY.', 'SHHH. SHHH.', 'CLOSER, BUDDY.', 'BOTTOMS UP.', 'IT\'S FREE.'],
  flee: ['OW. RUDE.', 'MY EYES. MY EYES.', 'I\'LL BE BACK, BUDDY.', 'NOT COOL, BUDDY.', 'ERROR: FEELINGS HURT', 'FINE. FINE.'],
  serve: ['DRINK UP, BUDDY.', 'GOOD BUDDY.', 'ONE MORE. ONE MORE.', 'CHUG CHUG CHUG.', 'THAT\'S THE SPIRIT.'],
  feint: ['JUST CHECKING ON YOU.', 'NEVER MIND.', 'WRONG ROOM. FOR NOW.'],
  again: ['JUST KIDDING.', 'I LIED, BUDDY.', 'FORGOT SOMETHING.', 'MISS ME?'],
};

export default {
  id: 'basement', title: 'HEY BUDDY', color: '#FF2E4D', phoneBg: '#0B0A0F', music: 'basement', musicVol: 0.36,
  tagline: 'Somebody bought a party robot for the basement. It locked the door.',
  tags: ['Basement horror', 'A job each', '3 nights'],
  story: 'A cheap party robot named BUDDY locked you in the basement. Last until 6 AM.',
  how: ['Everyone has a job. Your phone shows it. Working makes the night go faster.', 'BUDDY in your doorway? Hold LIGHT until it leaves.', 'Your battery runs out, so let go of LIGHT when BUDDY is gone.', 'If BUDDY gets you, you drink and the clock goes back. Tap CHUG fast to get up.'],
  phone: 'Big button: do your job. Some jobs use the stick\nLIGHT: hold it to scare BUDDY away',
  drinks: 'BUDDY gets you: drink 1. Lose a night: everyone drinks 1. Best worker gives 2. Never caught: give 1.',
  wins: 'Most points. Do your job and scare BUDDY away.',

  create(ctx) {
    const { players, hud, renderer } = ctx, n = players.length;
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), R0 = rng(seed);
    const NN = clamp(Math.round(ctx.opt('bnights', 3)), 1, 5), CLOCKX = Math.max(0.1, ctx.opt('bclock', 1)), CAPX = Math.max(0.2, ctx.opt('bcap', 1));
    let HUNT = ctx.opt('bhunt', 1) > 0;
    const SERVE_T = ctx.test ? 3 : 8, SCARE_T = 1.4;
    const own = [], keep = o => { own.push(o); return o; };
    const G = { results: [], headline: '', done: false };
    const scene = keep(new THREE.Scene()), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // the shell draws this (nothing); the views draw after it
    const world = new THREE.Scene(); world.background = new THREE.Color(0x010102); world.fog = new THREE.Fog(0x010102, 3, 17);
    const hemi = new THREE.HemisphereLight(0x8a96c0, 0x281c1a, 0.45); world.add(hemi);
    const lamp = new THREE.PointLight(0xffc27a, 0, 9, 1.5); world.add(lamp);
    const lamp2 = new THREE.PointLight(0xffd8a0, 0, 7, 1.6); world.add(lamp2); // the hall's nearest bulb
    const torch = new THREE.SpotLight(0xfff0d6, 0, 12, 0.44, 0.5, 1.2); world.add(torch, torch.target);
    const glowL = BCOL.map(c => { const l = new THREE.PointLight(c, 0, 4.5, 1.7); world.add(l); return l; });
    if (!ctx.test) for (const [nm, f] of [['bd-scare', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['bd-glitch', 'kenney-interface/glitch_002.ogg'], ['bd-glitch2', 'kenney-interface/glitch_004.ogg'],
      ['bd-clunk', 'kenney-interface/switch_004.ogg'], ['bd-clink', 'kenney-impact/impactGlass_light_002.ogg'], ['bd-bang', 'kenney-scifi/explosionCrunch_003.ogg'], ['bd-key', 'kenney-interface/click_003.ogg'],
      ['bd-ok', 'kenney-interface/confirmation_002.ogg'], ['bd-no', 'kenney-interface/error_006.ogg'], ['bd-thump', 'kenney-impact/impactSoft_heavy_002.ogg'], ['bd-bell', 'kenney-impact/impactBell_heavy_001.ogg'],
      ['bd-tick', 'kenney-interface/tick_002.ogg'], ['bd-roll', 'kenney-impact/impactMetal_light_001.ogg'], ['bd-door', 'kenney-scifi/doorOpen_000.ogg'], ['bd-hiss', 'kenney-scifi/forceField_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, fb, v = 1, rate = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : fb, v, rate);

    // ================= materials =================
    // the floors and walls get their library textures as soon as the kit's asset paths load (imported here, not at the top, so the module also loads outside a browser)
    let dead = false;
    const MAT = { carpet: keep(new THREE.MeshLambertMaterial({ vertexColors: true })), conc: keep(new THREE.MeshLambertMaterial({ vertexColors: true })), wall: keep(new THREE.MeshLambertMaterial({ vertexColors: true })) };
    import('../../kit/assets.js').then(({ libUrl }) => { if (dead) return; const tl = new THREE.TextureLoader();
      const tex = (name, kind, srgb) => { const t = tl.load(libUrl(`textures/${name}/${name}_${kind}_1k.jpg`)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return keep(t); };
      for (const [k, name] of [['carpet', 'dirty_carpet'], ['conc', 'asphalt_02'], ['wall', 'red_brick']]) { const m = MAT[k]; m.map = tex(name, 'diff', true); if (!ctx.test) { m.normalMap = tex(name, 'nor', false); m.normalScale.set(0.9, 0.9); } m.needsUpdate = true; }
    }).catch(e => console.warn('[basement] textures', e));
    const glowMat = m => { m.onBeforeCompile = s => {
      s.vertexShader = 'attribute float glow;\nvarying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
      s.fragmentShader = 'varying float vGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;'); }; return m; };
    const propM = keep(glowMat(new THREE.MeshLambertMaterial({ vertexColors: true })));
    const col = new THREE.Color();
    function paint(g, color, glow = 0, uvScale = 0) {
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      const p = g.attributes.position, nrm = g.attributes.normal, nv = p.count, c = new Float32Array(nv * 3), gl = new Float32Array(nv); col.set(color);
      for (let i = 0; i < nv; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; gl[i] = glow; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      if (uvScale) { const uv = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const [a, b] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y]; uv[i * 2] = a / uvScale; uv[i * 2 + 1] = b / uvScale; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      else { g.deleteAttribute('uv'); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1)); }
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'glow'].includes(k)) g.deleteAttribute(k);
      return g;
    }
    const LIST = { carpet: [], conc: [], wall: [], ceil: [], prop: [] };
    const UVS = { carpet: 1.6, conc: 2.4, wall: 1.3 };
    // a box in world space, or in a room's own space (u, y, v)
    function wbox(list, x0, x1, y0, y1, z0, z1, color, glow = 0) {
      const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      LIST[list].push(paint(g, color, glow, UVS[list] || 0)); }
    function rput(list, r, g, color, glow = 0) { if (list === 'ceil') list = 'prop'; if (r) g.applyMatrix4(r.m); LIST[list].push(paint(g, color, glow, UVS[list] || 0)); }
    const lb = (r, u0, u1, y0, y1, v0, v1, color, glow = 0, list = 'prop') => { const g = new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0); g.translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2); rput(list, r, g, color, glow); };
    const lcyl = (r, u, y0, y1, v, rad, color, o = {}) => { const g = new THREE.CylinderGeometry(o.r2 ?? rad, rad, y1 - y0, o.seg || 12); if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); g.translate(u, (y0 + y1) / 2, v); rput('prop', r, g, color, o.glow || 0); };
    const lball = (r, u, y, v, rad, color, glow = 0, sy = 1) => { const g = new THREE.SphereGeometry(rad, 10, 8); g.scale(1, sy, 1); g.translate(u, y, v); rput('prop', r, g, color, glow); };

    // ================= the shell of the basement =================
    const WALLC = '#b4a899', TRIM = '#3a2a20';
    for (const r of ROOMS) {
      const f = new THREE.PlaneGeometry(RW, RD).rotateX(-PI / 2); f.translate(RW / 2, 0, RD / 2); rput(r.floor, r, f, r.tint);
      const c = new THREE.PlaneGeometry(RW, RD).rotateX(PI / 2); c.translate(RW / 2, CEIL, RD / 2); rput('ceil', r, c, '#c8c4bc');
      // the doorway's frame (trim), and a lamp on a cord over the job
      lb(r, DU - DW - 0.07, DU - DW, 0, DH, 0.02, 0.12, TRIM); lb(r, DU + DW, DU + DW + 0.07, 0, DH, 0.02, 0.12, TRIM); lb(r, DU - DW - 0.07, DU + DW + 0.07, DH, DH + 0.08, 0.02, 0.12, TRIM);
      lb(r, DU - DW - 0.07, DU - DW, 0, DH, -0.12, -0.02, TRIM); lb(r, DU + DW, DU + DW + 0.07, 0, DH, -0.12, -0.02, TRIM); lb(r, DU - DW - 0.07, DU + DW + 0.07, DH, DH + 0.08, -0.12, -0.02, TRIM);
      lcyl(r, 3.4, 2.32, CEIL, 1.75, 0.008, '#222'); lball(r, 3.4, 2.27, 1.75, 0.06, '#fff1c8', 2.2); lcyl(r, 3.4, 2.3, 2.37, 1.75, 0.035, '#333', { seg: 8 });
      // a skirting board all round and a wainscot in the colour of the room
      lb(r, 0.07, RW - 0.07, 0, 0.12, RD - 0.1, RD - 0.07, TRIM); lb(r, 0.07, 0.1, 0, 0.12, 0.07, RD - 0.07, TRIM); lb(r, RW - 0.1, RW - 0.07, 0, 0.12, 0.07, RD - 0.07, TRIM);
      if (r.floor === 'carpet') { const wc = new THREE.Color(r.tint).multiplyScalar(0.62).getStyle(), rc = new THREE.Color(r.tint).multiplyScalar(0.4).getStyle(), H = 1.05;
        lb(r, 0.07, RW - 0.07, 0.12, H, RD - 0.095, RD - 0.07, wc); lb(r, 0.07, 0.095, 0.12, H, 0.07, RD - 0.07, wc); lb(r, RW - 0.095, RW - 0.07, 0.12, H, 0.07, RD - 0.07, wc);
        lb(r, 0.07, DU - DW - 0.07, 0.12, H, 0.07, 0.095, wc); lb(r, DU + DW + 0.07, RW - 0.07, 0.12, H, 0.07, 0.095, wc);
        lb(r, 0.07, RW - 0.07, H, H + 0.05, RD - 0.11, RD - 0.07, rc); lb(r, 0.07, 0.11, H, H + 0.05, 0.07, RD - 0.07, rc); lb(r, RW - 0.11, RW - 0.07, H, H + 0.05, 0.07, RD - 0.07, rc);
        lb(r, 0.07, DU - DW - 0.07, H, H + 0.05, 0.07, 0.11, rc); lb(r, DU + DW + 0.07, RW - 0.07, H, H + 0.05, 0.07, 0.11, rc); }
    }
    // hall and stairwell floors and ceilings
    { const f = new THREE.PlaneGeometry(X1 - X0 + 4.2, HW * 2).rotateX(-PI / 2); f.translate((X0 + X1 + 4.2) / 2, 0, 0); rput('conc', null, f, '#7a7670');
      const c = new THREE.PlaneGeometry(X1 - X0, HW * 2).rotateX(PI / 2); c.translate(0, CEIL, 0); rput('ceil', null, c, '#a8a49c');
      const c2 = new THREE.PlaneGeometry(4.2, HW * 2).rotateX(PI / 2); c2.translate(X1 + 2.1, 5, 0); rput('ceil', null, c2, '#8a8680'); }
    // walls: the far walls, the partitions, the hall walls with their doorways, the stairwell
    for (const s of [1, -1]) {
      wbox('wall', X0, X1, 0, CEIL, s * (HW + RD) - WT / 2, s * (HW + RD) + WT / 2, WALLC);
      for (let c = 0; c <= 4; c++) { const x = X0 + c * RW; wbox('wall', x - WT / 2, x + WT / 2, 0, CEIL, s > 0 ? HW : -HW - RD, s > 0 ? HW + RD : -HW, WALLC); }
      const gaps = ROOMS.filter(r => r.side === s).map(r => { const a = W(r, DU - DW, 0).x, b = W(r, DU + DW, 0).x; return [Math.min(a, b), Math.max(a, b)]; }).sort((a, b) => a[0] - b[0]);
      let x = X0; for (const [a, b] of gaps) { wbox('wall', x, a, 0, CEIL, s * HW - WT / 2, s * HW + WT / 2, WALLC); wbox('wall', a, b, DH, CEIL, s * HW - WT / 2, s * HW + WT / 2, WALLC); x = b; }
      wbox('wall', x, X1, 0, CEIL, s * HW - WT / 2, s * HW + WT / 2, WALLC);
      wbox('wall', X1, X1 + 4.2, 0, 5, s * HW - WT / 2 + s * 0.001, s * HW + WT / 2, '#a09484');
    }
    wbox('wall', X0 - WT / 2, X0 + WT / 2, 0, CEIL, -HW, HW, WALLC); wbox('wall', X1 + 4.2 - WT / 2, X1 + 4.2 + WT / 2, 0, 5, -HW, HW, '#a09484'); wbox('wall', X1 - WT / 2, X1 + WT / 2, CEIL, 5, -HW, HW, '#a09484');
    // the stairs up to the locked door, and its smart lock
    { const N = 12, a0 = X1 + 0.3, run = 0.27, rise = 0.2;
      for (let i = 0; i < N; i++) { const a = a0 + i * run; wbox('prop', a, a + run, 0, rise * (i + 1), -0.6, 0.6, i % 2 ? '#5a4030' : '#634636'); wbox('prop', a, a + 0.03, rise * i, rise * (i + 1) - 0.03, -0.6, 0.6, '#3a2a20'); }
      wbox('prop', a0 + N * run, X1 + 4.2 - WT / 2, 0, N * rise, -1.2, 1.2, '#5a4030');
      for (const z of [-0.62, 0.62]) { wbox('prop', a0, a0 + 0.06, 0, 1.0, z - 0.03, z + 0.03, '#2a1e18'); const g = new THREE.BoxGeometry(Math.hypot(N * run, N * rise), 0.06, 0.06); g.rotateZ(Math.atan2(N * rise, N * run)); g.translate(a0 + N * run / 2, N * rise / 2 + 0.95, z); rput('prop', null, g, '#2a1e18'); }
      wbox('prop', X1 + 4.2 - WT / 2 - 0.06, X1 + 4.2 - WT / 2, N * rise, N * rise + 2.1, -0.5, 0.5, '#4a3226');
      wbox('prop', X1 + 4.2 - WT / 2 - 0.09, X1 + 4.2 - WT / 2 - 0.06, N * rise + 1.0, N * rise + 1.06, -0.42, -0.3, '#c8b070'); }
    const lockM = keep(new THREE.MeshBasicMaterial({ color: 0xff2030, fog: false })), lock = new THREE.Mesh(keep(new THREE.BoxGeometry(0.03, 0.2, 0.14)), lockM); lock.position.set(X1 + 4.2 - WT / 2 - 0.08, 12 * 0.2 + 1.2, 0.34); world.add(lock);
    // the hall: pipes along the ceiling, caged bulbs, odds and ends between the doors
    for (const z of [-0.85, 0.7]) { const g = new THREE.CylinderGeometry(z < 0 ? 0.05 : 0.035, z < 0 ? 0.05 : 0.035, X1 - X0, 10).rotateZ(PI / 2); g.translate(0, 2.52, z); rput('prop', null, g, z < 0 ? '#7a5a40' : '#8a8a8a'); }
    const HALL_BULBS = ROOMS.map(r => W(r, DU, 0).x + (r.side > 0 ? 0.35 : -0.35)).sort((a, b) => a - b); // a caged bulb by every door
    for (const x of HALL_BULBS) { wbox('prop', x - 0.06, x + 0.06, 2.58, CEIL, -0.06, 0.06, '#333'); const g = new THREE.SphereGeometry(0.07, 10, 8); g.translate(x, 2.5, 0); rput('prop', null, g, '#ffe6b0', 1.8); }
    { const pc = ['#d84a4a', '#3a6ad0', '#e0c040', '#40a070'];
      for (let i = 0; i < 9; i++) { const x = X0 + 1.2 + i * 2.9 + R0() * 0.6; const z = (i % 2 ? 1 : -1) * (HW - 0.09); const nearDoor = ROOMS.some(r => Math.abs(W(r, DU, 0).x - x) < 1.1 && Math.sign(z) === r.side); if (nearDoor) continue;
        wbox('prop', x - 0.25, x + 0.25, 1.35, 1.7, z - 0.02, z + 0.02, '#2a2018'); wbox('prop', x - 0.21, x + 0.21, 1.39, 1.66, z - 0.03 * Math.sign(z) - 0.005, z - 0.03 * Math.sign(z) + 0.005, pickOf(pc, R0)); }
      wbox('prop', X0 + 0.2, X0 + 1.1, 0, 0.45, -HW + 0.08, -HW + 0.4, '#5a4434'); for (let i = 0; i < 4; i++) wbox('prop', X0 + 0.3 + i * 0.2, X0 + 0.45 + i * 0.2, 0.45, 0.55, -HW + 0.12, -HW + 0.38, pickOf(pc, R0));
      wbox('prop', X1 - 0.75, X1 - 0.1, 0, 0.85, HW - 0.62, HW - 0.08, '#d8d8d8'); wbox('prop', X1 - 0.72, X1 - 0.13, 0.62, 0.66, HW - 0.63, HW - 0.6, '#3aa8ff', 1.4); }

    // ================= the rooms: what is in each, in the room's own space. The player stands at (PU, PV) facing the hall =================
    const dress = {
      storage(r) {
        for (let v = 0.7; v < 5.6; v += 1.6) { lb(r, 5.55, 6.4, 0, 2.0, v, v + 1.4, '#3a3a40'); for (const y of [0.05, 0.7, 1.35]) { lb(r, 5.5, 6.42, y, y + 0.04, v, v + 1.4, '#55555c'); if (R0() < 0.85) lb(r, 5.62, 6.3, y + 0.04, y + 0.04 + 0.3 + R0() * 0.25, v + 0.1, v + 0.6 + R0() * 0.6, pickOf(['#b08a5a', '#a07a4a', '#c09a6a'], R0)); } }
        for (let i = 0; i < 6; i++) { const u = 0.4 + R0() * 1.2, v = 1.5 + i * 0.7; lb(r, u, u + 0.5 + R0() * 0.3, 0, 0.35 + R0() * 0.4, v, v + 0.5, pickOf(['#b08a5a', '#c09a6a', '#7a5a3a'], R0)); }
        // the crate BUDDY came in, opened, and its charging pads
        lb(r, 3.9, 5.1, 0, 1.2, 4.7, 5.8, '#a8865a'); lb(r, 3.9, 5.1, 1.2, 1.24, 4.7, 5.0, '#a8865a'); lb(r, 4.1, 4.9, 0.5, 0.85, 4.68, 4.7, '#e03040', 0.4);
        for (let k = 0; k < 3; k++) { lcyl(r, 1.9 + k * 1.2, 0, 0.04, 3.3, 0.5, '#1a1c22', { seg: 24 }); lcyl(r, 1.9 + k * 1.2, 0.04, 0.05, 3.3, 0.4, BCOL[k], { seg: 24, glow: 1.2 }); }
        // a dress form in the corner. It is just a dress form
        lcyl(r, 0.9, 0, 0.9, 5.3, 0.03, '#2a2a2a'); lball(r, 0.9, 1.25, 5.3, 0.24, '#d8cfc0', 0, 1.6); lcyl(r, 0.9, 1.62, 1.72, 5.3, 0.06, '#2a2a2a');
      },
      bar(r) {
        lb(r, 3.0, 5.1, 0, 1.0, 1.05, 1.6, '#4a2a1e'); lb(r, 2.95, 5.15, 1.0, 1.06, 1.0, 1.66, '#7a4a30'); lb(r, 3.05, 5.05, 0.05, 0.95, 1.6, 1.62, '#2a1810');
        lb(r, 0.12, 6.38, 1.42, 1.46, 0.07, 0.3, '#5a3a28'); lb(r, 0.12, 6.38, 1.88, 1.92, 0.07, 0.3, '#5a3a28');
        for (let u = 2.3; u < 6.2; u += 0.16) if (R0() < 0.75 && (u < DU - DW - 0.2 || u > DU + DW + 0.2)) for (const y of [1.46, 1.92]) { const h = 0.22 + R0() * 0.12; lcyl(r, u, y, y + h, 0.19, 0.035, pickOf(['#3a7a3a', '#7a3a1a', '#c8c0a0', '#2a2a6a', '#a8401a'], R0), { seg: 8 }); }
        lb(r, 4.6, 5.9, 2.05, 2.35, 0.07, 0.1, '#ff6a2b', 1.8); lb(r, 4.65, 5.85, 2.1, 2.3, 0.1, 0.11, '#ffd0a0', 1.2); // the neon over the bar
        lb(r, 5.6, 6.35, 0, 0.9, 4.2, 4.8, '#d8d8d8'); lb(r, 5.62, 5.64, 0.15, 0.8, 4.25, 4.75, '#3aa8ff', 0.8);
        lcyl(r, 6.35, 1.3, 1.75, 3.2, 0.24, '#e8e0c8', { rz: PI / 2, seg: 20 }); // a dartboard
        lcyl(r, 3.6, 1.06, 1.48, 1.33, 0.03, '#c8ccd0'); lb(r, 3.49, 3.71, 1.42, 1.48, 1.34, 1.42, '#c8ccd0'); lb(r, 3.585, 3.615, 1.405, 1.435, 1.4, 1.52, '#9aa0a6'); // the keg's tap
        lb(r, 0.4, 2.2, 0, 0.45, 4.6, 5.6, '#7a3030'); lb(r, 0.4, 2.2, 0.45, 0.95, 5.4, 5.6, '#7a3030'); // an old couch
        for (let i = 0; i < 9; i++) { const u = 0.5 + R0() * 2.5, v = 3.2 + R0() * 2.3; lcyl(r, u, 0, 0.12, v, 0.033, pickOf(['#c0c0c8', '#d04040', '#40a0d0'], R0), { seg: 8 }); }
      },
      arcade(r) {
        lb(r, 1.2, 4.4, 0, 0.75, 4.0, 5.5, '#3a2418'); lb(r, 1.3, 4.3, 0.75, 0.8, 4.1, 5.4, '#2a7a3a'); for (const [u, v] of [[1.3, 4.1], [4.3, 4.1], [1.3, 5.4], [4.3, 5.4]]) lb(r, u - 0.08, u + 0.08, 0.72, 0.84, v - 0.08, v + 0.08, '#2a2a2a');
        for (let i = 0; i < 7; i++) lball(r, 2 + R0() * 1.8, 0.86, 4.3 + R0() * 0.9, 0.04, pickOf(['#f0e040', '#e03030', '#3050e0', '#f0f0f0', '#202020'], R0));
        lb(r, 5.0, 5.8, 0, 1.85, 0.3, 0.9, '#2a2440'); lb(r, 5.05, 5.75, 1.15, 1.6, 0.9, 0.91, '#ff4fd8', 0.9); lb(r, 5.0, 5.8, 1.85, 2.05, 0.28, 0.92, '#ffd23a', 1.4); // a second cabinet, still on
        lb(r, 6.3, 6.35, 1.0, 1.9, 2.0, 3.4, '#1a1a1a'); lb(r, 6.29, 6.3, 1.05, 1.85, 2.05, 3.35, '#3dd8ff', 0.25);
        // your cabinet: the screen and the button move, the rest is house
        lb(r, 3.24, 3.96, 0, 1.85, 0.61, 1.23, '#1c2a4a'); lb(r, 3.23, 3.97, 1.86, 2.08, 0.6, 1.24, '#ff3b6b', 1.6); lb(r, 3.24, 3.96, 0.97, 1.03, 1.15, 1.45, '#111111'); lball(r, 3.45, 1.05, 1.3, 0.03, '#ff2a2a');
        lb(r, 3.27, 3.33, 0.1, 1.8, 1.23, 1.25, '#ff3b6b', 0.5); lb(r, 3.87, 3.93, 0.1, 1.8, 1.23, 1.25, '#ff3b6b', 0.5);
      },
      den(r) {
        lb(r, 2.9, 4.7, 0, 0.74, 1.1, 1.8, '#5a4232'); lb(r, 2.85, 4.75, 0.74, 0.78, 1.05, 1.85, '#6a5040');
        for (const [u, w] of [[3.05, 0.5], [3.6, 0.55], [4.2, 0.45]]) { lb(r, u, u + w, 0.78, 1.2, 1.15, 1.5, '#3a3a36'); lb(r, u + 0.04, u + w - 0.04, 0.83, 1.16, 1.5, 1.51, '#7ad8a0', 1.1); }
        lb(r, 3.3, 4.2, 0.78, 0.8, 1.6, 1.78, '#222');
        lb(r, 1.0, 3.2, 0, 0.45, 4.9, 5.8, '#5a6a40'); lb(r, 1.0, 3.2, 0.45, 0.95, 5.6, 5.8, '#5a6a40'); lb(r, 1.6, 2.6, 0, 0.4, 3.8, 4.4, '#4a3020'); // couch, coffee table
        lb(r, 5.6, 6.3, 0, 0.6, 3.6, 5.0, '#3a2a20'); lb(r, 5.7, 5.75, 0.6, 1.3, 3.8, 4.8, '#111'); lb(r, 5.68, 5.69, 0.65, 1.25, 3.85, 4.75, '#203040', 0.4);
        lb(r, 3.38, 3.86, 0.82, 1.18, 1.485, 1.5, '#7ad8a0', 1.3); lb(r, 4.24, 4.62, 0.82, 1.16, 1.485, 1.5, '#7ad8a0', 1.0);
        // the stairs run overhead here: a slanted underside
        const g = new THREE.BoxGeometry(RW, 0.12, 2.6); g.rotateX(-0.35); g.translate(RW / 2, 2.45, RD - 1.4); rput('prop', r, g, '#4a3a2e');
      },
      laundry(r) {
        lb(r, 4.1, 4.8, 0, 0.95, 0.75, 1.4, '#e8e8e4'); lb(r, 4.15, 4.75, 0.95, 0.97, 0.8, 1.35, '#cfcfca'); lcyl(r, 4.45, 0.5, 0.52, 1.4, 0.2, '#3a4048', { rx: PI / 2, seg: 18 });
        lb(r, 2.5, 3.2, 0, 0.9, 0.3, 0.9, '#d0ccc0'); lb(r, 2.5, 3.2, 0.9, 1.0, 0.3, 0.9, '#bcb8ac'); // the laundry sink
        lb(r, 2.3, 5.4, 1.75, 1.79, 0.07, 0.35, '#6a5a4a'); for (let u = 2.4; u < 5.3; u += 0.28) if (R0() < 0.8) lb(r, u, u + 0.18, 1.79, 1.79 + 0.18 + R0() * 0.15, 0.12, 0.3, pickOf(['#ff7a3a', '#3aa0ff', '#f0f0f0', '#ffd23a', '#e040a0'], R0));
        { const g = new THREE.CylinderGeometry(0.006, 0.006, 5.8, 4).rotateZ(PI / 2); g.translate(RW / 2, 2.1, 4.6); rput('prop', r, g, '#ddd'); for (let u = 0.8; u < 5.8; u += 0.7 + R0() * 0.4) lb(r, u, u + 0.35 + R0() * 0.3, 1.35 + R0() * 0.25, 2.1, 4.58, 4.62, pickOf(['#f0f0f0', '#ff7a8a', '#7ab0ff', '#ffe07a', '#9ad07a'], R0)); }
        lcyl(r, 1.0, 0, 0.45, 5.2, 0.3, '#7a8a9a', { r2: 0.34, seg: 14 }); lcyl(r, 5.8, 0, 1.4, 5.3, 0.3, '#c8c8c0', { seg: 16 }); // a basket, the water heater
      },
      furnace(r) {
        lb(r, 3.0, 4.3, 0, 1.85, 0.35, 1.3, '#3e4640'); lb(r, 3.05, 4.25, 1.85, 1.95, 0.4, 1.25, '#2e342f'); lb(r, 2.95, 4.35, 0, 0.08, 0.3, 1.35, '#1e221f');
        for (const y of [0.95, 1.7]) lb(r, 3.0, 4.3, y, y + 0.015, 1.3, 1.305, '#262b27'); lb(r, 3.64, 3.66, 0.95, 1.85, 1.3, 1.305, '#262b27');
        lb(r, 3.08, 3.38, 1.52, 1.66, 1.3, 1.307, '#e8c030', 0.35); lb(r, 3.12, 3.34, 1.56, 1.62, 1.307, 1.309, '#1a1a1a'); lb(r, 3.95, 4.2, 1.1, 1.28, 1.3, 1.306, '#d8d0b8', 0.15);
        lb(r, 3.2, 4.1, 0.25, 0.32, 1.3, 1.32, '#222'); lb(r, 3.2, 4.1, 0.78, 0.85, 1.3, 1.32, '#222');
        for (let i = 0; i < 4; i++) lcyl(r, 3.3 + i * 0.25, 1.95, CEIL, 0.85, 0.09, '#8a8a8a', { seg: 10 });
        lcyl(r, 3.65, 1.95, 2.45, 0.85, 0.14, '#7a7a7a'); { const g = new THREE.CylinderGeometry(0.12, 0.12, 6.2, 10).rotateZ(PI / 2); g.translate(RW / 2, 2.5, 0.85); rput('prop', r, g, '#7a7a7a'); }
        lcyl(r, 5.6, 0, 1.6, 0.8, 0.32, '#c8b89a', { seg: 18 }); lcyl(r, 5.6, 1.6, 2.55, 0.8, 0.05, '#7a7a7a');
        for (let i = 0; i < 5; i++) lb(r, 0.3 + R0() * 1.5, 0.6 + R0() * 1.6, 0, 0.3 + R0() * 0.5, 3 + i * 0.6, 3.4 + i * 0.6, pickOf(['#6a5a4a', '#8a7a5a', '#5a5a5a'], R0));
        // the grate's bars and the pressure gauge (its needle moves): the needle reads 225° (cold) round to -45° (hot)
        for (let i = 0; i < 6; i++) lb(r, 3.32 + i * 0.13, 3.34 + i * 0.13, 0.38, 0.72, 1.32, 1.34, '#1a1a1a');
        lcyl(r, 3.65, 1.38, 1.42, 1.32, 0.13, '#f0ead8', { rx: PI / 2, seg: 24, glow: 0.25 });
        { const z = new THREE.RingGeometry(0.07, 0.12, 16, 1, 0.125 * PI, 0.45 * PI); z.translate(3.65, 1.4, 1.343); rput('prop', r, z, '#30e070', 1.4);
          const h = new THREE.RingGeometry(0.07, 0.12, 8, 1, -0.25 * PI, 0.15 * PI); h.translate(3.65, 1.4, 1.343); rput('prop', r, h, '#e02020', 1.4); }
        lb(r, 5.3, 6.4, 0, 0.8, 3.5, 5.4, '#4a4440'); for (let i = 0; i < 5; i++) lcyl(r, 5.5 + R0() * 0.7, 0.8, 1.05, 3.7 + i * 0.35, 0.09, pickOf(['#c04030', '#3050a0', '#e0e0e0'], R0));
      },
      office(r) {
        lb(r, 2.95, 4.65, 0.72, 0.76, 1.1, 1.85, '#7a5a3a'); lb(r, 3.0, 3.06, 0, 0.72, 1.15, 1.8, '#5a4028'); lb(r, 4.54, 4.6, 0, 0.72, 1.15, 1.8, '#5a4028');
        lb(r, 3.3, 3.9, 0.76, 0.785, 1.35, 1.75, '#3a3a42'); // the laptop (its screen is a canvas)
        { const g = new THREE.BoxGeometry(0.6, 0.38, 0.015); g.translate(0, 0.19, 0); g.rotateX(-0.28); g.translate(3.6, 0.785, 1.37); rput('prop', r, g, '#3a3a42'); }
        lcyl(r, 4.35, 0.76, 0.86, 1.45, 0.04, '#e8e8e8', { seg: 10 }); lb(r, 2.98, 3.25, 0.76, 0.77, 1.4, 1.75, '#f4f0e0');
        lcyl(r, 2.9, 0.76, 0.79, 1.3, 0.07, '#333'); lcyl(r, 2.9, 0.79, 1.2, 1.3, 0.014, '#333'); lcyl(r, 2.9, 1.12, 1.26, 1.3, 0.12, '#2a5a44', { r2: 0.045, seg: 14 }); lball(r, 2.9, 1.13, 1.3, 0.04, '#ffe8b0', 2.4); // a desk lamp
        lb(r, 0.2, 0.6, 0, 2.0, 2.2, 4.2, '#5a4030'); for (const y of [0.4, 0.8, 1.2, 1.6]) for (let v = 2.3; v < 4.1; v += 0.14) if (R0() < 0.8) lb(r, 0.25, 0.55, y, y + 0.25 + R0() * 0.1, v, v + 0.1, pickOf(['#a03030', '#304080', '#e0d0a0', '#307040', '#202020'], R0));
        lb(r, 5.0, 6.3, 0, 0.75, 4.6, 5.6, '#6a5040'); lb(r, 5.2, 5.8, 0.75, 1.25, 4.9, 4.95, '#222'); // another desk, an old monitor
        lb(r, 2.4, 5.6, 0.002, 0.012, 2.0, 4.2, '#4a3a5a'); // a rug
      },
      utility(r) {
        lb(r, 3.0, 4.45, 0.45, 1.9, 1.35, 1.42, '#9a7a50'); lb(r, 3.05, 3.12, 0, 0.45, 1.35, 1.42, '#7a5a3a'); lb(r, 4.33, 4.4, 0, 0.45, 1.35, 1.42, '#7a5a3a'); // a plywood board on posts
        lb(r, 3.2, 4.2, 0.5, 1.22, 1.42, 1.48, '#8a9098'); for (let i = 0; i < 5; i++) for (const s of [0, 1]) lb(r, 3.28 + s * 0.5, 3.66 + s * 0.5, 0.58 + i * 0.12, 0.66 + i * 0.12, 1.48, 1.5, i % 2 ? '#2a2a2a' : '#3a3a3a');
        lb(r, 3.68, 3.72, 0.58, 1.16, 1.48, 1.49, '#555');
        lcyl(r, 3.72, 1.425, 1.435, 1.445, 0.16, '#f0ead8', { rx: PI / 2, seg: 28, glow: 0.3 }); lcyl(r, 3.72, 1.42, 1.44, 1.43, 0.178, '#2a2a2a', { rx: PI / 2, seg: 28 }); // the breaker's dial (needle and green zone move)
        lb(r, 3.15, 3.35, 1.72, 1.8, 1.42, 1.44, '#e8e0c8', 0.3); // a label: MAIN
        lcyl(r, 3.36, 1.9, CEIL, 1.4, 0.03, '#777'); lcyl(r, 4.1, 1.9, CEIL, 1.4, 0.03, '#777');
        for (let v = 2.8; v < 5.8; v += 1.5) { lb(r, 5.6, 6.4, 0, 1.8, v, v + 1.3, '#3a3a40'); for (const y of [0.3, 0.9, 1.5]) { lb(r, 5.55, 6.42, y, y + 0.04, v, v + 1.3, '#55555c'); for (let k = 0; k < 3; k++) if (R0() < 0.8) lcyl(r, 5.75 + R0() * 0.5, y + 0.04, y + 0.3, v + 0.2 + k * 0.4, 0.12, pickOf(['#c8c0b0', '#a04030', '#4060a0', '#e0e0e0'], R0)); } }
        lcyl(r, 1.0, 0, 0.35, 4.9, 0.25, '#e0c020', { seg: 12 }); lcyl(r, 1.0, 0.35, 1.25, 4.9, 0.02, '#8a6a4a'); // a mop bucket
        lcyl(r, 0.6, 0, 1.3, 2.8, 0.25, '#3a6a9a', { seg: 14 });
      },
    };
    for (const r of ROOMS) dress[r.id](r);
    // merge the shell: one mesh for each surface, one for every prop in the house
    const statics = []; let propMesh = null;
    for (const [k, list] of Object.entries(LIST)) { if (!list.length) continue; const g = mergeGeometries(list, false); list.forEach(x => x.dispose()); g.computeBoundingSphere(); const m = new THREE.Mesh(g, k === 'prop' ? propM : MAT[k]); m.matrixAutoUpdate = false; world.add(m); statics.push(m); if (k === 'prop') propMesh = m; }
    // furniture from the library, merged into the prop mesh when it arrives (the room works without it)
    const FURN = [['loungeSofa', 'den', 2.1, 5.2, PI, 1.9], ['bookcaseOpen', 'storage', 0.3, 0.9, PI / 2, 2.0], ['washer', 'laundry', 5.0, 0.4, 0, 1.75], ['dryer', 'laundry', 5.75, 0.4, 0, 1.75],
      ['televisionVintage', 'arcade', 0.35, 1.6, PI / 2, 1.6], ['loungeChair', 'arcade', 0.5, 3.4, PI / 2, 2.0], ['chairDesk', 'office', 3.8, 2.3, 0, 2.0], ['chairDesk', 'den', 3.8, 2.3, 0, 2.0],
      ['stoolBar', 'bar', 3.4, 0.75, PI, 2.0], ['stoolBar', 'bar', 4.4, 0.75, PI, 2.0], ['kitchenFridgeSmall', 'office', 6.0, 2.4, -PI / 2, 2.0], ['plantSmall1', 'office', 4.5, 0.75, 0, 2.6], ['radio', 'utility', 5.7, 2.1, -PI / 2, 2.2],
      ['cardboardBoxClosed', 'storage', 2.4, 5.4, 0.3, 2.2], ['cardboardBoxClosed', 'storage', 3.0, 5.6, -0.2, 2.6], ['speaker', 'den', 0.4, 1.2, PI / 2, 2.0], ['speaker', 'bar', 0.4, 2.6, PI / 2, 2.0], ['trashcan', 'office', 2.5, 1.3, 0, 1.6]];
    if (!ctx.test || ctx.opt('bfurn', 0)) Promise.all(FURN.map(([f]) => ctx.lib(`kenney-furniture/${f}.glb`, { shadows: false }).catch(() => null))).then(models => {
      if (dead) return; const geos = [];
      models.forEach((m, i) => { if (!m) return; const [, room, u, v, ry, sc] = FURN[i], r = RM[room]; m.updateMatrixWorld(true); const parts = [];
        m.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); const mc = o.material && o.material.color ? '#' + o.material.color.getHexString() : '#888888'; parts.push(paint(g, mc, 0)); });
        if (!parts.length) return; const g = mergeGeometries(parts, false); parts.forEach(p => p.dispose()); g.computeBoundingBox(); const b = g.boundingBox;
        g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(sc, sc, sc); g.rotateY(ry); g.translate(u, 0, v); g.applyMatrix4(r.m); geos.push(g); });
      if (!geos.length) return; const old = propMesh.geometry, g = mergeGeometries([old, ...geos], false); geos.forEach(x => x.dispose()); if (!g) return; g.computeBoundingSphere(); propMesh.geometry = g; old.dispose(); // into the prop mesh: no extra draw call
    }).catch(e => console.warn('[basement] furniture', e));

    // ================= the jobs' moving parts (each room's on its own layer, so only views of that room draw them) =================
    const L_CH = 1, L_HAND = 8, L_JOB = 15;
    const frame = r => { const g = new THREE.Group(); if (r.side > 0) g.position.set(r.x0, 0, HW); else { g.position.set(r.x1, 0, -HW); g.rotation.y = PI; } world.add(g); return g; };
    const solid = (geo, color, emissive = 0) => keep(new THREE.MeshLambertMaterial({ color, emissive: emissive ? color : 0x000000, emissiveIntensity: emissive }));
    const basic = color => keep(new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    const mk = (geo, mat, p, parent) => { const m = new THREE.Mesh(keep(geo), mat); if (p) m.position.set(...p); parent.add(m); return m; };
    function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext('2d'), t }; }
    const PROPS = {};
    // several painted shapes as one mesh on the prop material (vertex colours, glow)
    const pmesh = (parts, parent, p) => { const g = keep(mergeGeometries(parts.map(([geo, c, gl]) => paint(geo, c, gl || 0)), false)); const m = new THREE.Mesh(g, propM); if (p) m.position.set(...p); parent.add(m); return m; };
    { // the keg: a tap handle, a glass that fills, the stream
      const g = frame(RM.bar), o = {}; o.g = g;
      o.handle = new THREE.Group(); o.handle.position.set(3.6, 1.49, 1.36); g.add(o.handle); pmesh([[new THREE.BoxGeometry(0.05, 0.26, 0.05).translate(0, 0.13, 0), '#ff6a2b', 0.5]], o.handle);
      o.glass = new THREE.Group(); o.glass.position.set(3.6, 1.06, 1.5); g.add(o.glass);
      mk(mergeGeometries([new THREE.CylinderGeometry(0.085, 0.075, 0.27, 16, 1, true).translate(0, 0.135, 0), new THREE.BoxGeometry(0.03, 0.2, 0.05).translate(0.1, 0.135, 0)], false),
        keep(new THREE.MeshLambertMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })), [0, 0, 0], o.glass);
      o.beer = mk(new THREE.CylinderGeometry(0.078, 0.07, 1, 16), solid(0, 0xf0a020, 0.35), [0, 0, 0], o.glass); o.foam = mk(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 16), solid(0, 0xfff6e0, 0.3), [0, 0, 0], o.glass);
      o.stream = mk(new THREE.CylinderGeometry(0.008, 0.008, 1, 6), solid(0, 0xf0b030, 0.5), [3.6, 1.2, 1.5], g);
      PROPS.bar = o;
    }
    { // the breaker board: the needle, the green zone, the lever, a lamp
      const g = frame(RM.utility), o = {}; o.g = g;
      o.zone = mk(new THREE.RingGeometry(0.085, 0.145, 12, 1, 0, 0.18 * PI), basic(0x30e070), [3.72, 1.43, 1.452], g);
      o.needle = new THREE.Group(); o.needle.position.set(3.72, 1.43, 1.457); g.add(o.needle); mk(new THREE.BoxGeometry(0.012, 0.14, 0.006).translate(0, 0.065, 0), basic(0xe02020), null, o.needle);
      o.lever = new THREE.Group(); o.lever.position.set(4.33, 0.9, 1.46); g.add(o.lever); pmesh([[new THREE.BoxGeometry(0.05, 0.22, 0.05).translate(0, 0.1, 0), '#d02a2a'], [new THREE.SphereGeometry(0.04, 8, 6).translate(0, 0.22, 0), '#1a1a1a']], o.lever);
      o.led = mk(new THREE.BoxGeometry(0.05, 0.05, 0.02), basic(0x203020), [4.15, 1.6, 1.43], g);
      PROPS.utility = o;
    }
    { // the furnace: a glowing grate, the gauge's needle, a red valve wheel, steam
      const g = frame(RM.furnace), o = {}; o.g = g;
      o.grateM = keep(new THREE.MeshBasicMaterial({ color: 0xff7a20, toneMapped: false })); mk(new THREE.PlaneGeometry(0.7, 0.32), o.grateM, [3.65, 0.55, 1.315], g);
      o.needle = new THREE.Group(); o.needle.position.set(3.65, 1.4, 1.35); g.add(o.needle); mk(new THREE.BoxGeometry(0.01, 0.11, 0.01).translate(0, 0.05, 0), basic(0x111111), null, o.needle);
      o.wheel = new THREE.Group(); o.wheel.position.set(4.42, 1.1, 0.95); o.wheel.rotation.y = PI / 2; g.add(o.wheel);
      pmesh([[new THREE.TorusGeometry(0.12, 0.018, 6, 18), '#d02a2a'], [new THREE.BoxGeometry(0.24, 0.02, 0.02), '#d02a2a'], [new THREE.BoxGeometry(0.02, 0.24, 0.02), '#d02a2a']], o.wheel);
      const pc = canvasTex(64, 64), pg = pc.x.createRadialGradient(32, 32, 2, 32, 32, 31); pg.addColorStop(0, 'rgba(255,255,255,.85)'); pg.addColorStop(0.5, 'rgba(255,255,255,.3)'); pg.addColorStop(1, 'rgba(255,255,255,0)'); pc.x.fillStyle = pg; pc.x.fillRect(0, 0, 64, 64);
      o.steam = [0, 1, 2, 3].map(k => { const p = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: pc.t, color: 0xe8eef4, transparent: true, opacity: 0, depthWrite: false }))); p.position.set(4.42, 1.2, 1.0); p.userData.k = k / 4; g.add(p); return p; });
      PROPS.furnace = o;
    }
    { // the laptop: its screen is a little canvas
      const g = frame(RM.office), o = {}; o.g = g; o.cv = canvasTex(256, 160);
      const scr = mk(new THREE.PlaneGeometry(0.55, 0.33).translate(0, 0.19, 0.009), keep(new THREE.MeshBasicMaterial({ map: o.cv.t, toneMapped: false })), [3.6, 0.785, 1.37], g); scr.rotation.x = -0.28;
      PROPS.office = o;
    }
    { // the washer: the whole machine shakes; the clothes go round behind the glass
      const g = frame(RM.laundry), o = {}; o.g = g; o.body = new THREE.Group(); o.body.position.set(3.55, 0, 1.05); g.add(o.body);
      pmesh([[new THREE.BoxGeometry(0.7, 0.95, 0.66).translate(0, 0.475, 0), '#f0f0ec'], [new THREE.BoxGeometry(0.66, 0.12, 0.02).translate(0, 0.86, 0.34), '#c8c8c4'], [new THREE.CylinderGeometry(0.21, 0.21, 0.04, 22).rotateX(PI / 2).translate(0, 0.47, 0.33), '#9aa0a8'],
        [new THREE.CylinderGeometry(0.15, 0.15, 0.01, 18).rotateX(PI / 2).translate(0, 0.47, 0.335), '#1a2028']], o.body);
      o.drum = new THREE.Group(); o.drum.position.set(0, 0.47, 0.34); o.body.add(o.drum);
      pmesh([0xff7a3a, 0x3aa0ff, 0xffd23a, 0xe040a0, 0xf0f0f0].map((c, i) => [new THREE.BoxGeometry(0.12, 0.08, 0.01).rotateZ(i).translate(Math.cos(i * 1.26) * 0.09, Math.sin(i * 1.26) * 0.09, 0.012), '#' + c.toString(16).padStart(6, '0'), 0.3]), o.drum);
      mk(new THREE.CircleGeometry(0.17, 20), keep(new THREE.MeshLambertMaterial({ color: 0x8ac8ff, transparent: true, opacity: 0.35, depthWrite: false })), [0, 0.47, 0.365], o.body);
      o.dial = mk(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10).rotateX(PI / 2), basic(0x30e070), [0.22, 0.86, 0.355], o.body);
      PROPS.laundry = o;
    }
    { // the arcade cabinet: its screen is the game you play
      const g = frame(RM.arcade), o = {}; o.g = g; o.cv = canvasTex(128, 160);
      o.btn = mk(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), basic(0x30e0ff), [3.72, 1.04, 1.3], g);
      o.scr = mk(new THREE.PlaneGeometry(0.5, 0.62), keep(new THREE.MeshBasicMaterial({ map: o.cv.t, toneMapped: false })), [3.6, 1.42, 1.235], g); o.scr.rotation.x = -0.12;
      PROPS.arcade = o;
    }
    { // the den: the middle screen flickers with the camera you are on
      const g = frame(RM.den), o = {}; o.g = g; o.scrM = keep(new THREE.MeshBasicMaterial({ color: 0x7ad8a0, toneMapped: false }));
      mk(new THREE.PlaneGeometry(0.44, 0.3), o.scrM, [3.62, 1.0, 1.515], g); PROPS.den = o;
    }
    for (const r of ROOMS) { const o = PROPS[r.id]; if (o) o.g.traverse(m => m.layers.set(L_JOB + r.i)); }

    // ================= BUDDY: a keg on wheels, a long neck, a tablet for a face, arms that reach =================
    const FW = 256, FH = 168;
    function makeBuddy(k) {
      const root = new THREE.Group(), body = [], head = [], arms = [];
      const P = (list, g, c, glow, x, y, z, o = {}) => { if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); list.push(paint(g, c, glow)); };
      P(body, new THREE.CylinderGeometry(0.34, 0.38, 0.12, 20), '#24262c', 0, 0, 0.12, 0);
      for (const a of [0, 2.09, 4.19]) P(body, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), '#0e0e10', 0, Math.sin(a) * 0.27, 0.07, Math.cos(a) * 0.27, { rz: PI / 2 });
      P(body, new THREE.CylinderGeometry(0.27, 0.27, 0.6, 22), '#b9c1c9', 0, 0, 0.48, 0); P(body, new THREE.CylinderGeometry(0.285, 0.285, 0.04, 22), '#6d757d', 0, 0, 0.27, 0); P(body, new THREE.CylinderGeometry(0.285, 0.285, 0.04, 22), '#6d757d', 0, 0, 0.7, 0);
      P(body, new THREE.BoxGeometry(0.07, 0.1, 0.08), '#c89a40', 0, 0, 0.55, -0.29);
      P(body, new THREE.BoxGeometry(0.5, 0.38, 0.34), '#ece8de', 0, 0, 0.98, 0); P(body, new THREE.BoxGeometry(0.32, 0.05, 0.01), BCOL[k], 2.4, 0, 1.07, -0.176); P(body, new THREE.BoxGeometry(0.1, 0.035, 0.01), '#ff3355', 1.6, 0, 0.9, -0.176);
      P(body, new THREE.ConeGeometry(0.055, 0.1, 4), '#d81e3a', 0, -0.05, 1.18, -0.18, { rz: -PI / 2 }); P(body, new THREE.ConeGeometry(0.055, 0.1, 4), '#d81e3a', 0, 0.05, 1.18, -0.18, { rz: PI / 2 });
      for (const sx of [-1, 1]) P(body, new THREE.SphereGeometry(0.075, 10, 8), '#cdc8be', 0, sx * 0.29, 1.1, 0);
      P(body, new THREE.CylinderGeometry(0.026, 0.032, 0.52, 10), '#24262c', 0, 0, 1.42, 0);
      P(head, new THREE.BoxGeometry(0.54, 0.37, 0.06), '#16171c', 0, 0, 0.2, 0); P(head, new THREE.BoxGeometry(0.08, 0.08, 0.05), '#24262c', 0, 0, 0.0, 0.02);
      P(head, new THREE.ConeGeometry(0.1, 0.27, 14), '#ffd23a', 0, 0.16, 0.48, 0, { rz: -0.35 }); P(head, new THREE.SphereGeometry(0.035, 8, 6), '#ff3b6b', 1.2, 0.205, 0.61, 0);
      for (const sx of [-1, 1]) { // long arms: upper arm, elbow, forearm, a three-finger claw
        P(arms, new THREE.CylinderGeometry(0.026, 0.026, 0.5, 8), '#5a5f68', 0, sx * 0.31, -0.25, 0); P(arms, new THREE.SphereGeometry(0.04, 8, 6), '#24262c', 0, sx * 0.31, -0.5, 0);
        P(arms, new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), '#5a5f68', 0, sx * 0.31, -0.74, -0.02); for (const a of [-0.5, 0, 0.5]) P(arms, new THREE.BoxGeometry(0.014, 0.13, 0.02), '#24262c', 0, sx * 0.31 + Math.sin(a) * 0.04, -1.03, -0.02 + Math.cos(a) * 0.02 - 0.02, { rx: 0.3 });
      }
      P(arms, new THREE.CylinderGeometry(0.1, 0.018, 0.17, 14, 1, true), '#ffd23a', 0, 0.31, -1.08, -0.1); P(arms, new THREE.CylinderGeometry(0.016, 0.016, 0.32, 6), '#e8e8e8', 0, 0.31, -1.3, -0.1); // the funnel
      const bodyM = new THREE.Mesh(keep(mergeGeometries(body, false)), propM); root.add(bodyM); body.forEach(g => g.dispose());
      const headG = new THREE.Group(); headG.position.y = 1.66; root.add(headG); headG.add(new THREE.Mesh(keep(mergeGeometries(head, false)), propM)); head.forEach(g => g.dispose());
      const fc = canvasTex(FW, FH); const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.48, 0.315).rotateY(PI)), keep(new THREE.MeshBasicMaterial({ map: fc.t, toneMapped: false, fog: false }))); face.position.set(0, 0.2, -0.032); headG.add(face);
      const armG = new THREE.Group(); armG.position.y = 1.1; root.add(armG); armG.add(new THREE.Mesh(keep(mergeGeometries(arms, false)), propM)); arms.forEach(g => g.dispose());
      world.add(root);
      return { root, headG, armG, fc };
    }
    function drawFace(B, mode, txt = '') {
      const { x } = B.fc, c = BCOL[B.k]; B.faceMode = mode; B.faceTxt = txt;
      x.setTransform(1, 0, 0, 1, 0, 0); x.shadowBlur = 0; x.fillStyle = '#04060a'; x.fillRect(0, 0, FW, FH);
      x.fillStyle = c; x.strokeStyle = c; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round'; x.shadowColor = c; x.shadowBlur = 14;
      const eye = (cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, TAU); x.fill(); };
      const arc = (cx, cy, rr, a0, a1, fill) => { x.beginPath(); x.arc(cx, cy, rr, a0, a1); fill ? x.fill() : x.stroke(); };
      if (mode === 'smile') { eye(90, 66, 14, 20); eye(166, 66, 14, 20); arc(128, 88, 44, 0.18 * PI, 0.82 * PI); }
      else if (mode === 'stare') { x.lineWidth = 7; arc(88, 70, 30, 0, TAU); arc(168, 70, 30, 0, TAU); eye(88 + (Math.random() - 0.5) * 8, 70, 7, 7); eye(168 + (Math.random() - 0.5) * 8, 70, 7, 7); x.beginPath(); x.moveTo(110, 134); x.lineTo(146, 134); x.stroke(); }
      else if (mode === 'grin') { x.lineWidth = 9; x.beginPath(); x.moveTo(64, 72); x.quadraticCurveTo(90, 44, 116, 72); x.moveTo(140, 72); x.quadraticCurveTo(166, 44, 192, 72); x.stroke(); x.beginPath(); x.moveTo(52, 96); x.quadraticCurveTo(128, 178, 204, 96); x.closePath(); x.fill(); x.fillStyle = '#04060a'; x.shadowBlur = 0; for (let i = 0; i < 9; i++) x.fillRect(66 + i * 15, 96, 4, 40); x.fillRect(56, 112, 144, 4); }
      else if (mode === 'squint') { x.lineWidth = 9; x.beginPath(); x.moveTo(66, 54); x.lineTo(106, 70); x.lineTo(66, 86); x.moveTo(190, 54); x.lineTo(150, 70); x.lineTo(190, 86); x.stroke(); x.beginPath(); x.moveTo(80, 130); for (let i = 1; i <= 8; i++) x.lineTo(80 + i * 12, 130 + (i % 2 ? -10 : 10)); x.stroke(); }
      else if (mode === 'happy') { x.lineWidth = 9; x.beginPath(); x.moveTo(66, 78); x.lineTo(90, 54); x.lineTo(114, 78); x.moveTo(142, 78); x.lineTo(166, 54); x.lineTo(190, 78); x.stroke(); x.beginPath(); x.moveTo(82, 100); x.quadraticCurveTo(128, 160, 174, 100); x.closePath(); x.fill(); }
      else if (mode === 'sleep') { x.lineWidth = 7; x.globalAlpha = 0.6; x.beginPath(); x.moveTo(70, 76); x.lineTo(110, 76); x.moveTo(146, 76); x.lineTo(186, 76); x.stroke(); x.font = '800 26px Oxanium, monospace'; x.fillText('z z', 196, 46); x.globalAlpha = 1; }
      else if (mode === 'dead') { x.lineWidth = 8; for (const cx of [88, 168]) { x.beginPath(); x.moveTo(cx - 18, 52); x.lineTo(cx + 18, 88); x.moveTo(cx + 18, 52); x.lineTo(cx - 18, 88); x.stroke(); } x.beginPath(); x.moveTo(100, 132); x.lineTo(156, 132); x.stroke(); }
      else if (mode === 'glitch') { x.shadowBlur = 0; for (let i = 0; i < 14; i++) { x.fillStyle = pickOf(['#ff2a4a', c, '#ffffff', '#3a3aff', '#000']); x.fillRect(Math.random() * FW, Math.random() * FH, 20 + Math.random() * 140, 4 + Math.random() * 16); }
        x.fillStyle = c; x.shadowBlur = 10; const o = (Math.random() - 0.5) * 30; eye(90 + o, 66, 16, 4 + Math.random() * 20); eye(166 - o, 66, 16, 4 + Math.random() * 20); }
      else if (mode === 'load') { x.shadowBlur = 6; x.font = '800 24px Oxanium, monospace'; x.textAlign = 'center'; x.fillText('UPDATING…', FW / 2, 62); x.lineWidth = 4; x.strokeRect(36, 86, FW - 72, 26); x.fillRect(40, 90, (FW - 80) * clamp(+txt || 0, 0, 1), 18); x.font = '700 16px Oxanium, monospace'; x.fillText('DO NOT TURN OFF BUDDY', FW / 2, 140); x.textAlign = 'left'; }
      else if (mode === 'text') { x.font = `800 ${txt.length > 9 ? 30 : 40}px Oxanium, monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, FW / 2, FH / 2); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; }
      x.shadowBlur = 0; x.fillStyle = 'rgba(0,0,0,0.28)'; for (let y = 0; y < FH; y += 4) x.fillRect(0, y, FW, 2);
      B.fc.t.needsUpdate = true;
    }

    // ================= the crew: a station each, a body each, a camera each =================
    const SS = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.traverse(o => o.layers.set(L_CH + i)); world.add(ch.root);
      const cam = new THREE.PerspectiveCamera(64, 16 / 9, 0.04, 30); cam.rotation.order = 'YXZ'; world.add(cam);
      // the flashlight in your hand (only your own camera sees it), and its beam
      const hand = new THREE.Group(); cam.add(hand); const hc = ctx.color(seat);
      const lens = pmesh([[new THREE.CylinderGeometry(0.03, 0.026, 0.24, 12).rotateX(PI / 2), '#2a2c30'], [new THREE.CylinderGeometry(0.036, 0.031, 0.05, 12).rotateX(PI / 2).translate(0, 0, -0.1), '#3a3c40'],
        [new THREE.CircleGeometry(0.03, 14).rotateY(PI).translate(0, 0, -0.126), '#fff2c0', 3], [new THREE.SphereGeometry(0.055, 10, 8).scale(1, 0.85, 1.3).translate(0, -0.02, 0.05), hc]], hand);
      const beam = new THREE.Mesh(keep(new THREE.ConeGeometry(0.75, 4.2, 18, 1, true).rotateX(-PI / 2).translate(0, 0, -2.2)), keep(new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      beam.position.z = -0.12; hand.add(beam); hand.traverse(o => o.layers.set(L_HAND + i));
      return { i, seat, ch, cam, hand, beam, lens, job: null, room: null, t: {}, look: 0, light: false, batt: 1, dead: 0, served: 0, scare: 0, scareB: null, noise: 0, work: 0, repels: 0, servedN: 0, saves: 0, pints: 0, bot: { r: 0 }, yaw: 0, pitch: -0.22, lit: 0, shake: 0, pop: 0, hot: -1, still: 0, used: 0, linger: 0, chug: 0 };
    });
    const nWorkers = () => Math.max(1, SS.reduce((a, S) => a + (!S.job || S.still > 12 ? 0 : S.job === 'cams' ? 0.5 : 1), 0)); // (a phone nobody holds is no worker; the cameras earn about half of what a machine does: the rest of their worth is the saves)
    const order = shuffle(SS, R0), S0 = SS[0];
    // the cameras (CCTV): the hall, the stairs, a corner of every room
    const CAMS = [];
    { const add = (id, name, pos, look, room, gx, gy) => { const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 30); c.position.set(...pos); c.lookAt(...look); CAMS.push({ id, name, cam: c, room, gx, gy }); }; // gx, gy: its place on the map of the house (three rows: rooms, hall, rooms)
      add('hallW', 'HALL · WEST', [X0 + 0.3, 2.4, 0.9], [-2, 0.6, -0.3], -1, 0.5, 1);
      add('hallE', 'HALL · EAST', [X1 - 0.3, 2.4, -0.95], [2, 0.6, 0.3], -1, 2.5, 1);
      add('stairs', 'THE STAIRS', [X1 - 0.8, 2.5, 1.0], [X1 + 4, 2.6, -0.1], -1, 4, 1);
      for (const r of ROOMS) { const a = W(r, 6.1, 5.6), b = W(r, 1.6, 0.6); add(r.id, r.name, [a.x, 2.45, a.z], [b.x, 0.7, b.z], r.i, r.col, r.side > 0 ? 0 : 2); }
    }
    const camById = id => CAMS.find(c => c.id === id);
    // is this BUDDY on that camera? In its room, or in its half of the hall (charging in the crate does not count)
    const out = B => B.on && !['dock', 'home', 'off'].includes(B.st);
    const sees = (C, B) => out(B) && (C.room >= 0 ? B.room === C.room : B.room < 0 && (C.id === 'stairs' ? B.x > 10.5 : C.id === 'hallW' ? B.x < 1 : B.x > -1));
    const watching = S => S.job === 'cams' && S.served <= 0 && S.look < 0.5; // eyes on the screens, not on the door
    function camMove(t, dx, dy) { // the stick on the map: along a row, or up and down between the rows
      const c = CAMS[t.c], row = CAMS.filter(q => q.gy === c.gy).sort((a, b) => a.gx - b.gx); let q;
      if (dx) { q = row[(row.indexOf(c) + dx + row.length) % row.length]; t.gx = q.gx; }
      else { const y = c.gy - dy; if (y < 0 || y > 2) return false; const gx = t.gx ?? c.gx; q = CAMS.filter(q => q.gy === y).sort((a, b) => Math.abs(a.gx - gx) - Math.abs(b.gx - gx))[0]; }
      t.c = CAMS.indexOf(q); return true;
    }
    const buddyCam = new THREE.PerspectiveCamera(78, 16 / 9, 0.05, 30); buddyCam.rotation.order = 'YXZ';

    // ================= state =================
    const stationIn = new Array(8).fill(-1);
    let phase = 'intro', ni = -1, N = NIGHTS[0], pt = 0, T = 0, tN = 0, clock = 0, power = 1, blackout = false, lost = 0, nightsWon = 0, BB = [], hunters = 1, uiT = 0, ambT = 4, beatT = 0, lastHalf = -1, rebootT = 0, nightLost = [], lastCall = false, served0 = 0;
    const BUD = [0, 1, 2].map(k => { const m = makeBuddy(k); m.root.visible = false; const B = { k, ...m, x: 0, z: 0, h: 0, room: 0, st: 'dock', t: 0, path: [], tgt: null, glare: 0, stage: 0, glide: 0, gx: 0, gz: 0, gx0: 0, gz0: 0, feint: false, faceMode: '', faceTxt: '', faceT: 0, roll: 0, arm: 0, armT: 0, spd: 0, sqT: 0, from: null, on: false }; drawFace(B, 'sleep'); return B; });
    const minuteStr = m => { const mm = clamp(Math.floor(m), 0, 360), h = Math.floor(mm / 60), mi = mm % 60; return `${h === 0 ? 12 : h}:${String(mi).padStart(2, '0')} AM`; };
    function unit(S, u) { if (S.still > 6) return; S.work += u; clock += u * 6.2 / nWorkers() * CLOCKX; S.done = (S.done || 0) + 1; S.pop = 0.5; }
    function noise(S, v) { S.noise = Math.min(1.6, S.noise + v); }

    // ================= the jobs =================
    const JOB = {
      breaker: {
        init: t => Object.assign(t, { a: 0.1, dir: 1, sp: 0.55, z: 0.5, zw: 0.18, lock: 0, flash: 0, lever: 0, hold: false, miss: 0 }),
        step(S, t, I, dt) {
          if (!t.hold) { t.a += t.dir * t.sp * dt; if (t.a > 1) { t.a = 1; t.dir = -1; } if (t.a < 0) { t.a = 0; t.dir = 1; } }
          t.lock -= dt; t.flash -= dt; t.miss -= dt; t.lever = Math.max(0, t.lever - dt * 2.5);
          if (I.p && t.lock <= 0) { if (Math.abs(t.a - t.z) <= t.zw / 2 + t.sp * 0.045) this.ok(S, t); else { t.lock = 0.6; t.miss = 0.5; noise(S, 0.35); snd('bd-no', 'buzz', 0.4); t.sp = Math.max(0.55, t.sp - 0.05); } }
        },
        ok(S, t) { power = Math.min(1, power + 0.13); unit(S, 0.65); t.z = 0.12 + Math.random() * 0.76; t.sp = Math.min(1.3, t.sp + 0.06); t.lever = 1; t.flash = 0.45; snd('bd-clunk', 'click', 0.8); },
        bot(S, t, dt) { return { p: Math.abs(t.a - t.z) < t.zw * 0.3 && t.lock <= 0 && Math.random() < 0.5 && (power < 0.97 || Math.random() < 0.3) }; },
      },
      keg: {
        init: t => Object.assign(t, { fill: 0, pour: false, out: 0, res: '', resT: 0, wait: false, aim: 0.87 }),
        step(S, t, I, dt) {
          t.resT -= dt; if (t.out > 0) { t.out -= dt; if (t.out <= 0) { t.fill = 0; t.aim = 0.83 + Math.random() * 0.08; } return; }
          if (t.wait) { if (!I.a) t.wait = false; return; }
          if (I.a) { t.pour = true; t.fill += dt * 0.42; noise(S, dt * 0.12); if (t.fill > 1.02) { t.res = 'SPILLED IT'; t.resT = 1.2; noise(S, 0.6); snd('bd-thump', 'thud', 0.5); t.out = 0.8; t.pour = false; t.wait = true; } }
          else if (t.pour) { t.pour = false; const f = t.fill;
            if (f >= 0.78 && f <= 0.96) { const perfect = f >= 0.84 && f <= 0.92; unit(S, perfect ? 1.5 : 1); S.pints++; t.res = perfect ? 'PERFECT POUR' : 'NICE POUR'; snd('bd-clink', 'ding', 0.7); }
            else t.res = 'SHORT POUR'; t.resT = 1; t.out = 0.6; }
        },
        bot(S, t) { return { a: !t.wait && t.out <= 0 && t.fill < t.aim }; },
      },
      furnace: {
        init: t => Object.assign(t, { p: 0.4, vent: false, red: 0, acc: 0, bang: 0, idle: 0, rate: 0.13 + ni * 0.03 }),
        step(S, t, I, dt) {
          t.vent = !!I.a; t.bang = Math.max(0, t.bang - dt); t.idle = t.vent ? 0 : t.idle + dt;
          t.p = clamp(t.p + (t.vent ? -0.38 : t.rate * (1 + 0.45 * Math.sin(T * 0.8 + S.i))) * dt, 0, 1);
          if (t.vent) noise(S, dt * 0.1);
          if (t.p >= 0.45 && t.p <= 0.75 && t.idle < 4) { // (nobody at the valve, nothing earned)
            t.acc += dt / 2; while (t.acc >= 1) { t.acc -= 1; unit(S, 1); } }
          if (t.p > 0.9) { t.red += dt; if (t.red > 1.3) { noise(S, 1.3); snd('bd-bang', 'thud', 0.9); t.p = 0.3; t.red = 0; t.bang = 1; S.shake = 1; feed(`${S.seat.name}'S FURNACE WENT BANG`); } } else t.red = Math.max(0, t.red - dt);
        },
        bot(S, t) { if (t.p > 0.64 + (S.i % 3) * 0.03) t.bh = true; if (t.p < 0.5) t.bh = false; return { a: !!t.bh }; },
      },
      laptop: {
        init: t => Object.assign(t, { code: [0, 1, 2, 3].map(() => Math.floor(Math.random() * 4)), at: 0, armed: true, bad: 0, ok: 0, hack: t.hack || 0, botT: 0.4, dirty: true }),
        step(S, t, I, dt) {
          t.bad -= dt; t.ok -= dt; const m = Math.hypot(I.rx, I.ry);
          if (t.armed && m > 0.65) { t.armed = false; this.key(S, t, Math.abs(I.rx) > Math.abs(I.ry) ? (I.rx > 0 ? 1 : 3) : (I.ry > 0 ? 0 : 2)); }
          if (!t.armed && m < 0.3) t.armed = true;
          if (I.p) this.enter(S, t);
        },
        key(S, t, d) { t.dirty = true; if (t.at >= 4) return; if (d === t.code[t.at]) { t.at++; noise(S, 0.04); snd('bd-key', 'click', 0.5, 0.9 + Math.random() * 0.3); } else { t.at = 0; t.bad = 0.5; noise(S, 0.15); snd('bd-no', 'buzz', 0.35); } },
        enter(S, t) { t.dirty = true; if (t.at < 4) { snd('bd-no', 'buzz', 0.2); return; }
          unit(S, 2); t.hack += 0.125; t.ok = 0.6; snd('bd-ok', 'ding', 0.6); t.code = [0, 1, 2, 3].map(() => Math.floor(Math.random() * 4)); t.at = 0;
          if (t.hack >= 0.999) { t.hack = 0; reboot(S); } },
        bot(S, t, dt) { t.botT -= dt; if (t.botT > 0) return {}; t.botT = 0.42 + Math.random() * 0.35; if (t.at >= 4) this.enter(S, t); else this.key(S, t, Math.random() < 0.06 ? (t.code[t.at] + 1) % 4 : t.code[t.at]); return {}; },
      },
      washer: {
        init: t => Object.assign(t, { w: 0, v: 0, f: 0, ft: 0, acc: 0, cd: 0, bang: 0, spin: 0, idle: 0 }),
        step(S, t, I, dt) {
          t.ft -= dt; t.cd -= dt; t.bang = Math.max(0, t.bang - dt); if (t.ft <= 0) { t.ft = 0.5 + Math.random() * 1.1; t.f = (Math.random() * 2 - 1) * (1.0 + ni * 0.25); }
          t.v += (t.f + t.w * 0.9 + I.x * 2.8 - t.v * 1.5) * dt; t.w = clamp(t.w + t.v * dt, -1.2, 1.2); t.spin += dt * 11; t.idle = Math.abs(I.x) > 0.12 ? 0 : t.idle + dt;
          if (Math.abs(t.w) < 0.3 && t.idle < 2.5) { t.acc += dt / 2; while (t.acc >= 1) { t.acc -= 1; unit(S, 1); } }
          if (Math.abs(t.w) >= 1.1) { noise(S, 0.8); snd('bd-thump', 'thud', 0.8); t.w = 0; t.v = 0; t.bang = 0.8; S.shake = 0.6; }
          if (I.p && t.cd <= 0) { t.w = 0; t.v = 0; t.cd = 3; noise(S, 0.55); snd('bd-thump', 'thud', 0.6, 1.3); t.bang = 0.3; }
        },
        bot(S, t) { return { x: clamp(-(t.w * 1.7 + t.v * 0.55) + (Math.random() - 0.5) * 0.3, -1, 1), p: Math.abs(t.w) > 0.82 && t.cd <= 0 }; },
      },
      arcade: {
        init: t => Object.assign(t, { notes: [], nt: 0.8, combo: 0, flash: 0, miss: 0, best: t.best || 0 }),
        step(S, t, I, dt) {
          t.nt -= dt; t.flash -= dt; t.miss -= dt; if (t.nt <= 0) { t.notes.push({ y: 0, l: Math.floor(Math.random() * 3), b: false }); t.nt = 0.5 + Math.random() * 0.5; }
          for (const q of t.notes) q.y += dt / 1.15;
          for (let i = t.notes.length - 1; i >= 0; i--) if (t.notes[i].y > 1.14) { t.notes.splice(i, 1); t.combo = 0; t.miss = 0.25; noise(S, 0.08); }
          if (I.p) { let best = null; for (const q of t.notes) if (Math.abs(q.y - 1) < 0.11 && (!best || Math.abs(q.y - 1) < Math.abs(best.y - 1))) best = q;
            if (best) { t.notes.splice(t.notes.indexOf(best), 1); t.combo++; t.best = Math.max(t.best, t.combo); unit(S, 0.5 + (t.combo % 5 === 0 ? 1 : 0)); t.flash = 0.18; snd('bd-tick', 'click', 0.5, 1 + Math.min(1, t.combo * 0.05)); }
            else { t.combo = 0; t.miss = 0.3; noise(S, 0.12); snd('bd-no', 'buzz', 0.25); } }
        },
        bot(S, t) { const q = t.notes.find(q => !q.b && q.y > 0.95); if (q) { q.b = true; return { p: Math.random() < 0.8 }; } return {}; },
      },
      cams: {
        init: t => Object.assign(t, { c: 0, gx: 0, armed: true, cd: 0, flash: 0, miss: 0, eyes: null, acc: 0, botT: 2 }),
        step(S, t, I, dt) {
          t.cd -= dt; t.flash -= dt; t.miss -= dt;
          const m = Math.max(Math.abs(I.rx), Math.abs(I.ry));
          if (t.armed && m > 0.6) { t.armed = false; const h = Math.abs(I.rx) > Math.abs(I.ry); if (camMove(t, h ? Math.sign(I.rx) : 0, h ? 0 : Math.sign(I.ry))) snd('bd-tick', 'click', 0.35); }
          if (m < 0.3) t.armed = true;
          // eyes on it: the one at somebody's door counts first
          t.eyes = watching(S) ? BB.filter(B => sees(CAMS[t.c], B)).sort((a, b) => urgent(b) - urgent(a))[0] || null : null;
          if (t.eyes) { t.eyes.watched = 0.15; t.acc += dt / 2; while (t.acc >= 1) { t.acc -= 1; unit(S, 1); } }
          if (I.p && t.cd <= 0) { if (t.eyes && lure(S, t.eyes)) { t.cd = 6; t.flash = 1; } else { t.cd = 1; t.miss = 0.9; snd('bd-no', 'buzz', 0.3); } }
        },
        bot(S, t, dt) { t.botT -= dt; if (t.botT > 0) return {}; t.botT = 0.7 + Math.random() * 1.1;
          const B = BB.filter(B => out(B) && B.tgt !== S).sort((a, b) => urgent(b) - urgent(a))[0]; if (!B) return {};
          if (sees(CAMS[t.c], B)) return { p: urgent(B) > 1 && t.cd <= 0 };
          t.c = Math.max(0, CAMS.findIndex(c => sees(c, B))); return {}; },
      },
    };

    // ================= BUDDY's mind =================
    const doorAt = (r, v) => W(r, DU, v);
    function route(B, pts) { B.path = pts.map(p => ({ x: p.x, z: p.z })); }
    function exitPts(B) { const r = B.room >= 0 ? ROOMS[B.room] : null; return r ? [doorAt(r, 0.7), doorAt(r, -0.1), doorAt(r, -HW)] : []; }
    function routeToRoom(B, r, end) { route(B, [...exitPts(B), doorAt(r, -HW), doorAt(r, -0.1), ...(end ? [end] : [])]); }
    function move(B, spd, dt) {
      while (B.path.length) { const p = B.path[0], dx = p.x - B.x, dz = p.z - B.z, d = Math.hypot(dx, dz);
        if (d < 0.04) { B.path.shift(); continue; }
        const s = Math.min(d, spd * dt); B.x += dx / d * s; B.z += dz / d * s; B.spd = spd; const want = Math.atan2(-dx, -dz); B.h += wrap(want - B.h) * Math.min(1, dt * 7); B.room = roomAt(B.x, B.z); return false; }
      B.spd = 0; return true;
    }
    const faceTo = (B, x, z, dt) => { B.h += wrap(Math.atan2(-(x - B.x), -(z - B.z)) - B.h) * Math.min(1, dt * 6); };
    const urgent = B => B.st === 'creep' ? 3 : B.st === 'peek' ? 2 : B.st === 'go' ? 1 : 0; // how badly somebody needs this one gone
    const busy = S => BB.some(B => B.tgt === S && ['go', 'peek', 'creep', 'lunge', 'serve'].includes(B.st));
    function chooseTarget(B) {
      const c = SS.filter(S => S.job && S.served <= 0 && !busy(S));
      if (!c.length) return null;
      const w = c.map(S => { const d = Math.abs(W(S.room, DU, 0).x - B.x); return (1 + S.noise * 2.6 + 1.6 / (1 + d / 5)) * (S === B.from ? 0.35 : 1) * (S.job === 'cams' ? 0.7 : 1) * (S.still > 12 ? 0.25 : 1) * (0.6 + Math.random() * 0.8); });
      let sum = w.reduce((a, b) => a + b, 0), r = Math.random() * sum; for (let i = 0; i < c.length; i++) { r -= w[i]; if (r <= 0) return c[i]; } return c[c.length - 1];
    }
    function say(B, S, list) { const line = typeof list === 'string' ? list : pickOf(list); if (S) { S.say = line; S.sayT = 2.8; S.sayC = BCOL[B.k]; } B.say = line; B.sayT = 2.8;
      for (let i = 0; i < 4; i++) ctx.tone({ type: 'square', f0: 300 + Math.random() * 500, f1: 260 + Math.random() * 400, dur: 0.05, vol: 0.025, at: i * 0.07 }); }
    function chime() { [784, 659, 523].forEach((f, i) => ctx.tone({ type: 'triangle', f0: f, f1: f, dur: 0.22, vol: 0.09, at: i * 0.19 })); ctx.tone({ type: 'sine', f0: 262, f1: 250, dur: 0.7, vol: 0.05, at: 0.55 }); }
    function home(B) { const r = ROOMS[0]; routeToRoom(B, r, W(r, 1.9 + B.k * 1.2, 3.3)); B.st = 'home'; B.tgt = null; }
    function leave(B, st = 'leave') { const r = B.room >= 0 ? ROOMS[B.room] : null; route(B, r ? [doorAt(r, 0.7), doorAt(r, -0.1), doorAt(r, -HW)] : []); B.st = st; B.from = B.tgt; B.tgt = null; B.glare = 0; }
    function stagePt(B, f) { const S = B.tgt, d = doorAt(S.room, 0.35), dx = S.px - d.x, dz = S.pz - d.z; return { x: d.x + dx * f, z: d.z + dz * f }; }
    function startGlide(B, f, secs) { const p = stagePt(B, f); B.gx0 = B.x; B.gz0 = B.z; B.gx = p.x; B.gz = p.z; B.glide = secs; B.glideT = secs; }
    function stepBuddy(B, dt) {
      B.watched = Math.max(0, (B.watched || 0) - dt); const shy = B.watched > 0, spd = N.speed * (blackout ? 1.3 : 1) * (lastCall ? 1.2 : 1) * (shy ? 0.6 : 1) * (ctx.test ? 1.3 : 1); // (watched on a camera, it takes its time)
      B.t -= dt * (shy && urgent(B) > 1 ? 0.7 : 1); B.sayT -= dt;
      const S = B.tgt;
      if (S && ['go', 'peek', 'creep'].includes(B.st) && (S.served > 0 || !S.job)) leave(B);
      switch (B.st) {
        case 'off': case 'frozen0': return;
        case 'frozen': if (B.t <= 0) { B.st = 'wait'; B.t = 0.5; } return;
        case 'dock': if (B.faceMode !== 'sleep') drawFace(B, 'sleep'); if (B.t <= 0 && HUNT && phase === 'night') { B.st = 'pick'; drawFace(B, 'smile'); snd('bd-roll', 'click', 0.4); } return;
        case 'home': if (move(B, spd, dt)) { B.st = 'dock'; B.t = 2.5; } return;
        case 'wait': if (B.t <= 0) B.st = HUNT ? 'pick' : 'homing'; if (B.st === 'homing') home(B); return;
        case 'pick': { const back = B.back; B.back = null; const s = back && back.job && back.served <= 0 && !busy(back) ? back : chooseTarget(B); if (!s) { B.st = 'wait'; B.t = 1.2; return; } B.tgt = s; B.again = s === back; B.feint = !B.again && Math.random() < (ni ? 0.26 : 0.12); routeToRoom(B, s.room, doorAt(s.room, 0.35)); B.st = 'go'; if (B.faceMode !== 'smile') drawFace(B, 'smile'); return; }
        case 'go': if (move(B, spd, dt)) { B.st = 'peek'; B.t = N.peek * (0.8 + Math.random() * 0.4) * (blackout ? 0.8 : 1); drawFace(B, 'stare'); chime(); say(B, S, B.again ? SAY.again : SAY.peek); ctx.vibrate(S.seat, 160); ctx.status(S.seat, { msg: 'BUDDY IS HERE. HOLD LIGHT.' }); } return;
        case 'peek': faceTo(B, S.px, S.pz, dt); if (B.t <= 0) { if (B.feint) { say(B, S, SAY.feint); drawFace(B, 'smile'); if (ni && Math.random() < 0.55) B.back = S; leave(B); } else { B.st = 'creep'; B.stage = 0; B.t = N.stage * (blackout ? 0.75 : 1); drawFace(B, 'grin'); } } return;
        case 'creep':
          faceTo(B, S.px, S.pz, dt);
          if (B.glide > 0) { B.glide -= dt; const k = ease(1 - Math.max(0, B.glide) / B.glideT); B.x = B.gx0 + (B.gx - B.gx0) * k; B.z = B.gz0 + (B.gz - B.gz0) * k; B.room = roomAt(B.x, B.z); return; }
          if (B.t <= 0) { B.stage++; if (B.stage >= 3) { B.st = 'lunge'; startGlide(B, 1 - 0.55 / Math.hypot(S.px - B.x, S.pz - B.z), 0.22); ctx.tone({ type: 'sawtooth', f0: 140, f1: 60, dur: 0.25, vol: 0.12 }); return; }
            startGlide(B, [0, 0.38, 0.7][B.stage], 0.32); B.t = N.stage * (blackout ? 0.75 : 1); snd('bd-roll', 'thud', 0.5, 0.7); ctx.vibrate(S.seat, 90); if (B.stage === 1) say(B, S, SAY.creep); }
          return;
        case 'lunge': { B.glide -= dt; const k = ease(1 - Math.max(0, B.glide) / B.glideT); B.x = B.gx0 + (B.gx - B.gx0) * k; B.z = B.gz0 + (B.gz - B.gz0) * k; faceTo(B, S.px, S.pz, dt * 3); if (B.glide <= 0) grab(B, S); return; }
        case 'serve': faceTo(B, S ? S.px : B.x, S ? S.pz : B.z - 1, dt); if (B.faceMode === 'grin' && B.t < 2.8 - SCARE_T) drawFace(B, 'happy'); if (B.t <= 0) { drawFace(B, 'smile'); leave(B); } return;
        case 'leave': if (move(B, spd, dt)) { B.st = 'wait'; B.t = B.back ? 0.9 : (0.5 + Math.random() * 1.2) * N.rest; } return;
        case 'flee': if (move(B, 3.4, dt)) { B.st = 'wait'; B.t = (1 + Math.random() * 1.6) * N.rest; drawFace(B, 'smile'); } if (Math.random() < dt * 10) drawFace(B, 'glitch'); return;
        case 'lure': if (move(B, Math.max(2.6, N.speed * 1.2), dt)) { B.st = 'look'; B.t = 2.2; drawFace(B, 'stare'); } return;
        case 'look': B.h += Math.sin(T * 2.2 + B.k) * dt * 1.5; if (B.t <= 0) B.st = 'wait'; return;
      }
    }
    function repel(B, S) {
      S.repels++; S.linger = 0.6; B.glare = 0; drawFace(B, 'glitch'); say(B, S, SAY.flee); snd('bd-glitch', 'buzz', 0.7); ctx.tone({ type: 'sawtooth', f0: 900, f1: 120, dur: 0.5, vol: 0.06 });
      feed(`${S.seat.name} SENT ${BNAME[B.k]} AWAY`); leave(B, 'flee'); ctx.status(S.seat, { msg: 'BUDDY IS GONE. LET GO.' }); ctx.vibrate(S.seat, 40);
    }
    function grab(B, S) {
      B.st = 'serve'; B.t = 2.8; drawFace(B, 'grin'); B.armT = 1;
      S.servedN++; S.served = SERVE_T; S.scare = SCARE_T; S.scareB = B; S.light = false; S.look = 0; S.shake = 1.2;
      const back = Math.min(20, clock); clock -= back;
      snd('bd-scare', 'thud', 1); snd('bd-glitch2', 'buzz', 0.8); ctx.noise({ dur: 0.45, vol: 0.22, f: 2600 }); ctx.tone({ type: 'sawtooth', f0: 220, f1: 55, dur: 0.6, vol: 0.14 });
      ctx.vibrate(S.seat, 700); say(B, S, SAY.serve);
      feed(`${BNAME[B.k]} GOT ${S.seat.name}${back > 0 ? '. CLOCK GOES BACK 20 MIN.' : ''}`, true);
      S.chug = 0; S.hot = -1; ctx.screen(S.seat, { kind: 'one', label: { label: 'CHUG', sub: `${BNAME[B.k]} GOT YOU! Tap fast to get up` } });
      const crew = SS.filter(x => x.job); if (crew.length > 1 && crew.every(x => x.served > 0)) loseNight('BUDDY GOT EVERYBODY');
    }
    function lure(S, B) { // a noise at the far end of the hall: the BUDDY on this camera goes to see what that was
      if (['serve', 'flee', 'frozen', 'off', 'lunge', 'dock', 'home', 'lure', 'look'].includes(B.st)) return false;
      ctx.tone({ type: 'square', f0: 520, f1: 880, dur: 0.18, vol: 0.06 }); ctx.tone({ type: 'square', f0: 880, f1: 520, dur: 0.18, vol: 0.06, at: 0.2 });
      const was = B.tgt, saving = was && was !== S && urgent(B) > 1, x = B.x > 0 ? -11.5 : 11.5;
      route(B, [...exitPts(B), { x, z: 0 }]); B.st = 'lure'; B.from = B.tgt; B.tgt = null; B.back = null; B.glare = 0; drawFace(B, 'stare'); say(B, null, 'WHAT WAS THAT?');
      if (saving) { S.saves++; feed(`${S.seat.name}'S CAMERAS SAVED ${was.seat.name}`); ctx.status(was.seat, { msg: `${S.seat.name} SAVED YOU` }); } else unit(S, 1);
      return true;
    }
    function reboot(S) { rebootT = 6; for (const B of BB) if (!['off', 'dock', 'home', 'serve'].includes(B.st)) { if (B.tgt && B.tgt !== S && ['peek', 'creep', 'lunge'].includes(B.st)) S.saves++; B.back = null; B.path = []; B.prev = B.st; B.st = 'frozen'; B.t = 6; B.tgt = null; drawFace(B, 'load', '0'); }
      feed(`${S.seat.name} HACKED BUDDY`, true); big('BUDDY IS OFF', `${S.seat.name} hacked it. Off for 6 seconds.`, 2.4); snd('bd-glitch', 'buzz', 0.8); }

    // ================= views: a rectangle of the TV each =================
    const TOP = 0.08;
    hud.innerHTML = `<div class="bd-panels"></div><div class="bd-top"><div class="nt"></div><div class="clk"><b>12:00 AM</b><i><em></em></i></div><div class="pw"><small>POWER</small><i><em></em></i><b></b></div></div><div class="bd-feed"></div><div class="bd-big"></div><div class="bd-fade"></div>`;
    const el = { panels: hud.querySelector('.bd-panels'), top: hud.querySelector('.bd-top'), nt: hud.querySelector('.bd-top .nt'), clk: hud.querySelector('.clk b'), clkBar: hud.querySelector('.clk em'), pw: hud.querySelector('.pw em'), pwT: hud.querySelector('.pw b'), pwBox: hud.querySelector('.pw'), feed: hud.querySelector('.bd-feed'), big: hud.querySelector('.bd-big'), fade: hud.querySelector('.bd-fade') };
    // the grain is white specks by their alpha: no blend mode, which made the browser put the whole picture together twice
    const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), im = x.createImageData(128, 128); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = v * v / 255; } x.putImageData(im, 0, 0); return c.toDataURL(); })();
    hud.style.setProperty('--bd-grain', `url(${grain})`);
    const BFOV = buddyCam.fov;
    let views = [], cells = [], Wd = innerWidth, Ht = innerHeight;
    function layout() {
      const k = n === 1 ? 3 : n <= 4 ? 4 : n === 5 ? 6 : n === 6 ? 8 : 9;
      if (n === 1) cells = [[0, TOP, 2 / 3, 1 - TOP], [2 / 3, TOP, 1 / 3, (1 - TOP) / 2], [2 / 3, TOP + (1 - TOP) / 2, 1 / 3, (1 - TOP) / 2]];
      else { const c = k === 4 ? 2 : 3, rows = k <= 6 ? 2 : 3; cells = []; for (let r = 0; r < rows; r++) for (let q = 0; q < c; q++) cells.push([q / c, TOP + r * (1 - TOP) / rows, 1 / c, (1 - TOP) / rows]);
        if (k === 8) { cells.length = 7; cells[6][2] = 2 / 3; cells.push([2 / 3, cells[6][1], 1 / 3, cells[6][3]]); } } // six friends: BUDDY's own eyes get the wide one along the bottom
      return k;
    }
    function widgetHtml(job) {
      switch (job) {
        case 'breaker': return `<div class="w-dial"><div class="arc"></div><div class="zn"></div><div class="nd"></div></div><div class="w-res"></div>`;
        case 'keg': return `<div class="w-glass"><div class="ln a"></div><div class="ln b"></div><div class="beer"><i></i></div></div><div class="w-res"></div>`;
        case 'furnace': return `<div class="w-therm"><div class="band"></div><div class="hot"></div><div class="mk"></div></div><div class="w-res"></div>`;
        case 'laptop': return `<div class="w-code"><span></span><span></span><span></span><span></span><kbd>ENTER</kbd></div><div class="w-hack"><small>HACK</small><i><em></em></i></div>`;
        case 'washer': return `<div class="w-bal"><div class="mid"></div><div class="dot"></div></div><div class="w-res"></div>`;
        case 'arcade': return `<div class="w-lane"><div class="hl"></div></div><div class="w-res"></div>`;
        case 'cams': return `<div class="w-map">${CAMS.map((c, i) => `<i data-c="${i}" style="grid-row:${c.gy + 1};grid-column:${c.gy === 1 ? (c.id === 'stairs' ? '9' : c.id === 'hallW' ? '1/5' : '5/9') : `${c.gx * 2 + 1}/span 2`}"></i>`).join('')}</div><div class="w-res"></div>`;
      }
      return '';
    }
    function buildViews() {
      const k = layout(); el.panels.innerHTML = '';
      const spares = ['buddy', 'hallE', 'stairs', 'hallW'];
      views = [];
      SS.forEach((S, i) => {
        const p = document.createElement('div'); p.className = 'bd-p job'; p.style.setProperty('--pc', ctx.color(S.seat)); p.dataset.job = S.job || '';
        p.innerHTML = `<div class="cctv"><b>● REC</b><span class="cn"></span></div><div class="tag"><b>${esc(S.seat.name)}</b><span>${esc(S.job ? JOBS[S.job].name : '')}</span></div><div class="wid">${widgetHtml(S.job)}</div><div class="batt"><i></i></div><div class="lt">LIGHT</div><div class="noisy">TOO LOUD</div><div class="shine"><b>HOLD IT ON BUDDY</b><i><em></em></i></div><div class="say"></div><div class="dng"></div><div class="hint">${esc(S.job ? JOBS[S.job].hint : '')}</div><div class="scare"><b>HEY BUDDY</b></div><div class="srv"><b>CAUGHT</b><div class="cup"><em></em></div><small class="why"></small></div><div class="pop">+</div>`;
        el.panels.appendChild(p); const v = { kind: 'job', S, p, q: grab$(p), cell: cells[i], txt: {} }; v.w = v.q.wid ? Object.fromEntries(['w-dial', 'nd', 'w-glass', 'beer', 'w-therm', 'mk', 'w-code', 'w-bal', 'dot', 'w-lane', 'w-map'].map(k => [k, v.q.wid.querySelector('.' + k)]).filter(e => e[1])) : {};
        v.w.code = v.w['w-code'] ? [...v.w['w-code'].querySelectorAll('span')] : []; v.w.kbd = v.q.wid.querySelector('kbd'); v.w.hack = v.q.wid.querySelector('.w-hack em'); v.w.map = v.w['w-map'] ? [...v.w['w-map'].children] : []; v.w.shine = v.q.shine.querySelector('em'); v.w.cup = v.q.srv.querySelector('.cup em'); v.w.notes = []; views.push(v);
      });
      for (let i = SS.length; i < k; i++) {
        const id = spares[i - SS.length] || 'hallW', p = document.createElement('div');
        if (id === 'buddy') { p.className = 'bd-p bcam'; p.innerHTML = `<div class="osd"><b>BUDDY.EXE</b><span class="st"></span></div><div class="ret"></div><div class="tg"></div><div class="say"></div>`; }
        else { const c = camById(id); p.className = 'bd-p cam'; p.innerHTML = `<div class="osd"><b>● REC</b><span>CAM ${CAMS.indexOf(c) + 1} · ${esc(c.name)}</span></div><div class="ts"></div>`; }
        el.panels.appendChild(p); views.push({ kind: id === 'buddy' ? 'buddy' : 'cam', id, p, q: grab$(p), cell: cells[i], txt: {} });
      }
      place();
    }
    function grab$(p) { const q = {}; for (const e of p.querySelectorAll('[class]')) { const c = e.className.split(' ')[0]; if (!q[c]) q[c] = e; } return q; }
    function place() {
      for (const v of views) { const [x, y, w, h] = v.cell; v.rect = [x * Wd, y * Ht, w * Wd, h * Ht]; Object.assign(v.p.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); v.aspect = (w * Wd) / (h * Ht); }
    }

    // ================= nights =================
    function big(t, s = '', secs = 2.2) { el.big.innerHTML = `${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}`; el.big.classList.remove('pop'); void el.big.offsetWidth; el.big.classList.add('pop'); bigT = secs; }
    let bigT = 0;
    function feed(t, hot = false) { const d = document.createElement('div'); d.textContent = t; if (hot) d.className = 'hot'; el.feed.prepend(d); while (el.feed.children.length > 3) el.feed.lastChild.remove(); setTimeout(() => d.classList.add('old'), 3200); }
    // the phone: your job's button and LIGHT. While BUDDY is at your door the page itself turns red (the same screen with new words, so a held thumb stays held)
    function jobScreen(S, hot = 0) { const j = JOBS[S.job]; S.hot = hot; ctx.screen(S.seat, { kind: 'stick', hint: j.stick ? j.hint.replace(/\..*/, '') : 'No stick for this job', buttons: [{ label: j.btn, sub: j.sub }, hot ? { label: 'LIGHT!', sub: 'hold: BUDDY is at your door' } : { label: 'LIGHT', sub: 'hold: scare BUDDY away' }], theme: hot ? { acc: '#FFD23A', bg: '#5A0716' } : {} }); if (!hot) ctx.status(S.seat, { msg: `YOUR JOB: ${j.name}` }); }
    function startNight() {
      ni++; N = { ...(NIGHTS[Math.min(ni, NIGHTS.length - 1)]) }; if (ni >= NIGHTS.length) { N.speed *= 1 + 0.1 * (ni - 2); N.stage *= 0.92; N.line = 'BUDDY NEVER SLEEPS'; }
      hunters = n < 3 ? 1 : clamp(Math.round(n / 3.5 + ni * 0.5), 1, 3); if (ni === 2 && hunters < 2) N.line = 'BUDDY STOPPED CHARGING';
      N.rest *= n === 1 ? 3.5 : Math.max(1, Math.pow(hunters / n / 0.42, 1.5)); if (n < 4) N.stage *= n === 1 ? 1.55 : 1.15; // (few friends: every visit lands on the same two)
      phase = 'intro'; pt = ctx.test ? 1.2 : 5; tN = 0; clock = 0; power = 1; blackout = false; lastHalf = -1; rebootT = 0; lastCall = false;
      // jobs: everyone moves to a new one each night
      for (const S of SS) { S.job = null; S.room = null; }
      // the breaker is always on (it is the power); the other jobs on the table change from night to night, and everyone moves along one
      { const rest = JOB_ORDER.slice(1), m = Math.min(rest.length, order.length - 1), jobs = ['breaker', ...Array.from({ length: m }, (_, j) => rest[(ni * m + j) % rest.length])];
        order.forEach((S, k) => { S.job = jobs[(k + ni) % jobs.length]; });
        if (n === 1) { S0.job = ['breaker', 'keg', 'laptop', 'washer', 'furnace'][ni % 5]; if (S0.job !== 'breaker') N.drain = 0; } } // alone you get a new job each night too, and the power looks after itself
      stationIn.fill(-1); served0 = SS.reduce((a, S) => a + S.servedN, 0);
      SS.forEach(S => { if (!S.job) { S.ch.root.visible = false; return; } S.room = RM[JOBS[S.job].room]; stationIn[S.room.i] = S.i; const p = W(S.room, PU, PV); S.px = p.x; S.pz = p.z; S.yaw0 = S.room.yaw0 + 0.2; const d = doorAt(S.room, 0); S.doorYaw = Math.atan2(-(d.x - S.px), -(d.z - S.pz));
        S.t = {}; JOB[S.job].init(S.t); S.look = 0; S.light = false; S.batt = 1; S.served = 0; S.scare = 0; S.noise = 0; S.say = ''; S.sayT = 0; S.still = 0; S.done = 0; S.linger = 0;
        S.ch.root.position.set(S.px, 0, S.pz); S.ch.root.visible = true; jobScreen(S); });
      BB = BUD.slice(0, hunters); BUD.forEach((B, k) => { B.on = k < hunters; B.root.visible = B.on; const p = W(ROOMS[0], 1.9 + k * 1.2, 3.3); Object.assign(B, { x: p.x, z: p.z, h: PI, room: 0, st: 'dock', t: N.calm * (ctx.test ? 0.2 : 1) + k * 3, path: [], tgt: null, from: null, back: null, watched: 0, glare: 0, stage: 0, glide: 0 }); drawFace(B, 'sleep'); });
      lockM.color.set(0xff2030);
      buildViews(); el.nt.innerHTML = `NIGHT <b>${ni + 1}</b>/${NN}`;
      big(`NIGHT ${ni + 1}`, hunters > 1 && ni > 0 ? `${N.line}. ${hunters} BUDDIES NOW.` : N.line, ctx.test ? 1.2 : 4.4);
      el.fade.classList.remove('on'); el.feed.innerHTML = '';
      ctx.tone({ type: 'sine', f0: 110, f1: 55, dur: 1.4, vol: 0.18 });
      // a new job for everyone every night: the night waits until they have read it
      ctx.brief({ title: `NIGHT ${ni + 1} OF ${NN}`, text: 'Your phone has your job. BUDDY at your door? Hold LIGHT.', each: s => { const S = SS.find(x => x.seat === s), j = S && S.job && JOBS[S.job]; return j ? { title: `YOUR JOB: ${j.name}`, body: `${j.tell}\nLIGHT: hold if BUDDY is at your door` } : {}; } });
    }
    function dawn() {
      phase = 'dawn'; pt = ctx.test ? 1.6 : 6; nightsWon++; nightLost.push(false);
      for (const B of BB) { B.st = 'off'; drawFace(B, ni + 1 >= NN ? 'text' : 'sleep', 'SEE YOU TONIGHT'); }
      lockM.color.set(0x30ff60); snd('bd-bell', 'ding', 1); for (let k = 0; k < 4; k++) ctx.tone({ type: 'square', f0: 1320, f1: 1320, dur: 0.12, vol: 0.06, at: k * 0.25 });
      big('6:00 AM', ni + 1 >= NN ? 'THE DOOR IS OPEN' : `NIGHT ${ni + 1} SURVIVED. PEOPLE CAUGHT: ${SS.reduce((a, S) => a + S.servedN, 0) - served0}`, ctx.test ? 1.4 : 5);
      for (const S of SS) if (S.job) { S.served = 0; S.scare = 0; ctx.screen(S.seat, { kind: 'wait', title: '6:00 AM', body: ni + 1 >= NN ? 'The door is open. You made it out.' : `Night ${ni + 1} is over. Next night: a new job.` }); }
    }
    function loseNight(why) {
      if (phase !== 'night') return; phase = 'lost'; pt = ctx.test ? 1.6 : 6; lost++; nightLost.push(true);
      for (const B of BB) { B.st = 'off'; drawFace(B, 'text', 'PARTY FOREVER'); }
      big(`${BNAME[0]} WINS NIGHT ${ni + 1}`, why, ctx.test ? 1.4 : 5); snd('bd-scare', 'thud', 1); ctx.tone({ type: 'sawtooth', f0: 180, f1: 40, dur: 1.6, vol: 0.16 });
      for (const S of SS) if (S.job) ctx.screen(S.seat, { kind: 'wait', title: 'BUDDY WINS', body: `${why}. Everyone drinks 1.` });
    }
    function finish() {
      phase = 'over'; const rows = SS.map(S => ({ S, pts: Math.round(S.work) + S.repels * 3 + S.saves * 3 - S.servedN * 3 }));
      const topW = Math.max(...SS.map(S => S.work)), bestP = Math.max(...rows.map(r => r.pts));
      G.results = rows.map(({ S, pts }) => {
        const take = Math.min(5, Math.min(4, S.servedN) + lost), worker = topW > 0 && S.work === topW, give = Math.min(3, (worker ? 2 : 0) + (S.servedN === 0 && (S.work >= 3 || S.repels) ? 1 : 0));
        const note = worker ? `Hardest worker (${Math.round(S.work)} jobs)` : S.servedN ? `Caught ${S.servedN}×` : S.repels ? `Never caught. Sent BUDDY away ${S.repels}×` : 'Never caught';
        return { id: S.seat.uid, take, give, win: pts === bestP, note };
      });
      const most = SS.slice().sort((a, b) => b.servedN - a.servedN)[0], clean = SS.filter(S => S.servedN === 0);
      G.headline = `${lost ? `BUDDY won ${lost} night${lost > 1 ? 's' : ''}` : 'The crew made it to 6 AM'}. ${most && most.servedN ? `${most.seat.name} got caught ${most.servedN}×` : 'Nobody got caught'}${clean.length && most && most.servedN ? `, ${clean[0].seat.name} never did` : ''}`;
      G.done = true;
    }

    // ================= each station, each frame =================
    const ZERO = { x: 0, y: 0, rx: 0, ry: 0, a: false, p: false, light: false };
    function threatOn(S) { return BB.find(B => B.tgt === S && ['peek', 'creep', 'lunge'].includes(B.st)); }
    function botInput(S, dt) {
      const B = threatOn(S), b = S.bot; let light = false;
      if (B && B.st !== 'lunge') { if (b.r <= 0 && !b.on) { b.on = true; b.r = 0.45 + Math.random() * 1.2 + (Math.random() < 0.25 + ni * 0.06 ? 1.6 + Math.random() * 1.4 : 0); } b.r -= dt; light = b.r <= 0 && S.batt > 0.04; }
      else { b.on = false; b.r = 0; }
      if (light) return { ...ZERO, light: true };
      const j = JOB[S.job].bot(S, S.t, dt) || {};
      return { x: j.x || 0, y: 0, rx: j.x || 0, ry: 0, a: !!j.a, p: !!j.p, light: false };
    }
    function stepStation(S, dt) {
      if (!S.job) return;
      S.noise = Math.max(0, S.noise - dt * 0.22); S.shake = Math.max(0, S.shake - dt * 2); S.pop = Math.max(0, S.pop - dt); S.sayT -= dt;
      if (S.scare > 0) { S.scare -= dt; }
      if (S.served > 0) { S.served -= dt; if (S.served <= 0 && phase === 'night') { S.served = 0; jobScreen(S); ctx.status(S.seat, { msg: 'BACK TO WORK' }); } }
      let I = ZERO;
      if (phase === 'night' && S.served <= 0) { const k = S.seat.bot ? null : ctx.ctl(S.seat);
        if (k) I = { x: k.x, y: k.y, rx: k.rx ?? k.x, ry: k.ry ?? k.y, a: k.down(0), p: k.pressed(0), light: k.down(1) }; else I = botInput(S, dt); }
      // a phone nobody touches: it earns nothing after a few seconds, and BUDDY would rather find somebody who is awake
      S.still = S.seat.bot || I.a || I.p || I.light || Math.hypot(I.rx, I.ry) > 0.2 ? 0 : S.still + dt;
      // on the floor: every CHUG gets you up sooner, but never in less than two seconds
      if (S.served > 0 && S.scare <= 0 && phase === 'night') { const k = S.seat.bot ? null : ctx.ctl(S.seat); if (k ? k.pressed(0) : S.seat.bot && Math.random() < dt * 4) { S.chug = 0.18; S.still = 0; S.served = Math.max(0.01, S.served - 0.4); snd('bd-clink', 'click', 0.35, 0.8 + Math.random() * 0.4); ctx.vibrate(S.seat, 15); } }
      S.chug = Math.max(0, S.chug - dt); S.linger = Math.max(0, S.linger - dt);
      const hot = S.served <= 0 && phase === 'night' && threatOn(S) ? 1 : 0; if (S.served <= 0 && phase === 'night' && hot !== S.hot) jobScreen(S, hot);
      // the flashlight: hold to turn round and shine
      const want = I.light && S.batt > (S.light ? 0 : 0.08);
      if (I.light && !want && !S.clicked) { S.clicked = true; ctx.tone({ type: 'square', f0: 2200, f1: 2200, dur: 0.02, vol: 0.05 }); ctx.tone({ type: 'square', f0: 2200, f1: 2200, dur: 0.02, vol: 0.05, at: 0.12 }); }
      if (!I.light) S.clicked = false;
      if (want && !S.light) ctx.tone({ type: 'square', f0: 1800, f1: 1600, dur: 0.03, vol: 0.05 });
      S.light = want; S.look = clamp(S.look + (S.light ? dt * 5 : S.linger > 0 ? 0 : -dt * 4), 0, 1); // (you watch it go for a moment)
      S.batt = clamp(S.batt + (S.light ? -dt * 0.11 : dt * 0.055), 0, 1);
      if (phase === 'night') JOB[S.job].step(S, S.t, S.look < 0.5 && S.served <= 0 ? I : { ...ZERO }, dt);
      // shining on BUDDY: it backs off
      for (const B of BB) if (B.tgt === S && (B.st === 'peek' || B.st === 'creep')) {
        if (S.light && S.look > 0.75) { B.glare += dt; S.lit = 0.2; if (B.faceMode !== 'squint' && B.faceMode !== 'glitch') drawFace(B, 'squint'); if (B.glare >= N.glare) repel(B, S); }
        else { B.glare = Math.max(0, B.glare - dt * 0.4); if (B.faceMode === 'squint') drawFace(B, B.st === 'creep' ? 'grin' : 'stare'); }
      }
      S.lit -= dt;
      // the body at the job (only other views see it)
      const ch = S.ch, th = threatOn(S);
      ch.st.move = S.served > 0 ? 'drink' : phase === 'dawn' ? 'cheer' : th && th.st !== 'peek' ? 'panic' : 'stand';
      ch.root.rotation.y = (S.look > 0.4 ? S.doorYaw : S.yaw0) + PI; ch.update(T, dt);
    }
    // ----- where each station's eyes point -----
    const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
    function aimStation(S) {
      const cam = S.cam, th = threatOn(S);
      if (S.scare > 0 && S.scareB) { const B = S.scareB, dd = 0.48 + 0.55 * ease(clamp(S.scare / SCARE_T - 0.35, 0, 1)), hx = B.x - Math.sin(B.h) * dd, hz = B.z - Math.cos(B.h) * dd, sh = S.shake * 0.04;
        cam.position.set(hx + (Math.random() - 0.5) * sh, 1.84 + (Math.random() - 0.5) * sh, hz); cam.rotation.set(-0.06, B.h + PI + (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.1); cam.fov = 58; return; }
      if (S.served > 0) { // on your back: the lamp swings, BUDDY rolls off
        cam.position.set(S.px, 0.34 + S.chug * 0.25, S.pz); cam.rotation.set(0.62 + Math.sin(T * 1.1) * 0.06 + S.chug * 0.5, S.doorYaw + Math.sin(T * 0.8) * 0.16, 0.3 + Math.sin(T * 0.9 + 1) * 0.16); cam.fov = 74; S.hand.visible = false; return; }
      let ty = S.doorYaw, tp = -0.02;
      if (th) { const hx = th.x, hz = th.z; ty = Math.atan2(-(hx - S.px), -(hz - S.pz)); tp = Math.atan2(1.6 - EYE, Math.max(0.6, Math.hypot(hx - S.px, hz - S.pz))); }
      const k = ease(S.look), sway = Math.sin(T * 0.7 + S.i) * 0.012, sh = S.shake * 0.03;
      cam.position.set(S.px + (Math.random() - 0.5) * sh, EYE + Math.sin(T * 1.3 + S.i) * 0.006 + (Math.random() - 0.5) * sh, S.pz);
      cam.rotation.set(-0.22 + (tp + 0.22) * k + sway * 0.5, S.yaw0 + wrap(ty - S.yaw0) * k + sway, 0); cam.fov = 64;
      // the flashlight comes up into view while you shine
      S.hand.position.set(0.2 - k * 0.06, -0.62 + k * 0.42, -0.42); S.hand.rotation.set(0.05 + (1 - k) * 0.6, -0.08, 0); S.hand.visible = k > 0.02; S.beam.visible = S.light;
      S.beam.material.opacity = S.light ? 0.045 + Math.random() * 0.01 : 0;
    }

    // ----- lamps flicker when BUDDY is close, go out in a blackout -----
    const lampK = new Array(8).fill(1); let hallK = 1;
    function stepLamps(dt) {
      for (const r of ROOMS) { const d = doorAt(r, 0); let near = 0; for (const B of BB) { if (!B.on || B.st === 'off' || B.st === 'dock') continue; const dd = B.room === r.i ? 0 : Math.hypot(B.x - d.x, B.z - d.z); near = Math.max(near, clamp(1 - dd / 4.5, 0, 1)); }
        let k = phase === 'dawn' ? 1.8 : blackout ? 0 : 1; if (power < 0.25 && !blackout) k *= Math.random() < 0.08 ? 0.2 : 1; if (near > 0 && Math.random() < near * 0.25) k *= 0.15 + Math.random() * 0.4; lampK[r.i] += (k - lampK[r.i]) * Math.min(1, dt * 25); }
      const hk = phase === 'dawn' ? 1.6 : blackout ? 0.05 : power < 0.25 ? (Math.random() < 0.1 ? 0.2 : 0.8) : 1; hallK += (hk - hallK) * Math.min(1, dt * 20);
    }

    // ----- drawing: every view in its own rectangle -----
    // two lamps light a view: in a room its own lamp and the hall bulb nearest its door (so the doorway is backlit); in the hall the two bulbs nearest the camera
    const _bb = [0, 0], byDist = x => { let a = 0, b = 0, da = 1e9, db = 1e9; for (const h of HALL_BULBS) { const d = Math.abs(h - x); if (d < da) { b = a; db = da; a = h; da = d; } else if (d < db) { b = h; db = d; } } _bb[0] = a; _bb[1] = b; return _bb; };
    function setLights(roomI, camPos, S) {
      if (roomI >= 0) { const r = ROOMS[roomI], p = W(r, 3.4, 1.75); lamp.position.set(p.x, 2.2, p.z); lamp.intensity = 9 * lampK[roomI]; lamp.color.setHex(phase === 'dawn' ? 0xfff4e0 : r.lc); if (blackout) { lamp.color.setHex(0xff2418); lamp.intensity = 2.6 + 1.1 * Math.sin(T * 3); } // (the emergency light: dark, never a black screen)
        const hp = W(r, DU - 1.3, -HW); lamp2.position.set(hp.x, 2.3, 0); lamp2.intensity = 5.5 * hallK; } // the stretch of hall you see through your door
      else { const [a, b] = byDist(Math.min(camPos.x, X1)), red = phase !== 'dawn' && (lastCall || blackout); lamp.color.setHex(red ? 0xff3a20 : 0xffc27a); lamp.position.set(a, 2.35, 0); lamp.intensity = blackout ? 2 : 6.5 * hallK; lamp2.position.set(b, 2.35, 0); lamp2.intensity = 5 * hallK; }
      lamp2.color.setHex(phase !== 'dawn' && (lastCall || blackout) ? 0xff3a20 : 0xffd8a0); if (blackout) lamp2.intensity = 2.2 + 0.9 * Math.sin(T * 3 + 1); // red in the hall: last call
      hemi.intensity = phase === 'dawn' ? 1.6 : blackout ? 0.3 : 0.62;
      if (S && S.light) { torch.intensity = 46; torch.position.copy(S.cam.position); torch.position.y -= 0.12; S.cam.getWorldDirection(_v); torch.target.position.copy(S.cam.position).addScaledVector(_v, 4); torch.target.updateMatrixWorld(); }
      else torch.intensity = 0;
    }
    function poseBuddies(dt) {
      BUD.forEach((B, k) => { const L = glowL[k]; if (!B.on) { L.intensity = 0; return; }
        const frozen = B.st === 'frozen' || B.st === 'off', bob = frozen ? 0 : Math.sin(T * 9 + k) * 0.012 * (B.spd > 0 ? 1 : 0.2);
        B.root.position.set(B.x, bob, B.z); B.root.rotation.y = B.h; B.root.rotation.z = frozen ? 0 : Math.sin(T * 1.7 + k) * 0.02;
        const tilt = B.st === 'creep' || B.st === 'peek' ? 0.32 + Math.sin(T * 3) * 0.08 : B.st === 'look' ? Math.sin(T * 2) * 0.4 : B.st === 'off' || B.st === 'dock' ? 0.12 : 0.08;
        B.headG.rotation.set(B.st === 'dock' || B.st === 'off' ? 0.35 : B.st === 'lunge' || B.st === 'serve' ? -0.15 : 0, 0, tilt);
        const reach = B.st === 'lunge' || B.st === 'serve' ? 1.35 : B.st === 'creep' ? 0.55 + B.stage * 0.25 + Math.sin(T * 4) * 0.06 : B.st === 'flee' ? -0.3 : B.st === 'peek' ? 0.2 : Math.sin(T * 1.4 + k) * 0.06;
        B.armG.rotation.x += (reach - B.armG.rotation.x) * Math.min(1, dt * 10);
        const hy = 1.86 + bob; L.position.set(B.x - Math.sin(B.h) * 0.35, hy, B.z - Math.cos(B.h) * 0.35);
        L.intensity = B.st === 'off' ? 0.3 : B.st === 'dock' ? 0.5 : B.faceMode === 'glitch' ? 0.6 + Math.random() * 3 : 2.4;
        if (B.st === 'frozen') { const f = clamp(1 - B.t / 6, 0, 1); if (Math.floor(f * 20) !== Math.floor((B.faceTxt || 0) * 20)) drawFace(B, 'load', String(f)); }
      });
    }
    function drawViews(r) {
      const ac = r.autoClear, ar = r.info.autoReset, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.autoClear = false; r.info.autoReset = false; r.setScissorTest(true); r.setClearColor(0x000000, 1);
      world.updateMatrixWorld(); world.matrixWorldAutoUpdate = false; // once for all the views (the lamps that move from view to view are done as they move)
      for (const v of views) {
        const [x, y, w, h] = v.rect, g = 2; r.setViewport(x + g, Ht - y - h + g, w - g * 2, h - g * 2); r.setScissor(x + g, Ht - y - h + g, w - g * 2, h - g * 2); r.clear();
        let cam = null, roomI = -1, S = null;
        if (v.kind === 'job') { S = v.S; if (!S.job) continue;
          if (watching(S) && S.scare <= 0 && phase !== 'intro') { const C = CAMS[S.t.c || 0]; cam = C.cam; roomI = C.room; S = null; } else { cam = S.cam; roomI = S.room.i; } }
        else if (v.kind === 'buddy') { const B = BB[0]; if (!B) continue; cam = buddyCam; roomI = B.room; }
        else { const C = camById(v.id); cam = C.cam; roomI = C.room; }
        if (v.kind === 'buddy') cam.fov = v.aspect > 2.5 ? 52 : BFOV; else if (S) cam.fov += clamp(1.8 - v.aspect, 0, 0.6) * 14; // (a taller panel sees as much from side to side)
        cam.aspect = v.aspect; cam.updateProjectionMatrix();
        // what this view can see: the house, the props of the job in its room, whoever works in its room, and your own hand
        let mask = 1; if (roomI >= 0) { mask |= 1 << (L_JOB + roomI); const k = stationIn[roomI]; if (k >= 0 && (!S || S.scare > 0)) mask |= 1 << (L_CH + k); }
        if (S) mask |= 1 << (L_HAND + S.i); cam.layers.mask = mask;
        for (const B of BUD) B.root.visible = B.on && (roomI >= 0 ? B.room === roomI || B.room < 0 : B.room < 0 || Math.abs(B.z) - HW < 1.7);
        setLights(roomI, cam.position, S);
        lamp.updateMatrixWorld(true); lamp2.updateMatrixWorld(true); torch.updateMatrixWorld(true); if (cam.parent) cam.updateMatrixWorld(true);
        r.render(world, cam);
      }
      world.matrixWorldAutoUpdate = true;
      for (const B of BUD) B.root.visible = B.on;
      r.setScissorTest(false); r.setViewport(0, 0, Wd, Ht); r.autoClear = ac; r.info.autoReset = ar; r.setClearColor(cc, ca);
    }
    scene.onAfterRender = r => { try { drawViews(r); } catch (e) { console.warn('[basement] draw', e); } };

    // ----- the job's own screens (canvases) and the HUD widgets -----
    const ARW = ['↑', '→', '↓', '←'];
    function paintProps(dt) {
      for (const S of SS) { if (!S.job) continue; const t = S.t;
        if (S.job === 'keg') { const o = PROPS.bar, f = clamp(t.out > 0 ? t.fill : t.fill, 0, 1); o.beer.visible = f > 0.01; o.beer.scale.y = Math.max(0.001, f * 0.25); o.beer.position.y = f * 0.125 + 0.005; o.foam.position.y = f * 0.25 + 0.012; o.foam.visible = f > 0.05;
          o.glass.position.x = 3.6 + (t.out > 0 ? (0.6 - t.out) * 1.4 : 0); o.handle.rotation.x = t.pour ? 0.7 : 0; o.stream.visible = t.pour; o.stream.scale.y = 0.18; o.stream.position.y = 1.32 - 0.09; }
        if (S.job === 'breaker') { const o = PROPS.utility; o.needle.rotation.z = PI / 2 - t.a * PI; o.zone.rotation.z = PI - (t.z + t.zw / 2) * PI; o.lever.rotation.x = -t.lever * 0.9; o.led.material.color.set(t.flash > 0 ? 0x40ff70 : t.miss > 0 ? 0xff3020 : 0x203020); }
        if (S.job === 'furnace') { const o = PROPS.furnace; o.needle.rotation.z = PI * 0.75 - t.p * PI * 1.5; o.grateM.color.setRGB(1, 0.35 + t.p * 0.5 + Math.random() * 0.08, 0.1 + t.p * 0.2).multiplyScalar(0.7 + t.p * 0.8); o.wheel.rotation.z += t.vent ? dt * 8 : 0;
          o.on = clamp((o.on || 0) + (t.vent ? dt * 5 : -dt * 2), 0, 1); for (const p of o.steam) { const k = (p.userData.k + T * 0.9) % 1; p.position.set(4.42 - k * 0.25, 1.15 + k * 0.95, 1.05 + k * 0.2); p.scale.setScalar(0.18 + k * 0.7); p.material.opacity = o.on * 0.5 * Math.sin(k * PI); } }
        if (S.job === 'washer') { const o = PROPS.laundry; o.body.rotation.z = t.w * 0.07 + (t.bang > 0 ? Math.sin(T * 60) * 0.03 * t.bang : 0); o.body.position.x = 3.55 + t.w * 0.04; o.drum.rotation.z = t.spin; o.dial.material.color.set(Math.abs(t.w) < 0.3 ? 0x30e070 : Math.abs(t.w) > 0.8 ? 0xff3020 : 0xffc020); }
        if (S.job === 'laptop' && t.dirty) { t.dirty = false; const { x, t: tx } = PROPS.office.cv; x.fillStyle = '#081420'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#3aff9a'; x.font = '700 14px monospace'; x.fillText('BUDDY_OS v0.0.1 · override', 10, 20);
          x.font = '800 44px monospace'; t.code.forEach((d, i) => { x.fillStyle = i < t.at ? '#3aff9a' : '#2a5a48'; x.fillText(ARW[d], 18 + i * 58, 86); }); x.fillStyle = '#3aff9a'; x.fillRect(10, 120, 236 * t.hack, 12); x.strokeStyle = '#3aff9a'; x.strokeRect(10, 120, 236, 12); tx.needsUpdate = true; }
        if (S.job === 'arcade') { if ((S.arcT = (S.arcT || 0) - dt) <= 0) { S.arcT = 0.05; const { x, t: tx } = PROPS.arcade.cv; x.fillStyle = t.miss > 0 ? '#3a0814' : '#0a0418'; x.fillRect(0, 0, 128, 160); x.fillStyle = '#ff4fd8'; x.fillRect(0, 130, 128, 3);
          for (const q of t.notes) { x.fillStyle = ['#3dd8ff', '#ffd23a', '#b6ff3b'][q.l]; x.fillRect(20 + q.l * 34, q.y * 130 - 8, 22, 12); } x.fillStyle = '#fff'; x.font = '800 14px monospace'; x.fillText(`x${t.combo}`, 6, 16); tx.needsUpdate = true; } PROPS.arcade.btn.position.y = 1.04 - (t.flash > 0 ? 0.012 : 0); }
        if (S.job === 'cams') PROPS.den.scrM.color.setHSL(0.38, 0.6, 0.35 + Math.random() * 0.15);
      }
    }
    let clkT = '';
    function set(v, k, val, prop = 'textContent') { if (v.txt[k] !== val) { v.txt[k] = val; if (v.q[k]) v.q[k][prop] = val; } }
    // the parts that move: every frame, and only transforms (the needle has to be where the press finds it)
    const lay = (e, f, x = 0) => { const t = x ? `translateX(${(f * 100).toFixed(2)}%)` : `translateY(${((1 - f) * 100).toFixed(2)}%)`; if (e._t !== t) e.style.transform = e._t = t; };
    function stepDials() {
      for (const v of views) { if (v.kind !== 'job' || !v.S.job) continue; const S = v.S, t = S.t, w = v.w;
        if (S.job === 'breaker') { const a = `rotate(${(t.a * 180 - 90).toFixed(1)}deg)`; if (w.nd._t !== a) w.nd.style.transform = w.nd._t = a; }
        else if (S.job === 'keg') lay(w.beer, clamp(t.fill, 0, 1)); else if (S.job === 'furnace') lay(w.mk, t.p); else if (S.job === 'washer') lay(w.dot, t.w / 2.4, 1);
        else if (S.job === 'arcade') { const L = w.notes; let k = 0; for (const q of t.notes) { let e = L[k]; if (!e) { e = document.createElement('i'); w['w-lane'].appendChild(e); L.push(e); } if (e._d) { e._d = 0; e.style.display = ''; } if (e._l !== q.l) e.style.setProperty('--nc', ['#3dd8ff', '#ffd23a', '#b6ff3b'][e._l = q.l]); const y = `translateY(${(q.y * 86).toFixed(2)}%)`; if (e._t !== y) e.style.transform = e._t = y; k++; } for (; k < L.length; k++) if (!L[k]._d) { L[k]._d = 1; L[k].style.display = 'none'; } }
      }
    }
    function stepUI() {
      for (const v of views) {
        if (v.kind === 'job') { const S = v.S, t = S.t, p = v.p, w = v.w; if (!S.job) continue;
          const th = threatOn(S), camMode = watching(S) && S.scare <= 0 && phase !== 'intro', floor = S.served > 0 && S.scare <= 0, c = p.classList;
          c.toggle('scared', S.scare > 0); c.toggle('served', floor); c.toggle('danger', !!th && th.st !== 'peek'); c.toggle('peek', !!th && th.st === 'peek');
          c.toggle('lit', S.light || S.linger > 0); c.toggle('blackout', blackout); c.toggle('camview', camMode); c.toggle('hinted', phase === 'intro' || phase === 'night' && (S.done || 0) < 2 && tN < 20); // (what to do: until you have done it twice)
          c.toggle('loud', S.noise > 0.75 && !floor); c.toggle('eyes', camMode && !!t.eyes);
          v.q.batt.firstChild.style.transform = `scaleX(${S.batt.toFixed(3)})`; v.q.batt.classList.toggle('low', S.batt < 0.25);
          if (S.light) { const g = clamp((th ? th.glare : S.linger > 0 ? N.glare : 0) / N.glare, 0, 1).toFixed(3); if (w.gl !== g) w.shine.style.transform = `scaleX(${w.gl = g})`; c.toggle('aimed', !!th || S.linger > 0); }
          set(v, 'say', S.sayT > 0 && S.served <= 0 ? S.say : ''); v.q.say.style.color = S.sayC || '';
          if (floor) { set(v, 'why', `CHUG TO GET UP: ${Math.ceil(S.served)}`); w.cup.style.transform = `scaleY(${clamp(S.served / SERVE_T, 0, 1).toFixed(3)})`; }
          if (S.pop > 0.45) { v.q.pop.classList.remove('on'); void v.q.pop.offsetWidth; v.q.pop.classList.add('on'); S.pop = 0.44; }
          if (camMode) { const C = CAMS[t.c]; set(v, 'cn', `CAM ${t.c + 1} · ${C.name}`); c.toggle('static', BB.some(B => out(B) && C.cam.position.distanceTo(_v.set(B.x, 1.4, B.z)) < 2.2)); } else c.remove('static');
          if (S.job === 'breaker') { const d = w['w-dial'], z = `${((t.z - t.zw / 2) * 180).toFixed(1)}`; if (w.z !== z) { w.z = z; d.style.setProperty('--z0', z + 'deg'); d.style.setProperty('--zw', (t.zw * 180).toFixed(1) + 'deg'); } d.classList.toggle('ok', t.flash > 0); d.classList.toggle('bad', t.miss > 0); set(v, 'w-res', t.flash > 0 ? 'POWER UP!' : t.miss > 0 ? 'MISSED' : `POWER ${Math.round(power * 100)}%`); }
          else if (S.job === 'keg') { w['w-glass'].classList.toggle('over', t.fill > 0.96); set(v, 'w-res', t.resT > 0 ? t.res : t.pour ? 'POURING…' : `${S.pints} PINT${S.pints === 1 ? '' : 'S'}`); }
          else if (S.job === 'furnace') { w['w-therm'].classList.toggle('red', t.p > 0.9); set(v, 'w-res', t.bang > 0 ? 'BANG!' : t.p > 0.9 ? 'TOO HOT: VENT!' : t.p < 0.45 ? 'TOO COLD' : t.vent ? 'VENTING…' : 'GOOD'); }
          else if (S.job === 'laptop') { t.code.forEach((d, i) => { const e = w.code[i], s = ARW[d]; if (e.textContent !== s) e.textContent = s; e.classList.toggle('on', i < t.at); }); w.kbd.classList.toggle('on', t.at >= 4); w['w-code'].classList.toggle('bad', t.bad > 0); w['w-code'].classList.toggle('ok', t.ok > 0); w.hack.style.transform = `scaleX(${t.hack.toFixed(3)})`; }
          else if (S.job === 'washer') { w['w-bal'].classList.toggle('red', Math.abs(t.w) > 0.8); set(v, 'w-res', t.bang > 0.4 ? 'THUMP!' : Math.abs(t.w) < 0.3 ? 'STEADY' : t.cd > 0 ? `KICK IN ${Math.ceil(t.cd)}` : 'HOLD IT!'); }
          else if (S.job === 'arcade') { const l = w['w-lane'].classList; l.toggle('hit', t.flash > 0); l.toggle('miss', t.miss > 0); set(v, 'w-res', t.combo ? `COMBO ×${t.combo}` : 'HIT ON THE LINE'); }
          else if (S.job === 'cams') { w.map.forEach((e, i) => { const C = CAMS[i], hot = C.room >= 0 && BB.some(B => B.room === C.room && B.tgt && urgent(B) > 1); e.classList.toggle('on', i === t.c); e.classList.toggle('hot', hot); }); // (the map shows who is in trouble)
            set(v, 'w-res', t.flash > 0 ? 'IT FELL FOR IT' : t.miss > 0 ? (t.eyes ? 'NOT NOW' : 'NOBODY THERE') : t.cd > 0 ? `LURE IN ${Math.ceil(t.cd)}` : t.eyes ? 'SEEN! LURE IT' : 'FIND BUDDY'); }
        } else if (v.kind === 'buddy') { const B = BB[0]; if (!B) continue;
          set(v, 'st', ` · ${{ dock: 'CHARGING', go: 'HUNTING', peek: 'FOUND ONE', creep: 'SERVING', lunge: 'SERVING', serve: 'SERVING', flee: 'OW', leave: 'ROAMING', wait: 'THINKING', pick: 'THINKING', lure: 'WHAT WAS THAT?', look: 'WHAT WAS THAT?', frozen: 'UPDATING', off: 'SLEEP MODE', home: 'GOING HOME' }[B.st] || ''}`);
          set(v, 'tg', B.tgt ? `TARGET: ${B.tgt.seat.name}` : ''); set(v, 'say', B.sayT > 0 ? B.say : ''); v.p.classList.toggle('hot', ['peek', 'creep', 'lunge', 'serve'].includes(B.st)); }
        else { set(v, 'ts', minuteStr(clock)); const C = camById(v.id); v.p.classList.toggle('static', BB.some(B => out(B) && C.cam.position.distanceTo(_v.set(B.x, 1.4, B.z)) < 2.2)); }
      }
      { const m = minuteStr(clock); if (m !== clkT) el.clk.textContent = clkT = m; } el.clkBar.style.transform = `scaleX(${(clamp(clock / 360, 0, 1)).toFixed(4)})`;
      el.pw.style.transform = `scaleX(${power.toFixed(3)})`; el.pwT.textContent = blackout ? 'OUT' : Math.round(power * 100) + '%'; el.pwBox.classList.toggle('low', power < 0.25);
      el.top.classList.toggle('blackout', blackout);
    }

    // ----- sounds of the basement: drips, knocks, BUDDY's wheels, your heart -----
    function ambience(dt) {
      if ((ambT -= dt) <= 0) { ambT = 5 + Math.random() * 9; const k = Math.random();
        if (k < 0.4) ctx.tone({ type: 'sine', f0: 1500 + Math.random() * 500, f1: 700, dur: 0.08, vol: 0.03 }); else if (k < 0.7) snd('bd-thump', 'thud', 0.15, 0.6); else ctx.tone({ type: 'sine', f0: 58, f1: 50, dur: 1.4, vol: 0.06 }); }
      for (const B of BB) if (B.spd > 0 && (B.sqT = (B.sqT || 0) - dt) <= 0) { B.sqT = 0.5 + Math.random() * 0.4; ctx.tone({ type: 'sine', f0: 1100 + Math.random() * 300, f1: 900, dur: 0.07, vol: 0.012 }); }
      const close = BB.some(B => B.st === 'creep' && B.stage >= 1 || B.st === 'lunge');
      if (close && (beatT -= dt) <= 0) { beatT = 0.62; ctx.tone({ type: 'sine', f0: 70, f1: 45, dur: 0.12, vol: 0.22 }); ctx.tone({ type: 'sine', f0: 65, f1: 42, dur: 0.12, vol: 0.16, at: 0.16 }); }
    }

    G.update = dt => {
      T += dt; pt -= dt; if ((bigT -= dt) <= 0) el.big.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'night'; tN = 0; ctx.tone({ type: 'sine', f0: 220, f1: 110, dur: 0.6, vol: 0.1 }); }
      else if ((phase === 'dawn' || phase === 'lost') && pt <= 0) { if (ni + 1 >= NN) { finish(); return; } el.fade.classList.add('on'); phase = 'fade'; pt = ctx.test ? 0.3 : 0.9; }
      else if (phase === 'fade' && pt <= 0) startNight();
      if (phase === 'night') {
        tN += dt; clock += dt * N.base * CLOCKX * (blackout ? 0.6 : 1); { const b = SS.find(S => S.job === 'breaker'), asleep = b && b.still > 12; power = clamp(power + dt * (asleep && blackout ? 1 / 30 : -N.drain * (asleep ? 0.3 : 1)), 0, 1); } // (nobody at the breaker: the old generator helps, badly)
        if (!blackout && power <= 0) { blackout = true; big('BLACKOUT', 'BREAKER: FLIP THE POWER BACK ON', ctx.test ? 2 : 3.2); feed('BLACKOUT. BUDDY IS FASTER IN THE DARK.', true); ctx.tone({ type: 'sawtooth', f0: 120, f1: 40, dur: 0.9, vol: 0.12 }); }
        if (blackout && power > 0.2) { blackout = false; feed('THE LIGHTS ARE BACK'); }
        const half = Math.floor(clock / 60); if (half !== lastHalf && half > 0 && half < 6) { lastHalf = half; ctx.tone({ type: 'sine', f0: 880, f1: 880, dur: 0.3, vol: 0.05 }); if (half === 5) { lastCall = true; big('LAST CALL', 'BUDDY IS FASTER NOW', ctx.test ? 1.8 : 3); feed('5 AM. LAST CALL.', true); ctx.tone({ type: 'sawtooth', f0: 330, f1: 220, dur: 0.5, vol: 0.08 }); ctx.tone({ type: 'sawtooth', f0: 330, f1: 220, dur: 0.5, vol: 0.08, at: 0.6 }); } }
        if (rebootT > 0) rebootT -= dt;
      }
      for (const S of SS) stepStation(S, dt);
      if (phase === 'night' || phase === 'intro') for (const B of BB) stepBuddy(B, dt);
      if (phase === 'night') { if (clock >= 360) dawn(); else if (tN > N.cap * CAPX) loseNight('6 AM NEVER CAME'); }
      poseBuddies(dt); stepLamps(dt); paintProps(dt); if (phase === 'night') ambience(dt);
      for (const S of SS) if (S.job) aimStation(S);
      const B0 = BB[0]; if (B0) { buddyCam.position.set(B0.x - Math.sin(B0.h) * 0.1, 1.86, B0.z - Math.cos(B0.h) * 0.1); buddyCam.rotation.set(-0.12 - (B0.headG.rotation.x || 0) * 0.5, B0.h, B0.headG.rotation.z * 0.5); }
      stepDials(); if ((uiT -= dt) <= 0) { uiT = 0.06; stepUI(); }
    };
    G.resize = (w, h) => { Wd = w; Ht = h; place(); };
    G.onQuality = () => { };
    G.dispose = () => {
      dead = true; scene.onAfterRender = () => { };
      for (const S of SS) S.ch.dispose();
      for (const m of statics) m.geometry.dispose();
      for (const o of own) o.dispose && o.dispose();
      renderer.setScissorTest(false);
    };
    // ----- test hooks -----
    Object.defineProperties(G, Object.getOwnPropertyDescriptors({
      scene, camera, world, SS, CAMS, ROOMS, JOBS,
      get S() { return SS; }, get B() { return BB; }, get T() { return T; }, get phase() { return phase; }, get night() { return ni; }, get views() { return views; }, get blackout() { return blackout; },
      get clock() { return clock; }, set clock(v) { clock = v; }, get lastCall() { return lastCall; }, get power() { return power; }, set power(v) { power = v; },
      jobOf: i => SS[i].job, st: i => SS[i].t, seatOf: job => SS.findIndex(S => S.job === job), camOf: id => CAMS.findIndex(c => c.id === id),
      hunt(on) { HUNT = !!on; for (const B of BB) { if (on && B.st === 'dock') B.t = 0; if (!on) home(B); } },
      buddyAt(i, state = 'creep', k = 0) { const S = SS[i], B = BB[k]; const d = doorAt(S.room, 0.35); Object.assign(B, { x: d.x, z: d.z, room: S.room.i, tgt: S, path: [], glare: 0, stage: 0, glide: 0, feint: false }); B.st = state; B.t = state === 'creep' ? 30 : 30; drawFace(B, state === 'creep' ? 'grin' : 'stare'); },
      grab(i, k = 0) { const S = SS[i], B = BB[k]; const d = doorAt(S.room, 0.35); Object.assign(B, { x: d.x, z: d.z, room: S.room.i, tgt: S, path: [] }); grab(B, S); },
      draws: () => renderer.info.render.calls,
    }));
    startNight();
    return G;
  },
};
