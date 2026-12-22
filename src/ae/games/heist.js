// ---------- HEIST: an eight minute heist movie that the crew plays. Twelve scenes, a new view and a new job in every one ----------
// Seven crooks, seven jobs (driller, hacker, muscle, inside man, distraction, bag man, wheelman). The crew picks a name in
// the garage, drives over, sneaks through the lobby, types the manager's code, crawls the vents, crosses the laser hall,
// drills the vault door, cleans out the vault before the time lock shuts it, makes it rain on the cops, zip-lines off the
// roof, loses the chase, and finds the rat back in the garage. Each scene leans on somebody's job (their phone gets the
// special button); everyone else always has something to do too. Missing jobs are covered by whoever is next round the table.
// Mistakes never stop the movie: they cost money (the take), make the cops angrier (the heat) and count as sips.
// The script, names, take, headline and drinks are in heist-logic.js; this file is the film set, the camera and the rules.
// No physics engine: people move on floors with simple pushes; the camera does the rest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN } from '../chars.js';
import { glowTex, pools } from '../dress.js';
import { rng } from '../rng.js';
import { ROLES, roleOf, rolesFor, coverFor, SCENES, sceneIndex, NAMES, namesFor, topPick, voted, makeCode, target, money, headline, tally } from './heist-logic.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NOSTAT = { id: '', pts: 0, spotted: 0, zaps: 0, fan: 0, stuck: 0, wrong: 0, locked: 0, splat: 0, hits: 0, carried: 0 };
const ZERO = { x: 0, y: 0, d0: false, p0: false, d1: false, p1: false };
const LANES = [-3.3, 0, 3.3];
const pick = (r, a) => a[Math.floor(r() * a.length)];
// distance from a point to a segment, on the floor
function segD(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = clamp(((px - ax) * dx + (pz - az) * dz) / L, 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); }

// ---------- shapes: a set is boxes, balls and tubes merged into ONE mesh, with its colours in the vertices ----------
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function shapes() {
  const list = [];
  const S = {
    add(geo, col, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
      const g = geo.clone(); geo.dispose();
      g.applyMatrix4(_m4.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(s[0], s[1], s[2])));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      const pos = g.attributes.position, cols = new Float32Array(pos.count * 3);
      if (typeof col !== 'function') _c.set(col);
      for (let i = 0; i < pos.count; i++) { if (typeof col === 'function') _c.set(col(pos.getX(i), pos.getY(i), pos.getZ(i))); cols[i * 3] = _c.r; cols[i * 3 + 1] = _c.g; cols[i * 3 + 2] = _c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); list.push(g); return S;
    },
    get count() { return list.length; },
    geo() { const g = mergeGeometries(list, false); list.forEach(x => x.dispose()); list.length = 0; return g; },
    mesh(mat = SKIN, cast = false) { const m = new THREE.Mesh(S.geo(), mat); m.castShadow = cast; m.receiveShadow = true; return m; },
  };
  return S;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, s = 14, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open);
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10), cone = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s);
const torus = (r, t, a = 24) => new THREE.TorusGeometry(r, t, 8, a);
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }

// ---------- people who are not players: a guard, a cop, the manager. One geometry each (faces +z, feet at 0) ----------
function personGeo(kind) {
  const s = shapes(), SK = 0xd9a47c, K = 0x15171b;
  const T = { guard: [0x2a3550, 0x1b2236, 0x7d8aa8], cop: [0x1d3f8a, 0x14295a, 0x1a1a1a], manager: [0x6b6f78, 0x3c3f46, 0xd8282e] }[kind];
  for (const x of [-0.13, 0.13]) s.add(cap(0.1, 0.42), T[1], [x, 0.33, 0]).add(box(0.16, 0.1, 0.28), K, [x, 0.05, 0.04]);
  s.add(cap(0.26, 0.34), T[0], [0, 0.95, 0], [0, 0, 0], [1.08, 1, 0.82]).add(box(0.52, 0.07, 0.36), K, [0, 0.71, 0]);
  if (kind === 'manager') s.add(box(0.2, 0.36, 0.05), 0xf4f4f4, [0, 1.06, 0.2]).add(box(0.07, 0.36, 0.04), T[2], [0, 1.03, 0.23]);
  else s.add(box(0.1, 0.09, 0.04), 0xf2c230, [0.13, 1.12, 0.22]).add(box(0.32, 0.04, 0.04), K, [0, 0.95, 0.22]);
  s.add(ball(0.22, 14, 10), SK, [0, 1.45, 0]).add(box(0.3, 0.16, 0.24), SK, [0, 1.36, 0.06]);
  for (const x of [-0.08, 0.08]) s.add(ball(0.035, 8, 6), K, [x, 1.48, 0.2]);
  s.add(box(0.14, 0.03, 0.02), 0x5a2a20, [0, 1.36, 0.19]);
  if (kind === 'manager') s.add(ball(0.23, 12, 8), 0x4a3a2a, [0, 1.56, -0.04], [0, 0, 0], [1, 0.45, 1]).add(box(0.3, 0.06, 0.03), 0x4a3a2a, [0.02, 1.62, 0.12], [0, 0, 0.3]);
  else s.add(cyl(0.24, 0.24, 0.12, 14), T[1], [0, 1.64, 0]).add(box(0.36, 0.04, 0.2), K, [0, 1.59, 0.18], [0.2, 0, 0]).add(box(0.09, 0.08, 0.03), 0xf2c230, [0, 1.65, 0.24]);
  for (const sd of [-1, 1]) s.add(cap(0.075, 0.38), T[0], [sd * 0.33, 0.98, 0], [0, 0, sd * 0.12]).add(ball(0.075, 8, 6), SK, [sd * 0.36, 0.72, 0]);
  if (kind === 'guard') s.add(cyl(0.05, 0.05, 0.3, 8), K, [0.36, 0.7, 0.12], [PI / 2, 0, 0]).add(cyl(0.065, 0.065, 0.03, 10), 0xfff6c0, [0.36, 0.7, 0.28], [PI / 2, 0, 0]);
  return s.geo();
}
// ---------- what each crook carries: their job in their hand (sits in the right hand, which hangs along -y) ----------
function propGeo(id) {
  const s = shapes(), K = 0x1b1d22;
  if (id === 'driller') s.add(box(0.14, 0.3, 0.12), 0x3a7bd5, [0, -0.1, 0.04]).add(box(0.14, 0.14, 0.34), 0x3a7bd5, [0, -0.26, 0.18]).add(cone(0.05, 0.3, 8), 0xc8cdd4, [0, -0.26, 0.5], [PI / 2, 0, 0]);
  else if (id === 'hacker') s.add(box(0.46, 0.03, 0.32), 0x2a2d33, [0, -0.08, 0.12]).add(box(0.46, 0.3, 0.03), 0x2a2d33, [0, 0.07, -0.04], [-0.3, 0, 0]).add(box(0.38, 0.22, 0.01), 0x3dff8a, [0, 0.07, -0.02], [-0.3, 0, 0]);
  else if (id === 'muscle') s.add(cyl(0.03, 0.03, 0.5, 8), 0x888888, [0, -0.08, 0], [0, 0, PI / 2]).add(cyl(0.12, 0.12, 0.08, 12), K, [-0.22, -0.08, 0], [0, 0, PI / 2]).add(cyl(0.12, 0.12, 0.08, 12), K, [0.22, -0.08, 0], [0, 0, PI / 2]);
  else if (id === 'inside') s.add(box(0.26, 0.34, 0.03), 0x8a6a3a, [0, -0.18, 0.06]).add(box(0.22, 0.26, 0.01), 0xf4f1ea, [0, -0.2, 0.08]).add(box(0.1, 0.04, 0.04), 0xc0c4cc, [0, -0.02, 0.07]);
  else if (id === 'decoy') s.add(cap(0.07, 0.34), 0xffe6a0, [0, -0.25, 0.08], [0.3, 0, 0]).add(ball(0.08, 8, 6), 0xffe6a0, [0, -0.5, 0.15]).add(cone(0.04, 0.1, 6), 0xff9a1a, [0, -0.52, 0.25], [PI / 2, 0, 0]).add(box(0.06, 0.08, 0.04), 0xd8282e, [0, -0.44, 0.16]);
  else if (id === 'bagman') s.add(ball(0.3, 12, 10), 0x2a2a2a, [0, -0.32, 0.05], [0, 0, 0], [1, 0.8, 0.75]).add(box(0.24, 0.1, 0.02), 0x3dff8a, [0, -0.3, 0.27]).add(torus(0.08, 0.02, 10), K, [0, -0.05, 0.05]);
  else if (id === 'wheel') s.add(torus(0.2, 0.035, 18), K, [0, -0.15, 0.12], [0.2, 0, 0]).add(box(0.36, 0.04, 0.04), K, [0, -0.15, 0.12], [0.2, 0, 0]).add(box(0.04, 0.2, 0.04), K, [0, -0.22, 0.13], [0.2, 0, 0]);
  return s.geo();
}
// ---------- the getaway van: white, boxy, DAVE'S PLUMBING on the side. Front toward -z. The roof comes off for the drive ----------
function makeVan(keep) {
  const g = new THREE.Group(), s = shapes(), W = 0xf2efe8, K = 0x1a1c20, GL = 0x22303e, EM = 0xff6a2b;
  s.add(box(2.2, 0.35, 5), 0x9aa0a8, [0, 0.55, 0]).add(box(2.2, 1.55, 3.6), W, [0, 1.5, 0.7]).add(box(2.2, 1.2, 1.5), W, [0, 1.3, -1.8]).add(box(2.16, 0.55, 0.1), GL, [0, 1.65, -2.56], [-0.3, 0, 0]);
  s.add(box(2.24, 0.12, 3.6), EM, [0, 1.05, 0.7]).add(box(2.26, 0.3, 0.12), K, [0, 0.6, -2.52]).add(box(2.26, 0.3, 0.12), K, [0, 0.6, 2.52]);
  for (const x of [-0.75, 0.75]) s.add(box(0.36, 0.2, 0.06), 0xfff6c0, [x, 0.95, -2.55]).add(box(0.3, 0.18, 0.06), 0xd8282e, [x, 0.95, 2.54]);
  // the back, which the chase camera looks at all ride: two doors with windows and handles, the stripe, a plate
  s.add(box(0.8, 0.42, 0.04), GL, [-0.52, 1.88, 2.51]).add(box(0.8, 0.42, 0.04), GL, [0.52, 1.88, 2.51]).add(box(0.04, 1.42, 0.05), K, [0, 1.5, 2.515]);
  s.add(box(0.16, 0.05, 0.05), K, [-0.14, 1.42, 2.52]).add(box(0.16, 0.05, 0.05), K, [0.14, 1.42, 2.52]).add(box(2.2, 0.12, 0.04), EM, [0, 1.05, 2.505]).add(box(0.5, 0.22, 0.04), 0xf2d24a, [0, 0.72, 2.59]);
  for (const sd of [-1, 1]) { s.add(box(0.06, 0.5, 0.9), GL, [sd * 1.11, 1.6, -1.8]); for (const z of [-1.7, 1.7]) s.add(cyl(0.42, 0.42, 0.3, 16), K, [sd * 1.0, 0.42, z], [0, 0, PI / 2]).add(cyl(0.22, 0.22, 0.32, 10), 0xb0b4ba, [sd * 1.0, 0.42, z], [0, 0, PI / 2]); }
  g.add(s.mesh(SKIN, true));
  // the inside: a floor and two benches the crew sit on when the roof is off
  const i = shapes(); i.add(box(2.0, 0.06, 3.4), 0x3a3d44, [0, 0.76, 0.7]); for (const x of [-0.72, 0.72]) i.add(box(0.5, 0.36, 3.2), 0x6a5a3a, [x, 0.95, 0.75]);
  i.add(box(2.0, 0.9, 0.06), 0x50555e, [0, 1.25, -1.1]); g.add(i.mesh(SKIN, false));
  const roof = new THREE.Mesh(keep(box(2.2, 0.1, 3.6)), keep(new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6 }))); roof.position.set(0, 2.32, 0.7); roof.castShadow = true; g.add(roof);
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.2, 0.9)), keep(new THREE.MeshBasicMaterial({ map: keep(canvasTex(512, 144, (x, w, h) => {
    x.fillStyle = '#203c74'; x.font = '900 64px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.fillText("DAVE'S PLUMBING", w / 2, 70, w - 16); x.font = '700 34px Oxanium, sans-serif'; x.fillStyle = '#ff6a2b'; x.fillText('WE FIX LEAKS · NO QUESTIONS', w / 2, 122, w - 16);
  })), transparent: true, depthWrite: false })));
  for (const sd of [-1, 1]) { const m = sign.clone(); m.position.set(sd * 1.115, 1.55, 0.75); m.rotation.y = sd * PI / 2; g.add(m); }
  // on the road at night: headlights thrown on the asphalt ahead, the lamps and the tail lights glowing (shown only on the road)
  const soft = glowTex(keep), lights = new THREE.Group(); lights.visible = false; g.add(lights);
  lights.add(pools(keep, [[0, -7.2, 1.9, 4.6, 0xfff0c8, 0.42, 0.04], [0, 3.3, 1.5, 1, 0xff3020, 0.3, 0.04]], { tex: soft }));
  for (const [x, z, c, r] of [[-0.75, -2.62, 0xfff4cc, 0.7], [0.75, -2.62, 0xfff4cc, 0.7], [-0.75, 2.62, 0xff3a2a, 0.45], [0.75, 2.62, 0xff3a2a, 0.45]]) { const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: soft, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))); sp.position.set(x, 0.95, z); sp.scale.setScalar(r); lights.add(sp); }
  return { root: g, roof, lights };
}
// a car for the road: a sedan, or a cop car with a light bar. Front toward -z, one geometry each (instanced)
function carGeo(cop) {
  const s = shapes(), K = 0x16181c, GL = 0x1f2a36, B = cop ? 0xf2f2f2 : 0x8a8f98, B2 = cop ? 0x14295a : 0x6a6f78;
  s.add(box(1.9, 0.55, 4.2), B, [0, 0.6, 0]).add(box(1.92, 0.22, 4.22), B2, [0, 0.45, 0]).add(box(1.7, 0.5, 2.1), GL, [0, 1.12, 0.2]).add(box(1.72, 0.08, 2.0), B, [0, 1.4, 0.2]);
  for (const sd of [-1, 1]) for (const z of [-1.35, 1.35]) s.add(cyl(0.36, 0.36, 0.26, 12), K, [sd * 0.9, 0.36, z], [0, 0, PI / 2]);
  for (const x of [-0.65, 0.65]) s.add(box(0.34, 0.16, 0.05), 0xfff6c0, [x, 0.66, -2.11]).add(box(0.34, 0.14, 0.05), 0xd8282e, [x, 0.66, 2.11]);
  if (cop) s.add(box(1.1, 0.14, 0.3), K, [0, 1.5, 0.2]).add(box(0.5, 0.06, 0.04), 0x203c74, [0, 0.62, -2.13]);
  return s.geo();
}

export default {
  id: 'heist', title: 'HEIST', color: '#3FE0A0', phoneBg: '#07141A', music: 'heist', musicVol: 0.42,
  tagline: 'One bank. Twelve scenes. Everybody has a job.',
  tags: ['Co-op movie', 'One job each', '12 scenes'],
  story: "The First Bank of Bad Decisions keeps forty million dollars behind one big Swiss door, and tonight the night guard is reading a magazine. You've got a garage, a plumbing van and seven people who each swear they can do one thing. It's an eight minute heist movie and you're in it, from the pitch to the getaway to finding out who talked.",
  how: ['Everyone gets a job: driller, hacker, muscle, inside man, distraction, bag man, wheelman. Your phone says yours.', 'Every scene is a new view and a new job. The phone tells you what your button does right now.', 'Mess up and the movie keeps rolling. It just costs money, and the cops get angrier.', 'Reach the target and the whole crew walks.'],
  phone: 'Watch the big screen.\nYour job and your button change every scene.',
  drinks: 'Every screw-up is a sip (3 at most). The top earner hands out 3. The rat drinks 1 more.',
  wins: 'Bring home the target take and the whole crew wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L(), test = !!ctx.test;
    const LEN = clamp(ctx.opt('hslen', 1), 0.1, 3), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600);
    const own = [], keep = o => { own.push(o); return o; };
    const ISKIN = keep(SKIN.clone()); // the instanced things' own copy: one material on both kinds has three.js work its shader out again at every switch
    if (!test) for (const [k, f] of [['hs-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['hs-punch', 'kenney-impact/impactPunch_heavy_001.ogg'], ['hs-thud', 'kenney-impact/impactPunch_medium_002.ogg'],
      ['hs-metal', 'kenney-impact/impactMetal_heavy_002.ogg'], ['hs-glass', 'kenney-impact/impactGlass_heavy_001.ogg'], ['hs-sting', 'kenney-jingles/jingles_STEEL04.ogg'], ['hs-win', 'kenney-jingles/jingles_SAX07.ogg'],
      ['hs-door', 'kenney-scifi/doorOpen_000.ogg'], ['hs-zap', 'kenney-scifi/forceField_000.ogg'], ['hs-beep', 'kenney-interface/click_002.ogg'], ['hs-cash', 'kenney-interface/confirmation_002.ogg']]) ctx.sound(k, f);
    const snd = (k, alt = 'thud', v = 0.7) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);
    const beep = (f = 880, d = 0.08, v = 0.05, type = 'square') => ctx.tone({ type, f0: f, f1: f, dur: d, vol: v });

    // ================= light: night outside, fluorescent inside; each scene sets its own mood =================
    const hemi = new THREE.HemisphereLight(0xbcd2ff, 0x1a1a2a, 1.0), key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.castShadow = L0.sh; key.shadow.mapSize.set(L0.map, L0.map); key.shadow.bias = -0.0006; scene.add(hemi, key, key.target);
    const lightAt = (x, y, z, r = 14, col = 0xffffff, I = 1.9, from = [-7, 16, 10]) => { key.color.set(col); key.intensity = I; key.target.position.set(x, y, z); key.position.set(x + from[0], y + from[1], z + from[2]); Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 70 }); key.shadow.camera.updateProjectionMatrix(); };
    // a scene with no fog gets fog too far away to see: a cut that brought fog in or took it away had every shader in view made
    // again (one freeze of more than a second on a slow machine)
    const NOFOG = [1e4, 2e4];
    const mood = (bg, hTop, hBot, hI, fog) => { scene.background = new THREE.Color(bg); hemi.color.set(hTop); hemi.groundColor.set(hBot); hemi.intensity = hI; scene.fog = new THREE.Fog(bg, ...(fog || NOFOG)); };

    // ================= effects: blasts, smoke, flying bits (cash, glass, sparks) =================
    const blastM = [], blasts = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(1, 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, depthWrite: false, fog: false }))); m.visible = false; scene.add(m); blastM.push(m.material); return { m, t: 9, life: 0.6, s: 2 }; });
    const NSM = 40, smoke = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 2)), keep(new THREE.MeshLambertMaterial({ color: 0xa8a4ae, emissive: 0x403c48, emissiveIntensity: 0.5 })), NSM); smoke.frustumCulled = false; smoke.count = 0; scene.add(smoke);
    const SM = Array.from({ length: NSM }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: 1 }));
    const NBIT = 110, bits = new THREE.InstancedMesh(keep(box(1, 1, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff })), NBIT); bits.frustumCulled = false; bits.count = 0; scene.add(bits);
    const BT = Array.from({ length: NBIT }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, t: 0, life: 1, s: 0.1, g: 9.8, floor: 0, sx: 1, sy: 1, sz: 1 }));
    const _o = new THREE.Object3D();
    function blast(x, y, z, s = 2, smokeN = 5) {
      const b = blasts.find(b => b.t >= b.life) || blasts[0]; Object.assign(b, { t: 0, life: 0.5, s }); b.m.position.set(x, y, z); b.m.visible = true;
      for (let i = 0; i < smokeN; i++) puff(x + (Math.random() - 0.5) * s * 0.7, y + Math.random() * s * 0.3, z + (Math.random() - 0.5) * s * 0.7, s * (0.16 + Math.random() * 0.14), 1.1 + Math.random() * 0.7, (Math.random() - 0.5) * 2.5, 1.2 + Math.random() * 2, (Math.random() - 0.5) * 2.5);
      CAM.shake = Math.max(CAM.shake, Math.min(1.2, s * 0.35)); flash(0.3);
    }
    function puff(x, y, z, s = 1, life = 1.2, vx = 0, vy = 1, vz = 0) { const p = SM.find(p => !p.on) || SM[(Math.random() * NSM) | 0]; Object.assign(p, { on: true, x, y, z, vx, vy, vz, t: 0, life, s }); }
    const bitCol = new THREE.Color();
    // flying bits. cash: flat green bills that flutter down
    function spray(x, y, z, k, col, { sp = 5, up = 4, s = 0.12, life = 1.4, g = 9.8, floor = 0, flat = false } = {}) {
      for (let i = 0; i < k; i++) { const b = BT.find(b => !b.on); if (!b) return; Object.assign(b, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: up * (0.4 + Math.random()), vz: (Math.random() - 0.5) * sp, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, t: 0, life: life * (0.6 + Math.random() * 0.6), s: s * (0.6 + Math.random() * 0.8), g, floor, col: Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col, sx: flat ? 1.6 : 1, sy: flat ? 0.08 : 1, sz: flat ? 0.8 : 1 }); }
    }
    const cash = (x, y, z, k = 10, o = {}) => spray(x, y, z, k, [0x57d26b, 0x3fa357, 0x8ce09a], { sp: 4, up: 3, s: 0.18, life: 1.8, g: 4, flat: true, ...o });
    function stepFx(dt) {
      for (const b of blasts) { if (b.t >= b.life) { b.m.visible = false; continue; } b.t += dt; const k = b.t / b.life; b.m.scale.setScalar(b.s * (0.3 + Math.sqrt(k) * 0.9)); b.m.material.opacity = (1 - k) * 0.95; b.m.material.color.setHSL(0.12 - k * 0.1, 1, 0.6 - k * 0.15); }
      let k = 0; for (const p of SM) { if (!p.on) continue; p.t += dt; if (p.t > p.life) { p.on = false; continue; } const u = p.t / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; _o.position.set(p.x, p.y, p.z); _o.scale.setScalar(p.s * (0.5 + u * 1.2) * (u > 0.7 ? (1 - u) / 0.3 : 1)); _o.rotation.set(u * 2, u * 3, 0); _o.updateMatrix(); smoke.setMatrixAt(k++, _o.matrix); }
      smoke.count = k; smoke.instanceMatrix.needsUpdate = true;
      k = 0; for (const b of BT) { if (!b.on) continue; b.t += dt; if (b.t > b.life) { b.on = false; continue; } b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < b.floor + 0.03 && b.g > 0) { b.y = b.floor + 0.03; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; b.w *= 0.6; } b.r += b.w * dt; _o.position.set(b.x, b.y, b.z); _o.rotation.set(b.r, b.r * 0.7, b.r * 1.3); _o.scale.set(b.s * b.sx, b.s * b.sy, b.s * b.sz); _o.updateMatrix(); bits.setMatrixAt(k, _o.matrix); bits.setColorAt(k, bitCol.set(b.col)); k++; }
      bits.count = k; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    }
    const clearFx = () => { for (const b of BT) b.on = false; for (const p of SM) p.on = false; };

    // ================= the camera: every scene says where it wants to be; cuts snap, moves glide =================
    const _dolly = new THREE.Vector3();
    const CAM = { p: V(0, 5, 12), t: V(0, 0, 0), wp: V(0, 5, 12), wt: V(0, 0, 0), rate: 3, fov: 50, wfov: 50, shake: 0 };
    const aim = (p, t, rate) => { CAM.wp.copy(p); CAM.wt.copy(t); if (rate != null) CAM.rate = rate; };
    const snap = () => { CAM.p.copy(CAM.wp); CAM.t.copy(CAM.wt); CAM.fov = CAM.wfov; };
    function stepCam(dt) {
      const k = 1 - Math.exp(-CAM.rate * dt); CAM.p.lerp(CAM.wp, k); CAM.t.lerp(CAM.wt, k); CAM.fov += (CAM.wfov - CAM.fov) * Math.min(1, dt * 3);
      CAM.shake = Math.max(0, CAM.shake - dt * 1.6); const s = CAM.shake * CAM.shake * 0.5;
      camera.position.set(CAM.p.x + (Math.random() - 0.5) * s, CAM.p.y + (Math.random() - 0.5) * s, CAM.p.z + (Math.random() - 0.5) * s); camera.lookAt(CAM.t);
      if (Math.abs(camera.fov - CAM.fov) > 0.01) { camera.fov = CAM.fov; camera.updateProjectionMatrix(); }
    }

    // ================= the crew: everyone's own body, and their job in their hand =================
    const roleIds = rolesFor(n), propG = {};
    const C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }); scene.add(ch.root);
      const role = roleIds[i], R = roleOf(role); propG[role] = propG[role] || keep(propGeo(role));
      const prop = new THREE.Mesh(propG[role], SKIN); prop.castShadow = false;
      return { i, seat, ch, role, R, prop, col: ctx.color(seat), x: 0, y: 0, z: 0, vx: 0, vz: 0, face: 0, stun: 0, st: '', I: ZERO, pT: [-1, -1], lab: '', labT: 0, k: {}, s: { ...NOSTAT, id: seat.uid } };
    });
    // who does a job: its owner, or the stand-in for a job nobody holds
    const who = id => C.find(c => c.role === id) || C[coverFor(id, n)];
    const does = (c, id) => who(id) === c;
    const jobsOf = c => ROLES.filter(r => does(c, r.id)).map(r => r.short);
    const awake = c => c.seat.bot || !c.seat.on; // a bot, or a phone that fell asleep: the movie plays that part by itself
    function input(c, dt) {
      let I;
      if (awake(c)) I = { ...ZERO, ...(S && typeof S.bot === 'function' ? S.bot(c, dt) || ZERO : ZERO) };
      else { const k = ctx.ctl(c.seat); I = { x: k.x, y: k.y, d0: k.down(0), p0: k.pressed(0), d1: k.down(1), p1: k.pressed(1) }; }
      for (const b of [0, 1]) { const p = 'p' + b; if (I[p]) { if (T - c.pT[b] < 0.05) I[p] = false; else c.pT[b] = T; } } // one tap, one press, however many steps a slow frame takes
      return I;
    }
    const tag = (c, text, secs = 1.6) => { c.lab = text; c.labT = T + secs; };
    const hold = (c, on) => c.ch.hold(on ? c.prop : null);
    // move on the floor with the stick (x right, y up = -z), inside a box
    function walk(c, dt, sp, b, I = c.I) {
      const ax = I.x, az = -I.y, m = Math.hypot(ax, az);
      c.vx = lerp(c.vx, ax * sp, Math.min(1, dt * 10)); c.vz = lerp(c.vz, az * sp, Math.min(1, dt * 10));
      c.x = clamp(c.x + c.vx * dt, b[0], b[1]); c.z = clamp(c.z + c.vz * dt, b[2], b[3]);
      if (m > 0.15) c.face = Math.atan2(ax, az);
      return Math.hypot(c.vx, c.vz);
    }
    const place = c => { c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, 0); };
    // a bot's stick toward a point
    const toward = (c, x, z, slow = 0.3) => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < slow) return { x: 0, y: 0 }; const k = Math.min(1, d / 0.8) / d; return { x: dx * k, y: -dz * k }; };

    // ================= the HUD: letterbox, scene cards, the take, the heat, subtitles =================
    hud.innerHTML = `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div>
      <div class="obj"><i></i><s></s><b></b><div class="tm"><u></u></div></div>
      <div class="take"><i>THE TAKE</i><b>$0</b><em></em><div class="pops"></div></div>
      <div class="heat"><i>HEAT</i><div class="bar"><b></b></div></div>
      <div class="card"><em></em><h2></h2><p></p><small></small></div>
      <div class="mtr"><i></i><div class="bar"><b></b><u></u></div><em></em></div>
      <div class="sub"></div><div class="tags"></div><div class="xhs"></div><div class="xtra"></div><div class="flash"></div><div class="big"></div><div class="fin"></div>`;
    const $ = s => hud.querySelector(s), el = { obj: $('.obj'), objI: $('.obj i'), objS: $('.obj s'), objB: $('.obj b'), tm: $('.obj .tm u'), takeB: $('.take b'), takeE: $('.take em'), pops: $('.take .pops'), heatB: $('.heat .bar b'), heat: $('.heat'), card: $('.card'), mtr: $('.mtr'), mtrI: $('.mtr i'), mtrB: $('.mtr .bar b'), mtrU: $('.mtr .bar u'), mtrE: $('.mtr em'), sub: $('.sub'), tags: $('.tags'), xhs: $('.xhs'), xtra: $('.xtra'), flash: $('.flash'), big: $('.big'), fin: $('.fin') };
    for (const c of C) { c.el = document.createElement('div'); c.el.className = 'tg'; c.el.style.setProperty('--pc', c.col); c.el.innerHTML = `<i></i><b>${esc(c.seat.name)}</b>`; el.tags.appendChild(c.el); c.elI = c.el.querySelector('i'); }
    el.takeE.textContent = 'TARGET ' + money(target(n));
    let subT = 0, bigT = 0;
    function say(whoName, text, holdS = 2.6) { el.sub.innerHTML = (whoName ? `<b>${esc(whoName)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = T + holdS; }
    function big(text, small = '', holdS = 1.4, cls = '') { el.big.className = 'big ' + cls; el.big.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); void el.big.offsetWidth; el.big.classList.add('on'); bigT = T + holdS; }
    function flash(a = 0.6, col = '#fff') { el.flash.style.background = col; el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .35s'; el.flash.style.opacity = 0; }
    let take = 0, heat = 0;
    function earn(m, why, c) {
      m = Math.round(m); take += m; if (c) c.s.pts += m; el.takeB.textContent = money(take);
      if (why) { const p = document.createElement('div'); p.className = m < 0 ? 'neg' : ''; p.textContent = `${m < 0 ? '−' : '+'}${money(Math.abs(m))} ${why}`; el.pops.prepend(p); while (el.pops.children.length > 4) el.pops.lastChild.remove(); setTimeout(() => p.remove(), 2200); }
      if (m > 0 && why) snd('hs-cash', 'ding', 0.25);
    }
    function addHeat(v) { heat = clamp(heat + v, 0, 100); el.heatB.style.transform = `scaleX(${(heat / 100).toFixed(3)})`; el.heat.classList.toggle('hot', heat > 60); if (v > 0) { el.heat.classList.remove('bump'); void el.heat.offsetWidth; el.heat.classList.add('bump'); } }
    function meter(label, k, { zone = null, val = '', cls = '' } = {}) {
      if (label == null) { el.mtr.className = 'mtr'; return; }
      el.mtr.className = 'mtr on ' + cls; el.mtrI.textContent = label; el.mtrB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; el.mtrE.textContent = val;
      if (zone) { el.mtrU.style.display = 'block'; el.mtrU.style.left = (zone[0] * 100).toFixed(1) + '%'; el.mtrU.style.width = ((zone[1] - zone[0]) * 100).toFixed(1) + '%'; } else el.mtrU.style.display = 'none';
    }
    function card(m) {
      el.card.querySelector('em').textContent = `SCENE ${String(m.no).padStart(2, '0')} / ${SCENES.length}`; el.card.querySelector('h2').textContent = m.name; el.card.querySelector('p').textContent = m.tag;
      const L = m.lead && who(m.lead); el.card.querySelector('small').textContent = L ? `STARRING ${L.seat.name.toUpperCase()} AS ${roleOf(m.lead).name}` : '';
      el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on');
      el.objI.textContent = `${String(m.no).padStart(2, '0')} · ${m.name}`; el.objB.textContent = m.obj;
    }
    const _v3 = new THREE.Vector3();
    const toScreen = (x, y, z) => { _v3.set(x, y, z).project(camera); return { x: (_v3.x * 0.5 + 0.5) * innerWidth, y: (0.5 - _v3.y * 0.5) * innerHeight, z: _v3.z }; };
    let tagsOn = true; const TG = [], PL = [];
    function paintTags(dt = 1 / 60) {
      TG.length = 0; PL.length = 0;
      for (const c of C) {
        if (!tagsOn || !c.ch.root.visible || c.hideTag) { c.el.style.opacity = 0; c._oy = null; continue; }
        const r = c.ch.root, p = c.tagAt ? toScreen(c.tagAt.x, c.tagAt.y, c.tagAt.z) : toScreen(r.position.x, r.position.y + c.ch.height * r.scale.y + 0.2, r.position.z);
        if (p.z > 1) { c.el.style.opacity = 0; c._oy = null; continue; }
        const lab = T < c.labT ? c.lab : ''; if (c._lab !== lab) { c._lab = lab; c.elI.textContent = lab; c.el.classList.toggle('lab', !!lab); c._wh = null; }
        if (!c._wh) c._wh = [c.el.offsetWidth || 60, c.el.offsetHeight || 22];
        c._px = p.x; c._py = p.y; TG.push(c);
      }
      // tags that would sit on top of each other stack up (as in HIGHJACK): the lowest on the screen keeps its place
      TG.sort((a, b) => b._py - a._py);
      for (const c of TG) {
        const [w, h] = c._wh; let y = c._py;
        for (let k = 0; k < 8; k++) { const o = PL.find(q => Math.abs(q.x - c._px) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2); if (!o) break; y = o.y - o.h - 3; }
        PL.push({ x: c._px, y, w, h });
        c._oy = c._oy == null ? y - c._py : c._oy + (y - c._py - c._oy) * Math.min(1, dt * 16);
        c.el.style.opacity = 1; c.el.style.transform = `translate(${c._px.toFixed(1)}px,${(c._py + c._oy).toFixed(1)}px) translate(-50%,-100%)`;
      }
    }
    // crosshairs, one per crook, for the scenes where everybody throws things at the screen
    function xhairs(on) {
      el.xhs.innerHTML = on ? C.map(c => `<div class="xh" style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b></div>`).join('') : '';
      C.forEach((c, k) => { c.xh = on ? el.xhs.children[k] : null; c.hx = innerWidth * (0.3 + 0.4 * ((k + 0.5) / n)); c.hy = innerHeight * (0.45 + 0.08 * (k % 2)); });
    }
    function moveX(c, dt, sp = 0.95) { const W = innerWidth, H = innerHeight; c.hx = clamp(c.hx + c.I.x * sp * H * dt, W * 0.03, W * 0.97); c.hy = clamp(c.hy - c.I.y * sp * H * dt, H * 0.1, H * 0.88); if (c.xh) c.xh.style.transform = `translate(${c.hx.toFixed(1)}px,${c.hy.toFixed(1)}px)`; }
    const fireX = c => { if (!c.xh) return; c.xh.classList.remove('fire'); void c.xh.offsetWidth; c.xh.classList.add('fire'); };
    // a bot's crosshair toward a screen point; answers a stick and whether it is on target
    function aimBot(c, px, py) { const H = innerHeight, dx = px - c.hx, dy = py - c.hy, d = Math.hypot(dx, dy), wob = c.k.wob ??= rnd() * 6; return { x: clamp(dx / (H * 0.12), -1, 1) + Math.sin(T * 3 + wob) * 0.1, y: clamp(-dy / (H * 0.12), -1, 1), on: d < H * 0.05 }; }
    let xtraEl = null; const xtra = html => { el.xtra.innerHTML = html; el.xtra.className = 'xtra' + (html ? ' on' : ''); };

    // ================= people who are not players: guards, cops (instanced) and the manager =================
    const guardsM = new THREE.InstancedMesh(keep(personGeo('guard')), ISKIN, 4), copsM = new THREE.InstancedMesh(keep(personGeo('cop')), ISKIN, 12);
    for (const m of [guardsM, copsM]) { m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); }
    const manager = new THREE.Mesh(keep(personGeo('manager')), SKIN); manager.castShadow = true; manager.visible = false; scene.add(manager);
    // people: [{x, y, z, face, tilt, sc}] drawn into a mesh
    function drawPeople(mesh, list) { let k = 0; for (const p of list) { if (p.hide || k >= mesh.instanceMatrix.count) continue; _o.position.set(p.x, p.y || 0, p.z); _o.rotation.set(p.tilt || 0, p.face || 0, p.roll || 0, 'YXZ'); _o.scale.setScalar(p.sc || 1); _o.updateMatrix(); mesh.setMatrixAt(k++, _o.matrix); } mesh.count = k; mesh.instanceMatrix.needsUpdate = true; }
    // flashing lights: police light bars and the like. [{x, y, z, c: 0 red / 1 blue, ph}]
    const flashM = new THREE.InstancedMesh(keep(box(0.42, 0.16, 0.3)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })), 32); flashM.frustumCulled = false; flashM.count = 0; scene.add(flashM);
    const RED = new THREE.Color(0xff2a2a), BLUE = new THREE.Color(0x2a6bff), DIM = new THREE.Color(0x202028);
    function drawFlash(list) { let k = 0; for (const f of list) { if (k >= 32) break; _o.position.set(f.x, f.y, f.z); _o.rotation.set(0, f.r || 0, 0); _o.scale.setScalar(f.s || 1); _o.updateMatrix(); flashM.setMatrixAt(k, _o.matrix); const on = Math.sin(T * 14 + (f.ph || 0) + f.c * PI) > 0; flashM.setColorAt(k, on ? (f.c ? BLUE : RED) : DIM); k++; } flashM.count = k; flashM.instanceMatrix.needsUpdate = true; if (flashM.instanceColor) flashM.instanceColor.needsUpdate = true; }

    // the van: one for the whole movie, parked, driven, or waiting below the roof
    const VAN = makeVan(keep); VAN.root.visible = false; scene.add(VAN.root);
    // the crew sat in the back of the van (roof off): seat k's spot, in the van's own space
    const vanSeat = k => k === 0 ? { x: -0.45, z: -1.75 } : { x: (k % 2 ? -0.72 : 0.72), z: -0.25 + ((k - 1) >> 1) * 0.95 };
    function seatInVan(c, k, duck = false) {
      const s = vanSeat(k), r = VAN.root; _p.set(s.x, 0.62, s.z).applyMatrix4(r.matrixWorld);
      c.x = _p.x; c.z = _p.z; c.y = _p.y; c.ch.root.position.copy(_p); c.ch.root.rotation.set(0, r.rotation.y + (k === 0 ? 0 : (k % 2 ? -PI / 2 : PI / 2)) + PI, 0);
      c.ch.st.move = duck ? 'duck' : k === 0 ? 'drive' : 'sit'; c.ch.root.scale.setScalar(0.8);
    }

    // ================= the sets: each built the first time a scene needs it =================
    const sets = {}, BUILD = {};
    // the next scene's sets are built as this one starts, hidden, and their shaders made on the side while it plays: built at
    // the cut itself, a set's new shaders held the picture up there
    function prep(i) { const m = SCENES[i + 1], N = m && sc[m.id]; if (!N || !N.sets) return; for (const k of N.sets) if (BUILD[k] && !sets[k]) { const g = sets[k] = BUILD[k](); g.visible = false; scene.add(g); ctx.ready(g, scene, camera); } }
    function setsOn(list) {
      for (const k in sets) sets[k].visible = list.includes(k);
      for (const k of list) if (BUILD[k] && !sets[k]) { sets[k] = BUILD[k](); scene.add(sets[k]); }
      VAN.root.visible = list.includes('van'); VAN.lights.visible = list.includes('road');
    }
    const checker = (a, b, rep) => keep(canvasTex(128, 128, (x, w) => { x.fillStyle = a; x.fillRect(0, 0, w, w); x.fillStyle = b; x.fillRect(0, 0, w / 2, w / 2); x.fillRect(w / 2, w / 2, w / 2, w / 2); x.strokeStyle = '#00000022'; x.strokeRect(0, 0, w, w); }, rep));
    const plane = (w, h, mat, p, r = [-PI / 2, 0, 0]) => { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), mat); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; return m; };
    const sign = (w, h, pw, ph, draw, p, r = [0, 0, 0], basic = true) => { const t = keep(canvasTex(pw, ph, draw)); const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(basic ? new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }))); m.position.set(...p); m.rotation.set(...r); return m; };

    // ----- the garage: a table with the blueprint, a bulb on a wire, the van, pizza, a whiteboard -----
    let cashPile = null, bulb = null;
    BUILD.garage = () => {
      const g = new THREE.Group(), s = shapes(), CON = 0x55585c, WL = 0x6b625a, WD = 0x7a5a3a;
      s.add(box(20, 0.2, 15), (x, y, z) => (Math.sin(x * 1.7) * Math.cos(z * 1.3) > 0.6 ? 0x4a4c50 : CON), [0, -0.1, 0]).add(box(20, 6, 0.3), WL, [0, 3, -7.2]).add(box(0.3, 6, 15), WL, [-10, 3, 0]).add(box(0.3, 6, 15), WL, [10, 3, 0]);
      s.add(box(3.6, 0.12, 2.4), WD, [0, 0.95, 0]); for (const x of [-1.6, 1.6]) for (const z of [-1, 1]) s.add(box(0.12, 0.95, 0.12), 0x4a3a2a, [x, 0.47, z]);
      s.add(box(5, 2.6, 0.08), 0x9a8a6a, [4.5, 2.6, -7.0]); for (let k = 0; k < 9; k++) s.add(box(0.12, 0.5 + (k % 3) * 0.2, 0.08), [0xd8282e, 0x888888, 0x3a7bd5][k % 3], [2.6 + k * 0.45, 2.6, -6.9]);
      s.add(box(4, 1, 1.2), WD, [4.5, 0.5, -6.3]).add(box(1.1, 2.2, 1.1), 0xdedad2, [8.8, 1.1, -6.3]).add(box(0.06, 0.6, 0.06), 0x888888, [8.2, 1.4, -5.72]);
      for (let k = 0; k < 4; k++) s.add(box(0.9, 0.08, 0.9), 0xc8a26a, [-1.1 + (k % 2) * 0.12, 1.05 + k * 0.08, 0.6], [0, k * 0.3, 0]);
      s.add(box(0.5, 0.6, 0.5), 0x3a7bd5, [8.6, 0.3, 4]).add(box(0.5, 0.6, 0.5), 0xd8282e, [8.6, 0.9, 4.1], [0, 0.4, 0]).add(cyl(0.3, 0.3, 0.9, 12), 0x3a4a3a, [-8.8, 0.45, 5]);
      s.add(box(8, 5, 0.2), 0x8a8d92, [2, 2.8, 7.4]); for (let y = 0.8; y < 5; y += 0.7) s.add(box(8, 0.05, 0.25), 0x6a6d72, [2, y, 7.35]);
      g.add(s.mesh(SKIN, true));
      g.add(plane(3.3, 2.1, keep(new THREE.MeshStandardMaterial({ map: keep(canvasTex(660, 420, (x, w, h) => {
        x.fillStyle = '#1b4a8a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6aa6ff55'; x.lineWidth = 1; for (let i = 0; i < w; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 22) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
        x.strokeStyle = '#e8f2ff'; x.lineWidth = 4; x.strokeRect(60, 70, 540, 300); x.strokeRect(60, 70, 180, 140); x.strokeRect(420, 230, 180, 140); x.beginPath(); x.arc(510, 300, 46, 0, 7); x.stroke();
        x.fillStyle = '#e8f2ff'; x.font = '900 30px Oxanium, sans-serif'; x.fillText('FIRST BANK OF BAD DECISIONS', 60, 50); x.font = '700 18px Oxanium, sans-serif'; x.fillText('VAULT', 482, 360); x.fillText('LOBBY', 280, 200); x.fillText('OFFICE', 100, 140);
        x.strokeStyle = '#ff6a2b'; x.lineWidth = 5; x.setLineDash([12, 10]); x.beginPath(); x.moveTo(20, 230); x.lineTo(300, 230); x.lineTo(300, 120); x.lineTo(500, 120); x.lineTo(510, 300); x.stroke(); x.setLineDash([]); x.fillStyle = '#ff6a2b'; x.font = '900 40px Oxanium'; x.fillText('$$$', 470, 290);
      })), roughness: 0.9 })), [0, 1.02, 0]));
      g.add(sign(4.4, 2.4, 440, 240, (x, w, h) => { x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a2a2a'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6); x.fillStyle = '#d8282e'; x.font = '900 34px Oxanium, sans-serif'; x.fillText('THE PLAN', 20, 46); x.fillStyle = '#203c74'; x.font = '700 22px Oxanium'; ['1. GET IN', '2. GET MONEY', '3. GET OUT', '4. ??? ', '5. DON\'T TELL MOM'].forEach((t, i) => x.fillText(t, 26, 84 + i * 32)); }, [-4.2, 3, -7.02], [0, 0, 0], false));
      bulb = new THREE.Mesh(keep(ball(0.16, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xffe2a0 }))); bulb.position.set(0, 3.6, 0); g.add(bulb);
      const wire = new THREE.Mesh(keep(box(0.02, 2.4, 0.02)), keep(new THREE.MeshBasicMaterial({ color: 0x111111 }))); wire.position.set(0, 4.9, 0); g.add(wire);
      const cs = shapes(); cs.add(box(0.34, 0.12, 0.16), 0x57d26b).add(box(0.08, 0.125, 0.165), 0xe8e2cc); cashPile = new THREE.InstancedMesh(cs.geo(), ISKIN, 80); own.push(cashPile.geometry); cashPile.count = 0; cashPile.castShadow = true; g.add(cashPile);
      return g;
    };
    // ----- the road: three lanes going one way, buildings with lit windows, street lights, traffic and cops (all instanced, all scrolling) -----
    let roadTex = null, bldM = null, lampM = null, trafM = null, copCarM = null; const BLD = [], LMP = [];
    BUILD.road = () => {
      const g = new THREE.Group();
      roadTex = keep(canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#26282d'; x.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { x.fillStyle = Math.random() < 0.5 ? '#2e3036' : '#202227'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } x.fillStyle = '#e8e2cc'; for (const u of [0.335, 0.665]) x.fillRect(u * w - 2, 0, 4, h * 0.5); x.fillStyle = '#f2c230'; x.fillRect(4, 0, 4, h); x.fillRect(w - 8, 0, 4, h); }, [1, 30]));
      const road = plane(11, 300, keep(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 })), [0, 0, -110]); g.add(road);
      const s = shapes(); s.add(box(4, 0.25, 300), 0x5a5c60, [-7.5, 0.12, -110]).add(box(4, 0.25, 300), 0x5a5c60, [7.5, 0.12, -110]).add(box(80, 0.1, 300), 0x1a1c1e, [0, -0.06, -110]); g.add(s.mesh(SKIN, false));
      const wt = keep(canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#2a2d36'; x.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { x.fillStyle = Math.random() < 0.45 ? '#ffd98a' : '#14161c'; x.fillRect(4 + i * 15, 6 + j * 15, 9, 9); } }));
      bldM = new THREE.InstancedMesh(keep(box(1, 1, 1).translate(0, 0.5, 0)), keep(new THREE.MeshStandardMaterial({ map: wt, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.55, roughness: 0.9 })), 40); bldM.frustumCulled = false;
      for (let i = 0; i < 40; i++) { const sd = i % 2 ? 1 : -1; BLD.push({ x: sd * (12 + rnd() * 3), z: -190 + (i >> 1) * 11, w: 6 + rnd() * 3, d: 8 + rnd() * 2, h: 7 + rnd() * 18, c: new THREE.Color().setHSL(0.6 + rnd() * 0.1, 0.12, 0.5 + rnd() * 0.3) }); bldM.setColorAt(i, BLD[i].c); }
      g.add(bldM);
      const ls = shapes(); ls.add(cyl(0.08, 0.1, 5, 8), 0x3a3d44, [0, 2.5, 0]).add(box(1.4, 0.1, 0.12), 0x3a3d44, [-0.7, 4.95, 0]).add(box(0.5, 0.14, 0.3), 0xfff0c0, [-1.3, 4.88, 0]);
      lampM = new THREE.InstancedMesh(ls.geo(), ISKIN, 24); own.push(lampM.geometry); lampM.frustumCulled = false; for (let i = 0; i < 24; i++) LMP.push({ x: i % 2 ? 9.6 : -9.6, z: -190 + (i >> 1) * 18 }); g.add(lampM);
      trafM = new THREE.InstancedMesh(keep(carGeo(false)), ISKIN, 8); copCarM = new THREE.InstancedMesh(keep(carGeo(true)), ISKIN, 10);
      for (const m of [trafM, copCarM]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; g.add(m); }
      return g;
    };
    // scroll the road toward the camera by d (buildings and lamps wrap round)
    function scrollRoad(d) {
      roadTex.offset.y = (roadTex.offset.y + d / 10) % 1;
      BLD.forEach((b, i) => { b.z += d; if (b.z > 30) b.z -= 220; _o.position.set(b.x, 0, b.z); _o.rotation.set(0, 0, 0); _o.scale.set(b.w, b.h, b.d); _o.updateMatrix(); bldM.setMatrixAt(i, _o.matrix); }); bldM.instanceMatrix.needsUpdate = true;
      LMP.forEach((l, i) => { l.z += d; if (l.z > 30) l.z -= 216; _o.position.set(l.x, 0, l.z); _o.rotation.set(0, l.x > 0 ? 0 : PI, 0); _o.scale.setScalar(1); _o.updateMatrix(); lampM.setMatrixAt(i, _o.matrix); }); lampM.instanceMatrix.needsUpdate = true;
    }
    function drawCars(mesh, list) { let k = 0; for (const c of list) { if (c.gone || k >= mesh.instanceMatrix.count) continue; _o.position.set(c.x, c.y || 0, c.z); _o.rotation.set(0, c.yaw || 0, c.roll || 0); _o.scale.setScalar(1); _o.updateMatrix(); mesh.setMatrixAt(k++, _o.matrix); } mesh.count = k; mesh.instanceMatrix.needsUpdate = true; }

    // ----- the bank lobby: marble floor, the teller counter, the guard's podium, the STAFF ONLY door, the front windows -----
    let lobbyFront = null, lobbyBack = null, cone1 = null, lobbyCops = null;
    BUILD.lobby = () => {
      const g = new THREE.Group();
      g.add(plane(24, 15, keep(new THREE.MeshStandardMaterial({ map: checker('#d8d2c4', '#a89c88', [12, 7.5]), roughness: 0.35, metalness: 0.05 })), [0, 0, 0]));
      const s = shapes(), MB = 0xe6dfcf, WD = 0x6a4a2a, BR = 0xc9a64a;
      s.add(box(14, 1.15, 0.9), WD, [0, 0.58, -4.4]).add(box(14.2, 0.08, 1.0), 0x2a2a2a, [0, 1.2, -4.4]);
      for (let x = -6; x <= 6; x += 2) s.add(box(0.06, 1.3, 0.06), BR, [x, 1.85, -4.2]);
      s.add(box(14, 0.06, 0.06), BR, [0, 2.5, -4.2]);
      for (const x of [-9, -4.5, 4.5, 9]) s.add(cyl(0.45, 0.5, 6, 16), MB, [x, 3, -2.6]).add(box(1.2, 0.3, 1.2), MB, [x, 0.15, -2.6]);
      s.add(box(1.1, 1.2, 0.7), WD, [0.4, 0.6, -1.7]).add(box(1.2, 0.06, 0.8), BR, [0.4, 1.22, -1.7]);
      for (let x = -7; x <= 7; x += 2.8) s.add(cyl(0.06, 0.08, 1, 8), BR, [x, 0.5, -0.4]).add(ball(0.1, 8, 6), BR, [x, 1.02, -0.4]);
      for (let x = -7; x < 7; x += 2.8) s.add(box(2.8, 0.06, 0.06), 0x8a1a2a, [x + 1.4, 0.85, -0.4]);
      s.add(box(2.4, 0.5, 0.7), WD, [-6, 0.25, 4.6]).add(cyl(0.35, 0.3, 0.7, 12), 0x7a5a3a, [10.5, 0.35, 5.5]).add(ball(0.8, 12, 8), 0x2f7a3a, [10.5, 1.3, 5.5]);
      s.add(box(0.3, 6, 15), 0xcfc6b2, [-12, 3, 0]).add(box(0.3, 6, 15), 0xcfc6b2, [12, 3, 0]).add(box(0.12, 2.6, 2.2), 0x5a6068, [11.82, 1.3, 1.4]).add(box(0.12, 2.6, 2.2), 0x8a6a4a, [-11.82, 1.3, 1.4]);
      // the red runner to the staff door, brass at its edges; a green dado, plants, a writing desk, two chandeliers
      const LF = 0x2f7a3a, GN = 0x2f5a4c;
      s.add(box(22.6, 0.03, 2.5), 0x9a2230, [0.4, 0.015, 1.5]); for (const z of [0.36, 2.64]) s.add(box(22.6, 0.034, 0.12), BR, [0.4, 0.017, z]);
      for (const x of [-11.8, 11.8]) s.add(box(0.12, 1.1, 5.8), GN, [x, 0.55, -4.2]).add(box(0.12, 1.1, 4.4), GN, [x, 0.55, 4.9]).add(box(0.16, 0.1, 5.8), BR, [x, 1.14, -4.2]).add(box(0.16, 0.1, 4.4), BR, [x, 1.14, 4.9]);
      for (const [x, z] of [[-10.7, -1.6], [10.7, -1.6], [-2.9, -3.0], [6.4, -3.0]]) { s.add(cyl(0.36, 0.26, 0.62, 10), 0xb5623a, [x, 0.31, z]); for (let i = 0; i < 6; i++) s.add(ball(0.3, 7, 5), i % 2 ? LF : 0x3f9a4a, [x + Math.cos(i * 1.05) * 0.32, 1.05 + (i % 3) * 0.22, z + Math.sin(i * 1.05) * 0.32], [0, 0, 0], [0.8, 1.5, 0.8]); }
      for (const x of [-9, -4.5, 4.5, 9]) s.add(box(1.15, 0.24, 1.15), BR, [x, 5.7, -2.6]).add(cyl(0.53, 0.53, 0.12, 16), BR, [x, 0.42, -2.6]);
      for (const x of [-4.6, 5.2]) { s.add(cyl(0.03, 0.03, 1.5, 6), BR, [x, 5.3, -1.4]).add(cyl(0.85, 0.7, 0.1, 14), BR, [x, 4.55, -1.4]); for (let i = 0; i < 8; i++) s.add(ball(0.13, 7, 5), 0xfff3c0, [x + Math.cos(i * PI / 4) * 0.8, 4.72, -1.4 + Math.sin(i * PI / 4) * 0.8]); }
      g.add(s.mesh(SKIN, true));
      g.add(sign(1.6, 0.5, 256, 80, (x, w, h) => { x.fillStyle = '#d8282e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 40px Oxanium, sans-serif'; x.textAlign = 'center'; x.fillText('STAFF ONLY', w / 2, 56); }, [11.75, 2.9, 1.4], [0, -PI / 2, 0]));
      lobbyBack = new THREE.Group(); { const b = shapes(); b.add(box(24, 6, 0.3), 0xcfc6b2, [0, 3, -7.2]).add(box(24, 0.3, 0.4), BR, [0, 5.9, -7]); 
        b.add(box(24, 1.5, 0.1), GN, [0, 0.75, -7.02]).add(box(24, 0.1, 0.14), BR, [0, 1.52, -7.0]);
        for (const x of [-10.4, -7.2, 7.2, 10.4]) { b.add(box(1.7, 2.5, 0.08), BR, [x, 3.1, -7.02]).add(box(1.46, 2.26, 0.08), 0x24406a, [x, 3.1, -6.99]).add(box(0.06, 2.26, 0.1), BR, [x, 3.1, -6.97]).add(box(1.46, 0.06, 0.1), BR, [x, 3.3, -6.97]).add(ball(0.12, 8, 6), 0xfff0b0, [x + 0.4, 3.75, -6.96], [0, 0, 0], [1, 1, 0.2]); }
        b.add(cyl(0.5, 0.5, 0.1, 20), BR, [0, 2.55, -7.0], [PI / 2, 0, 0]).add(cyl(0.42, 0.42, 0.12, 20), 0xfffbe8, [0, 2.55, -6.98], [PI / 2, 0, 0]).add(box(0.05, 0.34, 0.05), 0x1a1a1a, [0, 2.68, -6.9]).add(box(0.05, 0.24, 0.05), 0x1a1a1a, [0.07, 2.62, -6.9], [0, 0, -0.6]);
        // the very normal customers of ten to midnight, and three tellers who want to go home
        const body = (x, z, ry, coat, skin, hair, o = {}) => {
          const c = Math.cos(ry), q = Math.sin(ry), at = (a, y, d) => [x + a * c + d * q, y, z - a * q + d * c], y0 = o.y || 0;
          b.add(cyl(0.24, 0.36, 1.0, 10), coat, at(0, y0 + 0.75, 0)).add(cyl(0.2, 0.2, 0.3, 8), o.legs || 0x2a2c38, at(0, y0 + 0.14, 0)).add(ball(0.27, 12, 9), skin, at(0, y0 + 1.5, 0)).add(ball(0.285, 12, 6), hair, at(0, y0 + 1.58, -0.05), [0, ry, 0], [1, 0.86, 1]);
          for (const k of [-1, 1]) b.add(ball(0.045, 6, 5), 0x111111, at(k * 0.1, y0 + 1.5, 0.25)).add(cyl(0.075, 0.075, 0.62, 7), coat, at(k * 0.36, y0 + 0.85, 0.05), [0, 0, k * 0.22]);
          if (o.bag) b.add(box(0.5, 0.34, 0.14), o.bag, at(0.44, y0 + 0.38, 0.08), [0, ry, 0]); if (o.hat) b.add(cyl(0.42, 0.42, 0.05, 14), o.hat, at(0, y0 + 1.68, 0)).add(cyl(0.24, 0.27, 0.24, 12), o.hat, at(0, y0 + 1.8, 0));
        };
        for (const [x, coat, skin, hair] of [[-5, 0x3f7fbf, 0xe8b48c, 0x5a2f1a], [-1, 0xb8486a, 0x9a6242, 0x1c1614], [3.6, 0x5a9a6a, 0xf0c8a4, 0xd8a03a]]) body(x, -5.25, 0.1, coat, skin, hair, { y: 0.2 });
        body(-5.1, -2.2, PI, 0xd98a2b, 0xe8b48c, 0xdddddd, { hat: 0x7a3fa0, bag: 0x7a3fa0 }); body(-6.6, -1.6, PI - 0.5, 0x7fc4d8, 0xc98a62, 0x3a2418); body(-7.9, -1.7, PI / 2, 0x6a7078, 0xf0c8a4, 0x2a2420, { bag: 0x5a3a22, hat: 0x3a3d44 }); body(3.0, -2.3, PI + 0.3, 0xe05a4a, 0x8a5a3a, 0x14100e, { bag: 0xe8d9a0 });
        lobbyBack.add(b.mesh(SKIN, true)); }
      lobbyBack.add(sign(9, 0.84, 1024, 96, (x, w, h) => { x.fillStyle = '#c9a64a'; x.font = '900 72px Georgia, serif'; x.textAlign = 'center'; x.fillText('FIRST BANK OF BAD DECISIONS', w / 2, 76, w - 20); }, [0, 3.75, -6.95])); g.add(lobbyBack);
      lobbyFront = new THREE.Group(); { const f = shapes(); f.add(box(24, 1.1, 0.3), 0xcfc6b2, [0, 0.55, 7.2]).add(box(24, 1.6, 0.3), 0xcfc6b2, [0, 5.2, 7.2]); for (let x = -12; x <= 12; x += 3) f.add(box(0.3, 3.4, 0.34), 0x3a3d44, [x, 2.8, 7.2]); f.add(box(2.6, 0.2, 0.4), 0x3a3d44, [0, 1.1, 7.2]);
        f.add(box(40, 0.1, 14), 0x2a2c30, [0, -0.04, 15]); lobbyFront.add(f.mesh(SKIN, false));
        const gl = new THREE.Mesh(keep(new THREE.PlaneGeometry(24, 3.3)), keep(new THREE.MeshBasicMaterial({ color: 0x7fb0d8, transparent: true, opacity: 0.16, depthWrite: false }))); gl.position.set(0, 2.75, 7.12); gl.rotation.y = PI; lobbyFront.add(gl);
        lobbyCops = new THREE.InstancedMesh(keep(carGeo(true)), ISKIN, 4); lobbyCops.frustumCulled = false; lobbyCops.count = 0; lobbyFront.add(lobbyCops); }
      g.add(lobbyFront);
      cone1 = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 20, -0.55, 1.1)), keep(new THREE.MeshBasicMaterial({ color: 0xffb02a, transparent: true, opacity: 0.22, depthWrite: false }))); cone1.rotation.x = -PI / 2; cone1.position.y = 0.03; cone1.visible = false; g.add(cone1);
      return g;
    };
    // ----- the manager's office: desk, monitor (its back to us), a fern, blinds, the keypad door -----
    let monitor = null;
    BUILD.office = () => {
      const g = new THREE.Group(), s = shapes(), WD = 0x5a3a22, WL = 0xb8c4b0;
      s.add(box(9.4, 0.2, 8.4), 0x3a4a5a, [0, -0.1, 0]).add(box(9.4, 4.4, 0.2), WL, [0, 2.2, -4.2]).add(box(0.2, 4.4, 8.4), WL, [-4.7, 2.2, 0]).add(box(0.2, 4.4, 8.4), WL, [4.7, 2.2, 0]);
      s.add(box(2.8, 0.1, 1.2), WD, [0, 0.95, -1.6]).add(box(2.8, 0.9, 0.08), WD, [0, 0.45, -1.02]); for (const x of [-1.3, 1.3]) s.add(box(0.1, 0.9, 1.1), WD, [x, 0.45, -1.6]);
      s.add(box(0.9, 0.06, 0.5), 0x2a2a2a, [0.2, 1.01, -1.3]).add(box(0.36, 0.1, 0.5), 0x2a2a2a, [-0.9, 1.04, -1.4]).add(cyl(0.08, 0.08, 0.16, 10), 0xf4f4f4, [-0.9, 1.1, -1.2]);
      s.add(box(1.0, 1.3, 0.7), 0x7a7d84, [-3.9, 0.65, -3.5]).add(box(2.6, 1.6, 0.06), 0xeeeae0, [0, 2.4, -4.08]); for (let y = 1.7; y < 3.2; y += 0.12) s.add(box(2.6, 0.03, 0.08), 0xd8d4ca, [0, y, -4.04]);
      s.add(cyl(0.3, 0.25, 0.6, 10), 0x8a5a3a, [3.8, 0.3, -3.6]).add(ball(0.55, 10, 8), 0x2f7a3a, [3.8, 1.1, -3.6]).add(ball(0.4, 10, 8), 0x3a8a44, [3.6, 1.5, -3.4]);
      s.add(box(0.1, 2.4, 1.6), 0x6a7078, [4.62, 1.2, 0.2]).add(box(0.08, 0.5, 0.36), 0x1a1c20, [4.56, 1.35, 1.35]).add(box(0.02, 0.16, 0.28), 0x3dff8a, [4.51, 1.48, 1.35]);
      s.add(box(0.7, 1.0, 0.7), 0x2a2a2a, [0, 0.5, -2.65]).add(box(0.8, 0.9, 0.12), 0x2a2a2a, [0, 1.3, -3.0]);
      g.add(s.mesh(SKIN, true));
      monitor = new THREE.Group(); { const m = shapes(); m.add(box(1.0, 0.62, 0.08), 0x1a1c20, [0, 1.5, 0]).add(box(0.1, 0.3, 0.1), 0x1a1c20, [0, 1.12, 0]).add(box(0.18, 0.16, 0.01), 0xffe44a, [0.42, 1.68, 0.045]); monitor.add(m.mesh(SKIN, false)); } monitor.position.set(0.3, 0, -1.9); g.add(monitor);
      g.add(sign(1.3, 0.9, 260, 180, (x, w, h) => { x.fillStyle = '#1a3a6a'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd23a'; x.font = '900 30px Oxanium'; x.textAlign = 'center'; x.fillText('HANG IN', w / 2, 70); x.fillText('THERE', w / 2, 110); x.font = '60px serif'; x.fillText('🐈', w / 2, 168); }, [-4.58, 2.4, 0.6], [0, PI / 2, 0], false));
      return g;
    };
    // ----- the vents: a long steel duct seen from the side, three fans, two grates and one tight squeeze -----
    const VFAN = [12, 33, 47], VGRATE = [20, 40], VSQ = [26, 29.5], VEND = 57;
    let fanM = null, grateM = null, fanLit = null;
    BUILD.vents = () => {
      const g = new THREE.Group(), s = shapes(), ST = 0x8a9098, ST2 = 0x6a7078;
      s.add(box(62, 0.1, 1.9), ST, [30, -0.05, 0]).add(box(62, 1.5, 0.1), (x) => (Math.floor(x / 2) % 2 ? ST : ST2), [30, 0.7, -0.95]).add(box(62, 0.1, 1.9), ST2, [30, 1.45, 0]);
      s.add(box(VSQ[1] - VSQ[0], 0.7, 1.9), 0x5a6068, [(VSQ[0] + VSQ[1]) / 2, 1.1, 0]);
      for (let x = 0; x <= 60; x += 2) s.add(box(0.06, 1.5, 0.06), 0x50555e, [x, 0.7, -0.9]);
      for (const x of VFAN) s.add(torus(0.75, 0.08, 20), 0x3a3d44, [x, 0.7, 0], [0, PI / 2, 0]);
      s.add(box(2, 0.1, 1.9), 0x111111, [VEND + 1.6, -0.06, 0]);
      g.add(s.mesh(SKIN, false));
      const f = shapes(); f.add(cyl(0.12, 0.12, 0.1, 10), 0x22252a, [0, 0, 0], [0, 0, PI / 2]); for (let k = 0; k < 4; k++) f.add(box(0.05, 0.6, 0.2), 0xb0b6bd, [0, Math.cos(k * PI / 2) * 0.36, Math.sin(k * PI / 2) * 0.36], [k * PI / 2, 0, 0.3]);
      fanM = new THREE.InstancedMesh(f.geo(), ISKIN, 3); own.push(fanM.geometry); fanM.frustumCulled = false; g.add(fanM);
      const gr = shapes(); for (let k = -3; k <= 3; k++) gr.add(box(0.06, 1.4, 0.06), 0x50545a, [0, 0.7, k * 0.26]); gr.add(box(0.06, 0.06, 1.8), 0x50545a, [0, 0.35, 0]).add(box(0.06, 0.06, 1.8), 0x50545a, [0, 1.05, 0]);
      grateM = new THREE.InstancedMesh(gr.geo(), ISKIN, 2); own.push(grateM.geometry); grateM.frustumCulled = false; g.add(grateM);
      fanLit = new THREE.InstancedMesh(keep(ball(0.09, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), 3); fanLit.frustumCulled = false; g.add(fanLit);
      return g;
    };
    // ----- the laser hall: marble, low walls, emitters, and a lot of red -----
    let beamM = null, glowM = null;
    BUILD.lasers = () => {
      const g = new THREE.Group();
      g.add(plane(28, 12, keep(new THREE.MeshStandardMaterial({ map: checker('#5d6f8e', '#46546e', [14, 6]), roughness: 0.25, metalness: 0.2 })), [0, 0, 0]));
      const s = shapes(), W = 0x4a5060;
      s.add(box(28.4, 1.0, 0.3), W, [0, 0.5, -5.9]).add(box(28.4, 1.0, 0.3), W, [0, 0.5, 5.9]).add(box(0.3, 1.0, 12), W, [-14.1, 0.5, 0]).add(box(0.3, 1.0, 12), W, [14.1, 0.5, 0]);
      for (let x = -12; x <= 12; x += 1.5) for (const z of [-5.7, 5.7]) s.add(box(0.2, 0.2, 0.2), 0x22252a, [x, 0.9, z]);
      s.add(box(0.2, 0.6, 2.2), 0xc9a64a, [13.9, 0.5, 0]).add(box(1.4, 0.04, 2.2), 0x3dff8a, [-13.3, 0.02, 0]).add(box(1.4, 0.04, 2.2), 0xffd23a, [13.3, 0.02, 0]);
      g.add(s.mesh(SKIN, false));
      beamM = new THREE.InstancedMesh(keep(box(1, 0.06, 0.06)), keep(new THREE.MeshBasicMaterial({ color: 0xff2020, fog: false })), 12);
      glowM = new THREE.InstancedMesh(keep(box(1, 0.22, 0.22)), keep(new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), 12);
      for (const m of [beamM, glowM]) { m.frustumCulled = false; m.count = 0; g.add(m); }
      g.add(sign(2.2, 0.8, 256, 96, (x, w, h) => { x.fillStyle = '#ffd23a'; x.font = '900 60px Oxanium'; x.textAlign = 'center'; x.fillText('VAULT ▶', w / 2, 70); }, [12.6, 0.06, -2.2], [-PI / 2, 0, 0]));
      return g;
    };

    // ================= the scenes =================
    const sc = {}; let si = -1, S = null, st = 0, T = 0, ending = -1;
    function pad(c) { if (!S || !S.pad) return; const ui = S.pad(c); if (ui) { ui.theme = { acc: c.R.color, bg: '#07141A' }; ctx.screen(c.seat, ui); } }
    const padAll = () => C.forEach(pad);
    function status(c, msg) { if (c._st !== msg) { c._st = msg; ctx.status(c.seat, { msg }); } }
    function go(i) {
      if (S && S.exit) S.exit();
      if (i >= SCENES.length) { finish(); return; }
      manager.visible = false; guardsM.count = 0; copsM.count = 0; flashM.count = 0; CAM.shake = 0; scene.fog = new THREE.Fog(0x000000, ...NOFOG); clearFx();
      si = i; bigT = 0; el.big.classList.remove('on'); const m = SCENES[i]; S = sc[m.id]; S.m = m; S.len = m.len * LEN; st = 0; ending = -1; tagsOn = true; CAM.wfov = 50; CAM.rate = 3; xtra(''); meter(null); xhairs(false);
      for (const c of C) { c.stun = 0; c.k = {}; c.st = ''; c.y = 0; c.vx = c.vz = 0; c.tagAt = null; c.hideTag = false; c.ch.st.squash = 0; c.ch.st.spin = 0; c.ch.st.y = 0; c.ch.st.vy = 0; c.ch.root.scale.setScalar(1); c.ch.root.rotation.set(0, 0, 0); c.ch.root.visible = true; c.ch.body.rotation.z = 0; c.lab = ''; c.labT = 0; hold(c, true); }
      VAN.roof.visible = true; VAN.root.position.set(0, 0, 0); VAN.root.rotation.set(0, 0, 0);
      setsOn(S.sets); S.enter(); prep(i); snap(); _dolly.subVectors(CAM.p, CAM.t).multiplyScalar(0.28); CAM.p.add(_dolly); CAM.p.y += 0.9; CAM.fov += 6; card(m); flash(0.45, '#000'); if (i > 0) snd('hs-sting', 'ding', 0.45);
      for (const c of C) { pad(c); status(c, `${roleOf(c.role).short} · ${String(m.no).padStart(2, '0')} ${m.name}`); }
      hud.className = 'hud-heist sc-' + m.id;
    }
    // the scene wraps up: after `delay` seconds the next one cuts in
    const wrap = (delay = 1.2) => { if (ending < 0) ending = st + delay; };
    function stepScene(dt) {
      st += dt; S.step(dt);
      if (ending < 0 && st >= S.len) { if (S.timeUp) S.timeUp(); if (ending < 0) wrap(2); }
      if (ending >= 0 && st >= ending) go(si + 1);
    }
    // stick screens
    const stick = (hint, ...buttons) => ({ kind: 'stick', hint, buttons: buttons.filter(Boolean) });
    const waitPad = (title, body = 'Watch the big screen.') => ({ kind: 'wait', title, body });

    // ---------- 1. THE PITCH: the garage. Everyone gets their job, then the crew picks a name ----------
    let crewName = 'THE CREW';
    sc.pitch = {
      sets: ['garage', 'van'],
      enter() {
        mood(0x0b0d10, 0xffe2b0, 0x302820, 0.75); lightAt(0, 0, 0, 9, 0xffd9a0, 2.4, [0.6, 10, 0.8]);
        VAN.root.position.set(-6.2, 0, -2.6); VAN.root.rotation.set(0, 0.35, 0);
        C.forEach((c, k) => { const a = PI / 2 + (k + 0.5) / n * PI * 2; c.x = Math.cos(a) * 2.7; c.z = Math.sin(a) * 2.0 + 0.2; c.face = Math.atan2(-c.x, -c.z); hold(c, false); c.called = false; c.pick = -1; c.k.opts = namesFor(rnd); });
        S.callT = test ? 0.45 : Math.min(2.3, 12 / n); S.ph = 'roles'; S.pt = 0; S.k = 0; S.order = []; S.len = 999;
        aim(V(0, 6.6, 8.6), V(0, 0.8, 0), 2); CAM.wfov = 44;
        say('THE PLAN', 'Okay. Everybody shut up. Here is the plan.', 2.6);
      },
      pad(c) {
        if (S.ph === 'name') return { kind: 'pick', title: 'Name the crew', body: 'The most picked name goes on the front page.', cols: 1, sel: c.pick >= 0 ? 'n' + c.pick : undefined, options: c.k.opts.map(i => ({ id: 'n' + i, label: NAMES[i] })) };
        const jobs = ROLES.filter(r => does(c, r.id) && r.id !== c.role);
        if (!c.called) return waitPad('THE PLAN', 'Wait for your job.');
        return { kind: 'text', title: `YOU ARE ${c.R.name}`, body: c.R.job + (jobs.length ? `\n\nNobody else can, so you also cover: ${jobs.map(r => r.short).join(', ')}.` : ''), sub: 'Your button changes every scene.' };
      },
      onPick(c, id) { if (S.ph !== 'name' || id[0] !== 'n') return; const q = +id.slice(1); if (!c.k.opts.includes(q)) return; if (c.pick < 0) S.order.push(c); c.pick = q; ctx.sfx('click', 0.6); paintNames(); },
      bot(c) { if (S.ph === 'name' && c.pick < 0 && S.pt > 0.8 + c.i * 0.3) this.onPick(c, 'n' + c.k.opts[(rnd() * 3) | 0]); return ZERO; },
      step(dt) {
        S.pt += dt;
        if (S.ph === 'roles') {
          const k = Math.floor(S.pt / S.callT);
          if (k > S.k - 1 && S.k < n) {
            const c = C[S.k++]; c.called = true; hold(c, true); tag(c, c.R.short, 3); pad(c); snd('hs-beep', 'click', 0.4);
            big(c.seat.name.toUpperCase(), c.R.name, S.callT * 0.95, 'role'); el.big.style.setProperty('--rc', c.R.color);
            say('THE PLAN', c.R.job, S.callT); const out = V(c.x, 0, c.z).normalize();
            aim(V(c.x - out.x * 2.5 + out.z * 0.5, 2.0, c.z - out.z * 2.5 - out.x * 0.5), V(c.x, 1.3, c.z), 6); CAM.wfov = 38;
          }
          if (S.k >= n && S.pt > n * S.callT + 0.3) {
            S.ph = 'name'; S.pt = 0; aim(V(0, 6.6, 8.6), V(0, 0.8, 0), 3); CAM.wfov = 44; padAll(); paintNames();
            const miss = ROLES.filter(r => !C.some(c => c.role === r.id)); if (miss.length) say('THE PLAN', `Nobody is the ${miss.map(r => r.short.toLowerCase()).join(' or the ')}. So we share.`, 3);
            else say('THE PLAN', 'Every crew needs a name. A good one.', 2.6);
            big('NAME THE CREW', 'pick on your phone', 1.6, 'gold');
          }
        } else if (S.ph === 'name') {
          if (S.order.length > n / 2) S.half ??= S.pt; // most have picked: the rest have four seconds more
          if ((C.every(c => c.pick >= 0 || (!c.seat.bot && !c.seat.on)) && S.pt > 1.2) || S.pt > (test ? 4 : Math.min(12, (S.half ?? 12) + 4))) {
            const q = topPick(S.order.map(c => c.pick)); crewName = NAMES[q >= 0 ? q : (rnd() * NAMES.length) | 0];
            S.ph = 'reveal'; S.pt = 0; xtra(''); big(crewName, 'TONIGHT WE ROB A BANK', 3, 'gold'); snd('hs-win', 'ding', 0.5); padAll(); say('THE PLAN', 'Masks on. Let\'s go.', 2.4);
          }
        } else if (S.ph === 'reveal' && S.pt > (test ? 1 : 3.2)) wrap(0);
        for (const c of C) { c.ch.st.move = S.ph === 'reveal' || (S.ph === 'roles' && c === C[S.k - 1]) ? 'cheer' : S.ph === 'name' && c.pick >= 0 ? 'dance' : 'stand'; place(c); }
        bulb.position.x = Math.sin(T * 0.9) * 0.08;
      },
      exit() { xtra(''); },
    };
    function paintNames() { xtra(`<div class="names"><h4>CREW NAMES</h4>${S.order.map(c => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>${esc(NAMES[c.pick])}</p>`).join('')}</div>`); }

    // ---------- 2. THE RIDE OVER: the van (roof off) in traffic. Wheelman steers; everyone else ducks when a cop rolls alongside ----------
    sc.ride = {
      sets: ['road', 'van'],
      enter() {
        mood(0x161d3a, 0x9ab0e8, 0x20222c, 1.15, [40, 190]); lightAt(0, 0, -4, 14, 0xc8d4ff, 1.2, [-6, 14, 6]);
        VAN.roof.visible = false; S.vx = 0; S.sp = 16; S.cars = []; S.cops = []; S.carT = 1; S.copAt = [0.22, 0.5, 0.78].map(f => f * S.len); S.copK = 0; S.warn = 0; S.ev = null;
        const drv = who('wheel'); S.seat = new Map(); let k = 1; for (const c of C) S.seat.set(c, c === drv ? 0 : k++);
        for (const c of C) hold(c, false);
        scrollRoad(0); aim(V(0, 7.5, 11), V(0, 1, -7), 3); CAM.wfov = 52;
        say(drv.seat.name, 'Everybody act normal. We are plumbers.', 2.6);
      },
      pad(c) {
        if (does(c, 'wheel')) return stick('Steer', { label: 'HONK', sub: 'move it, buddy' });
        return { kind: 'one', label: { label: 'DUCK!', sub: S.ev && S.ev.on ? 'HOLD IT! COPS!' : 'hold it when the cops roll by' } };
      },
      bot(c) {
        if (does(c, 'wheel')) {
          const vl = S.vx; let best = vl, bd = -1;
          for (const lx of [...LANES, vl]) { let d = 99; for (const car of S.cars) if (Math.abs(car.x - lx) < 2.2 && car.z < 3 && car.z > -40) d = Math.min(d, -car.z); const sc2 = d - Math.abs(lx - vl) * 0.8; if (sc2 > bd) { bd = sc2; best = lx; } }
          return { x: clamp((best - S.vx) * 0.9, -1, 1), y: 0, d0: false, p0: false };
        }
        const e = S.ev, late = c.k.late ??= rnd() < 0.12;
        return { d0: !!(e && (e.on || (e.warn && !late))) };
      },
      step(dt) {
        const drv = who('wheel'); scrollRoad(S.sp * dt);
        S.vx = clamp(S.vx + drv.I.x * 7 * dt, -4.2, 4.2); VAN.root.position.set(S.vx, 0.05 * Math.sin(T * 13), 0); VAN.root.rotation.set(0, -drv.I.x * 0.12, 0); VAN.root.updateMatrixWorld(true);
        if (drv.I.p0) { ctx.tone({ type: 'square', f0: 330, f1: 320, dur: 0.3, vol: 0.1 }); const ahead = S.cars.filter(car => Math.abs(car.x - S.vx) < 2 && car.z < 0).sort((a, b) => b.z - a.z)[0]; if (ahead) { ahead.tx = LANES.filter(l => Math.abs(l - ahead.x) > 1)[(rnd() * 2) | 0] ?? ahead.x; tag(drv, 'HONK', 1); } }
        // traffic
        S.carT -= dt; if (S.carT <= 0 && st < S.len - 4) { S.carT = 1.3 + rnd() * 1.2; const x = pick(rnd, LANES); S.cars.push({ x, tx: x, z: -130, v: 8 + rnd() * 3 }); }
        for (const car of S.cars) { car.z += (S.sp - car.v) * dt; car.x += (car.tx - car.x) * Math.min(1, dt * 2); if (!car.hit && Math.abs(car.x - S.vx) < 1.95 && Math.abs(car.z) < 4.5) { car.hit = true; car.tx = car.x + (car.x > S.vx ? 2 : -2); earn(-8000, 'FENDER BENDER'); addHeat(3); snd('hs-metal', 'thud', 0.7); CAM.shake = 0.6; spray(S.vx, 1, -2.4, 10, [0xff6a2b, 0xdddddd, 0x444444], { sp: 4, up: 4, s: 0.12 }); tag(drv, 'OOPS', 1.4); } }
        S.cars = S.cars.filter(car => car.z < 30); drawCars(trafM, S.cars);
        // cops roll up alongside
        if (!S.ev && S.copK < 3 && st >= S.copAt[S.copK]) { const lane = LANES.filter(l => Math.abs(l - S.vx) > 2.2); S.ev = { x: lane.length ? pick(rnd, lane) : (S.vx > 0 ? -3.3 : 3.3), z: 28, t: 0, on: false, warn: true, seen: new Set() }; S.copK++; big('COPS!', 'DUCK!', 1.2, 'red'); beep(660, 0.15, 0.06); padAll(); }
        if (S.ev) {
          const e = S.ev; e.t += dt; e.z = e.t < 2.2 ? lerp(28, 0.5, e.t / 2.2) : e.t < 4.6 ? 0.5 + Math.sin(e.t * 2) * 0.4 : 0.5 - (e.t - 4.6) * 14;
          const was = e.on; e.on = e.t > 2.2 && e.t < 4.6; e.warn = e.t < 2.2; if (e.on !== was) padAll();
          if (e.on) for (const c of C) if (c !== drv && !c.I.d0 && !e.seen.has(c)) { e.seen.add(c); c.s.spotted++; addHeat(5); tag(c, 'SPOTTED', 1.6); ctx.vibrate(c.seat, 150); say('COP', 'Huh. Busy night for plumbers.', 2); }
          if (e.t > 6.5) { if (!e.seen.size) earn(5000, 'NOTHING TO SEE'); S.ev = null; padAll(); }
          drawCars(copCarM, e.z > -60 ? [{ x: e.x, z: e.z }] : []); drawFlash(e.z > -60 ? [{ x: e.x - 0.3, y: 1.6, z: e.z + 0.2, c: 0 }, { x: e.x + 0.3, y: 1.6, z: e.z + 0.2, c: 1 }] : []);
        } else { drawCars(copCarM, []); drawFlash([]); }
        for (const c of C) seatInVan(c, S.seat.get(c), c !== drv && c.I.d0);
        aim(V(S.vx * 0.5, 7.5, 11), V(S.vx * 0.8, 1, -7), 3);
      },
      timeUp() { earn(10000, 'ARRIVED', who('wheel')); say(who('wheel').seat.name, 'We are here. Nobody look suspicious.', 2); wrap(1.4); },
      exit() { drawFlash([]); },
    };

    // ---------- 3. ACT NATURAL: the lobby, seen from the side. Get to the STAFF ONLY door while the guard isn't looking ----------
    const GUARD = { x: 0.4, z: -2.3 };
    sc.lobby = {
      sets: ['lobby'],
      enter() {
        mood(0x161410, 0xfff2d8, 0x5a5040, 1.15); lightAt(0, 0, 0, 13, 0xfff4e0, 1.8, [-4, 14, 8]); lobbyFront.visible = false; lobbyBack.visible = true;
        S.g = { st: 'read', t: 3.2, face: 0, sweep: 0, at: null }; S.cd = { faint: 0, coffee: 0 };
        C.forEach((c, k) => { c.x = -10.6 + (k % 3) * 0.7; c.z = 0.6 + (k % 4) * 0.9; c.face = PI / 2; c.st = 'out'; c.k.cool = 0; c.k.back = 0; c.k.clean = true; });
        this.cam(9); CAM.wfov = 46; cone1.visible = false;
        say('THE GUARD', '...', 1.4);
      },
      cam(k) { const o = C.filter(c => c.st !== 'in'), x = o.length ? clamp(o.reduce((a, c) => a + c.x, 0) / o.length * 0.62 + 0.6, -4.2, 4.6) : 4.6; aim(V(x, 5.7, 12), V(x, 1.35, -0.6), k); }, // with the crew, and never past a wall
      pad(c) {
        if (c.st === 'in') return waitPad('YOU\'RE IN', 'Behind the STAFF ONLY door. Nice.');
        const b2 = does(c, 'decoy') ? { label: 'FAKE FAINT', sub: S.cd.faint > st ? 'catching your breath…' : 'he comes running' } : does(c, 'inside') ? { label: 'COFFEE?', sub: S.cd.coffee > st ? 'still brewing…' : 'hand him a cup' } : null;
        return stick('Walk ▶ to the STAFF ONLY door', { label: 'TIPTOE', sub: 'hold: slow and quiet' }, b2);
      },
      bot(c) {
        if (c.st !== 'out') return ZERO; const g = S.g, danger = g.st === 'look' || g.st === 'tell', inside = does(c, 'inside');
        const out = C.filter(o => o.st === 'out' && !does(o, 'inside') && o !== c && o.x < 8);
        if (does(c, 'decoy') && danger && S.cd.faint <= st && out.length >= 1 && g.st === 'tell') return { ...toward(c, c.x, c.z), p1: true, d1: true };
        if (inside && danger && S.cd.coffee <= st && out.length >= 2 && g.st === 'tell') return { x: 0, y: 0, p1: true, d1: true };
        const m = toward(c, 11.5, 1.6, 0.1), wait = danger && !inside && (c.k.brave ??= rnd()) > 0.15;
        return wait ? { x: m.x * 0.25, y: m.y * 0.25, d0: true } : { ...m };
      },
      step(dt) {
        const g = S.g; g.t -= dt; this.cam(2.2); if (gTag) { const p = toScreen(g.x ?? GUARD.x, 2.5, g.z ?? GUARD.z); gTag.style.left = p.x + 'px'; gTag.style.top = p.y + 'px'; }
        // the guard: reads, looks up (a tell), looks around, back to reading. Or runs to a fainting customer, or drinks his coffee
        if (g.t <= 0) {
          if (g.st === 'read') { g.st = 'tell'; g.t = test ? 0.5 : 0.85; tag0('?'); }
          else if (g.st === 'tell') { g.st = 'look'; g.t = (test ? 1 : 2) + rnd() * 1.4; g.sweep = rnd() * 6; say('THE GUARD', pick(rnd, ['Hm.', 'Who is there?', 'I heard that.', 'Bank closes at midnight, folks.', '...']), 1.4); }
          else { g.st = 'read'; g.t = (test ? 1.2 : 2.4) + rnd() * 2.6; g.at = null; tag0(''); }
        }
        if (g.st === 'faint') { const d = Math.hypot(g.at.x - g.x, g.at.z - g.z); if (d > 1) { g.x += (g.at.x - g.x) / d * 3.4 * dt; g.z += (g.at.z - g.z) / d * 3.4 * dt; } g.face = Math.atan2(g.at.x - g.x, g.at.z - g.z); }
        else { g.x = lerp(g.x ?? GUARD.x, GUARD.x, Math.min(1, dt * 2)); g.z = lerp(g.z ?? GUARD.z, GUARD.z, Math.min(1, dt * 2)); g.face = g.st === 'look' ? Math.sin(T * 1.3 + g.sweep) * 0.9 : g.st === 'tell' ? 0 : 0; }
        const looking = g.st === 'look';
        cone1.visible = looking || g.st === 'tell'; cone1.material.opacity = looking ? 0.24 : 0.08; cone1.position.set(g.x, 0.03, g.z); cone1.rotation.z = g.face - PI / 2 + PI; cone1.scale.setScalar(looking ? 12 : 6); cone1.rotation.set(-PI / 2, 0, g.face + PI / 2);
        drawPeople(guardsM, [{ x: g.x, z: g.z, face: g.face, tilt: g.st === 'read' || g.st === 'coffee' ? 0.28 : 0 }]);
        for (const c of C) {
          if (c.st === 'in') { c.ch.root.visible = false; continue; }
          const ins = does(c, 'inside'); let sp;
          if (c.k.back > 0) { c.k.back -= dt; c.x = Math.max(-11, c.x - 9 * dt); c.ch.st.move = 'run'; c.face = -PI / 2; sp = 0; }
          else if (c.k.faint > st) { sp = 0; c.ch.st.move = 'sit'; }
          else { sp = walk(c, dt, c.I.d0 ? 1.0 : 3.3, [-11.2, 11.4, -0.1, 4.2]); c.ch.st.move = sp > 0.3 ? 'run' : 'stand'; c.ch.st.rate = c.I.d0 ? 5 : 11; }
          if (does(c, 'decoy') && c.I.p1 && S.cd.faint <= st && c.k.back <= 0) { S.cd.faint = st + (test ? 5 : 12); c.k.faint = st + 4.2; g.st = 'faint'; g.t = 4.2; g.at = { x: c.x, z: c.z - 0.9 }; say(c.seat.name, pick(rnd, ['Oh no. My heart. My whole heart.', 'I have the vapors!', 'Tell my mom... I said hi...']), 2.4); tag(c, 'FAINTED', 2); pad(c); snd('hs-thud', 'thud', 0.5); }
          if (ins && c.I.p1 && S.cd.coffee <= st && g.st !== 'faint') { S.cd.coffee = st + (test ? 5 : 12); g.st = 'coffee'; g.t = 3.6; say(c.seat.name, 'Coffee, Carl? Extra sugar. Like you like it.', 2.2); tag(c, '☕', 2); pad(c); }
          if (looking && !ins && sp > 1.35 && c.k.cool <= st && c.k.back <= 0) { c.k.cool = st + 1.5; c.k.back = 0.45; c.k.clean = false; c.s.spotted++; addHeat(5); tag(c, 'SIR?!', 1.5); ctx.vibrate(c.seat, 150); say('THE GUARD', pick(rnd, ['Sir. The line starts back there.', 'No running in the bank.', 'Where do you think you\'re going?']), 1.8); }
          if (c.x > 10.6 && c.z > 0.2 && c.z < 2.6) { c.st = 'in'; earn(c.k.clean ? 12000 : 8000, c.k.clean ? 'CLEAN ENTRY' : 'SLIPPED IN', c); snd('hs-door', 'click', 0.5); pad(c); }
          place(c);
        }
        if (C.every(c => c.st === 'in')) wrap(0.8);
      },
      timeUp() { const late = C.filter(c => c.st !== 'in'); if (late.length) { addHeat(3 * late.length); say('THE GUARD', 'Fine. Go. Whatever. I get paid either way.', 2.4); } wrap(1.6); },
      exit() { cone1.visible = false; tag0(''); },
    };
    let gTag = null; function tag0(t) { if (!gTag) { gTag = document.createElement('div'); gTag.className = 'gq'; hud.appendChild(gTag); } gTag.textContent = t; gTag.classList.toggle('on', !!t); }

    // ---------- 4. THE CODE: the manager's office. The inside man reads the sticky note off the screen, the hacker types,
    // everybody else keeps the manager talking so he doesn't turn round ----------
    const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    const TALK = ['Nice fern. Is it real?', 'So... how about that weather.', 'Is that a real tie?', 'Do you do loans? For... a boat?', 'Big fan of your work, sir.', 'Who is your favorite bank? Besides this one.', 'Can I see your stapler?', 'Have you tried yoga?'];
    sc.code = {
      sets: ['office'],
      enter() {
        mood(0x10141a, 0xfff6e0, 0x40403a, 1.1); lightAt(0, 0, -1, 7, 0xfff0d8, 1.8, [-3, 10, 6]);
        manager.visible = true; manager.position.set(0, -0.15, -2.6); manager.rotation.set(0, 0, 0);
        S.codes = [makeCode(rnd, 4), makeCode(rnd, 5)]; S.names = ['STAFF DOOR', 'ALARM PANEL']; S.round = 0; S.typed = ''; S.sus = 15; S.glare = 0; S.botT = 1.6; S.talkT = 0; S.done = false;
        const hk = who('hacker'), ins = who('inside'); let k = 0;
        for (const c of C) {
          if (c === hk) { c.x = 3.9; c.z = 0.9; c.face = PI / 2; }
          else if (c === ins) { c.x = 1.45; c.z = -2.35; c.face = -2.4; }
          else { c.x = -2.6 + (k % 4) * 1.2; c.z = 0.5 + (k >> 2) * 1.1; c.face = PI; k++; }
        }
        aim(V(-3.2, 4.7, 6.8), V(0.6, 1.1, -1), 3); CAM.wfov = 48;
        say('THE MANAGER', 'Mm-hm. Yes, Linda. No, Linda. I am in a MEETING, Linda.', 3); paintKeys();
      },
      pad(c) {
        if (S.done) return waitPad('WE\'RE IN', 'Watch the big screen.');
        const code = S.codes[S.round], hk = does(c, 'hacker'), ins = does(c, 'inside');
        if (hk) return { kind: 'pick', title: S.names[S.round] + ' KEYPAD', body: (ins ? `The note says ${code.split('').join(' ')}. ` : 'The inside man reads you the code. ') + `Typed: ${S.typed.padEnd(code.length, '_').split('').join(' ')}`, cols: 3, keep: true, options: KEYS.map(k => ({ id: 'd' + k, label: k })) };
        if (ins) return { kind: 'text', title: 'THE STICKY NOTE', body: `${S.names[S.round]}:\n\n${code.split('').join('  ')}\n\nRead it out loud to ${who('hacker').seat.name}.` };
        return { kind: 'one', label: { label: 'SMALL TALK', sub: 'mash it: keep him busy' } };
      },
      onPick(c, id) {
        if (S.done || !does(c, 'hacker') || id[0] !== 'd') return;
        const code = S.codes[S.round], d = id.slice(1);
        if (d === code[S.typed.length]) { S.typed += d; beep(1200 + S.typed.length * 80, 0.06, 0.05); }
        else { S.typed = ''; c.s.wrong++; S.sus = Math.min(100, S.sus + 16); beep(180, 0.25, 0.07, 'sawtooth'); tag(c, 'WRONG', 1.2); big('WRONG CODE', 'start again', 0.9, 'red'); }
        if (S.typed === code) {
          earn(st < S.len * 0.5 ? 20000 : 14000, S.names[S.round] + ' OPEN', c); snd('hs-door', 'ding', 0.6); big(S.names[S.round], 'OPEN', 1.2, 'gold');
          S.round++; S.typed = ''; if (S.round >= S.codes.length) { S.done = true; say(who('inside').seat.name, 'Door\'s open. Alarm\'s off. Let\'s go.', 2); wrap(1.8); }
          else say(who('inside').seat.name, 'One more. The alarm panel.', 2);
        }
        paintKeys(); padAll();
      },
      bot(c) {
        if (does(c, 'hacker')) {
          if (!S.done) { S.botT -= 1 / 60; if (S.botT <= 0) { S.botT = (test ? 0.35 : 0.8) + rnd() * 0.5; const code = S.codes[S.round], d = rnd() < 0.07 ? String((+code[S.typed.length] + 3) % 10) : code[S.typed.length]; this.onPick(c, 'd' + d); } }
          return ZERO;
        }
        return { p0: rnd() < 0.14 };
      },
      step(dt) {
        if (!S.done) S.sus = Math.min(100, S.sus + (test ? 3 : 6.5) * dt);
        for (const c of C) if (!does(c, 'hacker') && !does(c, 'inside') && c.I.p0) { S.sus = Math.max(0, S.sus - 2.4); c.ch.st.squash = 0.5; if (T > S.talkT) { S.talkT = T + 1.6; say(c.seat.name, pick(rnd, TALK), 1.5); } }
        if (S.sus >= 100 && S.glare <= 0) { S.glare = 2.2; S.sus = 40; S.typed = ''; addHeat(10); const hk = who('hacker'); hk.s.spotted++; tag(hk, 'BUSTED', 1.6); say('THE MANAGER', 'Hey! What are you doing with my door?!', 2); big('HE TURNED AROUND', '', 1, 'red'); paintKeys(); padAll(); }
        S.glare -= dt;
        manager.rotation.y = S.glare > 0 ? 1.0 : Math.sin(T * 0.7) * 0.15; manager.position.y = -0.15 + Math.abs(Math.sin(T * 1.4)) * 0.02;
        meter('MANAGER', S.sus / 100, { cls: 'sus', val: S.sus > 75 ? 'SUSPICIOUS' : S.sus > 45 ? 'HMM' : 'BORED' });
        for (const c of C) { c.ch.st.move = does(c, 'hacker') ? 'tug' : does(c, 'inside') ? 'stand' : c.ch.st.squash > 0.1 ? 'dance' : 'stand'; place(c); }
      },
      timeUp() { if (!S.done) { S.done = true; addHeat(8); say(who('inside').seat.name, 'Forget it. I propped the door open with the fern.', 2.4); } wrap(1.6); },
      exit() { manager.visible = false; meter(null); },
    };
    function paintKeys() { const code = S.codes[S.round]; xtra(code && !S.done ? `<div class="kp"><i>${esc(S.names[S.round])}</i><b>${code.split('').map((_, k) => k < S.typed.length ? '●' : '_').join(' ')}</b></div>` : ''); }

    // ---------- 5. THE VENTS: a side view of a long duct. Crawl right, wait for the fans to slow, kick the grates,
    // and get the bag man through the tight bit ----------
    sc.vents = {
      sets: ['vents'],
      enter() {
        mood(0x050607, 0xd8e6ff, 0x30343a, 1.45); lightAt(20, 0, 0, 40, 0xd0dcff, 1.9, [-4, 12, 9]);
        S.grate = VGRATE.map(() => 1); S.stuck = null; S.push = 0; S.stuckDone = false; S.fanPh = VFAN.map((_, k) => k * 1.3);
        C.forEach((c, k) => { c.x = 1.2 - k * 0.9; c.z = (k % 2 ? 0.35 : -0.35); c.st = 'crawl'; c.k.clean = true; hold(c, false); });
        aim(V(4, 1.6, 5.4), V(4, 0.5, 0), 3); CAM.wfov = 44;
        say(who('muscle').seat.name, 'Who designed these? A cat?', 2.2);
      },
      fast(k, t = st) { const p = ((t + S.fanPh[k]) % 4.4); return p < 2.6; },
      pad(c) {
        if (c.st === 'out') return waitPad('THROUGH', 'You dropped into the vault hall.');
        if (S.stuck === c) return stick('You are STUCK', { label: 'WIGGLE', sub: 'mash it' });
        const g = VGRATE.findIndex((x, k) => S.grate[k] > 0 && Math.abs(c.x - x) < 1.4);
        if (g >= 0) return stick('Crawl ▶', { label: 'KICK', sub: does(c, 'muscle') ? 'you are the muscle' : 'kick it till it breaks' });
        if (S.stuck && c.x < S.stuck.x && S.stuck.x - c.x < 2.6) return stick('Crawl ▶', { label: 'PUSH', sub: 'shove the bag man' });
        return stick('Crawl ▶', { label: 'CRAWL', sub: 'just crawl' });
      },
      bot(c) {
        if (S.stuck === c) return { p0: rnd() < 0.3, d0: true };
        if (S.stuck && c.x < S.stuck.x && S.stuck.x - c.x < 2.6) return { x: 0.5, p0: rnd() < 0.3, d0: true };
        const g = VGRATE.findIndex((x, k) => S.grate[k] > 0 && Math.abs(c.x - x) < 1.4); if (g >= 0) return { x: 0.4, p0: rnd() < 0.25, d0: true };
        for (let k = 0; k < VFAN.length; k++) { const d = VFAN[k] - c.x; if (d > 0 && d < 1.6 && (this.fast(k) || this.fast(k, st + 0.8))) return { x: 0 }; }
        return { x: 1 };
      },
      step(dt) {
        // the fans: blades fast (red) or slow (green)
        VFAN.forEach((x, k) => { const f = this.fast(k); S['a' + k] = (S['a' + k] || 0) + dt * (f ? 26 : 2.2); _o.position.set(x, 0.7, 0); _o.rotation.set(S['a' + k], 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); fanM.setMatrixAt(k, _o.matrix); _o.position.set(x, 1.32, 0.6); _o.updateMatrix(); fanLit.setMatrixAt(k, _o.matrix); fanLit.setColorAt(k, _c.set(f ? 0xff2a2a : 0x3dff8a)); });
        fanM.instanceMatrix.needsUpdate = true; fanLit.instanceMatrix.needsUpdate = true; fanLit.instanceColor.needsUpdate = true;
        let gk = 0; VGRATE.forEach((x, k) => { if (S.grate[k] <= 0) return; _o.position.set(x, 0, 0); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); grateM.setMatrixAt(gk++, _o.matrix); }); grateM.count = gk; grateM.instanceMatrix.needsUpdate = true;
        const bag = who('bagman');
        for (const c of C) {
          if (c.st === 'out') { c.ch.root.visible = false; continue; }
          let lim = VEND + 2;
          VGRATE.forEach((x, k) => { if (S.grate[k] > 0 && c.x < x) lim = Math.min(lim, x - 0.5); });
          if (S.stuck && S.stuck !== c && c.x < S.stuck.x) lim = Math.min(lim, S.stuck.x - 0.7);
          if (c.stun > 0) { c.stun -= dt; c.x -= 4 * dt * (c.stun > 0.4 ? 1 : 0); }
          else if (S.stuck !== c) { const v = c.I.x * 2.6; c.x = clamp(c.x + v * dt, -8, lim); c.ch.st.move = Math.abs(v) > 0.2 ? 'run' : 'stand'; c.ch.st.rate = 9; }
          // a kick at a grate, a shove for the bag man
          if (c.I.p0) {
            const g = VGRATE.findIndex((x, k) => S.grate[k] > 0 && Math.abs(c.x - x) < 1.4);
            if (g >= 0) { S.grate[g] -= does(c, 'muscle') ? 0.5 : 0.13; snd('hs-metal', 'thud', 0.4); CAM.shake = 0.25; c.ch.st.squash = 0.6; if (S.grate[g] <= 0) { spray(VGRATE[g], 0.7, 0, 12, [0x50545a, 0x8a9098], { sp: 4, up: 3, s: 0.1 }); big('GRATE DOWN', '', 0.8, 'gold'); earn(4000, 'GRATE', c); padAll(); } }
            else if (S.stuck === c) S.push += 4;
            else if (S.stuck && c.x < S.stuck.x && S.stuck.x - c.x < 2.6) { S.push += 8; c.ch.st.squash = 0.6; }
          }
          // the fans
          VFAN.forEach((x, k) => { if (Math.abs(c.x - x) < 0.55 && this.fast(k) && c.stun <= 0) { c.stun = 0.9; c.s.fan = 1; c.k.clean = false; addHeat(2); tag(c, 'FAN TO THE FACE', 1.4); snd('hs-punch', 'thud', 0.6); CAM.shake = 0.3; spray(c.x, 0.7, c.z, 6, [0xdddddd, 0x888888], { sp: 3, up: 2, s: 0.06 }); } });
          // the tight bit: the bag man (and his bag) don't fit
          if (c === bag && !S.stuckDone && !S.stuck && c.x > VSQ[0] - 0.4) { S.stuck = c; c.s.stuck = 1; c.x = VSQ[0] - 0.4; tag(c, 'STUCK', 3); say(c.seat.name, 'I\'m stuck. I am SO stuck. Push me!', 2.4); big('THE BAG MAN IS STUCK', 'push him through!', 1.6, 'red'); padAll(); }
          if (S.stuck === c && S.push >= 100) { S.stuck = null; S.stuckDone = true; c.x = VSQ[1] + 0.3; c.ch.st.squash = 1; snd('hs-thud', 'thud', 0.7); say(c.seat.name, 'POP!', 1.2); padAll(); }
          if (c.x >= VEND) { c.st = 'out'; earn(c.k.clean ? 9000 : 5000, c.k.clean ? 'CLEAN CRAWL' : 'THROUGH', c); snd('hs-thud', 'thud', 0.4); pad(c); }
          if (S.stuck === c) c.ch.st.move = 'panic';
          const r = c.ch.root, sq = S.stuck === c ? 1.15 + Math.sin(T * 20) * 0.04 : 1; r.position.set(c.x, 0.3, c.z); r.rotation.set(1.35, PI / 2, 0, 'YXZ'); r.scale.set(0.78 * sq, 0.78, 0.78 * sq);
          c.tagAt = { x: c.x, y: 1.25, z: c.z };
          if (c.k.pad !== this.pad(c).buttons?.[0]?.label) { c.k.pad = this.pad(c).buttons?.[0]?.label; pad(c); }
        }
        const live = C.filter(c => c.st !== 'out'), mx = live.length ? live.reduce((a, c) => a + c.x, 0) / live.length : VEND;
        aim(V(clamp(mx + 1.5, 4, 56), 1.6, 5.4), V(clamp(mx + 1.5, 4, 56), 0.5, 0), 2.5);
        if (!live.length) wrap(0.8);
      },
      timeUp() { const left = C.filter(c => c.st !== 'out'); if (left.length) { addHeat(2 * left.length); say('', 'They make it through. Eventually. Covered in dust.', 2.2); } wrap(1.4); },
      exit() { for (const c of C) c.ch.root.rotation.order = 'XYZ'; },
    };

    // ---------- 6. THE LASER HALL: top down. Sweeping beams, a spinning beam, blinking beams. The hacker can cut the power ----------
    const HALL = [-13.4, 13.4, -5.3, 5.3];
    function beamsAt(t, off) {
      const out = []; if (off) return out;
      [[-5, 1.2], [-1.2, 5], [-5, 1.2]].forEach(([z0, z1], k) => { const x = -7.5 + 2.4 * Math.sin(t * 1.05 + k * 2.1); out.push([x, z0, x, z1]); });
      const a = t * 0.85, cx = 0, dx = Math.cos(a) * 5.6, dz = Math.sin(a) * 5.6, cl = z => clamp(z, -5.4, 5.4); { const k1 = Math.abs(dz) > 5.4 ? 5.4 / Math.abs(dz) : 1; out.push([cx - dx * k1, cl(-dz * k1), cx + dx * k1, cl(dz * k1)]); }
      [5, 7, 9].forEach((x, k) => { const p = (t + k * 0.87) % 2.6; if (p < 1.4) out.push([x, -5.4, x, 5.4]); else if (p > 2.25 && Math.sin(t * 60) > 0) out.push([x, -5.4, x, 5.4, 'warn']); });
      return out;
    }
    sc.lasers = {
      sets: ['lasers'],
      enter() {
        mood(0x0c1222, 0xb4c4ec, 0x20222c, 1.35); lightAt(0, 0, 0, 16, 0xd8e0ff, 1.3, [-5, 18, 6]);
        S.off = 0; S.cd = 0; S.beams = [];
        C.forEach((c, k) => { c.x = -12.6 + (k % 2) * 0.7; c.z = -3 + k * (6 / Math.max(1, n - 1)); c.st = 'go'; c.k.clean = true; c.k.dash = 0; c.k.dashT = 0; c.k.inv = 0; c.face = PI / 2; });
        aim(V(-6, 15, 9.5), V(-6, 0, 0.3), 3); CAM.wfov = 48;
        say(who('hacker').seat.name, 'Lasers. Real ones. Don\'t touch the red.', 2.4);
      },
      pad(c) {
        if (c.st === 'in') return waitPad('ACROSS', 'You made it to the vault.');
        return stick('Cross the hall ▶', { label: 'DASH', sub: 'a quick burst' }, does(c, 'hacker') ? { label: 'CUT POWER', sub: S.cd > st ? 'recharging…' : 'lasers off for 2 s' } : null);
      },
      bot(c) {
        if (c.st !== 'go') return ZERO;
        if (does(c, 'hacker') && S.cd <= st && S.off <= 0) { const stuck = C.filter(o => o.st === 'go' && o.k.wait > 0.8).length; if (stuck >= Math.min(2, n)) return { p1: true, d1: true }; }
        const fut = beamsAt(st + 0.35, S.off > 0.35), now = S.beams, best = { s: -1e9, x: 0, y: 0 };
        for (const [dx, dz] of [[1, 0], [0.7, 0.7], [0.7, -0.7], [0, 1], [0, -1], [0, 0], [-1, 0]]) {
          const nx = c.x + dx * 1.1, nz = clamp(c.z + dz * 1.1, -5, 5); let clr = 9; for (const b of [...fut, ...now]) if (!b[4]) clr = Math.min(clr, segD(nx, nz, b[0], b[1], b[2], b[3]));
          const s = (clr > 0.75 ? 0 : -50 + clr * 20) + dx * 3 - Math.abs(nz) * 0.15; if (s > best.s) { best.s = s; best.x = dx; best.y = -dz; }
        }
        c.k.wait = best.x <= 0 ? (c.k.wait || 0) + 1 / 60 : 0;
        return { x: best.x, y: best.y };
      },
      step(dt) {
        const hk = who('hacker');
        if (hk.I.p1 && S.cd <= st && hk.st === 'go') { S.cd = st + (test ? 4 : 9); S.off = 2.2; big('POWER CUT', '2 seconds. GO!', 1.2, 'gold'); beep(220, 0.3, 0.06, 'sawtooth'); tag(hk, 'CLICK', 1.2); pad(hk); }
        S.off -= dt; S.beams = beamsAt(st, S.off > 0 && !(S.off < 0.4 && Math.sin(T * 50) > 0));
        let k = 0; for (const b of S.beams) { const [x0, z0, x1, z1, w] = b, L = Math.hypot(x1 - x0, z1 - z0); for (const m of [beamM, glowM]) { _o.position.set((x0 + x1) / 2, 0.9, (z0 + z1) / 2); _o.rotation.set(0, -Math.atan2(z1 - z0, x1 - x0), 0); _o.scale.set(L, w ? 0.4 : 1, w ? 0.4 : 1); _o.updateMatrix(); m.setMatrixAt(k, _o.matrix); } k++; }
        beamM.count = glowM.count = k; beamM.instanceMatrix.needsUpdate = glowM.instanceMatrix.needsUpdate = true;
        for (const c of C) {
          if (c.st === 'in') { c.ch.root.visible = false; continue; }
          if (c.stun > 0) { c.stun -= dt; c.x = Math.max(HALL[0], c.x - 2 * dt); c.ch.st.move = 'panic'; }
          else {
            if (c.I.p0 && c.k.dash <= st) { c.k.dash = st + 1.4; c.k.dashT = 0.25; tag(c, 'DASH', 0.6); }
            c.k.dashT -= dt; walk(c, dt, c.k.dashT > 0 ? 8.5 : 3.1, HALL); c.ch.st.move = Math.hypot(c.vx, c.vz) > 0.3 ? 'run' : 'stand';
          }
          c.k.inv -= dt;
          if (c.k.inv <= 0) for (const b of S.beams) if (!b[4] && segD(c.x, c.z, b[0], b[1], b[2], b[3]) < 0.3) { c.stun = 0.9; c.k.inv = 1.6; c.k.clean = false; c.s.zaps++; addHeat(4); tag(c, 'ZAP!', 1.2); snd('hs-zap', 'thud', 0.6); flash(0.25, '#ff2020'); ctx.vibrate(c.seat, 200); spray(c.x, 1, c.z, 8, [0xff3030, 0xffd23a], { sp: 4, up: 3, s: 0.06, life: 0.6 }); break; }
          if (c.x > 12.6) { c.st = 'in'; earn(c.k.clean ? 10000 : 6000, c.k.clean ? 'NOT A SCRATCH' : 'ACROSS', c); pad(c); snd('hs-beep', 'click', 0.4); }
          place(c);
        }
        { const go = C.filter(c => c.st === 'go'), mx = go.length ? go.reduce((a, c) => a + c.x, 0) / go.length : 10, cx = clamp(mx + 3, -6, 6); aim(V(cx, 12.6, 8.6), V(cx, 0, 0.1), 2); }
        if (C.every(c => c.st === 'in')) wrap(0.8);
      },
      timeUp() { const left = C.filter(c => c.st !== 'in'); if (left.length) { addHeat(3 * left.length); say(who('hacker').seat.name, 'I pulled the whole breaker. Go go go.', 2); } wrap(1.4); },
      exit() { beamM.count = glowM.count = 0; },
    };

    // ----- the vault: a steel wall with the round door (hinged on its right), and the room behind it: shelves of cash, gold, deposit boxes -----
    let doorPiv = null, drillRig = null, lootM = null, goldM = null, boxM = null, cartBags = null;
    const CART = { x: 3.8, z: 3.2 };
    BUILD.vault = () => {
      const g = new THREE.Group(), s = shapes(), STL = 0x8a9098, DK = 0x4a5058, FL = 0x7a828e;
      s.add(box(10.4, 6, 0.6), STL, [-6.8, 3, 0]).add(box(10.4, 6, 0.6), STL, [6.8, 3, 0]).add(box(3.2, 1.8, 0.6), STL, [0, 5.1, 0]).add(box(3.2, 0.6, 0.6), STL, [0, 0.3, 0]);
      s.add(torus(2.5, 0.22, 32), DK, [0, 2.4, 0.32]); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; s.add(cyl(0.12, 0.12, 0.2, 8), 0xc9a64a, [Math.cos(a) * 2.5, 2.4 + Math.sin(a) * 2.5, 0.5], [PI / 2, 0, 0]); }
      s.add(box(0.9, 1.2, 0.2), 0x2a2d33, [-3.6, 1.6, 0.4]).add(box(0.6, 0.3, 0.05), 0x3dff8a, [-3.6, 1.85, 0.52]);
      s.add(box(24, 0.1, 12), FL, [0, -0.05, 6]).add(box(12.6, 0.1, 12.4), 0x6e5a4a, [0, -0.05, -6.2]);
      s.add(box(0.3, 3.2, 12.2), DK, [-6.3, 1.6, -6.1]).add(box(0.3, 3.2, 12.2), DK, [6.3, 1.6, -6.1]).add(box(12.6, 3.2, 0.3), DK, [0, 1.6, -12.3]);
      for (const x of [-5.6, 5.6]) for (const y of [0.5, 1.2]) s.add(box(0.9, 0.06, 10), 0x6a5a3a, [x, y, -6.2]);
      s.add(box(3, 0.3, 1.6), 0x6a5a3a, [0, 0.15, -5.8]);
      for (let k = 0; k < 6; k++) s.add(box(1.3, 1.3, 0.2), 0x9aa0a8, [-3.75 + k * 1.5, 1.6, -12.05]);
      s.add(box(1.6, 0.8, 1.1), 0x3a3d44, [CART.x, 0.7, CART.z]).add(box(1.7, 0.06, 1.2), 0x6a6d72, [CART.x, 1.1, CART.z]); for (const x of [-0.6, 0.6]) for (const z of [-0.4, 0.4]) s.add(cyl(0.14, 0.14, 0.1, 10), 0x111111, [CART.x + x, 0.14, CART.z + z], [0, 0, PI / 2]);
      g.add(s.mesh(SKIN, true));
      doorPiv = new THREE.Group(); doorPiv.position.set(2.45, 2.4, 0.35); g.add(doorPiv);
      { const d = shapes(); d.add(cyl(2.38, 2.38, 0.7, 40), 0xa8aeb6, [-2.45, 0, 0], [PI / 2, 0, 0]).add(cyl(1.9, 1.9, 0.74, 40), 0x8a9098, [-2.45, 0, 0], [PI / 2, 0, 0]);
        d.add(torus(0.8, 0.07, 24), 0x3a3d44, [-2.45, 0, 0.5]); for (let k = 0; k < 3; k++) d.add(box(1.7, 0.1, 0.1), 0x3a3d44, [-2.45, 0, 0.5], [0, 0, k * PI / 3]);
        for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; d.add(cyl(0.16, 0.16, 0.9, 10), 0xd0d4da, [-2.45 + Math.cos(a) * 2.38, Math.sin(a) * 2.38, 0], [0, 0, a]); }
        d.add(box(0.4, 1.2, 0.5), 0x3a3d44, [0, 0, 0]); doorPiv.add(d.mesh(SKIN, true)); }
      drillRig = new THREE.Group(); { const r = shapes(); for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; r.add(cyl(0.04, 0.04, 2.0, 6), 0x2a2d33, [Math.cos(a) * 0.4, 0.95, 1.4 + Math.sin(a) * 0.4], [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]); }
        r.add(box(0.5, 0.5, 1.1), 0x3a7bd5, [0, 2.2, 1.1]).add(cyl(0.12, 0.12, 0.3, 10), 0x222222, [0, 2.2, 0.45], [PI / 2, 0, 0]); drillRig.add(r.mesh(SKIN, true)); }
      const bit = new THREE.Mesh(keep(cone(0.08, 0.6, 8)), keep(new THREE.MeshStandardMaterial({ color: 0xd0d4da, metalness: 0.8, roughness: 0.3 }))); bit.rotation.x = -PI / 2; bit.position.set(0, 2.2, 0.15); drillRig.add(bit); drillRig.userData.bit = bit; g.add(drillRig);
      const ls = shapes(); ls.add(box(0.5, 0.26, 0.3), 0x57d26b).add(box(0.12, 0.27, 0.31), 0xe8e2cc); lootM = new THREE.InstancedMesh(ls.geo(), ISKIN, 32); own.push(lootM.geometry);
      const gs = shapes(); gs.add(box(0.5, 0.18, 0.24), 0xffcf3a); goldM = new THREE.InstancedMesh(gs.geo(), ISKIN, 8); own.push(goldM.geometry);
      const bs = shapes(); bs.add(box(1.2, 1.2, 0.12), 0xc8cdd4).add(cyl(0.08, 0.08, 0.08, 8), 0x3a3d44, [0.4, 0, 0.08], [PI / 2, 0, 0]); boxM = new THREE.InstancedMesh(bs.geo(), ISKIN, 6); own.push(boxM.geometry);
      const cb = shapes(); cb.add(ball(0.3, 10, 8), 0x2a2a2a, [0, 0, 0], [0, 0, 0], [1, 0.75, 0.8]).add(box(0.24, 0.1, 0.02), 0x3dff8a, [0, 0.05, 0.24]); cartBags = new THREE.InstancedMesh(cb.geo(), ISKIN, 30); own.push(cartBags.geometry);
      for (const m of [lootM, goldM, boxM, cartBags]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; g.add(m); }
      return g;
    };
    function drawCart(k) { k = Math.min(30, k); for (let i = 0; i < k; i++) { _o.position.set(CART.x - 0.5 + (i % 3) * 0.5, 1.3 + Math.floor(i / 9) * 0.32, CART.z - 0.3 + (Math.floor(i / 3) % 3) * 0.3); _o.rotation.set(0, i * 1.3, 0); _o.scale.setScalar(0.9); _o.updateMatrix(); cartBags.setMatrixAt(i, _o.matrix); } cartBags.count = k; cartBags.instanceMatrix.needsUpdate = true; }
    let inCart = 0;

    // ---------- 7. THE VAULT DOOR: the driller keeps the drill in the green, the hacker cracks the time lock, everyone else keeps the bit cool ----------
    sc.door = {
      sets: ['vault'],
      enter() {
        mood(0x0a0c10, 0xe0e8ff, 0x24262c, 0.9); lightAt(0, 2, 2, 10, 0xffffff, 2.0, [-5, 9, 10]);
        doorPiv.rotation.y = 0; drillRig.visible = true; lootM.count = goldM.count = boxM.count = 0; drawCart(0);
        S.temp = 30; S.prog = 0; S.jam = 0; S.tumb = 0; S.dial = 0; S.dv = 1.7; S.open = -1; S.missCd = 0;
        const dr = who('driller'), hk = who('hacker'); let k = 0;
        for (const c of C) { if (c === dr) { c.x = 0.95; c.z = 1.9; c.face = PI + 0.4; } else if (c === hk) { c.x = -3.6; c.z = 1.1; c.face = PI; } else { const sp = [[-5.6, 2.2], [3.2, 2.6], [-4.8, 3.4], [4.4, 3.0], [5.6, 2.2], [-6.2, 3.0], [2.4, 3.4]][k % 7]; c.x = sp[0]; c.z = sp[1]; c.face = Math.atan2(-c.x * 0.3, -1); k++; } }
        aim(V(0.2, 3.2, 10.4), V(0, 2.1, 0), 3); CAM.wfov = 50;
        xtra(`<div class="vd"><div class="dial"><u></u><i></i></div><div class="tb"></div><div class="pg"><i>DRILL</i><b></b></div></div>`); S.dialEl = el.xtra.querySelector('.dial u'); S.tbEl = el.xtra.querySelector('.tb'); S.pgEl = el.xtra.querySelector('.pg b');
        say(who('driller').seat.name, 'Forty tonnes of Swiss steel. Hold my drink.', 2.4);
      },
      pad(c) {
        if (S.open >= 0) return waitPad('IT\'S OPEN', 'Watch the big screen.');
        if (does(c, 'driller') && S.jam > 0) return { kind: 'one', label: { label: 'UNJAM!', sub: `tap it ${S.jam}×` } };
        if (does(c, 'driller')) return { kind: 'one', label: { label: 'DRILL', sub: 'hold it. keep the needle in the green' } };
        if (does(c, 'hacker')) return { kind: 'one', label: { label: 'CLICK', sub: 'when the notch hits the top' } };
        return { kind: 'one', label: { label: 'COOL IT', sub: 'mash: water on the drill' } };
      },
      bot(c) {
        if (does(c, 'driller')) { if (S.jam > 0) return { p0: rnd() < 0.3 }; const hi = c.k.hi ??= 66 + rnd() * 8; if (c.k.on && S.temp > hi) c.k.on = false; else if (!c.k.on && S.temp < hi - 14) c.k.on = true; return { d0: !!c.k.on, p0: false }; }
        if (does(c, 'hacker')) { const a = ((S.dial % (PI * 2)) + PI * 2) % (PI * 2), off = Math.min(a, PI * 2 - a); return { p0: S.tumb < 3 && off < 0.16 && rnd() < 0.5 }; }
        return { p0: S.temp > 50 && rnd() < 0.09 };
      },
      step(dt) {
        const dr = who('driller'), hk = who('hacker'), bit = drillRig.userData.bit;
        if (S.open < 0) {
          // the drill
          if (S.jam > 0) { if (dr.I.p0) { S.jam--; snd('hs-metal', 'thud', 0.4); CAM.shake = 0.2; if (!S.jam) { S.temp = 62; pad(dr); say(dr.seat.name, 'And we\'re back.', 1.4); } else pad(dr); } }
          else if (dr.I.d0) { S.temp += 36 * dt; if (S.temp > 40 && S.temp < 78) S.prog += (test ? 14 : 4.4) * dt; bit.rotation.y += dt * 30; if (Math.random() < dt * 25) spray(0, 2.4, 0.45, 2, [0xffd23a, 0xff8a2a, 0xffffff], { sp: 3, up: 2, s: 0.05, life: 0.4 }); if (Math.random() < dt * 2) ctx.noise({ dur: 0.18, vol: 0.05, f: 2400 }); }
          else S.temp -= 22 * dt;
          for (const c of C) if (c !== dr && c !== hk && c.I.p0) { S.temp -= 3.2; c.ch.st.squash = 0.5; spray(0.1, 2.3, 0.8, 3, [0x7fc8ff, 0xd8f0ff], { sp: 2, up: 1.5, s: 0.06, life: 0.5 }); }
          S.temp = clamp(S.temp, 0, 100);
          if (S.temp >= 95 && !S.jam) { S.jam = 3; dr.s.wrong++; addHeat(5); big('JAMMED', `${dr.seat.name}: tap to unjam`, 1.2, 'red'); snd('hs-metal', 'thud', 0.8); puff(0, 2.3, 0.6, 0.6, 1.2, 0, 1, 0.3); pad(dr); }
          if (S.temp > 85) addHeat(1.2 * dt);
          // the time lock
          S.dial += S.dv * dt * (S.tumb >= 3 ? 0 : 1);
          if (hk.I.p0 && S.tumb < 3) {
            const a = ((S.dial % (PI * 2)) + PI * 2) % (PI * 2), off = Math.min(a, PI * 2 - a);
            if (off < 0.3) { S.tumb++; beep(1500, 0.08, 0.06); tag(hk, 'CLICK', 0.8); earn(5000, 'TUMBLER', hk); S.dv = (S.dv > 0 ? 1 : -1) * (1.7 + S.tumb * 0.5); if (S.tumb === 3) big('TIME LOCK CRACKED', '', 1.2, 'gold'); }
            else if (S.missCd <= st) { S.missCd = st + 0.3; hk.s.wrong++; beep(180, 0.2, 0.06, 'sawtooth'); S.dv = -S.dv * 1.06; tag(hk, 'MISS', 0.8); }
          }
          if (S.prog >= 100 && S.tumb >= 3) { S.open = st; snd('hs-door', 'ding', 0.8); big('WE\'RE IN', '', 1.8, 'gold'); earn(st < S.len * 0.7 ? 30000 : 18000, 'VAULT OPEN', dr); padAll(); say(dr.seat.name, 'Ladies and gentlemen... the money.', 2.4); }
          S.prog = Math.min(100, S.prog);
        }
        if (S.open >= 0) { const k = clamp((st - S.open) / 2.6, 0, 1); doorPiv.rotation.y = -1.9 * (1 - Math.pow(1 - k, 3)); drillRig.position.x = -k * 3; if (k >= 1) wrap(0.6); }
        meter('DRILL HEAT', S.temp / 100, { zone: [0.4, 0.78], val: S.jam ? 'JAMMED' : S.temp > 78 ? 'TOO HOT' : S.temp > 40 ? 'GOOD' : 'COLD', cls: S.temp > 78 ? 'hot' : '' });
        S.dialEl.style.transform = `rotate(${S.dial.toFixed(3)}rad)`; S.tbEl.textContent = 'TIME LOCK ' + '●'.repeat(S.tumb) + '○'.repeat(3 - S.tumb); S.pgEl.style.transform = `scaleX(${(S.prog / 100).toFixed(3)})`;
        for (const c of C) { c.ch.st.move = S.open >= 0 ? 'cheer' : c === dr ? (dr.I.d0 ? 'tug' : 'stand') : c === hk ? 'stand' : c.ch.st.squash > 0.1 ? 'dance' : 'stand'; place(c); }
      },
      timeUp() { if (S.open < 0) { S.prog = 100; S.tumb = 3; S.open = st; addHeat(10); say(who('driller').seat.name, 'The bit melted through. Close enough.', 2.2); snd('hs-door', 'ding', 0.8); padAll(); } },
      exit() { meter(null); xtra(''); drillRig.visible = false; },
    };

    // ---------- 8. THE VAULT: top down. Grab cash, gold and deposit boxes, get it to the cart, get out before the time lock shuts the door ----------
    const BOXES = [{ w: 'CASH', v: 25000 }, { w: 'A DIAMOND', v: 80000 }, { w: 'GRANDMA\'S DENTURES', v: 0 }, { w: 'A GOLD WATCH', v: 30000 }, { w: 'AN IOU', v: 0 }, { w: 'BEARER BONDS', v: 60000 }];
    const INSIDE = [-5.8, 5.8, -11.8, -0.4], HALLB = [-9, 9, 0.5, 6.5];
    sc.vault = {
      sets: ['vault'],
      enter() {
        mood(0x10141c, 0xfff0c8, 0x3a3630, 1.4); lightAt(0, 0, -4, 11, 0xfff4e0, 1.9, [-3, 16, 5]);
        doorPiv.rotation.y = -1.9; drillRig.visible = false; inCart = 0; drawCart(0);
        const L = S.loot = []; for (const x of [-5.3, 5.3]) for (let k = 0; k < 12; k++) L.push({ k: 'cash', x, z: -10.9 + k * 0.85, y: k % 2 ? 1.33 : 0.63, v: 8000 });
        for (let k = 0; k < 8; k++) L.push({ k: 'gold', x: -1.05 + (k % 4) * 0.7, z: -6.2 + (k >> 2) * 0.7, y: 0.4, v: 22000 });
        const bx = [...BOXES]; for (let i = bx.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [bx[i], bx[j]] = [bx[j], bx[i]]; }
        for (let k = 0; k < 6; k++) L.push({ k: 'box', x: -3.75 + k * 1.5, z: -11.4, y: 1.6, hp: 4, ...bx[k] });
        S.fly = []; S.shut = S.len - (test ? 3 : 11);
        C.forEach((c, k) => { c.x = -1.2 + (k % 4) * 0.8; c.z = 2.2 + (k >> 2) * 0.8; c.face = PI; c.carry = []; c.st = 'go'; hold(c, false); });
        aim(V(0, 19, 3.2), V(0, 0, -4.6), 3); CAM.wfov = 50;
        say(who('bagman').seat.name, 'Hand it to me. I have bags. So many bags.', 2.4);
      },
      cap: c => does(c, 'bagman') ? 4 : 1,
      near(c) { let b = null, bd = 1.15; for (const l of S.loot) { if (l.taken) continue; const d = Math.hypot(l.x - c.x, l.z - c.z); if (d < bd) { bd = d; b = l; } } return b; },
      pad(c) {
        if (c.st === 'locked') return waitPad('LOCKED IN', 'Hope somebody comes back for you.');
        const l = this.near(c), full = c.carry.length >= this.cap(c);
        const b0 = l && l.k === 'box' && l.hp > 0 ? { label: 'CRACK IT', sub: `deposit box: ${l.hp} more` } : l && !full ? { label: 'GRAB', sub: l.k === 'gold' ? 'gold: heavy' : 'cash' } : { label: c.carry.length ? 'GOT IT' : 'GRAB', sub: c.carry.length ? 'take it to the cart' : 'walk up to the loot' };
        return stick('Move', b0, does(c, 'bagman') ? { label: 'THROW', sub: 'your bags to the cart' } : null);
      },
      bot(c) {
        if (c.st !== 'go') return ZERO;
        const out = z => z > 0.1, left = S.len - st, inside = !out(c.z);
        const go = (x, z) => { if (out(c.z) !== out(z)) { const gz = out(c.z) ? 0.9 : -0.9; if (Math.abs(c.x) > 0.6 || Math.abs(c.z - gz) > 1.0) return toward(c, 0, gz, 0.1); return toward(c, 0, out(z) ? 1.2 : -1.2, 0.05); } return toward(c, x, z, 0.2); };
        if (inside && left < Math.hypot(c.x, c.z) / 2.8 + 2.5) return go(0, 2.5);
        if (does(c, 'bagman') && c.carry.length >= 2 && rnd() < 0.05) return { p1: true, d1: true };
        if (c.carry.length >= this.cap(c) || (c.carry.length && (c.carry.some(l => l.k === 'gold') || left < 9))) return go(CART.x - 1.1, CART.z);
        if (left < 7) return go(c.x, 2.5);
        let b = c.k.tgt; if (!b || b.taken) { b = null; let bd = 1e9; for (const l of S.loot) { if (l.taken || C.some(o => o !== c && o.k.tgt === l)) continue; const d = Math.hypot(l.x - c.x, l.z - c.z) + (l.k === 'box' ? 3 : 0) - (l.k === 'gold' && does(c, 'muscle') ? 3 : 0); if (d < bd) { bd = d; b = l; } } c.k.tgt = b; }
        if (!b) return go(c.x, 2.5);
        const m = go(b.x * 0.92, b.z + (b.k === 'box' ? 0.6 : 0)), nb = this.near(c);
        return { ...m, p0: nb === b && rnd() < 0.3, d0: false };
      },
      step(dt) {
        const closing = st >= S.shut, k = clamp((st - S.shut) / (S.len - S.shut), 0, 1);
        if (closing && !S.warned) { S.warned = true; big('THE DOOR IS CLOSING', 'GET OUT!', 1.6, 'red'); padAll(); }
        doorPiv.rotation.y = -1.9 * (1 - k); if (closing && Math.sin(T * 8) > 0.9) beep(900, 0.05, 0.03);
        const gap = 1.35 * (1 - k * 0.9);
        for (const c of C) {
          if (c.st === 'locked') { place(c); c.ch.st.move = 'sulk'; continue; }
          const heavy = c.carry.some(l => l.k === 'gold') && !does(c, 'muscle'), px = c.x, pz = c.z;
          const sp = walk(c, dt, heavy ? 1.8 : 3.4, [HALLB[0], HALLB[1], INSIDE[2], HALLB[3]]);
          // walls: inside the vault, outside in the hall, and the door between
          if (c.z < 0.1) { c.x = clamp(c.x, INSIDE[0], INSIDE[1]); if (pz >= 0.1 && Math.abs(c.x) > gap) c.z = pz; }
          if (c.z > -0.4 && c.z < 0.5 && Math.abs(c.x) > gap) c.z = pz < 0 ? Math.min(c.z, -0.4) : Math.max(c.z, 0.5);
          if (Math.hypot(c.x - CART.x, c.z - CART.z) < 1.0) { const a = Math.atan2(c.z - CART.z, c.x - CART.x); c.x = CART.x + Math.cos(a) * 1.0; c.z = CART.z + Math.sin(a) * 1.0; }
          c.ch.st.move = c.carry.length ? (sp > 0.3 ? 'carry' : 'stand') : sp > 0.3 ? 'run' : 'stand';
          if (c.I.p0) { const l = this.near(c); if (l) {
            if (l.k === 'box' && l.hp > 0) { l.hp--; snd('hs-metal', 'thud', 0.35); c.ch.st.squash = 0.6; if (!l.hp) { tag(c, l.w, 2); say(c.seat.name, l.v ? `${l.w}!` : `...${l.w}. Cool.`, 1.8); if (!l.v) { l.taken = true; earn(0, ''); } } }
            else if (c.carry.length < this.cap(c)) { l.taken = true; c.carry.push(l); snd('hs-bag', 'click', 0.5); if (l.k === 'gold' && !does(c, 'muscle')) tag(c, 'HEAVY', 1); }
            pad(c);
          } }
          if (does(c, 'bagman') && c.I.p1 && c.carry.length) { for (const l of c.carry.splice(0)) S.fly.push({ l, by: c, x0: c.x, z0: c.z, t: 0, d: 0.7 + Math.hypot(CART.x - c.x, CART.z - c.z) * 0.06 }); tag(c, 'YEET', 1); pad(c); }
          // the cart
          if (c.carry.length && Math.hypot(c.x - CART.x, c.z - CART.z) < 1.7) { for (const l of c.carry.splice(0)) bank(l, c); pad(c); }
          // hand it to the bag man
          const bm = who('bagman'); if (c !== bm && c.carry.length && bm.st === 'go' && bm.carry.length < 4 && Math.hypot(c.x - bm.x, c.z - bm.z) < 1.0) { while (c.carry.length && bm.carry.length < 4) bm.carry.push(c.carry.pop()); tag(bm, 'THANKS', 0.8); pad(c); pad(bm); }
          place(c);
          // what they carry rides on their head
          c.tagAt = null;
        }
        // flying bags
        for (const f of S.fly) { f.t += dt; const u = Math.min(1, f.t / f.d); if (u >= 1 && !f.done) { f.done = true; bank(f.l, f.by); } }
        S.fly = S.fly.filter(f => !f.done);
        // draw the loot
        let a = 0, b = 0, d = 0;
        for (const l of S.loot) {
          const holder = C.find(c => c.carry.includes(l)), fl = S.fly.find(f => f.l === l);
          let x = l.x, y = l.y, z = l.z, show = !l.taken;
          if (holder) { const i = holder.carry.indexOf(l); x = holder.x; z = holder.z; y = holder.ch.height * 0.9 + 0.2 + i * 0.3; show = true; }
          if (fl) { const u = Math.min(1, fl.t / fl.d); x = lerp(fl.x0, CART.x, u); z = lerp(fl.z0, CART.z, u); y = 1.5 + Math.sin(u * PI) * 3; show = true; }
          if (l.k === 'box') { _o.position.set(l.x, 1.6, -12.0 + (l.hp ? 0 : 0.3)); _o.rotation.set(0, l.hp ? 0 : -1.2, 0); _o.scale.setScalar(1); _o.updateMatrix(); boxM.setMatrixAt(d++, _o.matrix); if (l.hp || !l.v || (!show && l.taken && !holder && !fl)) continue; if (!l.taken) { show = true; y = 1.2; } }
          if (!show) continue;
          _o.position.set(x, y, z); _o.rotation.set(0, (l.x * 3 + l.z) % 1, 0); _o.scale.setScalar(1); _o.updateMatrix();
          if (l.k === 'gold') goldM.setMatrixAt(b++, _o.matrix); else if (a < 32) lootM.setMatrixAt(a++, _o.matrix);
        }
        lootM.count = a; goldM.count = b; boxM.count = d; lootM.instanceMatrix.needsUpdate = goldM.instanceMatrix.needsUpdate = boxM.instanceMatrix.needsUpdate = true;
        if (S.loot.every(l => l.taken) && !S.fly.length && C.every(c => !c.carry.length && c.z > 0.3) && !S.allDone) { S.allDone = true; say(who('bagman').seat.name, 'We took EVERYTHING. Even the dentures.', 2.2); S.len = Math.min(S.len, st + 2.5); S.shut = Math.min(S.shut, st); }
      },
      timeUp() {
        for (const c of C) if (c.z < 0.2 && c.st === 'go') { c.st = 'locked'; c.s.locked = 1; addHeat(4); c.carry.length = 0; tag(c, 'LOCKED IN', 3); pad(c); }
        const lk = C.filter(c => c.st === 'locked'); if (lk.length) { big('LOCKED IN', lk.map(c => c.seat.name).join(' & '), 2, 'red'); say(lk[0].seat.name, 'Guys? GUYS?', 2); } else big('EVERYBODY OUT', '', 1.2, 'gold');
        doorPiv.rotation.y = 0; snd('hs-metal', 'thud', 0.9); CAM.shake = 0.6; wrap(2.4);
      },
      exit() { lootM.count = goldM.count = boxM.count = 0; },
    };
    function bank(l, c) { if (!l.v) return; earn(l.v, l.k === 'gold' ? 'GOLD' : l.k === 'box' ? l.w : 'CASH', c); c.s.carried++; inCart++; drawCart(inCart); cash(CART.x, 1.6, CART.z, 4, { floor: 1.2 }); }

    // ---------- 9. SILENT ALARM: back in the lobby, behind the counter. Cops pop up at the windows; make it rain on them ----------
    const POPS = [[-9, 7.7], [-6, 7.7], [-3, 7.7], [3, 7.7], [6, 7.7], [9, 7.7], [0, 6.6], [-4.5, -1.7], [4.5, -1.7]];
    sc.alarm = {
      sets: ['lobby'],
      enter() {
        mood(0x12080a, 0xffd8d8, 0x40202a, 1.0); lightAt(0, 0, 2, 14, 0xffe0e0, 1.6, [-4, 14, -8]); lobbyFront.visible = true; lobbyBack.visible = false; cone1.visible = false;
        S.cops = []; S.popT = test ? 0.4 : 2.0; S.cd = { bang: 0, desk: 0 }; S.cover = 0;
        const lk = C.filter(c => c.s.locked); if (lk.length) say(lk[0].seat.name, 'The night janitor let me out. Long story. He wants a cut.', 2.6); else say('THE MANAGER', '(on the radio) THEY\'RE STILL IN THE BUILDING!', 2.4);
        lk.forEach(c => earn(-5000, 'JANITOR\'S CUT'));
        C.forEach((c, k) => { c.x = -5 + (k + 0.5) * (10 / n); c.z = -5.3; c.face = 0; c.stun = 0; });
        drawCars(lobbyCops, [{ x: -6, z: 11.5, yaw: 0.4 }, { x: 0.5, z: 12.5, yaw: -0.2 }, { x: 7, z: 11.2, yaw: 2.6 }]);
        aim(V(0, 6.4, -12), V(0, 1.0, 5), 3); CAM.wfov = 50; xhairs(true);
        big('SILENT ALARM', 'the cops are here', 1.6, 'red');
      },
      pad(c) {
        const b2 = does(c, 'decoy') ? { label: 'FIRECRACKERS', sub: S.cd.bang > st ? 'lighting the next…' : 'every cop ducks' } : does(c, 'muscle') ? { label: 'FLIP DESK', sub: S.cd.desk > st ? 'catching breath…' : 'cover for everyone' } : null;
        return stick('Aim your crosshair', { label: 'THROW CASH', sub: 'cops love free money' }, b2);
      },
      bot(c) {
        const aiming = S.cops.filter(p => p.st === 'aim');
        if (does(c, 'decoy') && S.cd.bang <= st && aiming.length >= 3) return { p1: true, d1: true };
        if (does(c, 'muscle') && S.cd.desk <= st && aiming.length >= 2 && S.cover <= 0) return { p1: true, d1: true };
        let best = null, bs = -1; for (const p of S.cops) { if (p.st !== 'aim' && p.st !== 'rise') continue; const s = (p.st === 'aim' ? 2 + p.t : 1) + (p.mark === c.i ? 1.5 : 0); if (s > bs) { bs = s; best = p; } }
        if (!best) return ZERO; best.mark ??= c.i;
        const q = toScreen(best.x, best.y + 1.4, best.z), a = aimBot(c, q.x, q.y), ok = a.on && st >= (c.k.nextS ?? 0); if (ok) c.k.nextS = st + 0.25 + rnd() * 0.3;
        return { x: a.x, y: a.y, p0: ok };
      },
      step(dt) {
        const busy = S.cops.length, cap = Math.min(POPS.length, 3 + Math.floor(heat / 25) + (n > 4 ? 1 : 0));
        S.popT -= dt;
        if (S.popT <= 0 && busy < cap && st < S.len - 2.5) {
          const free = POPS.map((p, i) => i).filter(i => !S.cops.some(o => o.spot === i)), i = free[(rnd() * free.length) | 0];
          if (i != null) { const [x, z] = POPS[i], side = i >= 7; S.cops.push({ spot: i, x, z, y: side ? 0 : -1.5, st: 'rise', t: 0, side }); }
          S.popT = Math.max(0.45, 1.55 - heat / 100 * 0.7 - n * 0.06) + rnd() * 0.5;
        }
        // the crew behind the counter, and their crosshairs
        for (const c of C) {
          moveX(c, dt); if (c.stun > 0) c.stun -= dt;
          if (c.I.p0 && c.stun <= 0 && st >= (c.k.cd || 0)) { c.k.cd = st + 0.2; fireX(c); throwCash(c); }
          if (does(c, 'decoy') && c.I.p1 && S.cd.bang <= st) { S.cd.bang = st + (test ? 3 : 8); for (const p of S.cops) if (p.st === 'aim' || p.st === 'rise') { p.st = 'duck'; p.t = 0; } for (let k = 0; k < 5; k++) setTimeout(() => { if (S === sc.alarm) { spray(-6 + rnd() * 12, 0.3, 2 + rnd() * 4, 6, [0xffd23a, 0xff6a2b, 0xffffff], { sp: 6, up: 4, s: 0.07, life: 0.5 }); ctx.noise({ dur: 0.12, vol: 0.12, f: 1800 }); } }, k * 90); big('BANG BANG BANG', 'everybody down', 1, 'gold'); tag(c, 'BANG', 1); pad(c); }
          if (does(c, 'muscle') && c.I.p1 && S.cd.desk <= st) { S.cd.desk = st + (test ? 4 : 12); S.cover = 3; big('DESK FLIPPED', 'cover for 3 shots', 1, 'gold'); snd('hs-thud', 'thud', 0.8); CAM.shake = 0.4; tag(c, 'FLIP', 1); pad(c); }
          c.ch.st.move = c.stun > 0 ? 'panic' : c.k.cd > st ? 'swing' : 'stand'; if (c.k.cd > st) c.ch.st.swingT = 1 - (c.k.cd - st) / 0.2; place(c);
        }
        // the cops: rise, aim, zap (taser). Hit by cash: they stop to pick it up
        const fl = [];
        for (const p of S.cops) {
          p.t += dt;
          if (p.st === 'rise') { p.y = p.side ? 0 : Math.min(0, p.y + dt * 5); if (p.side) p.x += (POPS[p.spot][0] * 1.25 - p.x) * Math.min(1, dt * 6); if (p.t > 0.35) { p.st = 'aim'; p.t = 0; } }
          else if (p.st === 'aim') {
            fl.push({ x: p.x, y: p.y + 2.0, z: p.z, c: (p.spot % 2), s: 0.6 + p.t * 0.3 });
            if (p.t > 2.1) {
              p.st = 'duck'; p.t = 0; ctx.tone({ type: 'sawtooth', f0: 900, f1: 200, dur: 0.15, vol: 0.05 });
              if (S.cover > 0) { S.cover--; spray(0, 1.2, -3.6, 5, [0x6a4a2a, 0xffd23a], { sp: 3, up: 3, s: 0.08 }); snd('hs-thud', 'thud', 0.4); }
              else { const tg = C.filter(c => c.stun <= 0); const c = tg.length ? tg[(rnd() * tg.length) | 0] : null; if (c) { c.stun = 1.2; c.s.spotted++; addHeat(2); earn(-6000, 'TASED · DROPPED CASH'); tag(c, 'ZZZT', 1.2); ctx.vibrate(c.seat, 200); flash(0.2, '#7fc8ff'); cash(c.x, 1.4, c.z, 8); } }
            }
          }
          else if (p.st === 'duck' || p.st === 'grab') { if (p.side) p.x += (POPS[p.spot][0] - p.x) * Math.min(1, dt * 5); else p.y = Math.max(-1.6, p.y - dt * (p.st === 'grab' ? 2 : 5)); if (p.t > (p.st === 'grab' ? 1.2 : 0.6)) p.gone = true; }
        }
        S.cops = S.cops.filter(p => !p.gone);
        drawPeople(copsM, S.cops.map(p => ({ x: p.x, y: p.y, z: p.z, face: PI, tilt: p.st === 'grab' ? 0.7 : 0 })));
        drawFlash([...fl, { x: -6.3, y: 1.6, z: 11.5, c: 0 }, { x: -5.7, y: 1.6, z: 11.5, c: 1, ph: 1 }, { x: 0.2, y: 1.6, z: 12.5, c: 0, ph: 2 }, { x: 0.8, y: 1.6, z: 12.5, c: 1 }, { x: 6.7, y: 1.6, z: 11.2, c: 0, ph: 1 }, { x: 7.3, y: 1.6, z: 11.2, c: 1 }]);
        if (Math.sin(T * 3) > 0.97) flash(0.06, Math.sin(T * 7) > 0 ? '#ff2020' : '#2050ff');
      },
      timeUp() { say(who('muscle').seat.name, 'THE ROOF! Everybody up the stairs!', 2); big('TO THE ROOF', '', 1.2, 'gold'); wrap(1.4); },
      exit() { xhairs(false); copsM.count = 0; drawFlash([]); },
    };
    function throwCash(c) {
      const H = innerHeight; let best = null, bd = H * 0.09;
      for (const p of S.cops) { if (p.st !== 'aim' && p.st !== 'rise') continue; const q = toScreen(p.x, p.y + 1.4, p.z), d = Math.hypot(q.x - c.hx, q.y - c.hy); if (d < bd) { bd = d; best = p; } }
      ctx.noise({ dur: 0.08, vol: 0.04, f: 3000 });
      if (best) { best.st = 'grab'; best.t = 0; c.s.hits++; c.s.pts += 3000; cash(best.x, best.y + 1.6, best.z - 0.3, 8, { floor: best.z > 6 ? 0 : 0 }); tag(c, 'MAKE IT RAIN', 0.8); say('COP', pick(rnd, ['Is this... real?', 'Finders keepers!', 'I didn\'t see anything.', 'Ooh, a twenty!']), 1.2); }
    }

    // ----- the roof: seen from the side. AC units to hide behind, a helicopter with a spotlight, a zip line across the street, a billboard -----
    const ZIP = { x0: 4.8, y0: 2.5, x1: 27.4, y1: -3.4 }, ZL = Math.hypot(ZIP.x1 - ZIP.x0, ZIP.y1 - ZIP.y0), PLAT = [21.4, 26.6], LOWY = -5.6, ACS = [-11, -6.5, -2];
    let heli = null, spotM = null, beamC = null;
    BUILD.roof = () => {
      const g = new THREE.Group(), s = shapes(), RF = 0x6a7080, WL = 0x94765c;
      s.add(box(22, 12, 6), WL, [-5.5, -6, 0]).add(box(22.2, 0.3, 6.2), RF, [-5.5, 0.05, 0]).add(box(22.2, 0.6, 0.2), RF, [-5.5, 0.3, 3.0]);
      for (const x of ACS) s.add(box(1.7, 1.2, 1.5), 0x9aa0a8, [x, 0.6, 0]).add(cyl(0.45, 0.45, 0.1, 14), 0x3a3d44, [x, 1.22, 0]);
      s.add(box(2, 2.4, 2), 0x5a5048, [-15, 1.2, -1]).add(cyl(0.06, 0.06, 3, 6), 0x2a2d33, [ZIP.x0, 1.4, 0]).add(cyl(0.06, 0.06, 6, 6), 0x2a2d33, [-9, 3, -2]);
      s.add(box(13, 14, 6), 0x4a4250, [25, LOWY - 7, 0]).add(box(13.2, 0.3, 6.2), RF, [25, LOWY + 0.05, 0]).add(box(PLAT[1] - PLAT[0], 0.08, 2), 0xffd23a, [(PLAT[0] + PLAT[1]) / 2, LOWY + 0.25, 0]);
      for (const x of [27.6, 30.4]) s.add(box(0.2, 5.6, 0.2), 0x2a2d33, [x, LOWY + 2.8, -0.6]);
      s.add(box(60, 0.2, 20), 0x2a2c30, [10, -18, 0]);
      for (let k = 0; k < 14; k++) { const h = 10 + (k * 37 % 17); s.add(box(5, h, 4), [0x3a4270, 0x4a4a80, 0x343c62][k % 3], [-30 + k * 6.5, -18 + h / 2, -14 - (k % 3) * 3]); }
      g.add(s.mesh(SKIN, false));
      const cab = new THREE.Mesh(keep(cyl(0.035, 0.035, ZL, 6)), keep(new THREE.MeshBasicMaterial({ color: 0x111111 }))); cab.position.set((ZIP.x0 + ZIP.x1) / 2, (ZIP.y0 + ZIP.y1) / 2, 0); cab.rotation.z = Math.atan2(ZIP.y1 - ZIP.y0, ZIP.x1 - ZIP.x0) + PI / 2; g.add(cab);
      g.add(sign(4, 2.6, 400, 260, (x, w, h) => { x.fillStyle = '#ffd23a'; x.fillRect(0, 0, w, h); x.fillStyle = '#1a1a1a'; x.font = '900 52px Oxanium, Impact'; x.textAlign = 'center'; x.fillText('HURT?', w / 2, 70); x.font = '900 40px Oxanium'; x.fillText('CALL BIG DAVE', w / 2, 140); x.font = '700 30px Oxanium'; x.fillText('ATTORNEY AT LAW', w / 2, 190); x.fillText('555-SUE-DAVE', w / 2, 236); }, [29, LOWY + 4, -0.5], [0, 0, 0], false));
      const win = keep(canvasTex(64, 64, (x, w) => { x.fillStyle = '#0a0c14'; x.fillRect(0, 0, w, w); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = Math.random() < 0.4 ? '#ffd98a' : '#1a1c26'; x.fillRect(3 + i * 16, 3 + j * 16, 9, 10); } }, [4, 6]));
      g.add(plane(60, 26, keep(new THREE.MeshBasicMaterial({ map: win, color: 0x8890a8 })), [10, -6, -22], [0, 0, 0]));
      // the bank's own face and the building across the street: lit office windows, so the drop below the roof reads as tall
      const face = (rep, seed) => keep(canvasTex(64, 64, (x, w) => { let r = seed; const rn = () => (r = (r * 16807) % 2147483647) / 2147483647; x.fillStyle = '#3a3440'; x.fillRect(0, 0, w, w); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { x.fillStyle = rn() < 0.45 ? '#ffd98a' : '#1c2030'; x.fillRect(5 + i * 32, 6 + j * 32, 22, 20); } }, rep));
      g.add(plane(22, 11.4, keep(new THREE.MeshBasicMaterial({ map: face([11, 6], 7), color: 0x9a96a8 })), [-5.5, -6.1, 3.02], [0, 0, 0]));
      g.add(plane(13, 13.4, keep(new THREE.MeshBasicMaterial({ map: face([6, 6], 11), color: 0x9a96a8 })), [25, LOWY - 7, 3.02], [0, 0, 0]));
      heli = new THREE.Group(); { const h = shapes(); h.add(ball(1, 14, 10), 0x1a2a4a, [0, 0, 0], [0, 0, 0], [1.6, 1, 1]).add(box(3, 0.3, 0.3), 0x1a2a4a, [-2.4, 0.2, 0]).add(box(0.2, 0.9, 0.1), 0x1a2a4a, [-3.8, 0.5, 0]).add(box(0.9, 0.5, 0.05), 0x7fb0d8, [0.9, 0.2, 0.6]).add(box(2.6, 0.06, 0.06), 0x2a2a2a, [0, -1.0, 0.5]).add(box(2.6, 0.06, 0.06), 0x2a2a2a, [0, -1.0, -0.5]); heli.add(h.mesh(SKIN, false));
        const rot = new THREE.Mesh(keep(box(5, 0.05, 0.25)), keep(new THREE.MeshBasicMaterial({ color: 0x222222 }))); rot.position.y = 1.1; heli.add(rot); heli.userData.rot = rot; }
      g.add(heli);
      beamC = new THREE.Mesh(keep(cone(1, 1, 20).translate(0, -0.5, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); g.add(beamC);
      spotM = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }))); spotM.rotation.x = -PI / 2; spotM.position.y = 0.22; g.add(spotM);
      return g;
    };

    // ---------- 10. THE ROOF: run past the helicopter's spotlight (hide behind the AC units), then zip-line across the street and brake on the platform ----------
    sc.roof = {
      sets: ['roof'],
      enter() {
        mood(0x1c2656, 0xb4c2f4, 0x3a3a58, 1.6); lightAt(4, -2, 0, 22, 0xc8d4ff, 1.8, [-6, 18, 12]);
        S.sx = -14; S.heliX = -14;
        C.forEach((c, k) => { c.x = -14.2 + (k % 3) * 0.6; c.z = -1.2 + (k % 4) * 0.8; c.st = 'run'; c.d = 0; c.v = 0; c.k.seen = 0; c.face = PI / 2; hold(c, false); });
        aim(V(-8, 3.5, 17), V(-8, 0.5, 0), 3); CAM.wfov = 50;
        say(who('muscle').seat.name, 'There\'s a line to the next roof. The van is below. Don\'t think about it.', 2.8);
      },
      spot(t) { return -7.2 + 7.6 * Math.sin(t * 0.5) + 1.2 * Math.sin(t * 1.7); },
      hidden(c) { return c.I.d0 && ACS.some(x => Math.abs(c.x - x) < 1.05); },
      pad(c) {
        if (c.st === 'run') return stick('Run ▶ to the zip line', { label: 'HIDE', sub: 'hold behind an AC unit' });
        if (c.st === 'zip') return { kind: 'one', label: { label: 'BRAKE', sub: 'hold it: stop on the yellow' } };
        return waitPad(c.k.how || 'ACROSS', 'Watch the big screen.');
      },
      bot(c) {
        if (c.st === 'run') {
          const sx = this.spot(st), sxn = this.spot(st + 0.6), near = Math.abs(sxn - c.x) < 3.2 || Math.abs(sx - c.x) < 2.6, ac = ACS.find(x => Math.abs(c.x - x) < 1.0);
          if (near && ac != null && (c.k.obey ??= rnd() > 0.12)) return { x: (ac - c.x) * 2, y: 0, d0: true };
          if (near) { const back = ACS.filter(x => x < c.x).pop(); if (back != null && c.x - back < 3) return { x: -1, y: 0 }; }
          return { x: 1, y: (0 - c.z) * 0.3 };
        }
        if (c.st === 'zip') { const x = lerp(ZIP.x0, ZIP.x1, c.d / ZL), need = c.v * c.v / (2 * (8 - 2.6)), to = (c.k.aimX ??= 23.2 + rnd() * 2.2) - x; return { d0: need >= to - 0.2 }; }
        return ZERO;
      },
      step(dt) {
        const sx = this.spot(st); S.heliX = lerp(S.heliX, sx - 1, Math.min(1, dt * 1.5));
        heli.position.set(S.heliX, 9.5 + Math.sin(T * 1.3) * 0.3, -2.5); heli.rotation.set(0, 0, Math.sin(T * 0.8) * 0.08); heli.userData.rot.rotation.y += dt * 30;
        spotM.position.x = sx; spotM.position.z = 0; spotM.scale.setScalar(1.9);
        beamC.position.copy(heli.position); beamC.position.y -= 0.6; const dx = sx - beamC.position.x, dy = 0.2 - beamC.position.y, dz = 0 - beamC.position.z, L = Math.hypot(dx, dy, dz); beamC.scale.set(1.9, L, 1.9); beamC.quaternion.setFromUnitVectors(_p.set(0, -1, 0), _s.set(dx, dy, dz).normalize());
        let live = 0;
        for (const c of C) {
          const r = c.ch.root;
          if (c.st === 'run') {
            live++; walk(c, dt, 3.6, [-15, ZIP.x0 + 0.5, -1.6, 1.6]); c.ch.st.move = c.I.d0 ? 'duck' : Math.hypot(c.vx, c.vz) > 0.3 ? 'run' : 'stand';
            if (Math.abs(c.x - sx) < 1.7 && !this.hidden(c) && c.k.seen <= st) { c.k.seen = st + 1.6; c.s.spotted++; addHeat(4); tag(c, 'SPOTTED', 1.4); say('HELICOPTER', pick(rnd, ['THIS IS THE POLICE. NICE MOVES.', 'STOP RIGHT THERE. PLEASE.', 'I SEE YOU, BUDDY.']), 1.6); ctx.vibrate(c.seat, 150); }
            if (c.x >= ZIP.x0) { c.st = 'zip'; c.d = 0; c.v = 1.4; c.k.how = ''; pad(c); snd('hs-metal', 'click', 0.4); }
            place(c);
          } else if (c.st === 'zip') {
            live++; c.v += (c.I.d0 ? -8 : 2.6) * dt; c.v = Math.max(0, c.v);
            let x = lerp(ZIP.x0, ZIP.x1, c.d / ZL);
            if (c.v <= 0.02 && x < PLAT[0]) { c.v = 1.0; c.k.hand = true; }
            c.d = Math.min(ZL, c.d + c.v * dt); x = lerp(ZIP.x0, ZIP.x1, c.d / ZL); const y = lerp(ZIP.y0, ZIP.y1, c.d / ZL);
            c.x = x; r.position.set(x, y - c.ch.height + 0.25, 0); r.rotation.set(0, PI / 2, -0.1 * c.v / 4); c.ch.st.move = 'air';
            if (c.I.d0 && c.v > 0.5 && Math.random() < dt * 20) spray(x, y, 0, 1, [0xffd23a, 0xffffff], { sp: 1, up: 1, s: 0.04, life: 0.3 });
            const land = (how, money2) => { c.st = 'land'; c.k.how = how; c.y = LOWY + 0.25; c.x = clamp(x, PLAT[0], PLAT[1] - 0.3); if (money2) earn(money2, how, c); pad(c); };
            if (c.d >= ZL - 0.01) { if (c.v > 2.2) { c.s.splat = 1; tag(c, 'SPLAT', 2); snd('hs-punch', 'thud', 0.9); CAM.shake = 0.5; c.ch.st.squash = 1; land('HIT THE BILLBOARD', 0); say('BIG DAVE (BILLBOARD)', 'HURT? CALL BIG DAVE.', 2); } else land('MADE IT', 3000); }
            else if (x >= PLAT[0] && c.v < 0.7 && !c.I.d0 === false) { land('STUCK THE LANDING', 7000); snd('hs-thud', 'thud', 0.4); }
            else if (x >= PLAT[0] && c.v < 0.35) { land('STUCK THE LANDING', 7000); snd('hs-thud', 'thud', 0.4); }
          } else { c.ch.st.move = 'cheer'; r.position.set(c.x, LOWY + 0.25, c.z * 0.5); r.rotation.set(0, 0, 0); }
          c.tagAt = null;
        }
        // the camera follows whoever is furthest behind, then the zip line
        const lag = C.filter(c => c.st === 'run'), zip = C.filter(c => c.st === 'zip');
        if (lag.length) { const mx = Math.min(...lag.map(c => c.x)); aim(V(clamp(mx + 4, -9, 3), 3.2, 12.5), V(clamp(mx + 4, -9, 3), 0.6, 0), 2.5); }
        else if (zip.length) { const z0 = zip.reduce((a, c) => a + c.x, 0) / zip.length, y0 = lerp(ZIP.y0, ZIP.y1, (z0 - ZIP.x0) / (ZIP.x1 - ZIP.x0)); aim(V(clamp(z0, 8, 23), y0 - 0.5, 12), V(clamp(z0 + 1, 8, 24), y0 - 1.6, 0), 3); }
        else aim(V(23, -2, 15), V(24, -4, 0), 2);
        if (!live) wrap(1.2);
      },
      timeUp() { for (const c of C) if (c.st !== 'land') { c.st = 'land'; c.k.how = 'DRAGGED ACROSS'; c.x = PLAT[0] + rnd() * 3; addHeat(2); } padAll(); wrap(1.4); },
    };

    // ---------- 11. THE CHASE: the van with every cop in the city behind it. Wheelman drives; everyone else throws stuff out the back ----------
    const JUNK = [[0x57d26b, 0x3fa357], [0xffcf3a], [0x2f7a3a, 0x8a5a3a], [0xd8282e, 0xffffff], [0x7a7d84]];
    sc.chase = {
      sets: ['road', 'van'],
      enter() {
        mood(0x161d3a, 0xa6baf0, 0x242838, 1.3, [40, 170]); lightAt(0, 0, 0, 16, 0xd0dcff, 1.6, [-6, 14, 6]);
        VAN.roof.visible = false; S.vx = 0; S.sp = 24; S.cars = []; S.carT = 1.5; S.cops = []; S.copT = 0.5; S.block = null; S.blockAt = S.len - (test ? 3 : 7.5);
        const drv = who('wheel'); S.seat = new Map(); let k = 1; for (const c of C) S.seat.set(c, c === drv ? 0 : k++); for (const c of C) hold(c, false);
        scrollRoad(0); xhairs(true); if (drv.xh) drv.xh.style.display = 'none';
        aim(V(0, 8, 16.5), V(0, 0.6, -3), 3); CAM.wfov = 54;
        big('GO GO GO', '', 1, 'gold'); say(drv.seat.name, 'Hold on to something. Anything.', 2);
      },
      pad(c) {
        if (does(c, 'wheel')) return stick('Steer', { label: 'HONK', sub: 'out of the way' });
        return stick('Aim out the back', { label: 'THROW', sub: 'whatever\'s in the van' });
      },
      bot(c) {
        if (does(c, 'wheel')) {
          if (S.block && S.block.z > -70) return { x: clamp((S.block.gap - S.vx) * 1.2, -1, 1) };
          let best = S.vx, bd = -1e9; for (const lx of [...LANES]) { let d = 99; for (const car of S.cars) if (Math.abs(car.x - lx) < 2.2 && car.z < 3 && car.z > -45) d = Math.min(d, -car.z); const s = d - Math.abs(lx - S.vx) * 0.6; if (s > bd) { bd = s; best = lx; } }
          return { x: clamp((best - S.vx) * 0.9, -1, 1) };
        }
        let b = null, bz = 1e9; for (const p of S.cops) if (p.st === 'chase' && p.z < bz) { bz = p.z; b = p; }
        if (!b) return ZERO; const q = toScreen(b.x, 1, b.z), a = aimBot(c, q.x, q.y), ok = a.on && st >= (c.k.nextS ?? 0); if (ok) c.k.nextS = st + 0.35 + rnd() * 0.4;
        return { x: a.x, y: a.y, p0: ok };
      },
      step(dt) {
        const drv = who('wheel'); scrollRoad(S.sp * dt);
        S.vx = clamp(S.vx + drv.I.x * 8 * dt, -4.2, 4.2); VAN.root.position.set(S.vx, 0.06 * Math.sin(T * 15), 0); VAN.root.rotation.set(0, -drv.I.x * 0.14, Math.sin(T * 9) * 0.01); VAN.root.updateMatrixWorld(true);
        if (drv.I.p0) { ctx.tone({ type: 'square', f0: 330, f1: 320, dur: 0.3, vol: 0.1 }); const ahead = S.cars.filter(car => Math.abs(car.x - S.vx) < 2 && car.z < 0).sort((a, b) => b.z - a.z)[0]; if (ahead) ahead.tx = LANES.filter(l => Math.abs(l - ahead.x) > 1)[(rnd() * 2) | 0] ?? ahead.x; }
        // traffic ahead
        S.carT -= dt; if (S.carT <= 0 && st < S.blockAt - 2) { S.carT = 1.1 + rnd() * 1.0; const x = pick(rnd, LANES); S.cars.push({ x, tx: x, z: -150, v: 9 + rnd() * 3 }); }
        for (const car of S.cars) { car.z += (S.sp - car.v) * dt; car.x += (car.tx - car.x) * Math.min(1, dt * 2); if (!car.hit && Math.abs(car.x - S.vx) < 1.95 && Math.abs(car.z) < 4.5) { car.hit = true; car.tx = car.x + (car.x > S.vx ? 3 : -3); car.roll = 0.3; earn(-10000, 'SIDESWIPE'); addHeat(2); snd('hs-metal', 'thud', 0.7); CAM.shake = 0.7; cash(S.vx, 2, 2, 8); } }
        S.cars = S.cars.filter(car => car.z < 40);
        // the cops: they catch up, line up behind the van and ram it
        const want = Math.min(8, 2 + Math.floor(heat / 22) + (n > 4 ? 1 : 0));
        S.copT -= dt; if (S.copT <= 0 && S.cops.filter(p => p.st === 'chase').length < want && st < S.blockAt) { S.copT = 1.2 + rnd(); S.cops.push({ x: pick(rnd, LANES), z: 30, st: 'chase', t: 0, yaw: 0, ram: 0 }); }
        for (const p of S.cops) {
          p.t += dt;
          if (p.st === 'chase') { const tz = 4.6 + (S.cops.indexOf(p) % 3) * 2.2; p.z += (tz - p.z) * Math.min(1, dt * 0.7); p.x += (S.vx - p.x) * Math.min(1, dt * 0.9); p.yaw = (S.vx - p.x) * -0.08; p.ram -= dt;
            if (p.z < 5.2 && Math.abs(p.x - S.vx) < 1.5 && p.ram <= 0) { p.ram = 2.5; p.z += 5; earn(-12000, 'RAMMED'); addHeat(1); snd('hs-metal', 'thud', 0.8); CAM.shake = 0.8; cash(S.vx, 1.8, 2.6, 14, { sp: 6, up: 4 }); for (const c of C) if (c !== drv) c.stun = 0.4; } }
          else if (p.st === 'spin') { p.yaw += dt * 9; p.z += dt * 22; p.x += p.sx * dt * 4; if (p.z > 40) p.gone = true; }
        }
        S.cops = S.cops.filter(p => !p.gone);
        // the roadblock: two cop cars across the road and one gap. Line up with the gap
        if (!S.block && st >= S.blockAt) { const gap = pick(rnd, LANES); S.block = { gap, z: -120 }; big('ROADBLOCK', `the gap is on the ${gap < -1 ? 'LEFT' : gap > 1 ? 'RIGHT' : 'MIDDLE'}`, 2, 'red'); say(drv.seat.name, 'Everybody hold on.', 1.6); }
        if (S.block) { const b = S.block; b.z += S.sp * dt;
          if (!b.done && b.z > -1) { b.done = true; if (Math.abs(S.vx - b.gap) < 1.4) { earn(25000, 'THREADED THE GAP', drv); big('THROUGH!', '', 1.4, 'gold'); snd('hs-win', 'ding', 0.6); } else { earn(-30000, 'THROUGH THE ROADBLOCK'); addHeat(10); blast(S.vx, 1, -2, 2.4, 6); snd('hs-boom', 'thud', 0.8); drv.s.wrong++; } for (const p of S.cops) if (p.st === 'chase') { p.st = 'spin'; p.sx = rnd() < 0.5 ? -1 : 1; } wrap(2.6); } }
        // throws
        for (const c of C) {
          if (c === drv) continue; moveX(c, dt); if (c.stun > 0) c.stun -= dt;
          if (c.I.p0 && st >= (c.k.cd || 0) && c.stun <= 0) { c.k.cd = st + 0.3; fireX(c); const H = innerHeight; let best = null, bd = H * 0.1;
            for (const p of S.cops) { if (p.st !== 'chase') continue; const q = toScreen(p.x, 1, p.z), d = Math.hypot(q.x - c.hx, q.y - c.hy); if (d < bd) { bd = d; best = p; } }
            spray(S.vx + (rnd() - 0.5), 1.6, 2.4, 2, pick(rnd, JUNK), { sp: 2, up: 2, s: 0.18, life: 0.5 });
            if (best) { best.st = 'spin'; best.sx = best.x > S.vx ? 1 : -1; c.s.hits++; c.s.pts += 3000; tag(c, pick(rnd, ['BONK', 'NICE', 'GOT HIM', 'TAKE THAT']), 0.8); spray(best.x, 1.4, best.z - 1.6, 8, pick(rnd, JUNK), { sp: 4, up: 3, s: 0.14, life: 0.9 }); snd('hs-glass', 'thud', 0.5); }
          }
        }
        drawCars(trafM, S.cars);
        const cops = [...S.cops]; if (S.block && S.block.z < 20) for (const lx of LANES) if (lx !== S.block.gap) cops.push({ x: lx, z: S.block.z, yaw: PI / 2 });
        drawCars(copCarM, cops); drawFlash(cops.flatMap((p, i) => [{ x: p.x - 0.3, y: 1.62, z: p.z + 0.2, c: 0, ph: i }, { x: p.x + 0.3, y: 1.62, z: p.z + 0.2, c: 1, ph: i }]));
        for (const c of C) seatInVan(c, S.seat.get(c), c.stun > 0);
        aim(V(S.vx * 0.4, 8 + CAM.shake * 0.6, 16.5), V(S.vx * 0.7, 0.6, -3), 3);
      },
      timeUp() { if (!S.block || !S.block.done) { for (const p of S.cops) if (p.st === 'chase') { p.st = 'spin'; p.sx = 1; } say(who('wheel').seat.name, 'Lost them. LOST THEM!', 2); } wrap(2); },
      exit() { xhairs(false); drawFlash([]); },
    };

    // ---------- 12. THE SPLIT: back in the garage. Count the money, find the rat, read about yourselves in the paper ----------
    let rat = [];
    sc.split = {
      sets: ['garage', 'van'],
      enter() {
        mood(0x0b0d10, 0xffe2b0, 0x302820, 0.75); lightAt(0, 0, 0, 9, 0xffd9a0, 2.4, [0.6, 10, 0.8]);
        VAN.root.position.set(-6.2, 0, -2.6); VAN.root.rotation.set(0, 0.35, 0); VAN.roof.visible = true;
        const k = clamp(Math.round(Math.max(0, take) / 20000), 0, 80); for (let i = 0; i < k; i++) { _o.position.set(-1.2 + (i % 8) * 0.34, 1.07 + Math.floor(i / 32) * 0.13, -0.6 + (Math.floor(i / 8) % 4) * 0.36); _o.rotation.set(0, (i * 0.7) % 0.3, 0); _o.scale.setScalar(1); _o.updateMatrix(); cashPile.setMatrixAt(i, _o.matrix); } cashPile.count = k; cashPile.instanceMatrix.needsUpdate = true;
        C.forEach((c, k2) => { const a = PI / 2 + (k2 + 0.5) / n * PI * 2; c.x = Math.cos(a) * 2.7; c.z = Math.sin(a) * 2.0 + 0.2; c.face = Math.atan2(-c.x, -c.z); c.vote = null; });
        S.ph = 'count'; S.pt = 0; S.len = 999; S.shown = 0;
        aim(V(0, 6.6, 8.6), V(0, 0.8, 0), 2); CAM.wfov = 44;
        say('', 'Back in the garage. Everybody empties their pockets.', 2.4);
      },
      pad(c) {
        if (S.ph === 'rat' && n > 1) return { kind: 'pick', title: 'WHO TALKED?', body: 'The cops knew too much. Somebody is a rat. Point at them.', cols: 2, sel: c.vote ? 'v' + c.vote.i : undefined, options: C.filter(o => o !== c).map(o => ({ id: 'v' + o.i, label: o.seat.name, color: o.col })) };
        return waitPad(S.ph === 'paper' ? 'READ ALL ABOUT IT' : 'THE SPLIT', 'Watch the big screen.');
      },
      onPick(c, id) { if (S.ph !== 'rat' || id[0] !== 'v') return; const o = C[+id.slice(1)]; if (!o || o === c) return; c.vote = o; ctx.sfx('click', 0.6); paintVotes(); },
      bot(c) { if (S.ph === 'rat' && !c.vote && S.pt > 1 + c.i * 0.4) { const others = C.filter(o => o !== c); this.onPick(c, 'v' + pick(rnd, others).i); } return ZERO; },
      step(dt) {
        S.pt += dt; const once = k => !S[k] && (S[k] = 1);
        if (S.ph === 'count') {
          const u = clamp(S.pt / (test ? 1 : 4.5), 0, 1); big(money(take * u), `TARGET ${money(target(n))}`, 0.3, take >= target(n) ? 'gold' : '');
          if (S.pt > (test ? 1.5 : 6)) { S.ph = n > 1 ? 'rat' : 'paper'; S.pt = 0; padAll(); if (n > 1) { say('', 'One problem. The cops knew EVERYTHING. Somebody talked.', 3); big('WHO TALKED?', 'vote on your phone', 1.8, 'red'); paintVotes(); } }
        } else if (S.ph === 'rat') {
          if ((C.every(c => c.vote || (!c.seat.bot && !c.seat.on)) && S.pt > 2) || S.pt > (test ? 5 : 15)) {
            rat = voted(C.filter(c => c.vote).map(c => c.vote.s.id)); const r = C.filter(c => rat.includes(c.s.id)); xtra('');
            if (r.length) { big(r.map(c => c.seat.name).join(' & '), ctx.drinksOn ? 'THE RAT · DRINK' : 'THE RAT', 2.6, 'red'); r.forEach(c => tag(c, 'RAT', 4)); say(r[0].seat.name, pick(rnd, ['I said ONE thing to my mom!', 'It was a podcast. Nobody listens to it.', 'Snitches get... wait.']), 2.6); } else say('', 'Nobody voted. Trust is beautiful.', 2);
            S.ph = 'reveal'; S.pt = 0; padAll();
          }
        } else if (S.ph === 'reveal') { if (S.pt > (test ? 1 : 3.4)) { S.ph = 'paper'; S.pt = 0; padAll(); } }
        else if (S.ph === 'paper') { if (once('np')) { showPaper(); tagsOn = false; } if (S.pt > (test ? 1.5 : 7)) wrap(0); }
        for (const c of C) { c.ch.st.move = S.ph === 'reveal' && rat.includes(c.s.id) ? (ctx.drinksOn ? 'drink' : 'sulk') : S.ph === 'count' && take >= target(n) ? 'cheer' : S.ph === 'rat' && c.vote ? 'dance' : 'stand'; place(c); }
      },
      exit() { xtra(''); },
    };
    function paintVotes() { xtra(`<div class="names"><h4>WHO TALKED?</h4>${C.filter(c => c.vote).map(c => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>☞ ${esc(c.vote.seat.name)}</p>`).join('')}</div>`); }
    function showPaper() {
      const h = headline(take, n), mvp = topEarner();
      el.fin.innerHTML = `<div class="np"><div class="mast">THE DAILY NOWHERE</div><div class="dl">LATE EDITION · ONE DOLLAR (STOLEN)</div><h1>${esc(h.big)}</h1><h3>${esc(crewName)} GET ${esc(money(take))}</h3><p>${esc(h.sub)}</p>
        <div class="row"><span>THE TAKE<b>${esc(money(take))}</b></span><span>TARGET<b>${esc(money(target(n)))}</b></span>${mvp ? `<span>MASTERMIND<b>${esc(mvp.seat.name)}</b></span>` : ''}</div><div class="cast">${C.map(c => `${esc(c.seat.name)} (${esc(c.R.short)})`).join(' · ')}</div></div>`;
      el.fin.classList.add('on'); snd(h.win ? 'hs-win' : 'hs-sting', 'ding', 0.7);
    }
    const topEarner = () => { let b = null; for (const c of C) if (c.s.pts > 0 && (!b || c.s.pts > b.s.pts)) b = c; return b; };

    // ================= the end: the headline and the drinks =================
    function finish() {
      const h = headline(take, n), rows = tally(C.map(c => c.s), { win: h.win, rat });
      G.results = rows.map(r => ({ id: r.id, take: r.take, give: r.give, win: r.win, note: r.note }));
      const mvp = topEarner(); G.headline = `HEIST · ${crewName} · ${money(take)} of ${money(target(n))}${mvp ? ` · mastermind ${mvp.seat.name}` : ''}`;
      G.win = h.win; G.done = true;
    }

    // ================= every frame =================
    const G = {
      scene, camera, done: false, results: [], headline: '', C, CAM, VAN,
      get sc() { return S && S.m.id; }, get st() { return st; }, get T() { return T; }, get take() { return take; }, get heat() { return heat; }, get S() { return S; }, get crew() { return crewName; },
    };
    let clockLab = null, hurryOn = false, tickS = -1;
    G.update = dt => {
      if (G.done) return;
      T += dt;
      for (const c of C) c.I = input(c, dt);
      stepScene(dt); if (G.done) return;
      for (const c of C) { if (c.ch.root.visible) c.ch.update(T, dt); }
      stepFx(dt); stepCam(dt); paintTags(dt);
      const left = Math.max(0, S.len - st); el.tm.style.transform = `scaleX(${clamp(left / Math.min(S.len, 200), 0, 1).toFixed(3)})`;
      // the scene clock: seconds left, and the last few tick and go red
      const timed = !['pitch', 'split'].includes(S.m.id) && ending < 0, sec = Math.ceil(left), lab = timed ? `0:${String(Math.min(59, sec)).padStart(2, '0')}` : '';
      if (lab !== clockLab) { clockLab = lab; el.objS.textContent = lab; }
      const hurry = timed && left < 8; if (hurry !== hurryOn) { hurryOn = hurry; el.obj.classList.toggle('hurry', hurry); }
      if (hurry && sec !== tickS) { tickS = sec; beep(sec <= 3 ? 1320 : 990, 0.06, 0.045); }
      if (T > subT) el.sub.classList.remove('on'); if (T > bigT) el.big.classList.remove('on');
    };
    G.dispose = () => {
      for (const c of C) c.ch.dispose();
      for (const k in sets) sets[k].traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); if (o.material !== SKIN && o.material.dispose) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } });
      VAN.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      for (const o of own) o.dispose && o.dispose(); for (const m of blastM) m.dispose(); smoke.dispose(); bits.dispose(); guardsM.dispose(); copsM.dispose(); flashM.dispose();
      if (gTag) gTag.remove(); scene.fog = null; scene.background = null;
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { key.castShadow = Q.sh; key.shadow.mapSize.set(Q.map, Q.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
    // test hooks
    G.skip = () => { if (S && ending < 0) ending = st; };
    G.goto = id => { const i = sceneIndex(id); if (i >= 0) go(i); };
    G.earn = earn; G.addHeat = addHeat; G.who = id => who(id).i; G.code = () => S && S.codes ? S.codes[S.round] : null;
    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (c && S && S.onPick) S.onPick(c, id); };
    go(Math.max(0, sceneIndex(ctx.opt('hsscene', '') || (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hsscene') : '') || 'pitch')));
    return G;
  },
};
