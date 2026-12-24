// ---------- BABYSITTER: one friend is the sitter, everyone else is a baby, and the nursery is full of things babies want ----------
// Angled top-down on a pastel nursery made of felt. Babies crawl for five forbidden things (the outlet, the liquor cabinet, the
// toilet, the dog's bowl, the stairs): sit at one long enough and you get into it. The sitter GRABs babies, carries them to the
// playpen and drops them in. A baby has three SCREAMs a round: close enough to hear it, the sitter freezes with their hands on
// their ears (and puts down whoever they were carrying). In the playpen, mash CLIMB to get out. Babies get into three things
// (two if there is only one baby) before the clock runs out, or the sitter wins the round. A new sitter every round.
// No physics engine: everyone is a circle, the playpen is a box.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, X0 = -9.4, X1 = 9.4, Z0 = -6, Z1 = 5.4;
const PEN = { x: 0, z: 0.2, hw: 1.55, hd: 1.35 }; // the playpen: centre and half sizes
const B_RAD = 0.32, S_RAD = 0.45, CRAWL = 2.7, PEN_CRAWL = 1.4, WALK = 5.2, WALK_LOADED = 4.6;
const GRAB_R = 1.25, GRAB_CD = 0.45, SLIP = 1.3, SCREAMS = 3, HEAR = 5.5, FREEZE = 1.7, DEAF = 2.2;
const CLIMB_N = 12, CLIMB_DECAY = 0.9, WIGGLE_N = 8, TOUCH_R = 1.25, GUARD_R = 1.7;
const botPace = babies => Math.min(1, 0.4 + babies * 0.11); // a sitter nobody plays never dawdles or misjudges, so against few babies it is slower
const reachFor = babies => 4 + 2.2 * babies; // seconds one baby needs at a thing: more babies, more patience (one baby 6 s, six babies 17 s)
const THINGS = [
  { k: 'outlet', name: 'THE OUTLET', icon: '🔌', x: -6.2, z: -5.25, verb: 'licked THE OUTLET' },
  { k: 'liquor', name: 'THE LIQUOR CABINET', icon: '🥃', x: 5.6, z: -5.1, verb: 'got into THE LIQUOR CABINET' },
  { k: 'dog', name: 'THE DOG BOWL', icon: '🐶', x: 8.5, z: -0.6, verb: 'ate out of THE DOG BOWL' },
  { k: 'stairs', name: 'THE STAIRS', icon: '🪜', x: 7.2, z: 4.3, verb: 'found THE STAIRS' },
  { k: 'toilet', name: 'THE TOILET', icon: '🚽', x: -7.6, z: 3.9, verb: 'went swimming in THE TOILET' },
];
// furniture that is in everyone's way: circles (x, z, r)
const BLOCKS = [{ x: -8.3, z: -1.4, r: 0.85 }, { x: -2.6, z: -5.2, r: 0.9 }, { x: 2.2, z: 4.6, r: 0.7 }, { x: 4.6, z: 1.6, r: 0.55 }, { x: -4.4, z: 1.9, r: 0.5 },
  { x: -7.6, z: 3.9, r: 0.36 }, { x: -7.6, z: 3.4, r: 0.4 }, { x: 8.5, z: -0.6, r: 0.3 }, { x: 8.75, z: -1.75, r: 0.55 }]; // (the toilet and its tank, the bowl, the dog: a baby used to crawl right through them)
const FURN = [...BLOCKS, { x: 5.6, z: -5.4, r: 0.95 }];
const CABINET = { x: 5.6, z: -5.4, hw: 0.9, hd: 0.42 }; // the liquor cabinet is a box: babies went inside it, where nobody could see them
const SAY = {
  grab: (s, b) => [`${s} GRABBED ${b}`, `${b} IS GOING IN THE PEN`, `GOTCHA, ${b}`, `${s} SCOOPED UP ${b}`],
  pen: b => [`${b} IS IN BABY JAIL`, `${b}: TIME OUT`, `${b} IS BEHIND BARS`],
  out: b => [`${b} BROKE OUT`, `${b} CLIMBED THE BARS`, `JAILBREAK: ${b}`],
  scream: b => [`${b} SCREAMED`, `WAAAAAH (${b})`, `${b} HIT THE HIGH NOTE`, `${b} USED SCREAM`],
  wiggle: b => [`${b} WIGGLED FREE`, `${b} SLIPPED OUT`],
  start: ['NAP TIME IS OVER', 'THE PARENTS JUST LEFT', 'SOMEBODY FIND THE MONITOR', 'WHO GAVE THEM SUGAR'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const inPen = (x, z, m = 0) => Math.abs(x - PEN.x) < PEN.hw + m && Math.abs(z - PEN.z) < PEN.hd + m;

export default {
  id: 'babysitter', title: 'BABYSITTER', color: '#FF9AC8', phoneBg: '#1A0E16', music: 'queso', musicVol: 0.4,
  tagline: 'One sitter. Six babies. Five things they really should not touch.',
  tags: ['Top-down', 'One sitter vs the babies', 'A sitter each round'],
  story: 'The babies want to touch everything they should not. One of you has to stop them.',
  how: ['BABIES: crawl to a forbidden thing and stay until its bar is full.', 'Babies win if they get into enough of them before time runs out.', 'THE SITTER: GRAB a baby and carry it to the playpen.', 'Sitter close? SCREAM to freeze them. In the pen? Mash CLIMB to get out.'],
  phone: 'BABY\nStick: crawl\nSCREAM: freeze the sitter (3 a round)\nCLIMB: mash it to leave the pen\n\nSITTER\nStick: walk\nGRAB: pick up a baby',
  drinks: 'Babies win: the sitter drinks 3. Still in the pen at the end: drink 1. Most points hands out 2.',
  wins: 'Most points. Babies score for forbidden things, sitters for babies in the pen.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('bsr', Math.min(n, 3)))), CLOCK = Math.max(10, ctx.opt('bst', 75)), INTRO = TEST ? 0.8 : 2.6;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a1d2a);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 90);
    scene.add(new THREE.HemisphereLight(0xfff0f6, 0x8a7090, 1.9));
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.5); sun.position.set(-6, 20, 8); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 50 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['bs-grab', 'kenney-impact/impactSoft_medium_001.ogg'], ['bs-pen', 'kenney-interface/drop_002.ogg'], ['bs-got', 'kenney-interface/confirmation_002.ogg'], ['bs-win', 'kenney-jingles/jingles_PIZZI04.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.7) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the nursery: a felt floor and rug, two cut-away walls, furniture, the playpen -----
    const felt = (base, dots, rep) => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { x.fillStyle = dots[i % dots.length]; x.globalAlpha = 0.25 + Math.random() * 0.3; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      x.globalAlpha = 1; const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    {
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(X1 - X0 + 2, Z1 - Z0 + 2)), keep(new THREE.MeshStandardMaterial({ map: felt('#e8d2b8', ['#d9bf9f', '#f4e2cc', '#cdb08e'], 6), roughness: 1 })));
      floor.rotation.x = -PI / 2; floor.position.set(0, 0, (Z0 + Z1) / 2); floor.receiveShadow = true; scene.add(floor);
      const rug = new THREE.Mesh(keep(new THREE.CircleGeometry(4.3, 40)), keep(new THREE.MeshStandardMaterial({ map: felt('#9fd8e8', ['#b8e6f2', '#86c6d8', '#ffffff'], 3), roughness: 1 })));
      rug.rotation.x = -PI / 2; rug.position.set(PEN.x, 0.012, PEN.z); rug.scale.set(1.25, 1, 1); rug.receiveShadow = true; scene.add(rug);
      const room = new THREE.Group(), W = 0xf7c6d9, Wd = 0xe9a9c4;
      // back wall with a stripe of felt bunting, left wall low; the front and right are cut away for the camera
      room.add(P(new THREE.BoxGeometry(X1 - X0 + 1.2, 3.4, 0.4), W, [0, 1.7, Z0 - 0.8]), P(new THREE.BoxGeometry(X1 - X0 + 1.2, 0.3, 0.44), Wd, [0, 0.15, Z0 - 0.8]));
      room.add(P(new THREE.BoxGeometry(0.4, 1.6, Z1 - Z0 + 1.2), W, [X0 - 0.8, 0.8, (Z0 + Z1) / 2]), P(new THREE.BoxGeometry(0.4, 1.6, Z1 - Z0 + 1.2), W, [X1 + 0.8, 0.8, (Z0 + Z1) / 2]));
      const flag = [0xffd23a, 0x8fe3b0, 0x9fd8e8, 0xc9a8ff, 0xff9a8a];
      for (let i = 0; i < 22; i++) room.add(P(new THREE.ConeGeometry(0.28, 0.55, 3), flag[i % 5], [X0 + 0.4 + i * 0.86, 2.75, Z0 - 0.56], { r: [PI, 0, 0], s: [1, 1, 0.25] }));
      // a window with clouds, the crib, the rocking chair, the toy box, a stack of blocks, a ball
      room.add(P(new THREE.BoxGeometry(2.6, 1.5, 0.1), 0xbfe8ff, [-1.4, 1.9, Z0 - 0.58]), P(new THREE.BoxGeometry(2.8, 0.14, 0.16), 0xffffff, [-1.4, 1.1, Z0 - 0.55]), P(new THREE.SphereGeometry(0.3, 8, 6), 0xffffff, [-1.9, 2.1, Z0 - 0.52], { s: [1.6, 0.8, 0.3] }), P(new THREE.SphereGeometry(0.25, 8, 6), 0xffffff, [-0.8, 1.8, Z0 - 0.52], { s: [1.6, 0.8, 0.3] }));
      // crib against the back wall (in the way)
      { const cx = -2.6, cz = -5.2; room.add(P(new THREE.BoxGeometry(2, 0.3, 1.2), 0xffffff, [cx, 0.6, cz]), P(new THREE.BoxGeometry(1.9, 0.2, 1.1), 0xc9e8ff, [cx, 0.8, cz])); for (let i = 0; i < 9; i++) room.add(P(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), 0xffffff, [cx - 0.9 + i * 0.225, 1.1, cz + 0.58]), P(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), 0xffffff, [cx - 0.9 + i * 0.225, 1.1, cz - 0.58])); room.add(P(new THREE.BoxGeometry(2.05, 0.08, 0.08), 0xffffff, [cx, 1.55, cz + 0.58]), P(new THREE.BoxGeometry(2.05, 0.08, 0.08), 0xffffff, [cx, 1.55, cz - 0.58])); for (const sx of [-1, 1]) room.add(P(new THREE.BoxGeometry(0.1, 1.6, 0.1), 0xffffff, [cx + sx * 1, 0.8, cz + 0.58]), P(new THREE.BoxGeometry(0.1, 1.6, 0.1), 0xffffff, [cx + sx * 1, 0.8, cz - 0.58])); }
      // toy box on the left wall
      room.add(P(new THREE.BoxGeometry(1.2, 0.9, 1.6), 0x8fe3b0, [-8.3, 0.45, -1.4]), P(new THREE.BoxGeometry(1.3, 0.14, 1.7), 0x5fc890, [-8.3, 0.95, -1.4]), P(new THREE.SphereGeometry(0.25, 10, 8), 0xff6a6a, [-8.1, 1.15, -1.1]));
      // rocking chair, front
      room.add(P(new THREE.BoxGeometry(1, 0.12, 1), 0xb07a48, [2.2, 0.6, 4.6]), P(new THREE.BoxGeometry(1, 1.2, 0.12), 0xb07a48, [2.2, 1.2, 4.15], { r: [-0.15, 0, 0] }), P(new THREE.TorusGeometry(0.7, 0.05, 5, 14, PI * 0.6), 0x8a5a32, [1.75, 0.55, 4.6], { r: [0, PI / 2, PI * 1.2] }), P(new THREE.TorusGeometry(0.7, 0.05, 5, 14, PI * 0.6), 0x8a5a32, [2.65, 0.55, 4.6], { r: [0, PI / 2, PI * 1.2] }));
      // blocks and a ball out on the floor
      [[4.6, 1.6, 0xffd23a], [4.9, 1.9, 0x3aa8ff], [4.4, 1.85, 0xff6a6a]].forEach(([x, z, c], i) => room.add(P(new THREE.BoxGeometry(0.42, 0.42, 0.42), c, [x, 0.21 + (i === 2 ? 0.42 : 0), z], { r: [0, i * 0.5, 0] })));
      room.add(P(new THREE.SphereGeometry(0.45, 14, 10), 0xc9a8ff, [-4.4, 0.45, 1.9]), P(new THREE.TorusGeometry(0.45, 0.04, 5, 20), 0xffffff, [-4.4, 0.45, 1.9], { r: [PI / 2, 0.3, 0] }));
      bake(room, [], { shadows: L.sh }); room.children.forEach(m => { m.receiveShadow = true; }); scene.add(room);
      // the playpen: a felt floor and bars on four sides
      const pen = new THREE.Group(), w = PEN.hw * 2, d = PEN.hd * 2;
      pen.add(P(new THREE.BoxGeometry(w, 0.08, d), 0xffe58a, [PEN.x, 0.04, PEN.z]));
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pen.add(P(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6), 0xff9ac8, [PEN.x + sx * PEN.hw, 0.55, PEN.z + sz * PEN.hd]), P(new THREE.SphereGeometry(0.12, 8, 6), 0xffd23a, [PEN.x + sx * PEN.hw, 1.14, PEN.z + sz * PEN.hd]));
      for (const sz of [-1, 1]) { pen.add(P(new THREE.BoxGeometry(w, 0.07, 0.07), 0xff9ac8, [PEN.x, 1.06, PEN.z + sz * PEN.hd])); for (let i = 1; i < 12; i++) pen.add(P(new THREE.CylinderGeometry(0.025, 0.025, 1, 4), 0xffffff, [PEN.x - PEN.hw + i * w / 12, 0.55, PEN.z + sz * PEN.hd])); }
      for (const sx of [-1, 1]) { pen.add(P(new THREE.BoxGeometry(0.07, 0.07, d), 0xff9ac8, [PEN.x + sx * PEN.hw, 1.06, PEN.z])); for (let i = 1; i < 10; i++) pen.add(P(new THREE.CylinderGeometry(0.025, 0.025, 1, 4), 0xffffff, [PEN.x + sx * PEN.hw, 0.55, PEN.z - PEN.hd + i * d / 10])); }
      pen.add(P(new THREE.TorusGeometry(0.18, 0.06, 6, 12), 0x3aa8ff, [PEN.x + 0.8, 0.12, PEN.z - 0.5], { r: [PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.3, 0.3, 0.3), 0xffd23a, [PEN.x - 0.9, 0.23, PEN.z + 0.6], { r: [0, 0.6, 0] }));
      bake(pen, [], { shadows: L.sh }); scene.add(pen);
    }

    // ----- the five forbidden things: a model, a ring on the floor that fills, a glow once someone got into it -----
    const ringBack = keep(new THREE.MeshBasicMaterial({ color: 0x5a3a52, transparent: true, opacity: 0.35, depthWrite: false })), ringG = keep(new THREE.RingGeometry(TOUCH_R - 0.16, TOUCH_R, 40));
    const Th = THINGS.map(d => {
      const g = new THREE.Group();
      if (d.k === 'outlet') g.add(P(new THREE.BoxGeometry(0.7, 0.9, 0.1), 0xffffff, [0, 0.7, -0.6]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [-0.14, 0.82, -0.53]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [0.14, 0.82, -0.53]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [-0.14, 0.55, -0.53]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [0.14, 0.55, -0.53]), P(new THREE.BoxGeometry(0.06, 0.06, 0.8), 0xdddddd, [0.3, 0.12, -0.2], { r: [0, 0.4, 0] }), P(new THREE.BoxGeometry(0.18, 0.08, 0.3), 0xdddddd, [0.45, 0.1, 0.15]));
      else if (d.k === 'liquor') { g.add(P(new THREE.BoxGeometry(1.8, 1.7, 0.8), 0x8a5a32, [0, 0.85, -0.3]), P(new THREE.BoxGeometry(0.82, 1.4, 0.06), 0xa06a3e, [-0.44, 0.85, 0.12], { r: [0, -0.9, 0] })); [0x7a3a1a, 0x3a8a3a, 0xd8c070, 0x7a3a1a].forEach((c, i) => g.add(P(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 8), c, [-0.5 + i * 0.32, 0.6 + (i % 2) * 0.62, -0.1]), P(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 6), c, [-0.5 + i * 0.32, 0.92 + (i % 2) * 0.62, -0.1]))); }
      else if (d.k === 'dog') { g.add(P(new THREE.CylinderGeometry(0.42, 0.32, 0.22, 16), 0xff6a6a, [0, 0.11, 0]), P(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16), 0x8a5a32, [0, 0.21, 0])); g.add(P(new THREE.SphereGeometry(0.45, 10, 8), 0xd9a66a, [0.4, 0.38, -1.2], { s: [1.5, 0.8, 0.9] }), P(new THREE.SphereGeometry(0.3, 10, 8), 0xd9a66a, [-0.3, 0.42, -1.1]), P(new THREE.SphereGeometry(0.14, 8, 6), 0x8a5a32, [-0.32, 0.55, -0.88], { s: [0.6, 1.2, 0.5] }), P(new THREE.SphereGeometry(0.06, 6, 5), 0x111111, [-0.52, 0.42, -1.05])); }
      else if (d.k === 'stairs') { g.add(P(new THREE.BoxGeometry(1.9, 0.05, 1.8), 0x3a2a3a, [0, 0.02, 0.2])); for (let i = 0; i < 4; i++) g.add(P(new THREE.BoxGeometry(1.7, 0.06, 0.32), 0xb07a48, [0, 0.03, -0.4 + i * 0.4])); g.add(P(new THREE.BoxGeometry(0.1, 0.9, 0.1), 0xffffff, [-1, 0.45, -0.8]), P(new THREE.BoxGeometry(0.08, 0.08, 1.4), 0xffffff, [-0.45, 0.8, -0.9], { r: [0, -1.0, 0] })); for (let i = 0; i < 5; i++) g.add(P(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4), 0xffffff, [-0.85 + i * 0.16, 0.42, -0.9 + i * 0.1])); }
      else if (d.k === 'toilet') { g.add(P(new THREE.CylinderGeometry(0.42, 0.34, 0.5, 14), 0xffffff, [0, 0.25, 0]), P(new THREE.TorusGeometry(0.38, 0.07, 6, 16), 0xf4f4f4, [0, 0.52, 0], { r: [PI / 2, 0, 0] }), P(new THREE.CircleGeometry(0.32, 14), 0x7fd0ff, [0, 0.5, 0], { r: [-PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.8, 0.7, 0.3), 0xffffff, [0, 0.75, -0.5]), P(new THREE.BoxGeometry(0.75, 0.1, 0.75), 0xbfe8ff, [0, 0.95, 0.35], { r: [-1.2, 0, 0] })); g.add(P(new THREE.BoxGeometry(1.8, 0.02, 1.8), 0xbfe8ff, [0, 0.005, 0])); }
      bake(g, [], { shadows: L.sh }); g.position.set(d.x, 0, d.z); scene.add(g);
      const back = new THREE.Mesh(ringG, ringBack); back.rotation.x = -PI / 2; back.position.set(d.x, 0.03, d.z); scene.add(back);
      const fillM = keep(new THREE.MeshBasicMaterial({ color: 0xff6aa8, transparent: true, opacity: 0.9, depthWrite: false })), fill = new THREE.Mesh(keep(new THREE.RingGeometry(TOUCH_R - 0.16, TOUCH_R, 60, 1, PI / 2, -PI * 2)), fillM); fill.geometry.setDrawRange(0, 0);
      fill.rotation.x = -PI / 2; fill.position.set(d.x, 0.035, d.z); scene.add(fill);
      return { ...d, g, back, fill, fillM, p: 0, done: false, by: null, lastP: -1, guard: false, wob: 0 };
    });
    const fillTo = t => { const k = Math.round(t.p * 60); if (k === t.lastP) return; t.lastP = k; t.fill.geometry.setDrawRange(0, k * 6); }; // (the whole ring is there from the start, only as much of it is drawn as is full)

    // ----- people: the sitter is full size in an apron; babies are small, crawl, and wear a diaper and a bonnet -----
    const diaperG = keep(new THREE.SphereGeometry(0.3, 12, 8)), diaperM = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })), pinM = keep(new THREE.MeshStandardMaterial({ color: 0xff9ac8, roughness: 0.6 }));
    const apronG = keep(new THREE.BoxGeometry(0.44, 0.5, 0.06)), apronM = keep(new THREE.MeshStandardMaterial({ color: 0xff9ac8, roughness: 0.9 }));
    const ringMk = col => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.4, 0.54, 24)), keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false }))); m.rotation.x = -PI / 2; m.position.y = 0.04; return m; };
    const waveM = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })), waveG = keep(new THREE.RingGeometry(0.9, 1.05, 28));
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' });
      const diaper = new THREE.Mesh(diaperG, diaperM); diaper.position.set(0, 0.16, 0); diaper.scale.set(1.15, 0.75, 1); ch.body.add(diaper);
      const pin = new THREE.Mesh(keep(new THREE.SphereGeometry(0.06, 6, 5)), pinM); pin.position.set(0, 0.2, 0.28); ch.body.add(pin);
      const apron = new THREE.Mesh(apronG, apronM); apron.position.set(0, 0.36, 0.25); ch.body.add(apron);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); ch.root.add(tag); const ring = ringMk(ctx.color(seat)); ch.root.add(ring);
      const wave = new THREE.Mesh(waveG, waveM); wave.rotation.x = -PI / 2; wave.visible = false; scene.add(wave);
      scene.add(ch.root);
      return { seat, i, ch, tag, ring, diaper, pin, apron, wave, waveT: 0, x: 0, z: 0, h: 0, vx: 0, vz: 0, sitter: false, held: false, pen: false, climb: 0, wig: 0, screams: SCREAMS, cool: 0, score: 0, take: 0, touch: 0, got: 0, yells: 0, yelled: 0, safe: 0, beenIn: false, penned: 0, jailed: 0, jailbreaks: 0, ui: '', botT: 0, botGoal: null, awake: 0 };
    });
    const order = shuffle(Cs, rnd);

    // ----- the HUD: a baby monitor in felt -----
    hud.innerHTML = `<div class="mon"><i></i>BABY MONITOR</div><div class="sit"></div><div class="clk"></div><div class="rnd"></div>
      <div class="things">${Th.map(t => `<span><em>${t.icon}</em><b>${t.name.replace('THE ', '')}</b><u><i></i></u></span>`).join('')}</div>
      <div class="need"></div><div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><b></b></span>`).join('')}</div><div class="say"></div>`;
    const el = { sit: hud.querySelector('.sit'), clk: hud.querySelector('.clk'), rnd: hud.querySelector('.rnd'), need: hud.querySelector('.need'), say: hud.querySelector('.say'), things: [...hud.querySelectorAll('.things span')], roster: [...hud.querySelectorAll('.roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('is-sit', c.sitter); e.classList.toggle('pen', c.pen); e.querySelector('b').textContent = (c.sitter ? '🍼 ' : (c.pen ? '🔒 ' : '') + '🔊'.repeat(c.screams) + ' ') + c.score; });

    let T = 0, phase = 'intro', pt = 0, round = 0, clock = CLOCK, sitter = null, need = 3, REACH = 8, freeze = 0, deaf = 0, carry = null, wonBabies = false, shake = 0, lastHud = '';
    const house = n === 1; // one player: the house sitter (a bot) looks after them
    const sit = { x: 0, z: 4, h: PI, vx: 0, vz: 0, cool: 0, botT: 0, tgt: null, ch: null };
    let houseCh = null;
    if (house) { houseCh = ctx.makeChar({ head: 0, arms: 0, legs: 0, color: 5 }, { shadows: L.sh && 'lite' }); const a = new THREE.Mesh(apronG, apronM); a.position.set(0, 0.36, 0.25); houseCh.body.add(a); houseCh.root.scale.setScalar(1.5); const t = ctx.nameTag('SITTER', '#FF9AC8', { scale: 1.3 }); t.position.y = houseCh.height + 0.4; houseCh.root.add(t); scene.add(houseCh.root); }
    const G = { scene, camera, done: false, results: [], headline: '', Cs, things: Th, pen: PEN, sit, get phase() { return phase; }, get round() { return round; }, get sitter() { return sitter; }, get clock() { return clock; }, set clock(v) { clock = v; }, get carry() { return carry; }, get freeze() { return freeze; }, get deaf() { return deaf; }, get need() { return need; }, get reach() { return REACH; } };
    const babies = () => Cs.filter(c => !c.sitter);
    const doneN = () => Th.filter(t => t.done).length;

    // ----- phone screens: sent again only when the words change -----
    function babyScreen(c) {
      const k = c.pen ? 'pen' : c.held ? (c.screams && deaf <= 0 ? 'heldS' : 'heldW') : 'free', more = Math.max(1, Math.ceil(k === 'pen' ? CLIMB_N - c.climb : WIGGLE_N - c.wig)), key = k + c.screams + (k === 'pen' || k === 'heldW' ? '/' + more : '');
      if (c.ui === key) return; c.ui = key;
      if (k === 'pen') ctx.screen(c.seat, { kind: 'stick', hint: 'Get out of the pen', buttons: [{ label: 'CLIMB', sub: `mash it: ${more} to go` }] });
      else if (k === 'heldS') ctx.screen(c.seat, { kind: 'stick', hint: 'You got picked up', buttons: [{ label: 'SCREAM', sub: `they drop you. ${c.screams} left` }] });
      else if (k === 'heldW') ctx.screen(c.seat, { kind: 'stick', hint: 'You got picked up', buttons: [{ label: 'WIGGLE', sub: `mash it: ${more} to go` }] });
      else ctx.screen(c.seat, { kind: 'stick', hint: 'Crawl', buttons: [{ label: 'SCREAM', sub: c.screams ? `freeze the sitter. ${c.screams} left` : 'none left' }] });
    }
    function sitterScreen(c) {
      const key = carry ? 'carry' : 'free'; if (c.ui === key) return; c.ui = key;
      ctx.screen(c.seat, { kind: 'stick', hint: carry ? 'Walk to the playpen' : 'Catch the babies', buttons: [{ label: carry ? 'CARRYING' : 'GRAB', sub: carry ? 'walk to the playpen' : 'the baby next to you' }] });
    }

    function startRound() {
      round++; phase = 'intro'; pt = INTRO; clock = CLOCK; freeze = 0; deaf = 0; carry = null;
      sitter = house ? null : order[(round - 1) % n];
      const bs = Cs.filter(c => c !== sitter); need = bs.length >= 2 ? 3 : 2; REACH = reachFor(bs.length);
      for (const c of Cs) Object.assign(c, { sitter: c === sitter, held: false, pen: false, climb: 0, wig: 0, screams: SCREAMS, cool: 0, vx: 0, vz: 0, ui: '', botGoal: null, botT: 0, touch: 0, yelled: 0, safe: 0, beenIn: false }); // (touch and yelled count this round only: a baby who did nothing took its share of a win for what it did rounds ago)
      bs.forEach((c, k) => { const a = -PI / 2 + (k + 0.5) / bs.length * PI * 2, r = 3.2; c.x = PEN.x + Math.cos(a) * r * 1.3; c.z = PEN.z + Math.sin(a) * r * 0.85; c.h = Math.atan2(c.x - PEN.x, c.z - PEN.z); });
      Object.assign(sit, { x: 0, z: Z1 - 0.6, h: PI, vx: 0, vz: 0, cool: 0, botT: 0, tgt: null });
      for (const t of Th) { t.p = 0; t.done = false; t.by = null; fillTo(t); t.fillM.color.set(0xff6aa8); }
      for (const c of Cs) {
        c.ch.root.scale.setScalar(c.sitter ? 1.5 : 1.05); c.diaper.visible = c.pin.visible = !c.sitter; c.apron.visible = c.sitter;
        c.tag.position.y = c.sitter ? c.ch.height + 0.35 : c.ch.height * 0.62 + 0.9; c.tag.scale.set(1.6 * 1.7 * (c.sitter ? 0.77 : 1.4), 0.4 * 1.7 * (c.sitter ? 0.77 : 1.4), 1);
        c.ring.scale.setScalar(c.sitter ? 0.8 : 1.3);
        if (c.sitter) { ctx.screen(c.seat, { kind: 'wait', title: 'YOU ARE THE BABYSITTER', body: 'Grab babies. Carry them to the playpen.' }); ctx.status(c.seat, { msg: 'STOP THE BABIES' }); }
        else { babyScreen(c); ctx.status(c.seat, { msg: 'TOUCH THE FORBIDDEN THINGS' }); }
      }
      el.sit.textContent = sitter ? `SITTER: ${sitter.seat.name}` : 'SITTER: A BOT'; el.sit.style.color = sitter ? ctx.color(sitter.seat) : '#FF9AC8';
      el.rnd.textContent = `ROUND ${round} / ${ROUNDS}`; el.need.textContent = `BABIES: 0 OF ${need} THINGS`;
      roster(); ctx.banner(sitter ? `${sitter.seat.name} IS THE SITTER` : 'A BOT IS THE SITTER', `Babies: get into ${need} of the 5 things`, TEST ? 0.8 : 2.6);
      ctx.brief({ title: sitter ? `${sitter.seat.name} IS THE SITTER` : 'A BOT IS THE SITTER', text: `Everyone else is a baby. Babies win by getting into ${need} things.`, each: s => sitter && s === sitter.seat ? { title: 'YOU ARE THE SITTER', body: 'Keep the babies away from the 5 things.\n\nStick: walk\nGRAB: pick up a baby, carry it to the playpen\nA baby\'s SCREAM: you freeze' } : { title: 'YOU ARE A BABY', body: 'Crawl to the outlet, liquor, toilet, dog bowl or stairs. Stay there.\n\nSCREAM: freeze the sitter\nCLIMB: mash it to leave the pen' } });
    }
    function go() { phase = 'play'; say(pickOf(SAY.start)); ctx.tone({ type: 'triangle', f0: 520, f1: 780, dur: 0.25, vol: 0.08 }); if (sitter) { sitterScreen(sitter); ctx.vibrate(sitter.seat, 200); } }
    function endRound(won) {
      phase = 'over'; wonBabies = won; pt = TEST ? 1.2 : 3.6; dropCarry(false); freeze = 0;
      const bs = babies();
      if (won) { for (const c of bs) if (c.touch > 0.4 || c.yelled) c.score += 3; if (sitter) sitter.take += 3; }
      else if (sitter && sitter.awake >= 0.5 * (CLOCK - clock)) sitter.score += 4; // held them off (not by being asleep the whole round)
      for (const c of bs) if (c.pen) { c.take += 1; c.jailed++; }
      for (const c of Cs) c.ch.st.move = c.sitter ? (won ? 'sulk' : 'cheer') : won ? 'cheer' : c.pen ? 'sulk' : 'stand';
      ctx.banner(won ? 'THE BABIES WIN' : 'THE SITTER WINS', won ? `${sitter ? sitter.seat.name : 'The sitter'} drinks 3` : `Still in the pen: ${bs.filter(c => c.pen).length}. They drink 1.`, pt);
      snd('bs-win', 'ding', 0.8); roster();
      for (const c of Cs) ctx.screen(c.seat, { kind: 'wait', title: c.sitter ? (won ? 'The babies win' : 'You win') : won ? 'The babies win' : 'The sitter wins', body: `${c.sitter && won ? 'Drink 3. ' : c.pen ? 'Still in the pen: drink 1. ' : ''}Your points: ${c.score}` });
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.score)), top = Cs.filter(c => c.score === best && best > 0);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: c.take, give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${c.score} pts · got into ${c.got} · ${c.yells} scream${c.yells === 1 ? '' : 's'} · penned ${c.penned} as sitter · jailed ${c.jailed}×` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'run' : 'runs'} the nursery` : 'Everybody needs a nap';
      G.done = true;
    }

    // ----- the moves -----
    const sitterAwake = () => !sitter || sitter.seat.bot || sitter.seat.on;
    function grab() {
      if (phase !== 'play' || carry || freeze > 0 || sit.cool > 0) return false;
      sit.cool = GRAB_CD;
      const b = babies().filter(c => !c.pen && !c.held && c.safe <= 0 && Math.hypot(c.x - sit.x, c.z - sit.z) < GRAB_R).sort((a, b) => Math.hypot(a.x - sit.x, a.z - sit.z) - Math.hypot(b.x - sit.x, b.z - sit.z))[0];
      if (!b) { ctx.tone({ type: 'sine', f0: 320, f1: 190, dur: 0.12, vol: 0.05 }); return false; }
      for (const t of Th) if (!t.done && Math.hypot(b.x - t.x, b.z - t.z) < TOUCH_R) t.p = Math.max(0, t.p - 0.3); // pulled off it: the sitter puts the lid back
      carry = b; b.held = true; b.wig = 0; b.vx = b.vz = 0; babyScreen(b); ctx.vibrate(b.seat, 250);
      snd('bs-grab', 'thud', 0.7); say(pickOf(SAY.grab(sitter ? sitter.seat.name : 'THE SITTER', b.seat.name)));
      if (sitter) sitterScreen(sitter);
      return true;
    }
    function dropCarry(toPen) {
      const b = carry; if (!b) return; carry = null; b.held = false;
      if (toPen) {
        b.pen = true; b.climb = 0; b.x = PEN.x + Math.max(-PEN.hw + 0.5, Math.min(PEN.hw - 0.5, sit.x - PEN.x)); b.z = PEN.z + Math.max(-PEN.hd + 0.5, Math.min(PEN.hd - 0.5, sit.z - PEN.z));
        if (sitter && sitterAwake()) { sitter.penned++; if (!b.beenIn) sitter.score += 1; } b.beenIn = true; // (a point for each different baby a round: the same baby in and out of the pen was worth 18 points a round, and only sitters ever won)
        snd('bs-pen', 'click', 0.7); say(pickOf(SAY.pen(b.seat.name))); ctx.status(b.seat, { msg: 'IN THE PEN: MASH CLIMB' });
      } else { b.x = sit.x + Math.sin(sit.h) * 0.7; b.z = sit.z + Math.cos(sit.h) * 0.7; keepIn(b, B_RAD); }
      babyScreen(b); roster(); if (sitter && phase === 'play') sitterScreen(sitter);
    }
    function scream(c) {
      if (phase !== 'play' || c.screams <= 0 || c.pen || c.cool > 0) return false;
      c.cool = 0.5; c.screams--; c.waveT = 0.8; c.wave.visible = true;
      ctx.tone({ type: 'sawtooth', f0: 1300, f1: 1900, dur: 0.5, vol: 0.07 }); ctx.tone({ type: 'square', f0: 1700, f1: 1100, dur: 0.6, vol: 0.04 });
      const d = Math.hypot(c.x - sit.x, c.z - sit.z), heard = (c.held || d < HEAR) && deaf <= 0 && freeze <= 0;
      if (heard) {
        freeze = FREEZE; c.yells++; c.yelled++; c.score += 1; if (sitter) ctx.status(sitter.seat, { msg: 'FROZEN: WAIT' }); shake = 0.35; say(pickOf(SAY.scream(c.seat.name)));
        if (carry) dropCarry(false);
        if (sitter && !sitter.seat.bot) ctx.vibrate(sitter.seat, 400);
      } else say(deaf > 0 || freeze > 0 ? `${c.seat.name} SCREAMED. THE SITTER IS NOT LISTENING.` : `${c.seat.name} SCREAMED AT NOBODY`);
      babyScreen(c); roster();
      return heard;
    }
    function keepIn(o, r) {
      for (const b of BLOCKS) { const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz), m = b.r + r; if (d < m && d > 1e-4) { o.x = b.x + dx / d * m; o.z = b.z + dz / d * m; } }
      { const dx = o.x - CABINET.x, dz = o.z - CABINET.z, ox = CABINET.hw + r - Math.abs(dx), oz = CABINET.hd + r - dz; if (ox > 0 && oz > 0) { if (ox < oz) o.x += Math.sign(dx || 1) * ox; else o.z += oz; } } // (out of the sides or the front: its back is the wall)
      o.x = Math.max(X0 + r, Math.min(X1 - r, o.x)); o.z = Math.max(Z0 + r, Math.min(Z1 - r, o.z));
    }
    // the pen's bars: inside stays inside, outside stays outside (push out along the shallow side)
    function bars(o, r, inside) {
      if (inside) { o.x = Math.max(PEN.x - PEN.hw + r, Math.min(PEN.x + PEN.hw - r, o.x)); o.z = Math.max(PEN.z - PEN.hd + r, Math.min(PEN.z + PEN.hd - r, o.z)); return; }
      const dx = o.x - PEN.x, dz = o.z - PEN.z, ox = PEN.hw + r - Math.abs(dx), oz = PEN.hd + r - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) o.x += Math.sign(dx || 1) * ox; else o.z += Math.sign(dz || 1) * oz; }
    }
    function climbOut(c) {
      c.pen = false; c.climb = 0; c.safe = SLIP; c.jailbreaks++; const dx = c.x - PEN.x, dz = c.z - PEN.z;
      if (Math.abs(dx) / PEN.hw > Math.abs(dz) / PEN.hd) c.x = PEN.x + Math.sign(dx || 1) * (PEN.hw + 0.45); else c.z = PEN.z + Math.sign(dz || 1) * (PEN.hd + 0.45);
      c.ch.st.squash = 0.8; say(pickOf(SAY.out(c.seat.name))); ctx.status(c.seat, { msg: 'TOUCH THE FORBIDDEN THINGS' }); babyScreen(c); roster(); ctx.tone({ type: 'triangle', f0: 400, f1: 900, dur: 0.2, vol: 0.07 });
    }
    function gotInto(t, who) {
      t.done = true; t.p = 1; fillTo(t); t.fillM.color.set(0xffd23a); t.wob = 1;
      for (const c of who) { c.score += 2; c.got++; }
      const names = who.map(c => c.seat.name).join(' & ') || 'A BABY';
      say(`${names} ${t.verb}`); snd('bs-got', 'ding', 0.8); shake = 0.25; roster();
      if (doneN() >= need) endRound(true);
    }

    // ----- test hooks -----
    G.place = (i, x, z) => { const c = Cs[i]; if (c.sitter) { sit.x = x; sit.z = z; sit.vx = sit.vz = 0; } else { if (c.held) dropCarry(false); if (c.pen) { c.pen = false; babyScreen(c); } c.x = x; c.z = z; c.vx = c.vz = 0; c.safe = 0; } };
    G.placeSitter = (x, z) => { sit.x = x; sit.z = z; sit.vx = sit.vz = 0; };
    G.grab = () => { sit.cool = 0; return grab(); };
    G.scream = i => { Cs[i].cool = 0; return scream(Cs[i]); };
    G.penUp = i => { const c = Cs[i]; if (c.held) dropCarry(false); c.pen = true; c.climb = 0; c.x = PEN.x; c.z = PEN.z; babyScreen(c); roster(); };
    G.fill = (k, i) => { const t = Th.find(t => t.k === k) || Th[k]; if (t && !t.done && phase === 'play') gotInto(t, i != null ? [Cs[i]] : []); };
    G.end = () => { if (phase === 'play') endRound(doneN() >= need); };
    G.unfreeze = () => { freeze = 0; deaf = 0; };
    G.deafen = s => { freeze = 0; deaf = s; };

    // ----- bots -----
    function babyBot(c, dt) {
      if (c.pen) return { x: (Math.random() - 0.5) * 0.4, y: 0, press: Math.random() < dt * 4.5 };
      if (c.held) return { x: 0, y: 0, press: Math.random() < dt * (c.screams ? 1.4 : 5) };
      const sd = Math.hypot(c.x - sit.x, c.z - sit.z), coming = freeze <= 0 && deaf <= 0 && !carry && sd < 1.9 && (sit.tgt === c || !sit.tgt); // (a person is the sitter: no target to read, so any baby that close calls it)
      if (coming && c.screams && Math.random() < dt * 3) return { x: 0, y: 0, press: true };
      c.botT -= dt;
      if (c.botT <= 0 || !c.botGoal || c.botGoal.done) {
        c.botT = 2 + Math.random() * 3;
        const open = Th.filter(t => !t.done); c.botGoal = open.sort((a, b) => (Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(a.x - sit.x, a.z - sit.z) * 0.7 - a.p * 6) - (Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(b.x - sit.x, b.z - sit.z) * 0.7 - b.p * 6))[Math.random() < 0.7 ? 0 : 1] || open[0] || null;
      }
      const g = c.botGoal; if (!g) return { x: 0, y: 0, press: false };
      let dx = g.x - c.x, dz = g.z - c.z; const d = Math.hypot(dx, dz);
      if (d < 0.95) return { x: 0, y: 0, press: false };
      dx /= d; dz /= d;
      [dx, dz] = around(c, dx, dz, d);
      [dx, dz] = skirt(c, dx, dz, d);
      return { x: dx, y: -dz, press: false };
    }
    // past a piece of furniture in the way: on the side it sticks out least, or the room side when it stands at the wall
    function skirt(o, dx, dz, d) {
      for (const b of FURN) {
        const bx = b.x - o.x, bz = b.z - o.z, on = bx * dx + bz * dz; if (on < 0 || on > d - 0.6 || on > b.r + 1.1) continue; // behind us, or it is where we are going
        if (Math.abs(bx * dz - bz * dx) > b.r + B_RAD + 0.05) continue;
        const s = b.z < -4.5 ? (dx < 0 ? 1 : -1) : bx * dz - bz * dx > 0 ? -1 : 1, x = dx * 0.35 + dz * s, z = dz * 0.35 - dx * s, l = Math.hypot(x, z); return [x / l, z / l];
      }
      return [dx, dz];
    }
    // steer round the playpen: when it is between us and the goal, make for the corner that starts the shortest way round
    function around(o, dx, dz, d) {
      const hw = PEN.hw + 0.6, hd = PEN.hd + 0.6;
      const cut = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0); for (let q = 0.2; q < l; q += 0.2) if (Math.abs(x0 + (x1 - x0) * q / l - PEN.x) < hw - 0.1 && Math.abs(z0 + (z1 - z0) * q / l - PEN.z) < hd - 0.1) return true; return false; };
      const gx = o.x + dx * d, gz = o.z + dz * d; if (!cut(o.x, o.z, gx, gz)) return [dx, dz];
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => ({ x: PEN.x + sx * (hw + 0.1), z: PEN.z + sz * (hd + 0.1) }));
      const to = C.map(c => cut(c.x, c.z, gx, gz) ? 99 : Math.hypot(gx - c.x, gz - c.z)); // from each corner to the goal: straight, or along the bars to the next corner first
      for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) for (const j of [(i + 1) % 4, (i + 3) % 4]) to[i] = Math.min(to[i], to[j] + Math.hypot(C[i].x - C[j].x, C[i].z - C[j].z));
      let best = null, bl = 1e9; C.forEach((c, i) => { const l = Math.hypot(c.x - o.x, c.z - o.z); if (l < 0.25) return; const t = l + to[i] + (cut(o.x, o.z, c.x, c.z) ? 50 : 0); if (t < bl) { bl = t; best = [(c.x - o.x) / l, (c.z - o.z) / l]; } });
      return best || [dx, dz];
    }
    function sitterBot(dt) {
      if (carry) { const dx = PEN.x - sit.x, dz = PEN.z - sit.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: false }; }
      sit.botT -= dt;
      if (sit.botT <= 0 || !sit.tgt || sit.tgt.pen || sit.tgt.held) {
        sit.botT = 1.2;
        const free = babies().filter(c => !c.pen && !c.held && c.safe <= 0.3);
        // the baby most worth stopping: close to a thing that is filling, and not too far away
        sit.tgt = free.sort((a, b) => worth(b) - worth(a))[0] || null;
      }
      const t = sit.tgt;
      if (!t) { // every baby is in the pen: a round of the room, like a tired sitter (it used to stand at the bars and take each one straight back)
        if (sit.botT > 1.1 || !sit.walk) sit.walk = sit.walk && Math.hypot(sit.walk.x - sit.x, sit.walk.z - sit.z) > 1.8 ? sit.walk : Th[Math.floor(Math.random() * Th.length)];
        const wx = sit.walk.x - sit.x, wz = sit.walk.z - sit.z, d = Math.hypot(wx, wz) || 1; if (d < 1.6) return { x: 0, y: 0, press: false };
        const [dx, dz] = around(sit, wx / d, wz / d, d); return { x: dx * 0.55, y: -dz * 0.55, press: false };
      }
      const ax = t.x - sit.x, az = t.z - sit.z, d = Math.hypot(ax, az) || 1, [dx, dz] = around(sit, ax / d, az / d, d); // (it used to walk into the bars and stand there when the baby was behind the pen)
      return { x: dx * Math.min(1, d), y: -dz * Math.min(1, d), press: d < GRAB_R * 0.9 };
    }
    const worth = c => { let best = 0; for (const t of Th) if (!t.done) { const d = Math.hypot(c.x - t.x, c.z - t.z); best = Math.max(best, (d < TOUCH_R ? 3 + t.p * 4 : 2 / (1 + d))); } return best - Math.hypot(c.x - sit.x, c.z - sit.z) * 0.15; };

    const shot = framer(camera, { pitch: 1.02, side: 0.95, top: 0.72, bottom: 0.95, out: 3.5, into: 1, pan: 2.4, max: 24 });
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) go(); }
      else if (phase === 'play') { clock -= dt; if (clock <= 0) { clock = 0; endRound(false); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      if (G.done) return;
      const playing = phase === 'play';
      if (freeze > 0) { freeze -= dt; if (freeze <= 0) { freeze = 0; deaf = DEAF; if (sitter) ctx.status(sitter.seat, { msg: 'STOP THE BABIES' }); } } else if (deaf > 0) deaf = Math.max(0, deaf - dt);

      // the sitter
      if (playing) {
        if (sitter && sitterAwake()) sitter.awake += dt;
        const human = sitter && !sitter.seat.bot && sitter.seat.on, k = human ? ctx.ctl(sitter.seat) : null, b = human ? null : sitterBot(dt); if (human) sit.tgt = null;
        const sx = k ? k.x : b.x, sy = k ? k.y : b.y, press = k ? k.pressed(0) : b.press;
        sit.cool -= dt;
        if (freeze > 0) { sit.vx = sit.vz = 0; }
        else {
          const sp = (carry ? WALK_LOADED : WALK) * (human ? 1 : botPace(babies().length)); sit.vx += (sx * sp - sit.vx) * Math.min(1, dt * 9); sit.vz += (-sy * sp - sit.vz) * Math.min(1, dt * 9);
          if (Math.hypot(sx, sy) > 0.15) sit.h = Math.atan2(sx, -sy);
          if (press) grab();
        }
        sit.x += sit.vx * dt; sit.z += sit.vz * dt; keepIn(sit, S_RAD); bars(sit, S_RAD, false);
        if (carry && inPen(sit.x, sit.z, S_RAD + 0.35)) dropCarry(true);
        if (sitter) sitterScreen(sitter);
      } else { sit.vx *= 0.85; sit.vz *= 0.85; }
      const sch = sitter ? sitter.ch : houseCh;
      if (sch) {
        sch.root.position.set(sit.x, 0, sit.z); sch.root.rotation.y = sit.h;
        sch.st.move = phase === 'over' ? (wonBabies ? 'sulk' : 'cheer') : freeze > 0 ? 'panic' : carry ? 'carry' : Math.hypot(sit.vx, sit.vz) > 0.4 ? 'run' : 'stand'; sch.st.rate = 10; sch.update(T, dt);
        if (freeze > 0) sch.root.rotation.y = sit.h + Math.sin(T * 30) * 0.12;
      }

      // the babies
      for (const c of Cs) {
        if (c.sitter) continue;
        const k = ctx.ctl(c.seat), b = c.seat.bot && playing ? babyBot(c, dt) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, press = playing && (b ? b.press : k.pressed(0));
        c.cool -= dt; c.safe -= dt;
        if (!playing) { c.vx = c.vz = 0; }
        else if (c.held) {
          // (a scream the sitter cannot hear yet is not spent on it: the button is WIGGLE until they can)
          if (press) { if (c.screams && deaf <= 0) scream(c); else if (++c.wig >= WIGGLE_N) { say(pickOf(SAY.wiggle(c.seat.name))); dropCarry(false); c.safe = SLIP; } }
        } else {
          if (press) { if (c.pen) { c.climb++; if (c.climb >= CLIMB_N) climbOut(c); } else scream(c); }
          if (c.pen) c.climb = Math.max(0, c.climb - CLIMB_DECAY * dt);
          const sp = c.pen ? PEN_CRAWL : CRAWL; c.vx += (sx * sp - c.vx) * Math.min(1, dt * 8); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * 8);
          if (Math.hypot(sx, sy) > 0.15) c.h = Math.atan2(sx, -sy);
          c.x += c.vx * dt; c.z += c.vz * dt; keepIn(c, B_RAD); bars(c, B_RAD, c.pen);
        }
        babyScreen(c);
      }
      // babies bump apart (not the one being carried)
      const loose = Cs.filter(c => !c.sitter && !c.held);
      for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) { const a = loose[i], b = loose[j]; if (a.pen !== b.pen) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < B_RAD * 2 && d > 1e-3) { const p = (B_RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // the sitter shoves loose babies out of the way a little
      if (playing) for (const c of loose) if (!c.pen) { const dx = c.x - sit.x, dz = c.z - sit.z, d = Math.hypot(dx, dz), m = B_RAD + S_RAD; if (d < m && d > 1e-3) { c.x = sit.x + dx / d * m; c.z = sit.z + dz / d * m; keepIn(c, B_RAD); } }

      // the forbidden things fill while babies sit at them, and stop while the sitter stands guard
      if (playing) for (const t of Th) {
        if (t.done) continue;
        const at = loose.filter(c => !c.pen && Math.hypot(c.x - t.x, c.z - t.z) < TOUCH_R);
        t.guard = Math.hypot(sit.x - t.x, sit.z - t.z) < GUARD_R && freeze <= 0;
        if (at.length && !t.guard) { t.p = Math.min(1, t.p + dt / REACH * Math.min(1.5, 1 + (at.length - 1) * 0.25)); for (const c of at) c.touch += dt; t.by = at; }
        else if (t.guard) t.p = Math.max(0, t.p - dt * 0.12); // the sitter tidies up
        else if (!at.length) t.p = Math.max(0, t.p - dt * 0.04);
        fillTo(t); t.fillM.color.set(t.guard && at.length ? 0x9a8aa0 : 0xff6aa8);
        if (t.p >= 1) { gotInto(t, at); if (phase !== 'play') break; }
      }
      for (const t of Th) { if (t.wob > 0) { t.wob = Math.max(0, t.wob - dt * 1.5); t.g.scale.setScalar(1 + Math.sin(t.wob * 18) * 0.08 * t.wob); } t.fillM.opacity = t.done ? 0.65 + Math.sin(T * 5) * 0.3 : 0.9; }

      // draw the babies: crawling on all fours, or held up over the sitter's shoulder
      for (const c of Cs) {
        if (c.sitter) { c.waveT = 0; c.wave.visible = false; continue; }
        const ch = c.ch, mv = Math.hypot(c.vx, c.vz) > 0.25;
        if (c.held) {
          ch.st.move = 'panic'; ch.update(T, dt);
          ch.root.position.set(sit.x - Math.sin(sit.h) * 0.1, 1.95 + Math.sin(T * 12) * 0.05, sit.z - Math.cos(sit.h) * 0.1); ch.root.rotation.y = sit.h + PI / 2;
          ch.body.rotation.z = PI / 2 * 0.9; ch.body.rotation.x = 0;
        } else {
          ch.st.move = phase === 'over' ? ch.st.move : mv ? 'run' : 'stand'; ch.st.rate = 13;
          ch.update(T, dt);
          if (ch.st.move === 'run' || ch.st.move === 'stand') { ch.body.rotation.x += 1.0; ch.body.position.y -= ch.hip * 0.5; ch.body.rotation.z = 0; } // on all fours
          else ch.body.rotation.z = 0;
          ch.root.position.set(c.x, c.pen ? 0.08 : 0, c.z); ch.root.rotation.y = c.h; c.ring.visible = !(c.safe > 0 && Math.sin(T * 28) > 0); // (its ring blinks while it cannot be grabbed)
        }
        if (c.waveT > 0) { c.waveT -= dt; const k = 1 - c.waveT / 0.8; c.wave.position.set(ch.root.position.x, 0.4, ch.root.position.z); c.wave.scale.setScalar(0.4 + k * 2.6); c.wave.material.opacity = 0.8 * (1 - k); c.wave.visible = c.waveT > 0; }
      }
      waveM.opacity = 0.8; // (one material for every ring: the last one drawn decides, which is fine for a flash)

      // the HUD
      const hk = Th.map(t => (t.done ? 'D' : t.guard ? 'G' : '') + Math.round(t.p * 20)).join() + '|' + Math.ceil(clock) + phase + (freeze > 0 ? 'F' : '');
      if (hk !== lastHud) {
        lastHud = hk;
        Th.forEach((t, i) => { const e = el.things[i]; e.classList.toggle('done', t.done); e.classList.toggle('guard', t.guard && !t.done); e.querySelector('u i').style.width = Math.round(t.p * 100) + '%'; });
        const s = Math.ceil(clock); el.clk.textContent = phase === 'intro' ? 'GET READY' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.clk.classList.toggle('hot', playing && clock < 10);
        el.need.textContent = `BABIES: ${doneN()} OF ${need} THINGS`; hud.classList.toggle('frozen', freeze > 0);
      }

      // the camera: as close as it can stand with the sitter and every baby in the picture
      shake = Math.max(0, shake - dt * 1.4); shot.clear();
      for (const t of Th) shot.add(t.x + Math.sign(t.x) * 0.9, 0, t.z + (t.z > 0 ? 1.2 : 0)); // (and all five forbidden things: that is what everybody steers by)
      for (const c of Cs) { shot.add(c.x - 1, 0, c.z + 0.8); shot.add(c.x + 1, c.sitter ? 3.7 : 1.6, c.z); }
      if (house) shot.add(sit.x, 3.7, sit.z);
      shot.aim(dt, { near: 18.5, far: 40, cx: 1.2, cz0: -1, cz1: 1, shake });
    };
    G.dispose = () => { for (const c of Cs) c.ch.dispose(); if (houseCh) houseCh.dispose(); for (const t of Th) t.fill.geometry.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
