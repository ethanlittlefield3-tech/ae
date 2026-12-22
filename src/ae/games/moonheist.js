// ---------- MOON HEIST: a seven minute space-heist movie that the crew plays. Twelve scenes, a new view and a new job in every one ----------
// Seven crooks, seven jobs (pilot, hacker, muscle, dealer, high roller, engineer, bag man). The crew names itself in a Florida
// backyard, rides a rocket made of water heaters (sat in lawn chairs bolted to the outside), lands on the valet pad of the only
// casino on the moon, sneaks across the floor past the bouncer-bots, moonwalks round the outside to the vault's back door, grabs
// the loot in zero gravity, lifts the Moon Diamond off a pedestal that knows what it weighs, fights security drones off the
// ceiling when the gravity flips, drives a moon buggy to the pod bay, flies the escape pods home through the money cloud, keeps
// the heat shields straight on the way down, splashes into the pool and finds the rat. Each scene leans on somebody's job (their
// phone gets the special button) and everyone always has something to do. Missing jobs are covered by whoever is next round the
// table. Mistakes never stop the movie: they cost money (the take), make security angrier (the alert) and count as sips.
// The script, names, take, headline, touchdown grades and drinks are in moonheist-logic.js; this file is the film set, the camera and the rules.
// No physics engine: people float, hop and fall with simple sums; the camera does the rest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { ROLES, roleOf, rolesFor, coverFor, SCENES, sceneIndex, NAMES, namesFor, topPick, voted, touchdown, inBand, scaleBand, CHUTE, chuteGrade, target, money, headline, tally } from './moonheist-logic.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NOSTAT = { id: '', pts: 0, spotted: 0, zaps: 0, wrong: 0, crash: 0, splat: 0, burnt: 0, singed: 0, gasp: 0, dents: 0, hits: 0, carried: 0 };
const ZERO = { x: 0, y: 0, d0: false, p0: false, d1: false, p1: false };
const LANES = [-3.3, 0, 3.3];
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
// ---------- casino security: a bouncer-bot (tuxedo, bow tie, one red eye), a drone (saucer, red eye), a rover ----------
function botGeo() {
  const s = shapes(), K = 0x15171b, CH = 0xc8ccd2;
  s.add(cyl(0.42, 0.5, 0.26, 16), 0x3a3d44, [0, 0.13, 0]).add(cyl(0.34, 0.52, 1.1, 16), K, [0, 0.82, 0]).add(box(0.36, 0.8, 0.1), 0xf4f4f4, [0, 0.95, 0.4], [-0.12, 0, 0]).add(box(0.26, 0.1, 0.06), 0xd8282e, [0, 1.32, 0.45]);
  s.add(ball(0.36, 16, 12), CH, [0, 1.72, 0]).add(box(0.5, 0.12, 0.12), K, [0, 1.75, 0.28]).add(box(0.36, 0.06, 0.04), 0xff2a2a, [0, 1.75, 0.35]);
  for (const sd of [-1, 1]) s.add(cap(0.08, 0.6), K, [sd * 0.5, 1.0, 0], [0, 0, sd * 0.15]).add(ball(0.1, 8, 6), CH, [sd * 0.55, 0.62, 0]);
  return s.geo();
}
function droneGeo() {
  const s = shapes(), CH = 0xc8ccd2, K = 0x22252a;
  s.add(cyl(0.9, 0.6, 0.22, 18), CH, [0, 0, 0]).add(new THREE.SphereGeometry(0.45, 14, 8, 0, PI * 2, 0, PI / 2), K, [0, 0.1, 0]).add(ball(0.14, 8, 6), 0xff2a2a, [0, -0.08, 0.62]);
  for (const a of [0, 2.1, -2.1]) s.add(cyl(0.3, 0.3, 0.03, 12), 0x50555e, [Math.sin(a) * 0.95, 0.15, Math.cos(a) * 0.95]);
  s.add(box(0.6, 0.18, 0.05), 0xffd23a, [0, -0.02, 0.6]);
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
  tagline: 'One casino on the moon. One rocket made of water heaters. Twelve scenes.',
  tags: ['Co-op movie', 'One job each', '12 scenes'],
  story: "The Luna Royale is the only casino on the moon, and its vault holds the Moon Diamond and a lot of space money. You have a Florida backyard, a rocket made of two water heaters, six lawn chairs and seven people who each swear they can do one thing. It's a space-heist movie and you're in it: the launch, the landing, the casino floor, the zero gravity vault, the escape pods and the long fall home.",
  how: ['Everyone gets a job: pilot, hacker, muscle, dealer, high roller, engineer, bag man. Your phone says yours.', 'Every scene is a new view and a new job. The phone tells you what your buttons do right now.', 'Mess up and the movie keeps rolling. It costs money, and security gets angrier.', 'Bring home the target and the whole crew wins.'],
  phone: 'Watch the big screen.\nYour job and your buttons change every scene.',
  drinks: 'Every screw-up is a sip (3 at most). The top earner hands out 3. The rat drinks 1 more.',
  wins: 'Bring home the target take and the whole crew wins.',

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
    const CAM = { p: V(0, 5, 12), t: V(0, 0, 0), wp: V(0, 5, 12), wt: V(0, 0, 0), rate: 3, fov: 50, wfov: 50, shake: 0, roll: 0 };
    const aim = (p, t, rate) => { CAM.wp.copy(p); CAM.wt.copy(t); if (rate != null) CAM.rate = rate; };
    const snap = () => { CAM.p.copy(CAM.wp); CAM.t.copy(CAM.wt); CAM.fov = CAM.wfov; };
    function stepCam(dt) {
      const k = 1 - Math.exp(-CAM.rate * dt); CAM.p.lerp(CAM.wp, k); CAM.t.lerp(CAM.wt, k); CAM.fov += (CAM.wfov - CAM.fov) * Math.min(1, dt * 3);
      CAM.shake = Math.max(0, CAM.shake - dt * 1.6); const s = CAM.shake * CAM.shake * 0.5;
      camera.up.set(Math.sin(CAM.roll), Math.cos(CAM.roll), 0);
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

    // ================= the HUD: letterbox, scene cards, the take, the alert, subtitles =================
    hud.innerHTML = `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div>
      <div class="obj"><i></i><s></s><b></b><div class="tm"><u></u></div></div>
      <div class="take"><i>THE TAKE</i><b>$0</b><em></em><div class="pops"></div></div>
      <div class="heat"><i>SECURITY ALERT</i><div class="bar"><b></b></div></div>
      <div class="card"><em></em><h2></h2><p></p><small></small></div>
      <div class="mtr"><i></i><div class="bar"><b></b><u></u><a></a></div><em></em></div>
      <div class="sub"></div><div class="tags"></div><div class="xhs"></div><div class="xtra"></div><div class="flash"></div><div class="big"></div><div class="fin"></div>`;
    const $ = s => hud.querySelector(s), el = { obj: $('.obj'), objI: $('.obj i'), objS: $('.obj s'), objB: $('.obj b'), tm: $('.obj .tm u'), takeB: $('.take b'), takeE: $('.take em'), pops: $('.take .pops'), heatB: $('.heat .bar b'), heat: $('.heat'), card: $('.card'), mtr: $('.mtr'), mtrI: $('.mtr i'), mtrB: $('.mtr .bar b'), mtrU: $('.mtr .bar u'), mtrA: $('.mtr .bar a'), mtrE: $('.mtr em'), sub: $('.sub'), tags: $('.tags'), xhs: $('.xhs'), xtra: $('.xtra'), flash: $('.flash'), big: $('.big'), fin: $('.fin') };
    for (const c of C) { c.el = document.createElement('div'); c.el.className = 'tg'; c.el.style.setProperty('--pc', c.col); c.el.innerHTML = `<i></i><b>${esc(c.seat.name)}</b>`; el.tags.appendChild(c.el); c.elI = c.el.querySelector('i'); }
    el.takeE.textContent = 'TARGET ' + money(target(n));
    let subT = 0, bigT = 0;
    function say(whoName, text, holdS = 2.6) { el.sub.innerHTML = (whoName ? `<b>${esc(whoName)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = T + holdS; }
    function big(text, small = '', holdS = 1.4, cls = '') { el.big.className = 'big ' + cls; el.big.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); void el.big.offsetWidth; el.big.classList.add('on'); bigT = T + holdS; }
    function flash(a = 0.6, col = '#fff') { el.flash.style.background = col; el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .35s'; el.flash.style.opacity = 0; }
    let take = 0, alert = 0, diamond = false;
    function earn(m, why, c) {
      m = Math.round(m); take += m; if (c) c.s.pts += m; el.takeB.textContent = money(take);
      if (why) { const p = document.createElement('div'); p.className = m < 0 ? 'neg' : ''; p.textContent = `${m < 0 ? '−' : '+'}${money(Math.abs(m))} ${why}`; el.pops.prepend(p); while (el.pops.children.length > 4) el.pops.lastChild.remove(); setTimeout(() => p.remove(), 2200); }
      if (m > 0 && why) snd('mh-cash', 'ding', 0.25);
    }
    // a share of a prize for each crook in a list (their points), shown once
    function share(m, why, list) { earn(m, why); const each = Math.round(m / Math.max(1, list.length)); for (const c of list) c.s.pts += each; }
    function addAlert(v) { alert = clamp(alert + v, 0, 100); el.heatB.style.transform = `scaleX(${(alert / 100).toFixed(3)})`; el.heat.classList.toggle('hot', alert > 60); if (v > 0) { el.heat.classList.remove('bump'); void el.heat.offsetWidth; el.heat.classList.add('bump'); } }
    function meter(label, k, { zone = null, val = '', cls = '', mark = null } = {}) {
      if (label == null) { el.mtr.className = 'mtr'; return; }
      el.mtr.className = 'mtr on ' + cls; el.mtrI.textContent = label; el.mtrB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; el.mtrE.textContent = val;
      if (zone) { el.mtrU.style.display = 'block'; el.mtrU.style.left = (zone[0] * 100).toFixed(1) + '%'; el.mtrU.style.width = ((zone[1] - zone[0]) * 100).toFixed(1) + '%'; } else el.mtrU.style.display = 'none';
      if (mark != null) { el.mtrA.style.display = 'block'; el.mtrA.style.left = (clamp(mark, 0, 1) * 100).toFixed(1) + '%'; } else el.mtrA.style.display = 'none';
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
        const r = c.ch.root, up = CAM.roll ? -1 : 1, p = c.tagAt ? toScreen(c.tagAt.x, c.tagAt.y, c.tagAt.z) : toScreen(r.position.x, r.position.y + up * (c.ch.height * r.scale.y + 0.25), r.position.z);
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
      C.forEach((c, k) => { c.xh = on ? el.xhs.children[k] : null; c.hx = innerWidth * (0.3 + 0.4 * ((k + 0.5) / n)); c.hy = innerHeight * (0.45 + 0.08 * (k % 2)); });
    }
    function moveX(c, dt, sp = 0.95) { const W = innerWidth, H = innerHeight; c.hx = clamp(c.hx + c.I.x * sp * H * dt, W * 0.03, W * 0.97); c.hy = clamp(c.hy - c.I.y * sp * H * dt, H * 0.1, H * 0.88); if (c.xh) c.xh.style.transform = `translate(${c.hx.toFixed(1)}px,${c.hy.toFixed(1)}px)`; }
    const fireX = c => { if (!c.xh) return; c.xh.classList.remove('fire'); void c.xh.offsetWidth; c.xh.classList.add('fire'); };
    // a bot's crosshair toward a screen point; answers a stick and whether it is on target
    function aimBot(c, px, py) { const H = innerHeight, dx = px - c.hx, dy = py - c.hy, d = Math.hypot(dx, dy), wob = c.k.wob ??= rnd() * 6; return { x: clamp(dx / (H * 0.12), -1, 1) + Math.sin(T * 3 + wob) * 0.1, y: clamp(-dy / (H * 0.12), -1, 1), on: d < H * 0.05 }; }
    const xtra = html => { el.xtra.innerHTML = html; el.xtra.className = 'xtra' + (html ? ' on' : ''); };

    // ================= casino security and the like: instanced, one draw call per kind =================
    const botsM = new THREE.InstancedMesh(keep(botGeo()), ISKIN, 6), dronesM = new THREE.InstancedMesh(keep(droneGeo()), ISKIN, 16), roversM = new THREE.InstancedMesh(keep(roverGeo()), ISKIN, 8), guestsM = new THREE.InstancedMesh(keep(guestGeo()), ISKIN, 8);
    for (const m of [botsM, dronesM, roversM, guestsM]) { m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); }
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

    // the rocket (which is also the lander), the buggy, and the pods (instanced, tinted per crook) with their glass tops
    const RK = makeRocket(keep); RK.root.visible = false; scene.add(RK.root);
    const BG = makeBuggy(); BG.root.visible = false; scene.add(BG.root);
    const podM = new THREE.InstancedMesh(keep(podGeo()), ISKIN, 7), podGlass = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.98, 16, 8, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.3, depthWrite: false })), 7);
    const chuteM = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(2.2, 16, 6, 0, PI * 2, 0, PI / 2.6).scale(1, 0.7, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })), 7);
    const glowM = new THREE.InstancedMesh(keep(cone(1, 1, 14, true).translate(0, -0.5, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })), 8);
    for (const m of [podM, podGlass, chuteM, glowM]) { m.frustumCulled = false; m.count = 0; scene.add(m); } podM.castShadow = true; podGlass.renderOrder = 2;
    C.forEach((c, k) => { podM.setColorAt(k, new THREE.Color(c.col).lerp(new THREE.Color(0xffffff), 0.35)); chuteM.setColorAt(k, new THREE.Color(c.col)); });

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
      s.add(cyl(34, 34, 4, 48, true), 0xd8d4ca, [0, 2, -70]).add(cyl(34.6, 34.6, 0.6, 48), 0x6a6f78, [0, 0.3, -70]);
      // the valet pad: a disc with stripes, two light poles, a little booth
      s.add(cyl(PAD.w / 2 + 0.6, PAD.w / 2 + 0.8, 0.3, 28), 0x50555e, [PAD.x, 0.15, 0]).add(box(1.6, 2.2, 1.6), 0xd8282e, [PAD.x + 6.5, 1.1, -2.5]).add(box(1.8, 0.2, 1.8), 0xf2c230, [PAD.x + 6.5, 2.3, -2.5]);
      for (const sd of [-1, 1]) s.add(cyl(0.08, 0.1, 5, 8), AL, [PAD.x + sd * (PAD.w / 2 + 1.6), 2.5, -1]);
      g.add(s.mesh(SKIN, true));
      const glass = new THREE.Mesh(keep(new THREE.SphereGeometry(34, 40, 16, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.5, depthWrite: false }))); glass.position.set(0, 4, -70); g.add(glass);
      const nn = shapes(); nn.add(torus(34.2, 0.18, 64), 0xff4fd8, [0, 4.1, -70], [PI / 2, 0, 0]).add(cyl(PAD.w / 2 + 0.05, PAD.w / 2 + 0.05, 0.32, 28, true), 0x3dff8a, [PAD.x, 0.16, 0]);
      for (let k = 0; k < 9; k++) nn.add(box(0.5, 0.04, 0.12), 0xf2c230, [PAD.x - 2.4 + k * 0.6, 0.32, 0]);
      domeNeon = new THREE.Mesh(nn.geo(), GLOW); g.add(domeNeon);
      g.add(sign(26, 5, 1024, 200, (x, w, h) => { x.shadowColor = '#ff4fd8'; x.shadowBlur = 24; x.fillStyle = '#ffd6f4'; x.font = '900 150px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.fillText('LUNA ROYALE', w / 2, 160, w - 20); }, [0, 15, -35.5]));
      g.add(sign(5, 1.2, 400, 96, (x, w, h) => { x.fillStyle = '#3dff8a'; x.font = '900 74px Oxanium'; x.textAlign = 'center'; x.fillText('VALET', w / 2, 76); }, [PAD.x, 0.33, 2.2], [-PI / 2, 0, 0]));
      return g;
    };
    // ----- the casino floor: a carpet, rows of slot machines, the roulette wheel, the blackjack table, a bar, a glass dome with the Earth in it -----
    const SLOTS = [], AIRLOCK = { x: 10.6, z: -6.2 }, ROULETTE = { x: -3.2, z: 0.4 }, BLACKJACK = { x: 4.6, z: 0.6 };
    for (const z of [-3.4, 3.6]) for (let x = -8.4; x <= 7.2; x += 1.6) if (!(z > 0 && Math.abs(x) < 1.4)) SLOTS.push({ x, z, face: z < 0 ? 0 : PI });
    let wheel = null, slotGlow = null, ceilingG = null;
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
      g.add(sign(10, 1.8, 1024, 184, (x, w, h) => { x.shadowColor = '#ff4fd8'; x.shadowBlur = 22; x.fillStyle = '#ffe0f6'; x.font = '900 130px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.fillText('LUNA ROYALE', w / 2, 140, w - 20); }, [-1, 4.6, -8.65]));
      g.add(sign(2.6, 0.6, 320, 72, (x, w, h) => { x.fillStyle = '#f2c230'; x.fillRect(0, 0, w, h); x.fillStyle = '#15171b'; x.font = '900 40px Oxanium'; x.textAlign = 'center'; x.fillText('SERVICE AIRLOCK', w / 2, 50, w - 10); }, [AIRLOCK.x, 2.8, -8.43]));
      // the ceiling the crew falls onto when the gravity flips (only shown then)
      const cg = shapes(); cg.add(cyl(13, 13, 0.4, 40), 0x3a1a4a, [0, 9.2, 0]).add(torus(13, 0.25, 40), GD, [0, 9.0, 0], [PI / 2, 0, 0]);
      for (let k = 0; k < 10; k++) { const a = (k + 0.5) / 10 * PI * 2; if (Math.cos(a) > 0.3) continue; cg.add(cyl(0.12, 0.12, 3.6, 6), GD, [Math.sin(a) * 12, 7.2, Math.cos(a) * 12]); } // none in front of the camera
      ceilingG = cg.mesh(SKIN, true); ceilingG.visible = false; g.add(ceilingG);
      return g;
    };
    // ----- the moonwalk: a strip of ground seen from the side, with craters to jump, the dome wall behind, a searchlight tower, the vault's hatch -----
    const WALK = { end: 66, pits: [[9, 13.5], [19, 24.2], [30.5, 34.5], [41, 46.5], [52, 56.5]], tanks: [16, 27.5, 38, 49, 59] };
    const groundAt = x => WALK.pits.some(([a, b]) => x > a && x < b) ? -2.2 : 0;
    let beamCone = null, lightSpot = null, hatch = null, tankM = null;
    BUILD.walk = () => {
      const g = new THREE.Group();
      const s = shapes(); let x0 = -14;
      for (const [a, b] of WALK.pits) {
        s.add(box(a - x0, 4, 7), (x, y) => (y > 1.8 ? 0x9a9894 : 0x76746f), [(x0 + a) / 2, -2, -0.5]).add(box(b - a, 2, 7), 0x5e5c58, [(a + b) / 2, -3.2, -0.5]);
        for (const e of [a, b]) s.add(box(0.5, 0.3, 7), 0xa8a6a0, [e, 0.05, -0.5]);
        x0 = b;
      }
      s.add(box(WALK.end + 24 - x0, 4, 7), (x, y) => (y > 1.8 ? 0x9a9894 : 0x76746f), [(x0 + WALK.end + 24) / 2, -2, -0.5]);
      const r = texRnd(8); for (let k = 0; k < 40; k++) { const x = -10 + r() * 85; if (groundAt(x) < 0) continue; s.add(new THREE.DodecahedronGeometry(0.2 + r() * 0.5, 0), 0x86847e, [x, 0.1, -3 + r() * 1.5], [r() * 3, r() * 3, 0]); }
      // the dome wall behind (a long curved wall), the tower, the hatch
      s.add(box(100, 7, 1), 0xd8d4ca, [30, 3.5, -8]).add(box(100, 0.5, 1.4), 0x6a6f78, [30, 0.25, -7.8]);
      for (let x = -15; x < 80; x += 6) s.add(box(0.4, 7.2, 1.3), 0xa8aeb6, [x, 3.6, -7.6]);
      s.add(cyl(0.6, 0.9, 16, 10), 0x6a6f78, [34, 8, -12]).add(box(2.6, 1.2, 2.6), 0x3a3d44, [34, 16.4, -12]);
      s.add(box(3.2, 3.6, 0.6), 0x3a3d44, [WALK.end + 1.2, 1.8, -7.3]);
      g.add(s.mesh(SKIN, true));
      g.add(plane(600, 300, keep(new THREE.MeshStandardMaterial({ map: regolith([40, 20]), roughness: 1 })), [30, -0.02, -160]));
      hatch = new THREE.Mesh(keep(box(2.4, 2.8, 0.3)), keep(new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5, metalness: 0.4 }))); hatch.position.set(WALK.end + 1.2, 1.5, -6.9); g.add(hatch);
      g.add(sign(3, 0.7, 320, 72, (x, w, h) => { x.fillStyle = '#d8282e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 36px Oxanium'; x.textAlign = 'center'; x.fillText('VAULT · STAFF ONLY', w / 2, 48, w - 10); }, [WALK.end + 1.2, 3.4, -6.7]));
      beamCone = new THREE.Mesh(keep(cone(1, 1, 24, true).translate(0, -0.5, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))); g.add(beamCone);
      lightSpot = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 28).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.35, depthWrite: false, fog: false }))); g.add(lightSpot);
      const t = shapes(); t.add(cyl(0.22, 0.22, 0.7, 10), 0xeaf6ff, [0, 0.35, 0]).add(cyl(0.12, 0.12, 0.14, 8), 0x3aa8ff, [0, 0.77, 0]).add(box(0.3, 0.08, 0.02), 0x3aa8ff, [0, 0.4, 0.22]);
      tankM = new THREE.InstancedMesh(t.geo(), ISKIN, WALK.tanks.length); own.push(tankM.geometry); tankM.frustumCulled = false; g.add(tankM);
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
    // ----- the diamond room: a round floor, the pedestal, the glass case, three lock rings, the scale plates, the hacker's console -----
    const PLATES = Array.from({ length: 7 }, (_, k) => { const a = -1.15 + k * (2.3 / 6); return { x: Math.sin(a) * 4.2, z: -1 + Math.cos(a) * 4.2 }; });
    let gem = null, caseM = null, rings = [], plateM = null, beamL = null;
    BUILD.dvault = () => {
      const g = new THREE.Group(), s = shapes(), ST = 0x2a2e38, GD = 0xd8a83a;
      s.add(cyl(9, 9, 0.3, 40), (x, y, z) => (Math.hypot(x, z) % 2 < 0.08 ? GD : ST), [0, -0.15, -1]).add(inside(cyl(9.2, 9.2, 7, 40, true)), (x, y, z) => (y > 2.6 && y < 2.9 ? GD : 0x262a33), [0, 3.4, -1]);
      s.add(cyl(0.9, 1.1, 1.2, 16), 0x3a3f4a, [0, 0.6, -1]).add(cyl(1.15, 1.15, 0.1, 16), GD, [0, 1.25, -1]);
      s.add(box(1.8, 1.1, 0.8), 0x3a3d44, [5.6, 0.55, -2.4], [0, -0.7, 0]).add(box(1.6, 0.9, 0.06), 0x1a1c20, [5.4, 1.4, -2.75], [-0.4, -0.7, 0]);
      for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; s.add(box(0.5, 7, 0.4), 0x3a3f4a, [Math.sin(a) * 8.8, 3.4, -1 + Math.cos(a) * 8.8], [0, a, 0]); }
      g.add(s.mesh(SKIN, true));
      plateM = new THREE.InstancedMesh(keep(cyl(0.6, 0.6, 0.08, 18)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.5, emissive: 0x3dff8a, emissiveIntensity: 0.0 })), 7); plateM.frustumCulled = false; plateM.count = 0; g.add(plateM);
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
    // ----- space between the moon and home: tumbling rocks, floating cash, net mines -----
    let astM = null, brickM = null, mineM = null;
    BUILD.space = () => {
      const g = new THREE.Group(), ag = new THREE.IcosahedronGeometry(1, 1), pos = ag.attributes.position, r = texRnd(13);
      for (let i = 0; i < pos.count; i++) { const k = 0.75 + 0.5 * Math.abs(Math.sin(pos.getX(i) * 3.1 + pos.getY(i) * 2.3) * Math.cos(pos.getZ(i) * 2.7)); pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); } void r;
      ag.computeVertexNormals(); keep(ag);
      astM = new THREE.InstancedMesh(ag, keep(new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1, flatShading: true })), 46);
      const cb = shapes(); cb.add(box(0.9, 0.36, 0.5), 0x57d26b).add(box(0.2, 0.37, 0.51), 0xe8e2cc); brickM = new THREE.InstancedMesh(cb.geo(), ISKIN, 30); own.push(brickM.geometry);
      mineM = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.7, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x2a2d33, emissive: 0xff2020, emissiveIntensity: 0.8, roughness: 0.4 })), 8);
      for (const m of [astM, brickM, mineM]) { m.frustumCulled = false; m.count = 0; g.add(m); }
      return g;
    };

    // ================= the scenes =================
    const sc = {}; let si = -1, S = null, st = 0, T = 0, ending = -1;
    function pad(c) { if (!S || !S.pad) return; const ui = S.pad(c); if (ui) { ui.theme = { acc: c.R.color, bg: '#070A1A' }; ctx.screen(c.seat, ui); } }
    const padAll = () => C.forEach(pad);
    function status(c, msg) { if (c._st !== msg) { c._st = msg; ctx.status(c.seat, { msg }); } }
    function go(i) {
      if (S && S.exit) S.exit();
      if (i >= SCENES.length) { finish(); return; }
      for (const m of [botsM, dronesM, roversM, guestsM, flashM, coneM, podM, podGlass, chuteM, glowM, RK.fl]) m.count = 0;
      CAM.shake = 0; CAM.roll = 0; scene.fog = new THREE.Fog(0x000000, ...NOFOG); clearFx(); STARS.visible = false; EARTH.visible = false; MOON.visible = false; helmets(false);
      si = i; bigT = 0; el.big.classList.remove('on'); const m = SCENES[i]; S = sc[m.id]; S.m = m; S.len = m.len * LEN; st = 0; ending = -1; tagsOn = true; CAM.wfov = 50; CAM.rate = 3; xtra(''); meter(null); xhairs(false);
      for (const c of C) { c.stun = 0; c.k = {}; c.st = ''; c.y = 0; c.vx = c.vy = c.vz = 0; c.tagAt = null; c.hideTag = false; c.noHelm = false; c.ch.st.squash = 0; c.ch.st.spin = 0; c.ch.st.y = 0; c.ch.st.vy = 0; c.ch.st.move = 'stand'; c.ch.root.scale.setScalar(1); c.ch.root.rotation.set(0, 0, 0); c.ch.root.visible = true; c.ch.body.rotation.z = 0; c.lab = ''; c.labT = 0; hold(c, true); }
      RK.root.position.set(0, 0, 0); RK.root.rotation.set(0, 0, 0); RK.booster.visible = true; RK.booster.position.set(0, 0, 0); RK.booster.rotation.set(0, 0, 0); RK.legs.visible = false;
      BG.root.position.set(0, 0, 0); BG.root.rotation.set(0, 0, 0);
      setsOn(S.sets); S.enter(); prep(i); snap(); _dolly.subVectors(CAM.p, CAM.t).multiplyScalar(0.28); CAM.p.add(_dolly); CAM.p.y += 0.9; CAM.fov += 6; card(m); flash(0.45, '#000'); if (i > 0) snd('mh-sting', 'ding', 0.45);
      for (const c of C) { pad(c); status(c, `${roleOf(c.role).short} · ${String(m.no).padStart(2, '0')} ${m.name}`); }
      hud.className = 'hud-moonheist sc-' + m.id;
    }
    // the scene wraps up: after `delay` seconds the next one cuts in
    const wrap = (delay = 1.2) => { if (ending < 0) ending = st + delay; };
    function stepScene(dt) {
      st += dt; S.step(dt);
      if (ending < 0 && st >= S.len) { if (S.timeUp) S.timeUp(); if (ending < 0) wrap(2); }
      if (ending >= 0 && st >= ending) go(si + 1);
    }
    const stick = (hint, ...buttons) => ({ kind: 'stick', hint, buttons: buttons.filter(Boolean) });
    const waitPad = (title, body = 'Watch the big screen.') => ({ kind: 'wait', title, body });
    const one = (label, sub) => ({ kind: 'one', label: { label, sub } });
    // the burners: whoever holds BURN in the rocket and the lander. Everyone but the pilot; in a crew of two the pilot burns too
    const burners = () => n > 2 ? C.filter(c => !does(c, 'pilot')) : C;
    const isBurner = c => burners().includes(c);
    // a bot holding a share of the crew's burn near a goal: each bot has its own nerve, so together they make a share
    function botBurn(c, want, have) { const b = c.k.bias ??= (rnd() - 0.5) * 0.16; if (c.k.on && have > want + 0.06 + b) c.k.on = false; else if (!c.k.on && have < want - 0.06 + b) c.k.on = true; return !!c.k.on; }

    // ---------- 1. THE PITCH: the backyard. Everyone gets their job, then the crew picks a name ----------
    let crewName = 'THE CREW';
    sc.pitch = {
      sets: ['yard', 'rocket'],
      enter() {
        mood(0x0a1024, 0xffe2b0, 0x1a2a1a, 0.7); lightAt(0, 0, 0, 10, 0xffd9a0, 2.2, [1.5, 10, 3]); MOON.visible = true; MOON.position.set(-30, 46, -120); MOON.scale.setScalar(9); stars(true, 0.7);
        RK.root.position.set(PADXZ.x, 0.3, PADXZ.z);
        C.forEach((c, k) => { const a = PI / 2 + (k + 0.5) / n * PI * 2; c.x = Math.cos(a) * 2.7; c.z = Math.sin(a) * 2.0 + 0.2; c.face = Math.atan2(-c.x, -c.z); hold(c, false); c.called = false; c.pick = -1; c.k.opts = namesFor(rnd); });
        S.callT = test ? 0.45 : Math.min(2.3, 12 / n); S.ph = 'roles'; S.pt = 0; S.k = 0; S.order = []; S.len = 999;
        aim(V(0, 6.6, 8.6), V(0, 0.8, 0), 2); CAM.wfov = 44;
        say('THE PLAN', 'Okay. Everybody shut up. We are robbing the moon.', 2.6);
      },
      pad(c) {
        if (S.ph === 'name') return { kind: 'pick', title: 'Name the crew', body: 'The most picked name goes on the front page.', cols: 1, sel: c.pick >= 0 ? 'n' + c.pick : undefined, options: c.k.opts.map(i => ({ id: 'n' + i, label: NAMES[i] })) };
        const jobs = ROLES.filter(r => does(c, r.id) && r.id !== c.role);
        if (!c.called) return waitPad('THE PLAN', 'Wait for your job.');
        return { kind: 'text', title: `YOU ARE ${c.R.name}`, body: c.R.job + (jobs.length ? `\n\nNobody else can, so you also cover: ${jobs.map(r => r.short).join(', ')}.` : ''), sub: 'Your buttons change every scene.' };
      },
      onPick(c, id) { if (S.ph !== 'name' || id[0] !== 'n') return; const q = +id.slice(1); if (!c.k.opts.includes(q)) return; if (c.pick < 0) S.order.push(c); c.pick = q; ctx.sfx('click', 0.6); paintNames(); },
      bot(c) { if (S.ph === 'name' && c.pick < 0 && S.pt > 0.8 + c.i * 0.3) this.onPick(c, 'n' + c.k.opts[(rnd() * 3) | 0]); return ZERO; },
      step(dt) {
        S.pt += dt;
        if (S.ph === 'roles') {
          const k = Math.floor(S.pt / S.callT);
          if (k > S.k - 1 && S.k < n) {
            const c = C[S.k++]; c.called = true; hold(c, true); tag(c, c.R.short, 3); pad(c); snd('mh-beep', 'click', 0.4);
            big(c.seat.name.toUpperCase(), c.R.name, S.callT * 0.95, 'role'); el.big.style.setProperty('--rc', c.R.color);
            say('THE PLAN', c.R.job, S.callT); const out = V(c.x, 0, c.z).normalize();
            aim(V(c.x - out.x * 2.5 + out.z * 0.5, 2.0, c.z - out.z * 2.5 - out.x * 0.5), V(c.x, 1.3, c.z), 6); CAM.wfov = 38;
          }
          if (S.k >= n && S.pt > n * S.callT + 0.3) {
            S.ph = 'name'; S.pt = 0; aim(V(0, 6.6, 8.6), V(0, 0.8, 0), 3); CAM.wfov = 44; padAll(); paintNames();
            const miss = ROLES.filter(r => !C.some(c => c.role === r.id)); if (miss.length) say('THE PLAN', `Nobody is the ${miss.map(r => r.short.toLowerCase()).join(' or the ')}. So we share.`, 3);
            else say('THE PLAN', 'Every space crew needs a name. A good one.', 2.6);
            big('NAME THE CREW', 'pick on your phone', 1.6, 'gold');
          }
        } else if (S.ph === 'name') {
          if (S.order.length > n / 2) S.half ??= S.pt; // most have picked: the rest have four seconds more
          if ((C.every(c => c.pick >= 0 || (!c.seat.bot && !c.seat.on)) && S.pt > 1.2) || S.pt > (test ? 4 : Math.min(12, (S.half ?? 12) + 4))) {
            const q = topPick(S.order.map(c => c.pick)); crewName = NAMES[q >= 0 ? q : (rnd() * NAMES.length) | 0];
            S.ph = 'reveal'; S.pt = 0; xtra(''); big(crewName, 'TONIGHT WE ROB THE MOON', 3, 'gold'); snd('mh-win', 'ding', 0.5); padAll(); say('THE PLAN', 'Helmets on. Everybody find a lawn chair.', 2.4);
            aim(V(PADXZ.x - 6, 5, PADXZ.z + 16), V(PADXZ.x * 0.5, 4, PADXZ.z * 0.5), 1.2);
          }
        } else if (S.ph === 'reveal' && S.pt > (test ? 1 : 3.2)) wrap(0);
        for (const c of C) { c.ch.st.move = S.ph === 'reveal' || (S.ph === 'roles' && c === C[S.k - 1]) ? 'cheer' : S.ph === 'name' && c.pick >= 0 ? 'dance' : 'stand'; place(c); }
      },
      exit() { xtra(''); },
    };
    function paintNames() { xtra(`<div class="names"><h4>CREW NAMES</h4>${S.order.map(c => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>${esc(NAMES[c.pick])}</p>`).join('')}</div>`); }

    // ---------- 2. LIFTOFF: the water-heater rocket. Burners keep the thrust in the green, the pilot steers round the junk, everybody lets go at staging ----------
    // seat of each crook on the rocket and the lander: the pilot in the bubble, everyone else in a lawn chair
    function rocketSeats() { const m = new Map(), p = who('pilot'); let k = 1; for (const c of C) m.set(c, c === p ? 0 : k++); return m; }
    function seatRocket(dt, burnFx = true) {
      RK.root.updateMatrixWorld(true); let k = 0; const fl = RK.fl;
      for (const c of C) {
        const s = S.seat.get(c), on = burnFx && isBurner(c) && c.I.d0 && S.fuel !== 0;
        seatOn(c, RK.root, RK.seat(s), c.k.panic > st ? 'panic' : on ? 'tug' : 'sit'); c.hideTag = false;
        if (on && s > 0) { const q = RK.nozzle(s); _o.position.set(q.x, q.y, q.z); _o.rotation.set(0, 0, 0); _o.scale.set(0.17, 0.6 + Math.random() * 0.35, 0.17); _o.updateMatrix(); fl.setMatrixAt(k++, _o.matrix); }
      }
      return k;
    }
    function mainFlame(k, y, s, len) { _o.position.set(0, y, 0); _o.rotation.set(0, 0, 0); _o.scale.set(s, len * (0.85 + Math.random() * 0.3), s); _o.updateMatrix(); RK.fl.setMatrixAt(k, _o.matrix); RK.fl.count = k + 1; RK.fl.instanceMatrix.needsUpdate = true; }
    const BALLOON = [0xd8282e, 0xffd23a, 0x3aa8ff, 0x57d26b, 0xff6fb5];
    sc.launch = {
      sets: ['yard', 'sky', 'rocket'],
      enter() {
        mood(0x0b1430, 0x9ab0e8, 0x202838, 0.8); lightAt(PADXZ.x, 6, PADXZ.z, 14, 0xd8e0ff, 1.6, [-8, 14, 10]); MOON.visible = true; MOON.position.set(-60, 120, -300); MOON.scale.setScalar(22); stars(true, 0.5); helmets(true);
        S.seat = rocketSeats(); S.alt = 0; S.v = 0; S.u = 0; S.heat = 0; S.ph = 'count'; S.pt = 0; S.obs = []; S.spawnT = 2; S.stageAt = S.len * 0.52; S.warned = false; S.staged = false; S.rx = 0; S.rvx = 0; S.roll = 0; S.rollCd = 0; S.bank = 0; S.fuel = 1; S.cnt = 4; S.bo = null; S.goal = 330 * LEN;
        S.clouds = Array.from({ length: 34 }, () => ({ x: (rnd() - 0.5) * 70, y: 28 + rnd() * 70, z: PADXZ.z + (rnd() < 0.25 ? 6 + rnd() * 8 : -8 - rnd() * 40), s: 2.5 + rnd() * 4 }));
        RK.root.position.set(PADXZ.x, 0.3, PADXZ.z); EARTH.scale.setScalar(300);
        aim(V(PADXZ.x + 3, 7, PADXZ.z + 26), V(PADXZ.x, 6, PADXZ.z), 3); CAM.wfov = 48;
        say(who('pilot').seat.name, 'Everybody buckle up. There are no buckles. Hold on to something.', 2.6);
      },
      pad(c) {
        const pilot = does(c, 'pilot'), burn = isBurner(c);
        if (S.ph === 'stage' && burn && !pilot) return one('LET GO!', 'staging! hands off');
        const bl = S.ph === 'count' ? { label: 'BURN', sub: 'hold it at GO' } : S.ph === 'stage' ? { label: 'LET GO!', sub: 'staging!' } : { label: 'BURN', sub: 'hold: needle in the green' };
        if (pilot && burn) return stick('Steer ◀ ▶', bl, { label: 'ROLL', sub: 'dodge the junk' });
        if (pilot) return stick('Steer ◀ ▶ round the junk', { label: 'BARREL ROLL', sub: 'spin past anything' });
        return one(bl.label, bl.sub);
      },
      bot(c) {
        const out = { ...ZERO };
        if (isBurner(c)) {
          if (S.ph === 'count') out.d0 = S.pt > 3 + rnd() * 0.3;
          else if (S.ph === 'stage' || (S.warned && !S.staged)) out.d0 = (c.k.late ??= rnd() < 0.12) && S.ph !== 'stage';
          else out.d0 = botBurn(c, (S.band[0] + S.band[1]) / 2, S.u);
        }
        if (does(c, 'pilot')) {
          let tx = 0; const ry = S.alt + 6; for (const o of S.obs) { if (o.hit || o.y < ry - 3 || o.y > ry + 26) continue; if (Math.abs(o.x - S.rx) < 3.6) tx = o.x > S.rx ? S.rx - 5 : S.rx + 5; }
          out.x = clamp((clamp(tx, -6.5, 6.5) - S.rx) * 0.6 - S.rvx * 0.15, -1, 1);
          const close = S.obs.some(o => !o.hit && Math.abs(o.x - S.rx) < 1.9 && o.y - ry < 6 && o.y - ry > -2);
          if (close && S.rollCd <= st) { if (isBurner(c)) out.p1 = true; else out.p0 = true; }
        }
        return out;
      },
      step(dt) {
        S.pt += dt; const B = burners(), pilot = who('pilot'), hs = B.filter(c => c.I.d0), frac = hs.length / Math.max(1, B.length);
        S.u = lerp(S.u, frac, 1 - Math.exp(-dt * 3));
        const mid = clamp(0.55 + Math.sin(st * 0.55) * 0.22, 0.28, 0.8); S.band = [mid - 0.17, mid + 0.17];
        if (S.ph === 'count') {
          const k = 3 - Math.floor(S.pt); if (k !== S.cnt && k >= 1) { S.cnt = k; big(String(k), k === 1 ? 'GET READY TO BURN' : '', 0.9, 'gold'); beep(660, 0.12, 0.06); }
          if (S.pt > 2.3 && hs.length) for (let i = 0; i < 2; i++) puff(PADXZ.x + (rnd() - 0.5) * 3, 0.5, PADXZ.z + (rnd() - 0.5) * 3, 1.2, 1.4, (rnd() - 0.5) * 4, 0.6, (rnd() - 0.5) * 4);
          if (S.pt >= 3) { S.ph = 'fly'; big('LIFTOFF!', '', 1.2, 'gold'); for (let i = 0; i < 8; i++) puff(PADXZ.x + (rnd() - 0.5) * 4, 0.6, PADXZ.z + (rnd() - 0.5) * 4, 1.8, 2, (rnd() - 0.5) * 6, 1, (rnd() - 0.5) * 6); CAM.shake = 0.8; snd('mh-engine', 'thud', 0.8); padAll(); if (frac >= 0.5) share(20000, 'CLEAN IGNITION', hs); }
        } else {
          const inb = inBand(S.u, S.band), stage = S.ph === 'stage';
          const vT = stage ? 6 : inb ? 24 : S.u < S.band[0] ? 7 + 12 * S.u / Math.max(0.05, S.band[0]) : 17;
          S.v = lerp(S.v, vT, Math.min(1, dt * 1.5)); S.alt += S.v * dt;
          if (!stage && S.u > S.band[1]) S.heat += (S.u - S.band[1]) * 220 * dt; else S.heat = Math.max(0, S.heat - 22 * dt);
          if (S.heat >= 100) { S.heat = 35; blast(PADXZ.x + S.rx, S.alt + 1, PADXZ.z + 1, 3, 6); earn(-60000, 'ENGINE FIRE'); snd('mh-boom', 'thud', 0.8); for (const c of hs) { c.s.burnt++; tag(c, 'TOASTY', 1.4); c.k.panic = st + 1.2; ctx.vibrate(c.seat, 200); } say(pilot.seat.name, 'TOO MUCH! TOO MUCH BURN!', 1.8); }
          if (inb && !stage) { S.bank += dt * 16000; if (S.bank >= 30000) { S.bank -= 30000; share(30000, 'SMOOTH BURN', hs.length ? hs : B); } }
          // staging: a warning, then a window where everybody must have let go
          if (!S.warned && st >= S.stageAt - 2.2) { S.warned = true; big('STAGING', 'LET GO OF BURN!', 2, 'red'); beep(520, 0.2, 0.07); beep(780, 0.2, 0.05); say(pilot.seat.name, 'Staging in two! Hands OFF!', 2); }
          if (!S.staged && st >= S.stageAt) { S.staged = true; S.ph = 'stage'; S.stT = 0; padAll(); RK.booster.visible = true; S.bo = { y: S.alt, vy: 2, r: 0, t: 0 }; snd('mh-metal', 'thud', 0.8); CAM.shake = 0.7; puff(PADXZ.x + S.rx, S.alt + 2.6, PADXZ.z, 2, 1.4, 0, -1, 0); }
          if (stage) {
            S.stT += dt;
            for (const c of hs) if (!c.k.singed && !does(c, 'pilot')) { c.k.singed = true; c.s.singed = 1; tag(c, 'SINGED', 1.6); c.k.panic = st + 1.4; ctx.vibrate(c.seat, 220); const q = RK.nozzle(S.seat.get(c)); spray(PADXZ.x + S.rx + q.x, S.alt + q.y, PADXZ.z + q.z, 8, [0xffb02a, 0xff6a2b, 0xffe680], { sp: 3, up: 2, s: 0.09, life: 0.6, g: -2 }); say(c.seat.name, pick(rnd, ['MY EYEBROWS!', 'OW OW OW OW', 'Why is my chair on fire?']), 1.6); }
            if (S.stT > 1.4) { S.ph = 'fly'; padAll(); const clean = B.every(c => !c.k.singed || does(c, 'pilot')); big('STAGE TWO', clean ? 'clean separation' : '', 1.2, 'gold'); if (clean) share(40000, 'CLEAN STAGING', B); }
          }
          // the pilot: steer, and a barrel roll to slip past anything
          S.rvx = lerp(S.rvx, pilot.I.x * 8, Math.min(1, dt * 4)); S.rx = clamp(S.rx + S.rvx * dt, -7, 7);
          const rollP = isBurner(pilot) ? pilot.I.p1 : pilot.I.p0; if (rollP && S.rollCd <= st) { S.roll = 0.8; S.rollCd = st + 3.5; tag(pilot, 'WHEEE', 1); snd('mh-zap', 'click', 0.3); }
          S.roll = Math.max(0, S.roll - dt);
          // junk in the way: hot-air balloons low down, satellites up high
          S.spawnT -= dt;
          if (S.spawnT <= 0 && st < S.len - 3 && S.ph !== 'count') { S.spawnT = 1.3 + rnd() * 1.1; const sat = S.alt > 140; S.obs.push({ k: sat ? 'sat' : 'bal', x: clamp(S.rx + (rnd() - 0.5) * 11, -8, 8), y: S.alt + 44, vx: (rnd() - 0.5) * 2.4, r: rnd() * 6, col: pick(rnd, BALLOON), vy: 0 }); }
          const ry = S.alt + 6;
          for (const o of S.obs) {
            o.x += o.vx * dt; o.r += dt * (o.k === 'sat' ? 0.8 : 0.2); if (o.hit) { o.vy -= 12 * dt; o.y += o.vy * dt; continue; }
            if (S.roll <= 0 && Math.abs(o.x - S.rx) < (o.k === 'sat' ? 2.4 : 1.9) && Math.abs(o.y - ry) < 4.8) {
              o.hit = true; o.vy = -3; o.vx = (o.x > S.rx ? 1 : -1) * 6; earn(-40000, o.k === 'sat' ? 'HIT A SATELLITE' : 'HIT A BALLOON'); pilot.s.dents++; tag(pilot, 'OOPS', 1.4); CAM.shake = 0.9; snd('mh-metal', 'thud', 0.8);
              spray(PADXZ.x + o.x, o.y, PADXZ.z + 1, 12, o.k === 'sat' ? [0xd8c070, 0x203c74, 0xe8e4da] : [o.col, 0x8a5a3a], { sp: 6, up: 4, s: 0.16, life: 1.2 }); flash(0.2);
            }
          }
          S.obs = S.obs.filter(o => o.y > S.alt - 18);
        }
        // the rocket, the falling booster, the crew, the flames
        const R = RK.root, sp = S.roll > 0 ? (0.8 - S.roll) / 0.8 * PI * 2 : 0;
        R.position.set(PADXZ.x + S.rx, 0.3 + S.alt + (S.ph === 'count' && S.pt > 2 ? (Math.random() - 0.5) * 0.06 : 0), PADXZ.z); R.rotation.set(0, sp, -S.rvx * 0.045);
        if (S.bo) { const b = S.bo; b.t += dt; b.vy -= 9 * dt; b.y += b.vy * dt; b.r += dt * 1.6; RK.booster.position.set(Math.sin(b.t) * 0.6, b.y - S.alt, 0); RK.booster.rotation.set(b.r * 0.4, 0, b.r); if (b.t > 5) RK.booster.visible = false; }
        let k = seatRocket(dt, S.ph !== 'count' || S.pt > 2.3);
        const flying = S.ph !== 'count' || S.pt > 2.6;
        if (flying && S.ph !== 'stage') { if (!S.staged) mainFlame(k, -0.75, 0.95, 2 + S.u * 5); else mainFlame(k, 2.0, 0.55, 1 + S.u * 3); } else { RK.fl.count = k; RK.fl.instanceMatrix.needsUpdate = true; }
        if (flying && S.ph !== 'stage' && Math.random() < 0.5) puff(R.position.x + (Math.random() - 0.5), R.position.y + (S.staged ? 1 : -2.5), R.position.z, 0.6 + S.u, 1.4, (Math.random() - 0.5) * 2, -3, (Math.random() - 0.5) * 2);
        // the sky: night blue to black, more stars, then the curve of the Earth below
        const kA = clamp(S.alt / 200, 0, 1); scene.background.setRGB(lerp(0.043, 0, kA), lerp(0.078, 0, kA), lerp(0.19, 0.01, kA)); STARS.material.opacity = 0.5 + kA * 0.5; hemi.intensity = 0.8 - kA * 0.3;
        if (S.alt > 90) { EARTH.visible = true; EARTH.position.set(PADXZ.x, S.alt - 10 - 300 - (S.alt - 90) * 0.12, PADXZ.z - 120); EARTH.rotation.y = 1.2; } else EARTH.visible = false;
        let ci = 0; if (cloudM) { for (const cl of S.clouds) { if (Math.abs(cl.y - S.alt) > 60) continue; _o.position.set(PADXZ.x + cl.x, cl.y, cl.z); _o.rotation.set(0, cl.x, 0); _o.scale.set(cl.s * 1.8, cl.s * 0.7, cl.s); _o.updateMatrix(); cloudM.setMatrixAt(ci++, _o.matrix); } cloudM.count = ci; cloudM.instanceMatrix.needsUpdate = true; }
        if (junkM && balM) { let ji = 0, bi = 0; for (const o of S.obs) { _o.position.set(PADXZ.x + o.x, o.y, PADXZ.z + 0.5);
            if (o.k === 'sat') { if (ji >= 10) continue; _o.rotation.set(o.r, o.r * 0.6, 0.3); _o.scale.setScalar(1); _o.updateMatrix(); junkM.setMatrixAt(ji++, _o.matrix); }
            else { if (bi >= 10) continue; _o.rotation.set(0, o.r, Math.sin(o.r + S.pt) * 0.08); _o.scale.setScalar(1); _o.updateMatrix(); balM.setMatrixAt(bi, _o.matrix); balM.setColorAt(bi++, _c.set(o.col)); } }
          junkM.count = ji; balM.count = bi; junkM.instanceMatrix.needsUpdate = balM.instanceMatrix.needsUpdate = true; if (balM.instanceColor) balM.instanceColor.needsUpdate = true; }
        meter(S.ph === 'count' ? 'COUNTDOWN' : 'THRUST', S.u, { zone: S.band, cls: S.heat > 65 ? 'hot' : '', val: `ALT ${Math.round(S.alt * 3)} KM`, mark: S.heat / 100 });
        aim(V(R.position.x * 0.6 + PADXZ.x * 0.4 + 3, R.position.y + 7, PADXZ.z + 26), V(R.position.x, R.position.y + 6.5, PADXZ.z), S.ph === 'count' ? 3 : 5);
      },
      timeUp() {
        if (S.alt >= S.goal) { share(150000, 'ORBIT!', burners()); big('ORBIT!', 'next stop: the moon', 1.6, 'gold'); say(who('pilot').seat.name, 'We are in space. We are IN SPACE. Somebody check on the water heater.', 2.4); }
        else { earn(30000, 'ORBIT... ISH'); big('ORBIT... ISH', 'close enough', 1.4); say(who('pilot').seat.name, 'Technically this is space. Ish.', 2); }
        wrap(2);
      },
      exit() { RK.fl.count = 0; meter(null); if (junkM) junkM.count = 0; if (balM) balM.count = 0; },
    };
    // the hot-air balloons share the satellite's mesh: tinted per instance (see BUILD.sky)

    // ---------- 3. TOUCHDOWN: the lander drops toward the casino's VALET pad. Burners slow it, the pilot lines it up ----------
    const LAND_G = 1.05, LAND_T = 2.55;
    sc.landing = {
      sets: ['surface', 'dome', 'rocket'],
      enter() {
        mood(0x000000, 0xdfe6ff, 0x30302c, 0.45); lightAt(0, 0, -6, 26, 0xffffff, 2.6, [-22, 20, 14]); stars(true, 1); EARTH.visible = true; EARTH.position.set(-60, 70, -260); EARTH.scale.setScalar(26); EARTH.rotation.y = 2.2; helmets(true);
        RK.booster.visible = false; RK.legs.visible = true; S.seat = rocketSeats();
        S.x = -24; S.y = 62; S.vx = 2.3; S.vy = -3.4; S.u = 0; S.fuel = 100; S.landed = false; S.lt = 0; S.blimp = { x: 26, y: 30, on: true, hit: false }; S.res = null;
        aim(V(-14, 40, 50), V(-14, 30, 0), 3); CAM.wfov = 50;
        say(who('pilot').seat.name, 'Luna Royale, this is... a water heater. Requesting valet.', 2.6);
      },
      pad(c) {
        if (S.landed) return waitPad('TOUCHDOWN', 'Welcome to the moon.');
        const pilot = does(c, 'pilot'), burn = isBurner(c);
        if (pilot && burn) return stick('Steer ◀ ▶ over the VALET pad', { label: 'BURN', sub: 'hold: slow down' });
        if (pilot) return stick('Steer ◀ ▶ over the VALET pad', { label: 'HORN', sub: 'it is polite' });
        return one('BURN', 'hold it to slow down · land soft');
      },
      bot(c) {
        const out = { ...ZERO }; if (S.landed) return out;
        if (isBurner(c)) { const want = -(0.9 + Math.max(0, S.y) * 0.075); out.d0 = botBurn(c, 0, (S.vy - want) * 0.5) ; }
        if (does(c, 'pilot')) { const dv = clamp((PAD.x - S.x) * 0.22, -3, 3); out.x = clamp((dv - S.vx) * 1.4, -1, 1); if (S.blimp.on && !S.blimp.hit && Math.abs(S.blimp.y - S.y) < 8 && Math.abs(S.blimp.x - S.x) < 9) out.x = S.blimp.x > S.x ? -1 : 1; }
        return out;
      },
      step(dt) {
        const B = burners(), pilot = who('pilot');
        if (!S.landed) {
          const hs = S.fuel > 0 ? B.filter(c => c.I.d0) : [], frac = hs.length / Math.max(1, B.length);
          S.u = lerp(S.u, frac, 1 - Math.exp(-dt * 8)); S.fuel = Math.max(0, S.fuel - S.u * 7.5 * dt);
          if (S.fuel <= 0 && !S.dry) { S.dry = true; big('OUT OF FUEL', 'brace!', 1.4, 'red'); say(pilot.seat.name, 'Ah. That is all the fuel.', 1.6); }
          S.vy += (S.u * LAND_T - LAND_G) * dt; S.vx += pilot.I.x * 1.9 * dt; S.vx *= 1 - 0.22 * dt;
          if (!isBurner(pilot) && pilot.I.p0) { ctx.tone({ type: 'square', f0: 330, f1: 320, dur: 0.25, vol: 0.08 }); tag(pilot, 'HONK', 0.8); }
          S.x += S.vx * dt; S.y += S.vy * dt;
          // the advertising blimp drifts across halfway down
          const bl = S.blimp; if (bl.on) { bl.x -= 4.5 * dt; if (bl.x < -40) bl.on = false; if (!bl.hit && Math.abs(bl.x - S.x) < 3.4 && Math.abs(bl.y - (S.y + 5)) < 3.6) { bl.hit = true; S.vx += bl.x > S.x ? -3 : 3; S.vy = Math.min(S.vy, -2); earn(-30000, 'HIT THE AD BLIMP'); pilot.s.dents++; tag(pilot, 'OOPS', 1.4); CAM.shake = 0.9; snd('mh-metal', 'thud', 0.8); spray(bl.x, bl.y, 0.5, 14, [0xff4fd8, 0xc8ccd2, 0xffd23a], { sp: 6, up: 3, s: 0.14, life: 1.2, g: 1.6 }); } }
          const onPad = Math.abs(S.x - PAD.x) <= PAD.w / 2 + 0.8, floor = onPad ? 0.3 : 0;
          if (S.y <= floor) { S.y = floor; land(touchdown(S.vy, S.x - PAD.x)); }
          meter('FUEL', S.fuel / 100, { val: `${Math.abs(S.vy).toFixed(1)} M/S ↓`, cls: S.vy < -3.2 ? 'hot' : '' });
        } else {
          S.lt += dt;
          C.forEach((c, k) => { if (S.lt < 0.9) return; if (!c.k.out) { c.k.out = true; c.x = S.x + Math.sin(k * 2.4) * (2.2 + (k % 3) * 0.5); c.z = Math.cos(k * 2.4) * 2.2 + 1.2; c.y = 1.5; c.vy = 2.5; c.face = Math.atan2(c.x - S.x, c.z); } });
        }
        const R = RK.root; R.position.set(S.x, S.y - ROCK_FOOT + (S.landed ? Math.max(0, 0.25 - S.lt) * 0 : 0), 0); R.rotation.set(0, 0.35, S.landed ? 0 : -S.vx * 0.05);
        let k;
        if (!S.landed || S.lt < 0.9) { k = seatRocket(dt, !S.landed); if (!S.landed && S.u > 0.05) mainFlame(k, 2.0, 0.6, 0.8 + S.u * 3.2); else { RK.fl.count = k; RK.fl.instanceMatrix.needsUpdate = true; } }
        else { RK.fl.count = 0; for (const c of C) { if (!c.k.out) continue; c.vy -= MOON_G * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.vy = S.lt < 3 ? 2.2 : 0; } c.ch.st.move = c.y > 0.05 ? 'air' : 'cheer'; c.ch.root.scale.setScalar(1); place(c); } }
        if (!S.landed && S.u > 0.2 && S.y < 8) puff(S.x + (Math.random() - 0.5) * 4, 0.3, (Math.random() - 0.5) * 4, 0.9, 1.2, (Math.random() - 0.5) * 6, 0.4, (Math.random() - 0.5) * 6);
        drawPeople(dronesM, S.blimp.on ? [{ x: S.blimp.x, y: S.blimp.y, z: 0.5, face: -PI / 2, sc: 2.6, roll: S.blimp.hit ? 0.5 : 0 }] : []);
        drawFlash([{ x: PAD.x - PAD.w / 2 - 1.6, y: 5.1, z: -1, c: 3, ph: 0 }, { x: PAD.x + PAD.w / 2 + 1.6, y: 5.1, z: -1, c: 3, ph: PI }, ...(S.blimp.on ? [{ x: S.blimp.x, y: S.blimp.y - 0.3, z: 2.2, c: 0, s: 1.4 }] : [])]);
        const hy = Math.max(0, S.y), cx = lerp(S.x, PAD.x, S.landed ? 0.3 : 0.45), cy = Math.max(2.6, hy * 0.5 + 2.2), dist = 19 + hy * 0.95 + Math.abs(S.x - PAD.x) * 0.5;
        aim(V(cx + 1, cy + 2.6, dist), V(cx, cy, -2), 3.5);
      },
      timeUp() { if (!S.landed) { S.y = Math.abs(S.x - PAD.x) <= PAD.w / 2 + 0.8 ? 0.3 : 0; earn(-100000, 'AUTOPILOT'); land({ grade: 'hard', on: false, crash: false }); } wrap(2.6); },
      exit() { RK.fl.count = 0; meter(null); dronesM.count = 0; },
    };
    function land(r) {
      const pilot = who('pilot'), B = burners(); S.landed = true; S.lt = 0; S.res = r; padAll(); for (let i = 0; i < 10; i++) puff(S.x + (rnd() - 0.5) * 5, 0.4, (rnd() - 0.5) * 5, 1.4, 1.8, (rnd() - 0.5) * 7, 0.5, (rnd() - 0.5) * 7);
      if (r.crash) { blast(S.x, 2, 0, 4, 8); earn(-200000, 'CRASH LANDING'); pilot.s.crash = 1; for (const c of C) if (c !== pilot) c.s.dents++; big('CRASH!', 'the lander is now a sculpture', 1.8, 'red'); snd('mh-boom', 'thud', 0.9); say(pilot.seat.name, 'Any landing you walk away from... is a landing.', 2.4); }
      else if (r.grade === 'hard') { earn(-50000, 'HARD LANDING'); pilot.s.dents++; big('HARD LANDING', 'everybody bit their tongue', 1.6, 'red'); CAM.shake = 1; snd('mh-metal', 'thud', 0.8); }
      else if (r.grade === 'perfect') { share(300000, 'PERFECT LANDING', [pilot, ...B]); big('PERFECT LANDING', 'the valet is impressed', 1.8, 'gold'); snd('mh-win', 'ding', 0.6); say('THE VALET', 'Nice. Keys please. I will park it next to the other rocket.', 2.6); }
      else if (r.on) { share(180000, 'ON THE PAD', [pilot, ...B]); big('ON THE PAD', '', 1.4, 'gold'); snd('mh-win', 'ding', 0.5); say('THE VALET', 'Keys please. Do not tip the robots.', 2.4); }
      else { share(70000, 'PARKED ON THE MOON', B); big('TOUCHDOWN', 'not on the pad. close enough', 1.6); say('THE VALET', 'That is not a parking spot. That is a crater.', 2.4); }
    }

    // ---------- 4. LUNA ROYALE: the casino floor from above. Bouncer-bots patrol; walk to the airlock, play the slots when they look ----------
    const BOT_R = 5.2;
    const BOT_PATHS = [[[-8.5, -1.3], [-1.2, -1.3], [-1.2, 1.9], [-8.5, 1.9]], [[1.6, -1.6], [9.4, -1.6], [9.4, 1.8], [1.6, 1.8]], [[-9.5, -5.8], [9.5, -5.8]]];
    const nearSlot = c => { let best = -1, bd = 1.05; SLOTS.forEach((s, i) => { if (s.guest) return; const fx = s.x, fz = s.z + (s.face ? -0.9 : 0.9), d = Math.hypot(c.x - fx, c.z - fz); if (d < bd) { bd = d; best = i; } }); return best; };
    sc.casino = {
      sets: ['casino'],
      enter() {
        mood(0x120e30, 0xffd8f4, 0x5a3450, 1.6); lightAt(0, 0, 0, 16, 0xfff0f8, 2.0, [-5, 14, 9]); stars(true, 0.8); EARTH.visible = true; EARTH.position.set(9, 19, -34); EARTH.scale.setScalar(5); EARTH.rotation.y = 0.6;
        const dl = who('dealer'); SLOTS.forEach(s => s.guest = false); const gs = [2, 7, 11, 13]; for (const i of gs) if (SLOTS[i]) SLOTS[i].guest = true;
        C.forEach((c, k) => { if (c === dl && n > 1) { c.x = BLACKJACK.x; c.z = BLACKJACK.z - 1.35; c.face = 0; } else { c.x = -12.3 + 0 * k; c.x = -11.4 + (k % 2) * 0.8; c.z = -0.6 + (k >> 1) * 0.75; c.face = PI / 2; } c.st = 'out'; c.k.cool = 0; c.k.back = 0; c.k.clean = true; c.k.spinT = 1; });
        S.bots = BOT_PATHS.slice(0, n > 4 ? 3 : 2).map((p, i) => ({ path: p, wi: 1, x: p[0][0], z: p[0][1], face: 0, ph: i * 2, st: 'patrol', t: 0, to: null }));
        S.cd = { bet: 0, call: 0 }; S.lights = 0;
        aim(V(0, 14.2, 12.2), V(0.3, 0, -1.2), 3); CAM.wfov = 48;
        say('BOUNCER-BOT', 'WELCOME TO LUNA ROYALE. PLEASE GAMBLE RESPONSIBLY. OR AT ALL.', 2.6);
      },
      pad(c) {
        if (c.st === 'in') return waitPad('YOU\'RE IN', 'Through the service airlock. Nice.');
        const ns = nearSlot(c) >= 0;
        const b2 = does(c, 'roller') ? { label: 'BIG BET', sub: S.cd.bet > st ? 'counting chips…' : 'every robot comes to watch' } : does(c, 'dealer') ? { label: 'PIT BOSS!', sub: S.cd.call > st ? 'waiting…' : 'call the nearest robot over' } : null;
        return stick('Walk to the SERVICE AIRLOCK', ns ? { label: 'PLAY SLOTS', sub: 'hold: robots ignore gamblers' } : { label: 'ACT CASUAL', sub: 'hold: walk slow and quiet' }, b2);
      },
      bot(c) {
        if (c.st !== 'out') return ZERO;
        const goal = c.z > -4.5 && Math.abs(c.x - AIRLOCK.x) > 1 ? { x: c.x < 0.3 ? 0.7 : 11.6, z: c.x < 0.3 ? 0.3 : -4.8 } : { x: AIRLOCK.x, z: -7.5 };
        if (c.x >= 0.3 && c.x < 9 && c.z > -4.5) { goal.x = 11.6; goal.z = 0.2; } // (the first stop is past the line it is judged by, or they stand on it for good)
        if (c.x > 11 || (c.x > 9 && c.z < -1)) { goal.x = AIRLOCK.x + 0.2; goal.z = -7.6; }
        const m = toward(c, goal.x, goal.z, 0.1), danger = S.bots.some(b => Math.hypot(b.x - c.x, b.z - c.z) < BOT_R + 1.2 && b.st !== 'watch'), out = C.filter(o => o.st === 'out' && o !== c).length;
        if (does(c, 'roller') && S.cd.bet <= st && out >= 1 && danger) return { ...m, p1: true, d1: true };
        if (does(c, 'dealer') && S.cd.call <= st && danger) return { ...m, p1: true, d1: true };
        if (danger) { const ns = nearSlot(c); if (ns >= 0) return { x: 0, y: 0, d0: true }; return { x: m.x * 0.3, y: m.y * 0.3, d0: true }; }
        return m;
      },
      step(dt) {
        if (wheel) wheel.rotation.y += dt * 2.6;
        // the bouncer-bots: patrol their loop, turning their heads; or come and watch a big bet, a jackpot, a dealer's call
        for (const b of S.bots) {
          b.t -= dt;
          if (b.st !== 'patrol' && b.t <= 0) { b.st = 'patrol'; b.to = null; }
          let tx, tz; if (b.st === 'patrol') { const w = b.path[b.wi]; tx = w[0]; tz = w[1]; if (Math.hypot(tx - b.x, tz - b.z) < 0.2) b.wi = (b.wi + 1) % b.path.length; } else { tx = b.to.x; tz = b.to.z; }
          const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz), stop = b.st === 'patrol' ? 0 : 2.0;
          if (d > stop + 0.05) { const v = b.st === 'patrol' ? 1.7 : 3.2; b.x += dx / d * Math.min(v * dt, d - stop); b.z += dz / d * Math.min(v * dt, d - stop); b.mv = Math.atan2(dx, dz); }
          b.face = b.st === 'patrol' ? (b.mv ?? 0) + Math.sin(T * 1.4 + b.ph) * 0.75 : Math.atan2(tx - b.x, tz - b.z);
        }
        const looking = b => b.st === 'patrol';
        for (const c of C) {
          if (c.st === 'in') { c.ch.root.visible = false; continue; }
          let sp = 0; const ns = nearSlot(c);
          if (c.k.back > 0) { c.k.back -= dt; c.x = Math.max(-11.5, c.x - 8 * dt); c.ch.st.move = 'run'; c.face = -PI / 2; }
          else if (c.I.d0 && ns >= 0) {
            const s = SLOTS[ns], fx = s.x, fz = s.z + (s.face ? -0.95 : 0.95); c.x = lerp(c.x, fx, Math.min(1, dt * 8)); c.z = lerp(c.z, fz, Math.min(1, dt * 8)); c.face = s.face ? 0 : PI; c.vx = c.vz = 0; c.ch.st.move = 'swing'; c.ch.st.swingT = (T * 1.2) % 1;
            c.k.spinT -= dt; if (c.k.spinT <= 0) { c.k.spinT = 1.6; const r = rnd(); if (r < 0.035) jackpot(c, ns); else if (r < 0.27) { const w = 20000 + ((rnd() * 5) | 0) * 10000; earn(w, 'SLOTS', c); tag(c, pick(rnd, ['CHA-CHING', 'WINNER', 'CHERRIES']), 1); chips(fx, 2.2, s.z, 5, { floor: 0 }); } else { tag(c, pick(rnd, ['NOPE', 'ALMOST', 'BAR · BAR · LEMON']), 0.9); } }
          } else { sp = walk(c, dt, c.I.d0 ? 1.1 : 3.4, [-12.2, 12.8, -7.6, 7.2]); c.ch.st.move = sp > 0.3 ? 'run' : 'stand'; c.ch.st.rate = c.I.d0 ? 5 : 10; c.k.spinT = 0.8; }
          // a slow moon hop in every step
          c.y = sp > 0.3 ? Math.abs(Math.sin(T * 5 + c.i)) * 0.22 : 0;
          if (does(c, 'roller') && c.I.p1 && S.cd.bet <= st) { S.cd.bet = st + (test ? 4 : 13); for (const b of S.bots) { b.st = 'watch'; b.t = 5; b.to = { x: ROULETTE.x, z: ROULETTE.z + 1.4 }; } const win = rnd() < 0.5; if (win) earn(150000, 'RED 23!', c); else earn(-60000, 'BLACK 8...', c); big(win ? 'RED 23!' : 'BLACK 8', 'every robot is watching', 1.6, win ? 'gold' : 'red'); say(c.seat.name, win ? 'LET IT RIDE! Wait, no. Take it.' : 'All on red. Again. Do it again.', 2); tag(c, 'ALL IN', 1.4); chips(ROULETTE.x, 1.6, ROULETTE.z, 14, { floor: 0.95 }); pad(c); }
          if (does(c, 'dealer') && c.I.p1 && S.cd.call <= st) { S.cd.call = st + (test ? 3 : 10); let nb = null, bd = 1e9; for (const b of S.bots) { const d = Math.hypot(b.x - c.x, b.z - c.z); if (b.st === 'patrol' && d < bd) { bd = d; nb = b; } } if (nb) { nb.st = 'call'; nb.t = 4.5; nb.to = { x: c.x, z: c.z }; } say(c.seat.name, 'PIT BOSS! This gentleman is counting cards!', 2); tag(c, 'PIT BOSS!', 1.4); pad(c); }
          if (c.k.back <= 0 && !(c.I.d0 && ns >= 0) && sp > 1.35 && c.k.cool <= st) {
            for (const b of S.bots) { if (!looking(b)) continue; const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz); let da = Math.atan2(dx, dz) - b.face; da = Math.atan2(Math.sin(da), Math.cos(da)); if (d < BOT_R && Math.abs(da) < 0.5) { c.k.cool = st + 1.6; c.k.back = 0.5; c.k.clean = false; c.s.spotted++; addAlert(4); tag(c, 'SIR?!', 1.4); ctx.vibrate(c.seat, 150); say('BOUNCER-BOT', pick(rnd, ['SIR. THE BUFFET IS THE OTHER WAY.', 'NO RUNNING ON THE CASINO FLOOR.', 'STAFF ONLY BEYOND THIS POINT, MEAT-BAG.']), 1.8); beep(240, 0.18, 0.06, 'sawtooth'); break; } }
          }
          if (Math.abs(c.x - AIRLOCK.x) < 1.4 && c.z < -6.9) { c.st = 'in'; earn(c.k.clean ? 45000 : 25000, c.k.clean ? 'CLEAN ENTRY' : 'SLIPPED IN', c); snd('mh-door', 'click', 0.5); pad(c); }
          if (nearSlot(c) >= 0 !== !!c.k.ns) { c.k.ns = nearSlot(c) >= 0; pad(c); }
          place(c);
        }
        drawPeople(botsM, S.bots.map(b => ({ x: b.x, z: b.z, face: b.face })));
        drawCones(S.bots.filter(looking).map(b => ({ x: b.x, z: b.z, face: b.face, r: BOT_R, hot: true })));
        drawPeople(guestsM, SLOTS.filter(s => s.guest).map(s => ({ x: s.x, z: s.z + (s.face ? -0.85 : 0.85), face: s.face ? 0 : PI, y: Math.abs(Math.sin(T * 3 + s.x)) * 0.03 })));
        S.lights = Math.max(0, S.lights - dt); if (slotGlow) slotGlow.visible = S.lights <= 0 || Math.sin(T * 24) > 0;
        if (C.every(c => c.st === 'in')) wrap(0.8);
      },
      timeUp() { const late = C.filter(c => c.st !== 'in'); if (late.length) { addAlert(4 * late.length); say('BOUNCER-BOT', 'YOU APPEAR LOST. LET ME SHOW YOU OUT. ...THROUGH THE AIRLOCK?', 2.6); for (const c of late) c.s.spotted++; } wrap(1.8); },
      exit() { coneM.count = 0; botsM.count = 0; guestsM.count = 0; if (slotGlow) slotGlow.visible = true; },
    };
    function jackpot(c, i) {
      const s = SLOTS[i]; S.lights = 2.5; earn(250000, 'JACKPOT!', c); big('JACKPOT!', c.seat.name.toUpperCase(), 2, 'gold'); snd('mh-win', 'ding', 0.7); flash(0.35, '#ffd23a'); tag(c, 'JACKPOT', 2.4);
      chips(s.x, 2.3, s.z, 26, { sp: 7, up: 6, floor: 0 }); cash(s.x, 2.3, s.z, 10, { floor: 0 });
      let nb = null, bd = 1e9; for (const b of S.bots) { const d = Math.hypot(b.x - s.x, b.z - s.z); if (d < bd) { bd = d; nb = b; } } if (nb) { nb.st = 'call'; nb.t = 4; nb.to = { x: s.x, z: s.z + (s.face ? -1.2 : 1.2) }; say('BOUNCER-BOT', 'CONGRATULATIONS. I WILL NOW STAND NEXT TO YOU. FOREVER.', 2.4); }
    }

    // ---------- 5. MOONWALK: outside, along the dome wall. Jump the craters, freeze in the searchlight, grab air, the engineer opens the hatch ----------
    sc.moonwalk = {
      sets: ['walk'],
      enter() {
        mood(0x000000, 0xdfe6ff, 0x30302c, 0.5); lightAt(30, 0, 0, 40, 0xffffff, 2.5, [-18, 22, 16]); stars(true, 1); EARTH.visible = true; EARTH.position.set(10, 40, -200); EARTH.scale.setScalar(18); helmets(true);
        C.forEach((c, k) => { c.x = -8 + (k % 4) * 0.9; c.z = -2.6 + (k / Math.max(1, n - 1)) * 4.6; c.k.z = c.z; c.face = PI / 2; c.st = 'out'; c.k.o2 = 100; c.k.got = new Set(); c.k.cool = 0; c.k.air = false; c.k.say = 0; });
        S.lc = -2; S.sx = 0; S.open = false; S.cut = 0; if (hatch) hatch.position.y = 1.5;
        aim(V(0, 4.5, 17), V(2, 1.4, -1), 3); CAM.wfov = 50;
        say(who('engineer').seat.name, 'The vault\'s back door is round the side. Stay out of the light. Mind your air.', 2.8);
      },
      pad(c) { if (c.st === 'in') return waitPad('INSIDE', 'Through the hatch. Air! Sweet air!'); return stick('Walk ▶ to the hatch', { label: 'JUMP', sub: 'hold: float higher' }); },
      bot(c) {
        if (c.st !== 'out') return ZERO; const g = groundAt(c.x), onG = c.y <= g + 0.01, ahead = WALK.pits.find(([a]) => a > c.x - 0.2 && a - c.x < 1.1);
        if (Math.abs(c.x - S.sx) < 3.6 && onG && g === 0 && c.x < WALK.end - 1 && (c.k.brave ??= rnd()) > 0.12) return ZERO;
        if (g < 0 && onG) { const p = WALK.pits.find(([a, b]) => c.x > a && c.x < b); if (p && p[1] - c.x < 1.2) return { x: 1, p0: true, d0: true }; }
        if (ahead && onG) return { x: 1, p0: true, d0: true };
        return { x: c.x >= WALK.end && !S.open ? 0 : 1, d0: c.y > g + 0.1 };
      },
      step(dt) {
        const out = C.filter(c => c.st === 'out'), mx = out.length ? out.reduce((a, c) => a + c.x, 0) / out.length : WALK.end;
        S.lc = lerp(S.lc, mx, Math.min(1, dt * 0.6)); S.sx = S.lc + 3 + Math.sin(st * 0.75) * 8; const lsR = 2.6;
        for (const c of C) {
          if (c.st === 'in') { c.ch.root.visible = false; continue; }
          const gasp = c.k.o2 <= 0, sp = gasp ? 1.7 : 3.4;
          c.vx = lerp(c.vx, c.I.x * sp, Math.min(1, dt * 6)); let nx = c.x + c.vx * dt;
          const g0 = groundAt(c.x);
          // inside a crater: its walls stop you, so jump out
          if (c.y < -0.3) { const p = WALK.pits.find(([a, b]) => c.x > a - 0.01 && c.x < b + 0.01); if (p) nx = clamp(nx, p[0] + 0.25, p[1] - 0.25); }
          if (!S.open) nx = Math.min(nx, WALK.end); c.x = clamp(nx, -10, WALK.end + 1.5);
          const g = groundAt(c.x), onG = c.y <= g + 0.01;
          if (onG && c.I.p0) { c.vy = 4.7; c.ch.st.squash = 0.5; }
          if (!onG && c.I.d0 && c.vy > 0) c.vy += 1.5 * dt;
          c.vy -= MOON_G * dt; c.y += c.vy * dt; if (c.y <= g) { if (c.vy < -3) puff(c.x, g + 0.1, c.z, 0.4, 0.8, 0, 0.4, 0); c.y = g; c.vy = 0; }
          void g0;
          if (Math.abs(c.vx) > 0.2) c.face = c.vx > 0 ? PI / 2 : -PI / 2;
          c.ch.st.move = c.y > g + 0.05 ? 'air' : Math.abs(c.vx) > 0.4 ? 'run' : 'stand'; c.ch.st.rate = 7;
          // air
          c.k.o2 = Math.max(0, c.k.o2 - (test ? 1 : 3.0) * dt);
          WALK.tanks.forEach((x, i) => { if (!c.k.got.has(i) && Math.abs(c.x - x) < 0.9 && c.y < 1.6 + groundAt(x)) { c.k.got.add(i); c.k.o2 = Math.min(100, c.k.o2 + 45); tag(c, '+AIR', 1.2); snd('mh-beep', 'click', 0.3); } });
          if (c.k.o2 <= 0 && !c.s.gasp) { c.s.gasp = 1; tag(c, 'NO AIR!', 2); ctx.vibrate(c.seat, 300); say(c.seat.name, pick(rnd, ['Is it normal to see colours?', 'Breathing is overrated...', 'Tell my mom I owe her twenty bucks.']), 2); }
          if (c.k.o2 < 30 && c.k.say <= st) { c.k.say = st + 3; tag(c, `AIR ${Math.round(c.k.o2)}%`, 1.4); }
          // the searchlight: moving in it gets you seen
          if (Math.abs(c.x - S.sx) < lsR && (Math.abs(c.vx) > 0.6 || c.y > g + 0.3) && c.k.cool <= st) { c.k.cool = st + 2; c.s.spotted++; addAlert(3); tag(c, 'FREEZE!', 1.4); ctx.vibrate(c.seat, 150); say('SECURITY TOWER', pick(rnd, ['Movement on the east wall.', 'Was that a guy? Or a rock?', 'Rocks do not wave. Logging it.']), 1.8); beep(300, 0.15, 0.05, 'sawtooth'); }
          // the hatch
          if (does(c, 'engineer') && c.x >= WALK.end - 0.6 && !S.open) { S.cut += dt; if (Math.random() < 0.6) spray(WALK.end + 0.2, 1.4, -6.6, 2, [0xfff2b0, 0xffb02a], { sp: 3, up: 2, s: 0.05, life: 0.4 }); c.ch.st.move = 'swing'; c.ch.st.swingT = (T * 2) % 1; if (S.cut > (test ? 0.4 : 1.8)) openHatch(c); }
          if (S.open && c.x >= WALK.end + 0.4) { c.st = 'in'; earn(30000, 'IN THE BACK DOOR', c); snd('mh-door', 'click', 0.4); pad(c); }
          c.z = c.k.z; place(c);
        }
        // the light: a beam from the tower and a bright spot on the ground
        if (lightSpot) { lightSpot.position.set(S.sx, 0.04, -0.5); lightSpot.scale.set(lsR, 1, 3.8); lightSpot.visible = true; const top = V(34, 16, -12), to = V(S.sx, 0, -0.5), dir = to.clone().sub(top), L = dir.length(); beamCone.position.copy(top); beamCone.quaternion.setFromUnitVectors(V(0, -1, 0), dir.normalize()); beamCone.scale.set(lsR, L, lsR); }
        if (tankM) { WALK.tanks.forEach((x, i) => { const gone = C.every(c => c.k.got && c.k.got.has(i)); _o.position.set(x, groundAt(x) + 0.5 + Math.sin(T * 2 + i) * 0.15, 0.2); _o.rotation.set(0, T + i, 0.2); _o.scale.setScalar(gone ? 0.001 : 1.2); _o.updateMatrix(); tankM.setMatrixAt(i, _o.matrix); }); tankM.instanceMatrix.needsUpdate = true; }
        if (hatch) hatch.position.y = lerp(hatch.position.y, S.open ? 4.4 : 1.5, Math.min(1, dt * 3));
        const low = Math.min(...C.filter(c => c.st === 'out').map(c => c.k.o2), 100);
        meter('LOWEST AIR', low / 100, { val: `${Math.round(low)}%`, cls: low < 25 ? 'hot' : '' });
        drawFlash([{ x: WALK.end + 1.2, y: 3.6, z: -6.6, c: S.open ? 3 : 0, ph: 0, s: 1.2 }, { x: 34, y: 17.2, z: -10.6, c: 2, ph: 1 }]);
        const fx = clamp(S.lc, -2, WALK.end - 4); aim(V(fx + 2.5, 4.6, 17), V(fx + 3.5, 1.4, -1.5), 2.5);
        if (C.every(c => c.st === 'in')) wrap(0.8);
      },
      timeUp() { if (!S.open) { openHatch(who('engineer')); addAlert(8); say(who('muscle').seat.name, 'I kicked it. It opened. Do not ask.', 2); } const late = C.filter(c => c.st !== 'in'); if (late.length) { addAlert(3 * late.length); late.forEach(c => { c.st = 'in'; }); } wrap(1.6); },
      exit() { meter(null); flashM.count = 0; },
    };
    function openHatch(c) { if (S.open) return; S.open = true; earn(40000, 'HATCH OPEN', c); big('HATCH OPEN', 'everybody in', 1.2, 'gold'); snd('mh-door', 'click', 0.6); spray(WALK.end + 0.4, 1.6, -6.6, 14, [0xfff2b0, 0xffb02a, 0xffffff], { sp: 5, up: 3, s: 0.06, life: 0.6 }); say(c.seat.name, 'Give me a second... done. Like butter.', 1.8); padAll(); }

    // ---------- 6. ZERO G: the vault from the side. The hacker kills the gravity; everybody floats, grabs, and throws it all into the bag ----------
    const LOOT = { bar: { v: 70000, col: 0xffd23a, w: 'GOLD BAR' }, chip: { v: 45000, col: 0xd8282e, w: 'CHIP STACK' }, blue: { v: 45000, col: 0x3a7bd5, w: 'CHIP STACK' } };
    const capOf = c => does(c, 'bagman') ? 3 : 1;
    sc.vault = {
      sets: ['vault'],
      enter() {
        mood(0x0a0c10, 0xeaf0ff, 0x2a2d33, 0.95); lightAt(0, 4, 0, 12, 0xfff4e0, 1.7, [-4, 12, 9]);
        C.forEach((c, k) => { c.x = -6.6 + (k % 4) * 1.0; c.y = 0; c.z = -0.4 + (k % 3) * 0.7; c.face = PI / 2; c.carry = []; c.k.cool = 0; });
        S.ph = 'grav'; S.pt = 0; S.items = []; let k = 0;
        for (const y of [1.5, 3.7, 5.9]) for (let x = -4.6; x < 8.2; x += 2.2) { const kind = (k++ % 3 === 0) ? 'bar' : k % 2 ? 'chip' : 'blue'; S.items.push({ kind, x: x + rnd() * 0.6, y: y + 0.35, z: -1.9, vx: 0, vy: 0, vz: 0, r: rnd() * 6, w: (rnd() - 0.5) * 2, by: null, th: null }); }
        S.sent = Array.from({ length: n > 4 ? 3 : 2 }, (_, i) => ({ ph: i * 2.1, x: 0, y: 4, hot: 0 }));
        S.banked = 0; S.warn = false;
        aim(V(0, 4.4, 15.5), V(0, 4.1, 0), 3); CAM.wfov = 52;
        say(who('hacker').seat.name, 'One second. I am turning off the gravity. For the whole moon. Probably just this room.', 2.8);
      },
      pad(c) {
        if (S.ph === 'grav') return does(c, 'hacker') ? one('GRAVITY OFF', 'kill the gravity') : waitPad('THE VAULT', 'The hacker is turning the gravity off.');
        if (S.ph === 'fall') return waitPad('GRAVITY IS BACK', 'Hold on to what you have.');
        return stick('Float around', { label: 'GRAB', sub: does(c, 'bagman') ? 'you carry three' : 'loot near you' }, { label: 'THROW', sub: 'into the bag' });
      },
      bot(c) {
        if (S.ph === 'grav') return { p0: does(c, 'hacker') && S.pt > 1.2 + rnd() * 0.5 };
        if (S.ph !== 'float') return ZERO;
        const sv = S.sent.find(s => Math.hypot(s.x - c.x, s.y - (c.y + 0.9)) < 2.2); if (sv) return { x: clamp(c.x - sv.x, -1, 1), y: clamp(c.y + 0.9 - sv.y, -1, 1) };
        const tgt = (x, y) => { const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy) || 1; return { x: dx / d * Math.min(1, d), y: dy / d * Math.min(1, d) }; };
        if (c.carry.length >= capOf(c) || (c.carry.length && !S.items.some(it => !it.gone && !it.by && !it.th))) { const d = Math.hypot(BAG.x - c.x, BAG.y - c.y); if (d < 5.5) return { ...tgt(BAG.x + 2, BAG.y + 0.5), p1: true }; return tgt(BAG.x + 3, BAG.y + 1); }
        let best = null, bd = 1e9; for (const it of S.items) { if (it.gone || it.by || it.th) continue; const d = Math.hypot(it.x - c.x, it.y - (c.y + 0.9)) + (it.mark && it.mark !== c ? 3 : 0); if (d < bd) { bd = d; best = it; } }
        if (!best) return ZERO; best.mark = c;
        const m = tgt(best.x, best.y - 0.9); return { ...m, p0: bd < 1.3 };
      },
      step(dt) {
        S.pt += dt;
        if (S.ph === 'grav') {
          const hk = who('hacker'); for (const c of C) { c.ch.st.move = 'stand'; place(c); }
          if (hk.I.p0 || S.pt > (test ? 1 : 5)) { S.ph = 'float'; big('ZERO G', 'grab it all', 1.4, 'gold'); snd('mh-zap', 'click', 0.5); flash(0.3, '#9ad0ff'); for (const c of C) { c.vy = 0.8 + rnd() * 0.6; c.vx = (rnd() - 0.5) * 0.6; } for (const it of S.items) { it.vx = (rnd() - 0.5) * 0.7; it.vy = 0.3 + rnd() * 0.6; it.vz = 0.15 + rnd() * 0.3; } padAll(); tag(hk, 'CLICK', 1); }
        } else if (S.ph === 'float') {
          if (!S.warn && st > S.len - 5.5) { S.warn = true; big('GRAVITY BACK IN 5', 'throw it in the bag!', 1.8, 'red'); beep(500, 0.2, 0.06); }
          for (const c of C) {
            if (c.stun > 0) c.stun -= dt;
            const a = c.stun > 0 ? 0 : 5.2; c.vx += c.I.x * a * dt; c.vy += c.I.y * a * dt; c.vx *= 1 - 0.7 * dt; c.vy *= 1 - 0.7 * dt; const v = Math.hypot(c.vx, c.vy); if (v > 4) { c.vx *= 4 / v; c.vy *= 4 / v; }
            c.x += c.vx * dt; c.y += c.vy * dt;
            if (c.x < VB.x0 + 0.4 || c.x > VB.x1 - 0.4) { c.vx *= -0.6; c.x = clamp(c.x, VB.x0 + 0.4, VB.x1 - 0.4); } if (c.y < 0 || c.y > VB.y1 - 1.6) { c.vy *= -0.6; c.y = clamp(c.y, 0, VB.y1 - 1.6); }
            if (Math.abs(c.vx) > 0.3) c.face = c.vx > 0 ? PI / 2 : -PI / 2;
            if (c.I.p0 && c.stun <= 0 && c.carry.length < capOf(c)) { let best = null, bd = 1.45; for (const it of S.items) { if (it.gone || it.by || it.th) continue; const d = Math.hypot(it.x - c.x, it.y - (c.y + 0.9), (it.z - c.z) * 0.3); if (d < bd) { bd = d; best = it; } } if (best) { best.by = c; c.carry.push(best); tag(c, 'GOT IT', 0.7); snd('mh-beep', 'click', 0.3); } }
            if (c.I.p1 && c.carry.length) { for (const it of c.carry) throwLoot(c, it); c.carry = []; c.ch.st.swingT = 0; c.k.sw = st + 0.3; }
            if (c.carry.length && Math.hypot(BAG.x - c.x, BAG.y - (c.y + 0.6)) < 1.5) { for (const it of c.carry) bank(it, c, 'IN THE BAG'); c.carry = []; }
            // sentries
            for (const s of S.sent) if (c.k.cool <= st && Math.hypot(s.x - c.x, s.y - (c.y + 0.9)) < 0.95) { c.k.cool = st + 2; c.stun = 1.2; c.s.zaps++; addAlert(3); tag(c, 'ZZZT', 1.2); ctx.vibrate(c.seat, 200); flash(0.15, '#ff4040'); snd('mh-zap', 'click', 0.5); for (const it of c.carry) { it.by = null; it.vx = (rnd() - 0.5) * 4; it.vy = (rnd() - 0.5) * 4; } c.carry = []; c.vx += (c.x - s.x) * 3; c.vy += (c.y + 0.9 - s.y) * 3; }
            c.ch.st.move = c.k.sw > st ? 'swing' : c.stun > 0 ? 'panic' : c.carry.length ? 'carry' : 'air'; if (c.k.sw > st) c.ch.st.swingT = 1 - (c.k.sw - st) / 0.3;
            c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, Math.sin(T * 0.9 + c.i * 1.7) * 0.35 + (c.stun > 0 ? T * 8 : 0));
          }
        } else {
          for (const c of C) { c.vy -= 9.8 * dt; c.y = Math.max(0, c.y + c.vy * dt); if (c.y === 0) c.vy = 0; c.ch.st.move = c.y > 0 ? 'tumble' : 'sit'; c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, 0); }
          if (S.pt > 1.6 && ending < 0) { for (const c of C) { for (const it of c.carry) { const v = LOOT[it.kind].v * 0.5; earn(v, 'DRAGGED OUT', c); c.s.carried++; it.gone = true; } c.carry = []; } wrap(1.6); }
        }
        // the loot: drifting, carried (in the hand), or flying at the bag
        for (const it of S.items) {
          if (it.gone) continue;
          if (it.by) { const c = it.by, k = c.carry.indexOf(it); it.x = c.x + Math.sin(c.face) * 0.5; it.y = c.y + 1.05 + k * 0.32; it.z = c.z + 0.3; it.r += dt; continue; }
          if (S.ph === 'fall') { it.vy -= 9.8 * dt; } else if (S.ph === 'grav') continue;
          it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt; it.r += it.w * dt;
          if (it.th) { if (Math.hypot(it.x - BAG.x, it.y - BAG.y) < (bagMan() ? 1.9 : 1.15)) { bank(it, it.th, bagMan() ? 'NICE CATCH' : 'IN THE BAG'); continue; } it.tt = (it.tt || 0) + dt; if (it.tt > 2.2) it.th = null; }
          if (!it.th) { it.vx *= 1 - 0.15 * dt; it.vy *= 1 - 0.15 * dt; }
          if (it.x < VB.x0 + 0.3 || it.x > VB.x1 - 0.3) { it.vx *= -0.7; it.x = clamp(it.x, VB.x0 + 0.3, VB.x1 - 0.3); }
          if (it.y < 0.25 || it.y > VB.y1) { it.vy *= S.ph === 'fall' ? -0.2 : -0.7; it.y = clamp(it.y, 0.25, VB.y1); }
          it.z = clamp(it.z, -2.2, 1.6); if (it.z <= -2.2 || it.z >= 1.6) it.vz *= -1;
        }
        // sentries drift on loops; in the fall they drop
        S.sent.forEach((s, i) => { if (S.ph === 'float') { s.x = Math.sin(T * 0.45 + s.ph) * 6.5 + 1; s.y = 4.2 + Math.sin(T * 0.73 + s.ph * 2) * 3.1; } else if (S.ph === 'fall') s.y = Math.max(0.5, s.y - dt * 6); });
        if (lootBar) {
          let a = 0, b = 0; for (const it of S.items) { if (it.gone) continue; const m = it.kind === 'bar' ? lootBar : lootChip; _o.position.set(it.x, it.y, it.z); _o.rotation.set(it.r * 0.6, it.r, it.r * 0.3); _o.scale.setScalar(1); _o.updateMatrix(); if (it.kind === 'bar') { m.setMatrixAt(a, _o.matrix); m.setColorAt(a, _c.set(LOOT.bar.col)); a++; } else { m.setMatrixAt(b, _o.matrix); m.setColorAt(b, _c.set(LOOT[it.kind].col)); b++; } }
          lootBar.count = a; lootChip.count = b; for (const m of [lootBar, lootChip]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
          sentM.count = S.ph === 'grav' ? 0 : S.sent.length; S.sent.forEach((s, i) => { _o.position.set(s.x, s.y, 0.2); _o.rotation.set(T * 2 + i, T * 3, 0); _o.scale.setScalar(1); _o.updateMatrix(); sentM.setMatrixAt(i, _o.matrix); }); sentM.instanceMatrix.needsUpdate = true;
          if (bagM) bagM.scale.setScalar(1 + Math.min(0.7, S.banked * 0.04));
        }
        if (S.ph !== 'grav') drawFlash(S.sent.map((s, i) => ({ x: s.x, y: s.y, z: 0.75, c: 0, ph: i, s: 0.6 })));
        const left = S.items.filter(it => !it.gone).length; meter('LOOT IN THE BAG', S.banked / Math.max(1, S.items.length), { val: `${S.banked} / ${S.items.length}` });
        if (!left && S.ph === 'float') { big('CLEANED OUT', '', 1.2, 'gold'); S.ph = 'fall'; S.pt = 0; padAll(); }
      },
      timeUp() { if (S.ph === 'float') { S.ph = 'fall'; S.pt = 0; big('GRAVITY!', '', 1, 'red'); snd('mh-thud', 'thud', 0.8); CAM.shake = 0.6; padAll(); } if (S.ph === 'grav') wrap(1); },
      exit() { meter(null); flashM.count = 0; },
    };
    const bagMan = () => { const b = who('bagman'); return Math.hypot(BAG.x - b.x, BAG.y - (b.y + 0.6)) < 2.6; };
    function throwLoot(c, it) { it.by = null; const dx = BAG.x - it.x, dy = BAG.y - it.y, d = Math.hypot(dx, dy) || 1, sp = 8 + rnd(); it.vx = dx / d * sp + (rnd() - 0.5) * 0.9; it.vy = dy / d * sp + (rnd() - 0.5) * 0.9; it.vz = (0.6 - it.z) * 0.5; it.th = c; it.tt = 0; snd('mh-thud', 'thud', 0.25); }
    function bank(it, c, why) { it.gone = true; it.by = null; it.th = null; S.banked++; earn(LOOT[it.kind].v * (why === 'NICE CATCH' ? 1.15 : 1), why === 'IN THE BAG' ? LOOT[it.kind].w : why, c); if (c) { c.s.carried++; } const b = who('bagman'); if (why === 'NICE CATCH' && b !== c) b.s.pts += 5000; if (bagM) { bagM.scale.setScalar(1.25 + Math.min(0.7, S.banked * 0.04)); } cash(BAG.x, BAG.y + 0.8, 0.6, 4, { g: 0.5, floor: 0 }); }

    // ---------- 7. THE MOON DIAMOND: the engineer cuts the glass, the hacker cracks three spinning rings, the rest keep the scale in the green; then the muscle lifts it ----------
    // a crook's buttons in this scene: one per job they hold (a small crew holds several), first two only
    function gemJobs(c) {
      const j = [];
      if (does(c, 'engineer') && S.cut < 1) j.push('cut');
      if (does(c, 'hacker') && S.ring < 3) j.push('click');
      if (does(c, 'muscle') && S.ready && !S.taken) j.push('grab');
      if (S.bal.includes(c) && !j.includes('grab') && !S.taken) j.push('stand');
      return j.slice(0, 2);
    }
    const JOBB = { cut: { label: 'CUT', sub: 'hold: heat in the green' }, click: { label: 'CLICK', sub: 'when the gap is at the top' }, grab: { label: 'GRAB IT!', sub: 'lift the diamond' }, stand: { label: 'STAND ON', sub: 'hold: keep the scale in the green' } };
    const ringGap = k => { let g = S.ang[k] - 0.35 - PI / 2; return Math.atan2(Math.sin(g), Math.cos(g)); };
    sc.diamond = {
      sets: ['dvault'],
      enter() {
        mood(0x0e1630, 0xc8d8ff, 0x2a3048, 1.5); lightAt(0, 1, -1, 10, 0xd8e8ff, 2.2, [-4, 12, 8]);
        const eng = who('engineer'), hk = who('hacker'); S.bal = C.filter(c => c !== eng && c !== hk);
        S.temp = 20; S.cut = 0; S.ring = 0; S.ang = [rnd() * 6, rnd() * 6, rnd() * 6]; S.spd = [1.1, -1.5, 2.0]; S.u = 0; S.out = 0; S.bank = 0; S.ready = false; S.taken = false; S.tk = 0;
        C.forEach(c => { if (c === eng) { c.x = -1.7; c.z = 0.9; c.face = Math.atan2(0 - c.x, -1 - c.z); } else if (c === hk) { c.x = 4.7; c.z = -1.5; c.face = Math.atan2(5.6 - c.x, -2.6 - c.z); } else { const p = PLATES[S.bal.indexOf(c)]; c.x = p.x; c.z = p.z; c.face = Math.atan2(-c.x, -1 - c.z); } c.k.sig = ''; });
        if (gem) { gem.position.set(0, 2.1, -1); gem.visible = true; } if (caseM) { caseM.visible = true; caseM.material.opacity = 0.22; caseM.position.y = 2.25; } rings.forEach((r, k) => { r.visible = true; r.rotation.z = S.ang[k]; });
        xtra(`<div class="dm"><div class="row"><i>GLASS</i><div class="bar"><b class="cut"></b></div></div><div class="row"><i>HEAT</i><div class="bar heat"><u></u><b class="tmp"></b></div></div><div class="row"><i>RINGS</i><div class="rg"><s></s><s></s><s></s></div></div></div>`);
        S.dm = { cut: el.xtra.querySelector('.cut'), tmp: el.xtra.querySelector('.tmp'), rg: [...el.xtra.querySelectorAll('.rg s')], heat: el.xtra.querySelector('.bar.heat') };
        aim(V(0, 6.4, 7.8), V(0, 1.2, -1.6), 3); CAM.wfov = 54;
        say(who('muscle').seat.name, 'Ninety carats. The pedestal weighs it. Nobody breathe on the scale.', 2.6);
      },
      pad(c) { const j = gemJobs(c); if (!j.length) return waitPad(S.taken ? 'GOT IT' : 'THE MOON DIAMOND', S.taken ? 'Run.' : 'Watch the big screen.'); return j.length === 1 ? one(JOBB[j[0]].label, JOBB[j[0]].sub) : { kind: 'stick', hint: '', buttons: j.map(k => JOBB[k]) }; },
      bot(c) {
        const j = gemJobs(c), out = { ...ZERO };
        j.forEach((k, i) => {
          let d = false, p = false;
          if (k === 'cut') { if (c.k.on && S.temp > 74 + (c.k.b ??= rnd() * 6)) c.k.on = false; else if (!c.k.on && S.temp < 56) c.k.on = true; d = !!c.k.on; }
          else if (k === 'click') p = Math.abs(ringGap(S.ring)) < 0.16 && rnd() < 0.5;
          else if (k === 'grab') p = (c.k.gw = (c.k.gw || 0) + 1 / 60) > 0.8;
          else if (k === 'stand') { const b = scaleBand(st); d = botBurn(c, (b[0] + b[1]) / 2, S.u); }
          out['d' + i] = d; out['p' + i] = p || (d && !c.k['h' + i]); c.k['h' + i] = d;
        });
        return out;
      },
      step(dt) {
        const eng = who('engineer'), hk = who('hacker'), mus = who('muscle');
        // whose button does what, this frame
        const press = (c, job) => { const j = gemJobs(c), i = j.indexOf(job); return i < 0 ? { d: false, p: false } : { d: c.I['d' + i], p: c.I['p' + i] }; };
        for (const c of C) { const sig = gemJobs(c).join(); if (sig !== c.k.sig) { c.k.sig = sig; pad(c); } }
        // the glass cutter: hold to heat; in the green it cuts; too hot and the glass cracks
        const cutting = S.cut < 1 && press(eng, 'cut').d;
        S.temp = clamp(S.temp + (cutting ? 38 : -26) * dt, 0, 110);
        if (cutting && S.temp >= 45 && S.temp <= 82) { S.cut = Math.min(1, S.cut + dt / (test ? 2 : 9)); if (Math.random() < 0.5) spray(-0.8, 2.2 + Math.sin(T * 7) * 0.7, -0.2, 1, [0xff6a5a, 0xffe0e0], { sp: 1.5, up: 1, s: 0.05, life: 0.4 }); if (S.cut >= 1) { earn(60000, 'GLASS CUT', eng); big('GLASS CUT', '', 1, 'gold'); snd('mh-glass', 'thud', 0.6); } }
        if (S.temp > 95) { S.temp = 55; eng.s.wrong++; addAlert(10); big('CRACK!', 'too hot', 1.2, 'red'); snd('mh-glass', 'thud', 0.8); flash(0.25); tag(eng, 'OOPS', 1.2); say('THE PEDESTAL', 'GLASS INTEGRITY: SAD.', 1.6); if (caseM) caseM.material.opacity = Math.min(0.55, caseM.material.opacity + 0.12); }
        if (beamL) { beamL.visible = cutting; if (cutting) { const ax = eng.x + Math.sin(eng.face) * 0.5, az = eng.z + Math.cos(eng.face) * 0.5, bx = -0.8, bz = -0.4, L = Math.hypot(bx - ax, bz - az); beamL.position.set((ax + bx) / 2, 1.2 + (2.2 - 1.2) / 2 + Math.sin(T * 7) * 0.3, (az + bz) / 2); beamL.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0); beamL.scale.set(L, 1, 1); } }
        // the rings: one spins at a time; the hacker clicks when its gap is at the top
        for (let k = 0; k < 3; k++) { if (k >= S.ring) S.ang[k] += S.spd[k] * (k === S.ring ? 1 + S.ring * 0.25 : 0.4) * dt; else S.ang[k] = lerp(S.ang[k], S.ang[k] - ringGap(k), Math.min(1, dt * 8)); if (rings[k]) rings[k].rotation.z = S.ang[k]; }
        if (S.ring < 3 && press(hk, 'click').p) { if (Math.abs(ringGap(S.ring)) < 0.27) { S.ring++; earn(40000, 'RING ' + S.ring, hk); beep(1320, 0.08, 0.06); tag(hk, 'CLICK', 0.8); if (S.ring === 3) big('RINGS OPEN', '', 1, 'gold'); } else { hk.s.wrong++; addAlert(3); tag(hk, 'BZZT', 0.8); beep(140, 0.2, 0.07, 'sawtooth'); } }
        // the scale: the share of the crew standing on their plates, against the band it wants
        const band = scaleBand(st); let on = 0;
        if (S.bal.length && !S.taken) { for (const c of S.bal) if (press(c, 'stand').d) on++; S.u = lerp(S.u, on / S.bal.length, 1 - Math.exp(-dt * 2)); const ok = inBand(S.u, band);
          if (ok) { S.out = 0; S.bank += dt * 9000; if (S.bank >= 18000) { S.bank -= 18000; share(18000, 'STEADY', S.bal); } }
          else { S.out += dt; if (S.out > 1.6) { S.out = 0; addAlert(3); beep(300, 0.15, 0.06, 'sawtooth'); say('THE PEDESTAL', pick(rnd, ['WEIGHT ANOMALY.', 'WHO IS STANDING ON ME.', 'I FEEL... LIGHTER? HEAVIER?']), 1.4); } }
          meter('THE SCALE', S.u, { zone: band, cls: ok ? '' : 'hot', val: ok ? 'STEADY' : 'WOBBLY' }); } else meter(null);
        // ready: the muscle lifts it
        if (!S.ready && S.cut >= 1 && S.ring >= 3) { S.ready = true; big('GRAB IT', mus.seat.name.toUpperCase(), 1.4, 'gold'); say(mus.seat.name, 'Nobody move. Except me.', 1.6); if (caseM) caseM.visible = false; }
        if (S.ready && !S.taken && press(mus, 'grab').p) { S.taken = true; S.tk = 0; diamond = true; earn(1200000, 'THE MOON DIAMOND', mus); big('THE MOON DIAMOND', 'NINETY CARATS', 2, 'gold'); snd('mh-win', 'ding', 0.8); flash(0.4, '#bfe8ff'); tag(mus, 'MINE', 2); padAll(); for (const r of rings) r.visible = false; }
        if (S.taken) { S.tk += dt; if (gem) { gem.position.lerp(V(mus.x, 2.3, mus.z), Math.min(1, dt * 5)); } if (S.tk > 1.4 && !S.alarm) { S.alarm = true; big('ALARM!', 'they flipped the big red switch', 1.6, 'red'); flash(0.4, '#ff2020'); snd('mh-sting', 'ding', 0.7); wrap(1.8); } }
        if (gem && !S.taken) gem.rotation.y += dt * 1.2;
        // the crew
        for (const c of C) { const sw = (c === eng && cutting) || (c === hk && press(hk, 'click').p); c.ch.st.move = c === mus && S.taken ? 'cheer' : S.bal.includes(c) && press(c, 'stand').d ? 'oneleg' : sw ? 'swing' : 'stand'; if (c === eng && cutting) c.ch.st.swingT = 0.3; place(c); }
        if (plateM) { plateM.count = S.bal.length; S.bal.forEach((c, k) => { const p = PLATES[k]; _o.position.set(p.x, 0.04, p.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); plateM.setMatrixAt(k, _o.matrix); plateM.setColorAt(k, _c.set(press(c, 'stand').d ? 0x3dff8a : 0x5a6068)); }); plateM.instanceMatrix.needsUpdate = true; if (plateM.instanceColor) plateM.instanceColor.needsUpdate = true; }
        const d = S.dm; if (d) { d.cut.style.transform = `scaleX(${S.cut.toFixed(3)})`; d.tmp.style.left = (S.temp / 110 * 100).toFixed(1) + '%'; d.heat.classList.toggle('hot', S.temp > 85); d.rg.forEach((e, k) => e.className = k < S.ring ? 'on' : k === S.ring ? 'now' : ''); }
      },
      timeUp() { if (!S.taken) { if (S.ready) { S.taken = true; diamond = true; earn(900000, 'THE MOON DIAMOND (SCUFFED)', who('muscle')); big('GOT IT', 'just', 1.4, 'gold'); } else { big('NO DIAMOND', 'out of time', 1.6, 'red'); say(who('muscle').seat.name, 'Leave it. The alarm is going. LEAVE IT.', 2); } } flash(0.3, '#ff2020'); wrap(1.6); },
      exit() { xtra(''); meter(null); if (beamL) beamL.visible = false; },
    };

    // ---------- 8. GRAVITY FLIP: security flips the casino's gravity. The crew lands on the ceiling (the camera flips too); drones come for them ----------
    const CEIL = 9.0;
    sc.flip = {
      sets: ['casino'],
      enter() {
        mood(0x1c0c1c, 0xffd0e0, 0x5a3048, 1.5); lightAt(0, 4, 0, 16, 0xffe0e8, 1.7, [-5, -10, 9]); stars(true, 0.8); EARTH.visible = true; EARTH.position.set(-9, 22, -30); EARTH.scale.setScalar(5); if (ceilingG) ceilingG.visible = true;
        C.forEach((c, k) => { c.x = -5.4 + (k + 0.5) * (10.8 / n); c.z = 3.6; c.y = CEIL; c.face = 0; c.stun = 0; });
        S.drones = []; S.popT = test ? 0.5 : 2.2; S.cd = { allin: 0, desk: 0 }; S.cover = 0; CAM.roll = PI;
        chips(0, 1, 0, 30, { g: -7, sp: 10, up: -2 }); cash(0, 1, 2, 16, { g: -5, sp: 8 });
        aim(V(0, 6.4, 15.5), V(0, 6.0, -3), 3); CAM.wfov = 54; xhairs(true, '$');
        big('GRAVITY FLIP', 'you are on the ceiling now', 1.8, 'red'); say('CASINO P.A.', 'ATTENTION GUESTS. PLEASE REMAIN CALM AND ON THE CEILING.', 2.6);
      },
      pad(c) {
        const b2 = does(c, 'roller') ? { label: 'ALL IN', sub: S.cd.allin > st ? 'counting chips…' : 'drones love chips' } : does(c, 'muscle') ? { label: 'FLIP TABLE', sub: S.cd.desk > st ? 'catching breath…' : 'cover for everyone' } : null;
        return stick('Aim your crosshair', { label: 'CHIP SHOT', sub: 'flick chips at drones' }, b2);
      },
      bot(c) {
        const aiming = S.drones.filter(p => p.st === 'aim');
        if (does(c, 'roller') && S.cd.allin <= st && S.drones.filter(p => p.st !== 'gone' && p.st !== 'dive').length >= 4) return { p1: true, d1: true };
        if (does(c, 'muscle') && S.cd.desk <= st && aiming.length >= 2 && S.cover <= 0) return { p1: true, d1: true };
        let best = null, bs = -1; for (const p of S.drones) { if (p.st !== 'aim' && p.st !== 'fly') continue; const s = (p.st === 'aim' ? 2 + p.t : 1) + (p.mark === c.i ? 1.5 : 0); if (s > bs) { bs = s; best = p; } }
        if (!best) return ZERO; best.mark ??= c.i;
        const q = toScreen(best.x, best.y, best.z), a = aimBot(c, q.x, q.y), ok = a.on && st >= (c.k.nextS ?? 0); if (ok) c.k.nextS = st + 0.25 + rnd() * 0.3;
        return { x: a.x, y: a.y, p0: ok };
      },
      step(dt) {
        const live = S.drones.filter(p => p.st === 'fly' || p.st === 'aim').length, cap = Math.min(14, 3 + Math.floor(alert / 25) + (n > 4 ? 1 : 0));
        S.popT -= dt;
        if (S.popT <= 0 && live < cap && st < S.len - 2.5) {
          const a = rnd() * PI * 2, tgt = C[(rnd() * n) | 0];
          S.drones.push({ x: Math.sin(a) * 12, y: 1.5 + rnd() * 2, z: -2 + Math.cos(a) * 6, tx: tgt.x + (rnd() - 0.5) * 1.6, ty: 6.0 + rnd() * 1.4, tz: tgt.z + 1.6 + rnd() * 1.5, st: 'fly', t: 0, ph: rnd() * 6 });
          S.popT = Math.max(0.45, 1.5 - alert / 100 * 0.7 - n * 0.06) + rnd() * 0.5;
        }
        for (const c of C) {
          moveX(c, dt); if (c.stun > 0) c.stun -= dt;
          if (c.I.p0 && c.stun <= 0 && st >= (c.k.cd || 0)) { c.k.cd = st + 0.2; fireX(c); chipShot(c); }
          if (does(c, 'roller') && c.I.p1 && S.cd.allin <= st) { S.cd.allin = st + (test ? 3 : 12); let k = 0; for (const p of S.drones) if (p.st === 'fly' || p.st === 'aim') { p.st = 'dive'; p.t = 0; p.by = c; k++; } earn(-50000, 'ALL IN'); chips(c.x, CEIL - 0.5, c.z, 30, { g: 7, sp: 8, up: -1 }); big('ALL IN', 'every drone wants those chips', 1.2, 'gold'); tag(c, 'ALL IN', 1.2); pad(c); say(c.seat.name, 'Go on. Fetch.', 1.4); }
          if (does(c, 'muscle') && c.I.p1 && S.cd.desk <= st) { S.cd.desk = st + (test ? 4 : 12); S.cover = 3; big('TABLE FLIPPED', 'cover for 3 zaps', 1, 'gold'); snd('mh-thud', 'thud', 0.8); CAM.shake = 0.4; tag(c, 'FLIP', 1); pad(c); }
          c.ch.st.move = c.stun > 0 ? 'panic' : c.k.cd > st ? 'swing' : 'stand'; if (c.k.cd > st) c.ch.st.swingT = 1 - (c.k.cd - st) / 0.2;
          c.ch.root.position.set(c.x, CEIL, c.z); c.ch.root.rotation.set(0, c.face, PI);
        }
        const eyes = [];
        for (const p of S.drones) {
          p.t += dt;
          if (p.st === 'fly') { const k = Math.min(1, dt * 1.6); p.x = lerp(p.x, p.tx, k); p.y = lerp(p.y, p.ty, k); p.z = lerp(p.z, p.tz, k); if (p.t > 1.6) { p.st = 'aim'; p.t = 0; } }
          else if (p.st === 'aim') {
            p.y = p.ty + Math.sin(T * 4 + p.ph) * 0.12; eyes.push({ x: p.x, y: p.y - 0.1, z: p.z + 0.62, c: 0, s: 0.6 + p.t * 0.3 });
            if (p.t > 2.0) {
              p.st = 'leave'; p.t = 0; snd('mh-zap', 'click', 0.5);
              if (S.cover > 0) { S.cover--; spray(p.x, CEIL - 0.4, p.z - 1, 5, [0x5a3a22, 0xffd23a], { sp: 3, up: -2, s: 0.08, g: -6 }); snd('mh-thud', 'thud', 0.4); }
              else { const tg = C.filter(c => c.stun <= 0); const c = tg.length ? tg.reduce((a, b) => Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b) : null; if (c) { c.stun = 1.2; c.s.zaps++; addAlert(2); earn(-20000, 'ZAPPED · DROPPED CHIPS'); tag(c, 'ZZZT', 1.2); ctx.vibrate(c.seat, 200); flash(0.2, '#ff4040'); chips(c.x, CEIL - 1, c.z, 8, { g: 6, up: -1 }); } }
            }
          }
          else if (p.st === 'leave') { p.y -= dt * 5; if (p.t > 1.2) p.st = 'gone'; }
          else if (p.st === 'dive') { p.y -= dt * 7; p.x *= 1 - dt; if (p.y < 1 && !p.boom) { p.boom = true; blast(p.x, 1, p.z, 1.6, 2); if (p.by) { earn(20000, 'DRONE PILE-UP', p.by); p.by.s.hits++; } } if (p.t > 1.4) p.st = 'gone'; }
          else if (p.st === 'shot') { p.y -= dt * 6; p.rr = (p.rr || 0) + dt * 10; if (p.t > 1) p.st = 'gone'; }
        }
        S.drones = S.drones.filter(p => p.st !== 'gone');
        drawPeople(dronesM, S.drones.map(p => ({ x: p.x, y: p.y, z: p.z, face: 0, tilt: p.st === 'dive' ? 0.8 : p.st === 'shot' ? p.rr : 0, roll: p.st === 'shot' ? p.rr * 0.7 : 0, sc: 0.9 })));
        drawFlash([...eyes, { x: AIRLOCK.x - 1, y: 3.6, z: -8.3, c: 0, ph: 0 }, { x: AIRLOCK.x + 1, y: 3.6, z: -8.3, c: 0, ph: PI }]);
        if (Math.sin(T * 3) > 0.97) flash(0.06, '#ff2020');
      },
      timeUp() { say(who('pilot').seat.name, 'The buggy! Everybody drop! Drop UP! Down! Whatever!', 2.2); big('TO THE BUGGY', '', 1.2, 'gold'); wrap(1.4); },
      exit() { xhairs(false); dronesM.count = 0; flashM.count = 0; CAM.roll = 0; if (ceilingG) ceilingG.visible = false; },
    };
    function chipShot(c) {
      const H = innerHeight; let best = null, bd = H * 0.085;
      for (const p of S.drones) { if (p.st !== 'aim' && p.st !== 'fly') continue; const q = toScreen(p.x, p.y, p.z), d = Math.hypot(q.x - c.hx, q.y - c.hy); if (d < bd) { bd = d; best = p; } }
      ctx.noise({ dur: 0.06, vol: 0.04, f: 3200 });
      if (best) { best.st = 'shot'; best.t = 0; c.s.hits++; earn(15000, 'DRONE DOWN', c); blast(best.x, best.y, best.z, 1.2, 2); chips(best.x, best.y, best.z, 6, { g: -6 }); tag(c, pick(rnd, ['DING', 'NICE', 'GOT ONE', 'BULLSEYE']), 0.8); snd('mh-metal', 'thud', 0.4); }
    }

    // ---------- 9. THE MOON BUGGY: drive across the dust to the pod bay. The pilot steers; the crew throws rocks at the security rovers ----------
    sc.buggy = {
      sets: ['surface', 'plain', 'buggy'],
      enter() {
        mood(0x000000, 0xdfe6ff, 0x30302c, 0.5); lightAt(0, 0, -6, 22, 0xffffff, 2.5, [-18, 22, 10]); stars(true, 1); EARTH.visible = true; EARTH.position.set(30, 70, -300); EARTH.scale.setScalar(30); helmets(true);
        const p = who('pilot'); S.seat = new Map(); let k = 1; for (const c of C) S.seat.set(c, c === p ? 0 : k++);
        S.vx = 0; S.sp = 21; S.rocks = []; S.ramps = []; S.rovers = []; S.rockT = 1; S.rampT = 5; S.roverT = 2; S.air = 0; S.vy = 0; S.by = 0; S.boost = 0; S.bcd = 0; S.bay = null; S.bayAt = S.len - 7;
        if (bayG) bayG.visible = false;
        aim(V(0, 9, 19), V(0, 1.2, -6), 3); CAM.wfov = 54; xhairs(true, '●');
        say(p.seat.name, 'Everybody in! Pod bay is over the hill! Throw rocks at anything with a siren!', 2.6);
      },
      pad(c) { if (does(c, 'pilot')) return stick('Steer ◀ ▶', { label: 'BOOST', sub: S.bcd > st ? 'charging…' : 'leave them in the dust' }); return stick('Aim your crosshair', { label: 'THROW ROCK', sub: 'at the rovers' }); },
      bot(c) {
        if (does(c, 'pilot')) {
          let best = S.vx, bd = -1; for (const lx of LANES) { let d = 99; for (const r of S.rocks) if (Math.abs(r.x - lx) < 2.3 && r.z < 3 && r.z > -45) d = Math.min(d, -r.z); let sc2 = d - Math.abs(lx - S.vx) * 0.6; for (const r of S.ramps) if (Math.abs(r.x - lx) < 1 && r.z < 0 && r.z > -40) sc2 += 6; if (S.bay && S.bay.gap === lx) sc2 += 80; if (sc2 > bd) { bd = sc2; best = lx; } }
          return { x: clamp((best - S.vx) * 0.9, -1, 1), y: 0, p0: S.bcd <= st && S.rovers.some(r => r.st === 'chase' && r.z < 7) };
        }
        let best = null, bs = 1e9; for (const r of S.rovers) { if (r.st !== 'chase') continue; const s = r.z + (r.mark === c.i ? -3 : 0); if (s < bs) { bs = s; best = r; } }
        if (!best) return ZERO; best.mark ??= c.i; const q = toScreen(best.x, 1.4, best.z), a = aimBot(c, q.x, q.y), ok = a.on && st >= (c.k.nextS ?? 0); if (ok) c.k.nextS = st + 0.3 + rnd() * 0.4;
        return { x: a.x, y: a.y, p0: ok };
      },
      step(dt) {
        const drv = who('pilot');
        S.vx = clamp(S.vx + drv.I.x * 7.5 * dt * (S.air > 0 ? 0.3 : 1), -4.2, 4.2);
        if (drv.I.p0 && S.bcd <= st) { S.bcd = st + (test ? 2 : 5); S.boost = 1.5; tag(drv, 'BOOST', 1); for (const r of S.rovers) if (r.st === 'chase') r.z += 7; snd('mh-engine', 'thud', 0.6); pad(drv); }
        S.boost = Math.max(0, S.boost - dt); const sp = S.sp * (S.boost > 0 ? 1.5 : 1), d = sp * dt;
        if (surfTex) surfTex.offset.y = (surfTex.offset.y + d / 10) % 1;
        // in the air (a ramp): float, then land
        if (S.air > 0 || S.by > 0) { S.vy -= MOON_G * dt; S.by += S.vy * dt; if (S.by <= 0) { S.by = 0; S.air = 0; S.vy = 0; puff(S.vx, 0.4, 0, 1.6, 1.2, 0, 0.5, 2); CAM.shake = 0.5; snd('mh-thud', 'thud', 0.5); } }
        // the road: rocks, ramps
        S.rockT -= dt; if (S.rockT <= 0 && st < S.bayAt - 2) { S.rockT = 0.9 + rnd() * 0.9; S.rocks.push({ x: pick(rnd, LANES) + (rnd() - 0.5) * 0.8, z: -150, s: 0.9 + rnd() * 0.8, r: rnd() * 6 }); }
        S.rampT -= dt; if (S.rampT <= 0 && st < S.bayAt - 3) { S.rampT = 5 + rnd() * 3; S.ramps.push({ x: pick(rnd, LANES), z: -150 }); }
        for (const r of S.rocks) { r.z += d; if (!r.hit && S.by < r.s * 1.4 && Math.abs(r.x - S.vx) < 1.4 + r.s * 0.6 && Math.abs(r.z) < 2.8 + r.s * 0.4) { r.hit = true; earn(-35000, 'HIT A ROCK'); drv.s.dents++; addAlert(1); tag(drv, 'BONK', 1.2); CAM.shake = 1; snd('mh-metal', 'thud', 0.8); spray(r.x, 1, -2, 14, [0x86847e, 0xc8ccd2, 0xf2c230], { sp: 5, up: 4, s: 0.14 }); if (S.by === 0) { S.vy = 2.2; S.by = 0.01; } } }
        for (const r of S.ramps) { r.z += d; if (!r.used && S.by === 0 && Math.abs(r.x - S.vx) < 1.7 && r.z > -0.5 && r.z < 2) { r.used = true; S.air = 1; S.vy = 5.4; S.by = 0.05; share(25000, 'AIR TIME', [drv]); big('AIR TIME', '', 0.9, 'gold'); for (const c of C) c.k.floatV = 1 + rnd() * 1.4; } }
        S.rocks = S.rocks.filter(r => r.z < 25); S.ramps = S.ramps.filter(r => r.z < 25);
        // security rovers chase from behind
        const cap = Math.min(8, 2 + Math.floor(alert / 30) + (n > 4 ? 1 : 0)); S.roverT -= dt;
        if (S.roverT <= 0 && S.rovers.filter(r => r.st === 'chase').length < cap && st < S.bayAt) { S.roverT = 1.8 + rnd() * 1.6; S.rovers.push({ x: pick(rnd, LANES), z: 34, st: 'chase', t: 0, ph: rnd() * 6 }); }
        for (const r of S.rovers) {
          r.t += dt;
          if (r.st === 'chase') { const tz = 5 + Math.sin(T * 0.9 + r.ph) * 2.5; r.z += (tz - r.z) * Math.min(1, dt * 0.8); r.x += (S.vx + Math.sin(T + r.ph) * 2 - r.x) * Math.min(1, dt * 0.7); if (r.z < 4.4 && Math.abs(r.x - S.vx) < 2.2 && (r.bump ?? 0) <= st && S.by < 0.5) { r.bump = st + 2.5; r.z += 8; earn(-30000, 'RAMMED'); addAlert(2); CAM.shake = 0.8; snd('mh-metal', 'thud', 0.7); const c = C[(rnd() * n) | 0]; tag(c, 'WHOA', 1); c.s.dents++; } }
          else { r.z += dt * 18; r.sp = (r.sp || 0) + dt * 9; }
        }
        S.rovers = S.rovers.filter(r => r.z < 60);
        // throws
        for (const c of C) {
          if (c === drv) continue; moveX(c, dt);
          if (c.I.p0 && st >= (c.k.cd || 0)) { c.k.cd = st + 0.3; fireX(c); const H = innerHeight; let best = null, bd = H * 0.1;
            for (const r of S.rovers) { if (r.st !== 'chase') continue; const q = toScreen(r.x, 1.4, r.z), dd = Math.hypot(q.x - c.hx, q.y - c.hy); if (dd < bd) { bd = dd; best = r; } }
            spray(S.vx + (rnd() - 0.5), 2.2 + S.by, 2.4, 2, 0x86847e, { sp: 2, up: 2, s: 0.2, life: 0.5, g: MOON_G });
            if (best) { best.st = 'spin'; c.s.hits++; earn(20000, 'ROVER DOWN', c); tag(c, pick(rnd, ['BONK', 'SPLAT', 'GOT HIM', 'MOON ROCKED']), 0.8); blast(best.x, 1.2, best.z, 1.6, 3); snd('mh-glass', 'thud', 0.5); }
          }
        }
        // the pod bay: a wall with one open door; line up with it
        if (!S.bay && st >= S.bayAt) { const gap = pick(rnd, LANES); S.bay = { gap, z: -130 }; if (bayG) { bayG.visible = true; bayG.position.set(gap, 0, -130); } big('POD BAY', `the door is on the ${gap < -1 ? 'LEFT' : gap > 1 ? 'RIGHT' : 'MIDDLE'}`, 2, 'gold'); say(drv.seat.name, 'There it is! Line it up!', 1.6); for (const r of S.rovers) if (r.st === 'chase') r.st = 'spin'; }
        if (S.bay) { const b = S.bay; b.z += d; if (bayG) bayG.position.z = b.z; if (!b.done && b.z > -2) { b.done = true; if (Math.abs(S.vx - b.gap) < 1.5) { share(80000, 'INTO THE BAY', C); big('IN!', '', 1.2, 'gold'); snd('mh-win', 'ding', 0.6); } else { earn(-40000, 'MISSED THE DOOR'); drv.s.dents++; blast(S.vx, 1.5, -2, 2.4, 6); snd('mh-boom', 'thud', 0.8); big('BONK', 'through the wall it is', 1.2, 'red'); } wrap(1.4); } }
        // draw: rocks, ramps, rovers (with light bars), the buggy and the crew
        if (rockM) { let k = 0; for (const r of S.rocks) { if (r.hit || k >= 30) continue; _o.position.set(r.x, r.s * 0.5, r.z); _o.rotation.set(r.r, r.r * 0.7, 0); _o.scale.setScalar(r.s); _o.updateMatrix(); rockM.setMatrixAt(k++, _o.matrix); } rockM.count = k; rockM.instanceMatrix.needsUpdate = true; k = 0; for (const r of S.ramps) { _o.position.set(r.x, 0, r.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); rampM.setMatrixAt(k++, _o.matrix); } rampM.count = k; rampM.instanceMatrix.needsUpdate = true; }
        drawPeople(roversM, S.rovers.map(r => ({ x: r.x, z: r.z, face: PI, roll: r.st === 'spin' ? r.sp : 0, y: r.st === 'spin' ? Math.min(2, r.t * 2) : 0 })));
        drawFlash(S.rovers.filter(r => r.st === 'chase').flatMap((r, i) => [{ x: r.x - 0.35, y: 1.85, z: r.z - 0.3, c: 0, ph: i }, { x: r.x + 0.35, y: 1.85, z: r.z - 0.3, c: 1, ph: i }]));
        BG.root.position.set(S.vx, S.by + Math.abs(Math.sin(T * 9)) * 0.06 * (S.by ? 0 : 1), 0); BG.root.rotation.set(S.by > 0 ? -S.vy * 0.03 : 0, -drv.I.x * 0.1, Math.sin(T * 7) * 0.02); BG.root.updateMatrixWorld(true);
        for (const c of C) { const s = BG.seat(S.seat.get(c)), up = S.by > 0 ? Math.min(1.2, S.by * 0.35 * (c.k.floatV || 1)) : 0; seatOn(c, BG.root, { x: s.x, y: 1.35 + up, z: s.z, a: c === drv ? PI : 0, sc: 0.8 }, c === drv ? 'drive' : S.by > 0 ? 'tumble' : c.k.cd > st ? 'swing' : 'sit'); if (c.k.cd > st) c.ch.st.swingT = 1 - (c.k.cd - st) / 0.3; c.ch.st.steer = c === drv ? drv.I.x : 0; }
        if (Math.random() < 0.45) puff(S.vx + (Math.random() - 0.5) * 2.2, 0.3, 2.6, 0.45, 0.8, (Math.random() - 0.5) * 2, 0.5, 5);
        aim(V(S.vx * 0.5, 8.5 + S.by * 0.5 + CAM.shake * 0.5, 18), V(S.vx * 0.7, 1.2 + S.by * 0.4, -6), 3);
      },
      timeUp() { if (!S.bay || !S.bay.done) { share(40000, 'MADE IT', C); say(who('pilot').seat.name, 'Pod bay! Everybody out! Pick a pod!', 2); } wrap(1.4); },
      exit() { xhairs(false); roversM.count = 0; flashM.count = 0; if (rockM) { rockM.count = 0; rampM.count = 0; } if (bayG) bayG.visible = false; },
    };

    // ---------- 10. ESCAPE PODS: one pod each, flying home through rocks, net mines and a cloud of money that fell out of the bag ----------
    const PODB = { x: 8, y: 4.2 };
    function podDraw(list) { // list: [{c, x, y, z, rx, rz, ry}] → pods, their glass tops, their crooks
      let k = 0; for (const p of list) {
        _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); _o.scale.setScalar(p.s || 1); _o.updateMatrix(); podM.setMatrixAt(k, _o.matrix); podGlass.setMatrixAt(k, _o.matrix); podM.setColorAt(k, _c.set(p.c.col).lerp(new THREE.Color(0xffffff), 0.35));
        const c = p.c; c.ch.root.position.set(p.x, p.y - 0.12 * (p.s || 1), p.z); c.ch.root.rotation.set(p.rx || 0, (p.ry || 0) + (p.face ?? PI), p.rz || 0); c.ch.root.scale.setScalar(0.42 * (p.s || 1)); c.ch.st.move = p.move || 'drive'; k++;
      }
      podM.count = podGlass.count = k; podM.instanceMatrix.needsUpdate = true; podGlass.instanceMatrix.needsUpdate = true; if (podM.instanceColor) podM.instanceColor.needsUpdate = true;
    }
    sc.pods = {
      sets: ['space'],
      enter() {
        mood(0x000005, 0xdfe6ff, 0x202030, 0.6); lightAt(0, 0, -10, 20, 0xffffff, 2.3, [-14, 12, 10]); stars(true, 1); EARTH.visible = true; EARTH.position.set(0, -24, -520); EARTH.scale.setScalar(40); EARTH.rotation.y = 0.3;
        C.forEach((c, k) => { c.x = -5 + (k + 0.5) * (10 / n); c.y = (k % 2 ? 1 : -1) * 1.2; c.vx = 0; c.vy = 0; c.k.spin = 0; c.k.dash = 0; c.k.dcd = 0; c.k.net = 0; c.hideTag = false; });
        S.ast = []; S.loot = []; S.mines = []; S.astT = 0.6; S.lootT = 1.5; S.mineT = 6; S.sp = 36;
        aim(V(0, 6.5, 15), V(0, -0.5, -12), 3); CAM.wfov = 60;
        big('ESCAPE PODS', 'the bag tore. grab the cash.', 1.8, 'gold'); say(who('bagman').seat.name, 'The bag tore! The bag TORE! The money is in SPACE!', 2.4);
      },
      pad(c) { return stick('Fly your pod', { label: 'BOOST', sub: c.k.dcd > st ? 'charging…' : 'a quick dash' }); },
      bot(c) {
        let ax = 0, ay = 0, dash = false;
        for (const a of S.ast) { if (a.z < -45 || a.z > 2) continue; const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d < a.s + 2.2) { ax += Math.sign(dx || 1) * 1.6; ay += Math.sign(dy || 1) * 0.8; if (a.z > -12 && d < a.s + 1) dash = true; } }
        for (const m of S.mines) { if (m.z < -40 || m.z > 2) continue; const dx = c.x - m.x, dy = c.y - m.y; if (Math.hypot(dx, dy) < 2.4) { ax += Math.sign(dx || 1) * 1.5; ay += Math.sign(dy || 1); } }
        if (!ax && !ay) { let best = null, bd = 1e9; for (const l of S.loot) { if (l.got || l.z < -60 || l.z > 0) continue; const d = Math.hypot(l.x - c.x, l.y - c.y) - l.z * 0.05; if (d < bd) { bd = d; best = l; } } if (best) { ax = (best.x - c.x) * 0.5; ay = (best.y - c.y) * 0.5; } }
        return { x: clamp(ax, -1, 1), y: clamp(ay, -1, 1), p0: dash && c.k.dcd <= st };
      },
      step(dt) {
        const d = S.sp * dt; EARTH.scale.setScalar(40 + st / S.len * 140); EARTH.rotation.y += dt * 0.02;
        S.astT -= dt; if (S.astT <= 0 && st < S.len - 3) { S.astT = Math.max(0.22, 0.6 - n * 0.03) + rnd() * 0.4; const tgt = C[(rnd() * n) | 0]; S.ast.push({ x: clamp(tgt.x + (rnd() - 0.5) * 6, -PODB.x - 2, PODB.x + 2), y: clamp(tgt.y + (rnd() - 0.5) * 5, -PODB.y - 1, PODB.y + 1), z: -180, s: 0.8 + rnd() * 1.6, r: rnd() * 6, w: (rnd() - 0.5) * 2 }); }
        S.lootT -= dt; if (S.lootT <= 0 && st < S.len - 3) { S.lootT = 1.4 + rnd() * 1.2; const x0 = (rnd() - 0.5) * PODB.x * 1.6, y0 = (rnd() - 0.5) * PODB.y * 1.4; for (let k = 0; k < 3 + ((rnd() * 3) | 0); k++) S.loot.push({ x: x0 + (rnd() - 0.5) * 3, y: y0 + (rnd() - 0.5) * 2, z: -180 - k * 4, r: rnd() * 6 }); }
        S.mineT -= dt; if (S.mineT <= 0 && st < S.len - 4) { S.mineT = 4 + rnd() * 3 - Math.min(2, alert / 40); S.mines.push({ x: (rnd() - 0.5) * PODB.x * 1.8, y: (rnd() - 0.5) * PODB.y * 1.6, z: -180 }); }
        for (const a of S.ast) { a.z += d; a.r += a.w * dt; } for (const l of S.loot) { l.z += d; l.r += dt * 2; } for (const m of S.mines) m.z += d;
        for (const c of C) {
          if (c.k.spin > 0) c.k.spin -= dt; if (c.k.net > 0) c.k.net -= dt;
          const ctl = c.k.spin > 0 || c.k.net > 0 ? 0 : 1;
          c.vx += c.I.x * 15 * dt * ctl; c.vy += c.I.y * 15 * dt * ctl; c.vx *= 1 - 2.6 * dt; c.vy *= 1 - 2.6 * dt;
          if (c.I.p0 && c.k.dcd <= st && ctl) { c.k.dcd = st + 2.4; c.k.dash = 0.55; const m = Math.hypot(c.I.x, c.I.y) || 1; c.vx += (c.I.x / m || 0) * 11; c.vy += (c.I.y / m) * 11; tag(c, 'WHOOSH', 0.6); pad(c); }
          c.k.dash = Math.max(0, c.k.dash - dt);
          c.x = clamp(c.x + c.vx * dt, -PODB.x, PODB.x); c.y = clamp(c.y + c.vy * dt, -PODB.y, PODB.y);
          for (const a of S.ast) if (!a.hit && c.k.dash <= 0 && c.k.spin <= 0 && Math.abs(a.z) < a.s + 0.9 && Math.hypot(a.x - c.x, a.y - c.y) < a.s + 0.85) { a.hit = true; c.k.spin = 1.0; c.s.dents++; earn(-25000, 'DENT', c); tag(c, 'DENT', 1); ctx.vibrate(c.seat, 180); cash(c.x, c.y, 0.5, 8, { g: 0, sp: 6, up: 2 }); spray(a.x, a.y, a.z, 8, 0x8a8580, { sp: 6, up: 3, g: 0, s: 0.2 }); snd('mh-metal', 'thud', 0.6); c.vx += (c.x - a.x) * 4; c.vy += (c.y - a.y) * 4; }
          for (const l of S.loot) if (!l.got && Math.abs(l.z) < 1.4 && Math.hypot(l.x - c.x, l.y - c.y) < 1.5) { l.got = true; earn(30000, 'GRABBED CASH', c); c.s.carried++; tag(c, '+$30K', 0.7); }
          for (const m of S.mines) if (!m.hit && c.k.dash <= 0 && Math.abs(m.z) < 1.4 && Math.hypot(m.x - c.x, m.y - c.y) < 1.4) { m.hit = true; c.k.net = 1.6; c.s.zaps++; addAlert(2); tag(c, 'NETTED', 1.4); ctx.vibrate(c.seat, 250); flash(0.15, '#ff4040'); snd('mh-zap', 'click', 0.5); }
        }
        S.ast = S.ast.filter(a => a.z < 20); S.loot = S.loot.filter(l => l.z < 20 && !l.got); S.mines = S.mines.filter(m => m.z < 20);
        podDraw(C.map((c, k) => ({ c, x: c.x, y: c.y, z: -k * 0.2, rx: c.vy * 0.05 + (c.k.net > 0 ? Math.sin(T * 20) * 0.1 : 0), rz: -c.vx * 0.07 + (c.k.spin > 0 ? c.k.spin * 12 : 0), move: c.k.spin > 0 || c.k.net > 0 ? 'panic' : 'drive' })));
        { let k = 0; for (const c of C) { _o.position.set(c.x, c.y - 0.1, 1.15 - c.i * 0.2); _o.rotation.set(-PI / 2, 0, 0); const L = c.k.dash > 0 ? 3.2 : 0.9 + Math.hypot(c.vx, c.vy) * 0.1; _o.scale.set(0.42, L * (0.85 + Math.random() * 0.3), 0.42); _o.updateMatrix(); glowM.setMatrixAt(k++, _o.matrix); } glowM.count = k; glowM.instanceMatrix.needsUpdate = true; glowM.material.color.set(0x6ac8ff); }
        if (astM) {
          let k = 0; for (const a of S.ast) { if (a.hit || k >= 46) continue; _o.position.set(a.x, a.y, a.z); _o.rotation.set(a.r, a.r * 0.6, 0); _o.scale.setScalar(a.s); _o.updateMatrix(); astM.setMatrixAt(k++, _o.matrix); } astM.count = k; astM.instanceMatrix.needsUpdate = true;
          k = 0; for (const l of S.loot) { if (k >= 30) break; _o.position.set(l.x, l.y, l.z); _o.rotation.set(l.r, l.r * 0.5, 0.3); _o.scale.setScalar(1.2); _o.updateMatrix(); brickM.setMatrixAt(k++, _o.matrix); } brickM.count = k; brickM.instanceMatrix.needsUpdate = true;
          k = 0; for (const m of S.mines) { if (m.hit || k >= 8) continue; _o.position.set(m.x, m.y, m.z); _o.rotation.set(T, T * 0.7, 0); _o.scale.setScalar(1); _o.updateMatrix(); mineM.setMatrixAt(k++, _o.matrix); } mineM.count = k; mineM.instanceMatrix.needsUpdate = true; mineM.material.emissiveIntensity = 0.5 + Math.sin(T * 10) * 0.4;
        }
        const mx = C.reduce((a, c) => a + c.x, 0) / n, my = C.reduce((a, c) => a + c.y, 0) / n;
        aim(V(mx * 0.4, my * 0.4 + 6.5, 15), V(mx * 0.5, my * 0.5 - 0.5, -12), 3);
      },
      timeUp() { big('EARTH!', 'here comes the hot part', 1.4, 'gold'); say(who('pilot').seat.name, 'Shields down! Down is the way we are going!', 2); wrap(1.4); },
      exit() { podM.count = podGlass.count = glowM.count = 0; if (astM) { astM.count = brickM.count = mineM.count = 0; } glowM.material.color.set(0xff8a2a); for (const c of C) c.ch.root.scale.setScalar(1); },
    };

    // ---------- 11. RE-ENTRY: the pods drop through the fire. Tilt to keep the shield in the green, then pull the chute in time ----------
    const SHIELD = 0.32, turb = (c, t) => Math.sin(t * 1.7 + c.i * 1.9) * 0.85 + Math.sin(t * 3.3 + c.i * 0.7) * 0.45 + Math.sin(t * 0.6 + c.i) * 0.4;
    sc.reentry = {
      sets: ['sky'],
      enter() {
        mood(0x2a0a04, 0xffc8a0, 0x401008, 1.1); lightAt(0, 0, 0, 14, 0xffb080, 2.2, [-6, 10, 12]); stars(true, 0.3);
        C.forEach((c, k) => { c.x = -7 + (k + 0.5) * (14 / n); c.y = (k % 2 ? 0.8 : -0.8); c.k.a = (rnd() - 0.5) * 0.4; c.k.heat = 10; c.k.pull = -1; c.k.res = ''; c.k.hs = 0; });
        S.ph = 'heat'; S.alt = 1; S.chAt = S.len * 0.52; S.clouds = Array.from({ length: 30 }, () => ({ x: (rnd() - 0.5) * 40, y: -30 + rnd() * 60, z: -8 - rnd() * 20, s: 1.5 + rnd() * 3 })); S.land = 0; S.fall = 0;
        aim(V(0, 1.5, 19), V(0, 0, 0), 3); CAM.wfov = 52;
        big('RE-ENTRY', 'keep the shield in the green', 1.6, 'red'); say(who('engineer').seat.name, 'Keep the flat side down! The flat side! DOWN!', 2.4);
      },
      pad(c) {
        if (S.ph === 'heat') return stick('Tilt ◀ ▶ keep the shield in the green', { label: 'SCREAM', sub: 'it does nothing. it helps' });
        if (S.ph === 'chute' && c.k.pull < 0) return one('PULL CHUTE', 'when the needle hits the green');
        return waitPad(c.k.res ? c.k.res.toUpperCase() : 'SPLASHDOWN', 'Watch the big screen.');
      },
      bot(c) {
        if (S.ph === 'heat') { const want = -(c.k.a * 2.2 + turb(c, T) * 0.55); return { x: clamp(want + Math.sin(T * 2 + c.i) * 0.25, -1, 1), p0: rnd() < 0.005 }; }
        if (S.ph === 'chute' && c.k.pull < 0) { const aimAt = (CHUTE[0] + CHUTE[1]) / 2 + ((c.k.err ??= (rnd() - 0.5) * 0.3)); return { p0: S.alt < aimAt }; }
        return ZERO;
      },
      step(dt) {
        let worst = 0;
        if (S.ph === 'heat') {
          for (const c of C) {
            c.k.a = clamp(c.k.a + (c.I.x * 1.7 + turb(c, T)) * dt, -1.3, 1.3);
            const out = Math.abs(c.k.a) > SHIELD; c.k.heat = clamp(c.k.heat + (out ? (Math.abs(c.k.a) - SHIELD) * 130 + 10 : -14) * dt, 0, 100);
            if (c.k.heat >= 100) { c.k.heat = 55; c.s.burnt++; earn(-40000, 'MONEY ON FIRE', c); tag(c, 'TOASTY', 1.4); ctx.vibrate(c.seat, 250); spray(c.x, c.y + 0.5, 0.8, 10, [0xff6a2b, 0x57d26b, 0xffd23a], { sp: 4, up: 3, g: -4, s: 0.14, flat: true }); snd('mh-boom', 'thud', 0.4); }
            if (!out) { c.k.hs += dt; if (c.k.hs >= 3) { c.k.hs -= 3; earn(10000, 'STEADY SHIELD', c); } }
            if (c.I.p0) { tag(c, 'AAAAAH', 0.8); }
            worst = Math.max(worst, c.k.heat);
          }
          if (st >= S.chAt) { S.ph = 'chute'; S.ct = 0; padAll(); big('PULL THE CHUTE', 'when the needle hits the green', 1.6, 'gold'); mood(0x5aa8e8, 0xffffff, 0x406080, 1.1); lightAt(0, 0, 0, 14, 0xfff4e0, 2.2, [-6, 12, 10]); STARS.visible = false; }
          meter('HOTTEST SHIELD', worst / 100, { cls: worst > 70 ? 'hot' : '', val: `${Math.round(worst)}°` });
        } else if (S.ph === 'chute') {
          S.ct += dt; const dur = Math.max(2.5, S.len - S.chAt - 2.6); S.alt = Math.max(0, 1 - S.ct / dur);
          for (const c of C) { c.k.a = lerp(c.k.a, 0, Math.min(1, dt * 2)); if (c.k.pull < 0 && c.I.p0) pullChute(c); if (c.k.pull < 0 && S.alt <= 0) pullChute(c); }
          meter('ALTITUDE', S.alt, { zone: CHUTE, val: `${Math.round(S.alt * 3000)} M`, cls: S.alt < CHUTE[0] ? 'hot' : '' });
          if (C.every(c => c.k.pull >= 0)) S.ct += dt * 3; // everyone's chute is out: drift down faster to the pool
          if (S.alt <= 0) { S.ph = 'land'; S.lt = 0; padAll(); flash(0.5, '#bfe8ff'); for (const c of C) spray(c.x, -3, 0.5, 14, [0x9ad0ff, 0xffffff, 0x2ab8e8], { sp: 6, up: 6, s: 0.12, life: 1.2 }); snd('mh-splash', 'thud', 0.8); big('SPLASHDOWN', '', 1.4, 'gold'); wrap(2.2); }
        }
        // draw: pods tilted, plasma round the shields (or parachutes), clouds rushing up, the background glow
        const fire = S.ph === 'heat', chute = S.ph !== 'heat';
        const list = C.map(c => { const op = c.k.pull >= 0 && chute; return { c, x: c.x, y: c.y + Math.sin(T * 6 + c.i) * (fire ? 0.08 : 0.03) + (S.ph === 'land' ? -S.lt * 3 : 0), z: 0, rz: c.k.a, rx: 0, ry: 0, face: 0, s: 1.25, move: fire && Math.abs(c.k.a) > SHIELD ? 'panic' : c.I.p0 && fire ? 'cheer' : 'drive', op }; });
        if (S.ph === 'land') S.lt += dt;
        podDraw(list);
        { let k = 0; for (const p of list) { if (!fire) break; _o.position.set(p.x, p.y - 1.1, 0); _o.rotation.set(PI, 0, p.rz); const h = 1.6 + p.c.k.heat * 0.03; _o.scale.set(1.6 + Math.abs(p.rz) * 0.8, h * (0.85 + Math.random() * 0.3), 1.6); _o.updateMatrix(); glowM.setMatrixAt(k++, _o.matrix); } glowM.count = k; glowM.instanceMatrix.needsUpdate = true; }
        { let k = 0; for (const p of list) { if (!p.op) continue; _o.position.set(p.x, p.y + 3.3, 0); _o.rotation.set(0, T * 0.3, Math.sin(T * 1.5 + p.c.i) * 0.08); _o.scale.setScalar(Math.min(1, (S.ct - p.c.k.pullT) * 3 + 0.2)); _o.updateMatrix(); chuteM.setMatrixAt(k, _o.matrix); chuteM.setColorAt(k, _c.set(p.c.col)); k++; } chuteM.count = k; chuteM.instanceMatrix.needsUpdate = true; if (chuteM.instanceColor) chuteM.instanceColor.needsUpdate = true; }
        drawFlash(fire ? list.map(p => ({ x: p.x, y: p.y + 1.55 * 1.25, z: 0.3, c: Math.abs(p.rz) <= SHIELD ? 3 : 0, on: true, s: 0.7 })) : []);
        if (cloudM) { const vy = fire ? 40 : 14; let k = 0; for (const cl of S.clouds) { cl.y += vy * dt; if (cl.y > 30) { cl.y -= 60; cl.x = (rnd() - 0.5) * 40; } _o.position.set(cl.x, cl.y, cl.z); _o.rotation.set(0, cl.x, 0); _o.scale.set(cl.s * 1.6, cl.s * (fire ? 2.4 : 0.8), cl.s); _o.updateMatrix(); cloudM.setMatrixAt(k++, _o.matrix); } cloudM.count = k; cloudM.instanceMatrix.needsUpdate = true; cloudM.material.color.set(fire ? 0xff8a4a : 0xf4f8ff); cloudM.material.emissive.set(fire ? 0x802000 : 0x4a5068); }
        if (fire) { const p = 0.5 + Math.sin(T * 9) * 0.5; scene.background.setRGB(0.16 + p * 0.06, 0.04 + p * 0.02, 0.01); CAM.shake = Math.max(CAM.shake, 0.25); }
        aim(V(0, 1.5, 19), V(0, 0, 0), 3);
      },
      timeUp() { if (S.ph !== 'land') { for (const c of C) if (c.k.pull < 0) { S.alt = 0; pullChute(c); } S.ph = 'land'; S.lt = 0; } wrap(1.6); },
      exit() { meter(null); podM.count = podGlass.count = glowM.count = chuteM.count = 0; flashM.count = 0; if (cloudM) cloudM.count = 0; for (const c of C) c.ch.root.scale.setScalar(1); },
    };
    function pullChute(c) {
      const g = chuteGrade(S.alt); c.k.pull = S.alt; c.k.pullT = S.ct; c.k.res = g; pad(c);
      if (g === 'perfect') { earn(60000, 'BULLSEYE: THE POOL', c); tag(c, 'BULLSEYE', 1.4); }
      else if (g === 'bit early') { earn(20000, 'NEXT DOOR\'S POOL', c); tag(c, 'CLOSE', 1.2); }
      else if (g === 'early') { earn(-30000, 'DRIFTED TO OHIO', c); tag(c, 'OHIO', 1.4); c.s.wrong++; }
      else if (g === 'late') { earn(-10000, 'HARD SPLASH', c); tag(c, 'SPLASH', 1.2); }
      else { earn(-50000, 'SPLAT', c); c.s.splat = 1; tag(c, 'SPLAT', 1.6); ctx.vibrate(c.seat, 300); }
      snd('mh-door', 'click', 0.3);
    }

    // ---------- 12. THE SPLIT: the backyard, pods steaming in the pool. Count the money, find the rat, read about yourselves in the paper ----------
    let rat = [];
    sc.split = {
      sets: ['yard', 'rocket'],
      enter() {
        mood(0x0a1024, 0xffe2b0, 0x1a2a1a, 0.75); lightAt(0, 0, 0, 12, 0xffd9a0, 2.2, [1.5, 10, 3]); MOON.visible = true; MOON.position.set(-30, 46, -120); MOON.scale.setScalar(9); stars(true, 0.7);
        RK.root.position.set(PADXZ.x, 0.3, PADXZ.z); RK.booster.visible = false; RK.legs.visible = true; RK.root.rotation.set(0.5, 0.4, 0.3); RK.root.position.y = -1.2; // the launch pad's rocket is a wreck now (it came back... somehow)
        const k = clamp(Math.round(Math.max(0, take) / 50000), 0, 90); for (let i = 0; i < k; i++) { _o.position.set(-1.2 + (i % 8) * 0.34, 1.07 + Math.floor(i / 32) * 0.13, -0.6 + (Math.floor(i / 8) % 4) * 0.36); _o.rotation.set(0, (i * 0.7) % 0.3, 0); _o.scale.setScalar(1); _o.updateMatrix(); cashPile.setMatrixAt(i, _o.matrix); } cashPile.count = k; cashPile.instanceMatrix.needsUpdate = true;
        C.forEach((c, k2) => { const a = PI / 2 + (k2 + 0.5) / n * PI * 2; c.x = Math.cos(a) * 2.7; c.z = Math.sin(a) * 2.0 + 0.2; c.face = Math.atan2(-c.x, -c.z); c.vote = null; });
        S.ph = 'count'; S.pt = 0; S.len = 999; S.pods = C.map((c, k2) => ({ x: POOL.x - POOL.w / 2 + 0.9 + (k2 % 4) * 1.5, z: POOL.z - 1 + (k2 >> 2) * 1.8, r: rnd() * 6 }));
        aim(V(-1.5, 7, 10), V(-2, 0.8, 0), 2); CAM.wfov = 46;
        say('', `Back in the backyard. ${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n]} pod${n === 1 ? '' : 's'} in the pool. Everybody empties their space suits.`, 2.6);
        if (diamond) { const m = who('muscle'); if (gem) { const g2 = new THREE.Mesh(gem.geometry, gem.material); g2.scale.setScalar(0.7); g2.position.set(0, -0.3, 0.12); m.ch.hold(g2); } tag(m, 'THE DIAMOND', 4); }
      },
      pad(c) {
        if (S.ph === 'rat' && n > 1) return { kind: 'pick', title: 'WHO TALKED?', body: 'Moon security knew too much. Somebody is a rat. Point at them.', cols: 2, sel: c.vote ? 'v' + c.vote.i : undefined, options: C.filter(o => o !== c).map(o => ({ id: 'v' + o.i, label: o.seat.name, color: o.col })) };
        return waitPad(S.ph === 'paper' ? 'READ ALL ABOUT IT' : 'THE SPLIT', 'Watch the big screen.');
      },
      onPick(c, id) { if (S.ph !== 'rat' || id[0] !== 'v') return; const o = C[+id.slice(1)]; if (!o || o === c) return; c.vote = o; ctx.sfx('click', 0.6); paintVotes(); },
      bot(c) { if (S.ph === 'rat' && !c.vote && S.pt > 1 + c.i * 0.4) { const others = C.filter(o => o !== c); this.onPick(c, 'v' + pick(rnd, others).i); } return ZERO; },
      step(dt) {
        S.pt += dt; const once = k => !S[k] && (S[k] = 1);
        if (S.ph === 'count') {
          const u = clamp(S.pt / (test ? 1 : 4.5), 0, 1); big(money(take * u), `TARGET ${money(target(n))}`, 0.3, take >= target(n) ? 'gold' : '');
          if (S.pt > (test ? 1.5 : 6)) { S.ph = n > 1 ? 'rat' : 'paper'; S.pt = 0; padAll(); if (n > 1) { say('', 'One problem. Moon security knew EVERYTHING. Somebody talked.', 3); big('WHO TALKED?', 'vote on your phone', 1.8, 'red'); paintVotes(); } }
        } else if (S.ph === 'rat') {
          if ((C.every(c => c.vote || (!c.seat.bot && !c.seat.on)) && S.pt > 2) || S.pt > (test ? 5 : 15)) {
            rat = voted(C.filter(c => c.vote).map(c => c.vote.s.id)); const r = C.filter(c => rat.includes(c.s.id)); xtra('');
            if (r.length) { big(r.map(c => c.seat.name).join(' & '), ctx.drinksOn ? 'THE RAT · DRINK' : 'THE RAT', 2.6, 'red'); r.forEach(c => tag(c, 'RAT', 4)); say(r[0].seat.name, pick(rnd, ['I posted ONE photo. From the moon. Who wouldn\'t?', 'I told the valet. He seemed nice.', 'Mission control is my mom. She asked.']), 2.6); } else say('', 'Nobody voted. Trust is beautiful.', 2);
            S.ph = 'reveal'; S.pt = 0; padAll();
          }
        } else if (S.ph === 'reveal') { if (S.pt > (test ? 1 : 3.4)) { S.ph = 'paper'; S.pt = 0; padAll(); } }
        else if (S.ph === 'paper') { if (once('np')) { showPaper(); tagsOn = false; } if (S.pt > (test ? 1.5 : 7)) wrap(0); }
        for (const c of C) { c.ch.st.move = S.ph === 'reveal' && rat.includes(c.s.id) ? (ctx.drinksOn ? 'drink' : 'sulk') : S.ph === 'count' && take >= target(n) ? 'cheer' : S.ph === 'rat' && c.vote ? 'dance' : 'stand'; place(c); }
        // the pods bob in the pool, still steaming
        let k = 0; for (const p of S.pods) { _o.position.set(p.x, 0.25 + Math.sin(T * 1.5 + p.r) * 0.06, p.z); _o.rotation.set(Math.sin(T + p.r) * 0.1, p.r, 0.12); _o.scale.setScalar(0.7); _o.updateMatrix(); podM.setMatrixAt(k, _o.matrix); podGlass.setMatrixAt(k, _o.matrix); podM.setColorAt(k, _c.set(C[k].col).lerp(new THREE.Color(0xffffff), 0.35)); k++; if (Math.random() < 0.05) puff(p.x, 0.8, p.z, 0.3, 1.6, 0, 0.8, 0); }
        podM.count = podGlass.count = k; podM.instanceMatrix.needsUpdate = true; podGlass.instanceMatrix.needsUpdate = true; if (podM.instanceColor) podM.instanceColor.needsUpdate = true;
      },
      exit() { xtra(''); podM.count = podGlass.count = 0; },
    };
    function paintVotes() { xtra(`<div class="names"><h4>WHO TALKED?</h4>${C.filter(c => c.vote).map(c => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>☞ ${esc(c.vote.seat.name)}</p>`).join('')}</div>`); }
    function showPaper() {
      const h = headline(take, n, diamond), mvp = topEarner();
      el.fin.innerHTML = `<div class="np"><div class="mast">THE DAILY ORBIT</div><div class="dl">LATE EDITION · ONE DOLLAR (STOLEN) · PRINTED ON EARTH</div><h1>${esc(h.big)}</h1><h3>${esc(crewName)} GET ${esc(money(take))}${diamond ? ' AND THE MOON DIAMOND' : ''}</h3><p>${esc(h.sub)}</p>
        <div class="row"><span>THE TAKE<b>${esc(money(take))}</b></span><span>TARGET<b>${esc(money(target(n)))}</b></span>${mvp ? `<span>MISSION BOSS<b>${esc(mvp.seat.name)}</b></span>` : ''}</div><div class="cast">${C.map(c => `${esc(c.seat.name)} (${esc(c.R.short)})`).join(' · ')}</div></div>`;
      el.fin.classList.add('on'); snd(h.win ? 'mh-win' : 'mh-sting', 'ding', 0.7);
    }
    const topEarner = () => { let b = null; for (const c of C) if (c.s.pts > 0 && (!b || c.s.pts > b.s.pts)) b = c; return b; };

    // ================= the end: the headline and the drinks =================
    function finish() {
      const h = headline(take, n, diamond), rows = tally(C.map(c => c.s), { win: h.win, rat });
      G.results = rows.map(r => ({ id: r.id, take: r.take, give: r.give, win: r.win, note: r.note }));
      const mvp = topEarner(); G.headline = `MOON HEIST · ${crewName} · ${money(take)} of ${money(target(n))}${diamond ? ' + the Moon Diamond' : ''}${mvp ? ` · mission boss ${mvp.seat.name}` : ''}`;
      G.win = h.win; G.done = true;
    }

    // ================= every frame =================
    const G = {
      scene, camera, done: false, results: [], headline: '', C, CAM, RK,
      get sc() { return S && S.m.id; }, get st() { return st; }, get T() { return T; }, get take() { return take; }, get alert() { return alert; }, get S() { return S; }, get crew() { return crewName; }, get diamond() { return diamond; },
    };
    let clockLab = null, hurryOn = false, tickS = -1;
    G.update = dt => {
      if (G.done) return;
      T += dt;
      for (const c of C) c.I = input(c);
      stepScene(dt); if (G.done) return;
      for (const c of C) { if (c.ch.root.visible) c.ch.update(T, dt); }
      paintHelmets(); stepFx(dt); stepCam(dt); paintTags(dt);
      const left = Math.max(0, S.len - st); el.tm.style.transform = `scaleX(${clamp(left / Math.min(S.len, 200), 0, 1).toFixed(3)})`;
      const timed = !['pitch', 'split'].includes(S.m.id) && ending < 0, sec = Math.ceil(left), lab = timed ? `0:${String(Math.min(59, sec)).padStart(2, '0')}` : '';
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
      for (const m of [botsM, dronesM, roversM, guestsM, flashM, coneM, podM, podGlass, chuteM, glowM, helmM]) m.dispose();
      scene.fog = null; scene.background = null; camera.up.set(0, 1, 0);
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { key.castShadow = Q.sh; key.shadow.mapSize.set(Q.map, Q.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
    // test hooks
    G.skip = () => { if (S && ending < 0) ending = st; };
    G.goto = id => { const i = sceneIndex(id); if (i >= 0) go(i); };
    G.earn = earn; G.addAlert = addAlert; G.who = id => who(id).i;
    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (c && S && S.onPick) S.onPick(c, id); };
    go(Math.max(0, sceneIndex(ctx.opt('mhscene', '') || (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mhscene') : '') || 'pitch')));
    return G;
  },
};
