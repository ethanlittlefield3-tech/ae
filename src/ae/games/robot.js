// ---------- BIG DUMB ROBOT: the whole crew pilots one giant robot through a toy town, from inside its head ----------
// First person out of the robot's eyes. The crew sit in a row at the console (the backs of their heads at the bottom of
// the TV), and every phone runs ONE part of the robot: a leg, an arm, the head, the waist, the horn. The stick moves your
// part, the button uses it. Three jobs of 90 seconds: make a sandwich, pet a dog, catch the bus.
//
// The arms are claw-machine arms: the stick slides your claw over the ground in front of the robot (it floats over
// whatever is under it), the button drops it and grabs, and the next press lets go. The robot cannot fall over.
// The sandwich bits are real tumbling bodies (Rapier, TV only); the dog, the bus and the cars are simple movers.
// With fewer than 7 players, parts are doubled up (see ROLES); a part nobody holds runs on the autopilot, and a bot
// seat runs its own part on the autopilot too.
import * as THREE from 'three';
import { createPhysics } from '../../kit/physics.js';
import { mergeGeometries as mergeGeos } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const WAIST = 2.7, SHOULDER = 1.25, SH_X = 1.6, EYE = 2.45, VMIN = 1.3, VMAX = 4.7, UMAX = 3.6, HAND_V = 4.4, WALK = 3.4, TURN = 1.35, R_BODY = 1.3;
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph: (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s), cap: (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10) };
const LABEL = { lleg: 'LEFT LEG', rleg: 'RIGHT LEG', legs: 'LEGS', larm: 'LEFT ARM', rarm: 'RIGHT ARM', arms: 'ARMS', head: 'HEAD', waist: 'WAIST', horn: 'HORN' };
const VERB = { lleg: 'STOMP', rleg: 'STOMP', legs: 'STOMP', larm: 'GRAB', rarm: 'GRAB', arms: 'GRAB', head: 'LASER', waist: 'DANCE', horn: 'HONK' };
const HINT = { lleg: 'Push up: step', rleg: 'Push up: step', legs: 'Walk and turn', larm: 'Move your claw', rarm: 'Move your claw', arms: 'Move both claws', head: 'Look around', waist: 'Twist and bend', horn: 'Change the sound' };
const SUB = { lleg: 'scare things', rleg: 'scare things', legs: 'scare things', larm: 'pick up', rarm: 'pick up', arms: 'pick up', head: 'shoot it', waist: 'the dog likes it', horn: 'beep beep' };
// what each part reads before the first job: its stick, then its button
const STICK = { lleg: 'push up to step. The other leg must step too', rleg: 'push up to step. The other leg must step too', legs: 'walk and turn', larm: 'move your claw', rarm: 'move your claw', arms: 'move both claws', head: 'look around. The TV shows what you see', waist: 'twist and bend the body', horn: 'change the sound' };
const BTN = { lleg: 'scare things away', rleg: 'scare things away', legs: 'scare things away', larm: 'pick up. Press again to let go', rarm: 'pick up. Press again to let go', arms: 'pick up. Press again to let go', head: 'shoot what you look at', waist: 'the dog likes it', horn: 'scare pigeons, call the dog, slow the bus' };
// who runs what: [stick part, button part] for each player, by how many play
const ROLES = {
  1: [['legs', 'arms']],
  2: [['legs', 'horn'], ['arms', 'arms']],
  3: [['legs', 'horn'], ['larm', 'larm'], ['rarm', 'rarm']],
  4: [['legs', 'horn'], ['larm', 'larm'], ['rarm', 'rarm'], ['head', 'head']],
  5: [['legs', 'legs'], ['larm', 'larm'], ['rarm', 'rarm'], ['head', 'head'], ['waist', 'horn']],
  6: [['legs', 'legs'], ['larm', 'larm'], ['rarm', 'rarm'], ['head', 'head'], ['waist', 'waist'], ['horn', 'horn']],
  7: [['lleg', 'lleg'], ['rleg', 'rleg'], ['larm', 'larm'], ['rarm', 'rarm'], ['head', 'head'], ['waist', 'waist'], ['horn', 'horn']],
};
const JOBS = [
  { id: 'sandwich', name: 'MAKE A SANDWICH', say: 'Put 2 slices of bread and 3 fillings on the plate.', win: 'SANDWICH MADE', start: [0, 5, 0], area: [-17, 17, -17, 13] },
  { id: 'dog', name: 'PET A DOG', say: 'Slowly rub an open claw over the dog. Do not GRAB him. HONK calls him.', win: 'GOOD BOY', start: [60, 9, 0], area: [46, 74, -14, 13] },
  { id: 'bus', name: 'CATCH THE BUS', say: 'Walk to the bus stop. GRAB the bus with a claw when it stops.', win: 'BUS CAUGHT', start: [-6, -45, 0], area: [-34, 34, -65, -38] },
];
const GLITCHES = [
  { k: 'REVERSED', say: 'stick is BACKWARDS', you: 'Your stick is BACKWARDS' },
  { k: 'JAMMED', say: 'button is JAMMED', you: 'Your button is JAMMED' },
  { k: 'WOBBLY', say: 'is SHAKING', you: 'Your part is SHAKING' },
  { k: 'SLUGGISH', say: 'is SLOW', you: 'Your part is SLOW' },
];
// how much each part gets done in a normal night: what a pilot did is weighed against their own part's usual, so the horn
// can beat an arm (without it the waist and one of the legs were dead weight every time)
const PAR = { lleg: 5, rleg: 5, legs: 10, larm: 20, rarm: 20, arms: 40, head: 6, waist: 5, horn: 10 };
const COST = { car: 12000, hydrant: 3000, person: 25000, lamp: 4000 };
const ROAD = -60, NEAR = -57.8, FAR = -62.2, STOP_X = 8, BUS_L = 7.2;
const ALERTS = { crush: ['CRUNCH. Was that a car?', 'Insurance will not cover this', 'Parking ticket: paid', 'One less Prius'], slap: ['THE DOG HAS SEEN TOO MUCH', 'Unhand that dog', 'That is not petting'], miss: ['The claw is a lie', 'Nothing there, genius', 'Grabbed: air'], plate: ['On the plate!', 'Order up', 'Gourmet'], honk: ['HOOONK', 'beep beep', 'Robot rage'] };

export default {
  id: 'robot', title: 'BIG DUMB ROBOT', color: '#FFC93C', phoneBg: '#12171F', music: 'robot', musicVol: 0.38,
  tagline: 'One robot. Seven pilots. Zero brains.',
  tags: ['Co-op', 'One body', '3 jobs'],
  story: 'You are all driving one giant robot. Each of you has one part.',
  how: ['Your phone moves ONE part: a leg, an arm, the head. It says which.', 'ARMS: press to grab, press again to let go.', 'HEAD: you are the camera. Look where the arms are working.', 'Talk to each other. Do every job before time runs out.'],
  phone: 'Stick: move your part\nButton: use your part',
  drinks: 'Job failed: everyone drinks 1. All jobs done: the worst part drinks 2.',
  wins: 'Do every job. Everyone wins but the worst part.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), JOBT = Math.max(8, ctx.opt('jobt', 90)), rich = !ctx.test;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fd8ff); scene.fog = new THREE.Fog(0xb4e2ff, 40, 105);
    const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 120); camera.rotation.order = 'YXZ'; scene.add(camera);
    scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x5a7a4a, 1.25));
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.1); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    const botMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2 }));

    // ================= the toy town (one baked mesh) =================
    const BLOCK = []; // boxes the robot cannot walk through: { x, z, hx, hz }
    {
      const town = new THREE.Group(), lawn = new THREE.Group(), add = (...m) => m.forEach(x => town.add(x)), low = (...m) => m.forEach(x => lawn.add(x));
      low(P(G_.box(240, 0.2, 240), 0x7cc36a, [0, -0.1, 0]));
      // the park (job 1): paths and a picnic table with a big plate
      low(P(G_.box(3, 0.03, 40), 0xe6d7b0, [0, 0.015, 0]), P(G_.box(40, 0.03, 3), 0xe6d7b0, [0, 0.015, 6]));
      add(P(G_.box(4.2, 0.22, 2.6), 0xb7793f, [0, 1.3, -4]), ...[[-1.8, -1.1], [1.8, -1.1], [-1.8, 1.1], [1.8, 1.1]].map(([x, z]) => P(G_.box(0.25, 1.2, 0.25), 0x8a5a2b, [x, 0.6, -4 + z])));
      add(P(G_.box(4.2, 0.15, 0.7), 0xb7793f, [0, 0.7, -5.9]), P(G_.box(4.2, 0.15, 0.7), 0xb7793f, [0, 0.7, -2.1]));
      add(P(G_.cyl(1.35, 1.2, 0.1, 28), 0xf6f3ea, [0, 1.46, -4]), P(G_.cyl(1.1, 1.1, 0.02, 28), 0xe0ddd2, [0, 1.52, -4]));
      BLOCK.push({ x: 0, z: -4, hx: 2.1, hz: 1.7 });
      // mowed stripes, flowers, tufts and slabs: from up here the ground is most of the picture (always the same ones)
      let sd = 7; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = -5; i <= 5; i++) { low(P(G_.box(2.1, 0.02, 44), 0x72ba61, [i * 4.2 + 2.1, 0.0, -1])); low(P(G_.box(2.1, 0.02, 26), 0x84c766, [60 + clamp(i, -3, 2) * 4.2 + 2.1, 0.012, 0])); }
      for (let i = -9; i <= 9; i++) { low(P(G_.box(3, 0.01, 0.07), 0xcdbb8c, [0, 0.032, i * 2.1])); low(P(G_.box(0.07, 0.01, 3), 0xcdbb8c, [i * 2.1, 0.032, 6])); }
      const onPath = (x, z) => (Math.abs(x) < 1.9 && Math.abs(z) < 21) || (Math.abs(z - 6) < 1.9 && Math.abs(x) < 21) || (Math.abs(x) < 3 && Math.abs(z + 4) < 3.2) || Math.abs(z - ROAD) < 7.2, PETAL = [0xffffff, 0xff8ac0, 0xffd23a, 0xb98cff, 0xff6a5a];
      const patch = (x0, x1, z0, z1, n) => { for (let i = 0; i < n; i++) { const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()); if (onPath(x, z)) continue; if (i % 3) { const c = PETAL[Math.floor(rnd() * PETAL.length)]; for (let k = 0; k < 3; k++) { const a = rnd() * 6.28, d = 0.12 + rnd() * 0.3; low(P(G_.cone(0.11, 0.16, 5), c, [x + Math.cos(a) * d, 0.12, z + Math.sin(a) * d], { r: [PI, 0, 0] })); } } else low(P(G_.cone(0.16, 0.42, 4), 0x4f9a48, [x - 0.12, 0.2, z], { r: [0, 0, 0.25] }), P(G_.cone(0.15, 0.36, 4), 0x5fae50, [x + 0.12, 0.17, z + 0.06], { r: [0, 0, -0.3] })); } };
      patch(-18, 18, -16, 15, 90); patch(47.5, 72.5, -12.5, 12.5, 46); patch(-36, 36, -53, -40, 90);
      // the yard (job 2): a fence, a doghouse, a sandbox
      for (const [x, z, w, d] of [[60, -13, 26, 0.2], [60, 13, 26, 0.2], [47, 0, 0.2, 26], [73, 0, 0.2, 26]]) { add(P(G_.box(w, 0.12, d), 0xf4f4f4, [x, 0.75, z]), P(G_.box(w, 0.12, d), 0xf4f4f4, [x, 0.35, z])); for (let i = -12; i <= 12; i += 2) add(P(G_.box(0.18, 1.0, 0.18), 0xffffff, w > 1 ? [x + i, 0.5, z] : [x, 0.5, z + i])); }
      add(P(G_.box(26, 0.02, 26), 0x8fd16f, [60, 0.01, 0]), P(G_.box(2.6, 1.6, 2.2), 0xd2453a, [68, 0.8, -9]), P(G_.cone(2.1, 1.1, 4), 0x6b3a22, [68, 2.15, -9], { r: [0, PI / 4, 0] }), P(G_.box(1, 1, 0.1), 0x2a1a12, [68, 0.6, -7.86]));
      add(P(G_.box(4, 0.3, 4), 0xc9a66b, [52, 0.15, 8]), P(G_.box(3.4, 0.1, 3.4), 0xf1dca0, [52, 0.32, 8]), P(G_.cyl(0.25, 0.25, 0.5), 0x3aa8ff, [53, 0.6, 8.5]), P(G_.cyl(0.6, 0.5, 0.15), 0xff5a5a, [66, 0.08, 6]));
      BLOCK.push({ x: 68, z: -9, hx: 1.4, hz: 1.2 });
      // the road (job 3): two lanes, a stop, houses across the street
      low(P(G_.box(200, 0.04, 9), 0x4a4d55, [0, 0.02, ROAD]), P(G_.box(200, 0.06, 2.2), 0xc9c6bd, [0, 0.03, ROAD + 5.5]), P(G_.box(200, 0.06, 2.2), 0xc9c6bd, [0, 0.03, ROAD - 5.5]));
      for (let x = -96; x < 100; x += 6) low(P(G_.box(2.6, 0.05, 0.25), 0xffd23a, [x, 0.05, ROAD]));
      add(P(G_.box(7.4, 0.06, 2.8), 0xffd23a, [STOP_X, 0.05, NEAR]), P(G_.cyl(0.09, 0.09, 3.4), 0x8a8f99, [STOP_X + 4, 1.7, ROAD + 5.3]), P(G_.box(1.3, 1.0, 0.1), 0x2f8bff, [STOP_X + 4, 3.2, ROAD + 5.3]), P(G_.box(0.9, 0.35, 0.12), 0xffffff, [STOP_X + 4, 3.2, ROAD + 5.33]));
      add(P(G_.box(4, 2.4, 0.1), 0x9fd8ff, [STOP_X - 1, 1.3, ROAD + 6.4]), P(G_.box(4.4, 0.15, 1.6), 0x3a3f48, [STOP_X - 1, 2.55, ROAD + 5.8]), P(G_.box(3, 0.15, 0.6), 0x8a5a2b, [STOP_X - 1, 0.55, ROAD + 6]));
      for (let i = 0; i < 6; i++) low(P(G_.box(0.55, 0.05, 8.4), 0xf4f4f4, [STOP_X - 9 + i * 1.1, 0.045, ROAD])); // a crossing
      // little houses all over: the robot is taller than every one of them
      const HOUSE = [0xffb3a7, 0xffe08a, 0xa9e3ff, 0xc5f2a2, 0xe3c6ff, 0xfff4e0, 0xffc58a];
      const house = (x, z, ry, k) => {
        const w = 3.4 + (k % 3) * 0.6, d = 3, h = 2.2 + (k % 2) * 0.8, c = HOUSE[k % HOUSE.length], g = Gp(P(G_.box(w, h, d), c, [0, h / 2, 0]), P(G_.cone(Math.max(w, d) * 0.78, 1.6, 4), k % 2 ? 0xc0463a : 0x5a5f6a, [0, h + 0.8, 0], { r: [0, PI / 4, 0], s: [w / Math.max(w, d), 1, d / Math.max(w, d)] }), P(G_.box(0.8, 1.3, 0.08), 0x6b3a22, [0, 0.65, d / 2 + 0.02]));
        g.add(P(G_.box(0.42, 1.1, 0.42), 0x8d5a48, [w * 0.26, h + 1.0, -0.35]), P(G_.box(0.52, 0.14, 0.52), 0xf4f0e6, [w * 0.26, h + 1.56, -0.35]), P(G_.box(1.1, 0.1, 0.5), 0xd9d2c2, [0, 0.05, d / 2 + 0.25]));
        for (const s of [-1, 1]) g.add(P(G_.box(0.86, 0.76, 0.06), 0xffffff, [s * w * 0.3, h * 0.62, d / 2 + 0.01]), P(G_.box(0.7, 0.6, 0.1), 0x3c5878, [s * w * 0.3, h * 0.62, d / 2 + 0.02]), P(G_.box(0.9, 0.16, 0.18), s > 0 ? 0xff8ac0 : 0xffd23a, [s * w * 0.3, h * 0.62 - 0.42, d / 2 + 0.1]));
        g.position.set(x, 0, z); g.rotation.y = ry; town.add(g);
        const c2 = Math.abs(Math.cos(ry)), s2 = Math.abs(Math.sin(ry)); BLOCK.push({ x, z, hx: (w * c2 + d * s2) / 2 + 0.2, hz: (w * s2 + d * c2) / 2 + 0.2 });
      };
      let k = 0;
      for (const x of [-15, -9, 9, 15]) house(x, -19, 0, k++);
      for (const z of [-12, -4, 4]) { house(-21, z, PI / 2, k++); house(21, z, -PI / 2, k++); }
      for (const x of [50, 58, 66, 74]) house(x, -19, 0, k++);
      for (let x = -42; x <= 42; x += 7) { if (Math.abs(x - STOP_X) < 3) continue; house(x, -70, 0, k++); }
      for (const x of [-26, -19, 22, 28]) house(x, -38, PI, k++);
      // trees and bushes
      const tree = (x, z, s = 1) => { add(P(G_.cyl(0.18 * s, 0.24 * s, 1.4 * s, 7), 0x7a4a2a, [x, 0.7 * s, z]), P(G_.sph(1.05 * s, 9, 7), k % 2 ? 0x3f9a4a : 0x58b04e, [x, 1.9 * s, z])); k++; };
      for (const [x, z] of [[-12, 9], [12, 10], [-13, -10], [13, -11], [-7, -13], [8, 12], [49, -10], [71, 10], [-30, -50], [30, -48], [-20, -48], [16, -47]]) tree(x, z, 1 + (k % 3) * 0.15);
      for (let x = -80; x <= 80; x += 11) if (Math.abs(x) > 34) tree(x, -50, 1.1);
      bake(town, [], { shadows: true }); bake(lawn, [], { shadows: false }); for (const g of [town, lawn]) { g.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); scene.add(g); }
      if (rich) for (const [f, x, z, s] of [['tree-large', -17, 14, 2.4], ['tree-large', 18, -15, 2.4], ['tree-small', 70, -12, 2.2]]) ctx.lib(`kenney-suburban/${f}.glb`).then(m => { if (dead) return; m.scale.setScalar(s); m.position.set(x, 0, z); scene.add(m); }).catch(() => { });
    }

    // ================= the robot =================
    const R = { x: 0, z: 5, h: 0, w: 0, b: 0.15, hy: 0, hp: -0.55, ph: 0, sp: 0, turn: 0, shake: 0, dance: 0, bob: 0, steps: [0, 0], walked: 0 };
    const rob = { torso: new THREE.Group(), hips: new THREE.Group() }; scene.add(rob.torso, rob.hips);
    rob.torso.rotation.order = 'YXZ'; sun.shadow.camera.layers.enable(1);
    rob.torso.add(bake(Gp(P(G_.box(3.2, 1.9, 1.8), 0xe8ecf2, [0, 1.05, 0.25]), P(G_.box(3.25, 0.35, 1.85), 0xffc93c, [0, 0.25, 0.25]), P(G_.box(1.2, 0.7, 0.08), 0x22303a, [0, 1.15, -0.67]), P(G_.sph(0.12), 0xff4a3d, [-0.3, 1.15, -0.73]), P(G_.sph(0.12), 0x57d26b, [0.05, 1.15, -0.73]), P(G_.sph(0.12), 0x3aa8ff, [0.4, 1.15, -0.73]), P(G_.box(0.7, 0.18, 0.08), 0xffc93c, [0, 1.8, -0.66])), [], { shadows: true }));
    rob.hips.add(bake(Gp(P(G_.box(2.2, 0.8, 1.4), 0x9aa3ad, [0, 0, 0.2]), P(G_.box(2.3, 0.2, 1.45), 0x2c333b, [0, 0.45, 0.2])), [], { shadows: true }));
    // two legs: thigh, shin and a big boot, posed every frame
    // A limb is one mesh with its joint and its paint on it, drawn along y at its true length and then squeezed to 1, so
    // `between` can lay it from joint to joint.
    const limb = (len, parts, shadow = true) => { const m = bake(Gp(...parts), []).children[0]; m.geometry.scale(1, 1 / len, 1); m.material = botMat; m.castShadow = shadow; m.removeFromParent(); scene.add(m); return m; };
    const band = (r, h, c, y) => P(G_.cyl(r, r, h, 14), c, [0, y, 0]);
    for (const g of [rob.torso, rob.hips]) g.traverse(o => o.layers.set(1));
    const bootOf = () => { const g = bake(Gp(P(G_.box(1.15, 0.55, 1.9), 0xffc93c, [0, 0, 0]), P(G_.box(1.2, 0.18, 2.0), 0x2c333b, [0, -0.22, 0]), P(G_.box(1.18, 0.3, 0.5), 0x9aa3ad, [0, 0.05, -0.78]), ...[-0.4, 0, 0.4].map(x => P(G_.box(0.14, 0.32, 0.12), 0x12171f, [x, 0.12, 0.96], { r: [0, 0, 0.5] })), P(G_.cyl(0.42, 0.46, 0.25, 12), 0x6b7480, [0, 0.38, 0.15])), [], { shadows: true }); g.children.forEach(m => { m.castShadow = true; }); scene.add(g); return g; };
    const LEGS = [-1, 1].map(s => ({ s, thigh: limb(1.25, [P(G_.cyl(0.32, 0.38, 1.25, 12), 0xc9d1da, [0, 0, 0]), band(0.41, 0.16, 0xffc93c, -0.1), P(G_.sph(0.42, 12, 9), 0x5a636e, [0, 0.62, 0]), P(G_.sph(0.4, 12, 9), 0x5a636e, [0, -0.6, 0])]), shin: limb(1.25, [P(G_.cyl(0.42, 0.33, 1.25, 12), 0xc9d1da, [0, 0, 0]), band(0.41, 0.12, 0x2c333b, 0.05), band(0.42, 0.12, 0xffc93c, 0.22)]), boot: bootOf(), x: 0, z: 0, lift: 0, down: true }));
    // two claw arms (a finger bends in the middle and has a rubber tip; all six are one shape)
    const finger = (() => { const m = bake(Gp(P(G_.box(0.26, 0.56, 0.2), 0xffc93c, [0, -0.22, 0.07], { r: [-0.32, 0, 0] }), P(G_.cyl(0.13, 0.13, 0.34, 10), 0x2c333b, [0, -0.47, 0.15], { r: [0, 0, PI / 2] }), P(G_.box(0.22, 0.5, 0.18), 0xffc93c, [0, -0.7, 0.04], { r: [0.42, 0, 0] }), P(G_.box(0.25, 0.2, 0.24), 0x2c333b, [0, -0.94, -0.07], { r: [0.42, 0, 0] })), []).children[0]; return keep(m.geometry); })();
    const HANDS = [-1, 1].map((s, i) => {
      const piston = limb(1.6, [P(G_.cyl(0.05, 0.05, 1.6, 8), 0xe8edf3, [0, 0, 0]), P(G_.cyl(0.09, 0.09, 0.85, 8), 0xffc93c, [0, -0.38, 0]), band(0.11, 0.08, 0x2c333b, 0.05)], false);
      const upper = limb(2.6, [P(G_.cyl(0.17, 0.21, 2.6, 14), 0xdfe5ec, [0, 0, 0]), P(G_.sph(0.3, 14, 10), 0x5a636e, [0, -1.3, 0]), band(0.24, 0.3, 0x5a636e, -0.9), band(0.23, 0.1, 0xffc93c, -0.62), band(0.21, 0.08, 0x2c333b, 0.55), P(G_.sph(0.27, 14, 10), 0x5a636e, [0, 1.3, 0]), P(G_.sph(0.29, 14, 4), 0xffc93c, [0, 1.3, 0], { s: [1.02, 0.34, 1.02] })]);
      const fore = limb(2.6, [P(G_.cyl(0.15, 0.18, 2.6, 14), 0xdfe5ec, [0, 0, 0]), band(0.21, 0.24, 0x5a636e, -0.95), ...[0, 1, 2, 3, 4].map(k => band(0.185, 0.13, k % 2 ? 0x12171f : 0xffc93c, 0.32 + k * 0.13)), band(0.23, 0.22, 0x5a636e, 1.12)]);
      const claw = new THREE.Group(); scene.add(claw);
      const base = Gp(P(G_.cyl(0.45, 0.55, 0.4, 12), 0x4a525c, [0, 0.12, 0]), P(G_.cyl(0.3, 0.44, 0.2, 14), 0x2c333b, [0, 0.42, 0]), ...[0, 1, 2].map(j => { const a = j * PI * 2 / 3; return P(G_.box(0.34, 0.34, 0.3), 0x2c333b, [Math.sin(a) * 0.46, -0.06, Math.cos(a) * 0.46], { r: [0, a, 0] }); }));
      { const m = bake(base, []).children[0]; m.material = botMat; m.castShadow = true; m.removeFromParent(); claw.add(m); }
      // the pilot's colour: a fat collar round the claw and the ball on top, lit up while there is something under it
      const ring = new THREE.Mesh(keep(mergeGeos([new THREE.TorusGeometry(0.55, 0.12, 8, 24).rotateX(PI / 2).translate(0, 0.12, 0), new THREE.SphereGeometry(0.25, 14, 8).translate(0, 0.52, 0)])), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }))); claw.add(ring);
      const fingers = [0, 1, 2].map(j => { const f = new THREE.Group(), hinge = new THREE.Group(); f.rotation.y = j * PI * 2 / 3; hinge.position.set(0, 0, 0.42); hinge.add(new THREE.Mesh(finger, botMat)); f.add(hinge); claw.add(f); return hinge; });
      return { s, i, u: s * 1.4, v: 2.6, x: 0, y: 2.5, z: 0, vx: 0, vz: 0, vy: 0, speed: 0, hold: null, drop: 0, grip: 0, piston, upper, fore, claw, ring, fingers, body: null, by: -1, pet: 0 };
    });
    const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
    function between(m, a, b, len) { v3.subVectors(b, a); const d = v3.length(); m.position.copy(a).addScaledVector(v3, 0.5); m.scale.set(1, d, 1); m.quaternion.setFromUnitVectors(UP, v3.normalize()); return d; }
    function ik(a, t, l1, l2, pole, out) { // knee or elbow between a and t, bent toward pole
      const d = Math.min(a.distanceTo(t), l1 + l2 - 0.001), dir = v3.subVectors(t, a).normalize(), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(); return out.copy(a).addScaledVector(dir, x).addScaledVector(side, hgt);
    }
    // frames: the hips face R.h, the torso faces R.h + R.w; forward is -z
    const fw = a => [-Math.sin(a), -Math.cos(a)], rt = a => [Math.cos(a), -Math.sin(a)];
    const waistPos = new THREE.Vector3(), eye = new THREE.Vector3();
    function shoulder(s, out) { const a = R.h + R.w, [fx, fz] = fw(a), [rx, rz] = rt(a), up = Math.cos(R.b) * SHOULDER, fo = Math.sin(R.b) * SHOULDER; return out.set(R.x + rx * s * SH_X + fx * fo, WAIST + R.bob + up, R.z + rz * s * SH_X + fz * fo); }
    const reach = () => R.b * 2.0;
    function handXZ(h) { const a = R.h + R.w, [fx, fz] = fw(a), [rx, rz] = rt(a), v = h.v + reach(); return [R.x + rx * h.u + fx * v, R.z + rz * h.u + fz * v]; }
    function toPlane(x, z) { const a = R.h + R.w, [fx, fz] = fw(a), [rx, rz] = rt(a), dx = x - R.x, dz = z - R.z; return [dx * rx + dz * rz, dx * fx + dz * fz - reach()]; }
    function local(x, z) { const [fx, fz] = fw(R.h), [rx, rz] = rt(R.h), dx = x - R.x, dz = z - R.z; return [dx * rx + dz * rz, dx * fx + dz * fz]; }

    // ================= the crew at the console (backs of their heads, bottom of the screen) =================
    const roles = (ROLES[Math.min(7, n)] || ROLES[7]).map(([s, b]) => ({ s, b }));
    const order = players.map((_, i) => i).sort(() => Math.random() - 0.5);
    const C = players.map((seat, k) => {
      const role = roles[order.indexOf(k)], ch = ctx.makeChar(seat.spec, { shadows: false });
      return { seat, role, ch, i: k, score: 0, stat: {}, act: 0, used: 0, lamp: 0, name: role.s === role.b ? LABEL[role.s] : `${LABEL[role.s]} + ${LABEL[role.b]}` };
    });
    const seatsInOrder = order.map(k => C[k]); // console order = role order
    const cs = new THREE.Scene(), cc = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 10), cockpit = new THREE.Group(); cs.add(cockpit);
    cs.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6)); { const d = new THREE.DirectionalLight(0xfff2d8, 1.6); d.position.set(1, 2, 2); cs.add(d); }
    scene.onAfterRender = r => { const ac = r.autoClear, ar = r.info.autoReset; r.autoClear = false; r.info.autoReset = false; r.clearDepth(); r.render(cs, cc); r.autoClear = ac; r.info.autoReset = ar; };
    const desk = bake(Gp(P(G_.box(6, 0.6, 0.3), 0x2c333b, [0, -0.3, 0]), P(G_.box(6, 0.05, 0.32), 0xffc93c, [0, 0.0, 0]), P(G_.box(6, 0.03, 0.2), 0x3b444f, [0, 0.02, -0.02]), ...Array.from({ length: 46 }, (_, i) => P(i % 5 === 2 ? G_.cyl(0.02, 0.02, 0.05, 8) : G_.box(0.05, 0.03, 0.04), [0xff4a3d, 0x57d26b, 0x3aa8ff, 0xdfe5ec, 0xffc93c, 0x8a93a0][(i * 7) % 6], [-2.93 + i * 0.13, 0.045, i % 2 ? 0.03 : -0.06]))), [], { shadows: false });
    cockpit.add(desk);
    for (const c of C) { c.ch.root.rotation.y = PI; c.ch.root.scale.setScalar(n > 5 ? 0.46 : 0.52); c.ch.st.move = 'drive'; cockpit.add(c.ch.root); }
    function layoutCockpit() {
      cc.aspect = camera.aspect = innerWidth / innerHeight; cc.updateProjectionMatrix(); const d = 1.6, hh = Math.tan(camera.fov * PI / 360) * d, hw = hh * camera.aspect;
      const dd = 2.2, dh = Math.tan(camera.fov * PI / 360) * dd; desk.position.set(0, -dh * 0.8, -dd); desk.scale.set(dh * camera.aspect * 2.2 / 6, 1, 1);
      seatsInOrder.forEach((c, i) => { const x = ((i + 0.5) / n * 0.84 - 0.42) * 2 * hw; c.ch.root.position.set(x, -hh * 0.62 - 0.7 * c.ch.root.scale.y / 0.5, -d); });
    }
    layoutCockpit();
    // a light on the desk each side of every pilot, in their colour: bright while their part is doing something
    const lampMesh = new THREE.InstancedMesh(keep(G_.sph(0.05, 10, 7)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), n * 2); lampMesh.frustumCulled = false; cs.add(lampMesh);
    const lampC = new THREE.Color(), lampM = new THREE.Matrix4(); let lampKey = '';
    function lamps() {
      const key = seatsInOrder.map(c => c.lamp > 0 ? 1 : 0).join('') + desk.scale.x.toFixed(3); if (key === lampKey) return; lampKey = key;
      seatsInOrder.forEach((c, i) => { for (const s of [0, 1]) { const w = 2 * (desk.scale.x * 6 / 2.2) * 0.84 / n; lampM.makeTranslation((i + 0.5 - n / 2 + (s ? 0.34 : -0.34)) * w, desk.position.y + 0.07, desk.position.z + 0.02); lampMesh.setMatrixAt(i * 2 + s, lampM); lampC.set(ctx.color(c.seat)).multiplyScalar(c.lamp > 0 ? 1.25 : 0.22); lampMesh.setColorAt(i * 2 + s, lampC); } });
      lampMesh.instanceMatrix.needsUpdate = true; if (lampMesh.instanceColor) lampMesh.instanceColor.needsUpdate = true;
    }

    // ================= HUD =================
    hud.insertAdjacentHTML('beforeend', `<div class="visor"><i></i><i></i><i></i><i></i></div><div class="job"><b class="n"></b><span class="t"></span><div class="goal"></div></div><div class="clock">1:30</div><div class="bill">DAMAGE <b>$0</b></div><div class="glitch"></div><div class="arrow"><b>➜</b><span></span></div><div class="claw"></div><div class="claw"></div><div class="ticker"></div><div class="crew">${seatsInOrder.map(c => `<div class="slot" style="--mine:${ctx.color(c.seat)}"><i class="lamp"></i><b>${c.name}</b><span>${esc(c.seat.name)}</span><em>AUTOPILOT</em></div>`).join('')}</div><div class="card"></div>`);
    const el = { n: hud.querySelector('.job .n'), t: hud.querySelector('.job .t'), goal: hud.querySelector('.job .goal'), clock: hud.querySelector('.clock'), bill: hud.querySelector('.bill b'), bill0: hud.querySelector('.bill'), glitch: hud.querySelector('.glitch'), arrow: hud.querySelector('.arrow'), claws: [...hud.querySelectorAll('.claw')], tick: hud.querySelector('.ticker'), card: hud.querySelector('.card'), slots: [...hud.querySelectorAll('.crew .slot')] };
    let tickT = 0; const alert = (k, txt) => { const a = ALERTS[k]; el.tick.textContent = txt || a[Math.floor(Math.random() * a.length)]; el.tick.classList.add('on'); tickT = 2.2; };
    const card = (html, cls = '') => { el.card.className = 'card on ' + cls; el.card.innerHTML = html; };
    const snd = (name, vol = 0.8, rate = 1) => ctx.sfx(ctx.hasSound(name) ? name : 'thud', vol, rate * (0.92 + Math.random() * 0.16));
    if (rich) for (const [nm, f] of [['r-step', 'kenney-impact/impactMetal_heavy_001.ogg'], ['r-stomp', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['r-crunch', 'kenney-scifi/explosionCrunch_002.ogg'], ['r-grab', 'kenney-impact/impactMetal_light_002.ogg'], ['r-laser', 'kenney-scifi/forceField_000.ogg'], ['r-servo', 'kenney-scifi/computerNoise_001.ogg'], ['r-win', 'kenney-jingles/jingles_SAX07.ogg'], ['r-fail', 'kenney-jingles/jingles_SAX10.ogg'], ['r-plop', 'kenney-impact/impactSoft_medium_001.ogg']]) ctx.sound(nm, f);

    // ================= loose things: sandwich bits (Rapier), the dog, the bus, the cars =================
    let ph = null; const items = [];
    const ITEMS = [
      { name: 'BREAD', bread: 1, box: [1.6, 0.32, 1.6], make: () => Gp(P(G_.box(1.6, 0.32, 1.6), 0xf3d9a4, [0, 0, 0]), P(G_.box(1.66, 0.26, 1.66), 0xc58a3e, [0, 0, 0]), P(G_.box(1.5, 0.34, 1.5), 0xf6e2b8, [0, 0, 0])) },
      { name: 'BREAD', bread: 1, box: [1.6, 0.32, 1.6], make: () => Gp(P(G_.box(1.6, 0.32, 1.6), 0xf3d9a4, [0, 0, 0]), P(G_.box(1.66, 0.26, 1.66), 0xc58a3e, [0, 0, 0]), P(G_.box(1.5, 0.34, 1.5), 0xf6e2b8, [0, 0, 0])) },
      { name: 'HAM', cyl: [0.8, 0.16], make: () => Gp(P(G_.cyl(0.8, 0.8, 0.16, 18), 0xf29aa6, [0, 0, 0]), P(G_.cyl(0.7, 0.7, 0.17, 18), 0xf7b6be, [0, 0, 0])) },
      { name: 'CHEESE', box: [1.5, 0.14, 1.5], make: () => Gp(P(G_.box(1.5, 0.14, 1.5), 0xffd23a, [0, 0, 0]), P(G_.cyl(0.12, 0.12, 0.15, 8), 0xe8b020, [0.3, 0, 0.2]), P(G_.cyl(0.09, 0.09, 0.15, 8), 0xe8b020, [-0.35, 0, -0.3])) },
      { name: 'LETTUCE', cyl: [0.85, 0.18], make: () => Gp(P(G_.cyl(0.85, 0.75, 0.18, 9), 0x7ed957, [0, 0, 0]), P(G_.cyl(0.55, 0.5, 0.19, 7), 0xb5f27a, [0.1, 0, 0])) },
      { name: 'TOMATO', cyl: [0.6, 0.22], make: () => Gp(P(G_.cyl(0.6, 0.6, 0.22, 16), 0xe8382d, [0, 0, 0]), P(G_.cyl(0.42, 0.42, 0.23, 12), 0xff7a5a, [0, 0, 0])) },
      { name: 'A SHOE', junk: 1, box: [1.2, 0.55, 0.55], make: () => Gp(P(G_.box(1.2, 0.3, 0.55), 0xf4f4f4, [0, -0.12, 0]), P(G_.box(0.6, 0.5, 0.5), 0x3aa8ff, [-0.28, 0.02, 0]), P(G_.box(0.5, 0.2, 0.5), 0x3aa8ff, [0.3, 0.02, 0])) },
      { name: 'A DUCK', junk: 1, ball: 0.45, make: () => Gp(P(G_.sph(0.45), 0xffd23a, [0, 0, 0], { s: [1.15, 0.9, 1] }), P(G_.sph(0.28), 0xffd23a, [0.3, 0.38, 0]), P(G_.cone(0.1, 0.25, 6), 0xff8a1f, [0.6, 0.36, 0], { r: [0, 0, -PI / 2] })) },
      { name: 'A CONE', junk: 1, box: [0.8, 1.1, 0.8], make: () => Gp(P(G_.cone(0.38, 1.0, 12), 0xff6a1f, [0, 0.05, 0]), P(G_.cyl(0.26, 0.3, 0.14, 12), 0xf4f4f4, [0, 0.05, 0]), P(G_.box(0.8, 0.1, 0.8), 0xff6a1f, [0, -0.5, 0])) },
    ];
    const SPOTS = [[-6, -7], [6, -8], [-7, -1], [7, 0], [-4, 2.5], [4.5, 3], [-9, -4], [9.5, -4], [0, -10.5]];
    const hh = d => d.box ? d.box[1] / 2 : d.cyl ? d.cyl[1] / 2 : d.ball;
    const rad = d => d.box ? Math.max(d.box[0], d.box[2]) / 2 : d.cyl ? d.cyl[0] : d.ball;
    createPhysics({ gravity: -22 }).then(p => {
      if (dead) return; ph = p; const RA = ph.RAPIER;
      ph.staticBox({ size: [240, 1, 240], pos: [0, -0.5, 0] });
      ph.staticBox({ size: [4.2, 1.4, 2.6], pos: [0, 0.7, -4] }); ph.staticBox({ size: [2.6, 0.1, 2.6], pos: [0, 1.46, -4], friction: 1.2 });
      for (const [sx, sz, x, z] of [[2.9, 0.12, 0, -5.4], [2.9, 0.12, 0, -2.6], [0.12, 2.9, -1.4, -4], [0.12, 2.9, 1.4, -4]]) ph.staticBox({ size: [sx, 0.25, sz], pos: [x, 1.62, z] }); // the plate's lip (it keeps a stack on)
      ITEMS.forEach((d, i) => {
        const g = bake(d.make(), [], { shadows: true }); g.children.forEach(m => { m.castShadow = true; }); scene.add(g);
        const body = ph.world.createRigidBody(RA.RigidBodyDesc.dynamic().setTranslation(SPOTS[i][0], 1, SPOTS[i][1]).setLinearDamping(0.25).setAngularDamping(0.8).setCcdEnabled(true));
        const cd = d.box ? RA.ColliderDesc.cuboid(d.box[0] / 2, d.box[1] / 2, d.box[2] / 2) : d.cyl ? RA.ColliderDesc.cylinder(d.cyl[1] / 2, d.cyl[0]) : RA.ColliderDesc.ball(d.ball);
        const col = ph.world.createCollider(cd.setMass(1).setFriction(1.0).setRestitution(0.05), body); ph.link(body, g);
        items.push({ d, g, body, col, i, by: null, last: -1, on: false, home: SPOTS[i] });
      });
      for (const l of LEGS) { l.body = ph.world.createRigidBody(RA.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.3, 0)); ph.world.createCollider(RA.ColliderDesc.cuboid(0.55, 0.3, 0.9), l.body); }
    }).catch(e => console.warn('robot physics', e));

    // the dog: a big golden goof
    const dog = { x: 60, z: -3, y: 0, vy: 0, face: 0, st: 'wander', t: 0, tx: 60, tz: -3, sp: 0, pet: 0, by: null, petting: 0, yelp: 0 };
    {
      const body = Gp(P(G_.cap(0.55, 1.1), 0xe8b04a, [0, 1.0, 0], { r: [PI / 2, 0, 0] }), P(G_.sph(0.5), 0xe8b04a, [0, 1.55, 0.95]), P(G_.box(0.4, 0.3, 0.45), 0xf3d29a, [0, 1.42, 1.35]), P(G_.sph(0.1), 0x1a1a1a, [0, 1.55, 1.58]),
        P(G_.sph(0.13), 0xffffff, [-0.2, 1.72, 1.3]), P(G_.sph(0.13), 0xffffff, [0.2, 1.72, 1.3]), P(G_.sph(0.07), 0x111111, [-0.2, 1.72, 1.42]), P(G_.sph(0.07), 0x111111, [0.2, 1.72, 1.42]),
        P(G_.box(0.18, 0.55, 0.32), 0xb87a2a, [-0.48, 1.45, 0.85], { r: [0, 0, 0.3] }), P(G_.box(0.18, 0.55, 0.32), 0xb87a2a, [0.48, 1.45, 0.85], { r: [0, 0, -0.3] }), P(G_.box(0.3, 0.12, 0.25), 0xff6fa0, [0, 1.25, 1.42]),
        P(G_.cyl(0.38, 0.38, 0.12, 14), 0xff3b30, [0, 1.25, 0.62], { r: [PI / 2.6, 0, 0] }), ...[[-0.3, 0.55], [0.3, 0.55], [-0.3, -0.55], [0.3, -0.55]].map(([x, z]) => P(G_.cyl(0.13, 0.15, 0.6, 7), 0xe8b04a, [x, 0.3, z])));
      const tail = Gp(P(G_.cyl(0.08, 0.12, 0.8, 7), 0xe8b04a, [0, 0.4, 0])); tail.position.set(0, 1.1, -0.85); tail.rotation.x = -0.7; body.add(tail);
      dog.g = bake(body, [tail], { shadows: true }); dog.tail = tail; dog.g.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(dog.g);
      const heart = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(heartTex()), transparent: true, depthWrite: false }))); heart.scale.set(0.9, 0.9, 1); heart.visible = false; scene.add(heart); dog.heart = heart;
    }
    // the bus, and toy cars (on the road and parked around town)
    const bus = { x: -80, z: NEAR, v: 8, st: 'drive', t: 0, held: 0, slow: 0, stun: 0, brake: 0, laps: 0 };
    bus.g = bake(Gp(P(G_.box(BUS_L, 2.3, 2.6), 0xff8a1f, [0, 1.55, 0]), P(G_.box(BUS_L + 0.04, 0.6, 2.64), 0xf4f4f4, [0, 1.0, 0]), P(G_.box(BUS_L - 1.4, 0.7, 2.66), 0x2a3a52, [-0.3, 2.1, 0]), P(G_.box(0.1, 1.0, 2.2), 0x2a3a52, [BUS_L / 2 + 0.01, 2.05, 0]),
      P(G_.box(1.6, 0.4, 0.1), 0x111111, [BUS_L / 2 - 1.2, 2.55, 1.33]), P(G_.box(0.9, 1.6, 0.06), 0x3a4a62, [BUS_L / 2 - 1.2, 1.3, 1.31]), P(G_.box(BUS_L - 0.4, 0.15, 2.3), 0xffd23a, [0, 2.75, 0]),
      ...[[-2.3, 1.3], [2.3, 1.3], [-2.3, -1.3], [2.3, -1.3]].map(([x, z]) => P(G_.cyl(0.5, 0.5, 0.4, 12), 0x1a1a1a, [x, 0.5, z], { r: [PI / 2, 0, 0] }))), [], { shadows: true });
    bus.g.children.forEach(m => { m.castShadow = true; }); scene.add(bus.g);
    const CAR_COL = [0x3aa8ff, 0xff4a3d, 0x57d26b, 0xb07cff, 0xffd23a, 0xf4f4f4];
    const cars = [];
    const makeCar = (col) => { const g = bake(Gp(P(G_.box(2.2, 0.6, 1.1), col, [0, 0.5, 0]), P(G_.box(1.2, 0.5, 1.0), col, [-0.1, 1.0, 0]), P(G_.box(1.0, 0.36, 1.04), 0x2a3a52, [-0.1, 1.02, 0]), ...[[-0.7, 0.55], [0.7, 0.55], [-0.7, -0.55], [0.7, -0.55]].map(([x, z]) => P(G_.cyl(0.25, 0.25, 0.2, 10), 0x1a1a1a, [x, 0.25, z], { r: [PI / 2, 0, 0] }))), [], { shadows: true }); g.children.forEach(m => { m.castShadow = true; }); scene.add(g); return g; };
    for (const [x, z, ry, lane] of [[-8, 11, 0.2, 0], [10, -13, -0.4, 0], [-14, 1, 1.4, 0], [55, 11, 0, 0], [6, -46, 0.1, 0], [50, -60, 0, FAR], [10, -60, 0, FAR], [-30, -60, 0, FAR]]) {
      const c = { g: makeCar(CAR_COL[cars.length % CAR_COL.length]), x, z: lane || z, ry: lane ? PI : ry, lane, v: lane ? 7 + cars.length % 3 : 0, crushed: 0, y: 0, vy: 0, by: null, fly: false }; cars.push(c);
    }
    // eye beams and scorch marks
    const beamMat = keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    const beams = [-1, 1].map(() => { const m = new THREE.Mesh(keep(G_.cyl(0.07, 0.07, 1, 6)), beamMat); m.visible = false; scene.add(m); return m; });
    const scorchMat = keep(new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.7, depthWrite: false }));
    const scorch = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(keep(new THREE.CircleGeometry(0.6, 12)), scorchMat); m.rotation.x = -PI / 2; m.visible = false; scene.add(m); return m; }); let scorchI = 0, laserT = 0, laserCd = 0, lasers = 0; const hit = new THREE.Vector3();

    // ================= the jobs =================
    let job = -1, phase = 'load', pt = 0, left = JOBT, T = 0, played = 0; const done = [false, false, false], rep = { damage: 0, cars: 0, hydrants: 0, people: 0, honks: 0, glitches: 0, pigeons: 0, fetches: 0, lasers: 0 };
    const G = { scene, camera, done: false, results: [], headline: '', R, HANDS, LEGS, C, items, dog, bus, cars, roles, get phase() { return phase; }, get lasers() { return lasers; }, get job() { return job; }, get left() { return left; }, get ready() { return !!ph && items.length > 0; }, get laserT() { return laserT; }, jobs: done, rep };
    const onPlate = it => { if (it.by) return false; const t = it.body.translation(), v = it.body.linvel(), there = Math.hypot(t.x, t.z + 4) < 1.5 && t.y > 1.4 && t.y < 6; return there && (it.on || Math.hypot(v.x, v.y, v.z) < 1.5); }; // once it has settled, a wobble does not knock it off
    const goal = () => {
      const J = JOBS[job]?.id;
      if (J === 'sandwich') { const on = items.filter(it => it.on), br = on.filter(it => it.d.bread).length, fill = on.length - br; return { br, fill, on, ok: br >= 2 && fill >= 3 }; }
      if (J === 'dog') return { ok: dog.pet >= 100 };
      if (J === 'bus') return { ok: bus.held >= 0.8 };
      return { ok: false };
    };
    function place(j) {
      const J = JOBS[j]; R.x = J.start[0]; R.z = J.start[1]; R.h = J.start[2]; R.w = 0; R.b = 0.15; R.hy = 0; R.hp = -0.55; R.sp = 0;
      for (const h of HANDS) { release(h, false); h.u = h.s * 1.4; h.v = 2.6; const [x, z] = handXZ(h); h.x = x; h.z = z; h.y = 2.6; h.du = h.dv = h.drop = 0; h.grabbed = false; }
      for (const l of LEGS) { const [rx, rz] = rt(R.h); l.x = R.x + rx * l.s * 0.9; l.z = R.z + rz * l.s * 0.9; l.lift = 0; }
      if (J.id === 'dog') { Object.assign(dog, { x: 60, z: -3, y: 0, vy: 0, st: 'wander', t: 1, pet: 0, by: null, joy: 0, over: 0 }); Object.assign(ball, { x: 64, y: 0.38, z: 4, vx: 0, vy: 0, vz: 0, by: null, thrown: false }); }
      pig.st = 'off'; pig.next = 14 + Math.random() * 6; if (pig.it) pigDrop(); endGlitch(); glitchT = 14 + Math.random() * 8; placePeds();
      if (J.id === 'bus') Object.assign(bus, { x: -48, v: 8, st: 'drive', t: 0, held: 0, slow: 0, stun: 0, stopped: false });
    }
    function brief(j) {
      const booted = phase === 'boot';
      hud.classList.remove('res'); job = j; phase = 'brief'; pt = ctx.test ? 1 : j ? 6 : 3.5; left = JOBT; place(j); const J = JOBS[j];
      card(`<small>JOB ${j + 1} OF 3</small><h2>${J.name}</h2>${j || ctx.test ? `<p>${J.say}</p>` : ''}<i class="cd"></i>`, 'brief'); cdN = 9; el.n.textContent = `JOB ${j + 1}/3`; el.t.textContent = J.name; snd('r-servo', 0.6);
      for (const c of C) ctx.status(c.seat, { msg: `${c.name}: ${J.name}` });
      // every part is new before the first job (the parts stay the same after that, and the card on the TV has the next job)
      if (!j && booted) ctx.brief({ title: J.name, text: J.say, each: s => { const c = C.find(o => o.seat === s), r = c.role; return { title: `YOU ARE THE ${c.name}`, body: `Stick: ${STICK[r.s]}\n${VERB[r.b]}: ${BTN[r.b]}\n\nTalk to each other. You are one robot.` }; } });
    }
    const bootT = ctx.test ? 0.6 : 5.5;
    function boot() {
      job = 0; place(0); phase = 'boot'; pt = bootT; el.n.textContent = 'BOOTING'; el.t.textContent = 'BIG DUMB ROBOT';
      const lines = seatsInOrder.map(c => `<li><span>${c.name}</span><i></i><b style="color:${ctx.color(c.seat)}">${esc(c.seat.name)}</b></li>`).join('');
      card(`<small>BDR-OS v0.1 · COLD START</small><ul>${lines}</ul><p class="os">BRAIN: <b>NOT FOUND</b> · USING ${n} HUMAN${n === 1 ? '' : 'S'} INSTEAD</p>`, 'boot');
      snd('r-servo', 0.8, 0.7); ctx.tone({ type: 'sine', f0: 110, f1: 440, dur: 1.4, vol: 0.06 });
      for (const c of C) ctx.status(c.seat, { msg: `You are the ${c.name}` });
    }
    function finishJob(ok) {
      done[job] = ok; phase = 'result'; pt = ctx.test ? 1.2 : 3.2; for (const h of HANDS) release(h, false);
      card(ok ? `<h2>${JOBS[job].win}!</h2><p>Job ${job + 1} done.</p>` : `<h2>JOB FAILED</h2><p>${ctx.drinksOn ? 'Everybody drinks.' : 'Everybody loses.'}</p>`, ok ? 'win done' : 'fail done'); hud.classList.add('res'); tickT = 0;
      snd(ok ? 'r-win' : 'r-fail', 0.7); if (ok) { confetti(); const J = JOBS[job].id; if (J === 'sandwich') { pickTo = Math.max(1.5, ...items.filter(it => it.on).map(it => it.g.position.y + hh(it.d))) - 0.7; pick.position.set(0, 14, -4); pick.rotation.y = R.h + R.w; pick.visible = true; } if (J === 'dog') { dog.st = 'watch'; dog.t = 9; dog.joy = 3; } if (J === 'bus') { bus.stun = 4; ctx.tone({ type: 'square', f0: 392, f1: 392, dur: 0.18, vol: 0.05 }); } } if (!ok) ctx.tone({ type: 'sawtooth', f0: 220, f1: 70, dur: 0.6, vol: 0.08 });
      for (const c of C) { ctx.vibrate(c.seat, ok ? 80 : 300); mood(c, ok ? 'cheer' : 'sulk', 3); } endGlitch();
    }
    G.skip = (ok = true) => { if (phase === 'job' || phase === 'brief') finishJob(ok); }; // tests

    // ================= controls: every part's stick and button, from a phone or the autopilot =================
    const covers = (p, q) => p === q || (p === 'legs' && (q === 'lleg' || q === 'rleg')) || (p === 'arms' && (q === 'larm' || q === 'rarm'));
    const stickOf = q => C.find(c => awake(c) && covers(c.role.s, q));
    const has = (c, q) => covers(c.role.s, q) || covers(c.role.b, q) || covers(q, c.role.s) || covers(q, c.role.b);
    const awake = c => !c.seat.bot && c.seat.on !== false; // a phone that dropped out: the autopilot runs its part until it is back
    const credit = (q, pts, stat) => { const w = C.filter(c => has(c, q)); for (const c of w) { c.score += pts / w.length; if (stat) c.stat[stat] = (c.stat[stat] || 0) + 1; } }; // (two legs share what the legs did)
    // how well a pilot did for their own part: what got done against that part's usual, and how much of the time they were at it
    const rating = c => { if (!c.seat.bot && !c.used) return -1; const par = c.role.s === c.role.b ? PAR[c.role.s] : PAR[c.role.s] + PAR[c.role.b]; return Math.min(1.6, c.score / par) * 0.65 + Math.min(1, c.act / Math.max(5, played * 0.3)) * 0.35; };
    const buzz = (q, ms) => { for (const c of C) if (awake(c) && covers(c.role.b, q)) ctx.vibrate(c.seat, ms); };
    const lampOn = q => { for (const c of C) if (has(c, q)) c.lamp = 0.35; };
    function screens() {
      for (const c of C) {
        const holding = (c.role.b === 'larm' && HANDS[0].hold) || (c.role.b === 'rarm' && HANDS[1].hold) || (c.role.b === 'arms' && (HANDS[0].hold || HANDS[1].hold));
        const key = c.name + (holding ? 1 : 0); if (c._scr === key) continue; c._scr = key;
        ctx.screen(c.seat, { kind: 'stick', hint: HINT[c.role.s], buttons: [{ label: holding ? 'LET GO' : VERB[c.role.b], sub: c.role.s === c.role.b ? SUB[c.role.b] : `${LABEL[c.role.b]}: ${SUB[c.role.b]}` }] });
      }
    }
    let honkCd = 0, autoHonk = 0;
    function autopilot(dt) { // what a sensible part would do right now (for empty parts and bots)
      const A = { vl: 0, vr: 0, hand: [{ x: 0, y: 0, p: false }, { x: 0, y: 0, p: false }], head: { x: 0, y: 0 }, waist: { x: R.w * 2, y: 0 }, horn: { y: 0, p: false }, stomp: false, laser: false, dance: false };
      if (phase !== 'job') return A;
      const J = JOBS[job].id; let fx = R.x, fz = R.z - 3, want = 3.3; const tgt = [null, null], rel = [false, false], grab = [false, false];
      if (J === 'sandwich' && items.length) {
        const need = items.filter(it => { const t = it.body.translation(); return !it.by && !it.d.junk && Math.hypot(t.x, t.z + 4) > 1.7; }), taken = new Set();
        const gap = h => { let m = 99; for (const it of need) { const t = it.body.translation(), [u, v] = toPlane(t.x, t.z); m = Math.min(m, Math.hypot(u - h.u, v - h.v)); } return m; };
        [...HANDS].sort((p, q) => gap(p) - gap(q)).forEach(h => { // (the nearer claw chooses first, or the left one did all the work)
          const i = h.i; if (h.hold) { tgt[i] = [0 + h.s * 0.25, -4]; const [hx, hz] = handXZ(h); rel[i] = Math.hypot(hx - tgt[i][0], hz - tgt[i][1]) < 0.5; return; }
          let best = null, bd = 99; for (const it of need) { if (taken.has(it)) continue; const t = it.body.translation(), [u, v] = toPlane(t.x, t.z); if (v < VMIN - 0.3 || v > VMAX + 0.3 || Math.abs(u) > UMAX || u * h.s < -1.2) continue; const d = Math.hypot(u - h.u, v - h.v); if (d < bd) { bd = d; best = it; } }
          if (best) { taken.add(best); const t = best.body.translation(); tgt[i] = [t.x, t.z]; grab[i] = bd < 0.35; }
        });
        const holding = HANDS.find(h => h.hold);
        if (holding) { fx = 0; fz = -4; want = 3.6; }
        else { let best = null, bd = 99; for (const it of need) { const t = it.body.translation(), d = Math.hypot(t.x - R.x, t.z - R.z); if (d < bd) { bd = d; best = it; } } if (best) { const t = best.body.translation(); fx = t.x; fz = t.z; } }
      } else if (J === 'dog') {
        fx = dog.x; fz = dog.z; want = 3.2; HANDS.forEach((h, i) => { const [rx, rz] = rt(R.h + R.w); const k = Math.sin(T * 4 + i) * 0.6; tgt[i] = [dog.x + rx * (k + h.s * 0.3), dog.z + rz * (k + h.s * 0.3)]; if (h.hold) rel[i] = true; });
        if (Math.hypot(dog.x - R.x, dog.z - R.z) > 8 && honkCd <= 0) A.horn.p = true;
      } else if (J === 'bus') {
        fx = STOP_X - 1; fz = ROAD; want = 5.2; if (bus.st !== 'gone' && Math.abs(bus.x - R.x) < 16) { fx = clamp(R.x, bus.x - 2, bus.x + 2); fz = bus.z; want = 3.3; }
        if (bus.st !== 'gone') HANDS.forEach((h, i) => { const tx = clamp(handXZ(h)[0], bus.x - BUS_L / 2 + 0.8, bus.x + BUS_L / 2 - 0.8), [u, v] = toPlane(tx, bus.z); if (v < VMAX + 0.5 && Math.abs(u) < UMAX + 0.5) { tgt[i] = [tx, bus.z]; const [hx, hz] = handXZ(h); grab[i] = !h.hold && Math.hypot(hx - tx, hz - bus.z) < 0.9; } });
        if (bus.st === 'drive' && bus.x < STOP_X - 6 && bus.x > STOP_X - 30 && honkCd <= 0) A.horn.p = true;
      }
      // legs: face the focus and stand `want` away from it
      const [lx, ld] = local(fx, fz), ang = Math.atan2(lx, ld), d = Math.hypot(lx, ld), turn = clamp(ang * 2.2, -1, 1), fwd = clamp((d - want) * 0.7, -1, 1) * (Math.abs(ang) < 0.5 ? 1 : 0.15);
      A.vl = clamp(fwd + turn * 0.6, -1, 1); A.vr = clamp(fwd - turn * 0.6, -1, 1);
      // arms: slide toward the target, grab or let go when there
      HANDS.forEach((h, i) => {
        const t = tgt[i]; let tu = h.s * 1.4, tv = 2.6; if (t) { [tu, tv] = toPlane(t[0], t[1]); }
        A.hand[i].x = clamp((tu - h.u) * 2.6, -1, 1); A.hand[i].y = clamp((tv - h.v) * 2.6, -1, 1); A.hand[i].p = (grab[i] && !h.hold && h.drop <= 0) || (rel[i] && !!h.hold);
        if (tv > VMAX && t) A.waist.y = -1;
      });
      // head: look between the claws (or at the focus)
      const mx = lerp((HANDS[0].x + HANDS[1].x) / 2, fx, 0.4), mz = lerp((HANDS[0].z + HANDS[1].z) / 2, fz, 0.4), my = (HANDS[0].y + HANDS[1].y) / 2 - 0.3;
      const [la, lb] = (() => { const a = R.h + R.w, [ffx, ffz] = fw(a), [rrx, rrz] = rt(a), dx = mx - eye.x, dz = mz - eye.z; return [dx * rrx + dz * rrz, dx * ffx + dz * ffz]; })();
      const yaw = clamp(Math.atan2(-la, Math.max(0.8, lb)), -0.8, 0.8); let pit = Math.atan2(my - eye.y, Math.hypot(la, lb)) + R.b * 0.9;
      pit = Math.max(pit - 0.08, -1.05 + R.b * 0.4); // (the crew's heads cover the bottom of the picture)
      A.head.x = clamp(-(yaw - R.hy) * 2.5, -1, 1); A.head.y = clamp((pit - R.hp) * 2.5, -1, 1);
      return A;
    }
    function inputs(dt) {
      const A = autopilot(dt), I = { ...A, hand: A.hand.map(h => ({ ...h })), head: { ...A.head }, waist: { ...A.waist }, horn: { ...A.horn } };
      for (const c of C) {
        if (!awake(c)) { if (c.seat.bot) c.act += dt * 0.25; if (c.seat.bot && (c.role.s === 'head' || c.role.b === 'head') && JOBS[job]?.id === 'bus' && bus.x > R.x - 10 && bus.x < R.x + 10 && Math.random() < dt * 0.5) I.laser = true; continue; }
        const raw = ctx.ctl(c.seat), k = warp(c, raw), mv = Math.hypot(k.x, k.y) > 0.15, pr = k.pressed(0); if (phase === 'job') { const m = Math.hypot(raw.x, raw.y) > 0.15, p = raw.pressed(0); if (m) c.act += dt; if (p) c.act += 0.4; if (m || p) c.used++; } // (their own thumb, not what a glitch did with it)
        if (pr || mv) c.lamp = Math.max(c.lamp, pr ? 0.35 : 0.06);
        c.ch.st.steer = k.x; c.ch.st.move = pr ? 'cheer' : 'drive';
        const s = c.role.s, b = c.role.b;
        if (s === 'legs') { I.vl = clamp(k.y + k.x * 0.65, -1, 1); I.vr = clamp(k.y - k.x * 0.65, -1, 1); }
        else if (s === 'lleg') I.vl = clamp(k.y + k.x * 0.35, -1, 1); else if (s === 'rleg') I.vr = clamp(k.y - k.x * 0.35, -1, 1);
        else if (s === 'larm' || s === 'arms') { I.hand[0].x = k.x; I.hand[0].y = k.y; if (s === 'arms') { I.hand[1].x = k.x; I.hand[1].y = k.y; } }
        else if (s === 'rarm') { I.hand[1].x = k.x; I.hand[1].y = k.y; }
        else if (s === 'head') { I.head.x = k.x; I.head.y = k.y; } else if (s === 'waist') { I.waist.x = k.x; I.waist.y = k.y; } else if (s === 'horn') I.horn.y = k.y;
        if (b === 'larm' || b === 'rarm' || b === 'arms') { for (const i of b === 'arms' ? [0, 1] : [b === 'larm' ? 0 : 1]) I.hand[i].p = false; if (pr) { if (b === 'arms') { const any = HANDS.some(h => h.hold); I.hand[0].p = !!HANDS[0].hold === any; I.hand[1].p = !!HANDS[1].hold === any; } else I.hand[b === 'larm' ? 0 : 1].p = true; } }
        else if (b === 'horn') I.horn.p = pr; else if (b === 'head') I.laser = pr; else if (b === 'waist') I.dance = pr; else if (b === 'legs' || b === 'lleg' || b === 'rleg') I.stomp = pr;
      }
      // a leg nobody plays when the other is played: it copies the played one, so one leg alone still walks
      if (n === 7) { const lh = stickOf('lleg'), rh = stickOf('rleg'); if (lh && !rh) I.vr = I.vl; if (rh && !lh) I.vl = I.vr; }
      return I;
    }

    // ================= what the parts do =================
    function surface(x, z, skip) { // the height of whatever is under (x, z)
      let y = 0; if (Math.abs(x) < 2.1 && Math.abs(z + 4) < 1.3) y = Math.hypot(x, z + 4) < 1.35 ? 1.52 : 1.41;
      for (const it of items) { if (it === skip || it.by) continue; const t = it.body.translation(); if (Math.hypot(t.x - x, t.z - z) < rad(it.d) * 0.9) y = Math.max(y, t.y + hh(it.d)); }
      if (dog.by == null && Math.hypot(dog.x - x, dog.z - z) < 1.1) y = Math.max(y, dog.y + 1.5);
      if (bus.st !== 'gone' && Math.abs(x - bus.x) < BUS_L / 2 && Math.abs(z - bus.z) < 1.3) y = Math.max(y, 2.8);
      for (const c of cars) if (c !== skip && !c.by && Math.hypot(c.x - x, c.z - z) < 1.1) y = Math.max(y, c.y + (c.crushed ? 0.5 : 1.25));
      return y;
    }
    function grabAt(h) { // the claw has come down: take the nearest thing under it
      let best = null, bd = 1; const look = (d, r, w) => { if (d < r && d / r < bd) { bd = d / r; best = w; } };
      for (const it of items) { if (it.by) continue; const t = it.body.translation(); if (t.y < h.y + 0.5) look(Math.hypot(t.x - h.x, t.z - h.z), Math.max(1.3, rad(it.d) * 0.8), { k: 'item', it }); }
      if (dog.by == null) look(Math.hypot(dog.x - h.x, dog.z - h.z), 1.25, { k: 'dog' });
      for (const c of cars) if (!c.by) look(Math.hypot(c.x - h.x, c.z - h.z), 1.2, { k: 'car', c });
      if (!ball.by) look(Math.hypot(ball.x - h.x, ball.z - h.z), 1.1, { k: 'ball' });
      if ((pig.st === 'in' || pig.st === 'carry') && Math.abs(pig.y - h.y) < 3 && Math.hypot(pig.x - h.x, pig.z - h.z) < 1.6) best = { k: 'pig' };
      if (bus.st !== 'gone' && Math.abs(h.x - bus.x) < BUS_L / 2 + 0.6 && Math.abs(h.z - bus.z) < 1.9) best = { k: 'bus' };
      return best;
    }
    function take(h, w) {
      if (w.k === 'pig') { pigDrop(); credit(h.i ? 'rarm' : 'larm', 4, 'pigeons'); alert('x', 'Pigeon SNATCHED'); snd('r-grab', 0.6); return; }
      h.hold = w; buzz(h.i ? 'rarm' : 'larm', 45); snd('r-grab', 0.6); lampOn(h.i ? 'rarm' : 'larm');
      if (w.k === 'item') { const it = w.it; it.by = h; it.last = h.i; it.on = false; it.body.setBodyType(ph.RAPIER.RigidBodyType.KinematicPositionBased, true); it.col.setSensor(true); credit(h.i ? 'rarm' : 'larm', it.d.junk ? 0.5 : 2, 'grabs'); if (it.d.junk && Math.random() < 0.6) alert('x', `Grabbed: ${it.d.name.toLowerCase()}. Bold choice.`); }
      else if (w.k === 'dog') { dog.by = h; dog.st = 'held'; dog.pet = Math.max(0, dog.pet - 12); alert('slap'); ctx.tone({ type: 'square', f0: 900, f1: 1400, dur: 0.18, vol: 0.06 }); }
      else if (w.k === 'car') { w.c.by = h; w.c.v = 0; w.c.lane = 0; alert('x', 'Free car!'); }
      else if (w.k === 'bus') { credit(h.i ? 'rarm' : 'larm', 6, 'bus'); alert('x', 'HOLD THE BUS'); }
      else if (w.k === 'ball') { ball.by = h; ball.thrown = false; alert('x', 'Ball! Now THROW it (let go while moving)'); }
    }
    function release(h, toss = true) {
      const w = h.hold; if (!w) return; h.hold = null; h.relT = toss ? 0.45 : 0;
      if (w.k === 'item') { const it = w.it; it.by = null; it.body.setBodyType(ph.RAPIER.RigidBodyType.Dynamic, true); it.col.setSensor(false); const k = toss ? 0.5 : 0; it.body.setLinvel({ x: clamp(h.vx * k, -5, 5), y: 0, z: clamp(h.vz * k, -5, 5) }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
      else if (w.k === 'dog') { dog.by = null; dog.vy = 0; dog.st = 'drop'; }
      else if (w.k === 'ball') { const [fx, fz] = fw(R.h + R.w); ball.by = null; ball.vx = clamp(h.vx * 1.1, -10, 10) + fx * 6; ball.vz = clamp(h.vz * 1.1, -10, 10) + fz * 6; ball.vy = 5; ball.thrown = true; ball.last = h.i; alert('x', 'FETCH!'); }
      else if (w.k === 'car') { const c = w.c; c.by = null; c.fly = true; c.vy = 1; c.vx = clamp(h.vx, -10, 10); c.vz = clamp(h.vz, -10, 10); }
      if (toss) ctx.tone({ type: 'sine', f0: 600, f1: 300, dur: 0.12, vol: 0.05 });
    }
    function stomp() {
      R.shake = 0.6; snd('r-stomp', 0.8); for (const q of ['lleg', 'rleg']) buzz(q, 45); wave(R.x, 0.12, R.z, { r: 7, life: 0.5, color: 0xfff3c4 }); lampOn('legs'); let any = false; for (const l of LEGS) puff(l.x, 0.1, l.z, 22, DUST, 6, 2.2, 1, 4);
      for (const it of items) { if (it.by) continue; const t = it.body.translation(); if (Math.hypot(t.x - R.x, t.z - R.z) < 7) it.body.applyImpulse({ x: (Math.random() - 0.5) * 2, y: 6.5, z: (Math.random() - 0.5) * 2 }, true); }
      if (JOBS[job]?.id === 'dog' && Math.hypot(dog.x - R.x, dog.z - R.z) < 10 && dog.by == null) { scare(2.6); any = true; }
      if (JOBS[job]?.id === 'bus' && bus.st === 'drive' && Math.abs(bus.x - R.x) < 14) { bus.slow = 1.4; credit('legs', 1); }
      for (const c of cars) if (!c.by && !c.crushed && Math.hypot(c.x - R.x, c.z - R.z) < 5) crush(c);
      for (const hy of hyds) if (!hy.gone && Math.hypot(hy.x - R.x, hy.z - R.z) < 4.5) breakHyd(hy);
      scarePeople(R.x, R.z, 16); if ((pig.st === 'in' || pig.st === 'carry') && Math.hypot(pig.x - R.x, pig.z - R.z) < 14) { pigDrop(); credit('legs', 2, 'pigeons'); }
      if (!any) credit('legs', 0.3);
    }
    function scare(t) { if (dog.st === 'held') return; if (ball.by === 'dog') { ball.by = null; ball.thrown = false; ball.vx = ball.vz = 0; } dog.st = 'flee'; dog.t = t; dog.pet = Math.max(0, dog.pet - 8); dog.yelp = 0.6; ctx.tone({ type: 'square', f0: 1200, f1: 700, dur: 0.15, vol: 0.05 }); }
    function honk(pitch) {
      { const [fx, fz] = fw(R.h + R.w), col = ctx.color((C.find(c => has(c, 'horn')) || C[0]).seat); for (let i = 0; i < 3; i++) wave(eye.x + fx * 3.2, eye.y - 1.5, eye.z + fz * 3.2, { r: 2.6, life: 0.6, wait: i * 0.11, dx: fx * 13, dz: fz * 13, ry: R.h + R.w, color: col }); }
      honkCd = 0.9; lampOn('horn'); rep.honks++; scarePeople(R.x, R.z, 14); if (pig.st === 'in' || pig.st === 'carry') { if (Math.hypot(pig.x - R.x, pig.z - R.z) < 20) { pigDrop(); credit('horn', 3, 'pigeons'); } } const f = 330 * Math.pow(2, pitch * 0.8);
      ctx.tone({ type: 'square', f0: f, f1: f * 0.98, dur: 0.45, vol: 0.09 }); ctx.tone({ type: 'sawtooth', f0: f * 1.26, f1: f * 1.24, dur: 0.45, vol: 0.05 }); alert('honk'); let good = false;
      if (JOBS[job]?.id === 'dog' && dog.by == null && dog.st !== 'flee') { dog.st = 'come'; dog.t = 4; good = true; }
      if (JOBS[job]?.id === 'bus' && bus.st === 'drive' && bus.x < STOP_X + 4 && bus.x > R.x - 40) { bus.slow = 2.2; good = true; alert('x', 'The driver heard you. Slowing down.'); }
      credit('horn', good ? 3 : 0.3, good ? 'good honks' : 'honks');
    }
    function dance() { if (R.dance > 0) return; R.dance = 1.8; lampOn('waist'); snd('r-servo', 0.7); ctx.tone({ type: 'triangle', f0: 523, f1: 784, dur: 0.25, vol: 0.06 }); let good = false; if (JOBS[job]?.id === 'dog' && dog.by == null && Math.hypot(dog.x - R.x, dog.z - R.z) < 16) { dog.st = 'watch'; dog.t = 3.5; good = true; } if (JOBS[job]?.id === 'bus' && bus.st === 'drive') bus.slow = Math.max(bus.slow, 1); credit('waist', good ? 3 : 0.5, 'moves'); }
    function laser() {
      if (laserCd > 0) return; laserCd = 1.1; laserT = 0.3; lasers++; rep.lasers++; lampOn('head'); snd('r-laser', 0.6); ctx.tone({ type: 'sawtooth', f0: 1600, f1: 200, dur: 0.3, vol: 0.05 });
      camera.getWorldDirection(v3); const o = eye.clone(), dir = v3.clone(); let tmin = dir.y < -0.01 ? -o.y / dir.y : 60, what = 'ground';
      const sphere = (cx, cy, cz, r) => { const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz, b = ox * dir.x + oy * dir.y + oz * dir.z, c = ox * ox + oy * oy + oz * oz - r * r, d = b * b - c; if (d < 0) return -1; const t = -b - Math.sqrt(d); return t > 0 ? t : -1; };
      for (const it of items) { if (it.by) continue; const p = it.body.translation(), t = sphere(p.x, p.y, p.z, rad(it.d) + 0.2); if (t > 0 && t < tmin) { tmin = t; what = it; } }
      { const t = sphere(dog.x, dog.y + 1.1, dog.z, 1.1); if (t > 0 && t < tmin) { tmin = t; what = 'dog'; } }
      if (bus.st !== 'gone') for (const dx of [-2.6, 0, 2.6]) { const t = sphere(bus.x + dx, 1.5, bus.z, 1.6); if (t > 0 && t < tmin) { tmin = t; what = 'bus'; } }
      for (const c of cars) { const t = sphere(c.x, c.y + 0.6, c.z, 1.1); if (t > 0 && t < tmin) { tmin = t; what = c; } }
      if (pig.st !== 'off') { const t = sphere(pig.x, pig.y, pig.z, 1.1); if (t > 0 && t < tmin) { tmin = t; what = 'pig'; } }
      for (const hy of hyds) { if (hy.gone) continue; const t = sphere(hy.x, 0.5, hy.z, 0.6); if (t > 0 && t < tmin) { tmin = t; what = hy; } }
      hit.copy(o).addScaledVector(dir, Math.min(tmin, 60));
      puff(hit.x, Math.max(0.1, hit.y), hit.z, 16, EMBER, 3, 3, 0.6, 5);
      if (what === 'pig') { pigDrop(); credit('head', 3, 'pigeons'); alert('x', 'PIGEON ZAPPED'); }
      else if (what && what.broke !== undefined) breakHyd(what);
      else if (what === 'dog') { scare(2.5); alert('x', 'Do NOT laser the dog'); }
      else if (what === 'bus') { if (bus.st === 'drive') { bus.stun = 1.6; credit('head', 3, 'zaps'); alert('x', 'Tyres zapped! The bus stops.'); } }
      else if (what && what.body) { what.body.applyImpulse({ x: dir.x * 4, y: 5, z: dir.z * 4 }, true); if (!what.toast && !what.d.junk) { what.toast = true; const c = what.g.children[0].geometry.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.5, c.getY(i) * 0.32, c.getZ(i) * 0.2); c.needsUpdate = true; credit('head', 2, 'toasted'); alert('x', what.d.bread ? 'TOASTED!' : `${what.d.name}, WELL DONE`); } else credit('head', 0.3); }
      else if (what && what.g) crush(what);
      else if (what === 'ground' && hit.y < 0.2) { const s = scorch[scorchI++ % scorch.length]; s.position.set(hit.x, 0.03 + scorchI * 0.001, hit.z); s.visible = true; credit('head', 0.1); }
    }
    function crush(c) { if (c.crushed) return; c.crushed = c.lane ? 6 : 1e9; c.v = 0; snd('r-crunch', 0.7); R.shake = Math.max(R.shake, 0.25); alert('crush'); puff(c.x, 0.6, c.z, 18, DUST, 4, 3, 0.9, 5); credit('legs', 0.5, 'cars'); bill('car'); rep.cars++; } // (a parked car stays flat; one on the road is towed off and another comes along)
    function bill(k) { rep.damage += COST[k]; el.bill0.classList.remove('bump'); void el.bill0.offsetWidth; el.bill0.classList.add('bump'); }

    // ================= town life: little people, hydrants, a pigeon, a tennis ball =================
    const PEDS = 26, dummy = new THREE.Object3D(), SHIRTS = [0xff6a2b, 0x3aa8ff, 0x57d26b, 0xffd23a, 0xb07cff, 0xff6fb5, 0xf4f4f4, 0x2fb8a8];
    const people = parts => keep(mergeGeos(parts.map(([g, c, x, y, z = 0]) => { g.translate(x, y, z); const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; })));
    const pedGeo = people([[new THREE.CapsuleGeometry(0.2, 0.26, 3, 9), 0xffffff, 0, 0.66], [new THREE.CapsuleGeometry(0.07, 0.3, 2, 6).rotateZ(0.35), 0xffffff, 0.25, 0.66], [new THREE.CapsuleGeometry(0.07, 0.3, 2, 6).rotateZ(-0.35), 0xffffff, -0.25, 0.66]]);
    const headGeo = people([[new THREE.SphereGeometry(0.2, 11, 8), 0xffffff, 0, 1.1], [new THREE.SphereGeometry(0.215, 11, 5, 0, PI * 2, 0, PI * 0.45), 0x5a3a26, 0, 1.12, -0.02], [new THREE.CylinderGeometry(0.075, 0.075, 0.4, 7), 0x3a4a62, 0.1, 0.22], [new THREE.CylinderGeometry(0.075, 0.075, 0.4, 7), 0x3a4a62, -0.1, 0.22], [new THREE.SphereGeometry(0.1, 7, 5).scale(1, 0.6, 1.5), 0x22262c, 0.1, 0.05, 0.05], [new THREE.SphereGeometry(0.1, 7, 5).scale(1, 0.6, 1.5), 0x22262c, -0.1, 0.05, 0.05]]);
    const pedMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })), pedMesh = new THREE.InstancedMesh(pedGeo, pedMat, PEDS), headMesh = new THREE.InstancedMesh(headGeo, pedMat, PEDS); headMesh.instanceMatrix = pedMesh.instanceMatrix; pedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(pedMesh, headMesh);
    pedMesh.frustumCulled = headMesh.frustumCulled = false; pedMesh.castShadow = true; // (three works out where a crowd is once, on its first frame: in the yard and at the bus stop nobody was drawn)
    const TONES = [0xffe0c4, 0xe8b48a, 0xb87a50, 0x7a4a30].map(c => new THREE.Color(c));
    const peds = Array.from({ length: PEDS }, (_, i) => { pedMesh.setColorAt(i, new THREE.Color(SHIRTS[i % SHIRTS.length])); headMesh.setColorAt(i, TONES[(i * 3) % 4]); return { x: 0, z: 0, face: 0, st: 'walk', t: 0, tx: 0, tz: 0, sp: 1.2, ph: Math.random() * 9, fall: 0 }; });
    const blocked = (x, z, pad = 0.3) => BLOCK.some(b => Math.abs(x - b.x) < b.hx + pad && Math.abs(z - b.z) < b.hz + pad);
    const lane = z => JOBS[job]?.id === 'bus' && Math.abs(z - ROAD) < 4.6;
    function spot(A) { for (let k = 0; k < 30; k++) { const x = lerp(A[0] + 1, A[1] - 1, Math.random()), z = lerp(A[2] + 1, A[3] - 1, Math.random()); if (!blocked(x, z) && !lane(z) && Math.hypot(x - R.x, z - R.z) > 5) return [x, z]; } return [A[0] + 2, A[3] - 2]; }
    function placePeds() {
      const A = JOBS[job].area, J = JOBS[job].id;
      peds.forEach((p, i) => {
        if (J === 'dog' && i > 12) { p.st = 'gone'; return; } // the yard is private
        const [x, z] = J === 'bus' && i < 4 ? [STOP_X - 2.5 + i * 1.1, ROAD + 6.2] : spot(A); Object.assign(p, { x, z, st: J === 'bus' && i < 4 ? 'wait' : 'walk', t: Math.random() * 3, tx: x, tz: z, fall: 0 });
      });
    }
    function scarePeople(x, z, r) { for (const p of peds) if ((p.st === 'walk' || p.st === 'wait') && Math.hypot(p.x - x, p.z - z) < r) { p.st = 'flee'; p.t = 2 + Math.random(); } }
    function stepPeds(dt) {
      const A = JOBS[job]?.area; if (!A) return;
      peds.forEach((p, i) => {
        p.t -= dt; let sp = 0, tx = p.tx, tz = p.tz;
        if (p.st === 'gone') { dummy.scale.setScalar(0); }
        else {
          const near = Math.hypot(p.x - R.x, p.z - R.z);
          if (p.st === 'down') { if (p.t <= 0) { p.st = 'flee'; p.t = 2.5; } }
          else if (p.st === 'board') { tx = bus.x + BUS_L / 2 - 1.2; tz = bus.z + 1.6; sp = 2.6; if (Math.hypot(tx - p.x, tz - p.z) < 0.5) p.st = 'gone'; if (bus.st !== 'stop') p.st = 'walk'; }
          else {
            if ((p.st === 'walk' || p.st === 'wait') && near < 6.5 && Math.abs(R.sp) > 0.3) { p.st = 'flee'; p.t = 2.2; if (Math.random() < 0.3) ctx.tone({ type: 'sine', f0: 1200 + Math.random() * 500, f1: 1700, dur: 0.18, vol: 0.025 }); }
            if (p.st === 'flee') { const m = near || 1; tx = p.x + (p.x - R.x) / m * 3; tz = p.z + (p.z - R.z) / m * 3; sp = 3.6; if (p.t <= 0) { p.st = 'walk'; p.t = 0; } }
            else if (p.st === 'wait') { sp = 0; if (bus.st === 'stop' && Math.abs(bus.x - STOP_X) < 3) p.st = 'board'; }
            else { if (p.t <= 0 || Math.hypot(p.tx - p.x, p.tz - p.z) < 0.4) { [p.tx, p.tz] = spot(A); p.t = 3 + Math.random() * 4; } tx = p.tx; tz = p.tz; sp = 1.1; }
            // a boot coming down next to you: you dive flat
            for (const l of LEGS) if (l.lift < 0.05 && l.landT > 0 && Math.hypot(p.x - l.x, p.z - l.z) < 1.3) { p.st = 'down'; p.t = 2.2; p.fall = 1; rep.people++; bill('person'); alert('x', ['Somebody call a lawyer', 'He is FINE', 'Watch your feet!'][rep.people % 3]); credit('legs', 0.3); }
          }
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
          if (sp > 0 && d > 0.05) { p.face = Math.atan2(dx, dz); const nx = p.x + dx / d * sp * dt, nz = p.z + dz / d * sp * dt; if (!blocked(nx, nz, 0.1) && !(lane(nz) && p.st !== 'board')) { p.x = nx; p.z = nz; } else { p.tx = p.x - dx; p.tz = p.z - dz; } }
          p.x = clamp(p.x, A[0], A[1]); p.z = clamp(p.z, A[2], A[3]); p.ph += dt * (sp > 2 ? 18 : 9) * (sp > 0 ? 1 : 0);
          p.fall = p.st === 'down' ? Math.min(1, p.fall + dt * 8) : Math.max(0, p.fall - dt * 3);
          dummy.position.set(p.x, Math.abs(Math.sin(p.ph)) * (sp > 2 ? 0.18 : 0.06), p.z); dummy.rotation.set(-p.fall * PI / 2 + (p.st === 'flee' ? 0.25 : 0), p.face, 0); dummy.scale.setScalar(0.9);
        }
        dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix);
      });
      pedMesh.instanceMatrix.needsUpdate = true;
    }

    // hydrants: boots, stomps, lasers and thrown cars break them, and they gush
    const HYD = [[-9.5, 8.5], [9.5, -1.5], [5, 9.2], [-10.5, -8], [48.5, 14], [75, -6], [-12, ROAD + 5.4], [20, ROAD + 5.4], [-2, -44], [14, -43]];
    const hydGeo = (() => { const parts = [[new THREE.CylinderGeometry(0.22, 0.26, 0.7, 9), 0xe8382d, 0.35], [new THREE.SphereGeometry(0.22, 9, 6), 0xe8382d, 0.72], [new THREE.CylinderGeometry(0.09, 0.09, 0.62, 6).rotateZ(PI / 2), 0xffd23a, 0.45]]; return keep(mergeGeos(parts.map(([g, c, y]) => { g.translate(0, y, 0); const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }))); })();
    const hydMesh = new THREE.InstancedMesh(hydGeo, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })), HYD.length); hydMesh.castShadow = true; scene.add(hydMesh);
    const hyds = HYD.map(([x, z], i) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1.2); dummy.updateMatrix(); hydMesh.setMatrixAt(i, dummy.matrix); return { x, z, i, broke: 0, gone: false }; });
    const SPRAY = 160, sprayPos = new Float32Array(SPRAY * 3), sprayV = new Float32Array(SPRAY * 3), sprayGeo = keep(new THREE.BufferGeometry()); sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    const spray = new THREE.Points(sprayGeo, keep(new THREE.PointsMaterial({ color: 0xbfe8ff, size: 0.28, transparent: true, opacity: 0.85, depthWrite: false }))); spray.frustumCulled = false; scene.add(spray); let sprayI = 0;
    for (let i = 0; i < SPRAY; i++) sprayPos[i * 3 + 1] = -50;
    function breakHyd(hy) { if (hy.gone) return; hy.gone = true; hy.broke = 9; dummy.position.set(hy.x, 0, hy.z); dummy.scale.setScalar(0.0001); dummy.updateMatrix(); hydMesh.setMatrixAt(hy.i, dummy.matrix); hydMesh.instanceMatrix.needsUpdate = true; bill('hydrant'); rep.hydrants++; snd('r-crunch', 0.5, 1.4); ctx.noise({ dur: 1.2, vol: 0.12, f: 2400 }); alert('x', ['Free car wash!', 'Hydrant: deceased', 'Water bill: yours'][rep.hydrants % 3]); credit('legs', 0.3); }
    function stepSpray(dt) {
      for (const hy of hyds) { if (hy.broke <= 0) continue; hy.broke -= dt; for (let k = 0; k < 4; k++) { const i = sprayI++ % SPRAY; sprayPos[i * 3] = hy.x; sprayPos[i * 3 + 1] = 0.5; sprayPos[i * 3 + 2] = hy.z; sprayV[i * 3] = (Math.random() - 0.5) * 2; sprayV[i * 3 + 1] = 8 + Math.random() * 4; sprayV[i * 3 + 2] = (Math.random() - 0.5) * 2; } }
      for (let i = 0; i < SPRAY; i++) { if (sprayPos[i * 3 + 1] < -10) continue; sprayV[i * 3 + 1] -= 22 * dt; sprayPos[i * 3] += sprayV[i * 3] * dt; sprayPos[i * 3 + 1] += sprayV[i * 3 + 1] * dt; sprayPos[i * 3 + 2] += sprayV[i * 3 + 2] * dt; if (sprayPos[i * 3 + 1] < 0) sprayPos[i * 3 + 1] = -50; }
      sprayGeo.attributes.position.needsUpdate = true;
    }

    // the pigeon: swoops in at the sandwich job and flies off with a bit. Laser it, honk at it or grab it.
    const pig = { st: 'off', x: 0, y: 12, z: 0, it: null, t: 0, next: 18 };
    {
      const wing = s => { const w = Gp(P(G_.box(0.9, 0.06, 0.45), 0x8c95a3, [s * 0.45, 0, 0])); w.position.set(s * 0.25, 0.15, 0); return w; };
      const wl = wing(-1), wr = wing(1), g = Gp(P(G_.sph(0.4), 0x9aa3ad, [0, 0, 0], { s: [0.9, 0.85, 1.4] }), P(G_.sph(0.24), 0x6b7c9a, [0, 0.3, 0.45]), P(G_.cone(0.07, 0.22, 6), 0xffb020, [0, 0.27, 0.72], { r: [PI / 2, 0, 0] }), P(G_.sph(0.06), 0xff8a1f, [-0.13, 0.38, 0.58]), P(G_.sph(0.06), 0xff8a1f, [0.13, 0.38, 0.58]), P(G_.box(0.3, 0.06, 0.4), 0x6b7480, [0, 0.02, -0.65]), P(G_.box(0.15, 0.12, 0.08), 0x4fbf8a, [0, 0.18, 0.32]));
      g.add(wl, wr); pig.g = bake(g, [wl, wr], { shadows: true }); pig.wings = [wl, wr]; pig.g.scale.setScalar(1.5); pig.g.visible = false; scene.add(pig.g);
    }
    function pigDrop() { if (pig.it) { const it = pig.it; it.by = null; it.body.setBodyType(ph.RAPIER.RigidBodyType.Dynamic, true); it.col.setSensor(false); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); pig.it = null; alert('x', 'The pigeon dropped it!'); rep.pigeons++; } if (pig.st !== 'off') { pig.st = 'flee'; pig.t = 3; ctx.tone({ type: 'square', f0: 700, f1: 1100, dur: 0.12, vol: 0.04 }); } }
    function stepPigeon(dt) {
      const on = JOBS[job]?.id === 'sandwich' && phase === 'job' && ctx.opt('pigeon', ctx.test ? 0 : 1) > 0; pig.t -= dt;
      if (pig.st === 'off') { pig.g.visible = false; if (on && (pig.next -= dt) <= 0) { const free = items.filter(it => !it.by && !it.d.junk); if (free.length) { const plated = free.filter(it => it.on); const from = plated.length && Math.random() < 0.65 ? plated : free; pig.it0 = from[Math.floor(Math.random() * from.length)]; const [fx, fz] = fw(R.h); pig.x = R.x + fx * 22 + (Math.random() - 0.5) * 16; pig.z = R.z + fz * 22; pig.y = 12; pig.st = 'in'; alert('x', 'INCOMING PIGEON'); ctx.tone({ type: 'triangle', f0: 500, f1: 900, dur: 0.3, vol: 0.05 }); } pig.next = 22 + Math.random() * 10; } return; }
      pig.g.visible = true; let tx = pig.x, ty = pig.y, tz = pig.z, sp = 7;
      if (!on && pig.st !== 'flee') pigDrop();
      if (pig.st === 'in') { const it = pig.it0; if (!it || it.by) { pig.st = 'flee'; pig.t = 3; } else { const t = it.body.translation(); tx = t.x; tz = t.z; ty = t.y + hh(it.d) + 0.5; if (Math.hypot(tx - pig.x, tz - pig.z) < 0.6 && Math.abs(ty - pig.y) < 0.5) { pig.it = it; it.by = pig; it.on = false; it.body.setBodyType(ph.RAPIER.RigidBodyType.KinematicPositionBased, true); it.col.setSensor(true); pig.st = 'carry'; pig.t = 9; alert('x', `A PIGEON TOOK THE ${it.d.name}!`); } } }
      else if (pig.st === 'carry') { const m = Math.hypot(pig.x - R.x, pig.z - R.z) || 1; tx = pig.x + (pig.x - R.x) / m * 3; tz = pig.z + (pig.z - R.z) / m * 3; ty = Math.min(10, pig.y + 1); sp = 2.4; if (pig.t <= 0) { const it = pig.it; pig.it = null; it.by = null; it.body.setBodyType(ph.RAPIER.RigidBodyType.Dynamic, true); it.col.setSensor(false); it.body.setTranslation({ x: it.home[0], y: 2, z: it.home[1] }, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); pig.st = 'off'; alert('x', 'Gone. It dropped it back where it found it.'); } }
      else if (pig.st === 'flee') { ty = 16; tx = pig.x + 1; tz = pig.z - 3; sp = 8; if (pig.t <= 0) pig.st = 'off'; }
      const dx = tx - pig.x, dy = ty - pig.y, dz = tz - pig.z, d = Math.hypot(dx, dy, dz);
      if (d > 0.05) { const k = Math.min(1, sp * dt / d); pig.x += dx * k; pig.y += dy * k; pig.z += dz * k; pig.g.rotation.y = Math.atan2(dx, dz); }
      pig.g.position.set(pig.x, pig.y, pig.z); const flap = Math.sin(T * (pig.st === 'carry' ? 26 : 18)) * 0.7; pig.wings[0].rotation.z = flap; pig.wings[1].rotation.z = -flap;
      if (pig.it) pig.it.body.setNextKinematicTranslation({ x: pig.x, y: pig.y - 0.55 - hh(pig.it.d), z: pig.z });
    }

    // the tennis ball in the yard: throw it and he brings it back
    const ball = { x: 64, y: 0.35, z: 4, vx: 0, vy: 0, vz: 0, by: null, thrown: false, last: -1 };
    ball.g = new THREE.Mesh(keep(G_.sph(0.38, 12, 9)), keep(new THREE.MeshStandardMaterial({ color: 0xd8f24a, roughness: 0.8 }))); ball.g.castShadow = true; scene.add(ball.g);
    function stepBall(dt) {
      if (ball.by && ball.by.claw) { ball.x = ball.by.x; ball.y = ball.by.y - 0.7; ball.z = ball.by.z; }
      else if (ball.by === 'dog') { ball.x = dog.x + Math.sin(dog.face) * 1.35; ball.y = dog.y + 1.25; ball.z = dog.z + Math.cos(dog.face) * 1.35; }
      else { const yard = JOBS[1].area; ball.vy -= 22 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt; if (ball.y < 0.38) { ball.y = 0.38; if (ball.vy < -2) { ball.vy *= -0.5; } else ball.vy = 0; ball.vx *= 0.9; ball.vz *= 0.9; } if (ball.x < yard[0] + 0.8 || ball.x > yard[1] - 0.8) { ball.vx *= -0.6; ball.x = clamp(ball.x, yard[0] + 0.8, yard[1] - 0.8); } if (ball.z < yard[2] + 0.8 || ball.z > yard[3] - 0.8) { ball.vz *= -0.6; ball.z = clamp(ball.z, yard[2] + 0.8, yard[3] - 0.8); } }
      ball.g.position.set(ball.x, ball.y, ball.z); ball.g.rotation.x += (Math.abs(ball.vx) + Math.abs(ball.vz)) * dt;
    }

    // glitches: now and then one pilot's part goes haywire for a few seconds
    let glitch = null, glitchT = 18;
    function startGlitch(force, kind) {
      const who = C.filter(c => !c.seat.bot); if (!force && !who.length) return; const c = force || who[Math.floor(Math.random() * who.length)], g = GLITCHES.find(x => x.k === kind) || GLITCHES[Math.floor(Math.random() * GLITCHES.length)];
      glitch = { c, k: g.k, t: 6 }; rep.glitches++; el.glitch.innerHTML = `<b>⚠ MALFUNCTION</b>${c.name} ${g.say}`; el.glitch.classList.add('on'); el.slots[seatsInOrder.indexOf(c)].classList.add('bad');
      ctx.status(c.seat, { msg: `GLITCH! ${g.you}` }); ctx.vibrate(c.seat, 400); snd('r-servo', 0.8, 0.6); ctx.tone({ type: 'sawtooth', f0: 180, f1: 90, dur: 0.5, vol: 0.06 }); R.shake = Math.max(R.shake, 0.3);
    }
    function endGlitch() { if (!glitch) return; el.slots[seatsInOrder.indexOf(glitch.c)].classList.remove('bad'); el.glitch.classList.remove('on'); ctx.status(glitch.c.seat, { msg: 'Working again' }); glitch = null; }
    function warp(c, k) { // a glitched pilot's controls
      if (!glitch || glitch.c !== c) return k; const g = glitch.k, w = Math.sin(T * 9) * 0.9;
      if (g === 'REVERSED') return { x: -k.x, y: -k.y, pressed: k.pressed };
      if (g === 'JAMMED') return { x: k.x, y: k.y, pressed: () => false };
      if (g === 'WOBBLY') return { x: clamp(k.x + w, -1, 1), y: clamp(k.y + Math.cos(T * 7) * 0.8, -1, 1), pressed: i => k.pressed(i) || Math.random() < 0.01 };
      return { x: k.x * 0.3, y: k.y * 0.3, pressed: k.pressed };
    }
    const mood = (c, m, t) => { c.mood = m; c.moodT = t; };

    // ================= polish: sky, clouds, dust and confetti, where each claw will land =================
    const sky = (() => { const g = keep(new THREE.SphereGeometry(112, 24, 14)), n = g.attributes.position.count, a = new Float32Array(n * 3), top = new THREE.Color(0x3f97ea), hor = new THREE.Color(0xc4e9ff), c = new THREE.Color();
      for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) / 112; c.copy(hor).lerp(top, clamp(y * 1.6, 0, 1)); c.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))); m.renderOrder = -1; scene.add(m); return m; })();
    const clouds = (() => { const g = Gp(); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + 0.4, r = 58 + (i % 3) * 8, y = 24 + (i % 2) * 6; for (let k = 0; k < 4; k++) g.add(P(G_.sph(2.6 + (k % 2) * 1.4, 10, 7), 0xffffff, [Math.cos(a) * r + (k - 1.5) * 3.2, y + (k % 2) * 1.3, Math.sin(a) * r])); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, r = 88 + (i % 3) * 3, w = 15 + (i * 7 % 5) * 3; g.add(P(G_.sph(1, 14, 7), [0x8fcf9a, 0x9bd6b4, 0x84c4a4][i % 3], [Math.cos(a) * r, -3, Math.sin(a) * r], { s: [w, 9 + (i * 5 % 4) * 2.2, w] })); }
      const b = bake(g, [], { shadows: false }); const own = keep(SKIN.clone()); own.fog = false; // (a copy: SKIN is every game's, and without its fog the rest of the night has none)
      b.traverse(o => { if (o.isMesh) { o.material = own; o.castShadow = o.receiveShadow = false; } }); scene.add(b); return b; })();
    const FX_N = 240, fxPos = new Float32Array(FX_N * 3).fill(-99), fxCol = new Float32Array(FX_N * 3), fxV = new Float32Array(FX_N * 3), fxLife = new Float32Array(FX_N), fxG = new Float32Array(FX_N); let fxI = 0;
    const fxGeo = keep(new THREE.BufferGeometry()); fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3).setUsage(THREE.DynamicDrawUsage)); fxGeo.setAttribute('color', new THREE.BufferAttribute(fxCol, 3).setUsage(THREE.DynamicDrawUsage));
    const fxPts = new THREE.Points(fxGeo, keep(new THREE.PointsMaterial({ size: 0.42, vertexColors: true, map: keep(dotTex()), transparent: true, depthWrite: false, alphaTest: 0.1 }))); fxPts.frustumCulled = false; scene.add(fxPts);
    const DUST = [0xd8c8a4, 0xc2b08a, 0xe8dcc0].map(c => new THREE.Color(c)), EMBER = [0xff4a3d, 0xffb020, 0xfff3c4, 0x4a4038].map(c => new THREE.Color(c)), PARTY = [0xffc93c, 0xff4f8b, 0x57d26b, 0x3dbbff, 0xffffff, 0xff6a2b].map(c => new THREE.Color(c));
    function puff(x, y, z, n, cols, spd, up, life, grav = 4) {
      for (let k = 0; k < n; k++) { const i = fxI++ % FX_N, a = Math.random() * PI * 2, r = spd * (0.4 + Math.random() * 0.6);
        fxPos[i * 3] = x + Math.cos(a) * 0.3; fxPos[i * 3 + 1] = y + Math.random() * 0.2; fxPos[i * 3 + 2] = z + Math.sin(a) * 0.3;
        fxV[i * 3] = Math.cos(a) * r; fxV[i * 3 + 1] = up * (0.5 + Math.random()); fxV[i * 3 + 2] = Math.sin(a) * r; fxLife[i] = life * (0.6 + Math.random() * 0.7); fxG[i] = grav; cols[Math.floor(Math.random() * cols.length)].toArray(fxCol, i * 3); }
      fxGeo.attributes.color.needsUpdate = true; fxLive = 2;
    }
    let fxLive = 0;
    function stepFx(dt) {
      if (fxLive <= 0) return; let any = false; const drag = Math.max(0, 1 - dt * 1.8);
      for (let i = 0; i < FX_N; i++) { if (fxLife[i] <= 0) continue; any = true; if ((fxLife[i] -= dt) <= 0) { fxPos[i * 3 + 1] = -99; continue; }
        fxV[i * 3 + 1] -= fxG[i] * dt; fxV[i * 3] *= drag; fxV[i * 3 + 2] *= drag; fxPos[i * 3] += fxV[i * 3] * dt; fxPos[i * 3 + 1] = Math.max(0.05, fxPos[i * 3 + 1] + fxV[i * 3 + 1] * dt); fxPos[i * 3 + 2] += fxV[i * 3 + 2] * dt; }
      fxGeo.attributes.position.needsUpdate = true; if (!any) fxLive--;
    }
    function confetti() { const [fx, fz] = fw(R.h + R.w); puff(eye.x + fx * 4, eye.y - 0.6, eye.z + fz * 4, 130, PARTY, 5, 6, 2.6, 6); }
    // where each claw comes down: a ring on the ground in its pilot's colour, big and bright when there is something to grab
    const marks = HANDS.map(h => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.5, 0.78, 28)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }))); m.rotation.x = -PI / 2; m.renderOrder = 2; scene.add(m); return m; });
    function stepMarks() {
      HANDS.forEach((h, i) => { const m = marks[i]; m.visible = phase === 'job' && !(h.hold && h.hold.k === 'bus'); if (!m.visible) { h.ring.material.emissive.setScalar(0); return; } m.material.color.copy(h.ring.material.color);
        const can = !h.hold && h.drop <= 0 && !!grabAt(h), plate = h.hold && h.hold.k === 'item' && Math.hypot(h.x, h.z + 4) < 1.3;
        h.ring.material.emissive.copy(h.ring.material.color).multiplyScalar(can || plate ? 0.45 + Math.sin(T * 10) * 0.25 : 0.12);
        m.position.set(h.x, (h.under ?? 0) + 0.04, h.z); m.scale.setScalar(can || plate ? 1.15 + Math.sin(T * 10) * 0.12 : 0.8); m.material.opacity = can || plate ? 0.9 : 0.35;
        if (plate) m.material.color.set(0x57d26b); });
    }
    // a bobbing pointer over everything the job still needs
    const PIN = 10, pinGeo = keep(new THREE.ConeGeometry(0.34, 0.62, 4).rotateX(PI)), pins = new THREE.InstancedMesh(pinGeo, keep(new THREE.MeshBasicMaterial({ color: 0xffc93c })), PIN); pins.frustumCulled = false; scene.add(pins);
    const needs = () => { const q = goal(); return items.filter(it => !it.by && !it.on && !it.d.junk && (it.d.bread ? q.br < 2 : q.fill < 3)); };
    let need = [];
    function stepPins() {
      const J = JOBS[job]?.id, live = phase === 'job' || phase === 'brief'; let k = 0; need = J === 'sandwich' && live ? needs() : [];
      const pin = (x, y, z, s = 1) => { if (k >= PIN) return; dummy.position.set(x, y + Math.sin(T * 5 + k) * 0.14, z); dummy.rotation.set(0, T * 2.4, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); pins.setMatrixAt(k++, dummy.matrix); };
      for (const it of need) { const t = it.g.position; pin(t.x, t.y + hh(it.d) + 0.85, t.z); }
      if (J === 'sandwich' && live && HANDS.some(h => h.hold && h.hold.k === 'item')) pin(0, 3.4, -4, 1.7);
      if (J === 'bus' && live && bus.st !== 'gone' && bus.held <= 0) pin(bus.x, 4.0, bus.z, 1.9);
      pins.count = k; pins.visible = k > 0; if (k) pins.instanceMatrix.needsUpdate = true;
    }
    // rings that run outward: a stomp along the ground, a honk down the street
    const waveGeo = keep(new THREE.RingGeometry(0.86, 1, 40)), waves = Array.from({ length: 7 }, () => { const m = new THREE.Mesh(waveGeo, keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))); m.visible = false; scene.add(m); return { m, t: 0, life: 1, wait: 0, r: 5, dx: 0, dz: 0 }; }); let waveI = 0;
    function wave(x, y, z, o) { const w = waves[waveI++ % waves.length]; Object.assign(w, { t: 0, life: 0.5, wait: 0, r: 5, dx: 0, dz: 0, ry: null }, o); w.m.position.set(x, y, z); w.m.rotation.set(w.ry == null ? -PI / 2 : 0, w.ry ?? 0, 0); w.m.material.color.set(o.color || 0xffffff); w.m.visible = false; w.on = true; }
    function stepWaves(dt) { for (const w of waves) { if (!w.on) continue; if ((w.wait -= dt) > 0) continue; w.t += dt; const k = w.t / w.life; if (k >= 1) { w.on = w.m.visible = false; continue; } w.m.visible = true; w.m.scale.setScalar(0.4 + w.r * (1 - (1 - k) * (1 - k))); w.m.material.opacity = 0.75 * (1 - k); w.m.position.x += w.dx * dt; w.m.position.z += w.dz * dt; } }
    // the cocktail stick that finishes a sandwich
    const pick = bake(Gp(P(G_.cyl(0.05, 0.05, 3.4, 8), 0xe2b56a, [0, 1.7, 0]), P(G_.sph(0.3, 14, 10), 0x8bbf3a, [0, 3.2, 0]), P(G_.sph(0.12, 8, 6), 0xe8382d, [0, 3.47, 0]), P(G_.box(1.0, 0.55, 0.04), 0xffc93c, [0.52, 2.55, 0]), P(G_.box(0.5, 0.12, 0.05), 0x12171f, [0.52, 2.55, 0])), [], { shadows: true }); pick.scale.setScalar(0.8); pick.visible = false; scene.add(pick); let pickTo = 0;
    function stepWin(dt) { // the job is done (or not): the head turns to look at what the fuss is about, or hangs
      if (pick.visible && pick.position.y > pickTo) { pick.position.y = Math.max(pickTo, pick.position.y - 26 * dt); if (pick.position.y <= pickTo) { snd('r-plop', 0.9, 0.8); R.shake = 0.35; puff(0, pickTo + 1, -4, 40, PARTY, 4, 5, 1.2, 6); } }
      if (phase !== 'result') return; const e = Math.min(1, dt * 4), J = JOBS[job].id;
      if (!done[job]) { R.hp = lerp(R.hp, -0.85, e); R.b = lerp(R.b, 0.4, e); R.hy = lerp(R.hy, Math.sin(T * 3.4) * 0.22, e); return; }
      for (const h of HANDS) { h.u = lerp(h.u, h.s * 3.1, e); h.v = lerp(h.v, 2.2, e); } // both arms up
      const [x, y, z] = J === 'sandwich' ? [0, 2.6, -4] : J === 'dog' ? [dog.x, 1.4, dog.z] : [bus.x, 2, bus.z]; let a = Math.atan2(-(x - eye.x), -(z - eye.z)) - R.h - R.w; a = Math.atan2(Math.sin(a), Math.cos(a)); { const t = (a - clamp(a, -0.6, 0.6)) * Math.min(1, dt * 3.5); R.h += t; a -= t; } // (past the neck's reach the whole robot turns)
      R.hy = lerp(R.hy, clamp(a, -1.15, 1.15), e); R.hp = lerp(R.hp, clamp(Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z)) + R.b * 0.9 - 0.06, -1.2, 0.35), e); R.b = lerp(R.b, 0.1, e);
    }
    let tickS = 99, cdN = 9;

    // ================= the frame =================
    const sh = new THREE.Vector3(), el3 = new THREE.Vector3(), hand3 = new THREE.Vector3(), hip3 = new THREE.Vector3(), knee3 = new THREE.Vector3(), foot3 = new THREE.Vector3(), pole = new THREE.Vector3(), ft = new THREE.Vector3();
    brief(0); phase = 'load';
    G.update = dt => {
      T += dt; if ((tickT -= dt) <= 0) el.tick.classList.remove('on');
      if (phase === 'load') { if (G.ready) boot(); else return; }
      if (phase === 'boot') { R.hp = lerp(-1.25, -0.55, clamp(1 - pt / bootT, 0, 1)); if ((pt -= dt) <= 0) brief(0); }
      if (phase === 'brief') { const cd = Math.ceil(pt); if (cd <= 3 && cd < cdN) { cdN = cd; const e = el.card.querySelector('.cd'); if (e) { e.textContent = cd; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); } ctx.tone({ type: 'square', f0: 660, f1: 660, dur: 0.09, vol: 0.05 }); } if ((pt -= dt) <= 0) { phase = 'job'; el.card.className = 'card'; ctx.banner('GO!', '', 0.8); ctx.sfx('ding'); } }
      else if (phase === 'job') { left -= dt; played += dt; if (goal().ok) finishJob(true); else if (left <= 0) finishJob(false); if (glitch && (glitch.t -= dt) <= 0) endGlitch(); if (!glitch && ctx.opt('glitch', ctx.test ? 0 : 1) > 0 && (glitchT -= dt) <= 0) { startGlitch(); glitchT = 16 + Math.random() * 10; } }
      else if (phase === 'result') { if ((pt -= dt) <= 0) { if (job < 2) brief(job + 1); else end(); } }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const live = phase === 'job' || phase === 'brief';
      honkCd -= dt; laserCd -= dt; R.dance = Math.max(0, R.dance - dt); R.shake = Math.max(0, R.shake - dt * 1.6);
      screens();
      const I = live ? inputs(dt) : null;

      // legs and walking
      if (I) {
        const fwd = (I.vl + I.vr) / 2, turn = (I.vl - I.vr) / 1.2, sp = fwd * WALK;
        R.sp = lerp(R.sp, sp, Math.min(1, dt * 8)); R.turn = lerp(R.turn, turn, Math.min(1, dt * 9)); R.h -= R.turn * TURN * dt;
        const [fx, fz] = fw(R.h), ox = R.x, oz = R.z; R.x += fx * R.sp * dt; R.z += fz * R.sp * dt;
        const A = JOBS[job].area; R.x = clamp(R.x, A[0], A[1]); R.z = clamp(R.z, A[2], A[3]);
        for (const b of BLOCK) { const dx = R.x - b.x, dz = R.z - b.z, ox2 = b.hx + R_BODY - Math.abs(dx), oz2 = b.hz + R_BODY - Math.abs(dz); if (ox2 > 0 && oz2 > 0) { if (ox2 < oz2) R.x += Math.sign(dx || 1) * ox2; else R.z += Math.sign(dz || 1) * oz2; } }
        // the bus is solid: you stop at its side
        if (JOBS[job].id === 'bus' && bus.st !== 'gone' && Math.abs(R.x - bus.x) < BUS_L / 2 + 0.9) { const s = Math.sign(oz - bus.z) || 1, d = 1.3 + 1.0; if (Math.abs(R.z - bus.z) < d) R.z = bus.z + s * d; }
        const moved = Math.hypot(R.x - ox, R.z - oz); R.walked += moved; if (n === 7 && moved > 0) { const l = Math.abs(I.vl), q = Math.abs(I.vr), m = Math.max(0.01, l + q); credit('lleg', moved * 0.12 * l / m); credit('rleg', moved * 0.12 * q / m); } else credit('legs', moved * 0.12);
        if (I.stomp) stomp(); if (I.horn.p && honkCd <= 0) honk(I.horn.y); if (I.dance) dance(); if (I.laser) laser();
        // waist and head
        R.w = clamp(R.w - I.waist.x * 1.1 * dt, -1.2, 1.2); R.b = lerp(R.b, clamp(0.15 + Math.max(0, -I.waist.y) * 0.7 - Math.max(0, I.waist.y) * 0.3, -0.15, 0.85), Math.min(1, dt * 4));
        R.hy = clamp(R.hy - I.head.x * 1.7 * dt, -1.15, 1.15); R.hp = clamp(R.hp + I.head.y * 1.3 * dt, -1.2, 0.35);
        if (stickOf('waist') && Math.hypot(I.waist.x, I.waist.y) > 0.2) credit('waist', dt * 0.25);
        if (stickOf('head') && Math.hypot(I.head.x, I.head.y) > 0.2) credit('head', dt * 0.25);
        // claws
        HANDS.forEach((h, i) => {
          const c = I.hand[i], e = Math.min(1, dt * 11); h.du = lerp(h.du || 0, c.x, e); h.dv = lerp(h.dv || 0, c.y, e); h.u = clamp(h.u + h.du * HAND_V * dt, -UMAX, UMAX); h.v = clamp(h.v + h.dv * HAND_V * dt, VMIN, VMAX);
          h.relT = (h.relT || 0) - dt; if (c.p && h.drop <= 0 && h.relT <= 0) { if (h.hold) release(h); else { h.drop = 0.34; snd('r-servo', 0.25, 1.4); } }
        });
        if (HANDS[0].u > HANDS[1].u - 0.9) { const m = (HANDS[0].u + HANDS[1].u) / 2; HANDS[0].u = m - 0.45; HANDS[1].u = m + 0.45; }
      } else { R.sp = lerp(R.sp, 0, Math.min(1, dt * 5)); R.turn = 0; }
      R.ph += Math.abs(R.sp) * dt * 1.25 + Math.abs(R.turn) * dt * 2.2;
      const swing = Math.sin(R.ph), moving = Math.abs(R.sp) > 0.15 || Math.abs(R.turn) > 0.15;
      R.bob = moving ? -Math.abs(Math.cos(R.ph)) * 0.18 : 0;
      if (R.dance > 0) { R.bob += Math.sin(T * 14) * 0.15; }
      // feet: each boot plants and swings, and stamps when it lands
      LEGS.forEach((l, k) => {
        const s = k ? -1 : 1, lift = moving ? Math.max(0, Math.sin(R.ph + (k ? PI : 0))) * 0.75 : Math.max(0, l.lift - dt * 4), [fx, fz] = fw(R.h), [rx, rz] = rt(R.h);
        const fo = moving ? Math.cos(R.ph + (k ? PI : 0)) * 0.9 * Math.sign(R.sp || 1) : 0, tx = R.x + rx * l.s * 0.9 + fx * fo, tz = R.z + rz * l.s * 0.9 + fz * fo;
        if (lift > 0.05 || !moving) { l.x = lerp(l.x, tx, Math.min(1, dt * 12)); l.z = lerp(l.z, tz, Math.min(1, dt * 12)); }
        l.landT = (l.landT || 0) - dt; if (l.lift > 0.15 && lift <= 0.05) { l.landT = 0.15; for (const hy of hyds) if (!hy.gone && Math.hypot(hy.x - l.x, hy.z - l.z) < 1.3) breakHyd(hy); snd('r-step', 0.35, 0.8 + k * 0.1); R.shake = Math.max(R.shake, 0.12); puff(l.x, 0.1, l.z, 7, DUST, 2.2, 1.2, 0.7, 3); for (const c of cars) if (!c.by && !c.crushed && Math.hypot(c.x - l.x, c.z - l.z) < 1.6) crush(c); }
        l.lift = lift;
        hip3.set(R.x + rx * l.s * 0.8, WAIST + R.bob - 0.2, R.z + rz * l.s * 0.8); foot3.set(l.x, 0.3 + lift, l.z);
        pole.set(fx, 0.2, fz); ik(hip3, ft.set(l.x, 0.6 + lift, l.z), 1.25, 1.25, pole, knee3);
        between(l.thigh, hip3, knee3); between(l.shin, knee3, ft); l.boot.position.copy(foot3); l.boot.rotation.set(lift * -0.35, R.h, 0);
        if (l.body) l.body.setNextKinematicTranslation({ x: l.x, y: 0.3 + lift, z: l.z });
      });
      // torso, hips, head (the camera)
      waistPos.set(R.x, WAIST + R.bob, R.z);
      rob.hips.position.set(R.x, WAIST + R.bob - 0.1, R.z); rob.hips.rotation.y = R.h;
      rob.torso.position.copy(waistPos); rob.torso.rotation.set(-R.b, R.h + R.w + (R.dance > 0 ? Math.sin(T * 10) * 0.25 : 0), R.dance > 0 ? Math.sin(T * 7) * 0.12 : 0);
      { const a = R.h + R.w, [fx, fz] = fw(a); eye.set(R.x + fx * (Math.sin(R.b) * EYE + 0.35), WAIST + R.bob + Math.cos(R.b) * EYE, R.z + fz * (Math.sin(R.b) * EYE + 0.35)); }
      const sk = R.shake * 0.25;
      camera.position.set(eye.x + (Math.random() - 0.5) * sk, eye.y + (Math.random() - 0.5) * sk, eye.z + (Math.random() - 0.5) * sk);
      camera.rotation.set(R.hp - R.b * 0.9 + (moving ? Math.sin(R.ph * 2) * 0.012 : 0), R.h + R.w + R.hy, (R.dance > 0 ? Math.sin(T * 7) * 0.12 : 0) + (moving ? Math.sin(R.ph) * 0.015 : 0));
      // the claws: float over whatever is under them, drop to grab
      HANDS.forEach((h, i) => {
        const [x, z] = handXZ(h); if (R.dance > 0) h.u += Math.sin(T * 12 + i * PI) * dt * 3;
        const skip = h.hold && h.hold.k === 'item' ? h.hold.it : h.hold && h.hold.k === 'car' ? h.hold.c : null, under = surface(x, z, skip); h.under = under;
        let ty = under + (h.hold ? (h.hold.k === 'item' ? hh(h.hold.it.d) * 2 + 0.75 : h.hold.k === 'dog' ? 2.3 : h.hold.k === 'car' ? 1.6 : 0.2) : 0.85);
        if (h.drop > 0) { const k = 1 - h.drop / 0.34; ty = k < 0.55 ? lerp(h.y, under + 0.25, k / 0.55) : ty; h.drop -= dt; if (k >= 0.5 && !h.grabbed) { h.grabbed = true; const w = grabAt(h); if (w) take(h, w); else { alert('miss'); buzz(i ? 'rarm' : 'larm', 15); ctx.tone({ type: 'triangle', f0: 200, f1: 120, dur: 0.1, vol: 0.05 }); } } if (h.drop <= 0) h.grabbed = false; }
        if (phase === 'result' && done[job]) ty = 4.6 + Math.sin(T * 9 + i * PI) * 0.35;
        if (h.hold && h.hold.k === 'bus') { ty = 2.9; if (bus.st === 'gone' || Math.abs(x - bus.x) > BUS_L / 2 + 1 || Math.abs(z - bus.z) > 2.2) { release(h, false); alert('x', 'Lost the bus!'); } }
        const nx = x, nz = z, ny = h.drop > 0 ? ty : lerp(h.y, ty, Math.min(1, dt * 9));
        h.vx = (nx - h.x) / Math.max(dt, 1e-3); h.vz = (nz - h.z) / Math.max(dt, 1e-3); h.speed = Math.hypot(h.vx, h.vz); h.x = nx; h.y = ny; h.z = nz;
        if (h.hold && h.hold.k === 'item') { const it = h.hold.it; it.body.setNextKinematicTranslation({ x: h.x, y: h.y - 0.55 - hh(it.d), z: h.z }); it.body.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 }); }
        if (h.hold && h.hold.k === 'car') { const c = h.hold.c; c.x = h.x; c.z = h.z; c.y = h.y - 1.5; }
        // arm pose
        shoulder(h.s, sh); hand3.set(h.x, h.y + 0.45, h.z); const a = R.h + R.w, [rx, rz] = rt(a);
        pole.set(rx * h.s, 0.4, rz * h.s); ik(sh, hand3, 2.6, 2.6, pole, el3);
        between(h.upper, sh, el3); between(h.fore, el3, hand3); { const [rx2, rz2] = rt(R.h + R.w); ft.set(sh.x + rx2 * h.s * 0.28, sh.y - 0.25, sh.z + rz2 * h.s * 0.28); hip3.lerpVectors(el3, hand3, 0.45); hip3.y += 0.2; between(h.piston, ft, hip3); }
        h.claw.position.set(h.x, h.y, h.z); h.claw.rotation.y = a;
        const shut = h.hold ? 1 : h.drop > 0 ? clamp((0.34 - h.drop) / 0.17, 0, 1) : 0; h.grip = lerp(h.grip, shut, Math.min(1, dt * 14));
        for (const f of h.fingers) f.rotation.x = -0.55 + h.grip * 0.8;
      });
      // the claws' colours: whoever runs that arm
      if (!G._rings) { G._rings = true; HANDS.forEach((h, i) => { const c = C.find(c => covers(c.role.s, i ? 'rarm' : 'larm')) || C.find(c => covers(c.role.b, i ? 'rarm' : 'larm')); h.ring.material.color.set(c ? ctx.color(c.seat) : '#ffffff'); el.claws[i].textContent = i ? 'RIGHT CLAW' : 'LEFT CLAW'; el.claws[i].style.background = c ? ctx.color(c.seat) : '#ffffff'; }); }

      // physics, then what is on the plate
      if (ph && job <= 0) ph.step(dt);
      if (job <= 0) for (const it of items) {
        const was = it.on; it.on = onPlate(it);
        if (it.on && !was && JOBS[job]?.id === 'sandwich' && phase === 'job') { snd('r-plop', 0.6); { const t = it.body.translation(); puff(t.x, t.y + 0.3, t.z, 14, PARTY, 2.5, 3.5, 0.8, 6); } if (!it.said) { it.said = true; alert('plate'); if (it.last >= 0) credit(it.last ? 'rarm' : 'larm', 4, 'on the plate'); } }
        const t = it.body.translation(); if (t.y < -3 || Math.abs(t.x) > 40 || t.z > 30 || t.z < -40) { it.body.setTranslation({ x: it.home[0], y: 2, z: it.home[1] }, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
      }
      stepDog(dt); stepBus(dt); stepCars(dt); stepPeds(dt); stepSpray(dt); stepPigeon(dt); stepBall(dt); stepFx(dt); stepMarks(); stepPins(); stepWaves(dt); stepWin(dt); lamps();
      sky.position.copy(camera.position); clouds.position.set(R.x * 0.97, 0, R.z * 0.97); 
      { const alarm = phase === 'job' && left < 15; hud.classList.toggle('alarm', alarm); const s = Math.ceil(left); if (alarm && s < tickS && s <= 10) ctx.tone({ type: 'square', f0: s <= 3 ? 1500 : 1100, f1: s <= 3 ? 1500 : 1100, dur: 0.06, vol: s <= 3 ? 0.07 : 0.04 }); tickS = phase === 'job' ? s : 99; }
      // eye beams
      if ((laserT -= dt) > 0) beams.forEach((m, i) => { const [rx, rz] = rt(R.h + R.w + R.hy); const s = i ? 0.42 : -0.42; ft.set(eye.x + rx * s, eye.y - 0.35, eye.z + rz * s); ft.lerp(hit, 0.16); between(m, ft, hit); m.visible = true; m.scale.x = m.scale.z = 0.6 + laserT * 2; });
      else beams.forEach(m => { m.visible = false; });
      sun.position.set(R.x - 10, 26, R.z + 14); sun.target.position.set(R.x, 0, R.z - 5);
      for (const c of C) { if ((c.moodT = (c.moodT || 0) - dt) > 0) c.ch.st.move = c.mood; else if (glitch && glitch.c === c) c.ch.st.move = 'panic'; else if (phase === 'job' && left < 8 && c.ch.st.move !== 'cheer') c.ch.st.move = 'panic'; else if (!live) c.ch.st.move = 'drive'; c.ch.update(T, dt); c.lamp = Math.max(0, c.lamp - dt); }
      hudFrame(dt);
    };

    // ----- the dog -----
    function stepDog(dt) {
      const yard = JOBS[1].area, isJob = JOBS[job]?.id === 'dog', st = dog.st, near = Math.hypot(dog.x - R.x, dog.z - R.z);
      let tx = dog.x, tz = dog.z, sp = 0; dog.t -= dt; dog.yelp -= dt;
      if (st === 'held') { const h = dog.by; dog.x = h.x; dog.z = h.z; dog.y = h.y - 2.2; dog.pet = Math.max(0, dog.pet - dt * 6); }
      else if (st === 'drop') { dog.vy -= 22 * dt; dog.y += dog.vy * dt; if (dog.y <= 0) { dog.y = 0; scare(2.5); } }
      else {
        dog.y = 0;
        if (ball.thrown && !ball.by && ball.y < 0.8 && (st === 'wander' || st === 'sit' || st === 'watch' || st === 'come')) { dog.st = 'fetch'; ctx.tone({ type: 'square', f0: 900, f1: 1200, dur: 0.08, vol: 0.04 }); }
        if (dog.st === 'fetch') { tx = ball.x; tz = ball.z; sp = 7; if (!ball.thrown || ball.by) dog.st = 'wander'; else if (Math.hypot(ball.x - dog.x, ball.z - dog.z) < 1.4) { ball.by = 'dog'; dog.st = 'bring'; } }
        else if (dog.st === 'bring') { const [fx, fz] = fw(R.h); tx = R.x + fx * 3.6; tz = R.z + fz * 3.6; sp = 5.5; if (Math.hypot(tx - dog.x, tz - dog.z) < 1) { ball.by = null; ball.thrown = false; ball.vx = ball.vz = 0; ball.vy = 1; dog.st = 'sit'; dog.t = 2.5; if (isJob && phase === 'job') { dog.pet = Math.min(100, dog.pet + 20); rep.fetches++; credit(ball.last ? 'rarm' : 'larm', 4, 'fetches'); alert('x', 'HE BROUGHT IT BACK! +20'); } } }
        else if (st === 'flee') { const m = near || 1; tx = dog.x + (dog.x - R.x) / m * 3; tz = dog.z + (dog.z - R.z) / m * 3; sp = 6; if (dog.t <= 0) dog.st = 'wander'; }
        else if (st === 'come') { const [fx, fz] = fw(R.h); tx = R.x + fx * 3.4; tz = R.z + fz * 3.4; sp = 6.5; if (Math.hypot(tx - dog.x, tz - dog.z) < 0.8 || dog.t <= 0) { dog.st = 'sit'; dog.t = 2.5; } }
        else if (st === 'watch' || st === 'sit') { tx = R.x; tz = R.z; sp = 0; if (dog.t <= 0) dog.st = 'wander'; }
        else { if (dog.t <= 0 || Math.hypot(dog.tx - dog.x, dog.tz - dog.z) < 0.6) { dog.tx = lerp(yard[0] + 2, yard[1] - 2, Math.random()); dog.tz = lerp(yard[2] + 2, yard[3] - 2, Math.random()); dog.t = 2 + Math.random() * 3; dog.zoom = Math.random() < 0.25; } tx = dog.tx; tz = dog.tz; sp = dog.zoom ? 5.5 : 2.2; }
        const dx = tx - dog.x, dz = tz - dog.z, d = Math.hypot(dx, dz);
        if (d > 0.05) { const want = Math.atan2(dx, dz); let df = want - dog.face; df = Math.atan2(Math.sin(df), Math.cos(df)); dog.face += df * Math.min(1, dt * 8); }
        if (sp > 0 && d > 0.3) { dog.x += Math.sin(dog.face) * sp * dt; dog.z += Math.cos(dog.face) * sp * dt; }
        dog.sp = sp; dog.x = clamp(dog.x, yard[0] + 1, yard[1] - 1); dog.z = clamp(dog.z, yard[2] + 1, yard[3] - 1);
        if (near < 1.8) { const m = near || 1; dog.x = R.x + (dog.x - R.x) / m * 1.8; dog.z = R.z + (dog.z - R.z) / m * 1.8; }
        for (const l of LEGS) { const fd = Math.hypot(dog.x - l.x, dog.z - l.z); if (fd < 1.3) { const m = fd || 1; dog.x = l.x + (dog.x - l.x) / m * 1.3; dog.z = l.z + (dog.z - l.z) / m * 1.3; } }
      }
      // petting: an open claw over the dog, moving
      dog.petting = 0; dog.over = (dog.over || 0) - dt;
      if (isJob && phase === 'job' && dog.by == null && dog.y < 0.1) for (const h of HANDS) {
        if (h.hold || h.drop > 0 || Math.hypot(h.x - dog.x, h.z - dog.z) > 1.35) continue;
        const r = h.speed > 9.5 ? -20 : h.speed > 0.35 ? 14 : 0; dog.over = 0.3; if (!r) continue; if (r > 0 && (h.purr = (h.purr || 0) - dt) <= 0) { h.purr = 0.35; buzz(h.i ? 'rarm' : 'larm', 12); } dog.pet = clamp(dog.pet + r * dt, 0, 100); dog.petting = Math.max(dog.petting, r);
        if (r > 0) credit(h.i ? 'rarm' : 'larm', dt * 1.2); else if (dog.yelp <= 0) { scare(1.5); alert('slap'); }
        if (r > 0 && (dog.st === 'wander' || dog.st === 'come')) { dog.st = 'sit'; dog.t = 1.2; } else if (r > 0 && dog.st === 'sit') dog.t = Math.max(dog.t, 0.8);
      }
      if (isJob && phase === 'job' && dog.petting <= 0) dog.pet = Math.max(0, dog.pet - dt * 1.2);
      const sit = dog.st === 'sit' || dog.st === 'watch', wag = dog.petting > 0 || dog.st === 'fetch' || dog.st === 'bring' ? 26 : sit ? 12 : 7;
      dog.g.position.set(dog.x, dog.y + ((dog.joy = (dog.joy || 0) - dt) > 0 ? Math.abs(Math.sin(T * 8)) * 1.1 : dog.sp > 0 ? Math.abs(Math.sin(T * (dog.sp > 4 ? 16 : 9))) * 0.18 : 0), dog.z); dog.g.rotation.set(sit ? -0.28 : 0, dog.face, dog.st === 'held' ? Math.sin(T * 18) * 0.4 : 0);
      dog.tail.rotation.z = Math.sin(T * wag) * 0.7; dog.heart.visible = dog.petting > 0 || dog.st === 'watch'; dog.heart.position.set(dog.x, dog.y + 2.6 + Math.sin(T * 5) * 0.15, dog.z);
    }
    // ----- the bus: drives up the near lane, waits at the stop, leaves, comes round again -----
    function stepBus(dt) {
      bus.slow -= dt; bus.stun -= dt; bus.t -= dt; const isJob = JOBS[job]?.id === 'bus';
      const holding = HANDS.some(h => h.hold && h.hold.k === 'bus');
      if (holding && isJob && phase === 'job') bus.held += dt; else bus.held = Math.max(0, bus.held - dt * 0.5);
      if (bus.st === 'gone') { if (bus.t <= 0) { bus.st = 'drive'; bus.x = -70; bus.v = 8; bus.stopped = false; } bus.g.visible = false; return; }
      bus.g.visible = true;
      let want = 8.5;
      if (bus.st === 'stop') { want = 0; if (bus.t <= 0) bus.st = 'drive'; }
      else if (!bus.stopped && bus.x < STOP_X) { want = Math.min(want, Math.max(0.6, (STOP_X - bus.x) * 1.1)); if (STOP_X - bus.x < 0.3) { bus.st = 'stop'; bus.t = 3.5; bus.stopped = true; want = 0; ctx.tone({ type: 'sine', f0: 700, f1: 500, dur: 0.2, vol: 0.04 }); } }
      if (bus.slow > 0) want *= 0.35; if (bus.stun > 0 || holding) want = 0;
      // somebody standing in the road: brake and lean on the horn
      if (Math.abs(R.z - bus.z) < 2.4 && R.x > bus.x && R.x - bus.x < BUS_L / 2 + 3.5) { want = 0; if ((bus.brake -= dt) <= 0) { bus.brake = 1.4; ctx.tone({ type: 'square', f0: 392, f1: 392, dur: 0.3, vol: 0.05 }); } }
      bus.v = lerp(bus.v, want, Math.min(1, dt * (want < bus.v ? 3.5 : 1.2))); bus.x += bus.v * dt;
      if (bus.x > 70) { bus.st = 'gone'; bus.t = 4; bus.stopped = false; bus.laps++; if (isJob && phase === 'job') alert('x', 'Missed it. Next one soon.'); }
      bus.g.position.set(bus.x, bus.v > 0.5 ? Math.sin(T * 9) * 0.03 : 0, bus.z);
    }
    function stepCars(dt) {
      for (const c of cars) {
        if (c.by) { /* rides in the claw */ }
        else if (c.fly) { c.vy -= 22 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.fly = false; crush(c); } }
        else if (c.crushed > 0) { c.crushed -= dt; if (c.crushed <= 0) { if (c.lane) { c.x = 75; c.z = c.lane; c.v = 7; } c.y = 0; } }
        else if (c.lane) { if (Math.abs(R.z - c.z) < 2 && c.x > R.x && c.x - R.x < 2.6) crush(c); c.x -= c.v * dt; if (c.x < -75) c.x = 75; }
        c.g.position.set(c.x, c.y, c.z); c.g.rotation.set(0, c.ry, c.by ? Math.sin(T * 10) * 0.3 : 0); c.g.scale.set(1, c.crushed > 0 ? 0.3 : 1, c.crushed > 0 ? 1.15 : 1);
      }
    }

    // ----- the dashboard -----
    let lastGoal = '', lastPet = -1, petEl = null, petTx = null;
    const onScreen = (x, y, z) => { v3.set(x, y, z).project(camera); return v3.z < 1 && Math.abs(v3.x) < 0.92 && v3.y < 0.9 && v3.y > -0.55; };
    const edge = (e, x, y, z, kx = 0.8, up = 0.6, dn = 0.4) => { v3.set(x, y, z).project(camera); const behind = v3.z > 1; let ax = behind ? (v3.x > 0 ? -1 : 1) : v3.x, ay = behind ? -0.12 : v3.y; // (behind us: which way to turn)
      const m = Math.max(Math.abs(ax) / kx, ay > 0 ? ay / up : -ay / dn, 0.001); ax /= m; ay /= m; e.style.left = ((ax * 0.5 + 0.5) * 100).toFixed(1) + '%'; e.style.top = ((0.5 - ay * 0.5) * 100).toFixed(1) + '%'; return Math.atan2(-ay, ax); };
    function hudFrame() {
      const s = Math.max(0, Math.ceil(phase === 'job' || phase === 'result' ? left : JOBT)); el.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.clock.classList.toggle('late', phase === 'job' && left < 15);
      const $ = '$' + rep.damage.toLocaleString('en-US'); if (el.bill.textContent !== $) el.bill.textContent = $;
      const J = phase === 'boot' ? '' : JOBS[job]?.id; let g = '';
      if (J === 'sandwich') { const q = goal(); g = `<span class="${q.br >= 2 ? 'ok' : ''}">BREAD ${Math.min(2, q.br)}/2</span><span class="${q.fill >= 3 ? 'ok' : ''}">FILLING ${Math.min(3, q.fill)}/3</span>${q.on.filter(it => it.d.junk).map(it => `<em>+ ${it.d.name}</em>`).join('')}`; }
      else if (J === 'dog') g = `${ball.thrown || ball.by === 'dog' ? '<em>FETCH!</em>' : ''}<span class="bar"><i></i></span><span>${dog.st === 'held' ? 'PUT HIM DOWN' : dog.petting > 0 ? 'GOOD BOY' : dog.over > 0 ? 'RUB HIM' : 'PETS'} <u></u></span>`;
      else if (J === 'bus') g = bus.held > 0 ? `<span class="ok">HOLDING THE BUS</span>` : bus.st === 'gone' ? `<span>NEXT BUS ${Math.ceil(bus.t + 10)}s</span>` : bus.st === 'stop' ? `<span class="ok">BUS AT THE STOP!</span>` : `<span>BUS COMING</span>`;
      if (g !== lastGoal) { el.goal.innerHTML = g; lastGoal = g; petEl = el.goal.querySelector('.bar i'); petTx = el.goal.querySelector('u'); lastPet = -1; }
      if (petEl) { const q = Math.round(dog.pet * 5) / 5; if (q !== lastPet) { lastPet = q; petEl.style.transform = `scaleX(${q / 100})`; petTx.textContent = Math.floor(q) + '%'; } }
      // the arrow to whatever the job is about, when it is off screen
      let fx = null, fz = 0, fy = 1, lab = '';
      if (J === 'sandwich') {
        if (pig.st === 'carry') { fx = pig.x; fz = pig.z; fy = pig.y; lab = 'PIGEON!'; }
        else if (HANDS.some(h => h.hold && h.hold.k === 'item')) { fx = 0; fz = -4; fy = 1.5; lab = 'PLATE'; }
        else if (!need.some(it => onScreen(it.g.position.x, it.g.position.y, it.g.position.z))) { let bd = 1e9; for (const it of need) { const p = it.g.position, d = Math.hypot(p.x - R.x, p.z - R.z); if (d < bd) { bd = d; fx = p.x; fz = p.z; fy = p.y; lab = it.d.name; } } } // (nothing it still needs is in the picture: the nearest of it)
      } else if (J === 'dog') { fx = dog.x; fz = dog.z; fy = 1; lab = 'DOG'; } else if (J === 'bus') { fx = bus.st === 'gone' ? STOP_X : bus.x; fz = bus.st === 'gone' ? ROAD + 5 : bus.z; fy = 1.5; lab = bus.st === 'gone' ? 'STOP' : 'BUS'; }
      if (fx != null && (phase === 'job' || phase === 'brief')) {
        const off = !onScreen(fx, fy, fz); el.arrow.classList.toggle('on', off);
        if (off) { el.arrow.firstChild.style.transform = `rotate(${edge(el.arrow, fx, fy, fz)}rad)`; if (el.arrow.lastChild.textContent !== lab) el.arrow.lastChild.textContent = lab; }
      } else el.arrow.classList.remove('on');
      // a claw the head is not looking at says at the edge of the picture where it is
      HANDS.forEach((h, i) => { v3.set(h.x, h.y, h.z).project(camera); const off = phase === 'job' && (v3.z > 1 || Math.abs(v3.x) > 1.02 || v3.y > 1.02 || v3.y < -1.05); el.claws[i].classList.toggle('on', off); if (off) { edge(el.claws[i], h.x, h.y, h.z, 0.78, 0.35, 0.5); el.claws[i].style.marginLeft = i ? '7vw' : '-7vw'; } });
      seatsInOrder.forEach((c, i) => { el.slots[i].classList.toggle('on', c.lamp > 0); el.slots[i].classList.toggle('off', c.seat.on === false); });
    }
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 7; hud.classList.remove('res'); hud.classList.add('over'); endGlitch(); const fails = done.filter(x => !x).length, all = fails === 0;
      const rate = C.map(rating), low = Math.min(...rate), weak = all && n > 1 ? C[rate.indexOf(low)] : null;
      const best = C[rate.indexOf(Math.max(...rate))], stat = (k, v) => `<li><span>${k}</span><b>${v}</b></li>`;
      card(`<small>ROBOT REPORT</small><h2>${all ? 'ALL THREE JOBS DONE' : `${3 - fails} OF 3 JOBS`}</h2><ul class="rep">${JOBS.map((J, i) => stat(J.name, done[i] ? '✔' : '✘')).join('')}${stat('DAMAGE', '$' + rep.damage.toLocaleString('en-US'))}${stat('CARS CRUSHED', rep.cars)}${stat('PEOPLE FLATTENED', rep.people)}${stat('HYDRANTS', rep.hydrants)}${stat('GLITCHES', rep.glitches)}</ul><p>MVP: <b>${esc(best.seat.name)}</b> (${best.name})${weak ? ` · Dead weight: <b>${esc(weak.seat.name)}</b> (${weak.name})` : ''}${!all && ctx.drinksOn ? ` · Everybody drinks ${fails}.` : ''}</p>`, all ? 'win report' : 'fail report');
      for (const c of C) mood(c, all && c !== weak ? 'cheer' : 'sulk', 9);
      G.results = C.map(c => { const top = Object.entries(c.stat).sort((a, b) => b[1] - a[1])[0]; return { id: c.seat.uid, take: fails + (c === weak ? 2 : 0), give: 0, win: all && c !== weak && (c.seat.bot || c.used > 0), note: `${c.name}${top ? ' · ' + top[1] + ' ' + top[0] : ''}` }; });
      G.headline = (rep.damage >= 100000 ? `$${Math.round(rep.damage / 1000)}k of damage. ` : '') + (all ? (weak ? `Three jobs done. ${weak.seat.name} was dead weight.` : 'Three jobs done. What a machine.') : fails === 3 ? 'Not one job. Big. Dumb. Robot.' : `${3 - fails} of 3 jobs. Close enough for a robot.`);
      for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: all ? (c === weak ? 'You were the weak link' : 'Jobs done') : 'Robot broken', body: `You were the ${c.name}.` });
    }
    G.resize = () => layoutCockpit();
    G.onQuality = (lv, Lq) => { sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    G.dispose = () => {
      dead = true; for (const c of C) c.ch.dispose();
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); cs.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); lampMesh.dispose();
      for (const o of own) o.dispose && o.dispose();
      if (ph) { try { ph.world.free(); } catch { } }
    };
    // test hooks: put a sandwich bit under a claw, or the claw over the plate
    G.under = (hi, ii) => { const h = HANDS[hi], it = items[ii]; it.body.setTranslation({ x: h.x, y: 0.5, z: h.z }, true); it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); };
    G.overPlate = hi => { const h = HANDS[hi], [x, z] = handXZ(h); R.x += 0 - x; R.z += -4 - z; for (const o of HANDS) { [o.x, o.z] = handXZ(o); } };
    G.auto = () => autopilot(0);
    G.glitch = (c = 0, kind = 'REVERSED') => { endGlitch(); startGlitch(C[c], kind); return glitch && glitch.k; };
    G.pigeon = () => { pig.next = 0; const o = ctx.opt; ctx.opt = (k, d) => k === 'pigeon' ? 1 : o(k, d); };
    Object.assign(G, { peds, hyds, pig, ball, breakHyd }); Object.defineProperty(G, "glitchOn", { get: () => glitch });
    G.handOf = q => HANDS[q === 'rarm' ? 1 : 0];
    G.world = cs; G.pins = pins; G.rating = rating; G.laser = laser; G.honk = honk; G.stomp = stomp; // (world: the shell makes the console's shaders ahead too)
    return G;
  },
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function dotTex() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#fffd'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function heartTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ff4f8b'; x.strokeStyle = '#0E1512'; x.lineWidth = 5;
  x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(4, 34, 8, 8, 32, 20); x.bezierCurveTo(56, 8, 60, 34, 32, 54); x.fill(); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
