// ---------- MOON HEIST: a space-heist movie that the crew plays. Ten scenes, one straight story, one new thing to do in each ----------
// Seven crooks, seven jobs (pilot, hacker, muscle, dealer, high roller, engineer, bag man). They plan it in a Florida backyard,
// ride a rocket made of water heaters (sat in lawn chairs bolted to the outside), land on the pad of the only casino on the
// moon, sneak past the robots, empty the vault in zero gravity, lift the Moon Diamond, race a moon buggy to the escape pods,
// fly home through their own money, splash into the pool and find the rat. Every scene opens on a card that says what to do and
// waits until every phone has pressed READY; its clock starts then. A scene asks one thing of the pilot and one of everybody
// else, on one button. Missing jobs are covered by whoever is next round the table. Mistakes never stop the movie: they cost
// money (the take) and count as sips.
// The script (its words too), names, take, headline, touchdown grades and drinks are in moonheist-logic.js; this file is the
// film set, the camera and the rules.
// No physics engine: people float, hop and fall with simple sums; the camera does the rest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { ROLES, roleOf, rolesFor, coverFor, SCENES, sceneIndex, howFor, READ, cardDone, readTime, NAMES, namesFor, topPick, voted, SAFE_VY, PAD_HALF, touchdown, needle, inBand, burnBand, lockTurns, CHUTE, chuteGrade, target, money, headline, tally } from './moonheist-logic.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NOSTAT = { id: '', pts: 0, spotted: 0, zaps: 0, wrong: 0, crash: 0, splat: 0, dents: 0, hits: 0, carried: 0 };
const ZERO = { x: 0, y: 0, d0: false, p0: false, d1: false, p1: false };
const LANES = [-3.3, 0, 3.3];
const WHITE = new THREE.Color(0xffffff);
const MOON_G = 4.2; // the moon's pull on a hopping crook (a gentle cheat: the real one is slower still)
const pick = (r, a) => a[Math.floor(r() * a.length)];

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
const torus = (r, t, a = 24, arc = PI * 2) => new THREE.TorusGeometry(r, t, 8, a, arc);
// a geometry seen from inside (a room's round wall): flip the triangles and the normals
function inside(g) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } const n = g.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] = -n[i]; return g; }
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
// a seeded wobble for textures, so the moon looks the same every time
function texRnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---------- what each crook carries: their job in their hand (sits in the right hand, which hangs along -y) ----------
function propGeo(id) {
  const s = shapes(), K = 0x1b1d22;
  if (id === 'pilot') s.add(box(0.22, 0.06, 0.22), K, [0, -0.12, 0.08]).add(cyl(0.025, 0.03, 0.22, 8), 0x888888, [0, -0.02, 0.08]).add(ball(0.05, 8, 6), 0xd8282e, [0, 0.1, 0.08]);
  else if (id === 'hacker') s.add(box(0.34, 0.03, 0.24), 0x2a2d33, [0, -0.1, 0.12]).add(box(0.3, 0.2, 0.01), 0x3dff8a, [0, -0.08, 0.135], [-PI / 2, 0, 0]);
  else if (id === 'muscle') s.add(cyl(0.03, 0.03, 0.5, 8), 0x888888, [0, -0.08, 0], [0, 0, PI / 2]).add(cyl(0.12, 0.12, 0.08, 12), K, [-0.22, -0.08, 0], [0, 0, PI / 2]).add(cyl(0.12, 0.12, 0.08, 12), K, [0.22, -0.08, 0], [0, 0, PI / 2]);
  else if (id === 'dealer') s.add(box(0.16, 0.05, 0.24), 0xf4f1ea, [0, -0.1, 0.1]).add(box(0.165, 0.02, 0.245), 0xd8282e, [0, -0.07, 0.1]);
  else if (id === 'roller') s.add(cyl(0.1, 0.1, 0.2, 12), 0xd8282e, [0, -0.14, 0.08]).add(cyl(0.101, 0.101, 0.03, 12), 0xf4f4f4, [0, -0.1, 0.08]).add(cyl(0.101, 0.101, 0.03, 12), 0xf4f4f4, [0, -0.18, 0.08]);
  else if (id === 'engineer') s.add(box(0.06, 0.4, 0.05), 0xb0b6bd, [0, -0.2, 0.06]).add(torus(0.07, 0.025, 10), 0xb0b6bd, [0, -0.42, 0.06]);
  else if (id === 'bagman') s.add(ball(0.3, 12, 10), 0x2a2a2a, [0, -0.32, 0.05], [0, 0, 0], [1, 0.8, 0.75]).add(box(0.24, 0.1, 0.02), 0x3dff8a, [0, -0.3, 0.27]).add(torus(0.08, 0.02, 10), K, [0, -0.05, 0.05]);
  return s.geo();
}

// ---------- the rocket: two water heaters on a lawn-furniture frame. The booster drops off at staging; the top half is the lander ----------
// Origin on the ground under the booster. Upper stage from y 2.6 to 9.6, the pilot's glass bubble on top. Six lawn chairs bolted round it.
const ROCK_FOOT = 1.0; // with the booster gone and the legs out, the lander stands on feet at this height in the rocket's own space
const CHAIRS = [[-1.05, 7.3], [-0.35, 7.3], [0.35, 7.3], [1.05, 7.3], [-0.7, 4.6], [0.7, 4.6]]; // [angle from +z, height]
function makeRocket(keep) {
  const root = new THREE.Group(), W = 0xf2efe8, R = 0xd8282e, K = 0x1b1d22, AL = 0xb8bec6, TN = 0xc89a5a;
  const up = shapes();
  up.add(cyl(1.0, 1.0, 7, 22), (x, y) => (Math.abs(((y - 2.6) % 1.75) - 0.2) < 0.12 ? TN : W), [0, 6.1, 0]).add(cyl(1.02, 1.02, 0.14, 22), R, [0, 9.55, 0]).add(cyl(1.02, 1.02, 0.14, 22), R, [0, 2.65, 0]);
  up.add(cone(0.55, 0.6, 14), K, [0, 2.3, 0], [PI, 0, 0]);
  for (let k = 0; k < 3; k++) { const a = k * PI * 2 / 3 + PI / 6; up.add(box(0.08, 1.5, 0.9), R, [Math.sin(a) * 1.25, 3.4, Math.cos(a) * 1.25], [0, a, 0]); }
  up.add(cyl(0.04, 0.04, 0.9, 6), AL, [0.3, 11.0, 0]).add(ball(0.08, 8, 6), R, [0.3, 11.5, 0]);
  for (const [a, y] of CHAIRS) {
    const cx = Math.sin(a) * 1.3, cz = Math.cos(a) * 1.3, o = [0, a, 0];
    const at = (dx, dy, dz) => { const c = Math.cos(a), s = Math.sin(a); return [cx + dx * c + dz * s, y + dy, cz - dx * s + dz * c]; };
    up.add(box(0.62, 0.06, 0.5), 0x3fb8a8, at(0, 0, 0.1), o).add(box(0.62, 0.6, 0.06), 0x3fb8a8, at(0, 0.3, -0.16), [-0.2 + 0, a, 0]);
    for (const dx of [-0.3, 0.3]) up.add(box(0.04, 0.04, 0.55), AL, at(dx, 0.22, 0.05), o).add(box(0.04, 0.5, 0.04), AL, at(dx, -0.25, 0.2), o);
    up.add(box(0.7, 0.08, 0.6), AL, at(0, -0.42, 0.0), o).add(cyl(0.16, 0.2, 0.4, 10), 0x6a6f78, at(0, -0.65, 0.05)).add(cone(0.14, 0.2, 10), K, at(0, -0.92, 0.05), [PI, 0, 0]);
  }
  root.add(up.mesh(SKIN, true));
  const bo = shapes();
  bo.add(cyl(1.15, 1.15, 2.6, 22), (x, y) => (y > 1.2 && y < 1.5 ? R : 0xe8e4da), [0, 1.3, 0]).add(cone(0.9, 0.9, 16), K, [0, -0.25, 0], [PI, 0, 0]);
  for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; bo.add(box(0.1, 1.6, 1.0), R, [Math.sin(a) * 1.4, 0.7, Math.cos(a) * 1.4], [0, a, 0]); }
  const booster = bo.mesh(SKIN, true); root.add(booster);
  const lg = shapes();
  for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4, sx = Math.sin(a), sz = Math.cos(a), f = 0.4; lg.add(cyl(0.06, 0.06, 2.17, 6), AL, [sx * 1.425, 2.0, sz * 1.425], [-sz * f, 0, sx * f]).add(cyl(0.3, 0.34, 0.08, 10), AL, [sx * 1.85, ROCK_FOOT + 0.04, sz * 1.85]); }
  const legs = lg.mesh(SKIN, true); legs.visible = false; root.add(legs);
  const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(0.9, 18, 10, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.3, depthWrite: false })));
  dome.position.y = 9.62; root.add(dome);
  const decal = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.4, 2.6)), keep(new THREE.MeshStandardMaterial({ map: keep(canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#d8282e'; x.font = '900 34px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.save(); x.translate(w / 2, h / 2); x.rotate(-PI / 2); x.fillText('LUNA OR BUST', 0, 12); x.restore();
  })), transparent: true, roughness: 0.7 })));
  decal.position.set(0, 6.0, 1.01); root.add(decal);
  // flames: one for the main engine, one under each chair. One draw call, scaled by who is burning
  const fl = new THREE.InstancedMesh(keep(cone(1, 1, 10).translate(0, -0.5, 0).rotateX(PI)), keep(new THREE.MeshBasicMaterial({ color: 0xffb02a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), 8);
  fl.frustumCulled = false; fl.count = 0; root.add(fl);
  // a seat: where crook k sits (0 = the pilot in the bubble), in the rocket's own space, and which way they face
  const seat = k => { if (k === 0) return { x: 0, y: 9.68, z: 0.05, a: 0, sc: 0.6 }; const [a, y] = CHAIRS[(k - 1) % CHAIRS.length]; return { x: Math.sin(a) * 1.42, y: y + 0.04, z: Math.cos(a) * 1.42, a, sc: 0.55 }; };
  const nozzle = k => { if (k === 0) return { x: 0, y: 2.0, z: 0 }; const [a, y] = CHAIRS[(k - 1) % CHAIRS.length]; return { x: Math.sin(a) * 1.33, y: y - 1.02, z: Math.cos(a) * 1.33 }; };
  return { root, booster, legs, dome, fl, seat, nozzle };
}
// ---------- the moon buggy: six fat wheels, a roll cage, a satellite dish and benches. Front toward -z ----------
function makeBuggy() {
  const root = new THREE.Group(), s = shapes(), AL = 0xc8ccd2, K = 0x1b1d22, Y = 0xf2c230;
  s.add(box(2.8, 0.25, 5.2), AL, [0, 0.95, 0]).add(box(2.9, 0.12, 5.3), Y, [0, 0.8, 0]).add(box(2.6, 0.5, 0.2), K, [0, 1.3, -2.55]);
  for (const x of [-1.35, 1.35]) { s.add(cyl(0.05, 0.05, 1.9, 6), AL, [x, 2.0, -0.4]).add(cyl(0.05, 0.05, 1.9, 6), AL, [x, 2.0, 1.9]); }
  s.add(cyl(0.05, 0.05, 2.75, 6), AL, [0, 2.95, -0.4], [0, 0, PI / 2]).add(cyl(0.05, 0.05, 2.75, 6), AL, [0, 2.95, 1.9], [0, 0, PI / 2]).add(cyl(0.05, 0.05, 2.3, 6), AL, [1.35, 2.95, 0.75], [PI / 2, 0, 0]).add(cyl(0.05, 0.05, 2.3, 6), AL, [-1.35, 2.95, 0.75], [PI / 2, 0, 0]);
  s.add(cyl(0.6, 0.15, 0.2, 16), 0xe8e4da, [1.0, 3.35, 2.3], [-0.6, 0, 0]).add(cyl(0.03, 0.03, 0.6, 6), AL, [1.0, 3.1, 2.3]).add(cyl(0.02, 0.02, 1.6, 6), AL, [-1.2, 3.6, 2.4]).add(box(0.5, 0.32, 0.02), 0xd8282e, [-0.95, 4.2, 2.4]);
  s.add(box(0.5, 0.5, 0.4), 0x50555e, [-0.5, 1.35, -1.8]).add(cyl(0.18, 0.18, 0.05, 12), K, [-0.5, 1.75, -1.7], [-0.6, 0, 0]);
  for (const z of [0.0, 1.3]) s.add(box(2.5, 0.3, 0.55), 0x3a3d44, [0, 1.2, z]).add(box(2.5, 0.6, 0.1), 0x3a3d44, [0, 1.6, z + 0.3]);
  for (const sd of [-1, 1]) for (const z of [-1.8, 0, 1.8]) s.add(cyl(0.62, 0.62, 0.5, 16), (x, y, zz) => (Math.abs(Math.atan2(y - 0.62, zz - z) * 4 % 1) < 0.3 ? 0x3a3d44 : 0x55585e), [sd * 1.55, 0.62, z], [0, 0, PI / 2]).add(cyl(0.3, 0.3, 0.52, 10), AL, [sd * 1.55, 0.62, z], [0, 0, PI / 2]);
  root.add(s.mesh(SKIN, true));
  const seat = k => k === 0 ? { x: 0.45, z: -1.55, a: PI } : { x: -0.85 + ((k - 1) % 3) * 0.85, z: -0.1 + Math.floor((k - 1) / 3) * 1.3, a: PI };
  return { root, seat };
}
// ---------- the escape pod: a ball with a glass top and a fat thruster, nose toward -z. White, tinted per crook (instanced) ----------
function podGeo() {
  const s = shapes(), W = 0xf4f4f4, G = 0xb8bec6, K = 0x22252a;
  s.add(new THREE.SphereGeometry(1, 18, 10, 0, PI * 2, PI / 2, PI / 2), W, [0, 0, 0]).add(cyl(1.0, 1.0, 0.16, 18), G, [0, 0, 0]).add(cyl(0.26, 0.36, 0.4, 12), 0x5a5f68, [0, -0.2, 0.9], [PI / 2, 0, 0]).add(cyl(0.2, 0.2, 0.02, 12), 0xff8a2a, [0, -0.2, 1.11], [PI / 2, 0, 0]);
  for (const a of [0, 2.1, -2.1]) s.add(box(0.06, 0.5, 0.6), G, [Math.sin(a) * 0.95, -0.35, Math.cos(a) * 0.3 + 0.4], [0, a, 0]);
  return s.geo();
}
// ---------- casino security: a robot (tuxedo, bow tie, one red eye) and a guard car ----------
function botGeo() {
  const s = shapes(), K = 0x15171b, CH = 0xc8ccd2;
  s.add(cyl(0.42, 0.5, 0.26, 16), 0x3a3d44, [0, 0.13, 0]).add(cyl(0.34, 0.52, 1.1, 16), K, [0, 0.82, 0]).add(box(0.36, 0.8, 0.1), 0xf4f4f4, [0, 0.95, 0.4], [-0.12, 0, 0]).add(box(0.26, 0.1, 0.06), 0xd8282e, [0, 1.32, 0.45]);
  s.add(ball(0.36, 16, 12), CH, [0, 1.72, 0]).add(box(0.5, 0.12, 0.12), K, [0, 1.75, 0.28]).add(box(0.36, 0.06, 0.04), 0xff2a2a, [0, 1.75, 0.35]);
  for (const sd of [-1, 1]) s.add(cap(0.08, 0.6), K, [sd * 0.5, 1.0, 0], [0, 0, sd * 0.15]).add(ball(0.1, 8, 6), CH, [sd * 0.55, 0.62, 0]);
  return s.geo();
}
function roverGeo() {
  const s = shapes(), W = 0xe8e4da, K = 0x1b1d22;
  s.add(box(2.0, 0.6, 3.0), W, [0, 0.9, 0]).add(box(1.6, 0.5, 1.2), 0x203c74, [0, 1.45, -0.3]).add(box(1.0, 0.12, 0.3), K, [0, 1.75, -0.3]).add(box(1.7, 0.1, 0.05), 0xd8282e, [0, 1.0, -1.53]);
  for (const sd of [-1, 1]) for (const z of [-1.0, 1.0]) s.add(cyl(0.45, 0.45, 0.35, 12), K, [sd * 1.05, 0.45, z], [0, 0, PI / 2]);
  return s.geo();
}
// a gambler: an old timer at the slots, in a tracksuit and a visor (faces +z, seated)
function guestGeo() {
  const s = shapes(), SK = 0xe0b08c;
  s.add(box(0.5, 0.5, 0.5), 0x8a4ab0, [0, 0.45, 0]).add(cap(0.22, 0.3), 0x8a4ab0, [0, 0.95, 0]).add(ball(0.2, 12, 8), SK, [0, 1.42, 0]).add(box(0.36, 0.05, 0.22), 0x3fb8a8, [0, 1.55, 0.12]).add(ball(0.17, 10, 8), 0xe8e8e8, [0, 1.52, -0.05], [0, 0, 0], [1, 0.6, 1]);
  for (const sd of [-1, 1]) s.add(cap(0.06, 0.3), 0x8a4ab0, [sd * 0.25, 1.0, 0.2], [-1.0, 0, 0]);
  return s.geo();
}

export default {
  id: 'moonheist', title: 'MOON HEIST', color: '#B8C6FF', phoneBg: '#070A1A', music: 'moonheist', musicVol: 0.4,
  tagline: 'Rob the only casino on the moon. Get home alive.',
  tags: ['Co-op movie', 'One job each', '10 scenes'],
  story: 'The only casino on the moon has a vault full of money and one giant diamond. You have a homemade rocket. Fly up, rob it, and get home alive.',
  how: ['Everyone gets a job. Your phone says yours.', 'Before each scene the TV says what to do. Press READY when you have read it.', 'Mistakes cost money, but the story always goes on.', 'Bring home enough money and the whole crew wins.'],
  phone: 'Watch the big screen.\nYour phone says what your button does.',
  drinks: 'Each mistake is a sip (3 at most). The top earner hands out 3. The rat drinks 1 more.',
  wins: 'Bring home enough money and the whole crew wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L(), test = !!ctx.test;
    const LEN = clamp(ctx.opt('mhlen', 1), 0.1, 3), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 900);
    const own = [], keep = o => { own.push(o); return o; };
    const ISKIN = keep(SKIN.clone()); // the instanced things' own copy: one material on both kinds has three.js work its shader out again at every switch
    if (!test) for (const [k, f] of [['mh-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['mh-thud', 'kenney-impact/impactPunch_medium_002.ogg'], ['mh-metal', 'kenney-impact/impactMetal_heavy_002.ogg'],
      ['mh-glass', 'kenney-impact/impactGlass_heavy_001.ogg'], ['mh-sting', 'kenney-jingles/jingles_STEEL04.ogg'], ['mh-win', 'kenney-jingles/jingles_SAX07.ogg'], ['mh-door', 'kenney-scifi/doorOpen_000.ogg'],
      ['mh-zap', 'kenney-scifi/forceField_000.ogg'], ['mh-laser', 'kenney-scifi/computerNoise_001.ogg'], ['mh-beep', 'kenney-interface/click_002.ogg'], ['mh-cash', 'kenney-interface/confirmation_002.ogg'],
      ['mh-engine', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['mh-splash', 'kenney-impact/impactSoft_heavy_002.ogg']]) ctx.sound(k, f);
    const snd = (k, alt = 'thud', v = 0.7) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);
    const beep = (f = 880, d = 0.08, v = 0.05, type = 'square') => ctx.tone({ type, f0: f, f1: f, dur: d, vol: v });

    // ================= light: each scene sets its own mood =================
    const hemi = new THREE.HemisphereLight(0xbcd2ff, 0x1a1a2a, 1.0), key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.castShadow = L0.sh; key.shadow.mapSize.set(L0.map, L0.map); key.shadow.bias = -0.0006; scene.add(hemi, key, key.target);
    const lightAt = (x, y, z, r = 14, col = 0xffffff, I = 1.9, from = [-7, 16, 10]) => { key.color.set(col); key.intensity = I; key.target.position.set(x, y, z); key.position.set(x + from[0], y + from[1], z + from[2]); Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 90 }); key.shadow.camera.updateProjectionMatrix(); };
    // a scene with no fog gets fog too far away to see: a cut that brought fog in or took it away had every shader in view made again
    const NOFOG = [1e4, 2e4];
    const mood = (bg, hTop, hBot, hI, fog) => { scene.background = new THREE.Color(bg); hemi.color.set(hTop); hemi.groundColor.set(hBot); hemi.intensity = hI; scene.fog = new THREE.Fog(bg, ...(fog || NOFOG)); };

    // ================= space: the stars, the Earth and the moon in the sky, shared by every scene that looks up =================
    const STARS = (() => {
      const N = 900, pos = new Float32Array(N * 3), r = texRnd(7);
      for (let i = 0; i < N; i++) { const u = r() * 2 - 1, a = r() * PI * 2, s = Math.sqrt(1 - u * u); pos[i * 3] = Math.cos(a) * s * 600; pos[i * 3 + 1] = u * 600; pos[i * 3 + 2] = Math.sin(a) * s * 600; }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const p = new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false, depthWrite: false })));
      p.frustumCulled = false; p.visible = false; scene.add(p); return p;
    })();
    const stars = (on, op = 0.9) => { STARS.visible = on; STARS.material.opacity = op; STARS.position.copy(camera.position); };
    const earthTex = keep(canvasTex(512, 256, (x, w, h) => {
      const r = texRnd(11); x.fillStyle = '#1f5fb8'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 26; k++) { x.fillStyle = r() < 0.6 ? '#3f9a4a' : '#b89a5a'; x.beginPath(); x.ellipse(r() * w, h * 0.15 + r() * h * 0.7, 14 + r() * 50, 8 + r() * 30, r() * 3, 0, 7); x.fill(); }
      x.fillStyle = '#f4f8ff'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14);
      x.globalAlpha = 0.7; for (let k = 0; k < 40; k++) { x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 60, 3 + r() * 6, r() * 0.6 - 0.3, 0, 7); x.fill(); }
    }));
    const EARTH = new THREE.Group(); {
      const e = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 40, 24)), keep(new THREE.MeshLambertMaterial({ map: earthTex, emissive: 0x0a1a3a, emissiveIntensity: 0.6, fog: false })));
      const glow = new THREE.Mesh(keep(new THREE.SphereGeometry(1.06, 40, 24)), keep(new THREE.MeshBasicMaterial({ color: 0x6ab8ff, transparent: true, opacity: 0.22, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
      EARTH.add(e, glow); EARTH.userData.e = e; EARTH.visible = false; scene.add(EARTH);
    }
    const moonTex = keep(canvasTex(512, 256, (x, w, h) => {
      const r = texRnd(5); x.fillStyle = '#b8b6b0'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 14; k++) { x.fillStyle = '#8a8884'; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 50, 14 + r() * 30, 0, 0, 7); x.fill(); }
      for (let k = 0; k < 120; k++) { const cx = r() * w, cy = r() * h, rr = 2 + r() * 10; x.fillStyle = '#9a9894'; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); x.fillStyle = '#d4d2cc'; x.beginPath(); x.arc(cx - rr * 0.25, cy - rr * 0.25, rr * 0.6, 0, 7); x.fill(); }
    }));
    const MOON = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 32, 18)), keep(new THREE.MeshBasicMaterial({ map: moonTex, fog: false }))); MOON.visible = false; scene.add(MOON);
    const regolith = (rep) => keep(canvasTex(256, 256, (x, w, h) => {
      const r = texRnd(3); x.fillStyle = '#8f8d88'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 900; k++) { x.fillStyle = r() < 0.5 ? '#9c9a95' : '#7f7d78'; x.fillRect(r() * w, r() * h, 2, 2); }
      for (let k = 0; k < 18; k++) { const cx = r() * w, cy = r() * h, rr = 4 + r() * 16; x.strokeStyle = '#a8a6a0'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.stroke(); x.fillStyle = '#76746f'; x.beginPath(); x.arc(cx + 1, cy + 1, rr * 0.8, 0, 7); x.fill(); }
    }, rep));

    // ================= effects: blasts, smoke, flying bits (chips, cash, sparks, glass) =================
    const blastM = [], blasts = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(1, 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, depthWrite: false, fog: false }))); m.visible = false; scene.add(m); blastM.push(m.material); return { m, t: 9, life: 0.6, s: 2 }; });
    const NSM = 48, smoke = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 2)), keep(new THREE.MeshLambertMaterial({ color: 0xa8a4ae, emissive: 0x403c48, emissiveIntensity: 0.5 })), NSM); smoke.frustumCulled = false; smoke.count = 0; scene.add(smoke);
    const SM = Array.from({ length: NSM }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: 1 }));
    const NBIT = 120, bits = new THREE.InstancedMesh(keep(box(1, 1, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff })), NBIT); bits.frustumCulled = false; bits.count = 0; scene.add(bits);
    const BT = Array.from({ length: NBIT }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, t: 0, life: 1, s: 0.1, g: 9.8, floor: 0, sx: 1, sy: 1, sz: 1 }));
    const _o = new THREE.Object3D();
    function blast(x, y, z, s = 2, smokeN = 5) {
      const b = blasts.find(b => b.t >= b.life) || blasts[0]; Object.assign(b, { t: 0, life: 0.5, s }); b.m.position.set(x, y, z); b.m.visible = true;
      for (let i = 0; i < smokeN; i++) puff(x + (Math.random() - 0.5) * s * 0.7, y + Math.random() * s * 0.3, z + (Math.random() - 0.5) * s * 0.7, s * (0.16 + Math.random() * 0.14), 1.1 + Math.random() * 0.7, (Math.random() - 0.5) * 2.5, 1.2 + Math.random() * 2, (Math.random() - 0.5) * 2.5);
      CAM.shake = Math.max(CAM.shake, Math.min(1.2, s * 0.35)); flash(0.3);
    }
    function puff(x, y, z, s = 1, life = 1.2, vx = 0, vy = 1, vz = 0) { const p = SM.find(p => !p.on) || SM[(Math.random() * NSM) | 0]; Object.assign(p, { on: true, x, y, z, vx, vy, vz, t: 0, life, s }); }
    const bitCol = new THREE.Color();
    function spray(x, y, z, k, col, { sp = 5, up = 4, s = 0.12, life = 1.4, g = 9.8, floor = -99, flat = false } = {}) {
      for (let i = 0; i < k; i++) { const b = BT.find(b => !b.on); if (!b) return; Object.assign(b, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: up * (0.4 + Math.random()), vz: (Math.random() - 0.5) * sp, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, t: 0, life: life * (0.6 + Math.random() * 0.6), s: s * (0.6 + Math.random() * 0.8), g, floor, col: Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col, sx: flat ? 1.6 : 1, sy: flat ? 0.08 : 1, sz: flat ? 0.8 : 1 }); }
    }
    const cash = (x, y, z, k = 10, o = {}) => spray(x, y, z, k, [0x57d26b, 0x3fa357, 0x8ce09a], { sp: 4, up: 3, s: 0.18, life: 1.8, g: 4, flat: true, ...o });
    const chips = (x, y, z, k = 10, o = {}) => spray(x, y, z, k, [0xd8282e, 0x3a7bd5, 0xf4f4f4, 0x1b1d22, 0xffd23a], { sp: 5, up: 4, s: 0.14, life: 1.5, g: 6, flat: true, ...o });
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
      if (STARS.visible) STARS.position.copy(camera.position);
    }

    // ================= the crew: everyone's own body, and their job in their hand =================
    const roleIds = rolesFor(n), propG = {};
    const C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }); scene.add(ch.root);
      const role = roleIds[i], R = roleOf(role); propG[role] = propG[role] || keep(propGeo(role));
      const prop = new THREE.Mesh(propG[role], SKIN); prop.castShadow = false;
      return { i, seat, ch, role, R, prop, col: ctx.color(seat), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: 0, stun: 0, st: '', I: ZERO, pT: [-1, -1], lab: '', labT: 0, k: {}, s: { ...NOSTAT, id: seat.uid } };
    });
    // who does a job: its owner, or the stand-in for a job nobody holds
    const who = id => C.find(c => c.role === id) || C[coverFor(id, n)];
    const does = (c, id) => who(id) === c;
    const awake = c => c.seat.bot || !c.seat.on; // a bot, or a phone that fell asleep: the movie plays that part by itself
    function input(c) {
      let I;
      if (awake(c)) I = { ...ZERO, ...(S && typeof S.bot === 'function' ? S.bot(c) || ZERO : ZERO) };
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
    // sit crook c on something: a point in that thing's own space (obj's matrix), facing a, at a size
    function seatOn(c, obj, s, move = 'sit') {
      _p.set(s.x, s.y ?? 0, s.z).applyMatrix4(obj.matrixWorld); c.x = _p.x; c.y = _p.y; c.z = _p.z;
      c.ch.root.position.copy(_p); _q.setFromRotationMatrix(_m4.extractRotation(obj.matrixWorld)); c.ch.root.quaternion.copy(_q); c.ch.root.rotateY(s.a || 0);
      c.ch.root.scale.setScalar(s.sc || 1); c.ch.st.move = move;
    }

    // ================= bubble helmets: one glass ball over each head, one draw call for the whole crew =================
    const helmM = new THREE.InstancedMesh(keep(ball(0.46, 18, 12)), keep(new THREE.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.4, depthWrite: false })), 7);
    helmM.frustumCulled = false; helmM.count = 0; helmM.renderOrder = 2; scene.add(helmM); let helmOn = false;
    const helmets = on => { helmOn = on; if (!on) helmM.count = 0; };
    function paintHelmets() {
      if (!helmOn) return; let k = 0;
      for (const c of C) { if (!c.ch.root.visible || c.noHelm) continue; c.ch.root.updateMatrixWorld(true); _p.set(0, 0.98, 0).applyMatrix4(c.ch.body.matrixWorld); _o.position.copy(_p); _o.rotation.set(0, 0, 0); _o.scale.setScalar(c.ch.root.scale.x); _o.updateMatrix(); helmM.setMatrixAt(k++, _o.matrix); }
      helmM.count = k; helmM.instanceMatrix.needsUpdate = true;
    }

    // ================= the HUD: letterbox, scene cards, the take, subtitles =================
    hud.innerHTML = `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div>
      <div class="obj"><i></i><s></s><b></b><div class="tm"><u></u></div></div>
      <div class="take"><i>THE TAKE</i><b>$0</b><em></em><div class="pops"></div></div>
      <div class="card"><em></em><h2></h2><p></p><div class="how"></div><div class="rdy"></div></div><div class="mk"><b></b><i></i></div>
      <div class="mtr"><i></i><div class="bar"><b></b><u></u><a></a></div><em></em></div>
      <div class="sub"></div><div class="tags"></div><div class="xhs"></div><div class="xtra"></div><div class="flash"></div><div class="big"></div><div class="fin"></div>`;
    const $ = s => hud.querySelector(s), el = { obj: $('.obj'), objI: $('.obj i'), objS: $('.obj s'), objB: $('.obj b'), tm: $('.obj .tm u'), takeB: $('.take b'), takeE: $('.take em'), pops: $('.take .pops'), card: $('.card'), cardR: $('.card .rdy'), mk: $('.mk'), mkB: $('.mk b'), mtr: $('.mtr'), mtrI: $('.mtr i'), mtrB: $('.mtr .bar b'), mtrU: $('.mtr .bar u'), mtrA: $('.mtr .bar a'), mtrE: $('.mtr em'), sub: $('.sub'), tags: $('.tags'), xhs: $('.xhs'), xtra: $('.xtra'), flash: $('.flash'), big: $('.big'), fin: $('.fin') };
    for (const c of C) { c.el = document.createElement('div'); c.el.className = 'tg'; c.el.style.setProperty('--pc', c.col); c.el.innerHTML = `<i></i><b>${esc(c.seat.name)}</b>`; el.tags.appendChild(c.el); c.elI = c.el.querySelector('i'); }
    el.takeE.textContent = 'TARGET ' + money(target(n));
    let subT = 0, bigT = 0, bigH = '';
    // a line stays up as long as it takes to read it (readTime)
    function say(whoName, text) { el.sub.innerHTML = (whoName ? `<b>${esc(whoName)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = T + readTime(text); }
    // still: the same words again only keep it up (a sum that counts, every frame)
    function big(text, small = '', holdS = 1.4, cls = '', still = false) { const h = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); if (!still || !el.big.classList.contains('on')) { el.big.className = 'big ' + cls; void el.big.offsetWidth; el.big.classList.add('on'); } else el.big.className = 'big on still ' + cls; if (h !== bigH || !still) { bigH = h; el.big.innerHTML = h; } bigT = T + holdS; }
    function flash(a = 0.6, col = '#fff') { el.flash.style.background = col; el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .35s'; el.flash.style.opacity = 0; }
    let take = 0, diamond = false;
    function earn(m, why, c) {
      m = Math.round(m); take += m; if (c) c.s.pts += m; el.takeB.textContent = money(take);
      if (why) { const p = document.createElement('div'); p.className = m < 0 ? 'neg' : ''; p.textContent = `${m < 0 ? '−' : '+'}${money(Math.abs(m))} ${why}`; el.pops.prepend(p); while (el.pops.children.length > 4) el.pops.lastChild.remove(); setTimeout(() => p.remove(), 2200); }
      if (m > 0 && why) snd('mh-cash', 'ding', 0.25);
    }
    // a share of a prize for each crook in a list (their points), shown once
    function share(m, why, list) { earn(m, why); const each = Math.round(m / Math.max(1, list.length)); for (const c of list) c.s.pts += each; }
    let mtrOn = false, mtrC = '', mtrL = '', mtrV = '', mtrZ = '';
    function meter(label, k, { zone = null, val = '', cls = '' } = {}) {
      if (label == null) { if (mtrOn) { mtrOn = false; mtrC = ''; el.mtr.className = 'mtr'; } return; }
      const c = 'mtr on ' + cls + (zone ? '' : ' plain'), z = zone ? zone[0].toFixed(3) + ' ' + zone[1].toFixed(3) : ''; mtrOn = true;
      if (c !== mtrC) el.mtr.className = mtrC = c; if (label !== mtrL) el.mtrI.textContent = mtrL = label; if (val !== mtrV) el.mtrE.textContent = mtrV = val;
      if (zone) el.mtrA.style.left = (clamp(k, 0, 1) * 100).toFixed(1) + '%'; else el.mtrB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`;
      if (z !== mtrZ) { mtrZ = z; if (zone) { el.mtrU.style.left = (zone[0] * 100).toFixed(1) + '%'; el.mtrU.style.width = ((zone[1] - zone[0]) * 100).toFixed(1) + '%'; } }
    }
    const obj = text => { el.objB.textContent = text; };
    // a sign that floats over the place everybody is going to (THE BAG, STAFF DOOR), kept inside the picture
    let mkT = '', mkOn = false;
    function mark(x, y, z, text) {
      if (x == null) { if (mkOn) { mkOn = false; el.mk.classList.remove('on'); } return; }
      const p = toScreen(x, y, z), W = innerWidth, H = innerHeight; if (p.z > 1) { mark(null); return; }
      if (text !== mkT) { mkT = text; el.mkB.textContent = text; } if (!mkOn) { mkOn = true; el.mk.classList.add('on'); }
      el.mk.style.transform = `translate(${clamp(p.x, W * 0.08, W * 0.92).toFixed(1)}px,${clamp(p.y, H * 0.24, H * 0.8).toFixed(1)}px) translate(-50%,-100%)`;
    }
    // the card a scene opens on: where we are, who does what, and who has read it. won: what the scene before it earned
    const whoLine = w => /^\d$/.test(w) ? w : w === 'ALL' ? 'EVERYONE' : w === 'ELSE' ? (n > 2 ? 'EVERYONE ELSE' : 'EVERYONE') : who(w).seat.name.toUpperCase();
    function card(m, won) {
      el.card.querySelector('em').innerHTML = `SCENE ${m.no} OF ${SCENES.length}${won ? `<span class="${won < 0 ? 'neg' : ''}">LAST SCENE ${won < 0 ? '−' : '+'}${money(Math.abs(won))}</span>` : ''}`;
      el.card.querySelector('h2').textContent = m.name; el.card.querySelector('p').textContent = m.story;
      const how = n === 1 && !/^\d$/.test(m.how[0][0]) ? m.how.filter(([w]) => w !== 'ELSE' || m.id !== 'buggy') : m.how; let was = '';
      el.card.querySelector('.how').innerHTML = how.map(([w, t]) => { const l = whoLine(w), same = l === was; was = l; return `<b class="${/^\d$/.test(w) ? 'num' : ''}">${same ? '' : esc(l)}</b><span>${esc(t)}</span>`; }).join('');
      el.cardR.innerHTML = ''; hud.classList.add('reading'); el.card.classList.add('on');
    }
    const _v3 = new THREE.Vector3();
    const toScreen = (x, y, z) => { _v3.set(x, y, z).project(camera); return { x: (_v3.x * 0.5 + 0.5) * innerWidth, y: (0.5 - _v3.y * 0.5) * innerHeight, z: _v3.z }; };
    let tagsOn = true; const TG = [], PL = [];
    function paintTags(dt = 1 / 60) {
      TG.length = 0; PL.length = 0;
      for (const c of C) {
        if (!tagsOn || !c.ch.root.visible || c.hideTag) { c.el.style.opacity = 0; c._oy = null; continue; }
        const r = c.ch.root, p = toScreen(r.position.x, r.position.y + c.ch.height * r.scale.y + 0.25, r.position.z);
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
    // crosshairs, one per crook, for the scenes where everybody shoots or throws at the screen
    function xhairs(on, sym = '◆') {
      el.xhs.innerHTML = on ? C.map(c => `<div class="xh" style="--pc:${esc(c.col)}" data-s="${esc(sym)}"><b>${esc(c.seat.name)}</b></div>`).join('') : '';
      C.forEach((c, k) => { c.xh = on ? el.xhs.children[k] : null; if (c.xh) c.xh.style.transform = 'translate(-20vw,0)'; c.hx = innerWidth * (0.3 + 0.4 * ((k + 0.5) / n)); c.hy = innerHeight * (0.45 + 0.08 * (k % 2)); });
    }
    function moveX(c, dt, sp = 0.95) { const W = innerWidth, H = innerHeight; c.hx = clamp(c.hx + c.I.x * sp * H * dt, W * 0.03, W * 0.97); c.hy = clamp(c.hy - c.I.y * sp * H * dt, H * 0.1, H * 0.88); if (c.xh) c.xh.style.transform = `translate(${c.hx.toFixed(1)}px,${c.hy.toFixed(1)}px)`; }
    const fireX = c => { if (!c.xh) return; c.xh.classList.remove('fire'); void c.xh.offsetWidth; c.xh.classList.add('fire'); };
    // a bot's crosshair toward a screen point; answers a stick and whether it is on target
    function aimBot(c, px, py) { const H = innerHeight, dx = px - c.hx, dy = py - c.hy, d = Math.hypot(dx, dy), wob = c.k.wob ??= rnd() * 6; return { x: clamp(dx / (H * 0.12), -1, 1) + Math.sin(T * 3 + wob) * 0.1, y: clamp(-dy / (H * 0.12), -1, 1), on: d < H * 0.05 }; }
    const xtra = html => { el.xtra.innerHTML = html; el.xtra.className = 'xtra' + (html ? ' on' : ''); };

    // ================= casino security and the like: instanced, one draw call per kind =================
    const botsM = new THREE.InstancedMesh(keep(botGeo()), ISKIN, 6), roversM = new THREE.InstancedMesh(keep(roverGeo()), ISKIN, 8), guestsM = new THREE.InstancedMesh(keep(guestGeo()), ISKIN, 8);
    for (const m of [botsM, roversM, guestsM]) { m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); }
    // things: [{x, y, z, face, tilt, roll, sc}] drawn into a mesh
    function drawPeople(mesh, list) { let k = 0; for (const p of list) { if (p.hide || k >= mesh.instanceMatrix.count) continue; _o.position.set(p.x, p.y || 0, p.z); _o.rotation.set(p.tilt || 0, p.face || 0, p.roll || 0, 'YXZ'); _o.scale.setScalar(p.sc || 1); _o.updateMatrix(); mesh.setMatrixAt(k++, _o.matrix); } mesh.count = k; mesh.instanceMatrix.needsUpdate = true; }
    // blinking lights: warning lights, eyes, light bars. [{x, y, z, c: 0 red / 1 blue / 2 amber, ph, s}]
    const flashM = new THREE.InstancedMesh(keep(ball(0.22, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })), 40); flashM.frustumCulled = false; flashM.count = 0; scene.add(flashM);
    const LIT = [new THREE.Color(0xff2a2a), new THREE.Color(0x2a6bff), new THREE.Color(0xffb02a), new THREE.Color(0x3dff8a)], DIM = new THREE.Color(0x202028);
    function drawFlash(list) { let k = 0; for (const f of list) { if (k >= 40) break; _o.position.set(f.x, f.y, f.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(f.s || 1); _o.updateMatrix(); flashM.setMatrixAt(k, _o.matrix); const on = f.on ?? Math.sin(T * 12 + (f.ph || 0)) > 0; flashM.setColorAt(k, on ? LIT[f.c || 0] : DIM); k++; } flashM.count = k; flashM.instanceMatrix.needsUpdate = true; if (flashM.instanceColor) flashM.instanceColor.needsUpdate = true; }
    // vision cones on the floor (a bot's eye): [{x, z, face, r, a}] one draw call
    const coneM = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 20, -0.5, 1.0).rotateX(-PI / 2).rotateY(PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.2, depthWrite: false, fog: false })), 6);
    coneM.frustumCulled = false; coneM.count = 0; scene.add(coneM);
    function drawCones(list) { let k = 0; for (const q of list) { _o.position.set(q.x, (q.y || 0) + 0.04, q.z); _o.rotation.set(0, q.face, 0); _o.scale.set(q.r, 1, q.r); _o.updateMatrix(); coneM.setMatrixAt(k, _o.matrix); coneM.setColorAt(k, q.hot ? LIT[0] : LIT[2]); k++; } coneM.count = k; coneM.instanceMatrix.needsUpdate = true; if (coneM.instanceColor) coneM.instanceColor.needsUpdate = true; }

    // flat rings: the green ones the lander steers through, the red ones that warn of a rock. [{x, y, z, s, col, tilt}] one draw call
    const ringM = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.88, 1, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false, transparent: true, opacity: 0.9, depthWrite: false })), 24);
    ringM.frustumCulled = false; ringM.count = 0; ringM.setColorAt(0, WHITE); scene.add(ringM);
    function drawRings(list) { let k = 0; for (const r of list) { if (!r.s || k >= 24) continue; _o.position.set(r.x, r.y, r.z); _o.rotation.set(r.tilt || 0, 0, 0); _o.scale.setScalar(r.s); _o.updateMatrix(); ringM.setMatrixAt(k, _o.matrix); ringM.setColorAt(k++, _c.set(r.col)); } ringM.count = k; ringM.instanceMatrix.needsUpdate = true; ringM.instanceColor.needsUpdate = true; }

    // the rocket (which is also the lander), the buggy, and the pods (instanced, tinted per crook) with their glass tops
    const RK = makeRocket(keep); RK.root.visible = false; scene.add(RK.root);
    const BG = makeBuggy(); BG.root.visible = false; scene.add(BG.root);
    const podM = new THREE.InstancedMesh(keep(podGeo()), ISKIN, 7), podGlass = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.98, 16, 8, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.3, depthWrite: false })), 7);
    const chuteM = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(2.2, 16, 6, 0, PI * 2, 0, PI / 2.6).scale(1, 0.7, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })), 7);
    const glowM = new THREE.InstancedMesh(keep(cone(1, 1, 14, true).translate(0, -0.5, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })), 8);
    for (const m of [podM, podGlass, chuteM, glowM]) { m.frustumCulled = false; m.count = 0; scene.add(m); } podM.castShadow = true; podGlass.renderOrder = 2;
    C.forEach((c, k) => { podM.setColorAt(k, new THREE.Color(c.col).lerp(WHITE, 0.35)); chuteM.setColorAt(k, new THREE.Color(c.col)); });

    // ================= the sets: each built the first time a scene needs it =================
    const sets = {}, BUILD = {};
    // the next scene's sets are built as this one starts, hidden, and their shaders made on the side while it plays: built at
    // the cut itself, a set's new shaders held the picture up there
    function prep(i) { const m = SCENES[i + 1], N = m && sc[m.id]; if (!N || !N.sets) return; for (const k of N.sets) if (BUILD[k] && !sets[k]) { const g = sets[k] = BUILD[k](); g.visible = false; scene.add(g); ctx.ready(g, scene, camera); } }
    function setsOn(list) {
      for (const k in sets) sets[k].visible = list.includes(k);
      for (const k of list) if (BUILD[k] && !sets[k]) { sets[k] = BUILD[k](); scene.add(sets[k]); }
      RK.root.visible = list.includes('rocket'); BG.root.visible = list.includes('buggy');
    }
    const plane = (w, h, mat, p, r = [-PI / 2, 0, 0]) => { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), mat); m.position.set(...p); m.rotation.set(...r); m.receiveShadow = true; return m; };
    const sign = (w, h, pw, ph, draw, p, r = [0, 0, 0], basic = true) => { const t = keep(canvasTex(pw, ph, draw)); const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(basic ? new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }))); m.position.set(...p); m.rotation.set(...r); return m; };
    const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); own.push(GLOW); // neon: merged shapes that light themselves

    // ----- the backyard: grass, a shed with the plan on a whiteboard, a table with the casino's blueprint, string lights, a pool, palm trees, the launch pad -----
    const POOL = { x: -8.5, z: 2.5, w: 6.4, d: 4.2 }, PADXZ = { x: 9, z: -5 };
    let cashPile = null, waterM = null;
    BUILD.yard = () => {
      const g = new THREE.Group();
      g.add(plane(80, 60, keep(new THREE.MeshStandardMaterial({ map: keep(canvasTex(128, 128, (x, w, h) => { const r = texRnd(9); x.fillStyle = '#2f4a2a'; x.fillRect(0, 0, w, h); for (let k = 0; k < 700; k++) { x.fillStyle = r() < 0.5 ? '#3a5a32' : '#263f22'; x.fillRect(r() * w, r() * h, 2, 3); } }, [16, 12])), roughness: 1 })), [0, 0, -10]));
      const s = shapes(), WD = 0x7a5a3a, SH = 0x8a6a4a, K = 0x1b1d22, CON = 0x8a8d92;
      // the shed: back wall, sides, roof, and the plan on a whiteboard
      s.add(box(9, 4.2, 0.2), SH, [-1, 2.1, -6.2]).add(box(0.2, 4.2, 4), SH, [-5.5, 2.1, -4.2]).add(box(0.2, 4.2, 4), SH, [3.5, 2.1, -4.2]).add(box(9.6, 0.2, 4.6), 0x5a3a2a, [-1, 4.3, -4.2], [0.12, 0, 0]);
      for (let x = -5; x < 3.5; x += 0.6) s.add(box(0.04, 4.2, 0.05), 0x6a4a2a, [x, 2.1, -6.08]);
      s.add(box(3.6, 0.12, 2.4), WD, [0, 0.95, 0]); for (const x of [-1.6, 1.6]) for (const z of [-1, 1]) s.add(box(0.12, 0.95, 0.12), 0x4a3a2a, [x, 0.47, z]);
      for (let k = 0; k < 4; k++) s.add(box(0.9, 0.08, 0.9), 0xc8a26a, [-1.1 + (k % 2) * 0.12, 1.05 + k * 0.08, 0.6], [0, k * 0.3, 0]);
      s.add(cyl(0.3, 0.3, 0.9, 12), 0xd8282e, [3.0, 0.45, -3.8]).add(cyl(0.3, 0.3, 0.9, 12), 0xf2efe8, [3.0, 0.45, -3.0]).add(box(1.2, 0.8, 0.8), 0x3a7bd5, [-4.5, 0.4, -3.5]);
      // the fence, the palms, the pad
      for (let x = -30; x <= 30; x += 1.2) s.add(box(0.14, 1.8, 0.1), 0x9a8a6a, [x, 0.9, -14]);
      s.add(box(60, 0.12, 0.08), 0x9a8a6a, [0, 1.5, -13.95]).add(box(60, 0.12, 0.08), 0x9a8a6a, [0, 0.5, -13.95]);
      for (const [px, pz, h] of [[-14, -9, 7], [15, -10, 8], [-17, 6, 6.5], [16, 5, 7]]) { s.add(cyl(0.22, 0.32, h, 8), 0x7a6a4a, [px, h / 2, pz], [0.06, 0, 0.05]); for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2; s.add(box(0.5, 0.06, 2.6), 0x2f7a3a, [px + Math.sin(a) * 1.1, h - 0.1, pz + Math.cos(a) * 1.1], [-0.35, a, 0]); } }
      s.add(cyl(3.2, 3.4, 0.3, 20), CON, [PADXZ.x, 0.15, PADXZ.z]);
      for (let k = 0; k < 4; k++) { const y = 1.5 + k * 3; s.add(box(0.14, 3, 0.14), 0xd8282e, [PADXZ.x + 2.4, y, PADXZ.z - 1.2]).add(box(0.14, 3, 0.14), 0xd8282e, [PADXZ.x + 3.4, y, PADXZ.z - 1.2]).add(box(1.1, 0.1, 0.1), 0xd8282e, [PADXZ.x + 2.9, y + 1.4, PADXZ.z - 1.2]); }
      // the pool: a tiled edge round blue water
      s.add(box(POOL.w + 0.8, 0.16, 0.4), 0xe8e4da, [POOL.x, 0.08, POOL.z - POOL.d / 2 - 0.2]).add(box(POOL.w + 0.8, 0.16, 0.4), 0xe8e4da, [POOL.x, 0.08, POOL.z + POOL.d / 2 + 0.2]).add(box(0.4, 0.16, POOL.d), 0xe8e4da, [POOL.x - POOL.w / 2 - 0.2, 0.08, POOL.z]).add(box(0.4, 0.16, POOL.d), 0xe8e4da, [POOL.x + POOL.w / 2 + 0.2, 0.08, POOL.z]);
      s.add(box(1.4, 0.5, 0.7), 0xd8d4ca, [POOL.x + 4.4, 0.25, POOL.z - 2.6]).add(box(1.6, 0.12, 0.7), 0x3fb8a8, [POOL.x + 4.4, 0.55, POOL.z - 2.6]);
      g.add(s.mesh(SKIN, true));
      waterM = plane(POOL.w, POOL.d, keep(new THREE.MeshStandardMaterial({ color: 0x2ab8e8, roughness: 0.1, metalness: 0.2, emissive: 0x0a4a6a, emissiveIntensity: 0.6 })), [POOL.x, 0.05, POOL.z]); g.add(waterM);
      // string lights and the bulb glow: neon shapes that light themselves
      const gl = shapes(); for (let k = 0; k <= 16; k++) { const u = k / 16, x = -5 + u * 9, y = 4.0 - Math.sin(u * PI) * 0.6; gl.add(ball(0.09, 6, 4), [0xffd23a, 0xff6a2b, 0x3dff8a, 0x3aa8ff][k % 4], [x, y, -2.0]); }
      g.add(new THREE.Mesh(gl.geo(), GLOW));
      g.add(plane(3.3, 2.1, keep(new THREE.MeshStandardMaterial({ map: keep(canvasTex(660, 420, (x, w, h) => {
        x.fillStyle = '#1b2a5a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6aa6ff44'; x.lineWidth = 1; for (let i = 0; i < w; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 22) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
        x.strokeStyle = '#e8f2ff'; x.lineWidth = 4; x.beginPath(); x.arc(330, 250, 150, PI, 0); x.stroke(); x.beginPath(); x.moveTo(170, 250); x.lineTo(490, 250); x.stroke(); x.strokeRect(440, 210, 50, 40); x.beginPath(); x.arc(250, 225, 22, 0, 7); x.stroke();
        x.fillStyle = '#e8f2ff'; x.font = '900 28px Oxanium, sans-serif'; x.fillText('LUNA ROYALE · CASINO & SPA', 40, 50); x.font = '700 18px Oxanium'; x.fillText('VAULT', 440, 280); x.fillText('VALET', 60, 330); x.fillText('SLOTS', 300, 200); x.fillText('POD BAY', 520, 360);
        x.strokeStyle = '#ff6a2b'; x.lineWidth = 5; x.setLineDash([12, 10]); x.beginPath(); x.moveTo(60, 310); x.lineTo(200, 250); x.lineTo(380, 230); x.lineTo(465, 230); x.lineTo(560, 340); x.stroke(); x.setLineDash([]); x.fillStyle = '#ff6a2b'; x.font = '900 40px Oxanium'; x.fillText('$$$', 400, 200);
      })), roughness: 0.9 })), [0, 1.02, 0]));
      g.add(sign(5, 2.6, 500, 260, (x, w, h) => { x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a2a2a'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6); x.fillStyle = '#d8282e'; x.font = '900 36px Oxanium, sans-serif'; x.fillText('THE PLAN', 20, 46); x.fillStyle = '#203c74'; x.font = '700 22px Oxanium'; ['1. GO TO MOON', '2. ROB CASINO', '3. LEAVE MOON', '4. DON\'T DIE', '5. POOL PARTY'].forEach((t, i) => x.fillText(t, 26, 86 + i * 33)); x.font = '60px serif'; x.fillText('🌕', 360, 150); }, [-1.2, 2.6, -6.05], [0, 0, 0], false));
      const cs = shapes(); cs.add(box(0.34, 0.12, 0.16), 0x57d26b).add(box(0.08, 0.125, 0.165), 0xe8e2cc); cashPile = new THREE.InstancedMesh(cs.geo(), ISKIN, 90); own.push(cashPile.geometry); cashPile.count = 0; cashPile.castShadow = true; g.add(cashPile);
      return g;
    };
    // ----- the sky over Florida on the way up: puffy clouds (instanced), a plane, birds, satellites -----
    let cloudM = null, junkM = null, balM = null;
    BUILD.sky = () => {
      const g = new THREE.Group();
      cloudM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 2)), keep(new THREE.MeshLambertMaterial({ color: 0xdfe6f4, emissive: 0x4a5068, emissiveIntensity: 0.5, transparent: true, opacity: 0.88 })), 40); cloudM.frustumCulled = false; cloudM.count = 0; g.add(cloudM);
      const j = shapes(); // a satellite: a box with two panels and a dish
      j.add(box(0.9, 0.9, 0.9), 0xd8c070, [0, 0, 0]).add(box(2.6, 0.05, 0.9), 0x203c74, [-1.8, 0, 0]).add(box(2.6, 0.05, 0.9), 0x203c74, [1.8, 0, 0]).add(cyl(0.45, 0.1, 0.2, 12), 0xe8e4da, [0, 0.6, 0]);
      junkM = new THREE.InstancedMesh(j.geo(), ISKIN, 10); own.push(junkM.geometry); junkM.frustumCulled = false; junkM.count = 0; g.add(junkM);
      const bl = shapes(); // a hot-air balloon: striped envelope (tinted per balloon), ropes and a wicker basket
      bl.add(new THREE.SphereGeometry(1.5, 14, 10), (x, y, z) => (Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? 0xffffff : 0xc8c8c8), [0, 2.2, 0], [0, 0, 0], [1, 1.15, 1])
        .add(cone(0.95, 1.0, 14), (x, y, z) => (Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? 0xffffff : 0xc8c8c8), [0, 0.62, 0], [Math.PI, 0, 0])
        .add(box(0.04, 0.7, 0.04), 0x6a5a48, [-0.3, -0.12, -0.3]).add(box(0.04, 0.7, 0.04), 0x6a5a48, [0.3, -0.12, 0.3]).add(box(0.04, 0.7, 0.04), 0x6a5a48, [0.3, -0.12, -0.3]).add(box(0.04, 0.7, 0.04), 0x6a5a48, [-0.3, -0.12, 0.3])
        .add(box(0.7, 0.5, 0.7), 0x6a4a2a, [0, -0.7, 0]);
      balM = new THREE.InstancedMesh(bl.geo(), ISKIN, 10); own.push(balM.geometry); balM.frustumCulled = false; balM.count = 0; g.add(balM);
      return g;
    };
    // ----- the moon outside the casino: grey dust to the horizon, craters, boulders, the dome with its neon, the valet pad -----
    const PAD = { x: 0, w: 6.4 };
    let surfTex = null;
    BUILD.surface = () => {
      const g = new THREE.Group(); surfTex = regolith([60, 60]);
      g.add(plane(600, 600, keep(new THREE.MeshStandardMaterial({ map: surfTex, roughness: 1 })), [0, 0, -150]));
      const s = shapes(), r = texRnd(21);
      for (let k = 0; k < 26; k++) { const a = k / 26 * PI * 2, d = 230 + r() * 40, h = 14 + r() * 30; s.add(cone(30 + r() * 30, h, 7), (x, y) => (y > h * 0.2 ? 0x9a9894 : 0x7a7874), [Math.sin(a) * d, h / 2 - 2, Math.cos(a) * d - 60], [0, r() * 3, 0]); }
      g.add(s.mesh(SKIN, false));
      return g;
    };
    let domeNeon = null;
    BUILD.dome = () => {
      const g = new THREE.Group(), s = shapes(), r = texRnd(4), AL = 0xb8bec6;
      for (let k = 0; k < 18; k++) { const x = (r() - 0.5) * 120, z = -10 - r() * 90; if (Math.abs(x - PAD.x) < 12 && z > -30) continue; const rr = 2 + r() * 5; s.add(torus(rr, rr * 0.22, 20), 0xa8a6a0, [x, 0, z], [PI / 2, 0, 0], [1, 1, 0.4]); }
      for (let k = 0; k < 30; k++) { const x = (r() - 0.5) * 140, z = 8 - r() * 100; if (Math.abs(x - PAD.x) < 9 && z > -20) continue; s.add(new THREE.DodecahedronGeometry(0.4 + r() * 1.4, 0), 0x86847e, [x, 0.2, z], [r() * 3, r() * 3, 0]); }
      // the casino dome: a ring wall and a glass dome over it, far back
      s.add(cyl(34, 34, 4, 48, true), 0xd8d4ca, [0, 2, -70]).add(cyl(34.6, 34.6, 0.6, 48), 0x241a3a, [0, 0.3, -70]);
      // the casino itself under the glass: towers with lit windows (bare, the floor of the dome looked like the place to land)
      const TOW = [[0, 24, 12], [-13, 17, 9], [13, 19, 9], [-23, 10, 8], [23, 11, 8], [-7, 13, 7], [8, 12, 7]]; for (const [x, h, w] of TOW) s.add(box(w, h, 8), 0x3a2458, [x, h / 2, -66 - Math.abs(x) * 0.2]).add(box(w + 0.8, 0.7, 8.8), 0xd8a83a, [x, h, -66 - Math.abs(x) * 0.2]);
      // the valet pad: a disc with stripes, two light poles, a little booth
      s.add(cyl(PAD.w / 2 + 0.6, PAD.w / 2 + 0.8, 0.3, 28), 0x50555e, [PAD.x, 0.15, 0]).add(box(1.6, 2.2, 1.6), 0xd8282e, [PAD.x + 6.5, 1.1, -2.5]).add(box(1.8, 0.2, 1.8), 0xf2c230, [PAD.x + 6.5, 2.3, -2.5]);
      for (const sd of [-1, 1]) s.add(cyl(0.08, 0.1, 5, 8), AL, [PAD.x + sd * (PAD.w / 2 + 1.6), 2.5, -1]);
      g.add(s.mesh(SKIN, true));
      const glass = new THREE.Mesh(keep(new THREE.SphereGeometry(34, 40, 16, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.5, depthWrite: false }))); glass.position.set(0, 4, -70); g.add(glass);
      const nn = shapes(); nn.add(torus(34.2, 0.18, 64), 0xff4fd8, [0, 4.1, -70], [PI / 2, 0, 0]).add(cyl(PAD.w / 2 + 0.05, PAD.w / 2 + 0.05, 0.32, 28, true), 0x3dff8a, [PAD.x, 0.16, 0]);
      for (let k = 0; k < 9; k++) nn.add(box(0.5, 0.04, 0.12), 0xf2c230, [PAD.x - 2.4 + k * 0.6, 0.32, 0]);
      for (const [x, h, w] of TOW) for (let y = 3; y < h - 1; y += 2.2) for (let k = 0; k < w - 2; k += 1.6) if (r() < 0.75) nn.add(box(0.9, 1.0, 0.1), r() < 0.7 ? 0xffd98a : 0xff8ae0, [x - w / 2 + 1.4 + k, y, -61.9 - Math.abs(x) * 0.2]);
      nn.add(torus(PAD.w / 2 + 1.1, 0.16, 40), 0x3dff8a, [PAD.x, 0.2, 0], [PI / 2, 0, 0]);
      domeNeon = new THREE.Mesh(nn.geo(), GLOW); g.add(domeNeon);
      g.add(sign(26, 5, 1024, 200, (x, w, h) => { x.shadowColor = '#ff4fd8'; x.shadowBlur = 24; x.fillStyle = '#ffd6f4'; x.font = '900 150px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.fillText('LUNA ROYALE', w / 2, 160, w - 20); }, [0, 15, -35.5]));
      g.add(sign(5, 1.2, 400, 96, (x, w, h) => { x.fillStyle = '#3dff8a'; x.font = '900 74px Oxanium'; x.textAlign = 'center'; x.fillText('VALET', w / 2, 76); }, [PAD.x, 0.33, 2.2], [-PI / 2, 0, 0]));
      return g;
    };
    // ----- the casino floor: a carpet, rows of slot machines, the roulette wheel, the blackjack table, a bar, a glass dome with the Earth in it -----
    const SLOTS = [], AIRLOCK = { x: 10.6, z: -6.2 }, ROULETTE = { x: -3.2, z: 0.4 }, BLACKJACK = { x: 4.6, z: 0.6 };
    for (const z of [-3.4, 3.6]) for (let x = -8.4; x <= 7.2; x += 1.6) if (!(z > 0 && Math.abs(x) < 1.4)) SLOTS.push({ x, z, face: z < 0 ? 0 : PI });
    let wheel = null, slotGlow = null;
    BUILD.casino = () => {
      const g = new THREE.Group();
      g.add(plane(28, 18, keep(new THREE.MeshStandardMaterial({ map: keep(canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#3a0f3a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d8a83a'; x.lineWidth = 3; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(w / 2, h / 2, 12 + i * 14, 0, 7); x.stroke(); } x.fillStyle = '#ff4fd8'; for (const [a, b] of [[0, 0], [w, 0], [0, h], [w, h]]) { x.beginPath(); x.arc(a, b, 10, 0, 7); x.fill(); } }, [10, 6.5])), roughness: 0.95 })), [0, 0, 0]));
      const s = shapes(), K = 0x15171b, GD = 0xd8a83a, R = 0x8a1a2a, WD = 0x5a3a22, FL = 0x1f6a3a;
      for (const sl of SLOTS) { const f = sl.face, dz = f ? -1 : 1; s.add(box(1.0, 1.9, 0.8), 0x6a6f78, [sl.x, 0.95, sl.z]).add(box(1.04, 0.3, 0.84), GD, [sl.x, 1.95, sl.z]).add(box(0.9, 0.35, 0.2), K, [sl.x, 0.9, sl.z + dz * 0.45], [-0.3 * dz, 0, 0]).add(box(0.06, 0.5, 0.06), 0x888888, [sl.x + 0.55, 1.3, sl.z]).add(ball(0.08, 8, 6), 0xd8282e, [sl.x + 0.55, 1.58, sl.z]).add(cyl(0.22, 0.22, 0.55, 10), 0x2a2d33, [sl.x, 0.27, sl.z + dz * 0.75]); }
      // roulette: a table and the wheel well; blackjack: a half-moon of felt
      s.add(box(3.6, 0.9, 1.9), WD, [ROULETTE.x, 0.45, ROULETTE.z]).add(box(3.7, 0.08, 2.0), FL, [ROULETTE.x, 0.92, ROULETTE.z]).add(cyl(0.75, 0.75, 0.2, 24), GD, [ROULETTE.x - 1.0, 0.98, ROULETTE.z]);
      s.add(cyl(1.6, 1.6, 0.9, 24, false), WD, [BLACKJACK.x, 0.45, BLACKJACK.z], [0, 0, 0], [1, 1, 0.65]).add(cyl(1.65, 1.65, 0.08, 24), FL, [BLACKJACK.x, 0.92, BLACKJACK.z], [0, 0, 0], [1, 1, 0.65]);
      // the bar along the left, the stage at the back, the walls and the airlock
      s.add(box(1.2, 1.1, 8), WD, [-12.2, 0.55, 0]).add(box(1.3, 0.08, 8.1), 0x2a2a2a, [-12.2, 1.12, 0]);
      for (let k = 0; k < 8; k++) s.add(cyl(0.08, 0.1, 0.4, 8), [0x3a8a44, 0xc8a26a, 0x8a2a2a][k % 3], [-13.2, 1.6 + (k % 2) * 0.6, -3.5 + k]);
      s.add(box(28, 6, 0.4), 0x2a1030, [0, 3, -8.9]).add(box(0.4, 6, 18), 0x2a1030, [-13.9, 3, 0]).add(box(0.4, 6, 18), 0x2a1030, [13.9, 3, 0]).add(box(28, 0.3, 0.5), GD, [0, 5.9, -8.7]);
      s.add(box(6, 0.5, 2.6), 0x3a1a4a, [-3, 0.25, -7.4]).add(box(2.6, 3.2, 0.3), 0x6a6f78, [AIRLOCK.x, 1.6, -8.6]).add(box(2.9, 0.3, 0.34), 0xf2c230, [AIRLOCK.x, 3.3, -8.6]);
      for (let k = 0; k < 8; k++) s.add(box(0.35, 0.08, 0.32), k % 2 ? 0xf2c230 : K, [AIRLOCK.x - 1.2 + k * 0.34, 0.04, -7.9]);
      g.add(s.mesh(SKIN, true));
      // glass dome over the top, with the Earth hanging in it (the EARTH group is placed by the scene)
      const glass = new THREE.Mesh(keep(new THREE.SphereGeometry(20, 32, 12, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.12, roughness: 0.05, side: THREE.BackSide, depthWrite: false }))); glass.position.y = 6; g.add(glass);
      // neon: slot screens, the ring round the dome, the roulette numbers
      const nn = shapes(); for (const sl of SLOTS) { const dz = sl.face ? -1 : 1; nn.add(box(0.74, 0.5, 0.04), [0xff4fd8, 0x3dff8a, 0xffd23a, 0x3aa8ff][((sl.x + 9) / 1.6 | 0) % 4], [sl.x, 1.4, sl.z + dz * 0.41]).add(box(0.98, 0.08, 0.86), 0xffe680, [sl.x, 2.14, sl.z]); }
      nn.add(torus(19.9, 0.14, 64), 0xff4fd8, [0, 6.05, 0], [PI / 2, 0, 0]).add(torus(19.9, 0.1, 64), 0x3aa8ff, [0, 5.75, 0], [PI / 2, 0, 0]).add(box(2.4, 0.1, 0.36), 0xff3030, [AIRLOCK.x, 3.5, -8.4]);
      for (let x = -13; x <= 13; x += 1.3) nn.add(ball(0.08, 6, 4), x % 2.6 < 1.3 ? 0xffd23a : 0xff4fd8, [x, 5.6, -8.65]);
      slotGlow = new THREE.Mesh(nn.geo(), GLOW); g.add(slotGlow);
      const w = shapes(); w.add(cyl(0.68, 0.68, 0.06, 37), (x, y, z) => (Math.floor((Math.atan2(z, x) + PI) / (PI * 2) * 37) % 2 ? 0xd8282e : 0x15171b), [0, 0, 0]).add(cyl(0.25, 0.25, 0.1, 12), GD, [0, 0.03, 0]).add(box(0.6, 0.04, 0.04), GD, [0, 0.08, 0]);
      wheel = w.mesh(SKIN, false); wheel.position.set(ROULETTE.x - 1.0, 1.1, ROULETTE.z); g.add(wheel);
      g.add(sign(10, 1.8, 1024, 184, (x, w, h) => { x.shadowColor = '#ff4fd8'; x.shadowBlur = 22; x.fillStyle = '#ffe0f6'; x.font = '900 130px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.fillText('LUNA ROYALE', w / 2, 140, w - 20); }, [-1, 3.7, -8.65]));
      g.add(sign(2.6, 0.6, 320, 72, (x, w, h) => { x.fillStyle = '#f2c230'; x.fillRect(0, 0, w, h); x.fillStyle = '#15171b'; x.font = '900 40px Oxanium'; x.textAlign = 'center'; x.fillText('STAFF DOOR', w / 2, 50, w - 10); }, [AIRLOCK.x, 2.8, -8.43]));
      return g;
    };
    // ----- the zero-g vault: a cutaway room. Gold shelves on the back wall, the round door open on the left, the bag net beside it -----
    const VB = { x0: -9, x1: 9, y0: 0.4, y1: 8.2 }, BAG = { x: -7.6, y: 1.6 };
    let bagM = null, lootBar = null, lootChip = null, sentM = null;
    BUILD.vault = () => {
      const g = new THREE.Group(), s = shapes(), ST = 0x8a9098, ST2 = 0x6a7078, GD = 0xd8a83a;
      s.add(box(20, 0.4, 6), ST2, [0, -0.2, 0]).add(box(20, 0.4, 6), ST2, [0, 8.8, 0]).add(box(20, 9, 0.4), (x, y) => (Math.floor(x) % 2 ? ST : 0x7a8088), [0, 4.3, -3]).add(box(0.4, 9, 6), ST, [10, 4.3, 0]);
      for (let y = 1.5; y < 8; y += 2.2) { s.add(box(15, 0.12, 1.2), 0x50555e, [1.5, y, -2.3]); for (let x = -5; x < 8.5; x += 0.8) s.add(box(0.6, 0.3, 0.9), (x * 7 | 0) % 3 ? GD : 0x57d26b, [x, y + 0.21, -2.3]); }
      s.add(cyl(2.2, 2.2, 0.8, 28), 0xb8bec6, [-10.2, 4, 2.2], [0, 0.9, PI / 2]).add(torus(2.25, 0.18, 28), 0x6a7078, [-10.2, 4, 2.2], [0, PI / 2 + 0.9, 0]);
      for (let k = 0; k < 6; k++) s.add(box(0.2, 0.2, 0.6), 0x2a2d33, [-9.6, 4 + Math.sin(k) * 1.6, Math.cos(k) * 1.6 - 0.2]);
      s.add(box(0.4, 9, 2.2), ST, [-10, 4.3, -2.0]);
      g.add(s.mesh(SKIN, true));
      const b = shapes(); b.add(torus(0.9, 0.08, 20), 0x3a3d44, [0, 0.6, 0], [PI / 2, 0, 0]).add(cyl(0.9, 0.5, 1.3, 16, true), 0x2a2a2a, [0, 0, 0]).add(cyl(0.04, 0.04, 2.4, 6), 0x888888, [0.95, -0.3, 0], [0, 0, 0.2]);
      bagM = b.mesh(SKIN, false); bagM.material = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); bagM.position.set(BAG.x, BAG.y, 0.6); g.add(bagM);
      lootBar = new THREE.InstancedMesh(keep(box(0.7, 0.24, 0.34)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.6 })), 24);
      lootChip = new THREE.InstancedMesh(keep(cyl(0.3, 0.3, 0.42, 14)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })), 24);
      sentM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.5, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.4, metalness: 0.6, emissive: 0xff2020, emissiveIntensity: 0.35 })), 4);
      for (const m of [lootBar, lootChip, sentM]) { m.frustumCulled = false; m.count = 0; m.castShadow = true; g.add(m); }
      g.add(sign(6, 0.9, 600, 90, (x, w, h) => { x.fillStyle = '#d8a83a'; x.font = '900 70px Oxanium'; x.textAlign = 'center'; x.fillText('HOUSE MONEY', w / 2, 72); }, [1.5, 8.3, -2.75]));
      return g;
    };
    // ----- the diamond room: a round floor, the pedestal, the glass case, three lock rings, the hacker's console -----
    let gem = null, caseM = null, rings = [], beamL = null;
    BUILD.dvault = () => {
      const g = new THREE.Group(), s = shapes(), ST = 0x2a2e38, GD = 0xd8a83a;
      s.add(cyl(9, 9, 0.3, 40), (x, y, z) => (Math.hypot(x, z) % 2 < 0.08 ? GD : ST), [0, -0.15, -1]).add(inside(cyl(9.2, 9.2, 7, 40, true)), (x, y, z) => (y > 2.6 && y < 2.9 ? GD : 0x262a33), [0, 3.4, -1]);
      s.add(cyl(0.9, 1.1, 1.2, 16), 0x3a3f4a, [0, 0.6, -1]).add(cyl(1.15, 1.15, 0.1, 16), GD, [0, 1.25, -1]);
      s.add(box(1.8, 1.1, 0.8), 0x3a3d44, [5.6, 0.55, -2.4], [0, -0.7, 0]).add(box(1.6, 0.9, 0.06), 0x1a1c20, [5.4, 1.4, -2.75], [-0.4, -0.7, 0]);
      for (let k = 1; k < 12; k++) { const a = k / 12 * PI * 2; /* (none at 0: that one stands right in front of the camera) */ s.add(box(0.5, 7, 0.4), 0x3a3f4a, [Math.sin(a) * 8.8, 3.4, -1 + Math.cos(a) * 8.8], [0, a, 0]); }
      g.add(s.mesh(SKIN, true));
      caseM = new THREE.Mesh(keep(box(1.6, 1.9, 1.6)), keep(new THREE.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.3, depthWrite: false }))); caseM.position.set(0, 2.25, -1); g.add(caseM);
      gem = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.42, 0).scale(1, 1.3, 1)), keep(new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.05, metalness: 0.2, emissive: 0x4ab8ff, emissiveIntensity: 0.7, flatShading: true }))); gem.position.set(0, 2.1, -1); g.add(gem);
      rings = [1.25, 1.55, 1.85].map((r, k) => { const m = new THREE.Mesh(keep(torus(r, 0.07, 40, PI * 2 - 0.7)), keep(new THREE.MeshStandardMaterial({ color: [0xff4a3d, 0xffd23a, 0x3dff8a][k], roughness: 0.4, metalness: 0.5, emissive: [0xff4a3d, 0xffd23a, 0x3dff8a][k], emissiveIntensity: 0.25 }))); m.position.set(0, 2.2, -1); g.add(m); return m; });
      beamL = new THREE.Mesh(keep(box(1, 0.04, 0.04)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false }))); beamL.visible = false; g.add(beamL);
      return g;
    };
    // ----- the moon buggy's road: scrolling boulders, craters and ramps (instanced), the pod bay at the end -----
    let rockM = null, rampM = null, bayG = null;
    BUILD.plain = () => {
      const g = new THREE.Group();
      rockM = new THREE.InstancedMesh(keep(new THREE.DodecahedronGeometry(1, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x86847e, roughness: 1, flatShading: true })), 30);
      const rp = shapes(); rp.add(box(2.8, 0.2, 4), 0xf2c230, [0, 0.55, 0], [-0.28, 0, 0]).add(box(2.8, 1.1, 0.2), 0x3a3d44, [0, 0.55, -1.85]); rampM = new THREE.InstancedMesh(rp.geo(), ISKIN, 6); own.push(rampM.geometry);
      for (const m of [rockM, rampM]) { m.frustumCulled = false; m.count = 0; m.castShadow = true; g.add(m); }
      const b = shapes(); b.add(box(30, 9, 4), 0xd8d4ca, [0, 4.5, 0]).add(box(30, 0.6, 4.4), 0x6a6f78, [0, 9.2, 0]);
      for (const x of [-11, 0, 11]) b.add(box(3.6, 4.2, 4.4), 0x1a1c20, [x, 2.1, 0.2]).add(box(4.0, 0.3, 4.5), 0xf2c230, [x, 4.35, 0.2]);
      bayG = new THREE.Group(); bayG.add(b.mesh(SKIN, true));
      bayG.add(sign(12, 1.6, 960, 128, (x, w, h) => { x.fillStyle = '#3dff8a'; x.shadowColor = '#3dff8a'; x.shadowBlur = 18; x.font = '900 100px Oxanium'; x.textAlign = 'center'; x.fillText('ESCAPE POD BAY', w / 2, 104, w - 20); }, [0, 7.3, 2.25]));
      g.add(bayG); bayG.visible = false;
      return g;
    };
    // ----- space between the moon and home: tumbling rocks and floating cash -----
    let astM = null, brickM = null;
    BUILD.space = () => {
      const g = new THREE.Group(), ag = new THREE.IcosahedronGeometry(1, 1), pos = ag.attributes.position, r = texRnd(13);
      for (let i = 0; i < pos.count; i++) { const k = 0.75 + 0.5 * Math.abs(Math.sin(pos.getX(i) * 3.1 + pos.getY(i) * 2.3) * Math.cos(pos.getZ(i) * 2.7)); pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); } void r;
      ag.computeVertexNormals(); keep(ag);
      astM = new THREE.InstancedMesh(ag, keep(new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1, flatShading: true })), 46);
      const cb = shapes(); cb.add(box(0.9, 0.36, 0.5), 0x57d26b).add(box(0.2, 0.37, 0.51), 0xe8e2cc); brickM = new THREE.InstancedMesh(cb.geo(), ISKIN, 60); own.push(brickM.geometry);
      for (const m of [astM, brickM]) { m.frustumCulled = false; m.count = 0; g.add(m); }
      return g;
    };

    // ================= the scenes =================
    // A scene is: its set and a card that says what to do (it waits for READY on every phone), then the play, then two or
    // three seconds to see how it went. Nothing moves and no clock runs while the card is up.
    const sc = {}; let si = -1, S = null, st = 0, T = 0, ending = -1;
    let CARD = null; // the card that is up: { t, half, max, ready: Set of crooks }
    const human = c => !awake(c), slow = c => (c.missed || 0) >= 2; // (somebody who let two cards go by without a tap is not waited for)
    function pad(c) {
      if (!S) return; let ui;
      if (CARD) { // (the id is not `_ready`: the shell keeps that one for its own cards, and the tap never got here)
        const on = CARD.ready.has(c), m = S.m, jobs = ROLES.filter(r => does(c, r.id)), first = m.id === 'pitch';
        const lines = first ? jobs.map(r => r.job) : howFor(m, jobs.map(r => r.id), n <= 2 && isBurner(c));
        ui = { kind: 'pick', title: first ? `YOU ARE ${c.R.name}` : m.name, body: lines.join('\n\n'), sub: 'It starts once everyone is ready.', keep: true, sel: on ? '_rdy' : '', options: [{ id: '_rdy', label: on ? 'READY ✓' : 'I\'M READY', sub: on ? 'waiting for the others' : 'done reading', color: c.R.color }] };
      } else if (S.pad) ui = S.pad(c);
      if (ui) { ui.theme = { acc: c.R.color, bg: '#070A1A' }; ctx.screen(c.seat, ui); }
    }
    const padAll = () => C.forEach(pad);
    function status(c, msg) { if (c._st !== msg) { c._st = msg; ctx.status(c.seat, { msg }); } }
    function go(i) {
      if (S && S.exit) S.exit();
      if (i >= SCENES.length) { finish(); return; }
      for (const m of [botsM, roversM, guestsM, flashM, coneM, podM, podGlass, chuteM, glowM, ringM, RK.fl]) m.count = 0;
      CAM.shake = 0; scene.fog = new THREE.Fog(0x000000, ...NOFOG); clearFx(); STARS.visible = false; EARTH.visible = false; MOON.visible = false; helmets(false);
      const won = S ? take - S.take0 : 0, was = S && S.m;
      si = i; bigT = 0; subT = 0; el.big.classList.remove('on'); el.sub.classList.remove('on'); const m = SCENES[i]; S = sc[m.id]; S.m = m; S.len = m.len * LEN; S.take0 = take; st = 0; ending = -1; tagsOn = true; CAM.wfov = 50; CAM.rate = 3; xtra(''); meter(null); mark(null); xhairs(false); obj(m.obj); el.objI.textContent = `${m.no} OF ${SCENES.length} · ${m.name}`;
      for (const c of C) { c.stun = 0; c.k = {}; c.st = ''; c.y = 0; c.vx = c.vy = c.vz = 0; c.hideTag = false; c.noHelm = false; c.ch.st.squash = 0; c.ch.st.spin = 0; c.ch.st.y = 0; c.ch.st.vy = 0; c.ch.st.move = 'stand'; c.ch.root.scale.setScalar(1); c.ch.root.rotation.set(0, 0, 0); c.ch.root.visible = true; c.ch.body.rotation.z = 0; c.lab = ''; c.labT = 0; c.I = ZERO; hold(c, true); }
      RK.root.position.set(0, 0, 0); RK.root.rotation.set(0, 0, 0); RK.booster.visible = true; RK.booster.position.set(0, 0, 0); RK.booster.rotation.set(0, 0, 0); RK.legs.visible = false;
      BG.root.position.set(0, 0, 0); BG.root.rotation.set(0, 0, 0);
      hud.className = 'hud-moonheist sc-' + m.id;
      setsOn(S.sets); S.enter(); prep(i); CARD = m.how ? { t: 0, half: null, max: G.readMax, ready: new Set() } : null; S.step(0); snap(); flash(0.45, '#000'); if (i > 0) snd('mh-sting', 'ding', 0.45);
      if (CARD) card(m, was && was.id !== 'pitch' ? won : null); else { el.card.classList.remove('on'); if (S.start) S.start(); }
      for (const c of C) { pad(c); status(c, c.R.short); }
    }
    // the card goes: the scene starts
    function cardOff() {
      for (const c of C) if (human(c)) c.missed = CARD.ready.has(c) ? 0 : (c.missed || 0) + 1;
      CARD = null; el.card.classList.remove('on'); hud.classList.remove('reading'); if (S.m.id !== 'pitch') { big('GO!', '', 0.9, 'gold'); snd('mh-beep', 'click', 0.5); }
      if (S.start) S.start(); padAll();
    }
    function stepCard(dt) {
      CARD.t += dt; const wait = C.filter(c => human(c) && !slow(c)), r = wait.filter(c => CARD.ready.has(c)).length;
      if (CARD.half == null && r > wait.length / 2) CARD.half = CARD.t;
      // nobody here with a phone (a table of bots): long enough to look at it
      if (cardDone({ ready: r, of: wait.length, t: CARD.t, half: CARD.half, max: wait.length ? CARD.max : Math.min(CARD.max, 5) })) { cardOff(); return; }
      const left = Math.min(CARD.max - CARD.t, CARD.half == null ? 99 : CARD.half + READ.tail - CARD.t);
      const h = C.filter(human).map(c => `<span class="${CARD.ready.has(c) ? 'on' : ''}" style="--pc:${esc(c.col)}">${esc(c.seat.name)}</span>`).join('') + (left < 6.5 ? `<i>${Math.ceil(left)}</i>` : '');
      if (h !== CARD.h) { CARD.h = h; el.cardR.innerHTML = h; }
    }
    // the scene wraps up: after `delay` seconds the next one's card comes up
    const wrap = (delay = 2.6) => { if (ending < 0) { ending = st + delay; mark(null); } };
    function stepScene(dt) {
      if (CARD) { stepCard(dt); if (CARD) S.step(0); return; }
      st += dt; S.step(dt);
      if (ending < 0 && st >= S.len) { if (S.timeUp) S.timeUp(); if (ending < 0) wrap(); }
      if (ending >= 0 && st >= ending) go(si + 1);
    }
    const stick = (hint, ...buttons) => ({ kind: 'stick', hint, buttons: buttons.filter(Boolean) });
    const waitPad = (title, body = 'Watch the big screen.') => ({ kind: 'wait', title, body });
    const one = (label, sub) => ({ kind: 'one', label: { label, sub } });
    const HONK = { label: 'HONK', sub: 'just for fun' };
    function honk(c) { if (does(c, 'pilot') && !isBurner(c) && c.I.p0) { ctx.tone({ type: 'square', f0: 330, f1: 320, dur: 0.25, vol: 0.08 }); tag(c, 'HONK', 0.8); } }
    // the burners: whoever holds BURN in the rocket and the lander. Everyone but the pilot; in a crew of two the pilot burns too
    const burners = () => n > 2 ? C.filter(c => !does(c, 'pilot')) : C;
    const isBurner = c => burners().includes(c);
    // a bot answering a needle: it lets go above the goal and holds below it, each with its own nerve, so together they make a share
    function botBurn(c, want, have) { const b = c.k.bias ??= (rnd() - 0.5) * 0.12; if (c.k.on && have > want + 0.03 + b) c.k.on = false; else if (!c.k.on && have < want - 0.03 + b) c.k.on = true; return !!c.k.on; }

    // ---------- 1. THE PLAN: the backyard. The card has the plan, each phone its own job; then the crew picks a name ----------
    let crewName = 'THE CREW';
    sc.pitch = {
      sets: ['yard', 'rocket'],
      enter() {
        mood(0x0a1024, 0xffe2b0, 0x1a2a1a, 0.7); lightAt(0, 0, 0, 10, 0xffd9a0, 2.2, [1.5, 10, 3]); MOON.visible = true; MOON.position.set(-30, 46, -120); MOON.scale.setScalar(9); stars(true, 0.7);
        RK.root.position.set(PADXZ.x, 0.3, PADXZ.z);
        C.forEach((c, k) => { const a = PI / 2 + (k + 0.5) / n * PI * 2; c.x = Math.cos(a) * 2.7; c.z = Math.sin(a) * 2.0 + 0.2; c.face = Math.atan2(-c.x, -c.z); c.pick = -1; c.k.opts = namesFor(rnd); tag(c, c.R.short, 1e6); });
        S.ph = 'name'; S.pt = 0; S.order = []; S.len = 999; S.half = null;
        aim(V(-4.4, 5.4, 9.6), V(-3.0, 0.9, 0), 2); CAM.wfov = 44; // (the crew stands right of the card)
      },
      start() { aim(V(0, 6.6, 8.6), V(0, 0.8, 0), 3); paintNames(); say('', 'Pick a crew name on your phone.'); },
      pad(c) {
        if (S.ph === 'name') return { kind: 'pick', title: 'Name the crew', body: 'The name with the most picks wins.', cols: 1, sel: c.pick >= 0 ? 'n' + c.pick : undefined, options: c.k.opts.map(i => ({ id: 'n' + i, label: NAMES[i] })) };
        return waitPad(crewName, 'Time to go to the moon.');
      },
      onPick(c, id) { if (S.ph !== 'name' || id[0] !== 'n') return; const q = +id.slice(1); if (!c.k.opts.includes(q)) return; if (c.pick < 0) S.order.push(c); c.pick = q; ctx.sfx('click', 0.6); paintNames(); },
      bot(c) { if (S.ph === 'name' && c.pick < 0 && S.pt > 0.8 + c.i * 0.3) this.onPick(c, 'n' + c.k.opts[(rnd() * 3) | 0]); return ZERO; },
      step(dt) {
        S.pt += dt;
        if (S.ph === 'name') {
          if (S.order.length > n / 2) S.half ??= S.pt; // most have picked: the rest have six seconds more
          if (!CARD && ((C.every(c => c.pick >= 0 || (!c.seat.bot && !c.seat.on)) && S.pt > 1.2) || S.pt > (test ? 6 : Math.min(18, (S.half ?? 18) + 6)))) {
            const q = topPick(S.order.map(c => c.pick)); crewName = NAMES[q >= 0 ? q : (rnd() * NAMES.length) | 0];
            S.ph = 'reveal'; S.pt = 0; xtra(''); big(crewName, 'your crew', 3, 'gold'); snd('mh-win', 'ding', 0.5); padAll();
            aim(V(PADXZ.x - 6, 5, PADXZ.z + 16), V(PADXZ.x * 0.5, 4, PADXZ.z * 0.5), 1.2);
          }
        } else if (S.ph === 'reveal' && S.pt > (test ? 1 : 3.2)) wrap(0);
        for (const c of C) { c.ch.st.move = S.ph === 'reveal' ? 'cheer' : c.pick >= 0 ? 'dance' : 'stand'; place(c); }
      },
      exit() { xtra(''); },
    };
    function paintNames() { xtra(`<div class="names"><h4>CREW NAMES</h4>${S.order.map(c => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>${esc(NAMES[c.pick])}</p>`).join('')}</div>`); }

    // ---------- 2. LIFTOFF: the water-heater rocket. The crew keeps the power in the green together, the pilot steers round the balloons ----------
    // seat of each crook on the rocket and the lander: the pilot in the bubble, everyone else in a lawn chair
    function rocketSeats() { const m = new Map(), p = who('pilot'); let k = 1; for (const c of C) m.set(c, c === p ? 0 : k++); return m; }
    function seatRocket(dt, burnFx = true) {
      RK.root.updateMatrixWorld(true); let k = 0; const fl = RK.fl;
      for (const c of C) {
        const s = S.seat.get(c), on = burnFx && isBurner(c) && c.I.d0;
        seatOn(c, RK.root, RK.seat(s), c.k.panic > st ? 'panic' : on ? 'tug' : 'sit');
        if (on && s > 0) { const q = RK.nozzle(s); _o.position.set(q.x, q.y, q.z); _o.rotation.set(0, 0, 0); _o.scale.set(0.17, 0.6 + Math.random() * 0.35, 0.17); _o.updateMatrix(); fl.setMatrixAt(k++, _o.matrix); }
      }
      return k;
    }
    function mainFlame(k, y, s, len) { _o.position.set(0, y, 0); _o.rotation.set(0, 0, 0); _o.scale.set(s, len * (0.85 + Math.random() * 0.3), s); _o.updateMatrix(); RK.fl.setMatrixAt(k, _o.matrix); RK.fl.count = k + 1; RK.fl.instanceMatrix.needsUpdate = true; }
    const BALLOON = [0xd8282e, 0xffd23a, 0x3aa8ff, 0x57d26b, 0xff6fb5], CLIMB = 10; // CLIMB: how fast the rocket rises in the green (a balloon is in view for more than two seconds)
    sc.launch = {
      sets: ['yard', 'sky', 'rocket'],
      enter() {
        mood(0x0b1430, 0x9ab0e8, 0x202838, 0.8); lightAt(PADXZ.x, 6, PADXZ.z, 14, 0xd8e0ff, 1.6, [-8, 14, 10]); MOON.visible = true; MOON.position.set(-60, 120, -300); MOON.scale.setScalar(22); stars(true, 0.5); helmets(true);
        S.seat = rocketSeats(); S.alt = 0; S.v = 0; S.u = 0; S.hot = 0; S.ph = 'count'; S.pt = 0; S.obs = []; S.spawnT = 1.5; S.staged = false; S.rx = 0; S.rvx = 0; S.good = 0; S.cnt = 4; S.bo = null; S.band = burnBand(0); S.top = (S.len - 3) * CLIMB;
        S.clouds = Array.from({ length: 34 }, () => ({ x: (rnd() - 0.5) * 90, y: 28 + rnd() * S.top * 0.4, z: PADXZ.z - 8 - rnd() * 40, s: 2.5 + rnd() * 4 })); // (all behind the rocket: one in front hid the crew)
        RK.root.position.set(PADXZ.x, 0.3, PADXZ.z); EARTH.scale.setScalar(300); CAM.wfov = 48;
      },
      pad(c) {
        const pilot = does(c, 'pilot'), BURN = { label: 'BURN', sub: 'hold: more power' };
        if (pilot) return stick('Steer ◀ ▶', isBurner(c) ? BURN : HONK);
        return one(BURN.label, BURN.sub);
      },
      bot(c) {
        const out = { ...ZERO };
        if (isBurner(c) && S.ph !== 'count') out.d0 = botBurn(c, (S.band[0] + S.band[1]) / 2, S.u);
        if (does(c, 'pilot')) { let tx = S.rx; const ry = S.alt + 6; for (const o of S.obs) { if (o.hit || o.y < ry - 6 || o.y > ry + 26) continue; if (Math.abs(o.x - S.rx) < 4) { tx = o.x > S.rx ? o.x - 5 : o.x + 5; if (Math.abs(tx) > 8.5) tx = o.x - Math.sign(tx) * 5; break; } } out.x = clamp((tx - S.rx) * 0.8, -1, 1); }
        return out;
      },
      step(dt) {
        S.pt += dt; const B = burners(), pilot = who('pilot'), hs = B.filter(c => c.I.d0), part = hs.length / Math.max(1, B.length); let word = '';
        if (S.ph === 'count') {
          const k = 3 - Math.floor(S.pt); if (dt && k !== S.cnt && k >= 1) { S.cnt = k; big(String(k), '', 0.9, 'gold'); beep(660, 0.12, 0.06); }
          if (S.pt > 2) for (let i = 0; i < 2; i++) puff(PADXZ.x + (rnd() - 0.5) * 3, 0.5, PADXZ.z + (rnd() - 0.5) * 3, 1.2, 1.4, (rnd() - 0.5) * 4, 0.6, (rnd() - 0.5) * 4);
          if (S.pt >= 3) { S.ph = 'fly'; S.pt = 0; S.u = 0.3; big('LIFTOFF!', '', 1.4, 'gold'); for (let i = 0; i < 8; i++) puff(PADXZ.x + (rnd() - 0.5) * 4, 0.6, PADXZ.z + (rnd() - 0.5) * 4, 1.8, 2, (rnd() - 0.5) * 6, 1, (rnd() - 0.5) * 6); CAM.shake = 0.7; snd('mh-engine', 'thud', 0.8); }
        } else {
          S.u = needle(S.u, part, dt); S.band = burnBand(S.pt); const inb = inBand(S.u, S.band), over = S.u > S.band[1];
          S.v = lerp(S.v, inb ? CLIMB : over ? 8 : 4 + 4 * S.u / S.band[0], Math.min(1, dt * 1.5)); if (ending < 0 || S.done) S.alt += S.v * dt;
          word = inb ? 'PERFECT' : over ? 'TOO HOT! LET GO' : 'MORE POWER! HOLD BURN';
          // too much for three seconds: a fire
          S.hot = over && ending < 0 ? S.hot + dt : Math.max(0, S.hot - dt * 2);
          if (S.hot > 3) { S.hot = 0; S.u = S.band[0]; blast(PADXZ.x + S.rx, S.alt + 1, PADXZ.z + 1, 3, 6); earn(-60000, 'ENGINE FIRE'); snd('mh-boom', 'thud', 0.8); for (const c of hs) { c.k.panic = st + 1.2; ctx.vibrate(c.seat, 200); } big('ENGINE FIRE', 'let go of BURN when it is too hot', 2.2, 'red'); }
          if (inb && ending < 0) { S.good += dt; if (S.good >= 3) { S.good -= 3; share(45000, 'GOOD BURN', B); } }
          // halfway up the empty booster drops off (nothing to press: it is for looking at)
          if (!S.staged && st >= S.len * 0.5) { S.staged = true; S.bo = { y: S.alt, vy: 2, r: 0, t: 0 }; snd('mh-metal', 'thud', 0.7); CAM.shake = 0.4; puff(PADXZ.x + S.rx, S.alt + 2.6, PADXZ.z, 2, 1.4, 0, -1, 0); }
          // the pilot steers; hot-air balloons low down, satellites up high, one at a time and only a little off the rocket's line
          S.rvx = lerp(S.rvx, pilot.I.x * 8, Math.min(1, dt * 6)); S.rx = clamp(S.rx + S.rvx * dt, -9, 9); honk(pilot);
          S.spawnT -= dt;
          if (S.spawnT <= 0 && st < S.len - 4) { S.spawnT = 2.7 + rnd() * 0.8; const sat = S.alt > S.top * 0.45; S.obs.push({ k: sat ? 'sat' : 'bal', x: clamp(S.rx + (rnd() - 0.5) * 5, -8, 8), y: S.alt + 40, vx: (rnd() - 0.5) * 0.8, r: rnd() * 6, col: pick(rnd, BALLOON), vy: 0 }); }
          const ry = S.alt + 6;
          for (const o of S.obs) {
            o.x += o.vx * dt; o.r += dt * (o.k === 'sat' ? 0.8 : 0.2); if (o.hit) { o.vy -= 12 * dt; o.y += o.vy * dt; continue; }
            if (Math.abs(o.x - S.rx) < (o.k === 'sat' ? 2.4 : 2.1) && Math.abs(o.y - ry) < 4.8) {
              o.hit = true; o.vy = -3; o.vx = (o.x > S.rx ? 1 : -1) * 6; earn(-40000, o.k === 'sat' ? 'HIT A SATELLITE' : 'HIT A BALLOON'); pilot.s.dents++; tag(pilot, 'OOPS', 1.4); CAM.shake = 0.8; snd('mh-metal', 'thud', 0.8);
              spray(PADXZ.x + o.x, o.y, PADXZ.z + 1, 12, o.k === 'sat' ? [0xd8c070, 0x203c74, 0xe8e4da] : [o.col, 0x8a5a3a], { sp: 6, up: 4, s: 0.16, life: 1.2 });
            } else if (!o.by && o.y < ry - 5) { o.by = true; if (Math.abs(o.x - S.rx) < 7) earn(20000, 'DODGED IT', pilot); }
          }
          S.obs = S.obs.filter(o => o.y > S.alt - 24);
        }
        // the rocket, the falling booster, the crew, the flames
        const R = RK.root;
        R.position.set(PADXZ.x + S.rx, 0.3 + S.alt + (S.ph === 'count' && S.pt > 2 ? (Math.random() - 0.5) * 0.06 : 0), PADXZ.z); R.rotation.set(0, 0, -S.rvx * 0.045);
        if (S.bo) { const b = S.bo; b.t += dt; b.vy -= 9 * dt; b.y += b.vy * dt; b.r += dt * 1.6; RK.booster.position.set(Math.sin(b.t) * 0.6, b.y - S.alt, 0); RK.booster.rotation.set(b.r * 0.4, 0, b.r); if (b.t > 5) RK.booster.visible = false; }
        for (const c of C) c.hideTag = S.ph !== 'count' && c !== pilot; // (seven names on one rocket hid everybody sitting on it)
        const k = seatRocket(dt, S.ph !== 'count'), flying = S.ph !== 'count' || S.pt > 2.6;
        if (flying) { if (!S.staged) mainFlame(k, -0.75, 0.95, 2 + S.u * 5); else mainFlame(k, 2.0, 0.55, 1 + S.u * 3); } else { RK.fl.count = k; RK.fl.instanceMatrix.needsUpdate = true; }
        if (flying && dt && Math.random() < 0.4) puff(R.position.x + (Math.random() - 0.5), R.position.y + (S.staged ? 1 : -2.5), R.position.z, 0.6 + S.u, 1.4, (Math.random() - 0.5) * 2, -3, (Math.random() - 0.5) * 2);
        // the sky: night blue to black, more stars, then the curve of the Earth below
        const kA = clamp(S.alt / (S.top * 0.6), 0, 1); scene.background.setRGB(lerp(0.043, 0, kA), lerp(0.078, 0, kA), lerp(0.19, 0.01, kA)); STARS.material.opacity = 0.5 + kA * 0.5; hemi.intensity = 0.8 - kA * 0.3;
        if (kA > 0.45) { EARTH.visible = true; EARTH.position.set(PADXZ.x, S.alt - 14 - 300 - (kA - 0.45) * 30, PADXZ.z - 120); EARTH.rotation.y = 1.2; } else EARTH.visible = false;
        let ci = 0; if (cloudM) { for (const cl of S.clouds) { if (Math.abs(cl.y - S.alt) > 60) continue; _o.position.set(PADXZ.x + cl.x, cl.y, cl.z); _o.rotation.set(0, cl.x, 0); _o.scale.set(cl.s * 1.8, cl.s * 0.7, cl.s); _o.updateMatrix(); cloudM.setMatrixAt(ci++, _o.matrix); } cloudM.count = ci; cloudM.instanceMatrix.needsUpdate = true; }
        if (junkM && balM) { let ji = 0, bi = 0; for (const o of S.obs) { _o.position.set(PADXZ.x + o.x, o.y, PADXZ.z + 0.5);
            if (o.k === 'sat') { if (ji >= 10) continue; _o.rotation.set(o.r, o.r * 0.6, 0.3); _o.scale.setScalar(1); _o.updateMatrix(); junkM.setMatrixAt(ji++, _o.matrix); }
            else { if (bi >= 10) continue; _o.rotation.set(0, o.r, Math.sin(o.r + S.pt) * 0.08); _o.scale.setScalar(1); _o.updateMatrix(); balM.setMatrixAt(bi, _o.matrix); balM.setColorAt(bi++, _c.set(o.col)); } }
          junkM.count = ji; balM.count = bi; junkM.instanceMatrix.needsUpdate = balM.instanceMatrix.needsUpdate = true; if (balM.instanceColor) balM.instanceColor.needsUpdate = true; }
        if (S.ph !== 'count' && ending < 0) meter('POWER', S.u, { zone: S.band, cls: S.u > S.band[1] ? 'hot' : '', val: word }); else meter(null);
        const up = S.ph === 'count' ? 0 : clamp(S.pt / 2.5, 0, 1); // on the ground the camera is close; once it flies there is sky to see ahead
        aim(V(PADXZ.x + S.rx * 0.5 + 2, R.position.y + 7 + up * 5, PADXZ.z + 26 + up * 11), V(PADXZ.x + S.rx * 0.6, R.position.y + 6.5 + up * 4.5, PADXZ.z), 5);
      },
      timeUp() {
        S.done = true; if (S.alt >= S.top * 0.72) { share(150000, 'IN SPACE', burners()); big('WE\'RE IN SPACE!', 'next stop: the moon', 2.6, 'gold'); } else { earn(50000, 'IN SPACE, JUST'); big('WE\'RE IN SPACE!', 'only just', 2.6); }
        wrap(3);
      },
      exit() { RK.fl.count = 0; meter(null); if (junkM) junkM.count = 0; if (balM) balM.count = 0; },
    };

    // ---------- 3. TOUCHDOWN: the lander sinks toward the casino's pad. The crew holds BURN to slow it, the pilot steers through the rings to the pad ----------
    const RINGS = [[-10, 22], [-14, 14.5], [-4, 7]], RING_R = 3.4; // where the green rings hang on the way down: x and height
    sc.landing = {
      sets: ['surface', 'dome', 'rocket'],
      enter() {
        mood(0x000000, 0xdfe6ff, 0x30302c, 0.45); lightAt(0, 0, -6, 26, 0xffffff, 2.6, [-22, 20, 14]); stars(true, 1); EARTH.visible = true; EARTH.position.set(-60, 70, -260); EARTH.scale.setScalar(26); EARTH.rotation.y = 2.2; helmets(true);
        RK.booster.visible = false; RK.legs.visible = true; S.seat = rocketSeats();
        S.x = -14; S.y = 32; S.vx = 0; S.vy = -1.8; S.u = 0; S.landed = false; S.lt = 0; S.rings = RINGS.map(([x, y]) => ({ x, y, st: 0 })); CAM.wfov = 50;
      },
      pad(c) {
        if (S.landed) return waitPad('WE LANDED', 'Welcome to the moon.');
        const BURN = { label: 'BURN', sub: 'hold: slow down' };
        if (does(c, 'pilot')) return stick('Steer ◀ ▶', isBurner(c) ? BURN : HONK);
        return one(BURN.label, BURN.sub);
      },
      bot(c) {
        const out = { ...ZERO }; if (S.landed) return out;
        if (isBurner(c)) out.d0 = botBurn(c, 0, (S.vy + 2.1) * 0.5);
        if (does(c, 'pilot')) { const r = S.rings.find(r => !r.st && r.y < S.y), tx = r ? r.x : PAD.x; out.x = clamp((tx - S.x) * 0.5 - S.vx * 0.1, -1, 1); }
        return out;
      },
      step(dt) {
        const B = burners(), pilot = who('pilot');
        if (!S.landed) {
          const hs = B.filter(c => c.I.d0), part = hs.length / Math.max(1, B.length);
          S.u = lerp(S.u, part, 1 - Math.exp(-dt * 8));
          S.vy = clamp(S.vy + (part * 2.4 - 1.2) * dt, -7, -0.7); S.vx = lerp(S.vx, pilot.I.x * 6, Math.min(1, dt * 3)); honk(pilot);
          S.x = clamp(S.x + S.vx * dt, -24, 24); S.y += S.vy * dt;
          for (const r of S.rings) if (!r.st && S.y + 3 < r.y) { r.st = Math.abs(r.x - S.x) < RING_R - 0.3 ? 1 : 2; if (r.st === 1) { earn(30000, 'RING', pilot); beep(1040, 0.1, 0.06); } }
          const onPad = Math.abs(S.x - PAD.x) <= PAD_HALF, floor = onPad ? 0.3 : 0;
          if (S.y <= floor) { S.y = floor; land(touchdown(S.vy, S.x - PAD.x)); }
          else { const v = -S.vy; meter('SPEED', v / 7, { zone: [0.08, SAFE_VY * 0.92 / 7], val: v > SAFE_VY * 0.92 ? 'TOO FAST! HOLD BURN' : 'GOOD', cls: v > SAFE_VY * 0.92 ? 'hot' : '' }); mark(PAD.x, 1.2, 0, 'LAND HERE'); }
        } else {
          S.lt += dt;
          C.forEach((c, k) => { if (S.lt < 0.9) return; if (!c.k.out) { c.k.out = true; c.x = S.x + Math.sin(k * 2.4) * (2.2 + (k % 3) * 0.5); c.z = Math.cos(k * 2.4) * 2.2 + 1.2; c.y = 1.5; c.vy = 2.5; c.face = Math.atan2(c.x - S.x, c.z); } });
        }
        for (const c of C) c.hideTag = !S.landed && c !== pilot;
        const R = RK.root; R.position.set(S.x, S.y - ROCK_FOOT, 0); R.rotation.set(0, 0.35, S.landed ? 0 : -S.vx * 0.04);
        if (!S.landed || S.lt < 0.9) { const k = seatRocket(dt, !S.landed); if (!S.landed && S.u > 0.05) mainFlame(k, 2.0, 0.6, 0.8 + S.u * 3.2); else { RK.fl.count = k; RK.fl.instanceMatrix.needsUpdate = true; } }
        else { RK.fl.count = 0; for (const c of C) { if (!c.k.out) continue; c.vy -= MOON_G * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.vy = S.lt < 3 ? 2.2 : 0; } c.ch.st.move = c.y > 0.05 ? 'air' : 'cheer'; c.ch.root.scale.setScalar(1); place(c); } }
        if (dt && !S.landed && S.u > 0.2 && S.y < 8) puff(S.x + (Math.random() - 0.5) * 4, 0.3, (Math.random() - 0.5) * 4, 0.9, 1.2, (Math.random() - 0.5) * 6, 0.4, (Math.random() - 0.5) * 6);
        drawRings(S.rings.map(r => ({ x: r.x, y: r.y, z: 0, s: r.st === 2 ? 0 : RING_R * (r.st ? 1.25 : 1), col: r.st ? 0xffcf5a : 0x3dff8a, tilt: PI / 2 - 0.35 })));
        drawFlash([{ x: PAD.x - PAD.w / 2 - 1.6, y: 5.1, z: -1, c: 3, ph: 0 }, { x: PAD.x + PAD.w / 2 + 1.6, y: 5.1, z: -1, c: 3, ph: PI }]);
        // the camera holds the lander and the pad in one picture all the way, so it comes closer as they do
        const cx = (S.x + PAD.x) / 2, H = Math.max(20, (S.y + 15) / 0.66), dist = S.landed ? 21 : H * 1.07, cy = S.landed ? 4.4 : H * 0.27;
        aim(V(cx + 1, cy + (S.landed ? 3 : H * 0.05), dist), V(cx, cy, 0), 3.5);
      },
      timeUp() { if (!S.landed) { S.y = Math.abs(S.x - PAD.x) <= PAD_HALF ? 0.3 : 0; land(touchdown(-2, S.x - PAD.x)); } },
      exit() { RK.fl.count = 0; ringM.count = 0; meter(null); },
    };
    function land(r) {
      const pilot = who('pilot'), B = [...new Set([pilot, ...burners()])]; S.landed = true; S.lt = 0; S.res = r; meter(null); mark(null); padAll(); for (let i = 0; i < 10; i++) puff(S.x + (rnd() - 0.5) * 5, 0.4, (rnd() - 0.5) * 5, 1.4, 1.8, (rnd() - 0.5) * 7, 0.5, (rnd() - 0.5) * 7);
      if (r.crash) { blast(S.x, 2, 0, 4, 8); earn(-150000, 'CRASH LANDING'); for (const c of burners()) c.s.dents++; pilot.s.crash = 1; big('CRASH!', 'way too fast', 2.8, 'red'); snd('mh-boom', 'thud', 0.9); }
      else if (r.grade === 'hard') { earn(-40000, 'HARD LANDING'); big('HARD LANDING', 'too fast', 2.8, 'red'); CAM.shake = 0.9; snd('mh-metal', 'thud', 0.8); }
      else if (r.grade === 'perfect') { share(300000, 'PERFECT LANDING', B); big('PERFECT LANDING', '', 2.8, 'gold'); snd('mh-win', 'ding', 0.6); }
      else if (r.on) { share(200000, 'ON THE PAD', B); big('ON THE PAD', '', 2.8, 'gold'); snd('mh-win', 'ding', 0.5); }
      else { share(80000, 'LANDED', B); big('LANDED', 'but missed the pad', 2.8); }
      wrap(4.2);
    }

    // ---------- 4. SNEAK IN: the casino floor from above. Walk to the staff door; standing still and acting casual makes a robot ignore you ----------
    const BOT_R = 5, SEEN = 0.55; // SEEN: how long a crook walks in a robot's light before it stops them (time enough to press the button)
    const BOT_PATHS = [[[-8.5, -1.5], [-0.2, -1.5], [-0.2, 2.3], [-8.5, 2.3]], [[1.6, -1.5], [9.4, -1.5], [9.4, 2.4], [1.6, 2.4]], [[-9.5, -5.2], [8.5, -5.2]]];
    // what nobody walks through: the two rows of slots, both tables, the stage (x from, x to, z from, z to, with a crook's half width on)
    const SOLID = [[-9, 6.6, -3.9, -2.95], [-9, -1.4, 3.15, 4.05], [2.2, 6.6, 3.15, 4.05], [-5.1, -1.3, -0.55, 1.35], [3, 6.2, -0.4, 1.6], [-6, 0, -8.7, -6.1]].map(([a, b, c, d]) => [a - 0.3, b + 0.3, c - 0.3, d + 0.3]);
    function pushOut(c) { for (const [a, b, z0, z1] of SOLID) { if (c.x <= a || c.x >= b || c.z <= z0 || c.z >= z1) continue; const d = [c.x - a, b - c.x, c.z - z0, z1 - c.z], k = d.indexOf(Math.min(...d)); if (k === 0) c.x = a; else if (k === 1) c.x = b; else if (k === 2) c.z = z0; else c.z = z1; } }
    const nearSlot = c => { let best = -1, bd = 1.1; SLOTS.forEach((s, i) => { if (s.guest) return; const d = Math.hypot(c.x - s.x, c.z - (s.z + (s.face ? -0.95 : 0.95))); if (d < bd) { bd = d; best = i; } }); return best; };
    const distracts = c => does(c, 'roller') || does(c, 'dealer');
    sc.casino = {
      sets: ['casino'],
      enter() {
        mood(0x120e30, 0xffd8f4, 0x5a3450, 1.6); lightAt(0, 0, 0, 16, 0xfff0f8, 2.0, [-5, 14, 9]); stars(true, 0.8); EARTH.visible = true; EARTH.position.set(9, 19, -34); EARTH.scale.setScalar(5); EARTH.rotation.y = 0.6;
        SLOTS.forEach(s => { s.guest = false; }); for (const i of [2, 7, 11, 13]) if (SLOTS[i]) SLOTS[i].guest = true;
        C.forEach((c, k) => { c.x = -11.5 + (k % 2) * 0.9; c.z = -1.6 + (k >> 1) * 1.0; c.face = PI / 2; c.st = 'out'; Object.assign(c.k, { back: 0, clean: true, spinT: 1, see: 0, cd: 0 }); });
        S.bots = BOT_PATHS.slice(0, n > 4 ? 3 : 2).map((p, i) => ({ path: p, wi: 2, x: p[1][0], z: p[1][1], face: PI / 2, ph: i * 2, st: 'patrol', t: 0, to: null })); S.lights = 0; S.first = false;
        aim(V(0, 14.6, 12.6), V(0.3, 0, -1.0), 3); CAM.wfov = 48;
      },
      pad(c) {
        if (c.st === 'in') return waitPad('YOU\'RE IN', 'Wait for the others.');
        return stick('Walk to the STAFF DOOR', { label: 'ACT CASUAL', sub: 'hold: robots ignore you' }, distracts(c) ? { label: 'DISTRACT', sub: c.k.cd > st ? 'wait a moment…' : 'robots look away' } : null);
      },
      bot(c) {
        if (c.st !== 'out') return ZERO;
        const lane = c.i % 2 ? 2.3 : -1.8, goal = c.x > 9.3 || (c.x > 8 && c.z < -2) ? (c.z > -4.2 ? { x: 10.8, z: -5 } : { x: AIRLOCK.x, z: -7.6 }) : Math.abs(c.z - lane) > 0.5 && c.x < -9.6 ? { x: -10.2, z: lane } : { x: 10, z: lane };
        const m = toward(c, goal.x, goal.z, 0.1), seen = c.k.see > 0.1 + (c.k.nerve ??= rnd() * 0.6), near = S.bots.some(b => b.st === 'patrol' && Math.hypot(b.x - c.x, b.z - c.z) < BOT_R && inLight(c, b, 0.7));
        if (distracts(c) && c.k.cd <= st && near) return { ...m, p1: true, d1: true };
        if (seen) c.k.wait = st + 0.8 + rnd() * 0.8; if (c.k.wait > st || (c.k.nerve < 0.3 && near)) return { ...ZERO, d0: true };
        return m;
      },
      step(dt) {
        if (wheel) wheel.rotation.y += dt * 2.6;
        // the robots walk their loops and turn their heads slowly; a distraction or a jackpot makes them all go and look at that
        for (const b of S.bots) {
          b.t -= dt; if (b.st !== 'patrol' && b.t <= 0) { b.st = 'patrol'; b.to = null; }
          let tx, tz; if (b.st === 'patrol') { const w = b.path[b.wi % b.path.length]; tx = w[0]; tz = w[1]; if (Math.hypot(tx - b.x, tz - b.z) < 0.2) b.wi = (b.wi + 1) % b.path.length; } else { tx = b.to.x; tz = b.to.z; }
          const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz), stop = b.st === 'patrol' ? 0 : 1.6;
          if (d > stop + 0.05) { const v = b.st === 'patrol' ? 1.35 : 3.2; b.x += dx / d * Math.min(v * dt, d - stop); b.z += dz / d * Math.min(v * dt, d - stop); }
          const want = Math.atan2(dx, dz) + (b.st === 'patrol' ? Math.sin(T * 0.8 + b.ph) * 0.5 : 0); let da = want - b.face; da = Math.atan2(Math.sin(da), Math.cos(da)); b.face += da * Math.min(1, dt * 2.5);
        }
        for (const c of C) {
          if (c.st === 'in') { c.ch.root.visible = false; continue; }
          const ns = nearSlot(c), casual = c.I.d0; let sp = 0;
          if (c.k.back > 0) { c.k.back -= dt; c.x = Math.max(-11.5, c.x - 7 * dt); c.vx = c.vz = 0; c.ch.st.move = 'panic'; c.face = PI / 2; }
          else if (casual) { // standing still: at a slot machine you play it
            c.vx = c.vz = 0; c.ch.st.move = 'stand';
            if (ns >= 0) {
              const s = SLOTS[ns], fx = s.x; c.face = s.face ? 0 : PI; c.ch.st.move = 'swing'; c.ch.st.swingT = (T * 1.2) % 1;
              c.k.spinT -= dt; if (c.k.spinT <= 0) { c.k.spinT = 1.6; const r = rnd(); if (r < 0.04) jackpot(c, ns); else if (r < 0.3) { earn(20000, 'SLOTS', c); tag(c, 'WINNER', 1); chips(fx, 2.2, s.z, 5, { floor: 0 }); } }
            }
          } else { sp = walk(c, dt, 3.4, [-12.2, 12.8, -7.8, 7.2]); pushOut(c); c.ch.st.move = sp > 0.3 ? 'run' : 'stand'; c.ch.st.rate = 10; c.k.spinT = 0.8; }
          c.y = sp > 0.3 ? Math.abs(Math.sin(T * 5 + c.i)) * 0.22 : 0; // a slow moon hop in every step
          if (distracts(c) && c.I.p1 && c.k.cd <= st) { c.k.cd = st + (test ? 3 : 12); S.looks = st + 5; for (const b of S.bots) { b.st = 'watch'; b.t = 5; b.to = { x: ROULETTE.x + 3, z: ROULETTE.z + 1.8 }; } tag(c, 'LOOK OVER THERE!', 1.8); big('ROBOTS LOOK AWAY', 'go, go, go!', 1.8, 'gold'); snd('mh-win', 'ding', 0.4); chips(ROULETTE.x, 1.6, ROULETTE.z, 14, { floor: 0.95 }); pad(c); }
          if (c.k.cd && c.k.cd <= st) { c.k.cd = 0; pad(c); }
          // in a robot's light and walking: a warning first, then it walks you back
          const lit = ending < 0 && c.k.back <= 0 && !casual && sp > 0.6 && S.bots.some(b => b.st === 'patrol' && inLight(c, b));
          if (lit && c.k.see === 0) { tag(c, 'HOLD CASUAL!', 0.9); ctx.vibrate(c.seat, 80); beep(520, 0.08, 0.05); }
          c.k.see = lit ? c.k.see + dt : Math.max(0, c.k.see - dt * 2);
          if (c.k.see >= SEEN) { c.k.see = 0; c.k.back = 0.6; c.k.clean = false; c.s.spotted++; tag(c, 'CAUGHT', 1.6); ctx.vibrate(c.seat, 200); beep(240, 0.18, 0.06, 'sawtooth'); if (!S.first) { S.first = true; say('ROBOT', 'No running in the casino, sir.'); } }
          if (Math.abs(c.x - AIRLOCK.x) < 1.5 && c.z < -6.8) { c.st = 'in'; earn(c.k.clean ? 60000 : 35000, c.k.clean ? 'NEVER SEEN' : 'SNEAKED IN', c); snd('mh-door', 'click', 0.5); pad(c); }
          place(c);
        }
        drawPeople(botsM, S.bots.map(b => ({ x: b.x, z: b.z, face: b.face })));
        drawCones(S.bots.filter(b => b.st === 'patrol').map(b => ({ x: b.x, z: b.z, face: b.face, r: BOT_R, hot: true })));
        drawPeople(guestsM, SLOTS.filter(s => s.guest).map(s => ({ x: s.x, z: s.z + (s.face ? -0.85 : 0.85), face: s.face ? 0 : PI, y: Math.abs(Math.sin(T * 3 + s.x)) * 0.03 })));
        S.lights = Math.max(0, S.lights - dt); if (slotGlow) slotGlow.visible = S.lights <= 0 || Math.sin(T * 24) > 0;
        const left = C.filter(c => c.st !== 'in').length; if (ending < 0) mark(AIRLOCK.x, 3.9, -8.4, 'STAFF DOOR');
        if (!left && ending < 0) { big('EVERYONE IS IN', '', 2.2, 'gold'); snd('mh-win', 'ding', 0.5); wrap(2.4); }
      },
      timeUp() { const late = C.filter(c => c.st !== 'in'); for (const c of late) c.st = 'in'; padAll(); big('TIME\'S UP', late.length ? 'the rest climb in through a vent' : '', 2.4); wrap(2.6); },
      exit() { coneM.count = 0; botsM.count = 0; guestsM.count = 0; if (slotGlow) slotGlow.visible = true; },
    };
    // is a crook in the light of a robot's eye (wide: a little more than the light, for a bot that sees it coming)
    function inLight(c, b, wide = 0.5) { const dx = c.x - b.x, dz = c.z - b.z; let da = Math.atan2(dx, dz) - b.face; da = Math.atan2(Math.sin(da), Math.cos(da)); return Math.hypot(dx, dz) < BOT_R && Math.abs(da) < wide; }
    function jackpot(c, i) {
      const s = SLOTS[i]; S.lights = 2.5; earn(150000, 'JACKPOT!', c); big('JACKPOT!', c.seat.name.toUpperCase(), 2.2, 'gold'); snd('mh-win', 'ding', 0.7); tag(c, 'JACKPOT', 2.4);
      chips(s.x, 2.3, s.z, 26, { sp: 7, up: 6, floor: 0 }); cash(s.x, 2.3, s.z, 10, { floor: 0 });
    }

    // ---------- 5. THE VAULT: from the side. The hacker turns the gravity off; everybody floats, touches the money to grab it and throws it in the bag ----------
    const LOOT = { bar: { k: 1.5, col: 0xffd23a, w: 'GOLD' }, chip: { k: 1, col: 0xd8282e, w: 'CHIPS' }, blue: { k: 1, col: 0x3a7bd5, w: 'CHIPS' } }, VAULT = n => 700000 + 110000 * n; // VAULT: what all of it is worth
    const capOf = c => does(c, 'bagman') ? 3 : 1;
    sc.vault = {
      sets: ['vault'],
      enter() {
        mood(0x0a0c10, 0xeaf0ff, 0x2a2d33, 0.95); lightAt(0, 4, 0, 12, 0xfff4e0, 1.7, [-4, 12, 9]);
        C.forEach((c, k) => { c.x = -5.6 + (k % 4) * 1.1; c.y = 0; c.z = -0.4 + (k % 3) * 0.7; c.face = PI / 2; c.carry = []; c.k.cool = 0; });
        S.ph = 'grav'; S.pt = 0; S.items = []; let k = 0; const per = Math.ceil((9 + 3 * n) / 3); // more hands, more money
        for (const y of [1.5, 3.7, 5.9]) for (let j = 0; j < per; j++) { const kind = (k++ % 3 === 0) ? 'bar' : k % 2 ? 'chip' : 'blue'; S.items.push({ kind, x: -4.4 + (j + rnd() * 0.4) * 12.6 / per, y: y + 0.35, z: -1.9, vx: 0, vy: 0, vz: 0, r: rnd() * 6, w: (rnd() - 0.5) * 2, by: null, th: null }); }
        const sum = S.items.reduce((a, it) => a + LOOT[it.kind].k, 0); for (const it of S.items) it.v = Math.round(VAULT(n) * LOOT[it.kind].k / sum / 1000) * 1000;
        S.sent = Array.from({ length: n > 4 ? 3 : 2 }, (_, i) => ({ ph: i * 2.1, x: 3 + i * 2, y: 6 })); S.t0 = 0; S.banked = 0; S.warn = false;
        aim(V(0, 4.4, 15.5), V(0, 4.1, 0), 3); CAM.wfov = 52;
      },
      pad(c) {
        if (S.ph === 'grav') return does(c, 'hacker') ? one('GRAVITY OFF', 'tap it!') : waitPad('GET READY', `${who('hacker').seat.name} turns the gravity off.`);
        if (S.ph === 'fall') return waitPad('GRAVITY IS BACK', 'Watch the big screen.');
        return stick('Float to the money', { label: 'THROW', sub: does(c, 'bagman') ? 'you can hold three' : 'into the bag' });
      },
      bot(c) {
        if (S.ph === 'grav') return { p0: does(c, 'hacker') && S.pt > 1.4 };
        if (S.ph !== 'float') return ZERO;
        const sv = S.sent.find(s => Math.hypot(s.x - c.x, s.y - (c.y + 0.9)) < 1.9); if (sv) return { x: clamp(c.x - sv.x, -1, 1), y: clamp(c.y + 0.9 - sv.y, -1, 1), p0: c.carry.length > 0 };
        const free = S.items.filter(it => !it.gone && !it.by && !it.th);
        if (c.carry.length >= capOf(c) || (c.carry.length && !free.length)) { c.k.tw ??= st + 0.5 + rnd() * 1.2; if (st >= c.k.tw) { c.k.tw = undefined; return { ...ZERO, p0: true }; } return { x: -0.4, y: 0 }; }
        let best = null, bd = 1e9; for (const it of free) { const d = Math.hypot(it.x - c.x, it.y - (c.y + 0.9)) + (it.mark && it.mark !== c ? 3 : 0); if (d < bd) { bd = d; best = it; } }
        if (!best) return ZERO; best.mark = c; const dx = best.x - c.x, dy = best.y - 0.9 - c.y, d = Math.hypot(dx, dy) || 1; return { x: dx / d * 0.85, y: dy / d * 0.85 };
      },
      step(dt) {
        S.pt += dt;
        if (S.ph === 'grav') {
          const hk = who('hacker'); for (const c of C) { c.ch.st.move = 'stand'; place(c); }
          if (hk.I.p0 || S.pt > (test ? 6 : 7)) { S.ph = 'float'; S.t0 = st; S.len = st + S.m.len * LEN; big('ZERO GRAVITY', '', 1.6, 'gold'); snd('mh-zap', 'click', 0.5); for (const c of C) { c.vy = 0.8 + rnd() * 0.6; c.vx = (rnd() - 0.5) * 0.6; } for (const it of S.items) { it.vx = (rnd() - 0.5) * 0.5; it.vy = 0.2 + rnd() * 0.5; it.vz = 0.35 + rnd() * 0.3; } padAll(); tag(hk, 'CLICK', 1); }
        } else if (S.ph === 'float') {
          if (!S.warn && st > S.len - 6) { S.warn = true; big('LAST CHANCE', 'throw it in the bag!', 2, 'red'); beep(500, 0.2, 0.06); }
          for (const c of C) {
            if (c.stun > 0) c.stun -= dt;
            // you go where the stick points and stop soon after you let go: enough drift to feel weightless, not so much that you miss
            const k = 1 - Math.exp(-dt * 3.2), go = c.stun > 0 ? 0 : 4.6; c.vx += (c.I.x * go - c.vx) * k * (c.stun > 0 ? 0.3 : 1); c.vy += (c.I.y * go - c.vy) * k * (c.stun > 0 ? 0.3 : 1);
            c.x += c.vx * dt; c.y += c.vy * dt;
            if (c.x < VB.x0 + 0.4 || c.x > VB.x1 - 0.4) { c.vx *= -0.3; c.x = clamp(c.x, VB.x0 + 0.4, VB.x1 - 0.4); } if (c.y < 0 || c.y > VB.y1 - 1.6) { c.vy *= -0.3; c.y = clamp(c.y, 0, VB.y1 - 1.6); }
            if (Math.abs(c.vx) > 0.3) c.face = c.vx > 0 ? PI / 2 : -PI / 2;
            // the money sticks to whoever touches it
            if (c.stun <= 0 && c.carry.length < capOf(c)) { let best = null, bd = 1.15; for (const it of S.items) { if (it.gone || it.by || it.th) continue; const d = Math.hypot(it.x - c.x, it.y - (c.y + 0.9)); if (d < bd) { bd = d; best = it; } } if (best) { best.by = c; c.carry.push(best); tag(c, c.carry.length >= capOf(c) ? 'NOW THROW IT' : 'GOT IT', 1.2); snd('mh-beep', 'click', 0.3); } }
            if (c.I.p0 && c.carry.length) { for (const it of c.carry) throwLoot(c, it); c.carry = []; c.ch.st.swingT = 0; c.k.sw = st + 0.3; c.lab = ''; }
            if (c.carry.length && Math.hypot(BAG.x - c.x, BAG.y - (c.y + 0.6)) < 1.5) { for (const it of c.carry) bank(it, c); c.carry = []; }
            for (const s of S.sent) if (c.k.cool <= st && Math.hypot(s.x - c.x, s.y - (c.y + 0.9)) < 0.95) { c.k.cool = st + 2.5; c.stun = 1; c.s.zaps++; tag(c, 'ZAP! DROPPED IT', 1.4); ctx.vibrate(c.seat, 200); snd('mh-zap', 'click', 0.5); for (const it of c.carry) { it.by = null; it.vx = (rnd() - 0.5) * 3; it.vy = (rnd() - 0.5) * 3; } c.carry = []; const d = Math.hypot(c.x - s.x, c.y + 0.9 - s.y) || 1; c.vx = (c.x - s.x) / d * 5; c.vy = (c.y + 0.9 - s.y) / d * 5; }
            c.ch.st.move = c.k.sw > st ? 'swing' : c.stun > 0 ? 'panic' : c.carry.length ? 'carry' : 'air'; if (c.k.sw > st) c.ch.st.swingT = 1 - (c.k.sw - st) / 0.3;
            c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, Math.sin(T * 0.9 + c.i * 1.7) * 0.25 + (c.stun > 0 ? c.stun * PI * 2 : 0));
          }
        } else {
          for (const c of C) { c.vy -= 9.8 * dt; c.y = Math.max(0, c.y + c.vy * dt); if (c.y === 0) c.vy = 0; c.ch.st.move = c.y > 0 ? 'tumble' : S.pt > 1.4 ? 'cheer' : 'sit'; c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, 0); }
          if (ending < 0) { for (const c of C) { for (const it of c.carry) { earn(it.v / 2, 'DRAGGED OUT', c); c.s.carried++; it.gone = true; } c.carry = []; } wrap(3); }
        }
        // the loot: drifting, carried (in the hand), or flying at the bag
        for (const it of S.items) {
          if (it.gone) continue;
          if (it.by) { const c = it.by, k = c.carry.indexOf(it); it.x = c.x + Math.sin(c.face) * 0.5; it.y = c.y + 1.05 + k * 0.32; it.z = c.z + 0.3; it.r += dt; continue; }
          if (S.ph === 'fall') it.vy -= 9.8 * dt; else if (S.ph === 'grav') continue;
          if (it.th) { // thrown: it flies at the bag, wherever it was thrown from
            const dx = BAG.x - it.x, dy = BAG.y - it.y, d = Math.hypot(dx, dy) || 1; it.vx = dx / d * 9; it.vy = dy / d * 9; it.z = lerp(it.z, 0.6, Math.min(1, dt * 3));
            if (d < 0.7) { bank(it, it.th); continue; }
          } else { it.vx *= 1 - 0.15 * dt; it.vy *= 1 - 0.15 * dt; }
          it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt; it.r += it.w * dt;
          if (it.x < VB.x0 + 2.6 && !it.th) { it.vx = Math.abs(it.vx); } if (it.x > VB.x1 - 0.5) { it.vx = -Math.abs(it.vx); it.x = VB.x1 - 0.5; }
          if (it.y < 0.8 || it.y > VB.y1 - 0.8) { if (S.ph === 'fall') { if (it.y < 0.25) { it.y = 0.25; it.vy *= -0.2; } } else if (!it.th) it.vy = it.y < 2 ? Math.abs(it.vy) : -Math.abs(it.vy); }
          if (!it.th) { if (it.z > 0.2) { it.z = 0.2; it.vz = 0; } else if (it.z < -2.2) it.z = -2.2; }
        }
        // the guards drift on slow loops, away from where the crew starts; in the fall they drop
        S.sent.forEach((s, i) => { const u = st - S.t0; if (S.ph === 'float') { s.x = 2.4 + Math.sin(u * 0.32 + s.ph + 1) * 5.4; s.y = 4.2 + Math.sin(u * 0.5 + s.ph * 2 + 1) * 3.0; } else if (S.ph === 'fall') s.y = Math.max(0.5, s.y - dt * 6); });
        if (lootBar) {
          let a = 0, b = 0; for (const it of S.items) { if (it.gone) continue; const m = it.kind === 'bar' ? lootBar : lootChip; _o.position.set(it.x, it.y, it.z); _o.rotation.set(it.r * 0.6, it.r, it.r * 0.3); _o.scale.setScalar(1.15); _o.updateMatrix(); if (it.kind === 'bar') { m.setMatrixAt(a, _o.matrix); m.setColorAt(a, _c.set(LOOT.bar.col)); a++; } else { m.setMatrixAt(b, _o.matrix); m.setColorAt(b, _c.set(LOOT[it.kind].col)); b++; } }
          lootBar.count = a; lootChip.count = b; for (const m of [lootBar, lootChip]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
          sentM.count = S.ph === 'grav' ? 0 : S.sent.length; S.sent.forEach((s, i) => { _o.position.set(s.x, s.y, 0.2); _o.rotation.set(T * 2 + i, T * 3, 0); _o.scale.setScalar(1.25); _o.updateMatrix(); sentM.setMatrixAt(i, _o.matrix); }); sentM.instanceMatrix.needsUpdate = true;
          if (bagM) bagM.scale.setScalar(lerp(bagM.scale.x, 1 + Math.min(0.5, S.banked / S.items.length * 0.5), Math.min(1, dt * 6)));
        }
        if (S.ph === 'float') { drawFlash(S.sent.map((s, i) => ({ x: s.x, y: s.y, z: 0.85, c: 0, ph: i, s: 0.6 }))); if (ending < 0) mark(BAG.x, BAG.y + 1.3, 0.6, 'BAG'); } else flashM.count = 0;
        if (S.ph === 'grav') meter(null); else meter('MONEY IN THE BAG', S.banked / Math.max(1, S.items.length), { val: `${S.banked} OF ${S.items.length}` });
        if (S.ph === 'float' && S.items.every(it => it.gone)) { S.ph = 'fall'; S.pt = 0; mark(null); share(100000, 'EVERY LAST CHIP', C); big('VAULT EMPTY!', '', 2.6, 'gold'); snd('mh-win', 'ding', 0.6); padAll(); }
      },
      timeUp() { if (S.ph === 'float') { S.ph = 'fall'; S.pt = 0; mark(null); big('TIME TO GO', `${S.banked} of ${S.items.length} in the bag`, 2.6); snd('mh-thud', 'thud', 0.8); CAM.shake = 0.5; padAll(); } },
      exit() { meter(null); flashM.count = 0; if (bagM) bagM.scale.setScalar(1); },
    };
    function throwLoot(c, it) { it.by = null; it.th = c; snd('mh-thud', 'thud', 0.25); }
    function bank(it, c) { it.gone = true; it.by = null; it.th = null; S.banked++; earn(it.v, LOOT[it.kind].w, c); if (c) c.s.carried++; if (bagM) bagM.scale.setScalar(1.35); cash(BAG.x, BAG.y + 0.8, 0.6, 4, { g: 0.5, floor: 0 }); }

    // ---------- 6. THE MOON DIAMOND: one step at a time. Everyone cuts the glass, three crooks open a lock each, everyone lifts ----------
    const HEAT = [0.45, 0.8], GAP = 0.42; // GAP: how far from the top a lock's gap may be when it is tapped (the gap itself is 0.35 either way)
    const ringGap = k => { const g = S.ang[k] - 0.35 - PI / 2; return Math.atan2(Math.sin(g), Math.cos(g)); };
    const STEPS = [['cut', 'CUT THE GLASS'], ['lock', 'OPEN THE LOCKS'], ['lift', 'LIFT IT']];
    function paintSteps() { const at = STEPS.findIndex(s => s[0] === S.ph); xtra(`<div class="steps">${STEPS.map(([id, t], i) => `<p class="${S.ph === 'done' || i < at ? 'ok' : i === at ? 'now' : ''}"><b>${i + 1}</b>${t}${id === 'lock' && i === at ? ` ${S.ring}/3` : ''}</p>`).join('')}</div>`); }
    function gemStep(ph) {
      S.ph = ph; S.pt = 0; meter(null); mark(null); paintSteps();
      if (ph === 'lock') { obj('TAP WHEN THE GAP IS AT THE TOP'); lockTurn(); }
      if (ph === 'lift') { obj('EVERYBODY TAP LIFT'); if (caseM) caseM.visible = false; for (const r of rings) r.visible = false; big('EVERYBODY LIFT!', 'tap as fast as you can', 1.8, 'gold'); }
      padAll();
    }
    function lockTurn() { S.pt = 0; const c = C[S.turn[S.ring]]; S.up = c; big(c.seat.name.toUpperCase(), `lock ${S.ring + 1}: tap when the gap is at the top`, 3, 'gold low'); tag(c, 'YOUR TURN', 3); ctx.vibrate(c.seat, 120); paintSteps(); padAll(); }
    sc.diamond = {
      sets: ['dvault'],
      enter() {
        mood(0x0e1630, 0xc8d8ff, 0x2a3048, 1.5); lightAt(0, 1, -1, 10, 0xd8e8ff, 2.2, [-4, 12, 8]);
        S.ph = 'cut'; S.pt = 0; S.u = 0.2; S.cut = 0; S.hot = 0; S.ring = 0; S.up = null; S.turn = lockTurns(who('hacker').i, n); S.ang = [2.6, 4.4, 1.2]; S.spd = [1.15, -1.35, 1.55]; S.lift = 0; S.tk = 0;
        C.forEach((c, k) => { const a = n === 1 ? 0.5 : -1.25 + k * 2.5 / (n - 1); c.x = Math.sin(a) * 3.9; c.z = -1 + Math.cos(a) * 3.3; c.face = Math.atan2(-c.x, -1 - c.z); });
        if (gem) { gem.position.set(0, 2.1, -1); gem.visible = true; } if (caseM) { caseM.visible = true; caseM.material.opacity = 0.22; caseM.position.y = 2.25; } rings.forEach((r, k) => { r.visible = true; r.rotation.z = S.ang[k]; });
        aim(V(0, 6.0, 9.2), V(0, 1.7, -1.4), 3); CAM.wfov = 52;
      },
      start() { obj('KEEP THE LASER IN THE GREEN'); paintSteps(); },
      pad(c) {
        if (S.ph === 'cut') return one('CUT', 'hold: hotter · let go: cooler');
        if (S.ph === 'lock') return c === S.up ? one('TAP!', 'when the gap is at the top') : waitPad(`${S.up ? S.up.seat.name : ''}'S TURN`, 'Shout when to tap!');
        if (S.ph === 'lift') return one('LIFT!', 'tap fast');
        return waitPad('WE GOT IT!', 'Now run.');
      },
      bot(c) {
        if (S.ph === 'cut') return { ...ZERO, d0: botBurn(c, (HEAT[0] + HEAT[1]) / 2, S.u) };
        if (S.ph === 'lock' && c === S.up) return { ...ZERO, p0: S.pt > 1.2 && Math.abs(ringGap(S.ring)) < 0.2 };
        if (S.ph === 'lift') { c.k.lt = (c.k.lt || 0) - 1 / 60; if (c.k.lt <= 0) { c.k.lt = 0.2 + rnd() * 0.12; return { ...ZERO, p0: true }; } }
        return ZERO;
      },
      step(dt) {
        S.pt += dt; const mus = who('muscle');
        if (S.ph === 'cut' && !CARD) {
          // everyone's laser is one needle: hold and it heats up, let go and it cools; in the green it cuts (the engineer counts double)
          const w = c => does(c, 'engineer') && n > 1 ? 2 : 1, all = C.reduce((a, c) => a + w(c), 0), on = C.filter(c => c.I.d0), part = on.reduce((a, c) => a + w(c), 0) / all;
          S.u = needle(S.u, part, dt); const inb = inBand(S.u, HEAT), over = S.u > HEAT[1];
          if (inb) { S.cut = Math.min(1, S.cut + dt / 9); if (Math.random() < 0.5) spray((Math.random() - 0.5) * 1.6, 2.2 + Math.sin(T * 7) * 0.7, -0.2, 1, [0xff6a5a, 0xffe0e0], { sp: 1.5, up: 1, s: 0.05, life: 0.4 }); }
          S.hot = over ? S.hot + dt : Math.max(0, S.hot - dt * 2);
          if (S.hot > 2) { S.hot = 0; S.u = 0.4; earn(-30000, 'CRACKED THE GLASS'); big('CRACK!', 'too hot: let go of CUT', 2, 'red'); snd('mh-glass', 'thud', 0.8); if (caseM) caseM.material.opacity = Math.min(0.5, caseM.material.opacity + 0.1); for (const c of on) ctx.vibrate(c.seat, 150); }
          meter('LASER HEAT', S.u, { zone: HEAT, cls: over ? 'hot' : '', val: over ? 'TOO HOT! LET GO' : inb ? `CUTTING · ${Math.round(S.cut * 100)}%` : 'HOTTER! HOLD CUT' });
          if (S.cut >= 1) { share(100000, 'GLASS CUT', C); snd('mh-glass', 'thud', 0.6); gemStep('lock'); }
          else if (S.pt > 28) { gemStep('lock'); } // (nobody is holding it: the glass gives up)
        } else if (S.ph === 'lock') {
          const k = S.ring, c = S.up; S.ang[k] += S.spd[k] * dt; mark(0, 2.2 + [1.25, 1.55, 1.85][k] + 0.25, -1, 'GAP HERE');
          if (c.I.p0 && S.pt > 0.5) {
            if (Math.abs(ringGap(k)) < GAP) openLock(c, 60000, 'LOCK OPEN');
            else { c.s.wrong++; S.pt = Math.max(S.pt, 0.5); tag(c, 'MISSED', 1); beep(140, 0.2, 0.07, 'sawtooth'); ctx.vibrate(c.seat, 120); }
          } else if (S.pt > 14) openLock(who('muscle'), 0, ''); // (nobody tapped: somebody kicks it)
        } else if (S.ph === 'lift') {
          for (const c of C) if (c.I.p0) { S.lift += (does(c, 'muscle') && n > 1 ? 2 : 1) / (14 + 12 * n); c.k.up = st + 0.25; c.s.pts += 1000; }
          S.lift = Math.max(0, S.lift - 0.03 * dt); meter('LIFT', S.lift, { val: 'TAP TAP TAP' });
          if (S.lift >= 1 || S.pt > 14) takeGem(S.lift >= 1);
        } else if (S.ph === 'done') {
          S.tk += dt; if (S.tk > 2.6 && !S.alarm) { S.alarm = true; big('ALARM!', 'run to the car!', 2.2, 'red'); flash(0.3, '#ff2020'); snd('mh-sting', 'ding', 0.7); hud.classList.add('alarm'); wrap(2.2); }
        }
        for (let k = 0; k < 3; k++) { if (k < S.ring) S.ang[k] = lerp(S.ang[k], S.ang[k] - ringGap(k), Math.min(1, dt * 8)); if (rings[k]) { rings[k].rotation.z = S.ang[k]; rings[k].material.emissiveIntensity = S.ph === 'lock' && k === S.ring ? 0.9 : 0.15; } }
        // the laser beam comes from whoever is holding CUT (the first of them)
        const cutter = S.ph === 'cut' && C.find(c => c.I.d0); if (beamL) { beamL.visible = !!cutter; if (cutter) { const e = cutter, ax = e.x + Math.sin(e.face) * 0.5, az = e.z + Math.cos(e.face) * 0.5, bx = clamp(e.x * 0.3, -0.7, 0.7), bz = -0.3, L = Math.hypot(bx - ax, bz - az); beamL.position.set((ax + bx) / 2, 1.7 + Math.sin(T * 7) * 0.3, (az + bz) / 2); beamL.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0); beamL.scale.set(L, 1, 1); } }
        if (gem) { if (S.ph === 'done') gem.position.lerp(V(mus.x, 2.5, mus.z), Math.min(1, dt * 5)); else gem.position.y = 2.1 + S.lift * 0.9; gem.rotation.y += dt * 1.2; }
        for (const c of C) { const cutting = S.ph === 'cut' && c.I.d0; c.ch.st.move = S.ph === 'done' ? 'cheer' : S.ph === 'lift' ? 'tug' : cutting ? 'swing' : c === S.up && S.ph === 'lock' ? 'dance' : 'stand'; if (cutting) c.ch.st.swingT = 0.3; c.y = S.ph === 'lift' && c.k.up > st ? 0.12 : 0; place(c); }
      },
      timeUp() { if (S.ph !== 'done') takeGem(false); },
      exit() { xtra(''); meter(null); hud.classList.remove('alarm'); if (beamL) beamL.visible = false; },
    };
    function openLock(c, m, why) { if (m) { earn(m, why, c); tag(c, 'CLICK', 1.2); } S.ring++; beep(1320, 0.12, 0.06); snd('mh-metal', 'click', 0.5); if (S.ring >= 3) gemStep('lift'); else lockTurn(); }
    function takeGem(all) { S.ph = 'done'; S.tk = 0; S.len = 999; meter(null); mark(null); paintSteps(); diamond = true; share(all ? 1200000 : 900000, 'THE MOON DIAMOND', C); for (const r of rings) r.visible = false; if (caseM) caseM.visible = false; big('WE GOT THE DIAMOND!', '', 2.4, 'gold'); snd('mh-win', 'ding', 0.8); flash(0.35, '#bfe8ff'); tag(who('muscle'), 'MINE', 2); padAll(); }

    // ---------- 7. GETAWAY: the moon buggy. The pilot steers round the rocks; the crew throws rocks at the guard cars before they ram ----------
    const SPEED = 15, RAM = 5.5, NEAR = 9; // NEAR: a guard car this close behind is in the picture and can be hit
    // RAM: how long a guard car drives beside the buggy before it rams
    sc.buggy = {
      sets: ['surface', 'plain', 'buggy'],
      enter() {
        mood(0x000000, 0xdfe6ff, 0x30302c, 0.5); lightAt(0, 0, -6, 22, 0xffffff, 2.5, [-18, 22, 10]); stars(true, 1); EARTH.visible = true; EARTH.position.set(30, 70, -300); EARTH.scale.setScalar(30); helmets(true);
        const p = who('pilot'); S.seat = new Map(); let k = 1; for (const c of C) S.seat.set(c, c === p ? 0 : k++);
        S.x = 0; S.vx = 0; S.rocks = []; S.ramps = []; S.rovers = []; S.rockT = 0; S.rampT = 7; S.roverT = 2.5; S.side = 1; S.vy = 0; S.by = 0; S.bay = null; S.bayAt = S.len - 10; S.hits = 0;
        if (bayG) bayG.visible = false; for (const c of C) c.hideTag = true;
        aim(V(0, 11.5, 22), V(0, 0.6, -3), 3); CAM.wfov = 54;
      },
      start() { xhairs(true, '●'); const px = who('pilot'); if (px.xh) px.xh.style.display = 'none'; },
      pad(c) { return does(c, 'pilot') ? stick('Steer ◀ ▶', HONK) : stick('Aim', { label: 'THROW', sub: 'at the guard cars' }); },
      bot(c) {
        if (does(c, 'pilot')) {
          let best = S.x, bd = -1e9; for (const lx of LANES) { let d = 99; for (const r of S.rocks) if (!r.hit && Math.abs(r.x - lx) < 2.6 && r.z < 3 && r.z > -45) d = Math.min(d, -r.z); let v = d - Math.abs(lx - S.x) * 2; if (S.bay && S.bay.gap === lx) v += 60; if (v > bd) { bd = v; best = lx; } }
          return { ...ZERO, x: clamp((best - S.x) * 0.9, -1, 1) };
        }
        let best = null, bs = 1e9; for (const r of S.rovers) { if (r.st !== 'chase' || r.z > NEAR) continue; const s = -r.t + (r.mark === c.i ? -3 : 0); if (s < bs) { bs = s; best = r; } }
        if (!best) return ZERO; best.mark ??= c.i; const q = toScreen(best.x, 1.2, best.z), a = aimBot(c, q.x, q.y), ok = a.on && st >= (c.k.nextS ?? 0); if (ok) c.k.nextS = st + 0.6 + rnd() * 0.8;
        return { ...ZERO, x: a.x, y: a.y, p0: ok };
      },
      step(dt) {
        const drv = who('pilot'), d = SPEED * dt;
        S.vx = lerp(S.vx, drv.I.x * 7.5 * (S.by > 0 ? 0.4 : 1), Math.min(1, dt * 7)); S.x = clamp(S.x + S.vx * dt, -4.4, 4.4); honk(drv);
        if (surfTex) surfTex.offset.y = (surfTex.offset.y + d / 10) % 1;
        // in the air (a ramp, a bump): float, then land
        if (S.by > 0) { S.vy -= MOON_G * dt; S.by += S.vy * dt; if (S.by <= 0) { S.by = 0; S.vy = 0; puff(S.x, 0.4, 0, 1.6, 1.2, 0, 0.5, 2); CAM.shake = 0.35; snd('mh-thud', 'thud', 0.5); } }
        // the road: one rock at a time, a yellow ramp now and then
        S.rockT -= dt; if (S.rockT <= 0 && st < S.bayAt - 7 && ending < 0) { S.rockT = 1.5 + rnd() * 0.7; const lane = rnd() < 0.5 ? LANES.reduce((a, b) => Math.abs(b - S.x) < Math.abs(a - S.x) ? b : a) : pick(rnd, LANES); S.rocks.push({ x: lane + (rnd() - 0.5) * 0.6, z: -120, s: 1.0 + rnd() * 0.6, r: rnd() * 6 }); }
        S.rampT -= dt; if (S.rampT <= 0 && st < S.bayAt - 8) { S.rampT = 8 + rnd() * 3; const x = pick(rnd, LANES); S.ramps.push({ x, z: -140 }); }
        for (const r of S.rocks) { r.z += d; if (!r.hit && S.by < r.s * 1.2 && Math.abs(r.x - S.x) < 1.3 + r.s * 0.6 && Math.abs(r.z) < 2.6 + r.s * 0.4) { r.hit = true; earn(-35000, 'HIT A ROCK'); drv.s.dents++; tag(drv, 'BONK', 1.2); ctx.vibrate(drv.seat, 180); CAM.shake = 0.8; snd('mh-metal', 'thud', 0.8); spray(r.x, 1, -2, 14, [0x86847e, 0xc8ccd2, 0xf2c230], { sp: 5, up: 4, s: 0.14 }); if (S.by === 0) { S.vy = 1.8; S.by = 0.01; } } else if (!r.hit && !r.by && r.z > 4) { r.by = true; earn(10000, '', drv); } }
        for (const r of S.ramps) { r.z += d; if (!r.used && S.by === 0 && Math.abs(r.x - S.x) < 1.7 && r.z > -0.5 && r.z < 2) { r.used = true; S.vy = 5.0; S.by = 0.05; earn(30000, 'BIG JUMP', drv); for (const c of C) c.k.floatV = 1 + rnd() * 1.4; } }
        S.rocks = S.rocks.filter(r => r.z < 25); S.ramps = S.ramps.filter(r => r.z < 25);
        // the guard cars: each comes up on one side, drives along, flashes, then rams
        const cap = n < 2 ? 0 : n < 5 ? 2 : 3, live = S.rovers.filter(r => r.st === 'chase').length; S.roverT -= dt;
        if (S.roverT <= 0 && live < cap && st < S.bayAt - 4) { S.roverT = Math.max(1.4, 3.4 - n * 0.28); S.side = -S.side; const same = S.rovers.filter(r => r.st === 'chase' && r.side === S.side).length; S.rovers.push({ side: S.side, off: 4.6 + same * 2.6, x: S.x + S.side * 9, z: 26, tz: 2.5 + same * 3, st: 'chase', t: 0, ph: rnd() * 6, sp: 0 }); }
        for (const r of S.rovers) {
          r.t += dt;
          if (r.st === 'chase') {
            const ram = r.t > RAM; r.z += (r.tz - r.z) * Math.min(1, dt * 1.6); r.x += (S.x + r.side * (ram ? 0.6 : r.off) - r.x) * Math.min(1, dt * (ram ? 5 : 2.2));
            if (ram && Math.abs(r.x - S.x) < 2.5) { r.st = 'spin'; r.t = 0; earn(-40000, 'RAMMED'); S.vx += -r.side * 6; CAM.shake = 0.7; snd('mh-metal', 'thud', 0.7); big('RAMMED', 'throw rocks at the guard cars', 1.4, 'red'); }
          } else { r.z += dt * 16; r.sp += dt * 9; }
        }
        S.rovers = S.rovers.filter(r => r.z < 60);
        for (const c of C) {
          if (c === drv) continue; const H = innerHeight; let best = null, bd = H * 0.13;
          for (const r of S.rovers) { if (r.st !== 'chase' || r.z > NEAR) continue; const q = toScreen(r.x, 1.2, r.z), dd = Math.hypot(q.x - c.hx, q.y - c.hy); if (dd < bd) { bd = dd; best = { r, q }; } }
          // near a guard car the crosshair slows down and leans toward it, so a thumb can hold it there
          moveX(c, dt, best ? 0.55 : 0.95); if (best && !CARD) { const k = Math.min(1, dt * 2.6); c.hx += (best.q.x - c.hx) * k; c.hy += (best.q.y - c.hy) * k; }
          if (c.xh) c.xh.classList.toggle('on', !!best);
          if (c.I.p0 && st >= (c.k.cd || 0) && !CARD) { c.k.cd = st + 0.35; fireX(c); spray(S.x + (rnd() - 0.5), 2.2 + S.by, 2.4, 2, 0x86847e, { sp: 2, up: 2, s: 0.2, life: 0.5, g: MOON_G });
            if (best) { const r = best.r; r.st = 'spin'; r.t = 0; c.s.hits++; S.hits++; earn(25000, 'GUARD CAR HIT', c); blast(r.x, 1.2, r.z, 1.5, 3); snd('mh-glass', 'thud', 0.5); } }
        }
        // the pod bay: a wall with one open door; line up with it
        if (!S.bay && st >= S.bayAt) { const gap = pick(rnd, LANES); S.bay = { gap, z: -125 }; if (bayG) bayG.visible = true; for (const r of S.rovers) if (r.st === 'chase') { r.st = 'spin'; r.t = 0; } big('THE ESCAPE PODS!', `drive into the ${gap < -1 ? 'LEFT' : gap > 1 ? 'RIGHT' : 'MIDDLE'} door`, 2.6, 'gold'); obj('DRIVE INTO THE DOOR'); }
        if (S.bay) { const b = S.bay; b.z = Math.min(b.z + d, 30); if (bayG) bayG.position.set(b.gap, 0, b.z); if (!b.done) { mark(b.gap, 5.2, b.z + 2.4, 'IN HERE'); if (b.z > -3) { b.done = true; mark(null); if (Math.abs(S.x - b.gap) < 1.6) { share(120000, 'STRAIGHT IN', C); big('WE MADE IT!', '', 2, 'gold'); snd('mh-win', 'ding', 0.6); } else { earn(-30000, 'MISSED THE DOOR'); drv.s.dents++; blast(S.x, 1.5, -2, 2.4, 6); snd('mh-boom', 'thud', 0.8); big('CRASH!', 'through the wall, then', 2, 'red'); } wrap(1.2); } } }
        // draw: rocks, ramps, the guard cars (with light bars), the buggy and the crew
        if (rockM) { let k = 0; for (const r of S.rocks) { if (r.hit || k >= 30) continue; _o.position.set(r.x, r.s * 0.5, r.z); _o.rotation.set(r.r, r.r * 0.7, 0); _o.scale.setScalar(r.s); _o.updateMatrix(); rockM.setMatrixAt(k++, _o.matrix); } rockM.count = k; rockM.instanceMatrix.needsUpdate = true; k = 0; for (const r of S.ramps) { if (k >= 6) break; _o.position.set(r.x, 0, r.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); rampM.setMatrixAt(k++, _o.matrix); } rampM.count = k; rampM.instanceMatrix.needsUpdate = true; }
        drawPeople(roversM, S.rovers.map(r => ({ x: r.x, z: r.z, face: r.st === 'spin' ? r.sp : 0, roll: r.st === 'spin' ? r.sp * 0.6 : 0, y: r.st === 'spin' ? Math.min(2, r.t * 2) : 0 })));
        drawFlash(S.rovers.filter(r => r.st === 'chase').flatMap((r, i) => [{ x: r.x - 0.45, y: 1.95, z: r.z - 0.3, c: 0, ph: i, s: r.t > RAM - 1.8 ? 1.7 : 1 }, { x: r.x + 0.45, y: 1.95, z: r.z - 0.3, c: r.t > RAM - 1.8 ? 0 : 1, ph: i, s: r.t > RAM - 1.8 ? 1.7 : 1 }]));
        BG.root.position.set(S.x, S.by + Math.abs(Math.sin(T * 9)) * 0.05 * (S.by ? 0 : 1), 0); BG.root.rotation.set(S.by > 0 ? -S.vy * 0.03 : 0, -S.vx * 0.02, Math.sin(T * 7) * 0.012); BG.root.updateMatrixWorld(true);
        for (const c of C) { const s = BG.seat(S.seat.get(c)), up = S.by > 0 ? Math.min(1.2, S.by * 0.35 * (c.k.floatV || 1)) : 0; seatOn(c, BG.root, { x: s.x, y: 1.35 + up, z: s.z, a: PI, sc: 0.8 }, c === drv ? 'drive' : S.by > 0 ? 'tumble' : c.k.cd > st ? 'swing' : 'sit'); if (c.k.cd > st) c.ch.st.swingT = 1 - (c.k.cd - st) / 0.35; c.ch.st.steer = c === drv ? drv.I.x : 0; }
        if (dt && Math.random() < 0.4) puff(S.x + (Math.random() - 0.5) * 2.2, 0.3, 2.6, 0.4, 0.7, (Math.random() - 0.5) * 2, 0.5, 5);
        aim(V(S.x * 0.5, 11.5 + S.by * 0.5, 22), V(S.x * 0.6, 0.6 + S.by * 0.4, -3), 3);
      },
      timeUp() { if (!S.bay || !S.bay.done) wrap(1.4); },
      exit() { xhairs(false); roversM.count = 0; flashM.count = 0; if (rockM) { rockM.count = 0; rampM.count = 0; } if (bayG) bayG.visible = false; },
    };

    // ---------- 8. FLY HOME: one pod each, through the rocks and the money that fell out of the bag ----------
    const PODB = { x: 8, y: 4.2 };
    function podDraw(list) { // list: [{c, x, y, z, rx, rz, ry}] → pods, their glass tops, their crooks
      let k = 0; for (const p of list) {
        _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); _o.scale.setScalar(p.s || 1); _o.updateMatrix(); podM.setMatrixAt(k, _o.matrix); podGlass.setMatrixAt(k, _o.matrix); podM.setColorAt(k, _c.set(p.c.col).lerp(WHITE, 0.35));
        const c = p.c; c.ch.root.position.set(p.x, p.y - 0.12 * (p.s || 1), p.z); c.ch.root.rotation.set(p.rx || 0, (p.ry || 0) + (p.face ?? PI), p.rz || 0); c.ch.root.scale.setScalar(0.42 * (p.s || 1)); c.ch.st.move = p.move || 'drive'; k++;
      }
      podM.count = podGlass.count = k; podM.instanceMatrix.needsUpdate = true; podGlass.instanceMatrix.needsUpdate = true; if (podM.instanceColor) podM.instanceColor.needsUpdate = true;
    }
    const FLY = 24, FAR = 150; // how fast the pods fly, and how far off things come into view (six seconds)
    sc.pods = {
      sets: ['space'],
      enter() {
        mood(0x000005, 0xdfe6ff, 0x202030, 0.6); lightAt(0, 0, -10, 20, 0xffffff, 2.3, [-14, 12, 10]); stars(true, 1); EARTH.visible = true; EARTH.position.set(0, -24, -520); EARTH.scale.setScalar(40); EARTH.rotation.y = 0.3;
        C.forEach((c, k) => { c.x = -5 + (k + 0.5) * (10 / n); c.y = (k % 2 ? 1 : -1) * 1.2; Object.assign(c.k, { spin: 0, dash: 0, dcd: 0 }); });
        S.ast = []; S.loot = []; S.astT = 1.5; S.lootT = 0;
        aim(V(0, 6.5, 15), V(0, -0.5, -12), 3); CAM.wfov = 60;
      },
      pad() { return stick('Fly your pod', { label: 'DASH', sub: 'zoom past a rock' }); },
      bot(c) {
        let ax = 0, ay = 0, dash = false;
        for (const a of S.ast) { if (a.hit || a.z < -40 || a.z > 2) continue; const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d < a.s + 1.6) { ax += Math.sign(dx || 1) * 1.6; ay += Math.sign(dy || 1) * 0.8; if (a.z > -10 && d < a.s + 1) dash = true; } }
        if (!ax && !ay) { let best = null, bd = 1e9; for (const l of S.loot) { if (l.got || l.z < -60 || l.z > 0) continue; const d = Math.hypot(l.x - c.x, l.y - c.y) - l.z * 0.05 + (l.mark != null && l.mark !== c.i ? 4 : 0); if (d < bd) { bd = d; best = l; } } if (best) { best.mark = c.i; ax = (best.x - c.x) * 0.6; ay = (best.y - c.y) * 0.6; } }
        return { ...ZERO, x: clamp(ax, -1, 1), y: clamp(ay, -1, 1), p0: dash && c.k.dcd <= st && (c.k.alert ??= rnd()) > 0.3 };
      },
      step(dt) {
        const d = FLY * dt; EARTH.scale.setScalar(40 + Math.min(1, st / S.len) * 140); EARTH.rotation.y += dt * 0.02;
        const last = S.len - FAR / FLY + 1; // nothing new that could not reach the crew before the scene is over
        S.astT -= dt; if (S.astT <= 0 && st < last) { S.astT = Math.max(0.5, 1.25 - n * 0.1) + rnd() * 0.3; const t = C[(rnd() * n) | 0]; S.ast.push({ x: clamp(t.x + (rnd() - 0.5) * 5, -PODB.x, PODB.x), y: clamp(t.y + (rnd() - 0.5) * 4, -PODB.y, PODB.y), z: -FAR, s: 0.9 + rnd() * 0.9, r: rnd() * 6, w: (rnd() - 0.5) * 2 }); }
        S.lootT -= dt; if (S.lootT <= 0 && st < last) { S.lootT = Math.max(0.55, 1.5 - n * 0.13); const x0 = (rnd() - 0.5) * PODB.x * 1.7, y0 = (rnd() - 0.5) * PODB.y * 1.6; for (let k = 0; k < 3; k++) S.loot.push({ x: x0, y: y0, z: -FAR - k * 6, r: rnd() * 6 }); }
        for (const a of S.ast) { a.z += d; a.r += a.w * dt; } for (const l of S.loot) { l.z += d; l.r += dt * 2; }
        for (const c of C) {
          if (c.k.spin > 0) c.k.spin -= dt; const ctl = c.k.spin > 0 ? 0 : 1;
          const k = 1 - Math.exp(-dt * 5); if (c.k.dash <= 0) { c.vx += (c.I.x * 7 * ctl - c.vx) * k; c.vy += (c.I.y * 6 * ctl - c.vy) * k; }
          if (c.I.p0 && c.k.dcd <= st && ctl) { c.k.dcd = st + 1.6; c.k.dash = 0.4; const m = Math.hypot(c.I.x, c.I.y); c.vx = m > 0.2 ? c.I.x / m * 13 : 13 * (c.x > 0 ? -1 : 1); c.vy = m > 0.2 ? c.I.y / m * 13 : 0; tag(c, 'WHOOSH', 0.6); }
          c.k.dash = Math.max(0, c.k.dash - dt);
          c.x = clamp(c.x + c.vx * dt, -PODB.x, PODB.x); c.y = clamp(c.y + c.vy * dt, -PODB.y, PODB.y);
          for (const a of S.ast) if (!a.hit && c.k.dash <= 0 && c.k.spin <= 0 && Math.abs(a.z) < a.s + 0.7 && Math.hypot(a.x - c.x, a.y - c.y) < a.s + 0.75) { a.hit = true; c.k.spin = 1.0; c.s.dents++; earn(-25000, 'HIT A ROCK', c); tag(c, 'OUCH', 1); ctx.vibrate(c.seat, 180); cash(c.x, c.y, 0.5, 8, { g: 0, sp: 6, up: 2 }); spray(a.x, a.y, a.z, 8, 0x8a8580, { sp: 6, up: 3, g: 0, s: 0.2 }); snd('mh-metal', 'thud', 0.6); c.vx = clamp(c.x - a.x, -1, 1) * 5; c.vy = clamp(c.y - a.y, -1, 1) * 5; }
          for (const l of S.loot) if (!l.got && Math.abs(l.z) < 1.6 && Math.hypot(l.x - c.x, l.y - c.y) < 1.7) { l.got = true; earn(10000, 'CASH', c); c.s.carried++; tag(c, '+$10K', 0.7); }
        }
        // two pods in one place push each other apart, or nobody can tell which one is theirs
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = C[i], b = C[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= 1.7) continue; const f = (1.7 - d) * Math.min(1, dt * 6) / 2, ux = d > 0.05 ? dx / d : 1, uy = d > 0.05 ? dy / d : 0; a.x = clamp(a.x - ux * f, -PODB.x, PODB.x); b.x = clamp(b.x + ux * f, -PODB.x, PODB.x); a.y = clamp(a.y - uy * f, -PODB.y, PODB.y); b.y = clamp(b.y + uy * f, -PODB.y, PODB.y); }
        S.ast = S.ast.filter(a => a.z < 12); S.loot = S.loot.filter(l => l.z < 12 && !l.got);
        podDraw(C.map((c, k) => ({ c, x: c.x, y: c.y, z: -k * 0.2, rx: c.vy * 0.05, rz: -c.vx * 0.05 + (c.k.spin > 0 ? c.k.spin * PI * 2 : 0), move: c.k.spin > 0 ? 'panic' : 'drive' })));
        { let k = 0; for (const c of C) { _o.position.set(c.x, c.y - 0.1, 1.15 - c.i * 0.2); _o.rotation.set(-PI / 2, 0, 0); const L = c.k.dash > 0 ? 3.2 : 0.9 + Math.hypot(c.vx, c.vy) * 0.1; _o.scale.set(0.42, L * (0.85 + Math.random() * 0.3), 0.42); _o.updateMatrix(); glowM.setMatrixAt(k++, _o.matrix); } glowM.count = k; glowM.instanceMatrix.needsUpdate = true; glowM.material.color.set(0x6ac8ff); }
        // a red ring where a rock will come through, closing in as it gets near
        drawRings(S.ast.filter(a => !a.hit && a.z > -42 && a.z < 0).map(a => ({ x: a.x, y: a.y, z: 0, s: (a.s + 0.6) * (1 - a.z / 42 * 0.9), col: 0xff2a2a })));
        if (astM) {
          let k = 0; for (const a of S.ast) { if (a.hit || k >= 46) continue; _o.position.set(a.x, a.y, a.z); _o.rotation.set(a.r, a.r * 0.6, 0); _o.scale.setScalar(a.s); _o.updateMatrix(); astM.setMatrixAt(k++, _o.matrix); } astM.count = k; astM.instanceMatrix.needsUpdate = true;
          k = 0; for (const l of S.loot) { if (k >= 60) break; _o.position.set(l.x, l.y, l.z); _o.rotation.set(l.r, l.r * 0.5, 0.3); _o.scale.setScalar(1.5); _o.updateMatrix(); brickM.setMatrixAt(k++, _o.matrix); } brickM.count = k; brickM.instanceMatrix.needsUpdate = true;
        }
        const mx = C.reduce((a, c) => a + c.x, 0) / n, my = C.reduce((a, c) => a + c.y, 0) / n;
        aim(V(mx * 0.3, my * 0.3 + 6.5, 15), V(mx * 0.35, my * 0.35 - 0.5, -12), 3);
      },
      timeUp() { big('THERE\'S EARTH!', '', 2.2, 'gold'); wrap(2.4); },
      exit() { podM.count = podGlass.count = glowM.count = ringM.count = 0; if (astM) astM.count = brickM.count = 0; for (const c of C) c.ch.root.scale.setScalar(1); },
    };

    // ---------- 9. SPLASHDOWN: every pod falls toward the pool; one tap opens the chute, in the green is best ----------
    sc.chute = {
      sets: ['sky'],
      enter() {
        mood(0x5aa8e8, 0xffffff, 0x406080, 1.1); lightAt(0, 0, 0, 14, 0xfff4e0, 2.2, [-6, 12, 10]);
        C.forEach((c, k) => { c.x = -8 + (k + 0.5) * (16 / n); c.y = (k % 2 ? 0.9 : -0.9); c.k.pull = -1; c.k.res = ''; });
        S.ph = 'fall'; S.alt = 1; S.ct = 0; S.lt = 0; S.dur = S.len - 3; S.clouds = Array.from({ length: 30 }, () => ({ x: (rnd() - 0.5) * 40, y: -30 + rnd() * 60, z: -8 - rnd() * 20, s: 1.5 + rnd() * 3 }));
        aim(V(0, 1.5, 19), V(0, 0.6, 0), 3); CAM.wfov = 52;
      },
      pad(c) {
        if (S.ph === 'fall' && c.k.pull < 0) return one('PULL', 'once, in the green');
        return waitPad({ perfect: 'PERFECT!', 'bit early': 'A BIT EARLY', early: 'TOO EARLY', late: 'A BIT LATE', splat: 'TOO LATE' }[c.k.res] || 'SPLASH', 'Watch the big screen.');
      },
      bot(c) { return S.ph === 'fall' && c.k.pull < 0 && S.alt < (CHUTE[0] + CHUTE[1]) / 2 + (c.k.err ??= (rnd() - 0.5) * 0.34) ? { ...ZERO, p0: true } : ZERO; },
      step(dt) {
        if (S.ph === 'fall') {
          S.ct += dt; if (C.every(c => c.k.pull >= 0)) S.ct += dt * 2; // everyone's chute is out: down to the pool a little quicker
          S.alt = Math.max(0, 1 - S.ct / S.dur);
          for (const c of C) if (c.k.pull < 0 && (c.I.p0 || S.alt <= 0) && !CARD) pullChute(c);
          meter('HEIGHT', S.alt, { zone: CHUTE, val: S.alt > CHUTE[1] ? 'WAIT…' : S.alt >= CHUTE[0] ? 'PULL NOW!' : 'TOO LOW!', cls: S.alt < CHUTE[0] ? 'hot' : '' });
          if (S.alt <= 0) { S.ph = 'land'; S.lt = 0; meter(null); padAll(); flash(0.4, '#bfe8ff'); for (const c of C) spray(c.x, -3, 0.5, 14, [0x9ad0ff, 0xffffff, 0x2ab8e8], { sp: 6, up: 6, s: 0.12, life: 1.2 }); snd('mh-splash', 'thud', 0.8); const k = C.filter(c => c.k.res === 'perfect').length; big('SPLASHDOWN!', k ? `${k} of ${n} hit the pool` : 'nobody hit the pool', 2.6, 'gold'); wrap(2.8); }
        } else S.lt += dt;
        const list = C.map(c => ({ c, x: c.x, y: c.y + Math.sin(T * 6 + c.i) * 0.03 + (S.ph === 'land' ? -S.lt * 3 : 0), z: 0, rz: Math.sin(T * 1.3 + c.i) * (c.k.pull >= 0 ? 0.06 : 0.2), face: 0, s: 1.25, move: c.k.pull < 0 ? 'panic' : 'drive', op: c.k.pull >= 0 }));
        podDraw(list);
        { let k = 0; for (const p of list) { if (!p.op) continue; _o.position.set(p.x, p.y + 3.3, 0); _o.rotation.set(0, T * 0.3, Math.sin(T * 1.5 + p.c.i) * 0.08); _o.scale.setScalar(Math.min(1, (st - p.c.k.pullT) * 3 + 0.2) * (n > 5 ? 0.62 : 0.8)); _o.updateMatrix(); chuteM.setMatrixAt(k, _o.matrix); chuteM.setColorAt(k, _c.set(p.c.col)); k++; } chuteM.count = k; chuteM.instanceMatrix.needsUpdate = true; if (chuteM.instanceColor) chuteM.instanceColor.needsUpdate = true; }
        if (cloudM) { let k = 0; for (const cl of S.clouds) { cl.y += 14 * dt; if (cl.y > 30) { cl.y -= 60; cl.x = (rnd() - 0.5) * 40; } _o.position.set(cl.x, cl.y, cl.z); _o.rotation.set(0, cl.x, 0); _o.scale.set(cl.s * 1.6, cl.s * 0.8, cl.s); _o.updateMatrix(); cloudM.setMatrixAt(k++, _o.matrix); } cloudM.count = k; cloudM.instanceMatrix.needsUpdate = true; cloudM.material.color.set(0xf4f8ff); }
      },
      exit() { meter(null); podM.count = podGlass.count = chuteM.count = 0; if (cloudM) { cloudM.count = 0; cloudM.material.color.set(0xdfe6f4); } for (const c of C) c.ch.root.scale.setScalar(1); },
    };
    function pullChute(c) {
      const g = chuteGrade(S.alt); c.k.pull = S.alt; c.k.pullT = st; c.k.res = g; pad(c);
      if (g === 'perfect') { earn(60000, 'HIT THE POOL', c); tag(c, 'PERFECT', 2.4); }
      else if (g === 'bit early') { earn(25000, 'CLOSE', c); tag(c, 'BIT EARLY', 2.4); }
      else if (g === 'early') { earn(-20000, 'LANDED FAR AWAY', c); tag(c, 'TOO EARLY', 2.4); c.s.wrong += 2; }
      else if (g === 'late') { earn(10000, 'HARD SPLASH', c); tag(c, 'BIT LATE', 2.4); }
      else { earn(-40000, 'SPLAT', c); c.s.splat = 1; tag(c, 'SPLAT', 2.4); ctx.vibrate(c.seat, 300); }
      snd('mh-door', 'click', 0.3);
    }

    // ---------- 10. THE SPLIT: the backyard, pods steaming in the pool. Count the money, find the rat, read about yourselves in the paper ----------
    let rat = [];
    sc.split = {
      sets: ['yard', 'rocket'],
      enter() {
        mood(0x0a1024, 0xffe2b0, 0x1a2a1a, 0.75); lightAt(0, 0, 0, 12, 0xffd9a0, 2.2, [1.5, 10, 3]); MOON.visible = true; MOON.position.set(-30, 46, -120); MOON.scale.setScalar(9); stars(true, 0.7);
        RK.root.visible = false; // (the rocket stayed on the moon)
        const k = clamp(Math.round(Math.max(0, take) / 50000), 0, 90); for (let i = 0; i < k; i++) { _o.position.set(-1.2 + (i % 8) * 0.34, 1.07 + Math.floor(i / 32) * 0.13, -0.6 + (Math.floor(i / 8) % 4) * 0.36); _o.rotation.set(0, (i * 0.7) % 0.3, 0); _o.scale.setScalar(1); _o.updateMatrix(); cashPile.setMatrixAt(i, _o.matrix); } cashPile.count = k; cashPile.instanceMatrix.needsUpdate = true;
        C.forEach((c, k2) => { const a = PI / 2 + (k2 + 0.5) / n * PI * 2; c.x = Math.cos(a) * 2.7; c.z = Math.sin(a) * 2.0 + 0.2; c.face = Math.atan2(-c.x, -c.z); c.vote = null; c.next = false; });
        S.ph = 'count'; S.pt = 0; S.len = 999; S.half = null; S.pods = C.map((c, k2) => ({ x: POOL.x - POOL.w / 2 + 0.9 + (k2 % 4) * 1.5, z: POOL.z - 1 + (k2 >> 2) * 1.8, r: rnd() * 6 }));
        aim(V(-1.5, 7, 10), V(-2, 0.8, 0), 2); CAM.wfov = 46; obj('COUNT THE MONEY');
        if (diamond && gem) { const m = who('muscle'), g2 = new THREE.Mesh(gem.geometry, gem.material); g2.scale.setScalar(0.7); g2.position.set(0, -0.3, 0.12); m.ch.hold(g2); tag(m, 'THE DIAMOND', 5); }
      },
      pad(c) {
        if (S.ph === 'rat' && n > 1) return { kind: 'pick', title: 'WHO IS THE RAT?', body: 'Somebody told the robots we were coming. Vote.', cols: 2, sel: c.vote ? 'v' + c.vote.i : undefined, options: C.filter(o => o !== c).map(o => ({ id: 'v' + o.i, label: o.seat.name, color: o.col })) };
        if (S.ph === 'paper') return { kind: 'pick', title: 'WE MADE THE NEWS', body: 'Read it on the big screen.', keep: true, sel: c.next ? '_next' : '', options: [{ id: '_next', label: c.next ? 'DONE ✓' : 'DONE', sub: c.next ? 'waiting for the others' : 'when you have read it', color: c.R.color }] };
        return waitPad('HOME AT LAST', 'Watch the big screen.');
      },
      onPick(c, id) {
        if (S.ph === 'paper' && id === '_next') { if (!c.next) { c.next = true; ctx.sfx('click', 0.5); pad(c); } return; }
        if (S.ph !== 'rat' || id[0] !== 'v') return; const o = C[+id.slice(1)]; if (!o || o === c) return; c.vote = o; ctx.sfx('click', 0.6); paintVotes();
      },
      bot(c) { if (S.ph === 'rat' && !c.vote && S.pt > 1 + c.i * 0.4) { const others = C.filter(o => o !== c); this.onPick(c, 'v' + pick(rnd, others).i); } return ZERO; },
      step(dt) {
        S.pt += dt;
        if (S.ph === 'count') {
          const u = clamp(S.pt / (test ? 1 : 3.5), 0, 1), won = take >= target(n); big(money(take * u), u < 1 ? `we need ${money(target(n))}` : won ? `we needed ${money(target(n))}: YOU WIN` : `we needed ${money(target(n))}: not enough`, 0.3, u >= 1 && won ? 'gold' : '', true);
          if (S.pt > (test ? 1.5 : 6.5)) { S.ph = n > 1 ? 'rat' : 'paper'; S.pt = 0; if (n > 1) { obj('FIND THE RAT'); big('WHO IS THE RAT?', 'vote on your phone', 2.4, 'red'); paintVotes(); } padAll(); }
        } else if (S.ph === 'rat') {
          if (C.filter(c => c.vote).length > n / 2) S.half ??= S.pt;
          if ((C.every(c => c.vote || (!c.seat.bot && !c.seat.on)) && S.pt > 2) || S.pt > (test ? 5 : Math.min(20, (S.half ?? 20) + 7))) {
            rat = voted(C.filter(c => c.vote).map(c => c.vote.s.id)); const r = C.filter(c => rat.includes(c.s.id)); xtra('');
            if (r.length) { big(r.map(c => c.seat.name).join(' & '), ctx.drinksOn ? (r.length > 1 ? 'are the rats: drink' : 'is the rat: drink') : (r.length > 1 ? 'are the rats' : 'is the rat'), 3.4, 'red'); r.forEach(c => tag(c, 'RAT', 5)); } else big('NO RAT', 'nobody voted', 2.6);
            S.ph = 'reveal'; S.pt = 0; padAll();
          }
        } else if (S.ph === 'reveal') { if (S.pt > (test ? 1 : 3.8)) { S.ph = 'paper'; S.pt = 0; obj('THE MORNING PAPER'); showPaper(); tagsOn = false; padAll(); } }
        else if (S.ph === 'paper') { if (n === 1 && !S.np) { S.np = 1; showPaper(); tagsOn = false; } const h = C.filter(c => human(c) && !slow(c)); if (S.pt > (test ? 1.5 : 16) || (S.pt > 2.5 && (h.length ? h.every(c => c.next) : S.pt > 7))) wrap(0); }
        for (const c of C) { c.ch.st.move = S.ph === 'reveal' && rat.includes(c.s.id) ? (ctx.drinksOn ? 'drink' : 'sulk') : S.ph === 'count' && take >= target(n) ? 'cheer' : S.ph === 'rat' && c.vote ? 'dance' : 'stand'; place(c); }
        // the pods bob in the pool, still steaming
        let k = 0; for (const p of S.pods) { _o.position.set(p.x, 0.25 + Math.sin(T * 1.5 + p.r) * 0.06, p.z); _o.rotation.set(Math.sin(T + p.r) * 0.1, p.r, 0.12); _o.scale.setScalar(0.7); _o.updateMatrix(); podM.setMatrixAt(k, _o.matrix); podGlass.setMatrixAt(k, _o.matrix); podM.setColorAt(k, _c.set(C[k].col).lerp(WHITE, 0.35)); k++; if (Math.random() < 0.05) puff(p.x, 0.8, p.z, 0.3, 1.6, 0, 0.8, 0); }
        podM.count = podGlass.count = k; podM.instanceMatrix.needsUpdate = true; podGlass.instanceMatrix.needsUpdate = true; if (podM.instanceColor) podM.instanceColor.needsUpdate = true;
      },
      exit() { xtra(''); podM.count = podGlass.count = 0; },
    };
    function paintVotes() { xtra(`<div class="names"><h4>WHO IS THE RAT?</h4>${C.filter(c => c.vote).map(c => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>☞ ${esc(c.vote.seat.name)}</p>`).join('')}</div>`); }
    function showPaper() {
      const h = headline(take, n, diamond), mvp = topEarner();
      el.fin.innerHTML = `<div class="np"><div class="mast">THE DAILY ORBIT</div><h1>${esc(h.big)}</h1><h3>${esc(crewName)} GET ${esc(money(take))}${diamond ? ' AND THE MOON DIAMOND' : ''}</h3><p>${esc(h.sub)}</p>
        <div class="row"><span>WE GOT<b>${esc(money(take))}</b></span><span>WE NEEDED<b>${esc(money(target(n)))}</b></span>${mvp ? `<span>TOP EARNER<b>${esc(mvp.seat.name)}</b></span>` : ''}</div></div>`;
      el.fin.classList.add('on'); snd(h.win ? 'mh-win' : 'mh-sting', 'ding', 0.7);
    }
    const topEarner = () => { let b = null; for (const c of C) if (c.s.pts > 0 && (!b || c.s.pts > b.s.pts)) b = c; return b; };

    // ================= the end: the headline and the drinks =================
    function finish() {
      const h = headline(take, n, diamond), rows = tally(C.map(c => c.s), { win: h.win, rat });
      G.results = rows.map(r => ({ id: r.id, take: r.take, give: r.give, win: r.win, note: r.note }));
      const mvp = topEarner(); G.headline = `MOON HEIST · ${crewName} · ${money(take)} of ${money(target(n))}${diamond ? ' + the Moon Diamond' : ''}${mvp ? ` · top earner ${mvp.seat.name}` : ''}`;
      G.win = h.win; G.done = true;
    }

    // ================= every frame =================
    const G = {
      scene, camera, done: false, results: [], headline: '', C, CAM, RK,
      get sc() { return S && S.m.id; }, get st() { return st; }, get T() { return T; }, get take() { return take; }, get S() { return S; }, get crew() { return crewName; }, get diamond() { return diamond; }, get card() { return CARD; },
      readMax: Math.max(0.1, ctx.opt('mhread', test ? 0.6 : READ.max)), // the longest a scene's card waits for READY (?mhread= seconds)
    };
    let clockLab = null, hurryOn = false, tickS = -1;
    G.update = dt => {
      if (G.done) return;
      T += dt;
      for (const c of C) c.I = CARD ? ZERO : input(c);
      stepScene(dt); if (G.done) return;
      for (const c of C) { if (c.ch.root.visible) c.ch.update(T, dt); }
      paintHelmets(); stepFx(dt); stepCam(dt); paintTags(dt);
      const left = Math.max(0, S.len - st); el.tm.style.transform = `scaleX(${clamp(left / Math.min(S.len, 200), 0, 1).toFixed(3)})`;
      const timed = !CARD && S.len < 900 && ending < 0, sec = Math.ceil(left), lab = timed ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : '';
      if (lab !== clockLab) { clockLab = lab; el.objS.textContent = lab; }
      const hurry = timed && left < 8; if (hurry !== hurryOn) { hurryOn = hurry; el.obj.classList.toggle('hurry', hurry); }
      if (hurry && sec !== tickS) { tickS = sec; beep(sec <= 3 ? 1320 : 990, 0.06, 0.045); }
      if (T > subT) el.sub.classList.remove('on'); if (T > bigT) el.big.classList.remove('on');
    };
    G.dispose = () => {
      for (const c of C) c.ch.dispose();
      for (const k in sets) sets[k].traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); if (o.material !== SKIN && o.material.dispose) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } });
      for (const r of [RK.root, BG.root]) r.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      for (const o of own) o.dispose && o.dispose(); for (const m of blastM) m.dispose(); smoke.dispose(); bits.dispose();
      for (const m of [botsM, roversM, guestsM, flashM, coneM, podM, podGlass, chuteM, glowM, helmM, ringM]) m.dispose();
      scene.fog = null; scene.background = null;
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { key.castShadow = Q.sh; key.shadow.mapSize.set(Q.map, Q.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
    // test hooks
    G.skip = () => { if (S && ending < 0) ending = st; };
    G.goto = id => { const i = sceneIndex(id); if (i >= 0) go(i); };
    G.earn = earn; G.who = id => who(id).i;
    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (c && CARD) { if (id === '_rdy' && !CARD.ready.has(c)) { CARD.ready.add(c); ctx.sfx('click', 0.5); pad(c); } return; } if (c && S && S.onPick) S.onPick(c, id); };
    go(Math.max(0, sceneIndex(ctx.opt('mhscene', '') || (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mhscene') : '') || 'pitch')));
    return G;
  },
};
