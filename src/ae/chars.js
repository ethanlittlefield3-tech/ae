// ---------- AE characters: a goofy body from a head, arms and legs, all on one skeleton ----------
// Every part is built from simple shapes, then baked: the shapes of one rigid piece become ONE mesh with its colours
// in the vertices, and every character shares ONE material. A character is about 8 draw calls however silly it looks.
//   const ch = makeChar({ head: 3, arms: 1, legs: 2, color: 0 });  scene.add(ch.root);  ch.st.move = 'run';  ch.update(t, dt)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cleanFace, drawFace, STOCK } from './face.js';

const PI = Math.PI;
export const COLORS = ['#FF6A2B', '#FFD23A', '#57D26B', '#3AA8FF', '#B07CFF', '#FF6FB5', '#EDF3EA'];
export const COLOR_NAMES = ['Ember', 'Mustard', 'Lime', 'Sky', 'Grape', 'Bubblegum', 'Ghost'];
export const SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });

const G = {
  sph: (r, w = 16, h = 11) => new THREE.SphereGeometry(r, w, h),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  cyl: (rt, rb, h, s = 14) => new THREE.CylinderGeometry(rt, rb, h, s),
  cap: (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12),
  cone: (r, h, s = 14) => new THREE.ConeGeometry(r, h, s),
  tor: (r, t, a = PI * 2) => new THREE.TorusGeometry(r, t, 6, 18, a),
};
// a shape with a colour. keep: a real material of its own (glass), left out of the bake
export function P(geo, color, pos, o) {
  const keep = color && color.isMaterial, me = new THREE.Mesh(geo, keep ? color : SKIN);
  if (!keep) me.userData.col = color && color.isColor ? color : new THREE.Color(color); else me.userData.keep = true;
  if (pos) me.position.set(pos[0], pos[1], pos[2]);
  if (o) { if (o.s) me.scale.set(o.s[0], o.s[1], o.s[2]); if (o.r) me.rotation.set(o.r[0], o.r[1], o.r[2]); }
  return me;
}
export function Gp(...kids) { const g = new THREE.Group(); kids.forEach(k => g.add(k)); return g; }
const at = (g, x, y, z) => { g.position.set(x, y, z); return g; };

// Bake everything rigid under `root` into one mesh. `movers` are sub-groups that move on their own: each is baked by itself.
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _c = new THREE.Color();
export function bake(root, movers = [], { shadows = true } = {}) {
  root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert(); const inv = _inv.clone(), geos = [], kill = [];
  const walk = o => {
    for (const ch of o.children) {
      if (movers.includes(ch)) continue;
      if (ch.isMesh && !ch.userData.keep && !ch.userData.baked) {
        // copy only what the merge keeps (a geometry's own clone() first builds a fresh default box/cylinder, then throws it away)
        const src = ch.geometry, g = new THREE.BufferGeometry(), np = src.attributes.position.count;
        g.setAttribute('position', src.attributes.position.clone()); if (src.attributes.normal) g.setAttribute('normal', src.attributes.normal.clone());
        if (src.index) g.setIndex(src.index.clone()); else { const ix = new (np > 65535 ? Uint32Array : Uint16Array)(np); for (let i = 0; i < np; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
        g.applyMatrix4(_m.multiplyMatrices(inv, ch.matrixWorld));
        const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.copy(ch.userData.col); // (a THREE.Color made from a hex number is already in the renderer's working colours)
        for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g); kill.push(ch);
      }
      walk(ch);
    }
  };
  walk(root);
  for (const k of kill) { for (const c of [...k.children]) k.parent.attach(c); k.parent.remove(k); k.geometry.dispose(); }
  if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos, false), SKIN); m.userData.baked = true; m.castShadow = shadows; m.receiveShadow = false; root.add(m); geos.forEach(g => g.dispose()); }
  for (const mv of movers) if (mv && mv.parent) bake(mv, movers.filter(x => x !== mv), { shadows });
  return root;
}

// two googly eyes: the whites are part of the head, the pupils jiggle together as one piece
function eyes(g, y, z, gap = 0.11, r = 0.075, white = 0xffffff, { k = 1, dx = 0, ps = [1, 1, 1] } = {}) {
  const pg = new THREE.Group(); pg.userData.r = r * k;
  for (const s of [-1, 1]) {
    g.add(P(G.sph(r * k), white, [s * gap + dx, y, z]));
    pg.add(P(G.sph(r * 0.52 * k, 10, 8), 0x111111, [s * gap + dx, y, z + r * 0.6 * k], { s: ps }));
  }
  g.add(pg); return pg;
}
const smile = (g, y, z, w = 0.07, dx = 0) => g.add(P(G.tor(w, 0.013, PI), 0x1a1a1a, [dx, y, z], { r: [0, 0, PI] }));

/* ---------- parts: 13 heads, 14 arms, 14 legs. make() answers { g, pupils, movers, tick }. New parts go at the end of
   their list: a body is kept as numbers (on the phone, in the night's save), so a part never changes its place. ---------- */
export const HEADS = [
  { name: 'Plain ball', make(c) { const g = Gp(P(G.sph(0.3, 20, 14), c.skin, [0, 0.28, 0])); const p = eyes(g, 0.34, 0.25); smile(g, 0.2, 0.27); return { g, p }; } },
  { name: 'Fishbowl', make() {
    const g = new THREE.Group();
    g.add(P(G.sph(0.32, 20, 14), new THREE.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false }), [0, 0.3, 0]));
    g.add(P(new THREE.SphereGeometry(0.29, 18, 10, 0, PI * 2, PI * 0.42, PI * 0.58), 0x2f7fe0, [0, 0.3, 0]));
    g.add(P(G.tor(0.17, 0.025), 0xdff4ff, [0, 0.58, 0], { r: [PI / 2, 0, 0] }));
    const fish = Gp(P(G.sph(0.07, 10, 8), 0xff8a1f, null, { s: [1.5, 1, 0.7] }), P(G.cone(0.05, 0.09, 8), 0xff8a1f, [-0.13, 0, 0], { r: [0, 0, -PI / 2] }), P(G.sph(0.018, 6, 5), 0x111111, [0.07, 0.02, 0.04]));
    fish.position.z = 0.2; const orbit = at(Gp(fish), 0, 0.5, 0); g.add(orbit);
    const p = eyes(g, 0.38, 0.29, 0.11, 0.07);
    return { g, p, movers: [orbit], tick(t) { orbit.rotation.y = t * 1.5; } };
  } },
  { name: 'Traffic cone', make() {
    const g = Gp(P(G.box(0.56, 0.05, 0.56), 0xff7a1a, [0, 0.025, 0]), P(G.cyl(0.05, 0.24, 0.62), 0xff7a1a, [0, 0.36, 0]), P(G.cyl(0.125, 0.161, 0.12), 0xf4f4f4, [0, 0.38, 0]));
    const p = eyes(g, 0.2, 0.185, 0.075, 0.06); return { g, p };
  } },
  { name: 'Toaster', make() {
    const g = Gp(P(G.box(0.58, 0.4, 0.34), 0xc9d1d6, [0, 0.22, 0]), P(G.box(0.04, 0.08, 0.06), 0x1a1a1a, [0.31, 0.28, 0]));
    for (const s of [-1, 1]) g.add(P(G.box(0.4, 0.02, 0.07), 0x222222, [0, 0.421, s * 0.08]));
    const toast = Gp(P(G.box(0.34, 0.3, 0.045), 0xd9a55a, [0, 0, -0.08]), P(G.box(0.34, 0.3, 0.045), 0xd9a55a, [0, 0, 0.08])); toast.position.y = 0.4; g.add(toast);
    const p = eyes(g, 0.27, 0.17, 0.12, 0.075); smile(g, 0.13, 0.175);
    return { g, p, movers: [toast], tick(t) { toast.position.y = 0.36 + Math.abs(Math.sin(t * 2)) * 0.13; } };
  } },
  { name: 'Potato', make() {
    const g = Gp(P(G.sph(0.3, 18, 12), 0xb98a4e, [0, 0.35, 0], { s: [1, 1.25, 0.92] }), P(G.cone(0.03, 0.12, 6), 0x6dbb45, [0.08, 0.74, 0], { r: [0, 0, -0.4] }));
    [[-0.2, 0.2, 0.2], [0.22, 0.5, 0.14], [-0.1, 0.62, 0.15], [0.15, 0.15, 0.2]].forEach(v => g.add(P(G.sph(0.03, 6, 5), 0x8a6234, v)));
    const p = eyes(g, 0.42, 0.25, 0.1, 0.07, 0xffffff, { k: 1.2 }); smile(g, 0.24, 0.27, 0.05);
    return { g, p };
  } },
  { name: 'Old TV', make() {
    const g = Gp(P(G.box(0.62, 0.46, 0.4), 0x6b4a2f, [0, 0.27, 0]), P(G.box(0.42, 0.32, 0.02), 0xa8ecff, [-0.06, 0.27, 0.2]),
      P(G.cyl(0.03, 0.03, 0.03), 0x222222, [0.24, 0.36, 0.2], { r: [PI / 2, 0, 0] }), P(G.cyl(0.03, 0.03, 0.03), 0x222222, [0.24, 0.25, 0.2], { r: [PI / 2, 0, 0] }),
      P(G.cyl(0.01, 0.01, 0.36, 6), 0xbbbbbb, [-0.09, 0.66, 0], { r: [0, 0, 0.45] }), P(G.cyl(0.01, 0.01, 0.36, 6), 0xbbbbbb, [0.09, 0.66, 0], { r: [0, 0, -0.45] }));
    const p = eyes(g, 0.3, 0.2, 0.1, 0.065, 0xffffff, { dx: -0.06 }); smile(g, 0.17, 0.215, 0.055, -0.06);
    return { g, p };
  } },
  { name: 'Eyeball', make() {
    const eye = Gp(P(G.sph(0.33, 22, 16), 0xf7f7f2, null), P(G.sph(0.17, 14, 10), 0x2a7fff, [0, 0, 0.22], { s: [1, 1, 0.75] }), P(G.sph(0.085, 10, 8), 0x0a0a0a, [0, 0, 0.31], { s: [1, 1, 0.5] }));
    eye.position.y = 0.33; const g = Gp(eye);
    return { g, p: null, movers: [eye], tick(t) { eye.rotation.y = Math.sin(t * 1.3) * 0.32; eye.rotation.x = Math.sin(t * 0.9) * 0.16; } };
  } },
  { name: 'Cactus', make() {
    const gr = 0x3fa34d;
    const g = Gp(P(G.cap(0.2, 0.3), gr, [0, 0.35, 0]), P(G.cap(0.065, 0.1), gr, [-0.27, 0.3, 0], { r: [0, 0, PI / 2] }), P(G.cap(0.06, 0.1), gr, [-0.33, 0.4, 0]),
      P(G.cap(0.065, 0.1), gr, [0.27, 0.42, 0], { r: [0, 0, PI / 2] }), P(G.cap(0.06, 0.1), gr, [0.33, 0.52, 0]), P(G.sph(0.07, 8, 6), 0xff6fb5, [0, 0.72, 0]));
    const p = eyes(g, 0.42, 0.17, 0.085, 0.06); smile(g, 0.3, 0.195, 0.05); return { g, p };
  } },
  { name: 'Disco ball', make() {
    const geo = new THREE.IcosahedronGeometry(0.3, 1); geo.computeVertexNormals();
    const ball = Gp(P(geo, 0xe6edf5)); ball.position.y = 0.3;
    const g = Gp(ball, P(G.cyl(0.04, 0.04, 0.06), 0x888888, [0, 0.62, 0]), P(G.box(0.44, 0.11, 0.06), 0x0a0a0a, [0, 0.34, 0.27]));
    return { g, p: null, movers: [ball], tick(t) { ball.rotation.y = t * 1.2; } };
  } },
  { name: 'Bucket', make() {
    const g = Gp(P(G.cyl(0.22, 0.3, 0.46), 0xd83a3a, [0, 0.25, 0]), P(G.tor(0.3, 0.018), 0xb02a2a, [0, 0.03, 0], { r: [PI / 2, 0, 0] }), P(G.tor(0.23, 0.012, PI), 0xcccccc, [0, 0.46, 0]));
    for (const s of [-1, 1]) g.add(P(G.sph(0.085, 10, 8), 0x0a0a0a, [s * 0.1, 0.29, 0.215], { s: [1, 1, 0.35] }));
    const p = eyes(g, 0.29, 0.225, 0.1, 0.05); return { g, p };
  } },
  { name: 'Cat', make() {
    const fur = 0xf0a04b;
    const g = Gp(P(G.sph(0.29, 18, 12), fur, [0, 0.28, 0], { s: [1.1, 0.95, 1] }), P(G.cone(0.1, 0.18, 4), fur, [-0.18, 0.56, 0]), P(G.cone(0.1, 0.18, 4), fur, [0.18, 0.56, 0]),
      P(G.sph(0.07, 8, 6), 0xfff4e6, [-0.05, 0.2, 0.25]), P(G.sph(0.07, 8, 6), 0xfff4e6, [0.05, 0.2, 0.25]), P(G.sph(0.028, 6, 5), 0xff7fa0, [0, 0.25, 0.31]));
    for (const s of [-1, 1]) for (const a of [-0.2, 0, 0.2]) g.add(P(G.cyl(0.004, 0.004, 0.22, 4), 0xffffff, [s * 0.2, 0.21, 0.26], { r: [0, 0, PI / 2 + a * s] }));
    const p = eyes(g, 0.36, 0.24, 0.11, 0.065, 0xd8f25a, { ps: [0.45, 1.5, 1] }); return { g, p };
  } },
  { name: 'Hot dog', make() {
    const g = Gp(P(G.cap(0.16, 0.36), 0xe0b070, [0, 0.2, 0], { r: [0, 0, PI / 2], s: [0.85, 1, 1.15] }), P(G.cap(0.1, 0.56), 0xb5452c, [0, 0.31, 0], { r: [0, 0, PI / 2] }));
    for (let i = 0; i < 11; i++) g.add(P(G.sph(0.028, 6, 5), 0xffd21f, [-0.25 + i * 0.05, 0.405, i % 2 ? 0.035 : -0.035]));
    const p = eyes(g, 0.32, 0.09, 0.1, 0.05); return { g, p };
  } },
  // the face its player drew on the phone (face.js), on a paper plate tied round a plain head: one picture, one more draw call
  { name: 'Your drawing', drawn: true, make(c) {
    const g = Gp(P(G.sph(0.29, 20, 14), c.skin, [0, 0.3, 0]), P(G.tor(0.3, 0.024), 0xefe9dc, [0, 0.3, 0.3]), P(G.tor(0.296, 0.009), 0xcfc6b4, [0, 0.36, 0], { r: [PI / 2 - 0.25, 0, 0] }));
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
    x.fillStyle = '#fbf7ee'; x.fillRect(0, 0, 256, 256); drawFace(x, c.face || STOCK, 256);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    g.add(P(new THREE.CircleGeometry(0.3, 30), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 }), [0, 0.3, 0.31]));
    return { g, p: null };
  } },
];

export const ARMS = [
  { name: 'Noodle', floppy: 1.5, make(c) { return { g: Gp(P(G.cyl(0.035, 0.035, 0.62, 8), c.skin, [0, -0.31, 0]), P(G.sph(0.07, 10, 8), c.skin, [0, -0.64, 0])), len: 0.64 }; } },
  { name: 'Buff', make(c) { return { g: Gp(P(G.sph(0.15, 12, 9), c.skin, [0, -0.02, 0]), P(G.sph(0.15, 12, 9), c.skin, [0, -0.2, 0], { s: [1, 1.2, 1] }), P(G.cap(0.085, 0.16), c.skin, [0, -0.42, 0]), P(G.sph(0.12, 10, 8), c.skin, [0, -0.6, 0])), len: 0.6 }; } },
  { name: 'T-rex', swing: 0.35, make(c) {
    const inner = Gp(P(G.cap(0.05, 0.1), c.skin, [0, -0.1, 0]), P(G.cone(0.018, 0.07, 6), 0xf4f4f4, [-0.025, -0.21, 0], { r: [PI, 0, 0] }), P(G.cone(0.018, 0.07, 6), 0xf4f4f4, [0.025, -0.21, 0], { r: [PI, 0, 0] }));
    inner.rotation.x = -1.1; return { g: Gp(inner), len: 0.2 };
  } },
  { name: 'Robot claws', make(c, s) {
    const claw = Gp(P(G.box(0.03, 0.16, 0.06), 0xd83a3a, [-0.05, -0.08, 0], { r: [0, 0, -0.3] }), P(G.box(0.03, 0.16, 0.06), 0xd83a3a, [0.05, -0.08, 0], { r: [0, 0, 0.3] })); claw.position.y = -0.54;
    const g = Gp(P(G.box(0.1, 0.26, 0.1), 0x8c9aa3, [0, -0.14, 0]), P(G.sph(0.07, 10, 8), 0xff6a2b, [0, -0.29, 0]), P(G.box(0.085, 0.24, 0.085), 0x8c9aa3, [0, -0.43, 0]), claw);
    return { g, len: 0.62, movers: [claw], tick(t) { claw.rotation.y = t * 3 + s; } };
  } },
  { name: 'Oven mitts', make(c, s) { return { g: Gp(P(G.cyl(0.045, 0.045, 0.4, 10), c.skin, [0, -0.2, 0]), P(G.cyl(0.09, 0.09, 0.06), 0xffffff, [0, -0.42, 0]), P(G.sph(0.14, 12, 9), 0xe04848, [0, -0.57, 0], { s: [1, 1.25, 0.6] }), P(G.sph(0.06, 8, 6), 0xe04848, [-s * 0.13, -0.5, 0])), len: 0.57 }; } },
  { name: 'Tentacles', make(c, s) {
    const segs = [], root = new THREE.Group(); let parent = root;
    for (let i = 0; i < 4; i++) { const sg = new THREE.Group(); sg.position.y = i ? -0.16 : -0.02; sg.add(P(G.sph(0.1 - i * 0.017, 10, 8), 0x8e5bd6, [0, -0.02, 0], { s: [1, 1.5, 1] })); parent.add(sg); parent = sg; segs.push(sg); }
    return { g: root, len: 0.6, movers: segs, tick(t) { segs.forEach((sg, i) => sg.rotation.z = Math.sin(t * 3 - i * 0.9 + s) * 0.3); } };
  } },
  { name: 'Foam fingers', make(c, s) { const f = 0xffd23a; return { g: Gp(P(G.cyl(0.04, 0.04, 0.36, 10), c.skin, [0, -0.18, 0]), P(G.box(0.24, 0.26, 0.08), f, [0, -0.47, 0]), P(G.box(0.08, 0.2, 0.08), f, [0, -0.7, 0]), P(G.box(0.07, 0.1, 0.08), f, [-s * 0.14, -0.42, 0])), len: 0.5 }; } },
  { name: 'Chicken wings', make(c, s) {
    const w = Gp(P(G.sph(0.2, 12, 9), 0xf5f1e6, [0, -0.3, 0], { s: [0.35, 1.6, 1] }));
    for (const z of [-0.1, 0, 0.1]) w.add(P(G.sph(0.09, 8, 6), 0xe9e2cf, [0, -0.58, z], { s: [0.3, 1.5, 1] }));
    return { g: Gp(w), len: 0.5, movers: [w], tick(t) { w.rotation.z = s * (0.1 + Math.abs(Math.sin(t * 6)) * 0.25); } };
  } },
  { name: 'Boxing gloves', make(c, s) {
    return { g: Gp(P(G.cyl(0.042, 0.042, 0.36, 10), c.skin, [0, -0.18, 0]), P(G.cyl(0.08, 0.075, 0.08), 0xf4f4f4, [0, -0.39, 0]),
      P(G.sph(0.15, 14, 10), 0xd62828, [0, -0.54, 0.01], { s: [1, 1.05, 1.15] }), P(G.sph(0.06, 8, 6), 0xd62828, [-s * 0.12, -0.47, 0.06])), len: 0.6 };
  } },
  { name: 'Lobster claws', make(c, s) {
    const red = 0xe2452c, top = Gp(P(G.cone(0.055, 0.24, 8), red, [0, -0.12, 0], { r: [PI, 0, 0], s: [1, 1, 0.6] })); top.position.set(0.04, -0.48, 0);
    const g = Gp(P(G.cap(0.055, 0.2), red, [0, -0.15, 0]), P(G.sph(0.1, 10, 8), red, [0, -0.42, 0], { s: [1.15, 1.3, 0.8] }), P(G.cone(0.05, 0.2, 8), red, [-0.045, -0.6, 0], { r: [PI, 0, 0], s: [1, 1, 0.6] }), top);
    return { g, len: 0.66, movers: [top], tick(t) { top.rotation.z = -0.12 - Math.max(0, Math.sin(t * 5 + s)) * 0.45; } };
  } },
  { name: 'Baguettes', make() {
    const g = Gp(P(G.cap(0.07, 0.5), 0xd9a05b, [0, -0.33, 0]));
    for (const y of [-0.18, -0.32, -0.46]) g.add(P(G.box(0.1, 0.018, 0.03), 0xa9702f, [0, y, 0.06], { r: [0, 0, 0.5] }));
    return { g, len: 0.66 };
  } },
  { name: 'Tube man', make(c, s) { // the waving balloon man outside a car lot: three pieces that flail on their own
    const segs = [], root = new THREE.Group(); let parent = root;
    for (let i = 0; i < 3; i++) { const sg = new THREE.Group(); sg.position.y = i ? -0.23 : -0.02; sg.add(P(G.cyl(0.055, 0.055, 0.24, 10), c.col, [0, -0.11, 0])); parent.add(sg); parent = sg; segs.push(sg); }
    parent.add(P(G.sph(0.065, 8, 6), c.col, [0, -0.24, 0]));
    return { g: root, len: 0.76, movers: segs, tick(t) { segs.forEach((sg, i) => { sg.rotation.z = Math.sin(t * 5.5 - i * 1.1 + s) * 0.55; sg.rotation.x = Math.sin(t * 3.7 - i * 0.8) * 0.3; }); } };
  } },
  { name: 'Hook hands', make(c, s) {
    return { g: Gp(P(G.cyl(0.042, 0.042, 0.4, 10), c.skin, [0, -0.2, 0]), P(G.cyl(0.07, 0.06, 0.1, 12), 0x2b2b2b, [0, -0.44, 0]), P(G.cyl(0.013, 0.013, 0.1, 6), 0xc9d1d6, [0, -0.53, 0]),
      P(G.tor(0.06, 0.014, PI * 1.25), 0xc9d1d6, [s * 0.06, -0.6, 0], { r: [0, s < 0 ? PI : 0, PI * 0.9] })), len: 0.62 };
  } },
  { name: 'Bananas', make(c, s) {
    const g = Gp(P(G.cyl(0.04, 0.04, 0.12, 8), c.skin, [0, -0.06, 0]));
    for (const [x, y, z, a] of [[0, -0.2, 0.02, 0.1], [0.02, -0.36, 0.05, 0.25], [0.06, -0.5, 0.1, 0.45]]) g.add(P(G.cap(0.06, 0.12), 0xf2d23c, [-s * x, y, z], { r: [a, 0, 0] }));
    g.add(P(G.cone(0.02, 0.05, 6), 0x5a3d1a, [-s * 0.08, -0.6, 0.14], { r: [PI - 0.5, 0, 0] }));
    return { g, len: 0.62 };
  } },
];

export const LEGS = [
  { name: 'Stubby', len: 0.34, make(c) { return { g: Gp(P(G.cap(0.09, 0.14), c.dark, [0, -0.14, 0]), P(G.sph(0.13, 10, 8), 0xe23a3a, [0, -0.27, 0.06], { s: [1, 0.6, 1.55] })) }; } },
  { name: 'Stilts', len: 1.05, make(c) { return { g: Gp(P(G.cap(0.085, 0.1), c.dark, [0, -0.1, 0]), P(G.cyl(0.03, 0.03, 0.86, 8), 0xb07a3c, [0, -0.6, 0]), P(G.box(0.1, 0.04, 0.16), 0x7a4a22, [0, -1.03, 0.02])) }; } },
  { name: 'Chicken legs', len: 0.56, make() {
    const g = Gp(P(G.sph(0.11, 10, 8), 0xf5f1e6, [0, -0.08, 0], { s: [1, 1.2, 1] }), P(G.cyl(0.025, 0.025, 0.38, 8), 0xf2b21d, [0, -0.34, 0]));
    for (const a of [-0.5, 0, 0.5]) { const toe = P(G.cone(0.022, 0.15, 6), 0xf2b21d, [Math.sin(a) * 0.07, -0.54, Math.cos(a) * 0.07], { r: [PI / 2, 0, 0] }); toe.rotation.z = -a; g.add(toe); }
    return { g };
  } },
  { name: 'Springs', len: 0.5, bounce: true, make() {
    const pts = []; for (let i = 0; i <= 60; i++) { const u = i / 60; pts.push(new THREE.Vector3(Math.cos(u * PI * 9) * 0.075, -u * 0.44, Math.sin(u * PI * 9) * 0.075)); }
    return { g: Gp(P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, 0.018, 5), 0xaab4bb), P(G.cyl(0.11, 0.11, 0.05), 0xe23a3a, [0, -0.47, 0])) };
  } },
  { name: 'Robot', len: 0.5, make() { const m = 0x8c9aa3; return { g: Gp(P(G.box(0.13, 0.2, 0.13), m, [0, -0.1, 0]), P(G.sph(0.06, 8, 6), 0xff6a2b, [0, -0.22, 0]), P(G.box(0.11, 0.2, 0.11), m, [0, -0.34, 0]), P(G.box(0.16, 0.07, 0.26), 0x39424a, [0, -0.465, 0.04])) }; } },
  { name: 'One wheel', len: 0.5, roll: true, make(c, s) {
    if (s > 0) return { g: new THREE.Group() };
    const wheel = Gp(P(G.tor(0.2, 0.05), 0x151515, null, { r: [0, PI / 2, 0] }), P(G.cyl(0.04, 0.04, 0.1, 10), 0xbbbbbb, null, { r: [0, 0, PI / 2] }));
    for (let i = 0; i < 3; i++) wheel.add(P(G.box(0.012, 0.38, 0.02), 0xbbbbbb, null, { r: [i * PI / 3, 0, 0] }));
    wheel.position.set(0.14, -0.26, 0);
    return { g: Gp(P(G.cyl(0.03, 0.03, 0.26, 8), 0xbbbbbb, [0.14, -0.12, 0]), wheel), movers: [wheel], tick(t, run) { wheel.rotation.x = t * (run ? 9 : 1.2); } };
  } },
  { name: 'Flippers', len: 0.36, make(c, s) { return { g: Gp(P(G.cap(0.07, 0.16), c.skin, [0, -0.14, 0]), P(G.sph(0.2, 12, 9), 0x19c2a0, [s * 0.03, -0.33, 0.17], { s: [0.7, 0.13, 1.5], r: [0, s * 0.25, 0] })) }; } },
  { name: 'Cowboy boots', len: 0.52, make() {
    const b = 0x7a4a22;
    return { g: Gp(P(G.cap(0.08, 0.16), 0x3b5fa8, [0, -0.14, 0]), P(G.cyl(0.09, 0.075, 0.2), b, [0, -0.34, 0]), P(G.sph(0.09, 10, 8), b, [0, -0.47, 0.07], { s: [1, 0.7, 1.9] }), P(G.box(0.1, 0.07, 0.07), 0x4a2c14, [0, -0.485, -0.05]),
      P(G.cone(0.05, 0.12, 8), b, [0, -0.475, 0.25], { r: [PI / 2, 0, 0] }), P(G.tor(0.035, 0.01), 0xffd23a, [0, -0.44, -0.11], { r: [0, PI / 2, 0] })) };
  } },
  { name: 'Roller skates', len: 0.5, make(c) {
    const g = Gp(P(G.cap(0.08, 0.14), c.dark, [0, -0.13, 0]), P(G.cyl(0.085, 0.09, 0.16, 12), 0xf4f4f4, [0, -0.33, 0]), P(G.box(0.14, 0.05, 0.28), 0xf4f4f4, [0, -0.41, 0.05]), P(G.box(0.1, 0.03, 0.26), 0x9aa3a8, [0, -0.445, 0.05]),
      P(G.cyl(0.03, 0.03, 0.04, 8), 0xff4fa0, [0, -0.43, 0.2], { r: [PI / 2, 0, 0] }));
    for (const z of [-0.05, 0.15]) g.add(P(G.cyl(0.035, 0.035, 0.12, 10), 0xff4fa0, [0, -0.465, z], { r: [0, 0, PI / 2] }));
    return { g };
  } },
  { name: 'Peg leg', len: 0.5, make(c, s) { // one boot, one stick of wood
    if (s > 0) return { g: Gp(P(G.cap(0.085, 0.12), c.dark, [0, -0.12, 0]), P(G.cyl(0.07, 0.035, 0.3, 10), 0x8a5a2b, [0, -0.33, 0]), P(G.cyl(0.035, 0.035, 0.03, 8), 0x3a2a1a, [0, -0.485, 0])) };
    return { g: Gp(P(G.cap(0.085, 0.16), c.dark, [0, -0.14, 0]), P(G.cyl(0.08, 0.08, 0.14, 12), 0x2b2017, [0, -0.38, 0]), P(G.box(0.12, 0.06, 0.22), 0x2b2017, [0, -0.47, 0.04])) };
  } },
  { name: 'Bunny slippers', len: 0.36, make(c) {
    const w = 0xf6eef2;
    return { g: Gp(P(G.cap(0.075, 0.1), c.dark, [0, -0.11, 0]), P(G.sph(0.13, 12, 9), w, [0, -0.28, 0.06], { s: [0.95, 0.6, 1.5] }),
      P(G.cap(0.03, 0.12), w, [-0.04, -0.17, 0.16], { r: [-0.5, 0, -0.2] }), P(G.cap(0.03, 0.12), w, [0.04, -0.17, 0.16], { r: [-0.5, 0, 0.2] }),
      P(G.sph(0.022, 6, 5), 0x111111, [-0.05, -0.25, 0.25]), P(G.sph(0.022, 6, 5), 0x111111, [0.05, -0.25, 0.25]), P(G.sph(0.025, 6, 5), 0xffa8c8, [0, -0.28, 0.27])) };
  } },
  { name: 'Clown shoes', len: 0.4, make(c) {
    return { g: Gp(P(G.cap(0.08, 0.14), c.dark, [0, -0.13, 0]), P(G.cyl(0.085, 0.085, 0.06, 12), 0xf4f4f4, [0, -0.28, 0]),
      P(G.sph(0.15, 14, 10), 0xd62828, [0, -0.33, 0.16], { s: [1.05, 0.48, 2.1] }), P(G.sph(0.045, 8, 6), 0xffd23a, [0, -0.27, 0.2])) };
  } },
  { name: 'Rocket boots', len: 0.52, make(c) {
    const flame = Gp(P(G.cone(0.05, 0.2, 8), 0xffb21f, [0, 0, -0.1], { r: [-PI / 2, 0, 0] }), P(G.cone(0.025, 0.12, 6), 0xfff1a8, [0, 0, -0.07], { r: [-PI / 2, 0, 0] })); flame.position.set(0, -0.36, -0.13);
    const g = Gp(P(G.cap(0.08, 0.14), c.dark, [0, -0.13, 0]), P(G.cyl(0.09, 0.085, 0.24, 12), 0xb8c2c8, [0, -0.38, 0]), P(G.box(0.13, 0.04, 0.22), 0x39424a, [0, -0.5, 0.03]),
      P(G.cyl(0.045, 0.035, 0.08, 10), 0x555d63, [0, -0.36, -0.1], { r: [PI / 2, 0, 0] }), flame);
    return { g, movers: [flame], tick(t) { flame.scale.z = 0.75 + Math.abs(Math.sin(t * 23)) * 0.5; } };
  } },
  { name: 'Tank treads', len: 0.42, roll: true, make(c) {
    const g = Gp(P(G.cap(0.075, 0.12), c.dark, [0, -0.12, 0]), P(G.box(0.15, 0.17, 0.42), 0x3c4146, [0, -0.335, 0.02]));
    for (const z of [-0.13, 0.02, 0.17]) g.add(P(G.cyl(0.06, 0.06, 0.16, 12), 0x6b7378, [0, -0.335, z], { r: [0, 0, PI / 2] }));
    return { g };
  } },
];
// the head that shows its player's own drawing (a random body never gets it: a bot has nothing to draw with)
export const FACE_HEAD = HEADS.findIndex(h => h.drawn);
const PLAIN = HEADS.map((h, i) => i).filter(i => !HEADS[i].drawn);
export const randomSpec = (color = 0) => ({ head: PLAIN[Math.floor(Math.random() * PLAIN.length)], arms: Math.floor(Math.random() * ARMS.length), legs: Math.floor(Math.random() * LEGS.length), color });
// a body as numbers, from anywhere (a phone, the night's save): every number in range, and a drawn face only if it is one
export const cleanSpec = s => {
  const o = { head: ((s.head | 0) % HEADS.length + HEADS.length) % HEADS.length, arms: ((s.arms | 0) % ARMS.length + ARMS.length) % ARMS.length, legs: ((s.legs | 0) % LEGS.length + LEGS.length) % LEGS.length, color: ((s.color | 0) % COLORS.length + COLORS.length) % COLORS.length };
  const f = cleanFace(s.face); if (f) o.face = f; return o;
};

/* ---------- one character on one skeleton ----------
   Faces +Z. st.move picks the pose: stand run carry stomp dance cheer sulk drink tug sit swing air duck panic tumble oneleg.
   st.rate is the run speed of the legs; st.swingT (0..1) drives a swing; st.spin tumbles the body. */
const SNAP = { swing: 1, air: 1, duck: 1, sit: 1, tumble: 1 }, EASE = 0.14; // moves that show at once; how long any other change of move takes (s)
export function makeChar(spec, { shadows = true } = {}) {
  spec = cleanSpec(spec);
  // shadows: true = every part casts; 'lite' = only the torso and head cast (about half the shadow draws); false = none
  const limbs = shadows === true; shadows = !!shadows;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const col = new THREE.Color(COLORS[spec.color]);
  const c = { col, skin: col.clone().lerp(new THREE.Color(0xffffff), 0.4), dark: col.clone().multiplyScalar(0.4), face: spec.face };
  const L = LEGS[spec.legs], A = ARMS[spec.arms], hip = L.len;
  const torso = Gp(P(G.cap(0.25, 0.26), col, [0, 0.36, 0], { s: [1.08, 1, 0.86] }), P(new THREE.SphereGeometry(0.262, 16, 8, 0, PI * 2, PI / 2, PI / 2), c.dark, [0, 0.235, 0], { s: [1.1, 1, 0.88] }));
  body.add(bake(torso, [], { shadows }));
  const head = HEADS[spec.head].make(c); head.g.position.y = 0.7; body.add(head.g); bake(head.g, [...(head.movers || []), ...(head.p ? [head.p] : [])], { shadows });
  const arms = [-1, 1].map(s => { const a = A.make(c, s); const piv = at(Gp(a.g), s * 0.31, 0.56, 0); body.add(piv); bake(a.g, a.movers || [], { shadows: limbs }); return Object.assign(a, { piv, s }); });
  const legs = [-1, 1].map(s => { const l = L.make(c, s); const piv = at(Gp(l.g), s * 0.14, 0.02, 0); body.add(piv); bake(l.g, l.movers || [], { shadows: limbs }); return Object.assign(l, { piv, s }); });
  const hand = new THREE.Group(); hand.position.set(0, -arms[1].len - 0.02, 0.04); arms[1].g.add(hand);
  const st = { move: 'stand', rate: 11, y: 0, vy: 0, swingT: 0, spin: 0, squash: 0 }, ph = Math.random() * 10;
  const fl = A.floppy || 1, sw = A.swing ?? 1;
  // A change of move eases over a moment (from a run to standing, sitting up, a dance), where the limbs used to jump to the
  // new pose in one frame. A blow, a jump, a duck and a fall still show on the very next frame: those must feel instant.
  const cur = new Float32Array(15), from = new Float32Array(15), tgt = new Float32Array(15); let last = null, blend = 1;
  let ran = ph, seen = null; // how far the legs have run: added up, because the clock times a speed that changes makes them race the longer a game has run
  function update(t, dt) {
    const T = t + ph, m = st.move; ran += (seen === null ? 0 : Math.min(0.25, Math.max(0, t - seen))) * (m === 'stomp' ? 3.2 : st.rate); seen = t;
    let bob = 0, lean = 0, twist = 0, hop = 0, hX = 0, hZ = 0, drop = 0, aX = [0, 0], aZ = [0.12, 0.12], lX = [0, 0], lZ = [0, 0];
    if (m === 'run' || m === 'carry' || m === 'stomp') {
      const s = Math.sin(ran), amp = m === 'stomp' ? 0.7 : 0.95;
      lX = [s * amp, -s * amp]; bob = Math.abs(Math.cos(ran)) * 0.06; hZ = s * 0.05;
      if (m === 'carry') { aZ = [2.85, 2.85]; lean = 0.05; } else { aX = [-s * amp * fl * sw, s * amp * fl * sw]; lean = m === 'stomp' ? 0.05 : 0.2; aZ = m === 'stomp' ? [0.5, 0.5] : aZ; }
    } else if (m === 'dance') {
      const s = Math.sin(T * 8); twist = Math.sin(T * 4) * 0.5; hop = Math.abs(s) * 0.1; aZ = [2.3 + s * 0.5, 2.3 - s * 0.5]; lZ = [Math.max(0, s) * 0.5, Math.max(0, -s) * 0.5]; hZ = s * 0.15;
    } else if (m === 'cheer') {
      const s = Math.abs(Math.sin(T * 6)); hop = s * 0.22; aZ = [2.7 + Math.sin(T * 12) * 0.2, 2.7 - Math.sin(T * 12) * 0.2]; lZ = [s * 0.25, s * 0.25]; hX = -0.2;
    } else if (m === 'sulk') {
      lean = 0.28; hX = 0.45; aZ = [0.05, 0.05]; aX = [0.1, 0.1]; bob = Math.sin(T * 1.5) * 0.008; hZ = Math.sin(T * 0.8) * 0.05;
    } else if (m === 'drink') {
      const k = Math.min(1, Math.max(0, Math.sin(T * 1.8) * 1.6 + 0.6)); aX = [0, -2.2 * k]; aZ = [0.12, 0.12 + 0.25 * k]; hX = -0.35 * k; lean = -0.06 * k;
    } else if (m === 'tug') {
      lean = -0.3; aX = [-1.3, -1.3]; aZ = [0.1, 0.1]; lX = [0.35, -0.25]; bob = Math.sin(T * 9) * 0.01;
    } else if (m === 'sit') {          // knocked on your backside, legs out, seeing stars
      drop = hip - 0.06; lX = [-1.45, -1.45]; lZ = [0.25, 0.25]; lean = -0.22; hZ = Math.sin(T * 5) * 0.3; hX = Math.sin(T * 3.3) * 0.15; aZ = [0.7, 0.7]; aX = [0.5, 0.5];
    } else if (m === 'drive') {        // sat in something with wheels, both hands on whatever steers it
      drop = hip - 0.06; lX = [-1.45, -1.45]; lZ = [0.12, 0.12]; aX = [-1.25, -1.25]; aZ = [0.18, 0.18]; lean = 0.08; hZ = (st.steer || 0) * 0.35 + Math.sin(T * 7) * 0.04; twist = (st.steer || 0) * 0.25;
    } else if (m === 'swing') {        // a big overhead swing with the right arm; st.swingT runs 0..1
      const k = st.swingT, w = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65; aX = [0.3, -3.0 * w + 0.9 * (1 - w)]; aZ = [0.3, 0.1]; lean = 0.25 * (k > 0.35 ? 1 : -0.6); twist = -0.5 * w + (k > 0.35 ? 0.5 : 0); lX = [0.3, -0.3];
    } else if (m === 'air') {          // mid jump
      aZ = [2.4, 2.4]; lX = [0.7, -0.5]; lean = 0.15; hX = -0.15;
    } else if (m === 'duck') {
      drop = hip * 0.45; lZ = [0.95, 0.95]; lean = 0.75; hX = -0.5; aX = [0.4, 0.4]; aZ = [0.5, 0.5];
    } else if (m === 'panic') {
      const s = Math.sin(T * 16); aZ = [2.6 + s * 0.4, 2.6 - s * 0.4]; hop = Math.abs(Math.sin(T * 9)) * 0.08; hZ = s * 0.12; lX = [s * 0.3, -s * 0.3];
    } else if (m === 'tumble') {
      aZ = [2.2, 2.2]; lX = [0.8, -0.6]; lZ = [0.4, 0.4];
    } else if (m === 'oneleg') {       // one foot off the ground, arms out for balance
      lX = [0, -1.05]; aZ = [1.35 + Math.sin(T * 3.1) * 0.15, 1.35 - Math.sin(T * 3.1) * 0.15]; hZ = Math.sin(T * 1.3) * 0.08; bob = Math.sin(T * 2.6) * 0.01;
    } else {
      bob = Math.sin(T * 2.2) * 0.012; aZ = [0.12 + Math.sin(T * 2.2) * 0.04, 0.12 + Math.sin(T * 2.2) * 0.04]; aX = [Math.sin(T * 1.1) * 0.08 * fl, -Math.sin(T * 1.1) * 0.08 * fl]; hZ = Math.sin(T * 0.9) * 0.06;
    }
    if (L.bounce && m !== 'sit') hop += Math.abs(Math.sin(T * 7)) * 0.07;
    tgt[0] = bob; tgt[1] = lean; tgt[2] = twist; tgt[3] = hop; tgt[4] = hX; tgt[5] = hZ; tgt[6] = drop;
    tgt[7] = aX[0]; tgt[8] = aX[1]; tgt[9] = aZ[0]; tgt[10] = aZ[1]; tgt[11] = lX[0]; tgt[12] = lX[1]; tgt[13] = lZ[0]; tgt[14] = lZ[1];
    if (last === null || SNAP[m]) blend = 1; else if (m !== last) { from.set(cur); blend = 0; }
    last = m;
    if (blend < 1) { blend = Math.min(1, blend + (dt > 0 ? dt : 0.016) / EASE); const w = blend * blend * (3 - 2 * blend); for (let i = 0; i < 15; i++) cur[i] = from[i] + (tgt[i] - from[i]) * w; }
    else cur.set(tgt);
    bob = cur[0]; lean = cur[1]; twist = cur[2]; hop = cur[3]; hX = cur[4]; hZ = cur[5]; drop = cur[6];
    aX = [cur[7], cur[8]]; aZ = [cur[9], cur[10]]; lX = [cur[11], cur[12]]; lZ = [cur[13], cur[14]];
    if (st.y > 0 || st.vy > 0) { st.vy -= 14 * dt; st.y += st.vy * dt; if (st.y < 0) { st.y = 0; st.vy = 0; } }
    st.squash = Math.max(0, st.squash - dt * 5);
    body.position.y = hip - drop + bob + hop + st.y; body.rotation.x = lean + st.spin; body.rotation.y = twist; body.scale.set(1 + st.squash * 0.25, 1 - st.squash * 0.3, 1 + st.squash * 0.25);
    head.g.rotation.x = hX; head.g.rotation.z = hZ; head.tick && head.tick(T);
    if (head.p) { const r = head.p.userData.r; head.p.position.x = Math.sin(T * 3) * r * 0.25; head.p.position.y = Math.cos(T * 2.3) * r * 0.25; }
    arms.forEach((a, i) => { a.piv.rotation.set(aX[i], 0, a.s * aZ[i]); a.tick && a.tick(T); });
    const moving = m === 'run' || m === 'carry' || m === 'stomp';
    legs.forEach((l, i) => { l.piv.rotation.set(L.roll ? 0 : lX[i] - lean, 0, l.s * lZ[i]); if (L.bounce) l.g.scale.y = 1 + (hop + bob) / L.len; l.tick && l.tick(T, moving); });
  }
  const ch = {
    root, body, st, update, spec, hip, height: hip + 1.32, hand, armLen: arms[1].len,
    jump(v = 4.7) { if (st.y === 0) st.vy = v; },
    // put something in the right hand (null empties it)
    hold(obj) { while (hand.children.length) hand.remove(hand.children[0]); if (obj) hand.add(obj); },
    dispose() { root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== SKIN) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } }); },
  };
  return ch;
}

// a name floating over a head: white letters in the player's colour, readable on any background
export function nameTag(name, color, { scale = 1 } = {}) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = '800 38px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = '#0E1512'; x.strokeText(name, 128, 45, 240); x.fillStyle = color; x.fillText(name, 128, 45, 240);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); s.scale.set(1.6 * scale, 0.4 * scale, 1); s.renderOrder = 10;
  s.userData.tw = Math.min(240, x.measureText(name).width + 12) / 256; return s; // how much of the sprite's width the words take (the shell stacks tags that overlap)
}
