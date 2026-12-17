// ---------- WEDDING CRASHERS: nobody here was invited. The open bar is on the far wall. The bride's mom is between you and it. ----------
// A reception hall from above. Everyone sneaks in the side door, grabs a drink at the bar and smuggles it back out the
// side door. The bride's mom walks the room with a cone of sight: moving in it makes her suspicious, and at full
// suspicion she charges. Hold BLEND IN to act natural (dancing on the dance floor makes you invisible).
// Twice a night somebody taps a glass for THE TOAST: anyone moving while the room is frozen is spotted.
// Halfway through, the bride throws the bouquet. No physics engine: everyone is a circle, tables are circles.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, RAD = 0.35, SP = 4.3, SP_CARRY = 3.5, POUR = 1.4; // the bartender takes his time
const BX0 = -11.5, BX1 = 11.5, BZ0 = -7.6, BZ1 = 7.6;          // the hall
const DOOR = { x: -10.6, z: 6.3 }, inDoor = (x, z) => x < -9.3 && z > 4.9;  // the side door (outside = safe)
const BAR = { x0: 4.2, x1: 10.3, z: -5.9 }, atBar = (x, z) => x > BAR.x0 && x < BAR.x1 && z < BAR.z;
const DF = { x0: -3, x1: 3, z0: -1.6, z1: 3.4 }, onFloor = (x, z) => x > DF.x0 && x < DF.x1 && z > DF.z0 && z < DF.z1;
const TABLES = [[-7.5, -3.2], [-7.6, 1.6], [-4.8, 5.4], [-0.4, 6.1], [4.2, 5.6], [8.6, 4.2], [5.8, 0.6], [9.6, -2.2], [5.4, -3.4]];
const T_R = 1.3, T_SIGHT = 0.95;                                  // a table with its chairs blocks you; the table itself blocks her eyes
const RECTS = [{ x0: -10.2, x1: -2.6, z0: -8, z1: -6.5 }, { x0: 4, x1: 10.6, z0: -8, z1: -6.8 }]; // head table, bar
const PATROL = [[-5, -5.2], [2.8, -5.1], [7.4, -5.3], [7.6, -1.4], [3.8, -0.4], [0, 4.4], [-4.8, 2.9], [-4.6, -1.5]];
const CONE_R = 7, CONE_A = 0.62;
const SAY = {
  start: ['NOBODY HERE WAS INVITED', 'ACT LIKE YOU KNOW THE GROOM', 'OPEN BAR. OPEN DOOR. GO.'],
  caught: n => [`MOM THREW ${n} OUT`, `${n}: "I'M HER COUSIN!" (NO)`, `${n} IS NOT ON THE LIST`, `SECURITY WAS MOM. ${n} IS OUT.`],
  spot: n => [`MOM SPOTTED ${n}`, `"WHO INVITED ${n}?"`, `MOM IS COMING FOR ${n}`],
  lost: n => [`${n} VANISHED ON THE DANCE FLOOR`, `MOM LOST ${n}`, `${n} BLENDED IN`],
  score: n => [`${n} SMUGGLED ONE OUT`, `${n}: ONE FOR THE ROAD`, `CHEERS, ${n}`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'wedding', title: 'WEDDING CRASHERS', color: '#FF8FB8', phoneBg: '#1A0C12', music: 'queso', musicVol: 0.38,
  tagline: 'Open bar. Closed guest list. The bride\'s mom has eyes.',
  tags: ['Sneak', 'Everyone together', 'One reception'],
  story: 'Somebody you have never met is getting married, and the bar is free. Get in through the side door, grab drinks, and smuggle them back out to the parking lot. The bride\'s mother knows every single guest by name. You are not one of them.',
  how: ['Move with the stick. Wait at the bar while the bartender pours, then carry the drink out the side door.', 'Moving where the bride\'s mom can see you makes her suspicious. Full suspicion and she charges.', 'Hold BLEND IN to act natural. On the dance floor it makes you invisible, even while she is chasing you.', 'When someone taps a glass for THE TOAST: freeze. Grab the bouquet when it flies.'],
  phone: 'Stick: sneak.\nHold the button: BLEND IN.',
  drinks: 'Every time Mom throws you out, drink 1 (up to 3). The best smuggler hands out 2.',
  wins: 'Most drinks smuggled out wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), LEN = Math.max(20, ctx.opt('wclen', 150)), TOASTS = ctx.opt('wctoast', 1) ? [0.36, 0.74] : [];
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), GOAL = Math.max(3, n * 3);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14090e);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 90);
    scene.add(new THREE.HemisphereLight(0xffe6d0, 0x3a2430, 1.9));
    const sun = new THREE.DirectionalLight(0xfff0e0, 1.3); sun.position.set(-6, 22, 8); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 50 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['wc-clink', 'kenney-interface/glass_002.ogg'], ['wc-grab', 'kenney-interface/glass_005.ogg'], ['wc-out', 'kenney-impact/impactSoft_heavy_004.ogg'], ['wc-score', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.8) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the hall: carpet, walls, the head table, the bar, round tables full of real guests, the dance floor -----
    {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#5a1f2e'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#7a3242'; x.lineWidth = 3;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 9, 0, PI * 2); x.stroke(); x.fillStyle = '#c99a4a'; x.fillRect(14 + i * 32, 14 + j * 32, 4, 4); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(10, 7); tx.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(26, 18)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -PI / 2; g.receiveShadow = true; scene.add(g);
    }
    const hall = new THREE.Group();
    const box = (w, h, d, col, x, y, z, r) => hall.add(P(new THREE.BoxGeometry(w, h, d), col, [x, y, z], r ? { r } : undefined));
    // walls (back and sides; the front is where the camera stands), wainscot and a few gold sconces
    box(26, 3.4, 0.4, 0xf1e4d4, 0, 1.7, -8.2); box(0.4, 3.4, 16.4, 0xf1e4d4, -12.2, 1.7, -0.6); box(0.4, 3.4, 16.4, 0xf1e4d4, 12.2, 1.7, 0);
    box(26, 0.9, 0.46, 0xc9b8a4, 0, 0.45, -8.18);
    for (let i = 0; i < 7; i++) box(0.3, 0.5, 0.2, 0xe8c26a, -10 + i * 3.4, 2.4, -7.95);
    // the side door: a frame, an EXIT sign and a strip of parking lot outside
    box(0.5, 2.6, 0.3, 0x8a5a3a, -12.2, 1.3, 4.9); box(0.5, 0.3, 2.9, 0x8a5a3a, -12.2, 2.6, 6.3); box(0.2, 0.35, 0.9, 0x2bd96a, -11.95, 2.95, 6.3);
    hall.add(P(new THREE.PlaneGeometry(1.8, 3.2), 0x2a2a30, [-10.6, 0.012, 6.2], { r: [-PI / 2, 0, 0] }));
    for (let i = 0; i < 3; i++) hall.add(P(new THREE.PlaneGeometry(0.12, 1.2), 0xf2e14a, [-11.2 + i * 0.6, 0.02, 6.4], { r: [-PI / 2, 0, 0] }));
    // the head table: white cloth, the bride and groom (dressed like a cake topper), flowers
    box(7.6, 0.8, 1.3, 0xffffff, -6.4, 0.4, -7.25);
    for (const [x, col, veil] of [[-6.9, 0xfdfdfd, 1], [-5.9, 0x1a1a22, 0]]) { hall.add(P(new THREE.CylinderGeometry(0.22, veil ? 0.42 : 0.26, 0.9, 10), col, [x, 1.15, -7.55]), P(new THREE.SphereGeometry(0.2, 10, 8), 0xf0c8a8, [x, 1.78, -7.55])); if (veil) hall.add(P(new THREE.ConeGeometry(0.3, 0.7, 10), 0xffffff, [x, 1.7, -7.7])); }
    for (let i = 0; i < 5; i++) { const x = -9.6 + i * 1.6; if (Math.abs(x + 6.4) < 0.9) continue; hall.add(P(new THREE.SphereGeometry(0.22, 8, 6), [0xff8fb8, 0xffffff, 0xf4c2d8][i % 3], [x, 0.95, -6.85])); }
    // the cake
    hall.add(P(new THREE.CylinderGeometry(0.55, 0.55, 0.7, 14), 0xffffff, [-0.8, 0.35, -6.9]), P(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 14), 0xfdf6ec, [-0.8, 0.9, -6.9]), P(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 14), 0xfdf6ec, [-0.8, 1.27, -6.9]), P(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14), 0xfdf6ec, [-0.8, 1.59, -6.9]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xff8fb8, [-0.8, 1.82, -6.9]));
    // the open bar: a long wooden counter, a shelf of bottles, a bartender who does not care
    box(6.6, 1.1, 0.9, 0x6a3a22, 7.3, 0.55, -7.25); box(6.8, 0.12, 1.05, 0x3a2216, 7.3, 1.16, -7.25); box(6.6, 0.12, 0.4, 0x3a2216, 7.3, 2.1, -7.9);
    for (let i = 0; i < 14; i++) hall.add(P(new THREE.CylinderGeometry(0.07, 0.09, 0.42 + (i % 3) * 0.08, 6), [0x2f8a4a, 0x8a3a2a, 0xd8b04a, 0x3a5ab0][i % 4], [4.4 + i * 0.44, 2.4, -7.9]));
    for (let i = 0; i < 6; i++) hall.add(P(new THREE.CylinderGeometry(0.08, 0.06, 0.2, 7), 0xe8f4ff, [5 + i * 1, 1.32, -7.0]));
    hall.add(P(new THREE.CylinderGeometry(0.26, 0.3, 0.9, 10), 0x1a1a1a, [7.3, 1.45, -7.9]), P(new THREE.BoxGeometry(0.5, 0.06, 0.1), 0xffffff, [7.3, 1.82, -7.68]), P(new THREE.SphereGeometry(0.2, 10, 8), 0xd8a886, [7.3, 2.1, -7.9]));
    // round tables with real guests: a cloth, a centrepiece, four seated guests each
    const GUEST = [0x3a5ab0, 0x8a3a6a, 0x2f6a4a, 0xd88a3a, 0x5a3a8a, 0x1a1a22, 0xb04a4a, 0x2a8aa0];
    TABLES.forEach(([tx, tz], ti) => {
      hall.add(P(new THREE.CylinderGeometry(0.95, 1.02, 0.78, 18), 0xfdfaf2, [tx, 0.39, tz]), P(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 8), 0xe8c26a, [tx, 1.02, tz]), P(new THREE.SphereGeometry(0.28, 8, 6), [0xff8fb8, 0xffffff, 0xf4d06a][ti % 3], [tx, 1.36, tz]));
      for (let k = 0; k < 4; k++) {
        if ((ti + k) % 5 === 4) continue; // an empty seat or two
        const a = k / 4 * PI * 2 + ti * 0.7, gx = tx + Math.cos(a) * 1.22, gz = tz + Math.sin(a) * 1.22, col = GUEST[(ti * 3 + k) % GUEST.length];
        hall.add(P(new THREE.CylinderGeometry(0.24, 0.27, 0.62, 8), col, [gx, 0.72, gz]), P(new THREE.SphereGeometry(0.2, 8, 6), [0xf0c8a8, 0xc88a64, 0x8a5a3a][(ti + k) % 3], [gx, 1.2, gz]), P(new THREE.BoxGeometry(0.4, 0.45, 0.4), 0xc9a04a, [gx + Math.cos(a) * 0.12, 0.23, gz + Math.sin(a) * 0.12]));
      }
    });
    // string lights over the dance floor
    for (let i = 0; i < 26; i++) { const t = i / 25, x = -6 + t * 12; hall.add(P(new THREE.SphereGeometry(0.09, 6, 4), [0xffe9a0, 0xffc0d8, 0xbfe8ff][i % 3], [x, 3.4 - Math.sin(t * PI) * 0.6, 0.9 + Math.sin(t * PI * 3) * 0.3])); }
    bake(hall, [], { shadows: true }); scene.add(hall); hall.children.forEach(m => { m.receiveShadow = true; });
    // the dance floor: tiles that change colour with the beat
    const dfc = document.createElement('canvas'); dfc.width = 96; dfc.height = 80; const dfx = dfc.getContext('2d'), dft = keep(new THREE.CanvasTexture(dfc)); dft.colorSpace = THREE.SRGBColorSpace; dft.magFilter = THREE.NearestFilter;
    const DFC = ['#ff4fa0', '#ffd23a', '#3fd0ff', '#9f7aff', '#5aff9a', '#ff7a3a'];
    const paintFloor = b => { for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { dfx.fillStyle = (i + j + b) % 3 === 0 ? DFC[(i * 2 + j + b) % DFC.length] : '#2a1a2a'; dfx.fillRect(i * 16, j * 16, 16, 16); dfx.strokeStyle = '#000'; dfx.strokeRect(i * 16 + 0.5, j * 16 + 0.5, 15, 15); } dft.needsUpdate = true; };
    paintFloor(0);
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(DF.x1 - DF.x0, DF.z1 - DF.z0)), keep(new THREE.MeshBasicMaterial({ map: dft })));
    floor.rotation.x = -PI / 2; floor.position.set((DF.x0 + DF.x1) / 2, 0.02, (DF.z0 + DF.z1) / 2); scene.add(floor);
    // the bar's glow (where to go) and the door's glow (where to bring it)
    const padM = (c) => keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    const barPad = new THREE.Mesh(keep(new THREE.PlaneGeometry(BAR.x1 - BAR.x0, 1.1)), padM(0xffd23a)); barPad.rotation.x = -PI / 2; barPad.position.set((BAR.x0 + BAR.x1) / 2, 0.025, -6.25); scene.add(barPad);
    const doorPad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.4, 2.8)), padM(0x2bd96a)); doorPad.rotation.x = -PI / 2; doorPad.position.set(-10.5, 0.03, 6.25); scene.add(doorPad);

    // ----- the bride's mom: a pink dress like a lampshade, a hat like a satellite dish, and a cone of sight -----
    const mom = { x: PATROL[0][0], z: PATROL[0][1], h: 0, look: 0, wp: 1, wait: 0, st: 'patrol', tgt: null, chaseT: 0, lostT: 0, pause: 0, catches: 0, g: new THREE.Group() };
    {
      const b = Gp(P(new THREE.ConeGeometry(0.62, 1.3, 14), 0xff8fb8, [0, 0.65, 0]), P(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 10), 0xff8fb8, [0, 1.45, 0]), P(new THREE.SphereGeometry(0.24, 12, 10), 0xf0c8a8, [0, 1.92, 0]),
        P(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 18), 0xe85a8a, [0, 2.12, 0]), P(new THREE.CylinderGeometry(0.22, 0.26, 0.22, 12), 0xe85a8a, [0, 2.24, 0]), P(new THREE.SphereGeometry(0.12, 8, 6), 0xffffff, [0.2, 2.3, 0.1]),
        P(new THREE.TorusGeometry(0.2, 0.035, 6, 14), 0xffffff, [0, 1.66, 0.04], { r: [PI / 2 - 0.3, 0, 0] }), P(new THREE.BoxGeometry(0.36, 0.08, 0.05), 0x1a1a1a, [0, 1.96, 0.22]),
        ...[-1, 1].map(s => P(new THREE.CylinderGeometry(0.07, 0.06, 0.6, 8), 0xf0c8a8, [s * 0.32, 1.35, 0], { r: [0, 0, s * 0.35] })));
      bake(b, [], { shadows: true }); mom.g.add(b);
      const arm = P(new THREE.CylinderGeometry(0.07, 0.06, 0.7, 8), 0xf0c8a8, [0, -0.35, 0]); const piv = Gp(arm); piv.position.set(0.3, 1.6, 0); mom.arm = piv; bake(piv, [], { shadows: true }); mom.g.add(piv);
      mom.g.scale.setScalar(1.2); scene.add(mom.g);
      const tag = ctx.nameTag('THE BRIDE\'S MOM', '#FF8FB8', { scale: 1.7 }); tag.position.y = 2.95; mom.g.add(tag);
    }
    const coneM = keep(new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    const cone = new THREE.Mesh(keep(new THREE.CircleGeometry(CONE_R, 20, -CONE_A, CONE_A * 2)), coneM); cone.rotation.x = -PI / 2; const coneG = new THREE.Group(); coneG.add(cone); coneG.position.y = 0.04; scene.add(coneG);
    const CONE_C = new THREE.Color(0xfff2a0), HOT = new THREE.Color(0xff3050);

    // ----- the bouquet -----
    const bq = { on: false, fly: 0, x: 0, z: 0, sx: -6.4, sz: -7.2, g: new THREE.Group() };
    bq.g.add(bake(Gp(P(new THREE.ConeGeometry(0.12, 0.4, 8), 0x3a8a4a, [0, 0.2, 0], { r: [PI, 0, 0] }), P(new THREE.SphereGeometry(0.24, 10, 8), 0xffffff, [0, 0.45, 0]), ...[0, 1, 2, 3].map(i => P(new THREE.SphereGeometry(0.11, 8, 6), 0xff6fa8, [Math.cos(i * 1.6) * 0.17, 0.52, Math.sin(i * 1.6) * 0.17]))), [], { shadows: true }));
    const bqRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.55, 0.75, 24)), padM(0xff8fb8)); bqRing.rotation.x = -PI / 2; bqRing.position.y = 0.04; bq.g.add(bqRing);
    bq.g.visible = false; scene.add(bq.g);

    // ----- the crashers -----
    const glassG = keep(new THREE.CylinderGeometry(0.08, 0.06, 0.2, 8)), glassM = keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0x6a4a00, roughness: 0.3 }));
    const ringG = keep(new THREE.RingGeometry(0.36, 0.48, 22));
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(0.95);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.6 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const q = ctx.nameTag('?', '#FFD23A', { scale: 1.7 }); q.position.y = ch.height + 1.05; q.visible = false; ch.root.add(q);
      const ex = ctx.nameTag('!', '#FF3050', { scale: 2.2 }); ex.position.y = ch.height + 1.1; ex.visible = false; ch.root.add(ex);
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ch.root.add(ring);
      const glass = new THREE.Mesh(glassG, glassM);
      scene.add(ch.root);
      return { seat, i, ch, q, ex, ring, glass, x: 0, z: 0, h: PI / 2, vx: 0, vz: 0, sus: 0, carry: false, stun: 0, blend: false, score: 0, drinks: 0, pour: 0, bouquets: 0, caught: 0, spotted: 0, seenT: 0, bot: { blendT: 0, lane: (i % 4) - 1.5, wob: rnd() * 6 } };
    });
    function toDoor(c, k = c.i) { c.x = DOOR.x + (k % 3) * 0.55 - 0.3; c.z = DOOR.z - 0.9 + Math.floor(k / 3) * 0.6; c.vx = c.vz = 0; c.h = PI / 2; }
    Cs.forEach(c => toDoor(c));

    // ----- the wedding program (HUD) -----
    hud.innerHTML = `<div class="prog"><small>THE RECEPTION</small><b>WEDDING<br>CRASHERS</b><i>open bar until last call</i></div>
      <div class="clock"><small>LAST CALL IN</small><b>2:30</b></div>
      <div class="haul"><small>SMUGGLED OUT</small><b>0</b><i>/ ${GOAL}</i></div>
      <div class="mom"><span>MOM IS</span><b>MINGLING</b></div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><u><i></i></u><b></b></span>`).join('')}</div>
      <div class="say"></div><div class="toast"></div>`;
    const el = { clock: hud.querySelector('.clock b'), haul: hud.querySelector('.haul b'), mom: hud.querySelector('.mom b'), say: hud.querySelector('.say'), toast: hud.querySelector('.toast'), roster: [...hud.querySelectorAll('.roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.querySelector('b').textContent = c.score; e.classList.toggle('carry', c.carry); e.classList.toggle('hot', mom.tgt === c); });

    let T = 0, phase = 'intro', pt = ctx.test ? 1 : 3, beat = 0, beatT = 0, total = 0;
    const toast = { st: 'off', t: 0, next: 0 };
    let bqDone = !ctx.opt('wcbq', 1);
    const G = { scene, camera, done: false, results: [], headline: '', Cs, mom, bq, toastS: toast, LEN, GOAL, get phase() { return phase; }, get T() { return T; }, get total() { return total; } };

    const screen = c => ctx.screen(c.seat, { kind: 'stick', hint: c.carry ? 'Take it out the side door' : 'Sneak to the bar', buttons: [{ label: 'BLEND IN', sub: 'hold: act natural' }] });
    Cs.forEach(c => { screen(c); ctx.status(c.seat, { msg: 'SNEAK IN' }); });
    say(pickOf(SAY.start)); ctx.banner('WEDDING CRASHERS', 'get to the bar. do not get noticed.', ctx.test ? 0.8 : 2.6);

    // ----- the rules -----
    function sees(c) { // is c in her cone, and not behind a table?
      const dx = c.x - mom.x, dz = c.z - mom.z, d = Math.hypot(dx, dz); if (d > CONE_R || d < 0.01) return 0;
      let da = Math.atan2(dx, dz) - mom.look; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > CONE_A && d > 1.2) return 0;
      if (inDoor(c.x, c.z)) return 0;
      for (const [tx, tz] of TABLES) { const ux = dx / d, uz = dz / d, px = tx - mom.x, pz = tz - mom.z, t = px * ux + pz * uz; if (t > 0 && t < d) { const ox = px - ux * t, oz = pz - uz * t; if (ox * ox + oz * oz < T_SIGHT * T_SIGHT) return 0; } }
      return 1.35 - d / CONE_R;
    }
    function spot(c, why) {
      if (mom.tgt === c) return; c.sus = 1; c.spotted++; mom.st = 'chase'; mom.tgt = c; mom.chaseT = 0; mom.lostT = 0;
      say(why || pickOf(SAY.spot(c.seat.name))); ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.18, vol: 0.12 }); ctx.vibrate(c.seat, 300); ctx.status(c.seat, { msg: 'MOM IS COMING' });
    }
    function giveUp(line) { if (mom.tgt) { mom.tgt.sus = 0.45; if (line) say(line); ctx.status(mom.tgt.seat, { msg: mom.tgt.carry ? 'GET IT OUT' : 'SNEAK IN' }); } mom.tgt = null; mom.st = 'patrol'; mom.pause = 1.2; }
    function caught(c) {
      c.caught++; c.sus = 0; c.pour = 0; c.stun = 1.4; if (c.carry) { c.carry = false; c.ch.hold(null); }
      toDoor(c); mom.catches++; mom.tgt = null; mom.st = 'patrol'; mom.pause = 1.6;
      say(pickOf(SAY.caught(c.seat.name))); snd('wc-out', 'thud', 0.9); ctx.vibrate(c.seat, 500); ctx.banner('OUT!', `${c.seat.name}: that is a sip`, 1.4);
      ctx.status(c.seat, { msg: 'THROWN OUT' }); screen(c); roster();
    }
    function grab(c) { c.carry = true; c.drinks++; c.ch.hold(c.glass); snd('wc-grab', 'ding', 0.7); ctx.vibrate(c.seat, 80); ctx.status(c.seat, { msg: 'GOT ONE: OUT THE SIDE DOOR' }); screen(c); roster(); }
    function score(c) {
      c.carry = false; c.ch.hold(null); c.score++; total++; el.haul.textContent = total; el.haul.parentElement.classList.toggle('done', total >= GOAL);
      say(pickOf(SAY.score(c.seat.name))); snd('wc-score', 'ding', 0.7); ctx.status(c.seat, { msg: `${c.score} SMUGGLED` }); screen(c); roster();
      if (total === GOAL) ctx.banner('PARTY CRASHED', 'keep going, the bar is still open', 2);
    }
    G.place = (i, x, z) => { const c = Cs[i]; c.x = x; c.z = z; c.vx = c.vz = 0; c.stun = 0; };
    G.spot = i => spot(Cs[i]);
    G.toast = () => { toast.st = 'warn'; toast.t = ctx.test ? 1 : 2.6; el.toast.innerHTML = '<b>*CLINK CLINK*</b>THE TOAST: FREEZE'; el.toast.classList.add('on'); snd('wc-clink', 'ding', 0.8); };
    G.bouquet = () => { bqDone = true; bq.on = true; bq.fly = 1; let x = 0, z = 0; for (let k = 0; k < 30; k++) { x = -8 + rnd() * 17; z = -4.5 + rnd() * 10; if (!blocked(x, z, 0.6)) break; } bq.x = x; bq.z = z; bq.g.visible = true; say('THE BRIDE THROWS THE BOUQUET'); ctx.banner('BOUQUET!', 'grab it: worth 2', 1.6); };
    G.end = () => { if (phase === 'sneak') { T = LEN; } };
    function blocked(x, z, r) { for (const [tx, tz] of TABLES) if (Math.hypot(x - tx, z - tz) < T_R + r) return true; return false; }
    function pushOut(o, r) {
      for (const [tx, tz] of TABLES) { const dx = o.x - tx, dz = o.z - tz, d = Math.hypot(dx, dz), m = T_R + r; if (d < m && d > 0.0001) { o.x = tx + dx / d * m; o.z = tz + dz / d * m; } }
      for (const R of RECTS) if (o.x > R.x0 - r && o.x < R.x1 + r && o.z > R.z0 - r && o.z < R.z1 + r) o.z = R.z1 + r;
      o.x = Math.max(BX0, Math.min(BX1, o.x)); o.z = Math.max(BZ0, Math.min(BZ1, o.z));
    }
    function finish() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.4; mom.st = 'patrol'; mom.tgt = null;
      const best = Math.max(...Cs.map(c => c.score)), top = best > 0 ? Cs.filter(c => c.score === best) : [];
      for (const c of Cs) { c.ch.st.move = top.includes(c) ? 'cheer' : 'sulk'; ctx.screen(c.seat, { kind: 'wait', title: 'LAST CALL', body: `You smuggled out ${c.score}. Mom threw you out ${c.caught}×.` }); }
      ctx.banner('LAST CALL', total >= GOAL ? `${total} drinks smuggled out: the party is crashed` : `only ${total} of ${GOAL}: amateurs`, pt);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: Math.min(3, c.caught), give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${c.score} smuggled${c.bouquets ? ' · caught the bouquet' : ''}${c.caught ? ` · thrown out ${c.caught}×` : ''}` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} drank the open bar dry` : 'Nobody got a single drink out';
    }

    // bots: to the bar, back to the door; blend when she looks; run for the dance floor when she charges
    function bot(c) {
      const B = c.bot, near = sees(c) > 0 && Math.hypot(c.x - mom.x, c.z - mom.z) < 5.5;
      if (mom.tgt === c) { const fx = (DF.x0 + DF.x1) / 2 + Math.sin(c.i) * 1.5, fz = (DF.z0 + DF.z1) / 2; if (onFloor(c.x, c.z) && Math.hypot(c.x - fx, c.z - fz) < 1.6) return { x: 0, y: 0, hold: true }; return steer(c, fx, fz); }
      if (toast.st === 'freeze' || toast.st === 'warn' && toast.t < 0.6) return { x: 0, y: 0, hold: true };
      if (B.blendT > 0) { B.blendT -= 1 / 60; return { x: 0, y: 0, hold: true }; }
      if (near && c.sus > 0.25 && Math.random() < 0.03) { B.blendT = 0.8 + Math.random() * 1.4; return { x: 0, y: 0, hold: true }; }
      if (bq.on && bq.fly <= 0 && Math.hypot(bq.x - c.x, bq.z - c.z) < 7) return steer(c, bq.x, bq.z);
      return c.carry ? steer(c, DOOR.x + 0.4, DOOR.z) : steer(c, (BAR.x0 + BAR.x1) / 2 + B.lane * 1.3, -6.3);
    }
    function steer(c, gx, gz) {
      let dx = gx - c.x, dz = gz - c.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const gx0 = dx, gz0 = dz;
      for (const [tx, tz] of TABLES) { const ox = tx - c.x, oz = tz - c.z, od = Math.hypot(ox, oz) || 1; if (od < T_R + 1.3 && ox * gx0 + oz * gz0 > 0) { const w = (T_R + 1.3 - od) / 1.3; let px = -oz / od, pz = ox / od; if (px * gx0 + pz * gz0 < 0) { px = -px; pz = -pz; } dx += px * w * 1.6 - ox / od * w * 0.5; dz += pz * w * 1.6 - oz / od * w * 0.5; } }
      dx += Math.sin(T * 0.9 + c.bot.wob) * 0.15; const m = Math.hypot(dx, dz) || 1, s = Math.min(1, d / 0.6);
      return { x: dx / m * s, y: -dz / m * s, hold: false };
    }

    G.update = dt => {
      T += phase === 'sneak' ? dt : 0; pt -= dt;
      beatT -= dt; if (beatT <= 0) { beatT = 0.42; beat++; paintFloor(beat); }
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'sneak'; ctx.banner('GO', '', 0.7); }
      else if (phase === 'over' && pt <= 0 && !G.done) G.done = true;
      const live = phase === 'sneak', left = Math.max(0, LEN - T); el.clock.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; el.clock.parentElement.classList.toggle('late', left < 20);
      if (live && T >= LEN) finish();
      // the toast and the bouquet
      if (live) {
        if (toast.st === 'off' && toast.next < TOASTS.length && T >= TOASTS[toast.next] * LEN) { toast.next++; G.toast(); }
        if (toast.st === 'warn') { toast.t -= dt; if (Math.floor((toast.t + dt) * 3) !== Math.floor(toast.t * 3)) ctx.tone({ type: 'sine', f0: 2600, f1: 2500, dur: 0.06, vol: 0.06 }); if (toast.t <= 0) { toast.st = 'freeze'; toast.t = ctx.test ? 2 : 3.4; el.toast.innerHTML = '<b>TO THE HAPPY COUPLE</b>NOBODY MOVE'; } }
        else if (toast.st === 'freeze') { toast.t -= dt; if (toast.t <= 0) { toast.st = 'off'; el.toast.classList.remove('on'); say('CHEERS. AS YOU WERE.'); } }
        if (!bqDone && T >= LEN * 0.55) G.bouquet();
      }
      if (bq.on) {
        if (bq.fly > 0) { bq.fly = Math.max(0, bq.fly - dt / (ctx.test ? 0.6 : 1.4)); const k = 1 - bq.fly; bq.g.position.set(bq.sx + (bq.x - bq.sx) * k, Math.sin(k * PI) * 5, bq.sz + (bq.z - bq.sz) * k); bq.g.rotation.y += dt * 8; bqRing.visible = bq.fly <= 0; }
        else { bq.g.position.set(bq.x, Math.abs(Math.sin(T * 4)) * 0.15, bq.z); const c = Cs.find(c => c.stun <= 0 && Math.hypot(c.x - bq.x, c.z - bq.z) < 0.8); if (c) { bq.on = false; bq.g.visible = false; c.bouquets++; c.score += 2; total += 2; el.haul.textContent = total; say(`${c.seat.name} CAUGHT THE BOUQUET`); snd('wc-score', 'ding', 0.8); ctx.vibrate(c.seat, 200); c.sus = Math.max(c.sus, 0.6); roster(); } }
      }
      // the crashers
      for (const c of Cs) {
        const k = ctx.ctl(c.seat), b = c.seat.bot && live ? bot(c) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y;
        c.blend = live && (b ? b.hold : k.down(0));
        if (c.stun > 0) { c.stun -= dt; c.vx = c.vz = 0; c.ch.st.move = 'sulk'; }
        else if (!live) { c.vx = c.vz = 0; if (phase === 'intro') c.ch.st.move = 'stand'; }
        else if (c.blend) { c.vx = c.vz = 0; c.ch.st.move = onFloor(c.x, c.z) ? 'dance' : 'drink'; }
        else {
          const m = Math.min(1, Math.hypot(sx, sy)), sp = c.carry ? SP_CARRY : SP;
          c.vx += (sx * sp - c.vx) * Math.min(1, dt * 10); c.vz += (-sy * sp - c.vz) * Math.min(1, dt * 10);
          if (m > 0.15) c.h = Math.atan2(sx, -sy); c.ch.st.move = m > 0.15 ? 'run' : 'stand'; c.ch.st.rate = 12;
        }
        c.x += c.vx * dt; c.z += c.vz * dt; pushOut(c, RAD);
        if (!live || c.stun > 0) continue;
        if (!c.carry && atBar(c.x, c.z)) { if (c.pour === 0) ctx.status(c.seat, { msg: 'POURING…' }); c.pour += dt; if (c.pour >= POUR) { c.pour = 0; grab(c); } } else if (c.pour > 0) { c.pour = 0; if (!c.carry) ctx.status(c.seat, { msg: 'SNEAK IN' }); }
        if (c.carry && inDoor(c.x, c.z)) score(c);
        // her eyes
        const moving = Math.hypot(c.vx, c.vz) > 0.6, v = sees(c);
        if (toast.st === 'freeze' && moving && mom.tgt !== c) { if (mom.st === 'chase') c.sus = Math.max(c.sus, 0.85); else spot(c, `${c.seat.name} MOVED DURING THE TOAST`); }
        if (mom.tgt !== c) {
          if (v > 0 && mom.st !== 'chase') { const rate = 1.3 * v * (c.blend ? (onFloor(c.x, c.z) ? 0 : 0.12) : moving ? 1 : 0.3) * (c.carry ? 1.6 : 1); c.sus = Math.min(1, c.sus + rate * dt); if (c.sus >= 1) spot(c); }
          else c.sus = Math.max(0, c.sus - dt * (inDoor(c.x, c.z) ? 0.6 : 0.22));
        }
        c.q.visible = c.sus > 0.15 && mom.tgt !== c; c.ex.visible = mom.tgt === c; if (c.q.visible) c.q.material.opacity = 0.4 + c.sus * 0.6;
      }
      // the crashers do not stack
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Cs[i], b = Cs[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // the bride's mom
      let mv = 0;
      if (mom.pause > 0) { mom.pause -= dt; mom.look = mom.h + Math.sin(T * 2.2) * 0.5; }
      else if (mom.st === 'chase' && mom.tgt && live) {
        const c = mom.tgt, dx = c.x - mom.x, dz = c.z - mom.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(5.6, 4.6 + mom.catches * 0.12);
        mom.chaseT += dt; mom.h = Math.atan2(dx, dz); mom.look = mom.h; mom.x += dx / d * sp * dt; mom.z += dz / d * sp * dt; mv = sp;
        const hidden = c.blend && onFloor(c.x, c.z), lost = !sees(c) && !hidden;
        mom.lostT = hidden ? mom.lostT + dt * 1.4 : lost ? mom.lostT + dt : Math.max(0, mom.lostT - dt);
        if (d < 0.85) caught(c);
        else if (inDoor(c.x, c.z)) giveUp(`${c.seat.name} RAN OUTSIDE. MOM IS NOT GOING OUT THERE.`);
        else if (mom.lostT > (hidden ? 1 : 2.5)) giveUp(pickOf(SAY.lost(c.seat.name)));
        else if (mom.chaseT > 9) giveUp('MOM NEEDS TO SIT DOWN');
      } else if (live || phase === 'intro') {
        if (mom.st === 'chase') { mom.st = 'patrol'; mom.tgt = null; }
        const [wx, wz] = PATROL[mom.wp], dx = wx - mom.x, dz = wz - mom.z, d = Math.hypot(dx, dz);
        if (mom.wait > 0) { mom.wait -= dt; mom.look = mom.h + Math.sin((1.6 - mom.wait) * 2.6) * 0.9; if (mom.wait <= 0) mom.wp = (mom.wp + 1) % PATROL.length; }
        else if (d < 0.2) mom.wait = 1.6;
        else { const sp = 2.3; mom.h += Math.atan2(Math.sin(Math.atan2(dx, dz) - mom.h), Math.cos(Math.atan2(dx, dz) - mom.h)) * Math.min(1, dt * 6); mom.look = mom.h + Math.sin(T * 1.3) * 0.35; mom.x += dx / d * Math.min(d, sp * dt); mom.z += dz / d * Math.min(d, sp * dt); mv = sp; }
      }
      pushOut(mom, 0.45);
      const bob = mv ? Math.abs(Math.sin(T * (mv > 3 ? 14 : 8))) * 0.08 : 0;
      mom.g.position.set(mom.x, bob, mom.z); mom.g.rotation.y = mom.look; mom.arm.rotation.x = mom.st === 'chase' ? -PI / 2 + Math.sin(T * 12) * 0.2 : 0;
      coneG.position.set(mom.x, 0.04, mom.z); coneG.rotation.y = mom.look - PI / 2; coneG.visible = live || phase === 'intro';
      coneM.color.copy(mom.st === 'chase' ? HOT : CONE_C); coneM.opacity = mom.st === 'chase' ? 0.26 : toast.st === 'freeze' ? 0.32 : 0.2;
      el.mom.textContent = toast.st === 'freeze' ? 'LISTENING TO THE TOAST' : mom.st === 'chase' ? `AFTER ${mom.tgt.seat.name}` : mom.pause > 0 ? 'FIXING HER HAT' : Cs.some(c => c.sus > 0.5) ? 'SUSPICIOUS' : 'MINGLING';
      el.mom.parentElement.classList.toggle('hot', mom.st === 'chase');
      // draw the crashers, and the roster's suspicion bars
      for (const c of Cs) {
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
        c.ring.material.opacity = mom.tgt === c ? 0.5 + Math.abs(Math.sin(T * 8)) * 0.5 : 0.85; c.ring.scale.setScalar(c.pour > 0 ? 1 + c.pour / POUR * 0.9 : 1);
      }
      el.roster.forEach((e, i) => { e.querySelector('i').style.width = (Cs[i].sus * 100).toFixed(0) + '%'; });
      if ((T * 4 | 0) !== ((T - dt) * 4 | 0)) roster();
      barPad.material.opacity = 0.22 + Math.sin(T * 4) * 0.08; doorPad.material.opacity = Cs.some(c => c.carry) ? 0.34 + Math.sin(T * 6) * 0.12 : 0.18;
      // the camera: a fixed wedding-videographer view of the whole hall, pulled back on narrow screens
      const back = Math.max(1, 1.75 / Math.max(0.5, camera.aspect));
      camera.position.set(0, 21.5 * back, 13.2 * back + 0.6); camera.lookAt(0, 0, 0.6);
    };
    G.dispose = () => { for (const c of Cs) { c.ch.hold(null); c.ch.dispose(); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    roster();
    return G;
  },
};
