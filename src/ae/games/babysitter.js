// ---------- BABYSITTER: one friend is the sitter, everyone else is a baby, and the nursery is full of things babies want ----------
// Angled top-down on a pastel nursery made of felt. Babies crawl for five forbidden things (the outlet, the liquor cabinet, the
// toilet, the dog's bowl, the stairs): sit at one long enough and you get into it. The sitter GRABs babies, carries them to the
// playpen and drops them in. A baby has three SCREAMs a round: close enough to hear it, the sitter freezes with their hands on
// their ears (and puts down whoever they were carrying). In the playpen, mash CLIMB to get out; a friend at the bars pulls.
// Getting into a thing also changes the round (EFFECTS): a power cut, tipsy babies, the dog awake, a flooded floor, a loose
// playpen. Babies get into three things (two if there is only one baby) before the clock runs out, or the sitter wins the
// round. A new sitter every round. No physics engine: everyone is a circle, the playpen is a box.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, X0 = -9.4, X1 = 9.4, Z0 = -6, Z1 = 5.4;
const PEN = { x: 0, z: 0.2, hw: 1.55, hd: 1.35 }; // the playpen: centre and half sizes
const B_RAD = 0.38, S_RAD = 0.5, B_SIZE = 1.3, S_SIZE = 1.8, CRAWL = 2.9, PEN_CRAWL = 1.4, WALK = 5.2, WALK_LOADED = 4.6;
const GRAB_R = 1.35, GRAB_CD = 0.45, SLIP = 1.3, SCREAMS = 3, HEAR = 5.5, FREEZE = 1.6;
const CLIMB_DECAY = 0.9, HELP = 3.5, WIGGLE_N = 8, TOUCH_R = 1.35, GUARD_R = 1.8;
const POWER = 7, TIPSY = 10, DOG = 12, FLOOD = { x: -6.3, z: 2.9, r: 3.1 };
// The odds, by how many babies are awake (1 to 6). reach: seconds one baby needs at a thing. pull: how much of a bar the sitter
// undoes by pulling a baby off it. climb: presses to get out of the playpen. deaf: seconds after a scream in which the sitter
// hears no other. pace: how fast a person walks as the sitter; bot: the same for a sitter nobody plays (it never dawdles or
// misjudges, so it is slower). Set by playing hundreds of rounds with made-up people: either side wins between a third and two thirds of
// them, whatever the number. A little goes a long way: a tenth more reach can turn half the rounds around.
const ODDS = [
  { reach: 2.1, pull: 0, climb: 5, deaf: 2.2, pace: 0.61, bot: 0.66 },
  { reach: 6.8, pull: 0.2, climb: 12, deaf: 2.4, pace: 1, bot: 0.7 },
  { reach: 10, pull: 0.25, climb: 13, deaf: 2.8, pace: 1, bot: 0.74 },
  { reach: 13.7, pull: 0.25, climb: 16, deaf: 3.2, pace: 1, bot: 0.78 },
  { reach: 16, pull: 0.3, climb: 20, deaf: 3.7, pace: 1, bot: 0.82 },
  { reach: 17.7, pull: 0.3, climb: 23, deaf: 4.2, pace: 1, bot: 0.8 },
];
const THINGS = [
  { k: 'outlet', name: 'THE OUTLET', icon: '🔌', x: -6.2, z: -5.25, verb: 'licked THE OUTLET' },
  { k: 'liquor', name: 'THE LIQUOR CABINET', icon: '🥃', x: 5.6, z: -5.1, verb: 'got into THE LIQUOR CABINET' },
  { k: 'dog', name: 'THE DOG BOWL', icon: '🐶', x: 8.5, z: -0.6, verb: 'ate out of THE DOG BOWL' },
  { k: 'stairs', name: 'THE STAIRS', icon: '🪜', x: 7.2, z: 4.3, verb: 'found THE STAIRS' },
  { k: 'toilet', name: 'THE TOILET', icon: '🚽', x: -7.6, z: 3.9, verb: 'went swimming in THE TOILET' },
];
// what getting into a thing does to the rest of the round (the babies chose it, so it is always bad news for the sitter)
const EFFECTS = {
  outlet: ['POWER CUT', 'the sitter walks slower'], liquor: ['TIPSY BABIES', 'the babies crawl faster'],
  dog: ['THE DOG IS UP', 'it stops the sitter'], stairs: ['THE PLAYPEN SPRANG OPEN', 'climbing out is faster now'], toilet: ['THE BATHROOM FLOODED', 'the sitter slips there'],
};
// furniture that is in everyone's way: circles (x, z, r)
const DOG_BED = { x: 8.75, z: -1.75, r: 0.55 }; // (the dog lies here until somebody wakes it)
const BLOCKS = [{ x: -8.3, z: -1.4, r: 0.85 }, { x: -2.6, z: -5.2, r: 0.9 }, { x: 2.2, z: 4.6, r: 0.7 }, { x: 4.6, z: 1.6, r: 0.55 }, { x: -4.4, z: 1.9, r: 0.5 },
  { x: -7.6, z: 3.9, r: 0.36 }, { x: -7.6, z: 3.4, r: 0.4 }, { x: 8.5, z: -0.6, r: 0.3 }, { x: 8.9, z: -5.5, r: 0.6 }, DOG_BED]; // (the toilet and its tank, the bowl, the teddy, the dog)
const FURN = [...BLOCKS, { x: 5.6, z: -5.4, r: 0.95 }];
const CABINET = { x: 5.6, z: -5.4, hw: 0.9, hd: 0.42 }; // the liquor cabinet is a box: babies went inside it, where nobody could see them
const SAY = {
  grab: (s, b) => [`${s} GRABBED ${b}`, `${b} IS GOING IN THE PEN`, `GOTCHA, ${b}`, `${s} SCOOPED UP ${b}`],
  pen: b => [`${b} IS IN BABY JAIL`, `${b}: TIME OUT`, `${b} IS BEHIND BARS`],
  out: b => [`${b} BROKE OUT`, `${b} CLIMBED THE BARS`, `JAILBREAK: ${b}`],
  scream: b => [`${b} SCREAMED`, `WAAAAAH (${b})`, `${b} HIT THE HIGH NOTE`, `${b} USED SCREAM`],
  help: (h, b) => [`${h} BUSTED ${b} OUT`, `${h} PULLED ${b} OVER THE BARS`],
  wiggle: b => [`${b} WIGGLED FREE`, `${b} SLIPPED OUT`],
  start: ['NAP TIME IS OVER', 'THE PARENTS JUST LEFT', 'SOMEBODY FIND THE MONITOR', 'WHO GAVE THEM SUGAR'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const inPen = (x, z, m = 0) => Math.abs(x - PEN.x) < PEN.hw + m && Math.abs(z - PEN.z) < PEN.hd + m;

export default {
  id: 'babysitter', title: 'BABYSITTER', color: '#FF9AC8', phoneBg: '#1A0E16', music: 'queso', musicVol: 0.4,
  tagline: 'One sitter. Six babies. Five things they really should not touch.',
  tags: ['Top-down', 'One sitter vs the babies', 'A sitter each round'],
  story: 'The babies want to touch everything they should not. One of you must stop them.',
  how: ['BABIES: crawl to a forbidden thing and stay until its bar is full.', 'Babies win if they get into enough things in time.', 'THE SITTER: GRAB a baby and carry it to the playpen.', 'Sitter close? SCREAM to freeze them. In the pen? Mash CLIMB. Friends at the bars help.'],
  phone: 'BABY\nStick: crawl\nSCREAM: freeze the sitter (3 a round)\nCLIMB: mash it to leave the pen\n\nSITTER\nStick: walk\nGRAB: pick up a baby',
  drinks: 'Babies win: the sitter drinks 3. Still in the pen at the end: drink 1. Most points hands out 2.',
  wins: 'Most points. Babies score for forbidden things and freeing friends, the sitter for penning them.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('bsr', Math.min(n, 3)))), CLOCK = Math.max(10, ctx.opt('bst', 75)), INTRO = TEST ? 0.8 : 2.6;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x4a2d47);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 90);
    const hemi = new THREE.HemisphereLight(0xfff4fa, 0xa98aa0, 1.75); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe9c4, 2); sun.position.set(-7, 17, 7); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 50 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['bs-grab', 'kenney-impact/impactSoft_medium_001.ogg'], ['bs-pen', 'kenney-interface/drop_002.ogg'], ['bs-got', 'kenney-interface/confirmation_002.ogg'], ['bs-win', 'kenney-jingles/jingles_PIZZI04.ogg'], ['bs-lose', 'kenney-jingles/jingles_PIZZI02.ogg'], ['bs-spill', 'kenney-impact/impactGlass_light_001.ogg'], ['bs-off', 'kenney-interface/switch_004.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.7) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the nursery: a felt floor and rug, two cut-away walls, furniture, the playpen -----
    // The floor is one picture (64 dots a unit), so everything lying flat on it costs no draw calls of its own.
    const canvasMap = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const speck = (x, n, w, h, cols) => { for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.1 + Math.random() * 0.18; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2); } x.globalAlpha = 1; };
    const stitch = (x, col, w = 4) => { x.strokeStyle = col; x.lineWidth = w; x.setLineDash([12, 9]); x.stroke(); x.setLineDash([]); };
    {
      const FX0 = -11, FZ0 = -7, FW = 22, FD = 15, U = 64, tint = ['#FFB3C9', '#FFE08A', '#A8E6B8', '#A9DCF5', '#D3BBFF'];
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(FW, FD)), keep(new THREE.MeshStandardMaterial({ map: canvasMap(FW * U, FD * U, (x, w, h) => {
        const X = v => (v - FX0) * U, Z = v => (v - FZ0) * U, box = (x0, z0, x1, z1, r) => { x.beginPath(); x.roundRect(X(x0), Z(z0), (x1 - x0) * U, (z1 - z0) * U, r * U); };
        x.fillStyle = '#F2D9B4'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < FD * 2; i++) { x.fillStyle = i % 2 ? '#EBCFA6' : '#F6E0BF'; x.fillRect(0, i * U / 2, w, U / 2 - 2); for (let k = 0; k < 6; k++) { x.fillStyle = '#D9B98C'; x.fillRect(((i * 0.37 + k * 0.23) % 1) * w, i * U / 2, 2, U / 2); } } // boards
        speck(x, 9000, w, h, ['#CFAE80', '#FFF1DA', '#C49F70']);
        // the bathroom corner's tiles, the dog's mat, the landing at the top of the stairs
        x.save(); box(X0 - 0.8, 1.9, -5.7, 7, 0.1); x.clip(); for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) { x.fillStyle = (a + b) % 2 ? '#DDF1FA' : '#A9D6EA'; x.fillRect(X(X0 - 0.8 + a * 0.5), Z(1.9 + b * 0.5), U / 2 - 1, U / 2 - 1); } x.restore(); box(X0 - 0.8, 1.9, -5.7, 7, 0.1); x.strokeStyle = '#8BBBD0'; x.lineWidth = 6; x.stroke();
        x.beginPath(); x.ellipse(X(8.55), Z(-1.15), 1.35 * U, 1.75 * U, 0, 0, 7); x.fillStyle = '#C96F5E'; x.fill(); x.beginPath(); x.ellipse(X(8.55), Z(-1.15), 1.15 * U, 1.55 * U, 0, 0, 7); stitch(x, '#FFE3C4');
        box(5.7, 2.9, 8.9, 5.9, 0.3); x.fillStyle = '#B9A2E6'; x.fill(); box(5.85, 3.05, 8.75, 5.75, 0.24); stitch(x, '#F1E8FF');
        // the play mat round the playpen: foam squares with letters, slotted into each other
        const M = 1.5, L0 = PEN.x - M * 3.5, L1 = PEN.z - M * 2.5; let l = 0; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${U * 0.95}px "Trebuchet MS", sans-serif`;
        box(L0 - 0.1, L1 - 0.02, L0 + M * 7 + 0.1, L1 + M * 5 + 0.16, 0.2); x.fillStyle = '#7A5A7A55'; x.fill();
        for (let b = 0; b < 5; b++) for (let a = 0; a < 7; a++) { const c = tint[(a * 2 + b * 3) % 5]; box(L0 + a * M, L1 + b * M, L0 + (a + 1) * M, L1 + (b + 1) * M, 0.06); x.fillStyle = c; x.fill(); }
        for (let b = 0; b < 5; b++) for (let a = 0; a < 7; a++) { const cx = L0 + (a + 0.5) * M, cz = L1 + (b + 0.5) * M; x.fillStyle = tint[(a * 2 + b * 3) % 5]; for (const [p, q, k] of [[0.5, 0, a < 6], [0, 0.5, b < 4]]) if (k) { x.beginPath(); x.arc(X(cx + p * M * 1.1), Z(cz + q * M * 1.1), 0.17 * U, 0, 7); x.fill(); } if (Math.abs(cx - PEN.x) < 1.6 && Math.abs(cz - PEN.z) < 1.6) continue; x.fillStyle = '#FFFFFFB0'; x.fillText('ABCDEFGHIJKLMNOPQRSTUVWXYZ'[l++ % 26], X(cx), Z(cz) + 4); }
        speck(x, 5000, w, h, ['#FFFFFF', '#8A6A7A']);
        // the sun through the window, and the walls' soft shade
        x.globalCompositeOperation = 'soft-light'; x.fillStyle = '#FFF6B8'; for (const q of [0, 1.35]) { x.beginPath(); x.moveTo(X(-0.4 + q), Z(-6)); x.lineTo(X(0.8 + q), Z(-6)); x.lineTo(X(2.4 + q), Z(-2.6)); x.lineTo(X(1.2 + q), Z(-2.6)); x.fill(); } x.globalCompositeOperation = 'source-over';
        for (const [x0, z0, x1, z1] of [[0, FZ0 + 0.4, 0, FZ0 + 2.2], [X0 - 0.6, 0, X0 + 1, 0], [X1 + 0.6, 0, X1 - 1, 0]]) { const g = x.createLinearGradient(x0 ? X(x0) : 0, z0 ? Z(z0) : 0, x1 ? X(x1) : 0, z1 ? Z(z1) : 0); g.addColorStop(0, '#5A2F5588'); g.addColorStop(1, '#5A2F5500'); x.fillStyle = g; if (z0) x.fillRect(0, 0, w, Z(z1)); else x.fillRect(Math.min(X(x0), X(x1)), 0, Math.abs(x1 - x0) * U, h); }
      }), roughness: 1 })));
      floor.rotation.x = -PI / 2; floor.position.set(FX0 + FW / 2, 0, FZ0 + FD / 2); floor.receiveShadow = true; scene.add(floor);
      // the rest of the house, past the walls: a plain dark carpet (it was a black hole at both sides and the bottom)
      const past = new THREE.Mesh(keep(new THREE.PlaneGeometry(80, 60)), keep(new THREE.MeshBasicMaterial({ color: 0x6b4468 }))); past.rotation.x = -PI / 2; past.position.y = -0.06; scene.add(past);
      const paper = new THREE.Mesh(keep(new THREE.PlaneGeometry(X1 - X0 + 1.2, 3.4)), keep(new THREE.MeshStandardMaterial({ map: canvasMap(1024, 176, (x, w, h) => {
        for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#F9C3D6' : '#FFD6E4'; x.fillRect(i * w / 40, 0, w / 40 + 1, h); }
        x.fillStyle = '#FFFFFFB0'; for (let i = 0; i < 40; i++) for (let k = 0; k < 3; k++) { x.beginPath(); x.arc((i + 0.5) * w / 40, 16 + k * 36 + (i % 2) * 18, 4, 0, 7); x.fill(); }
        x.fillStyle = '#FFF3F8'; x.fillRect(0, h * 0.66, w, h); x.fillStyle = '#EBA9C4'; x.fillRect(0, h * 0.66, w, 5); for (let i = 0; i < 26; i++) { x.strokeStyle = '#F3CBDB'; x.lineWidth = 3; x.strokeRect(i * w / 26 + 6, h * 0.74, w / 26 - 12, h * 0.18); }
      }), roughness: 1 }))); paper.position.set(0, 1.7, Z0 - 0.59); paper.receiveShadow = true; scene.add(paper);
      const room = new THREE.Group(), W = 0xf7b9cf, Wd = 0xe093b2;
      // back wall, two low side walls with a white cap, and a skirting; the front is cut away for the camera
      room.add(P(new THREE.BoxGeometry(X1 - X0 + 2, 3.4, 0.4), W, [0, 1.7, Z0 - 0.8]), P(new THREE.BoxGeometry(X1 - X0 + 1.2, 0.22, 0.08), 0xffffff, [0, 0.11, Z0 - 0.55]), P(new THREE.BoxGeometry(X1 - X0 + 2, 0.16, 0.6), 0xffffff, [0, 3.46, Z0 - 0.8]));
      for (const sx of [-1, 1]) { const wx = sx < 0 ? X0 - 0.8 : X1 + 0.8; room.add(P(new THREE.BoxGeometry(0.4, 1.3, Z1 - Z0 + 3), W, [wx, 0.65, (Z0 + Z1) / 2 + 0.9]), P(new THREE.BoxGeometry(0.56, 0.14, Z1 - Z0 + 3), 0xffffff, [wx, 1.36, (Z0 + Z1) / 2 + 0.9]), P(new THREE.BoxGeometry(0.08, 0.22, Z1 - Z0 + 3), Wd, [wx - sx * 0.24, 0.11, (Z0 + Z1) / 2 + 0.9])); }
      const flag = [0xffd23a, 0x8fe3b0, 0x9fd8e8, 0xc9a8ff, 0xff9a8a];
      for (let i = 0; i < 22; i++) room.add(P(new THREE.ConeGeometry(0.28, 0.55, 3), flag[i % 5], [X0 + 0.4 + i * 0.86, 2.85, Z0 - 0.5], { r: [PI, 0, 0], s: [1, 1, 0.25] }));
      // the window with clouds and curtains
      room.add(P(new THREE.BoxGeometry(2.6, 1.5, 0.1), 0xbfe8ff, [1.4, 1.9, Z0 - 0.56]), P(new THREE.BoxGeometry(2.9, 0.14, 0.3), 0xffffff, [1.4, 1.1, Z0 - 0.48]), P(new THREE.BoxGeometry(0.08, 1.5, 0.14), 0xffffff, [1.4, 1.9, Z0 - 0.52]), P(new THREE.SphereGeometry(0.3, 8, 6), 0xffffff, [0.9, 2.1, Z0 - 0.5], { s: [1.6, 0.8, 0.3] }), P(new THREE.SphereGeometry(0.25, 8, 6), 0xffffff, [2, 1.8, Z0 - 0.5], { s: [1.6, 0.8, 0.3] }));
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) room.add(P(new THREE.CylinderGeometry(0.13, 0.17, 1.8, 7), i % 2 ? 0xffe08a : 0xffd05a, [1.4 + sx * (1.45 + i * 0.2), 1.85, Z0 - 0.42]));
      // crib against the back wall (in the way)
      { const cx = -2.6, cz = -5.2; room.add(P(new THREE.BoxGeometry(2, 0.3, 1.2), 0xffffff, [cx, 0.6, cz]), P(new THREE.BoxGeometry(1.9, 0.2, 1.1), 0xc9e8ff, [cx, 0.8, cz])); for (let i = 0; i < 9; i++) room.add(P(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), 0xffffff, [cx - 0.9 + i * 0.225, 1.1, cz + 0.58]), P(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), 0xffffff, [cx - 0.9 + i * 0.225, 1.1, cz - 0.58])); room.add(P(new THREE.BoxGeometry(2.05, 0.08, 0.08), 0xffffff, [cx, 1.55, cz + 0.58]), P(new THREE.BoxGeometry(2.05, 0.08, 0.08), 0xffffff, [cx, 1.55, cz - 0.58])); for (const sx of [-1, 1]) room.add(P(new THREE.BoxGeometry(0.1, 1.6, 0.1), 0xffffff, [cx + sx * 1, 0.8, cz + 0.58]), P(new THREE.BoxGeometry(0.1, 1.6, 0.1), 0xffffff, [cx + sx * 1, 0.8, cz - 0.58])); }
      // toy box on the left wall
      room.add(P(new THREE.BoxGeometry(1.2, 0.9, 1.6), 0x8fe3b0, [-8.3, 0.45, -1.4]), P(new THREE.BoxGeometry(1.3, 0.14, 1.7), 0x5fc890, [-8.3, 0.95, -1.4]), P(new THREE.SphereGeometry(0.25, 10, 8), 0xff6a6a, [-8.1, 1.15, -1.1]));
      // rocking chair, front
      room.add(P(new THREE.BoxGeometry(1, 0.12, 1), 0xb07a48, [2.2, 0.6, 4.6]), P(new THREE.BoxGeometry(1, 1.2, 0.12), 0xb07a48, [2.2, 1.2, 4.15], { r: [-0.15, 0, 0] }), P(new THREE.TorusGeometry(0.7, 0.05, 5, 14, PI * 0.6), 0x8a5a32, [1.75, 0.55, 4.6], { r: [0, PI / 2, PI * 1.2] }), P(new THREE.TorusGeometry(0.7, 0.05, 5, 14, PI * 0.6), 0x8a5a32, [2.65, 0.55, 4.6], { r: [0, PI / 2, PI * 1.2] }));
      // blocks and a ball out on the floor
      [[4.6, 1.6, 0xffd23a], [4.9, 1.9, 0x3aa8ff], [4.4, 1.85, 0xff6a6a]].forEach(([x, z, c], i) => room.add(P(new THREE.BoxGeometry(0.42, 0.42, 0.42), c, [x, 0.21 + (i === 2 ? 0.42 : 0), z], { r: [0, i * 0.5, 0] })));
      room.add(P(new THREE.SphereGeometry(0.45, 14, 10), 0xc9a8ff, [-4.4, 0.45, 1.9]), P(new THREE.TorusGeometry(0.45, 0.04, 5, 20), 0xffffff, [-4.4, 0.45, 1.9], { r: [PI / 2, 0.3, 0] }));
      // a teddy as big as a baby in the corner, a shelf of books, pictures, a wall clock, more toys along the walls
      room.add(P(new THREE.SphereGeometry(0.55, 12, 9), 0xb98552, [8.9, 0.5, -5.6], { s: [1, 1, 0.85] }), P(new THREE.SphereGeometry(0.42, 12, 9), 0xc79562, [8.9, 1.22, -5.5]), P(new THREE.SphereGeometry(0.18, 8, 6), 0xf0d2a8, [8.86, 1.14, -5.13], { s: [1, 0.8, 0.7] }), P(new THREE.SphereGeometry(0.06, 6, 5), 0x2a1d2a, [8.86, 1.22, -4.99]), P(new THREE.SphereGeometry(0.05, 6, 5), 0x2a1d2a, [8.72, 1.34, -5.12]), P(new THREE.SphereGeometry(0.05, 6, 5), 0x2a1d2a, [9.02, 1.34, -5.12]));
      for (const sx of [-1, 1]) room.add(P(new THREE.SphereGeometry(0.16, 8, 6), 0xb98552, [8.9 + sx * 0.33, 1.56, -5.5]), P(new THREE.SphereGeometry(0.22, 8, 6), 0xc79562, [8.9 + sx * 0.38, 0.2, -5.05], { s: [0.9, 0.9, 1.4] }), P(new THREE.ConeGeometry(0.13, 0.24, 4), 0xff6a6a, [8.9 + sx * 0.13, 0.86, -5.1], { r: [0, 0, sx * PI / 2] }));
      room.add(P(new THREE.BoxGeometry(2.4, 0.1, 0.34), 0xffffff, [-5.9, 1.75, Z0 - 0.42]));
      [0xff6a6a, 0x3aa8ff, 0xffd23a, 0x57d26b, 0xc9a8ff, 0xff9a3a, 0x3aa8ff, 0xff6fb5, 0x8fe3b0].forEach((c, i) => room.add(P(new THREE.BoxGeometry(0.15, 0.42 + (i * 7 % 3) * 0.07, 0.26), c, [-6.85 + i * 0.19, 2.04, Z0 - 0.42], { r: [0, 0, i === 8 ? -0.28 : 0] })));
      room.add(P(new THREE.SphereGeometry(0.2, 10, 8), 0xffe08a, [-4.95, 2, Z0 - 0.42]));
      [[-8.2, 2, 0xffe08a, 0xff9a8a], [3.95, 2.05, 0xa8e6b8, 0x5fc890], [7.6, 1.95, 0xc9a8ff, 0xffffff]].forEach(([x, y, a, b]) => room.add(P(new THREE.BoxGeometry(0.95, 0.85, 0.08), 0xffffff, [x, y, Z0 - 0.54]), P(new THREE.BoxGeometry(0.78, 0.68, 0.09), a, [x, y, Z0 - 0.53]), P(new THREE.SphereGeometry(0.2, 10, 8), b, [x, y - 0.03, Z0 - 0.5], { s: [1, 1, 0.25] })));
      room.add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), 0xff6a6a, [-9, 0.06, 0.55]), P(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 14), 0xffd23a, [-9, 0.16, 0.55]), P(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 14), 0x57d26b, [-9, 0.26, 0.55]), P(new THREE.SphereGeometry(0.09, 8, 6), 0x3aa8ff, [-9, 0.37, 0.55]));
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
    const ringBack = keep(new THREE.MeshBasicMaterial({ color: 0x5a3a52, transparent: true, opacity: 0.28, depthWrite: false })), ringG = keep(new THREE.RingGeometry(TOUCH_R - 0.26, TOUCH_R, 40));
    const Th = THINGS.map(d => {
      const g = new THREE.Group();
      if (d.k === 'outlet') g.add(P(new THREE.BoxGeometry(0.7, 0.9, 0.1), 0xffffff, [0, 0.7, -0.6]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [-0.14, 0.82, -0.53]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [0.14, 0.82, -0.53]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [-0.14, 0.55, -0.53]), P(new THREE.BoxGeometry(0.08, 0.2, 0.04), 0x222222, [0.14, 0.55, -0.53]), P(new THREE.BoxGeometry(0.06, 0.06, 0.8), 0xdddddd, [0.3, 0.12, -0.2], { r: [0, 0.4, 0] }), P(new THREE.BoxGeometry(0.18, 0.08, 0.3), 0xdddddd, [0.45, 0.1, 0.15]));
      else if (d.k === 'liquor') { g.add(P(new THREE.BoxGeometry(1.8, 1.7, 0.8), 0x8a5a32, [0, 0.85, -0.3]), P(new THREE.BoxGeometry(0.82, 1.4, 0.06), 0xa06a3e, [-0.44, 0.85, 0.12], { r: [0, -0.9, 0] })); [0x7a3a1a, 0x3a8a3a, 0xd8c070, 0x7a3a1a].forEach((c, i) => g.add(P(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 8), c, [-0.5 + i * 0.32, 0.6 + (i % 2) * 0.62, -0.1]), P(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 6), c, [-0.5 + i * 0.32, 0.92 + (i % 2) * 0.62, -0.1]))); }
      else if (d.k === 'dog') g.add(P(new THREE.CylinderGeometry(0.42, 0.32, 0.22, 16), 0xff6a6a, [0, 0.11, 0]), P(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16), 0x8a5a32, [0, 0.21, 0]), P(new THREE.SphereGeometry(0.07, 6, 5), 0xb07a48, [-0.12, 0.25, 0.08]), P(new THREE.SphereGeometry(0.07, 6, 5), 0xb07a48, [0.13, 0.25, -0.06]));
      else if (d.k === 'stairs') { // going down: each step a shade darker, a hole in the floor with a rail, and the baby gate somebody left open
        for (let i = 0; i < 6; i++) { const q = 1 - i / 6.5; g.add(P(new THREE.BoxGeometry(1.7, 0.05, 0.31), new THREE.Color(0xc98d55).multiplyScalar(q * q), [0, 0.03, 0.78 - i * 0.31]), P(new THREE.BoxGeometry(1.7, 0.052, 0.07), new THREE.Color(0x6a4528).multiplyScalar(q * q), [0, 0.031, 0.64 - i * 0.31])); }
        for (const sx of [-1, 1]) { g.add(P(new THREE.BoxGeometry(0.1, 0.1, 2.1), 0xffffff, [sx * 0.92, 0.72, 0])); for (let i = 0; i < 7; i++) g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5), 0xffffff, [sx * 0.92, 0.36, -0.95 + i * 0.32])); }
        g.add(P(new THREE.BoxGeometry(1.94, 0.1, 0.1), 0xffffff, [0, 0.72, -1]), P(new THREE.BoxGeometry(0.06, 0.6, 1), 0xffd23a, [-1.2, 0.34, 1.35], { r: [0, -0.7, 0] }));
      }
      else if (d.k === 'toilet') g.add(P(new THREE.CylinderGeometry(0.42, 0.34, 0.5, 14), 0xffffff, [0, 0.25, 0]), P(new THREE.TorusGeometry(0.38, 0.08, 6, 18), 0xffffff, [0, 0.52, 0], { r: [PI / 2, 0, 0] }), P(new THREE.CircleGeometry(0.33, 16), 0x4fb8f0, [0, 0.5, 0], { r: [-PI / 2, 0, 0] }), P(new THREE.CircleGeometry(0.16, 12), 0xc4ecff, [0.05, 0.505, 0.03], { r: [-PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.95, 0.75, 0.34), 0xffffff, [0, 0.72, -0.6]), P(new THREE.BoxGeometry(1, 0.1, 0.4), 0xe6f4fb, [0, 1.12, -0.6]), P(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 16), 0xe6f4fb, [0, 0.9, -0.36], { r: [1.35, 0, 0] }), P(new THREE.BoxGeometry(0.16, 0.05, 0.05), 0xffd23a, [0.28, 0.98, -0.41]), P(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12), 0xffffff, [0.95, 0.12, -0.55]), P(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12), 0xffffff, [0.95, 0.36, -0.55]));
      bake(g, [], { shadows: L.sh }); g.position.set(d.x, 0, d.z); scene.add(g);
      const back = new THREE.Mesh(ringG, ringBack); back.rotation.x = -PI / 2; back.position.set(d.x, 0.03, d.z); scene.add(back);
      const fillM = keep(new THREE.MeshBasicMaterial({ color: 0xff6aa8, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })), fill = new THREE.Mesh(keep(new THREE.RingGeometry(TOUCH_R - 0.26, TOUCH_R, 60, 1, PI / 2, -PI * 2)), fillM); // (both sides: it runs clockwise, so its front looks at the floor, and for its first days nobody ever saw it fill)
      fill.geometry.setDrawRange(0, 0);
      fill.rotation.x = -PI / 2; fill.position.set(d.x, 0.045, d.z); scene.add(fill);
      const badge = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: canvasMap(128, 128, x => { x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fillStyle = '#FFF3F8'; x.fill(); stitch(x, '#FF6AA8', 7); x.font = '64px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d.icon, 64, 69); }), transparent: true, depthWrite: false }))); badge.position.set(d.x, d.k === 'liquor' ? 1.95 : d.k === 'outlet' ? 1.55 : 2, d.k === 'liquor' ? d.z + 0.3 : d.z - 0.7); scene.add(badge);
      return { ...d, g, back, fill, fillM, badge, n: 0, p: 0, done: false, by: null, lastP: -1, guard: false, wob: 0 };
    });
    const fillTo = t => { const k = Math.round(t.p * 60); if (k === t.lastP) return; t.lastP = k; t.fill.geometry.setDrawRange(0, k * 6); }; // (the whole ring is there from the start, only as much of it is drawn as is full)

    // ----- people: the sitter is full size in an apron; babies are small, crawl, and wear a diaper and a bonnet -----
    const dress = (ch, ...parts) => { const g = Gp(...parts); bake(g, [], { shadows: false }); ch.body.add(g); return g; };
    const apronFor = ch => dress(ch, P(new THREE.BoxGeometry(0.44, 0.5, 0.06), 0xff9ac8, [0, 0.36, 0.25]), P(new THREE.BoxGeometry(0.26, 0.16, 0.03), 0xfff3f8, [0, 0.3, 0.29]), P(new THREE.BoxGeometry(0.5, 0.07, 0.5), 0xff6aa8, [0, 0.24, 0]), P(new THREE.ConeGeometry(0.12, 0.2, 4), 0xff6aa8, [-0.11, 0.26, -0.27], { r: [0, 0, PI / 2] }), P(new THREE.ConeGeometry(0.12, 0.2, 4), 0xff6aa8, [0.11, 0.26, -0.27], { r: [0, 0, -PI / 2] }));
    const diaperFor = ch => dress(ch, P(new THREE.SphereGeometry(0.3, 12, 8), 0xffffff, [0, 0.16, 0], { s: [1.15, 0.75, 1] }), P(new THREE.SphereGeometry(0.06, 6, 5), 0xff9ac8, [0, 0.2, 0.28]));
    const ringMk = col => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.4, 0.54, 24)), keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false }))); m.rotation.x = -PI / 2; m.position.y = 0.04; return m; };
    const flat = (geo, color, opacity, y) => { const m = new THREE.Mesh(keep(geo), keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }))); m.rotation.x = -PI / 2; m.position.y = y; return m; };
    const waveG = keep(new THREE.RingGeometry(0.9, 1.05, 28));
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' });
      const diaper = diaperFor(ch), apron = apronFor(ch);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); ch.root.add(tag); const ring = ringMk(ctx.color(seat)); ch.root.add(ring);
      const wave = flat(waveG, 0xfff27a, 0.8, 0.4); wave.visible = false; scene.add(wave);
      const prog = flat(new THREE.RingGeometry(0.84, 1.08, 40, 1, PI / 2, -PI * 2), 0xff2f7e, 1, 0.14); prog.visible = false; scene.add(prog); // how far out of the playpen, or out of the sitter's arms
      scene.add(ch.root);
      return { seat, i, ch, tag, ring, diaper, apron, wave, prog, lastProg: -1, waveT: 0, at: null, helped: new Set(), warn: 0, gooT: 0, saves: 0, x: 0, z: 0, h: 0, vx: 0, vz: 0, sitter: false, held: false, pen: false, climb: 0, wig: 0, screams: SCREAMS, cool: 0, score: 0, take: 0, touch: 0, got: 0, yells: 0, yelled: 0, safe: 0, beenIn: false, penned: 0, jailed: 0, jailbreaks: 0, ui: '', botT: 0, botGoal: null, awake: 0 };
    });
    const order = shuffle(Cs, rnd);
    const here = c => c.seat.bot || c.seat.on; // somebody is playing this one (a phone that is asleep is not a baby anybody has to mind)
    // round the sitter: how far they hear (bright: a scream would freeze them now), and the baby GRAB would pick up
    const ears = flat(new THREE.RingGeometry(HEAR - 0.09, HEAR, 72), 0xfff27a, 0.4, 0.05), aim = flat(new THREE.RingGeometry(0.72, 0.9, 4, 1), 0xffffff, 0.95, 0.13); aim.visible = false; scene.add(ears, aim);
    // the flood: a puddle with an uneven edge, flat until somebody goes swimming
    const pud = flat((() => { const sh = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const a = i / 48 * PI * 2, q = 1 + Math.sin(a * 3 + 1) * 0.07 + Math.sin(a * 7) * 0.04; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ShapeGeometry(sh); })(), 0x55b8f0, 0.55, 0.028); pud.position.set(FLOOD.x, 0.028, FLOOD.z); pud.visible = false; scene.add(pud);

    // the dog: asleep it is sunk into its mat with its legs folded away; awake it follows the sitter about
    const dog = { x: DOG_BED.x, z: DOG_BED.z, h: -0.6, t: 0, cd: 0, up: 0, home: true, wx: 0, wz: 0, g: new THREE.Group() };
    {
      const f = 0xd9a66a, d = 0x9a6236, g = dog.g;
      g.add(P(new THREE.SphereGeometry(0.42, 12, 9), f, [0, 0.62, -0.1], { s: [0.85, 0.82, 1.45] }), P(new THREE.SphereGeometry(0.31, 12, 9), f, [0, 0.86, 0.6]), P(new THREE.SphereGeometry(0.17, 8, 6), 0xf0d2a8, [0, 0.78, 0.86], { s: [1, 0.8, 1.1] }), P(new THREE.SphereGeometry(0.07, 6, 5), 0x2a1d2a, [0, 0.86, 1.03]), P(new THREE.BoxGeometry(0.12, 0.03, 0.2), 0xff6fa0, [0.03, 0.68, 0.98], { r: [0.5, 0, 0] }), P(new THREE.TorusGeometry(0.27, 0.05, 6, 16), 0x3aa8ff, [0, 0.74, 0.38], { r: [0.5, 0, 0] }), P(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 6), d, [0, 0.95, -0.72], { r: [-0.7, 0, 0] }));
      for (const sx of [-1, 1]) g.add(P(new THREE.SphereGeometry(0.15, 8, 6), d, [sx * 0.27, 0.9, 0.52], { s: [0.5, 1.3, 0.8] }), P(new THREE.SphereGeometry(0.045, 6, 5), 0x2a1d2a, [sx * 0.12, 0.97, 0.85]), P(new THREE.CylinderGeometry(0.09, 0.08, 0.5, 7), f, [sx * 0.22, 0.25, 0.28]), P(new THREE.CylinderGeometry(0.09, 0.08, 0.5, 7), f, [sx * 0.22, 0.25, -0.45]));
      bake(g, [], { shadows: L.sh }); g.rotation.order = 'YXZ'; scene.add(g);
    }

    // ----- the HUD: a baby monitor in felt -----
    hud.innerHTML = `<div class="mon"><i></i>BABY MONITOR</div><div class="sit"></div><div class="clk"></div><div class="rnd"></div>
      <div class="things">${Th.map(t => `<span><em>${t.icon}</em><b>${t.name.replace('THE ', '')}</b><u><i></i></u></span>`).join('')}</div>
      <div class="need"></div><div class="fx"></div><div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><b></b></span>`).join('')}</div><div class="say"></div>`;
    const el = { sit: hud.querySelector('.sit'), clk: hud.querySelector('.clk'), rnd: hud.querySelector('.rnd'), need: hud.querySelector('.need'), fx: hud.querySelector('.fx'), say: hud.querySelector('.say'), things: [...hud.querySelectorAll('.things span')], roster: [...hud.querySelectorAll('.roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('is-sit', c.sitter); e.classList.toggle('pen', c.pen); e.querySelector('b').textContent = (!here(c) ? '💤 ' : c.sitter ? '🍼 ' : (c.pen ? '🔒 ' : '') + '🔊'.repeat(c.screams) + ' ') + c.score; });

    let T = 0, awakeN = 1, phase = 'intro', pt = 0, round = 0, clock = CLOCK, sitter = null, need = 3, O = { ...ODDS[5] }, power = 0, tipsy = 0, flood = 0, latch = false, lick = 0, lamp = 1, lastTick = 0, fxText = '', fxLast = null, fxNew = 0, freeze = 0, deaf = 0, carry = null, wonBabies = false, shake = 0, lastHud = '';
    const house = n === 1; // one player: the house sitter (a bot) looks after them
    const sit = { x: 0, z: 4, h: PI, vx: 0, vz: 0, cool: 0, botT: 0, tgt: null, ch: null };
    let houseCh = null;
    if (house) { houseCh = ctx.makeChar({ head: 0, arms: 0, legs: 0, color: 5 }, { shadows: L.sh && 'lite' }); apronFor(houseCh); houseCh.root.scale.setScalar(S_SIZE); const t = ctx.nameTag('SITTER', '#FF9AC8', { scale: 1.1 }); t.position.y = houseCh.height + 0.3; houseCh.root.add(t); scene.add(houseCh.root); }
    const G = { scene, camera, done: false, results: [], headline: '', Cs, things: Th, pen: PEN, sit, get phase() { return phase; }, get round() { return round; }, get sitter() { return sitter; }, get clock() { return clock; }, set clock(v) { clock = v; }, get carry() { return carry; }, get freeze() { return freeze; }, get deaf() { return deaf; }, get need() { return need; }, get reach() { return O.reach; }, get odds() { return O; }, get power() { return power; }, get tipsy() { return tipsy; }, get flood() { return flood; }, get latch() { return latch; }, get lick() { return lick; }, dog };
    const babies = () => Cs.filter(c => !c.sitter);
    const stuck = () => freeze > 0 || lick > 0; // hands on their ears, or being licked by the dog
    const canHear = () => deaf <= 0 && !stuck();
    const reachable = () => babies().filter(c => !c.pen && !c.held && c.safe <= 0 && Math.hypot(c.x - sit.x, c.z - sit.z) < GRAB_R).sort((a, b) => here(b) - here(a) || Math.hypot(a.x - sit.x, a.z - sit.z) - Math.hypot(b.x - sit.x, b.z - sit.z))[0] || null; // (somebody awake before somebody asleep)
    const doneN = () => Th.filter(t => t.done).length;

    // ----- phone screens: sent again only when the words change -----
    // (how many presses are left shows on the TV, round the baby: a new screen for every press was a lot of talk for a phone that is being mashed)
    function babyScreen(c) {
      const k = c.pen ? 'pen' : c.held ? (c.screams && deaf <= 0 ? 'heldS' : 'heldW') : 'free', key = k + c.screams;
      if (c.ui === key) return; c.ui = key;
      if (k === 'pen') ctx.screen(c.seat, { kind: 'stick', hint: 'Get out of the pen', buttons: [{ label: 'CLIMB', sub: 'mash it!' }] });
      else if (k === 'heldS') ctx.screen(c.seat, { kind: 'stick', hint: 'You got picked up', buttons: [{ label: 'SCREAM', sub: `they drop you: ${c.screams} left` }] });
      else if (k === 'heldW') ctx.screen(c.seat, { kind: 'stick', hint: 'You got picked up', buttons: [{ label: 'WIGGLE', sub: 'mash it!' }] });
      else ctx.screen(c.seat, { kind: 'stick', hint: 'Crawl', buttons: [{ label: 'SCREAM', sub: c.screams ? `freeze the sitter: ${c.screams} left` : 'none left' }] });
    }
    function sitterScreen(c) {
      const key = carry ? 'carry' : 'free'; if (c.ui === key) return; c.ui = key;
      ctx.screen(c.seat, { kind: 'stick', hint: carry ? 'Walk to the playpen' : 'Catch the babies', buttons: [{ label: carry ? 'CARRYING' : 'GRAB', sub: carry ? 'walk to the playpen' : 'the baby next to you' }] });
    }

    function startRound() {
      round++; phase = 'intro'; pt = INTRO; clock = CLOCK; freeze = 0; deaf = 0; carry = null; power = tipsy = flood = lick = 0; latch = false; lastTick = 0;
      Object.assign(dog, { x: DOG_BED.x, z: DOG_BED.z, h: -0.6, t: 0, cd: 0, home: true });
      sitter = house ? null : order.find(c => !c.sat && here(c)) || order.find(c => !c.sat) || order[(round - 1) % n]; if (sitter) sitter.sat = true; // (somebody whose phone is asleep is asked last)
      const bs = Cs.filter(c => c !== sitter); awakeN = Math.max(1, Math.min(6, bs.filter(here).length)); need = awakeN >= 2 ? 3 : 2; O = { ...ODDS[awakeN - 1] };
      for (const c of Cs) Object.assign(c, { sitter: c === sitter, held: false, pen: false, climb: 0, wig: 0, screams: SCREAMS, cool: 0, vx: 0, vz: 0, ui: '', botGoal: null, botT: 0, touch: 0, yelled: 0, safe: 0, beenIn: false, warn: 0, at: null, botRun: 0 }); for (const c of Cs) c.helped.clear(); // (touch and yelled count this round only: a baby who did nothing took its share of a win for what it did rounds ago)
      bs.forEach((c, k) => { const a = -PI / 2 + (k + 0.5) / bs.length * PI * 2, r = 3.2; c.x = PEN.x + Math.cos(a) * r * 1.3; c.z = PEN.z + Math.sin(a) * r * 0.85; c.h = Math.atan2(c.x - PEN.x, c.z - PEN.z); });
      Object.assign(sit, { x: 0, z: Z1 - 0.6, h: PI, vx: 0, vz: 0, cool: 0, botT: 0, tgt: null });
      for (const t of Th) { t.p = 0; t.done = false; t.by = null; fillTo(t); t.fillM.color.set(0xff6aa8); t.n = 0; t.badge.visible = true; }
      for (const c of Cs) {
        c.ch.root.scale.setScalar(c.sitter ? S_SIZE : B_SIZE); c.diaper.visible = !c.sitter; c.apron.visible = c.sitter;
        const w = c.sitter ? 3.4 / S_SIZE : 3 / B_SIZE; c.tag.position.y = c.sitter ? c.ch.height + 0.3 : c.ch.height * 0.62 + 0.6; c.tag.scale.set(w, w / 4, 1);
        c.ring.scale.setScalar(c.sitter ? 0.9 : 1.1); c.ring.visible = true; c.prog.visible = false;
        if (c.sitter) { ctx.screen(c.seat, { kind: 'wait', title: 'YOU ARE THE BABYSITTER', body: 'Grab babies. Carry them to the playpen.' }); ctx.status(c.seat, { msg: 'STOP THE BABIES' }); }
        else { babyScreen(c); ctx.status(c.seat, { msg: 'TOUCH THE FORBIDDEN THINGS' }); }
      }
      el.sit.textContent = sitter ? `SITTER: ${sitter.seat.name}` : 'SITTER: A BOT'; el.sit.style.color = sitter ? ctx.color(sitter.seat) : '#FF9AC8';
      el.rnd.textContent = `ROUND ${round} / ${ROUNDS}`; el.fx.textContent = fxText = '';
      roster(); ctx.banner(sitter ? `${sitter.seat.name} IS THE SITTER` : 'A BOT IS THE SITTER', `Babies: get into ${need} of the 5 things`, TEST ? 0.8 : 2.6);
      ctx.brief({ title: sitter ? `${sitter.seat.name} IS THE SITTER` : 'A BOT IS THE SITTER', text: `Everyone else is a baby. Babies win by getting into ${need} things.`, each: s => sitter && s === sitter.seat ? { title: 'YOU ARE THE SITTER', body: 'Keep the babies away from the 5 things.\n\nStick: walk\nGRAB: pick up a baby, carry it to the playpen\nA baby\'s SCREAM: you freeze' } : { title: 'YOU ARE A BABY', body: 'Crawl to the outlet, liquor, toilet, dog bowl or stairs. Stay there.\n\nSCREAM: freeze the sitter\nCLIMB: mash it to leave the pen' } });
    }
    function go() { phase = 'play'; say(pickOf(SAY.start)); ctx.tone({ type: 'triangle', f0: 520, f1: 780, dur: 0.25, vol: 0.08 }); if (sitter) { sitterScreen(sitter); ctx.vibrate(sitter.seat, 200); } for (const c of babies()) if (here(c)) ctx.vibrate(c.seat, 60); }
    function endRound(won) {
      phase = 'over'; wonBabies = won; pt = TEST ? 1.2 : 3.6; dropCarry(false); freeze = lick = power = tipsy = 0; aim.visible = false;
      const bs = babies();
      if (won) { for (const c of bs) if (c.touch > 0.4 || c.yelled) c.score += 3; if (sitter) sitter.take += 3; }
      else if (sitter && sitter.awake >= 0.5 * (CLOCK - clock)) sitter.score += 4; // held them off (not by being asleep the whole round)
      for (const c of bs) if (c.pen && here(c)) { c.take += 1; c.jailed++; }
      for (const c of Cs) c.ch.st.move = c.sitter ? (won ? 'sulk' : 'cheer') : won ? 'cheer' : c.pen ? 'sulk' : 'stand';
      ctx.banner(won ? 'THE BABIES WIN' : 'THE SITTER WINS', won ? `${sitter ? sitter.seat.name : 'The sitter'} drinks 3` : (k => k ? `Still in the pen: ${k}. They drink 1.` : 'Nobody in the pen. Nobody drinks.')(bs.filter(c => c.pen && here(c)).length), pt);
      snd(won ? 'bs-win' : 'bs-lose', 'ding', 0.8); roster();
      for (const c of Cs) ctx.screen(c.seat, { kind: 'wait', title: c.sitter && !won ? 'You win' : won ? 'The babies win' : 'The sitter wins', body: `${c.sitter && won ? 'Drink 3. ' : c.pen && !won ? 'Still in the pen: drink 1. ' : ''}Your points: ${c.score}` });
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.score)), top = Cs.filter(c => c.score === best && best > 0);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: c.take, give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${c.score} pts · got into ${c.got} · freed ${c.saves} · ${c.yells} scream${c.yells === 1 ? '' : 's'} · penned ${c.penned} as sitter · jailed ${c.jailed}×` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'run' : 'runs'} the nursery` : 'Everybody needs a nap';
      G.done = true;
    }

    // ----- the moves -----
    const sitterAwake = () => !sitter || sitter.seat.bot || sitter.seat.on;
    function grab() {
      if (phase !== 'play' || carry || stuck() || sit.cool > 0) return false;
      sit.cool = GRAB_CD;
      const b = reachable();
      if (!b) { ctx.tone({ type: 'sine', f0: 320, f1: 190, dur: 0.12, vol: 0.05 }); return false; }
      for (const t of Th) if (!t.done && Math.hypot(b.x - t.x, b.z - t.z) < TOUCH_R) t.p = Math.max(0, t.p - O.pull); // pulled off it: the sitter puts the lid back
      carry = b; b.held = true; b.wig = 0; b.vx = b.vz = 0; babyScreen(b); ctx.vibrate(b.seat, 250);
      snd('bs-grab', 'thud', 0.7); say(pickOf(SAY.grab(sitter ? sitter.seat.name : 'THE SITTER', b.seat.name)));
      if (sitter) sitterScreen(sitter);
      return true;
    }
    function dropCarry(toPen) {
      const b = carry; if (!b) return; carry = null; b.held = false;
      if (toPen) {
        b.pen = true; b.climb = 0; b.vx = b.vz = 0; b.at = null; b.x = PEN.x + Math.max(-PEN.hw + 0.5, Math.min(PEN.hw - 0.5, sit.x - PEN.x)); b.z = PEN.z + Math.max(-PEN.hd + 0.5, Math.min(PEN.hd - 0.5, sit.z - PEN.z));
        if (sitter && sitterAwake()) { sitter.penned++; if (!b.beenIn && here(b)) sitter.score += 1; } b.beenIn = true; // (a point for each different baby a round: the same baby in and out of the pen was worth 18 points a round, and only sitters ever won)
        snd('bs-pen', 'click', 0.7); say(pickOf(SAY.pen(b.seat.name))); ctx.status(b.seat, { msg: 'IN THE PEN: MASH CLIMB' });
      } else { b.x = sit.x + Math.sin(sit.h) * 0.7; b.z = sit.z + Math.cos(sit.h) * 0.7; keepIn(b, B_RAD); bars(b, B_RAD, false); }
      babyScreen(b); roster(); if (sitter && phase === 'play') sitterScreen(sitter);
    }
    function scream(c) {
      if (phase !== 'play' || c.screams <= 0 || c.pen || c.cool > 0) return false;
      if (!canHear() || !c.held && Math.hypot(c.x - sit.x, c.z - sit.z) >= HEAR) { // nobody would hear it: a gurgle, and the scream is kept for when it counts
        c.cool = 0.35; c.gooT = 0.5; ctx.tone({ type: 'sine', f0: 520 + Math.random() * 120, f1: 700, dur: 0.12, vol: 0.05 }); return false;
      }
      c.cool = 0.5; c.screams--; c.waveT = 0.8; c.wave.visible = true;
      ctx.tone({ type: 'sawtooth', f0: 1300, f1: 1900, dur: 0.5, vol: 0.07 }); ctx.tone({ type: 'square', f0: 1700, f1: 1100, dur: 0.6, vol: 0.04 });
      freeze = FREEZE; c.yells++; c.yelled++; c.score += 1; if (sitter) ctx.status(sitter.seat, { msg: 'FROZEN: WAIT' }); shake = 0.35; say(pickOf(SAY.scream(c.seat.name)));
      if (carry) { const b = carry; dropCarry(false); b.safe = FREEZE; }
      if (sitter && !sitter.seat.bot) ctx.vibrate(sitter.seat, 400);
      babyScreen(c); roster();
      return true;
    }
    function keepIn(o, r) {
      for (const b of BLOCKS) { if (b === DOG_BED && !dog.home) continue; const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz), m = b.r + r; if (d < m && d > 1e-4) { o.x = b.x + dx / d * m; o.z = b.z + dz / d * m; } }
      { const dx = o.x - CABINET.x, dz = o.z - CABINET.z, ox = CABINET.hw + r - Math.abs(dx), oz = CABINET.hd + r - dz; if (ox > 0 && oz > 0) { if (ox < oz) o.x += Math.sign(dx || 1) * ox; else o.z += oz; } } // (out of the sides or the front: its back is the wall)
      o.x = Math.max(X0 + r, Math.min(X1 - r, o.x)); o.z = Math.max(Z0 + r, Math.min(Z1 - r, o.z));
    }
    // the pen's bars: inside stays inside, outside stays outside (push out along the shallow side)
    function bars(o, r, inside) {
      if (inside) { o.x = Math.max(PEN.x - PEN.hw + r, Math.min(PEN.x + PEN.hw - r, o.x)); o.z = Math.max(PEN.z - PEN.hd + r, Math.min(PEN.z + PEN.hd - r, o.z)); return; }
      const dx = o.x - PEN.x, dz = o.z - PEN.z, ox = PEN.hw + r - Math.abs(dx), oz = PEN.hd + r - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) o.x += Math.sign(dx || 1) * ox; else o.z += Math.sign(dz || 1) * oz; }
    }
    // hands on the bars: the free babies standing against the playpen from outside
    const atBars = () => babies().filter(c => here(c) && !c.pen && !c.held && Math.abs(c.x - PEN.x) < PEN.hw + 0.85 && Math.abs(c.z - PEN.z) < PEN.hd + 0.85);
    const climbNeed = () => O.climb * (latch ? 0.5 : 1);
    function climbOut(c, by = []) {
      c.pen = false; c.climb = 0; c.safe = SLIP; c.jailbreaks++; const dx = c.x - PEN.x, dz = c.z - PEN.z;
      if (Math.abs(dx) / PEN.hw > Math.abs(dz) / PEN.hd) c.x = PEN.x + Math.sign(dx || 1) * (PEN.hw + B_RAD + 0.05); else c.z = PEN.z + Math.sign(dz || 1) * (PEN.hd + B_RAD + 0.05);
      c.vx = c.vz = 0; for (const h of by) if (!h.helped.has(c.i)) { h.helped.add(c.i); h.score += 1; h.touch += 1; h.saves++; } // (a point for each different friend a round)
      c.ch.st.squash = 0.8; say(pickOf(by.length ? SAY.help(by[0].seat.name, c.seat.name) : SAY.out(c.seat.name))); ctx.status(c.seat, { msg: 'TOUCH THE FORBIDDEN THINGS' }); babyScreen(c); roster(); ctx.tone({ type: 'triangle', f0: 400, f1: 900, dur: 0.2, vol: 0.07 });
    }
    function gotInto(t, who) {
      t.done = true; t.p = 1; fillTo(t); t.fillM.color.set(0xffd23a); t.wob = 1; t.badge.visible = false;
      for (const c of who) { c.score += 2; c.got++; c.screams = Math.min(SCREAMS, c.screams + 1); ctx.vibrate(c.seat, 200); babyScreen(c); } // (and their breath back: one more scream)
      const names = who.map(c => c.seat.name).join(' & ') || 'A BABY';
      say(`${names} ${t.verb}`); snd('bs-got', 'ding', 0.8); shake = 0.25; roster();
      if (doneN() >= need) return endRound(true);
      fxLast = EFFECTS[t.k]; fxNew = T + 4;
      if (t.k === 'outlet') { power = POWER; snd('bs-off', 'click', 0.8); ctx.tone({ type: 'sawtooth', f0: 900, f1: 40, dur: 0.5, vol: 0.06 }); }
      else if (t.k === 'liquor') { tipsy = TIPSY; snd('bs-spill', 'thud', 0.6); }
      else if (t.k === 'dog') { dog.t = DOG; dog.cd = 0.6; dog.home = false; for (const f of [0, 0.22]) ctx.tone({ type: 'square', f0: 420, f1: 180, dur: 0.12, vol: 0.06, at: f }); }
      else if (t.k === 'toilet') { flood = 0.01; ctx.noise({ dur: 0.9, f: 700, vol: 0.12 }); }
      else if (t.k === 'stairs') { latch = true; if (carry) dropCarry(false); for (const c of babies()) if (c.pen) climbOut(c); snd('bs-grab', 'thud', 0.9); say(`${names} ${t.verb}`); shake = 0.5; }
    }

    // ----- test hooks -----
    G.place = (i, x, z) => { const c = Cs[i]; if (c.sitter) { sit.x = x; sit.z = z; sit.vx = sit.vz = 0; } else { if (c.held) dropCarry(false); if (c.pen) { c.pen = false; babyScreen(c); } c.x = x; c.z = z; c.vx = c.vz = 0; c.safe = 0; } };
    G.placeSitter = (x, z) => { sit.x = x; sit.z = z; sit.vx = sit.vz = 0; };
    G.grab = () => { sit.cool = 0; return grab(); };
    G.scream = i => { Cs[i].cool = 0; return scream(Cs[i]); };
    G.penUp = i => { const c = Cs[i]; if (c.held) dropCarry(false); c.pen = true; c.climb = 0; c.x = PEN.x; c.z = PEN.z; babyScreen(c); roster(); };
    G.fill = (k, i) => { const t = Th.find(t => t.k === k) || Th[k]; if (t && !t.done && phase === 'play') gotInto(t, i != null ? [Cs[i]] : []); };
    G.end = () => { if (phase === 'play') endRound(doneN() >= need); };
    G.unfreeze = () => { freeze = 0; deaf = 0; lick = 0; };
    G.calm = () => { power = tipsy = flood = lick = 0; latch = false; dog.t = 0; dog.home = true; dog.x = DOG_BED.x; dog.z = DOG_BED.z; for (const t of Th) { t.done = false; t.p = 0; t.badge.visible = true; } }; // (the room as it was at the start)
    G.deafen = s => { freeze = 0; deaf = s; };

    // ----- bots -----
    function babyBot(c, dt) {
      if (c.pen) return { x: (Math.random() - 0.5) * 0.4, y: 0, press: Math.random() < dt * 4.5 };
      if (c.held) return { x: 0, y: 0, press: Math.random() < dt * (c.screams ? 1.4 : 5) };
      const sd = Math.hypot(c.x - sit.x, c.z - sit.z), near = !stuck() && !carry && sd < 2.6, coming = canHear() && !carry && sd < 1.9 && (sit.tgt === c || !sit.tgt); // (a person is the sitter: no target to read, so any baby that close calls it)
      if (coming && c.screams && Math.random() < dt * 3) return { x: 0, y: 0, press: true };
      c.botRun = near && !(c.at && c.at.p > 0.7) ? c.botRun + dt : 0;
      if (c.botRun > 0.35 && sd > 0.01) { let dx = (c.x - sit.x) / sd, dz = (c.z - sit.z) / sd; if (Math.abs(c.x) > 8.4 && dx * c.x > 0) dx *= -0.3; if ((c.z > 4.6 && dz > 0) || (c.z < -5.2 && dz < 0)) dz *= -0.3; [dx, dz] = skirt(c, dx, dz, 2); return { x: dx, y: -dz, press: false }; } // (out of the sitter's way; it used to sit and wait to be picked up)
      c.botT -= dt;
      if (c.botT <= 0 && c.botGoal !== PEN && Math.random() < 0.4 && Cs.some(o => o.pen && here(o)) && Math.hypot(c.x - PEN.x, c.z - PEN.z) < 5 && Math.hypot(sit.x - PEN.x, sit.z - PEN.z) > 3.5) { c.botGoal = PEN; c.botT = 3; } // a friend is in there and nobody is looking
      if (c.botGoal === PEN) { if (Cs.some(o => o.pen) && c.botT > 0) { const dx = PEN.x - c.x, dz = PEN.z - c.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: false }; } c.botGoal = null; }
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
        const free = babies().filter(c => !c.pen && !c.held && c.safe <= 0.3 && here(c));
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
      else if (phase === 'play') { clock -= dt; const s = Math.ceil(clock); if (s <= 10 && s > 0 && s !== lastTick) { lastTick = s; ctx.tone({ type: 'triangle', f0: s % 2 ? 880 : 760, dur: 0.07, vol: 0.05 }); } if (clock <= 0) { clock = 0; endRound(false); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      if (G.done) return;
      const playing = phase === 'play';
      power = Math.max(0, power - dt); tipsy = Math.max(0, tipsy - dt); if (flood > 0) flood = Math.min(1, flood + dt * 0.6);
      { const k = power > 0 ? 0.22 : 1; lamp += (k - lamp) * Math.min(1, dt * (power > 0 ? 14 : 4)); hemi.intensity = 1.75 * lamp; sun.intensity = 2 * lamp; } // (the same two lights, turned down: a light more or less would have every shader made again)
      if (lick > 0) { lick -= dt; if (lick <= 0) { lick = 0; if (sitter) ctx.status(sitter.seat, { msg: 'STOP THE BABIES' }); } }
      if (freeze > 0) { freeze -= dt; if (freeze <= 0) { freeze = 0; deaf = O.deaf; if (sitter) ctx.status(sitter.seat, { msg: 'STOP THE BABIES' }); } } else if (deaf > 0) deaf = Math.max(0, deaf - dt);

      // the sitter
      if (playing) {
        if (sitter && sitterAwake()) sitter.awake += dt;
        const human = sitter && !sitter.seat.bot && sitter.seat.on, k = human ? ctx.ctl(sitter.seat) : null, b = human ? null : sitterBot(dt); if (human) sit.tgt = null;
        const sx = k ? k.x : b.x, sy = k ? k.y : b.y, press = k ? k.pressed(0) : b.press;
        sit.cool -= dt;
        if (stuck()) { sit.vx = sit.vz = 0; }
        else {
          const wet = flood > 0 && Math.hypot(sit.x - FLOOD.x, sit.z - FLOOD.z) < FLOOD.r * flood, grip = Math.min(1, dt * (wet ? 1.5 : 9)); // (on a wet floor they go on sliding the way they were going)
          const sp = (carry ? WALK_LOADED : WALK) * (human ? O.pace : O.bot) * (power > 0 ? 0.6 : 1); sit.vx += (sx * sp - sit.vx) * grip; sit.vz += (-sy * sp - sit.vz) * grip;
          if (Math.hypot(sx, sy) > 0.15) sit.h = Math.atan2(sx, -sy);
          if (press) grab();
        }
        sit.x += sit.vx * dt; sit.z += sit.vz * dt; keepIn(sit, S_RAD); bars(sit, S_RAD, false);
        if (carry && inPen(sit.x, sit.z, S_RAD + 0.35)) dropCarry(true);
        if (sitter) sitterScreen(sitter);
      } else { sit.vx *= 0.85; sit.vz *= 0.85; }
      { const b = playing && !carry && !stuck() ? reachable() : null; aim.visible = !!b; if (b) { aim.position.set(b.x, 0.13, b.z); aim.rotation.z = T * 2.4; aim.scale.setScalar(1 + Math.sin(T * 9) * 0.06); } }
      ears.position.set(sit.x, 0.05, sit.z); ears.visible = playing; ears.material.opacity = canHear() ? 0.5 : 0.09;

      // the dog: after the sitter, a lick, a lap of the room, and again, until it is tired and goes home
      if (!dog.home) {
        dog.t -= dt; dog.cd -= dt; const tired = dog.t <= 0 || !playing, tx = tired ? DOG_BED.x : dog.cd > 0 ? dog.wx : sit.x, tz = tired ? DOG_BED.z : dog.cd > 0 ? dog.wz : sit.z;
        let dx = tx - dog.x, dz = tz - dog.z; const d = Math.hypot(dx, dz) || 1; [dx, dz] = around(dog, dx / d, dz / d, d);
        const go = d > 0.3 ? 4.2 * dt : 0; dog.x += dx * go; dog.z += dz * go; bars(dog, 0.4, false); if (go) { const a = Math.atan2(dx, dz), e = Math.atan2(Math.sin(a - dog.h), Math.cos(a - dog.h)); dog.h += e * Math.min(1, dt * 10); }
        if (tired && d < 0.35) { dog.home = true; dog.x = DOG_BED.x; dog.z = DOG_BED.z; dog.h = -0.6; }
        else if (!tired && dog.cd <= 0 && freeze <= 0 && Math.hypot(dog.x - sit.x, dog.z - sit.z) < 1) {
          lick = 0.9; dog.cd = 3.2; const h = Th[Math.floor(Math.random() * Th.length)]; dog.wx = h.x * 0.8; dog.wz = h.z * 0.8; if (carry) dropCarry(false);
          say(`THE DOG LICKED ${sitter ? sitter.seat.name : 'THE SITTER'}`); ctx.tone({ type: 'sine', f0: 300, f1: 700, dur: 0.18, vol: 0.07 }); if (sitter) { ctx.status(sitter.seat, { msg: 'THE DOG GOT YOU: WAIT' }); ctx.vibrate(sitter.seat, 300); }
        }
      }
      dog.up += ((dog.home ? 0 : 1) - dog.up) * Math.min(1, dt * 8);
      dog.g.position.set(dog.x, -0.3 * (1 - dog.up) + (dog.home ? Math.sin(T * 1.6) * 0.015 : Math.abs(Math.sin(T * 13)) * 0.12), dog.z); dog.g.rotation.set(0, dog.h, dog.home ? 0 : Math.sin(T * 13) * 0.06);

      const sch = sitter ? sitter.ch : houseCh;
      if (sch) {
        sch.root.position.set(sit.x, 0, sit.z); sch.root.rotation.y = sit.h;
        sch.st.move = phase === 'over' ? (wonBabies ? 'sulk' : 'cheer') : freeze > 0 ? 'panic' : lick > 0 ? 'sit' : carry ? 'carry' : Math.hypot(sit.vx, sit.vz) > 0.4 ? 'run' : 'stand'; sch.st.rate = 10; sch.update(T, dt);
        if (freeze > 0) sch.root.rotation.y = sit.h + Math.sin(T * 30) * 0.12;
      }

      // the babies
      const helpers = playing && Cs.some(c => c.pen) ? atBars() : [];
      for (const c of Cs) {
        if (c.sitter) continue;
        const k = ctx.ctl(c.seat), b = c.seat.bot && playing ? babyBot(c, dt) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, press = playing && (b ? b.press : k.pressed(0));
        c.cool -= dt; c.safe -= dt;
        if (!playing) { c.vx = c.vz = 0; }
        else if (c.held) {
          // (a scream the sitter cannot hear yet is not spent on it: the button is WIGGLE until they can)
          if (press) { if (c.screams && deaf <= 0) scream(c); else if (++c.wig >= WIGGLE_N) { say(pickOf(SAY.wiggle(c.seat.name))); dropCarry(false); c.safe = SLIP; } }
        } else {
          if (press) { if (c.pen) c.climb++; else scream(c); }
          if (c.pen) { c.climb = Math.max(0, c.climb + ((helpers.length && here(c) ? HELP + (helpers.length > 1 ? 1.5 : 0) : 0) - CLIMB_DECAY) * dt); if (c.climb >= climbNeed()) climbOut(c, helpers); }
          if (!c.pen && !c.seat.bot && Math.hypot(c.x - sit.x, c.z - sit.z) < 2.8 && !carry && !stuck()) { if (c.warn <= 0) ctx.vibrate(c.seat, 90); c.warn = 2.5; } else c.warn -= dt; // (a buzz in the hand: the sitter is right there)
          const sp = c.pen ? PEN_CRAWL : CRAWL * (tipsy > 0 ? 1.5 : 1); c.vx += (sx * sp - c.vx) * Math.min(1, dt * 8); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * 8);
          if (Math.hypot(sx, sy) > 0.15) c.h = Math.atan2(sx, -sy);
          c.x += c.vx * dt; c.z += c.vz * dt; if (tipsy > 0 && !c.pen) { const q = Math.sin(T * 5 + c.i * 2) * 0.7 * dt; c.x += Math.cos(c.h) * q * Math.min(1, Math.hypot(sx, sy)); c.z -= Math.sin(c.h) * q * Math.min(1, Math.hypot(sx, sy)); } keepIn(c, B_RAD); bars(c, B_RAD, c.pen);
        }
        babyScreen(c);
      }
      // babies bump apart (not the one being carried)
      const loose = Cs.filter(c => !c.sitter && !c.held);
      for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) { const a = loose[i], b = loose[j]; if (a.pen !== b.pen) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < B_RAD * 2 && d > 1e-3) { const p = (B_RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // the sitter shoves loose babies out of the way a little
      for (const c of loose) c.at = null;
      if (playing) for (const c of loose) if (!c.pen) { const dx = c.x - sit.x, dz = c.z - sit.z, d = Math.hypot(dx, dz), m = B_RAD + S_RAD; if (d < m && d > 1e-3) { c.x = sit.x + dx / d * m; c.z = sit.z + dz / d * m; keepIn(c, B_RAD); bars(c, B_RAD, false); } }

      // the forbidden things fill while babies sit at them, and stop while the sitter stands guard
      if (playing) for (const t of Th) {
        if (t.done) continue;
        const at = loose.filter(c => here(c) && !c.pen && Math.hypot(c.x - t.x, c.z - t.z) < TOUCH_R);
        t.n = at.length; for (const c of at) c.at = t;
        t.guard = Math.hypot(sit.x - t.x, sit.z - t.z) < GUARD_R && !stuck();
        if (at.length && !t.guard) { t.p = Math.min(1, t.p + dt / O.reach * Math.min(1.5, 1 + (at.length - 1) * 0.25)); for (const c of at) c.touch += dt; t.by = at; }
        else if (t.guard) t.p = Math.max(0, t.p - dt * 0.12); // the sitter tidies up
        else if (!at.length) t.p = Math.max(0, t.p - dt * 0.04);
        fillTo(t); t.fillM.color.set(t.guard && at.length ? 0x9a8aa0 : 0xff6aa8);
        if (t.p >= 1) { gotInto(t, at); if (phase !== 'play') break; }
      }
      for (const t of Th) { if (t.wob > 0) { t.wob = Math.max(0, t.wob - dt * 1.5); t.g.scale.setScalar(1 + Math.sin(t.wob * 18) * 0.08 * t.wob); } else if (t.k !== 'stairs') t.g.rotation.z = !t.done && t.n && !t.guard && playing ? Math.sin(T * 22) * 0.025 : 0;
        if (t.badge.visible) { const b = 0.95 + (t.n && !t.guard ? 0.18 + Math.sin(T * 10) * 0.08 : 0); t.badge.scale.set(b, b, 1); } t.fillM.opacity = t.done ? 0.65 + Math.sin(T * 5) * 0.3 : 0.95; }
      pud.visible = flood > 0; if (flood > 0) pud.scale.setScalar(FLOOD.r * flood * (1 + Math.sin(T * 2.2) * 0.012));

      // draw the babies: crawling on all fours, or held up over the sitter's shoulder
      for (const c of Cs) {
        if (c.sitter) { c.waveT = 0; c.wave.visible = c.prog.visible = false; c.gooT = 0; continue; }
        const ch = c.ch, mv = Math.hypot(c.vx, c.vz) > 0.25;
        if (c.held) {
          ch.st.move = 'panic'; ch.update(T, dt);
          ch.root.position.set(sit.x - Math.sin(sit.h) * 0.1, 2.3 + Math.sin(T * 12) * 0.05, sit.z - Math.cos(sit.h) * 0.1); ch.root.rotation.y = sit.h + PI / 2;
          ch.body.rotation.z = PI / 2 * 0.9; ch.body.rotation.x = 0;
        } else {
          ch.st.move = phase === 'over' ? ch.st.move : mv ? 'run' : 'stand'; ch.st.rate = 13;
          ch.update(T, dt);
          if (ch.st.move === 'run' || ch.st.move === 'stand') { ch.body.rotation.x += 1.0; ch.body.position.y -= ch.hip * 0.5; ch.body.rotation.z = 0; } // on all fours
          else ch.body.rotation.z = 0;
          if (tipsy > 0 && playing) ch.body.rotation.z = Math.sin(T * 5 + c.i * 2) * 0.3; else if (c.at && !mv && playing) { ch.body.rotation.z = Math.sin(T * 17 + c.i) * 0.09; if (!c.at.guard) c.h += Math.atan2(Math.sin(Math.atan2(c.at.x - c.x, c.at.z - c.z) - c.h), Math.cos(Math.atan2(c.at.x - c.x, c.at.z - c.z) - c.h)) * Math.min(1, dt * 6); } // (busy: head in it, bottom wagging)
          if (c.gooT > 0) { c.gooT -= dt; ch.root.scale.setScalar(B_SIZE * (1 + Math.sin(Math.max(0, c.gooT) * 6.28) * 0.12)); }
          ch.root.position.set(c.x, c.pen ? 0.08 : 0, c.z); ch.root.rotation.y = c.h; c.ring.visible = !(c.safe > 0 && Math.sin(T * 28) > 0); // (its ring blinks while it cannot be grabbed)
        }
        const q = !playing ? 0 : c.pen ? c.climb / climbNeed() : c.held ? c.wig / WIGGLE_N : 0; c.prog.visible = q > 0.01;
        if (c.prog.visible) { const k = Math.min(40, Math.ceil(q * 40)); if (k !== c.lastProg) { c.lastProg = k; c.prog.geometry.setDrawRange(0, k * 6); } c.prog.position.set(ch.root.position.x, c.held ? 2.9 : 0.14, ch.root.position.z); }
        if (c.waveT > 0) { c.waveT -= dt; const k = 1 - c.waveT / 0.8; c.wave.position.set(ch.root.position.x, 0.4, ch.root.position.z); c.wave.scale.setScalar(0.4 + k * 2.6); c.wave.material.opacity = 0.8 * (1 - k); c.wave.visible = c.waveT > 0; }
      }

      // the HUD
      const hk = Th.map(t => (t.done ? 'D' : t.guard ? 'G' : '') + Math.round(t.p * 20)).join() + '|' + Math.ceil(clock) + phase + (stuck() ? 'F' : '') + Math.ceil(power) + ',' + Math.ceil(tipsy) + ',' + (dog.home ? 0 : Math.ceil(Math.max(0, dog.t))) + (flood > 0) + latch + (T < fxNew);
      if (hk !== lastHud) {
        lastHud = hk;
        Th.forEach((t, i) => { const e = el.things[i]; e.classList.toggle('done', t.done); e.classList.toggle('guard', t.guard && !t.done); e.querySelector('u i').style.width = Math.round(t.p * 100) + '%'; });
        const s = Math.ceil(clock); el.clk.textContent = phase === 'intro' ? 'GET READY' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.clk.classList.toggle('hot', playing && clock < 10);
        const got = doneN(); if (el.need.dataset.k !== got + '/' + need) { el.need.dataset.k = got + '/' + need; el.need.innerHTML = Array.from({ length: need }, (_, i) => `<i class="${i < got ? 'on' : ''}"></i>`).join('') + `<b>${got} OF ${need} THINGS</b>`; }
        // what the babies have set off, with its seconds (and for a moment what it does)
        const fx = !playing ? '' : [power > 0 && [EFFECTS.outlet, power], tipsy > 0 && [EFFECTS.liquor, tipsy], !dog.home && dog.t > 0 && [EFFECTS.dog, dog.t], flood > 0 && [EFFECTS.toilet], latch && [EFFECTS.stairs]].filter(Boolean).map(([e, t]) => `<span><b>${e[0]}${t ? ' ' + Math.ceil(t) : ''}</b>${T < fxNew && e === fxLast ? e[1] : ''}</span>`).join('');
        if (fx !== fxText) el.fx.innerHTML = fxText = fx;
        hud.classList.toggle('frozen', stuck()); hud.classList.toggle('dark', power > 0);
      }

      // the camera: as close as it can stand with the sitter and every baby in the picture
      shake = Math.max(0, shake - dt * 1.4); shot.clear();
      for (const t of Th) if (!t.done) { shot.add(t.x + Math.sign(t.x) * 1.2, 0, t.z + (t.z > 0 ? 1.1 : 0)); if (t.z < -3) shot.add(t.x, 1.6, t.z); } // (and every forbidden thing still to get into: that is what everybody steers by)
      if (!dog.home) shot.add(dog.x, 0.8, dog.z);
      for (const c of Cs) { shot.add(c.x - 1, 0, c.z + 0.8); shot.add(c.x + 1, c.sitter ? 4 : 1.9, c.z); }
      if (house) shot.add(sit.x, 4, sit.z);
      shot.aim(dt, { near: 18.5, far: 40, cx: 1.2, cz0: -1, cz1: 1, shake });
    };
    G.dispose = () => { for (const c of Cs) c.ch.dispose(); if (houseCh) houseCh.dispose(); for (const t of Th) t.fill.geometry.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
