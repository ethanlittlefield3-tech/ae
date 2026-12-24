// ---------- WEDDING CRASHERS: nobody here was invited. The open bar is on the far wall. The bride's mom is between you and it. ----------
// A big reception hall from above, with a camera that follows the crashers. Everyone sneaks in the side door, waits at the
// bar for a drink and smuggles it back out the side door. Two people walk the room with a cone of sight: the bride's mom
// and the wedding planner. Moving in a cone builds suspicion; at full suspicion she charges. Hold BLEND IN to act
// natural (dancing on the dance floor makes you invisible). Twice a night somebody taps a glass for THE TOAST: the whole
// room stands still, and anyone who moves is spotted. Halfway through, the bride throws the bouquet, and for the last
// quarter of the night the bartender pours doubles.
// No physics engine: everyone is a circle, tables are circles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { glowTex, halos, pools } from '../dress.js';
import { rng } from '../rng.js';
import { framer } from '../shot.js';

const PI = Math.PI, RAD = 0.42, SP = 4.6, SP_CARRY = 3.8, POUR = 1.4; // the bartender takes his time
const GASP = 0.8, GRACE = 0.4, FLY = 0.9; // she gasps before she runs (your head start); a thumb still letting go as the toast begins; how long you are in the air on your way out
const BX0 = -19.6, BX1 = 19.6, BZ0 = -11.6, BZ1 = 11.6;                // the hall: 40 by 24
const DOOR = { x: -18.3, z: 10 }, inDoor = (x, z) => x < -17 && z > 8.5;  // the side door (outside = safe)
const BAR = { x0: 8, x1: 17.2, z: -9.5 }, atBar = (x, z) => x > BAR.x0 && x < BAR.x1 && z < BAR.z;
const DF = { x0: -4, x1: 4, z0: -3.5, z1: 4.5 }, onFloor = (x, z) => x > DF.x0 && x < DF.x1 && z > DF.z0 && z < DF.z1;
const TABLES = [
  [-15.5, -6.5], [-11, -6.5], [-15.5, -2], [-11, -2], [-15.5, 2.5], [-11, 2.5], [-11, 7],   // the left block (one table left out by the door)
  [11, -6.5], [15.5, -6.5], [11, -2], [15.5, -2], [11, 2.5], [15.5, 2.5], [11, 7], [15.5, 7], // the right block
  [-5.5, 8.2], [0, 8.4], [5.5, 8.2], [-6.5, -7.6], [6.5, -7.6], [0, -7.4],                // the front row, the back row
];
const RAYS = 36, NEAR = 20; // (her cone of sight, drawn ray by ray)
const TX = TABLES.map(t => t[0]), TZ = TABLES.map(t => t[1]), NT = TABLES.length; // (plain numbers for the loops that run for everybody every frame)
const BODY = 1.5;                                                 // how big a crasher is drawn: the hall is wide and the camera is far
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
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), LEN = Math.max(20, ctx.opt('wclen', 180)), TOASTS = ctx.opt('wctoast', 1) ? [0.34, 0.7] : [];
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), GOAL = Math.max(3, Math.round(n * 5 * LEN / 180)), DOUBLES = LEN * 0.77, NW = Math.max(1, Math.min(2, ctx.opt('wcwatch', 2)));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x10151f);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 140);
    const hemi = new THREE.HemisphereLight(0xffe6d0, 0x3a2430, 1.7); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0e0, 1.3); sun.position.set(-8, 30, 10); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 16, bottom: -16, near: 1, far: 70 }); sun.shadow.bias = -0.0008; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['wc-clink', 'kenney-interface/glass_002.ogg'], ['wc-grab', 'kenney-interface/glass_005.ogg'], ['wc-out', 'kenney-impact/impactSoft_heavy_004.ogg'], ['wc-score', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.8) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the hall: carpet, walls, the head table, the bar, round tables full of real guests, the dance floor -----
    {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#541c2b'; x.fillRect(0, 0, 128, 128); x.lineWidth = 3; // (a quiet pattern: a loud one hid the crashers)
      for (const [i, j] of [[32, 32], [96, 96]]) { x.fillStyle = '#5f2434'; x.beginPath(); x.moveTo(i, j - 30); x.lineTo(i + 30, j); x.lineTo(i, j + 30); x.lineTo(i - 30, j); x.fill(); x.strokeStyle = '#6d2f3f'; x.beginPath(); x.arc(i, j, 11, 0, PI * 2); x.stroke(); x.fillStyle = '#8a6238'; x.fillRect(i - 2, j - 2, 4, 4); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 4; tx.repeat.set(15, 10.3); tx.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(40.8, 28)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }))); g.rotation.x = -PI / 2; g.receiveShadow = true; scene.add(g);
    }
    const hall = new THREE.Group();
    // the night outside is the background; past the side door is the parking lot, where the getaway cars wait
    { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(17, 27)), keep(new THREE.MeshBasicMaterial({ color: 0x232631 }))); m.rotation.x = -PI / 2; m.position.set(-28.9, -0.04, 3); scene.add(m); }
    const box = (w, h, d, col, x, y, z, r) => hall.add(P(new THREE.BoxGeometry(w, h, d), col, [x, y, z], r ? { r } : undefined));
    // walls (back and sides; the front is where the camera stands), wainscot, gold sconces, two big windows of night sky
    box(40.8, 3.8, 0.4, 0xf1e4d4, 0, 1.9, -12.2); box(0.4, 3.8, 20.6, 0xf1e4d4, -20.2, 1.9, -1.9); box(0.4, 3.8, 24.4, 0xf1e4d4, 20.2, 1.9, 0);
    box(40.8, 0.9, 0.46, 0xc9b8a4, 0, 0.45, -12.18);
    for (let i = 0; i < 11; i++) box(0.3, 0.5, 0.2, 0xe8c26a, -18 + i * 3.6, 2.7, -11.95);
    for (const x of [-0.5, 3.5]) { box(2.6, 1.8, 0.1, 0x1a2a4a, x - 2, 2.2, -11.98); box(2.8, 0.12, 0.14, 0xe8c26a, x - 2, 1.27, -11.95); }
    // the side door: a frame, an EXIT sign and a strip of parking lot outside
    for (let i = 0; i < 6; i++) box(4.6, 0.02, 0.14, 0xb9b48a, -26.4, -0.02, -7.5 + i * 3.4);
    for (const [z, col] of [[-5.8, 0x3a5ab0], [-2.4, 0xf4f0e6], [4.4, 0xb04a4a]]) { // (the white one says JUST MARRIED: tin cans on a string)
      box(3.9, 0.62, 1.7, col, -26.4, 0.6, z); box(2, 0.55, 1.45, 0x1a2030, -26.6, 1.15, z); box(1.8, 0.1, 1.4, col, -26.6, 1.45, z); box(0.06, 0.16, 1.3, 0xffe9a0, -24.44, 0.68, z);
      for (const a of [-1.2, 1.2]) for (const b of [-0.8, 0.8]) hall.add(P(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), 0x111114, [-26.4 + a, 0.3, z + b], { r: [PI / 2, 0, 0] }));
    }
    for (let i = 0; i < 4; i++) hall.add(P(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 7), 0xb8bcc4, [-28.7 - i * 0.32, 0.08, -2.4 + (i % 2) * 0.35 - 0.17], { r: [0, 0, PI / 2] }));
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
    const GUEST = [0x3a5ab0, 0x8a3a6a, 0x2f6a4a, 0xb87a3a, 0x5a3a8a, 0x23232e, 0xa04848, 0x2a7a8c], folk = [];
    TABLES.forEach(([tx, tz], ti) => {
      hall.add(P(new THREE.CylinderGeometry(0.95, 1.02, 0.78, 16), 0xfdfaf2, [tx, 0.39, tz]), P(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 6), 0xe8c26a, [tx, 1.02, tz]), P(new THREE.SphereGeometry(0.28, 8, 6), [0xff8fb8, 0xffffff, 0xf4d06a][ti % 3], [tx, 1.36, tz]));
      for (let k = 0; k < 4; k++) {
        if ((ti + k) % 5 === 4) continue; // an empty seat or two
        const a = k / 4 * PI * 2 + ti * 0.7, cs = Math.cos(a), sn = Math.sin(a), gx = tx + cs * 1.22, gz = tz + sn * 1.22;
        folk.push({ x: gx, z: gz, hx: gx, hz: gz, h: Math.atan2(-cs, -sn), ry: Math.atan2(-cs, -sn), up: 0, sit: true, col: GUEST[(ti * 3 + k) % GUEST.length], ph: ti * 1.7 + k });
        hall.add(P(new THREE.BoxGeometry(0.42, 0.45, 0.42), 0xc9a04a, [gx + cs * 0.1, 0.23, gz + sn * 0.1], { r: [0, -a, 0] }), P(new THREE.BoxGeometry(0.07, 0.75, 0.4), 0xc9a04a, [gx + cs * 0.32, 0.6, gz + sn * 0.32], { r: [0, -a, 0] }));
      }
    });
    // ...and eight who are dancing: they step aside for anyone who comes through
    [[-2.9, -2.4], [0.2, -2.7], [2.9, -1.9], [-3, 0.6], [3.1, 1.2], [-2.3, 3.3], [0.5, 3.6], [2.8, 3.5]].forEach(([x, z], i) => folk.push({ x, z, hx: x, hz: z, h: i * 2.3, ry: i * 2.3, up: 1, sit: false, col: GUEST[(i * 3 + 1) % GUEST.length], ph: i * 0.9 }));
    // Every guest is one of a few instanced meshes (bodies, heads, hair, the glasses they raise), so a hundred people who
    // sway, turn to look at a chase and stand up for the toast cost four draws. step(t, dt, frozen) moves them.
    const crowd = (() => {
      const j = (...a) => { const g = mergeGeometries(a); a.forEach(x => x.dispose()); return keep(g); }, cyl = (a, b, h, y, x = 0, k = 9) => new THREE.CylinderGeometry(a, b, h, k).translate(x, y, 0), mat = o => keep(new THREE.MeshStandardMaterial({ roughness: 0.75, ...o }));
      const mk = (g, m, cast) => { const o = new THREE.InstancedMesh(g, m, folk.length); o.castShadow = cast; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o); return keep(o); };
      const body = mk(j(cyl(0.18, 0.3, 0.75, 0.375), cyl(0.25, 0.18, 0.46, 0.96), new THREE.SphereGeometry(0.25, 9, 5, 0, PI * 2, 0, PI / 2).scale(1, 0.5, 0.85).translate(0, 1.18, 0), cyl(0.065, 0.055, 0.46, 0.98, -0.29, 6), cyl(0.065, 0.055, 0.46, 0.98, 0.29, 6)), mat(), L.sh);
      const head = mk(j(new THREE.SphereGeometry(0.2, 10, 8).translate(0, 1.48, 0)), mat(), false), hair = mk(j(new THREE.SphereGeometry(0.225, 10, 6, 0, PI * 2, 0, PI * 0.5).rotateX(-0.75).translate(0, 1.5, -0.03)), mat({ roughness: 0.9 }), false);
      const cup = mk(j(cyl(0.07, 0.05, 0.2, 0, 0, 7)), mat({ color: 0xffd23a, emissive: 0x7a5200, roughness: 0.3 }), false), c = new THREE.Color();
      folk.forEach((f, i) => { body.setColorAt(i, c.set(f.col)); head.setColorAt(i, c.set([0xf0c8a8, 0xc88a64, 0x8a5a3a][(i * 7 + 1) % 3])); hair.setColorAt(i, c.set([0x2a1a12, 0x5a3a1e, 0xb98a48, 0x8a8a92, 0x15151c][(i * 7 + (i >> 2)) % 5])); });
      const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1.12, 1.12, 1.12), cs = new THREE.Vector3(), cv = new THREE.Vector3();
      return {
        folk, step(t, dt, frozen, look) { // look: [x, z] of whoever is being chased, or null
          const e1 = Math.min(1, dt * 5);
          for (let i = 0; i < folk.length; i++) {
            const f = folk[i]; let want = f.h, lean = 0, hop = 0; f.up += ((frozen || !f.sit ? 1 : 0) - f.up) * Math.min(1, dt * (5 + i % 4));
            if (frozen) want = Math.atan2(-11.5 - f.x, -11.4 - f.z); else if (look && Math.hypot(look[0] - f.x, look[1] - f.z) < 5) want = Math.atan2(look[0] - f.x, look[1] - f.z); else if (!f.sit) want = f.h + Math.sin(t * 0.7 + f.ph) * 1.2;
            f.ry += Math.atan2(Math.sin(want - f.ry), Math.cos(want - f.ry)) * e1;
            if (!frozen) { if (f.sit) lean = Math.sin(t * 1.4 + f.ph) * 0.05; else { lean = Math.sin(t * 7.5 + f.ph) * 0.16; hop = Math.abs(Math.sin(t * 7.5 + f.ph)) * 0.1; } }
            v.set(f.x, (f.sit ? (f.up - 1) * 0.4 : 0) + hop, f.z); m.compose(v, q.setFromEuler(e.set(0, f.ry, lean, 'YXZ')), one); body.setMatrixAt(i, m); head.setMatrixAt(i, m); hair.setMatrixAt(i, m);
            const g = frozen ? Math.min(1, f.up * 1.2) : 0; cv.set(0.3, 1.25 + g * 0.55, 0.16).applyMatrix4(m); m.compose(cv, q, cs.setScalar(Math.max(0.0001, g * 1.3))); cup.setMatrixAt(i, m);
          }
          body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = hair.instanceMatrix.needsUpdate = cup.instanceMatrix.needsUpdate = true;
        },
      };
    })();
    bake(hall, [], { shadows: true }); scene.add(hall); hall.children.forEach(m => { m.receiveShadow = true; });
    // the lights of the room, each one a glow: string lights over the dance floor (they twinkle), a candle on every table,
    // the gold sconces washing the back wall, and the dance floor's colour spilling onto the carpet
    const soft = glowTex(keep), at = [0, 21.5, 14];
    const bulbs = []; for (const s of [-1, 1]) for (let i = 0; i < 30; i++) { const t = i / 29, x = -9 + t * 18, y = 3.8 - Math.sin(t * PI) * 0.7, z = 0.5 + s * 2.4 + Math.sin(t * PI * 3) * 0.3, c = [0xffe9a0, 0xffc0d8, 0xbfe8ff][i % 3]; bulbs.push([x, y, z, 0.42, c, 0.75], [x, y, z, 0.11, 0xffffff, 1.4]); }
    const strings = halos(keep, bulbs, { at, tex: soft }); scene.add(strings);
    scene.add(halos(keep, [...TABLES.map(([tx, tz]) => [tx, 1.3, tz, 0.75, 0xffb45a, 0.42]), ...Array.from({ length: 11 }, (_, i) => [-18 + i * 3.6, 2.9, -11.75, 1.25, 0xffc47a, 0.42])], { at, tex: soft }));
    const spill = pools(keep, [[(DF.x0 + DF.x1) / 2, (DF.z0 + DF.z1) / 2, 7.2, 6.6, 0xff5fb0, 0.22], [(BAR.x0 + BAR.x1) / 2, -9.6, 6.5, 2.6, 0xffb040, 0.16]], { tex: soft }); scene.add(spill);
    scene.add(pools(keep, [[-26, -4, 5, 5, 0xffc47a, 0.2], [-23.5, 10, 4.5, 4, 0x7affb0, 0.16]], { tex: soft, y: 0.01 }));
    const follow = pools(keep, [[-11.5, -10.6, 5.2, 2.6, 0xfff0d0, 0.9]], { tex: soft, y: 0.05 }); follow.material.opacity = 0; scene.add(follow); // the light on the happy couple when the room goes dark for the toast
    // the dance floor: tiles that change colour with the beat
    const dfc = document.createElement('canvas'); dfc.width = 128; dfc.height = 128; const dfx = dfc.getContext('2d'), dft = keep(new THREE.CanvasTexture(dfc)); dft.colorSpace = THREE.SRGBColorSpace; dft.magFilter = THREE.NearestFilter;
    const DFC = ['#ff4fa0', '#ffd23a', '#3fd0ff', '#9f7aff', '#5aff9a', '#ff7a3a'];
    const paintFloor = b => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { dfx.fillStyle = (i + j + b) % 3 === 0 ? DFC[(i * 2 + j + b) % DFC.length] : '#2a1a2a'; dfx.fillRect(i * 16, j * 16, 16, 16); dfx.strokeStyle = '#000'; dfx.strokeRect(i * 16 + 0.5, j * 16 + 0.5, 15, 15); } dft.needsUpdate = true; };
    paintFloor(0);
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(DF.x1 - DF.x0, DF.z1 - DF.z0)), keep(new THREE.MeshBasicMaterial({ map: dft })));
    floor.rotation.x = -PI / 2; floor.position.set((DF.x0 + DF.x1) / 2, 0.02, (DF.z0 + DF.z1) / 2); scene.add(floor);
    // the bar's glow (where to go) and the door's glow (where to bring it)
    const padM = (c) => keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    const barPad = new THREE.Mesh(keep(new THREE.PlaneGeometry(BAR.x1 - BAR.x0, 1.4)), padM(0xffd23a)); barPad.rotation.x = -PI / 2; barPad.position.set((BAR.x0 + BAR.x1) / 2, 0.025, -10.05); scene.add(barPad);
    const doorPad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.8, 3.2)), padM(0x2bd96a)); doorPad.rotation.x = -PI / 2; doorPad.position.set(-18.3, 0.03, 10); scene.add(doorPad);

    // ----- the watchers: the bride's mom (a pink dress like a lampshade, a hat like a satellite dish) and the planner (headset, clipboard) -----
    const HOT = new THREE.Color(0xff3050);
    const W = WATCH.slice(0, NW).map((d, wi) => {
      const w = { ...d, wi, gasp: 0, x: d.patrol[0][0], z: d.patrol[0][1], h: 0, look: 0, wp: 1, wait: 0, st: 'patrol', tgt: null, chaseT: 0, lostT: 0, pause: 0, catches: 0, g: new THREE.Group() };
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
      w.g.scale.setScalar(1.7); scene.add(w.g);
      const tag = ctx.nameTag(d.name, d.css, { scale: 1.2 }); tag.position.y = 2.85; w.g.add(tag); w.tag = tag; w.tag0 = tag.scale.clone();
      w.coneM = keep(new THREE.MeshBasicMaterial({ color: d.id === 'mom' ? 0xffe68a : 0xc4baff, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); w.coneC = w.coneM.color.clone();
      // what she can really see: a fan of rays that stop at the tables, brighter where she is surer of you, and the small
      // circle round her where she notices anybody, also behind her back
      const geo = keep(new THREE.BufferGeometry()), idx = []; w.fan = new Float32Array((RAYS + 2 + NEAR + 1) * 3); w.fanC = new Float32Array(w.fan.length);
      for (let i = 0; i < RAYS; i++) idx.push(0, i + 1, i + 2); for (let i = 0; i < NEAR; i++) idx.push(RAYS + 2, RAYS + 3 + i, RAYS + 3 + (i + 1) % NEAR);
      geo.setAttribute('position', new THREE.BufferAttribute(w.fan, 3)); geo.setAttribute('color', new THREE.BufferAttribute(w.fanC, 3)); geo.setIndex(idx);
      for (let i = 0; i <= NEAR; i++) w.fanC.fill(i ? 0.5 : 0.15, (RAYS + 2 + i) * 3, (RAYS + 3 + i) * 3); w.fanC.fill(1, 0, 3);
      w.coneG = new THREE.Mesh(geo, w.coneM); w.coneG.frustumCulled = false; scene.add(w.coneG);
      return w;
    });
    const mom = W[0];
    function drawFan(w) {
      const p = w.fan, c = w.fanC, y = 0.04 + w.wi * 0.005; p[0] = w.x; p[1] = y; p[2] = w.z;
      for (let i = 0; i <= RAYS; i++) {
        const a = w.look - w.coneA + i / RAYS * w.coneA * 2, ux = Math.sin(a), uz = Math.cos(a); let d = w.coneR;
        for (let k = 0; k < NT; k++) { const px = TX[k] - w.x, pz = TZ[k] - w.z, t = px * ux + pz * uz; if (t <= 0 || t > d + T_SIGHT) continue; const o = px * uz - pz * ux, q = T_SIGHT * T_SIGHT - o * o; if (q > 0) d = Math.min(d, t - Math.sqrt(q)); }
        const o = (i + 1) * 3, b = 1 - 0.72 * d / w.coneR; p[o] = w.x + ux * d; p[o + 1] = y; p[o + 2] = w.z + uz * d; c[o] = c[o + 1] = c[o + 2] = b;
      }
      const o = (RAYS + 2) * 3; p[o] = w.x; p[o + 1] = y; p[o + 2] = w.z; for (let i = 0; i < NEAR; i++) { const a = i / NEAR * PI * 2, k = o + 3 + i * 3; p[k] = w.x + Math.sin(a) * 1.2; p[k + 1] = y; p[k + 2] = w.z + Math.cos(a) * 1.2; }
      const A = w.coneG.geometry.attributes; A.position.needsUpdate = A.color.needsUpdate = true;
    }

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
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(BODY);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.35 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const q = ctx.nameTag('?', '#FFD23A', { scale: 1.7 }); q.position.y = ch.height + 1.05; q.visible = false; ch.root.add(q);
      const ex = ctx.nameTag('!', '#FF3050', { scale: 2.2 }); ex.position.y = ch.height + 1.1; ex.visible = false; ch.root.add(ex);
      const ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: ctx.color(seat), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }))); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ch.root.add(ring);
      const glass = new THREE.Mesh(glassG, glassM), two = new THREE.Group(); { const a = new THREE.Mesh(glassG, glassM), b = new THREE.Mesh(glassG, glassM); a.position.x = -0.1; b.position.x = 0.1; two.add(a, b); } // (one glass, or a double)
      // a dial round the puck: gold while the bartender pours, yellow to red as they grow suspicious of you
      const arc = new THREE.Mesh(keep(new THREE.RingGeometry(0.74, 0.98, 40, 1, PI / 2, -PI * 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.95, depthWrite: false }))); arc.rotation.x = -PI / 2; arc.visible = false; scene.add(arc);
      scene.add(ch.root);
      return { seat, i, ch, tag, tag0: tag.scale.clone(), q, ex, ring, glass, two, arc, load: 1, seen: false, fly: 0, fx: 0, fz: 0, vis: { x: 0, z: 0 }, x: 0, z: 0, h: PI / 2, vx: 0, vz: 0, sus: 0, carry: false, stun: 0, idle: 0, blend: false, score: 0, drinks: 0, pour: 0, bouquets: 0, caught: 0, spotted: 0, bot: { blendT: 0, lane: (i % 4) - 1.5, wob: rnd() * 6 } };
    });
    function toDoor(c, k = c.i) { c.x = DOOR.x + (k % 3) * 0.6 - 0.4; c.z = DOOR.z - 0.6 + Math.floor(k / 3) * 0.6; c.vx = c.vz = 0; c.h = PI / 2; }
    Cs.forEach(c => toDoor(c));
    // little words that jump up where it happened, over the heads (they used to be a big OUT! across the middle of the picture)
    const popI = { '+1': 0, '+2': 0, 'OUT!': 0 }, POPS = {}; for (const [k, col] of [['+1', '#FFD23A'], ['+2', '#FFD23A'], ['OUT!', '#FF5070']]) { const a = ctx.nameTag(k, col, { scale: 3.4 }); POPS[k] = [a, a.clone(), a.clone()]; for (const s of POPS[k]) { s.visible = false; s.userData = { t: 0, y: 0, s: a.scale.clone() }; scene.add(s); } }
    const pop = (k, x, z) => { const s = POPS[k][popI[k]++ % 3]; s.position.set(x, 3.2, z); s.userData.t = 1.1; s.visible = true; };
    const chaser = c => W.find(w => w.tgt === c) || null;

    // ----- the wedding program (HUD) -----
    hud.innerHTML = `<div class="prog"><small>THE RECEPTION</small><b>WEDDING<br>CRASHERS</b><i>open bar until last call</i></div>
      <div class="clock"><small>LAST CALL IN</small><b>3:00</b></div>
      <div class="haul"><small>SMUGGLED OUT</small><b>0</b><i>/ ${GOAL}</i></div>
      <div class="mom">${W.map(w => `<div style="--wc:${w.css}"><span>${w.short}</span><b>${w.idle}</b></div>`).join('')}</div>
      <div class="roster">${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${c.seat.name}</em><u><i></i></u><b></b></span>`).join('')}</div>
      <div class="say"></div><div class="toast"></div>`;
    const el = { clock: hud.querySelector('.clock b'), haul: hud.querySelector('.haul b'), clockBox: hud.querySelector('.clock'), wst: [...hud.querySelectorAll('.mom b')], say: hud.querySelector('.say'), toast: hud.querySelector('.toast'), roster: [...hud.querySelectorAll('.roster span')].map(e => ({ e, b: e.querySelector('b'), i: e.querySelector('i') })) };
    const was = new Map(), put = (k, v, f) => { if (was.get(k) !== v) { was.set(k, v); f(v); } }; // (the page is only touched when something on it changes)
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 3; };
    const roster = () => { for (let i = 0; i < n; i++) { const c = Cs[i], r = el.roster[i], hot = !!chaser(c); if (r.s !== c.score) r.b.textContent = r.s = c.score; if (r.c !== c.carry) r.e.classList.toggle('carry', r.c = c.carry); if (r.h !== hot) r.e.classList.toggle('hot', r.h = hot); const k = Math.round(c.sus * 50); if (r.k !== k) { r.k = k; r.i.style.transform = `scaleX(${k / 50})`; } } };

    let clk = 0, dim = 0, doubles = false, T = 0, phase = 'intro', pt = ctx.test ? 1 : 3, beat = 0, beatT = 0, total = 0;
    const toast = { st: 'off', t: 0, next: 0, grace: 0 };
    let bqDone = !ctx.opt('wcbq', 1);
    const shot = framer(camera, { pitch: 1, side: 0.86, top: 0.74, bottom: 0.8, out: 3.2, into: 1.2, pan: 2.2 });
    const G = { scene, camera, done: false, results: [], headline: '', Cs, W, mom, planner: W[1] || null, bq, toastS: toast, LEN, GOAL, crowd, get doubles() { return doubles; }, get phase() { return phase; }, get T() { return T; }, get total() { return total; } };

    const screen = c => ctx.screen(c.seat, { kind: 'stick', hint: c.carry ? 'Take it out the side door' : 'Sneak to the bar', buttons: [{ label: 'BLEND IN', sub: 'hold: act natural' }] });
    const task = c => c.carry ? 'GET IT OUT THE SIDE DOOR' : 'SNEAK TO THE BAR', tell = (c, msg) => ctx.status(c.seat, { msg });
    Cs.forEach(c => { screen(c); tell(c, task(c)); });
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
      c.spotted++; w.st = 'chase'; w.tgt = c; w.chaseT = 0; w.lostT = 0; w.pause = 0; w.gasp = GASP; c.seen = true;
      say(why || pickOf(SAY.spot(c.seat.name, w.short))); ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.18, vol: 0.12 }); ctx.vibrate(c.seat, 300); tell(c, `${w.short} IS COMING: RUN`);
    }
    function giveUp(w, line) { const c = w.tgt; if (c) { c.sus = 0.45; if (line) say(line); tell(c, task(c)); c.seen = false; } w.tgt = null; w.st = 'patrol'; w.pause = 1.2; }
    function caught(c, w) {
      c.caught++; c.sus = 0; c.seen = false; c.pour = 0; c.stun = 1.4; if (c.carry) { c.carry = false; c.ch.hold(null); }
      c.fly = FLY; c.fx = c.x; c.fz = c.z; pop('OUT!', c.x, c.z); toDoor(c); // (the rules put them at the door at once; the picture shows them fly there)
      w.catches++; w.tgt = null; w.st = 'patrol'; w.pause = 1.6;
      say(pickOf(SAY.caught(c.seat.name, w.short))); snd('wc-out', 'thud', 0.9); ctx.vibrate(c.seat, 500); tell(c, c.caught <= 3 ? 'THROWN OUT: THAT IS A SIP' : 'THROWN OUT AGAIN'); screen(c); roster();
    }
    function grab(c) { c.carry = true; c.load = doubles ? 2 : 1; c.drinks++; c.ch.hold(c.load > 1 ? c.two : c.glass); snd('wc-grab', 'ding', 0.7); ctx.vibrate(c.seat, 80); tell(c, c.load > 1 ? 'A DOUBLE! OUT THE SIDE DOOR' : 'GOT ONE: OUT THE SIDE DOOR'); screen(c); roster(); }
    function score(c) {
      c.carry = false; c.ch.hold(null); say(pickOf(SAY.score(c.seat.name))); snd('wc-score', 'ding', 0.7); gain(c, c.load); tell(c, `${c.score} SMUGGLED: GO AGAIN`); screen(c);
    }
    function gain(c, k) { // drinks out of the door, or the bouquet
      const had = total; c.score += k; total += k; el.haul.textContent = total; pop(k > 1 ? '+2' : '+1', c.x, c.z); roster();
      if (had < GOAL && total >= GOAL) { el.haul.parentElement.classList.add('done'); ctx.banner('PARTY CRASHED', 'keep going, the bar is still open', 2); }
    }
    G.place = (i, x, z) => { const c = Cs[i]; c.x = x; c.z = z; c.vx = c.vz = 0; c.stun = c.fly = 0; };
    G.spot = (i, w = 0) => spot(Cs[i], null, W[w]);
    G.toast = () => { toast.st = 'warn'; toast.t = ctx.test ? 1 : 2.6; el.toast.innerHTML = '<b>*CLINK CLINK*</b>THE TOAST: FREEZE'; el.toast.classList.add('on'); snd('wc-clink', 'ding', 0.8); };
    G.bouquet = () => { bqDone = true; bq.on = true; bq.fly = 1; let x = 0, z = 0; for (let k = 0; k < 40; k++) { x = -15 + rnd() * 30; z = -8 + rnd() * 17; if (!blocked(x, z, 0.6)) break; } bq.x = x; bq.z = z; bq.g.visible = true; say('THE BRIDE THROWS THE BOUQUET'); ctx.banner('BOUQUET!', 'grab it: worth 2', 1.6); };
    G.double = () => { doubles = true; el.clockBox.classList.add('dbl'); el.clockBox.querySelector('small').textContent = 'DOUBLES UNTIL'; ctx.banner('DOUBLES!', 'last round: every glass counts twice', 2.2); snd('wc-clink', 'ding', 0.8); barPad.material.color.set(0xff8fb8); };
    G.end = () => { if (phase === 'sneak') { T = LEN; } };
    function blocked(x, z, r) { for (const [tx, tz] of TABLES) if (Math.hypot(x - tx, z - tz) < T_R + r) return true; return false; }
    function pushOut(o, r) {
      for (let i = 0; i < NT; i++) { const tx = TX[i], tz = TZ[i], dx = o.x - tx, dz = o.z - tz, d = Math.sqrt(dx * dx + dz * dz), m = T_R + r; if (d < m && d > 0.0001) { o.x = tx + dx / d * m; o.z = tz + dz / d * m; } }
      for (let i = 0; i < RECTS.length; i++) { const R = RECTS[i]; if (o.x > R.x0 - r && o.x < R.x1 + r && o.z > R.z0 - r && o.z < R.z1 + r) o.z = R.z1 + r; }
      o.x = Math.max(BX0, Math.min(o.z > -4 && o.z < 6.6 ? 18 : BX1, o.x)); o.z = Math.max(BZ0, Math.min(BZ1, o.z)); // (the gift table and the DJ)
    }
    let stars = Cs, cut = false;
    function finish() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.8; for (const w of W) { w.st = 'patrol'; w.tgt = null; }
      toast.st = 'off'; el.toast.classList.remove('on'); bq.on = false; bq.g.visible = false;
      const best = Math.max(...Cs.map(c => c.score)), top = best > 0 ? Cs.filter(c => c.score === best) : []; stars = top.length ? top : Cs;
      for (const c of Cs) { c.top = top.includes(c); c.stun = c.fly = c.pour = c.sus = 0; c.q.visible = c.ex.visible = false; c.ch.st.spin = 0; c.ch.st.move = c.top ? 'cheer' : 'sulk'; c.h = c.top ? 0 : c.h; ctx.screen(c.seat, { kind: 'wait', title: 'LAST CALL', body: `You smuggled out ${c.score}. You got thrown out ${c.caught}×.` }); }
      // the last picture: whoever won, on the dance floor in the spotlight, below the words
      stars.forEach((c, i) => { const row = i / 4 | 0, inRow = Math.min(4, stars.length - row * 4); c.x = (i % 4 - (inRow - 1) / 2) * 1.7; c.z = 2 + row * 1.6; c.h = 0; }); follow.position.set(11.5, 0, 13.2); cut = true;
      Cs.filter(c => !stars.includes(c)).forEach((c, i, a) => { c.x = (i - (a.length - 1) / 2) * 1.7; c.z = -4.3; c.h = 0; });
      for (const w of W) { w.x = w.wi ? 7.2 : -7.2; w.z = -4.6; w.h = w.look = 0; w.tag.visible = false; } for (const f of crowd.folk) if (!f.sit && f.hz > 1) { f.hx = f.x = (f.hx < 0 ? -4.6 : 4.6) + Math.sin(f.ph) * 0.5; f.z = f.hz; }
      el.say.classList.remove('pop');
      ctx.banner('LAST CALL', total >= GOAL ? `${total} drinks smuggled out: the party is crashed` : `only ${total} of ${GOAL}: amateurs`, pt);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: Math.min(3, c.caught), give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${c.score} smuggled${c.bouquets ? ' · caught the bouquet' : ''}${c.caught ? ` · thrown out ${c.caught}×` : ''}` }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} drank the open bar dry` : 'Nobody got a single drink out';
    }

    // bots: to the bar, back to the door; blend when someone looks; run for the dance floor when charged
    function bot(c, dt) {
      const B = c.bot, near = W.some(w => !w.tgt && sees(w, c) > 0 && Math.hypot(c.x - w.x, c.z - w.z) < 6);
      if (chaser(c)) { if (Math.hypot(c.x - DOOR.x, c.z - DOOR.z) < Math.hypot(c.x, c.z - 0.5)) return steer(c, DOOR.x, DOOR.z); const fx = (DF.x0 + DF.x1) / 2 + Math.sin(c.i) * 2, fz = (DF.z0 + DF.z1) / 2; if (onFloor(c.x, c.z) && Math.hypot(c.x - fx, c.z - fz) < 2) return { x: 0, y: 0, hold: true }; return steer(c, fx, fz); }
      if (toast.st === 'freeze' || toast.st === 'warn' && toast.t < 0.6) return { x: 0, y: 0, hold: true };
      if (B.blendT > 0) { B.blendT -= dt; return { x: 0, y: 0, hold: true }; }
      if (near && c.sus > 0.25 && Math.random() < dt * 1.8) { B.blendT = 0.8 + Math.random() * 1.4; return { x: 0, y: 0, hold: true }; }
      if (bq.on && bq.fly <= 0 && Math.hypot(bq.x - c.x, bq.z - c.z) < 9) return steer(c, bq.x, bq.z);
      return c.carry ? steer(c, DOOR.x + 0.5, DOOR.z) : steer(c, (BAR.x0 + BAR.x1) / 2 + B.lane * 2, -10.3);
    }
    function steer(c, gx, gz) { // round the tables (the bots, and the two who chase)
      let dx = gx - c.x, dz = gz - c.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const gx0 = dx, gz0 = dz;
      for (let i = 0; i < NT; i++) { const ox = TX[i] - c.x, oz = TZ[i] - c.z, od = Math.sqrt(ox * ox + oz * oz) || 1; if (od < T_R + 1.3 && od < d && ox * gx0 + oz * gz0 > 0) { const w = (T_R + 1.3 - od) / 1.3; let px = -oz / od, pz = ox / od; if (px * gx0 + pz * gz0 < 0) { px = -px; pz = -pz; } dx += px * w * 1.6 - ox / od * w * 0.5; dz += pz * w * 1.6 - oz / od * w * 0.5; } }
      if (c.bot) dx += Math.sin(T * 0.9 + c.bot.wob) * 0.15; const m = Math.hypot(dx, dz) || 1, s = Math.min(1, d / 0.6);
      return { x: dx / m * s, y: -dz / m * s, hold: false };
    }

    G.update = dt => {
      clk += dt; T += phase === 'sneak' ? dt : 0; pt -= dt; // (clk moves everybody, T is the night's clock)
      beatT -= dt; if (beatT <= 0) { beatT = 0.42; beat++; if (toast.st !== 'freeze') paintFloor(beat); spill.material.opacity = beat % 2 ? 0.8 : 1; }
      strings.userData.twinkle(clk, 0.45, 2.6);
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'sneak'; ctx.banner('GO', '', 0.7); hud.querySelector('.prog').classList.add('away'); }
      else if (phase === 'over' && pt <= 0 && !G.done) G.done = true;
      if (phase === 'sneak' && T >= LEN) finish();
      const live = phase === 'sneak', left = Math.max(0, LEN - T);
      put('clock', Math.ceil(left), v => { el.clock.textContent = `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; }); put('late', live && left < 20, v => el.clockBox.classList.toggle('late', v));
      // the toast, the bouquet, the doubles
      if (live) {
        if (toast.st === 'off' && toast.next < TOASTS.length && T >= TOASTS[toast.next] * LEN) { toast.next++; G.toast(); }
        if (toast.st === 'warn') { toast.t -= dt; if (Math.floor((toast.t + dt) * 3) !== Math.floor(toast.t * 3)) ctx.tone({ type: 'sine', f0: 2600, f1: 2500, dur: 0.06, vol: 0.06 }); if (toast.t <= 0) { toast.st = 'freeze'; toast.t = ctx.test ? 2 : 3.4; toast.grace = GRACE; el.toast.innerHTML = '<b>TO THE HAPPY COUPLE</b>NOBODY MOVE'; } }
        else if (toast.st === 'freeze') { toast.t -= dt; toast.grace -= dt; if (toast.t <= 0) { toast.st = 'off'; el.toast.classList.remove('on'); say('CHEERS. AS YOU WERE.'); } }
        if (!bqDone && T >= LEN * 0.55) G.bouquet();
        if (!doubles && T >= DOUBLES && toast.st === 'off') G.double();
      }
      const frozen = toast.st === 'freeze';
      dim += ((frozen || phase === 'over' ? 1 : toast.st === 'warn' ? 0.35 : 0) - dim) * Math.min(1, dt * 4); hemi.intensity = 1.7 - dim * 0.95; sun.intensity = 1.3 - dim * 0.85; follow.material.opacity = dim;
      if (bq.on) {
        if (bq.fly > 0) { bq.fly = Math.max(0, bq.fly - dt / (ctx.test ? 0.6 : 1.6)); const k = 1 - bq.fly; bq.g.position.set(bq.sx + (bq.x - bq.sx) * k, Math.sin(k * PI) * 7, bq.sz + (bq.z - bq.sz) * k); bq.g.rotation.y += dt * 8; bqRing.visible = bq.fly <= 0; }
        else { bq.g.position.set(bq.x, Math.abs(Math.sin(clk * 4)) * 0.15, bq.z); const c = Cs.find(c => c.stun <= 0 && Math.hypot(c.x - bq.x, c.z - bq.z) < 0.8); if (c) { bq.on = false; bq.g.visible = false; c.bouquets++; say(`${c.seat.name} CAUGHT THE BOUQUET`); snd('wc-score', 'ding', 0.8); ctx.vibrate(c.seat, 200); c.sus = Math.max(c.sus, 0.6); gain(c, 2); } }
      }
      // the crashers
      for (const c of Cs) {
        const k = ctx.ctl(c.seat), b = c.seat.bot && live ? bot(c, dt) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, hides = onFloor(c.x, c.z);
        c.blend = live && (b ? b.hold : k.down(0));
        if (c.stun > 0) { c.stun -= dt; c.vx = c.vz = 0; c.fly = Math.max(0, c.fly - dt); c.ch.st.move = c.fly > 0 ? 'tumble' : 'sulk'; c.q.visible = c.ex.visible = false; }
        else if (!live) { c.vx = c.vz = 0; if (phase === 'intro') c.ch.st.move = 'stand'; }
        else if (c.blend) { c.vx = c.vz = 0; c.ch.st.move = hides && !frozen ? 'dance' : 'drink'; }
        else {
          const m = Math.min(1, Math.hypot(sx, sy)), sp = c.carry ? SP_CARRY : SP, a = Math.min(1, dt * 16);
          c.vx += (sx * sp - c.vx) * a; c.vz += (-sy * sp - c.vz) * a;
          if (m > 0.15) c.h = Math.atan2(sx, -sy); c.ch.st.move = m > 0.15 ? 'run' : 'stand'; c.ch.st.rate = 6 + m * 6;
        }
        c.x += c.vx * dt; c.z += c.vz * dt; pushOut(c, RAD);
        if (!live || c.stun > 0) continue;
        if (!c.carry && atBar(c.x, c.z)) { if (c.pour === 0) tell(c, doubles ? 'POURING A DOUBLE…' : 'POURING…'); c.pour += dt; if (c.pour >= POUR) { c.pour = 0; grab(c); } } else if (c.pour > 0) { c.pour = 0; if (!c.carry) tell(c, task(c)); }
        if (c.carry && inDoor(c.x, c.z)) score(c);
        // their eyes: the one who sees you best builds your suspicion, faster the faster you go. Whoever stands still for the toast is just a guest
        const v0 = Math.hypot(c.vx, c.vz), moving = v0 > 0.6; let hunted = chaser(c);
        if (frozen && moving && !hunted && toast.grace <= 0 && !inDoor(c.x, c.z)) { if (W.every(w => w.tgt)) c.sus = Math.max(c.sus, 0.85); else spot(c, `${c.seat.name} MOVED DURING THE TOAST`); hunted = chaser(c); }
        if (!hunted && !(frozen && (!moving || toast.grace > 0))) {
          let v = 0, by = null; for (const w of W) if (!w.tgt) { const s = sees(w, c); if (s > v) { v = s; by = w; } }
          if (v > 0) { const rate = 1.3 * v * (c.blend ? (hides ? 0 : 0.12) : 0.3 + 0.7 * Math.min(1, v0 / SP_CARRY)) * (c.carry ? 1.6 : 1); c.sus = Math.min(1, c.sus + rate * dt); if (c.sus >= 1) { spot(c, null, by); hunted = chaser(c); } }
          else c.sus = Math.max(0, c.sus - dt * (inDoor(c.x, c.z) ? 0.6 : 0.22));
        }
        if (!hunted && !c.seen && c.sus > 0.3) { c.seen = true; tell(c, 'SHE SEES YOU: BLEND IN'); ctx.vibrate(c.seat, 70); } else if (!hunted && c.seen && c.sus < 0.1) { c.seen = false; tell(c, c.pour > 0 ? 'POURING…' : task(c)); }
        c.q.visible = c.sus > 0.15 && !hunted; c.ex.visible = !!hunted; if (c.q.visible) c.q.material.opacity = 0.4 + c.sus * 0.6;
      }
      // the crashers do not stack
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Cs[i], b = Cs[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.001) { const p = (RAD * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      // the watchers
      for (const w of W) {
        let mv = 0; const c = w.tgt, still = frozen && !(c && Math.abs(c.vx) + Math.abs(c.vz) > 0.6); // (nobody makes a scene during the toast: she waits for you to move)
        if (still) w.look = w.h + Math.sin(clk * 1.1 + w.wi * 2) * 0.7;
        else if (w.gasp > 0 && c && live) { w.gasp -= dt; w.h = w.look = Math.atan2(c.x - w.x, c.z - w.z); }
        else if (w.pause > 0) { w.pause -= dt; w.look = w.h + Math.sin(clk * 2.2) * 0.5; }
        else if (w.st === 'chase' && c && live) {
          const dx = c.x - w.x, dz = c.z - w.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(w.run + 0.8, w.run + w.catches * 0.08);
          let ux = dx / d, uz = dz / d; if (d > 2.6) { const o = steer(w, c.x, c.z); ux = o.x; uz = -o.y; }
          w.chaseT += dt; w.h = Math.atan2(ux, uz); w.look = Math.atan2(dx, dz); w.x += ux * sp * dt; w.z += uz * sp * dt; mv = sp;
          const hidden = c.blend && onFloor(c.x, c.z), lost = !sees(w, c) && !hidden;
          w.lostT = hidden ? w.lostT + dt * 1.4 : lost ? w.lostT + dt : Math.max(0, w.lostT - dt);
          if (inDoor(c.x, c.z)) giveUp(w, `${c.seat.name} RAN OUTSIDE. ${w.short} IS NOT GOING OUT THERE.`);
          else if (d < 0.85) caught(c, w);
          else if (w.lostT > (hidden ? 1 : 2.5)) giveUp(w, pickOf(SAY.lost(c.seat.name, w.short)));
          else if (w.chaseT > 10) giveUp(w, `${w.short} NEEDS TO SIT DOWN`);
        } else if (live || phase === 'intro') {
          if (w.st === 'chase') { w.st = 'patrol'; w.tgt = null; }
          const wx = w.patrol[w.wp][0], wz = w.patrol[w.wp][1], d = Math.hypot(wx - w.x, wz - w.z);
          if (w.wait > 0) { w.wait -= dt; w.look = w.h + Math.sin((1.6 - w.wait) * 2.6) * 0.9; if (w.wait <= 0) w.wp = (w.wp + 1) % w.patrol.length; }
          else if (d < 0.2) w.wait = 1.6;
          else { const o = steer(w, wx, wz), sp = Math.min(d / dt, w.walk), want = Math.atan2(o.x, -o.y); w.h += Math.atan2(Math.sin(want - w.h), Math.cos(want - w.h)) * Math.min(1, dt * 6); w.look = w.h + Math.sin(clk * 1.3 + w.wi * 2) * 0.35; w.x += o.x * sp * dt; w.z -= o.y * sp * dt; mv = w.walk; }
        }
        pushOut(w, 0.45);
        const gasp = w.gasp > 0 && w.st === 'chase', bob = gasp ? Math.sin((1 - w.gasp / GASP) * PI) * 0.5 : mv ? Math.abs(Math.sin(clk * (mv > 3 ? 14 : 8))) * 0.08 : 0; // (she jumps when she spots you)
        w.g.position.set(w.x, bob, w.z); w.g.rotation.y = w.look; w.arm.rotation.x = w.st === 'chase' ? -PI / 2 + Math.sin(clk * 12) * 0.2 : 0;
        w.coneG.visible = live || phase === 'intro'; if (w.coneG.visible) drawFan(w);
        w.coneM.color.copy(w.st === 'chase' ? HOT : w.coneC); w.coneM.opacity = w.st === 'chase' ? 0.42 : frozen ? 0.5 : 0.34;
        const st = frozen && still ? 'WATCHING THE ROOM' : w.st === 'chase' && w.tgt ? `AFTER ${w.tgt.seat.name}` : w.pause > 0 ? (w.id === 'mom' ? 'FIXING HER HAT' : 'CHECKING THE LIST') : Cs.some(c => c.sus > 0.5 && sees(w, c) > 0) ? 'SUSPICIOUS' : w.idle;
        put(w, st, v => { const e = el.wst[w.wi]; e.textContent = v; e.parentElement.classList.toggle('idle', v === w.idle); e.classList.toggle('hot', w.st === 'chase'); });
      }
      // the guests: the dancers step aside, everybody turns to look at a chase, and stands up for the toast
      const run = W.find(w => w.tgt); for (const f of crowd.folk) if (!f.sit) {
        f.x += (f.hx - f.x) * Math.min(1, dt * 1.5); f.z += (f.hz - f.z) * Math.min(1, dt * 1.5);
        for (let i = 0; i < n + NW; i++) { const o = i < n ? Cs[i] : W[i - n], dx = f.x - o.x, dz = f.z - o.z, d = Math.hypot(dx, dz); if (d < 1 && d > 0.001) { f.x = o.x + dx / d; f.z = o.z + dz / d; } }
      }
      crowd.step(clk, dt, frozen, run ? [run.tgt.x, run.tgt.z] : null);
      // draw the crashers, and the roster's suspicion bars
      const zs = Math.max(1, shot.cam.d / 26); // the crane pulled back over the whole hall: pucks and names grow so each crasher still reads
      for (const c of Cs) {
        const f = c.fly / FLY, x = c.x + (c.fx - c.x) * f, z = c.z + (c.fz - c.z) * f, hunted = chaser(c), pouring = c.pour > 0 && !hunted; c.vis.x = x; c.vis.z = z; c.ch.st.spin = f * PI * 6;
        c.ch.root.position.set(x, Math.sin(f * PI) * 6, z); c.ch.root.rotation.y = c.h; c.ch.update(clk, dt);
        c.ring.material.opacity = hunted ? 0.5 + Math.abs(Math.sin(clk * 8)) * 0.5 : c.blend && onFloor(c.x, c.z) ? 0.35 : 0.85; c.ring.scale.setScalar(zs); c.ring.visible = !f;
        const v = pouring ? c.pour / POUR : hunted ? 1 : c.sus; c.arc.visible = v > 0.04 && !f && live; if (c.arc.visible) { c.arc.position.set(x, 0.06, z); c.arc.scale.setScalar(zs * BODY); c.arc.geometry.setDrawRange(0, Math.ceil(v * 40) * 6); c.arc.material.color.setHSL(pouring ? 0.13 : 0.14 * (1 - v), 1, pouring ? 0.62 : 0.55); }
        c.tag.scale.set(c.tag0.x * zs, c.tag0.y * zs, 1); c.tag.position.y = c.ch.height + 0.45 + (zs - 1) * 0.35;
      }
      for (const k in POPS) for (const s of POPS[k]) if (s.visible) { const u = s.userData; u.t -= dt; const g = Math.min(1, (1.1 - u.t) * 7) * Math.min(1, u.t * 5) * zs; s.scale.set(u.s.x * g, u.s.y * g, 1); s.position.y = 3.6 + (1.1 - u.t) * 1.4; if (u.t <= 0) s.visible = false; }
      if ((clk * 10 | 0) !== ((clk - dt) * 10 | 0)) roster();
      barPad.material.opacity = 0.22 + Math.sin(clk * (doubles ? 9 : 4)) * 0.08; doorPad.material.opacity = Cs.some(c => c.carry) ? 0.34 + Math.sin(clk * 6) * 0.12 : 0.18;
      // the camera: a wedding videographer on a crane that keeps every crasher (and whoever is chasing one) in the shot
      // Somebody who has stood in the doorway for a while (a phone put down) is let out of the picture until they move.
      // Once it is over it cuts to whoever won.
      let some = false; shot.clear(); for (const c of Cs) { c.idle = live && inDoor(c.x, c.z) && Math.abs(c.vx) + Math.abs(c.vz) < 0.3 ? c.idle + dt : 0; if (c.idle < 4) some = true; }
      for (const c of phase === 'over' ? stars : Cs) if (!some || c.idle < 4) { shot.add(c.vis.x - 1.2, 0, c.vis.z + 1); shot.add(c.vis.x + 1.2, 3.4, c.vis.z); if (phase === 'over') shot.add(c.vis.x, 0, c.vis.z - 9); } // (room over the winner's head for the words)
      for (const w of W) if (w.tgt) { shot.add(w.x, 0, w.z); shot.add(w.x, 4.2, w.z); }
      shot.aim(cut ? 0 : dt, phase === 'over' ? { near: 12, far: 46 } : { near: 15, far: 46, cx: 13, cz0: -7, cz1: 5.5 }); cut = false;
      // the mom's and the planner's labels: at the top of the hall they would slide under the clock and the panels, so they drop down to stay in view
      camera.updateMatrixWorld();
      for (const w of W) { const t = w.tag; t.scale.set(w.tag0.x * zs, w.tag0.y * zs, 1); t.getWorldPosition(tv1); tv2.copy(tv1); tv2.y += t.scale.y * w.g.scale.y; tv1.project(camera); tv2.project(camera); const y = (0.5 - tv1.y * 0.5) * innerHeight, hp = Math.max(1, Math.abs(tv2.y - tv1.y) * 0.5 * innerHeight), top = innerHeight * 0.16; t.center.y = y < top ? 0.5 + (top - y) / hp : 0.5; }
    };
    const tv1 = new THREE.Vector3(), tv2 = new THREE.Vector3();
    G.dispose = () => { for (const c of Cs) { c.ch.hold(null); c.ch.dispose(); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    roster();
    return G;
  },
};
