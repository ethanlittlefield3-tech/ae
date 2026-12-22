// ---------- GOD'S EYE: one friend becomes the city's super computer; everyone else has to last until the clock runs out ----------
// The TV is the computer's own security feed of a downtown plaza at night. The OPERATOR flies a targeting eye with the
// stick and has four powers on cooldowns: an orbital LASER, a hacked CAR down one of the four roads, a CAGE of bollards
// that pops up out of the street, and a hunter DRONE. Everyone else runs (stick) and DASHES (button). A hit puts you DOWN;
// a friend who stands next to you for a moment REBOOTS you. Last until the clock runs out with anybody standing.
// A new operator each round. No physics engine: everyone is a circle. The whole city is two baked meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, AX = 12.5, AZ = 7, RAD = 0.42, RUN = 4.6, DASH_V = 13, DASH_T = 0.2, DASH_CD = 2.4, REV_T = 1.6, REV_R = 1.3, CUR_V = 12;
const ROADS = [{ h: true, c: -4.2 }, { h: true, c: 4.2 }, { h: false, c: -7 }, { h: false, c: 7 }], ROAD_W = 1.1;
const SOLID = [{ x: 0, z: 0, r: 1.45 }, { x: -3.6, z: -1.9, r: 0.65 }, { x: 3.6, z: 1.9, r: 0.65 }, { x: -10, z: -1.2, r: 0.6 }, { x: 10, z: 1.2, r: 0.6 }, { x: -10.4, z: 6.1, r: 0.5 }, { x: 3.6, z: -6.1, r: 0.6 }];
const ABIL = [
  { k: 'laser', name: 'LASER', sub: 'orbital strike', cd: 4.5, col: '#FF3D5A' },
  { k: 'car', name: 'CAR', sub: 'hack a car', cd: 6.5, col: '#FFB21F' },
  { k: 'cage', name: 'CAGE', sub: 'lock them in', cd: 9, col: '#B07CFF' },
  { k: 'drone', name: 'DRONE', sub: 'send a hunter', cd: 11, col: '#3FE7FF' },
];
const LASER_W = 1.15, LASER_R = 1.55, CAR_W = 1.0, CAR_V = 24, CAGE_R = 2.4, CAGE_T = 4.5, DRONE_V = 3.7, DRONE_LIFE = 7.5, DRONE_HIT = 0.75;
const SAY = {
  laser: ['ORBITAL STRIKE AUTHORISED', 'SATELLITE 7 IS LOOKING AT YOU', 'WARMING UP THE BIG LIGHT'],
  car: ['TRAFFIC CONTROL: COMPROMISED', 'SELF-DRIVING MODE: HOSTILE', 'THIS CAR HAS NO DRIVER AND NO BRAKES'],
  cage: ['STREET FURNITURE: ARMED', 'BOLLARDS DEPLOYED', 'YOU ARE NOW IN A SAFE ZONE (FOR US)'],
  drone: ['HUNTER DRONE LAUNCHED', 'DELIVERY DRONE REPURPOSED', 'A DRONE WANTS A WORD'],
  hit: n => [`${n}: TERMINATED`, `${n} HAS BEEN DEALT WITH`, `${n}: OFFLINE`, `SUBJECT ${n} NEUTRALISED`],
  rev: (a, b) => [`${a} REBOOTED ${b}`, `${b} IS BACK ONLINE (THANKS ${a})`, `${a} TURNED ${b} OFF AND ON AGAIN`],
  dash: ['EVASIVE MANOEUVRE LOGGED', 'SUBJECT IS QUICKER THAN PREDICTED'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default {
  id: 'godseye', title: "GOD'S EYE", color: '#FF3D7F', phoneBg: '#12050A', music: 'abduction', musicVol: 0.4,
  tagline: 'One of you just became the city\'s super computer. The rest of you are on its list.',
  tags: ['One vs the rest', 'Survive the clock', 'Everyone gets a turn'],
  story: 'Somebody plugged their phone into the city\'s brand new super computer to charge it, and now they ARE the super computer. It runs the traffic, the satellites, the bollards and every delivery drone downtown, and it has decided the rest of you are a problem. The police are on their way. Last that long.',
  how: ['One friend is GOD\'S EYE: the stick flies the targeting eye, USE fires the power it shows, NEXT swaps power.', 'Four powers, each on its own timer: LASER from orbit, a hacked CAR down a road, a CAGE of bollards, a hunter DRONE.', 'Everyone else: run with the stick, DASH out of trouble. Red on the ground means move.', 'Hit? You are DOWN. Stand next to a downed friend to REBOOT them. Anyone still up when the clock hits zero wins the round.'],
  phone: 'Runners: stick runs, DASH dodges. Stand by a downed friend to reboot them.\nGOD\'S EYE: stick aims, USE fires, NEXT swaps power.',
  drinks: 'Every hit is a sip (2 a round at most). GOD\'S EYE drinks 1 for every friend still standing at the end (3 at most).',
  wins: 'Most points: 2 for every round you finish standing, 1 for every reboot, and as GOD\'S EYE 1 for every hit and 3 for taking out everyone.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : clamp(ctx.opt('ger', Math.min(n, 3)), 1, n), LIMIT = Math.max(10, ctx.opt('get', 75)), INTRO = TEST ? 1.2 : 4;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080c); scene.fog = new THREE.Fog(0x05080c, 45, 90);
    const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 140);
    scene.add(new THREE.HemisphereLight(0xc4d6ff, 0x4a4660, 2.5));
    const sun = new THREE.DirectionalLight(0xe6eeff, 2.0); sun.position.set(-6, 20, 8); scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }; let fenceM = null;
    // (the security feed's cold look is in the lights and the paint: a filter on the whole picture greyed the players out)
    if (!TEST) for (const [nm, f] of [['ge-charge', 'kenney-scifi/forceField_000.ogg'], ['ge-boom', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['ge-pop', 'kenney-scifi/explosionCrunch_000.ogg'], ['ge-hack', 'kenney-scifi/computerNoise_000.ogg'], ['ge-thud', 'kenney-impact/impactSoft_heavy_004.ogg'], ['ge-win', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.7) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the plaza: paving, four roads with crossings, the geofence line, buildings round the edge -----
    {
      const W = AX * 2 + 10, H = AZ * 2 + 10, S = 32, c = document.createElement('canvas'); c.width = W * S; c.height = H * S; const x = c.getContext('2d');
      const X = v => (v + W / 2) * S, Z = v => (v + H / 2) * S;
      x.fillStyle = '#5d6266'; x.fillRect(0, 0, c.width, c.height);
      // paving slabs, a lighter plaza in the middle
      x.fillStyle = '#6c7175'; x.fillRect(X(-7 + ROAD_W), Z(-4.2 + ROAD_W), (14 - ROAD_W * 2) * S, (8.4 - ROAD_W * 2) * S);
      x.strokeStyle = '#00000026'; x.lineWidth = 1; for (let i = 0; i < W; i++) { x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, c.height); x.stroke(); } for (let i = 0; i < H; i++) { x.beginPath(); x.moveTo(0, i * S); x.lineTo(c.width, i * S); x.stroke(); }
      for (let i = 0; i < 3000; i++) { x.fillStyle = Math.random() < 0.5 ? '#ffffff0c' : '#0000001a'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2 + Math.random() * 5, 2 + Math.random() * 5); }
      // the plaza's ring of darker stone round the fountain
      x.fillStyle = '#4f5458'; x.beginPath(); x.arc(X(0), Z(0), 2.6 * S, 0, PI * 2); x.fill(); x.strokeStyle = '#7d8286'; x.lineWidth = 6; x.beginPath(); x.arc(X(0), Z(0), 2.6 * S, 0, PI * 2); x.stroke();
      // roads, then their lines, then the crossings
      x.fillStyle = '#26282b'; for (const r of ROADS) { if (r.h) x.fillRect(0, Z(r.c - ROAD_W), c.width, ROAD_W * 2 * S); else x.fillRect(X(r.c - ROAD_W), 0, ROAD_W * 2 * S, c.height); }
      x.fillStyle = '#d8b83a'; for (const r of ROADS) for (let i = -40; i < 40; i++) { if (r.h) { const a = i * 1.6; if (ROADS.some(o => !o.h && Math.abs(a - o.c) < ROAD_W + 0.8)) continue; x.fillRect(X(a), Z(r.c) - 2, 0.8 * S, 4); } else { const a = i * 1.6; if (ROADS.some(o => o.h && Math.abs(a - o.c) < ROAD_W + 0.8)) continue; x.fillRect(X(r.c) - 2, Z(a), 4, 0.8 * S); } }
      x.fillStyle = '#e8e8e2'; for (const a of ROADS.filter(r => r.h)) for (const b of ROADS.filter(r => !r.h)) for (const s of [-1, 1]) {
        for (let k = -3; k <= 3; k++) { x.fillRect(X(b.c + s * (ROAD_W + 0.45)) - 0.25 * S, Z(a.c + k * 0.3) - 3, 0.5 * S, 6); x.fillRect(X(b.c + k * 0.3) - 3, Z(a.c + s * (ROAD_W + 0.45)) - 0.25 * S, 6, 0.5 * S); }
      }
      // manholes and a painted "NO STOPPING"
      x.fillStyle = '#1c1d20'; for (const [mx, mz] of [[-2, -4.2], [9, 4.2], [-7, 1.5], [7, -2]]) { x.beginPath(); x.arc(X(mx), Z(mz), 0.32 * S, 0, PI * 2); x.fill(); }
      x.font = `900 ${0.55 * S}px Oxanium, sans-serif`; x.fillStyle = '#c9cbd0aa'; x.textAlign = 'center'; x.fillText('NO STOPPING', X(-11), Z(4.4) + 8); x.fillText('SLOW', X(7), Z(-6.2));
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, H)), keep(new THREE.MeshLambertMaterial({ map: tx }))); g.rotation.x = -PI / 2; scene.add(g);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(160, 120)), keep(new THREE.MeshLambertMaterial({ color: 0x202326 }))); out.rotation.x = -PI / 2; out.position.y = -0.02; scene.add(out);

      const city = new THREE.Group(), add = (...m) => city.add(...m);
      // the fountain, two kiosks, two planters with trees, a phone booth, a hot dog cart
      add(P(new THREE.CylinderGeometry(1.45, 1.55, 0.5, 24), 0x8d9296, [0, 0.25, 0]), P(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 24), 0x2e6f8e, [0, 0.48, 0]), P(new THREE.CylinderGeometry(0.22, 0.3, 1.2, 10), 0x8d9296, [0, 0.8, 0]), P(new THREE.CylinderGeometry(0.6, 0.2, 0.18, 14), 0x8d9296, [0, 1.4, 0]), P(new THREE.SphereGeometry(0.24, 10, 8), 0x9fd8ee, [0, 1.6, 0]));
      for (const [kx, kz, col] of [[-3.6, -1.9, 0x2f6fa8], [3.6, 1.9, 0xa8402f]]) add(P(new THREE.CylinderGeometry(0.6, 0.6, 1.6, 8), col, [kx, 0.8, kz]), P(new THREE.ConeGeometry(0.85, 0.45, 8), 0xe8e2d0, [kx, 1.82, kz]), P(new THREE.BoxGeometry(1.0, 0.6, 0.05), 0xeee6c8, [kx, 1.05, kz + 0.58]));
      for (const [tx2, tz] of [[-10, -1.2], [10, 1.2]]) add(P(new THREE.BoxGeometry(1.1, 0.45, 1.1), 0x7a7e82, [tx2, 0.22, tz]), P(new THREE.CylinderGeometry(0.1, 0.14, 1.4, 6), 0x4a3424, [tx2, 1.1, tz]), P(new THREE.SphereGeometry(0.85, 10, 8), 0x2c5a2e, [tx2, 2.1, tz], { s: [1, 0.85, 1] }));
      add(P(new THREE.BoxGeometry(0.8, 2.1, 0.8), 0xb02a2a, [-10.4, 1.05, 6.1]), P(new THREE.BoxGeometry(0.62, 1.4, 0.05), 0x9ab8c8, [-10.4, 1.15, 6.52]));
      add(P(new THREE.BoxGeometry(1.3, 0.8, 0.7), 0xd8d2c0, [3.6, 0.6, -6.1]), P(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 5), 0x888888, [3.6, 1.3, -6.1]), P(new THREE.ConeGeometry(0.9, 0.35, 8), 0xe0402a, [3.6, 2.1, -6.1]));
      for (const [wx, wz] of [[3.2, -5.85], [4.0, -5.85]]) add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10), 0x1a1a1a, [wx, 0.2, wz - 0.32], { r: [PI / 2, 0, 0] }));
      // street lamps along the roads, CCTV poles on every corner (the computer's eyes)
      for (const r of ROADS) for (let i = -2; i <= 2; i++) { const a = i * (r.h ? 5 : 3.4) + (r.h ? 2.5 : 1.7); if (Math.abs(a) > (r.h ? AX : AZ) + 3) continue; if (ROADS.some(o => o.h !== r.h && Math.abs(a - o.c) < ROAD_W + 0.9)) continue; const px = r.h ? a : r.c + ROAD_W + 0.35, pz = r.h ? r.c - ROAD_W - 0.35 : a; add(P(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 5), 0x3a3d42, [px, 1.3, pz]), P(new THREE.SphereGeometry(0.16, 8, 6), 0xfff0b0, [px, 2.65, pz])); }
      for (const a of ROADS.filter(r => r.h)) for (const b of ROADS.filter(r => !r.h)) { const px = b.c + ROAD_W + 0.5, pz = a.c - ROAD_W - 0.5; add(P(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5), 0x2a2c30, [px, 1.6, pz]), P(new THREE.BoxGeometry(0.5, 0.25, 0.25), 0xd8dade, [px - 0.2, 3.2, pz + 0.15], { r: [0.4, -0.7, 0] }), P(new THREE.SphereGeometry(0.06, 6, 4), 0xff2030, [px - 0.4, 3.22, pz + 0.3])); }
      // buildings: tall to the north, medium at the sides, low shopfronts to the south (the camera looks over them)
      const block = (x0, x1, z0, z1, hMin, hMax) => {
        for (let bx = x0; bx < x1 - 0.5;) { const w = Math.min(x1 - bx, 2.5 + rnd() * 3), d = z1 - z0, h = hMin + rnd() * (hMax - hMin), col = [0x4a4f58, 0x5a5048, 0x3d4652, 0x60646a, 0x4d4540][Math.floor(rnd() * 5)];
          add(P(new THREE.BoxGeometry(w - 0.2, h, d), col, [bx + w / 2, h / 2, (z0 + z1) / 2]), P(new THREE.BoxGeometry(w - 0.5, 0.12, d - 0.3), 0x2c2f34, [bx + w / 2, h + 0.06, (z0 + z1) / 2]));
          if (rnd() < 0.7) add(P(new THREE.BoxGeometry(0.7, 0.45, 0.6), 0x9aa0a6, [bx + w / 2 + (rnd() - 0.5) * (w - 1.2), h + 0.3, (z0 + z1) / 2 + (rnd() - 0.5) * (d - 1)]));
          if (rnd() < 0.35) add(P(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 8), 0x7a6a5a, [bx + w / 2 + (rnd() - 0.5) * (w - 1.2), h + 0.3, (z0 + z1) / 2 + (rnd() - 0.5) * (d - 1)]));
          bx += w;
        }
      };
      const xs = [[-AX - 14, -7 - ROAD_W - 0.6], [-7 + ROAD_W + 0.6, 7 - ROAD_W - 0.6], [7 + ROAD_W + 0.6, AX + 14]];
      for (const [x0, x1] of xs) { block(x0, x1, -AZ - 9, -AZ - 1.2, 5, 11); block(x0, x1, AZ + 1.2, AZ + 4, 0.8, 1.6); }
      for (const s of [-1, 1]) for (const [z0, z1] of [[-AZ + 0.2, -4.2 - ROAD_W - 0.6], [-4.2 + ROAD_W + 0.6, 4.2 - ROAD_W - 0.6], [4.2 + ROAD_W + 0.6, AZ - 0.2]]) { const xa = s < 0 ? -AX - 9 : AX + 1.2, xb = s < 0 ? -AX - 1.2 : AX + 9; for (let bz = z0; bz < z1 - 0.4;) { const d = Math.min(z1 - bz, 2 + rnd() * 2), h = 2.5 + rnd() * 4; add(P(new THREE.BoxGeometry(xb - xa, h, d - 0.2), [0x4a4f58, 0x3d4652, 0x55504a][Math.floor(rnd() * 3)], [(xa + xb) / 2, h / 2, bz + d / 2]), P(new THREE.BoxGeometry(xb - xa - 0.4, 0.1, d - 0.5), 0x2c2f34, [(xa + xb) / 2, h + 0.05, bz + d / 2])); bz += d; } }
      // parked cars along the far kerbs, outside the play area
      for (const [px, pz, r, col] of [[-15.5, -4.2 - 0.6, 0, 0x8a2a2a], [16, 4.2 + 0.6, 0, 0x2a5a8a], [-7 - 0.6, -10, PI / 2, 0xd8d8d0], [7 + 0.6, 9.5, PI / 2, 0x3a3a3a]]) add(P(new THREE.BoxGeometry(2, 0.55, 1), col, [px, 0.45, pz], { r: [0, r, 0] }), P(new THREE.BoxGeometry(1.1, 0.4, 0.9), 0x223038, [px, 0.9, pz], { r: [0, r, 0] }));
      bake(city, [], { shadows: false }); scene.add(city);
      // the geofence: a glowing line round the play area (nobody gets out)
      const fm = keep(new THREE.MeshBasicMaterial({ color: 0xff3d7f, transparent: true, opacity: 0.55, depthWrite: false }));
      const gs = [[0, -AZ, AX * 2, 0.08], [0, AZ, AX * 2, 0.08], [-AX, 0, 0.08, AZ * 2], [AX, 0, 0.08, AZ * 2]].map(([cx, cz, w, d]) => { const p = new THREE.PlaneGeometry(w, d); p.rotateX(-PI / 2); p.translate(cx, 0.03, cz); return p; });
      const fence = new THREE.Mesh(keep(mergeGeometries(gs)), fm); gs.forEach(p => p.dispose()); scene.add(fence); fenceM = fm;
    }

    // ----- the computer's toys: the eye, lasers, cars, a cage, drones -----
    const Z0 = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    const flat = (geo) => { geo.rotateX(-PI / 2); return geo; };
    const addM = (geo, mat, y = 0.05) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.visible = false; scene.add(m); return m; };
    const basic = (color, op = 1, add = false) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, forceSinglePass: true, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }));
    // the targeting eye
    const curM = basic(0x3fe7ff, 0.9), cur = new THREE.Group();
    { const gs = [new THREE.RingGeometry(0.9, 1.0, 40), new THREE.RingGeometry(0.16, 0.24, 16)]; for (let k = 0; k < 4; k++) { const g = new THREE.PlaneGeometry(0.08, 0.5); g.translate(0, 1.25, 0); g.rotateZ(k * PI / 2); gs.push(g); } const g = keep(mergeGeometries(gs)); gs.forEach(x => x.dispose()); g.rotateX(-PI / 2); cur.add(new THREE.Mesh(g, curM)); cur.position.y = 0.07; cur.visible = false; scene.add(cur); }
    // lasers: a warning ring, a red disc that fills, a thin beam that becomes a fat one, a scorch mark
    const ringG = keep(flat(new THREE.RingGeometry(LASER_R - 0.1, LASER_R, 40))), discG = keep(flat(new THREE.CircleGeometry(1, 32))), colG = keep(new THREE.CylinderGeometry(1, 1, 24, 16, 1, true));
    const LASERS = Array.from({ length: 3 }, () => ({ on: false, ring: addM(ringG, basic(0xff3d5a, 0.9)), disc: addM(discG, basic(0xff3d5a, 0.3)), col: addM(colG, basic(0xff8aa0, 0.5, true), 12), scorch: addM(discG, basic(0x0a0a0a, 0.6), 0.04) }));
    // cars: one baked mesh each, a red flashing lane under the warning
    const carGeo = () => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(2.3, 0.6, 1.15), 0xe8e8ea, [0, 0.5, 0]), P(new THREE.BoxGeometry(1.25, 0.5, 1.0), 0x1c2a34, [-0.15, 1.02, 0]), P(new THREE.BoxGeometry(0.3, 0.12, 0.9), 0x3fe7ff, [-0.1, 1.32, 0]), P(new THREE.BoxGeometry(0.06, 0.18, 0.3), 0xfff6c0, [1.16, 0.55, -0.38]), P(new THREE.BoxGeometry(0.06, 0.18, 0.3), 0xfff6c0, [1.16, 0.55, 0.38]), P(new THREE.BoxGeometry(0.06, 0.16, 0.3), 0xff2030, [-1.16, 0.55, -0.38]), P(new THREE.BoxGeometry(0.06, 0.16, 0.3), 0xff2030, [-1.16, 0.55, 0.38]), ...[[-0.75, -0.6], [-0.75, 0.6], [0.75, -0.6], [0.75, 0.6]].map(([wx, wz]) => P(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12), 0x161616, [wx, 0.28, wz], { r: [PI / 2, 0, 0] }))); bake(g, [], { shadows: false }); scene.add(g); g.visible = false; return g; };
    const laneG = keep(flat(new THREE.PlaneGeometry(1, 1)));
    const CARS = Array.from({ length: 2 }, () => ({ on: false, g: carGeo(), lane: addM(laneG, basic(0xff3d2a, 0.3, true), 0.04) }));
    // the cage: sixteen bollards and a ring
    const POSTS = 16, postM = keep(new THREE.MeshLambertMaterial({ color: 0xc8a8ff, emissive: 0x6a2aff, emissiveIntensity: 0.6 }));
    const posts = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.13, 0.15, 1.2, 8)), postM, POSTS); posts.frustumCulled = false; posts.visible = false; scene.add(posts);
    const cageRing = addM(keep(flat(new THREE.RingGeometry(CAGE_R - 0.06, CAGE_R + 0.06, 48))), basic(0xb07cff, 0.8, true), 0.05);
    let cage = null;
    // drones: a little quadcopter with a red eye, and its shadow
    const droneGeo = () => { const g = new THREE.Group(); g.add(P(new THREE.SphereGeometry(0.32, 12, 8), 0x2a2d33, [0, 0, 0], { s: [1, 0.55, 1] }), P(new THREE.SphereGeometry(0.12, 8, 6), 0xff2030, [0, -0.05, 0.27])); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4, ex = Math.cos(a) * 0.55, ez = Math.sin(a) * 0.55; g.add(P(new THREE.BoxGeometry(0.62, 0.06, 0.08), 0x3a3d42, [ex / 2, 0.02, ez / 2], { r: [0, -a, 0] }), P(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 14), 0x9aa0a8, [ex, 0.09, ez])); } bake(g, [], { shadows: false }); g.visible = false; scene.add(g); return g; };
    const DRONES = Array.from({ length: 2 }, () => ({ on: false, g: droneGeo() }));
    // round shadows under everyone and every drone (one draw call)
    const SH = n + DRONES.length, shadows = new THREE.InstancedMesh(keep(flat(new THREE.CircleGeometry(0.5, 16))), basic(0x000000, 0.4), SH); shadows.frustumCulled = false; shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shadows);
    for (let k = 0; k < SH; k++) shadows.setMatrixAt(k, Z0);

    // ----- the players: a body each (the operator's is hidden while they are the computer) -----
    const RED = new THREE.Color(0xff3d5a);
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(1.55); scene.add(ch.root);
      const tag = keep(ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.6 })); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const help = keep(ctx.nameTag('HELP!', '#FF3D5A', { scale: 1.3 })); help.position.y = ch.height + 1.0; help.visible = false; ch.root.add(help);
      const ring = new THREE.Mesh(keep(flat(new THREE.RingGeometry(0.56, 0.74, 28))), basic(ctx.color(seat), 0.85)); ring.position.y = 0.05; scene.add(ring); ring.userData.c = new THREE.Color(ctx.color(seat));
      return { i, seat, ch, tag, help, ring, role: 'run', x: 0, z: 0, h: 0, vx: 0, vz: 0, down: false, rev: 0, inv: 0, dashT: 0, dashCd: 0, helpT: 0, hits: 0, revives: 0, kos: 0, wipes: 0, standing: 0, rTake: 0, take: 0, pts: 0, side: 0, botA: rnd() * 6, lastMsg: '' };
    });
    const order = shuffle(players.map((_, i) => i), rnd);
    let T0 = 0, phase = 'intro', pt = 0, round = 0, tR = 0, op = null, sel = 0, cd = [0, 0, 0, 0], shake = 0, lastBeep = 99, over15 = false, sinceUse = 0, aiTgt = null, aiRe = 0, aiNext = 0, opMsg = '';
    const curP = { x: 0, z: 0, vx: 0, vz: 0 };
    const runners = () => F.filter(f => f !== op);
    const up = () => runners().filter(f => !f.down);

    // ----- the HUD: the computer's own interface -----
    hud.innerHTML = `<div class="ge-scan"></div><div class="ge-frame"><i></i><i></i><i></i><i></i></div>
      <div class="ge-top"><div class="ge-logo"><span class="ge-eye"><b></b></span><div><strong>GOD'S EYE</strong><small class="ge-op"></small></div></div>
      <div class="ge-clock"><small>SURVIVE</small><b>1:15</b></div><div class="ge-round"></div></div>
      <div class="ge-rec"><i></i>LIVE · CAM 01 · CITY HALL PLAZA</div>
      <div class="ge-abil">${ABIL.map(a => `<div class="ge-a" style="--ac:${a.col}"><b>${a.name}</b><small>${a.sub}</small><i></i></div>`).join('')}</div>
      <div class="ge-roster"></div><div class="ge-log"></div><div class="ge-card"></div><div class="ge-glitch"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { op: $('.ge-op'), clock: $('.ge-clock b'), clockBox: $('.ge-clock'), round: $('.ge-round'), abil: [...hud.querySelectorAll('.ge-a')], roster: $('.ge-roster'), log: $('.ge-log'), card: $('.ge-card'), glitch: $('.ge-glitch'), pupil: $('.ge-eye b') };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let logT = 0; const log = (t, hot) => { el.log.textContent = '> ' + t; el.log.className = 'ge-log pop' + (hot ? ' hot' : ''); void el.log.offsetWidth; logT = 3.4; };
    let cardT = 0; const card = (big, small, color) => { el.card.innerHTML = `<b style="color:${color || '#FF3D7F'}">${esc(big)}</b><small>${esc(small || '')}</small>`; el.card.className = 'ge-card on'; cardT = TEST ? 0.8 : 2.2; };
    const glitch = () => { el.glitch.classList.remove('on'); void el.glitch.offsetWidth; el.glitch.classList.add('on'); };
    const paintRoster = () => { el.roster.innerHTML = runners().map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.down ? 'down' : ''}">${esc(f.seat.name)}<b>${f.down ? ' DOWN' : ' OK'}</b></span>`).join(''); };

    const G = {
      scene, camera, done: false, results: [], headline: '', F, ABIL, cur: curP, LASERS, CARS, DRONES,
      get phase() { return phase; }, get round() { return round; }, get op() { return op ? F.indexOf(op) : -1; }, get sel() { return sel; }, get cd() { return cd; }, get tR() { return tR; }, get cage() { return cage; },
      ready: k => cd[typeof k === 'string' ? ABIL.findIndex(a => a.k === k) : k] <= 0,
      place(i, x, z) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; }, aim(x, z) { curP.x = x; curP.z = z; curP.vx = curP.vz = 0; },
      pick(k) { sel = typeof k === 'string' ? ABIL.findIndex(a => a.k === k) : k; opScreen(); }, use: (k, x, z) => { if (x != null) G.aim(x, z); G.pick(k); cd[sel] = 0; return use(); },
      knock: i => knock(F[i], 'laser'), skip() { tR = LIMIT; }, hold: false,
    };

    // ----- phones -----
    const runScreen = f => {
      if (f.down) ctx.screen(f.seat, { kind: 'stick', hint: 'DOWN: wait for a friend', buttons: [{ label: 'HELP!', sub: 'shout for a reboot' }] });
      else ctx.screen(f.seat, { kind: 'stick', hint: 'Run. Red on the ground means move.', buttons: [{ label: 'DASH', sub: 'dodge' }] });
    };
    let opKey = '';
    const opScreen = () => {
      if (!op) return; const a = ABIL[sel], nx = ABIL[(sel + 1) % ABIL.length], rd = cd[sel] <= 0, key = sel + ':' + rd; if (key === opKey) return; opKey = key;
      ctx.screen(op.seat, { kind: 'stick', hint: 'Aim the eye', theme: { acc: a.col }, buttons: [{ label: a.name, sub: rd ? 'READY: fire' : 'charging…' }, { label: 'NEXT', sub: nx.name }] });
    };
    const statusAll = () => { for (const f of runners()) { const msg = f.down ? 'DOWN · stand still, help is coming' : `SURVIVE · ${Math.max(0, Math.ceil(LIMIT - tR))}s`; if (msg !== f.lastMsg) { f.lastMsg = msg; ctx.status(f.seat, { msg }); } } };

    // ----- rounds -----
    function startRound() {
      round++; phase = 'intro'; pt = INTRO; tR = 0; over15 = false; lastBeep = 99; sinceUse = 0; aiTgt = null; aiNext = 0; hud.classList.remove('ge-hot');
      op = n === 1 ? null : F[order[(round - 1) % n]]; sel = 0; opKey = ''; cd = ABIL.map((_, k) => 1.2 + k * 0.6);
      for (const l of LASERS) killLaser(l); for (const c of CARS) killCar(c); for (const d of DRONES) killDrone(d); killCage();
      const rs = runners();
      rs.forEach((f, k) => { const a = k / rs.length * PI * 2 + 0.4, r = 3.4; Object.assign(f, { role: 'run', x: Math.cos(a) * r * 1.5, z: Math.sin(a) * r * 0.9, h: a, vx: 0, vz: 0, down: false, rev: 0, inv: 0, dashT: 0, dashCd: 0, helpT: 0, rTake: 0, lastMsg: '' }); circleOut(f, RAD); f.ch.root.visible = true; f.ring.visible = true; f.ch.st.move = 'stand'; runScreen(f); ctx.vibrate(f.seat, 120); });
      if (op) { op.role = 'op'; op.ch.root.visible = false; op.ring.visible = false; op.help.visible = false; opScreen(); ctx.status(op.seat, { msg: 'YOU ARE GOD\'S EYE · TAKE THEM OUT' }); }
      G.aim(0, -AZ + 1.5);
      el.op.innerHTML = op ? `OPERATOR <b style="color:${ctx.color(op.seat)}">${esc(op.seat.name)}</b>` : 'OPERATOR <b>AUTONOMOUS</b>';
      el.round.textContent = `ROUND ${round}/${ROUNDS}`; paintRoster(); el.card.className = 'ge-card';
      ctx.banner(`ROUND ${round}`, op ? `${op.seat.name} is the computer · everyone else: survive ${LIMIT} seconds` : `the computer runs itself · survive ${LIMIT} seconds`, TEST ? 0.8 : 3.2);
      log(op ? `NEW ADMINISTRATOR: ${op.seat.name.toUpperCase()}` : 'NO ADMINISTRATOR. RUNNING ON INSTINCT.', true); snd('ge-hack', 'ding', 0.6);
    }
    function endRound(why) {
      phase = 'over'; pt = TEST ? 1.5 : 4.5; hud.classList.remove('ge-hot');
      for (const l of LASERS) killLaser(l); for (const c of CARS) killCar(c); for (const d of DRONES) killDrone(d); killCage();
      const rs = runners(), st = rs.filter(f => !f.down);
      for (const f of st) { f.standing++; f.pts += 2; f.ch.st.move = 'cheer'; }
      for (const f of rs) f.take += Math.min(2, f.rTake);
      if (op) { op.take += Math.min(3, st.length); if (!st.length) { op.wipes++; op.pts += 3; } }
      ctx.banner(st.length ? (st.length === rs.length ? 'NOBODY WENT DOWN' : `${st.length > 3 ? st.length + ' MADE IT' : st.map(f => f.seat.name).join(' & ') + ' MADE IT'}`) : 'EVERYONE IS OFFLINE', why, pt);
      snd('ge-win', 'ding', 0.8);
      el.card.innerHTML = `<b>SCOREBOARD</b>${[...F].sort((a, b) => b.pts - a.pts).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${f.pts}</em></p>`).join('')}`; el.card.className = 'ge-card on board'; cardT = pt;
      for (const f of F) {
        const body = f === op ? `${f.kos} hits so far. ${st.length ? `${Math.min(3, st.length)} still standing: drink ${Math.min(3, st.length)}.` : 'You got everyone.'}` : f.down ? `Taken out. Drink ${Math.min(2, f.rTake)}.` : f.rTake ? `You made it (and got hit ${f.rTake}×: drink ${Math.min(2, f.rTake)}).` : 'You made it. Not a scratch.';
        ctx.screen(f.seat, { kind: 'wait', title: f === op ? 'Computer off' : f.down ? 'Offline' : 'You survived', body });
      }
    }
    function finish() {
      const best = Math.max(...F.map(f => f.pts)), top = F.filter(f => f.pts === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.standing ? `survived ${f.standing}×` : '', f.revives ? `rebooted ${f.revives}` : '', f.kos ? `${f.kos} hit${f.kos === 1 ? '' : 's'} as the eye` : '', f.hits ? `went down ${f.hits}×` : ''].filter(Boolean).join(' · ') || 'kept their head down' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} beat${top.length > 1 ? '' : 's'} the machine` : 'The machine wins';
      G.done = true;
    }

    // ----- the powers -----
    function use() {
      if (phase !== 'hunt' || cd[sel] > 0) return false;
      const a = ABIL[sel], x = curP.x, z = curP.z; let ok = false;
      if (a.k === 'laser') { const l = LASERS.find(l => !l.on); if (l) { Object.assign(l, { on: true, st: 'warn', t: 0, x, z }); ok = true; snd('ge-charge', 'buzz', 0.5); ctx.tone({ type: 'sine', f0: 300, f1: 1400, dur: LASER_W, vol: 0.08 }); } }
      else if (a.k === 'car') {
        const c = CARS.find(c => !c.on); if (c) {
          let best = ROADS[0], bd = 1e9; for (const r of ROADS) { const d = Math.abs((r.h ? z : x) - r.c); if (d < bd) { bd = d; best = r; } }
          const L = (best.h ? AX : AZ) + 5, sgn = rnd() < 0.5 ? 1 : -1; Object.assign(c, { on: true, st: 'warn', t: 0, r: best, sgn, pos: -sgn * L, L });
          c.lane.position.set(best.h ? 0 : best.c, 0.04, best.h ? best.c : 0); c.lane.scale.set(best.h ? AX * 2 + 2 : ROAD_W * 2, 1, best.h ? ROAD_W * 2 : AZ * 2 + 2); c.lane.visible = true;
          ok = true; snd('ge-hack', 'buzz', 0.5); for (let k = 0; k < 2; k++) ctx.tone({ type: 'square', f0: 440, f1: 440, dur: 0.18, vol: 0.05, at: k * 0.3 });
        }
      } else if (a.k === 'cage') {
        cage = { x, z, t: 0 }; for (const f of runners()) f.side = Math.hypot(f.x - x, f.z - z) < CAGE_R ? 1 : -1;
        cageRing.position.set(x, 0.05, z); cageRing.visible = true; posts.visible = true; ok = true; snd('ge-thud', 'thud', 0.8); ctx.tone({ type: 'sawtooth', f0: 90, f1: 200, dur: 0.3, vol: 0.1 });
      } else if (a.k === 'drone') {
        const d = DRONES.find(d => !d.on); if (d) { Object.assign(d, { on: true, t: 0, x, z, vx: 0, vz: 0, y: 6 }); ok = true; snd('ge-hack', 'buzz', 0.5); }
      }
      if (!ok) return false;
      const mul = 1 - 0.35 * Math.min(1, tR / LIMIT); cd[sel] = a.cd * mul * (TEST ? 0.5 : 1); sinceUse = 0;
      log(pickOf(SAY[a.k])); opScreen(); return true;
    }
    function knock(f, how) {
      if (!f || f.down || f.inv > 0 || f === op || phase !== 'hunt') return false;
      f.down = true; f.rev = 0; f.hits++; f.rTake++; f.dashT = 0; f.vx = f.vz = 0; if (op) { op.kos++; op.pts++; }
      f.ch.st.move = 'sit'; shake = Math.max(shake, 0.5); glitch(); ctx.vibrate(f.seat, 500); snd('ge-thud', 'thud', 0.9);
      log(pickOf(SAY.hit(f.seat.name.toUpperCase())), true); card('OFFLINE', `${f.seat.name} · ${how}`, ctx.color(f.seat)); runScreen(f); f.lastMsg = ''; paintRoster();
      if (op) ctx.status(op.seat, { msg: `GOD'S EYE · ${op.kos} HIT${op.kos === 1 ? '' : 'S'}` });
      if (!up().length) endRound('the computer took out everyone');
      return true;
    }
    function killLaser(l) { l.on = false; l.ring.visible = l.disc.visible = l.col.visible = false; if (!l.scT) l.scorch.visible = false; }
    function killCar(c) { c.on = false; c.g.visible = false; c.lane.visible = false; }
    function killDrone(d) { d.on = false; d.g.visible = false; }
    function killCage() { cage = null; posts.visible = false; cageRing.visible = false; }
    function stepPowers(dt) {
      for (const l of LASERS) {
        if (l.scT > 0) { l.scT -= dt; l.scorch.material.opacity = Math.min(0.6, l.scT * 0.3); if (l.scT <= 0) l.scorch.visible = false; }
        if (!l.on) continue; l.t += dt;
        if (l.st === 'warn') {
          const k = Math.min(1, l.t / LASER_W); l.ring.visible = l.disc.visible = l.col.visible = true;
          l.ring.position.set(l.x, 0.06, l.z); l.ring.material.opacity = 0.6 + Math.sin(T0 * 30) * 0.3; l.disc.position.set(l.x, 0.05, l.z); l.disc.scale.setScalar(Math.max(0.01, k * LASER_R)); l.col.position.set(l.x, 12, l.z); l.col.scale.set(0.05, 1, 0.05); l.col.material.opacity = 0.25 + k * 0.3;
          if (l.t >= LASER_W) { l.st = 'boom'; l.t = 0; shake = Math.max(shake, 0.6); snd('ge-boom', 'thud', 1); ctx.tone({ type: 'sawtooth', f0: 160, f1: 40, dur: 0.6, vol: 0.14 });
            for (const f of runners()) if (Math.hypot(f.x - l.x, f.z - l.z) < LASER_R + RAD * 0.5) knock(f, 'orbital laser');
            l.scorch.position.set(l.x, 0.04, l.z); l.scorch.scale.setScalar(LASER_R); l.scorch.visible = true; l.scT = 3; }
        } else {
          const k = l.t / 0.4; l.ring.visible = l.disc.visible = false; l.col.scale.set(LASER_R * (1 - k * 0.6), 1, LASER_R * (1 - k * 0.6)); l.col.material.opacity = 0.9 * (1 - k);
          if (k >= 1) killLaser(l);
        }
      }
      for (const c of CARS) {
        if (!c.on) continue; c.t += dt;
        if (c.st === 'warn') { c.lane.material.opacity = 0.18 + (Math.sin(T0 * 22) > 0 ? 0.3 : 0); if (c.t >= 1.0) { c.st = 'go'; c.g.visible = true; ctx.tone({ type: 'sawtooth', f0: 520, f1: 470, dur: 0.5, vol: 0.06 }); } }
        else {
          c.pos += c.sgn * CAR_V * dt; c.lane.material.opacity = 0.15;
          const r = c.r; c.g.position.set(r.h ? c.pos : r.c + c.sgn * 0.45, 0, r.h ? r.c - c.sgn * 0.45 : c.pos); c.g.rotation.y = r.h ? (c.sgn > 0 ? 0 : PI) : (c.sgn > 0 ? -PI / 2 : PI / 2);
          for (const f of runners()) { const along = r.h ? f.x : f.z, perp = (r.h ? f.z : f.x) - r.c; if (Math.abs(perp) < CAR_W + RAD && Math.abs(along - c.pos) < 1.3) knock(f, 'hit by a hacked car'); }
          if (c.sgn * c.pos > c.L) killCar(c);
        }
      }
      if (cage) {
        cage.t += dt; const rise = Math.min(1, cage.t / 0.25) * (cage.t > CAGE_T - 0.3 ? Math.max(0, (CAGE_T - cage.t) / 0.3) : 1);
        for (let k = 0; k < POSTS; k++) { const a = k / POSTS * PI * 2; posts.setMatrixAt(k, M.compose(v3.set(cage.x + Math.cos(a) * CAGE_R, -0.6 + rise * 1.2, cage.z + Math.sin(a) * CAGE_R), q.identity(), s3.set(1, 1, 1))); }
        posts.instanceMatrix.needsUpdate = true; cageRing.material.opacity = 0.5 + Math.sin(T0 * 8) * 0.3;
        if (cage.t >= CAGE_T) killCage();
      }
      for (const d of DRONES) {
        if (!d.on) continue; d.t += dt; d.y += (1.6 - d.y) * Math.min(1, dt * 3);
        const live = up(); let tg = null, bd = 1e9; for (const f of live) { const dd = Math.hypot(f.x - d.x, f.z - d.z); if (dd < bd) { bd = dd; tg = f; } }
        if (tg && d.t > 0.5) { const dx = tg.x - d.x, dz = tg.z - d.z, dd = Math.hypot(dx, dz) || 1; d.vx += (dx / dd * DRONE_V - d.vx) * Math.min(1, dt * 2.5); d.vz += (dz / dd * DRONE_V - d.vz) * Math.min(1, dt * 2.5); }
        d.x += d.vx * dt; d.z += d.vz * dt;
        d.g.visible = true; d.g.position.set(d.x, d.y + Math.sin(T0 * 6) * 0.08, d.z); d.g.rotation.y += dt * 2; d.g.rotation.x = d.vz * 0.06; d.g.rotation.z = -d.vx * 0.06;
        if (tg && d.y < 2.2 && bd < DRONE_HIT && knock(tg, 'caught by a drone')) { killDrone(d); snd('ge-pop', 'thud', 0.8); continue; }
        if (d.t >= DRONE_LIFE) { killDrone(d); snd('ge-pop', 'thud', 0.4); }
      }
    }

    // ----- moving people -----
    function circleOut(o, r) {
      for (const s of SOLID) { const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > 1e-4) { o.x = s.x + dx / d * m; o.z = s.z + dz / d * m; } }
      if (cage && o.side) { const dx = o.x - cage.x, dz = o.z - cage.z, d = Math.hypot(dx, dz) || 1e-4; if (o.side > 0 && d > CAGE_R - r) { o.x = cage.x + dx / d * (CAGE_R - r); o.z = cage.z + dz / d * (CAGE_R - r); } else if (o.side < 0 && d < CAGE_R + r) { o.x = cage.x + dx / d * (CAGE_R + r); o.z = cage.z + dz / d * (CAGE_R + r); } }
      o.x = clamp(o.x, -AX + r, AX - r); o.z = clamp(o.z, -AZ + r, AZ - r);
    }
    // bots: run from red things and drones, go and reboot friends, dash when it is close
    function botRun(f) {
      let ax = 0, az = 0, fear = 0;
      const push = (dx, dz, w) => { const d = Math.hypot(dx, dz) || 1e-3; ax += dx / d * w; az += dz / d * w; fear = Math.max(fear, w); };
      for (const l of LASERS) if (l.on && l.st === 'warn') { const d = Math.hypot(f.x - l.x, f.z - l.z); if (d < LASER_R + 1.6) push(f.x - l.x, f.z - l.z, 2.5); }
      for (const c of CARS) if (c.on) { const perp = (c.r.h ? f.z : f.x) - c.r.c; if (Math.abs(perp) < CAR_W + 1.4) push(c.r.h ? 0 : Math.sign(perp || 1), c.r.h ? Math.sign(perp || 1) : 0, 2.2); }
      for (const d of DRONES) if (d.on) { const dd = Math.hypot(f.x - d.x, f.z - d.z); if (dd < 5) push(f.x - d.x, f.z - d.z, 1.6 * (1 - dd / 6)); }
      { const dd = Math.hypot(f.x - curP.x, f.z - curP.z); if (dd < 2.6) push(f.x - curP.x, f.z - curP.z, 0.6); }
      if (fear < 1.5) { const fr = runners().filter(o => o.down).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]; if (fr && Math.hypot(fr.x - f.x, fr.z - f.z) < 10) { const dx = fr.x - f.x, dz = fr.z - f.z, d = Math.hypot(dx, dz); if (d > 0.7) { ax += dx / d * 1.2; az += dz / d * 1.2; } } else { ax += Math.sin(T0 * 0.6 + f.botA) * 0.5 - f.x * 0.04; az += Math.cos(T0 * 0.5 + f.botA * 1.3) * 0.5 - f.z * 0.06; } }
      const m = Math.hypot(ax, az); if (m < 0.15) return { x: 0, y: 0, press: false };
      return { x: ax / Math.max(1, m), y: -az / Math.max(1, m), press: fear > 2 && f.dashCd <= 0 && Math.random() < 0.3 };
    }
    // the computer on its own (one player, or a bot operator): hunts whoever is standing, leads them a little
    function autopilot(dt) {
      if ((aiRe -= dt) <= 0 || !aiTgt || aiTgt.down) { aiRe = 2.5 + rnd() * 2; const live = up(); aiTgt = live.length ? live[Math.floor(rnd() * live.length)] : null; }
      if (!aiTgt) return { x: 0, y: 0, use: false };
      const lead = ABIL[sel].k === 'laser' ? 0.9 : 0.4, tx = aiTgt.x + aiTgt.vx * lead, tz = aiTgt.z + aiTgt.vz * lead, dx = tx - curP.x, dz = tz - curP.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(1, d / 1.5);
      // pick a power that is ready (a car only if they are near a road; a cage if two or more are close together)
      if ((aiNext -= dt) <= 0) { aiNext = 0.6; const near = up().filter(o => Math.hypot(o.x - curP.x, o.z - curP.z) < CAGE_R).length, onRoad = ROADS.some(r => Math.abs((r.h ? aiTgt.z : aiTgt.x) - r.c) < 1.6);
        const want = ABIL.map((a, k) => k).filter(k => cd[k] <= 0 && (ABIL[k].k !== 'car' || onRoad) && (ABIL[k].k !== 'cage' || near >= 2 || rnd() < 0.2)); if (want.length && !want.includes(sel)) { sel = want[Math.floor(rnd() * want.length)]; opScreen(); } }
      return { x: dx / d * sp, y: -dz / d * sp, use: d < 1.3 && cd[sel] <= 0 && sinceUse > (TEST ? 1.2 : 1.5) };
    }

    // the city's camera zooms in on the runners and the eye, and out again when they spread
    const shot = framer(camera, { pitch: 1.12, side: 0.84, top: 0.7, bottom: 0.68, out: 4, into: 0.9, pan: 2.4, max: 32 });
    function fitCam(dt) {
      shot.clear();
      for (const f of F) if (f !== op) { shot.add(f.x - 0.6, 0, f.z + 0.6); shot.add(f.x + 0.6, 2.9, f.z); }
      if (phase === 'hunt') { shot.add(curP.x - 1.2, 0, curP.z); shot.add(curP.x + 1.2, 0, curP.z); }
      shot.aim(dt, { near: 21, far: 52, cx: 6, cz0: -3.4, cz1: 3, shake });
    }
    G.resize = () => fitCam(0);

    G.update = dt => {
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt * 1.5); sinceUse += dt;
      if ((logT -= dt) <= 0) el.log.classList.remove('pop');
      if ((cardT -= dt) <= 0) el.card.classList.remove('on');
      if (phase === 'intro') { if (pt <= 0) { phase = 'hunt'; ctx.banner('SURVIVE', 'the computer is online', TEST ? 0.6 : 1.4); log('ALL SYSTEMS ONLINE. HELLO.', true); ctx.tone({ type: 'sine', f0: 80, f1: 600, dur: 1.2, vol: 0.12 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const hunting = phase === 'hunt';
      if (hunting && !G.hold) {
        tR += dt; for (let k = 0; k < cd.length; k++) { const was = cd[k]; cd[k] = Math.max(0, cd[k] - dt); if (was > 0 && cd[k] <= 0 && k === sel) opScreen(); }
        const left = LIMIT - tR;
        if (left <= 15 && !over15) { over15 = true; hud.classList.add('ge-hot'); log('OVERCLOCKING. 15 SECONDS TO THE POLICE.', true); ctx.banner('OVERCLOCK', 'everything recharges faster', TEST ? 0.5 : 1.4); }
        if (over15) for (let k = 0; k < cd.length; k++) cd[k] = Math.max(0, cd[k] - dt * 0.5);
        if (left <= 10 && Math.ceil(left) !== lastBeep && left > 0) { lastBeep = Math.ceil(left); ctx.tone({ type: 'square', f0: 1000, f1: 1000, dur: 0.05, vol: 0.05 }); }
        if (tR >= LIMIT) endRound('the police turned the computer off');
      }
      // the operator's eye
      if (hunting) {
        let sx = 0, sy = 0, fire = false, next = false;
        if (!op || op.seat.bot) { const a = autopilot(dt); sx = a.x; sy = a.y; fire = a.use; } else { const k = ctx.ctl(op.seat); sx = k.x; sy = k.y; fire = k.pressed(0); next = k.pressed(1); }
        curP.vx += (sx * CUR_V - curP.vx) * Math.min(1, dt * 12); curP.vz += (-sy * CUR_V - curP.vz) * Math.min(1, dt * 12);
        curP.x = clamp(curP.x + curP.vx * dt, -AX, AX); curP.z = clamp(curP.z + curP.vz * dt, -AZ, AZ);
        if (next) { sel = (sel + 1) % ABIL.length; opScreen(); ctx.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.06, vol: 0.05 }); }
        if (fire && !use() && op && !op.seat.bot) ctx.tone({ type: 'square', f0: 200, f1: 150, dur: 0.1, vol: 0.05 });
      }
      cur.visible = hunting; cur.position.set(curP.x, 0.07, curP.z); cur.rotation.y = T0 * 0.8; curM.color.set(cd[sel] <= 0 ? ABIL[sel].col : '#6a7a80'); cur.scale.setScalar(cd[sel] <= 0 ? 1 + Math.sin(T0 * 8) * 0.06 : 0.85);
      if (!G.hold) stepPowers(dt);
      // the runners
      for (const f of runners()) {
        const k = ctx.ctl(f.seat), b = f.seat.bot && hunting ? botRun(f) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, press = b ? b.press : k.pressed(0);
        f.inv = Math.max(0, f.inv - dt); f.dashCd -= dt; f.helpT -= dt;
        if (!hunting) { f.vx = f.vz = 0; }
        else if (f.down) {
          if (press && f.helpT <= 0) { f.helpT = 1.5; ctx.tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.15, vol: 0.06 }); }
          // a friend standing next to you reboots you
          const helper = up().find(o => Math.hypot(o.x - f.x, o.z - f.z) < REV_R);
          if (helper) f.rev += dt; else f.rev = Math.max(0, f.rev - dt * 0.5);
          if (f.rev >= REV_T) { f.down = false; f.rev = 0; f.inv = 1.6; f.ch.st.move = 'stand'; helper.revives++; helper.pts++; log(pickOf(SAY.rev(helper.seat.name.toUpperCase(), f.seat.name.toUpperCase()))); ctx.vibrate(f.seat, 200); ctx.tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.3, vol: 0.08 }); runScreen(f); f.lastMsg = ''; paintRoster(); }
        } else {
          const m = Math.min(1, Math.hypot(sx, sy));
          if (press && f.dashCd <= 0 && m > 0.1) { f.dashT = DASH_T; f.dashCd = DASH_CD; f.vx = sx / m * DASH_V; f.vz = -sy / m * DASH_V; ctx.tone({ type: 'sine', f0: 600, f1: 200, dur: 0.12, vol: 0.05 }); f.ch.st.squash = 0.5; }
          if (f.dashT > 0) f.dashT -= dt;
          else { f.vx += (sx * RUN - f.vx) * Math.min(1, dt * 15); f.vz += (-sy * RUN - f.vz) * Math.min(1, dt * 15); }
          if (m > 0.15) f.h = Math.atan2(sx, -sy);
          f.ch.st.move = f.dashT > 0 ? 'duck' : m > 0.15 ? 'run' : 'stand'; f.ch.st.rate = 13;
          f.x += f.vx * dt; f.z += f.vz * dt;
        }
        circleOut(f, RAD);
      }
      // runners push each other apart
      const live = runners();
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      let si = 0;
      for (const f of F) {
        if (f === op) continue;
        f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.h; f.ch.update(T0, dt); f.ch.root.visible = !(f.inv > 0 && Math.floor(T0 * 12) % 2);
        f.help.visible = f.down && f.helpT > 0;
        f.ring.position.set(f.x, 0.05, f.z);
        if (f.down) { f.ring.material.color.copy(RED); f.ring.scale.setScalar(1.6 - f.rev / REV_T * 0.9 + Math.sin(T0 * 7) * 0.08); } else { f.ring.material.color.copy(f.ring.userData.c); f.ring.scale.setScalar(1); }
        shadows.setMatrixAt(si++, M.compose(v3.set(f.x, 0.03, f.z), q.identity(), s3.set(1.1, 1, 1.1)));
      }
      for (const d of DRONES) shadows.setMatrixAt(si++, d.on ? M.compose(v3.set(d.x, 0.03, d.z), q.identity(), s3.set(1.2, 1, 1.2)) : Z0);
      while (si < SH) shadows.setMatrixAt(si++, Z0);
      shadows.instanceMatrix.needsUpdate = true;
      fenceM.opacity = 0.4 + Math.sin(T0 * 3) * 0.15;
      // the HUD: the clock, the four powers' charge, the eye looking where the cursor is
      const left = Math.max(0, Math.ceil(hunting ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.clockBox.classList.toggle('hot', hunting && left <= 10);
      el.abil.forEach((e, k) => { const a = ABIL[k], p = cd[k] <= 0 ? 1 : 1 - cd[k] / a.cd; e.style.setProperty('--p', clamp(p, 0, 1).toFixed(3)); e.classList.toggle('sel', k === sel); e.classList.toggle('rd', cd[k] <= 0); });
      el.pupil.style.transform = `translate(${(curP.x / AX * 40).toFixed(1)}%, ${(curP.z / AZ * 40).toFixed(1)}%)`;
      if (hunting && Math.floor(T0) !== Math.floor(T0 - dt)) statusAll();
      fitCam(dt);
    };
    G.dispose = () => { for (const f of F) { f.ch.dispose(); } scene.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.userData.baked) o.geometry.dispose(); }); posts.dispose(); shadows.dispose(); for (const o of own) { if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } else if (o.dispose) o.dispose(); } };
    startRound(); fitCam(0);
    return G;
  },
};
