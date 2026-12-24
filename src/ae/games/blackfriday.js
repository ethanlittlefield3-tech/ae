// ---------- BLACK FRIDAY: the crew works the night shift, and the doors open at midnight ----------
// A tabletop view of the whole superstore. Hundreds of shoppers pour through the three front doors. Most want a piece of the
// staff; the door-crashers want the doorbuster TVs stacked on the pallet in the middle and carry them out to the parking lot.
// Every employee has a silly weapon that fires by itself at the nearest shopper (TV thieves first; the right stick aims it on
// a phone) and gets better with every promotion. Stand on a door's pad to roll its shutter down for a while. The night runs
// in four hours, each with its own trouble. Last until closing with TVs left on the pallet.
// The horde is three instanced meshes steered by flow fields on a 1-unit grid: a handful of draw calls for 300 shoppers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';
import { framer } from '../shot.js';
import { glowTex, pools } from '../dress.js';

const HX = 17, HZ = 10.5, ZMIN = -14.5, CELL = 1, GW = 34, GH = 25, PI = Math.PI, RAD = 0.4, SRAD = 0.3;
const DOORS = [-10, 0, 10], DOOR_W = 1.6, DOOR_NAME = ['LEFT', 'MIDDLE', 'RIGHT'], PAD_Z = -9.2, PAD_R = 1.05, SHUT_T = 15, SHUT_CD = 30;
const PAL = { x: 0, z: -0.6, hx: 1.6, hz: 0.7 }, GRAB = 0.8, OUT_Z = -11.6, CAM_R = 6.5, HYPE_R = 4.5;
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), sph: r => new THREE.SphereGeometry(r, 10, 8), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s) };
// solid things in the store (centre and half sizes). Shelves run up and down the screen, checkouts along the bottom.
const BLOCKS = [
  ...[-13.6, -8.4, 8.4, 13.6].map(x => ({ x, z: -2.3, hx: 0.75, hz: 4.2, k: 'shelf' })),
  { x: -3.4, z: -5.6, hx: 0.9, hz: 0.9, k: 'table' }, { x: 3.4, z: -5.6, hx: 0.9, hz: 0.9, k: 'table' }, { ...PAL, k: 'tvs' },
  { x: -5.6, z: 1.6, hx: 0.55, hz: 0.55, k: 'bin' }, { x: 5.6, z: 1.6, hx: 0.55, hz: 0.55, k: 'bin' },
  ...[-12, -6, 6, 12].map(x => ({ x, z: 6.6, hx: 1.3, hz: 0.5, k: 'till' })),
  { x: 14.6, z: 8.7, hx: 0.9, hz: 0.9, k: 'tree' }, { x: -14.6, z: 8.7, hx: 1.0, hz: 0.8, k: 'turkey' }, { x: -15.7, z: -8.4, hx: 0.55, hz: 1.1, k: 'corral' },
];
// the front wall, in pieces around the doors
const WALL = []; { let a = -HX - 1; for (const d of DOORS) { WALL.push({ x: (a + d - DOOR_W) / 2, z: -10.75, hx: (d - DOOR_W - a) / 2, hz: 0.25, k: 'wall' }); a = d + DOOR_W; } WALL.push({ x: (a + HX + 1) / 2, z: -10.75, hx: (HX + 1 - a) / 2, hz: 0.25, k: 'wall' }); }
const LOW = new Set(['till', 'table', 'tvs', 'bin', 'corral', 'turkey']); // shots fly over these
// who is coming through the doors (loot: the share who go for a TV instead of the staff)
const TYPES = [
  { k: 'coupon', name: 'COUPON HOARDER', hp: 3, sp: 2.9, dps: 9, body: 0x5d8a4a, acc: 0xf4e04d, s: 1, loot: 0.2 },
  { k: 'crasher', name: 'DOOR-CRASHER', hp: 2, sp: 4.4, dps: 7, body: 0xd8352a, acc: 0xffffff, s: 0.95, loot: 0.7 },
  { k: 'streamer', name: 'LIVESTREAMER', hp: 4, sp: 2.2, dps: 5, body: 0xff6fb5, acc: 0x15151a, s: 1, loot: 0 },
  { k: 'manager', name: 'WANTS THE MANAGER', hp: 14, sp: 1.75, dps: 22, body: 0x7d5bbf, acc: 0xf2cf6a, s: 1.4, loot: 0 },
  { k: 'reseller', name: 'RESELLER', hp: 12, sp: 5.1, dps: 4, body: 0x3d4a66, acc: 0x39ff6a, s: 1.05, loot: 1, heavy: true },
];
// the boss: a giant shopper on a mobility scooter. She drives for the TVs, rams the staff and throws coupons.
const BOSS = { k: 'boss', name: 'THE BIG SPENDER', hp: 1, sp: 2.3, dps: 0, body: 0x7d5bbf, acc: 0xf2cf6a, s: 2.4, loot: 0, heavy: true };
const BOSS_R = 1.15, LIFT = 1.9, BOSS_SAY = ['PRICE MATCH!', 'I HAVE A COUPON!', 'IS THIS ON SALE?', 'OUT OF MY WAY!', 'I WAS HERE FIRST!'];
const SKINS = [0xf1c7a5, 0xd9a47c, 0xb07650, 0x7a4b31, 0xffdcc0, 0x5a3a26].map(c => new THREE.Color(c));
const WEAPONS = [
  { k: 'gun', does: 'Shoots price tags fast.', name: 'PRICE-TAG GUN', hud: 'TAG GUN', cd: 0.13, range: 10.5 },
  { k: 'cannon', does: 'Slow, but the T-shirts explode.', name: 'T-SHIRT CANNON', hud: 'T-SHIRTS', cd: 0.72, range: 11.5 },
  { k: 'mop', does: 'Hits everyone close to you. Get in there.', name: 'MOP', hud: 'MOP', cd: 0.34, range: 2.5 },
  { k: 'blower', does: 'Blows shoppers away from you.', name: 'LEAF BLOWER', hud: 'BLOWER', cd: 0.1, range: 5 },
  { k: 'scanner', does: 'A long beam that hits a whole line.', name: 'BARCODE SCANNER', hud: 'SCANNER', cd: 0.55, range: 9 },
  { k: 'rocket', does: 'Slow, but big explosions far away.', name: 'CLEARANCE FIREWORKS', hud: 'FIREWORKS', cd: 0.95, range: 11 },
  { k: 'cart', does: 'Rolls a cart through the crowd.', name: 'CART RETURN', hud: 'CARTS', cd: 0.9, range: 8 },
];
const verb = w => w.k === 'mop' ? 'swings' : w.k === 'blower' ? 'blows' : 'shoots';
const RANKS = [{ name: 'TRAINEE', ko: 0 }, { name: 'CLERK', ko: 20 }, { name: 'SUPERVISOR', ko: 50 }, { name: 'ASSISTANT MANAGER', ko: 100 }];
const UPS = { gun: 'shoots more tags', cannon: 'bigger T-shirt blasts', mop: 'longer reach, hits harder', blower: 'blows harder and farther', scanner: 'shoots faster, hits harder', rocket: 'bigger fireworks', cart: 'carts come faster and hit harder' };
const HOURS = [
  { t: '12 AM', name: 'DOORS OPEN', say: 'stop the shoppers' },
  { t: '1 AM', name: 'TV RUSH', say: 'more of them want your TVs' },
  { t: '2 AM', name: 'GOING LIVE', say: 'streamers speed up the crowd. Stop them first' },
  { t: '3 AM', name: 'THE MANAGER IS REQUESTED', say: 'managers are tough. Shoot them together' },
];
const POWERS = [
  { k: 'drink', name: 'ENERGY DRINK', col: 0x39ff6a, say: 'grab it: shoot twice as fast' },
  { k: 'jack', name: 'PALLET JACK', col: 0xffa126, say: 'grab it: run shoppers over' },
  { k: 'wet', name: 'WET FLOOR SIGN', col: 0xffe14d, say: 'grab it: shoppers slip and fall' },
  { k: 'pa', name: 'PA ANNOUNCEMENT', col: 0x3aa8ff, say: 'grab it: shoppers run the other way' },
];
const STAFF_SPOTS = [[0, 4.2], [-2.2, 4.6], [2.2, 4.6], [-4.4, 3.6], [4.4, 3.6], [-1.1, 2.6], [1.1, 2.6]];
const BREAK_T = 12; // a phone nobody touches for this long goes on break: its weapon rests until a stick moves
const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function weaponProp(k) { // each stands upright, handle at the bottom (the hand turns it forward)
  if (k === 'gun') return Gp(P(G_.box(0.12, 0.3, 0.1), 0xff6a2b, [0, 0.15, 0]), P(G_.box(0.16, 0.12, 0.34), 0xff6a2b, [0, 0.32, 0.08]), P(G_.box(0.1, 0.06, 0.1), 0xf4e04d, [0, 0.42, 0.18]));
  if (k === 'cannon') return Gp(P(G_.cyl(0.13, 0.13, 0.85, 12), 0x3aa8ff, [0, 0.5, 0]), P(G_.cyl(0.16, 0.16, 0.1, 12), 0x15151a, [0, 0.93, 0]), P(G_.box(0.1, 0.2, 0.1), 0x15151a, [0, 0.12, 0]));
  if (k === 'mop') return Gp(P(G_.cyl(0.03, 0.03, 1.3, 8), 0xc9a26a, [0, 0.65, 0]), P(G_.box(0.4, 0.08, 0.12), 0x2a8fd6, [0, 1.3, 0]), ...[-0.15, -0.05, 0.05, 0.15].map(x => P(G_.box(0.06, 0.26, 0.06), 0xeeeeee, [x, 1.44, 0])));
  if (k === 'scanner') return Gp(P(G_.box(0.12, 0.3, 0.12), 0x2b2b2b, [0, 0.15, 0]), P(G_.box(0.22, 0.34, 0.16), 0x2b2b2b, [0, 0.42, 0.04]), P(G_.box(0.18, 0.03, 0.1), 0xff2a2a, [0, 0.6, 0.04]), P(G_.box(0.05, 0.08, 0.05), 0xffd23a, [0, 0.27, 0.09]));
  if (k === 'rocket') return Gp(P(G_.box(0.1, 0.22, 0.1), 0x15151a, [0, 0.11, 0]), P(G_.cyl(0.12, 0.12, 0.85, 10), 0x2a8f4a, [0, 0.55, 0]), P(G_.cyl(0.13, 0.13, 0.09, 10), 0xffd23a, [0, 0.75, 0]), P(G_.cone(0.1, 0.2, 8), 0xff3b30, [0, 1.07, 0]));
  if (k === 'cart') return Gp(P(G_.cyl(0.03, 0.03, 0.9, 6), 0xbfc5cc, [0, 0.45, 0]), P(G_.box(0.42, 0.28, 0.34), 0xd9dde2, [0, 1.02, 0.04]), P(G_.box(0.48, 0.06, 0.06), 0xd8352a, [0, 0.86, -0.15]));
  return Gp(P(G_.box(0.28, 0.3, 0.24), 0xe8c21f, [0, 0.2, 0]), P(G_.cyl(0.07, 0.1, 0.8, 10), 0x2b2b2b, [0, 0.75, 0]), P(G_.sph(0.06), 0x15151a, [0, 1.15, 0]));
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export default {
  id: 'blackfriday', title: 'BLACK FRIDAY', color: '#FFD23A', phoneBg: '#1A0E0C', music: 'blackfriday', musicVol: 0.38,
  tagline: 'The doors open at midnight. Hold the store.',
  tags: ['Horde defence', 'Everyone together', 'Until closing'],
  story: 'The doors open at midnight. Hundreds of shoppers want your TVs. Hold the store together.',
  how: ['Walk around. Your weapon shoots by itself at whoever is closest.', 'Shoppers steal TVs and run for the doors. Stop them. No TVs left, game over.', 'Stand on a yellow pad to shut that door for a while.', 'Grab crates for power-ups. Stand by a friend who is down to get them up.'],
  phone: 'Left stick: walk\nRight stick: aim (or let it aim by itself)',
  drinks: 'You go down: drink 1. Every 8 TVs lost: everyone drinks 1. The best worker hands out drinks.',
  wins: 'Stop the most shoppers. Last until closing for a bonus.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = Math.max(10, ctx.opt('close', 240)), L = ctx.quality.L(), rich = !ctx.test;
    // (a slow machine draws fewer shoppers)
    const CAP0 = Math.max(20, ctx.opt('cap', 300)), capAt = q => ctx.test || q !== 'low' ? CAP0 : Math.min(CAP0, 200); let CAP = capAt(ctx.quality.level), CLOSE = L0; const HORDE = ctx.opt('horde', 1), STOCK = Math.max(1, ctx.opt('stock', 24)), HOUR = L0 / 4, BOSS_AT = ctx.opt('bfboss', L0 * 0.68), LOOT = Math.min(1, 0.2 + n * 0.12); // fewer thieves for a small crew
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d14); scene.fog = new THREE.Fog(0x0b0d14, 40, 70);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 90); camera.position.set(0, 27.5, 15.2); camera.lookAt(0, 0, 0.2);
    scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x4a4438, 1.35));
    const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-6, 22, 9); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 14, bottom: -14, near: 2, far: 50 }); sun.shadow.bias = -0.0006; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }, inst = [];
    const instM = (geo, mat, max, o = {}) => { const m = new THREE.InstancedMesh(geo, mat, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = !!o.sh; if (o.color) m.setColorAt(0, new THREE.Color()); scene.add(m); inst.push(m); return m; };
    const flush = (m, c) => { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };

    // ----- the store -----
    const PROD = [0xff6a2b, 0xffd23a, 0x57d26b, 0x3aa8ff, 0xb07cff, 0xff6fb5, 0xeeeeee, 0xd8352a];
    {
      const FZ0 = -10.5, FW = HX * 2, FD = 21.5, U = 48; // (U: pixels per unit)
      const tx = keep(canvasTex(FW * U, FD * U, (x, w, h) => {
        const X = v => (v + HX) * U, Z = v => (v - FZ0) * U, box = (cx, cz, hx, hz, c) => { x.fillStyle = c; x.fillRect(X(cx - hx), Z(cz - hz), hx * 2 * U, hz * 2 * U); };
        for (let i = 0; i < FW; i++) for (let j = 0; j < FD; j++) { x.fillStyle = (i + j) % 2 ? '#a9b1b3' : '#b7bfc0'; x.fillRect(i * U, j * U, U, U); }
        x.fillStyle = '#939c9f'; for (let i = 0; i <= FW; i++) x.fillRect(i * U - 1, 0, 2, h); for (let j = 0; j <= FD; j++) x.fillRect(0, j * U - 1, w, 2);
        for (const a of [-11, 11]) { box(a, -2.3, 1.5, 4.6, '#3f6f9a'); box(a, -2.3, 1.38, 4.48, '#4f86b8'); } // the blue aisles between the shelves
        box(0, -0.4, 4.1, 2.7, '#8d1d1d'); box(0, -0.4, 3.95, 2.55, '#c2392d'); box(0, -0.4, 3.75, 2.35, '#a92a22'); // the doorbuster carpet
        x.save(); x.fillStyle = '#ffd23a'; x.textAlign = 'center'; x.font = `800 ${U * 0.72}px Oxanium, system-ui, sans-serif`; x.fillText('DOORBUSTERS', X(0), Z(1.7)); x.restore();
        for (const d of DOORS) { box(d, -9.6, 1.75, 0.95, '#23262b'); x.fillStyle = '#ffd23a'; for (let k = 0; k < 3; k++) { const z = -7.9 + k * 0.62; x.beginPath(); x.moveTo(X(d - 0.42), Z(z)); x.lineTo(X(d), Z(z + 0.4)); x.lineTo(X(d + 0.42), Z(z)); x.lineTo(X(d + 0.42), Z(z + 0.2)); x.lineTo(X(d), Z(z + 0.6)); x.lineTo(X(d - 0.42), Z(z + 0.2)); x.fill(); } } // the mats, and the way in
        for (const t of [-12, -6, 6, 12]) box(t, 5.45, 1.3, 0.06, '#ffd23a');
        x.globalCompositeOperation = 'multiply'; // shade: along the walls, and round whatever stands on the floor
        const edge = (x0, z0, x1, z1, gx, gz) => { const g = x.createLinearGradient(X(gx ? x0 : 0), Z(gx ? 0 : z0), X(gx ? x1 : 0), Z(gx ? 0 : z1)); g.addColorStop(0, '#5d6672'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.fillRect(Math.min(X(x0), X(x1)), Math.min(Z(z0), Z(z1)), Math.abs(X(x1) - X(x0)), Math.abs(Z(z1) - Z(z0))); };
        edge(-HX, FZ0, HX, -8.2, 0, 1); edge(-HX, FZ0, -14.8, 11, 1, 0); edge(HX, FZ0, 14.8, 11, 1, 0); edge(-HX, 11, HX, 8.4, 0, 1);
        x.shadowColor = '#3b4350'; x.shadowBlur = U * 0.55; for (const b of BLOCKS) { x.fillStyle = '#6b7480'; x.fillRect(X(b.x - b.hx), Z(b.z - b.hz), b.hx * 2 * U, b.hz * 2 * U); } x.shadowBlur = 0;
        x.globalCompositeOperation = 'soft-light'; // the ceiling lamps on the polished floor
        for (const a of [-11, -5.4, 0, 5.4, 11]) for (const z of [-6.6, 0.4, 7]) { x.save(); x.translate(X(a), Z(z)); x.scale(1, 0.62); const g = x.createRadialGradient(0, 0, 0, 0, 0, 3.3 * U); g.addColorStop(0, 'rgba(255,250,232,.85)'); g.addColorStop(1, 'rgba(255,250,232,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 3.3 * U, 0, 7); x.fill(); x.restore(); }
      }));
      tx.anisotropy = 4;
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(FW, FD)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }))); floor.rotation.x = -PI / 2; floor.position.z = FZ0 + FD / 2; floor.receiveShadow = true; scene.add(floor);
      const glow = keep(glowTex(keep, { falloff: 1.6 })); // the lot by night: lamps, headlights, and the store's light spilling out of its doors
      scene.add(pools(keep, [[-5, -14.4, 5.2, 3.6, 0xffdc9a, 0.55], [5, -14.4, 5.2, 3.6, 0xffdc9a, 0.55], [-15, -13.4, 4, 3, 0x7fa8ff, 0.3], [15, -13.4, 4, 3, 0x7fa8ff, 0.3], ...DOORS.map(d => [d, -12.2, 2.7, 1.7, 0xfff3d0, 0.5]), ...[-14.5, -7.2, 7.4, 15.2].map((a, k) => [a, [-18.4, -19.2, -18.8, -19.3][k] - 3, 1.5, 2.2, 0xfff0c0, 0.5])], { tex: glow, y: 0.012 }));
      const lot = new THREE.Mesh(keep(new THREE.PlaneGeometry(HX * 2 + 12, 12)), keep(new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.95 }))); lot.rotation.x = -PI / 2; lot.position.set(0, -0.01, -16.5); lot.receiveShadow = true; scene.add(lot);
      const st = new THREE.Group();
      for (const b of WALL) st.add(P(G_.box(b.hx * 2, 2.2, 0.5), 0x8d1d1d, [b.x, 1.1, b.z]), P(G_.box(b.hx * 2, 0.3, 0.55), 0xffd23a, [b.x, 2.1, b.z]));
      for (const d of DOORS) {
        st.add(P(G_.box(0.12, 2.3, 0.6), 0xbfc5cc, [d - DOOR_W, 1.15, -10.75]), P(G_.box(0.12, 2.3, 0.6), 0xbfc5cc, [d + DOOR_W, 1.15, -10.75]), P(G_.box(DOOR_W * 2 + 0.2, 0.25, 0.6), 0xbfc5cc, [d, 2.3, -10.75]));
        st.add(P(G_.box(DOOR_W * 2 + 0.3, 0.3, 0.5), 0x50565e, [d, 2.55, -10.75])); // the shutter's roll box
        // the queue lanes outside
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const x = d + s * 1.45, z = -11.75 - k * 0.8; st.add(P(G_.cyl(0.05, 0.08, 0.9, 6), 0xbfc5cc, [x, 0.45, z]), P(G_.sph(0.07), 0xbfc5cc, [x, 0.92, z])); if (k) st.add(P(G_.box(0.03, 0.07, 0.8), 0xd8352a, [x, 0.82, z + 0.4])); }
      }
      st.add(P(G_.box(0.4, 1.4, HZ * 2 + 0.6), 0x6e1717, [-HX - 0.2, 0.7, 0.2]), P(G_.box(0.4, 1.4, HZ * 2 + 0.6), 0x6e1717, [HX + 0.2, 0.7, 0.2]), P(G_.box(HX * 2 + 0.8, 1.0, 0.4), 0x6e1717, [0, 0.5, HZ + 0.6]));
      // the parking lot: lines, lamp posts and a few cars
      for (let i = -8; i <= 8; i++) st.add(P(G_.box(0.1, 0.02, 3), 0xe6e6e6, [i * 2.2, 0.01, -19]));
      for (const x of [-5, 5]) st.add(P(G_.cyl(0.08, 0.11, 4.4, 8), 0x50565e, [x, 2.2, -14.6]), P(G_.box(0.95, 0.16, 0.36), 0x2b2b2b, [x, 4.42, -14.6]), P(G_.box(0.8, 0.04, 0.28), 0xfff3c4, [x, 4.33, -14.6]));
      for (const [x, z, c] of [[-14.5, -18.4, 0x3aa8ff], [-7.2, -19.2, 0xeeeeee], [7.4, -18.8, 0x57d26b], [15.2, -19.3, 0xd8352a]]) st.add(P(G_.box(1.7, 0.55, 3.4), c, [x, 0.45, z]), P(G_.box(1.45, 0.5, 1.7), c, [x, 0.95, z + 0.2]), P(G_.box(1.38, 0.38, 0.04), 0x9fd6ff, [x, 0.98, z - 0.66]));
      for (const b of BLOCKS) {
        if (b.k === 'shelf') {
          st.add(P(G_.box(b.hx * 2, 1.5, b.hz * 2), 0x3b4a5a, [b.x, 0.75, b.z]), P(G_.box(b.hx * 2 + 0.1, 0.12, b.hz * 2 + 0.1), 0x2a3440, [b.x, 1.52, b.z]));
          for (let z = -b.hz + 0.55, k = 0; z < b.hz - 0.4; z += 0.62, k++) for (const s of [-1, 1]) st.add(P(G_.box(0.42, 0.34 + (k % 3) * 0.1, 0.5), PROD[(k * 3 + (s > 0 ? 1 : 0) + Math.abs(b.x | 0)) % PROD.length], [b.x + s * 0.34, 1.7 + (k % 3) * 0.05, b.z + z]));
          for (const e of [-1, 1]) { // endcap displays
            const z = b.z + e * (b.hz - 0.2); st.add(P(G_.box(b.hx * 2 + 0.08, 1.25, 0.38), e < 0 ? 0xd8352a : 0xffd23a, [b.x, 0.63, z]));
            for (let q = 0; q < 3; q++) st.add(P(G_.box(0.4, 0.3, 0.3), PROD[(q + (b.x > 0 ? 4 : 0) + (e > 0 ? 2 : 0)) % PROD.length], [b.x + (q - 1) * 0.44, 1.42, z]));
          }
          st.add(P(G_.box(1.1, 0.5, 0.06), 0xd8352a, [b.x, 2.25, b.z - b.hz]), P(G_.box(0.9, 0.12, 0.07), 0xffd23a, [b.x, 2.25, b.z - b.hz]));
        } else if (b.k === 'table') {
          st.add(P(G_.cyl(b.hx, b.hx, 0.8, 16), 0xd8352a, [b.x, 0.4, b.z]));
          for (let i = 0; i < 7; i++) st.add(P(G_.box(0.4, 0.3, 0.4), PROD[i], [b.x + Math.cos(i) * 0.5, 0.95 + (i % 2) * 0.3, b.z + Math.sin(i) * 0.5]));
        } else if (b.k === 'tvs') { // the doorbuster pallet; its TVs are instanced below
          st.add(P(G_.box(b.hx * 2, 0.2, b.hz * 2), 0xa0763f, [b.x, 0.1, b.z]), P(G_.box(b.hx * 2 + 0.1, 0.06, 0.14), 0x7d5a2c, [b.x, 0.05, b.z - b.hz]), P(G_.box(b.hx * 2 + 0.1, 0.06, 0.14), 0x7d5a2c, [b.x, 0.05, b.z + b.hz]));
          st.add(P(G_.cyl(0.05, 0.05, 2.7, 6), 0xbfc5cc, [b.x, 1.35, b.z]));
          for (const s of [-1, 1]) for (const e of [-1, 1]) st.add(P(G_.cyl(0.04, 0.04, 0.7, 6), 0xffd23a, [b.x + s * (b.hx + 0.25), 0.35, b.z + e * (b.hz + 0.15)]));
          for (const s of [-1, 1]) st.add(P(G_.box(0.03, 0.06, b.hz * 2 + 0.3), 0xd8352a, [b.x + s * (b.hx + 0.25), 0.62, b.z]));
        } else if (b.k === 'bin') { // a clearance bin
          st.add(P(G_.box(1.1, 0.7, 1.1), 0xd8352a, [b.x, 0.35, b.z]), P(G_.box(0.95, 0.06, 0.95), 0x8d1d1d, [b.x, 0.71, b.z]));
          for (let q = 0; q < 9; q++) st.add(P(G_.box(0.26, 0.18, 0.22), PROD[(q * 5 + (b.x > 0 ? 1 : 0)) % PROD.length], [b.x + ((q % 3) - 1) * 0.3, 0.8 + (q % 2) * 0.06, b.z + (((q / 3) | 0) - 1) * 0.3], { r: [0, q * 0.7, 0.2] }));
          st.add(P(G_.cyl(0.03, 0.03, 0.9, 6), 0xbfc5cc, [b.x + 0.45, 1.1, b.z - 0.45]), P(G_.box(0.75, 0.36, 0.05), 0xffd23a, [b.x + 0.45, 1.66, b.z - 0.45]), P(G_.box(0.6, 0.1, 0.06), 0xd8352a, [b.x + 0.45, 1.66, b.z - 0.45]));
        } else if (b.k === 'till') {
          st.add(P(G_.box(b.hx * 2, 0.9, b.hz * 2), 0x50565e, [b.x, 0.45, b.z]), P(G_.box(b.hx * 2 - 0.3, 0.04, 0.5), 0x15151a, [b.x - 0.1, 0.92, b.z]), P(G_.box(0.4, 0.3, 0.35), 0x222428, [b.x + b.hx - 0.3, 1.05, b.z]), P(G_.cyl(0.03, 0.03, 1.4, 6), 0xbfc5cc, [b.x + b.hx - 0.1, 1.6, b.z - 0.3]), P(G_.box(0.4, 0.3, 0.05), 0xffd23a, [b.x + b.hx - 0.1, 2.3, b.z - 0.3]));
          st.add(P(G_.box(0.5, 0.35, 0.35), PROD[(b.x | 0) & 7], [b.x - b.hx + 0.4, 1.08, b.z]));
        } else if (b.k === 'tree') { // the Christmas tree, up a month early
          st.add(P(G_.cyl(0.12, 0.12, 0.4, 8), 0x6b4423, [b.x, 0.2, b.z]));
          for (let q = 0; q < 4; q++) st.add(P(G_.cone(0.95 - q * 0.2, 0.9, 10), 0x1f6b3a, [b.x, 0.75 + q * 0.55, b.z]));
          st.add(P(G_.sph(0.17), 0xffd23a, [b.x, 2.95, b.z]));
          for (let q = 0; q < 12; q++) { const a = q * 2.4, h = 0.55 + (q % 4) * 0.52, r = 0.86 - (q % 4) * 0.19; st.add(P(G_.sph(0.08), PROD[q % PROD.length], [b.x + Math.cos(a) * r, h, b.z + Math.sin(a) * r])); }
          for (let q = 0; q < 3; q++) st.add(P(G_.box(0.36, 0.3, 0.36), PROD[q * 2 + 1], [b.x - 0.6 + q * 0.5, 0.15, b.z - 0.7]), P(G_.box(0.38, 0.05, 0.06), 0xffffff, [b.x - 0.6 + q * 0.5, 0.31, b.z - 0.7]));
        } else if (b.k === 'turkey') { // the giant inflatable turkey
          st.add(P(G_.sph(0.75), 0x8a5a2b, [b.x, 0.8, b.z], { s: [1, 0.95, 0.85] }), P(G_.sph(0.32), 0x8a5a2b, [b.x + 0.62, 1.55, b.z]), P(G_.cone(0.1, 0.26, 6), 0xffa126, [b.x + 0.98, 1.53, b.z], { r: [0, 0, -PI / 2] }), P(G_.sph(0.09), 0xd8352a, [b.x + 0.86, 1.36, b.z]));
          for (const e of [-1, 1]) st.add(P(G_.sph(0.05), 0x15151a, [b.x + 0.84, 1.66, b.z + e * 0.14]), P(G_.box(0.08, 0.35, 0.08), 0xffa126, [b.x + 0.1, 0.12, b.z + e * 0.3]));
          for (let q = 0; q < 7; q++) { const a = (q - 3) * 0.34; st.add(P(G_.box(0.1, 1.05, 0.3), [0xd8352a, 0xffa126, 0xffd23a][q % 3], [b.x - 0.55, 0.95 + Math.cos(a) * 0.6, b.z + Math.sin(a) * 0.6], { r: [a, 0, 0] })); }
        } else if (b.k === 'corral') { // the cart corral
          for (const s of [-1, 1]) st.add(P(G_.box(0.05, 0.9, b.hz * 2), 0xbfc5cc, [b.x + s * b.hx, 0.45, b.z]));
          st.add(P(G_.box(1.1, 0.36, 0.05), 0x3aa8ff, [b.x, 1.25, b.z - b.hz]), P(G_.cyl(0.03, 0.03, 0.5, 6), 0xbfc5cc, [b.x, 0.95, b.z - b.hz]));
          for (let q = 0; q < 4; q++) st.add(P(G_.box(0.8, 0.45, 0.8), 0xd9dde2, [b.x, 0.62, b.z - 0.7 + q * 0.45]), P(G_.box(0.84, 0.06, 0.06), 0xd8352a, [b.x, 0.97, b.z - 1.08 + q * 0.45]));
        }
      }
      // the employees-only door behind the registers
      st.add(P(G_.box(2.4, 0.03, 1.2), 0xffd23a, [0, 0.015, 9.2]), P(G_.box(2, 0.035, 0.8), 0x15151a, [0, 0.02, 9.2]));
      scene.add(bake(st, [], { shadows: true }));
      const sign = (text, w, h, x, y, z, rx) => { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ map: keep(banner(text)), transparent: true }))); m.position.set(x, y, z); m.rotation.x = rx; scene.add(m); };
      { const G4 = [[-14.6, 'TOYS'], [-5, '70% OFF'], [5, 'TONIGHT ONLY'], [14.6, 'NO REFUNDS']]; // posters on the front wall, one mesh
        const pt = keep(canvasTex(512, 256, x => { G4.forEach(([, t], k) => { const ox = (k % 2) * 256, oy = (k >> 1) * 128, c = ['#3aa8ff', '#ffd23a', '#ff6a2b', '#57d26b'][k]; x.fillStyle = '#0e1512'; x.fillRect(ox, oy, 256, 128); x.fillStyle = c; x.fillRect(ox + 6, oy + 6, 244, 116); x.fillStyle = '#0e1512'; x.textAlign = 'center'; x.font = '800 52px Oxanium, system-ui, sans-serif'; x.fillText(t, ox + 128, oy + 82, 226); }); }));
        const g = mergeGeometries(G4.map(([a], k) => { const q = new THREE.PlaneGeometry(2.7, 1.25), uv = q.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) + k % 2) / 2, (uv.getY(i) + 1 - (k >> 1)) / 2); return q.rotateX(-0.12).translate(a, 1.15, -10.38); }));
        scene.add(new THREE.Mesh(keep(g), keep(new THREE.MeshBasicMaterial({ map: pt })))); }
      sign('BLACK FRIDAY · DOORBUSTERS', 6, 1.3, 0, 3.2, -10.9, -0.4);
      sign('4K TV · $49', 2.3, 0.55, PAL.x, 3.0, PAL.z, -0.55);
    }
    function banner(text) { return canvasTex(512, 112, x => { x.fillStyle = '#d8352a'; x.fillRect(0, 0, 512, 112); x.fillStyle = '#ffd23a'; x.fillRect(6, 6, 500, 100); x.fillStyle = '#d8352a'; x.fillRect(12, 12, 488, 88); x.font = '800 50px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ffd23a'; x.fillText(text, 256, 74, 480); }); }

    // ----- the doorbuster TVs: up to 24 boxes on the pallet, and the ones being carried out -----
    const tvTex = keep(canvasTex(128, 64, (x) => { x.fillStyle = '#b98a52'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#9c7040'; x.fillRect(0, 0, 128, 5); x.fillRect(0, 59, 128, 5); x.fillStyle = '#15151a'; x.fillRect(10, 11, 74, 42); const g = x.createLinearGradient(12, 13, 82, 51); g.addColorStop(0, '#3aa8ff'); g.addColorStop(1, '#b07cff'); x.fillStyle = g; x.fillRect(13, 14, 68, 36); x.fillStyle = '#ffffff'; x.font = '800 20px Oxanium, system-ui, sans-serif'; x.fillText('4K', 90, 32); x.fillStyle = '#d8352a'; x.fillRect(88, 38, 34, 14); x.fillStyle = '#ffd23a'; x.font = '800 11px system-ui, sans-serif'; x.fillText('$49', 92, 49); }));
    const tvG = keep(new THREE.BoxGeometry(0.98, 0.46, 0.6)), tvMat = keep(new THREE.MeshLambertMaterial({ map: tvTex }));
    const stockM = instM(tvG, tvMat, 24, { sh: L.sh }), carryM = instM(tvG, tvMat, 76);
    const thiefM = instM(keep(new THREE.ConeGeometry(0.34, 0.6, 4).rotateX(PI)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a1a })), 64);
    const dum = new THREE.Object3D(), accD = new THREE.Object3D(), col = new THREE.Color();
    for (let k = 0; k < 24; k++) { const l = (k / 6) | 0, r = ((k % 6) / 3) | 0, i = k % 3; dum.position.set(PAL.x + (i - 1) * 1.03, 0.43 + l * 0.47, PAL.z + (r ? 0.32 : -0.32)); dum.rotation.set(0, ((k * 7) % 5 - 2) * 0.03, 0); dum.scale.setScalar(1); dum.updateMatrix(); stockM.setMatrixAt(k, dum.matrix); }
    let stock = STOCK, stolen = 0, carried = 0, shownStock = -1, grabbed = 0, saved = 0;
    const FLY = [], flyBack = (x, y, z) => { if (FLY.length < 12) FLY.push({ x, y, z, t: 0 }); }; // a saved TV sails back to the pallet (the count has it at once)
    const showStock = () => { const c = Math.max(0, Math.min(24, Math.ceil(stock * 24 / Math.max(24, STOCK))) - FLY.length); if (c !== shownStock) { shownStock = c; flush(stockM, c); } };
    showStock();

    // ----- the walkable grid and the flow fields: toward the staff, toward the TVs, and out to the parking lot -----
    const solids = [...BLOCKS, ...WALL];
    const solid = new Uint8Array(GW * GH), dist = new Int16Array(GW * GH), distTV = new Int16Array(GW * GH), distEX = new Int16Array(GW * GH), Q = new Int32Array(GW * GH);
    const cx = x => Math.max(0, Math.min(GW - 1, Math.floor((x + HX) / CELL))), cz = z => Math.max(0, Math.min(GH - 1, Math.floor((z - ZMIN) / CELL)));
    function bfs(fd, seeds) { // breadth-first from every seed cell
      fd.fill(32000); let h = 0, t = 0;
      for (const k of seeds) if (!solid[k] && fd[k] !== 0) { fd[k] = 0; Q[t++] = k; }
      while (h < t) { const k = Q[h++], i = k % GW, j = (k / GW) | 0, d = fd[k] + 1; for (let e = 0; e < 4; e++) { const a = i + (e === 0 ? 1 : e === 1 ? -1 : 0), b = j + (e === 2 ? 1 : e === 3 ? -1 : 0); if (a < 0 || b < 0 || a >= GW || b >= GH) continue; const q = b * GW + a; if (solid[q] || fd[q] <= d) continue; fd[q] = d; Q[t++] = q; } }
    }
    const tvSeeds = [], exSeeds = [];
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = -HX + i + 0.5, z = ZMIN + j + 0.5; if (Math.abs(x - PAL.x) < PAL.hx + 1.3 && Math.abs(z - PAL.z) < PAL.hz + 1.3) tvSeeds.push(j * GW + i); if (z < OUT_Z) exSeeds.push(j * GW + i); }
    function grid() {
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = -HX + i + 0.5, z = ZMIN + j + 0.5; solid[j * GW + i] = solids.some(b => Math.abs(x - b.x) < b.hx + 0.35 && Math.abs(z - b.z) < b.hz + 0.35) ? 1 : 0; }
      bfs(distTV, tvSeeds); bfs(distEX, exSeeds);
    }
    grid();
    function flow(targets) { bfs(dist, targets.map(([x, z]) => cz(z) * GW + cx(x))); }
    const hop = [0, 0];
    function stepTo(fd, s) { // the next cell downhill in a flow field, or null when there is no way from here
      const i = cx(s.x), j = cz(s.z), here = fd[j * GW + i], pinned = solid[j * GW + i]; let bd = here, bx = 0, bz = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; if (di && dj && (solid[j * GW + a] || solid[b * GW + i])) continue;
        const q = fd[b * GW + a] + (di && dj ? 0.4 : 0); if (q >= bd) continue;
        if (pinned && inBlock((s.x + (-HX + a + 0.5)) / 2, (s.z + (ZMIN + b + 0.5)) / 2)) continue; // pressed into a wall: never step through it
        bd = q; bx = di; bz = dj;
      }
      if (bd >= 32000) return null; hop[0] = (-HX + i + bx + 0.5) - s.x; hop[1] = (ZMIN + j + bz + 0.5) - s.z; return hop;
    }
    const inBlock = (x, z) => solids.some(o => Math.abs(x - o.x) < o.hx && Math.abs(z - o.z) < o.hz);
    const nearDoor = x => DOORS.reduce((a, d) => Math.abs(d - x) < Math.abs(a - x) ? d : a, DOORS[0]);

    // ----- the horde: three instanced meshes -----
    const MAXS = CAP0 + 20, S = [], free = [];
    const tint = (g, c) => { const nv = g.attributes.position.count, a = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; }, vMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const bodyG = mergeGeometries([tint(new THREE.CapsuleGeometry(0.27, 0.3, 2, 8).translate(0, 0.74, 0), [1, 1, 1]), tint(new THREE.CylinderGeometry(0.285, 0.31, 0.12, 8).translate(0, 0.5, 0), [0.62, 0.62, 0.62]),
      ...[-0.13, 0.13].flatMap(x => [tint(G_.box(0.17, 0.42, 0.19).translate(x, 0.27, 0), [0.16, 0.17, 0.24]), tint(G_.box(0.19, 0.1, 0.3).translate(x, 0.05, 0.05), [0.05, 0.05, 0.05])]),
      ...[-1, 1].map(e => tint(G_.box(0.13, 0.13, 0.44).rotateX(-0.35).translate(e * 0.31, 0.86, 0.2), [0.82, 0.82, 0.82]))]);
    const headG = mergeGeometries([tint(new THREE.SphereGeometry(0.21, 10, 7).translate(0, 1.27, 0), [1, 1, 1]), tint(new THREE.SphereGeometry(0.235, 10, 4, 0, PI * 2, 0, 1.45).rotateX(-0.45).translate(0, 1.29, -0.02), [0.2, 0.13, 0.1])]);
    const bodyM = instM(keep(bodyG), vMat, MAXS, { sh: L.sh, color: true });
    const headM = instM(keep(headG), vMat, MAXS, { sh: L.sh, color: true });
    const accM = instM(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshLambertMaterial()), MAXS, { sh: L.sh, color: true });
    for (let i = 0; i < MAXS; i++) { S.push({ on: false, i, t: TYPES[0], hp: 0.5, x: 0.5, z: 0.5, vx: 0.5, vz: 0.5, kx: 0.5, kz: 0.5, face: 0.5, slip: 0.5, fall: 0.5, wet: false, ph: 0.5, sk: SKINS[0], goal: '', tv: false, grab: 0.5, hold: false, film: false, hit: 0, boss: false }); free.push(MAXS - 1 - i); }
    const ACC = { coupon: [[0.5, 0.06, 0.3], [0.32, 0.75, 0.15]], crasher: [[0.44, 0.1, 0.44], [0, 1.36, 0]], streamer: [[0.12, 0.22, 0.04], [0.12, 1.45, 0.34]], manager: [[0.14, 0.3, 0.36], [0.42, 0.5, 0.12]], reseller: [[0.44, 0.42, 0.24], [0, 0.85, -0.3]] };
    let thieves = 0, live = 0, T = 0, hour = 0, shownIn = -1;
    function spawn(type, door, goal) {
      if (!free.length || (live >= CAP && type !== BOSS)) return null; const s = S[free.pop()], d = DOORS[door ?? (Math.random() * 3) | 0];
      const loot = goal ? goal === 'loot' : stock > 0 && thieves < 4 + n && Math.random() < (type.k === 'reseller' ? 1 : (type.k === 'crasher' && hour === 1 ? 0.85 : type.loot) * LOOT);
      Object.assign(s, { on: true, t: type, hp: type.hp * (1 + T / 400), x: d + (Math.random() - 0.5) * 2.4, z: -13.6 + Math.random() * 1.2, vx: 0, vz: 0, kx: 0, kz: 0, face: 0, slip: 0, fall: 0, wet: false, ph: Math.random() * 6, sk: SKINS[(Math.random() * SKINS.length) | 0], goal: loot ? 'loot' : 'staff', tv: false, grab: 0, hold: false, film: false, hit: 0, boss: false }); live++; if (loot) thieves++;
      return s;
    }
    function kill(s, by) {
      if (s.fall) return; if (s.boss) { bossDown(s, by); return; } s.fall = 0.001; s.hp = 0; burst(s.x, 1, s.z, s.t.k === 'manager' ? 12 : 4);
      if (s.tv) { s.tv = false; stock++; saved++; flyBack(s.x, 1.6, s.z); showStock(); el.stock.classList.remove('hit'); void el.stock.offsetWidth; el.stock.classList.add('save'); if (titleT < 0.6) title('TV SAVED', by ? `${by.seat.name} got it back` : 'it is back in the store', 1.1); ctx.tone({ type: 'triangle', f0: 520, f1: 1040, dur: 0.14, vol: 0.06 }); }
      if (by) { by.ko++; if (s.t.k === 'manager') { by.ko += 2; if (titleT <= 0) title(`${by.seat.name} handled the manager`, 'that counts for three', 1.2); } }
      if (Math.random() < 0.35) ctx.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.05, vol: 0.035 });
    }
    function hurt(s, dmg, by, kx = 0, kz = 0) { if (!s.on || s.fall) return; const dd = dmg * (by && by.boost > 0 && by.w.k === 'blower' ? 2 : 1); s.hp -= dd; if (s.boss) { if (by) by.bd += dd; s.hitT = 0.12; if (s.hp <= 0) return void kill(s, by);
      if (s.tvs && s.hp < s.next3) { s.next3 = s.hp - s.max * 0.2; s.tvs--; stock++; saved++; flyBack(s.x, 1.6, s.z); showStock(); el.stock.classList.remove('hit'); void el.stock.offsetWidth; el.stock.classList.add('save'); if (titleT < 0.6) title('SHE DROPPED A TV', 'keep hitting her', 1.2); if (s.mode === 'leave') bossMode(s, 'roam'); } // (a fifth of her health shakes a TV out of the basket, and she turns round for it)
      return; } const k = s.t.heavy ? 0.2 : 1; s.kx += kx * k; s.kz += kz * k; if (s.hp <= 0) kill(s, by); }

    // spatial hash for the horde
    const hit = new Float32Array(n), cams = []; // (who is being grabbed, who is filming: used again every frame)
    const HEAD = new Int32Array(GW * GH), NEXT = new Int32Array(MAXS);
    let boss = null, bossCalled = false, bossOut = 0; // bossOut: 1 = beaten, -1 = got away
    function hash() { HEAD.fill(-1); for (const s of S) if (s.on && !s.fall && !s.boss) { const k = cz(s.z) * GW + cx(s.x); NEXT[s.i] = HEAD[k]; HEAD[k] = s.i; } }
    function near(x, z, r, fn) { const i0 = cx(x - r), i1 = cx(x + r), j0 = cz(z - r), j1 = cz(z + r); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let q = HEAD[j * GW + i]; q >= 0; q = NEXT[q]) fn(S[q]); if (boss && boss.on && !boss.fall && Math.abs(boss.x - x) < r + BOSS_R && Math.abs(boss.z - z) < r + BOSS_R) fn(boss); } // she is too big for one cell: every search checks her on its own

    // (these two run for every shopper in every frame: no callbacks, nothing made)
    const SHV = new Float64Array(2);
    function shove(s) { // how far the shoppers around push this one
      let px = 0, pz = 0; const i0 = cx(s.x - 0.7), i1 = cx(s.x + 0.7), j0 = cz(s.z - 0.7), j1 = cz(s.z + 0.7);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let q = HEAD[j * GW + i]; q >= 0; q = NEXT[q]) { const o = S[q]; if (o === s) continue; const dx = s.x - o.x, dz = s.z - o.z, d2 = dx * dx + dz * dz; if (d2 < 0.36 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.6 - d) / d; px += dx * k; pz += dz * k; } }
      if (boss && boss.on && !boss.fall) { const dx = s.x - boss.x, dz = s.z - boss.z, d2 = dx * dx + dz * dz; if (d2 < 0.36 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.6 - d) / d; px += dx * k; pz += dz * k; } }
      SHV[0] = px; SHV[1] = pz;
    }
    function inPuddle(x, z) { for (let i = 0; i < puddles.length; i++) { const p = puddles[i], dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < 7.84) return true; } return false; }

    // ----- effects: blast rings, livestream rings -----
    const fxM = instM(keep(new THREE.RingGeometry(0.72, 1, 32).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), 16, { color: true });
    const FX = []; const ring = (x, z, r, c) => { if (FX.length >= 16) FX.shift(); FX.push({ x, z, r, c: new THREE.Color(c), t: 0 }); };
    const camG = (() => { // a stream's circle: a soft pink floor inside a thin rim
      const g = mergeGeometries([new THREE.CircleGeometry(0.97, 40), new THREE.RingGeometry(0.97, 1, 40)].map((q, k) => { const nv = q.attributes.position.count, c = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) c.set([1, 1, 1, k ? 0.8 : 0.13], i * 4); q.setAttribute('color', new THREE.BufferAttribute(c, 4)); return q; })); return g.rotateX(-PI / 2); })();
    const camM = instM(keep(camG), keep(new THREE.MeshBasicMaterial({ color: 0xff3d9e, vertexColors: true, transparent: true, depthWrite: false })), 32);
    function blast(x, z, r, dmg, by, c) { near(x, z, r + 0.2, s => { if (s.z < OUT_Z + 0.3) return; const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz); if (d < r) hurt(s, dmg, by, dx / (d || 1) * 4.5, dz / (d || 1) * 4.5); }); ring(x, z, r, c); ctx.noise && ctx.noise({ dur: 0.12, vol: 0.05, f: 900 }); }

    const NB = rich ? 220 : 60, bits = []; for (let i = 0; i < NB; i++) bits.push({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, c: 0 });
    const bitM = instM(keep(new THREE.PlaneGeometry(0.17, 0.26)), keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, forceSinglePass: true })), NB, { color: true }), BITC = [0xffffff, 0xffd23a, 0x9be37a, 0xff6a2b, 0x3aa8ff].map(c => new THREE.Color(c)); let bitN = 0;
    function burst(x, y, z, k, v = 3) { while (k-- > 0) { const b = bits[bitN++ % NB], a = Math.random() * 6.3, q = v * (0.4 + Math.random() * 0.8); b.t = 0.7 + Math.random() * 0.4; b.x = x; b.y = y; b.z = z; b.vx = Math.sin(a) * q; b.vz = Math.cos(a) * q; b.vy = 3 + Math.random() * 3; b.a = a; b.c = (Math.random() * 5) | 0; } }
    function bitsStep(dt) { let k = 0; for (const b of bits) { if (b.t <= 0) continue; b.t -= dt; b.vy -= 11 * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; b.a += dt * 9; dum.position.set(b.x, b.y, b.z); dum.rotation.set(b.a, b.a * 0.7, 0); dum.scale.setScalar(Math.min(1, b.t * 4)); dum.updateMatrix(); bitM.setMatrixAt(k, dum.matrix); bitM.setColorAt(k++, BITC[b.c]); } flush(bitM, k); }

    // ----- shots: price tags, T-shirts, fireworks and runaway carts -----
    const MAXB = 200, B = [];
    const tagM = instM(keep(new THREE.BoxGeometry(0.2, 0.05, 0.3)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23a })), MAXB);
    const shirtM = instM(keep(new THREE.BoxGeometry(0.55, 0.08, 0.5)), keep(new THREE.MeshLambertMaterial()), 40, { color: true });
    const shoot = (f, k, dx, dz) => { if (B.length >= MAXB) return; const sp = k === 'tag' ? 24 : 15, a = Math.atan2(dx, dz) + (Math.random() - 0.5) * (k === 'tag' ? 0.12 : 0.05); B.push({ k, f, x: f.x + Math.sin(a) * 0.5, z: f.z + Math.cos(a) * 0.5, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, life: f.w.range / sp, a, c: new THREE.Color().setHSL(Math.random(), 0.8, 0.5) }); };
    const R = [], rocketM = instM(keep(new THREE.ConeGeometry(0.13, 0.55, 8).rotateX(PI / 2)), keep(new THREE.MeshBasicMaterial()), 24, { color: true });
    const cartBake = bake(Gp(P(G_.box(0.7, 0.42, 0.95), 0xd9dde2, [0, 0.62, 0]), P(G_.box(0.6, 0.05, 0.85), 0x9aa0a8, [0, 0.3, 0]), P(G_.box(0.76, 0.07, 0.07), 0xd8352a, [0, 0.95, -0.55]), ...[-0.25, 0.25].flatMap(x => [-0.35, 0.35].map(z => P(G_.cyl(0.08, 0.08, 0.06, 8), 0x15151a, [x, 0.08, z], { r: [0, 0, PI / 2] })))), [], { shadows: false });
    const CT = [], cartM = instM(keep(cartBake.children[0].geometry), SKIN, 16);
    const tallAt = (x, z) => solids.some(o => !LOW.has(o.k) && Math.abs(x - o.x) < o.hx && Math.abs(z - o.z) < o.hz);

    // ----- the crew -----
    const deal = WEAPONS.map((w, i) => i); for (let i = deal.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [deal[i], deal[j]] = [deal[j], deal[i]]; } // (not by seat: the captain had the price-tag gun every single night)
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); ch.root.scale.setScalar(1.55); scene.add(ch.root); const w = WEAPONS[deal[i % deal.length]];
      const prop = bake(weaponProp(w.k), [], { shadows: false }); prop.rotation.set(PI / 2, 0, 0); ch.hold(prop);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.4 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const help = ctx.nameTag('HELP!', '#FF3B30', { scale: 1.4 }); help.position.y = ch.height + 1.0; help.visible = false; ch.root.add(help);
      const rest = seat.bot ? null : ctx.nameTag('ON BREAK', '#C9D2CC', { scale: 1.3 }); if (rest) { rest.position.y = ch.height + 0.8; rest.visible = false; ch.root.add(rest); }
      const [x, z] = STAFF_SPOTS[i % STAFF_SPOTS.length];
      return { seat, ch, w, prop, tag, help, x, z, vx: 0, vz: 0, face: PI, hp: 100, hurtT: 9, down: false, rev: 0, downs: 0, ko: 0, bd: 0, rank: 0, cd: Math.random() * 0.3, boost: 0, jack: 0, inv: 0, sw: 0, aimT: 0, bt: Math.random(), task: null, beamT: 0, idle: 0, tg: null, scan: 0, say: 0, rest, ui: {} };
    });
    const puckG = (() => { const part = (g, c, a) => { const nv = g.attributes.position.count, cl = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) cl.set([c, c, c, a], i * 4); g.setAttribute('color', new THREE.BufferAttribute(cl, 4)); return g.index ? g.toNonIndexed() : g; };
      const tip = new THREE.BufferGeometry(); tip.setAttribute('position', new THREE.Float32BufferAttribute([-0.3, 0, 0.92, 0.3, 0, 0.92, 0, 0, 1.45], 3)); tip.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); tip.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
      return mergeGeometries([part(new THREE.CircleGeometry(0.66, 28).rotateX(-PI / 2), 1, 0.35), part(new THREE.RingGeometry(0.66, 0.82, 28).rotateX(-PI / 2), 1, 1), part(new THREE.RingGeometry(0.82, 0.9, 28).rotateX(-PI / 2), 0.03, 0.8), part(tip, 1, 1)]); })();
    const puckM = instM(keep(puckG), keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })), Math.max(1, n), { color: true }); F.forEach((f, i) => puckM.setColorAt(i, col.set(ctx.color(f.seat))));
    // the leaf blowers' gust, the scanners' beam and the pallet jacks
    const gustG = keep(mergeGeometries(Array.from({ length: 11 }, (_, k) => { const a = (k - 5) * 0.095, q = new THREE.PlaneGeometry(0.055, 0.9 + (k * 7 % 4) * 0.5).rotateX(-PI / 2).translate(0, 0.75 + (k % 3) * 0.25, 1.9 + (k * 5 % 6) * 0.38); return q.rotateY(a); }))), gustMat = keep(new THREE.MeshBasicMaterial({ color: 0xe9f6ff, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }));
    const beamG = keep(new THREE.BoxGeometry(0.12, 0.05, 1).translate(0, 0.95, 0.5)), beamMat = keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    const jackG = () => bake(Gp(P(G_.box(0.9, 0.12, 1.3), 0xffa126, [0, 0.12, 0.3]), P(G_.box(0.12, 0.9, 0.12), 0x2b2b2b, [0, 0.6, -0.4]), P(G_.box(0.6, 0.08, 0.08), 0x2b2b2b, [0, 1.05, -0.45])), [], { shadows: false });
    for (const f of F) {
      if (f.w.k === 'blower') { f.gust = new THREE.Mesh(gustG, gustMat); f.gust.visible = false; f.ch.root.add(f.gust); }
      if (f.w.k === 'scanner') { f.beam = new THREE.Mesh(beamG, beamMat); f.beam.visible = false; f.ch.root.add(f.beam); }
      f.jackM = jackG(); f.jackM.visible = false; f.ch.root.add(f.jackM);
    }
    const rangeOf = f => f.w.k === 'blower' ? 5 + f.rank * 0.7 : f.w.k === 'mop' ? 2.5 + f.rank * 0.3 : f.w.range;
    const cdOf = f => f.w.k === 'scanner' ? 0.55 - f.rank * 0.08 : f.w.k === 'cart' ? 0.9 - f.rank * 0.15 : f.w.cd;

    // ----- the shutters: stand on a door's pad for a second and its shutter rolls down for a while -----
    const SH = DOORS.map((d, i) => ({ i, x: d, hold: 0, t: 0, cd: 0, h: 0, crowd: 0, blk: { x: d, z: -10.75, hx: DOOR_W, hz: 0.25, k: 'shut' } }));
    const shutTex = keep(canvasTex(64, 128, (x) => { x.fillStyle = '#7d858e'; x.fillRect(0, 0, 64, 128); for (let y = 0; y < 116; y += 8) { x.fillStyle = '#5a6068'; x.fillRect(0, y + 6, 64, 2); x.fillStyle = '#a5adb6'; x.fillRect(0, y, 64, 1); } for (let i = -2; i < 10; i++) { x.fillStyle = i % 2 ? '#15151a' : '#ffd23a'; x.beginPath(); x.moveTo(i * 8, 128); x.lineTo(i * 8 + 8, 116); x.lineTo(i * 8 + 16, 116); x.lineTo(i * 8 + 8, 128); x.fill(); } }));
    const shutM = instM(keep(new THREE.BoxGeometry(DOOR_W * 2, 2.15, 0.14).translate(0, -1.075, 0)), keep(new THREE.MeshLambertMaterial({ map: shutTex })), 3, { sh: L.sh });
    const padM = instM(keep(new THREE.BoxGeometry(1.8, 0.04, 1.15)), keep(new THREE.MeshBasicMaterial()), 3, { color: true });
    const padTxt = keep(canvasTex(256, 80, (x) => { x.font = '800 44px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#15151a'; x.fillText('SHUTTER', 128, 56, 240); }));
    const padTM = instM(keep(new THREE.PlaneGeometry(1.6, 0.5).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: padTxt, transparent: true, depthWrite: false })), 3);
    for (const sh of SH) { dum.position.set(sh.x, 0.065, PAD_Z); dum.rotation.set(0, 0, 0); dum.scale.setScalar(1); dum.updateMatrix(); padTM.setMatrixAt(sh.i, dum.matrix); }
    flush(padTM, 3);
    const PADC = { ready: new THREE.Color(0xffd23a), hot: new THREE.Color(0xff3b30), cool: new THREE.Color(0x5a6068) };
    function shutter(sh, down) {
      if (down) { sh.t = SHUT_T; sh.hold = 0; solids.push(sh.blk); title(`${DOOR_NAME[sh.i]} SHUTTER DOWN`, `for ${SHUT_T} seconds`, 1.4); ctx.tone({ type: 'sawtooth', f0: 180, f1: 70, dur: 0.5, vol: 0.06 }); }
      else { sh.t = 0; sh.cd = SHUT_CD; solids.splice(solids.indexOf(sh.blk), 1); ctx.tone({ type: 'sawtooth', f0: 70, f1: 160, dur: 0.4, vol: 0.05 }); }
      for (const f of F) if (f.task === sh) f.task = null;
      grid(); tallNow(); flowT = 0;
    }
    // glass doors that slide open at midnight
    const glassM = instM(keep(new THREE.BoxGeometry(DOOR_W, 2.05, 0.05)), keep(new THREE.MeshStandardMaterial({ color: 0xaee4ff, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.3, depthWrite: false })), 6);
    let slide = -1; const glass = k => { if (k === slide) return; slide = k; let q = 0; for (const d of DOORS) for (const s of [-1, 1]) { dum.position.set(d + s * (DOOR_W / 2 + k * DOOR_W * 0.95), 1.05, -10.75); dum.rotation.set(0, 0, 0); dum.scale.setScalar(1); dum.updateMatrix(); glassM.setMatrixAt(q++, dum.matrix); } flush(glassM, 6); };
    glass(0);

    // ----- crates and puddles -----
    const crateG = keep(new THREE.BoxGeometry(0.8, 0.8, 0.8)), crates = [], puddles = [];
    function spawnCrate(kind, x, z) {
      if (crates.length >= 2) return null; const p = kind ? POWERS.find(p => p.k === kind) : POWERS[(Math.random() * POWERS.length) | 0];
      const bad = (x, z, gap) => solid[cz(z) * GW + cx(x)] || Math.abs(x) > HX - 1.5 || z < -8 || z > 5.4 || crates.some(k => Math.hypot(k.x - x, k.z - z) < 3.5) || F.some(f => Math.hypot(f.x - x, f.z - z) < gap);
      if (x == null) for (let k = 0; k < 40; k++) { x = (Math.random() - 0.5) * (HX * 2 - 4); z = -6 + Math.random() * 11; if (!bad(x, z, 2)) break; }
      else if (!kind) for (let k = 0, x0 = x, z0 = z; k < 40 && bad(x, z, 0); k++) { x = x0 + (Math.random() - 0.5) * (3 + k * 0.3); z = z0 + (Math.random() - 0.5) * (3 + k * 0.3); } // (dropped by the boss, who may have gone down against a shelf)
      const m = new THREE.Mesh(crateG, keep(new THREE.MeshStandardMaterial({ color: p.col, emissive: p.col, emissiveIntensity: 0.45, roughness: 0.4 }))); m.castShadow = L.sh; m.position.set(x, 0.5, z); scene.add(m);
      const t = ctx.nameTag(p.name, '#' + p.col.toString(16).padStart(6, '0'), { scale: 1.6 }); t.position.y = 0.9; m.add(t);
      const c = { p, x, z, m }; crates.push(c); title(`${p.name} on the floor`, p.say, 1.6); return c;
    }
    const puddleG = keep(new THREE.CircleGeometry(2.8, 28).rotateX(-PI / 2)), signG = () => bake(Gp(P(G_.box(0.5, 0.75, 0.05), 0xffe14d, [0, 0.38, 0.14], { r: [-0.25, 0, 0] }), P(G_.box(0.5, 0.75, 0.05), 0xffe14d, [0, 0.38, -0.14], { r: [0.25, 0, 0] }), P(G_.box(0.3, 0.1, 0.06), 0x15151a, [0, 0.5, 0.17], { r: [-0.25, 0, 0] })), [], { shadows: false });
    function puddle(x, z) { const m = new THREE.Mesh(puddleG, keep(new THREE.MeshBasicMaterial({ color: 0x7fd3ff, transparent: true, opacity: 0.35, depthWrite: false }))); m.position.set(x, 0.02, z); const s = signG(); s.position.set(x, 0, z); scene.add(m, s); puddles.push({ x, z, m, s, t: 12 }); if (puddles.length > 2) dropPuddle(puddles[0]); }
    function dropPuddle(p) { p.m.removeFromParent(); p.s.removeFromParent(); p.s.traverse(o => o.isMesh && o.geometry.dispose()); puddles.splice(puddles.indexOf(p), 1); }
    let paT = 0, paX = 0;
    function power(f, c) {
      const k = c.p.k; ctx.vibrate(f.seat, 120); ctx.sfx('ding', 0.5, 1.3);
      if (k === 'drink') { f.boost = 10; title(`${f.seat.name} chugged an energy drink`, 'shoots twice as fast'); }
      else if (k === 'jack') { f.jack = 7; title(`${f.seat.name} found a pallet jack`, 'runs shoppers over'); }
      else if (k === 'wet') { puddle(f.x, f.z - 1.5); title(`${f.seat.name} mopped the floor`, 'shoppers slip on it'); }
      else { paT = 7; const mx = F.reduce((a, g) => a + g.x, 0) / n; paX = mx > 0 ? -14 : 14; title('ATTENTION SHOPPERS', 'free TVs in aisle 9', 2.4); el.pa.classList.add('on'); }
      note(f, k === 'jack' ? 'PALLET JACK! Run them over' : c.p.name, k === 'drink' ? 10 : k === 'jack' ? 7 : 3);
    }

    // ----- THE BIG SPENDER: late in the night a giant shopper rolls in on a mobility scooter. She drives for the TVs, loads
    // three into her basket and heads for the doors; every few seconds she honks and rams, throws coupons, or calls her
    // friends. Ram her into a shelf and she's dizzy. Beat her and the whole crew gets back up. -----
    const bossRoot = new THREE.Group(); bossRoot.visible = false; scene.add(bossRoot);
    bossRoot.add(bake(Gp(
      P(G_.box(1.5, 0.32, 2.5), 0xd8352a, [0, 0.42, 0]), P(G_.box(1.3, 0.08, 1.4), 0x2b2b33, [0, 0.62, 0.35]),
      P(G_.box(1.15, 0.5, 0.95), 0x2b2b33, [0, 0.9, -0.55]), P(G_.box(1.15, 1.0, 0.22), 0x2b2b33, [0, 1.45, -1.05]),
      P(G_.cyl(0.07, 0.07, 1.25, 8), 0x9aa0a8, [0, 1.15, 1.0], { r: [0.35, 0, 0] }), P(G_.box(1.0, 0.08, 0.08), 0x15151a, [0, 1.74, 1.2]),
      P(G_.box(1.25, 0.6, 0.75), 0xb9bec7, [0, 0.98, 1.6]), P(G_.box(1.1, 0.5, 0.62), 0x6b7280, [0, 1.02, 1.6]),
      ...[-0.72, 0.72].flatMap(x => [-0.85, 0.85].map(z => P(G_.cyl(0.27, 0.27, 0.2, 12), 0x15151a, [x, 0.27, z], { r: [0, 0, PI / 2] }))),
      P(G_.sph(0.14), 0xffd23a, [0, 0.62, 1.27]), P(G_.cyl(0.025, 0.025, 2.4, 6), 0x9aa0a8, [-0.62, 2.1, -1.18]),
      P(G_.cyl(0.9, 1.1, 1.5, 14), 0x7d5bbf, [0, 1.85, -0.45]), P(G_.sph(0.78), 0x7d5bbf, [0, 2.55, -0.45], { s: [1, 0.72, 0.95] }),
      P(G_.sph(0.58), 0xf1c7a5, [0, 3.28, -0.35]), P(G_.box(0.82, 0.17, 0.12), 0x15151a, [0, 3.34, 0.17]), P(G_.box(0.3, 0.06, 0.06), 0xd8352a, [0, 3.04, 0.2]),
      ...[-0.32, 0, 0.32].map(x => P(G_.cyl(0.11, 0.11, 0.32, 8), 0xff6fb5, [x, 3.78, -0.42], { r: [0, 0, PI / 2] })),
      P(G_.cyl(0.19, 0.16, 1.15, 8), 0x7d5bbf, [-0.6, 2.05, 0.45], { r: [1.05, 0, 0.18] }), P(G_.cyl(0.19, 0.16, 1.15, 8), 0x7d5bbf, [0.6, 2.05, 0.45], { r: [1.05, 0, -0.18] }),
      P(G_.box(0.45, 0.38, 0.3), 0xf2cf6a, [0.95, 1.55, -0.1])), [], { shadows: L.sh }));
    { const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.5, 0.56)), keep(new THREE.MeshBasicMaterial({ map: keep(canvasTex(256, 96, x => { x.fillStyle = '#FF6A2B'; x.fillRect(0, 0, 256, 96); x.font = '800 40px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText('PRICE MATCH!', 128, 62, 240); })), side: THREE.DoubleSide, forceSinglePass: true })));
      fl.position.set(0.15, 3.05, -1.18); bossRoot.add(fl); bossRoot.userData.flag = fl; }
    const bossTVs = [0, 1, 2].map(i => { const m = new THREE.Mesh(tvG, tvMat); m.scale.setScalar(0.72); m.position.set((i - 1) * 0.36, 1.45 + (i % 2) * 0.12, 1.6); m.rotation.y = (i - 1) * 0.4; m.visible = false; bossRoot.add(m); return m; });
    const dizzy = ctx.nameTag('DIZZY!', '#FFD23A', { scale: 2.3 }); dizzy.position.y = 4.5; dizzy.visible = false; bossRoot.add(dizzy);
    const yell = ctx.nameTag('', '#FFFFFF', { scale: 2.6 }); yell.position.y = 4.6; yell.visible = false; bossRoot.add(yell); let yellTxt = '';
    const sayIt = (txt, secs = 1.4) => { if (txt !== yellTxt) { yellTxt = txt; const c = yell.material.map.image, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.font = '800 38px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = '#0E1512'; x.strokeText(txt, 128, 45, 240); x.fillStyle = '#FFD23A'; x.fillText(txt, 128, 45, 240); yell.material.map.needsUpdate = true; } yell.visible = true; boss.sayT = secs; };
    const lane = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.4, depthWrite: false })));
    lane.position.y = 0.05; lane.visible = false; scene.add(lane);
    const CP = [], cpM = instM(keep(new THREE.BoxGeometry(0.42, 0.05, 0.26)), keep(new THREE.MeshBasicMaterial({ color: 0x9be37a })), 24);
    function callBoss() {
      if (bossCalled || phase !== 'play') return boss; const s = spawn(BOSS, 1, 'staff'); if (!s) return null; bossCalled = true; boss = s;
      const hp = Math.round((90 + 100 * n) * ctx.opt('bfbosshp', 1)); // the whole crew's weapons fire at her: she has to last about half a minute
      Object.assign(s, { boss: true, hp, max: hp, x: 0, z: -13.4, face: 0, mode: 'enter', mt: 0, tvs: 0, act: 4.5, next: 0, next3: 0, stun: 0, dx: 0, dz: 1, sayT: 0, hitT: 0, rode: 0 });
      bossRoot.visible = true; el.boss.classList.add('on'); el.bossBar.style.transform = 'scaleX(1)';
      title('BOSS WAVE: THE BIG SPENDER', 'shoot her together, stay off the red lane', 2.6, 1); ctx.sfx('ding', 0.8, 0.5); ctx.tone({ type: 'square', f0: 330, f1: 300, dur: 0.6, vol: 0.08 });
      for (let i = 0; i < (10 + n * 3) * HORDE; i++) spawn(TYPES[i % 4 === 0 ? 1 : 0]); // her entourage
      return s;
    }
    function bossDown(s, by) {
      s.fall = 0.001; s.hp = 0; bossOut = 1; el.bossBar.style.transform = 'scaleX(0)'; el.bossTv.textContent = 'DOWN AND OUT'; lane.visible = false; dizzy.visible = false; yell.visible = false; CP.length = 0;
      if (s.tvs) { stock += s.tvs; saved += s.tvs; s.tvs = 0; showStock(); }
      burst(s.x, 2.4, s.z, 70, 7); if (by) by.ko += 10; ring(s.x, s.z, 3.2, 0xff6a2b); ring(s.x, s.z, 2.2, 0xffd23a); ctx.noise && ctx.noise({ dur: 0.5, vol: 0.12, f: 400 }); snd('bf-boom', 0.8);
      for (const f of F) { f.hp = 100; if (f.down) { f.down = false; f.rev = 0; f.help.visible = false; f.inv = 2; } ctx.vibrate(f.seat, 200); }
      title('THE BIG SPENDER IS DOWN', 'everyone is back on their feet', 2.6, 1); spawnCrate(null, s.x + 1.6, s.z); spawnCrate(null, s.x - 1.6, s.z);
      setTimeout(() => el.boss.classList.remove('on'), 2200);
    }
    const bossMode = (s, m) => { s.mode = m; s.mt = 0; };
    function bossStep(s, dt) {
      s.kx = s.kz = 0; s.hitT -= dt; if ((s.sayT -= dt) <= 0) yell.visible = false;
      if (s.fall) { // over she goes, scooter and all
        s.fall += dt; const k = Math.min(1, s.fall / 0.5); bossRoot.position.set(s.x, -Math.max(0, s.fall - 2.2) * 1.4, s.z); bossRoot.rotation.set(0, s.face, k * 1.5, 'YXZ');
        if (s.fall > 3.3) { s.on = false; free.push(s.i); live--; bossRoot.visible = false; } return;
      }
      const play = phase === 'play'; s.mt += dt; let tx = 0, tz = 0, sp = 0; const hurtMul = s.hp < s.max * 0.5 ? 1.3 : 1;
      dizzy.visible = s.stun > 0; lane.visible = s.mode === 'honk';
      if (!play) { }
      else if (s.stun > 0) { s.stun -= dt; }
      else if (s.mode === 'enter') { tx = -s.x; tz = 1; sp = 3.2; const mid = SH[1]; if (mid.t > 0 && s.z > -12.4) { shutter(mid, false); title('SHE RAMMED THE SHUTTER', 'it rolls back up'); } if (s.z > -8.2) bossMode(s, 'roam'); }
      else if (s.mode === 'honk') { // the warning: horn, and a red lane on the floor where she will go
        lane.position.set(s.x, 0.05, s.z); lane.rotation.y = Math.atan2(s.dx, s.dz); lane.scale.set(BOSS_R * 2, 1, 11); lane.material.opacity = 0.3 + 0.3 * Math.abs(Math.sin(s.mt * 14));
        if (s.mt >= 1.0) { bossMode(s, 'charge'); snd('bf-boom', 0.3); }
      } else if (s.mode === 'charge') {
        s.x += s.dx * 10.5 * dt; s.z += s.dz * 10.5 * dt; s.face = Math.atan2(s.dx, s.dz);
        for (const f of F) { if (f.down || f.inv > 0) continue; const ex = f.x - s.x, ez = f.z - s.z, d = Math.hypot(ex, ez); if (d < BOSS_R + RAD) { f.hp -= 32 * hurtMul; f.hurtT = 0; f.inv = 0.9; const side = Math.sign(ex * s.dz - ez * s.dx) || 1; f.x += s.dz * side * 1.4; f.z -= s.dx * side * 1.4; ctx.vibrate(f.seat, 220); if (titleT < 0.4) title(`${f.seat.name} got run over`, 'by a mobility scooter', 1.2); } }
        near(s.x, s.z, BOSS_R + 0.5, o => { if (o !== s && !o.fall && !o.hold && Math.hypot(o.x - s.x, o.z - s.z) < BOSS_R + 0.3) kill(o, null); });
        const hit = solids.some(b => Math.abs(s.x - b.x) < b.hx + BOSS_R * 0.8 && Math.abs(s.z - b.z) < b.hz + BOSS_R * 0.8) || Math.abs(s.x) > HX - 1 || s.z > HZ - 1 || s.z < -10.2;
        if (hit) { s.x -= s.dx * 0.5; s.z -= s.dz * 0.5; s.stun = 2.4; bossMode(s, 'roam'); ring(s.x + s.dx * 1.2, s.z + s.dz * 1.2, 1.6, 0xffffff); ctx.noise && ctx.noise({ dur: 0.25, vol: 0.1, f: 300 }); title('CRASH!', 'she is dizzy: hit her now', 1.3); }
        else if (s.mt > 1.3) bossMode(s, 'roam');
      } else if (s.mode === 'coupons') {
        if (s.mt >= 0.6 && !s.threw) { s.threw = true; for (let i = 0; i < 14 && CP.length < 24; i++) { const a = i / 14 * PI * 2 + s.mt; CP.push({ x: s.x, z: s.z, vx: Math.sin(a) * 7, vz: Math.cos(a) * 7, a, life: 1.7 }); } ctx.tone({ type: 'square', f0: 900, f1: 500, dur: 0.2, vol: 0.06 }); }
        if (s.mt >= 1.0) { s.threw = false; bossMode(s, 'roam'); }
      } else { // roam, load, leave
        if (s.mode === 'roam') {
          if (stock > 0 && s.tvs < 3) { if (Math.abs(s.x - PAL.x) < PAL.hx + 1.6 && Math.abs(s.z - PAL.z) < PAL.hz + 1.6) bossMode(s, 'load'); else { const h = stepTo(distTV, s); if (h) { tx = h[0]; tz = h[1]; } else { tx = PAL.x - s.x; tz = PAL.z - s.z; } } }
          else if (s.tvs > 0) bossMode(s, 'leave');
          else { const h = stepTo(dist, s); if (h) { tx = h[0]; tz = h[1]; } }
          sp = BOSS.sp * hurtMul;
        } else if (s.mode === 'load') {
          if (s.mt >= LIFT) { s.mt = 0; if (stock > 0 && s.tvs < 3) { stock--; s.tvs++; s.next3 = s.hp - s.max * 0.2; grabbed++; showStock(); el.stock.classList.remove('save'); void el.stock.offsetWidth; el.stock.classList.add('hit'); sayIt(s.tvs === 1 ? 'MINE!' : s.tvs === 2 ? 'AND THIS ONE!' : 'I NEED A BIGGER CART'); } if (s.tvs >= 3 || stock <= 0) bossMode(s, s.tvs ? 'leave' : 'roam'); }
        } else if (s.mode === 'leave') {
          const h = stepTo(distEX, s); if (h) { tx = h[0]; tz = h[1]; } else { tx = nearDoor(s.x) - s.x; tz = Math.abs(tx) > 1.5 && s.z < -7.5 ? 0 : -1; } sp = BOSS.sp * 0.9 * hurtMul;
          const shut = SH.find(sh => sh.t > 0 && Math.abs(sh.x - s.x) < 1.6); if (!h && shut && s.z < -9.3) { shutter(shut, false); s.stun = 2.4; ring(s.x, s.z - 1, 1.6, 0xffffff); ctx.noise && ctx.noise({ dur: 0.25, vol: 0.1, f: 300 }); title('SHE RAMMED THE SHUTTER', 'she is dizzy: hit her now', 1.6); } // (every shutter down: she opens one with her head)
          if (s.z < OUT_Z) { // out the doors with her TVs
            stolen += s.tvs; el.stolen.textContent = `${stolen} STOLEN`; bossOut = -1; title('THE BIG SPENDER GOT AWAY', `with ${s.tvs} TV${s.tvs === 1 ? '' : 's'} in her basket`, 2.4, 1);
            s.tvs = 0; s.on = false; free.push(s.i); live--; bossRoot.visible = false; lane.visible = false; el.boss.classList.remove('on'); return;
          }
        }
        // her moves, every few seconds
        if ((s.act -= dt) <= 0 && s.mode !== 'enter') {
          s.act = (s.hp < s.max * 0.5 ? 3.8 : 5.4) + Math.random() * 2; const k = s.next++ % 3; let tgt = null, td = 10;
          for (const f of F) if (!f.down) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (d < td) { td = d; tgt = f; } }
          if (k === 0 && tgt) { const ex = tgt.x - s.x, ez = tgt.z - s.z, m = Math.hypot(ex, ez) || 1; s.dx = ex / m; s.dz = ez / m; bossMode(s, 'honk'); sayIt('BEEP BEEP!', 1.1); ctx.tone({ type: 'square', f0: 420, f1: 420, dur: 0.35, vol: 0.09 }); setTimeout(() => ctx.tone({ type: 'square', f0: 420, f1: 420, dur: 0.35, vol: 0.09 }), 420); }
          else if (k === 1) { bossMode(s, 'coupons'); sayIt('I HAVE COUPONS!'); }
          else { sayIt(BOSS_SAY[(Math.random() * BOSS_SAY.length) | 0]); for (let i = 0; i < 5 + n; i++) { const o = spawn(TYPES[0]); if (o) { const a = i / (5 + n) * PI * 2; o.x = s.x + Math.sin(a) * 2; o.z = Math.max(-10, s.z + Math.cos(a) * 2); } } }
        }
      }
      if (sp > 0) { const m = Math.hypot(tx, tz) || 1; s.vx += (tx / m * sp - s.vx) * Math.min(1, dt * 4); s.vz += (tz / m * sp - s.vz) * Math.min(1, dt * 4); } else { const k = Math.exp(-dt * 13); s.vx *= k; s.vz *= k; }
      if (s.mode !== 'charge') { s.x += s.vx * dt; s.z += s.vz * dt; if (Math.hypot(s.vx, s.vz) > 0.3) { let d = Math.atan2(s.vx, s.vz) - s.face; d = Math.atan2(Math.sin(d), Math.cos(d)); s.face += d * Math.min(1, dt * 5); } }
      if (s.mode === 'honk') { let d = Math.atan2(s.dx, s.dz) - s.face; d = Math.atan2(Math.sin(d), Math.cos(d)); s.face += d * Math.min(1, dt * 10); }
      const r = BOSS_R * 0.8; for (const b of solids) { const dx = s.x - b.x, dz = s.z - b.z, ox = b.hx + r - Math.abs(dx), oz = b.hz + r - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) s.x += Math.sign(dx || 1) * ox; else s.z += Math.sign(dz || 1) * oz; } }
      s.x = Math.max(-HX + r, Math.min(HX - r, s.x)); s.z = Math.max(ZMIN + 0.3, Math.min(HZ - r, s.z));
      // she takes up room: the crew and the shoppers get pushed aside, and standing against her hurts
      if (play) {
        for (const f of F) { const ex = f.x - s.x, ez = f.z - s.z, d = Math.hypot(ex, ez); if (d < BOSS_R + RAD && d > 1e-3) { const k = (BOSS_R + RAD - d) / d; f.x += ex * k; f.z += ez * k; if (!f.down && f.inv <= 0) { f.hp -= 10 * dt; f.hurtT = 0; } } }
        near(s.x, s.z, BOSS_R + 0.6, o => { if (o === s || o.fall) return; const ex = o.x - s.x, ez = o.z - s.z, d = Math.hypot(ex, ez); if (d < BOSS_R + 0.3 && d > 1e-3) { const k = (BOSS_R + 0.3 - d) / d; o.x += ex * k; o.z += ez * k; } });
      }
      const wob = s.hitT > 0 ? 1.04 : 1; bossRoot.position.set(s.x, Math.abs(Math.sin(T * 9)) * 0.04 * (Math.hypot(s.vx, s.vz) > 0.4 ? 1 : 0), s.z); bossRoot.rotation.set(0, s.face, s.stun > 0 ? Math.sin(T * 9) * 0.08 : 0, 'YXZ'); bossRoot.scale.setScalar(wob);
      bossRoot.userData.flag.rotation.y = Math.sin(T * 6) * 0.25; bossTVs.forEach((m, i) => { m.visible = i < s.tvs; });
      el.bossBar.style.transform = `scaleX(${Math.max(0, s.hp / s.max).toFixed(3)})`; const tv = s.tvs ? `${s.tvs} TV${s.tvs === 1 ? '' : 'S'} IN HER BASKET` : s.stun > 0 ? 'DIZZY: HIT HER NOW' : s.mode === 'honk' ? 'GET OUT OF THE RED LANE' : 'SHOOT HER TOGETHER'; if (el.bossTv.textContent !== tv) el.bossTv.textContent = tv;
    }
    function couponsStep(dt) { // her coupons fly out in a ring and sting
      let k = 0;
      for (let i = CP.length - 1; i >= 0; i--) { const c = CP[i]; c.life -= dt; c.x += c.vx * dt; c.z += c.vz * dt; let gone = c.life <= 0 || tallAt(c.x, c.z);
        if (!gone && phase === 'play') for (const f of F) if (!f.down && f.inv <= 0 && Math.hypot(f.x - c.x, f.z - c.z) < 0.6) { f.hp -= 12; f.hurtT = 0; ctx.vibrate(f.seat, 60); gone = true; break; }
        if (gone) { CP.splice(i, 1); continue; }
        dum.position.set(c.x, 1.0, c.z); dum.rotation.set(0, c.a + T * 10, 0); dum.scale.setScalar(1); dum.updateMatrix(); cpM.setMatrixAt(k++, dum.matrix); }
      flush(cpM, k);
    }

    // ----- the HUD -----
    const stars = r => r ? `<s>${'★'.repeat(r)}</s>` : '';
    hud.insertAdjacentHTML('beforeend', `<div class="sign"><small>STORE CLOSES IN</small><b>${fmt(CLOSE)}</b><em>${HOURS[0].t} · ${HOURS[0].name}</em></div><div class="inside"><b>0</b><small>SHOPPERS INSIDE</small></div>
      <div class="stock"><b>${STOCK}</b><small>TVs LEFT</small><i>NONE STOLEN</i></div><div class="best"></div><div class="pa">ATTENTION SHOPPERS: FREE TVs IN AISLE 9</div><div class="boss"><b>THE BIG SPENDER</b><i><u></u></i><em>SHOOT HER TOGETHER</em></div>
      <div class="crew">${F.map(f => `<div style="--pc:${ctx.color(f.seat)}"><span>${f.seat.name}</span><i><b></b></i><em>${f.w.hud}</em><u>0</u></div>`).join('')}</div><div class="title"></div>`);
    const el = { boss: hud.querySelector('.boss'), bossBar: hud.querySelector('.boss u'), bossTv: hud.querySelector('.boss em'), clock: hud.querySelector('.sign b'), sign: hud.querySelector('.sign'), hour: hud.querySelector('.sign em'), inside: hud.querySelector('.inside b'), stock: hud.querySelector('.stock'), stockN: hud.querySelector('.stock b'), stolen: hud.querySelector('.stock i'), best: hud.querySelector('.best'), pa: hud.querySelector('.pa'), rows: [...hud.querySelectorAll('.crew div')], title: hud.querySelector('.title') };
    let titleT = 0, titleBig = 0; function title(a, b = '', secs = 1.8, big = 0) { if (titleT > 0.3 && titleBig && !big) return; titleBig = big; if (b && !ctx.test) secs = Math.max(secs, 1 + 0.35 * `${a} ${b}`.split(/\s+/).length); /* (long enough to read) */ el.title.classList.toggle('big', !!big); el.title.innerHTML = a + (b ? `<small>${b}</small>` : ''); el.title.classList.remove('on'); void el.title.offsetWidth; el.title.classList.add('on'); titleT = secs; }
    const put = (memo, k, node, v) => { if (memo[k] !== v) { memo[k] = v; node.textContent = v; } }; // (the page is only touched when a number changes)
    let best = 0; try { best = +localStorage.getItem('ae-bf-best') || 0; } catch (e) { }
    el.best.textContent = best ? `CREW BEST ${fmt(best)}` : 'NO CREW BEST YET';

    let phase = 'intro', pt = ctx.test ? 1 : 4.6, lastCount = 0, spawnAcc = 0, flowT = 0, crateT = 9 + Math.random() * 5, nextBust = 45, won = false, why = '', slideT = 0;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, S, crates, puddles, spawnCrate, TYPES, shutters: SH,
      spawn: (k, door, goal) => spawn(TYPES.find(t => t.k === k) || TYPES[0], door, goal), kill: s => kill(s, null), blocked: (x, z) => !!solid[cz(z) * GW + cx(x)], field: (k, x, z) => ({ staff: dist, tv: distTV, out: distEX }[k])[cz(z) * GW + cx(x)],
      get phase() { return phase; }, get live() { return live; }, get T() { return T; }, get pa() { return paT; }, get cap() { return CAP; }, get hour() { return hour; },
      callBoss: () => callBoss(), bossHit: d => { if (boss && boss.on && !boss.fall) hurt(boss, d, F[0]); }, more: s => { CLOSE += s; }, get boss() { return boss; }, get bossOut() { return bossOut; },
      get stock() { return stock; }, get stolen() { return stolen; }, get carried() { return carried; }, get grabbed() { return grabbed; }, get saved() { return saved; },
    };
    for (const f of F) { ctx.screen(f.seat, { kind: 'two', hint: 'Walk', hint2: 'Aim' }); ctx.status(f.seat, { msg: `${f.w.name}: ${verb(f.w)} by itself` }); }
    title('The doors open at midnight', 'get ready', ctx.test ? 1 : 1.6, 1);
    // the line outside before midnight
    for (let d = 0; d < 3; d++) for (let k = 0; k < 8; k++) { const s = spawn(TYPES[k % 3 === 2 ? 1 : k % 4 === 3 ? 2 : 0], d); if (!s) break; s.hold = true; s.x = DOORS[d] + (k % 2 ? 0.45 : -0.45) + (Math.random() - 0.5) * 0.15; s.z = -11.7 - ((k / 2) | 0) * 0.7; s.face = 0; }
    if (rich) for (const [nm, f] of [['bf-thud', 'kenney-impact/impactSoft_medium_002.ogg'], ['bf-boom', 'kenney-impact/impactPunch_heavy_001.ogg'], ['bf-down', 'kenney-impact/impactBell_heavy_000.ogg']]) ctx.sound(nm, f);
    const snd = (name, vol = 0.7) => ctx.sfx(ctx.hasSound(name) ? name : 'thud', vol, 0.9 + Math.random() * 0.2);
    let sndT = 0;

    const mine = f => f.w.name + (f.rank ? ' ' + '★'.repeat(f.rank) : '');
    function note(f, msg, secs = 3) { ctx.status(f.seat, { msg: msg || mine(f) }); f.say = msg ? secs : 0; } // (secs 0: until the next one)

    function botCtl(f) {
      const c = { x: 0, y: 0 }; let tx = f.x, tz = f.z, park = false;
      const downed = F.find(o => o !== f && o.down); const crate = crates.find(k => Math.hypot(k.x - f.x, k.z - f.z) < 7);
      const melee = f.w.k === 'mop' || f.w.k === 'blower' || f.w.k === 'cart';
      let thief = null; if (melee) { let bd = 10; for (const s of S) if (s.on && s.tv && !s.fall && s.z > -10.4) { const d = Math.hypot(s.x - f.x, s.z - f.z); if (d < bd) { bd = d; thief = s; } } }
      if (downed) { tx = downed.x; tz = downed.z; }
      else if (f.task) { tx = f.task.x; tz = PAD_Z; park = Math.hypot(tx - f.x, tz - f.z) < 1.4; }
      else if (thief) { tx = thief.x; tz = thief.z + 0.8; }
      else if (crate) { tx = crate.x; tz = crate.z; }
      else { const [sx, sz] = melee ? [F.indexOf(f) % 2 ? 2.7 : -2.7, -2.7] : STAFF_SPOTS[F.indexOf(f) % STAFF_SPOTS.length]; tx = sx + Math.sin(T * 0.4 + f.bt * 7) * (melee ? 1.4 : 2.5); tz = sz + Math.cos(T * 0.5 + f.bt * 5) * 1.2; }
      let ax = tx - f.x, az = tz - f.z; const m = Math.hypot(ax, az); if (m > 0.3) { ax /= m; az /= m; } else ax = az = 0;
      if (boss && boss.on && !boss.fall) { const dx = f.x - boss.x, dz = f.z - boss.z, d = Math.hypot(dx, dz) || 1, r = boss.mode === 'honk' || boss.mode === 'charge' ? 6 : 3.5; if (d < r) { const side = boss.mode === 'honk' ? Math.sign(dx * boss.dz - dz * boss.dx) || 1 : 0; ax += dx / d * 1.6 + boss.dz * side * 2; az += dz / d * 1.6 - boss.dx * side * 2; } }
      if (!park) { let rx = 0, rz = 0; near(f.x, f.z, 2.6, s => { if (s.boss) return; const dx = f.x - s.x, dz = f.z - s.z, d = Math.hypot(dx, dz) || 1; if (d < 2.6 && !s.tv) { rx += dx / d / d; rz += dz / d / d; } }); ax += rx * 1.6; az += rz * 1.6; }
      const q = Math.hypot(ax, az); if (q > 1) { ax /= q; az /= q; } c.x = ax; c.y = -az; return c;
    }
    const TALL = []; // what a shot can't pass: shelves, walls, the tree and a shutter that is down
    const tallNow = () => { TALL.length = 0; for (const o of solids) if (!LOW.has(o.k)) TALL.push(o); }; tallNow();
    function clear(x0, z0, x1, z1) { // is there a straight way between two spots?
      const dx = x1 - x0, dz = z1 - z0;
      for (const o of TALL) {
        let a = 0, b = 1;
        if (Math.abs(dx) < 1e-6) { if (Math.abs(x0 - o.x) >= o.hx) continue; } else { const u = (o.x - o.hx - x0) / dx, v = (o.x + o.hx - x0) / dx; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
        if (Math.abs(dz) < 1e-6) { if (Math.abs(z0 - o.z) >= o.hz) continue; } else { const u = (o.z - o.hz - z0) / dz, v = (o.z + o.hz - z0) / dz; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
        if (a < b) return false;
      }
      return true;
    }
    let tBest = null, tBd = 0, tF = null, tRg = 0, tAx = 0, tAz = 0, tAim = false;
    function weigh(s) { // (one function for every search, so nothing is made)
      if (s.z < -10.9 || s.hold || s.fall) return; const f = tF, dx = s.x - f.x, dz = s.z - f.z, m = Math.sqrt(dx * dx + dz * dz), d = Math.max(0.01, m - (s.boss ? BOSS_R : 0)); if (d >= tRg) return;
      let dd = s.tv ? d * 0.6 : s.boss ? d * 0.7 : d; if (tAim) { const c = (dx * tAx + dz * tAz) / (m || 1); if (c < 0.8) return; dd *= 1 + (1 - c) * 4; } // aimed: whoever is closest to the line the stick points along
      if (dd >= tBd || (f.w.k !== 'rocket' && !clear(f.x, f.z, s.x, s.z))) return; tBd = dd; tBest = s;
    }
    function target(f, ax, az, aimed) { // the closest shopper in range that can be hit (TV thieves and the boss count as closer; in the aimed direction when the right stick is held)
      tF = f; tRg = tBd = rangeOf(f); tAx = ax; tAz = az; tAim = aimed; tBest = null; near(f.x, f.z, tRg, weigh); return tBest;
    }
    const LEAD = { gun: 1 / 24, cannon: 1 / 15, cart: 1 / 9.5 }; // (seconds a shot takes per unit: it is sent where they will be)
    function fire(f, fx, fz, tg) {
      const r = f.rank, k = f.w.k;
      if (k === 'gun') { const nS = 1 + r; for (let i = 0; i < nS; i++) { const o = (i - (nS - 1) / 2) * 0.13; shoot(f, 'tag', Math.sin(f.face + o), Math.cos(f.face + o)); } }
      else if (k === 'cannon') { shoot(f, 'shirt', fx, fz); ctx.tone({ type: 'sine', f0: 200, f1: 90, dur: 0.12, vol: 0.05 }); }
      else if (k === 'mop') { f.sw = 0.001; const reach = rangeOf(f); near(f.x, f.z, reach + 0.2, s => { if (s.z < -10.9) return; const ex = s.x - f.x, ez = s.z - f.z, d = Math.hypot(ex, ez) - (s.boss ? BOSS_R : 0); if (d < reach && (ex * fx + ez * fz) / (d || 1) > -0.2) hurt(s, 2.8 + r * 0.6, f, ex / (d || 1) * 6, ez / (d || 1) * 6); }); }
      else if (k === 'blower') { const rg = rangeOf(f); near(f.x, f.z, rg + 0.2, s => { if (s.z < -10.9) return; const ex = s.x - f.x, ez = s.z - f.z, d = Math.hypot(ex, ez) - (s.boss ? BOSS_R : 0); if (d < rg && (ex * fx + ez * fz) / (d || 1) > 0.86) hurt(s, 0.36 * (1 + r * 0.28), f, fx * 1.8, fz * 1.8); }); }
      else if (k === 'scanner') { // a beam that goes through every shopper in a line
        const len = f.w.range, dmg = 3.4 + r * 1.4; f.beamT = 0.09; f.beam.scale.z = len; f.beam.visible = true;
        near(f.x + fx * len / 2, f.z + fz * len / 2, len / 2 + 0.5, s => { if (s.z < -10.9) return; const ex = s.x - f.x, ez = s.z - f.z, along = ex * fx + ez * fz; if (along < 0 || along > len) return; if (Math.abs(ex * fz - ez * fx) < 0.62 * s.t.s) hurt(s, dmg, f, fx * 2, fz * 2); });
        ctx.tone({ type: 'square', f0: 1850, f1: 1850, dur: 0.05, vol: 0.03 });
      } else if (k === 'rocket') { // lob fireworks onto the target
        const ex = tg ? tg.x + (tg.vx || 0) * 0.5 : f.x + fx * 7, ez = tg ? tg.z + (tg.vz || 0) * 0.5 : f.z + fz * 7, nR = r >= 2 ? 3 : 1;
        for (let i = 0; i < nR && R.length < 24; i++) { const o = (i - (nR - 1) / 2) * 1.5; R.push({ f, x0: f.x, z0: f.z, x1: ex + fz * o, z1: ez - fx * o, t: -i * 0.08, c: new THREE.Color().setHSL(Math.random(), 0.9, 0.6), r: 2.2 + r * 0.35, dmg: 4.5 + r * 0.5 }); }
        ctx.tone({ type: 'sawtooth', f0: 300, f1: 900, dur: 0.25, vol: 0.035 });
      } else if (k === 'cart') { // send a cart rolling through them
        if (CT.length < 16) CT.push({ f, x: f.x + fx * 0.7, z: f.z + fz * 0.7, vx: fx * 9.5, vz: fz * 9.5, a: Math.atan2(fx, fz), life: f.w.range / 9.5, hit: new Set(), dmg: 3 + r });
        ctx.tone({ type: 'triangle', f0: 140, f1: 220, dur: 0.15, vol: 0.05 });
      }
    }
    function promote(f) {
      f.rank++; const rk = RANKS[f.rank]; title(`${f.seat.name}: ${rk.name}`, UPS[f.w.k], 1.8); ctx.vibrate(f.seat, 160); ctx.sfx('ding', 0.6, 1.5);
      note(f, `PROMOTED: ${rk.name}`); const row = el.rows[F.indexOf(f)]; row.children[2].innerHTML = f.w.hud + stars(f.rank); row.classList.remove('promo'); void row.offsetWidth; row.classList.add('promo');
    }

    // the camera: the three doors and the whole crew, as close as that can be
    const shot = framer(camera, { pitch: 1.06, side: 0.94, top: 0.84, bottom: 0.72, out: 3, into: 0.8, pan: 2, max: 32 });
    function aim(dt) {
      shot.clear(); for (const d of DOORS) shot.add(d + Math.sign(d) * 1.6, 0, -11.2);
      for (const f of F) { shot.add(f.x - 0.8, 0, f.z + 0.6); shot.add(f.x + 0.8, 2.6, f.z); }
      if (boss && boss.on && !boss.fall) shot.add(boss.x, 4, boss.z);
      shot.aim(dt, { near: 21, far: 60, cx: 3, cz0: -6, cz1: 1 });
    }
    let told = false; // everyone gets a different weapon: each phone says what its own does, before the doors open
    aim(0); G.resize = () => aim(0); G.onQuality = q => { CAP = capAt(q); };
    G.update = dt => {
      if (!told) { told = true; ctx.brief({ title: 'STOP THE SHOPPERS', text: 'Keep the TVs in the store until it closes.', each: s => { const w = F.find(f => f.seat === s).w; return { title: `YOU HAVE THE ${w.name}`, body: `${w.does}\n\nLeft stick: walk\nRight stick: aim\nIt ${verb(w)} by itself.` }; } }); }
      T += dt; if ((titleT -= dt) <= 0) el.title.classList.remove('on');
      const play = phase === 'play';
      if (phase === 'intro') {
        pt -= dt; const c = Math.ceil(pt);
        if (!ctx.test && c <= 3 && c >= 1 && c !== lastCount) { lastCount = c; title(String(c), '', 0.95, 1); ctx.tone({ type: 'square', f0: 660, f1: 660, dur: 0.1, vol: 0.05 }); }
        if (pt <= 0) { phase = 'play'; T = 0; slideT = 0.001; for (const s of S) s.hold = false; ctx.banner('DOORS OPEN!', '', 1); ctx.sfx('ding'); }
      }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      if (slideT > 0 && slideT < 1) { slideT = Math.min(1, slideT + dt / 0.7); glass(1 - (1 - slideT) ** 2); }
      if (play) {
        // the hours of the night
        const h = Math.min(3, Math.floor(T / HOUR)); if (h !== hour) { hour = h; title(`${HOURS[h].t}: ${HOURS[h].name}`, HOURS[h].say, 2.2, 1); el.hour.textContent = `${HOURS[h].t} · ${HOURS[h].name}`; ctx.sfx('ding', 0.6, 0.8); }
        // the horde comes faster and faster; a doorbuster rush at one door every 45 s
        const TE = Math.min(T, 140) + Math.max(0, T - 140) * 0.25, ranks = F.reduce((a, f) => a + f.rank, 0), rate = (1.2 + TE * 0.055) * (0.16 + n * 0.21) * HORDE * (1 + ranks * 0.06); spawnAcc += dt * rate;
        const wC = hour === 1 ? 0.7 : 0.35, wS = hour === 2 ? 0.62 : 0.25, wM = hour === 3 ? Math.max(0.08, T > 50 ? 0.05 + T * 0.0004 : 0) * 1.5 : T > 50 ? 0.05 + T * 0.0004 : 0, wR = (hour === 1 ? 0.38 : hour > 1 ? 0.22 : T > 10 ? 0.1 : 0) * LOOT, wT = 0.4 + wC + wS + wM + wR;
        while (spawnAcc >= 1) { spawnAcc -= 1; let r = Math.random() * wT; const k = (r -= 0.4) < 0 ? 0 : (r -= wC) < 0 ? 1 : (r -= wS) < 0 ? 2 : (r -= wM) < 0 ? 3 : 4; spawn(TYPES[k]); }
        if (!bossCalled && T >= BOSS_AT && BOSS_AT > 0) callBoss();
        if (T >= nextBust) { nextBust += 45; const door = (Math.random() * 3) | 0; for (let i = 0; i < (5 + n * 5) * HORDE; i++) spawn(TYPES[i % 7 === 0 ? 3 : i % 3 === 0 ? 4 : 1], door); title('BIG RUSH', `at the ${DOOR_NAME[door]} door`, 1.8, 1); ctx.sfx('ding', 0.6, 0.7); }
        if ((crateT -= dt) <= 0) { crateT = 14 + Math.random() * 6; spawnCrate(); }
        if (T >= CLOSE) end(true);
        // the shutters
        for (const sh of SH) {
          if (sh.t > 0) { if ((sh.t -= dt) <= 0) shutter(sh, false); continue; }
          if (sh.cd > 0) { sh.cd -= dt; sh.hold = 0; continue; }
          const on = F.some(f => !f.down && Math.hypot(f.x - sh.x, f.z - PAD_Z) < PAD_R);
          sh.hold = on ? sh.hold + dt : Math.max(0, sh.hold - dt * 2); if (sh.hold >= 1) shutter(sh, true);
        }
      }
      for (const sh of SH) { const want = sh.t > 0 ? 1 : 0; sh.h += (want - sh.h) * Math.min(1, dt * (want ? 9 : 4)); }
      if ((paT -= dt) <= 0) el.pa.classList.remove('on');
      if ((flowT -= dt) <= 0) {
        flowT = 0.25; const up = F.filter(f => !f.down); flow(paT > 0 ? [[paX, -7], [paX, -4]] : up.length ? up.map(f => [f.x, f.z]) : [[0, 8]]);
        // the bots roll a shutter down when a crowd gathers outside its door
        for (const sh of SH) { sh.crowd = 0; }
        for (const s of S) if (s.on && !s.fall && s.z < -11) { const k = DOORS.indexOf(nearDoor(s.x)); if (Math.abs(s.x - DOORS[k]) < 4.5) SH[k].crowd++; }
        if (play) for (const sh of SH) if (sh.t <= 0 && sh.cd <= 0 && sh.crowd >= 12 && !F.some(f => f.task === sh)) { let bf = null, bd = 99; for (const f of F) if (f.seat.bot && !f.down && !f.task) { const d = Math.hypot(f.x - sh.x, f.z - PAD_Z); if (d < bd) { bd = d; bf = f; } } if (bf) bf.task = sh; }
      }
      hash();

      // ----- the crew -----
      for (const f of F) {
        const st = f.ch.st, c = ctx.ctl(f.seat), bot = f.seat.bot ? botCtl(f) : null; let sx = bot ? bot.x : c.x, sy = bot ? bot.y : c.y; const sm = Math.hypot(sx, sy); if (sm > 1) { sx /= sm; sy /= sm; }
        if (f.say > 0 && (f.say -= dt) <= 0) note(f, ''); f.boost -= dt; f.jack -= dt; f.inv -= dt; f.hurtT += dt; f.jackM.visible = f.jack > 0;
        if (f.beam && (f.beamT -= dt) <= 0) f.beam.visible = false;
        if (f.down) {
          st.move = 'tumble'; f.vx = f.vz = 0; const helper = F.find(o => o !== f && !o.down && Math.hypot(o.x - f.x, o.z - f.z) < 1.6);
          f.rev = helper ? f.rev + dt : Math.max(0, f.rev - dt * 0.5); f.help.visible = Math.floor(T * 4) % 2 === 0 || !!helper;
          if (f.rev >= 2) { f.down = false; f.hp = 55; f.inv = 2; f.rev = 0; f.idle = 0; f.help.visible = false; title(`${helper.seat.name} got ${f.seat.name} back up`, ''); note(f, 'You are back up!'); ctx.vibrate(f.seat, 80); }
        } else if (phase === 'over') { st.move = won ? 'cheer' : 'sulk'; f.vx = f.vz = 0; if (f.gust) f.gust.visible = false; }
        else {
          const sp = f.jack > 0 ? 8.8 : 5.9; // (before midnight the crew can walk to where they want to stand)
          f.vx += (sx * sp - f.vx) * Math.min(1, dt * 12); f.vz += (-sy * sp - f.vz) * Math.min(1, dt * 12);
          // the weapon
          const aimed = !bot && Math.hypot(c.ax || 0, c.ay || 0) > 0.3, ax = aimed ? c.ax : 0, az = aimed ? -c.ay : 0, am = Math.hypot(ax, az) || 1; let shot = false, dx = 0, dz = 0;
          if (!bot && play) { f.idle = aimed || sm > 0.12 ? 0 : f.idle + dt; const off = f.idle > BREAK_T; if (off !== f.off) { f.off = off; f.rest.visible = off; note(f, off ? 'ON BREAK: move a stick' : '', 0); } } // nobody at the stick: no shoppers stopped, or a sleeping phone wins the night
          f.cd -= dt * (f.boost > 0 && f.w.k !== 'blower' ? 2 : 1);
          if (!play || f.off) f.tg = null; else if ((f.scan -= dt) <= 0 || !f.tg || !f.tg.on || f.tg.fall || aimed) { f.scan = 0.1; f.tg = target(f, ax / am, az / am, aimed); }
          const tg = f.tg;
          if (tg) { dx = tg.x - f.x; dz = tg.z - f.z; const ld = Math.sqrt(dx * dx + dz * dz) * (LEAD[f.w.k] || 0); dx += tg.vx * ld; dz += tg.vz * ld; shot = true; }
          if (shot || aimed) { f.aimT = 0.35; if (!shot) { dx = ax; dz = az; } let d = Math.atan2(dx, dz) - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 18); if (Math.abs(d) > 0.6) shot = false; } // (turn first, then fire)
          else if (Math.hypot(f.vx, f.vz) > 0.4 && (f.aimT -= dt) <= 0) { let d = Math.atan2(f.vx, f.vz) - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 12); }
          if (f.gust) { f.gust.visible = !!tg; const k = rangeOf(f) / 5; f.gust.scale.set(k, 1, k * (0.8 + (T * 3 % 1) * 0.2)); }
          if (shot && f.cd <= 0) { f.cd = cdOf(f); fire(f, Math.sin(f.face), Math.cos(f.face), tg); }
          if (f.sw > 0) { f.sw += dt; st.move = 'swing'; st.swingT = Math.min(1, f.sw / 0.3); if (f.sw >= 0.3) f.sw = 0; }
          else st.move = f.jack > 0 ? 'drive' : Math.hypot(f.vx, f.vz) > 0.5 ? 'run' : 'stand';
          st.rate = 12;
          // the pallet jack rams whatever is in front
          if (f.jack > 0) { const fx = Math.sin(f.face), fz = Math.cos(f.face); near(f.x + fx * 0.8, f.z + fz * 0.8, 1, s => { const ex = s.x - f.x, ez = s.z - f.z; if (Math.hypot(ex, ez) < 1.3 + (s.boss ? BOSS_R : 0)) hurt(s, 6 * dt * 10, f, fx * 8, fz * 8); }); }
          // crates
          for (const k of crates) if (Math.hypot(k.x - f.x, k.z - f.z) < 0.9) { crates.splice(crates.indexOf(k), 1); k.m.removeFromParent(); k.m.traverse(o => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); power(f, k); break; }
          // promotions
          while (f.rank < 3 && f.ko >= RANKS[f.rank + 1].ko) promote(f);
        }
        f.x += f.vx * dt; f.z += f.vz * dt;
        for (const b of solids) { const dx = f.x - b.x, dz = f.z - b.z, ox = b.hx + RAD - Math.abs(dx), oz = b.hz + RAD - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) f.x += Math.sign(dx || 1) * ox; else f.z += Math.sign(dz || 1) * oz; } }
        f.x = Math.max(-HX + RAD, Math.min(HX - RAD, f.x)); f.z = Math.max(-10.1, Math.min(HZ - RAD, f.z));
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = F[i], b = F[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-4) { const k = (RAD * 2 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }

      // ----- the horde -----
      const up = F.filter(f => !f.down); hit.fill(0);
      thieves = 0; for (const s of S) if (s.on && !s.fall && s.goal === 'loot') thieves++; // (no more than so many at once are after the TVs, or one rush empties the pallet in ten seconds; the rest come for the crew)
      cams.length = 0; for (const s of S) if (s.on && !s.fall && s.film) { let lone = true; for (const c of cams) if ((c.x - s.x) ** 2 + (c.z - s.z) ** 2 < 12) { lone = false; break; } if (lone && cams.length < 10) cams.push(s); } // (streamers side by side are one stream, or the floor drowns in rings)
      let hi = 0, bi = 0, ci = 0, ri = 0, carriedNow = 0; const shoveK = 1 - Math.exp(-dt * 42), holdK = 1 - Math.exp(-dt * 6.3), crewK = 1 - Math.exp(-dt * 17), slipK = Math.exp(-dt * 6.3), damp = Math.exp(-dt * 6); // (the same at 30 and at 120 frames a second)
      for (const s of S) {
        if (!s.on) continue;
        if (s.boss) { bossStep(s, dt); continue; }
        if (s.fall) { // knocked out: tip over, then sink away
          s.fall += dt; const k = Math.min(1, s.fall / 0.3);
          if (s.fall > 1.1) { s.on = false; free.push(s.i); live--; continue; }
          dum.position.set(s.x, -Math.max(0, s.fall - 0.6) * 1.6, s.z); dum.rotation.set(-k * PI / 2, s.face, 0, 'YXZ');
        } else {
          const t = s.t; let tx = 0, tz = 0, go = true, look = null;
          s.film = false;
          if (s.hold) go = false; // waiting in line for midnight
          else if (s.tv) { // carrying a TV out to the lot
            const h = stepTo(distEX, s); if (h) { tx = h[0]; tz = h[1]; } else { tx = nearDoor(s.x) - s.x; tz = -10.2 - s.z; }
          } else if (s.goal === 'loot' && paT <= 0) {
            if (stock <= 0) s.goal = 'staff';
            if (Math.abs(s.x - PAL.x) < PAL.hx + 0.75 && Math.abs(s.z - PAL.z) < PAL.hz + 0.75) { // at the pallet: grab one
              go = false; look = PAL; s.grab += dt;
              if (s.grab >= GRAB && stock > 0) { s.grab = 0; s.tv = true; stock--; grabbed++; showStock(); el.stock.classList.remove('save'); void el.stock.offsetWidth; el.stock.classList.add('hit'); ctx.noise && ctx.noise({ dur: 0.08, vol: 0.04, f: 500 }); if (titleT < 0.3) title('TV GRABBED', 'stop them before they get out', 1.1); }
            } else {
              let tgt = null; for (const f of up) if ((f.x - s.x) ** 2 + (f.z - s.z) ** 2 < 1.96) tgt = f;
              const h = tgt || distTV[cz(s.z) * GW + cx(s.x)] === 0 ? null : stepTo(distTV, s); if (tgt) { tx = tgt.x - s.x; tz = tgt.z - s.z; } else if (h) { tx = h[0]; tz = h[1]; } else { tx = PAL.x - s.x; tz = PAL.z - s.z; }
            }
          } else {
            // a livestreamer stops to film the nearest employee
            let tgt = null, td = t.k === 'streamer' ? CAM_R : 3.2; if (paT <= 0) for (const f of up) { const d = Math.sqrt((f.x - s.x) ** 2 + (f.z - s.z) ** 2); if (d < td) { td = d; tgt = f; } }
            if (tgt && t.k === 'streamer') { go = false; look = tgt; s.film = s.z > -10.4; }
            else if (tgt) { tx = tgt.x - s.x; tz = tgt.z - s.z; }
            else { const h = stepTo(dist, s); if (h) { tx = h[0]; tz = h[1]; } else { tx = nearDoor(s.x) - s.x; tz = 1; } }
          }
          if (s.tv) carriedNow++;
          s.ph += dt * (s.slip > 0 || !go ? (s.grab > 0 ? 14 : 0) : 9);
          const tm = Math.sqrt(tx * tx + tz * tz) || 1, wet = inPuddle(s.x, s.z);
          if (wet && !s.wet && Math.random() < 0.4) s.slip = 1.3; s.wet = wet; s.slip -= dt;
          let hype = false; for (const c of cams) if (c !== s && (c.x - s.x) ** 2 + (c.z - s.z) ** 2 < HYPE_R * HYPE_R) { hype = true; break; }
          const sp = !go || s.slip > 0 ? 0 : t.sp * (1 + T * 0.0025) * (wet ? 0.4 : 1) * (paT > 0 && !s.tv ? 1.25 : 1) * (hype ? 1.35 : 1) * (s.tv ? 0.85 : 1);
          s.vx += (tx / tm * sp - s.vx) * Math.min(1, dt * 6); s.vz += (tz / tm * sp - s.vz) * Math.min(1, dt * 6);
          if (s.slip > 0) { s.vx *= slipK; s.vz *= slipK; }
          // shove apart from the shoppers around
          shove(s); const px = SHV[0], pz = SHV[1];
          s.x += (s.vx + s.kx) * dt + px * (s.hold ? holdK : shoveK); s.z += (s.vz + s.kz) * dt + pz * (s.hold ? holdK : shoveK); s.kx *= damp; s.kz *= damp;
          for (const b of solids) { const dx = s.x - b.x, dz = s.z - b.z, ox = b.hx + SRAD - Math.abs(dx), oz = b.hz + SRAD - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) s.x += Math.sign(dx || 1) * ox; else s.z += Math.sign(dz || 1) * oz; } }
          s.x = Math.max(-HX + SRAD, Math.min(HX - SRAD, s.x)); s.z = Math.max(ZMIN + 0.3, Math.min(HZ - SRAD, s.z));
          if (look) { let d = Math.atan2(look.x - s.x, look.z - s.z) - s.face; d = Math.atan2(Math.sin(d), Math.cos(d)); s.face += d * Math.min(1, dt * 8); }
          else if (s.vx * s.vx + s.vz * s.vz > 0.09) { let d = Math.atan2(s.vx, s.vz) - s.face; d = Math.atan2(Math.sin(d), Math.cos(d)); s.face += d * Math.min(1, dt * 8); }
          // out the doors with a TV: gone for good
          if (s.tv && s.z < OUT_Z) {
            s.on = false; s.tv = false; free.push(s.i); live--; stolen++; carriedNow--; el.stolen.textContent = `${stolen} STOLEN`;
            ctx.tone({ type: 'sawtooth', f0: 400, f1: 120, dur: 0.35, vol: 0.05 }); if (titleT < 0.6) title('A TV IS GONE', `${stock} left`, 1.3);
            continue;
          }
          // grab at the staff (TV carriers are too busy)
          if (play && !s.tv && !s.hold) for (let q = 0; q < n; q++) { const f = F[q]; if (f.down) continue; const dx = f.x - s.x, dz = f.z - s.z; if (dx < 0.78 && dx > -0.78 && dz < 0.78 && dz > -0.78) { const d = Math.sqrt(dx * dx + dz * dz); if (d < 0.78) { if (f.jack <= 0 && f.inv <= 0) hit[q] += t.dps; if (d > 1e-3) { const k = (0.78 - d) / d * crewK; f.x += dx * k; f.z += dz * k; s.x -= dx * k; s.z -= dz * k; } } } }
          dum.position.set(s.x, Math.abs(Math.sin(s.ph)) * 0.08, s.z); dum.rotation.set(s.slip > 0 ? -1.2 : s.grab > 0 ? 0.35 : 0, s.face, s.slip > 0 ? 0 : Math.sin(s.ph) * 0.08, 'YXZ');
          if (s.film && ri < 32 && phase !== 'over' && cams.includes(s)) { accD.position.set(s.x, 0.04, s.z); accD.rotation.set(0, 0, 0); accD.scale.setScalar(HYPE_R * (0.96 + Math.sin(T * 5 + s.i) * 0.04)); accD.updateMatrix(); camM.setMatrixAt(ri++, accD.matrix); }
        }
        dum.scale.setScalar(s.t.s); dum.updateMatrix();
        bodyM.setMatrixAt(bi, dum.matrix); bodyM.setColorAt(bi, col.setHex(s.t.body)); headM.setMatrixAt(bi, dum.matrix); headM.setColorAt(bi, s.sk);
        const ac = ACC[s.t.k], sz = ac[0], ps = ac[1]; accD.position.set(ps[0], ps[1], ps[2]); accD.rotation.set(0, 0, 0); accD.scale.set(sz[0], sz[1], sz[2]); accD.updateMatrix(); accD.matrix.premultiply(dum.matrix);
        accM.setMatrixAt(bi, accD.matrix); accM.setColorAt(bi, col.setHex(s.t.acc)); bi++;
        if (s.tv && ci < 64) { accD.position.set(0, 1.72, 0.05); accD.rotation.set(0.15, 0, 0); accD.scale.set(0.8, 0.8, 0.8); accD.updateMatrix(); accD.matrix.premultiply(dum.matrix); carryM.setMatrixAt(ci++, accD.matrix); // and a red arrow over every thief, so the whole room sees where the TV is going
          accD.position.set(s.x, 3.1 + Math.sin(T * 9 + s.i) * 0.18, s.z); accD.rotation.set(0, T * 3, 0); accD.scale.setScalar(1); accD.updateMatrix(); thiefM.setMatrixAt(hi++, accD.matrix); }
      }
      for (const m of [bodyM, headM, accM]) flush(m, bi);
      for (let k = FLY.length - 1; k >= 0; k--) { const e = FLY[k]; e.t += dt / 0.55; if (e.t >= 1) { FLY.splice(k, 1); showStock(); continue; } const q = e.t; accD.position.set(e.x + (PAL.x - e.x) * q, e.y + Math.sin(q * PI) * 2.6 + q * 0.6, e.z + (PAL.z - e.z) * q); accD.rotation.set(0, q * PI * 2, 0); accD.scale.setScalar(0.9); accD.updateMatrix(); carryM.setMatrixAt(ci++, accD.matrix); }
      flush(carryM, ci); flush(camM, ri); flush(thiefM, hi);
      carried = carriedNow;
      if (play && stock + carried + (boss && boss.on && !boss.fall ? boss.tvs : 0) <= 0) end(false, 'sold'); // (what is in her basket can still be won back)

      // ----- damage to the crew -----
      sndT -= dt;
      F.forEach((f, q) => {
        if (f.down || !play) return;
        if (hit[q] > 0) { f.hp -= Math.min(hit[q], 60) * dt; f.hurtT = 0; if (Math.random() < dt * 3) ctx.vibrate(f.seat, 40); }
        else if (f.hurtT > 2.5) f.hp = Math.min(100, f.hp + 12 * dt);
        if (f.hp <= 0) {
          f.hp = 0; f.down = true; f.downs++; f.rev = 0; f.sw = 0; f.task = null; if (f.gust) f.gust.visible = false; snd('bf-down', 0.6); ctx.vibrate(f.seat, 300);
          note(f, n > 1 ? 'DOWN! Wait for a friend' : 'DOWN!', 0); title(`${f.seat.name} got trampled`, n > 1 ? 'stand next to them to help' : 'that is the night');
          // the shoppers who trampled them back off a little
          near(f.x, f.z, 2.4, s => { const dx = s.x - f.x, dz = s.z - f.z, d = Math.hypot(dx, dz) || 1; s.kx += dx / d * 6; s.kz += dz / d * 6; });
          if (F.every(o => o.down)) end(false, 'down');
        }
      });

      // ----- shots -----
      let ti = 0, si = 0;
      for (let k = B.length - 1; k >= 0; k--) {
        const b = B[k]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; let gone = b.life <= 0 || tallAt(b.x, b.z);
        if (!gone) near(b.x, b.z, 0.6, s => { if (gone || s.fall || s.hold) return; if (Math.hypot(s.x - b.x, s.z - b.z) < 0.42 * s.t.s) { gone = true; if (b.k === 'tag') hurt(s, 1.9, b.f, b.vx * 0.04, b.vz * 0.04); else blast(b.x, b.z, 1.7 + b.f.rank * 0.4, 3 + b.f.rank, b.f, b.c.getHex()); } });
        if (gone) { if (b.k === 'shirt' && b.life <= 0) blast(b.x, b.z, 1.7 + b.f.rank * 0.4, 3 + b.f.rank, b.f, b.c.getHex()); B.splice(k, 1); continue; }
        dum.position.set(b.x, 0.9, b.z); dum.rotation.set(0, b.a + (b.k === 'shirt' ? T * 12 : 0), 0); dum.scale.setScalar(1); dum.updateMatrix();
        if (b.k === 'tag') tagM.setMatrixAt(ti++, dum.matrix); else { shirtM.setMatrixAt(si, dum.matrix); shirtM.setColorAt(si++, b.c); }
      }
      flush(tagM, ti); flush(shirtM, si);
      // fireworks: up in an arc, then bang
      let qi = 0;
      for (let k = R.length - 1; k >= 0; k--) {
        const r = R[k]; r.t += dt / 0.55; if (r.t < 0) continue;
        if (r.t >= 1) { blast(r.x1, r.z1, r.r, r.dmg, r.f, r.c.getHex()); snd('bf-boom', 0.35); R.splice(k, 1); continue; }
        const x = r.x0 + (r.x1 - r.x0) * r.t, z = r.z0 + (r.z1 - r.z0) * r.t, y = 1.1 + Math.sin(r.t * PI) * 3.2, t2 = Math.min(1, r.t + 0.05);
        dum.position.set(x, y, z); dum.scale.setScalar(1); dum.rotation.set(0, 0, 0); dum.lookAt(r.x0 + (r.x1 - r.x0) * t2, 1.1 + Math.sin(t2 * PI) * 3.2 - (r.t > 0.95 ? 0.2 : 0), r.z0 + (r.z1 - r.z0) * t2); dum.updateMatrix();
        rocketM.setMatrixAt(qi, dum.matrix); rocketM.setColorAt(qi++, r.c);
      }
      flush(rocketM, qi);
      // runaway carts: roll straight, hit everyone once
      let ki = 0;
      for (let k = CT.length - 1; k >= 0; k--) {
        const c = CT[k]; c.life -= dt; c.x += c.vx * dt; c.z += c.vz * dt;
        if (c.life <= 0 || tallAt(c.x, c.z) || Math.abs(c.x) > HX || c.z < -10.4 || c.z > HZ) { ring(c.x, c.z, 0.9, 0xbfc5cc); CT.splice(k, 1); continue; }
        near(c.x, c.z, 0.9, s => { if (c.hit.has(s.i) || s.fall || s.hold) return; if (Math.hypot(s.x - c.x, s.z - c.z) < 0.7 * s.t.s) { c.hit.add(s.i); hurt(s, c.dmg, c.f, c.vx * 0.6, c.vz * 0.6); } });
        dum.position.set(c.x, Math.abs(Math.sin(T * 30 + k)) * 0.03, c.z); dum.rotation.set(0, c.a, 0); dum.scale.setScalar(1); dum.updateMatrix(); cartM.setMatrixAt(ki++, dum.matrix);
      }
      flush(cartM, ki);
      couponsStep(dt); bitsStep(dt);
      // blast rings fade out
      let fi = 0;
      for (let k = FX.length - 1; k >= 0; k--) { const e = FX[k]; e.t += dt / 0.4; if (e.t >= 1) { FX.splice(k, 1); continue; } accD.position.set(e.x, 0.06, e.z); accD.rotation.set(0, 0, 0); accD.scale.setScalar(e.r * (0.35 + 0.65 * e.t)); accD.updateMatrix(); fxM.setMatrixAt(fi, accD.matrix); fxM.setColorAt(fi++, col.copy(e.c).multiplyScalar(1 - e.t)); }
      flush(fxM, fi);
      // shutters and their pads
      for (const sh of SH) {
        dum.position.set(sh.x, 2.36, -10.75); dum.rotation.set(0, 0, 0); dum.scale.set(1, Math.max(0.02, sh.h), 1); dum.updateMatrix(); shutM.setMatrixAt(sh.i, dum.matrix);
        dum.position.set(sh.x, 0.025, PAD_Z); dum.scale.setScalar(1); dum.updateMatrix(); padM.setMatrixAt(sh.i, dum.matrix);
        padM.setColorAt(sh.i, sh.t > 0 ? PADC.hot : sh.cd > 0 ? PADC.cool : col.copy(PADC.ready).lerp(PADC.hot, Math.min(1, sh.hold) * (0.6 + 0.4 * Math.sin(T * 30))));
      }
      flush(shutM, SH.some(sh => sh.h > 0.03) ? 3 : 0); flush(padM, 3);

      F.forEach((f, i) => { dum.position.set(f.x, 0.035, f.z); dum.rotation.set(0, f.face, 0); dum.scale.setScalar(f.off ? 0.8 : 1); dum.updateMatrix(); puckM.setMatrixAt(i, dum.matrix); }); flush(puckM, n);
      for (const f of F) { f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.face; f.ch.root.visible = !(f.inv > 0 && f.inv < 3 && Math.floor(T * 14) % 2 === 0); f.ch.update(T, dt); }
      for (const k of crates) { k.m.rotation.y = T * 1.5; k.m.position.y = 0.5 + Math.sin(T * 3) * 0.1; }
      for (let k = puddles.length - 1; k >= 0; k--) if ((puddles[k].t -= dt) <= 0) dropPuddle(puddles[k]);

      aim(dt);
      // ----- the HUD -----
      put(el, 'ck', el.clock, phase === 'over' ? (won ? 'CLOSED' : fmt(CLOSE - T)) : fmt(CLOSE - (play ? T : 0))); el.sign.classList.toggle('low', play && CLOSE - T < 30);
      let inN = 0; for (const s of S) if (s.on && !s.fall && s.z > -10.5) inN++; if (inN !== shownIn) { shownIn = inN; el.inside.textContent = inN; }
      put(el, 'sk', el.stockN, stock); el.stock.classList.toggle('low', stock <= Math.max(3, STOCK * 0.2));
      for (let i = 0; i < n; i++) { const f = F[i], r = el.rows[i], h = Math.round(f.hp) / 100; if (h !== f.ui.h) { f.ui.h = h; r.children[1].firstChild.style.transform = `scaleX(${h})`; } put(f.ui, 'ko', r.children[3], f.ko); r.classList.toggle('down', f.down); r.classList.toggle('rest', !!f.off && !f.down); r.classList.toggle('pow', f.boost > 0 || f.jack > 0); }
    };

    function end(closed, how = '') {
      if (phase === 'over') return; phase = 'over'; won = closed; why = how; pt = ctx.test ? 1.2 : 4; for (const f of F) { if (f.gust) f.gust.visible = false; if (f.beam) f.beam.visible = false; f.task = null; }
      const lasted = Math.min(T, CLOSE), newBest = closed ? lasted > best + 0.5 || !best : lasted > best + 0.5; if (newBest) try { localStorage.setItem('ae-bf-best', String(Math.round(lasted))); } catch (e) { }
      const top = Math.max(...F.map(f => f.ko)), tops = F.filter(f => f.ko === top && top > 0), big = closed || (newBest && best > 0), crewSip = Math.floor(stolen / 8);
      const slayer = bossOut === 1 ? F.reduce((a, f) => f.bd > a.bd ? f : a, F[0]) : null; if (boss && boss.on && !boss.fall) { lane.visible = false; CP.length = 0; }
      if (closed) el.sign.firstElementChild.textContent = 'THE STORE IS';
      if (closed) for (const s of S) if (s.on && !s.fall) { s.slip = 99; }
      ctx.sfx('ding', 0.7, closed ? 1.2 : 0.6);
      title(closed ? 'THE STORE IS CLOSED' : why === 'sold' ? 'SOLD OUT' : 'The store fell', closed ? `${stock} of ${STOCK} TVs still in the store` : why === 'sold' ? `every TV was stolen after ${fmt(lasted)}` : `you lasted ${fmt(lasted)}${newBest ? ', a new crew best' : ''}`, pt, 1);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(3, f.downs) + crewSip + (bossOut === -1 ? 1 : 0), give: (tops.includes(f) ? (big ? 3 : 1) : 0) + (f === slayer ? 2 : 0), win: tops.includes(f), note: `Stopped ${f.ko} · ${RANKS[f.rank].name.toLowerCase()} · down ${f.downs}x${f === slayer ? ' · beat the boss' : ''}${crewSip ? ` · ${stolen} TVs gone` : ''}` }));
      G.headline = closed ? `The crew held the store until closing with ${stock} TVs left${tops.length ? `, ${tops.map(f => f.seat.name).join(' & ')} stopped the most` : ''}` : why === 'sold' ? `Sold out: every TV was stolen after ${fmt(lasted)}` : `The shoppers took the store after ${fmt(lasted)}${newBest ? ' (a new crew best)' : ''}`;
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: closed ? 'Store closed!' : why === 'sold' ? 'Sold out' : 'Overrun', body: `You stopped ${f.ko} shoppers, made ${RANKS[f.rank].name.toLowerCase()} and went down ${f.downs} time${f.downs === 1 ? '' : 's'}.` });
    }
    G.dispose = () => {
      for (const f of F) { f.ch.hold(null); f.ch.dispose(); f.prop.traverse(o => o.isMesh && o.geometry.dispose()); f.jackM.traverse(o => o.isMesh && o.geometry.dispose()); for (const t of [f.tag, f.help, f.rest]) if (t) { t.material.map.dispose(); t.material.dispose(); } }
      for (const k of crates) k.m.traverse(o => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } });
      for (const p of [...puddles]) dropPuddle(p);
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const m of inst) m.dispose();
      for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};
