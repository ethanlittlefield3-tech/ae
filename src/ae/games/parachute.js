// ---------- LAST PARACHUTE: seven friends jump out of a plane with one parachute between them ----------
// The camera looks straight down and falls with the crowd: the ground is far below and rushes up as the altimeter
// counts down from 12,000 feet. Everyone flies flat on their belly (the stick). Whoever does not wear the chute GRABs
// to rip it off whoever does; the wearer is a little heavier and KICKs to shove the crowd off. Cloud banks drift
// through and hide whoever is inside them; flocks of geese cross the sky and knock the chute loose (it flutters free
// until somebody touches it). Whoever wears it at 1,000 feet pulls, and lands on the X; everyone else finds the pond. Three jumps.
// No physics engine: everyone is a point on a flat plane (x, z) with a speed, and the screen is that plane from above.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { softPuffs } from '../puffs.js';
import { TOP, PULL, LOW, altAt, feet, canSteal, aimGrab, pace, jumpSips, tally } from './parachute-logic.js';

// the sky they fly in: RX to each side and RZ up and down the screen, a box with well rounded corners (edge() below)
const PI = Math.PI, RX = 18, RZ = 11, CS = 1.35, VMAX = 10, HEAVY = 0.86, ACC = 6.2, TURN = 9, BODY = 1.15;
const GRAB_V = 21, GRAB_T = 0.22, REACH = 1.7, BUFFER = 0.25, KICK_R = 3.0, KICK_V = 17, KICK_STUN = 0.7, PEEK = 2.5, NFX = 48;
const LOSE_STUN = 0.55, BIRD_R = 1.1, BIRD_V = 11, WARN = 1.6, PICK_R = 1.4, QUIET = 1.5, CLOUD_Y = 2.4, MAXB = 8, NSTREAK = 70, NDECK = 36;
const SAY = {
  steal: (a, b) => [`${a} RIPPED IT OFF ${b}`, `${a} HAS THE CHUTE`, `${b} IS A ROCK NOW`, `${a} SAYS MINE`, `${b} GOT MUGGED AT 300 MPH`],
  bird: n => [`${n} HIT A GOOSE`, `GOOSE 1, ${n} 0`, `${n} GOT HONKED`, `THE CHUTE IS LOOSE`],
  loose: ['IT\'S LOOSE', 'GRAB IT', 'FREE PARACHUTE'],
  cloud: n => [`${n} IS IN THE CLOUDS`, `WHERE DID ${n} GO`],
  kick: n => [`${n} SAID BACK OFF`, `${n} KICKED THE CROWD`],
  low: ['3,000 FEET: EVERYTHING IS FASTER', '3,000 FEET: GRAB, GRAB, GRAB'],
  pond: ['THE POND IS FULL', 'EVERYONE ELSE FOUND THE POND', 'BELLY FLOPS ALL ROUND'],
};
// how far out (x, z) is: over 1 is past the edge of the sky, and k * (x, z) is back on it. (An ellipse cut the corners off: the TV
// showed sky there that nobody could fly into.)
const edge = (x, z, rx = RX, rz = RZ) => { const e = (x / rx) ** 4 + (z / rz) ** 4; return e > 1 ? e ** -0.25 : 0; };
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ----- the ground, painted once on canvases: farmland from 12,000 feet, and the field you land in -----
function farmland(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  const cols = ['#6f9a43', '#86a94c', '#a8b25a', '#c9b56a', '#5d8a3c', '#9c8a52', '#7fa856', '#b9a35a', '#4f7d38'];
  const mid = new THREE.Color('#7f9f4c'), col = h => '#' + new THREE.Color(h).lerp(mid, 0.3).getHexString(); // (near one another in color: from 12,000 feet strong ones were a camouflage net)
  x.fillStyle = '#6a8f42'; x.fillRect(0, 0, 1024, 1024);
  for (let gy = 0; gy < 1024; gy += 64) for (let gx = 0; gx < 1024; gx += 64) { // fields, cut up a little differently in every square
    const split = rnd() < 0.5, k = 0.3 + rnd() * 0.4;
    const rects = split ? [[gx, gy, 64 * k, 64], [gx + 64 * k, gy, 64 * (1 - k), 64]] : [[gx, gy, 64, 64 * k], [gx, gy + 64 * k, 64, 64 * (1 - k)]];
    for (const [a, b, w, h] of rects) { x.fillStyle = col(cols[Math.floor(rnd() * cols.length)]); x.fillRect(a + 1, b + 1, w - 2, h - 2); if (rnd() < 0.35) { x.globalAlpha = 0.18; x.fillStyle = '#000'; for (let s = 0; s < w; s += 5) x.fillRect(a + s, b, 1.5, h); x.globalAlpha = 1; } }
  }
  x.strokeStyle = '#d8d2c2'; x.lineWidth = 4; for (let i = 0; i < 3; i++) { x.beginPath(); const y0 = rnd() * 1024; x.moveTo(0, y0); x.bezierCurveTo(340, y0 + (rnd() - 0.5) * 500, 680, y0 + (rnd() - 0.5) * 500, 1024, y0); x.stroke(); }
  x.strokeStyle = '#4b8fd0'; x.lineWidth = 9; x.beginPath(); const x0 = rnd() * 1024; x.moveTo(x0, 0); x.bezierCurveTo(x0 + 300, 300, x0 - 300, 700, x0 + 80, 1024); x.stroke();
  for (let i = 0; i < 260; i++) { x.fillStyle = rnd() < 0.5 ? '#2f5a2a' : '#3b6a30'; x.beginPath(); x.arc(rnd() * 1024, rnd() * 1024, 3 + rnd() * 6, 0, PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function landingField(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#79a84c'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 14; i++) { x.fillStyle = ['#8cb85a', '#6c9a40', '#a8b860', '#c4b26a'][i % 4]; x.save(); x.translate(rnd() * 1024, rnd() * 1024); x.rotate(rnd() * 0.3); x.fillRect(-140, -90, 280, 180); x.restore(); }
  x.fillStyle = '#3f86c8'; x.beginPath(); x.ellipse(760, 300, 150, 100, 0.4, 0, PI * 2); x.fill(); x.fillStyle = '#6aaee6'; x.beginPath(); x.ellipse(740, 290, 110, 64, 0.4, 0, PI * 2); x.fill(); // the pond everyone else lands in
  x.fillStyle = '#e8dcc0'; x.fillRect(0, 610, 1024, 22); x.fillRect(250, 0, 18, 1024);
  for (const [hx, hy, r] of [[150, 760, '#c2412f'], [210, 830, '#3a6ac0'], [330, 770, '#c2412f'], [120, 880, '#8a5a3a']]) { x.fillStyle = '#00000044'; x.fillRect(hx + 6, hy + 6, 70, 50); x.fillStyle = r; x.fillRect(hx, hy, 70, 50); x.fillStyle = '#ffffff55'; x.fillRect(hx, hy, 70, 6); }
  x.fillStyle = '#b8442e'; x.fillRect(560, 700, 120, 80); x.fillStyle = '#7a2a1e'; x.fillRect(560, 735, 120, 10); // the barn
  for (let i = 0; i < 160; i++) { x.fillStyle = rnd() < 0.5 ? '#2f5a2a' : '#406e32'; x.beginPath(); x.arc(rnd() * 1024, rnd() * 1024, 5 + rnd() * 9, 0, PI * 2); x.fill(); }
  x.strokeStyle = '#ffffff'; x.lineWidth = 16; x.beginPath(); x.arc(512, 512, 110, 0, PI * 2); x.stroke(); // the target: a big white X in a ring
  x.lineWidth = 26; x.beginPath(); x.moveTo(452, 452); x.lineTo(572, 572); x.moveTo(572, 452); x.lineTo(452, 572); x.stroke();
  x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(512, 512, 330, 512, 512, 512); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024); // no hard square edge in the farmland
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// woods, lakes and towns laid over the farmland, so that it reads as country and not as one pattern again and again (nothing over the landing field)
function country(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  const spot = far => { for (;;) { const a = rnd() * 1024, b = rnd() * 1024; if (Math.hypot(a - 512, b - 512) > far) return [a, b]; } };
  const blob = (px, pz, r, hue, n, soft) => { for (let i = 0; i < n; i++) { const a = rnd() * PI * 2, d = Math.sqrt(rnd()) * r, q = r * (0.3 + rnd() * 0.35), X = px + Math.cos(a) * d, Y = pz + Math.sin(a) * d * 0.7, g = x.createRadialGradient(X, Y, q * soft, X, Y, q); g.addColorStop(0, hue); g.addColorStop(1, hue + '00'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, q, 0, PI * 2); x.fill(); } };
  for (let i = 0; i < 20; i++) { const [a, b] = spot(120); blob(a, b, 28 + rnd() * 44, rnd() < 0.5 ? '#31592c' : '#3c6a33', 16, 0.55); }
  for (let i = 0; i < 6; i++) { const [a, b] = spot(150), r = 20 + rnd() * 26; x.save(); x.translate(a, b); x.rotate(rnd() * 3); for (const [k, h] of [[1.12, '#d8c998'], [1, '#3f86c8'], [0.72, '#5a9fdb']]) { x.fillStyle = h; x.beginPath(); x.ellipse(0, 0, r * k, r * 0.55 * k, 0, 0, PI * 2); x.ellipse(r * 0.6, r * 0.3, r * 0.6 * k, r * 0.4 * k, 0.5, 0, PI * 2); x.fill(); } x.restore(); }
  for (let i = 0; i < 7; i++) { const [a, b] = spot(130); blob(a, b, 20, '#b9b2a2', 7, 0.3); for (let k = 0; k < 90; k++) { const d = Math.sqrt(rnd()) * 26, q = rnd() * PI * 2; x.fillStyle = ['#c2553f', '#d9d3c6', '#7b7f86', '#a8553a'][k % 4]; x.fillRect(a + Math.cos(q) * d, b + Math.sin(q) * d * 0.8, 2 + rnd() * 2, 2 + rnd() * 2); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// the plane they fell out of, from above: patched wings, a red stripe, one engine that is not well
function makePlane() {
  const B = (a, b, c) => new THREE.BoxGeometry(a, b, c), W = 0xe9ecef, R = 0xd8432f, D = 0x3a4148, g = new THREE.Group();
  g.add(P(new THREE.CapsuleGeometry(1.35, 11, 6, 14), W, [0, 0, 0], { r: [PI / 2, 0, 0] }), P(B(1.0, 0.1, 11), R, [0, 1.34, 0.6]), P(B(1.7, 0.5, 1.0), 0x2b5f8c, [0, 1.0, -5.3]),
    P(B(25, 0.28, 3.1), W, [0, 0.55, -1.2]), P(B(3.2, 0.3, 3.12), R, [-10.9, 0.56, -1.2]), P(B(3.2, 0.3, 3.12), R, [10.9, 0.56, -1.2]), P(B(1.7, 0.1, 1.3), 0x8fa3ad, [5.2, 0.74, -0.8], { r: [0, 0.3, 0] }), P(B(1.2, 0.1, 1.5), 0xc9a86a, [-7.4, 0.74, -1.4], { r: [0, -0.2, 0] }),
    P(B(8.6, 0.24, 1.9), W, [0, 0.4, 6.4]), P(B(0.26, 2.2, 2.0), R, [0, 1.6, 6.5]), P(new THREE.CapsuleGeometry(0.62, 2.0, 4, 10), D, [-5.0, 0.5, -2.7], { r: [PI / 2, 0, 0] }), P(new THREE.CapsuleGeometry(0.62, 2.0, 4, 10), D, [5.0, 0.5, -2.7], { r: [PI / 2, 0, 0] }));
  g.scale.setScalar(0.8); return bake(g, [], { shadows: false });
}
// where the jump ends: a mown field with a big X, a pond beside it, a barn. X_AT and POND are where the lander and the rest come down
const X_AT = [-7, 0.5], POND = [5.6, 1.2, 7.6, 4.6];
function landingYard(rnd, keep) {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#7fb04e'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { x.globalAlpha = 0.35; x.fillStyle = ['#6c9c40', '#93c25e', '#77a849', '#a4c566'][i % 4]; x.fillRect(rnd() * 256, rnd() * 256, 2, 3 + rnd() * 4); } x.globalAlpha = 0.09; x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 256);
  const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36, 36); t.anisotropy = 4;
  const lawn = new THREE.Mesh(keep(new THREE.PlaneGeometry(320, 320)), keep(new THREE.MeshBasicMaterial({ map: t }))); lawn.rotation.x = -PI / 2; g.add(lawn);
  const flat = (rx, rz, hue, y) => { const m = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 40)), keep(new THREE.MeshBasicMaterial({ color: hue }))); m.rotation.x = -PI / 2; m.scale.set(rx, rz, 1); m.position.set(POND[0], y, POND[1]); g.add(m); };
  flat(POND[2] + 0.8, POND[3] + 0.7, 0xd9c893, 0.03); flat(POND[2], POND[3], 0x3f86c8, 0.06); flat(POND[2] * 0.74, POND[3] * 0.7, 0x5a9fdb, 0.09);
  const B = (a, b, d) => new THREE.BoxGeometry(a, b, d), props = new THREE.Group(), W = 0xffffff, [tx, tz] = X_AT;
  props.add(P(new THREE.RingGeometry(3.3, 3.9, 40), W, [tx, 0.05, tz], { r: [-PI / 2, 0, 0] }), P(B(5, 0.06, 0.8), W, [tx, 0.04, tz], { r: [0, PI / 4, 0] }), P(B(5, 0.06, 0.8), W, [tx, 0.04, tz], { r: [0, -PI / 4, 0] }));
  props.add(P(B(9, 5, 7), 0xd8573c, [-17, 2.5, -17]), P(B(9.8, 0.4, 5), 0x80564a, [-17, 6.3, -15.1], { r: [0.62, 0, 0] }), P(B(9.8, 0.4, 5), 0x80564a, [-17, 6.3, -18.9], { r: [-0.62, 0, 0] }), P(B(3, 3.6, 0.1), 0xf3ead8, [-17, 1.8, -13.45]), P(B(2.4, 3, 0.12), 0x8f3020, [-17, 1.5, -13.42]));
  for (const [a, b, k] of [[-27, -20, 1.5], [-8, -22, 1.3], [2, -24, 1.7], [9, -20, 1.2], [15, -23, 1.6], [22, -19, 1.4], [28, -24, 1.8], [-34, -25, 1.8], [19, -10, 1.1]]) props.add(P(new THREE.CylinderGeometry(0.3 * k, 0.4 * k, 2 * k, 7), 0x7a5636, [a, k, b]), P(new THREE.IcosahedronGeometry(1.7 * k, 1), 0x5c9c48, [a, 3.1 * k, b]), P(new THREE.IcosahedronGeometry(1.15 * k, 1), 0x74b257, [a + 0.7 * k, 4.1 * k, b + 0.3]));
  for (const [a, b, q] of [[-13, -7, 0.4], [-10.6, -8.4, 1.2], [3, -9, 0.1]]) props.add(P(new THREE.CylinderGeometry(1, 1, 1.5, 14), 0xd9b85a, [a, 1, b], { r: [0, q, PI / 2] }));
  for (let i = 0; i < 15; i++) props.add(P(B(0.22, 1.3, 0.22), 0xf2efe6, [-35 + i * 5, 0.65, -12])); props.add(P(B(70, 0.18, 0.12), 0xf2efe6, [0, 1.1, -12]), P(B(70, 0.18, 0.12), 0xf2efe6, [0, 0.6, -12]));
  for (const [a, k, h] of [[-52, 34, 0x6f9a55], [-8, 44, 0x7aa35c], [40, 38, 0x6a9450], [78, 30, 0x7aa35c], [-90, 36, 0x7aa35c]]) props.add(P(new THREE.SphereGeometry(1, 18, 10), h, [a, -3, -75], { s: [k, 15, 18] }));
  for (let i = 0; i < 26; i++) { const a = PI * (1.02 + rnd() * 0.96), k = 1 + rnd() * 0.1; props.add(P(new THREE.CylinderGeometry(0.04, 0.05, 1.3 + rnd() * 0.7, 5), 0x4c7f36, [POND[0] + Math.cos(a) * POND[2] * k, 0.6, POND[1] + Math.sin(a) * POND[3] * k], { r: [0, 0, (rnd() - 0.5) * 0.3] })); } // reeds along the far bank
  bake(props, [], { shadows: false }); g.add(props); g.userData.props = props; return g;
}
// how far below the crowd the ground is, by the altimeter (in the scene's units): far at the top, close at the pull
const depthAt = a => 60 + (a / TOP) * 4200;

export default {
  id: 'parachute', title: 'LAST PARACHUTE', color: '#4FC3FF', phoneBg: '#0B2A44', music: 'highjack', musicVol: 0.4,
  tagline: 'Seven friends. One plane. One parachute.',
  tags: ['Skydive', 'Everyone for themselves', '3 jumps'],
  story: 'The pilot said the plane was fine. The pilot was wrong. There is one parachute on board and seven of you, and the door is already open. It is a long way down. Whoever is wearing it at 1,000 feet gets to pull.',
  how: ['Everyone falls together, seen from above. The stick flies you around the sky.', 'No chute? GRAB rips it off whoever wears it: get close first. Wearing it? You are heavier, and KICK shoves everyone near you away.', 'Clouds hide whoever is inside them. Geese knock the chute loose: then it flutters free, and the first to touch it has it.', 'Whoever wears the chute at 1,000 feet pulls and lands. Three jumps.'],
  phone: 'Stick flies. No chute: GRAB rips it off them.\nWearing it: KICK shoves them off.',
  drinks: 'Whoever wears it at 1,000 feet lands and hands out 2. Everyone else drinks 1 for every jump.',
  wins: 'Most landings wins; on a tie, the longest time wearing the chute.',

  create(ctx) {
    const { players, hud } = ctx, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const JUMPS = Math.max(1, Math.min(5, ctx.opt('lpj', 3))), LEN = Math.max(8, ctx.opt('lpt', 40)), BIRDS = ctx.opt('lpbirds', 1) !== 0, INTRO = TEST ? 1 : 2.8, CUT = TEST ? 0.5 : 1.8, DROPH = 9, DROP = TEST ? 0.5 : 1.5, SPLASH0 = TEST ? 0.1 : 0.5, SPLASH = TEST ? 0.08 : 0.24, LAND = TEST ? 1.5 : 5.2; // (CUT: how long the pull is watched in the air before the picture jumps to the field)
    const scene = new THREE.Scene(), SKY = new THREE.Color(0x9fd3ff); scene.background = SKY; scene.fog = new THREE.Fog(0x9fd3ff, 400, 4000);
    const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 12000); camera.up.set(0, 0, -1);
    scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x6a7a50, 1.25));
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.9); sun.position.set(-8, 30, 6); scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['lp-grab', 'kenney-impact/impactPunch_medium_001.ogg'], ['lp-kick', 'kenney-impact/impactSoft_heavy_002.ogg'], ['lp-bird', 'kenney-impact/impactSoft_medium_003.ogg'], ['lp-pull', 'kenney-jingles/jingles_NES12.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.7, r) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v, r);

    // ----- the ground: farmland, and the landing field in the middle of it -----
    const ground = new THREE.Group();
    {
      const far = farmland(rnd), field = landingField(rnd), land = country(rnd); keep(far); keep(field); keep(land); far.repeat.set(15, 15);
      const g1 = new THREE.Mesh(keep(new THREE.PlaneGeometry(24000, 24000)), keep(new THREE.MeshBasicMaterial({ map: far, depthWrite: false })));
      const g2 = new THREE.Mesh(keep(new THREE.PlaneGeometry(300, 300)), keep(new THREE.MeshBasicMaterial({ map: field, transparent: true, depthWrite: false })));
      const g3 = new THREE.Mesh(keep(new THREE.PlaneGeometry(9000, 9000)), keep(new THREE.MeshBasicMaterial({ map: land, transparent: true, depthWrite: false })));
      g1.rotation.x = g2.rotation.x = g3.rotation.x = -PI / 2; g1.renderOrder = -4; g3.renderOrder = -3; g2.renderOrder = -2; ground.add(g1, g3, g2); // (painted in this order and never by depth: from 4,000 units up the layers are too close to tell apart)
      scene.add(ground);
    }
    const yard = landingYard(rnd, keep); yard.visible = false; scene.add(yard);
    const plane = makePlane(); plane.visible = false; scene.add(plane);
    // ----- puffs for whatever bursts: the plane's bad engine, a goose's feathers, a kick, the pond -----
    const fxI = softPuffs(NFX, keep, { detail: 8, soft: 1, fog: false }), fx = Array.from({ length: NFX }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, g: 0, grow: 0, c: 0xffffff })); let fxN = 0; fxI.mesh.renderOrder = 6; scene.add(fxI.mesh);
    const puff = (x, y, z, vx, vy, vz, s, life, c, g = 0, grow = 0) => { const p = fx[fxN++ % NFX]; p.t = 0; p.life = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = s; p.c = c; p.g = g; p.grow = grow; };
    const burst = (x, z, n, v, s, c, vx = 0, vz = 0) => { for (let i = 0; i < n; i++) { const a = Math.random() * PI * 2, q = v * (0.4 + Math.random() * 0.6); puff(x, 0.8, z, Math.cos(a) * q + vx, 0, Math.sin(a) * q + vz, s * (0.6 + Math.random() * 0.7), 0.35 + Math.random() * 0.35, c); } };
    // ----- wind streaks rushing up past the camera, and cloud decks the whole crowd falls through -----
    const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), count); m.frustumCulled = false; for (let i = 0; i < count; i++) m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); scene.add(m); return m; };
    const streakI = inst(new THREE.BoxGeometry(0.06, 7, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false, fog: false }), NSTREAK);
    const streaks = Array.from({ length: NSTREAK }, () => ({ x: (rnd() - 0.5) * 80, z: (rnd() - 0.5) * 50, y: -80 + rnd() * 110, v: 60 + rnd() * 50 }));
    const deckI = softPuffs(NDECK, keep, { detail: 14, soft: 1.3, fog: false, shade: 0xa9bfdc }); scene.add(deckI.mesh);
    const deckP = Array.from({ length: NDECK }, () => ({ x: (rnd() - 0.5) * 90, z: (rnd() - 0.5) * 60, s: 7 + rnd() * 9, y0: (rnd() - 0.5) * 12 }));
    let deckY = -9999; const DECKS = [9200, 5600, 2600]; let deckNext = 0;
    // ----- the cloud banks that drift through the crowd: whoever is inside one is hidden -----
    const banks = Array.from({ length: 3 }, (_, b) => ({ x: -RX + b * RX, z: (rnd() - 0.5) * RZ * 1.2, vx: (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 0.9), vz: (rnd() - 0.5) * 0.5, puffs: Array.from({ length: 7 }, () => ({ dx: (rnd() - 0.5) * 6, dz: (rnd() - 0.5) * 3.6, r: 1.6 + rnd() * 1.3 })) }));
    // each bank is its seven big puffs (thick: they are what hides you) with small ones round their edges, all soft
    const FLUFF = 5, cloudI = softPuffs(21, keep, { detail: 18, soft: 0.55, fog: false, shade: 0x9fb6d8 }), fluffI = softPuffs(21 * FLUFF, keep, { detail: 12, soft: 1.1, fog: false, shade: 0xb4c6e0 }); cloudI.mesh.renderOrder = 3; fluffI.mesh.renderOrder = 4; scene.add(cloudI.mesh, fluffI.mesh);
    for (const b of banks) for (const p of b.puffs) p.fl = Array.from({ length: FLUFF }, (_, k) => { const a = (k + rnd() * 0.7) / FLUFF * PI * 2, q = p.r * (0.62 + rnd() * 0.25); return { x: Math.cos(a) * q, z: Math.sin(a) * q, r: p.r * (0.42 + rnd() * 0.28), y: 0.2 + rnd() * 0.5 }; });
    const inCloud = (x, z) => banks.some(b => b.puffs.some(p => (x - b.x - p.dx) ** 2 + (z - b.z - p.dz) ** 2 < (p.r * 0.92) ** 2));

    // ----- the chute: a red pack on somebody's back (or tumbling loose), and the canopy that opens at the pull -----
    const pack = Gp(P(new THREE.BoxGeometry(0.5, 0.62, 0.26), 0xe23a2a, [0, 0, 0]), P(new THREE.BoxGeometry(0.54, 0.08, 0.3), 0xffd23a, [0, 0.16, 0]), P(new THREE.BoxGeometry(0.54, 0.08, 0.3), 0xffd23a, [0, -0.16, 0]), P(new THREE.BoxGeometry(0.16, 0.16, 0.1), 0xffffff, [0, 0.1, -0.16]));
    bake(pack, [], { shadows: false });
    const ribbon = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.22, 1.4, 1, 6).translate(0, -0.7, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14a, side: THREE.DoubleSide }))); ribbon.position.set(0, -0.3, -0.12); pack.add(ribbon);
    const ribPos = ribbon.geometry.attributes.position, ribY = Float32Array.from({ length: ribPos.count }, (_, i) => ribPos.getY(i));
    const halo = new THREE.Mesh(keep(new THREE.RingGeometry(1.55, 1.85, 44)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.8, depthWrite: false, fog: false }))); halo.rotation.x = -PI / 2; halo.renderOrder = 2; scene.add(halo);
    const canopy = new THREE.Group(); canopy.visible = false; scene.add(canopy);
    {
      const g = keep(new THREE.SphereGeometry(2.8, 16, 6, 0, PI * 2, 0, PI * 0.42)), col = new Float32Array(g.attributes.position.count * 3), c = new THREE.Color();
      for (let i = 0; i < g.attributes.position.count; i++) { const a = Math.atan2(g.attributes.position.getZ(i), g.attributes.position.getX(i)); c.setHex(Math.floor((a + PI) / (PI / 4)) % 2 ? 0xffffff : 0xe23a2a); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.scale(1, 0.75, 1);
      canopy.add(new THREE.Mesh(g, keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))));
      const lp = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; lp.push(Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6, 0, -1.6, 0); }
      const lg = keep(new THREE.BufferGeometry()); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); canopy.add(new THREE.LineSegments(lg, keep(new THREE.LineBasicMaterial({ color: 0x333333 }))));
    }
    // the rings a splash leaves on the pond
    const ringG = new THREE.RingGeometry(0.82, 1, 32).rotateX(-PI / 2), ringI = inst(ringG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), 8);
    // ----- geese: a body, and two wings that flap -----
    const bodyG = new THREE.SphereGeometry(0.28, 8, 6).scale(1, 0.8, 2.2), wingL = new THREE.BoxGeometry(0.85, 0.04, 0.34).translate(-0.42, 0, -0.05), wingR = new THREE.BoxGeometry(0.85, 0.04, 0.34).translate(0.42, 0, -0.05);
    const birdI = inst(bodyG, new THREE.MeshLambertMaterial({ color: 0x9a8a76 }), MAXB), wLI = inst(wingL, new THREE.MeshLambertMaterial({ color: 0xd8cfc0 }), MAXB), wRI = inst(wingR, new THREE.MeshLambertMaterial({ color: 0xd8cfc0 }), MAXB);
    const headI = inst(new THREE.CapsuleGeometry(0.09, 0.42, 3, 8).rotateX(PI / 2).translate(0, 0.06, 0.68), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), MAXB);
    let flock = null, birdT = 4 + rnd() * 3;

    // ----- the crowd -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.st.move = 'tumble'; scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.3 }); scene.add(tag);
      return { seat, i, ch, tag, x: 0, z: 0, vx: 0, vz: 0, h: 0, lx: 0, lz: 0, grab: 0, gcd: 0, kcd: 0, stun: 0, spin: 0, grace: 0, cloud: false, off: 0, y: 0,
        landed: 0, missed: 0, held: 0, steals: 0, birds: 0, want: 0, hid: 0, kr: true, wet: false, mid: ch.height * 0.5 * CS, botA: rnd() * 9, botT: 0, botX: 0, botZ: 0, seenX: 0, seenZ: 0 };
    });
    // the chute: who wears it (an index, -1 loose), and where it is while loose
    const C = { who: -1, x: 0, z: 0, vx: 0, vz: 0, lock: -1, lockT: 0, spin: 0 };

    // ----- the TV: a wrist altimeter, the jump, who wears it -----
    hud.innerHTML = `<div class="lp-white"></div><div class="lp-top"><span class="lp-jump"></span><span class="lp-who"></span></div>
      <div class="lp-alt"><div class="lp-dial"><i class="lp-red"></i><b class="lp-needle"></b><span class="lp-ft">12,000 FT</span></div></div>
      <div class="lp-roster"></div><div class="lp-say"></div><div class="lp-honk">HONK</div><div class="lp-count"><small>PULL IN</small><b></b></div><div class="lp-edge"></div>`;
    const $ = s => hud.querySelector(s), el = { jump: $('.lp-jump'), who: $('.lp-who'), needle: $('.lp-needle'), ft: $('.lp-ft'), roster: $('.lp-roster'), say: $('.lp-say'), honk: $('.lp-honk'), white: $('.lp-white'), alt: $('.lp-alt'), count: $('.lp-count'), num: $('.lp-count b') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.4; };
    let dirty = true;
    const roster = () => { el.roster.innerHTML = [...F].sort((a, b) => b.landed - a.landed || a.i - b.i).map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${C.who === f.i ? 'has' : ''}"><em>${esc(f.seat.name)}</em><b>${'▼'.repeat(f.landed) || '·'}</b></span>`).join('');
      const w = C.who >= 0 ? F[C.who] : null; el.who.innerHTML = w ? `CHUTE: <b style="color:${ctx.color(w.seat)}">${esc(w.seat.name)}</b>${w.cloud ? ' <small>IN A CLOUD</small>' : ''}` : 'CHUTE: <b>LOOSE</b>'; };

    let T = 0, phase = 'intro', pt = 0, jump = 0, tJ = 0, alt = TOP, lander = -1, lowSaid = false, field = false, count = 0, thruT = 0;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, C, banks,
      get phase() { return phase; }, get jump() { return jump; }, get alt() { return alt; }, get who() { return C.who; }, get flock() { return flock; }, get field() { return field; },
    };
    // ----- phones -----
    const phone = f => {
      const has = C.who === f.i;
      ctx.screen(f.seat, { kind: 'stick', hint: has ? 'Keep it away from them' : 'Chase the chute', buttons: [has ? { label: 'KICK', sub: f.kr ? 'shove them off' : 'catching your breath' } : { label: 'GRAB', sub: 'rip it off them' }] });
      ctx.status(f.seat, { msg: has ? (f.hid > PEEK ? 'THEY SEE YOUR RIBBON' : lowSaid ? 'HOLD ON TO IT' : 'YOU HAVE THE CHUTE') : C.who < 0 ? 'THE CHUTE IS LOOSE' : 'GET THE CHUTE' });
    };
    const give = (i, from = -1) => {
      const old = C.who; C.who = i; C.lock = -1;
      if (i >= 0) { const f = F[i]; f.grace = pace(alt).grace; f.hid = 0; f.want = 0; f.ch.body.add(pack); pack.position.set(0, 0.38, -0.3); pack.rotation.set(0, 0, 0); pack.scale.setScalar(1); phone(f); ctx.vibrate(f.seat, 120); }
      if (old >= 0 && old !== i) phone(F[old]);
      if (old < 0 || i < 0) for (const f of F) if (f.i !== i && f.i !== old) phone(f);
      dirty = true;
    };
    const drop = (vx, vz, why) => { // the wearer loses it: it flies off loose
      const w = C.who >= 0 ? F[C.who] : null; if (!w) return;
      C.x = w.x; C.z = w.z; C.vx = vx; C.vz = vz; C.lock = w.i; C.lockT = 0.6; scene.add(pack); pack.scale.setScalar(1.4);
      give(-1); if (why) say(why);
    };

    function startJump() {
      jump++; phase = 'intro'; pt = INTRO; tJ = 0; alt = TOP; lander = -1; lowSaid = false; deckNext = 0; deckY = -9999; flock = null; birdT = 5 + rnd() * 3; count = 0; sayT = 0; setField(false);
      for (const b of banks) if (Math.abs(b.x) < 11 && Math.abs(b.z) < 9) b.x = b.x < 0 || (b.x === 0 && b.vx < 0) ? -11 : 11; // no cloud over the chute as it starts
      const N = F.length; F.forEach((f, k) => { const a = -PI / 2 + (k + 0.5) / N * PI * 2; Object.assign(f, { x: Math.cos(a) * RX * 0.55, z: Math.sin(a) * RZ * 0.55, vx: 0, vz: 0, grab: 0, gcd: 0, kcd: 0, stun: 0, spin: 0, grace: 0, off: 0, y: 0, want: 0, hid: 0, kr: true, wet: false }); f.h = Math.atan2(-f.x, -f.z); f.ch.root.visible = true; f.ch.st.spin = 0; });
      if (C.who >= 0) C.who = -1; C.x = 0; C.z = 0; C.vx = C.vz = 0; C.lock = -1; scene.add(pack); pack.scale.setScalar(1.4);
      canopy.visible = false; for (const f of F) phone(f);
      el.jump.textContent = `JUMP ${jump} / ${JUMPS}`; el.alt.classList.remove('low'); hud.classList.remove('lp-low'); el.count.classList.remove('on');
      ctx.banner(`JUMP ${jump}`, 'one parachute · whoever wears it at 1,000 feet lands', TEST ? 0.8 : INTRO); dirty = true;
    }
    // the picture jumps down to the field: the sky's things go, the field's come
    function setField(on) {
      field = on; yard.visible = on; el.alt.classList.toggle('gone', on); ground.visible = streakI.visible = cloudI.mesh.visible = fluffI.mesh.visible = deckI.mesh.visible = !on;
      if (!on) { for (let k = 0; k < 8; k++) ringI.setMatrixAt(k, _m.makeScale(0, 0, 0)); ringI.instanceMatrix.needsUpdate = true; return; }
      let k = 0; for (const f of F) { f.wet = false; f.spin = 0; f.ch.st.spin = 0; f.slot = f.i === lander ? -1 : k++; }
      scene.fog.near = 45; scene.fog.far = 170; say(lander < 0 ? 'THE CHUTE LANDED. NOBODY WAS IN IT' : F.length > 1 ? pickOf(SAY.pond) : 'ON THE X'); sayT = 9;
    }
    function endJump() {
      hud.classList.remove('lp-low'); el.count.classList.remove('on'); phase = 'land'; pt = LAND; lander = C.who; flock = null; canopy.visible = true; canopy.scale.setScalar(0.01); cloudI.mesh.visible = fluffI.mesh.visible = false; sayT = 0;
      const sips = jumpSips(F.length, lander); F.forEach((f, k) => { f.missed += sips[k]; if (k === lander) f.landed++; });
      if (lander >= 0) { const w = F[lander]; snd('lp-pull', 'ding', 0.8); ctx.banner(`${w.seat.name} PULLS`, 'lands and hands out 2 · everyone else drinks 1', CUT); }
      else { snd('lp-pull', 'buzz', 0.6); ctx.banner('NOBODY PULLED', 'the chute lands by itself · everyone drinks 1', CUT); }
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.i === lander ? 'You pulled!' : 'SPLASH', body: f.i === lander ? 'You land. Hand out 2.' : 'You land in the pond. Drink 1.' });
      dirty = true;
    }
    function finish() {
      const rows = tally(F.map(f => ({ id: f.seat.uid, landed: f.landed, missed: f.missed, held: f.held, steals: f.steals, birds: f.birds })));
      G.results = rows; const top = F.filter((f, k) => rows[k].win);
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'kept' : 'keeps'} the last parachute` : 'Nobody pulled. Nobody.';
      G.done = true;
    }
    // GRAB: a short lunge, bent toward the chute when it is close and that way; touching the wearer during it takes the chute
    function grab(f, ix, iz) {
      const w = C.who >= 0 ? F[C.who] : null, tx = (w ? w.x + w.vx * 0.12 : C.x) - f.x, tz = (w ? w.z + w.vz * 0.12 : C.z) - f.z;
      const [dx, dz] = aimGrab(ix, iz, f.h, w && w.cloud && w.hid < PEEK && Math.hypot(tx, tz) > 2.5 ? null : [tx, tz]);
      f.want = 0; f.grab = GRAB_T; f.gcd = pace(alt).grab; f.vx = dx * GRAB_V; f.vz = dz * GRAB_V; f.h = Math.atan2(-dx, -dz); ctx.tone({ type: 'triangle', f0: 520, f1: 900, dur: 0.12, vol: 0.05 });
    }
    function kick(f) {
      if (f.kcd > 0 || f.stun > 0) return; f.kcd = pace(alt).kick; f.kr = false; phone(f); let hit = 0; burst(f.x, f.z, 7, 9, 0.5, 0xffffff);
      for (const o of F) { if (o === f) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d > KICK_R || d < 1e-4) continue; o.vx = dx / d * KICK_V; o.vz = dz / d * KICK_V; o.stun = Math.max(o.stun, KICK_STUN); o.grab = 0; o.spin = 1; hit++; ctx.vibrate(o.seat, 200); }
      snd('lp-kick', 'thud', 0.7); if (hit) say(pickOf(SAY.kick(f.seat.name))); kickFx = 0.35;
    }
    function steal(f, w) {
      w.stun = LOSE_STUN; w.spin = 1; w.vx += (w.x - f.x) * 3; w.vz += (w.z - f.z) * 3; f.steals++; f.grab = 0; f.vx *= 0.5; f.vz *= 0.5; burst(w.x, w.z, 6, 6, 0.4, 0xffe14a);
      give(f.i); snd('lp-grab', 'thud', 0.8); ctx.vibrate(w.seat, 400); say(pickOf(SAY.steal(f.seat.name, w.seat.name)));
    }
    function sendFlock(target) {
      const tx = target ? target.x : (rnd() - 0.5) * RX, tz = target ? target.z : (rnd() - 0.5) * RZ, a = rnd() * PI * 2, dx = Math.cos(a), dz = Math.sin(a), k = 5 + Math.floor(rnd() * 3);
      flock = { x: tx - dx * 34, z: tz - dz * 34, dx, dz, t: 0, birds: Array.from({ length: k }, (_, j) => { const r = Math.ceil(j / 2), s = j % 2 ? 1 : -1; return { bx: -r * 1.3, bz: j ? s * r * 1.25 : 0, hit: new Set(), ph: rnd() * 6 }; }) };
      // the warning shows where they come in: where the line first crosses into the screen
      ctx.tone({ type: 'square', f0: 420, f1: 330, dur: 0.18, vol: 0.05 }); ctx.tone({ type: 'square', f0: 420, f1: 330, dur: 0.18, vol: 0.05, at: 0.25 });
    }
    function birdHit(f, b) {
      f.birds++; f.stun = Math.max(f.stun, 0.8); f.spin = 1; f.vx += flock.dx * 10; f.vz += flock.dz * 10; f.grab = 0; ctx.vibrate(f.seat, 350); snd('lp-bird', 'thud', 0.6); burst(f.x, f.z, 8, 6, 0.32, 0xf4efe4, flock.dx * 4, flock.dz * 4);
      if (C.who === f.i) drop(flock.dx * 13 + (rnd() - 0.5) * 4, flock.dz * 13 + (rnd() - 0.5) * 4, pickOf(SAY.bird(f.seat.name))); else if (Math.random() < 0.4) say(pickOf(SAY.bird(f.seat.name)));
    }

    // ----- bots: chase the chute (where it was last seen), or run from the crowd and hide in the clouds -----
    function bot(f, dt) {
      const out = { x: 0, z: 0, grab: false, kick: false }, has = C.who === f.i;
      if (has) {
        let ax = 0, az = 0, near = 9;
        for (const o of F) { if (o === f) continue; const dx = f.x - o.x, dz = f.z - o.z, d2 = Math.max(0.5, dx * dx + dz * dz); ax += dx / d2 * 6; az += dz / d2 * 6; near = Math.min(near, Math.sqrt(d2)); }
        let bc = null, bd = 1e9; for (const b of banks) { const d = (b.x - f.x) ** 2 + (b.z - f.z) ** 2; if (d < bd && Math.abs(b.x) < RX) { bd = d; bc = b; } }
        if (bc && !f.cloud) { const d = Math.sqrt(bd) || 1; ax += (bc.x - f.x) / d * 0.6; az += (bc.z - f.z) / d * 0.6; }
        ax -= f.x / RX * 1.2; az -= f.z / RZ * 1.2; out.x = ax; out.z = az; out.kick = near < 2.6 && Math.random() < dt * 3;
      } else {
        let tx, tz; if (C.who < 0) { tx = C.x; tz = C.z; } else { const w = F[C.who]; if (!w.cloud || w.hid > PEEK) { f.seenX = w.x + w.vx * 0.25; f.seenZ = w.z + w.vz * 0.25; } tx = f.seenX; tz = f.seenZ; }
        const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1; out.x = dx / d; out.z = dz / d;
        out.x += Math.sin(T * 1.3 + f.botA) * 0.25; out.z += Math.cos(T * 1.1 + f.botA) * 0.25;
        if (C.who >= 0 && F[C.who].grace <= 0 && d < 4.6 && Math.random() < dt * (d < 2.6 ? 1.8 : 0.5)) out.grab = true;
      }
      if (flock) for (const b of flock.birds) { const bx = flock.x + flock.dx * b.bx - flock.dz * b.bz, bz = flock.z + flock.dz * b.bx + flock.dx * b.bz, dx = f.x - bx, dz = f.z - bz, d = Math.hypot(dx, dz); if (d < 4 && dx * flock.dx + dz * flock.dz > -1) { out.x += -flock.dz * Math.sign(dx * -flock.dz + dz * flock.dx || 1) * 2; out.z += flock.dx * Math.sign(dx * -flock.dz + dz * flock.dx || 1) * 2; } }
      const l = Math.hypot(out.x, out.z); if (l > 1) { out.x /= l; out.z /= l; }
      return out;
    }

    const quiet = f => !f.seat.bot && !f.seat.kb && f.seat.on === false; // a phone that went to sleep: it never picks the loose chute up
    // ----- one frame -----
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(0, -1, 0);
    const look = new THREE.Vector3(), camAt = new THREE.Vector3(), camTo = new THREE.Vector3();
    const _tilt = new THREE.Quaternion(), _ax = new THREE.Vector3(); let deckOn = true, zoom = 1, cx = 0, cz = 0;
    let kickFx = 0, fitH = 30, lastFt = '', windT = 0;
    const fit = () => { const a = Math.max(0.5, innerWidth / Math.max(1, innerHeight)), half = Math.max(RZ + 2.8, (RX + 2.5) / a); fitH = half / Math.tan(25 * PI / 180); };
    fit(); camera.position.set(0, fitH, 0); camera.lookAt(0, 0, 0);
    G.resize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit(); };
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; ctx.banner('JUMP!', '', 0.8); } }
      else if (phase === 'land') { if (pt <= 0) { if (jump >= JUMPS) { finish(); return; } startJump(); } }
      let play = phase === 'play';
      if (play) {
        tJ += dt; alt = altAt(tJ, LEN);
        if (!lowSaid && alt <= 3000) { lowSaid = true; say(pickOf(SAY.low)); hud.classList.add('lp-low'); el.alt.classList.add('low'); for (const f of F) phone(f); ctx.tone({ type: 'square', f0: 880, dur: 0.12, vol: 0.06 }); }
        const left = Math.ceil(LEN - tJ), c = left <= 5 && left > 0 ? left : 0; if (c !== count) { count = c; el.count.classList.toggle('on', c > 0); if (c) { el.num.textContent = c; el.num.style.animation = 'none'; void el.num.offsetWidth; el.num.style.animation = ''; } }
        if (alt <= PULL) { endJump(); play = false; } // (nobody rips it off or loses it to a goose in the frame it is decided)
      }
      // the altimeter: one turn of the dial is 12,000 feet
      const ft = feet(alt); if (ft !== lastFt) { lastFt = ft; el.ft.textContent = ft; el.needle.style.transform = `rotate(${alt / TOP * 360}deg)`; }
      if (alt <= 2000 && play && Math.floor(T * 2) !== Math.floor((T - dt) * 2)) ctx.tone({ type: 'square', f0: 1200, dur: 0.06, vol: 0.04 });
      // the flyers
      for (const f of F) {
        f.stun -= dt; f.grace -= dt; f.gcd -= dt; f.kcd -= dt; f.grab -= dt; f.want -= dt; f.spin = Math.max(0, f.spin - dt * 1.4);
        const has = C.who === f.i; if (has) f.held += play ? dt : 0;
        let ix = 0, iz = 0, bG = false, bK = false;
        if (play) {
          if (f.seat.bot) { const b = bot(f, dt); ix = b.x; iz = b.z; bG = b.grab; bK = b.kick; }
          else { const k = ctx.ctl(f.seat); ix = k.x; iz = -k.y; const p = k.pressed(0); bG = p && !has; bK = p && has; }
          // a phone that went quiet loses the chute: a seat that never answers must not win by doing nothing
          if (has && quiet(f)) { f.off += dt; if (f.off > QUIET) drop((rnd() - 0.5) * 8, (rnd() - 0.5) * 8, `${f.seat.name} LOST SIGNAL`); } else f.off = 0;
        }
        f.lx += ((f.stun > 0 ? 0 : ix) - f.lx) * Math.min(1, dt * 22); f.lz += ((f.stun > 0 ? 0 : iz) - f.lz) * Math.min(1, dt * 22); // the body banks into a push in the same moment
        if (bG && !has) f.want = BUFFER; // (a GRAB a moment too early waits for the last one to be over)
        if (f.want > 0 && !has && f.gcd <= 0 && f.stun <= 0) grab(f, ix, iz); if (bK && has) kick(f);
        if (!f.kr && f.kcd <= 0) { f.kr = true; if (has && play) phone(f); }
        if (f.grab <= 0) { const top = VMAX * (has ? HEAVY : 1) * (f.stun > 0 ? 0.25 : 1), a = 1 - Math.exp(-dt * (ix * f.vx + iz * f.vz < 0 ? TURN : ACC)); // (turning round bites harder than speeding up)
          f.vx += (ix * top - f.vx) * a; f.vz += (iz * top - f.vz) * a; }
        f.x += f.vx * dt; f.z += f.vz * dt;
        const k = edge(f.x, f.z); if (k) { f.x *= k; f.z *= k; const nx = (f.x / RX) ** 3 / RX, nz = (f.z / RZ) ** 3 / RZ, nl = Math.hypot(nx, nz), vn = (f.vx * nx + f.vz * nz) / nl; if (vn > 0) { f.vx -= vn * nx / nl; f.vz -= vn * nz / nl; } }
        if (Math.hypot(f.vx, f.vz) > 1.2 && f.stun <= 0) { const want = Math.atan2(-f.vx, -f.vz); let d = want - f.h; d = Math.atan2(Math.sin(d), Math.cos(d)); f.h += d * Math.min(1, dt * 6); }
        const was = f.cloud; f.cloud = inCloud(f.x, f.z); if (f.cloud !== was && has) { dirty = true; if (f.cloud) say(pickOf(SAY.cloud(f.seat.name))); }
        if (has && play) { const h = f.hid; f.hid = f.cloud ? h + dt : 0; if ((h > PEEK) !== (f.hid > PEEK)) phone(f); } // nobody sits a jump out in a cloud: after a while the ribbon sticks out
      }
      // bodies bump each other apart
      for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const a = F[i], b = F[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < BODY && d > 1e-4) { const k = (BODY - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
      // grabs land, and a loose chute goes to the first to touch it
      if (play && C.who >= 0) { const w = F[C.who]; let by = null, bd = 1e9; for (const f of F) { if (f === w || f.grab <= 0) continue; const d = Math.hypot(f.x - w.x, f.z - w.z); if (d < bd && canSteal(d, REACH, w.grace, f.stun)) { by = f; bd = d; } } if (by) steal(by, w); } // (the closest, not the first on the list)
      if (C.who < 0) {
        C.lockT -= dt; const drag = Math.exp(-dt * 1.6); C.vx *= drag; C.vz *= drag;
        if (play) { C.vx += Math.sin(T * 0.7) * dt * 2; C.vz += Math.cos(T * 0.53) * dt * 2; C.x += C.vx * dt; C.z += C.vz * dt; }
        const k = edge(C.x, C.z, RX - 1, RZ - 1); if (k) { C.x *= k; C.z *= k; C.vx *= -0.6; C.vz *= -0.6; }
        if (play) { let best = null, bd = PICK_R; for (const f of F) { if (f.stun > 0 || (f.i === C.lock && C.lockT > 0) || quiet(f)) continue; const d = Math.hypot(f.x - C.x, f.z - C.z); if (d < bd) { bd = d; best = f; } } if (best) { give(best.i); snd('lp-grab', 'ding', 0.5); say(`${best.seat.name} GOT IT`); } }
      }
      // geese
      if (play && BIRDS && !flock && (birdT -= dt * (alt < 3000 ? 1.6 : 1)) <= 0) { birdT = 6 + rnd() * 4; sendFlock(C.who >= 0 && rnd() < 0.75 ? F[C.who] : null); }
      if (flock) {
        flock.t += dt; if (play || phase === 'intro') { flock.x += flock.dx * BIRD_V * dt; flock.z += flock.dz * BIRD_V * dt; }
        let any = false;
        flock.birds.forEach((b, k) => {
          const bx = flock.x + flock.dx * b.bx - flock.dz * b.bz, bz = flock.z + flock.dz * b.bx + flock.dx * b.bz; b.x = bx; b.z = bz;
          if ((Math.abs(bx) < RX + 5 && Math.abs(bz) < RZ + 6) || flock.t < 3.2) any = true;
          if (play) for (const f of F) if (!b.hit.has(f.i) && Math.hypot(f.x - bx, f.z - bz) < BIRD_R) { b.hit.add(f.i); birdHit(f, b); }
        });
        if (!any || flock.t > 9) flock = null;
      }
      // the HONK warning: the first bird still off screen shows an arrow at the edge it will come in from
      { let show = false; if (flock && play && flock.t < WARN + 1.4) { const b = flock.birds[0]; _p.set(b.x ?? flock.x, 0, b.z ?? flock.z).project(camera); if (Math.abs(_p.x) > 0.92 || Math.abs(_p.y) > 0.88) { const k = 1 / Math.max(Math.abs(_p.x) / 0.9, Math.abs(_p.y) / 0.84); show = true; el.honk.style.left = `${(_p.x * k + 1) / 2 * 100}%`; el.honk.style.top = `${(1 - _p.y * k) / 2 * 100}%`; } } el.honk.classList.toggle('on', show); }
      // clouds drift through
      for (const b of banks) { b.x += b.vx * dt; b.z += b.vz * dt; if (b.x > RX + 9) { b.x = -RX - 9; b.z = (rnd() - 0.5) * RZ * 1.4; } if (b.x < -RX - 9) { b.x = RX + 9; b.z = (rnd() - 0.5) * RZ * 1.4; } if (Math.abs(b.z) > RZ) b.vz = -Math.sign(b.z) * Math.abs(b.vz); }

      // ----- draw -----
      // the ground rushes up; in the landing everyone but the lander keeps falling
      const landT = phase === 'land' ? LAND - pt : 0, fieldT = landT - CUT; if (phase === 'land' && !field && fieldT >= 0) setField(true);
      const D = phase === 'land' ? depthAt(PULL) - (LAND - pt) * 10 : depthAt(alt);
      ground.position.set(Math.sin(jump * 2.1) * 60 + tJ * 0.8, -D, Math.cos(jump * 1.7) * 60); ground.rotation.y = jump * 0.9 + tJ * 0.004;
      if (!field) { scene.fog.near = D * 0.5; scene.fog.far = D * (1.6 + (1 - alt / TOP) * 6); }
      // cloud decks: the crowd falls through one at three altitudes
      if (deckNext < DECKS.length && alt <= DECKS[deckNext] && play) { deckNext++; deckY = -170; }
      if (deckY > -9000) { deckY += dt * 85; if (deckY > fitH + 30 || phase === 'land') deckY = -9999; }
      if (deckY > -9000 || deckOn) { deckOn = deckY > -9000; deckP.forEach((p, k) => deckI.set(k, p.x, deckY + p.y0, p.z, p.s, null, deckOn ? 0.8 : 0, 0.45)); deckI.flush(); }
      const wo = deckY > fitH - 14 && deckY < fitH + 16 ? 1 - Math.abs(deckY - fitH - 1) / 15 : 0; el.white.style.opacity = Math.max(0, wo * 0.85, phase === 'land' ? 1 - Math.abs(fieldT) / 0.2 : 0).toFixed(2);
      streaks.forEach((s, k) => { s.y += s.v * dt * (phase === 'land' ? 0.4 : 1); if (s.y > fitH + 4) { s.y = -90 + rnd() * 20; s.x = (rnd() - 0.5) * 80; s.z = (rnd() - 0.5) * 50; } streakI.setMatrixAt(k, _m.makeTranslation(s.x, s.y, s.z)); });
      streakI.instanceMatrix.needsUpdate = true;
      let ci = 0, fi = 0; for (const b of banks) for (const p of b.puffs) { const y = CLOUD_Y + Math.sin(T * 0.6 + p.dx) * 0.15; cloudI.set(ci++, b.x + p.dx, y, b.z + p.dz, p.r, null, 1, 0.55); for (const q of p.fl) { const s = 1 + Math.sin(T * 0.8 + q.x * 3) * 0.06; fluffI.set(fi++, b.x + p.dx + q.x, y + q.y, b.z + p.dz + q.z, q.r * s, null, 0.9, 0.7); } }
      cloudI.flush(); fluffI.flush();
      // the plane they fell out of flies on over their heads as a jump starts
      { const a = INTRO - pt; plane.visible = phase === 'intro' && a < 2.4; if (plane.visible) { plane.position.set(Math.sin(a * 2) * 0.5, 4 + a * 1.5, 1 - a * a * 13); plane.rotation.z = Math.sin(a * 5) * 0.05; if (Math.random() < dt * 20) puff(plane.position.x + 4, plane.position.y + 1.2, plane.position.z - 1.5, (Math.random() - 0.5) * 2.4, 1, 6, 0.55, 0.7, 0x5a5f66, 0, 1.6); } }
      // the flyers, flat on their bellies, heads the way they fly. (x, z) is the middle of the body: what is grabbed, bumped and hit is what is seen
      F.forEach(f => {
        const c = f.ch, landing = phase === 'land'; let ty = 1.8, tz = -1.9;
        c.root.scale.setScalar(CS); c.st.spin += f.spin > 0 ? dt * 14 * f.spin : -c.st.spin * Math.min(1, dt * 8);
        c.st.move = f.grab > 0 ? 'swing' : 'tumble'; if (f.grab > 0) c.st.swingT = 1 - f.grab / GRAB_T;
        if (field) { ty = 3.6; tz = 0; touchDown(f, fieldT, dt); }
        else if (landing && f.i === lander) { // hanging under the canopy, upright
          f.y += (2 - f.y) * Math.min(1, dt * 1.5); c.st.spin = 0; c.st.move = 'cheer'; c.root.quaternion.setFromEuler(_e.set(0, Math.sin(T * 0.8) * 0.4, Math.sin(T * 1.3) * 0.1)); c.root.position.set(f.x, f.y, f.z);
        } else {
          if (landing) { f.y -= dt * (8 + landT * 10); f.spin = Math.max(f.spin, 0.4); } else f.y = 0;
          Y.set(-Math.sin(f.h), 0, -Math.cos(f.h)); X.crossVectors(Y, Z); _m.makeBasis(X, Y, Z); c.root.quaternion.setFromRotationMatrix(_m); c.root.rotation.z += Math.sin(T * 3 + f.botA) * 0.05; const lm = Math.hypot(f.lx, f.lz); if (lm > 0.02) c.root.quaternion.premultiply(_tilt.setFromAxisAngle(_ax.set(f.lz / lm, 0, -f.lx / lm), lm * 0.55));
          c.root.position.set(0, -f.mid, 0).applyQuaternion(c.root.quaternion); c.root.position.x += f.x; c.root.position.y += f.y; c.root.position.z += f.z;
        }
        c.update(T, dt);
        if (field) f.tag.position.set(c.root.position.x, c.root.position.y + ty, c.root.position.z); else f.tag.position.set(f.x, f.y + ty, f.z + tz);
        f.tag.visible = field ? f.i === lander || f.wet : !f.cloud && f.y > -20;
      });
      // the chute: on a back, or loose and tumbling with a glow round it; the canopy over the lander
      if (C.who < 0) { C.spin += dt * (field ? 0 : 3); if (field) { pack.position.set(X_AT[0], Math.max(0.5, 9 - fieldT * 6), X_AT[1]); pack.rotation.set(0, 0, 0); } else pack.position.set(C.x, 0.4, C.z); if (!field) pack.rotation.set(Math.sin(T * 4) * 0.6, C.spin, Math.cos(T * 3) * 0.6); }
      for (let i = 0; i < ribPos.count; i++) ribPos.setX(i, (i % 2 ? 0.11 : -0.11) + Math.sin(T * 18 - ribY[i] * 5) * ribY[i] * -0.12);
      ribPos.needsUpdate = true;
      const hx = C.who >= 0 ? F[C.who].x : C.x, hz = C.who >= 0 ? F[C.who].z : C.z, hidden = C.who >= 0 && F[C.who].cloud && F[C.who].hid < PEEK, safe = C.who >= 0 && F[C.who].grace > 0;
      halo.position.set(hx, -0.7, hz); halo.renderOrder = C.who < 0 || F[C.who].hid > PEEK ? 5 : 2; halo.material.opacity = safe ? 0.45 + Math.sin(T * 26) * 0.35 : 0.85; // (over the clouds while it is loose; it blinks white while GRAB does nothing yet)
      halo.visible = phase !== 'land' && !hidden; const hs = (C.who < 0 ? 1 + Math.sin(T * 8) * 0.15 : 1) * (1 + kickFx * 3); halo.scale.setScalar(hs); halo.material.color.setHex(kickFx > 0 || safe ? 0xffffff : C.who < 0 ? 0xffe14a : 0xff6a2b);
      kickFx = Math.max(0, kickFx - dt);
      if (canopy.visible) {
        const w = lander >= 0 ? F[lander] : null, down = field ? Math.max(0, fieldT - DROP) : 0, o = Math.min(1, landT * 3.4), pop = field ? 1 : o * (1 + Math.sin(o * PI) * 0.35);
        if (field) { const k = Math.min(1, down * 1.6); canopy.position.set(X_AT[0] - k * 2.6, Math.max(0, DROPH * (1 - fieldT / DROP)) + 3.8 - k * 3.5, X_AT[1] - k * 2.4); canopy.rotation.set(k * 0.45, 0.4, 0); canopy.scale.set(1 + k * 0.2, 1 - k * 0.75, 1 + k * 0.1); } // it comes down behind whoever wore it and lies there
        else { canopy.position.set(w ? w.x : C.x, (w ? w.y : 0) + 3.8, w ? w.z : C.z); canopy.rotation.set(Math.sin(T * 1.3) * 0.08, T * 0.3, Math.cos(T * 1.1) * 0.08); canopy.scale.setScalar(pop); }
      }
      // whatever burst
      fx.forEach((p, k) => { if (p.t >= p.life) { if (p.s) { p.s = 0; fxI.set(k, 0, 0, 0, 0, null, 0); } return; } p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const q = Math.min(1, p.t / p.life); fxI.set(k, p.x, p.y, p.z, p.s * (1 + p.grow * q), p.c, 0.95 * (1 - q)); }); fxI.flush();
      // geese
      for (let k = 0; k < MAXB; k++) {
        const b = flock && flock.birds[k]; if (!b || b.x == null) { for (const I of [birdI, wLI, wRI, headI]) I.setMatrixAt(k, _m.makeScale(0, 0, 0)); continue; }
        _q.setFromEuler(_e.set(0, Math.atan2(flock.dx, flock.dz), 0)); _p.set(b.x, 0.3, b.z); _s.set(1.2, 1.2, 1.2); _m.compose(_p, _q, _s); birdI.setMatrixAt(k, _m); headI.setMatrixAt(k, _m);
        const fl = Math.sin(T * 12 + b.ph) * 0.7; wLI.setMatrixAt(k, _m.compose(_p, _q2.copy(_q).multiply(_tilt.setFromEuler(_e.set(0, 0, fl))), _s)); wRI.setMatrixAt(k, _m.compose(_p, _q2.copy(_q).multiply(_tilt.setFromEuler(_e.set(0, 0, -fl))), _s));
      }
      for (const I of [birdI, wLI, wRI, headI]) I.instanceMatrix.needsUpdate = true;
      // the camera: straight down over the crowd; at the pull it swings round to watch the lander float
      if (field) { const k = Math.min(1, fieldT / 2.6); camTo.set(0.9, 7.2 - k * 0.8, 20.5 - k * 2); look.set(0.7, 1.9, 0); camera.up.set(0, 1, 0); }
      else if (phase === 'land') { const w = lander >= 0 ? F[lander] : { x: C.x, y: 0, z: C.z }; camTo.set(w.x * 0.6, w.y + 5.5, w.z + 14); look.set(w.x, w.y + 3.1, w.z); camera.up.set(0, 1, 0); }
      else { // straight down, closing in on where the crowd and the chute are
        let x0 = C.who < 0 ? C.x : 1e9, x1 = C.who < 0 ? C.x : -1e9, z0 = C.who < 0 ? C.z : 1e9, z1 = C.who < 0 ? C.z : -1e9; for (const f of F) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
        const half = Math.max((z1 - z0) / 2 + 5.2, ((x1 - x0) / 2 + 5) / camera.aspect), want = Math.max(0.52, Math.min(1, half / Math.tan(25 * PI / 180) / fitH)), k = phase === 'intro' ? 1 : 1 - Math.exp(-dt * 3.4);
        zoom += (want - zoom) * k; const rz = fitH * Math.tan(25 * PI / 180) * (1 - zoom) + 2, rx = rz * camera.aspect; cx += (Math.max(-rx, Math.min(rx, (x0 + x1) / 2)) - cx) * k; cz += (Math.max(-rz - 0.7, Math.min(rz, (z0 + z1) / 2 - 1.3)) - cz) * k;
        camTo.set(cx, fitH * zoom, cz + 0.001); look.set(cx, 0, cz); camera.up.set(0, 0, -1); }
      camAt.lerp(camTo, phase === 'intro' && jump === 1 && T < 0.1 ? 1 : 1 - Math.exp(-dt * 3)); if (phase !== 'land' || field) camAt.copy(camTo);
      const shake = (play && alt < 2000 ? 0.06 : 0) + kickFx * 0.3; camera.position.copy(camAt).add(_p.set((Math.random() - 0.5) * shake, 0, (Math.random() - 0.5) * shake)); camera.lookAt(look);
      // somebody behind the altimeter or the list of names: it lets them through
      if ((thruT -= dt) <= 0) { thruT = 0.15; let a = false, b = false; if (play) for (const f of F) { _p.set(f.x, 0, f.z).project(camera); if (_p.x > 0.74 && _p.y > 0.56) a = true; if (_p.x < -0.72 && _p.y < -0.42) b = true; } el.alt.classList.toggle('thru', a); el.roster.classList.toggle('thru', b); }
      if ((windT -= dt) <= 0 && !field) { windT = 0.6; ctx.noise({ dur: 0.95, vol: phase === 'land' ? 0.012 : 0.02 + (1 - alt / TOP) * 0.02, f: 500 + (1 - alt / TOP) * 500 }); } // the air rushing by
      if (dirty) { dirty = false; roster(); }
    };
    // on the field: whoever wore the chute floats down onto the X, the rest drop into the pond one after another
    const ringT = new Float32Array(8).fill(9), ringP = new Float32Array(16);
    function touchDown(f, t, dt) {
      const c = f.ch, r = c.root;
      if (f.slot < 0) { const y = Math.max(0, DROPH * (1 - t / DROP)); if (y === 0 && !f.wet) { f.wet = true; c.st.squash = 1; snd('lp-kick', 'thud', 0.5); for (let i = 0; i < 6; i++) puff(X_AT[0], 0.3, X_AT[1], (Math.random() - 0.5) * 7, 1, (Math.random() - 0.5) * 7, 0.5, 0.5, 0xd9cfa8, 0, 1); } c.st.spin = 0; c.st.move = 'cheer'; r.quaternion.setFromEuler(_e.set(0, y ? Math.sin(T * 0.9) * 0.3 : 0.15, y ? Math.sin(T * 1.7) * 0.1 : 0)); r.position.set(X_AT[0], y, X_AT[1]); return; }
      const n = Math.max(1, F.length - (lander >= 0 ? 1 : 0)), k = f.slot, a = (k + 0.5) / n, x = POND[0] + (a - 0.5) * 2 * (POND[2] - 1.6), z = POND[1] + (k % 2 ? -1.7 : 1.5), hit = SPLASH0 + k * SPLASH, y = (hit - t) * 24;
      if (y > 0) { c.st.move = 'panic'; c.st.spin = 0; r.quaternion.setFromEuler(_e.set(PI + Math.sin(T * 9 + k) * 0.4, 0.4 * k, Math.sin(T * 7 + k) * 0.3)); r.position.set(x, y + 2, z); return; } // head first
      if (!f.wet) { f.wet = true; ctx.vibrate(f.seat, 250); ctx.noise({ dur: 0.45, vol: 0.13, f: 900 }); snd('lp-bird', 'thud', 0.35); for (let i = 0; i < 7; i++) { const q = i / 7 * PI * 2; puff(x, 0.3, z, Math.cos(q) * 2.6, 6 + Math.random() * 4, Math.sin(q) * 2.6, 0.55, 0.75, i % 2 ? 0xffffff : 0xbfe0f7, 17, 0.5); } ringT[k] = 0; ringP[k * 2] = x; ringP[k * 2 + 1] = z; }
      const s = t - hit, up = Math.min(1, s * 3); c.st.move = 'panic'; c.st.spin = 0; r.quaternion.setFromEuler(_e.set(0, (k - n / 2) * -0.12, Math.sin(T * 3 + k) * 0.08)); r.position.set(x, -3.2 + up * 1.9 + Math.sin(T * 4 + k * 2) * 0.1, z); // bobs back up, to the belly in water
      ringT[k] += dt; const q = ringT[k] / 1.1, sc = q < 1 ? 0.8 + q * 2.4 : 0; ringI.setMatrixAt(k, _m.makeScale(sc, 1, sc).setPosition(ringP[k * 2], 0.13, ringP[k * 2 + 1])); ringI.instanceMatrix.needsUpdate = true;
    }
    // test hooks: put a flyer somewhere, hand the chute over, send geese at a flyer, end the jump
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; };
    G.give = i => { if (i < 0) drop(0, 0); else { if (C.who >= 0) drop(0, 0); give(i); } };
    G.loose = (x = 0, z = 0) => { if (C.who >= 0) drop(0, 0); C.x = x; C.z = z; C.vx = C.vz = 0; C.lock = -1; };
    G.bird = i => { const f = F[i]; sendFlock(null); flock.x = f.x - flock.dx * 3; flock.z = f.z - flock.dz * 3; flock.birds.forEach(b => b.hit.clear()); };
    G.cloudOver = i => { const f = F[i], b = banks[0]; b.x = f.x - b.puffs[0].dx; b.z = f.z - b.puffs[0].dz; b.vx = 0.001; b.vz = 0; };
    G.skip = () => { if (phase === 'play' || phase === 'intro') { phase = 'play'; tJ = LEN + 1; } };
    G.dispose = () => { for (const f of F) { f.ch.dispose(); f.tag.material.map && f.tag.material.map.dispose(); f.tag.material.dispose(); } for (const g of [pack, plane, yard.userData.props]) g.traverse(o => o.isMesh && o.userData.baked && o.geometry.dispose()); for (const o of own) o.dispose && o.dispose(); };
    camAt.set(0, fitH, 0.001);
    startJump();
    return G;
  },
};
