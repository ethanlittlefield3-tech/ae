// ---------- THE WILL: a silent-film chase through grampa's mansion. One will, hidden somewhere new each round. ----------
// A cutaway of the whole house from above: six rooms joined by doorways. Each round the will is hidden in one piece of
// furniture. Stand still at furniture to rummage through it. Whoever finds the will runs it to the lawyer (he waits in a
// different room each round) and stands beside him while he signs. Everyone else chases: walk into a prop to arm
// yourself, the one button swings it (a knockout: you sit down and the will flies), shoves with empty hands, and dodges
// when you hold the will. Most rounds won wins; seconds holding the will break a tie. No physics engine: circles and boxes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P as P0, Gp, bake, SKIN } from '../chars.js';
import { framer } from '../shot.js';


// The film is black and white, the family is not: everything the house is made of is painted grey as it is built (no filter
// over the picture, which hid whose body was whose), and only people and the will keep their colours.
const grey = c => { const k = c && c.isColor ? c : new THREE.Color(c), l = Math.pow(k.r * 0.3 + k.g * 0.59 + k.b * 0.11, 1.12) * 1.12; return new THREE.Color(l * 1.02, l, l * 0.94); };
const P = (geo, c, pos, o) => P0(geo, grey(c), pos, o);
const HX = 9, HZ = 4.8, RAD = 0.42, PI = Math.PI, DOOR = 0.95, WT = 0.1;
const SEARCH = 0.95, SIGN = 1.2, NEAR_LAW = 1.3, HINT1 = 14, HINT2 = 28;
// the six rooms: three across the back, three across the front
const ROOMS = [['LIBRARY', 0, 0], ['PARLOUR', 1, 0], ['KITCHEN', 2, 0], ['STUDY', 0, 1], ['FOYER', 1, 1], ['BATHROOM', 2, 1]].map(([name, c, r], i) => ({ i, name, c, r, x: -6 + c * 6, z: -2.4 + r * 4.8 }));
const roomAt = (x, z) => Math.max(0, Math.min(2, Math.floor((x + HX) / 6))) + (z < 0 ? 0 : 3);
// doorways: where two rooms meet; ax is the axis you walk along to go through
const DOORS = [[0, 1, -3, -2.4, 'x'], [1, 2, 3, -2.4, 'x'], [3, 4, -3, 2.4, 'x'], [4, 5, 3, 2.4, 'x'], [0, 3, -6, 0, 'z'], [1, 4, 0, 0, 'z'], [2, 5, 6, 0, 'z']].map(([a, b, x, z, ax]) => ({ a, b, x, z, ax }));
// NEXT[a][b]: the room to walk into from a on the way to b (a breadth-first walk over the doorways)
const NEXT = ROOMS.map(({ i: a }) => { const nx = Array(6).fill(-1), seen = [a]; let q = [[a, -1]]; while (q.length) { const [r, first] = q.shift(); for (const d of DOORS) { const o = d.a === r ? d.b : d.b === r ? d.a : -1; if (o < 0 || seen.includes(o)) continue; seen.push(o); nx[o] = first < 0 ? o : first; q.push([o, nx[o]]); } } return nx; });
const doorOf = (a, b) => DOORS.find(d => (d.a === a && d.b === b) || (d.a === b && d.b === a));
// walls as boxes { x, z, hx, hz, h }: the outside, then the inside walls with gaps for the doorways
const WALLS = [{ x: 0, z: -HZ, hx: HX + WT, hz: WT, h: 2.7 }, { x: 0, z: HZ, hx: HX + WT, hz: WT, h: 0.55 }, { x: -HX, z: 0, hx: WT, hz: HZ, h: 1.05 }, { x: HX, z: 0, hx: WT, hz: HZ, h: 1.05 }];
for (const x of [-3, 3]) for (const [a, b] of [[-HZ, -2.4 - DOOR], [-2.4 + DOOR, 2.4 - DOOR], [2.4 + DOOR, HZ]]) WALLS.push({ x, z: (a + b) / 2, hx: WT, hz: (b - a) / 2, h: 1.05 });
for (const [a, b] of [[-HX, -6 - DOOR], [-6 + DOOR, -DOOR], [DOOR, 6 - DOOR], [6 + DOOR, HX]]) WALLS.push({ x: (a + b) / 2, z: 0, hx: (b - a) / 2, hz: WT, h: 1.05 });
// the furniture: where the will may hide. len runs along the wall, dep out from it, (nx, nz) is the way it faces
const FURN = [
  { n: 'BOOKSHELF', f: 'bookcaseClosedWide', x: -6.9, z: -4.42, len: 2.0, dep: 0.55, h: 2.1, nz: 1, col: 0x5b3b24, junk: 'Just dusty books' },
  { n: 'ARMCHAIR', f: 'loungeChair', x: -8.35, z: -2.0, len: 1.0, dep: 0.95, h: 0.95, nx: 1, col: 0x7a2a2a, junk: 'Forty cents and a mint' },
  { n: 'OLD BOXES', f: 'cardboardBoxClosed', x: -4.0, z: -4.3, len: 0.8, dep: 0.7, h: 0.6, nz: 1, col: 0xa47c4a, junk: 'Tax returns from 1987' },
  { n: 'COFFIN', lib: 'kenney-graveyard', f: 'coffin', turn: PI / 2, x: 0, z: -4.12, len: 2.3, dep: 0.9, h: 0.9, nz: 1, col: 0x3a2618, junk: 'Just grampa. Still dead' },
  { n: 'SOFA', f: 'loungeSofa', x: -1.9, z: -0.5, len: 1.7, dep: 0.8, h: 0.9, nz: -1, col: 0x6b5a7a, junk: 'Crumbs. So many crumbs' },
  { n: 'SNACK TABLE', f: 'tableCloth', x: 2.1, z: -4.3, len: 1.3, dep: 0.75, h: 0.8, nz: 1, col: 0xe8e2d0, junk: 'Funeral ham' },
  { n: 'FRIDGE', f: 'kitchenFridgeLarge', x: 8.45, z: -4.35, len: 0.95, dep: 0.8, h: 2.0, nz: 1, col: 0xd8dde0, junk: 'Expired milk' },
  { n: 'OVEN', f: 'kitchenStove', x: 6.7, z: -4.4, len: 0.9, dep: 0.7, h: 1.0, nz: 1, col: 0x3a3a3a, junk: 'A very old pie' },
  { n: 'KITCHEN SINK', f: 'kitchenSink', x: 4.7, z: -4.4, len: 1.0, dep: 0.7, h: 1.0, nz: 1, col: 0xb9bec7, junk: 'A fork. Wet' },
  { n: 'TRASH CAN', f: 'trashcan', x: 8.55, z: -0.75, len: 0.6, dep: 0.6, h: 0.8, nx: -1, col: 0x6b7280, junk: 'You smell like trash now' },
  { n: 'DESK', f: 'desk', x: -6.4, z: 4.35, len: 1.6, dep: 0.8, h: 0.85, nz: -1, col: 0x6b4a2f, junk: 'Bills. So many bills' },
  { n: 'CABINET', f: 'bookcaseClosedDoors', x: -8.6, z: 2.4, len: 1.4, dep: 0.55, h: 1.9, nx: 1, col: 0x5b3b24, junk: 'Grampa\'s bowling trophies' },
  { n: 'SAFE', x: -3.75, z: 4.3, len: 0.8, dep: 0.7, h: 0.9, nz: -1, col: 0x4b5058, junk: 'Grampa\'s spare teeth' },
  { n: 'COAT RACK', f: 'coatRackStanding', x: -2.4, z: 4.35, len: 0.6, dep: 0.6, h: 1.9, nz: -1, col: 0x6b4a2f, junk: 'A hat. Not the will' },
  { n: 'POTTED PLANT', f: 'pottedPlant', x: 2.4, z: 4.35, len: 0.6, dep: 0.6, h: 1.3, nz: -1, col: 0x2f7d3f, junk: 'Dirt' },
  { n: 'DOORMAT', f: 'rugDoormat', x: 0, z: 4.4, len: 1.4, dep: 0.6, h: 0.1, nz: -1, flat: true, col: 0x8a6a2f, junk: 'It says WELCOME. Lies' },
  { n: 'BATHTUB', f: 'bathtub', x: 7.75, z: 4.2, len: 2.1, dep: 1.0, h: 0.7, nz: -1, col: 0xf0f0ea, junk: 'A rubber duck' },
  { n: 'TOILET', f: 'toilet', x: 8.55, z: 1.2, len: 0.7, dep: 0.8, h: 0.9, nx: -1, col: 0xf0f0ea, junk: 'Nope. Do not look' },
  { n: 'BATHROOM SINK', f: 'bathroomSink', x: 4.4, z: 4.42, len: 0.9, dep: 0.6, h: 1.0, nz: -1, col: 0xe8e8e0, junk: 'Grampa\'s pills. Leave them' },
].map((it, i) => {
  it.nx = it.nx || 0; it.nz = it.nz || 0; it.i = i; it.w = it.nx ? it.dep : it.len; it.d = it.nx ? it.len : it.dep;
  const out = (it.nx ? it.w : it.d) / 2 + 0.5; it.sx = it.x + it.nx * out; it.sz = it.z + it.nz * out; it.room = roomAt(it.x, it.z); return it;
});
const BLOCKS = WALLS.concat(FURN.filter(it => !it.flat).map(it => ({ x: it.x, z: it.z, hx: it.w / 2, hz: it.d / 2 })));
// Where a dropped will comes down: up to `far` from (x, z) along (dx, dz), in the same room, and always on open floor.
// It used to be nudged out of a piece of furniture once, which could leave it inside the wall behind (between the safe and
// the study's wall), where nobody could reach it. Now it backs up toward whoever dropped it until a person would fit there.
const free = (x, z) => !BLOCKS.some(b => Math.abs(x - b.x) < b.hx + RAD * 0.9 && Math.abs(z - b.z) < b.hz + RAD * 0.9);
export function landing(x, z, dx, dz, far) {
  const m = Math.sqrt(dx * dx + dz * dz) || 1, r = ROOMS[roomAt(x, z)], tx = Math.max(r.x - 2.5, Math.min(r.x + 2.5, x + dx / m * far)), tz = Math.max(r.z - 1.95, Math.min(r.z + 1.95, z + dz / m * far));
  for (let k = 0; k <= 12; k++) { const px = tx + (x - tx) * k / 12, pz = tz + (z - tz) * k / 12; if (free(px, pz)) return [px, pz]; }
  return [x, z];
}
export const houseBlocks = BLOCKS;
// open floor for the props: three spots a room
const PSPOTS = ROOMS.flatMap(r => [[r.x, r.z], [r.x - 1.3, r.z + 0.6], [r.x + 1.3, r.z - 0.4]]);
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), sph: (r) => new THREE.SphereGeometry(r, 10, 8), tor: (r, t) => new THREE.TorusGeometry(r, t, 6, 16) };
// the weapons: each stands upright, handle at the bottom
const PROPS = [
  { name: 'URN', sound: 'w-glass', make: () => Gp(P(G_.cyl(0.07, 0.1, 0.25), 0x7c8aa5, [0, 0.12, 0]), P(G_.sph(0.2), 0x8fa0c0, [0, 0.42, 0], { s: [1, 1.15, 1] }), P(G_.cyl(0.11, 0.08, 0.1), 0x7c8aa5, [0, 0.66, 0]), P(G_.sph(0.06), 0xd8b24a, [0, 0.75, 0])) },
  { name: 'CANDLESTICK', sound: 'w-metal', make: () => Gp(P(G_.cyl(0.035, 0.035, 0.8, 8), 0xd8b24a, [0, 0.4, 0]), P(G_.cyl(0.14, 0.17, 0.06), 0xd8b24a, [0, 0.03, 0]), P(G_.cyl(0.11, 0.05, 0.08), 0xd8b24a, [0, 0.82, 0]), P(G_.cyl(0.04, 0.04, 0.22, 8), 0xf7f2e2, [0, 0.96, 0]), P(G_.sph(0.035), 0xffa126, [0, 1.1, 0])) },
  { name: 'FOLDING CHAIR', sound: 'w-metal', make: () => Gp(P(G_.box(0.5, 0.05, 0.46), 0xb9bec7, [0, 0.52, 0]), P(G_.box(0.5, 0.42, 0.05), 0xb9bec7, [0, 0.95, -0.2]), ...[[-0.22, 0.2], [0.22, 0.2], [-0.22, -0.2], [0.22, -0.2]].map(([x, z]) => P(G_.cyl(0.02, 0.02, 0.52, 6), 0x6b7280, [x, 0.26, z])), P(G_.cyl(0.02, 0.02, 0.6, 6), 0x6b7280, [-0.22, 0.8, -0.2]), P(G_.cyl(0.02, 0.02, 0.6, 6), 0x6b7280, [0.22, 0.8, -0.2])) },
  { name: 'CANE', sound: 'w-wood', make: () => Gp(P(G_.cyl(0.028, 0.024, 1.05, 8), 0x6b4a2f, [0, 0.52, 0]), P(new THREE.TorusGeometry(0.09, 0.028, 6, 10, PI), 0x6b4a2f, [0.09, 1.04, 0]), P(G_.cyl(0.032, 0.032, 0.05, 8), 0x222222, [0, 0.02, 0])) },
  { name: 'WREATH', sound: 'w-soft', make: () => { const g = Gp(P(G_.tor(0.34, 0.09), 0x2f7d3f, [0, 0.55, 0]), P(G_.cyl(0.02, 0.02, 0.5, 6), 0x6b4a2f, [0, 0.1, 0]), P(G_.box(0.5, 0.09, 0.02), 0xf3efe2, [0, 0.36, 0.09], { r: [0, 0, -0.25] })); for (let i = 0; i < 6; i++) g.add(P(G_.sph(0.06), i % 2 ? 0xff6fb5 : 0xffffff, [Math.cos(i * 1.05) * 0.34, 0.55 + Math.sin(i * 1.05) * 0.34, 0.08])); return g; } },
  { name: 'GRAMPA\'S PORTRAIT', sound: 'w-wood', make: () => Gp(P(G_.box(0.62, 0.78, 0.05), 0x8a6a2f, [0, 0.55, 0]), P(G_.box(0.5, 0.66, 0.06), 0xd9cfb6, [0, 0.55, 0]), P(G_.sph(0.14), 0xcfa888, [0, 0.62, 0.02], { s: [1, 1.1, 0.3] }), P(G_.box(0.2, 0.05, 0.03), 0xf4f4f4, [0, 0.5, 0.05]), P(G_.box(0.3, 0.16, 0.04), 0x2b2b33, [0, 0.33, 0.02])) },
];
const TITLES = { find: (n, w) => [`${n} found the will!`, `it was in the ${w}`], ko: (a, b) => [`${a} flattens ${b}`, ''], shove: (a, b) => [`${a} shoves ${b}`, 'butterfingers'], smash: (n, p) => [`${n} broke the ${p}`, 'that was an antique'] };
const HOW = ['Each round the WILL is hidden in a new piece of furniture. Stand still at furniture to rummage through it.', 'Found it? Run it to the LAWYER (he waits in a different room each round) and stand beside him while he signs.', 'Everyone else: walk into a prop to pick it up, then WHACK the holder. They sit down and the will flies.', 'Empty hands? Your button SHOVES. Holding the will? It DODGES. Stuck? Grampa\'s ghost points the way.'];

export default {
  id: 'will', title: 'THE WILL', color: '#E9E4D4', phoneBg: '#15140F', music: 'will', musicVol: 0.4,
  tagline: 'Grampa hid his will somewhere in the mansion. Find it first.',
  tags: ['Mansion chase', 'Everyone for themselves', '4 minutes'],
  story: 'Grampa finally kicked it, and he hid his will somewhere in the mansion. Every time somebody gets it signed, the lawyer loses the paperwork and grampa\'s ghost hides it again. Tear the house apart, grab it, and get it to the lawyer before your loved ones beat you with the furniture.',
  how: HOW,
  phone: 'Stick: move. Stand still at furniture to search it.\nButton: WHACK. It swings your prop, shoves with empty hands, and dodges when you hold the will.',
  drinks: 'Most rounds won hands out 2 (most seconds holding the will breaks a tie). Last place drinks 2 (a tie for last: 1 each).',
  wins: 'Most rounds won wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, rich = !ctx.test, L = ctx.quality.L();
    const SECS = Math.max(8, ctx.opt('round', 70)), ROUNDS = Math.max(1, Math.min(6, Math.round(ctx.opt('willrounds', 3))));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x16130f);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 90);
    scene.add(new THREE.HemisphereLight(0xfffaf0, 0x4a463e, 1.5));
    const sun = new THREE.DirectionalLight(0xfff8ea, 2.1); sun.position.set(-5, 15, 8); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 8, bottom: -8, near: 1, far: 40 }); sun.shadow.bias = -0.0005; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;

    // ----- the floor: one canvas with every room's floor and its name -----
    const FW = HX * 2 + 0.4, FD = HZ * 2 + 0.4, fc = document.createElement('canvas'); fc.width = 1024; fc.height = 560;
    const ftx = keep(new THREE.CanvasTexture(fc)); ftx.colorSpace = THREE.SRGBColorSpace; ftx.anisotropy = 4;
    function paintFloor() {
      const x = fc.getContext('2d'), sx = fc.width / FW, sz = fc.height / FD, px = v => (v + FW / 2) * sx, pz = v => (v + FD / 2) * sz;
      x.fillStyle = '#2a221a'; x.fillRect(0, 0, fc.width, fc.height);
      for (const r of ROOMS) {
        const x0 = px(r.x - 3), z0 = pz(r.z - 2.4), w = 6 * sx, h = 4.8 * sz; x.save(); x.beginPath(); x.rect(x0, z0, w, h); x.clip();
        if (r.name === 'LIBRARY') for (let i = 0; i * 16 < h; i++) { x.fillStyle = i % 2 ? '#5b4330' : '#4e3929'; x.fillRect(x0, z0 + i * 16, w, 16); x.fillStyle = '#33251a'; x.fillRect(x0 + (i * 77) % w, z0 + i * 16, 2, 16); }
        else if (r.name === 'PARLOUR') { x.fillStyle = '#4d2a22'; x.fillRect(x0, z0, w, h); x.fillStyle = '#7a2a2a'; x.fillRect(x0 + 28, z0 + 26, w - 56, h - 52); x.strokeStyle = '#c9a24a'; x.lineWidth = 5; x.strokeRect(x0 + 36, z0 + 34, w - 72, h - 68); }
        else if (r.name === 'KITCHEN') for (let i = 0; i * 26 < w; i++) for (let j = 0; j * 26 < h; j++) { x.fillStyle = (i + j) % 2 ? '#d8d2c4' : '#3a3a3a'; x.fillRect(x0 + i * 26, z0 + j * 26, 26, 26); }
        else if (r.name === 'STUDY') { x.fillStyle = '#2f4a35'; x.fillRect(x0, z0, w, h); x.strokeStyle = '#3f6047'; x.lineWidth = 2; for (let i = -h; i < w; i += 30) { x.beginPath(); x.moveTo(x0 + i, z0); x.lineTo(x0 + i + h, z0 + h); x.moveTo(x0 + i + h, z0); x.lineTo(x0 + i, z0 + h); x.stroke(); } }
        else if (r.name === 'FOYER') { x.save(); x.translate(x0 + w / 2, z0 + h / 2); x.rotate(PI / 4); for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) { x.fillStyle = (i + j) % 2 ? '#e6e1d6' : '#2b2b2b'; x.fillRect(i * 34, j * 34, 34, 34); } x.restore(); }
        else { x.fillStyle = '#a9c4c8'; x.fillRect(x0, z0, w, h); x.strokeStyle = '#7d969a'; x.lineWidth = 2; for (let i = 0; i < w; i += 14) { x.beginPath(); x.moveTo(x0 + i, z0); x.lineTo(x0 + i, z0 + h); x.stroke(); } for (let j = 0; j < h; j += 14) { x.beginPath(); x.moveTo(x0, z0 + j); x.lineTo(x0 + w, z0 + j); x.stroke(); } }
        x.restore();
        x.font = '800 30px Oxanium, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(255,255,255,.34)'; x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 4;
        const ly = r.r ? pz(r.z - 1.45) : pz(r.z + 1.2); x.strokeText(r.name, px(r.x), ly); x.fillText(r.name, px(r.x), ly);
      }
      const im = x.getImageData(0, 0, fc.width, fc.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const l = Math.min(255, Math.pow((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, 1.15) * 262); d[i] = l; d[i + 1] = l * 0.985; d[i + 2] = l * 0.95; } x.putImageData(im, 0, 0);
      ftx.needsUpdate = true;
    }
    paintFloor(); if (document.fonts && rich) document.fonts.ready.then(() => { if (!dead) paintFloor(); });
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(FW, FD)), keep(new THREE.MeshStandardMaterial({ map: ftx, roughness: 0.85 }))); floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);

    // ----- the walls, door frames, windows and grampa's portrait: one baked mesh -----
    {
      const room = new THREE.Group();
      for (const w of WALLS) room.add(P(G_.box(w.hx * 2, w.h, w.hz * 2), w.h > 2 ? 0x6f7f72 : 0x7d8a7c, [w.x, w.h / 2, w.z]), P(G_.box(w.hx * 2 + 0.04, 0.08, w.hz * 2 + 0.04), 0x3d2c1e, [w.x, w.h, w.z]));
      room.add(P(G_.box(HX * 2 + 0.2, 0.45, 0.06), 0x3d2c1e, [0, 0.22, -HZ + 0.12]));
      for (const d of DOORS) for (const s of [-1, 1]) { const ox = d.ax === 'x' ? 0 : s * DOOR, oz = d.ax === 'x' ? s * DOOR : 0; room.add(P(G_.box(0.28, 1.2, 0.28), 0xc9a24a, [d.x + ox, 0.6, d.z + oz])); }
      for (const x of [-7.6, -5.0, 4.6, 7.4]) room.add(P(G_.box(1.1, 1.5, 0.06), 0xdfe9f2, [x, 1.75, -HZ + 0.13]), P(G_.box(0.4, 1.8, 0.1), 0x7a1d22, [x - 0.68, 1.7, -HZ + 0.17]), P(G_.box(0.4, 1.8, 0.1), 0x7a1d22, [x + 0.68, 1.7, -HZ + 0.17]));
      room.add(P(G_.box(1.3, 1.5, 0.08), 0xc9a24a, [0, 1.85, -HZ + 0.14]), P(G_.box(1.08, 1.28, 0.1), 0x2f2a25, [0, 1.85, -HZ + 0.15]), P(G_.sph(0.34), 0xd8b093, [0, 1.98, -HZ + 0.2], { s: [1, 1.12, 0.25] }), P(G_.sph(0.06), 0x111111, [-0.12, 2.06, -HZ + 0.27]), P(G_.sph(0.06), 0x111111, [0.12, 2.06, -HZ + 0.27]), P(G_.box(0.75, 0.32, 0.08), 0x1c1c22, [0, 1.42, -HZ + 0.2]));
      scene.add(bake(room, [], { shadows: false })); room.traverse(m => { if (m.isMesh) m.receiveShadow = true; });
    }
    // ----- the furniture: Kenney models merged into one mesh (blocks of colour in tests or if a model fails) -----
    const primFor = it => { const g = Gp(P(G_.box(it.w, it.h, it.d), it.col, [it.x, it.h / 2, it.z])); if (!it.flat) g.add(P(G_.box(it.nx ? 0.04 : it.w * 0.8, it.h * 0.7, it.nz ? 0.04 : it.d * 0.8), 0x2a2018, [it.x + it.nx * (it.w / 2 + 0.01), it.h * 0.45, it.z + it.nz * (it.d / 2 + 0.01)])); return g; };
    const _b = new THREE.Box3();
    async function furnish() {
      const ms = rich ? await Promise.all(FURN.map(it => it.f ? ctx.lib(`${it.lib || 'kenney-furniture'}/${it.f}.glb`, { shadows: false }).catch(() => null) : null)) : FURN.map(() => null);
      if (dead) return; const geos = [], prims = new THREE.Group();
      FURN.forEach((it, i) => {
        const m = ms[i]; if (!m) { prims.add(primFor(it)); return; }
        const g = new THREE.Group(); g.add(m); m.rotation.y = Math.atan2(it.nx, it.nz) + (it.turn || 0); g.updateMatrixWorld(true);
        _b.setFromObject(m); const sz = _b.getSize(new THREE.Vector3()), s = Math.min(it.w / (sz.x || 1), it.d / (sz.z || 1), it.h / (sz.y || 1));
        m.scale.multiplyScalar(s); g.updateMatrixWorld(true); _b.setFromObject(m); m.position.x += it.x - (_b.min.x + _b.max.x) / 2; m.position.z += it.z - (_b.min.z + _b.max.z) / 2; m.position.y -= _b.min.y; g.updateMatrixWorld(true);
        m.traverse(o => {
          if (!o.isMesh) return; const gg = o.geometry.clone(); gg.applyMatrix4(o.matrixWorld); for (const k of Object.keys(gg.attributes)) if (k !== 'position' && k !== 'normal') gg.deleteAttribute(k);
          if (!gg.attributes.normal) gg.computeVertexNormals(); if (!gg.index) gg.setIndex([...Array(gg.attributes.position.count).keys()]);
          const mat = Array.isArray(o.material) ? o.material[0] : o.material, c = grey(mat && mat.color ? mat.color : it.col), cnt = gg.attributes.position.count, col = new Float32Array(cnt * 3);
          for (let k = 0; k < cnt; k++) { col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; } gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(gg);
        });
      });
      if (geos.length) { const mesh = new THREE.Mesh(keep(mergeGeometries(geos, false)), SKIN); mesh.castShadow = L.sh; mesh.receiveShadow = true; scene.add(mesh); geos.forEach(g => g.dispose()); }
      if (prims.children.length) { bake(prims, [], { shadows: L.sh }); prims.traverse(o => { if (o.isMesh) { o.receiveShadow = true; keep(o.geometry); } }); scene.add(prims); }
    }
    furnish();
    if (rich) for (const [nm, f] of [['w-ko', 'kenney-impact/impactPunch_heavy_001.ogg'], ['w-shove', 'kenney-impact/impactSoft_medium_002.ogg'], ['w-glass', 'kenney-impact/impactGlass_heavy_001.ogg'], ['w-metal', 'kenney-impact/impactPlate_heavy_002.ogg'], ['w-wood', 'kenney-impact/impactWood_heavy_001.ogg'], ['w-soft', 'kenney-impact/impactSoft_heavy_003.ogg'], ['w-take', 'kenney-jingles/jingles_PIZZI03.ogg'], ['w-end', 'kenney-jingles/jingles_PIZZI10.ogg']]) ctx.sound(nm, f);

    // ----- chalk crosses on furniture already searched this round: one instanced mesh -----
    const xGeo = keep(mergeGeometries([new THREE.BoxGeometry(0.6, 0.02, 0.09).rotateY(PI / 4), new THREE.BoxGeometry(0.6, 0.02, 0.09).rotateY(-PI / 4)]));
    const marks = new THREE.InstancedMesh(xGeo, keep(new THREE.MeshBasicMaterial({ color: 0xf4f1e6 })), FURN.length); marks.frustumCulled = false; scene.add(marks);
    const _m4 = new THREE.Matrix4(), hideMark = i => { marks.setMatrixAt(i, _m4.makeScale(0, 0, 0)); marks.instanceMatrix.needsUpdate = true; };
    const showMark = i => { const it = FURN[i]; marks.setMatrixAt(i, _m4.makeTranslation(it.x + it.nx * ((it.nx ? it.w : it.d) / 2 + 0.2), 0.03, it.z + it.nz * ((it.nx ? it.w : it.d) / 2 + 0.2))); marks.instanceMatrix.needsUpdate = true; };
    FURN.forEach((_, i) => hideMark(i));

    // ----- the will, and the spotlight that follows it -----
    const will = { x: 0, z: 0, y: 0, holder: null, fly: 0, fx: 0, fz: 0, tx: 0, tz: 0, lock: null, lockT: 0, spot: -1 };
    will.g = bake(Gp(P0(G_.cyl(0.11, 0.11, 0.62, 12), 0xffe9a0, [0, 0, 0], { r: [0, 0, PI / 2] }), P0(G_.cyl(0.125, 0.125, 0.1, 12), 0xc01f2a, [0, 0, 0], { r: [0, 0, PI / 2] }), P0(G_.sph(0.07), 0xc01f2a, [0, -0.1, 0.09], { s: [1, 1, 0.5] })), [], { shadows: true }); scene.add(will.g);
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.25, 1.0, 9, 20, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }))); beam.position.y = 4.5;
    const pool = new THREE.Mesh(keep(new THREE.CircleGeometry(1.0, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }))); pool.rotation.x = -PI / 2; pool.position.y = 0.03;
    const spot = new THREE.Group(); spot.add(beam, pool); scene.add(spot);

    // ----- the lawyer, his signing circle, and grampa's ghost -----
    const lawyer = { x: 0, z: 0, room: -1 };
    lawyer.g = bake(Gp(P(G_.box(0.14, 0.7, 0.16), 0x1b1b20, [-0.1, 0.35, 0]), P(G_.box(0.14, 0.7, 0.16), 0x1b1b20, [0.1, 0.35, 0]), P(G_.box(0.5, 0.75, 0.3), 0x22222a, [0, 1.07, 0]), P(G_.box(0.14, 0.4, 0.02), 0xf4f4f4, [0, 1.22, 0.16]), P(G_.box(0.05, 0.3, 0.02), 0x8a1f24, [0, 1.18, 0.175]),
      P(G_.box(0.12, 0.6, 0.14), 0x22222a, [-0.32, 1.05, 0]), P(G_.box(0.12, 0.6, 0.14), 0x22222a, [0.32, 1.05, 0.05]), P(G_.sph(0.21), 0xd8b093, [0, 1.68, 0]), P(G_.box(0.44, 0.1, 0.42), 0x2a2018, [0, 1.84, -0.02]), P(G_.box(0.34, 0.05, 0.03), 0x111111, [0, 1.7, 0.2]),
      P(G_.box(0.5, 0.36, 0.12), 0x5a3a22, [0.45, 0.62, 0.05]), P(G_.box(0.4, 0.3, 0.02), 0xf7f0d8, [-0.05, 1.1, 0.38], { r: [-0.5, 0, 0] })), [], { shadows: true }); scene.add(lawyer.g);
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(NEAR_LAW - 0.12, NEAR_LAW, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }))); ring.rotation.x = -PI / 2; ring.position.y = 0.035; scene.add(ring);
    const ghost = bake(Gp(P(G_.sph(0.32), 0xffffff, [0, 2.0, 0]), P(G_.cyl(0.28, 0.55, 1.2, 12), 0xffffff, [0, 1.3, 0]), P(G_.sph(0.06), 0x222222, [-0.11, 2.05, 0.28]), P(G_.sph(0.06), 0x222222, [0.11, 2.05, 0.28]), P(G_.cyl(0.07, 0.05, 0.7, 6), 0xffffff, [0.45, 1.55, 0.15], { r: [0, 0, -1.2] })), [], { shadows: false });
    ghost.traverse(o => { if (o.isMesh) o.material = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false })); }); ghost.visible = false; scene.add(ghost);

    // ----- props on the floor -----
    const props = PROPS.map((def, i) => { const g = bake(def.make(), [], { shadows: true }); scene.add(g); return { def, g, hp: 3, x: 0, z: 0, by: null, away: 0, t: i }; });
    const freeSpot = () => { const open = PSPOTS.filter(([x, z]) => !props.some(p => !p.by && p.away <= 0 && Math.hypot(p.x - x, p.z - z) < 1) && !F.some(f => Math.hypot(f.x - x, f.z - z) < 1.4)); const L_ = open.length ? open : PSPOTS; return L_[Math.floor(Math.random() * L_.length)]; };
    const place = p => { const [x, z] = freeSpot(); p.x = x; p.z = z; p.hp = 3; p.by = null; p.away = 0; p.g.visible = true; p.g.rotation.set(0, 0, 0); p.g.scale.setScalar(1); scene.add(p.g); };
    const arm = (f, p) => { p.by = f; p.away = 0; p.g.visible = true; f.prop = p; p.g.position.set(0, 0, 0); p.g.rotation.set(PI / 2, 0, 0); f.ch.hold(p.g); ctx.status(f.seat, { msg: p.def.name }); };
    const unarm = (f, lock) => { if (!f.prop) return; const p = f.prop; f.prop = null; f.ch.hold(null); p.by = null; p.x = f.x; p.z = f.z; p.g.rotation.set(0, 0, 0); scene.add(p.g); f.grabLock = lock; };

    // ----- BONK! cards: a jagged white burst with a word, three in a pool -----
    const WORDS = ['BONK!', 'WHAM!', 'POW!', 'THWACK!', 'CRACK!', 'OOF!'];
    const pops = [0, 1, 2].map(() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 160; const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false }))); sp.visible = false; sp.renderOrder = 5; scene.add(sp);
      return { c, tx, sp, t: 0 };
    });
    let popI = 0;
    function pop(x, y, z, word, big = 1) {
      const P_ = pops[popI++ % pops.length], g = P_.c.getContext('2d'); g.clearRect(0, 0, 256, 160);
      g.beginPath(); const N = 14; for (let i = 0; i <= N * 2; i++) { const a = i / (N * 2) * PI * 2, r = i % 2 ? 0.62 : 1; g.lineTo(128 + Math.cos(a) * 120 * r, 80 + Math.sin(a) * 74 * r); }
      g.closePath(); g.fillStyle = '#f6f2e6'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#111'; g.stroke();
      g.font = `800 ${word.length > 5 ? 40 : 52}px Oxanium, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#111'; g.strokeText(word, 128, 82); g.fillStyle = '#111'; g.fillText(word, 128, 82);
      P_.tx.needsUpdate = true; P_.sp.position.set(x, y, z); P_.t = 0.75; P_.big = big; P_.sp.visible = true; P_.sp.material.rotation = (Math.random() - 0.5) * 0.5;
    }

    // ----- the family: everyone starts in the foyer for the reading -----
    const F = players.map((seat, i) => {
      const a = i / n * PI * 2 + 0.4, ch = ctx.makeChar(seat.spec, { shadows: L.sh }); scene.add(ch.root);
      const tag = document.createElement('div'); tag.className = 'ae-chip'; tag.innerHTML = `<span class="nm">${seat.name}</span><b class="sr"></b>`; tag.style.setProperty('--mine', ctx.color(seat)); hud.appendChild(tag);
      return { seat, ch, tag, x: Math.cos(a) * 1.9, z: 2.4 + Math.sin(a) * 1.3, vx: 0, vz: 0, kx: 0, kz: 0, face: PI, stun: 0, stag: 0, inv: 0, sw: 0, hit: false, cool: 0, prop: null, hold: 0, wins: 0, sign: 0, srch: null, srT: 0, grabLock: 0, bt: Math.random(), goal: -1 };
    });
    props.forEach(p => { p.away = 0; place(p); });

    hud.insertAdjacentHTML('beforeend', `<div class="film"></div><div class="ledger">${F.map(f => `<div style="--mine:${ctx.color(f.seat)}"><span>${f.seat.name}</span><i><b></b></i><em>0</em></div>`).join('')}</div><div class="watch"></div><div class="rnd"></div><div class="ae-chip law"><span class="nm">LAWYER</span><i><b></b></i></div><div class="title"></div>`);
    const el = { rows: [...hud.querySelectorAll('.ledger div')], watch: hud.querySelector('.watch'), rnd: hud.querySelector('.rnd'), title: hud.querySelector('.title'), law: hud.querySelector('.ae-chip.law'), film: hud.querySelector('.film') };
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v; let titleT = 0; const title = ([a, b], secs = 1.7) => { el.title.innerHTML = a + (b ? `<small>${b}</small>` : ''); el.title.classList.add('on'); titleT = secs; };
    const snd = (name, vol = 0.8) => ctx.sfx(ctx.hasSound(name) ? name : 'thud', vol, 0.9 + Math.random() * 0.25);

    let T = 0, left = SECS, phase = 'intro', pt = ctx.test ? 1 : 3.4, round = 0, hintT = 0, hint = 0, shake = 0, lastSec = 99, late = false;
    const worth = () => (ROUNDS >= 3 && round === ROUNDS ? 2 : 1);
    const G = { scene, camera, done: false, results: [], headline: '', F, will, props, lawyer, spots: FURN, rooms: ROOMS, get phase() { return phase; }, get left() { return left; }, get round() { return round; }, get rounds() { return ROUNDS; }, get hint() { return hint; } };
    for (const f of F) { ctx.screen(f.seat, { kind: 'stick', hint: 'Move · stand still to search', buttons: [{ label: 'WHACK', sub: 'swing · shove · dodge' }] }); ctx.status(f.seat, { msg: 'Search the house' }); }
    title(['Grampa hid his will', 'somewhere in this house'], pt);

    // a new round: hide the will somewhere new, far from everyone, and send the lawyer to a room far from it
    let hidAt = -1; // where the will was hidden last round (will.spot turns -2 once someone finds it)
    function hide() {
      round++; left = SECS; hintT = 0; hint = 0; ghost.visible = false; late = false; el.film.classList.remove('late'); el.watch.classList.remove('late');
      FURN.forEach((it, i) => { it.done = false; hideMark(i); }); for (const f of F) { f.srch = null; f.srT = 0; f.sign = 0; f.goal = -1; }
      const last = hidAt, score = it => Math.min(...F.map(f => Math.hypot(f.x - it.sx, f.z - it.sz))) + Math.random() * 3;
      const pick = FURN.filter(it => it.i !== last && (last < 0 || it.room !== FURN[last].room)).sort((a, b) => score(b) - score(a)).slice(0, 5);
      will.spot = hidAt = pick[Math.floor(Math.random() * pick.length)].i; will.holder = null; will.fly = 0; will.lock = null; will.g.visible = false;
      const wr = ROOMS[FURN[will.spot].room], far = ROOMS.filter(r => r.i !== wr.i && r.i !== lawyer.room && Math.abs(r.c - wr.c) + Math.abs(r.r - wr.r) >= 2);
      const lr = far.length ? far[Math.floor(Math.random() * far.length)] : ROOMS.find(r => r.i !== wr.i);
      lawyer.room = lr.i; lawyer.x = lr.x + (lr.c === 1 ? 0 : lr.c === 0 ? 0.6 : -0.6); lawyer.z = lr.z + (lr.r ? -0.2 : 0.4); lawyer.g.position.set(lawyer.x, 0, lawyer.z); lawyer.g.rotation.y = 0; ring.position.set(lawyer.x, 0.035, lawyer.z);
      const r = ROUNDS > 1 ? `Round ${round} of ${ROUNDS}${worth() > 1 ? ' · worth double' : ''}` : 'Find the will';
      el.rnd.textContent = r.toUpperCase();
      for (const f of F) ctx.status(f.seat, { msg: `The lawyer waits in the ${lr.name}` });
      return [round === 1 ? 'FIND THE WILL!' : 'It is hidden again', `${r} · the lawyer waits in the ${lr.name}`];
    }
    function drop(f, dx, dz, far) { // the will leaves f's hands and sails off, staying in f's room
      if (will.holder !== f) return; will.holder = null; f.sign = 0; will.fx = f.x; will.fz = f.z; [will.tx, will.tz] = landing(f.x, f.z, dx, dz, far);
      will.fly = 0.5; will.lock = f; will.lockT = 1.1; ctx.status(f.seat, { msg: 'You dropped it!' });
    }
    function ko(a, f) { // a prop to the head: sit down
      if (f.inv > 0 || f.stun > 0) return false; const dx = f.x - a.x, dz = f.z - a.z, m = Math.hypot(dx, dz) || 1;
      const had = will.holder === f; drop(f, dx, dz, 3.0); f.stun = 2.2; f.sw = 0; f.srch = null; f.srT = 0; f.kx = dx / m * 6.5; f.kz = dz / m * 6.5; f.ch.st.squash = 1; ctx.vibrate(f.seat, 250); ctx.status(f.seat, { msg: 'Knocked flat' });
      unarm(f, 2.4);
      pop(f.x, f.ch.height + 0.6, f.z, WORDS[Math.floor(Math.random() * WORDS.length)], had ? 1.25 : 1); shake = Math.max(shake, had ? 0.7 : 0.5);
      if (had || Math.random() < 0.5) title(TITLES.ko(a.seat.name, f.seat.name)); return true;
    }
    function act(f) {
      if (f.cool > 0 || f.sw > 0) return; f.srch = null; f.srT = 0;
      if (will.holder === f) { const m = Math.hypot(f.vx, f.vz); if (m > 0.5) { f.kx = f.vx / m * 9; f.kz = f.vz / m * 9; f.inv = Math.max(f.inv, 0.22); f.cool = 1.4; f.ch.st.squash = 0.6; ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.1, vol: 0.07 }); } return; }
      f.sw = 0.001; f.hit = false; f.cool = f.prop ? 0.62 : 0.75;
    }
    function strike(f) { // the swing or the shove lands now
      const reach = f.prop ? 1.6 : 1.05, fx = Math.sin(f.face), fz = Math.cos(f.face); let any = false;
      for (const o of F) {
        if (o === f || o.stun > 0) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d > reach || (dx * fx + dz * fz) / (d || 1) < 0.35) continue;
        if (f.prop) { if (ko(f, o)) any = true; }
        else if (o.inv <= 0) { any = true; o.kx = dx / (d || 1) * 7.5; o.kz = dz / (d || 1) * 7.5; o.stag = 0.4; o.srch = null; o.srT = 0; ctx.vibrate(o.seat, 60); if (will.holder === o) { drop(o, dx, dz, 1.5); shake = Math.max(shake, 0.3); title(TITLES.shove(f.seat.name, o.seat.name)); } }
      }
      if (!any) { ctx.tone({ type: 'triangle', f0: 240, f1: 120, dur: 0.12, vol: 0.06 }); return; }
      if (f.prop) { const p = f.prop; snd('w-ko'); snd(p.def.sound, 0.6); if (--p.hp <= 0) { f.prop = null; f.ch.hold(null); p.by = null; p.g.visible = false; p.away = 6; pop(f.x + Math.sin(f.face) * 0.8, 1.4, f.z + Math.cos(f.face) * 0.8, 'CRASH!', 1.1); title(TITLES.smash(f.seat.name, p.def.name)); ctx.status(f.seat, { msg: 'It broke' }); } }
      else snd('w-shove', 0.7);
    }
    function take(f) {
      will.holder = f; will.g.visible = true; f.inv = Math.max(f.inv, 0.8); unarm(f, 1.5); snd('w-take', 0.6); ctx.vibrate(f.seat, 120);
      ctx.status(f.seat, { msg: `YOU HAVE THE WILL. TO THE ${ROOMS[lawyer.room].name}!` });
    }
    function searched(f, it) { // f finished rummaging through it
      it.done = true; showMark(it.i); f.srch = null; f.srT = 0; f.goal = -1;
      if (it.i === will.spot) {
        will.spot = -2; take(f); title(TITLES.find(f.seat.name, it.n), 2); pop(it.sx, 1.8, it.sz, 'FOUND IT!', 1.2); shake = Math.max(shake, 0.4); hint = 0; ghost.visible = false; return;
      }
      const loose = !f.prop && Math.random() < 0.4 && props.find(p => !p.by && p.away > 0);
      if (loose) { arm(f, loose); title([`${f.seat.name} found a ${loose.def.name}`, `in the ${it.n}`], 1.4); }
      else { if (Math.random() < 0.45) title([it.junk, `${f.seat.name} searched the ${it.n}`], 1.4); ctx.status(f.seat, { msg: `${it.junk}. Keep looking.` }); }
      pop(it.sx, 1.6, it.sz, 'NOPE', 0.8); ctx.tone({ type: 'square', f0: 300, f1: 200, dur: 0.12, vol: 0.05 });
    }
    function win(f) { // the lawyer signs
      const w = worth(); f.wins += w; f.sign = 0; will.holder = null; will.g.visible = false; snd('w-end', 0.7); shake = 0.5;
      pop(lawyer.x, 2.4, lawyer.z, 'SIGNED!', 1.3); ctx.vibrate(f.seat, 300); for (const o of F) ctx.status(o.seat, { msg: o === f ? 'SIGNED! You win the round' : `${f.seat.name} won the round` });
      between([`${f.seat.name} gets it all`, round < ROUNDS ? 'then the lawyer loses the paperwork' : 'the lawyer stamps it']);
    }
    function between(t) { for (const f of F) { f.sw = 0; f.srch = null; f.srT = 0; } if (round >= ROUNDS) return end(t); phase = 'between'; pt = ctx.test ? 1 : 3; title(t, pt); }

    // bots walk room to room through the doorways
    function nav(f, tx, tz) {
      const ra = roomAt(f.x, f.z), rb = roomAt(tx, tz); if (ra === rb) return [tx, tz];
      const nr = NEXT[ra][rb], d = doorOf(ra, nr), to = ROOMS[nr];
      if (d.ax === 'x') { const s = Math.sign(to.x - d.x); return Math.abs(f.z - d.z) > 0.35 && Math.abs(f.x - d.x) > 0.3 ? [d.x - s * 0.75, d.z] : [d.x + s * 0.9, d.z]; }
      const s = Math.sign(to.z - d.z); return Math.abs(f.x - d.x) > 0.35 && Math.abs(f.z - d.z) > 0.3 ? [d.x, d.z - s * 0.75] : [d.x, d.z + s * 0.9];
    }
    function botCtl(f) {
      const c = { x: 0, y: 0, press: false }; let tx, tz, still = 0;
      if (will.holder === f) { // run it to the lawyer, dodging anyone close
        tx = lawyer.x; tz = lawyer.z; let nd = 99; for (const o of F) if (o !== f && o.stun <= 0) nd = Math.min(nd, Math.hypot(o.x - f.x, o.z - f.z));
        c.press = nd < 1.3 && Math.random() < 0.04; if (Math.hypot(tx - f.x, tz - f.z) < NEAR_LAW - 0.45) return c;
      } else if (will.holder) {
        tx = will.holder.x; tz = will.holder.z;
        if (!f.prop && f.bt > 0.35) { const p = props.find(p => !p.by && p.away <= 0 && roomAt(p.x, p.z) === roomAt(f.x, f.z) && Math.hypot(p.x - f.x, p.z - f.z) < 3.5); if (p) { tx = p.x; tz = p.z; } }
        const d = Math.hypot(will.holder.x - f.x, will.holder.z - f.z); c.press = d < (f.prop ? 1.4 : 0.95) && Math.random() < 0.07;
      } else if (will.spot === -2) { tx = will.fly > 0 ? will.tx : will.x; tz = will.fly > 0 ? will.tz : will.z; }
      else { // hunting: the nearest piece of furniture nobody has searched (the ghost's room once it shows, then the spot)
        const ok = it => !it.done && (hint < 1 || it.room === FURN[will.spot].room) && (hint < 2 || it.i === will.spot);
        if (f.goal < 0 || !ok(FURN[f.goal])) { let best = null, bd = 1e9; for (const it of FURN) if (ok(it)) { const d = Math.hypot(it.sx - f.x, it.sz - f.z) * (roomAt(it.sx, it.sz) === roomAt(f.x, f.z) ? 1 : 1.6) + Math.random() * 3 * f.bt + (hint < 2 && F.some(o => o !== f && o.goal === it.i) ? 4 : 0); if (d < bd) { bd = d; best = it; } } f.goal = best ? best.i : -1; }
        if (f.goal < 0) return c; const it = FURN[f.goal]; tx = it.sx; tz = it.sz; still = 0.75;
      }
      const [wx, wz] = nav(f, tx, tz), dx = wx - f.x, dz = wz - f.z, d = Math.hypot(dx, dz) || 1;
      if (still && d < still) return c; c.x = dx / d; c.y = -dz / d; return c;
    }

    // name chips that would sit on top of each other stack up: the lowest on the screen keeps its place, the others move up out of its way
    const TAGS = [], PLC = []; let tagSz = 0;
    const tagAt = (node, x, y, z) => { v3.set(x, y, z).project(camera); node._px = (v3.x * 0.5 + 0.5) * innerWidth; node._py = (0.5 - v3.y * 0.5) * innerHeight; if (!TAGS.includes(node)) TAGS.push(node); };
    function stackTags(dt) {
      if ((tagSz -= dt) <= 0) { tagSz = 0.5; for (const n of TAGS) n._wh = [n.offsetWidth || 60, n.offsetHeight || 24]; } // sizes read twice a second, not every frame
      PLC.length = 0; const order = TAGS.slice().sort((a, b) => b._py - a._py);
      for (const n of order) {
        const [w, h] = n._wh || [60, 24]; let y = n._py;
        for (let k = 0; k < 8; k++) { const o = PLC.find(q => Math.abs(q.x - n._px) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2); if (!o) break; y = o.y - o.h - 3; }
        PLC.push({ x: n._px, y, w, h });
        n._oy = n._oy == null ? y - n._py : n._oy + (y - n._py - n._oy) * Math.min(1, dt * 16);
        n.style.left = n._px.toFixed(1) + 'px'; n.style.top = (n._py + n._oy).toFixed(1) + 'px';
      }
    }
    const v3 = new THREE.Vector3(), place2D = (node, x, y, z) => { v3.set(x, y, z).project(camera); node.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; node.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'; };
    // The camera looks steeply down into the house and stands as close as it can with the whole family in the picture (and the
    // lawyer once somebody runs for him): the full house while they search all over it, much closer when they fight over the will.
    const shot = framer(camera, { pitch: 1.08, side: 0.93, top: 0.84, bottom: 0.8, out: 3, into: 1.4, pan: 2.4 });
    const whole = () => { shot.clear(); for (const x of [-HX, HX]) { shot.add(x, 1, -HZ); shot.add(x * 0.8, 2.6, -HZ); shot.add(x, 0.3, HZ); } }; let wholeD = 0, wholeA = 0;
    function film(dt) {
      if (wholeA !== camera.aspect) { wholeA = camera.aspect; whole(); wholeD = shot.away(0, 0.15); }
      shot.clear(); let x0 = 99, x1 = -99, z0 = 99, z1 = -99; const see = (x, z) => { shot.add(x - 1, 0, z); shot.add(x + 1, 2.6, z); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; };
      for (const f of F) see(f.x, f.z); if (will.holder || will.spot === -2) see(lawyer.x, lawyer.z);
      const fx = clamp((x0 + x1) / 2, -5, 5), fz = clamp((z0 + z1) / 2 - 0.3, -2.4, 2.4); shake = Math.max(0, shake - dt * 2.2);
      if (phase !== 'play' || shot.away(fx, fz) > wholeD * 0.86) shot.aim(dt, { near: wholeD, far: wholeD, fx: 0, fz: 0.15, shake }); else shot.aim(dt, { near: 11, fx, fz, shake });
    }
    function wallsOut(f) { // (every player against every wall and cupboard, twice a frame: the far ones cost four comparisons)
      for (let i = 0; i < BLOCKS.length; i++) {
        const b = BLOCKS[i], rx = b.hx + RAD, rz = b.hz + RAD, x = f.x, z = f.z; if (x <= b.x - rx || x >= b.x + rx || z <= b.z - rz || z >= b.z + rz) continue;
        const ox = x < b.x ? b.x - rx - x : b.x + rx - x, oz = z < b.z ? b.z - rz - z : b.z + rz - z;
        if ((ox < 0 ? -ox : ox) < (oz < 0 ? -oz : oz)) f.x = x + ox; else f.z = z + oz;
      }
    }
    G.update = dt => {
      T += dt; if ((titleT -= dt) <= 0) el.title.classList.remove('on');
      film(dt);
      for (const P_ of pops) if (P_.t > 0) { P_.t -= dt; const k = 1 - P_.t / 0.75, e = k < 0.18 ? k / 0.18 * 1.15 : 1.15 - Math.min(0.15, (k - 0.18) * 0.6); P_.sp.scale.set(1.9 * e * P_.big, 1.19 * e * P_.big, 1); P_.sp.material.opacity = Math.min(1, P_.t * 4); P_.sp.position.y += dt * 0.5; if (P_.t <= 0) P_.sp.visible = false; }
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'play'; const t = hide(); title(t, 2.4); ctx.banner('FIND IT!', '', 0.9); ctx.sfx('ding'); } }
      else if (phase === 'between') { if ((pt -= dt) <= 0) { phase = 'play'; const t = hide(); title(t, 2.4); ctx.sfx('ding'); } }
      else if (phase === 'play') {
        left -= dt;
        if (will.spot >= 0) { // nobody has found it yet: grampa's ghost helps
          hintT += dt;
          if (hint < 1 && hintT >= HINT1) { hint = 1; const r = ROOMS[FURN[will.spot].room]; ghost.visible = true; title(['Grampa\'s ghost drifts in', `it's somewhere in the ${r.name}`], 2.2); ctx.tone({ type: 'sine', f0: 700, f1: 300, dur: 0.6, vol: 0.06 }); }
          if (hint < 2 && hintT >= HINT2) { hint = 2; title(['Grampa points', `try the ${FURN[will.spot].n}`], 2); }
        }
        if (!late && left <= 15 && round === ROUNDS && SECS > 30) { late = true; el.watch.classList.add('late'); el.film.classList.add('late'); beam.material.opacity = 0.2; pool.material.opacity = 0.34; shake = 0.4; }
        const sec = Math.ceil(left); if (sec !== lastSec && sec <= 10 && sec > 0) { lastSec = sec; ctx.tone({ type: 'square', f0: sec <= 3 ? 1200 : 900, f1: sec <= 3 ? 1200 : 900, dur: 0.05, vol: 0.05 }); el.watch.classList.remove('tick'); void el.watch.offsetWidth; el.watch.classList.add('tick'); }
        if (left <= 0) { const h = will.holder; if (h) { h.wins += worth(); between([`${h.seat.name} ran out the clock`, 'possession is nine tenths of the law']); } else between(['Time!', will.spot >= 0 ? `it was in the ${FURN[will.spot].n}` : 'nobody had it']); will.holder = null; will.spot = -1; will.g.visible = false; }
      } else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const playing = phase === 'play';

      for (const f of F) {
        const st = f.ch.st, c = ctx.ctl(f.seat), bot = f.seat.bot && playing ? botCtl(f) : null; let sx = bot ? bot.x : c.x, sy = bot ? bot.y : c.y; const press = bot ? bot.press : c.pressed(0);
        const sm = Math.hypot(sx, sy); if (sm > 1) { sx /= sm; sy /= sm; }
        f.cool -= dt; f.inv -= dt; f.grabLock -= dt;
        if (f.stun > 0) { f.stun -= dt; st.move = 'sit'; f.vx = f.vz = 0; if (f.stun <= 0) { f.inv = 1.1; ctx.status(f.seat, { msg: f.prop ? f.prop.def.name : 'Up you get' }); } }
        else if (!playing) { st.move = phase === 'over' ? (f.best ? 'cheer' : 'sulk') : 'stand'; f.vx = f.vz = 0; }
        else {
          const has = will.holder === f, sp = f.stag > 0 ? 1.2 : has ? 4.0 : 4.35; f.stag -= dt;
          f.vx += (sx * sp - f.vx) * Math.min(1, dt * 11); f.vz += (-sy * sp - f.vz) * Math.min(1, dt * 11);
          if (Math.hypot(f.vx, f.vz) > 0.4 && f.sw <= 0) { let d = Math.atan2(f.vx, f.vz) - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 14); }
          if (press) act(f);
          // standing still at furniture rummages through it
          if (!has && will.spot !== -2 && f.sw <= 0 && f.stag <= 0 && sm < 0.3 && Math.hypot(f.vx, f.vz) < 0.9) {
            let it = f.srch; if (!it || it.done || Math.hypot(it.sx - f.x, it.sz - f.z) > 1.0) { it = null; let bd = 1.0; for (const o of FURN) if (!o.done) { const d = Math.hypot(o.sx - f.x, o.sz - f.z); if (d < bd) { bd = d; it = o; } } if (it !== f.srch) { f.srT = 0; f.srch = it; if (it) ctx.status(f.seat, { msg: `Searching the ${it.n}…` }); } }
            if (it) { f.srT += dt; f.face = Math.atan2(-it.nx, -it.nz); if (f.srT >= SEARCH) searched(f, it); }
          } else if (f.srch && sm >= 0.3) { f.srch = null; f.srT = 0; }
          if (f.sw > 0) { const dur = f.prop ? 0.42 : 0.26; f.sw += dt; st.move = 'swing'; st.swingT = Math.min(1, f.sw / dur); if (!f.hit && f.sw >= dur * 0.4) { f.hit = true; strike(f); } if (f.sw >= dur) f.sw = 0; }
          else st.move = f.srch ? 'tug' : f.stag > 0 ? 'panic' : Math.hypot(f.vx, f.vz) > 0.5 ? (has ? 'carry' : 'run') : (has ? 'cheer' : 'stand');
          st.rate = 12;
          if (has) {
            const was = Math.floor(f.hold / 5); f.hold += dt; if (Math.floor(f.hold / 5) > was) ctx.tone({ type: 'triangle', f0: 1300, f1: 1700, dur: 0.09, vol: 0.05 });
            if (Math.hypot(lawyer.x - f.x, lawyer.z - f.z) < NEAR_LAW) { if (f.sign === 0) ctx.status(f.seat, { msg: 'STAND STILL. HE IS SIGNING.' }); f.sign += dt; if (f.sign >= SIGN) win(f); }
            else if (f.sign > 0) { f.sign = Math.max(0, f.sign - dt * 2); if (f.sign === 0) ctx.status(f.seat, { msg: `Back to the ${ROOMS[lawyer.room].name}!` }); }
          }
        }
        f.x += (f.vx + f.kx) * dt; f.z += (f.vz + f.kz) * dt; const damp = Math.exp(-dt * 7); f.kx *= damp; f.kz *= damp;
      }
      // everyone is a circle: push apart, keep out of walls and furniture, stay in the house
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = F[i], b = F[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.0001) { const k = (RAD * 2 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
      for (const f of F) {
        wallsOut(f); wallsOut(f);
        f.x = Math.max(-HX + WT + RAD, Math.min(HX - WT - RAD, f.x)); f.z = Math.max(-HZ + WT + RAD, Math.min(HZ - WT - RAD, f.z));
        f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.face; f.ch.root.visible = !(f.inv > 0 && f.stun <= 0 && Math.floor(T * 14) % 2 === 0); f.ch.update(T, dt);
        // pick things up by walking into them
        if (playing && f.stun <= 0 && f.stag <= 0) {
          if (will.spot === -2 && !will.holder && will.fly <= 0 && will.lock !== f && Math.hypot(will.x - f.x, will.z - f.z) < 0.85) { take(f); title([`${f.seat.name} grabs the will!`, 'get them'], 1.3); }
          else if (!f.prop && will.holder !== f && f.grabLock <= 0) { const p = props.find(p => !p.by && p.away <= 0 && Math.hypot(p.x - f.x, p.z - f.z) < 0.8); if (p) { arm(f, p); ctx.tone({ type: 'square', f0: 500, f1: 700, dur: 0.06, vol: 0.05 }); } }
        }
        if (f._has !== (will.holder === f)) { f._has = will.holder === f; f.tag.classList.toggle('has', f._has); }
        const sk = f.srch ? Math.min(1, f.srT / SEARCH) : 0; if (f._sk !== sk) { f._sk = sk; f.tag.style.setProperty('--s', sk.toFixed(3)); f.tag.classList.toggle('srch', sk > 0); }
        tagAt(f.tag, f.x, f.ch.height + 0.25, f.z);
      }
      // the will
      if ((will.lockT -= dt) <= 0) will.lock = null;
      if (will.holder) { const h = will.holder; will.x = h.x; will.z = h.z; will.y = h.ch.height + 0.55; }
      else if (will.fly > 0) { will.fly -= dt; if (will.fly <= 0) { shake = Math.max(shake, 0.18); ctx.tone({ type: 'sine', f0: 160, f1: 60, dur: 0.14, vol: 0.12 }); } const k = 1 - Math.max(0, will.fly) / 0.5; will.x = will.fx + (will.tx - will.fx) * k; will.z = will.fz + (will.tz - will.fz) * k; will.y = 0.5 + Math.sin(k * PI) * 2.2; }
      else if (will.spot >= 0) { const it = FURN[will.spot]; will.x = it.x; will.z = it.z; will.y = 0.5; }
      else will.y = 0.55 + Math.sin(T * 3) * 0.1;
      will.g.position.set(will.x, will.y, will.z); will.g.rotation.y = T * 2.2; will.g.rotation.z = will.fly > 0 ? T * 14 : 0.25;
      const lit = will.spot === -2 || (will.spot >= 0 && hint >= 2); spot.visible = lit && phase === 'play'; if (will.spot >= 0) spot.position.set(FURN[will.spot].sx, 0, FURN[will.spot].sz); else spot.position.set(will.x, 0, will.z);
      if (ghost.visible) { const it = FURN[will.spot] || FURN[0], r = ROOMS[it.room], gx = hint >= 2 ? it.sx + it.nx * 0.6 : r.x + Math.sin(T * 0.8) * 1.6, gz = hint >= 2 ? it.sz + it.nz * 0.6 : r.z + Math.cos(T * 1.1) * 0.9; ghost.position.x += (gx - ghost.position.x) * Math.min(1, dt * 2); ghost.position.z += (gz - ghost.position.z) * Math.min(1, dt * 2); ghost.position.y = Math.sin(T * 2) * 0.15; ghost.rotation.y = Math.atan2(it.x - ghost.position.x, it.z - ghost.position.z); }
      // the lawyer taps his watch; his circle glows when the holder is close
      const hold = will.holder, sk = hold ? Math.min(1, hold.sign / SIGN) : 0; lawyer.g.rotation.y = Math.sin(T * 1.3) * 0.25; lawyer.g.position.y = sk > 0 ? Math.abs(Math.sin(T * 12)) * 0.04 : 0;
      ring.material.opacity = 0.35 + (hold ? 0.25 + Math.sin(T * 8) * 0.15 : 0); ring.scale.setScalar(1 + sk * 0.12);
      el.law.style.setProperty('--s', sk.toFixed(3)); el.law.classList.toggle('srch', sk > 0); tagAt(el.law, lawyer.x, 2.15, lawyer.z); stackTags(dt);
      for (const p of props) {
        if (p.away > 0) { if ((p.away -= dt) <= 0) place(p); continue; }
        if (!p.by) { p.g.position.set(p.x, Math.abs(Math.sin(T * 2 + p.t)) * 0.12, p.z); p.g.rotation.y = T * 1.2 + p.t; }
      }
      // the ledger: rounds won, and a bar of seconds held
      const best = Math.max(20, ...F.map(f => f.hold));
      F.forEach((f, i) => { const r = el.rows[i]; r.children[1].firstChild.style.transform = `scaleX(${(f.hold / best).toFixed(3)})`; const w = String(f.wins); if (r.children[2].textContent !== w) r.children[2].textContent = w; r.classList.toggle('has', will.holder === f); });
      const s = Math.max(0, Math.ceil(left)); el.watch.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    function end(t) {
      phase = 'over'; pt = ctx.test ? 1.2 : 4; left = 0; will.holder = null; will.g.visible = false; spot.visible = false; ghost.visible = false;
      const sc = f => f.wins * 1000 + f.hold, top = Math.max(...F.map(sc)), low = Math.min(...F.map(sc));
      const winners = F.filter(f => sc(f) === top && top > 0), losers = n > 1 && low < top ? F.filter(f => sc(f) === low) : [];
      for (const f of winners) f.best = true;
      title(winners.length ? [`${winners.map(f => f.seat.name).join(' & ')} inherits everything`, t ? t[0] : 'the lawyer walks out'] : ['Nobody got it signed', 'grampa would be proud'], pt);
      G.results = F.map(f => ({ id: f.seat.uid, give: winners.includes(f) ? 2 : 0, take: losers.includes(f) ? (losers.length === 1 ? 2 : 1) : 0, win: winners.includes(f), note: `${f.wins} round${f.wins === 1 ? '' : 's'} · held it ${f.hold < 10 ? f.hold.toFixed(1) : Math.floor(f.hold)} s` }));
      G.headline = winners.length ? `${winners.map(f => f.seat.name).join(' & ')} inherits everything` : 'Nobody got the will signed';
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.best ? 'It is all yours' : 'Cut out of the will', body: `You won ${f.wins} round${f.wins === 1 ? '' : 's'} and held the will for ${Math.floor(f.hold)} seconds.` });
    }
    G.dispose = () => { dead = true; for (const f of F) { f.ch.hold(null); f.ch.dispose(); } for (const p of props) { p.g.removeFromParent(); p.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); marks.dispose(); for (const o of own) o.dispose && o.dispose(); };
    return G;
  },
};
