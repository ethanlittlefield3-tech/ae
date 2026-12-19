// ---------- SUPER MECH: one of you drives a giant mech with a hot tub for a cockpit, the rest of you take it down ----------
// A scrapyard at night under floodlights. One player is the PILOT: the stick walks the mech (it turns slowly, so it can
// be flanked), STOMP sends a shockwave round its feet, ROCKETS drop a missile on everyone's head (red rings warn where).
// Everyone else is the CREW: propane tanks keep turning up in the yard; run over one to pick it up, THROW lobs it at the
// mech (it always finds it). DIVE rolls through a shockwave or out of a red ring.
// The fight: four ARMOR plates (front, back, left, right) come off first. A hit where the armor is gone shakes the mech
// (from behind: double). Shake it enough and it goes DOWN on its knees: everyone runs in, CLIMBs on and mashes RIP to
// tear out wires (the real damage). The pilot mashes SHAKE to throw climbers off. It stands back up with one plate
// bolted back on, angrier each third of its core. Core to zero: the crew wins. Clock runs out: the pilot wins.
// No physics engine: everyone is a circle, the mech is a big circle. Tanks, rockets, rings and blasts are instanced.
import * as THREE from 'three';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, AX = 15.5, AZ = 9.5;
const MS = 1.35, MECH_R = 2.4, MECH_V = [2.7, 3.1, 3.5], MECH_TURN = [1.9, 2.15, 2.4], CREW_R = 0.4, CREW_V = 5.3, CS = 1.15;
const STOMP_WIND = 0.55, STOMP_R = [4.4, 5, 5.6], STOMP_CD = [3.2, 2.8, 2.4], ROCKET_CD = [6.5, 5.5, 4.5], ROCKET_N = [3, 4, 5], ROCKET_T = 1.6, ROCKET_R = 1.7;
const DOWN_T = 7.5, DIVE_T = 0.5, DIVE_CD = 1.3, DIVE_V = 9, THROW_RANGE = 14, PLATE_HP = 3, RIP_S = 2, RIP_TAP = 0.7, SHAKE_CD = 0.45, FLING_T = 1.2;
const SIDES = ['FRONT', 'RIGHT', 'BACK', 'LEFT'];
const SAY = {
  plate: (n, s) => [`${n} BLEW OFF THE ${s} ARMOR`, `${s} PLATE: GONE (THANKS ${n})`, `${n} UNBOLTED THE ${s} SIDE THE HARD WAY`],
  hit: n => [`${n} HIT THE SOFT BIT`, `${n} FOUND A WEAK SPOT`, `NICE ONE ${n}`],
  back: n => [`${n} GOT IT IN THE BACK`, `${n}: SNEAK ATTACK`, `RIGHT IN THE EXHAUST, ${n}`],
  ko: (a, b) => [`${a} FLATTENED ${b}`, `${b} WAS STOMPED`, `${b} IS A FOOTPRINT NOW`, `${a} SENT ${b} TO THE SHADOW REALM`],
  rocket: (a, b) => [`${b} ATE A ROCKET`, `${a} ROCKETED ${b}`, `${b} DID NOT MOVE`],
  step: (a, b) => [`${a} STEPPED ON ${b}`, `${b} WAS UNDERFOOT`],
  fling: (a, b) => [`${a} SHOOK ${b} OFF`, `${b} WENT FLYING`, `${b} LOST THEIR GRIP`],
  down: ['IT IS DOWN! PILE ON!', 'TIMBER!', 'THE MECH IS ON ITS KNEES'],
  up: ['IT IS BACK UP', 'EMERGENCY ARMOR BOLTED ON', 'THE MECH GETS UP. GRUMPY.'],
};
const STAGE = ['', 'OVERDRIVE', 'MELTDOWN'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const ang = a => Math.atan2(Math.sin(a), Math.cos(a));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export default {
  id: 'mech', title: 'SUPER MECH', color: '#FF3B6B', phoneBg: '#14070C', music: 'battle', musicVol: 0.42,
  tagline: 'One of you built a giant mech in the garage. The rest of you have propane.',
  tags: ['Boss fight', 'One mech vs everyone', 'Until it drops'],
  story: 'Somebody\'s cousin spent a whole summer in the garage and came out with a forty-foot robot. It has rocket pods, a stomp that registers on seismographs, and a hot tub where the cockpit should be. Tonight it got loose in the scrapyard behind the bar. One of you is in the hot tub. Everyone else found the propane.',
  how: ['One friend drives the SUPER MECH: the stick walks it, STOMP shakes the ground round its feet, ROCKETS rain on everyone.', 'Everyone else: run over a propane tank to grab it, THROW lobs it at the mech. Blow all four armor plates off.', 'Hit it where the armor is gone (from behind counts double) and it goes DOWN: run in, CLIMB on, mash RIP.', 'Red ring on the ground? DIVE out of it. The mech turns slowly: get round the back.'],
  phone: 'Crew: stick runs, THROW lobs a tank (CLIMB and RIP when it is down), DIVE rolls.\nPilot: stick walks, STOMP and ROCKETS.',
  drinks: 'Crew: a sip every time you get flattened. Mech down for good: the pilot drinks 3 and the best wrecker hands out 3. Clock runs out: the pilot hands out 3 and the whole crew drinks 1.',
  wins: 'The crew wins if the mech\'s core hits zero before the clock runs out. Otherwise the pilot wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    let L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const LIMIT = Math.max(20, ctx.opt('smt', 240)), INTRO = TEST ? 1 : 4.5, KO_T = TEST ? 1.5 : 5;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d1a); scene.fog = new THREE.Fog(0x0b0d1a, 50, 95);
    const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 200);
    scene.add(new THREE.HemisphereLight(0x8a9ad8, 0x2a2018, 1.15));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.1); sun.position.set(-10, 24, 12); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 70 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['mc-stomp', 'kenney-impact/impactMetal_heavy_002.ogg'], ['mc-boom', 'kenney-scifi/explosionCrunch_002.ogg'], ['mc-big', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['mc-clank', 'kenney-impact/impactPlate_heavy_001.ogg'], ['mc-step', 'kenney-impact/impactPunch_heavy_002.ogg'], ['mc-win', 'kenney-jingles/jingles_HIT05.ogg']]) ctx.sound(nm, f);
    const snd = (k, v = 0.7, alt = 'buzz') => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the scrapyard: oily concrete, a painted target, walls of crushed cars, floodlight towers, a crane -----
    {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const x = c.getContext('2d');
      x.fillStyle = '#3a3a3e'; x.fillRect(0, 0, 1024, 640);
      for (let i = 0; i < 6000; i++) { const g = Math.random(); x.fillStyle = g < 0.4 ? '#343438' : g < 0.8 ? '#424246' : '#4c4639'; x.fillRect(Math.random() * 1024, Math.random() * 640, 2 + Math.random() * 4, 2 + Math.random() * 4); }
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(10,10,14,${0.25 + Math.random() * 0.35})`; x.beginPath(); x.ellipse(Math.random() * 1024, Math.random() * 640, 14 + Math.random() * 50, 8 + Math.random() * 26, Math.random() * PI, 0, PI * 2); x.fill(); }
      x.strokeStyle = '#2c2c30'; x.lineWidth = 3; for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128 + (Math.random() - 0.5) * 30, 640); x.stroke(); } for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(0, i * 128); x.lineTo(1024, i * 128 + (Math.random() - 0.5) * 30); x.stroke(); }
      x.globalAlpha = 0.55; x.strokeStyle = '#e8c23a'; x.lineWidth = 12; x.beginPath(); x.arc(512, 320, 150, 0, PI * 2); x.stroke(); x.lineWidth = 6; x.beginPath(); x.arc(512, 320, 92, 0, PI * 2); x.stroke();
      x.fillStyle = '#e8c23a'; x.font = '900 64px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('NO PARKING', 512, 345); x.globalAlpha = 1;
      for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#e8c23a' : '#1a1a1c'; x.save(); x.translate(i * 26, 0); x.transform(1, 0, -0.6, 1, 0, 0); x.fillRect(0, 0, 13, 22); x.fillRect(0, 618, 13, 22); x.restore(); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(AX * 2 + 2, AZ * 2 + 2)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 }))); ground.rotation.x = -PI / 2; ground.receiveShadow = true; scene.add(ground);
      const out = new THREE.Mesh(keep(new THREE.PlaneGeometry(160, 120)), keep(new THREE.MeshLambertMaterial({ color: 0x1e1d22 }))); out.rotation.x = -PI / 2; out.position.y = -0.03; scene.add(out);
      const yard = new THREE.Group(), add = (...m) => yard.add(...m);
      const CAR = [0x8a2a22, 0x2a5a8a, 0x5a6a3a, 0x8a7a3a, 0x6a6a6e, 0x4a3a5a, 0x9a5a2a, 0x3a6a6a];
      const wreck = (x0, z0, rot, h) => { for (let k = 0; k < h; k++) add(P(new THREE.BoxGeometry(2.6 + rnd() * 0.5, 0.62, 1.3 + rnd() * 0.2), CAR[Math.floor(rnd() * CAR.length)], [x0 + (rnd() - 0.5) * 0.3, 0.31 + k * 0.62, z0 + (rnd() - 0.5) * 0.25], { r: [(rnd() - 0.5) * 0.12, rot + (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.1] })); };
      for (let x0 = -AX; x0 <= AX; x0 += 2.9) { wreck(x0, -AZ - 1.6, 0, 3 + Math.floor(rnd() * 3)); wreck(x0, -AZ - 3.2, 0, 4 + Math.floor(rnd() * 3)); }
      for (let z0 = -AZ + 0.6; z0 <= AZ; z0 += 2.9) { wreck(-AX - 1.7, z0, PI / 2, 2 + Math.floor(rnd() * 3)); wreck(AX + 1.7, z0, PI / 2, 2 + Math.floor(rnd() * 3)); }
      // the front edge: a low line of tyres, so the camera sees over it
      for (let x0 = -AX - 1; x0 <= AX + 1; x0 += 1.05) add(P(new THREE.TorusGeometry(0.42, 0.18, 6, 12), 0x1a1a1c, [x0, 0.2, AZ + 1.25], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.42, 0.18, 6, 12), 0x202022, [x0 + 0.5, 0.55, AZ + 1.3], { r: [PI / 2, 0, 0] }));
      // floodlight towers in the corners (their lamps glow; the light itself is the moon and a fill)
      for (const [fx, fz] of [[-AX - 1, -AZ - 1], [AX + 1, -AZ - 1], [-AX - 1, AZ + 2.4], [AX + 1, AZ + 2.4]]) {
        add(P(new THREE.CylinderGeometry(0.16, 0.24, 9, 6), 0x55555a, [fx, 4.5, fz]), P(new THREE.BoxGeometry(1.9, 0.9, 0.5), 0x2a2a2e, [fx, 9.1, fz], { r: [-0.5, Math.atan2(-fx, -fz), 0] }));
      }
      // a crane at the back with a car hanging off it
      add(P(new THREE.BoxGeometry(0.5, 11, 0.5), 0xd8a12a, [9, 5.5, -AZ - 5]), P(new THREE.BoxGeometry(12, 0.45, 0.45), 0xd8a12a, [5, 11, -AZ - 5]), P(new THREE.BoxGeometry(0.04, 4, 0.04), 0x222222, [0, 9, -AZ - 5]), P(new THREE.BoxGeometry(2.6, 0.7, 1.3), 0x2a5a8a, [0, 6.7, -AZ - 5], { r: [0.1, 0.4, 0.2] }));
      // the bar's back wall, its neon sign and the dumpsters
      add(P(new THREE.BoxGeometry(14, 6, 1), 0x3a2a2a, [-7, 3, -AZ - 7]), P(new THREE.BoxGeometry(2, 1.3, 1.3), 0x2a5a2a, [-12, 0.65, -AZ - 6]), P(new THREE.BoxGeometry(2, 1.3, 1.3), 0x2a4a6a, [-9.6, 0.65, -AZ - 6]));
      bake(yard, [], { shadows: true }); scene.add(yard); yard.children.forEach(m => { m.receiveShadow = true; });
      const glowM = keep(new THREE.MeshBasicMaterial({ color: 0xfff4c8 })), neonM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b6b }));
      for (const [fx, fz] of [[-AX - 1, -AZ - 1], [AX + 1, -AZ - 1], [-AX - 1, AZ + 2.4], [AX + 1, AZ + 2.4]]) { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.6, 0.6)), glowM); m.position.set(fx, 9.1, fz); m.lookAt(0, 0, 0); m.translateZ(0.3); scene.add(m); }
      const neon = new THREE.Mesh(keep(new THREE.PlaneGeometry(6, 1.2)), neonM); neon.position.set(-7, 4.6, -AZ - 6.45); scene.add(neon);
      // pools of floodlight on the floor (one merged, additive)
      const pools = []; for (const [fx, fz] of [[-AX + 3, -AZ + 3], [AX - 3, -AZ + 3], [-AX + 3, AZ - 2.5], [AX - 3, AZ - 2.5]]) { const g = new THREE.CircleGeometry(6.5, 28); g.rotateX(-PI / 2); g.translate(fx, 0.02, fz); pools.push(g); }
      const pm = new THREE.Mesh(keep(mergeAll(pools)), keep(new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending }))); scene.add(pm);
    }
    function mergeAll(gs) { const pos = [], idx = []; let o = 0; for (const g of gs) { const p = g.attributes.position.array; for (const v of p) pos.push(v); const ix = g.index ? g.index.array : [...Array(p.length / 3).keys()]; for (const i of ix) idx.push(i + o); o += p.length / 3; g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; }

    // ----- the mech: hips, two legs (thigh + shin), a torso with rocket pods, a hot tub on top, four armor plates, a glowing core -----
    const M = { x: 0, z: -2, h: 0, v: 0, walk: 0, dip: 0, plates: [PLATE_HP, PLATE_HP, PLATE_HP, PLATE_HP], stag: 0, core: 0, maxCore: 0, down: 0, stage: 0, stomp: null, stompCd: 1.5, rocketCd: 2.5, shakeCd: 0, hits: 0, flash: 0, tilt: 0, dead: false, smoke: 0 };
    const mech = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(); mech.add(hips); hips.add(torso); mech.scale.setScalar(MS); scene.add(mech);
    const YEL = 0xf2b632, DK = 0x2a2a30, GR = 0x6a6e78;
    const legs = [-1, 1].map(s => {
      const thigh = new THREE.Group(), knee = new THREE.Group(); thigh.position.set(s * 0.95, 0, 0); hips.add(thigh); knee.position.set(0, -1.55, 0); thigh.add(knee);
      thigh.add(P(new THREE.BoxGeometry(0.62, 1.7, 0.7), GR, [0, -0.75, 0]), P(new THREE.CylinderGeometry(0.42, 0.42, 0.75, 12), DK, [0, 0, 0], { r: [0, 0, PI / 2] }), P(new THREE.BoxGeometry(0.66, 0.5, 0.74), YEL, [0, -0.55, 0.02]));
      knee.add(P(new THREE.SphereGeometry(0.4, 12, 8), DK, [0, 0, 0]), P(new THREE.BoxGeometry(0.55, 1.5, 0.6), GR, [0, -0.72, 0]), P(new THREE.BoxGeometry(0.6, 0.12, 0.64), YEL, [0, -0.3, 0.02]), P(new THREE.BoxGeometry(0.95, 0.32, 1.45), DK, [0, -1.45, 0.22]), P(new THREE.BoxGeometry(0.97, 0.1, 0.3), YEL, [0, -1.33, 0.86]));
      return { s, thigh, knee };
    });
    hips.add(P(new THREE.BoxGeometry(2.1, 0.55, 1), DK, [0, 0.05, 0]));
    // torso, with the plates and core left off the bake
    torso.position.y = 0.35;
    torso.add(P(new THREE.BoxGeometry(2.7, 1.7, 2.1), YEL, [0, 0.95, 0]), P(new THREE.BoxGeometry(2.76, 0.22, 2.16), DK, [0, 0.2, 0]), P(new THREE.BoxGeometry(2.4, 0.4, 1.8), DK, [0, 1.95, 0]));
    for (let i = 0; i < 6; i++) torso.add(P(new THREE.BoxGeometry(0.22, 0.24, 0.05), i % 2 ? DK : YEL, [-0.6 + i * 0.24, 0.2, 1.1], { r: [0, 0, 0.6] }));
    torso.add(P(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), 0xfff2a8, [-0.85, 1.25, 1.06], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), 0xfff2a8, [0.85, 1.25, 1.06], { r: [PI / 2, 0, 0] }));
    // the hot tub cockpit: wood barrel, blue water, a little rail
    torso.add(P(new THREE.CylinderGeometry(1.05, 0.95, 0.8, 18), 0x8a5a32, [0, 2.45, -0.05]), P(new THREE.CylinderGeometry(0.98, 0.98, 0.05, 18), 0x3ac6e0, [0, 2.78, -0.05]), P(new THREE.TorusGeometry(1.06, 0.06, 6, 20), 0x5a3a20, [0, 2.86, -0.05], { r: [PI / 2, 0, 0] }));
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; torso.add(P(new THREE.BoxGeometry(0.06, 0.82, 0.08), 0x5a3a20, [Math.cos(a) * 1.04, 2.45, -0.05 + Math.sin(a) * 1.04], { r: [0, -a, 0] })); }
    // arms: rocket pods on stubby shoulders
    for (const s of [-1, 1]) {
      torso.add(P(new THREE.SphereGeometry(0.45, 12, 8), DK, [s * 1.55, 1.45, 0]), P(new THREE.BoxGeometry(0.8, 0.9, 1.5), GR, [s * 1.95, 1.25, 0.15]), P(new THREE.BoxGeometry(0.84, 0.12, 1.54), YEL, [s * 1.95, 1.75, 0.15]));
      for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) torso.add(P(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 8), 0x111114, [s * 1.95 + (k - 0.5) * 0.36, 1.05 + r * 0.36, 0.92], { r: [PI / 2, 0, 0] }));
    }
    // exhausts on the back
    for (const s of [-1, 1]) torso.add(P(new THREE.CylinderGeometry(0.14, 0.17, 1.2, 8), 0x444448, [s * 0.75, 2.1, -1.0]));
    bake(torso, [], { shadows: true }); for (const l of legs) bake(l.thigh, [l.knee], { shadows: true }); bake(hips, [torso, ...legs.map(l => l.thigh)], { shadows: true });
    // the armor plates: one instanced mesh, each plate hidden by a zero scale once it is blown off
    const plateGeo = keep(new THREE.BoxGeometry(1, 1, 1)), plateM = keep(new THREE.MeshStandardMaterial({ color: 0xff6a2b, roughness: 0.55, metalness: 0.3 }));
    const plates = new THREE.InstancedMesh(plateGeo, plateM, 4); plates.castShadow = true; torso.add(plates);
    const PLATE_AT = [[0, 1.0, 1.17, 2.2, 1.2, 0.18, 0], [1.6, 0.85, 0.15, 0.18, 1.1, 1.8, 0], [0, 1.0, -1.17, 2.2, 1.2, 0.18, 0], [-1.6, 0.85, 0.15, 0.18, 1.1, 1.8, 0]];
    const Z = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), s3 = new THREE.Vector3(), col = new THREE.Color();
    const platesNow = () => { for (let i = 0; i < 4; i++) { const [x, y, z, sx, sy, sz] = PLATE_AT[i]; plates.setMatrixAt(i, M.plates[i] > 0 ? m4.compose(v3.set(x, y, z), q4.identity(), s3.set(sx, sy, sz)) : Z); plates.setColorAt(i, col.set(M.plates[i] >= PLATE_HP ? 0xff6a2b : M.plates[i] === 2 ? 0xd8542a : 0xa23a24)); } plates.instanceMatrix.needsUpdate = true; plates.instanceColor.needsUpdate = true; };
    // the core on its back: shows once the back plate is off; glows harder as the core runs down
    const coreM = keep(new THREE.MeshBasicMaterial({ color: 0x5affd8 })), core = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16)), coreM); core.rotation.x = PI / 2; core.position.set(0, 1.0, -1.08); torso.add(core);
    const eyeM = keep(new THREE.MeshBasicMaterial({ color: 0xff2a4a })), eye = new THREE.Mesh(keep(new THREE.BoxGeometry(1.4, 0.16, 0.05)), eyeM); eye.position.set(0, 1.62, 1.08); torso.add(eye);
    const hipH = 3.0;

    // ----- props: propane tanks (on the ground, carried overhead, in the air), rocket rings, rockets, blasts, the shockwave -----
    const TANKS = 16, tankBody = new THREE.InstancedMesh(keep(new THREE.CapsuleGeometry(0.24, 0.42, 4, 10)), keep(new THREE.MeshStandardMaterial({ color: 0xd83a2a, roughness: 0.4, metalness: 0.3 })), TANKS), tankTop = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.1, 0.13, 0.22, 8)), keep(new THREE.MeshStandardMaterial({ color: 0xc8c8cc, metalness: 0.6, roughness: 0.3 })), TANKS);
    for (const m of [tankBody, tankTop]) { m.frustumCulled = false; m.castShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    const tanks = []; // { x, z, on }
    const bombs = []; // { by, x0, z0, t, T, side? }
    const RINGS = 8, ringM = keep(new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.8, depthWrite: false })), rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.86, 1, 36).rotateX(-PI / 2)), ringM, RINGS);
    const dotM = keep(new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.25, depthWrite: false })), dots = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 36).rotateX(-PI / 2)), dotM, RINGS);
    const rocketMesh = new THREE.InstancedMesh(keep(new THREE.ConeGeometry(0.22, 0.9, 8).rotateX(PI)), keep(new THREE.MeshBasicMaterial({ color: 0xfff0c8 })), RINGS);
    for (const m of [rings, dots, rocketMesh]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    rings.renderOrder = dots.renderOrder = 2;
    const rockets = []; // { x, z, t, by }
    const BLASTS = 14, blastM = keep(new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })), blastMesh = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 14, 10)), blastM, BLASTS);
    blastMesh.frustumCulled = false; blastMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(blastMesh);
    const blasts = Array.from({ length: BLASTS }, () => ({ x: 0, y: 0, z: 0, r: 1, t: 9, T: 0.5 })); let blastI = 0;
    const blast = (x, y, z, r, T = 0.5) => { const b = blasts[blastI++ % BLASTS]; Object.assign(b, { x, y, z, r, t: 0, T }); };
    const waveM = keep(new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), wave = new THREE.Mesh(keep(new THREE.RingGeometry(0.82, 1, 48).rotateX(-PI / 2)), waveM); wave.position.y = 0.08; scene.add(wave);
    const warnM = keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0, depthWrite: false })), warn = new THREE.Mesh(keep(new THREE.RingGeometry(0.96, 1, 48).rotateX(-PI / 2)), warnM); warn.position.y = 0.07; scene.add(warn);
    let waveT = 9, waveR = 4;

    // ----- people -----
    const F = players.map(seat => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.7 }); tag.position.y = ch.height + 0.4; ch.root.add(tag);
      scene.add(ch.root);
      return { seat, ch, tag, role: 'crew', x: 0, z: 0, h: 0, vx: 0, vz: 0, held: false, ko: 0, kos: 0, dive: 0, diveCd: 0, dx: 0, dz: 0, climb: -1, fling: 0, fx: 0, fz: 0, flingY: 0, dmg: 0, plates: 0, scr: '', ai: { t: 0, ox: 0, oz: 0, held: 0 }, kills: 0 };
    });
    // the pilot: the player with the fewest wins tonight gets the mech (a seeded coin toss between equals); alone, the mech drives itself
    const pilot = n === 1 ? null : shuffle(F, rnd).sort((a, b) => (a.seat.wins || 0) - (b.seat.wins || 0))[0];
    if (pilot) {
      pilot.role = 'pilot'; pilot.tag.visible = false; pilot.ch.root.scale.setScalar(1.15); pilot.ch.st.move = 'drive'; pilot.ch.root.position.set(0, 2.62, -0.1); torso.add(pilot.ch.root);
    }
    const crew = F.filter(f => f !== pilot), NC = crew.length;
    M.maxCore = M.core = Math.max(10, ctx.opt('smcore', 36 + 14 * NC));
    const STAG_MAX = Math.max(4, Math.min(9, NC + 3)), TANK_MAX = Math.min(TANKS - NC - 2, 3 + NC);
    const pilotTag = pilot ? ctx.nameTag(pilot.seat.name, ctx.color(pilot.seat), { scale: 2.4 }) : ctx.nameTag('AUTOPILOT', '#FF3B6B', { scale: 2.4 }); scene.add(pilotTag);

    // ----- the HUD: a boss-fight bar on top, armor pips, the shake meter, the clock, the crew underneath -----
    hud.innerHTML = `<div class="mc-vig"></div>
      <div class="mc-boss"><div class="mc-name"><b>SUPER MECH</b><span class="mc-pilot"></span></div><div class="mc-bar"><i class="mc-fill"></i><i class="mc-ghost"></i><em style="left:33.3%"></em><em style="left:66.6%"></em></div>
        <div class="mc-sub"><span class="mc-armor">ARMOR ${SIDES.map((s, i) => `<i data-i="${i}">${s[0]}</i>`).join('')}</span><span class="mc-stag">SHAKE <b><i></i></b></span></div></div>
      <div class="mc-clock">4:00</div><div class="mc-call"></div><div class="mc-log"></div><div class="mc-crew"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { pilot: $('.mc-pilot'), fill: $('.mc-fill'), ghost: $('.mc-ghost'), pips: [...hud.querySelectorAll('.mc-armor i')], stag: $('.mc-stag b i'), stagW: $('.mc-stag'), clock: $('.mc-clock'), call: $('.mc-call'), log: $('.mc-log'), crew: $('.mc-crew'), boss: $('.mc-boss') };
    el.pilot.innerHTML = pilot ? `PILOT <b style="color:${ctx.color(pilot.seat)}">${esc(pilot.seat.name)}</b>` : 'PILOT <b>NOBODY (IT DRIVES ITSELF)</b>';
    let logT = 0; const log = t => { el.log.textContent = t; el.log.classList.remove('pop'); void el.log.offsetWidth; el.log.classList.add('pop'); logT = 3; };
    let callT = 0; const call = (big, small, kind = '') => { el.call.innerHTML = `<b>${esc(big)}</b><small>${esc(small || '')}</small>`; el.call.className = 'mc-call on ' + kind; callT = TEST ? 1 : 2.4; };
    let ghostCore = 1;
    const paintCrew = () => { el.crew.innerHTML = crew.map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.ko > 0 ? 'ko' : f.climb >= 0 ? 'up' : ''}">${esc(f.seat.name)}<b>${f.ko > 0 ? 'KO' : f.climb >= 0 ? 'ON IT' : f.held ? 'TANK' : ''}</b></span>`).join(''); };
    let crewKey = '';

    // ----- phones -----
    const crewScreen = f => {
      let key, ui, msg;
      if (phase === 'over' || phase === 'intro') return;
      if (f.ko > 0) { key = 'ko'; ui = { kind: 'wait', title: 'FLATTENED', body: 'Back on your feet in a few seconds. Sip.' }; msg = 'KO'; }
      else if (f.climb >= 0) { key = 'climb'; ui = { kind: 'stick', hint: 'You are on the mech', buttons: [{ label: 'RIP', sub: 'mash it!' }, { label: 'JUMP OFF', sub: '' }] }; msg = 'MASH RIP!'; }
      else if (M.down > 0) { key = 'down'; ui = { kind: 'stick', hint: 'IT IS DOWN: run in and climb', buttons: [{ label: 'CLIMB', sub: 'next to it' }, { label: 'DIVE', sub: 'roll' }] }; msg = 'IT IS DOWN! CLIMB ON!'; }
      else { key = f.held ? 'held' : 'free'; ui = { kind: 'stick', hint: f.held ? 'Get round the back' : 'Run over a propane tank', buttons: [{ label: 'THROW', sub: f.held ? 'at the mech!' : 'grab a tank first' }, { label: 'DIVE', sub: 'roll' }] }; msg = f.held ? 'THROW IT!' : 'GRAB A TANK'; }
      if (key === f.scr) return; f.scr = key; ctx.screen(f.seat, ui); ctx.status(f.seat, { msg });
    };
    const pilotScreen = () => {
      if (!pilot || phase === 'over' || phase === 'intro') return;
      const key = M.down > 0 ? 'down' : 'up'; if (key === pilot.scr) return; pilot.scr = key;
      if (M.down > 0) { ctx.screen(pilot.seat, { kind: 'stick', hint: 'You are DOWN: shake them off', buttons: [{ label: 'SHAKE', sub: 'mash it!' }, { label: 'ROCKETS', sub: 'offline' }] }); ctx.status(pilot.seat, { msg: 'MASH SHAKE!' }); }
      else { ctx.screen(pilot.seat, { kind: 'stick', hint: 'Walk the SUPER MECH', buttons: [{ label: 'STOMP', sub: 'shockwave' }, { label: 'ROCKETS', sub: 'rain them' }] }); ctx.status(pilot.seat, { msg: 'PILOT · FLATTEN THEM' }); }
    };

    let phase = 'intro', pt = INTRO, T0 = 0, tR = 0, shake = 0, spawnT = 0.5, lastBeep = 99, winner = '', endT = 0;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, M, tanks, bombs, rockets,
      get phase() { return phase; }, get pilotIndex() { return pilot ? F.indexOf(pilot) : -1; }, get crewIdx() { return crew.map(f => F.indexOf(f)); }, get tR() { return tR; }, get stagMax() { return STAG_MAX; },
      place(i, x, z, h) { const f = F[i]; if (f === pilot) { M.x = x; M.z = z; if (h != null) M.h = h; M.v = 0; } else { f.x = x; f.z = z; if (h != null) f.h = h; f.vx = f.vz = 0; } },
      tank: (x, z) => addTank(x, z), clearTanks() { tanks.length = 0; }, goDown: () => goDown(null), hit: (side, by) => hitMech(side, by != null ? F[by] : null), skip() { tR = LIMIT; }, finishOff() { M.core = 0; checkDead(); }, quiet() { M.stompCd = M.rocketCd = 999; },
    };

    // ----- tanks -----
    function addTank(x, z) { if (tanks.length >= TANKS) tanks.shift(); const t = { x, z, on: true }; tanks.push(t); return t; }
    function spawnTank() {
      for (let k = 0; k < 40; k++) {
        const x = (rnd() * 2 - 1) * (AX - 1.2), z = (rnd() * 2 - 1) * (AZ - 1.2);
        if (Math.hypot(x - M.x, z - M.z) < 5) continue; if (tanks.some(t => Math.hypot(t.x - x, t.z - z) < 2.5)) continue;
        addTank(x, z); return;
      }
    }

    // ----- hurting people -----
    function ko(f, why, by) {
      if (f.ko > 0 || f.dive > 0 || phase !== 'fight') return false;
      f.ko = KO_T; f.kos++; f.held = false; f.climb = -1; f.fling = 0; if (pilot) pilot.kills++;
      const a = pilot ? pilot.seat.name : 'THE MECH'; log(pickOf(SAY[why](a, f.seat.name))); ctx.vibrate(f.seat, 350); crewScreen(f);
      snd('mc-step', 0.6, 'thud'); return true;
    }
    function fling(f) {
      const a = Math.atan2(f.x - M.x, f.z - M.z) + (rnd() - 0.5) * 0.8, d = 4.5 + rnd() * 2;
      f.climb = -1; f.fling = FLING_T; f.fx = Math.max(-AX + 0.5, Math.min(AX - 0.5, M.x + Math.sin(a) * d)); f.fz = Math.max(-AZ + 0.5, Math.min(AZ - 0.5, M.z + Math.cos(a) * d)); f.sx = f.x; f.sz = f.z; f.flingY = 2.8;
      log(pickOf(SAY.fling(pilot ? pilot.seat.name : 'THE MECH', f.seat.name))); ctx.vibrate(f.seat, 200); crewScreen(f); snd('mc-clank', 0.5, 'thud');
    }

    // ----- hurting the mech -----
    function sideOf(x, z) { const rel = ang(Math.atan2(x - M.x, z - M.z) - M.h); return Math.abs(rel) < PI / 4 ? 0 : Math.abs(rel) > PI * 3 / 4 ? 2 : rel > 0 ? 3 : 1; }
    function hitMech(side, by) {
      if (M.dead || phase !== 'fight') return;
      M.hits++; M.flash = 0.2; shake = Math.max(shake, 0.25);
      const nm = by ? by.seat.name : 'SOMEBODY';
      if (M.down > 0) { M.core = Math.max(0, M.core - 3); if (by) by.dmg += 3; checkDead(); return; }
      if (M.plates[side] > 0) {
        M.plates[side]--; platesNow(); snd('mc-clank', 0.7, 'thud');
        if (M.plates[side] === 0) { if (by) by.plates++; const w = torso.localToWorld(v3.set(PLATE_AT[side][0], PLATE_AT[side][1], PLATE_AT[side][2])); blast(w.x, w.y, w.z, 1.6, 0.6); log(pickOf(SAY.plate(nm, SIDES[side]))); call(`${SIDES[side]} ARMOR OFF`, M.plates.some(p => p > 0) ? `${M.plates.filter(p => p > 0).length} plates left` : 'it is wide open: hit it anywhere', 'plate'); }
      } else {
        const d = side === 2 ? 2 : 1; M.stag = Math.min(STAG_MAX, M.stag + d); if (by) by.dmg += d;
        log(pickOf(side === 2 ? SAY.back(nm) : SAY.hit(nm)));
        if (M.stag >= STAG_MAX) goDown(by);
      }
    }
    function goDown(by) {
      if (M.down > 0 || M.dead) return;
      M.down = TEST ? Math.max(4, ctx.opt('smdown', 6)) : DOWN_T; M.stag = 0; M.stomp = null; waveT = 9; warnM.opacity = 0; rockets.length = 0; M.shakeCd = 0.6;
      call('IT IS DOWN', 'PILE ON! CLIMB AND RIP', 'down'); log(pickOf(SAY.down)); snd('mc-big', 0.9, 'thud'); shake = 0.8;
      for (const f of crew) { f.scr = ''; crewScreen(f); ctx.vibrate(f.seat, 250); }
      if (pilot) { pilotScreen(); ctx.vibrate(pilot.seat, 500); }
    }
    function standUp() {
      M.down = 0; for (const f of crew) if (f.climb >= 0) fling(f);
      // one plate bolted back on: the one the crew blew off first that has no armor now
      const gone = [0, 1, 2, 3].filter(i => M.plates[i] <= 0); if (gone.length) { const i = gone[Math.floor(rnd() * gone.length)]; M.plates[i] = 2; platesNow(); }
      M.stompCd = 1.2; M.rocketCd = 2; call(STAGE[M.stage] || 'BACK UP', pickOf(SAY.up), M.stage ? 'stage' : ''); log(pickOf(SAY.up));
      for (const f of crew) { f.scr = ''; crewScreen(f); } if (pilot) pilotScreen();
    }
    function checkDead() {
      const st = M.core <= M.maxCore / 3 ? 2 : M.core <= M.maxCore * 2 / 3 ? 1 : 0;
      if (st > M.stage) { M.stage = st; log(`THE MECH GOES INTO ${STAGE[st]}`); }
      if (M.core < 0.5 && !M.dead) { M.core = 0; M.dead = true; endFight('crew'); }
    }
    function endFight(w) {
      if (phase !== 'fight') return; phase = 'over'; winner = w; pt = TEST ? 2 : 5.5; endT = 0;
      M.stomp = null; rockets.length = 0; bombs.length = 0; warnM.opacity = 0;
      for (const f of crew) { if (f.climb >= 0) { f.climb = -1; f.x = M.x + Math.sin(rnd() * 6.28) * 4; f.z = M.z + 3; } }
      if (w === 'crew') {
        const best = [...crew].sort((a, b) => b.dmg - a.dmg)[0];
        ctx.banner('MECH DESTROYED', best && best.dmg > 0 ? `best wrecker: ${best.seat.name}` : 'the crew did it', pt); call('KABOOM', 'the crew wins', 'down'); snd('mc-big', 1, 'thud'); shake = 1.4;
        for (let k = 0; k < 6; k++) blast(M.x + (rnd() - 0.5) * 3, 1 + rnd() * 4, M.z + (rnd() - 0.5) * 3, 1.5 + rnd() * 1.5, 0.8 + rnd() * 0.6);
      } else { ctx.banner('TIME', `${pilot ? pilot.seat.name + ' and the mech win' : 'the mech wins'}`, pt); call('THE MECH WINS', 'the crew ran out of time', ''); }
      snd('mc-win', 0.8, 'ding');
      for (const f of F) { const won = (w === 'crew') === (f !== pilot); ctx.screen(f.seat, { kind: 'wait', title: won ? 'YOU WON' : 'YOU LOST', body: f === pilot ? `${f.kills} flattened.` : `${Math.round(f.dmg)} damage, ${f.plates} plates, flattened ${f.kos}×.` }); }
    }
    function finish() {
      const crewWin = winner === 'crew', best = [...crew].sort((a, b) => b.dmg - a.dmg)[0];
      G.results = F.map(f => f === pilot
        ? { id: f.seat.uid, take: crewWin ? 3 : 0, give: crewWin ? 0 : 3, win: !crewWin, note: `drove the mech · flattened ${f.kills}` }
        : { id: f.seat.uid, take: Math.min(4, f.kos) + (crewWin ? 0 : 1), give: crewWin && f === best && f.dmg > 0 ? 3 : 0, win: crewWin, note: [`${Math.round(f.dmg)} damage`, f.plates ? `${f.plates} plate${f.plates > 1 ? 's' : ''}` : '', f.kos ? `flattened ${f.kos}×` : ''].filter(Boolean).join(' · ') });
      G.headline = crewWin ? (best && best.dmg > 0 ? `${best.seat.name} led the crew. The mech is scrap.` : 'The mech is scrap.') : `${pilot ? pilot.seat.name : 'The mech'} held the yard`;
      G.done = true;
    }

    // ----- the mech's own moves -----
    function stomp() { if (M.down > 0 || M.stomp || M.stompCd > 0 || phase !== 'fight') return false; M.stomp = { t: 0 }; M.stompCd = STOMP_CD[M.stage]; snd('mc-clank', 0.4, 'click'); return true; }
    function fireRockets() {
      if (M.down > 0 || M.rocketCd > 0 || phase !== 'fight') return false;
      const live = shuffle(crew.filter(f => f.ko <= 0 && f.fling <= 0 && f.climb < 0), rnd).slice(0, ROCKET_N[M.stage]); if (!live.length) return false;
      M.rocketCd = ROCKET_CD[M.stage];
      for (const f of live) { if (rockets.length >= RINGS) break; rockets.push({ x: Math.max(-AX, Math.min(AX, f.x + f.vx * 0.5)), z: Math.max(-AZ, Math.min(AZ, f.z + f.vz * 0.5)), t: 0 }); }
      ctx.tone({ type: 'square', f0: 900, f1: 1300, dur: 0.15, vol: 0.06 }); log('INCOMING ROCKETS'); return true;
    }
    function shakeOff() {
      if (M.down <= 0 || M.shakeCd > 0) return false; M.shakeCd = SHAKE_CD; M.tilt = (rnd() < 0.5 ? -1 : 1) * 0.25; shake = Math.max(shake, 0.2);
      const on = crew.filter(f => f.climb >= 0); if (on.length) fling(on[Math.floor(rnd() * on.length)]); return true;
    }
    G.stomp = () => stomp(); G.rocketsNow = () => { M.rocketCd = 0; return fireRockets(); };

    // ----- the bots -----
    function mechAI(dt) {
      if (M.down > 0) return { x: 0, y: 0, a: crew.some(f => f.climb >= 0) && rnd() < dt * 2.2, b: false };
      let best = null, bd = 1e9; for (const f of crew) { if (f.ko > 0) continue; const d = Math.hypot(f.x - M.x, f.z - M.z); if (d < bd) { bd = d; best = f; } }
      if (!best) return { x: 0, y: 0, a: false, b: false };
      const near = crew.filter(f => f.ko <= 0 && Math.hypot(f.x - M.x, f.z - M.z) < STOMP_R[M.stage] - 0.6).length;
      const dx = best.x - M.x, dz = best.z - M.z, d = Math.hypot(dx, dz) || 1, go = d > 2.6 ? 1 : 0.25;
      return { x: dx / d * go, y: -dz / d * go, a: near > 0 && rnd() < dt * 3, b: rnd() < dt * 0.6 };
    }
    function crewAI(f, dt, i) {
      const A = f.ai, out = { x: 0, y: 0, a: false, b: false };
      const to = (x, z, s = 1) => { const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d > 0.2) { out.x = dx / d * s; out.y = -dz / d * s; } return d; };
      if ((A.t -= dt) <= 0) { A.t = 1.5 + rnd() * 2; const a = rnd() * PI * 2; A.ox = Math.cos(a); A.oz = Math.sin(a); }
      if (f.climb >= 0) { out.a = rnd() < dt * 4; return out; }
      // danger first: a red ring underfoot, or a stomp winding up close by
      for (const r of rockets) { const d = Math.hypot(f.x - r.x, f.z - r.z); if (d < ROCKET_R + 0.7) { to(f.x + (f.x - r.x) * 3 + 0.01, f.z + (f.z - r.z) * 3); if (ROCKET_T - r.t < 0.45 && rnd() < 0.6) out.b = true; return out; } }
      const dm = Math.hypot(f.x - M.x, f.z - M.z);
      if (M.stomp && dm < STOMP_R[M.stage] + 0.8) { to(f.x + (f.x - M.x) * 3, f.z + (f.z - M.z) * 3); if (M.stomp.t > STOMP_WIND - 0.25 && rnd() < 0.5) out.b = true; return out; }
      if (M.down > 0) { const d = to(M.x, M.z); if (d < MECH_R + 1.2) out.a = rnd() < dt * 5; return out; }
      if (!f.held) { let best = null, bd = 1e9; for (const t of tanks) { if (!t.on) continue; const d = Math.hypot(t.x - f.x, t.z - f.z) + (Math.hypot(t.x - M.x, t.z - M.z) < 4 ? 8 : 0); if (d < bd) { bd = d; best = t; } } if (best) to(best.x, best.z); else to(f.x + A.ox * 3, f.z + A.oz * 3, 0.5); A.held = 0; return out; }
      // carrying: go round behind it (each bot its own angle), keep out of stomp range, then throw
      A.held += dt; const off = ((i % 3) - 1) * 0.9, bx = M.x - Math.sin(M.h + off) * 7.5, bz = M.z - Math.cos(M.h + off) * 7.5;
      const d = to(Math.max(-AX + 1, Math.min(AX - 1, bx)), Math.max(-AZ + 1, Math.min(AZ - 1, bz)));
      if (dm < THROW_RANGE - 1 && (d < 2.5 || A.held > 3.5)) out.a = rnd() < dt * 4;
      return out;
    }

    // ----- crew moves -----
    function throwTank(f) {
      if (!f.held) return false; f.held = false;
      const dm = Math.hypot(M.x - f.x, M.z - f.z);
      if (dm <= THROW_RANGE) bombs.push({ by: f, x0: f.x, z0: f.z, t: 0, T: 0.45 + dm * 0.035, home: true, lx: M.x, lz: M.z });
      else bombs.push({ by: f, x0: f.x, z0: f.z, t: 0, T: 0.7, home: false, lx: f.x + Math.sin(f.h) * 8, lz: f.z + Math.cos(f.h) * 8 });
      f.ch.st.swingT = 0; f.swing = 0.35; ctx.tone({ type: 'triangle', f0: 300, f1: 180, dur: 0.15, vol: 0.05 }); crewScreen(f); return true;
    }
    function climbOn(f) {
      if (M.down <= 0 || f.climb >= 0 || Math.hypot(M.x - f.x, M.z - f.z) > MECH_R + 1.6) return false;
      const used = new Set(crew.map(c => c.climb)); let s = 0; while (used.has(s)) s++; f.climb = s; f.held = false; crewScreen(f); ctx.vibrate(f.seat, 80); return true;
    }
    function hopOff(f) { const a = Math.atan2(f.x - M.x, f.z - M.z); f.climb = -1; f.x = M.x + Math.sin(a) * (MECH_R + 0.8); f.z = M.z + Math.cos(a) * (MECH_R + 0.8); f.vx = f.vz = 0; crewScreen(f); }
    function rip(f, amt) { if (M.dead) return; M.core = Math.max(0, M.core - amt); f.dmg += amt; checkDead(); }

    // ----- the start -----
    {
      crew.forEach((f, i) => { f.x = -AX + 3 + (i / Math.max(1, NC - 1)) * (AX * 2 - 6); f.z = AZ - 2 - (i % 2) * 1.6; f.h = PI; });
      if (NC === 1) crew[0].x = 0;
      for (let k = 0; k < Math.min(TANK_MAX, 3 + Math.ceil(NC / 2)); k++) spawnTank();
      platesNow(); M.h = 0;
      ctx.banner('SUPER MECH', pilot ? `${pilot.seat.name} is in the hot tub. Everyone else: get the propane.` : 'nobody is driving it. that is worse.', TEST ? 0.8 : 3.6);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f === pilot ? 'YOU ARE THE MECH' : 'TAKE IT DOWN', body: f === pilot ? 'Stick walks. STOMP and ROCKETS. Last till the clock runs out.' : 'Grab propane, throw it, get round the back. When it falls, climb on and RIP.' });
    }

    // ----- camera: the whole yard from the bleachers, leaning a little toward the mech -----
    let cx = 0, cz = 0, intro = 1;
    const DIR = new THREE.Vector3(0, 0.82, 0.57).normalize();
    function fitCam(dt) {
      const a = camera.aspect, tf = Math.tan(camera.fov * PI / 360);
      const d = Math.max((AZ + 2.5) / tf * 1.02, (AX + 2) / (tf * a) * 1.06);
      cx += (M.x * 0.18 - cx) * Math.min(1, dt * 1.5); cz += (M.z * 0.1 - cz) * Math.min(1, dt * 1.5);
      const sx = shake > 0 ? (Math.random() - 0.5) * shake * 0.6 : 0, sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.6 : 0;
      // the intro: start close on the mech, pull out to the yard
      const k = phase === 'intro' ? Math.max(0, pt / INTRO) : 0; intro += (k - intro) * Math.min(1, dt * 3);
      const tx = cx + (M.x - cx) * intro, ty = 2.5 * intro, tz = cz + 0.6 + (M.z - cz) * intro, dd = d * (1 - intro * 0.65);
      camera.position.set(tx + sx + Math.sin(intro * 1.2) * dd * 0.4 * intro, ty + DIR.y * dd + sy, tz + DIR.z * dd);
      camera.lookAt(tx + sx * 0.5, ty, tz - 1.1 * (1 - intro));
    }
    G.resize = () => fitCam(1);
    G.onQuality = (lv, Lq) => { L = Lq; sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };

    // ----- the frame -----
    const tmpV = new THREE.Vector3();
    G.update = dt => {
      T0 += dt; pt -= dt; shake = Math.max(0, shake - dt * 1.6);
      if ((logT -= dt) <= 0) el.log.classList.remove('pop');
      if ((callT -= dt) <= 0) el.call.classList.remove('on');
      if (phase === 'intro' && pt <= 0) { phase = 'fight'; call('FIGHT', pilot ? 'take it down' : 'take it down', ''); for (const f of crew) { f.scr = ''; crewScreen(f); } if (pilot) { pilot.scr = ''; pilotScreen(); } snd('mc-stomp', 0.8, 'thud'); }
      if (phase === 'over') { endT += dt; if (pt <= 0 && !G.done) finish(); }
      const fight = phase === 'fight';
      if (fight) {
        tR += dt; M.stompCd -= dt; M.rocketCd -= dt; M.shakeCd -= dt;
        if ((spawnT -= dt) <= 0) { spawnT = TEST ? 2 : 1.8; if (tanks.filter(t => t.on).length < TANK_MAX) spawnTank(); }
        const left = LIMIT - tR; if (left <= 10 && left > 0 && Math.ceil(left) !== lastBeep) { lastBeep = Math.ceil(left); ctx.tone({ type: 'square', f0: 1100, f1: 1100, dur: 0.06, vol: 0.06 }); }
        if (tR >= LIMIT) endFight('mech');
      }

      // ----- the mech -----
      {
        let ix = 0, iy = 0, a = false, b = false;
        if (fight) { if (!pilot || pilot.seat.bot) { const o = mechAI(dt); ix = o.x; iy = o.y; a = o.a; b = o.b; } else { const k = ctx.ctl(pilot.seat); ix = k.x; iy = k.y; a = k.pressed(0); b = k.pressed(1); } }
        if (M.down > 0) {
          M.down -= dt; if (a) shakeOff(); if (M.down <= 0 && fight) standUp();
          M.v = 0;
        } else if (!M.dead) {
          if (a) stomp(); if (b) fireRockets();
          const m = Math.min(1, Math.hypot(ix, iy)), winding = !!M.stomp;
          if (m > 0.15 && !winding) {
            const want = Math.atan2(ix, -iy), dh = ang(want - M.h), turn = MECH_TURN[M.stage];
            M.h += Math.max(-turn * dt, Math.min(turn * dt, dh));
            const tv = MECH_V[M.stage] * m * Math.max(0, Math.cos(Math.min(PI / 2, Math.abs(dh))) * 0.8 + 0.2);
            M.v += (tv - M.v) * Math.min(1, dt * 3);
          } else M.v += (0 - M.v) * Math.min(1, dt * 5);
          M.x += Math.sin(M.h) * M.v * dt; M.z += Math.cos(M.h) * M.v * dt;
          M.x = Math.max(-AX + MECH_R, Math.min(AX - MECH_R, M.x)); M.z = Math.max(-AZ + MECH_R, Math.min(AZ - MECH_R, M.z));
          const ow = M.walk; M.walk += dt * M.v * 1.45; if (Math.floor(ow / PI) !== Math.floor(M.walk / PI) && M.v > 0.6) { snd('mc-step', 0.25, 'thud'); shake = Math.max(shake, 0.12); }
        }
        // stomp: it lifts a foot, then slams; the ring runs out over the floor
        if (M.stomp) {
          M.stomp.t += dt; const R = STOMP_R[M.stage]; warn.position.set(M.x, 0.07, M.z); warn.scale.setScalar(R); warnM.opacity = 0.35 + Math.sin(T0 * 30) * 0.3;
          if (M.stomp.t >= STOMP_WIND) {
            M.stomp = null; warnM.opacity = 0; waveT = 0; waveR = R; snd('mc-stomp', 0.9, 'thud'); shake = 0.7; wave.position.set(M.x, 0.08, M.z);
            for (const f of crew) { if (f.ko > 0 || f.climb >= 0) continue; const d = Math.hypot(f.x - M.x, f.z - M.z); if (d < R) { if (ko(f, 'ko')) { const k = 6 / Math.max(0.5, d); f.vx += (f.x - M.x) * k; f.vz += (f.z - M.z) * k; } } }
          }
        }
        if (waveT < 0.45) { waveT += dt; const k = waveT / 0.45; wave.scale.setScalar(0.6 + k * waveR); waveM.opacity = (1 - k) * 0.8; } else waveM.opacity = 0;
        // the rockets: a red ring tightens, then it lands
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i]; r.t += dt;
          if (r.t >= ROCKET_T) { rockets.splice(i, 1); blast(r.x, 0.4, r.z, ROCKET_R * 1.1, 0.5); snd('mc-boom', 0.6, 'thud'); shake = Math.max(shake, 0.35); for (const f of crew) if (f.climb < 0 && f.fling <= 0 && Math.hypot(f.x - r.x, f.z - r.z) < ROCKET_R) ko(f, 'rocket'); }
        }
      }

      // ----- the crew -----
      for (const [i, f] of crew.entries()) {
        f.diveCd -= dt; if (f.swing > 0) f.swing -= dt;
        if (f.ko > 0) { f.ko -= dt; f.vx *= Math.pow(0.02, dt); f.vz *= Math.pow(0.02, dt); f.x += f.vx * dt; f.z += f.vz * dt; if (f.ko <= 0) { f.ko = 0; crewScreen(f); } }
        else if (f.fling > 0) { f.fling -= dt; const k = 1 - Math.max(0, f.fling) / FLING_T; f.x = f.sx + (f.fx - f.sx) * Math.min(1, k * 1.6); f.z = f.sz + (f.fz - f.sz) * Math.min(1, k * 1.6); if (f.fling <= 0) { f.fling = 0; crewScreen(f); } }
        else if (fight) {
          let ix = 0, iy = 0, a = false, b = false;
          if (f.seat.bot) { const o = crewAI(f, dt, i); ix = o.x; iy = o.y; a = o.a; b = o.b; } else { const k = ctx.ctl(f.seat); ix = k.x; iy = k.y; a = k.pressed(0); b = k.pressed(1); }
          if (f.climb >= 0) {
            if (a) { rip(f, RIP_TAP); ctx.vibrate(f.seat, 20); ctx.tone({ type: 'sawtooth', f0: 200 + rnd() * 200, f1: 90, dur: 0.07, vol: 0.03 }); }
            if (b) hopOff(f);
            else if (f.climb >= 0) rip(f, RIP_S * dt);
          } else {
            if (a) { if (M.down > 0) climbOn(f); else throwTank(f); }
            if (b && f.diveCd <= 0 && f.dive <= 0) { const m = Math.hypot(ix, iy); f.dive = DIVE_T; f.diveCd = DIVE_CD; const h = m > 0.2 ? Math.atan2(ix, -iy) : f.h; f.h = h; f.dx = Math.sin(h); f.dz = Math.cos(h); }
            if (f.dive > 0) { f.dive -= dt; f.vx = f.dx * DIVE_V; f.vz = f.dz * DIVE_V; if (f.dive <= 0) f.dive = 0; }
            else { const m = Math.min(1, Math.hypot(ix, iy)), sp = CREW_V * (f.held ? 0.85 : 1); const tvx = ix * sp, tvz = -iy * sp; f.vx += (tvx - f.vx) * Math.min(1, dt * 12); f.vz += (tvz - f.vz) * Math.min(1, dt * 12); if (m > 0.15) f.h = Math.atan2(f.vx, f.vz); }
            f.x += f.vx * dt; f.z += f.vz * dt;
            // pick up a tank by running over it
            if (!f.held && M.down <= 0) for (const t of tanks) if (t.on && Math.hypot(t.x - f.x, t.z - f.z) < 0.85) { t.on = false; f.held = true; ctx.vibrate(f.seat, 60); ctx.tone({ type: 'sine', f0: 500, f1: 800, dur: 0.08, vol: 0.05 }); crewScreen(f); break; }
          }
        }
        if (f.climb < 0 && f.fling <= 0) {
          // the mech is a big circle: you can't walk through it, and it steps on you if it walks into you
          const dx = f.x - M.x, dz = f.z - M.z, d = Math.hypot(dx, dz), mn = MECH_R + CREW_R;
          if (d < mn && d > 1e-4) { f.x = M.x + dx / d * mn; f.z = M.z + dz / d * mn; if (M.v > 1.2 && (dx * Math.sin(M.h) + dz * Math.cos(M.h)) / d > 0.3) ko(f, 'step'); }
          f.x = Math.max(-AX + 0.4, Math.min(AX - 0.4, f.x)); f.z = Math.max(-AZ + 0.4, Math.min(AZ - 0.4, f.z));
        }
      }
      for (let i = tanks.length - 1; i >= 0; i--) if (!tanks[i].on) tanks.splice(i, 1);
      // crew push apart a little
      for (let i = 0; i < NC; i++) for (let j = i + 1; j < NC; j++) { const a = crew[i], b = crew[j]; if (a.climb >= 0 || b.climb >= 0 || a.ko > 0 || b.ko > 0) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.8 && d > 1e-4) { const p = (0.8 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }

      // ----- thrown tanks -----
      for (let i = bombs.length - 1; i >= 0; i--) {
        const bm = bombs[i]; bm.t += dt; if (bm.home && !M.dead) { bm.lx = M.x; bm.lz = M.z; }
        if (bm.t >= bm.T) {
          bombs.splice(i, 1);
          if (bm.home && !M.dead) { const side = sideOf(bm.x0, bm.z0); blast(M.x + (bm.x0 - M.x) * 0.12, 4.6 - M.dip * 2, M.z + (bm.z0 - M.z) * 0.12, 1.3, 0.45); snd('mc-boom', 0.5, 'thud'); hitMech(side, bm.by); }
          else { blast(bm.lx, 0.3, bm.lz, 1.1, 0.4); snd('mc-boom', 0.35, 'thud'); }
        }
      }

      // ----- draw: mech -----
      {
        const down = M.down > 0 || M.dead, dk = down ? 1 : 0; M.dip += (dk - M.dip) * Math.min(1, dt * (down ? 6 : 2.5)); M.tilt *= Math.pow(0.02, dt);
        const sw = Math.sin(M.walk) * Math.min(1, M.v / 1.5), wind = M.stomp ? Math.min(1, M.stomp.t / STOMP_WIND) : 0;
        mech.position.set(M.x, 0, M.z); mech.rotation.y = M.h;
        hips.position.y = hipH - M.dip * 1.45 + Math.abs(Math.cos(M.walk)) * 0.1 * Math.min(1, M.v / 1.5) + wind * 0.25;
        hips.rotation.z = M.tilt + sw * 0.05; torso.rotation.x = M.dip * 0.35; torso.rotation.y = Math.sin(T0 * 0.7) * 0.05;
        for (const l of legs) { const s = l.s; const ph = s < 0 ? sw : -sw; l.thigh.rotation.x = -ph * 0.5 - M.dip * 1.1 - (s > 0 ? wind * 0.9 : 0); l.knee.rotation.x = Math.max(0, ph) * 0.7 + M.dip * 2 + (s > 0 ? wind * 1.3 : 0) + 0.1; }
        const lowCore = 1 - M.core / M.maxCore; coreM.color.setHSL(0.47 - lowCore * 0.47, 1, 0.55 + Math.sin(T0 * (4 + lowCore * 12)) * 0.15);
        core.visible = M.plates[2] <= 0; eyeM.color.setHex(M.flash > 0 ? 0xffffff : M.down > 0 ? 0x553333 : 0xff2a4a); M.flash -= dt;
        plateM.emissive.setHex(M.flash > 0 ? 0x884422 : 0x000000);
        if (pilot) { pilot.ch.st.move = M.down > 0 ? 'panic' : phase === 'over' ? (winner === 'mech' ? 'cheer' : 'sulk') : 'drive'; pilot.ch.update(T0, dt); }
        mech.visible = !(M.dead && endT > 0.6);
        pilotTag.position.set(M.x, (6.9 - M.dip * 1.4) * MS, M.z); pilotTag.visible = mech.visible;
        if (M.dead && endT > 0.6 && endT < 0.7) { for (let k = 0; k < 5; k++) blast(M.x + (rnd() - 0.5) * 4, rnd() * 4, M.z + (rnd() - 0.5) * 4, 2 + rnd() * 2, 1); snd('mc-big', 1, 'thud'); shake = 1.5; }
      }
      // ----- draw: crew -----
      for (const f of crew) {
        const ch = f.ch, st = ch.st;
        if (f.climb >= 0) {
          const a = f.climb / Math.max(1, NC) * PI * 2 + 0.3; tmpV.set(Math.sin(a) * 1.5, 1.2 + (f.climb % 2) * 0.55, Math.cos(a) * 1.2); torso.localToWorld(tmpV);
          ch.root.position.copy(tmpV); ch.root.rotation.y = M.h + a + PI; st.move = 'tug'; f.x = tmpV.x; f.z = tmpV.z;
        } else if (f.fling > 0) { const k = 1 - f.fling / FLING_T; ch.root.position.set(f.x, Math.max(0, Math.sin(Math.min(1, k * 1.6) * PI) * f.flingY), f.z); st.move = 'tumble'; st.spin += dt * 9; }
        else {
          st.spin = f.dive > 0 ? st.spin + dt * 14 : 0; ch.root.position.set(f.x, 0, f.z); ch.root.rotation.y = f.h;
          st.move = f.ko > 0 ? 'sit' : f.dive > 0 ? 'tumble' : phase === 'over' ? (winner === 'crew' ? 'cheer' : 'sulk') : f.swing > 0 ? 'swing' : Math.hypot(f.vx, f.vz) > 0.6 ? (f.held ? 'carry' : 'run') : 'stand';
          if (st.move === 'swing') st.swingT = 1 - f.swing / 0.35;
        }
        if (f.fling <= 0 && f.dive <= 0) st.spin = 0;
        ch.update(T0, dt); f.tag.visible = true;
      }
      // ----- draw: tanks (ground, overhead, flying) -----
      {
        let k = 0; const put = (x, y, z, rx, rz) => { if (k >= TANKS) return; q4.setFromEuler(e3.set(rx, 0, rz)); m4.compose(v3.set(x, y, z), q4, s3.set(1, 1, 1)); tankBody.setMatrixAt(k, m4); m4.compose(tmpV.set(0, 0.42, 0).applyQuaternion(q4).add(v3), q4, s3.set(1, 1, 1)); tankTop.setMatrixAt(k, m4); k++; };
        for (const t of tanks) if (t.on) put(t.x, 0.48 + Math.sin(T0 * 3 + t.x) * 0.05, t.z, 0, 0);
        for (const f of crew) if (f.held && f.ko <= 0) put(f.x, f.ch.height * CS + 0.55, f.z, 0, PI / 2);
        for (const bm of bombs) { const u = Math.min(1, bm.t / bm.T), y = 1.8 + Math.sin(u * PI) * (2.5 + bm.T * 2.5) + (bm.home ? u * (2.8 - M.dip * 2) : -u * 1.5); put(bm.x0 + (bm.lx - bm.x0) * u, Math.max(0.3, y), bm.z0 + (bm.lz - bm.z0) * u, bm.t * 9, bm.t * 5); }
        for (; k < TANKS; k++) { tankBody.setMatrixAt(k, Z); tankTop.setMatrixAt(k, Z); }
        tankBody.instanceMatrix.needsUpdate = tankTop.instanceMatrix.needsUpdate = true;
      }
      // ----- draw: rocket rings and rockets, blasts -----
      for (let i = 0; i < RINGS; i++) {
        const r = rockets[i];
        if (!r) { rings.setMatrixAt(i, Z); dots.setMatrixAt(i, Z); rocketMesh.setMatrixAt(i, Z); continue; }
        const k = r.t / ROCKET_T, rr = ROCKET_R * (1.6 - k * 0.6);
        rings.setMatrixAt(i, m4.compose(v3.set(r.x, 0.06, r.z), q4.identity(), s3.set(rr, 1, rr))); dots.setMatrixAt(i, m4.compose(v3.set(r.x, 0.05, r.z), q4.identity(), s3.set(ROCKET_R * k, 1, ROCKET_R * k)));
        const fy = k > 0.55 ? 30 * (1 - (k - 0.55) / 0.45) : 99; rocketMesh.setMatrixAt(i, fy < 40 ? m4.compose(v3.set(r.x, fy + 0.4, r.z), q4.identity(), s3.set(1, 1.6, 1)) : Z);
      }
      ringM.opacity = 0.6 + Math.sin(T0 * 22) * 0.3;
      rings.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = rocketMesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < BLASTS; i++) { const b = blasts[i]; if (b.t > b.T) { blastMesh.setMatrixAt(i, Z); continue; } b.t += dt; const k = Math.min(1, b.t / b.T), s = b.r * (0.4 + Math.sqrt(k) * 0.9) * (1 - k * k * 0.6); blastMesh.setMatrixAt(i, m4.compose(v3.set(b.x, b.y + k * 0.6, b.z), q4.identity(), s3.set(s, s, s))); }
      blastMesh.instanceMatrix.needsUpdate = true; blastM.opacity = 0.85;

      // ----- the HUD -----
      const cf = Math.max(0, M.core / M.maxCore); el.fill.style.transform = `scaleX(${cf})`; ghostCore += (cf - ghostCore) * Math.min(1, dt * 1.5); el.ghost.style.transform = `scaleX(${ghostCore})`;
      el.boss.classList.toggle('downed', M.down > 0); el.boss.dataset.stage = M.stage;
      el.pips.forEach((p, i) => { p.className = M.plates[i] <= 0 ? 'off' : M.plates[i] < PLATE_HP ? 'dent' : ''; });
      el.stag.style.transform = `scaleX(${M.down > 0 ? Math.max(0, M.down / DOWN_T) : M.stag / STAG_MAX})`; el.stagW.classList.toggle('open', M.plates.some(p => p <= 0));
      const left = Math.max(0, Math.ceil(fight ? LIMIT - tR : phase === 'intro' ? LIMIT : LIMIT - tR)); el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.clock.classList.toggle('hot', fight && left <= 15);
      const ck = crew.map(f => `${f.ko > 0 ? 1 : 0}${f.climb >= 0 ? 1 : 0}${f.held ? 1 : 0}`).join(''); if (ck !== crewKey) { crewKey = ck; paintCrew(); }
      if (fight) { for (const f of crew) crewScreen(f); pilotScreen(); }
      fitCam(dt);
    };
    G.dispose = () => {
      for (const f of F) { f.ch.root.parent && f.ch.root.parent.remove(f.ch.root); f.ch.dispose(); f.tag.material.map.dispose(); f.tag.material.dispose(); }
      pilotTag.material.map.dispose(); pilotTag.material.dispose();
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const m of [plates, tankBody, tankTop, rings, dots, rocketMesh, blastMesh]) m.dispose();
      for (const o of own) o.dispose && o.dispose();
    };
    fitCam(1);
    return G;
  },
};
