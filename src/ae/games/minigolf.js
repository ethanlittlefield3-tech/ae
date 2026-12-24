// ---------- MINI GOLF CHAOS: crazy holes on a tiny diorama, and everybody putts at the same time ----------
// The TV shows the whole hole from above at an angle (an orthographic camera, like a model on a table). Every friend has a
// ball and a little golfer. The stick aims, holding the button winds up the putt (the arrow grows and shrinks), letting go
// hits it; dots on the grass show the way it will roll. Nobody waits for a turn, so balls knock each other into the pond, the
// lava, the windmill and the gator. Whoever is in gets one GUST a hole: aim it, press, and it blows every ball still out there.
// The rules and the physics are in minigolf-course.js (no THREE there: the logic test plays it in node).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { HOLES, R, CUP, GUST, makeHole, step, putt, canPutt, think, trace, gust, field, goodMoment, heightAt, gatorOpen, batAt, trainAt, speed } from './minigolf-course.js';

const PI = Math.PI, MAXS = 8, YAW = -0.28, EL = 0.8, BIG = 0.98, BR = R * 1.35; // BIG: how large a golfer stands; BR: a ball as drawn
const SWEEP = 1.25; // seconds from nothing to full power (and as long back again)
// what each hole is made of: the two greens (or not greens) of its felt, and its rails
const LOOK = {
  windmill: { felt: ['#3FB35A', '#47BF62'], rail: 0xf4f1e8 }, volcano: { felt: ['#5E9C4A', '#69A852'], rail: 0xc93a32 }, gator: { felt: ['#3C9C63', '#45A86D'], rail: 0x7a4a2a },
  pinball: { felt: ['#4B3A93', '#5544A3'], rail: 0xffc83a }, train: { felt: ['#B9A24C', '#C4AD57'], rail: 0x8a4b2c, sand: 0x94713c },
};
let bag = []; // the holes not played yet tonight: three out of five a game, and the next game gets the others first
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const SAY = {
  water: (v, k) => k ? [`${k} PUT ${v} IN THE POND`, `${k} DROWNED ${v}'S BALL`, `SPLASH. THANKS, ${k}`] : [`${v} FOUND THE WATER`, `${v}: SPLASH`, `${v} IS FISHING NOW`],
  lava: (v, k) => k ? [`${k} SENT ${v} INTO THE LAVA`, `${k} SACRIFICED ${v} TO THE VOLCANO`] : [`${v} MELTED`, `${v} FED THE VOLCANO`, `${v}: TOO HOT`],
  whack: (v, k) => k ? [`${k} KNOCKED ${v} INTO THE WINDMILL`, `${k} FED ${v} TO THE WINDMILL`] : [`THE WINDMILL SAYS NO, ${v}`, `${v} GOT WHACKED`, `${v} vs THE WINDMILL: 0-1`],
  chomp: (v, k) => k ? [`${k} FED ${v} TO THE GATOR`] : [`THE GATOR ATE ${v}'S BALL`, `CHOMP. SORRY ${v}`, `${v}: WRONG TIME, WRONG GATOR`],
  train: (v, k) => k ? [`${k} PUT ${v} ON THE RAILS`, `${k} TIED ${v} TO THE TRACKS`] : [`${v} MISSED THE TRAIN. IT DIDN'T MISS`, `${v} GOT RAILROADED`, `MIND THE GAP, ${v}`],
  sink: (v, n) => n === 1 ? [`${v}: HOLE IN ONE!!`] : [`${v} IS IN WITH ${n}`, `${v} SINKS IT (${n})`],
};
const scoreWord = (s, par) => s === 1 ? 'ACE' : ['ALBATROSS', 'EAGLE', 'BIRDIE', 'PAR', 'BOGEY', 'DOUBLE', 'TRIPLE'][Math.max(0, Math.min(6, s - par + 3))];

export default {
  id: 'minigolf', title: 'MINI GOLF CHAOS', color: '#5BE37D', phoneBg: '#0B1A10', music: 'fishing', musicVol: 0.4,
  tagline: 'Three holes. Seven balls. Nobody waits their turn.',
  tags: ['Mini golf', 'Everyone at once', '3 holes'],
  story: 'Mini golf, but everyone plays at the same time.',
  how: ['Aim with the stick. Hold PUTT for more power. Let go to hit.', 'No turns. Hit again as soon as your ball stops.', 'Knock friends into water, lava or the gator. Stay out yourself: it adds a hit.', 'Your ball is in? GUST blows the other balls away, once.'],
  phone: 'Stick: aim\nPUTT: hold, then let go to hit\nIn the hole: GUST blows the other balls',
  drinks: 'Worst on a hole: drink 1. Winner: hand out 2. Knock a friend into trouble: hand out 1. Hole in one: 3.',
  wins: 'Use the fewest hits.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L();
    const NH = Math.max(1, Math.min(HOLES.length, ctx.opt('mgholes', 3))), FIRST = Math.max(0, Math.min(HOLES.length, ctx.opt('mghole', 0))), TLIM = ctx.opt('mgt', 0);
    const draw = () => { if (!bag.length) bag = HOLES.map((_, k) => k).sort(() => Math.random() - 0.5); return bag.pop(); };
    const order = []; for (let k = 0; order.length < NH; k++) { const h = HOLES[FIRST || ctx.test ? (Math.max(0, FIRST - 1) + k) % HOLES.length : draw()]; if (!order.includes(h)) order.push(h); }
    const scene = new THREE.Scene(); const own = [], keep = o => { own.push(o); return o; };
    { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#62B8F0'); g.addColorStop(0.62, '#BFE6F2'); g.addColorStop(1, '#FFD9A6'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; }
    const camera = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x5a7a4a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.1); sun.position.set(-7, 16, 9); sun.castShadow = L0.sh; sun.shadow.mapSize.set(L0.map, L0.map);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    if (!ctx.test) for (const [nm, f] of [['mg-putt', 'kenney-impact/impactGeneric_light_002.ogg'], ['mg-clack', 'kenney-impact/impactPlate_light_001.ogg'], ['mg-cup', 'kenney-interface/drop_002.ogg'], ['mg-whack', 'kenney-impact/impactWood_heavy_001.ogg'], ['mg-chomp', 'kenney-impact/impactPunch_heavy_002.ogg'], ['mg-ace', 'kenney-jingles/jingles_PIZZI10.ogg'], ['mg-bump', 'kenney-impact/impactBell_heavy_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, vol = 0.7, rate = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, vol, rate);

    // ----- shared pieces: balls (one instanced mesh), arrows, golfers, splash rings -----
    // (a dark stripe round each ball, so that one can see it roll)
    const ballT = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#8d8d96'; x.fillRect(0, 13, 64, 6); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const ballM = keep(new THREE.MeshStandardMaterial({ map: ballT, roughness: 0.3 }));
    const balls = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(BR, 18, 14)), ballM, n); balls.castShadow = true; balls.frustumCulled = false; scene.add(balls);
    const arrowG = (() => { const s = new THREE.Shape(); s.moveTo(0.3, -0.07); s.lineTo(0.82, -0.07); s.lineTo(0.82, -0.18); s.lineTo(1, 0); s.lineTo(0.82, 0.18); s.lineTo(0.82, 0.07); s.lineTo(0.3, 0.07); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(-PI / 2); return keep(g); })();
    const putterOf = () => bake(Gp(P(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), 0xc9ced6, [0, -0.45, 0]), P(new THREE.BoxGeometry(0.1, 0.09, 0.3), 0x2a2e36, [0, -0.9, 0.08]), P(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 6), 0x1a1a1a, [0, -0.02, 0])), [], { shadows: false });
    const Cs = players.map((seat, i) => {
      const col = new THREE.Color(ctx.color(seat)); balls.setColorAt(i, col);
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }); ch.root.scale.setScalar(BIG); ch.hold(putterOf()); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.9 }); tag.position.y = ch.height + 0.42; ch.root.add(tag);
      const arrow = new THREE.Mesh(arrowG, keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }))); arrow.renderOrder = 2; arrow.visible = false; scene.add(arrow);
      return { seat, i, ch, tag, arrow, col, ang: 0, charge: -1, pow: 0, swing: 0, gx: 0, gz: 0, side: 1, drop: 0, sinkT: 0, was: false, held: false, gust: 0, gustT: 0, q: new THREE.Quaternion(), px: 0, pz: 0, tT: 0, tI: 0, col2: new THREE.Color(ctx.color(seat)).lerp(new THREE.Color(0xffffff), 0.35), total: 0, scores: [], aces: 0, knocks: 0, dunks: 0, worst: 0, done: false, bot: null, wait: 1, lastMsg: '' };
    });
    balls.instanceColor.needsUpdate = true;
    const fx = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.2, 0.32, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); m.rotation.x = -PI / 2; m.visible = false; m.userData.t = 0; scene.add(m); return m; });
    // three swarms, one draw call each: the dots that show a putt's way, the streak behind a fast ball, and flying bits (drops, sparks, confetti)
    const _o = new THREE.Object3D(), _c = new THREE.Color(), disc = keep(new THREE.CircleGeometry(1, 14)); disc.rotateX(-PI / 2);
    const swarm = (geo, mat, k) => { const m = new THREE.InstancedMesh(geo, keep(mat), k); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); _o.scale.setScalar(0); _o.updateMatrix(); for (let i = 0; i < k; i++) { m.setMatrixAt(i, _o.matrix); m.setColorAt(i, _c.set(0xffffff)); } scene.add(m); return m; };
    const DOTS = 22, dots = swarm(disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false }), n * DOTS), way = new Float32Array(DOTS * 2); dots.renderOrder = 2;
    const TRL = 16, trail = swarm(disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }), n * TRL), tr = Array.from({ length: n * TRL }, () => ({ x: 0, z: 0, y: 0, t: 0 })); trail.renderOrder = 1;
    const BITS = 90, bits = swarm(keep(new THREE.BoxGeometry(1, 1, 1)), new THREE.MeshBasicMaterial(), BITS), bt = Array.from({ length: BITS }, () => ({ t: 0 })); let btI = 0, bitsOn = false;
    const spray = (x, y, z, cols, k = 14, up = 5, out = 2.4, size = 0.1) => { for (let q = 0; q < k; q++) { const i = btI++ % BITS, a = Math.random() * PI * 2, v = out * (0.3 + Math.random() * 0.7); bt[i] = { t: 0.9, x, y: y + 0.1, z, vx: Math.cos(a) * v, vy: up * (0.55 + Math.random() * 0.45), vz: Math.sin(a) * v, s: size * (0.6 + Math.random() * 0.8), r: Math.random() * 6 }; bits.setColorAt(i, _c.set(cols[q % cols.length])); } bits.instanceColor.needsUpdate = true; bitsOn = true; };
    const GST = 26, wind = swarm(keep(new THREE.BoxGeometry(1, 0.03, 0.06)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }), GST), gs = { t: 0, ang: 0, p: Array.from({ length: GST }, () => [Math.random(), Math.random(), Math.random()]) }; wind.visible = false;
    let fxI = 0; const burst = (x, z, color, size = 1.6) => { const m = fx[fxI++ % fx.length]; m.position.set(x, heightAt(S.H, x, z) + 0.05, z); m.material.color.set(color); m.userData = { t: 0.55, size }; m.visible = true; };

    // ----- the HUD: a pencilled scorecard, the hole's sign, the clock, and the commentary -----
    hud.innerHTML = `<div class="sign"><b></b><span></span></div><div class="clock"></div>
      <table class="card"><thead><tr><th></th>${order.map((h, k) => `<th>${k + 1}</th>`).join('')}<th>TOT</th></tr><tr class="par"><td>PAR</td>${order.map(h => `<td>${h.par}</td>`).join('')}<td>${order.reduce((a, h) => a + h.par, 0)}</td></tr></thead>
      <tbody>${Cs.map(c => `<tr style="--pc:${ctx.color(c.seat)}"><td>${c.seat.name}</td>${order.map(() => '<td></td>').join('')}<td class="tot"></td></tr>`).join('')}</tbody></table><div class="say"></div>`;
    const el = { sign: hud.querySelector('.sign b'), par: hud.querySelector('.sign span'), clock: hud.querySelector('.clock'), say: hud.querySelector('.say'), rows: [...hud.querySelectorAll('.card tbody tr')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const card = () => Cs.forEach((c, k) => { const tds = el.rows[k].children; order.forEach((h, j) => { const s = c.scores[j], live = j === hi && S && !S.balls[k].in && !c.done; tds[j + 1].textContent = s != null ? s : live ? (Math.min(MAXS, S.balls[k].strokes) || '') : ''; tds[j + 1].className = s == null ? (live ? 'live' : '') : s === 1 ? 'ace' : s < h.par ? 'under' : s > h.par + 1 ? 'over' : ''; }); tds[order.length + 1].textContent = c.total || ''; });

    // ----- building a hole: everything still is baked into a few meshes -----
    let course = null, S = null, hi = -1, bumpers = [], blades = null, jaw = null, flag = null, belt = null, spinners = [], trains = [], hole = null;
    const feltOf = ([a, b]) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 16, 0, 16, 128); } for (let i = 0; i < 500; i++) { x.fillStyle = Math.random() < 0.5 ? '#00000014' : '#ffffff18'; x.fillRect(Math.random() * 128, Math.random() * 128, 1, 2); } const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    // light lines that wander over the water, and crust that drifts on the lava
    const wavy = (base, line, w, k) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 128); x.strokeStyle = line; x.lineWidth = w; x.lineCap = 'round'; for (let i = 0; i < k; i++) { const y = (i + 0.5) * 128 / k, x0 = (i * 47) % 128, len = 30 + (i * 29) % 40; for (const o of [-128, 0, 128]) { x.beginPath(); for (let q = 0; q <= len; q += 4) x.lineTo(x0 + q + o, y + Math.sin((x0 + q) * 0.16 + i) * 3); x.stroke(); } } const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
    const waterT = wavy('#2f9fe0', '#8fd6f7', 2, 9), lavaT = wavy('#ff6a1e', '#ffc247', 6, 6);
    const waterM = keep(new THREE.MeshStandardMaterial({ map: waterT, roughness: 0.15, metalness: 0.1, emissive: 0x0a3a66, emissiveIntensity: 0.35 }));
    const lavaM = keep(new THREE.MeshBasicMaterial({ map: lavaT, side: THREE.DoubleSide }));
    const beltTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#2d3138'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#FFD23A'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 16 + 12, 2); x.lineTo(i * 16 + 4, 8); x.lineTo(i * 16 + 12, 14); x.lineTo(i * 16 + 14, 14); x.lineTo(i * 16 + 6, 8); x.lineTo(i * 16 + 14, 2); x.fill(); } const t = keep(new THREE.CanvasTexture(c)); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const bumperM = keep(new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xff2a4a, emissiveIntensity: 0.25, roughness: 0.4 }));
    // the water, the lava and the bumpers on hidden stand-ins from the start: a hole with one the first hole didn't have made its shader as it began
    { const g = keep(new THREE.RingGeometry(0.1, 0.2, 8)); for (const m of [waterM, lavaM, bumperM]) { const d = new THREE.Mesh(g, m); d.visible = false; scene.add(d); } }
    const merged = (meshes, mat, tile = 1) => { const gs = meshes.map(m => { m.updateMatrix(); const g = m.geometry.clone(); g.applyMatrix4(m.matrix); m.geometry.dispose(); return g.index ? g.toNonIndexed() : g; }); const g = keep(mergeGeometries(gs)); gs.forEach(x => x.dispose()); const me = new THREE.Mesh(g, mat); me.receiveShadow = true; if (tile !== 1) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * tile, u.getY(i) * tile); } return me; };
    const flatBox = (b, y, h = 0.02) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, h, b.z1 - b.z0)); m.position.set((b.x0 + b.x1) / 2, y, (b.z0 + b.z1) / 2); return m; };

    function build(H) {
      if (course) { scene.remove(course); course.traverse(o => { if (o.isMesh && o.geometry && !own.includes(o.geometry)) o.geometry.dispose(); if (o.isMesh && o.material && o.material.userData.mine) o.material.dispose(); }); }
      course = new THREE.Group(); scene.add(course); bumpers = []; spinners = []; trains = []; blades = jaw = flag = belt = null;
      const w = H.w, d = H.d, stat = new THREE.Group(), W = LOOK[H.id].rail;
      // the table the model sits on: a slab of dirt, a lip of rough grass, the felt
      stat.add(P(new THREE.BoxGeometry(w + 2.4, 1.4, d + 2.4), 0x7a5634, [0, -0.72, 0]), P(new THREE.BoxGeometry(w + 2.4, 0.06, d + 2.4), 0x5c9a44, [0, -0.05, 0]));
      for (let k = 0; k < 26; k++) { const side = k % 4, u = ((k * 37) % 26) / 26 - 0.5, x = side < 2 ? u * (w + 1.6) : (side === 2 ? -1 : 1) * (w / 2 + 0.75), z = side < 2 ? (side ? -1 : 1) * (d / 2 + 0.75) : u * (d + 1.6); stat.add(P(new THREE.SphereGeometry(0.28 + (k % 3) * 0.06, 8, 6), k % 5 ? 0x4f9a3c : 0xe86aa6, [x, 0.12, z], { s: [1, 0.75, 1] })); if (H.trains && H.trains.some(L => Math.abs(x - L.x) < 1.3 && Math.abs(z) > d / 2)) stat.remove(stat.children[stat.children.length - 1]); }
      // walls: a rail on each segment, posts at the ends
      for (const [x1, z1, x2, z2] of S.walls) { const len = Math.hypot(x2 - x1, z2 - z1); if (len < 0.01) continue; stat.add(P(new THREE.BoxGeometry(len + 0.22, 0.3, 0.22), W, [(x1 + x2) / 2, 0.15, (z1 + z2) / 2], { r: [0, -Math.atan2(z2 - z1, x2 - x1), 0] })); }
      // rocks and stumps (posts that do not kick)
      for (const p of H.posts) if (!p.kick) if (H.id === 'train') { const g = 0x4f8f4a; stat.add(P(new THREE.CapsuleGeometry(p.r * 0.72, 0.9, 5, 10), g, [p.x, 0.6, p.z]), P(new THREE.CapsuleGeometry(0.11, 0.3, 4, 8), g, [p.x + 0.42, 0.75, p.z]), P(new THREE.CapsuleGeometry(0.11, 0.3, 4, 8), g, [p.x - 0.42, 0.95, p.z]), P(new THREE.SphereGeometry(0.12, 8, 6), 0xff7ab8, [p.x, 1.38, p.z])); } else stat.add(H.id === 'gator' ? P(new THREE.CylinderGeometry(p.r, p.r * 1.1, 0.5, 10), 0x6b4a2e, [p.x, 0.25, p.z]) : P(new THREE.DodecahedronGeometry(p.r * 1.05), H.id === 'volcano' ? 0x3a3236 : 0x8a8a86, [p.x, p.r * 0.6, p.z], { s: [1, 0.8, 1] }));
      // sand
      for (const b of H.sand) { const m = flatBox(b, 0.012, 0.02); stat.add(P(m.geometry, LOOK[H.id].sand || 0xf0d58c, [m.position.x, m.position.y, m.position.z])); }
      // a stone rim round each pond (flat: the ball rolls over it)
      for (const b of H.water) for (const [x0, z0, x1, z1] of [[b.x0, b.z0, b.x1, b.z0], [b.x0, b.z1, b.x1, b.z1], [b.x0, b.z0, b.x0, b.z1], [b.x1, b.z0, b.x1, b.z1]]) stat.add(P(new THREE.BoxGeometry(x1 - x0 + 0.16, 0.05, z1 - z0 + 0.16), 0xb9b6a8, [(x0 + x1) / 2, 0.015, (z0 + z1) / 2]));
      // the cup's lip
      stat.add(P(new THREE.TorusGeometry(CUP + 0.02, 0.03, 6, 24), 0xffffff, [H.cup.x, heightAt(H, H.cup.x, H.cup.z) + 0.012, H.cup.z], { r: [PI / 2, 0, 0] }));
      // ----- set pieces -----
      if (H.windmill) { const { x, z, half, len, depth } = H.windmill;
        const wall = 0xf0e6cf, wood = 0x6b4426, hub = 2.45;
        for (const s of [-1, 1]) stat.add(P(new THREE.BoxGeometry(len * 2, 0.95, depth - half), 0xa89c8a, [x, 0.475, z + s * (half + depth) / 2]));
        stat.add(P(new THREE.BoxGeometry(len * 2, 0.3, half * 2), 0xa89c8a, [x, 0.8, z]), P(new THREE.CylinderGeometry(0.72, 1.12, 1.9, 8), wall, [x, 1.9, z], { r: [0, PI / 8, 0] }), P(new THREE.CylinderGeometry(0.98, 1.2, 0.12, 8), wood, [x, 1.0, z], { r: [0, PI / 8, 0] }), P(new THREE.ConeGeometry(0.98, 0.95, 8), 0xc8452f, [x, 3.3, z], { r: [0, PI / 8, 0] }), P(new THREE.SphereGeometry(0.1, 8, 6), 0xffd23a, [x, 3.82, z]));
        for (const [a, y] of [[0.5, 1.75], [PI - 0.9, 1.7], [PI / 2, 2.2]]) stat.add(P(new THREE.BoxGeometry(0.3, 0.42, 0.06), 0x6fc3ea, [x + Math.cos(a) * 0.95, y, z + Math.sin(a) * 0.95], { r: [0, PI / 2 - a, 0] }));
        stat.add(P(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), wood, [x - len + 0.05, hub, z], { r: [0, 0, PI / 2] }), P(new THREE.BoxGeometry(0.05, 0.62, half * 2 + 0.02), 0x1c1712, [x - len + 0.01, 0.31, z]), P(new THREE.BoxGeometry(0.05, 0.62, half * 2 + 0.02), 0x1c1712, [x + len - 0.01, 0.31, z]));
        for (const s of [-1, 1]) stat.add(P(new THREE.BoxGeometry(0.1, 0.72, 0.1), 0xffd23a, [x - len - 0.02, 0.36, z + s * (half + 0.03)])); stat.add(P(new THREE.BoxGeometry(0.1, 0.1, half * 2 + 0.16), 0xffd23a, [x - len - 0.02, 0.7, z]));
        const bl = new THREE.Group(); for (let k = 0; k < 4; k++) { const arm = Gp(P(new THREE.BoxGeometry(0.08, 2.3, 0.1), wood, [0, -1.15, 0]), P(new THREE.BoxGeometry(0.05, 1.6, 0.52), k % 2 ? 0xe23b3b : 0xffffff, [0, -1.45, 0.24])); for (let q = 0; q < 4; q++) arm.add(P(new THREE.BoxGeometry(0.07, 0.04, 0.52), wood, [0, -0.75 - q * 0.46, 0.24])); arm.rotation.x = k * PI / 2; bl.add(arm); }
        bl.add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 12), 0xffd23a, [0, 0, 0], { r: [0, 0, PI / 2] })); bake(bl, [], { shadows: true }); bl.position.set(x - len - 0.2, hub, z); course.add(bl); blades = bl; }
      if (H.cones.length) for (const c of H.cones) { // the volcano: a cut cone of dark rock with a felt top and glowing cracks
        stat.add(P(new THREE.CylinderGeometry(c.r0 + 0.02, c.r1, c.h, 36, 1, true), 0x5b3f35, [c.x, c.h / 2, c.z]), P(new THREE.CircleGeometry(c.r0 + 0.04, 24), 0x47bf62, [c.x, c.h + 0.003, c.z], { r: [-PI / 2, 0, 0] }));
        const slope = Math.atan2(c.h, c.r1 - c.r0); // (glowing streams down the slope: a strip built along +x, laid at its angle, then turned round the cone)
        for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2 + 0.3, l0 = 0.35 + (k * 5 % 4) * 0.12, len = 0.9 + (k * 7 % 5) * 0.2, g = new THREE.BoxGeometry(len, 0.03, 0.09 + (k % 3) * 0.05); g.rotateZ(-slope); const u = l0 + len / 2; g.translate(c.r0 + u * Math.cos(slope), c.h - u * Math.sin(slope) + 0.012, 0); g.rotateY(-a); stat.add(P(g, k % 2 ? 0xff7a2a : 0xffa53a, [c.x, 0, c.z])); }
        for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; stat.add(P(new THREE.DodecahedronGeometry(0.22 + (k % 3) * 0.08), 0x2e2628, [c.x + Math.cos(a) * 4.3, 0.12, c.z + Math.sin(a) * 4.3])); } }
      for (const r of H.rings) { // lava moat, cut at the bridges; a plank bridge over each cut
        const cuts = r.gaps.slice().sort((a, b) => a - b), segs = []; for (let k = 0; k < cuts.length; k++) { const a0 = cuts[k] + r.gap, a1 = (k + 1 < cuts.length ? cuts[k + 1] : cuts[0] + PI * 2) - r.gap; segs.push([a0, a1 - a0]); }
        const ms = segs.map(([a, len]) => { const m = new THREE.Mesh(new THREE.RingGeometry(r.r0, r.r1, 64, 1, a, len)); m.rotation.x = PI / 2; m.position.set(r.x, 0.02, r.z); return m; });
        course.add(merged(ms, lavaM, 4));
        for (const g of r.gaps) { const cx = r.x + Math.cos(g) * (r.r0 + r.r1) / 2, cz = r.z + Math.sin(g) * (r.r0 + r.r1) / 2; for (let k = -2; k <= 2; k++) stat.add(P(new THREE.BoxGeometry(r.r1 - r.r0 + 0.3, 0.05, 0.11), 0x8a5a32, [cx - Math.sin(g) * k * 0.12, 0.03, cz + Math.cos(g) * k * 0.12], { r: [0, -g, 0] })); }
      }
      if (H.gator) { const g = H.gator, G = 0x3f8f3a, D = 0x2c6a2a; // the gator: body on the far side, an open mouth facing the tee
        const B = 0x9fc46a, x = g.x, z = g.z;
        // the lower jaw is a gutter the ball rolls into, with a tongue and a row of teeth down each side; the body lies behind it
        for (const s of [-1, 1]) { stat.add(P(new THREE.BoxGeometry(2.5, 0.34, 0.8), G, [x + 1.2, 0.17, z + s * 1.0]), P(new THREE.SphereGeometry(0.42, 12, 8), G, [x + 0.05, 0.14, z + s * 1.0], { s: [0.8, 0.55, 0.95] }));
          for (let k = 0; k < 6; k++) stat.add(P(new THREE.ConeGeometry(0.085, 0.26, 5), 0xffffff, [x + 0.2 + k * 0.36, 0.45, z + s * 0.72])); }
        stat.add(P(new THREE.BoxGeometry(2.35, 0.012, 1.18), 0xe88a9a, [x + 1.2, 0.008, z]));
        stat.add(P(new THREE.SphereGeometry(1, 18, 12), G, [x + 3.3, 0.35, z], { s: [1.25, 0.95, 1.5] }), P(new THREE.SphereGeometry(1, 16, 10), B, [x + 3.2, 0.2, z], { s: [1.3, 0.6, 1.4] }));
        for (const s of [-1, 1]) stat.add(P(new THREE.CapsuleGeometry(0.24, 0.5, 5, 10), G, [x + 2.9, 0.16, z + s * 1.75], { r: [0, s * 0.5, PI / 2] }), P(new THREE.SphereGeometry(0.2, 8, 6), D, [x + 2.5, 0.12, z + s * 1.9]));
        for (let k = 0; k < 7; k++) { const u = k / 6, r = 0.62 * (1 - u) + 0.1; stat.add(P(new THREE.SphereGeometry(r, 12, 8), G, [x + 4.0 + Math.sin(u * 2.2) * 0.35, 0.25 + r * 0.2, z + 0.9 + u * 3.0]), P(new THREE.ConeGeometry(r * 0.35, r * 0.8, 4), D, [x + 4.0 + Math.sin(u * 2.2) * 0.35, 0.3 + r * 1.2, z + 0.9 + u * 3.0])); }
        for (let k = 0; k < 3; k++) stat.add(P(new THREE.ConeGeometry(0.2, 0.42, 4), D, [x + 2.9 + k * 0.45, 1.36 - k * 0.12, z]));
        // the upper jaw swings on the back of the mouth and carries the snout, the eyes and its own teeth
        const jg = new THREE.Group(), j = new THREE.Group(); j.add(P(new THREE.BoxGeometry(2.3, 0.3, 1.5), G, [-1.2, 0.2, 0]), P(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 16), G, [-2.35, 0.2, 0], { s: [0.75, 1, 1] }), P(new THREE.BoxGeometry(2.2, 0.03, 1.1), 0xc9566b, [-1.25, 0.04, 0]), P(new THREE.SphereGeometry(0.7, 14, 10), G, [-0.15, 0.3, 0], { s: [1.1, 0.7, 1.15] }));
        for (const s of [-1, 1]) { j.add(P(new THREE.SphereGeometry(0.13, 8, 6), D, [-2.62, 0.38, s * 0.3]), P(new THREE.SphereGeometry(0.3, 12, 8), G, [-0.45, 0.66, s * 0.46]), P(new THREE.SphereGeometry(0.24, 12, 8), 0xffffff, [-0.58, 0.74, s * 0.48]), P(new THREE.SphereGeometry(0.11, 8, 6), 0x111111, [-0.78, 0.78, s * 0.48]));
          for (let k = 0; k < 6; k++) j.add(P(new THREE.ConeGeometry(0.08, 0.26, 5), 0xffffff, [-0.5 - k * 0.36, -0.06, s * 0.62], { r: [PI, 0, 0] })); }
        for (let k = 0; k < 4; k++) j.add(P(new THREE.ConeGeometry(0.12, 0.22, 4), D, [-0.95 - k * 0.38, 0.43, 0]));
        bake(j, [], { shadows: true }); jg.add(j); jg.position.set(x + 2.45, 0.42, z); course.add(jg); jaw = jg; }
      // the pinball's bats: a bar on a pin
      if (H.bats) for (const b of H.bats) { const m = new THREE.Group(); m.add(P(new THREE.BoxGeometry(b.len * 2, 0.26, 0.2), 0xff4fa3, [0, 0.22, 0]), P(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 10), 0xff4fa3, [b.len, 0.22, 0]), P(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 10), 0xff4fa3, [-b.len, 0.22, 0]), P(new THREE.BoxGeometry(b.len * 1.7, 0.02, 0.08), 0xffffff, [0, 0.355, 0]), P(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 14), 0x5be3ff, [0, 0.21, 0])); bake(m, [], { shadows: true }); m.position.set(b.x, 0, b.z); course.add(m); spinners.push([m, b]); stat.add(P(new THREE.RingGeometry(b.len - 0.05, b.len + 0.05, 40), 0x7d6ad6, [b.x, 0.012, b.z], { r: [-PI / 2, 0, 0] })); }
      // the railway: sleepers and rails set flush in the green, a tunnel at each end, an engine and two wagons
      if (H.trains) for (const L of H.trains) {
        for (let k = 0; k < 15; k++) stat.add(P(new THREE.BoxGeometry(0.95, 0.03, 0.2), 0x6b4a2e, [L.x, 0.012, (k - 7) * (d / 14.6)])); for (const s of [-1, 1]) stat.add(P(new THREE.BoxGeometry(0.06, 0.06, d), 0xcfd3da, [L.x + s * 0.3, 0.02, 0]));
        for (const s of [-1, 1]) { const zt = s * (d / 2 + 0.72); stat.add(P(new THREE.SphereGeometry(1.15, 14, 8, 0, PI * 2, 0, PI / 2), 0x6f8f4a, [L.x, -0.03, zt + s * 0.25], { s: [1.05, 1.15, 0.75] }), P(new THREE.BoxGeometry(1.3, 1.05, 0.12), 0x9a8f80, [L.x, 0.5, zt - s * 0.52]), P(new THREE.BoxGeometry(0.92, 0.85, 0.13), 0x14100c, [L.x, 0.42, zt - s * 0.53])); }
        const cars = []; for (let k = 0; k < 3; k++) { const c = new THREE.Group(), col = L.dir > 0 ? 0xd23b30 : 0x2f6fd0; if (!k) c.add(P(new THREE.BoxGeometry(0.62, 0.16, 1.3), 0x23262c, [0, 0.16, 0]), P(new THREE.CylinderGeometry(0.26, 0.26, 0.85, 14), col, [0, 0.5, 0.2], { r: [PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.62, 0.72, 0.42), col, [0, 0.58, -0.42]), P(new THREE.BoxGeometry(0.72, 0.08, 0.54), 0xffd23a, [0, 0.97, -0.42]), P(new THREE.CylinderGeometry(0.12, 0.08, 0.34, 10), 0x23262c, [0, 0.88, 0.42]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xffe9a8, [0, 0.52, 0.65]), P(new THREE.ConeGeometry(0.34, 0.26, 4), 0xffd23a, [0, 0.13, 0.66], { r: [PI / 2, 0, 0] }));
          else c.add(P(new THREE.BoxGeometry(0.66, 0.42, 1.24), k > 1 ? 0xffd23a : 0x8a5a32, [0, 0.4, 0]), P(new THREE.BoxGeometry(0.5, 0.16, 1.05), k > 1 ? 0xffffff : 0x2a2420, [0, 0.62, 0])); for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.add(P(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), 0x23262c, [sx * 0.31, 0.14, sz * 0.4], { r: [0, 0, PI / 2] }));
          bake(c, [], { shadows: true }); c.rotation.y = L.dir > 0 ? 0 : PI; c.position.x = L.x; c.visible = false; course.add(c); cars.push(c); }
        trains.push({ L, cars, on: false }); }
      for (const r of H.ramps) { const m = flatBox(r, 0.015, 0.03); m.material = keep(new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.8 })); m.material.map.repeat.set((r.x1 - r.x0) / 1.2, 1); m.receiveShadow = true; course.add(m); belt = m; }
      if (H.id === 'gator') { const b = H.water; stat.add(P(new THREE.CylinderGeometry(1.7, 1.7, b[0].x1 - b[0].x0 + 0.4, 28), 0x8a5a34, [(b[0].x0 + b[0].x1) / 2, -1.66, 0], { r: [0, 0, PI / 2] })); for (let k = 0; k < 3; k++) stat.add(P(new THREE.BoxGeometry(0.09, 0.03, 1.5), 0x5a3a1e, [b[0].x0 + 0.4 + k * 1.3, 0.045, 0])); }
      if (H.water.length) course.add(merged(H.water.map(b => { const m = flatBox(b, 0.02, 0.02), u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * (b.x1 - b.x0) / 2.4, u.getY(i) * (b.z1 - b.z0) / 2.4); return m; }), waterM));
      // bumpers (they pop when hit): one shared material, one mesh each so each can bounce
      for (const p of H.posts) if (p.kick) { const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(p.r, p.r * 1.05, 0.42, 18)), bumperM); m.position.set(p.x, 0.21, p.z); m.castShadow = true; m.userData.p = p; m.userData.k = 0; course.add(m); bumpers.push(m); }
      // the flag
      { const y = heightAt(H, H.cup.x, H.cup.z), f = new THREE.Group(); f.add(P(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), 0xf4f4f4, [0, 0.75, 0])); const cloth = P(new THREE.BoxGeometry(0.55, 0.34, 0.02), [0xff3b30, 0xffd23a, 0x3aa8ff, 0x5be3ff, 0xff3b30][HOLES.indexOf(H)], [0.29, 1.32, 0]); f.add(cloth); bake(f, [], { shadows: true }); f.position.set(H.cup.x, y, H.cup.z); course.add(f); flag = f; }
      // the felt (its own mesh, so it can carry the mowing stripes), and a black disc for the cup
      { const t = feltOf(LOOK[H.id].felt); t.repeat.set(H.w / 4, H.d / 4); const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d)), keep(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }))); g.rotation.x = -PI / 2; g.position.y = 0.002; g.receiveShadow = true; course.add(g); }
      stat.add(P(new THREE.CircleGeometry(CUP, 24), 0x0a0a0a, [H.cup.x, heightAt(H, H.cup.x, H.cup.z) + 0.006, H.cup.z], { r: [-PI / 2, 0, 0] }));
      bake(stat, [], { shadows: true }); stat.children.forEach(m => { m.receiveShadow = true; }); course.add(stat);
      field(H); fit(); // (field: the bots' map of the hole, worked out now and not on their first putt)
    }
    // the camera: fixed angle, the whole table to begin with; once the balls have left the tee it closes in on the ones still
    // rolling and the cup they are after (never so far that the way there is out of the picture)
    const camDir = new THREE.Vector3(Math.sin(YAW) * Math.cos(EL), Math.sin(EL), Math.cos(YAW) * Math.cos(EL)), _f = new THREE.Vector3();
    const all = { x0: 0, x1: 0, y0: 0, y1: 0 }, want = { x0: 0, x1: 0, y0: 0, y1: 0 }, view = { x: 0, y: 0, h: 0 };
    const grow = (o, x, y, z) => { _f.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); o.x0 = Math.min(o.x0, _f.x); o.x1 = Math.max(o.x1, _f.x); o.y0 = Math.min(o.y0, _f.y); o.y1 = Math.max(o.y1, _f.y); };
    const empty = o => { o.x0 = o.y0 = 1e9; o.x1 = o.y1 = -1e9; };
    function fit() {
      if (!S) return; const w = S.H.w / 2 + 0.9, d = S.H.d / 2 + 0.9;
      camera.position.copy(camDir).multiplyScalar(60); camera.up.set(0, 1, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
      empty(all); for (const x of [-w, w]) for (const z of [-d, d]) { grow(all, x, -0.9, z); grow(all, x, z < 0 ? 1.7 : 0.4, z); }
      frameIt(1);
    }
    function frameIt(k) {
      let o = all;
      if (phase === 'play' && holeT > 1.5) {
        empty(want); let m = 0; for (const c of Cs) if (!c.done) { const b = S.balls[c.i]; grow(want, b.x - 1.8, 0, b.z + 1.6); grow(want, b.x + 1.8, 2.8, b.z - 1.6); m++; }
        if (m) { const q = S.H.cup; grow(want, q.x - 1.8, 0, q.z + 1.8); grow(want, q.x + (S.H.gator ? 3 : 1.8), 2, q.z - 1.8); if (Cs.some(c => c.done)) grow(want, q.x, 2.7, -S.H.d / 2 - 0.7); o = want; } // (and the ones who are in, cheering behind the green)
      }
      // room for the sign on top and the commentary at the bottom
      const asp = innerWidth / innerHeight, padT = 0.13, padB = 0.05, tall = q => Math.max((q.y1 - q.y0) / (1 - padT - padB), (q.x1 - q.x0) / 0.97 / asp);
      const full = tall(all), hh = Math.max(full * 0.62, Math.min(full, tall(o)));
      // stay over the table: the closer picture may not wander past the edge of the whole one
      const mid = (a0, a1, b0, b1, half) => { const lo = b0 + half, hi = b1 - half, v = (a0 + a1) / 2; return lo > hi ? (b0 + b1) / 2 : Math.max(lo, Math.min(hi, v)); };
      const cx = mid(o.x0, o.x1, all.x0, all.x1, hh * asp * 0.485), cy = mid(o.y0, o.y1, all.y0, all.y1, hh * (1 - padT - padB) / 2) + hh * (padT - padB) / 2;
      view.x += (cx - view.x) * k; view.y += (cy - view.y) * k; view.h += (hh - view.h) * k;
      const hw = view.h * asp / 2, h2 = view.h / 2; camera.left = view.x - hw; camera.right = view.x + hw; camera.top = view.y + h2; camera.bottom = view.y - h2; camera.updateProjectionMatrix();
    }
    // the park round the table: a lawn with paths, the ticket hut, trees, string lights and the hole next door
    {
      const G0 = -1.42, park = new THREE.Group(), box = (w, h, d, c, x, y, z, ry = 0) => park.add(P(new THREE.BoxGeometry(w, h, d), c, [x, G0 + y, z], { r: [0, ry, 0] }));
      box(130, 0.1, 90, 0x3d8f5c, 0, -0.05, 0); // the lawn
      box(130, 0.04, 3.4, 0xd9c49a, 0, 0.01, -11.2); box(130, 0.04, 2.6, 0xd9c49a, 0, 0.01, 10.2); box(3, 0.045, 80, 0xd9c49a, -14.6, 0.01, 0); box(3, 0.045, 80, 0xd9c49a, 15.2, 0.01, 0);
      for (const [x, z, ry] of [[-3, -16.5, 0.1], [22.5, -3.5, 1.4], [-22, 4, 1.5]]) { box(10, 0.5, 4.6, 0x7a5634, x, 0.25, z, ry); box(9.6, 0.1, 4.2, 0x47bf62, x, 0.52, z, ry); }
      box(3.4, 2.4, 2.6, 0xf4e3bd, 10.6, 1.2, -16.6); for (let k = 0; k < 6; k++) box(0.6, 0.14, 1.5, k % 2 ? 0xffffff : 0xe23b3b, 9.1 + k * 0.6, 2.5, -14.8); box(3.8, 0.24, 3, 0xe23b3b, 10.6, 2.5, -16.8); box(2.4, 0.9, 0.1, 0x3a2414, 10.6, 1.55, -15.28);
      for (const [x, z, k] of [[-10, -15, 1], [-12.4, -17, 1.3], [4.8, -15.6, 1.1], [16.8, -14.4, 1.2], [19.4, -17, 1.4], [-18.5, -9, 1.2], [-19, -2, 1], [19.5, 5.6, 1.1], [-17.6, 9, 1.1], [18, 11.8, 1.2], [-7, 13.4, 0.9], [7, 13.6, 0.9]]) {
        park.add(P(new THREE.CylinderGeometry(0.16 * k, 0.24 * k, 1.3 * k, 7), 0x6b4426, [x, G0 + 0.65 * k, z]));
        for (let q = 0; q < 3; q++) park.add(P(new THREE.IcosahedronGeometry((1.15 - q * 0.22) * k, 1), [0x2f7d46, 0x3a9353, 0x4aa862][q], [x + (q - 1) * 0.25 * k, G0 + (1.7 + q * 0.75) * k, z + (q % 2 ? 0.2 : -0.1) * k]));
      }
      const posts = [[-13, -9.1], [-4.4, -9.1], [4.4, -9.1], [13.4, -9.1]], bulbs = [];
      for (const [x, z] of posts) park.add(P(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 6), 0x5a3a22, [x, G0 + 1.7, z]));
      for (let k = 0; k + 1 < posts.length; k++) for (let q = 0; q <= 10; q++) { const u = q / 10; bulbs.push([posts[k][0] + (posts[k + 1][0] - posts[k][0]) * u, G0 + 3.35 - Math.sin(u * PI) * 0.9, posts[k][1]]); }
      bake(park, [], { shadows: false }); park.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); scene.add(park);
      const cols = [0xffe08a, 0xff8a6a, 0x8affc0, 0x8ad4ff], bm = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.12, 8, 6)), keep(new THREE.MeshBasicMaterial()), bulbs.length), M4 = new THREE.Matrix4(), C = new THREE.Color();
      bulbs.forEach((b, k) => { bm.setMatrixAt(k, M4.makeTranslation(...b)); bm.setColorAt(k, C.set(cols[k % 4])); }); bm.frustumCulled = false; scene.add(bm); own.push(bm);
    }
    // the stick, turned so that pushing up aims up the TV screen
    const SR = { x: Math.cos(YAW), z: -Math.sin(YAW) }, SU = { x: -Math.sin(YAW), z: -Math.cos(YAW) };
    const stickAng = (sx, sy) => Math.atan2(SR.z * sx + SU.z * sy, SR.x * sx + SU.x * sy);

    let T = 0, phase = 'intro', pt = 0, holeT = 0, limit = 75, clackT = 0, squeezed = 0, lateT = 0, bumpT = 0, puffT = 0;
    const G = { scene, camera, done: false, results: [], headline: '', Cs, get phase() { return phase; }, get S() { return S; }, get hole() { return hi; }, get left() { return limit - holeT; } };
    const screenOf = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Aim', buttons: [{ label: 'PUTT', sub: 'hold, then let go' }] });
    const gustScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Aim the wind', buttons: [{ label: 'GUST', sub: 'works once: blows every ball' }] });
    const stat = (c, msg) => { if (c.lastMsg !== msg) { c.lastMsg = msg; ctx.status(c.seat, { msg }); } };

    function startHole() {
      hi++; hole = order[hi]; S = makeHole(hole, n); build(hole); phase = 'intro'; pt = ctx.test ? 0.8 : 3; holeT = 0;
      limit = TLIM > 0 ? TLIM : hole.par >= 4 ? 90 : 75;
      const p0 = hole.paths[0][0];
      Cs.forEach((c, i) => { const b = S.balls[i]; Object.assign(c, { done: false, charge: -1, pow: 0, swing: 0, bot: null, wait: 0.6 + Math.random() * 1.2, ang: Math.atan2(p0.z - b.z, p0.x - b.x), th: null, drop: 0, sinkT: 0, was: true, gust: 0, gustT: 0, wx: 0, wz: 0, px: b.x, pz: b.z, late: '' }); c.q.identity(); c.gx = b.x - 0.5; c.gz = b.z + 0.25; c.ch.root.visible = true; screenOf(c); stat(c, 'GET THE BALL IN THE HOLE'); });
      el.sign.textContent = `HOLE ${hi + 1} · ${hole.name}`; el.par.textContent = `PAR ${hole.par}`; card();
      ctx.banner(`HOLE ${hi + 1}: ${hole.name}`, `${hi ? '' : 'Everyone plays at once. '}${{ windmill: 'Stay out of the water', volcano: 'Stay out of the lava', gator: 'Go in while its mouth is open', pinball: 'The posts kick your ball', train: 'Do not get hit by a train' }[hole.id]}`, ctx.test ? 0.8 : 2.6);
      squeezed = 0; say({ windmill: 'MIND THE BLADES', volcano: 'DON\'T TOUCH THE LAVA', gator: 'HE ONLY OPENS UP NOW AND THEN', pinball: 'FULL TILT', train: 'LOOK BOTH WAYS' }[hole.id]);
    }
    function sunk(c, b) {
      c.done = true; c.scores[hi] = b.strokes; c.total += b.strokes; c.sinkT = 0.3; burst(hole.cup.x, hole.cup.z, '#ffffff', 1.2); spray(hole.cup.x, heightAt(hole, hole.cup.x, hole.cup.z), hole.cup.z, [ctx.color(c.seat), '#ffffff', '#FFD23A'], b.strokes === 1 ? 40 : 16, b.strokes === 1 ? 7 : 5);
      if (b.strokes === 1) { c.aces++; ctx.banner('HOLE IN ONE', `${c.seat.name} hands out 3`, 2.2); snd('mg-ace', 'ding', 0.9); } else snd('mg-cup', 'ding', 0.8);
      say(pickOf(SAY.sink(c.seat.name, b.strokes))); ctx.vibrate(c.seat, 120);
      giveGust(c); stat(c, b.strokes === 1 ? 'HOLE IN ONE' : `In with ${b.strokes} · ${scoreWord(b.strokes, hole.par)}`); card();
    }
    // in the cup, or picked up: one gust to blow at the friends who are still out there
    function giveGust(c) { if (Cs.some(o => o !== c && !o.done)) { c.gust = 1; c.gustT = 1.5 + Math.random() * 5; c.held = true; gustScreen(c); } else waitScreen(c); }
    const waitScreen = c => { const s = c.scores[hi]; ctx.screen(c.seat, { kind: 'wait', title: c.late ? `You get a ${s}` : s === 1 ? 'HOLE IN ONE' : `In with ${s}`, body: `${c.late || (s === 1 ? 'Hand out 3.' : `${scoreWord(s, hole.par)}.`)} Watch the others.` }); };
    function blow(c, ang) {
      c.gust = 0; gust(S, ang, c.i); gs.t = GUST.t + 0.25; gs.ang = ang; wind.visible = true; say(`${c.seat.name} BLOWS`); ctx.noise({ dur: 0.7, vol: 0.16, f: 700 }); ctx.vibrate(c.seat, 60); waitScreen(c);
    }
    function pickUp(c, s, why, wind) { // out of strokes or out of time: the hole costs s
      const b = S.balls[c.i]; c.done = true; c.late = why; b.in = true; c.scores[hi] = s; c.total += s; if (wind) giveGust(c); else ctx.screen(c.seat, { kind: 'wait', title: `You get a ${s}`, body: why }); stat(c, `NOT IN · YOU GET A ${s}`); card();
    }
    function endHole() {
      // out of time: two strokes for the trouble, and never less than two over par. (A ball nobody hit used to take a 2:
      // the phone that fell asleep on the tee won the game and handed out the sips.)
      for (const c of Cs) if (!c.done) pickUp(c, Math.min(MAXS, Math.max(S.balls[c.i].strokes, hole.par) + 2), 'Time ran out. That adds 2 hits.');
      const sc = Cs.map(c => c.scores[hi]), hiS = Math.max(...sc), loS = Math.min(...sc), worst = hiS > loS ? Cs.filter(c => c.scores[hi] === hiS) : [];
      for (const c of worst) c.worst++;
      phase = 'over'; pt = ctx.test ? 1.2 : 3.4; for (const c of Cs) if (c.gust) { c.gust = 0; waitScreen(c); }
      const best = Cs.filter(c => c.scores[hi] === loS);
      ctx.banner(`${best.map(c => c.seat.name).join(' & ')}: ${loS}`, worst.length ? `${worst.map(c => c.seat.name).join(' & ')} took ${hiS}: drink 1` : 'A tie. Nobody drinks', pt);
      for (const c of Cs) { c.ch.st.move = worst.includes(c) ? 'sulk' : c.scores[hi] === loS ? 'cheer' : 'stand'; c.arrow.visible = false; }
      card();
    }
    function finish() {
      const lo = Math.min(...Cs.map(c => c.total)), top = Cs.filter(c => c.total === lo), par = order.reduce((a, h) => a + h.par, 0);
      const rel = s => s === par ? 'level par' : s < par ? `${par - s} under` : `${s - par} over`;
      G.results = Cs.map(c => ({ id: c.seat.uid, take: c.worst, give: c.aces * 3 + c.knocks + (top.includes(c) ? 2 : 0), win: top.includes(c), note: `${c.total} (${rel(c.total)})${c.aces ? ` · ${c.aces} ace${c.aces > 1 ? 's' : ''}` : ''}${c.knocks ? ` · knocked in ${c.knocks}` : ''}` }));
      G.headline = `${top.map(c => c.seat.name).join(' & ')} win${top.length > 1 ? '' : 's'} on ${lo}, ${rel(lo)}`;
      G.done = true;
    }
    const nameOf = i => i >= 0 && Cs[i] ? Cs[i].seat.name : null;
    function events(ev) {
      for (const e of ev) {
        const c = Cs[e.i], b = S.balls[e.i];
        if (e.k === 'sink') sunk(c, b);
        else if (e.k === 'water' || e.k === 'lava' || e.k === 'chomp' || e.k === 'whack' || e.k === 'train') {
          const k = e.by >= 0 && e.by !== e.i ? Cs[e.by] : null; if (k) k.knocks++;
          const lost = e.k !== 'whack' && e.k !== 'train'; if (lost) { c.dunks++; c.drop = 0.8; c.charge = -1; c.pow = 0; } // (it cost a stroke: the ball drops in again where it last lay)
          say(pickOf(SAY[e.k](c.seat.name, k && k.seat.name)));
          if (e.k === 'water') { burst(e.x, e.z, '#bfe9ff', 2); spray(e.x, 0, e.z, ['#bfe9ff', '#ffffff', '#5bb8ee'], 18, 6, 2); ctx.noise({ dur: 0.35, vol: 0.12, f: 900 }); }
          else if (e.k === 'lava') { burst(e.x, e.z, '#ffb02a', 2.2); spray(e.x, 0, e.z, ['#ff6a1e', '#ffc247', '#3a2a26'], 18, 6.5, 2); ctx.noise({ dur: 0.5, vol: 0.12, f: 400 }); ctx.tone({ type: 'sawtooth', f0: 300, f1: 80, dur: 0.4, vol: 0.06 }); }
          else if (e.k === 'chomp') { snd('mg-chomp', 'thud', 0.9); burst(hole.gator.x, hole.gator.z, '#ff8a9a', 1.6); spray(hole.gator.x, 0.2, hole.gator.z, [ctx.color(c.seat), '#ffffff'], 12, 4); }
          else if (e.k === 'train') { snd('mg-whack', 'thud', 0.9, 0.8); burst(b.x, b.z, '#ffffff', 1.4); spray(b.x, 0.2, b.z, ['#ffffff', '#cfd3da', ctx.color(c.seat)], 10, 4.5); }
          else { snd('mg-whack', 'thud', 0.8); burst(b.x, b.z, '#fff3c4', 1.2); }
          ctx.vibrate(c.seat, 200); card();
        } else if (e.k === 'clack') { if (clackT <= 0) { clackT = 0.06; snd('mg-clack', 'click', Math.min(0.8, 0.2 + e.v * 0.08), 0.9 + Math.random() * 0.3); } }
        else if (e.k === 'bump') { const m = bumpers.find(m => m.userData.p === e.p); if (m) m.userData.k = 1; if (bumpT <= 0) { bumpT = 0.07; snd('mg-bump', 'ding', 0.35, 1.2 + Math.random() * 0.3); } }
        else if (e.k === 'bat') { if (bumpT <= 0) { bumpT = 0.07; snd('mg-clack', 'click', 0.7, 0.7); } burst(b.x, b.z, '#ff9ad0', 0.8); }
      }
    }
    // a bot thinks its shot over while its ball lies still (a few tries a frame), waits for the gap, turns, winds up and lets go
    function bot(c, b, dt) {
      if (!canPutt(b) || c.done || c.drop > 0) { c.bot = c.th = null; c.charge = -1; c.pow = 0; return; }
      if (!c.bot) {
        c.wait -= dt; if (!c.th) c.th = think(S, b); const pl = c.th.more(3); if (!pl || c.wait > 0) return;
        const da = Math.abs(Math.atan2(Math.sin(pl.ang - c.ang), Math.cos(pl.ang - c.ang)));
        if (!goodMoment(S, b, pl, da / 6 + pl.power * SWEEP + (Math.random() - 0.5) * 0.35)) { c.wait = 0.1; return; } // (its sense of time is a little off, like anybody's)
        c.bot = pl; c.charge = -1;
      }
      const pl = c.bot; let da = Math.atan2(Math.sin(pl.ang - c.ang), Math.cos(pl.ang - c.ang)); c.ang += Math.max(-dt * 6, Math.min(dt * 6, da));
      if (Math.abs(da) > 0.03) return;
      if (c.charge < 0) c.charge = 0; c.charge += dt; c.pow = Math.min(pl.power, c.charge / SWEEP);
      if (c.pow >= pl.power - 1e-6) { hit(c, b, pl.power); c.bot = c.th = null; c.wait = 0.7 + Math.random() * 1.2; }
    }
    function aim(c, k, dt, rate) {
      if (c.seat.kb) { c.ang += k.x * dt * 2.4; return; } // keys turn the aim left and right (the eight ways of WASD are too few to putt with)
      const x = k.rx ?? k.x, y = k.ry ?? k.y; if (Math.hypot(x, y) < 0.4) return; // (the stick as it is, not glided: a glide on top of this one was a second lag)
      const a = stickAng(x, y); c.ang += Math.atan2(Math.sin(a - c.ang), Math.cos(a - c.ang)) * Math.min(1, dt * rate);
    }
    function hit(c, b, p) {
      putt(S, b, c.ang, p); c.charge = -1; c.pow = 0; c.swing = 1; c.was = false; snd('mg-putt', 'click', 0.4 + p * 0.5); ctx.tone({ type: 'sine', f0: 1400, f1: 700, dur: 0.05, vol: 0.05 + p * 0.05 });
      if (b.strokes >= MAXS) stat(c, 'THAT WAS YOUR LAST HIT'); else stat(c, `HOLE ${hi + 1} · ${b.strokes} HIT${b.strokes === 1 ? '' : 'S'}`); card();
    }

    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
    G.update = dt => {
      T += dt; pt -= dt; clackT -= dt; bumpT -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; ctx.banner('GO', '', 0.7); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.12, vol: 0.06 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (hi + 1 >= order.length) finish(); else startHole(); } }
      const playing = phase === 'play';
      if (playing) {
        holeT += dt;
        for (const c of Cs) {
          const b = S.balls[c.i], k = c.seat.bot ? null : ctx.ctl(c.seat);
          c.drop = Math.max(0, c.drop - dt);
          if (c.done) { // in: aim the one gust and let it go (a thumb still down from the last putt has to come up first)
            if (!c.gust) continue;
            if (!k) { if ((c.gustT -= dt) <= 0) { const o = pickOf(Cs.filter(q => !q.done)); if (o) { const g = S.balls[o.i]; blow(c, Math.random() * PI * 2 + (g.x > hole.cup.x ? 0 : 0.5)); } } continue; }
            aim(c, k, dt, 14); const dn = k.down(0), tap = k.pressed(0); if ((dn || tap) && !c.held) blow(c, c.ang); c.held = dn; continue; // (tap: a quick press that came and went between two frames)
          }
          if (!k) { bot(c, b, dt); continue; }
          const down = k.down(0), can = canPutt(b) && c.drop <= 0 && holeT < limit; aim(c, k, dt, c.charge >= 0 ? 8 : 16); // (steadier while winding up)
          if (can && !c.was) { ctx.vibrate(c.seat, 30); stat(c, b.strokes === MAXS - 1 ? 'HIT NOW · YOUR LAST ONE' : `HIT NOW · ${b.strokes} SO FAR`); } c.was = can;
          if (down && can) { if (c.charge < 0) c.charge = 0; c.charge += dt; const u = (c.charge / SWEEP) % 2; c.pow = Math.max(c.charge > 0.3 ? 0.06 : 0.02, u < 1 ? u : 2 - u); } // (the bottom of a swing is a soft tap: letting go there used to do nothing)
          else if (!down && c.charge >= 0) { if (can && c.pow > 0.03) hit(c, b, c.pow); else { c.charge = -1; c.pow = 0; } }
        }
        events(step(S, dt));
        // nobody waits long for the last ones: with a third or fewer still out the clock drops to 20 s, for the last one to 14.
        // A phone that is asleep does not count (nobody is coming to hit that ball).
        { let up = 0, left = 0; for (const c of Cs) if (!c.done) { left++; if (c.seat.on !== false) up++; }
          if (left < n && (up <= 1 || up * 3 <= n) && squeezed !== up + 1) { const s = ctx.test && TLIM ? 1e9 : up > 1 ? 20 : up ? 14 : 2; squeezed = up + 1; if (limit - holeT > s) { limit = holeT + s; const o = up === 1 && Cs.find(c => !c.done && c.seat.on !== false); if (up) say(o ? `${o.seat.name}: ${s} SECONDS LEFT` : `${s} SECONDS LEFT`); } } }
        // out of strokes: picked up once it stops; everybody in, or the clock: the hole is over (a ball still rolling when the time is up may finish)
        for (const c of Cs) { const b = S.balls[c.i]; if (!c.done && b.strokes >= MAXS && !b.in && speed(b) === 0) pickUp(c, MAXS, '8 hits is the limit.', true); }
        lateT = holeT >= limit ? lateT + dt : 0; if (Cs.every(c => c.done) || (lateT > 0 && (lateT > 3 || !Cs.some(c => !c.done && speed(S.balls[c.i]) > 0)))) endHole();
      }
      // ----- the picture -----
      const left = Math.max(0, limit - holeT); el.clock.textContent = phase === 'play' ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : ''; el.clock.classList.toggle('hurry', playing && left < 10);
      if (S) {
        const H = S.H; frameIt(Math.min(1, dt * 1.8));
        for (const c of Cs) {
          const b = S.balls[c.i], y = heightAt(H, b.x, b.z);
          // the ball rolls (its stripe turns with the way it goes), drops into the cup, and falls from the sky after a splash
          const mx = b.x - c.px, mz = b.z - c.pz, ml = Math.hypot(mx, mz); c.px = b.x; c.pz = b.z; if (ml > 1e-4 && ml < 1.2) { _p.set(mz / ml, 0, -mx / ml); c.q.premultiply(_q.setFromAxisAngle(_p, ml / BR)).normalize(); }
          if (b.in) { c.sinkT = Math.max(0, c.sinkT - dt); if (c.sinkT > 0) _m.compose(_p.set(H.cup.x, heightAt(H, H.cup.x, H.cup.z) + BR - (1 - c.sinkT / 0.3) * 0.7, H.cup.z), c.q, _s.setScalar(0.6 + c.sinkT)); else _m.compose(_p.set(0, -5, 0), c.q, _s.setScalar(0)); }
          else if (c.drop > 0) { const f = c.drop / 0.45; _m.compose(_p.set(b.x, y + BR + (f < 1 ? f * f * 3.2 : 0), b.z), c.q, _s.setScalar(f < 1 ? 1 : 0)); if (c.drop - dt <= 0) burst(b.x, b.z, '#ffffff', 0.7); }
          else _m.compose(_p.set(b.x, y + BR, b.z), c.q, _s.setScalar(1));
          balls.setMatrixAt(c.i, _m);
          // the streak behind it
          if (!b.in && speed(b) > 2.2 && (c.tT -= dt) <= 0) { c.tT = 0.035; Object.assign(tr[c.i * TRL + c.tI++ % TRL], { x: b.x, y: y + 0.03, z: b.z, t: 0.45 }); }
          // the arrow: from the ball along the aim, longer with more power; whoever is in points the wind from beside the green
          const show = playing && !c.done && canPutt(b) && c.drop <= 0 && !(c.seat.bot && !c.bot), blowing = playing && c.done && c.gust && !c.seat.bot;
          c.arrow.visible = show || blowing;
          if (show) { const len = 0.95 + c.pow * 1.4; c.arrow.position.set(b.x, y + 0.04, b.z); c.arrow.rotation.y = -c.ang; c.arrow.scale.set(len, 1, 1 + c.pow * 0.5); c.arrow.material.color.copy(c.col).lerp(_hot, c.pow * 0.5); c.arrow.material.opacity = c.charge >= 0 ? 1 : 0.75 + Math.sin(T * 6) * 0.2; }
          else if (blowing) { c.arrow.position.set(c.gx, 0.08, c.gz); c.arrow.rotation.y = -c.ang; c.arrow.scale.set(2.2, 1, 1.8); c.arrow.material.color.set(0xffffff); c.arrow.material.opacity = 0.9; }
          // the dots: where this much power would roll it, up to just past its first bounce
          const dn = show && c.charge >= 0 && c.pow > 0.05 ? trace(S, b, c.ang, c.pow, way, DOTS) : 0;
          if (dn || c.dn) { for (let q = 0; q < Math.max(dn, c.dn || 0); q++) { if (q < dn) { const x = way[q * 2], z = way[q * 2 + 1]; _o.position.set(x, heightAt(H, x, z) + 0.05, z); _o.scale.setScalar(q === dn - 1 ? 0.21 : 0.13 - q * 0.002); } else _o.scale.setScalar(0); _o.rotation.set(0, 0, 0); _o.updateMatrix(); dots.setMatrixAt(c.i * DOTS + q, _o.matrix); dots.setColorAt(c.i * DOTS + q, q === dn - 1 ? _c.set(0xffffff) : c.col); } c.dn = dn; dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true; }
          // the golfer: always on the far side of the ball, so it never stands in the way of the picture; runs after it when it
          // rolls. Whoever is in lines up behind the green to watch.
          const cs = Math.cos(c.ang), sn = Math.sin(c.ang); if (cs > 0.2) c.side = 1; else if (cs < -0.2) c.side = -1;
          const out = c.done && phase !== 'intro', ex = out ? Math.max(-H.w / 2 + 1, Math.min(H.w / 2 - 0.4, H.cup.x - (n - 1) * 0.55 + c.i * 1.1 - 1)) : b.x - cs * 0.32 + sn * 0.46 * c.side, ez = out ? -H.d / 2 - 0.62 : b.z - sn * 0.32 - cs * 0.46 * c.side;
          const dx = ex - c.gx, dz = ez - c.gz, dd = Math.hypot(dx, dz), run = dd > 0.12;
          if (run) { const sp = Math.min(dd, dt * Math.max(7, dd * 1.6)); c.gx += dx / dd * sp; c.gz += dz / dd * sp; }
          c.ch.root.position.set(c.gx, heightAt(H, c.gx, c.gz), c.gz);
          if (phase === 'over') { c.ch.root.rotation.y = 0; /* cheer or sulk, set at the end of the hole */ }
          else if (run) { c.ch.st.move = 'run'; c.ch.st.rate = 14; c.ch.root.rotation.y = Math.atan2(dx, dz); }
          else if (c.done) { c.ch.st.move = 'cheer'; c.ch.root.rotation.y = 0; }
          else { c.ch.root.rotation.y = -c.ang + (c.side < 0 ? PI : 0); c.swing = Math.max(0, c.swing - dt * 3); c.ch.st.move = c.charge >= 0 || c.swing > 0 ? 'swing' : 'stand'; c.ch.st.swingT = c.charge >= 0 ? c.pow * 0.35 : 0.35 + (1 - c.swing) * 0.65; }
          c.ch.update(T, dt);
        }
        for (let i = 0; i < tr.length; i++) { const p = tr[i]; if (p.t <= 0 && !p.on) continue; p.t -= dt; p.on = p.t > 0; _o.position.set(p.x, p.y, p.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(p.on ? BR * 0.85 * p.t / 0.45 : 0); _o.updateMatrix(); trail.setMatrixAt(i, _o.matrix); trail.setColorAt(i, Cs[Math.floor(i / TRL)].col2); trail.instanceMatrix.needsUpdate = trail.instanceColor.needsUpdate = true; }
        balls.instanceMatrix.needsUpdate = true;
        if (blades) blades.rotation.x = S.t * H.windmill.spin;
        if (jaw) { const o = gatorOpen(H.gator, S.t), want = o.open ? (o.p < 0.15 ? o.p / 0.15 : o.left < 0.12 ? o.left / 0.12 : 1) * 0.95 : 0; jaw.rotation.z = -want; }
        for (const [m, b] of spinners) m.rotation.y = -batAt(b, S.t);
        for (const t of trains) { // each piece shows once it is out of its tunnel; it whistles as it comes
          const q = trainAt(H, t.L, S.t), step = t.L.len / 3, zt = H.d / 2 + 0.5; t.cars.forEach((c, k) => { c.position.z = q.nose - t.L.dir * (step * (k + 0.5)); c.visible = q.on && Math.abs(c.position.z) < zt; });
          if (q.on && !t.on && playing) ctx.tone({ type: 'square', f0: t.L.dir > 0 ? 620 : 740, f1: t.L.dir > 0 ? 600 : 720, dur: 0.22, vol: 0.03 }); t.on = q.on;
        }
        waterT.offset.set(Math.sin(T * 0.5) * 0.06, T * 0.05); lavaT.offset.set(T * 0.03, Math.sin(T * 0.7) * 0.05);
        if (belt) belt.material.map.offset.x = (S.t * 0.9) % 1;
        if (flag) { const near = S.balls.some(b => !b.in && Math.hypot(b.x - H.cup.x, b.z - H.cup.z) < 1.2); flag.position.y += ((near ? 0.6 : 0) + heightAt(H, H.cup.x, H.cup.z) - flag.position.y) * Math.min(1, dt * 6); flag.rotation.y = Math.sin(T * 2.3) * 0.25; }
        for (const m of bumpers) { m.userData.k = Math.max(0, m.userData.k - dt * 4); m.scale.set(1 + m.userData.k * 0.25, 1 - m.userData.k * 0.2, 1 + m.userData.k * 0.25); }
        bumperM.emissiveIntensity = 0.25 + Math.max(0, ...bumpers.map(m => m.userData.k)) * 1.2;
        lavaM.color.setScalar(0.92 + Math.sin(T * 3.1) * 0.08); if (H.cones.length && (puffT -= dt) <= 0) { puffT = 0.5; const c = H.cones[0], a = Math.random() * PI * 2, r = 3.5; spray(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r, ['#ffc247', '#ff6a1e'], 2, 2.6, 0.3, 0.08); }
      }
      if (bitsOn) { bitsOn = false; for (let i = 0; i < BITS; i++) { const p = bt[i]; if (!(p.t > 0) && !p.on) continue; p.t -= dt; p.on = p.t > 0; if (p.on) bitsOn = true; p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; } _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.r + p.t * 8, p.r, p.t * 5); _o.scale.setScalar(p.on ? p.s * Math.min(1, p.t * 3) : 0); _o.updateMatrix(); bits.setMatrixAt(i, _o.matrix); } bits.instanceMatrix.needsUpdate = true; }
      if (wind.visible) { gs.t -= dt; if (gs.t <= 0) wind.visible = false; else { const L = Math.max(S.H.w, S.H.d) + 4, cs = Math.cos(gs.ang), sn = Math.sin(gs.ang), u = 1 - gs.t / (GUST.t + 0.25); gs.p.forEach(([a, b, c], i) => { const f = (u * 1.3 + a * 0.6 - 0.3) * L - L / 2, q = (b - 0.5) * L * 0.8; _o.position.set(cs * f - sn * q, 0.35 + c * 1.2, sn * f + cs * q); _o.rotation.set(0, -gs.ang, 0); _o.scale.set((1.2 + c * 2) * Math.sin(Math.min(1, u * 1.05) * PI), 1, 1); _o.updateMatrix(); wind.setMatrixAt(i, _o.matrix); }); wind.instanceMatrix.needsUpdate = true; } }
      for (const m of fx) if (m.visible) { m.userData.t -= dt; const k = 1 - m.userData.t / 0.55; m.scale.setScalar(0.4 + k * m.userData.size * 2); m.material.opacity = Math.max(0, 1 - k); if (m.userData.t <= 0) m.visible = false; }
      if (playing && T % 0.5 < dt) card();
    };
    const _hot = new THREE.Color(0xff3b30);
    G.resize = () => fit();
    G.onQuality = (lv, L) => { sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    G.dispose = () => { if (course) course.traverse(o => { if (o.isMesh && o.geometry && !own.includes(o.geometry)) o.geometry.dispose(); if (o.isMesh && o.material && o.material.userData.mine) o.material.dispose(); }); // (the last hole as build() frees the one before: a piece of it that was not baked stayed on the graphics card)
      for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    // test hooks: put a ball somewhere, end the hole now
    G.place = (i, x, z) => { const b = S.balls[i]; Object.assign(b, { x, z, vx: 0, vz: 0, lx: x, lz: z }); };
    G.shoot = (i, ang, p) => { const c = Cs[i], b = S.balls[i]; c.ang = ang; hit(c, b, p); };
    G.endHole = () => { holeT = limit; lateT = 9; };
    G.gust = (i, ang) => blow(Cs[i], ang);
    startHole();
    return G;
  },
};
