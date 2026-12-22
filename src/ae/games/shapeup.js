// ---------- SHAPE UP: a neon game show. A wall with a hole slides at you. Be the shape of the hole. ----------
// Third person, behind the crew. Everyone stands in a lane on a glossy stage over a pool; walls come down the stage with
// a hole cut in every lane. The phone is four big buttons, one a pose: REACH, STAR, SQUAT, PLANE. The hole's neon rim is
// the colour of the pose that fits it (the buttons wear the same colours). Wrong pose, or no pose, and the wall sweeps you
// into the pool. Walls speed up; from the third wall every lane gets its own hole; later walls come in pairs.
// Three rounds. Last one dry wins the round. Rules and numbers live in shapeup-logic.js. No physics engine.
import * as THREE from 'three';
import { P, bake } from '../chars.js';
import { rng } from '../rng.js';
import { POSES, Z0, MAXW, speedOf, gapOf, planRound, fits, roundOver, botRoll, botPose, tally, holeOf } from './shapeup-logic.js';

const PI = Math.PI, LANE = 2.0, CS = 0.85, WH = 3.0, WD = 0.32, EDGE = 1.6, POOL1 = 5.0, WATER = -0.5, HIT = -0.12, SINK = 0.55;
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
  many: k => [`${k} IN THE POOL`, `A ${k}-PERSON SPLASH`, `THE WALL TOOK ${k}`],
  pair: ['TWO IN A ROW', 'DOUBLE WALL', 'AND ANOTHER ONE'],
  fast: ['FASTER', 'PICK IT UP', 'NO TIME TO THINK'],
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
    const INTRO = TEST ? 1 : 3.4, OVER = TEST ? 1.2 : 3.4, SPAN = n * LANE, HALF = SPAN / 2, laneX = i => (i - (n - 1) / 2) * LANE;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0420); scene.fog = new THREE.Fog(0x0b0420, 34, 64);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 120); let sign = null; // (the show's sign over the arch)
    scene.add(new THREE.HemisphereLight(0xc4b4ff, 0x1a0b33, 1.15));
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
      const zA = EDGE - STAGE_L + 1.2, arch = [new THREE.BoxGeometry(0.5, 6, 0.5).translate(-W2 / 2, 3, zA), new THREE.BoxGeometry(0.5, 6, 0.5).translate(W2 / 2, 3, zA), new THREE.BoxGeometry(W2 + 0.5, 0.5, 0.5).translate(0, 6, zA)];
      scene.add(new THREE.Mesh(keep(mergeGeo(arch)), keep(new THREE.MeshBasicMaterial({ color: 0xff4fd8 })))); arch.forEach(g => g.dispose());
      const logo = canvasTex(512, 160, (x, w, h) => { x.fillStyle = '#12051f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3fd8ff'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); x.textAlign = 'center'; x.font = '900 92px Oxanium, system-ui, sans-serif'; x.fillStyle = '#ff4fd8'; x.shadowColor = '#ff4fd8'; x.shadowBlur = 18; x.fillText('SHAPE', w * 0.38, 112); x.fillStyle = '#ffe14a'; x.shadowColor = '#ffe14a'; x.fillText('UP', w * 0.8, 112); });
      // (on the arch's top beam: hung over it, the top of the TV cut it in half in every shot)
      const LW = Math.min(W2 - 1, 5.4), scr = new THREE.Mesh(keep(new THREE.PlaneGeometry(LW, LW * 160 / 512)), keep(new THREE.MeshBasicMaterial({ map: logo, fog: false })));
      scr.position.set(0, 6.05, zA + 0.3); scene.add(scr); sign = scr;
    }
    // light pillars down both sides (chasing colours) and a dark crowd behind them: two instanced meshes
    const NPIL = 2 * Math.ceil(STAGE_L / 2.4), pil = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.28, 2.6, 0.28)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NPIL);
    const _m = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
    for (let i = 0; i < NPIL; i++) { const side = i % 2 ? 1 : -1, z = EDGE - 1 - Math.floor(i / 2) * 2.4; _m.makeTranslation(side * (W2 / 2 + 0.6), 1.3, z); pil.setMatrixAt(i, _m); pil.setColorAt(i, _c.set(0xffffff)); }
    scene.add(pil);
    const NCR = 60, crowd = new THREE.InstancedMesh(keep(new THREE.CapsuleGeometry(0.3, 0.6, 3, 8)), keep(new THREE.MeshStandardMaterial({ color: 0x2a1850, roughness: 0.9 })), NCR), crowdP = [];
    for (let i = 0; i < NCR; i++) { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) % 3, z = EDGE + 1 - Math.floor(i / 6) * 2.6 - (row % 2) * 1.3; crowdP.push({ x: side * (W2 / 2 + 2.2 + row * 1.1), y: 0.6 + row * 0.6, z, ph: Math.random() * 9 }); }
    scene.add(crowd); let cheer = 0;

    // ----- sparks: splash drops and confetti, one instanced mesh -----
    const NP = 260, parts = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.07, 6, 4)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NP), pl = [];
    for (let i = 0; i < NP; i++) parts.setColorAt(i, _c.set(0xffffff)); parts.frustumCulled = false; scene.add(parts); let pi = 0;
    const spark = (x, y, z, vx, vy, vz, col, life = 1.2) => { const p = pl[pi] || (pl[pi] = {}); Object.assign(p, { x, y, z, vx, vy, vz, life, col }); parts.setColorAt(pi, _c.set(col)); pi = (pi + 1) % NP; };
    const splashAt = (x, z, k = 1) => { for (let i = 0; i < 26 * k; i++) { const a = Math.random() * PI * 2, s = 0.8 + Math.random() * 2.2; spark(x, WATER + 0.1, z, Math.cos(a) * s, 3 + Math.random() * 4.5 * k, Math.sin(a) * s, Math.random() < 0.7 ? 0x9fe4ff : 0xffffff, 1.4); } };
    const confetti = (x, z, k = 30) => { for (let i = 0; i < k; i++) spark(x + (Math.random() - 0.5) * 2, 3.2 + Math.random(), z + (Math.random() - 0.5), (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, WALL_COLS[i % WALL_COLS.length], 2); };

    // ----- the contestants -----
    const padM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })), pads = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.5, 0.66, 28)), padM, Math.max(1, n));
    const C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.8 }); tag.position.y = ch.height + 0.55; ch.root.add(tag); scene.add(ch.root);
      _m.compose(_p.set(laneX(i), 0.02, 0), _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -PI / 2), _s.set(1, 1, 1)); pads.setMatrixAt(i, _m); pads.setColorAt(i, _c.set(ctx.color(seat)));
      const kids = ch.body.children; // the skeleton: [torso, head, left arm, right arm, left leg, right leg]
      return { seat, i, ch, head: kids[1], arms: [kids[2], kids[3]], legs: [kids[4], kids[5]], x: laneX(i), y: 0, z: 0, vy: 0, vz: 0, pose: -1, held: 0, st: 'dry', wall: null, rig: { aZ: 0.12, aX: 0, lZ: 0, lean: 0, hX: 0 },
        wins: 0, cleared: 0, falls: 0, firsts: 0, cd: 0, roll: null, rollW: null, wet: 0, bcd: 1 + Math.random() * 3 };
    });
    scene.add(pads);

    // ----- the walls: one extruded shape a wall (the outline and every lane's hole), its rim lit in the colour of each hole's pose -----
    const tile = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#e4dcf2'; x.beginPath(); x.arc(16, 16, 9, 0, PI * 2); x.arc(48, 48, 9, 0, PI * 2); x.fill(); }, [1, 1]);
    const capM = keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: tile, roughness: 0.5, emissive: 0x241a33 }));
    const rimM = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    const POSE_C = POSES.map(p => new THREE.Color(p.color));
    { // a hidden stand-in with the walls' materials and kind of shape, so their shaders are made as the game comes up, not as the first wall rolls in
      const g = keep(new THREE.BufferGeometry()); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
      g.addGroup(0, 3, 0); g.addGroup(0, 3, 1); const d = new THREE.Mesh(g, [capM, rimM]); d.visible = false; d.castShadow = L.sh; scene.add(d);
    }
    let walls = [], wallN = 0;
    function makeWall(poses, z, v, second = false) {
      // a panel a lane, each with its hole, all in one mesh: every lid first (the tile material), then every side (the glowing rims)
      const lids = [], sides = [];
      poses.forEach((p, j) => {
        const x0 = laneX(j) - LANE / 2, x1 = x0 + LANE, sh = new THREE.Shape(), path = new THREE.Path(), pts = holeOf(p, { hip: C[j].ch.hip, arm: C[j].ch.armLen, s: CS, half: LANE / 2 });
        sh.moveTo(x0, -0.6); sh.lineTo(x1, -0.6); sh.lineTo(x1, WH); sh.lineTo(x0, WH); sh.lineTo(x0, -0.6);
        pts.forEach(([x, y], k) => (k ? path.lineTo(x + laneX(j), y + 0.02) : path.moveTo(x + laneX(j), y + 0.02))); path.closePath(); sh.holes.push(path);
        const g = new THREE.ExtrudeGeometry(sh, { depth: WD, bevelEnabled: false, curveSegments: 6 }), lid = g.groups.find(q => q.materialIndex === 0), side = g.groups.find(q => q.materialIndex === 1);
        lids.push([g, lid, POSE_C[p], 0.72]); sides.push([g, side, POSE_C[p], 1.25]);
      });
      const all = [...lids, ...sides], count = all.reduce((a, [, q]) => a + q.count, 0), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
      let o = 0; const cc = new THREE.Color();
      for (const [g, q, c, k] of all) {
        const P0 = g.attributes.position.array, N0 = g.attributes.normal.array, U0 = g.attributes.uv.array; cc.copy(c).multiplyScalar(k);
        pos.set(P0.subarray(q.start * 3, (q.start + q.count) * 3), o * 3); nor.set(N0.subarray(q.start * 3, (q.start + q.count) * 3), o * 3); uv.set(U0.subarray(q.start * 2, (q.start + q.count) * 2), o * 2);
        for (let i = 0; i < q.count; i++) { col[(o + i) * 3] = cc.r; col[(o + i) * 3 + 1] = cc.g; col[(o + i) * 3 + 2] = cc.b; }
        o += q.count;
      }
      for (const [g] of lids) g.dispose();
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const nl = lids.reduce((a, [, q]) => a + q.count, 0); geo.addGroup(0, nl, 0); geo.addGroup(nl, count - nl, 1);
      const mesh = new THREE.Mesh(geo, [capM, rimM]); mesh.castShadow = L.sh; mesh.position.z = z - WD;
      scene.add(mesh); wallN++;
      const w = { mesh, poses: poses.slice(), z, v, y: 0, hit: false, second, gone: false }; walls.push(w); return w;
    }
    function dropWall(w) { scene.remove(w.mesh); w.mesh.geometry.dispose(); w.gone = true; }

    // ----- the TV: game show graphics -----
    hud.innerHTML = `<div class="su-round"></div><div class="su-wall"><span></span><div class="su-speed"><i></i></div></div>
      <div class="su-keys">${POSES.map(p => `<span style="--pc:${p.color}">${p.label}</span>`).join('')}</div>
      <div class="su-roster">${C.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${esc(c.seat.name)}</em><b></b></span>`).join('')}</div><div class="su-say"></div>`;
    const el = { round: hud.querySelector('.su-round'), wall: hud.querySelector('.su-wall span'), speed: hud.querySelector('.su-speed i'), say: hud.querySelector('.su-say'), roster: [...hud.querySelectorAll('.su-roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const roster = () => el.roster.forEach((e, i) => { const c = C[i]; e.classList.toggle('out', c.st !== 'dry'); e.querySelector('b').textContent = `${c.cleared}${c.wins ? ' ' + '★'.repeat(c.wins) : ''}${c.st !== 'dry' ? ' 💦' : ''}`; });

    // ----- phones -----
    const poseScreen = c => ctx.screen(c.seat, { kind: 'pick', title: 'STRIKE A POSE', body: 'Match the hole in your lane. Its rim is the colour of the pose.', cols: 2, sel: c.pose >= 0 ? POSES[c.pose].id : undefined, options: POSES.map(p => ({ id: p.id, label: p.label, sub: p.sub, color: p.color })) });
    const poolScreen = c => ctx.screen(c.seat, { kind: 'pick', title: 'SPLASH!', body: 'You are in the pool. Soak the ones still dry.', keep: true, options: [{ id: 'splash', label: 'SPLASH', sub: 'it changes nothing. it feels great.', color: '#3FD8FF' }] });
    function setPose(c, p) { if (c.st !== 'dry' || p === c.pose || p < 0 || p >= POSES.length) return; c.pose = p; c.held = 0; c.ch.st.squash = 0.35; if (!c.seat.bot) ctx.tone({ type: 'square', f0: 380 + p * 140, f1: 520 + p * 140, dur: 0.06, vol: 0.035 }); }
    function splash(c) {
      if (c.st !== 'pool' || c.cd > 0) return; c.cd = 1.6; const dry = C.filter(o => o.st === 'dry'); if (!dry.length) return; const t = dry[Math.floor(Math.random() * dry.length)];
      for (let k = 0; k < 22; k++) { const f = Math.random(); spark(c.x, WATER + 0.3, c.z, (t.x - c.x) * (0.9 + f * 0.3) / 1.1, 6.5 + Math.random() * 1.5, (t.z - c.z) * (0.9 + f * 0.3) / 1.1, 0x9fe4ff, 1.3); }
      t.wet = 1.2; ctx.noise({ dur: 0.25, vol: 0.06, f: 1400 }); if (Math.random() < 0.5) say(pickOf(SAY.splash(c.seat.name, t.seat.name)));
    }

    // ----- the show -----
    let T = 0, phase = 'intro', pt = INTRO, round = 0, k = 0, plan = [], set = null, setT = 0, firstFell = null, rounds = [], shake = 0, flash = 0;
    const G = { scene, camera, done: false, results: [], headline: '', C, get sign() { return sign; }, get walls() { return walls; }, get phase() { return phase; }, get round() { return round; }, get k() { return k; }, get rounds() { return rounds; } };
    function startRound() {
      round++; k = 0; plan = planRound(round, n, seed); phase = 'intro'; pt = INTRO; set = null; firstFell = null;
      for (const w of walls) dropWall(w); walls = [];
      for (const c of C) { Object.assign(c, { x: laneX(c.i), y: 0, z: 0, vy: 0, vz: 0, pose: -1, held: 0, st: 'dry', wall: null, roll: null, rollW: null }); c.ch.st.move = 'stand'; c.ch.st.spin = 0; poseScreen(c); ctx.status(c.seat, { msg: `ROUND ${round} OF ${ROUNDS}` }); }
      roster(); el.round.textContent = `ROUND ${round} / ${ROUNDS}`; el.wall.textContent = 'GET READY';
      ctx.banner(`ROUND ${round}`, round === 1 ? 'strike a pose on your phone' : 'everybody out of the pool', TEST ? 0.8 : 2.4);
    }
    function spawnSet(custom) {
      const p = custom || plan[Math.min(k, plan.length - 1)], v = custom ? custom.v : speedOf(round, k, MUL), z = custom ? custom.z : -Z0;
      for (const w of walls) dropWall(w); walls = [];
      const a = makeWall(p.a, z, v), b = p.b ? makeWall(p.b, z - gapOf(v), v, true) : null;
      set = { walls: b ? [a, b] : [a], fell: [], k }; setT = 0;
      el.wall.textContent = `WALL ${k + 1}${b ? ' · DOUBLE' : ''}`; el.speed.style.width = Math.min(100, v / 10.5 * 100) + '%';
      snd('su-whoosh', 'click', 0.45); ctx.tone({ type: 'sawtooth', f0: 220, f1: 330, dur: 0.25, vol: 0.06 });
      if (b) say(pickOf(SAY.pair)); else if (k === 0) say(pickOf(SAY.start)); else if (k === 4 || k === 8) say(pickOf(SAY.fast));
    }
    function hitWall(w) {
      w.hit = true; let passed = 0; const fell = [];
      for (const c of C) {
        if (c.st !== 'dry') continue;
        if (fits(c.pose, w.poses[c.i], c.held)) { c.cleared++; passed++; spark(c.x, 2.2, 0.2, 0, 2, 1, POSES[c.pose].color, 0.6); }
        else { c.st = 'swept'; c.wall = w; c.falls++; fell.push(c); set.fell.push(c); ctx.vibrate(c.seat, 400); poolScreen(c); ctx.status(c.seat, { msg: 'IN THE POOL' }); }
      }
      if (fell.length) { shake = 0.5; snd('su-thud', 'thud', 0.8); say(fell.length === 1 ? pickOf(SAY.fell(fell[0].seat.name)) : pickOf(SAY.many(fell.length))); }
      if (passed) { cheer = 1; flash = 0.25; snd('su-ding', 'ding', 0.5); if (!fell.length) say(pickOf(SAY.clean)); ctx.noise({ dur: 0.6, vol: 0.05, f: 2600 }); }
      roster();
    }
    function settle() { // a wall (or a pair) is done and everybody it swept is in the water
      const dry = C.filter(c => c.st === 'dry'), fell = set.fell;
      if (!firstFell && fell.length) firstFell = fell.slice();
      const r = roundOver({ dry, fell, n, k: k + 1 >= WALLS ? MAXW - 1 : k });
      set = null;
      if (r.over) endRound(r.won); else { k++; setT = 0; phase = 'gap'; pt = TEST ? 0.3 : 0.7; }
    }
    function endRound(won) {
      phase = 'over'; pt = OVER; for (const w of walls) dropWall(w); walls = [];
      rounds.push({ first: (firstFell || []).map(c => c.seat.uid), won: won.map(c => c.seat.uid) });
      for (const c of won) { c.wins++; if (c.st === 'dry') c.ch.st.move = 'cheer'; confetti(c.x, c.z); }
      for (const c of C) if (c.st === 'dry') { c.pose = -1; }
      const firstNames = (firstFell || []).map(c => c.seat.name);
      ctx.banner(won.length ? `${won.map(c => c.seat.name).join(' & ')} ${won.some(c => c.st === 'dry') ? 'STAYED DRY' : 'LASTED LONGEST'}` : 'EVERYBODY SWAM', firstNames.length && n > 1 ? (firstNames.length <= 2 ? `${firstNames.join(' & ')} hit the water first: drink` : `${firstNames.length} hit the water first: they drink`) : '', OVER);
      snd('su-win', 'ding', 0.8); cheer = 1.6; roster();
      for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: won.includes(c) ? 'LAST ONE DRY' : c.st === 'dry' ? 'Still dry' : 'Soaked', body: (firstFell || []).includes(c) && n > 1 ? 'First in the pool. Drink.' : won.includes(c) ? 'Take a bow.' : 'Towel off.' });
    }
    function finish() {
      const ids = C.map(c => c.seat.uid), t = tally(ids, rounds, Object.fromEntries(C.map(c => [c.seat.uid, c.cleared])));
      G.results = C.map(c => { const r = t[c.seat.uid]; return { id: c.seat.uid, take: n > 1 ? r.take : 0, give: r.give, win: r.win, note: r.win ? `Last one dry ${r.wins}× · ${c.cleared} walls` : r.firsts ? `First in the pool ${r.firsts}×` : `${c.cleared} walls cleared` }; });
      const top = C.filter(c => t[c.seat.uid].win);
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'were' : 'was'} the shape of every hole` : 'The pool won';
      G.done = true;
    }

    // ----- bots: they see the hole coming and react, a bit late and a bit wrong as the walls speed up -----
    function bot(c) {
      if (c.st === 'pool') { c.bcd -= 1 / 60; if (c.bcd <= 0) { c.bcd = 2 + Math.random() * 4; splash(c); } return; }
      if (c.st !== 'dry') return;
      if (phase === 'intro') { if (c.pose < 0 && pt < INTRO * 0.6) setPose(c, Math.floor(Math.random() * POSES.length)); return; }
      const w = walls.find(w => !w.hit); if (!w) return;
      if (c.rollW !== w) { c.rollW = w; c.roll = botRoll(set ? set.k : k, w.second, Math.random); }
      const p = botPose(w.poses[c.i], (HIT - w.z) / w.v, c.roll); if (p >= 0) setPose(c, p);
    }

    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (!c) return; if (id === 'splash') splash(c); else if (phase !== 'over') setPose(c, POSES.findIndex(p => p.id === id)); };
    // test hooks
    G.setPose = (i, p) => { const c = C[i]; if (c) { setPose(c, p); c.held = 1; } };
    G.wall = (poses, z = -6, v = 5, b = null) => { if (phase === 'over') return; phase = 'play'; spawnSet({ a: poses, b, z, v }); };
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
    G.update = dt => {
      T += dt; pt -= dt; waterTex.offset.set(T * 0.03, T * 0.05);
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'play'; spawnSet(); ctx.banner('GO', '', 0.7); }
      else if (phase === 'gap' && pt <= 0) { phase = 'play'; spawnSet(); }
      else if (phase === 'over' && pt <= 0) { if (round >= ROUNDS) { if (!G.done) finish(); } else startRound(); }
      for (const c of C) if (c.seat.bot) bot(c);
      // the walls slide down the stage, pass the contestants, then drop into a slot at the front
      for (const w of walls) {
        if (w.gone) continue; w.z += w.v * dt;
        if (!w.hit && w.z >= HIT) hitWall(w);
        if (w.z > SINK) { w.z = SINK; w.vy = (w.vy || 0) + 30 * dt; w.y -= w.vy * dt; } // it drops straight down into a slot at the front of the stage
        w.mesh.position.set(0, w.y, w.z - WD);
        if (w.y < -3.6) dropWall(w);
      }
      walls = walls.filter(w => !w.gone);
      if (set && phase === 'play') { setT += dt; if (set.walls.every(w => w.gone) && !C.some(c => c.st === 'swept' || c.st === 'fly')) settle(); }
      // contestants
      for (const c of C) {
        c.held += dt; c.cd -= dt; c.wet = Math.max(0, c.wet - dt);
        if (c.st === 'dry') { c.ch.st.move = phase === 'over' && c.wins && c.ch.st.move === 'cheer' ? 'cheer' : 'stand'; c.ch.update(T, dt); if (c.ch.st.move !== 'cheer') poseBody(c, dt); }
        else if (c.st === 'swept') { // carried on the front of the wall until it sinks, then off the edge
          const w = c.wall; c.z = Math.max(c.z, (w ? w.z : c.z) + 0.2); c.ch.st.move = 'tumble'; c.ch.update(T, dt);
          if (!w || w.gone || w.z > SINK - 0.15) { c.st = 'fly'; c.vz = 2.6 + Math.random() * 1.2; c.vy = 4.4 + Math.random(); c.wall = null; }
        } else if (c.st === 'fly') {
          c.vy -= 14 * dt; c.y += c.vy * dt; c.z = Math.min(POOL1 - 0.7, c.z + c.vz * dt); c.ch.st.move = 'tumble'; c.ch.st.spin -= dt * 7; c.ch.update(T, dt);
          if (c.z > EDGE + 0.4 && c.y < WATER - c.ch.hip * CS * 0.6) { c.st = 'pool'; c.ch.st.spin = 0; splashAt(c.x, c.z); ctx.noise({ dur: 0.5, vol: 0.14, f: 900 }); roster(); }
        } else if (c.st === 'pool') { c.y = WATER - (c.ch.hip + 0.3) * CS + Math.sin(T * 2.4 + c.i) * 0.05; c.ch.st.move = 'panic'; c.ch.update(T, dt); }
        c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.y = PI; // facing the wall, back to the camera
      }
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
      for (let i = 0; i < NCR; i++) { const q = crowdP[i], j = cheer > 0 ? Math.abs(Math.sin(T * 9 + q.ph)) * 0.35 * Math.min(1, cheer) : Math.sin(T * 1.4 + q.ph) * 0.03; _m.makeTranslation(q.x, q.y + j, q.z); crowd.setMatrixAt(i, _m); } crowd.instanceMatrix.needsUpdate = true;
      // the camera: behind the crew, high enough to see every lane and the pool, a little push when a wall is close
      const aspect = Math.max(0.6, camera.aspect), hf = 2 * Math.atan(Math.tan(camera.fov * PI / 360) * aspect), need = Math.max(10, (HALF + 1.4) / Math.tan(hf / 2));
      const near = walls.find(w => !w.hit), push = near ? Math.max(0, 1 - (-near.z) / Z0) * 0.6 : 0;
      shake = Math.max(0, shake - dt * 1.5); const sx = (Math.random() - 0.5) * shake * 0.3, sy = (Math.random() - 0.5) * shake * 0.3;
      camera.position.set(Math.sin(T * 0.25) * 0.4 + sx, 3.4 + need * 0.34 + sy, need + 2.2 - push); camera.lookAt(0, 0.4, -5 - push * 2);
    };
    G.dispose = () => { for (const w of walls) dropWall(w); walls = []; for (const c of C) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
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
