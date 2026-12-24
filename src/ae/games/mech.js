// ---------- SUPER MECH: one of you drives a giant mech with a hot tub for a cockpit, the rest of you take it apart ----------
// A scrapyard at sundown. One player is the PILOT: the stick walks the mech, SMASH fires the boxing glove on a spring at
// whoever stands in front of it (it cannot reach behind itself) and sends wrecked cars flying through people. The second
// button is a weapon, and a new one every time the crew rips a piece off: ROCKETS, then the JUMP JETS, then the LASER MOUTH.
// Everyone else is the CREW, with two ways to bring it to its knees:
//   PROPANE  run over a tank, get close, THROW. Every hit fills the KNOCKDOWN bar, from behind twice as much.
//   the CABLE  grab the tow hook and run one lap round its legs: it trips, whatever the bar says. If the runner is
//            flattened the hook lies there a few seconds and a friend can finish the lap.
// While it is DOWN: CLIMB on and mash RIP. The pilot BUCKS: every phone up there says HOLD ON for a moment, and whoever is
// not holding flies off. Rip a piece loose and it gets up angrier, with the next weapon. The third piece is its heart.
// Flattened friends get up at once when somebody runs over to them. Wrecks stop the laser. Clock out: the pilot wins.
// Colours: red on the ground is about to hurt, green is good for the crew (tanks, the hook, the soft spot behind the mech).
// No physics engine: everyone is a circle, so is a car. Cars, tanks, rockets, rings, blasts and bits are instanced.
import * as THREE from 'three';
import { P, Gp, bake, SKIN } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';
import { softPuffs } from '../puffs.js';
import { skyDome, pools as lightPools, halos, glowTex } from '../dress.js';

const PI = Math.PI, TAU = PI * 2, AX = 16, AZ = 10;
const MS = 1.4, MECH_R = 2.3, MECH_V = [3.3, 3.8, 4.3], MECH_TURN = [2.6, 2.9, 3.2], CREW_R = 0.4, CREW_V = 5.6, CS = 1.2;
const FIST_WIND = [0.5, 0.45, 0.4], FIST_R = 1.75, FIST_REACH = 6.4, FIST_ARC = 1.45;
const ROCKET_T = 1.6, ROCKET_R = 1.7, JUMP_WIND = 0.55, JUMP_AIR = 0.8, JUMP_R = 3.9, JUMP_FAR = 10, LASER_WIND = 0.9, LASER_ON = 2.6, LASER_TURN = 0.85, LASER_W = 0.8;
const POWER_CD = [6.5, 5, 6.5], POWER = ['ROCKETS', 'JUMP', 'LASER'], PIECE = ['ROCKET ARM', 'JUMP JETS', 'HEART'];
const DOWN_T = 9, DIVE_T = 0.45, DIVE_CD = 1.1, DIVE_V = 10, THROW_RANGE = 9.5, BACK = PI * 0.69, RIP_TAP = 0.6, BUCK_TELL = 0.75, BUCK_CD = 2.1, SAFE_T = 1.3, LAP = 5.9;
// GAP: the mech stays this far off the walls, so there is always a way round behind it. SOON: a press a moment too early still counts. UP_TAP: a flattened friend who mashes gets up sooner
const GAP = 3.5, SOON = 0.35, UP_TAP = 0.22;
const CAR_R = 1.2, CAR_HURT = 5.5;
const SAY = {
  hit: n => [`${n} RANG ITS BELL`, `${n} FOUND A WEAK SPOT`, `NICE ONE ${n}`],
  back: n => [`${n} GOT IT IN THE BACK`, `${n}: SNEAK ATTACK`, `RIGHT IN THE EXHAUST, ${n}`],
  fist: (a, b) => [`${a} PUNCHED ${b}`, `${a} SENT ${b} TO THE SHADOW REALM`, `${b} CAUGHT THE GLOVE WITH THEIR FACE`],
  car: (a, b) => [`${a} PARKED A CAR ON ${b}`, `${b} GOT HIT BY A PARKED CAR`, `${b} DID NOT LOOK BOTH WAYS`],
  rocket: (a, b) => [`${b} ATE A ROCKET`, `${a} ROCKETED ${b}`, `${b} DID NOT MOVE`],
  jump: (a, b) => [`${a} LANDED ON ${b}`, `${b} IS A FOOTPRINT NOW`],
  laser: (a, b) => [`${a} TOASTED ${b}`, `${b} IS WELL DONE`],
  step: (a, b) => [`${a} STEPPED ON ${b}`, `${b} WAS UNDERFOOT`],
  fling: b => [`${b} DID NOT HOLD ON`, `${b} WENT FLYING`, `${b} LOST THEIR GRIP`],
  save: (a, b) => [`${a} PICKED ${b} UP`, `${a} PEELED ${b} OFF THE FLOOR`],
  up: ['IT IS BACK UP', 'THE MECH GETS UP. GRUMPY.', 'IT SHOOK IT OFF'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// a box with its edges cut off, so the light finds them
function cham(w, h, d, b = 0.12) { const x = w / 2 - b, y = h / 2 - b, s = new THREE.Shape(); s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }

export default {
  id: 'mech', title: 'SUPER MECH', color: '#FF3B6B', phoneBg: '#14070C', music: 'battle', musicVol: 0.42,
  tagline: 'One of you built a giant mech in the garage. The rest of you have propane.',
  tags: ['Boss fight', 'One mech vs everyone', 'Until it drops'],
  story: 'Somebody\'s cousin spent a whole summer in the garage and came out with a forty-foot robot. It has a boxing glove on a spring, a rocket arm, and a hot tub where the cockpit should be. Tonight it got loose in the scrapyard behind the bar. One of you is in the hot tub. Everyone else found the propane.',
  how: ['One friend drives the SUPER MECH: SMASH punches people and cars. The other button is its weapon, and it gets a new one every time it loses a piece.', 'Everyone else: grab propane, get close, THROW. From behind counts double. Fill the KNOCKDOWN bar and it drops.', 'Or grab the TOW HOOK and run one lap round its legs: it trips at once.', 'When it is down, CLIMB on and mash RIP. When your phone says HOLD ON, hold on. Rip three pieces off before the clock runs out.'],
  phone: 'Crew: stick runs, THROW lobs a tank, DIVE rolls. On the mech: mash RIP, hold HOLD ON.\nPilot: stick walks, SMASH punches, the other button is your weapon.',
  drinks: 'Crew: a sip every time you get flattened (4 at most). Mech in pieces: the pilot drinks 3 and the best wrecker hands out 3. Clock runs out: the pilot hands out 3 and the whole crew drinks 1.',
  wins: 'The crew wins if it rips off all three pieces before the clock runs out. Otherwise the pilot wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    let L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const LIMIT = Math.max(20, ctx.opt('smt', 200)), INTRO = TEST ? 1 : 5;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x33284a); scene.fog = new THREE.Fog(0x44304c, 55, 110);
    const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 200);
    scene.add(new THREE.HemisphereLight(0xb4b4ff, 0x6a5448, 1.6));
    const sun = new THREE.DirectionalLight(0xffdcb0, 2.9); sun.position.set(-15, 20, 13); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 18, bottom: -18, near: 1, far: 70 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['mc-stomp', 'kenney-impact/impactMetal_heavy_002.ogg'], ['mc-boom', 'kenney-scifi/explosionCrunch_002.ogg'], ['mc-big', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['mc-clank', 'kenney-impact/impactPlate_heavy_001.ogg'], ['mc-step', 'kenney-impact/impactPunch_heavy_002.ogg'], ['mc-win', 'kenney-jingles/jingles_HIT05.ogg'], ['mc-car', 'kenney-impact/impactMetal_heavy_004.ogg'], ['mc-zap', 'kenney-scifi/forceField_000.ogg'], ['mc-tear', 'kenney-scifi/impactMetal_001.ogg']]) ctx.sound(nm, f);
    const snd = (k, v = 0.7, alt = 'thud') => ctx.sfx(ctx.hasSound(k) ? k : alt, v);
    const Z = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), s3 = new THREE.Vector3(), col = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
    const inst = (geo, mat, k, shadow = false) => { const m = new THREE.InstancedMesh(keep(geo), mat, k); m.frustumCulled = false; m.castShadow = shadow; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < k; i++) m.setMatrixAt(i, Z); scene.add(m); insts.push(m); return m; }, insts = [];
    const flat = (color, opacity, add = false) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...(add ? { blending: THREE.AdditiveBlending } : {}) }));
    const geoOf = g => { bake(g, [], { shadows: false }); return g.children.find(o => o.userData.baked).geometry; };

    // ----- the scrapyard at sundown: packed dirt with tyre tracks, walls of crushed cars, a crane, the back of the bar -----
    const wreckGeo = (() => {
      const W = 0xffffff, DK = 0x1c1c22, g = Gp(
        P(cham(1.3, 0.5, 2.7, 0.12), W, [0, 0.55, 0]), P(cham(1.14, 0.46, 1.35, 0.16), W, [0, 0.96, -0.15]), P(cham(1.18, 0.3, 1.1, 0.06), 0x25303c, [0, 0.95, -0.15]), P(cham(0.98, 0.3, 1.4, 0.06), 0x25303c, [0, 0.95, -0.15]),
        P(new THREE.BoxGeometry(1.24, 0.14, 0.12), 0x8a8a92, [0, 0.42, 1.34]), P(new THREE.BoxGeometry(1.24, 0.14, 0.12), 0x8a8a92, [0, 0.42, -1.34]), P(new THREE.BoxGeometry(0.9, 0.06, 0.7), 0x3a3a40, [0.05, 0.81, 0.85], { r: [0.05, 0.1, 0] }),
        P(new THREE.BoxGeometry(0.26, 0.14, 0.05), 0xfff0c0, [-0.42, 0.6, 1.36]), P(new THREE.BoxGeometry(0.26, 0.14, 0.05), 0x55555a, [0.42, 0.6, 1.36]), P(new THREE.BoxGeometry(0.24, 0.12, 0.05), 0xc02a2a, [-0.44, 0.6, -1.36]), P(new THREE.BoxGeometry(0.24, 0.12, 0.05), 0xc02a2a, [0.44, 0.6, -1.36]));
      for (const [x, z] of [[-0.62, 0.85], [0.62, 0.85], [-0.62, -0.85], [0.62, -0.85]]) g.add(P(new THREE.CylinderGeometry(0.3, 0.3, 0.24, 12), DK, [x, 0.3, z], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 8), 0x9a9aa2, [x, 0.3, z], { r: [0, 0, PI / 2] }));
      return geoOf(g);
    })();
    const wallGeo = geoOf(Gp( // a car in the walls: the same shape without what nobody can see from here (a hundred and more of them stand there)
      P(new THREE.BoxGeometry(1.3, 0.5, 2.7), 0xffffff, [0, 0.55, 0]), P(cham(1.14, 0.46, 1.35, 0.16), 0xffffff, [0, 0.96, -0.15]), P(new THREE.BoxGeometry(1.18, 0.24, 0.98), 0x25303c, [0, 0.95, -0.15]), P(new THREE.BoxGeometry(0.98, 0.24, 1.38), 0x25303c, [0, 0.95, -0.15]), P(new THREE.BoxGeometry(1.24, 0.14, 2.8), 0x8a8a92, [0, 0.4, 0]),
      ...[[-0.62, 0.85], [0.62, 0.85], [-0.62, -0.85], [0.62, -0.85]].map(([x, z]) => P(new THREE.CylinderGeometry(0.3, 0.3, 0.24, 8), 0x1c1c22, [x, 0.3, z], { r: [0, 0, PI / 2] }))));
    const PAINT = [0xc8452e, 0x2f7fb8, 0x7f9a3c, 0xd8a838, 0xb8b4ac, 0x7a4f96, 0xd87838, 0x3f9a92], PAINT2 = [0x8a3a2c, 0x34607c, 0x5a6a38, 0x8a7238, 0x77747a, 0x55406a, 0x8a5434, 0x3a6a66];
    {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d'), R = Math.random;
      x.fillStyle = '#a39a8a'; x.fillRect(0, 0, 1024, 640);
      for (let i = 0; i < 60; i++) { x.fillStyle = ['#8d8477', '#b5ab98', '#988c7a'][i % 3]; x.globalAlpha = 0.25; x.beginPath(); x.ellipse(R() * 1024, R() * 640, 40 + R() * 120, 20 + R() * 60, R() * PI, 0, TAU); x.fill(); }
      x.globalAlpha = 1; for (let i = 0; i < 5200; i++) { const g = R(); x.fillStyle = g < 0.45 ? '#8a8072' : g < 0.85 ? '#bcb19c' : '#6c645c'; const s = 1.5 + R() * 3; x.fillRect(R() * 1024, R() * 640, s, s); }
      x.lineCap = 'butt'; for (let i = 0; i < 9; i++) { const y = R() * 640, b = (R() - 0.5) * 420; for (const o of [0, 26]) { x.strokeStyle = 'rgba(66,56,52,.34)'; x.lineWidth = 13; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(-20, y + o); x.bezierCurveTo(300, y + b + o, 700, y - b + o, 1044, y + b * 0.5 + o); x.stroke(); } } x.setLineDash([]);
      for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(40,26,30,${0.18 + R() * 0.2})`; x.beginPath(); x.ellipse(R() * 1024, R() * 640, 12 + R() * 34, 8 + R() * 18, R() * PI, 0, TAU); x.fill(); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(AX * 2 + 2, AZ * 2 + 2)), keep(new THREE.MeshLambertMaterial({ map: tx }))); ground.rotation.x = -PI / 2; ground.receiveShadow = true; scene.add(ground);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(200, 160)), keep(new THREE.MeshLambertMaterial({ color: 0x6e6460 }))); out.rotation.x = -PI / 2; out.position.y = -0.04; scene.add(out);
      scene.add(skyDome(keep, [[-1, 0x5a3440], [-0.05, 0xc8643c], [0.12, 0xe8905a], [0.4, 0x7a4a7c], [1, 0x2a2450]], { r: 120 }));
      // the walls: crushed cars, three to six high; the outer row stands in nobody's light, so only the inner one casts a shadow
      const inner = [], outer = [], pile = (x0, z0, rot, h, walls) => { let y = 0; for (let k = 0; k < h; k++) { const sq = 0.5 + rnd() * 0.25; walls.push([x0 + (rnd() - 0.5) * 0.4, y, z0 + (rnd() - 0.5) * 0.3, rot + (rnd() - 0.5) * 0.3 + (rnd() < 0.5 ? PI : 0), sq, (rnd() - 0.5) * 0.1]); y += 1.12 * sq; } };
      for (let x0 = -AX - 1; x0 <= AX + 1; x0 += 3) { pile(x0, -AZ - 1.5, PI / 2, 2 + Math.floor(rnd() * 2), inner); pile(x0 + 0.6, -AZ - 3.2, PI / 2, 4 + Math.floor(rnd() * 3), outer); }
      for (let z0 = -AZ + 0.4; z0 <= AZ; z0 += 3) for (const s of [-1, 1]) { pile(s * (AX + 1.6), z0, 0, 2 + Math.floor(rnd() * 2), inner); pile(s * (AX + 3.4), z0 - 0.7, 0, 3 + Math.floor(rnd() * 3), outer); }
      keep(wallGeo); for (const walls of [inner, outer]) { const wm = new THREE.InstancedMesh(wallGeo, SKIN, walls.length); walls.forEach(([x0, y, z0, ry, sq, rz], i) => { wm.setMatrixAt(i, m4.compose(v3.set(x0, y, z0), q4.setFromEuler(e3.set(0, ry, rz)), s3.set(1.12, sq, 1.08))); wm.setColorAt(i, col.set(PAINT2[Math.floor(rnd() * PAINT2.length)])); });
      wm.castShadow = walls === inner; wm.receiveShadow = true; scene.add(wm); insts.push(wm); }
      const yard = new THREE.Group(), add = (...m) => yard.add(...m);
      for (let x0 = -AX - 1; x0 <= AX + 1; x0 += 1.5) add(P(new THREE.TorusGeometry(0.46, 0.2, 6, 12), 0x2a262c, [x0, 0.2, AZ + 1.2], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.46, 0.2, 6, 12), 0x343038, [x0 + 0.7, 0.24, AZ + 1.45], { r: [PI / 2, 0, 0] }));
      for (const s of [-1, 1]) add(P(new THREE.CylinderGeometry(0.16, 0.24, 9, 6), 0x55505a, [s * (AX + 1), 4.5, -AZ - 1]), P(new THREE.BoxGeometry(1.9, 0.9, 0.5), 0x2a2a2e, [s * (AX + 1), 9.1, -AZ - 1], { r: [-0.4, s * -0.8, 0] }));
      add(P(new THREE.BoxGeometry(0.7, 14, 0.7), 0xe8b030, [10, 7, -AZ - 6]), P(new THREE.BoxGeometry(16, 0.6, 0.6), 0xe8b030, [5, 14, -AZ - 6]), P(new THREE.BoxGeometry(14, 7, 1), 0x6a4038, [-8, 3.5, -AZ - 7]), P(new THREE.BoxGeometry(14.6, 0.4, 1.6), 0x3a2628, [-8, 7.1, -AZ - 7]));
      bake(yard, [], { shadows: true }); scene.add(yard);
      const neon = new THREE.Mesh(keep(new THREE.PlaneGeometry(6, 1.3)), keep(new THREE.MeshBasicMaterial({ color: 0xff3b6b }))); neon.position.set(-8, 5.4, -AZ - 6.4); scene.add(neon);
      const soft = glowTex(keep); scene.add(halos(keep, [[-AX - 1, 9.1, -AZ - 0.6, 2.4, 0xffe0a0, 0.9], [AX + 1, 9.1, -AZ - 0.6, 2.4, 0xffe0a0, 0.9], [-8, 5.4, -AZ - 6.2, 5, 0xff3b6b, 0.6]], { at: [0, 20, 20], tex: soft }));
      scene.add(lightPools(keep, [[-AX + 4, -AZ + 3, 7, 5, 0xffd090, 0.22], [AX - 4, -AZ + 3, 7, 5, 0xffd090, 0.22]], { tex: soft, y: 0.025 }));
    }

    // ----- the mech, facing +z: legs, hips, a chest with a face, the hot tub on top, the glove on its spring, and the three
    // pieces that can be ripped off it: the rocket arm, the jump jets, the heart behind the grille -----
    const M = { x: 0, z: -3, y: 0, h: 0, v: 0, walk: 0, dip: 0, knock: 0, down: 0, stage: 0, seg: 0, fist: null, fistCd: 1.2, powerCd: 3, jump: null, laser: null, buck: null, buckCd: 0, hits: 0, flash: 0, wantA: 0, wantB: 0, tx: 0, tz: 0, twist: 0, dead: false, idle: 0, auto: false, touched: false };
    const mech = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), tub = new THREE.Group(), podArm = new THREE.Group(), jets = new THREE.Group(), cowl = new THREE.Group();
    mech.add(hips); hips.add(torso); torso.add(tub, podArm, jets, cowl); mech.scale.setScalar(MS); scene.add(mech);
    const RED = 0xe02a50, CREAM = 0xf4e4c4, DK = 0x2c2a34, GR = 0x7c7e8c;
    const legs = [-1, 1].map(s => {
      const thigh = new THREE.Group(), knee = new THREE.Group(); thigh.position.set(s * 1.05, 0, 0); hips.add(thigh); knee.position.set(0, -1.45, 0); thigh.add(knee);
      thigh.add(P(cham(0.7, 1.5, 0.8), GR, [0, -0.7, 0]), P(new THREE.CylinderGeometry(0.52, 0.52, 0.85, 14), DK, [0, 0, 0], { r: [0, 0, PI / 2] }), P(cham(0.86, 0.8, 0.95), RED, [s * 0.04, -0.62, 0.05]));
      knee.add(P(new THREE.SphereGeometry(0.46, 14, 10), DK, [0, 0, 0]), P(cham(0.5, 0.4, 0.3, 0.1), CREAM, [0, 0.02, 0.4]), P(cham(0.62, 1.3, 0.7), GR, [0, -0.7, 0]), P(cham(0.98, 0.95, 1.05, 0.16), RED, [0, -0.85, 0.04]), P(cham(1.25, 0.42, 1.9, 0.14), DK, [0, -1.35, 0.25]), P(cham(1.1, 0.36, 0.5, 0.14), CREAM, [0, -1.33, 1.1]));
      return { s, thigh, knee };
    });
    hips.add(P(cham(1.9, 0.6, 1.1), DK, [0, 0.05, 0]), P(cham(0.7, 0.7, 1.3), CREAM, [0, -0.05, 0.05]));
    torso.position.y = 0.4;
    // the frame under the armor (all that is left once the cowl is off)
    torso.add(P(new THREE.CylinderGeometry(0.75, 0.6, 0.4, 14), DK, [0, 0.1, 0]), P(cham(2.3, 1.5, 1.6), DK, [0, 1.05, -0.05]), P(cham(2.5, 0.3, 1.9), GR, [0, 1.95, -0.05]));
    for (let i = 0; i < 4; i++) torso.add(P(new THREE.BoxGeometry(2.36, 0.09, 1.66), GR, [0, 0.55 + i * 0.32, -0.05]));
    // the cowl: its red chest, cream belly, brow and grille of teeth
    cowl.add(P(cham(2.9, 1.25, 2.2, 0.22), RED, [0, 1.3, 0]), P(cham(2.4, 0.62, 1.95, 0.16), CREAM, [0, 0.48, 0.02]), P(cham(1.75, 0.24, 0.3, 0.08), DK, [0, 1.72, 1.08], { r: [0.25, 0, 0] }), P(cham(1.5, 0.5, 0.12, 0.05), DK, [0, 1.0, 1.1]));
    for (const s of [-1, 1]) cowl.add(P(cham(0.8, 0.16, 0.2, 0.05), DK, [s * 0.5, 1.68, 1.16], { r: [0, 0, s * 0.32] }));
    for (let i = 0; i < 6; i++) cowl.add(P(new THREE.BoxGeometry(0.17, 0.2 + (i % 2) * 0.05, 0.06), CREAM, [-0.55 + i * 0.22, 1.12 - (i % 2) * 0.24, 1.18]));
    for (const s of [-1, 1]) cowl.add(P(cham(0.5, 0.75, 1.3, 0.14), CREAM, [s * 1.45, 1.35, 0]));
    // the hot tub: a wooden barrel, a rail, a towel, a duck
    tub.position.set(0, 2.1, -0.1);
    tub.add(P(new THREE.CylinderGeometry(1.22, 1.05, 0.85, 20), 0xa86a3c, [0, 0.42, 0]), P(new THREE.CylinderGeometry(1.12, 1.12, 0.06, 20), 0x54d8ee, [0, 0.86, 0]), P(new THREE.TorusGeometry(1.2, 0.09, 8, 24), 0x7a4a2a, [0, 0.86, 0], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(1.17, 0.04, 6, 24), 0xc8c8d0, [0, 0.55, 0], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(1.1, 0.04, 6, 24), 0xc8c8d0, [0, 0.2, 0], { r: [PI / 2, 0, 0] }),
      P(new THREE.BoxGeometry(0.5, 0.7, 0.06), 0xffffff, [0.85, 0.55, 0.85], { r: [0, 0.78, 0] }), P(new THREE.SphereGeometry(0.17, 10, 8), 0xffd23a, [-0.62, 0.86, 0.5]), P(new THREE.SphereGeometry(0.11, 10, 8), 0xffd23a, [-0.62, 1.04, 0.56]), P(new THREE.ConeGeometry(0.05, 0.12, 6), 0xff7a2a, [-0.62, 1.03, 0.69], { r: [PI / 2, 0, 0] }));
    // the rocket arm
    podArm.position.set(2.0, 1.5, 0);
    podArm.add(P(new THREE.SphereGeometry(0.55, 14, 10), DK, [-0.25, 0, 0]), P(cham(1.15, 1.25, 1.9, 0.18), RED, [0.45, -0.1, 0.25]), P(cham(1.0, 1.1, 0.2, 0.06), DK, [0.45, -0.1, 1.2]), P(cham(1.2, 0.2, 1.4, 0.06), CREAM, [0.45, 0.55, 0.2]));
    for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) podArm.add(P(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 10), 0xfff0c0, [0.45 + (k - 0.5) * 0.46, 0.25 - r * 0.35, 1.32], { r: [PI / 2, 0, 0] }), P(new THREE.ConeGeometry(0.11, 0.2, 10), 0xff4a3a, [0.45 + (k - 0.5) * 0.46, 0.25 - r * 0.35, 1.4], { r: [PI / 2, 0, 0] }));
    // the jump jets on its back
    for (const s of [-1, 1]) jets.add(P(new THREE.CylinderGeometry(0.38, 0.3, 1.5, 14), GR, [s * 0.72, 1.25, -1.3]), P(new THREE.SphereGeometry(0.38, 14, 8), CREAM, [s * 0.72, 2.0, -1.3]), P(new THREE.CylinderGeometry(0.28, 0.46, 0.45, 14), DK, [s * 0.72, 0.4, -1.3]), P(cham(0.5, 0.2, 0.5, 0.05), RED, [s * 0.72, 1.3, -1.05]));
    // the glove's shoulder; the glove and its spring are placed every frame
    torso.add(P(new THREE.SphereGeometry(0.62, 14, 10), DK, [-1.75, 1.5, 0]), P(cham(0.95, 0.8, 1.05, 0.18), RED, [-1.95, 1.78, 0], { r: [0, 0, 0.25] }));
    const glove = new THREE.Group(); glove.add(P(new THREE.SphereGeometry(0.72, 18, 14), 0xffb02e, [0, 0, 0.25], { s: [1, 0.92, 1.12] }), P(new THREE.SphereGeometry(0.33, 12, 10), 0xffb02e, [0.55, 0.25, 0.1], { s: [0.8, 0.8, 1.3] }), P(new THREE.CylinderGeometry(0.46, 0.52, 0.42, 16), 0xffffff, [0, 0, -0.55], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.5, 0.06, 6, 18), 0xe02a50, [0, 0, -0.5])); torso.add(glove);
    const springGeo = (() => { class Coil extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * TAU * 7; return o.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, t); } } return new THREE.TubeGeometry(new Coil(), 90, 0.055, 5); })();
    const spring = new THREE.Mesh(keep(springGeo), keep(new THREE.MeshStandardMaterial({ color: 0xc8ccd8, metalness: 0.5, roughness: 0.4 }))); spring.castShadow = true; spring.userData.keep = true; torso.add(spring);
    bake(tub, [], { shadows: true }); bake(podArm, [], { shadows: true }); bake(jets, [], { shadows: true }); bake(cowl, [], { shadows: true }); bake(glove, [], { shadows: true });
    bake(torso, [tub, podArm, jets, cowl, glove, spring], { shadows: true }); for (const l of legs) bake(l.thigh, [l.knee], { shadows: true }); bake(hips, [torso, ...legs.map(l => l.thigh)], { shadows: true });
    const eyeM = keep(new THREE.MeshBasicMaterial({ color: 0xfff2a8 })), eyes = new THREE.Group(); for (const s of [-1, 1]) { const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.24, 14, 10)), eyeM); e.scale.set(1.2, 0.85, 0.5); e.position.set(s * 0.52, 1.48, 1.08); eyes.add(e); } torso.add(eyes);
    const heartM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b6b })), heart = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(0.62, 1)), heartM); heart.position.set(0, 1.1, -0.05); heart.scale.set(1.75, 1, 1.5); heart.visible = false; torso.add(heart);
    const hipH = 3.02, PIECES = [podArm, jets, cowl];

    // ----- things in the yard -----
    const CARS = 9, carMesh = inst(wreckGeo, SKIN, CARS, true); carMesh.receiveShadow = true;
    const cars = []; // { x, z, h, vx, vz, spin, y, hp, col, tip }
    const TANKS = 18, tankMesh = inst(geoOf(Gp(P(new THREE.CapsuleGeometry(0.29, 0.44, 4, 12), 0xf6f6f0, [0, 0, 0]), P(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 14), 0x2ad86a, [0, 0, 0]), P(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 10), 0x9a9aa2, [0, 0.52, 0]), P(new THREE.TorusGeometry(0.14, 0.035, 5, 10), 0x55555a, [0, 0.62, 0], { r: [PI / 2, 0, 0] }))), SKIN, TANKS, true);
    const tanks = [], bombs = [], rockets = [];
    // rings on the ground: red ones are about to hurt, green ones are worth running to, a crew member stands on their own colour
    const RINGS = 40, rings = inst(new THREE.RingGeometry(0.84, 1, 40).rotateX(-PI / 2), flat(0xffffff, 0.95), RINGS), dots = inst(new THREE.CircleGeometry(1, 36).rotateX(-PI / 2), flat(0xff1838, 0.42), 8);
    rings.renderOrder = dots.renderOrder = 2; let ringI = 0, dotI = 0;
    const ring = (x, z, r, c, y = 0.06) => { if (ringI >= RINGS) return; rings.setMatrixAt(ringI, m4.compose(v3.set(x, y, z), q4.identity(), s3.set(r, 1, r))); rings.setColorAt(ringI++, col.set(c)); };
    const danger = (x, z, r, k) => { ring(x, z, r, 0xff2040, 0.075); if (dotI < 8) dots.setMatrixAt(dotI++, m4.compose(v3.set(x, 0.055, z), q4.identity(), s3.set(r * Math.max(0.02, k), 1, r * Math.max(0.02, k)))); };
    const wedgeM = flat(0x3aff8a, 0), wedge = new THREE.Mesh(keep(new THREE.RingGeometry(MECH_R + 0.5, THROW_RANGE - 1, 28, 1, PI / 2 - (PI - BACK), (PI - BACK) * 2).rotateX(PI / 2)), wedgeM); wedge.position.y = 0.05; wedge.renderOrder = 1; scene.add(wedge);
    const rocketMesh = inst(new THREE.ConeGeometry(0.24, 1.1, 8).rotateX(PI), keep(new THREE.MeshBasicMaterial({ color: 0xffe0a0 })), 6);
    const BLASTS = 18, blastMesh = inst(new THREE.IcosahedronGeometry(1, 2), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), BLASTS), blasts = Array.from({ length: BLASTS }, () => ({ x: 0, y: 0, z: 0, r: 1, t: 9, T: 0.5 })); let blastI = 0;
    const PUFFS = 44, puffs = softPuffs(PUFFS, keep, { detail: 8 }), puf = Array.from({ length: PUFFS }, () => ({ t: 9, T: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, c: 0, a: 0.5 })); scene.add(puffs.mesh); insts.push(puffs.mesh); let pufI = 0;
    const puff = (x, y, z, s, c, { vx = 0, vy = 0.8, vz = 0, T = 1, a = 0.55 } = {}) => Object.assign(puf[pufI++ % PUFFS], { x, y, z, s, c, vx, vy, vz, T, a, t: 0 });
    const dust = (x, z, r, k = 7) => { for (let i = 0; i < k; i++) { const a = i / k * TAU + rnd(); puff(x + Math.sin(a) * r * 0.5, 0.35, z + Math.cos(a) * r * 0.5, 0.5 + r * 0.16, 0xc8bca8, { vx: Math.sin(a) * r * 1.3, vz: Math.cos(a) * r * 1.3, vy: 0.7, T: 0.75, a: 0.5 }); } };
    const BITS = 60, bits = inst(new THREE.BoxGeometry(0.34, 0.1, 0.26), keep(new THREE.MeshStandardMaterial({ roughness: 0.6 })), BITS), bit = Array.from({ length: BITS }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, s: 1 })); let bitI = 0;
    const scrap = (x, y, z, k, cs) => { for (let i = 0; i < k; i++) { const a = rnd() * TAU, v = 2 + rnd() * 5, j = bitI++ % BITS; Object.assign(bit[j], { t: 0, x, y, z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 3 + rnd() * 5, r: rnd() * 6, w: 4 + rnd() * 9, s: 0.6 + rnd() * 1.1 }); bits.setColorAt(j, col.set(cs[i % cs.length])); } if (bits.instanceColor) bits.instanceColor.needsUpdate = true; };
    const blast = (x, y, z, r, T = 0.45) => { Object.assign(blasts[blastI++ % BLASTS], { x, y, z, r, t: 0, T }); puff(x, y + r * 0.4, z, r * 0.8, 0x4a4048, { vy: 1.8, T: 1.1, a: 0.6 }); };
    const waveM = flat(0xfff0c0, 0, true), wave = new THREE.Mesh(keep(new THREE.RingGeometry(0.8, 1, 48).rotateX(-PI / 2)), waveM); wave.position.y = 0.09; scene.add(wave); let waveT = 9, waveR = 4;
    // what the fight leaves on the ground: a scorched dent under every punch, rocket, landing and burst car (the oldest goes first)
    const MARKS = 22, markMesh = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 60); g.addColorStop(0, 'rgba(34,24,30,.78)'); g.addColorStop(0.5, 'rgba(44,32,36,.5)'); g.addColorStop(0.78, 'rgba(52,40,42,.2)'); g.addColorStop(1, 'rgba(52,40,42,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = 'rgba(30,22,28,.34)'; x.lineWidth = 2; for (let i = 0; i < 7; i++) { let a = i / 7 * TAU + rnd() * 0.5, q = 10; x.beginPath(); x.moveTo(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); for (let k = 0; k < 3; k++) { a += (rnd() - 0.5) * 0.7; q += 6 + rnd() * 6; x.lineTo(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } x.stroke(); }
      return inst(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false })), MARKS); })(); let markI = 0;
    const mark = (x, z, r) => { markMesh.setMatrixAt(markI++ % MARKS, m4.compose(v3.set(x, 0.02 + (markI % MARKS) * 0.0008, z), q4.setFromAxisAngle(UP, rnd() * TAU), s3.set(r, 1, r))); markMesh.instanceMatrix.needsUpdate = true; };
    // its eyes light up the ground it is looking at: everyone can see from afar which way the glove points
    const beamM = keep(new THREE.MeshBasicMaterial({ map: glowTex(keep), color: 0xffd870, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), beam = new THREE.Mesh(keep(new THREE.PlaneGeometry(7.5, 8.5).rotateX(-PI / 2).translate(0, 0, 5.4)), beamM); beam.position.y = 0.04; scene.add(beam);
    // a friend behind the mech shows through it as a shape in their own colour
    const seeM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, depthFunc: THREE.GreaterDepth })), seeMesh = inst(new THREE.CapsuleGeometry(0.42, 0.95, 4, 12), seeM, 7); seeMesh.renderOrder = 6;
    const hidden = f => { const cx = camera.position.x - f.x, cy = camera.position.y - 1, cz = camera.position.z - f.z; for (let k = 1; k <= 12; k++) { const q = k * 0.032, y = 1 + cy * q; if (y > 11 + M.y) return false; if (y > M.y && Math.hypot(f.x + cx * q - M.x, f.z + cz * q - M.z) < 2.7) return true; } return false; };
    // the laser: a strip on the ground and a sheet of light from the mouth down to it
    const stripM = flat(0xff3050, 0, true), strip = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5)), stripM), hotM = flat(0xffffff, 0), hot = new THREE.Mesh(strip.geometry, hotM), sheetG = keep(new THREE.BufferGeometry()); strip.position.y = 0.1; hot.position.y = 0.12; strip.renderOrder = 3; hot.renderOrder = 4;
    sheetG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); const sheet = new THREE.Mesh(sheetG, flat(0xff4a60, 0.5, true)); sheet.frustumCulled = false; sheet.renderOrder = 5; strip.visible = hot.visible = sheet.visible = false; scene.add(strip, hot, sheet);
    // the tow cable: a winch at the back wall, the hook, links from one to the other round the mech's legs
    const WX = (rnd() < 0.5 ? -1 : 1) * 9, WZ = -AZ - 0.1;
    { const w = Gp(P(cham(2.2, 0.9, 1.1, 0.1), 0xe8b030, [0, 0.5, 0]), P(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 16), 0x3a3840, [0, 1.2, 0.1], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.5, 0.5, 1.34, 16), 0xb8bcc8, [0, 1.2, 0.1], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 16), 0xe8b030, [-0.72, 1.2, 0.1], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 16), 0xe8b030, [0.72, 1.2, 0.1], { r: [0, 0, PI / 2] })); bake(w, [], { shadows: true }); w.position.set(WX, 0, WZ); scene.add(w); }
    const LINKS = 40, linkMesh = inst(new THREE.CylinderGeometry(0.09, 0.09, 1, 6), keep(new THREE.MeshStandardMaterial({ color: 0x8affb0, emissive: 0x1a8a4a, roughness: 0.5 })), LINKS, false);
    const hookObj = Gp(P(new THREE.TorusGeometry(0.42, 0.13, 8, 16, PI * 1.45), 0x3aff8a, [0, 0, 0], { r: [0, 0, 0.6] }), P(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 8), 0xffffff, [0, 0.6, 0])); bake(hookObj, [], { shadows: true }); hookObj.visible = false; scene.add(hookObj);
    const C = { st: 'wait', t: TEST ? 1e9 : 14, x: WX, z: -AZ + 1.4, by: null, acc: 0, last: 0 };

    // ----- people -----
    const F = players.map(seat => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); tag.position.y = ch.height + 0.45; ch.root.add(tag); scene.add(ch.root);
      return { seat, ch, tag, x: 0, z: 0, h: PI, vx: 0, vz: 0, held: '', ko: 0, kos: 0, safe: 0, want: 0, wantDive: 0, dive: 0, diveCd: 0, dx: 0, dz: 0, climb: -1, hold: false, air: null, dmg: 0, pieces: 0, saves: 0, trips: 0, still: 0, y: 0, swing: 0, scr: '', kick: 0, ai: { t: 0, ox: 0, oz: 0, held: 0, dodge: 0, hold: false }, kills: 0 };
    });
    // the pilot: the player with the fewest wins tonight gets the mech (a seeded coin toss between equals); alone, the mech drives itself
    const pilot = n === 1 ? null : shuffle(F, rnd).sort((a, b) => (a.seat.wins || 0) - (b.seat.wins || 0))[0];
    if (pilot) { pilot.tag.visible = false; pilot.ch.root.scale.setScalar(1.35); pilot.ch.st.move = 'drive'; pilot.ch.root.position.set(0, 0.62, -0.1); tub.add(pilot.ch.root); }
    const crew = F.filter(f => f !== pilot), NC = crew.length, PN = pilot ? pilot.seat.name : 'THE MECH';
    const LONG = clamp(LIMIT / 200, 0.6, 1.5); // SHORT and LONG nights: a smaller or a bigger KNOCKDOWN bar
    const SEG = Math.max(3, ctx.opt('smcore', (NC < 2 ? 8 : 4 + 12 * NC))), segHp = s => SEG * (1 + s * 0.15), knockMax = () => Math.max(3, Math.round(ctx.opt('smknock', (NC < 2 ? 5.8 : 2 + NC * 5) * LONG) * (1 + M.stage * 0.22)));
    const TANK_MAX = Math.min(TANKS - NC - 3, 2 + NC), TANK_EVERY = 4 / (1 + NC * 0.28);
    // the mech against one friend is slow and patient, against six it does not stop
    const E = clamp((NC - 1) / 5, 0, 1), mix = (a, b) => a + (b - a) * E, PACE = mix(0.62, 1.08), WIND = FIST_WIND.map(w => w * mix(1.4, 0.95)), FCD = mix(1.8, 0.6), PCD = mix(1.7, 0.95), SALVO = Math.min(NC, 4), SIT = TEST ? 1.5 : mix(2.6, 5.5);
    M.seg = SEG;
    const pilotTag = pilot ? ctx.nameTag(pilot.seat.name, ctx.color(pilot.seat), { scale: 2.4 }) : ctx.nameTag('AUTOPILOT', '#FF3B6B', { scale: 2.4 }); scene.add(pilotTag);
    const able = f => f.ko <= 0 && !f.air && f.climb < 0;

    // ----- the HUD: the three pieces, the KNOCKDOWN bar, one line that says what to do now, the clock, the crew -----
    hud.innerHTML = `<div class="mc-vig"></div>
      <div class="mc-boss"><div class="mc-name"><b>SUPER MECH</b><span class="mc-pilot"></span></div>
        <div class="mc-segs">${PIECE.map(p => `<div class="mc-seg"><i></i><span>${p}</span></div>`).join('')}</div>
        <div class="mc-knock"><span>KNOCKDOWN</span><b><i></i></b></div></div><div class="mc-goal"></div>
      <div class="mc-clock">0:00</div><div class="mc-call"></div><div class="mc-log"></div><div class="mc-crew"></div><div class="mc-pops">${'<b></b>'.repeat(6)}</div>`;
    const $ = s => hud.querySelector(s);
    const el = { pilot: $('.mc-pilot'), segs: [...hud.querySelectorAll('.mc-seg')], knock: $('.mc-knock'), knockT: $('.mc-knock span'), knockI: $('.mc-knock i'), goal: $('.mc-goal'), clock: $('.mc-clock'), call: $('.mc-call'), log: $('.mc-log'), crew: $('.mc-crew'), boss: $('.mc-boss'), pops: [...hud.querySelectorAll('.mc-pops b')] };
    el.pilot.innerHTML = pilot ? `PILOT <b style="color:${ctx.color(pilot.seat)}">${esc(pilot.seat.name)}</b>` : 'PILOT <b>NOBODY (IT DRIVES ITSELF)</b>';
    const put = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; if (k === 'w') e.style.transform = `scaleX(${v})`; else if (k === 't') e.textContent = v; else e.className = v; } };
    let logT = 0; const log = t => { el.log.textContent = t; el.log.classList.remove('pop'); void el.log.offsetWidth; el.log.classList.add('pop'); logT = 3; };
    let callT = 0; const call = (big, small, kind = '', secs = 2.2) => { el.call.innerHTML = `<b>${esc(big)}</b><small>${esc(small || '')}</small>`; el.call.className = 'mc-call on ' + kind; callT = TEST ? 1 : secs; };
    let popI = 0; const pop = (x, y, z, text, kind = '') => { v4.set(x, y, z).project(camera); if (v4.z > 1) return; const e = el.pops[popI++ % el.pops.length]; e.textContent = text; e.className = ''; e.style.left = clamp(v4.x * 50 + 50, 8, 92) + '%'; e.style.top = clamp(50 - v4.y * 50, 24, 88) + '%'; void e.offsetWidth; e.className = 'on ' + kind; };
    const paintCrew = () => { el.crew.innerHTML = crew.map(f => { const w = f.ko > 0 ? 'DOWN' : f.climb >= 0 ? 'ON IT' : f.held === 'hook' ? 'HOOK' : f.held ? 'TANK' : ''; return `<span style="--pc:${ctx.color(f.seat)}" class="${w === 'DOWN' ? 'ko' : w === 'ON IT' ? 'up' : ''}">${esc(f.seat.name)}${w ? `<b>${w}</b>` : ''}</span>`; }).join(''); };
    let crewKey = '';

    // ----- phones -----
    const near = f => Math.hypot(f.x - M.x, f.z - M.z) < THROW_RANGE;
    const crewScreen = f => {
      if (phase === 'over' || phase === 'intro') return; let key, ui, msg; const stick = (hint, a, as, b, bs) => ({ kind: 'stick', hint, buttons: [{ label: a, sub: as }, { label: b, sub: bs }] });
      if (f.ko > 0) { key = 'ko'; ui = stick('FLATTENED: a friend can pick you up', 'GET UP', 'mash it!', 'GET UP', 'mash it!'); msg = 'FLATTENED'; }
      else if (f.climb >= 0) { const b = !!M.buck; key = b ? 'buck' : 'climb'; ui = b ? stick('It is bucking!', 'RIP', 'not now', 'HOLD ON!', 'HOLD IT DOWN') : stick('You are on the mech', 'RIP', 'mash it!', 'HOLD ON', 'when it bucks'); msg = b ? 'HOLD ON!' : 'MASH RIP!'; if (b && f.scr !== 'buck') ctx.vibrate(f.seat, 260); }
      else if (M.down > 0) { key = 'down'; ui = stick('IT IS DOWN: run in and climb', 'CLIMB', 'next to it', 'DIVE', 'roll'); msg = 'IT IS DOWN! CLIMB ON!'; }
      else if (f.held === 'hook') { const k = Math.min(9, Math.floor(Math.abs(C.acc) / LAP * 10)); key = 'hook' + k; ui = stick('Run round its legs', 'KEEP RUNNING', `${k * 10}% of a lap`, 'DIVE', 'roll'); msg = `ONE LAP ROUND IT: ${k * 10}%`; }
      else if (f.held) { const k = near(f); key = k ? 'held' : 'far'; ui = stick('Get round the back: counts double', 'THROW', k ? 'at the mech!' : 'get closer first', 'DIVE', 'roll'); msg = k ? 'THROW IT!' : 'GET CLOSER'; }
      else { key = 'free'; ui = stick('Run over a tank or the green hook', 'THROW', 'grab a tank first', 'DIVE', 'roll'); msg = 'GRAB A TANK'; }
      if (key === f.scr) return; f.scr = key; ctx.screen(f.seat, ui); ctx.status(f.seat, { msg });
    };
    const pilotScreen = () => {
      if (!pilot || phase === 'over' || phase === 'intro') return;
      const rdy = M.powerCd <= 0 && !M.laser && !M.jump, key = M.down > 0 ? 'down' + (M.buckCd <= 0) : 'up' + M.stage + rdy; if (key === pilot.scr) return; pilot.scr = key;
      if (M.down > 0) { ctx.screen(pilot.seat, { kind: 'stick', hint: 'You are DOWN', buttons: [{ label: 'BUCK', sub: M.buckCd <= 0 ? 'throw them off!' : 'winding up…' }, { label: POWER[M.stage], sub: 'offline' }] }); ctx.status(pilot.seat, { msg: 'BUCK THEM OFF!' }); }
      else { ctx.screen(pilot.seat, { kind: 'stick', hint: 'Walk the SUPER MECH', buttons: [{ label: 'SMASH', sub: 'people and cars' }, { label: POWER[M.stage], sub: rdy ? ['rain them', 'land on them', 'steer the beam'][M.stage] : 'charging…' }] }); ctx.status(pilot.seat, { msg: 'PILOT: FLATTEN THEM' }); }
    };
    const screens = () => { for (const f of crew) { f.scr = ''; crewScreen(f); } if (pilot) { pilot.scr = ''; pilotScreen(); } };

    let phase = 'intro', pt = INTRO, T0 = 0, tR = 0, shake = 0, slow = 0, spawnT = 0.5, carT = 4, lastBeep = 99, winner = '', endT = 0, camT = 0;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, M, C, tanks, bombs, rockets, cars,
      get phase() { return phase; }, get pilotIndex() { return pilot ? F.indexOf(pilot) : -1; }, get crewIdx() { return crew.map(f => F.indexOf(f)); }, get tR() { return tR; }, get knockMax() { return knockMax(); }, get winner() { return winner; }, SEG,
      place(i, x, z, h) { const f = F[i]; if (f === pilot) { M.x = x; M.z = z; if (h != null) M.h = h; M.v = 0; } else { f.x = x; f.z = z; if (h != null) f.h = h; f.vx = f.vz = 0; } },
      tank: (x, z) => addTank(x, z), clearTanks() { tanks.length = 0; spawnT = 1e9; }, clearCars() { cars.length = 0; carT = 1e9; }, car: (x, z) => addCar(x, z, 0), hook(x = WX, z = -AZ + 1.4) { C.st = 'idle'; C.x = x; C.z = z; C.acc = 0; C.by = null; },
      goDown: () => goDown(null), hit: (side, by) => hitMech(side, by != null ? F[by] : null), skip() { tR = LIMIT; }, finishOff() { G.setStage(2); M.down = Math.max(M.down, 1); tearOff(null); }, quiet() { M.fistCd = M.powerCd = 1e9; },
      smash: () => { M.fistCd = 0; return smash(); }, power: () => { M.powerCd = 0; return power(0, 0); }, setStage(s) { M.stage = s; M.seg = segHp(s); podArm.visible = s < 1; jets.visible = cowl.visible = s < 2; heart.visible = s >= 2; M.powerCd = 0; M.y = 0; },
    };

    // ----- tanks and cars -----
    function addTank(x, z) { if (tanks.length >= TANKS) tanks.shift(); const t = { x, z, on: true, t: 0 }; tanks.push(t); return t; }
    function spot(far, gap) { for (let k = 0; k < 40; k++) { const x = (rnd() * 2 - 1) * (AX - 1.6), z = (rnd() * 2 - 1) * (AZ - 1.6); if (Math.hypot(x - M.x, z - M.z) < far || tanks.some(t => Math.hypot(t.x - x, t.z - z) < 2) || cars.some(c => Math.hypot(c.x - x, c.z - z) < CAR_R + gap) || crew.some(f => Math.hypot(f.x - x, f.z - z) < gap)) continue; return [x, z]; } return null; }
    function addCar(x, z, y) { if (cars.length >= CARS) return null; const c = { x, z, y, vy: 0, h: rnd() * TAU, vx: 0, vz: 0, spin: 0, hp: 3, heat: 0, col: PAINT[Math.floor(rnd() * PAINT.length)] }; cars.push(c); return c; }
    function shove(c, vx, vz, spin = 6) { c.vx = vx; c.vz = vz; c.spin = (rnd() < 0.5 ? -1 : 1) * spin * (0.6 + rnd() * 0.7); c.hp--; if (Math.hypot(vx, vz) > 6) { snd('mc-car', 0.75); scrap(c.x, 1, c.z, 4, [c.col, 0x9a9aa2]); } }
    function wreckCar(c) {
      const i = cars.indexOf(c); if (i < 0) return; cars.splice(i, 1); mark(c.x, c.z, 2); blast(c.x, 0.8, c.z, 2.2, 0.55); blast(c.x + 0.6, 1.4, c.z, 1.3, 0.4); scrap(c.x, 1, c.z, 12, [c.col, 0x3a3a40, 0x9a9aa2]); snd('mc-boom', 0.7); shake = Math.max(shake, 0.6);
      for (const f of crew) { const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz) || 1; if (d < 2.3) flatten(f, 'car', dx / d, dz / d, 4); }
    }

    // ----- hurting people: they fly, they land on their backs, a friend can pick them up -----
    function toss(f, dx, dz, far, high, T) { f.air = { t: 0, T, x0: f.x, z0: f.z, y0: f.climb >= 0 ? 5 : 0, x1: clamp(f.x + dx * far, -AX + 0.6, AX - 0.6), z1: clamp(f.z + dz * far, -AZ + 0.6, AZ - 0.6), h: high }; f.climb = -1; f.vx = f.vz = 0; f.dive = 0; }
    function flatten(f, why, dx, dz, pow) {
      if (!able(f) || f.dive > 0 || f.safe > 0 || phase !== 'fight') return false;
      dropHeld(f); f.ko = SIT; f.kos++; if (pilot) pilot.kills++; toss(f, dx, dz, pow, 1.4 + pow * 0.32, 0.45 + pow * 0.045);
      log(pickOf(SAY[why](PN, f.seat.name))); pop(f.x, 2, f.z, 'BONK', 'bad'); ctx.vibrate(f.seat, 350); crewScreen(f); snd('mc-step', 0.7); return true;
    }
    function dropHeld(f) { if (f.held === 'hook') { C.st = 'drop'; C.t = 4.5; C.x = f.x; C.z = f.z; C.by = null; } f.held = ''; }
    function snapCable(wait) { if (C.by) { C.by.held = ''; C.by = null; } C.st = 'wait'; C.t = TEST ? 1e9 : wait; C.acc = 0; }

    // ----- hurting the mech -----
    function sideOf(x, z) { const rel = ang(Math.atan2(x - M.x, z - M.z) - M.h); return Math.abs(rel) > BACK ? 2 : Math.abs(rel) < PI / 4 ? 0 : rel > 0 ? 3 : 1; }
    function hitMech(side, by) {
      if (M.dead || phase !== 'fight') return; M.hits++; M.flash = 0.18; shake = Math.max(shake, 0.35);
      if (M.down > 0) { M.seg -= 2; if (by) by.dmg += 2; pop(M.x, 5, M.z, 'CRUNCH', 'good'); if (M.seg <= 0) tearOff(by); return; }
      const d = side === 2 ? 2 : 1, a = M.h + (side === 2 ? PI : side === 3 ? PI / 2 : side === 1 ? -PI / 2 : 0); M.knock += d; if (by) by.dmg += d; M.tx = -Math.cos(ang(a - M.h)) * 0.16 * d; M.tz = Math.sin(ang(a - M.h)) * 0.16 * d; // (it rocks away from the blow)
      snd('mc-clank', 0.7); scrap(M.x + Math.sin(a) * 1.6, 5, M.z + Math.cos(a) * 1.6, 3 * d, [RED, CREAM, 0x9a9aa2]); pop(M.x + Math.sin(a) * 2, 6, M.z + Math.cos(a) * 2, side === 2 ? 'BACK SHOT ×2' : 'HIT', side === 2 ? 'good' : '');
      if (by) log(pickOf(side === 2 ? SAY.back(by.seat.name) : SAY.hit(by.seat.name))); if (M.knock >= knockMax()) goDown(by);
    }
    function goDown(by, how = '') {
      if (M.down > 0 || M.dead || phase !== 'fight') return;
      M.down = TEST ? Math.max(4, ctx.opt('smdown', 6)) : DOWN_T; M.knock = 0; M.fist = M.jump = M.laser = M.buck = null; M.wantA = M.wantB = 0; M.buckCd = TEST ? 0.3 : 1.6; rockets.length = 0; snapCable(26);
      call(how ? 'TRIPPED!' : 'IT IS DOWN', 'climb on and rip', 'down'); log(how || (by ? `${by.seat.name} PUT IT ON ITS KNEES` : 'THE MECH IS ON ITS KNEES')); snd('mc-big', 0.9); shake = 1.1; if (!TEST) slow = 0.5; dust(M.x, M.z, 4, 12);
      for (const f of crew) ctx.vibrate(f.seat, 250); if (pilot) ctx.vibrate(pilot.seat, 500); screens();
    }
    function getUp(say) {
      M.down = 0; M.y = 0; M.knock = 0; M.buck = null; M.fistCd = 1.4; M.powerCd = 2.5; for (const f of crew) if (f.climb >= 0) throwOff(f, 5);
      waveT = 0; waveR = 5; wave.position.set(M.x, 0.09, M.z); if (say) { call('IT GOT UP', `${Math.ceil(M.seg / segHp(M.stage) * 100)}% of the ${PIECE[M.stage].toLowerCase()} left`, ''); log(pickOf(SAY.up)); } screens();
    }
    function throwOff(f, far) { const a = Math.atan2(f.x - M.x, f.z - M.z) + (rnd() - 0.5) * 0.7; f.x = M.x; f.z = M.z; toss(f, Math.sin(a), Math.cos(a), far + MECH_R, 3.2, 0.95); f.safe = 2.2; f.hold = false; ctx.vibrate(f.seat, 200); crewScreen(f); }
    function rip(f) { if (M.dead || M.down <= 0) return; M.seg -= RIP_TAP; f.dmg += RIP_TAP; scrap(f.x, f.ch.root.position.y + 0.6, f.z, 1, [0xffd23a, 0x9a9aa2, RED]); if (M.seg <= 0) tearOff(f); }
    // a piece comes off in somebody's hands; the last one is its heart
    const loose = []; // pieces that fly off and lie in the yard: { o, vx, vy, vz, w, t }
    function fly(o, vx, vy, vz) { scene.attach(o); loose.push({ o, vx, vy, vz, w: 3 + rnd() * 3, t: 0 }); }
    function tearOff(by) {
      if (M.dead || phase !== 'fight') return; const s = M.stage, p = PIECES[s]; if (by) { by.pieces++; ctx.vibrate(by.seat, 400); }
      p.getWorldPosition(v3); const px = M.x + (s === 0 ? Math.cos(M.h) * 2.6 : s === 1 ? -Math.sin(M.h) * 2 : 0), pz = M.z + (s === 0 ? -Math.sin(M.h) * 2.6 : s === 1 ? -Math.cos(M.h) * 2 : 0), a = Math.atan2(px - M.x || rnd() - 0.5, pz - M.z || 1);
      blast(px, 4, pz, 2.4, 0.6); scrap(px, 4, pz, 16, [RED, CREAM, 0x3a3a40, 0xffd23a]); snd('mc-tear', 1); snd('mc-boom', 0.8); shake = 1.3; if (!TEST) slow = 0.8;
      M.stage = Math.min(2, s + 1); M.seg = segHp(M.stage);
      if (s === 2) { M.seg = 0; M.dead = true; endFight('crew', by); return; }
      fly(p, Math.sin(a) * 6, 9, Math.cos(a) * 6); if (s === 1) { const o = cowl; o.updateMatrixWorld(true); fly(o, -Math.sin(a) * 5, 10, -Math.cos(a) * 5); heart.visible = true; }
      call(`${PIECE[s]} OFF`, s === 0 ? 'now it jumps' : 'now it has a laser', 'stage', 2.8); log(by ? `${by.seat.name} RIPPED THE ${PIECE[s]} OFF` : `THE ${PIECE[s]} CAME OFF`); getUp(false);
    }
    function endFight(w, by) {
      if (phase !== 'fight') return; phase = 'over'; winner = w; pt = TEST ? 2 : 6.5; endT = 0; M.fist = M.jump = M.laser = M.buck = null; M.y = 0; rockets.length = 0; bombs.length = 0; snapCable(99); C.st = 'gone';
      for (const f of crew) { if (f.climb >= 0) throwOff(f, 3.5); f.ko = 0; }
      const best = wrecker();
      if (w === 'crew') {
        ctx.banner('MECH DESTROYED', best ? `best wrecker: ${best.seat.name}` : 'the crew did it', pt); if (by) log(`${by.seat.name} RIPPED ITS HEART OUT`); snd('mc-big', 1);
        if (pilot || !TEST) { tub.updateMatrixWorld(true); scene.attach(tub); tub.getWorldPosition(v3); tubFly = { t: 0, x0: v3.x, y0: v3.y, z0: v3.z, x1: clamp(M.x + (M.x > 0 ? -6 : 6), -11, 11), z1: clamp(M.z + 4, -3, AZ - 3), down: false }; }
      } else { ctx.banner('TIME', pilot && !M.touched ? 'the mech won it by itself' : `${pilot ? PN + ' and the mech win' : 'the mech wins'}`, pt); snd('mc-stomp', 0.8); }
      snd('mc-win', 0.8, 'ding');
      for (const f of F) { const won = f === pilot ? w === 'mech' && M.touched : w === 'crew'; ctx.screen(f.seat, { kind: 'wait', title: won ? 'YOU WON' : 'YOU LOST', body: f === pilot ? `${f.kills} flattened.` : noteOf(f) + '.' }); }
    }
    const wrecker = () => { const b = [...crew].sort((a, b) => (b.dmg + b.trips * 6 + b.pieces * 4) - (a.dmg + a.trips * 6 + a.pieces * 4))[0]; return b && b.dmg + b.trips > 0 ? b : null; };
    const noteOf = f => [`${Math.round(f.dmg)} damage`, f.pieces ? `ripped off ${f.pieces}` : '', f.trips ? `tripped it ${f.trips}×` : '', f.saves ? `picked up ${f.saves}` : '', f.kos ? `flattened ${f.kos}×` : ''].filter(Boolean).slice(0, 4).join(' · ');
    let tubFly = null;
    function finish() {
      const crewWin = winner === 'crew', best = wrecker(), pw = !crewWin && M.touched; // (a pilot whose phone slept through it all wins nothing: the mech drove itself)
      G.results = F.map(f => f === pilot
        ? { id: f.seat.uid, take: crewWin ? 3 : 0, give: pw ? 3 : 0, win: pw, note: M.touched ? `drove the mech · flattened ${f.kills}` : 'slept in the hot tub' }
        : { id: f.seat.uid, take: Math.min(4, f.kos) + (crewWin ? 0 : 1), give: crewWin && f === best ? 3 : 0, win: crewWin, note: noteOf(f) });
      G.headline = crewWin ? (best ? `${best.seat.name} led the crew. The mech is scrap.` : 'The mech is scrap.') : `${pw ? PN : 'The mech'} held the yard`; G.done = true;
    }

    // ----- the mech's own moves -----
    const free = () => M.down <= 0 && !M.fist && !M.jump && !M.laser && phase === 'fight';
    function smash() {
      if (!free() || M.fistCd > 0) return false; let best = null, bs = 1e9;
      const look = (x, z, extra) => { const dx = x - M.x, dz = z - M.z, d = Math.hypot(dx, dz), rel = Math.abs(ang(Math.atan2(dx, dz) - M.h)); if (d < FIST_REACH + 0.8 && rel < FIST_ARC && d + rel * 1.3 + extra < bs) { bs = d + rel * 1.3 + extra; best = [x, z]; } };
      for (const f of crew) if (able(f)) look(f.x + f.vx * 0.22, f.z + f.vz * 0.22, 0); for (const c of cars) if (c.y <= 0) look(c.x, c.z, 2.2);
      const a = best ? Math.atan2(best[0] - M.x, best[1] - M.z) : M.h, d = clamp(best ? Math.hypot(best[0] - M.x, best[1] - M.z) : 4.4, 3, FIST_REACH);
      M.fist = { t: 0, a, x: clamp(M.x + Math.sin(a) * d, -AX, AX), z: clamp(M.z + Math.cos(a) * d, -AZ, AZ), hit: false }; snd('mc-clank', 0.35, 'click'); return true;
    }
    function punchLands() {
      const P0 = M.fist, sx = Math.sin(P0.a), cz = Math.cos(P0.a); P0.hit = true; snd('mc-stomp', 0.85); shake = Math.max(shake, 0.75); dust(P0.x, P0.z, 2.4); mark(P0.x, P0.z, 1.7);
      for (const f of crew) if (Math.hypot(f.x - P0.x, f.z - P0.z) < FIST_R + CREW_R * 0.5) flatten(f, 'fist', sx, cz, 7);
      for (const c of cars) { if (c.y > 0 || Math.hypot(c.x - P0.x, c.z - P0.z) > FIST_R + CAR_R * 0.75) continue;
        // a punched car goes where the glove went, bent a little toward somebody who stands there
        let a = P0.a, bd = 0.6; for (const f of crew) { if (!able(f)) continue; const r = ang(Math.atan2(f.x - c.x, f.z - c.z) - P0.a), d = Math.hypot(f.x - c.x, f.z - c.z); if (d < 16 && Math.abs(r) < bd) { bd = Math.abs(r); a = P0.a + r; } } shove(c, Math.sin(a) * 19, Math.cos(a) * 19); }
    }
    // the second button: whatever weapon it has left
    function power(ix, iy) {
      if (!free() || M.powerCd > 0) return false; const live = crew.filter(able);
      if (M.stage === 0) {
        const at = shuffle(live, rnd).slice(0, SALVO); if (!at.length) return false; M.powerCd = POWER_CD[0] * PCD;
        for (const f of at) rockets.push({ x: clamp(f.x + f.vx * 0.5, -AX, AX), z: clamp(f.z + f.vz * 0.5, -AZ, AZ), t: 0 }); for (let i = 0; i < 4; i++) puff(M.x + Math.cos(M.h) * 2.6, 7.5, M.z - Math.sin(M.h) * 2.6, 0.9, 0xe8e0e0, { vy: 2 + i, T: 1 });
        ctx.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.15, vol: 0.06 }); log('INCOMING ROCKETS'); return true;
      }
      if (M.stage === 1) { // it lands where the stick points; on somebody, if somebody is over there
        const m = Math.hypot(ix, iy), h = m > 0.25 ? Math.atan2(ix, -iy) : M.h; let tx = M.x + Math.sin(h) * 7, tz = M.z + Math.cos(h) * 7, bs = 1e9;
        for (const f of live) { const dx = f.x - M.x, dz = f.z - M.z, d = Math.hypot(dx, dz), r = Math.abs(ang(Math.atan2(dx, dz) - h)); if (d < JUMP_FAR && (m <= 0.25 || r < 0.75) && d + r * 5 < bs) { bs = d + r * 5; tx = f.x + f.vx * 0.4; tz = f.z + f.vz * 0.4; } }
        M.jump = { t: 0, x0: M.x, z0: M.z, x1: clamp(tx, -AX + GAP, AX - GAP), z1: clamp(tz, -AZ + GAP, AZ - GAP), up: false }; M.powerCd = POWER_CD[1] * PCD; snd('mc-zap', 0.5, 'click'); return true;
      }
      M.laser = { t: 0, len: 0 }; M.powerCd = POWER_CD[2] * PCD; snd('mc-zap', 0.8, 'buzz'); log('LASER: GET BEHIND A CAR'); return true;
    }
    function slam(x, z, R, why) {
      waveT = 0; waveR = R; wave.position.set(x, 0.09, z); snd('mc-stomp', 1); shake = 1.1; dust(x, z, R, 12); mark(x, z, R * 0.85);
      for (const f of crew) { const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 1; if (d < R) flatten(f, why, dx / d, dz / d, 6); }
      for (const c of cars) { const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1; if (d < R + 1.2 && c.y <= 0) shove(c, dx / d * 10, dz / d * 10); }
    }
    function buck() { if (M.down <= 0 || M.buck || M.buckCd > 0 || !crew.some(f => f.climb >= 0)) return false; M.buck = { t: 0 }; ctx.tone({ type: 'sawtooth', f0: 90, f1: 220, dur: BUCK_TELL, vol: 0.07 }); for (const f of crew) crewScreen(f); return true; }
    G.buck = () => { M.buckCd = 0; return buck(); };

    // ----- the bots, and the mech when nobody drives it -----
    function mechAI(dt) {
      if (M.down > 0) return { x: 0, y: 0, a: crew.some(f => f.climb >= 0) && rnd() < dt * 0.9, b: false };
      let best = null, bd = 1e9; for (const f of crew) { if (!able(f)) continue; const d = Math.hypot(f.x - M.x, f.z - M.z) - (f.held === 'hook' ? 5 : 0); if (d < bd) { bd = d; best = f; } }
      if (!best) return { x: 0, y: 0, a: false, b: false };
      const dx = best.x - M.x, dz = best.z - M.z, d = Math.hypot(dx, dz) || 1, rel = Math.abs(ang(Math.atan2(dx, dz) - M.h)), go = d > 3.6 || rel > 1 ? 1 : 0.2;
      return { x: dx / d * go, y: -dz / d * go, a: d < FIST_REACH + 0.4 && rel < FIST_ARC && rnd() < dt * 2.6, b: (M.stage < 2 || rel < 0.6) && rnd() < dt * 0.6 };
    }
    function crewAI(f, dt, i) {
      const A = f.ai, out = { x: 0, y: 0, a: false, b: false, hold: false };
      const to = (x, z, s = 1) => { let dx = x - f.x, dz = z - f.z; const d = Math.hypot(dx, dz); if (d > 0.2) { dx /= d; dz /= d; for (const c of cars) { const cx = c.x - f.x, cz = c.z - f.z, cd = Math.hypot(cx, cz); if (cd < 2.4 && dx * cx + dz * cz > 0) { const side = cx * dz - cz * dx > 0 ? 1 : -1; dx += -cz / cd * side * 0.9; dz += cx / cd * side * 0.9; } } const k = Math.hypot(dx, dz) || 1; out.x = dx / k * s; out.y = -dz / k * s; } return d; };
      if ((A.t -= dt) <= 0) { A.t = 1.5 + rnd() * 2; const a = rnd() * TAU; A.ox = Math.cos(a); A.oz = Math.sin(a); A.sharp = rnd() < 0.6; }
      if (f.climb >= 0) { if (M.buck) { if (M.buck.t < dt * 1.5) A.hold = rnd() < 0.6; out.hold = A.hold && M.buck.t > 0.3; } else out.a = rnd() < dt * 5; return out; }
      const away = (x, z, r) => { const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 1; if (d > r) return false; to(f.x + dx / d * 3 + 0.01, f.z + dz / d * 3); return true; };
      for (const r of rockets) if (away(r.x, r.z, ROCKET_R + 0.7)) { if (ROCKET_T - r.t < 0.35 && A.sharp && rnd() < 0.3) out.b = true; return out; }
      if (M.fist && !M.fist.hit && A.sharp && M.fist.t > 0.15 && away(M.fist.x, M.fist.z, FIST_R + 0.6)) { if (rnd() < dt * 6) out.b = true; return out; }
      if (M.jump && away(M.jump.x1, M.jump.z1, JUMP_R + 0.7)) { if (M.jump.t > JUMP_WIND + JUMP_AIR - 0.25 && A.sharp && rnd() < 0.3) out.b = true; return out; }
      if (M.laser) { const sx = Math.sin(M.h), cz = Math.cos(M.h), dx = f.x - M.x, dz = f.z - M.z, al = dx * sx + dz * cz, pr = dx * cz - dz * sx; if (al > 0 && Math.abs(pr) < 3) { const s = pr > 0 ? 1 : -1; to(f.x + cz * s * 3 - sx, f.z - sx * s * 3 - cz); if (Math.abs(pr) < 1.2 && M.laser.t > LASER_WIND - 0.2 && rnd() < dt * 5) out.b = true; return out; } }
      const dm = Math.hypot(f.x - M.x, f.z - M.z);
      if (M.down > 0) { const d = to(M.x, M.z); if (d < MECH_R + 1.4) out.a = rnd() < dt * 6; return out; }
      const hurt = !f.held && crew.find(o => o.ko > 1 && !o.air && Math.hypot(o.x - f.x, o.z - f.z) < 5); if (hurt) { to(hurt.x, hurt.z); return out; }
      if (f.held === 'hook') { const a = Math.atan2(f.x - M.x, f.z - M.z) + 0.75 * (C.acc < 0 ? -1 : 1), r = 4.9; to(clamp(M.x + Math.sin(a) * r, -AX + 1, AX - 1), clamp(M.z + Math.cos(a) * r, -AZ + 1, AZ - 1)); if (Math.hypot(f.x - M.x, f.z - M.z) < 3.4 && rnd() < dt) out.b = true; return out; }
      if (!f.held && (C.st === 'idle' || C.st === 'drop')) { let near1 = null, nd = 1e9; for (const o of crew) if (o.seat.bot && able(o) && !o.held) { const d = Math.hypot(o.x - C.x, o.z - C.z); if (d < nd) { nd = d; near1 = o; } } if (near1 === f) { to(C.x, C.z); return out; } }
      if (!f.held) { let best = null, bd = 1e9; for (const t of tanks) { if (!t.on) continue; const d = Math.hypot(t.x - f.x, t.z - f.z) + (Math.hypot(t.x - M.x, t.z - M.z) < 5 ? 7 : 0); if (d < bd) { bd = d; best = t; } } if (best) to(best.x, best.z); else if (dm < 7.5) away(M.x, M.z, 9); else to(f.x + A.ox * 3, f.z + A.oz * 3, 0.5); A.held = 0; return out; }
      A.held += dt; const off = ((i % 3) - 1) * 0.6, d = to(clamp(M.x - Math.sin(M.h + off) * 7.6, -AX + 1, AX - 1), clamp(M.z - Math.cos(M.h + off) * 7.6, -AZ + 1, AZ - 1));
      if (dm < THROW_RANGE - 0.3 && (d < 2 || A.held > 3)) out.a = rnd() < dt * 4; return out;
    }

    // ----- crew moves -----
    function throwTank(f) {
      if (f.held !== 'tank') return false; const dm = Math.hypot(M.x - f.x, M.z - f.z); if (dm > THROW_RANGE) return false; // (out of reach: the tank stays in hand)
      f.held = ''; bombs.push({ by: f, x0: f.x, z0: f.z, t: 0, T: 0.35 + dm * 0.035, lx: M.x, lz: M.z }); f.h = Math.atan2(M.x - f.x, M.z - f.z); f.swing = 0.35;
      ctx.tone({ type: 'triangle', f0: 300, f1: 180, dur: 0.15, vol: 0.05 }); crewScreen(f); return true;
    }
    function climbOn(f) {
      if (M.down <= 0 || f.climb >= 0 || Math.hypot(M.x - f.x, M.z - f.z) > MECH_R + 2) return false;
      dropHeld(f); const used = new Set(crew.map(c => c.climb)); let s = 0; while (used.has(s)) s++; f.climb = s; f.hold = false; crewScreen(f); ctx.vibrate(f.seat, 80); snd('mc-step', 0.3); return true;
    }

    // ----- the start -----
    {
      crew.forEach((f, i) => { f.x = NC === 1 ? 0 : -AX + 4 + (i / (NC - 1)) * (AX * 2 - 8); f.z = AZ - 1.8 - (i % 2) * 1.5; });
      const CS0 = [[-11, -4], [10.5, -5], [-6, 3.2], [6.5, 3.6], [12, 3], [-12.5, 4], [0.5, 5.4]]; for (const [x, z] of CS0) addCar(x + rnd() - 0.5, z + rnd() - 0.5, 0);
      for (let k = 0; k < TANK_MAX; k++) { const s = spot(5, 1.4); if (s) addTank(...s); }
      ctx.banner('SUPER MECH', pilot ? `${pilot.seat.name} is in the hot tub. Everyone else: get the propane.` : 'nobody is driving it. that is worse.', TEST ? 0.8 : 3.8);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f === pilot ? 'YOU ARE THE MECH' : 'TAKE IT DOWN', body: f === pilot ? 'SMASH punches what is in front of you. Watch your back. Last until the clock runs out.' : 'Throw propane at its back, or run the tow hook one lap round its legs. When it falls, climb on and RIP.' });
    }

    // ----- camera: as close as it can stand with the mech and everybody in the picture -----
    const shot = framer(camera, { pitch: 0.93, side: 0.92, top: 0.69, bottom: 0.8, pan: 2.4 });
    function fitCam(dt) {
      shot.clear(); const top = (8.4 - M.dip * 1.6) * MS + M.y * 0.6; for (const s of [-1, 1]) { shot.add(M.x + s * 3, top, M.z); shot.add(M.x + s * 3, 0, M.z + 1); }
      if (tubFly) shot.add(tubFly.x1, 2, tubFly.z1);
      if (!(phase === 'intro' && pt > (TEST ? 0 : 1.6))) { for (const f of crew) { if (f.still > 8) continue; shot.add(f.x, 0, f.z + 0.4); shot.add(f.x, 2.4, f.z); } if (C.st === 'idle') shot.add(C.x, 0, C.z); }
      shot.aim(dt, { near: phase === 'intro' ? 19 : 25, far: 60, cx: 8, cz0: -9, cz1: 4, shake });
    }
    G.resize = () => fitCam(0);
    G.onQuality = (lv, Lq) => { L = Lq; sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };

    // ----- the frame -----
    const gl = new THREE.Vector3(-2.2, 0.35, 1.5), glT = new THREE.Vector3(), SH = new THREE.Vector3(-1.95, 1.5, 0.2), pts = [];
    G.update = dt0 => {
      let dt = dt0; if (slow > 0) { slow -= dt0; dt = dt0 * 0.35; }
      T0 += dt; pt -= dt; camT += dt; shake = Math.max(0, shake - dt0 * 1.7); ringI = dotI = 0;
      if ((logT -= dt0) <= 0) el.log.classList.remove('pop');
      if ((callT -= dt0) <= 0) el.call.classList.remove('on');
      if (phase === 'intro' && pt <= 0) { phase = 'fight'; call('FIGHT', 'take it apart', '', 1.4); screens(); snd('mc-stomp', 0.8); }
      if (phase === 'over') { endT += dt; if (pt <= 0 && !G.done) finish(); }
      const fight = phase === 'fight';
      if (fight) {
        tR += dt; M.fistCd -= dt; M.powerCd -= dt; M.buckCd -= dt;
        if ((spawnT -= dt) <= 0) { spawnT = TANK_EVERY; if (tanks.length + crew.filter(f => f.held === 'tank').length < TANK_MAX) { const s = spot(4.5, 1.3); if (s) addTank(...s); } }
        if ((carT -= dt) <= 0) { carT = 5; if (cars.length < 7) { const s = spot(5, 2.6); if (s) { addCar(...s, 26); } } }
        const left = LIMIT - tR; if (left <= 10 && left > 0 && Math.ceil(left) !== lastBeep) { lastBeep = Math.ceil(left); ctx.tone({ type: 'square', f0: 1100, f1: 1100, dur: 0.06, vol: 0.06 }); }
        if (tR >= LIMIT && M.down <= 0) endFight('mech'); // (down when the clock runs out: the crew gets to finish the pile-on)
      }

      // ----- the mech -----
      let ix = 0, iy = 0;
      if (fight && !M.dead) {
        let a = false, b = false;
        if (pilot && !pilot.seat.bot) {
          const k = ctx.ctl(pilot.seat); ix = k.x; iy = k.y; a = k.pressed(0); b = k.pressed(1);
          if (Math.hypot(ix, iy) > 0.15 || a || b) { M.idle = 0; M.auto = false; M.touched = true; } else if (!TEST && (M.idle += dt) > (pilot.seat.on ? 12 : 3)) M.auto = true; // a phone that is asleep: the mech drives itself until somebody touches it
        } else { M.auto = true; if (pilot) M.touched = true; }
        if (M.auto) { const o = mechAI(dt); ix = o.x; iy = o.y; a = o.a; b = o.b; }
        if (M.down > 0) { M.down -= dt; M.v = 0; if (M.y > 0 && (M.y -= 22 * dt) <= 0) { M.y = 0; snd('mc-stomp', 0.9); shake = 1; dust(M.x, M.z, 4, 12); mark(M.x, M.z, 2.6); } if (a) buck(); if (M.down <= 0) getUp(true); }
        else {
          if (a) M.wantA = SOON; if (b) M.wantB = SOON; // a press just before the glove is back, or the weapon charged, is kept for a moment
          if (M.wantA > 0) { M.wantA -= dt; if (smash()) M.wantA = 0; } if (M.wantB > 0) { M.wantB -= dt; if (power(ix, iy)) M.wantB = 0; }
          const m = Math.min(1, Math.hypot(ix, iy)), st = M.stage;
          if (M.jump) { M.v = 0; }
          else if (m > 0.15) {
            const dh = ang(Math.atan2(ix, -iy) - M.h), turn = M.laser ? LASER_TURN : M.fist ? 0.6 : MECH_TURN[st] * PACE; M.h += clamp(dh, -turn * dt, turn * dt);
            const tv = M.laser ? 0 : MECH_V[st] * PACE * m * (Math.max(0, Math.cos(Math.min(PI / 2, Math.abs(dh)))) * 0.85 + 0.15) * (M.fist ? 0.3 : 1); M.v += (tv - M.v) * Math.min(1, dt * 6);
          } else M.v += (0 - M.v) * Math.min(1, dt * 8);
          M.x = clamp(M.x + Math.sin(M.h) * M.v * dt, -AX + GAP, AX - GAP); M.z = clamp(M.z + Math.cos(M.h) * M.v * dt, -AZ + GAP, AZ - GAP);
          const ow = M.walk; M.walk += dt * M.v * 1.25; if (Math.floor(ow / PI) !== Math.floor(M.walk / PI) && M.v > 0.6) { snd('mc-step', 0.28); shake = Math.max(shake, 0.3); const s = Math.floor(M.walk / PI) % 2 ? 1 : -1; puff(M.x + Math.cos(M.h) * s * 1.4 + Math.sin(M.h), 0.3, M.z - Math.sin(M.h) * s * 1.4 + Math.cos(M.h), 0.7, 0xc8bca8, { vy: 0.5, T: 0.6 }); }
        }
      }
      if (M.fist) { const f = M.fist, w = WIND[M.stage]; f.t += dt; if (!f.hit) danger(f.x, f.z, FIST_R, f.t / w); if (!f.hit && f.t >= w) punchLands(); if (f.t > w + 0.42) { M.fist = null; M.fistCd = FCD; } }
      if (M.jump) {
        const j = M.jump; j.t += dt; danger(j.x1, j.z1, JUMP_R, j.t / (JUMP_WIND + JUMP_AIR)); M.h += clamp(ang(Math.atan2(j.x1 - j.x0, j.z1 - j.z0 + 1e-4) - M.h), -4 * dt, 4 * dt);
        if (j.t > JUMP_WIND) { if (!j.up) { j.up = true; dust(M.x, M.z, 3); if (C.st === 'run') { log('THE CABLE SNAPPED'); snapCable(18); } } const k = Math.min(1, (j.t - JUMP_WIND) / JUMP_AIR); M.x = j.x0 + (j.x1 - j.x0) * k; M.z = j.z0 + (j.z1 - j.z0) * k; M.y = Math.sin(k * PI) * 6.5; if (rnd() < dt * 40) for (const s of [-1, 1]) puff(M.x - Math.sin(M.h) * 1.9 + Math.cos(M.h) * s, M.y + 4, M.z - Math.cos(M.h) * 1.9 - Math.sin(M.h) * s, 0.7, 0xffb050, { vy: -5, T: 0.35, a: 0.8 }); if (k >= 1) { M.jump = null; M.y = 0; slam(M.x, M.z, JUMP_R, 'jump'); } }
      }
      { // the laser: it warms up for a moment, then burns a line to the first car in its way
        const l = M.laser; strip.visible = hot.visible = sheet.visible = !!l;
        if (l) {
          l.t += dt; const on = l.t > LASER_WIND, sx = Math.sin(M.h), cz = Math.cos(M.h); let len = 60, hitC = null;
          if (sx) len = Math.min(len, ((sx > 0 ? AX : -AX) + sx * 1.2 - M.x) / sx); if (cz) len = Math.min(len, ((cz > 0 ? AZ : -AZ) + cz * 1.2 - M.z) / cz);
          for (const c of cars) { const dx = c.x - M.x, dz = c.z - M.z, al = dx * sx + dz * cz, pr = Math.abs(dx * cz - dz * sx); if (c.y <= 0 && al > 1.5 && al - 0.8 < len && pr < CAR_R + LASER_W * 0.4) { len = al - 0.8; hitC = c; } }
          l.len = len; const n0 = 2; for (const [q, w] of [[strip, on ? LASER_W * 2.1 : LASER_W * 2], [hot, LASER_W * (on ? 0.8 : 0.1)]]) { q.position.x = M.x + sx * n0; q.position.z = M.z + cz * n0; q.rotation.y = M.h; q.scale.set(w * (on ? 0.9 + Math.sin(T0 * 60) * 0.1 : 1), 1, Math.max(0.1, len - n0)); }
          stripM.color.setHex(0xff2040); stripM.opacity = on ? 0.9 : 0.25 + 0.4 * (l.t / LASER_WIND); hotM.opacity = on ? 0.95 : 0.5; sheet.material.opacity = on ? 0.42 : 0.08;
          const ey = (hipH + 1.5) * MS, a = sheetG.attributes.position; a.setXYZ(0, M.x + sx * 1.4, ey, M.z + cz * 1.4); a.setXYZ(1, M.x + sx * n0, 0.1, M.z + cz * n0); a.setXYZ(2, M.x + sx * len, 0.1, M.z + cz * len); a.needsUpdate = true;
          if (on) {
            shake = Math.max(shake, 0.35); if (rnd() < dt * 30) puff(M.x + sx * len, 0.5, M.z + cz * len, 0.8, 0xff7a50, { vy: 2, T: 0.5, a: 0.7 });
            for (const f of crew) { const dx = f.x - M.x, dz = f.z - M.z, al = dx * sx + dz * cz, pr = dx * cz - dz * sx; if (al > 1.5 && al < len && Math.abs(pr) < LASER_W + CREW_R * 0.5) flatten(f, 'laser', sx * 0.6 + cz * Math.sign(pr || 1) * 0.8, cz * 0.6 - sx * Math.sign(pr || 1) * 0.8, 4); }
            if (hitC && (hitC.heat += dt) > 0.8) wreckCar(hitC);
          }
          if (l.t > LASER_WIND + LASER_ON) M.laser = null;
        }
      }
      if (M.buck) { M.buck.t += dt; if (M.buck.t >= BUCK_TELL) { M.buck = null; M.buckCd = BUCK_CD; shake = 1; snd('mc-clank', 0.8); M.tz = (rnd() < 0.5 ? -1 : 1) * 0.35; for (const f of crew) if (f.climb >= 0 && !f.hold) { log(pickOf(SAY.fling(f.seat.name))); throwOff(f, 4); } for (const f of crew) crewScreen(f); } }
      if (waveT < 0.5) { waveT += dt; const k = Math.min(1, waveT / 0.5); wave.scale.setScalar(0.6 + k * waveR); waveM.opacity = (1 - k) * 0.9; } else waveM.opacity = 0;
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.t += dt; if (r.t < ROCKET_T) { danger(r.x, r.z, ROCKET_R, r.t / ROCKET_T); continue; }
        rockets.splice(i, 1); blast(r.x, 0.4, r.z, ROCKET_R * 1.15, 0.5); snd('mc-boom', 0.6); shake = Math.max(shake, 0.5); dust(r.x, r.z, 2); mark(r.x, r.z, 1.5);
        for (const f of crew) { const dx = f.x - r.x, dz = f.z - r.z, d = Math.hypot(dx, dz) || 1; if (d < ROCKET_R) flatten(f, 'rocket', dx / d, dz / d, 4); }
        for (const c of cars) { const dx = c.x - r.x, dz = c.z - r.z, d = Math.hypot(dx, dz) || 1; if (d < ROCKET_R + 0.7 && c.y <= 0) shove(c, dx / d * 7, dz / d * 7); }
      }

      // ----- cars: they slide, spin, hurt whoever they hit, and burst after a few knocks -----
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i]; if (!c) continue; // (one that burst took a neighbour along)
        if (c.y > 0) { c.vy -= 30 * dt; c.y += c.vy * dt; ring(c.x, c.z, CAR_R, 0xffffff); if (c.y <= 0) { c.y = 0; c.vy = 0; dust(c.x, c.z, 2.4); snd('mc-car', 0.4); shake = Math.max(shake, 0.4); } continue; }
        let v = Math.hypot(c.vx, c.vz);
        if (v > 0.05) {
          const k = Math.max(0, v - 9 * dt) / v; c.vx *= k; c.vz *= k; v *= k; c.x += c.vx * dt; c.z += c.vz * dt; c.h += c.spin * dt * Math.min(1, v / 8); let bump = 0;
          if (Math.abs(c.x) > AX - 1.1) { c.x = Math.sign(c.x) * (AX - 1.1); bump = Math.abs(c.vx); c.vx *= -0.45; } if (Math.abs(c.z) > AZ - 1.1) { c.z = Math.sign(c.z) * (AZ - 1.1); bump = Math.max(bump, Math.abs(c.vz)); c.vz *= -0.45; }
          if (bump > 6) { snd('mc-car', 0.5); scrap(c.x, 0.8, c.z, 3, [c.col, 0x9a9aa2]); if (--c.hp <= 0) { wreckCar(c); continue; } }
          if (v > 5 && rnd() < dt * 26) puff(c.x, 0.3, c.z, 0.7, 0xc8bca8, { T: 0.6 });
          if (v > CAR_HURT) for (const f of crew) if (Math.hypot(f.x - c.x, f.z - c.z) < CAR_R + CREW_R) flatten(f, 'car', c.vx / v, c.vz / v, 5);
        }
        for (const o of cars) { if (o === c || o.y > 0) continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d < CAR_R * 2 && d > 1e-4) { const p = (CAR_R * 2 - d) / 2; c.x -= dx / d * p; c.z -= dz / d * p; o.x += dx / d * p; o.z += dz / d * p; if (v > 6) { o.vx = c.vx * 0.8; o.vz = c.vz * 0.8; o.spin = 5; c.vx *= 0.3; c.vz *= 0.3; v *= 0.3; snd('mc-car', 0.6); scrap(c.x, 0.8, c.z, 4, [c.col, o.col]); } } }
        if (!M.dead && M.y < 0.5) { const dx = c.x - M.x, dz = c.z - M.z, d = Math.hypot(dx, dz) || 1, mn = MECH_R + CAR_R * 0.7; if (d < mn) { c.x = M.x + dx / d * mn; c.z = M.z + dz / d * mn; } }
        c.x = clamp(c.x, -AX + 1.1, AX - 1.1); c.z = clamp(c.z, -AZ + 1.1, AZ - 1.1);
      }

      // ----- the crew -----
      for (const [i, f] of crew.entries()) {
        f.diveCd -= dt; f.safe -= dt; if (f.swing > 0) f.swing -= dt;
        if (f.air) { const A = f.air; A.t += dt; const k = Math.min(1, A.t / A.T); f.x = A.x0 + (A.x1 - A.x0) * k; f.z = A.z0 + (A.z1 - A.z0) * k; f.y = A.y0 * (1 - k) + Math.sin(k * PI) * A.h; if (k >= 1) { f.air = null; f.y = 0; puff(f.x, 0.3, f.z, 0.8, 0xc8bca8, { T: 0.6 }); f.scr = ''; crewScreen(f); } }
        else if (f.ko > 0) {
          f.ko -= dt; let by = null, up = false; if (fight) { if (f.seat.bot) up = rnd() < dt * 3.5; else { const k = ctx.ctl(f.seat); up = k.pressed(0) || k.pressed(1); if (Math.hypot(k.x, k.y) > 0.1 || up) f.still = 0; } }
          if (up) { f.ko -= UP_TAP; f.kick = 0.16; if (!f.seat.bot) ctx.vibrate(f.seat, 15); } if (f.kick > 0) f.kick -= dt; if (fight) for (const o of crew) if (o !== f && able(o) && f.ko < SIT - 0.5 && Math.hypot(o.x - f.x, o.z - f.z) < 1.15) by = o;
          if (by) { by.saves++; f.ko = 0; log(pickOf(SAY.save(by.seat.name, f.seat.name))); pop(f.x, 2, f.z, 'UP!', 'good'); ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.12, vol: 0.06 }); }
          if (f.ko <= 0) { f.ko = 0; f.safe = SAFE_T; f.scr = ''; crewScreen(f); }
        } else if (fight) {
          let jx = 0, jy = 0, a = false, b = false;
          if (f.seat.bot) { const o = crewAI(f, dt, i); jx = o.x; jy = o.y; a = o.a; b = o.b; f.hold = o.hold; } else { const k = ctx.ctl(f.seat); jx = k.x; jy = k.y; a = k.pressed(0); b = k.pressed(1); f.hold = k.down(1); f.still = Math.hypot(jx, jy) > 0.1 || a || b ? 0 : f.still + dt; } // (a phone that is asleep does not hold the camera back)
          if (f.climb >= 0) { if (a && !f.hold) { rip(f); ctx.vibrate(f.seat, 20); ctx.tone({ type: 'sawtooth', f0: 200 + rnd() * 200, f1: 90, dur: 0.07, vol: 0.03 }); } }
          else {
            if (a) f.want = SOON; if (b) f.wantDive = 0.2; // THROW and CLIMB pressed a step too early go off as soon as they can
            if (f.want > 0) { f.want -= dt; if (M.down > 0 ? climbOn(f) : throwTank(f)) f.want = 0; else if (f.want <= 0 && (M.down > 0 || f.held === 'tank')) { f.want = 0; pop(f.x, 2, f.z, 'TOO FAR'); } }
            if (f.climb < 0) {
              f.wantDive -= dt; if (f.wantDive > 0 && f.diveCd <= 0 && f.dive <= 0) { const m = Math.hypot(jx, jy); f.dive = DIVE_T; f.wantDive = 0; f.diveCd = DIVE_CD; if (m > 0.2) f.h = Math.atan2(jx, -jy); f.dx = Math.sin(f.h); f.dz = Math.cos(f.h); puff(f.x, 0.3, f.z, 0.6, 0xc8bca8, { T: 0.5 }); }
              if (f.dive > 0) { f.dive = Math.max(0, f.dive - dt); f.vx = f.dx * DIVE_V; f.vz = f.dz * DIVE_V; }
              else { const m = Math.min(1, Math.hypot(jx, jy)), sp = CREW_V * (f.held === 'hook' ? 0.86 : f.held ? 0.92 : 1), e = Math.min(1, dt * 18); f.vx += (jx * sp - f.vx) * e; f.vz += (-jy * sp - f.vz) * e; if (m > 0.15) f.h = Math.atan2(f.vx, f.vz); }
              f.x += f.vx * dt; f.z += f.vz * dt;
              if (!f.held && M.down <= 0) for (const t of tanks) if (t.on && Math.hypot(t.x - f.x, t.z - f.z) < 0.95) { t.on = false; f.held = 'tank'; ctx.vibrate(f.seat, 60); ctx.tone({ type: 'sine', f0: 500, f1: 800, dur: 0.08, vol: 0.05 }); break; }
              if (!f.held && M.down <= 0 && (C.st === 'idle' || C.st === 'drop') && Math.hypot(C.x - f.x, C.z - f.z) < 1.1) { const relay = C.st === 'drop' && Math.abs(C.acc) > 0.5; C.st = 'run'; C.by = f; f.held = 'hook'; C.last = Math.atan2(f.x - M.x, f.z - M.z); ctx.vibrate(f.seat, 120); log(relay ? `${f.seat.name} HAS THE CABLE NOW` : `${f.seat.name} HAS THE TOW HOOK`); if (!relay) call('CABLE!', `${f.seat.name}: one lap round its legs`, 'good', 1.6); snd('mc-clank', 0.5); }
            }
          }
        }
        if (f.climb < 0 && !f.air) {
          const dx = f.x - M.x, dz = f.z - M.z, d = Math.hypot(dx, dz), mn = MECH_R + CREW_R; // the mech is a big circle: you can't walk through it, and it steps on you if it walks into you
          if (d < mn && d > 1e-4 && M.y < 2 && !(M.dead && endT > 1)) { f.x = M.x + dx / d * mn; f.z = M.z + dz / d * mn; if (M.v > 1.6 && (dx * Math.sin(M.h) + dz * Math.cos(M.h)) / d > 0.45) flatten(f, 'step', dx / d, dz / d, 3); }
          if (f.dive <= 0) for (const c of cars) { if (c.y > 0) continue; const ex = f.x - c.x, ez = f.z - c.z, e = Math.hypot(ex, ez), m2 = CAR_R + CREW_R * 0.7; if (e < m2 && e > 1e-4) { f.x = c.x + ex / e * m2; f.z = c.z + ez / e * m2; } }
          f.x = clamp(f.x, -AX + 0.4, AX - 0.4); f.z = clamp(f.z, -AZ + 0.4, AZ - 0.4);
        }
      }
      for (let i = tanks.length - 1; i >= 0; i--) if (!tanks[i].on) tanks.splice(i, 1);
      for (let i = 0; i < NC; i++) for (let j = i + 1; j < NC; j++) { const a = crew[i], b = crew[j]; if (!able(a) || !able(b)) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.8 && d > 1e-4) { const p = (0.8 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }

      // ----- the cable: it counts how far round the mech the runner has come, either way -----
      if (fight) {
        if (C.st === 'wait' && M.down <= 0 && (C.t -= dt) <= 0) { C.st = 'idle'; C.acc = 0; C.x = WX; C.z = -AZ + 1.4; log('THE TOW HOOK IS OUT: ONE LAP ROUND ITS LEGS'); ctx.tone({ type: 'sine', f0: 700, f1: 1100, dur: 0.2, vol: 0.06 }); }
        if (C.st === 'drop' && (C.t -= dt) <= 0) { log('THE CABLE REELED BACK IN'); snapCable(14); }
        if (C.st === 'run') {
          const f = C.by, a = Math.atan2(f.x - M.x, f.z - M.z); C.x = f.x; C.z = f.z; C.acc += ang(a - C.last); C.last = a;
          if (Math.abs(C.acc) >= LAP) { f.trips++; f.held = ''; C.by = null; pop(f.x, 2, f.z, 'TRIPPED IT', 'good'); goDown(f, `${f.seat.name} TIED ITS LEGS TOGETHER`); }
        }
      }

      // ----- thrown tanks -----
      for (let i = bombs.length - 1; i >= 0; i--) {
        const bm = bombs[i]; bm.t += dt; if (!M.dead) { bm.lx = M.x; bm.lz = M.z; }
        if (bm.t < bm.T) continue; bombs.splice(i, 1);
        if (!M.dead) { const d = Math.hypot(bm.x0 - M.x, bm.z0 - M.z) || 1; blast(M.x + (bm.x0 - M.x) / d * 1.7, 5.4 - M.dip * 2 + M.y, M.z + (bm.z0 - M.z) / d * 1.7, 1.5, 0.45); snd('mc-boom', 0.55); hitMech(sideOf(bm.x0, bm.z0), bm.by); }
        else { blast(bm.lx, 0.3, bm.lz, 1.1, 0.4); snd('mc-boom', 0.35); }
      }

      // ----- draw: the mech -----
      {
        const down = M.down > 0 || M.dead, crouch = M.jump && !M.jump.up ? Math.min(1, M.jump.t / JUMP_WIND) * 0.45 : phase === 'intro' ? clamp((pt - INTRO * 0.45) / (INTRO * 0.35), 0, 1) : 0;
        M.dip += ((down ? 1 : crouch) - M.dip) * Math.min(1, dt * (down ? 9 : 5)); const e = Math.pow(0.015, dt); M.tx *= e; M.tz *= e;
        const g = Math.min(1, M.v / 1.8), sw = Math.sin(M.walk) * g, airy = M.y > 0 ? 1 : 0, bk = M.buck ? Math.sin(T0 * 55) * 0.09 * (M.buck.t / BUCK_TELL) : 0;
        mech.position.set(M.x, M.y, M.z); mech.rotation.y = M.h;
        hips.position.y = hipH - M.dip * 1.5 + Math.abs(Math.cos(M.walk)) * 0.16 * g + (phase === 'over' && winner === 'mech' ? Math.abs(Math.sin(T0 * 5)) * 0.25 : 0); hips.rotation.z = M.tz + sw * 0.07 + bk + (M.dead ? Math.min(0.3, endT * 0.3) : 0); hips.rotation.x = M.tx + bk * 0.6;
        const want = M.fist ? ang(M.fist.a - M.h) : 0; M.twist += (want - M.twist) * Math.min(1, dt * 14); torso.rotation.y = M.twist + Math.sin(T0 * 0.7) * 0.04 - sw * 0.06; torso.rotation.x = M.dip * 0.22 + (M.laser ? 0.12 : 0) + (M.fist && !M.fist.hit ? -0.12 : M.fist ? 0.16 : 0);
        for (const l of legs) { const ph = l.s < 0 ? sw : -sw; l.thigh.rotation.x = -ph * 0.62 - M.dip * 1.15 - airy * 0.5; l.knee.rotation.x = Math.max(0, ph) * 0.8 + M.dip * 2.05 + airy * 0.9 + 0.06; }
        // the glove: at rest by its side, drawn back, then out on its spring to the spot on the ground
        glT.set(-2.3, 0.45 + Math.sin(T0 * 2) * 0.06 - M.dip * 0.2, 1.35 + sw * 0.35); let gr = 9;
        if (M.fist) { const w = WIND[M.stage], t = M.fist.t; if (t < w * 0.8) { glT.set(-2.3, 1.7, -0.9); gr = 14; } else if (t < w + 0.16) { torso.updateMatrixWorld(true); glT.set(M.fist.x, 0.9, M.fist.z); torso.worldToLocal(glT); gr = 42; } else gr = 10; }
        else if (phase === 'over' && winner === 'mech') { glT.set(-1.9, 3.9 + Math.sin(T0 * 10) * 0.3, 0.3); gr = 6; } else if (M.dead) glT.set(-2.6, -0.9, 0.7);
        gl.lerp(glT, Math.min(1, dt * gr)); glove.position.copy(gl); v3.copy(gl).sub(SH); const len = v3.length(); v3.normalize(); q4.setFromUnitVectors(v4.set(0, 0, 1), v3); glove.quaternion.copy(q4); spring.position.copy(SH); spring.quaternion.copy(q4); spring.scale.set(1, 1, Math.max(0.2, len - 0.6));
        const hurt = M.flash > 0; M.flash -= dt; eyeM.color.setHex(M.dead ? 0x221a22 : hurt ? 0xffffff : M.down > 0 ? 0x7a5a5a : M.laser || M.stage > 1 ? 0xff3040 : 0xfff2a8); eyes.position.z = M.stage > 1 ? -0.3 : 0; eyes.visible = !(M.down > 0 && Math.sin(T0 * 20) > 0.6);
        const hb = 1 + Math.pow(Math.max(0, Math.sin(T0 * (5 + (1 - M.seg / segHp(M.stage)) * 8))), 4) * 0.16; heart.scale.set(1.75 * hb, hb, 1.5 * hb); heartM.color.setHex(M.dead ? 0x2a1a22 : hurt || M.laser ? 0xffffff : 0xff4a78);
        if (M.stage > 0 && !M.dead && rnd() < dt * 6) puff(M.x + Math.cos(M.h) * 2.4, 7.4 - M.dip * 2 + M.y, M.z - Math.sin(M.h) * 2.4, 0.6, 0x5a5058, { vy: 1.6, T: 1.2, a: 0.5 }); if (!M.dead && rnd() < dt * 5) puff(M.x + (rnd() - 0.5) * 1.5, 8.6 - M.dip * 2 + M.y, M.z + (rnd() - 0.5) * 1.5, 0.45, 0xffffff, { vy: 1.1, T: 1.1, a: 0.3 });
        if (M.dead) { if (endT < 1.6 && rnd() < dt * 9) { blast(M.x + (rnd() - 0.5) * 4, 1 + rnd() * 6, M.z + (rnd() - 0.5) * 3, 1.2 + rnd() * 1.6, 0.5); scrap(M.x, 4, M.z, 5, [RED, CREAM, 0x3a3a40]); shake = Math.max(shake, 0.8); snd('mc-boom', 0.5); } else if (rnd() < dt * 8) puff(M.x + (rnd() - 0.5) * 2, 4.5, M.z + (rnd() - 0.5) * 2, 1.2, 0x4a4048, { vy: 2.4, T: 1.6 }); }
        pilotTag.position.set(M.x, (hipH + 4.95 - M.dip * 1.5) * MS + M.y, M.z);
        if (tubFly) { const q = tubFly; q.t += dt; const k = Math.min(1, q.t / 1.5); tub.position.set(q.x0 + (q.x1 - q.x0) * k, q.y0 * (1 - k) + Math.sin(k * PI) * 7, q.z0 + (q.z1 - q.z0) * k); tub.rotation.set(0, k * TAU, k < 1 ? Math.sin(k * TAU) * 0.5 : 0); pilotTag.position.set(tub.position.x, tub.position.y + 4.6, tub.position.z); if (k >= 1 && !q.down) { q.down = true; shake = 0.9; snd('mc-stomp', 0.9); for (let i = 0; i < 12; i++) puff(q.x1 + (rnd() - 0.5) * 2, 1.4, q.z1 + (rnd() - 0.5) * 2, 0.7, 0x8ae6f6, { vx: (rnd() - 0.5) * 6, vz: (rnd() - 0.5) * 6, vy: 4, T: 0.8, a: 0.7 }); } }
        if (pilot) { pilot.ch.st.move = M.down > 0 || tubFly && !tubFly.down ? 'panic' : phase === 'over' ? (winner === 'mech' ? 'cheer' : 'sulk') : 'drive'; pilot.ch.st.steer = clamp(M.twist, -1, 1); pilot.ch.update(T0, dt); }
        for (const p of loose) { p.t += dt; const o = p.o; if (o.position.y > 0.6 || p.vy > 0) { p.vy -= 20 * dt; o.position.x = clamp(o.position.x + p.vx * dt, -AX, AX); o.position.z = clamp(o.position.z + p.vz * dt, -AZ, AZ); o.position.y = Math.max(0.6, o.position.y + p.vy * dt); o.rotation.x += p.w * dt; if (o.position.y <= 0.6) { dust(o.position.x, o.position.z, 2.4); snd('mc-car', 0.5); shake = Math.max(shake, 0.5); } } else if (p.t > 5) o.scale.multiplyScalar(Math.max(0, 1 - dt * 3)); if (p.t > 7) o.visible = false; }
        beam.position.x = M.x; beam.position.z = M.z; beam.rotation.y = M.h + M.twist; beamM.color.setHex(M.stage > 1 ? 0xff5a50 : 0xffd870); beamM.opacity += ((down || M.y > 0.5 || phase === 'over' ? 0 : 0.8) - beamM.opacity) * Math.min(1, dt * 8);
        wedge.position.x = M.x; wedge.position.z = M.z; wedge.rotation.y = M.h + PI; const armed = fight && M.down <= 0 && !M.jump && crew.some(f => f.held === 'tank'); wedgeM.opacity += ((armed ? 0.34 + Math.sin(T0 * 5) * 0.07 : 0) - wedgeM.opacity) * Math.min(1, dt * 6);
        if (fight && M.down > 0) ring(M.x, M.z, MECH_R + 1.6 + Math.sin(T0 * 6) * 0.15, 0x3aff8a);
      }
      // ----- draw: the crew -----
      mech.updateMatrixWorld(true); let seen = 0;
      for (const f of crew) {
        const ch = f.ch, st = ch.st; let y = (f.y || 0) + (f.ko > 0 && f.kick > 0 ? Math.sin(f.kick / 0.16 * PI) * 0.25 : 0);
        if (f.climb < 0 && hidden(f)) { seeMesh.setMatrixAt(seen, m4.compose(v3.set(f.x, y + 0.9, f.z), q4.identity(), s3.set(1, f.ko > 0 ? 0.6 : 1, 1))); seeMesh.setColorAt(seen++, col.set(ctx.color(f.seat))); }
        if (f.climb >= 0) {
          const a = f.climb / Math.max(1, NC) * TAU + 0.5; v3.set(Math.sin(a) * 1.75, 1.0 + (f.climb % 2) * 0.7, Math.cos(a) * 1.5); torso.localToWorld(v3); f.x = v3.x; f.z = v3.z; y = v3.y; ch.root.position.copy(v3); ch.root.rotation.y = M.h + a + PI; st.move = 'tug'; st.spin = 0;
        } else {
          ch.root.position.set(f.x, y, f.z); ch.root.rotation.y = f.h; st.spin = f.air || f.dive > 0 ? st.spin + dt * (f.air ? 10 : 14) : 0;
          st.move = f.air || f.dive > 0 ? 'tumble' : f.ko > 0 ? 'sit' : phase === 'over' ? (winner === 'crew' ? 'cheer' : 'sulk') : f.swing > 0 ? 'swing' : Math.hypot(f.vx, f.vz) > 0.6 ? (f.held === 'tank' ? 'carry' : 'run') : f.held === 'tank' ? 'carry' : 'stand'; if (st.move === 'swing') st.swingT = 1 - f.swing / 0.35;
          ring(f.x, f.z, f.ko > 0 ? 0.7 : 0.85, f.ko > 0 ? 0xffffff : ctx.color(f.seat), 0.045);
        }
        ch.body.visible = !(f.safe > 0 && fight && f.climb < 0 && !f.air && Math.sin(T0 * 30) > 0.3); ch.update(T0, dt);
      }
      for (; seen < 7; seen++) seeMesh.setMatrixAt(seen, Z); seeMesh.instanceMatrix.needsUpdate = true; if (seeMesh.instanceColor) seeMesh.instanceColor.needsUpdate = true;
      // ----- draw: tanks, cars, rockets, the cable, the hook -----
      {
        let k = 0; const tk = (x, y, z, rx, rz) => { if (k < TANKS) tankMesh.setMatrixAt(k++, m4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(rx, 0, rz)), s3.set(1.1, 1.1, 1.1))); };
        for (const t of tanks) { tk(t.x, 0.62 + Math.sin(T0 * 3 + t.x) * 0.06, t.z, 0, 0); ring(t.x, t.z, 0.75 + Math.sin(T0 * 4 + t.x) * 0.08, 0x3aff8a); }
        for (const f of crew) if (f.held === 'tank' && f.ko <= 0) tk(f.x, f.ch.height * CS + 0.4, f.z, 0, PI / 2);
        for (const bm of bombs) { const u = Math.min(1, bm.t / bm.T); tk(bm.x0 + (bm.lx - bm.x0) * u, Math.max(0.3, 2 + Math.sin(u * PI) * (1.6 + bm.T * 2.5) + u * (3.2 - M.dip * 2 + M.y)), bm.z0 + (bm.lz - bm.z0) * u, bm.t * 11, bm.t * 5); }
        for (; k < TANKS; k++) tankMesh.setMatrixAt(k, Z); tankMesh.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < CARS; i++) { const c = cars[i]; if (!c) { carMesh.setMatrixAt(i, Z); continue; } const v = Math.hypot(c.vx, c.vz), j = v > 4 ? Math.abs(Math.sin(T0 * 18 + i)) * 0.25 : 0, hu = (3 - c.hp) * 0.09; carMesh.setMatrixAt(i, m4.compose(v3.set(c.x, c.y + j, c.z), q4.setFromEuler(e3.set(j * 0.5, c.h, hu * 0.5 + j * 0.6)), s3.set(1, 1 - hu, 1))); carMesh.setColorAt(i, c.heat > 0 ? col.set(c.col).lerp(e4, Math.min(1, c.heat / 0.8)) : col.set(c.col)); }
        carMesh.instanceMatrix.needsUpdate = true; if (carMesh.instanceColor) carMesh.instanceColor.needsUpdate = true;
        for (let i = 0; i < 6; i++) { const r = rockets[i], q = r ? r.t / ROCKET_T : 0; rocketMesh.setMatrixAt(i, r && q > 0.5 ? m4.compose(v3.set(r.x, 32 * (1 - (q - 0.5) / 0.5) + 0.5, r.z), q4.identity(), s3.set(1, 1.6, 1)) : Z); } rocketMesh.instanceMatrix.needsUpdate = true;
        const live = C.st === 'run' || C.st === 'drop' || C.st === 'idle'; let l = 0; pts.length = 0;
        if (live) {
          pts.push([WX, 1.2, WZ + 0.4]);
          if (C.st !== 'idle') { const a1 = Math.atan2(C.x - M.x, C.z - M.z), a0 = a1 - C.acc, st = Math.max(0, Math.ceil(Math.abs(C.acc) / 0.36)); if (Math.abs(C.acc) > 0.6) for (let i = 0; i <= st; i++) { const a = a0 + C.acc * i / st; pts.push([M.x + Math.sin(a) * 1.9, 0.9 + i * 0.03, M.z + Math.cos(a) * 1.9]); } }
          pts.push([C.x, C.st === 'run' ? 1.3 : 0.35, C.z]);
          for (let i = 1; i < pts.length && l < LINKS; i++) { const [ax, ay, az] = pts[i - 1], [bx, by, bz] = pts[i]; v3.set(bx - ax, by - ay, bz - az); const d = v3.length(); if (d < 0.01) continue; q4.setFromUnitVectors(UP, v3.divideScalar(d)); linkMesh.setMatrixAt(l++, m4.compose(v4.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), q4, s3.set(1, d, 1))); }
          if (C.st !== 'run') ring(C.x, C.z, 1.15 + Math.sin(T0 * 7) * 0.15, 0x3aff8a);
        }
        for (; l < LINKS; l++) linkMesh.setMatrixAt(l, Z); linkMesh.instanceMatrix.needsUpdate = true;
        hookObj.visible = live; if (live) { hookObj.position.set(C.x, C.st === 'run' ? 1.5 : 0.8 + Math.sin(T0 * 3) * 0.1, C.z); hookObj.rotation.y = T0 * 2; hookObj.scale.setScalar(C.st === 'run' ? 0.9 : 1.4); }
      }
      for (; ringI < RINGS; ringI++) rings.setMatrixAt(ringI, Z); for (; dotI < 8; dotI++) dots.setMatrixAt(dotI, Z);
      rings.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      for (let i = 0; i < BLASTS; i++) { const b = blasts[i]; if (b.t > b.T) { blastMesh.setMatrixAt(i, Z); continue; } b.t += dt; const k = Math.min(1, b.t / b.T), s = b.r * (0.4 + Math.sqrt(k) * 0.9) * (1 - k * k * 0.75); blastMesh.setMatrixAt(i, m4.compose(v3.set(b.x, b.y + k * 0.6, b.z), q4.identity(), s3.set(s, s, s))); blastMesh.setColorAt(i, col.setRGB(1, 0.92 - k * 0.72, 0.62 - k * 0.6)); } blastMesh.instanceMatrix.needsUpdate = true; if (blastMesh.instanceColor) blastMesh.instanceColor.needsUpdate = true;
      for (let i = 0; i < PUFFS; i++) { const p = puf[i]; if (p.t > p.T) { puffs.set(i, 0, 0, 0, 0, null, 0); continue; } p.t += dt; const k = Math.min(1, p.t / p.T), e = 1 - k * 0.6; p.x += p.vx * e * dt; p.y += p.vy * dt; p.z += p.vz * e * dt; puffs.set(i, p.x, p.y, p.z, p.s * (0.6 + k * 1.1), p.c, p.a * (1 - k)); } puffs.flush();
      for (let i = 0; i < BITS; i++) { const b = bit[i]; if (b.t > 1.6) { bits.setMatrixAt(i, Z); continue; } b.t += dt; b.vy -= 20 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; if (b.y < 0.1) { b.y = 0.1; b.vy *= -0.35; b.vx *= 0.6; b.vz *= 0.6; } b.r += b.w * dt; const s = b.s * Math.min(1, (1.6 - b.t) * 3); bits.setMatrixAt(i, s > 0 ? m4.compose(v3.set(b.x, b.y, b.z), q4.setFromEuler(e3.set(b.r, b.r * 0.7, 0)), s3.set(s, s, s)) : Z); } bits.instanceMatrix.needsUpdate = true;

      // ----- the HUD -----
      for (const [i, s] of el.segs.entries()) { put(s, 'c', 'mc-seg' + (i < M.stage || M.dead ? ' off' : i === M.stage ? ' now' : '')); put(s.firstChild, 'w', (i < M.stage || M.dead ? 0 : i === M.stage ? Math.max(0, M.seg / segHp(M.stage)) : 1).toFixed(3)); }
      const dn = M.down > 0 && !M.dead; put(el.boss, 'c', 'mc-boss' + (dn ? ' downed' : '')); put(el.knockT, 't', dn ? 'IT GETS UP IN' : 'KNOCKDOWN'); put(el.knockI, 'w', (dn ? clamp(M.down / DOWN_T, 0, 1) : clamp(M.knock / knockMax(), 0, 1)).toFixed(3));
      put(el.goal, 't', !fight ? '' : dn ? (M.buck ? 'IT IS BUCKING: HOLD ON!' : `CLIMB ON AND RIP THE ${PIECE[M.stage]} OFF`) : C.st === 'run' ? `${C.by.seat.name} HAS THE CABLE: COVER THEM` : C.st === 'drop' ? 'PICK THE HOOK UP: FINISH THE LAP' : C.st === 'idle' ? 'PROPANE ON ITS BACK, OR THE GREEN HOOK ROUND ITS LEGS' : 'THROW PROPANE: ITS BACK COUNTS DOUBLE');
      const left = Math.max(0, Math.ceil(LIMIT - tR)); put(el.clock, 't', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`); put(el.clock, 'c', 'mc-clock' + (fight && left <= 15 ? ' hot' : ''));
      const ck = crew.map(f => `${f.ko > 0 ? 1 : 0}${f.climb >= 0 ? 1 : 0}${f.held}`).join(); if (ck !== crewKey) { crewKey = ck; paintCrew(); }
      if (fight) { for (const f of crew) if (!f.air) crewScreen(f); pilotScreen(); }
      fitCam(dt0);
    };
    const e4 = new THREE.Color(0xffffff);
    G.dispose = () => {
      for (const f of F) { f.ch.root.parent && f.ch.root.parent.remove(f.ch.root); f.ch.dispose(); f.tag.material.map.dispose(); f.tag.material.dispose(); }
      pilotTag.material.map.dispose(); pilotTag.material.dispose();
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const m of insts) m.dispose(); for (const o of own) o.dispose && o.dispose();
      for (const a of [cars, tanks, bombs, rockets, loose, insts, own]) a.length = 0;
    };
    fitCam(0);
    return G;
  },
};
