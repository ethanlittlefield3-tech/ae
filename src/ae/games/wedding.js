// ---------- WEDDING CRASHERS: nobody here was invited. The open bar is on the far wall. The bride's mom is between you and it. ----------
// A big reception hall from above, with a camera that follows the crashers. Everyone sneaks in the side door, waits at the
// bar for a drink and smuggles it back out the side door. Two people walk the room with a cone of sight: the bride's mom
// and the wedding planner. Moving in a cone builds suspicion; at full suspicion she charges. Hold BLEND IN to act
// natural (dancing on the dance floor makes you invisible). Twice a night somebody taps a glass for THE TOAST: anyone
// moving while the room is frozen is spotted. Halfway through, the bride throws the bouquet.
// No physics engine: everyone is a circle, tables are circles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { glowTex, halos, pools } from '../dress.js';
import { rng } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, RAD = 0.42, SP = 4.6, SP_CARRY = 3.8, POUR = 1.4; // the bartender takes his time
const BX0 = -19.6, BX1 = 19.6, BZ0 = -11.6, BZ1 = 11.6;                // the hall: 40 by 24
const DOOR = { x: -18.3, z: 10 }, inDoor = (x, z) => x < -17 && z > 8.5;  // the side door (outside = safe)
const BAR = { x0: 8, x1: 17.2, z: -9.9 }, atBar = (x, z) => x > BAR.x0 && x < BAR.x1 && z < BAR.z;
const DF = { x0: -4, x1: 4, z0: -3.5, z1: 4.5 }, onFloor = (x, z) => x > DF.x0 && x < DF.x1 && z > DF.z0 && z < DF.z1;
const TABLES = [
  [-15.5, -6.5], [-11, -6.5], [-15.5, -2], [-11, -2], [-15.5, 2.5], [-11, 2.5], [-11, 7],   // the left block (one table left out by the door)
  [11, -6.5], [15.5, -6.5], [11, -2], [15.5, -2], [11, 2.5], [15.5, 2.5], [11, 7], [15.5, 7], // the right block
  [-5.5, 8.2], [0, 8.4], [5.5, 8.2], [-6.5, -7.6], [6.5, -7.6], [0, -7.4],                // the front row, the back row
];
const TX = TABLES.map(t => t[0]), TZ = TABLES.map(t => t[1]), NT = TABLES.length; // (plain numbers for the loops that run for everybody every frame)
const T_R = 1.3, T_SIGHT = 0.95;                                  // a table with its chairs blocks you; the table itself blocks her eyes
const RECTS = [{ x0: -17.6, x1: -5.4, z0: -12, z1: -10.5 }, { x0: -4.3, x1: -2.7, z0: -12, z1: -10.3 }, { x0: 7.8, x1: 17.4, z0: -12, z1: -10.8 }]; // head table, cake, bar
// who walks where: the bride's mom keeps to the middle and the bar, the planner to the left side and the front
const WATCH = [
  { id: 'mom', name: 'THE BRIDE\'S MOM', short: 'MOM', css: '#FF8FB8', walk: 2.4, run: 4.9, coneR: 8, coneA: 0.62, idle: 'MINGLING',
    patrol: [[-2, -9.4], [8.5, -9.4], [13.25, -8.6], [13.25, 0.25], [8.3, 4.75], [0, 5.9], [-8.2, 0.25], [-8.2, -4.4]] },
  { id: 'planner', name: 'THE WEDDING PLANNER', short: 'PLANNER', css: '#B9B4FF', walk: 2.1, run: 4.6, coneR: 7, coneA: 0.5, idle: 'ON HER HEADSET',
    patrol: [[-13.25, -8.8], [-13.25, 4.75], [-8.3, 10.3], [8.3, 10.3], [8.3, 0.25], [8.3, -4.4], [-8.2, -4.4], [-13.25, -4.3]] },
];
const SAY = {
  start: ['NOBODY HERE WAS INVITED', 'ACT LIKE YOU KNOW THE GROOM', 'OPEN BAR. OPEN DOOR. GO.'],
  caught: (n, w) => [`${w} THREW ${n} OUT`, `${n}: "I'M HER COUSIN!" (NO)`, `${n} IS NOT ON THE LIST`, `SECURITY WAS ${w}. ${n} IS OUT.`],
  spot: (n, w) => [`${w} SPOTTED ${n}`, `"WHO INVITED ${n}?"`, `${w} IS COMING FOR ${n}`],
  lost: (n, w) => [`${n} VANISHED ON THE DANCE FLOOR`, `${w} LOST ${n}`, `${n} BLENDED IN`],
  score: n => [`${n} SMUGGLED ONE OUT`, `${n}: ONE FOR THE ROAD`, `CHEERS, ${n}`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'wedding', title: 'WEDDING CRASHERS', color: '#FF8FB8', phoneBg: '#1A0C12', music: 'queso', musicVol: 0.38,
  tagline: 'Open bar. Closed guest list. The bride\'s mom has eyes.',
  tags: ['Sneak', 'Everyone together', 'One reception'],
  story: 'Somebody you have never met is getting married in a very big ballroom, and the bar is free. Get in through the side door, grab drinks, and smuggle them back out to the parking lot. The bride\'s mother knows every single guest by name, and the wedding planner has a clipboard. You are not on it.',
  how: ['Move with the stick. Wait at the bar while the bartender pours, then carry the drink out the side door.', 'Moving where the bride\'s mom or the planner can see you makes them suspicious. Full suspicion and they charge.', 'Hold BLEND IN to act natural. On the dance floor it makes you invisible, even while they are chasing you.', 'When someone taps a glass for THE TOAST: freeze. Grab the bouquet when it flies.'],
  phone: 'Stick: sneak.\nHold the button: BLEND IN.',
  drinks: 'Every time you get thrown out, drink 1 (up to 3). The best smuggler hands out 2.',
  wins: 'Most drinks smuggled out wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), LEN = Math.max(20, ctx.opt('wclen', 180)), TOASTS = ctx.opt('wctoast', 1) ? [0.36, 0.74] : [];
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), GOAL = Math.max(3, n * 2), NW = Math.max(1, Math.min(2, ctx.opt('wcwatch', 2)));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14090e);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 140);
    scene.add(new THREE.HemisphereLight(0xffe6d0, 0x3a2430, 1.7));
    const sun = new THREE.DirectionalLight(0xfff0e0, 1.3); sun.position.set(-8, 30, 10); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 16, bottom: -16, near: 1, far: 70 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['wc-clink', 'kenney-interface/glass_002.ogg'], ['wc-grab', 'kenney-interface/glass_005.ogg'], ['wc-out', 'kenney-impact/impactSoft_heavy_004.ogg'], ['wc-score', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.8) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the hall: carpet, walls, the head table, the bar, round tables full of real guests, the dance floor -----
    {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#5a1f2e'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#7a3242'; x.lineWidth = 3;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 9, 0, PI * 2); x.stroke(); x.fillStyle = '#c99a4a'; x.fillRect(14 + i * 32, 14 + j * 32, 4, 4); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(17, 11); tx.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(44, 28)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -PI / 2; g.receiveShadow = true; scene.add(g);
    }
    const hall = new THREE.Group();
    const box = (w, h, d, col, x, y, z, r) => hall.add(P(new THREE.BoxGeometry(w, h, d), col, [x, y, z], r ? { r } : undefined));
    // walls (back and sides; the front is where the camera stands), wainscot, gold sconces, two big windows of night sky
    box(40.8, 3.8, 0.4, 0xf1e4d4, 0, 1.9, -12.2); box(0.4, 3.8, 20.6, 0xf1e4d4, -20.2, 1.9, -1.9); box(0.4, 3.8, 24.4, 0xf1e4d4, 20.2, 1.9, 0);
    box(40.8, 0.9, 0.46, 0xc9b8a4, 0, 0.45, -12.18);
    for (let i = 0; i < 11; i++) box(0.3, 0.5, 0.2, 0xe8c26a, -18 + i * 3.6, 2.7, -11.95);
    for (const x of [-0.5, 3.5]) { box(2.6, 1.8, 0.1, 0x1a2a4a, x - 2, 2.2, -11.98); box(2.8, 0.12, 0.14, 0xe8c26a, x - 2, 1.27, -11.95); }
    // the side door: a frame, an EXIT sign and a strip of parking lot outside
    box(0.5, 2.6, 0.3, 0x8a5a3a, -20.2, 1.3, 8.5); box(0.5, 0.3, 3.2, 0x8a5a3a, -20.2, 2.6, 10.1); box(0.2, 0.35, 0.9, 0x2bd96a, -19.95, 2.95, 10.1);
    hall.add(P(new THREE.PlaneGeometry(2.6, 3.2), 0x2a2a30, [-18.3, 0.012, 10], { r: [-PI / 2, 0, 0] }));
    for (let i = 0; i < 3; i++) hall.add(P(new THREE.PlaneGeometry(0.12, 1.2), 0xf2e14a, [-19.1 + i * 0.7, 0.02, 10.2], { r: [-PI / 2, 0, 0] }));
    // the head table: white cloth, the bride and groom (dressed like a cake topper), the bridal party, flowers
    box(12, 0.8, 1.3, 0xffffff, -11.5, 0.4, -11.25);
    for (const [x, col, veil] of [[-12, 0xfdfdfd, 1], [-11, 0x1a1a22, 0], [-15.5, 0xd86a9a, 0], [-14, 0xd86a9a, 0], [-8.5, 0x1a1a22, 0], [-7, 0x1a1a22, 0]]) { hall.add(P(new THREE.CylinderGeometry(0.22, veil ? 0.42 : 0.26, 0.9, 10), col, [x, 1.15, -11.55]), P(new THREE.SphereGeometry(0.2, 10, 8), 0xf0c8a8, [x, 1.78, -11.55])); if (veil) hall.add(P(new THREE.ConeGeometry(0.3, 0.7, 10), 0xffffff, [x, 1.7, -11.7])); }
    for (let i = 0; i < 8; i++) { const x = -16.8 + i * 1.6; if (Math.abs(x + 11.5) < 0.9) continue; hall.add(P(new THREE.SphereGeometry(0.22, 8, 6), [0xff8fb8, 0xffffff, 0xf4c2d8][i % 3], [x, 0.95, -10.85])); }
    // the cake
    hall.add(P(new THREE.CylinderGeometry(0.55, 0.55, 0.7, 14), 0xffffff, [-3.5, 0.35, -11]), P(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 14), 0xfdf6ec, [-3.5, 0.9, -11]), P(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 14), 0xfdf6ec, [-3.5, 1.27, -11]), P(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14), 0xfdf6ec, [-3.5, 1.59, -11]), P(new THREE.SphereGeometry(0.1, 8, 6), 0xff8fb8, [-3.5, 1.82, -11]));
    // the open bar: a long wooden counter, a shelf of bottles, two bartenders who do not care
    box(9.4, 1.1, 0.9, 0x6a3a22, 12.6, 0.55, -11.25); box(9.6, 0.12, 1.05, 0x3a2216, 12.6, 1.16, -11.25); box(9.4, 0.12, 0.4, 0x3a2216, 12.6, 2.1, -11.9);
    for (let i = 0; i < 20; i++) hall.add(P(new THREE.CylinderGeometry(0.07, 0.09, 0.42 + (i % 3) * 0.08, 6), [0x2f8a4a, 0x8a3a2a, 0xd8b04a, 0x3a5ab0][i % 4], [8.4 + i * 0.44, 2.4, -11.9]));
    for (let i = 0; i < 9; i++) hall.add(P(new THREE.CylinderGeometry(0.08, 0.06, 0.2, 7), 0xe8f4ff, [8.6 + i * 1, 1.32, -11]));
    for (const x of [10.8, 14.4]) hall.add(P(new THREE.CylinderGeometry(0.26, 0.3, 0.9, 10), 0x1a1a1a, [x, 1.45, -11.9]), P(new THREE.BoxGeometry(0.5, 0.06, 0.1), 0xffffff, [x, 1.82, -11.68]), P(new THREE.SphereGeometry(0.2, 10, 8), 0xd8a886, [x, 2.1, -11.9]));
    // a gift table and a DJ booth along the right wall
    box(1.2, 0.8, 3.4, 0xfdfaf2, 19.2, 0.4, -2); for (let i = 0; i < 5; i++) box(0.5, 0.4 + (i % 2) * 0.2, 0.5, [0xff8fb8, 0x3fd0ff, 0xffd23a][i % 3], 19.2, 1, -3.3 + i * 0.65);
    box(1.4, 1.1, 2.6, 0x1a1a22, 19, 0.55, 5); box(0.6, 0.6, 0.6, 0x2a2a3a, 19, 1.4, 4); box(0.6, 0.6, 0.6, 0x2a2a3a, 19, 1.4, 6);
    // round tables with real guests: a cloth, a centrepiece, four seated guests each
    const GUEST = [0x3a5ab0, 0x8a3a6a, 0x2f6a4a, 0xd88a3a, 0x5a3a8a, 0x1a1a22, 0xb04a4a, 0x2a8aa0];
    TABLES.forEach(([tx, tz], ti) => {
      hall.add(P(new THREE.CylinderGeometry(0.95, 1.02, 0.78, 16), 0xfdfaf2, [tx, 0.39, tz]), P(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 6), 0xe8c26a, [tx, 1.02, tz]), P(new THREE.SphereGeometry(0.28, 8, 6), [0xff8fb8, 0xffffff, 0xf4d06a][ti % 3], [tx, 1.36, tz]));
      for (let k = 0; k < 4; k++) {
        if ((ti + k) % 5 === 4) continue; // an empty seat or two
        const a = k / 4 * PI * 2 + ti * 0.7, gx = tx + Math.cos(a) * 1.22, gz = tz + Math.sin(a) * 1.22, col = GUEST[(ti * 3 + k) % GUEST.length];
        hall.add(P(new THREE.CylinderGeometry(0.24, 0.27, 0.62, 7), col, [gx, 0.72, gz]), P(new THREE.SphereGeometry(0.2, 8, 6), [0xf0c8a8, 0xc88a64, 0x8a5a3a][(ti + k) % 3], [gx, 1.2, gz]), P(new THREE.BoxGeometry(0.4, 0.45, 0.4), 0xc9a04a, [gx + Math.cos(a) * 0.12, 0.23, gz + Math.sin(a) * 0.12]));
      }
    });
    bake(hall, [], { shadows: true }); scene.add(hall); hall.children.forEach(m => { m.receiveShadow = true; });
    // the lights of the room, each one a glow: string lights over the dance floor (they twinkle), a candle on every table,
    // the gold sconces washing the back wall, and the dance floor's colour spilling onto the carpet
    const soft = glowTex(keep), at = [0, 21.5, 14];
    const bulbs = []; for (const s of [-1, 1]) for (let i = 0; i < 30; i++) { const t = i / 29, x = -9 + t * 18, y = 3.8 - Math.sin(t * PI) * 0.7, z = 0.5 + s * 2.4 + Math.sin(t * PI * 3) * 0.3, c = [0xffe9a0, 0xffc0d8, 0xbfe8ff][i % 3]; bulbs.push([x, y, z, 0.42, c, 0.75], [x, y, z, 0.11, 0xffffff, 1.4]); }
    const strings = halos(keep, bulbs, { at, tex: soft }); scene.add(strings);
    scene.add(halos(keep, [...TABLES.map(([tx, tz]) => [tx, 1.3, tz, 0.75, 0xffb45a, 0.42]), ...Array.from({ length: 11 }, (_, i) => [-18 + i * 3.6, 2.9, -11.75, 1.25, 0xffc47a, 0.42])], { at, tex: soft }));
    const spill = pools(keep, [[(DF.x0 + DF.x1) / 2, (DF.z0 + DF.z1) / 2, 7.2, 6.6, 0xff5fb0, 0.22], [(BAR.x0 + BAR.x1) / 2, -9.6, 6.5, 2.6, 0xffb040, 0.16]], { tex: soft }); scene.add(spill);
    // the dance floor: tiles that change colour with the beat
    const dfc = document.createElement('canvas'); dfc.width = 128; dfc.height = 128; const dfx = dfc.getContext('2d'), dft = keep(new THREE.CanvasTexture(dfc)); dft.colorSpace = THREE.SRGBColorSpace; dft.magFilter = THREE.NearestFilter;
    const DFC = ['#ff4fa0', '#ffd23a', '#3fd0ff', '#9f7aff', '#5aff9a', '#ff7a3a'];
    const paintFloor = b => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { dfx.fillStyle = (i + j + b) % 3 === 0 ? DFC[(i * 2 + j + b) % DFC.length] : '#2a1a2a'; dfx.fillRect(i * 16, j * 16, 16, 16); dfx.strokeStyle = '#000'; dfx.strokeRect(i * 16 + 0.5, j * 16 + 0.5, 15, 15); } dft.needsUpdate = true; };
    paintFloor(0);
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(DF.x1 - DF.x0, DF.z1 - DF.z0)), keep(new THREE.MeshBasicMaterial({ map: dft })));
    floor.rotation.x = -PI / 2; floor.position.set((DF.x0 + DF.x1) / 2, 0.02, (DF.z0 + DF.z1) / 2); scene.add(floor);
    // the bar's glow (where to go) and the door's glow (where to bring it)
    const padM = (c) => keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    const barPad = new THREE.Mesh(keep(new THREE.PlaneGeometry(BAR.x1 - BAR.x0, 1.1)), padM(0xffd23a)); barPad.rotation.x = -PI / 2; barPad.position.set((BAR.x0 + BAR.x1) / 2, 0.025, -10.25); scene.add(barPad);
    const doorPad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.8, 3.2)), padM(0x2bd96a)); doorPad.rotation.x = -PI / 2; doorPad.position.set(-18.3, 0.03, 10); scene.add(doorPad);

    // ----- the watchers: the bride's mom (a pink dress like a lampshade, a hat like a satellite dish) and the planner (headset, clipboard) -----
    const HOT = new THREE.Color(0xff3050);
    const W = WATCH.slice(0, NW).map((d, wi) => {
      const w = { ...d, wi, x: d.patrol[0][0], z: d.patrol[0][1], h: 0, look: 0, wp: 1, wait: 0, st: 'patrol', tgt: null, chaseT: 0, lostT: 0, pause: 0, catches: 0, g: new THREE.Group() };
      const skin = 0xf0c8a8, b = d.id === 'mom'
        ? Gp(P(new THREE.ConeGeometry(0.62, 1.3, 14), 0xff8fb8, [0, 0.65, 0]), P(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 10), 0xff8fb8, [0, 1.45, 0]), P(new THREE.SphereGeometry(0.24, 12, 10), skin, [0, 1.92, 0]),
          P(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 18), 0xe85a8a, [0, 2.12, 0]), P(new THREE.CylinderGeometry(0.22, 0.26, 0.22, 12), 0xe85a8a, [0, 2.24, 0]), P(new THREE.SphereGeometry(0.12, 8, 6), 0xffffff, [0.2, 2.3, 0.1]),
          P(new THREE.TorusGeometry(0.2, 0.035, 6, 14), 0xffffff, [0, 1.66, 0.04], { r: [PI / 2 - 0.3, 0, 0] }), P(new THREE.BoxGeometry(0.36, 0.08, 0.05), 0x1a1a1a, [0, 1.96, 0.22]),
          ...[-1, 1].map(s => P(new THREE.CylinderGeometry(0.07, 0.06, 0.6, 8), skin, [s * 0.32, 1.35, 0], { r: [0, 0, s * 0.35] })))
        : Gp(P(new THREE.CylinderGeometry(0.3, 0.42, 1.1, 12), 0x2b2b3a, [0, 0.55, 0]), P(new THREE.CylinderGeometry(0.26, 0.3, 0.6, 10), 0x2b2b3a, [0, 1.4, 0]), P(new THREE.SphereGeometry(0.23, 12, 10), 0xc88a64, [0, 1.9, 0]),
          P(new THREE.SphereGeometry(0.25, 12, 8, 0, PI * 2, 0, PI / 2), 0x3a2216, [0, 1.95, -0.02]), P(new THREE.SphereGeometry(0.14, 8, 6), 0x3a2216, [0, 2.0, -0.26]),
          P(new THREE.TorusGeometry(0.25, 0.03, 6, 16, PI), 0x111111, [0, 1.95, 0], { r: [0, PI / 2, 0] }), P(new THREE.BoxGeometry(0.04, 0.04, 0.22), 0x111111, [0.2, 1.84, 0.12]),
          P(new THREE.BoxGeometry(0.34, 0.46, 0.04), 0xc9a04a, [-0.2, 1.3, 0.3], { r: [-0.5, 0.3, 0] }), P(new THREE.BoxGeometry(0.28, 0.36, 0.02), 0xffffff, [-0.2, 1.31, 0.33], { r: [-0.5, 0.3, 0] }),
          P(new THREE.CylinderGeometry(0.07, 0.06, 0.6, 8), 0xc88a64, [-0.32, 1.35, 0.1], { r: [-0.8, 0, -0.2] }));
      bake(b, [], { shadows: true }); w.g.add(b);
      const piv = Gp(P(new THREE.CylinderGeometry(0.07, 0.06, 0.7, 8), d.id === 'mom' ? skin : 0x2b2b3a, [0, -0.35, 0])); piv.position.set(0.3, 1.6, 0); w.arm = piv; bake(piv, [], { shadows: true }); w.g.add(piv);
      w.g.scale.setScalar(1.45); scene.add(w.g);
      const tag = ctx.nameTag(d.name, d.css, { scale: 1.6 }); tag.position.y = 2.95; w.g.add(tag); w.tag = tag;
      w.coneM = keep(new THREE.MeshBasicMaterial({ color: d.id === 'mom' ? 0xfff2a0 : 0xd8d0ff, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending })); w.coneC = w.coneM.color.clone();
      const cone = new THREE.Mesh(keep(new THREE.CircleGeometry(d.coneR, 20, -d.coneA, d.coneA * 2)), w.coneM); cone.rotation.x = -PI / 2; w.coneG = new THREE.Group(); w.coneG.add(cone); w.coneG.position.y = 0.04 + wi * 0.005; scene.add(w.coneG);
      return w;
    });
    const mom = W[0];

    // ----- the bouquet -----
    const bq = { on: false, fly: 0, x: 0, z: 0, sx: -11.5, sz: -11.2, g: new THREE.Group() };
    bq.g.add(bake(Gp(P(new THREE.ConeGeometry(0.12, 0.4, 8), 0x3a8a4a, [0, 0.2, 0], { r: [PI, 0, 0] }), P(new THREE.SphereGeometry(0.24, 10, 8), 0xffffff, [0, 0.45, 0]), ...[0, 1, 2, 3].map(i => P(new THREE.SphereGeometry(0.11, 8, 6), 0xff6fa8, [Math.cos(i * 1.6) * 0.17, 0.52, Math.sin(i * 1.6) * 0.17]))), [], { shadows: true }));
    const bqRing = new THREE.Mesh(keep(new THREE.RingGeometry(0.55, 0.75, 24)), padM(0xff8fb8)); bqRing.rotation.x = -PI / 2; bqRing.position.y = 0.04; bq.g.add(bqRing);
    bq.g.visible = false; scene.add(bq.g);

    // ----- the crashers -----
    const glassG = keep(new THREE.CylinderGeometry(0.08, 0.06, 0.2, 8)), glassM = keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0x6a4a00, roughness: 0.3 }));
    // each crasher stands on a puck in their colour (a tinted middle, a thick ring, a dark rim): among a hundred seated
    // guests on a busy carpet it is what says which one is you. The alpha rides in the vertex colours, the colour is the material's
    const ringG = (() => { const part = (g, c, a) => { const nv = g.attributes.position.count, cl = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) cl.set([c, c, c, a], i * 4); g.setAttribute('color', new THREE.BufferAttribute(cl, 4)); return g.toNonIndexed(); };
      const parts = [part(new THREE.CircleGeometry(0.36, 24), 1, 0.34), part(new THREE.RingGeometry(0.36, 0.58, 28), 1, 1), part(new THREE.RingGeometry(0.58, 0.68, 28), 0, 0.6)];
      const g = mergeGeometries(parts); parts.forEach(x => x.dispose()); return keep(g); })();
    { const g = new THREE.Mesh(glassG, glassM); g.visible = false; scene.add(g); } // (a hidden glass in the room from the start, so its shader is made as the game comes up, not at the first drink)
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(1.3);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.35 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const q = ctx.nameTag('?', '#FFD23A', { scale: 1.7 }); q.position.y = ch.height + 1.05; q.visible = false; ch.root.add(q);
      const ex = ctx.nameTag('!', '#FF3050', { scale: 2.2 }); ex.position.y = ch.height + 1.1; ex.visible = false; ch.root.add(ex);
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ch.root.add(ring);
      const glass = new THREE.Mesh(glassG, glassM);
      scene.add(ch.root);
      return { seat, i, ch, tag, tag0: tag.scale.clone(), q, ex, ring, glass, x: 0, z: 0, h: PI / 2, vx: 0, vz: 0, sus: 0, carry: false, stun: 0, idle: 0, blend: false, score: 0, drinks: 0, pour: 0, bouquets: 0, caught: 0, spotted: 0, bot: { blendT: 0, lane: (i % 4) - 1.5, wob: rnd() * 6 } };
    });
    function toDoor(c, k = c.i) { c.x = DOOR.x + (k % 3) * 0.6 - 0.4; c.z = DOOR.z - 0.6 + Math.floor(k / 3) * 0.6; c.vx = c.vz = 0; c.h = PI / 2; }
    Cs.forEach(c => toDoor(c));
    const chaser = c => W.find(w => w.tgt === c) || null;

    // ----- the wedding program (HUD) -----
    hud.innerHTML = `<div class="prog"><small>THE RECEPTION</small><b>WEDDING<br>CRASHERS</b><i>open bar until last call</i></div>
      <div class="clock"><small>LAST CALL IN</small><b>3:00</b></div>
      <div class="haul"><small>SMUGGLED OUT</small><b>0</b><i>/ ${GOAL}</i></div>
      <div class="mom">${W.map(w => `<span style="--wc:${w.css}">${w.short}</span><b>${w.idle}</b>`).join('')}</div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><u><i></i></u><b></b></span>`).join('')}</div>
      <div class="say"></div><div class="toast"></div>`;
    const el = { clock: hud.querySelector('.clock b'), haul: hud.querySelector('.haul b'), wst: [...hud.querySelectorAll('.mom b')], say: hud.querySelector('.say'), toast: hud.querySelector('.toast'), roster: [...hud.querySelectorAll('.roster span')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const roster = () => el.roster.forEach((e, i) => { const c = Cs[i]; e.querySelector('b').textContent = c.score; e.classList.toggle('carry', c.carry); e.classList.toggle('hot', !!chaser(c)); });

    let T = 0, phase = 'intro', pt = ctx.test ? 1 : 3, beat = 0, beatT = 0, total = 0;
    const toast = { st: 'off', t: 0, next: 0 };
    let bqDone = !ctx.opt('wcbq', 1);
    const shot = framer(camera, { pitch: 1, side: 0.86, top: 0.74, bottom: 0.8, out: 3.2, into: 1.2, pan: 2.2 });
    const G = { scene, camera, done: false, results: [], headline: '', Cs, W, mom, planner: W[1] || null, bq, toastS: toast, LEN, GOAL, get phase() { return phase; }, get T() { return T; }, get total() { return total; } };

    const screen = c => ctx.screen(c.seat, { kind: 'stick', hint: c.carry ? 'Take it out the side door' : 'Sneak to the bar', buttons: [{ label: 'BLEND IN', sub: 'hold: act natural' }] });
    Cs.forEach(c => { screen(c); ctx.status(c.seat, { msg: 'SNEAK IN' }); });
    say(pickOf(SAY.start)); ctx.banner('WEDDING CRASHERS', 'get to the bar. do not get noticed.', ctx.test ? 0.8 : 2.6);

    // ----- the rules -----
    function sees(w, c) { // is c in w's cone, and not behind a table? (0 = no, up to 1.35 = right in front of her)
      const dx = c.x - w.x, dz = c.z - w.z, d = Math.hypot(dx, dz); if (d > w.coneR || d < 0.01) return 0;
      let da = Math.atan2(dx, dz) - w.look; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > w.coneA && d > 1.2) return 0;
      if (inDoor(c.x, c.z)) return 0;
      for (let i = 0; i < NT; i++) { const tx = TX[i], tz = TZ[i], ux = dx / d, uz = dz / d, px = tx - w.x, pz = tz - w.z, t = px * ux + pz * uz; if (t > 0 && t < d) { const ox = px - ux * t, oz = pz - uz * t; if (ox * ox + oz * oz < T_SIGHT * T_SIGHT) return 0; } }
      return 1.35 - d / w.coneR;
    }
    function spot(c, why, w) {
      if (chaser(c)) return;
      if (!w || w.tgt) w = W.filter(o => !o.tgt).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
      c.sus = 1; if (!w) return; // everyone is already chasing somebody: they will come back for you
      c.spotted++; w.st = 'chase'; w.tgt = c; w.chaseT = 0; w.lostT = 0;
      say(why || pickOf(SAY.spot(c.seat.name, w.short))); ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.18, vol: 0.12 }); ctx.vibrate(c.seat, 300); ctx.status(c.seat, { msg: `${w.short} IS COMING` });
    }
    function giveUp(w, line) { const c = w.tgt; if (c) { c.sus = 0.45; if (line) say(line); ctx.status(c.seat, { msg: c.carry ? 'GET IT OUT' : 'SNEAK IN' }); } w.tgt = null; w.st = 'patrol'; w.pause = 1.2; }
    function caught(c, w) {
      c.caught++; c.sus = 0; c.pour = 0; c.stun = 1.4; if (c.carry) { c.carry = false; c.ch.hold(null); }
      toDoor(c); w.catches++; w.tgt = null; w.st = 'patrol'; w.pause = 1.6;
      say(pickOf(SAY.caught(c.seat.name, w.short))); snd('wc-out', 'thud', 0.9); ctx.vibrate(c.seat, 500); ctx.banner('OUT!', `${c.seat.name}: that is a sip`, 1.4);
      ctx.status(c.seat, { msg: 'THROWN OUT' }); screen(c); roster();
    }
    function grab(c) { c.carry = true; c.drinks++; c.ch.hold(c.glass); snd('wc-grab', 'ding', 0.7); ctx.vibrate(c.seat, 80); ctx.status(c.seat, { msg: 'GOT ONE: OUT THE SIDE DOOR' }); screen(c); roster(); }
    function score(c) {
      c.carry = false; c.ch.hold(null); c.score++; total++; el.haul.textContent = total; el.haul.parentElement.classList.toggle('done', total >= GOAL);
      say(pickOf(SAY.score(c.seat.name))); snd('wc-score', 'ding', 0.7); ctx.status(c.seat, { msg: `${c.score} SMUGGLED` }); screen(c); roster();
      if (total === GOAL) ctx.banner('PARTY CRASHED', 'keep going, the bar is still open', 2);
    }
    G.place = (i, x, z) => { const c = Cs[i]; c.x = x; c.z = z; c.vx = c.vz = 0; c.stun = 0; };
    G.spot = (i, w = 0) => spot(Cs[i], null, W[w]);
    G.toast = () => { toast.st = 'warn'; toast.t = ctx.test ? 1 : 2.6; el.toast.innerHTML = '<b>*CLINK CLINK*</b>THE TOAST: FREEZE'; el.toast.classList.add('on'); snd('wc-clink', 'ding', 0.8); };
    G.bouquet = () => { bqDone = true; bq.on = true; bq.fly = 1; let x = 0, z = 0; for (let k = 0; k < 40; k++) { x = -15 + rnd() * 30; z = -8 + rnd() * 17; if (!blocked(x, z, 0.6)) break; } bq.x = x; bq.z = z; bq.g.visible = true; say('THE BRIDE THROWS THE BOUQUET'); ctx.banner('BOUQUET!', 'grab it: worth 2', 1.6); };
    G.end = () => { if (phase === 'sneak') { T = LEN; } };
    function blocked(x, z, r) { for (const [tx, tz] of TABLES) if (Math.hypot(x - tx, z - tz) < T_R + r) return true; return false; }
    function pushOut(o, r) {
      for (let i = 0; i < NT; i++) { const tx = TX[i], tz = TZ[i], dx = o.x - tx, dz = o.z - tz, d = Math.sqrt(dx * dx + dz * dz), m = T_R + r; if (d < m && d > 0.0001) { o.x = tx + dx / d * m; o.z = tz + dz / d * m; } }
      for (let i = 0; i < RECTS.length; i++) { const R = RECTS[i]; if (o.x > R.x0 - r && o.x < R.x1 + r && o.z > R.z0 - r && o.z < R.z1 + r) o.z = R.z1 + r; }
      o.x = Math.max(BX0, Math.min(o.z > -4 && o.z < 6.6 ? 18 : BX1, o.x)); o.z = Math.max(BZ0, Math.min(BZ1, o.z)); // (the gift table and the DJ)
    }
    function finish() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.4; for (const w of W) { w.st = 'patrol'; w.tgt = null; }
      const best = Math.max(...Cs.map(c => c.score)), top = best > 0 ? Cs.filter(c => c.score === best) : [];
      for (const c of Cs) { c.ch.st.move = top.includes(c) ? 'cheer' : 'sulk'; ctx.screen(c.seat, { kind: 'wait', title: 'LAST CALL', body: `You smuggled out ${c.score}. You got thrown out ${c.caught}×.` }); }
      ctx.banner('LAST CALL', total >= GOAL ? `${total} drinks smuggled out: the party is crashed` : `only ${total} of ${GOAL}: amateurs`, pt);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: Math.min(3, c.caught), give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${c.score} smuggled${c.bouquets ? ' · caught the bouquet' : ''}${c.caught ? ` · thrown out ${c.caught}×` : ''}` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} drank the open bar dry` : 'Nobody got a single drink out';
    }

    // bots: to the bar, back to the door; blend when someone looks; run for the dance floor when charged
    function bot(c) {
      const B = c.bot, near = W.some(w => !w.tgt && sees(w, c) > 0 && Math.hypot(c.x - w.x, c.z - w.z) < 6);
      if (chaser(c)) { const fx = (DF.x0 + DF.x1) / 2 + Math.sin(c.i) * 2, fz = (DF.z0 + DF.z1) / 2; if (onFloor(c.x, c.z) && Math.hypot(c.x - fx, c.z - fz) < 2) return { x: 0, y: 0, hold: true }; return steer(c, fx, fz); }
      if (toast.st === 'freeze' || toast.st === 'warn' && toast.t < 0.6) return { x: 0, y: 0, hold: true };
      if (B.blendT > 0) { B.blendT -= 1 / 60; return { x: 0, y: 0, hold: true }; }
      if (near && c.sus > 0.25 && Math.random() < 0.03) { B.blendT = 0.8 + Math.random() * 1.4; return { x: 0, y: 0, hold: true }; }
      if (bq.on && bq.fly <= 0 && Math.hypot(bq.x - c.x, bq.z - c.z) < 9) return steer(c, bq.x, bq.z);
      return c.carry ? steer(c, DOOR.x + 0.5, DOOR.z) : steer(c, (BAR.x0 + BAR.x1) / 2 + B.lane * 2, -10.3);
    }
    function steer(c, gx, gz) {
      let dx = gx - c.x, dz = gz - c.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const gx0 = dx, gz0 = dz;
      for (let i = 0; i < NT; i++) { const ox = TX[i] - c.x, oz = TZ[i] - c.z, od = Math.sqrt(ox * ox + oz * oz) || 1; if (od < T_R + 1.3 && ox * gx0 + oz * gz0 > 0) { const w = (T_R + 1.3 - od) / 1.3; let px = -oz / od, pz = ox / od; if (px * gx0 + pz * gz0 < 0) { px = -px; pz = -pz; } dx += px * w * 1.6 - ox / od * w * 0.5; dz += pz * w * 1.6 - oz / od * w * 0.5; } }
      dx += Math.sin(T * 0.9 + c.bot.wob) * 0.15; const m = Math.hypot(dx, dz) || 1, s = Math.min(1, d / 0.6);
      return { x: dx / m * s, y: -dz / m * s, hold: false };
    }

    G.update = dt => {
      T += phase === 'sneak' ? dt : 0; pt -= dt;
      beatT -= dt; if (beatT <= 0) { beatT = 0.42; beat++; paintFloor(beat); spill.material.opacity = beat % 2 ? 0.8 : 1; }
      strings.userData.twinkle(T, 0.45, 2.6);
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'sneak'; ctx.banner('GO', '', 0.7); hud.querySelector('.prog').classList.add('away'); }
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
        if (bq.fly > 0) { bq.fly = Math.max(0, bq.fly - dt / (ctx.test ? 0.6 : 1.6)); const k = 1 - bq.fly; bq.g.position.set(bq.sx + (bq.x - bq.sx) * k, Math.sin(k * PI) * 7, bq.sz + (bq.z - bq.sz) * k); bq.g.rotation.y += dt * 8; bqRing.visible = bq.fly <= 0; }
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
        // their eyes: the one who sees you best builds your suspicion
        const moving = Math.hypot(c.vx, c.vz) > 0.6, hunted = chaser(c);
        if (toast.st === 'freeze' && moving && !hunted) { if (W.every(w => w.tgt)) c.sus = Math.max(c.sus, 0.85); else spot(c, `${c.seat.name} MOVED DURING THE TOAST`); }
        if (!chaser(c)) {
          let v = 0, by = null; for (const w of W) if (!w.tgt) { const s = sees(w, c); if (s > v) { v = s; by = w; } }
          if (v > 0) { const rate = 1.3 * v * (c.blend ? (onFloor(c.x, c.z) ? 0 : 0.12) : moving ? 1 : 0.3) * (c.carry ? 1.6 : 1); c.sus = Math.min(1, c.sus + rate * dt); if (c.sus >= 1) spot(c, null, by); }
          else c.sus = Math.max(0, c.sus - dt * (inDoor(c.x, c.z) ? 0.6 : 0.22));
        }
        c.q.visible = c.sus > 0.15 && !chaser(c); c.ex.visible = !!chaser(c); if (c.q.visible) c.q.material.opacity = 0.4 + c.sus * 0.6;
      }
      // the crashers do not stack
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Cs[i], b = Cs[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // the watchers
      for (const w of W) {
        let mv = 0;
        if (w.pause > 0) { w.pause -= dt; w.look = w.h + Math.sin(T * 2.2) * 0.5; }
        else if (w.st === 'chase' && w.tgt && live) {
          const c = w.tgt, dx = c.x - w.x, dz = c.z - w.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(w.run + 0.8, w.run + w.catches * 0.12);
          w.chaseT += dt; w.h = Math.atan2(dx, dz); w.look = w.h; w.x += dx / d * sp * dt; w.z += dz / d * sp * dt; mv = sp;
          const hidden = c.blend && onFloor(c.x, c.z), lost = !sees(w, c) && !hidden;
          w.lostT = hidden ? w.lostT + dt * 1.4 : lost ? w.lostT + dt : Math.max(0, w.lostT - dt);
          if (d < 0.85) caught(c, w);
          else if (inDoor(c.x, c.z)) giveUp(w, `${c.seat.name} RAN OUTSIDE. ${w.short} IS NOT GOING OUT THERE.`);
          else if (w.lostT > (hidden ? 1 : 2.5)) giveUp(w, pickOf(SAY.lost(c.seat.name, w.short)));
          else if (w.chaseT > 10) giveUp(w, `${w.short} NEEDS TO SIT DOWN`);
        } else if (live || phase === 'intro') {
          if (w.st === 'chase') { w.st = 'patrol'; w.tgt = null; }
          const [wx, wz] = w.patrol[w.wp], dx = wx - w.x, dz = wz - w.z, d = Math.hypot(dx, dz);
          if (w.wait > 0) { w.wait -= dt; w.look = w.h + Math.sin((1.6 - w.wait) * 2.6) * 0.9; if (w.wait <= 0) w.wp = (w.wp + 1) % w.patrol.length; }
          else if (d < 0.2) w.wait = 1.6;
          else { const want = Math.atan2(dx, dz); w.h += Math.atan2(Math.sin(want - w.h), Math.cos(want - w.h)) * Math.min(1, dt * 6); w.look = w.h + Math.sin(T * 1.3 + w.wi * 2) * 0.35; w.x += dx / d * Math.min(d, w.walk * dt); w.z += dz / d * Math.min(d, w.walk * dt); mv = w.walk; }
        }
        pushOut(w, 0.45);
        const bob = mv ? Math.abs(Math.sin(T * (mv > 3 ? 14 : 8))) * 0.08 : 0;
        w.g.position.set(w.x, bob, w.z); w.g.rotation.y = w.look; w.arm.rotation.x = w.st === 'chase' ? -PI / 2 + Math.sin(T * 12) * 0.2 : 0;
        w.coneG.position.x = w.x; w.coneG.position.z = w.z; w.coneG.rotation.y = w.look - PI / 2; w.coneG.visible = live || phase === 'intro';
        w.coneM.color.copy(w.st === 'chase' ? HOT : w.coneC); w.coneM.opacity = w.st === 'chase' ? 0.26 : toast.st === 'freeze' ? 0.32 : 0.2;
        const st = el.wst[w.wi]; st.textContent = toast.st === 'freeze' ? 'LISTENING TO THE TOAST' : w.st === 'chase' && w.tgt ? `AFTER ${w.tgt.seat.name}` : w.pause > 0 ? (w.id === 'mom' ? 'FIXING HER HAT' : 'CHECKING THE LIST') : Cs.some(c => c.sus > 0.5 && sees(w, c) > 0) ? 'SUSPICIOUS' : w.idle;
        st.classList.toggle('hot', w.st === 'chase');
      }
      // draw the crashers, and the roster's suspicion bars
      const zs = Math.max(1, shot.cam.d / 26); // the crane pulled back over the whole hall: pucks and names grow so each crasher still reads
      for (const c of Cs) {
        c.ch.root.position.set(c.x, 0, c.z); c.ch.root.rotation.y = c.h; c.ch.update(T, dt);
        c.ring.material.opacity = chaser(c) ? 0.5 + Math.abs(Math.sin(T * 8)) * 0.5 : 0.85; c.ring.scale.setScalar((c.pour > 0 ? 1 + c.pour / POUR * 0.9 : 1) * zs);
        c.tag.scale.set(c.tag0.x * zs, c.tag0.y * zs, 1); c.tag.position.y = c.ch.height + 0.45 + (zs - 1) * 0.35;
      }
      el.roster.forEach((e, i) => { e.querySelector('i').style.width = (Cs[i].sus * 100).toFixed(0) + '%'; });
      if ((T * 4 | 0) !== ((T - dt) * 4 | 0)) roster();
      barPad.material.opacity = 0.22 + Math.sin(T * 4) * 0.08; doorPad.material.opacity = Cs.some(c => c.carry) ? 0.34 + Math.sin(T * 6) * 0.12 : 0.18;
      // the camera: a wedding videographer on a crane that keeps every crasher (and whoever is chasing one) in the shot
      // Somebody who has stood in the doorway for a while (a phone put down) is let out of the picture until they move.
      let some = false; shot.clear(); for (const c of Cs) { c.idle = live && inDoor(c.x, c.z) && Math.abs(c.vx) + Math.abs(c.vz) < 0.3 ? c.idle + dt : 0; if (c.idle < 4) some = true; }
      for (const c of Cs) if (!some || c.idle < 4) { shot.add(c.x - 1.2, 0, c.z + 1); shot.add(c.x + 1.2, 3, c.z); }
      for (const w of W) if (w.tgt) { shot.add(w.x, 0, w.z); shot.add(w.x, 3.6, w.z); }
      shot.aim(dt, { near: 15, far: 46, cx: 13, cz0: -7, cz1: 5.5 });
      // the mom's and the planner's labels: at the top of the hall they would slide under the clock and the panels, so they drop down to stay in view
      camera.updateMatrixWorld();
      for (const w of W) { const t = w.tag; t.getWorldPosition(tv1); tv2.copy(tv1); tv2.y += t.scale.y * 1.2; tv1.project(camera); tv2.project(camera); const y = (0.5 - tv1.y * 0.5) * innerHeight, hp = Math.max(1, Math.abs(tv2.y - tv1.y) * 0.5 * innerHeight), top = innerHeight * 0.16; t.center.y = y < top ? 0.5 + (top - y) / hp : 0.5; }
    };
    const tv1 = new THREE.Vector3(), tv2 = new THREE.Vector3();
    G.dispose = () => { for (const c of Cs) { c.ch.hold(null); c.ch.dispose(); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    roster();
    return G;
  },
};
