// ---------- GOD'S EYE: one friend becomes the city's super computer; everyone else has to last until the clock runs out ----------
// The TV is the computer's own security feed of a downtown plaza at night. The OPERATOR flies a targeting eye with the
// stick and has four powers on cooldowns: an orbital LASER, a hacked CAR down one of the four roads, a CAGE of bollards
// that pops up out of the street, and a hunter DRONE. Everyone else runs (stick) and DASHES (button). A hit puts you DOWN:
// crawl to a friend, who REBOOTS you by standing next to you for a moment. Last until the clock runs out.
// Everybody is the computer once, so the more friends, the shorter a round. A crew of one or two runners has spare lives
// (SPARES), or a round would be over at the first hit. An operator who is asleep or does nothing hands the city to the
// autopilot, whose hits are nobody's points. No physics engine: everyone is a circle. The whole city is two baked meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';
import { glowTex, halos, motes } from '../dress.js';
import { softPuffs } from '../puffs.js';

const PI = Math.PI, AX = 12.5, AZ = 7, RAD = 0.42, RUN = 4.6, DASH_V = 13, DASH_T = 0.2, DASH_CD = 2.2, REV_R = 1.3, CUR_V = 12, CRAWL = 1.1, NAP = 9;
const SECS = [45, 45, 45, 60, 50, 42, 36, 32], SPARES = [0, 2, 1]; // seconds in a round by how many play; spare lives by how many run
const ROADS = [{ h: true, c: -4.2 }, { h: true, c: 4.2 }, { h: false, c: -7 }, { h: false, c: 7 }], ROAD_W = 1.1;
const SOLID = [{ x: 0, z: 0, r: 1.45 }, { x: -3.6, z: -1.9, r: 0.65 }, { x: 3.6, z: 1.9, r: 0.65 }, { x: -10, z: -1.2, r: 0.6 }, { x: 10, z: 1.2, r: 0.6 }, { x: -10.4, z: 6.1, r: 0.5 }, { x: 3.6, z: -6.1, r: 0.6 }];
const ABIL = [
  { k: 'laser', name: 'LASER', sub: 'orbital strike', cd: 4.5, col: '#FF3D5A' },
  { k: 'car', name: 'CAR', sub: 'hack a car', cd: 6.5, col: '#FFB21F' },
  { k: 'cage', name: 'CAGE', sub: 'lock them in', cd: 9, col: '#B07CFF' },
  { k: 'drone', name: 'DRONE', sub: 'send a hunter', cd: 11, col: '#3FE7FF' },
];
const LASER_W = 1.15, LASER_R = 1.55, CAR_W = 0.95, CAR_T = 0.9, CAR_L = 1.65, CAR_V = 24, CAGE_R = 2.4, CAGE_T = 4.5, DRONE_V = 5.2, DRONE_TURN = 1.7, DRONE_LIFE = 7, DRONE_HIT = 0.8;
const SAY = {
  laser: ['ORBITAL STRIKE AUTHORISED', 'SATELLITE 7 IS LOOKING AT YOU', 'WARMING UP THE BIG LIGHT'],
  car: ['TRAFFIC CONTROL: COMPROMISED', 'SELF-DRIVING MODE: HOSTILE', 'THIS CAR HAS NO DRIVER AND NO BRAKES'],
  cage: ['STREET FURNITURE: ARMED', 'BOLLARDS DEPLOYED', 'YOU ARE NOW IN A SAFE ZONE (FOR US)'],
  drone: ['HUNTER DRONE LAUNCHED', 'DELIVERY DRONE REPURPOSED', 'A DRONE WANTS A WORD'],
  hit: n => [`${n}: TERMINATED`, `${n} HAS BEEN DEALT WITH`, `${n}: OFFLINE`, `SUBJECT ${n} NEUTRALISED`],
  rev: (a, b) => [`${a} REBOOTED ${b}`, `${b} IS BACK ONLINE (THANKS ${a})`, `${a} TURNED ${b} OFF AND ON AGAIN`],
  own: ['DRONE LOST TO FRIENDLY FIRE', 'THAT WAS OUR DRONE', 'DRONE DESTROYED. BY US.'],
  spare: n => [`${n} HAD A BACKUP`, `${n}: RESTORED FROM BACKUP`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default {
  id: 'godseye', title: "GOD'S EYE", color: '#FF3D7F', phoneBg: '#12050A', music: 'abduction', musicVol: 0.4,
  tagline: 'One of you just became the city\'s super computer. The rest of you are on its list.',
  tags: ['One vs the rest', 'Survive the clock', 'Everyone gets a turn'],
  story: 'Somebody plugged their phone into the city\'s brand new super computer to charge it, and now they ARE the super computer. It runs the traffic, the satellites, the bollards and every delivery drone downtown, and it has decided the rest of you are a problem. The police are on their way. Last that long.',
  how: ['One friend is GOD\'S EYE: the stick flies the targeting eye, USE fires the power it shows, NEXT swaps power.', 'Four powers, each on its own timer: LASER from orbit, a hacked CAR down a road, a CAGE of bollards, a hunter DRONE.', 'Everyone else: run with the stick, DASH out of trouble. Red on the ground means move.', 'Hit? You are DOWN. Stand next to a downed friend to REBOOT them. Anyone still up when the clock hits zero scores.'],
  phone: 'Runners: stick runs, DASH dodges. Stand by a downed friend to reboot them.\nGOD\'S EYE: stick aims, USE fires, NEXT swaps power.',
  drinks: 'Still DOWN when the round ends: 1 sip. GOD\'S EYE: 1 sip for every 2 friends still standing.',
  wins: 'Most points. Finish a round standing: 2. Reboot a friend: 1. As GOD\'S EYE: 1 a hit, 3 more for taking out everyone.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const there = s => s.bot || s.kb || s.on !== false; // (a phone that is asleep gets no turn as the computer)
    const ROUNDS = n === 1 ? 1 : clamp(ctx.opt('ger', Math.max(1, players.filter(there).length)), 1, n), LIMIT = Math.max(10, ctx.opt('get', SECS[Math.min(n, 7)])), INTRO = TEST ? 1.2 : 3.4, HOT = Math.min(15, LIMIT / 3);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080c); scene.fog = new THREE.Fog(0x05080c, 45, 90);
    const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 140);
    scene.add(new THREE.HemisphereLight(0xc4d6ff, 0x4a4660, 2.5));
    const sun = new THREE.DirectionalLight(0xe6eeff, 2.0); sun.position.set(-6, 20, 8); scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }; let fenceM = null, spray = null;
    // (the security feed's cold look is in the lights and the paint: a filter on the whole picture greyed the players out)
    if (!TEST) for (const [nm, f] of [['ge-charge', 'kenney-scifi/forceField_000.ogg'], ['ge-boom', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['ge-pop', 'kenney-scifi/explosionCrunch_000.ogg'], ['ge-hack', 'kenney-scifi/computerNoise_000.ogg'], ['ge-thud', 'kenney-impact/impactSoft_heavy_004.ogg'], ['ge-win', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.7) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the plaza: paving, four roads with crossings, the geofence line, buildings round the edge -----
    {
      const W = AX * 2 + 10, H = AZ * 2 + 10, S = 32, c = document.createElement('canvas'); c.width = W * S; c.height = H * S; const x = c.getContext('2d');
      const X = v => (v + W / 2) * S, Z = v => (v + H / 2) * S;
      x.fillStyle = '#3a414c'; x.fillRect(0, 0, c.width, c.height);
      // paving slabs, a lighter plaza in the middle
      x.fillStyle = '#4a525f'; x.fillRect(X(-7 + ROAD_W), Z(-4.2 + ROAD_W), (14 - ROAD_W * 2) * S, (8.4 - ROAD_W * 2) * S);
      x.strokeStyle = '#00000040'; x.lineWidth = 1.5; for (let i = 0; i < W; i++) { x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, c.height); x.stroke(); } for (let i = 0; i < H; i++) { x.beginPath(); x.moveTo(0, i * S); x.lineTo(c.width, i * S); x.stroke(); }
      for (let i = 0; i < 3000; i++) { x.fillStyle = Math.random() < 0.5 ? '#ffffff0c' : '#0000001a'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2 + Math.random() * 5, 2 + Math.random() * 5); }
      // the plaza's ring of darker stone round the fountain
      x.fillStyle = '#323945'; x.beginPath(); x.arc(X(0), Z(0), 2.6 * S, 0, PI * 2); x.fill(); x.strokeStyle = '#69727f'; x.lineWidth = 6; x.beginPath(); x.arc(X(0), Z(0), 2.6 * S, 0, PI * 2); x.stroke();
      // roads, then their lines, then the crossings
      x.fillStyle = '#1b1e24'; for (const r of ROADS) { if (r.h) x.fillRect(0, Z(r.c - ROAD_W), c.width, ROAD_W * 2 * S); else x.fillRect(X(r.c - ROAD_W), 0, ROAD_W * 2 * S, c.height); }
      x.fillStyle = '#b3962f'; for (const r of ROADS) for (let i = -40; i < 40; i++) { if (r.h) { const a = i * 1.6; if (ROADS.some(o => !o.h && Math.abs(a - o.c) < ROAD_W + 0.8)) continue; x.fillRect(X(a), Z(r.c) - 2, 0.8 * S, 4); } else { const a = i * 1.6; if (ROADS.some(o => o.h && Math.abs(a - o.c) < ROAD_W + 0.8)) continue; x.fillRect(X(r.c) - 2, Z(a), 4, 0.8 * S); } }
      x.fillStyle = '#a9afb8'; for (const a of ROADS.filter(r => r.h)) for (const b of ROADS.filter(r => !r.h)) for (const s of [-1, 1]) {
        for (let k = -3; k <= 3; k++) { x.fillRect(X(b.c + s * (ROAD_W + 0.45)) - 0.25 * S, Z(a.c + k * 0.3) - 3, 0.5 * S, 6); x.fillRect(X(b.c + k * 0.3) - 3, Z(a.c + s * (ROAD_W + 0.45)) - 0.25 * S, 6, 0.5 * S); }
      }
      // manholes and a painted "NO STOPPING"
      x.fillStyle = '#121419'; for (const [mx, mz] of [[-2, -4.2], [9, 4.2], [-7, 1.5], [7, -2]]) { x.beginPath(); x.arc(X(mx), Z(mz), 0.32 * S, 0, PI * 2); x.fill(); }
      x.font = `900 ${0.55 * S}px Oxanium, sans-serif`; x.fillStyle = '#c9cbd0aa'; x.textAlign = 'center'; x.fillText('NO STOPPING', X(-11), Z(4.4) + 8); x.fillText('SLOW', X(7), Z(-6.2));
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, H)), keep(new THREE.MeshLambertMaterial({ map: tx }))); g.rotation.x = -PI / 2; scene.add(g);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(160, 120)), keep(new THREE.MeshLambertMaterial({ color: 0x12151a }))); out.rotation.x = -PI / 2; out.position.y = -0.4; scene.add(out); // (well below the plaza: two centimetres apart, half the plaza went black in some views)

      const city = new THREE.Group(), add = (...m) => city.add(...m), lampAt = [], glow = [], litP = [], litC = [], LC = new THREE.Color();
      // lit glass (windows, shop fronts, skylights): flat pieces in their own light, one mesh. o: a corner, u and v: its two sides
      const lit = (o, u, v, hex, k = 1) => { LC.set(hex).multiplyScalar(k); const a = o, b = [o[0] + u[0], o[1] + u[1], o[2] + u[2]], c = [b[0] + v[0], b[1] + v[1], b[2] + v[2]], d = [o[0] + v[0], o[1] + v[1], o[2] + v[2]]; litP.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) litC.push(LC.r, LC.g, LC.b); };
      const WARM = [0xffd98a, 0xffc46a, 0xfff0c0, 0x9fd4ff], NEON = [0xff3d7f, 0x3fe7ff, 0xffb21f, 0x7dff9a, 0xb07cff];
      // a wall of windows from (x, z) along dir for len, up to h; the shops at its foot are lit all along
      const facade = (x, z, dx, dz, len, h) => { const w = 0.5, cols = Math.max(1, Math.floor((len - 0.4) / 0.85)), pad = (len - cols * 0.85 + 0.35) / 2; lit([x + dx * 0.3, 0.25, z + dz * 0.3], [dx * (len - 0.6), 0, dz * (len - 0.6)], [0, 0.75, 0], WARM[Math.floor(rnd() * 4)], 0.55 + rnd() * 0.4); lit([x + dx * 0.3, 1.12, z + dz * 0.3], [dx * (len - 0.6), 0, dz * (len - 0.6)], [0, 0.16, 0], NEON[Math.floor(rnd() * 5)]); for (let y = 1.7; y < h - 0.8; y += 1.05) for (let c = 0; c < cols; c++) { const on = rnd() < 0.42, p = pad + c * 0.85; lit([x + dx * p, y, z + dz * p], [dx * w, 0, dz * w], [0, 0.6, 0], on ? WARM[Math.floor(rnd() * 4)] : 0x182030, on ? 0.6 + rnd() * 0.4 : 1); } };
      const sky = (x, y, z, w, d) => lit([x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], WARM[Math.floor(rnd() * 4)], 0.5 + rnd() * 0.4);
      const awning = (x, y, z, rr, h, col) => Array.from({ length: 10 }, (_, k) => P(new THREE.ConeGeometry(rr, h, 1, 1, true, k * PI / 5, PI / 5), k % 2 ? 0xf2ead8 : col, [x, y, z]));
      // the fountain, two kiosks, two planters with trees, a phone booth, a hot dog cart
      add(P(new THREE.CylinderGeometry(1.45, 1.55, 0.5, 24), 0x8d9296, [0, 0.25, 0]), P(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 24), 0x2e6f8e, [0, 0.48, 0]), P(new THREE.CylinderGeometry(0.22, 0.3, 1.2, 10), 0x8d9296, [0, 0.8, 0]), P(new THREE.CylinderGeometry(0.6, 0.2, 0.18, 14), 0x8d9296, [0, 1.4, 0]), P(new THREE.SphereGeometry(0.24, 10, 8), 0x9fd8ee, [0, 1.6, 0]));
      for (const [kx, kz, col] of [[-3.6, -1.9, 0x2f6fa8], [3.6, 1.9, 0xa8402f]]) add(P(new THREE.CylinderGeometry(0.6, 0.6, 1.6, 8), col, [kx, 0.8, kz]), ...awning(kx, 1.82, kz, 0.95, 0.45, col), P(new THREE.BoxGeometry(1.0, 0.6, 0.05), 0xeee6c8, [kx, 1.05, kz + 0.58]));
      for (const [tx2, tz] of [[-10, -1.2], [10, 1.2]]) add(P(new THREE.BoxGeometry(1.1, 0.45, 1.1), 0x7a7e82, [tx2, 0.22, tz]), P(new THREE.CylinderGeometry(0.1, 0.14, 1.4, 6), 0x4a3424, [tx2, 1.1, tz]), ...[[0, 0, 0, 0.72, 0x2f6b35], [0.45, -0.15, 0.2, 0.5, 0x28592d], [-0.42, -0.1, 0.25, 0.52, 0x347a3b], [0.05, -0.12, -0.45, 0.5, 0x24502a], [0.1, 0.42, 0.1, 0.45, 0x3f8c47]].map(([a, b, c, rr, col]) => P(new THREE.IcosahedronGeometry(rr, 1), col, [tx2 + a, 2.1 + b, tz + c])));
      add(P(new THREE.BoxGeometry(0.8, 2.1, 0.8), 0xb02a2a, [-10.4, 1.05, 6.1]), P(new THREE.BoxGeometry(0.62, 1.4, 0.05), 0x9ab8c8, [-10.4, 1.15, 6.52]));
      add(P(new THREE.BoxGeometry(1.3, 0.8, 0.7), 0xd8d2c0, [3.6, 0.6, -6.1]), P(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 5), 0x888888, [3.6, 1.3, -6.1]), ...awning(3.6, 2.1, -6.1, 0.95, 0.35, 0xe0402a));
      for (const [wx, wz] of [[3.2, -5.85], [4.0, -5.85]]) add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10), 0x1a1a1a, [wx, 0.2, wz - 0.32], { r: [PI / 2, 0, 0] }));
      // street lamps along the roads, CCTV poles on every corner (the computer's eyes)
      for (const r of ROADS) for (let i = -2; i <= 2; i++) { const a = i * (r.h ? 5 : 3.4) + (r.h ? 2.5 : 1.7); if (Math.abs(a) > (r.h ? AX : AZ) + 3) continue; if (ROADS.some(o => o.h !== r.h && Math.abs(a - o.c) < ROAD_W + 0.9)) continue; const px = r.h ? a : r.c + ROAD_W + 0.35, pz = r.h ? r.c - ROAD_W - 0.35 : a; add(P(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 5), 0x3a3d42, [px, 1.3, pz]), P(new THREE.SphereGeometry(0.16, 8, 6), 0xfff0b0, [px, 2.65, pz])); lampAt.push([px, pz]); }
      for (const a of ROADS.filter(r => r.h)) for (const b of ROADS.filter(r => !r.h)) { const px = b.c + ROAD_W + 0.5, pz = a.c - ROAD_W - 0.5; add(P(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5), 0x2a2c30, [px, 1.6, pz]), P(new THREE.BoxGeometry(0.5, 0.25, 0.25), 0xd8dade, [px - 0.2, 3.2, pz + 0.15], { r: [0.4, -0.7, 0] }), P(new THREE.SphereGeometry(0.06, 6, 4), 0xff2030, [px - 0.4, 3.22, pz + 0.3])); glow.push([px - 0.4, 3.22, pz + 0.3, 0.45, 0xff2030, 0.9]); }
      // buildings: tall to the north, medium at the sides, low shopfronts to the south (the camera looks over them)
      const block = (x0, x1, z0, z1, hMin, hMax) => {
        for (let bx = x0; bx < x1 - 0.5;) { const w = Math.min(x1 - bx, 2.5 + rnd() * 3), d = z1 - z0, h = hMin + rnd() * (hMax - hMin), col = [0x4a4f58, 0x5a5048, 0x3d4652, 0x60646a, 0x4d4540][Math.floor(rnd() * 5)];
          add(P(new THREE.BoxGeometry(w - 0.2, h, d), col, [bx + w / 2, h / 2, (z0 + z1) / 2]), P(new THREE.BoxGeometry(w - 0.5, 0.12, d - 0.3), 0x2c2f34, [bx + w / 2, h + 0.06, (z0 + z1) / 2]));
          if (rnd() < 0.7) add(P(new THREE.BoxGeometry(0.7, 0.45, 0.6), 0x9aa0a6, [bx + w / 2 + (rnd() - 0.5) * (w - 1.2), h + 0.3, (z0 + z1) / 2 + (rnd() - 0.5) * (d - 1)]));
          if (rnd() < 0.35) add(P(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 8), 0x7a6a5a, [bx + w / 2 + (rnd() - 0.5) * (w - 1.2), h + 0.3, (z0 + z1) / 2 + (rnd() - 0.5) * (d - 1)]));
          if (hMin > 2) facade(bx + 0.1, z1 + 0.02, 1, 0, w - 0.2, h); if (rnd() < 0.6) sky(bx + w / 2, h + 0.14, (z0 + z1) / 2, Math.min(1.1, w * 0.4), 0.7); if (h > 8) glow.push([bx + w / 2, h + 0.5, z1 - 0.4, 0.9, 0xff2030, 0.8]);
          bx += w;
        }
      };
      const xs = [[-AX - 14, -7 - ROAD_W - 0.6], [-7 + ROAD_W + 0.6, 7 - ROAD_W - 0.6], [7 + ROAD_W + 0.6, AX + 14]];
      for (const [x0, x1] of xs) { block(x0, x1, -AZ - 9, -AZ - 1.2, 5, 11); block(x0, x1, AZ + 1.2, AZ + 4, 0.8, 1.6); }
      for (const s of [-1, 1]) for (const [z0, z1] of [[-AZ + 0.2, -4.2 - ROAD_W - 0.6], [-4.2 + ROAD_W + 0.6, 4.2 - ROAD_W - 0.6], [4.2 + ROAD_W + 0.6, AZ - 0.2]]) { const xa = s < 0 ? -AX - 9 : AX + 1.2, xb = s < 0 ? -AX - 1.2 : AX + 9; for (let bz = z0; bz < z1 - 0.4;) { const d = Math.min(z1 - bz, 2 + rnd() * 2), h = 2.5 + rnd() * 4; add(P(new THREE.BoxGeometry(xb - xa, h, d - 0.2), [0x4a4f58, 0x3d4652, 0x55504a][Math.floor(rnd() * 3)], [(xa + xb) / 2, h / 2, bz + d / 2]), P(new THREE.BoxGeometry(xb - xa - 0.4, 0.1, d - 0.5), 0x2c2f34, [(xa + xb) / 2, h + 0.05, bz + d / 2])); if (s < 0) facade(xb + 0.02, bz + d - 0.2, 0, -1, d - 0.2, h); else facade(xa - 0.02, bz, 0, 1, d - 0.2, h); if (rnd() < 0.6) sky(s < 0 ? xb - 1.3 : xa + 1.3, h + 0.12, bz + d / 2, 0.9, 0.7); bz += d; } }
      // parked cars along the far kerbs, outside the play area
      for (const [px, pz, r, col] of [[-15.5, -4.2 - 0.6, 0, 0x8a2a2a], [16, 4.2 + 0.6, 0, 0x2a5a8a], [-7 - 0.6, -10, PI / 2, 0xd8d8d0], [7 + 0.6, 9.5, PI / 2, 0x3a3a3a]]) add(P(new THREE.BoxGeometry(2, 0.55, 1), col, [px, 0.45, pz], { r: [0, r, 0] }), P(new THREE.BoxGeometry(1.1, 0.4, 0.9), 0x223038, [px, 0.9, pz], { r: [0, r, 0] }));
      bake(city, [], { shadows: false }); scene.add(city);
      { const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(litP, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(litC, 3)); scene.add(new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true })))); }
      const gt = glowTex(keep); // the lamps' light on the ground and round the bulbs, the shops' spill, the fountain's own
      // (painted into the paving: as a glowing layer of its own it was a fifth of a slow TV's frame)
      x.globalCompositeOperation = 'lighter';
      for (const [px, pz, rr, col, k] of [...lampAt.map(([a, b]) => [a, b, 2.7, '255,196,120', 0.5]), [0, 0, 3.4, '70,190,255', 0.45], [-3.6, -1.9, 1.8, '80,170,255', 0.4], [3.6, 1.9, 1.8, '255,115,85', 0.4], [3.6, -6.1, 1.7, '255,170,105', 0.45], ...[-10, -6, -2, 2, 6, 10].map(a => [a, -AZ - 0.8, 2.6, '255,150,90', 0.25])]) { const g = x.createRadialGradient(X(px), Z(pz), 0, X(px), Z(pz), rr * S); g.addColorStop(0, `rgba(${col},${k})`); g.addColorStop(0.35, `rgba(${col},${k * 0.45})`); g.addColorStop(0.7, `rgba(${col},${k * 0.1})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(X(px - rr), Z(pz - rr), rr * 2 * S, rr * 2 * S); }
      x.globalCompositeOperation = 'source-over'; tx.needsUpdate = true;
      scene.add(halos(keep, [...lampAt.map(([x, z]) => [x, 2.65, z, 0.8, 0xffd894, 0.6]), ...glow, [0, 1.6, 0, 1.1, 0x9fe4ff, 0.6]], { tex: gt, at: [0, 24, 13] }));
      spray = motes(keep, 44, { box: [-0.85, 0.5, -0.85, 0.85, 1.9, 0.85], color: 0xbfeaff, size: 0.2, rise: 1.1, wander: 0.5, tex: gt }); scene.add(spray);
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
    // a soft round light for flashes and the searchlight under the eye
    const dotT = glowTex(keep), quadG = keep(flat(new THREE.PlaneGeometry(1, 1))), glowM = (c, op) => { const m = basic(c, op, true); m.map = dotT; return m; };
    const beam = addM(quadG, glowM(0x3fe7ff, 0.5), 0.045); beam.scale.setScalar(5);
    // what the shown power would reach: the laser's circle, the cage's, the road a car would take
    const aimR = addM(keep(flat(new THREE.RingGeometry(0.965, 1, 48))), basic(0xffffff, 0.75), 0.06), aimL = addM(quadG, basic(0xffb21f, 0.16, true), 0.035);
    // sparks and smoke, one draw call each
    const REDC = new THREE.Color(0xff5a6e), HOTC = new THREE.Color(0xffb84a), SPN = 72, SP = Array.from({ length: SPN }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })); let spI = 0, spOn = 0;
    const sparks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.13, 0.13, 0.13)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), SPN); sparks.frustumCulled = false; sparks.visible = false; sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let k = 0; k < SPN; k++) sparks.setColorAt(k, REDC); scene.add(sparks);
    const burst = (x, y, z, col, num, v) => { for (let k = 0; k < num; k++) { const s = SP[spI], a = Math.random() * PI * 2, w = v * (0.35 + Math.random() * 0.65); s.t = 0.5 + Math.random() * 0.35; s.x = x; s.y = y; s.z = z; s.vx = Math.cos(a) * w; s.vz = Math.sin(a) * w; s.vy = 3 + Math.random() * 5; sparks.setColorAt(spI, col); spI = (spI + 1) % SPN; } sparks.instanceColor.needsUpdate = true; spOn = 1; };
    const smoke = softPuffs(28, keep, { detail: 8 }), PF = Array.from({ length: 28 }, () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 1 })); let pfI = 0; scene.add(smoke.mesh);
    const puff = (x, y, z, col, num) => { for (let k = 0; k < num; k++) { const p = PF[pfI], a = Math.random() * PI * 2; p.t = 1; p.x = x + Math.cos(a) * 0.4; p.y = y; p.z = z + Math.sin(a) * 0.4; p.vx = Math.cos(a) * 1.3; p.vz = Math.sin(a) * 1.3; p.s = 0.45 + Math.random() * 0.45; p.c = col; pfI = (pfI + 1) % PF.length; } };
    function stepFx(dt) {
      if (spOn > 0) { spOn = 0; for (let k = 0; k < SPN; k++) { const s = SP[k]; if (s.t > 0) { s.t -= dt; s.vy -= 16 * dt; s.x += s.vx * dt; s.y = Math.max(0.06, s.y + s.vy * dt); s.z += s.vz * dt; spOn = 1; } const z = Math.max(0, Math.min(1, s.t * 3)); sparks.setMatrixAt(k, M.makeScale(z, z, z).setPosition(s.x, s.y, s.z)); } sparks.instanceMatrix.needsUpdate = true; sparks.visible = spOn > 0; }
      for (let k = 0; k < PF.length; k++) { const p = PF[k]; if (p.t <= 0) continue; p.t -= dt * 0.9; p.x += p.vx * dt; p.z += p.vz * dt; p.y += dt * 0.9; p.vx *= 1 - dt * 1.5; p.vz *= 1 - dt * 1.5; smoke.set(k, p.x, p.y, p.z, p.s * (2 - p.t), p.c, Math.max(0, p.t) * 0.6); }
      smoke.flush();
    }
    // lasers: a warning ring, a red disc that fills, a thin beam that becomes a fat one, a scorch mark
    const ringG = keep(flat(new THREE.RingGeometry(LASER_R - 0.1, LASER_R, 40))), discG = keep(flat(new THREE.CircleGeometry(1, 32))), colG = keep(new THREE.CylinderGeometry(1, 1, 24, 16, 1, true));
    const LASERS = Array.from({ length: 3 }, () => ({ on: false, ring: addM(ringG, basic(0xff3d5a, 0.9)), disc: addM(discG, basic(0xff3d5a, 0.45)), col: addM(colG, basic(0xff8aa0, 0.5, true), 12), glow: addM(quadG, glowM(0xff5a7a, 0.9)), shock: addM(ringG, basic(0xff8aa0, 0.8, true)), scorch: addM(discG, basic(0x0a0a0a, 0.6), 0.04) }));
    // cars: one baked mesh each, a red flashing lane under the warning
    const carGeo = (body = 0xe8e8ea, bar = 0x3fe7ff) => { const o = new THREE.Group(), g = new THREE.Group(); g.scale.setScalar(1.45); o.add(g); g.add(P(new THREE.BoxGeometry(2.3, 0.6, 1.15), body, [0, 0.5, 0]), P(new THREE.BoxGeometry(1.25, 0.5, 1.0), 0x1c2a34, [-0.15, 1.02, 0]), P(new THREE.BoxGeometry(0.3, 0.12, 0.9), bar, [-0.1, 1.32, 0]), P(new THREE.BoxGeometry(0.06, 0.18, 0.3), 0xfff6c0, [1.16, 0.55, -0.38]), P(new THREE.BoxGeometry(0.06, 0.18, 0.3), 0xfff6c0, [1.16, 0.55, 0.38]), P(new THREE.BoxGeometry(0.06, 0.16, 0.3), 0xff2030, [-1.16, 0.55, -0.38]), P(new THREE.BoxGeometry(0.06, 0.16, 0.3), 0xff2030, [-1.16, 0.55, 0.38]), ...[[-0.75, -0.6], [-0.75, 0.6], [0.75, -0.6], [0.75, 0.6]].map(([wx, wz]) => P(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12), 0x161616, [wx, 0.28, wz], { r: [PI / 2, 0, 0] }))); bake(o, [], { shadows: false }); scene.add(o); o.visible = false; return o; };
    const heading = (r, sgn) => r.h ? (sgn > 0 ? 0 : PI) : (sgn > 0 ? -PI / 2 : PI / 2), laneG = keep(flat(new THREE.PlaneGeometry(1, 1)));
    // (the lane's arrows run the way the car will come)
    const laneC = document.createElement('canvas'); laneC.width = 64; laneC.height = 64; { const x = laneC.getContext('2d'); x.fillStyle = '#ffffff50'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(10, 6); x.lineTo(28, 6); x.lineTo(54, 32); x.lineTo(28, 58); x.lineTo(10, 58); x.lineTo(36, 32); x.fill(); x.fillRect(0, 0, 64, 3); x.fillRect(0, 61, 64, 3); }
    const laneMat = () => { const t = keep(new THREE.CanvasTexture(laneC)); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; const m = basic(0xff3d2a, 0.3, true); m.map = t; return m; };
    const CARS = Array.from({ length: 2 }, () => ({ on: false, g: carGeo(), lane: addM(laneG, laneMat(), 0.04) }));
    // the police: their lights at the ends of the roads as time runs out, and two cars pulling up if anybody made it
    const COPS = [{ r: ROADS[0], sgn: 1 }, { r: ROADS[1], sgn: -1 }].map(o => ({ ...o, g: carGeo(0xf2f4f8, 0x2a5cff) })), LAMPS = [[-1, -4.2, 0], [1, 4.2, 0], [-1, 4.2, 1], [1, -4.2, 1]].map(([sx, z, b]) => { const m = addM(quadG, glowM(b ? 0x2a5cff : 0xff2030, 0), 0.055); m.position.set(sx * (AX - 0.5), 0.055, z); m.scale.set(11, 1, 8); m.userData.b = b; return m; });
    let copT = -1; const callPolice = () => { copT = 0; ctx.tone({ type: 'triangle', f0: 620, f1: 980, dur: 0.5, vol: 0.07 }); ctx.tone({ type: 'triangle', f0: 980, f1: 620, dur: 0.5, vol: 0.07, at: 0.5 }); ctx.tone({ type: 'triangle', f0: 620, f1: 980, dur: 0.5, vol: 0.06, at: 1 }); };
    function stepPolice(dt) {
      if (phase === 'intro') copT = -1; else if (copT >= 0) copT += dt;
      const near = copT >= 0 ? 1 : phase === 'hunt' && over15 ? clamp((tR - LIMIT + HOT) / HOT, 0.15, 0.8) : 0, on = Math.floor(T0 * 5) % 2;
      for (const m of LAMPS) { m.visible = near > 0; if (near > 0) m.material.opacity = near * (m.userData.b === on ? 0.8 : 0.12); }
      for (const c of COPS) { c.g.visible = copT >= 0; if (copT >= 0) { const k = Math.min(1, copT / 0.9), p = 1 - (1 - k) * (1 - k); c.g.position.set(-c.sgn * (AX + 15 - p * 13), 0, c.r.c); c.g.rotation.y = heading(c.r, c.sgn) + (1 - p) * 0.12; } }
    }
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
      return { i, seat, ch, tag, help, ring, role: 'run', x: 0, z: 0, h: 0, vx: 0, vz: 0, down: false, rev: 0, inv: 0, dashT: 0, dashCd: 0, helpT: 0, hits: 0, revives: 0, kos: 0, wipes: 0, standing: 0, lured: 0, y: 0, vy: 0, kx: 0, kz: 0, spare: 0, wake: 0, want: 0, rTake: 0, take: 0, pts: 0, side: 0, botA: rnd() * 6, lastMsg: '' };
    });
    const order = shuffle(players.map((_, i) => i), rnd).sort((a, b) => there(players[b]) - there(players[a]));
    let T0 = 0, phase = 'intro', pt = 0, round = 0, tR = 0, op = null, sel = 0, cd = [0, 0, 0, 0], shake = 0, lastBeep = 99, over15 = false, sinceUse = 0, aiTgt = null, aiRe = 0, aiNext = 0, opMsg = '';
    const curP = { x: 0, z: 0, vx: 0, vz: 0 }; let RUNS = F, REV_T = 1.6, idle = 0, auto = false, slow = 0, pace = 1;
    const runners = () => RUNS;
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
    const shown = {}; // (what the HUD already says: the page is only touched when that changes)
    let logT = 0; const log = (t, hot) => { el.log.textContent = '> ' + t; el.log.className = 'ge-log pop' + (hot ? ' hot' : ''); void el.log.offsetWidth; logT = 3.4; };
    let cardT = 0; const card = (big, small, color) => { el.card.innerHTML = `<b style="color:${color || '#FF3D7F'}">${esc(big)}</b><small>${esc(small || '')}</small>`; el.card.className = 'ge-card on'; cardT = TEST ? 0.8 : 2.2; };
    const glitch = () => { el.glitch.classList.remove('on'); void el.glitch.offsetWidth; el.glitch.classList.add('on'); };
    const paintRoster = () => { el.roster.innerHTML = runners().map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.down ? 'down' : ''}">${esc(f.seat.name)}<b>${f.down ? ' DOWN' : ' OK'}${f.spare ? ` +${f.spare}` : ''}</b></span>`).join(''); };

    const G = {
      scene, camera, done: false, results: [], headline: '', F, ABIL, cur: curP, LASERS, CARS, DRONES,
      get phase() { return phase; }, get round() { return round; }, get op() { return op ? F.indexOf(op) : -1; }, get sel() { return sel; }, get cd() { return cd; }, get tR() { return tR; }, get cage() { return cage; },
      ready: k => cd[typeof k === 'string' ? ABIL.findIndex(a => a.k === k) : k] <= 0,
      place(i, x, z) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; }, aim(x, z) { curP.x = x; curP.z = z; curP.vx = curP.vz = 0; },
      pick(k) { sel = typeof k === 'string' ? ABIL.findIndex(a => a.k === k) : k; opScreen(); }, use: (k, x, z) => { if (x != null) G.aim(x, z); G.pick(k); cd[sel] = 0; return use(); },
      knock: i => knock(F[i], 'laser'), skip() { tR = LIMIT; }, hold: false, nap: TEST ? 1e9 : NAP, by: {}, get auto() { return auto; }, nextSel: () => nextSel(), LIMIT, ROUNDS,
    };

    // ----- phones -----
    const runScreen = f => {
      if (f.down) ctx.screen(f.seat, { kind: 'stick', hint: 'DOWN: crawl to a friend', buttons: [{ label: 'HELP!', sub: 'shout for a reboot' }] });
      else ctx.screen(f.seat, { kind: 'stick', hint: 'Run. Red on the ground means move.', buttons: [{ label: 'DASH', sub: 'dodge' }] });
    };
    let opKey = '';
    // NEXT goes to the next power that is ready, past the ones still charging (to the very next one if none is)
    const nextSel = () => { for (let k = 1; k < ABIL.length; k++) { const j = (sel + k) % ABIL.length; if (cd[j] <= 0) return j; } return (sel + 1) % ABIL.length; };
    const opScreen = () => {
      if (!op) return; const a = ABIL[sel], nx = ABIL[nextSel()], rd = cd[sel] <= 0, key = sel + ':' + rd + ':' + nx.k; if (key === opKey) return; opKey = key;
      ctx.screen(op.seat, { kind: 'stick', hint: 'Aim the eye', theme: { acc: a.col }, buttons: [{ label: a.name, sub: rd ? 'READY: fire' : 'charging…' }, { label: 'NEXT', sub: nx.name }] });
    };
    const statusAll = () => { for (const f of runners()) { const msg = f.down ? 'DOWN · crawl to a friend' : `SURVIVE · ${Math.max(0, Math.ceil(LIMIT - tR))}s`; if (msg !== f.lastMsg) { f.lastMsg = msg; ctx.status(f.seat, { msg }); } } };

    // ----- rounds -----
    function startRound() {
      round++; phase = 'intro'; pt = INTRO; tR = 0; over15 = false; lastBeep = 99; sinceUse = 0; aiTgt = null; aiNext = 0; hud.classList.remove('ge-hot');
      op = n === 1 ? null : F[order[(round - 1) % n]]; RUNS = F.filter(f => f !== op); sel = 0; opKey = ''; cd = ABIL.map((_, k) => 1.2 + k * 0.6); idle = 0; auto = false; slow = 0;
      pace = [1, 1, 1, 1, 0.9, 0.78, 0.7][Math.min(6, RUNS.length)]; REV_T = 1.5 + Math.max(0, RUNS.length - 3) * 0.3; // (more people to look after: everything recharges sooner, and with so many helpers a reboot takes longer)
      for (const l of LASERS) killLaser(l); for (const c of CARS) killCar(c); for (const d of DRONES) killDrone(d); killCage();
      const rs = runners();
      rs.forEach((f, k) => { const a = k / rs.length * PI * 2 + 0.4, r = 3.4; Object.assign(f, { role: 'run', x: Math.cos(a) * r * 1.5, z: Math.sin(a) * r * 0.9, h: a, vx: 0, vz: 0, down: false, rev: 0, inv: 0, dashT: 0, dashCd: 0, want: 0, helpT: 0, rTake: 0, y: 0, vy: 0, kx: 0, kz: 0, spare: SPARES[RUNS.length] || 0, wake: 0, lastMsg: '' }); f.ch.root.rotation.x = 0; circleOut(f, RAD); f.ch.root.visible = true; f.ring.visible = true; f.ch.st.move = 'stand'; runScreen(f); ctx.vibrate(f.seat, 120); });
      if (op) { op.role = 'op'; op.ch.root.visible = false; op.ring.visible = false; op.help.visible = false; opScreen(); ctx.status(op.seat, { msg: 'YOU ARE GOD\'S EYE · TAKE THEM OUT' }); }
      G.aim(0, -AZ + 1.5);
      el.op.innerHTML = op ? `OPERATOR <b style="color:${ctx.color(op.seat)}">${esc(op.seat.name)}</b>` : 'OPERATOR <b>AUTONOMOUS</b>';
      el.round.textContent = `ROUND ${round}/${ROUNDS}`; paintRoster(); el.card.className = 'ge-card';
      ctx.banner(`ROUND ${round}`, op ? `${op.seat.name} is the computer · everyone else: survive ${LIMIT} seconds` : `the computer runs itself · survive ${LIMIT} seconds`, TEST ? 0.8 : 2.8);
      log(op ? `NEW ADMINISTRATOR: ${op.seat.name.toUpperCase()}` : 'NO ADMINISTRATOR. RUNNING ON INSTINCT.', true); snd('ge-hack', 'ding', 0.6);
    }
    function endRound(why) {
      phase = 'over'; pt = TEST ? 1.5 : 4; hud.classList.remove('ge-hot');
      for (const l of LASERS) if (l.st === 'warn') killLaser(l); for (const c of CARS) if (c.st === 'warn') killCar(c); for (const d of DRONES) killDrone(d); killCage(); // (what is already coming down or driving through is seen to its end)
      const rs = runners(), st = rs.filter(f => !f.down);
      for (const f of st) { f.standing++; f.pts += 2; f.ch.st.move = 'cheer'; }
      for (const f of rs) if (f.down) f.take++;
      const owe = Math.ceil(st.length / 2); if (op) { op.take += owe; if (!st.length && !auto) { op.wipes++; op.pts += 3; } }
      if (st.length) callPolice(); else { slow = TEST ? 0 : 0.7; if (!TEST) pt += 0.4; }
      ctx.banner(st.length ? (st.length === rs.length ? 'NOBODY WENT DOWN' : `${st.length > 3 ? st.length + ' MADE IT' : st.map(f => f.seat.name).join(' & ') + ' MADE IT'}`) : 'EVERYONE IS OFFLINE', why, pt);
      snd('ge-win', 'ding', 0.8);
      el.card.innerHTML = `<b>SCOREBOARD</b>${[...F].sort((a, b) => b.pts - a.pts).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${f.pts}</em></p>`).join('')}`; el.card.className = 'ge-card on board'; cardT = pt;
      for (const f of F) {
        const sips = k => ctx.drinksOn ? ` Drink ${k}.` : '', nx = round < ROUNDS && order[round % n] === f.i ? ' Next round, YOU are the computer.' : '';
        const body = (f === op ? `${f.kos} hit${f.kos === 1 ? '' : 's'}. ${st.length ? `${st.length} still standing.${sips(owe)}` : 'You got everyone.'}` : f.down ? `Taken out.${sips(1)}` : 'You made it.') + nx;
        ctx.screen(f.seat, { kind: 'wait', title: f === op ? 'Computer off' : f.down ? 'Offline' : 'You survived', body });
      }
    }
    function finish() {
      const best = Math.max(...F.map(f => f.pts)), top = F.filter(f => f.pts === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.standing ? `survived ${f.standing}×` : '', f.revives ? `rebooted ${f.revives}` : '', f.kos ? `${f.kos} hit${f.kos === 1 ? '' : 's'} as the eye` : '', f.lured ? `wrecked ${f.lured} drone${f.lured === 1 ? '' : 's'}` : '', f.hits ? `went down ${f.hits}×` : ''].filter(Boolean).join(' · ') || 'kept their head down' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} beat${top.length > 1 ? '' : 's'} the machine` : 'The machine wins';
      G.done = true;
    }

    // ----- the powers -----
    const roadAt = (x, z) => { let best = ROADS[0], bd = 1e9; for (const r of ROADS) { const d = Math.abs((r.h ? z : x) - r.c); if (d < bd) { bd = d; best = r; } } return best; };
    function use() {
      if (phase !== 'hunt' || cd[sel] > 0) return false;
      const a = ABIL[sel], x = curP.x, z = curP.z; let ok = false;
      if (a.k === 'laser') { const l = LASERS.find(l => !l.on); if (l) { Object.assign(l, { on: true, st: 'warn', t: 0, x, z }); ok = true; snd('ge-charge', 'buzz', 0.5); ctx.tone({ type: 'sine', f0: 300, f1: 1400, dur: LASER_W, vol: 0.08 }); } }
      else if (a.k === 'car') {
        const c = CARS.find(c => !c.on); if (c) {
          const best = roadAt(x, z);
          const L = (best.h ? AX : AZ) + 5, sgn = rnd() < 0.5 ? 1 : -1; Object.assign(c, { on: true, st: 'warn', t: 0, r: best, sgn, pos: -sgn * L, L });
          c.lane.position.set(best.h ? 0 : best.c, 0.04, best.h ? best.c : 0); const ln = (best.h ? AX : AZ) * 2 + 4; c.lane.scale.set(ln, 1, ROAD_W * 2); c.lane.rotation.y = heading(best, sgn); c.lane.material.map.repeat.set(ln / 2.2, 1); c.lane.visible = true;
          ok = true; snd('ge-hack', 'buzz', 0.5); for (let k = 0; k < 2; k++) ctx.tone({ type: 'square', f0: 440, f1: 440, dur: 0.18, vol: 0.05, at: k * 0.3 });
        }
      } else if (a.k === 'cage') {
        cage = { x, z, t: 0 }; for (let k = 0; k < 6; k++) puff(x + Math.cos(k * 1.05) * CAGE_R, 0.2, z + Math.sin(k * 1.05) * CAGE_R, 0x7a7484, 1); for (const f of runners()) f.side = Math.hypot(f.x - x, f.z - z) < CAGE_R ? 1 : -1;
        cageRing.position.set(x, 0.05, z); cageRing.visible = true; posts.visible = true; ok = true; snd('ge-thud', 'thud', 0.8); ctx.tone({ type: 'sawtooth', f0: 90, f1: 200, dur: 0.3, vol: 0.1 });
      } else if (a.k === 'drone') {
        const d = DRONES.find(d => !d.on); if (d) { Object.assign(d, { on: true, t: 0, beep: 0, tg: null, x, z, vx: 0, vz: 0, y: 6 }); ok = true; snd('ge-hack', 'buzz', 0.5); }
      }
      if (!ok) return false;
      const mul = (1 - 0.35 * Math.min(1, tR / LIMIT)) * pace; cd[sel] = a.cd * mul * (TEST ? 0.5 : 1); sinceUse = 0;
      log(pickOf(SAY[a.k])); opScreen(); return true;
    }
    function knock(f, how, kx = 0, kz = 0) { // kx, kz: which way it throws them
      if (!f || f.down || f.inv > 0 || f === op || phase !== 'hunt') return false;
      f.down = true; f.rev = 0; f.hits++; f.rTake++; f.dashT = 0; f.vx = f.vz = 0; if (op && !auto) { op.kos++; op.pts++; }
      G.by[how] = (G.by[how] || 0) + 1; f.y = 0.01; f.vy = 6.2; f.kx = kx; f.kz = kz; f.ch.st.move = 'tumble'; burst(f.x, 0.9, f.z, f.ring.userData.c, 9, 5); shake = Math.max(shake, 0.5); glitch(); ctx.vibrate(f.seat, 500); snd('ge-thud', 'thud', 0.9);
      log(pickOf(SAY.hit(f.seat.name.toUpperCase())), true); card('OFFLINE', `${f.seat.name} · ${how}`, ctx.color(f.seat)); runScreen(f); f.lastMsg = ''; paintRoster();
      if (op && !auto) ctx.status(op.seat, { msg: `GOD'S EYE · ${op.kos} HIT${op.kos === 1 ? '' : 'S'}` });
      if (!up().length) {
        const s = f.spare > 0 ? f : RUNS.find(o => o.spare > 0); // nobody left up: somebody with a spare life gets back up by themselves
        if (s) { s.spare--; s.wake = 1.5; log(pickOf(SAY.spare(s.seat.name.toUpperCase()))); paintRoster(); } else endRound('the computer took out everyone');
      }
      return true;
    }
    function killLaser(l) { l.on = false; l.ring.visible = l.disc.visible = l.col.visible = l.glow.visible = l.shock.visible = false; if (!l.scT) l.scorch.visible = false; }
    function killCar(c) { c.on = false; c.g.visible = false; c.lane.visible = false; }
    function killDrone(d) { d.on = false; d.g.visible = false; }
    // a drone that is led into one of the computer's own strikes is a point for whoever it was after
    function wreck(d) {
      killDrone(d); snd('ge-pop', 'thud', 0.8); burst(d.x, d.y, d.z, HOTC, 14, 6); puff(d.x, d.y, d.z, 0x3a3d44, 5); log(pickOf(SAY.own), true);
      if (d.tg && !d.tg.down) { d.tg.lured++; d.tg.pts++; ctx.vibrate(d.tg.seat, 80); }
    }
    function killCage() { cage = null; posts.visible = false; cageRing.visible = false; }
    function stepPowers(dt) {
      for (const l of LASERS) {
        if (l.scT > 0) { l.scT -= dt; l.scorch.material.opacity = Math.min(0.6, l.scT * 0.3); if (l.scT <= 0) l.scorch.visible = false; }
        if (!l.on) continue; l.t += dt;
        if (l.st === 'warn') {
          const k = Math.min(1, l.t / LASER_W); l.ring.visible = l.disc.visible = l.col.visible = true;
          l.ring.position.set(l.x, 0.06, l.z); l.ring.material.opacity = 0.6 + Math.sin(T0 * 30) * 0.3; l.disc.position.set(l.x, 0.05, l.z); l.disc.scale.setScalar(Math.max(0.01, k * LASER_R)); l.col.position.set(l.x, 12, l.z); l.col.scale.set(0.05, 1, 0.05); l.col.material.opacity = 0.25 + k * 0.3;
          if (l.t >= LASER_W) { l.st = 'boom'; l.t = 0; shake = Math.max(shake, 0.6); snd('ge-boom', 'thud', 1); ctx.tone({ type: 'sawtooth', f0: 160, f1: 40, dur: 0.6, vol: 0.14 });
            burst(l.x, 0.3, l.z, REDC, 16, 7); puff(l.x, 0.4, l.z, 0x5a4a50, 7); l.wave = 0; l.glow.visible = l.shock.visible = true; l.glow.position.set(l.x, 0.08, l.z); l.shock.position.set(l.x, 0.07, l.z);
            for (const f of runners()) { const dx = f.x - l.x, dz = f.z - l.z, d = Math.hypot(dx, dz); if (d < LASER_R + RAD * 0.5) knock(f, 'orbital laser', dx / (d || 1) * 4, dz / (d || 1) * 4); }
            for (const d of DRONES) if (d.on && Math.hypot(d.x - l.x, d.z - l.z) < LASER_R + 0.3) wreck(d);
            l.scorch.position.set(l.x, 0.04, l.z); l.scorch.scale.setScalar(LASER_R); l.scorch.visible = true; l.scT = 3; }
        } else {
          const k = l.t / 0.4; l.ring.visible = l.disc.visible = false; l.col.scale.set(LASER_R * (1 - k * 0.6), 1, LASER_R * (1 - k * 0.6)); l.col.material.opacity = 0.5 * (1 - k);
          l.glow.material.opacity = 0.9 * (1 - k); l.glow.scale.setScalar(4.5 + k * 3); l.shock.scale.setScalar(1 + k * 1.3); l.shock.material.opacity = 0.8 * (1 - k);
          if (k >= 1) killLaser(l);
        }
      }
      for (const c of CARS) {
        if (!c.on) continue; c.t += dt;
        c.lane.material.map.offset.x -= dt * 2.2;
        if (c.st === 'warn') { c.lane.material.opacity = 0.4 + (Math.sin(T0 * 22) > 0 ? 0.45 : 0); if (c.t >= CAR_T) { c.st = 'go'; c.g.visible = true; ctx.tone({ type: 'sawtooth', f0: 520, f1: 470, dur: 0.5, vol: 0.06 }); } }
        else {
          c.pos += c.sgn * CAR_V * dt; c.lane.material.opacity = 0.25;
          const r = c.r; c.g.position.set(r.h ? c.pos : r.c, 0, r.h ? r.c : c.pos); c.g.rotation.y = heading(r, c.sgn);
          for (const f of runners()) { const along = r.h ? f.x : f.z, perp = (r.h ? f.z : f.x) - r.c; if (Math.abs(perp) < CAR_W + RAD * 0.8 && Math.abs(along - c.pos) < CAR_L + RAD) { const s = Math.sign(perp || 1) * 2.6, a = c.sgn * 7; knock(f, 'hacked car', r.h ? a : s, r.h ? s : a); } }
          for (const d of DRONES) if (d.on && d.y < 2.4 && Math.abs((r.h ? d.z : d.x) - r.c) < CAR_W + 0.3 && Math.abs((r.h ? d.x : d.z) - c.pos) < CAR_L + 0.3) wreck(d);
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
        d.tg = tg; if (tg && (d.beep = (d.beep || 0) - dt) <= 0) { d.beep = clamp(bd * 0.12, 0.12, 0.6); ctx.tone({ type: 'square', f0: 1500, f1: 1200, dur: 0.03, vol: 0.025 }); }
        if (tg && d.t > 0.5) { const dx = tg.x - d.x, dz = tg.z - d.z, dd = Math.hypot(dx, dz) || 1; d.vx += (dx / dd * DRONE_V - d.vx) * Math.min(1, dt * DRONE_TURN); d.vz += (dz / dd * DRONE_V - d.vz) * Math.min(1, dt * DRONE_TURN); } // quicker than a runner, but it turns wide: sidestep it
        d.x += d.vx * dt; d.z += d.vz * dt;
        d.g.visible = true; d.g.position.set(d.x, d.y + Math.sin(T0 * 6) * 0.08, d.z); d.g.rotation.y += dt * 2; d.g.rotation.x = d.vz * 0.06; d.g.rotation.z = -d.vx * 0.06;
        if (tg && d.y < 2.2 && bd < DRONE_HIT && knock(tg, 'hunter drone', d.vx * 0.6, d.vz * 0.6)) { killDrone(d); snd('ge-pop', 'thud', 0.8); puff(d.x, 1.2, d.z, 0x3a3d44, 4); continue; }
        if (d.t >= DRONE_LIFE) { killDrone(d); snd('ge-pop', 'thud', 0.4); puff(d.x, d.y, d.z, 0x3a3d44, 4); }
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
      if (f.down) { let o = null, bd = 1e9; for (const u of RUNS) if (!u.down) { const d = Math.hypot(u.x - f.x, u.z - f.z); if (d < bd) { bd = d; o = u; } } return o && bd > 1 ? { x: (o.x - f.x) / bd, y: -(o.z - f.z) / bd, press: false } : { x: 0, y: 0, press: false }; }
      const push = (dx, dz, w) => { const d = Math.hypot(dx, dz) || 1e-3; ax += dx / d * w; az += dz / d * w; fear = Math.max(fear, w); };
      for (const l of LASERS) if (l.on && l.st === 'warn') { const d = Math.hypot(f.x - l.x, f.z - l.z); if (d < LASER_R + 1.6) push(f.x - l.x, f.z - l.z, 2.5); }
      for (const c of CARS) if (c.on) { const perp = (c.r.h ? f.z : f.x) - c.r.c; if (Math.abs(perp) < CAR_W + 1.4) push(c.r.h ? 0 : Math.sign(perp || 1), c.r.h ? Math.sign(perp || 1) : 0, 2.2); }
      for (const d of DRONES) if (d.on) { const dd = Math.hypot(f.x - d.x, f.z - d.z); if (dd < 5) push(f.x - d.x, f.z - d.z, 1.6 * (1 - dd / 6)); if (dd < 2.4 && d.tg === f) { const s = (f.x - d.x) * d.vz - (f.z - d.z) * d.vx > 0 ? 1 : -1; push(d.vz * s, -d.vx * s, 2.1); } } // (close by: step aside, it turns wide)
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
      return { x: dx / d * sp, y: -dz / d * sp, use: d < 1.3 && cd[sel] <= 0 && sinceUse > (TEST ? 1.2 : RUNS.length > 4 ? 0.9 : 1.5) };
    }

    // the city's camera zooms in on the runners and the eye, and out again when they spread
    const shot = framer(camera, { pitch: 1.12, side: 0.84, top: 0.7, bottom: 0.68, out: 4, into: 0.9, pan: 2.4, max: 32 });
    function fitCam(dt) {
      shot.clear();
      for (const f of F) if (f !== op) { shot.add(f.x - 0.6, 0, f.z + 0.6); shot.add(f.x + 0.6, 2.9, f.z); }
      if (phase === 'hunt') { shot.add(curP.x - 1.2, 0, curP.z); shot.add(curP.x + 1.2, 0, curP.z); }
      if (copT >= 0) { shot.add(-AX - 1, 0, -4.2); shot.add(AX + 1, 0, 4.2); }
      shot.aim(dt, { near: 21, far: 52, cx: 6, cz0: -3.4, cz1: 3, shake });
    }
    G.resize = () => fitCam(0);

    G.update = dt => {
      if (slow > 0) { slow -= dt; dt *= 0.3; } // the last one going down is seen slowly
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt * 1.5); sinceUse += dt;
      if ((logT -= dt) <= 0) el.log.classList.remove('pop');
      if ((cardT -= dt) <= 0) el.card.classList.remove('on');
      if (phase === 'intro') { if (pt <= 0) { phase = 'hunt'; ctx.banner('SURVIVE', 'the computer is online', TEST ? 0.6 : 1.4); log('ALL SYSTEMS ONLINE. HELLO.', true); ctx.tone({ type: 'sine', f0: 80, f1: 600, dur: 1.2, vol: 0.12 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const hunting = phase === 'hunt';
      if (hunting && !G.hold) {
        tR += dt; for (let k = 0; k < cd.length; k++) { const was = cd[k]; cd[k] = Math.max(0, cd[k] - dt); if (was > 0 && cd[k] <= 0) opScreen(); }
        const left = LIMIT - tR;
        if (left <= HOT && !over15) { over15 = true; hud.classList.add('ge-hot'); log(`OVERCLOCKING. ${Math.round(HOT)} SECONDS TO THE POLICE.`, true); ctx.banner('OVERCLOCK', 'everything recharges faster', TEST ? 0.5 : 1.4); }
        if (over15) for (let k = 0; k < cd.length; k++) if (cd[k] > 0 && (cd[k] = Math.max(0, cd[k] - dt * 0.5)) <= 0) opScreen();
        if (left <= 10 && Math.ceil(left) !== lastBeep && left > 0) { lastBeep = Math.ceil(left); ctx.tone({ type: 'square', f0: 1000, f1: 1000, dur: 0.05, vol: 0.05 }); }
        if (tR >= LIMIT) endRound('the police turned the computer off');
      }
      // the operator's eye
      if (hunting || phase === 'intro' && op && !op.seat.bot) { // (the eye can already be flown while everybody spreads out)
        let sx = 0, sy = 0, fire = false, next = false, pilot = !op || op.seat.bot;
        if (!pilot) {
          const k = ctx.ctl(op.seat); sx = k.x; sy = k.y; fire = k.pressed(0); next = k.pressed(1);
          if (sx || sy || fire || next) { idle = 0; if (auto) { auto = false; log(`${op.seat.name.toUpperCase()} IS BACK IN CONTROL`); } } else if (hunting) idle += dt;
          if (!auto && hunting && (idle > G.nap || !there(op.seat))) { auto = true; aiTgt = null; log('ADMINISTRATOR ASLEEP. DRIVING MYSELF.', true); ctx.vibrate(op.seat, 400); }
          pilot = auto;
        }
        if (pilot) { const a = autopilot(dt); sx = a.x; sy = a.y; fire = a.use; }
        curP.vx += (sx * CUR_V - curP.vx) * Math.min(1, dt * 12); curP.vz += (-sy * CUR_V - curP.vz) * Math.min(1, dt * 12);
        curP.x = clamp(curP.x + curP.vx * dt, -AX, AX); curP.z = clamp(curP.z + curP.vz * dt, -AZ, AZ);
        if (next) { sel = nextSel(); opScreen(); ctx.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.06, vol: 0.05 }); }
        if (fire && !use() && op && !pilot) ctx.tone({ type: 'square', f0: 200, f1: 150, dur: 0.1, vol: 0.05 });
      }
      const aim = hunting || phase === 'intro' && op && !op.seat.bot; cur.visible = aim; cur.position.set(curP.x, 0.07, curP.z); cur.rotation.y = T0 * 0.8; curM.color.set(cd[sel] <= 0 ? ABIL[sel].col : '#6a7a80'); cur.scale.setScalar(cd[sel] <= 0 ? 0.8 + Math.sin(T0 * 8) * 0.05 : 0.65);
      { const k = ABIL[sel].k, rd = cd[sel] <= 0; beam.visible = aim; beam.position.set(curP.x, 0.045, curP.z); beam.material.color.copy(curM.color); beam.material.opacity = rd ? 0.55 : 0.25;
        aimR.visible = aim && k !== 'car' && k !== 'drone'; aimR.position.set(curP.x, 0.06, curP.z); aimR.scale.setScalar(k === 'cage' ? CAGE_R : LASER_R); aimR.material.color.copy(curM.color); aimR.material.opacity = rd ? 0.8 : 0.35;
        aimL.visible = aim && rd && k === 'car'; if (aimL.visible) { const r = roadAt(curP.x, curP.z); aimL.position.set(r.h ? 0 : r.c, 0.035, r.h ? r.c : 0); aimL.scale.set(r.h ? AX * 2 : ROAD_W * 2, 1, r.h ? ROAD_W * 2 : AZ * 2); } }
      if (!G.hold) stepPowers(dt);
      stepFx(dt); stepPolice(dt); spray.userData.step(dt);
      // the runners
      for (const f of runners()) {
        const k = ctx.ctl(f.seat), b = f.seat.bot && hunting ? botRun(f) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, press = b ? b.press : k.pressed(0);
        f.inv = Math.max(0, f.inv - dt); f.dashCd -= dt; f.helpT -= dt; f.want = press ? 0.22 : f.want - dt; // (a DASH pressed a moment early still counts)
        if (f.y > 0) { // thrown by a hit
          f.vy -= 20 * dt; f.y += f.vy * dt; f.x += f.kx * dt; f.z += f.kz * dt; f.h += dt * 9;
          if (f.y <= 0) { f.y = 0; f.ch.st.move = 'sit'; f.ch.st.squash = 1; puff(f.x, 0.2, f.z, 0x8a8f98, 2); }
        }
        else if (phase === 'over') { f.vx = f.vz = 0; }
        else if (f.down) {
          if (press && f.helpT <= 0) { f.helpT = 1.5; ctx.tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.15, vol: 0.06 }); }
          // a friend standing next to you reboots you
          const m = Math.min(1, Math.hypot(sx, sy)); if (m > 0.15) { f.x += sx * CRAWL * dt; f.z -= sy * CRAWL * dt; f.h = Math.atan2(sx, -sy); } // drag yourself toward a friend
          let helper = null; for (const o of RUNS) if (!o.down && Math.hypot(o.x - f.x, o.z - f.z) < REV_R) { helper = o; break; }
          if (helper) f.rev += dt; else f.rev = Math.max(0, f.rev - dt * 0.5);
          if (f.wake > 0 && (f.wake -= dt) <= 0) { f.wake = 0; f.down = false; f.rev = 0; f.inv = 1.8; f.ch.st.move = 'stand'; ctx.vibrate(f.seat, 200); ctx.tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.3, vol: 0.08 }); runScreen(f); f.lastMsg = ''; paintRoster(); }
          else if (f.rev >= REV_T) { f.down = false; f.rev = 0; f.wake = 0; burst(f.x, 0.6, f.z, f.ring.userData.c, 8, 3); f.inv = 1.6; f.ch.st.move = 'stand'; helper.revives++; helper.pts++; log(pickOf(SAY.rev(helper.seat.name.toUpperCase(), f.seat.name.toUpperCase()))); ctx.vibrate(f.seat, 200); ctx.tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.3, vol: 0.08 }); runScreen(f); f.lastMsg = ''; paintRoster(); }
        } else {
          const m = Math.min(1, Math.hypot(sx, sy));
          if (f.want > 0 && f.dashCd <= 0) { const dx = m > 0.1 ? sx / m : Math.sin(f.h), dz = m > 0.1 ? -sy / m : Math.cos(f.h); f.want = 0; f.dashT = DASH_T; f.dashCd = DASH_CD; f.vx = dx * DASH_V; f.vz = dz * DASH_V; puff(f.x, 0.2, f.z, 0x9aa0aa, 2); ctx.tone({ type: 'sine', f0: 600, f1: 200, dur: 0.12, vol: 0.05 }); f.ch.st.squash = 0.5; }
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
        f.ch.root.position.set(f.x, f.y, f.z); f.ch.root.rotation.y = f.h; f.ch.update(T0, dt); f.ch.root.visible = !(f.inv > 0 && Math.floor(T0 * 12) % 2);
        f.help.visible = f.down && f.helpT > 0;
        f.ring.position.set(f.x, 0.05, f.z);
        if (f.down) { f.ring.material.color.copy(RED); f.ring.material.opacity = 0.9; f.ring.scale.setScalar(1.6 - f.rev / REV_T * 0.9 + Math.sin(T0 * 7) * 0.08); } else { f.ring.material.color.copy(f.ring.userData.c); const k = f.dashCd > 0 ? 1 - f.dashCd / DASH_CD : 1; f.ring.scale.setScalar(0.72 + 0.28 * k); f.ring.material.opacity = k < 1 ? 0.45 : 0.95; } // the ring under your feet is full again when DASH is
        shadows.setMatrixAt(si++, M.compose(v3.set(f.x, 0.03, f.z), q.identity(), s3.set(1.1, 1, 1.1)));
      }
      for (const d of DRONES) shadows.setMatrixAt(si++, d.on ? M.compose(v3.set(d.x, 0.03, d.z), q.identity(), s3.set(1.2, 1, 1.2)) : Z0);
      while (si < SH) shadows.setMatrixAt(si++, Z0);
      shadows.instanceMatrix.needsUpdate = true;
      fenceM.opacity = 0.4 + Math.sin(T0 * 3) * 0.15;
      // the HUD: the clock, the four powers' charge, the eye looking where the cursor is
      const left = Math.max(0, Math.ceil(hunting ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); if (left !== shown.left) { shown.left = left; el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; } el.clockBox.classList.toggle('hot', hunting && left <= 10);
      el.abil.forEach((e, k) => { const a = ABIL[k], p = cd[k] <= 0 ? 1 : clamp(1 - cd[k] / (a.cd * pace), 0, 1), v = p.toFixed(2); if (shown[k] !== v) { shown[k] = v; e.style.setProperty('--p', v); } e.classList.toggle('sel', k === sel); e.classList.toggle('rd', cd[k] <= 0); });
      { const v = `translate(${Math.round(curP.x / AX * 40)}%, ${Math.round(curP.z / AZ * 40)}%)`; if (v !== shown.eye) { shown.eye = v; el.pupil.style.transform = v; } }
      if (hunting && Math.floor(T0) !== Math.floor(T0 - dt)) statusAll();
      fitCam(dt);
    };
    G.dispose = () => { for (const f of F) { f.ch.dispose(); } scene.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.userData.baked) o.geometry.dispose(); }); posts.dispose(); shadows.dispose(); sparks.dispose(); smoke.mesh.dispose(); for (const o of own) { if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } else if (o.dispose) o.dispose(); } };
    startRound(); fitCam(0);
    return G;
  },
};
