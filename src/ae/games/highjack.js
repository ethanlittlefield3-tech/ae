// ---------- HIGHJACK: a five minute action movie that the crew plays. Ten scenes, cut like a film, and it never stops ----------
// Somebody hijacked the President's jet. The crew jumps out of their own cargo plane, skydives onto the jet, crawls along
// its roof in the wind, blows the hatch, punches goons in the hold, dodges sliding cargo, holds on when the door blows,
// shoots its way up the aisle in a conga line, beats the General, pulls the jet out of a dive, and gets one question
// for the President. Every phone is a stick and one button, and the button says what it does in this scene.
// A screw-up never stops the movie: it just makes it dumber (and costs a sip). The script, the questions, the review
// and the drinks are in highjack-logic.js; this file is the film set, the camera and the rules of each scene.
// No physics engine: everyone moves on a floor (x, z) with simple pushes, and the camera does the rest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { SCENES, BRIEF, sceneIndex, fallPlan, ASKS, PREZ, asksFor, topAsk, voted, review, tally } from './highjack-logic.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = m => '$' + (Math.abs(m) >= 1000 ? (m / 1000).toFixed(2) + 'B' : m.toFixed(1) + 'M');
const R = 2.2;                 // the President's jet: fuselage radius. Its roof is at y = R, its nose toward +x
const HATCH = 8.5, MARK = -7; // along the jet's roof: the hatch near the nose, and the landing X back by the tail (so there is a roof to crawl)
const NOSTAT = { id: '', pts: 0, kos: 0, hits: 0, bull: 0, missed: 0, splat: 0, booted: 0, off: 0, charred: 0, flat: 0, blown: 0, sucked: 0, plant: 0, boss: 0, finish: 0, cash: 0 };
const ZERO = { x: 0, y: 0, down: false, pressed: false };

// ---------- shapes: a set is boxes, balls and tubes merged into ONE mesh, with its colours in the vertices ----------
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function shapes() {
  const list = [];
  const S = {
    // col: a colour, or a function of the shape's position (x, y, z) that answers one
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
    mesh(mat = SKIN, cast = false) { const m = new THREE.Mesh(S.geo(), mat); m.castShadow = cast; m.receiveShadow = true; return m; },
  };
  return S;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, s = 14, open = false, t0 = 0, tl = PI * 2) => new THREE.CylinderGeometry(a, b, h, s, 1, open, t0, tl);
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10), cone = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s);
// a tapered, swept slab from its root (z = 0) out to z = span: wings, tailplanes, fins
function wing(span, c0, c1, sweep, th) {
  const g = box(1, th, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getZ(i) + 0.5; p.setX(i, -sweep * u + p.getX(i) * (c0 + (c1 - c0) * u)); p.setZ(i, u * span); p.setY(i, p.getY(i) * (1 - 0.55 * u)); }
  g.computeVertexNormals(); return g;
}
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }

// ---------- people who are not players: goons, the General and the President, each baked into one mesh ----------
function goonGeo() { // fatigues, a balaclava, a red beret and a stubby rifle held across the chest. Faces +z, feet at 0
  const s = shapes(), F = 0x4d566b, D = 0x262b33, K = 0x15171b, SK = 0xd9a47c;
  for (const x of [-0.13, 0.13]) s.add(cap(0.1, 0.4), F, [x, 0.32, 0]).add(box(0.16, 0.1, 0.28), K, [x, 0.05, 0.04]);
  s.add(cap(0.25, 0.32), F, [0, 0.92, 0], [0, 0, 0], [1.05, 1, 0.8]).add(box(0.52, 0.08, 0.36), K, [0, 0.7, 0]).add(box(0.42, 0.32, 0.1), D, [0, 0.98, 0.19]);
  s.add(ball(0.22), K, [0, 1.42, 0]).add(box(0.34, 0.09, 0.12), SK, [0, 1.45, 0.15]);
  for (const x of [-0.07, 0.07]) s.add(ball(0.035, 8, 6), 0xffffff, [x, 1.45, 0.21]);
  s.add(cyl(0.2, 0.22, 0.07), 0xd8282e, [0.05, 1.62, -0.01], [0.12, 0, 0.3]).add(ball(0.025, 6, 4), 0xd8282e, [0.12, 1.67, 0]);
  for (const sd of [-1, 1]) s.add(cap(0.075, 0.34), F, [sd * 0.3, 1.0, 0.18], [1.3, 0, sd * -0.35]).add(ball(0.08, 8, 6), K, [sd * 0.16, 0.95, 0.42]);
  s.add(box(0.07, 0.12, 0.7), K, [0, 0.98, 0.42], [0, 0.35, 0]).add(box(0.06, 0.18, 0.08), K, [0.05, 0.88, 0.35]);
  return s.geo();
}
function makeGeneral() { // twice a goon: olive uniform, medals, a peaked cap, an eyepatch, a moustache and a cigar
  const g = new THREE.Group(), s = shapes(), O = 0x5d6b3a, Od = 0x3e4826, K = 0x111317, SK = 0xe8b58f, GD = 0xf2c230;
  for (const x of [-0.24, 0.24]) s.add(cap(0.17, 0.5), Od, [x, 0.42, 0]).add(box(0.3, 0.2, 0.46), K, [x, 0.1, 0.06]);
  s.add(ball(0.62, 18, 12), O, [0, 1.35, 0], [0, 0, 0], [1.1, 1.05, 0.95]).add(box(1.1, 0.14, 0.9), K, [0, 0.95, 0]).add(box(0.2, 0.16, 0.06), GD, [0, 0.95, 0.47]);
  for (let i = 0; i < 9; i++) s.add(box(0.12, 0.16, 0.05), [0xd8282e, 0x3aa8ff, GD, 0x57d26b, 0xffffff][i % 5], [-0.42 + (i % 3) * 0.15, 1.62 - Math.floor(i / 3) * 0.2, 0.58]);
  for (const x of [-0.62, 0.62]) s.add(box(0.36, 0.08, 0.36), GD, [x, 1.9, 0]);
  s.add(ball(0.42, 16, 12), SK, [0, 2.32, 0.02]).add(box(0.5, 0.26, 0.28), SK, [0, 2.12, 0.18]);
  s.add(box(0.46, 0.1, 0.12), 0x3a2414, [0, 2.2, 0.36]).add(cyl(0.035, 0.035, 0.36, 8), 0x8a5a2a, [0.24, 2.12, 0.5], [0, 0.6, PI / 2]).add(ball(0.04, 6, 4), 0xff6a2b, [0.38, 2.12, 0.62]);
  s.add(box(0.14, 0.1, 0.05), K, [-0.16, 2.38, 0.39]).add(box(0.5, 0.025, 0.02), K, [0, 2.42, 0.36], [0, 0, 0.35]).add(ball(0.05, 8, 6), 0xffffff, [0.15, 2.38, 0.38]).add(ball(0.025, 6, 4), K, [0.15, 2.38, 0.42]);
  s.add(cyl(0.44, 0.4, 0.26, 18), O, [0, 2.72, 0]).add(cyl(0.48, 0.48, 0.05, 18), Od, [0, 2.6, 0.04]).add(box(0.62, 0.04, 0.3), K, [0, 2.58, 0.34], [0.25, 0, 0]).add(box(0.18, 0.12, 0.04), GD, [0, 2.75, 0.42]);
  const body = s.mesh(SKIN, true); g.add(body);
  const arms = [-1, 1].map(sd => { const a = new THREE.Group(), q = shapes(); q.add(cap(0.14, 0.62), O, [0, -0.4, 0]).add(ball(0.17, 10, 8), SK, [0, -0.86, 0]); a.add(q.mesh(SKIN, true)); a.position.set(sd * 0.72, 1.8, 0); g.add(a); return a; });
  return { root: g, arms };
}
function makePresident() { // a square jaw, grey hair, aviators and a navy suit. Faces +z, feet at 0
  const g = new THREE.Group(), s = shapes(), N = 0x1f2a44, W = 0xf4f4f4, SK = 0xeab48c, K = 0x15151a;
  for (const x of [-0.12, 0.12]) s.add(cap(0.1, 0.5), N, [x, 0.36, 0]).add(box(0.16, 0.08, 0.3), K, [x, 0.04, 0.05]);
  s.add(cap(0.27, 0.36), N, [0, 1.02, 0], [0, 0, 0], [1.05, 1, 0.8]).add(box(0.18, 0.4, 0.06), W, [0, 1.12, 0.2]).add(box(0.07, 0.34, 0.04), 0xd8282e, [0, 1.08, 0.235]);
  s.add(box(0.06, 0.04, 0.03), 0x3a6bff, [0.15, 1.24, 0.23]).add(box(0.03, 0.03, 0.035), 0xd8282e, [0.15, 1.2, 0.235]);
  s.add(ball(0.24, 16, 12), SK, [0, 1.6, 0]).add(box(0.32, 0.2, 0.3), SK, [0, 1.45, 0.06]).add(ball(0.25, 14, 10), 0xb9bcc2, [0.02, 1.75, -0.04], [0, 0, 0.2], [1.05, 0.55, 1.05]);
  for (const x of [-0.09, 0.09]) s.add(box(0.13, 0.08, 0.04), K, [x, 1.63, 0.23]);
  s.add(box(0.3, 0.02, 0.02), 0xc9a64a, [0, 1.66, 0.24]).add(box(0.12, 0.02, 0.02), 0x5a2a20, [0, 1.48, 0.25]);
  g.add(s.mesh(SKIN, true));
  const arms = [-1, 1].map(sd => { const a = new THREE.Group(), q = shapes(); q.add(cap(0.075, 0.46), N, [0, -0.3, 0]).add(ball(0.08, 8, 6), SK, [0, -0.58, 0]); a.add(q.mesh(SKIN, true)); a.position.set(sd * 0.33, 1.3, 0); g.add(a); return a; });
  return { root: g, arms };
}
// the crew's tactical vest and parachute pack: one mesh on each body
function gearGeo() {
  const s = shapes(), OL = 0x56613b, DK = 0x2c3320;
  s.add(box(0.58, 0.36, 0.5), OL, [0, 0.4, 0]).add(box(0.1, 0.07, 0.52), DK, [-0.17, 0.6, 0]).add(box(0.1, 0.07, 0.52), DK, [0.17, 0.6, 0]);
  for (const x of [-0.17, 0, 0.17]) s.add(box(0.14, 0.13, 0.06), DK, [x, 0.33, 0.27]);
  s.add(box(0.2, 0.06, 0.02), 0xe8e2cc, [0.12, 0.5, 0.255]).add(box(0.44, 0.48, 0.2), 0x3a4129, [0, 0.42, -0.34]).add(box(0.46, 0.06, 0.22), DK, [0, 0.6, -0.34]).add(ball(0.045, 8, 6), 0xff3b30, [0.24, 0.3, 0.2]);
  return s.geo();
}

export default {
  id: 'highjack', title: 'HIGHJACK', color: '#9F7AFF', phoneBg: '#140F26', music: 'highjack', musicVol: 0.42,
  tagline: 'Jump out of one plane. Take over another. Save the President.',
  tags: ['Co-op movie', 'Everyone together', '10 scenes'],
  story: 'Bad guys took the President\'s plane. Jump onto it and save the President.',
  how: ['You have a stick and one button.', 'Every scene is different. Your phone says what the button does.', 'Mess up and the movie goes on, but your score drops.'],
  phone: 'Stick and one button\nThe button changes in every scene',
  drinks: 'Mess up: drink 1 (3 at most). The best player hands out 3. The President picks someone to drink.',
  wins: 'Get a score of 60% or more. You all win together.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L(), test = !!ctx.test;
    const LEN = clamp(ctx.opt('hjlen', 1), 0.1, 3), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1400);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    const ISKIN = keep(SKIN.clone()); // the instanced things' own copy: one material on both kinds has three.js work its shader out again at every switch
    if (!test) for (const [k, f] of [['hj-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['hj-boom2', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['hj-punch', 'kenney-impact/impactPunch_heavy_001.ogg'], ['hj-punch2', 'kenney-impact/impactPunch_medium_002.ogg'], ['hj-punch3', 'kenney-impact/impactPunch_heavy_003.ogg'], ['hj-punch4', 'kenney-impact/impactPunch_medium_000.ogg'],
      ['hj-metal', 'kenney-impact/impactMetal_heavy_002.ogg'], ['hj-glass', 'kenney-impact/impactGlass_heavy_001.ogg'], ['hj-wood', 'kenney-impact/impactWood_heavy_001.ogg'], ['hj-sting', 'kenney-jingles/jingles_STEEL04.ogg'], ['hj-win', 'kenney-jingles/jingles_SAX07.ogg'], ['hj-door', 'kenney-scifi/doorOpen_000.ogg']]) ctx.sound(k, f);
    const snd = (k, alt = 'thud', v = 0.7, rate = 0.9 + Math.random() * 0.2) => ctx.sfx(ctx.hasSound(k) ? k : alt, v, rate);
    const smack = (v = 0.6) => snd(['hj-punch2', 'hj-punch4', 'hj-punch3'][(Math.random() * 3) | 0], 'thud', v);
    const whoosh = (v = 0.25, f = 900, dur = 0.5) => ctx.noise({ dur, vol: v, f });

    // ================= light and sky: a long sunset above the clouds =================
    const hemi = new THREE.HemisphereLight(0xffe0c4, 0x3b2a5c, 1.25), key = new THREE.DirectionalLight(0xffc89a, 2.3), rim = new THREE.DirectionalLight(0xff7a3a, 1.4);
    key.castShadow = L0.sh; key.shadow.mapSize.set(L0.map, L0.map); key.shadow.bias = -0.0006; scene.add(hemi, key, key.target, rim, rim.target);
    // one point light is always lit (this one, at nothing, while no set has its own): a cut that took the only one away or
    // brought one back had every shader in view made again, a freeze of half a second or more on a slow machine
    const spare = new THREE.PointLight(0x000000, 0, 1); scene.add(spare);
    // and the same for fog: a scene with none gets fog too far away to see, or every cut into or out of fog did it again
    const noFog = () => new THREE.Fog(0x000000, 1e4, 2e4);
    const lightAt = (x, y, z, r = 14, far = 80) => { key.target.position.set(x, y, z); key.position.set(x - 9, y + 18, z + 12); rim.target.position.set(x, y, z); rim.position.set(x + 6, y + 5, z - 20); Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far }); key.shadow.camera.updateProjectionMatrix(); };
    const sky = new THREE.Group(); scene.add(sky);
    { const g = keep(new THREE.SphereGeometry(900, 32, 18)), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      const stops = [[-1, 0x10132b], [-0.3, 0x262650], [-0.06, 0x7a4f74], [0, 0xffc26b], [0.04, 0xff8a4c], [0.16, 0xc24f78], [0.42, 0x4b2a6e], [1, 0x170f36]].map(([y, h]) => [y, new THREE.Color(h)]);
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 900; let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++; const [y0, a] = stops[k], [y1, b] = stops[k + 1]; c.copy(a).lerp(b, clamp((y - y0) / (y1 - y0), 0, 1)); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))); m.renderOrder = -2; sky.add(m);
      const sunM = keep(new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false, depthWrite: false })), glowM = keep(new THREE.MeshBasicMaterial({ color: 0xff8a4c, fog: false, transparent: true, opacity: 0.28, depthWrite: false }));
      const sun = new THREE.Mesh(keep(new THREE.CircleGeometry(26, 32)), sunM), glow = new THREE.Mesh(keep(new THREE.CircleGeometry(80, 32)), glowM); sun.renderOrder = glow.renderOrder = -1;
      const dir = V(0.42, 0.05, -0.9).normalize(); for (const [m, d] of [[glow, 860], [sun, 850]]) { m.position.copy(dir).multiplyScalar(d); m.lookAt(0, 0, 0); sky.add(m); } }
    // the sea, far below (seen while falling) and the clouds: one instanced mesh of puffs, laid out around whatever the camera is looking at
    const landTex = keep(canvasTex(512, 512, (x, w, h) => {
      const r = rng(11), cols = ['#7d9a43', '#a8b25a', '#5e7a32', '#c9b46a', '#8aa04c', '#b5a052', '#6b8a3a', '#d2c27a', '#9c7b4a'];
      x.fillStyle = '#58702f'; x.fillRect(0, 0, w, h);
      for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) { // a plot of one crop each, ploughed one way or the other
        const px = gx * 64, py = gy * 64; x.fillStyle = cols[(r() * cols.length) | 0]; x.fillRect(px + 2, py + 2, 60, 60);
        x.strokeStyle = 'rgba(0,0,0,0.09)'; x.lineWidth = 2; const across = r() < 0.5; for (let k = 5; k < 60; k += 5) { x.beginPath(); if (across) { x.moveTo(px + 2 + k, py + 2); x.lineTo(px + 2 + k, py + 62); } else { x.moveTo(px + 2, py + 2 + k); x.lineTo(px + 62, py + 2 + k); } x.stroke(); }
      }
      x.fillStyle = '#d8c9a0'; x.fillRect(0, 190, w, 5); x.fillRect(318, 0, 5, h); // two roads
      x.strokeStyle = '#4f7fb5'; x.lineWidth = 10; x.beginPath(); x.moveTo(0, 410); x.bezierCurveTo(150, 330, 330, 490, 512, 410); x.stroke(); // a river
      for (let i = 0; i < 70; i++) { x.fillStyle = i % 2 ? '#3f5f2a' : '#4a6b30'; x.beginPath(); x.arc(r() * w, r() * h, 2.5 + r() * 3.5, 0, 7); x.fill(); } // woods
      for (let i = 0; i < 14; i++) { x.fillStyle = ['#a8322a', '#f2ede4', '#8a8f98'][i % 3]; x.fillRect(r() * w, r() * h, 7, 5); } // farms
    }, [10, 10]));
    const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(4000, 4000).rotateX(-PI / 2)), keep(new THREE.MeshLambertMaterial({ map: landTex }))); sea.position.y = -420; scene.add(sea);
    const NPUFF = 120, puffs = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 3)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6a3a58, emissiveIntensity: 0.45 })), NPUFF);
    puffs.frustumCulled = false; scene.add(puffs); const PF = Array.from({ length: NPUFF }, () => ({ x: 0, y: 0, z: 0, s: 1, sy: 0.5 }));
    let cloudBox = null, cloudFlow = V(0, 0, 0);
    const _o = new THREE.Object3D();
    // lay the clouds in a box (x0..x1, y0..y1, z0..z1) and keep them drifting by `flow`; they wrap round inside the box
    function clouds(b, flow, k = NPUFF, size = [3, 9]) {
      cloudBox = b; cloudFlow.copy(flow); puffs.count = k; const tint = new THREE.Color(); let cx = 0, cy = 0, cz = 0, cs = 1;
      for (let i = 0; i < k; i++) { // clumps of five: a big puff and four smaller ones around it
        const p = PF[i], j = i % 5; if (!j) { cx = lerp(b[0], b[1], rnd()); cy = lerp(b[2], b[3], rnd()); cz = lerp(b[4], b[5], rnd()); cs = lerp(size[0], size[1], rnd()); }
        p.x = cx + (j ? (rnd() - 0.5) * cs * 2.4 : 0); p.y = cy + (j ? (rnd() - 0.4) * cs * 0.45 : 0); p.z = cz + (j ? (rnd() - 0.5) * cs * 1.3 : 0); p.s = cs * (j ? 0.45 + rnd() * 0.35 : 1); p.sy = 0.55 + rnd() * 0.2;
        puffs.setColorAt(i, tint.setHSL(0.95 + rnd() * 0.05, 0.45, 0.86 + rnd() * 0.1)); }
      puffs.instanceColor.needsUpdate = true; puffs.visible = k > 0;
    }
    function stepClouds(dt) {
      if (!cloudBox || !puffs.visible) return; const b = cloudBox, w = [b[1] - b[0], b[3] - b[2], b[5] - b[4]];
      for (let i = 0; i < puffs.count; i++) {
        const p = PF[i]; p.x += cloudFlow.x * dt; p.y += cloudFlow.y * dt; p.z += cloudFlow.z * dt;
        if (p.x < b[0]) p.x += w[0]; else if (p.x > b[1]) p.x -= w[0]; if (p.y < b[2]) p.y += w[1]; else if (p.y > b[3]) p.y -= w[1]; if (p.z < b[4]) p.z += w[2]; else if (p.z > b[5]) p.z -= w[2];
        _o.position.set(p.x, p.y, p.z); _o.scale.set(p.s * 1.3, p.s * p.sy, p.s); _o.rotation.set(0, i, 0); _o.updateMatrix(); puffs.setMatrixAt(i, _o.matrix);
      }
      puffs.instanceMatrix.needsUpdate = true;
    }
    // wind streaks: thin white lines that rush past, pointed along their flow
    const NSTREAK = 60, streaks = new THREE.InstancedMesh(keep(box(1, 0.025, 0.025)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false, fog: false })), NSTREAK);
    streaks.frustumCulled = false; streaks.visible = false; scene.add(streaks); const SK = Array.from({ length: NSTREAK }, () => ({ x: 0, y: 0, z: 0, l: 1 })); let skBox = null, skFlow = V(0, 0, 0);
    function winds(b, flow, k = NSTREAK) { skBox = b; skFlow.copy(flow); streaks.count = k; streaks.visible = k > 0; for (let i = 0; i < k; i++) Object.assign(SK[i], { x: lerp(b[0], b[1], Math.random()), y: lerp(b[2], b[3], Math.random()), z: lerp(b[4], b[5], Math.random()), l: 0.8 + Math.random() * 2.4 }); }
    function stepWinds(dt) {
      if (!streaks.visible) return; const b = skBox, sp = skFlow.length() || 1, d = _p.copy(skFlow).normalize();
      for (let i = 0; i < streaks.count; i++) {
        const s = SK[i]; s.x += skFlow.x * dt; s.y += skFlow.y * dt; s.z += skFlow.z * dt;
        if (s.x < b[0] || s.x > b[1] || s.y < b[2] || s.y > b[3] || s.z < b[4] || s.z > b[5]) { const u = Math.random(); s.x = skFlow.x < 0 ? b[1] : skFlow.x > 0 ? b[0] : lerp(b[0], b[1], u); s.y = skFlow.y < 0 ? b[3] : skFlow.y > 0 ? b[2] : lerp(b[2], b[3], Math.random()); s.z = skFlow.z < 0 ? b[5] : skFlow.z > 0 ? b[4] : lerp(b[4], b[5], Math.random()); if (skFlow.x) { s.y = lerp(b[2], b[3], Math.random()); s.z = lerp(b[4], b[5], Math.random()); } else if (skFlow.y) { s.x = lerp(b[0], b[1], Math.random()); s.z = lerp(b[4], b[5], Math.random()); } }
        _o.position.set(s.x, s.y, s.z); _o.quaternion.setFromUnitVectors(_s.set(1, 0, 0), d); _o.scale.set(s.l * Math.min(3, sp / 8), 1, 1); _o.updateMatrix(); streaks.setMatrixAt(i, _o.matrix);
      }
      streaks.instanceMatrix.needsUpdate = true;
    }

    // ================= effects: soft smoke, fire, flying bits and shock rings =================
    // smoke and fire are camera-facing soft sprites, one draw call each: smoke blends normally (sorted far to near), fire adds light
    const puffTex = keep(canvasTex(128, 128, x => {
      const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.5, `rgba(255,255,255,${a * 0.6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
      blob(64, 64, 50, 0.9); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + 0.3; blob(64 + Math.cos(a) * 25, 64 + Math.sin(a) * 25, 24 + (i % 3) * 5, 0.45); }
    }));
    const _k0 = new THREE.Color(), _k1 = new THREE.Color(), fxWind = V(0, 0, 0); // fxWind: the air rushing past, carries every sprite but sparks
    function sprites(max, add) {
      const base = keep(new THREE.PlaneGeometry(1, 1)), g = keep(new THREE.InstancedBufferGeometry());
      g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
      const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), aZ = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2), aK = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      for (const a of [aP, aZ, aK]) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aP', aP); g.setAttribute('aZ', aZ); g.setAttribute('aK', aK); g.instanceCount = 0;
      const m = keep(new THREE.ShaderMaterial({
        uniforms: { map: { value: puffTex } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: 'attribute vec3 aP; attribute vec2 aZ; attribute vec4 aK; varying vec2 vU; varying vec4 vK;\nvoid main() { vU = uv; vK = aK; vec4 mv = modelViewMatrix * vec4(aP, 1.0); float c = cos(aZ.y), s = sin(aZ.y); mv.xy += mat2(c, s, -s, c) * position.xy * aZ.x; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying vec4 vK;\nvoid main() { vec4 t = texture2D(map, vU); gl_FragColor = vec4(vK.rgb * t.rgb, t.a * vK.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      }));
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = add ? 6 : 5; mesh.visible = false; scene.add(mesh);
      const L = Array.from({ length: max }, () => ({ on: false })), live = [];
      const put = (p, i) => {
        const u = Math.max(0, p.t / p.life), e = 1 - (1 - u) * (1 - u), sz = p.s0 + (p.s1 - p.s0) * e, al = p.a * Math.min(1, u / 0.08) * (u > p.fade ? (1 - u) / (1 - p.fade) : 1);
        const P3 = aP.array, Z2 = aZ.array, K4 = aK.array;
        P3[i * 3] = p.x; P3[i * 3 + 1] = p.y; P3[i * 3 + 2] = p.z; Z2[i * 2] = sz; Z2[i * 2 + 1] = p.r;
        K4[i * 4] = lerp(p.r0, p.r1, u); K4[i * 4 + 1] = lerp(p.g0, p.g1, u); K4[i * 4 + 2] = lerp(p.b0, p.b1, u); K4[i * 4 + 3] = al;
      };
      return {
        mesh,
        // o: x y z, vx vy vz, life, s0 (start size) s1 (end size), c0 c1 (colours), a (opacity), drag, g (gravity; below 0 rises), t (start below 0 to wait)
        add(o) {
          const p = L.find(p => !p.on) || L[(Math.random() * max) | 0];
          Object.assign(p, { on: true, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, r: Math.random() * 6.28, w: (Math.random() - 0.5) * 1.6, drag: 1.2, g: 0, c0: 0xffffff, c1: 0xffffff, a: 0.8, fade: 0.55, still: false }, o);
          _k0.set(p.c0); _k1.set(p.c1); p.r0 = _k0.r; p.g0 = _k0.g; p.b0 = _k0.b; p.r1 = _k1.r; p.g1 = _k1.g; p.b1 = _k1.b; return p;
        },
        step(dt) {
          live.length = 0;
          for (const p of L) {
            if (!p.on) continue; p.t += dt; if (p.t >= p.life) { p.on = false; continue; }
            const f = Math.exp(-p.drag * dt), wk = p.still ? 0 : 1; p.vx *= f; p.vy = p.vy * f - p.g * dt; p.vz *= f; p.x += (p.vx + fxWind.x * wk) * dt; p.y += (p.vy + fxWind.y * wk) * dt; p.z += (p.vz + fxWind.z * wk) * dt; p.r += p.w * dt;
            if (p.t >= 0) live.push(p);
          }
          if (!add) { const c = camera.position; for (const p of live) p.d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2; live.sort((a, b) => b.d - a.d); }
          live.forEach(put); const k = live.length; g.instanceCount = k; mesh.visible = k > 0;
          if (k) for (const [a, w] of [[aP, 3], [aZ, 2], [aK, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; }
        },
        clear() { for (const p of L) p.on = false; g.instanceCount = 0; mesh.visible = false; },
      };
    }
    const smokeS = sprites(80, false), fireS = sprites(56, true);
    // shock rings: a flat ring that races out across the floor under a blast
    const shockG = keep(new THREE.RingGeometry(0.8, 1, 40).rotateX(-PI / 2)), shocks = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(shockG, keep(new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); m.visible = false; scene.add(m); return { m, t: 9, s: 1 }; });
    function shock(x, y, z, s) { const r = shocks.find(r => r.t > 0.5) || shocks[0]; r.t = 0; r.s = s; r.m.position.set(x, y, z); r.m.visible = true; }
    const NBIT = 90, bits = new THREE.InstancedMesh(keep(box(1, 1, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff })), NBIT); bits.frustumCulled = false; bits.count = 0; scene.add(bits);
    const BT = Array.from({ length: NBIT }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, t: 0, life: 1, s: 0.1, g: 9.8 }));
    // a blast: a white flash, a fireball that boils out and goes red, sparks and junk, smoke that rolls up after it, and a ring on the floor
    function blast(x, y, z, s = 2.2, smokeN = 6, floor = null) {
      const R1 = () => Math.random() - 0.5;
      fireS.add({ x, y, z, life: 0.2, s0: s * 2.4, s1: s * 3.4, c0: 0xffffff, c1: 0xffd890, a: 0.85, drag: 0, fade: 0.2 });
      for (let i = 0; i < 10; i++) { const a = Math.random() * PI * 2, b = Math.random() * 1.2 - 0.3, v = s * (1.1 + Math.random() * 1.7); fireS.add({ x: x + R1() * s * 0.35, y: y + R1() * s * 0.3, z: z + R1() * s * 0.35, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v + s * 0.5, vz: Math.sin(a) * Math.cos(b) * v, life: 0.35 + Math.random() * 0.4, s0: s * (0.45 + Math.random() * 0.3), s1: s * (0.9 + Math.random() * 0.6), c0: 0xffc24a, c1: 0xff3208, a: 1, drag: 3.5, g: -1.5, fade: 0.35 }); }
      for (let i = 0; i < smokeN + 2; i++) smokeS.add({ t: -0.1 - Math.random() * 0.15, x: x + R1() * s * 0.6, y: y + Math.random() * s * 0.3, z: z + R1() * s * 0.6, vx: R1() * s * 1.6, vy: 0.8 + Math.random() * s * 0.8, vz: R1() * s * 1.6, life: 1.4 + Math.random() * 1.1, s0: s * 0.55, s1: s * (1.4 + Math.random() * 0.8), c0: 0x2e2a30, c1: 0x8a8590, a: 0.85, drag: 1.4, g: -0.4 });
      spray(x, y, z, 6 + Math.round(s * 2), [0xffd23a, 0xff8a2b, 0x2a2a2a, 0x555555], { sp: s * 3.4, up: s * 2.4, s: 0.07, life: 1.1 });
      if (floor != null) shock(x, floor, z, s);
      CAM.shake = Math.max(CAM.shake, Math.min(1.3, s * 0.35)); flash(0.35);
    }
    // a puff of smoke (or dust): grows and fades as it drifts
    function puff(x, y, z, s = 1, life = 1.2, vx = 0, vy = 1, vz = 0, dust = false) { smokeS.add({ x, y, z, vx, vy, vz, life, s0: s * 1.2, s1: s * 3.2, c0: dust ? 0xb99b6a : 0x5e5864, c1: dust ? 0xd8c49a : 0x9c98a2, a: dust ? 0.7 : 0.75, drag: 0.6 }); }
    // a spark of light: muzzle flashes, dizzy stars, glints
    const spark = (x, y, z, s = 0.5, col = 0xffe28a, life = 0.12) => fireS.add({ x, y, z, life, s0: s, s1: s * 1.3, c0: col, c1: col, a: 1, drag: 0, fade: 0.3, still: true });
    const bitCol = new THREE.Color();
    function spray(x, y, z, k, col, { sp = 5, up = 4, s = 0.12, life = 1.4, g = 9.8 } = {}) {
      for (let i = 0; i < k; i++) { const b = BT.find(b => !b.on); if (!b) return; Object.assign(b, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: up * (0.4 + Math.random()), vz: (Math.random() - 0.5) * sp, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, t: 0, life: life * (0.6 + Math.random() * 0.6), s: s * (0.6 + Math.random() * 0.8), g, col: Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col }); }
    }
    function stepFx(dt) {
      smokeS.step(dt); fireS.step(dt);
      for (const r of shocks) { if (!r.m.visible) continue; r.t += dt; const k = r.t / 0.45; if (k >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(r.s * (0.3 + k * 1.45)); r.m.material.opacity = 0.75 * (1 - k) * (1 - k * 0.5); }
      let k = 0; for (const b of BT) { if (!b.on) continue; b.t += dt; if (b.t > b.life) { b.on = false; continue; } b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.03 && b.g > 0 && b.floor !== false) { b.y = 0.03; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; } b.r += b.w * dt; _o.position.set(b.x, b.y, b.z); _o.rotation.set(b.r, b.r * 0.7, b.r * 1.3); _o.scale.setScalar(b.s); _o.updateMatrix(); bits.setMatrixAt(k, _o.matrix); bits.setColorAt(k, bitCol.set(b.col)); k++; }
      bits.count = k; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    }

    // ================= the camera: every scene says where it wants to be; cuts snap, moves glide =================
    const CAM = { p: V(0, 5, 12), t: V(0, 0, 0), wp: V(0, 5, 12), wt: V(0, 0, 0), rate: 3, roll: 0, wroll: 0, fov: 50, wfov: 50, shake: 0 };
    const aim = (p, t, rate) => { CAM.wp.copy(p); CAM.wt.copy(t); if (rate != null) CAM.rate = rate; };
    const snap = () => { CAM.p.copy(CAM.wp); CAM.t.copy(CAM.wt); CAM.roll = CAM.wroll; CAM.fov = CAM.wfov; };
    function stepCam(dt) {
      const k = 1 - Math.exp(-CAM.rate * dt); CAM.p.lerp(CAM.wp, k); CAM.t.lerp(CAM.wt, k); CAM.roll += (CAM.wroll - CAM.roll) * Math.min(1, dt * 3); CAM.fov += (CAM.wfov - CAM.fov) * Math.min(1, dt * 3);
      CAM.shake = Math.max(0, CAM.shake - dt * 1.6); const s = CAM.shake * CAM.shake * 0.5;
      camera.position.set(CAM.p.x + (Math.random() - 0.5) * s, CAM.p.y + (Math.random() - 0.5) * s, CAM.p.z + (Math.random() - 0.5) * s);
      camera.lookAt(CAM.t); if (CAM.roll) camera.rotateZ(CAM.roll);
      if (Math.abs(camera.fov - CAM.fov) > 0.01) { camera.fov = CAM.fov; camera.updateProjectionMatrix(); }
      sky.position.copy(camera.position);
    }

    // ================= the crew: everyone's own body, in a tactical vest =================
    const gearG = keep(gearGeo()), C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }), gear = new THREE.Mesh(gearG, SKIN); ch.body.add(gear); scene.add(ch.root);
      return { i, seat, ch, gear, col: ctx.color(seat), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: 0, stun: 0, inv: 0, st: '', I: ZERO, pT: -1, lab: '', labT: 0, k: {}, s: { ...NOSTAT, id: seat.uid } };
    });
    // a ring in each player's colour on the floor under them, in the fights seen from above, so everybody finds themselves in the pile
    const rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.4, 0.55, 32).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false })), 7);
    rings.frustumCulled = false; rings.visible = false; rings.renderOrder = 1; scene.add(rings); C.forEach((c, i) => rings.setColorAt(i, _c.set(c.col)));
    let ringsOn = false;
    function paintRings() {
      rings.visible = ringsOn; if (!ringsOn) return; let k = 0;
      for (const c of C) { if (!live(c) || !c.ch.root.visible) continue; const s = c.stun > 0 ? 0.75 + 0.25 * Math.abs(Math.sin(T * 14)) : 1; _o.position.set(c.ch.root.position.x, 0.025, c.ch.root.position.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(s); _o.updateMatrix(); rings.setMatrixAt(k, _o.matrix); rings.setColorAt(k, _c.set(c.col)); k++; }
      rings.count = k; rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true;
    }
    const awake = c => c.seat.bot || !c.seat.on; // a bot, or a phone that fell asleep: the movie plays that part by itself
    function input(c, dt) {
      if (awake(c)) { const b = S && typeof S.bot === 'function' ? S.bot(c, dt) || ZERO : ZERO; if (b.pressed) { if (T - c.pT < 0.05) b.pressed = false; else c.pT = T; } return b; }
      const k = ctx.ctl(c.seat); let pressed = k.pressed(0); if (pressed) { if (T - c.pT < 0.05) pressed = false; else c.pT = T; } // one tap, one press, however many steps a slow frame takes
      return { x: k.x, y: k.y, down: k.down(0), pressed };
    }
    const tag = (c, text, secs = 1.6) => { c.lab = text; c.labT = T + secs; };
    const live = c => c.st !== 'gone' && c.st !== 'out';

    // ================= the HUD: letterbox, scene cards, subtitles, the box office =================
    hud.innerHTML = `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div>
      <div class="obj"><i></i><b></b><div class="tm"><u></u></div></div>
      <div class="box"><i>BOX OFFICE</i><b>$0.0M</b><div class="pops"></div></div>
      <div class="card"><em></em><h2></h2><p></p></div>
      <div class="mtr"><i></i><div class="bar"><b></b><u></u></div><em></em></div>
      <div class="sub"></div><div class="tags"></div><div class="pows"></div><div class="xhs"></div><div class="flash"></div><div class="big"></div><div class="fin"></div>`;
    const $ = s => hud.querySelector(s), el = { obj: $('.obj'), objI: $('.obj i'), objB: $('.obj b'), tm: $('.obj .tm u'), boxB: $('.box b'), pops: $('.box .pops'), card: $('.card'), mtr: $('.mtr'), mtrI: $('.mtr i'), mtrB: $('.mtr .bar b'), mtrU: $('.mtr .bar u'), mtrE: $('.mtr em'), sub: $('.sub'), tags: $('.tags'), pows: $('.pows'), xhs: $('.xhs'), flash: $('.flash'), big: $('.big'), fin: $('.fin') };
    for (const c of C) { c.el = document.createElement('div'); c.el.className = 'tg'; c.el.style.setProperty('--pc', c.col); c.el.innerHTML = `<i></i><b>${esc(c.seat.name)}</b><span class="pb"><u></u></span>`; el.tags.appendChild(c.el); c.elI = c.el.querySelector('i'); }
    let subT = 0, bigT = 0;
    const readable = (hold, ...a) => (test ? hold : Math.max(hold, 1 + 0.35 * a.join(' ').split(' ').filter(Boolean).length)); // (nothing goes away before it can be read)
    function say(who, text, hold = 2.6) { hold = readable(hold, text); el.sub.innerHTML = (who ? `<b>${esc(who)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = T + hold; }
    function big(text, small = '', hold = 1.4, cls = '') { if (small) hold = readable(hold, text, small); el.big.className = 'big ' + cls; el.big.style.fontSize = text.length > 11 ? `min(8vw, ${(92 / (text.length * 0.78)).toFixed(2)}vw)` : ''; el.big.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); void el.big.offsetWidth; el.big.classList.add('on'); bigT = T + hold; }
    function flash(a = 0.6) { el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .35s'; el.flash.style.opacity = 0; }
    // comic-book hit words where the hit is (a screen point from a world point)
    const POWS = ['POW!', 'BAM!', 'WHAM!', 'BONK!', 'SMACK!', 'THWACK!', 'KAPOW!', 'OOF!'];
    const powAt = [];
    function pow(x, y, z, text = POWS[(Math.random() * POWS.length) | 0], cls = '') {
      const p = toScreen(x, y, z); if (p.z > 1 || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) return;
      // one word at a time in one spot: a pile of them on top of each other reads as nothing
      const near = innerWidth * 0.07; if (powAt.some(q => T - q.t < 0.3 && Math.abs(q.x - p.x) < near && Math.abs(q.y - p.y) < near)) return;
      powAt.push({ t: T, x: p.x, y: p.y }); if (powAt.length > 8) powAt.shift();
      const d = document.createElement('div'); d.className = 'pow ' + cls; d.textContent = text; d.style.left = p.x.toFixed(0) + 'px'; d.style.top = p.y.toFixed(0) + 'px'; d.style.setProperty('--r', ((Math.random() - 0.5) * 26).toFixed(0) + 'deg');
      el.pows.appendChild(d); while (el.pows.children.length > 8) el.pows.firstChild.remove(); setTimeout(() => d.remove(), 800);
    }
    let boxOffice = 0;
    function earn(m, why, c) {
      boxOffice += m; if (c) { c.s.pts += m; if (S && S.money) status(c, `YOU MADE ${money(c.s.pts)}`); } el.boxB.textContent = money(boxOffice);
      if (why) { const p = document.createElement('div'); p.className = m < 0 ? 'neg' : ''; p.textContent = `${m < 0 ? '−' : '+'}${money(Math.abs(m))} ${why}`; el.pops.prepend(p); while (el.pops.children.length > 4) el.pops.lastChild.remove(); setTimeout(() => p.remove(), 2200); }
    }
    function meter(label, k, { zone = null, val = '', cls = '' } = {}) {
      if (label == null) { el.mtr.className = 'mtr'; return; }
      el.mtr.className = 'mtr on ' + cls; el.mtrI.textContent = label; el.mtrB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; el.mtrE.textContent = val;
      if (zone) { el.mtrU.style.display = 'block'; el.mtrU.style.left = (zone[0] * 100).toFixed(1) + '%'; el.mtrU.style.width = ((zone[1] - zone[0]) * 100).toFixed(1) + '%'; } else el.mtrU.style.display = 'none';
    }
    function card(m) {
      el.card.querySelector('em').textContent = `SCENE ${String(m.no).padStart(2, '0')}`; el.card.querySelector('h2').textContent = m.name; el.card.querySelector('p').textContent = m.tag;
      el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on');
      el.objI.textContent = `${String(m.no).padStart(2, '0')} · ${m.name}`; el.objB.textContent = m.obj;
    }
    const _v3 = new THREE.Vector3();
    // a point in the world to a spot on the screen, in pixels (z > 1 is behind the camera)
    const toScreen = (x, y, z) => { _v3.set(x, y, z).project(camera); return { x: (_v3.x * 0.5 + 0.5) * innerWidth, y: (0.5 - _v3.y * 0.5) * innerHeight, z: _v3.z }; };
    let tagsOn = true; const TG = [], PL = [];
    function paintTags(dt) {
      TG.length = 0; PL.length = 0;
      for (const c of C) {
        if (!tagsOn || !c.ch.root.visible || c.st === 'gone') { c.el.style.opacity = 0; c._oy = null; continue; }
        const r = c.ch.root; r.updateWorldMatrix(true, false); _p.setFromMatrixPosition(r.matrixWorld);
        const p = toScreen(_p.x, _p.y + c.ch.height * r.scale.y + 0.25, _p.z);
        if (p.z > 1) { c.el.style.opacity = 0; c._oy = null; continue; }
        const lab = T < c.labT ? c.lab : ''; if (c._lab !== lab) { c._lab = lab; c.elI.textContent = lab; c.el.classList.toggle('lab', !!lab); c._wh = null; }
        const pb = c.el.classList.contains('pbon'); if (pb !== c._pb) { c._pb = pb; c._wh = null; }
        if (!c._wh) c._wh = [c.el.offsetWidth || 60, c.el.offsetHeight || 22];
        c._px = p.x; c._py = p.y; TG.push(c);
      }
      // tags that would sit on top of each other stack up: the lowest on the screen keeps its place, the others move up out of its way
      TG.sort((a, b) => b._py - a._py);
      for (const c of TG) {
        const [w, h] = c._wh; let y = c._py;
        for (let k = 0; k < 8; k++) { const o = PL.find(q => Math.abs(q.x - c._px) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2); if (!o) break; y = o.y - o.h - 3; }
        PL.push({ x: c._px, y, w, h });
        c._oy = c._oy == null ? y - c._py : ease(c._oy, y - c._py, 16, dt);
        c.el.style.opacity = 1; c.el.style.transform = `translate(${c._px.toFixed(1)}px,${(c._py + c._oy).toFixed(1)}px) translate(-50%,-100%)`;
      }
    }

    // ================= the sets: each built the first time a scene needs it =================
    const sets = {}, setOf = { sky: () => sky };
    // the next scene's sets are built as this one starts, hidden, and their shaders made on the side while it plays: built at
    // the cut itself, a set's new shaders held the picture up there
    function prep(i) { const m = SCENES[i + 1], N = m && sc[m.id]; if (!N || !N.sets) return; for (const k of N.sets) if (BUILD[k] && !sets[k]) { const g = sets[k] = BUILD[k](); g.visible = false; scene.add(g); ctx.ready(g, scene, camera); } }
    function setsOn(list) {
      for (const k of ['plane1', 'jet', 'hold', 'cabin', 'suite', 'ground']) if (sets[k]) sets[k].visible = list.includes(k);
      for (const k of list) if (BUILD[k] && !sets[k]) { sets[k] = BUILD[k](); scene.add(sets[k]); }
      spare.visible = !['plane1', 'hold'].some(k => sets[k] && sets[k].visible);
      sky.visible = list.includes('sky'); sea.visible = list.includes('sea');
      if (!list.includes('clouds')) { puffs.visible = false; cloudBox = null; }
      streaks.visible = false; skBox = null;
    }
    const BUILD = {};
    // ----- the crew's own cargo plane, seen from behind with its ramp down -----
    let lamp = null, inLight = null, props = null;
    BUILD.plane1 = () => {
      const g = new THREE.Group(), o = shapes(), OL = 0x5b6346, OD = 0x40472f, ST = 0x2b2f24;
      o.add(cyl(2.4, 2.4, 16, 26, true), OL, [1, 1.45, 0], [0, 0, -PI / 2]).add(ball(1, 22, 14), OL, [9, 1.45, 0], [0, 0, 0], [3.4, 2.4, 2.4]);
      o.add(box(5, 1.2, 1.4), OL, [-8.6, 3.25, 0]).add(wing(6.5, 4.5, 2.2, 3, 0.35), OD, [-10.2, 3.4, 0], [-PI / 2, 0, 0]).add(wing(6, 3.2, 1.6, 1.6, 0.3), OD, [-10.4, 3.6, 0.1]).add(wing(6, 3.2, 1.6, 1.6, 0.3), OD, [-10.4, 3.6, -0.1], [PI, 0, 0]);
      o.add(wing(15, 3.6, 2.2, 0.6, 0.45), OL, [1.8, 3.75, 0.6]).add(wing(15, 3.6, 2.2, 0.6, 0.45), OL, [1.8, 3.75, -0.6], [PI, 0, 0]);
      for (const z of [-8.6, -4.6, 4.6, 8.6]) o.add(cyl(0.62, 0.55, 3.6, 14), OD, [2.6, 3.3, z], [0, 0, -PI / 2]).add(ball(0.42, 10, 8), ST, [4.45, 3.3, z]);
      o.add(box(0.5, 0.35, 0.06), 0xf4f1ea, [-5.5, 2.3, 2.42]).add(box(14, 0.12, 0.05), 0xff6a2b, [1.5, 1.0, 2.42]);
      const shell = o.mesh(SKIN, true); g.add(shell);
      const i = shapes(), FL = 0x343a2a;
      i.add(box(16.2, 0.2, 3.6), FL, [1, -0.1, 0]).add(box(3.4, 0.16, 3.4), FL, [-8.55, -0.5, 0], [0, 0, 0.3]);
      for (let x = -6; x <= 8; x += 1.6) i.add(new THREE.TorusGeometry(2.33, 0.06, 4, 24, PI * 1.25), 0x252a1e, [x, 1.45, 0], [0, PI / 2, -PI * 0.125]);
      for (const z of [-1.8, 1.8]) i.add(box(11, 0.1, 0.5), 0x6b5a3a, [2, 0.55, z]).add(box(11, 0.06, 0.06), 0x222222, [2, 1.25, z * 1.05]);
      for (let k = 0; k < 6; k++) i.add(box(0.7, 0.6, 0.7), 0x7a6a44, [6.5 - k * 0.15, 0.3 + (k % 2) * 0.6, (k % 3 - 1) * 0.8]);
      i.add(box(0.4, 0.3, 0.4), 0x111111, [-6.2, 3.35, 0]);
      g.add(i.mesh(SKIN, false));
      const inner = new THREE.Mesh(keep(cyl(2.35, 2.35, 16, 26, true)), keep(new THREE.MeshStandardMaterial({ color: 0x3c4232, roughness: 0.95, side: THREE.BackSide }))); inner.rotation.z = -PI / 2; inner.position.set(1, 1.45, 0); inner.receiveShadow = true; g.add(inner);
      lamp = new THREE.Mesh(keep(ball(0.22, 12, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a }))); lamp.position.set(-6.2, 3.1, 0); g.add(lamp);
      inLight = new THREE.PointLight(0xff3020, 26, 14, 1.6); inLight.position.set(-3.4, 2.7, 0); g.add(inLight);
      const pg = shapes(); for (let k = 0; k < 3; k++) pg.add(box(0.12, 2.6, 0.3), 0x222222, [0, 0, 0], [k * PI / 1.5, 0, 0]);
      props = new THREE.InstancedMesh(pg.geo(), ISKIN, 4); own.push(props.geometry); props.userData.z = [-8.6, -4.6, 4.6, 8.6]; g.add(props);
      return g;
    };
    // ----- the President's jet: white and navy with an ember cheatline. Its own group, so scenes can place and tilt it -----
    let jet = null, jetHull = null, jetHatch = null, jetHole = null, jetMark = null, jetSlide = null;
    BUILD.jet = () => {
      const g = new THREE.Group(), s = shapes(), WH = 0xf2efe8, NV = 0x203c74, EM = 0xff6a2b, BG = 0x9fb2cc, GL = 0x1b2333;
      s.add(cyl(R, R, 30, 30, true), WH, [0, 0, 0], [0, 0, -PI / 2]).add(cyl(R + 0.012, R + 0.012, 30, 14, true, PI / 2 - 0.95, 1.9), BG, [0, 0, 0], [0, 0, -PI / 2]);
      // the nose is only the front half of a ball: a whole one filled the cockpit, and its back half never shows from outside anyway
      s.add(new THREE.SphereGeometry(1, 13, 16, PI / 2, PI), WH, [15, 0, 0], [0, 0, 0], [4.4, R, R]).add(ball(1, 22, 14), WH, [-15, 0.35, 0], [0, 0, 0.06], [6.2, R * 0.92, R * 0.95]);
      for (const sd of [-1, 1]) {
        s.add(box(30, 0.2, 0.08), EM, [0, 0.42, sd * 2.165]).add(box(30, 0.42, 0.08), NV, [0, 0.06, sd * 2.19]);
        for (let x = -12.5; x <= 12.6; x += 0.95) s.add(box(0.3, 0.36, 0.08), GL, [x, 0.95, sd * 2.0]);
        for (const x of [-11, 10.6]) s.add(box(0.95, 1.6, 0.06), 0xc8c4ba, [x, 0.35, sd * 2.2]);
        for (const [x, z] of [[16.9, 0.45], [17.6, 0.32]]) s.add(box(0.5, 0.36, 0.08), GL, [x, 1.15, sd * (z + 0.9)], [0, sd * -0.5, 0]);
      }
      s.add(wing(16, 7.5, 2.2, 6.5, 0.42), WH, [2.5, -1.1, 0.6]).add(wing(16, 7.5, 2.2, 6.5, 0.42), WH, [2.5, -1.1, -0.6], [PI, 0, 0]);
      for (const z of [-11, -5.6, 5.6, 11]) { const x = 1.2 - Math.abs(z) / 16 * 6.5; s.add(cyl(0.72, 0.62, 3.4, 16), BG, [x, -2.0, z], [0, 0, -PI / 2]).add(cyl(0.55, 0.55, 0.1, 14), 0x22262e, [x + 1.71, -2.0, z], [0, 0, -PI / 2]).add(box(1.4, 0.7, 0.18), WH, [x + 0.2, -1.45, z]); }
      s.add(wing(8.2, 6.2, 2.4, 5.2, 0.4), NV, [-14.2, 1.6, 0], [-PI / 2, 0, 0]).add(box(5.4, 0.35, 0.46), EM, [-16.8, 4.4, 0], [0, 0, 0.68]);
      s.add(wing(7, 4.2, 1.6, 3.2, 0.3), WH, [-16.8, 0.9, 0.4]).add(wing(7, 4.2, 1.6, 3.2, 0.3), WH, [-16.8, 0.9, -0.4], [PI, 0, 0]);
      s.add(box(1.6, 0.1, 1.6), 0x8d939c, [HATCH, R - 0.02, 0]).add(box(0.1, 0.06, 1.2), 0x6a6f77, [HATCH, R + 0.04, 0]);
      const m = s.mesh(SKIN, true); g.add(m); jetHull = m;
      const name = new THREE.Mesh(keep(new THREE.PlaneGeometry(9, 1.1)), keep(new THREE.MeshBasicMaterial({ map: keep(canvasTex(1024, 128, (x, w, h) => { x.font = 'italic 900 92px Georgia, serif'; x.fillStyle = '#203c74'; x.textAlign = 'center'; x.fillText('EAGLE ONE', w / 2, 98, w - 20); })), transparent: true, depthWrite: false })));
      name.position.set(1, 1.42, 1.79); name.rotation.x = -0.7; g.add(name);
      jetMark = new THREE.Mesh(keep(new THREE.PlaneGeometry(3, 3)), keep(new THREE.MeshBasicMaterial({ map: keep(canvasTex(256, 256, (x, w) => { x.strokeStyle = '#ff2d2d'; x.lineWidth = 18; x.beginPath(); x.arc(w / 2, w / 2, 104, 0, 7); x.stroke(); x.lineWidth = 26; x.beginPath(); x.moveTo(70, 70); x.lineTo(186, 186); x.moveTo(186, 70); x.lineTo(70, 186); x.stroke(); })), transparent: true, depthWrite: false })));
      jetMark.rotation.x = -PI / 2; jetMark.position.set(MARK, R + 0.03, 0); g.add(jetMark);
      jetHatch = new THREE.Group(); { const q = shapes(); q.add(box(1.5, 0.1, 1.5), 0x9aa0a8, [0, 0, 0]).add(box(0.1, 0.12, 1.1), 0x5d636b, [0, 0.06, 0]); jetHatch.add(q.mesh(SKIN, true)); } jetHatch.position.set(HATCH, R + 0.02, 0); g.add(jetHatch);
      jetHole = new THREE.Mesh(keep(new THREE.CircleGeometry(0.85, 20)), keep(new THREE.MeshBasicMaterial({ color: 0x050505 }))); jetHole.rotation.x = -PI / 2; jetHole.position.set(HATCH, R + 0.04, 0); jetHole.visible = false; g.add(jetHole);
      jetSlide = new THREE.Group(); { const q = shapes(), L = 4.6; q.add(box(1.3, 0.16, L), 0xffc21f, [0, 0, 0]).add(cyl(0.12, 0.12, L, 8), 0xffd23a, [0.65, 0.14, 0], [PI / 2, 0, 0]).add(cyl(0.12, 0.12, L, 8), 0xffd23a, [-0.65, 0.14, 0], [PI / 2, 0, 0]); jetSlide.add(q.mesh(SKIN, true)); }
      jetSlide.position.set(10.6, -1.1, 3.95); jetSlide.rotation.x = 0.69; jetSlide.visible = false; g.add(jetSlide);
      jet = g; return g;
    };

    // ================= the scenes =================
    const sc = {}; let si = -1, S = null, st = 0, T = 0, ending = -1, cutT = 0;
    const scLen = id => SCENES[sceneIndex(id)].len * LEN;
    function pad(c) { if (!S || !S.pad) return; const ui = S.pad(c); if (ui) ctx.screen(c.seat, ui); }
    const padAll = () => C.forEach(pad);
    function status(c, msg) { if (c._st !== msg) { c._st = msg; ctx.status(c.seat, { msg }); } }
    function go(i) {
      if (S && S.exit) S.exit();
      if (i >= SCENES.length) { finish(); return; }
      goonsOn(false); nadesOn(false); if (general) general.root.visible = false; if (prez) prez.root.visible = false; CAM.shake = 0; scene.fog = noFog(); hemi.intensity = 1.2; key.intensity = 2.3; hemi.color.setHex(0xffe0c4); key.color.setHex(0xffc89a);
      si = i; const m = SCENES[i]; S = sc[m.id]; S.m = m; S.len = m.len * LEN; S.over = 0; st = 0; ending = -1; tagsOn = true; ringsOn = false; fxWind.set(0, 0, 0); CAM.wroll = 0; CAM.wfov = 50; CAM.rate = 3; el.xhs.innerHTML = ''; meter(null);
      for (const c of C) { c.stun = 0; c.inv = 0; c.k = {}; c.ch.st.squash = 0; c.ch.root.scale.setScalar(1); c.ch.root.rotation.set(0, 0, 0); c.ch.root.visible = true; c.ch.body.rotation.z = 0; c.ch.st.spin = 0; c.lab = ''; c.labT = 0; c.ch.hold(null); }
      setsOn(S.sets); S.enter(); prep(i); snap(); if (!S.noPush) { const back = _p.copy(CAM.p).sub(CAM.t); CAM.p.addScaledVector(back, 0.22); CAM.p.y += 0.6; }
      card(m); flash(0.5); whoosh(0.18, 1400, 0.35); if (i > 0) snd('hj-sting', 'ding', 0.5); cutT = T + 0.5;
      for (const c of C) { pad(c); status(c, m.obj.split('. ')[0]); }
      hud.className = 'hud-highjack cut sc-' + m.id;
      const b = BRIEF[m.id]; if (b) ctx.brief({ title: m.name, text: b[0], each: () => ({ title: m.name, body: b[0] + '\n\n' + b[1] }) });
    }
    // the scene wraps up: after `delay` seconds the next one cuts in
    const wrap = (delay = 1.2) => { if (ending < 0) ending = st + delay; };
    // a scene that runs out of time does its own ending (timeUp), and if it has none, the next scene just cuts in
    function stepScene(dt) {
      st += dt; S.step(dt);
      if (ending < 0 && st >= S.len && !S.over) { S.over = 1; const r = S.timeUp ? S.timeUp() : wrap(0.3); if (ending < 0 && r !== 'wait') wrap(2.5); }
      if (ending >= 0 && st >= ending) go(si + 1);
    }

    // ---------- 1. THE DROP: red light, green light, JUMP. Too slow and the boot does it for you ----------
    let bootM = null;
    sc.drop = {
      sets: ['sky', 'plane1', 'clouds', 'sea'],
      enter() {
        S.green = test ? 1.2 : 3.4 + rnd() * 2.2; S.bootAt = S.green + (test ? 2.2 : 3.2); S.len = S.bootAt + 4.4; S.lit = 'red'; S.first = null; S.boots = []; S.tease = test ? 1e9 : S.green - 1.3 - rnd() * 0.5; S.out = 0;
        C.forEach((c, k) => { const row = k >> 1, sd = k % 2 ? 1 : -1; c.x = -4.9 + row * 1.25; c.z = n % 2 && k === n - 1 ? 0 : sd * 0.62; c.y = 0; c.vx = c.vy = c.vz = 0; c.st = 'line'; c.jumpT = -1; c.spin = 0; c.face = -PI / 2; c.ch.root.scale.setScalar(0.92); c.wob = Math.random() * 6; });
        lamp.material.color.set(0xff2a2a); inLight.color.set(0xff3020); inLight.intensity = 26;
        clouds([-200, 60, -70, -12, -120, 120], V(-38, 0, 0), 90, [4, 10]); lightAt(0, 1, 0, 12, 60); sea.position.y = -260; winds([-40, -8.5, -7, 9, -9, 9], V(-70, 0, 0), 30);
        scene.fog = new THREE.Fog(0xc9808a, 120, 1300); hemi.intensity = 1.9;
        aim(V(-15.2, 1.7, 4.4), V(-2.5, 1.25, 0), 2); CAM.wfov = 40;
        if (!bootM) { const q = shapes(); q.add(cyl(0.18, 0.16, 1.3, 10), 0x56613b, [0, 0.75, 0]).add(box(0.42, 0.3, 0.7), 0x151515, [0, 0.1, 0.16]).add(box(0.44, 0.08, 0.74), 0x2a2a2a, [0, -0.06, 0.16]); bootM = q.mesh(SKIN, false); bootM.visible = false; sets.plane1.add(bootM); }
        say('SARGE', 'Red light. Nobody move. Nobody touch anything.', 2.6);
      },
      pad(c) { return c.jumpT >= 0 ? { kind: 'wait', title: c.s.booted ? 'BOOTED' : 'GERONIMO', body: 'Watch the big screen.' } : { kind: 'one', label: { label: 'JUMP!', sub: S.lit === 'red' ? 'wait for the green light' : 'GO GO GO' } }; },
      bot(c) { if (c.k.at == null) c.k.at = S.green + 0.3 + Math.random() * (Math.random() < 0.12 ? 5 : 2.2); return { x: 0, y: 0, down: false, pressed: st >= c.k.at && c.jumpT < 0 }; },
      step(dt) {
        if (S.lit === 'red' && st >= S.tease) { S.tease = 1e9; say('SARGE', S.line = ['Greeeen... is my favorite color. NOT YET.', 'And... GO-od evening, gentlemen. Wait for it.', 'GREE... no. That was my watch.'][(rnd() * 3) | 0], 1.5); } // (somebody always falls for it)
        if (S.lit === 'red' && st >= S.green) { S.lit = 'green'; lamp.material.color.set(0x39ff6a); inLight.color.set(0x30ff60); say('SARGE', 'GREEN LIGHT! GO GO GO!', 2.2); big('GO GO GO', '', 1.1, 'go'); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.18, vol: 0.06 }); padAll(); }
        for (const c of C) {
          if (c.jumpT < 0 && c.I.pressed) {
            c.jumpT = st; c.st = 'run'; pad(c);
            if (st < S.green) { tag(c, 'TOO EAGER', 1.6); c.k.eager = 1; earn(-1, 'TOO EAGER', c); } else { if (st - S.green < 1.3) earn(2, 'FAST JUMP', c); tag(c, ['GERONIMO!', 'YOLO!', 'WHEEE!', 'BYE MOM!', 'COWABUNGA!', 'NO REFUNDS!', 'HOLD MY BEER'][(Math.random() * 7) | 0], 1.3); }
            ctx.vibrate(c.seat, 60);
            if (!S.first && st >= S.green) { S.first = c; earn(1, 'FIRST OUT', c); }
          }
          if (c.jumpT < 0 && st >= S.bootAt && !S.boots.includes(c)) S.boots.push(c);
          if (c.st === 'run') { c.x -= 6 * dt; if (c.x < -6.6) c.y = (c.x + 6.6) * 0.3; if (c.x < -9.6) { c.st = 'dive'; c.vx = -5; c.vy = 3.2; c.vz = (Math.random() - 0.5) * 2; whoosh(0.12, 700, 0.6); } }
          else if (c.st === 'dive') { c.vy -= 11 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.spin += dt * 5; if (c.y < -14) c.st = 'gone'; }
          const ch = c.ch; ch.root.position.set(c.x, c.y, c.z); ch.root.rotation.set(0, c.face, 0); ch.root.visible = c.st !== 'gone';
          if (c.st === 'line') ch.st.move = S.lit === 'red' ? 'stand' : 'panic';
          else if (c.st === 'run') { ch.st.move = 'run'; ch.st.rate = 14; }
          else if (c.st === 'dive') { ch.st.move = 'tumble'; ch.root.rotation.set(0, c.face, -Math.min(1.4, c.spin * 0.5)); ch.st.spin = c.s.booted ? c.spin : 0; }
        }
        // the boot: one at a time, for everyone still standing in the plane
        const b = S.boots[0];
        if (b) {
          if (!b.k.bootT) { b.k.bootT = st; tag(b, 'BOOTED!', 2.5); b.s.booted = 1; b.jumpT = st; pad(b); if (S.boots.length === 1) say('SARGE', 'You too, sweetheart.', 2); }
          const k = (st - b.k.bootT) / 0.35; bootM.visible = true; bootM.position.set(b.x + 1.4 - Math.min(1, k) * 0.9, 0.75, b.z); bootM.rotation.set(0, 0, -0.9 + Math.min(1, k) * 1.6);
          if (k >= 1 && b.st === 'line') { b.st = 'dive'; b.vx = -9; b.vy = 4; b.vz = (Math.random() - 0.5) * 3; snd('hj-punch', 'thud', 0.8); CAM.shake = 0.4; }
          if (k > 1.6) { S.boots.shift(); bootM.visible = false; }
        }
        const sh = 0.04 * Math.sin(T * 9); sets.plane1.position.y = sh; sets.plane1.rotation.x = 0.01 * Math.sin(T * 0.7);
        inLight.intensity = S.lit === 'red' ? 20 + 9 * Math.sin(T * 6) : 26;
        // the camera watches them go: as the plane empties it pulls back and looks down the ramp at the drop
        const out = C.filter(c => c.st === 'dive' || c.st === 'gone').length / n; S.out = ease(S.out || 0, out, 1.6, dt);
        aim(V(lerp(-15.2, -21.5, S.out), lerp(1.7, 3.4, S.out), lerp(4.4, 8.5, S.out)), V(lerp(-2.5, -9, S.out), lerp(1.25, -3.2, S.out), 0), 2.2);
        if (props) { for (let k = 0; k < 4; k++) { _o.position.set(4.6, 3.3, props.userData.z[k]); _o.rotation.set(T * 40 + k, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); props.setMatrixAt(k, _o.matrix); } props.instanceMatrix.needsUpdate = true; }
        if (C.every(c => c.st === 'gone' || (c.st === 'dive' && c.y < -6))) wrap(0.6);
      },
      timeUp() { for (const c of C) if (c.jumpT < 0 && !S.boots.includes(c)) S.boots.push(c); if (!S.boots.length) wrap(0.3); },
      exit() { if (bootM) bootM.visible = false; },
    };

    // ---------- 2. FREEFALL: steer onto the jet below, dodge the geese, pull in the green ----------
    // Everyone falls at the same speed until they pull; the jet drifts and wobbles below. a is height over its roof.
    const FALL = fallPlan(LEN);
    const ft = a => Math.max(0, Math.round(a * 80 / 50) * 50);
    let geese = null; const GS = [];
    function makeGeese() { if (geese) return; const s = shapes(); s.add(ball(0.32, 10, 8), 0xe8e4dc, [0, 0, 0], [0, 0, 0], [1, 0.7, 1.7]).add(cyl(0.07, 0.09, 0.6, 8), 0x1a1a1a, [0, 0.18, 0.55], [0.9, 0, 0]).add(ball(0.12, 8, 6), 0x1a1a1a, [0, 0.38, 0.8]).add(cone(0.05, 0.18, 6), 0xff9a1a, [0, 0.36, 0.95], [PI / 2, 0, 0]).add(box(2.0, 0.05, 0.45), 0x9a968c, [0, 0.05, 0]);
          geese = new THREE.InstancedMesh(s.geo(), ISKIN, 21); own.push(geese.geometry); geese.frustumCulled = false; geese.castShadow = true; scene.add(geese); }
    function jetLocal(x, z) { const dx = x - S.jx, dz = z - S.jz, c = Math.cos(S.jyaw), s = Math.sin(S.jyaw); return { lx: -(dz * c - dx * s), lz: dx * c + dz * s }; }
    function onJet(lx, lz) { if (Math.abs(lz) < 2.1 && lx > -18 && lx < 18.5) return 'roof'; const sw = lx - (2.5 - Math.abs(lz) / 16 * 6.5); if (Math.abs(lz) < 16.4 && sw > -6 && sw < 1.4) return 'wing'; if (lx < -14 && lx > -20.5 && Math.abs(lz) < 7) return 'wing'; return ''; }
    sc.fall = {
      sets: ['sky', 'jet', 'clouds', 'sea'],
      enter() {
        S.jx = 0; S.jz = 0; S.jyaw = 0; S.jvx = 0; S.jvz = 0; S.pulled = 0; S.camA = null; S.len = FALL.secs; jet.position.set(0, -R, 0); jet.rotation.set(0, PI / 2, 0); jetMark.visible = true; jetHatch.visible = true; jetHole.visible = false;
        C.forEach((c, k) => { const a = k / n * PI * 2 + 0.4; c.x = Math.cos(a) * 3.6; c.z = 7 + Math.sin(a) * 2.6; c.a = FALL.a0 + Math.random() * 2; c.vx = c.vz = 0; c.chute = false; c.land = ''; c.st = 'fall'; c.stun = c.s.booted ? 1.2 : 0; c.spin = 0; c.lx = null; c.ch.root.scale.setScalar(1); });
        layCash();
        clouds([-90, 90, -70, 150, -90, 90], V(0, 0, 6), 70, [4, 9]); sea.position.y = -420; lightAt(0, 0, 0, 22, 120);
        scene.fog = new THREE.Fog(0x8f6f9a, 120, 900); hemi.intensity = 1.25;
        makeGeese(); geese.visible = true; geese.count = 0; GS.length = 0;
        // three flocks, each timed to cross the crowd as it falls past their height
        for (const [h, sd] of [[FALL.a0 * 0.75, 1], [FALL.a0 * 0.52, -1], [FALL.zone[1] + 9, 1]]) { const tCross = (FALL.a0 - h) / FALL.v, sp = 7.5; for (let q = 0; q < 7; q++) { const row = Math.ceil(q / 2), lat = (q % 2 ? 1 : -1) * row; GS.push({ h, x0: -sd * sp * 3.4 + -sd * row * 1.1, z0: 4 + lat * 1.2 + (Math.random() - 0.5) * 3, vx: sd * sp, t0: tCross - 3.4, hit: 0, flap: Math.random() * 6 }); } }
        winds([-14, 14, FALL.a0 - 28, FALL.a0 + 6, -6, 20], V(0, 62, 0), 46); scene.fog.near = 150; scene.fog.far = 1100;
        S.flash = 0; say('CONTROL', 'Target is the big white plane. The OTHER big white plane.', 3); meter('ALTITUDE', 1, { zone: [FALL.zone[0] / FALL.a0, FALL.zone[1] / FALL.a0], val: ft(FALL.a0) + ' FT', cls: 'alt' });
        aim(V(0, FALL.a0 + 12, 12), V(0, FALL.a0 - 16, 5.5), 4); CAM.wfov = 55;
      },
      pad(c) {
        if (c.land) return { kind: 'wait', title: c.land === 'miss' ? 'SNAGGED ON THE TAIL' : c.land === 'bull' ? 'BULLSEYE!' : 'TOUCHDOWN', body: 'Watch the big screen.' };
        return { kind: 'stick', hint: 'Steer onto the plane', buttons: [c.chute ? { label: 'CHUTE OUT', sub: 'steer to the red X' } : { label: 'PULL', sub: 'in the green' }] };
      },
      bot(c) {
        if (c.land) return ZERO; const L = jetLocal(c.x, c.z), lead = c.chute ? 0.9 : 1.6; let tx = S.jx + Math.sin(S.jyaw) * MARK + S.jvx * lead + (c.k.ox ??= (Math.random() - 0.5) * 4), tz = S.jz - Math.cos(S.jyaw) * MARK + S.jvz * lead + (c.k.oz ??= (Math.random() - 0.5) * 3);
        if (!c.chute) { let bd = 9; for (const m of CASH) { const dh = c.a - m.h; if (m.got || dh < 0 || dh > 24) continue; const d = Math.hypot(m.x - c.x, m.z - c.z); if (d < bd && d < 1 + dh / FALL.v * 5.5) { bd = d; tx = m.x; tz = m.z; } } }
        for (const g of GS) if (!g.hit && Math.abs(g.h - c.a) < 9 && g.on && Math.hypot(g.x - c.x, g.z - c.z) < 4) { tx = c.x + (c.x - g.x) * 3; tz = c.z + (c.z - g.z) * 3; }
        const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, d / 2.5);
        c.k.pullAt ??= lerp(FALL.zone[0] + 3, FALL.zone[1] - 2, Math.random()) - (Math.random() < 0.1 ? 14 : 0);
        return { x: dx / d * k, y: -dz / d * k, down: false, pressed: !c.chute && c.a < c.k.pullAt && L != null };
      },
      step(dt) {
        const t = st; S.jvx = 4.6 * 0.23 * Math.cos(t * 0.23); S.jvz = 3.2 * 0.31 * Math.cos(t * 0.31 + 0.7);
        S.jx = 4.6 * Math.sin(t * 0.23); S.jz = 3.2 * Math.sin(t * 0.31 + 0.7) - 1.5; S.jyaw = 0.07 * Math.sin(t * 0.4);
        jet.position.set(S.jx, -R + Math.sin(t * 1.3) * 0.1, S.jz); jet.rotation.set(0, PI / 2 + S.jyaw, 0.04 * Math.sin(t * 0.4));
        let sumA = 0, cnt = 0, mx = 0, mz = 0;
        for (const c of C) {
          const ch = c.ch;
          if (!c.land) {
            if (c.stun > 0) c.stun -= dt;
            const I = c.stun > 0 ? ZERO : c.I, resp = c.chute ? 3.4 : 3.2, max = c.chute ? 3.8 : 6.8;
            c.vx += (I.x * max - c.vx) * Math.min(1, dt * resp); c.vz += (-I.y * max - c.vz) * Math.min(1, dt * resp);
            if (c.stun > 0) { c.vx *= 1 - dt * 0.5; c.vz *= 1 - dt * 0.5; }
            c.x += c.vx * dt; c.z += c.vz * dt;
            if (!c.chute && c.I.pressed && c.stun <= 0) {
              if (c.a > FALL.zone[1] + FALL.early) { tag(c, 'NOT YET!', 0.9); }
              else { c.chute = true; c.pullA = c.a; ctx.vibrate(c.seat, 50); if (c.a <= FALL.zone[1] && c.a >= FALL.zone[0]) { earn(1, 'CLEAN PULL', c); tag(c, 'NICE PULL', 1.2); } else tag(c, c.a > FALL.zone[1] ? 'EARLY…' : 'LATE!', 1.2); pad(c); whoosh(0.15, 500, 0.4); }
            }
            if (!c.chute && c.a <= FALL.auto) { c.chute = true; c.s.splat = 1; tag(c, 'WAY TOO LATE', 1.5); pad(c); }
            c.a -= (c.chute ? (c.s.splat ? FALL.v * 0.8 : FALL.chute) : FALL.v) * dt;
            // money in the air
            if (!c.chute) for (const m of CASH) if (!m.got && Math.abs(m.h - c.a) < 1.3 && Math.hypot(m.x - c.x, m.z - c.z) < 1.9) { m.got = 1; c.s.cash++; earn(1, 'CASH', c); tag(c, '+$1M', 0.9); ctx.vibrate(c.seat, 40); ctx.tone({ type: 'square', f0: 990, f1: 1480, dur: 0.1, vol: 0.05 }); spray(m.x, m.h, m.z, 7, [0x57d26b, 0xc8f0b0, 0xffd23a], { sp: 5, up: 3, s: 0.1, g: -4, life: 1.1 }); }
            // the geese
            for (const g of GS) if (g.on && !g.hit && Math.abs(g.h - c.a) < 1.4 && Math.hypot(g.x - c.x, g.z - c.z) < 1.35) { g.hit = 1; c.stun = 1.1; c.vx += Math.sign(c.x - g.x || 1) * 5; tag(c, 'BONK', 1.2); pow(c.x, c.a + 0.8, c.z, 'HONK!', 'wht'); ctx.tone({ type: 'square', f0: 330, f1: 250, dur: 0.22, vol: 0.06 }); spray(c.x, c.a + 0.5, c.z, 8, [0xffffff, 0xdddddd], { sp: 4, up: 2, s: 0.08, g: 2, life: 1.2 }); }
            // the roof (or the wings) comes up to meet them
            const L = jetLocal(c.x, c.z), on = onJet(L.lx, L.lz), floor = on === 'wing' ? -1.1 - R + 0.4 : 0;
            if (on && c.a <= floor + 0.05) {
              const d = Math.hypot(L.lx - MARK, L.lz); c.land = on === 'roof' && d < 1.7 ? 'bull' : on; c.lx = L.lx; c.lz = L.lz; c.a = floor; pad(c);
              c.ch.st.squash = 1; puff(c.x, floor + 0.15, c.z, 0.3, 0.8, 0, 0.4, 0); ctx.vibrate(c.seat, c.s.splat ? 200 : 80); snd('hj-metal', 'thud', 0.3);
              if (c.land === 'bull') { earn(5, 'BULLSEYE', c); c.s.bull = 1; tag(c, 'BULLSEYE!', 2.5); snd('hj-win', 'ding', 0.5); }
              else { earn(on === 'roof' ? 3 : 2, on === 'roof' ? 'TOUCHDOWN' : 'ON THE WING', c); tag(c, on === 'roof' ? 'TOUCHDOWN' : 'WING WALKER', 2); }
              if (c.s.splat) { CAM.shake = Math.max(CAM.shake, 0.5); tag(c, 'SPLAT', 2.5); snd('hj-punch', 'thud', 0.7); }
            } else if (!on && c.a < -3) { c.land = 'miss'; c.s.missed = 1; c.lx = -16; c.lz = 0; tag(c, 'MISSED THE PLANE', 2.5); pad(c); }
          } else if (c.land === 'miss') { c.a -= 3 * dt; c.z += 14 * dt; }
          else { const p = jetLocal(c.x, c.z); c.x += S.jvx * dt; c.z += S.jvz * dt; void p; }
          // the body: face down and spread out while falling, upright under a canopy
          ch.root.position.set(c.x, c.a, c.z); ch.root.visible = !(c.land === 'miss' && c.a < -20);
          if (!c.chute) { ch.st.move = 'tumble'; ch.root.rotation.set(PI / 2 - 0.25 + c.vz * 0.04, 0, -c.vx * 0.06); ch.st.spin = c.stun > 0 ? (c.spin += dt * 9) : 0; }
          else if (!c.land || c.land === 'miss') { ch.st.move = 'cheer'; ch.st.spin = 0; ch.root.rotation.set(0.1 + c.vz * 0.03, PI, -c.vx * 0.05); }
          else { ch.st.move = c.s.splat ? 'sit' : 'cheer'; ch.root.rotation.set(0, PI, 0); }
          if (!c.land) { sumA += c.a; mx += c.x; mz += c.z; cnt++; }
          if (c.chute && !c.land) status(c, 'Steer to the red X'); else if (!c.land) status(c, `${ft(c.a)} FT${c.a < FALL.zone[1] && c.a > FALL.zone[0] ? ': PULL NOW!' : ''}`); else status(c, 'Landed');
        }
        canopies(dt); drawCash();
        // the geese fly across
        let gk = 0; for (const g of GS) { const tt = t - g.t0; g.on = tt > -6 && tt < 9; if (!g.on && tt > 9) continue; g.x = g.x0 + g.vx * tt; g.z = g.z0; if (g.hit) { g.hy = (g.hy || 0) + dt * 6; } if (gk >= geese.count && gk < 21) geese.count = gk + 1; _o.position.set(g.x, g.h - (g.hy || 0) + Math.sin(T * 9 + g.flap) * 0.08, g.z); _o.rotation.set(g.hit ? T * 8 : 0, g.vx > 0 ? PI / 2 : -PI / 2, 0); _o.scale.set(1, 1 + Math.sin(T * 12 + g.flap) * 0.25, 1); _o.updateMatrix(); geese.setMatrixAt(gk++, _o.matrix); }
        geese.count = gk; geese.instanceMatrix.needsUpdate = true;
        // the camera rides just above the crowd, looking down at the jet
        let topA = 0; for (const c of C) if (!c.land) topA = Math.max(topA, c.a + (c.chute ? 5 : 0));
        if (cnt) { sumA /= cnt; mx /= cnt; mz /= cnt; S.camA = sumA; S.mx = mx; S.mz = mz; } else { sumA = S.camA ?? 0; mx = S.mx ?? 0; mz = S.mz ?? 0; }
        if (skBox) { if (cnt && sumA > 6) { skBox[0] = mx - 14; skBox[1] = mx + 14; skBox[2] = sumA - 28; skBox[3] = sumA + 6; skBox[4] = mz - 12; skBox[5] = mz + 12; } else streaks.visible = false; }
        const low = clamp(sumA / 50, 0, 1), fx = lerp(S.jx, mx, 0.55), fz = lerp(S.jz - MARK, mz, 0.55);
        aim(V(fx, Math.max(sumA + 7 + low * 5, topA + 8), fz + 7 + low * 1.5), V(fx, sumA - 10, fz - 2.5), 5);
        const minA = Math.min(...C.map(c => c.land ? FALL.a0 : c.a));
        meter('ALTITUDE', clamp(minA / FALL.a0, 0, 1), { zone: [FALL.zone[0] / FALL.a0, FALL.zone[1] / FALL.a0], val: ft(Math.max(0, minA)) + ' FT', cls: 'alt' + (minA < FALL.zone[1] && minA > FALL.zone[0] ? ' go' : '') });
        if (!S.pulled && minA < FALL.zone[1]) { S.pulled = 1; big('PULL!', '', 1.2, 'go'); }
        if (C.every(c => c.land)) wrap(1.6);
      },
      timeUp() { for (const c of C) if (!c.land) { c.land = 'miss'; c.s.missed = 1; c.lx = -16; } wrap(0.6); },
      exit() { if (geese) geese.visible = false; if (cashM) cashM.visible = false; if (chutes) chutes.visible = false; jetMark.visible = false; meter(null); },
    };
    // money on the way down: somebody's briefcase came open. One more than half the crew at each height, near the line they fall along
    const CASH = []; let cashM = null;
    function makeCash() { if (cashM) return; const s = shapes(); s.add(box(1.5, 0.34, 0.8), 0x4fb860, [0, 0, 0]).add(box(1.52, 0.36, 0.26), 0xf4efd8, [0, 0, 0]).add(box(1.1, 0.02, 0.5), 0x9be0a0, [0, 0.175, 0]).add(cyl(0.17, 0.17, 0.03, 14), 0xffd23a, [0, 0.19, 0]);
        cashM = new THREE.InstancedMesh(s.geo(), ISKIN, 16); own.push(cashM.geometry); cashM.frustumCulled = false; cashM.visible = false; scene.add(cashM); }
    function layCash() {
      makeCash(); CASH.length = 0; cashM.visible = true; const per = Math.min(4, 1 + Math.ceil(n / 2)), hs = [0.86, 0.68, 0.52, 0.4].map(k => FALL.a0 * k).filter(h => h > FALL.zone[1] + 12);
      for (const h of hs) { const a0 = rnd() * 6.28; for (let k = 0; k < per && CASH.length < 16; k++) { const a = a0 + k / per * PI * 2, d = 1.6 + rnd() * 3.6; CASH.push({ h: h + (k - per / 2) * 1.5, x: Math.cos(a) * d, z: 6.5 + Math.sin(a) * d * 0.8, got: 0, w: rnd() * 6 }); } }
    }
    function drawCash() { let k = 0; for (const m of CASH) { if (m.got || m.h > (S.camA ?? 1e9) + 5) continue; _o.position.set(m.x, m.h + Math.sin(T * 2 + m.w) * 0.2, m.z); _o.rotation.set(0.5 + 0.35 * Math.sin(T * 3 + m.w), T * 2.2 + m.w, 0.3 * Math.sin(T * 2.3 + m.w)); _o.scale.setScalar(1.05); _o.updateMatrix(); cashM.setMatrixAt(k++, _o.matrix); } cashM.count = k; cashM.instanceMatrix.needsUpdate = true; }
    // the canopies: one instanced mesh, each in its owner's colour
    let chutes = null;
    function makeChutes() { if (chutes) return; const s = shapes(); s.add(new THREE.SphereGeometry(1.6, 16, 6, 0, PI * 2, 0, PI * 0.42), 0xffffff, [0, 0, 0], [0, 0, 0], [1.3, 0.75, 0.9]); for (const [x, z] of [[-1.5, -0.8], [1.5, -0.8], [-1.5, 0.8], [1.5, 0.8]]) s.add(cyl(0.012, 0.012, 2.6, 4), 0x222222, [x * 0.5, -1.05, z * 0.5], [z * 0.25, 0, -x * 0.22]);
        chutes = new THREE.InstancedMesh(s.geo(), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })), 7); own.push(chutes.geometry); chutes.frustumCulled = false; chutes.castShadow = true; scene.add(chutes); C.forEach((c, i) => chutes.setColorAt(i, _c.set(c.col))); chutes.instanceColor.needsUpdate = true; }
    function canopies() {
      makeChutes();
      chutes.visible = true; let k = 0;
      for (const c of C) { if (!c.chute || (c.land && c.land !== 'miss')) continue; const r = c.ch.root; _o.position.set(r.position.x, r.position.y + c.ch.height + 2.3, r.position.z); _o.rotation.set(c.vz * 0.04, 0, -c.vx * 0.04); _o.scale.setScalar(Math.min(1, (c.pullA - c.a) / 2 + 0.2)); _o.updateMatrix(); chutes.setMatrixAt(k, _o.matrix); chutes.setColorAt(k, _c.set(c.col)); k++; }
      chutes.count = k; chutes.instanceMatrix.needsUpdate = true; if (chutes.instanceColor) chutes.instanceColor.needsUpdate = true;
    }

    // ---------- 3. THE ROOF: crawl into the wind to the hatch, hold on in the gusts, plant the bomb, get clear ----------
    const roofY = z => Math.sqrt(Math.max(0, R * R - Math.min(z * z, R * R * 0.96)));
    let bomb = null;
    function windsCalm() { winds([-26, 34, 0.5, 8, -8, 6], V(-55, 0, 0), 40); }
    sc.roof = {
      sets: ['sky', 'jet', 'clouds', 'sea'],
      enter() {
        jet.position.set(0, 0, 0); jet.rotation.set(0, 0, 0); jetMark.visible = true; jetHatch.visible = true; jetHatch.position.set(HATCH, R + 0.02, 0); jetHatch.rotation.set(0, 0, 0); jetHole.visible = false;
        S.plant = 0; S.need = Math.round((14 + 4 * n) * (test ? 0.35 : 1)); S.armed = -1; S.blown = false; S.first = null; S.gust = { at: 3.6 + rnd() * 1.4, warn: 0, on: 0 }; S.gi = 0; S.beep = 0;
        C.forEach((c, k) => {
          const land = c.land || 'roof'; if (c.lx == null) c.lx = -12 + rnd() * 8; c.lane = ((k % 4) - 1.5) * 0.5 + (k > 3 ? 0.25 : 0);
          c.x = land === 'miss' ? -16 : clamp(c.lx ?? -10, -13.5, MARK + 3) + (land === 'bull' ? 1 : 0); c.z = c.lane; c.vx = 0; c.st = land === 'miss' ? 'dangle' : 'crawl'; c.k.dangle = land === 'miss' ? 2.6 + k * 0.15 : 0; c.hold = false; c.atH = false;
        });
        clouds([-170, 170, -70, -8, -170, -30], V(-70, 0, 0), 80, [5, 12]); windsCalm();
        lightAt(0, 2, 0, 20, 90); scene.fog = new THREE.Fog(0xb77a8c, 90, 650); hemi.intensity = 1.2; sea.position.y = -380;
        if (!bomb) { const q = shapes(); q.add(box(0.7, 0.3, 0.5), 0x3a3a3a, [0, 0.15, 0]).add(box(0.4, 0.14, 0.3), 0x1a1a1a, [0, 0.36, 0]).add(box(0.3, 0.1, 0.06), 0xff2d2d, [0, 0.38, 0.16]); for (const x of [-0.25, 0, 0.25]) q.add(cyl(0.07, 0.07, 0.6, 8), 0xc8462a, [x, 0.16, 0], [PI / 2, 0, 0]); bomb = q.mesh(SKIN, true); jet.add(bomb); }
        bomb.visible = false; bomb.position.set(HATCH - 0.55, R + 0.03, 0.6);
        aim(V(-7, 4.4, 12.6), V(-7, 2.6, 0), 2.2); CAM.wfov = 45; fxWind.set(-16, 0, 0);
        say('CONTROL', 'Crawl to the hatch. Plant the bomb. Try not to blow away.', 3);
      },
      pad(c) {
        if (S.blown || c.st === 'in') return { kind: 'wait', title: 'BOOM', body: 'You are going into the plane.' };
        if (c.st === 'dangle') return { kind: 'wait', title: 'BLOWN OFF', body: 'You are back on the roof in a moment.' };
        if (S.armed >= 0) return { kind: 'stick', hint: '◀ Run back! It blows up', buttons: [{ label: 'HOLD ON', sub: 'hold it in a gust' }] };
        if (c.atH) return { kind: 'stick', hint: 'Plant the bomb', buttons: [{ label: 'PLANT!', sub: 'mash it' }] };
        return { kind: 'stick', hint: 'Crawl ▶ to the hatch', buttons: [{ label: 'HOLD ON', sub: 'hold it in a gust' }] };
      },
      bot(c) {
        if (c.st !== 'crawl' || S.blown) return ZERO;
        if (S.armed >= 0) return { x: Math.abs(c.x - HATCH) < 4.5 ? -1 : 0, y: 0, down: false, pressed: false };
        if (c.atH) { const p = st >= (c.k.next ?? 0); if (p) c.k.next = st + 0.12 + rnd() * 0.12; return { x: 0.3, y: 0, down: false, pressed: p }; }
        const g = S.gust, r = c.k['r' + S.gi] ??= 0.2 + rnd() * 0.8, brave = c.k['b' + S.gi] ??= rnd() < 0.12;
        if (((g.warn && st > g.warn + r) || g.on) && !brave) return { x: 0, y: 0, down: true, pressed: false };
        return { x: 1, y: 0, down: false, pressed: false };
      },
      step(dt) {
        const g = S.gust;
        if (!S.blown && S.armed < 0) {
          if (!g.warn && st >= g.at) { g.warn = st; big('GUST!', 'HOLD THE BUTTON', 1.3, 'bad'); whoosh(0.3, 380, 1.8); for (const c of C) if (c.st === 'crawl') status(c, 'GUST! HOLD ON!'); }
          if (g.warn && !g.on && st >= g.warn + 1.4) { g.on = st; winds([-26, 34, 0.5, 8, -8, 6], V(-130, 0, 0), 60); CAM.shake = Math.max(CAM.shake, 0.55); }
          if (g.on && st >= g.on + 1.7) { g.on = 0; g.warn = 0; g.at = st + 3.4 + rnd() * 2.2; S.gi++; windsCalm(); }
        }
        const gust = !!g.on;
        for (const c of C) {
          const ch = c.ch, I = c.I;
          if (c.st === 'dangle') { // snagged on the tail fin, upside down, until they climb back on
            c.k.dangle -= dt; ch.root.position.set(-19.1 + Math.sin(T * 2.3 + c.i) * 0.2, 8.9 - c.i * 0.05, (c.i - 3) * 0.12); ch.root.rotation.set(0, PI / 2, PI + Math.sin(T * 3 + c.i) * 0.35); ch.st.move = 'panic'; ch.st.spin = 0;
            if (c.k.dangle <= 0) { c.st = 'crawl'; c.x = -14.5; c.vx = 0; tag(c, 'BACK ON', 1); pad(c); }
            continue;
          }
          if (c.st === 'in') { ch.root.visible = false; continue; }
          if (c.st === 'blown') { // tumbling back down the roof
            c.vx -= 7 * dt; c.x += c.vx * dt; c.k.blT -= dt;
            if (c.x < -16.2) { c.st = 'dangle'; c.k.dangle = 2.3; if (!c.s.charred) c.s.off = 1; tag(c, 'BLOWN OFF', 2); snd('hj-metal', 'thud', 0.5); pad(c); continue; }
            if (c.k.blT <= 0) { c.st = 'crawl'; c.vx = 0; pad(c); }
          } else if (c.st === 'crawl') {
            if (S.blown) { // everybody into the hole
              if (st > S.blownT + 0.9 + c.i * 0.12) { c.x += clamp(HATCH - c.x, -7 * dt, 7 * dt); if (Math.abs(c.x - HATCH) < 0.2 && !c.k.jumped) { c.k.jumped = 1; ch.jump(4.5); c.k.inT = st + 0.45; } if (c.k.jumped && st > c.k.inT) { c.st = 'in'; pad(c); } }
            } else {
              c.hold = I.down || c.atH;
              const push = I.down ? 0 : 3.1 * clamp(I.x, -1, 1);
              let wind = c.atH ? 0 : S.armed >= 0 ? -0.5 : -1.35; if (gust) wind = c.hold ? 0 : -7.5;
              c.vx += (push + wind - c.vx) * Math.min(1, dt * 4);
              if (gust && !c.hold) { c.st = 'blown'; c.k.blT = 0.9; c.vx = Math.min(c.vx, -4); tag(c, 'WHOOOA', 1.2); }
              c.x = clamp(c.x + c.vx * dt, -16.5, HATCH + 0.4);
              const at = Math.abs(c.x - HATCH) < 1.3 && S.armed < 0;
              if (at !== c.atH) { c.atH = at; pad(c); if (at && !c.k.arrived) { c.k.arrived = 1; earn(1, 'AT THE HATCH', c); if (!S.first) { S.first = c; earn(1, 'FIRST THERE', c); say(c.seat.name, 'At the hatch! Who has the bomb? Oh. Me.', 2.4); } } }
              if (c.atH && I.pressed) { S.plant++; c.s.plant++; ctx.tone({ type: 'square', f0: 500 + S.plant * 9, f1: 520 + S.plant * 9, dur: 0.05, vol: 0.03 }); spray(HATCH - 0.3, R + 0.4, c.z, 2, [0xffd23a, 0xffffff], { sp: 2, up: 2, s: 0.05, life: 0.5, g: 6 }); spark(HATCH - 0.4, R + 0.3, c.z, 0.45, 0xffe28a, 0.08); if (S.plant >= S.need) arm(); }
            }
          }
          // the body: leaning into the wind, flat in a gust, tumbling when blown
          ch.root.visible = true; ch.root.position.set(c.x, roofY(c.z) - 0.05, c.z);
          if (c.st === 'blown') { ch.st.move = 'tumble'; ch.root.rotation.set(0, PI / 2, 0); ch.st.spin = (c.k.sp = (c.k.sp || 0) + dt * 11); }
          else if (S.blown && c.k.jumped) { ch.st.move = 'air'; ch.st.spin = 0; ch.root.rotation.set(0, PI / 2, 0); }
          else if (c.hold && !S.blown) { ch.st.move = c.atH && st - (c.k.pT2 ?? -9) < 0.2 ? 'stomp' : 'duck'; if (c.atH && I.pressed) c.k.pT2 = st; ch.st.spin = 0; ch.root.rotation.set(0, PI / 2, 0); }
          else { const back = c.vx < -0.6 && S.armed >= 0; ch.st.move = Math.abs(c.vx) > 0.25 || S.blown ? 'run' : 'stand'; ch.st.rate = back || S.blown ? 13 : 6; ch.st.spin = back ? 0.2 : 0.5; ch.root.rotation.set(0, back ? -PI / 2 : PI / 2, 0); }
        }
        // the bomb: three seconds of beeping, then the hatch goes
        if (S.armed >= 0 && !S.blown) { const left = S.armed + 3 - st; if (st >= S.beep) { S.beep = st + (left < 1 ? 0.12 : 0.3); ctx.tone({ type: 'square', f0: 1400, f1: 1400, dur: 0.05, vol: 0.05 }); spark(HATCH - 0.55, R + 0.5, 0.6, 0.55, 0xff2a2a, 0.1); } meter('FUSE', clamp(left / 3, 0, 1), { val: left.toFixed(1) + ' S', cls: 'bad' }); if (left <= 0) blowHatch(); }
        else if (!S.blown) meter('BOMB', S.plant / S.need, { val: `${Math.min(S.plant, S.need)} / ${S.need}` });
        if (S.blown) { const h = S.hv; h.vy -= 9.8 * dt; jetHatch.position.y += h.vy * dt; jetHatch.position.x -= 9 * dt; jetHatch.rotation.x += dt * 7; jetHatch.rotation.z += dt * 4; if (jetHatch.position.y < -30) jetHatch.visible = false; }
        // the camera slides along with the crew
        let x0 = 99, x1 = -99; for (const c of C) if (c.st === 'crawl' || c.st === 'blown') { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); }
        if (x1 > -99) { S.cx = clamp((x0 + x1) / 2 + 1.6, -9, 6.5); S.cd = 11.2 + Math.max(0, x1 - x0 - 8) * 0.62; } const cx = S.cx ?? 6, cd = S.cd ?? 12.6; aim(V(cx, 2.6 + cd * 0.14, cd), V(cx, 2.75, 0), 1.6);
      },
      timeUp() { if (!S.blown && S.armed < 0) arm(true); return 'wait'; }, // (the Sarge lights it: the crew gets the same three seconds to run)
      exit() { streaks.visible = false; if (bomb) bomb.visible = false; meter(null); },
    };
    function arm(late) { S.armed = st; S.gust.on = 0; S.gust.warn = 0; windsCalm(); bomb.visible = true; if (!late) earn(4, 'BOMB PLANTED'); big('BOMB IS LIT', 'RUN BACK!', 1.4, 'bad'); say('SARGE', late ? 'Too slow. I am lighting it. MOVE!' : 'Three seconds! MOVE!', 2); snd('hj-door', 'click', 0.6); for (const c of C) { c.atH = false; pad(c); } }
    function blowHatch() {
      S.blown = true; S.blownT = st; S.hv = { vy: 11 }; blast(HATCH, R + 0.7, 0, 3.6, 10, R + 0.06); snd('hj-boom', 'thud', 0.9); bomb.visible = false; jetHole.visible = true; meter(null);
      for (const c of C) if (c.st === 'crawl' || c.st === 'blown') { if (Math.abs(c.x - HATCH) < 2.6) { c.s.charred = 1; tag(c, 'CHARRED', 2.2); c.st = 'blown'; c.vx = -6; c.k.blT = 0.8; earn(-1, 'TOO CLOSE'); spray(c.x, R + 1, c.z, 8, [0x222222, 0x555555], { sp: 3, up: 4, s: 0.1 }); } else if (S.armed >= 0) earn(1, 'CLEAR', c); }
      say('SARGE', 'Hatch is open. Everybody in!', 2.2); for (const c of C) pad(c); wrap(3.4);
    }
    // ================= the cargo hold: a metal box with a door for goons, a cargo door on the back wall and a hole in the roof =================
    let hDoor = null, hRed = null, hBeam = null, hLamp = null;
    const HX = -3.5, HZ = -4.6; // where the cargo door is (THE DOOR blows it out)
    BUILD.hold = () => {
      const g = new THREE.Group(), s = shapes(), FL = 0x6a7684, WL = 0x8f9bab, RB = 0x55606e, YL = 0xffc21f, K = 0x15171b;
      s.add(box(22.6, 0.3, 9.8), FL, [0, -0.15, -0.3]);
      for (let x = -10.5; x <= 10.6; x += 1.5) s.add(box(0.06, 0.02, 9.4), 0x3b4047, [x, 0.012, -0.3]);
      for (const z of [-4.25, 4.25]) for (let i = 0; i < 27; i++) s.add(box(0.4, 0.02, 0.2), i % 2 ? YL : K, [-10.4 + i * 0.8, 0.014, z]);
      s.add(box(22.6, 5.6, 0.3), WL, [0, 2.8, -5.05]);
      for (let x = -10; x <= 10.1; x += 2) s.add(box(0.36, 5.6, 0.3), RB, [x, 2.8, -4.85]);
      for (const sd of [-1, 1]) s.add(box(0.3, 5.6, 9.8), WL, [sd * 11.45, 2.8, -0.3]).add(box(0.3, 0.6, 9.8), RB, [sd * 11.28, 0.3, -0.3]);
      s.add(box(0.12, 2.6, 2.0), K, [11.28, 1.3, 0]).add(box(0.36, 0.22, 2.5), YL, [11.2, 2.72, 0]).add(box(0.36, 2.7, 0.2), YL, [11.2, 1.35, -1.15]).add(box(0.36, 2.7, 0.2), YL, [11.2, 1.35, 1.15]);
      for (const [x, y, z, w] of [[6.5, 0.5, -4.25, 1], [7.6, 0.5, -4.25, 1], [7.05, 1.5, -4.25, 1], [-8.8, 0.6, -4.15, 1.2], [-9.7, 0.6, 3.3, 1.2], [9.6, 0.45, 3.5, 0.9]]) s.add(box(w, w, w), 0x8a6a3e, [x, y, z]).add(box(w + 0.02, 0.1, w + 0.02), 0x5e4728, [x, y, z]).add(box(0.1, w + 0.02, w + 0.02), 0x5e4728, [x, y, z]);
      for (const [x, z] of [[4.4, -4.35], [5.25, -4.35], [-6.9, -4.3]]) s.add(cyl(0.4, 0.4, 1.1, 14), 0x2f5b8a, [x, 0.55, z]).add(cyl(0.41, 0.41, 0.08, 14), 0x1f3b5a, [x, 0.8, z]);
      for (const x of [-9, 1.5, 9]) s.add(box(1.6, 0.06, 0.06), 0x8a8f98, [x, 3.6, -4.65]).add(box(0.06, 1.2, 0.06), 0x8a8f98, [x - 0.8, 3.0, -4.65]).add(box(0.06, 1.2, 0.06), 0x8a8f98, [x + 0.8, 3.0, -4.65]);
      s.add(box(2.9, 0.18, 0.3), YL, [HX, 2.85, -4.75]).add(box(0.18, 2.7, 0.3), YL, [HX - 1.4, 1.45, -4.75]).add(box(0.18, 2.7, 0.3), YL, [HX + 1.4, 1.45, -4.75]);
      s.add(box(2.6, 2.4, 0.04), 0xffd6a8, [HX, 1.45, -4.9]); // the sky behind the cargo door
      g.add(s.mesh(SKIN, false));
      const dd = shapes(); dd.add(box(2.6, 2.5, 0.18), 0x8b929c, [0, 0, 0]).add(box(2.3, 0.12, 0.22), YL, [0, 1.02, 0]).add(box(0.18, 0.5, 0.24), 0x2a2a2a, [0.9, 0, 0.05]).add(box(2.2, 0.06, 0.2), 0x6a717b, [0, -0.4, 0.02]);
      hDoor = dd.mesh(SKIN, true); hDoor.position.set(HX, 1.45, -4.78); g.add(hDoor);
      hLamp = new THREE.Mesh(keep(ball(0.22, 12, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xff2020 }))); hLamp.position.set(HX, 3.25, -4.6); g.add(hLamp);
      hRed = new THREE.PointLight(0xff2020, 0, 16, 1.5); hRed.position.set(HX, 3.0, -3.6); g.add(hRed);
      hBeam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.9, 1.3, 7, 18, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
      hBeam.position.set(-2, 3.5, 0); hBeam.visible = false; g.add(hBeam);
      return g;
    };

    // ================= fights: the hold, the door and the General's suite share the goons and the punches =================
    const _g = new THREE.Object3D(); _g.rotation.order = 'YXZ';
    let goonM = null; const GN = [];
    function goonsOn(on) {
      if (on && !goonM) { goonM = new THREE.InstancedMesh(goonGeo(), ISKIN, 16); own.push(goonM.geometry); goonM.castShadow = true; goonM.frustumCulled = false; scene.add(goonM); }
      if (goonM) { goonM.visible = on; goonM.count = 0; } GN.length = 0;
    }
    const addGoon = o => { const g = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: -PI / 2, hp: 1, big: false, st: 'walk', t: 0, spd: 2.2, s: 1, tilt: 0, roll: 0, ...o }; GN.push(g); return g; };
    const standing = g => g.st === 'walk' || g.st === 'wind' || g.st === 'cool' || g.st === 'stun' || g.st === 'enter';
    function drawGoons(dt) {
      if (!goonM) return; let k = 0;
      for (const g of GN) { if (g.st === 'gone' || g.hide || k >= 16) continue; const sc = g.s * (g.big ? 1.45 : 1), q = g.sq > 0 ? (g.sq = Math.max(0, g.sq - dt * 4)) : 0; _g.position.set(g.x, g.y, g.z); _g.rotation.set(g.tilt, g.face, g.roll); _g.scale.set(sc * (1 + q * 0.3), sc * (1 - q * 0.3), sc * (1 + q * 0.3)); _g.updateMatrix(); goonM.setMatrixAt(k++, _g.matrix); }
      goonM.count = k; goonM.instanceMatrix.needsUpdate = true;
    }
    function nearestCrew(x, z) { let b = null, bd = 1e9; for (const c of C) { if (!live(c) || !c.ch.root.visible) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b; }
    // a crewmate gets hit: knocked on their backside for a moment, then a moment of grace
    function hurt(c, from, label, cost = 0.3, stun = 1.1, push = 5) {
      if (c.inv > 0 || !live(c) || c.stun > 0) return false;
      const dx = c.x - from.x, dz = c.z - from.z, d = Math.hypot(dx, dz) || 1;
      c.stun = stun; c.inv = stun + 0.7; c.vx = dx / d * push; c.vz = dz / d * push; tag(c, label, 1.4); if (cost) earn(-cost, label); ctx.vibrate(c.seat, 120); return true;
    }
    function ko(g, dx, dz, by, pw = 1) {
      g.st = 'ko'; g.t = 0; g.vx = dx * 7.5 * pw; g.vz = dz * 7.5 * pw; g.vy = 4.8 * pw; g.by = by;
      if (by) { by.s.kos++; earn(g.big ? 2 : 1, g.big ? 'BIG KO' : 'KO', by); }
      snd(g.big ? 'hj-punch3' : 'hj-punch', 'thud', 0.7); CAM.shake = Math.max(CAM.shake, g.big ? 0.5 : 0.25); g.sq = 1;
      if (by || g.big) pow(g.x, 1.6, g.z, g.big ? 'KNOCKOUT!' : undefined, g.big ? 'big' : '');
    }
    function punch(c) {
      let best = null, bd = 1.7;
      for (const g of GN) { if (!standing(g) || g.st === 'enter') continue; const d = Math.hypot(g.x - c.x, g.z - c.z) - (g.big ? 0.3 : 0); if (d < bd) { bd = d; best = g; } }
      if (S.bossD && S.bossD(c) < bd) { S.bossHit(c); return; }
      if (!best) { whoosh(0.05, 2200, 0.12); c.vx += Math.sin(c.face) * 2; c.vz += Math.cos(c.face) * 2; return; }
      c.face = Math.atan2(best.x - c.x, best.z - c.z); const dx = Math.sin(c.face), dz = Math.cos(c.face);
      c.vx += dx * 3.2; c.vz += dz * 3.2; // step into the punch
      best.hp--; best.t = 0; best.sq = 1;
      if (best.hp <= 0) ko(best, dx, dz, c); else { best.st = 'stun'; best.vx = dx * 4; best.vz = dz * 4; smack(0.55); pow(best.x, 1.7, best.z); CAM.shake = Math.max(CAM.shake, 0.15); }
      spray(best.x, 1.3, best.z, 5, [0xffffff, 0xffe9a8], { sp: 3, up: 3, s: 0.06, life: 0.6 }); spark(best.x - dx * 0.3, 1.2, best.z - dz * 0.3, 0.9, 0xfff4c0, 0.1);
    }
    // goons walk at the nearest crewmate, wind up and slap; punched, they fly (and bowl over their friends)
    function stepGoons(dt, B) {
      for (const g of GN) {
        g.t += dt;
        if (g.st === 'enter') { g.x -= 2.4 * dt; g.face = -PI / 2; if (g.x < B[1] - 0.5) { g.st = 'walk'; g.t = 0; } }
        else if (g.st === 'walk' || g.st === 'cool') {
          if (g.st === 'cool' && g.t > 0.6) { g.st = 'walk'; g.t = 0; g.tilt = 0; }
          const tg = nearestCrew(g.x, g.z); if (!tg) continue;
          const dx = tg.x - g.x, dz = tg.z - g.z, d = Math.hypot(dx, dz) || 1; g.face = Math.atan2(dx, dz);
          if (g.st === 'walk' && d < (g.big ? 1.4 : 1.05) && tg.stun <= 0) { g.st = 'wind'; g.t = 0; g.tg = tg; }
          else if (d > 0.9) { const sp = g.st === 'cool' ? g.spd * 0.4 : g.spd; g.x += dx / d * sp * dt; g.z += dz / d * sp * dt; }
          g.roll = Math.sin(T * 9 + g.x) * 0.06;
        } else if (g.st === 'wind') {
          g.tilt = -0.35 * Math.min(1, g.t / 0.4);
          if (g.t > (g.big ? 0.75 : 0.55)) { const tg = g.tg, d = Math.hypot(tg.x - g.x, tg.z - g.z); if (d < (g.big ? 1.9 : 1.45)) { if (hurt(tg, g, g.big ? 'FLATTENED' : 'SLAPPED', 0.3, g.big ? 1.4 : 1.0, g.big ? 8 : 5)) { smack(0.55); pow(tg.x, 1.5, tg.z, g.big ? 'WHUMP!' : 'SLAP!', 'red'); } } g.st = 'cool'; g.t = 0; g.tilt = 0.25; }
        } else if (g.st === 'stun') { g.x += g.vx * dt; g.z += g.vz * dt; g.vx *= 1 - Math.min(1, dt * 5); g.vz *= 1 - Math.min(1, dt * 5); g.tilt = 0.3 * Math.sin(g.t * 20) * Math.max(0, 1 - g.t); if (g.t > 0.6) { g.st = 'walk'; g.t = 0; g.tilt = 0; } }
        else if (g.st === 'ko') {
          g.vy -= 16 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.tilt -= dt * 9;
          if (g.y <= 0 && g.vy < 0) { g.y = 0; if (g.vy < -4) { g.vy *= -0.3; g.vx *= 0.5; g.vz *= 0.5; } else { g.st = 'down'; g.t = 0; g.tilt = -PI / 2; } }
          if (Math.hypot(g.vx, g.vz) > 3) for (const o of GN) if (o !== g && standing(o) && o.st !== 'enter' && Math.hypot(o.x - g.x, o.z - g.z) < 0.85) { o.hp--; o.t = 0; if (o.hp <= 0) { ko(o, g.vx / 7.5, g.vz / 7.5, null, 0.7); if (g.by) { g.by.s.kos++; earn(1, 'STRIKE!', g.by); } } else { o.st = 'stun'; o.vx = g.vx * 0.5; o.vz = g.vz * 0.5; } }
          if (g.x < B[0] || g.x > B[1] || g.z < B[2] || g.z > B[3]) { g.vx *= -0.4; g.vz *= -0.4; }
        } else if (g.st === 'down') { if (g.t > 1.1) g.s = Math.max(0, g.s - dt * 2.5); if (g.s <= 0) g.st = 'gone'; }
        if (g.st !== 'enter' && g.st !== 'gone' && !g.free) { g.x = clamp(g.x, B[0], B[1]); g.z = clamp(g.z, B[2], B[3]); }
      }
    }
    const push2 = (a, b, r) => { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { const k = (r - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } };
    function bump() { // the crew and the goons keep apart
      const gs = GN.filter(g => standing(g) && g.st !== 'enter');
      for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) push2(gs[i], gs[j], (gs[i].big ? 0.5 : 0.36) + (gs[j].big ? 0.5 : 0.36));
      for (const c of C) { if (!live(c) || c.st === 'drop') continue; for (const o of C) if (o.i > c.i && live(o) && o.st !== 'drop') push2(c, o, 0.62); for (const g of gs) push2(c, g, g.big ? 0.85 : 0.66); }
    }
    // a crewmate in a fight: the stick moves, the button punches (or jumps), getting hit sits you down
    function fighter(c, dt, B, max = 5.4, drift = 0) {
      if (c.inv > 0) c.inv -= dt;
      if (c.stun > 0) { c.stun -= dt; c.vx *= 1 - Math.min(1, dt * 4); c.vz *= 1 - Math.min(1, dt * 4); }
      else { const I = c.I; c.vx += (I.x * max + drift - c.vx) * Math.min(1, dt * 10); c.vz += (-I.y * max - c.vz) * Math.min(1, dt * 10); if (Math.hypot(I.x, I.y) > 0.2) c.face = Math.atan2(I.x, -I.y); }
      c.x = clamp(c.x + c.vx * dt, B[0], B[1]); c.z = clamp(c.z + c.vz * dt, B[2], B[3]);
    }
    function fightPose(c) {
      const ch = c.ch, pt = st - (c.k.punchT ?? -9);
      ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, c.face, 0); ch.st.spin = 0;
      if (c.stun > 0) ch.st.move = 'sit'; else if (pt < 0.3) { ch.st.move = 'swing'; ch.st.swingT = pt / 0.3; } else { ch.st.move = Math.hypot(c.vx, c.vz) > 0.6 ? 'run' : 'stand'; ch.st.rate = 13; }
    }
    function fightBot(c, avoid) {
      if (c.stun > 0 || !live(c)) return ZERO;
      let best = null, bd = 1e9;
      for (const g of GN) if (standing(g) && g.st !== 'enter') { const d = Math.hypot(g.x - c.x, g.z - c.z); if (d < bd) { bd = d; best = g; } }
      const boss = S.bossPos && S.bossPos(); if (boss) { const d = Math.hypot(boss.x - c.x, boss.z - c.z) - 0.75; if (d < bd || c.i % 2) { bd = d; best = boss; } }
      let x = 0, y = 0, p = false;
      if (best) {
        // most bots go round the back of the General (he blocks the front)
        let tx = best.x, tz = best.z, far = bd > 0.95; if (best === boss && c.i % 3) { tx -= Math.sin(boss.face) * 1.3; tz -= Math.cos(boss.face) * 1.3; far = Math.hypot(tx - c.x, tz - c.z) > 0.35; }
        const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz) || 1; if (far) { x = dx / d; y = -dz / d; } if (bd < 1.35 && st >= (c.k.nextP ?? 0)) { p = true; c.k.nextP = st + 0.3 + rnd() * 0.35; }
      }
      else { c.k.hx ??= (rnd() - 0.5) * 8; c.k.hz ??= (rnd() - 0.5) * 4; const dx = c.k.hx - c.x, dz = c.k.hz - c.z, d = Math.hypot(dx, dz); if (d > 0.6) { x = dx / d * 0.6; y = -dz / d * 0.6; } }
      if (avoid) { const a = avoid(c); if (a) { x = a[0]; y = a[1]; } }
      return { x, y, down: false, pressed: p };
    }
    // grenades: a red ring on the floor, a fuse, a bang
    const NADE = []; let ringMs = null, nadeMs = null;
    function nadesOn(on) {
      if (on && !ringMs) {
        const rg = keep(new THREE.RingGeometry(0.86, 1, 36).rotateX(-PI / 2)); ringMs = [0, 1, 2].map(() => { const m = new THREE.Mesh(rg, keep(new THREE.MeshBasicMaterial({ color: 0xff2d2d, transparent: true, opacity: 0.85, depthWrite: false }))); m.visible = false; scene.add(m); return m; });
        const q = shapes(); q.add(ball(0.17, 10, 8), 0x3d4a2a, [0, 0, 0]).add(cyl(0.05, 0.05, 0.14, 6), 0x9a9a9a, [0, 0.18, 0]).add(box(0.03, 0.12, 0.09), 0x9a9a9a, [0.07, 0.15, 0]); const ng = keep(q.geo());
        nadeMs = [0, 1, 2].map(() => { const m = new THREE.Mesh(ng, SKIN); m.castShadow = true; m.visible = false; scene.add(m); return m; });
      }
      if (ringMs) { ringMs.forEach(m => m.visible = false); nadeMs.forEach(m => m.visible = false); } NADE.length = 0;
    }
    function throwNade(x0, z0, x, z) { if (NADE.length >= 3) return; NADE.push({ x0, z0, x: clamp(x, -10, 10), z: clamp(z, -3.9, 3.9), t: 0, fly: 0.85, fuse: 1.7, r: 1.7 }); whoosh(0.08, 1200, 0.3); }
    function stepNades(dt, onBoom) {
      for (let i = NADE.length - 1; i >= 0; i--) {
        const nd = NADE[i]; nd.t += dt; if (nd.t >= nd.fly + nd.fuse) { NADE.splice(i, 1); blast(nd.x, 0.5, nd.z, 2.6, 6, 0.04); snd('hj-boom2', 'thud', 0.8); onBoom(nd); }
      }
      if (!ringMs) return;
      for (let i = 0; i < 3; i++) {
        const nd = NADE[i], m = nadeMs[i], r = ringMs[i]; m.visible = r.visible = !!nd; if (!nd) continue;
        const k = Math.min(1, nd.t / nd.fly); m.position.set(lerp(nd.x0, nd.x, k), 0.17 + Math.sin(k * PI) * 2.6, lerp(nd.z0, nd.z, k)); m.rotation.set(nd.t * 9, nd.t * 5, 0);
        const left = nd.fly + nd.fuse - nd.t; r.position.set(nd.x, 0.03, nd.z); r.scale.setScalar(nd.r * (1 + 0.05 * Math.sin(nd.t * 18))); r.material.opacity = (nd.t * (left < 0.7 ? 8 : 3)) % 1 < 0.5 ? 0.9 : 0.35;
      }
    }
    const avoidNades = c => { for (const nd of NADE) { if (nd.t < nd.fly * 0.4) continue; const dx = c.x - nd.x, dz = c.z - nd.z, d = Math.hypot(dx, dz); if (d < nd.r + 0.5) return d < 0.05 ? [1, 0] : [dx / d, -dz / d]; } return null; };
    const nadeHits = nd => {
      for (const c of C) if (live(c) && Math.hypot(c.x - nd.x, c.z - nd.z) < nd.r && hurt(c, nd, 'KABOOM', 0.5, 1.3, 7)) c.s.blown++;
      for (const g of GN) if (standing(g) && Math.hypot(g.x - nd.x, g.z - nd.z) < nd.r) { const d = Math.hypot(g.x - nd.x, g.z - nd.z) || 1; ko(g, (g.x - nd.x) / d, (g.z - nd.z) / d, null, 0.8); }
    };
    const HOLD_B = [-10.3, 10.3, -3.9, 3.9];
    function holdCam() { aim(V(0, 14.5, 11.5), V(0, 0, -0.6), 3); CAM.wfov = 48; lightAt(0, 0, 0, 13, 60); scene.fog = noFog(); hemi.intensity = 1.35; hemi.color.setHex(0xdfe9ff); key.color.setHex(0xfff0dc); } // (work lights, not the sunset)
    // the fight's own camera: as close as it can be with the crew, the goons and the grenades in the picture
    function fightCam(boss = null, up = 14.5, back = 12.1, z = -0.6, W = 19.5, D = 9.6, mx = 6.2) {
      let x0 = 99, x1 = -99, z0 = 99, z1 = -99; const add = (x, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; };
      for (const c of C) if (live(c)) add(c.x, c.z); for (const g of GN) if (standing(g)) add(Math.min(g.x, 10.6), g.z); for (const nd of NADE) add(nd.x, nd.z);
      if (boss && boss.st !== 'fly') { add(boss.x, boss.z); add(boss.x, boss.z - 1); if (boss.st === 'charge' || boss.st === 'chargewind') add(clamp(boss.x + boss.cx * 7, -7, 7), clamp(boss.z + boss.cz * 7, -3, 3)); }
      if (x1 < x0) return; const k = clamp(Math.max((x1 - x0 + 5) / W, (z1 - z0 + 4.6) / D), 0.62, 1), f = Math.min(1, (1 - k) / 0.2), cx = clamp((x0 + x1) / 2, -mx, mx) * f, cz = clamp((z0 + z1) / 2, -1.9, 2) * f;
      aim(V(cx, up * k, z + cz + back * k), V(cx, 0, z + cz), 2.2);
    }

    // ---------- 4. CARGO HOLD: goons pour in through the door. Punch them out, dodge the grenades ----------
    sc.hold = {
      sets: ['hold'], money: true,
      enter() {
        goonsOn(true); nadesOn(true); ringsOn = true; hBeam.visible = true; hDoor.visible = true; hDoor.position.set(HX, 1.45, -4.78); hDoor.rotation.set(0, 0, 0);
        S.total = Math.max(4, Math.round((6 + 2.3 * n) * (test ? 0.5 : 1))); S.left = S.total; S.spawnT = test ? 1.2 : 2.8; S.nadeT = test ? 3 : 7; S.clear = false; S.cap = Math.min(8, 3 + n);
        C.forEach((c, k) => { c.x = -2 + ((k % 4) - 1.5) * 0.9; c.z = k > 3 ? 0.9 : -0.5; c.y = 7 + k * 1.3; c.vy = 0; c.vx = c.vz = 0; c.face = PI / 2; c.st = 'drop'; });
        holdCam(); say('SARGE', "We're in. Punch everything that isn't us.", 2.6);
      },
      pad() { return { kind: 'stick', hint: 'Move', buttons: [{ label: 'PUNCH', sub: 'stand close and tap' }] }; },
      bot(c) { return c.st === 'fight' ? fightBot(c, avoidNades) : ZERO; },
      step(dt) {
        for (const c of C) {
          if (c.st === 'drop') { // through the hole in the roof, one after another
            c.vy -= 18 * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.st = 'fight'; c.ch.st.squash = 1; snd('hj-metal', 'thud', 0.25); }
            c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, 0); c.ch.st.move = 'air'; continue;
          }
          if (!live(c)) continue;
          fighter(c, dt, HOLD_B);
          if (c.stun <= 0 && c.I.pressed && st - (c.k.punchT ?? -9) > 0.28) { c.k.punchT = st; punch(c); }
        }
        S.spawnT -= dt; const alive = GN.filter(standing).length;
        if (S.left > 0 && S.spawnT <= 0 && alive < S.cap) { const k = S.total - S.left, big = k % 6 === 5; addGoon({ x: 11.9, z: (rnd() - 0.5) * 1.4, st: 'enter', big, hp: big ? 3 : 1, spd: big ? 1.7 : 2.1 + rnd() * 0.7 }); S.left--; S.spawnT = (test ? 0.45 : 1.05) + rnd() * 0.5; if (k === 0) say('GOON', 'Hey! Who are you guys?', 1.8); else if (big) say('SARGE', 'Big one!', 1.2); }
        stepGoons(dt, [-10.4, 10.4, -4, 4]);
        S.nadeT -= dt; if (S.nadeT <= 0 && st < S.len - 3) { const ls = C.filter(c => live(c) && c.st === 'fight'), tg = ls[(rnd() * ls.length) | 0]; if (tg) throwNade(10.6, (rnd() - 0.5) * 1.4, tg.x + tg.vx * 0.5, tg.z + tg.vz * 0.5); S.nadeT = 5.5 + rnd() * 1.8; }
        stepNades(dt, nadeHits); bump(); if (st > 2) fightCam();
        for (const c of C) if (c.st === 'fight') fightPose(c);
        drawGoons(dt); hRed.intensity = 14 * (0.5 + 0.5 * Math.sin(T * 7));
        if (!S.clear && S.left <= 0 && !GN.some(standing)) { S.clear = true; earn(3, 'ROOM CLEAR'); big('ROOM CLEAR', '', 1.4, 'gold'); say('SARGE', 'Clear! Grab something. They are banking!', 2.2); wrap(2.2); }
      },
      timeUp() { say('SARGE', 'Leave the rest. Hold on to something!', 1.8); wrap(1.4); },
      exit() { nadesOn(false); hBeam.visible = false; hRed.intensity = 0; },
    };
    // ---------- 5. HARD BANK: the jet banks to shake them loose and the cargo comes sliding. Jump the low stuff, dodge the rest ----------
    const CARGO = { crate: { w: 1, h: 0.9, d: 1, sp: 7 }, barrel: { w: 0.9, h: 0.85, d: 1, sp: 8, roll: 1 }, ham: { w: 1.4, h: 1.0, d: 1, sp: 6.5 }, tub: { w: 1.9, h: 0.75, d: 0.95, sp: 7 }, sofa: { w: 2.2, h: 1.0, d: 0.95, sp: 6.5 }, piano: { w: 2.1, h: 1.6, d: 1.3, sp: 5.6, tall: 1 }, fridge: { w: 0.95, h: 2.0, d: 0.85, sp: 6.5, tall: 1 }, suv: { w: 4.6, h: 2.2, d: 2.0, sp: 5.2, tall: 1 } };
    function cargoGeo(kind) {
      const s = shapes(), GD = 0xc9a64a;
      if (kind === 'crate') s.add(box(1, 0.9, 1), 0x8a6a3e, [0, 0.45, 0]).add(box(1.02, 0.12, 1.02), 0x5e4728, [0, 0.45, 0]).add(box(0.12, 0.92, 1.02), 0x5e4728, [0, 0.45, 0]).add(box(0.5, 0.2, 0.02), 0x111111, [0, 0.7, 0.51]);
      else if (kind === 'barrel') s.add(cyl(0.42, 0.42, 1.0, 16), 0x2f5b8a, [0, 0.42, 0], [PI / 2, 0, 0]).add(cyl(0.43, 0.43, 0.08, 16), 0x1f3b5a, [0, 0.42, 0.28], [PI / 2, 0, 0]).add(cyl(0.43, 0.43, 0.08, 16), 0x1f3b5a, [0, 0.42, -0.28], [PI / 2, 0, 0]).add(box(0.1, 0.5, 0.02), 0xffc21f, [0, 0.42, 0.505]);
      else if (kind === 'ham') s.add(box(1.4, 0.12, 1.0), 0x8a6a3e, [0, 0.06, 0]).add(ball(0.55, 16, 12), 0xc8584a, [-0.1, 0.55, 0], [0, 0, 0.25], [1.25, 0.85, 0.85]).add(ball(0.5, 14, 10), 0xe9a27c, [-0.12, 0.6, 0], [0, 0, 0.25], [1.2, 0.8, 0.83]).add(cyl(0.12, 0.09, 0.55, 8), 0xf4e8d0, [0.7, 0.78, 0], [0, 0, -1.1]).add(ball(0.13, 8, 6), 0xf4e8d0, [0.95, 0.9, 0]);
      else if (kind === 'tub') { s.add(box(1.9, 0.6, 0.95), 0xf2f2f2, [0, 0.42, 0]).add(box(1.7, 0.05, 0.75), 0x8fc8ff, [0, 0.66, 0]).add(cyl(0.04, 0.04, 0.5, 6), 0xb8bec6, [-0.85, 0.95, 0]); for (const [x, z] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) s.add(ball(0.1, 8, 6), GD, [x, 0.1, z]); }
      else if (kind === 'sofa') s.add(box(2.2, 0.45, 0.95), 0xb0413e, [0, 0.38, 0]).add(box(2.2, 0.7, 0.25), 0x9a3533, [0, 0.75, -0.35]).add(box(0.24, 0.55, 0.95), 0x9a3533, [-1.0, 0.55, 0]).add(box(0.24, 0.55, 0.95), 0x9a3533, [1.0, 0.55, 0]).add(box(0.9, 0.15, 0.7), 0xc4524e, [-0.45, 0.66, 0.08]).add(box(0.9, 0.15, 0.7), 0xc4524e, [0.48, 0.66, 0.08]);
      else if (kind === 'piano') { s.add(box(2.0, 1.0, 1.2), 0x141414, [0, 1.05, 0]).add(box(2.0, 0.1, 0.35), 0xf4f4f4, [0, 0.98, 0.7]).add(box(2.02, 0.55, 0.06), 0x141414, [0, 1.55, -0.55], [0.5, 0, 0]); for (let i = 0; i < 12; i++) s.add(box(0.07, 0.06, 0.2), 0x111111, [-0.9 + i * 0.165, 1.05, 0.72]); for (const x of [-0.85, 0.85]) s.add(cyl(0.06, 0.05, 0.55, 8), 0x141414, [x, 0.28, 0.4]); s.add(cyl(0.06, 0.05, 0.55, 8), 0x141414, [0, 0.28, -0.45]); }
      else if (kind === 'fridge') s.add(box(0.95, 2.0, 0.85), 0xe9edf0, [0, 1.0, 0]).add(box(0.05, 0.5, 0.06), 0x9aa0a8, [0.36, 1.4, 0.45]).add(box(0.05, 0.3, 0.06), 0x9aa0a8, [0.36, 0.7, 0.45]).add(box(0.96, 0.03, 0.86), 0xbfc5cc, [0, 1.15, 0]).add(box(0.2, 0.2, 0.02), 0xff6a2b, [-0.2, 1.6, 0.43]).add(box(0.15, 0.12, 0.02), 0x57d26b, [0.05, 1.45, 0.43]);
      else if (kind === 'suv') { s.add(box(4.6, 1.0, 2.0), 0x111216, [0, 0.95, 0]).add(box(2.7, 0.8, 1.88), 0x111216, [-0.35, 1.85, 0]).add(box(2.72, 0.52, 1.9), 0x34485e, [-0.35, 1.88, 0]).add(box(0.06, 0.4, 1.6), 0xfff4c8, [2.31, 1.0, 0]).add(box(0.08, 0.25, 1.95), 0x8a8f98, [2.3, 0.55, 0]); for (const [x, z] of [[1.5, 1], [-1.5, 1], [1.5, -1], [-1.5, -1]]) s.add(cyl(0.44, 0.44, 0.3, 14), 0x0a0a0a, [x, 0.44, z], [PI / 2, 0, 0]); for (const z of [-0.8, 0.8]) s.add(cyl(0.02, 0.02, 0.6, 4), 0xcccccc, [2.2, 1.7, z]).add(box(0.32, 0.2, 0.02), z > 0 ? 0xd8282e : 0x203c74, [2.04, 1.88, z]); }
      return s.geo();
    }
    const cargoGeoC = {}, cargoPool = {};
    function cargoMesh(kind) { const pool = cargoPool[kind] ??= []; let m = pool.find(m => !m.visible); if (!m) { cargoGeoC[kind] ??= keep(cargoGeo(kind)); m = new THREE.Mesh(cargoGeoC[kind], SKIN); m.castShadow = true; m.receiveShadow = true; sets.hold.add(m); pool.push(m); } m.visible = true; m.rotation.set(0, 0, 0); return m; }
    const cargoOff = () => { for (const k in cargoPool) cargoPool[k].forEach(m => m.visible = false); stripeMs.forEach(m => m.visible = false); };
    // the warning stripes: red and white, with arrows pointing where it slides
    const stripeMs = []; let stripeTex = null;
    const stripeT = () => stripeTex || stripeOn(0, 0, 1, true);
    function stripeOn(z, d, dir, texOnly) {
      if (!stripeTex) stripeTex = keep(canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#ff2d2d'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; for (let i = -2; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 14, 0); x.lineTo(i * 32 + 14 + 24, h / 2); x.lineTo(i * 32 + 14, h); x.lineTo(i * 32, h); x.lineTo(i * 32 + 24, h / 2); x.fill(); } }, [6, 1]));
      if (texOnly) return stripeTex;
      let m = stripeMs.find(m => !m.visible); if (!m) { m = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: stripeTex, transparent: true, opacity: 0.6, depthWrite: false }))); sets.hold.add(m); stripeMs.push(m); }
      m.visible = true; m.position.set(0, 0.02, z); m.scale.set(21.5, 1, d + 0.3); m.rotation.y = dir > 0 ? 0 : PI; return m;
    }
    function flatten(c, it) { c.k.flatT = 1.3; c.k.hit = 1; c.stun = 1.3; c.inv = 2.1; c.vx = it.dir * 3; c.vz = 0; c.s.flat++; tag(c, it.kind === 'suv' ? 'HIT BY THE MOTORCADE' : it.kind === 'piano' ? "PIANO'D" : it.kind === 'ham' ? 'HAMMED' : 'FLATTENED', 1.6); earn(-0.5, 'FLAT'); snd('hj-wood', 'thud', 0.7); CAM.shake = Math.max(CAM.shake, 0.3); ctx.vibrate(c.seat, 160); pow(c.x, 1.2, c.z, 'SPLAT!', 'red'); }
    sc.bank = {
      sets: ['hold'], money: true,
      enter() {
        hDoor.visible = true; hDoor.position.set(HX, 1.45, -4.78); hDoor.rotation.set(0, 0, 0); cargoOff(); ringsOn = true;
        S.dir = rnd() < 0.5 ? 1 : -1; S.flip = 7.5; S.nextT = test ? 1.0 : 2.7; S.items = []; S.deck = ['crate', 'barrel', 'piano', 'ham', 'fridge', 'tub', 'barrel', 'sofa', 'piano', 'crate', 'fridge', 'ham', 'sofa', 'tub']; S.di = 0; S.suv = false;
        C.forEach((c, k) => { c.x = ((k % 4) - 1.5) * 1.6; c.z = k > 3 ? 1.5 : -0.8; c.vx = c.vz = 0; c.face = 0; c.st = 'fight'; c.k.flatT = 0; });
        holdCam(); CAM.wroll = S.dir * 0.18; say('CONTROL', 'They are banking hard to shake you loose!', 2.4);
      },
      pad() { return { kind: 'stick', hint: 'Dodge', buttons: [{ label: 'JUMP', sub: 'over low things' }] }; },
      bot(c) {
        if (c.stun > 0) return ZERO;
        // each bot keeps its own spot on the floor, so the crew stays spread out
        const hx = ((c.i % 4) - 1.5) * 2.6, hz = c.i > 3 ? 1.7 : -1.3;
        let x = clamp((hx - c.x) * 0.45, -0.6, 0.6) - S.dir * 0.34, y = clamp((c.z - hz) * 0.45, -0.5, 0.5), p = false;
        const lazy = c.k.lazy ??= rnd() < 0.15;
        for (const it of S.items) {
          const K = it.K, ahead = it.dir * (c.x - it.x); if (Math.abs(c.z - it.z) > K.d / 2 + 0.75 || ahead < -K.w / 2 - 0.2) continue;
          const tc = (ahead - K.w / 2 - 0.3) / K.sp + Math.max(0, it.warn - it.t);
          if (K.tall || lazy) { if (tc < 1.7) { const up = c.z >= it.z ? 1 : -1, room = up > 0 ? 3.9 - c.z : c.z + 3.9, go = room > K.d / 2 + 0.6 ? up : -up; y = -go; x *= 0.3; } }
          else if (tc < 0.2 && tc > -0.15) p = true;
        }
        return { x, y, down: false, pressed: p };
      },
      step(dt) {
        if (st >= S.flip) { S.dir = -S.dir; S.flip = st + 6 + rnd() * 2; big(S.dir > 0 ? 'BANKING RIGHT' : 'BANKING LEFT', '', 1, 'bad'); snd('hj-metal', 'thud', 0.5); whoosh(0.2, 300, 1.2); }
        CAM.wroll = S.dir * 0.18;
        if (st >= S.nextT && st < S.len - 2.4) {
          const last = !S.suv && st > S.len - 7.8, kind = last ? 'suv' : S.deck[S.di++ % S.deck.length], K = CARGO[kind]; if (last) S.suv = true;
          const ls = C.filter(live), tg = ls[(rnd() * ls.length) | 0] || C[0];
          const z = clamp(kind === 'suv' ? (rnd() - 0.5) * 3 : tg.z + (rnd() - 0.5), -3.9 + K.d / 2, 3.9 - K.d / 2);
          S.items.push({ kind, K, z, dir: S.dir, x: -S.dir * (11.3 + K.w / 2), warn: 1.15, t: 0, m: null, s: stripeOn(z, K.d, S.dir), hop: new Set() });
          S.nextT = st + (test ? 0.9 : 1.3) + rnd() * 0.6; if (last) say('CONTROL', "Is that... the President's car?", 2.2);
        }
        for (let i = S.items.length - 1; i >= 0; i--) {
          const it = S.items[i], K = it.K; it.t += dt;
          if (it.t < it.warn) { it.s.material.opacity = Math.sin(it.t * 22) > 0 ? 0.75 : 0.35; continue; }
          if (!it.m) { it.m = cargoMesh(it.kind); it.s.material.opacity = 0.35; snd('hj-wood', 'thud', 0.35); }
          it.x += it.dir * K.sp * dt; it.m.position.set(it.x, 0, it.z); if (Math.random() < dt * 14) puff(it.x - it.dir * K.w / 2, 0.15, it.z + (Math.random() - 0.5) * K.d, 0.16, 0.6, -it.dir * 0.6, 0.35, 0, true); it.m.rotation.set(0, K.roll ? 0 : it.dir > 0 ? 0 : PI, K.roll ? -it.dir * it.x / 0.42 : Math.sin(it.t * 11) * 0.03);
          for (const c of C) {
            if (!live(c) || c.k.flatT > 0 || c.inv > 0) continue;
            if (Math.abs(c.x - it.x) < K.w / 2 + 0.3 && Math.abs(c.z - it.z) < K.d / 2 + 0.3) {
              if (!K.tall && c.ch.st.y > K.h * 0.55) { if (!it.hop.has(c)) { it.hop.add(c); earn(0.5, 'HOP', c); tag(c, 'HOP!', 0.8); } }
              else flatten(c, it);
            }
          }
          if (it.dir * it.x > 11.3 - K.w / 2) { spray(it.dir * 11, 0.8, it.z, 14, [0x8a6a3e, 0xffffff, 0x555555], { sp: 5, up: 4, s: 0.12 }); puff(it.dir * 10.6, 0.8, it.z, 0.5, 1.1, -it.dir * 1.5, 0.8, 0, true); pow(it.dir * 10.2, 1.6, it.z, it.kind === 'suv' ? 'KA-RUNCH!' : it.kind === 'piano' ? 'PLONK!' : 'CRASH!', it.kind === 'suv' ? 'big' : 'wht'); snd(it.kind === 'suv' ? 'hj-metal' : 'hj-wood', 'thud', 0.6); CAM.shake = Math.max(CAM.shake, it.kind === 'suv' ? 0.7 : 0.25); it.m.visible = false; it.s.visible = false; S.items.splice(i, 1); }
        }
        for (const c of C) {
          if (!live(c)) continue;
          if (c.k.flatT > 0) c.k.flatT -= dt;
          fighter(c, dt, HOLD_B, 4.8, c.ch.st.y > 0 ? 0 : S.dir * 1.5);
          if (c.stun <= 0 && c.I.pressed && c.ch.st.y === 0) { c.ch.jump(6.2); whoosh(0.04, 2500, 0.1); }
          const ch = c.ch; ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, c.face, 0); ch.st.spin = 0;
          if (c.k.flatT > 0) { ch.root.scale.set(1.35, 0.2, 1.35); ch.st.move = 'sit'; } else { ch.root.scale.setScalar(1); ch.st.move = ch.st.y > 0 ? 'air' : Math.hypot(c.vx, c.vz) > 0.6 ? 'run' : 'stand'; ch.st.rate = 13; }
        }
      },
      timeUp() { for (const c of C) if (!c.k.hit) { earn(1, 'NOT A SCRATCH', c); tag(c, 'NOT A SCRATCH', 1.4); } say('SARGE', 'Everybody still in one piece? Mostly?', 1.8); wrap(1.2); },
      exit() { cargoOff(); CAM.wroll = 0; for (const c of C) c.ch.root.scale.setScalar(1); },
    };

    // ---------- 6. THE DOOR: somebody shoots the cargo door open. Mash to hold on until something plugs the hole ----------
    function suckBit() { const b = BT.find(b => !b.on); if (!b) return; const x = (Math.random() - 0.5) * 18, z = (Math.random() - 0.3) * 7; Object.assign(b, { on: true, x, y: 0.2 + Math.random() * 1.6, z, vx: (HX - x) * 1.3, vy: 0.4, vz: (HZ - z) * 1.3 - 2, r: 0, w: 9, t: 0, life: 1.3, s: 0.06 + Math.random() * 0.08, g: 0, col: [0xffffff, 0xf4e8c0, 0x9ad0ff, 0xffd23a][(Math.random() * 4) | 0] }); }
    sc.door = {
      sets: ['hold'],
      enter() {
        goonsOn(true); cargoOff(); ringsOn = true; hDoor.visible = true; hDoor.position.set(HX, 1.45, -4.78); hDoor.rotation.set(0, 0, 0);
        S.open = -1; S.plug = -1; S.plugged = false; S.ramp = 0; S.openAt = test ? 1.0 : 2.4; S.plugAt = S.len - 3.2; S.suvM = null;
        S.shooter = addGoon({ x: -1.6, z: -3.2, face: PI + 0.5, st: 'idle', free: true });
        S.loose = [['crate', 5.6, -3.75, 0.6], ['barrel', -8.8, -3.4, 1.7], ['crate', 8.6, -2.6, 3.1], ['barrel', -7.4, 0.6, 4.6], ['crate', -9.4, 3.0, 6.4]].map(([kind, x, z, t0], i) => { const m = cargoMesh(kind); m.position.set(x, 0, z); m.rotation.set(0, i * 0.7, 0); return { m, kind, x, z, y: 0, vx: 0, vz: 0, t0, st: 'rest', i }; });
        C.forEach((c, k) => { c.x = 1.5 + ((k % 4) - 1.5) * 1.6; c.z = k > 3 ? 1.8 : 0.3; c.vx = c.vz = 0; c.face = PI; c.st = 'hold'; c.grip = 0.6; });
        for (const c of C) c.el.classList.add('pbon');
        holdCam(); say('GOON', "Nobody move or I shoot the door!", 2.2);
      },
      pad(c) { return c.st === 'out' ? { kind: 'wait', title: 'SUCKED OUT', body: 'You are back in the next scene.' } : { kind: 'stick', hint: 'Crawl away from the hole', buttons: [{ label: 'HOLD ON!', sub: 'mash it' }] }; },
      bot(c) {
        if (c.st !== 'hold') return ZERO;
        const rate = c.k.rate ??= 0.11 + rnd() * 0.1, p = S.open >= 0 && st >= (c.k.nextP ?? 0); if (p) c.k.nextP = st + rate + (rnd() < 0.04 ? 0.7 : 0);
        const dx = c.x - HX, dz = c.z - HZ, d = Math.hypot(dx, dz) || 1;
        return { x: dx / d, y: -dz / d, down: false, pressed: p };
      },
      step(dt) {
        const sh = S.shooter;
        if (S.open < 0 && st >= S.openAt) {
          S.open = st; aim(V(-1.3, 12.6, 10.4), V(-1.5, 0, -1.5), 1.6); blast(HX, 1.5, -4.4, 2.2, 4); snd('hj-boom', 'thud', 0.9); snd('hj-door', 'thud', 0.6); big('HOLD ON!', 'MASH THE BUTTON', 1.4, 'bad'); say('', '(everything that is not bolted down leaves the plane)', 2.4);
          for (const c of C) pad(c);
        }
        if (S.open >= 0) {
          S.ramp = S.plugged ? Math.max(0, S.ramp - dt * 3) : Math.min(1, (st - S.open) / 1.2);
          // the air rushing at the hole: dust from all over the hold, and the loose cargo going one piece at a time
          if (S.ramp > 0.2 && Math.random() < dt * 16 * S.ramp) { const x = (Math.random() - 0.5) * 20, z = -4 + Math.random() * 8, dx = HX - x, dz = HZ - z, d = Math.hypot(dx, dz) || 1, v = (4 + 20 / (d + 1)) * S.ramp; puff(x, 0.15 + Math.random() * 0.9, z, 0.45 + Math.random() * 0.5, 0.75, dx / d * v, 0.3, dz / d * v, true); }
          for (const L of S.loose) stepLoose(L, dt);
          if (hDoor.visible) { hDoor.position.z -= 16 * dt; hDoor.position.y += 1.5 * dt; hDoor.rotation.x += dt * 8; if (hDoor.position.z < -30) hDoor.visible = false; }
          if (S.ramp > 0.2 && Math.random() < dt * 30 * S.ramp) suckBit();
          if (sh.st === 'idle') { sh.st = 'suck'; say('GOON', 'Oh no.', 1.2); }
          if (sh.st === 'suck') { sh.t += dt; sh.x = lerp(sh.x, HX, Math.min(1, dt * 5)); sh.z -= 7 * dt * Math.min(1, sh.t * 2); sh.y = Math.sin(Math.min(1, sh.t) * PI) * 0.8; sh.tilt -= dt * 10; sh.roll += dt * 6; if (sh.z < -8) sh.st = 'gone'; }
          for (const c of C) {
            if (c.st === 'hold') {
              c.grip = Math.max(0, c.grip - dt * 1.1); if (c.I.pressed) { c.grip = Math.min(1, c.grip + 0.3); c.k.gT = st; }
              const dx = HX - c.x, dz = HZ - c.z, d = Math.hypot(dx, dz) || 1, pull = S.ramp * (3.5 + 24 / (d + 1)) * (1 - 0.92 * c.grip), I = c.I;
              c.vx = dx / d * pull + I.x * 2.4; c.vz = dz / d * pull - I.y * 2.4;
              c.x = clamp(c.x + c.vx * dt, -10.3, 10.3); c.z = clamp(c.z + c.vz * dt, -4.4, 3.9); c.face = Math.atan2(-dx, -dz);
              if (Math.hypot(HX - c.x, HZ - c.z) < 0.95 && S.ramp > 0.3) { c.st = 'out'; c.s.sucked = 1; c.k.t = 0; tag(c, 'SUCKED OUT', 2); earn(-1, 'MAN OVERBOARD'); big('MAN OVERBOARD', c.seat.name, 1.4, 'bad'); snd('hj-metal', 'thud', 0.5); pad(c); }
            } else if (c.st === 'out') { c.k.t += dt; c.x = lerp(c.x, HX, Math.min(1, dt * 6)); c.z -= 9 * dt; c.k.sp = (c.k.sp || 0) + dt * 12; }
          }
          if (S.plug < 0 && st >= S.plugAt) { S.plug = st; S.suvM = cargoMesh('suv'); S.suvX = 10.5; S.suvM.position.set(S.suvX, 0, -3.75); S.suvM.rotation.set(0, PI, 0); say('CONTROL', "Is that... the President's car?", 2); }
          if (S.suvM && !S.plugged) { S.suvX = Math.max(HX, S.suvX - 24 * dt); S.suvM.position.x = S.suvX; if (S.suvX <= HX) { S.plugged = true; holdCam(); CAM.rate = 2; snd('hj-metal', 'thud', 0.9); CAM.shake = 0.8; pow(HX, 2.4, -3.6, 'THUNK!', 'big'); puff(HX, 1, -3.4, 0.8, 1.3, 0, 1, 1.5, true); big('PLUGGED', 'nice parking', 1.4, 'gold'); earn(2, 'PLUGGED THE HOLE'); for (const c of C) if (c.st === 'hold') earn(1, 'HELD ON', c); say('SARGE', 'Nice parking.', 1.8); wrap(2.2); } }
        }
        for (const c of C) {
          const ch = c.ch, d = Math.hypot(HX - c.x, HZ - c.z);
          if (c.st === 'out') { ch.root.visible = c.z > -7; ch.root.position.set(c.x, 0.6, c.z); ch.root.rotation.set(0, c.face, 0); ch.st.move = 'tumble'; ch.st.spin = c.k.sp; continue; }
          ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, c.face, 0); ch.st.spin = 0;
          ch.st.move = S.open < 0 ? 'stand' : st - (c.k.gT ?? -9) < 0.15 ? 'stomp' : 'tug';
          if (S.open >= 0 && S.ramp > 0.3 && d < 4) ch.root.rotation.x = -0.15 * (4 - d);
          c.el.style.setProperty('--pv', c.grip.toFixed(2));
        }
        drawGoons(dt); hRed.intensity = S.open >= 0 ? 16 * (0.5 + 0.5 * Math.sin(T * 9)) : 0; if (hLamp) hLamp.material.color.setHex(Math.sin(T * 9) > 0 ? 0xff2020 : 0x551010);
        if (S.open >= 0 && !S.plugged) { CAM.shake = Math.max(CAM.shake, 0.18); CAM.wroll = Math.sin(T * 1.4) * 0.035; } else CAM.wroll = 0;
      },
      timeUp() { if (!S.plugged) { S.plugAt = 0; if (S.suvM) S.suvX = HX; } if (!S.plugged) wrap(2.5); },
      exit() { cargoOff(); for (const c of C) c.el.classList.remove('pbon'); hRed.intensity = 0; CAM.wroll = 0; },
    };
    // a loose piece of cargo in THE DOOR: sits until its turn, slides and rolls to the hole, then it's gone
    function stepLoose(L, dt) {
      const m = L.m; if (L.st === 'gone') return;
      if (L.st === 'rest') { if (st - S.open < L.t0 || S.ramp < 0.5) { m.rotation.z = Math.sin(T * 30 + L.i) * 0.02 * S.ramp; return; } L.st = 'slide'; whoosh(0.12, 500, 0.6); }
      const dx = HX - L.x, dz = HZ + 0.3 - L.z, d = Math.hypot(dx, dz) || 1;
      if (L.st === 'slide') {
        const a = S.ramp * (5 + 30 / (d + 1)); L.vx += dx / d * a * dt; L.vz += dz / d * a * dt; L.vx *= 1 - dt * 0.6; L.vz *= 1 - dt * 0.6;
        L.x += L.vx * dt; L.z = Math.max(-4.1, L.z + L.vz * dt); const sp = Math.hypot(L.vx, L.vz);
        if (L.kind === 'barrel') { m.rotation.y = Math.atan2(L.vx, L.vz) + PI / 2; m.rotation.z -= sp * dt / 0.42; }
        else { m.rotation.y += dt * (1.5 + sp * 0.3) * (L.i % 2 ? 1 : -1); L.y = Math.abs(Math.sin(T * 13 + L.i)) * 0.12 * Math.min(1, sp / 4); }
        if (Math.random() < dt * 10) puff(L.x, 0.1, L.z, 0.35, 0.5, -L.vx * 0.2, 0.4, -L.vz * 0.2, true);
        if (d < 1.5 || (Math.abs(L.x - HX) < 1.2 && L.z < -3.6)) { L.st = 'fly'; snd('hj-metal', 'thud', 0.45, 1.3); pow(HX, 2.3, -4.0, ['SEE YA!', 'BYE BYE!', 'WHOOSH!'][L.i % 3], 'wht'); }
      } else if (L.st === 'fly') {
        L.x = lerp(L.x, HX, Math.min(1, dt * 6)); L.z -= 16 * dt; L.y = Math.min(1.2, L.y + dt * 3); m.rotation.x += dt * 9; m.rotation.y += dt * 4;
        if (L.z < -9) { L.st = 'gone'; m.visible = false; }
      }
      m.position.set(L.x, L.y, L.z);
    }
    // ================= the cabin: rows of seats down a long aisle, seen from the side with the near wall cut away =================
    let seatM = null, cartM = null, lasers = null;
    const CAB = [-8, 74], AZ = 0.85, SEATZ = [-1.62, -0.95, -0.28]; // the cabin's length, the aisle and the seats (a cut-away: the near side is gone)
    BUILD.cabin = () => {
      const g = new THREE.Group(), s = shapes(), Lc = (CAB[0] + CAB[1]) / 2, Ll = CAB[1] - CAB[0], GD = 0xc9a64a;
      s.add(box(Ll, 0.2, 3.85), 0x23305a, [Lc, -0.1, -0.42]).add(box(Ll, 0.012, 1.0), 0x7a1f2a, [Lc, 0.006, AZ]);
      for (let x = CAB[0] + 1; x < CAB[1]; x += 2) s.add(box(0.25, 0.014, 0.9), GD, [x, 0.008, AZ]);
      s.add(box(Ll, 3.4, 0.2), 0xf1ece2, [Lc, 1.7, -2.35]);
      for (let x = CAB[0] + 0.6; x < CAB[1]; x += 1.15) s.add(box(0.56, 0.62, 0.02), 0xd8d1c2, [x, 1.5, -2.24]).add(box(0.44, 0.5, 0.02), 0x9fd2ff, [x, 1.5, -2.22]);
      s.add(box(Ll, 0.62, 0.95), 0xe6e0d4, [Lc, 2.55, -1.85]).add(box(Ll, 0.05, 0.05), GD, [Lc, 2.24, -1.37]);
      s.add(box(Ll, 0.2, 4.1), 0xe8e3d8, [Lc, 3.2, -0.4]);
      for (let x = CAB[0]; x < CAB[1]; x += 2.3) s.add(box(1.4, 0.04, 0.3), 0xfff4d6, [x, 3.08, 0.5]);
      // the jet is cut open all the way down: a gold floor edge, the baggage deck under it, then the belly; over the ceiling, the roof
      s.add(box(Ll, 0.24, 0.14), 0xf1ece2, [Lc, -0.13, 1.55]).add(box(Ll, 0.05, 0.18), GD, [Lc, 0.0, 1.56]);
      s.add(box(Ll, 1.9, 0.12), 0x46546b, [Lc, -1.15, 0.24]).add(box(Ll, 0.1, 3.4), 0x2f3846, [Lc, -2.1, -0.1]).add(box(Ll, 0.34, 3.7), 0xf1ece2, [Lc, -2.32, -0.2]).add(box(Ll, 0.1, 0.1), 0xff6a2b, [Lc, -2.24, 1.64]).add(box(Ll, 0.16, 3.2), 0xd9d3c6, [Lc, -2.55, -0.4]);
      s.add(box(Ll, 0.16, 3.9), 0xffffff, [Lc, 3.38, -0.55]).add(box(Ll, 0.05, 0.1), 0x203c74, [Lc, 3.3, 1.62]);
      for (let x = CAB[0] + 1; x < CAB[1]; x += 4.6) s.add(box(0.16, 1.9, 0.2), 0x5b6a82, [x, -1.15, 0.34]).add(box(0.7, 0.05, 0.16), 0xfff4d6, [x + 2.3, -0.3, 0.36]);
      { const r = rng(23), BAG = [0xb0413e, 0x2f5b8a, 0x3f7a4a, 0x8a5a2a, 0x6a4a8a, 0x222a36, 0xd8a03a]; // the luggage: piles of cases, crates, and what a President brings along
        for (let x = CAB[0] + 1.6, i = 0; x < CAB[1] - 1.5; i++) {
          const k = i % 6;
          if (k === 2) { s.add(box(1.5, 1.15, 0.9), 0x8a6a3e, [x + 0.6, -1.47, 0.85]).add(box(1.52, 0.12, 0.92), 0x5e4728, [x + 0.6, -1.47, 0.85]).add(box(0.5, 0.24, 0.02), 0x111111, [x + 0.6, -1.2, 1.31]); x += 2.0; }
          else if (k === 4) { // golf clubs, a trophy fish, a stack of gold
            const w = (i / 6 | 0) % 3; if (w === 0) { s.add(cyl(0.2, 0.17, 1.0, 12), 0xf4f4f4, [x + 0.3, -1.5, 0.9], [0, 0, 0.22]).add(cyl(0.21, 0.21, 0.12, 12), 0xd8282e, [x + 0.22, -1.15, 0.9], [0, 0, 0.22]); for (let q = 0; q < 4; q++) s.add(cyl(0.02, 0.02, 0.5, 5), 0xb8bec6, [x + 0.05 + q * 0.07, -0.85, 0.85 + (q % 2) * 0.1], [0, 0, 0.22]).add(box(0.12, 0.07, 0.05), 0x33363c, [x - 0.03 + q * 0.07, -0.6, 0.85 + (q % 2) * 0.1]); x += 1.1; }
            else if (w === 1) { for (let y = 0; y < 3; y++) for (let q = 0; q < 4 - y; q++) s.add(box(0.34, 0.15, 0.6), y % 2 ? 0xffd23a : 0xe8b52a, [x + q * 0.38 + y * 0.19, -1.97 + y * 0.17, 0.9]); x += 1.9; }
            else { s.add(box(1.3, 0.8, 0.06), 0x6e4a2c, [x + 0.6, -1.6, 0.7], [-0.2, 0, 0]).add(ball(0.3, 12, 8), 0x3a8a9a, [x + 0.6, -1.58, 0.8], [0, 0, 0], [1.6, 0.75, 0.5]).add(cone(0.2, 0.3, 4), 0x3a8a9a, [x + 0.08, -1.55, 0.8], [0, 0, -PI / 2]).add(ball(0.05, 8, 6), 0xffffff, [x + 0.92, -1.52, 0.93]); x += 1.7; } }
          else { let y = -2.05, w = 0.7 + r() * 0.5; const m = 2 + (r() * 2 | 0); for (let q = 0; q < m; q++) { const h = 0.26 + r() * 0.2, c = BAG[(r() * BAG.length) | 0], ww = w * (0.8 + r() * 0.3); s.add(box(ww, h, 0.7), c, [x + w / 2 + (r() - 0.5) * 0.12, y + h / 2, 0.85 + (r() - 0.5) * 0.2]).add(box(0.2, 0.05, 0.05), 0x15171b, [x + w / 2, y + h * 0.6, 1.26]); y += h; } x += w + 0.22 + r() * 0.7; }
        } }
      s.add(box(0.3, 3.3, 3.95), 0x6e4a2c, [CAB[1], 1.6, -0.42]).add(box(0.32, 2.3, 1.2), 0x3a2414, [CAB[1] - 0.05, 1.15, AZ - 0.1]).add(box(0.34, 0.3, 1.0), GD, [CAB[1] - 0.08, 2.5, AZ - 0.1]);
      g.add(s.mesh(SKIN, false));
      const q = shapes(); q.add(box(0.6, 0.18, 0.6), 0x2f4f9a, [0.02, 0.5, 0]).add(box(0.16, 0.92, 0.6), 0x2f4f9a, [-0.3, 0.98, 0]).add(box(0.17, 0.26, 0.52), 0xf4f1ea, [-0.31, 1.3, 0]).add(box(0.5, 0.06, 0.06), 0x8a8f98, [0, 0.2, 0]).add(box(0.06, 0.4, 0.5), 0x8a8f98, [0, 0.2, 0]).add(box(0.46, 0.09, 0.08), 0x253f80, [0.02, 0.68, 0.29]).add(box(0.46, 0.09, 0.08), 0x253f80, [0.02, 0.68, -0.29]);
      const spots = []; for (let x = 2; x < CAB[1] - 2; x += 1.15) for (const z of SEATZ) spots.push([x, z]);
      seatM = new THREE.InstancedMesh(q.geo(), ISKIN, spots.length); own.push(seatM.geometry); seatM.receiveShadow = true; seatM.frustumCulled = false;
      spots.forEach(([x, z], i) => { _o.position.set(x, 0, z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); seatM.setMatrixAt(i, _o.matrix); }); g.add(seatM);
      const k = shapes(); k.add(box(0.95, 0.95, 0.5), 0xc7ccd3, [0, 0.58, 0]).add(box(0.97, 0.05, 0.52), 0x8a8f98, [0, 1.07, 0]).add(box(0.02, 0.7, 0.4), 0x9aa0a8, [0.48, 0.58, 0]);
      for (const [x, z] of [[-0.38, -0.18], [0.38, -0.18], [-0.38, 0.18], [0.38, 0.18]]) k.add(cyl(0.06, 0.06, 0.06, 8), 0x222222, [x, 0.06, z], [PI / 2, 0, 0]);
      for (let i = 0; i < 6; i++) k.add(cyl(0.045, 0.05, 0.22, 6), [0x57d26b, 0xffd23a, 0xd8282e, 0xf4f4f4, 0x9a6bff, 0xff8a2b][i], [-0.35 + i * 0.14, 1.21, (i % 2 - 0.5) * 0.2]);
      cartM = k.mesh(SKIN, true); cartM.visible = false; g.add(cartM);
      lasers = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(keep(box(1, 0.025, 0.025)), keep(new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.8, depthWrite: false }))); m.visible = false; g.add(m); return m; });
      return g;
    };
    // ---------- 7. THE AISLE: a conga line up the cabin. Goons pop up out of the seats; everyone has a crosshair ----------
    sc.aisle = {
      sets: ['sky', 'cabin', 'clouds', 'sea'], money: true,
      enter() {
        goonsOn(true); cartM.visible = false; lasers.forEach(m => m.visible = false);
        S.go = test ? 0.5 : 2.4; S.lead = 1; S.popT = S.go + 0.8; S.pops = 0; S.cart = null; S.cartAt = S.len * 0.45; S.cartDone = false;
        C.forEach((c, k) => { c.st = 'conga'; c.k.cd = 0; c.hx = innerWidth * (0.42 + 0.08 * (k % 4)); c.hy = innerHeight * (0.36 + 0.12 * (k >> 2)); });
        el.xhs.innerHTML = C.map(c => `<div class="xh" style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b></div>`).join(''); C.forEach((c, k) => c.xh = el.xhs.children[k]);
        scene.fog = new THREE.Fog(0xb77a8c, 90, 900); hemi.intensity = 1.5; key.intensity = 2.1; hemi.color.setHex(0xfff0e2); sea.position.y = -380; clouds([-60, 130, -26, 22, -90, -12], V(-26, 0, 0), 70, [3, 8]);
        const out = C.filter(c => c.s.sucked); if (out.length) { say(out[0].seat.name, "Don't ask how I got back in.", 2.6); } else say('SARGE', 'Conga line. Nobody breaks formation.', 2.4);
        this.cam(true);
      },
      // from the end of the conga line to a little past where the goons come up, whatever the size of the crew
      cam(now) { const x0 = S.lead - (n - 1) * 0.72 - 1.3, w = Math.max(11.4, S.lead + 7.9 - x0), lx = S.lead + 7.9 - w / 2, d = w / (2 * Math.tan(43 * PI / 360) * camera.aspect); aim(V(lx, 2.5, d + 0.9), V(lx, 0.75, -0.2), now ? 3 : 4); CAM.wfov = 43; lightAt(lx, 0, 0, 13, 50); },
      pad() { return { kind: 'stick', hint: 'Aim', buttons: [{ label: 'SHOOT', sub: 'tap it fast' }] }; },
      bot(c) {
        let best = null, bs = -1;
        for (const g of GN) { if (g.st !== 'aim' && g.st !== 'rise') continue; const s = (g.st === 'aim' ? 2 + g.t : 1) + (g.mark === c.i ? 1 : 0); if (s > bs) { bs = s; best = g; } }
        if (S.cart && S.cart.hp > 0 && S.cart.x - S.lead < 5) best = { cart: true, x: S.cart.x, y: 0, z: AZ };
        if (!best) return { x: 0, y: 0, down: false, pressed: false };
        best.mark ??= c.i;
        const p = best.cart ? toScreen(best.x, 0.7, AZ) : toScreen(best.x, best.y + 1.25, best.z), dx = p.x - c.hx, dy = p.y - c.hy, H = innerHeight, d = Math.hypot(dx, dy);
        const wob = c.k.wob ??= rnd() * 6, ok = d < H * 0.05 && st >= (c.k.nextS ?? 0);
        if (ok) c.k.nextS = st + 0.2 + rnd() * 0.3;
        return { x: clamp(dx / (H * 0.12), -1, 1) + Math.sin(T * 3 + wob) * 0.1, y: clamp(-dy / (H * 0.12), -1, 1), down: false, pressed: ok };
      },
      step(dt) {
        const W = innerWidth, H = innerHeight;
        if (st > S.go) S.lead += 1.45 * dt;
        // the conga line
        C.forEach((c, k) => {
          const ch = c.ch; if (c.stun > 0) c.stun -= dt;
          c.x = S.lead - k * 0.72; c.z = AZ + 0.1 * Math.sin(T * 5 + k);
          ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, PI / 2, 0.14 * Math.sin(T * 6 + k * 1.3)); ch.st.spin = 0;
          ch.st.move = c.stun > 0 ? 'panic' : st > S.go ? 'run' : 'dance'; ch.st.rate = 8;
          // the crosshair
          { const m = Math.min(1, Math.hypot(c.I.x, c.I.y)), v = (0.45 + 0.85 * m) * H * dt; c.hx = clamp(c.hx + c.I.x * v, W * 0.03, W * 0.97); c.hy = clamp(c.hy - c.I.y * v, H * 0.1, H * 0.86); } // (a little tilt aims, a full one crosses the cabin)
          if (Math.hypot(c.I.x, c.I.y) < 0.55) { let best = null, bd = H * 0.09; for (const g of GN) { if (g.st !== 'aim' && g.st !== 'rise' && g.st !== 'fall') continue; const p = toScreen(g.x, g.y + 1.25, g.z), d = Math.hypot(p.x - c.hx, p.y - c.hy); if (d < bd) { bd = d; best = p; } } if (best) { const k = Math.min(1, dt * 5); c.hx += (best.x - c.hx) * k; c.hy += (best.y - c.hy) * k; } }
          c.xh.style.transform = `translate(${c.hx.toFixed(1)}px,${c.hy.toFixed(1)}px)`;
          c.xh.classList.toggle('hit', c.stun > 0);
          if (c.I.pressed && st >= c.k.cd && c.stun <= 0) { c.k.cd = st + 0.18; shoot(c); }
        });
        // goons pop up out of the seats ahead (and now and then one drops out of the ceiling)
        if (st >= S.popT && st < S.len - 2.5 && GN.filter(g => g.st !== 'gone').length < 6) {
          S.pops++; const drop = S.pops % 4 === 0, row = Math.round((S.lead + 3 + rnd() * 5.5 - 2) / 1.15), x = 2 + row * 1.15 + (drop ? 0.4 : 0.15), z = drop ? AZ : SEATZ[(rnd() * SEATZ.length) | 0];
          if (x < CAB[1] - 3) addGoon({ x, y: drop ? 3.4 : -1.25, z, drop, face: -PI / 2, st: drop ? 'fall' : 'rise', t: 0, hp: 1, vy: 0, tg: C[(rnd() * n) | 0] });
          S.popT = st + Math.max(0.55, 1.5 - n * 0.09) + rnd() * 0.5;
        }
        let li = 0;
        for (const g of GN) {
          g.t += dt;
          if (g.st === 'rise') { g.y = Math.min(0, g.y + dt * 4.5); if (g.y >= 0) { g.st = 'aim'; g.t = 0; } }
          else if (g.st === 'fall') { g.vy -= 16 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (g.y <= 0) { g.st = 'aim'; g.t = 0; snd('hj-metal', 'thud', 0.25); } }
          else if (g.st === 'aim') {
            const tg = g.tg && live(g.tg) ? g.tg : C[0]; g.face = Math.atan2(tg.x - g.x, tg.z - g.z);
            if (li < lasers.length) { const m = lasers[li++], a = _p.set(g.x + Math.sin(g.face) * 0.5, g.y + 1.0, g.z + Math.cos(g.face) * 0.5), b = _s.set(tg.x, 1.15, tg.z), d = a.distanceTo(b); m.visible = g.t < 1.6 || Math.sin(g.t * 40) > 0; m.position.copy(a).lerp(b, 0.5); m.scale.set(d, 1, 1); m.quaternion.setFromUnitVectors(_v3.set(1, 0, 0), b.clone().sub(a).normalize()); }
            if (g.t > 2.0) { g.st = 'duck'; g.t = 0; ctx.tone({ type: 'sawtooth', f0: 300, f1: 120, dur: 0.12, vol: 0.05 }); if (live(tg) && tg.stun <= 0) { tg.stun = 0.8; tag(tg, 'OW', 1); earn(-0.5, 'SHOT'); ctx.vibrate(tg.seat, 120); } }
            if (g.drop && g.x < S.lead + 0.6) { g.st = 'shot'; g.t = 0; if (live(C[0])) { C[0].stun = 0.6; tag(C[0], 'BONK', 1); } snd('hj-punch2', 'thud', 0.4); }
            else if (g.x < S.lead - 1) { g.st = 'duck'; g.t = 0; }
          }
          else if (g.st === 'duck') { if (g.drop) g.s = Math.max(0.01, g.s - dt * 4); g.y -= g.drop ? 0 : dt * 5; if (g.y < -1.25 || g.s < 0.05) { g.st = g.x > S.lead + 2.5 && !g.drop ? 'hide' : 'gone'; g.t = 0; } }
          else if (g.st === 'hide') { if (g.t > 1.1) { g.st = 'rise'; g.t = 0; } }
          else if (g.st === 'shot') { g.tilt = -Math.min(1.4, g.t * 6); if (g.drop) g.s = Math.max(0.01, 1 - Math.max(0, g.t - 0.3) * 2.5); else g.y = Math.max(-1.3, g.y - dt * (g.t > 0.25 ? 4 : 0)); if (g.t > 0.7) g.st = 'gone'; }
          g.hide = g.st === 'hide';
        }
        for (let i = li; i < lasers.length; i++) lasers[i].visible = false;
        for (let i = GN.length - 1; i >= 0; i--) if (GN[i].st === 'gone') GN.splice(i, 1);
        // the drinks cart comes rolling down the aisle at the conga line
        if (!S.cart && !S.cartDone && st >= S.cartAt) { S.cart = { x: S.lead + 9.5, hp: 4 + n }; cartM.visible = true; say('FLIGHT ATTENDANT', 'Chicken or fish?!', 1.8); S.att = addGoon({ x: S.cart.x + 0.9, z: AZ, face: -PI / 2, st: 'push' }); }
        if (S.cart) {
          const ct = S.cart; ct.x -= 1.25 * dt; cartM.position.set(ct.x, 0, AZ); cartM.rotation.set(0, PI, Math.sin(T * 14) * 0.02); S.att.x = ct.x + 0.95;
          if (ct.x - S.lead < 0.7) { pow(ct.x, 1.6, AZ, 'STRIKE!', 'big'); for (const c of C.slice(0, 3)) if (live(c)) { c.stun = 1.2; tag(c, 'STRIKE', 1.2); } earn(-1, 'RUN OVER'); snd('hj-metal', 'thud', 0.8); spray(ct.x, 1, AZ, 14, [0x57d26b, 0xffd23a, 0xd8282e, 0xffffff], { sp: 5, up: 5, s: 0.08 }); S.cart = null; S.cartDone = true; cartM.visible = false; S.att.st = 'gone'; }
        }
        drawGoons(dt); this.cam(false);
      },
      timeUp() { say('SARGE', 'That is the door to the suite. Everybody in.', 2); wrap(1.4); },
      exit() { el.xhs.innerHTML = ''; if (lasers) lasers.forEach(m => m.visible = false); if (cartM) cartM.visible = false; TRC.length = 0; if (tracers) tracers.visible = false; },
    };
    let tracers = null; const TRC = [];
    function tracer(ax, ay, az, bx, by, bz, col) {
      if (!tracers) { tracers = new THREE.InstancedMesh(keep(box(1, 0.05, 0.05)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })), 12); tracers.frustumCulled = false; tracers.count = 0; scene.add(tracers); }
      const t = TRC.find(t => t.t > 0.09) || (TRC.length < 12 ? TRC[TRC.push({}) - 1] : TRC[0]); Object.assign(t, { a: V(ax, ay, az), b: V(bx, by, bz), col, t: 0 });
    }
    function stepTracers(dt) {
      if (!tracers) return; let k = 0;
      for (const t of TRC) { if (t.t > 0.09) continue; t.t += dt; const u = Math.min(1, t.t / 0.09), a = _p.copy(t.a).lerp(t.b, u * 0.6), d = a.distanceTo(t.b); _o.position.copy(a).lerp(t.b, 0.5); _o.scale.set(d, 1 - u * 0.6, 1 - u * 0.6); _o.quaternion.setFromUnitVectors(_s.set(1, 0, 0), _v3.copy(t.b).sub(a).normalize()); _o.updateMatrix(); tracers.setMatrixAt(k, _o.matrix); tracers.setColorAt(k, _c.set(t.col)); k++; }
      tracers.count = k; tracers.visible = k > 0; tracers.instanceMatrix.needsUpdate = true; if (tracers.instanceColor) tracers.instanceColor.needsUpdate = true;
    }
    // a shot from one crosshair: the first goon (or the cart) under it
    const _ray = new THREE.Raycaster(), _nd = new THREE.Vector2();
    // the point in the cabin under a crosshair (on the line of the middle seats)
    function aimPoint(hx, hy, z = -0.9) { _nd.set(hx / innerWidth * 2 - 1, 1 - hy / innerHeight * 2); _ray.setFromCamera(_nd, camera); const o = _ray.ray.origin, d = _ray.ray.direction, t = Math.abs(d.z) > 1e-3 ? clamp((z - o.z) / d.z, 0, 60) : 20; return V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); }
    function shoot(c) {
      const H = innerHeight; c.xh.classList.remove('fire'); void c.xh.offsetWidth; c.xh.classList.add('fire'); ctx.tone({ type: 'square', f0: 1100, f1: 300, dur: 0.06, vol: 0.025 }); ctx.noise({ dur: 0.06, vol: 0.06, f: 3400 });
      const gx = c.x + 0.35, gy = 1.25, gz = c.z + 0.15; spark(gx, gy, gz, 0.45, 0xffe08a, 0.07);
      let best = null, bd = H * 0.085;
      for (const g of GN) { if (g.st !== 'aim' && g.st !== 'rise' && g.st !== 'fall') continue; const p = toScreen(g.x, g.y + 1.25, g.z), d = Math.hypot(p.x - c.hx, p.y - c.hy) * (g.z > -0.5 ? 0.85 : 1); if (d < bd) { bd = d; best = g; } }
      if (best) {
        tracer(gx, gy, gz, best.x, best.y + 1.25, best.z, c.col);
        best.st = 'shot'; best.t = 0; best.sq = 1; c.s.hits++; const head = bd < H * 0.03; earn(0.5, head ? 'HEADSHOT' : 'HIT', c); smack(0.4); spray(best.x, best.y + 1.3, best.z, 5, [0xffffff, 0xd8282e], { sp: 2, up: 2, s: 0.06, life: 0.6 }); spark(best.x, best.y + 1.3, best.z, 0.6, 0xffffff, 0.08);
        if (head) pow(best.x, best.y + 1.9, best.z, 'HEADSHOT!', 'wht'); return;
      }
      const a = aimPoint(c.hx, c.hy); tracer(gx, gy, gz, a.x, a.y, a.z, c.col);
      const ct = S.cart; if (ct && ct.hp > 0) { const p = toScreen(ct.x, 0.7, AZ); if (Math.hypot(p.x - c.hx, p.y - c.hy) < H * 0.1) { ct.hp--; spark(ct.x, 1.0, AZ, 0.5, 0xffffff, 0.08); c.s.hits++; earn(0.2, '', c); spray(ct.x, 1.1, AZ, 4, [0x57d26b, 0xffd23a, 0xffffff], { sp: 3, up: 3, s: 0.05, life: 0.6 }); snd('hj-glass', 'thud', 0.35); if (ct.hp <= 0) { blast(ct.x, 0.8, AZ, 1.8, 5, 0.04); snd('hj-boom2', 'thud', 0.7); earn(2, 'CART DESTROYED', c); pow(ct.x, 1.8, AZ, 'NO MORE FISH!', 'big'); say('SARGE', 'Fish. Definitely fish.', 1.8); cartM.visible = false; S.cart = null; S.cartDone = true; S.att.st = 'shot'; S.att.t = 0; } } }
    }
    // ================= the presidential suite: navy carpet, a seal, a desk, flags, and a window the General is about to leave by =================
    let suiteWin = null, tape = null;
    function drawSeal(x, w) {
      const c = w / 2; x.fillStyle = '#1c2c5c'; x.beginPath(); x.arc(c, c, c - 4, 0, 7); x.fill(); x.strokeStyle = '#c9a64a'; x.lineWidth = 14; x.beginPath(); x.arc(c, c, c - 14, 0, 7); x.stroke(); x.lineWidth = 4; x.beginPath(); x.arc(c, c, c - 70, 0, 7); x.stroke();
      x.fillStyle = '#e8d28a'; x.font = '900 34px Oxanium, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const txt = 'THE PRESIDENT · IN THE SKY · '; for (let i = 0; i < txt.length; i++) { const a = -PI / 2 + (i / txt.length) * PI * 2; x.save(); x.translate(c + Math.cos(a) * (c - 44), c + Math.sin(a) * (c - 44)); x.rotate(a + PI / 2); x.fillText(txt[i], 0, 0); x.restore(); }
      x.fillStyle = '#f2efe8'; x.beginPath(); x.ellipse(c, c, 120, 22, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(c - 20, c); x.lineTo(c - 90, c - 95); x.lineTo(c - 55, c - 95); x.lineTo(c + 30, c); x.lineTo(c - 55, c + 95); x.lineTo(c - 90, c + 95); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(c - 95, c); x.lineTo(c - 125, c - 42); x.lineTo(c - 108, c - 42); x.lineTo(c - 80, c); x.fill();
      x.fillStyle = '#e8d28a'; for (let i = 0; i < 9; i++) { const a = PI * 0.15 + i * PI * 0.0875; x.font = '900 28px sans-serif'; x.fillText('★', c + Math.cos(a) * 150, c + Math.sin(a) * 150); }
    }
    function drawPortrait(x, w, h) {
      x.fillStyle = '#c9a64a'; x.fillRect(0, 0, w, h); x.fillStyle = '#7fb0d8'; x.fillRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#1f2a44'; x.beginPath(); x.ellipse(w / 2, h - 30, 90, 70, 0, PI, 0); x.fill(); x.fillStyle = '#eab48c'; x.beginPath(); x.arc(w / 2, 130, 52, 0, 7); x.fill(); x.fillRect(w / 2 - 40, 130, 80, 60);
      x.fillStyle = '#b9bcc2'; x.beginPath(); x.ellipse(w / 2, 92, 58, 30, 0, PI, 0); x.fill(); x.fillStyle = '#15151a'; x.fillRect(w / 2 - 46, 120, 40, 20); x.fillRect(w / 2 + 6, 120, 40, 20); x.fillRect(w / 2 - 8, 124, 16, 5);
      x.fillStyle = '#eab48c'; x.fillRect(w - 70, 170, 30, 40); x.fillRect(w - 64, 145, 14, 30); x.fillStyle = '#5a2a20'; x.fillRect(w / 2 - 22, 170, 44, 6);
      x.fillStyle = '#fff'; x.font = '900 22px Oxanium, sans-serif'; x.textAlign = 'center'; x.fillText('4 MORE YEARS?', w / 2, h - 22);
    }
    BUILD.suite = () => {
      const g = new THREE.Group(), s = shapes(), WD = 0x6e4a2c, CR = 0xece4d2, NV = 0x22356a, GD = 0xc9a64a;
      s.add(box(17.6, 0.2, 9.2), NV, [0, -0.1, -0.2]).add(box(17.6, 0.015, 0.3), GD, [0, 0.008, 4.1]).add(box(17.6, 0.015, 0.3), GD, [0, 0.008, -4.3]);
      s.add(box(17.6, 4.6, 0.3), WD, [0, 2.3, -4.75]); for (const x of [-8, -4, 0, 4, 8]) s.add(box(0.2, 4.6, 0.36), 0x5a3a20, [x, 2.3, -4.6]);
      for (const sd of [-1, 1]) s.add(box(0.3, 4.6, 9.2), CR, [sd * 8.95, 2.3, -0.2]).add(box(0.12, 2.5, 1.6), 0x1a1a1a, [sd * 8.78, 1.25, 1.0]).add(box(0.14, 0.15, 1.8), GD, [sd * 8.76, 2.55, 1.0]);
      for (const x of [-5.8, 5.8]) s.add(box(1.7, 1.4, 0.04), 0xd8d1c2, [x, 2.2, -4.58]).add(box(1.5, 1.2, 0.03), 0xffd6a8, [x, 2.2, -4.56]);
      s.add(box(2.8, 0.86, 1.2), 0x5a3a20, [1.4, 0.43, -3.0]).add(box(2.9, 0.06, 1.3), 0x3a2414, [1.4, 0.88, -3.0]).add(box(0.3, 0.14, 0.22), 0xd8282e, [0.6, 0.98, -2.9]).add(box(0.34, 0.02, 0.26), 0xf2f0e8, [2.0, 0.92, -2.9]).add(box(0.7, 0.5, 0.7), 0x2a1a10, [1.4, 0.5, -3.95]).add(box(0.7, 1.0, 0.15), 0x2a1a10, [1.4, 1.05, -4.3]);
      for (const x of [-0.4, 3.2]) { s.add(cyl(0.03, 0.03, 2.6, 6), GD, [x, 1.3, -4.35]).add(ball(0.07, 8, 6), GD, [x, 2.62, -4.35]); for (let k = 0; k < 5; k++) s.add(box(0.75, 0.1, 0.02), k % 2 ? 0xf4f4f4 : 0xd8282e, [x + 0.41, 2.35 - k * 0.1, -4.35]); s.add(box(0.3, 0.25, 0.025), 0x203c74, [x + 0.18, 2.27, -4.34]); }
      s.add(box(1.0, 0.5, 3.0), 0x7a2b26, [8.1, 0.25, 0.4]).add(box(0.3, 0.85, 3.0), 0x6a2420, [8.65, 0.7, 0.4]).add(box(1.0, 0.6, 0.3), 0x6a2420, [8.1, 0.55, -1.25]).add(box(1.0, 0.6, 0.3), 0x6a2420, [8.1, 0.55, 2.05]);
      s.add(cyl(0.05, 0.05, 0.8, 6), GD, [7.6, 0.4, -3.7]).add(ball(0.42, 14, 10), 0x3a7bd5, [7.6, 1.2, -3.7]).add(ball(0.2, 10, 8), 0x57d26b, [7.75, 1.33, -3.4]);
      s.add(box(1.6, 1.0, 0.6), 0x3a2414, [-7.6, 0.5, -4.0]); for (let i = 0; i < 5; i++) s.add(cyl(0.06, 0.07, 0.3, 6), [0x57d26b, 0x8a5a2a, 0xd8282e, 0xf4f4f4, 0xffd23a][i], [-8.2 + i * 0.3, 1.15, -4.0]);
      s.add(cyl(0.035, 0.035, 2.6, 6), GD, [-5.0, 1.3, -4.35]); // the pole the President is taped to
      g.add(s.mesh(SKIN, false));
      const seal = new THREE.Mesh(keep(new THREE.CircleGeometry(2.2, 48)), keep(new THREE.MeshLambertMaterial({ map: keep(canvasTex(512, 512, drawSeal)), transparent: true }))); seal.rotation.x = -PI / 2; seal.position.set(0, 0.012, 0.4); seal.receiveShadow = true; g.add(seal);
      const pt = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 1.85)), keep(new THREE.MeshLambertMaterial({ map: keep(canvasTex(256, 320, drawPortrait)) }))); pt.position.set(-2.6, 2.7, -4.58); g.add(pt);
      suiteWin = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 1.2)), keep(new THREE.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.4, depthWrite: false }))); suiteWin.position.set(5.8, 2.2, -4.53); g.add(suiteWin);
      return g;
    };
    let general = null, prez = null, spinRing = null;
    function prezOn() {
      if (!prez) {
        prez = makePresident(); scene.add(prez.root);
        const q = shapes(); for (const y of [0.55, 0.95, 1.25]) q.add(cyl(0.34, 0.34, 0.12, 16), 0xa9adb3, [0, y, 0]); q.add(box(0.26, 0.07, 0.04), 0xa9adb3, [0, 1.48, 0.235]); tape = q.mesh(SKIN, false); prez.root.add(tape);
        const md = shapes(); md.add(cyl(0.11, 0.11, 0.03, 14), 0xffc23a, [0, 0, 0], [PI / 2, 0, 0]).add(box(0.06, 0.24, 0.01), 0x203c74, [0, 0.14, -0.01]); prez.medal = md.mesh(SKIN, false); prez.medal.visible = false; scene.add(prez.medal);
      }
      prez.root.visible = true; return prez;
    }
    // ---------- 8. THE GENERAL: he has the President (taped to a flagpole), a cigar and a lot of hit points ----------
    const SUITE_B = [-8.1, 8.1, -3.5, 3.5];
    sc.boss = {
      sets: ['suite'], money: true,
      enter() {
        goonsOn(true); nadesOn(true); ringsOn = true; if (!spinRing) { spinRing = new THREE.Mesh(ringMs[0].geometry, keep(new THREE.MeshBasicMaterial({ color: 0xff2d2d, transparent: true, opacity: 0.85, depthWrite: false }))); scene.add(spinRing); } spinRing.visible = false; if (!general) { general = makeGeneral(); scene.add(general.root); general.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); }
        general.root.visible = true; suiteWin.visible = true; prezOn(); prez.root.position.set(-5.0, 0, -4.0); prez.root.rotation.set(0, 0, 0); tape.visible = true; prez.medal.visible = false; prez.arms.forEach(a => a.rotation.set(0, 0, 0));
        const hp = Math.round((14 + 22 * n) * (test ? 0.3 : 1));
        S.B = { x: 3.2, z: -1.2, vx: 0, vz: 0, face: -PI / 2, hp, max: hp, st: 'intro', t: 0, n: 0, spin: 0, dz: 0, summon: [0.66, 0.33] }; S.qte = null; S.won = false; S.heckle = 9; S.hk = (rnd() * HECKLE.length) | 0;
        if (!chargeLane) { const t = stripeT().clone(); t.needsUpdate = true; chargeLane = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0.5, 0, 0)), keep(new THREE.MeshBasicMaterial({ map: keep(t), transparent: true, opacity: 0.7, depthWrite: false }))); chargeLane.renderOrder = 1; scene.add(chargeLane); } chargeLane.visible = false;
        C.forEach((c, k) => { c.x = -7.4 + (k % 4) * 0.9; c.z = 0.2 + (k > 3 ? 1.4 : 0); c.vx = c.vz = 0; c.face = PI / 2; c.st = 'fight'; });
        aim(V(0, 11.6, 10.2), V(0, 0, -0.5), 3); CAM.wfov = 48; lightAt(0, 0, 0, 12, 50); scene.fog = noFog(); hemi.intensity = 1.0;
        say('THE GENERAL', 'You are too late. Also, you are trespassing.', 2.8);
        S.bossD = c => { const B = S.B; return B.st === 'out' || B.st === 'beat' ? 1e9 : Math.hypot(B.x - c.x, B.z - c.z) - 0.75; };
        S.bossPos = () => (S.B.st === 'out' || S.B.st === 'beat' || S.B.st === 'fly' ? null : S.B);
        S.bossHit = c => {
          const B = S.B; c.face = Math.atan2(B.x - c.x, B.z - c.z);
          // he guards his front while he walks: punches only land from the side or behind, or while he is busy or dazed
          const fx = Math.sin(B.face), fz = Math.cos(B.face), dx = c.x - B.x, dz = c.z - B.z, dd = Math.hypot(dx, dz) || 1;
          if ((B.st === 'walk' || B.st === 'intro' || B.st === 'chargewind') && (dx * fx + dz * fz) / dd > 0.55) {
            c.vx = dx / dd * 3.5; c.vz = dz / dd * 3.5; ctx.tone({ type: 'triangle', f0: 1500, f1: 900, dur: 0.06, vol: 0.04 }); B.blk = (B.blk || 0) + 1; spark(B.x + dx / dd * 0.7, 1.7, B.z + dz / dd * 0.7, 0.7, 0xbfe8ff, 0.1); if (B.blk % 2) pow(B.x + dx / dd * 0.6, 2.2, B.z + dz / dd * 0.6, 'BLOCKED', 'wht');
            if (B.blk === 3) say('SARGE', 'He blocks the front. Get BEHIND him!', 2.2); return;
          }
          const dmg = B.st === 'dazed' ? 2 : 1; B.hp -= dmg; c.s.boss += dmg; earn(0.12 * dmg, '', c);
          spray(B.x, 2.2, B.z, 4, [0xffffff, 0xffd23a], { sp: 3, up: 3, s: 0.07, life: 0.6 }); if (dmg > 1) snd('hj-punch3', 'thud', 0.6); else smack(0.5); B.squash = 1; spark(B.x - dx / dd * -0.2, 1.9, B.z, 1, 0xfff4c0, 0.1);
          B.hits = (B.hits || 0) + 1; if (dmg > 1 || B.hits % 4 === 0) { pow(B.x, 2.9, B.z, dmg > 1 ? ['CRITICAL!', 'DOUBLE!', 'OUCH!'][B.hits % 3] : undefined, dmg > 1 ? 'big' : ''); CAM.shake = Math.max(CAM.shake, dmg > 1 ? 0.35 : 0.2); }
          if (B.st === 'walk' || B.st === 'intro') { B.x += Math.sin(c.face) * 0.12; B.z += Math.cos(c.face) * 0.12; }
          if (B.hp <= 0 && !S.qte) beatGeneral();
        };
      },
      pad(c) {
        if (S.qte && !S.qte.done) return { kind: 'one', label: { label: 'NOW!', sub: 'everybody press it together' } };
        if (S.won) return { kind: 'wait', title: 'NICE.', body: 'Watch the big screen.' };
        return { kind: 'stick', hint: 'Move', buttons: [{ label: 'PUNCH', sub: 'get behind him and tap' }] };
      },
      bot(c) {
        if (S.qte && !S.qte.done) { const p = st >= S.qte.t0 + (c.k.qr ??= 0.25 + rnd() * (rnd() < 0.08 ? 2 : 0.9)) && !S.qte.got.has(c); return { x: 0, y: 0, down: false, pressed: p }; }
        if (S.won) return ZERO;
        return fightBot(c, c2 => { const a = avoidNades(c2); if (a) return a; const B = S.B; if ((B.st === 'spinwind' || B.st === 'spin' || B.st === 'chargewind') && Math.hypot(c2.x - B.x, c2.z - B.z) < 3.2) { const dx = c2.x - B.x, dz = c2.z - B.z, d = Math.hypot(dx, dz) || 1; return [dx / d, -dz / d]; } return null; });
      },
      step(dt) {
        const B = S.B; B.t += dt; B.squash = Math.max(0, (B.squash || 0) - dt * 5);
        if (S.qte) { stepGoons(dt, [-8.2, 8.2, -3.6, 3.6]); stepQte(dt); } // (the guards that were in the air come down)
        else if (!S.won) {
          for (const c of C) { if (!live(c)) continue; fighter(c, dt, SUITE_B); if (c.stun <= 0 && c.I.pressed && st - (c.k.punchT ?? -9) > 0.26) { c.k.punchT = st; punch(c); } }
          stepBoss(dt);
          stepGoons(dt, [-8.2, 8.2, -3.6, 3.6]); stepNades(dt, nadeHits); bump();
          for (const c of C) if (live(c)) { const d = Math.hypot(c.x - B.x, c.z - B.z); if (d < 1.05 && B.st !== 'fly' && B.st !== 'out') { const k = (1.05 - d) / (d || 1); c.x += (c.x - B.x) * k; c.z += (c.z - B.z) * k; } }
          meter('THE GENERAL', B.hp / B.max, { val: `${Math.max(0, Math.ceil(B.hp))} HP`, cls: 'boss' });
          if (st > 1.6) fightCam(B, 11.6, 10.7, -0.7, 16, 8.6, 4.6);
          if (st > S.heckle && T > subT + 1.2) { S.heckle = st + 7 + rnd() * 4; say('THE PRESIDENT', HECKLE[S.hk++ % HECKLE.length], 2.2); }
        }
        for (const c of C) if (live(c)) { if (S.won) { c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.set(0, c.face, 0); c.ch.st.move = 'cheer'; } else fightPose(c); }
        poseBoss(dt); drawGoons(dt);
        prez.root.rotation.z = tape.visible ? Math.sin(T * 5) * 0.08 : 0; prez.arms.forEach((a, i) => a.rotation.z = tape.visible ? 0 : (i ? 1 : -1) * (2.4 + Math.sin(T * 12) * 0.2));
      },
      timeUp() { if (!S.won && !S.qte) { say('THE PRESIDENT', 'Enough of this.', 1.4); headbutt(); } else if (!S.won) wrap(3); },
      exit() { meter(null); nadesOn(false); spinRing.visible = false; chargeLane.visible = false; general.root.visible = false; if (prez) prez.root.visible = false; },
    };
    function stepBoss(dt) {
      const B = S.B, tg = nearestCrew(B.x, B.z);
      // the guards: at two thirds and one third of his health
      if (B.summon.length && B.hp / B.max < B.summon[0]) { B.summon.shift(); say('THE GENERAL', 'GUARDS!', 1.4); for (let i = 0; i < 2 + Math.floor(n / 3); i++) addGoon({ x: 9.4 + i * 0.6, z: 1 + (rnd() - 0.5), st: 'enter', spd: 2.3 }); throwNade(8, 1, tg ? tg.x : 0, tg ? tg.z : 0); }
      if (B.st === 'intro') { if (B.t > 2.6) { B.st = 'walk'; B.t = 0; } return; }
      if (B.st === 'walk') {
        if (!tg) return; const dx = tg.x - B.x, dz = tg.z - B.z, d = Math.hypot(dx, dz) || 1; B.face = Math.atan2(dx, dz);
        if (d > 1.3) { B.x += dx / d * 1.8 * dt; B.z += dz / d * 1.8 * dt; }
        if (d < 1.75 && B.t > 0.5) { B.st = 'slap'; B.t = 0; }
        else if (B.t > 7.5 + rnd() * 2) { B.n++; const spin = B.hp < B.max * 0.5 && B.n % 2 === 0; B.st = spin ? 'spinwind' : 'chargewind'; B.t = 0; if (spin) { say('THE GENERAL', 'HELICOPTER!', 1.4); NADE.length = 0; } else say('THE GENERAL', 'CHAAAARGE!', 1.4); B.cx = dx / d; B.cz = dz / d; }
      } else if (B.st === 'slap') {
        if (B.t > 0.65 && !B.hit) { B.hit = 1; snd('hj-punch', 'thud', 0.6); for (const c of C) { if (!live(c)) continue; const dx = c.x - B.x, dz = c.z - B.z, d = Math.hypot(dx, dz); if (d < 2.1 && (dx * Math.sin(B.face) + dz * Math.cos(B.face)) > -0.3 && hurt(c, B, 'SLAPPED', 0.4, 1.2, 7.5)) pow(c.x, 1.8, c.z, 'SLAP!', 'red'); } }
        if (B.t > 1.1) { B.st = 'walk'; B.t = 0; B.hit = 0; }
      } else if (B.st === 'chargewind') { if (tg) { const dx = tg.x - B.x, dz = tg.z - B.z, d = Math.hypot(dx, dz) || 1; B.cx = dx / d; B.cz = dz / d; B.face = Math.atan2(dx, dz); } lane(B, 0.35 + 0.45 * ((B.t * 5) % 1 < 0.5 ? 1 : 0.4)); if (Math.random() < dt * 12) puff(B.x - B.cx * 0.6, 0.1, B.z - B.cz * 0.6, 0.4, 0.5, -B.cx * 2, 0.5, -B.cz * 2, true); if (B.t > 0.9) { B.st = 'charge'; B.t = 0; snd('hj-boom2', 'thud', 0.3); } }
      else if (B.st === 'charge') {
        B.x += B.cx * 9 * dt; B.z += B.cz * 9 * dt; lane(B, 0.3 * (1 - B.t / 1.5)); if (Math.random() < dt * 25) puff(B.x, 0.15, B.z, 0.5, 0.6, -B.cx * 3, 0.6, -B.cz * 3, true);
        for (const c of C) if (live(c) && Math.hypot(c.x - B.x, c.z - B.z) < 1.2) hurt(c, B, 'TRAMPLED', 0.5, 1.3, 9);
        if (B.x < SUITE_B[0] + 0.5 || B.x > SUITE_B[1] - 0.5 || B.z < SUITE_B[2] + 0.3 || B.z > SUITE_B[3] - 0.3) { B.st = 'dazed'; B.t = 0; snd('hj-metal', 'thud', 0.9); CAM.shake = 0.7; chargeLane.visible = false; pow(B.x, 3.0, B.z, 'BONK!', 'big'); puff(B.x + B.cx * 0.6, 1.2, B.z + B.cz * 0.6, 1.4, 1.1, 0, 1, 0, true); spray(B.x + B.cx * 0.7, 1.6, B.z + B.cz * 0.7, 10, [0xd8d1c2, 0x8a6a3e, 0xffffff], { sp: 5, up: 4, s: 0.09, life: 0.9 }); say('SARGE', 'He is dazed! Double damage!', 1.6); }
        else if (B.t > 1.5) { B.st = 'walk'; B.t = 0; chargeLane.visible = false; }
      } else if (B.st === 'dazed') { for (let i = 0; i < 3; i++) { const a = T * 6 + i * 2.09; spark(B.x + Math.cos(a) * 0.62, 3.25 + Math.sin(T * 9 + i * 2) * 0.08, B.z + Math.sin(a) * 0.62, 0.42, 0xffe14a, 0.04); } if (B.t > 2.4) { B.st = 'walk'; B.t = 0; } }
      else if (B.st === 'spinwind') { const r = spinRing; r.visible = true; r.position.set(B.x, 0.03, B.z); r.scale.setScalar(2.7); r.material.opacity = (B.t * 4) % 1 < 0.5 ? 0.9 : 0.4; if (B.t > 1.0) { B.st = 'spin'; B.t = 0; r.visible = false; } }
      else if (B.st === 'spin') { B.spin += dt * 16; if (Math.random() < dt * 30) { const a = Math.random() * PI * 2; puff(B.x + Math.cos(a) * 1.8, 0.3, B.z + Math.sin(a) * 1.8, 0.5, 0.5, -Math.sin(a) * 6, 0.8, Math.cos(a) * 6, true); } for (const c of C) if (live(c) && Math.hypot(c.x - B.x, c.z - B.z) < 2.7) hurt(c, B, 'CLOTHESLINED', 0.5, 1.2, 8); if (B.t > 1.3) { B.st = 'walk'; B.t = 0; B.spin = 0; } }
      B.x = clamp(B.x, SUITE_B[0] + 0.4, SUITE_B[1] - 0.4); B.z = clamp(B.z, SUITE_B[2] + 0.2, SUITE_B[3] - 0.2);
    }
    let chargeLane = null;
    const HECKLE = ['Hit him in the medals!', 'I am the President! Of this plane!', 'He cheats at golf! Get him!', 'Untie me and I will help. Probably.', 'Go for the moustache, gentlemen!', 'This is going in my memoir!', 'Somebody pardon me. I mean him. Hit him!'];
    // the charge telegraph: a red arrow lane from his boots to the wall he is about to hit
    function lane(B, a) {
      const m = chargeLane; let L = 14; for (const [v, lo, hi] of [[B.cx, SUITE_B[0] + 0.5 - B.x, SUITE_B[1] - 0.5 - B.x], [B.cz, SUITE_B[2] + 0.3 - B.z, SUITE_B[3] - 0.3 - B.z]]) if (Math.abs(v) > 1e-3) L = Math.min(L, (v > 0 ? hi : lo) / v);
      m.visible = a > 0.02; m.position.set(B.x, 0.03, B.z); m.rotation.set(0, -Math.atan2(B.cz, B.cx), 0); m.scale.set(Math.max(1, L + 0.6), 1, 1.5); m.material.opacity = a; m.material.map.repeat.x = Math.max(1, L + 0.6) / 3.5; m.material.map.offset.x = -T * 2;
    }
    function poseBoss(dt) {
      if (chargeLane && S.B.st !== 'chargewind' && S.B.st !== 'charge') chargeLane.visible = false;
      const B = S.B, r = general.root, [la, ra] = general.arms, w = Math.sin(T * 7);
      r.position.set(B.x, B.y || 0, B.z); r.rotation.set(B.st === 'fly' ? B.t * 6 : 0, B.face + (B.st === 'spin' ? B.spin : 0), B.st === 'dazed' ? Math.sin(T * 6) * 0.15 : 0); r.scale.set(1 + B.squash * 0.08, 1 - B.squash * 0.08, 1 + B.squash * 0.08);
      if (B.st === 'slap' || B.st === 'chargewind') { const k = B.st === 'slap' ? (B.t < 0.65 ? B.t / 0.65 : 1 - (B.t - 0.65) / 0.45) : 1; la.rotation.set(-2.6 * k, 0, -0.3); ra.rotation.set(-2.6 * k, 0, 0.3); }
      else if (B.st === 'spin' || B.st === 'spinwind') { la.rotation.set(0, 0, -1.5); ra.rotation.set(0, 0, 1.5); }
      else if (B.st === 'charge') { la.rotation.set(0.9, 0, -0.2); ra.rotation.set(0.9, 0, 0.2); }
      else if (B.st === 'dazed' || B.st === 'beat' || B.st === 'fly') { la.rotation.set(-0.3, 0, -0.9 + w * 0.3); ra.rotation.set(-0.3, 0, 0.9 - w * 0.3); }
      else { la.rotation.set(w * 0.5 * (B.st === 'walk' ? 1 : 0.2), 0, -0.1); ra.rotation.set(-w * 0.5 * (B.st === 'walk' ? 1 : 0.2), 0, 0.1); }
    }
    // the General is down: everybody presses at the same time for the super kick
    function beatGeneral() {
      const B = S.B; B.st = 'beat'; B.t = 0; S.qte = { t0: st, got: new Set(), done: false }; GN.forEach(g => { if (standing(g) || g.st === 'enter') { g.st = 'down'; g.t = 0; g.tilt = -PI / 2; } }); NADE.length = 0; ringMs.forEach(m => m.visible = false); nadeMs.forEach(m => m.visible = false); spinRing.visible = false;
      big('EVERYBODY NOW!', 'PRESS THE BUTTON', 1.8, 'gold'); say('SARGE', 'He is wobbling! All together!', 1.8); meter(null); for (const c of C) pad(c);
    }
    function stepQte(dt) {
      const q = S.qte, B = S.B;
      if (!q.done) {
        for (const c of C) if (live(c) && c.I.pressed && !q.got.has(c)) { q.got.add(c); tag(c, 'NOW!', 1.2); ctx.tone({ type: 'square', f0: 700 + q.got.size * 90, f1: 700 + q.got.size * 90, dur: 0.08, vol: 0.05 }); }
        const all = C.filter(live).every(c => q.got.has(c));
        meter('EVERYBODY NOW', q.got.size / n, { val: `${q.got.size} / ${n}`, cls: 'boss' });
        if (all || st > q.t0 + (test ? 6 : 2.6)) {
          q.done = true; meter(null);
          if (all) { for (const c of q.got) c.s.finish = 1; earn(6, 'SUPER KICK'); big('SUPER KICK', '', 1.4, 'gold'); kickOut(); say('SARGE', 'He had a parachute. Probably.', 2.4); }
          else { say('THE PRESIDENT', "I've got this one, boys.", 1.6); headbutt(); }
          for (const c of C) pad(c);
        }
        for (const c of C) if (live(c)) { const dx = B.x - c.x, dz = B.z - c.z; c.face = Math.atan2(dx, dz); }
      } else if (B.st === 'fly') {
        B.x = ease(B.x, 5.8, 3.4, dt); B.z = ease(B.z, -6.5, 2.1, dt); B.y = (B.y || 0) + 1.6 * dt; if (B.z < -5.2 && suiteWin.visible) { suiteWin.visible = false; snd('hj-glass', 'thud', 0.9); spray(5.8, 2.2, -4.5, 16, [0xbfe2ff, 0xffffff], { sp: 6, up: 3, s: 0.07 }); flash(0.4); } if (B.z < -6.3) { B.st = 'out'; general.root.visible = false; }
      }
    }
    function kickOut() { const B = S.B; B.st = 'fly'; B.t = 0; S.won = true; tape.visible = false; snd('hj-punch', 'thud', 1); CAM.shake = 1; blast(B.x, 1.6, B.z, 1.6, 3, 0.04); C.forEach(c => { if (live(c)) { c.vx = 0; c.vz = 0; } }); wrap(4.2); }
    function headbutt() { const B = S.B; tape.visible = false; prez.root.position.set(B.x - 1.2, 0, B.z + 0.6); prez.root.rotation.set(0, PI / 2, 0); earn(2, 'PRESIDENTIAL HEADBUTT'); big('HEADBUTT', 'by the President', 1.4, 'gold'); S.qte = S.qte || { t0: st, got: new Set(), done: true }; S.qte.done = true; kickOut(); }
    // ================= the ground: a cornfield, a barn, a silo, a farmhouse and a dirt road (PULL UP dives at it; the ending is in it) =================
    let cornM = null;
    BUILD.ground = () => {
      const g = new THREE.Group(), s = shapes(), r = rng(77);
      const tex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#7f9a3a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#a9ba52' : '#5f7d2a'; x.fillRect(i * 16, 0, 10, h); } for (let k = 0; k < 500; k++) { x.fillStyle = ['#c9c35a', '#4f6a24', '#8aa843'][k % 3]; x.fillRect(r() * w, r() * h, 3, 3); } }, [240, 120]);
      const field = new THREE.Mesh(keep(new THREE.PlaneGeometry(2400, 1200).rotateX(-PI / 2)), keep(new THREE.MeshLambertMaterial({ map: tex }))); field.receiveShadow = true; g.add(field);
      s.add(box(2400, 0.04, 5), 0x9a7a4a, [0, 0.02, -36]).add(box(1200, 0.08, 0.08), 0x6a4a2a, [0, 0.9, -33]).add(box(1200, 0.08, 0.08), 0x6a4a2a, [0, 0.5, -33]);
      for (let x = -600; x <= 600; x += 6) s.add(box(0.15, 1.1, 0.15), 0x6a4a2a, [x, 0.55, -33]);
      s.add(box(10, 6, 8), 0xa8322a, [-22, 3, -50]).add(box(10.4, 5.6, 5.6), 0x5a2a22, [-22, 6, -50], [PI / 4, 0, 0]).add(box(3.4, 4, 0.1), 0xf4efe6, [-22, 2, -45.95]).add(box(3.0, 3.6, 0.12), 0x6a1a14, [-22, 1.9, -45.9]).add(box(0.2, 4.6, 0.14), 0xf4efe6, [-22, 2, -45.85], [0, 0, 0.83]).add(box(0.2, 4.6, 0.14), 0xf4efe6, [-22, 2, -45.85], [0, 0, -0.83]);
      s.add(cyl(2.2, 2.2, 13, 16), 0xb8bcc2, [-31, 6.5, -53]).add(ball(2.25, 16, 8), 0x8a8f98, [-31, 13, -53]);
      s.add(box(9, 5, 7), 0xf2ede4, [27, 2.5, -66]).add(box(9.4, 5, 5), 0x3a3a44, [27, 5, -66], [PI / 4, 0, 0]).add(box(1.2, 2.2, 0.1), 0x5a3a20, [27, 1.1, -62.45]); for (const x of [24.5, 29.5]) s.add(box(1.3, 1.2, 0.1), 0x9fd2ff, [x, 2.8, -62.45]);
      for (const [x, z] of [[-12, -30], [-9, -29], [14, -31], [40, -26]]) s.add(cyl(0.9, 0.9, 1.2, 14), 0xd8b45a, [x, 0.9, z], [PI / 2, 0, 0.3]);
      for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * 1400, z = -70 - r() * 260, h = 5 + r() * 6; s.add(cyl(0.35, 0.45, h * 0.4, 6), 0x5a3a20, [x, h * 0.2, z]).add(cone(1.8 + r(), h, 8), [0x3f6a2a, 0x4f7d34, 0x35592a][i % 3], [x, h * 0.4 + h / 2 - 0.4, z]); }
      s.add(box(44, 0.03, 5.5), 0x5a3f28, [-31, 0.015, -9.5]); // the furrow the jet ploughed
      g.add(s.mesh(SKIN, true));
      const cq = shapes(); cq.add(box(0.07, 2.3, 0.07), 0x6d8a2f, [0, 1.15, 0]).add(box(0.5, 0.03, 0.12), 0x7fa23a, [0.22, 1.2, 0], [0, 0, 0.5]).add(box(0.5, 0.03, 0.12), 0x7fa23a, [-0.22, 1.6, 0], [0, 0, -0.5]).add(box(0.45, 0.03, 0.12), 0x8aab40, [0, 0.9, 0.2], [0.5, PI / 2, 0]).add(box(0.1, 0.35, 0.1), 0xe8c84a, [0.08, 1.5, 0.05]).add(box(0.14, 0.4, 0.06), 0xd8c070, [0, 2.4, 0]);
      const spots = []; for (let i = 0; i < 2000 && spots.length < 700; i++) { const x = (r() - 0.5) * 100, z = -32 + r() * 46; if (z > -4 && Math.abs(x) < 17) continue; if (z > -15 && z < -3.5 && x < 13) continue; spots.push([x, z]); }
      cornM = new THREE.InstancedMesh(cq.geo(), ISKIN, spots.length); own.push(cornM.geometry); cornM.receiveShadow = true; cornM.frustumCulled = false;
      spots.forEach(([x, z], i) => { _o.position.set(x, 0, z); _o.rotation.set((r() - 0.5) * 0.12, r() * 6.28, (r() - 0.5) * 0.12); _o.scale.setScalar(0.8 + r() * 0.45); _o.updateMatrix(); cornM.setMatrixAt(i, _o.matrix); }); g.add(cornM);
      return g;
    };

    // ---------- 9. PULL UP: nobody is flying the plane. Everybody pulls their stick back (and mashes) to get the nose up ----------
    let pullsEl = null;
    function pullsRow(on) {
      if (pullsEl) { pullsEl.remove(); pullsEl = null; } if (!on) return;
      pullsEl = document.createElement('div'); pullsEl.className = 'pulls'; pullsEl.innerHTML = C.map(c => `<div style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b><span><u></u></span></div>`).join(''); hud.appendChild(pullsEl);
      C.forEach((c, k) => c.pu = pullsEl.children[k].querySelector('u'));
    }
    function touchdown(crash) {
      S.down = true; S.crash = crash; snd('hj-boom2', 'thud', 0.9); CAM.shake = crash ? 1.2 : 0.6; blast(-2, 0.4, 0, crash ? 3.5 : 1.6, crash ? 10 : 4, 0.06);
      if (crash) { big('CRASH LANDING', 'everybody is fine', 1.8, 'bad'); earn(2, 'CRASH LANDING'); } else { big('TOUCHDOWN', 'in a cornfield', 1.6, 'go'); earn(3, 'SOFT LANDING'); }
      say('SARGE', crash ? 'Everybody alive? Great. Nobody tell anybody.' : 'Textbook. If the textbook was about corn.', 2.6); padAll();
    }
    // ----- the cockpit, inside the jet's nose (its own skin can't be seen from in here): walls, dials, two windows and ONE yoke.
    // It fits inside the hull (half width CW, ceiling CY), so nothing of it shows from outside
    const CX0 = 10.3, FX = 16.9, CW = 1.3, CY0 = -0.95, CY1 = 1.45;
    let cockpit = null, yoke = null, warnM = null;
    function buildCockpit() {
      const g = new THREE.Group(), s = shapes(), WL = 0xe2ddd2, DK = 0x24272d, GR = 0x4a4f58, L = FX - CX0, XC = (FX + CX0) / 2, YM = (CY0 + CY1) / 2, H = CY1 - CY0;
      s.add(box(L, 0.12, CW * 2), 0x343a45, [XC, CY0, 0]).add(box(L, 0.12, CW * 2), WL, [XC, CY1, 0]); // floor, ceiling
      s.add(box(0.12, H, CW * 2), WL, [CX0, YM, 0]).add(box(0.04, 1.85, 0.8), 0xbdb6a8, [CX0 + 0.07, CY0 + 0.99, 0]).add(box(0.05, 0.05, 0.16), DK, [CX0 + 0.1, 0.05, 0.26]); // the back wall and its door
      for (const sd of [-1, 1]) {
        s.add(box(L, H, 0.12), WL, [XC, YM, sd * CW]); // the side walls, with little painted windows
        for (const x of [11.4, 13.0, 14.6]) s.add(box(0.9, 0.6, 0.02), 0xc9c3b6, [x, 0.6, sd * (CW - 0.065)]).add(box(0.8, 0.5, 0.03), 0x9fd2ff, [x, 0.6, sd * (CW - 0.075)]);
        s.add(box(0.14, 1.3, 0.22), DK, [FX, 0.75, sd * (CW - 0.12)]); // the posts at the sides of the windscreen
        s.add(box(0.7, 0.12, 0.62), 0x6a4a2c, [14.4, -0.45, sd * 0.92]).add(box(0.12, 0.85, 0.62), 0x6a4a2c, [14.08, -0.02, sd * 0.92]); // two pilot seats. Nobody in them
      }
      s.add(box(0.14, 0.4, CW * 2), DK, [FX, CY1 - 0.2, 0]).add(box(0.12, 1.0, 0.16), DK, [FX, 0.7, 0]); // the frame over and between the windows
      s.add(box(0.95, 1.3, CW * 2), GR, [16.45, -0.3, 0]).add(box(0.8, 0.1, CW * 2), DK, [16.5, 0.38, 0]); // the dashboard and its glare shield
      s.add(box(1.8, 0.08, 1.4), DK, [15.0, CY1 - 0.07, 0]); for (let i = 0; i < 12; i++) s.add(box(0.1, 0.06, 0.1), [0xff3b30, 0x3dff8a, 0xffd23a, 0xffffff][i % 4], [14.3 + (i % 6) * 0.28, CY1 - 0.12, i < 6 ? -0.35 : 0.35]); // switches overhead
      for (let i = 0; i < 8; i++) { const z = [-1.0, -0.66, 0.66, 1.0][i % 4], y = i < 4 ? 0.06 : -0.28; s.add(cyl(0.13, 0.13, 0.04, 16), 0xf2f2f2, [15.96, y, z], [0, 0, PI / 2]).add(cyl(0.15, 0.15, 0.03, 16), DK, [15.97, y, z], [0, 0, PI / 2]).add(box(0.02, 0.16, 0.025), 0xd8282e, [15.935, y + 0.03, z], [0.7 * i - 1, 0, 0]); }
      const m = s.mesh(SKIN, false); m.castShadow = false; g.add(m);
      // the warning screen in the middle of the dashboard
      const w = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.8, 0.34)), keep(new THREE.MeshBasicMaterial({ map: keep(canvasTex(256, 108, (x, W, H) => { x.fillStyle = '#c81e1e'; x.fillRect(0, 0, W, H); x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(6, 6, W - 12, H - 12); x.fillStyle = '#fff'; x.font = '900 52px Oxanium, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PULL UP', W / 2, H / 2 + 2); })) })));
      w.position.set(15.955, 0.02, 0); w.rotation.y = -PI / 2; warnM = w.material; g.add(w);
      // the yoke: a column out of the dashboard, a bar, two grips. Everybody pulls on it
      const q = shapes(); q.add(cyl(0.05, 0.05, 0.66, 10), DK, [0.33, 0, 0], [0, 0, PI / 2]).add(box(0.1, 0.1, 0.72), DK, [0, 0, 0]).add(box(0.1, 0.34, 0.1), 0x111111, [0, 0.12, -0.36]).add(box(0.1, 0.34, 0.1), 0x111111, [0, 0.12, 0.36]).add(box(0.04, 0.12, 0.2), 0xffd23a, [-0.03, 0.02, 0]);
      yoke = q.mesh(SKIN, false); yoke.position.set(15.3, -0.12, 0); g.add(yoke);
      cockpit = g; g.visible = false; jet.add(g);
    }
    // the two shots inside, in the jet's own frame: from the back over everybody's heads at the dashboard, and from the dashboard back at their faces
    const PULL_SHOTS = [{ p: [10.45, 1.32, -1.1], t: [15.6, -0.4, 0.3], fov: 58 }, { p: [16.35, 1.1, -0.55], t: [12.4, -0.45, 0.1], fov: 60 }];
    sc.pull = {
      sets: ['sky', 'ground', 'jet', 'clouds'], noPush: true,
      enter() {
        jet.position.set(0, 95, 0); jet.rotation.set(0, 0, -0.42); jetHatch.visible = false; jetHole.visible = true; jetMark.visible = false; jetSlide.visible = false;
        if (!cockpit) buildCockpit(); cockpit.visible = true; jetHull.castShadow = false;
        S.len = Math.max(S.len, test ? 0 : 20); // (a short movie still has time to save the plane)
        S.A = 95; S.p = -0.42; S.v = 19; S.dist = 0; S.done = ''; S.u = 0; S.down = false; S.said = 0; S.wrapped = 0; S.view = 'out'; S.cutAt = -1; S.beep = 0; S.rush = 0; S.yk = 0; S.shot = 0; S.shotAt = 0; sets.ground.position.set(330, 0, 0);
        C.forEach((c, k) => { c.st = 'cockpit'; c.k.heat = 0; c.k.u = 0; cockpit.add(c.ch.root); c.ch.root.visible = true; c.ch.root.scale.setScalar(0.72); c.ch.root.position.set(14.94 - k * 0.46, -0.89, k % 2 ? 0.22 : -0.22); c.ch.root.rotation.set(0, PI / 2, 0); c.ch.st.move = 'panic'; });
        tagsOn = false; pullsRow(true); clouds([-260, 260, 35, 170, -260, -30], V(-19, 0, 0), 60, [5, 12]); fxWind.set(-19, 0, 0); winds([-30, 30, 85, 105, -12, 12], V(-80, 0, 0), 36);
        scene.fog = new THREE.Fog(0xd9a27c, 150, 1100); hemi.intensity = 1.3; key.intensity = 2.3;
        this.outside(true); say('SARGE', 'Wait. Who is flying the plane?', 2);
      },
      // the two shots: outside, beside the jet; inside, from the back corner of the cockpit
      outside(now) { const hA = Math.max(S.A, 3); aim(V(-4, hA + 1.8, 27), V(4, hA - 3.2, 0), now ? 30 : 4); CAM.wfov = 42; if (now) { snap(); CAM.rate = 4; flash(0.25); } S.view = 'out'; },
      inside(now) { jet.updateMatrixWorld(true); const v = PULL_SHOTS[S.shot]; aim(jet.localToWorld(V(...v.p)), jet.localToWorld(V(...v.t)), 30); CAM.wfov = v.fov; snap(); if (now) { flash(0.25); S.shotAt = st + 2.8; } S.view = 'in'; },
      pad(c) { return S.down ? { kind: 'wait', title: S.crash ? 'CRASH LANDING' : 'TOUCHDOWN', body: 'In a cornfield.' } : { kind: 'stick', hint: 'Pull DOWN and hold', buttons: [{ label: 'HEAVE!', sub: 'mash it' }] }; },
      bot(c) {
        const r = c.k.r ??= 0.4 + rnd() * 1.2; if (st < r + (test ? 0 : 2.2) || S.down) return ZERO;
        const p = st >= (c.k.nextP ?? 0) && rnd() < 0.75; if (p) c.k.nextP = st + 0.14 + rnd() * 0.2;
        return { x: 0, y: -(c.k.str ??= 0.5 + rnd() * 0.5), down: false, pressed: p };
      },
      step(dt) {
        if (!S.said && st > (test ? 0.4 : 2.2)) { S.said = 1; this.inside(true); say(C[(rnd() * n) | 0].seat.name, '...Nobody?', 1.6); big('PULL UP!', 'STICK DOWN AND MASH HEAVE', 1.6, 'bad'); }
        let u = 0; for (const c of C) { c.k.heat = Math.max(0, c.k.heat - dt * 1.5); if (c.I.pressed) c.k.heat = Math.min(1, c.k.heat + 0.32); c.k.u = S.down ? 0 : Math.min(1, 0.6 * clamp(-c.I.y, 0, 1) + 0.55 * c.k.heat); u += c.k.u; if (c.pu) c.pu.style.transform = `scaleX(${c.k.u.toFixed(2)})`; } S.u = u / n;
        if (!S.done) {
          if (S.said) S.p = clamp(S.p + (0.115 * S.u - 0.022) * dt, -0.62, 0.12);
          if (S.rush) S.p = Math.min(S.p, -0.45);
          S.A += S.v * Math.sin(S.p) * dt;
          if (S.p >= 0.03) { S.done = 'level'; S.cutAt = st + 1.5; S.shot = 1; big('LEVEL!', 'now land it', 1.5, 'go'); earn(10, 'PULLED UP'); say('SARGE', 'Now land it! Gently! In the corn!', 2.4); snd('hj-win', 'ding', 0.6); for (const c of C) ctx.vibrate(c.seat, 120); }
          else if (S.A <= 2.7) { S.done = 'crash'; S.A = 2.55; touchdown(true); }
          else if (S.view === 'in' && S.A < 13) this.outside(true); // cut outside just before the corn, to see it hit
        } else if (!S.down) {
          // levelled out: hold it a moment in the cockpit, then cut outside, already on the way down (the cut hides how long it took)
          if (S.view === 'in') { S.p = ease(S.p, 0.05, 2, dt); if (st >= S.cutAt || S.rush) { S.A = Math.min(S.A, 15); S.p = -0.06; this.outside(true); } }
          else S.p = ease(S.p, S.rush ? -0.32 : -0.2, 1.4, dt);
          S.A += S.v * Math.sin(S.p) * dt; if (S.A <= 2.7) { S.A = 2.55; touchdown(false); }
        }
        if (!S.down && st > S.len + 9) { S.A = 2.55; touchdown(S.done !== 'level'); } // never hangs
        if (S.down) { S.A = 2.55; S.p = ease(S.p, 0.02, 3, dt); S.v = Math.max(0, S.v - dt * (S.crash ? 8 : 5.5)); fxWind.x = -S.v; if (Math.random() < dt * 40 * S.v / 19) { spray(-3 + Math.random() * 8, 0.3, (Math.random() - 0.5) * 5, 2, [0xd8c24a, 0x6d8a2f, 0x8a6a3e], { sp: 6, up: 6, s: 0.12, life: 1.2 }); if (Math.random() < 0.3) puff(-6 + Math.random() * 4, 0.6, (Math.random() - 0.5) * 3, 1.2, 1.6, -3, 1.2, 0, true); } }
        S.dist += S.v * Math.cos(S.p) * dt; sets.ground.position.x = 330 - S.dist;
        jet.position.set(0, S.A, 0); jet.rotation.set(S.down ? Math.sin(T * 30) * 0.012 * S.v / 19 : S.done ? 0 : Math.sin(T * 1.9) * 0.06 + Math.sin(T * 5.3) * 0.015, 0, S.p); jet.updateMatrixWorld(true);
        // smoke pours out of the hole they blew in the roof, and the air rushes past
        if (!S.down && Math.random() < dt * 16) { const h = jet.localToWorld(_p.set(HATCH, R + 0.25, 0)); puff(h.x, h.y, h.z, 0.32, 1.3, 0, 0.8, 0); }
        if (skBox) { skBox[2] = S.A - 9; skBox[3] = S.A + 9; if (S.down || S.view === 'in') streaks.visible = false; else streaks.visible = true; }
        // the alarm, and the PULL UP screen flashing
        if (!S.done && S.said && st >= S.beep) { S.beep = st + (S.A < 40 ? 0.3 : 0.55); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.11, vol: 0.045 }); ctx.tone({ type: 'square', f0: 660, f1: 660, dur: 0.11, vol: 0.045, at: 0.13 }); }
        warnM.color.setHex(!S.done && Math.sin(T * (S.A < 40 ? 20 : 11)) > 0 ? 0xffffff : 0x3a1a1a);
        // the crew: one tug-of-war line on the yoke, leaning back as hard as each of them pulls
        S.yk = ease(S.yk, S.done ? 0.1 : S.u, 8, dt); yoke.position.x = 15.3 - 0.32 * S.yk; yoke.rotation.z = 0.25 * S.yk;
        C.forEach((c, k) => {
          const ch = c.ch; ch.root.position.set(yoke.position.x - 0.36 - k * 0.46 - c.k.u * 0.08, -0.89, k % 2 ? 0.22 : -0.22); ch.root.rotation.set(0, PI / 2, 0);
          if (!S.said) { ch.st.move = 'panic'; ch.st.spin = 0; }
          else if (S.done === 'level' && !S.down) { ch.st.move = 'cheer'; ch.st.spin = 0; }
          else { ch.st.move = 'tug'; ch.st.spin = -0.08 - 0.32 * c.k.u + Math.sin(T * 15 + k * 1.7) * 0.04 * c.k.u; }
        });
        if (S.view === 'in') { if (!S.done && st >= S.shotAt) { S.shot ^= 1; S.shotAt = st + 2.8; } this.inside(false); CAM.shake = Math.max(CAM.shake, S.A < 40 ? 0.32 : 0.2); }
        else { const hA = Math.max(S.A, 3); aim(V(-4, hA + 1.8, 27), V(4, hA - 3.2, 0)); }
        lightAt(0, Math.max(0, S.A - 5), 0, 26, 200);
        if (!S.down) meter('NOSE UP', clamp((S.p + 0.62) / 0.74, 0, 1), { zone: [(0.03 + 0.62) / 0.74, 1], val: `${ft(S.A)} FT`, cls: S.A < 30 ? 'go' : '' }); else meter(null);
        if (S.down && S.v <= 0.5 && !S.wrapped) { S.wrapped = 1; wrap(1.6); }
      },
      timeUp() { if (!S.down) { S.rush = 1; return 'wait'; } if (!S.wrapped) { S.wrapped = 1; wrap(1.6); } return 'wait'; },
      exit() { pullsRow(false); tagsOn = true; meter(null); for (const c of C) { scene.add(c.ch.root); c.ch.st.spin = 0; } if (cockpit) cockpit.visible = false; jetHull.castShadow = true; },
    };

    // ---------- 10. MR. PRESIDENT: a medal for the MVP, one stupid question for him, and one from him that somebody drinks for ----------
    let qsEl = null;
    function paintQs(title, rows) { if (!qsEl) { qsEl = document.createElement('div'); qsEl.className = 'qs'; hud.appendChild(qsEl); } qsEl.innerHTML = `<h4>${esc(title)}</h4>` + rows.map(([c, t]) => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>${esc(t)}</p>`).join(''); qsEl.classList.toggle('on', rows.length > 0); }
    const topEarner = () => { let b = null; for (const c of C) if (c.s.pts > 0 && (!b || c.s.pts > b.s.pts)) b = c; return b; };
    function showPoster() {
      const rv = review(boxOffice, n, LEN), mvp = topEarner();
      el.fin.innerHTML = `<div class="ps"><em>A NUNCHUCK STUDIOS PICTURE</em><h1>HIGHJACK</h1><div class="sc ${rv.fresh ? 'fr' : 'rt'}"><b>${rv.pct}%</b><i>${rv.fresh ? 'FRESH' : 'ROTTEN'}</i></div><q>${esc(rv.quote)}</q>
        <div class="row"><span>BOX OFFICE<b>${money(boxOffice)}</b></span>${mvp ? `<span>MVP<b>${esc(mvp.seat.name)}</b></span>` : ''}</div><div class="cast">STARRING ${C.map(c => esc(c.seat.name)).join(' · ')}</div></div>`;
      el.fin.classList.add('on'); snd(rv.fresh ? 'hj-win' : 'hj-sting', 'ding', 0.7); if (qsEl) qsEl.classList.remove('on');
    }
    sc.end = {
      sets: ['sky', 'ground', 'jet'],
      enter() {
        sets.ground.position.set(0, 0, 0); jet.position.set(-7, 2.5, -9.5); jet.rotation.set(0.03, 0.32, 0.05); jetSlide.visible = true; jetHole.visible = true; jetHatch.visible = false; jetMark.visible = false;
        jet.updateMatrixWorld(true); S.slT = jet.localToWorld(V(10.6, 0.5, 2.4)); S.slB = jet.localToWorld(V(10.6, -2.5, 5.9)); S.slB.y = 0;
        S.len = 95; S.ph = 'walk'; S.pt = 0; S.asks = new Map(); S.order = []; S.votes = new Map(); S.q = PREZ[(rnd() * PREZ.length) | 0]; S.mvp = topEarner(); S.said = {};
        C.forEach((c, k) => { c.x = 1.3 + (k - (n - 1) / 2) * 1.2; c.z = 1.0 + (k % 2) * 0.4; c.face = 0; c.st = 'line'; c.k.opts = asksFor(rnd); c.ch.root.visible = true; });
        prezOn(); tape.visible = false; prez.medal.visible = false; prez.root.position.copy(S.slT); prez.root.rotation.set(0, 0, 0); S.spot = V(-3.6, 0, 1.7);
        lightAt(0, 0, 0, 16, 90); scene.fog = new THREE.Fog(0xe9b27c, 70, 800); hemi.intensity = 1.25; key.intensity = 2.3;
        aim(V(0.4, 2.4, 11.8), V(0.4, 1.5, 0), 3); CAM.wfov = 40;
        say('THE PRESIDENT', 'Gentlemen. You saved my life. Mostly.', 3);
      },
      pad(c) {
        if (S.ph === 'ask') return { kind: 'pick', title: 'Ask the President', body: 'Pick a question. The one picked most gets asked.', cols: 1, options: c.k.opts.map(i => ({ id: 'q' + i, label: ASKS[i].q })) };
        if (S.ph === 'vote' && n > 1) return { kind: 'pick', title: S.q, body: ctx.drinksOn ? 'Pick a friend. Most votes drinks.' : 'Pick a friend.', cols: 2, options: C.filter(o => o !== c).map(o => ({ id: 'v' + o.i, label: o.seat.name, color: o.col })) };
        return { kind: 'wait', title: 'MR. PRESIDENT', body: 'Watch the big screen.' };
      },
      onPick(c, id) {
        if (S.ph === 'ask' && id[0] === 'q') { const q = +id.slice(1); if (!c.k.opts.includes(q)) return; if (!S.asks.has(c)) S.order.push(c); S.asks.set(c, q); paintQs('QUESTIONS FOR THE PRESIDENT', S.order.map(o => [o, ASKS[S.asks.get(o)].q])); ctx.sfx('click', 0.6); }
        else if (S.ph === 'vote' && id[0] === 'v') { const o = C[+id.slice(1)]; if (!o || o === c) return; S.votes.set(c, o); paintQs(S.q, [...S.votes].map(([a, b]) => [a, '☞ ' + b.seat.name])); ctx.sfx('click', 0.6); }
      },
      step(dt) {
        S.pt += dt; const P = prez.root, ph = S.ph, once = k => !S.said[k] && (S.said[k] = 1);
        if (Math.random() < dt * 9) puff(-6.5 + Math.random() * 3, 2.2, -11.5 + Math.random() * 2, 0.32 + Math.random() * 0.3, 2.6, 0.5, 1.5, 0.2);
        const walkTo = (x, z, sp = 2.4) => { const dx = x - P.position.x, dz = z - P.position.z, d = Math.hypot(dx, dz); if (d > 0.08) { P.position.x += dx / d * Math.min(d, sp * dt); P.position.z += dz / d * Math.min(d, sp * dt); P.rotation.y = Math.atan2(dx, dz); P.position.y = Math.abs(Math.sin(T * 9)) * 0.06; prez.arms.forEach((a, i) => a.rotation.set(Math.sin(T * 9) * (i ? 0.5 : -0.5), 0, 0)); return false; } P.position.y = 0; return true; };
        if (ph === 'walk') {
          if (S.pt < 1.3) { const k = S.pt / 1.3; P.position.lerpVectors(S.slT, S.slB, k); P.rotation.set(0, PI / 2 + 0.3, 0); if (once('wee')) say('THE PRESIDENT', 'Wheee.', 1); }
          else if (walkTo(S.spot.x, S.spot.z) || S.pt > 7) { P.rotation.y = 0.9; S.ph = 'medal'; S.pt = 0; }
        } else if (ph === 'medal') {
          const m = S.mvp; if (!m) { S.ph = 'ask'; S.pt = 0; }
          else if (S.pt < 3 && !walkTo(m.x - 0.2, m.z + 1.1)) { }
          else { P.rotation.y = PI; if (once('medal')) { m.ch.body.add(prez.medal); prez.medal.position.set(0, 0.45, 0.3); prez.medal.rotation.set(0, 0, 0); prez.medal.visible = true; tag(m, 'MVP', 6); say('THE PRESIDENT', `${m.seat.name}. A medal. I made it myself.`, 2.8); snd('hj-win', 'ding', 0.6); }
            if (S.pt > 6.2) { S.ph = 'ask'; S.pt = 0; } }
        } else if (ph === 'ask') {
          if (once('ask')) { walkTo(S.spot.x, S.spot.z, 99); say('THE PRESIDENT', "I'll take ONE question.", 2.6); big('ASK A QUESTION', 'PICK ONE ON YOUR PHONE', 1.8, 'gold'); padAll(); }
          walkTo(S.spot.x, S.spot.z); if (P.position.distanceTo(V(S.spot.x, 0, S.spot.z)) < 0.1) P.rotation.y = 0.9;
          const all = C.every(c => S.asks.has(c) || (!c.seat.bot && !c.seat.on));
          if ((all && S.pt > 2) || S.pt > (test ? 6 : 14)) { S.ph = 'answer'; S.pt = 0; padAll(); }
        } else if (ph === 'answer') {
          if (once('answer')) { let q = topAsk(S.order.map(c => S.asks.get(c))); if (q < 0) q = (rnd() * ASKS.length) | 0; S.qi = q; S.asker = S.order.find(c => S.asks.get(c) === q) || C[(rnd() * n) | 0]; say(S.asker.seat.name, ASKS[q].q, 2.6); tag(S.asker, 'ASKED', 2.6); }
          if (S.pt > 2.8 && once('reply')) say('THE PRESIDENT', ASKS[S.qi].a, 3.4);
          if (S.pt > 6.6) { S.ph = n > 1 ? 'vote' : 'poster'; S.pt = 0; if (qsEl) qsEl.classList.remove('on'); }
        } else if (ph === 'vote') {
          if (once('vote')) { say('THE PRESIDENT', 'Now I have a question for YOU.', 2.2); }
          if (S.pt > 2.2 && once('q')) { say('THE PRESIDENT', S.q, 30); padAll(); }
          const all = C.every(c => S.votes.has(c) || (!c.seat.bot && !c.seat.on));
          if (S.pt > 2.2 && ((all && S.pt > 4) || S.pt > (test ? 8 : 14))) { S.ph = 'verdict'; S.pt = 0; padAll(); }
        } else if (ph === 'verdict') {
          if (once('verdict')) {
            const ids = voted([...S.votes.values()].map(o => o.s.id)), picked = C.filter(c => ids.includes(c.s.id)); presPick = ids;
            if (picked.length) { const names = picked.map(c => c.seat.name).join(' & '); big(names, ctx.drinksOn ? 'PRESIDENTIAL ORDER: DRINK' : 'PRESIDENTIAL ORDER', 2.8, 'gold'); say('THE PRESIDENT', `${names}. Obviously.`, 2.6); picked.forEach(c => tag(c, 'GUILTY', 3)); }
            else say('THE PRESIDENT', 'Nobody? Fine. I will drink.', 2.4);
            if (qsEl) qsEl.classList.remove('on');
          }
          if (S.pt > 3.4) { S.ph = 'poster'; S.pt = 0; }
        } else if (ph === 'poster') { if (once('poster')) { showPoster(); tagsOn = false; } if (S.pt > (test ? 2 : 7)) wrap(0); }
        for (const c of C) {
          const ch = c.ch; ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, S.ph === 'medal' || S.ph === 'walk' ? -0.35 : 0, 0); ch.st.spin = 0;
          ch.st.move = S.ph === 'verdict' && presPick.includes(c.s.id) ? (ctx.drinksOn ? 'drink' : 'sulk') : (S.ph === 'ask' && S.asks.has(c)) || (S.ph === 'medal' && c === S.mvp && S.said.medal) || S.ph === 'poster' ? 'cheer' : S.ph === 'answer' && c === S.asker ? 'cheer' : 'stand';
        }
      },
      exit() { if (qsEl) { qsEl.remove(); qsEl = null; } },
    };


    // ================= the end: the review, the drinks, the credits =================
    let fresh = false, presPick = [];
    function finish() {
      const rv = review(boxOffice, n, LEN); fresh = rv.fresh;
      const rows = tally(C.map(c => c.s), { fresh, pick: presPick }), mvp = rows.find(r => r.mvp), mvpC = mvp && C.find(c => c.s.id === mvp.id);
      G.results = rows.map(r => ({ id: r.id, take: r.take, give: r.give, win: r.win, note: r.note }));
      G.headline = `HIGHJACK · ${rv.pct}% ${rv.fresh ? 'FRESH' : 'ROTTEN'} · ${money(boxOffice)} at the box office${mvpC ? ` · MVP ${mvpC.seat.name}` : ''}`;
      G.review = rv; G.done = true;
    }

    // ================= every frame =================
    const G = {
      scene, camera, done: false, results: [], headline: '', C, CAM,
      get sc() { return S && S.m.id; }, get st() { return st; }, get T() { return T; }, get box() { return boxOffice; }, get S() { return S; }, get jet() { return jet; }, get goons() { return GN; }, get cash() { return CASH; }, HATCH,
    };
    G.update = dt => {
      if (G.done) return;
      T += dt;
      for (const c of C) c.I = input(c, dt);
      stepScene(dt); if (G.done) return;
      for (const c of C) { if (c.ch.root.visible) c.ch.update(T, dt); }
      stepClouds(dt); stepWinds(dt); stepFx(dt); stepTracers(dt); stepCam(dt); paintTags(dt); paintRings();
      const left = Math.max(0, S.len - st); el.tm.style.transform = `scaleX(${clamp(left / S.len, 0, 1).toFixed(3)})`;
      if (T > subT) el.sub.classList.remove('on'); if (T > bigT) el.big.classList.remove('on'); if (cutT && T > cutT) { cutT = 0; hud.classList.remove('cut'); }
    };
    G.dispose = () => {
      dead = true; for (const c of C) c.ch.dispose();
      for (const k in sets) sets[k].traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); if (o.material !== SKIN && o.material.dispose) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } });
      for (const o of [general && general.root, prez && prez.root]) if (o) o.traverse(m => { if (m.isMesh) m.geometry.dispose(); });
      if (pullsEl) pullsEl.remove(); if (qsEl) qsEl.remove();
      for (const o of own) o.dispose && o.dispose(); puffs.dispose(); streaks.dispose(); bits.dispose(); if (geese) geese.dispose(); if (chutes) chutes.dispose(); if (tracers) tracers.dispose(); rings.dispose();
      scene.fog = null;
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { key.castShadow = Q.sh; key.shadow.mapSize.set(Q.map, Q.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
    // test hooks
    G.skip = () => { if (S) { if (ending < 0) ending = st; } };
    G.goto = id => { const i = sceneIndex(id); if (i >= 0) go(i); };
    G.earn = earn; G.blast = blast;
    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (c && S && S.onPick) S.onPick(c, id); };
    makeGeese(); makeChutes(); makeCash(); geese.visible = chutes.visible = false; goonsOn(true); goonsOn(false); // (made now, hidden, so their shaders are made with the rest as the game comes up: made at the jump, they froze the fall; the goons at the first fight)
    go(Math.max(0, sceneIndex(QSscene(ctx)) ));
    return G;
  },
};
// ?hjscene=<id> starts the movie at that scene (for trying one scene alone)
function QSscene() { try { return new URLSearchParams(location.search).get('hjscene') || 'drop'; } catch { return 'drop'; } }
