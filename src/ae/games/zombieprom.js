// ---------- ZOMBIE PROM: a school gym, a disco ball, 80s neon, and one friend who came back wrong. ----------
// Angled top-down over the dance floor. One friend starts as a slow ZOMBIE; everyone a zombie touches turns too.
// Humans run, SHOVE (a shoved zombie falls over, a shoved friend sits down: zombies love that) and HIDE: walk into
// the photo booth, under the punch table, under the bleachers or inside the mascot suit. A hiding place holds one,
// and only for a few seconds; after two seconds a zombie who BITES at the door pulls out whoever is in there, and a
// hider who bursts out first knocks over whoever waits at the door. Nobody can be kept on the floor: whoever gets up from a
// shove cannot be put down again for a moment (tough).
// Halfway through, the PROM CROWN drops on the dance floor: a human who still wears it at the bell scores double. A SHOVE
// knocks it off whoever wears it, a zombie too.
// A zombie whose phone is asleep shambles by itself (AUTO), or a round with a sleeping first zombie was 75 seconds of nothing;
// it scores nothing for that, and a human who never touched the stick scores nothing for surviving.
// Three rounds of 75 seconds, a new first zombie each round. No physics engine: everyone is a circle.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';
import { softPuffs } from '../puffs.js';
import { glowTex } from '../dress.js';

const PI = Math.PI, X0 = -11, X1 = 11, Z0 = -6.6, Z1 = 7, RAD = 0.4, CS = 1.38, LOOK = [1.5, 3, 4.5];
const HUMAN_V = 4.3, ZOMBIE_V = 2.9, ZOMBIE_V2 = 3.1, RAMP = 0.009, TOUCH = 0.8;
const LUNGE_T = 0.2, LUNGE_V = 8.5, LUNGE_CD = 2, SHOVE_CD = 1.7, SHOVE_R = 1.35, SHOVE_ZR = 1.6, SHOVE_T = 0.2, KNOCK = 1.5, SAT = 1.1, TOUGH_Z = 1.6, TOUGH_H = 2, BUF = 0.22;
const ASSIST_R = 3.4, ASSIST_C = Math.cos(0.75), AUTO = 6; // a BITE turns toward a human it is nearly aimed at; seconds without a touch before a zombie walks by itself
const HIDE_MAX = 6, HIDE_SAFE = 2, POP_SAFE = 0.9, HIDE_LOCK = 2.5, HIDE_CD = 3, PULL_R = 1.5, TURN_T = 1.7, WAKE_T = 1.6;
const GREEN = new THREE.Color(0x86c25a), GREEN_D = new THREE.Color(0x3d6b2a);
const SAY = {
  start: ['THE PUNCH WAS SPIKED WITH SOMETHING', 'SOMEBODY CAME BACK WRONG', 'DO NOT LET THEM SLOW DANCE WITH YOU', 'THE DJ IS NOT STOPPING'],
  tag: (z, h) => [`${z} BIT ${h}`, `${h} IS DEAD ON THE DANCE FLOOR`, `${h} JOINED THE UNDEAD COMMITTEE`, `${z} ASKED ${h} TO DANCE. FOREVER.`, `${h} IS LOOKING A LITTLE GREEN`],
  pull: (z, h, s) => [`${z} FOUND ${h} ${s}`, `${h} WAS ${s}. WAS.`, `${z} CHECKED ${s}`],
  spotted: (h, s) => [`${h} GOT TOO SWEATY ${s}`, `${h} FELL OUT ${s}`, `${h} WAS SPOTTED ${s}`],
  shoveZ: (h, z) => [`${h} SHOVED ${z} INTO THE PUNCH`, `${h} PUSHED ${z} OVER`, `${z} GOT DUNKED ON BY ${h}`],
  shoveH: (a, b) => [`${a} THREW ${b} TO THE ZOMBIES`, `${a} SACRIFICED ${b}`, `${a} CHOSE VIOLENCE`],
  burst: (h, z, s) => [`${h} BURST OUT ${s} AND FLATTENED ${z}`, `SURPRISE, ${z}`, `${h} CAME OUT SWINGING`],
  crown: n => [`${n} IS PROM ROYALTY`, `ALL HAIL ${n}`, `${n} TOOK THE CROWN`],
  loose: (a, b) => [`${a} KNOCKED THE CROWN OFF ${b}`, `${b} LOST THE CROWN`],
  zcrown: (z, h) => [`${z} BIT THE CROWN OFF ${h}`, `ZOMBIE ROYALTY: ${z}`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default {
  id: 'zombieprom', title: 'ZOMBIE PROM', color: '#B6FF3B', phoneBg: '#120A1E', music: 'prom', musicVol: 0.42,
  tagline: 'One friend came to prom dead. It is catching.',
  tags: ['Top-down', 'Zombie tag', '3 rounds'],
  story: 'The gym has a disco ball, a punch bowl and a banner that says A NIGHT TO REMEMBER. Somebody spiked the punch with something that was not alcohol, and one of your friends is now slow, green and very interested in your neck. Every friend they bite joins them. The DJ will not stop the music.',
  how: ['One friend starts as the ZOMBIE: slow, but BITE lunges. Anyone a zombie touches turns into a zombie too.', 'Humans run. SHOVE knocks a zombie over, or knocks a friend down in front of one.', 'Walk into the photo booth, under the punch table, under the bleachers or into the mascot suit to HIDE. One at a time, and only for a few seconds. After your first two seconds in there, a zombie who BITES at the door pulls you out. Burst out first and you knock over whoever is waiting.', 'Halfway through, the PROM CROWN drops. A human still wearing it at the bell scores double. Three rounds, a new first zombie each time.'],
  phone: 'Human: stick runs, SHOVE.\nZombie: stick shambles, BITE lunges.',
  drinks: 'The first one bitten each round drinks 1. If nobody survives a round, the first zombie hands out 2.',
  wins: 'Most points: 3 for surviving a round (6 with the crown on), 1 for every friend you bite.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? Math.max(1, Math.min(3, ctx.opt('zpr', 3))) : n === 2 ? Math.max(1, Math.min(4, ctx.opt('zpr', 3) + 1)) : Math.max(1, Math.min(n, ctx.opt('zpr', 3))), LIMIT = Math.max(10, ctx.opt('zpt', 75)), CROWN_AT = Math.max(3, ctx.opt('zpcrown', Math.round(LIMIT * 0.45)));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0614); scene.fog = new THREE.Fog(0x0b0614, 30, 56);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 90);
    scene.add(new THREE.HemisphereLight(0xb9a6ff, 0x2a1530, 1.35));
    const key = new THREE.DirectionalLight(0xffe2f4, 1.25); key.position.set(-6, 22, 8); key.castShadow = L.sh; key.shadow.mapSize.set(L.map, L.map);
    Object.assign(key.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 2, far: 50 }); key.shadow.bias = -0.0008; scene.add(key);
    // two coloured lights for the neon wash; no shadows (a point light's shadow draws everything six times)
    const pink = new THREE.PointLight(0xff3fae, 60, 26, 1.4); pink.position.set(-7, 4.5, -2); const cyan = new THREE.PointLight(0x37e6ff, 60, 26, 1.4); cyan.position.set(7, 4.5, -2); scene.add(pink, cyan);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['zp-bite', 'kenney-impact/impactSoft_heavy_002.ogg'], ['zp-shove', 'kenney-impact/impactSoft_medium_002.ogg'], ['zp-fall', 'kenney-impact/impactPlank_medium_001.ogg'], ['zp-crown', 'kenney-jingles/jingles_SAX07.ogg'], ['zp-bell', 'kenney-impact/impactBell_heavy_001.ogg'], ['zp-hide', 'kenney-interface/close_002.ogg'], ['zp-out', 'kenney-interface/open_002.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.8) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the gym: a wooden court, painted lines, a stage with the DJ at the back, bleachers on the right -----
    const blocks = [], circles = [], props = []; // box { x0, x1, z0, z1 } and circle { x, z, r } blockers
    {
      // (the court is drawn in its own 1024 x 640; the boards run on past it to the walls and toward the camera)
      const c = document.createElement('canvas'); c.width = 1118; c.height = 748; const x = c.getContext('2d'); x.translate(27.6, 10.8);
      x.fillStyle = '#b0713f'; x.fillRect(-28, -11, 1118, 748);
      for (let r = -1; r < 47; r++) for (let k = -1; k < 8; k++) { const o = ((r + 1) * 97) % 170; x.fillStyle = `hsl(${24 + Math.random() * 6},${45 + Math.random() * 10}%,${38 + Math.random() * 9}%)`; x.fillRect(k * 180 - o, r * 16, 178, 15); }
      for (const [gx, gy, gw, gh, q] of [[-28, 600, 1118, 140, [0, 600, 0, 738]], [-28, -11, 70, 748, [42, 0, -28, 0]], [984, -11, 110, 748, [984, 0, 1090, 0]]]) { const g = x.createLinearGradient(...q); g.addColorStop(0, 'rgba(24,8,40,0)'); g.addColorStop(1, 'rgba(24,8,40,.62)'); x.fillStyle = g; x.fillRect(gx, gy, gw, gh); }
      x.strokeStyle = '#f4efe1'; x.lineWidth = 6; x.strokeRect(40, 40, 944, 560); x.beginPath(); x.moveTo(512, 40); x.lineTo(512, 600); x.stroke(); x.beginPath(); x.arc(512, 320, 90, 0, PI * 2); x.stroke();
      x.strokeStyle = '#e0306f'; x.lineWidth = 8; for (const s of [40, 984]) { x.beginPath(); x.arc(s, 320, 170, s < 512 ? -PI / 2 : PI / 2, s < 512 ? PI / 2 : PI * 1.5); x.stroke(); }
      x.fillStyle = '#e0306f'; x.font = '900 70px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.globalAlpha = 0.55; x.fillText('HAWKS', 512, 345); x.globalAlpha = 1;
      for (let k = 0; k < 170; k++) { x.save(); x.translate(Math.random() * 1060 - 10, Math.random() * 720); x.rotate(Math.random() * 6); x.fillStyle = ['#ff3fae', '#37e6ff', '#ffd23a', '#b6ff3b'][k % 4]; x.globalAlpha = 0.5; x.fillRect(-4, -1.5, 8, 3); x.restore(); } // last hour's confetti
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(28.4, 19)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.55, metalness: 0.05 }))); floor.rotation.x = -PI / 2; floor.position.set(0.5, 0, 1.3); floor.receiveShadow = true; scene.add(floor);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(80, 60)), keep(new THREE.MeshStandardMaterial({ color: 0x1a1022, roughness: 1 }))); out.rotation.x = -PI / 2; out.position.y = -0.01; scene.add(out);

      const gym = new THREE.Group(), prop = (bx, bz) => { const g = new THREE.Group(); g.position.set(bx, 0, bz); props.push(g); return g; }, table = prop(-6.4, -4.6), booth = prop(6.6, -4.8), suit = prop(-8.6, 4.4); // (the three that shake with somebody inside)
      // back wall with the stage, the DJ booth and two speaker stacks
      gym.add(P(new THREE.BoxGeometry(30, 7, 0.5), 0x2b1d3a, [0, 3.5, -8.4]), P(new THREE.BoxGeometry(14, 0.9, 2.2), 0x3a2648, [0, 0.45, -7.4]), P(new THREE.BoxGeometry(14.2, 0.12, 2.3), 0x14101a, [0, 0.93, -7.4]));
      gym.add(P(new THREE.BoxGeometry(2.6, 1.1, 0.9), 0x1a1a22, [0, 1.45, -7.3]), P(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18), 0x111111, [-0.6, 2.03, -7.3]), P(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18), 0x111111, [0.6, 2.03, -7.3]));
      for (const s of [-1, 1]) { gym.add(P(new THREE.BoxGeometry(1.3, 2.4, 1.1), 0x16121c, [s * 5.6, 2.1, -7.5])); for (const y of [1.5, 2.6]) gym.add(P(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 16), 0x3a3a44, [s * 5.6, y, -6.92], { r: [PI / 2, 0, 0] })); }
      blocks.push({ x0: -7.1, x1: 7.1, z0: -9, z1: -6.25 });
      // the bleachers on the right: hide under them (the gap at the front)
      for (let i = 0; i < 4; i++) gym.add(P(new THREE.BoxGeometry(2.6 - i * 0.55, 0.42, 5.6), i % 2 ? 0xd8d2c4 : 0xc8c0ae, [12.2 + i * 0.3, 0.42 * i + 0.21, 2.0]));
      gym.add(P(new THREE.BoxGeometry(0.1, 1.6, 5.6), 0x6a6070, [13.6, 0.8, 2.0]));
      // the punch table (cloth to the floor), the bowl and the cups
      table.add(P(new THREE.BoxGeometry(3.2, 0.95, 1.2), 0xff5fae, [0, 0.48, 0]), P(new THREE.BoxGeometry(3.3, 0.05, 1.3), 0xffd0ea, [0, 0.97, 0]));
      table.add(P(new THREE.SphereGeometry(0.45, 16, 8, 0, PI * 2, PI / 2, PI / 2), 0xd8f6ff, [0, 1.42, 0], { r: [PI, 0, 0] }), P(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), 0x7aff4a, [0, 1.38, 0]));
      for (let i = 0; i < 6; i++) table.add(P(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 8), 0xe03030, [-1.2 + i * 0.22 + (i > 2 ? 1.5 : 0), 1.08, 0.25]));
      // (the table and the booth block all the way back to the wall: a player could stand behind them where nobody on the couch saw them)
      blocks.push({ x0: -8.05, x1: -4.75, z0: -9, z1: -3.95 });
      // the photo booth: a box with a curtain on the front
      booth.add(P(new THREE.BoxGeometry(1.9, 2.4, 1.6), 0x3a3a52, [0, 1.2, 0]), P(new THREE.BoxGeometry(1.2, 2.0, 0.05), 0xffd23a, [0, 1.1, 0.82]), P(new THREE.BoxGeometry(2, 0.35, 1.7), 0xff3fae, [0, 2.55, 0]));
      for (let i = 0; i < 4; i++) booth.add(P(new THREE.BoxGeometry(0.06, 2.0, 0.05), 0xe0a81e, [-0.45 + i * 0.3, 1.1, 0.85]));
      blocks.push({ x0: 5.6, x1: 7.6, z0: -9, z1: -3.95 });
      // the mascot suit on a stand (an empty giant bird), front left
      suit.add(P(new THREE.CylinderGeometry(0.6, 0.75, 1.4, 12), 0x3a6fd8, [0, 0.7, 0]), P(new THREE.SphereGeometry(0.62, 14, 10), 0x3a6fd8, [0, 1.75, 0]), P(new THREE.ConeGeometry(0.22, 0.6, 8), 0xffc23a, [0, 1.7, 0.65], { r: [PI / 2, 0, 0] }), P(new THREE.SphereGeometry(0.16, 8, 6), 0xffffff, [-0.25, 1.95, 0.52]), P(new THREE.SphereGeometry(0.16, 8, 6), 0xffffff, [0.25, 1.95, 0.52]));
      suit.add(P(new THREE.SphereGeometry(0.07, 6, 5), 0x101018, [-0.23, 1.95, 0.67]), P(new THREE.SphereGeometry(0.07, 6, 5), 0x101018, [0.27, 1.95, 0.67]), P(new THREE.CylinderGeometry(0.5, 0.62, 0.8, 12), 0xe9f0ff, [0, 0.75, 0.16]), P(new THREE.ConeGeometry(0.12, 0.5, 5), 0xffc23a, [0, 2.5, 0]));
      circles.push({ x: -8.6, z: 4.4, r: 0.7 });
      for (const g of props) { bake(g, [], { shadows: true }); g.children.forEach(m => { m.receiveShadow = true; }); scene.add(g); }
      // round the edge, out of play: tables with cloths and a balloon each, flags along the back wall
      for (const [tx2, tz] of [[-12.3, -5.2], [-12.3, -1.2], [-12.3, 2.6], [-12.3, 6.4]]) { gym.add(P(new THREE.CylinderGeometry(0.62, 0.7, 0.8, 12), 0x5a3a8a, [tx2, 0.4, tz]), P(new THREE.CylinderGeometry(0.66, 0.66, 0.05, 14), 0xe8dcff, [tx2, 0.83, tz]), P(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), 0xdddddd, [tx2, 1.3, tz]), P(new THREE.SphereGeometry(0.3, 10, 8), [0xff3fae, 0x37e6ff, 0xffd23a, 0xb6ff3b][Math.abs(tz * 5 | 0) % 4], [tx2, 1.95, tz])); }
      for (let i = 0; i < 26; i++) { const fx = -12.5 + i, y = 6.2 - Math.abs(Math.sin(i / 26 * PI * 4)) * 0.55; gym.add(P(new THREE.ConeGeometry(0.26, 0.55, 3), [0xff3fae, 0x37e6ff, 0xffd23a, 0xb6ff3b][i % 4], [fx, y, -8.05], { r: [PI, 0, 0] })); }
      // balloon arches: two clusters that block, and the bleacher end
      for (const [bx, bz] of [[-3.6, 2.6], [3.6, 2.6]]) { circles.push({ x: bx, z: bz, r: 0.55 }); gym.add(P(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), 0xdddddd, [bx, 1.1, bz])); for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2; gym.add(P(new THREE.SphereGeometry(0.3, 10, 8), [0xff3fae, 0x37e6ff, 0xffd23a, 0xb6ff3b][k % 4], [bx + Math.cos(a) * 0.32, 2.0 + Math.sin(k * 2.1) * 0.25, bz + Math.sin(a) * 0.32])); } }
      blocks.push({ x0: 10.9, x1: 14, z0: -0.9, z1: 4.9 }); // (as far out as the lowest step is drawn)
      // side walls (just a lip, so the camera sees the floor)
      gym.add(P(new THREE.BoxGeometry(0.4, 2.2, 16), 0x2b1d3a, [-13.4, 1.1, 0]), P(new THREE.BoxGeometry(0.4, 2.2, 16), 0x2b1d3a, [14.4, 1.1, 0]));
      bake(gym, [], { shadows: true }); scene.add(gym); gym.children.forEach(m => { m.receiveShadow = true; });

      // the neon: unlit strips round the room, baked into one mesh with its own unlit material
      const neon = new THREE.Group();
      neon.add(P(new THREE.BoxGeometry(28, 0.12, 0.12), 0xff3fae, [0, 5.4, -8.1]), P(new THREE.BoxGeometry(28, 0.12, 0.12), 0x37e6ff, [0, 5.0, -8.1]), P(new THREE.BoxGeometry(14.2, 0.08, 0.08), 0xb6ff3b, [0, 0.96, -6.25]));
      neon.add(P(new THREE.BoxGeometry(0.1, 0.1, 15.5), 0xff3fae, [-13.15, 2.25, 0]), P(new THREE.BoxGeometry(0.1, 0.1, 15.5), 0x37e6ff, [14.15, 2.25, 0]));
      neon.add(P(new THREE.TorusGeometry(0.85, 0.06, 6, 28), 0xff3fae, [-9.6, 3.2, -8.1]), P(new THREE.TorusGeometry(0.6, 0.06, 6, 28), 0x37e6ff, [-9.6, 3.2, -8.1]), P(new THREE.TorusGeometry(0.85, 0.06, 6, 28), 0x37e6ff, [9.6, 3.2, -8.1]), P(new THREE.TorusGeometry(0.6, 0.06, 6, 28), 0xffd23a, [9.6, 3.2, -8.1]));
      bake(neon, [], { shadows: false }); neon.children.forEach(m => { if (m.userData.baked) m.material = keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); }); scene.add(neon);

      // the banner on the stage
      const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 160; const b = bc.getContext('2d');
      b.fillStyle = '#1b0f2a'; b.fillRect(0, 0, 1024, 160); b.font = 'italic 900 96px Oxanium, system-ui, sans-serif'; b.textAlign = 'center'; b.lineWidth = 10; b.strokeStyle = '#ff3fae'; b.strokeText('A NIGHT TO REMEMBER', 512, 112, 960); b.fillStyle = '#fff1fa'; b.fillText('A NIGHT TO REMEMBER', 512, 112, 960); // (fitted: its ends were cut off)
      const btx = keep(new THREE.CanvasTexture(bc)); btx.colorSpace = THREE.SRGBColorSpace;
      const ban = new THREE.Mesh(keep(new THREE.PlaneGeometry(9.6, 0.75)), keep(new THREE.MeshBasicMaterial({ map: btx, fog: false }))); ban.position.set(0, 0.47, -6.27); scene.add(ban); // across the front of the stage
    }

    // the DJ, and the lights behind them that jump with the music (one mesh each)
    const dj = new THREE.Group(); dj.add(P(new THREE.SphereGeometry(0.34, 14, 10), 0xe8e8f4, [0, 1.05, 0]), P(new THREE.CylinderGeometry(0.3, 0.38, 0.8, 12), 0xff3fae, [0, 0.4, 0]), P(new THREE.TorusGeometry(0.36, 0.05, 6, 16, PI), 0x111118, [0, 1.08, 0]), P(new THREE.SphereGeometry(0.13, 8, 6), 0x37e6ff, [-0.36, 1.05, 0]), P(new THREE.SphereGeometry(0.13, 8, 6), 0x37e6ff, [0.36, 1.05, 0]), P(new THREE.BoxGeometry(0.44, 0.13, 0.1), 0x111118, [0, 1.1, 0.29]));
    bake(dj, [], { shadows: false }); dj.position.set(0, 1.3, -7.75); scene.add(dj);
    const NB = 14, bars = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.26, 1, 0.08)), keep(new THREE.MeshBasicMaterial({ fog: false })), NB); bars.frustumCulled = false; scene.add(bars);
    for (let i = 0; i < NB; i++) bars.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i < 7 ? -8.5 : 6.7) + (i % 7) * 0.3, 2.4, -8.1));
    for (let i = 0; i < NB; i++) bars.setColorAt(i, new THREE.Color(0xff3fae).lerp(new THREE.Color(0x37e6ff), i / (NB - 1)));

    // ----- the disco ball and the light it throws: one InstancedMesh of coloured spots that wheel round the floor -----
    const ball = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(0.62, 1)), keep(new THREE.MeshStandardMaterial({ color: 0xe8e8f4, metalness: 0.9, roughness: 0.18, flatShading: true, emissive: 0x3a3450 })));
    ball.position.set(0, 7.4, -1.3); scene.add(ball);
    const cord = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, 3, 4)), keep(new THREE.MeshBasicMaterial({ color: 0x222222 }))); cord.position.set(0, 9.2, -1.3); scene.add(cord);
    const NS = 60, spots = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.22, 10)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })), NS);
    const spotA = [], spotR = [], SPOTC = [0xff3fae, 0x37e6ff, 0xffd23a, 0xb6ff3b, 0xffffff].map(h => new THREE.Color(h));
    for (let i = 0; i < NS; i++) { spotA.push(rnd() * PI * 2); spotR.push(1.2 + rnd() * 9.5); spots.setColorAt(i, SPOTC[i % SPOTC.length]); }
    spots.frustumCulled = false; scene.add(spots);
    const _o = new THREE.Object3D();
    // something flat on the floor, written straight into its mesh (sixty lights a frame through an Object3D left a lot to clean up)
    const flat = (mesh, i, x, y, z, s) => { const m = mesh.instanceMatrix.array, k = i * 16; m[k] = s; m[k + 1] = m[k + 2] = m[k + 3] = m[k + 4] = m[k + 5] = m[k + 7] = m[k + 8] = m[k + 10] = m[k + 11] = 0; m[k + 6] = -s; m[k + 9] = s; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1; };

    // ----- the hiding places: one person each, for a few seconds -----
    const [table0, booth0, suit0] = props;
    const HIDES = [
      { name: 'IN THE PHOTO BOOTH', x: 6.6, z: -3.45, bx: 6.6, bz: -4.8 },
      { name: 'UNDER THE PUNCH TABLE', x: -6.4, z: -3.45, bx: -6.4, bz: -4.6 },
      { name: 'UNDER THE BLEACHERS', x: 10.15, z: 2.0, bx: 12.2, bz: 2.0 },
      { name: 'IN THE MASCOT SUIT', x: -8.6, z: 5.4, bx: -8.6, bz: 4.4 },
    ].map(h => ({ ...h, occ: null, lock: 0, wig: 0 }));
    // round each door a ring of dots that is its clock: green free, white the first two safe seconds, yellow when a BITE pulls
    // you out, pink nearly over, dim while it is locked. The word lies in the middle. Two draw calls for all four.
    const ND = 14, dots = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.1, 10)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })), ND * HIDES.length); dots.frustumCulled = false; scene.add(dots);
    const DOT = { free: new THREE.Color(0xb6ff3b), safe: new THREE.Color(0xffffff), open: new THREE.Color(0xffd23a), late: new THREE.Color(0xff3fae), lock: new THREE.Color(0x5a5266) };
    for (let i = 0; i < ND * HIDES.length; i++) dots.setColorAt(i, DOT.free);
    {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.font = '900 46px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 8; x.strokeStyle = '#1b0f2a'; x.strokeText('HIDE', 64, 48, 118); x.fillStyle = '#b6ff3b'; x.fillText('HIDE', 64, 48, 118);
      const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const words = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1.2, 0.6)), keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })), HIDES.length); words.frustumCulled = false; scene.add(words);
      HIDES.forEach((h, i) => { _o.position.set(h.x, 0.035, h.z); _o.rotation.set(-PI / 2, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); words.setMatrixAt(i, _o.matrix); h.prop = [booth0, table0, null, suit0][i]; });
    }

    // ----- the prom crown -----
    const crown = { on: false, x: 0, z: 0, who: null, g: new THREE.Group() };
    {
      const gold = 0xffc83a, cg = new THREE.Group(); cg.add(P(new THREE.CylinderGeometry(0.26, 0.24, 0.16, 12, 1, true), gold, [0, 0.08, 0]));
      for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; cg.add(P(new THREE.ConeGeometry(0.07, 0.2, 5), gold, [Math.cos(a) * 0.24, 0.24, Math.sin(a) * 0.24]), P(new THREE.SphereGeometry(0.04, 6, 5), [0xff3fae, 0x37e6ff, 0xb6ff3b][k % 3], [Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24])); }
      bake(cg, [], { shadows: true }); cg.scale.setScalar(1.5); crown.g.add(cg); crown.mesh = cg; crown.g.visible = false; scene.add(crown.g);
      crown.glow = new THREE.Mesh(keep(new THREE.CircleGeometry(0.9, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }))); crown.glow.rotation.x = -PI / 2; crown.glow.position.y = 0.05; crown.g.add(crown.glow);
    }

    // ----- the people -----
    // under everyone a ring in their colour, under every zombie a green glow: one draw call each for the whole room
    const NP = n + (n === 1 ? 1 : 0), ringI = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.42, 0.55, 24)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false })), NP), auraI = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(3, 3)), keep(new THREE.MeshBasicMaterial({ map: glowTex(keep, { falloff: 1.3 }), color: 0x4dff1a, transparent: true, opacity: 0.95, depthWrite: false })), NP);
    for (const m of [ringI, auraI]) { m.frustumCulled = false; scene.add(m); } for (let i = 0; i < NP; i++) ringI.setColorAt(i, GREEN);
    // smoke: a bite, a fall, a door bursting open, and what comes off a walking zombie
    const NPF = 56, smoke = softPuffs(NPF, keep, { soft: 1.3 }), pf = Array.from({ length: NPF }, () => ({ t: 0, T: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, a: 0 })); let pfi = 0; scene.add(smoke.mesh);
    const puffAt = (x, y, z, vx, vy, vz, s, T1, color, a) => { const p = pf[pfi], i = pfi; pfi = (pfi + 1) % NPF; p.t = p.T = T1; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = s; p.a = a; smoke.set(i, x, y, z, s, color, a); };
    const burst = (x, z, color, k = 8, v = 2.4, a = 0.6) => { for (let i = 0; i < k; i++) { const q = i / k * PI * 2 + Math.random(); puffAt(x, 0.5, z, Math.cos(q) * v, 0.8 + Math.random(), Math.sin(q) * v, 0.38, 0.7, color, a); } };
    // confetti for whoever is still alive at the bell
    const NC = 80, conf = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.2, 0.11)), keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), NC), cf = []; conf.frustumCulled = false; conf.visible = false; scene.add(conf);
    for (let i = 0; i < NC; i++) { conf.setColorAt(i, SPOTC[i % 4]); cf.push([0, 0, 0, 0, 0, 0]); }
    // a follow spot: gold on the crown while it lies there, white on the last human
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.35, 1, 7, 20, 1, true)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false }))); beam.position.y = 3.5; beam.visible = false; scene.add(beam);
    const rc = new THREE.Color();
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      scene.add(ch.root);
      // the colours baked into this body, so a zombie can go green and come back for the next round
      const cols = []; ch.root.traverse(o => { if (o.isMesh && o.userData.baked && o.geometry.attributes.color) cols.push([o.geometry.attributes.color, o.geometry.attributes.color.array.slice()]); });
      const arms = ch.body.children.filter(o => o.isGroup && Math.abs(Math.abs(o.position.x) - 0.31) < 0.001 && Math.abs(o.position.y - 0.56) < 0.001);
      return { seat, i, ch, tag, col: new THREE.Color(ctx.color(seat)), idle: 0, auto: false, moved: false, near: 99, cols, arms, x: 0, z: 0, h: 0, vx: 0, vz: 0, z_: false, first: false, turn: 0, stun: 0, wake: 0, lunge: 0, cd: 0, hid: null, hideT: 0, hideCd: 0, leaveT: 0, grace: 0, crown: false,
        pts: 0, bites: 0, survived: 0, firsts: 0, wipes: 0, bitten: 0, shoves: 0, botA: rnd() * 6, botT: 0, botDir: null, botGoal: null, ui: '' };
    });
    const green = (c, k) => { for (const [a, src] of c.cols) { const d = a.array; for (let j = 0; j < d.length; j += 3) { const l = (src[j] + src[j + 1] + src[j + 2]) / 3, tc = l > 0.35 ? GREEN : GREEN_D; d[j] = src[j] + (tc.r * (0.6 + l) - src[j]) * k; d[j + 1] = src[j + 1] + (tc.g * (0.6 + l) - src[j + 1]) * k; d[j + 2] = src[j + 2] + (tc.b * (0.6 + l) - src[j + 2]) * k; } a.needsUpdate = true; } };
    const unGreen = c => { for (const [a, src] of c.cols) { a.array.set(src); a.needsUpdate = true; } };
    // one player: the gym teacher comes back wrong and chases them
    const house = n === 1 ? (() => {
      const ch = ctx.makeChar({ head: 0, arms: 0, legs: 0, color: 6 }, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS); scene.add(ch.root);
      const tag = ctx.nameTag('COACH', '#B6FF3B', { scale: 1.7 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const cols = []; ch.root.traverse(o => { if (o.isMesh && o.userData.baked && o.geometry.attributes.color) cols.push([o.geometry.attributes.color, o.geometry.attributes.color.array.slice()]); });
      const arms = ch.body.children.filter(o => o.isGroup && Math.abs(Math.abs(o.position.x) - 0.31) < 0.001 && Math.abs(o.position.y - 0.56) < 0.001);
      return { seat: { name: 'COACH', bot: true, uid: '_coach' }, i: -1, npc: true, ch, tag, col: new THREE.Color(0xb6ff3b), idle: 0, auto: false, moved: true, near: 99, cols, arms, x: 0, z: 0, h: 0, vx: 0, vz: 0, z_: true, first: true, turn: 0, stun: 0, wake: 0, lunge: 0, cd: 0, hid: null, hideT: 0, hideCd: 0, leaveT: 0, grace: 0, crown: false, pts: 0, bites: 0, botA: 0, botT: 0, botGoal: null };
    })() : null;
    const ALL = house ? [...Cs, house] : Cs;
    const order = shuffle(Cs, rnd); // who starts as the zombie, in turn

    // ----- the HUD: a neon scoreboard -----
    hud.innerHTML = `<div class="zp-board"><span class="zp-h"><b>0</b>HUMANS</span><span class="zp-clock">1:15</span><span class="zp-z"><b>0</b>ZOMBIES</span></div>
      <div class="zp-round"></div><div class="zp-roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}">${esc(c.seat.name)}<b></b></span>`).join('')}</div><div class="zp-say"></div><div class="zp-title">PROM NIGHT '86</div>`;
    const el = { h: hud.querySelector('.zp-h b'), z: hud.querySelector('.zp-z b'), clock: hud.querySelector('.zp-clock'), round: hud.querySelector('.zp-round'), say: hud.querySelector('.zp-say'), roster: [...hud.querySelectorAll('.zp-roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('zed', c.z_); e.querySelector('b').textContent = (c.z_ ? ' 🧟' : c.hid ? ' 🙈' : '') + (c.crown ? ' 👑' : '') + ' ' + c.pts; });

    let T = 0, phase = 'intro', pt = 0, round = 0, clock = LIMIT, firstBit = null, firstZ = null, shake = 0, crownDone = false, beatT = 0;
    let AUTO_T = ctx.opt('zpauto', TEST ? 1e6 : AUTO);
    const G = { scene, camera, done: false, get last() { return last; }, set auto(v) { AUTO_T = v; }, results: [], headline: '', Cs, hides: HIDES, crown, house,
      get phase() { return phase; }, get round() { return round; }, get clock() { return clock; }, set clock(v) { clock = v; }, get firstZ() { return firstZ; }, get firstBit() { return firstBit; } };
    let HU = [], ZO = []; const humans = () => HU, zombies = () => ZO; // (made new only when somebody turns, so a loop over one keeps its own list)
    const recount = () => { HU = ALL.filter(c => !c.z_); ZO = ALL.filter(c => c.z_); el.h.textContent = HU.filter(c => !c.npc).length; el.z.textContent = ZO.length; };
    let lastS = -1, last = null; // the clock as written; the last human left

    // ----- the phones -----
    const humanScreen = c => { if (c.npc || c.ui === 'h') return; c.ui = 'h'; ctx.screen(c.seat, { kind: 'stick', hint: 'Run. Hide. Shove.', buttons: [{ label: 'SHOVE', sub: 'whoever is in front' }] }); };
    const hiderScreen = c => { if (c.npc || c.ui === 'd') return; c.ui = 'd'; ctx.screen(c.seat, { kind: 'stick', hint: 'Let go to stay hidden.', buttons: [{ label: 'BURST OUT', sub: 'or push the stick' }] }); };
    const zombieScreen = c => { if (c.npc || c.ui === 'z') return; c.ui = 'z'; ctx.screen(c.seat, { kind: 'stick', hint: 'You are a zombie. Get them.', buttons: [{ label: 'BITE', sub: 'lunge, or pull them out of hiding' }], theme: { acc: '#B6FF3B', bg: '#0C160A' } }); };

    function setZombie(c, on) {
      c.z_ = on; if (on) green(c, 1); else unGreen(c);
      recount();
    }
    function startRound() {
      round++; phase = 'intro'; pt = TEST ? 1 : 3; clock = LIMIT; firstBit = null; crownDone = false;
      last = null; beam.visible = false; conf.visible = false;
      firstZ = house || order.reduce((a, c) => { const k = c.firsts * 2 + (c.seat.on === false ? 1 : 0), ka = a ? a.firsts * 2 + (a.seat.on === false ? 1 : 0) : 99; return k < ka ? c : a; }, null); // in turn; somebody whose phone is gone goes last

      crown.on = false; crown.who = null; crown.g.visible = false;
      for (const h of HIDES) { h.occ = null; h.lock = 0; }
      const hs = ALL.filter(c => c !== firstZ);
      hs.forEach((c, k) => { const a = k / Math.max(1, hs.length) * PI * 2 + 0.4, r = 4.6; Object.assign(c, { x: Math.cos(a) * r * 1.35, z: 0.4 + Math.sin(a) * r * 0.85, h: Math.atan2(Math.cos(a), Math.sin(a)) }); });
      Object.assign(firstZ, { x: 0, z: 0.4, h: 0 });
      for (const c of ALL) {
        Object.assign(c, { vx: 0, vz: 0, turn: 0, stun: 0, wake: 0, lunge: 0, cd: 0, hid: null, hideT: 0, hideCd: 0, leaveT: 0, grace: 0, safe: 0, tough: 0, buf: 0, shv: 0, shA: 0, near: 99, stink: 0, door: '', armed: false, moved: !!(c.npc || c.seat.bot), idle: Math.min(c.idle, AUTO_T - 1.5), auto: false, crown: false, first: c === firstZ, botGoal: null, botDir: null, botT: 0, ui: '' });
        setZombie(c, c === firstZ); c.ch.root.visible = true; c.ch.st.move = 'stand'; c.ch.hold(null);
        if (c.npc) continue;
        if (c.z_) zombieScreen(c); else humanScreen(c);
        ctx.status(c.seat, { msg: c.z_ ? `ROUND ${round}: YOU ARE THE ZOMBIE` : `ROUND ${round} OF ${ROUNDS}` });
      }
      if (!firstZ.npc) { firstZ.firsts++; ctx.vibrate(firstZ.seat, 400); }
      el.round.textContent = `ROUND ${round} / ${ROUNDS}`;
      roster(); say(round === 1 ? pickOf(SAY.start) : `ROUND ${round}. THE PUNCH IS STILL OUT.`);
      ctx.banner(`${firstZ.seat.name} CAME BACK WRONG`, 'everyone else: RUN', TEST ? 0.8 : 2.6);
    }
    function bite(z, h, how) { // z turns h
      if (h.z_ || h.turn > 0) return;
      if (h.hid) { h.hid.occ = null; h.hid.lock = HIDE_LOCK; h.hid = null; h.ch.root.visible = true; }
      h.turn = TURN_T; h.stun = 0; h.lunge = 0; h.vx = h.vz = 0; h.bitten++; h.buf = h.shv = 0; const paid = !z.npc && !z.auto; // (a zombie that walks by itself scores nothing)
      if (h.crown) { h.crown = false; if (!z.npc) { z.crown = true; if (paid) z.pts += 2; say(pickOf(SAY.zcrown(z.seat.name, h.seat.name))); } else { crown.who = null; crown.x = h.x; crown.z = h.z; } }
      setZombie(h, true); burst(h.x, h.z, 0x8dff3a, 10); h.idle = Math.min(h.idle, AUTO_T - 1.5); h.auto = false;
      if (paid) { z.pts++; z.bites++; }
      if (!firstBit) { firstBit = h; }
      shake = 0.45; snd('zp-bite', 'thud', 1); ctx.tone({ type: 'sawtooth', f0: 220, f1: 70, dur: 0.45, vol: 0.14 });
      if (!h.npc) { ctx.vibrate(h.seat, 450); zombieScreen(h); ctx.status(h.seat, { msg: 'YOU ARE A ZOMBIE NOW' }); }
      if (how !== 'crown') say(how ? pickOf(SAY.pull(z.seat.name, h.seat.name, how)) : pickOf(SAY.tag(z.seat.name, h.seat.name)));
      roster();
      if (!humans().length) endRound();
      else if (HU.length === 1 && n > 2 && !last) { last = HU[0]; ctx.banner(`${last.seat.name} IS THE LAST HUMAN`, 'everyone else: get them', TEST ? 0.6 : 1.3); if (!last.npc) ctx.vibrate(last.seat, 300); }
    }
    // knocked over: nobody can be put down again the moment they are up, or one friend with a SHOVE kept a zombie on the floor all round
    function knock(v, vx, vz, t) { v.vx = vx; v.vz = vz; v.lunge = 0; v.shv = 0; if (v.tough > 0) { v.vx *= 0.8; v.vz *= 0.8; return false; } v.stun = t; v.tough = t + (v.z_ ? TOUGH_Z : TOUGH_H); burst(v.x, v.z, 0xd8c8b0, 5, 1.6, 0.4); return true; }
    function loose(v, by, fx, fz) { // the crown comes off whoever got shoved
      if (!v.crown) return; v.crown = false; crown.who = null; crown.wait = 0.6; let k = 1.8; while (k > 0 && blocked(v.x + fx * k, v.z + fz * k, 0.5)) k -= 0.3;
      crown.x = v.x + fx * Math.max(0, k); crown.z = v.z + fz * Math.max(0, k); say(pickOf(SAY.loose(by.seat.name, v.seat.name))); snd('zp-crown', 'ding', 0.5); roster();
    }
    function hide(c, s, sx = 0, sy = 0) { c.armed = Math.hypot(sx, sy) < 0.35; c.inx = sx; c.iny = sy; c.buf = 0; c.hid = s; s.occ = c; c.hideT = HIDE_MAX; c.leaveT = 0; c.vx = c.vz = 0; c.x = s.x; c.z = s.z; c.ch.root.visible = false; s.wig = 0.4; snd('zp-hide', 'click', 0.6); c.door = ''; c.atDoor = false; hiderScreen(c); hidMsg(c); roster(); }
    // the phone of a hider: how long is left, and that somebody is at the door (a buzz too, where phones can)
    function hidMsg(c) { if (c.npc) return; const s = c.hid, left = Math.max(1, Math.ceil(c.hideT)); let at = false; for (const z of ZO) if (z.turn <= 0 && z.stun <= 0 && Math.hypot(z.x - s.x, z.z - s.z) < 1.7) at = true;
      if (c.door && at === c.atDoor && left === c.doorS) return; c.doorS = left; const m = `${at ? 'SOMEBODY IS AT THE DOOR' : `HIDING ${s.name}`} · ${left}`; if (at && !c.atDoor) ctx.vibrate(c.seat, 120); c.atDoor = at; c.door = m; ctx.status(c.seat, { msg: m }); }
    function unhide(c, spotted, quiet) {
      const s = c.hid; if (!s) return; s.occ = null; s.lock = HIDE_LOCK; c.hid = null; c.hideCd = HIDE_CD; c.ch.root.visible = true;
      const dx = s.x - s.bx, dz = s.z - s.bz, d = Math.hypot(dx, dz) || 1; c.x = s.x + dx / d * 0.5; c.z = s.z + dz / d * 0.5; c.h = Math.atan2(dx, dz); c.grace = 0.5; c.safe = POP_SAFE;
      // bursting out on purpose knocks over any zombie waiting at the door
      if (!spotted && !quiet) for (const z of zombies()) { if (z.turn > 0) continue; const ex = z.x - c.x, ez = z.z - c.z, ed = Math.hypot(ex, ez); if (ed < 1.6) { z.tough = 0; knock(z, ex / (ed || 1) * 6, ez / (ed || 1) * 6, KNOCK); loose(z, c, ex / (ed || 1), ez / (ed || 1)); c.bursts = (c.bursts || 0) + 1; say(pickOf(SAY.burst(c.seat.name, z.seat.name, s.name))); snd('zp-fall', 'thud', 0.9); } }
      burst(c.x, c.z, 0xffffff, 5, 1.8, 0.35); if (!c.z_) humanScreen(c);
      snd('zp-out', 'click', 0.6); if (spotted) say(pickOf(SAY.spotted(c.seat.name, s.name))); if (!c.npc) ctx.status(c.seat, { msg: spotted ? 'SPOTTED!' : 'OUT IN THE OPEN' }); roster();
    }
    function dropCrown() {
      crownDone = true; crown.on = true; crown.wait = 0; crown.who = null; for (const c of ALL) c.crown = false;
      // somewhere on the dance floor away from the zombies
      let best = null, bd = -1; for (let k = 0; k < 14; k++) { const x = -7 + rnd() * 14, z = -2 + rnd() * 7; if (blocked(x, z, 0.6)) continue; const d = Math.min(...zombies().map(o => Math.hypot(o.x - x, o.z - z))); if (d > bd) { bd = d; best = [x, z]; } }
      [crown.x, crown.z] = best || [0, 3]; crown.g.visible = true; crown.g.position.set(crown.x, 0, crown.z); crown.mesh.position.y = 0.5;
      ctx.banner('THE PROM CROWN', 'grab it and survive: double points', TEST ? 0.8 : 1.4); snd('zp-crown', 'ding', 0.7); say('THE CROWN IS UP FOR GRABS');
    }
    function endRound() {
      if (phase !== 'play') return; phase = 'over'; pt = TEST ? 1.2 : 3.4;
      beam.visible = false; const left = humans().filter(c => !c.npc);
      for (const c of left) { if (c.moved) { c.survived++; c.pts += c.crown ? 6 : 3; } if (c.hid) unhide(c, false, true); c.ch.st.move = 'cheer'; }
      if (left.length) { conf.visible = true; cf.forEach((f, i) => { const c = left[i % left.length], a = Math.random() * PI * 2; f[0] = c.x; f[1] = 1.8; f[2] = c.z; f[3] = Math.cos(a) * (1 + Math.random() * 2.5); f[4] = 4 + Math.random() * 4; f[5] = Math.sin(a) * (1 + Math.random() * 2.5); }); }
      for (const c of zombies()) if (c.turn <= 0) c.ch.st.move = 'dance';
      const wipe = !humans().length;
      if (wipe && !firstZ.npc) { firstZ.wipes++; firstZ.pts += 2; }
      ctx.banner(wipe ? 'EVERYBODY IS A ZOMBIE' : `${left.map(c => c.seat.name).join(' & ')} SURVIVED PROM`, wipe && !firstZ.npc ? `${firstZ.seat.name} hands out 2` : firstBit ? `${firstBit.seat.name} got bitten first: that is a sip` : '', pt);
      snd('zp-bell', 'ding', 0.8); roster();
      for (const c of Cs) { c.ui = ''; ctx.screen(c.seat, { kind: 'wait', title: c.z_ ? (c === firstZ ? (wipe ? 'You got everyone' : 'Patient zero') : 'Zombie') : 'You survived prom', body: c === firstBit ? 'Bitten first. Drink.' : `Points: ${c.pts}` }); }
      if (firstBit && !firstBit.npc) firstBit.fb = (firstBit.fb || 0) + 1;
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.pts)), top = Cs.filter(c => c.pts === best && best > 0);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: c.fb || 0, give: c.wipes * 2, win: top.includes(c), note: `${c.pts} pts · survived ${c.survived} · bit ${c.bites}${c.fb ? ` · bitten first ${c.fb}×` : ''}` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'are' : 'is'} PROM ROYALTY` : 'Nobody survived prom';
      G.done = true;
    }

    // ----- moving circles round the gym -----
    function blocked(x, z, r) { if (x < X0 + r || x > X1 + 2.4 - r || z < Z0 + r || z > Z1 - r) return true; for (const b of blocks) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true; for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true; return false; }
    function push(o, r) {
      for (const c of circles) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { o.x = c.x + dx / d * m; o.z = c.z + dz / d * m; } }
      for (const b of blocks) { const nx = Math.max(b.x0, Math.min(b.x1, o.x)), nz = Math.max(b.z0, Math.min(b.z1, o.z)), dx = o.x - nx, dz = o.z - nz, d = Math.hypot(dx, dz);
        if (d < r) { if (d > 1e-4) { o.x = nx + dx / d * r; o.z = nz + dz / d * r; } else { const l = o.x - b.x0, rr = b.x1 - o.x, t = o.z - b.z0, bb = b.z1 - o.z, m = Math.min(l, rr, t, bb); if (m === l) o.x = b.x0 - r; else if (m === rr) o.x = b.x1 + r; else if (m === t) o.z = b.z0 - r; else o.z = b.z1 + r; } } }
      o.x = Math.max(X0 + r, Math.min(X1 + 2.4 - r, o.x)); o.z = Math.max(Z0 + r, Math.min(Z1 - r, o.z));
    }

    // ----- bots -----
    // straight at it, or round the corner of whatever is in the way (they used to walk on the spot against the punch table)
    const crosses = (b, x, z, tx, tz, r) => {
      const dx = tx - x || 1e-9, dz = tz - z || 1e-9, ax = (b.x0 - r - x) / dx, bx = (b.x1 + r - x) / dx, az = (b.z0 - r - z) / dz, bz = (b.z1 + r - z) / dz;
      return Math.max(0, Math.min(ax, bx), Math.min(az, bz)) < Math.min(1, Math.max(ax, bx), Math.max(az, bz));
    };
    function way(c, tx, tz) {
      for (const b of blocks) if (crosses(b, c.x, c.z, tx, tz, 0.36)) {
        let best = null, bd = 1e9; for (let q = 0; q < 4; q++) { const qx = q & 1 ? b.x1 + 0.6 : b.x0 - 0.6, qz = q & 2 ? b.z1 + 0.6 : b.z0 - 0.6; if (blocked(qx, qz, 0.41) || crosses(b, c.x, c.z, qx, qz, 0.36)) continue; const d = Math.hypot(qx - c.x, qz - c.z) + Math.hypot(tx - qx, tz - qz); if (d < bd) { bd = d; best = [qx, qz]; } }
        if (best) { tx = best[0]; tz = best[1]; } break;
      }
      let dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      for (const o of circles) { const ox = o.x - c.x, oz = o.z - c.z, al = ox * dx + oz * dz, off = ox * dz - oz * dx, m = o.r + RAD + 0.05; if (al > 0 && al < Math.min(d, 2.2) && Math.abs(off) < m) { const s = off > 0 ? 1 : -1, px = o.x - dz * s * (m + 0.15) - c.x, pz = o.z + dx * s * (m + 0.15) - c.z, pd = Math.hypot(px, pz) || 1; return [px / pd, pz / pd]; } }
      return [dx, dz];
    }
    function botHuman(c) {
      const zs = zombies().filter(z => z.turn <= 0); let mx = 0, mz = 0, near = 99, nz = null;
      for (const z of zs) { const dx = c.x - z.x, dz = c.z - z.z, d = Math.hypot(dx, dz) || 0.01; if (d < near) { near = d; nz = z; } if (d < 8) { mx += dx / d / d; mz += dz / d / d; } }
      if (c.hid) { // stay hidden while a zombie is close; slip out early when the coast is clear
        const door = zs.find(z => Math.hypot(z.x - c.hid.x, z.z - c.hid.z) < 1.5);
        if (door && c.hideT < HIDE_MAX - HIDE_SAFE + 0.3 - c.botA * 0.1) { const s = c.hid, dx = s.x - s.bx, dz = s.z - s.bz, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: false }; }
        if (near > 5 && c.hideT < HIDE_MAX - 1.5) { const s = c.hid, dx = s.x - s.bx, dz = s.z - s.bz, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: false }; }
        return { x: 0, y: 0, press: false };
      }
      // grab the crown if it is near and the zombies are not
      if (crown.on && !crown.who) { const d = Math.hypot(crown.x - c.x, crown.z - c.z) || 1; if (d < 6 && near > 2.6) return { x: (crown.x - c.x) / d, y: -(crown.z - c.z) / d, press: false }; }
      // duck into a hiding place when a zombie gets close and one is right there
      if (near < 3.6 && near > 2.2 && c.hideCd <= 0) { const s = HIDES.find(s => !s.occ && s.lock <= 0 && Math.hypot(s.x - c.x, s.z - c.z) < 3 && Math.hypot(s.x - nz.x, s.z - nz.z) > near + 0.5); if (s) { const d = Math.hypot(s.x - c.x, s.z - c.z) || 1; return { x: (s.x - c.x) / d, y: -(s.z - c.z) / d, press: false }; } }
      // a zombie right on top of you: turn and SHOVE it over
      if (nz && near < 1.5 && c.cd <= 0 && nz.tough <= 0 && Math.random() < 0.14) { const d = near || 1; return { x: (nz.x - c.x) / d, y: -(nz.z - c.z) / d, press: true }; }
      // look along 16 ways out and take the one that ends furthest from every zombie, clear of walls and the crowd
      if (near > 7) return { x: Math.sin(T * 0.5 + c.botA) * 0.35, y: Math.cos(T * 0.4 + c.botA) * 0.35, press: false };
      // (a choice holds for a fifth of a second, and the way it is going wins a tie, or the bot dithers on the spot)
      if (c.botDir && T < c.botT) return { x: c.botDir[0], y: -c.botDir[1], press: false };
      let best = -1e9, bx = 0, bz = 0;
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * PI * 2, dx = Math.sin(a), dz = Math.cos(a); let sc = 0;
        for (const L of LOOK) { const px = c.x + dx * L, pz = c.z + dz * L; if (blocked(px, pz, RAD + 0.1)) { sc -= 8; continue; }
          let zd = 99; for (const z of zs) zd = Math.min(zd, Math.hypot(px - z.x, pz - z.z)); sc += Math.min(zd, 9);
          const wall = Math.min(px - X0, X1 - px + 1.2, pz - Z0, Z1 - pz); sc -= Math.max(0, 2.5 - wall) * 2;
          for (const o of ALL) if (o !== c && !o.z_ && !o.hid) { const od = Math.hypot(px - o.x, pz - o.z); if (od < 1.4) sc -= (1.4 - od) * 0.8; } }
        sc += (dx * mx + dz * mz) / (Math.hypot(mx, mz) || 1) * 1.5; // a nudge straight away from the zombies
        if (c.botDir) sc += (dx * c.botDir[0] + dz * c.botDir[1]) * 1.2;
        if (sc > best) { best = sc; bx = dx; bz = dz; }
      }
      c.botDir = [bx, bz]; c.botT = T + 0.2;
      return { x: bx, y: -bz, press: false };
    }
    function botZombie(c) {
      const hs = humans().filter(h => h.turn <= 0); if (!hs.length) return { x: 0, y: 0, press: false };
      let tgt = null, td = 99; for (const h of hs) { const hx = h.hid ? h.hid.x : h.x, hz = h.hid ? h.hid.z : h.z, d = Math.hypot(hx - c.x, hz - c.z) + (h.hid ? (h.hideT > HIDE_MAX - HIDE_SAFE ? 6 : 2.5) : 0) - (h.crown ? 2 : 0); if (d < td) { td = d; tgt = h; } }
      const hx = tgt.hid ? tgt.hid.x : tgt.x, hz = tgt.hid ? tgt.hid.z : tgt.z, dx = hx - c.x, dz = hz - c.z, d = Math.hypot(dx, dz) || 1;
      const press = c.cd <= 0 && (tgt.hid ? d < PULL_R * 0.9 : d < 2.1) && Math.random() < (c.npc ? 0.04 : 0.12);
      const [wx, wz] = way(c, hx, hz); return { x: wx, y: -wz, press };
    }

    // ----- the game -----
    function shoveNow(c) { // a zombie in reach on any side (you turn to it), or a friend in front
      const fx0 = Math.sin(c.h), fz0 = Math.cos(c.h); let v = null, vd = 99;
      for (const o of ALL) { if (o === c || o.hid || o.turn > 0 || o.stun > 0 || o.wake > 0) continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (o.z_ ? d < SHOVE_ZR : d < SHOVE_R && dx * fx0 + dz * fz0 > 0.35 * d) { const k = o.z_ ? d - 9 : d; if (k < vd) { v = o; vd = k; } } }
      if (!v) return; const d = Math.hypot(v.x - c.x, v.z - c.z) || 1, fx = v.z_ ? (v.x - c.x) / d : fx0, fz = v.z_ ? (v.z - c.z) / d : fz0; c.h = Math.atan2(fx, fz); c.shv = 0; c.shoves++; if (v.z_) c.safe = Math.max(c.safe, 0.3);
      const down = knock(v, fx * 7, fz * 7, v.z_ ? KNOCK : SAT), had = v.crown; loose(v, c, fx, fz);
      if (v.z_) { if (!had && down) say(pickOf(SAY.shoveZ(c.seat.name, v.seat.name))); snd('zp-fall', 'thud', down ? 0.9 : 0.5); }
      else { if (!had && down) say(pickOf(SAY.shoveH(c.seat.name, v.seat.name))); snd('zp-shove', 'thud', 0.8); }
      if (!v.npc) ctx.vibrate(v.seat, 160);
    }
    function act(c, sx, sy, press, dt) {
      c.cd -= dt; c.hideCd -= dt; c.grace -= dt; c.safe -= dt; c.tough -= dt; c.shA -= dt; c.buf = press ? BUF : c.buf - dt; // (these run on while somebody is down or hidden)
      if (c.turn > 0) { c.turn -= dt; c.ch.st.move = 'sit'; if (c.turn <= 0) { c.ch.st.move = 'stand'; c.wake = 0.4; } return; }
      if (c.hid) { // hiding: the stick pushed hard for a moment walks you out; time runs out and you are spotted
        c.hideT -= dt; c.hid.wig = Math.max(c.hid.wig, c.hideT < 1.5 ? 0.25 : 0.06);
        // (the stick that walked you in does not count: let go first, or push another way. It used to throw everyone straight out again.)
        const m = Math.hypot(sx, sy); if (!c.armed && (m < 0.35 || sx * c.inx + sy * c.iny < 0.5 * m * Math.hypot(c.inx, c.iny))) c.armed = true;
        if (c.armed && m > 0.6) c.leaveT += dt; else c.leaveT = 0;
        if (c.leaveT > 0.2 || press) unhide(c, false); else if (c.hideT <= 0) unhide(c, true); else hidMsg(c);
        return;
      }
      if (c.stun > 0) { c.stun -= dt; c.ch.st.move = 'sit'; c.vx *= 1 - Math.min(1, dt * 5); c.vz *= 1 - Math.min(1, dt * 5); c.x += c.vx * dt; c.z += c.vz * dt; push(c, RAD); return; }
      if (c.wake > 0) { c.wake -= dt; c.ch.st.move = 'stand'; return; }
      const m = Math.min(1, Math.hypot(sx, sy));
      if (m > 0.15) c.h = Math.atan2(sx, -sy);
      if (c.lunge > 0) { c.lunge -= dt; c.h = c.lh; c.vx = Math.sin(c.h) * LUNGE_V; c.vz = Math.cos(c.h) * LUNGE_V; }
      else {
        const sp = c.z_ ? (c.first ? ZOMBIE_V : ZOMBIE_V2) + (LIMIT - clock) * RAMP : HUMAN_V * (c.crown ? 0.94 : 1);
        c.vx += (sx * sp - c.vx) * Math.min(1, dt * (c.z_ ? 6 : 10)); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * (c.z_ ? 6 : 10));
      }
      c.ch.st.move = c.z_ ? (m > 0.15 || c.lunge > 0 ? 'stomp' : 'stand') : m > 0.15 ? 'run' : 'stand'; c.ch.st.rate = 13;
      if (c.buf > 0 && c.cd <= 0) { c.buf = 0;
        if (c.z_) { // BITE: at a hiding place, pull out whoever is in there; anywhere else, lunge
          c.cd = LUNGE_CD; c.ch.st.squash = 0.5;
          const s = HIDES.find(s => s.occ && s.occ.hideT < HIDE_MAX - HIDE_SAFE && Math.hypot(s.x - c.x, s.z - c.z) < PULL_R);
          if (s) { const h = s.occ; c.h = Math.atan2(s.x - c.x, s.z - c.z); bite(c, h, s.name); }
          else { // a lunge turns toward a human it is nearly aimed at
            let bd = ASSIST_R, bh = null; for (const h of HU) { if (h.hid || h.turn > 0) continue; const dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz) || 1; if (d < bd && (dx * Math.sin(c.h) + dz * Math.cos(c.h)) / d > ASSIST_C) { bd = d; bh = Math.atan2(dx, dz); } } if (bh !== null) c.lh = c.h = bh; else c.lh = c.h;
            c.lunge = LUNGE_T; ctx.tone({ type: 'square', f0: 160, f1: 90, dur: 0.18, vol: 0.08 }); }
        } else { // SHOVE: the arms are out for a fifth of a second, and whoever comes into them goes over
          c.cd = SHOVE_CD; c.ch.st.squash = 0.6; c.shv = SHOVE_T; c.shA = 0.3; ctx.tone({ type: 'sine', f0: 320, f1: 130, dur: 0.12, vol: 0.07 });
          for (const k of [-0.5, 0, 0.5]) puffAt(c.x + Math.sin(c.h + k) * 0.7, 0.9, c.z + Math.cos(c.h + k) * 0.7, Math.sin(c.h + k) * 3, 0.2, Math.cos(c.h + k) * 3, 0.22, 0.28, 0xffffff, 0.5);
        }
      }
      if (c.shv > 0) { shoveNow(c); c.shv -= dt; }
      c.x += c.vx * dt; c.z += c.vz * dt; push(c, RAD);
      // walking into a free hiding place hides you
      if (!c.z_ && c.hideCd <= 0 && c.grace <= 0) { const s = HIDES.find(s => !s.occ && s.lock <= 0 && Math.hypot(s.x - c.x, s.z - c.z) < 0.55); if (s) hide(c, s, sx, sy); }
      // a human on the crown picks it up
      if (!c.z_ && !c.hid && crown.on && !crown.who && crown.wait <= 0 && Math.hypot(crown.x - c.x, crown.z - c.z) < 0.7) { crown.who = c; c.crown = true; say(pickOf(SAY.crown(c.seat.name))); snd('zp-crown', 'ding', 0.7); if (!c.npc) ctx.vibrate(c.seat, 200); roster(); }
    }

    const shot = framer(camera, { pitch: 0.98, side: 0.88, top: 0.74, bottom: 0.84, out: 3.5, into: 1, pan: 2.4, max: 40 });
    function aim(dt) {
      shot.clear(); let hid = false; for (const c of ALL) if (c.hid) hid = true;
      if (hid || phase !== 'play') { shot.add(X0, 0, Z1); shot.add(X1, 0, Z1); shot.add(X0, 0.6, Z0); shot.add(X1, 0.6, Z0); for (const c of ALL) if (!c.hid && c.x > X1 - 1) shot.add(c.x + 1, 0, c.z + 0.5); } // (the corners beside the bleachers reach further out)
      else { for (const c of ALL) { shot.add(c.x - 1, 0, c.z + 0.5); shot.add(c.x + 1, 2.8, c.z); } if (crown.on) shot.add(crown.x, 0, crown.z); }
      shot.aim(dt, { near: 16.5, far: 40, cx: 5, cz0: -3, cz1: 3, shake });
    }
    G.update = dt => {
      T += dt; pt -= dt;
      // the disco ball and its spots
      ball.rotation.y += dt * 0.8; const turnA = T * 0.35;
      for (let i = 0; i < NS; i++) { const a = spotA[i] + turnA, r = spotR[i]; flat(spots, i, Math.cos(a) * r * 1.15, 0.03, 0.4 + Math.sin(a) * r * 0.62, 0.8 + 0.4 * Math.sin(T * 3 + i)); }
      spots.instanceMatrix.needsUpdate = true;
      const late = phase === 'play' && clock < 10; // the last ten seconds: the room goes pink and beats
      pink.intensity = late ? 30 + Math.abs(Math.sin(T * PI)) * 26 : 42 + Math.sin(T * 2.1) * 12; cyan.intensity = late ? pink.intensity : 50 + Math.cos(T * 1.7) * 14; cyan.color.lerp(rc.setHex(late ? 0xff3fae : 0x37e6ff), Math.min(1, dt * 3));
      for (let i = 0; i < NB; i++) { const y = 0.25 + 1.35 * Math.abs(Math.sin(T * (3.1 + (i * 7 % 5) * 0.6) + i * 1.7)) * (0.55 + 0.45 * Math.abs(Math.sin(T * 6.2))); bars.instanceMatrix.array[i * 16 + 5] = y; bars.instanceMatrix.array[i * 16 + 13] = 1.9 + y / 2; }
      bars.instanceMatrix.needsUpdate = true; dj.position.y = 1.3 + Math.abs(Math.sin(T * 6.2)) * 0.12; dj.rotation.z = Math.sin(T * 3.1) * 0.12;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; firstZ.wake = TEST ? 0.3 : WAKE_T; firstZ.ch.st.move = 'sit'; ctx.banner('RUN', '', 0.8); ctx.tone({ type: 'sawtooth', f0: 140, f1: 55, dur: 0.9, vol: 0.16 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const playing = phase === 'play';
      if (playing) {
        clock = Math.max(0, clock - dt); crown.wait -= dt;
        if (!crownDone && LIMIT - clock >= CROWN_AT) dropCrown();
        for (const h of HIDES) h.lock -= dt;
        for (const c of ALL) {
          const k = c.npc ? null : ctx.ctl(c.seat); let b = c.seat.bot ? (c.z_ ? botZombie(c) : botHuman(c)) : null;
          if (!b) { // a zombie whose phone does nothing (asleep, gone, put down) walks by itself until its stick moves
            if (Math.hypot(k.x, k.y) > 0.2 || k.pressed(0)) { c.idle = 0; c.moved = true; } else c.idle += dt;
            const auto = c.z_ && c.idle > (c.seat.on === false ? Math.min(1, AUTO_T) : AUTO_T); if (auto !== c.auto) { c.auto = auto; ctx.status(c.seat, { msg: auto ? 'YOUR ZOMBIE IS SLEEPWALKING. MOVE THE STICK.' : 'YOU ARE A ZOMBIE' }); }
            if (auto) b = botZombie(c);
          }
          act(c, b ? b.x : k.x, b ? b.y : k.y, b ? b.press : k.pressed(0), dt);
        }
        // everyone pushes apart (zombies through zombies, humans through humans, so a bite still lands)
        const live = ALL.filter(c => !c.hid);
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j]; if (a.z_ !== b.z_) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-3) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
        // a zombie's touch
        for (const z of zombies()) { if (z.turn > 0 || z.stun > 0 || z.wake > 0) continue; for (const h of humans()) { if (h.hid || h.turn > 0 || h.safe > 0) continue; if (Math.hypot(h.x - z.x, h.z - z.z) < TOUCH) bite(z, h); } }
        if (phase === 'play' && clock <= 0) endRound();
        // a heartbeat when a zombie is right behind a human
        let close = 99; for (const h of HU) { h.near = 99; if (h.hid) continue; for (const z of ZO) if (z.turn <= 0) h.near = Math.min(h.near, Math.hypot(h.x - z.x, h.z - z.z)); close = Math.min(close, h.near); }
        if (close < 3) { beatT -= dt; if (beatT <= 0) { beatT = 0.25 + close * 0.12; ctx.tone({ type: 'sine', f0: 72, f1: 44, dur: 0.12, vol: 0.13 }); } }
      } else for (const c of ALL) { c.vx = c.vz = 0; if (c.turn > 0) { c.turn -= dt; if (c.turn <= 0) c.ch.st.move = 'dance'; } }
      // draw
      for (const c of ALL) {
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
        if (c.z_ && c.turn <= 0 && c.stun <= 0 && phase !== 'over') { // zombie arms, straight out, and a lurch
          for (const a of c.arms) { a.rotation.x = -1.45 + Math.sin(T * 5 + a.position.x * 9 + c.botA) * 0.12; a.rotation.z = Math.sign(a.position.x) * 0.1; }
          c.ch.body.rotation.x += 0.16; c.ch.body.rotation.z = Math.sin(T * 3 + c.botA) * 0.1;
        } else c.ch.body.rotation.z = 0;
        if (!c.z_ && c.shA > 0 && c.stun <= 0) for (const a of c.arms) { a.rotation.x = -1.6; a.rotation.z = Math.sign(a.position.x) * 0.12; }
        // the ring: faint until SHOVE or BITE is ready again, white while nobody can knock this one over, jumping when a zombie is close
        const hot = playing && !c.z_ && !c.hid && c.near < 2.2; rc.copy(c.z_ ? GREEN : c.col); if (playing && c.tough > 0 && c.stun <= 0) rc.setHex(0xffffff); if (playing && c.cd > 0) rc.multiplyScalar(0.4);
        const q = c.i < 0 ? n : c.i; ringI.setColorAt(q, rc); flat(ringI, q, c.x, 0.05, c.z, c.hid ? 0 : hot ? 1.1 + Math.abs(Math.sin(T * 8)) * 0.35 : 1);
        flat(auraI, q, c.x, 0.04, c.z, c.z_ ? 1 + Math.sin(T * 3 + c.x) * 0.08 : 0);
        if (c.z_ && c.turn <= 0 && (c.stink -= dt) <= 0) { c.stink = 0.4 + Math.random() * 0.2; puffAt(c.x, 1.5, c.z, (Math.random() - 0.5) * 0.5, 0.7, (Math.random() - 0.5) * 0.5, 0.26, 0.9, 0x7ad038, 0.34); }
        if (c.turn > 0) c.ch.body.rotation.z = Math.sin(T * 30) * 0.12; // the shakes
      }
      ringI.instanceMatrix.needsUpdate = auraI.instanceMatrix.needsUpdate = ringI.instanceColor.needsUpdate = true;
      for (let i = 0; i < NPF; i++) { const p = pf[i]; if (p.t <= 0) continue; p.t -= dt; const k = Math.max(0, p.t / p.T), f = Math.exp(-2.5 * dt); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; smoke.set(i, p.x, p.y, p.z, p.s * (1.7 - 0.7 * k), null, p.t > 0 ? p.a * k : 0); }
      smoke.flush();
      if (conf.visible) { cf.forEach((f, i) => { f[4] -= 9 * dt; if (f[4] < -1.6) f[4] = -1.6; f[0] += f[3] * dt; f[1] = Math.max(0.05, f[1] + f[4] * dt); f[2] += f[5] * dt; if (f[1] <= 0.05) f[3] = f[5] = 0; else _o.rotation.set(T * 5 + i, i, T * 3); if (f[1] <= 0.05) _o.rotation.set(-PI / 2, 0, i); _o.position.set(f[0], f[1], f[2]); _o.scale.setScalar(1); _o.updateMatrix(); conf.setMatrixAt(i, _o.matrix); }); conf.instanceMatrix.needsUpdate = true; }
      // the hiding places: the dots run out with the time left, and what somebody hides in shakes (the TV's only clue), hard near the end
      HIDES.forEach((h, j) => {
        h.wig = Math.max(0, h.wig - dt * 0.5); const o = h.occ, k = o ? o.hideT / HIDE_MAX : h.lock > 0 ? 1 - h.lock / HIDE_LOCK : 1, on = Math.ceil(k * ND - 1e-4), col = o ? (o.hideT < 1.5 ? DOT.late : o.hideT > HIDE_MAX - HIDE_SAFE ? DOT.safe : DOT.open) : h.lock > 0 ? DOT.lock : DOT.free;
        if (h.on !== on || h.col !== col) { h.on = on; h.col = col; dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true; for (let i = 0; i < ND; i++) { const a = -PI / 2 + i / ND * PI * 2; flat(dots, j * ND + i, h.x + Math.cos(a) * 0.64, 0.045, h.z + Math.sin(a) * 0.64, i < on ? 1 : 0.35); dots.setColorAt(j * ND + i, i < on ? col : DOT.lock); } }
        if (h.prop) h.prop.rotation.z = o ? Math.sin(T * 38) * (0.012 + h.wig * 0.12) : 0;
      });
      // the crown: on the floor it bobs and glows; on a head it rides there
      if (crown.on) {
        const w = ALL.find(c => c.crown);
        if (w) { crown.who = w; crown.g.visible = !w.hid; crown.g.position.set(w.x, w.ch.height * CS + 0.05 + w.ch.st.y, w.z); crown.mesh.position.y = 0; crown.glow.visible = false; crown.g.rotation.y = w.h; }
        else { crown.g.visible = true; crown.g.position.set(crown.x, 0, crown.z); crown.mesh.position.y = 0.45 + Math.sin(T * 3) * 0.1; crown.mesh.rotation.y = T * 1.5; crown.glow.visible = true; }
      }
      { const w = !playing ? null : last && !last.z_ ? (last.hid ? null : last) : crown.on && !crown.who ? crown : null; beam.visible = !!w; if (w) { beam.position.x = w.x; beam.position.z = w.z; beam.material.color.setHex(w === crown ? 0xffc83a : 0xfff0ff); } }
      // HUD (written only when it changes)
      const s = Math.ceil(clock); if (s !== lastS) { lastS = s; el.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (playing && s > 0 && s < 10) ctx.tone({ type: 'square', f0: s < 4 ? 880 : 620, f1: s < 4 ? 880 : 620, dur: 0.06, vol: 0.05 }); el.clock.classList.toggle('late', playing && clock < 10); }
      // the camera: as close as it can stand with everyone in the picture; while somebody hides it shows the whole floor, so it gives nobody away
      shake = Math.max(0, shake - dt * 1.6); aim(dt);
    };

    // ----- test hooks -----
    G.place = (i, x, z, h) => { const c = i < 0 ? house : Cs[i]; if (c.hid) unhide(c, false); c.x = x; c.z = z; if (h != null) c.h = h; c.vx = c.vz = 0; c.lunge = 0; c.stun = 0; c.wake = 0; c.grace = 0; c.hideCd = 0; };
    G.hideIn = (i, k) => { const c = Cs[i], s = HIDES[k]; if (c.hid) unhide(c, false); s.lock = 0; s.occ = null; hide(c, s); };
    G.act = (i, x, y, press) => act(Cs[i], x, y, press, 1 / 60); // one step of one player, by hand
    G.dropCrown = () => { dropCrown(); return [crown.x, crown.z]; };
    G.skip = () => { if (phase === 'play') { clock = 0; endRound(); } };
    G.dispose = () => { for (const c of ALL) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
