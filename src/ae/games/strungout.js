// ---------- STRUNG OUT: swing across town on party string to make last call ----------
// Side view of a night city, like a comic panel that scrolls. Everyone races left to right over the rooftops.
// HOLD the button: a string shoots up to the best thing above and ahead (a cable over the street, a flagpole, a sign,
// a billboard, a balloon bunch, a crane, the blimp) and you swing. LET GO and you fly. Lean the stick to pump.
// Hit a wall? Push into it and you climb it. On a roof you run, and a press with nothing to grab is a hop.
// Fall in the street (or the harbour): a sip, and you are put back on a roof. Left behind by the camera: put back, no sip.
// Three legs, each with its own trouble: DOWNTOWN has a police chopper whose searchlight takes your string (and is a
// sip), THE DOCKS has seagulls that fly through the pack, UPTOWN has wind gusts and a blimp you can swing from.
// Style: swings chained without touching a roof score (every third link is a point); the BOLT energy drink is a few
// seconds of turbo. Each leg ends at a bar: the first one in calls LAST CALL, 20 seconds for the rest.
// No physics engine: a few 2D sums (gravity, a rope that only pulls, boxes for buildings), stepped at 120 Hz.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, GRAV = 30, HW = 0.45, BODY = 2.7, SC = 1.45, RUN = 9, AIR = 7, PUMP = 15, VMAX = 34, REACH = 19;
const TRAIL = 14, FIRE = 360, STREAK = 90, PUFF = 72;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const BLUE = { r: 0.35, g: 0.85, b: 1 };
const ord = p => ['1st', '2nd', '3rd'][p - 1] || p + 'th';
const LEGS = [
  { name: 'DOWNTOWN', bar: 'THE DRUNK TANK', trouble: 'THE COPS ARE UP', hMin: 11, hMax: 27, gMin: 5, gMax: 11, wMin: 8, wMax: 18, len: 560, sky: ['#120a2e', '#3b1650', '#b8406a'], wall: [0x3a3550, 0x4a3a3a, 0x2e3a4a, 0x4b4458], water: false, hz: 'cops' },
  { name: 'THE DOCKS', bar: 'THE RUSTY ANCHOR', trouble: 'MIND THE SEAGULLS', hMin: 6, hMax: 13, gMin: 8, gMax: 15, wMin: 9, wMax: 20, len: 560, sky: ['#04121f', '#0c3346', '#2fa3a0'], wall: [0x4a3a2c, 0x5a2c2c, 0x2c4a52, 0x3a4a3a], water: true, hz: 'gulls' },
  { name: 'UPTOWN', bar: 'LAST CALL LOUNGE', trouble: 'WINDY UP HERE', hMin: 20, hMax: 40, gMin: 8, gMax: 14, wMin: 9, wMax: 17, len: 600, sky: ['#08081a', '#251a4e', '#8a4ab8'], wall: [0x2a2f45, 0x3c3c48, 0x24384a, 0x48405a], water: false, hz: 'wind' },
];
// the billboards: made-up ads, nobody real
const ADS = [['CALL A CAB', 'NOBODY WILL ANSWER', '#ffd23a', '#1a1a1a'], ['HANGOVER?', 'DRINK MORE. SOLVED.', '#ff4fd8', '#1b0820'], ['BAIL BONDS', 'WE MISSED YOU', '#5ad8ff', '#071a24'], ['KEBAB 24/7', 'DO NOT ASK WHAT MEAT', '#ff6a2b', '#1f0d05']];
const SAY = {
  start: ['LAST CALL IS AT 2', 'THE CABS ARE ALL GONE', 'WHO BROUGHT THE STRING', 'GO GO GO', 'THE BOUNCER IS WAITING'],
  splat: n => [`${n} ATE PAVEMENT`, `${n} MET A TAXI`, `${n} IS A PANCAKE`, `${n} FORGOT TO HOLD ON`, `${n} TOOK THE STAIRS. ALL OF THEM.`],
  splash: n => [`${n} WENT FOR A SWIM`, `${n} IS FISH FOOD`, `SPLASH. BYE ${n}`, `${n} FOUND THE HARBOUR`],
  left: n => [`${n} GOT LEFT BEHIND`, `KEEP UP ${n}`, `${n} STOPPED TO PEE`],
  bump: (a, b) => [`${a} CLOTHESLINED ${b}`, `${a} CUT ${b}'S STRING`, `${a} BODIED ${b}`],
  can: n => [`${n} GRABBED A COLD ONE`, `${n} FOUND A BEER`, `SHOTGUN, ${n}`],
  bolt: n => [`${n} IS ON THE BOLT`, `${n} CAN SEE SOUNDS NOW`, `${n} IS VIBRATING`],
  first: n => [`${n} MADE IT. LAST CALL!`, `${n} IS AT THE BAR. LAST CALL!`],
  light: n => [`THE CHOPPER IS ON ${n}`, `SPOTLIGHT ON ${n}. KEEP MOVING`, `${n}, YOU ARE BEING FILMED`],
  bust: n => [`${n} GOT BUSTED`, `THE COPS TOOK ${n}'S STRING`, `${n}, HANDS WHERE WE CAN SEE THEM`],
  gull: n => [`A GULL TOOK OUT ${n}`, `${n} VS SEAGULL: SEAGULL WINS`, `${n} GOT GULLED`],
  wind: d => d < 0 ? ['HEADWIND', 'THE WIND SAYS GO HOME', 'HOLD ON TO SOMETHING'] : ['TAILWIND! FLY!', 'THE WIND IS ON YOUR SIDE'],
  style: (n, k) => [`${n}: ${k} IN A ROW`, `${n} IS SHOWING OFF`, `${n} NEVER TOUCHES A ROOF`],
};

export default {
  id: 'strungout', title: 'STRUNG OUT', color: '#FF4FD8', phoneBg: '#12061A', music: 'strungout', musicVol: 0.42,
  tagline: 'Two cans of party string. One bar across town. Last call is at 2.',
  tags: ['Swing race', 'Everyone for themselves', '3 legs'],
  story: 'The party ran out of beer at 1:57 AM. The only bar still pouring is across town, the cabs are gone, and somebody bought industrial party string in bulk. Shoot it at anything up high, swing, let go, fly. Downtown there is a police chopper, the docks belong to the seagulls, and uptown the wind wants you dead. Do not touch the street.',
  how: ['HOLD the button: your string sticks to the thing with the ring on it, and you swing. LET GO to fly.', 'Lean the stick to pump the swing, up and down to reel in and out. Push into a wall to climb it.', 'Chain swings without touching a roof for STYLE points. Grab beer for points and the blue BOLT for turbo.', 'Stay out of the police searchlight, dodge the gulls, ride the wind. First into the bar calls LAST CALL.'],
  phone: 'Button: HOLD to swing, let go to fly.\nStick: lean to pump, up/down to reel, push into walls to climb.',
  drinks: 'Every fall in the street and every bust by the police chopper is a sip (3 at most). Last into the bar each leg drinks 1. Most points hands out 3; the longest swing chain hands out 1.',
  wins: 'Most points wins: 5 for first in, 3 for second, 2 for third, 1 for making it, 1 a beer, 1 for every 3 swings in a row.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length;
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0);
    const NLEGS = clamp(Math.round(ctx.opt('sslegs', 3)), 1, 3), LEN_K = clamp(ctx.opt('sslen', 1), 0.1, 3), LIMIT = Math.max(15, ctx.opt('sstime', 100)), CALL = ctx.test ? 6 : 20;
    const HAZ = ctx.opt('sshaz', 1) > 0; // sshaz=0 turns the legs' trouble off
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 400);
    scene.add(new THREE.HemisphereLight(0xb0a4ff, 0x302040, 1.9));
    const moon = new THREE.DirectionalLight(0xd8deff, 1.9); moon.position.set(-12, 30, 40); scene.add(moon, moon.target);
    if (!ctx.test) for (const [nm, f] of [['so-splat', 'kenney-impact/impactSoft_heavy_002.ogg'], ['so-thud', 'kenney-impact/impactGeneric_light_002.ogg'], ['so-win', 'kenney-jingles/jingles_SAX07.ogg'], ['so-can', 'kenney-impact/impactTin_medium_000.ogg'], ['so-splash', 'kenney-impact/impactSoft_medium_001.ogg']]) ctx.sound(nm, f);
    const sfx = (nm, v = 0.8, alt = 'thud') => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the window texture: one sheet of 8 x 8 windows, some lit; walls are tinted by vertex colour -----
    const winTex = (() => {
      const mk = lit => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = lit ? '#000' : '#8a8a96'; x.fillRect(0, 0, 256, 256); const r = rng(77);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = r(), on = v < 0.24, tv = v < 0.05; x.fillStyle = lit ? (on ? (tv ? '#5ad8ff' : '#ffcf6a') : '#000') : (on ? '#fff' : '#222431'); x.fillRect(i * 32 + 10, j * 32 + 8, 12, 16); if (!lit) { x.fillStyle = '#6d6d78'; x.fillRect(i * 32 + 8, j * 32 + 24, 16, 3); } }
        const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
      return { map: mk(false), glow: mk(true) };
    })();
    const wallM = keep(new THREE.MeshStandardMaterial({ map: winTex.map, emissiveMap: winTex.glow, emissive: 0xffffff, emissiveIntensity: 0.85, vertexColors: true, roughness: 0.9 }));
    const glowM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    const ropeM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
    const vcM = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    const addM = () => keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    // the billboards' ads, one sheet of four
    const adTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d');
      ADS.forEach(([a, b, fg, bg], i) => { const y = i * 128; x.fillStyle = bg; x.fillRect(0, y, 512, 128); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(6, y + 6, 500, 116); x.textAlign = 'center'; x.fillStyle = fg; x.font = '900 52px Oxanium, system-ui, sans-serif'; x.fillText(a, 256, y + 62, 480); x.fillStyle = '#fff'; x.font = '700 26px Oxanium, system-ui, sans-serif'; x.fillText(b, 256, y + 104, 470); });
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const adM = keep(new THREE.MeshBasicMaterial({ map: adTex, toneMapped: false, color: 0xd8d8d8 }));

    // ----- the sky: a gradient behind everything, a moon, stars -----
    const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256; const skyX = skyC.getContext('2d'); const skyT = keep(new THREE.CanvasTexture(skyC)); skyT.colorSpace = THREE.SRGBColorSpace; scene.background = skyT;
    const paintSky = c => { const g = skyX.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, c[0]); g.addColorStop(0.62, c[1]); g.addColorStop(1, c[2]); skyX.fillStyle = g; skyX.fillRect(0, 0, 4, 256); skyT.needsUpdate = true; };
    const moonS = new THREE.Mesh(keep(new THREE.CircleGeometry(7, 32)), keep(new THREE.MeshBasicMaterial({ color: 0xfff4d8, fog: false, toneMapped: false }))); scene.add(moonS);
    const stars = (() => { const r = rng(5), p = new Float32Array(600 * 3); for (let i = 0; i < 600; i++) { p[i * 3] = (r() - 0.5) * 600; p[i * 3 + 1] = 30 + r() * 120; p[i * 3 + 2] = -200; } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, fog: false, sizeAttenuation: true }))); })();
    scene.add(stars);

    // ----- loose things, one draw each: beer, BOLT cans, taxis -----
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), Z0 = new THREE.Matrix4().makeScale(0, 0, 0);
    const canG = keep(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10));
    const cans = new THREE.InstancedMesh(canG, keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.6, roughness: 0.3, emissive: 0x553300 })), 24); cans.frustumCulled = false; cans.count = 0; scene.add(cans);
    const bolts = new THREE.InstancedMesh(canG, keep(new THREE.MeshStandardMaterial({ color: 0x5ad8ff, metalness: 0.4, roughness: 0.3, emissive: 0x1a90c0, emissiveIntensity: 1.4 })), 4); bolts.frustumCulled = false; bolts.count = 0; scene.add(bolts);
    const bakedGeo = g => { bake(g, [], { shadows: false }); return keep(g.children[0].geometry); };
    const taxiG = bakedGeo((() => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(3.4, 0.8, 1.6), 0xffc400, [0, 0.55, 0]), P(new THREE.BoxGeometry(1.8, 0.6, 1.4), 0x1b1d26, [-0.1, 1.2, 0]), P(new THREE.BoxGeometry(0.6, 0.22, 0.3), 0xfff4b0, [0, 1.6, 0]), P(new THREE.BoxGeometry(0.08, 0.22, 0.4), 0xffffff, [1.72, 0.65, 0.5]), P(new THREE.BoxGeometry(0.08, 0.22, 0.4), 0xffffff, [1.72, 0.65, -0.5]), P(new THREE.BoxGeometry(0.08, 0.2, 0.35), 0xff2020, [-1.72, 0.65, 0.5]), P(new THREE.BoxGeometry(0.08, 0.2, 0.35), 0xff2020, [-1.72, 0.65, -0.5]), ...[-1.1, 1.1].map(x => P(new THREE.CylinderGeometry(0.32, 0.32, 1.7, 10), 0x111111, [x, 0.3, 0], { r: [PI / 2, 0, 0] }))); return g; })());
    const taxis = new THREE.InstancedMesh(taxiG, vcM, 10); taxis.frustumCulled = false; scene.add(taxis);
    const taxi = []; for (let i = 0; i < 10; i++) taxi.push({ x: i * 13 - 60, v: (i % 2 ? -1 : 1) * (9 + (i * 7) % 6), z: i % 2 ? 6 : 4 });

    // ----- the trouble: a police chopper and its searchlight, seagulls, wind streaks (the blimp is built per leg) -----
    const chop = (() => { const g = new THREE.Group(), body = new THREE.Group();
      body.add(P(new THREE.SphereGeometry(1.3, 14, 10), 0x1c2a5a, [0, 0, 0], { s: [1.6, 1, 1] }), P(new THREE.SphereGeometry(0.8, 12, 8), 0x9fd8ff, [1.3, 0.15, 0], { s: [1, 0.8, 0.9] }), P(new THREE.BoxGeometry(4.2, 0.35, 0.35), 0x1c2a5a, [-3.2, 0.3, 0]), P(new THREE.BoxGeometry(0.2, 1.4, 0.8), 0xeeeeee, [-5.2, 0.7, 0]), P(new THREE.BoxGeometry(2.8, 0.12, 0.12), 0x333333, [0, -1.4, 0.7]), P(new THREE.BoxGeometry(2.8, 0.12, 0.12), 0x333333, [0, -1.4, -0.7]), P(new THREE.BoxGeometry(2.6, 0.3, 0.05), 0xffffff, [0, -0.25, 1.05]), P(new THREE.BoxGeometry(0.25, 0.2, 0.2), 0xff2020, [0, 1.1, 0.4]), P(new THREE.BoxGeometry(0.25, 0.2, 0.2), 0x2050ff, [0, 1.1, -0.4]));
      bake(body, [], { shadows: false }); g.add(body); body.scale.setScalar(0.8);
      const rotor = new THREE.Mesh(keep(new THREE.BoxGeometry(7, 0.06, 0.35)), keep(new THREE.MeshBasicMaterial({ color: 0x222222 }))); rotor.position.y = 1.05; rotor.scale.setScalar(0.8); g.add(rotor);
      const halfA = 0.17, Lb = 60, bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -Math.tan(halfA) * Lb, -Lb, 0, Math.tan(halfA) * Lb, -Lb, 0]), 3)); bg.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0.42, 0.4, 0.25, 0.05, 0.05, 0.03, 0.05, 0.05, 0.03]), 3)); keep(bg);
      const beam = new THREE.Mesh(bg, addM()); beam.frustumCulled = false; const pivot = new THREE.Group(); pivot.position.set(0.8, -0.9, 0.9); pivot.add(beam); g.add(pivot);
      g.visible = false; scene.add(g); return { g, body, rotor, pivot, halfA, Lb, x: 0, y: 30, ang: 0, track: -1, lock: -1, t: 4, snap: 0 }; })();
    // a gull seen from the side: body, head, beak, and two wings in a V that rock open and shut as it flaps
    const gullG = bakedGeo((() => { const g = new THREE.Group(); g.add(P(new THREE.SphereGeometry(0.32, 8, 6), 0xf6f6f0, [0, 0, 0], { s: [1.9, 0.85, 0.85] }), P(new THREE.SphereGeometry(0.2, 8, 6), 0xf6f6f0, [-0.55, 0.16, 0]),
      P(new THREE.ConeGeometry(0.07, 0.34, 6), 0xffb020, [-0.86, 0.12, 0], { r: [0, 0, PI / 2] }), P(new THREE.SphereGeometry(0.045, 6, 4), 0x111111, [-0.62, 0.24, 0.17]), P(new THREE.ConeGeometry(0.2, 0.5, 4), 0xdcdcd6, [0.68, 0.04, 0], { r: [0, 0, -PI / 2], s: [1, 1, 0.4] }));
      for (const k of [1, -1]) { g.add(P(new THREE.BoxGeometry(0.62, 0.06, 1.25), 0xc9ccd0, [0.08, 0.42, 0.34 * k], { r: [-0.95 * k, 0, 0] }), P(new THREE.BoxGeometry(0.42, 0.07, 0.42), 0x2c2c30, [0.16, 0.86, 0.62 * k], { r: [-0.95 * k, 0, 0] })); }
      return g; })());
    const gulls = new THREE.InstancedMesh(gullG, vcM, 12); gulls.frustumCulled = false; scene.add(gulls);
    const gullL = []; // { x, y, vx, ph }
    const streakG = keep(new THREE.BufferGeometry()), streakP = new Float32Array(STREAK * 2 * 3), streakC = new Float32Array(STREAK * 2 * 3), streak = [];
    for (let i = 0; i < STREAK; i++) streak.push({ x: Math.random() * 80 - 40, y: Math.random() * 60, l: 1.5 + Math.random() * 3 });
    streakG.setAttribute('position', new THREE.BufferAttribute(streakP, 3)); streakG.setAttribute('color', new THREE.BufferAttribute(streakC, 3));
    const streaks = new THREE.LineSegments(streakG, keep(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); streaks.frustumCulled = false; streaks.visible = false; scene.add(streaks);
    const HZ = { gT: 0, gWarn: -1, gY: 0, wT: 0, wWarn: -1, wOn: 0, wLeft: 0, wDir: 0, blimp: null };

    // ----- trails behind fast swingers, and fireworks at the bar -----
    const trailG = keep(new THREE.BufferGeometry()), trailP = new Float32Array(7 * TRAIL * 2 * 3), trailC = new Float32Array(7 * TRAIL * 2 * 3), trailI = [];
    for (let k = 0; k < 7; k++) for (let j = 0; j < TRAIL - 1; j++) { const a = (k * TRAIL + j) * 2; trailI.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    trailG.setAttribute('position', new THREE.BufferAttribute(trailP, 3)); trailG.setAttribute('color', new THREE.BufferAttribute(trailC, 3)); trailG.setIndex(trailI);
    const trails = new THREE.Mesh(trailG, addM()); trails.frustumCulled = false; scene.add(trails);
    const fireG = keep(new THREE.BufferGeometry()), fireP = new Float32Array(FIRE * 3), fireC = new Float32Array(FIRE * 3), fire = [];
    for (let i = 0; i < FIRE; i++) { fire.push({ x: 0, y: -99, vx: 0, vy: 0, life: 0, r: 1, g: 1, b: 1 }); fireP[i * 3 + 1] = -99; }
    fireG.setAttribute('position', new THREE.BufferAttribute(fireP, 3)); fireG.setAttribute('color', new THREE.BufferAttribute(fireC, 3));
    const fireworks = new THREE.Points(fireG, keep(new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))); fireworks.frustumCulled = false; scene.add(fireworks);
    let fireN = 0, fireLive = 0;
    const burst = (x, y, col, k = 60, s0 = 5, s1 = 9, l0 = 1.2, up = 3) => { for (let i = 0; i < k; i++) { const f = fire[fireN++ % FIRE], a = Math.random() * PI * 2, s = s0 + Math.random() * s1; Object.assign(f, { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + up, life: l0 + Math.random() * l0 * 0.66, r: col.r, g: col.g, b: col.b }); } fireLive = Math.max(fireLive, 1); };
    // puffs: dust off a landing, a splat, a splash, steam off the roofs, feathers; one draw for all of them
    const puffs = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.5, 1)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false })), PUFF);
    puffs.frustumCulled = false; puffs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PUFF * 3), 3); for (let i = 0; i < PUFF; i++) puffs.setMatrixAt(i, Z0); scene.add(puffs);
    const puff = []; for (let i = 0; i < PUFF; i++) puff.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 1, life: 0, max: 1, rise: 0 });
    let puffN = 0, puffLive = 0; const PC = new THREE.Color();
    const dust = (x, y, k, { col = 0x9a94ac, sp = 3, up = 1.5, size = 0.55, life = 0.55, z = 0.4, rise = 0 } = {}) => { PC.set(col);
      for (let i = 0; i < k; i++) { const j = puffN++ % PUFF, p = puff[j]; Object.assign(p, { x: x + (Math.random() - 0.5) * 0.6, y, z: z + (Math.random() - 0.5) * 0.8, vx: (Math.random() * 2 - 1) * sp, vy: up * (0.4 + Math.random() * 0.6), s: size * (0.6 + Math.random() * 0.7), life: 0, max: life * (0.7 + Math.random() * 0.6), rise }); p.life = p.max; puffs.setColorAt(j, PC); }
      puffs.instanceColor.needsUpdate = true; puffLive = PUFF; };
    // the leader's crown, floating over their name
    const crown = (() => { const g = new THREE.Group(); g.add(P(new THREE.CylinderGeometry(0.42, 0.36, 0.3, 10, 1, true), 0xffd23a, [0, 0, 0])); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; g.add(P(new THREE.ConeGeometry(0.11, 0.34, 5), 0xffd23a, [Math.cos(a) * 0.38, 0.3, Math.sin(a) * 0.38]), P(new THREE.SphereGeometry(0.06, 6, 4), [0xff4fd8, 0x5ad8ff][i % 2], [Math.cos(a) * 0.38, 0.5, Math.sin(a) * 0.38])); }
      const m = new THREE.Mesh(bakedGeo(g), keep(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.35, emissive: 0x664400 }))); m.visible = false; scene.add(m); return m; })();
    // searchlights sweeping the sky behind the skyline (it's a big night out)
    const skyG = keep(new THREE.BufferGeometry()), skyP = new Float32Array(3 * 3 * 3), skyCl = new Float32Array(3 * 3 * 3);
    for (let i = 0; i < 2; i++) skyCl.set([0.2, 0.18, 0.27, 0, 0, 0, 0, 0, 0], i * 9);
    skyG.setAttribute('position', new THREE.BufferAttribute(skyP, 3)); skyG.setAttribute('color', new THREE.BufferAttribute(skyCl, 3));
    const skyBeams = new THREE.Mesh(skyG, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false }))); skyBeams.frustumCulled = false; scene.add(skyBeams);

    // ----- the world of one leg: rebuilt at the start of each leg -----
    let W = null, W_extra = []; // { blds, anchors, mov, cans, bolts, END, bar, meshes[] }
    const dropLeg = () => { for (const m of W.meshes) { scene.remove(m); m.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } W_extra.forEach(o => o.dispose()); W_extra = []; };
    function buildLeg(k) {
      const D = LEGS[k], r = rng(seed * 7 + k * 101 + 3), LEN = Math.round(D.len * LEN_K);
      if (W) dropLeg();
      paintSky(D.sky); scene.fog = new THREE.Fog(new THREE.Color(D.sky[2]).lerp(new THREE.Color(D.sky[1]), 0.55), 38, 150);
      const blds = [], anchors = [], canAt = [], boltAt = [], walls = [], ads = [], vents = [], props = new THREE.Group(), glow = new THREE.Group();
      const rr = (a, b) => a + r() * (b - a), pick = a => a[Math.floor(r() * a.length)], tint = () => new THREE.Color(pick(D.wall)).multiplyScalar(0.8 + r() * 0.45);
      // a box of wall with windows: uv scaled so the windows stay the same size whatever the building
      const wallBox = (x0, x1, y0, y1, z0, z1, col, wo = 0) => {
        const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, U = 13, ou = r() * 8, ov = r() * 8;
        for (let f = 0; f < 6; f++) { const fw = f < 2 ? d : w, fh = f === 2 || f === 3 ? d : h; for (let i = 0; i < 4; i++) { const j = f * 4 + i; if (f === 2 || f === 3) uv.setXY(j, 0.01, 0.01); else uv.setXY(j, ou + uv.getX(j) * fw / U, ov + uv.getY(j) * fh / U + wo); } }
        g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        const cl = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < cl.length; i += 3) { const top = g.attributes.position.getY(i / 3) > y1 - 0.01 && g.attributes.normal.getY(i / 3) > 0.5, s = top ? 0.55 : 1; cl[i] = col.r * s; cl[i + 1] = col.g * s; cl[i + 2] = col.b * s; }
        g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); walls.push(g);
      };
      const anchor = (x, y, kind) => anchors.push({ x, y, kind });
      const addB = (x0, x1, top, kind = '') => { const b = { x0, x1, top, kind }; blds.push(b); wallBox(x0, x1, 0, top, -4, 1.6, tint().multiplyScalar(2));
        props.add(P(new THREE.BoxGeometry(x1 - x0 + 0.3, 0.35, 5.9), 0x1c1824, [(x0 + x1) / 2, top + 0.17, -1.2])); // the roof lip
        return b; };
      // a fire escape down the front of a wall by a gap: landings and stairs, only to look at
      const escape = (xe, top) => { for (let y = 4; y < top - 2; y += 3.2) props.add(P(new THREE.BoxGeometry(2.4, 0.12, 0.9), 0x15131a, [xe, y, 2.05]), P(new THREE.BoxGeometry(2.4, 0.5, 0.05), 0x15131a, [xe, y + 0.3, 2.5]), P(new THREE.BoxGeometry(0.1, 3.6, 0.1), 0x15131a, [xe + 0.4, y + 1.6, 2.2], { r: [0, 0, 0.62] })); };
      // start roof, then buildings and gaps to the bar
      let x = 8, prev = addB(-24, 8, 14, 'start');
      while (x < LEN) {
        const gap = rr(D.gMin, D.gMax), w = rr(D.wMin, D.wMax), x0 = x + gap, x1 = x0 + w;
        const top = clamp(prev.top + rr(-8, 8), D.hMin, D.hMax);
        const b = addB(x0, x1, top);
        // the gap: a cable across the street with a couple of grab points, sometimes a flagpole or a sign sticking out
        const ha = Math.min(prev.top, top) - rr(1.5, 4), a = prev.x1, g = x0 - a;
        if (ha > 5) { props.add(P(new THREE.BoxGeometry(g, 0.08, 0.08), 0x111118, [a + g / 2, ha + 0.6, 0])); const k2 = g > 9 ? 2 : 1; for (let i = 0; i < k2; i++) { const ax = a + g * (k2 === 1 ? 0.5 : 0.33 + i * 0.34); anchor(ax, ha, 'cable'); glow.add(P(new THREE.SphereGeometry(0.22, 8, 6), [0xff4fd8, 0x5ad8ff, 0xffd23a][i % 3], [ax, ha + 0.45, 0.1])); } }
        if (g > 6 && r() < 0.55) { const fy = prev.top - rr(2, 6), tip = a + 2.6; if (fy > 6) { props.add(P(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 6), 0xd8d8d8, [a + 1.3, fy, 0], { r: [0, 0, PI / 2 - 0.15] }), P(new THREE.BoxGeometry(1.4, 0.9, 0.05), pick([0xd83a3a, 0x3a7ad8, 0x3ad87a]), [a + 1.9, fy - 0.3, 0])); anchor(tip, fy + 0.2, 'flag'); } }
        if (g > 7 && r() < 0.45) { const sy = top - rr(3, 7); if (sy > 6) { glow.add(P(new THREE.BoxGeometry(0.6, 3.2, 0.5), pick([0xff4fd8, 0x5ad8ff, 0xffa23a, 0x7aff7a]), [x0 - 1.4, sy - 1.6, 0.8])); props.add(P(new THREE.BoxGeometry(1.4, 0.15, 0.15), 0x222228, [x0 - 0.7, sy, 0.8])); anchor(x0 - 1.7, sy, 'sign'); } }
        // washing on a line across the gap, low down (only to look at)
        if (g > 5 && ha > 9 && r() < 0.5) { const ly = ha - rr(3, 5); props.add(P(new THREE.BoxGeometry(g, 0.03, 0.03), 0xdddddd, [a + g / 2, ly, 0.6])); for (let cx = a + 1; cx < x0 - 0.8; cx += rr(1, 1.8)) props.add(P(new THREE.BoxGeometry(rr(0.5, 0.9), rr(0.6, 1.1), 0.04), pick([0xffffff, 0xff6a2b, 0x5ad8ff, 0xffd23a, 0xff4fd8, 0x7aff7a]), [cx, ly - 0.45, 0.6])); }
        if (!D.water && r() < 0.45 && prev.top > 10) escape(a - 1.4, prev.top);
        // the docks: a crane on every other warehouse, its arm out over the water, and stacks of containers
        if (D.water && r() < 0.5) { const cx = x0 + 1.5, cy = top + 16; props.add(P(new THREE.BoxGeometry(0.8, 16, 0.8), 0xe0a020, [cx, top + 8, -1]), P(new THREE.BoxGeometry(16, 0.7, 0.7), 0xe0a020, [cx - 4, cy, -1]), P(new THREE.BoxGeometry(1.6, 1.4, 1.4), 0x333333, [cx + 3.5, cy, -1])); for (const dx of [-10, -6, -2]) { anchor(cx + dx, cy - 0.5, 'crane'); props.add(P(new THREE.BoxGeometry(0.06, 2.5, 0.06), 0x222222, [cx + dx, cy - 1.6, -0.6])); } }
        if (D.water && r() < 0.6) for (let i = 0, cx = x0 + w - 3.4; i < 2; i++) props.add(P(new THREE.BoxGeometry(6, 2.4, 2.4), pick([0xc0392b, 0x2471a3, 0x1e8449, 0xd4ac0d]), [cx, top + 1.2 + i * 2.4, -2.5]));
        // on the roof: a billboard, or a balloon bunch tied to the roof; antennas, water towers, AC boxes, beer, BOLT
        if (w > 12 && r() < 0.42) { const bx = x0 + w * rr(0.35, 0.65), by = top + rr(5, 7), ad = Math.floor(r() * ADS.length), pg = new THREE.PlaneGeometry(8, 2.6), uv = pg.attributes.uv;
          for (let i = 0; i < 4; i++) uv.setY(i, (3 - ad + uv.getY(i)) / 4); pg.translate(bx, by, -1.4); ads.push(pg);
          props.add(P(new THREE.BoxGeometry(8.4, 3, 0.3), 0x18161e, [bx, by, -1.6]), P(new THREE.BoxGeometry(0.25, by - top, 0.25), 0x2a2830, [bx - 2.8, (by + top) / 2 - 0.7, -1.7]), P(new THREE.BoxGeometry(0.25, by - top, 0.25), 0x2a2830, [bx + 2.8, (by + top) / 2 - 0.7, -1.7]));
          for (const dx of [-3.6, 3.6]) { anchor(bx + dx, by + 1.4, 'board'); glow.add(P(new THREE.SphereGeometry(0.18, 6, 5), 0xfff0b0, [bx + dx, by + 1.6, -1.3])); } }
        else if (w > 10 || r() < 0.5) { const bx = x0 + w * rr(0.3, 0.7), by = top + rr(7, 11), cols = [0xff4fd8, 0xffd23a, 0x5ad8ff, 0x7aff7a, 0xff6a2b];
          for (let i = 0; i < 4; i++) props.add(P(new THREE.SphereGeometry(0.55, 10, 8), cols[(i + Math.floor(r() * 5)) % 5], [bx + Math.cos(i * 1.7) * 0.6, by + 0.6 + Math.sin(i * 2.3) * 0.5, -0.2], { s: [1, 1.2, 1] }));
          props.add(P(new THREE.BoxGeometry(0.04, by - top, 0.04), 0xeeeeee, [bx, (by + top) / 2, -0.2])); anchor(bx, by, 'balloon');
          if (r() < 0.25 && boltAt.length < 4) boltAt.push({ x: bx + rr(3, 6), y: by + rr(0.5, 2.5) }); }
        if (r() < 0.6) { const ax = x0 + w * rr(0.15, 0.85), h = rr(4, 7); props.add(P(new THREE.CylinderGeometry(0.06, 0.1, h, 6), 0x8a8a9a, [ax, top + h / 2, -2])); glow.add(P(new THREE.SphereGeometry(0.16, 6, 5), 0xff3030, [ax, top + h, -2])); }
        else if (r() < 0.5) { const tx = x0 + w * rr(0.2, 0.8); props.add(P(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 10), 0x6a4a32, [tx, top + 3.6, -2.4]), P(new THREE.ConeGeometry(1.45, 1, 10), 0x4a3424, [tx, top + 5.3, -2.4]), P(new THREE.BoxGeometry(2.2, 2.4, 0.1), 0x3a3a3a, [tx, top + 1.2, -2.4])); }
        for (let i = 0, nA = Math.floor(r() * 3); i < nA; i++) { const ax = x0 + 1 + r() * (w - 2); props.add(P(new THREE.BoxGeometry(1.2, 0.8, 1), 0x6a6e78, [ax, top + 0.4, -3]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), 0x2a2a30, [ax, top + 0.83, -3])); vents.push({ x: ax, y: top + 1, z: -3 }); }
        if (r() < 0.55) canAt.push({ x: a + g / 2, y: Math.max(4.5, ha - rr(4, 7)) }); else if (r() < 0.5) canAt.push({ x: x0 + w / 2, y: top + 3.2 });
        prev = b; x = x1;
      }
      // the bar: a low wide building with a big sign, neon edges and a door; the finish is its left wall
      const gap = rr(D.gMin, D.gMax), END = x + gap, ha = Math.min(prev.top, 12) - 2;
      anchor(x + gap * 0.5, Math.max(6, ha), 'cable'); props.add(P(new THREE.BoxGeometry(gap, 0.08, 0.08), 0x111118, [x + gap / 2, Math.max(6, ha) + 0.6, 0]));
      const bar = addB(END, END + 26, 12, 'bar');
      props.add(P(new THREE.BoxGeometry(4, 3, 0.4), 0x2a1a10, [END + 6, 1.5, 1.7]), P(new THREE.BoxGeometry(5, 0.3, 1.4), 0x7a1030, [END + 6, 3.4, 2.2]));
      glow.add(P(new THREE.BoxGeometry(26, 0.25, 0.25), 0xff4fd8, [END + 13, 12.1, 1.75]), P(new THREE.BoxGeometry(0.25, 12, 0.25), 0x5ad8ff, [END + 0.1, 6, 1.75]));
      for (let i = 0; i < 3; i++) { const ex = END + 30 + i * 18, et = rr(D.hMin, D.hMax); addB(ex, ex + 12, et); }
      // the far city: three rows of skyline behind, no rules, just windows
      for (const [z, k2, hm] of [[-30, 1, 1.3], [-56, 1.5, 1.7], [-95, 2.2, 2.2]]) for (let fx = -60; fx < END + 120; fx += rr(5, 11) * k2) { const w = rr(7, 13) * k2, h = rr(D.hMin, D.hMax) * hm + rr(0, 14); wallBox(fx, fx + w, 0, h, z - 6 * k2, z, tint().multiplyScalar(0.5), 0.37); }
      // the street (or the harbour), a kerb, lamp posts
      props.add(P(new THREE.BoxGeometry(END + 260, 0.2, 14), D.water ? 0x0a2a3a : 0x1a1a20, [END / 2 + 40, -0.1, 4]));
      if (!D.water) { props.add(P(new THREE.BoxGeometry(END + 260, 0.25, 1.4), 0x4a4a52, [END / 2 + 40, 0.12, 2.3])); for (let lx = -20; lx < END + 120; lx += 22) { props.add(P(new THREE.CylinderGeometry(0.08, 0.1, 5, 6), 0x2a2a30, [lx, 2.5, 2.6])); glow.add(P(new THREE.SphereGeometry(0.28, 8, 6), 0xffe9a8, [lx, 5.1, 2.6])); } for (let lx = -40; lx < END + 120; lx += 6) props.add(P(new THREE.BoxGeometry(2.4, 0.03, 0.25), 0xd8c24a, [lx, 0.02, 4.8])); }
      else for (let lx = -40; lx < END + 120; lx += 9) glow.add(P(new THREE.BoxGeometry(2 + (lx % 3), 0.04, 0.08), 0x2fa3a0, [lx, 0.03, 3 + (lx % 5) * 0.6]));
      const wallsMesh = new THREE.Mesh(mergeGeometries(walls, false), wallM); walls.forEach(g => g.dispose());
      bake(props, [], { shadows: false }); bake(glow, [], { shadows: false }); const gm = glow.children[0]; if (gm) gm.material = glowM;
      const meshes = [wallsMesh, props, glow];
      if (ads.length) { const am = new THREE.Mesh(mergeGeometries(ads, false), adM); ads.forEach(g => g.dispose()); meshes.push(am); }
      // the bar's sign
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 160; const sx = sc.getContext('2d');
      sx.font = '900 64px Oxanium, system-ui, sans-serif'; sx.textAlign = 'center'; sx.shadowColor = '#ff4fd8'; sx.shadowBlur = 22; sx.fillStyle = '#ffd6f6'; sx.fillText(D.bar, 256, 78, 490); sx.font = '800 34px Oxanium, system-ui, sans-serif'; sx.shadowColor = '#5ad8ff'; sx.fillStyle = '#d8f6ff'; sx.fillText('OPEN TIL 2', 256, 130);
      const signT = new THREE.CanvasTexture(sc); signT.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), new THREE.MeshBasicMaterial({ map: signT, transparent: true, toneMapped: false, depthWrite: false })); sign.position.set(END + 9, 12 + 3.4, 0.5);
      meshes.push(sign); W_extra = [signT, sign.material];
      // uptown: the blimp drifts over the towers, and you can swing from its gondola
      const mov = []; HZ.blimp = null;
      if (D.hz === 'wind') {
        const bg = new THREE.Group(), body = new THREE.Group();
        body.add(P(new THREE.SphereGeometry(4, 20, 12), 0xd8d8e0, [0, 0, 0], { s: [3, 1, 1] }), P(new THREE.BoxGeometry(2.6, 2.6, 0.2), 0x9a2a4a, [-10.5, 1.8, 0]), P(new THREE.BoxGeometry(2.6, 0.2, 2.6), 0x9a2a4a, [-10.5, 0, 0]), P(new THREE.BoxGeometry(3, 1.2, 1.4), 0x2a2a38, [0, -4.4, 0]));
        bake(body, [], { shadows: false }); bg.add(body); bg.scale.setScalar(0.62);
        const bc = document.createElement('canvas'); bc.width = 512; bc.height = 96; const bx2 = bc.getContext('2d'); bx2.fillStyle = '#9a2a4a'; bx2.fillRect(0, 0, 512, 96); bx2.fillStyle = '#fff'; bx2.font = '900 44px Oxanium, system-ui, sans-serif'; bx2.textAlign = 'center'; bx2.fillText('TIP YOUR BARTENDER', 256, 64, 490);
        const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; const bm = new THREE.MeshBasicMaterial({ map: bt, toneMapped: false });
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), bm); banner.position.set(0, -0.4, 4.05); bg.add(banner); W_extra.push(bt, bm);
        HZ.blimp = { g: bg, a: { x: 70, y: 0, kind: 'blimp', mov: true }, v: 4, top: (x) => { let t = 0; for (const b of blds) if (b.x1 > x - 14 && b.x0 < x + 14 && b.top > t) t = b.top; return t + 6; } }; HZ.blimp.a.y = HZ.blimp.top(70);
        mov.push(HZ.blimp.a); meshes.push(bg);
      }
      scene.add(...meshes);
      blds.sort((a, b) => a.x0 - b.x0); anchors.sort((a, b) => a.x - b.x);
      if (!boltAt.length) { const a = anchors.find(a => a.kind === 'balloon' && a.x > 60) || anchors.find(a => a.x > 40); if (a) boltAt.push({ x: a.x + 4, y: a.y + 1.5 }); } // one BOLT a leg at least
      W = { k, D, blds, anchors, vents, mov, cans: canAt.map(c => ({ ...c, got: null })), bolts: boltAt.map(c => ({ ...c, got: null })), END, bar, meshes, LEN };
      cans.count = Math.min(24, W.cans.length); bolts.count = W.bolts.length;
      moonS.position.set(0, 70, -160);
      // the trouble's clocks
      Object.assign(HZ, { gT: 7, gWarn: -1, wT: 6, wWarn: -1, wOn: 0, wLeft: 0, wDir: 0 }); gullL.length = 0;
      chop.g.visible = HAZ && D.hz === 'cops'; chop.track = -1; chop.lock = -1; chop.t = 4; chop.x = END; chop.y = 40; streaks.visible = false;
    }

    // ----- the world's rules -----
    const bldAt = x => { const B = W.blds; for (let i = 0; i < B.length; i++) { if (B[i].x0 > x) return null; if (x <= B[i].x1) return B[i]; } return null; };
    const blocked = (x0, y0, x1, y1) => { for (let k = 1; k < 8; k++) { const t = k / 8, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, b = bldAt(x); if (b && y < b.top - 0.15) return true; } return false; };
    // the best thing to stick to: above you, ahead of you, about 55 degrees up, not through a wall
    const score = (a, hx, hy) => { const dx = a.x - hx, dy = a.y - hy, d = Math.hypot(dx, dy); if (dy < 2 || d > REACH || d < 3) return 1e9; return Math.abs(Math.atan2(dy, dx) * 180 / PI - 55) + Math.abs(d - 11) * 1.6 + (dx < 0 ? 40 : 0); };
    function aim(c) {
      const A = W.anchors, hx = c.x, hy = c.y + 2.2; let best = null, bs = 1e8;
      let lo = 0, hi = A.length; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m].x < hx - 6) lo = m + 1; else hi = m; }
      for (let i = lo; i < A.length && A[i].x < hx + REACH; i++) { const s = score(A[i], hx, hy); if (s < bs && !blocked(hx, hy, A[i].x, A[i].y)) { bs = s; best = A[i]; } }
      for (const a of W.mov) { const s = score(a, hx, hy) - 6; if (s < bs) { bs = s; best = a; } } // the blimp is a treat: it wins a close call
      return best;
    }

    // ----- the racers -----
    const ringG = keep(new THREE.RingGeometry(0.42, 0.62, 20)), rings = new THREE.InstancedMesh(ringG, keep(new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false })), 7); rings.frustumCulled = false; scene.add(rings);
    const ropeG = keep(new THREE.BufferGeometry()), ropeP = new Float32Array(7 * 4 * 3), ropeC = new Float32Array(7 * 4 * 3), ropeI = [];
    for (let i = 0; i < 7; i++) ropeI.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    ropeG.setAttribute('position', new THREE.BufferAttribute(ropeP, 3)); ropeG.setAttribute('color', new THREE.BufferAttribute(ropeC, 3)); ropeG.setIndex(ropeI);
    const ropes = new THREE.Mesh(ropeG, ropeM); ropes.frustumCulled = false; scene.add(ropes);
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(SC); const col = new THREE.Color(ctx.color(seat));
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.2 }); scene.add(ch.root, tag);
      for (let j = 0; j < 4; j++) ropeC.set([col.r, col.g, col.b], (i * 4 + j) * 3);
      rings.setColorAt(i, col);
      const tr = []; for (let j = 0; j < TRAIL; j++) tr.push({ x: 0, y: -50 });
      return { i, seat, ch, tag, col, x: 0, y: 0, vx: 0, vy: 0, att: null, len: 0, ground: null, wall: 0, wallT: 0, face: 1, dn: false, cool: 0, down: 0, fin: 0, place: 0, pts: 0, legPts: 0, splats: 0, behind: 0, lasts: 0, beers: 0, bumps: 0, swings: 0, safe: 0, flip: 0, bumpT: 0, missT: 0,
        chain: 0, best: 0, style: 0, bolt: 0, boltN: 0, lit: 0, busts: 0, bustImm: 0, gulled: 0, gullImm: 0, bonkT: 0, ringK: 0, niceT: 0, tr, trT: 0, botK: 0.35 + Math.random() * 0.35 };
    });
    rings.instanceColor.needsUpdate = true;

    // ----- the HUD: neon bar signs; a track along the top with everyone's dot, the clock, the points, comic pops -----
    hud.innerHTML = `<div class="so-top"><div class="so-leg"></div><div class="so-clock"><small>LAST CALL IN</small><b>1:40</b></div></div>
      <div class="so-track"><i></i>${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"></span>`).join('')}<em>🍺</em></div>
      <div class="so-board">${Cs.map(c => `<div style="--pc:${ctx.color(c.seat)}"><span>${esc(c.seat.name)}</span><b>0</b></div>`).join('')}</div>
      <div class="so-say"></div><div class="so-count"></div><div class="so-wind"></div><div class="so-pops"></div><div class="so-card"></div><div class="so-flash"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { leg: $('.so-leg'), clock: $('.so-clock'), cb: $('.so-clock b'), cs: $('.so-clock small'), dots: [...hud.querySelectorAll('.so-track span')], board: [...hud.querySelectorAll('.so-board div')], say: $('.so-say'), count: $('.so-count'), wind: $('.so-wind'), pops: $('.so-pops'), card: $('.so-card'), flash: $('.so-flash') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const board = () => { const order = Cs.slice().sort((a, b) => b.pts - a.pts); el.board.forEach((e, i) => { const c = Cs[i]; e.querySelector('b').textContent = c.pts; e.style.order = order.indexOf(c); e.classList.toggle('fin', !!c.fin); e.classList.toggle('bolt', c.bolt > 0); }); };
    // a comic word popping out of the picture at a place in the world
    const pop = (x, y, text, color = '#fff', big = false) => {
      V2.set(x, y, 0).project(camera); if (V2.z > 1 || Math.abs(V2.x) > 1.1 || Math.abs(V2.y) > 1.1) return;
      if (el.pops.childElementCount > 14) el.pops.firstChild.remove();
      const d = document.createElement('b'); if (big) d.className = 'big'; d.textContent = text; d.style.left = ((V2.x + 1) * 50).toFixed(1) + '%'; d.style.top = ((1 - V2.y) * 50).toFixed(1) + '%'; d.style.setProperty('--c', color); d.style.setProperty('--r', (Math.random() * 16 - 8).toFixed(0) + 'deg');
      el.pops.appendChild(d); setTimeout(() => d.remove(), 1100);
    };

    let shake = 0, slowT = 0, tickS = -1, adBuzz = 3; const kick = a => { shake = Math.max(shake, a); };
    let T = 0, phase = 'intro', pt = 0, pt0 = 1, leg = clamp(Math.round(ctx.opt('ssleg', 1)), 1, 3) - 1, legs = 0, tL = 0, callT = -1, nFin = 0, statusT = 0;
    const cam = { x: 0, y: 12, w: 40 }, fly = { x0: 0, y0: 0, x1: 0, y1: 0 };
    const G = { scene, camera, done: false, results: [], headline: '', Cs, HZ, chop, gullL, cam, get W() { return W; }, get phase() { return phase; }, get leg() { return leg; }, get legs() { return legs; }, get callT() { return callT; }, get fireLive() { return fireLive; } };
    const phoneScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Lean to pump · up/down to reel · push into walls', buttons: [{ label: 'STRING', sub: 'hold to swing' }] });

    function place(c, x, y) { Object.assign(c, { x, y, vx: 0, vy: 0, att: null, ground: null, wall: 0, safe: 1, flip: 0, chain: 0, down: 0 }); c.ch.st.spin = 0; c.ch.root.rotation.z = 0; for (const p of c.tr) { p.x = x; p.y = y + 1.3; } }
    function startLeg() {
      buildLeg(leg); legs++; phase = 'intro'; pt = pt0 = ctx.test ? 1 : 5; tL = 0; callT = -1; nFin = 0;
      const b = W.blds[0];
      Cs.forEach((c, i) => { place(c, b.x1 - 3 - (n - 1 - i) * 2.2, b.top); Object.assign(c, { fin: 0, place: 0, legPts: 0, bolt: 0, lit: 0, bustImm: 0 }); c.ch.st.move = 'stand'; c.ch.root.visible = c.tag.visible = true;
        ctx.screen(c.seat, { kind: 'wait', title: `Leg ${legs}: ${W.D.name}`, body: `To ${W.D.bar}. ${W.D.trouble}. Get ready to hold STRING.` }); ctx.status(c.seat, { msg: `LEG ${legs}: ${W.D.name}` }); });
      // the flyover: from the bar back to the start roof
      Object.assign(fly, { x0: W.END + 8, y0: 18, x1: b.x1 - 8, y1: b.top + 4 }); cam.x = fly.x0; cam.y = fly.y0; cam.w = 44;
      el.leg.innerHTML = `LEG ${legs}/${NLEGS} · <b>${W.D.name}</b>`; el.clock.classList.remove('call'); el.card.classList.remove('on'); el.wind.className = 'so-wind';
      ctx.banner(`LEG ${legs}: ${W.D.name}`, `to ${W.D.bar} · ${HAZ ? W.D.trouble : 'no trouble'}`, ctx.test ? 0.8 : 3); board();
    }
    function endLeg() {
      phase = 'over'; pt = ctx.test ? 1.2 : 5;
      const notIn = Cs.filter(c => !c.fin), lastIn = Cs.filter(c => c.fin).sort((a, b) => b.place - a.place)[0];
      const losers = notIn.length ? notIn : n > 1 && lastIn ? [lastIn] : [];
      for (const c of losers) c.lasts++;
      HZ.wOn = 0; el.wind.className = 'so-wind'; el.count.className = 'so-count'; hud.classList.remove('so-call'); tickS = -1; crown.visible = false;
      for (const c of Cs) { c.att = null; c.ch.st.move = c.fin ? 'cheer' : 'sulk'; ctx.screen(c.seat, { kind: 'wait', title: c.fin ? `In ${ord(c.place)}` : 'Missed last call', body: losers.includes(c) ? 'Last in. Drink 1.' : c.place === 1 ? 'First in. +5. The bartender likes you.' : `Nice swinging. +${c.legPts}` }); }
      const foot = losers.length ? `${losers.map(c => c.seat.name).join(' & ')} ${notIn.length ? 'MISSED' : 'WAS LAST FOR'} LAST CALL · THAT IS A SIP` : 'EVERYBODY MADE IT · NOBODY DRINKS';
      sfx('so-win', 0.8, 'ding'); board(); el.say.classList.remove('pop'); sayT = 0;
      // the leg's result card
      const rows = Cs.slice().sort((a, b) => (a.place || 99) - (b.place || 99) || b.x - a.x);
      el.card.innerHTML = `<h3>${W.D.bar}</h3>${rows.map(c => `<div style="--pc:${ctx.color(c.seat)}"><i>${c.place ? ord(c.place) : 'DNF'}</i><span>${esc(c.seat.name)}</span><em>${losers.includes(c) ? 'SIP' : ''}</em><b>+${c.legPts}</b></div>`).join('')}<p>${esc(foot)}</p>`;
      el.card.classList.add('on');
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.pts)), top = Cs.filter(c => c.pts === best), bc = Math.max(...Cs.map(c => c.best)), chainer = bc >= 3 ? Cs.filter(c => c.best === bc) : [];
      G.results = Cs.map(c => ({ id: c.seat.uid, take: Math.min(4, Math.min(3, c.splats + c.busts) + c.lasts), give: (top.includes(c) ? 3 : 0) + (chainer.includes(c) ? 1 : 0), win: top.includes(c),
        note: top.includes(c) ? `${c.pts} points` : chainer.includes(c) ? `${c.best} swings in a row` : c.splats ? `Hit the street ${c.splats}×` : c.busts ? `Busted ${c.busts}×` : `${c.pts} points` }));
      G.headline = `${top.map(c => c.seat.name).join(' & ')} swung the hardest (${best} points)`;
      G.done = true;
    }
    function cut(c) { c.att = null; c.cool = 0.6; c.chain = 0; }
    function splat(c, why) {
      if (c.down > 0 || c.fin) return; c.down = 1.3; if (why === 'left') c.behind++; else c.splats++; c.att = null; c.vx = c.vy = 0; c.chain = 0; c.bolt = 0; c.lit = 0; c.ch.st.move = 'sit'; c.ch.st.squash = 1; c.ch.st.spin = 0; c.ch.root.rotation.z = 0;
      say(pickOf(why === 'left' ? SAY.left(c.seat.name) : W.D.water ? SAY.splash(c.seat.name) : SAY.splat(c.seat.name)));
      if (why !== 'left') { kick(0.6); if (W.D.water) dust(c.x, 0.2, 12, { col: 0xbfefff, sp: 2.5, up: 10, size: 0.45, life: 0.8, z: 0.6 }); else dust(c.x, 0.3, 12, { sp: 6, up: 2.5, size: 0.75, life: 0.7, z: 0.6 }); pop(c.x, 2.4, W.D.water ? 'SPLOOSH!' : 'SPLAT!', W.D.water ? '#5ad8ff' : '#ffd23a', true); sfx(W.D.water ? 'so-splash' : 'so-splat', 0.9); if (!W.D.water) ctx.tone({ type: 'square', f0: 520, f1: 470, dur: 0.35, vol: 0.06 }); }
      ctx.vibrate(c.seat, 300); ctx.status(c.seat, { msg: why === 'left' ? 'CATCH UP' : `SPLAT ×${c.splats}` });
    }
    function respawn(c) { // on a roof a bit in from the left edge of the picture
      const want = cam.x - cam.w * 0.2; const b = W.blds.find(b => b.x1 > want + 2 && b.kind !== 'bar') || W.blds[0];
      place(c, clamp(want, b.x0 + 1, b.x1 - 1), b.top); c.down = 0; c.ch.st.move = 'stand';
    }
    function arrive(c) {
      c.fin = T; nFin++; c.place = nFin; const p = [5, 3, 2][nFin - 1] || 1; c.pts += p; c.legPts += p; c.att = null; c.vx = c.vy = 0; c.bolt = 0; c.lit = 0;
      const bar = W.bar; c.x = bar.x0 + 2 + nFin * 1.8; c.y = bar.top; c.ch.st.move = 'drink'; c.ch.st.spin = 0; c.ch.root.rotation.z = 0;
      ctx.screen(c.seat, { kind: 'wait', title: nFin === 1 ? 'FIRST IN!' : `In ${ord(nFin)}`, body: 'You made it to the bar. Watch the others.' }); ctx.vibrate(c.seat, 200); ctx.status(c.seat, { msg: `${ord(nFin)} IN · +${p}` });
      burst(c.x, bar.top + 9, c.col, nFin === 1 ? 110 : 60); pop(c.x, bar.top + 4, `+${p}`, ctx.color(c.seat), true);
      if (nFin === 1 && !ctx.test) { slowT = 0.9; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); kick(0.5); }
      if (nFin === 1 && n > 1) { callT = CALL; el.clock.classList.add('call'); hud.classList.add('so-call'); say(pickOf(SAY.first(c.seat.name))); ctx.tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.4, vol: 0.12 }); }
      ctx.sfx('ding', 0.7); board();
      if (Cs.every(o => o.fin)) endLeg();
    }
    function bust(c) {
      cut(c); c.cool = 1.4; c.busts++; c.lit = 0; c.bustImm = 4; c.vy = Math.min(c.vy, 2);
      pop(c.x, c.y + 3.2, 'BUSTED!', '#5ad8ff', true); kick(0.45); burst(c.x, c.y + 1.5, BLUE, 16, 3, 5, 0.45, 1); say(pickOf(SAY.bust(c.seat.name))); ctx.vibrate(c.seat, 400); ctx.status(c.seat, { msg: 'BUSTED · a sip' });
      ctx.tone({ type: 'square', f0: 960, f1: 720, dur: 0.18, vol: 0.08 }); ctx.tone({ type: 'square', f0: 720, f1: 960, dur: 0.18, vol: 0.08, at: 0.2 });
    }

    // bots: hold to grab, pump forward, let go once past the bottom of the swing, climb walls they hit
    function bot(c) {
      if (c.ground) { const b = c.ground, edge = c.x > b.x1 - 2.2; return { x: 1, y: 0, hold: edge || (c.x > b.x0 + 3 && !!aim(c) && Math.random() < 0.02) }; }
      if (c.wall) return { x: c.wall, y: 1, hold: false };
      if (c.att) { const phi = Math.atan2(c.x - c.att.x, c.att.y - c.y); return { x: 1, y: c.y < 3 ? 1 : 0, hold: !(phi > c.botK && c.vx > 3 && c.vy > -2) }; }
      return { x: 1, y: 0, hold: c.vy < 4 };
    }

    // one small step of one racer
    function step(c, h, sx, sy, hold, press, boost) {
      c.cool -= h;
      if (hold && !c.att && c.cool <= 0) { const a = aim(c); if (a) {
          if (!c.ground && !c.wall) { c.chain++; c.best = Math.max(c.best, c.chain); if (c.chain >= 3) { pop(c.x, c.y + 3.6, `×${c.chain}`, ctx.color(c.seat)); if (c.chain % 3 === 0) { c.pts++; c.legPts++; c.style++; pop(c.x + 1.5, c.y + 4.6, 'STYLE +1', '#ffd23a', true); if (c.chain === 6 || c.chain === 9) say(pickOf(SAY.style(c.seat.name, c.chain))); board(); } } }
          c.att = a; c.len = Math.max(3, Math.hypot(a.x - c.x, a.y - c.y) * 0.95); c.ground = null; c.wall = 0; c.swings++; ctx.tone({ type: 'triangle', f0: 1600, f1: 700, dur: 0.07, vol: 0.05 });
          { const go = Math.abs(sx) > 0.2 ? Math.sign(sx) : c.face; if (c.vx * go < 12) c.vx += go * 3; if (c.vy < 0) c.vy *= 0.8; } // the string tugs the moment it sticks
          c.ringK = 1; burst(a.x, a.y, c.col, 8, 2, 4, 0.3, 0); if (!c.seat.bot) ctx.vibrate(c.seat, 15); // a little snap where it sticks
        } else if (press) { c.cool = 0.25; if (c.ground) { c.vy = 13; c.ground = null; c.ch.st.squash = 0.5; } else { c.missT = 0.28; ctx.tone({ type: 'sine', f0: 300, f1: 180, dur: 0.08, vol: 0.04 }); } } }
      if (!hold && c.att) { const good = c.vx > 9 && c.vy > 1.5; c.att = null; c.cool = 0.12; if (c.vy > -6) c.vy += 3.5; c.vx *= good ? 1.14 : 1.06; if (Math.hypot(c.vx, c.vy) > 17) c.flip = 1;
        if (good && Math.hypot(c.vx, c.vy) > 16 && c.niceT < T) { c.niceT = T + 2.5; pop(c.x, c.y + 3, pickOf(['NICE', 'CLEAN', 'YEET', 'SEND IT']), ctx.color(c.seat)); ctx.tone({ type: 'triangle', f0: 700, f1: 1400, dur: 0.12, vol: 0.05 }); } } // let go on the way up: a little extra
      const px = c.x, py = c.y, bo = c.bolt > 0 ? 1 : 0, vmax = VMAX + bo * 6;
      if (c.ground) { // running on a roof
        c.vx += (sx * RUN * (1 + bo * 0.4) - c.vx) * Math.min(1, h * 16); c.vy = 0;
        if (Math.abs(sx) > 0.2) c.face = Math.sign(sx);
      } else {
        c.vy -= GRAV * h; c.vx += (sx * (c.att ? PUMP * (1 + bo * 0.8) * boost : AIR * (1 + bo * 0.6)) + HZ.wOn * HZ.wDir * 16) * h;
        if (c.att) { if (sy > 0.5) c.len = Math.max(3, c.len - 7 * h); else if (sy < -0.5) c.len = Math.min(REACH, c.len + 7 * h); }
        if (c.wall && !c.att) { // on a wall: push into it (or up) to climb, otherwise slide down slowly
          const into = Math.sign(sx) === c.wall && Math.abs(sx) > 0.3; if (into || sy > 0.4) { c.vy = 8; c.vx = c.wall * 2; } else c.vy = Math.max(c.vy, -4);
        }
        c.vx *= 1 - h * 0.15;
      }
      const sp = Math.hypot(c.vx, c.vy); if (sp > vmax) { c.vx *= vmax / sp; c.vy *= vmax / sp; }
      c.x += c.vx * h; c.y += c.vy * h;
      if (c.att) { // the string only pulls
        const dx = c.x - c.att.x, dy = c.y - c.att.y, r = Math.hypot(dx, dy);
        if (r > c.len) { const nx = dx / r, ny = dy / r; c.x = c.att.x + nx * c.len; c.y = c.att.y + ny * c.len; const vr = c.vx * nx + c.vy * ny; if (vr > 0) { c.vx -= nx * vr; c.vy -= ny * vr; } }
      }
      // buildings: land on roofs, stop at walls
      c.wallT -= h; if (c.wallT <= 0) c.wall = 0;
      const wasG = c.ground; c.ground = null;
      for (const b of W.blds) {
        if (b.x0 > c.x + HW + 1) break; if (c.x + HW <= b.x0 || c.x - HW >= b.x1) continue;
        if (c.y >= b.top) { if (wasG === b && c.y < b.top + 0.05) { c.y = b.top; c.ground = b; } continue; }
        if (py >= b.top - 0.02) { c.y = b.top; c.vy = Math.max(0, c.vy); c.ground = b; if (!wasG && sp > 6) { c.ch.st.squash = 0.6; dust(c.x, b.top + 0.15, sp > 15 ? 6 : 3, { sp: 1.5 + sp * 0.12 }); } if (c.att && c.att.y < b.top + 2) c.att = null; continue; }
        if (c.y + BODY < 0) continue;
        if (px < (b.x0 + b.x1) / 2) { c.x = b.x0 - HW; if (c.vx > 0) { if (c.vx > 14) { c.ch.st.squash = 1; sfx('so-thud', 0.5); dust(c.x + HW, c.y + 1.4, 4, { sp: 1.5, up: 1, z: 0.6 }); kick(0.25); if (c.bonkT < T) { c.bonkT = T + 3; pop(c.x, c.y + 2, 'BONK', '#fff'); } } c.vx = 0; } c.wall = 1; }
        else { c.x = b.x1 + HW; if (c.vx < 0) c.vx = 0; c.wall = -1; }
        c.wallT = 0.12; c.chain = 0;
        if (c.y > b.top - 0.6 && c.vy > 0) { c.x += c.wall * (HW * 2 + 0.1); c.y = b.top; c.ground = b; c.wall = 0; }
      }
      if (c.ground) { c.vy = 0; c.flip = 0; c.chain = 0; }
    }

    // the trouble, on the host's clock
    function trouble(dt, racing) {
      const D = W.D, hh = cam.w / camera.aspect / 2;
      // the police chopper: hovers near the top of the picture, sweeps its light; 0.7 s in the light and your string is gone
      if (chop.g.visible) {
        const tx = cam.x + cam.w * 0.12 + Math.sin(T * 0.23) * cam.w * 0.28, ty = cam.y + hh - 4.4;
        chop.x += (tx - chop.x) * Math.min(1, dt * 1.2); chop.y += (ty - chop.y) * Math.min(1, dt * 1.5);
        chop.g.position.set(chop.x, chop.y, 3); chop.rotor.rotation.y += dt * 30; chop.body.rotation.z = Math.sin(T * 0.9) * 0.08;
        // it sweeps for a few seconds, then locks on somebody in the air (the leader more often than not) and follows them
        // slower than a good swing turns, so a racer who keeps moving gets away and one who dangles gets busted
        if (racing && chop.track < 0 && (chop.t -= dt) <= 0) {
          const air = Cs.filter(c => !c.fin && c.down <= 0 && !c.ground);
          if (chop.lock < 0 && air.length && tL > 3) { const lead = air.reduce((a, b) => (b.x > a.x ? b : a)); const t = Math.random() < 0.6 ? lead : pickOf(air); chop.lock = Cs.indexOf(t); chop.t = 4.5; say(pickOf(SAY.light(t.seat.name))); ctx.tone({ type: 'sawtooth', f0: 700, f1: 950, dur: 0.5, vol: 0.04 }); }
          else { chop.lock = -1; chop.t = 3.5 + Math.random() * 2; }
        }
        const ti = chop.track >= 0 ? chop.track : chop.lock, tc = ti >= 0 && !Cs[ti].fin ? Cs[ti] : null; let want = Math.sin(T * 0.8) * 0.75;
        if (tc) want = Math.atan2(tc.x - chop.x - 0.8, -(tc.y + 1.2 - chop.y + 0.9));
        if (chop.snap) { chop.ang = want; chop.snap = 0; }
        const turn = tc ? 1.05 : 1.6; chop.ang += clamp(want - chop.ang, -dt * turn, dt * turn); chop.pivot.rotation.z = chop.ang;
        if (racing && tL > 3) for (const c of Cs) {
          if (c.fin || c.down > 0) continue; c.bustImm -= dt;
          const dx = c.x - chop.x - 0.8, dy = c.y + 1.2 - chop.y + 0.9, a = Math.atan2(dx, -dy), inB = Math.abs(a - chop.ang) < chop.halfA && Math.hypot(dx, dy) < chop.Lb && c.bustImm <= 0 && !c.ground;
          if (inB) { if (c.lit <= 0) ctx.vibrate(c.seat, 80); c.lit += dt; if (c.lit > 0.85) bust(c); } else c.lit = Math.max(0, c.lit - dt * 2);
        }
      }
      // seagulls: a flock comes in from the right every few seconds, at the pack's height; touch one and it takes your string
      if (HAZ && D.hz === 'gulls' && racing) {
        HZ.gT -= dt;
        if (HZ.gT <= 0 && HZ.gWarn < 0) { const live = Cs.filter(c => !c.fin && c.down <= 0); HZ.gY = live.length ? live.reduce((s, c) => s + c.y, 0) / live.length + 2 + Math.random() * 3 : cam.y; HZ.gWarn = 1.2; HZ.gT = 99; pop(cam.x + cam.w * 0.42, HZ.gY, 'SKRAW!', '#fff', true); ctx.tone({ type: 'sawtooth', f0: 1400, f1: 900, dur: 0.2, vol: 0.05 }); }
        if (HZ.gWarn >= 0) { HZ.gWarn -= dt; if (HZ.gWarn < 0) { const k = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < k && gullL.length < 12; i++) gullL.push({ x: cam.x + cam.w * 0.55 + i * 1.6, y: HZ.gY + (i % 2 ? 1.2 : -1.2) * Math.ceil(i / 2), vx: -15 - Math.random() * 3, ph: Math.random() * 6 }); HZ.gT = 5 + Math.random() * 3; } }
      }
      for (let i = gullL.length - 1; i >= 0; i--) { const g = gullL[i]; g.x += g.vx * dt; g.y += Math.sin(T * 3 + g.ph) * dt * 1.5; if (g.x < cam.x - cam.w * 0.7) { gullL.splice(i, 1); continue; }
        if (racing) for (const c of Cs) { if (c.fin || c.down > 0 || c.ground || c.gullImm > T) continue; if (Math.hypot(g.x - c.x, g.y - c.y - 1.3) < 1.4) { c.gullImm = T + 1.5; cut(c); kick(0.25); dust(c.x, c.y + 1.6, 7, { col: 0xffffff, sp: 4, up: 3, size: 0.28, life: 0.9, z: 0.7 }); c.vx = Math.min(c.vx, 0) - 6; c.vy = 5; c.flip = 1; c.gulled++; pop(c.x, c.y + 3, 'SKRAW!', '#fff'); say(pickOf(SAY.gull(c.seat.name))); ctx.vibrate(c.seat, 200); sfx('so-thud', 0.6); g.vx -= 6; g.y += 2; break; } } }
      // wind: a warning, then three seconds of push on everyone in the air
      if (HAZ && D.hz === 'wind' && racing) {
        if (HZ.wOn > 0) { HZ.wLeft -= dt; if (HZ.wLeft <= 0) { HZ.wOn = 0; el.wind.className = 'so-wind'; } }
        else if (HZ.wWarn >= 0) { HZ.wWarn -= dt; if (HZ.wWarn < 0) { HZ.wOn = 1; HZ.wLeft = 3.2; el.wind.className = 'so-wind on go'; say(pickOf(SAY.wind(HZ.wDir))); ctx.noise({ dur: 1.4, vol: 0.06, f: 500 }); } }
        else if ((HZ.wT -= dt) <= 0) { HZ.wDir = Math.random() < 0.55 ? -1 : 1; HZ.wWarn = 1.6; HZ.wT = 8 + Math.random() * 4; el.wind.textContent = HZ.wDir < 0 ? '⟵ WIND ⟵' : '⟶ WIND ⟶'; el.wind.className = 'so-wind on'; }
      }
      streaks.visible = HZ.wOn > 0;
      if (streaks.visible) { const span = hh * 2 + 4; for (let i = 0; i < STREAK; i++) { const s = streak[i]; s.x += HZ.wDir * 40 * dt; if (s.x > cam.w * 0.7) s.x -= cam.w * 1.4; if (s.x < -cam.w * 0.7) s.x += cam.w * 1.4; const X = cam.x + s.x, Y = cam.y - hh + (s.y % span), o = i * 6; streakP[o] = X; streakP[o + 1] = Y; streakP[o + 2] = 1.5; streakP[o + 3] = X - HZ.wDir * s.l; streakP[o + 4] = Y; streakP[o + 5] = 1.5; streakC.fill(0.5, o, o + 3); streakC.fill(0, o + 3, o + 6); }
        streakG.attributes.position.needsUpdate = true; streakG.attributes.color.needsUpdate = true; }
      // the blimp drifts on, and pulls anyone on its string along with it
      if (HZ.blimp) { const B = HZ.blimp; if (B.a.x < W.END - 30) B.a.x += B.v * dt;
        // it floats over the skyline, and once the pack has left it behind it comes round again ahead of them
        if (B.a.x < cam.x - cam.w * 0.8 && racing && !Cs.some(c => c.att === B.a)) { B.a.x = Math.min(W.END - 30, cam.x + cam.w * (0.75 + Math.random() * 0.4)); B.a.y = B.top(B.a.x); }
        B.a.y += (B.top(B.a.x) - B.a.y) * Math.min(1, dt * 0.6); B.g.position.set(B.a.x, B.a.y + 2.95 + Math.sin(T * 0.7) * 0.3, -2); }
    }

    G.place = (i, x, y) => place(Cs[i], x, y); G.aim = i => aim(Cs[i]); G.skip = () => { if (phase === 'race') endLeg(); };
    G.track = i => { chop.track = i; chop.snap = 1; }; G.gullAt = i => { const c = Cs[i]; gullL.push({ x: c.x + 5, y: c.y + 1.3, vx: -15, ph: 0 }); };
    G.update = dt0 => {
      let dt = dt0; if (slowT > 0) { slowT -= dt0; dt = dt0 * 0.3; } // the photo finish: a moment of slow motion as the first one hits the bar
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') {
        const f = clamp(1 - pt / pt0, 0, 1), e = f < 0.25 ? 0 : (f - 0.25) / 0.75, s = e * e * (3 - 2 * e); cam.x = fly.x0 + (fly.x1 - fly.x0) * s; cam.y = fly.y0 + (fly.y1 - fly.y0) * s; cam.w = 44 + (36 - 44) * s;
        const cd = Math.ceil(pt), on = pt < 3 && !ctx.test; el.count.textContent = on ? cd : ''; el.count.className = on ? 'so-count on n' + cd : 'so-count';
        if (pt <= 0) { phase = 'race'; el.count.className = 'so-count'; ctx.banner('GO', '', 0.7); ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.25, vol: 0.1 }); say(pickOf(SAY.start)); for (const c of Cs) { phoneScreen(c); ctx.vibrate(c.seat, 120); } }
      }
      else if (phase === 'over' && pt <= 0) { if (legs >= NLEGS) { finish(); return; } leg = (leg + 1) % 3; startLeg(); }
      const racing = phase === 'race';
      if (racing) { tL += dt; if (callT > 0) { callT -= dt; if (callT <= 0) { callT = 0; endLeg(); } } if (phase === 'race' && tL >= LIMIT) endLeg(); }
      const left = Math.max(0, nFin && n > 1 ? callT : LIMIT - tL);
      // last call ticks down out loud; the last five seconds are a big count in the middle of the screen
      if (racing && nFin && n > 1 && callT > 0) { const sec = Math.ceil(callT); if (sec !== tickS) { tickS = sec; const fin5 = sec <= 5;
        ctx.tone({ type: 'square', f0: fin5 ? 1250 : 880, f1: fin5 ? 1250 : 880, dur: 0.05, vol: fin5 ? 0.08 : 0.035 });
        if (fin5) { el.count.textContent = sec; el.count.className = 'so-count'; void el.count.offsetWidth; el.count.className = 'so-count on last'; for (const c of Cs) if (!c.fin) ctx.vibrate(c.seat, 40); } } }
      const ls = Math.ceil(left); el.cb.textContent = `${Math.floor(ls / 60)}:${String(ls % 60).padStart(2, '0')}`; el.cs.textContent = nFin && n > 1 ? 'LAST CALL!' : 'LAST CALL IN';
      // the racers; whoever is well behind the leader gets a little more pump (it keeps the pack together)
      const camL = cam.x - cam.w / 2; let lead = -1e9; for (const c of Cs) if (!c.fin && c.x > lead) lead = c.x;
      for (const c of Cs) {
        const k = ctx.ctl(c.seat); let sx = k.x, sy = k.y, hold = k.down(0), press = k.pressed(0);
        if (c.seat.bot) { const b = racing && !c.fin && c.down <= 0 ? bot(c) : { x: 0, y: 0, hold: false }; press = b.hold && !c.dn; sx = b.x; sy = b.y; hold = b.hold; }
        c.dn = hold; c.safe -= dt; c.bumpT -= dt; if (c.bolt > 0 && (c.bolt -= dt) <= 0) board();
        if (c.fin) { c.ch.st.move = phase === 'race' ? 'drink' : c.ch.st.move; }
        else if (c.down > 0) { c.down -= dt; if (c.down <= 0) respawn(c); }
        else if (phase === 'race') {
          const N = Math.ceil(dt / (1 / 120)), h = dt / N, boost = lead - c.x > 25 ? 1.25 : 1;
          for (let s = 0; s < N; s++) { step(c, h, sx, sy, hold, press && s === 0, boost); if (c.x >= W.END - HW - 0.05 && c.y < W.bar.top + 30) { arrive(c); break; } if (c.y < 0.1) { splat(c, 'street'); break; } }
          if (!c.fin && c.down <= 0 && c.x < camL + 0.5 && c.safe <= 0) splat(c, 'left');
          if (!c.fin && c.down <= 0) {
            for (let j = 0; j < cans.count; j++) { const b = W.cans[j]; if (!b.got && Math.abs(b.x - c.x) < 1.1 && Math.abs(b.y - (c.y + 1.3)) < 1.6) { b.got = c; c.pts++; c.legPts++; c.beers++; c.vx += 5; pop(b.x, b.y + 1, '+1 🍺', '#ffd23a'); say(pickOf(SAY.can(c.seat.name))); sfx('so-can', 0.6, 'ding'); board(); } }
            for (let j = 0; j < bolts.count; j++) { const b = W.bolts[j]; if (!b.got && Math.abs(b.x - c.x) < 1.2 && Math.abs(b.y - (c.y + 1.3)) < 1.7) { b.got = c; c.bolt = 4.5; c.boltN++; c.vx += 6; pop(b.x, b.y + 1, 'BOLT!', '#5ad8ff', true); say(pickOf(SAY.bolt(c.seat.name))); ctx.tone({ type: 'sawtooth', f0: 220, f1: 1760, dur: 0.5, vol: 0.08 }); ctx.vibrate(c.seat, 250); board(); } }
          }
          // pose
          const st = c.ch.st; if (Math.abs(c.vx) > 0.5) c.face = Math.sign(c.vx);
          if (c.att) { st.move = 'air'; } else if (c.ground) { st.move = Math.abs(c.vx) > 1 ? 'run' : 'stand'; st.rate = c.bolt > 0 ? 20 : 14; } else if (c.wall) st.move = 'cheer'; else st.move = c.vy < -10 ? 'tumble' : 'air';
          if (c.flip > 0) { c.flip = Math.max(0, c.flip - dt * 1.7); st.spin = c.flip > 0 ? (1 - c.flip) * PI * 2 : 0; } else st.spin = 0;
        } else if (phase === 'intro') { c.ch.st.move = 'stand'; c.face = 1; }
      }
      // two racers in the air meeting fast: the slower one loses their string
      if (phase === 'race') for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = Cs[i], b = Cs[j]; if (a.fin || b.fin || a.down > 0 || b.down > 0 || a.ground || b.ground || a.wall || b.wall || a.bumpT > 0 || b.bumpT > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy > 1.1) continue;
        const rv = Math.hypot(a.vx - b.vx, a.vy - b.vy); if (rv < 9) continue;
        const [hit, by] = Math.hypot(a.vx, a.vy) > Math.hypot(b.vx, b.vy) ? [b, a] : [a, b];
        cut(hit); hit.vy = 6; hit.vx = by.vx * 0.5; hit.flip = 1; by.bumps++; a.bumpT = b.bumpT = 0.8; kick(0.35); burst((a.x + b.x) / 2, (a.y + b.y) / 2 + 1.3, by.col, 14, 3, 6, 0.35, 0);
        pop((a.x + b.x) / 2, (a.y + b.y) / 2 + 2.5, pickOf(['BAM!', 'OOF!', 'WHAM!']), ctx.color(by.seat), true);
        say(pickOf(SAY.bump(by.seat.name, hit.seat.name))); sfx('so-thud', 0.8); ctx.vibrate(hit.seat, 150);
      }
      // the camera: fit the pack, lean ahead (the flyover drives it during the intro)
      if (phase !== 'intro') {
        let lo = 1e9, hi = -1e9, ylo = 1e9, yhi = -1e9, any = false;
        for (const c of Cs) { if (c.fin || c.down > 0) continue; any = true; lo = Math.min(lo, c.x); hi = Math.max(hi, c.x); ylo = Math.min(ylo, c.y); yhi = Math.max(yhi, c.y); }
        if (!any) for (const c of Cs) { lo = Math.min(lo, c.x); hi = Math.max(hi, c.x); ylo = Math.min(ylo, c.y); yhi = Math.max(yhi, c.y); }
        const wantW = clamp(hi - lo + 16, 27, 56), wantX = (lo + hi) / 2 + wantW * 0.08;
        cam.w += (wantW - cam.w) * Math.min(1, dt * 1.2); cam.x += (Math.max(wantX, cam.x - 6 * dt) - cam.x) * Math.min(1, dt * 2.5);
        const hh = cam.w / camera.aspect / 2, wantY = Math.max(hh - 2.5, (ylo + yhi) / 2 + 2, yhi + 4 - hh); cam.y += (wantY - cam.y) * Math.min(1, dt * 2.5);
      }
      const D = cam.w / 2 / Math.tan(camera.fov * PI / 360) / camera.aspect;
      const shx = shake ? (Math.random() - 0.5) * shake : 0, shy = shake ? (Math.random() - 0.5) * shake : 0; shake = shake > 0.01 ? shake * Math.exp(-dt0 * 9) : 0;
      camera.position.set(cam.x + shx, cam.y + 2.5 + shy, D); camera.lookAt(cam.x + shx, cam.y + shy, 0); moonS.position.x = cam.x * 0.8 + 40; stars.position.x = cam.x * 0.85;
      camera.updateMatrixWorld(); // (pops project through it this frame)
      trouble(dt, phase === 'race');
      // draw the racers, their strings, their rings, their trails
      for (const c of Cs) {
        const R = c.ch.root, vis = !(c.down > 0 && c.down < 0.5 && Math.floor(T * 12) % 2);
        R.visible = c.tag.visible = vis; R.position.set(c.x, c.y, 0); R.rotation.y = c.face * PI / 2;
        const phi = c.att ? Math.atan2(c.x - c.att.x, c.att.y - c.y) : 0; R.rotation.z += (phi - R.rotation.z) * Math.min(1, dt * (c.att ? 14 : 6));
        R.scale.setScalar(SC * (c.bolt > 0 ? 1 + Math.sin(T * 30) * 0.04 : 1));
        c.ch.update(T, dt); c.tag.position.set(c.x, c.y + c.ch.height * SC + 0.8, 0.5);
        // poses the shared body doesn't have: hanging off the string (one arm up it, legs running on air), and flying flat out
        const B = c.ch.body.children, sp0 = Math.hypot(c.vx, c.vy);
        if (B.length === 6 && phase === 'race' && !c.fin && c.down <= 0) {
          if (c.att) { const k = Math.min(1, sp0 / 18), s = Math.sin(T * (7 + 9 * k)), [na, fa, ns] = c.face > 0 ? [B[2], B[3], -1] : [B[3], B[2], 1]; // the arm nearer the TV goes up the string
            na.rotation.set(0, 0, ns * 3.0); fa.rotation.set(0.4 * s, 0, -ns * (1.2 + 0.5 * s));
            if (B[4].rotation.x || B[5].rotation.x) { B[4].rotation.set(-0.25 + 0.9 * s * k, 0, -0.12); B[5].rotation.set(-0.25 - 0.9 * s * k, 0, 0.12); } } // (wheels don't kick)
          else if (!c.ground && !c.wall && sp0 > 17 && c.flip <= 0) { B[2].rotation.set(-2.9, 0, -0.18); B[3].rotation.set(-2.9, 0, 0.18); if (B[4].rotation.x || B[5].rotation.x) { B[4].rotation.set(0.45, 0, -0.08); B[5].rotation.set(0.3, 0, 0.08); } }
        }
        const o = c.i * 12;
        if (c.att) { const hh = c.ch.height * SC + 0.1, hx = c.x - Math.sin(R.rotation.z) * hh, hy = c.y + Math.cos(R.rotation.z) * hh, dx = c.att.x - hx, dy = c.att.y - hy, l = Math.hypot(dx, dy) || 1, wd = 0.07 + c.ringK * 0.13, nx = -dy / l * wd, ny = dx / l * wd;
          ropeP.set([hx - nx, hy - ny, 0.05, hx + nx, hy + ny, 0.05, c.att.x - nx, c.att.y - ny, 0.05, c.att.x + nx, c.att.y + ny, 0.05], o); }
        else if (c.missT > 0) { // nothing up there to grab: the string shoots out, and falls short
          c.missT -= dt; const u = Math.sin(Math.max(0, c.missT) / 0.28 * PI), hx = c.x + c.face * 0.3, hy = c.y + c.ch.height * SC, tx = hx + c.face * 5 * u, ty = hy + 7 * u; ropeP.set([hx - 0.06, hy + 0.04, 0.05, hx + 0.06, hy - 0.04, 0.05, tx - 0.06, ty + 0.04, 0.05, tx + 0.06, ty - 0.04, 0.05], o); }
        else ropeP.fill(0, o, o + 12);
        const tg = c.fin || c.down > 0 || phase !== 'race' ? null : c.att || (c.seat.bot ? null : aim(c));
        if (c.ringK > 0) c.ringK = Math.max(0, c.ringK - dt * 5);
        if (tg) { V.set(tg.x, tg.y, 0.2); M4.compose(V, Q.identity(), S1.setScalar(c.att ? 1 + c.ringK * 1.3 : 0.75 + Math.sin(T * 8) * 0.12)); } else M4.copy(Z0);
        rings.setMatrixAt(c.i, M4);
        // the trail: a fading ribbon of the last few places, bright when fast or on the BOLT
        c.trT -= dt; if (c.trT <= 0) { c.trT = 1 / 40; const p = c.tr.pop(); p.x = c.x; p.y = c.y + 1.3; c.tr.unshift(p); }
        const sp = Math.hypot(c.vx, c.vy), glowK = c.down > 0 || c.fin || phase !== 'race' ? 0 : c.bolt > 0 ? 1 : clamp((sp - 15) / 12, 0, 0.8);
        const cr = c.bolt > 0 ? 0.35 : c.col.r, cg = c.bolt > 0 ? 0.85 : c.col.g, cb = c.bolt > 0 ? 1 : c.col.b;
        for (let j = 0; j < TRAIL; j++) { const px = j === 0 ? c.x : c.tr[j].x, py = j === 0 ? c.y + 1.3 : c.tr[j].y, w = 0.45 * (1 - j / TRAIL), v = (c.i * TRAIL + j) * 6, f = glowK * (1 - j / TRAIL);
          trailP[v] = px; trailP[v + 1] = py - w; trailP[v + 2] = -0.1; trailP[v + 3] = px; trailP[v + 4] = py + w; trailP[v + 5] = -0.1;
          trailC[v] = trailC[v + 3] = cr * f; trailC[v + 1] = trailC[v + 4] = cg * f; trailC[v + 2] = trailC[v + 5] = cb * f; }
      }
      ropeG.attributes.position.needsUpdate = true; rings.instanceMatrix.needsUpdate = true; trailG.attributes.position.needsUpdate = true; trailG.attributes.color.needsUpdate = true;
      for (let j = 0; j < cans.count; j++) { const b = W.cans[j]; if (b.got) M4.copy(Z0); else { V.set(b.x, b.y + Math.sin(T * 3 + j) * 0.2, 0); E.set(0.3, T * 3 + j, 0.2); M4.compose(V, Q.setFromEuler(E), S1.setScalar(1.25)); } cans.setMatrixAt(j, M4); }
      cans.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < bolts.count; j++) { const b = W.bolts[j]; if (b.got) M4.copy(Z0); else { V.set(b.x, b.y + Math.sin(T * 4 + j) * 0.3, 0); E.set(0.5, T * 5 + j, -0.3); M4.compose(V, Q.setFromEuler(E), S1.setScalar(1.5 + Math.sin(T * 9) * 0.12)); } bolts.setMatrixAt(j, M4); }
      bolts.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < taxi.length; j++) { const t = taxi[j]; t.x += t.v * dt; if (t.x > cam.x + 70) t.x = cam.x - 70; if (t.x < cam.x - 70) t.x = cam.x + 70; V.set(t.x, W.D.water ? -9 : 0, t.z); Q.setFromAxisAngle(UP, t.v > 0 ? 0 : PI); M4.compose(V, Q, S1.setScalar(1)); taxis.setMatrixAt(j, M4); }
      taxis.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < 12; j++) { const g = gullL[j]; if (!g) { gulls.setMatrixAt(j, Z0); continue; } V.set(g.x, g.y, 0.4); const fl = Math.sin(T * 13 + g.ph); E.set(0, 0, -0.15 + fl * 0.08); M4.compose(V, Q.setFromEuler(E), S1.set(1.5, 1.5 * (0.75 + fl * 0.4), 1.5)); gulls.setMatrixAt(j, M4); }
      gulls.instanceMatrix.needsUpdate = true;
      // puffs: grow, drift and go (only touched while some are alive)
      if (puffLive) { let live = 0;
        for (let i = 0; i < PUFF; i++) { const p = puff[i]; if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { puffs.setMatrixAt(i, Z0); continue; } live++;
          const f = 1 - p.life / p.max; p.x += p.vx * dt; p.y += p.vy * dt; if (p.rise) { p.vx += 0.6 * dt; } else { p.vx *= 1 - Math.min(1, dt * 4); p.vy *= 1 - Math.min(1, dt * 3); }
          V.set(p.x, p.y, p.z); E.set(f * 2, f * 3, 0); M4.compose(V, Q.setFromEuler(E), S1.setScalar(p.s * (0.5 + f * (p.rise ? 2.2 : 1.4)) * Math.min(1, (1 - f) * 4))); puffs.setMatrixAt(i, M4); }
        puffs.instanceMatrix.needsUpdate = true; puffLive = live; }
      // steam off the roof vents near the picture
      if (W.vents.length && Math.random() < dt * 1.6) { const v = W.vents[Math.floor(Math.random() * W.vents.length)]; if (Math.abs(v.x - cam.x) < cam.w * 0.6) dust(v.x, v.y, 3, { col: 0x77758c, sp: 0.35, up: 1.3, size: 0.45, life: 2.4, z: v.z, rise: 1 }); }
      // the leader wears the crown
      { let ld = null; if (phase === 'race') for (const c of Cs) if (!c.fin && c.down <= 0 && (!ld || c.x > ld.x)) ld = c;
        crown.visible = !!ld && n > 1; if (ld) { crown.position.set(ld.tag.position.x, ld.tag.position.y + 0.85 + Math.sin(T * 4) * 0.08, 0.5); crown.rotation.y = T * 2; } }
      // the city breathes: neon hums, an ad buzzes out now and then, searchlights sweep the sky
      glowM.color.setScalar(0.82 + 0.18 * Math.sin(T * 2.7)); adBuzz -= dt; if (adBuzz < -0.14) adBuzz = 2 + Math.random() * 5; adM.color.setScalar(adBuzz < 0 ? (Math.random() < 0.5 ? 0.3 : 0.6) : 0.85);
      // (two beams leaning apart, never straight up)
      for (let i = 0; i < 2; i++) { const k = i ? 1 : -1, bx = cam.x * 0.9 + k * 45 + 20, a = k * (0.32 + 0.24 * Math.sin(T * 0.28 + i * 2.1)), L = 170, w = 7, ca = Math.cos(a), sa = Math.sin(a), o = i * 9;
        skyP[o] = bx; skyP[o + 1] = -10; skyP[o + 2] = -125; skyP[o + 3] = bx - w * ca - L * sa; skyP[o + 4] = -10 + L * ca - w * sa; skyP[o + 5] = -125; skyP[o + 6] = bx + w * ca - L * sa; skyP[o + 7] = -10 + L * ca + w * sa; skyP[o + 8] = -125; }
      skyG.attributes.position.needsUpdate = true;
      // fireworks (only touched while some are alive)
      if (fireLive || fireN) { let live = 0;
        for (let i = 0; i < FIRE; i++) { const f = fire[i], o = i * 3; if (f.life <= 0) { fireP[o + 1] = -99; continue; } live++; f.life -= dt; f.vy -= 9 * dt; f.vx *= 1 - dt; f.x += f.vx * dt; f.y += f.vy * dt; const k = clamp(f.life, 0, 1); fireP[o] = f.x; fireP[o + 1] = f.y; fireP[o + 2] = 0.8; fireC[o] = f.r * k; fireC[o + 1] = f.g * k; fireC[o + 2] = f.b * k; }
        fireG.attributes.position.needsUpdate = true; fireG.attributes.color.needsUpdate = true; fireLive = live; if (!live) fireN = 0; }
      // the track along the top, and each phone's place once a second
      const span = W.END - W.blds[0].x1 + 3;
      el.dots.forEach((d, i) => { const c = Cs[i]; d.style.left = (clamp((c.x - W.blds[0].x1 + 3) / span, 0, 1) * 100).toFixed(1) + '%'; d.classList.toggle('fin', !!c.fin); d.classList.toggle('down', c.down > 0); d.classList.toggle('lit', c.lit > 0); });
      if (racing && (statusT -= dt) <= 0) { statusT = 1; const order = Cs.filter(c => !c.fin).sort((a, b) => b.x - a.x); order.forEach((c, k) => { if (c.down <= 0) ctx.status(c.seat, { msg: `${ord(nFin + k + 1)} OF ${n}${c.chain >= 2 ? ` · ${c.chain} IN A ROW` : ''}${c.bolt > 0 ? ' · BOLT' : ''}${c.lit > 0 || chop.lock === Cs.indexOf(c) && chop.g.visible ? ' · SPOTLIGHT, MOVE!' : ''}` }); }); }
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.dispose = () => { if (W) dropLeg(); for (const c of Cs) { c.ch.dispose(); c.tag.material.map.dispose(); c.tag.material.dispose(); } chop.g.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startLeg();
    return G;
  },
};
