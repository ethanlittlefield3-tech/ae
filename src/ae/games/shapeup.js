// ---------- SHAPE UP: a neon game show. A wall with a hole slides at you. Be the shape of the hole. ----------
// Third person, behind the crew. Everyone stands in a lane on a glossy stage over a pool; walls come down the stage with
// a hole cut in every lane. The phone is four big buttons, one a pose: REACH, STAR, SQUAT, PLANE. The hole's neon rim is
// the colour of the pose that fits it (the buttons wear the same colours). Wrong pose, or no pose, and the wall sweeps you
// into the pool. Walls speed up; from the third wall every lane gets its own hole; later walls come in pairs, behind
// shutters or with no colours. Whoever is in the pool splashes the colour off somebody's hole. Names are on the front of
// the stage, not over heads: a name over a head hid the hole behind it. Three rounds. Last one dry wins the round. Rules and numbers live in shapeup-logic.js. No physics engine.
import * as THREE from 'three';
import { P, bake } from '../chars.js';
import { rng } from '../rng.js';
import { POSES, Z0, MAXW, VMAX, WASH_T, speedOf, gapOf, openOf, planRound, fits, roundOver, botRoll, botPose, tally, holeOf, iconOf } from './shapeup-logic.js';

const PI = Math.PI, LANE = 2.0, CS = 0.92, WH = 3.0, WD = 0.32, EDGE = 1.6, POOL1 = 4.9, FLOAT = 3.3, WATER = -0.62, HIT = -0.12, SINK = 0.55, HOP = 0.7, SOAK = 0.6, RELOAD = 3;
const WALL_COLS = [0xff3fb4, 0x3fd8ff, 0xffd23a, 0x9b6bff, 0x5bff8a];
// what each pose does to the body: arms out from the side (aZ), arms forward (aX), legs apart (lZ), lean, head tilt
const RIG = [
  { aZ: 2.95, aX: 0, lZ: 0.04, lean: -0.04, hX: -0.3 },
  { aZ: 2.3, aX: 0, lZ: 0.45, lean: 0, hX: -0.1 },
  { aZ: 0.4, aX: -1.25, lZ: 1.0, lean: 0.32, hX: -0.3 },
  { aZ: 1.57, aX: 0, lZ: 0.04, lean: 0, hX: 0 },
];
const SAY = {
  start: ['STRIKE A POSE', 'HERE COMES THE WALL', 'SHAPE UP OR SHIP OUT', 'THE POOL IS HEATED. PROBABLY.'],
  clean: ['CLEAN!', 'NAILED IT', 'LIKE A GLOVE', 'THE CROWD GOES MILD'],
  fell: n => [`${n} GOT SWEPT`, `${n} IS IN THE POOL`, `SPLASH, ${n}`, `${n} WAS NOT THAT SHAPE`, `${n} TOOK THE WALL HEAD ON`],
  hair: n => [`BY A HAIR, ${n}`, `${n} CUT THAT CLOSE`, `LAST SECOND, ${n}`],
  many: k => [`${k} IN THE POOL`, `A ${k}-PERSON SPLASH`, `THE WALL TOOK ${k}`],
  pair: ['TWO IN A ROW', 'DOUBLE WALL', 'AND ANOTHER ONE'],
  fast: ['FASTER', 'PICK IT UP', 'NO TIME TO THINK'],
  shut: ['SHUTTERS. WAIT FOR IT', 'NO PEEKING', 'WHAT IS BEHIND THE DOOR'],
  white: ['NO COLOURS. READ THE SHAPE', 'WHO WASHED THE WALL', 'JUST THE SHAPE THIS TIME'],
  wash: (a, b) => [`${a} WASHED ${b}'S WALL`, `${a}: NO COLOUR FOR ${b}`],
  splash: (a, b) => [`${a} SPLASHED ${b}`, `${a} IS JEALOUS OF ${b}`, `${b} GOT A FACE FULL`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default {
  id: 'shapeup', title: 'SHAPE UP', color: '#FF4FD8', phoneBg: '#12051F', music: 'pixel', musicVol: 0.42,
  tagline: 'A wall with a hole in it is coming. Be the shape of the hole.',
  tags: ['Game show', 'Last one dry', '3 rounds'],
  story: 'Live from a studio that smells like chlorine: it is SHAPE UP, the only game show where the walls move and the contestants do not. A wall with a hole in it slides down the stage. Be the shape of the hole, or go for a swim in front of a studio audience.',
  how: ['Your phone has four poses: REACH, STAR, SQUAT and PLANE. Tap one and you hold it.', 'Every wall has a hole in your lane. Its glowing rim is the colour of the pose that fits.', 'Strike the right pose before the wall gets to you. Wrong shape and you are swept into the pool.', 'The walls speed up, every lane gets its own hole, and later walls come two in a row. Last one dry wins the round. Three rounds.'],
  phone: 'Four buttons, four poses.\nMatch the hole in your lane.',
  drinks: 'The first one in the pool each round drinks. The last one dry hands out 2.',
  wins: 'Most rounds as the last one dry wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), rnd = rng(seed + 1);
    const ROUNDS = Math.max(1, ctx.opt('surounds', 3)), WALLS = Math.max(1, Math.min(MAXW, ctx.opt('suwalls', MAXW))), MUL = Math.max(0.3, ctx.opt('suspeed', 1));
    const INTRO = TEST ? 1 : 3, OVER = TEST ? 1.2 : 3.4, SPAN = n * LANE, HALF = SPAN / 2, laneX = i => (i - (n - 1) / 2) * LANE;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0420); scene.fog = new THREE.Fog(0x0b0420, 34, 64);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 120); let sign = null, arch = null, back = null; // (the show's sign over the arch, and the lit wall behind it)
    scene.add(new THREE.HemisphereLight(0xd2c6ff, 0x2a1450, 1.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(3, 13, 9); key.target.position.set(0, 0, -2); key.castShadow = L.sh; key.shadow.mapSize.set(L.map, L.map);
    Object.assign(key.shadow.camera, { left: -HALF - 2, right: HALF + 2, top: 6, bottom: -8, near: 2, far: 40 }); key.shadow.bias = -0.0006; scene.add(key, key.target);
    const rimA = new THREE.DirectionalLight(0xff4fd8, 1.1); rimA.position.set(-9, 6, -10); const rimB = new THREE.DirectionalLight(0x3fd8ff, 1.1); rimB.position.set(9, 6, -10); scene.add(rimA, rimB);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['su-whoosh', 'kenney-scifi/forceField_000.ogg'], ['su-thud', 'kenney-impact/impactSoft_heavy_002.ogg'], ['su-win', 'kenney-jingles/jingles_NES03.ogg'], ['su-ding', 'kenney-jingles/jingles_HIT03.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, g = 0.7) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, g);

    // ----- the studio: a glossy stage with a neon grid, lane lines, a pool in front, a light arch at the far end -----
    const canvasTex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
    const STAGE_L = Z0 + 4.5, W2 = SPAN + 3.4; let waterTex = null;
    {
      const grid = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#140a2c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6a2bd9'; x.lineWidth = 3; x.strokeRect(0, 0, w, h); x.fillStyle = '#ff4fd822'; x.fillRect(w / 2 - 2, 0, 4, h); }, [W2 / 2, STAGE_L / 2]);
      const stage = new THREE.Mesh(keep(new THREE.BoxGeometry(W2, 2.4, STAGE_L)), keep(new THREE.MeshStandardMaterial({ map: grid, roughness: 0.28, metalness: 0.25 })));
      stage.position.set(0, -1.2, EDGE - STAGE_L / 2); stage.receiveShadow = true; scene.add(stage);
      // lane lines and the front edge: one glowing mesh
      const lines = []; for (let i = 0; i <= n; i++) { const g = new THREE.BoxGeometry(0.06, 0.02, STAGE_L - 1); g.translate(-HALF + i * LANE, 0.012, EDGE - STAGE_L / 2 - 0.5); lines.push(g); }
      const front = new THREE.BoxGeometry(W2, 0.08, 0.1); front.translate(0, 0.02, EDGE - 0.05); lines.push(front);
      const lm = keep(new THREE.MeshBasicMaterial({ color: 0x3fd8ff })), merged = mergeGeo(lines); lines.forEach(g => g.dispose());
      scene.add(new THREE.Mesh(keep(merged), lm));
      // the pool: a tiled basin and the water
      const basin = new THREE.Group(), PL = POOL1 - EDGE, PZ = (EDGE + POOL1) / 2;
      basin.add(P(new THREE.BoxGeometry(W2, 0.2, PL), 0x1d6fa8, [0, -2.2, PZ]), P(new THREE.BoxGeometry(W2 + 0.6, 2.4, 0.3), 0xe8f4ff, [0, -1.15, POOL1 + 0.15]),
        P(new THREE.BoxGeometry(0.3, 2.4, PL), 0xe8f4ff, [-W2 / 2 - 0.15, -1.15, PZ]), P(new THREE.BoxGeometry(0.3, 2.4, PL), 0xe8f4ff, [W2 / 2 + 0.15, -1.15, PZ]),
        P(new THREE.BoxGeometry(W2 + 0.6, 0.12, 0.5), 0xffffff, [0, 0.0, POOL1 + 0.25]));
      for (let i = 0; i < 9; i++) basin.add(P(new THREE.BoxGeometry(0.9, 0.9, 0.04), i % 2 ? 0xff4fd8 : 0x3fd8ff, [-W2 / 2 + 1 + i * (W2 - 2) / 8, -0.9, POOL1 - 0.02]));
      bake(basin, [], { shadows: false }); scene.add(basin);
      const wtex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#1a9fff'; x.fillRect(0, 0, w, h); x.strokeStyle = '#bff2ff88'; x.lineWidth = 3; for (let i = 0; i < 14; i++) { x.beginPath(); const y = Math.random() * h; x.moveTo(0, y); for (let k = 1; k <= 8; k++) x.lineTo(k * w / 8, y + Math.sin(k * 1.7 + i) * 8); x.stroke(); } }, [W2 / 4, PL / 4]);
      const water = new THREE.Mesh(keep(new THREE.PlaneGeometry(W2, PL)), keep(new THREE.MeshStandardMaterial({ map: wtex, color: 0x9fdcff, emissive: 0x0a4a88, emissiveIntensity: 0.6, roughness: 0.15, transparent: true, opacity: 0.84, depthWrite: false })));
      water.rotation.x = -PI / 2; water.position.set(0, WATER, PZ); water.renderOrder = 2; scene.add(water); waterTex = wtex;
      // the arch at the far end, where the walls come from, and the big screen over it
      const zA = EDGE - STAGE_L + 1.2, parts = [new THREE.BoxGeometry(0.5, 6, 0.5).translate(-W2 / 2, 3, zA), new THREE.BoxGeometry(0.5, 6, 0.5).translate(W2 / 2, 3, zA), new THREE.BoxGeometry(W2 + 0.5, 0.5, 0.5).translate(0, 6, zA)];
      arch = new THREE.Mesh(keep(mergeGeo(parts)), keep(new THREE.MeshBasicMaterial({ color: 0xff4fd8 }))); scene.add(arch); parts.forEach(g => g.dispose());
      // the lit wall the walls come out of: rays from the middle of the arch
      const rays = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#1b0838'; x.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) { x.fillStyle = i % 2 ? '#43157a' : '#250b4c'; x.beginPath(); x.moveTo(w / 2, h * 0.86); const a = i / 20 * PI * 2, b = (i + 1) / 20 * PI * 2; x.lineTo(w / 2 + Math.cos(a) * 400, h * 0.86 + Math.sin(a) * 400); x.lineTo(w / 2 + Math.cos(b) * 400, h * 0.86 + Math.sin(b) * 400); x.fill(); }
        const g = x.createRadialGradient(w / 2, h * 0.86, 0, w / 2, h * 0.86, w * 0.6); g.addColorStop(0, '#ff4fd8aa'); g.addColorStop(1, '#ff4fd800'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
      back = new THREE.Mesh(keep(new THREE.PlaneGeometry(W2, 6).translate(0, 3, 0)), keep(new THREE.MeshBasicMaterial({ map: rays, fog: false }))); back.position.set(0, 0, zA - 0.4); scene.add(back);
      const logo = canvasTex(512, 160, (x, w, h) => { x.fillStyle = '#12051f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3fd8ff'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); x.textAlign = 'center'; x.font = '900 92px Oxanium, system-ui, sans-serif'; x.fillStyle = '#ff4fd8'; x.shadowColor = '#ff4fd8'; x.shadowBlur = 18; x.fillText('SHAPE', w * 0.38, 112); x.fillStyle = '#ffe14a'; x.shadowColor = '#ffe14a'; x.fillText('UP', w * 0.8, 112); });
      // (on the arch's top beam; setCamera makes the arch as tall as the TV can show)
      const LW = Math.min(W2 - 1, 5.4), scr = new THREE.Mesh(keep(new THREE.PlaneGeometry(LW, LW * 160 / 512)), keep(new THREE.MeshBasicMaterial({ map: logo, fog: false })));
      scr.position.set(0, 6.05, zA + 0.3); scene.add(scr); sign = scr;
    }
    // light pillars down both sides (chasing colours) and a dark crowd behind them: two instanced meshes
    const NPIL = 2 * Math.ceil(STAGE_L / 2.4), pil = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.28, 2.6, 0.28)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NPIL);
    const _m = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
    for (let i = 0; i < NPIL; i++) { const side = i % 2 ? 1 : -1, z = EDGE - 1 - Math.floor(i / 2) * 2.4; _m.makeTranslation(side * (W2 / 2 + 0.6), 1.3, z); pil.setMatrixAt(i, _m); pil.setColorAt(i, _c.set(0xffffff)); }
    scene.add(pil);
    // the audience: a body and a head in one shape, on two dark steps a side, every other one waving a light
    const NCR = 84, CR_C = [0x7a4fd0, 0xb04a9c, 0x3f78c8, 0x5a3fa8, 0x9a5a3c, 0x3a9a8c], cap = new THREE.CapsuleGeometry(0.27, 0.42, 3, 8), hd = new THREE.SphereGeometry(0.2, 8, 6).translate(0, 0.66, 0);
    const crowd = new THREE.InstancedMesh(keep(mergeGeo([cap, hd])), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })), NCR), sticks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.07, 0.5, 0.07).translate(0, 0.25, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NCR / 2), crowdP = []; cap.dispose(); hd.dispose();
    for (let i = 0; i < NCR; i++) { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) % 3, z = EDGE + 1.4 - Math.floor(i / 6) * 2 - (row % 2) * 1; crowdP.push({ x: side * (W2 / 2 + 1.9 + row * 1.15), y: 0.35 + row * 0.55, z, ph: Math.random() * 9 }); crowd.setColorAt(i, _c.set(CR_C[(i * 7 + row) % CR_C.length])); if (i < NCR / 2) sticks.setColorAt(i, _c.set(WALL_COLS[i % WALL_COLS.length])); }
    crowd.frustumCulled = sticks.frustumCulled = false; scene.add(crowd, sticks); let cheer = 0;
    { const st = []; for (const sd of [-1, 1]) for (let r = 0; r < 3; r++) st.push(new THREE.BoxGeometry(1.15, 0.55, STAGE_L).translate(sd * (W2 / 2 + 1.9 + r * 1.15), -0.45 + r * 0.55, EDGE + 2 - STAGE_L / 2)); scene.add(new THREE.Mesh(keep(mergeGeo(st)), keep(new THREE.MeshStandardMaterial({ color: 0x1c0d3a, roughness: 0.9 })))); st.forEach(g => g.dispose()); }
    // four searchlights over the stage, and a glow at the mouth of the arch
    const NBM = 4, bgeo = keep(new THREE.ConeGeometry(1.1, 9, 14, 1, true).translate(0, -4.5, 0)); { const a = bgeo.attributes.position, col = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) col.fill(a.getY(i) > -1 ? 1 : 0, i * 3, i * 3 + 3); bgeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const beams = new THREE.InstancedMesh(bgeo, keep(new THREE.MeshBasicMaterial({ color: 0x555555, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false })), NBM); for (let i = 0; i < NBM; i++) beams.setColorAt(i, _c.set([0xff4fd8, 0x3fd8ff, 0xffd23a, 0x9b6bff][i])); beams.frustumCulled = false; beams.renderOrder = 3; scene.add(beams);

    // ----- sparks: splash drops and confetti, one instanced mesh -----
    const NP = 260, parts = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.07, 6, 4)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NP), pl = [];
    for (let i = 0; i < NP; i++) parts.setColorAt(i, _c.set(0xffffff)); parts.frustumCulled = false; scene.add(parts); let pi = 0;
    const spark = (x, y, z, vx, vy, vz, col, life = 1.2) => { const p = pl[pi] || (pl[pi] = {}); Object.assign(p, { x, y, z, vx, vy, vz, life, col }); parts.setColorAt(pi, _c.set(col)); pi = (pi + 1) % NP; };
    const splashAt = (x, z, k = 1) => { for (let i = 0; i < 26 * k; i++) { const a = Math.random() * PI * 2, s = 0.8 + Math.random() * 2.2; spark(x, WATER + 0.1, z, Math.cos(a) * s, 3 + Math.random() * 4.5 * k, Math.sin(a) * s, Math.random() < 0.7 ? 0x9fe4ff : 0xffffff, 1.4); } };
    const confetti = (x, z, k = 30) => { for (let i = 0; i < k; i++) spark(x + (Math.random() - 0.5) * 2, 3.2 + Math.random(), z + (Math.random() - 0.5), (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, WALL_COLS[i % WALL_COLS.length], 2); };

    // ----- the contestants -----
    const padM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })), pads = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.5, 0.66, 28)), padM, Math.max(1, n));
    // the middle of a pad lights up in the colour of the pose its owner has struck
    const spots = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(0.47, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), Math.max(1, n));
    const C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.8 }); tag.position.y = ch.height + 0.4; tag.visible = false; ch.root.add(tag); scene.add(ch.root);
      _m.compose(_p.set(laneX(i), 0.02, 0), _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -PI / 2), _s.set(1, 1, 1)); pads.setMatrixAt(i, _m); pads.setColorAt(i, _c.set(ctx.color(seat))); _m.elements[13] = 0.025; spots.setMatrixAt(i, _m); spots.setColorAt(i, _c.set(0));
      const kids = ch.body.children; // the skeleton: [torso, head, left arm, right arm, left leg, right leg]
      return { seat, i, ch, tag, head: kids[1], arms: [kids[2], kids[3]], legs: [kids[4], kids[5]], x: laneX(i), y: 0, z: 0, vy: 0, vz: 0, pose: -1, held: 0, st: 'dry', wall: null, rig: { aZ: 0.12, aX: 0, lZ: 0, lean: 0, hX: 0 },
        wins: 0, cleared: 0, got: 0, falls: 0, cd: 0, roll: null, rollW: null, wet: 0, bcd: 1 + Math.random() * 3, hop: 0, from: [0, 0, 0] };
    });
    scene.add(pads, spots);
    // the name plates on the front of the stage: one canvas, one mesh
    const plateTex = canvasTex(256 * n, 64, () => { }), plate = (() => {
      const g = new THREE.BufferGeometry(), pos = [], uv = [], ix = [];
      for (let i = 0; i < n; i++) { const x = laneX(i), w = LANE / 2 - 0.07; pos.push(x - w, -0.55, 0, x + w, -0.55, 0, x + w, -0.05, 0, x - w, -0.05, 0); uv.push(i / n, 0, (i + 1) / n, 0, (i + 1) / n, 1, i / n, 1); ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new THREE.Mesh(keep(g), keep(new THREE.MeshBasicMaterial({ map: plateTex, fog: false }))); m.position.z = EDGE + 0.02; scene.add(m); return m;
    })(); let plateKey = '';
    function plates() {
      const key = C.map(c => (c.st === 'dry' ? 1 : 0) + ':' + c.wins).join(); if (key === plateKey) return; plateKey = key;
      const x = plateTex.image.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
      C.forEach((c, i) => {
        const col = ctx.color(c.seat), dry = c.st === 'dry', name = c.seat.name + (c.wins ? ' ' + '★'.repeat(c.wins) : '');
        x.fillStyle = dry ? col : '#160a2e'; x.fillRect(i * 256, 0, 256, 64); if (!dry) { x.strokeStyle = col; x.lineWidth = 3; x.strokeRect(i * 256 + 3, 3, 250, 58); }
        x.font = '800 46px Oxanium, system-ui, sans-serif'; x.fillStyle = dry ? '#0E0620' : col; x.fillText(name, i * 256 + 128, 35, 236);
      }); plateTex.needsUpdate = true;
    }

    // ----- the walls: one extruded shape a wall (the outline and every lane's hole), its rim lit in the colour of each hole's pose -----
    const tile = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#eee8f8'; x.beginPath(); x.arc(16, 16, 9, 0, PI * 2); x.arc(48, 48, 9, 0, PI * 2); x.fill(); }, [1, 1]);
    const capM = keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: tile, roughness: 0.45, emissive: 0x2a2036 }));
    const rimM = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    const POSE_C = POSES.map(p => new THREE.Color(p.color)), WHITE = new THREE.Color(0xffffff);
    { // a hidden stand-in with the walls' materials and kind of shape, so their shaders are made as the game comes up, not as the first wall rolls in
      const g = keep(new THREE.BufferGeometry()); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
      g.addGroup(0, 3, 0); g.addGroup(0, 3, 1); const d = new THREE.Mesh(g, [capM, rimM]); d.visible = false; d.castShadow = L.sh; scene.add(d);
    }
    // the shutters: one box that hides a whole wall, its colours and its top edge, until it drops through the floor
    const doorTex = canvasTex(256, 384, (x, w, h) => { x.fillStyle = '#24104a'; x.fillRect(0, 0, w, h); x.fillStyle = '#331766'; for (let y = 0; y < h; y += 32) x.fillRect(0, y, w, 16); x.strokeStyle = '#ff4fd8'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16); x.textAlign = 'center'; x.font = '900 210px Oxanium, system-ui, sans-serif'; x.fillStyle = '#ffe14a'; x.fillText('?', w / 2, h * 0.7); }, [n, 1]);
    const door = new THREE.Mesh(keep(new THREE.BoxGeometry(SPAN + 0.1, WH + 0.06, WD + 0.14)), keep(new THREE.MeshBasicMaterial({ map: doorTex }))); door.visible = false; scene.add(door);
    // Every lane's panel in every pose, cut once as the game comes up: a wall is then only copied together. (Cutting them
    // as each wall rolled in cost a frame in the middle of the show.)
    const cutPanel = (j, p) => {
      const x0 = -LANE / 2, x1 = LANE / 2, sh = new THREE.Shape(), path = new THREE.Path(), pts = holeOf(p, { hip: C[j].ch.hip, arm: C[j].ch.armLen, s: CS, half: LANE / 2 }).map(([x, y]) => [x, y + 0.02]);
      sh.moveTo(x0, -0.6); sh.lineTo(x1, -0.6); sh.lineTo(x1, WH); sh.lineTo(x0, WH); sh.lineTo(x0, -0.6);
      pts.forEach(([x, y], k) => (k ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath(); sh.holes.push(path);
      const g = new THREE.ExtrudeGeometry(sh, { depth: WD, bevelEnabled: false, curveSegments: 6 }), part = m => { const q = g.groups.find(q => q.materialIndex === m), a = (k, w) => g.attributes[k].array.slice(q.start * w, (q.start + q.count) * w); return { pos: a('position', 3), nor: a('normal', 3), uv: a('uv', 2), count: q.count }; };
      const lid = part(0), side = part(1); g.dispose();
      // a bright line round the hole, on the wall's face: it is what the couch reads
      const m = pts.length, area = pts.reduce((a, [x, y], k) => { const [u, v] = pts[(k + 1) % m]; return a + x * v - u * y; }, 0), sg = area > 0 ? 1 : -1, out = pts.map(([x, y], k) => {
        const [ax, ay] = pts[(k + m - 1) % m], [bx, by] = pts[(k + 1) % m]; let n1x = y - ay, n1y = ax - x, n2x = by - y, n2y = x - bx; const l1 = Math.hypot(n1x, n1y) || 1, l2 = Math.hypot(n2x, n2y) || 1; n1x /= l1; n1y /= l1; n2x /= l2; n2y /= l2;
        const d = Math.max(0.35, 1 + n1x * n2x + n1y * n2y), t = 0.075 * sg / d; return [Math.max(-LANE / 2, Math.min(LANE / 2, x + (n1x + n2x) * t)), y + (n1y + n2y) * t];
      }), rp = [];
      for (let k = 0; k < m; k++) { const a = pts[k], b = pts[(k + 1) % m], c = out[(k + 1) % m], d = out[k], z = WD + 0.012; for (const [x, y] of sg > 0 ? [a, d, c, a, c, b] : [a, c, d, a, b, c]) rp.push(x, y, z); }
      const rim = { pos: new Float32Array(rp), nor: new Float32Array(rp.length), uv: new Float32Array(rp.length / 3 * 2), count: rp.length / 3 };
      return { lid, side, rim };
    };
    const PANEL = C.map((c, j) => POSES.map((_, p) => cutPanel(j, p)));
    const paint = (col, o, count, c, k, mix = 0) => { const r = (c.r + (1 - c.r) * mix) * k, g = (c.g + (1 - c.g) * mix) * k, b = (c.b + (1 - c.b) * mix) * k; for (let i = o; i < o + count; i++) { col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; } };
    let walls = [];
    function makeWall(poses, z, v, kind = '', second = false) {
      // a panel a lane, each with its hole, all in one mesh: every face first (the tile material), then every side and rim (the glowing ones)
      const all = [...poses.map((p, j) => ['lid', j, p]), ...poses.flatMap((p, j) => [['side', j, p], ['rim', j, p]])], count = all.reduce((a, [t, j, p]) => a + PANEL[j][p][t].count, 0), nl = poses.reduce((a, p, j) => a + PANEL[j][p].lid.count, 0);
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3), runs = poses.map(() => []); let o = 0;
      for (const [t, j, p] of all) { const q = PANEL[j][p][t]; pos.set(q.pos, o * 3); for (let i = o; i < o + q.count; i++) pos[i * 3] += laneX(j); nor.set(q.nor, o * 3); uv.set(q.uv, o * 2); runs[j].push([t, o, q.count]); o += q.count; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.addGroup(0, nl, 0); geo.addGroup(nl, count - nl, 1);
      const mesh = new THREE.Mesh(geo, [capM, rimM]); mesh.castShadow = L.sh; mesh.position.z = z - WD; scene.add(mesh);
      const w = { mesh, runs, poses: poses.slice(), z, v, y: 0, hit: false, second, kind, washed: poses.map(() => kind === 'white'), shut: kind === 'shut', gone: false };
      poses.forEach((p, j) => colour(w, j)); walls.push(w); return w;
    }
    function colour(w, j) { const col = w.mesh.geometry.attributes.color, c = w.washed[j] ? WHITE : POSE_C[w.poses[j]]; for (const [t, o, q] of w.runs[j]) paint(col.array, o, q, c, t === 'lid' ? (w.washed[j] ? 1 : 1.2) : t === 'side' ? 0.8 : 1, t === 'rim' ? 0.72 : 0); col.needsUpdate = true; }
    // the colour of one lane's hole runs off the wall: what is left is the shape
    function wash(w, j) { if (!w || w.hit || w.washed[j] || (HIT - w.z) / w.v < WASH_T) return false; w.washed[j] = true; colour(w, j); return true; }
    function dropWall(w) { if (w.gone) return; scene.remove(w.mesh); w.mesh.geometry.dispose(); w.gone = true; if (w.door) { w.door = false; door.visible = false; } }
    function dropAll() { for (const w of walls) dropWall(w); walls = []; }

    // ----- the TV: game show graphics -----
    const ICONS = POSES.map((_, p) => iconOf(p));
    hud.innerHTML = `<div class="su-round"></div><div class="su-wall"><span></span><div class="su-speed"><i></i></div></div>
      <div class="su-keys">${POSES.map(p => `<span style="--pc:${p.color}"><svg viewBox="0 0 100 100"><path d="${ICONS[POSES.indexOf(p)]}"/></svg>${p.label}</span>`).join('')}</div>
      <div class="su-roster">${C.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${esc(c.seat.name)}</em><b></b></span>`).join('')}</div><div class="su-say"></div>`;
    const el = { round: hud.querySelector('.su-round'), wall: hud.querySelector('.su-wall span'), speed: hud.querySelector('.su-speed i'), say: hud.querySelector('.su-say'), roster: [...hud.querySelectorAll('.su-roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const roster = () => el.roster.forEach((e, i) => { const c = C[i]; e.classList.toggle('out', c.st !== 'dry'); e.querySelector('b').textContent = `${c.cleared}${c.wins ? ' ' + '★'.repeat(c.wins) : ''}${c.st !== 'dry' ? ' 💦' : ''}`; }) || plates();

    // ----- phones -----
    const poseScreen = c => ctx.screen(c.seat, { kind: 'pick', pads: true, title: 'STRIKE A POSE', cols: 2, sel: c.pose >= 0 ? POSES[c.pose].id : undefined, options: POSES.map((p, i) => ({ id: p.id, label: p.label, color: p.color, icon: ICONS[i] })) });
    // in the pool: a button for everybody still dry (off while the arms rest)
    const poolScreen = c => { const dry = C.filter(o => o.st === 'dry'); if (dry.length) ctx.screen(c.seat, { kind: 'pick', pads: true, title: c.cd > 0 ? 'Catch your breath' : 'Splash the colour off a wall', cols: dry.length > 1 ? 2 : 1, wide: Math.min(3, dry.length), keep: true, options: dry.map(o => ({ id: 'sp:' + o.seat.uid, label: o.seat.name, sub: 'SPLASH', color: ctx.color(o.seat), off: c.cd > 0 })) }); };
    function setPose(c, p) { if (c.st !== 'dry' || p === c.pose || p < 0 || p >= POSES.length) return; c.pose = p; c.held = 0; if (c.seat.ui && c.seat.ui.pads) c.seat.ui.sel = POSES[p].id; /* (a phone that drops and comes back is shown the pose it left in) */ c.ch.st.squash = 0.35; if (!c.seat.bot) ctx.tone({ type: 'square', f0: 380 + p * 140, f1: 520 + p * 140, dur: 0.06, vol: 0.035 }); }
    const soaks = []; // jets of water in the air: [who threw it, at whom, seconds until it lands]
    function splash(c, uid) {
      if (c.st !== 'pool' || c.cd > 0 || phase === 'over') return; const dry = C.filter(o => o.st === 'dry'); if (!dry.length) return; const t = dry.find(o => o.seat.uid === uid) || (uid ? null : dry[Math.floor(Math.random() * dry.length)]); if (!t) return;
      c.cd = RELOAD; poolScreen(c); soaks.push([c, t, SOAK]); c.ch.st.squash = 0.5;
      for (let k = 0; k < 24; k++) { const f = SOAK * (0.85 + Math.random() * 0.3); spark(c.x, WATER + 0.3, c.z, (t.x - c.x + (Math.random() - 0.5) * 0.5) / f, (1.6 - WATER) / f + 4.5 * f, (t.z - c.z - 0.3) / f, 0x9fe4ff, f + 0.15); }
      ctx.noise({ dur: 0.25, vol: 0.06, f: 1400 });
    }
    function soak(c, t) {
      if (t.st !== 'dry') return; t.wet = 1.2; ctx.vibrate(t.seat, 60); const w = walls.find(w => !w.hit && !w.off);
      if (wash(w, t.i)) { const x = laneX(t.i); for (let k = 0; k < 14; k++) spark(x + (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 2.2, w.z + 0.2, 0, -0.5, w.v, w.shut ? 0x9fe4ff : POSES[w.poses[t.i]].color, 0.7); if (sayT <= 0.8) say(pickOf(SAY.wash(c.seat.name, t.seat.name))); }
      else if (sayT <= 0) say(pickOf(SAY.splash(c.seat.name, t.seat.name)));
    }

    // ----- the show -----
    let T = 0, phase = 'intro', pt = INTRO, round = 0, k = 0, plan = [], set = null, firstFell = null, decided = null, rounds = [], shake = 0, flash = 0;
    const G = { scene, camera, done: false, results: [], headline: '', C, get sign() { return sign; }, get walls() { return walls; }, get phase() { return phase; }, get round() { return round; }, get k() { return k; }, get rounds() { return rounds; } };
    const NEW = ['', 'strike a pose on your phone', 'new: shutters. the holes open late', 'new: white walls. read the shape'];
    function startRound() {
      round++; k = 0; plan = planRound(round, n, seed); phase = 'intro'; pt = INTRO; set = null; firstFell = null; decided = null; dropAll(); soaks.length = 0;
      for (const c of C) {
        if (c.st !== 'dry') { c.hop = HOP; c.from = [c.x, c.y, c.z]; } // (out of the pool and up onto the stage)
        Object.assign(c, { x: laneX(c.i), y: 0, z: 0, vy: 0, vz: 0, pose: -1, held: 0, got: 0, cd: 0, st: 'dry', wall: null, roll: null, rollW: null }); c.ch.st.move = 'stand'; c.ch.st.spin = 0; poseScreen(c); ctx.status(c.seat, { msg: `ROUND ${round} OF ${ROUNDS}` });
      }
      roster(); el.round.textContent = `ROUND ${round} / ${ROUNDS}`; el.wall.textContent = 'GET READY'; el.speed.style.width = 0;
      ctx.banner(`ROUND ${round}`, NEW[round] || 'everything at once', TEST ? 0.8 : 2.4);
    }
    const KIND = { pair: ' · DOUBLE', shut: ' · SHUTTERS', white: ' · NO COLOURS' };
    function spawnSet(custom) { // (the wall before may still be sinking into its slot, and whoever it took still in the air)
      const p = custom || plan[Math.min(k, plan.length - 1)], v = custom ? custom.v : speedOf(round, k, MUL), z = custom ? custom.z : -Z0, kind = p.kind || (p.b ? 'pair' : '');
      if (custom) dropAll();
      const a = makeWall(p.a, z, v, kind), b = p.b ? makeWall(p.b, z - gapOf(v, k), v, kind, true) : null;
      if (kind === 'shut') { a.door = true; a.dy = 0; a.dv = 0; door.visible = true; door.position.set(0, WH / 2, z - WD / 2); }
      set = { a, b, k, kind };
      el.wall.textContent = `WALL ${k + 1}${KIND[kind] || ''}`; el.speed.style.width = Math.min(100, v / VMAX * 100) + '%';
      snd('su-whoosh', 'click', 0.45); ctx.tone({ type: 'sawtooth', f0: 220, f1: 330, dur: 0.25, vol: 0.06 });
      if (kind && !(kind === 'pair' && k > 6)) say(pickOf(SAY[kind])); else if (k === 0) say(pickOf(SAY.start)); else if (k === 4 || k === 8) say(pickOf(SAY.fast));
    }
    function hitWall(w) {
      w.hit = true; let passed = 0, hair = null; const fell = [];
      for (const c of C) {
        if (c.st !== 'dry') continue;
        if (fits(c.pose, w.poses[c.i], c.held)) { c.cleared++; c.got++; passed++; if (c.held < 0.4) hair = c; for (let q = 0; q < 6; q++) spark(c.x + (q - 2.5) * 0.25, 1.2 + Math.random(), 0.3, (q - 2.5) * 0.9, 2 + Math.random() * 1.5, 1, POSES[c.pose].color, 0.6); }
        else { c.st = 'swept'; c.wall = w; c.falls++; fell.push(c); }
      }
      if (fell.length) {
        if (!firstFell) firstFell = fell.slice(); // (each half of a pair counts by itself: the first ones in are the ones the first half took)
        shake = 0.5; snd('su-thud', 'thud', 0.8); say(fell.length === 1 ? pickOf(SAY.fell(fell[0].seat.name)) : pickOf(SAY.many(fell.length)));
        for (const c of fell) { ctx.vibrate(c.seat, 400); ctx.status(c.seat, { msg: 'IN THE POOL' }); }
        for (const c of C) if (c.st !== 'dry') poolScreen(c); // (the ones already in there have fewer to aim at)
      }
      if (passed) { cheer = 1; flash = 0.25; snd('su-ding', 'ding', 0.5); if (!fell.length) say(pickOf(hair ? SAY.hair(hair.seat.name) : SAY.clean)); ctx.noise({ dur: 0.6, vol: 0.05, f: 2600 }); }
      roster();
      if (!set || (w !== set.a && w !== set.b)) return;
      const last = !set.b || w === set.b, r = roundOver({ dry: C.filter(c => c.st === 'dry'), fell, n, k: k + 1 >= WALLS ? MAXW - 1 : k, last, been: C.filter(c => c.got > 0) });
      if (r.over) { decided = r.won; set = null; phase = 'end'; for (const o of walls) if (!o.hit) o.off = true; } // (a second half with nobody left to test sinks where it is)
      else if (last) { set = null; k++; phase = 'gap'; pt = 0.35; } // the next wall sets off at once
    }
    function endRound(won) {
      phase = 'over'; pt = OVER; decided = null; dropAll(); soaks.length = 0;
      rounds.push({ first: (firstFell || []).map(c => c.seat.uid), won: won.map(c => c.seat.uid) });
      for (const c of won) { c.wins++; if (c.st === 'dry') c.ch.st.move = 'cheer'; confetti(c.x, c.z); }
      for (const c of C) if (c.st === 'dry') { c.pose = -1; }
      const firstNames = (firstFell || []).map(c => c.seat.name);
      ctx.banner(won.length ? `${won.map(c => c.seat.name).join(' & ')} ${won.some(c => c.st === 'dry') ? 'STAYED DRY' : 'LASTED LONGEST'}` : 'EVERYBODY SWAM', firstNames.length && n > 1 ? (firstNames.length <= 2 ? `${firstNames.join(' & ')} hit the water first: drink` : `${firstNames.length} hit the water first: they drink`) : '', OVER);
      snd('su-win', 'ding', 0.8); cheer = 1.6; roster();
      for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: won.includes(c) ? (c.st === 'dry' ? 'LAST ONE DRY' : 'YOU LASTED LONGEST') : c.st === 'dry' ? 'Still dry' : 'Soaked', body: (firstFell || []).includes(c) && n > 1 ? 'First in the pool. Drink.' : won.includes(c) ? 'Take a bow.' : 'Towel off.' });
    }
    function finish() {
      const ids = C.map(c => c.seat.uid), t = tally(ids, rounds, Object.fromEntries(C.map(c => [c.seat.uid, c.cleared])));
      G.results = C.map(c => { const r = t[c.seat.uid]; return { id: c.seat.uid, take: n > 1 ? r.take : 0, give: r.give, win: r.win, note: r.win ? `Last one dry ${r.wins}× · ${c.cleared} walls` : r.firsts ? `First in the pool ${r.firsts}×` : `${c.cleared} walls cleared` }; });
      const top = C.filter(c => t[c.seat.uid].win);
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'were' : 'was'} the shape of every hole` : 'The pool won';
      G.done = true;
    }

    // ----- bots: they see the hole coming and react, a bit late and a bit wrong as the walls speed up -----
    function bot(c, dt) {
      if (c.st === 'pool') { c.bcd -= dt; if (c.bcd <= 0) { c.bcd = 5 + Math.random() * 5; splash(c); } return; }
      if (c.st !== 'dry') return;
      if (phase === 'intro') { if (c.pose < 0 && pt < INTRO * 0.6) setPose(c, Math.floor(Math.random() * POSES.length)); return; }
      const w = walls.find(w => !w.hit && !w.off); if (!w || w.shut) return;
      if (c.rollW !== w) { c.rollW = w; c.roll = botRoll(k, w.second, Math.random, w.washed[c.i] ? 'white' : w.kind); }
      const p = botPose(w.poses[c.i], (HIT - w.z) / w.v, c.roll); if (p >= 0) setPose(c, p);
    }

    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (!c || seat.bot) return; if (id.startsWith('sp:')) splash(c, id.slice(3)); else if (phase !== 'over') setPose(c, POSES.findIndex(p => p.id === id)); };
    // test hooks
    G.setPose = (i, p) => { const c = C[i]; if (c) { setPose(c, p); c.held = 1; } };
    G.wall = (poses, z = -6, v = 5, b = null, kind = '') => { if (phase === 'over' || phase === 'end') return; phase = 'play'; spawnSet({ a: poses, b, z, v, kind }); };
    G.splash = (i, j) => splash(C[i], C[j].seat.uid);
    G.skip = () => { if (phase !== 'over') endRound(C.filter(c => c.st === 'dry')); round = ROUNDS; pt = 0; };

    // ----- the frame -----
    function poseBody(c, dt) {
      const r = c.rig, t = c.pose >= 0 ? RIG[c.pose] : { aZ: 0.12, aX: 0, lZ: 0, lean: 0, hX: 0 }, a = Math.min(1, dt * 16);
      for (const kk in r) r[kk] += (t[kk] - r[kk]) * a;
      const hip = c.ch.hip, wob = c.wet > 0 ? Math.sin(T * 30) * 0.08 * c.wet : 0;
      c.arms.forEach((p, s) => p.rotation.set(r.aX, 0, (s ? 1 : -1) * (r.aZ + wob)));
      c.legs.forEach((p, s) => p.rotation.set(-r.lean, 0, (s ? 1 : -1) * r.lZ));
      c.ch.body.position.y = hip * Math.cos(r.lZ) + (c.pose < 0 ? Math.sin(T * 2.2 + c.i) * 0.012 : 0); c.ch.body.rotation.x = r.lean; c.ch.body.rotation.y = 0; c.head.rotation.x = r.hX;
    }
    // Where the camera stands (all the lanes, the swimmers and the sign in), and an arch no taller than the picture:
    // with one to five friends the top of the TV used to cut the sign in half.
    let seen = 0, camY = 0, camZ = 0, camL = 0;
    function setCamera() {
      seen = camera.aspect; const hf = 2 * Math.atan(Math.tan(camera.fov * PI / 360) * Math.max(0.6, seen)), half = sign.geometry.parameters.height / 2; let y = 0;
      for (let need = Math.max(8, (HALF + 1.1) / Math.tan(hf / 2)); need < 40; need += 0.4) { // back until the sign and the swimmers both fit
        camY = 2.6 + need * 0.38; camZ = need + 2.2; camera.position.set(0, camY, camZ - 0.6);
        for (camL = 1.6; camL > -3; camL -= 0.1) { camera.lookAt(0, camL, -6.2); camera.updateMatrixWorld(); if (_p.set(0, WATER - 0.05, FLOAT).project(camera).y > -0.93) break; } // (as high as it can look with the swimmers in the picture)
        for (y = 6.05; y > 4.4 && _p.set(0, y + half, sign.position.z).project(camera).y > 0.94;) y -= 0.05;
        if (_p.set(0, y + half, sign.position.z).project(camera).y <= 0.94) break;
      }
      sign.position.y = y; arch.scale.y = back.scale.y = y / 6.05;
    }
    G.update = dt => {
      T += dt; pt -= dt; waterTex.offset.set(T * 0.03, T * 0.05);
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'play'; spawnSet(); }
      else if (phase === 'gap' && pt <= 0) { phase = 'play'; spawnSet(); }
      else if (phase === 'over' && pt <= 0) { if (round >= ROUNDS) { if (!G.done) finish(); } else startRound(); }
      for (const c of C) if (c.seat.bot) bot(c, dt);
      // the walls slide down the stage, pass the contestants, then drop into a slot at the front
      for (const w of walls) {
        if (w.gone) continue; w.z += w.v * dt;
        if (!w.hit && !w.off && w.z >= HIT) { w.shut = false; hitWall(w); }
        if (w.door) { // the shutters drop when the wall is close
          if (w.shut && (HIT - w.z) / w.v <= openOf(round, k)) { w.shut = false; ctx.noise({ dur: 0.3, vol: 0.12, f: 500 }); ctx.tone({ type: 'square', f0: 700, f1: 1100, dur: 0.09, vol: 0.05 }); }
          if (!w.shut) { w.dv += 90 * dt; w.dy -= w.dv * dt; }
          door.position.set(0, WH / 2 + 0.03 + w.dy, w.z - WD / 2); if (w.dy < -WH - 0.3) { w.door = false; door.visible = false; }
        }
        if (w.z > SINK || w.off) { w.z = w.off ? w.z - w.v * dt : SINK; w.vy = (w.vy || 0) + 30 * dt; w.y -= w.vy * dt; } // it drops straight down into a slot at the front of the stage
        w.mesh.position.set(0, w.y, w.z - WD);
        if (w.y < -3.6) dropWall(w);
      }
      if (walls.some(w => w.gone)) walls = walls.filter(w => !w.gone);
      for (let i = soaks.length - 1; i >= 0; i--) if ((soaks[i][2] -= dt) <= 0) { const [a, b] = soaks.splice(i, 1)[0]; soak(a, b); }
      if (phase === 'end' && !C.some(c => c.st === 'swept' || c.st === 'fly')) endRound(decided);
      // contestants
      for (const c of C) {
        c.held += dt; if (c.cd > 0 && (c.cd -= dt) <= 0 && c.st === 'pool' && phase !== 'over' && phase !== 'end') poolScreen(c); c.wet = Math.max(0, c.wet - dt);
        if (c.st === 'dry') { c.ch.st.move = phase === 'over' && c.wins && c.ch.st.move === 'cheer' ? 'cheer' : 'stand'; c.ch.update(T, dt); if (c.ch.st.move !== 'cheer') poseBody(c, dt); }
        else if (c.st === 'swept') { // carried on the front of the wall until it sinks, then off the edge
          const w = c.wall; c.z = Math.max(c.z, (w ? w.z : c.z) + 0.2); c.ch.st.move = 'tumble'; c.ch.root.scale.z = CS * 0.45; c.ch.update(T, dt); // (flat against the wall)
          if (!w || w.gone || w.z > SINK - 0.15) { c.st = 'fly'; c.ch.root.scale.z = CS; c.vz = 2.6 + Math.random() * 1.2; c.vy = 4.4 + Math.random(); c.wall = null; }
        } else if (c.st === 'fly') {
          c.vy -= 14 * dt; c.y += c.vy * dt; c.z = Math.min(FLOAT, c.z + c.vz * dt); c.ch.st.move = 'tumble'; c.ch.st.spin -= dt * 7; c.ch.update(T, dt);
          if (c.z > EDGE + 0.4 && c.y < WATER - c.ch.hip * CS * 0.6) { c.st = 'pool'; c.ch.st.spin = 0; splashAt(c.x, c.z); ctx.noise({ dur: 0.5, vol: 0.14, f: 900 }); roster(); }
        } else if (c.st === 'pool') { c.y = WATER - (c.ch.hip + 0.3) * CS + Math.sin(T * 2.4 + c.i) * 0.05; c.ch.st.move = 'panic'; c.ch.update(T, dt); }
        if (c.hop > 0) { c.hop = Math.max(0, c.hop - dt); const f = 1 - c.hop / HOP, [x, y, z] = c.from; c.ch.root.position.set(x + (c.x - x) * f, y * (1 - f) + Math.sin(f * PI) * 1.3, z * (1 - f)); if (!c.hop) c.ch.st.squash = 0.6; }
        else c.ch.root.position.set(c.x, c.y, c.z);
        c.tag.visible = c.st === 'swept' || c.st === 'fly' || c.ch.st.move === 'cheer'; // (in the pool the plate over them says who it is)
        spots.setColorAt(c.i, c.st === 'dry' && c.pose >= 0 ? _c.copy(POSE_C[c.pose]).multiplyScalar(0.6) : _c.setRGB(0, 0, 0));
        c.ch.root.rotation.y = PI; // facing the wall, back to the camera
      }
      spots.instanceColor.needsUpdate = true;
      // sparks
      for (let i = 0; i < NP; i++) {
        const p = pl[i]; if (!p || p.life <= 0) { _m.makeScale(0, 0, 0); parts.setMatrixAt(i, _m); continue; }
        p.life -= dt; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < WATER - 0.2 && p.z > EDGE) p.life = 0;
        const s = Math.min(1, p.life * 2); _m.compose(_p.set(p.x, p.y, p.z), _q.identity(), _s.set(s, s, s)); parts.setMatrixAt(i, _m);
      }
      parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
      // chasing lights and a crowd that jumps when somebody makes it
      cheer = Math.max(0, cheer - dt * 0.8); flash = Math.max(0, flash - dt);
      for (let i = 0; i < NPIL; i++) { const h = ((i >> 1) * 0.07 - T * 0.35) % 1; pil.setColorAt(i, _c.setHSL((h + 1) % 1, 1, 0.55 + flash)); } pil.instanceColor.needsUpdate = true;
      for (let i = 0; i < NCR; i++) { const q = crowdP[i], j = cheer > 0 ? Math.abs(Math.sin(T * 9 + q.ph)) * 0.35 * Math.min(1, cheer) : Math.sin(T * 1.4 + q.ph) * 0.03; _m.makeTranslation(q.x, q.y + j, q.z); crowd.setMatrixAt(i, _m);
        if (i % 2 === (i >> 1) % 2 && (i >> 1) < NCR / 2) { const a = Math.sin(T * (cheer > 0 ? 9 : 2.4) + q.ph) * 0.6; _m.makeRotationZ(a); _m.setPosition(q.x + 0.25, q.y + j + 0.55, q.z + 0.1); sticks.setMatrixAt(i >> 1, _m); } } crowd.instanceMatrix.needsUpdate = sticks.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NBM; i++) { _q.setFromEuler(_e.set(-0.25 + Math.sin(T * 0.5 + i * 2) * 0.25, 0, Math.sin(T * 0.7 + i * 1.7) * 0.5)); _m.compose(_p.set((i - 1.5) * W2 / 3.4, 9, -25), _q, _s.set(1, 1, 1)); beams.setMatrixAt(i, _m); } beams.instanceMatrix.needsUpdate = true;
      // the camera: behind the crew, high enough to see every lane and the pool, a little push when a wall is close
      if (camera.aspect !== seen) setCamera();
      const near = walls.find(w => !w.hit), push = near ? Math.max(0, 1 - (-near.z) / Z0) * 0.6 : 0;
      shake = Math.max(0, shake - dt * 1.5); const sx = (Math.random() - 0.5) * shake * 0.3, sy = (Math.random() - 0.5) * shake * 0.3;
      camera.position.set(Math.sin(T * 0.25) * 0.4 + sx, camY + sy, camZ - push); camera.lookAt(0, camL, -5 - push * 2);
    };
    G.dispose = () => { dropAll(); PANEL.length = 0; for (const c of C) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};

// merge plain box geometries into one (no attribute differences, so a straight copy)
function mergeGeo(geos) {
  let np = 0, ni = 0; for (const g of geos) { np += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(np * 3), nor = new Float32Array(np * 3), idx = new Uint32Array(ni); let po = 0, io = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, po * 3); nor.set(g.attributes.normal.array, po * 3); const ix = g.index ? g.index.array : null, c = g.attributes.position.count; if (ix) for (let i = 0; i < ix.length; i++) idx[io++] = ix[i] + po; else for (let i = 0; i < c; i++) idx[io++] = i + po; po += c; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
