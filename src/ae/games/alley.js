// ---------- CRACK HEAD ALLEY: junk cars, back alleys, a news helicopter overhead. Fall off the back of the shot and you blow up. ----------
// Top-down from the chopper. The car drives itself flat out: point the stick where you want to go. The button uses whatever
// you picked up. Each sprint ends when one car is left (or someone reaches the end of the alley). First to win 3 sprints.
// No physics engine: every car is a circle on a road made of samples along one long curve.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const SEG = 0.5, HW = 3.6, VMAX = 12.5, TURN = 3.6, BEHIND = 17, CR = 0.62, PI = Math.PI;
const POWERS = {
  rush: { name: 'THE RUSH', sub: 'go stupid fast' },
  foil: { name: 'TINFOIL HAT', sub: 'blocks one hit' },
  batch: { name: 'BAD BATCH', sub: 'drop it behind you' },
  baggie: { name: 'MYSTERY BAGGIE', sub: 'giant, tiny or on fire' },
};
const JUNK = ['SHOPPING CART', 'BATHTUB', 'COUCH', 'FRIDGE', 'PORTA-POTTY', 'OFFICE CHAIR', 'WHEELBARROW'];
const TICKER = [
  'POLICE ADVISE RESIDENTS TO STAY INDOORS AND HIDE THEIR SHOPPING CARTS',
  'LOCAL MAN: "I HAVE NEVER SEEN A COUCH GO THAT FAST"',
  'THE BATHTUB IS STILL IN THE LEAD. WE CANNOT STRESS THIS ENOUGH.',
  'SKY 6 REMINDS YOU: DUMPSTERS ARE NOT A FORM OF TRANSPORT',
  'EXPERTS DESCRIBE THE DRIVING AS "A LOT"',
];

export default {
  id: 'alley', title: 'CRACK HEAD ALLEY', color: '#FFB21F', phoneBg: '#1A1206', music: 'alley', musicVol: 0.42,
  tagline: 'Junk cars. Back alleys. Live on Sky 6.',
  tags: ['Top-down race', 'Everyone for themselves', 'First to 3'],
  story: 'Sky 6 is live over the back alleys, where the neighbourhood crack heads are racing cars built out of shopping carts, bathtubs and one very brave fridge. The cars are fast, the steering is a suggestion, and anyone who falls off the back of the shot explodes on live television.',
  how: ['Your car drives itself, flat out. Point the stick where you want it to go.', 'Grab the baggies on the road. The button uses what you got: THE RUSH, a TINFOIL HAT, a BAD BATCH to drop behind you, or a MYSTERY BAGGIE.', 'Trash fires and shopping carts get in the way. Walls bounce you.', 'Fall off the back of the screen and you explode. Last car left, first to the end, or furthest along when the clock runs out wins the sprint. First to 3 sprints wins.'],
  phone: 'Stick: point where you want to go.\nButton: use your power-up.',
  drinks: 'Every explosion is a sip. The winner hands out 3.',
  wins: 'First to 3 sprints wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TARGET = Math.max(1, ctx.opt('wins', 3)), MAXS = Math.max(TARGET, ctx.opt('sprints', 7)), LEN = Math.max(80, ctx.opt('len', 330)), CAP = Math.max(5, ctx.opt('time', 50)), L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2b2a28);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 120);
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x4a4036, 1.35));
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.1); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!ctx.test) for (const [nm, f] of [['al-boom', 'kenney-scifi/explosionCrunch_002.ogg'], ['al-boom2', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['al-bump', 'kenney-impact/impactMetal_light_001.ogg'], ['al-win', 'kenney-jingles/jingles_STEEL04.ogg']]) ctx.sound(nm, f);

    // ----- the alley: one long curve, sampled every half unit -----
    let S = [], trackLen = 0, track = null, fires = [], carts = [], bags = [], fireMesh = null;
    const asphalt = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#3d3b39'; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 500; i++) { const g = 50 + Math.random() * 30; x.fillStyle = `rgb(${g},${g - 2},${g - 4})`; x.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); }
      x.strokeStyle = '#2a2826'; x.lineWidth = 2; for (let i = 0; i < 5; i++) { x.beginPath(); let px = Math.random() * 128, py = Math.random() * 256; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 40; py += Math.random() * 30; x.lineTo(px, py); } x.stroke(); }
      x.fillStyle = '#d9b43a'; x.fillRect(62, 20, 4, 70); x.fillRect(62, 150, 4, 70);
      const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const roadM = keep(new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }));
    const flameM = keep(new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.9 }));

    function buildTrack() {
      if (track) { scene.remove(track); track.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
      track = new THREE.Group(); scene.add(track);
      // a wandering line that always heads roughly +x, so it never crosses itself
      const pts = [new THREE.Vector3(-8, 0, 0), new THREE.Vector3(0, 0, 0)]; let x = 0, z = 0, h = 0, dir = rnd() < 0.5 ? 1 : -1, len = 8;
      while (len < LEN + 40) { const st = 16 + rnd() * 14; x += Math.cos(h) * st; z += Math.sin(h) * st; len += st; pts.push(new THREE.Vector3(x, 0, z)); h = Math.max(-1.1, Math.min(1.1, h + dir * (0.25 + rnd() * 0.4))); if (rnd() < 0.7) dir = -dir; }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = Math.floor(curve.getLength() / SEG), sp = curve.getSpacedPoints(N);
      S = sp.map((p, i) => { const a = sp[Math.max(0, i - 1)], b = sp[Math.min(N, i + 1)]; let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return { x: p.x, z: p.z, tx, tz, nx: -tz, nz: tx }; });
      trackLen = (S.length - 1) * SEG;
      // the road and the sidewalks: ribbons along the samples
      const ribbon = (w, y, uv) => {
        const pos = [], uvs = [], idx = [];
        S.forEach((s, i) => { pos.push(s.x + s.nx * w, y, s.z + s.nz * w, s.x - s.nx * w, y, s.z - s.nz * w); uvs.push(0, i * SEG / 6, 1, i * SEG / 6); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
      };
      const road = new THREE.Mesh(ribbon(HW + 0.3, 0.02, true), roadM); road.receiveShadow = true; track.add(road);
      // walls, dumpsters, bins and junk along both sides: all baked into one mesh
      const side = new THREE.Group(), bricks = [0x8a4a3a, 0x7a4234, 0x93604a, 0x6e5a4c, 0x857a6c];
      for (let i = 0; i < S.length; i += 6) {
        const s = S[i];
        for (const sd of [1, -1]) {
          const o = HW + 1.5, h = 2 + ((i * 7 + (sd > 0 ? 3 : 0)) % 5) * 0.55, ang = Math.atan2(s.tz, s.tx);
          side.add(P(new THREE.BoxGeometry(3.2, h, 1.6), bricks[(i / 6 + (sd > 0 ? 2 : 0)) % bricks.length], [s.x + s.nx * (o + 0.8) * sd, h / 2, s.z + s.nz * (o + 0.8) * sd], { r: [0, -ang, 0] }));
          side.add(P(new THREE.BoxGeometry(3.2, 0.12, 0.9), 0x8f8c86, [s.x + s.nx * (HW + 0.6) * sd, 0.06, s.z + s.nz * (HW + 0.6) * sd], { r: [0, -ang, 0] }));
          const r = rnd();
          if (r < 0.18) side.add(P(new THREE.BoxGeometry(1.6, 1, 0.9), 0x2f6b3a, [s.x + s.nx * (HW + 0.55) * sd, 0.5, s.z + s.nz * (HW + 0.55) * sd], { r: [0, -ang, 0] }), P(new THREE.BoxGeometry(1.7, 0.1, 1), 0x1e4a27, [s.x + s.nx * (HW + 0.55) * sd, 1.05, s.z + s.nz * (HW + 0.55) * sd], { r: [0, -ang, 0.08] }));
          else if (r < 0.34) side.add(P(new THREE.CylinderGeometry(0.3, 0.26, 0.8, 10), 0x6d7378, [s.x + s.nx * (HW + 0.4) * sd, 0.4, s.z + s.nz * (HW + 0.4) * sd]), P(new THREE.SphereGeometry(0.32, 8, 6), 0x1a1a1a, [s.x + s.nx * (HW + 0.9) * sd + 0.3, 0.25, s.z + s.nz * (HW + 0.9) * sd]));
          else if (r < 0.42) side.add(P(new THREE.TorusGeometry(0.32, 0.13, 6, 12), 0x1a1a1a, [s.x + s.nx * (HW + 0.5) * sd, 0.13, s.z + s.nz * (HW + 0.5) * sd], { r: [PI / 2, 0, 0] }));
        }
      }
      // the start and finish lines
      for (const [k, c1, c2] of [[16, 0xf4f4f4, 0x1a1a1a], [S.length - 9, 0xff3b30, 0xf4f4f4]]) { const s = S[k], ang = Math.atan2(s.tz, s.tx); for (let j = -6; j < 6; j++) side.add(P(new THREE.BoxGeometry(0.6, 0.03, (HW * 2 + 0.6) / 12), j % 2 ? c1 : c2, [s.x + s.nx * (j + 0.5) * (HW * 2 + 0.6) / 12, 0.04, s.z + s.nz * (j + 0.5) * (HW * 2 + 0.6) / 12], { r: [0, -ang, 0] })); }
      // trash fires: a barrel each, the flames are one mesh that flickers
      fires = []; const barrels = new THREE.Group(), flames = new THREE.Group();
      for (let i = 70; i < S.length - 30; i += 46 + Math.floor(rnd() * 40)) {
        const s = S[i], k = rnd() < 0.35 ? 2 : 1;
        for (let j = 0; j < k; j++) { const off = (rnd() * 2 - 1) * (HW - 1), x = s.x + s.nx * off, z = s.z + s.nz * off; fires.push({ x, z }); barrels.add(P(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12), 0x5a4a3a, [x, 0.48, z]), P(new THREE.TorusGeometry(0.43, 0.04, 5, 14), 0x3a2e24, [x, 0.65, z], { r: [PI / 2, 0, 0] })); flames.add(P(new THREE.ConeGeometry(0.36, 0.9, 7), 0xffffff, [x, 1.35, z]), P(new THREE.ConeGeometry(0.22, 0.6, 6), 0xffffff, [x + 0.12, 1.25, z - 0.1])); }
      }
      bake(side, [], { shadows: false }); track.add(side); side.children.forEach(m => { m.receiveShadow = true; });
      bake(barrels, [], { shadows: true }); track.add(barrels);
      flames.updateMatrixWorld(true); const fg = []; flames.children.forEach(m => { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); fg.push(g); });
      fireMesh = fg.length ? new THREE.Mesh(mergeAll(fg), flameM) : null; if (fireMesh) track.add(fireMesh);
      // loose shopping carts and baggies, placed fresh each sprint
      for (const c of carts) { c.on = false; c.g.visible = false; } for (const b of bags) { b.on = false; b.g.visible = false; }
      let ci = 0, bi = 0;
      for (let i = 50; i < S.length - 30; i += 34 + Math.floor(rnd() * 30)) {
        const s = S[i];
        if (rnd() < 0.55 && ci < carts.length) { const c = carts[ci++], off = (rnd() * 2 - 1) * (HW - 0.8); Object.assign(c, { on: true, x: s.x + s.nx * off, z: s.z + s.nz * off, vx: 0, vz: 0, r: rnd() * 6 }); c.g.visible = true; }
        const s2 = S[Math.min(S.length - 1, i + 14)];
        for (const off of [-HW * 0.55, 0, HW * 0.55]) { if (bi >= bags.length || rnd() < 0.25) continue; const b = bags[bi++]; Object.assign(b, { on: true, x: s2.x + s2.nx * off, z: s2.z + s2.nz * off, back: 0 }); b.g.position.set(b.x, 0.35, b.z); b.g.visible = true; }
      }
    }
    function mergeAll(gs) { // merge plain geometries (position + normal) without importing the utils again
      let n = 0, m = 0; for (const g of gs) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = []; let o = 0;
      for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + o); o += g.attributes.position.count; g.dispose(); }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setIndex(idx); return out;
    }
    // shopping carts (loose, they get knocked around) and the baggies
    const cartG = () => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(0.9, 0.5, 0.6), 0xb9c2c9, [0, 0.55, 0]), P(new THREE.BoxGeometry(0.06, 0.4, 0.62), 0x8a949e, [-0.5, 0.75, 0]), P(new THREE.BoxGeometry(0.8, 0.05, 0.55), 0x8a949e, [0, 0.25, 0])); for (const [x, z] of [[-0.35, 0.25], [0.35, 0.25], [-0.35, -0.25], [0.35, -0.25]]) g.add(P(new THREE.SphereGeometry(0.08, 6, 5), 0x1a1a1a, [x, 0.08, z])); bake(g, [], { shadows: true }); g.visible = false; scene.add(g); return g; };
    for (let i = 0; i < 10; i++) carts.push({ on: false, g: cartG(), x: 0, z: 0, vx: 0, vz: 0, r: 0 });
    const bagG = () => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(0.42, 0.5, 0.08), 0xf4f4f4, [0, 0, 0]), P(new THREE.BoxGeometry(0.44, 0.06, 0.1), 0xff3b30, [0, 0.18, 0]), P(new THREE.BoxGeometry(0.16, 0.16, 0.1), 0xffd23a, [0, -0.04, 0.02], { r: [0, 0, PI / 4] })); bake(g, [], { shadows: false }); g.visible = false; scene.add(g); return g; };
    for (let i = 0; i < 24; i++) bags.push({ on: false, g: bagG(), x: 0, z: 0, back: 0 });
    // mines (bad batches) and explosions, pooled
    const mines = Array.from({ length: 8 }, () => { const g = bake(Gp(P(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 10), 0x6b8a2f, [0, 0.07, 0]), P(new THREE.SphereGeometry(0.12, 8, 6), 0x9dff5a, [0, 0.18, 0]), P(new THREE.BoxGeometry(0.5, 0.04, 0.04), 0x1a1a1a, [0, 0.15, 0], { r: [0, 0.6, 0] })), [], { shadows: false }); g.visible = false; scene.add(g); return { on: false, g, x: 0, z: 0, by: null, t: 0 }; });
    const boomM = keep(new THREE.MeshBasicMaterial({ color: 0xffa02a, transparent: true, opacity: 1, depthWrite: false })), smokeM = keep(new THREE.MeshBasicMaterial({ color: 0x3a3632, transparent: true, opacity: 0.8, depthWrite: false })), boomG = keep(new THREE.SphereGeometry(1, 14, 10));
    const booms = Array.from({ length: 6 }, () => { const a = new THREE.Mesh(boomG, boomM.clone()), b = new THREE.Mesh(boomG, smokeM.clone()); own.push(a.material, b.material); a.visible = b.visible = false; scene.add(a, b); return { a, b, t: 9 }; });
    function boomAt(x, z, big = 1) { const b = booms.find(b => b.t > 1.2) || booms[0]; b.t = 0; b.big = big; b.a.position.set(x, 0.8, z); b.b.position.set(x, 1.2, z); b.a.visible = b.b.visible = true; shake = Math.max(shake, 0.6 * big); }

    // ----- which way to go: big chevrons on the road at the start, and a WRONG WAY arrow for anyone driving backwards -----
    const chev = (() => { const sh = new THREE.Shape(); sh.moveTo(0.6, 0); sh.lineTo(-0.2, 0.7); sh.lineTo(-0.6, 0.7); sh.lineTo(0.2, 0); sh.lineTo(-0.6, -0.7); sh.lineTo(-0.2, -0.7); sh.closePath(); const g = new THREE.ShapeGeometry(sh); g.rotateX(-PI / 2); return keep(g); })();
    const arrowM = keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, depthWrite: false })), wrongM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.95, depthWrite: false }));
    const startArrows = (() => { const gs = [0, 1.6, 3.2].map(x => chev.clone().scale(2.2, 1, 2.2).translate(x, 0, 0)); const m = new THREE.Mesh(mergeAll(gs), arrowM); m.renderOrder = 4; m.visible = false; scene.add(m); return m; })();
    const wrongArrow = () => { const m = new THREE.Mesh(chev, wrongM); m.scale.setScalar(1.3); m.renderOrder = 4; m.visible = false; scene.add(m); return m; };
    function pointArrows() { const s = S[Math.min(S.length - 1, 22)]; startArrows.position.set(s.x, 0.07, s.z); startArrows.rotation.y = -Math.atan2(s.tz, s.tx); startArrows.visible = true; }

    // ----- the cars -----
    function junk(kind, col) {
      const g = new THREE.Group(), c = new THREE.Color(col), dark = c.clone().multiplyScalar(0.55), W = 0x1a1a1a;
      const wheels = (sizes) => [[-0.5, 0.36], [0.5, 0.36], [-0.5, -0.36], [0.5, -0.36]].forEach(([x, z], i) => g.add(P(new THREE.CylinderGeometry(sizes[i], sizes[i], 0.12, 10), W, [x, sizes[i], z], { r: [PI / 2, 0, 0] })));
      if (kind === 0) { g.add(P(new THREE.BoxGeometry(1.2, 0.55, 0.8), 0xb9c2c9, [0, 0.62, 0]), P(new THREE.BoxGeometry(1.1, 0.05, 0.72), dark, [0, 0.38, 0]), P(new THREE.BoxGeometry(0.06, 0.5, 0.8), c, [-0.66, 0.85, 0])); wheels([0.12, 0.12, 0.12, 0.12]); }
      else if (kind === 1) { g.add(P(new THREE.CylinderGeometry(0.48, 0.42, 0.55, 14), 0xf4f1ea, [0, 0.62, 0], { s: [1.4, 1, 0.9] }), P(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 14), 0x7fc6ff, [0, 0.86, 0], { s: [1.35, 1, 0.85] }), P(new THREE.SphereGeometry(0.07, 6, 5), c, [0.55, 0.92, 0])); for (const [x, z] of [[-0.45, 0.3], [0.45, 0.3], [-0.45, -0.3], [0.45, -0.3]]) g.add(P(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b24a, [x, 0.2, z])); wheels([0.16, 0.2, 0.18, 0.16]); }
      else if (kind === 2) { g.add(P(new THREE.BoxGeometry(1.3, 0.35, 0.85), c, [0, 0.55, 0]), P(new THREE.BoxGeometry(0.3, 0.6, 0.85), dark, [-0.55, 0.9, 0]), P(new THREE.BoxGeometry(1.3, 0.3, 0.18), dark, [0, 0.8, 0.42]), P(new THREE.BoxGeometry(1.3, 0.3, 0.18), dark, [0, 0.8, -0.42])); wheels([0.2, 0.16, 0.22, 0.2]); }
      else if (kind === 3) { g.add(P(new THREE.BoxGeometry(1.35, 0.6, 0.85), 0xeeeeee, [0, 0.62, 0]), P(new THREE.BoxGeometry(0.04, 0.4, 0.06), 0x9a9a9a, [0.4, 0.95, 0.44]), P(new THREE.BoxGeometry(0.5, 0.2, 0.5), c, [0.35, 0.92, 0])); wheels([0.18, 0.18, 0.18, 0.18]); }
      else if (kind === 4) { g.add(P(new THREE.BoxGeometry(0.85, 1.4, 0.85), 0x2f7dc9, [0, 0.95, 0]), P(new THREE.BoxGeometry(0.9, 0.12, 0.9), 0x1d4f80, [0, 1.7, 0]), P(new THREE.BoxGeometry(0.06, 0.8, 0.6), c, [0.44, 0.95, 0])); wheels([0.16, 0.16, 0.16, 0.16]); }
      else if (kind === 5) { g.add(P(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 6), 0x555555, [0, 0.35, 0]), P(new THREE.BoxGeometry(0.75, 0.14, 0.75), c, [0, 0.58, 0]), P(new THREE.BoxGeometry(0.12, 0.7, 0.7), dark, [-0.36, 0.95, 0])); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; g.add(P(new THREE.BoxGeometry(0.5, 0.05, 0.08), 0x333333, [Math.cos(a) * 0.22, 0.15, Math.sin(a) * 0.22], { r: [0, -a, 0] }), P(new THREE.SphereGeometry(0.07, 6, 5), W, [Math.cos(a) * 0.45, 0.07, Math.sin(a) * 0.45])); } }
      else { g.add(P(new THREE.CylinderGeometry(0.5, 0.25, 0.45, 12), c, [0, 0.55, 0], { s: [1.4, 1, 1] }), P(new THREE.BoxGeometry(1, 0.05, 0.05), 0x6b4a2f, [-0.6, 0.55, 0.3]), P(new THREE.BoxGeometry(1, 0.05, 0.05), 0x6b4a2f, [-0.6, 0.55, -0.3]), P(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12), W, [0.6, 0.22, 0], { r: [PI / 2, 0, 0] })); }
      bake(g, [], { shadows: true }); return g;
    }
    const foilM = keep(new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.9, roughness: 0.25 }));
    const C = players.map((seat, i) => {
      const kind = (i + Math.floor(rnd() * JUNK.length)) % JUNK.length, root = new THREE.Group(), body = junk(kind, ctx.color(seat));
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(0.62); ch.root.rotation.y = PI / 2; ch.root.position.set(kind === 4 ? 0.1 : -0.1, kind === 4 ? 0.25 : 0.45, 0); ch.st.move = 'drive';
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.6 }); tag.position.set(0, 2.6, 0);
      const hat = new THREE.Mesh(keep(new THREE.ConeGeometry(0.28, 0.45, 6)), foilM); hat.position.y = ch.height * 0.62 + 0.75; hat.visible = false;
      const flame = new THREE.Mesh(keep(new THREE.ConeGeometry(0.5, 1.4, 7)), flameM); flame.position.y = 1.6; flame.visible = false;
      root.add(body, ch.root, tag, hat, flame); scene.add(root);
      return { seat, ch, root, body, tag, hat, flame, wrong: wrongArrow(), wrongT: 0, kind, x: 0, z: 0, h: 0, v: 0, s: 0, out: false, stun: 0, power: null, foil: false, rush: 0, size: 1, sizeT: 0, fire: 0, wins: 0, booms: 0, jit: 0, botT: rnd() * 2, steer: 0 };
    });

    // ----- the news broadcast -----
    hud.innerHTML = `<div class="bug"><i></i>SKY 6 <b>LIVE</b><em></em></div><div class="board">${C.map(c => `<span style="--pc:${ctx.color(c.seat)}">${c.seat.name}<b></b></span>`).join('')}</div>
      <div class="third"><div class="tag">BREAKING</div><div class="head"></div><div class="tick"><span></span></div></div>`;
    const el = { clock: hud.querySelector('.bug em'), head: hud.querySelector('.head'), tick: hud.querySelector('.tick span'), board: [...hud.querySelectorAll('.board span')] };
    el.tick.textContent = TICKER.join('   ·   ') + '   ·   ' + C.map(c => `${c.seat.name} IS DRIVING A ${JUNK[c.kind]}`).join('   ·   ');
    const head = t => { el.head.textContent = t; };
    const stars = () => el.board.forEach((e, i) => { e.querySelector('b').textContent = '★'.repeat(C[i].wins); e.classList.toggle('out', C[i].out); });

    let T = 0, phase = 'intro', pt = 0, rt = 0, sprint = 0, shake = 0, lead = null, camX = 0, camZ = 0;
    const G = { scene, camera, done: false, results: [], headline: '', C, get phase() { return phase; }, get sprint() { return sprint; }, get S() { return S; }, get lead() { return lead; }, get rt() { return rt; }, CAP, fires: () => fires, bags, mines };

    function padFor(c) { const pw = c.power && POWERS[c.power]; ctx.screen(c.seat, { kind: 'stick', hint: 'Point where you want to go', buttons: [pw ? { label: pw.name, sub: pw.sub } : { label: '…', sub: 'grab a baggie' }] }); }
    function startSprint() {
      sprint++; phase = 'intro'; pt = ctx.test ? 1 : 3; rt = 0; buildTrack(); lead = null; pointArrows(); el.clock.textContent = ''; el.clock.classList.remove('low');
      const s0 = 6; C.forEach((c, i) => { const row = Math.floor(i / 4), col = i % 4, s = S[s0 - row * 3 > 0 ? s0 - row * 3 : 0], off = (col - 1.5) * 1.5;
        Object.assign(c, { x: s.x + s.nx * off, z: s.z + s.nz * off, h: Math.atan2(s.tz, s.tx), v: 0, s: s0, out: false, stun: 0, power: null, foil: false, rush: 0, size: 1, sizeT: 0, fire: 0 }); c.root.visible = true; c.hat.visible = c.flame.visible = c.wrong.visible = false; c.wrongT = 0; c.root.scale.setScalar(1); c.ch.st.move = 'drive'; c.ch.st.spin = 0; padFor(c); ctx.status(c.seat, { msg: `SPRINT ${sprint}` }); });
      for (const m of mines) { m.on = false; m.g.visible = false; }
      stars(); head(`SPRINT ${sprint}: ${C.length} JUNK CARS, ONE ALLEY`); ctx.banner(sprint === 1 ? 'START YOUR JUNK' : `SPRINT ${sprint}`, 'follow the arrows. point the stick where you want to go', ctx.test ? 0.8 : 2.4);
    }
    function explode(c, why) {
      if (c.out) return;
      if (c.foil && why !== 'fire' && why !== 'behind' && why !== 'clock') { c.foil = false; c.hat.visible = false; head(`${c.seat.name}'S TINFOIL HAT WORKED. SCIENCE IS BAFFLED.`); ctx.tone({ type: 'triangle', f0: 900, f1: 500, dur: 0.15, vol: 0.12 }); c.stun = 0.5; return; }
      c.out = true; c.booms++; c.v = 0; c.fire = 0; c.flame.visible = c.wrong.visible = false; boomAt(c.x, c.z, 1.2); c.ch.st.move = 'panic';
      ctx.sfx(ctx.hasSound('al-boom') ? (Math.random() < 0.5 ? 'al-boom' : 'al-boom2') : 'buzz', 0.9); ctx.vibrate(c.seat, 400);
      head(why === 'clock' ? `${c.seat.name} RAN OUT OF TIME. AND THEN EXPLODED.` : why === 'behind' ? `${c.seat.name} FELL OUT OF THE SHOT AND EXPLODED` : why === 'fire' ? `${c.seat.name} WAS ON FIRE FOR TOO LONG` : `${c.seat.name} EXPLODED. LIVE. ON AIR.`);
      ctx.screen(c.seat, { kind: 'one', label: { label: 'THROW TRASH', sub: 'drop a flaming can on the leader' } }); ctx.status(c.seat, { msg: 'KABOOM' }); stars();
    }
    function spin(c, t = 0.9) { if (c.foil) { c.foil = false; c.hat.visible = false; head(`${c.seat.name}'S TINFOIL HAT WORKED. SCIENCE IS BAFFLED.`); return; } c.stun = t; c.v *= 0.3; ctx.vibrate(c.seat, 120); ctx.sfx(ctx.hasSound('al-bump') ? 'al-bump' : 'thud', 0.7); }
    function use(c) {
      const p = c.power; if (!p) return; c.power = null;
      if (p === 'rush') { c.rush = 2.6; head(`${c.seat.name} HIT THE RUSH`); ctx.tone({ type: 'sawtooth', f0: 200, f1: 1400, dur: 0.4, vol: 0.06 }); }
      else if (p === 'foil') { c.foil = true; c.hat.visible = true; head(`${c.seat.name} PUT ON A TINFOIL HAT`); }
      else if (p === 'batch') { const m = mines.find(m => !m.on) || mines[0]; Object.assign(m, { on: true, x: c.x - Math.cos(c.h) * 1.3, z: c.z - Math.sin(c.h) * 1.3, by: c, t: 0 }); m.g.position.set(m.x, 0, m.z); m.g.visible = true; head(`${c.seat.name} DROPPED A BAD BATCH`); }
      else { const r = Math.random(); if (r < 0.34) { c.size = 1.75; c.sizeT = 6; head(`${c.seat.name} IS NOW ENORMOUS`); } else if (r < 0.67) { c.size = 0.55; c.sizeT = 6; head(`${c.seat.name} SHRANK. IT IS FASTER THAT WAY.`); } else { c.fire = 4.5; c.flame.visible = true; head(`${c.seat.name} IS ON FIRE. PASS IT ON.`); } ctx.tone({ type: 'sine', f0: 300, f1: 1200, dur: 0.35, vol: 0.1 }); }
      padFor(c);
    }
    function endSprint(winner) {
      phase = 'over'; pt = ctx.test ? 1.4 : 3.4; startArrows.visible = false; for (const c of C) c.wrong.visible = false;
      if (winner) { winner.wins++; ctx.banner(`${winner.seat.name} WINS THE SPRINT`, `${winner.wins} of ${TARGET}`, pt); head(`${winner.seat.name} WINS SPRINT ${sprint} IN A ${JUNK[winner.kind]}`); ctx.sfx(ctx.hasSound('al-win') ? 'al-win' : 'ding', 0.8); winner.ch.st.move = 'cheer'; }
      else { ctx.banner('NOBODY MADE IT', 'that is a lot of explosions', pt); head('NO SURVIVORS. BACK TO YOU IN THE STUDIO.'); }
      stars(); for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: winner === c ? 'You won the sprint' : c.out ? 'Kaboom' : 'Next sprint coming', body: winner ? `${winner.seat.name} has ${winner.wins} of ${TARGET}.` : 'Everybody blew up.' });
    }
    function finish() {
      const best = Math.max(...C.map(c => c.wins)), top = C.filter(c => c.wins === best && best > 0);
      G.results = C.map(c => ({ id: c.seat.uid, take: c.booms, give: top.includes(c) ? 3 : 0, win: top.includes(c), note: top.includes(c) ? `Won ${c.wins} sprint${c.wins === 1 ? '' : 's'}` : c.booms ? `Exploded ${c.booms}×` : 'Never exploded' }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'rule' : 'rules'} the alley` : 'The alley won';
      G.done = true;
    }
    const near = (c, from) => { let best = from, bd = 1e9; for (let i = Math.max(0, from - 12); i < Math.min(S.length, from + 40); i++) { const d = (S[i].x - c.x) ** 2 + (S[i].z - c.z) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
    function bot(c, dt) {
      const ahead = S[Math.min(S.length - 1, c.s + 22)], wob = Math.sin(T * 0.9 + c.botT * 3) * 1.6;
      let off = wob;
      for (const f of fires) { const dx = f.x - c.x, dz = f.z - c.z, fwd = dx * Math.cos(c.h) + dz * Math.sin(c.h); if (fwd < 0 || fwd > 10) continue; const lat = (f.x - ahead.x) * ahead.nx + (f.z - ahead.z) * ahead.nz; if (Math.abs(lat - off) < 1.4 && c.botT > -0.5) off = lat + (lat > 0 ? -2 : 2); }
      off = Math.max(-HW + 1, Math.min(HW - 1, off));
      let tx = ahead.x + ahead.nx * off, tz = ahead.z + ahead.nz * off;
      if (c.fire > 0) { const o = C.filter(o => o !== c && !o.out).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; if (o) { tx = o.x; tz = o.z; } }
      c.botT -= dt; const use = c.power && c.botT < 0; if (use) c.botT = 1 + Math.random() * 2;
      return { ang: Math.atan2(tz - c.z, tx - c.x), use, mag: 1 };
    }

    G.update = dt => {
      T += dt; pt -= dt;
      if (phase === 'intro') { if (pt <= 0) { phase = 'race'; ctx.banner('GO!', '', 0.8); ctx.sfx('ding'); } }
      else if (phase === 'over') { if (pt <= 0) { const best = Math.max(...C.map(c => c.wins)); if (best >= TARGET || sprint >= MAXS) finish(); else startSprint(); } }
      const racing = phase === 'race';
      // the cars
      for (const c of C) {
        const st = c.ch.st;
        if (c.out) {
          if (racing && (ctx.ctl(c.seat).pressed(0) || (c.seat.bot && Math.random() < dt * 0.35)) && lead && !lead.out && (c.trashT || 0) < T) { // drop a flaming can just ahead of the leader
            c.trashT = T + 3; const s = S[Math.min(S.length - 1, lead.s + 16)], off = (Math.random() * 2 - 1) * (HW - 1); const cart = carts.find(k => !k.on) || carts[0]; Object.assign(cart, { on: true, x: s.x + s.nx * off, z: s.z + s.nz * off, vx: 0, vz: 0, fire: 3, r: 0 }); cart.g.visible = true; boomAt(cart.x, cart.z, 0.5); head(`${c.seat.name} THREW TRASH AT ${lead.seat.name}`);
          }
          continue;
        }
        if (!racing) { c.root.position.set(c.x, 0, c.z); c.root.rotation.y = -c.h; c.ch.update(T, dt); continue; }
        const k = ctx.ctl(c.seat), b = c.seat.bot ? bot(c, dt) : null;
        const mag = b ? b.mag : Math.hypot(k.x, k.y), want = b ? b.ang : Math.atan2(-k.y, k.x);
        if (b ? b.use : k.pressed(0)) use(c);
        if (c.stun > 0) { c.stun -= dt; st.spin += dt * 10; c.h += dt * 9; }
        else {
          st.spin = 0;
          if (mag > 0.3) { let d = want - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); const rate = TURN * (c.size < 1 ? 1.25 : c.size > 1 ? 0.75 : 1); c.h += Math.max(-rate * dt, Math.min(rate * dt, d)); c.steer = Math.max(-1, Math.min(1, d)); } else c.steer *= 0.9;
          if (c.rush > 0) { c.rush -= dt; c.h += Math.sin(T * 23 + c.botT) * dt * 2.6; }
        }
        st.steer = c.steer;
        const top = VMAX * (c.rush > 0 ? 1.7 : 1) * (c.size < 1 ? 1.15 : c.size > 1 ? 0.92 : 1) * (c.fire > 0 ? 1.1 : 1);
        c.v += (top - c.v) * Math.min(1, dt * (c.stun > 0 ? 0.5 : 1.6));
        c.x += Math.cos(c.h) * c.v * dt; c.z += Math.sin(c.h) * c.v * dt;
        if (c.sizeT > 0 && (c.sizeT -= dt) <= 0) c.size = 1;
        if (c.fire > 0 && (c.fire -= dt) <= 0) explode(c, 'fire');
        // stay on the road: the walls bounce you back
        c.s = near(c, c.s); const s = S[c.s], d = (c.x - s.x) * s.nx + (c.z - s.z) * s.nz, r = CR * c.size, lim = HW - r;
        if (Math.abs(d) > lim) { const back = Math.abs(d) - lim, sg = Math.sign(d); c.x -= s.nx * back * sg; c.z -= s.nz * back * sg; const vx = Math.cos(c.h), vz = Math.sin(c.h), dn = vx * s.nx + vz * s.nz; if (dn * sg > 0) { c.h = Math.atan2(vz - 2 * dn * s.nz * 0.8, vx - 2 * dn * s.nx * 0.8); c.v *= 0.72; if (c.v > 5) { ctx.sfx(ctx.hasSound('al-bump') ? 'al-bump' : 'thud', 0.5); shake = Math.max(shake, 0.15); } } }
        // driving against the alley for a moment: a red arrow on the road points the right way
        if (s.tx * Math.cos(c.h) + s.tz * Math.sin(c.h) < -0.3) c.wrongT += dt; else c.wrongT = 0;
        c.wrong.visible = c.wrongT > 0.7; if (c.wrong.visible) { c.wrong.position.set(c.x + s.tx * 1.8, 0.08, c.z + s.tz * 1.8); c.wrong.rotation.y = -Math.atan2(s.tz, s.tx); c.wrong.material.opacity = 0.55 + Math.abs(Math.sin(T * 8)) * 0.45; if (c.wrongT < 0.75) head(`${c.seat.name} IS GOING THE WRONG WAY`); }
        // fires, carts, baggies, mines
        for (const f of fires) if ((f.x - c.x) ** 2 + (f.z - c.z) ** 2 < (0.5 + r) ** 2 && c.stun <= 0) { spin(c, 1); head(`${c.seat.name} DROVE THROUGH A TRASH FIRE`); }
        for (const q of carts) if (q.on) { const dx = q.x - c.x, dz = q.z - c.z, dd = Math.hypot(dx, dz); if (dd < 0.6 + r && dd > 0) { if (q.fire > 0 && c.stun <= 0) spin(c, 1); q.vx = dx / dd * (c.v * 0.9 + 3); q.vz = dz / dd * (c.v * 0.9 + 3); c.v *= 0.8; } }
        for (const g of bags) if (g.on && (g.x - c.x) ** 2 + (g.z - c.z) ** 2 < (0.45 + r) ** 2) { g.on = false; g.g.visible = false; g.back = 4; if (!c.power) { c.power = ['rush', 'foil', 'batch', 'baggie'][Math.floor(Math.random() * 4)]; padFor(c); ctx.vibrate(c.seat, 40); ctx.tone({ type: 'sine', f0: 700, f1: 1000, dur: 0.08, vol: 0.08 }); } }
        for (const m of mines) if (m.on && m.t > (m.by === c ? 0.8 : 0.15) && (m.x - c.x) ** 2 + (m.z - c.z) ** 2 < (0.45 + r) ** 2) { m.on = false; m.g.visible = false; boomAt(m.x, m.z, 0.6); spin(c, 1.2); head(`${c.seat.name} FOUND ${m.by && m.by !== c ? m.by.seat.name + "'S" : 'THEIR OWN'} BAD BATCH`); }
        // the look of it
        c.root.position.set(c.x, c.stun > 0 ? Math.abs(Math.sin(T * 12)) * 0.2 : Math.abs(Math.sin(T * 20 + c.botT)) * 0.04, c.z); c.root.rotation.y = -c.h; c.root.rotation.x = c.steer * 0.08;
        const sc = c.root.scale.x + (c.size - c.root.scale.x) * Math.min(1, dt * 6); c.root.scale.setScalar(sc); c.tag.scale.set(1.6 * 1.6 / sc, 0.4 * 1.6 / sc, 1);
        if (c.flame.visible) c.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        c.ch.update(T, dt);
      }
      if (racing) {
        // cars bump each other; fire passes on contact
        const live = C.filter(c => !c.out);
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), R2 = CR * (a.size + b.size);
          if (d < R2 && d > 0.001) { const push = (R2 - d) / 2, nx = dx / d, nz = dz / d, wa = b.size / (a.size + b.size), wb = a.size / (a.size + b.size); a.x -= nx * push * 2 * wa; a.z -= nz * push * 2 * wa; b.x += nx * push * 2 * wb; b.z += nz * push * 2 * wb;
            if (a.fire > 0 && !(b.fire > 0) && (a.passT || 0) < T) { b.fire = a.fire + 1; a.fire = 0; a.flame.visible = false; b.flame.visible = true; b.passT = T + 0.6; head(`${a.seat.name} PASSED THE FIRE TO ${b.seat.name}`); }
            else if (b.fire > 0 && !(a.fire > 0) && (b.passT || 0) < T) { a.fire = b.fire + 1; b.fire = 0; b.flame.visible = false; a.flame.visible = true; a.passT = T + 0.6; head(`${b.seat.name} PASSED THE FIRE TO ${a.seat.name}`); }
            if (a.size > 1.4 && b.size <= 1) spin(b, 0.6); else if (b.size > 1.4 && a.size <= 1) spin(a, 0.6);
          }
        }
        // whoever is furthest along leads; too far behind and you blow up
        lead = live.reduce((m, c) => !m || c.s > m.s ? c : m, null);
        if (lead) for (const c of live) if ((lead.s - c.s) * SEG > BEHIND) explode(c, 'behind');
        const left = C.filter(c => !c.out);
        rt += dt; if (rt > 3) startArrows.visible = false;
        const tl = Math.max(0, CAP - rt); const sec = Math.ceil(tl); el.clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; el.clock.classList.toggle('low', tl < 10);
        if (rt >= CAP && !(lead && lead.s >= S.length - 9)) { // out of time: the furthest car wins; a car alone has to beat the clock or it blows
          if (n === 1) { for (const c of left) explode(c, 'clock'); endSprint(null); } else endSprint(lead);
        }
        else if (lead && lead.s >= S.length - 9) endSprint(lead);
        else if (n > 1 && left.length <= 1) endSprint(left[0] || null);
        else if (!left.length) endSprint(null);
        if (Math.random() < dt * 0.15 && lead) head([`${lead.seat.name} IS IN THE LEAD IN A ${JUNK[lead.kind]}`, `${left.length} CARS STILL ON THE ROAD`, 'WE ARE BEING TOLD THAT IS NOT A REAL CAR'][Math.floor(Math.random() * 3)]);
      }
      // loose carts slide and stop; baggies come back; mines tick; explosions grow and fade
      for (const q of carts) if (q.on) { q.x += q.vx * dt; q.z += q.vz * dt; q.vx *= 1 - Math.min(1, dt * 2.2); q.vz *= 1 - Math.min(1, dt * 2.2); q.r += (Math.abs(q.vx) + Math.abs(q.vz)) * dt * 0.6; if (q.fire > 0) q.fire -= dt; q.g.position.set(q.x, 0, q.z); q.g.rotation.y = q.r; }
      for (const g of bags) { if (g.on) { g.g.rotation.y = T * 2; g.g.position.y = 0.35 + Math.sin(T * 4 + g.x) * 0.06; } else if (g.back > 0 && (g.back -= dt) <= 0) { g.on = true; g.g.visible = true; } }
      for (const m of mines) if (m.on) { m.t += dt; m.g.rotation.y = T * 3; }
      for (const b of booms) if (b.t < 1.2) { b.t += dt; const k = b.t / 1.2; b.a.scale.setScalar((0.6 + k * 2.4) * b.big); b.a.material.opacity = Math.max(0, 1 - k * 1.6); b.b.scale.setScalar((0.8 + k * 3) * b.big); b.b.position.y = 1.2 + k * 2; b.b.material.opacity = Math.max(0, 0.7 - k * 0.7); if (b.t >= 1.2) b.a.visible = b.b.visible = false; }
      if (fireMesh) { flameM.color.setHSL(0.07 + Math.sin(T * 17) * 0.02, 1, 0.55 + Math.sin(T * 23) * 0.08); fireMesh.scale.y = 1 + Math.sin(T * 13) * 0.04; }
      // the chopper's shot: follow the pack, leaning toward the leader
      const live = C.filter(c => !c.out);
      if (live.length) { let ax = 0, az = 0; for (const c of live) { ax += c.x; az += c.z; } ax /= live.length; az /= live.length; const ld = lead && !lead.out ? lead : live[0]; const tx = ax * 0.5 + ld.x * 0.5, tz = az * 0.5 + ld.z * 0.5; const k = phase === 'intro' ? 1 : Math.min(1, dt * 3); camX += (tx - camX) * k; camZ += (tz - camZ) * k; }
      shake = Math.max(0, shake - dt * 1.5);
      camera.position.set(camX + (Math.random() - 0.5) * shake, 20 + Math.sin(T * 0.7) * 0.3, camZ + 7 + (Math.random() - 0.5) * shake); camera.lookAt(camX, 0, camZ + 0.6);
      sun.position.set(camX - 10, 26, camZ + 12); sun.target.position.set(camX, 0, camZ);
    };
    G.dispose = () => { dead = true; for (const c of C) c.ch.dispose(); if (track) track.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    startSprint();
    return G;
  },
};
