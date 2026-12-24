// ---------- CUT THE RED ONE: a bomb squad in the baggage car of a moving train ----------
// First person, close on the bomb, with the countryside going past the windows. The cutter's phone only has the wires.
// The others each hold a scrap or two of the manual and have to shout the right one over the alarm and the rails.
// Every so often the train goes into a tunnel: pitch black, and when it comes out the wires have changed colour and
// the manual has changed with them. Now and then the track jolts the car and knocks the cutters off their wire.
// The rules of the manual (and the new colours) live in redone-logic.js.
// A phone that falls asleep must not take the bomb with it: its scraps go to somebody who is awake, and so do the cutters.
// Bots hold no scraps while a friend can read. With nobody left to read, the scraps go up on the TV.
import * as THREE from 'three';
import { P, Gp, bake, SKIN } from '../chars.js';
import { skyDome, halos, glowTex } from '../dress.js';
import { softPuffs } from '../puffs.js';
import { rng } from '../rng.js';
import { makeBomb, makeStage, deal, recolor, trueScraps, COLORS } from './redone-logic.js';

const PI = Math.PI, HEX = Object.fromEntries(COLORS.map(c => [c.id, c.hex])), NAME = Object.fromEntries(COLORS.map(c => [c.id, c.name]));
const LIGHT_HEX = { RED: 0xff2a2a, GREEN: 0x1fe04a, BLUE: 0x2a7bff, YELLOW: 0xffcc00 }, LIGHT_CSS = { RED: '#ff6a5e', GREEN: '#5fe97c', BLUE: '#7db2ff', YELLOW: '#ffe04a' };
// shift: seconds between tunnels (the wires change colour in each one)
const PLAN = [{ wires: 4, cuts: 1, secs: 60, level: 0, shift: 24 }, { wires: 5, cuts: 2, secs: 85, level: 1, shift: 20 }, { wires: 6, cuts: 3, secs: 100, level: 2, shift: 16 }];
const SPD = 24; // the train, metres a second
const LAST = 14; // no tunnel starts its run-up with less than this on the clock: a new manual with six seconds left could not be read
const AGAIN = 0.3; // seconds between aiming at a wire and cutting it: a nervous double tap only aims
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, esc = s => String(s).replace(/[<>&]/g, '');

// the bomb's face plate, painted once per bomb: serial, sticker and labels, for a 2 m x 1 m lid. Laid out on 1024 x 512, painted at twice that.
function plate(bomb) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'); x.scale(2, 2);
  const g = x.createLinearGradient(0, 0, 1024, 512); g.addColorStop(0, '#4b545f'); g.addColorStop(0.5, '#3a424c'); g.addColorStop(1, '#2f363f'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  // brushed steel, a few scratches
  for (let i = 0; i < 150; i++) { const y = (i * 97.3) % 512, l = 60 + (i * 53) % 260, px = (i * 211) % 1024; x.fillStyle = i % 3 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.05)'; x.fillRect(px, y, l, 1.5); }
  x.strokeStyle = 'rgba(220,230,240,.16)'; x.lineWidth = 1.5; for (const [a, b, d, e] of [[40, 214, 118, 196], [800, 470, 930, 452], [820, 236, 880, 244], [24, 250, 70, 236]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); }
  // the bay the wires run through
  const p = x.createLinearGradient(0, 40, 0, 472); p.addColorStop(0, '#12161a'); p.addColorStop(0.2, '#1f252b'); p.addColorStop(1, '#262d34'); x.fillStyle = p; x.fillRect(292, 30, 456, 446);
  x.save(); x.beginPath(); x.rect(292, 452, 456, 24); x.clip(); for (let i = -1; i < 18; i++) { x.fillStyle = i % 2 ? '#FFD23A' : '#1a1e23'; x.beginPath(); x.moveTo(292 + i * 28.5, 452); x.lineTo(320.5 + i * 28.5, 452); x.lineTo(306.5 + i * 28.5, 476); x.lineTo(278 + i * 28.5, 476); x.fill(); } x.restore();
  x.strokeStyle = '#14181c'; x.lineWidth = 6; x.strokeRect(292, 30, 456, 446); x.strokeRect(5, 5, 1014, 502);
  x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; x.strokeRect(10, 10, 1004, 492); x.beginPath(); x.moveTo(296, 480); x.lineTo(752, 480); x.lineTo(752, 34); x.stroke();
  for (const [cx, cy] of [[30, 30], [994, 30], [30, 482], [994, 482]]) { x.fillStyle = '#9aa4ae'; x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fill(); x.strokeStyle = '#1a1e23'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 7, cy - 3); x.lineTo(cx + 7, cy + 3); x.stroke(); }
  const lab = (t, px, py, size = 24, col = '#d5dde4') => { x.fillStyle = col; x.font = `800 ${size}px Oxanium, system-ui, sans-serif`; x.textAlign = 'center'; x.fillText(t, px, py); };
  x.fillStyle = '#14181c'; x.fillRect(14 + 6, 54, 260, 128); // (round the clock)
  // serial: a white sticker
  lab('SERIAL', 150, 222); x.fillStyle = '#f4f1e6'; x.fillRect(30, 236, 240, 100); x.strokeStyle = '#1a1e23'; x.lineWidth = 4; x.strokeRect(30, 236, 240, 100); x.fillStyle = '#c0392b'; x.fillRect(32, 238, 236, 9); lab(bomb.serial, 150, 317, 76, '#14181c');
  lab('LIGHT', 886, 190); lab(bomb.light, 886, 222, 30, LIGHT_CSS[bomb.light]);
  x.fillStyle = '#14181c'; x.fillRect(780, 266, 212, 116); x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; x.strokeRect(782, 268, 208, 112); lab('BATTERIES', 886, 414);
  // the sticker
  x.save(); x.translate(92, 420); x.rotate(-0.12); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(3, 5, 62, 0, 7); x.fill(); x.fillStyle = '#f4f1e6'; x.beginPath(); x.arc(0, 0, 62, 0, 7); x.fill();
  if (bomb.sticker === 'STAR') { x.fillStyle = '#FFB81F'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 20 : 48, a = -PI / 2 + i * PI / 5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); }
  else if (bomb.sticker === 'HEART') { x.fillStyle = '#E8342A'; x.beginPath(); x.moveTo(0, 38); x.bezierCurveTo(-60, -6, -30, -48, 0, -18); x.bezierCurveTo(30, -48, 60, -6, 0, 38); x.fill(); }
  else if (bomb.sticker === 'SKULL') { x.fillStyle = '#14181c'; x.beginPath(); x.arc(0, -8, 34, 0, 7); x.fill(); x.fillRect(-20, 14, 40, 24); x.fillStyle = '#f4f1e6'; x.beginPath(); x.arc(-13, -10, 10, 0, 7); x.arc(13, -10, 10, 0, 7); x.fill(); x.fillRect(-11, 22, 4, 16); x.fillRect(-2, 22, 4, 16); x.fillRect(7, 22, 4, 16); }
  else { x.fillStyle = '#FFD23A'; x.beginPath(); x.ellipse(-6, 14, 34, 24, 0, 0, 7); x.fill(); x.beginPath(); x.arc(18, -16, 20, 0, 7); x.fill(); x.fillStyle = '#FF7A1A'; x.beginPath(); x.moveTo(34, -18); x.lineTo(54, -10); x.lineTo(34, -4); x.fill(); x.fillStyle = '#14181c'; x.beginPath(); x.arc(22, -22, 4, 0, 7); x.fill(); }
  x.restore(); lab('STICKER', 222, 408, 20, '#a9b4bd'); lab(bomb.sticker, 222, 438, 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export default {
  id: 'redone', title: 'CUT THE RED ONE', color: '#FF4A3D', phoneBg: '#1A0707', music: 'redone', musicVol: 0.45,
  tagline: 'A bomb on a moving train. One of you has the cutters. The wires keep changing colour.',
  tags: ['First person', 'Co-op', 'Train', '3 bombs'],
  story: 'There is a bomb in the baggage car of the 9:15 express. One of you holds the cutters and is not allowed to read. Everyone else has a scrap of the manual, and only one scrap is telling the truth. Every tunnel, the wires change colour. Shout louder.',
  how: ['The CUTTER sees wires on their phone. Tap a wire to aim, tap it again to cut.', 'Everyone else reads their scrap OUT LOUD. Check it against the bomb on the TV.', 'TUNNEL: the lights go out, the wires change colour and everybody gets a new scrap. Cut before the next one.', 'HOLD ON: a jolt knocks the cutters off their wire. Aim again.', 'Wrong wire or out of time: BANG. Three bombs, a new cutter each time.'],
  phone: 'The cutter gets the wires: tap to aim, tap again to cut.\nEveryone else gets a scrap of the manual to read out loud.\nIn every tunnel the wires change colour and the manual changes too.',
  drinks: 'BANG: everyone drinks 1, the cutter 2. Defuse it and you hand out 1. Fastest hands out 2 more.',
  wins: 'Defuse your bomb to win.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, BOMBS = Math.max(1, Math.min(9, ctx.opt('bombs', 3))), FUSE = ctx.opt('fuse', 0), L = ctx.quality.L(), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const SHIFT = ctx.opt('rdshift', -1), JOLTS = ctx.opt('rdjolt', 1) > 0, DARK = ctx.test ? 0.8 : 2.6;
    const HAZE = 0xd9825e, scene = new THREE.Scene(); scene.background = new THREE.Color(0x050505); scene.fog = new THREE.Fog(HAZE, 24, 120); // (nothing in the car is far enough off for the haze)
    const FOV = 42, camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.05, 260), CAM = new THREE.Vector3(0, 2.05, 2.4), LOOK = new THREE.Vector3(0, 1.1, -0.9);
    const hemi = new THREE.HemisphereLight(0xffe2cc, 0x2a1a20, 1); scene.add(hemi);
    const lamp = new THREE.DirectionalLight(0xfff0dc, 1); lamp.position.set(0.8, 4.5, 2.2); lamp.castShadow = L.sh; lamp.shadow.mapSize.set(1024, 1024); Object.assign(lamp.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 1, far: 8 }); lamp.shadow.bias = -0.0005; scene.add(lamp);
    const dusk = new THREE.DirectionalLight(0xff9a4a, 1); dusk.position.set(2.5, 2.6, -6); scene.add(dusk); // the low sun through the windows, on everybody's shoulders
    const alarm = new THREE.PointLight(0xff1a1a, 0, 7, 1.6); alarm.position.set(0, 2.2, -1.5); scene.add(alarm);
    const own = [], keep = o => { own.push(o); return o; }, dummy = new THREE.Object3D(), tint = new THREE.Color();
    // ----- the baggage car: a boarded floor, the long wall with three windows, luggage, two alarm lamps, a crate for the bomb -----
    const TOP = 0.68, BEACONS = [[-1.27, 2.02, -2.4], [1.27, 2.02, -2.4]];
    {
      const parts = [], B = (w, h, d, col, x, y, z, r) => parts.push(P(new THREE.BoxGeometry(w, h, d), col, [x, y, z], r && { r }));
      const DARKW = 0x1f2f29, WALL = 0x35493f, UP = 0x9c7248, UP2 = 0x8d6540, FR = 0x3a2618, BRASS = 0xc79a3a;
      for (let i = 0; i < 12; i++) B(0.86, 0.1, 6, [0x4a3626, 0x41301f, 0x523c2a][i % 3], -4.8 + i * 0.87, -0.05, 0);
      B(10, 0.95, 0.2, DARKW, 0, 0.475, -2.62); for (let i = 0; i < 26; i++) B(0.36, 0.8, 0.05, WALL, -4.85 + i * 0.388, 0.47, -2.5); // boards under the windows
      B(10, 0.09, 0.34, FR, 0, 0.95, -2.5); B(10, 0.05, 0.1, BRASS, 0, 0.87, -2.45); B(12, 3.4, 0.2, UP, 0, 4.16, -2.62);
      for (const x of [-4.1, -1.27, 1.27, 4.1]) { const w = Math.abs(x) > 2 ? 1.8 : 1.0; B(w, 1.6, 0.2, UP, x, 1.72, -2.62); B(w - 0.34, 1.0, 0.04, UP2, x, 1.62, -2.51); }
      for (const x of [-2.65, 0, 2.65]) { B(1.8, 0.08, 0.26, FR, x, 2.46, -2.56); for (const s of [-1, 1]) B(0.08, 1.5, 0.26, FR, x + s * 0.86, 1.7, -2.56); }
      parts.push(P(new THREE.CylinderGeometry(0.025, 0.025, 10, 8), BRASS, [0, 1.12, -2.38], { r: [0, 0, PI / 2] }));
      for (const [x, y, z] of BEACONS) parts.push(P(new THREE.CylinderGeometry(0.12, 0.14, 0.07, 14), 0x1a1e23, [x, y - 0.11, z]), P(new THREE.SphereGeometry(0.1, 14, 9), 0xff2a1a, [x, y - 0.04, z], { s: [1, 1.15, 1] }));
      // the crate: planks and battens. It alone takes the bomb's shadow; the car is lit the cheap way, which is half the picture's cost on a slow TV.
      const car = parts.splice(0);
      for (let i = 0; i < 4; i++) B(2.5, 0.145, 1.5, [0x9a7443, 0x8e6a3b][i % 2], 0, 0.075 + i * 0.158, -0.1);
      B(2.44, TOP - 0.02, 1.44, 0x3c2a16, 0, TOP / 2 - 0.01, -0.1); for (let i = 0; i < 5; i++) B(0.5, 0.05, 1.56, [0xa37b48, 0x966f3e][i % 2], -1.03 + i * 0.515, TOP - 0.025, -0.1);
      for (const x of [-1.18, 1.18]) for (const z of [-0.87, 0.67]) B(0.14, TOP - 0.02, 0.06, 0x6b4f2a, x, TOP / 2, z);
      const crate = parts.splice(0);
      // luggage on both sides
      const trunk = (w, h, d, col, x, y, z, turn) => { const g = Gp(P(new THREE.BoxGeometry(w, h, d), col), P(new THREE.BoxGeometry(w + 0.03, 0.05, d + 0.03), BRASS, [0, h * 0.18, 0]), ...[-0.3, 0.3].map(k => P(new THREE.BoxGeometry(0.07, h + 0.03, d + 0.03), 0x3a2618, [k * w, 0, 0])), P(new THREE.BoxGeometry(0.16, 0.05, 0.05), 0x1a1e23, [0, h * 0.5 + 0.03, 0])); g.position.set(x, y, z); g.rotation.y = turn; parts.push(g); };
      trunk(0.95, 0.62, 0.7, 0x7a5a30, -3.0, 0.31, -1.9, 0.12); trunk(0.72, 0.44, 0.5, 0x3f6b52, -3.05, 0.85, -1.9, -0.15); trunk(0.9, 0.56, 0.42, 0x8b2d2a, 3.0, 0.28, -1.95, -0.1); trunk(0.66, 0.42, 0.36, 0x2f5d8b, 3.05, 0.78, -1.95, 0.2); trunk(0.5, 0.3, 0.3, 0xb98a3a, 3.0, 1.15, -1.95, -0.1);
      // (what stands in front goes first in the shape, and the car is drawn after the bomb and the crew: what they hide costs nothing)
      const room = bake(Gp(...parts, ...car.reverse()), [], { shadows: false }), cr = bake(Gp(...crate.reverse()), [], { shadows: false }); scene.add(room, cr); cr.children.forEach(m => { m.receiveShadow = true; });
      room.children.forEach(m => { m.material = keep(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })); m.renderOrder = 1; });
    }
    const glow = glowTex(keep), flare = halos(keep, BEACONS.map(([x, y, z]) => [x, y, z + 0.1, 0.6, 0xff3a22, 0.9]), { at: [0, 2.05, 2.4], tex: glow }); scene.add(flare);
    // ----- outside: the sun going down behind the hills, fields, trees and telegraph poles going past. Everything moves along -x. -----
    const out = new THREE.Group(); scene.add(out);
    const sky = skyDome(keep, [[-1, 0x8a4a4a], [-0.02, 0xffb070], [0.03, 0xff9a62], [0.1, 0xc96a78], [0.3, 0x6a4a86], [1, 0x2f2a55]], { r: 230, glow: { color: 0xffe6a0, dir: [0.12, -1], spread: 14, height: 14, amount: 0.9 } }); out.add(sky);
    const sun = new THREE.Mesh(keep(new THREE.CircleGeometry(9, 28)), keep(new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false }))); sun.position.set(24, 9, -200); out.add(sun);
    const tex = (w, h, paint, rx, ry) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; };
    // (big patches with hedges between: fine stripes flickered and seemed to run backwards at this speed)
    const fieldT = tex(512, 256, x => { const cols = ['#a08a3c', '#7d8a3a', '#b59a48', '#66793a', '#93793a', '#87923f']; for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { x.fillStyle = cols[(i * 5 + r * 2 + (i * r) % 3) % 6]; x.fillRect(i * 128, r * 64, 128, 64); x.fillStyle = 'rgba(60,40,20,.13)'; for (let k = 0; k < 5; k++) x.fillRect(i * 128, r * 64 + 6 + k * 12, 128, 4); x.fillStyle = '#3f5230'; x.fillRect(i * 128 + (r * 37) % 90, r * 64, 7, 64); } x.fillStyle = '#46592f'; for (let r = 0; r < 4; r++) x.fillRect(0, r * 64, 512, 5); }, 5, 1.5);
    const field = new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 130)), keep(new THREE.MeshLambertMaterial({ map: fieldT }))); field.rotation.x = -PI / 2; field.position.set(0, -0.45, -70); out.add(field);
    const bedT = tex(256, 32, x => { x.fillStyle = '#7a6a5a'; x.fillRect(0, 0, 256, 32); for (let i = 0; i < 26; i++) { x.fillStyle = i % 2 ? 'rgba(40,28,20,.3)' : 'rgba(230,200,170,.16)'; x.fillRect((i * 83) % 256, (i * 7) % 32, 70, 1.5); } x.fillStyle = '#d8c2ae'; x.fillRect(0, 9, 256, 2.5); x.fillRect(0, 21, 256, 2.5); }, 40, 1); // (the sleepers smear at this speed)
    const bed = new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 2.6)), keep(new THREE.MeshLambertMaterial({ map: bedT }))); bed.rotation.x = -PI / 2; bed.position.set(0, -0.42, -4.4); out.add(bed);
    const geoOf = g => { const b = bake(g, [], { shadows: false }); let m = null; b.traverse(o => { if (o.userData.baked) m = o; }); return keep(m.geometry); };
    const outM = keep(new THREE.MeshLambertMaterial({ vertexColors: true })), inst = (geo, count, col) => { const m = new THREE.InstancedMesh(geo, outM, count); m.frustumCulled = false; for (let i = 0; i < count; i++) m.setColorAt(i, tint.set(col ? col(i) : 0xffffff)); out.add(m); return m; };
    const pineG = geoOf(Gp(P(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6), 0x5a3b22, [0, 0.7, 0]), P(new THREE.ConeGeometry(1.25, 2.1, 7), 0x3d6b38, [0, 2.1, 0]), P(new THREE.ConeGeometry(0.95, 1.8, 7), 0x4a7a40, [0, 3.1, 0]), P(new THREE.ConeGeometry(0.6, 1.4, 7), 0x5a8a48, [0, 4.0, 0])));
    const oakG = geoOf(Gp(P(new THREE.CylinderGeometry(0.16, 0.26, 1.8, 6), 0x5a3b22, [0, 0.9, 0]), P(new THREE.IcosahedronGeometry(1.25, 1), 0xc87a34, [0, 2.7, 0]), P(new THREE.IcosahedronGeometry(0.85, 1), 0xd8913e, [0.75, 2.3, 0.3]), P(new THREE.IcosahedronGeometry(0.8, 1), 0xb8682c, [-0.8, 2.4, -0.2])));
    const poleG = geoOf(Gp(P(new THREE.CylinderGeometry(0.07, 0.1, 6, 6), 0x4a3424, [0, 3, 0]), P(new THREE.BoxGeometry(0.1, 0.1, 1.3), 0x4a3424, [0, 5.3, 0])));
    const hillG = geoOf(Gp(P(new THREE.SphereGeometry(1, 18, 8, 0, PI * 2, 0, PI / 2), 0x6a5a66)));
    const pines = inst(pineG, 26, i => [0xffffff, 0xd8e0c0, 0xb8d0c8][i % 3]), oaks = inst(oakG, 18, i => [0xffffff, 0xffd8a0, 0xe0b0a0][i % 3]), poles = inst(poleG, 6), hills = inst(hillG, 9, i => i % 2 ? 0xffffff : 0xe0c8d8);
    const spread = (k, s0, s1) => Array.from({ length: k }, (_, i) => ({ x: -65 + (i + rnd() * 0.8) * 130 / k, z: -13 - Math.pow(rnd(), 1.4) * 60, s: s0 + rnd() * s1 }));
    const PI_ = spread(26, 0.8, 0.8), OA = spread(18, 0.8, 0.7), PO = Array.from({ length: 6 }, (_, i) => ({ x: -65 + i * 22, z: -7.5, s: 1 })), HI = Array.from({ length: 9 }, (_, i) => ({ x: -150 + i * 36 + rnd() * 14, z: -128 - rnd() * 20, s: 20 + rnd() * 14 }));
    const place = (m, list, y = -0.45, flat = 1) => { for (let i = 0; i < list.length; i++) { const o = list[i]; dummy.position.set(o.x, y, o.z); dummy.scale.set(o.s, o.s * flat, o.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); } m.instanceMatrix.needsUpdate = true; };
    const slide = (list, by, span) => { for (const o of list) { o.x -= by; if (o.x < -span / 2) o.x += span; } };
    // ----- the tunnel: a black wall right outside the glass, a stone mouth at each end, lamps flashing past -----
    const tun = new THREE.Group(); tun.visible = false; scene.add(tun);
    tun.add(new THREE.Mesh(keep(new THREE.PlaneGeometry(60, 8)), keep(new THREE.MeshBasicMaterial({ color: 0x0b0c0d, fog: false }))).translateZ(-3.2).translateY(1.5));
    tun.add(new THREE.Mesh(geoOf(Gp(...[-30, 30].flatMap(x => [0, 1, 2, 3, 4].map(i => P(new THREE.BoxGeometry(i % 2 ? 1.1 : 0.8, 0.78, 0.1), i % 2 ? 0x8a7666 : 0x75645a, [x, 0.2 + i * 0.8, -3.12]))))), keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))));
    const tlamps = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1.1, 0.1, 0.05)), keep(new THREE.MeshBasicMaterial({ color: 0xffb04a, fog: false })), 8); tlamps.frustumCulled = false; tun.add(tlamps);
    let runX = 0, tunX = 0, way = 0, black = 0; // metres travelled; the tunnel wall's place, 1 while it comes in and -1 while it goes; how dark the car is (0 to 1)
    function moveOutside(dt) {
      const by = SPD * dt; runX += by;
      if (way > 0) { tunX = Math.max(0, tunX - by); black = clamp((36 - tunX) / 9, 0, 1); }
      else if (way < 0) { tunX -= by; black = clamp((tunX + 36) / 10, 0, 1); if (tunX < -37) { way = 0; tun.visible = false; } }
      const hid = tun.visible && tunX < 23 && tunX > -22; out.visible = !hid; // (the wall fills all three windows)
      slide(PI_, by, 130); slide(OA, by, 130); slide(PO, by, 132); slide(HI, by * 0.05, 324);
      if (!hid) { fieldT.offset.x = (runX / 80) % 1; bedT.offset.x = (runX / 10) % 1; place(pines, PI_); place(oaks, OA); place(poles, PO); place(hills, HI, -0.6, 0.4); }
      if (tun.visible) { tun.position.x = tunX; for (let i = 0; i < 8; i++) { const x = ((i * 7 - runX) % 56 + 56) % 56 - 28; dummy.position.set(x - tunX, Math.abs(x - tunX) > 29 ? -9 : 2.1, -3.15); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); tlamps.setMatrixAt(i, dummy.matrix); } tlamps.instanceMatrix.needsUpdate = true; }
    }
    function clearTunnel() { way = 0; black = 0; tunX = 0; tun.visible = false; out.visible = true; }
    out.children.forEach(m => { m.renderOrder = m === sky ? 4 : m === field ? 3 : 2; }); tun.children.forEach(m => { m.renderOrder = 2; }); // (nearest first)
    moveOutside(0);
    // ----- the bomb: on a wedge on the crate, its lid tilted at the cutter -----
    const rig = new THREE.Group(); rig.position.set(0, TOP + 0.16, -0.1); rig.rotation.x = 0.52; scene.add(rig);
    const lidM = keep(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 })), lid = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 1)), lidM); lid.rotation.x = -PI / 2; lid.position.y = 0.171; lid.receiveShadow = true;
    const box = bake(Gp(P(new THREE.BoxGeometry(2, 0.34, 1), 0x2a3037, [0, 0, 0]), P(new THREE.BoxGeometry(2.08, 0.06, 1.08), 0x1a1e23, [0, -0.16, 0]), P(new THREE.BoxGeometry(2.03, 0.05, 0.03), 0x59636e, [0, 0.16, 0.505]), P(new THREE.BoxGeometry(2.03, 0.05, 0.03), 0x59636e, [0, 0.16, -0.505]), P(new THREE.BoxGeometry(0.03, 0.05, 1.03), 0x59636e, [-1.005, 0.16, 0]), P(new THREE.BoxGeometry(0.03, 0.05, 1.03), 0x59636e, [1.005, 0.16, 0]), P(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 14), 0x9aa4ae, [0.73, 0.19, -0.31])), [], { shadows: true }); rig.add(box, lid);
    const wedge = bake(Gp(P(new THREE.BoxGeometry(1.9, 0.3, 0.8), 0x1a1e23, [0, TOP + 0.2, -0.44], { r: [0.52, 0, 0] }), P(new THREE.BoxGeometry(0.06, 0.02, 1.62), 0xd8a51f, [-0.8, TOP + 0.01, -0.1]), P(new THREE.BoxGeometry(0.06, 0.02, 1.62), 0xd8a51f, [0.8, TOP + 0.01, -0.1])), [], { shadows: false }); scene.add(wedge);
    // the clock on the bomb
    const cc = document.createElement('canvas'); cc.width = 256; cc.height = 112; const cx = cc.getContext('2d'), clockT = keep(new THREE.CanvasTexture(cc)); clockT.colorSpace = THREE.SRGBColorSpace;
    const clock = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.5, 0.22)), keep(new THREE.MeshBasicMaterial({ map: clockT }))); clock.rotation.x = -PI / 2; clock.position.set(-0.707, 0.176, -0.27); rig.add(clock);
    let shown = ''; const drawClock = (s, ok = false) => { const t = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (t + ok === shown) return; shown = t + ok; cx.fillStyle = ok ? '#03120a' : '#120303'; cx.fillRect(0, 0, 256, 112); cx.font = '800 88px Oxanium, system-ui, sans-serif'; cx.textAlign = 'center'; cx.fillStyle = ok ? '#0d2a17' : '#2c0a08'; cx.fillText('8:88', 128, 88); cx.fillStyle = ok ? '#5dff8a' : s <= 10 ? '#ff6a5a' : '#ff3a2c'; cx.fillText(t, 128, 88); clockT.needsUpdate = true; };
    // the light: its own colour, never burnt out to white (half the manual asks what colour it is), with a glow round it
    const bulbM = keep(new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff0000, emissiveIntensity: 0.8, roughness: 0.35 })), bulb = new THREE.Mesh(keep(new THREE.SphereGeometry(0.085, 18, 12)), bulbM); bulb.position.set(0.73, 0.23, -0.31); rig.add(bulb);
    const auraM = keep(new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), aura = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.62, 0.62)), auraM); aura.rotation.x = -PI / 2; aura.position.set(0.73, 0.182, -0.31); rig.add(aura);
    const setBulb = hex => { bulbM.emissive.setHex(hex); bulbM.color.setHex(hex).multiplyScalar(0.35); auraM.color.setHex(hex); };
    const battG = keep(new THREE.CylinderGeometry(0.05, 0.05, 0.17, 16)), battM = keep(new THREE.MeshStandardMaterial({ color: 0xe0ac24, roughness: 0.35, metalness: 0.35 })), battery = geoOf(Gp(P(new THREE.CylinderGeometry(0.05, 0.05, 0.115, 16), 0xe0a81c, [0, -0.0275, 0]), P(new THREE.CylinderGeometry(0.051, 0.051, 0.055, 16), 0x20242a, [0, 0.0575, 0]), P(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), 0xd8dee4, [0, 0.095, 0]))), batts = [0, 1, 2].map(i => { const b = new THREE.Mesh(battery, SKIN); b.rotation.x = -PI / 2; b.position.set(0.6 + i * 0.13, 0.205, 0.14); b.castShadow = true; rig.add(b); return b; });
    // the wires: each is two halves, so a cut one can spring apart. One material a wire, so a tunnel can repaint it.
    const wireG = new THREE.Group(); rig.add(wireG); let wires = [];
    const ends = new THREE.InstancedMesh(battG, battM, 12); ends.frustumCulled = false; rig.add(ends); // the terminals, two a wire
    function dropWires() { for (const w of wires) { w.a.children[0].geometry.dispose(); w.b.children[0].geometry.dispose(); w.mat.dispose(); wireG.remove(w.g); } wires = []; }
    function buildWires(bomb) {
      dropWires(); const N = bomb.wires.length, gap = N > 5 ? 0.142 : 0.16;
      bomb.wires.forEach((col, i) => {
        const x = (i - (N - 1) / 2) * gap, wob = (rnd() - 0.5) * 0.05, g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: HEX[col], emissive: HEX[col], emissiveIntensity: 0.5, roughness: 0.45 });
        const pts = k => [0, 1, 2, 3, 4].map(j => { const u = (k ? 0.5 : 0) + j / 8; return new THREE.Vector3(wob * Math.sin(u * PI), Math.sin(u * PI) * 0.075 + 0.012, -0.3 + u * 0.62); });
        const half = k => { const pivot = new THREE.Group(), p = pts(k), base = p[k ? 4 : 0].clone(); pivot.position.copy(base); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v => v.clone().sub(base))), 10, 0.024, 8), mat); m.castShadow = true; pivot.add(m); g.add(pivot); return pivot; };
        g.position.set(x, 0.172, 0); const a = half(0), b = half(1); wireG.add(g); wires.push({ g, a, b, x, col, mat, cut: false, fly: 0 });
      });
      for (let i = 0; i < 12; i++) { const w = wires[i >> 1]; dummy.position.set(w ? w.x : 0, 0.192, i % 2 ? 0.32 : -0.3); if (w) dummy.scale.set(0.68, 0.31, 0.68); else dummy.scale.set(0, 0, 0); dummy.updateMatrix(); ends.setMatrixAt(i, dummy.matrix); } ends.instanceMatrix.needsUpdate = true;
    }
    function paintWires() { for (let i = 0; i < wires.length; i++) { const w = wires[i]; w.col = bomb.wires[i]; if (w.cut) continue; w.mat.color.set(HEX[w.col]); w.mat.emissive.set(HEX[w.col]); w.mat.emissiveIntensity = 0.5; } }
    // a number over each wire still in one piece, the same as on the cutter's phone ("the 2nd wire from the left" was a count along the picture every time)
    const nc = document.createElement('canvas'); nc.width = 890; nc.height = 130; const nx = nc.getContext('2d'), numT = keep(new THREE.CanvasTexture(nc)); numT.colorSpace = THREE.SRGBColorSpace; numT.anisotropy = 4;
    const nums = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.89, 0.13)), keep(new THREE.MeshBasicMaterial({ map: numT, transparent: true }))); nums.rotation.x = -0.75; nums.position.set(0, 0.225, -0.4); rig.add(nums);
    function drawNums() {
      nx.clearRect(0, 0, 890, 130); nx.font = '800 92px Oxanium, system-ui, sans-serif'; nx.textAlign = 'center';
      wires.forEach((w, i) => { const k = live.indexOf(i), px = 445 + w.x * 1000; nx.fillStyle = k < 0 ? '#1a1e23' : '#f4f1e6'; nx.beginPath(); nx.roundRect(px - 46, 10, 92, 110, 16); nx.fill(); nx.fillStyle = k < 0 ? '#4a525b' : '#14181c'; nx.fillText(k < 0 ? '×' : k + 1, px, 98); });
      numT.needsUpdate = true;
    }
    // the cutters, in a big cartoon glove
    const tool = new THREE.Group(), jawA = new THREE.Group(), jawB = new THREE.Group(), glove = new THREE.Group();
    for (const [j, steel] of [[jawA, 0xdde4ea], [jawB, 0xb4bec6]]) { j.add(P(new THREE.BoxGeometry(0.03, 0.025, 0.17), steel, [0, 0, -0.085]), P(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 8), 0xe8342a, [0, 0, 0.12], { r: [PI / 2, 0, 0] })); bake(j, [], { shadows: true }); }
    tool.add(jawA, jawB, glove); tool.position.set(0, 0.3, 0.7); rig.add(tool);
    function setGlove(seat) { glove.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); glove.clear(); const col = new THREE.Color(ctx.color(seat)), g = Gp(P(new THREE.SphereGeometry(0.085, 14, 10), col, [0, 0, 0.24], { s: [1.1, 0.8, 1.2] }), P(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 12), 0xf4f1e6, [0, -0.01, 0.35], { r: [PI / 2 - 0.12, 0, 0] }), P(new THREE.CylinderGeometry(0.056, 0.08, 0.5, 12), col.clone().multiplyScalar(0.7), [0, -0.04, 0.6], { r: [PI / 2 - 0.12, 0, 0] }), P(new THREE.SphereGeometry(0.036, 8, 6), col, [-0.085, 0.02, 0.19], { s: [1, 1, 1.7], r: [0, -0.5, 0] }), ...[-0.055, 0, 0.055].map(x => P(new THREE.SphereGeometry(0.034, 8, 6), col, [x, 0.035, 0.165], { s: [1, 1, 1.6] }))); glove.add(bake(g, [], { shadows: true })); } // (the last cutter's glove is freed: cleared only, it stayed on the graphics card, two a game)
    // ----- BANG: a ball of fire that turns to smoke, bits of bomb in the air, a black ring on the crate, soot on everybody -----
    const PN = 17, puffs = softPuffs(PN, keep, { fog: false }); scene.add(puffs.mesh); const PF = Array.from({ length: PN }, (_, i) => ({ a: i * 2.4, r: 0.35 + (i * 0.37) % 1, up: 0.5 + (i * 0.53) % 1, s: 0.7 + (i * 0.29) % 0.7 })), FIRE = [[0, 0xfff6d8], [0.12, 0xffd060], [0.3, 0xff7a24], [0.5, 0x6a3a28], [1, 0x2c2826]].map(([k, h]) => [k, new THREE.Color(h)]);
    const BN = 44, bits = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshLambertMaterial({ fog: false })), BN), BT = Array.from({ length: BN }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, a: 0.05, b: 0.05, c: 0.05, on: false })); bits.frustumCulled = false; bits.visible = false; for (let i = 0; i < BN; i++) bits.setColorAt(i, tint.set(0xffffff)); scene.add(bits);
    const scorch = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.4, 1.5)), keep(new THREE.MeshBasicMaterial({ color: 0x0c0906, map: glowTex(keep, { falloff: 0.7 }), transparent: true, depthWrite: false }))); scorch.rotation.x = -PI / 2; scorch.position.set(0, TOP + 0.012, -0.1); scorch.visible = false; scene.add(scorch);
    const SOOT = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, color: 0x857a70 }));
    const soot = (w, on) => w.ch.root.traverse(o => { if (o.isMesh && o.material === (on ? SKIN : SOOT)) o.material = on ? SOOT : SKIN; });
    const sparkM = keep(new THREE.MeshBasicMaterial({ map: glow, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), spark = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), sparkM); spark.rotation.x = -PI / 2 + 0.5; spark.visible = false; rig.add(spark);
    let boomT = -1, sparkT = 0, beatT = 0, camPush = 0;
    // throw(kind): bits of the bomb, or paper when it is defused
    function toss(party) {
      bits.visible = true; const cols = party ? COLORS.map(c => c.hex) : ['#3b424b', '#2a3037', '#d8a51f', '#8a6a3a', ...bomb.wires.map(c => HEX[c])];
      BT.forEach((b, i) => { const a = Math.random() * PI * 2, v = party ? 0.4 + Math.random() * 1.1 : 1 + Math.random() * 2.6; b.on = true; b.x = Math.cos(a) * 0.3 * (party ? 2.4 : 1); b.z = -0.2 + Math.sin(a) * 0.2; b.y = TOP + 0.35; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v * 0.7 - (party ? 0.5 : 0.4); b.vy = party ? 2.6 + Math.random() * 2 : 2 + Math.random() * 3.6; b.r = a; b.w = (Math.random() - 0.5) * (party ? 9 : 22); b.a = party ? 0.05 : 0.03 + Math.random() * 0.1; b.b = party ? 0.006 : 0.02 + Math.random() * 0.03; b.c = party ? 0.035 : 0.03 + Math.random() * 0.07; b.party = party; bits.setColorAt(i, tint.set(cols[i % cols.length])); }); bits.instanceColor.needsUpdate = true;
    }
    function flyBits(dt) {
      if (!bits.visible) return; let any = false;
      BT.forEach((b, i) => {
        if (b.on) { any = true; b.vy -= (b.party ? 3.2 : 9) * dt; if (b.party) { b.vy = Math.max(b.vy, -0.75); b.vx *= 1 - dt * 1.2; b.vz *= 1 - dt * 1.2; } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.w * dt; if (b.y < 0.02) b.on = false; }
        const s = b.on ? 1 : 0; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.r, b.r * 0.7, b.r * 0.4); dummy.scale.set(b.a * s, b.b * s, b.c * s); dummy.updateMatrix(); bits.setMatrixAt(i, dummy.matrix);
      }); dummy.rotation.set(0, 0, 0); bits.instanceMatrix.needsUpdate = true; if (!any) bits.visible = false;
    }
    function flyPuffs(dt) {
      if (boomT < 0) return; boomT += dt; const life = 3.4;
      PF.forEach((p, i) => {
        const t = boomT - (i % 5) * 0.03, k = t / life; if (t < 0 || k >= 1) { puffs.set(i, 0, 0, 0, 0, null, 0); return; }
        const burst = 1 - Math.exp(-t * 5), x = Math.cos(p.a) * p.r * burst * 1.25, z = -0.35 + Math.sin(p.a) * p.r * burst * 0.45, y = TOP + 0.25 + p.up * burst * 0.75 + t * t * 0.13 + t * 0.25, s = (0.16 + burst * 0.42 + t * 0.1) * p.s;
        let j = 0; const h = Math.min(1, t / 1.5); while (j < FIRE.length - 2 && h > FIRE[j + 1][0]) j++; tint.copy(FIRE[j][1]).lerp(FIRE[j + 1][1], clamp((h - FIRE[j][0]) / (FIRE[j + 1][0] - FIRE[j][0]), 0, 1));
        puffs.set(i, x, y, z, s, tint, Math.min(1, 1.5 * Math.pow(1 - k, 1.6)));
      }); puffs.flush(); if (boomT > life + 0.3) boomT = -1;
    }
    // everyone else, hanging on behind the crate
    const W = players.map(seat => { const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(0.7); const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.55 }); tag.position.y = ch.height + 0.12; ch.root.add(tag); scene.add(ch.root); return { seat, ch, tag, take: 0, give: 0, win: false, note: '', time: null, trip: 0, scraps: [] }; });
    if (!ctx.test) for (const [nm, f] of [['r-bang', 'kenney-scifi/explosionCrunch_000.ogg'], ['r-low', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['r-snip', 'kenney-impact/impactMetal_light_002.ogg'], ['r-ok', 'kenney-jingles/jingles_STEEL07.ogg'], ['r-new', 'kenney-scifi/computerNoise_001.ogg']]) ctx.sound(nm, f);

    hud.innerHTML = `<div class="alarm"></div><div class="dark"></div><div class="side"><div class="tagx"></div><div class="cut"></div><div class="dots"><span>CUTS</span><div></div></div><div class="rule"></div><div class="solo"></div></div><div class="hold">HOLD ON</div><div class="track"><span class="lbl">NEXT TUNNEL</span><div class="line"><i class="tun"></i><b class="loco"></b></div><span class="secs"></span></div><div class="truth"></div><div class="flash"></div>`;
    const $ = q => hud.querySelector(q), el = { tag: $('.tagx'), cut: $('.cut'), rule: $('.rule'), dots: $('.dots div'), flash: $('.flash'), solo: $('.solo'), track: $('.track'), tun: $('.track .tun'), secs: $('.track .secs'), truth: $('.truth') };

    let T = 0, idx = -1, first = Math.floor(rnd() * n), phase = 'brief', pt = 0, bomb = null, plan = null, live = [], stage = null, cuts = 0, left = 0, aim = -1, aimT = 0, cutter = null, snip = 0, shake = 0, tick = 0, defused = 0, used = 0;
    let shiftT = 0, every = 0, dark = 0, joltT = 0, horn = false, clack = 0, tunnels = 0, jolts = 0, goneT = 0, lookT = 0, botT = 0, tvScraps = [], secsNow = '';
    const G = { scene, camera, done: false, results: [], headline: '', W, get phase() { return phase; }, get stage() { return stage; }, get bomb() { return bomb; }, get live() { return live; }, get cutter() { return cutter; }, get aim() { return aim; }, get left() { return left; }, get hands() { return W.filter(w => w !== cutter).map(w => w.scraps); }, get tvScraps() { return tvScraps; }, get bombNo() { return idx + 1; },
      get dark() { return dark; }, get shiftT() { return shiftT; }, get horn() { return horn; }, get glove() { return glove; }, get tunnels() { return tunnels; }, get jolts() { return jolts; }, get colors() { return live.map(i => bomb.wires[i]); } };
    const nextJolt = () => 8 + rnd() * 7, awake = w => w.seat.on !== false, person = w => awake(w) && !w.seat.bot;
    const readers = () => W.filter(w => w !== cutter && person(w));

    // the readers stand in a row behind the crate, holding on; the cutter is the one holding the cutters
    function lineUp() {
      const others = W.filter(w => w !== cutter);
      others.forEach((w, i) => { const r = w.ch.root; r.visible = true; r.position.set((i - (others.length - 1) / 2) * Math.min(0.66, 3.55 / Math.max(1, others.length)), 0.2, -1.5); r.rotation.set(0, 0, 0); w.ch.st.move = 'panic'; w.trip = 0; });
      cutter.ch.root.visible = false; setGlove(cutter.seat); el.cut.innerHTML = `CUTTER: <b style="--pc:${ctx.color(cutter.seat)}">${esc(cutter.seat.name)}</b>`;
      for (const w of W) ctx.status(w.seat, { msg: w === cutter ? 'CUTTER' : 'READER' });
    }
    function nextBomb() {
      idx++; plan = PLAN[Math.min(idx, PLAN.length - 1)]; bomb = makeBomb(plan.wires, rnd); live = bomb.wires.map((_, i) => i); cuts = 0; aim = -1; left = FUSE || plan.secs; used = 0; goneT = 0; stage = null;
      for (let k = 0; k < n; k++) { cutter = W[(first + idx + k) % n]; if (awake(cutter)) break; } // (a phone that is asleep loses its turn, not everybody's bomb)
      every = SHIFT >= 0 ? SHIFT : plan.shift; shiftT = every; dark = 0; joltT = nextJolt(); horn = false; clearTunnel(); hud.classList.remove('dark', 'hold', 'calm', 'late', 'boom');
      lidM.map && lidM.map.dispose(); lidM.map = plate(bomb); lidM.needsUpdate = true; buildWires(bomb); drawNums(); setBulb(LIGHT_HEX[bomb.light]); batts.forEach((b, i) => b.visible = i < bomb.batteries);
      rig.visible = wedge.visible = true; scorch.visible = false; bits.visible = false; boomT = -1; for (let i = 0; i < PN; i++) puffs.set(i, 0, 0, 0, 0, null, 0); puffs.flush(); for (const w of W) { soot(w, false); w.scraps = []; w.tag.visible = true; } tvScraps = []; shown = ''; drawClock(left);
      lineUp(); el.tag.textContent = `BOMB ${idx + 1} OF ${BOMBS}`; el.solo.innerHTML = ''; el.track.style.display = every > 0 ? '' : 'none'; dots();
      phase = 'brief'; pt = ctx.test ? 0.8 : 3.4; ctx.banner(`BOMB ${idx + 1}`, `${cutter.seat.name} has the cutters`, pt);
      for (const w of W) ctx.screen(w.seat, w === cutter ? { kind: 'wait', title: 'You have the cutters', body: 'You cannot see the manual. Make them read it to you. Mind the tunnels.' } : { kind: 'wait', title: 'You have the manual', body: 'A scrap of it, anyway. Read it OUT LOUD when it shows up.' });
    }
    function dots() { el.dots.innerHTML = Array.from({ length: plan.cuts }, (_, i) => `<i class="${i < cuts ? 'ok' : ''}"></i>`).join(''); el.rule.textContent = readers().length ? 'Readers: shout your scrap. Only ONE is telling the truth.' : 'Only ONE scrap is telling the truth.'; }
    function cutterScreen() {
      if (dark > 0) return;
      ctx.screen(cutter.seat, { kind: 'pick', title: aim < 0 ? 'Tap a wire to aim' : 'Tap it AGAIN to cut', cols: 2, wide: live.length, sel: aim < 0 ? undefined : 'w' + aim, keep: true, pages: tvScraps.length ? tvScraps.map(s => ({ head: 'SCRAP ' + s.n, text: s.text })) : undefined,
        options: live.map((wi, k) => ({ id: 'w' + wi, label: `${k + 1} · ${NAME[bomb.wires[wi]]}`, color: HEX[bomb.wires[wi]] })), sub: 'Wires are listed left to right. Cut ones are gone. In a tunnel they change colour.' });
    }
    function readerScreen(w) {
      if (w.scraps.length) ctx.screen(w.seat, { kind: 'text', title: 'Read it out loud', pages: w.scraps.map(s => ({ head: 'SCRAP ' + s.n, text: s.text })), sub: 'Only one scrap in the room is true. Count only the wires that are still in one piece. A tunnel changes everything.' });
      else ctx.screen(w.seat, { kind: 'wait', title: 'Your scrap went to a friend', body: 'You get a new one when the manual changes.' });
    }
    // with nobody to read them out (you are alone, or the others are bots or asleep) the scraps go up on the TV as well as on the cutter's phone
    function onTV(list) { tvScraps = list; el.solo.innerHTML = list.map(sc => `<p><b>SCRAP ${sc.n}</b>${esc(sc.text)}</p>`).join(''); }
    function newStage() {
      const rd = readers(), want = Math.max(plan.level >= 1 ? 4 : 3, Math.min(6, rd.length));
      stage = makeStage(bomb, live, { scraps: want, level: plan.level, rnd }); aim = -1; for (const w of W) w.scraps = [];
      deal(stage.scraps, rd.length, rnd).forEach((h, i) => { rd[i].scraps = h; }); onTV(rd.length ? [] : stage.scraps);
      for (const w of W) if (w !== cutter) { readerScreen(w); if (w.scraps.length) ctx.vibrate(w.seat, 60); }
      cutterScreen(); dots(); drawNums(); botT = 6 + Math.random() * 6;
    }
    // Phones that fall asleep in the middle of a bomb: a reader's scraps go to whoever holds the fewest (one of them is the true
    // one: without it the bomb could not be solved), and after three seconds the cutters go to the next friend who is awake.
    function lookRound(dt) {
      if (dark > 0) return;
      if (awake(cutter)) goneT = 0;
      else if ((goneT += dt) > 3) {
        const at = W.indexOf(cutter), next = W.map((_, k) => W[(at + 1 + k) % n]).filter(w => w !== cutter), to = next.find(person) || next.find(awake);
        if (to) { goneT = 0; const was = cutter.seat.name; cutter = to; left += 10; if (every > 0) { shiftT = Math.max(shiftT, 12); horn = false; } lineUp(); ctx.banner(`${to.seat.name} has the cutters`, `${was}'s phone fell asleep`, ctx.test ? 0.6 : 2); ctx.vibrate(to.seat, 300); newStage(); return; }
      }
      if ((lookT -= dt) > 0) return; lookT = 0.4;
      const lost = W.filter(w => w !== cutter && w.scraps.length && !awake(w)); if (!lost.length) return;
      const rd = readers(), loose = lost.flatMap(w => w.scraps); for (const w of lost) { w.scraps = []; readerScreen(w); }
      if (!rd.length) { onTV([...tvScraps, ...loose]); cutterScreen(); dots(); return; }
      const got = new Set(); for (const s of loose) { const w = rd.slice().sort((a, b) => a.scraps.length - b.scraps.length)[0]; w.scraps.push(s); got.add(w); }
      for (const w of got) { readerScreen(w); ctx.vibrate(w.seat, 120); }
    }
    // into the tunnel: lights out, phones dark, the wires start to shimmer
    function tunnel() {
      if (phase !== 'live' || dark > 0) return;
      dark = DARK; tunnels++; aim = -1; horn = false; way = 1; tunX = 37; tun.visible = true; hud.classList.add('dark'); hud.classList.remove('hold');
      ctx.noise({ dur: 0.8, vol: 0.3, f: 260 }); shake = Math.max(shake, 0.25);
      for (const w of W) ctx.screen(w.seat, w === cutter ? { kind: 'wait', title: 'TUNNEL', body: 'Pitch black. The wires are changing colour. Hands off.' } : { kind: 'wait', title: 'TUNNEL', body: 'The wires are changing colour. Your scrap is no good now: a new one is coming.' });
      for (const w of W) ctx.vibrate(w.seat, 150);
    }
    function outOfTunnel() {
      dark = 0; way = -1; tunX = -24; hud.classList.remove('dark');
      bomb.wires = recolor(bomb, live, rnd); paintWires(); shiftT = every; joltT = Math.max(joltT, 4);
      ctx.banner('NEW COLOURS', 'and a new manual', ctx.test ? 0.6 : 1.4); if (ctx.hasSound('r-new')) ctx.sfx('r-new', 0.6); newStage();
    }
    // the track jolts: the cutters slip off their wire
    function jolt() {
      if (phase !== 'live' || dark > 0) return;
      jolts++; shake = Math.max(shake, 0.75); hud.classList.remove('hold'); ctx.noise({ dur: 0.4, vol: 0.4, f: 320 }); ctx.tone({ type: 'sine', f0: 90, f1: 40, dur: 0.3, vol: 0.18 });
      for (const w of W) if (w !== cutter && w.ch.root.visible && rnd() < 0.6) { w.trip = 0.9; w.ch.st.move = 'tumble'; }
      if (aim >= 0) { aim = -1; botT = Math.max(botT, 1.5); ctx.vibrate(cutter.seat, 200); ctx.banner('JOLT', 'the cutters slipped: aim again', ctx.test ? 0.5 : 1.1); cutterScreen(); }
      joltT = nextJolt();
    }
    function bang(why) {
      phase = 'boom'; pt = ctx.test ? 1.2 : 5; shake = 1; rig.visible = wedge.visible = false; scorch.visible = true; dark = 0; clearTunnel(); hud.classList.remove('calm', 'dark', 'hold', 'late'); hud.classList.add('boom'); el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go');
      ctx.sfx(ctx.hasSound('r-bang') ? 'r-bang' : 'thud', 1); if (ctx.hasSound('r-low')) ctx.sfx('r-low', 0.9); ctx.noise({ dur: 0.9, vol: 0.5, f: 500 }); boomT = 0; toss(false);
      for (const w of W) { w.take += w === cutter ? 2 : 1; w.ch.root.visible = true; w.tag.visible = w !== cutter; soot(w, true); w.ch.st.move = w === cutter ? 'sit' : 'tumble'; w.trip = w === cutter ? 0 : 0.7; ctx.vibrate(w.seat, 400); ctx.screen(w.seat, { kind: 'wait', title: 'BANG', body: w === cutter ? `${why} That is 2 sips.` : `${cutter.seat.name} blew you up. Drink.` }); }
      cutter.ch.root.position.set(0, TOP, -0.35); cutter.ch.root.rotation.set(0, 0, 0); cutter.blew = true; cutter.note = cutter.win ? `${cutter.note} · blew one up` : 'Blew everyone up'; // a cutter who defused an earlier bomb keeps that on the card
      // who had it right all along
      const t = stage ? trueScraps(stage, bomb, live) : [], at = stage ? live.indexOf(stage.safe) : -1, had = s => { const w = W.find(w => w.scraps.includes(s)); return w ? `<b style="--pc:${ctx.color(w.seat)}">${esc(w.seat.name)}</b> had it: ` : ''; };
      el.truth.innerHTML = t.length ? `<h3>THE TRUE ONE</h3>${t.map(s => `<p>${had(s)}${esc(s.text)}</p>`).join('')}<h4>It was wire ${at + 1}, <i style="--wc:${HEX[bomb.wires[stage.safe]]}">${NAME[bomb.wires[stage.safe]]}</i></h4>` : '';
      ctx.banner('BANG', why, pt);
    }
    function safe() {
      phase = 'safe'; pt = ctx.test ? 1.2 : 3.4; defused++; cutter.give += 1; cutter.win = true; cutter.time = used; cutter.note = (cutter.blew ? 'Blew one up · ' : '') + `Defused it in ${Math.round(used)} s`;
      hud.classList.add('calm'); hud.classList.remove('hold', 'late'); setBulb(0x2aff5a); drawClock(Math.max(0, left), true); toss(true); ctx.sfx(ctx.hasSound('r-ok') ? 'r-ok' : 'ding', 0.9);
      for (const w of W) { w.ch.st.move = 'cheer'; w.trip = 0; ctx.screen(w.seat, { kind: 'wait', title: 'Defused', body: w === cutter ? 'Steady hands on a moving train. You hand out a sip.' : `${cutter.seat.name} did it. Somehow.` }); }
      ctx.banner('DEFUSED', `${cutter.seat.name} with ${Math.ceil(left)} s to spare`, pt);
    }
    function cut(wi) {
      const w = wires[wi]; if (!w || w.cut || phase !== 'live' || dark > 0) return;
      w.cut = true; w.fly = 0.001; w.mat.color.multiplyScalar(0.22); w.mat.emissiveIntensity = 0.03; // a cut wire goes dull: only the ones in one piece count
      snip = 0.3; sparkT = 0.25; spark.visible = true; spark.position.set(w.x, 0.27, 0.0); shake = Math.max(shake, 0.12); ctx.sfx(ctx.hasSound('r-snip') ? 'r-snip' : 'click', 0.9);
      if (wi !== stage.safe) { bang(`${cutter.seat.name} cut the wrong wire.`); return; }
      cuts++; live = live.filter(i => i !== wi); aim = -1;
      if (cuts >= plan.cuts) { dots(); drawNums(); safe(); return; }
      if (every > 0) { shiftT = Math.max(shiftT, 8); horn = false; } // (the tunnel is put off, so its horn blows again)
      ctx.banner('NEW SCRAPS', 'the manual just changed', 1.3); if (ctx.hasSound('r-new')) ctx.sfx('r-new', 0.6); newStage();
    }
    function touch(wi) {
      if (phase !== 'live' || dark > 0 || !live.includes(wi)) return;
      if (aim !== wi) { aim = wi; aimT = T; ctx.tone({ type: 'square', f0: 700, f1: 700, dur: 0.05, vol: 0.06 }); cutterScreen(); } else if (ctx.test || T - aimT >= AGAIN) cut(wi);
    }
    // (a bot's random taps blew up every bomb it was given within seconds: it listens to the readers for a while, and mostly gets it right)
    G.onPick = (seat, id) => { if (cutter && seat === cutter.seat && !seat.bot && /^w\d+$/.test(id)) touch(+id.slice(1)); };
    function botCuts(dt) { if ((botT -= dt) > 0) return; if (aim >= 0) { touch(aim); return; } touch(Math.random() < 0.8 ? stage.safe : live[Math.floor(Math.random() * live.length)]); botT = 1.3; }
    G.cut = cut; G.tunnel = tunnel; G.jolt = jolt; G.touch = touch; // for the tests
    function finish() {
      const fast = W.filter(w => w.time != null).sort((a, b) => a.time - b.time); if (fast.length > 1) { fast[0].give += 2; fast[0].note += ' · fastest'; } // (somebody has to have been slower)
      G.results = W.map(w => ({ id: w.seat.uid, take: w.take, give: w.give, win: w.win, note: w.note || (w.take ? `Blown up ${w.take}×` : 'Read like a pro') }));
      G.headline = defused === BOMBS ? `All ${BOMBS} bombs defused. Unbelievable.` : defused ? `${defused} of ${BOMBS} bombs defused` : 'Every single bomb went off'; G.done = true;
    }
    // a window narrower than 16:9 keeps the whole bomb in the picture
    G.resize = (w, h) => { const a = Math.max(0.5, w / h), t = Math.tan(FOV * PI / 360) * Math.max(1, 1.7 / a); camera.fov = Math.atan(t) * 360 / PI; camera.aspect = w / h; camera.updateProjectionMatrix(); };

    G.update = dt => {
      T += dt; moveOutside(dt);
      // the rails: a double clack at every joint, louder in a tunnel
      if ((clack -= dt) <= 0) { clack = 18 / SPD; ctx.noise({ dur: 0.04, vol: dark > 0 ? 0.08 : 0.04, f: 900 }); ctx.noise({ dur: 0.04, vol: dark > 0 ? 0.07 : 0.035, f: 800, at: 0.12 }); }
      if (phase === 'brief') { if ((pt -= dt) <= 0) { phase = 'live'; newStage(); } }
      else if (phase === 'live') {
        left -= dt; used += dt; drawClock(Math.max(0, left)); hud.classList.toggle('late', left <= 10);
        if ((tick -= dt) <= 0) { tick = left <= 10 ? 0.25 : left <= 25 ? 0.5 : 1; ctx.tone({ type: 'square', f0: 1100, f1: 1100, dur: 0.04, vol: 0.05 }); }
        if (left <= 15 && (beatT -= dt) <= 0) { beatT = left <= 6 ? 0.45 : 0.7; ctx.tone({ type: 'sine', f0: 72, f1: 44, dur: 0.13, vol: 0.16 }); }
        if (dark > 0) { if ((dark -= dt) <= 0) outOfTunnel(); }
        else {
          if (every > 0 && (horn || left > LAST || shiftT > 3.2)) { shiftT -= dt; if (shiftT <= 3 && !horn) { horn = true; ctx.tone({ type: 'sawtooth', f0: 311, f1: 300, dur: 1.0, vol: 0.06 }); ctx.tone({ type: 'sawtooth', f0: 370, f1: 360, dur: 1.0, vol: 0.05 }); } if (shiftT <= 0) tunnel(); }
          if (JOLTS && dark <= 0) { joltT -= dt; hud.classList.toggle('hold', joltT <= 1.4); if (joltT <= 0) jolt(); }
          lookRound(dt); if (dark <= 0 && cutter.seat.bot) botCuts(dt);
        }
        if (phase === 'live' && left <= 0) bang('Out of time.');
      } else if ((pt -= dt) <= 0) { if (idx + 1 >= BOMBS) finish(); else nextBomb(); }
      // the tunnel strip on the HUD: the black block slides in toward the train
      if (every > 0) { const k = dark > 0 ? 0 : clamp(shiftT / every, 0, 1), s = dark > 0 ? 'IN THE TUNNEL' : phase !== 'live' ? '' : left <= LAST && !horn && shiftT <= 3.3 ? 'NO MORE' : `${Math.ceil(shiftT)} s`; el.tun.style.transform = `translateX(${(k * 100).toFixed(1)}%)`; if (s !== secsNow) el.secs.textContent = secsNow = s; }
      // lights, camera, panic. In a tunnel the car's own lights stutter and the lamps outside flash past.
      const beat = 0.5 + 0.5 * Math.sin(T * (phase === 'live' && left <= 10 ? 14 : 5.6)), hot = phase === 'live' && left <= 10; alarm.intensity = phase === 'safe' ? 0 : (1.2 + beat * (hot ? 13 : 5)) * (1 + black * 0.9); flare.material.opacity = phase === 'safe' ? 0 : 0.25 + 0.75 * beat;
      bulbM.emissiveIntensity = phase === 'safe' ? 1 : 0.62 + beat * 0.3; auraM.opacity = 0.35 + beat * 0.35;
      const lampBy = Math.max(0, Math.cos((runX / 7) * PI * 2)) * (Math.random() < 0.9 ? 1 : 0.2), lit = 1 - black * (0.9 - 0.4 * lampBy), blast = boomT >= 0 && boomT < 0.6 ? (1 - boomT / 0.6) * 3 : 0; hemi.intensity = 1.05 * lit + blast * 0.6; lamp.intensity = 1.9 * lit; dusk.intensity = 2.6 * (1 - black) + black * lampBy * 1.6 + blast;
      if (dark > 0) wires.forEach((w, i) => { if (!w.cut) { w.mat.emissive.setHSL((T * 1.6 + i * 0.17) % 1, 1, 0.5); w.mat.color.copy(w.mat.emissive); w.mat.emissiveIntensity = 1; } });
      // the train rocks; the camera creeps in on the bomb as the clock runs down, and leans toward the wire in the cutters
      const push = phase === 'live' ? clamp((1 - left / plan.secs) * 1.15, 0, 1) : phase === 'safe' ? -0.25 : phase === 'boom' ? -0.5 : 0; camPush += (push - camPush) * Math.min(1, dt * 1.5); const pk = camPush, lean = tool.position.x * Math.max(0, pk);
      const rock = Math.sin(T * 1.7) * 0.02 + Math.sin(T * 9.3) * 0.004, bob = Math.max(0, Math.sin(T * PI * 2 * SPD / 18)) * 0.006;
      shake = Math.max(0, shake - dt * 1.4); camera.position.set(CAM.x + (Math.random() - 0.5) * shake * 0.25 + rock + lean * 0.22, CAM.y + (Math.random() - 0.5) * shake * 0.25 - pk * 0.12 + bob, CAM.z - pk * 0.25);
      camera.lookAt(LOOK.x + lean * 0.3, LOOK.y - pk * 0.08, LOOK.z); camera.rotation.z += rock * 0.6;
      rig.rotation.z = Math.sin(T * 1.7 + 0.4) * 0.012 + (Math.random() - 0.5) * shake * 0.05;
      flyPuffs(dt); flyBits(dt);
      if (sparkT > 0) { sparkT -= dt; const k = 1 - Math.max(0, sparkT) / 0.25; spark.scale.setScalar(0.15 + k * 0.6); sparkM.opacity = (1 - k) * 2; if (sparkT <= 0) spark.visible = false; }
      for (const w of wires) if (w.fly > 0 && w.fly < 1) { w.fly = Math.min(1, w.fly + dt * 5); const k = 1 - Math.pow(1 - w.fly, 3), r = 0.95 * k + 0.25 * Math.sin(w.fly * PI); w.a.rotation.x = -r; w.b.rotation.x = r; }
      for (const w of W) { if (!w.ch.root.visible) continue; if (w.trip > 0 && (w.trip -= dt) <= 0) w.ch.st.move = phase === 'live' ? 'panic' : phase === 'boom' ? 'sulk' : w.ch.st.move; if (w !== cutter || phase === 'boom') w.ch.root.rotation.z = rock * 2.5; w.ch.update(T, dt); }
      // the cutters wait at the edge of the lid, reach for the aimed wire, and bite when they cut
      const on = aim >= 0 && wires[aim] || snip > 0, tx = aim >= 0 && wires[aim] ? wires[aim].x : snip > 0 ? tool.position.x : 0.12, q = Math.min(1, dt * 12), quake = phase === 'live' && left <= 20 ? (20 - left) / 20 : 0;
      tool.position.x += (tx - tool.position.x) * q; tool.position.z += ((on ? 0.17 : 0.52) - tool.position.z) * q; tool.position.y += ((on ? 0.29 : 0.24) + Math.sin(T * 5) * 0.008 + (Math.random() - 0.5) * quake * 0.012 - tool.position.y) * q; tool.rotation.x = -0.3; tool.rotation.y += ((on ? 0 : 0.35) - tool.rotation.y) * q; tool.rotation.z = (Math.random() - 0.5) * (quake * 0.09 + shake * 0.3); tool.visible = (phase === 'live' && dark <= 0) || phase === 'safe';
      snip = Math.max(0, snip - dt); const open = snip > 0 ? 0.02 : 0.2 + Math.sin(T * 7) * 0.05; jawA.rotation.y = open; jawB.rotation.y = -open;
    };
    G.dispose = () => { for (const w of W) { soot(w, false); w.ch.dispose(); } dropWires(); lidM.map && lidM.map.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const m of [pines, oaks, poles, hills, tlamps, ends, bits, puffs.mesh]) m.dispose(); for (const o of own) o.dispose && o.dispose(); };
    nextBomb();
    return G;
  },
};
