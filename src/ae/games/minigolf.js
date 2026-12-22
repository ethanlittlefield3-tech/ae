// ---------- MINI GOLF CHAOS: three crazy holes on a tiny diorama, and everybody putts at the same time ----------
// The TV shows the whole hole from above at an angle (an orthographic camera, like a model on a table). Every friend has a
// ball and a little golfer. The stick aims, holding the button winds up the putt (the arrow grows and shrinks), letting go
// hits it. Nobody waits for a turn, so balls knock each other into the pond, the lava, the windmill and the gator.
// The rules and the physics are in minigolf-course.js (no THREE there: the logic test plays it in node).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { HOLES, R, CUP, makeHole, step, putt, canPutt, botPlan, goodMoment, heightAt, windmillShut, gatorOpen, speed } from './minigolf-course.js';

const PI = Math.PI, MAXS = 8, YAW = -0.2, EL = 0.8, BIG = 0.98; // BIG: how large a golfer stands
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const SAY = {
  water: (v, k) => k ? [`${k} PUT ${v} IN THE POND`, `${k} DROWNED ${v}'S BALL`, `SPLASH. THANKS, ${k}`] : [`${v} FOUND THE WATER`, `${v}: SPLASH`, `${v} IS FISHING NOW`],
  lava: (v, k) => k ? [`${k} SENT ${v} INTO THE LAVA`, `${k} SACRIFICED ${v} TO THE VOLCANO`] : [`${v} MELTED`, `${v} FED THE VOLCANO`, `${v}: TOO HOT`],
  whack: (v, k) => k ? [`${k} KNOCKED ${v} INTO THE WINDMILL`, `${k} FED ${v} TO THE WINDMILL`] : [`THE WINDMILL SAYS NO, ${v}`, `${v} GOT WHACKED`, `${v} vs THE WINDMILL: 0-1`],
  chomp: (v, k) => k ? [`${k} FED ${v} TO THE GATOR`] : [`THE GATOR ATE ${v}'S BALL`, `CHOMP. SORRY ${v}`, `${v}: WRONG TIME, WRONG GATOR`],
  sink: (v, n) => n === 1 ? [`${v}: HOLE IN ONE!!`] : [`${v} IS IN WITH ${n}`, `${v} SINKS IT (${n})`],
};
const scoreWord = (s, par) => s === 1 ? 'ACE' : ['ALBATROSS', 'EAGLE', 'BIRDIE', 'PAR', 'BOGEY', 'DOUBLE', 'TRIPLE'][Math.max(0, Math.min(6, s - par + 3))];

export default {
  id: 'minigolf', title: 'MINI GOLF CHAOS', color: '#5BE37D', phoneBg: '#0B1A10', music: 'fishing', musicVol: 0.4,
  tagline: 'Three holes. Seven balls. Nobody waits their turn.',
  tags: ['Mini golf', 'Everyone at once', '3 holes'],
  story: 'Somebody booked the crazy golf place for an hour and the guy at the desk gave up on turns after the first hole. A windmill, a volcano and a gator. Every ball goes at once, and the course is very, very small.',
  how: ['Point the stick to aim. Hold PUTT to wind up (the arrow grows, then shrinks again), let go to hit.', 'Nobody takes turns. Hit whenever your ball has stopped.', 'Balls knock each other. Water and lava cost a stroke and send you back. The windmill whacks you away; the gator eats you if its mouth is shut.', 'Lowest total after three holes wins. Eight strokes is the most a hole can cost.'],
  phone: 'Stick: aim.\nHold PUTT, let go to hit.',
  drinks: 'Worst score on each hole drinks 1. Knock a friend into the water, the lava, the windmill or the gator: hand out 1. Hole in one: hand out 3. Lowest total hands out 2.',
  wins: 'Lowest total after three holes wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L();
    const NH = Math.max(1, Math.min(3, ctx.opt('mgholes', 3))), FIRST = Math.max(0, Math.min(2, ctx.opt('mghole', 1) - 1)), TLIM = ctx.opt('mgt', 0);
    const order = Array.from({ length: NH }, (_, k) => HOLES[(FIRST + k) % HOLES.length]);
    const scene = new THREE.Scene(); const own = [], keep = o => { own.push(o); return o; };
    { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#62B8F0'); g.addColorStop(0.62, '#BFE6F2'); g.addColorStop(1, '#FFD9A6'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; }
    const camera = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x5a7a4a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.1); sun.position.set(-7, 16, 9); sun.castShadow = L0.sh; sun.shadow.mapSize.set(L0.map, L0.map);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    if (!ctx.test) for (const [nm, f] of [['mg-putt', 'kenney-impact/impactGeneric_light_002.ogg'], ['mg-clack', 'kenney-impact/impactPlate_light_001.ogg'], ['mg-cup', 'kenney-interface/drop_002.ogg'], ['mg-whack', 'kenney-impact/impactWood_heavy_001.ogg'], ['mg-chomp', 'kenney-impact/impactPunch_heavy_002.ogg'], ['mg-ace', 'kenney-jingles/jingles_PIZZI10.ogg'], ['mg-bump', 'kenney-impact/impactBell_heavy_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, vol = 0.7, rate = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, vol, rate);

    // ----- shared pieces: balls (one instanced mesh), arrows, golfers, splash rings -----
    const ballM = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
    const balls = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(R * 1.35, 16, 12)), ballM, n); balls.castShadow = true; balls.frustumCulled = false; scene.add(balls);
    const arrowG = (() => { const s = new THREE.Shape(); s.moveTo(0.3, -0.07); s.lineTo(0.82, -0.07); s.lineTo(0.82, -0.18); s.lineTo(1, 0); s.lineTo(0.82, 0.18); s.lineTo(0.82, 0.07); s.lineTo(0.3, 0.07); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(-PI / 2); return keep(g); })();
    const putterOf = () => bake(Gp(P(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), 0xc9ced6, [0, -0.45, 0]), P(new THREE.BoxGeometry(0.1, 0.09, 0.3), 0x2a2e36, [0, -0.9, 0.08]), P(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 6), 0x1a1a1a, [0, -0.02, 0])), [], { shadows: false });
    const Cs = players.map((seat, i) => {
      const col = new THREE.Color(ctx.color(seat)); balls.setColorAt(i, col);
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }); ch.root.scale.setScalar(BIG); ch.hold(putterOf()); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.9 }); tag.position.y = ch.height + 0.42; ch.root.add(tag);
      const arrow = new THREE.Mesh(arrowG, keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }))); arrow.renderOrder = 2; arrow.visible = false; scene.add(arrow);
      return { seat, i, ch, tag, arrow, col, ang: 0, aimT: 0, charge: -1, pow: 0, swing: 0, gx: 0, gz: 0, total: 0, scores: [], aces: 0, knocks: 0, dunks: 0, worst: 0, done: false, bot: null, wait: 1, lastMsg: '' };
    });
    balls.instanceColor.needsUpdate = true;
    const fx = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.2, 0.32, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); m.rotation.x = -PI / 2; m.visible = false; m.userData.t = 0; scene.add(m); return m; });
    let fxI = 0; const burst = (x, z, color, size = 1.6) => { const m = fx[fxI++ % fx.length]; m.position.set(x, heightAt(S.H, x, z) + 0.05, z); m.material.color.set(color); m.userData = { t: 0.55, size }; m.visible = true; };

    // ----- the HUD: a pencilled scorecard, the hole's sign, the clock, and the commentary -----
    hud.innerHTML = `<div class="sign"><b></b><span></span></div><div class="clock"></div>
      <table class="card"><thead><tr><th></th>${order.map((h, k) => `<th>${k + 1}</th>`).join('')}<th>TOT</th></tr><tr class="par"><td>PAR</td>${order.map(h => `<td>${h.par}</td>`).join('')}<td>${order.reduce((a, h) => a + h.par, 0)}</td></tr></thead>
      <tbody>${Cs.map(c => `<tr style="--pc:${ctx.color(c.seat)}"><td>${c.seat.name}</td>${order.map(() => '<td></td>').join('')}<td class="tot"></td></tr>`).join('')}</tbody></table><div class="say"></div>`;
    const el = { sign: hud.querySelector('.sign b'), par: hud.querySelector('.sign span'), clock: hud.querySelector('.clock'), say: hud.querySelector('.say'), rows: [...hud.querySelectorAll('.card tbody tr')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const card = () => Cs.forEach((c, k) => { const tds = el.rows[k].children; order.forEach((h, j) => { const s = c.scores[j], live = j === hi && S && !S.balls[k].in && !c.done; tds[j + 1].textContent = s != null ? s : live ? (S.balls[k].strokes || '') : ''; tds[j + 1].className = s == null ? (live ? 'live' : '') : s === 1 ? 'ace' : s < h.par ? 'under' : s > h.par + 1 ? 'over' : ''; }); tds[order.length + 1].textContent = c.total || ''; });

    // ----- building a hole: everything still is baked into a few meshes -----
    let course = null, S = null, hi = -1, bumpers = [], blades = null, jaw = null, flag = null, belt = null, hole = null;
    const felt = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#3FB35A' : '#47BF62'; x.fillRect(i * 16, 0, 16, 128); } for (let i = 0; i < 400; i++) { x.fillStyle = Math.random() < 0.5 ? '#3aa955' : '#52c86c'; x.fillRect(Math.random() * 128, Math.random() * 128, 1, 2); } const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const waterM = keep(new THREE.MeshStandardMaterial({ color: 0x2f9fe0, roughness: 0.15, metalness: 0.1, emissive: 0x0a3a66, emissiveIntensity: 0.35 }));
    const lavaM = keep(new THREE.MeshBasicMaterial({ color: 0xff5a1a, side: THREE.DoubleSide }));
    const beltTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#2d3138'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#FFD23A'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 16 + 12, 2); x.lineTo(i * 16 + 4, 8); x.lineTo(i * 16 + 12, 14); x.lineTo(i * 16 + 14, 14); x.lineTo(i * 16 + 6, 8); x.lineTo(i * 16 + 14, 2); x.fill(); } const t = keep(new THREE.CanvasTexture(c)); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const bumperM = keep(new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xff2a4a, emissiveIntensity: 0.25, roughness: 0.4 }));
    // the water, the lava and the bumpers on hidden stand-ins from the start: a hole with one the first hole didn't have made its shader as it began
    { const g = keep(new THREE.RingGeometry(0.1, 0.2, 8)); for (const m of [waterM, lavaM, bumperM]) { const d = new THREE.Mesh(g, m); d.visible = false; scene.add(d); } }
    const merged = (meshes, mat) => { const gs = meshes.map(m => { m.updateMatrix(); const g = m.geometry.clone(); g.applyMatrix4(m.matrix); m.geometry.dispose(); return g.index ? g.toNonIndexed() : g; }); const g = keep(mergeGeometries(gs)); gs.forEach(x => x.dispose()); const me = new THREE.Mesh(g, mat); me.receiveShadow = true; return me; };
    const flatBox = (b, y, h = 0.02) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, h, b.z1 - b.z0)); m.position.set((b.x0 + b.x1) / 2, y, (b.z0 + b.z1) / 2); return m; };

    function build(H) {
      if (course) { scene.remove(course); course.traverse(o => { if (o.isMesh && o.geometry && !own.includes(o.geometry)) o.geometry.dispose(); if (o.isMesh && o.material && o.material.userData.mine) o.material.dispose(); }); }
      course = new THREE.Group(); scene.add(course); bumpers = []; blades = jaw = flag = belt = null;
      const w = H.w, d = H.d, stat = new THREE.Group(), W = [0xf4f1e8, 0xe23b3b, 0x7a4a2a][HOLES.indexOf(H)];
      // the table the model sits on: a slab of dirt, a lip of rough grass, the felt
      stat.add(P(new THREE.BoxGeometry(w + 2.4, 1.4, d + 2.4), 0x7a5634, [0, -0.72, 0]), P(new THREE.BoxGeometry(w + 2.4, 0.06, d + 2.4), 0x5c9a44, [0, -0.05, 0]));
      for (let k = 0; k < 26; k++) { const side = k % 4, u = ((k * 37) % 26) / 26 - 0.5, x = side < 2 ? u * (w + 1.6) : (side === 2 ? -1 : 1) * (w / 2 + 0.75), z = side < 2 ? (side ? -1 : 1) * (d / 2 + 0.75) : u * (d + 1.6); stat.add(P(new THREE.SphereGeometry(0.28 + (k % 3) * 0.06, 8, 6), k % 5 ? 0x4f9a3c : 0xe86aa6, [x, 0.12, z], { s: [1, 0.75, 1] })); }
      // walls: a rail on each segment, posts at the ends
      for (const [x1, z1, x2, z2] of S.walls) { const len = Math.hypot(x2 - x1, z2 - z1); if (len < 0.01) continue; stat.add(P(new THREE.BoxGeometry(len + 0.22, 0.3, 0.22), W, [(x1 + x2) / 2, 0.15, (z1 + z2) / 2], { r: [0, -Math.atan2(z2 - z1, x2 - x1), 0] })); }
      // rocks and stumps (posts that do not kick)
      for (const p of H.posts) if (!p.kick) stat.add(H.id === 'gator' ? P(new THREE.CylinderGeometry(p.r, p.r * 1.1, 0.5, 10), 0x6b4a2e, [p.x, 0.25, p.z]) : P(new THREE.DodecahedronGeometry(p.r * 1.05), H.id === 'volcano' ? 0x3a3236 : 0x8a8a86, [p.x, p.r * 0.6, p.z], { s: [1, 0.8, 1] }));
      // sand
      for (const b of H.sand) { const m = flatBox(b, 0.012, 0.02); stat.add(P(m.geometry, 0xf0d58c, [m.position.x, m.position.y, m.position.z])); }
      // the cup's lip
      stat.add(P(new THREE.TorusGeometry(CUP + 0.02, 0.03, 6, 24), 0xffffff, [H.cup.x, heightAt(H, H.cup.x, H.cup.z) + 0.012, H.cup.z], { r: [PI / 2, 0, 0] }));
      // ----- set pieces -----
      if (H.windmill) { const { x, z, half, len, depth } = H.windmill;
        for (const s of [-1, 1]) stat.add(P(new THREE.BoxGeometry(len * 2, 1.7, depth - half), 0xd9cfb8, [x, 0.85, z + s * (half + depth) / 2]));
        stat.add(P(new THREE.BoxGeometry(len * 2, 1.0, half * 2), 0xd9cfb8, [x, 1.2, z]), P(new THREE.ConeGeometry(depth * 1.45, 1.4, 4), 0xb5452f, [x, 2.4, z], { r: [0, PI / 4, 0] }), P(new THREE.BoxGeometry(0.06, 0.5, 0.36), 0x5a3a22, [x - len - 0.02, 1.2, z + 0.75]), P(new THREE.BoxGeometry(0.06, 0.5, 0.36), 0x5a3a22, [x - len - 0.02, 1.2, z - 0.75]), P(new THREE.BoxGeometry(0.04, 0.62, half * 2 + 0.1), 0x3a2a1a, [x - len - 0.01, 0.3, z]));
        const bl = new THREE.Group(); for (let k = 0; k < 4; k++) { const arm = Gp(P(new THREE.BoxGeometry(0.08, 1.45, 0.1), 0x6b4a2e, [0, -0.78, 0]), P(new THREE.BoxGeometry(0.05, 1.05, 0.46), 0xf4f1e8, [0, -0.92, 0.2])); arm.rotation.x = k * PI / 2; bl.add(arm); }
        bl.add(P(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 10), 0x3a2a1a, [0, 0, 0], { r: [0, 0, PI / 2] })); bake(bl, [], { shadows: true }); bl.position.set(x - len - 0.18, 1.5, z); course.add(bl); blades = bl; }
      if (H.cones.length) for (const c of H.cones) { // the volcano: a cut cone of dark rock with a felt top and glowing cracks
        stat.add(P(new THREE.CylinderGeometry(c.r0 + 0.02, c.r1, c.h, 36, 1, true), 0x5b3f35, [c.x, c.h / 2, c.z]), P(new THREE.CircleGeometry(c.r0 + 0.04, 24), 0x47bf62, [c.x, c.h + 0.003, c.z], { r: [-PI / 2, 0, 0] }));
        for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2 + 0.3; stat.add(P(new THREE.BoxGeometry(0.05, 0.02, c.r1 - c.r0 - 0.2), 0xff7a2a, [c.x + Math.cos(a) * (c.r0 + c.r1) / 2, c.h / 2 + 0.03, c.z + Math.sin(a) * (c.r0 + c.r1) / 2], { r: [0, -a + PI / 2, -0.29] })); }
        for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; stat.add(P(new THREE.DodecahedronGeometry(0.22 + (k % 3) * 0.08), 0x2e2628, [c.x + Math.cos(a) * 4.3, 0.12, c.z + Math.sin(a) * 4.3])); } }
      for (const r of H.rings) { // lava moat, cut at the bridges; a plank bridge over each cut
        const cuts = r.gaps.slice().sort((a, b) => a - b), segs = []; for (let k = 0; k < cuts.length; k++) { const a0 = cuts[k] + r.gap, a1 = (k + 1 < cuts.length ? cuts[k + 1] : cuts[0] + PI * 2) - r.gap; segs.push([a0, a1 - a0]); }
        const ms = segs.map(([a, len]) => { const m = new THREE.Mesh(new THREE.RingGeometry(r.r0, r.r1, 64, 1, a, len)); m.rotation.x = PI / 2; m.position.set(r.x, 0.02, r.z); return m; });
        course.add(merged(ms, lavaM));
        for (const g of r.gaps) { const cx = r.x + Math.cos(g) * (r.r0 + r.r1) / 2, cz = r.z + Math.sin(g) * (r.r0 + r.r1) / 2; for (let k = -2; k <= 2; k++) stat.add(P(new THREE.BoxGeometry(r.r1 - r.r0 + 0.3, 0.05, 0.11), 0x8a5a32, [cx - Math.sin(g) * k * 0.12, 0.03, cz + Math.cos(g) * k * 0.12], { r: [0, -g, 0] })); }
      }
      if (H.gator) { const g = H.gator, G = 0x3f8f3a, D = 0x2c6a2a; // the gator: body on the far side, an open mouth facing the tee
        stat.add(P(new THREE.BoxGeometry(3.6, 0.5, 2.8), G, [g.x + 1.8, 0.25, g.z], { s: [1, 1, 1] }), P(new THREE.BoxGeometry(2.4, 0.06, 1.2), 0xe88a9a, [g.x + 1.2, 0.03, g.z]));
        for (let k = 0; k < 6; k++) stat.add(P(new THREE.ConeGeometry(0.16, 0.3, 4), D, [g.x + 0.6 + k * 0.55, 0.62, g.z + (k % 2 ? 0.5 : -0.5)]));
        for (const s of [-1, 1]) stat.add(P(new THREE.SphereGeometry(0.22, 10, 8), 0xffffff, [g.x + 2.6, 0.62, g.z + s * 0.55]), P(new THREE.SphereGeometry(0.11, 8, 6), 0x111111, [g.x + 2.45, 0.68, g.z + s * 0.55]), P(new THREE.BoxGeometry(0.5, 0.25, 0.35), G, [g.x + 2.4, 0.15, g.z + s * 1.55]));
        stat.add(P(new THREE.ConeGeometry(0.5, 2.4, 6), G, [g.x + 4.2, 0.3, g.z + 2.1], { r: [PI / 2, 0, -0.9] }));
        const jg = new THREE.Group(), j = new THREE.Group(); j.add(P(new THREE.BoxGeometry(2.55, 0.32, 1.38), G, [-1.27, 0.16, 0]), P(new THREE.BoxGeometry(0.4, 0.2, 1.2), D, [-2.35, 0.35, 0]));
        for (let k = 0; k < 7; k++) j.add(P(new THREE.ConeGeometry(0.07, 0.2, 4), 0xffffff, [-0.3 - k * 0.32, -0.08, 0.6], { r: [PI, 0, 0] }), P(new THREE.ConeGeometry(0.07, 0.2, 4), 0xffffff, [-0.3 - k * 0.32, -0.08, -0.6], { r: [PI, 0, 0] }));
        bake(j, [], { shadows: true }); jg.add(j); jg.position.set(g.x + 2.55, 0.5, g.z); course.add(jg); jaw = jg; }
      for (const r of H.ramps) { const m = flatBox(r, 0.015, 0.03); m.material = keep(new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.8 })); m.material.map.repeat.set((r.x1 - r.x0) / 1.2, 1); m.receiveShadow = true; course.add(m); belt = m; }
      if (H.id === 'gator') { const b = H.water; stat.add(P(new THREE.CylinderGeometry(0.62, 0.62, b[0].x1 - b[0].x0 + 0.4, 14), 0x7a4e2c, [(b[0].x0 + b[0].x1) / 2, -0.5, 0], { r: [0, 0, PI / 2] })); for (let k = 0; k < 3; k++) stat.add(P(new THREE.TorusGeometry(0.4, 0.05, 5, 14), 0x5a3a1e, [b[0].x0 + 0.4 + k * 1.3, 0.1, 0], { r: [0, PI / 2, 0], s: [1, 0.25, 1] })); }
      if (H.water.length) course.add(merged(H.water.map(b => flatBox(b, 0.005, 0.02)), waterM));
      // bumpers (they pop when hit): one shared material, one mesh each so each can bounce
      for (const p of H.posts) if (p.kick) { const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(p.r, p.r * 1.05, 0.42, 18)), bumperM); m.position.set(p.x, 0.21, p.z); m.castShadow = true; m.userData.p = p; m.userData.k = 0; course.add(m); bumpers.push(m); }
      // the flag
      { const y = heightAt(H, H.cup.x, H.cup.z), f = new THREE.Group(); f.add(P(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), 0xf4f4f4, [0, 0.75, 0])); const cloth = P(new THREE.BoxGeometry(0.55, 0.34, 0.02), [0xff3b30, 0xffd23a, 0x3aa8ff][HOLES.indexOf(H)], [0.29, 1.32, 0]); f.add(cloth); bake(f, [], { shadows: true }); f.position.set(H.cup.x, y, H.cup.z); course.add(f); flag = f; }
      // the felt (its own mesh, so it can carry the mowing stripes), and a black disc for the cup
      { const t = felt.clone(); t.repeat.set(H.w / 4, H.d / 4); t.needsUpdate = true; keep(t); const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d)), keep(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }))); g.rotation.x = -PI / 2; g.position.y = 0.002; g.receiveShadow = true; course.add(g); }
      stat.add(P(new THREE.CircleGeometry(CUP, 24), 0x0a0a0a, [H.cup.x, heightAt(H, H.cup.x, H.cup.z) + 0.006, H.cup.z], { r: [-PI / 2, 0, 0] }));
      bake(stat, [], { shadows: true }); stat.children.forEach(m => { m.receiveShadow = true; }); course.add(stat);
      fit();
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
        if (m) { const q = S.H.cup; grow(want, q.x - 1.8, 0, q.z + 1.8); grow(want, q.x + 1.8, 2, q.z - 1.8); o = want; }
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

    let T = 0, phase = 'intro', pt = 0, holeT = 0, limit = 75, clackT = 0;
    const G = { scene, camera, done: false, results: [], headline: '', Cs, get phase() { return phase; }, get S() { return S; }, get hole() { return hi; }, get left() { return limit - holeT; } };
    const screenOf = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Aim', buttons: [{ label: 'PUTT', sub: 'hold, let go' }] });
    const stat = (c, msg) => { if (c.lastMsg !== msg) { c.lastMsg = msg; ctx.status(c.seat, { msg }); } };

    function startHole() {
      hi++; hole = order[hi]; S = makeHole(hole, n); build(hole); phase = 'intro'; pt = ctx.test ? 0.8 : 3; holeT = 0;
      limit = TLIM > 0 ? TLIM : hole.par >= 4 ? 90 : 75;
      const p0 = hole.paths[0][0];
      Cs.forEach((c, i) => { const b = S.balls[i]; Object.assign(c, { done: false, charge: -1, pow: 0, swing: 0, bot: null, wait: 0.6 + Math.random() * 1.2, ang: Math.atan2(p0.z - b.z, p0.x - b.x) }); c.gx = b.x - 0.5; c.gz = b.z + 0.25; c.ch.root.visible = true; screenOf(c); stat(c, `HOLE ${hi + 1} · PAR ${hole.par}`); });
      el.sign.textContent = `HOLE ${hi + 1} · ${hole.name}`; el.par.textContent = `PAR ${hole.par}`; card();
      ctx.banner(`HOLE ${hi + 1}: ${hole.name}`, `par ${hole.par} · everybody at once`, ctx.test ? 0.8 : 2.6);
      say(['FORE!', 'NO TAKING TURNS', 'MIND THE WINDMILL'][hi % 3]);
    }
    function sunk(c, b) {
      c.done = true; c.scores[hi] = b.strokes; c.total += b.strokes; burst(hole.cup.x, hole.cup.z, '#ffffff', 1.2);
      if (b.strokes === 1) { c.aces++; ctx.banner('HOLE IN ONE', `${c.seat.name} hands out 3`, 2.2); snd('mg-ace', 'ding', 0.9); } else snd('mg-cup', 'ding', 0.8);
      say(pickOf(SAY.sink(c.seat.name, b.strokes))); ctx.vibrate(c.seat, 120);
      ctx.screen(c.seat, { kind: 'wait', title: b.strokes === 1 ? 'HOLE IN ONE' : `In with ${b.strokes}`, body: `${scoreWord(b.strokes, hole.par)} on ${hole.name}. Watch the chaos.` }); stat(c, `IN · ${b.strokes}`); card();
    }
    function pickUp(c, s, why) { // out of strokes or out of time: the hole costs s
      const b = S.balls[c.i]; c.done = true; b.in = true; c.scores[hi] = s; c.total += s; ctx.screen(c.seat, { kind: 'wait', title: `You take a ${s}`, body: why }); stat(c, `PICKED UP · ${s}`); card();
    }
    function endHole() {
      // out of time: two strokes for the trouble, and never less than two over par. (A ball nobody hit used to take a 2:
      // the phone that fell asleep on the tee won the game and handed out the sips.)
      for (const c of Cs) if (!c.done) pickUp(c, Math.min(MAXS, Math.max(S.balls[c.i].strokes, hole.par) + 2), 'Time ran out. That costs two strokes, and never less than two over par.');
      const sc = Cs.map(c => c.scores[hi]), hiS = Math.max(...sc), loS = Math.min(...sc), worst = hiS > loS ? Cs.filter(c => c.scores[hi] === hiS) : [];
      for (const c of worst) c.worst++;
      phase = 'over'; pt = ctx.test ? 1.2 : 3.6;
      const best = Cs.filter(c => c.scores[hi] === loS);
      ctx.banner(`${best.map(c => c.seat.name).join(' & ')}: ${loS}`, worst.length ? `${worst.map(c => c.seat.name).join(' & ')} took ${hiS}: drink` : 'all square', pt);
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
        else if (e.k === 'water' || e.k === 'lava' || e.k === 'chomp' || e.k === 'whack') {
          const k = e.by >= 0 && e.by !== e.i ? Cs[e.by] : null; if (k) k.knocks++;
          if (e.k !== 'whack') c.dunks++;
          say(pickOf(SAY[e.k](c.seat.name, k && k.seat.name)));
          if (e.k === 'water') { burst(e.x, e.z, '#bfe9ff', 2); ctx.noise({ dur: 0.35, vol: 0.12, f: 900 }); }
          else if (e.k === 'lava') { burst(e.x, e.z, '#ffb02a', 2.2); ctx.noise({ dur: 0.5, vol: 0.12, f: 400 }); ctx.tone({ type: 'sawtooth', f0: 300, f1: 80, dur: 0.4, vol: 0.06 }); }
          else if (e.k === 'chomp') { snd('mg-chomp', 'thud', 0.9); burst(hole.gator.x, hole.gator.z, '#ff8a9a', 1.6); }
          else { snd('mg-whack', 'thud', 0.8); burst(b.x, b.z, '#fff3c4', 1.2); }
          ctx.vibrate(c.seat, 200); card();
        } else if (e.k === 'clack') { if (clackT <= 0) { clackT = 0.06; snd('mg-clack', 'click', Math.min(0.8, 0.2 + e.v * 0.08), 0.9 + Math.random() * 0.3); } }
        else if (e.k === 'bump') { const m = bumpers.find(m => m.userData.p === e.p); if (m) m.userData.k = 1; snd('mg-bump', 'ding', 0.35, 1.3); }
      }
    }
    // a bot plans its shot (playing it out in its head), turns, winds up and lets go
    function bot(c, b, dt) {
      if (!canPutt(b) || c.done) { c.bot = null; return; }
      if (!c.bot) { if ((c.wait -= dt) > 0) return; const pl = botPlan(S, b); if (!goodMoment(S, b, pl)) { c.wait = 0.08; return; } c.bot = pl; c.charge = -1; }
      const pl = c.bot; let da = Math.atan2(Math.sin(pl.ang - c.ang), Math.cos(pl.ang - c.ang)); c.ang += Math.max(-dt * 6, Math.min(dt * 6, da));
      if (Math.abs(da) > 0.03) return;
      if (c.charge < 0) c.charge = 0; c.charge += dt; c.pow = Math.min(pl.power, c.charge / 1.1);
      if (c.pow >= pl.power - 1e-6) { hit(c, b, pl.power); c.bot = null; c.wait = 1.1 + Math.random() * 1.4; }
    }
    function hit(c, b, p) {
      putt(S, b, c.ang, p); c.charge = -1; c.pow = 0; c.swing = 1; snd('mg-putt', 'click', 0.4 + p * 0.5); ctx.tone({ type: 'sine', f0: 1400, f1: 700, dur: 0.05, vol: 0.05 + p * 0.05 });
      if (b.strokes >= MAXS) stat(c, `LAST SHOT · ${b.strokes}`); else stat(c, `HOLE ${hi + 1} · STROKE ${b.strokes}`); card();
    }

    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), HID = new THREE.Vector3(0, 0, 0);
    G.update = dt => {
      T += dt; pt -= dt; clackT -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; ctx.banner('GO', '', 0.7); ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.12, vol: 0.06 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (hi + 1 >= order.length) finish(); else startHole(); } }
      const playing = phase === 'play';
      if (playing) {
        holeT += dt;
        for (const c of Cs) {
          const b = S.balls[c.i]; if (c.done) continue;
          if (c.seat.bot) { bot(c, b, dt); continue; }
          const k = ctx.ctl(c.seat), m = Math.hypot(k.x, k.y);
          if (m > 0.4) { const a = stickAng(k.x, k.y), da = Math.atan2(Math.sin(a - c.ang), Math.cos(a - c.ang)); c.ang += da * Math.min(1, dt * 14); }
          const down = k.down(0);
          if (down && canPutt(b)) { if (c.charge < 0) c.charge = 0; c.charge += dt; const u = (c.charge / 1.2) % 2; c.pow = Math.max(0.02, u < 1 ? u : 2 - u); }
          else if (!down && c.charge >= 0) { if (canPutt(b) && c.pow > 0.03) hit(c, b, c.pow); else { c.charge = -1; c.pow = 0; } }
        }
        events(step(S, dt));
        // out of strokes: picked up once it stops; everybody in, or the clock: the hole is over
        for (const c of Cs) { const b = S.balls[c.i]; if (!c.done && b.strokes >= MAXS && !b.in && speed(b) === 0) pickUp(c, MAXS, 'Eight is the most a hole can cost.'); }
        if (Cs.every(c => c.done) || holeT >= limit) endHole();
      }
      // ----- the picture -----
      const left = Math.max(0, limit - holeT); el.clock.textContent = phase === 'play' ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : ''; el.clock.classList.toggle('hurry', playing && left < 10);
      if (S) {
        const H = S.H; frameIt(Math.min(1, dt * 1.8));
        for (const c of Cs) {
          const b = S.balls[c.i], y = heightAt(H, b.x, b.z) + R;
          if (b.in) _m.compose(_p.set(H.cup.x, -1, H.cup.z), _q.identity(), HID); else _m.compose(_p.set(b.x, y, b.z), _q.identity(), _s);
          balls.setMatrixAt(c.i, _m);
          // the arrow: from the ball along the aim, longer with more power
          const show = playing && !c.done && canPutt(b) && !(c.seat.bot && !c.bot);
          c.arrow.visible = show; if (show) { const len = 0.75 + c.pow * 2.6; c.arrow.position.set(b.x, y - R + 0.03, b.z); c.arrow.rotation.y = -c.ang; c.arrow.scale.set(len, 1, 0.8 + c.pow * 0.6); c.arrow.material.color.copy(c.col).lerp(_hot, c.pow * 0.6); c.arrow.material.opacity = c.charge >= 0 ? 0.95 : 0.55; }
          // the golfer: stands beside the ball, facing across the line of the putt; runs after it when it rolls
          const ex = c.done && b.in && c.scores[hi] != null && phase !== 'intro' ? H.cup.x - 0.7 - c.i * 0.12 : b.x - Math.cos(c.ang) * 0.32 + Math.sin(c.ang) * 0.42, ez = c.done && b.in ? H.cup.z + 0.9 + (c.i % 4) * 0.35 - 0.5 : b.z - Math.sin(c.ang) * 0.32 - Math.cos(c.ang) * 0.42;
          const dx = ex - c.gx, dz = ez - c.gz, dd = Math.hypot(dx, dz), run = dd > 0.12;
          if (run) { const sp = Math.min(dd, dt * 7); c.gx += dx / dd * sp; c.gz += dz / dd * sp; }
          c.ch.root.position.set(c.gx, heightAt(H, c.gx, c.gz), c.gz);
          if (phase === 'over') { /* cheer or sulk, set at the end of the hole */ }
          else if (run) { c.ch.st.move = 'run'; c.ch.st.rate = 14; c.ch.root.rotation.y = Math.atan2(dx, dz); }
          else if (c.done) { c.ch.st.move = 'cheer'; }
          else { c.ch.root.rotation.y = -c.ang; c.swing = Math.max(0, c.swing - dt * 3); c.ch.st.move = c.charge >= 0 || c.swing > 0 ? 'swing' : 'stand'; c.ch.st.swingT = c.charge >= 0 ? c.pow * 0.35 : 0.35 + (1 - c.swing) * 0.65; }
          c.ch.update(T, dt);
        }
        balls.instanceMatrix.needsUpdate = true;
        if (blades) blades.rotation.x = S.t * H.windmill.spin;
        if (jaw) { const o = gatorOpen(H.gator, S.t), want = o.open ? (o.p < 0.15 ? o.p / 0.15 : o.left < 0.12 ? o.left / 0.12 : 1) * 0.75 : 0; jaw.rotation.z = -want; }
        if (belt) belt.material.map.offset.x = (S.t * 0.9) % 1;
        if (flag) { const near = S.balls.some(b => !b.in && Math.hypot(b.x - H.cup.x, b.z - H.cup.z) < 1.2); flag.position.y += ((near ? 0.6 : 0) + heightAt(H, H.cup.x, H.cup.z) - flag.position.y) * Math.min(1, dt * 6); flag.rotation.y = Math.sin(T * 2.3) * 0.25; }
        for (const m of bumpers) { m.userData.k = Math.max(0, m.userData.k - dt * 4); m.scale.set(1 + m.userData.k * 0.25, 1 - m.userData.k * 0.2, 1 + m.userData.k * 0.25); }
        bumperM.emissiveIntensity = 0.25 + Math.max(0, ...bumpers.map(m => m.userData.k)) * 1.2;
        lavaM.color.setHSL(0.045 + Math.sin(T * 2) * 0.01, 1, 0.52 + Math.sin(T * 3.1) * 0.04);
      }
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
    G.endHole = () => { holeT = limit; };
    startHole();
    return G;
  },
};
