// ---------- CRACK HEAD ALLEY: junk cars, a news helicopter overhead. Fall off the back of the shot and you blow up. ----------
// The chopper flies behind the pack, so the road always runs up the screen. The car drives itself flat out: the stick steers
// left and right, pulling it back brakes, the button hops. Every sprint is a different part of town with its own trouble:
// steam vents and dumpsters in the back alleys, trains across the road in the train yard, pillars and potholes under the
// bridge at night, ditches and big ramps on the building site. Sit right behind a car to draft it and you slingshot past.
// Baggies are a rush, pills make you numb (nothing slows you, everyone you hit goes flying). First to win 3 sprints.
// No physics engine: a car is a distance along one long curve plus a sideways offset.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { softPuffs } from '../puffs.js';

const SEG = 0.5, HW = 3.6, VMAX = 13, LATV = 5, BEHIND = 13, CR = 0.6, GRAV = 22, PI = Math.PI;
const PITCH = 50 * PI / 180, SEE = 15.5; // the chopper looks down at this angle, and always shows this much road past the leader (over a second of it, flat out)
const TRAIN_V = 26, TL = 29, WARN = 2.9, GATE = 2.5, NUMB = 3.5, DRAFT = 1.0; // (a train is in the way for about a second and a half; GATE: how far before the rails a braking car stands)
const TAIL = 50, CHUNK = 120; // road samples past the finish, to roll out on; and how long a piece of scenery is drawn as one (the pieces out of the picture are not drawn at all)
const IDLE = 6; // seconds without touching anything before a driver nods off and the car slows down (a phone that is asleep must not win)
// each kind of junk: how quickly it answers the stick, how heavy it is in a shove, and a hair of top speed
const JUNK = [
  { name: 'SHOPPING CART', grip: 8, wt: 0.8, top: 1.01, note: 'Light and twitchy' },
  { name: 'BATHTUB', grip: 5.5, wt: 1.35, top: 1.005, note: 'Heavy. Slides around' },
  { name: 'COUCH', grip: 6.5, wt: 1.1, top: 1.01, note: 'Comfy. Does everything OK' },
  { name: 'FRIDGE', grip: 6, wt: 1.6, top: 1, note: 'Heaviest. Shove people around' },
  { name: 'PORTA-POTTY', grip: 7, wt: 1.25, top: 1.005, note: 'Tall, heavy, smells' },
  { name: 'OFFICE CHAIR', grip: 9, wt: 0.6, top: 1.02, note: 'Fastest. Gets pushed around' },
  { name: 'WHEELBARROW', grip: 7.5, wt: 0.9, top: 1.01, note: 'One wheel. Grips well' },
];
const aJunk = k => (/^[AEIOU]/.test(JUNK[k].name) ? 'AN ' : 'A ') + JUNK[k].name;
// the parts of town: one per sprint
const DIST = [
  { id: 'alleys', name: 'THE BACK ALLEYS', tip: 'steam vents launch you. dumpsters do not move', bg: 0x2b2a28, fog: [34, 72], hemi: [0xfff1dc, 0x4a4036, 1.35], sun: [0xffe2b0, 2.1], walk: 0x8f8c86, ground: 0x34302c },
  { id: 'yard', name: 'THE TRAIN YARD', tip: 'trains cross the road. pull back to brake', bg: 0x3e3a34, fog: [34, 72], hemi: [0xffe6c4, 0x4a3a2c, 1.3], sun: [0xffc58a, 2.0], walk: 0x6f665b, ground: 0x4a4238 },
  { id: 'under', name: 'UNDER THE BRIDGE', tip: 'pillars in the road. potholes everywhere', bg: 0x10141d, fog: [26, 62], hemi: [0x93a4dc, 0x3a2c20, 1.75], sun: [0xc0ceff, 1.4], walk: 0x6a6e76, ground: 0x242933, night: true },
  { id: 'site', name: 'THE BUILDING SITE', tip: 'ditches across the road. take a ramp or hop', bg: 0x4c4840, fog: [34, 74], hemi: [0xfff4e0, 0x5a4a38, 1.4], sun: [0xfff0d0, 2.2], walk: 0x9a8a70, ground: 0x6b5a44 },
];
const TICKER = [
  'POLICE ADVISE RESIDENTS TO STAY INDOORS AND HIDE THEIR SHOPPING CARTS',
  'LOCAL MAN: "I HAVE NEVER SEEN A COUCH GO THAT FAST"',
  'THE BATHTUB IS STILL IN THE LEAD. WE CANNOT STRESS THIS ENOUGH.',
  'SKY 6 REMINDS YOU: DUMPSTERS ARE NOT A FORM OF TRANSPORT',
  'EXPERTS DESCRIBE THE DRIVING AS "A LOT"',
  'CITY COUNCIL STILL UNSURE WHO KEEPS BUILDING THE RAMPS',
  'RAIL COMPANY ASKS RACERS TO PLEASE STOP RACING THE TRAIN',
  'SITE FOREMAN: "THOSE RAMPS WERE NOT THERE THIS MORNING"',
  'PILL BOTTLE FOUND ON THE ROAD. LABEL JUST SAYS "YES"',
  'BRIDGE INSPECTORS HAVE LEFT THE AREA',
];
const BRICK = [0x8a4a3a, 0x7a4234, 0x93604a, 0x6e5a4c, 0x857a6c, 0x9a6b52, 0x5e4a44];
const SPRAY = [0xff3bb0, 0x3bd8ff, 0xffe23b, 0x7bff3b, 0xff7a1f, 0xb06bff, 0xf4f4f4];
const NEON = [0xff4fd8, 0x4ff0ff, 0xffe14f, 0xff5a4f];
const CONT = [0xb5452f, 0x2f6fb5, 0x3f8a4a, 0xd08a2a, 0x7a7f86, 0x8a3fa0];
const ord = k => k + (k % 100 > 10 && k % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][k % 10] || 'TH');

export default {
  id: 'alley', title: 'CRACK HEAD ALLEY', color: '#FFB21F', phoneBg: '#1A1206', music: 'alley', musicVol: 0.42,
  tagline: 'Junk cars. Four bad parts of town. Live on Sky 6.',
  tags: ['Race', 'Everyone for themselves', 'First to 3'],
  story: 'Sky 6 is live over the bad side of town, where the neighbourhood crack heads are racing cars built out of shopping carts, bathtubs and one very brave fridge. Every sprint is a different part of town: the back alleys, the train yard, under the bridge, the building site. Somebody has been leaving baggies, pills, ramps and oil all over the road. Anyone who falls off the back of the shot explodes on live television.',
  how: ['Your car drives itself, flat out. Stick LEFT and RIGHT to steer, pull it BACK to brake.', 'Yellow arrows and baggies are speed. Pills make you numb: nothing slows you down. Sit right behind a car to slingshot past it.', 'Oil slides you, fire slows you, red barrels blow up. HOP over junk. Brake for trains.', 'Fall off the bottom of the screen and you explode. Last car left, first to the end, or the leader when the clock runs out wins the sprint.'],
  phone: 'Stick: steer left and right. Pull back to brake.\nButton: HOP over the junk.',
  drinks: 'Every explosion is a sip (a train is two). The winner hands out 3.',
  wins: 'First to 3 sprints wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TARGET = Math.max(1, ctx.opt('wins', 3)), MAXS = Math.max(TARGET, ctx.opt('sprints', 7)), LEN = Math.max(80, ctx.opt('len', 330)), CAP = Math.max(5, ctx.opt('time', players.length === 1 ? 27 : 50)), L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), pick = a => a[Math.floor(rnd() * a.length)];
    const order = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const FORCE = ctx.opt('dist', -1);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2b2a28); scene.fog = new THREE.Fog(0x2b2a28, 34, 70);
    const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 90);
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x4a4036, 1.35); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.1); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['al-boom', 'kenney-scifi/explosionCrunch_002.ogg'], ['al-boom2', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['al-bump', 'kenney-impact/impactMetal_light_001.ogg'], ['al-wham', 'kenney-impact/impactMetal_heavy_001.ogg'], ['al-bell', 'kenney-impact/impactBell_heavy_000.ogg'], ['al-win', 'kenney-jingles/jingles_STEEL04.ogg']]) ctx.sound(nm, f);
    const snd = (nm, v, alt = 'thud') => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- textures and materials -----
    const asphalt = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#3d3b39'; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 500; i++) { const g = 50 + Math.random() * 30; x.fillStyle = `rgb(${g},${g - 2},${g - 4})`; x.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); }
      x.strokeStyle = '#2a2826'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { x.beginPath(); let px = Math.random() * 128, py = Math.random() * 256; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 40; py += Math.random() * 30; x.lineTo(px, py); } x.stroke(); }
      x.fillStyle = '#d9b43a'; x.fillRect(62, 20, 4, 70); x.fillRect(62, 150, 4, 70);
      const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const radial = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return keep(new THREE.CanvasTexture(c)); })();
    const roadM = keep(new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }));
    const walkM = keep(new THREE.MeshStandardMaterial({ color: 0x8f8c86, roughness: 0.9 })), groundM = keep(new THREE.MeshStandardMaterial({ color: 0x34302c, roughness: 1 }));
    const railM = keep(new THREE.MeshStandardMaterial({ color: 0x9a9ea3, roughness: 0.45, metalness: 0.3 }));
    const glowM = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    // a lamp's pool has an edge: flat in the middle, a short soft rim (the plain radial glow read as a smudge from the chopper)
    const footprint = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.5, 'rgba(255,255,255,.7)'); g.addColorStop(0.78, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return keep(new THREE.CanvasTexture(c)); })();
    const poolM = keep(new THREE.MeshBasicMaterial({ map: footprint, color: 0xffa64a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    const steamM = keep(new THREE.MeshBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: 0, depthWrite: false }));
    const sigM = keep(new THREE.MeshBasicMaterial({ color: 0x3a0806 })), copR = keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a })), copB = keep(new THREE.MeshBasicMaterial({ color: 0x2a5cff }));
    // what glows is not run through the film look the rest gets: that turned orange fire and yellow arrows into cream
    const flameM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, toneMapped: false }));
    const tongues = (r, h) => { const gs = [[0, 0, 1, 1, 0xff5a10], [-0.3, 0.45, 0.6, 0.72, 0xff8a1a], [-0.38, -0.4, 0.55, 0.62, 0xff7412], [-0.52, 0.02, 0.5, 0.6, 0xffd23a]].map(([x, z, w, t, col]) => { const g = new THREE.ConeGeometry(r * w, h * t, 7).toNonIndexed().translate(x * r, (t - 1) * h / 2, z * r), n = g.attributes.position.count, k = new THREE.Color(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }); const g = mergeGeometries(gs); gs.forEach(x => x.dispose()); return g; };
    const padM = keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
    const cutM = keep(new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })), haloM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false })), skidM = keep(new THREE.MeshBasicMaterial({ color: 0x0c0a09, transparent: true, opacity: 0.5, depthWrite: false }));
    const oilM = keep(new THREE.MeshBasicMaterial({ color: 0x221c2c, transparent: true, opacity: 0.85, depthWrite: false })), sheenM = keep(new THREE.MeshBasicMaterial({ color: 0x8a72c0, transparent: true, opacity: 0.4, depthWrite: false }));
    const windM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    const numbM = keep(new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const lampM = keep(new THREE.MeshBasicMaterial({ map: radial, color: 0xfff0c8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    const spotM = keep(new THREE.MeshBasicMaterial({ map: radial, color: 0xdfe8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const shadeM = keep(new THREE.MeshBasicMaterial({ map: radial, color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    const chev = (() => { const sh = new THREE.Shape(); sh.moveTo(0.6, 0); sh.lineTo(-0.2, 0.7); sh.lineTo(-0.6, 0.7); sh.lineTo(0.2, 0); sh.lineTo(-0.6, -0.7); sh.lineTo(-0.2, -0.7); sh.closePath(); const g = new THREE.ShapeGeometry(sh); g.rotateX(-PI / 2); return keep(g); })();
    const blob = keep(new THREE.CircleGeometry(1, 18).rotateX(-PI / 2));
    // unit shapes for the scenery: scaled per piece, then baked
    const B1 = keep(new THREE.BoxGeometry(1, 1, 1)), C1 = keep(new THREE.CylinderGeometry(1, 1, 1, 10)), K1 = keep(new THREE.ConeGeometry(1, 1, 10)), S1 = keep(new THREE.SphereGeometry(1, 8, 6)), Q1 = keep(new THREE.PlaneGeometry(1, 1)), T1 = keep(new THREE.TorusGeometry(0.3, 0.12, 6, 12));
    // every shared material on a hidden stand-in from the start, so all their shaders are made as the game comes up: a part of
    // town using one the first part didn't (the glowing signs) made its shader as that sprint began
    for (const m of [roadM, walkM, groundM, railM, glowM, poolM, steamM, sigM, copR, copB, padM, cutM, oilM, sheenM, windM, numbM, lampM, spotM, shadeM]) { const d = new THREE.Mesh(B1, m); d.visible = false; scene.add(d); }

    // ----- the road: one long curve, sampled every half unit -----
    let S = [], track = null, feats = [], fireMesh = null, steamMesh = null, crosses = [], D = DIST[0], END = 0, fin = false;
    const at = (d, o = {}) => { const f = Math.max(0, Math.min(S.length - 1.001, d / SEG)), i = Math.floor(f), k = f - i, a = S[i], b = S[i + 1]; const tx = a.tx + (b.tx - a.tx) * k, tz = a.tz + (b.tz - a.tz) * k, l = Math.hypot(tx, tz) || 1; o.x = a.x + (b.x - a.x) * k; o.z = a.z + (b.z - a.z) * k; o.tx = tx / l; o.tz = tz / l; o.nx = -tz / l; o.nz = tx / l; return o; }; // (a call that runs every frame hands in an object to fill)
    const place = (o, d, lat, y = 0) => { const p = at(d); o.position.set(p.x + p.nx * lat, y, p.z + p.nz * lat); o.rotation.y = -Math.atan2(p.tz, p.tx); return p; };
    // put a piece of scenery at road sample i (fractions are fine), `lat` to the side; local x runs along the road, local +z points to +lat
    const add = (grp, obj, i, lat, y = 0, ry = 0) => { const s = S[Math.max(0, Math.min(S.length - 1, Math.round(i)))]; obj.position.set(s.x + s.nx * lat, y, s.z + s.nz * lat); obj.rotation.set(0, -Math.atan2(s.tz, s.tx) + ry, 0); (grp.cut ? grp.cut[Math.min(grp.cut.length - 1, Math.max(0, Math.floor(i / CHUNK)))] : grp).add(obj); return obj; };
    const pieces = () => ({ cut: Array.from({ length: Math.ceil(S.length / CHUNK) }, () => new THREE.Group()) });
    const bx = (grp, w, h, d, col, i, lat, y, ry = 0) => add(grp, P(B1, col, null, { s: [w, h, d] }), i, lat, y, ry);
    const cy = (grp, r, h, col, i, lat, y) => add(grp, P(C1, col, null, { s: [r, h, r] }), i, lat, y);
    const cn = (grp, r, h, col, i, lat, y) => add(grp, P(K1, col, null, { s: [r, h, r] }), i, lat, y);
    const sp = (grp, r, col, i, lat, y, sy = 1) => add(grp, P(S1, col, null, { s: [r, r * sy, r] }), i, lat, y);
    const face = (grp, w, h, col, i, sd, lat, y) => add(grp, P(Q1, col, null, { s: [w, h, 1] }), i, lat, y, sd > 0 ? PI : 0); // a flat thing on a wall, facing the road
    const strip = (a, b, y) => { // a band from lat a to lat b (a on the + side) the whole length of the road
      const pos = [], uvs = [], idx = [];
      S.forEach((s, i) => { pos.push(s.x + s.nx * a, y, s.z + s.nz * a, s.x + s.nx * b, y, s.z + s.nz * b); uvs.push(0, i * SEG / 6, 1, i * SEG / 6); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const flat = (geo, d, lat, y, sx = 1, sz = 1, sy = 1) => { const p = at(d), g = geo.clone(), m = new THREE.Matrix4(); m.compose(new THREE.Vector3(p.x + p.nx * lat, y, p.z + p.nz * lat), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(p.tz, p.tx)), new THREE.Vector3(sx, sy, sz)); return g.applyMatrix4(m); };
    const merged = (gs, m) => { if (!gs.length) return null; const g = mergeGeometries(gs, false); gs.forEach(x => x.dispose()); return new THREE.Mesh(g, m); };
    const ii = d => d / SEG;

    // ----- each part of town gets dressed its own way -----
    function brickBlock(side, glow, sd, i, len) {
      const o = HW + 1.6, dep = 4.5, h = 2.4 + Math.floor(rnd() * 4) * 1.1, col = pick(BRICK), lat = sd * (o + dep / 2), dark = new THREE.Color(col).multiplyScalar(0.7);
      bx(side, len - 0.15, h, dep, col, i, lat, h / 2);
      bx(side, len - 0.6, 0.06, dep - 0.45, 0x55534f, i, lat, h + 0.03);
      if (rnd() < 0.35) bx(side, 1.2, 0.9, 1.2, dark, i + ii((rnd() - 0.5) * (len - 2)), lat + sd * (rnd() - 0.5) * 1.6, h + 0.45);
      for (let j = 0, k = 1 + Math.floor(rnd() * 3); j < k; j++) {
        const ix = i + ii((rnd() - 0.5) * (len - 1.6)), la = lat + (rnd() - 0.5) * (dep - 1.4), r = rnd();
        if (r < 0.45) { bx(side, 0.9, 0.5, 0.7, 0xa3aab0, ix, la, h + 0.25); cy(side, 0.26, 0.04, 0x2a2e31, ix, la, h + 0.52); }
        else if (r < 0.65) { cy(side, 0.12, 0.6, 0x7d858b, ix, la, h + 0.3); cy(side, 0.2, 0.06, 0x5d656b, ix, la, h + 0.62); }
        else if (r < 0.8 && h > 4) { cy(side, 0.7, 1.3, 0x7a5236, ix, la, h + 0.95); cn(side, 0.78, 0.5, 0x4d3526, ix, la, h + 1.85); for (const [a, b] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) bx(side, 0.08, 0.32, 0.08, 0x3a2a20, ix + ii(a), la + b, h + 0.16); }
        else bx(side, 1.1, 0.14, 0.8, 0x9fd0e0, ix, la, h + 0.07);
      }
      // windows on the side that faces the road; some lit
      for (let y = 1.15; y < h - 0.5; y += 1.1) for (let dx = -len / 2 + 0.8; dx < len / 2 - 0.5; dx += 1.3) {
        if (y < 1.5 && rnd() < 0.5) continue;
        const lit = rnd() < (D.night ? 0.42 : 0.16);
        face(lit && D.night ? glow : side, 0.55, 0.7, lit ? pick([0xffd27a, 0xffe9b0, 0xbfe0ff]) : 0x28343c, i + ii(dx), sd, sd * (o - 0.02), y);
      }
      if (h > 3 && rnd() < 0.45) { const fx = i + ii((rnd() - 0.5) * (len - 2.4)); for (let y = 1.7; y < h - 0.3; y += 1.1) { bx(side, 1.7, 0.06, 0.55, 0x2b2b2b, fx, sd * (o - 0.28), y); bx(side, 1.7, 0.04, 0.04, 0x2b2b2b, fx, sd * (o - 0.55), y + 0.45); bx(side, 0.05, 1.1, 0.05, 0x2b2b2b, fx + ii(0.7), sd * (o - 0.5), y - 0.55); } }
      if (rnd() < 0.45) { const gx = i + ii((rnd() - 0.5) * (len - 2.5)), w = 1.2 + rnd() * 1.6; face(side, w, 0.5 + rnd() * 0.5, pick(SPRAY), gx, sd, sd * (o - 0.03), 0.75); face(side, w * 0.6, 0.3, pick(SPRAY), gx + ii(0.2), sd, sd * (o - 0.04), 0.8); }
      if (rnd() < 0.35) { const dx = i + ii((rnd() - 0.5) * (len - 2)); bx(side, 0.8, 1.3, 0.05, 0x3b2a20, dx, sd * (o - 0.025), 0.65); bx(glow, 0.22, 0.12, 0.16, 0xffdf9a, dx, sd * (o - 0.08), 1.55); }
      if (rnd() < 0.14) bx(glow, 1.3, 0.4, 0.06, pick(NEON), i + ii((rnd() - 0.5) * (len - 2)), sd * (o - 0.04), 2.1);
    }
    function clutter(side, sd, i) { // things on the pavement
      const r = rnd(), lat = sd * (HW + 0.95);
      if (r < 0.2) { bx(side, 1.6, 1, 0.9, 0x2f6b3a, i, lat, 0.5); bx(side, 1.7, 0.1, 1, 0x1e4a27, i, lat, 1.05); }
      else if (r < 0.34) cy(side, 0.3, 0.8, 0x6d7378, i, lat - sd * 0.1, 0.4);
      else if (r < 0.46) { sp(side, 0.34, 0x1a1a1a, i, lat, 0.22, 0.75); sp(side, 0.28, 0x262626, i + 0.8, lat - sd * 0.2, 0.2, 0.75); }
      else if (r < 0.54) add(side, Gp(P(T1, 0x1a1a1a, null, { r: [PI / 2, 0, 0] })), i, lat, 0.13);
      else if (r < 0.64) { bx(side, 0.6, 0.6, 0.6, 0x9a7a4a, i, lat, 0.3, 0.3); bx(side, 0.5, 0.5, 0.5, 0x8a6a3a, i, lat, 0.85, 0.7); }
      else if (r < 0.7) bx(side, 1, 0.12, 0.8, 0xb08a5a, i, lat, 0.06);
    }
    function* dress(side, glow, deco) {
      const pools = [];
      for (const sd of [1, -1]) {
        let i = 4, k = 0;
        while (i < S.length - 2) {
          const len = (D.id === 'yard' ? 5.6 : 4.5 + rnd() * 3.5), nn = Math.round(len / SEG), mid = Math.min(S.length - 1, i + (nn >> 1));
          if (D.id === 'yard' && crosses.some(x => Math.abs(mid * SEG - x.f.d) < len / 2 + 2)) { i += nn; k++; continue; } // (the train comes through here)
          if (D.id === 'alleys') {
            brickBlock(side, glow, sd, mid, len); clutter(side, sd, mid + (rnd() - 0.5) * nn * 0.6);
            if (sd > 0 && k % 2 === 0 && rnd() < 0.6) { const span = 2 * (HW + 1.6); bx(side, 0.04, 0.04, span, 0x222222, mid, 0, 4.4); for (let j = 0, m = 3 + Math.floor(rnd() * 3); j < m; j++) bx(side, 0.42, 0.5, 0.03, pick(SPRAY.concat([0xf4f4f4, 0x6a8ab0, 0xd8c0a0])), mid, (rnd() * 2 - 1) * HW, 4.12); }
          } else if (D.id === 'yard') {
            const o = HW + 4.6;
            for (let s = 0, st = 1 + Math.floor(rnd() * 3); s < st; s++) { const c = pick(CONT); bx(side, len - 0.3, 1.28, 2.4, c, mid, sd * (o + 1.2), 0.64 + s * 1.3); for (let x = -len / 2 + 0.5; x < len / 2 - 0.3; x += 0.45) bx(side, 0.08, 1.2, 0.04, new THREE.Color(c).multiplyScalar(0.75), mid + ii(x), sd * (o - 0.01), 0.64 + s * 1.3); }
            if (rnd() < 0.3) { cy(side, 0.06, 6, 0x5a5a5a, mid, sd * (HW + 3.9), 3); bx(side, 0.6, 0.2, 0.4, 0xfff0c0, mid, sd * (HW + 3.7), 6); }
            if (rnd() < 0.2) { cy(side, 0.07, 2.2, 0x3a3a3a, mid, sd * (HW + 1.1), 1.1); bx(side, 0.3, 0.6, 0.3, 0x1a1a1a, mid, sd * (HW + 1.1), 2.3); bx(glow, 0.18, 0.18, 0.05, rnd() < 0.5 ? 0xff3020 : 0x30ff60, mid, sd * (HW + 0.94), 2.4); }
            if (rnd() < 0.35) { bx(side, len - 0.6, 1.6, 1.4, pick([0x6b4a32, 0x5a5f66, 0x7a3a2a]), mid, sd * (HW + 2.7), 1.15); for (const x of [-len / 2 + 1, len / 2 - 1]) for (const z of [-0.5, 0.5]) cy(side, 0.22, 0.12, 0x1a1a1a, mid + ii(x), sd * (HW + 2.7) + z, 0.25); }
          } else if (D.id === 'under') {
            bx(side, len, 2.2, 1, 0x5d5f63, mid, sd * (HW + 2.1), 1.1);
            if (rnd() < 0.6) face(side, 1.2 + rnd() * 1.6, 0.5 + rnd() * 0.7, pick(SPRAY), mid + (rnd() - 0.5) * nn * 0.5, sd, sd * (HW + 1.58), 0.6 + rnd() * 0.8);
            if (k % 3 === 0) { bx(side, 2, 9, 2, 0x6c6e72, mid, sd * (HW + 3.6), 4.5); bx(side, 2.2, 0.3, 2.2, 0x5a5c60, mid, sd * (HW + 3.6), 9.1); }
            const r = rnd();
            if (r < 0.28) { cy(side, 0.3, 0.8, 0x3a3230, mid, sd * (HW + 1), 0.4); cn(glow, 0.26, 0.6, 0xff8a1f, mid, sd * (HW + 1), 1.05); cn(glow, 0.14, 0.45, 0xffd23a, mid, sd * (HW + 1), 1.0); pools.push(flat(blob, mid * SEG, sd * (HW + 0.2), 0.05, 2.6, 2.6)); }
            else if (r < 0.62) { cy(side, 0.06, 4.2, 0x3a3c40, mid, sd * (HW + 0.8), 2.1); bx(side, 0.9, 0.08, 0.2, 0x3a3c40, mid, sd * (HW + 0.45), 4.2); bx(glow, 0.5, 0.1, 0.3, 0xfff0c0, mid, sd * HW, 4.15); pools.push(flat(blob, mid * SEG, sd * (HW - 0.9), 0.05, 3.4, 3.4)); }
            else if (r < 0.72) { bx(side, 1.8, 0.25, 1, 0x8a8a7a, mid, sd * (HW + 1), 0.15, 0.15); }
            else clutter(side, sd, mid);
          } else { // the building site
            const o = HW + 1.8, dep = 4.2, fl = 1 + Math.floor(rnd() * 3), lat = sd * (o + dep / 2);
            for (let f = 0; f <= fl; f++) { bx(side, len - 0.3, 0.22, dep, 0xb8b4aa, mid, lat, f * 1.6 + 0.11); if (f < fl) for (const x of [-len / 2 + 0.4, 0, len / 2 - 0.4]) for (const z of [-dep / 2 + 0.3, dep / 2 - 0.3]) bx(side, 0.28, 1.6, 0.28, 0xa8a49a, mid + ii(x), lat + z, f * 1.6 + 0.9); }
            for (let f = 0; f < fl; f++) { bx(side, len - 0.3, 0.06, 0.5, 0xc89a4a, mid, sd * (o - 0.35), f * 1.6 + 1.6); for (let x = -len / 2 + 0.3; x < len / 2; x += 1.4) bx(side, 0.06, 1.6, 0.06, 0xe0b020, mid + ii(x), sd * (o - 0.6), f * 1.6 + 0.8); }
            for (let j = 0; j < 4; j++) bx(side, 0.04, 0.5, 0.04, 0x8a4a20, mid + ii((rnd() - 0.5) * len), lat + (rnd() - 0.5) * dep, fl * 1.6 + 0.45);
            const r = rnd();
            if (r < 0.3) { cn(side, 1.2, 0.9, 0xd8b878, mid, sd * (HW + 1.3), 0.45); }
            else if (r < 0.5) { for (let j = 0; j < 3; j++) add(side, Gp(P(C1, 0x7a8288, null, { s: [0.22, len * 0.5, 0.22], r: [0, 0, PI / 2] })), mid, sd * (HW + 0.9) + (j - 1) * 0.45, 0.22 + (j === 1 ? 0.0 : 0)); }
            else if (r < 0.65) { bx(side, 0.9, 1.7, 0.9, 0x2f7dc9, mid, sd * (HW + 1), 0.85); bx(side, 0.95, 0.1, 0.95, 0x1d4f80, mid, sd * (HW + 1), 1.75); }
            for (let x = -len / 2 + 0.4; x < len / 2; x += 1.6) { cn(side, 0.18, 0.5, 0xff6a1f, mid + ii(x), sd * (HW + 0.45), 0.25); cy(side, 0.12, 0.06, 0xf4f4f4, mid + ii(x), sd * (HW + 0.45), 0.3); }
            if (k % 9 === 4) { // a tower crane, its arm swung away from the road
              const cx = sd * (HW + 9); for (let y = 0; y < 13; y += 1) { bx(side, 0.6, 0.06, 0.6, 0xe0b020, mid, cx, y); for (const [a, b] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]]) bx(side, 0.06, 1, 0.06, 0xe0b020, mid + ii(a), cx + b, y + 0.5); }
              bx(side, 0.5, 0.5, 11, 0xe0b020, mid, cx + sd * 4.5, 13.2); bx(side, 1, 0.8, 1, 0xd8d8d0, mid, cx, 13.4); bx(side, 0.9, 0.9, 1.2, 0x5a5a5a, mid, cx - sd * 1.6, 13.2);
            }
          }
          i += nn + (rnd() < 0.22 ? 2 : 0); if (++k % 4 === 0) yield;
        }
      }
      // the road itself: manholes, cracks, patches, puddles
      for (let d = 12; d < END; d += 6 + rnd() * 10) {
        const r = rnd(), la = (rnd() * 2 - 1) * (HW - 0.6);
        if (r < 0.3) cy(deco, 0.45, 0.02, 0x2a2826, ii(d), la, 0.035);
        else if (r < 0.55) bx(deco, 0.9 + rnd() * 1.6, 0.02, 0.06, 0x1f1d1b, ii(d), la, 0.035, (rnd() - 0.5) * 1.2);
        else if (r < 0.75) bx(deco, 1.2 + rnd(), 0.02, 0.9 + rnd() * 0.8, D.id === 'site' ? 0x6a5640 : 0x34322f, ii(d), la, 0.033);
        else if (D.night || r < 0.85) add(deco, P(blob, D.night ? 0x2a3442 : 0x3e4a55, null, { s: [0.6 + rnd() * 0.8, 1, 0.4 + rnd() * 0.5] }), ii(d), la, 0.036);
      }
      return { pools };
    }

    // ----- the train (one, it visits each crossing) -----
    const train = (() => {
      const g = new THREE.Group();
      g.add(P(B1, 0x8a1f1a, [-2.3, 1.3, 0], { s: [4.6, 1.9, 2.2] }), P(B1, 0x2a2a2a, [-1.1, 2.55, 0], { s: [1.6, 0.7, 2.1] }), P(B1, 0xffd23a, [-0.05, 1.1, 0], { s: [0.1, 0.3, 1.8] }), P(C1, 0x2a2a2a, [-3.5, 2.5, 0], { s: [0.2, 0.6, 0.2] }));
      const kinds = [0x3a5a7a, 0x6b4a32, 0x5a5f66, 0x7a3a2a, 0x2f6b3a, 0xd08a2a, 0x6a6a72];
      for (let w = 0; w < 5; w++) { const x = -4.9 - w * 4.75 - 2.25, c = kinds[w % kinds.length]; if (w % 3 === 1) g.add(P(C1, 0x9aa0a6, [x, 1.5, 0], { s: [1.05, 4.2, 1.05], r: [0, 0, PI / 2] })); else g.add(P(B1, c, [x, 1.45, 0], { s: [4.4, 2, 2.1] }), P(B1, new THREE.Color(c).multiplyScalar(0.7), [x, 2.5, 0], { s: [4.2, 0.1, 1.9] })); g.add(P(B1, 0x222222, [x, 0.4, 0], { s: [4.4, 0.35, 1.6] })); }
      for (let x = -0.8; x > -TL + 0.5; x -= 1.6) for (const z of [-0.8, 0.8]) g.add(P(C1, 0x1a1a1a, [x, 0.32, z], { s: [0.32, 0.14, 0.32], r: [PI / 2, 0, 0] }));
      bake(g, [], { shadows: true }); g.visible = false; scene.add(g); return g;
    })();

    // The next part of town is built while the last sprint's results are up, a few milliseconds a frame: built in one go it
    // held the picture for a tenth of a second or two. It is written with the same names as the road being driven on, so
    // the two change places around every slice of the work.
    let ahead = null;
    const holdRoad = () => ({ S, track, feats, fireMesh, steamMesh, crosses, D, END }), putRoad = w => { ({ S, track, feats, fireMesh, steamMesh, crosses, D, END } = w); };
    const freeRoad = g => { if (g) { scene.remove(g); g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } };
    const planNext = () => { ahead = { road: { S: [], track: null, feats: [], fireMesh: null, steamMesh: null, crosses: [], D: DIST[FORCE >= 0 ? FORCE % 4 : order[sprint % 4]], END: 0 }, work: buildTrack(), done: false }; };
    function buildOn(ms) { if (!ahead || ahead.done) return; const now = holdRoad(), t = performance.now(); putRoad(ahead.road); do { ahead.done = !!ahead.work.next().done; } while (!ahead.done && performance.now() - t < ms); ahead.road = holdRoad(); putRoad(now); }
    function enterNext() {
      if (!ahead) planNext(); buildOn(Infinity); freeRoad(track); putRoad(ahead.road); ahead = null; scene.add(track); fin = false; train.visible = false;
      // the look of this part of town
      scene.background.setHex(D.bg); scene.fog.color.setHex(D.bg); scene.fog.near = D.fog[0]; scene.fog.far = D.fog[1];
      hemi.color.setHex(D.hemi[0]); hemi.groundColor.setHex(D.hemi[1]); hemi.intensity = D.hemi[2]; sun.color.setHex(D.sun[0]); sun.intensity = D.sun[1];
      walkM.color.setHex(D.walk); groundM.color.setHex(D.ground); roadM.color.setHex(D.night ? 0xb4bac8 : 0xffffff);
      // pickups and barrels: instanced
      const tmp = new THREE.Object3D(); let bi = 0, pi = 0, ri = 0;
      for (const p of picks) { p.on = false; p.back = 0; p.f = null; }
      for (const f of feats) {
        if ((f.k === 'bag' || f.k === 'pill') && (f.k === 'bag' ? bi < 40 : pi < 16)) { const p = picks.find(p => !p.on && p.kind === f.k); if (p) { Object.assign(p, { on: true, back: 0, f }); f.pk = p; f.k === 'bag' ? bi++ : pi++; } }
        if (f.k === 'barrel' && ri < BAR) { f.bar = ri; f.live = true; place(tmp, f.d, f.lat, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); barrelI.setMatrixAt(ri++, tmp.matrix); }
      }
      for (let j = ri; j < BAR; j++) barrelI.setMatrixAt(j, HIDE); barrelI.instanceMatrix.needsUpdate = true;
      for (const o of slicks) { o.on = false; o.m.visible = false; }
      for (let j = 0; j < SKIDS; j++) skidI.setMatrixAt(j, HIDE); skidI.instanceMatrix.needsUpdate = true;
    }
    function* buildTrack() {
      track = new THREE.Group(); crosses = [];
      // a wandering line that always heads roughly +x, so it never crosses itself
      const pts = [new THREE.Vector3(-8, 0, 0), new THREE.Vector3(0, 0, 0)]; let x = 0, z = 0, h = 0, dir = rnd() < 0.5 ? 1 : -1, len = 8;
      while (len < LEN + 60) { const st = 18 + rnd() * 14; x += Math.cos(h) * st; z += Math.sin(h) * st; len += st; pts.push(new THREE.Vector3(x, 0, z)); h = Math.max(-1, Math.min(1, h + dir * (0.2 + rnd() * 0.35))); if (rnd() < 0.7) dir = -dir; }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = Math.floor(curve.getLength() / SEG), spc = curve.getSpacedPoints(N);
      S = spc.map((p, i) => { const a = spc[Math.max(0, i - 1)], b = spc[Math.min(N, i + 1)]; let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return { x: p.x, z: p.z, tx, tz, nx: -tz, nz: tx }; });
      END = (S.length - TAIL) * SEG; yield;
      const road = new THREE.Mesh(strip(HW + 0.3, -HW - 0.3, 0.02), roadM); road.receiveShadow = true;
      const walkA = new THREE.Mesh(strip(HW + 1.6, HW + 0.3, 0.08), walkM), walkB = new THREE.Mesh(strip(-HW - 0.3, -HW - 1.6, 0.08), walkM), ground = new THREE.Mesh(strip(HW + 40, -HW - 40, -0.04), groundM);
      walkA.receiveShadow = walkB.receiveShadow = true; track.add(road, walkA, walkB, ground);
      if (D.id === 'yard') track.add(merged([1, -1].flatMap(sd => [2.2, 3.2].map(o => strip(sd * (HW + o) + 0.06, sd * (HW + o) - 0.06, 0.12))), railM)); // the sidings
      const side = pieces(), glow = new THREE.Group(), deco = new THREE.Group(), props = pieces(), EI = S.length - TAIL;
      // start and finish lines; the finish gets an arch and two police cars
      for (const [k, c1, c2] of [[16, 0xf4f4f4, 0x1a1a1a], [EI, 0xff3b30, 0xf4f4f4]]) for (let j = -6; j < 6; j++) bx(deco, 0.6, 0.03, (HW * 2 + 0.6) / 12, j % 2 ? c1 : c2, k, (j + 0.5) * (HW * 2 + 0.6) / 12, 0.04);
      { const k = EI; for (const sd of [1, -1]) bx(side, 0.3, 3.6, 0.3, 0x2a2a2a, k, sd * (HW + 0.9), 1.8); for (let j = -8; j < 8; j++) bx(side, 0.2, 0.5, (2 * HW + 2) / 16, j % 2 ? 0xf4f4f4 : 0x1a1a1a, k, (j + 0.5) * (2 * HW + 2) / 16, 3.45); }
      const reds = [], blues = [];
      for (const sd of [1, -1]) { const k = EI - 4 + sd * 3, la = sd * (HW + 1.2); bx(props, 2.2, 0.6, 1.1, 0xf4f4f4, k, la, 0.5); bx(props, 1.2, 0.45, 1.0, 0x1a1a1a, k, la, 1.0); bx(props, 0.62, 0.62, 1.12, 0x1a1a1a, k + ii(0.8), la, 0.5); reds.push(flat(B1, k * SEG, la - 0.22, 1.3, 0.3, 0.4, 0.14)); blues.push(flat(B1, k * SEG, la + 0.22, 1.3, 0.3, 0.4, 0.14)); }
      for (const m of [merged(reds, copR), merged(blues, copB)]) if (m) track.add(m);

      // ----- what's on the road: one beat every 9 to 14 units, never wall to wall -----
      feats = []; const pads = [], oils = [], sheens = [], flames = [], steams = [];
      const lane = () => (rnd() * 2 - 1) * (HW - 1.3), keepClear = [];
      if (D.id === 'yard') for (const fr of [0.36, 0.7]) { const d = Math.round(END * fr); feats.push({ k: 'cross', d, lat: 0, w: HW + 1, l: 2.4 }); keepClear.push([d - 12, d + 6]); }
      if (D.id === 'site') for (const fr of [0.28, 0.52, 0.76]) { const d = END * fr, a = lane(); feats.push({ k: 'ditch', d, lat: 0, w: HW + 1, l: 2.2 }); keepClear.push([d - 10, d + 5]); feats.push({ k: 'ramp', d: d - 6.5, lat: a, w: 1.35, l: 1.6, big: true }); if (rnd() < 0.75) feats.push({ k: 'ramp', d: d - 6.5, lat: a > 0 ? a - 3 : a + 3, w: 1.35, l: 1.6, big: true }); }
      const BLOCK = { alleys: { w: 0.8, l: 1.8, h: 1.25 }, yard: { w: 1.0, l: 2.2, h: 1.5 }, under: { w: 0.85, l: 2.2, h: 1.3 }, site: { w: 1.0, l: 3.0, h: 2.3 } }[D.id];
      for (let d = 26; d < END - 14; d += 9 + rnd() * 5) {
        if (keepClear.some(([a, b]) => d > a && d < b)) continue;
        const r = rnd(); let a = lane(), solid = false;
        if (r < 0.25) { feats.push({ k: 'pad', d, lat: a, w: 1.05, l: 2.6 }); if (rnd() < 0.4) feats.push({ k: 'pad', d: d + 3.2, lat: a, w: 1.05, l: 2.6 }); }
        else if (r < 0.37) feats.push({ k: 'ramp', d, lat: a, w: 1.35, l: 1.6 });
        else if (r < 0.47) feats.push({ k: 'oil', d, lat: a, w: 1.2, l: 2.2 });
        else if (r < 0.54) feats.push({ k: 'trash', d, lat: a, w: 0.75, l: 1.2 });
        else if (r < 0.68) { const kind = rnd() < 0.72 ? 'bag' : 'pill', line = rnd() < 0.5; for (let j = 0; j < 3; j++) feats.push({ k: kind, d: d + (line ? j * 1.6 : 0), lat: line ? a : -HW * 0.55 + j * HW * 0.55, w: 0.45, l: 0.9 }); }
        else if (r < 0.75) { feats.push({ k: 'barrel', d, lat: a, w: 0.5, l: 1 }); if (rnd() < 0.5) feats.push({ k: 'barrel', d: d + 0.3, lat: a + (a > 0 ? -1.1 : 1.1), w: 0.5, l: 1 }); }
        else if (r < 0.87) { feats.push({ k: 'block', d, lat: a, ...BLOCK, kind: D.id }); solid = true; }
        else { // this part of town's own thing
          if (D.id === 'alleys') feats.push({ k: 'vent', d, lat: a, w: 0.8, l: 1.3 });
          else if (D.id === 'under') for (let j = 0; j < 3; j++) feats.push({ k: 'hole', d: d + j * 2.4, lat: lane(), w: 0.6, l: 1 });
          else if (D.id === 'yard') feats.push({ k: 'oil', d, lat: a, w: 1.7, l: 3.4 });
          else feats.push({ k: 'ramp', d, lat: a, w: 1.35, l: 1.6, big: true });
        }
        // a second thing on the other side now and then, so you choose
        if (rnd() < 0.35) { const b = a > 0 ? -HW + 1.3 + rnd() * 1.4 : HW - 1.3 - rnd() * 1.4, k = ['pad', 'oil', 'trash'][Math.floor(rnd() * 3)]; if (!solid || Math.abs(b - a) > 2.4) feats.push({ k, d: d + 1, lat: b, w: k === 'pad' ? 1.05 : k === 'oil' ? 1.2 : 0.75, l: k === 'pad' ? 2.6 : k === 'oil' ? 2.2 : 1.2 }); }
      }
      const tmp = new THREE.Object3D(), put = (g, f) => { add(props, g, ii(f.d), 0); place(g, f.d, f.lat); }; yield;
      for (const f of feats) {
        const fi = ii(f.d);
        if (f.k === 'pad') for (let j = 0; j < 2; j++) { place(tmp, f.d - 0.6 + j * 1.2, f.lat, 0.05); tmp.scale.set(1.3, 1, 1.4); tmp.updateMatrix(); pads.push(chev.clone().applyMatrix4(tmp.matrix)); }
        else if (f.k === 'oil') { oils.push(flat(blob, f.d, f.lat, 0.04, f.l * 0.6, f.w * 0.88)); sheens.push(flat(blob, f.d + 0.25, f.lat - 0.2, 0.045, f.l * 0.27, f.w * 0.3)); }
        else if (f.k === 'ramp') { const g = Gp(P(new THREE.BoxGeometry(1.8, 0.1, 2.7), f.big ? 0xff7a1f : 0xc8a060, [0, 0.32, 0], { r: [0, 0, 0.36] }), P(new THREE.BoxGeometry(0.12, 0.62, 2.7), f.big ? 0x9a4a10 : 0x7a5a30, [0.78, 0.31, 0]), P(new THREE.BoxGeometry(1.8, 0.02, 0.3), 0xffd23a, [0, 0.39, 1.2], { r: [0, 0, 0.36] }), P(new THREE.BoxGeometry(1.8, 0.02, 0.3), 0xffd23a, [0, 0.39, -1.2], { r: [0, 0, 0.36] })); put(g, f); }
        else if (f.k === 'trash') { const g = Gp(P(new THREE.SphereGeometry(0.42, 8, 6), 0x1a1a1a, [-0.1, 0.32, 0.25], { s: [1, 0.8, 1] }), P(new THREE.SphereGeometry(0.36, 8, 6), 0x262626, [0.2, 0.28, -0.3], { s: [1, 0.8, 1] }), P(new THREE.BoxGeometry(0.5, 0.4, 0.5), 0x9a7a4a, [0.25, 0.2, 0.25], { r: [0, 0.5, 0] })); put(g, f); place(tmp, f.d, f.lat, 0.95); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); flames.push(tongues(0.62, 1.7).applyMatrix4(tmp.matrix)); }
        else if (f.k === 'block') {
          if (f.kind === 'alleys') { bx(props, f.l, 1.05, f.w * 2, 0x2f6b3a, fi, f.lat, 0.55); bx(props, f.l + 0.1, 0.1, f.w * 2 + 0.1, 0x1e4a27, fi, f.lat, 1.12); bx(props, 0.08, 0.3, f.w * 2 + 0.05, 0xf4f4f4, fi - 1.2, f.lat, 0.7); }
          else if (f.kind === 'yard') { for (const [y, s] of [[0.35, 0], [1.05, 0.2]]) bx(props, f.l - s, 0.7, f.w * 2 - s, 0x9a7a4a, fi, f.lat, y, s); bx(props, 0.06, 0.6, f.w * 2 + 0.02, 0x6b4a2a, fi - 1.5, f.lat, 0.35); }
          else if (f.kind === 'under') { bx(props, f.l, 0.6, f.w * 2, 0x2a2624, fi, f.lat, 0.45, 0.25); bx(props, f.l * 0.55, 0.45, f.w * 1.8, 0x1c1a19, fi - ii(0.1), f.lat, 0.95, 0.25); for (const x of [-0.75, 0.75]) for (const s2 of [-1, 1]) add(props, Gp(P(C1, 0x111111, null, { s: [0.26, 0.16, 0.26], r: [PI / 2, 0, 0] })), fi + ii(x), f.lat + s2 * f.w * 0.9, 0.2); cn(glow, 0.3, 0.7, 0xff8a1f, fi, f.lat, 1.5); cn(glow, 0.16, 0.5, 0xffd23a, fi, f.lat, 1.4); }
          else { bx(props, f.l, 1.2, f.w * 2, 0xf4f4f4, fi, f.lat, 0.85); bx(props, 1, 1.5, f.w * 2, 0xe0a020, fi + ii(f.l / 2 - 0.5), f.lat, 1.0); add(props, Gp(P(C1, 0xd8d4c8, null, { s: [0.75, 1.6, 0.75], r: [0, 0, PI / 2 - 0.25] })), fi - ii(0.4), f.lat, 1.75); for (const x of [-1, 0.9]) for (const s of [-1, 1]) add(props, Gp(P(C1, 0x1a1a1a, null, { s: [0.32, 0.2, 0.32], r: [PI / 2, 0, 0] })), fi + ii(x), f.lat + s * f.w, 0.32); }
        }
        else if (f.k === 'vent') { bx(deco, 1.2, 0.03, 0.9, 0x3a3a3a, fi, f.lat, 0.04); for (let j = -2; j <= 2; j++) bx(deco, 0.05, 0.035, 0.8, 0x1a1a1a, fi + ii(j * 0.22), f.lat, 0.045); steams.push(flat(new THREE.CylinderGeometry(0.35, 0.75, 2.4, 10, 1, true), f.d, f.lat, 1.2)); }
        else if (f.k === 'hole') { add(deco, P(blob, 0x0d0d0f, null, { s: [0.7, 1, 0.55] }), fi, f.lat, 0.036); add(deco, P(blob, 0x2a2826, null, { s: [0.85, 1, 0.68] }), fi, f.lat, 0.034); }
        else if (f.k === 'ditch') { bx(deco, f.l, 0.02, 2 * HW + 0.6, 0x16110d, fi, 0, 0.04); for (const s of [-1, 1]) bx(props, 0.35, 0.18, 2 * HW + 0.6, 0x7a6040, fi + s * ii(f.l / 2 + 0.2), 0, 0.09); for (const sd of [1, -1]) { bx(props, 0.12, 0.9, 0.12, 0xff6a1f, fi - ii(1.6), sd * (HW + 0.5), 0.45); bx(props, 0.1, 0.25, 1.2, 0xf4f4f4, fi - ii(1.6), sd * (HW + 0.2), 0.8); } }
        else if (f.k === 'cross') {
          for (const z of [-0.72, 0.72]) bx(props, 0.12, 0.08, 2 * HW + 30, 0x6a6a6a, fi + ii(z), 0, 0.06);
          for (let j = -12; j <= 12; j++) bx(deco, 1.9, 0.03, 0.3, 0x4a3426, fi, j * 1.3, 0.035);
          const x = { f, st: 'idle', t: 0, pos: 0, arms: [], gate: 1 }, lights = [];
          for (const sd of [1, -1]) {
            const pv = add(track, new THREE.Group(), fi - ii(1.9), sd * (HW + 0.7), 1.0), arm = new THREE.Group();
            for (let j = 0; j < 6; j++) arm.add(P(B1, j % 2 ? 0xf4f4f4 : 0xff2a2a, [0, 0, -sd * (j + 0.5) * (HW + 0.4) / 6], { s: [0.12, 0.12, (HW + 0.4) / 6] }));
            bake(arm, [], { shadows: true }); pv.add(arm); x.arms.push({ arm, sd });
            cy(props, 0.07, 2.6, 0xd8d8d8, fi - ii(1.9), sd * (HW + 0.85), 1.3);
            const X = Gp(P(B1, 0xf4f4f4, [0, 0, 0], { s: [0.04, 0.16, 1.1], r: [0.62, 0, 0] }), P(B1, 0xf4f4f4, [0, 0, 0], { s: [0.04, 0.16, 1.1], r: [-0.62, 0, 0] })); add(props, X, fi - ii(1.95), sd * (HW + 0.85), 2.55);
            bx(props, 0.08, 0.32, 0.8, 0x1a1a1a, fi - ii(1.95), sd * (HW + 0.85), 1.9); for (const z of [-0.25, 0.25]) lights.push(flat(B1, f.d - 2.0, sd * (HW + 0.85) + z, 1.9, 0.06, 0.22, 0.22));
          }
          const lm = merged(lights, sigM); if (lm) track.add(lm); crosses.push(x);
        }
      }
      // light pools at night, steam over the vents
      yield; const { pools } = yield* dress(side, glow, deco);
      for (const g of side.cut) if (g.children.length) { yield; bake(g, [], { shadows: false }); track.add(g); g.children.forEach(m => { m.receiveShadow = true; }); }
      yield;
      if (glow.children.length) { bake(glow, [], { shadows: false }); glow.children.forEach(m => { m.material = glowM; }); track.add(glow); }
      yield; if (deco.children.length) { bake(deco, [], { shadows: false }); deco.children.forEach(m => { m.receiveShadow = true; }); track.add(deco); }
      for (const g of props.cut) if (g.children.length) { yield; bake(g, [], { shadows: true }); track.add(g); }
      const pm = merged(pads, padM); if (pm) { pm.renderOrder = 3; track.add(pm); }
      const om = merged(oils, oilM), hm = merged(sheens, sheenM); if (om) { om.renderOrder = 2; hm.renderOrder = 3; track.add(om, hm); }
      fireMesh = merged(flames, flameM); if (fireMesh) track.add(fireMesh);
      steamMesh = merged(steams, steamM); if (steamMesh) { steamMesh.renderOrder = 5; track.add(steamMesh); }
      const pl = merged(pools.filter(Boolean), poolM); if (pl) { pl.renderOrder = 4; track.add(pl); }
    }
    // pickups: a baggie (a rush) and a pill bottle (numb)
    const geoOf = g => { bake(g, [], { shadows: false }); const m = g.children.find(c => c.isMesh); return keep(m.geometry); };
    const bagGeo = geoOf(Gp(P(B1, 0xf4f4f4, [0, 0, 0], { s: [0.08, 0.5, 0.42] }), P(B1, 0xff3b30, [0, 0.18, 0], { s: [0.1, 0.06, 0.44] }), P(B1, 0xffd23a, [0, -0.05, 0], { s: [0.12, 0.2, 0.2], r: [PI / 4, 0, 0] })));
    const pillGeo = geoOf(Gp(P(C1, 0xff7a1f, [0, 0, 0], { s: [0.2, 0.42, 0.2] }), P(C1, 0xf4f4f4, [0, 0.26, 0], { s: [0.23, 0.12, 0.23] }), P(B1, 0xf4f4f4, [0, 0, 0.19], { s: [0.26, 0.22, 0.02] })));
    const barGeo = geoOf(Gp(P(C1, 0xc8231a, [0, 0.5, 0], { s: [0.38, 1, 0.38] }), P(C1, 0x8a1610, [0, 0.3, 0], { s: [0.4, 0.06, 0.4] }), P(C1, 0x8a1610, [0, 0.72, 0], { s: [0.4, 0.06, 0.4] }), P(B1, 0xffd23a, [0, 0.5, 0.36], { s: [0.3, 0.3, 0.06], r: [0, 0, PI / 4] })));
    const bagI = new THREE.InstancedMesh(bagGeo, SKIN, 40), pillI = new THREE.InstancedMesh(pillGeo, SKIN, 16), BAR = 24, barrelI = new THREE.InstancedMesh(barGeo, SKIN, BAR);
    const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
    const haloI = new THREE.InstancedMesh(blob, haloM, 56); haloM.map = footprint; haloI.renderOrder = 3; haloI.frustumCulled = false; scene.add(haloI); for (let i = 0; i < 56; i++) haloI.setColorAt(i, new THREE.Color(i < 40 ? 0xffd23a : 0xff5fd0));
    for (const m of [bagI, pillI, barrelI]) { m.frustumCulled = false; m.castShadow = true; scene.add(m); }
    const picks = [...Array.from({ length: 40 }, (_, i) => ({ kind: 'bag', i, on: false, back: 0, f: null })), ...Array.from({ length: 16 }, (_, i) => ({ kind: 'pill', i, on: false, back: 0, f: null }))];
    // oil that knocked-out players throw in front of the leader
    const slicks = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(blob, oilM); m.scale.set(1.35, 1, 1.05); m.renderOrder = 2; m.visible = false; scene.add(m); return { on: false, m, d: 0, lat: 0 }; });
    // smoke, dust and fireballs are soft puffs, all in one draw; bits of junk are little boxes, all in another
    let shake = 0, pk = 0, bk = 0, sk = 0;
    const PUFFS = 120, BITS = 48, puffs = softPuffs(PUFFS, keep, { detail: 9, soft: 1.3 }); puffs.mesh.material.toneMapped = false; puffs.mesh.renderOrder = 7; scene.add(puffs.mesh);
    const airs = Array.from({ length: PUFFS }, () => ({ t: 1, life: 0 })), R1 = () => Math.random() * 2 - 1;
    const puff = (x, y, z, vx, vy, vz, s0, s1, life, col, a) => { const q = airs[pk]; pk = (pk + 1) % PUFFS; q.t = 0; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.s0 = s0; q.s1 = s1; q.life = life; q.a = a; q.col = col; };
    const bitsI = new THREE.InstancedMesh(B1, keep(new THREE.MeshStandardMaterial({ roughness: 0.7 })), BITS), bits = Array.from({ length: BITS }, () => ({ on: false })), _c = new THREE.Color();
    const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < BITS; i++) { bitsI.setMatrixAt(i, HIDDEN); bitsI.setColorAt(i, _c.set(0xffffff)); } bitsI.frustumCulled = false; scene.add(bitsI);
    const scatter = (x, y, z, n, v, cols) => { for (let i = 0; i < n; i++) { const j = bk; bk = (bk + 1) % BITS; const w = 0.12 + Math.random() * 0.22; Object.assign(bits[j], { on: true, t: 0, x, y, z, vx: R1() * v, vy: 3 + Math.random() * v, vz: R1() * v, rx: R1() * 3, rz: R1() * 3, w, h: w * (0.4 + Math.random()), spin: R1() * 14 }); bitsI.setColorAt(j, _c.set(cols[i % cols.length])); } bitsI.instanceColor.needsUpdate = true; };
    const dustOf = () => D.id === 'yard' ? 0x8a7258 : D.id === 'site' ? 0xb09a74 : D.night ? 0x59606e : 0x8c867e;
    const dust = (c, n, v = 1.6) => { const p = c.root.position; for (let i = 0; i < n; i++) puff(p.x + R1() * 0.4, 0.2, p.z + R1() * 0.4, R1() * v, 0.5 + Math.random() * 0.6, R1() * v, 0.25, 0.75, 0.55, dustOf(), 0.4); };
    // tyre marks: two short stripes at a time, the oldest wiped first
    const SKIDS = 180, skidI = new THREE.InstancedMesh(keep(mergeGeometries([-0.32, 0.32].map(z => new THREE.PlaneGeometry(0.62, 0.13).rotateX(-PI / 2).translate(0, 0, z)))), skidM, SKIDS); skidI.frustumCulled = false; skidI.renderOrder = 1; scene.add(skidI);
    const booms = Array.from({ length: 4 }, () => { const a = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 14, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 1, depthWrite: false, toneMapped: false }))); a.visible = false; scene.add(a); return { a, t: 9 }; });
    function boomAt(x, z, big = 1, cols = [0x2a2a2a, 0x6a6a6a, 0xc8231a]) {
      const b = booms.find(b => b.t > 0.2) || booms[0]; b.t = 0; b.big = big; b.a.position.set(x, 0.8, z); b.a.visible = true; shake = Math.max(shake, 0.6 * big);
      for (let i = 0; i < 9; i++) puff(x + R1() * 0.4, 0.5 + Math.random(), z + R1() * 0.4, R1() * 3.4 * big, 1.5 + Math.random() * 3, R1() * 3.4 * big, 0.75 * big, 2.2 * big, 0.55 + Math.random() * 0.3, [0xffd23a, 0xff8a1f, 0xff4a10][i % 3], 1);
      for (let i = 0; i < 7; i++) puff(x + R1() * 0.6, 0.8 + Math.random(), z + R1() * 0.6, R1() * 1.6 * big, 2 + Math.random() * 1.6, R1() * 1.6 * big, 0.8 * big, 2.5 * big, 1.2 + Math.random() * 0.5, i % 2 ? 0x2c2926 : 0x45403b, 0.75);
      scatter(x, 0.8, z, Math.round(9 * big), 5.5 * big, cols);
    }
    // the edge of the shot: a red line on the road that comes up as somebody drops back toward it. Over it, you blow up.
    const cutLine = new THREE.Mesh(keep(mergeGeometries(Array.from({ length: 9 }, (_, j) => new THREE.PlaneGeometry(0.42, 0.56).rotateX(-PI / 2).translate(0, 0, (j - 4) * 0.82)))), cutM); cutLine.renderOrder = 4; cutLine.visible = false; scene.add(cutLine);
    const startArrows = (() => { const gs = [0, 1.6, 3.2].map(x => chev.clone().scale(2.2, 1, 2.2).translate(x, 0, 0)); const m = new THREE.Mesh(mergeGeometries(gs), padM); gs.forEach(g => g.dispose()); m.renderOrder = 4; m.visible = false; scene.add(m); return m; })();
    // the news chopper: a spotlight on the leader at night, its shadow by day
    const spot = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), spotM); spot.scale.set(7, 1, 7); spot.renderOrder = 6; spot.visible = false; scene.add(spot);
    const shade = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), shadeM); shade.scale.set(5, 1, 2.4); shade.renderOrder = 1; scene.add(shade);

    // ----- the cars -----
    function junk(kind, col) {
      const g = new THREE.Group(), c = new THREE.Color(col), dark = c.clone().multiplyScalar(0.55), W = 0x1a1a1a;
      const wheels = (sizes) => [[-0.5, 0.36], [0.5, 0.36], [-0.5, -0.36], [0.5, -0.36]].forEach(([x, z], i) => g.add(P(new THREE.CylinderGeometry(sizes[i], sizes[i], 0.12, 10), W, [x, sizes[i], z], { r: [PI / 2, 0, 0] })));
      if (kind === 0) { g.add(P(new THREE.BoxGeometry(1.2, 0.55, 0.8), 0xb9c2c9, [0, 0.62, 0]), P(new THREE.BoxGeometry(1.1, 0.05, 0.72), dark, [0, 0.38, 0]), P(new THREE.BoxGeometry(0.06, 0.5, 0.8), c, [-0.66, 0.85, 0])); wheels([0.12, 0.12, 0.12, 0.12]); }
      else if (kind === 1) { g.add(P(new THREE.CylinderGeometry(0.48, 0.42, 0.55, 14), 0xf4f1ea, [0, 0.62, 0], { s: [1.4, 1, 0.9] }), P(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 14), 0x7fc6ff, [0, 0.86, 0], { s: [1.35, 1, 0.85] }), P(new THREE.SphereGeometry(0.07, 6, 5), c, [0.55, 0.92, 0])); for (const [x, z] of [[-0.45, 0.3], [0.45, 0.3], [-0.45, -0.3], [0.45, -0.3]]) g.add(P(new THREE.SphereGeometry(0.11, 6, 5), 0xd4b06a, [x, 0.25, z])); wheels([0.13, 0.13, 0.13, 0.13]); }
      else if (kind === 2) { g.add(P(new THREE.BoxGeometry(1.3, 0.35, 0.85), c, [0, 0.55, 0]), P(new THREE.BoxGeometry(0.3, 0.6, 0.85), dark, [-0.55, 0.9, 0]), P(new THREE.BoxGeometry(1.3, 0.3, 0.18), dark, [0, 0.8, 0.42]), P(new THREE.BoxGeometry(1.3, 0.3, 0.18), dark, [0, 0.8, -0.42])); wheels([0.2, 0.16, 0.22, 0.2]); }
      else if (kind === 3) { g.add(P(new THREE.BoxGeometry(1.35, 0.6, 0.85), 0xeeeeee, [0, 0.62, 0]), P(new THREE.BoxGeometry(0.04, 0.4, 0.06), 0x9a9a9a, [0.4, 0.95, 0.44]), P(new THREE.BoxGeometry(0.5, 0.2, 0.5), c, [0.35, 0.92, 0])); wheels([0.18, 0.18, 0.18, 0.18]); }
      else if (kind === 4) { g.add(P(new THREE.BoxGeometry(0.85, 1.4, 0.85), 0x2f7dc9, [0, 0.95, 0]), P(new THREE.BoxGeometry(0.9, 0.12, 0.9), 0x1d4f80, [0, 1.7, 0]), P(new THREE.BoxGeometry(0.06, 0.8, 0.6), c, [0.44, 0.95, 0])); wheels([0.16, 0.16, 0.16, 0.16]); }
      else if (kind === 5) { g.add(P(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 6), 0x555555, [0, 0.35, 0]), P(new THREE.BoxGeometry(0.75, 0.14, 0.75), c, [0, 0.58, 0]), P(new THREE.BoxGeometry(0.12, 0.7, 0.7), dark, [-0.36, 0.95, 0])); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; g.add(P(new THREE.BoxGeometry(0.5, 0.05, 0.08), 0x333333, [Math.cos(a) * 0.22, 0.15, Math.sin(a) * 0.22], { r: [0, -a, 0] }), P(new THREE.SphereGeometry(0.07, 6, 5), W, [Math.cos(a) * 0.45, 0.07, Math.sin(a) * 0.45])); } }
      else { g.add(P(new THREE.CylinderGeometry(0.5, 0.25, 0.45, 12), c, [0, 0.55, 0], { s: [1.4, 1, 1] }), P(new THREE.BoxGeometry(1, 0.05, 0.05), 0x6b4a2f, [-0.6, 0.55, 0.3]), P(new THREE.BoxGeometry(1, 0.05, 0.05), 0x6b4a2f, [-0.6, 0.55, -0.3]), P(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12), W, [0.6, 0.22, 0], { r: [PI / 2, 0, 0] })); }
      bake(g, [], { shadows: true }); return g;
    }
    const windG = keep(mergeGeometries([0, 1, 2].map(j => new THREE.BoxGeometry(1.1, 0.04, 0.04).translate(1.2 + j * 0.15, 0.5 + j * 0.25, (j - 1) * 0.4))));
    const ringG = keep(new THREE.RingGeometry(0.75, 0.95, 24).rotateX(-PI / 2)), beamI = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(6, 2.6).rotateX(-PI / 2).translate(3.6, 0.06, 0)), lampM, n); beamI.renderOrder = 5; beamI.frustumCulled = false; beamI.visible = false; scene.add(beamI); // (everybody's headlights, one draw)
    const deal = JUNK.map((_, i) => i); for (let i = deal.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deal[i], deal[j]] = [deal[j], deal[i]]; } // no two alike
    const C = players.map((seat, i) => {
      const kind = deal[i % deal.length], root = new THREE.Group(), body = junk(kind, ctx.color(seat));
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(0.62); ch.root.rotation.y = PI / 2; ch.root.position.set(kind === 4 ? 0.1 : -0.1, kind === 4 ? 0.25 : 0.45, 0); ch.st.move = 'drive';
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.set(0, 2.5, 0);
      const flame = new THREE.Mesh(keep(tongues(0.34, 1.4)), flameM); flame.rotation.z = PI / 2; flame.position.set(-1.25, 0.5, 0); flame.visible = false;
      const burn = new THREE.Mesh(keep(tongues(0.45, 1.3)), flameM); burn.position.y = 1.5; burn.visible = false;
      const wind = new THREE.Mesh(windG, windM); wind.visible = false;
      const ring = new THREE.Mesh(ringG, numbM); ring.position.y = 0.06; ring.visible = false;
      const tilt = new THREE.Group(); tilt.add(body, ch.root, flame, burn, wind); root.add(tilt, tag, ring); scene.add(root);
      return { seat, ch, root, tilt, body, tag, flame, burn, wind, ring, kind, d: 0, lat: 0, v: 0, lv: 0, y: 0, vy: 0, boost: 0, slip: 0, slow: 0, numb: 0, ditch: 0, draft: 0, brake: 0, hopT: 0, steer: 0, out: false, wins: 0, booms: 0, trains: 0, botT: rnd() * 2, botLat: 0, trashT: 0, bangT: 0, yolo: false, msg: '', outAt: 0, idle: 0, held: null, grace: 0, hopQ: 0, tumble: 0, dustT: 0, skidD: 0, cutT: 0 };
    });

    // ----- the news broadcast -----
    hud.innerHTML = `<div class="bug"><i></i>SKY 6 <b>LIVE</b><span class="where"></span><em></em></div><div class="board"></div>
      <div class="prog"><u></u>${C.map(c => `<s style="--pc:${ctx.color(c.seat)}"></s>`).join('')}<i>🏁</i></div><div class="rr"><i></i>TRAIN<i></i></div>
      <div class="third"><div class="tag">BREAKING</div><div class="head"></div><div class="tick"><span></span></div></div>`;
    const el = { clock: hud.querySelector('.bug em'), where: hud.querySelector('.bug .where'), head: hud.querySelector('.head'), tick: hud.querySelector('.tick span'), rr: hud.querySelector('.rr'), board: hud.querySelector('.board'), dots: [...hud.querySelectorAll('.prog s')], prog: hud.querySelector('.prog') };
    el.tick.textContent = TICKER.join('   ·   ') + '   ·   ' + C.map(c => `${c.seat.name} IS DRIVING ${aJunk(c.kind)}`).join('   ·   ');
    let headT = 0, headP = 0; const head = (t, hold = 1.2, big = 0) => { if (T < headT && (big < headP || !big)) return; el.head.textContent = t; headT = T + hold; headP = big; }; // (big: 1 an explosion or a train, 2 who won; it takes the line from smaller news)
    let boardKey = '';
    const ranked = () => C.slice().sort((a, b) => (a.out - b.out) || (a.out ? b.outAt - a.outAt : b.d - a.d));
    const board = () => {
      const r = ranked(), key = r.map(c => `${c.seat.uid}${c.out ? 'x' : ''}${c.wins}`).join();
      if (key !== boardKey) { boardKey = key; el.board.innerHTML = r.map((c, i) => `<span class="${c.out ? 'out' : ''}" style="--pc:${ctx.color(c.seat)}"><em>${c.out ? '💥' : i + 1}</em>${c.seat.name}<b>${'★'.repeat(c.wins)}</b></span>`).join(''); }
      return r;
    };

    let T = 0, phase = 'intro', pt = 0, rt = 0, sprint = 0, lead = null, camD = 0, camA = 0, uiT = 0, vent = 0;
    const G = { scene, camera, safe: false, done: false, results: [], headline: '', C, CAP, at, picks, get feats() { return feats; }, get phase() { return phase; }, get sprint() { return sprint; }, get lead() { return lead; }, get rt() { return rt; }, get END() { return END; }, get dist() { return D.id; }, get crosses() { return crosses; }, get ahead() { return !!ahead && ahead.done; }, get cut() { return cutLine.visible; } };

    const padFor = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Steer · pull back to brake', buttons: [{ label: 'HOP', sub: 'jump the junk' }] });
    function startSprint() {
      if (!ahead) planNext(); sprint++; phase = 'intro'; pt = ctx.test ? 1 : 3.4; rt = 0; enterNext(); lead = null; el.clock.textContent = ''; el.clock.classList.remove('low'); el.where.textContent = D.name; hud.classList.toggle('night', !!D.night);
      C.forEach((c, i) => { const row = Math.floor(i / 4), col = i % 4;
        Object.assign(c, { d: 6 - row * 2.4, lat: (col - 1.5) * 1.8 + (row ? 0.9 : 0), v: 0, lv: 0, y: 0, vy: 0, boost: 0, slip: 0, slow: 0, numb: 0, ditch: 0, draft: 0, brake: 0, hopT: 0, steer: 0, out: false, msg: '', idle: 0, held: null, grace: 0, hopQ: 0, tumble: 0, dustT: 0, skidD: 0, cutT: 0 }); c.root.visible = true; c.flame.visible = c.burn.visible = c.wind.visible = c.ring.visible = false; c.ch.st.move = 'drive'; c.ch.st.spin = 0; padFor(c);
        ctx.status(c.seat, { msg: `${JUNK[c.kind].name}: ${JUNK[c.kind].note}` }); });
      const p = place(startArrows, 13, 0, 0.07); startArrows.visible = true; camD = 4; camA = Math.atan2(p.tz, p.tx);
      board(); head(C.length === 1 ? `SPRINT ${sprint}: ONE JUNK CAR VERSUS THE CLOCK IN ${D.name}` : `SPRINT ${sprint}: ${C.length} JUNK CARS TEAR THROUGH ${D.name}`, 3, 2);
      ctx.banner(sprint === 1 ? 'START YOUR JUNK' : `SPRINT ${sprint}`, `${D.name.toLowerCase()}: ${D.tip}`, ctx.test ? 0.8 : 2.8);
    }
    function explode(c, why) {
      if (c.out) return;
      c.out = true; c.outAt = T; c.booms++; c.v = 0; c.flame.visible = c.burn.visible = c.wind.visible = c.ring.visible = false; c.held = null; c.vy = why === 'train' ? 12 : 8; c.y = 0.1; c.tumble = 0.01; boomAt(c.root.position.x, c.root.position.z, why === 'train' ? 1.6 : 1.1, [ctx.color(c.seat), 0x2a2a2a, 0x8a8f94]); c.ch.st.move = 'panic';
      if (why === 'train') c.trains++;
      snd(Math.random() < 0.5 ? 'al-boom' : 'al-boom2', 0.9, 'buzz'); ctx.vibrate(c.seat, 400);
      head(why === 'clock' ? `${c.seat.name} RAN OUT OF TIME. AND THEN EXPLODED.` : why === 'train' ? `${c.seat.name} GOT HIT BY A TRAIN. ON LIVE TELEVISION.` : `${c.seat.name} FELL OUT OF THE SHOT AND EXPLODED`, 2.5, 1);
      ctx.screen(c.seat, { kind: 'one', label: { label: 'THROW OIL', sub: 'in front of the leader' } }); ctx.status(c.seat, { msg: why === 'train' ? 'FLATTENED' : 'KABOOM' }); c.msg = 'x'; board();
    }
    const over = () => Math.max(...C.map(c => c.wins)) >= TARGET || sprint >= MAXS || (n === 1 && C[0].booms >= 3); // was that the last sprint?
    function endSprint(winner) {
      phase = 'over'; pt = ctx.test ? 1.4 : 3.4; startArrows.visible = false; cutLine.visible = false; el.rr.classList.remove('on'); for (const c of C) { c.boost = c.draft = c.numb = c.slip = 0; c.burn.visible = false; }
      if (winner) { winner.wins++; ctx.banner(`${winner.seat.name} WINS THE SPRINT`, `${winner.wins} of ${TARGET}`, pt); head(`${winner.seat.name} WINS SPRINT ${sprint} IN ${aJunk(winner.kind)}`, 9, 2); snd('al-win', 0.8, 'ding'); winner.ch.st.move = 'cheer'; }
      else { ctx.banner('NOBODY MADE IT', 'that is a lot of explosions', pt); head('NO SURVIVORS. BACK TO YOU IN THE STUDIO.', 9, 2); }
      if (!over()) planNext();
      boardKey = ''; board(); for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: winner === c ? 'You won the sprint' : c.out ? 'Kaboom' : 'Next sprint coming', body: winner ? `${winner.seat.name} has ${winner.wins} of ${TARGET}.` : 'Everybody blew up.' });
    }
    function finish() {
      const best = Math.max(...C.map(c => c.wins)), top = C.filter(c => c.wins === best && best > 0);
      G.results = C.map(c => ({ id: c.seat.uid, take: c.booms + c.trains, give: top.includes(c) ? 3 : 0, win: top.includes(c), note: top.includes(c) ? `Won ${c.wins} sprint${c.wins === 1 ? '' : 's'}` : c.trains ? `Hit by ${c.trains === 1 ? 'a train' : c.trains + ' trains'}` : c.booms ? `Exploded ${c.booms}×` : 'Never exploded' }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'rule' : 'rules'} the alley` : 'The alley won';
      G.done = true;
    }
    const hop = (c, v) => { if (c.y > 0.05 || c.ditch > 0) return false; c.vy = v; c.y = 0.06; return true; };
    const bang = (c, txt) => { if (T < c.bangT) return; c.bangT = T + 0.6; ctx.vibrate(c.seat, 150); snd('al-wham', 0.6); dust(c, 5, 3); scatter(c.root.position.x, 0.6, c.root.position.z, 4, 3, [ctx.color(c.seat), 0x8a8f94]); if (txt) head(txt); };
    // bots: look ahead, head for arrows and pickups, steer round trouble, hop over it when it is too late, brake for trains (mostly)
    function bot(c, dt) {
      c.botT -= dt; let want = c.botLat, jump = false, brake = false;
      if (c.botT <= 0) {
        c.botT = 0.25 + Math.random() * 0.2; let best = null, bs = -1e9;
        for (const f of feats) { const ahead = f.d - c.d; if (ahead < 2 || ahead > 16) continue; const good = f.k === 'pad' || f.k === 'bag' || f.k === 'pill' || (f.k === 'ramp' && !f.big); if (!good || (f.pk && !f.pk.on)) continue; const sc = -ahead * 0.3 - Math.abs(f.lat - c.lat) + (f.k === 'pad' ? 2 : f.k === 'pill' ? 2.5 : 1); if (sc > bs) { bs = sc; best = f; } }
        // a ditch coming: go for its ramp
        for (const f of feats) if (f.k === 'ditch' && f.d - c.d > 4 && f.d - c.d < 22) { let r = null; for (const g of feats) if (g.k === 'ramp' && g.big && Math.abs(g.d - (f.d - 6.5)) < 0.5 && (!r || Math.abs(g.lat - c.lat) < Math.abs(r.lat - c.lat))) r = g; if (r) best = r; }
        if (!best) { const ahead = C.find(o => o !== c && !o.out && o.d - c.d > 1.5 && o.d - c.d < 7); if (ahead && Math.random() < 0.6) best = { lat: ahead.lat }; }
        want = best ? best.lat : c.lat * 0.9 + Math.sin(T + c.botT) * 0.6;
        for (const f of feats) { const ahead = f.d - c.d; const bad = f.k === 'oil' || f.k === 'trash' || f.k === 'barrel' || f.k === 'hole' || f.k === 'block'; if (ahead < 0 || ahead > (f.k === 'block' ? 11 : 7) || !bad || (f.k === 'barrel' && !f.live)) continue; const m = f.w + (f.k === 'block' ? 1.3 : 0.9); if (Math.abs(f.lat - want) < m) want = f.lat + (want >= f.lat ? 1 : -1) * (m + 0.3); }
        c.botLat = Math.max(-HW + 0.9, Math.min(HW - 0.9, want));
      }
      for (const f of feats) {
        const ahead = f.d - c.d;
        if (ahead > 0.6 && ahead < 1.6 && (f.k === 'oil' || f.k === 'trash' || f.k === 'hole') && Math.abs(f.lat - c.lat) < f.w + CR) jump = Math.random() < 0.6;
        if (f.k === 'ditch' && ahead > 2.5 && ahead < 4.2 && c.y < 0.05) jump = true;
      }
      for (const x of crosses) if (x.st === 'warn' || x.st === 'train') {
        const ahead = x.f.d - c.d; if (ahead < 0 || ahead > 48 || c.yolo) continue;
        const clear = x.st === 'warn' ? x.t + (TL + 2 * HW + 1) / TRAIN_V : Math.max(0, (HW + 1 - (x.pos - TL)) / TRAIN_V), arrive = (ahead - 2) / Math.max(1, c.v);
        if (arrive < clear + 0.3 && ahead < 5 + c.v * 0.7) brake = true; // stop close to the gates, not miles back
      }
      return { x: Math.max(-1, Math.min(1, (c.botLat - c.lat) * 0.9)), jump, brake };
    }

    // A crossing is shut from the first bell until the last wagon is by. A car that brakes for it stands at the gate, whoever
    // bumps it, and drives on by itself when the gate opens. The chopper waits for those cars: they can't fall out of the shot.
    const shut = x => x.st === 'warn' || (x.st === 'train' && x.pos - TL < HW + CR), gateOf = x => x.f.d - GATE;
    G.update = dt => {
      T += dt; pt -= dt;
      if (phase === 'intro') { if (pt <= 0) { phase = 'race'; ctx.banner('GO!', '', 0.8); ctx.sfx('ding'); } }
      else if (phase === 'over') { if (pt <= 0) { if (over()) finish(); else startSprint(); } else buildOn(3); }
      const racing = phase === 'race', live = C.filter(c => !c.out);
      lead = live.reduce((m, c) => !m || c.d > m.d ? c : m, null);
      // steam vents puff together, the trains run, the gates go up and down
      vent = (T % 2.6) < 1.0; if (steamMesh) steamM.opacity = vent ? 0.5 + Math.sin(T * 9) * 0.08 : Math.max(0, steamM.opacity - dt * 2);
      for (const x of crosses) {
        if (x.st === 'idle' && racing && !G.safe && lead && lead.d > x.f.d - 40 && lead.d < x.f.d - 6) {
          x.st = 'warn'; x.t = WARN; head('TRAIN COMING. PULL BACK TO BRAKE.', 2.6, 1); snd('al-bell', 0.8, 'ding');
          for (const c of live) { c.yolo = c.seat.bot && Math.random() < 0.14; if (x.f.d - c.d < 70) ctx.vibrate(c.seat, 250); }
        } else if (x.st === 'warn') { x.t -= dt; if (Math.floor(x.t * 2.2) !== Math.floor((x.t + dt) * 2.2)) ctx.tone({ type: 'square', f0: 880, f1: 860, dur: 0.12, vol: 0.04 }); x.pos = -HW - x.t * TRAIN_V; if (x.t <= 0) { x.st = 'train'; x.pos = -HW; ctx.tone({ type: 'sawtooth', f0: 220, f1: 200, dur: 1.2, vol: 0.06 }); ctx.noise({ dur: 2.4, vol: 0.18, f: 280 }); } }
        if (x.st === 'train') x.pos += TRAIN_V * dt;
        if (x.st === 'train' || (x.st === 'warn' && x.t < 1.1)) { // (it can be seen coming)
          const p = at(x.f.d), a = Math.atan2(p.tz, p.tx); train.visible = true;
          train.position.set(p.x + p.nx * x.pos, 0, p.z + p.nz * x.pos); train.rotation.y = -(a + PI / 2);
          if (x.pos - TL > HW + 8) { x.st = 'done'; train.visible = false; }
          if (racing && x.st === 'train') for (const c of live) if (!c.out && Math.abs(c.d - x.f.d) < 1.15 + CR && c.y < 2.6 && c.lat - CR < x.pos && c.lat + CR > x.pos - TL) { explode(c, 'train'); shake = 1.2; }
        }
        const down = x.st === 'warn' || x.st === 'train'; x.gate += ((down ? 0 : 1) - x.gate) * Math.min(1, dt * 3);
        for (const a of x.arms) a.arm.rotation.x = a.sd * x.gate * 1.35;
      }
      const sig = crosses.some(x => x.st === 'warn' || x.st === 'train'); sigM.color.setHex(sig && (T * 4 % 2) < 1 ? 0xff2a1a : 0x3a0806);
      if (fin) { const f = (T * 5 % 2) < 1; copR.color.setHex(f ? 0xff2a2a : 0x3a0808); copB.color.setHex(f ? 0x10204a : 0x2a5cff); }

      const waits = racing ? live.reduce((m, c) => !c.out && T < c.grace && (!m || c.d < m.d) ? c : m, null) : null; // the last car the chopper waits for
      for (const c of C) {
        const st = c.ch.st;
        if (c.out) {
          if (racing && lead && T > c.trashT && (ctx.ctl(c.seat).pressed(0) || (c.seat.bot && Math.random() < dt * 0.12))) { // drop oil just ahead of the leader
            c.trashT = T + 3; const o = slicks[sk]; sk = (sk + 1) % slicks.length; Object.assign(o, { on: true, t: 0.35, d: lead.d + 11, lat: (Math.random() * 2 - 1) * (HW - 1.3) }); place(o.m, o.d, o.lat, 0.045); o.m.visible = true; head(`${c.seat.name} THREW OIL IN FRONT OF ${lead.seat.name}`);
          }
          if (c.tumble > 0 && (c.y > 0 || c.vy > 0)) { c.y += c.vy * dt; c.vy -= GRAV * dt; c.tumble += dt * 8; if (c.y <= 0) { c.y = 0; c.vy = c.vy < -6 ? -c.vy * 0.35 : 0; dust(c, 3, 2.4); } }
          if (lead && lead.d - c.d > 20) c.root.visible = false;
          continue;
        }
        const k = ctx.ctl(c.seat), b = racing && c.seat.bot ? bot(c, dt) : null, J = JUNK[c.kind];
        const sx = b ? b.x : Math.abs(k.x) > 0.12 ? Math.sign(k.x) * Math.pow(Math.min(1, Math.abs(k.x)), 1.5) : 0, br = b ? (b.brake ? 1 : 0) : Math.max(0, Math.min(1, (-k.y - 0.35 - Math.abs(k.x) * 0.3) / 0.3)); // (a thumb pushed sideways droops: only a real pull back is the brake)
        if (b || !racing || G.safe || sx || br || k.pressed(0)) c.idle = 0; else c.idle += dt;
        if (b ? b.jump : k.pressed(0)) c.hopQ = T + 0.16; // a press a moment early still counts
        c.brake += (br - c.brake) * Math.min(1, dt * 10);
        if (racing) {
          if (c.hopQ > T && T > c.hopT && !c.held && hop(c, 6.2)) { c.hopT = T + 0.9; c.hopQ = 0; ctx.tone({ type: 'square', f0: 260, f1: 520, dur: 0.12, vol: 0.05 }); }
          // steering: the stick sets how fast you slide sideways; junk answers at its own pace, oil makes it mush
          const air = c.y > 0.05, grip = air ? 1.2 : c.slip > 0 ? 1.4 : J.grip;
          // A small push of the stick is a small change of line, and letting go straightens up before it slides across the road.
          { const want = sx * LATV * (air ? 0.5 : 1), firm = !air && c.slip <= 0; c.lv += (want - c.lv) * Math.min(1, dt * grip * (firm ? (Math.abs(want) < Math.abs(c.lv) || want * c.lv < 0 ? 1.9 : 1.4) : 1)); }
          if (c.slip > 0) { c.slip -= dt; c.lv += Math.sin(T * 7 + c.botT * 5) * 9 * dt; }
          // drafting: right behind another car you go a touch faster, and after a second you slingshot
          let tow = null; for (const o of live) if (o !== c && o.d - c.d > 0.9 && o.d - c.d < 4.4 && Math.abs(o.lat - c.lat) < 0.95 && o.y < 0.5) tow = o;
          if (tow && c.y < 0.05) { c.draft += dt; if (c.draft >= DRAFT) { c.draft = 0; c.boost = Math.max(c.boost, 1.0); head(`${c.seat.name} SLINGSHOTS OFF ${tow.seat.name}`); ctx.tone({ type: 'sawtooth', f0: 400, f1: 1100, dur: 0.3, vol: 0.05 }); } } else c.draft = Math.max(0, c.draft - dt * 2);
          // speed: flat out, faster on a boost, slower in trash or on the brake; cars at the back get a little help to stay in it
          const help = lead && c.idle <= IDLE ? Math.min(0.2, (lead.d - c.d) / BEHIND * 0.24) : 0;
          // whoever beats a train keeps the lead, but eases off while the others wait for it: the chopper stays with the crossing
          const ease = waits && c.d - waits.d > 9 ? Math.max(0.3, 1 - (c.d - waits.d - 9) / 10) : 1;
          const top = VMAX * J.top * ease * (1 + help) * (c.boost > 0 ? 1.45 : 1) * (c.slow > 0 && c.numb <= 0 ? 0.55 : 1) * (c.slip > 0 ? 0.92 : 1) * (tow ? 1.06 : 1) * (1 - c.brake) * (c.ditch > 0 ? 0.35 : 1) * (c.idle > IDLE ? 0.8 : 1);
          if (c.brake > 0.6) c.boost = 0;
          c.v += (top - c.v) * Math.min(1, dt * (c.brake > 0.3 ? 5 : c.boost > 0 ? 4 : 1.6));
          if (c.boost > 0) c.boost -= dt; if (c.slow > 0) c.slow -= dt; if (c.numb > 0) c.numb -= dt;
          if (c.ditch > 0 && (c.ditch -= dt) <= 0) { c.vy = 4.5; c.y = 0.06; }
          const was = c.d; c.d += c.v * dt; c.lat += c.lv * dt;
          for (const x of crosses) if (shut(x) && was <= gateOf(x) && c.d > gateOf(x) - 16) { // coming up to a shut gate
            c.grace = T + 3; const g = gateOf(x);
            if (c.brake > 0.25 && (c.v < 7 || c.d > g)) c.held = x;
            if (c.held === x) { c.v = Math.min(c.v, Math.max(0, (g - c.d) * 5)); if (c.d > g) { c.d = g; c.v = 0; } }
          }
          for (const x of crosses) if (x.st === 'train' && !x.beat && c === lead && c.d > x.f.d + 2 && c.d < x.f.d + 40 && live.some(o => o.held === x)) { x.beat = true; head(`${c.seat.name} BEAT THE TRAIN. THE REST CAN WAIT.`, 1.6, 1); }
          if (c.held && !shut(c.held)) { c.held = null; c.boost = 1.6; dust(c, 4); }
          const lim = HW - CR; if (Math.abs(c.lat) > lim) { const sg = Math.sign(c.lat); c.lat = sg * lim; if (c.lv * sg > 0) { if (Math.abs(c.lv) > 4) { ctx.vibrate(c.seat, 30); snd('al-bump', 0.35); } c.lv = -c.lv * 0.25; c.v *= 0.985; } }
          if (air) { c.y += c.vy * dt; c.vy -= GRAV * dt; if (c.y <= 0) { if (c.vy < -5) dust(c, 4, 2.4); c.y = 0; c.vy = 0; st.squash = 0.6; } }
          // the road under you
          for (const f of feats) {
            const dd = c.d - f.d; if (dd > f.l / 2 + 1.6 || dd < -f.l / 2 - 1.6) continue;
            const dl = c.lat - f.lat;
            if (f.k === 'block') { // solid: bounce off the back, slide along the sides
              const hx = f.l / 2 + CR * 0.8, hl = f.w + CR * 0.8; if (c.y > f.h || Math.abs(dd) > hx || Math.abs(dl) > hl) continue;
              if (hx - Math.abs(dd) < hl - Math.abs(dl) && dd < 0) { 
                // it glances off to the side it hit, or to the other one where a wall leaves no room to get by: it is never left stuck there
                let sg = dl >= 0 ? 1 : -1; if (Math.abs(f.lat + sg * hl) > HW - CR) sg = -sg; c.d = f.d - hx; c.lat += sg * 3 * dt;
                if (T >= c.bangT) { c.v *= c.numb > 0 ? 0.8 : 0.3; c.lv = sg * 5; } else { c.v = Math.min(c.v, 4); c.lv = sg * Math.max(2.5, c.lv * sg); } if (c.numb <= 0) c.slow = Math.max(c.slow, 0.4); bang(c, `WHAM. ${c.seat.name} FOUND ${f.kind === 'under' ? 'A BURNT-OUT CAR' : f.kind === 'site' ? 'A CEMENT MIXER' : f.kind === 'yard' ? 'SOME CRATES' : 'A DUMPSTER'}`); }
              else { const sg = Math.sign(dl || 1); c.lat = f.lat + sg * hl; if (c.lv * sg < 0) c.lv = -c.lv * 0.3; c.v *= 0.99; }
              continue;
            }
            if (f.k === 'ditch') { if (Math.abs(dd) < f.l / 2 && c.y < 0.3 && c.ditch <= 0 && c.lastDitch !== f) { c.lastDitch = f; if (c.numb > 0) { hop(c, 5); continue; } c.ditch = 0.6; c.y = 0; c.vy = 0; c.v *= 0.45; bang(c, `${c.seat.name} IS IN THE DITCH`); } continue; }
            if (f.k === 'cross') continue;
            if (f.k === 'barrel') { if (f.live && c.y < 0.9 && Math.abs(dd) < 0.4 + CR && Math.abs(dl) < 0.4 + CR) blowBarrel(f, c); continue; }
            if (c.y >= 0.05 || Math.abs(dd) > f.l / 2 + CR * 0.6 || Math.abs(dl) > f.w + CR * 0.5) continue;
            if (f.k === 'pad' && c.boost < 0.9) { c.boost = 1.1; ctx.tone({ type: 'sawtooth', f0: 300, f1: 900, dur: 0.25, vol: 0.05 }); }
            else if (f.k === 'ramp' && hop(c, f.big ? 10.5 : 8.4)) { head(f.big ? `${c.seat.name} TOOK THE BIG RAMP` : `${c.seat.name} IS AIRBORNE`); ctx.tone({ type: 'triangle', f0: 200, f1: 700, dur: 0.3, vol: 0.07 }); }
            else if (f.k === 'vent' && vent && hop(c, 7.4)) { head(`${c.seat.name} GOT LAUNCHED BY A STEAM VENT`); ctx.noise({ dur: 0.4, vol: 0.12, f: 2400 }); }
            else if (c.numb > 0) continue; // numb: oil, fire and holes do nothing
            else if (f.k === 'oil' && c.slip <= 0) { c.slip = 1; ctx.vibrate(c.seat, 60); head(`${c.seat.name} HIT THE OIL`); }
            else if (f.k === 'trash' && c.slow <= 0) { c.slow = 0.8; c.burn.visible = true; c.burnT = T + 0.9; hop(c, 2.6); ctx.vibrate(c.seat, 120); snd('al-bump', 0.7); head(`${c.seat.name} DROVE THROUGH BURNING TRASH`); }
            else if (f.k === 'hole' && c.slow <= 0) { c.slow = 0.35; hop(c, 3.2); c.lv += (Math.random() - 0.5) * 6; ctx.vibrate(c.seat, 90); snd('al-bump', 0.5); }
          }
          for (const f of feats) if ((f.k === 'bag' || f.k === 'pill') && f.pk && f.pk.on && c.y < 0.8 && Math.abs(f.d - c.d) < f.l / 2 + CR * 0.6 && Math.abs(f.lat - c.lat) < f.w + CR * 0.5) {
            f.pk.on = false; f.pk.back = 5; ctx.vibrate(c.seat, 40);
            if (f.k === 'bag') { c.boost = 1.5; ctx.tone({ type: 'sine', f0: 600, f1: 1400, dur: 0.2, vol: 0.08 }); head(`${c.seat.name} FOUND A BAGGIE. HERE WE GO.`); }
            else { c.numb = NUMB; c.boost = Math.max(c.boost, 0.6); c.slip = 0; c.slow = 0; ctx.tone({ type: 'sine', f0: 300, f1: 150, dur: 0.5, vol: 0.08 }); head(`${c.seat.name} TOOK SOME PILLS. FEELS NOTHING.`); }
          }
          if (c.y < 0.05 && c.numb <= 0) for (const o of slicks) if (o.on && o.t <= 0 && c.slip <= 0 && Math.abs(o.d - c.d) < 1.5 && Math.abs(o.lat - c.lat) < 1.6) { c.slip = 1; ctx.vibrate(c.seat, 60); head(`${c.seat.name} HIT THE OIL`); }
          if (c.burn.visible && T > c.burnT) c.burn.visible = false;
        }
        c.steer += (sx - c.steer) * Math.min(1, dt * 8); st.steer = c.steer;
      }
      if (racing) {
        // cars bump: pushed apart sideways by weight (numb counts triple), the one behind loses a little speed
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j], dd = b.d - a.d, dl = b.lat - a.lat, D2 = Math.hypot(dd, dl);
          if (D2 < CR * 2 && D2 > 0.001 && Math.abs(a.y - b.y) < 0.6) {
            const wa = JUNK[a.kind].wt * (a.numb > 0 ? 3 : 1), wb = JUNK[b.kind].wt * (b.numb > 0 ? 3 : 1), ka = wb / (wa + wb), kb = wa / (wa + wb);
            const push = CR * 2 - D2, nl = dl / D2, nd = dd / D2; a.lat -= nl * push * ka; b.lat += nl * push * kb; a.d -= nd * push * 0.5 * ka; b.d += nd * push * 0.5 * kb; const back = dd > 0 ? a : b; back.v *= 0.97; for (const c of [a, b]) if (c.held) c.d = Math.min(c.d, gateOf(c.held)); // (nobody is shoved onto the rails)
            a.lv -= nl * 3 * ka; b.lv += nl * 3 * kb;
            if (a.numb > 0 && b.numb <= 0) { b.lv += nl * 6; b.slow = 0.3; } if (b.numb > 0 && a.numb <= 0) { a.lv -= nl * 6; a.slow = 0.3; }
          }
        }
        lead = C.reduce((m, c) => !c.out && (!m || c.d > m.d) ? c : m, null); // (a leader the train just hit no longer counts)
        if (lead && !G.safe) for (const c of live) if (!c.out && T > c.grace && lead.d - c.d > BEHIND) explode(c, 'behind');
        const left = C.filter(c => !c.out);
        rt += dt; if (rt > 3) startArrows.visible = false;
        const cap = CAP + (n === 1 && D.id === 'yard' ? 7 : 0), tl = Math.max(0, cap - rt), sec = Math.ceil(tl); el.clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; el.clock.classList.toggle('low', tl < 10);
        if (!fin && lead && lead.d > END - 42) { fin = true; ctx.banner('FINAL STRETCH', '', 1.3); head('FINAL STRETCH. THE COPS ARE WAITING AT THE END.', 3, 1); }
        if (lead && lead.d >= END) endSprint(lead);
        else if (rt >= cap && !G.safe) { // (alone against the clock, the train yard gets seven seconds more: two trains to wait for)
           if (n === 1) { for (const c of left) explode(c, 'clock'); endSprint(null); } else endSprint(lead); }
        else if (n > 1 && left.length <= 1) endSprint(left[0] || null);
        else if (!left.length) endSprint(null);
        if (Math.random() < dt * 0.2 && lead) head([`${lead.seat.name} IS IN THE LEAD IN ${aJunk(lead.kind)}`, `${left.length} ${left.length === 1 ? 'CAR' : 'CARS'} STILL ON THE ROAD`, 'WE ARE BEING TOLD THAT IS NOT A REAL CAR', `LIVE FROM ${D.name}`][Math.floor(Math.random() * 4)], 2);
      }
      if (phase === 'over') for (const c of live) { // everybody still on the road rolls to a stop
        c.v *= Math.exp(-dt * 1.5); let d = c.d + c.v * dt; c.lv *= Math.exp(-dt * 6);
        for (const f of feats) if (f.k === 'block' && c.y < f.h && Math.abs(c.lat - f.lat) < f.w + CR && c.d < f.d) d = Math.min(d, Math.max(c.d, f.d - f.l / 2 - CR));
        for (const x of crosses) if (shut(x) && c.d <= gateOf(x)) d = Math.min(d, gateOf(x));
        c.d = d; c.brake += (Math.min(1, c.v / 6) - c.brake) * Math.min(1, dt * 6); if (c.y > 0) { c.y += c.vy * dt; c.vy -= GRAV * dt; if (c.y <= 0) c.y = c.vy = 0; }
      }
      // the scoreboard, the progress strip and the phones, ten times a second
      if ((uiT -= dt) <= 0) {
        uiT = 0.1; const r = board();
        if (END > 0) C.forEach((c, i) => { el.dots[i].style.left = `${Math.max(0, Math.min(1, c.d / END)) * 100}%`; el.dots[i].classList.toggle('out', c.out); });
        const x = crosses.find(shut); el.rr.classList.toggle('on', !!x && racing);
        if (racing) r.forEach((c, i) => { if (c.out) return; const gap = lead.d - c.d; if (gap > 8.5 && T > c.grace && T > c.cutT) { c.cutT = T + 2.5; ctx.vibrate(c.seat, 90); }
          const m = c.held ? 'HOLDING FOR THE TRAIN' : x && c.d <= gateOf(x) && gateOf(x) - c.d < 45 ? 'TRAIN! PULL BACK' : c.idle > IDLE ? 'STEER! YOU ARE NODDING OFF' : gap > 8.5 ? 'FALLING BEHIND!' : `${ord(i + 1)} OF ${C.length}${c.numb > 0 ? ' · NUMB' : c.boost > 0 ? ' · RUSH' : c.draft > 0.25 ? ' · DRAFTING' : c.brake > 0.4 ? ' · BRAKING' : ''}`; if (m !== c.msg) { c.msg = m; ctx.status(c.seat, { msg: m }); } });
      }
      // place everything
      beamI.visible = !!D.night;
      for (const c of C) {
        if (D.night && c.out) { beamI.setMatrixAt(C.indexOf(c), HIDE); beamI.instanceMatrix.needsUpdate = true; }
        if (c.out && !c.root.visible) continue;
        const p = at(c.d, _p), a = Math.atan2(p.tz, p.tx) + (c.out ? 0 : Math.atan2(c.lv, Math.max(4, c.v)) * 0.7 + c.steer * 0.26 + (c.slip > 0 ? Math.sin(T * 9 + c.botT) * 0.5 : 0));
        c.root.position.set(p.x + p.nx * c.lat, (c.ditch > 0 ? -0.35 : c.out ? c.y + 0.3 : c.y) + (c.out ? 0 : Math.abs(Math.sin(T * 20 + c.botT)) * 0.03), p.z + p.nz * c.lat); c.root.rotation.y = -a;
        if (D.night && !c.out) { c.root.updateMatrix(); beamI.setMatrixAt(C.indexOf(c), c.root.matrix); beamI.instanceMatrix.needsUpdate = true; }
        c.tilt.rotation.x = -c.steer * 0.24; c.tilt.rotation.z = c.y > 0.05 ? Math.max(-0.35, Math.min(0.35, c.vy * 0.04)) : -c.brake * Math.min(1, c.v / 5) * 0.1;
        if (c.out && c.tumble > 0) { c.tilt.rotation.x = c.y > 0 ? c.tumble : 1.35; c.tilt.rotation.z = 0; }
        else if (!c.out) { // dust, smoke and tyre marks
          const v = c.v, bx = c.root.position.x - p.tx * 0.7, bz = c.root.position.z - p.tz * 0.7;
          if (c.y < 0.05 && v > 4 && (c.dustT -= dt) <= 0) { const hot = c.boost > 0; c.dustT = hot ? 0.05 : c.brake > 0.4 || c.slip > 0 ? 0.07 : 0.16; puff(bx, 0.25, bz, -p.tx * 1.2 + R1() * 0.5, 0.5, -p.tz * 1.2 + R1() * 0.5, 0.18, hot ? 0.6 : 0.5, 0.5, hot ? 0x6b625a : dustOf(), hot ? 0.45 : c.brake > 0.4 ? 0.5 : 0.28); }
          if (c.y < 0.05 && v > 3 && (c.brake > 0.45 || c.slip > 0) && c.d - c.skidD > 0.5) { c.skidD = c.d; _o.position.set(bx, 0.047, bz); _o.rotation.set(0, -a, 0); _o.scale.setScalar(1); _o.updateMatrix(); skidI.setMatrixAt(skidN, _o.matrix); skidN = (skidN + 1) % SKIDS; skidI.instanceMatrix.needsUpdate = true; }
        }
        c.flame.visible = !c.out && c.boost > 0; if (c.flame.visible) c.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        c.wind.visible = !c.out && c.draft > 0.15; if (c.wind.visible) c.wind.position.x = -((T * 6) % 1) * 0.6;
        c.ring.visible = !c.out && c.numb > 0; if (c.ring.visible) { const s = 1 + Math.sin(T * 12) * 0.12; c.ring.scale.set(s, 1, s); numbM.color.setHSL((T * 0.8) % 1, 1, 0.6); }
        c.ch.update(T, dt);
      }
      // pickups spin and come back; barrels sit still
      for (const p of picks) {
        const im = p.kind === 'bag' ? bagI : pillI;
        if (!p.on && p.back > 0 && (p.back -= dt) <= 0 && p.f) p.on = true;
        const h = p.kind === 'bag' ? p.i : 40 + p.i;
        if (p.on && p.f && Math.abs(p.f.d - camD) < 45) { // laid back so the chopper sees its face, rocking a little, on a pool of its own colour
          const q = at(p.f.d, _p), x = q.x + q.nx * p.f.lat, z = q.z + q.nz * p.f.lat;
          _o.position.set(x, 0.6 + Math.sin(T * 4 + p.f.d) * 0.1, z); _o.rotation.set(0, -Math.atan2(q.tz, q.tx) + Math.sin(T * 3 + p.i) * 0.35, -0.7); _o.scale.setScalar(p.kind === 'pill' ? 1.7 : 1.75); _o.updateMatrix(); im.setMatrixAt(p.i, _o.matrix);
          _o.position.set(x, 0.055, z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(0.95); _o.updateMatrix(); haloI.setMatrixAt(h, _o.matrix);
        } else { im.setMatrixAt(p.i, HIDE); haloI.setMatrixAt(h, HIDE); }
      }
      bagI.instanceMatrix.needsUpdate = pillI.instanceMatrix.needsUpdate = haloI.instanceMatrix.needsUpdate = true;
      for (const b of booms) if (b.t < 0.2) { b.t += dt; const k = b.t / 0.2; b.a.scale.setScalar((0.7 + k * 1.5) * b.big); b.a.material.opacity = Math.max(0, 1 - k); if (b.t >= 0.2) b.a.visible = false; }
      for (let i = 0; i < PUFFS; i++) { const q = airs[i]; if (q.t >= q.life) continue; q.t += dt; const k = Math.min(1, q.t / q.life), slow = Math.exp(-dt * 2.2); q.vx *= slow; q.vy *= slow; q.vz *= slow; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; puffs.set(i, q.x, q.y, q.z, q.s0 + (q.s1 - q.s0) * Math.sqrt(k), q.col, k >= 1 ? 0 : q.a * (1 - k)); }
      puffs.flush(); puffs.mesh.visible = airs.some(q => q.t < q.life);
      let moved = false;
      for (let i = 0; i < BITS; i++) { const q = bits[i]; if (!q.on) continue; moved = true; q.t += dt; q.vy -= GRAV * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.08 && q.vy < 0) { q.y = 0.08; q.vy *= -0.35; q.vx *= 0.6; q.vz *= 0.6; q.spin *= 0.5; } q.rx += q.spin * dt; q.rz += q.spin * 0.7 * dt;
        if (q.t > 1.8) { q.on = false; bitsI.setMatrixAt(i, HIDE); } else { const f = Math.min(1, (1.8 - q.t) * 4); _o.position.set(q.x, q.y, q.z); _o.rotation.set(q.rx, 0, q.rz); _o.scale.set(q.w * f, q.h * f, q.w * 1.3 * f); _o.updateMatrix(); bitsI.setMatrixAt(i, _o.matrix); } }
      bitsI.visible = moved; if (moved) bitsI.instanceMatrix.needsUpdate = true;
      for (const o of slicks) if (o.on && o.t > 0) { o.t -= dt; const k = 1 - Math.max(0, o.t) / 0.35; o.m.scale.set(1.35 * k, 1, 1.05 * k); } // (thrown oil spreads out as it lands)
      padM.color.setHSL(0.13, 1, 0.5 + Math.sin(T * 10) * 0.12);
      if (fireMesh) { fireMesh.scale.y = 1 + Math.sin(T * 13) * 0.08; } flameM.color.setScalar(0.92 + Math.sin(T * 23) * 0.08);
      // the chopper flies behind the pack, so the road always runs up the screen
      // It stands low enough to see what is coming: from the last car (over the news ticker) to SEE past the first. A tight pack is seen from closer.
      const cut = phase === 'intro';
      if (live.length) { let back = 1e9, front = -1e9; for (const c of live) { back = Math.min(back, c.d); front = Math.max(front, c.d); }
        const gap = front - back, wait = live.some(c => T < c.grace);
        // the red line where the shot ends, when somebody is close to it (not while the chopper waits for a train)
        const near = racing && !wait && C.length > 1 ? Math.max(0, Math.min(1, (gap - 6) / 4)) : 0; cutM.opacity += (near * (0.75 + Math.sin(T * 14) * 0.25) - cutM.opacity) * Math.min(1, dt * 8); cutLine.visible = racing && cutM.opacity > 0.02; if (cutLine.visible && lead) place(cutLine, lead.d - BEHIND, 0, 0.06);
        const z = Math.max(12.5, Math.min(wait ? 28 : 19, (gap + SEE) / 1.5)); high += (z - high) * (cut ? 1 : Math.min(1, dt * 2));
        const tgt = back - 1 + high * 0.4; camD += phase !== 'intro' && lead ? lead.v * dt : 0; camD += (tgt - camD) * (cut ? 1 : Math.min(1, dt * 4)); } // camD: the spot on the road the picture is aimed at
      const p = at(camD, _p), wa = Math.atan2(p.tz, p.tx); let da = wa - camA; da = Math.atan2(Math.sin(da), Math.cos(da)); camA += da * Math.min(1, dt * 2.2);
      const fx = Math.cos(camA), fz = Math.sin(camA), off = high / Math.tan(PITCH); shake = Math.max(0, shake - dt * 1.5);
      camera.position.set(p.x - fx * off + (Math.random() - 0.5) * shake, high, p.z - fz * off + (Math.random() - 0.5) * shake); camera.lookAt(p.x, 0, p.z);
      sun.position.set(p.x - 8, 26, p.z + 10); sun.target.position.set(p.x + fx * 4, 0, p.z + fz * 4);
      spot.visible = !!D.night && !!lead; if (spot.visible) { spot.position.set(lead.root.position.x + Math.sin(T * 1.3) * 0.6, 0.07, lead.root.position.z + Math.cos(T * 1.1) * 0.6); spot.material.opacity = 0.5 + Math.sin(T * 3) * 0.05; }
      shade.visible = !D.night; if (shade.visible) { shade.position.set(p.x - fx * 4 + Math.sin(T * 0.7) * 3, 0.06, p.z - fz * 4 + Math.cos(T * 0.5) * 2); shade.rotation.y = -camA + Math.sin(T) * 0.2; }
    };
    const _o = new THREE.Object3D(), _p = {}; let high = 14, skidN = 0;
    function blowBarrel(f, who) {
      f.live = false; barrelI.setMatrixAt(f.bar, HIDE); barrelI.instanceMatrix.needsUpdate = true;
      const q = at(f.d); boomAt(q.x + q.nx * f.lat, q.z + q.nz * f.lat, 0.9); snd('al-boom2', 0.7, 'buzz');
      for (const c of C) { if (c.out) continue; const dd = c.d - f.d, dl = c.lat - f.lat, r = Math.hypot(dd, dl); if (r > 3.2) continue; ctx.vibrate(c.seat, 200); if (c.numb > 0) continue; c.lv += (dl >= 0 ? 1 : -1) * (9 - r * 1.8); c.slow = Math.max(c.slow, 0.5); if (c.y < 0.05) { c.vy = 4; c.y = 0.06; } }
      head(`${who.seat.name} HIT A RED BARREL. IT WAS FULL.`, 1.6, 1);
    }
    G.dispose = () => { for (const c of C) c.ch.dispose(); freeRoad(track); if (ahead) freeRoad(ahead.road.track); ahead = null; scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); startArrows.geometry.dispose(); for (const m of [bagI, pillI, barrelI, haloI, beamI, bitsI, skidI, puffs.mesh]) m.dispose(); for (const o of own) o.dispose && o.dispose(); };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    // test hooks (safe: nobody nods off or falls out of the shot, no train comes by itself, the clock never runs out)
    G.cross = dd => { const x = { f: { k: 'cross', d: lead.d + dd, lat: 0, w: HW + 1, l: 2.4 }, st: 'warn', t: WARN, pos: 0, arms: [], gate: 1 }; crosses.push(x); return x; }; // a train across the road, any part of town
    G.train = i => { const x = crosses[i || 0]; if (x && x.st === 'idle') { x.st = 'warn'; x.t = 0.01; } return !!x; };
    G.barrel = (i, dd = 1.2) => { const c = C[i]; const f = { k: 'barrel', d: c.d + dd, lat: c.lat, w: 0.5, l: 1, live: true, bar: BAR - 1 }; place(_o, f.d, f.lat, 0); _o.scale.setScalar(1); _o.updateMatrix(); barrelI.setMatrixAt(BAR - 1, _o.matrix); barrelI.instanceMatrix.needsUpdate = true; feats.push(f); return f; };
    G.pill = i => { const c = C[i], p = picks.find(p => p.kind === 'pill' && !p.on); if (!p) return false; const f = { k: 'pill', d: c.d + 1.4, lat: c.lat, w: 0.45, l: 0.9, pk: p }; Object.assign(p, { on: true, back: 0, f }); feats.push(f); return true; };
    startSprint();
    return G;
  },
};
