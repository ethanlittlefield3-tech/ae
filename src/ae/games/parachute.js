// ---------- LAST PARACHUTE: seven friends jump out of a plane with one parachute between them ----------
// The camera looks straight down and falls with the crowd: the ground is far below and rushes up as the altimeter
// counts down from 12,000 feet. Everyone flies flat on their belly (the stick). Whoever does not wear the chute GRABs
// to rip it off whoever does; the wearer is a little heavier and KICKs to shove the crowd off. Cloud banks drift
// through and hide whoever is inside them; flocks of geese cross the sky and knock the chute loose (it flutters free
// until somebody touches it). Whoever wears it at 1,000 feet pulls, and lands. Three jumps.
// No physics engine: everyone is a point on a flat plane (x, z) with a speed, and the screen is that plane from above.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { softPuffs } from '../puffs.js';
import { TOP, PULL, altAt, feet, canSteal, jumpSips, tally } from './parachute-logic.js';

// the sky they fly in: RX to each side and RZ up and down the screen, a box with well rounded corners (edge() below)
const PI = Math.PI, RX = 18, RZ = 11, CS = 1.35, VMAX = 10, HEAVY = 0.86, ACC = 4.8, BODY = 0.8;
const GRAB_V = 21, GRAB_T = 0.22, GRAB_CD = 1.0, REACH = 1.7, GRACE = 1.3, KICK_R = 3.0, KICK_V = 17, KICK_CD = 3.2, KICK_STUN = 0.7;
const LOSE_STUN = 0.55, BIRD_R = 1.0, BIRD_V = 11, WARN = 1.6, PICK_R = 1.25, QUIET = 1.5, CLOUD_Y = 2.4, MAXB = 8, NSTREAK = 70, NDECK = 36;
const SAY = {
  steal: (a, b) => [`${a} RIPPED IT OFF ${b}`, `${a} HAS THE CHUTE`, `${b} IS A ROCK NOW`, `${a} SAYS MINE`, `${b} GOT MUGGED AT 300 MPH`],
  bird: n => [`${n} HIT A GOOSE`, `GOOSE 1, ${n} 0`, `${n} GOT HONKED`, `THE CHUTE IS LOOSE`],
  loose: ['IT\'S LOOSE', 'GRAB IT', 'FREE PARACHUTE'],
  cloud: n => [`${n} IS IN THE CLOUDS`, `WHERE DID ${n} GO`],
  kick: n => [`${n} SAID BACK OFF`, `${n} KICKED THE CROWD`],
  low: ['3,000 FEET', 'LAST CHANCE', 'PULL SOON'],
};
// how far out (x, z) is: over 1 is past the edge of the sky, and k * (x, z) is back on it. (An ellipse cut the corners off: the TV
// showed sky there that nobody could fly into.)
const edge = (x, z, rx = RX, rz = RZ) => { const e = (x / rx) ** 4 + (z / rz) ** 4; return e > 1 ? e ** -0.25 : 0; };
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ----- the ground, painted once on canvases: farmland from 12,000 feet, and the field you land in -----
function farmland(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  const cols = ['#6f9a43', '#86a94c', '#a8b25a', '#c9b56a', '#5d8a3c', '#9c8a52', '#7fa856', '#b9a35a', '#4f7d38'];
  x.fillStyle = '#6a8f42'; x.fillRect(0, 0, 1024, 1024);
  for (let gy = 0; gy < 1024; gy += 64) for (let gx = 0; gx < 1024; gx += 64) { // fields, cut up a little differently in every square
    const split = rnd() < 0.5, k = 0.3 + rnd() * 0.4;
    const rects = split ? [[gx, gy, 64 * k, 64], [gx + 64 * k, gy, 64 * (1 - k), 64]] : [[gx, gy, 64, 64 * k], [gx, gy + 64 * k, 64, 64 * (1 - k)]];
    for (const [a, b, w, h] of rects) { x.fillStyle = cols[Math.floor(rnd() * cols.length)]; x.fillRect(a + 1, b + 1, w - 2, h - 2); if (rnd() < 0.35) { x.globalAlpha = 0.18; x.fillStyle = '#000'; for (let s = 0; s < w; s += 5) x.fillRect(a + s, b, 1.5, h); x.globalAlpha = 1; } }
  }
  x.strokeStyle = '#d8d2c2'; x.lineWidth = 4; for (let i = 0; i < 3; i++) { x.beginPath(); const y0 = rnd() * 1024; x.moveTo(0, y0); x.bezierCurveTo(340, y0 + (rnd() - 0.5) * 500, 680, y0 + (rnd() - 0.5) * 500, 1024, y0); x.stroke(); }
  x.strokeStyle = '#4b8fd0'; x.lineWidth = 9; x.beginPath(); const x0 = rnd() * 1024; x.moveTo(x0, 0); x.bezierCurveTo(x0 + 300, 300, x0 - 300, 700, x0 + 80, 1024); x.stroke();
  for (let i = 0; i < 260; i++) { x.fillStyle = rnd() < 0.5 ? '#2f5a2a' : '#3b6a30'; x.beginPath(); x.arc(rnd() * 1024, rnd() * 1024, 3 + rnd() * 6, 0, PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function landingField(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#79a84c'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 14; i++) { x.fillStyle = ['#8cb85a', '#6c9a40', '#a8b860', '#c4b26a'][i % 4]; x.save(); x.translate(rnd() * 1024, rnd() * 1024); x.rotate(rnd() * 0.3); x.fillRect(-140, -90, 280, 180); x.restore(); }
  x.fillStyle = '#3f86c8'; x.beginPath(); x.ellipse(760, 300, 150, 100, 0.4, 0, PI * 2); x.fill(); x.fillStyle = '#6aaee6'; x.beginPath(); x.ellipse(740, 290, 110, 64, 0.4, 0, PI * 2); x.fill(); // the pond everyone else lands in
  x.fillStyle = '#e8dcc0'; x.fillRect(0, 610, 1024, 22); x.fillRect(250, 0, 18, 1024);
  for (const [hx, hy, r] of [[150, 760, '#c2412f'], [210, 830, '#3a6ac0'], [330, 770, '#c2412f'], [120, 880, '#8a5a3a']]) { x.fillStyle = '#00000044'; x.fillRect(hx + 6, hy + 6, 70, 50); x.fillStyle = r; x.fillRect(hx, hy, 70, 50); x.fillStyle = '#ffffff55'; x.fillRect(hx, hy, 70, 6); }
  x.fillStyle = '#b8442e'; x.fillRect(560, 700, 120, 80); x.fillStyle = '#7a2a1e'; x.fillRect(560, 735, 120, 10); // the barn
  for (let i = 0; i < 160; i++) { x.fillStyle = rnd() < 0.5 ? '#2f5a2a' : '#406e32'; x.beginPath(); x.arc(rnd() * 1024, rnd() * 1024, 5 + rnd() * 9, 0, PI * 2); x.fill(); }
  x.strokeStyle = '#ffffff'; x.lineWidth = 16; x.beginPath(); x.arc(512, 512, 110, 0, PI * 2); x.stroke(); // the target: a big white X in a ring
  x.lineWidth = 26; x.beginPath(); x.moveTo(452, 452); x.lineTo(572, 572); x.moveTo(572, 452); x.lineTo(452, 572); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// how far below the crowd the ground is, by the altimeter (in the scene's units): far at the top, close at the pull
const depthAt = a => 60 + (a / TOP) * 4200;

export default {
  id: 'parachute', title: 'LAST PARACHUTE', color: '#4FC3FF', phoneBg: '#0B2A44', music: 'highjack', musicVol: 0.4,
  tagline: 'Seven friends. One plane. One parachute.',
  tags: ['Skydive', 'Everyone for themselves', '3 jumps'],
  story: 'The pilot said the plane was fine. The pilot was wrong. There is one parachute on board and seven of you, and the door is already open. It is a long way down. Whoever is wearing it at 1,000 feet gets to pull.',
  how: ['Everyone falls together, seen from above. The stick flies you around the sky.', 'No chute? GRAB rips it off whoever wears it: get close first. Wearing it? You are heavier, and KICK shoves everyone near you away.', 'Clouds hide whoever is inside them. Geese knock the chute loose: then it flutters free, and the first to touch it has it.', 'Whoever wears the chute at 1,000 feet pulls and lands. Three jumps.'],
  phone: 'Stick flies. No chute: GRAB rips it off them.\nWearing it: KICK shoves them off.',
  drinks: 'Whoever wears it at 1,000 feet lands and hands out 2. Everyone else drinks 1 for every jump.',
  wins: 'Most landings wins; on a tie, the longest time wearing the chute.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const JUMPS = Math.max(1, Math.min(5, ctx.opt('lpj', 3))), LEN = Math.max(8, ctx.opt('lpt', 45)), BIRDS = ctx.opt('lpbirds', 1) !== 0, INTRO = TEST ? 1 : 3.2, LAND = TEST ? 1.5 : 4.8;
    const scene = new THREE.Scene(), SKY = new THREE.Color(0x9fd3ff); scene.background = SKY; scene.fog = new THREE.Fog(0x9fd3ff, 400, 4000);
    const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 12000); camera.up.set(0, 0, -1);
    scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x6a7a50, 1.25));
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.9); sun.position.set(-8, 30, 6); scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['lp-grab', 'kenney-impact/impactPunch_medium_001.ogg'], ['lp-kick', 'kenney-impact/impactSoft_heavy_002.ogg'], ['lp-bird', 'kenney-impact/impactSoft_medium_003.ogg'], ['lp-pull', 'kenney-jingles/jingles_NES12.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.7, r) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v, r);

    // ----- the ground: farmland, and the landing field in the middle of it -----
    const ground = new THREE.Group();
    {
      const far = farmland(rnd), field = landingField(rnd); keep(far); keep(field); far.repeat.set(22, 22);
      const g1 = new THREE.Mesh(keep(new THREE.PlaneGeometry(24000, 24000)), keep(new THREE.MeshBasicMaterial({ map: far })));
      const g2 = new THREE.Mesh(keep(new THREE.PlaneGeometry(300, 300)), keep(new THREE.MeshBasicMaterial({ map: field, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
      g1.rotation.x = g2.rotation.x = -PI / 2; g2.position.y = 0.2; ground.add(g1, g2); scene.add(ground);
    }
    // ----- wind streaks rushing up past the camera, and cloud decks the whole crowd falls through -----
    const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), count); m.frustumCulled = false; for (let i = 0; i < count; i++) m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); scene.add(m); return m; };
    const streakI = inst(new THREE.BoxGeometry(0.06, 7, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false, fog: false }), NSTREAK);
    const streaks = Array.from({ length: NSTREAK }, () => ({ x: (rnd() - 0.5) * 80, z: (rnd() - 0.5) * 50, y: -80 + rnd() * 110, v: 60 + rnd() * 50 }));
    const deckI = softPuffs(NDECK, keep, { detail: 14, soft: 1.3, fog: false, shade: 0xa9bfdc }); scene.add(deckI.mesh);
    const deckP = Array.from({ length: NDECK }, () => ({ x: (rnd() - 0.5) * 90, z: (rnd() - 0.5) * 60, s: 7 + rnd() * 9, y0: (rnd() - 0.5) * 12 }));
    let deckY = -9999; const DECKS = [9200, 5600, 2600]; let deckNext = 0;
    // ----- the cloud banks that drift through the crowd: whoever is inside one is hidden -----
    const banks = Array.from({ length: 3 }, (_, b) => ({ x: -RX + b * RX, z: (rnd() - 0.5) * RZ * 1.2, vx: (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 0.9), vz: (rnd() - 0.5) * 0.5, puffs: Array.from({ length: 7 }, () => ({ dx: (rnd() - 0.5) * 6, dz: (rnd() - 0.5) * 3.6, r: 1.6 + rnd() * 1.3 })) }));
    // each bank is its seven big puffs (thick: they are what hides you) with small ones round their edges, all soft
    const FLUFF = 5, cloudI = softPuffs(21, keep, { detail: 18, soft: 0.55, fog: false, shade: 0x9fb6d8 }), fluffI = softPuffs(21 * FLUFF, keep, { detail: 12, soft: 1.1, fog: false, shade: 0xb4c6e0 }); cloudI.mesh.renderOrder = 3; fluffI.mesh.renderOrder = 4; scene.add(cloudI.mesh, fluffI.mesh);
    for (const b of banks) for (const p of b.puffs) p.fl = Array.from({ length: FLUFF }, (_, k) => { const a = (k + rnd() * 0.7) / FLUFF * PI * 2, q = p.r * (0.62 + rnd() * 0.25); return { x: Math.cos(a) * q, z: Math.sin(a) * q, r: p.r * (0.42 + rnd() * 0.28), y: 0.2 + rnd() * 0.5 }; });
    const inCloud = (x, z) => banks.some(b => b.puffs.some(p => (x - b.x - p.dx) ** 2 + (z - b.z - p.dz) ** 2 < (p.r * 0.92) ** 2));

    // ----- the chute: a red pack on somebody's back (or tumbling loose), and the canopy that opens at the pull -----
    const pack = Gp(P(new THREE.BoxGeometry(0.5, 0.62, 0.26), 0xe23a2a, [0, 0, 0]), P(new THREE.BoxGeometry(0.54, 0.08, 0.3), 0xffd23a, [0, 0.16, 0]), P(new THREE.BoxGeometry(0.54, 0.08, 0.3), 0xffd23a, [0, -0.16, 0]), P(new THREE.BoxGeometry(0.16, 0.16, 0.1), 0xffffff, [0, 0.1, -0.16]));
    bake(pack, [], { shadows: false });
    const ribbon = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.22, 1.4, 1, 6).translate(0, -0.7, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14a, side: THREE.DoubleSide }))); ribbon.position.set(0, -0.3, -0.12); pack.add(ribbon);
    const ribPos = ribbon.geometry.attributes.position, ribY = Float32Array.from({ length: ribPos.count }, (_, i) => ribPos.getY(i));
    const halo = new THREE.Mesh(keep(new THREE.RingGeometry(1.15, 1.45, 36)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.8, depthWrite: false, fog: false }))); halo.rotation.x = -PI / 2; halo.renderOrder = 2; scene.add(halo);
    const canopy = new THREE.Group(); canopy.visible = false; scene.add(canopy);
    {
      const g = keep(new THREE.SphereGeometry(2.8, 16, 6, 0, PI * 2, 0, PI * 0.42)), col = new Float32Array(g.attributes.position.count * 3), c = new THREE.Color();
      for (let i = 0; i < g.attributes.position.count; i++) { const a = Math.atan2(g.attributes.position.getZ(i), g.attributes.position.getX(i)); c.setHex(Math.floor((a + PI) / (PI / 4)) % 2 ? 0xffffff : 0xe23a2a); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.scale(1, 0.75, 1);
      canopy.add(new THREE.Mesh(g, keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))));
      const lp = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; lp.push(Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6, 0, -1.6, 0); }
      const lg = keep(new THREE.BufferGeometry()); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); canopy.add(new THREE.LineSegments(lg, keep(new THREE.LineBasicMaterial({ color: 0x333333 }))));
    }
    // ----- geese: a body, and two wings that flap -----
    const bodyG = new THREE.SphereGeometry(0.28, 8, 6).scale(1, 0.8, 2.2), wingL = new THREE.BoxGeometry(0.85, 0.04, 0.34).translate(-0.42, 0, -0.05), wingR = new THREE.BoxGeometry(0.85, 0.04, 0.34).translate(0.42, 0, -0.05);
    const birdI = inst(bodyG, new THREE.MeshLambertMaterial({ color: 0x9a8a76 }), MAXB), wLI = inst(wingL, new THREE.MeshLambertMaterial({ color: 0xd8cfc0 }), MAXB), wRI = inst(wingR, new THREE.MeshLambertMaterial({ color: 0xd8cfc0 }), MAXB);
    const headI = inst(new THREE.CapsuleGeometry(0.09, 0.42, 3, 8).rotateX(PI / 2).translate(0, 0.06, 0.68), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), MAXB);
    let flock = null, birdT = 4 + rnd() * 3;

    // ----- the crowd -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.st.move = 'tumble'; scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.3 }); scene.add(tag);
      return { seat, i, ch, tag, x: 0, z: 0, vx: 0, vz: 0, h: 0, lx: 0, lz: 0, grab: 0, gcd: 0, kcd: 0, stun: 0, spin: 0, grace: 0, cloud: false, off: 0, y: 0,
        landed: 0, missed: 0, held: 0, steals: 0, birds: 0, botA: rnd() * 9, botT: 0, botX: 0, botZ: 0, seenX: 0, seenZ: 0 };
    });
    // the chute: who wears it (an index, -1 loose), and where it is while loose
    const C = { who: -1, x: 0, z: 0, vx: 0, vz: 0, lock: -1, lockT: 0, spin: 0 };

    // ----- the TV: a wrist altimeter, the jump, who wears it -----
    hud.innerHTML = `<div class="lp-white"></div><div class="lp-top"><span class="lp-jump"></span><span class="lp-who"></span></div>
      <div class="lp-alt"><div class="lp-dial"><i class="lp-red"></i><b class="lp-needle"></b><span class="lp-ft">12,000 FT</span></div></div>
      <div class="lp-roster"></div><div class="lp-say"></div><div class="lp-honk">HONK</div>`;
    const $ = s => hud.querySelector(s), el = { jump: $('.lp-jump'), who: $('.lp-who'), needle: $('.lp-needle'), ft: $('.lp-ft'), roster: $('.lp-roster'), say: $('.lp-say'), honk: $('.lp-honk'), white: $('.lp-white'), alt: $('.lp-alt') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.4; };
    let dirty = true;
    const roster = () => { el.roster.innerHTML = [...F].sort((a, b) => b.landed - a.landed || b.held - a.held).map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${C.who === f.i ? 'has' : ''}"><em>${esc(f.seat.name)}</em><b>${'▼'.repeat(f.landed) || '·'}</b></span>`).join('');
      const w = C.who >= 0 ? F[C.who] : null; el.who.innerHTML = w ? `CHUTE: <b style="color:${ctx.color(w.seat)}">${esc(w.seat.name)}</b>${w.cloud ? ' <small>IN A CLOUD</small>' : ''}` : 'CHUTE: <b>LOOSE</b>'; };

    let T = 0, phase = 'intro', pt = 0, jump = 0, tJ = 0, alt = TOP, lander = -1, lowSaid = false;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, C, banks,
      get phase() { return phase; }, get jump() { return jump; }, get alt() { return alt; }, get who() { return C.who; }, get flock() { return flock; },
    };
    // ----- phones -----
    const phone = f => {
      const has = C.who === f.i;
      ctx.screen(f.seat, { kind: 'stick', hint: has ? 'Keep it away from them' : 'Chase the chute', buttons: [has ? { label: 'KICK', sub: 'shove them off' } : { label: 'GRAB', sub: 'rip it off them' }] });
      ctx.status(f.seat, { msg: has ? 'YOU HAVE THE CHUTE' : C.who < 0 ? 'THE CHUTE IS LOOSE' : 'GET THE CHUTE' });
    };
    const give = (i, from = -1) => {
      const old = C.who; C.who = i; C.lock = -1;
      if (i >= 0) { const f = F[i]; f.grace = GRACE; f.ch.body.add(pack); pack.position.set(0, 0.38, -0.3); pack.rotation.set(0, 0, 0); pack.scale.setScalar(1); phone(f); ctx.vibrate(f.seat, 120); }
      if (old >= 0 && old !== i) phone(F[old]);
      if (old < 0 || i < 0) for (const f of F) if (f.i !== i && f.i !== old) phone(f);
      dirty = true;
    };
    const drop = (vx, vz, why) => { // the wearer loses it: it flies off loose
      const w = C.who >= 0 ? F[C.who] : null; if (!w) return;
      C.x = w.x; C.z = w.z; C.vx = vx; C.vz = vz; C.lock = w.i; C.lockT = 0.6; scene.add(pack); pack.scale.setScalar(1.4);
      give(-1); if (why) say(why);
    };

    function startJump() {
      jump++; phase = 'intro'; pt = INTRO; tJ = 0; alt = TOP; lander = -1; lowSaid = false; deckNext = 0; deckY = -9999; flock = null; birdT = 5 + rnd() * 3;
      const N = F.length; F.forEach((f, k) => { const a = -PI / 2 + (k + 0.5) / N * PI * 2; Object.assign(f, { x: Math.cos(a) * RX * 0.55, z: Math.sin(a) * RZ * 0.55, vx: 0, vz: 0, grab: 0, gcd: 0, kcd: 0, stun: 0, spin: 0, grace: 0, off: 0, y: 0 }); f.h = Math.atan2(-f.x, -f.z); f.ch.root.visible = true; f.ch.st.spin = 0; });
      if (C.who >= 0) C.who = -1; C.x = 0; C.z = 0; C.vx = C.vz = 0; C.lock = -1; scene.add(pack); pack.scale.setScalar(1.4);
      canopy.visible = false; for (const f of F) phone(f);
      el.jump.textContent = `JUMP ${jump} / ${JUMPS}`; el.alt.classList.remove('low');
      ctx.banner(`JUMP ${jump}`, 'one parachute · whoever wears it at 1,000 feet lands', TEST ? 0.8 : INTRO); dirty = true;
    }
    function endJump() {
      phase = 'land'; pt = LAND; lander = C.who;
      const sips = jumpSips(F.length, lander); F.forEach((f, k) => { f.missed += sips[k]; if (k === lander) f.landed++; });
      if (lander >= 0) { const w = F[lander]; canopy.visible = true; snd('lp-pull', 'ding', 0.8); ctx.banner(`${w.seat.name} PULLS`, 'lands and hands out 2 · everyone else drinks 1', LAND); }
      else { snd('lp-pull', 'buzz', 0.6); ctx.banner('NOBODY PULLED', 'the chute lands by itself · everyone drinks 1', LAND); }
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.i === lander ? 'You pulled!' : 'SPLASH', body: f.i === lander ? 'You land. Hand out 2.' : 'You land in the pond. Drink 1.' });
      dirty = true;
    }
    function finish() {
      const rows = tally(F.map(f => ({ id: f.seat.uid, landed: f.landed, missed: f.missed, held: f.held, steals: f.steals, birds: f.birds })));
      G.results = rows; const top = F.filter((f, k) => rows[k].win);
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'kept' : 'keeps'} the last parachute` : 'Nobody pulled. Nobody.';
      G.done = true;
    }
    // GRAB: a short lunge; touching the wearer during it takes the chute
    function grab(f, dx, dz) {
      if (f.gcd > 0 || f.stun > 0) return; const l = Math.hypot(dx, dz);
      if (l < 0.2) { dx = -Math.sin(f.h); dz = -Math.cos(f.h); } else { dx /= l; dz /= l; }
      f.grab = GRAB_T; f.gcd = GRAB_CD; f.vx = dx * GRAB_V; f.vz = dz * GRAB_V; ctx.tone({ type: 'triangle', f0: 520, f1: 900, dur: 0.12, vol: 0.05 });
    }
    function kick(f) {
      if (f.kcd > 0 || f.stun > 0) return; f.kcd = KICK_CD; let hit = 0;
      for (const o of F) { if (o === f) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d > KICK_R || d < 1e-4) continue; o.vx = dx / d * KICK_V; o.vz = dz / d * KICK_V; o.stun = Math.max(o.stun, KICK_STUN); o.grab = 0; o.spin = 1; hit++; ctx.vibrate(o.seat, 200); }
      snd('lp-kick', 'thud', 0.7); if (hit) say(pickOf(SAY.kick(f.seat.name))); kickFx = 0.35;
    }
    function steal(f, w) {
      w.stun = LOSE_STUN; w.spin = 1; w.vx += (w.x - f.x) * 3; w.vz += (w.z - f.z) * 3; f.steals++; f.grab = 0;
      give(f.i); snd('lp-grab', 'thud', 0.8); ctx.vibrate(w.seat, 400); say(pickOf(SAY.steal(f.seat.name, w.seat.name)));
    }
    function sendFlock(target) {
      const tx = target ? target.x : (rnd() - 0.5) * RX, tz = target ? target.z : (rnd() - 0.5) * RZ, a = rnd() * PI * 2, dx = Math.cos(a), dz = Math.sin(a), k = 5 + Math.floor(rnd() * 3);
      flock = { x: tx - dx * 34, z: tz - dz * 34, dx, dz, t: 0, birds: Array.from({ length: k }, (_, j) => { const r = Math.ceil(j / 2), s = j % 2 ? 1 : -1; return { bx: -r * 1.3, bz: j ? s * r * 1.25 : 0, hit: new Set(), ph: rnd() * 6 }; }) };
      // the warning shows where they come in: where the line first crosses into the screen
      ctx.tone({ type: 'square', f0: 420, f1: 330, dur: 0.18, vol: 0.05 }); ctx.tone({ type: 'square', f0: 420, f1: 330, dur: 0.18, vol: 0.05, at: 0.25 });
    }
    function birdHit(f, b) {
      f.birds++; f.stun = Math.max(f.stun, 0.8); f.spin = 1; f.vx += flock.dx * 10; f.vz += flock.dz * 10; f.grab = 0; ctx.vibrate(f.seat, 350); snd('lp-bird', 'thud', 0.6);
      if (C.who === f.i) drop(flock.dx * 13 + (rnd() - 0.5) * 4, flock.dz * 13 + (rnd() - 0.5) * 4, pickOf(SAY.bird(f.seat.name))); else if (Math.random() < 0.4) say(pickOf(SAY.bird(f.seat.name)));
    }

    // ----- bots: chase the chute (where it was last seen), or run from the crowd and hide in the clouds -----
    function bot(f, dt) {
      const out = { x: 0, z: 0, grab: false, kick: false }, has = C.who === f.i;
      if (has) {
        let ax = 0, az = 0, near = 9;
        for (const o of F) { if (o === f) continue; const dx = f.x - o.x, dz = f.z - o.z, d2 = Math.max(0.5, dx * dx + dz * dz); ax += dx / d2 * 6; az += dz / d2 * 6; near = Math.min(near, Math.sqrt(d2)); }
        let bc = null, bd = 1e9; for (const b of banks) { const d = (b.x - f.x) ** 2 + (b.z - f.z) ** 2; if (d < bd && Math.abs(b.x) < RX) { bd = d; bc = b; } }
        if (bc && !f.cloud) { const d = Math.sqrt(bd) || 1; ax += (bc.x - f.x) / d * 0.6; az += (bc.z - f.z) / d * 0.6; }
        ax -= f.x / RX * 1.2; az -= f.z / RZ * 1.2; out.x = ax; out.z = az; out.kick = near < 2.2 && Math.random() < 0.25;
      } else {
        let tx, tz; if (C.who < 0) { tx = C.x; tz = C.z; } else { const w = F[C.who]; if (!w.cloud) { f.seenX = w.x + w.vx * 0.25; f.seenZ = w.z + w.vz * 0.25; } tx = f.seenX; tz = f.seenZ; }
        const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1; out.x = dx / d; out.z = dz / d;
        out.x += Math.sin(T * 1.3 + f.botA) * 0.25; out.z += Math.cos(T * 1.1 + f.botA) * 0.25;
        if (C.who >= 0 && d < 2.4 && Math.random() < dt * 4) out.grab = true;
      }
      if (flock) for (const b of flock.birds) { const bx = flock.x + flock.dx * b.bx - flock.dz * b.bz, bz = flock.z + flock.dz * b.bx + flock.dx * b.bz, dx = f.x - bx, dz = f.z - bz, d = Math.hypot(dx, dz); if (d < 4 && dx * flock.dx + dz * flock.dz > -1) { out.x += -flock.dz * Math.sign(dx * -flock.dz + dz * flock.dx || 1) * 2; out.z += flock.dx * Math.sign(dx * -flock.dz + dz * flock.dx || 1) * 2; } }
      const l = Math.hypot(out.x, out.z); if (l > 1) { out.x /= l; out.z /= l; }
      return out;
    }

    const quiet = f => !f.seat.bot && !f.seat.kb && f.seat.on === false; // a phone that went to sleep: it never picks the loose chute up
    // ----- one frame -----
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(0, -1, 0);
    const look = new THREE.Vector3(), camAt = new THREE.Vector3(), camTo = new THREE.Vector3();
    const _tilt = new THREE.Quaternion(), _ax = new THREE.Vector3(); let deckOn = true, zoom = 1, cx = 0, cz = 0;
    let kickFx = 0, fitH = 30, lastFt = '';
    const fit = () => { const a = Math.max(0.5, innerWidth / Math.max(1, innerHeight)), half = Math.max(RZ + 2.5, (RX + 2.5) / a); fitH = half / Math.tan(25 * PI / 180); };
    fit(); camera.position.set(0, fitH, 0); camera.lookAt(0, 0, 0);
    G.resize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fit(); };
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; ctx.banner('JUMP!', '', 0.8); } }
      else if (phase === 'land') { if (pt <= 0) { if (jump >= JUMPS) { finish(); return; } startJump(); } }
      const play = phase === 'play';
      if (play) {
        tJ += dt; alt = altAt(tJ, LEN);
        if (!lowSaid && alt <= 3000) { lowSaid = true; say(pickOf(SAY.low)); el.alt.classList.add('low'); ctx.tone({ type: 'square', f0: 880, dur: 0.12, vol: 0.06 }); }
        if (alt <= PULL) endJump();
      }
      // the altimeter: one turn of the dial is 12,000 feet
      const ft = feet(alt); if (ft !== lastFt) { lastFt = ft; el.ft.textContent = ft; el.needle.style.transform = `rotate(${alt / TOP * 360}deg)`; }
      if (alt <= 2000 && play && Math.floor(T * 2) !== Math.floor((T - dt) * 2)) ctx.tone({ type: 'square', f0: 1200, dur: 0.06, vol: 0.04 });
      // the flyers
      for (const f of F) {
        f.stun -= dt; f.grace -= dt; f.gcd -= dt; f.kcd -= dt; f.grab -= dt; f.spin = Math.max(0, f.spin - dt * 1.4);
        const has = C.who === f.i; if (has) f.held += play ? dt : 0;
        let ix = 0, iz = 0, bG = false, bK = false;
        if (play) {
          if (f.seat.bot) { const b = bot(f, dt); ix = b.x; iz = b.z; bG = b.grab; bK = b.kick; }
          else { const k = ctx.ctl(f.seat); ix = k.x; iz = -k.y; const p = k.pressed(0); bG = p && !has; bK = p && has; }
          // a phone that went quiet loses the chute: a seat that never answers must not win by doing nothing
          if (has && quiet(f)) { f.off += dt; if (f.off > QUIET) drop((rnd() - 0.5) * 8, (rnd() - 0.5) * 8, `${f.seat.name} LOST SIGNAL`); } else f.off = 0;
        }
        f.lx += ((f.stun > 0 ? 0 : ix) - f.lx) * Math.min(1, dt * 22); f.lz += ((f.stun > 0 ? 0 : iz) - f.lz) * Math.min(1, dt * 22); // the body banks into a push in the same moment
        if (bG && !has) grab(f, ix, iz); if (bK && has) kick(f);
        if (f.grab <= 0) { const top = VMAX * (has ? HEAVY : 1) * (f.stun > 0 ? 0.25 : 1), a = Math.min(1, dt * ACC); f.vx += (ix * top - f.vx) * a; f.vz += (iz * top - f.vz) * a; }
        f.x += f.vx * dt; f.z += f.vz * dt;
        const k = edge(f.x, f.z); if (k) { f.x *= k; f.z *= k; const nx = (f.x / RX) ** 3 / RX, nz = (f.z / RZ) ** 3 / RZ, nl = Math.hypot(nx, nz), vn = (f.vx * nx + f.vz * nz) / nl; if (vn > 0) { f.vx -= vn * nx / nl; f.vz -= vn * nz / nl; } }
        if (Math.hypot(f.vx, f.vz) > 1.2 && f.stun <= 0) { const want = Math.atan2(-f.vx, -f.vz); let d = want - f.h; d = Math.atan2(Math.sin(d), Math.cos(d)); f.h += d * Math.min(1, dt * 6); }
        const was = f.cloud; f.cloud = inCloud(f.x, f.z); if (f.cloud !== was && has) { dirty = true; if (f.cloud) say(pickOf(SAY.cloud(f.seat.name))); }
      }
      // bodies bump each other apart
      for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const a = F[i], b = F[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < BODY && d > 1e-4) { const k = (BODY - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
      // grabs land, and a loose chute goes to the first to touch it
      if (play && C.who >= 0) { const w = F[C.who]; for (const f of F) { if (f === w || f.grab <= 0) continue; if (canSteal(Math.hypot(f.x - w.x, f.z - w.z), REACH, w.grace, f.stun)) { steal(f, w); break; } } }
      if (C.who < 0) {
        C.lockT -= dt; const drag = Math.exp(-dt * 1.6); C.vx *= drag; C.vz *= drag;
        if (play) { C.vx += Math.sin(T * 0.7) * dt * 2; C.vz += Math.cos(T * 0.53) * dt * 2; C.x += C.vx * dt; C.z += C.vz * dt; }
        const k = edge(C.x, C.z, RX - 1, RZ - 1); if (k) { C.x *= k; C.z *= k; C.vx *= -0.6; C.vz *= -0.6; }
        if (play) { let best = null, bd = PICK_R; for (const f of F) { if (f.stun > 0 || (f.i === C.lock && C.lockT > 0) || quiet(f)) continue; const d = Math.hypot(f.x - C.x, f.z - C.z); if (d < bd) { bd = d; best = f; } } if (best) { give(best.i); snd('lp-grab', 'ding', 0.5); say(`${best.seat.name} GOT IT`); } }
      }
      // geese
      if (play && BIRDS && !flock && (birdT -= dt * (alt < 3000 ? 1.6 : 1)) <= 0) { birdT = 6 + rnd() * 4; sendFlock(C.who >= 0 && rnd() < 0.75 ? F[C.who] : null); }
      if (flock) {
        flock.t += dt; if (play || phase === 'intro') { flock.x += flock.dx * BIRD_V * dt; flock.z += flock.dz * BIRD_V * dt; }
        let any = false;
        flock.birds.forEach((b, k) => {
          const bx = flock.x + flock.dx * b.bx - flock.dz * b.bz, bz = flock.z + flock.dz * b.bx + flock.dx * b.bz; b.x = bx; b.z = bz;
          if (Math.abs(bx) < RX + 12 || flock.t < 2) any = true;
          if (play) for (const f of F) if (!b.hit.has(f.i) && Math.hypot(f.x - bx, f.z - bz) < BIRD_R) { b.hit.add(f.i); birdHit(f, b); }
        });
        if (!any || flock.t > 9) flock = null;
      }
      // the HONK warning: the first bird still off screen shows an arrow at the edge it will come in from
      { let show = false; if (flock && play && flock.t < WARN + 1.4) { const b = flock.birds[0]; _p.set(b.x ?? flock.x, 0, b.z ?? flock.z).project(camera); if (Math.abs(_p.x) > 0.92 || Math.abs(_p.y) > 0.88) { const k = 1 / Math.max(Math.abs(_p.x) / 0.9, Math.abs(_p.y) / 0.84); show = true; el.honk.style.left = `${(_p.x * k + 1) / 2 * 100}%`; el.honk.style.top = `${(1 - _p.y * k) / 2 * 100}%`; } } el.honk.classList.toggle('on', show); }
      // clouds drift through
      for (const b of banks) { b.x += b.vx * dt; b.z += b.vz * dt; if (b.x > RX + 9) { b.x = -RX - 9; b.z = (rnd() - 0.5) * RZ * 1.4; } if (b.x < -RX - 9) { b.x = RX + 9; b.z = (rnd() - 0.5) * RZ * 1.4; } if (Math.abs(b.z) > RZ) b.vz = -b.vz; }

      // ----- draw -----
      // the ground rushes up; in the landing everyone but the lander keeps falling
      const D = phase === 'land' ? depthAt(PULL) - (LAND - pt) * 10 : depthAt(alt);
      ground.position.set(Math.sin(jump * 2.1) * 60 + tJ * 0.8, -D, Math.cos(jump * 1.7) * 60); ground.rotation.y = jump * 0.9 + tJ * 0.004;
      scene.fog.near = D * 0.5; scene.fog.far = D * (1.6 + (1 - alt / TOP) * 6);
      // cloud decks: the crowd falls through one at three altitudes
      if (deckNext < DECKS.length && alt <= DECKS[deckNext] && play) { deckNext++; deckY = -170; }
      if (deckY > -9000) { deckY += dt * 85; if (deckY > fitH + 30 || phase === 'land') deckY = -9999; }
      if (deckY > -9000 || deckOn) { deckOn = deckY > -9000; deckP.forEach((p, k) => deckI.set(k, p.x, deckY + p.y0, p.z, p.s, null, deckOn ? 0.8 : 0, 0.45)); deckI.flush(); }
      const wo = deckY > fitH - 14 && deckY < fitH + 16 ? 1 - Math.abs(deckY - fitH - 1) / 15 : 0; el.white.style.opacity = Math.max(0, wo * 0.85).toFixed(2);
      streaks.forEach((s, k) => { s.y += s.v * dt * (phase === 'land' ? 0.4 : 1); if (s.y > fitH + 4) { s.y = -90 + rnd() * 20; s.x = (rnd() - 0.5) * 80; s.z = (rnd() - 0.5) * 50; } streakI.setMatrixAt(k, _m.makeTranslation(s.x, s.y, s.z)); });
      streakI.instanceMatrix.needsUpdate = true;
      let ci = 0, fi = 0; for (const b of banks) for (const p of b.puffs) { const y = CLOUD_Y + Math.sin(T * 0.6 + p.dx) * 0.15; cloudI.set(ci++, b.x + p.dx, y, b.z + p.dz, p.r, null, 1, 0.55); for (const q of p.fl) { const s = 1 + Math.sin(T * 0.8 + q.x * 3) * 0.06; fluffI.set(fi++, b.x + p.dx + q.x, y + q.y, b.z + p.dz + q.z, q.r * s, null, 0.9, 0.7); } }
      cloudI.flush(); fluffI.flush();
      // the flyers, flat on their bellies, heads the way they fly
      F.forEach(f => {
        const c = f.ch, landing = phase === 'land';
        if (landing && f.i !== lander) { f.y -= dt * (8 + (LAND - pt) * 10); f.spin = Math.max(f.spin, 0.4); } else if (!landing) f.y = 0; else f.y += (2 - f.y) * Math.min(1, dt * 1.5);
        if (landing && f.i === lander) c.root.quaternion.setFromEuler(_e.set(0, Math.sin(T * 0.8) * 0.4, Math.sin(T * 1.3) * 0.1)); // hanging under the canopy, upright
        else { Y.set(-Math.sin(f.h), 0, -Math.cos(f.h)); X.crossVectors(Y, Z); _m.makeBasis(X, Y, Z); c.root.quaternion.setFromRotationMatrix(_m); c.root.rotation.z += Math.sin(T * 3 + f.botA) * 0.05; const lm = Math.hypot(f.lx, f.lz); if (lm > 0.02) c.root.quaternion.premultiply(_tilt.setFromAxisAngle(_ax.set(f.lz / lm, 0, -f.lx / lm), lm * 0.55)); }
        c.root.position.set(f.x, f.y, f.z); c.root.scale.setScalar(CS); c.st.spin += f.spin > 0 ? dt * 14 * f.spin : -c.st.spin * Math.min(1, dt * 8);
        c.st.move = landing && f.i === lander ? 'cheer' : f.grab > 0 ? 'swing' : 'tumble'; if (f.grab > 0) c.st.swingT = 1 - f.grab / GRAB_T;
        c.update(T, dt);
        f.tag.position.set(f.x, f.y + 1.8, f.z - 1.6); f.tag.visible = !f.cloud && f.y > -20;
      });
      // the chute: on a back, or loose and tumbling with a glow round it; the canopy over the lander
      if (C.who < 0) { C.spin += dt * 3; pack.position.set(C.x, 0.4, C.z); pack.rotation.set(Math.sin(T * 4) * 0.6, C.spin, Math.cos(T * 3) * 0.6); }
      for (let i = 0; i < ribPos.count; i++) ribPos.setX(i, (i % 2 ? 0.11 : -0.11) + Math.sin(T * 18 - ribY[i] * 5) * ribY[i] * -0.12);
      ribPos.needsUpdate = true;
      const hx = C.who >= 0 ? F[C.who].x : C.x, hz = C.who >= 0 ? F[C.who].z : C.z, hidden = C.who >= 0 && F[C.who].cloud;
      halo.position.set(hx, -0.7, hz); halo.visible = phase !== 'land' && !hidden; const hs = (C.who < 0 ? 1 + Math.sin(T * 8) * 0.15 : 1) * (1 + kickFx * 3); halo.scale.setScalar(hs); halo.material.color.setHex(kickFx > 0 ? 0xffffff : C.who < 0 ? 0xffe14a : 0xff6a2b);
      kickFx = Math.max(0, kickFx - dt);
      if (canopy.visible && lander >= 0) { const w = F[lander]; canopy.position.set(w.x, w.y + 3.8, w.z); canopy.rotation.set(Math.sin(T * 1.3) * 0.08, T * 0.3, Math.cos(T * 1.1) * 0.08); canopy.scale.setScalar(Math.min(1, (LAND - pt) * 3)); }
      // geese
      for (let k = 0; k < MAXB; k++) {
        const b = flock && flock.birds[k]; if (!b || b.x == null) { for (const I of [birdI, wLI, wRI, headI]) I.setMatrixAt(k, _m.makeScale(0, 0, 0)); continue; }
        _q.setFromEuler(_e.set(0, Math.atan2(flock.dx, flock.dz), 0)); _p.set(b.x, 0.3, b.z); _s.set(1.2, 1.2, 1.2); _m.compose(_p, _q, _s); birdI.setMatrixAt(k, _m); headI.setMatrixAt(k, _m);
        const fl = Math.sin(T * 12 + b.ph) * 0.7; const qL = new THREE.Quaternion().setFromEuler(_e.set(0, 0, fl)), qR = new THREE.Quaternion().setFromEuler(_e.set(0, 0, -fl));
        wLI.setMatrixAt(k, new THREE.Matrix4().compose(_p, _q.clone().multiply(qL), _s)); wRI.setMatrixAt(k, new THREE.Matrix4().compose(_p, _q.clone().multiply(qR), _s));
      }
      for (const I of [birdI, wLI, wRI, headI]) I.instanceMatrix.needsUpdate = true;
      // the camera: straight down over the crowd; at the pull it swings round to watch the lander float
      if (phase === 'land' && lander >= 0) { const w = F[lander]; camTo.set(w.x * 0.6, w.y + 8, w.z + 13); look.set(w.x, w.y + 1, w.z); camera.up.set(0, 1, 0); }
      else { // straight down, closing in on where the crowd and the chute are
        let x0 = C.who < 0 ? C.x : 1e9, x1 = C.who < 0 ? C.x : -1e9, z0 = C.who < 0 ? C.z : 1e9, z1 = C.who < 0 ? C.z : -1e9; for (const f of F) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
        const half = Math.max((z1 - z0) / 2 + 4.8, ((x1 - x0) / 2 + 5) / camera.aspect), want = Math.max(0.52, Math.min(1, half / Math.tan(25 * PI / 180) / fitH)), k = phase === 'intro' ? 1 : 1 - Math.exp(-dt * 2.4);
        zoom += (want - zoom) * k; const rz = fitH * Math.tan(25 * PI / 180) * (1 - zoom) + 2, rx = rz * camera.aspect; cx += (Math.max(-rx, Math.min(rx, (x0 + x1) / 2)) - cx) * k; cz += (Math.max(-rz, Math.min(rz, (z0 + z1) / 2 - 1.3)) - cz) * k;
        camTo.set(cx, fitH * zoom, cz + 0.001); look.set(cx, 0, cz); camera.up.set(0, 0, -1); }
      camAt.lerp(camTo, phase === 'intro' && jump === 1 && T < 0.1 ? 1 : 1 - Math.exp(-dt * 3)); if (phase !== 'land') camAt.copy(camTo);
      const shake = (play && alt < 2000 ? 0.06 : 0) + kickFx * 0.3; camera.position.copy(camAt).add(_p.set((Math.random() - 0.5) * shake, 0, (Math.random() - 0.5) * shake)); camera.lookAt(look);
      if (dirty) { dirty = false; roster(); }
    };
    // test hooks: put a flyer somewhere, hand the chute over, send geese at a flyer, end the jump
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = 0; };
    G.give = i => { if (i < 0) drop(0, 0); else { if (C.who >= 0) drop(0, 0); give(i); } };
    G.loose = (x = 0, z = 0) => { if (C.who >= 0) drop(0, 0); C.x = x; C.z = z; C.vx = C.vz = 0; C.lock = -1; };
    G.bird = i => { const f = F[i]; sendFlock(null); flock.x = f.x - flock.dx * 3; flock.z = f.z - flock.dz * 3; flock.birds.forEach(b => b.hit.clear()); };
    G.cloudOver = i => { const f = F[i], b = banks[0]; b.x = f.x - b.puffs[0].dx; b.z = f.z - b.puffs[0].dz; b.vx = 0.001; b.vz = 0; };
    G.skip = () => { if (phase === 'play' || phase === 'intro') { phase = 'play'; tJ = LEN + 1; } };
    G.dispose = () => { for (const f of F) { f.ch.dispose(); f.tag.material.map && f.tag.material.map.dispose(); f.tag.material.dispose(); } pack.traverse(o => o.isMesh && o.userData.baked && o.geometry.dispose()); for (const o of own) o.dispose && o.dispose(); };
    camAt.set(0, fitH, 0.001);
    startJump();
    return G;
  },
};
