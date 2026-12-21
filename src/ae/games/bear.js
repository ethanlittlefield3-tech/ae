// ---------- BEAR CAMP: a black forest, one campfire, one bear. Don't be the closest. ----------
// Top-down through a camcorder somebody left recording. The stick moves you; the button SHOVES whoever is in front of you
// (they sit for a moment, which is a great time for the bear). Eaten campers come back as raccoons: the button TRIPS people.
// Three rounds. The last camper standing wins a round. No physics engine: everyone is a circle.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { glowTex, halos, pools, motes } from '../dress.js';
import { rng } from '../rng.js';

const R_ARENA = 10.6, RAD = 0.4, PI = Math.PI;
const SAY = {
  start: ['IT SMELLS THE HOT DOGS', 'NOBODY PANIC', 'WHO BROUGHT THE HONEY'],
  eat: n => [`${n} GOT EATEN`, `THE BEAR ATE ${n}`, `${n} IS NOW BEAR FOOD`, `RIP ${n}. MOSTLY.`],
  shove: (a, b) => [`${a} SHOVED ${b} AT THE BEAR`, `${a} SACRIFICED ${b}`, `${a} CHOSE VIOLENCE`],
  trip: (a, b) => [`RACCOON ${a} TRIPPED ${b}`, `${a} THE RACCOON STRIKES`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'bear', title: 'BEAR CAMP', color: '#7BD389', phoneBg: '#07120B', music: 'bear', musicVol: 0.45,
  tagline: 'There is a bear. Be faster than one friend.',
  tags: ['Top-down', 'Last camper standing', '3 rounds'],
  story: 'Somebody left the hot dogs out, and now there is a bear in the campsite. You do not have to outrun the bear. You only have to outrun your friends, and the forest is very, very dark.',
  how: ['Move with the stick. The bear goes for whoever is closest, and it gets faster.', 'The button SHOVES the friend in front of you. They sit for a second. The bear notices.', 'Eaten? You come back as a RACCOON. Run into people and press TRIP.', 'The last camper standing wins the round. Three rounds.'],
  phone: 'Stick: run.\nButton: SHOVE (as a raccoon: TRIP).',
  drinks: 'The first one eaten each round drinks 1. Whoever wins the most rounds hands out 2.',
  wins: 'Most rounds survived wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, ROUNDS = Math.max(1, ctx.opt('rounds', 3)), LIMIT = Math.max(10, ctx.opt('round', 90)), L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03060a); scene.fog = new THREE.Fog(0x050a12, 27, 48);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 80); camera.position.set(0, 26.2, 14.4); camera.lookAt(0, 0, 1.25);
    scene.add(new THREE.HemisphereLight(0x8a9fd4, 0x141c12, 1.65));
    const moon = new THREE.DirectionalLight(0x9db4ec, 1.5); // enough moon that the woods and the bear read outside the fire's light moon.position.set(-8, 20, -6); moon.castShadow = L.sh; moon.shadow.mapSize.set(L.map, L.map);
    Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 }); moon.shadow.bias = -0.0008; scene.add(moon);
    // the campfire lights the camp but casts no shadow: a point light's shadow draws everything six times
    const fire = new THREE.PointLight(0xff8a3a, 85, 22, 1.5); fire.position.set(0, 1.4, 0); scene.add(fire);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    ctx.canvas.style.filter = 'contrast(1.08) saturate(.9)';
    if (!ctx.test) for (const [nm, f] of [['bc-roar', 'kenney-impact/impactSoft_heavy_004.ogg'], ['bc-shove', 'kenney-impact/impactSoft_medium_002.ogg'], ['bc-win', 'kenney-jingles/jingles_PIZZI09.ogg']]) ctx.sound(nm, f);

    // ----- the clearing: dirt, a ring of dark pines, logs to sit on, the fire -----
    const trees = []; // { x, z, r } blockers
    {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#1d2a17'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { const g = Math.random(); x.fillStyle = g < 0.5 ? '#24331c' : g < 0.8 ? '#2c2a1c' : '#3a3222'; x.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(8, 8); tx.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Mesh(keep(new THREE.CircleGeometry(30, 48)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -PI / 2; g.receiveShadow = true; scene.add(g);
      const woods = new THREE.Group(), pine = (x, z, s, dark) => { woods.add(P(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 0.9 * s, 6), 0x3a2a1c, [x, 0.45 * s, z]), P(new THREE.ConeGeometry(0.95 * s, 1.5 * s, 7), dark ? 0x0f2a17 : 0x163a20, [x, 1.4 * s, z]), P(new THREE.ConeGeometry(0.75 * s, 1.3 * s, 7), dark ? 0x12321b : 0x1b4627, [x, 2.2 * s, z]), P(new THREE.ConeGeometry(0.5 * s, 1.1 * s, 7), dark ? 0x153a1f : 0x21522d, [x, 2.9 * s, z])); };
      for (let i = 0; i < 70; i++) { const a = rnd() * PI * 2, r = R_ARENA + 0.6 + rnd() * 9; pine(Math.cos(a) * r, Math.sin(a) * r, 1.1 + rnd() * 0.8, rnd() < 0.6); }
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + rnd() * 0.4, r = 3.6 + rnd() * 5.6, x = Math.cos(a) * r, z = Math.sin(a) * r; pine(x, z, 0.9 + rnd() * 0.3, false); trees.push({ x, z, r: 0.42 }); }
      // logs round the fire, and the fire itself
      for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + 0.4; woods.add(P(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 8), 0x5a3e28, [Math.cos(a) * 2, 0.22, Math.sin(a) * 2], { r: [0, -a, PI / 2] })); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; woods.add(P(new THREE.DodecahedronGeometry(0.22), 0x6a6a66, [Math.cos(a) * 0.7, 0.12, Math.sin(a) * 0.7])); }
      woods.add(P(new THREE.BoxGeometry(1.1, 0.14, 0.14), 0x4a2e1a, [0, 0.2, 0], { r: [0, 0.5, 0.3] }), P(new THREE.BoxGeometry(1.1, 0.14, 0.14), 0x4a2e1a, [0, 0.2, 0], { r: [0, -0.7, -0.3] }));
      // two tents and a cooler with the hot dogs
      woods.add(P(new THREE.ConeGeometry(1.3, 1.5, 4), 0xd96a2b, [-8.2, 0.75, -5.6], { r: [0, PI / 4, 0] }), P(new THREE.ConeGeometry(1.1, 1.3, 4), 0x2b7fd9, [8.4, 0.65, -4.8], { r: [0, PI / 4 + 0.3, 0] }), P(new THREE.BoxGeometry(0.7, 0.45, 0.45), 0x3aa8ff, [1.6, 0.23, 1.4]), P(new THREE.BoxGeometry(0.72, 0.1, 0.47), 0xf4f4f4, [1.6, 0.5, 1.4]));
      trees.push({ x: 0, z: 0, r: 0.75 }, { x: -8.2, z: -5.6, r: 1 }, { x: 8.4, z: -4.8, r: 0.9 });
      bake(woods, [], { shadows: true }); scene.add(woods); woods.children.forEach(m => { m.receiveShadow = true; });
    }
    const flameM = keep(new THREE.MeshBasicMaterial({ color: 0xffa040 })), flames = new THREE.Group();
    for (const [x, z, s] of [[0, 0, 1], [0.15, 0.1, 0.7], [-0.15, -0.08, 0.6]]) { const m = new THREE.Mesh(keep(new THREE.ConeGeometry(0.28 * s, 0.9 * s, 7)), flameM); m.position.set(x, 0.55 * s + 0.2, z); flames.add(m); }
    scene.add(flames);
    const glowM = keep(new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
    const glow = new THREE.Mesh(keep(new THREE.CircleGeometry(5.5, 32)), glowM); glow.rotation.x = -PI / 2; glow.position.y = 0.03; scene.add(glow);
    // embers off the fire, fireflies at the edge of the woods, a lantern glowing in each tent
    const soft = glowTex(keep), embers = motes(keep, 26, { box: [-0.45, 0.5, -0.45, 0.45, 4.6, 0.45], color: 0xffa040, size: 0.2, rise: 1.7, wander: 0.55, seed: 11, tex: soft });
    const flies = motes(keep, 40, { box: [-17, 0.5, -13, 17, 2.4, 11], color: 0xd4ff7a, size: 0.8, wander: 0.7, seed: 5, tex: soft });
    scene.add(embers, flies, halos(keep, [[-8.2, 0.8, -5.6, 1.9, 0xffb050, 0.32], [8.4, 0.7, -4.8, 1.7, 0xffb050, 0.32]], { at: [0, 26, 14], tex: soft }), pools(keep, [[-7.4, -4.6, 2.2, 1.8, 0xffa040, 0.22], [7.6, -3.9, 2, 1.7, 0xffa040, 0.22]], { tex: soft }));

    // ----- the bear -----
    const bear = { x: 0, z: -R_ARENA - 2, h: 0, v: 0, tgt: null, eats: 0, on: false, roar: 0, g: new THREE.Group() };
    {
      const B = 0x6e4428, D = 0x3e2614, b = new THREE.Group();
      b.add(P(new THREE.SphereGeometry(0.9, 12, 9), B, [0, 1.05, 0], { s: [1, 0.85, 1.45] }), P(new THREE.SphereGeometry(0.62, 12, 9), B, [0, 1.4, 1.15]), P(new THREE.SphereGeometry(0.28, 8, 6), 0x8a6a4a, [0, 1.3, 1.65], { s: [1, 0.8, 1] }), P(new THREE.SphereGeometry(0.1, 6, 5), 0x111111, [0, 1.38, 1.9]));
      for (const s of [-1, 1]) b.add(P(new THREE.SphereGeometry(0.18, 8, 6), D, [s * 0.42, 1.92, 1.05]), P(new THREE.CylinderGeometry(0.22, 0.2, 0.75, 8), D, [s * 0.5, 0.38, 0.6]), P(new THREE.CylinderGeometry(0.22, 0.2, 0.75, 8), D, [s * 0.5, 0.38, -0.65]));
      bake(b, [], { shadows: true }); bear.g.add(b); bear.body = b;
      const eyeM = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a })); bear.eyeM = eyeM; for (const s of [-1, 1]) { const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.11, 8, 6)), eyeM); e.position.set(s * 0.22, 1.58, 1.62); bear.g.add(e); }
      // eyeshine: a trail cam catches a bear's eyes before anything else
      bear.shine = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex(keep), color: 0xfff27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }))); bear.shine.scale.set(1.5, 0.9, 1); bear.shine.position.set(0, 1.62, 1.75); bear.g.add(bear.shine);
      bear.g.scale.setScalar(1.35); scene.add(bear.g);
    }
    // ----- the campers: a flashlight beam each (a lit patch on the ground, no real lights) -----
    const beamM = keep(new THREE.MeshBasicMaterial({ color: 0xfff3c4, map: glowTex(keep, { falloff: 1.1 }), transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending })); // bright at the hand, fading out
    const beamG = keep(new THREE.CircleGeometry(2.2, 18, -0.42, 0.84));
    const coonG = () => bake(Gp(P(new THREE.SphereGeometry(0.3, 10, 8), 0x8a8a8a, [0, 0.3, 0], { s: [1, 0.8, 1.4] }), P(new THREE.SphereGeometry(0.2, 10, 8), 0x9a9a9a, [0, 0.42, 0.4]), P(new THREE.BoxGeometry(0.36, 0.08, 0.1), 0x111111, [0, 0.46, 0.52]), P(new THREE.SphereGeometry(0.05, 6, 5), 0x111111, [0, 0.4, 0.6]), ...[-1, 1].map(s => P(new THREE.ConeGeometry(0.07, 0.14, 5), 0x6a6a6a, [s * 0.12, 0.62, 0.36])), ...[0, 1, 2, 3].map(i => P(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), i % 2 ? 0x222222 : 0x9a9a9a, [0, 0.4, -0.45 - i * 0.13], { r: [PI / 2 - 0.5, 0, 0] }))), [], { shadows: true });
    const ringG = keep(new THREE.RingGeometry(0.42, 0.56, 24));
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(1.12);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.9 }); tag.position.y = ch.height + 0.5; ch.root.add(tag);
      const beam = new THREE.Group(), bm = new THREE.Mesh(beamG, beamM); bm.rotation.x = -PI / 2; beam.add(bm); beam.position.y = 0.04; scene.add(beam);
      const coon = new THREE.Group(); coon.add(coonG()); const ctag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.05 }); ctag.position.y = 1; coon.add(ctag); coon.visible = false; scene.add(coon, ch.root);
      const warn = ctx.nameTag('!!', '#FF3B30', { scale: 1.3 }); warn.position.y = ch.height + 1.05; warn.visible = false; ch.root.add(warn);
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ch.root.add(ring);
      ring.userData.c = new THREE.Color(ctx.color(seat));
      return { seat, ch, beam, coon, warn, ring, x: 0, z: 0, h: 0, vx: 0, vz: 0, out: false, stun: 0, cool: 0, wins: 0, first: 0, eaten: 0, shoves: 0, botA: rnd() * 6 };
    });

    // ----- the camcorder -----
    hud.innerHTML = `<div class="rec"><i></i>REC</div><div class="stamp"></div><div class="batt"><b></b></div><div class="mode">NIGHT MODE · CAM 2</div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}">${c.seat.name}<b></b></span>`).join('')}</div><div class="say"></div>`;
    const el = { stamp: hud.querySelector('.stamp'), say: hud.querySelector('.say'), batt: hud.querySelector('.batt b'), roster: [...hud.querySelectorAll('.roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('out', c.out); e.querySelector('b').textContent = (c.out ? ' 🦝' : '') + (c.wins ? ' ' + '★'.repeat(c.wins) : ''); });

    let T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, firstOut = null, shake = 0, beatT = 0, stepT = 0, growlT = 0;
    const cam = { x: 0, z: 1.25, h: 26.2 }, RED = new THREE.Color(0xff2a2a), EYE = new THREE.Color(0xfff27a), RAGE = new THREE.Color(0xff3020);
    const G = { scene, camera, done: false, results: [], headline: '', Cs, bear, get phase() { return phase; }, get round() { return round; } };

    const humanScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Run', buttons: [{ label: 'SHOVE', sub: 'the friend in front' }] });
    function startRound() {
      round++; phase = 'intro'; pt = ctx.test ? 1 : 3; tR = 0; firstOut = null;
      Cs.forEach((c, i) => { const a = i / n * PI * 2 + 0.3, r = 2.9; Object.assign(c, { x: Math.cos(a) * r, z: Math.sin(a) * r, h: a, vx: 0, vz: 0, out: false, stun: 0, cool: 0 }); c.ch.root.visible = true; c.coon.visible = false; c.beam.visible = true; c.ch.st.move = 'stand'; c.warn.visible = false; humanScreen(c); ctx.status(c.seat, { msg: `ROUND ${round} OF ${ROUNDS}` }); });
      const a = rnd() * PI * 2; Object.assign(bear, { x: Math.cos(a) * (R_ARENA + 3), z: Math.sin(a) * (R_ARENA + 3), v: 0, tgt: null, eats: 0, on: false, roar: 0 }); bear.g.visible = true;
      roster(); say(round === 1 ? 'SOMETHING IS IN THE TREES' : `ROUND ${round}. IT IS STILL HUNGRY.`); ctx.banner(`ROUND ${round}`, 'do not be the closest one', ctx.test ? 0.8 : 2.4);
    }
    function eat(c) {
      c.out = true; c.eaten++; c.stun = 0; c.ch.root.visible = false; c.beam.visible = false; c.coon.visible = true; c.coon.position.set(c.x, 0, c.z); c.warn.visible = false;
      if (!firstOut) { firstOut = c; c.first++; }
      bear.eats++; bear.roar = 1.2; bear.tgt = null; shake = 0.7; ctx.sfx(ctx.hasSound('bc-roar') ? 'bc-roar' : 'thud', 1, 0.6); ctx.tone({ type: 'sawtooth', f0: 110, f1: 55, dur: 0.7, vol: 0.18 }); ctx.vibrate(c.seat, 500);
      say(pickOf(SAY.eat(c.seat.name))); roster();
      ctx.screen(c.seat, { kind: 'stick', hint: 'You are a raccoon now', buttons: [{ label: 'TRIP', sub: 'run into a camper' }] }); ctx.status(c.seat, { msg: 'RACCOON' });
    }
    function endRound() {
      const left = Cs.filter(c => !c.out); phase = 'over'; pt = ctx.test ? 1.2 : 3.2;
      for (const c of left) { c.wins++; c.ch.st.move = 'cheer'; }
      ctx.banner(left.length ? `${left.map(c => c.seat.name).join(' & ')} SURVIVED` : 'THE BEAR ATE EVERYONE', firstOut ? `${firstOut.seat.name} went first: that is a sip` : '', pt);
      ctx.sfx(ctx.hasSound('bc-win') ? 'bc-win' : 'ding', 0.8); roster(); bear.on = false;
      for (const c of Cs) ctx.screen(c.seat, { kind: 'wait', title: c.out ? 'Eaten' : 'You survived', body: c === firstOut ? 'You went first. Drink.' : c.out ? 'Mmm. Crunchy.' : 'For now.' });
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.wins)), top = Cs.filter(c => c.wins === best && best > 0);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: c.first, give: top.includes(c) ? 2 : 0, win: top.includes(c), note: top.includes(c) ? `Survived ${c.wins} round${c.wins === 1 ? '' : 's'}` : c.first ? `Eaten first ${c.first}×` : c.eaten ? `Eaten ${c.eaten}×` : 'Never eaten' }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} outran ${top.length > 1 ? 'everyone' : 'their friends'}` : 'The bear won';
      G.done = true;
    }
    // bots: run away from the bear, toward the dark edge, and shove anyone between them and it
    function bot(c) {
      if (c.out) { const h = Cs.filter(o => !o.out).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; if (!h) return { x: 0, y: 0, press: false }; const dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, y: -dz / d, press: d < 0.9 && Math.random() < 0.1 }; }
      let ax = c.x - bear.x, az = c.z - bear.z; const bd = Math.hypot(ax, az) || 1; ax /= bd; az /= bd;
      const sw = Math.sin(T * 0.7 + c.botA); let mx = ax * 0.8 - az * sw * 0.6, mz = az * 0.8 + ax * sw * 0.6; const r = Math.hypot(c.x, c.z); if (r > R_ARENA - 2) { mx -= c.x / r * 0.9; mz -= c.z / r * 0.9; }
      const m = Math.hypot(mx, mz) || 1, near = Cs.find(o => o !== c && !o.out && Math.hypot(o.x - c.x, o.z - c.z) < 1.1);
      return { x: mx / m * (bd > 7 ? 0.5 : 1), y: -mz / m * (bd > 7 ? 0.5 : 1), press: !!near && bd < 4 && Math.random() < 0.06 };
    }
    function circleOut(o, r) { // push a circle out of the trees and keep it in the clearing
      for (const t of trees) { const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz), m = t.r + r; if (d < m && d > 0.0001) { o.x = t.x + dx / d * m; o.z = t.z + dz / d * m; } }
      const d = Math.hypot(o.x, o.z); if (d > R_ARENA) { o.x *= R_ARENA / d; o.z *= R_ARENA / d; }
    }

    G.update = dt => {
      T += dt; pt -= dt;
      flames.children.forEach((f, i) => { f.scale.set(1, 0.8 + Math.sin(T * (11 + i * 3)) * 0.2 + Math.random() * 0.1, 1); }); fire.intensity = 55 + Math.sin(T * 13) * 8 + Math.random() * 6; glowM.opacity = 0.13 + Math.sin(T * 9) * 0.02; embers.userData.step(dt); flies.userData.step(dt);
      const secs = Math.floor(T); el.stamp.textContent = `DEC 14 · 11:${String(47 + Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')} PM`; el.batt.style.width = Math.max(8, 100 - T * 0.4) + '%';
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'hunt'; bear.on = true; ctx.banner('RUN', '', 0.8); say(pickOf(SAY.start)); bear.roar = 1; ctx.tone({ type: 'sawtooth', f0: 130, f1: 60, dur: 0.9, vol: 0.18 }); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const hunting = phase === 'hunt'; if (hunting) tR += dt;
      // the bear picks the closest camper (it is lazy, it sticks with a choice for a bit)
      if (hunting) {
        const live = Cs.filter(c => !c.out);
        if (!bear.tgt || bear.tgt.out || Math.random() < dt * 0.8) { const prev = bear.tgt; bear.tgt = live.sort((a, b) => Math.hypot(a.x - bear.x, a.z - bear.z) - (b === prev ? 1.2 : 0) - Math.hypot(b.x - bear.x, b.z - bear.z) + (a === prev ? 1.2 : 0))[0] || null; if (bear.tgt && bear.tgt !== prev) { ctx.vibrate(bear.tgt.seat, 60); if (prev && growlT <= 0) { growlT = 1.2; ctx.tone({ type: 'sawtooth', f0: 98, f1: 66, dur: 0.38, vol: 0.07 }); } } } // (a low growl when it picks somebody new)
        for (const c of Cs) c.warn.visible = c === bear.tgt && !c.out;
        const top = Math.min(6.4, 2.5 + tR * 0.05 + bear.eats * 0.25); // starts slower than a camper (4.3), catches up after about half a minute
        if (bear.roar > 0) { bear.roar -= dt; bear.v = 0; }
        else if (bear.tgt) { const dx = bear.tgt.x - bear.x, dz = bear.tgt.z - bear.z, d = Math.hypot(dx, dz) || 1, want = Math.atan2(dx, dz); let dh = want - bear.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); bear.h += Math.max(-dt * 3.2, Math.min(dt * 3.2, dh)); bear.v += (top - bear.v) * Math.min(1, dt * 2); bear.x += Math.sin(bear.h) * bear.v * dt; bear.z += Math.cos(bear.h) * bear.v * dt; if (Math.hypot(bear.x, bear.z) < R_ARENA + 0.5) circleOut(bear, 0.7); if (d < 1.05) eat(bear.tgt); }
        const left = Cs.filter(c => !c.out).length; if (left <= (n > 1 ? 1 : 0) || tR >= LIMIT) endRound();
      }
      bear.g.position.set(bear.x, bear.roar > 0 ? Math.abs(Math.sin(T * 9)) * 0.15 : Math.abs(Math.sin(T * 8)) * 0.06 * (bear.v / 4), bear.z); bear.g.rotation.y = bear.h; bear.body.rotation.x = bear.roar > 0 ? -0.35 : 0.05;
      // the campers and the raccoons
      for (const c of Cs) {
        const k = ctx.ctl(c.seat), b = c.seat.bot && hunting ? bot(c) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, press = b ? b.press : k.pressed(0);
        c.cool -= dt;
        if (!hunting) { c.vx = c.vz = 0; }
        else if (c.out) { // raccoon: fast, low, trips people
          const sp = 5.4; c.x += sx * sp * dt; c.z += -sy * sp * dt; circleOut(c, 0.3); if (Math.hypot(sx, sy) > 0.2) c.h = Math.atan2(sx, -sy);
          if (press && c.cool <= 0) { c.cool = 0.6; const h = Cs.find(o => !o.out && o.stun <= 0 && Math.hypot(o.x - c.x, o.z - c.z) < 0.95); if (h) { h.stun = 1; c.cool = 3; ctx.vibrate(h.seat, 120); say(pickOf(SAY.trip(c.seat.name, h.seat.name))); ctx.tone({ type: 'square', f0: 900, f1: 400, dur: 0.12, vol: 0.08 }); } }
        } else {
          if (c.stun > 0) { c.stun -= dt; c.ch.st.move = 'sit'; }
          else {
            const m = Math.min(1, Math.hypot(sx, sy)), sp = 4.3; c.vx += (sx * sp - c.vx) * Math.min(1, dt * 10); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * 10);
            if (m > 0.15) c.h = Math.atan2(sx, -sy); c.ch.st.move = m > 0.15 ? 'run' : c === bear.tgt ? 'panic' : 'stand'; c.ch.st.rate = 13;
            if (press && c.cool <= 0) { c.cool = 1.2; c.ch.st.squash = 0.6; const fx = Math.sin(c.h), fz = Math.cos(c.h), v = Cs.find(o => o !== c && !o.out && Math.hypot(o.x - c.x, o.z - c.z) < 1.3 && ((o.x - c.x) * fx + (o.z - c.z) * fz) > 0);
              if (v) { v.stun = 1.25; v.vx = fx * 6; v.vz = fz * 6; c.shoves++; ctx.vibrate(v.seat, 150); say(pickOf(SAY.shove(c.seat.name, v.seat.name))); ctx.sfx(ctx.hasSound('bc-shove') ? 'bc-shove' : 'thud', 0.8); } }
          }
          c.x += c.vx * dt; c.z += c.vz * dt; if (c.stun > 0) { c.vx *= 1 - Math.min(1, dt * 5); c.vz *= 1 - Math.min(1, dt * 5); }
          circleOut(c, RAD);
        }
      }
      // campers push each other apart
      const live = Cs.filter(c => !c.out);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      for (const c of Cs) {
        if (c.out) { c.coon.position.set(c.x, 0, c.z); c.coon.rotation.y = c.h; continue; }
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
        c.beam.position.set(c.x + Math.sin(c.h) * 0.3, 0.04, c.z + Math.cos(c.h) * 0.3); c.beam.rotation.y = c.h - PI / 2;
        // the bear's pick: its ring throbs red
        const hot = c === bear.tgt && hunting; c.ring.material.color.copy(hot ? RED : c.ring.userData.c); c.ring.scale.setScalar(hot ? 1.15 + Math.abs(Math.sin(T * 7)) * 0.45 : 1);
      }
      // the bear gets angrier (its eyes go red) as it speeds up
      bear.eyeM.color.copy(EYE).lerp(RAGE, Math.min(1, Math.max(0, (bear.v - 3.4) / 2.6))); bear.shine.material.color.copy(bear.eyeM.color);
      // a heartbeat when it is right behind someone: faster the closer it gets
      if (hunting && bear.tgt && bear.roar <= 0) { const d = Math.hypot(bear.tgt.x - bear.x, bear.tgt.z - bear.z); if (d < 4) { beatT -= dt; if (beatT <= 0) { beatT = 0.28 + d * 0.12; ctx.tone({ type: 'sine', f0: 70, f1: 42, dur: 0.12, vol: 0.16 }); if (!bear.tgt.seat.bot) ctx.vibrate(bear.tgt.seat, 35); } } }
      // the bear's footsteps: a thud a stride, faster and louder as it speeds up (you hear it gaining); the fire crackles
      growlT -= dt;
      if (hunting && bear.roar <= 0 && bear.v > 0.5) { stepT -= dt * bear.v / 1.6; if (stepT <= 0) { stepT += 1; const k = Math.min(1, Math.max(0, (bear.v - 2.5) / 3.9)); ctx.tone({ type: 'sine', f0: 58, f1: 34, dur: 0.1, vol: 0.05 + k * 0.07 }); ctx.noise({ dur: 0.05, vol: 0.02 + k * 0.03, f: 320 }); } }
      if (phase !== 'over' && Math.random() < dt * 2.5) ctx.noise({ dur: 0.025, vol: 0.012 + Math.random() * 0.016, f: 2400 + Math.random() * 2600 });
      // the camcorder zooms in on the action: everyone still standing, and the bear once it is in the clearing
      let x0 = 99, x1 = -99, z0 = 99, z1 = -99, k = 0;
      const pts = Cs.filter(c => !c.out).map(c => [c.x, c.z]); if (bear.g.visible && Math.hypot(bear.x, bear.z) < R_ARENA + 1) pts.push([bear.x, bear.z]); if (!pts.length) pts.push([0, 0]);
      for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); k++; }
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, wantH = Math.max(15, Math.min(26.2, Math.max(((z1 - z0) / 2 + 3.8) / 0.37, ((x1 - x0) / 2 + 3.2) / (0.43 * Math.max(1.2, camera.aspect) * 0.85))));
      const ease = Math.min(1, dt * 2.2); cam.h += (wantH - cam.h) * ease; const pull = (26.2 - cam.h) / 11.2; cam.x += (mx * pull - cam.x) * ease; cam.z += (1.25 + mz * pull - 0.3 * pull - cam.z) * ease; // a little toward the far edge: the tilt squeezes the top of the shot
      shake = Math.max(0, shake - dt * 1.6); const sx = (Math.random() - 0.5) * shake * 0.8, sz = (Math.random() - 0.5) * shake * 0.8;
      camera.position.set(cam.x + sx, cam.h, cam.z + cam.h * 0.502 + sz); camera.lookAt(cam.x + sx, 0, cam.z + sz);
    };
    G.dispose = () => { dead = true; ctx.canvas.style.filter = ''; for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
