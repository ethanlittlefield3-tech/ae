// ---------- CRACK HEAD ALLEY: junk cars, back alleys, a news helicopter overhead. Fall off the back of the shot and you blow up. ----------
// The chopper flies behind the pack, so the alley always runs up the screen. The car drives itself flat out: the stick steers
// left and right, the button hops. Everything else is on the road: boost strips, baggies (a free rush), ramps, oil and burning
// trash. Each sprint ends when one car is left, someone reaches the end, or the clock runs out. First to win 3 sprints.
// No physics engine: a car is a distance along one long curve plus a sideways offset.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const SEG = 0.5, HW = 3.6, VMAX = 13, LATV = 7.5, BEHIND = 13, CR = 0.6, GRAV = 22, PI = Math.PI;
const JUNK = ['SHOPPING CART', 'BATHTUB', 'COUCH', 'FRIDGE', 'PORTA-POTTY', 'OFFICE CHAIR', 'WHEELBARROW'];
const aJunk = k => (/^[AEIOU]/.test(JUNK[k]) ? 'AN ' : 'A ') + JUNK[k];
const GRIP = [8, 5.5, 6.5, 6, 7, 9, 7.5]; // how quickly each kind of junk answers the stick
const TICKER = [
  'POLICE ADVISE RESIDENTS TO STAY INDOORS AND HIDE THEIR SHOPPING CARTS',
  'LOCAL MAN: "I HAVE NEVER SEEN A COUCH GO THAT FAST"',
  'THE BATHTUB IS STILL IN THE LEAD. WE CANNOT STRESS THIS ENOUGH.',
  'SKY 6 REMINDS YOU: DUMPSTERS ARE NOT A FORM OF TRANSPORT',
  'EXPERTS DESCRIBE THE DRIVING AS "A LOT"',
  'CITY COUNCIL STILL UNSURE WHO KEEPS BUILDING THE RAMPS',
];

export default {
  id: 'alley', title: 'CRACK HEAD ALLEY', color: '#FFB21F', phoneBg: '#1A1206', music: 'alley', musicVol: 0.42,
  tagline: 'Junk cars. Back alleys. Live on Sky 6.',
  tags: ['Race', 'Everyone for themselves', 'First to 3'],
  story: 'Sky 6 is live over the back alleys, where the neighbourhood crack heads are racing cars built out of shopping carts, bathtubs and one very brave fridge. Somebody has been leaving baggies, ramps and oil all over the road. Anyone who falls off the back of the shot explodes on live television.',
  how: ['Your car drives itself, flat out. Stick LEFT and RIGHT to steer.', 'Drive over yellow arrows and baggies to go stupid fast. Hit a ramp and you fly.', 'Oil makes you slide. Burning trash slows you down. HOP over them.', 'Fall off the bottom of the screen and you explode. Last car left, first to the end, or furthest along when the clock runs out wins the sprint. First to 3 sprints wins.'],
  phone: 'Stick: steer left and right.\nButton: HOP over the junk.',
  drinks: 'Every explosion is a sip. The winner hands out 3.',
  wins: 'First to 3 sprints wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TARGET = Math.max(1, ctx.opt('wins', 3)), MAXS = Math.max(TARGET, ctx.opt('sprints', 7)), LEN = Math.max(80, ctx.opt('len', 330)), CAP = Math.max(5, ctx.opt('time', players.length === 1 ? 27 : 50)), L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2b2a28); scene.fog = new THREE.Fog(0x2b2a28, 34, 70);
    const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 90);
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x4a4036, 1.35));
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.1); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!ctx.test) for (const [nm, f] of [['al-boom', 'kenney-scifi/explosionCrunch_002.ogg'], ['al-boom2', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['al-bump', 'kenney-impact/impactMetal_light_001.ogg'], ['al-win', 'kenney-jingles/jingles_STEEL04.ogg']]) ctx.sound(nm, f);

    // ----- the alley: one long curve, sampled every half unit -----
    let S = [], track = null, feats = [], padMesh = null, fireMesh = null;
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
    const padM = keep(new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.95, depthWrite: false }));
    const oilM = keep(new THREE.MeshBasicMaterial({ color: 0x3a2d5a, transparent: true, opacity: 0.85, depthWrite: false })), sheenM = keep(new THREE.MeshBasicMaterial({ color: 0x9a7bd8, transparent: true, opacity: 0.35, depthWrite: false }));
    const chev = (() => { const sh = new THREE.Shape(); sh.moveTo(0.6, 0); sh.lineTo(-0.2, 0.7); sh.lineTo(-0.6, 0.7); sh.lineTo(0.2, 0); sh.lineTo(-0.6, -0.7); sh.lineTo(-0.2, -0.7); sh.closePath(); const g = new THREE.ShapeGeometry(sh); g.rotateX(-PI / 2); return keep(g); })();
    const blob = keep(new THREE.CircleGeometry(1, 18).rotateX(-PI / 2));

    // where along the road: d is in world units from the start, lat is sideways (+ = right of the direction of travel)
    const at = d => { const f = Math.max(0, Math.min(S.length - 1.001, d / SEG)), i = Math.floor(f), k = f - i, a = S[i], b = S[i + 1]; const tx = a.tx + (b.tx - a.tx) * k, tz = a.tz + (b.tz - a.tz) * k, l = Math.hypot(tx, tz) || 1; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l }; };
    const place = (o, d, lat, y = 0) => { const p = at(d); o.position.set(p.x + p.nx * lat, y, p.z + p.nz * lat); o.rotation.y = -Math.atan2(p.tz, p.tx); return p; };
    let END = 0;

    function buildTrack() {
      if (track) { scene.remove(track); track.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
      track = new THREE.Group(); scene.add(track);
      // a wandering line that always heads roughly +x, so it never crosses itself
      const pts = [new THREE.Vector3(-8, 0, 0), new THREE.Vector3(0, 0, 0)]; let x = 0, z = 0, h = 0, dir = rnd() < 0.5 ? 1 : -1, len = 8;
      while (len < LEN + 40) { const st = 18 + rnd() * 14; x += Math.cos(h) * st; z += Math.sin(h) * st; len += st; pts.push(new THREE.Vector3(x, 0, z)); h = Math.max(-1, Math.min(1, h + dir * (0.2 + rnd() * 0.35))); if (rnd() < 0.7) dir = -dir; }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = Math.floor(curve.getLength() / SEG), sp = curve.getSpacedPoints(N);
      S = sp.map((p, i) => { const a = sp[Math.max(0, i - 1)], b = sp[Math.min(N, i + 1)]; let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return { x: p.x, z: p.z, tx, tz, nx: -tz, nz: tx }; });
      END = (S.length - 10) * SEG;
      const ribbon = (w, y) => {
        const pos = [], uvs = [], idx = [];
        S.forEach((s, i) => { pos.push(s.x + s.nx * w, y, s.z + s.nz * w, s.x - s.nx * w, y, s.z - s.nz * w); uvs.push(0, i * SEG / 6, 1, i * SEG / 6); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
      };
      const road = new THREE.Mesh(ribbon(HW + 0.3, 0.02), roadM); road.receiveShadow = true; track.add(road);
      // low walls, dumpsters, bins and tires along both sides: baked into one mesh
      const side = new THREE.Group(), bricks = [0x8a4a3a, 0x7a4234, 0x93604a, 0x6e5a4c, 0x857a6c];
      for (let i = 0; i < S.length; i += 6) {
        const s = S[i];
        for (const sd of [1, -1]) {
          const o = HW + 1.5, h = 1.1 + ((i * 7 + (sd > 0 ? 3 : 0)) % 5) * 0.35, ang = Math.atan2(s.tz, s.tx);
          side.add(P(new THREE.BoxGeometry(3.2, h, 1.6), bricks[(i / 6 + (sd > 0 ? 2 : 0)) % bricks.length], [s.x + s.nx * (o + 0.8) * sd, h / 2, s.z + s.nz * (o + 0.8) * sd], { r: [0, -ang, 0] }));
          side.add(P(new THREE.BoxGeometry(3.2, 0.12, 0.9), 0x8f8c86, [s.x + s.nx * (HW + 0.6) * sd, 0.06, s.z + s.nz * (HW + 0.6) * sd], { r: [0, -ang, 0] }));
          const r = rnd();
          if (r < 0.18) side.add(P(new THREE.BoxGeometry(1.6, 1, 0.9), 0x2f6b3a, [s.x + s.nx * (HW + 0.75) * sd, 0.5, s.z + s.nz * (HW + 0.75) * sd], { r: [0, -ang, 0] }), P(new THREE.BoxGeometry(1.7, 0.1, 1), 0x1e4a27, [s.x + s.nx * (HW + 0.75) * sd, 1.05, s.z + s.nz * (HW + 0.75) * sd], { r: [0, -ang, 0.08] }));
          else if (r < 0.34) side.add(P(new THREE.CylinderGeometry(0.3, 0.26, 0.8, 10), 0x6d7378, [s.x + s.nx * (HW + 0.6) * sd, 0.4, s.z + s.nz * (HW + 0.6) * sd]));
          else if (r < 0.42) side.add(P(new THREE.TorusGeometry(0.32, 0.13, 6, 12), 0x1a1a1a, [s.x + s.nx * (HW + 0.7) * sd, 0.13, s.z + s.nz * (HW + 0.7) * sd], { r: [PI / 2, 0, 0] }));
        }
      }
      for (const [k, c1, c2] of [[16, 0xf4f4f4, 0x1a1a1a], [S.length - 10, 0xff3b30, 0xf4f4f4]]) { const s = S[k], ang = Math.atan2(s.tz, s.tx); for (let j = -6; j < 6; j++) side.add(P(new THREE.BoxGeometry(0.6, 0.03, (HW * 2 + 0.6) / 12), j % 2 ? c1 : c2, [s.x + s.nx * (j + 0.5) * (HW * 2 + 0.6) / 12, 0.04, s.z + s.nz * (j + 0.5) * (HW * 2 + 0.6) / 12], { r: [0, -ang, 0] })); }

      // ----- what's on the road: one beat every 9 to 14 units, never wall to wall -----
      feats = []; const props = new THREE.Group(), pads = [], oils = [], sheens = [], flames = [];
      const lane = () => (rnd() * 2 - 1) * (HW - 1.3);
      for (let d = 26; d < END - 14; d += 9 + rnd() * 5) {
        const r = rnd(), a = lane();
        if (r < 0.3) { feats.push({ k: 'pad', d, lat: a, w: 1.05, l: 2.6 }); if (rnd() < 0.4) feats.push({ k: 'pad', d: d + 3.2, lat: a, w: 1.05, l: 2.6 }); }
        else if (r < 0.5) feats.push({ k: 'ramp', d, lat: a, w: 1.35, l: 1.6 });
        else if (r < 0.66) feats.push({ k: 'oil', d, lat: a, w: 1.2, l: 2.2 });
        else if (r < 0.8) feats.push({ k: 'trash', d, lat: a, w: 0.75, l: 1.2 });
        else { const line = rnd() < 0.5; for (let j = 0; j < 3; j++) feats.push({ k: 'bag', d: d + (line ? j * 1.6 : 0), lat: line ? a : -HW * 0.55 + j * HW * 0.55, w: 0.45, l: 0.9 }); }
        // a second thing on the other side now and then, so you choose
        if (rnd() < 0.35) { const b = a > 0 ? -HW + 1.3 + rnd() * 1.4 : HW - 1.3 - rnd() * 1.4, k = ['pad', 'oil', 'trash'][Math.floor(rnd() * 3)]; feats.push({ k, d: d + 1, lat: b, w: k === 'pad' ? 1.05 : k === 'oil' ? 1.2 : 0.75, l: k === 'pad' ? 2.6 : k === 'oil' ? 2.2 : 1.2 }); }
      }
      const tmp = new THREE.Object3D();
      for (const f of feats) {
        if (f.k === 'pad') for (let j = 0; j < 2; j++) { place(tmp, f.d - 0.6 + j * 1.2, f.lat, 0.05); tmp.scale.set(1.3, 1, 1.4); tmp.updateMatrix(); pads.push(chev.clone().applyMatrix4(tmp.matrix)); }
        else if (f.k === 'oil') { place(tmp, f.d, f.lat, 0.04); tmp.scale.set(1.35, 1, 1.05); tmp.updateMatrix(); oils.push(blob.clone().applyMatrix4(tmp.matrix)); place(tmp, f.d + 0.25, f.lat - 0.2, 0.045); tmp.scale.set(0.6, 1, 0.35); tmp.updateMatrix(); sheens.push(blob.clone().applyMatrix4(tmp.matrix)); }
        else if (f.k === 'ramp') { const g = Gp(P(new THREE.BoxGeometry(1.8, 0.1, 2.7), 0xc8a060, [0, 0.32, 0], { r: [0, 0, 0.36] }), P(new THREE.BoxGeometry(0.12, 0.62, 2.7), 0x7a5a30, [0.78, 0.31, 0]), P(new THREE.BoxGeometry(1.8, 0.02, 0.3), 0xffd23a, [0, 0.39, 1.2], { r: [0, 0, 0.36] }), P(new THREE.BoxGeometry(1.8, 0.02, 0.3), 0xffd23a, [0, 0.39, -1.2], { r: [0, 0, 0.36] })); place(g, f.d, f.lat); props.add(g); }
        else if (f.k === 'trash') { const g = Gp(P(new THREE.SphereGeometry(0.42, 8, 6), 0x1a1a1a, [-0.1, 0.32, 0.25], { s: [1, 0.8, 1] }), P(new THREE.SphereGeometry(0.36, 8, 6), 0x262626, [0.2, 0.28, -0.3], { s: [1, 0.8, 1] }), P(new THREE.BoxGeometry(0.5, 0.4, 0.5), 0x9a7a4a, [0.25, 0.2, 0.25], { r: [0, 0.5, 0] })); place(g, f.d, f.lat); props.add(g); place(tmp, f.d, f.lat, 0.95); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); flames.push(new THREE.ConeGeometry(0.42, 1.1, 7).applyMatrix4(tmp.matrix)); }
      }
      bake(side, [], { shadows: false }); track.add(side); side.children.forEach(m => { m.receiveShadow = true; });
      if (props.children.length) { bake(props, [], { shadows: true }); track.add(props); }
      padMesh = pads.length ? new THREE.Mesh(mergeAll(pads), padM) : null; if (padMesh) { padMesh.renderOrder = 3; track.add(padMesh); }
      if (oils.length) { const o = new THREE.Mesh(mergeAll(oils), oilM), h = new THREE.Mesh(mergeAll(sheens), sheenM); o.renderOrder = 2; h.renderOrder = 3; track.add(o, h); }
      fireMesh = flames.length ? new THREE.Mesh(mergeAll(flames), flameM) : null; if (fireMesh) track.add(fireMesh);
      // baggies: pooled meshes
      for (const b of bags) { b.on = false; b.g.visible = false; } let bi = 0;
      for (const f of feats) if (f.k === 'bag' && bi < bags.length) { const b = bags[bi++]; f.bag = b; Object.assign(b, { on: true, back: 0, f }); place(b.g, f.d, f.lat, 0.4); b.g.visible = true; }
      for (const o of slicks) { o.on = false; o.m.visible = false; }
    }
    function mergeAll(gs) { // merge plain geometries (position + normal) without importing the utils again
      let n = 0, m = 0; for (const g of gs) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = []; let o = 0;
      for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + o); o += g.attributes.position.count; g.dispose(); }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setIndex(idx); return out;
    }
    const bagG = () => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(0.08, 0.5, 0.42), 0xf4f4f4, [0, 0, 0]), P(new THREE.BoxGeometry(0.1, 0.06, 0.44), 0xff3b30, [0, 0.18, 0]), P(new THREE.BoxGeometry(0.1, 0.16, 0.16), 0xffd23a, [0.02, -0.04, 0], { r: [PI / 4, 0, 0] })); bake(g, [], { shadows: false }); g.visible = false; scene.add(g); return g; };
    const bags = Array.from({ length: 30 }, () => ({ on: false, g: bagG(), back: 0, f: null }));
    // oil that knocked-out players throw in front of the leader
    const slicks = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(blob, oilM); m.scale.set(1.35, 1, 1.05); m.renderOrder = 2; m.visible = false; scene.add(m); return { on: false, m, d: 0, lat: 0 }; });
    const boomM = keep(new THREE.MeshBasicMaterial({ color: 0xffa02a, transparent: true, opacity: 1, depthWrite: false })), smokeM = keep(new THREE.MeshBasicMaterial({ color: 0x3a3632, transparent: true, opacity: 0.8, depthWrite: false })), boomG = keep(new THREE.SphereGeometry(1, 14, 10));
    const booms = Array.from({ length: 6 }, () => { const a = new THREE.Mesh(boomG, boomM.clone()), b = new THREE.Mesh(boomG, smokeM.clone()); own.push(a.material, b.material); a.visible = b.visible = false; scene.add(a, b); return { a, b, t: 9 }; });
    let shake = 0;
    function boomAt(x, z, big = 1) { const b = booms.find(b => b.t > 1.2) || booms[0]; b.t = 0; b.big = big; b.a.position.set(x, 0.8, z); b.b.position.set(x, 1.2, z); b.a.visible = b.b.visible = true; shake = Math.max(shake, 0.6 * big); }
    const startArrows = (() => { const gs = [0, 1.6, 3.2].map(x => chev.clone().scale(2.2, 1, 2.2).translate(x, 0, 0)); const m = new THREE.Mesh(mergeAll(gs), padM); m.renderOrder = 4; m.visible = false; scene.add(m); return m; })();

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
    const C = players.map((seat, i) => {
      const kind = (i + Math.floor(rnd() * JUNK.length)) % JUNK.length, root = new THREE.Group(), body = junk(kind, ctx.color(seat));
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(0.62); ch.root.rotation.y = PI / 2; ch.root.position.set(kind === 4 ? 0.1 : -0.1, kind === 4 ? 0.25 : 0.45, 0); ch.st.move = 'drive';
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.set(0, 2.5, 0);
      const flame = new THREE.Mesh(keep(new THREE.ConeGeometry(0.32, 1.3, 7)), flameM); flame.rotation.z = PI / 2; flame.position.set(-1.25, 0.5, 0); flame.visible = false;
      const burn = new THREE.Mesh(keep(new THREE.ConeGeometry(0.45, 1.2, 7)), flameM); burn.position.y = 1.5; burn.visible = false;
      const tilt = new THREE.Group(); tilt.add(body, ch.root, flame, burn); root.add(tilt, tag); scene.add(root);
      return { seat, ch, root, tilt, body, tag, flame, burn, kind, d: 0, lat: 0, v: 0, lv: 0, y: 0, vy: 0, boost: 0, slip: 0, slow: 0, hopT: 0, steer: 0, out: false, wins: 0, booms: 0, botT: rnd() * 2, botLat: 0, trashT: 0 };
    });

    // ----- the news broadcast -----
    hud.innerHTML = `<div class="bug"><i></i>SKY 6 <b>LIVE</b><em></em></div><div class="board">${C.map(c => `<span style="--pc:${ctx.color(c.seat)}">${c.seat.name}<b></b></span>`).join('')}</div>
      <div class="third"><div class="tag">BREAKING</div><div class="head"></div><div class="tick"><span></span></div></div>`;
    const el = { clock: hud.querySelector('.bug em'), head: hud.querySelector('.head'), tick: hud.querySelector('.tick span'), board: [...hud.querySelectorAll('.board span')] };
    el.tick.textContent = TICKER.join('   ·   ') + '   ·   ' + C.map(c => `${c.seat.name} IS DRIVING A ${JUNK[c.kind]}`).join('   ·   ');
    let headT = 0; const head = (t, hold = 1.2) => { if (T < headT && hold < 9) return; el.head.textContent = t; headT = T + hold; };
    const stars = () => el.board.forEach((e, i) => { e.querySelector('b').textContent = '★'.repeat(C[i].wins); e.classList.toggle('out', C[i].out); });

    let T = 0, phase = 'intro', pt = 0, rt = 0, sprint = 0, lead = null, camD = 0, camA = 0;
    const G = { scene, camera, done: false, results: [], headline: '', C, bags, slicks, CAP, at, get feats() { return feats; }, get phase() { return phase; }, get sprint() { return sprint; }, get lead() { return lead; }, get rt() { return rt; }, get END() { return END; } };

    const padFor = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Left and right to steer', buttons: [{ label: 'HOP', sub: 'jump the junk' }] });
    function startSprint() {
      sprint++; phase = 'intro'; pt = ctx.test ? 1 : 3; rt = 0; buildTrack(); lead = null; el.clock.textContent = ''; el.clock.classList.remove('low');
      C.forEach((c, i) => { const row = Math.floor(i / 4), col = i % 4;
        Object.assign(c, { d: 6 - row * 2.4, lat: (col - 1.5) * 1.8 + (row ? 0.9 : 0), v: 0, lv: 0, y: 0, vy: 0, boost: 0, slip: 0, slow: 0, hopT: 0, steer: 0, out: false }); c.root.visible = true; c.flame.visible = c.burn.visible = false; c.ch.st.move = 'drive'; c.ch.st.spin = 0; padFor(c); ctx.status(c.seat, { msg: `SPRINT ${sprint}` }); });
      const p = place(startArrows, 13, 0, 0.07); startArrows.visible = true; camD = 4; camA = Math.atan2(p.tz, p.tx);
      stars(); head(C.length === 1 ? `SPRINT ${sprint}: ONE JUNK CAR VERSUS THE CLOCK` : `SPRINT ${sprint}: ${C.length} JUNK CARS, ONE ALLEY`, 3); ctx.banner(sprint === 1 ? 'START YOUR JUNK' : `SPRINT ${sprint}`, 'stick left and right to steer. button to hop', ctx.test ? 0.8 : 2.4);
    }
    function explode(c, why) {
      if (c.out) return;
      c.out = true; c.booms++; c.v = 0; c.flame.visible = c.burn.visible = false; boomAt(c.root.position.x, c.root.position.z, 1.2); c.ch.st.move = 'panic';
      ctx.sfx(ctx.hasSound('al-boom') ? (Math.random() < 0.5 ? 'al-boom' : 'al-boom2') : 'buzz', 0.9); ctx.vibrate(c.seat, 400);
      head(why === 'clock' ? `${c.seat.name} RAN OUT OF TIME. AND THEN EXPLODED.` : `${c.seat.name} FELL OUT OF THE SHOT AND EXPLODED`, 2.5);
      ctx.screen(c.seat, { kind: 'one', label: { label: 'THROW OIL', sub: 'in front of the leader' } }); ctx.status(c.seat, { msg: 'KABOOM' }); stars();
    }
    function endSprint(winner) {
      phase = 'over'; pt = ctx.test ? 1.4 : 3.4; startArrows.visible = false;
      if (winner) { winner.wins++; ctx.banner(`${winner.seat.name} WINS THE SPRINT`, `${winner.wins} of ${TARGET}`, pt); head(`${winner.seat.name} WINS SPRINT ${sprint} IN ${aJunk(winner.kind)}`, 9); ctx.sfx(ctx.hasSound('al-win') ? 'al-win' : 'ding', 0.8); winner.ch.st.move = 'cheer'; }
      else { ctx.banner('NOBODY MADE IT', 'that is a lot of explosions', pt); head('NO SURVIVORS. BACK TO YOU IN THE STUDIO.', 9); }
      stars(); for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: winner === c ? 'You won the sprint' : c.out ? 'Kaboom' : 'Next sprint coming', body: winner ? `${winner.seat.name} has ${winner.wins} of ${TARGET}.` : 'Everybody blew up.' });
    }
    function finish() {
      const best = Math.max(...C.map(c => c.wins)), top = C.filter(c => c.wins === best && best > 0);
      G.results = C.map(c => ({ id: c.seat.uid, take: c.booms, give: top.includes(c) ? 3 : 0, win: top.includes(c), note: top.includes(c) ? `Won ${c.wins} sprint${c.wins === 1 ? '' : 's'}` : c.booms ? `Exploded ${c.booms}×` : 'Never exploded' }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'rule' : 'rules'} the alley` : 'The alley won';
      G.done = true;
    }
    const hop = (c, v) => { if (c.y > 0.05) return false; c.vy = v; c.y = 0.06; return true; };
    // bots: look ahead, head for arrows and baggies, steer round oil and trash, hop when it is too late to steer
    function bot(c, dt) {
      c.botT -= dt; let want = c.botLat, jump = false;
      if (c.botT <= 0) {
        c.botT = 0.25 + Math.random() * 0.2; let best = null, bs = -1e9;
        for (const f of feats) { const ahead = f.d - c.d; if (ahead < 2 || ahead > 16) continue; const good = f.k === 'pad' || f.k === 'bag' || f.k === 'ramp'; if (!good || (f.bag && !f.bag.on)) continue; const sc = -ahead * 0.3 - Math.abs(f.lat - c.lat) + (f.k === 'pad' ? 2 : 1); if (sc > bs) { bs = sc; best = f; } }
        want = best ? best.lat : c.lat * 0.9 + Math.sin(T + c.botT) * 0.6;
        for (const f of feats) { const ahead = f.d - c.d; if (ahead < 0 || ahead > 7 || (f.k !== 'oil' && f.k !== 'trash')) continue; if (Math.abs(f.lat - want) < f.w + 0.9) want = f.lat + (want >= f.lat ? 1 : -1) * (f.w + 1.2); }
        c.botLat = Math.max(-HW + 0.9, Math.min(HW - 0.9, want));
      }
      for (const f of feats) { const ahead = f.d - c.d; if (ahead > 0.6 && ahead < 1.6 && (f.k === 'oil' || f.k === 'trash') && Math.abs(f.lat - c.lat) < f.w + CR) jump = Math.random() < 0.6; }
      return { x: Math.max(-1, Math.min(1, (c.botLat - c.lat) * 0.9)), jump };
    }

    G.update = dt => {
      T += dt; pt -= dt;
      if (phase === 'intro') { if (pt <= 0) { phase = 'race'; ctx.banner('GO!', '', 0.8); ctx.sfx('ding'); } }
      else if (phase === 'over') { if (pt <= 0) { const best = Math.max(...C.map(c => c.wins)); if (best >= TARGET || sprint >= MAXS || (n === 1 && C[0].booms >= 3)) finish(); else startSprint(); } }
      const racing = phase === 'race', live = C.filter(c => !c.out);
      lead = live.reduce((m, c) => !m || c.d > m.d ? c : m, null);
      for (const c of C) {
        const st = c.ch.st;
        if (c.out) {
          if (racing && lead && T > c.trashT && (ctx.ctl(c.seat).pressed(0) || (c.seat.bot && Math.random() < dt * 0.12))) { // drop oil just ahead of the leader
            c.trashT = T + 3; const o = slicks.find(o => !o.on) || slicks[0]; Object.assign(o, { on: true, d: lead.d + 9, lat: (Math.random() * 2 - 1) * (HW - 1.3) }); place(o.m, o.d, o.lat, 0.045); o.m.visible = true; head(`${c.seat.name} THREW OIL IN FRONT OF ${lead.seat.name}`);
          }
          if (lead && lead.d - c.d > 16) c.root.visible = false;
          continue;
        }
        const k = ctx.ctl(c.seat), b = racing && c.seat.bot ? bot(c, dt) : null;
        const sx = b ? b.x : Math.abs(k.x) > 0.12 ? k.x : 0;
        if (racing) {
          if ((b ? b.jump : k.pressed(0)) && T > c.hopT && hop(c, 6.2)) { c.hopT = T + 0.9; ctx.tone({ type: 'square', f0: 260, f1: 520, dur: 0.12, vol: 0.05 }); }
          // steering: the stick sets how fast you slide sideways; junk answers at its own pace, oil makes it mush
          const air = c.y > 0.05, grip = air ? 1.2 : c.slip > 0 ? 1.4 : GRIP[c.kind];
          c.lv += (sx * LATV * (air ? 0.5 : 1) - c.lv) * Math.min(1, dt * grip);
          if (c.slip > 0) { c.slip -= dt; c.lv += Math.sin(T * 7 + c.botT * 5) * 9 * dt; }
          // speed: flat out, faster on a boost, slower in trash; cars at the back get a little help to stay in it
          const help = lead ? Math.min(0.2, (lead.d - c.d) / BEHIND * 0.24) : 0;
          const top = VMAX * (1 + help) * (c.boost > 0 ? 1.45 : 1) * (c.slow > 0 ? 0.55 : 1) * (c.slip > 0 ? 0.92 : 1);
          c.v += (top - c.v) * Math.min(1, dt * (c.boost > 0 ? 4 : 1.6));
          if (c.boost > 0) c.boost -= dt; if (c.slow > 0) c.slow -= dt;
          c.d += c.v * dt; c.lat += c.lv * dt;
          const lim = HW - CR; if (Math.abs(c.lat) > lim) { const sg = Math.sign(c.lat); c.lat = sg * lim; if (c.lv * sg > 0) { if (Math.abs(c.lv) > 4) { ctx.vibrate(c.seat, 30); ctx.sfx(ctx.hasSound('al-bump') ? 'al-bump' : 'thud', 0.35); } c.lv = -c.lv * 0.25; c.v *= 0.985; } }
          if (air) { c.y += c.vy * dt; c.vy -= GRAV * dt; if (c.y <= 0) { c.y = 0; c.vy = 0; st.squash = 0.6; } }
          // the road under you
          if (c.y < 0.05) for (const f of feats) {
            if (Math.abs(f.d - c.d) > f.l / 2 + CR * 0.6 || Math.abs(f.lat - c.lat) > f.w + CR * 0.5) continue;
            if (f.k === 'pad' && c.boost < 0.9) { c.boost = 1.1; ctx.tone({ type: 'sawtooth', f0: 300, f1: 900, dur: 0.25, vol: 0.05 }); }
            else if (f.k === 'ramp' && hop(c, 8.4)) { head(`${c.seat.name} IS AIRBORNE`); ctx.tone({ type: 'triangle', f0: 200, f1: 700, dur: 0.3, vol: 0.07 }); }
            else if (f.k === 'oil' && c.slip <= 0) { c.slip = 1; ctx.vibrate(c.seat, 60); head(`${c.seat.name} HIT THE OIL`); }
            else if (f.k === 'trash' && c.slow <= 0) { c.slow = 0.8; c.burn.visible = true; c.burnT = T + 0.9; hop(c, 2.6); ctx.vibrate(c.seat, 120); ctx.sfx(ctx.hasSound('al-bump') ? 'al-bump' : 'thud', 0.7); head(`${c.seat.name} DROVE THROUGH BURNING TRASH`); }
            else if (f.k === 'bag' && f.bag && f.bag.on) { f.bag.on = false; f.bag.g.visible = false; f.bag.back = 5; c.boost = 1.5; ctx.vibrate(c.seat, 40); ctx.tone({ type: 'sine', f0: 600, f1: 1400, dur: 0.2, vol: 0.08 }); head(`${c.seat.name} FOUND A BAGGIE. HERE WE GO.`); }
          }
          if (c.y < 0.05) for (const o of slicks) if (o.on && c.slip <= 0 && Math.abs(o.d - c.d) < 1.5 && Math.abs(o.lat - c.lat) < 1.6) { c.slip = 1; ctx.vibrate(c.seat, 60); head(`${c.seat.name} HIT THE OIL`); }
          if (c.burn.visible && T > c.burnT) c.burn.visible = false;
        }
        c.steer += (sx - c.steer) * Math.min(1, dt * 8); st.steer = c.steer;
      }
      if (racing) {
        // cars bump: pushed apart sideways, the one behind loses a little speed
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j], dd = b.d - a.d, dl = b.lat - a.lat, D = Math.hypot(dd, dl);
          if (D < CR * 2 && D > 0.001 && Math.abs(a.y - b.y) < 0.6) { const push = (CR * 2 - D) / 2, nl = dl / D, nd = dd / D; a.lat -= nl * push; b.lat += nl * push; a.d -= nd * push * 0.5; b.d += nd * push * 0.5; const back = dd > 0 ? a : b; back.v *= 0.97; a.lv -= nl * 1.5; b.lv += nl * 1.5; }
        }
        if (lead) for (const c of live) if (lead.d - c.d > BEHIND) explode(c, 'behind');
        const left = C.filter(c => !c.out);
        rt += dt; if (rt > 3) startArrows.visible = false;
        const tl = Math.max(0, CAP - rt), sec = Math.ceil(tl); el.clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; el.clock.classList.toggle('low', tl < 10);
        if (lead && lead.d >= END) endSprint(lead);
        else if (rt >= CAP) { if (n === 1) { for (const c of left) explode(c, 'clock'); endSprint(null); } else endSprint(lead); }
        else if (n > 1 && left.length <= 1) endSprint(left[0] || null);
        else if (!left.length) endSprint(null);
        if (Math.random() < dt * 0.2 && lead) head([`${lead.seat.name} IS IN THE LEAD IN ${aJunk(lead.kind)}`, `${left.length} ${left.length === 1 ? 'CAR' : 'CARS'} STILL ON THE ROAD`, 'WE ARE BEING TOLD THAT IS NOT A REAL CAR'][Math.floor(Math.random() * 3)], 2);
      }
      // place everything
      for (const c of C) {
        if (c.out && !c.root.visible) continue;
        const p = at(c.d), a = Math.atan2(p.tz, p.tx) + (c.out ? 0 : Math.atan2(c.lv, Math.max(4, c.v)) * 0.9 + (c.slip > 0 ? Math.sin(T * 9 + c.botT) * 0.5 : 0));
        c.root.position.set(p.x + p.nx * c.lat, c.y + (c.out ? 0 : Math.abs(Math.sin(T * 20 + c.botT)) * 0.03), p.z + p.nz * c.lat); c.root.rotation.y = -a;
        c.tilt.rotation.x = -c.steer * 0.12; c.tilt.rotation.z = c.y > 0.05 ? Math.max(-0.35, Math.min(0.35, c.vy * 0.04)) : 0;
        c.flame.visible = !c.out && c.boost > 0; if (c.flame.visible) c.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        c.ch.update(T, dt);
      }
      for (const g of bags) { if (g.on) { g.g.rotation.y += dt * 2; g.g.position.y = 0.4 + Math.sin(T * 4 + g.f.d) * 0.08; } else if (g.back > 0 && (g.back -= dt) <= 0) { g.on = true; g.g.visible = true; } }
      for (const b of booms) if (b.t < 1.2) { b.t += dt; const k = b.t / 1.2; b.a.scale.setScalar((0.6 + k * 2.4) * b.big); b.a.material.opacity = Math.max(0, 1 - k * 1.6); b.b.scale.setScalar((0.8 + k * 3) * b.big); b.b.position.y = 1.2 + k * 2; b.b.material.opacity = Math.max(0, 0.7 - k * 0.7); if (b.t >= 1.2) b.a.visible = b.b.visible = false; }
      padM.color.setHSL(0.13, 1, 0.5 + Math.sin(T * 10) * 0.12);
      if (fireMesh) { flameM.color.setHSL(0.07 + Math.sin(T * 17) * 0.02, 1, 0.55 + Math.sin(T * 23) * 0.08); fireMesh.scale.y = 1 + Math.sin(T * 13) * 0.03; }
      // the chopper flies behind the pack, so the alley always runs up the screen
      if (live.length) { let ad = 0; for (const c of live) ad += c.d; ad /= live.length; const tgt = Math.max(ad + 1, (lead ? lead.d : ad) - 4) + (racing && lead ? lead.v * 0.2 : 0); camD += (tgt - camD) * (phase === 'intro' ? 1 : Math.min(1, dt * 5)); }
      const p = at(camD), wa = Math.atan2(p.tz, p.tx); let da = wa - camA; da = Math.atan2(Math.sin(da), Math.cos(da)); camA += da * Math.min(1, dt * 2.2);
      const fx = Math.cos(camA), fz = Math.sin(camA); shake = Math.max(0, shake - dt * 1.5);
      camera.position.set(p.x - fx * 10 + (Math.random() - 0.5) * shake, 19, p.z - fz * 10 + (Math.random() - 0.5) * shake); camera.lookAt(p.x, 0, p.z);
      sun.position.set(p.x - 8, 26, p.z + 10); sun.target.position.set(p.x + fx * 4, 0, p.z + fz * 4);
    };
    G.dispose = () => { dead = true; for (const c of C) c.ch.dispose(); if (track) track.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); startArrows.geometry.dispose(); for (const o of own) o.dispose && o.dispose(); };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    startSprint();
    return G;
  },
};
