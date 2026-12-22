// ---------- WILD WEST TRAIN JOB: the shapes. Horses, the train, the law, the canyon and the town, each baked into as few meshes as it takes ----------
// Everything is boxes, balls and tubes merged with their colours in the vertices, so a whole set is one draw call.
// Things that face a way face +x (the train runs toward +x), except people, who face +z like the AE characters.
// Pure three.js: nothing here touches the page, so node can load it for the logic test.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
// a set of shapes merged into one geometry. col: a colour, or a function of the vertex position (x, y, z) answering one
export function shapes() {
  const list = [];
  const S = {
    add(geo, col, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
      const g = geo.clone(); geo.dispose();
      g.applyMatrix4(_m4.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(s[0], s[1], s[2])));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      const pos = g.attributes.position, cols = new Float32Array(pos.count * 3);
      if (typeof col !== 'function') _c.set(col);
      for (let i = 0; i < pos.count; i++) { if (typeof col === 'function') _c.set(col(pos.getX(i), pos.getY(i), pos.getZ(i))); cols[i * 3] = _c.r; cols[i * 3 + 1] = _c.g; cols[i * 3 + 2] = _c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); list.push(g); return S;
    },
    get count() { return list.length; },
    geo() { const g = mergeGeometries(list, false); list.forEach(x => x.dispose()); list.length = 0; return g; },
  };
  return S;
}
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const cyl = (a, b, h, s = 14, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open);
export const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const cap = (r, l, s = 10) => new THREE.CapsuleGeometry(r, l, 4, s);
export const cone = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s);
const lerpC = (a, b, k) => _c.set(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k))).getHex();
// a little shake in a colour, the same every time for the same point: wood grain, rock, dirt
const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
const grain = (hex, amt = 0.12) => (x, y, z) => { const k = 1 - amt + hash(x, y, z) * amt * 2; _c.set(hex); return _c.setRGB(_c.r * k, _c.g * k, _c.b * k).getHex(); };

// ================= horses =================
// The body (head, neck, mane, tail, saddle) faces +x with its hooves on the ground at y = 0, and is drawn in white and
// greys, so a horse takes its coat from its instance colour. The legs are one leg shape from the hip down, swung at the hip.
export const HORSE = { back: 1.88, seat: [-0.05, 1.93, 0], hips: [[0.6, 1.32, 0.2], [0.6, 1.32, -0.2], [-0.62, 1.32, 0.2], [-0.62, 1.32, -0.2]] };
export function horseBodyGeo() {
  const s = shapes(), W = 0xffffff, M = 0x3a3330, D = 0x111111, L = 0x5c3a22, H = 0xd8cfc4;
  s.add(ball(1, 18, 12), W, [0, 1.5, 0], [0, 0, 0], [0.98, 0.44, 0.39]).add(ball(0.42, 14, 10), W, [0.62, 1.52, 0], [0, 0, 0], [1, 1, 0.92]).add(ball(0.4, 14, 10), W, [-0.62, 1.55, 0], [0, 0, 0], [1, 1, 0.95]);
  s.add(cap(0.21, 0.62), W, [0.86, 1.88, 0], [0, 0, -0.62]).add(cap(0.16, 0.52, 10), W, [1.24, 2.12, 0], [0, 0, -1.95]).add(ball(0.17, 10, 8), H, [1.5, 1.98, 0], [0, 0, 0], [1, 0.85, 0.95]);
  for (const z of [-0.07, 0.07]) s.add(cone(0.06, 0.18, 6), W, [1.12, 2.43, z], [0, 0, -0.25]).add(ball(0.035, 6, 5), D, [1.33, 2.2, z * 1.7]).add(ball(0.022, 5, 4), D, [1.62, 1.97, z * 0.8]);
  s.add(box(0.62, 0.11, 0.07), M, [0.8, 2.09, 0], [0, 0, -0.62]).add(box(0.2, 0.13, 0.07), M, [1.08, 2.36, 0], [0, 0, -0.2]); // the mane, and its forelock
  s.add(cap(0.09, 0.62, 8), M, [-1.15, 1.32, 0], [0, 0, -0.45]).add(cap(0.06, 0.32, 6), M, [-1.32, 0.98, 0], [0, 0, -0.15]); // tail
  s.add(box(0.66, 0.12, 0.56), L, [-0.05, 1.9, 0]).add(box(0.12, 0.18, 0.5), L, [0.24, 1.98, 0]).add(cyl(0.04, 0.05, 0.16, 8), L, [0.3, 2.07, 0]).add(box(0.12, 0.16, 0.52), L, [-0.32, 1.98, 0]); // the saddle
  for (const z of [-0.33, 0.33]) s.add(box(0.04, 0.44, 0.03), 0x2a1d14, [-0.02, 1.62, z]).add(box(0.14, 0.05, 0.1), 0x9a9a9a, [-0.02, 1.38, z]); // stirrups
  s.add(box(0.03, 0.03, 0.4), D, [1.42, 1.98, 0]).add(box(0.5, 0.025, 0.025), D, [1.05, 1.9, 0.1], [0, 0.18, -0.4]).add(box(0.5, 0.025, 0.025), D, [1.05, 1.9, -0.1], [0, -0.18, -0.4]); // bridle and reins
  return s.geo();
}
export function horseLegGeo() { // from the hip (y = 0) to the hoof (y = -1.32)
  const s = shapes(), W = 0xffffff, D = 0x221c18;
  s.add(cap(0.13, 0.42, 8), W, [0, -0.28, 0]).add(cap(0.075, 0.5, 8), W, [0, -0.86, 0]).add(ball(0.09, 8, 6), W, [0, -0.6, 0]).add(cyl(0.085, 0.1, 0.14, 10), D, [0, -1.25, 0]);
  return s.geo();
}
export function blanketGeo() { // the saddle blanket, in the rider's colour: a sheet over the back with its corners hanging down
  const s = shapes(), W = 0xffffff;
  s.add(box(0.8, 0.035, 0.84), W, [-0.05, 1.86, 0]);
  for (const z of [-0.43, 0.43]) s.add(box(0.8, 0.36, 0.025), W, [-0.05, 1.7, z]).add(box(0.8, 0.04, 0.03), 0xbbbbbb, [-0.05, 1.52, z]);
  return s.geo();
}
export const COATS = [0xa0522d, 0x6b3e1f, 0x2d2622, 0xe8e2d6, 0xd9b46a, 0x9a9590, 0x8b4513, 0xc8a27a];

// ================= hats: a cowboy hat, brim curled up at the sides. White and grey so instance colours tint it =================
export function hatGeo() {
  const s = shapes(), W = 0xffffff;
  const brim = new THREE.CylinderGeometry(0.4, 0.4, 0.035, 26, 2), p = brim.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + Math.pow(Math.abs(x) / 0.4, 2.2) * 0.13 - Math.max(0, z / 0.4) * 0.03); p.setZ(i, z * 0.86); }
  brim.computeVertexNormals(); s.add(brim, W);
  const crown = new THREE.CylinderGeometry(0.17, 0.2, 0.26, 18, 3), q = crown.attributes.position;
  for (let i = 0; i < q.count; i++) { const y = q.getY(i), x = q.getX(i); if (y > 0.1) q.setY(i, y - Math.max(0, 0.06 - Math.abs(x) * 0.25)); q.setZ(i, q.getZ(i) * 0.82); }
  crown.computeVertexNormals(); s.add(crown, W, [0, 0.14, 0]).add(cyl(0.205, 0.205, 0.05, 18, true), 0x3a3a3a, [0, 0.05, 0], [0, 0, 0], [1, 1, 0.82]);
  return s.geo();
}
// the crew's outlaw gear on the body: a gun belt with a holster and a red neckerchief
export function gearGeo() {
  const s = shapes(), L = 0x4a2e1a, B = 0xc9a54a, R = 0xc8282a;
  s.add(cyl(0.29, 0.29, 0.09, 18, true), L, [0, 0.19, 0], [0, 0, 0], [1.1, 1, 0.9]).add(box(0.1, 0.08, 0.03), B, [0, 0.19, 0.27]);
  s.add(box(0.1, 0.24, 0.12), L, [0.33, 0.07, 0.02], [0, 0, 0.12]).add(box(0.05, 0.12, 0.05), 0x2a2a2a, [0.33, 0.24, 0.0]);
  for (let i = 0; i < 6; i++) s.add(cyl(0.012, 0.012, 0.05, 5), B, [-0.25 + i * 0.07, 0.19, 0.25 - Math.abs(i - 2.5) * 0.02], [PI / 2, 0, 0]);
  s.add(cyl(0.2, 0.24, 0.1, 14, true), R, [0, 0.6, 0], [0, 0, 0], [1, 1, 0.9]).add(cone(0.14, 0.22, 4), R, [0, 0.48, 0.17], [PI + 0.25, PI / 4, 0], [1, 1, 0.4]);
  return s.geo();
}
// a pistol for the hand: drawn pointing along +z
export function pistolGeo() {
  const s = shapes();
  s.add(box(0.06, 0.07, 0.3), 0x55585e, [0, 0.03, 0.14]).add(cyl(0.035, 0.035, 0.1, 8), 0x3a3d42, [0, 0.03, 0.04], [0, 0, PI / 2]).add(box(0.05, 0.16, 0.07), 0x6a4426, [0, -0.06, -0.04], [-0.35, 0, 0]);
  return s.geo();
}

// ================= the law and the railroad: rigid people, many of each in one instanced mesh. They face +z, feet at 0 =================
export function guardGeo() { // a railroad bull: black suit, bowler hat, a big moustache, and a club
  const s = shapes(), K = 0x23252b, D = 0x15161a, SK = 0xe2a87e, W = 0xeeeeee;
  for (const x of [-0.13, 0.13]) s.add(cap(0.1, 0.44), K, [x, 0.34, 0]).add(box(0.16, 0.1, 0.3), D, [x, 0.05, 0.05]);
  s.add(cap(0.27, 0.34), K, [0, 0.96, 0], [0, 0, 0], [1.1, 1, 0.85]).add(box(0.14, 0.42, 0.06), W, [0, 1.08, 0.22]).add(box(0.05, 0.2, 0.04), 0x8a1a1a, [0, 1.12, 0.25]);
  for (let i = 0; i < 3; i++) s.add(ball(0.025, 6, 4), 0xd4a72c, [0.09, 0.84 + i * 0.12, 0.24]);
  s.add(ball(0.23, 14, 10), SK, [0, 1.5, 0]).add(box(0.36, 0.06, 0.1), 0x3b2312, [0, 1.42, 0.2]).add(ball(0.05, 8, 6), 0xd98a6a, [0, 1.5, 0.23]);
  for (const x of [-0.08, 0.08]) s.add(ball(0.03, 6, 5), D, [x, 1.56, 0.2]);
  s.add(ball(0.22, 14, 10), D, [0, 1.66, 0], [0, 0, 0], [1, 0.75, 1]).add(cyl(0.3, 0.3, 0.03, 18), D, [0, 1.62, 0]);
  for (const sd of [-1, 1]) s.add(cap(0.08, 0.38), K, [sd * 0.33, 1.05, 0.08], [0.5, 0, sd * -0.25]).add(ball(0.08, 8, 6), SK, [sd * 0.38, 0.82, 0.24]);
  s.add(cyl(0.05, 0.035, 0.62, 8), 0x5a3a22, [0.38, 1.02, 0.42], [-1.0, 0, 0]);
  return s.geo();
}
export function riderGeo() { // a posse man on horseback: a long tan duster, a badge, a moustache. No hat (that is its own mesh); sits at y = 0
  const s = shapes(), T = 0xb08a5a, Td = 0x8a6a42, SK = 0xd99f78, D = 0x1a1a1a, J = 0x3b4a6b;
  for (const sd of [-1, 1]) s.add(cap(0.09, 0.36), J, [sd * 0.22, 0.02, 0.18], [PI / 2 - 0.2, 0, sd * 0.25]).add(box(0.13, 0.16, 0.24), 0x3a2414, [sd * 0.3, -0.24, 0.36]);
  s.add(cap(0.25, 0.32), T, [0, 0.42, 0], [0, 0, 0], [1.1, 1, 0.85]).add(box(0.56, 0.5, 0.4), Td, [0, 0.05, -0.08]).add(box(0.09, 0.1, 0.03), 0xe8c25a, [0.12, 0.55, 0.22]);
  s.add(ball(0.22, 14, 10), SK, [0, 0.98, 0]).add(box(0.32, 0.06, 0.08), 0x6a4a2a, [0, 0.9, 0.19]).add(box(0.3, 0.12, 0.1), 0x9a2a2a, [0, 0.75, 0.12]);
  for (const x of [-0.08, 0.08]) s.add(ball(0.03, 6, 5), D, [x, 1.03, 0.19]);
  for (const sd of [-1, 1]) s.add(cap(0.075, 0.34), T, [sd * 0.3, 0.45, 0.16], [1.0, 0, sd * -0.2]).add(ball(0.075, 8, 6), SK, [sd * 0.3, 0.32, 0.38]);
  return s.geo();
}
export function deputyGeo() { // a town deputy: vest, star, a rifle across the chest. No hat; stands at y = 0
  const s = shapes(), SH = 0xd9cfb8, V = 0x4a3a2a, P = 0x3a4256, SK = 0xe0aa80, D = 0x1a1a1a;
  for (const x of [-0.13, 0.13]) s.add(cap(0.1, 0.44), P, [x, 0.34, 0]).add(box(0.16, 0.1, 0.3), 0x3a2414, [x, 0.05, 0.05]);
  s.add(cap(0.25, 0.34), SH, [0, 0.96, 0], [0, 0, 0], [1.05, 1, 0.82]).add(box(0.5, 0.5, 0.42), V, [0, 0.98, -0.02]).add(cone(0.06, 0.03, 5), 0xf2c94a, [0.11, 1.1, 0.22], [PI / 2, 0, 0]);
  s.add(ball(0.22, 14, 10), SK, [0, 1.48, 0]).add(box(0.32, 0.07, 0.08), 0x5a3a1a, [0, 1.4, 0.19]);
  for (const x of [-0.08, 0.08]) s.add(ball(0.03, 6, 5), D, [x, 1.53, 0.19]);
  for (const sd of [-1, 1]) s.add(cap(0.075, 0.34), SH, [sd * 0.3, 1.0, 0.14], [1.2, 0, sd * -0.35]).add(ball(0.075, 8, 6), SK, [sd * 0.16, 0.95, 0.4]);
  s.add(box(0.05, 0.06, 0.95), 0x5a3a22, [0, 0.98, 0.42], [0.1, 0.5, 0]).add(cyl(0.022, 0.022, 0.5, 6), 0x3a3d42, [0.2, 1.02, 0.7], [PI / 2 - 0.1, 0, -0.5]);
  return s.geo();
}
// the Sheriff: twice a man, a white hat, a long black coat, a star the size of a plate and a moustache you could hang laundry on.
// Answers { root, arms: [left, right], hat, gun, belt, pants } so the duel can take his things off one at a time.
export function makeSheriff(mat) {
  const g = new THREE.Group(), s = shapes(), C = 0x1c1c22, Cd = 0x101014, SK = 0xe7b08a, W = 0xf3efe6, G = 0xf2c94a, P = 0x55402c;
  for (const x of [-0.2, 0.2]) s.add(box(0.26, 0.24, 0.5), 0x3a2414, [x, 0.12, 0.08]).add(cyl(0.13, 0.14, 0.36, 10), 0x5a3a1a, [x, 0.36, 0]);
  s.add(cap(0.42, 0.7), C, [0, 1.62, 0], [0, 0, 0], [1.1, 1, 0.85]).add(cyl(0.42, 0.6, 0.9, 16, true), C, [0, 1.1, 0], [0, 0, 0], [1.05, 1, 0.85]);
  s.add(box(0.36, 0.7, 0.08), W, [0, 1.85, 0.32]).add(box(0.08, 0.3, 0.06), 0x111111, [0, 2.0, 0.36]);
  s.add(cone(0.15, 0.06, 5), G, [-0.22, 1.95, 0.37], [PI / 2, 0, 0]).add(ball(0.04, 6, 4), G, [-0.22, 1.95, 0.4]);
  s.add(ball(0.33, 16, 12), SK, [0, 2.55, 0.02]).add(box(0.38, 0.2, 0.26), SK, [0, 2.4, 0.12]).add(ball(0.07, 8, 6), 0xd98a6a, [0, 2.55, 0.33]);
  s.add(box(0.7, 0.1, 0.12), 0x6a6a6a, [0, 2.44, 0.3]).add(cap(0.05, 0.2, 6), 0x6a6a6a, [-0.38, 2.36, 0.28], [0, 0, 0.5]).add(cap(0.05, 0.2, 6), 0x6a6a6a, [0.38, 2.36, 0.28], [0, 0, -0.5]); // the moustache
  for (const x of [-0.12, 0.12]) s.add(box(0.12, 0.03, 0.03), 0x111111, [x, 2.66, 0.3], [0, 0, x > 0 ? -0.25 : 0.25]).add(ball(0.03, 6, 5), 0x111111, [x, 2.6, 0.31]);
  const body = new THREE.Mesh(s.geo(), mat); body.castShadow = true; g.add(body);
  const pants = shapes(); for (const x of [-0.2, 0.2]) pants.add(cap(0.15, 0.62), P, [x, 0.82, 0]); pants.add(box(0.72, 0.3, 0.5), P, [0, 1.2, 0]);
  const pantsM = new THREE.Mesh(pants.geo(), mat); pantsM.castShadow = true; g.add(pantsM);
  const shorts = shapes(); shorts.add(box(0.76, 0.34, 0.52), 0xffffff, [0, 1.14, 0]); for (let i = 0; i < 8; i++) shorts.add(ball(0.05, 6, 4), 0xe0304a, [-0.3 + (i % 4) * 0.2, 1.06 + (i >> 2) * 0.16, 0.26], [0, 0, 0], [1, 1, 0.4]);
  for (const x of [-0.2, 0.2]) shorts.add(cap(0.11, 0.5), 0xd7a07e, [x, 0.7, 0]);
  const shortsM = new THREE.Mesh(shorts.geo(), mat); shortsM.visible = false; g.add(shortsM);
  const bl = shapes(); bl.add(cyl(0.47, 0.47, 0.12, 18, true), 0x3a2414, [0, 1.36, 0], [0, 0, 0], [1.08, 1, 0.9]).add(box(0.18, 0.14, 0.04), G, [0, 1.36, 0.44]).add(box(0.14, 0.3, 0.16), 0x3a2414, [0.5, 1.2, 0.05]);
  const belt = new THREE.Mesh(bl.geo(), mat); g.add(belt);
  const arms = [-1, 1].map(sd => { const a = new THREE.Group(), q = shapes(); q.add(cap(0.14, 0.7), C, [0, -0.45, 0]).add(ball(0.15, 10, 8), SK, [0, -0.92, 0]); const m = new THREE.Mesh(q.geo(), mat); m.castShadow = true; a.add(m); a.position.set(sd * 0.62, 2.1, 0); g.add(a); return a; });
  const gun = new THREE.Mesh(pistolGeo(), mat); gun.scale.setScalar(1.6); gun.position.set(0, -1.0, 0.05); gun.rotation.x = PI / 2; arms[1].add(gun);
  const h = shapes(); h.add(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), W).add(cyl(0.28, 0.32, 0.42, 20), W, [0, 0.22, 0]).add(cyl(0.325, 0.325, 0.08, 20, true), 0x222222, [0, 0.07, 0]);
  const hat = new THREE.Mesh(h.geo(), mat); hat.position.set(0, 2.86, 0); hat.castShadow = true; g.add(hat);
  return { root: g, arms, hat, gun, belt, pants: pantsM, shorts: shortsM };
}

// ================= the desert: cactus, rock, sagebrush, telegraph pole, tumbleweed, and the mesas far away =================
export function cactusGeo() {
  const s = shapes(), G = 0x4f8a3a, Gd = 0x3d6e2d, rib = (x, y, z) => (Math.cos(Math.atan2(z, x) * 4) > 0 ? G : Gd), lim = (r, l, k = 1) => new THREE.CapsuleGeometry(r, l, k, 8); // (a hundred stand in view, shadows and all: eight sides, a stripe a side)
  s.add(lim(0.32, 3.2, 3), rib, [0, 1.9, 0]).add(lim(0.2, 0.9), rib, [0.55, 2.0, 0], [0, 0, PI / 2]).add(lim(0.19, 1.1), rib, [0.92, 2.6, 0]).add(lim(0.18, 0.6), rib, [-0.45, 1.5, 0], [0, 0, PI / 2]).add(lim(0.17, 0.9), rib, [-0.72, 1.98, 0]);
  s.add(ball(0.12, 6, 4), 0xffd23a, [0, 3.62, 0]).add(ball(0.08, 5, 3), 0xff6fb5, [0.92, 3.25, 0]);
  return s.geo();
}
export function rockGeo() { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.6 + 0.25); g.computeVertexNormals(); const s = shapes(); s.add(g, (x, y, z) => lerpC(0x8a4a30, 0xd08a5a, (y + 0.4) / 1.2)); return s.geo(); }
export function bushGeo() { const s = shapes(); s.add(new THREE.IcosahedronGeometry(0.6, 1), grain(0x8a9a5a, 0.25), [0, 0.35, 0], [0, 0, 0], [1.2, 0.7, 1.1]).add(new THREE.IcosahedronGeometry(0.4, 1), grain(0x9aa86a, 0.25), [0.45, 0.3, 0.1], [0, 0, 0], [1, 0.7, 1]); return s.geo(); }
export function poleGeo() { const s = shapes(), W = 0x6b4a2c; s.add(cyl(0.11, 0.14, 7.5, 8), W, [0, 3.75, 0]).add(box(0.12, 0.12, 1.8), W, [0, 7.0, 0]); for (const z of [-0.75, -0.25, 0.25, 0.75]) s.add(cyl(0.05, 0.05, 0.14, 6), 0x6aa8c8, [0, 7.13, z]); return s.geo(); }
export function weedGeo() { const s = shapes(); for (let i = 0; i < 5; i++) s.add(new THREE.TorusGeometry(0.42, 0.025, 4, 14), i % 2 ? 0xa8854f : 0x8a6a3a, [0, 0, 0], [i * 0.7, i * 1.3, i * 0.4]); return s.geo(); }
// a ring of mesas on the horizon: flat-topped red rock, banded by height. rnd: the seed's random
export function mesasGeo(rnd, r0 = 380, r1 = 650, k = 26) {
  const s = shapes(), band = (x, y, z) => { const b = Math.sin(y * 0.18) * 0.5 + 0.5; return lerpC(0xb0553a, 0xd98a5a, b * 0.7 + (y > 0 ? 0.15 : 0)); };
  for (let i = 0; i < k; i++) {
    const a = (i / k) * PI * 2 + rnd() * 0.15, r = r0 + rnd() * (r1 - r0), h = 30 + rnd() * 70, w = 25 + rnd() * 70;
    const g = new THREE.CylinderGeometry(w * 0.82, w, h, 7 + ((rnd() * 4) | 0), 3), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { const y = p.getY(j); if (y < h / 2 - 0.1) { p.setX(j, p.getX(j) * (0.9 + rnd() * 0.2)); p.setZ(j, p.getZ(j) * (0.9 + rnd() * 0.2)); } }
    g.computeVertexNormals();
    s.add(g, band, [Math.cos(a) * r, h / 2 - 4, Math.sin(a) * r], [0, rnd() * 3, 0], [1, 1, 0.55 + rnd() * 0.6]);
    if (rnd() < 0.4) s.add(new THREE.CylinderGeometry(w * 0.12, w * 0.2, h * 0.7, 6), band, [Math.cos(a + 0.05) * (r - w), h * 0.35 - 4, Math.sin(a + 0.05) * (r - w)]); // a lone butte
  }
  return s.geo();
}

// ================= the train. Car numbers are along the train with the train's front toward +x. ROOF: where the crew stands =================
export const ROOF = 3.34;
export const CARS = { loco: [21.5, 33.4], tender: [15, 20.6], express: [3.5, 14.5], passenger: [-9.5, 2.5], boxcar: [-21, -10.5], caboose: [-30, -22] };
// the wheels under each car: [x, radius]
export const WHEELS = {
  loco: [[24.6, 0.8], [26.35, 0.8], [28.1, 0.8], [30.5, 0.42], [31.6, 0.42], [22.6, 0.5]],
  tender: [[15.9, 0.45], [16.9, 0.45], [18.7, 0.45], [19.7, 0.45]], express: [[4.4, 0.45], [5.4, 0.45], [12.6, 0.45], [13.6, 0.45]],
  passenger: [[-8.6, 0.45], [-7.6, 0.45], [0.6, 0.45], [1.6, 0.45]], boxcar: [[-20.1, 0.45], [-19.1, 0.45], [-12.4, 0.45], [-11.4, 0.45]], caboose: [[-29.1, 0.45], [-28.1, 0.45], [-23.9, 0.45], [-22.9, 0.45]],
};
function ladder(s, x, sd, y0 = 1.1, y1 = ROOF) { const z = sd * 1.34; s.add(box(0.04, y1 - y0, 0.04), 0x2a2a2a, [x - 0.2, (y0 + y1) / 2, z]).add(box(0.04, y1 - y0, 0.04), 0x2a2a2a, [x + 0.2, (y0 + y1) / 2, z]); for (let y = y0 + 0.3; y < y1; y += 0.35) s.add(box(0.44, 0.03, 0.03), 0x2a2a2a, [x, y, z]); }
function carBase(s, x0, x1, body, roof, { h = 2.1, ladders = true } = {}) {
  const L = x1 - x0, cx = (x0 + x1) / 2;
  s.add(box(L, 0.26, 2.3), 0x1e1c1a, [cx, 0.98, 0]).add(box(L - 0.2, 0.08, 2.5), 0x2a2522, [cx, 1.1, 0]);
  for (const bx of [x0 + 1.4, x1 - 1.4]) s.add(box(2.0, 0.34, 2.0), 0x26241f, [bx, 0.62, 0]).add(box(0.6, 0.3, 0.5), 0x26241f, [bx, 0.88, 0]);
  s.add(box(0.5, 0.18, 0.18), 0x26241f, [x0 - 0.2, 0.95, 0]).add(box(0.5, 0.18, 0.18), 0x26241f, [x1 + 0.2, 0.95, 0]); // couplers
  s.add(box(L, h, 2.6), body, [cx, 1.15 + h / 2, 0]);
  s.add(box(L + 0.22, 0.14, 2.82), roof, [cx, 1.15 + h + 0.07, 0]);
  if (ladders) for (const x of [x0 + 0.35, x1 - 0.35]) for (const sd of [-1, 1]) ladder(s, x, sd, 1.1, 1.15 + h + 0.1);
}
export function locoGeo(paint = 0xb3261e) {
  const s = shapes(), K = 0x23211e, B = 0xd4a72c, R = paint, x0 = 21.5;
  s.add(box(11.4, 0.36, 2.1), K, [27.4, 1.15, 0]).add(box(11.6, 0.06, 2.7), 0x3a3631, [27.4, 1.36, 0]);
  s.add(cyl(0.88, 0.88, 7.2, 22), K, [27.2, 2.38, 0], [0, 0, PI / 2]);
  for (const x of [24.6, 27.2, 29.6]) s.add(cyl(0.9, 0.9, 0.12, 22), B, [x, 2.38, 0], [0, 0, PI / 2]);
  s.add(cyl(0.9, 0.9, 0.9, 22), 0x3a3733, [31.2, 2.38, 0], [0, 0, PI / 2]).add(cyl(0.7, 0.7, 0.06, 20), 0x2e2b28, [31.66, 2.38, 0], [0, 0, PI / 2]).add(ball(0.08, 8, 6), B, [31.7, 2.38, 0]);
  s.add(cyl(0.22, 0.25, 1.0, 14), K, [30.9, 3.6, 0]).add(cyl(0.62, 0.26, 0.85, 16, true), K, [30.9, 4.45, 0]).add(cyl(0.64, 0.64, 0.1, 16), 0x3a3733, [30.9, 4.88, 0]);
  s.add(cyl(0.34, 0.4, 0.5, 14), B, [27.8, 3.35, 0]).add(ball(0.34, 14, 8), B, [27.8, 3.6, 0], [0, 0, 0], [1, 0.5, 1]).add(cyl(0.3, 0.36, 0.42, 14), K, [25.9, 3.3, 0]).add(ball(0.3, 14, 8), K, [25.9, 3.52, 0], [0, 0, 0], [1, 0.5, 1]);
  s.add(cyl(0.16, 0.2, 0.28, 12), B, [29.3, 3.42, 0]).add(box(0.06, 0.3, 0.5), K, [29.3, 3.3, 0]); // the bell
  s.add(box(0.66, 0.62, 0.62), K, [31.0, 3.65, 0]).add(cyl(0.22, 0.22, 0.05, 14), 0xfff2b0, [31.35, 3.65, 0], [0, 0, PI / 2]);
  for (const sd of [-1, 1]) {
    s.add(box(1.2, 0.55, 0.42), K, [30.1, 1.32, sd * 1.12]).add(box(0.1, 0.1, 0.4), B, [29.4, 1.32, sd * 1.12]); // cylinders
    s.add(box(6.4, 0.05, 0.36), 0x3a3631, [27.0, 1.62, sd * 1.12]).add(box(0.07, 0.7, 0.07), B, [26.2, 2.0, sd * 1.0]); // running boards, a grab rail
    s.add(box(3.4, 0.5, 0.05), R, [26.4, 0.95, sd * 1.36]); // splashers over the drivers
  }
  s.add(box(1.4, 0.7, 2.0), R, [32.6, 0.75, 0]).add(box(0.2, 0.25, 2.6), B, [32.0, 1.25, 0]);
  for (let i = -4; i <= 4; i++) s.add(box(1.6, 0.06, 0.08), R, [32.7, 0.62, i * 0.27], [0, i * 0.11, -0.55]); // the cowcatcher's slats
  s.add(box(2.6, 2.5, 2.55), R, [x0 + 1.3, 2.62, 0]).add(box(2.9, 0.12, 2.85), K, [x0 + 1.35, 3.95, 0]).add(box(2.0, 0.06, 2.6), K, [x0 + 1.1, 4.04, 0]);
  for (const sd of [-1, 1]) s.add(box(0.9, 0.75, 0.06), 0x1a1a1a, [x0 + 1.55, 3.15, sd * 1.29]).add(box(1.0, 0.06, 0.07), B, [x0 + 1.55, 3.55, sd * 1.3]).add(box(2.6, 0.08, 0.07), B, [x0 + 1.3, 1.5, sd * 1.3]);
  s.add(box(0.06, 0.6, 0.7), 0x1a1a1a, [x0 + 2.62, 3.15, 0.55]).add(box(0.06, 0.6, 0.7), 0x1a1a1a, [x0 + 2.62, 3.15, -0.55]);
  s.add(box(0.1, 0.9, 1.2), 0x2a2622, [x0 + 2.5, 1.9, 0]).add(box(0.08, 0.06, 0.4), B, [x0 + 2.42, 2.5, 0.6]).add(cyl(0.05, 0.05, 0.6, 8), B, [x0 + 2.0, 3.4, 0.7], [0, 0, 0.6]);
  return s.geo();
}
// the firebox door's glow (its own bright mesh, since a lit material never glows)
export function fireGeo() { const s = shapes(); s.add(box(0.06, 0.42, 0.62), 0xffffff, [21.5 + 2.43, 1.95, 0]); return s.geo(); }
export function tenderGeo() {
  const s = shapes(), K = 0x23211e, R = 0xb3261e, x0 = 15, x1 = 20.6;
  carBase(s, x0, x1, K, K, { h: 1.55, ladders: false });
  for (const sd of [-1, 1]) s.add(box(5.6, 0.1, 0.04), R, [17.8, 1.9, sd * 1.31]).add(box(5.6, 0.1, 0.04), 0xd4a72c, [17.8, 2.45, sd * 1.31]);
  const coal = (x, y, z) => grain(0x1d1b19, 0.4)(x, y, z);
  for (let i = 0; i < 26; i++) { const x = 15.5 + (i % 7) * 0.65, z = -0.9 + ((i / 7) | 0) * 0.62; s.add(new THREE.IcosahedronGeometry(0.42 + hash(x, z, 1) * 0.2, 0), coal, [x, 2.95 + hash(x, z, 2) * 0.12, z]); }
  s.add(box(1.4, 0.5, 2.4), K, [16.0, 3.0, 0]);
  return s.geo();
}
export function expressGeo() {
  const s = shapes(), G = 0x2f5d3a, Gd = 0x234a2c, B = 0xd4a72c, x0 = 3.5, x1 = 14.5;
  carBase(s, x0, x1, G, 0x1e2a20);
  for (const sd of [-1, 1]) {
    s.add(box(11, 0.08, 0.04), B, [9, 1.42, sd * 1.31]).add(box(11, 0.08, 0.04), B, [9, 3.0, sd * 1.31]);
    s.add(box(2.2, 1.7, 0.06), Gd, [9, 2.1, sd * 1.32]).add(box(2.4, 0.08, 0.08), 0x2a2a2a, [9, 3.02, sd * 1.36]).add(box(0.06, 1.6, 0.08), B, [8.3, 2.1, sd * 1.36]);
    for (const x of [5.2, 12.8]) { s.add(box(0.6, 0.5, 0.05), 0x15181a, [x, 2.55, sd * 1.32]); for (const dx of [-0.18, 0, 0.18]) s.add(box(0.03, 0.5, 0.07), 0x777777, [x + dx, 2.55, sd * 1.34]); }
  }
  s.add(box(10.6, 0.06, 0.55), 0x6b4a2c, [9, ROOF - 0.02, 0]);
  return s.geo();
}
export function passengerGeo() {
  const s = shapes(), M = 0x7a2630, Md = 0x5a1a22, C = 0xf0e2b8, x0 = -9.5, x1 = 2.5;
  carBase(s, x0, x1, M, 0x2a2224);
  s.add(box(11, 0.35, 1.2), 0x2a2224, [-3.5, ROOF + 0.02, 0]); // the clerestory
  for (const sd of [-1, 1]) { s.add(box(12, 0.12, 0.04), C, [-3.5, 1.9, sd * 1.31]); for (let x = -8.6; x <= 1.7; x += 1.15) s.add(box(0.7, 0.7, 0.05), 0x2a1f14, [x, 2.55, sd * 1.32]).add(box(0.55, 0.55, 0.06), 0xf6d58a, [x, 2.55, sd * 1.315]); }
  for (const x of [x0, x1]) s.add(box(0.6, 0.06, 2.4), Md, [x + (x === x0 ? -0.3 : 0.3), 1.25, 0]);
  return s.geo();
}
export function boxcarGeo() {
  const s = shapes(), Bx = 0x8b4a2b, x0 = -21, x1 = -10.5, plank = (x, y, z) => (Math.abs(((x * 2.2) % 1 + 1) % 1 - 0.5) < 0.06 ? 0x5a2e18 : grain(Bx, 0.08)(x, y, z));
  carBase(s, x0, x1, plank, 0x3a2a20);
  s.add(box(10.4, 0.06, 0.55), 0x6b4a2c, [-15.75, ROOF - 0.02, 0]);
  for (const sd of [-1, 1]) s.add(box(2.4, 1.85, 0.07), 0x6a3a22, [-15.75, 2.1, sd * 1.33]).add(box(2.6, 0.08, 0.08), 0x2a2a2a, [-15.75, 3.08, sd * 1.36]);
  return s.geo();
}
export function cabooseGeo() {
  const s = shapes(), R = 0xc0392b, Rd = 0x8e261c, x0 = -30, x1 = -22;
  carBase(s, x0 + 0.6, x1 - 0.6, R, 0x2a2222, { ladders: false });
  s.add(box(2.4, 1.1, 2.0), R, [-26, ROOF + 0.55, 0]).add(box(2.7, 0.12, 2.3), 0x2a2222, [-26, ROOF + 1.15, 0]);
  for (const sd of [-1, 1]) { s.add(box(0.5, 0.45, 0.05), 0xf6d58a, [-26.5, ROOF + 0.6, sd * 1.01]).add(box(0.5, 0.45, 0.05), 0xf6d58a, [-25.5, ROOF + 0.6, sd * 1.01]); for (const x of [-28.4, -26, -23.6]) s.add(box(0.6, 0.6, 0.05), 0xf6d58a, [x, 2.5, sd * 1.32]); }
  for (const x of [x0 + 0.3, x1 - 0.3]) { s.add(box(0.7, 0.08, 2.6), Rd, [x, 1.15, 0]); for (const sd of [-1, 1]) s.add(box(0.05, 1.0, 0.05), 0xd4a72c, [x, 1.65, sd * 1.2]); s.add(box(0.05, 0.05, 2.4), 0xd4a72c, [x, 2.15, 0]); }
  return s.geo();
}
export function wheelGeo() { // a wheel on its side along z: rim, spokes, hub. Radius 1 (scaled by the instance)
  const s = shapes(), R = 0xb3261e, T = 0x2b2926;
  s.add(new THREE.TorusGeometry(0.9, 0.11, 5, 18), T).add(cyl(0.18, 0.18, 0.2, 8), T, [0, 0, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 8; i++) s.add(box(0.07, 1.65, 0.07), R, [0, 0, 0], [0, 0, i * PI / 8]);
  s.add(cyl(0.95, 0.95, 0.04, 18), 0x3a3733, [0, 0, -0.06], [PI / 2, 0, 0]);
  return s.geo();
}
export function rodGeo() { const s = shapes(); s.add(box(3.6, 0.12, 0.06), 0xb7b2a8).add(cyl(0.08, 0.08, 0.1, 8), 0x888888, [-1.75, 0, 0], [PI / 2, 0, 0]).add(cyl(0.08, 0.08, 0.1, 8), 0x888888, [1.75, 0, 0], [PI / 2, 0, 0]); return s.geo(); }
// the track: sleepers in a strip (they scroll as a texture) and two rails
export function railsGeo(len = 900) { const s = shapes(); for (const z of [-0.72, 0.72]) s.add(box(len, 0.12, 0.09), 0x8a8a8a, [0, 0.18, z]).add(box(len, 0.06, 0.16), 0x5a5550, [0, 0.11, z]); return s.geo(); }

// ================= the express car from inside: the far wall and the floor, a big safe, cover to hide behind =================
export const SAFE = { x: 0, z: -2.05 };
export const COVER = [ // things to hide behind, and the two spots behind each (away from the safe)
  { k: 'crates', x: -4.2, z: 0.2, spots: [[-4.8, 1.45], [-3.65, 1.55]] },
  { k: 'sacks', x: 1.9, z: 1.55, spots: [[1.35, 2.4], [2.45, 2.4]] },
  { k: 'stove', x: 4.6, z: 0.0, spots: [[4.05, 1.2], [5.2, 1.05]] },
];
export function carInsideGeo() {
  const s = shapes(), FL = (x, y, z) => (Math.abs(((z * 1.7) % 1 + 1) % 1 - 0.5) < 0.05 ? 0x3a2414 : grain(0x9a6a3e, 0.1)(x, y, z)), WL = 0x4a7a54, WD = 0x3a6444;
  s.add(box(13, 0.2, 5.6), FL, [0, -0.1, 0]).add(box(13, 4.2, 0.2), WL, [0, 2.1, -2.8]).add(box(0.2, 4.2, 5.6), WL, [-6.5, 2.1, 0]).add(box(0.2, 4.2, 5.6), WL, [6.5, 2.1, 0]);
  for (let x = -6; x <= 6; x += 1.5) s.add(box(0.12, 4.2, 0.08), WD, [x, 2.1, -2.68]);
  s.add(box(13, 0.15, 0.25), 0xd4a72c, [0, 1.0, -2.66]).add(box(13, 0.9, 0.06), 0x7a4a2a, [0, 0.48, -2.68]).add(box(13, 0.25, 6), 0x1e2a20, [0, 4.25, 0]);
  for (let x = -5.6; x <= 5.6; x += 1.4) s.add(box(0.14, 0.14, 5.6), 0x3a2a1a, [x, 4.05, 0]);
  // daylight in two barred windows, and its patches on the boards
  for (const x of [-1.9, 3.1]) {
    s.add(box(1.7, 1.0, 0.06), 0x6a4426, [x, 2.75, -2.66]).add(box(1.44, 0.4, 0.06), 0xe9c98c, [x, 2.5, -2.63]).add(box(1.44, 0.36, 0.06), 0xbfe0ee, [x, 2.86, -2.63]);
    for (let i = -2; i <= 2; i++) s.add(box(0.05, 0.84, 0.05), 0x2a2622, [x + i * 0.3, 2.72, -2.58]);
    for (let i = -1; i < 3; i++) s.add(box(0.24, 0.012, 1.5), 0xd09a5c, [x + 0.5 + i * 0.3 - 0.15, 0.004, 0.3], [0, 0.35, 0]);
  }
  // the safe: big, black, gold letters, a wheel and a dial
  const sx = SAFE.x, sz = SAFE.z; s.add(box(2.0, 2.4, 1.2), 0x26282c, [sx, 1.2, sz]).add(box(2.1, 0.14, 1.3), 0x34373c, [sx, 2.43, sz]).add(box(2.1, 0.14, 1.3), 0x34373c, [sx, 0.07, sz]);
  s.add(box(0.12, 0.6, 0.06), 0xd4a72c, [sx - 0.85, 1.2, sz + 0.63]).add(box(0.12, 0.6, 0.06), 0xd4a72c, [sx - 0.85, 2.0, sz + 0.63]);
  // cover: a stack of crates, a pile of mail sacks, an iron stove
  const cr = (x, y, z, w = 1.0) => { s.add(box(w, w * 0.9, w), grain(0xa07040, 0.15), [x, y, z]); s.add(box(w + 0.02, 0.08, 0.1), 0x5a3a22, [x, y, z + w / 2]).add(box(0.1, w * 0.9, w + 0.02), 0x5a3a22, [x, y, z], [0, 0, 0.7]); };
  const C0 = COVER[0]; cr(C0.x - 0.5, 0.45, C0.z); cr(C0.x + 0.55, 0.45, C0.z + 0.1); cr(C0.x, 1.32, C0.z + 0.05, 0.9);
  const C1 = COVER[1]; for (let i = 0; i < 7; i++) s.add(ball(0.5, 12, 8), grain(0xb8a27a, 0.12), [C1.x - 0.9 + (i % 4) * 0.6 + (i >> 2) * 0.3, 0.34 + (i >> 2) * 0.42, C1.z + (i % 2) * 0.15 - 0.1], [0, i, 0], [1.1, 0.68, 0.8]);
  s.add(box(1.0, 0.1, 0.4), 0x6a2a1a, [C1.x + 0.2, 0.98, C1.z]);
  const C2 = COVER[2]; s.add(cyl(0.55, 0.6, 1.3, 16), 0x2a2a2c, [C2.x, 0.65, C2.z]).add(cyl(0.65, 0.65, 0.1, 16), 0x3a3a3c, [C2.x, 1.35, C2.z]).add(cyl(0.12, 0.12, 2.8, 10), 0x2a2a2c, [C2.x, 2.8, C2.z]).add(box(0.4, 0.3, 0.06), 0xff7a2a, [C2.x, 0.55, C2.z + 0.58]);
  // shelves of parcels and pigeonholes on the far wall
  for (let i = 0; i < 6; i++) { const x = -5.6 + i * 0.5; for (let j = 0; j < 4; j++) s.add(box(0.44, 0.38, 0.3), 0x1e2a20, [x, 1.6 + j * 0.45, -2.55]).add(box(0.3, 0.22, 0.05), [0xe8dcc0, 0xd9c49a, 0xf0e6d0][(i + j) % 3], [x, 1.58 + j * 0.45, -2.42]); }
  for (let i = 0; i < 5; i++) s.add(box(0.7, 0.5, 0.5), grain(0x9a7a4a, 0.2), [3.4 + (i % 3) * 0.8, 0.25 + (i >> 1) * 0.0, -2.2 + (i % 2) * 0.1], [0, i * 0.3, 0]);
  return s.geo();
}
export function safeDoorGeo() { // the safe door, hinged at its left edge (x = 0), facing +z
  const s = shapes(); s.add(box(1.8, 2.2, 0.16), 0x2d3035, [0.9, 0, 0]).add(cyl(0.3, 0.3, 0.06, 18), 0xd4a72c, [1.2, 0.15, 0.1], [PI / 2, 0, 0]).add(cyl(0.12, 0.12, 0.1, 12), 0x8a8a8a, [1.2, 0.15, 0.14], [PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) s.add(box(0.5, 0.05, 0.05), 0x8a8a8a, [1.2, 0.15, 0.17], [0, 0, i * PI / 4]);
  s.add(box(0.22, 0.32, 0.05), 0xd4a72c, [0.55, 0.75, 0.1]);
  return s.geo();
}
export function goldGeo() { const s = shapes(); s.add(box(0.42, 0.14, 0.2), 0xffd23a).add(box(0.36, 0.04, 0.14), 0xffe680, [0, 0.085, 0]); return s.geo(); }
export function bagGeo() { const s = shapes(); s.add(ball(0.3, 12, 9), 0xc9b48a, [0, 0.27, 0], [0, 0, 0], [1, 0.95, 1]).add(cyl(0.08, 0.14, 0.16, 10), 0xc9b48a, [0, 0.58, 0]).add(cyl(0.09, 0.09, 0.04, 10), 0x5a3a1a, [0, 0.55, 0]).add(box(0.2, 0.2, 0.02), 0x2a6a2a, [0, 0.27, 0.29]); return s.geo(); }
export function dynamiteGeo() { const s = shapes(); for (const x of [-0.06, 0, 0.06]) s.add(cyl(0.035, 0.035, 0.34, 8), 0xc8282a, [x, 0, 0]); s.add(box(0.2, 0.05, 0.08), 0x2a2a2a, [0, 0.06, 0]).add(cyl(0.008, 0.008, 0.12, 4), 0x222222, [0, 0.23, 0]); return s.geo(); }
export function cowGeo() { // a white cow with black patches (faces +x)
  const s = shapes(), spot = (x, y, z) => (Math.sin(x * 4.1 + z * 2.3) + Math.sin(y * 5.3 - x * 1.7) > 0.7 ? 0x1a1a1a : 0xf2efe8);
  s.add(ball(1, 16, 12), spot, [0, 1.35, 0], [0, 0, 0], [1.05, 0.55, 0.5]).add(box(0.5, 0.42, 0.42), 0xf2efe8, [1.2, 1.55, 0]).add(box(0.2, 0.3, 0.36), 0xf0b8b0, [1.5, 1.42, 0]);
  for (const z of [-0.26, 0.26]) s.add(cone(0.05, 0.22, 6), 0xe8dcc0, [1.18, 1.85, z], [z > 0 ? 0.7 : -0.7, 0, 0]).add(ball(0.05, 6, 5), 0x111111, [1.43, 1.65, z * 0.7]);
  for (const [x, z] of [[0.6, 0.28], [0.6, -0.28], [-0.6, 0.28], [-0.6, -0.28]]) s.add(cyl(0.09, 0.08, 1.0, 8), 0xf2efe8, [x, 0.5, z]).add(cyl(0.09, 0.09, 0.1, 8), 0x222222, [x, 0.04, z]);
  s.add(ball(0.16, 8, 6), 0xf0b8b0, [-0.25, 0.85, 0], [0, 0, 0], [1, 0.6, 1.2]).add(cap(0.04, 0.6, 6), 0xf2efe8, [-1.05, 1.2, 0], [0, 0, -0.4]).add(cyl(0.12, 0.12, 0.1, 10), 0xd4a72c, [1.05, 1.25, 0]);
  return s.geo();
}

// ================= the canyon and the trestle bridge. The deck is at y = 0 from x = -BR to BR; the charges are at x = 0 =================
export const BR = 42, DEEP = 52;
export function canyonGeo() {
  const s = shapes(), band = (x, y, z) => { const b = Math.sin(y * 0.35 + Math.sin(z * 0.05) * 1.2) * 0.5 + 0.5; return lerpC(0x9a4530, 0xe09a62, b * 0.8 + hash(x, y, z) * 0.15); };
  for (const sd of [-1, 1]) {
    const g = new THREE.BoxGeometry(400, DEEP + 10, 600, 40, 26, 60), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (sd * x < -199 && y < (DEEP + 10) / 2 - 0.5) p.setX(i, x + sd * (Math.sin(y * 0.4 + z * 0.08) * 1.6 + Math.sin(z * 0.21) * 2.2 + hash(x, y, z) * 1.2)); }
    g.computeVertexNormals();
    s.add(g, (x, y, z) => (y > (DEEP + 10) / 2 - 0.6 ? lerpC(0xd29a62, 0xc08452, hash(x, y, z)) : band(x, y, z)), [sd * (BR + 200), -(DEEP + 10) / 2, 0]);
  }
  s.add(box(2 * BR + 40, 1, 600), grain(0x9a6a4a, 0.2), [0, -DEEP, 0]).add(box(16, 0.4, 600), 0x3f8fbf, [0, -DEEP + 0.4, 0]);
  for (let i = 0; i < 18; i++) { const z = -250 + i * 30, sd = i % 2 ? 1 : -1; s.add(new THREE.IcosahedronGeometry(2.5 + hash(i, 1, 2) * 3, 0), band, [sd * (10 + hash(i, 2, 3) * 18), -DEEP + 1, z]); }
  return s.geo();
}
// the trestle: timber bents every 8 m down to the river, the deck and the rails. Answers the parts that stay and the two halves
// of the middle span that fall when it blows (each with its own centre, so it can tumble)
export function trestleGeo() {
  const keep = shapes(), mid = [shapes(), shapes()], T = 0x7a5232, Td = 0x5a3a22, wood = grain(T, 0.14);
  const bent = (s, x, ox = 0) => {
    const top = -0.6, bot = -DEEP, H = top - bot;
    for (const sd of [-1, 1]) s.add(box(0.5, H + 1, 0.5), wood, [x - ox, (top + bot) / 2, sd * (1.4 + H * 0.08)], [sd * 0.08, 0, 0]);
    for (let y = top - 6; y > bot + 2; y -= 8) s.add(box(0.4, 0.4, 2.8 + (top - y) * 0.16 + 0.8), Td, [x - ox, y, 0]).add(box(0.25, 9.5, 0.25), Td, [x - ox, y - 4, 0], [0.75, 0, 0]);
  };
  for (let x = -BR + 4; x <= BR - 4; x += 8) { if (Math.abs(x) < 6) continue; bent(keep, x); }
  bent(mid[0], -4, -4); bent(mid[1], 4, 4);
  const deck = (s, x0, x1, ox = 0) => { const L = x1 - x0, cx = (x0 + x1) / 2 - ox; s.add(box(L, 0.6, 3.2), Td, [cx, -0.35, 0]); for (let x = x0 + 0.3; x < x1; x += 0.7) s.add(box(0.3, 0.14, 2.6), wood, [x - ox, 0.02, 0]); for (const z of [-0.72, 0.72]) s.add(box(L, 0.12, 0.09), 0x8a8a8a, [cx, 0.18, z]); for (const sd of [-1, 1]) s.add(box(L, 0.12, 0.12), Td, [cx, 0.9, sd * 1.55]); };
  deck(keep, -BR - 8, -8); deck(keep, 8, BR + 8); deck(mid[0], -8, 0, -4); deck(mid[1], 0, 8, 4);
  for (const sd of [-1, 1]) for (let x = -BR - 7; x < BR + 8; x += 2) { if (Math.abs(x) < 8.2) continue; keep.add(box(0.12, 0.8, 0.12), Td, [x, 0.5, sd * 1.55]); }
  for (const s of mid) for (const sd of [-1, 1]) for (let x = -3; x <= 3; x += 2) s.add(box(0.12, 0.8, 0.12), Td, [x, 0.5, sd * 1.55]);
  for (const x of [-1.2, 0.4, 1.6]) mid[x < 0 ? 0 : 1].add(dynamiteGeo(), 0xc8282a, [x - (x < 0 ? -4 : 4), -0.5, 1.7], [0, 0, PI / 2], [2.2, 2.2, 2.2]);
  return { keep: keep.geo(), mid: mid.map(m => m.geo()) };
}
export function plungerGeo() { // the detonator box and its T handle (the handle is its own piece: it goes down)
  const b = shapes(), h = shapes();
  b.add(box(0.9, 0.55, 0.6), grain(0x8a5a32, 0.15), [0, 0.28, 0]).add(box(0.95, 0.06, 0.65), 0x5a3a22, [0, 0.57, 0]).add(box(0.6, 0.18, 0.02), 0xc8282a, [0, 0.3, 0.31]);
  h.add(cyl(0.05, 0.05, 0.9, 8), 0x8a8a8a, [0, 0.45, 0]).add(cyl(0.06, 0.06, 0.8, 8), 0x2a2a2a, [0, 0.9, 0], [0, 0, PI / 2]);
  return { box: b.geo(), handle: h.geo() };
}

// ================= Dry Gulch: Main Street runs along x from 0 to 100 (z from -7 to 7); the church is at the far end =================
// Every spot a deputy can pop up from: windows, doors, rooftops, barrels. [x, y, z, kind]
export const POPS = [];
export const BUILDINGS = [ // name, x0, x1, side (-1 north, +1 south), storeys, colour, sign
  ['STORE', 9, 19, -1, 1, 0xb88a5a, 'GENERAL STORE'], ['BANK', 20, 30, -1, 2, 0xa84a3a, 'BANK'], ['HOTEL', 31, 44, -1, 2, 0x6a8aa0, 'HOTEL'], ['SHERIFF', 45, 53, -1, 1, 0xc9a26a, 'SHERIFF'], ['JAIL', 54, 61, -1, 1, 0x8a8a8a, 'JAIL'],
  ['SALOON', 9, 23, 1, 2, 0x9a5a3a, 'SALOON'], ['BARBER', 24, 30, 1, 1, 0xd8c8a8, 'BARBER'], ['UNDERTAKER', 31, 39, 1, 1, 0x5a5a62, 'UNDERTAKER'], ['STABLE', 40, 52, 1, 1, 0x9a6a3a, 'LIVERY'], ['GUNS', 53, 61, 1, 1, 0x7a6a5a, 'GUNSMITH'],
];
export function townGeo() {
  POPS.length = 0;
  const s = shapes(), wood = c => grain(c, 0.1), dirt = (x, y, z) => lerpC(0xc8945a, 0xd9a86e, hash(x, 0, z) * 0.6 + Math.sin(z * 0.6) * 0.1);
  s.add(box(160, 0.2, 60), dirt, [40, -0.1, 0]);
  for (const [, x0, x1, sd, st, col] of BUILDINGS) {
    const L = x1 - x0, cx = (x0 + x1) / 2, H = st === 2 ? 7.2 : 4.4, d = 8, fz = sd * 9, bz = fz + sd * d / 2;
    s.add(box(L, H, d), wood(col), [cx, H / 2, bz]).add(box(L + 0.3, 0.3, d + 0.3), 0x3a2a1e, [cx, H, bz]);
    s.add(box(L, 1.6, 0.3), wood(col), [cx, H + 0.8, fz]).add(box(L + 0.2, 0.18, 0.4), 0x3a2a1e, [cx, H + 1.65, fz]); // the false front
    s.add(box(L, 0.25, 2.6), wood(0x8a6a44), [cx, 0.12, fz - sd * 1.3]).add(box(L, 0.12, 2.8), wood(0x6a4a2e), [cx, 3.3, fz - sd * 1.4], [sd * 0.08, 0, 0]); // porch and awning
    for (let x = x0 + 0.3; x <= x1 - 0.2; x += L / Math.max(2, Math.round(L / 3.2))) s.add(box(0.16, 3.2, 0.16), 0x5a3a22, [x, 1.7, fz - sd * 2.6]);
    const door = cx + (L > 9 ? -1.5 : 0); s.add(box(1.4, 2.4, 0.1), 0x2a1a10, [door, 1.45, fz - sd * 0.05]); POPS.push([door, 0.25, fz - sd * 0.4, 'door']);
    for (let x = x0 + 1.4; x < x1 - 1; x += 2.6) { if (Math.abs(x - door) < 1.4) continue; s.add(box(1.2, 1.3, 0.1), 0x1a1410, [x, 2.0, fz - sd * 0.05]).add(box(1.4, 0.12, 0.16), 0xe8dcc0, [x, 1.3, fz - sd * 0.08]); POPS.push([x, 0.9, fz - sd * 0.3, 'win']); }
    if (st === 2) { s.add(box(L, 0.2, 1.6), wood(0x6a4a2e), [cx, 4.4, fz - sd * 0.8]).add(box(L, 0.7, 0.08), 0x5a3a22, [cx, 4.85, fz - sd * 1.6]); for (let x = x0 + 1.6; x < x1 - 1; x += 3.0) { s.add(box(1.1, 1.6, 0.1), 0x1a1410, [x, 5.6, fz - sd * 0.05]); POPS.push([x, 4.5, fz - sd * 0.6, 'win']); } }
    POPS.push([cx + (L > 9 ? 2 : 0), H + 1.6, fz, 'roof']);
  }
  // the saloon's swing doors and the church at the end, with a clock
  s.add(box(1.4, 1.2, 0.08), 0xd4a060, [14.5, 1.4, 8.6]);
  const ch = 100; s.add(box(12, 6.5, 10), wood(0xe8e0d0), [ch, 3.25, 0]).add(box(12.5, 0.3, 10.5), 0x5a3a2a, [ch, 6.6, 0], [0, 0, 0]).add(cone(7.5, 3.5, 4), 0x5a3a2a, [ch, 8.5, 0], [0, PI / 4, 0], [1, 1, 0.75]);
  s.add(box(3.6, 9, 3.6), wood(0xe8e0d0), [ch - 6.4, 4.5, 0]).add(cone(2.9, 4.5, 4), 0x5a3a2a, [ch - 6.4, 11.2, 0], [0, PI / 4, 0]).add(box(0.2, 1.8, 0.2), 0x222222, [ch - 6.4, 14.2, 0]).add(box(0.2, 0.2, 1.0), 0x222222, [ch - 6.4, 14.5, 0]);
  s.add(cyl(1.1, 1.1, 0.1, 24), 0xf3efe6, [ch - 8.25, 7.0, 0], [0, 0, PI / 2]).add(cyl(1.2, 1.2, 0.06, 24), 0x3a2a1a, [ch - 8.22, 7.0, 0], [0, 0, PI / 2]).add(box(2, 2.6, 0.1), 0x3a2414, [ch - 8.3, 1.3, 0], [0, PI / 2, 0]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; s.add(box(0.06, 0.16, 0.05), 0x222222, [ch - 8.32, 7.0 + Math.cos(a) * 0.9, Math.sin(a) * 0.9], [a, 0, 0]); }
  s.add(box(0.5, 0.6, 0.5), 0x2a2a2a, [ch - 6.4, 10.2, 0]); // the bell's housing
  // a water tower, a well, troughs, barrels and a wagon, hitching rails
  const wt = [65, 12.5]; for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) s.add(box(0.3, 7, 0.3), 0x5a3a22, [wt[0] + dx, 3.5, wt[1] + dz]); s.add(cyl(2.2, 2.2, 3, 16), wood(0x8a6a44), [wt[0], 8.5, wt[1]]).add(cone(2.5, 1.4, 16), 0x5a3a22, [wt[0], 10.7, wt[1]]);
  s.add(box(3.4, 0.15, 1.3), wood(0x6a4a2e), [wt[0], 6.95, wt[1] - 2.6]).add(box(3.4, 0.08, 0.08), 0x3a2a1e, [wt[0], 7.9, wt[1] - 3.2]); POPS.push([wt[0], 7.05, wt[1] - 2.5, 'tower']); // a deputy on the water tower's catwalk
  POPS.push([70.9, 0, -4.0, 'crate'], [70.9, 0, -2.5, 'crate'], [70.9, 0, 3.2, 'crate'], [80.9, 0, -2.2, 'crate'], [80.9, 0, 0.2, 'crate'], [80.9, 0, 4.0, 'crate'], [91.2, 0.25, 0, 'door']); // behind the barricade (barricadeGeo) and the church door
  for (const [x, z] of [[18, -6.5], [27, 6.3], [41, -6.4], [49, 6.4]]) s.add(box(2.4, 0.6, 0.8), wood(0x6a4a2e), [x, 0.3, z]).add(box(2.2, 0.08, 0.6), 0x4f8fbf, [x, 0.58, z]);
  for (const [x, z] of [[12, -6], [12.8, -6.3], [24, 6.2], [36, -6.2], [44.5, 6.4], [62, -6.3]]) s.add(cyl(0.42, 0.42, 1.0, 12), wood(0x8a5a32), [x, 0.5, z]).add(cyl(0.44, 0.44, 0.06, 12), 0x333333, [x, 0.75, z]);
  for (const [x, z] of [[16, 7.0], [33, -7.0], [46, 7.0]]) s.add(box(3, 0.1, 0.1), 0x5a3a22, [x, 1.0, z]).add(box(0.12, 1.0, 0.12), 0x5a3a22, [x - 1.4, 0.5, z]).add(box(0.12, 1.0, 0.12), 0x5a3a22, [x + 1.4, 0.5, z]);
  for (const x of [32, 33.5, 35]) s.add(box(0.7, 2.1, 0.3), 0x3a2a1e, [x, 1.15, 7.4], [-0.2, 0, 0]); // coffins outside the undertaker's
  return s.geo();
}
// the law's last stand down the end of Main Street: crates and barrels, a wagon on its side, hay (shown only for the street fight: high noon needs the street clear)
export function barricadeGeo() {
  const s = shapes(), wood = c => grain(c, 0.1);
  const crate = grain(0xa07040, 0.15);
  for (const [x, y, z, r] of [[70, 0.55, -4.6, 0.1], [70, 0.55, -3.5, -0.05], [70.1, 1.6, -4.0, 0.3], [70, 0.55, 2.7, 0.2], [70, 0.55, 3.8, -0.1]]) s.add(box(1.1, 1.1, 1.1), crate, [x, y, z], [0, r, 0]);
  for (const [x, z] of [[69.8, -2.4], [69.9, 1.7], [70.2, 4.9]]) s.add(cyl(0.45, 0.45, 1.1, 12), wood(0x8a5a32), [x, 0.55, z]).add(cyl(0.47, 0.47, 0.06, 12), 0x333333, [x, 0.8, z]);
  s.add(box(1.0, 1.5, 4.4), wood(0x7a5232), [80, 0.75, -1.0], [0, 0, 0.12]); for (const z of [-2.6, 0.6]) s.add(new THREE.TorusGeometry(0.62, 0.07, 6, 16), 0x3a2a1a, [79.4, 1.2, z], [0, PI / 2, 0]);
  for (const [z, r] of [[3.4, 0.1], [4.6, -0.2]]) s.add(box(1.2, 1.0, 1.0), 0xd9b25a, [80, 0.5, z], [0, r, 0]);
  return s.geo();
}
// cover in the street: a wagon, a trough, a well (each across the street, long along z)
export function coverGeo(k) {
  const s = shapes(), W = grain(0x8a5a32, 0.12);
  if (k === 'wagon') { s.add(box(2.2, 0.9, 5.2), W, [0, 1.2, 0]).add(box(2.3, 0.12, 5.3), 0x5a3a22, [0, 0.72, 0]); for (const z of [-2, 2]) for (const sd of [-1, 1]) s.add(new THREE.TorusGeometry(0.62, 0.07, 6, 16), 0x3a2a1a, [sd * 1.2, 0.62, z], [0, PI / 2, 0]); for (let i = 0; i < 4; i++) s.add(box(0.7, 0.7, 0.7), grain(0xa07040, 0.15), [0.2, 1.95, -1.6 + i * 1.05], [0, i, 0]); }
  else if (k === 'trough') { s.add(box(1.2, 1.0, 5.4), W, [0, 0.5, 0]).add(box(1.0, 0.06, 5.2), 0x4f8fbf, [0, 0.96, 0]); for (const z of [-2.8, 2.8]) s.add(box(1.4, 1.2, 0.5), grain(0xa07040, 0.15), [0.1, 0.6, z]); s.add(box(0.8, 0.8, 0.8), grain(0xa07040, 0.15), [-0.3, 1.4, -2.2], [0, 0.4, 0]); }
  else { s.add(cyl(1.4, 1.5, 1.1, 18), grain(0x9a8a7a, 0.2), [0, 0.55, 0]).add(cyl(1.2, 1.2, 0.1, 18), 0x22313a, [0, 1.08, 0]); for (const z of [-1.3, 1.3]) s.add(box(0.2, 1.5, 0.2), 0x5a3a22, [0, 1.35, z]); s.add(cyl(0.07, 0.07, 2.8, 8), 0x3a2a1e, [0, 2.05, 0], [PI / 2, 0, 0]).add(cyl(0.22, 0.18, 0.35, 10), 0x6a4a2e, [0, 1.6, 0.3]); for (const sd of [-1, 1]) s.add(box(1.2, 1.0, 1.5), grain(0xa07040, 0.15), [0.1, 0.5, sd * 2.4], [0, sd * 0.3, 0]); }
  return s.geo();
}
export function stationGeo() { // the end of the line: a buffer stop, a little station and a platform (the track ends at x = -6)
  const s = shapes(), W = grain(0x9a6a3a, 0.1);
  s.add(box(1.2, 1.4, 3.0), 0xb3261e, [-5.4, 0.7, 0]).add(box(0.4, 0.4, 3.2), 0x2a2a2a, [-6.05, 1.1, 0]);
  s.add(box(14, 0.8, 4), W, [-16, 0.4, 4.6]).add(box(8, 4, 3), grain(0xc9a26a, 0.1), [-14, 2.8, 7.2]).add(box(9, 0.25, 4.6), 0x5a3a22, [-14, 4.9, 6.8], [0.12, 0, 0]);
  for (let x = -20; x <= -8; x += 3) s.add(box(0.16, 3, 0.16), 0x5a3a22, [x, 2.3, 2.9]);
  return s.geo();
}
// the signs, painted once on one canvas, and planes that show a part of it (one draw call for every sign in the game)
export const SIGNS = ['IRON DUCHESS', 'GOLD EXPRESS', 'SIDEWINDER LINE', 'GENERAL STORE', 'BANK', 'HOTEL', 'SHERIFF', 'JAIL', 'SALOON', 'BARBER', 'UNDERTAKER', 'LIVERY', 'GUNSMITH', 'DRY GULCH', 'WANTED', 'THE LAW'];
export function signPlanes(list) { // list: [{ i (index in SIGNS), p: [x,y,z], ry, w, h }] -> one geometry with the uvs of each sign
  const geos = list.map(({ i, p, ry = 0, w, h }) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, row = i % 16, v0 = 1 - (row + 1) / 16, v1 = 1 - row / 16;
    for (let k = 0; k < uv.count; k++) uv.setY(k, v0 + uv.getY(k) * (v1 - v0));
    g.applyMatrix4(_m4.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1))); return g;
  });
  const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); return g;
}

// ================= small things for hands and sets =================
export function shovelGeo() { // a coal shovel held at the top of its shaft; it hangs along -y from the hand
  const s = shapes(); s.add(cyl(0.03, 0.03, 1.1, 8), 0x8a5a32, [0, -0.42, 0]).add(box(0.12, 0.06, 0.06), 0x5a3a22, [0, 0.12, 0]).add(box(0.3, 0.34, 0.04), 0x6a6e74, [0, -1.1, 0.05], [0.3, 0, 0]);
  return s.geo();
}
export function bottleGeo() { const s = shapes(); s.add(cyl(0.07, 0.07, 0.22, 10), 0x3a7a3a, [0, 0.11, 0]).add(cyl(0.025, 0.06, 0.1, 8), 0x3a7a3a, [0, 0.27, 0]).add(box(0.1, 0.07, 0.01), 0xf0e2b8, [0, 0.1, 0.07]); return s.geo(); }
// THE ROOF's hazards: a low timber bridge over the track and a water tower with its spout swung over the track.
// Both stand at x = 0 of their own; the beam's underside is at ROOF + 1.05
export function lowBridgeGeo() {
  const s = shapes(), W = grain(0x6a4a2e, 0.15), St = (x, y, z) => lerpC(0x8a7a6a, 0xb0a090, hash(x, y, z));
  for (const sd of [-1, 1]) s.add(box(2.6, ROOF + 3.6, 2.2), St, [0, (ROOF + 3.6) / 2, sd * 5.2]);
  s.add(box(1.6, 0.7, 12.6), W, [0, ROOF + 1.4, 0]).add(box(1.9, 0.3, 12.8), 0x4a3220, [0, ROOF + 1.9, 0]);
  for (let z = -4.5; z <= 4.5; z += 1.5) s.add(box(0.2, 1.4, 0.2), 0x4a3220, [0, ROOF + 2.6, z]);
  s.add(box(1.7, 0.18, 12.6), 0x4a3220, [0, ROOF + 3.3, 0]).add(box(1.4, 0.5, 0.06), 0xf2c94a, [0.82, ROOF + 1.4, 0], [0, PI / 2, 0]);
  return s.geo();
}
export function waterTowerGeo() {
  const s = shapes(), W = grain(0x8a6a44, 0.12), z0 = -5.5;
  for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) s.add(box(0.3, 8, 0.3), 0x5a3a22, [dx, 4, z0 + dz]);
  s.add(cyl(2.2, 2.2, 3, 16), W, [0, 9.5, z0]).add(cone(2.5, 1.4, 16), 0x5a3a22, [0, 11.7, z0]);
  for (let y = 8.3; y < 11; y += 0.9) s.add(cyl(2.24, 2.24, 0.08, 16, true), 0x3a3a3a, [0, y, z0]);
  s.add(box(0.5, 0.5, 6.2), 0x4a3220, [0, ROOF + 1.3, z0 + 3.1]).add(cyl(0.3, 0.2, 0.6, 10), 0x3a3a3a, [0, ROOF + 1.05, 0.6]);
  return s.geo();
}
// THE SPLIT's hill: a campfire ring, logs to sit on, a pile of gold on a blanket
export function campGeo() {
  const s = shapes(), St = (x, y, z) => lerpC(0x6a6058, 0x9a9088, hash(x, y, z));
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; s.add(new THREE.IcosahedronGeometry(0.22, 0), St, [Math.cos(a) * 0.7, 0.12, Math.sin(a) * 0.7]); }
  for (let i = 0; i < 4; i++) s.add(cyl(0.07, 0.08, 1.0, 7), 0x5a3a22, [0, 0.25, 0], [0.9, i * PI / 2, 0]);
  s.add(box(2.6, 0.03, 1.8), 0x8a2a2a, [3.2, 0.02, 0]).add(box(2.5, 0.035, 0.1), 0xe8dcc0, [3.2, 0.03, 0.6]);
  for (let i = 0; i < 26; i++) { const r = hash(i, 3, 1), a = hash(i, 5, 2) * PI * 2, h = Math.floor(i / 9); s.add(box(0.42, 0.14, 0.2), 0xffd23a, [3.2 + Math.cos(a) * r * (0.9 - h * 0.25), 0.1 + h * 0.15, Math.sin(a) * r * (0.6 - h * 0.18)], [0, a, 0]); }
  for (const [x, z, ry] of [[-1.9, 0.3, 0.3], [0.2, 2.0, 1.4], [0.4, -2.0, -1.2]]) s.add(cyl(0.22, 0.24, 2.2, 9), grain(0x7a5232, 0.15), [x, 0.22, z], [0, ry, PI / 2]);
  return s.geo();
}
export function flameGeo() { const s = shapes(); s.add(cone(0.32, 0.9, 8), 0xffffff, [0, 0.45, 0]).add(cone(0.2, 0.6, 7), 0xffffff, [0.12, 0.3, 0.1]); return s.geo(); }
