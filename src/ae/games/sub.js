// ---------- SUBMARINE: a six minute submarine movie that the crew plays. Ten scenes, cut like a film, and it never stops ----------
// The S.S. RUSTBUCKET, bought at a police auction, answers a distress call from the deep. The crew dives off the deck,
// tiptoes past a destroyer, patches the leaks when the depth charges come, fights a billionaire's gold submarine
// torpedo for torpedo, outruns the flood to the bow, blows the tanks at crush depth, holds off something in the dark
// with flashlights, punches the tentacles that come through the hull, and finally fights the kraken itself. Every
// phone is a stick and one button, and the button says what it does in this scene. When everyone steers the sub,
// the boat goes where the room's average stick points, so the room has to agree.
// A screw-up never stops the movie: it just makes it dumber (and costs a sip). The script, the steering, the votes,
// the review and the drinks are in sub-logic.js; this file is the film set, the camera and the rules of each scene.
// No physics engine: everyone moves on a floor (x, z) with simple pushes, and the camera does the rest.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { SCENES, BRIEF, sceneIndex, SEQUELS, BLAME, picksFor, topPick, voted, steer, noiseOf, needleAt, greenOf, inGreen, blowLift, review, tally, money } from './sub-logic.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NOSTAT = { id: '', pts: 0, wet: 0, dove: 0, loud: 0, clang: 0, catches: 0, achoo: 0, patched: 0, hits: 0, mines: 0, soaked: 0, sealed: 0, blows: 0, wrong: 0, burns: 0, kos: 0, grabbed: 0, freed: 0, dragged: 0, eyes: 0, final: 0 };
const ZERO = { x: 0, y: 0, down: false, pressed: false };
// the inside of the boat, stern (left) to bow (right). The cutaway is seen from the side with the near half of the hull gone
const HR = 2.5, HY = 1.25, XS = -17, XB = 17;          // hull radius, its axis height over the deck, the stern and bow ends
const BULK = [-10, -4, 3, 9];                           // the bulkheads between the rooms (each with a hatch door)
const ROOMS = [{ x0: XS, x1: -10, name: 'ENGINE ROOM' }, { x0: -10, x1: -4, name: 'BUNKS' }, { x0: -4, x1: 3, name: 'CONTROL ROOM' }, { x0: 3, x1: 9, name: 'GALLEY' }, { x0: 9, x1: XB, name: 'TORPEDO ROOM' }];
const ZB = -0.8, ZF = 1.3;                               // how far back and forward on the deck anyone can stand
const roomOf = x => { for (let i = 0; i < ROOMS.length; i++) if (x < ROOMS[i].x1) return i; return ROOMS.length - 1; };
const DSC = 2, DECK = 1.34 * DSC;                       // the boat outside is drawn at DSC times its model size on the surface; DECK: its deck over the axis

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
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cone = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s), torus = (r, t, a = 6, b = 20, arc = PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);
const ALONG = [0, 0, -PI / 2]; // turns a tube that stands on y to lie along x
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
// a cheap, steady lumpiness for rust and rock (no randomness, so the same boat every time)
const lump = (x, y, z) => Math.sin(x * 3.1 + z * 5.7) * Math.sin(y * 4.3 + x * 1.7) + 0.5 * Math.sin(z * 9.1 - y * 2.3 + x * 0.7);

// ---------- the boats, from outside: the RUSTBUCKET and the billionaire's GOLDEN GOOSE. Nose toward +x, axis at y = 0, about 18 long ----------
function subGeo(gold) {
  const s = shapes(), R = 1.3;
  const HUL = gold ? 0xe8b83c : 0x46605f, RUST = 0x8d4a22, RED = gold ? 0xfff6dc : 0x9a2b22, DK = gold ? 0xa87a1c : 0x2a3836, WIN = gold ? 0x7fe0ff : 0xffe39a;
  const skin = (x, y, z) => y < -0.5 ? RED : !gold && lump(x, y, z) > 0.95 ? RUST : HUL;
  s.add(cyl(R, R, 11, 26, true), skin, [0, 0, 0], ALONG).add(new THREE.SphereGeometry(1, 22, 14, PI / 2, PI), skin, [5.5, 0, 0], [0, 0, 0], [2.4, R, R]);
  s.add(cone(R, 4.2, 26), skin, [-7.6, 0, 0], [0, 0, PI / 2]).add(cyl(R, R, 0.05, 26), DK, [-5.5, 0, 0], ALONG);
  if (!gold) {
    s.add(box(9.5, 0.12, 1.0), 0x3d4447, [-0.5, 1.28, 0]); // the deck: flat, so the crew can walk it
    for (let x = -5; x <= 4; x += 0.5) s.add(box(0.03, 0.125, 1.0), 0x2c3134, [x, 1.285, 0]);
    s.add(box(2.6, 1.7, 0.9), skin, [0.6, 2.1, 0]).add(cyl(0.45, 0.45, 1.7, 14), skin, [1.9, 2.1, 0]).add(cyl(0.45, 0.45, 1.7, 14), skin, [-0.7, 2.1, 0]); // the sail
    s.add(box(3.5, 0.1, 1.0), DK, [0.6, 2.98, 0]).add(box(0.9, 0.08, 2.4), DK, [1.0, 2.4, 0]); // its top, its little wings
    s.add(cyl(0.06, 0.06, 1.5, 8), 0x8c9497, [0.2, 3.7, 0]).add(box(0.32, 0.2, 0.16), 0x8c9497, [0.32, 4.45, 0]).add(cyl(0.03, 0.03, 1.1, 6), 0x8c9497, [-0.3, 3.5, 0]);
    s.add(cyl(0.44, 0.44, 0.12, 16), DK, [3.2, 1.36, 0]); // the deck hatch's rim
    for (const sd of [-1, 1]) for (let x = -4.2; x <= 4.4; x += 1.2) s.add(cyl(0.16, 0.16, 0.06, 12), WIN, [x, 0.35, sd * R * 0.985], [PI / 2, 0, 0]).add(torus(0.17, 0.035, 4, 12), 0xb08a4a, [x, 0.35, sd * R * 1.0]);
    for (let x = -4.5; x <= 4.5; x += 3) s.add(box(0.05, 1.2, 0.05), 0x9aa2a5, [x, 1.9, 0.5]).add(box(0.05, 1.2, 0.05), 0x9aa2a5, [x, 1.9, -0.5]); // rail posts
    s.add(cyl(0.05, 0.05, 9, 6), 0xb5bcbf, [0, 2.45, 0.5], ALONG).add(cyl(0.05, 0.05, 9, 6), 0xb5bcbf, [0, 2.45, -0.5], ALONG);
  } else {
    s.add(new THREE.SphereGeometry(1.05, 18, 10, 0, PI * 2, 0, PI / 2), 0xd8a62e, [1.6, 1.0, 0], [0, 0, 0], [1.5, 0.6, 1.0]); // the dome's gold collar
    for (const sd of [-1, 1]) s.add(box(4, 0.12, 1.6), 0xfff6dc, [-1, -0.2, sd * 1.9], [0, sd * 0.25, 0]).add(box(1.4, 0.12, 2.2), HUL, [-1.5, -0.2, sd * 2.4], [0, sd * 0.5, 0]); // swept fins
    s.add(box(2.2, 2.4, 0.12), HUL, [-7.5, 1.2, 0], [0, 0, 0.5]).add(box(3, 0.1, 0.4), 0xfff6dc, [0, 0.2, R * 0.98]).add(box(3, 0.1, 0.4), 0xfff6dc, [0, 0.2, -R * 0.98]);
    for (const sd of [-1, 1]) for (let x = -4; x <= 4; x += 2) s.add(cyl(0.22, 0.22, 0.06, 14), WIN, [x, 0.5, sd * R * 0.98], [PI / 2, 0, 0]);
    s.add(ball(0.32, 10, 8), 0xffe2c4, [1.6, 1.45, 0]).add(cyl(0.22, 0.22, 0.5, 12), 0x111111, [1.6, 1.95, 0]).add(cyl(0.34, 0.34, 0.04, 12), 0x111111, [1.6, 1.72, 0]); // the pilot: a billionaire in a top hat
    s.add(box(0.5, 0.06, 0.06), 0x2a1a10, [1.9, 1.38, 0.15]);
  }
  s.add(box(1.5, 0.1, 3.6), DK, [-8.0, 0, 0]).add(box(1.5, 3.2, 0.1), DK, [-8.0, 0, 0]); // the stern planes, a cross
  s.add(ball(0.24, 10, 8), WIN, [7.85, 0.1, 0]);
  return s.geo();
}
function propGeo(gold) { const s = shapes(); for (let k = 0; k < 4; k++) s.add(box(0.12, 1.5, 0.34), gold ? 0xfff0a0 : 0xb08a4a, [0, 0.55, 0], [0, 0, 0]).add(cyl(0.12, 0.12, 0.3, 8), 0x333333, [0, 0, 0], ALONG); const g = s.geo(); const out = [g]; for (let k = 1; k < 4; k++) out.push(g.clone().rotateX(k * PI / 2)); const m = mergeGeometries(out, false); out.forEach(x => x.dispose()); return m; }
function hatchLidGeo() { const s = shapes(); s.add(cyl(0.42, 0.42, 0.08, 16), 0x2a3836, [0, 0.04, 0]).add(torus(0.22, 0.03, 4, 14), 0x9aa2a5, [0, 0.12, 0], [PI / 2, 0, 0]); return s.geo(); }

// ---------- people who are not players: the Skipper ----------
function makeSkipper() { // a white beard, a captain's cap, a navy pea coat, a pipe. Faces +z, feet at 0
  const g = new THREE.Group(), s = shapes(), N = 0x1d2a44, W = 0xf2f2ee, SK = 0xe8ad86, K = 0x16161a, GD = 0xe7b53b;
  for (const x of [-0.13, 0.13]) s.add(cyl(0.1, 0.1, 0.55, 10), N, [x, 0.3, 0]).add(box(0.17, 0.1, 0.32), K, [x, 0.05, 0.05]);
  s.add(cyl(0.34, 0.3, 0.75, 16), N, [0, 0.95, 0], [0, 0, 0], [1, 1, 0.8]).add(ball(0.33, 16, 10), N, [0, 0.62, 0], [0, 0, 0], [1, 0.5, 0.8]);
  for (const x of [-0.1, 0.1]) for (const y of [0.85, 1.0, 1.15]) s.add(ball(0.03, 6, 4), GD, [x, y, 0.25]);
  s.add(ball(0.25, 16, 12), SK, [0, 1.58, 0]).add(ball(0.24, 14, 10), W, [0, 1.42, 0.08], [0, 0, 0], [1.1, 1.15, 0.9]).add(box(0.3, 0.06, 0.1), W, [0, 1.56, 0.22]);
  for (const x of [-0.09, 0.09]) s.add(ball(0.035, 8, 6), K, [x, 1.64, 0.22]);
  s.add(ball(0.06, 8, 6), 0xd98a6c, [0, 1.58, 0.25]).add(cyl(0.28, 0.27, 0.16, 16), W, [0, 1.84, 0]).add(cyl(0.29, 0.29, 0.05, 16), K, [0, 1.76, 0]).add(box(0.34, 0.03, 0.18), K, [0, 1.76, 0.22], [0.25, 0, 0]).add(box(0.14, 0.08, 0.03), GD, [0, 1.85, 0.28]);
  s.add(cyl(0.025, 0.025, 0.22, 6), 0x5a3a20, [0.1, 1.48, 0.3], [PI / 2, 0, 0.3]).add(cyl(0.05, 0.04, 0.1, 8), 0x5a3a20, [0.15, 1.52, 0.4]);
  g.add(s.mesh(SKIN, true));
  const arms = [-1, 1].map(sd => { const a = new THREE.Group(), q = shapes(); q.add(cyl(0.08, 0.075, 0.5, 8), N, [0, -0.25, 0]).add(ball(0.08, 8, 6), SK, [0, -0.55, 0]); a.add(q.mesh(SKIN, true)); a.position.set(sd * 0.36, 1.25, 0); g.add(a); return a; });
  const medal = new THREE.Group(); { const q = shapes(); q.add(box(0.07, 0.22, 0.02), 0x2a6bd8, [0, 0.11, 0]).add(cyl(0.09, 0.09, 0.03, 14), GD, [0, -0.05, 0], [PI / 2, 0, 0]); medal.add(q.mesh(SKIN, false)); }
  return { root: g, arms, medal };
}
// the crew's orange life vest and a little air tank: one mesh on each body
function vestGeo() {
  const s = shapes(), OR = 0xff7a1a, DK = 0xb84a0a;
  s.add(box(0.56, 0.38, 0.46), OR, [0, 0.4, 0]).add(box(0.58, 0.06, 0.48), DK, [0, 0.3, 0]).add(box(0.58, 0.06, 0.48), DK, [0, 0.48, 0]);
  s.add(box(0.06, 0.2, 0.02), 0xe8e8e8, [0.14, 0.42, 0.24]).add(cyl(0.11, 0.11, 0.44, 10), 0xd8d8d0, [0, 0.42, -0.32]).add(cyl(0.05, 0.05, 0.08, 8), 0x333333, [0, 0.68, -0.32]);
  return s.geo();
}
// a tentacle bit: a ball lighter on top than underneath, so the flat (unlit) material still reads as round
function segGeo() {
  const g = ball(1, 12, 9), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 0.42 + 0.58 * (y * 0.5 + 0.5) ** 0.8, sk = y < -0.55 ? 1.25 : 1; col.set([k * sk, k, k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g;
}
// the kraken's head: a big mantle, paler underneath, spotted, with a beak in front. Faces +z, radius 1
function mantleGeo() {
  const s = shapes(), TOP = new THREE.Color(0x6e1838), MID = new THREE.Color(0xb23a5a), LOW = new THREE.Color(0xf0a0a8), SPOT = 0x4a0c22, c = new THREE.Color();
  const tint = (x, y, z) => { const k = clamp((y + 1) / 2.4, 0, 1); c.copy(LOW).lerp(MID, clamp(k * 2, 0, 1)).lerp(TOP, clamp(k * 2 - 1, 0, 1)); if (lump(x * 2, y * 2, z * 2) > 1.0 && y > -0.2) c.set(SPOT); return c.getHex(); };
  s.add(ball(1, 30, 22), tint, [0, 0.55, -0.25], [-0.35, 0, 0], [1, 1.55, 1]).add(ball(1, 26, 14), tint, [0, -0.35, 0.05], [0, 0, 0], [1.08, 0.55, 1.02]);
  s.add(cone(0.22, 0.5, 10), 0x1a1014, [0, -0.45, 1.0], [PI / 2, 0, 0]).add(cone(0.18, 0.4, 10), 0x2a1a20, [0, -0.62, 0.95], [PI / 2 + 0.5, 0, 0]);
  for (const sd of [-1, 1]) s.add(ball(0.32, 14, 10), MID.getHex(), [sd * 0.55, -0.05, 0.62], [0, 0, 0], [1, 0.7, 0.7]); // brows over the eyes
  return s.geo();
}
function eyesGeo() { // two glowing eyes with goat-slit pupils: drawn unlit, so they burn in the dark
  const s = shapes();
  for (const sd of [-1, 1]) s.add(ball(0.24, 16, 12), 0xffd23a, [sd * 0.55, -0.12, 0.78], [0, 0, 0], [1, 1, 0.6]).add(box(0.26, 0.07, 0.05), 0x120808, [sd * 0.55, -0.12, 0.93]).add(ball(0.13, 10, 8), 0xfff4b0, [sd * 0.55, -0.1, 0.86], [0, 0, 0], [1, 1, 0.3]);
  return s.geo();
}

export default {
  id: 'sub', title: 'SUBMARINE', color: '#6C7BFF', phoneBg: '#04161A', music: 'abduction', musicVol: 0.4,
  tagline: 'One rusty sub. A gold one with torpedoes. And something big down there.',
  tags: ['Co-op movie', 'Everyone together', '10 scenes'],
  story: 'An old submarine and no training. Go down, save people and get back up.',
  how: ['You have a stick and one button.', 'Every scene is different. Your phone says what the button does.', 'Steering together? The sub goes where most of you point.', 'Mess up and the movie goes on, but your score drops.'],
  phone: 'Stick and one button\nThe button changes in every scene',
  drinks: 'Mess up: drink 1 (3 at most). The best player hands out 3. The Skipper picks someone to drink.',
  wins: 'Get a score of 60% or more. You all win together.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L(), test = !!ctx.test;
    const LEN = clamp(ctx.opt('sblen', 1), 0.1, 3), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 1400);
    const own = [], keep = o => { own.push(o); return o; };
    const ISKIN = keep(SKIN.clone()); // the instanced things' own copy: one material on both kinds has three.js work its shader out again at every switch
    if (!test) for (const [k, f] of [['sb-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['sb-boom2', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['sb-boom3', 'kenney-scifi/lowFrequency_explosion_000.ogg'],
      ['sb-punch', 'kenney-impact/impactPunch_heavy_001.ogg'], ['sb-punch2', 'kenney-impact/impactPunch_medium_002.ogg'], ['sb-punch3', 'kenney-impact/impactPunch_heavy_003.ogg'],
      ['sb-metal', 'kenney-impact/impactMetal_heavy_002.ogg'], ['sb-metal2', 'kenney-impact/impactMetal_heavy_004.ogg'], ['sb-clang', 'kenney-impact/impactBell_heavy_001.ogg'], ['sb-pan', 'kenney-impact/impactPlate_heavy_002.ogg'],
      ['sb-soft', 'kenney-impact/impactSoft_heavy_001.ogg'], ['sb-sting', 'kenney-jingles/jingles_STEEL04.ogg'], ['sb-win', 'kenney-jingles/jingles_SAX07.ogg'], ['sb-door', 'kenney-scifi/doorClose_000.ogg'], ['sb-hatch', 'kenney-scifi/doorOpen_000.ogg'],
      ['sb-zap', 'kenney-scifi/forceField_000.ogg'], ['sb-comp', 'kenney-scifi/computerNoise_001.ogg']]) ctx.sound(k, f);
    const snd = (k, alt = 'thud', v = 0.7, rate = 0.9 + Math.random() * 0.2) => ctx.sfx(ctx.hasSound(k) ? k : alt, v, rate);
    const smack = (v = 0.6) => snd(['sb-punch2', 'sb-punch', 'sb-punch3'][(Math.random() * 3) | 0], 'thud', v);
    const whoosh = (v = 0.25, f = 900, dur = 0.5) => ctx.noise({ dur, vol: v, f });
    const ping = (v = 0.05) => { ctx.tone({ type: 'sine', f0: 1320, f1: 1240, dur: 0.9, vol: v }); ctx.tone({ type: 'sine', f0: 1320, f1: 1240, dur: 0.6, vol: v * 0.35, at: 0.45 }); };
    const awooga = () => { for (let i = 0; i < 2; i++) ctx.tone({ type: 'sawtooth', f0: 260, f1: 560, dur: 0.55, vol: 0.06, at: i * 0.7 }); };
    const blub = (v = 0.15) => ctx.noise({ dur: 0.35, vol: v, f: 260 });

    // ================= light: one sun (or ceiling lamp), a sky-and-ground fill, and fog for the water =================
    const hemi = new THREE.HemisphereLight(0xdfeee8, 0x23302c, 1.1), key = new THREE.DirectionalLight(0xfff0d8, 1.8);
    key.castShadow = L0.sh; key.shadow.mapSize.set(L0.map, L0.map); key.shadow.bias = -0.0006; scene.add(hemi, key, key.target);
    const lightAt = (x, y, z, r = 14, far = 80, from = [-6, 16, 10]) => { key.target.position.set(x, y, z); key.position.set(x + from[0], y + from[1], z + from[2]); Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far }); key.shadow.camera.updateProjectionMatrix(); };
    const bg = new THREE.Color(0x041824); scene.background = bg;
    function mood(m) { // the colour of the world in each kind of scene
      const M = {
        sky: { bg: 0xe8b48a, fog: [0xe8b48a, 90, 1100], h: [0xcfe9ff, 0x2a5070, 1.25], k: [0xfff0d0, 2.3] },
        cut: { bg: 0x03141d, fog: [0x03141d, 30, 80], h: [0xe8f2ec, 0x33403c, 1.2], k: [0xfff1dc, 1.7] },
        red: { bg: 0x12040a, fog: [0x12040a, 30, 80], h: [0xffc4b4, 0x4a2020, 1.25], k: [0xffb090, 1.25] },
        deep: { bg: 0x0b4462, fog: [0x0b4462, 12, 110], h: [0x8fd8f0, 0x0a2230, 1.0], k: [0xbfe8ff, 1.3] },
        dark: { bg: 0x06293a, fog: [0x06293a, 18, 80], h: [0x6fb2dc, 0x0a2430, 1.05], k: [0xa8d4f4, 1.25] },
        lair: { bg: 0x0c0a24, fog: [0x0c0a24, 14, 120], h: [0x8a7aff, 0x0a0614, 0.85], k: [0x7ff0ff, 0.9] },
      }[m];
      bg.set(M.bg); scene.background = sky.visible ? null : bg; scene.fog = new THREE.Fog(M.fog[0], M.fog[1], M.fog[2]);
      hemi.color.set(M.h[0]); hemi.groundColor.set(M.h[1]); hemi.intensity = M.h[2]; key.color.set(M.k[0]); key.intensity = M.k[1]; S && (S.mood = m);
    }
    // the sky: a gradient ball, warm at the horizon (only on the surface)
    const sky = new THREE.Group(); scene.add(sky);
    { const g = keep(new THREE.SphereGeometry(900, 32, 18)), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      const stops = [[-1, 0x0d2a40], [-0.02, 0x4f87a8], [0, 0xffc070], [0.045, 0xff9a5a], [0.11, 0xe88a86], [0.22, 0x7a90c8], [0.5, 0x3564a8], [1, 0x1c3f7a]].map(([y, h]) => [y, new THREE.Color(h)]);
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 900; let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++; const [y0, a] = stops[k], [y1, b] = stops[k + 1]; c.copy(a).lerp(b, clamp((y - y0) / (y1 - y0), 0, 1)); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))); m.renderOrder = -2; sky.add(m);
const SUN = V(-0.36, 0.085, -0.93).normalize().multiplyScalar(850), unlit = o => keep(new THREE.MeshBasicMaterial({ fog: false, depthWrite: false, ...o }));
      const glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(330, 330)), unlit({ map: keep(canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,226,150,.6)'); g.addColorStop(0.25, 'rgba(255,170,80,.26)'); g.addColorStop(1, 'rgba(255,150,90,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); })), transparent: true, blending: THREE.AdditiveBlending })); glow.renderOrder = -1; glow.position.copy(SUN); glow.lookAt(0, 0, 0); sky.add(glow);
      const sun = new THREE.Mesh(keep(new THREE.CircleGeometry(30, 32)), unlit({ color: 0xfff6d8 })); sun.renderOrder = -1; sun.position.copy(SUN).multiplyScalar(0.99); sun.lookAt(0, 0, 0); sky.add(sun);
      // long flat clouds low over the sea, lit from underneath: one mesh
      const cl = keep(canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 26; i++) { const cx = 30 + (i * 53) % 196, cy = 34 + ((i * 29) % 17) - 8, r = 12 + (i * 7) % 14, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); } })), cg = [];
      for (let i = 0; i < 11; i++) { const an = -1.15 + i * 0.23 + (i % 3) * 0.05, r = 820, y = 62 + (i * 67) % 120, w = 190 + (i * 41) % 170; cg.push(new THREE.PlaneGeometry(w, w * 0.2).rotateY(-an).translate(Math.sin(an) * r, y, -Math.cos(an) * r)); }
      const clouds = new THREE.Mesh(keep(mergeGeometries(cg, false)), unlit({ map: cl, color: 0xffe0d0, transparent: true, opacity: 1 })); cg.forEach(g => g.dispose()); clouds.renderOrder = -1; sky.add(clouds); }

    // ================= effects: soft bubbles, smoke, fire, flying bits and shock rings =================
    const puffTex = keep(canvasTex(128, 128, x => {
      const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.5, `rgba(255,255,255,${a * 0.6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
      blob(64, 64, 50, 0.9); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + 0.3; blob(64 + Math.cos(a) * 25, 64 + Math.sin(a) * 25, 24 + (i % 3) * 5, 0.45); }
    }));
    const bubTex = keep(canvasTex(64, 64, (x, w) => { // a bubble: a thin bright rim, a clear middle and a glint
      const g = x.createRadialGradient(32, 32, 18, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(0.75, 'rgba(255,255,255,0.35)'); g.addColorStop(0.92, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.ellipse(23, 21, 6, 4, -0.6, 0, 7); x.fill();
    }));
    const glowTex = keep(canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }));
    const _k0 = new THREE.Color(), _k1 = new THREE.Color(), fxDrift = V(0, 0, 0); // fxDrift: the water rushing past, carries every sprite but sparks
    function sprites(max, add, tex = puffTex) {
      const base = keep(new THREE.PlaneGeometry(1, 1)), g = keep(new THREE.InstancedBufferGeometry());
      g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
      const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), aZ = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2), aK = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      for (const a of [aP, aZ, aK]) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aP', aP); g.setAttribute('aZ', aZ); g.setAttribute('aK', aK); g.instanceCount = 0;
      const m = keep(new THREE.ShaderMaterial({
        uniforms: { map: { value: tex } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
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
        // o: x y z, vx vy vz, life, s0 (start size) s1 (end size), c0 c1 (colours), a (opacity), drag, g (gravity; below 0 rises), t (start below 0 to wait), wob (side to side)
        add(o) {
          const p = L.find(p => !p.on) || L[(Math.random() * max) | 0];
          Object.assign(p, { on: true, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, r: Math.random() * 6.28, w: (Math.random() - 0.5) * 1.6, drag: 1.2, g: 0, c0: 0xffffff, c1: 0xffffff, a: 0.8, fade: 0.55, still: false, wob: 0, ph: Math.random() * 6 }, o);
          _k0.set(p.c0); _k1.set(p.c1); p.r0 = _k0.r; p.g0 = _k0.g; p.b0 = _k0.b; p.r1 = _k1.r; p.g1 = _k1.g; p.b1 = _k1.b; return p;
        },
        step(dt) {
          live.length = 0;
          for (const p of L) {
            if (!p.on) continue; p.t += dt; if (p.t >= p.life) { p.on = false; continue; }
            const f = Math.exp(-p.drag * dt), wk = p.still ? 0 : 1; p.vx *= f; p.vy = p.vy * f - p.g * dt; p.vz *= f; p.x += (p.vx + fxDrift.x * wk + (p.wob ? Math.sin(p.t * 9 + p.ph) * p.wob : 0)) * dt; p.y += (p.vy + fxDrift.y * wk) * dt; p.z += (p.vz + fxDrift.z * wk) * dt; p.r += p.w * dt;
            if (p.t >= 0) live.push(p);
          }
          if (!add) { const c = camera.position; for (const p of live) p.d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2; live.sort((a, b) => b.d - a.d); }
          live.forEach(put); const k = live.length; g.instanceCount = k; mesh.visible = k > 0;
          if (k) for (const [a, w] of [[aP, 3], [aZ, 2], [aK, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; }
        },
        clear() { for (const p of L) p.on = false; g.instanceCount = 0; mesh.visible = false; },
      };
    }
    const smokeS = sprites(80, false), fireS = sprites(64, true), bubS = sprites(150, false, bubTex), glowS = sprites(40, true, glowTex);
    const shockG = keep(new THREE.RingGeometry(0.8, 1, 40).rotateX(-PI / 2)), shocks = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(shockG, keep(new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); m.visible = false; scene.add(m); return { m, t: 9, s: 1 }; });
    // a shock ring: flat on the floor (face up), or standing up facing the camera (face 'cam')
    function shock(x, y, z, s, face = 'up') { const r = shocks.find(r => r.t > 0.5) || shocks[0]; r.t = 0; r.s = s; r.m.position.set(x, y, z); r.m.rotation.set(face === 'cam' ? PI / 2 : 0, 0, 0); r.m.visible = true; }
    const NBIT = 110, bits = new THREE.InstancedMesh(keep(box(1, 1, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff })), NBIT); bits.frustumCulled = false; bits.count = 0; scene.add(bits);
    const BT = Array.from({ length: NBIT }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, t: 0, life: 1, s: 0.1, g: 9.8, floor: 0 }));
    let fxFloor = 0; // where flying bits bounce (the deck), or null for none
    const bitCol = new THREE.Color();
    function spray(x, y, z, k, col, { sp = 5, up = 4, s = 0.12, life = 1.4, g = 9.8 } = {}) {
      for (let i = 0; i < k; i++) { const b = BT.find(b => !b.on); if (!b) return; Object.assign(b, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: up * (0.4 + Math.random()), vz: (Math.random() - 0.5) * sp, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, t: 0, life: life * (0.6 + Math.random() * 0.6), s: s * (0.6 + Math.random() * 0.8), g, floor: fxFloor, col: Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col }); }
    }
    // bubbles: rise, wobble, and pop
    function bubbles(x, y, z, k = 6, { sp = 1, up = 2.5, s = 0.18, life = 1.6, spread = 0.3 } = {}) {
      for (let i = 0; i < k; i++) { const sz = s * (0.4 + Math.random()); bubS.add({ t: -Math.random() * 0.2, x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, z: z + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * sp, vy: up * (0.5 + Math.random() * 0.7), vz: (Math.random() - 0.5) * sp, life: life * (0.6 + Math.random() * 0.7), s0: sz, s1: sz * 1.25, c0: 0xdff8ff, c1: 0xffffff, a: 0.9, drag: 1.4, g: -2.2, fade: 0.8, wob: 0.6, w: 0 }); }
    }
    // a jet of water out of a crack: white-blue spray that falls
    function jet(x, y, z, dx, dz, s = 1) { smokeS.add({ x, y, z, vx: dx * (3 + Math.random() * 2) * s, vy: 0.6 + Math.random() * 1.2, vz: dz * (3 + Math.random() * 2) * s, life: 0.6 + Math.random() * 0.3, s0: 0.12 * s, s1: 0.5 * s, c0: 0xeefcff, c1: 0x9fd8f0, a: 0.85, drag: 1.0, g: 7, fade: 0.5 }); }
    // a blast: a white flash, a fireball that boils out and goes red, sparks and junk, smoke (or bubbles under water) after it, and a ring
    function blast(x, y, z, s = 2.2, wet = true, ring = 'up') {
      const R1 = () => Math.random() - 0.5;
      fireS.add({ x, y, z, life: 0.22, s0: s * 2.4, s1: s * 3.6, c0: 0xffffff, c1: 0xffe6b0, a: 0.9, drag: 0, fade: 0.2 });
      for (let i = 0; i < 9; i++) { const a = Math.random() * PI * 2, b = Math.random() * 1.2 - 0.3, v = s * (1 + Math.random() * 1.6); fireS.add({ x: x + R1() * s * 0.35, y: y + R1() * s * 0.3, z: z + R1() * s * 0.35, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v + s * 0.4, vz: Math.sin(a) * Math.cos(b) * v, life: 0.3 + Math.random() * 0.35, s0: s * (0.4 + Math.random() * 0.3), s1: s * (0.9 + Math.random() * 0.5), c0: wet ? 0xffe4a0 : 0xffc24a, c1: wet ? 0xff6a3a : 0xff3208, a: 1, drag: 3.5, g: -1.5, fade: 0.35 }); }
      if (wet) bubbles(x, y, z, 14 + Math.round(s * 4), { sp: s * 2.2, up: 3 + s, s: 0.22 * Math.max(1, s * 0.5), life: 2.2, spread: s * 0.8 });
      else for (let i = 0; i < 7; i++) smokeS.add({ t: -0.1 - Math.random() * 0.15, x: x + R1() * s * 0.6, y: y + Math.random() * s * 0.3, z: z + R1() * s * 0.6, vx: R1() * s * 1.6, vy: 0.8 + Math.random() * s * 0.8, vz: R1() * s * 1.6, life: 1.4 + Math.random() * 1.1, s0: s * 0.55, s1: s * (1.4 + Math.random() * 0.8), c0: 0x2e2a30, c1: 0x8a8590, a: 0.85, drag: 1.4, g: -0.4 });
      spray(x, y, z, 5 + Math.round(s * 2), [0xffd23a, 0xff8a2b, 0x2a2a2a, 0x555555], { sp: s * 3, up: s * 2, s: 0.07, life: 1.1, g: wet ? 3 : 9.8 });
      if (ring) shock(x, y, z, s, ring);
      CAM.shake = Math.max(CAM.shake, Math.min(1.3, s * 0.3)); flash(0.3);
    }
    const spark = (x, y, z, s = 0.5, col = 0xffe28a, life = 0.12) => fireS.add({ x, y, z, life, s0: s, s1: s * 1.3, c0: col, c1: col, a: 1, drag: 0, fade: 0.3, still: true });
    function stepFx(dt) {
      smokeS.step(dt); fireS.step(dt); bubS.step(dt); glowS.step(dt);
      for (const r of shocks) { if (!r.m.visible) continue; r.t += dt; const k = r.t / 0.5; if (k >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(r.s * (0.3 + k * 1.45)); r.m.material.opacity = 0.75 * (1 - k) * (1 - k * 0.5); }
      let k = 0; for (const b of BT) { if (!b.on) continue; b.t += dt; if (b.t > b.life) { b.on = false; continue; } b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.floor != null && b.y < b.floor + 0.03 && b.g > 0) { b.y = b.floor + 0.03; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; } b.r += b.w * dt; _o.position.set(b.x, b.y, b.z); _o.rotation.set(b.r, b.r * 0.7, b.r * 1.3); _o.scale.setScalar(b.s); _o.updateMatrix(); bits.setMatrixAt(k, _o.matrix); bits.setColorAt(k, bitCol.set(b.col)); k++; }
      bits.count = k; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    }
    const _o = new THREE.Object3D();
    // marine snow: specks that hang in the water around whatever the camera looks at (one draw call)
    const NSNOW = 420, snowP = new Float32Array(NSNOW * 3), snowG = keep(new THREE.BufferGeometry()); snowG.setAttribute('position', new THREE.BufferAttribute(snowP, 3));
    for (let i = 0; i < NSNOW; i++) snowP.set([(Math.random() - 0.5) * 60, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 50], i * 3);
    const snow = new THREE.Points(snowG, keep(new THREE.PointsMaterial({ size: 0.09, map: glowTex, color: 0xcfefff, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }))); snow.frustumCulled = false; snow.visible = false; scene.add(snow);
    const snowFlow = V(0, -0.15, 0);
    function stepSnow(dt) {
      if (!snow.visible) return; const t = CAM.t;
      for (let i = 0; i < NSNOW; i++) {
        let x = snowP[i * 3] + (snowFlow.x + Math.sin(T * 0.7 + i) * 0.08) * dt, y = snowP[i * 3 + 1] + snowFlow.y * dt, z = snowP[i * 3 + 2] + snowFlow.z * dt;
        x = t.x + ((((x - t.x) + 30) % 60) + 60) % 60 - 30; y = t.y + ((((y - t.y) + 15) % 30) + 30) % 30 - 15; z = t.z + ((((z - t.z) + 25) % 50) + 50) % 50 - 25;
        snowP[i * 3] = x; snowP[i * 3 + 1] = y; snowP[i * 3 + 2] = z;
      }
      snowG.attributes.position.needsUpdate = true;
    }

    // ================= the camera: every scene says where it wants to be; cuts snap, moves glide =================
    const CAM = { p: V(0, 5, 12), t: V(0, 0, 0), wp: V(0, 5, 12), wt: V(0, 0, 0), rate: 3, roll: 0, wroll: 0, fov: 42, wfov: 42, shake: 0, sway: 0 };
    const aim = (p, t, rate) => { CAM.wp.copy(p); CAM.wt.copy(t); if (rate != null) CAM.rate = rate; };
    const snap = () => { CAM.p.copy(CAM.wp); CAM.t.copy(CAM.wt); CAM.roll = CAM.wroll; CAM.fov = CAM.wfov; };
    function stepCam(dt) {
      const k = 1 - Math.exp(-CAM.rate * dt); CAM.p.lerp(CAM.wp, k); CAM.t.lerp(CAM.wt, k); CAM.roll += (CAM.wroll - CAM.roll) * Math.min(1, dt * 3); CAM.fov += (CAM.wfov - CAM.fov) * Math.min(1, dt * 3);
      CAM.shake = Math.max(0, CAM.shake - dt * 1.6); const s = CAM.shake * CAM.shake * 0.5, sw = CAM.sway;
      camera.position.set(CAM.p.x + (Math.random() - 0.5) * s + Math.sin(T * 0.6) * sw, CAM.p.y + (Math.random() - 0.5) * s + Math.sin(T * 0.83) * sw * 0.6, CAM.p.z + (Math.random() - 0.5) * s);
      camera.lookAt(CAM.t); const roll = CAM.roll + Math.sin(T * 0.5) * sw * 0.02; if (roll) camera.rotateZ(roll);
      if (Math.abs(camera.fov - CAM.fov) > 0.01) { camera.fov = CAM.fov; camera.updateProjectionMatrix(); }
      sky.position.copy(camera.position);
    }

    // ================= the crew: everyone's own body, in an orange life vest =================
    const vestG = keep(vestGeo()), C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }), vest = new THREE.Mesh(vestG, SKIN); ch.body.add(vest); scene.add(ch.root);
      return { i, seat, ch, vest, col: ctx.color(seat), actT: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: 0, stun: 0, inv: 0, st: '', I: ZERO, pT: -1, lab: '', labT: 0, k: {}, s: { ...NOSTAT, id: seat.uid } };
    });
    // a ring in each player's colour on the floor under them, so everybody finds themselves in the pile
    const rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.4, 0.55, 32).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false })), 7);
    rings.frustumCulled = false; rings.visible = false; rings.renderOrder = 1; scene.add(rings); C.forEach((c, i) => rings.setColorAt(i, _c.set(c.col)));
    let ringsOn = false;
    function paintRings() {
      rings.visible = ringsOn; if (!ringsOn) return; let k = 0;
      for (const c of C) { if (!live(c) || !c.ch.root.visible || c.y > 0.6) continue; const s = c.stun > 0 ? 0.75 + 0.25 * Math.abs(Math.sin(T * 14)) : 1; _o.position.set(c.x, 0.03, c.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(s); _o.updateMatrix(); rings.setMatrixAt(k, _o.matrix); rings.setColorAt(k, _c.set(c.col)); k++; }
      rings.count = k; rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    }
    const awake = c => c.seat.bot || !c.seat.on; // a bot, or a phone that fell asleep: the movie plays that part by itself
    function input(c, dt) {
      if (awake(c)) { const b = S && typeof S.bot === 'function' ? S.bot(c, dt) || ZERO : ZERO; if (b.pressed) { if (T - c.pT < 0.05) b.pressed = false; else c.pT = T; } return b; }
      const k = ctx.ctl(c.seat); let pressed = k.pressed(0); if (pressed) { if (T - c.pT < 0.05) pressed = false; else c.pT = T; } // one tap, one press, however many steps a slow frame takes
      if (pressed || k.down(0) || Math.hypot(k.x, k.y) > 0.25) c.actT = T;
      return { x: k.x, y: k.y, down: k.down(0), pressed };
    }
    const tag = (c, text, secs = 1.6) => { c.lab = text; c.labT = T + secs; };
    const live = c => c.st !== 'gone' && c.st !== 'out';
    // a bot's stick toward a point on the floor (full tilt far away, easing in close)
    const toward = (c, x, z, slow = 1) => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < 0.12) return { x: 0, y: 0 }; const m = Math.min(1, d / 0.8) * slow; return { x: dx / d * m, y: -dz / d * m }; };

    // ================= the HUD: letterbox, scene cards, subtitles, the box office, gauges and the sonar =================
    hud.innerHTML = `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div><div class="scan"></div><div class="ink"></div>
      <div class="obj"><i></i><b></b><div class="tm"><u></u></div></div>
      <div class="box"><i>BOX OFFICE</i><b>$0.0M</b><div class="pops"></div></div>
      <div class="card"><span class="ring"></span><em></em><h2></h2><p></p></div>
      <div class="mtr"><i></i><div class="bar"><b></b><u></u><s></s></div><em></em></div>
      <div class="gauge"><div class="dial"><s></s><b></b></div><i>DEPTH</i><em></em></div>
      <div class="sonar"><s></s><div class="dots"></div><i>SONAR</i></div>
      <div class="tubes"></div><div class="hpb"><i></i><div class="bar"><b></b></div></div>
      <div class="sub"></div><div class="tags"></div><div class="pows"></div><div class="xhs"></div><div class="ret"><s></s></div><div class="flash"></div><div class="big"></div><div class="fin"></div>`;
    const $ = s => hud.querySelector(s), el = { obj: $('.obj'), objI: $('.obj i'), objB: $('.obj b'), tm: $('.obj .tm u'), boxB: $('.box b'), pops: $('.box .pops'), card: $('.card'), mtr: $('.mtr'), mtrI: $('.mtr i'), mtrB: $('.mtr .bar b'), mtrU: $('.mtr .bar u'), mtrS: $('.mtr .bar s'), mtrE: $('.mtr em'),
      gauge: $('.gauge'), gNeedle: $('.gauge .dial b'), gZone: $('.gauge .dial s'), gE: $('.gauge em'), sonar: $('.sonar'), dots: $('.sonar .dots'), tubes: $('.tubes'), hpb: $('.hpb'), hpI: $('.hpb i'), hpB: $('.hpb .bar b'),
      sub: $('.sub'), tags: $('.tags'), pows: $('.pows'), xhs: $('.xhs'), ink: $('.ink'), ret: $('.ret'), flash: $('.flash'), big: $('.big'), fin: $('.fin') };
    for (const c of C) { c.el = document.createElement('div'); c.el.className = 'tg'; c.el.style.setProperty('--pc', c.col); c.el.innerHTML = `<i></i><b>${esc(c.seat.name)}</b><span class="pb"><u></u></span>`; el.tags.appendChild(c.el); c.elI = c.el.querySelector('i'); c.elP = c.el.querySelector('.pb u'); }
    let subT = 0, bigT = 0;
    const readable = (hold, ...a) => (test ? hold : Math.max(hold, 1 + 0.35 * a.join(' ').split(' ').filter(Boolean).length)); // (nothing goes away before it can be read)
    function say(who, text, hold = 2.6) { hold = readable(hold, text); el.sub.innerHTML = (who ? `<b>${esc(who)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = T + hold; }
    function big(text, small = '', hold = 1.4, cls = '') { if (small) hold = readable(hold, text, small); el.big.className = 'big ' + cls; el.big.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); void el.big.offsetWidth; el.big.classList.add('on'); bigT = T + hold; }
    function flash(a = 0.6, col = '#fff') { el.flash.style.background = col; el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .35s'; el.flash.style.opacity = 0; }
    const POWS = ['CLANG!', 'BONK!', 'WHAM!', 'SPLOOSH!', 'THWACK!', 'POW!', 'GLUB!', 'SMACK!'];
    const powAt = [];
    function pow(x, y, z, text = POWS[(Math.random() * POWS.length) | 0], cls = '') {
      const p = toScreen(x, y, z); if (p.z > 1 || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) return;
      const wide = innerWidth * 0.13, tall = innerHeight * 0.075; // (a second one at the same place goes a line higher; a third is left out)
      const hit = () => powAt.some(q => T - q.t < 0.8 && Math.abs(q.x - p.x) < wide && Math.abs(q.y - p.y) < tall); if (hit()) { p.y -= tall * 1.05; if (hit()) return; }
      powAt.push({ t: T, x: p.x, y: p.y }); if (powAt.length > 8) powAt.shift();
      const d = document.createElement('div'); d.className = 'pow ' + cls; d.textContent = text; d.style.left = clamp(p.x, innerWidth * 0.1, innerWidth * 0.9).toFixed(0) + 'px'; d.style.top = clamp(p.y, innerHeight * (p.x < innerWidth * 0.32 || p.x > innerWidth * 0.8 ? 0.27 : 0.14), innerHeight * 0.9).toFixed(0) + 'px'; d.style.setProperty('--r', ((Math.random() - 0.5) * 26).toFixed(0) + 'deg');
      el.pows.appendChild(d); while (el.pows.children.length > 8) el.pows.firstChild.remove(); setTimeout(() => d.remove(), 800);
    }
    let boxOffice = 0;
    function earn(m, why, c) {
      boxOffice += m; if (c) c.s.pts += m; el.boxB.textContent = money(boxOffice);
      if (why && Math.abs(m) >= 0.05) { const p = document.createElement('div'); p.className = m < 0 ? 'neg' : ''; p.textContent = `${m < 0 ? '−' : '+'}${money(Math.abs(m))} ${why}`; el.pops.prepend(p); while (el.pops.children.length > 4) el.pops.lastChild.remove(); setTimeout(() => p.remove(), 2200); }
    }
    // the meter under the action: a fill, an optional green zone, an optional needle
    function meter(label, k, { zone = null, needle = null, val = '', cls = '' } = {}) {
      if (label == null) { el.mtr.className = 'mtr'; return; }
      el.mtr.className = 'mtr on ' + cls; el.mtrI.textContent = label; el.mtrB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; el.mtrE.textContent = val;
      if (zone) { el.mtrU.style.display = 'block'; el.mtrU.style.left = (zone[0] * 100).toFixed(1) + '%'; el.mtrU.style.width = ((zone[1] - zone[0]) * 100).toFixed(1) + '%'; } else el.mtrU.style.display = 'none';
      if (needle != null) { el.mtrS.style.display = 'block'; el.mtrS.style.left = (clamp(needle, 0, 1) * 100).toFixed(2) + '%'; } else el.mtrS.style.display = 'none';
    }
    // the round depth gauge: k 0 (surface) to 1 (crush), the red zone from `red`
    function gauge(k, val = '', red = 0.8) { if (k == null) { el.gauge.className = 'gauge'; return; } el.gauge.className = 'gauge on' + (k >= red ? ' bad' : ''); el.gNeedle.style.transform = `rotate(${(-135 + clamp(k, 0, 1.05) * 270).toFixed(1)}deg)`; el.gZone.style.setProperty('--red', (red * 270).toFixed(0) + 'deg'); el.gE.textContent = val; }
    // the boss bar along the top
    function hpBar(label, k) { if (label == null) { el.hpb.className = 'hpb'; return; } el.hpb.className = 'hpb on'; el.hpI.textContent = label; el.hpB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; }
    // the sonar in the corner: dots in sonar space (x across, z ahead), 1 = the rim
    const dotEls = Array.from({ length: 12 }, () => { const d = document.createElement('b'); el.dots.appendChild(d); return d; });
    function sonar(list) {
      if (!list) { el.sonar.className = 'sonar'; return; } el.sonar.className = 'sonar on';
      dotEls.forEach((d, i) => { const p = list[i]; if (!p) { d.style.display = 'none'; return; } d.style.display = 'block'; d.className = p.k || ''; d.style.left = (50 + clamp(p.x, -1, 1) * 46).toFixed(1) + '%'; d.style.top = (50 + clamp(p.z, -1, 1) * 46).toFixed(1) + '%'; });
    }
    // the torpedo tubes: one reload bar for each crew member
    function tubes(on) {
      if (!on) { el.tubes.classList.remove('on'); return; }
      el.tubes.innerHTML = C.map(c => `<div style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b><span><u></u></span></div>`).join(''); el.tubes.classList.add('on');
      C.forEach((c, i) => { c.tubeU = el.tubes.children[i].querySelector('u'); c.tubeD = el.tubes.children[i]; });
    }
    function card(m) {
      el.card.querySelector('em').textContent = `SCENE ${String(m.no).padStart(2, '0')}`; el.card.querySelector('h2').textContent = m.name; el.card.querySelector('p').textContent = m.tag;
      el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on');
      el.objI.textContent = `${String(m.no).padStart(2, '0')} · ${m.name}`; el.objB.textContent = m.obj;
    }
    function obj(text) { if (el.objB.textContent !== text) el.objB.textContent = text; }
    const _v3 = new THREE.Vector3();
    const toScreen = (x, y, z) => { _v3.set(x, y, z).project(camera); return { x: (_v3.x * 0.5 + 0.5) * innerWidth, y: (0.5 - _v3.y * 0.5) * innerHeight, z: _v3.z }; };
    let tagsOn = true; const TG = [], PL = [];
    function paintTags(dt) {
      TG.length = 0; PL.length = 0;
      for (const c of C) {
        if (!tagsOn || !c.ch.root.visible || c.st === 'gone' || c.st === 'in') { c.el.style.opacity = 0; c._oy = null; continue; }
        const r = c.ch.root; r.updateWorldMatrix(true, false); _p.setFromMatrixPosition(r.matrixWorld);
        const p = toScreen(_p.x, _p.y + c.ch.height * r.scale.y + 0.25, _p.z);
        if (p.z > 1) { c.el.style.opacity = 0; c._oy = null; continue; }
        const lab = T < c.labT ? c.lab : ''; if (c._lab !== lab) { c._lab = lab; c.elI.textContent = lab; c.el.classList.toggle('lab', !!lab); c._wh = null; }
        const pb = c.k.pb != null; if (pb !== c._pb) { c._pb = pb; c.el.classList.toggle('pbon', pb); c._wh = null; } if (pb) c.elP.style.transform = `scaleX(${clamp(c.k.pb, 0, 1).toFixed(3)})`;
        if (!c._wh) c._wh = [c.el.offsetWidth || 60, c.el.offsetHeight || 22];
        c._px = p.x; c._py = p.y; TG.push(c);
      }
      TG.sort((a, b) => b._py - a._py);
      for (const c of TG) {
        const [w, h] = c._wh; let y = c._py;
        for (let k = 0; k < 8; k++) { const o = PL.find(q => Math.abs(q.x - c._px) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2); if (!o) break; y = o.y - o.h - 3; }
        PL.push({ x: c._px, y, w, h });
        c._oy = c._oy == null ? y - c._py : ease(c._oy, y - c._py, 16, dt);
        c.el.style.opacity = 1; c.el.style.transform = `translate(${c._px.toFixed(1)}px,${(c._py + c._oy).toFixed(1)}px) translate(-50%,-100%)`;
      }
    }
    // crosshairs (LIGHTS OUT): one per crew member, moved by their stick
    function crosshairs(on, cls = '') {
      el.xhs.innerHTML = ''; if (!on) return;
      C.forEach((c, k) => { const d = document.createElement('div'); d.className = 'xh ' + cls; d.style.setProperty('--pc', c.col); d.innerHTML = `<b>${esc(c.seat.name)}</b>`; el.xhs.appendChild(d); c.xh = d; c.hx = innerWidth * (0.25 + 0.5 * (k + 0.5) / n); c.hy = innerHeight * 0.5; });
    }

    // ================= the sets: each built the first time a scene needs it =================
    const sets = {};
    // the next scene's sets are built as this one starts, hidden, and their shaders made on the side while it plays: built at
    // the cut itself, a set's new shaders held the picture up there
    function prep(i) { const m = SCENES[i + 1], N = m && sc[m.id]; if (!N || !N.sets) return; for (const k of N.sets) if (BUILD[k] && !sets[k]) { const g = sets[k] = BUILD[k](); g.visible = false; scene.add(g); ctx.ready(g, scene, camera); } }
    function setsOn(list) {
      for (const k of ['ocean', 'boat', 'cut', 'deep', 'lair']) if (sets[k]) sets[k].visible = list.includes(k);
      for (const k of list) if (BUILD[k] && !sets[k]) { sets[k] = BUILD[k](); scene.add(sets[k]); }
      sky.visible = list.includes('sky'); snow.visible = list.includes('snow'); fishes.visible = list.includes('fish');
      subOut.visible = list.includes('sub'); goose.visible = list.includes('goose'); krak.visible = list.includes('kraken'); TENT.visible = false; TL.length = 0;
    }
    const BUILD = {};

    // ----- the surface: a wavy sea near the camera, a flat one out to the sky -----
    const OCN = 64, OSZ = 130; let ocean = null, oceanFar = null, glint = null; const GL = [];
    const waveH = (x, z, t) => 0.3 * Math.sin(0.32 * x + 1.1 * t) + 0.2 * Math.sin(0.45 * z - 0.8 * t + 0.3 * x) + 0.1 * Math.sin(1.2 * x + 1.5 * z + 2.1 * t);
    BUILD.ocean = () => {
      const g = new THREE.Group(), mat = keep(new THREE.MeshStandardMaterial({ color: 0x1d6a8c, roughness: 0.32, metalness: 0.08, flatShading: true }));
      ocean = new THREE.Mesh(keep(new THREE.PlaneGeometry(OSZ, OSZ, OCN, OCN).rotateX(-PI / 2)), mat); ocean.receiveShadow = true; g.add(ocean);
      oceanFar = new THREE.Mesh(keep(new THREE.RingGeometry(OSZ * 0.49, 1600, 48, 1).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x1d6a8c, roughness: 0.4, metalness: 0.08 }))); oceanFar.position.y = -0.02; g.add(oceanFar);
      const NG = 90, r = rng(5), gl = glint = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.3).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), NG); gl.frustumCulled = false; gl.renderOrder = 1; g.add(gl);
      for (let i = 0; i < NG; i++) { const d = 6 + r() * r() * 120; GL.push({ x: -0.39 * (d + 24) + (r() - 0.5) * (4 + d * 0.13), z: -d, s: 0.9 + d * 0.05, ph: r() * 6 }); }
      return g;
    };
    function stepOcean() {
      if (!ocean || !sets.ocean.visible) return; const p = ocean.geometry.attributes.position, h = OSZ / 2;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = clamp((h - Math.max(Math.abs(x), Math.abs(z))) / 18, 0, 1); p.setY(i, waveH(x, z, T) * k); }
      p.needsUpdate = true;
      GL.forEach((k, i) => { const s = k.s * Math.max(0, Math.sin(T * 1.7 + k.ph)); _o.position.set(k.x, 0.12 + Math.max(0, waveH(k.x, k.z, T)), k.z); _o.rotation.set(0, 0, 0); _o.scale.set(s * 1.6, 1, s * 1.6); _o.updateMatrix(); glint.setMatrixAt(i, _o.matrix); }); glint.instanceMatrix.needsUpdate = true;
    }

    // ----- the RUSTBUCKET from outside, big enough to walk on: deckG is the boat; the crew stand in it on the deck -----
    let deckG = null, lidF = null, lidA = null, propB = null;
    const HATCH = [6.4, -7.2], SAIL = [-2.5, 4.9];     // the two deck hatches and the sail, along the deck
    BUILD.boat = () => {
      const g = new THREE.Group(), body = new THREE.Mesh(keep(subGeo(false)), SKIN); body.scale.setScalar(DSC); body.castShadow = body.receiveShadow = true; g.add(body);
      propB = new THREE.Mesh(keep(propGeo(false)), SKIN); propB.position.set(-9.7 * DSC, 0, 0); propB.scale.setScalar(DSC); g.add(propB);
      const lg = keep(hatchLidGeo()); [lidF, lidA] = HATCH.map(x => { const m = new THREE.Mesh(lg, SKIN); m.scale.setScalar(DSC); m.position.set(x - 0.42 * DSC, DECK + 0.04, 0); m.geometry.translate && 0; m.castShadow = true; g.add(m); return m; });
      // its name on both sides of the sail
      const name = keep(canvasTex(512, 96, (x, w, h) => { x.fillStyle = '#e9e3cf'; x.font = '900 64px Oxanium, Impact, sans-serif'; x.textAlign = 'center'; x.fillText('S.S. RUSTBUCKET', w / 2, 70, w - 16); }));
      for (const sd of [-1, 1]) { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(5.4, 1.0)), keep(new THREE.MeshBasicMaterial({ map: name, transparent: true, depthWrite: false }))); m.position.set(1.2, 5.38, sd * 0.93); if (sd < 0) m.rotation.y = PI; g.add(m); }
      deckG = g; return g;
    };

    // ----- the cutaway: the inside of the RUSTBUCKET, five rooms in a row, the near half of the hull cut away -----
    let water = null, wheels = null, patches = null, holes = null, doors = null, lamps = null, dropM = [], DROPG = [], periscope = null;
    const VALVES = [{ x: -8.5, y: 1.35 }, { x: -5.6, y: 1.35 }, { x: -1.6, y: 1.35 }, { x: 1.6, y: 1.35 }, { x: 7.3, y: 1.35 }]; const VZ = -0.92;
    const WALLZ = -2.08;                               // the back wall, where valves, leaks and holes are (near the deck, the hull curves in)
    const TH0 = PI / 2, THL = PI + 0.5;                  // the part of the hull that is still there: bottom, back, top and a lip over the front
    const hullZ = y => -Math.sqrt(Math.max(0, HR * HR - (y - HY) ** 2)); // the back wall's z at a height
    BUILD.cut = () => {
      const g = new THREE.Group();
      // the hull: painted plates and rivets on the inside, dark steel outside
      const plate = keep(canvasTex(512, 256, (x, w, h) => {
        x.fillStyle = '#8fa39a'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { x.fillStyle = ['#8a9f96', '#93a89f', '#87998f', '#96aaa1'][(i + j) % 4]; x.fillRect(i * 128 + 3, j * 128 + 3, 122, 122); }
        x.fillStyle = '#5c6b64'; for (let i = 0; i <= 4; i++) x.fillRect(i * 128 - 2, 0, 4, h); for (let j = 0; j <= 2; j++) x.fillRect(0, j * 128 - 2, w, 4);
        x.fillStyle = '#4e5c56'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(i * 128 + 10 + k * 21.6, j * 128 + 10, 2.6, 0, 7); x.arc(i * 128 + 10 + k * 21.6, j * 128 + 118, 2.6, 0, 7); x.fill(); }
        x.fillStyle = 'rgba(110,70,40,0.25)'; for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 20, 3 + Math.random() * 6, 0, 0, 7); x.fill(); }
      }, [12, 2]));
      const hullIn = new THREE.Mesh(keep(cyl(HR, HR, XB - XS, 40, true, TH0, THL).rotateZ(-PI / 2)), keep(new THREE.MeshStandardMaterial({ map: plate, roughness: 0.75, side: THREE.BackSide })));
      hullIn.position.set((XS + XB) / 2, HY, 0); hullIn.receiveShadow = true; g.add(hullIn);
      const o = shapes(), HUL = 0x2d4446, RIM = 0xb8362a;
      o.add(cyl(HR + 0.16, HR + 0.16, XB - XS, 40, true, TH0, THL), (x, y, z) => lump(x, y, z) > 1.0 ? 0x7a4422 : HUL, [(XS + XB) / 2, HY, 0], ALONG);
      for (const xe of [XS, XB]) o.add(cyl(HR + 0.16, HR + 0.16, 0.3, 40, false, TH0, THL), 0x5d6b66, [xe, HY, 0], ALONG); // the end caps
      o.add(cone(HR + 0.16, 5, 32, ), HUL, [XS - 2.5, HY, 0], [0, 0, PI / 2]).add(new THREE.SphereGeometry(1, 24, 14, PI / 2, PI), HUL, [XB, HY, 0], [0, 0, 0], [3.6, HR + 0.16, HR + 0.16]);
      const ly = HY + HR * Math.cos(0.5), lz = HR * Math.sin(0.5); // the lip where the hull is cut: a red stripe
      o.add(box(XB - XS + 0.3, 0.12, 0.3), RIM, [(XS + XB) / 2, ly + 0.1, lz + 0.05], [0.5, 0, 0]);
      o.add(box(XB - XS + 0.3, 1.35, 0.14), 0x6a2a22, [(XS + XB) / 2, -0.72, 1.56]).add(box(XB - XS + 0.3, 0.1, 0.18), RIM, [(XS + XB) / 2, -0.06, 1.58]); // the cut face under the deck
      for (let x = XS + 1; x < XB; x += 2.2) o.add(cyl(0.12, 0.12, 1.3, 8), 0x3a2a24, [x, -0.72, 1.62]);
      // more boat round the cut: the ballast tanks and the keel under it, and the sail and its periscope standing on top
      for (let x = XS + 1.7; x < XB; x += 3.4) o.add(box(3.2, 1.25, 0.5), 0x24393c, [x, -2.1, 1.25], [-0.16, 0, 0]).add(box(2.7, 0.1, 0.06), 0x3f5a5c, [x, -1.72, 1.58], [-0.16, 0, 0]).add(cyl(0.2, 0.2, 0.08, 14), 0x0b1618, [x, -2.2, 1.47], [PI / 2 - 0.16, 0, 0]);
      o.add(box(XB - XS + 1, 0.5, 0.9), 0x182a2c, [(XS + XB) / 2, -2.95, 0.8]).add(box(XB - XS + 1.2, 0.12, 1.0), RIM, [(XS + XB) / 2, -3.2, 0.8]);
      o.add(box(6.4, 2.3, 1.5), (x, y, z) => lump(x, y, z) > 1.0 ? 0x7a4422 : HUL, [0.4, 4.9, -0.5]).add(cyl(0.75, 0.75, 2.3, 18), HUL, [3.6, 4.9, -0.5]).add(cyl(0.75, 0.75, 2.3, 18), HUL, [-2.8, 4.9, -0.5]).add(box(7.9, 0.14, 1.7), 0x5d6b66, [0.4, 6.1, -0.5]);
      for (const wx of [-1.4, 0.4, 2.2]) o.add(cyl(0.24, 0.24, 0.1, 16), 0xffe39a, [wx, 5.2, 0.26], [PI / 2, 0, 0]).add(torus(0.26, 0.05, 5, 18), 0xb08a4a, [wx, 5.2, 0.3]);
      // the bulkheads: a back part and a lintel, each with a dark frame round its door
      for (const bx of BULK) {
        o.add(box(0.26, 3.9, HR - 0.62), 0x7d9088, [bx, 1.9, -0.62 - (HR - 0.62) / 2]).add(box(0.26, 1.45, 1.85), 0x7d9088, [bx, 2.68, 0.32]);
        o.add(box(0.34, 0.14, 1.3), 0x3d4a45, [bx, 1.98, 0]).add(box(0.34, 2.0, 0.14), 0x3d4a45, [bx, 1.0, -0.62]).add(box(0.36, 0.1, 0.12), 0xd8c23a, [bx, 2.1, 0.5]);
      }
      // ceiling pipes and cable trays, the whole length
      for (const [y, z, r, col] of [[3.25, -1.2, 0.09, 0xc0392b], [3.1, -1.5, 0.07, 0xe8c547], [3.4, -0.7, 0.12, 0x8a9a94], [2.9, -1.85, 0.06, 0x3a7ad8]]) o.add(cyl(r, r, XB - XS - 0.4, 8), col, [(XS + XB) / 2, y, z], ALONG);
      // --- ENGINE ROOM: two diesels, a flywheel, gauges, a tangle of pipes ---
      for (const ex of [-15.2, -12.2]) {
        o.add(box(2.3, 1.25, 1.1), 0x5b6a3a, [ex, 0.62, -1.35]).add(box(2.4, 0.18, 1.2), 0x3d4726, [ex, 1.3, -1.35]);
        for (let k = 0; k < 4; k++) o.add(cyl(0.16, 0.16, 0.36, 10), 0x77804a, [ex - 0.8 + k * 0.53, 1.55, -1.35]).add(cyl(0.05, 0.05, 1.2, 6), 0x2e2e2e, [ex - 0.8 + k * 0.53, 2.25, -1.55]);
        o.add(cyl(0.55, 0.55, 0.16, 20), 0x2e2e2e, [ex + 1.25, 0.62, -1.1], ALONG);
      }
      for (let k = 0; k < 5; k++) o.add(cyl(0.16, 0.16, 0.06, 14), 0xf4f0e0, [-16 + k * 1.2, 2.3, WALLZ + 0.2], [PI / 2, 0, 0]).add(torus(0.17, 0.03, 4, 14), 0xb08a4a, [-16 + k * 1.2, 2.3, WALLZ + 0.22]).add(box(0.02, 0.12, 0.02), 0xc0392b, [-16 + k * 1.2, 2.33, WALLZ + 0.25], [0, 0, k - 2]);
      // --- BUNKS: three-high racks, blue mattresses, lockers ---
      for (const bxx of [-9.1, -7.3, -5.5]) { for (const by of [0.35, 1.15, 1.95]) o.add(box(1.7, 0.08, 0.8), 0x6e7b76, [bxx, by, -1.55]).add(box(1.6, 0.16, 0.72), 0x3d64a8, [bxx, by + 0.12, -1.55]).add(box(0.4, 0.1, 0.5), 0xf2efe4, [bxx - 0.55, by + 0.25, -1.55]); o.add(box(0.05, 2.3, 0.05), 0x55605c, [bxx - 0.85, 1.15, -1.15]).add(box(0.05, 2.3, 0.05), 0x55605c, [bxx + 0.85, 1.15, -1.15]); }
      o.add(box(0.7, 0.7, 0.04), 0xffd2a8, [-7.3, 2.75, WALLZ + 0.55]).add(box(0.9, 1.9, 0.5), 0x667a8a, [-4.7, 0.95, -1.6]);
      for (let k = 0; k < 5; k++) o.add(box(0.12, 0.2, 0.03), [0xd8282e, 0xffffff, 0x3aa8ff, 0xffd23a, 0x57d26b][k], [-9.6 + k * 0.3, 2.55, -1.15], [0, 0, (k - 2) * 0.1]); // socks on a line
      // --- CONTROL ROOM: the periscope, the chart table, the dive wheels and the sonar ---
      o.add(box(1.4, 0.9, 0.7), 0x7a6a4a, [1.6, 0.45, -1.5]).add(box(1.5, 0.05, 0.8), 0xd8cfa8, [1.6, 0.92, -1.5]);
      o.add(box(1.6, 1.2, 0.55), 0x3a4a46, [-2.6, 1.2, -1.7]).add(box(1.2, 0.7, 0.05), 0x2bff9a, [-2.6, 1.45, -1.41]).add(box(1.6, 0.12, 0.7), 0x2a3633, [-2.6, 0.6, -1.6]);
      for (let k = -2; k <= 2; k++) o.add(ball(0.05, 6, 4), [0xff3b30, 0xffd23a, 0x2bff9a][(k + 2) % 3], [-2.6 + k * 0.25, 0.75, -1.3]);
      for (let y = 0.3; y < 3.6; y += 0.32) o.add(box(0.5, 0.05, 0.05), 0x9aa2a5, [0.5, y, -1.0]); o.add(box(0.05, 3.6, 0.05), 0x9aa2a5, [0.25, 1.8, -1.0]).add(box(0.05, 3.6, 0.05), 0x9aa2a5, [0.75, 1.8, -1.0]); // the ladder up to the sail
      // --- GALLEY: a stove, a table and benches, a fridge, shelves of cans, a rail of pans ---
      o.add(box(1.4, 0.95, 0.7), 0xd8d8d0, [4.2, 0.48, -1.6]).add(box(1.4, 0.05, 0.7), 0x2a2a2a, [4.2, 0.97, -1.6]).add(box(0.9, 1.9, 0.7), 0xeceae2, [8.1, 0.95, -1.6]);
      o.add(box(2.0, 0.08, 0.7), 0xa8743a, [5.95, 0.75, -1.55]).add(box(0.08, 0.75, 0.08), 0x6a4a2a, [5.15, 0.37, -1.55]).add(box(0.08, 0.75, 0.08), 0x6a4a2a, [6.75, 0.37, -1.55]).add(box(1.8, 0.08, 0.26), 0x8a5a2a, [5.95, 0.45, -1.0]);
      o.add(box(2.4, 0.05, 0.35), 0x6a4a2a, [6.2, 2.05, -1.95]); for (let k = 0; k < 8; k++) o.add(cyl(0.07, 0.07, 0.18, 8), [0xd8282e, 0x3aa8ff, 0xffd23a, 0x57d26b][k % 4], [5.2 + k * 0.29, 2.17, -1.95]);
      o.add(cyl(0.03, 0.03, 4.5, 6), 0x9aa2a5, [5.6, 2.85, -0.9], ALONG);
      // --- TORPEDO ROOM: racks of fish, the tube doors in the bow cap, a loading tray ---
      for (const ty of [0.5, 1.15, 1.8]) for (const tz of [-1.55, -0.95]) o.add(cyl(0.26, 0.26, 4.2, 14), 0x5d6a6e, [12.3, ty, tz], ALONG).add(cone(0.26, 0.5, 14), 0xc0392b, [14.65, ty, tz], [0, 0, -PI / 2]);
      for (const [ty, tz] of [[0.9, -1.1], [0.9, 0.2], [2.0, -1.1], [2.0, 0.2]]) o.add(cyl(0.42, 0.42, 0.1, 20), 0xb08a4a, [16.8, ty, tz], ALONG).add(cyl(0.3, 0.3, 0.12, 20), 0x5d6a6e, [16.8, ty, tz], ALONG);
      o.add(box(4.0, 0.12, 0.7), 0x3d4a45, [13, 0.35, 0.5]);
      for (const v of VALVES) o.add(cyl(0.08, 0.08, v.y, 8), 0x8a1f16, [v.x, v.y / 2, -1.05]).add(cyl(0.06, 0.06, 0.9, 8), 0x8a1f16, [v.x, 0.25, -1.5], [PI / 2, 0, 0]).add(box(0.3, 0.06, 0.3), 0x3d4a45, [v.x, 0.03, -1.05]);
      const props = o.mesh(SKIN, true); g.add(props);
      // the floor: steel grating
      const grate = keep(canvasTex(128, 128, (x, w) => { x.fillStyle = '#5a6463'; x.fillRect(0, 0, w, w); x.strokeStyle = '#3f4847'; x.lineWidth = 6; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, w); x.stroke(); x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); } x.fillStyle = '#6e7978'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) x.fillRect(i * 32 + 6, j * 32 + 6, 4, 4); }, [34, 4]));
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(XB - XS, 3.8).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ map: grate, roughness: 0.8 }))); floor.position.set((XS + XB) / 2, 0, -0.35); floor.receiveShadow = true; g.add(floor);
      // ceiling lamps: their bulbs are one unlit mesh, so a flicker or a red alarm is one colour change
      { const q = shapes(); for (let x = XS + 1.6; x < XB - 1; x += 3.1) q.add(ball(0.13, 10, 8), 0xffffff, [x, 3.45, -0.7]).add(ball(0.08, 8, 6), 0xffffff, [x, 2.4, WALLZ + 0.35]); lamps = new THREE.Mesh(q.geo(), keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xfff2c8 }))); g.add(lamps); }
      // the valve wheels on the back wall (they spin when somebody blows the tanks)
      { const q = shapes(); q.add(torus(0.38, 0.05, 6, 22), 0xc0392b).add(cyl(0.08, 0.08, 0.14, 10), 0x8a1f16, [0, 0, 0], [PI / 2, 0, 0]); for (let k = 0; k < 3; k++) q.add(box(0.74, 0.05, 0.05), 0xc0392b, [0, 0, 0], [0, 0, k * PI / 3]);
        wheels = new THREE.InstancedMesh(q.geo(), ISKIN, VALVES.length); wheels.castShadow = true; VALVES.forEach((v, i) => { _o.position.set(v.x, v.y, VZ); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); wheels.setMatrixAt(i, _o.matrix); }); g.add(wheels); own.push(wheels.geometry); }
      // water standing in each room: a see-through box whose height is the room's water level
      water = new THREE.InstancedMesh(keep(box(1, 1, 1).translate(0, 0.5, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x3fb4e8, emissive: 0x0c4a6a, transparent: true, opacity: 0.62, roughness: 0.15, depthWrite: false })), ROOMS.length + 1);
      water.renderOrder = 3; water.frustumCulled = false; water.count = 0; g.add(water);
      // patches welded over leaks, holes the tentacles punch, the hatch doors in the bulkheads
      patches = new THREE.InstancedMesh(keep(box(0.62, 0.62, 0.07)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.3 })), 30); patches.count = 0; patches.frustumCulled = false; g.add(patches);
      { const hg = new THREE.CircleGeometry(0.85, 12), p = hg.attributes.position; for (let i = 1; i < p.count; i++) { const k = 0.75 + ((i * 7919) % 13) / 26; p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k); } holes = new THREE.InstancedMesh(keep(hg), keep(new THREE.MeshBasicMaterial({ color: 0x02070a })), 8); holes.count = 0; holes.frustumCulled = false; g.add(holes); }
      { const q = shapes(); q.add(box(0.1, 1.9, 1.1), 0x6f8079, [0, 0.95, 0.55]).add(torus(0.22, 0.03, 4, 14), 0xd8c23a, [0.07, 1.0, 0.55], [0, PI / 2, 0]).add(box(0.12, 0.08, 1.1), 0x3d4a45, [0, 1.9, 0.55]);
        doors = new THREE.InstancedMesh(q.geo(), ISKIN, BULK.length); doors.castShadow = true; own.push(doors.geometry); g.add(doors); }
      // things that fall off the galley shelves in SILENT RUNNING: a frying pan, a wrench, a mug, a bowling ball
      { const pan = shapes(); pan.add(cyl(0.24, 0.2, 0.06, 16), 0x2a2a2a).add(box(0.38, 0.04, 0.06), 0x5a3a20, [0.4, 0.02, 0]); DROPG.push(keep(pan.geo()));
        const wr = shapes(); wr.add(box(0.5, 0.05, 0.08), 0x9aa2a5).add(torus(0.08, 0.03, 4, 10, PI * 1.5), 0x9aa2a5, [0.28, 0, 0], [PI / 2, 0, 0]); DROPG.push(keep(wr.geo()));
        const mug = shapes(); mug.add(cyl(0.1, 0.09, 0.2, 12), 0xffffff).add(torus(0.06, 0.02, 4, 8), 0xffffff, [0.11, 0, 0]).add(cyl(0.085, 0.085, 0.01, 12), 0x5a3a20, [0, 0.09, 0]); DROPG.push(keep(mug.geo()));
        const bb = shapes(); bb.add(ball(0.2, 14, 10), 0x2a3aa8).add(ball(0.03, 6, 4), 0x111111, [0.08, 0.13, 0.1]); DROPG.push(keep(bb.geo()));
        dropM = [0, 1, 2].map(() => { const m = new THREE.Mesh(DROPG[0], SKIN); m.castShadow = true; m.visible = false; g.add(m); return m; }); }
      // the periscope column: its own mesh, so it can go up and down
      { const q = shapes(); q.add(cyl(0.13, 0.13, 3.8, 12), 0x9aa2a5, [0, 1.9, 0]).add(box(0.5, 0.35, 0.3), 0x5d6a6e, [0, 1.5, 0.12]).add(box(0.7, 0.06, 0.06), 0x2a2a2a, [0, 1.35, 0.2]); periscope = q.mesh(SKIN, true); periscope.position.set(-0.6, 0, -0.35); g.add(periscope); }
      // the sea behind the boat: a gradient wall with light from the surface, far behind
      { const bgG = new THREE.PlaneGeometry(160, 60, 1, 12), p = bgG.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(0x1c86a8), b = new THREE.Color(0x03202e), c = new THREE.Color();
        for (let i = 0; i < p.count; i++) { c.copy(b).lerp(a, clamp((p.getY(i) + 30) / 60, 0, 1) ** 1.6); col.set([c.r, c.g, c.b], i * 3); } bgG.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const m = new THREE.Mesh(keep(bgG), keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }))); m.position.set(0, 8, -26); m.renderOrder = -2; g.add(m); }
      // sea mounts far behind, two rows, and light falling from the surface
      { const q = shapes(), r = rng(12); for (const [z, y, c, k] of [[-25, -13, 0x0d4458, 1.25], [-20, -13, 0x082f40, 1]]) for (let x = -44; x < 44; x += 5 + r() * 3) { const h = (6 + r() * 7) * k; q.add(cone(4 + r() * 4, h, 6), c, [x, y + h / 2, z], [0, r() * 6, 0], [1, 1, 0.15]); }
        const m = new THREE.Mesh(q.geo(), keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); own.push(m.geometry); g.add(m);
        const ray = keep(canvasTex(64, 128, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const gx = x.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.5, '#000'); gx.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gx; x.fillRect(0, 0, w, h); }));
        const rg = []; for (let i = 0; i < 9; i++) rg.push(new THREE.PlaneGeometry(2 + (i * 37 % 5), 26).rotateZ(0.32 - (i % 3) * 0.05).translate(-26 + i * 7, 9, -18 + (i % 2)));
        const rays = new THREE.Mesh(keep(mergeGeometries(rg, false)), keep(new THREE.MeshBasicMaterial({ map: ray, color: 0x7fd8ff, transparent: true, opacity: 0.16, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))); rg.forEach(x => x.dispose()); rays.renderOrder = -1; g.add(rays); }
      return g;
    };
    // the water in each room: lv[i] is how deep it is in room i (the flood front can cut the last room short)
    const LV = ROOMS.map(() => 0); let floodX = null;
    function paintWater() {
      if (!water) return; let k = 0;
      ROOMS.forEach((r, i) => { const h = LV[i]; if (h < 0.02) return; let x0 = r.x0 + 0.1, x1 = r.x1 - 0.1; if (floodX != null) x1 = Math.min(x1, floodX); if (x1 <= x0) return; const top = Math.min(HY + HR - 0.3, h), w = Math.sqrt(Math.max(0.3, HR * HR - (top - HY) ** 2));
        _o.position.set((x0 + x1) / 2, 0, (1.45 - w) / 2); _o.rotation.set(0, 0, 0); _o.scale.set(x1 - x0, top, 1.45 + w); _o.updateMatrix(); water.setMatrixAt(k++, _o.matrix); });
      water.count = k; water.instanceMatrix.needsUpdate = true;
    }
    const lvAt = x => LV[roomOf(x)] || 0;
    // the bulkhead doors: open (swung against the bulkhead) or shut, and anything in between
    const DOOR = BULK.map(() => ({ k: 0, w: 0 })); // k: 0 open, 1 shut (what stops a walker); w: how far it has swung on screen
    function paintDoors(dt) {
      if (!doors) return; BULK.forEach((bx, i) => { const d = DOOR[i]; d.w = ease(d.w, d.k, 14, dt); _o.position.set(bx, 0, -0.6); _o.rotation.set(0, (1 - d.w) * -PI / 2 * 0.92, 0); _o.scale.setScalar(1); _o.updateMatrix(); doors.setMatrixAt(i, _o.matrix); });
      doors.instanceMatrix.needsUpdate = true;
    }
    // the lamps: their colour, a flicker, the red alarm
    let lampCol = new THREE.Color(0xfff2c8), lampFlick = 0;
    function stepLamps(dt) {
      if (!lamps) return; lampFlick = Math.max(0, lampFlick - dt);
      const on = lampFlick > 0 ? (Math.sin(T * 60) > 0.2 ? 0.25 : 1) : 1; lamps.material.color.copy(lampCol).multiplyScalar(on);
    }
    const PATCH = []; // { x, y, z, col }
    function paintPatches() { if (!patches) return; PATCH.forEach((p, i) => { _o.position.set(p.x, p.y, p.z); _o.rotation.set(0, 0, p.r || 0); _o.scale.setScalar(p.s || 1); _o.updateMatrix(); patches.setMatrixAt(i, _o.matrix); patches.setColorAt(i, _c.set(p.col)); }); patches.count = PATCH.length; patches.instanceMatrix.needsUpdate = true; if (patches.instanceColor) patches.instanceColor.needsUpdate = true; }

    // ----- the deep: a canyon floor, rocks, kelp and light from far above. Everything here can scroll toward the camera -----
    let floorD = null, rocks = null, kelp = null, RK = [], KP = [], shafts = [];
    const FLOORY = -9, WRAP = 200;
    BUILD.deep = () => {
      const g = new THREE.Group();
      const fg = new THREE.PlaneGeometry(260, WRAP * 2, 70, 120).rotateX(-PI / 2), p = fg.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), A = new THREE.Color(0x5f7f7a), B = new THREE.Color(0x3a5654), D = new THREE.Color(0x8aa39a);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), w = (2 * PI) / 50, side = clamp((Math.abs(x) - 9) / 20, 0, 1), h = Math.sin(x * 0.21 + Math.sin(z * w) * 2) * 0.6 + Math.sin(z * w * 2 + x * 0.1) * 0.5 + side * side * 9 + Math.sin(z * w * 3) * side * 3;
        p.setY(i, h); c.copy(B).lerp(A, clamp(0.5 + Math.sin(x * 0.7 + z * w * 4) * 0.5, 0, 1)).lerp(D, clamp((h - 1) / 6, 0, 0.6)); col.set([c.r, c.g, c.b], i * 3); }
      fg.setAttribute('color', new THREE.BufferAttribute(col, 3)); fg.computeVertexNormals();
      floorD = new THREE.Mesh(keep(fg), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }))); floorD.position.y = FLOORY; floorD.receiveShadow = true; g.add(floorD);
      const NR = 70; rocks = new THREE.InstancedMesh(keep(new THREE.DodecahedronGeometry(1, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x4f6260, roughness: 0.9, flatShading: true })), NR); rocks.castShadow = true; rocks.receiveShadow = true;
      const r = rng(31); for (let i = 0; i < NR; i++) { const sd = r() < 0.5 ? -1 : 1, x = sd * (8 + r() * 26), s = 1 + r() * (Math.abs(x) > 16 ? 5 : 2.2); RK.push({ x, y: FLOORY + s * 0.3 + Math.max(0, Math.abs(x) - 12) * 0.35, z: -WRAP * 0.75 + r() * WRAP, s, ry: r() * 6, sy: 0.6 + r() * 0.6 }); }
      g.add(rocks);
      const NK = 46, kg = cone(0.22, 1, 5).translate(0, 0.5, 0); kelp = new THREE.InstancedMesh(keep(kg), keep(new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.8, flatShading: true })), NK);
      for (let i = 0; i < NK; i++) { const sd = r() < 0.5 ? -1 : 1; KP.push({ x: sd * (5 + r() * 16), z: -WRAP * 0.75 + r() * WRAP, h: 3 + r() * 6, ph: r() * 6 }); } g.add(kelp);
      // light shafts from the surface: long soft additive planes that lean
      const shM = keep(new THREE.MeshBasicMaterial({ map: keep(canvasTex(64, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; const gx = x.createLinearGradient(0, 0, w, 0); x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.5, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gx; x.fillRect(0, 0, w, h); })), color: 0x9fe8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(4 + i, 40)), shM); m.position.set(-16 + i * 8, 8, -30 - i * 6); m.rotation.set(0, 0, 0.35); g.add(m); shafts.push(m); }
      paintDeep(0); return g;
    };
    let deepZ = 0; // how far the floor has scrolled toward the camera
    function paintDeep(dz) {
      if (!floorD) return; deepZ += dz; floorD.position.z = ((deepZ % 50) + 50) % 50;
      RK.forEach((k, i) => { let z = k.z + deepZ; z = ((z + WRAP * 0.75) % WRAP + WRAP) % WRAP - WRAP * 0.75; _o.position.set(k.x, k.y, z); _o.rotation.set(k.ry * 0.3, k.ry, 0); _o.scale.set(k.s, k.s * k.sy, k.s); _o.updateMatrix(); rocks.setMatrixAt(i, _o.matrix); });
      rocks.instanceMatrix.needsUpdate = true;
      KP.forEach((k, i) => { let z = k.z + deepZ; z = ((z + WRAP * 0.75) % WRAP + WRAP) % WRAP - WRAP * 0.75; _o.position.set(k.x, FLOORY + 0.5, z); _o.rotation.set(Math.sin(T * 1.1 + k.ph) * 0.18, 0, Math.cos(T * 0.9 + k.ph) * 0.18); _o.scale.set(1, k.h, 1); _o.updateMatrix(); kelp.setMatrixAt(i, _o.matrix); });
      kelp.instanceMatrix.needsUpdate = true;
    }
    // ----- the kraken's lair: a cave of glowing anemones and coral (on top of the deep) -----
    let glowers = null; const GW = [];
    BUILD.lair = () => {
      const g = new THREE.Group(), r = rng(77);
      const arch = shapes(); for (let i = 0; i < 26; i++) { const a = -0.2 + (i / 25) * (PI + 0.4), rad = 26 + r() * 6, s = 4 + r() * 5; arch.add(new THREE.DodecahedronGeometry(s, 0), r() < 0.5 ? 0x2a2440 : 0x3a2c50, [Math.cos(a) * rad, Math.sin(a) * rad * 0.7 - 6, -44 + (r() - 0.5) * 10], [r() * 3, r() * 3, 0]); }
      for (let i = 0; i < 18; i++) { const sd = r() < 0.5 ? -1 : 1; arch.add(new THREE.DodecahedronGeometry(2 + r() * 4, 0), 0x2f2846, [sd * (12 + r() * 18), FLOORY + 1 + r() * 3, -10 - r() * 40], [r() * 3, r() * 3, 0]); }
      const am = arch.mesh(keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })), false); g.add(am);
      const NG = 90; glowers = new THREE.InstancedMesh(keep(ball(1, 8, 6)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NG);
      for (let i = 0; i < NG; i++) { const sd = r() < 0.5 ? -1 : 1, x = sd * (6 + r() * 24), z = -6 - r() * 46, y = FLOORY + 0.4 + Math.max(0, Math.abs(x) - 10) * 0.5 + r() * 2; GW.push({ x, y, z, s: 0.15 + r() * 0.45, ph: r() * 6, col: [0x3ff0ff, 0xff4ad8, 0x7a5cff, 0x6bff8a][(r() * 4) | 0] }); glowers.setColorAt(i, _c.set(GW[i].col)); }
      g.add(glowers); return g;
    };
    function paintLair() { if (!glowers || !sets.lair.visible) return; GW.forEach((k, i) => { const s = k.s * (0.8 + 0.25 * Math.sin(T * 2 + k.ph)); _o.position.set(k.x, k.y, k.z); _o.rotation.set(0, 0, 0); _o.scale.set(s, s * 1.4, s); _o.updateMatrix(); glowers.setMatrixAt(i, _o.matrix); }); glowers.instanceMatrix.needsUpdate = true; }

    // ================= the boats and the beast (always there, switched on by the scenes that need them) =================
    const subOut = new THREE.Group(), goose = new THREE.Group();
    { const m = new THREE.Mesh(keep(subGeo(false)), SKIN); m.castShadow = true; m.receiveShadow = true; subOut.add(m); const pr = new THREE.Mesh(keep(propGeo(false)), SKIN); pr.position.x = -9.7; subOut.add(pr); subOut.userData.prop = pr;
      const lamp = new THREE.Mesh(keep(cone(2.6, 14, 18, true).translate(0, -7, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); lamp.rotation.z = PI / 2; lamp.position.x = 8; subOut.add(lamp); subOut.userData.beam = lamp;
      subOut.visible = false; scene.add(subOut); }
    { const m = new THREE.Mesh(keep(subGeo(true)), SKIN); m.castShadow = true; goose.add(m); const pr = new THREE.Mesh(keep(propGeo(true)), SKIN); pr.position.x = -9.7; goose.add(pr); goose.userData.prop = pr;
      const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 18, 12, 0, PI * 2, 0, PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2, depthWrite: false }))); dome.position.set(1.6, 1.0, 0); dome.scale.set(1.5, 1.4, 1.0); goose.add(dome);
      goose.visible = false; scene.add(goose); }
    // the kraken: a mantle, two eyes that glow, a mouth that glows when it opens, and arms (the tentacles below)
    const krak = new THREE.Group(), kMantle = new THREE.Mesh(keep(mantleGeo()), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0x7a2450, emissiveIntensity: 0.55 }))), kEyes = new THREE.Mesh(keep(eyesGeo()), keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff })));
    const kMaw = new THREE.Mesh(keep(ball(0.5, 16, 12)), keep(new THREE.MeshBasicMaterial({ color: 0xff6a2b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    kMantle.castShadow = true; kMaw.position.set(0, -0.5, 0.9); krak.add(kMantle, kEyes, kMaw); krak.visible = false; scene.add(krak);
    // tentacles: every arm on screen is a chain of balls in ONE instanced mesh (unlit, so they can glow in a flashlight)
    const NTS = 22, TCAP = 12 * NTS, TENT = new THREE.InstancedMesh(keep(segGeo()), keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff })), TCAP);
    TENT.frustumCulled = false; TENT.count = 0; TENT.visible = false; scene.add(TENT);
    const TL = []; // the arms to draw this frame: { b: base, c: bend, t: tip (Vector3s), r0, r1, wave, w (wave direction), ph, col, lit }
    const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3(), _tc = new THREE.Color();
    function arm(o) { TL.push(Object.assign({ r0: 0.4, r1: 0.06, wave: 0.3, w: V(0, 1, 0), ph: 0, col: 0xb23a5a, lit: 1, n: NTS, k: 1 }, o)); }
    // a point along an arm: a bent curve from base to tip, with a wave running down it (u from 0 at the base to 1 at the tip)
    function armAt(a, u, out) {
      const q = 1 - u; out.set(q * q * a.b.x + 2 * q * u * a.c.x + u * u * a.t.x, q * q * a.b.y + 2 * q * u * a.c.y + u * u * a.t.y, q * q * a.b.z + 2 * q * u * a.c.z + u * u * a.t.z);
      const wv = Math.sin(u * 6 - T * 3 + a.ph) * a.wave * u; return out.addScaledVector(a.w, wv);
    }
    function drawArms() {
      let k = 0;
      for (const a of TL) {
        const m = Math.min(a.n, NTS), len = a.k; // k: how much of the arm is out (0..1): it grows from the base
        for (let i = 0; i < m && k < TCAP; i++) {
          const f = i / (m - 1), u = f * len; armAt(a, u, _a); const r = lerp(a.r0, a.r1, f);
          _o.position.copy(_a); _o.rotation.set(0, 0, 0); _o.scale.setScalar(r); _o.updateMatrix(); TENT.setMatrixAt(k, _o.matrix);
          const lit = a.litAt ? a.litAt(_a) : a.lit;
          _tc.set(a.col).multiplyScalar(lit * (i === m - 1 && a.tipGlow ? 1.8 : 1)); TENT.setColorAt(k, _tc); k++;
        }
      }
      TENT.count = k; TENT.visible = k > 0; TENT.instanceMatrix.needsUpdate = true; if (TENT.instanceColor) TENT.instanceColor.needsUpdate = true;
    }
    // a school of little fish that swims past now and then (one draw call)
    const NF = 36, fishes = new THREE.InstancedMesh(keep(cone(0.12, 0.45, 5).rotateZ(-PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xbfd8e0, roughness: 0.4, metalness: 0.4 })), NF); fishes.visible = false; fishes.frustumCulled = false; scene.add(fishes);
    const school = { x: -60, y: 5, z: -8, v: 3.2, dir: 1 };
    function stepFish(dt) {
      if (!fishes.visible) return; school.x += school.v * school.dir * dt; if (Math.abs(school.x) > 70) { school.dir *= -1; school.y = 3 + Math.random() * 4; }
      for (let i = 0; i < NF; i++) { const a = i * 2.39996, r = 0.4 + (i % 7) * 0.22; _o.position.set(school.x + Math.cos(a + T * 0.8) * r * 1.6, school.y + Math.sin(a * 1.7 + T) * r * 0.6, school.z + Math.sin(a + T * 0.8) * r); _o.rotation.set(0, school.dir > 0 ? 0 : PI, Math.sin(T * 9 + i) * 0.15); _o.scale.setScalar(0.8 + (i % 3) * 0.15); _o.updateMatrix(); fishes.setMatrixAt(i, _o.matrix); }
      fishes.instanceMatrix.needsUpdate = true;
    }
    const skip = makeSkipper(); skip.root.visible = false; scene.add(skip.root);

    // ================= the scenes =================
    const sc = {}; let si = -1, S = null, st = 0, T = 0, ending = -1, cutT = 0;
    // a phone gets a new screen only when what it should show has changed (so a scene may ask every frame)
    function pad(c) { if (!S || !S.pad) return; const ui = S.pad(c); if (!ui) return; const k = JSON.stringify(ui); if (c._ui === k) return; c._ui = k; ctx.screen(c.seat, ui); }
    const padAll = () => C.forEach(pad);
    function status(c, msg) { if (c._st !== msg) { c._st = msg; ctx.status(c.seat, { msg }); } }
    function home(c) { if (c.ch.root.parent !== scene) scene.add(c.ch.root); }
    function go(i) {
      if (S && S.exit) S.exit();
      if (i >= SCENES.length) { finish(); return; }
      CAM.shake = 0; CAM.sway = 0; CAM.wroll = 0; CAM.wfov = 42; CAM.rate = 3; fxDrift.set(0, 0, 0); fxFloor = 0; floodX = null; lampCol.set(0xfff2c8); lampFlick = 0;
      tagsOn = true; ringsOn = false; crosshairs(false); tubes(false); meter(null); gauge(null); hpBar(null); sonar(null); el.ret.classList.remove('on'); el.ink.style.opacity = 0; skip.root.visible = false; scene.add(skip.root); TL.length = 0;
      si = i; const m = SCENES[i]; S = sc[m.id]; S.m = m; S.len = m.len * LEN; S.over = 0; st = 0; ending = -1; due.length = 0;
      for (const c of C) { home(c); c.stun = 0; c.inv = 0; c.k = {}; c.y = 0; c.vx = c.vy = c.vz = 0; c.st = ''; c.ch.st.squash = 0; c.ch.root.scale.setScalar(1); c.ch.root.rotation.set(0, 0, 0); c.ch.root.visible = true; c.ch.body.rotation.set(0, 0, 0); c.ch.st.spin = 0; c.lab = ''; c.labT = 0; c.ch.hold(null); c._ui = null; }
      setsOn(S.sets); S.enter(); for (const d of DOOR) d.w = d.k; prep(i); snap(); if (!S.noPush) { const back = _p.copy(CAM.p).sub(CAM.t); CAM.p.addScaledVector(back, 0.2); CAM.p.y += 0.5; }
      card(m); flash(0.45, '#bff'); whoosh(0.18, 700, 0.4); if (i > 0) snd('sb-sting', 'ding', 0.5); cutT = T + 0.5; blub(0.12);
      for (const c of C) { pad(c); status(c, m.obj.split('. ')[0]); }
      hud.className = 'hud-sub cut sc-' + m.id;
      const b = BRIEF[m.id]; if (b) ctx.brief({ title: m.name, text: b[0], each: () => ({ title: m.name, body: b[0] + '\n\n' + b[1] }) });
    }
    const wrap = (delay = 1.2) => { if (ending < 0) ending = st + delay; };
    // something this scene does a moment later, on the movie's own clock: a paused TV pauses it, and a cut drops it
    const due = []; const later = (secs, fn) => due.push({ t: st + secs, fn });
    // how many crew are really playing (a phone lying on the sofa is not): what a scene asks of "enough of us" counts these
    const hands = () => Math.max(1, C.filter(c => awake(c) || T - c.actT < 25).length);
    function stepScene(dt) {
      st += dt; for (let i = due.length - 1; i >= 0; i--) if (st >= due[i].t) due.splice(i, 1)[0].fn(); S.step(dt); if (S === sc[SCENES[si].id]) padAll(); // a button that changes with where you stand reaches the phone (pad() sends only changes)
      if (ending < 0 && st >= S.len && !S.over) { S.over = 1; const r = S.timeUp ? S.timeUp() : wrap(0.3); if (ending < 0 && r !== 'wait') wrap(2.5); }
      if (ending >= 0 && st >= ending) go(si + 1);
    }

    // ---------- walking inside the boat: the stick moves you on the deck plates; water slows you; doors squeeze you ----------
    const OBST = [{ x: -0.6, z: -0.35, r: 0.42 }]; // the periscope
    function walk(c, dt, { max = 4.6, curve = 1, x0 = XS + 0.7, x1 = XB - 0.7, still = false } = {}) {
      if (c.stun > 0) c.stun -= dt;
      const I = c.stun > 0 || still ? ZERO : c.I, m = Math.min(1, Math.hypot(I.x, I.y));
      const deep = lvAt(c.x), sp = max * (curve === 1 ? 1 : Math.pow(m, curve - 1)) * (1 - clamp(deep / 2.4, 0, 0.6));
      c.vx = ease(c.vx, I.x * sp, 10, dt); c.vz = ease(c.vz, -I.y * sp, 10, dt);
      let nx = c.x + c.vx * dt, nz = c.z + c.vz * dt;
      BULK.forEach((bx, i) => { if (DOOR[i].k > 0.5) { if (c.x <= bx && nx > bx - 0.3) nx = bx - 0.3; if (c.x > bx && nx < bx + 0.3) nx = bx + 0.3; } });
      nx = clamp(nx, x0, x1);
      let f = 0; for (const bx of BULK) f = Math.max(f, clamp(1 - (Math.abs(nx - bx) - 0.25) / 0.5, 0, 1));
      nz = clamp(nz, lerp(ZB, -0.45, f), ZF);
      for (const o of OBST) { const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz); if (d < o.r) { nx = o.x + dx / (d || 1) * o.r; nz = o.z + dz / (d || 1) * o.r; } }
      c.x = nx; c.z = nz; c.spd = Math.hypot(c.vx, c.vz); if (c.spd > 0.3) c.face = Math.atan2(c.vx, c.vz);
    }
    function pose(c, move) {
      const r = c.ch.root; r.position.set(c.x, c.y, c.z); r.rotation.set(0, c.face, 0); const ch = c.ch, deep = lvAt(c.x);
      ch.st.move = move ?? (c.stun > 0 ? 'panic' : deep > 1.25 ? 'swing' : c.spd > 0.4 ? 'run' : 'stand'); ch.st.rate = 5 + c.spd * 1.8;
    }
    function bump() { // the crew keep apart
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const p = C[a], q = C[b]; if (!live(p) || !live(q) || p.st === 'held' || q.st === 'held') continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 0.001 && d < 0.55) { const k = (0.55 - d) / 2; p.x -= dx / d * k; p.z -= dz / d * k; q.x += dx / d * k; q.z += dz / d * k; } }
    }
    // the cutaway camera: wide enough for everyone in xs, never wider than the boat
    function cutCam(xs, { y = 1.35, pad = 1.7, minW = 9, rate = 2.4 } = {}) {
      let a = 1e9, b = -1e9; for (const x of xs) { a = Math.min(a, x); b = Math.max(b, x); } if (a > b) { a = -5; b = 5; }
      const w = Math.min(XB - XS + 3, Math.max(minW, b - a + pad * 2)), asp = innerWidth / innerHeight, tf = Math.tan(CAM.wfov * PI / 360);
      const cx = clamp((a + b) / 2, XS - 1.5 + w / 2, XB + 1.5 - w / 2), d = clamp(Math.max((w / 2) / (tf * asp), 2.9 / tf), 8, 34);
      aim(V(cx, y + 1.0 + d * 0.13, d - 0.3), V(cx, y + 0.1, -0.4), rate);
    }
    const crewXs = () => C.filter(c => live(c) && c.ch.root.visible).map(c => c.x);
    // Where the inside scenes play: the bunks, the control room and the galley, with the engine and torpedo rooms shut off
    // behind their doors. With the whole boat in the picture it was a strip a sixth of the screen high and the crew were ants.
    const ST0 = BULK[0] + 0.9, ST1 = BULK[3] - 0.9, stage = () => { DOOR.forEach((d, i) => { d.k = i === 0 || i === BULK.length - 1 ? 1 : 0; }); };
    // spread the crew along the boat between x0 and x1
    function lineUp(x0, x1) { C.forEach((c, k) => { c.x = lerp(x0, x1, n > 1 ? k / (n - 1) : 0.5) + (rnd() - 0.5) * 0.3; c.z = -0.2 + (k % 3) * 0.45; c.face = 0; c.st = 'walk'; c.y = 0; }); }

    // ---------- 1. DIVE! DIVE!: the crew is loafing on the deck. Then the klaxon. Two hatches, one at a time, and the sea comes up the deck ----------
    const CHORES = ['sit', 'dance', 'drink', 'cheer', 'stand', 'sit', 'dance'];
    const dW = (x, y, z) => deckG.localToWorld(_p.set(x, y, z));
    sc.dive = {
      sets: ['sky', 'ocean', 'boat'],
      enter() {
        mood('sky'); deckG.position.set(0, -0.9, 0); deckG.rotation.set(0, 0, 0); S.cy = -0.9; S.pitch = 0; S.al = false; S.alT = test ? 1.0 : 3.2; S.diveT = S.alT + (test ? 0.8 : 1.4); S.q = [0, 0]; S.inN = 0; S.shut = false; S.waveT = 3; S.wave = null; S.lid = 0;
        const SP = [-9.4, 7.4, -7.6, 6.0, -5.8, -3.8, 7.9]; // where each one is loafing: four aft of the sail, three forward
        C.forEach((c, k) => { deckG.add(c.ch.root); c.x = SP[k % SP.length] + (rnd() - 0.5) * 0.4; c.z = (rnd() - 0.5) * 1.0; c.y = DECK; c.face = rnd() * PI * 2; c.st = 'deck'; c.k.chore = CHORES[k % CHORES.length]; });
        deckG.add(skip.root); skip.root.visible = true; skip.root.position.set(1.4, 2.98 * DSC + 0.02, 0); skip.root.rotation.set(0, 0.3, 0); skip.root.scale.setScalar(1);
        [lidF, lidA].forEach(m => m.parent && (m.rotation.z = 0));
        lightAt(0, 2, 0, 18, 90, [-10, 20, 14]); aim(V(-1, 7.5, 26), V(-0.5, 2.2, 0), 2); CAM.wfov = 38;
        say('THE SKIPPER', 'Lovely day for a test dive. Nobody touch anything.', 2.8);
      },
      pad(c) {
        if (c.st === 'in' || c.st === 'drop') return { kind: 'wait', title: 'BELOW DECKS', body: 'You are in. Watch the big screen.' };
        const near = S.al && HATCH.some(h => Math.abs(c.x - h) < 1.2);
        return { kind: 'stick', hint: S.al ? 'Run to a hatch' : 'Walk around. Wait for the alarm', buttons: [S.al ? (near ? { label: 'DIVE IN!', sub: 'one at a time' } : { label: 'HATCH', sub: 'run to a hatch first' }) : { label: 'WAIT', sub: 'nothing yet' }] };
      },
      bot(c) {
        if (!S.al || c.st === 'in' || c.st === 'drop') return ZERO;
        const h = Math.abs(c.x - HATCH[0]) < Math.abs(c.x - HATCH[1]) ? HATCH[0] : HATCH[1], d = Math.abs(c.x - h);
        const s = toward(c, h, 0);
        return { x: s.x, y: s.y, down: false, pressed: d < 0.9 && S.q[HATCH.indexOf(h)] <= 0 && Math.random() < 0.3 };
      },
      step(dt) {
        if (!S.al && st >= S.alT) { S.al = true; awooga(); big('DIVE! DIVE!', 'GET DOWN A HATCH', 1.6, 'bad'); say('THE SKIPPER', 'DIVE! DIVE! EVERYBODY BELOW! ONE AT A TIME!', 2.6); padAll(); for (const c of C) ctx.vibrate(c.seat, 120); }
        if (S.al) S.lid = Math.min(1, S.lid + dt * 3); lidF.rotation.z = lidA.rotation.z = S.shut ? Math.max(0, lidF.rotation.z - dt * 6) : S.lid * 1.9;
        // the boat goes down by the nose
        const diving = st >= S.diveT && !S.shut;
        if (diving) { S.cy -= dt * (test ? 0.55 : 0.3); S.pitch = Math.max(-0.085, S.pitch - dt * 0.03); }
        deckG.position.y = S.cy + Math.sin(T * 1.1) * 0.08; deckG.rotation.z = S.pitch + Math.sin(T * 0.9) * 0.012; deckG.rotation.x = Math.sin(T * 0.7) * 0.015; propB.rotation.x += dt * (diving ? 14 : 2);
        deckG.updateMatrixWorld(true);
        if (diving && Math.random() < dt * 12) { const p = dW(8.2 * DSC * 0.5 + Math.random() * 6, DECK, (Math.random() - 0.5) * 2); smokeS.add({ x: p.x, y: 0.2, z: p.z + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 2, vy: 2.5, vz: (Math.random() - 0.5) * 2, life: 0.8, s0: 0.4, s1: 1.4, c0: 0xffffff, c1: 0xdff4ff, a: 0.8, drag: 1, g: 6 }); }
        // a wave now and then washes across the deck
        if (diving) { S.waveT -= dt; if (S.waveT <= 0) { S.wave = { sd: rnd() < 0.5 ? -1 : 1, t: 0 }; S.waveT = 2.2 + rnd() * 1.2; whoosh(0.15, 500, 0.6); } }
        if (S.wave) { S.wave.t += dt; if (S.wave.t > 0.6) S.wave = null; }
        for (const c of C) {
          if (c.st === 'in') { c.ch.root.visible = false; continue; }
          if (c.st === 'drop') { c.k.dt += dt; const h = HATCH[c.k.h]; c.x = lerp(c.x, h, Math.min(1, dt * 12)); c.z = lerp(c.z, 0, Math.min(1, dt * 12)); c.y = DECK - Math.max(0, c.k.dt - 0.1) * 6; c.ch.st.move = 'air'; c.ch.root.position.set(c.x, c.y, c.z); if (c.k.dt > 0.45) { c.st = 'in'; c.ch.root.visible = false; pad(c); } continue; }
          if (c.st === 'hang') { c.ch.root.position.set(c.x, c.y, c.z); c.ch.st.move = 'panic'; continue; }
          const I = c.I, p = dW(c.x, DECK, c.z), depth = waveH(p.x, p.z, T) - p.y, wet = depth > -0.05;
          const sp = (S.al ? 4.6 : 2.2) * (1 - clamp(depth, 0, 0.75));
          c.vx = ease(c.vx, I.x * sp, 9, dt); c.vz = ease(c.vz, -I.y * sp, 9, dt);
          if (diving) c.vx += -S.pitch * 16 * dt; // she's going down by the nose: everything slides forward
          if (S.wave && wet) c.vz += S.wave.sd * 9 * dt;
          let nx = c.x + c.vx * dt, nz = c.z + c.vz * dt;
          if (nx > SAIL[0] && nx < SAIL[1] && Math.abs(nz) < 1.0) nx = c.x <= SAIL[0] ? SAIL[0] : c.x >= SAIL[1] ? SAIL[1] : (nx - SAIL[0] < SAIL[1] - nx ? SAIL[0] : SAIL[1]);
          c.x = clamp(nx, -10.2, 8.4); c.z = clamp(nz, -0.95, 0.95); if (Math.hypot(c.vx, c.vz) > 0.4) c.face = Math.atan2(c.vx, c.vz);
          c.y = wet && depth > 0.9 ? DECK + depth - 0.9 : DECK; // too deep: floating
          if (depth > 0.5 && !c.s.wet) { c.s.wet = 1; tag(c, 'SOAKED!', 1.4); blub(0.2); }
          if (wet && Math.random() < dt * 6) bubbles(p.x, p.y + Math.max(0, depth), p.z, 1, { s: 0.15, up: 0.6 });
          // the hatch: one at a time
          for (let h = 0; h < 2; h++) if (S.al && !S.shut && I.pressed && Math.abs(c.x - HATCH[h]) < 1.2 && Math.abs(c.z) < 0.9 && S.q[h] <= 0) {
            S.q[h] = test ? 0.15 : 0.55; c.st = 'drop'; c.k.dt = 0; c.k.h = h; S.inN++; c.s.dove = 1; earn(S.inN === 1 ? 3 : 2, S.inN === 1 ? 'FIRST DOWN' : 'DOWN THE HATCH', c); snd('sb-hatch', 'click', 0.4); ctx.vibrate(c.seat, 60); pad(c);
            if (S.inN === 1) say(c.seat.name, 'Dibs on the top bunk!', 1.6);
          }
          const ch = c.ch; ch.root.position.set(c.x, c.y, c.z); ch.root.rotation.set(0, c.face, 0);
          ch.st.move = !S.al ? (Math.hypot(I.x, I.y) > 0.2 ? 'run' : c.k.chore) : depth > 0.9 ? 'swing' : Math.hypot(c.vx, c.vz) > 0.4 ? 'run' : 'panic'; ch.st.rate = 9;
          pad(c);
        }
        S.q[0] -= dt; S.q[1] -= dt;
        // the skipper waves his arms on the sail, and goes down last
        skip.arms.forEach((a, i) => a.rotation.set(S.al ? Math.sin(T * 9 + i * 3) * 1.2 - 1.2 : 0, 0, 0));
        // the hatches go under: whoever is still up top holds on to the rail for the whole trip
        const hf = dW(HATCH[0], DECK, 0).y, ha = dW(HATCH[1], DECK, 0).y;
        if (!S.shut && S.al && (S.inN >= n || Math.max(waveH(0, 0, T) - hf, waveH(0, 0, T) - ha) > 0.25 || st > S.len - 1.5)) {
          S.shut = true; snd('sb-door', 'thud', 0.7);
          const left = C.filter(c => c.st !== 'in' && c.st !== 'drop');
          if (!left.length) { big('ALL ABOARD', '', 1.4, 'go'); earn(4, 'EVERYBODY IN'); say('THE SKIPPER', 'Hatches shut. Take her down.', 2); }
          else { left.forEach(c => { c.st = 'hang'; c.s.wet = 1; tag(c, 'LEFT ON DECK', 3); earn(-1, 'LEFT ON DECK'); c.x = clamp(c.x, SAIL[0] - 0.4, SAIL[1] + 0.4); c.z = 0.95; c.y = DECK + 2.2; pad(c); }); big('HATCHES SHUT', left.map(c => c.seat.name).join(' · ') + ' ON THE RAIL', 2, 'bad'); say('THE SKIPPER', 'Hold your breath back there!', 2); }
          skip.root.visible = false; wrap(left.length ? 2.6 : 1.8);
        }
        if (S.shut) { S.cy -= dt * 0.8; }
        // the camera: from the side, over the water, on whoever is still up top
        const up = C.filter(c => c.st !== 'in'), ax = up.length ? up.reduce((a, c) => a + c.x, 0) / up.length : 0, t0 = dW(clamp(ax, -6, 5), DECK, 0);
        aim(V(t0.x - 1, Math.max(4.5, t0.y + 4.5), 24), V(t0.x, Math.max(0.6, t0.y + 0.6), 0), 2);
      },
      timeUp() { return 'wait'; },
      exit() { for (const c of C) { home(c); c.ch.root.visible = true; } scene.add(skip.root); },
    };

    // ---------- 2. SILENT RUNNING: a destroyer is listening. Creep (a light thumb is quiet), catch whatever falls, don't sneeze ----------
    let destroyer = null, marks = [];
    function markAt(i, x, z, on, col = 0xffd23a) {
      if (!marks.length) for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.55, 0.75, 32).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }))); m.renderOrder = 2; m.visible = false; scene.add(m); marks.push(m); }
      const m = marks[i]; m.visible = on; if (on) { m.position.set(x, 0.04, z); m.material.color.set(col); m.scale.setScalar(0.85 + 0.15 * Math.sin(T * 10)); }
    }
    function noiseHit(x, why) { // heard: the destroyer drops a can right over us
      S.heard++; S.noise = 0.35; ping(0.08); big('PING!', why || 'THEY HEARD US', 1.4, 'bad'); earn(-3, 'HEARD');
      let loud = null; for (const c of C) if (live(c) && (!loud || (c.k.nz || 0) > (loud.k.nz || 0))) loud = c;
      if (loud && (loud.k.nz || 0) > 0.25) { loud.s.loud = 1; tag(loud, 'TOO LOUD', 2.2); }
      C.forEach(c => c.k.nz = 0);
      S.cans.push({ x: clamp(x + (rnd() - 0.5) * 4, ST0, ST1), y: 14, t: 0 });
    }
    sc.quiet = {
      sets: ['cut', 'snow', 'fish'],
      enter() {
        mood('cut'); hemi.intensity = 0.75; lampCol.set(0x7fb8ff); LV.fill(0); stage(); PATCH.length = 0; paintPatches(); holes && (holes.count = 0);
        lineUp(ST0 + 0.6, ST1 - 0.6); S.noise = 0; S.heard = 0; S.drops = []; S.dropT = test ? 1.2 : 2.6; S.sneeze = null; S.snzT = test ? 99 : 7; S.cans = []; S.pingT = 2; S.dx = -14;
        if (!destroyer) { const q = shapes(), K = 0x0a1216, o = new THREE.Shape(); // its outline: a raked bow, guns fore and aft, a bridge, two funnels, a mast
          [[-12, 1.3], [-12.4, 0.2], [-10.5, -1.2], [-2, -1.7], [8, -1.6], [10.5, -0.9], [13.4, 2.1], [8.6, 1.7], [8.4, 2.4], [6.8, 2.4], [6.6, 1.7], [4.6, 1.7], [4.6, 3.6], [3.8, 4.4], [2.2, 4.4], [2, 3], [0.6, 3], [0.4, 4.6], [-0.9, 4.6], [-1, 2.6], [-2.6, 2.6], [-2.7, 4.2], [-3.9, 4.2], [-4, 1.7], [-6.6, 1.7], [-6.8, 2.4], [-8.4, 2.4], [-8.6, 1.3]].forEach(([x, y], i) => i ? o.lineTo(x, y) : o.moveTo(x, y));
          q.add(new THREE.ExtrudeGeometry(o, { depth: 2.4, bevelEnabled: false }), K, [0, 0, -1.2]).add(box(3.4, 0.16, 0.16), K, [9.8, 2.35, 0], [0, 0, 0.1]).add(box(3.4, 0.16, 0.16), K, [-9.8, 2.35, 0], [0, 0, -0.1]).add(cyl(0.1, 0.1, 4, 6), K, [2.6, 6.2, 0]).add(box(1.8, 0.12, 0.12), K, [2.6, 7.1, 0]).add(cyl(0.7, 0.7, 0.2, 10), K, [-11.4, -1.4, 0], ALONG);
          destroyer = q.mesh(keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), false); destroyer.visible = false; scene.add(destroyer); }
        destroyer.visible = true; destroyer.position.set(S.dx, 13, -12);
        lightAt(0, 1, 0, 20, 70, [-4, 14, 12]); S.wide(); snap(); CAM.sway = 0.08;
        say('THE SKIPPER', 'Destroyer overhead. Silent running. Nobody. Make. A sound.', 3);
        meter('NOISE', 0, { val: 'quiet' });
      },
      pad(c) {
        if (S.sneeze && S.sneeze.c === c && !S.sneeze.done) return { kind: 'stick', hint: 'Walk slow. Fast is loud', buttons: [{ label: 'HOLD IT IN!', sub: 'hold or you sneeze' }] };
        return { kind: 'stick', hint: 'Walk slow. Fast is loud', buttons: [{ label: 'CATCH!', sub: 'stand on a ring, then tap' }] };
      },
      bot(c) {
        if (S.sneeze && S.sneeze.c === c && !S.sneeze.done) return { x: 0, y: 0, down: true, pressed: !S.sneeze.held };
        const d = S.drops.find(d => d.who === c);
        if (d) { const dist = Math.hypot(d.x - c.x, d.z - c.z), s = toward(c, d.x, d.z, dist > 3 ? 0.62 : 0.45); return { x: s.x, y: s.y, down: false, pressed: dist < 0.55 && Math.random() < 0.4 }; }
        return ZERO;
      },
      step(dt) {
        S.dx += dt * (70 / S.len); destroyer.position.set(S.dx, 13 + Math.sin(T) * 0.2, -12);
        S.pingT -= dt; if (S.pingT <= 0) { S.pingT = 4.2; ping(0.035); }
        // the crew creep about
        for (const c of C) {
          walk(c, dt, { max: 4.4, curve: 2.4 }); const nz = noiseOf(c.spd) * dt * 0.12; S.noise += nz; c.k.nz = (c.k.nz || 0) + nz;
          if (c.spd > 2.6 && Math.random() < dt * 2) tag(c, 'SHHH!', 0.8);
          pose(c, c.k.caught > T ? 'cheer' : S.sneeze && S.sneeze.c === c && !S.sneeze.done ? 'oneleg' : null);
        }
        bump();
        // things fall off the shelves: a ring shows where, and somebody has to be standing on it to catch it
        S.dropT -= dt;
        if (S.dropT <= 0 && S.drops.length < (n >= 6 ? 3 : n >= 3 ? 2 : 1) && st < S.len - 3) {
          // near somebody who has nothing to do, a short creep away, so it can always be caught without running
          const idle = C.filter(c => live(c) && !S.drops.some(o => o.who === c) && !(S.sneeze && S.sneeze.c === c)), a = idle.length ? idle[(rnd() * idle.length) | 0].x : 0; let sd = rnd() < 0.5 ? -1 : 1; if (a + sd * 2 < ST0 + 0.4 || a + sd * 2 > ST1 - 0.4) sd = -sd;
          const x = clamp(a + sd * (1.2 + rnd() * 2), ST0 + 0.4, ST1 - 0.4), z = -0.3, k = (rnd() * DROPG.length) | 0, i = [0, 1, 2].find(i => !S.drops.some(d => d.i === i));
          let who = null, bd = 1e9; for (const c of C) { const d = Math.hypot(c.x - x, c.z - z); if (!S.drops.some(o => o.who === c) && !(S.sneeze && S.sneeze.c === c && !S.sneeze.done) && d < bd) { bd = d; who = c; } }
          S.drops.push({ i, x, z, k, t: 0, warn: test ? 1.6 : 2.6, who }); dropM[i].geometry = DROPG[k]; dropM[i].visible = true;
          S.dropT = (test ? 1.4 : (n >= 6 ? 2.1 : 2.8) - st * 0.02) + rnd() * 1.4; pow(x, 2.6, -1.6, '!', 'wht');
        }
        for (let j = S.drops.length - 1; j >= 0; j--) {
          const d = S.drops[j], m = dropM[d.i]; d.t += dt; markAt(d.i, d.x, d.z, true, d.t > d.warn ? 0xff5a4a : 0xffd23a);
          const fall = clamp((d.t - d.warn) / 0.5, 0, 1); m.position.set(d.x + (d.t < d.warn ? Math.sin(T * 30) * 0.03 * (d.t / d.warn) : 0), lerp(2.35, 0.08, fall * fall), lerp(-1.75, d.z, fall)); m.rotation.set(fall * 4, d.k, fall * 3);
          let catcher = null; for (const c of C) if (live(c) && c.I.pressed && Math.hypot(c.x - d.x, c.z - d.z) < 0.85) { catcher = c; break; }
          if (catcher) { catcher.s.catches++; catcher.k.caught = T + 1; tag(catcher, 'CAUGHT IT', 1.4); earn(2, 'NICE CATCH', catcher); snd('sb-soft', 'click', 0.3); markAt(d.i, 0, 0, false); m.visible = false; S.drops.splice(j, 1); continue; }
          if (fall >= 1) {
            S.noise += 0.45; snd('sb-pan', 'thud', 0.9); snd('sb-clang', 'thud', 0.5); pow(d.x, 0.6, d.z, 'CLANG!', 'big'); CAM.shake = 0.35; spray(d.x, 0.1, d.z, 4, [0x2a2a2a, 0x9aa2a5], { sp: 2, up: 2, s: 0.06 });
            let near = null, nd = 2.2; for (const c of C) { const dd = Math.hypot(c.x - d.x, c.z - d.z); if (live(c) && dd < nd) { nd = dd; near = c; } }
            if (near) { near.s.clang++; tag(near, 'BUTTERFINGERS', 1.6); }
            markAt(d.i, 0, 0, false); m.visible = false; S.drops.splice(j, 1);
          }
        }
        // somebody has to sneeze: hold the button to hold it in
        S.snzT -= dt;
        if (!S.sneeze && S.snzT <= 0 && st < S.len - 5) { const ls = C.filter(c => live(c) && !S.drops.some(d => d.who === c)); if (ls.length) { const c = ls[(rnd() * ls.length) | 0]; S.sneeze = { c, t: 0, hold: 0, held: false, done: false, let: 0 }; tag(c, 'AH... AH...', 2.4); c.k.pb = 0; pad(c); ctx.vibrate(c.seat, 200); } S.snzT = 9 + rnd() * 4; }
        if (S.sneeze && !S.sneeze.done) {
          const z = S.sneeze, c = z.c; z.t += dt;
          if (c.I.down) { z.held = true; z.hold += dt; z.let = 0; } else if (z.held) z.let += dt;
          c.k.pb = z.hold / 2.4; if (Math.random() < dt * 3) tag(c, z.held ? 'HNNNGH' : 'AH... AH...', 0.6);
          if (z.hold >= 2.4) { z.done = true; c.k.pb = null; tag(c, 'PHEW', 1.2); earn(1.5, 'HELD IT IN', c); pad(c); }
          else if ((!z.held && z.t > 1.8) || z.let > 0.35) { z.done = true; c.k.pb = null; c.s.achoo = 1; c.k.nz = 9; S.noise += 0.55; tag(c, 'ACHOO!', 1.6); pow(c.x, 1.8, c.z, 'ACHOO!', 'big'); ctx.noise({ dur: 0.4, vol: 0.2, f: 2400 }); c.ch.st.squash = 1; pad(c); }
          if (z.done) later(0.6, () => { if (S.sneeze === z) S.sneeze = null; });
        }
        // the noise: it fades on its own; full, and they hear us
        S.noise = Math.max(0, S.noise - dt * 0.05);
        if (S.noise >= 1) { let lx = 0, ln = 0; for (const c of C) if ((c.k.nz || 0) > ln) { ln = c.k.nz; lx = c.x; } noiseHit(lx); }
        meter('NOISE', S.noise, { val: S.noise > 0.7 ? 'TOO LOUD' : S.noise > 0.35 ? 'careful…' : 'quiet', cls: S.noise > 0.7 ? 'bad' : '' });
        // depth charges for the noisy
        for (let j = S.cans.length - 1; j >= 0; j--) { const k = S.cans[j]; k.t += dt; k.y -= dt * 7; if (k.y <= 5.2) { blast(k.x, 5.4, -2.6, 2.6, true, 'cam'); snd('sb-boom2', 'thud', 0.9); lampFlick = 0.8; CAM.shake = 1; for (const c of C) if (live(c)) { c.stun = 0.5; c.vx += (Math.random() - 0.5) * 6; } S.cans.splice(j, 1); } }
        if (S.cans.length) { if (!S.canM) { S.canM = new THREE.Mesh(keep(cyl(0.45, 0.45, 1.1, 12)), keep(new THREE.MeshStandardMaterial({ color: 0x2a2e30 }))); scene.add(S.canM); } S.canM.visible = true; S.canM.position.set(S.cans[0].x, S.cans[0].y, -2.6); S.canM.rotation.z = T * 2; } else if (S.canM) S.canM.visible = false;
        if (st < 2.3) this.wide(); else cutCam(crewXs().concat(S.drops.map(d => d.x)));
      },
      wide() { aim(V(2, 7, 34), V(0, 5.6, 0), 2.4); }, // first the whole picture: the boat below, the destroyer above
      timeUp() {
        if (!S.heard) { earn(5, 'NOT A PEEP'); big('NOT A PEEP', '', 1.4, 'go'); }
        say('THE SKIPPER', S.heard ? 'They know we are here.' : 'He is moving off... wait. Who dropped THAT?', 2.4); snd('sb-pan', 'thud', 0.8); pow(5.5, 1.2, -0.3, 'CLANG!', 'big'); wrap(2.2);
      },
      exit() { for (let i = 0; i < 3; i++) markAt(i, 0, 0, false); dropM.forEach(m => m.visible = false); if (destroyer) destroyer.visible = false; if (S.canM) S.canM.visible = false; C.forEach(c => c.k.pb = null); },
    };

    // ---------- 3. DEPTH CHARGES: the cans come down, the pipes burst. Stand at a leak and HOLD to weld it; a big one takes two ----------
    function addLeak(big2) {
      if (S.leaks.length >= 7) return; let x = 0, y = 0;
      for (let k = 0; k < 8; k++) { x = lerp(ST0, ST1, rnd()); if (!BULK.some(b => Math.abs(b - x) < 0.8) && !S.leaks.some(l => Math.abs(l.x - x) < 1.4)) break; }
      y = 0.7 + rnd() * 1.7; const z = hullZ(y) + 0.12; S.leaks.push({ x, y, z, big: big2, p: 0, t: 0, jt: 0 }); spray(x, y, z + 0.2, 6, [0x9aa2a5, 0x5d6a6e], { sp: 3, up: 2, s: 0.07 }); snd('sb-metal2', 'thud', 0.4);
    }
    sc.charges = {
      sets: ['cut', 'snow', 'fish'],
      enter() {
        mood('cut'); LV.fill(0); stage(); PATCH.length = 0; paintPatches();
        lineUp(ST0 + 0.8, ST1 - 0.8); S.leaks = []; S.boomT = test ? 0.6 : 1.6; S.booms = 0;
        lightAt(0, 1, 0, 20, 70, [-4, 14, 12]); cutCam(crewXs()); snap(); CAM.sway = 0.12;
        say('THE SKIPPER', 'DEPTH CHARGES! Brace! Then weld!', 2.4);
      },
      pad() { return { kind: 'stick', hint: 'Run to a leak', buttons: [{ label: 'PATCH!', sub: 'hold it at a leak' }] }; },
      bot(c) {
        let best = null, bd = 1e9; for (const l of S.leaks) { const crowd = C.filter(o => o !== c && o.k.lk === l).length, need = l.big ? 2 : 1; const d = Math.abs(l.x - c.x) + (crowd >= need ? 9 : 0) - (c.k.lk === l ? 1 : 0); if (d < bd) { bd = d; best = l; } } c.k.lk = best;
        if (!best) return ZERO; const s = toward(c, best.x + ((c.i % 3) - 1) * 0.3, -0.55); return { x: s.x, y: s.y, down: Math.abs(best.x - c.x) < 0.75, pressed: false };
      },
      step(dt) {
        S.boomT -= dt;
        if (S.boomT <= 0 && st < S.len - 2) {
          S.booms++; const x = lerp(ST0, ST1, rnd()); blast(x, 5.6 + rnd() * 1.2, -2.8, 3, true, 'cam'); snd(rnd() < 0.5 ? 'sb-boom2' : 'sb-boom3', 'thud', 1); lampFlick = 0.7; CAM.shake = 1.1; CAM.wroll = (rnd() - 0.5) * 0.05;
          for (const c of C) if (live(c)) { c.stun = 0.3; c.vx += (c.x - x) * 0.3; }
          addLeak(hands() >= 2 && rnd() < 0.3); for (let k = 0.5 + n * 0.22; rnd() < k; k--) addLeak(k > 1 && rnd() < 0.2); // more hands, more holes
          S.boomT = (test ? 1.2 : 3.4) + rnd() * 1.2; if (S.booms === 2) say('THE SKIPPER', 'Two hands on the big ones!', 1.8);
        }
        for (const c of C) { walk(c, dt); c.k.pb = null; }
        for (let j = S.leaks.length - 1; j >= 0; j--) {
          const l = S.leaks[j]; l.t += dt; l.jt -= dt;
          if (l.jt <= 0) { l.jt = 0.05; jet(l.x, l.y, l.z, (Math.random() - 0.5) * 0.4, 1, l.big ? 1.5 : 1); if (Math.random() < 0.3) bubbles(l.x, l.y, l.z + 0.2, 1, { s: 0.1, up: 1 }); }
          const at = C.filter(c => live(c) && c.stun <= 0 && Math.abs(c.x - l.x) < 0.85 && c.z < 0.4 && c.I.down), need = l.big ? 2 : 1;
          l.p += dt * (at.length >= need ? 1 / (test ? 0.5 : 1.3) : at.length ? 0.12 : 0);
          for (const c of at) { c.k.pb = l.p; if (Math.random() < dt * 14) spark(l.x + (Math.random() - 0.5) * 0.3, l.y + (Math.random() - 0.5) * 0.3, l.z + 0.15, 0.25, 0x9fe8ff, 0.06); }
          if (at.length && Math.random() < dt * 2) ctx.tone({ type: 'sawtooth', f0: 90, f1: 110, dur: 0.08, vol: 0.02 });
          if (l.p >= 1) {
            PATCH.push({ x: l.x, y: l.y, z: l.z + 0.02, col: at[0].col, r: rnd() * 0.6 - 0.3, s: l.big ? 1.4 : 1 }); paintPatches(); at.forEach(c => { c.s.patched++; c.s.pts += 1; c.k.pb = null; tag(c, l.big ? 'BIG WELD' : 'WELDED', 1); });
            earn(l.big ? 2.5 : 1.2, l.big ? 'BIG LEAK PATCHED' : 'PATCHED'); snd('sb-metal', 'thud', 0.5); spray(l.x, l.y, l.z + 0.2, 8, [0xffd23a, 0xffffff], { sp: 3, up: 3, s: 0.05, life: 0.6 }); S.leaks.splice(j, 1);
          } else LV[roomOf(l.x)] = Math.min(1.7, LV[roomOf(l.x)] + dt * (l.big ? 0.075 : 0.04));
        }
        ROOMS.forEach((r, i) => { if (!S.leaks.some(l => roomOf(l.x) === i)) LV[i] = Math.max(0, LV[i] - dt * 0.015); });
        for (const c of C) pose(c, c.k.pb != null ? 'tug' : null);
        bump(); const tot = LV.reduce((a, b) => a + b, 0) / (3 * 1.7);
        meter('WATER IN THE BOAT', tot, { val: `${S.leaks.length} leak${S.leaks.length === 1 ? '' : 's'}`, cls: tot > 0.45 ? 'bad' : '' });
        cutCam(crewXs().concat(S.leaks.map(l => l.x)), { minW: 14 });
      },
      timeUp() {
        const wet = LV.reduce((a, b) => a + b, 0); if (wet > 0.3) earn(-Math.min(6, wet * 1.2), 'WATER DAMAGE'); if (!S.leaks.length) { earn(3, 'BONE DRY'); big('BONE DRY', '', 1.4, 'go'); }
        say('THE SKIPPER', "That's the last can. Sonar's got... something. Something GOLD.", 2.6); ping(0.05); wrap(2.4);
      },
      exit() { C.forEach(c => c.k.pb = null); },
    };

    // ---------- 4. TORPEDO DUEL: the whole crew steers (the boat goes where the room's sticks average out), and everyone has a tube ----------
    let torps = null; const TP = [];
    function torpMesh() { if (torps) return; const q = shapes(); q.add(cyl(0.2, 0.2, 1.3, 10), 0xffffff, [0, 0, 0], [PI / 2, 0, 0]).add(cone(0.2, 0.4, 10), 0xffffff, [0, 0, -0.85], [-PI / 2, 0, 0]).add(box(0.5, 0.05, 0.2), 0x333333, [0, 0, 0.6]).add(box(0.05, 0.5, 0.2), 0x333333, [0, 0, 0.6]); torps = new THREE.InstancedMesh(q.geo(), ISKIN, 40); torps.frustumCulled = false; torps.count = 0; scene.add(torps); own.push(torps.geometry); }
    function paintTorps() { if (!torps) return; let k = 0; for (const t of TP) { _o.position.set(t.x, t.y, t.z); _o.rotation.set(0, t.vz > 0 ? PI : 0, T * 6); _o.scale.setScalar(t.big ? 1.6 : 1); _o.updateMatrix(); torps.setMatrixAt(k, _o.matrix); torps.setColorAt(k, _c.set(t.col)); k++; } torps.count = k; torps.visible = k > 0; torps.instanceMatrix.needsUpdate = true; if (torps.instanceColor) torps.instanceColor.needsUpdate = true; }
    let mines = null; const MN = [];
    function paintMines() { if (!mines) { const q = shapes(); q.add(ball(0.6, 12, 10), 0x2a2e30); for (const [a, b] of [[0, 0], [PI / 2, 0], [0, PI / 2], [PI, 0], [-PI / 2, 0], [0, -PI / 2]]) q.add(cyl(0.05, 0.12, 0.4, 6), 0xd8c23a, [Math.sin(a) * Math.cos(b) * 0.7, Math.sin(b) * 0.7, Math.cos(a) * Math.cos(b) * 0.7], [b === 0 ? PI / 2 : 0, 0, b === 0 ? -a : 0]); mines = new THREE.InstancedMesh(q.geo(), ISKIN, 12); mines.frustumCulled = false; scene.add(mines); own.push(mines.geometry); }
      let k = 0; for (const m of MN) { _o.position.set(m.x, m.y + Math.sin(T * 2 + m.ph) * 0.2, m.z); _o.rotation.set(T * 0.5, T * 0.7 + m.ph, 0); _o.scale.setScalar(1); _o.updateMatrix(); mines.setMatrixAt(k++, _o.matrix); } mines.count = k; mines.visible = k > 0; mines.instanceMatrix.needsUpdate = true; }
    // our boat, seen from behind: x across, y up, always at z = 0 with its nose to -z
    const SUBZ = 0, NOSE = -8.6;
    function steerSub(dt, { lim = [8, -4.5, 4], sp = [9, 6] } = {}) {
      const s = S.held ? { x: 0, y: 0 } : steer(C.map(c => c.I));
      S.vx = ease(S.vx, s.x * sp[0], 3.2, dt); S.vy = ease(S.vy, s.y * sp[1], 3.2, dt);
      S.sx = clamp(S.sx + S.vx * dt, -lim[0], lim[0]); S.sy = clamp(S.sy + S.vy * dt, lim[1], lim[2]); S.stick = s;
      subOut.rotation.order = 'YZX'; subOut.position.set(S.sx, S.sy, SUBZ); subOut.rotation.set(-S.vx * 0.06 + (S.spin || 0), PI / 2, S.vy * 0.05);
      subOut.userData.prop.rotation.x += dt * 16;
      if (Math.random() < dt * 20) bubbles(S.sx, S.sy, SUBZ + 9.8, 1, { s: 0.14, sp: 1.5, up: 1.4, spread: 0.6 });
    }
    // (from high enough behind that what the crew shoots at stands over their own sail, not behind it)
    function subCam(back = 25, up = 9.5, ahead = -36) { aim(V(S.sx * 0.7, S.sy * 0.8 + up, back), V(S.sx * 0.45, S.sy * 0.55 + 0.2, ahead), 4); }
    // the sight: where a torpedo fired now will cross the target's distance. It turns green and shuts when it would hit
    function sight(z, on) {
      if (z == null) { el.ret.classList.remove('on'); return; }
      const p = toScreen(S.sx, S.sy - 0.5, z); el.ret.classList.add('on'); el.ret.classList.toggle('hot', on); el.ret.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
    }
    // FIRE!: a thumb that comes down a moment before the tube is loaded still fires the moment it is
    function trigger(c, rl) { if (c.I.pressed) c.k.want = st + 0.4; if (st < (c.k.want ?? -1) && st >= (c.k.cd ?? 0)) { c.k.want = -1; c.k.cd = st + rl; fire(c); } }
    function fire(c, { big: b = false } = {}) {
      torpMesh(); const off = (c.i - (n - 1) / 2) * 0.18;
      TP.push({ x: S.sx + off, y: S.sy - 0.5, z: NOSE, vz: -36, by: c, col: c.col, life: 2.2, big: b, bt: 0 });
      ctx.tone({ type: 'sine', f0: 300, f1: 90, dur: 0.3, vol: 0.06 }); whoosh(0.12, 500, 0.4); bubbles(S.sx + off, S.sy - 0.5, NOSE, 6, { s: 0.18, sp: 2 }); CAM.shake = Math.max(CAM.shake, 0.15);
    }
    function reloadBars(rl) { for (const c of C) if (c.tubeU) { const k = clamp(1 - ((c.k.cd ?? 0) - st) / rl, 0, 1); c.tubeU.style.transform = `scaleX(${k.toFixed(3)})`; c.tubeD.classList.toggle('rdy', k >= 1); } }
    const GHX = 3.1, GHY = 2.1, FLY = (36 + NOSE) / 36; // how near the goose a torpedo has to pass, and how many seconds it takes to get there
    sc.duel = {
      sets: ['deep', 'sub', 'goose', 'snow'],
      enter() {
        mood('deep'); tagsOn = false; C.forEach(c => { c.ch.root.visible = false; c.st = 'in'; c.k.cd = 0; }); tubes(true); torpMesh(); TP.length = 0; MN.length = 0;
        S.sx = 0; S.sy = 0; S.vx = S.vy = 0; S.spin = 0; S.gx = 0; S.gy = 1; S.gz = -36; S.pgx = 0; S.pgy = 1; S.hp = S.hp0 = test ? 3 : 8 + 6 * n; S.efT = test ? 2.5 : 4.5; S.mineT = 6; S.dead = false; S.last = null; S.juke = 0; S.hitT = -9;
        goose.position.set(0, 1, S.gz); goose.rotation.set(0, -PI / 2, 0); goose.visible = true; goose.scale.setScalar(1.6);
        lightAt(0, 0, -10, 30, 120, [-8, 24, 6]); subCam(); CAM.wfov = 55; snap(); hpBar('THE GOLDEN GOOSE', 1);
        say('THE BILLIONAIRE', 'That kraken is MINE, you floating tetanus shot!', 2.8);
      },
      pad() { return { kind: 'stick', hint: 'Steer together', buttons: [{ label: 'FIRE!', sub: 'shoot the gold sub' }] }; },
      bot(c) {
        const w = Math.sin(T * 0.7 + c.i * 1.9) * 1.2, inc = TP.find(t => t.foe && t.z > -18);
        let tx = S.gx + w, ty = S.gy + Math.cos(T * 0.5 + c.i) * 0.6;
        if (inc && Math.abs(inc.x - S.sx) < 2.5 && Math.abs(inc.y - S.sy) < 2) { tx = S.sx + (S.sx > inc.x ? 6 : -6); ty = S.sy + (S.sy > inc.y ? 3 : -3); }
        for (const m of MN) if (m.z > -16 && Math.hypot(m.x - S.sx, m.y - S.sy) < 2.2) { tx = S.sx + (S.sx > m.x ? 5 : -5); }
        const dx = tx - S.sx, dy = ty - S.sy;
        return { x: clamp(dx / 3, -1, 1), y: clamp(dy / 2, -1, 1), down: false, pressed: !S.dead && st >= (c.k.cd ?? 0) && Math.abs(S.gx - S.sx) < 2.2 + (c.i % 3) * 0.5 && Math.abs(S.gy - S.sy) < 1.6 && Math.random() < 0.5 };
      },
      step(dt) {
        const RL = test ? 0.6 : 2.2; steerSub(dt); paintDeep(dt * 9); S.spin *= Math.exp(-dt * 3);
        // the goose weaves about ahead, and jukes when it is hit
        if (!S.dead) { S.juke = Math.max(0, S.juke - dt); S.gx = ease(S.gx, 7 * Math.sin(st * 0.45) + 2.2 * Math.sin(st * 1.3) + (S.juke > 0 ? S.jx : 0), 1.5, dt); S.gy = ease(S.gy, 2.4 * Math.sin(st * 0.7) + 0.5, 1.5, dt); goose.position.set(S.gx, S.gy, S.gz); goose.rotation.set(Math.sin(T * 1.3) * 0.08, -PI / 2, 0); goose.userData.prop.rotation.x += dt * 18; }
        else { goose.position.y -= dt * 2.5; goose.rotation.x += dt * 0.6; goose.rotation.z += dt * 0.3; if (Math.random() < dt * 10) bubbles(goose.position.x, goose.position.y + 1, goose.position.z, 3, { s: 0.3, spread: 2 }); if (Math.random() < dt * 3) spray(goose.position.x, goose.position.y, goose.position.z, 3, [0xffd23a, 0xfff0a0], { sp: 4, up: 3, s: 0.12, g: 2 }); }
        // our tubes
        if (!S.dead) for (const c of C) trigger(c, RL);
        reloadBars(RL);
        // the goose shoots back, then lays mines when it is hurting
        if (!S.dead) { S.efT -= dt; if (S.efT <= 0) { const k = S.hp < S.hp0 * 0.5 ? 2 : 1; for (let j = 0; j < k; j++) TP.push({ x: S.gx + j * 1.2, y: S.gy - 0.4, z: S.gz + 9, vz: 14, foe: true, big: true, col: 0xff3b30, life: 5, home: 0.9, bt: 0 }); big('TORPEDO!', 'STEER AWAY!', 1, 'bad'); ctx.tone({ type: 'square', f0: 900, f1: 700, dur: 0.15, vol: 0.05 }); ctx.tone({ type: 'square', f0: 900, f1: 700, dur: 0.15, vol: 0.05, at: 0.2 }); S.efT = (test ? 2.5 : 4.4) + rnd(); }
          if (S.hp < S.hp0 * 0.65) { S.mineT -= dt; if (S.mineT <= 0) { MN.push({ x: S.gx + (rnd() - 0.5) * 3, y: S.gy, z: S.gz + 4, vz: 6, ph: rnd() * 6 }); S.mineT = 2.6 + rnd() * 1.5; if (MN.length === 1) say('THE BILLIONAIRE', 'Have some MINES! I have so many!', 2); } } }
        // torpedoes fly
        for (let j = TP.length - 1; j >= 0; j--) {
          const t = TP[j]; t.life -= dt; t.bt -= dt;
          if (t.foe && t.home > 0) { t.home -= dt; t.x = ease(t.x, S.sx, 1.2, dt); t.y = ease(t.y, S.sy, 1.2, dt); }
          const z0 = t.z; t.z += t.vz * dt; if (t.bt <= 0) { t.bt = 0.035; bubbles(t.x, t.y, t.z + (t.vz < 0 ? 0.8 : -0.8), 1, { s: 0.12, up: 0.8, sp: 0.5, life: 1.0 }); }
          if (!t.foe) {
            if (!S.dead && z0 > S.gz && t.z <= S.gz + 0.5 && Math.abs(t.x - S.gx) < GHX && Math.abs(t.y - S.gy) < GHY) { gooseHit(t); TP.splice(j, 1); continue; }
            const m = MN.find(m => Math.abs(m.z - t.z) < 1.4 && Math.hypot(m.x - t.x, m.y - t.y) < 1.4); if (m) { blast(m.x, m.y, m.z, 2.4, true, 'cam'); snd('sb-boom', 'thud', 0.7); earn(1, 'MINE POPPED', t.by); t.by.s.mines++; MN.splice(MN.indexOf(m), 1); TP.splice(j, 1); continue; }
          } else if (z0 < SUBZ && t.z >= SUBZ - 1 && (t.last || Math.hypot(t.x - S.sx, t.y - S.sy) < 1.8)) { /* his last one always finds us: the flood scene needs it, and a dodge left the duel running forever */ subHit(t.last ? 'HIS LAST TORPEDO' : 'HIT', t.last ? 0 : 3); TP.splice(j, 1); continue; }
          if (t.life <= 0 || t.z > 16 || t.z < -70) TP.splice(j, 1);
        }
        for (let j = MN.length - 1; j >= 0; j--) { const m = MN[j]; m.z += m.vz * dt; if (Math.abs(m.z - SUBZ) < 1.5 && Math.hypot(m.x - S.sx, m.y - S.sy) < 1.9) { MN.splice(j, 1); subHit('MINE', 2); continue; } if (m.z > 16) MN.splice(j, 1); }
        paintTorps(); paintMines();
        sonar([{ x: (S.gx - S.sx) / 18, z: -0.8, k: S.dead ? 'dim' : 'foe' }, ...TP.filter(t => t.foe).map(t => ({ x: (t.x - S.sx) / 18, z: t.z / 45, k: 'tp' })), ...MN.map(m => ({ x: (m.x - S.sx) / 18, z: m.z / 45, k: 'mine' }))].slice(0, 12));
        subCam();
        { const k = Math.min(1, dt * 8), vx = dt > 0 ? (S.gx - S.pgx) / dt : 0, vy = dt > 0 ? (S.gy - S.pgy) / dt : 0; S.gvx = lerp(S.gvx || 0, vx, k); S.gvy = lerp(S.gvy || 0, vy, k); S.pgx = S.gx; S.pgy = S.gy;
          if (S.dead) sight(null); else sight(S.gz, Math.abs(S.gx + S.gvx * FLY - S.sx) < GHX && Math.abs(S.gy + S.gvy * FLY - (S.sy - 0.5)) < GHY); }
        if (S.last && S.last.done && ending < 0) wrap(1.6);
      },
      timeUp() { if (!S.dead) { say('THE BILLIONAIRE', 'This is not over! Have a parting gift!', 2); lastShot(); } return 'wait'; },
      exit() { TP.length = 0; MN.length = 0; paintTorps(); paintMines(); sight(null); goose.visible = false; C.forEach(c => { c.ch.root.visible = true; c.st = ''; }); },
    };
    function gooseHit(t) {
      S.hp--; S.juke = 0.9; S.jx = (rnd() - 0.5) * 8; t.by.s.hits++; earn(1.2, 'HIT', t.by); blast(t.x, t.y, S.gz + 1, 2, true, 'cam'); snd('sb-boom', 'thud', 0.8); spray(t.x, t.y, S.gz + 1, 5, [0xffd23a, 0xfff0a0], { sp: 4, up: 3, s: 0.1, g: 3 });
      if (T > (S.powT || 0)) { S.powT = T + 1; pow(t.x + (t.x > S.sx ? 9 : -9), t.y + 3.5, S.gz, ['BOOM!', 'KABLOOEY!', 'DIRECT HIT!'][(rnd() * 3) | 0], 'big'); } hpBar('THE GOLDEN GOOSE', S.hp / S.hp0); // (the POW beside the goose: over it, nobody could aim)
      if (S.hp === Math.ceil(S.hp0 / 2)) say('THE BILLIONAIRE', 'That paint was worth more than your boat!', 2);
      if (S.hp <= 0) { S.dead = true; earn(8, 'SANK THE GOOSE'); big('GOOSE COOKED', '', 1.6, 'gold'); snd('sb-boom2', 'thud', 1); blast(S.gx, S.gy, S.gz, 4.5, true, 'cam'); later(0.9, () => { say('THE BILLIONAIRE', 'Fine! One last present!', 1.8); lastShot(); }); }
    }
    function lastShot() { if (S.last) return; S.last = { done: false }; TP.push({ x: goose.position.x, y: goose.position.y, z: goose.position.z + 9, vz: 24, foe: true, last: true, col: 0xffd23a, life: 5, home: 9, bt: 0 }); big('INCOMING', 'YOU CANNOT DODGE THIS ONE', 1.2, 'bad'); }
    function subHit(why, cost) {
      blast(S.sx, S.sy, SUBZ - 1, 3, true, 'cam'); snd('sb-boom2', 'thud', 1); snd('sb-metal', 'thud', 0.6); flash(0.5, '#f44'); CAM.shake = 1.2; S.spin = (rnd() < 0.5 ? -1 : 1) * 0.8;
      if (cost) earn(-cost, why); else { big('WE ARE HIT', 'WATER IS COMING IN', 1.6, 'bad'); if (S.last) S.last.done = true; } C.forEach(c => ctx.vibrate(c.seat, 160));
    }

    // ---------- 5. FLOODING: the sea comes in at the stern. Run for the bow, jump the junk, and seal each door once everyone is through ----------
    let junk = null; const JK = [{ x: -13.2, h: 0.55 }, { x: -7.2, h: 0.6 }, { x: -2.6, h: 0.5 }, { x: 5.0, h: 0.6 }, { x: 11.6, h: 0.55 }];
    sc.flood = {
      sets: ['cut', 'snow'],
      enter() {
        mood('red'); lampCol.set(0xff4a3a); LV.fill(0); DOOR.forEach(d => { d.k = 1; }); PATCH.length = 0; paintPatches();
        C.forEach((c, k) => { c.x = -15.6 + (k % 4) * 1.1 + (rnd() - 0.5) * 0.3; c.z = -0.3 + ((k >> 2) % 2) * 0.7; c.face = PI / 2; c.st = 'run'; c.y = 0; c.vy = 0; });
        S.fx = XS + 0.4; S.v = 0.62 + 0.38 * Math.min(1, (n - 1) / 4); /* (fewer hands on the wheels, a slower sea) */ S.hold = -1; S.ds = BULK.map(() => 'shut'); S.crankN = BULK.map(() => 0); S.crankT = BULK.map(() => 0); S.sealN = BULK.map(() => 0); S.done = false;
        if (!junk) { const q = shapes(); q.add(box(0.8, 1, 1.5), 0x7a6a44, [0, 0.5, 0]).add(box(0.85, 0.08, 1.55), 0x5a4a2a, [0, 0.98, 0]).add(box(0.1, 0.9, 1.4), 0x5a4a2a, [0.3, 0.5, 0]); junk = new THREE.InstancedMesh(q.geo(), ISKIN, JK.length); junk.castShadow = true; own.push(junk.geometry); sets.cut.add(junk); }
        JK.forEach((j, i) => { _o.position.set(j.x, 0, 0.1); _o.rotation.set(0, (i % 2 - 0.5) * 0.4, 0); _o.scale.set(1, j.h, 1); _o.updateMatrix(); junk.setMatrixAt(i, _o.matrix); }); junk.visible = true; junk.instanceMatrix.needsUpdate = true;
        lightAt(0, 1, 0, 20, 70, [-4, 14, 12]); cutCam(crewXs().concat([S.fx])); snap(); CAM.sway = 0.1;
        say('THE SKIPPER', 'We are flooding aft! Everybody to the BOW! Seal the doors behind you!', 3); awooga();
      },
      pad(c) { return { kind: 'stick', hint: 'Run right ▶', buttons: [crankable(c) >= 0 ? { label: 'CRANK IT!', sub: 'mash it to open' } : sealable(c) >= 0 ? { label: 'SEAL IT!', sub: 'mash it to shut' } : { label: 'JUMP', sub: 'over junk' }] }; },
      bot(c) {
        if (crankable(c) >= 0) return { x: 0.3, y: 0, down: false, pressed: Math.random() < 0.14 };
        const d = sealable(c); if (d >= 0) { const s = toward(c, BULK[d] + 0.7, 0.2); return { x: s.x, y: s.y, down: false, pressed: Math.random() < 0.14 }; }
        const ahead = JK.find(j => j.x > c.x && j.x - c.x < 1.1); const lane = (c.i % 3 - 1) * 0.35;
        return { x: 1, y: clamp((c.z - lane) * 0.8, -0.5, 0.5), down: false, pressed: !!ahead && c.y <= 0.01 };
      },
      step(dt) {
        if (Math.sin(T * 6) > 0) lampCol.set(0xff4a3a); else lampCol.set(0x5a1010);
        // the sea: it runs along the boat and never falls far behind the last one running; a shut door holds it for a while, then bursts
        const next = BULK.findIndex(b => b > S.fx), wall = next >= 0 && DOOR[next].k > 0.5 ? BULK[next] - 0.15 : null;
        if (wall != null && S.fx >= wall - 0.05) {
          S.fx = wall; if (S.hold < 0) S.hold = S.ds[next] === 'sealed' ? (next === BULK.length - 1 ? 1e9 : test ? 2.5 : 4) : 7; S.hold -= dt;
          if (S.hold <= 0 && !S.done) { DOOR[next].k = 0; S.ds[next] = 'gone'; S.hold = -1; big('IT BURST!', 'RUN!', 1.2, 'bad'); snd('sb-boom3', 'thud', 0.8); blast(BULK[next] + 0.3, 1, 0, 1.6, true); for (const c of C) if (Math.abs(c.x - BULK[next]) < 3) { c.stun = 0.3; c.vx += 5; } }
          else if (Math.random() < dt * 4) { jet(BULK[next] + 0.15, 0.4 + Math.random() * 1.5, -0.3 + Math.random() * 0.8, 1, 0, 0.6); snd('sb-metal2', 'thud', 0.15); }
        } else if (!S.done) {
          S.hold = -1; let tail = 1e9; for (const c of C) if (c.x > S.fx) tail = Math.min(tail, c.x); if (tail > 1e8) tail = S.fx;
          S.fx += S.v * dt * (st < 1.2 ? 0.6 : 1.0 + clamp((tail - S.fx - 4) * 0.5, 0, 2.8)); if (wall != null) S.fx = Math.min(S.fx, wall);
          if (Math.random() < dt * 30) { jet(S.fx, 0.2 + Math.random() * 1.6, -1 + Math.random() * 2.2, 1, 0, 0.9); } if (Math.random() < dt * 8) bubbles(S.fx - 0.4, 0.5, rnd() * 2 - 1, 2, { s: 0.2 });
          if (S.fx > BULK[BULK.length - 1] + 5 && ending < 0) { S.done = true; big('THE BOW IS WET', 'EVERYTHING IS WET', 1.6, 'bad'); earn(-3, 'NO DRY ROOM LEFT'); say('THE SKIPPER', 'Well. At least it is the same water everywhere.', 2.4); wrap(2.4); }
        }
        ROOMS.forEach((r, i) => { const full = S.fx >= r.x1 ? 2.1 : S.fx > r.x0 ? lerp(1.0, 1.8, clamp((S.fx - r.x0) / (r.x1 - r.x0), 0, 1)) : 0; LV[i] = ease(LV[i], full, 2.5, dt); }); floodX = S.fx;
        // everyone runs (and jumps)
        S.crankN.forEach((k, i) => { if (k && S.ds[i] === 'shut') S.crankT[i] += dt; });
        for (const c of C) {
          const o = crankable(c), d = o >= 0 ? -1 : sealable(c), CR = test ? 3 : 5 + 3 * hands(), SL = test ? 2 : 5;
          const cr = o >= 0 ? Math.min(S.crankN[o] / CR, S.crankT[o] / (test ? 0.3 : 1.9)) : 0; // (a rusty wheel: it takes its two seconds however many hands are on it)
          c.k.pb = o >= 0 && S.crankN[o] ? cr : d >= 0 && S.sealN[d] ? S.sealN[d] / SL : null;
          if (c.I.pressed && o >= 0) { S.crankN[o]++; c.k.tug = T + 0.35; snd('sb-metal2', 'click', 0.25); spark(BULK[o] - 0.1, 1 + Math.random() * 0.4, 0.3, 0.3, 0xffd23a, 0.08); }
          if (cr >= 1) { S.ds[o] = 'open'; DOOR[o].k = 0; earn(1.5, 'DOOR OPEN', c); snd('sb-hatch', 'thud', 0.7); tag(c, 'GO GO GO', 1); }
          else if (c.I.pressed && d >= 0) { S.sealN[d]++; c.k.tug = T + 0.35; DOOR[d].k = Math.min(0.45, S.sealN[d] / SL * 0.45); snd('sb-metal2', 'click', 0.25);
            if (S.sealN[d] >= SL) { DOOR[d].k = 1; S.ds[d] = 'sealed'; c.s.sealed++; earn(3, 'SEALED', c); big('SEALED!', '', 1, 'go'); snd('sb-door', 'thud', 0.9); CAM.shake = 0.3; if (d === BULK.length - 1) { S.done = true; earn(4, 'THE BOW IS DRY'); say('THE SKIPPER', 'Bow is dry! ...Why are we still going DOWN?', 2.6); wrap(2.4); } } }
          else if (c.I.pressed && c.y <= 0.01 && c.stun <= 0) { c.vy = 6.4; c.ch.st.squash = 0.6; }
          c.vy -= 20 * dt; c.y = Math.max(0, c.y + c.vy * dt); if (c.y <= 0) c.vy = 0;
          const x0 = c.x; walk(c, dt, { max: 4.8 });
          for (const j of JK) if (c.y < j.h - 0.05 && Math.abs(c.x - j.x) < 0.5 && Math.abs(c.z - 0.1) < 0.9) c.x = x0 <= j.x ? Math.min(c.x, j.x - 0.5) : Math.max(c.x, j.x + 0.5);
          if (c.x < S.fx - 0.4) c.x = Math.min(ease(c.x, S.fx - 0.4, 5, dt), S.fx); // the sea takes along whoever it catches
          if (c.x < S.fx && !c.s.soaked) { c.s.soaked = 1; tag(c, 'SOAKED!', 1.4); earn(-0.5, 'SOAKED'); blub(0.25); }
          pose(c, c.y > 0.05 ? 'air' : c.k.tug > T ? 'tug' : null); c.ch.root.position.y = c.y;
        }
        bump(); meter('THE SEA', clamp((S.fx - XS) / (XB - XS), 0, 1), { val: S.done ? '' : wall != null && S.fx >= wall - 0.1 ? 'THE DOOR IS HOLDING' : 'RUN!', cls: 'bad' });
        { const xs = crewXs(), ac = S.ds.findIndex(d => d === 'shut'), lead = C.find(c => crankable(c) >= 0), sl = C.find(c => sealable(c) >= 0); cutCam(xs.concat([S.fx + 1.5, Math.min(XB - 1, Math.max(...xs) + 2.5)]), { minW: 12 });
          // rings where hands are needed: yellow at the door to crank open, green behind the one to seal
          markAt(0, BULK[ac] - 0.75, 0.2, ac >= 0 && !S.done, lead ? 0xff9a3a : 0xffd23a); const si = sl ? sealable(sl) : -1; markAt(1, BULK[si] + 0.75, 0.2, si >= 0, 0x3dffb0); }
      },
      timeUp() { if (!S.done) { DOOR[BULK.length - 1].k = 1; say('THE SKIPPER', 'I sealed it myself. You are welcome.', 2); snd('sb-door', 'thud', 0.8); } wrap(2); },
      exit() { markAt(0, 0, 0, false); markAt(1, 0, 0, false); if (junk) junk.visible = false; floodX = null; C.forEach(c => c.k.pb = null); },
    };
    // the shut door this crew member stands at, to crank open
    function crankable(c) { return S !== sc.flood || S.done || !live(c) || c.y > 0.3 ? -1 : BULK.findIndex((bx, i) => S.ds[i] === 'shut' && c.x < bx && bx - c.x < 1.3); }
    // the open door this crew member can seal now: everyone is past it (or swimming already) and the sea is not
    function sealable(c) {
      if (S !== sc.flood || S.done) return -1;
      for (let i = BULK.length - 1; i >= 0; i--) { const bx = BULK[i]; if (S.ds[i] !== 'open' || S.fx > bx) continue; if (Math.abs(c.x - (bx + 0.7)) < 1.1 && C.every(o => !live(o) || o.x > bx + 0.35 || o.x < S.fx + 0.1)) return i; }
      return -1;
    }

    // ---------- 6. CRUSH DEPTH: sinking. Get to a red wheel and BLOW the tanks when the needle is in the green ----------
    const PERIOD = 2, CRUSH = 500, SAFE = 220;
    // the green moves after every second sweep. A press counts by what the screen showed a moment ago, too: a phone and a TV are both a little late
    const greenAt = t => greenOf(Math.floor(t / PERIOD)), onGreen = t => inGreen(needleAt(t, PERIOD), greenAt(t)) || inGreen(needleAt(Math.max(0, t - 0.13), PERIOD), greenAt(Math.max(0, t - 0.13)));
    const valveOf = c => { let b = -1, bd = 1.0; VALVES.forEach((v, i) => { const d = Math.abs(c.x - v.x); if (d < bd && c.z < 0.5) { bd = d; b = i; } }); return b; };
    sc.crush = {
      sets: ['cut', 'snow'],
      enter() {
        mood('cut'); hemi.intensity = 0.85; LV.fill(0.12); stage(); lineUp(ST0 + 0.4, ST1 - 0.4); S.depth = 360; S.vel = 0; S.wheel = VALVES.map(() => 0); S.breach = 0; S.safe = false; S.creakT = 1; S.cyc = -1;
        lightAt(0, 1, 0, 20, 70, [-4, 14, 12]); cutCam(crewXs(), { minW: 18 }); snap(); CAM.sway = 0.15;
        say('THE SKIPPER', 'We are sinking! Get on the red wheels and BLOW THE TANKS on my green!', 3);
      },
      pad(c) { const v = valveOf(c); return { kind: 'stick', hint: 'Run to a red wheel', buttons: [v >= 0 ? { label: 'BLOW!', sub: 'tap it on green' } : { label: 'BLOW!', sub: 'run to a red wheel first' }] }; },
      bot(c) {
        const v = VALVES[c.i % VALVES.length], s = toward(c, v.x + ((c.i / VALVES.length | 0) - 0.5) * 0.4, -0.55), at = valveOf(c) >= 0;
        const cyc = Math.floor(st / PERIOD);
        return { x: s.x, y: s.y, down: false, pressed: at && c.k.cyc !== cyc && (onGreen(st) ? Math.random() < 0.09 : Math.random() < 0.002) };
      },
      step(dt) {
        const nd = needleAt(st, PERIOD), cyc = Math.floor(st / PERIOD);
        if (!S.safe) { S.depth += dt * (6.5 + st * 0.1); }
        for (const c of C) {
          walk(c, dt); const v = valveOf(c); pose(c, c.k.tug > T ? 'tug' : null);
          if (c.I.pressed && v >= 0 && !S.safe && c.stun <= 0) {
            if (onGreen(st)) { if (c.k.cyc === cyc) continue; c.k.cyc = cyc; S.depth -= blowLift(n); S.wheel[v] += 2.2; c.s.blows++; earn(0.25, '', c); tag(c, 'BLOW!', 0.6); bubbles(VALVES[v].x, VALVES[v].y + 0.4, -0.9, 6, { s: 0.16, up: 3, sp: 2 }); ctx.noise({ dur: 0.35, vol: 0.1, f: 1800 }); c.k.tug = T + 0.5; }
            else { c.s.wrong++; c.stun = 0.5; c.k.cyc = cyc; { const z = greenAt(st), up = Math.floor(st / PERIOD) % 2 === 0; tag(c, (up ? nd < z[0] : nd > z[1]) ? 'TOO EARLY' : 'TOO LATE', 1.1); } for (let i = 0; i < 5; i++) smokeS.add({ x: VALVES[v].x, y: VALVES[v].y + 0.2, z: -0.8, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random(), vz: 2 + Math.random() * 2, life: 0.9, s0: 0.3, s1: 1.2, c0: 0xffffff, c1: 0xdde8e8, a: 0.7, drag: 1.5 }); ctx.noise({ dur: 0.5, vol: 0.12, f: 3200 }); }
          }
        }
        bump();
        S.wheel.forEach((w, i) => { S.wheel[i] = Math.max(0, w - dt * 3); });
        if (wheels) { VALVES.forEach((v, i) => { _o.position.set(v.x, v.y, VZ); _o.rotation.set(0, 0, (S['wr' + i] = (S['wr' + i] || 0) + S.wheel[i] * dt * 4)); _o.scale.setScalar(1); _o.updateMatrix(); wheels.setMatrixAt(i, _o.matrix); }); wheels.instanceMatrix.needsUpdate = true; }
        // the hull complains: creaks, popping rivets, and past crush depth, a breach
        const k = S.depth / CRUSH; S.creakT -= dt * (0.6 + k * 2);
        if (S.creakT <= 0) { S.creakT = 1; ctx.tone({ type: 'sawtooth', f0: 70 + rnd() * 30, f1: 40, dur: 0.6, vol: 0.05 }); if (k > 0.75) { const x = XS + 2 + rnd() * (XB - XS - 4), y = 1 + rnd() * 2; spray(x, y, hullZ(y) + 0.2, 3, 0x9aa2a5, { sp: 3, up: 2, s: 0.05 }); pow(x, y, hullZ(y) + 0.3, 'PING!', 'wht'); jet(x, y, hullZ(y) + 0.2, 0, 1, 0.6); CAM.shake = Math.max(CAM.shake, 0.3); } }
        if (S.depth >= CRUSH && !S.safe) { S.breach++; S.depth = 440; earn(-6, 'HULL BREACH'); big('HULL BREACH', 'TOO DEEP', 1.6, 'bad'); blast(rnd() * 20 - 10, 2, -1.8, 2.2, true); snd('sb-boom2', 'thud', 1); lampFlick = 1; for (const c of C) c.stun = 0.5; LV.forEach((_, i) => LV[i] = Math.min(1.2, LV[i] + 0.3)); }
        if (!S.safe && S.depth <= SAFE) { S.safe = true; earn(8, 'BLEW THE TANKS'); big('YOU DID IT', 'THE SUB IS RISING', 1.6, 'go'); snd('sb-win', 'ding', 0.6); say('THE SKIPPER', 'We are going up... into a cave? Why is the cave breathing?', 3); wrap(3); for (const c of C) c.k.tug = T + 3; }
        S.depth = Math.max(0, S.depth); lampFlick = Math.max(lampFlick, k > 0.85 && Math.random() < dt * 2 ? 0.2 : 0);
        meter(S.safe ? 'SAFE' : 'PRESS BLOW ON THE GREEN', 0, { zone: greenAt(st), needle: nd, val: S.safe ? 'RISING' : onGreen(st) ? 'NOW!' : '…', cls: onGreen(st) && !S.safe ? 'go' : '' });
        gauge(S.depth / CRUSH, `${Math.round(S.depth)} M`, 0.84);
        cutCam(crewXs(), { minW: 19, pad: 2.2 });
      },
      timeUp() { if (!S.safe) { S.safe = true; say('THE SKIPPER', 'I dropped the lead keel. We are lighter. We are also never getting it back.', 3); earn(-2, 'LOST THE KEEL'); } wrap(2.4); },
      exit() { gauge(null); },
    };

    // ---------- 7. LIGHTS OUT: on the bottom, power gone. Arms come out of the dark for the hull. Each phone is a flashlight: aim, HOLD to burn ----------
    let bigEye = null; const LR = 2.3; // how big a flashlight's spot is, in the water
    const _ray = new THREE.Raycaster(), _nd = new THREE.Vector2();
    function aimPoint(hx, hy, z = 0.6) { _nd.set(hx / innerWidth * 2 - 1, 1 - hy / innerHeight * 2); _ray.setFromCamera(_nd, camera); const o = _ray.ray.origin, d = _ray.ray.direction, t = Math.abs(d.z) > 1e-3 ? clamp((z - o.z) / d.z, 0, 80) : 20; return V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); }
    const SUBY = FLOORY + 1.75;
    const inView = p => Math.abs(p.x) < 9.6 && p.y < SUBY + 5.4;
    function newCreep() {
      const sd = S.side = -(S.side || 1), top = rnd() < 0.35, gx = (rnd() - 0.5) * 13, gy = SUBY + (rnd() - 0.3) * 2.2;
      const b = top ? V(gx * 1.4, SUBY + 15, -5) : V(sd * 24, SUBY + rnd() * 6, -6 + rnd() * 3);
      S.creeps.push({ b, tip: b.clone().lerp(V(gx, gy, 1.2), 0.08), goal: V(gx, gy + (rnd() - 0.5) * 0.6, 1.25), hp: test ? 0.5 : 1.6 + n * 0.26, st: 'creep', t: 0, ph: rnd() * 6, by: new Map(), sp: (test ? 3 : 1.4) + rnd() * 0.5 });
    }
    // a flashlight's beam: from that crew member's porthole to where they point, all in one draw call
    const beams = new THREE.InstancedMesh(keep(cyl(1, 0.06, 1, 14, true).translate(0, 0.5, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })), 7); beams.frustumCulled = false; beams.visible = false; scene.add(beams); C.forEach((c, i) => beams.setColorAt(i, _c.set(c.col))); let nBeam = 0;
    function beam(c, p) { _a.set(lerp(-4.4, 4.4, n > 1 ? c.i / (n - 1) : 0.5), SUBY + 0.35, 1.3); _b.copy(p).sub(_a); const len = _b.length() || 1; _o.position.copy(_a); _o.quaternion.setFromUnitVectors(_w.set(0, 1, 0), _b.divideScalar(len)); _o.scale.set(LR * 0.8, len, LR * 0.8); _o.updateMatrix(); beams.setMatrixAt(nBeam, _o.matrix); beams.setColorAt(nBeam++, _c.set(c.col).lerp(_tc.set(0xfff2d0), 0.5)); }
    sc.dark = {
      sets: ['deep', 'sub', 'snow'],
      enter() {
        mood('dark'); tagsOn = false; C.forEach(c => { c.ch.root.visible = false; c.st = 'in'; }); paintDeep(-deepZ);
        subOut.rotation.order = 'XYZ'; subOut.position.set(0, SUBY, 0); subOut.rotation.set(0.05, 0, 0.03); subOut.userData.beam.visible = false;
        crosshairs(true, 'torch'); S.creeps = []; S.spawnT = 0.5; S.burnt = 0; S.cost = 0; S.angry = false; S.eye = null; S.eyeAt = test ? 99 : S.len * 0.45; S.grip = 0;
        lightAt(0, SUBY, 0, 16, 60, [-2, 14, 8]); aim(V(0, SUBY + 3, 21), V(0, SUBY + 0.6, 0), 3); CAM.wfov = 44; CAM.sway = 0.1;
        say('THE SKIPPER', 'Power is gone. Flashlights. Whatever is out there, it does not like light.', 3);
        for (let i = 0; i < Math.min(2, n); i++) newCreep();
      },
      noPush: true,
      pad() { return { kind: 'stick', hint: 'Aim your flashlight', buttons: [{ label: 'LIGHT!', sub: 'hold it on a tentacle' }] }; },
      bot(c) {
        const tgs = S.creeps.filter(k => k.st !== 'flee').map(k => k.tip).sort((a, b) => a.x - b.x); if (S.eye && S.eye.open) for (let j = 0; j < S.eye.need; j++) tgs.unshift(S.eye.p);
        if (!tgs.length) return ZERO; const p = tgs[c.i % tgs.length], tg = toScreen(p.x, p.y, p.z); const H = innerHeight, dx = tg.x - c.hx, dy = tg.y - c.hy, w = Math.sin(T * 2 + c.i) * 0.15;
        return { x: clamp(dx / (H * 0.1), -1, 1) + w, y: clamp(-dy / (H * 0.1), -1, 1), down: Math.hypot(dx, dy) < H * 0.09, pressed: false };
      },
      step(dt) {
        const W = innerWidth, H = innerHeight, spots = [], few = 1 / Math.max(1, C.filter(c => c.I.down).length * 0.6), dim = few * Math.min(1, dt / 0.04); // (seven lights on one spot would burn the picture white, and so would a fast TV, which lays more of them over each other)
        for (const c of C) {
          { const m = Math.min(1, Math.hypot(c.I.x, c.I.y)), v = Math.pow(m, 0.6) * 1.05 * H * dt; c.hx = clamp(c.hx + c.I.x * v, W * 0.03, W * 0.97); c.hy = clamp(c.hy - c.I.y * v, H * 0.1, H * 0.88); } // (a light thumb aims finely)
          c.xh.style.transform = `translate(${c.hx.toFixed(1)}px,${c.hy.toFixed(1)}px)`; c.xh.classList.toggle('on', !!c.I.down);
          if (c.I.down) { const p = aimPoint(c.hx, c.hy); spots.push({ c, p }); beam(c, p); glowS.add({ x: p.x, y: p.y, z: p.z, life: 0.07, s0: LR * 2.6, s1: LR * 2.6, c0: c.col, c1: c.col, a: 0.32 * dim, drag: 0, fade: 0.9, still: true }); glowS.add({ x: p.x, y: p.y, z: p.z + 0.1, life: 0.07, s0: LR * 1.2, s1: LR * 1.2, c0: 0xfff6d8, c1: 0xfff6d8, a: 0.4 * dim, drag: 0, fade: 0.9, still: true }); }
        }
        beams.count = nBeam; beams.visible = nBeam > 0; beams.material.opacity = 0.085 * Math.sqrt(few); beams.instanceMatrix.needsUpdate = true; if (beams.instanceColor) beams.instanceColor.needsUpdate = true; nBeam = 0;
        // the sub's emergency lights blink red
        if (Math.sin(T * 4) > 0.6) for (const x of [-5, 0, 5]) glowS.add({ x, y: SUBY + 1.4, z: 1.3, life: 0.06, s0: 0.9, s1: 0.9, c0: 0xff2a2a, c1: 0xff2a2a, a: 0.9, drag: 0, fade: 0.9, still: true });
        // (they come quickly to the edge of the picture, and creep from there)
        // the arms: creep to the hull, hold on (and squeeze), and burn in the light
        S.spawnT -= dt; const cap = Math.min(7, 2 + Math.ceil(n * 0.6)) + (S.angry ? 2 : 0);
        if (S.spawnT <= 0 && S.creeps.filter(k => k.st !== 'flee').length < cap && st < S.len - 2) { newCreep(); S.spawnT = (test ? 1.4 : 3.2 - n * 0.24) + rnd() * 1.2 - (S.angry ? 0.6 : 0); }
        let grips = 0;
        for (let j = S.creeps.length - 1; j >= 0; j--) {
          const k = S.creeps[j]; k.t += dt;
          if (k.st === 'creep') { const d = k.tip.distanceTo(k.goal); if (d < 0.2) { k.st = 'grip'; k.t = 0; snd('sb-soft', 'thud', 0.5); CAM.shake = 0.3; pow(k.goal.x, k.goal.y + 0.4, k.goal.z, 'SQUELCH', 'red'); } else k.tip.addScaledVector(_a.copy(k.goal).sub(k.tip).normalize(), Math.min(d, k.sp * dt * (inView(k.tip) ? 1 : 3.5))); }
          else if (k.st === 'grip') { grips++; k.tip.copy(k.goal).add(_a.set(Math.sin(T * 3 + k.ph) * 0.15, Math.cos(T * 2.3 + k.ph) * 0.1, 0)); }
          else if (k.st === 'flee') { k.tip.lerp(k.b, Math.min(1, dt * 2.5)); if (k.tip.distanceTo(k.b) < 2) { S.creeps.splice(j, 1); continue; } }
          if (k.st !== 'flee') {
            let lit = 0; if (inView(k.tip)) for (const s of spots) if (Math.hypot(s.p.x - k.tip.x, s.p.y - k.tip.y) < LR * 0.85) { lit++; k.by.set(s.c, (k.by.get(s.c) || 0) + dt); }
            if (lit) { k.hp -= dt * lit; if (Math.random() < dt * 18) fireS.add({ x: k.tip.x, y: k.tip.y, z: k.tip.z + 0.4, vy: 1.5, life: 0.4, s0: 0.3, s1: 0.8, c0: 0xffe0a0, c1: 0xff4a2a, a: 0.8, drag: 1 }); if (Math.random() < dt * 4) ctx.noise({ dur: 0.15, vol: 0.04, f: 4200 }); }
            if (k.hp <= 0) { k.st = 'flee'; S.burnt++; let best = null, bt = 0; for (const [c, t] of k.by) { c.s.burns++; if (t > bt) { bt = t; best = c; } } earn(1.5, 'BURNED', best); pow(k.tip.x, k.tip.y + 0.6, k.tip.z, ['SIZZLE!', 'SKREEE!', 'TSSSS!'][(rnd() * 3) | 0]); snd('sb-zap', 'click', 0.4); bubbles(k.tip.x, k.tip.y, k.tip.z, 8, { s: 0.2, sp: 2 }); }
          }
          const mid = _b.copy(k.b).lerp(k.tip, 0.5); mid.y += 2.5; mid.z -= 1;
          arm({ b: k.b, c: mid.clone(), t: k.tip, r0: 0.6, r1: 0.12, wave: k.st === 'grip' ? 0.15 : 0.5, w: V(0, 1, 0.3), ph: k.ph, col: 0xb23a5a, tipGlow: true, litAt: p => { let l = 0.3 + (k.st === 'grip' ? 0.08 : 0); for (const s of spots) { const d = Math.hypot(s.p.x - p.x, s.p.y - p.y); if (d < LR) l = Math.max(l, 1.25 - d / LR * 0.6); } return l; } });
        }
        if (grips) { S.grip += dt * grips; const cost = Math.min(0.3 * grips * dt, Math.max(0, 9 - S.cost)); S.cost += cost; earn(-cost, ''); if (Math.random() < dt * grips * 0.6) { ctx.tone({ type: 'sawtooth', f0: 60, f1: 40, dur: 0.5, vol: 0.05 }); CAM.shake = Math.max(CAM.shake, 0.25); } }
        meter('ARMS ON THE HULL', grips / 4, { val: grips ? `${grips} holding on` : 'clear', cls: grips >= 3 ? 'bad' : '' });
        // the eye: it opens in the dark. Light it up with enough flashlights at once and it blinks first
        if (!S.eye && st >= S.eyeAt) { S.eye = { p: V((rnd() - 0.5) * 12, SUBY + 5.5, -14), t: 0, open: true, burn: 0, need: Math.max(1, Math.ceil(hands() * 0.4)), who: new Set() }; big('AN EYE', `HOLD ${S.eye.need} LIGHT${S.eye.need > 1 ? 'S' : ''} ON IT`, 1.6, 'bad'); say('THE SKIPPER', 'Is that... an EYE? Light it up! All of you!', 2.6); snd('sb-comp', 'click', 0.4);
          if (!bigEye) { bigEye = new THREE.Mesh(keep(eyesGeo()), kEyes.material); scene.add(bigEye); } }
        if (S.eye) {
          const e = S.eye; e.t += dt; bigEye.visible = true; bigEye.position.copy(e.p).add(_a.set(0, 0, 0)); bigEye.position.x -= 0.55 * 9; bigEye.scale.set(9, 9 * (e.open ? Math.min(1, e.t * 2) : Math.max(0.02, 1 - (e.t - e.shutT) * 4)), 9);
          if (e.open) {
            const ep = toScreen(e.p.x, e.p.y, e.p.z); let k = 0; for (const c of C) if (c.I.down && Math.hypot(c.hx - ep.x, c.hy - ep.y) < innerHeight * 0.16) { k++; e.who.add(c); }
            if (k >= e.need) e.burn += dt; if (e.burn > (test ? 0.4 : 1.4)) { e.open = false; e.shutT = e.t; earn(6, 'IT BLINKED'); big('IT BLINKED', '', 1.4, 'gold'); for (const c of e.who) c.s.pts += 1; snd('sb-win', 'ding', 0.5); }
            else if (e.t > 7) { e.open = false; e.shutT = e.t; S.angry = true; say('THE SKIPPER', 'It saw us. It is angry now.', 2); }
            meter('THE EYE', e.burn / 1.4, { val: `${k}/${e.need} lights`, cls: 'go' });
          } else if (e.t - e.shutT > 0.4) { bigEye.visible = false; S.eye = null; S.eyeAt = st + 99; }
        }
        CAM.wt.set(0, SUBY + 0.6, 0);
      },
      timeUp() { say('THE SKIPPER', 'They are letting go... no. NO. They are coming THROUGH!', 2.4); for (const k of S.creeps) k.st = 'flee'; wrap(2.2); },
      exit() { crosshairs(false); beams.visible = false; if (bigEye) bigEye.visible = false; subOut.userData.beam.visible = true; C.forEach(c => { c.ch.root.visible = true; c.st = ''; }); },
    };

    // ---------- 8. BOARDED: arms punch through the hull. They rear up, slam down and grab. PUNCH them out; if you're grabbed, WRIGGLE ----------
    const HOLEX = [-8.6, -6.0, -2.6, 0.7, 4.3, 6.2, 8.0];
    function newGrab() {
      const used = S.arms.filter(a => a.st !== 'gone').map(a => a.hx); let free = HOLEX.filter(x => !used.includes(x) && !S.done.includes(x)); if (!free.length) free = HOLEX.filter(x => !used.includes(x)); // no wall left: through a patch
      if (!free.length) return false;
      const hx = free[(rnd() * free.length) | 0], hy = 1.45, hz = hullZ(hy) + 0.05;
      S.arms.push({ hx, hy, hz, tip: V(hx, hy, hz), aim: V(hx, 1.6, 0.2), st: 'burst', t: 0, hp: (test ? 2 : 4 + Math.floor(n / 3)), tg: null, held: null, ph: rnd() * 6, k: 0, hit: 0 });
      if (!S.holes.some(h => h.x === hx)) S.holes.push({ x: hx, y: hy, z: hz }); paintHoles(); for (let i = PATCH.length - 1; i >= 0; i--) if (PATCH[i].x === hx) PATCH.splice(i, 1); paintPatches();
      blast(hx, hy, hz + 0.3, 1.5, true); spray(hx, hy, hz + 0.3, 12, [0x9aa2a5, 0x5d6a6e, 0x2d4446], { sp: 5, up: 3, s: 0.09 }); snd('sb-metal', 'thud', 1); snd('sb-boom3', 'thud', 0.5); CAM.shake = 0.6; return true;
    }
    function paintHoles() { if (!holes) return; S.holes.forEach((h, i) => { _o.position.set(h.x, h.y, h.z + 0.02); _o.rotation.set(0, 0, i); _o.scale.setScalar(1); _o.updateMatrix(); holes.setMatrixAt(i, _o.matrix); }); holes.count = S.holes.length; holes.instanceMatrix.needsUpdate = true; }
    // how close a crew member is to an arm (to its nearest ball)
    function armDist(a, x, y, z) { let bd = 1e9; for (let i = 3; i < 14; i++) { armAt(a.draw, i / 13, _a); const d = Math.hypot(_a.x - x, _a.y - y, _a.z - z); if (d < bd) bd = d; } return bd; }
    sc.board = {
      sets: ['cut'],
      enter() {
        mood('red'); hemi.intensity = 0.8; lampCol.set(0xff7a6a); LV.fill(0.12); stage(); PATCH.length = 0; paintPatches();
        lineUp(ST0 + 1, ST1 - 1); ringsOn = true; S.arms = []; S.holes = []; S.done = []; S.left = test ? 2 : 3 + n; S.spawnT = 0.6; S.kos = 0; paintHoles();
        lightAt(0, 1, 0, 20, 70, [-4, 14, 12]); cutCam(crewXs()); snap(); CAM.sway = 0.08;
        say('THE SKIPPER', 'They are IN! Punch them! PUNCH THE CALAMARI!', 2.6);
      },
      pad(c) { return c.st === 'held' ? { kind: 'stick', hint: 'You are grabbed!', buttons: [{ label: 'WRIGGLE!', sub: 'mash it' }] } : c.st === 'out' ? { kind: 'wait', title: 'DRAGGED OUTSIDE', body: 'You are back in the next scene.' } : { kind: 'stick', hint: 'Move', buttons: [{ label: 'PUNCH!', sub: 'stand close and tap' }] }; },
      bot(c) {
        if (c.st === 'held') return { x: 0, y: 0, down: false, pressed: Math.random() < 0.3 };
        const rear = S.arms.find(a => a.st === 'rear' && a.tg === c); if (rear) { const s = toward(c, c.x + (c.x > rear.aim.x ? 2 : -2), c.z > 0.3 ? -0.6 : 1.0); return { ...s, down: false, pressed: false }; }
        let best = null, bd = 1e9; for (const a of S.arms) { if (a.st === 'gone' || a.st === 'flee') continue; const p = a.st === 'stuck' || a.st === 'drag' ? a.tip : _b.copy(a.tip).lerp(V(a.hx, a.hy, a.hz), 0.4); const d = Math.hypot(p.x - c.x, p.z - c.z) - (a.held ? 3 : 0) - (a.st === 'stuck' ? 2 : 0); if (d < bd) { bd = d; best = { a, p: p.clone() }; } }
        if (!best) return ZERO; const s = toward(c, best.p.x + (c.x < best.p.x ? -0.5 : 0.5), clamp(best.p.z, -0.6, 0.8));
        return { x: s.x, y: s.y, down: false, pressed: armDist(best.a, c.x, 1.0, c.z) < 1.3 && Math.random() < 0.35 };
      },
      step(dt) {
        S.spawnT -= dt; const cap = Math.min(3, 1 + Math.ceil(n / 3));
        if (S.left > 0 && S.spawnT <= 0 && S.arms.filter(a => a.st !== 'gone').length < cap) { if (newGrab()) S.left--; S.spawnT = test ? 0.8 : 2.2 + rnd(); }
        for (const c of C) {
          if (c.st === 'out') { c.ch.root.visible = false; if (T > c.k.outT && ending < 0) { c.st = 'walk'; c.x = 0.5; c.z = 0.3; c.y = 0; c.vx = c.vz = 0; c.stun = 0.5; c.ch.root.visible = true; c.ch.st.squash = 1; tag(c, 'FLUSHED BACK IN', 1.8); jet(0.5, 3, -0.2, 0, 0.3, 2); spray(0.5, 2.6, 0.2, 10, [0x2b8fbf, 0xffffff], { sp: 4, up: 1, s: 0.08 }); blub(0.3); pad(c); } continue; }
          if (c.st === 'held') { const a = S.arms.find(a => a.held === c); if (!a) { c.st = 'walk'; continue; } c.x = a.tip.x; c.z = a.tip.z; c.y = Math.max(0, a.tip.y - 1.3); c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, T * 3, Math.sin(T * 8) * 0.3); c.ch.st.move = 'panic';
            if (c.I.pressed) { c.k.wr = (c.k.wr || 0) + 1; c.ch.st.squash = 0.4; tag(c, 'WRIGGLE', 0.4); if (c.k.wr >= (test ? 2 : 7)) { a.held = null; a.st = 'stuck'; a.t = 0; c.st = 'walk'; c.y = 0; c.stun = 0.3; c.k.wr = 0; c.ch.root.rotation.set(0, 0, 0); tag(c, 'FREE!', 1.2); earn(1, 'WRIGGLED FREE', c); pad(c); } }
            continue; }
          walk(c, dt); c.y = 0;
          if (c.I.pressed && c.stun <= 0) { // a punch: the arm in reach takes it
            c.k.pT = T; let hitA = null, bd = 1.3; for (const a of S.arms) { if (a.st === 'gone' || a.st === 'flee' || a.st === 'burst') continue; const d = armDist(a, c.x + Math.sin(c.face) * 0.4, 1.0, c.z + Math.cos(c.face) * 0.4); if (d < bd) { bd = d; hitA = a; } }
            if (hitA) { c.face = Math.atan2(hitA.tip.x - c.x, hitA.tip.z - c.z); const dmg = hitA.st === 'stuck' ? 2 : 1; hitA.hp -= dmg; hitA.hit = 0.2; smack(0.6); pow(hitA.tip.x, hitA.tip.y + 0.6, hitA.tip.z, dmg > 1 ? 'CRITICAL!' : undefined); spark(c.x + Math.sin(c.face) * 0.6, 1.1, c.z + Math.cos(c.face) * 0.6, 0.5, 0xffffff, 0.08); spray(c.x + Math.sin(c.face) * 0.6, 1.1, c.z, 3, [0xb23a5a, 0x6e1838], { sp: 2, up: 2, s: 0.06 }); c.k.last = hitA;
              if (hitA.hp <= 0) { hitA.st = 'flee'; hitA.t = 0; S.kos++; c.s.kos++; earn(2, 'TENTACLE KO', c); big('KO!', '', 0.8, 'gold'); if (hitA.held) { const h = hitA.held; hitA.held = null; h.st = 'walk'; h.y = 0; h.ch.root.rotation.set(0, 0, 0); c.s.freed++; earn(1.5, 'SAVED ' + h.seat.name, c); tag(h, 'SAVED', 1.2); pad(h); } } }
            else whoosh(0.05, 1500, 0.15);
          }
          pose(c, c.k.pT > T - 0.25 ? 'stomp' : null);
        }
        bump();
        // the arms: burst in, pick somebody, rear up over them (a ring warns where), slam down, and drag whoever is under it to the hole
        for (const a of S.arms) {
          a.t += dt; a.hit = Math.max(0, a.hit - dt); const H0 = V(a.hx, a.hy, a.hz);
          if (a.st === 'burst') { a.k = Math.min(1, a.k + dt * 3); a.tip.lerpVectors(H0, a.aim, a.k); if (a.k >= 1) { a.st = 'hunt'; a.t = 0; } }
          else if (a.st === 'hunt') {
            if (!a.tg || !live(a.tg) || a.tg.st === 'held') { let b = null, bd = 9; for (const c of C) { if (!live(c) || c.st === 'held' || S.arms.some(o => o !== a && o.tg === c)) continue; const d = Math.hypot(c.x - a.hx, c.z - 0); if (d < bd) { bd = d; b = c; } } a.tg = b; }
            const tx = a.tg ? a.tg.x : a.hx + Math.sin(T + a.ph) * 2, tz = a.tg ? a.tg.z : 0.2; a.tip.x = ease(a.tip.x, tx, 2, dt); a.tip.z = ease(a.tip.z, tz, 2, dt); a.tip.y = ease(a.tip.y, 2.2 + Math.sin(T * 2 + a.ph) * 0.3, 3, dt);
            if (a.tg && a.t > (test ? 0.6 : 1.4) && Math.hypot(a.tip.x - a.tg.x, a.tip.z - a.tg.z) < 1.2) { a.st = 'rear'; a.t = 0; a.aim.set(a.tg.x, 0, a.tg.z); tag(a.tg, 'LOOK OUT', 1); }
          } else if (a.st === 'rear') { a.tip.x = ease(a.tip.x, a.aim.x, 6, dt); a.tip.z = ease(a.tip.z, a.aim.z, 6, dt); a.tip.y = ease(a.tip.y, 3.1, 5, dt); if (a.t > (test ? 0.5 : 1.0)) { a.st = 'slam'; a.t = 0; } }
          else if (a.st === 'slam') { a.tip.y = Math.max(0.35, a.tip.y - dt * 22); if (a.tip.y <= 0.36) { CAM.shake = Math.max(CAM.shake, 0.5); snd('sb-soft', 'thud', 0.8); shock(a.tip.x, 0.05, a.tip.z, 1.2); spray(a.tip.x, 0.2, a.tip.z, 6, [0x2b8fbf, 0xffffff], { sp: 3, up: 3, s: 0.06 });
              let got = null; for (const c of C) if (live(c) && c.st !== 'held' && c.stun <= 0.2 && Math.hypot(c.x - a.aim.x, c.z - a.aim.z) < 0.85) { got = c; break; }
              if (got) { a.held = got; got.st = 'held'; got.k.wr = 0; got.s.grabbed++; a.st = 'drag'; a.t = 0; tag(got, 'GRABBED!', 1.4); ctx.vibrate(got.seat, 200); pad(got); say(got.seat.name, 'IT HAS ME! IT HAS ME!', 1.6); }
              else { a.st = 'stuck'; a.t = 0; pow(a.tip.x, 0.8, a.tip.z, 'MISSED!', 'wht'); } } }
          else if (a.st === 'stuck') { a.tip.y = 0.35 + Math.sin(T * 12) * 0.03; if (a.t > 1.6) { a.st = 'hunt'; a.t = 0; a.tg = null; } }
          else if (a.st === 'drag') { a.tip.lerp(_b.set(a.hx, 1.7, a.hz + 0.3), Math.min(1, dt * (test ? 0.6 : 0.28))); a.tip.y = ease(a.tip.y, 2.2, 3, dt);
            if (a.tip.distanceTo(_b.set(a.hx, 1.7, a.hz + 0.3)) < 0.45 && a.held) { const h = a.held; a.held = null; h.st = 'out'; h.k.outT = T + 6; h.s.dragged = 1; earn(-2, 'DRAGGED OUT'); big(h.seat.name, 'DRAGGED OUTSIDE', 1.4, 'bad'); pad(h); a.st = 'flee'; a.t = 0; S.done.push(a.hx); } }
          else if (a.st === 'flee') { a.k = Math.max(0, a.k - dt * 2); a.tip.lerp(H0, Math.min(1, dt * 5)); if (a.k <= 0 || a.t > 1.2) { a.st = 'gone'; PATCH.push({ x: a.hx, y: a.hy, z: a.hz + 0.06, col: 0x9aa2a5, r: rnd() - 0.5, s: 2.6 }); paintPatches(); S.done.push(a.hx); snd('sb-metal2', 'thud', 0.4); } }
          { const on = a.st === 'rear', i = on ? S.arms.filter(o => o.st === 'rear').indexOf(a) : -1; if (on && i < 3) markAt(i, a.aim.x, a.aim.z, true, 0xff3b30); }
          const base = V(a.hx, a.hy, a.hz - 1.2), bend = _b.copy(H0).lerp(a.tip, 0.5); bend.y += 1.0; bend.z += 0.3;
          a.draw = { b: base, c: bend.clone(), t: a.tip.clone(), r0: 0.42, r1: 0.12, wave: a.st === 'hunt' ? 0.3 : 0.1, w: V(0, 1, 0), ph: a.ph, col: a.hit > 0 ? 0xffffff : 0xb23a5a, tipGlow: a.st === 'rear', lit: 1, k: 1 };
          if (a.st !== 'gone') arm(a.draw);
          if (a.st !== 'burst' && a.st !== 'gone' && Math.random() < dt * 2) jet(a.hx, a.hy - 0.5, a.hz + 0.2, (Math.random() - 0.5), 1, 0.7);
        }
        for (let i = S.arms.filter(a => a.st === 'rear').length; i < 3; i++) markAt(i, 0, 0, false); // a ring for every arm that is about to come down
        if (S.left <= 0 && S.arms.length && S.arms.every(a => a.st === 'gone') && ending < 0) { earn(3, 'BOAT CLEARED'); big('THEY LET GO', '', 1.4, 'go'); say('THE SKIPPER', 'They let go. Which means the big one is coming herself.', 2.6); wrap(2.6); }
        meter('ARMS LEFT', (S.left + S.arms.filter(a => a.st !== 'gone').length) / (test ? 2 : 3 + n), { val: `${S.kos} KO`, cls: 'bad' });
        cutCam(crewXs().concat(S.arms.filter(a => a.st !== 'gone').map(a => a.tip.x)), { minW: 13 });
      },
      timeUp() { for (const a of S.arms) if (a.st !== 'gone') { a.st = 'flee'; a.t = 0; if (a.held) { const h = a.held; a.held = null; h.st = 'walk'; } } say('THE SKIPPER', 'Hold on to something. Here she comes.', 2); wrap(2.2); },
      exit() { for (let i = 0; i < 3; i++) markAt(i, 0, 0, false); ringsOn = false; },
    };

    // ---------- 9. THE KRAKEN: everyone steers, everyone fires. Hit the eyes, dodge the swipes, shake loose, then ALL TUBES on the mark ----------
    const KZ = -38, KS = 9, EYER = 2.2; let laneM = null;
    const kEye = sd => V(krak.position.x + sd * 0.55 * KS, krak.position.y - 0.12 * KS, KZ + 0.78 * KS);
    sc.kraken = {
      sets: ['deep', 'lair', 'sub', 'kraken', 'snow'],
      enter() {
        mood('lair'); tagsOn = false; C.forEach(c => { c.ch.root.visible = false; c.st = 'in'; c.k.cd = 0; }); tubes(true); torpMesh(); TP.length = 0; paintDeep(-deepZ);
        S.sx = 0; S.sy = 0; S.vx = S.vy = 0; S.spin = 0; S.hp = S.hp0 = test ? 6 : 30 + 11 * n; S.atk = null; S.atkT = test ? 1.5 : 3.5; S.open = 1; S.flinch = 0; S.held = false; S.fin = null; S.grabs = 0; S.inkT = 0;
        krak.position.set(0, FLOORY + 11, KZ); krak.scale.setScalar(KS); krak.rotation.set(0, 0, 0); kMaw.material.opacity = 0;
        if (!laneM) { laneM = new THREE.Mesh(keep(new THREE.PlaneGeometry(40, 4.2)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))); laneM.position.z = -3; scene.add(laneM); }
        lightAt(0, 0, -16, 34, 120, [-6, 26, 10]); subCam(); CAM.wfov = 55; snap(); hpBar('THE KRAKEN', 1);
        say('THE SKIPPER', 'That is not a cave. That is HER. Every tube! Aim for the eyes!', 3); ctx.tone({ type: 'sawtooth', f0: 70, f1: 40, dur: 1.6, vol: 0.08 });
      },
      noPush: true,
      pad() { return { kind: 'stick', hint: S.held ? 'Mash SHAKE' : 'Steer together', buttons: [S.held ? { label: 'SHAKE!', sub: 'mash it' } : S.fin && S.fin.ph === 'now' ? { label: 'FIRE NOW!', sub: 'everyone together' } : S.fin ? { label: 'WAIT…', sub: 'fire when it says NOW' } : { label: 'FIRE!', sub: 'shoot the eyes' }] }; },
      bot(c) {
        if (S.held) return { x: Math.sin(T * 20 + c.i) , y: 0, down: false, pressed: Math.random() < 0.35 };
        if (S.fin) return { x: 0, y: 0, down: false, pressed: S.fin.ph === 'now' && !S.fin.got.has(c) && Math.random() < 0.25 };
        let tx = 0, ty = 0; const a = S.atk;
        if (a && a.k === 'swipe') { ty = a.high ? -3.5 : 3; tx = S.sx; }
        else { const sd = c.i % 2 ? 1 : -1, e = kEye(sd); tx = S.open > 0.5 ? e.x : 0; ty = S.open > 0.5 ? e.y : krak.position.y - 3; }
        const dx = tx - S.sx, dy = ty - S.sy, w = Math.sin(T * 0.8 + c.i * 1.7) * 0.25;
        return { x: clamp(dx / 3, -1, 1) + w, y: clamp(dy / 2, -1, 1), down: false, pressed: st >= (c.k.cd ?? 0) && Math.abs(dx) < 2.5 && Math.abs(dy) < 2 && Math.random() < 0.5 };
      },
      step(dt) {
        const RL = test ? 0.6 : 2.0; S.spin *= Math.exp(-dt * 3);
        if (!S.fin) steerSub(dt, { lim: [9, -5, 4.5] }); else { S.sx = ease(S.sx, 0, 1.5, dt); S.sy = ease(S.sy, krak.position.y - 0.5 * KS - 0.5, 1, dt); subOut.position.set(S.sx, S.sy, SUBZ - (S.fin.pull || 0)); subOut.userData.prop.rotation.x += dt * 20; }
        // the kraken breathes, sways, and blinks after it is hit in the eye
        S.flinch = Math.max(0, S.flinch - dt); const inked = S.inkT > 0; S.open = ease(S.open, S.flinch > 0 || inked ? 0.05 : 1, 8, dt);
        krak.position.x = Math.sin(T * 0.4) * 2.5; krak.position.y = FLOORY + 11 + Math.sin(T * 0.7) * 0.8; krak.rotation.set(Math.sin(T * 0.6) * 0.05, Math.sin(T * 0.4) * 0.12, Math.sin(T * 0.5) * 0.04); kMantle.scale.set(1 + Math.sin(T * 1.6) * 0.03, 1 - Math.sin(T * 1.6) * 0.02, 1);
        kEyes.scale.set(1, Math.max(0.05, S.open), 1); kEyes.material.color.set(S.flinch > 0 ? 0xff6a4a : 0xffffff);
        // her arms: eight, around the skirt. Idle ones wave in front; one may swipe; two may grab
        const a = S.atk, base = i => { const an = -PI * 0.1 + (i / 7) * PI * 1.2; return V(krak.position.x + Math.cos(an) * 0.85 * KS * 0.9, krak.position.y - 0.55 * KS, KZ + 0.2 * KS + Math.sin(an) * 0.4 * KS); };
        for (let i = 0; i < 8; i++) {
          const b = base(i), sd = i < 4 ? -1 : 1, sw = (i % 4) / 3;
          let tip = V(b.x + sd * (8 + sw * 10) + Math.sin(T * 0.9 + i) * 3, b.y - 6 + Math.sin(T * 1.2 + i * 1.7) * 4, b.z + 14 + sw * 8 + Math.cos(T * 0.8 + i) * 3), wave = 1.2;
          if (a && a.k === 'swipe' && i === a.arm) { const y = a.high ? 2.6 : -2.6; if (a.ph === 'warn') { tip = V(a.side * 22, y + 4 + Math.sin(T * 6) * 0.6, -2); wave = 0.6; } else { const u = clamp(a.t / 0.55, 0, 1); tip = V(lerp(a.side * 22, -a.side * 22, u), y, -1); wave = 0.4; } }
          if (S.held && (i === 3 || i === 4)) { const an = T * 2 + i * PI; tip = V(S.sx + Math.cos(an) * 2.2, S.sy + Math.sin(an) * 2.2, SUBZ + (i === 3 ? 2 : -3)); wave = 0.5; }
          const mid = _b.copy(b).lerp(tip, 0.5); mid.y += 4; mid.z += 2;
          arm({ b, c: mid.clone(), t: tip, r0: 1.5, r1: 0.25, wave, w: V(0, 1, 0), ph: i * 1.3, col: 0xb23a5a, lit: 1 });
        }
        // the attacks
        if (!S.fin) {
          if (!a) { S.atkT -= dt; if (S.atkT <= 0) { const pool = ['swipe', 'swipe', ...(S.hp < S.hp0 * 0.8 ? ['ink'] : []), ...(S.hp < S.hp0 * 0.6 && S.grabs < 2 ? ['grab'] : [])], k = pool[(rnd() * pool.length) | 0];
              if (k === 'swipe') { S.atk = { k, ph: 'warn', t: 0, high: rnd() < 0.5, side: rnd() < 0.5 ? -1 : 1, arm: rnd() < 0.5 ? 2 : 5 }; big(S.atk.high ? 'SWIPE HIGH' : 'SWIPE LOW', S.atk.high ? 'GO DOWN!' : 'GO UP!', 1.2, 'bad'); ctx.tone({ type: 'sawtooth', f0: 120, f1: 60, dur: 0.8, vol: 0.06 }); }
              else if (k === 'ink') { S.atk = { k, t: 0 }; S.inkT = 3.4; el.ink.style.opacity = 0.92; big('INK!', 'KEEP SHOOTING', 1, 'bad'); blub(0.3); for (let j = 0; j < 14; j++) smokeS.add({ x: S.sx + (Math.random() - 0.5) * 10, y: S.sy + (Math.random() - 0.5) * 6, z: -6 - Math.random() * 10, vx: (Math.random() - 0.5) * 2, vy: Math.random(), vz: 2, life: 3.4, s0: 3, s1: 8, c0: 0x0a0612, c1: 0x1a1024, a: 0.85, drag: 0.5 }); }
              else { S.atk = { k: 'grab', t: 0 }; S.held = true; S.grabs++; S.shake = 0; S.need = test ? 3 : 4 * hands(); big('SHE HAS US', 'MASH SHAKE!', 1.4, 'bad'); padAll(); snd('sb-soft', 'thud', 0.9); CAM.shake = 0.8; } } }
          else { a.t += dt;
            if (a.k === 'swipe') { laneM.position.set(0, a.high ? 2.6 : -2.6, -3); laneM.material.opacity = a.ph === 'warn' ? 0.12 + 0.12 * Math.sin(T * 14) : 0.25;
              if (a.ph === 'warn' && a.t > (test ? 0.7 : 1.3)) { a.ph = 'go'; a.t = 0; whoosh(0.3, 400, 0.6); }
              else if (a.ph === 'go' && !a.hit && a.t > 0.25) { a.hit = 1; const inLane = a.high ? S.sy > -0.3 : S.sy < 0.3; if (inLane) { blast(S.sx, S.sy, SUBZ - 1, 2.6, true, 'cam'); snd('sb-metal', 'thud', 1); earn(-2, 'SWATTED'); S.vx += a.side * -14; S.spin = a.side * 1.6; flash(0.4, '#f44'); C.forEach(c => ctx.vibrate(c.seat, 150)); } else { pow(S.sx, S.sy + 2, SUBZ, 'WHIFF!', 'wht'); earn(1, 'DODGED'); } }
              else if (a.ph === 'go' && a.t > 0.7) { S.atk = null; laneM.material.opacity = 0; S.atkT = (test ? 1.2 : 3.6) + rnd() * 1.5; } }
            else if (a.k === 'ink') { if (a.t > 3.4) { S.atk = null; S.atkT = 2.5 + rnd(); } }
            else if (a.k === 'grab') {
              for (const c of C) if (c.I.pressed) { S.shake++; c.ch.st.squash = 0.3; }
              S.sx += Math.sin(T * 40) * 0.05 * dt * 60 * 0.1; CAM.shake = Math.max(CAM.shake, 0.2); meter('SHAKE LOOSE', S.shake / S.need, { val: `${S.shake}/${S.need}`, cls: 'go' });
              if (S.shake >= S.need) { S.held = false; S.atk = null; S.atkT = 3; S.flinch = 0; S.open = 1; earn(3, 'SHOOK HER OFF'); big('SHOOK LOOSE', 'SHOOT HER EYES', 1.4, 'go'); meter(null); padAll(); spray(S.sx, S.sy, SUBZ, 10, [0xb23a5a, 0x6e1838], { sp: 6, up: 4, s: 0.15, g: 3 }); }
              else if (a.t > (test ? 3 : 6.5)) { S.held = false; S.atk = null; S.atkT = 3; earn(-4, 'SQUEEZED'); big('SQUEEZED', '', 1.2, 'bad'); snd('sb-metal', 'thud', 1); flash(0.5, '#f44'); meter(null); padAll(); } } }
        }
        if (S.inkT > 0) { S.inkT -= dt; if (S.inkT <= 0) el.ink.style.opacity = 0; }
        if (!S.atk && laneM) laneM.material.opacity = 0;
        // our tubes
        if (!S.held && !S.fin) for (const c of C) trigger(c, RL);
        reloadBars(S.fin ? 1 : RL);
        for (let j = TP.length - 1; j >= 0; j--) { const t = TP[j]; const z0 = t.z; t.z += t.vz * dt; t.bt -= dt; if (t.bt <= 0) { t.bt = 0.035; bubbles(t.x, t.y, t.z + 0.8, 1, { s: 0.14, up: 0.8, sp: 0.5, life: 1 }); }
          const kz = KZ + 0.7 * KS; if (z0 > kz && t.z <= kz) { krakHit(t); TP.splice(j, 1); continue; } if (t.z < -80) TP.splice(j, 1); }
        paintTorps();
        // the end: she opens up and pulls. ALL TUBES on the mark
        if (!S.fin && (S.hp <= 0 || st > S.len - 11)) { S.fin = { ph: 'pull', t: 0, got: new Set(), pull: 0 }; S.atk = null; S.held = false; meter(null); if (laneM) laneM.material.opacity = 0; el.ink.style.opacity = 0; big('SHE IS OPENING UP', 'WAIT FOR NOW, THEN FIRE', 1.6, 'bad'); say('THE SKIPPER', 'She wants to swallow us. Everyone... on my mark...', 2.4); snd('sb-boom3', 'thud', 0.7); padAll(); }
        if (S.fin) {
          const f = S.fin; f.t += dt; kMaw.material.opacity = Math.min(0.9, f.t * 0.5); kMaw.scale.setScalar(1 + f.t * 0.12); f.pull = Math.min(14, f.pull + dt * (f.ph === 'pull' ? 2 : f.ph === 'now' ? 2.5 : 0)); S.open = 1;
          if (f.ph === 'pull' && f.t > (test ? 1 : 2.6)) { f.ph = 'now'; f.t = 0; big('NOW!', 'EVERYONE FIRE!', 1.4, 'go'); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.3, vol: 0.07 }); padAll(); C.forEach(c => ctx.vibrate(c.seat, 200)); }
          else if (f.ph === 'now') { for (const c of C) if (c.I.pressed && !f.got.has(c)) { f.got.add(c); c.s.final = 1; fire(c, { big: true }); tag(c, 'FIRE', 1); } meter('ALL TUBES', f.got.size / Math.max(1, Math.ceil(hands() * 0.6)), { val: `${f.got.size}/${n}`, cls: 'go' });
            if (f.t > 2.6 || f.got.size >= n) { f.ph = 'boom'; f.t = 0; meter(null); f.win = f.got.size >= Math.ceil(hands() * 0.6); if (!f.win) { say('THE SKIPPER', 'Not enough! RAMMING SPEED!', 1.6); } } }
          else if (f.ph === 'boom') {
            if (f.t > 0.6 && !f.blown) { f.blown = true; const mp = kMaw.getWorldPosition(V(0, 0, 0)); for (let j = 0; j < 5; j++) later(j * 0.22, () => { blast(mp.x + (Math.random() - 0.5) * 6, mp.y + (Math.random() - 0.5) * 5, mp.z + 2, 6, true, 'cam'); snd(j % 2 ? 'sb-boom' : 'sb-boom2', 'thud', 1); });
              earn(f.win ? 15 : 6, f.win ? 'KRAKEN DOWN' : 'RAMMED HER'); big(f.win ? 'KRAKEN DOWN' : 'RAMMED HER', f.win ? 'ALL TUBES' : 'IT WORKED?', 2.2, 'gold'); hpBar('THE KRAKEN', 0); for (let j = 0; j < 20; j++) smokeS.add({ x: mp.x + (Math.random() - 0.5) * 16, y: mp.y + (Math.random() - 0.5) * 10, z: mp.z, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 3, vz: 3, life: 3, s0: 4, s1: 12, c0: 0x0a0612, c1: 0x2a1a34, a: 0.8, drag: 0.6 }); wrap(4); }
            if (f.blown) { krak.position.y -= dt * 2.5; krak.rotation.x += dt * 0.3; kMaw.material.opacity *= Math.exp(-dt * 2); }
          }
          subCam(25 - f.pull * 0.4, 9);
        } else subCam();
        { const kz = KZ + 0.7 * KS; if (S.fin || S.held) sight(null); else sight(kz, S.open > 0.5 && [-1, 1].some(sd => { const e = kEye(sd); return Math.hypot(S.sx - e.x, S.sy - 0.5 - e.y) < EYER; })); }
        if (S.held) subOut.position.x = S.sx + Math.sin(T * 30) * 0.12;
      },
      timeUp() { return 'wait'; },
      exit() { TP.length = 0; paintTorps(); sight(null); if (laneM) laneM.material.opacity = 0; el.ink.style.opacity = 0; krak.visible = false; C.forEach(c => { c.ch.root.visible = true; c.st = ''; }); },
    };
    function krakHit(t) {
      if (S.fin) { blast(t.x, t.y, t.z, 2.6, true, 'cam'); return; }
      const eyeHit = S.open > 0.5 && [-1, 1].some(sd => { const e = kEye(sd); return Math.hypot(t.x - e.x, t.y - e.y) < EYER; });
      const body = Math.hypot(t.x - krak.position.x, (t.y - (krak.position.y + 1)) * 0.75) < KS * 1.05;
      if (eyeHit) { S.hp -= 3; S.flinch = 1.6; t.by.s.eyes++; t.by.s.hits++; earn(1.5, 'EYE SHOT', t.by); pow(t.x + (t.x > krak.position.x ? 8 : -8), t.y + 3, t.z + 2, 'EYE SHOT!', 'big'); snd('sb-boom', 'thud', 0.9); blast(t.x, t.y, t.z + 1, 2.6, true, 'cam'); ctx.tone({ type: 'sawtooth', f0: 200, f1: 60, dur: 0.6, vol: 0.07 }); }
      else if (body) { S.hp -= 1; t.by.s.hits++; earn(0.5, '', t.by); blast(t.x, t.y, t.z + 1, 1.8, true, 'cam'); snd('sb-boom', 'thud', 0.6); spray(t.x, t.y, t.z + 1, 4, [0xb23a5a, 0x6e1838], { sp: 4, up: 3, s: 0.12, g: 2 }); }
      else { bubbles(t.x, t.y, t.z, 6, { s: 0.2 }); return; }
      hpBar('THE KRAKEN', Math.max(0, S.hp) / S.hp0); if (S.hp <= S.hp0 * 0.5 && !S.half) { S.half = true; say('THE SKIPPER', 'She is hurt! Keep it up!', 1.8); }
    }

    // ---------- 10. SURFACE: air. A medal for the MVP, a vote on the sequel's title, and the Skipper blames somebody ----------
    let qsEl = null, baby = null;
    function paintQs(title, rows) { if (!qsEl) { qsEl = document.createElement('div'); qsEl.className = 'qs'; hud.appendChild(qsEl); } qsEl.innerHTML = `<h4>${esc(title)}</h4>` + rows.map(([c, t]) => `<p style="--pc:${esc(c.col)}"><b>${esc(c.seat.name)}</b>${esc(t)}</p>`).join(''); qsEl.classList.toggle('on', rows.length > 0); }
    const topEarner = () => { let b = null; for (const c of C) if (c.s.pts > 0 && (!b || c.s.pts > b.s.pts)) b = c; return b; };
    let sequel = '', blamed = [];
    function showPoster() {
      const rv = review(boxOffice, n), mvp = topEarner();
      el.fin.innerHTML = `<div class="ps"><em>A NUNCHUCK STUDIOS PICTURE</em><h1>SUBMARINE</h1><div class="sc ${rv.fresh ? 'fr' : 'rt'}"><b>${rv.pct}%</b><i>${rv.fresh ? 'FRESH' : 'ROTTEN'}</i></div><q>${esc(rv.quote)}</q>
        <div class="row"><span>BOX OFFICE<b>${money(boxOffice)}</b></span>${mvp ? `<span>MVP<b>${esc(mvp.seat.name)}</b></span>` : ''}</div><div class="cast">STARRING ${C.map(c => esc(c.seat.name)).join(' · ')}</div>${sequel ? `<div class="soon">COMING SOON · <b>SUBMARINE 2: ${esc(sequel)}</b></div>` : ''}</div>`;
      el.fin.classList.add('on'); snd(rv.fresh ? 'sb-win' : 'sb-sting', 'ding', 0.7); if (qsEl) qsEl.classList.remove('on');
    }
    const SPOTS = [-9.6, -8.2, -6.8, -5.4, -4.0, 5.6, 7.4];
    sc.surface = {
      sets: ['sky', 'ocean', 'boat'],
      enter() {
        mood('sky'); hemi.color.set(0xffd6b0); key.color.set(0xffb070); S.cy = -9; deckG.position.set(0, S.cy, 0); deckG.rotation.set(0, 0, 0.12); S.len = 120; S.ph = 'rise'; S.pt = 0; S.picks = new Map(); S.order = []; S.votes = new Map(); S.q = BLAME[(rnd() * BLAME.length) | 0]; S.mvp = topEarner(); S.said = {}; S.outN = 0;
        C.forEach((c, k) => { deckG.add(c.ch.root); c.st = 'in'; c.ch.root.visible = false; c.x = HATCH[k % 2]; c.z = 0; c.y = DECK; c.k.spot = SPOTS[k] ?? -3; c.k.opts = picksFor(rnd, SEQUELS.length); c.k.botAt = 1 + rnd() * 2.5; c.face = 0; });
        deckG.add(skip.root); skip.root.visible = false; skip.root.position.set(1.4, 2.98 * DSC + 0.02, 0); skip.root.rotation.set(0, 0, 0);
        lidF.rotation.z = lidA.rotation.z = 0; lightAt(0, 2, 0, 18, 90, [-14, 16, 12]);
        aim(V(-1.2, 6.5, 25), V(-1.2, 2.2, 0), 2.5); CAM.wfov = 40;
        say('THE SKIPPER', 'Blow everything! Up, up, UP!', 2);
      },
      noPush: true,
      // the bar under the scene's name: how long a vote is still open, or how far the scene is
      clock() { return S.ph === 'sequel' || S.ph === 'blame' ? 1 - S.pt / (test ? (S.ph === 'blame' ? 8 : 6) : 14) : 1; },
      pad(c) {
        if (S.ph === 'sequel') return { kind: 'pick', title: 'Name the sequel', body: 'Pick a name. The one picked most wins.', cols: 1, options: c.k.opts.map(i => ({ id: 'q' + i, label: SEQUELS[i] })) };
        if (S.ph === 'blame' && n > 1) return { kind: 'pick', title: S.q, body: ctx.drinksOn ? 'Pick a friend. Most votes drinks.' : 'Pick a friend.', cols: 2, options: C.filter(o => o !== c).map(o => ({ id: 'v' + o.i, label: o.seat.name, color: o.col })) };
        return { kind: 'wait', title: 'AIR!', body: 'Watch the big screen.' };
      },
      onPick(c, id) {
        if (S.ph === 'sequel' && id[0] === 'q') { const q = +id.slice(1); if (!c.k.opts.includes(q)) return; if (!S.picks.has(c)) S.order.push(c); S.picks.set(c, q); paintQs('SUBMARINE 2: …', S.order.map(o => [o, SEQUELS[S.picks.get(o)]])); ctx.sfx('click', 0.6); }
        else if (S.ph === 'blame' && id[0] === 'v') { const o = C[+id.slice(1)]; if (!o || o === c) return; S.votes.set(c, o); paintQs(S.q, [...S.votes].map(([a, b]) => [a, '☞ ' + b.seat.name])); ctx.sfx('click', 0.6); }
      },
      step(dt) {
        S.pt += dt; const once = k => !S.said[k] && (S.said[k] = 1), ph = S.ph;
        // the boat comes up like a cork, and settles
        S.cy = ease(S.cy, -0.9, ph === 'rise' ? 1.6 : 3, dt); deckG.position.y = S.cy + Math.sin(T * 1.1) * 0.08; deckG.rotation.z = ease(deckG.rotation.z, Math.sin(T * 0.9) * 0.012, 1.5, dt); deckG.rotation.x = Math.sin(T * 0.7) * 0.015; propB.rotation.x += dt * 2; deckG.updateMatrixWorld(true);
        if (ph === 'rise' && S.cy > -3 && once('splash')) { for (let i = 0; i < 30; i++) smokeS.add({ x: (Math.random() - 0.5) * 30, y: 0.3, z: (Math.random() - 0.5) * 4, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 6, vz: (Math.random() - 0.5) * 6, life: 1.4, s0: 0.6, s1: 2.4, c0: 0xffffff, c1: 0xdff4ff, a: 0.85, drag: 0.8, g: 9 }); snd('sb-boom3', 'thud', 0.6); whoosh(0.4, 600, 1); CAM.shake = 0.6; }
        if (ph === 'rise' && S.pt > 2.2) { S.ph = 'out'; S.pt = 0; lidF.rotation.z = lidA.rotation.z = 1.9; snd('sb-hatch', 'click', 0.5); }
        else if (ph === 'out') {
          const k = Math.floor(S.pt / 0.45); for (let i = S.outN; i < Math.min(n, k); i++) { const c = C[i]; c.st = 'pop'; c.ch.root.visible = true; c.k.t = 0; c.k.x0 = c.x; S.outN++; snd('sb-soft', 'click', 0.3); if (i === 0) say(c.seat.name, 'AIR! Sweet, salty air!', 1.6); }
          if (S.outN >= n && S.pt > n * 0.45 + 1.2) { S.ph = 'medal'; S.pt = 0; skip.root.visible = true; snd('sb-hatch', 'click', 0.4); }
        } else if (ph === 'medal') {
          const m = S.mvp; if (once('skip')) say('THE SKIPPER', 'Well. She floats. Mostly.', 2.2);
          if (!m) { if (S.pt > 2.4) { S.ph = 'sequel'; S.pt = 0; } }
          else { if (S.pt > 2.4 && once('medal')) { say('THE SKIPPER', `${m.seat.name}. Catch.`, 1.6); S.toss = { t: 0, a: dW(1.4, 2.98 * DSC + 1.6, 0).clone() }; }
            if (S.toss && !S.toss.done) { S.toss.t += dt; const u = Math.min(1, S.toss.t / 1.0), b = dW(m.x, DECK + 1.5, m.z), p = _a.copy(S.toss.a).lerp(b, u); p.y += Math.sin(u * PI) * 3; if (!skip.medal.parent || skip.medal.parent === skip.root) { scene.add(skip.medal); skip.medal.visible = true; skip.medal.scale.setScalar(1.6); } skip.medal.position.copy(p); skip.medal.rotation.y += dt * 12;
              if (u >= 1) { S.toss.done = true; m.ch.body.add(skip.medal); skip.medal.position.set(0, 0.45, 0.3); skip.medal.rotation.set(0, 0, 0); skip.medal.scale.setScalar(1); tag(m, 'MVP', 6); snd('sb-win', 'ding', 0.6); big(m.seat.name, 'MVP · THE MEDAL OF MOSTLY FLOATING', 2.2, 'gold'); } }
            if (S.pt > 5.4) { S.ph = 'sequel'; S.pt = 0; } }
        } else if (ph === 'sequel') {
          if (once('sequel')) { obj('NAME THE SEQUEL'); say('THE SKIPPER', 'Hollywood called. They want a sequel. Name it.', 2.6); big('NAME THE SEQUEL', 'PICK ONE ON YOUR PHONE', 1.8, 'gold'); padAll(); }
          for (const c of C) if (awake(c) && !S.picks.has(c) && S.pt > c.k.botAt) this.onPick(c, 'q' + c.k.opts[(rnd() * c.k.opts.length) | 0]);
          const all = C.every(c => S.picks.has(c) || (!c.seat.bot && !c.seat.on));
          if ((all && S.pt > 2) || S.pt > (test ? 6 : 14)) { let q = topPick(S.order.map(c => S.picks.get(c))); if (q < 0) q = (rnd() * SEQUELS.length) | 0; sequel = SEQUELS[q]; big('SUBMARINE 2', sequel, 2.6, 'gold'); if (qsEl) qsEl.classList.remove('on'); S.ph = 'title'; S.pt = 0; padAll(); }
        } else if (ph === 'title') { if (S.pt > 2.8) { S.ph = n > 1 ? 'blame' : 'baby'; S.pt = 0; } }
        else if (ph === 'blame') {
          if (once('blame')) { obj('BLAME SOMEBODY'); say('THE SKIPPER', 'One more thing. ' + S.q, 14); padAll(); }
          for (const c of C) if (awake(c) && !S.votes.has(c) && S.pt > c.k.botAt + 0.5) { const os = C.filter(o => o !== c); this.onPick(c, 'v' + os[(rnd() * os.length) | 0].i); }
          const all = C.every(c => S.votes.has(c) || (!c.seat.bot && !c.seat.on));
          if ((all && S.pt > 2.5) || S.pt > (test ? 8 : 14)) { const ids = voted([...S.votes.values()].map(o => o.s.id)); blamed = ids; const picked = C.filter(c => ids.includes(c.s.id));
            if (picked.length) { const names = picked.map(c => c.seat.name).join(' & '); big(names, ctx.drinksOn ? "SKIPPER'S ORDERS: DRINK" : "SKIPPER'S ORDERS", 2.8, 'gold'); say('THE SKIPPER', `${names}. Knew it.`, 2.4); picked.forEach(c => tag(c, 'GUILTY', 4)); }
            else say('THE SKIPPER', 'Nobody? Fine. I will drink.', 2.4);
            if (qsEl) qsEl.classList.remove('on'); S.ph = 'baby'; S.pt = 0; padAll(); }
        } else if (ph === 'baby') {
          // a baby kraken pops up beside the boat and inks whoever got blamed
          if (once('baby')) { obj('THE END?'); S.bab = { t: 0 }; if (!baby) { baby = new THREE.Mesh(kMantle.geometry, SKIN); const e = new THREE.Mesh(kEyes.geometry, kEyes.material); baby.add(e); scene.add(baby); } baby.visible = true; snd('sb-soft', 'click', 0.5); }
          const b = S.bab; b.t += dt; const bp = dW(-3, 0, 2.6); baby.position.set(bp.x, Math.min(0.4, -1.2 + b.t * 2) + Math.sin(T * 3) * 0.1, bp.z + 1.2); baby.scale.setScalar(0.7); baby.rotation.set(0, Math.sin(T * 2) * 0.3, 0);
          const bb = baby.position; for (let i = 0; i < 6; i++) { const an = i / 6 * PI * 2 + T; arm({ b: V(bb.x + Math.cos(an) * 0.5, bb.y - 0.4, bb.z + Math.sin(an) * 0.5), c: V(bb.x + Math.cos(an) * 1.2, bb.y - 0.4, bb.z + Math.sin(an) * 1.2), t: V(bb.x + Math.cos(an) * 1.8, bb.y + (i === 2 ? 1.5 + Math.sin(T * 8) * 0.5 : -0.6), bb.z + Math.sin(an) * 1.8), r0: 0.16, r1: 0.04, wave: 0.2, w: V(0, 1, 0), ph: i, col: 0xd8607a, lit: 1 }); }
          if (b.t > 1.4 && once('babysay')) { say('', 'Mama?', 1.6); big('...MAMA?', '', 1.4, 'gold'); }
          if (b.t > 2.6 && once('squirt')) { const vs = C.filter(c => blamed.includes(c.s.id)); for (const c of vs) { const p = dW(c.x, DECK + 1.4, c.z); for (let i = 0; i < 6; i++) smokeS.add({ x: p.x, y: p.y, z: p.z + 0.3, vx: (Math.random() - 0.5), vy: 0.5, vz: 0.5, life: 1.6, s0: 0.4, s1: 1.2, c0: 0x0a0612, c1: 0x2a1a34, a: 0.9, drag: 1 }); tag(c, 'INKED', 3); } ctx.noise({ dur: 0.3, vol: 0.15, f: 700 }); }
          if (b.t > 4.4) { S.ph = 'poster'; S.pt = 0; }
        } else if (ph === 'poster') { if (once('poster')) { showPoster(); tagsOn = false; } if (S.pt > (test ? 2 : 7)) wrap(0); }
        for (const c of C) {
          if (c.st === 'in') continue; const ch = c.ch;
          if (c.st === 'pop') { c.k.t += dt; const u = Math.min(1, c.k.t / 0.7); c.x = lerp(c.k.x0, c.k.spot, u); c.y = DECK + Math.sin(u * PI) * 1.6 - (u < 0.15 ? (0.15 - u) * 8 : 0); ch.st.move = 'air'; if (u >= 1) { c.st = 'stand'; c.y = DECK; ch.st.squash = 0.6; } }
          else ch.st.move = S.ph === 'baby' && blamed.includes(c.s.id) ? (ctx.drinksOn ? 'drink' : 'sulk') : (S.ph === 'sequel' && S.picks.has(c)) || S.ph === 'title' || S.ph === 'poster' || (c === S.mvp && S.toss && S.toss.done && S.ph === 'medal') ? 'cheer' : 'stand';
          ch.root.position.set(c.x, c.y, c.z); ch.root.rotation.set(0, 0, 0);
        }
        skip.arms.forEach((a, i) => a.rotation.set(S.ph === 'medal' && i === 1 && S.pt > 2 && S.pt < 3 ? -2.4 : Math.sin(T * 2 + i) * 0.1, 0, 0));
        const t0 = dW(-1.2, DECK, 0); aim(V(t0.x, Math.max(5.5, t0.y + 4), 25), V(t0.x, Math.max(1.6, t0.y + 0.4), 0), 2.5);
      },
      exit() { if (qsEl) { qsEl.remove(); qsEl = null; } if (baby) baby.visible = false; for (const c of C) home(c); },
    };

    // ================= the end: the review, the drinks, the credits =================
    function finish() {
      const rv = review(boxOffice, n); const rows = tally(C.map(c => c.s), { fresh: rv.fresh, pick: blamed }), mvp = rows.find(r => r.mvp), mvpC = mvp && C.find(c => c.s.id === mvp.id);
      G.results = rows.map(r => ({ id: r.id, take: r.take, give: r.give, win: r.win, note: r.note }));
      G.headline = `SUBMARINE · ${rv.pct}% ${rv.fresh ? 'FRESH' : 'ROTTEN'} · ${money(boxOffice)} at the box office${mvpC ? ` · MVP ${mvpC.seat.name}` : ''}`;
      G.review = rv; G.done = true;
    }

    // ================= every frame =================
    const G = {
      scene, camera, done: false, results: [], headline: '', C, CAM,
      get sc() { return S && S.m.id; }, get st() { return st; }, get T() { return T; }, get box() { return boxOffice; }, get S() { return S; }, get LV() { return LV; }, get DOOR() { return DOOR; }, get TP() { return TP; }, get sequel() { return sequel; }, VALVES, BULK, HATCH,
    };
    G.update = dt => {
      if (G.done) return;
      T += dt;
      for (const c of C) c.I = input(c, dt);
      stepScene(dt); if (G.done) return;
      for (const c of C) { if (c.ch.root.visible) c.ch.update(T, dt); }
      if (TL.length) { drawArms(); TL.length = 0; } else if (TENT.visible) { TENT.visible = false; TENT.count = 0; }
      stepOcean(); stepLamps(dt); paintWater(); paintDoors(dt); paintLair(); stepFish(dt); stepSnow(dt); stepFx(dt); stepCam(dt); paintTags(dt); paintRings();
      const left = Math.max(0, S.len - st); el.tm.style.transform = `scaleX(${clamp(S.clock ? S.clock() : left / S.len, 0, 1).toFixed(3)})`; el.obj.classList.toggle('hurry', S.clock ? S.clock() < 0.3 : left < 6 && ending < 0);
      if (T > subT) el.sub.classList.remove('on'); if (T > bigT) el.big.classList.remove('on'); if (cutT && T > cutT) { cutT = 0; hud.classList.remove('cut'); }
    };
    G.dispose = () => {
      for (const c of C) c.ch.dispose();
      for (const k in sets) sets[k].traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); if (o.material !== SKIN && o.material.dispose) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } });
      for (const o of [skip.root, subOut, goose, krak, destroyer, baby, bigEye]) if (o) o.traverse(m => { if (m.isMesh) m.geometry.dispose(); });
      if (qsEl) qsEl.remove(); for (const m of marks) { m.geometry.dispose(); m.material.dispose(); }
      for (const o of own) o.dispose && o.dispose(); bits.dispose(); TENT.dispose(); fishes.dispose(); rings.dispose(); beams.dispose(); if (torps) torps.dispose(); if (mines) mines.dispose(); if (junk) junk.dispose();
      scene.fog = null;
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { key.castShadow = Q.sh; key.shadow.mapSize.set(Q.map, Q.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
    // test hooks
    G.needle = () => (S && S.m.id === 'crush' ? needleAt(st, PERIOD) : -1);
    G.greenIn = secs => S && S.m.id === 'crush' && onGreen(st) && inGreen(needleAt(st + secs, PERIOD), greenAt(st + secs)); // green now and still in secs
    G.skip = () => { if (S) { if (ending < 0) ending = st; } };
    G.goto = id => { const i = sceneIndex(id); if (i >= 0) go(i); };
    G.earn = earn; G.blast = blast; G.markAt = markAt;
    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (c && S && S.onPick) S.onPick(c, id); };
    go(Math.max(0, sceneIndex(startScene())));
    return G;
  },
};
// ?sbscene=<id> starts the movie at that scene (for trying one scene alone)
function startScene() { try { return new URLSearchParams(location.search).get('sbscene') || 'dive'; } catch { return 'dive'; } }
