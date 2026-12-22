// ---------- ZOMBIE PROM: a school gym, a disco ball, 80s neon, and one friend who came back wrong. ----------
// Angled top-down over the dance floor. One friend starts as a slow ZOMBIE; everyone a zombie touches turns too.
// Humans run, SHOVE (a shoved zombie falls over, a shoved friend sits down: zombies love that) and HIDE: walk into
// the photo booth, under the punch table, under the bleachers or inside the mascot suit. A hiding place holds one,
// and only for a few seconds; after two seconds a zombie who BITES at the door pulls out whoever is in there, and a
// hider who bursts out first knocks over whoever waits at the door.
// Halfway through, the PROM CROWN drops on the dance floor: a human who still wears it at the bell scores double.
// Three rounds of 75 seconds, a new first zombie each round. No physics engine: everyone is a circle.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, X0 = -11, X1 = 11, Z0 = -6.6, Z1 = 7, RAD = 0.4, CS = 1.38, LOOK = [1.5, 3, 4.5];
const HUMAN_V = 4.3, ZOMBIE_V = 2.9, ZOMBIE_V2 = 3.25, RAMP = 0.012, TOUCH = 0.8;
const LUNGE_T = 0.2, LUNGE_V = 8.5, LUNGE_CD = 2, SHOVE_CD = 1.3, SHOVE_R = 1.35, KNOCK = 1.5, SAT = 1.1;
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
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('zpr', 3))), LIMIT = Math.max(10, ctx.opt('zpt', 75)), CROWN_AT = Math.max(3, ctx.opt('zpcrown', Math.round(LIMIT * 0.45)));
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
    const blocks = [], circles = []; // box { x0, x1, z0, z1 } and circle { x, z, r } blockers
    {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d');
      x.fillStyle = '#b0713f'; x.fillRect(0, 0, 1024, 640);
      for (let r = 0; r < 40; r++) for (let k = 0; k < 6; k++) { const o = (r * 97) % 170; x.fillStyle = `hsl(${24 + Math.random() * 6},${45 + Math.random() * 10}%,${38 + Math.random() * 9}%)`; x.fillRect(k * 180 - o, r * 16, 178, 15); }
      x.strokeStyle = '#f4efe1'; x.lineWidth = 6; x.strokeRect(40, 40, 944, 560); x.beginPath(); x.moveTo(512, 40); x.lineTo(512, 600); x.stroke(); x.beginPath(); x.arc(512, 320, 90, 0, PI * 2); x.stroke();
      x.strokeStyle = '#e0306f'; x.lineWidth = 8; for (const s of [40, 984]) { x.beginPath(); x.arc(s, 320, 170, s < 512 ? -PI / 2 : PI / 2, s < 512 ? PI / 2 : PI * 1.5); x.stroke(); }
      x.fillStyle = '#e0306f'; x.font = '900 70px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.globalAlpha = 0.55; x.fillText('HAWKS', 512, 345); x.globalAlpha = 1;
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(26, 16.25)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.55, metalness: 0.05 }))); floor.rotation.x = -PI / 2; floor.position.set(0, 0, 0.2); floor.receiveShadow = true; scene.add(floor);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(80, 60)), keep(new THREE.MeshStandardMaterial({ color: 0x1a1022, roughness: 1 }))); out.rotation.x = -PI / 2; out.position.y = -0.01; scene.add(out);

      const gym = new THREE.Group();
      // back wall with the stage, the DJ booth and two speaker stacks
      gym.add(P(new THREE.BoxGeometry(30, 7, 0.5), 0x2b1d3a, [0, 3.5, -8.4]), P(new THREE.BoxGeometry(14, 0.9, 2.2), 0x3a2648, [0, 0.45, -7.4]), P(new THREE.BoxGeometry(14.2, 0.12, 2.3), 0x14101a, [0, 0.93, -7.4]));
      gym.add(P(new THREE.BoxGeometry(2.6, 1.1, 0.9), 0x1a1a22, [0, 1.45, -7.3]), P(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18), 0x111111, [-0.6, 2.03, -7.3]), P(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18), 0x111111, [0.6, 2.03, -7.3]));
      for (const s of [-1, 1]) { gym.add(P(new THREE.BoxGeometry(1.3, 2.4, 1.1), 0x16121c, [s * 5.6, 2.1, -7.5])); for (const y of [1.5, 2.6]) gym.add(P(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 16), 0x3a3a44, [s * 5.6, y, -6.92], { r: [PI / 2, 0, 0] })); }
      blocks.push({ x0: -7.1, x1: 7.1, z0: -9, z1: -6.25 });
      // the bleachers on the right: hide under them (the gap at the front)
      for (let i = 0; i < 4; i++) gym.add(P(new THREE.BoxGeometry(2.6 - i * 0.55, 0.42, 5.6), i % 2 ? 0xd8d2c4 : 0xc8c0ae, [12.2 + i * 0.3, 0.42 * i + 0.21, 2.0]));
      gym.add(P(new THREE.BoxGeometry(0.1, 1.6, 5.6), 0x6a6070, [13.6, 0.8, 2.0]));
      // the punch table (cloth to the floor), the bowl and the cups
      gym.add(P(new THREE.BoxGeometry(3.2, 0.95, 1.2), 0xff5fae, [-6.4, 0.48, -4.6]), P(new THREE.BoxGeometry(3.3, 0.05, 1.3), 0xffd0ea, [-6.4, 0.97, -4.6]));
      gym.add(P(new THREE.SphereGeometry(0.45, 16, 8, 0, PI * 2, PI / 2, PI / 2), 0xd8f6ff, [-6.4, 1.42, -4.6], { r: [PI, 0, 0] }), P(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), 0x7aff4a, [-6.4, 1.38, -4.6]));
      for (let i = 0; i < 6; i++) gym.add(P(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 8), 0xe03030, [-7.6 + i * 0.22 + (i > 2 ? 1.5 : 0), 1.08, -4.35]));
      blocks.push({ x0: -8.05, x1: -4.75, z0: -5.25, z1: -3.95 });
      // the photo booth: a box with a curtain on the front
      gym.add(P(new THREE.BoxGeometry(1.9, 2.4, 1.6), 0x2a2a36, [6.6, 1.2, -4.8]), P(new THREE.BoxGeometry(1.2, 2.0, 0.05), 0xffd23a, [6.6, 1.1, -3.98]), P(new THREE.BoxGeometry(2, 0.35, 1.7), 0xff3fae, [6.6, 2.55, -4.8]));
      blocks.push({ x0: 5.6, x1: 7.6, z0: -5.65, z1: -3.95 });
      // the mascot suit on a stand (an empty giant bird), front left
      gym.add(P(new THREE.CylinderGeometry(0.6, 0.75, 1.4, 12), 0x3a6fd8, [-8.6, 0.7, 4.4]), P(new THREE.SphereGeometry(0.62, 14, 10), 0x3a6fd8, [-8.6, 1.75, 4.4]), P(new THREE.ConeGeometry(0.22, 0.6, 8), 0xffc23a, [-8.6, 1.7, 5.05], { r: [PI / 2, 0, 0] }), P(new THREE.SphereGeometry(0.16, 8, 6), 0xffffff, [-8.85, 1.95, 4.92]), P(new THREE.SphereGeometry(0.16, 8, 6), 0xffffff, [-8.35, 1.95, 4.92]));
      circles.push({ x: -8.6, z: 4.4, r: 0.7 });
      // balloon arches: two clusters that block, and the bleacher end
      for (const [bx, bz] of [[-3.6, 2.6], [3.6, 2.6]]) { circles.push({ x: bx, z: bz, r: 0.55 }); gym.add(P(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), 0xdddddd, [bx, 1.1, bz])); for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2; gym.add(P(new THREE.SphereGeometry(0.3, 10, 8), [0xff3fae, 0x37e6ff, 0xffd23a, 0xb6ff3b][k % 4], [bx + Math.cos(a) * 0.32, 2.0 + Math.sin(k * 2.1) * 0.25, bz + Math.sin(a) * 0.32])); } }
      blocks.push({ x0: 11.3, x1: 14, z0: -0.9, z1: 4.9 });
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
      b.fillStyle = '#1b0f2a'; b.fillRect(0, 0, 1024, 160); b.font = 'italic 900 96px Oxanium, system-ui, sans-serif'; b.textAlign = 'center'; b.lineWidth = 10; b.strokeStyle = '#ff3fae'; b.strokeText('A NIGHT TO REMEMBER', 512, 112); b.fillStyle = '#fff1fa'; b.fillText('A NIGHT TO REMEMBER', 512, 112);
      const btx = keep(new THREE.CanvasTexture(bc)); btx.colorSpace = THREE.SRGBColorSpace;
      const ban = new THREE.Mesh(keep(new THREE.PlaneGeometry(9.6, 0.75)), keep(new THREE.MeshBasicMaterial({ map: btx, fog: false }))); ban.position.set(0, 0.47, -6.27); scene.add(ban); // across the front of the stage
    }

    // ----- the disco ball and the light it throws: one InstancedMesh of coloured spots that wheel round the floor -----
    const ball = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(0.62, 1)), keep(new THREE.MeshStandardMaterial({ color: 0xe8e8f4, metalness: 0.9, roughness: 0.18, flatShading: true, emissive: 0x3a3450 })));
    ball.position.set(0, 7.4, -1.3); scene.add(ball);
    const cord = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, 3, 4)), keep(new THREE.MeshBasicMaterial({ color: 0x222222 }))); cord.position.set(0, 9.2, -1.3); scene.add(cord);
    const NS = 60, spots = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.22, 10)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })), NS);
    const spotA = [], spotR = [], SPOTC = [0xff3fae, 0x37e6ff, 0xffd23a, 0xb6ff3b, 0xffffff].map(h => new THREE.Color(h));
    for (let i = 0; i < NS; i++) { spotA.push(rnd() * PI * 2); spotR.push(1.2 + rnd() * 9.5); spots.setColorAt(i, SPOTC[i % SPOTC.length]); }
    spots.frustumCulled = false; scene.add(spots);
    const _o = new THREE.Object3D();

    // ----- the hiding places: one person each, for a few seconds -----
    const HIDES = [
      { name: 'IN THE PHOTO BOOTH', x: 6.6, z: -3.45, bx: 6.6, bz: -4.8 },
      { name: 'UNDER THE PUNCH TABLE', x: -6.4, z: -3.45, bx: -6.4, bz: -4.6 },
      { name: 'UNDER THE BLEACHERS', x: 10.75, z: 2.0, bx: 12.2, bz: 2.0 },
      { name: 'IN THE MASCOT SUIT', x: -8.6, z: 5.4, bx: -8.6, bz: 4.4 },
    ].map(h => ({ ...h, occ: null, lock: 0, wig: 0 }));
    const hideRingM = keep(new THREE.MeshBasicMaterial({ color: 0xb6ff3b, transparent: true, opacity: 0.6, depthWrite: false })), hideRingG = keep(new THREE.RingGeometry(0.5, 0.62, 28));
    for (const h of HIDES) { h.ring = new THREE.Mesh(hideRingG, hideRingM.clone()); own.push(h.ring.material); h.ring.rotation.x = -PI / 2; h.ring.position.set(h.x, 0.04, h.z); scene.add(h.ring); }

    // ----- the prom crown -----
    const crown = { on: false, x: 0, z: 0, who: null, g: new THREE.Group() };
    {
      const gold = 0xffc83a, cg = new THREE.Group(); cg.add(P(new THREE.CylinderGeometry(0.26, 0.24, 0.16, 12, 1, true), gold, [0, 0.08, 0]));
      for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; cg.add(P(new THREE.ConeGeometry(0.07, 0.2, 5), gold, [Math.cos(a) * 0.24, 0.24, Math.sin(a) * 0.24]), P(new THREE.SphereGeometry(0.04, 6, 5), [0xff3fae, 0x37e6ff, 0xb6ff3b][k % 3], [Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24])); }
      bake(cg, [], { shadows: true }); cg.scale.setScalar(1.5); crown.g.add(cg); crown.mesh = cg; crown.g.visible = false; scene.add(crown.g);
      crown.glow = new THREE.Mesh(keep(new THREE.CircleGeometry(0.9, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }))); crown.glow.rotation.x = -PI / 2; crown.glow.position.y = 0.05; crown.g.add(crown.glow);
    }

    // ----- the people -----
    const ringG = keep(new THREE.RingGeometry(0.42, 0.55, 24)), puffG = keep(new THREE.RingGeometry(0.2, 0.5, 24));
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ring.userData.c = new THREE.Color(ctx.color(seat)); scene.add(ring);
      const puff = new THREE.Mesh(puffG, keep(new THREE.MeshBasicMaterial({ color: 0xb6ff3b, transparent: true, opacity: 0, depthWrite: false }))); puff.rotation.x = -PI / 2; puff.position.y = 0.08; scene.add(puff);
      scene.add(ch.root);
      // the colours baked into this body, so a zombie can go green and come back for the next round
      const cols = []; ch.root.traverse(o => { if (o.isMesh && o.userData.baked && o.geometry.attributes.color) cols.push([o.geometry.attributes.color, o.geometry.attributes.color.array.slice()]); });
      const arms = ch.body.children.filter(o => o.isGroup && Math.abs(Math.abs(o.position.x) - 0.31) < 0.001 && Math.abs(o.position.y - 0.56) < 0.001);
      return { seat, i, ch, tag, ring, puff, cols, arms, x: 0, z: 0, h: 0, vx: 0, vz: 0, z_: false, first: false, turn: 0, stun: 0, wake: 0, lunge: 0, cd: 0, hid: null, hideT: 0, hideCd: 0, leaveT: 0, grace: 0, crown: false,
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
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: 0xb6ff3b, transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ring.userData.c = new THREE.Color(0xb6ff3b); scene.add(ring);
      const puff = new THREE.Mesh(puffG, keep(new THREE.MeshBasicMaterial({ color: 0xb6ff3b, transparent: true, opacity: 0, depthWrite: false }))); puff.rotation.x = -PI / 2; scene.add(puff);
      return { seat: { name: 'COACH', bot: true, uid: '_coach' }, i: -1, npc: true, ch, tag, ring, puff, cols, arms, x: 0, z: 0, h: 0, vx: 0, vz: 0, z_: true, first: true, turn: 0, stun: 0, wake: 0, lunge: 0, cd: 0, hid: null, hideT: 0, hideCd: 0, leaveT: 0, grace: 0, crown: false, pts: 0, bites: 0, botA: 0, botT: 0, botGoal: null };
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
    const G = { scene, camera, done: false, results: [], headline: '', Cs, hides: HIDES, crown, house,
      get phase() { return phase; }, get round() { return round; }, get clock() { return clock; }, set clock(v) { clock = v; }, get firstZ() { return firstZ; }, get firstBit() { return firstBit; } };
    const humans = () => ALL.filter(c => !c.z_);
    const zombies = () => ALL.filter(c => c.z_);

    // ----- the phones -----
    const humanScreen = c => { if (c.npc || c.ui === 'h') return; c.ui = 'h'; ctx.screen(c.seat, { kind: 'stick', hint: 'Run. Hide. Shove.', buttons: [{ label: 'SHOVE', sub: 'whoever is in front' }] }); };
    const zombieScreen = c => { if (c.npc || c.ui === 'z') return; c.ui = 'z'; ctx.screen(c.seat, { kind: 'stick', hint: 'You are a zombie. Get them.', buttons: [{ label: 'BITE', sub: 'lunge, or pull them out of hiding' }], theme: { acc: '#B6FF3B', bg: '#0C160A' } }); };

    function setZombie(c, on) {
      c.z_ = on; if (on) green(c, 1); else unGreen(c);
      c.ring.userData.zc = on;
    }
    function startRound() {
      round++; phase = 'intro'; pt = TEST ? 1 : 3; clock = LIMIT; firstBit = null; crownDone = false;
      firstZ = house || order[(round - 1) % n];
      crown.on = false; crown.who = null; crown.g.visible = false;
      for (const h of HIDES) { h.occ = null; h.lock = 0; }
      const hs = ALL.filter(c => c !== firstZ);
      hs.forEach((c, k) => { const a = k / Math.max(1, hs.length) * PI * 2 + 0.4, r = 4.6; Object.assign(c, { x: Math.cos(a) * r * 1.35, z: 0.4 + Math.sin(a) * r * 0.85, h: Math.atan2(Math.cos(a), Math.sin(a)) }); });
      Object.assign(firstZ, { x: 0, z: 0.4, h: 0 });
      for (const c of ALL) {
        Object.assign(c, { vx: 0, vz: 0, turn: 0, stun: 0, wake: 0, lunge: 0, cd: 0, hid: null, hideT: 0, hideCd: 0, leaveT: 0, grace: 0, safe: 0, crown: false, first: c === firstZ, botGoal: null, botDir: null, botT: 0, ui: '' });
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
      h.turn = TURN_T; h.stun = 0; h.lunge = 0; h.vx = h.vz = 0; h.bitten++;
      if (h.crown) { h.crown = false; if (!z.npc) { z.crown = true; z.pts += 2; say(pickOf(SAY.zcrown(z.seat.name, h.seat.name))); } else { crown.who = null; crown.x = h.x; crown.z = h.z; } }
      setZombie(h, true); h.puff.material.opacity = 0.9; h.puff.scale.setScalar(0.5);
      if (!z.npc) { z.pts++; z.bites++; }
      if (!firstBit) { firstBit = h; }
      shake = 0.45; snd('zp-bite', 'thud', 1); ctx.tone({ type: 'sawtooth', f0: 220, f1: 70, dur: 0.45, vol: 0.14 });
      if (!h.npc) { ctx.vibrate(h.seat, 450); zombieScreen(h); ctx.status(h.seat, { msg: 'YOU ARE A ZOMBIE NOW' }); }
      if (how !== 'crown') say(how ? pickOf(SAY.pull(z.seat.name, h.seat.name, how)) : pickOf(SAY.tag(z.seat.name, h.seat.name)));
      roster();
      if (!humans().length) endRound();
    }
    function hide(c, s) { c.hid = s; s.occ = c; c.hideT = HIDE_MAX; c.leaveT = 0; c.vx = c.vz = 0; c.x = s.x; c.z = s.z; c.ch.root.visible = false; s.wig = 0.4; snd('zp-hide', 'click', 0.6); if (!c.npc) ctx.status(c.seat, { msg: `HIDING ${s.name}` }); roster(); }
    function unhide(c, spotted) {
      const s = c.hid; if (!s) return; s.occ = null; s.lock = HIDE_LOCK; c.hid = null; c.hideCd = HIDE_CD; c.ch.root.visible = true;
      const dx = s.x - s.bx, dz = s.z - s.bz, d = Math.hypot(dx, dz) || 1; c.x = s.x + dx / d * 0.5; c.z = s.z + dz / d * 0.5; c.h = Math.atan2(dx, dz); c.grace = 0.5; c.safe = POP_SAFE;
      // bursting out on purpose knocks over any zombie waiting at the door
      if (!spotted) for (const z of zombies()) { if (z.turn > 0) continue; const ex = z.x - c.x, ez = z.z - c.z, ed = Math.hypot(ex, ez); if (ed < 1.6) { z.stun = KNOCK; z.lunge = 0; z.vx = (ex / (ed || 1)) * 6; z.vz = (ez / (ed || 1)) * 6; c.bursts = (c.bursts || 0) + 1; say(pickOf(SAY.burst(c.seat.name, z.seat.name, s.name))); snd('zp-fall', 'thud', 0.9); } }
      snd('zp-out', 'click', 0.6); if (spotted) say(pickOf(SAY.spotted(c.seat.name, s.name))); if (!c.npc) ctx.status(c.seat, { msg: spotted ? 'SPOTTED!' : 'OUT IN THE OPEN' }); roster();
    }
    function dropCrown() {
      crownDone = true; crown.on = true; crown.who = null; for (const c of ALL) c.crown = false;
      // somewhere on the dance floor away from the zombies
      let best = null, bd = -1; for (let k = 0; k < 14; k++) { const x = -7 + rnd() * 14, z = -2 + rnd() * 7; if (blocked(x, z, 0.6)) continue; const d = Math.min(...zombies().map(o => Math.hypot(o.x - x, o.z - z))); if (d > bd) { bd = d; best = [x, z]; } }
      [crown.x, crown.z] = best || [0, 3]; crown.g.visible = true; crown.g.position.set(crown.x, 0, crown.z); crown.mesh.position.y = 0.5;
      ctx.banner('THE PROM CROWN', 'grab it and survive: double points', TEST ? 0.8 : 2); snd('zp-crown', 'ding', 0.7); say('THE CROWN IS UP FOR GRABS');
    }
    function endRound() {
      if (phase !== 'play') return; phase = 'over'; pt = TEST ? 1.2 : 3.4;
      const left = humans().filter(c => !c.npc);
      for (const c of left) { c.survived++; c.pts += c.crown ? 6 : 3; c.ch.st.move = 'cheer'; if (c.hid) unhide(c, false); }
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
      if (nz && near < 1.35 && c.cd <= 0 && Math.random() < 0.3) { const d = near || 1; return { x: (nz.x - c.x) / d, y: -(nz.z - c.z) / d, press: true }; }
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
      const press = c.cd <= 0 && (tgt.hid ? d < PULL_R * 0.9 : d < 2.1) && Math.random() < 0.12;
      return { x: dx / d, y: -dz / d, press };
    }

    // ----- the game -----
    function act(c, sx, sy, press, dt) {
      if (c.turn > 0) { c.turn -= dt; c.ch.st.move = 'sit'; if (c.turn <= 0) { c.ch.st.move = 'stand'; c.wake = 0.4; } return; }
      if (c.hid) { // hiding: the stick pushed hard for a moment walks you out; time runs out and you are spotted
        c.hideT -= dt; c.hid.wig = Math.max(c.hid.wig, c.hideT < 1.5 ? 0.25 : 0.06);
        if (Math.hypot(sx, sy) > 0.6) c.leaveT += dt; else c.leaveT = 0;
        if (c.leaveT > 0.2) unhide(c, false); else if (c.hideT <= 0) unhide(c, true);
        return;
      }
      if (c.stun > 0) { c.stun -= dt; c.ch.st.move = 'sit'; c.vx *= 1 - Math.min(1, dt * 5); c.vz *= 1 - Math.min(1, dt * 5); c.x += c.vx * dt; c.z += c.vz * dt; push(c, RAD); return; }
      if (c.wake > 0) { c.wake -= dt; c.ch.st.move = 'stand'; return; }
      const m = Math.min(1, Math.hypot(sx, sy));
      if (m > 0.15) c.h = Math.atan2(sx, -sy);
      if (c.lunge > 0) { c.lunge -= dt; c.vx = Math.sin(c.h) * LUNGE_V; c.vz = Math.cos(c.h) * LUNGE_V; }
      else {
        const sp = c.z_ ? (c.first ? ZOMBIE_V : ZOMBIE_V2) + (LIMIT - clock) * RAMP : HUMAN_V * (c.crown ? 0.94 : 1);
        c.vx += (sx * sp - c.vx) * Math.min(1, dt * (c.z_ ? 6 : 10)); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * (c.z_ ? 6 : 10));
      }
      c.ch.st.move = c.z_ ? (m > 0.15 || c.lunge > 0 ? 'stomp' : 'stand') : m > 0.15 ? 'run' : 'stand'; c.ch.st.rate = 13;
      c.cd -= dt;
      if (press && c.cd <= 0) {
        if (c.z_) { // BITE: at a hiding place, pull out whoever is in there; anywhere else, lunge
          c.cd = LUNGE_CD; c.ch.st.squash = 0.5;
          const s = HIDES.find(s => s.occ && s.occ.hideT < HIDE_MAX - HIDE_SAFE && Math.hypot(s.x - c.x, s.z - c.z) < PULL_R);
          if (s) { const h = s.occ; c.h = Math.atan2(s.x - c.x, s.z - c.z); bite(c, h, s.name); }
          else { c.lunge = LUNGE_T; ctx.tone({ type: 'square', f0: 160, f1: 90, dur: 0.18, vol: 0.08 }); }
        } else { // SHOVE whoever is in front
          c.cd = SHOVE_CD; c.ch.st.squash = 0.6; const fx = Math.sin(c.h), fz = Math.cos(c.h);
          let v = null, vd = 99; for (const o of ALL) { if (o === c || o.hid || o.turn > 0) continue; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); if (d < SHOVE_R && dx * fx + dz * fz > 0.2 * d && d < vd) { v = o; vd = d; } }
          if (v) {
            v.vx = fx * 7; v.vz = fz * 7; v.lunge = 0; c.shoves++;
            if (v.z_) { v.stun = KNOCK; say(pickOf(SAY.shoveZ(c.seat.name, v.seat.name))); snd('zp-fall', 'thud', 0.9); }
            else { v.stun = SAT; say(pickOf(SAY.shoveH(c.seat.name, v.seat.name))); snd('zp-shove', 'thud', 0.8); }
            if (!v.npc) ctx.vibrate(v.seat, 160);
          }
        }
      }
      c.x += c.vx * dt; c.z += c.vz * dt; push(c, RAD);
      // walking into a free hiding place hides you
      if (!c.z_ && c.hideCd <= 0 && c.grace <= 0) { const s = HIDES.find(s => !s.occ && s.lock <= 0 && Math.hypot(s.x - c.x, s.z - c.z) < 0.55); if (s) hide(c, s); }
      c.hideCd -= dt; c.grace -= dt; c.safe -= dt;
      // a human on the crown picks it up
      if (!c.z_ && crown.on && !crown.who && Math.hypot(crown.x - c.x, crown.z - c.z) < 0.7) { crown.who = c; c.crown = true; say(pickOf(SAY.crown(c.seat.name))); snd('zp-crown', 'ding', 0.7); if (!c.npc) ctx.vibrate(c.seat, 200); roster(); }
    }

    const shot = framer(camera, { pitch: 0.98, side: 0.88, top: 0.74, bottom: 0.84, out: 3.5, into: 1, pan: 2.4, max: 40 });
    function aim(dt) {
      shot.clear(); let hid = false; for (const c of ALL) if (c.hid) hid = true;
      if (hid || phase !== 'play') { shot.add(X0, 0, Z1); shot.add(X1, 0, Z1); shot.add(X0, 0.6, Z0); shot.add(X1, 0.6, Z0); }
      else { for (const c of ALL) { shot.add(c.x - 1, 0, c.z + 0.5); shot.add(c.x + 1, 2.8, c.z); } if (crown.on) shot.add(crown.x, 0, crown.z); }
      shot.aim(dt, { near: 16.5, far: 40, cx: 5, cz0: -3, cz1: 3, shake });
    }
    G.update = dt => {
      T += dt; pt -= dt;
      // the disco ball and its spots
      ball.rotation.y += dt * 0.8; const turnA = T * 0.35;
      for (let i = 0; i < NS; i++) { const a = spotA[i] + turnA, r = spotR[i]; _o.position.set(Math.cos(a) * r * 1.15, 0.03, 0.4 + Math.sin(a) * r * 0.62); _o.rotation.set(-PI / 2, 0, 0); _o.scale.setScalar(0.8 + 0.4 * Math.sin(T * 3 + i)); _o.updateMatrix(); spots.setMatrixAt(i, _o.matrix); }
      spots.instanceMatrix.needsUpdate = true;
      pink.intensity = 50 + Math.sin(T * 2.1) * 14; cyan.intensity = 50 + Math.cos(T * 1.7) * 14;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; firstZ.wake = TEST ? 0.3 : WAKE_T; firstZ.ch.st.move = 'sit'; ctx.banner('RUN', '', 0.8); ctx.tone({ type: 'sawtooth', f0: 140, f1: 55, dur: 0.9, vol: 0.16 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const playing = phase === 'play';
      if (playing) {
        clock = Math.max(0, clock - dt);
        if (!crownDone && LIMIT - clock >= CROWN_AT) dropCrown();
        for (const h of HIDES) h.lock -= dt;
        for (const c of ALL) {
          const k = c.npc ? null : ctx.ctl(c.seat), b = c.seat.bot ? (c.z_ ? botZombie(c) : botHuman(c)) : null;
          act(c, b ? b.x : k.x, b ? b.y : k.y, b ? b.press : k.pressed(0), dt);
        }
        // everyone pushes apart (zombies through zombies, humans through humans, so a bite still lands)
        const live = ALL.filter(c => !c.hid);
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j]; if (a.z_ !== b.z_) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-3) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
        // a zombie's touch
        for (const z of zombies()) { if (z.turn > 0 || z.stun > 0 || z.wake > 0) continue; for (const h of humans()) { if (h.hid || h.turn > 0 || h.safe > 0) continue; if (Math.hypot(h.x - z.x, h.z - z.z) < TOUCH) bite(z, h); } }
        if (phase === 'play' && clock <= 0) endRound();
        // a heartbeat when a zombie is right behind a human
        let close = 99; for (const h of humans()) { if (h.hid) continue; for (const z of zombies()) if (z.turn <= 0) close = Math.min(close, Math.hypot(h.x - z.x, h.z - z.z)); }
        if (close < 3) { beatT -= dt; if (beatT <= 0) { beatT = 0.25 + close * 0.12; ctx.tone({ type: 'sine', f0: 72, f1: 44, dur: 0.12, vol: 0.13 }); } }
      } else for (const c of ALL) { c.vx = c.vz = 0; if (c.turn > 0) { c.turn -= dt; if (c.turn <= 0) c.ch.st.move = 'dance'; } }
      // draw
      for (const c of ALL) {
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
        if (c.z_ && c.turn <= 0 && c.stun <= 0 && phase !== 'over') { // zombie arms, straight out, and a lurch
          for (const a of c.arms) { a.rotation.x = -1.45 + Math.sin(T * 5 + a.position.x * 9 + c.botA) * 0.12; a.rotation.z = Math.sign(a.position.x) * 0.1; }
          c.ch.body.rotation.x += 0.16; c.ch.body.rotation.z = Math.sin(T * 3 + c.botA) * 0.1;
        } else c.ch.body.rotation.z = 0;
        c.ring.visible = !c.hid; c.ring.position.set(c.x, 0.05, c.z);
        c.ring.material.color.copy(c.z_ ? GREEN : c.ring.userData.c);
        const hot = !c.z_ && !c.hid && playing && zombies().some(z => z.turn <= 0 && Math.hypot(z.x - c.x, z.z - c.z) < 2.2); c.ring.scale.setScalar(hot ? 1.1 + Math.abs(Math.sin(T * 8)) * 0.35 : 1);
        if (c.puff.material.opacity > 0) { c.puff.material.opacity = Math.max(0, c.puff.material.opacity - dt * 1.2); c.puff.scale.multiplyScalar(1 + dt * 3); c.puff.position.set(c.x, 0.08, c.z); }
      }
      for (const h of HIDES) {
        h.ring.material.opacity = h.occ ? 0 : h.lock > 0 ? 0.15 : 0.45 + Math.sin(T * 4) * 0.15; h.wig = Math.max(0, h.wig - dt * 0.5);
        if (h.occ) h.ring.material.opacity = 0; // nothing on the floor gives a hider away but the wiggle
      }
      // a wiggling hiding place: the TV's only clue (drawn as the ring of light under its entrance shaking)
      for (const h of HIDES) if (h.occ) { h.ring.material.opacity = 0.25 + h.wig; h.ring.material.color.setHex(h.occ.hideT < 1.5 ? 0xff3fae : 0xffd23a); h.ring.position.x = h.x + Math.sin(T * 40) * h.wig * 0.3; } else { h.ring.material.color.setHex(0xb6ff3b); h.ring.position.x = h.x; }
      // the crown: on the floor it bobs and glows; on a head it rides there
      if (crown.on) {
        const w = ALL.find(c => c.crown);
        if (w) { crown.who = w; crown.g.visible = !w.hid; crown.g.position.set(w.x, w.ch.height * CS + 0.05 + w.ch.st.y, w.z); crown.mesh.position.y = 0; crown.glow.visible = false; crown.g.rotation.y = w.h; }
        else { crown.g.visible = true; crown.g.position.set(crown.x, 0, crown.z); crown.mesh.position.y = 0.45 + Math.sin(T * 3) * 0.1; crown.mesh.rotation.y = T * 1.5; crown.glow.visible = true; }
      }
      // HUD
      el.h.textContent = humans().filter(c => !c.npc).length; el.z.textContent = zombies().length;
      const s = Math.ceil(clock); el.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.clock.classList.toggle('late', playing && clock < 10);
      // the camera: as close as it can stand with everyone in the picture; while somebody hides it shows the whole floor, so it gives nobody away
      shake = Math.max(0, shake - dt * 1.6); aim(dt);
    };

    // ----- test hooks -----
    G.place = (i, x, z, h) => { const c = i < 0 ? house : Cs[i]; if (c.hid) unhide(c, false); c.x = x; c.z = z; if (h != null) c.h = h; c.vx = c.vz = 0; c.lunge = 0; c.stun = 0; c.wake = 0; c.grace = 0; c.hideCd = 0; };
    G.hideIn = (i, k) => { const c = Cs[i], s = HIDES[k]; if (c.hid) unhide(c, false); s.lock = 0; s.occ = null; hide(c, s); };
    G.dropCrown = () => { dropCrown(); return [crown.x, crown.z]; };
    G.skip = () => { if (phase === 'play') { clock = 0; endRound(); } };
    G.dispose = () => { for (const c of ALL) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
