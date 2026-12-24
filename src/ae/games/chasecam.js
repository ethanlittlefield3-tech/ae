// ---------- CHASE CAM: an action movie's big chase, shot over the star's shoulder. The star is whoever is in front. ----------
// The camera bike rides right behind the leader, so the screen is the leader's view of the road ahead. Everyone else has to
// stay in the shot: drop behind the camera, run wide out of the frame, or take the other side of a wall from the star, and a
// red bar fills. When it is full the director yells CUT and you are off the movie. Everyone runs by themselves: the stick
// steers (push up to sprint), JUMP clears crates and gaps, SLIDE gets under signs and pipes, and sliding into someone trips
// them. The camera bike never slows below a pace, so even the star can be cut. Cut runners join the stunt crew: they hang on
// a wire over the road ahead, swing with the stick and drop crates, and a crate that trips someone puts its dropper back in
// the movie, once a scene. Three scenes: the rooftops, the market, the subway.
// On the road yellow arrows always mean JUMP and blue bars always mean SLIDE.
// No physics engine: a runner is a distance along one long curve plus a sideways offset.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake, SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { skyDome, starField } from '../dress.js';

const SEG = 0.5, HW = 4, R = 0.32, PI = Math.PI;
const RUN = 7, SPRINT = 9.2, SLOW = 4.6, BOOST = 9.8, LATV = 5.2, JUMPV = 6.2, GRAV = 18, DRAFT = 0.75, CHASE = 0.95; // (CHASE: how much faster than the star a runner at the back of the shot can go)
const BACK = 7.6, TIGHT = 1.5, CAMY = 3.3, BIKE = 8.5, OFF = 2, GRACE = 2.2, DOWN = 0.6, SLIDE_T = 0.7, LOG = [];
const PRESS = 0.18, EDGE = 0.1, CRANE = 12.5, RELOAD = 4, YELLOW = 0xffd23a, BLUE = 0x4fd8ff; // BIKE: its top speed, under a sprint's: a star on an energy drink pulls ahead of the bike too, and does not have everybody cut at once; TIGHT: how much closer the bike rides by the end of a scene; PRESS: a tap this early still counts; EDGE: how long feet hang on past a roof's edge
const SETS = [
  { id: 'roofs', name: 'THE ROOFTOPS', tip: 'jump the gaps between buildings', bg: 0x3b2c4c, fog: [26, 74], hemi: [0xffd8c8, 0x2a2440, 1.35], sun: [0xffa070, 2.1], floor: 0x9a94a4, side: 0x7a7080 },
  { id: 'market', name: 'THE MARKET', tip: 'carts cross the street. slide under the signs', bg: 0x9cc6e6, fog: [34, 86], hemi: [0xffffff, 0x6a5a40, 1.5], sun: [0xfff0d0, 2.3], floor: 0xc4ab88, side: 0x8a7a60 },
  { id: 'tunnel', name: 'THE SUBWAY', tip: 'pillars split the platform. stay on the star\'s side', bg: 0x0c0e14, fog: [16, 52], hemi: [0xc4d4f4, 0x4a3c30, 2.1], sun: [0xc8d8ff, 0.9], floor: 0x7c7e8c, side: 0x9ac4cc, dark: true },
];
const YELL = {
  start: ['AND... ACTION!', 'ROLLING! GO GO GO!', 'THIS IS THE BIG ONE. ACTION!'],
  star: n => [`NEW STAR: ${n}`, `${n} TAKES THE LEAD ROLE`, `GIVE ME MORE ${n}!`, `${n} IS THE STAR NOW`],
  warn: n => [`${n}, YOU'RE OUT OF FRAME!`, `WHERE IS ${n}?`, `GET IN THE SHOT ${n}!`],
  cut: n => [`CUT ${n}!`, `${n} IS OFF THE MOVIE`, `${n}: THANK YOU, NEXT`, `SOMEONE GET ${n} A STUNT DOUBLE`],
  fall: n => [`${n} FELL OFF A BUILDING. IN THE SCRIPT? NO.`, `${n} MISSED THE JUMP. KEEP ROLLING!`],
  trip: (a, b) => [`${a} SLID INTO ${b}. BEAUTIFUL.`, `${a} TRIPPED ${b}! KEEP IT!`],
  back: n => [`${n} IS BACK AS THE STUNT DOUBLE`, `REWRITE! ${n} IS BACK IN THE MOVIE`, `${n} LIVES! KEEP ROLLING!`],
  crate: (a, b) => [`STUNT CREW ${a} GOT ${b}`, `${a}'S CRATE TOOK OUT ${b}`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'chasecam', title: 'CHASE CAM', color: '#FF3D5A', phoneBg: '#14060A', music: 'strungout', musicVol: 0.42,
  tagline: 'The camera only follows the star. Fall out of the shot and you are cut.',
  tags: ['Over the shoulder', 'Last one in the shot', '3 scenes'],
  story: 'You are the stunt runners in the big chase of a very expensive action movie. There is one camera, on the back of a motorbike, and the director only films the star: whoever is out in front. Everyone else has to stay in the shot. Over the rooftops, through the market, down into the subway. Fall out of frame and you are cut from the movie.',
  how: ['You run by yourself. Stick LEFT and RIGHT to steer, push it UP to sprint (watch the bar), pull it DOWN to ease off.', 'JUMP clears crates and the gaps between roofs. SLIDE gets under signs and pipes, and sliding into someone trips them.', 'The camera rides behind whoever is in front. Drop behind it, run wide out of the frame, or take the other side of a wall and you have a second and a half to get back in. The bike never slows down, so even the star can be cut.', 'Cut? You join the stunt crew: drop crates in front of the star. Last one in the shot, or first to the end, is the star of the scene.'],
  phone: 'Stick: steer. Up to sprint.\nJUMP and SLIDE.\nCut? DROP A CRATE in front of the star.',
  drinks: 'Every cut is a sip (falling off a roof is two). The biggest star hands out 3.',
  wins: 'Star of a scene 3 points, still in the shot at the end 1, a crate that trips someone 1. Most points wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const SCENES = Math.max(1, Math.min(3, ctx.opt('ccscenes', n === 1 ? 1 : 3))), LEN = Math.max(80, ctx.opt('cclen', 380)), CAP = Math.max(10, ctx.opt('cct', 95)), FORCE = ctx.opt('ccset', -1);
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), pick = a => a[Math.floor(rnd() * a.length)];
    const scene = new THREE.Scene(); scene.background = new THREE.Color(SETS[0].bg); scene.fog = new THREE.Fog(SETS[0].bg, 26, 74);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.9, 120);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.3); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };
    if (!ctx.test) for (const [nm, f] of [['cc-clap', 'kenney-impact/impactPlank_medium_002.ogg'], ['cc-thud', 'kenney-impact/impactSoft_heavy_001.ogg'], ['cc-bonk', 'kenney-impact/impactMetal_light_001.ogg'], ['cc-crate', 'kenney-impact/impactWood_heavy_001.ogg'], ['cc-win', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    const snd = (nm, v, alt = 'thud') => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the sky: one for each place, all made at the start (the subway has none). The horizon is the fog's own colour, so the far end melts into it -----
    const dome = (stops, glow) => { const d = skyDome(keep, stops, { r: 100, glow }); d.material.toneMapped = false; d.visible = false; scene.add(d); return d; };
    const skies = { roofs: dome([[-1, 0x3b2c4c], [0.0, 0x3b2c4c], [0.05, 0x7a3f58], [0.14, 0xc8604a], [0.24, 0x8a4668], [0.42, 0x3a2c5c], [1, 0x14122c]], { dir: [1, 0.35], color: 0xff9a4a, spread: 5 }), market: dome([[-1, 0x9cc6e6], [0.02, 0x9cc6e6], [0.16, 0xcfe6f2], [0.5, 0x5fa6dc], [1, 0x2f78bc]]) };
    const stars = starField(keep, 120, { r: 96, minY: 0.32 }); skies.roofs.add(stars);

    // ----- shapes, materials -----
    const B1 = keep(new THREE.BoxGeometry(1, 1, 1)), C1 = keep(new THREE.CylinderGeometry(1, 1, 1, 10)), S1 = keep(new THREE.SphereGeometry(1, 8, 6)), F1 = keep(new THREE.SphereGeometry(1, 6, 4)); // F1: the fruit on the stalls, a thousand of them
    const floorM = keep(new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.95 })), sideM = keep(new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.95 })), deepM = keep(new THREE.MeshStandardMaterial({ color: 0x1a1622, roughness: 1 })), roofM = keep(new THREE.MeshBasicMaterial({ color: 0x2b303c }));
    const glowM = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    // what the ground and the walls are made of: a painted tile for each place, light enough that the material's colour shows through (4 units of road a tile)
    const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); draw(g, w, h, rng(7)); const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const grey = v => `rgb(${v},${v},${v})`;
    const FLOORS = {
      roofs: paint(512, 256, (g, w, h, q) => { for (let k = 0; k < 500; k++) { g.fillStyle = grey(200 + q() * 55 | 0); g.fillRect(q() * w, q() * h, 3, 3); } g.fillStyle = grey(222); g.fillRect(60, 40, 120, 90); g.fillRect(330, 130, 90, 80); g.fillStyle = grey(150); for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 4); for (let x = 0; x <= w; x += 128) g.fillRect(x, 0, 3, h); }),
      market: paint(512, 256, (g, w, h, q) => { g.fillStyle = grey(168); g.fillRect(0, 0, w, h); for (let y = 0, k = 0; y < h; y += 32, k++) for (let x = -32; x < w; x += 42.667) { g.fillStyle = grey(214 + q() * 41 | 0); g.beginPath(); g.roundRect(x + (k % 2) * 21.33 + 2, y + 2, 38, 28, 9); g.fill(); } }),
      tunnel: paint(512, 256, (g, w, h, q) => { g.fillStyle = grey(150); g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { g.fillStyle = grey(((x + y) / 32 % 2 ? 214 : 242) + q() * 13 | 0); g.fillRect(x + 1, y + 1, 30, 30); } }),
    };
    const WALLS = {
      roofs: paint(256, 128, (g, w, h, q) => { g.fillStyle = grey(200); for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h); for (let x = 10; x < w; x += 24) for (let y = 12; y < h; y += 42) { g.fillStyle = q() < 0.35 ? '#ffe2a0' : '#4a4658'; g.fillRect(x, y, 13, 22); } }), // (u runs down the face of the building)
      market: paint(8, 8, () => { }),
      tunnel: paint(256, 256, (g, w, h, q) => { g.fillStyle = grey(140); g.fillRect(0, 0, w, h); for (let x = 0, k = 0; x < w; x += 16, k++) for (let y = -16; y < h; y += 32) { g.fillStyle = k === 9 || k === 10 ? '#e0584e' : grey(222 + q() * 33 | 0); g.fillRect(x + 1, y + (k % 2) * 16 + 1, 14, 30); } }),
    };
    floorM.map = FLOORS.roofs; sideM.map = WALLS.roofs;
    const ringM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));

    // ----- the course: one long curve, sampled every half unit -----
    let S = [], track = null, feats = [], carts = [], END = 0, SET = SETS[0];
    const at = d => { const f = Math.max(0, Math.min(S.length - 1.001, d / SEG)), i = Math.floor(f), k = f - i, a = S[i], b = S[i + 1]; const tx = a.tx + (b.tx - a.tx) * k, tz = a.tz + (b.tz - a.tz) * k, l = Math.hypot(tx, tz) || 1; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l }; };
    const ii = d => d / SEG;
    const add = (grp, obj, i, lat, y = 0, ry = 0) => { const s = S[Math.max(0, Math.min(S.length - 1, Math.round(i)))]; obj.position.set(s.x + s.nx * lat, y, s.z + s.nz * lat); obj.rotation.set(0, -Math.atan2(s.tz, s.tx) + ry, 0); grp.add(obj); return obj; };
    const bx = (grp, l, h, w, col, i, lat, y, ry = 0) => add(grp, P(B1, col, null, { s: [l, h, w] }), i, lat, y, ry); // l along the road, w across it
    const cy = (grp, r, h, col, i, lat, y) => add(grp, P(C1, col, null, { s: [r, h, r] }), i, lat, y);
    const sp = (grp, r, col, i, lat, y) => add(grp, P(S1, col, null, { s: [r, r, r] }), i, lat, y);
    // a band from (lat a, height ya) to (lat b, height yb) between road samples i0 and i1: floors, walls and ceilings
    const band = (a, ya, b, yb, i0 = 0, i1 = S.length - 1) => {
      const pos = [], uvs = [], idx = []; i0 = Math.max(0, Math.round(i0)); i1 = Math.min(S.length - 1, Math.round(i1));
      for (let i = i0, k = 0; i <= i1; i++, k++) { const s = S[i]; pos.push(s.x + s.nx * a, ya, s.z + s.nz * a, s.x + s.nx * b, yb, s.z + s.nz * b); uvs.push(0, i * SEG / 4, 1, i * SEG / 4); if (k) { const j = k * 2; idx.push(j - 2, j, j - 1, j - 1, j, j + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.receiveShadow = shadow; track.add(o); return o; };

    function buildTrack() {
      if (track) { scene.remove(track); track.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
      track = new THREE.Group(); scene.add(track);
      scene.background.setHex(SET.bg); scene.fog.color.setHex(SET.bg); scene.fog.near = SET.fog[0]; scene.fog.far = SET.fog[1];
      hemi.color.setHex(SET.hemi[0]); hemi.groundColor.setHex(SET.hemi[1]); hemi.intensity = SET.hemi[2]; sun.color.setHex(SET.sun[0]); sun.intensity = SET.sun[1];
      for (const k in skies) skies[k].visible = k === SET.id;
      floorM.color.setHex(SET.floor); sideM.color.setHex(SET.side); floorM.map = FLOORS[SET.id]; sideM.map = WALLS[SET.id];
      // a wandering line that always heads roughly +x, so it never crosses itself (gentler than a car race: it's on foot)
      const pts = [new THREE.Vector3(-10, 0, 0), new THREE.Vector3(0, 0, 0)]; let x = 0, z = 0, h = 0, dir = rnd() < 0.5 ? 1 : -1, len = 10;
      while (len < LEN + 40) { const st = 20 + rnd() * 14; x += Math.cos(h) * st; z += Math.sin(h) * st; len += st; pts.push(new THREE.Vector3(x, 0, z)); h = Math.max(-0.8, Math.min(0.8, h + dir * (0.15 + rnd() * 0.3))); if (rnd() < 0.7) dir = -dir; }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = Math.floor(curve.getLength() / SEG), spc = curve.getSpacedPoints(N);
      S = spc.map((p, i) => { const a = spc[Math.max(0, i - 1)], b = spc[Math.min(N, i + 1)]; let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return { x: p.x + 10, z: p.z, tx, tz, nx: -tz, nz: tx }; });
      END = (S.length - 14) * SEG;

      // ----- what is in the way: a beat every 8 to 12 units -----
      feats = []; carts = [];
      const lane = () => (rnd() * 2 - 1) * (HW - 1.2), clear = [];
      const busy = (d0, d1) => clear.some(([a, b]) => d1 > a && d0 < b);
      // forks: a wall down the middle; the star's side is the shot
      for (let d = 60 + rnd() * 20; d < END - 40; d += 70 + rnd() * 30) { const l = 13 + rnd() * 6; feats.push({ k: 'split', d: d + l / 2, l, lat: 0, w: SET.id === 'tunnel' ? 0.45 : 0.35, side: 0 }); clear.push([d - 8, d + l + 4]); }
      if (SET.id === 'roofs') for (let d = 34 + rnd() * 8; d < END - 20; d += 30 + rnd() * 16) { if (busy(d - 5, d + 5)) { d -= 18; continue; } feats.push({ k: 'gap', d, l: 2.6, lat: 0, w: HW + 1 }); clear.push([d - 7, d + 6]); }
      if (SET.id === 'market') for (let d = 40 + rnd() * 10; d < END - 20; d += 38 + rnd() * 20) { if (busy(d - 4, d + 4)) continue; const c = { k: 'cart', d, l: 1.5, w: 0.75, lat: 0, ph: rnd() * PI * 2, sp: 0.55 + rnd() * 0.35 }; feats.push(c); carts.push(c); clear.push([d - 5, d + 5]); }
      for (let d = 22; d < END - 12; d += 8 + rnd() * 4.5) {
        if (busy(d - 2, d + 2)) continue;
        const r = rnd(), a = lane();
        if (r < 0.3) { const w = 1 + rnd() * 1.2; feats.push({ k: 'hurdle', d, l: 0.45, lat: a, w }); if (rnd() < 0.4) feats.push({ k: 'hurdle', d, l: 0.45, lat: a > 0 ? a - w - 1.9 : a + w + 1.9, w: 0.9 }); }
        else if (r < 0.5) { const full = rnd() < 0.35; feats.push({ k: 'bar', d, l: 0.3, lat: full ? 0 : a, w: full ? HW : 1.4 + rnd() }); }
        else if (r < 0.72) { feats.push({ k: 'block', d, l: 1 + rnd() * 0.6, lat: a, w: 0.6 + rnd() * 0.45 }); if (rnd() < 0.3) feats.push({ k: 'block', d: d + 0.4, l: 1.1, lat: a > 0 ? a - 3.1 : a + 3.1, w: 0.6 }); }
        else if (r < 0.86) { const line = rnd() < 0.5; for (let j = 0; j < 3; j++) feats.push({ k: 'can', d: d + (line ? j * 1.5 : 0), l: 0.5, lat: line ? a : -2.4 + j * 2.4, w: 0.4 }); }
        else feats.push({ k: 'hurdle', d, l: 0.45, lat: 0, w: HW - 1.4 }); // a wide one: everyone jumps
      }
      feats.sort((a, b) => a.d - b.d);

      // ----- the floor (in pieces on the roofs: the gaps are holes) -----
      const gaps = feats.filter(f => f.k === 'gap'); let from = 0;
      for (const g of [...gaps, { d: END + 30, l: 0 }]) { const i0 = ii(from), i1 = ii(g.d - g.l / 2); mesh(band(HW + 0.6, 0.02, -HW - 0.6, 0.02, i0, i1), floorM); from = g.d + g.l / 2; }
      const props = new THREE.Group(), side = new THREE.Group(), glow = new THREE.Group();
      // start line and finish banner
      for (let j = -8; j < 8; j++) bx(props, 0.5, 0.03, (2 * HW) / 16, j % 2 ? 0xf4f4f4 : 0x1a1a1a, ii(4), (j + 0.5) * (2 * HW) / 16, 0.04);
      { const k = ii(END); for (let j = -8; j < 8; j++) bx(props, 0.5, 0.03, (2 * HW) / 16, j % 2 ? 0xff3d5a : 0xf4f4f4, k, (j + 0.5) * (2 * HW) / 16, 0.04); for (const sd of [1, -1]) bx(props, 0.3, 4, 0.3, 0x2a2a2a, k, sd * (HW + 0.4), 2); bx(glow, 0.3, 0.8, 2 * HW + 1, 0xff3d5a, k, 0, 4.1); }
      dress(props, side, glow, gaps);
      // ----- the things in the way -----
      // painted on the road before each: yellow arrows are a JUMP, blue bars a SLIDE
      const arrows = (d, lat, w) => { const m = Math.max(1, Math.round(w / 1.5)), g = w * 2 / m; for (let j = 0; j < m; j++) for (const b of [0, 0.7]) for (const s of [-1, 1]) bx(glow, 0.2, 0.02, 0.62, YELLOW, ii(d - b), lat - w + g * (j + 0.5) + s * 0.24, 0.04, s * -0.7); };
      const bars = (d, lat, w) => { for (const b of [0, 0.5, 1]) bx(glow, 0.2, 0.02, Math.min(w * 2, 2 * HW - 0.4) * (1 - b * 0.18), BLUE, ii(d - b), lat, 0.04); };
      for (const f of feats) {
        const i = ii(f.d);
        if (f.k === 'hurdle') arrows(f.d - 1.7, f.lat, f.w); else if (f.k === 'gap') arrows(f.d - f.l / 2 - 0.9, 0, HW - 0.6); else if (f.k === 'bar') bars(f.d - 1.5, f.lat, f.w);
        if (f.k === 'split') {
          if (SET.id === 'roofs') { bx(props, f.l, 2.6, f.w * 2, 0x8a5a44, i, 0, 1.3); for (let x = -f.l / 2 + 1; x < f.l / 2; x += 2.2) { bx(glow, 0.6, 0.5, f.w * 2 + 0.04, rnd() < 0.4 ? 0xe8c070 : 0x28343c, i + ii(x), 0, 1.9); } bx(props, f.l + 0.2, 0.2, f.w * 2 + 0.2, 0x5a3a2c, i, 0, 2.7); for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) bx(props, 0.12, 1.1, 0.12, 0x4a3a2a, i + ii(x), z, 3.3); cy(props, 1.4, 2.2, 0x9a6a3a, i, 0, 4.9); add(props, Gp(P(new THREE.ConeGeometry(1.5, 0.8, 10), 0x6a4a2a)), i, 0, 6.4); }
          else if (SET.id === 'market') { bx(props, f.l, 1, f.w * 2 + 0.3, 0x8a6a4a, i, 0, 0.5); for (let x = -f.l / 2 + 0.8; x < f.l / 2; x += 1.6) { for (const sd of [-1, 1]) sp(props, 0.18, pick([0xff5a3a, 0xffd23a, 0x7bd34a, 0xff9a2a]), i + ii(x), sd * (f.w + 0.05), 1.1); } for (let x = -f.l / 2; x < f.l / 2; x += 1) bx(props, 1, 0.08, f.w * 2 + 1.1, x % 2 < 1 ? 0xff3d5a : 0xf4f4f4, i + ii(x + 0.5), 0, 2.4, 0); for (const x of [-f.l / 2, f.l / 2]) bx(props, 0.1, 2.4, 0.1, 0x4a3a2a, i + ii(x), 0, 1.2); }
          else { for (let x = -f.l / 2 + 0.5; x < f.l / 2; x += 2.5) bx(props, 0.9, 4.2, 0.9, 0x9aa0a8, i + ii(x), 0, 2.1); bx(props, f.l, 0.9, f.w * 2, 0xcfc8b0, i, 0, 0.45); bx(props, f.l, 0.06, f.w * 2 + 0.05, 0xffd23a, i, 0, 0.92); }
        } else if (f.k === 'gap') {
          for (const s of [-1, 1]) bx(side, 0.3, 24, 2 * HW + 1.2, 0x4a4250, i + s * ii(f.l / 2 + 0.15), 0, -12);
          for (const s of [-1, 1]) bx(props, 0.25, 0.12, 2 * HW + 1.2, 0xffd23a, i + s * ii(f.l / 2 - 0.1), 0, 0.05);
        } else if (f.k === 'hurdle') {
          const c = SET.id === 'roofs' ? 0x9fd0e0 : SET.id === 'market' ? 0xc89a5a : 0x9aa0a8;
          if (SET.id === 'tunnel') { for (let x = -f.w; x <= f.w + 0.01; x += Math.max(0.4, f.w / 2)) bx(props, 0.15, 0.9, 0.15, 0x6a6e74, i, f.lat + x, 0.45); bx(props, 0.12, 0.08, f.w * 2, 0xc8ccd2, i, f.lat, 0.42); }
          else if (SET.id === 'market') { for (let x = -f.w + 0.3; x < f.w; x += 0.6) bx(props, 0.5, 0.42, 0.55, c, i, f.lat + x, 0.21, (rnd() - 0.5) * 0.3); for (let x = -f.w + 0.3; x < f.w; x += 0.6) sp(props, 0.14, pick([0xff5a3a, 0xffd23a, 0x7bd34a, 0xff9a2a]), i, f.lat + x, 0.5); }
          else { bx(props, f.l, 0.38, f.w * 2, 0x8a9098, i, f.lat, 0.19); bx(props, f.l * 0.8, 0.05, f.w * 2 - 0.1, c, i, f.lat, 0.4); for (let x = -f.w + 0.2; x < f.w; x += 0.6) bx(props, f.l + 0.02, 0.2, 0.24, YELLOW, i, f.lat + x, 0.2); }
        } else if (f.k === 'bar') {
          const c = SET.id === 'roofs' ? 0xf4f4f4 : SET.id === 'market' ? 0xd04a3a : 0x6a7a5a;
          for (const s of [-1, 1]) bx(props, 0.1, 1.3, 0.1, 0x3a3a3a, i, f.lat + s * f.w, 0.65);
          if (SET.id === 'roofs') { bx(props, 0.04, 0.04, f.w * 2, 0xdddddd, i, f.lat, 1.15); for (let x = -f.w + 0.3; x < f.w; x += 0.55) bx(props, 0.04, 0.5, 0.38, pick([0xff5a7a, 0x5ab0ff, 0xffe14f, 0xf4f4f4]), i, f.lat + x, 0.92); }
          else if (SET.id === 'market') { bx(props, 0.1, 0.5, f.w * 2, c, i, f.lat, 1.2); bx(glow, 0.11, 0.2, f.w * 1.2, 0xffe14f, i, f.lat, 1.2); }
          else { add(props, Gp(P(C1, c, null, { s: [0.18, f.w * 2, 0.18], r: [PI / 2, 0, 0] })), i, f.lat, 1.15); bx(props, 0.05, 0.05, f.w * 2, 0xffd23a, i, f.lat, 1.33); }
        } else if (f.k === 'block') {
          if (SET.id === 'roofs') { bx(props, f.l, 1.3, f.w * 2, 0xb8bcc0, i, f.lat, 0.65); cy(props, f.w * 0.6, 0.06, 0x3a3e42, i, f.lat, 1.33); }
          else if (SET.id === 'market') { bx(props, f.l, 1, f.w * 2, 0x8a5a3a, i, f.lat, 0.6); for (const x of [-f.l / 2 + 0.2, f.l / 2 - 0.2]) for (const s of [-1, 1]) add(props, Gp(P(C1, 0x2a2a2a, null, { s: [0.2, 0.08, 0.2], r: [PI / 2, 0, 0] })), i + ii(x), f.lat + s * f.w, 0.2); for (let k = 0; k < 4; k++) sp(props, 0.2, pick([0xff5a3a, 0xffd23a, 0x7bd34a]), i + ii((rnd() - 0.5) * f.l * 0.7), f.lat + (rnd() - 0.5) * f.w, 1.2); }
          else { bx(props, f.l, 1.6, f.w * 2, 0x3a5a8a, i, f.lat, 0.8); bx(glow, f.l * 0.7, 0.5, f.w * 2 + 0.02, 0xbfe0ff, i, f.lat, 1.1); }
        } else if (f.k === 'cart') {
          const g = Gp(P(B1, 0x2f7dc9, [0, 0.55, 0], { s: [1.4, 0.6, 1.4] }), P(B1, 0xf4f4f4, [0, 1.55, 0], { s: [1.6, 0.08, 1.6] }), P(C1, 0x3a3a3a, [0, 1.15, 0], { s: [0.05, 0.8, 0.05] }), P(C1, 0x1a1a1a, [0.5, 0.18, 0.72], { s: [0.18, 0.08, 0.18], r: [PI / 2, 0, 0] }), P(C1, 0x1a1a1a, [-0.5, 0.18, 0.72], { s: [0.18, 0.08, 0.18], r: [PI / 2, 0, 0] }), P(C1, 0x1a1a1a, [0.5, 0.18, -0.72], { s: [0.18, 0.08, 0.18], r: [PI / 2, 0, 0] }), P(C1, 0x1a1a1a, [-0.5, 0.18, -0.72], { s: [0.18, 0.08, 0.18], r: [PI / 2, 0, 0] }), P(B1, 0xff3d5a, [0, 0.9, 0.71], { s: [1.2, 0.3, 0.02] }));
          bake(g, [], { shadows: true }); f.m = g; track.add(g);
        }
      }
      bake(side, [], { shadows: false }); side.children.forEach(m => { m.receiveShadow = true; }); track.add(side);
      bake(props, [], { shadows: true }); props.children.forEach(m => { m.receiveShadow = true; }); track.add(props);
      if (glow.children.length) { bake(glow, [], { shadows: false }); glow.children.forEach(m => { m.material = glowM; }); track.add(glow); }
      // energy drinks: instanced
      let ci = 0; for (const f of feats) if (f.k === 'can') { if (ci < CANS) { f.ci = ci++; f.on = true; } else f.k = 'none'; }
      for (let j = 0; j < CANS; j++) canI.setMatrixAt(j, HIDE); canI.instanceMatrix.needsUpdate = true;
      for (const c of crates) { c.on = false; c.m.visible = false; }
    }

    // ----- each scene gets dressed its own way -----
    function dress(props, side, glow, gaps) {
      const inGap = d => gaps.some(g => Math.abs(g.d - d) < g.l / 2 + 0.6);
      if (SET.id === 'roofs') {
        mesh(band(HW + 60, -24, -HW - 60, -24), deepM, false); // the street, far below
        for (const sd of [1, -1]) {
          // a low wall along the roof edge, and the building's face dropping away below it
          let from = 0; for (const g of [...gaps, { d: END + 30, l: 0 }]) { const i0 = ii(from), i1 = ii(g.d - g.l / 2); mesh(sd > 0 ? band(HW + 0.6, -24, HW + 0.6, 0.02, i0, i1) : band(-HW - 0.6, 0.02, -HW - 0.6, -24, i0, i1), sideM, false); from = g.d + g.l / 2; }
          for (let d = 2; d < END + 25; d += 2.5) if (!inGap(d)) bx(side, 2.5, 0.55, 0.3, 0x8a8590, ii(d), sd * (HW + 0.45), 0.27);
          // the skyline
          for (let d = -6; d < END + 40; d += 5 + rnd() * 4) {
            const off = HW + 7 + rnd() * 16, hgt = -6 + rnd() * 22, w = 4 + rnd() * 5, col = pick([0x4a4258, 0x5a4a5e, 0x3e3a50, 0x6a5a62]);
            bx(side, 4 + rnd() * 3, hgt + 24, w, col, ii(d), sd * off, (hgt - 24) / 2);
            for (let y = hgt - 1; y > hgt - 14 && y > -4; y -= 1.5) for (const q of [-1.1, 0, 1.1]) if (rnd() < 0.42) bx(glow, 0.62, 0.8, 0.05, pick([0xffd27a, 0xffe9b0, 0xffb860, 0xbfe0ff]), ii(d + q), sd * (off - w / 2 - 0.03), y); if (hgt > 9) { bx(side, 0.12, 3, 0.12, 0x2a2434, ii(d), sd * off, hgt + 1.5); bx(glow, 0.3, 0.3, 0.3, 0xff3a3a, ii(d), sd * off, hgt + 3); }
          }
          for (let d = 10; d < END; d += 14 + rnd() * 10) if (!inGap(d)) { const r = rnd(); if (r < 0.4) { cy(side, 0.9, 1.6, 0x7a5a3a, ii(d), sd * (HW + 2), 1.6); cy(side, 0.1, 0.8, 0x3a3a3a, ii(d), sd * (HW + 2), 0.4); } else if (r < 0.7) bx(side, 1.2, 1.6, 1.2, 0x9aa0a6, ii(d), sd * (HW + 1.8), 0.8); }
        }
      } else if (SET.id === 'market') {
        mesh(band(HW + 50, -0.02, -HW - 50, -0.02), sideM);
        for (const sd of [1, -1]) {
          for (let d = -4; d < END + 30; d += 4.2) {
            const awn = pick([0xff3d5a, 0x3aa8ff, 0x57d26b, 0xffd23a, 0xb07cff]);
            bx(side, 3.6, 0.9, 1.4, 0x8a6a4a, ii(d), sd * (HW + 1.6), 0.45);
            for (let k = 0; k < 5; k++) add(side, P(F1, pick([0xff5a3a, 0xffd23a, 0x7bd34a, 0xff9a2a, 0xb04ad0]), null, { s: [0.2, 0.2, 0.2] }), ii(d - 1.4 + k * 0.7), sd * (HW + 1.6 + (rnd() - 0.5) * 0.6), 1.05);
            for (let k = 0; k < 4; k++) bx(side, 0.9, 0.08, 2.2, k % 2 ? awn : 0xf4f4f4, ii(d - 1.35 + k * 0.9), sd * (HW + 1.5), 2.3, 0);
            for (const x of [-1.7, 1.7]) bx(side, 0.08, 2.3, 0.08, 0x4a3a2a, ii(d + x), sd * (HW + 0.5), 1.15);
            // houses behind the stalls
            const h = 4 + rnd() * 4; bx(side, 4.1, h, 3, pick([0xe8d8b8, 0xd8b890, 0xc8a888, 0xf0e0c8, 0xb8c8d0]), ii(d), sd * (HW + 4.5), h / 2);
            for (let y = 3; y < h - 0.6; y += 1.5) for (const x of [-1, 1]) bx(side, 0.7, 0.9, 0.05, 0x3a4a5a, ii(d + x), sd * (HW + 2.98), y);
            bx(side, 4.3, 0.3, 3.3, 0xa05a3a, ii(d), sd * (HW + 4.5), h + 0.1);
          }
        }
      } else {
        // the subway: tiled walls, a low ceiling with strip lights, the yellow line, the tracks beyond the far wall
        mesh(band(HW + 0.6, 4.2, HW + 0.6, 0), sideM); mesh(band(-HW - 0.6, 0, -HW - 0.6, 4.2), sideM); // (seen from inside) mesh(band(-HW - 0.6, 4.2, HW + 0.6, 4.2), roofM, false);
        for (const sd of [1, -1]) {
          for (let d = 0; d < END + 25; d += 3) bx(side, 3, 0.25, 0.05, 0xf4f4f4, ii(d), sd * (HW + 0.57), 1.2);
          for (let d = 0; d < END + 25; d += 8) { bx(side, 0.4, 2.6, 0.06, pick([0xff3d5a, 0xffd23a, 0x3aa8ff, 0x57d26b]), ii(d + 4), sd * (HW + 0.56), 2.1); bx(side, 1.8, 1.1, 0.05, 0xe8e0c8, ii(d + 1.5), sd * (HW + 0.55), 2.2); bx(side, 1.6, 0.9, 0.06, pick([0xff6a2b, 0x3a6aa8, 0x2a2a2a, 0xb07cff]), ii(d + 1.5), sd * (HW + 0.54), 2.2); }
          for (let d = 0; d < END + 25; d += 2) bx(props, 0.3, 0.02, 0.25, 0xffd23a, ii(d), sd * (HW - 0.2), 0.03);
        }
        for (let d = 0; d < END + 25; d += 5) { bx(glow, 2, 0.06, 0.16, 0xeaf4ff, ii(d), -1.8, 4.17); bx(glow, 2, 0.06, 0.16, 0xeaf4ff, ii(d), 1.8, 4.17); }
      }
    }

    // ----- energy drinks, and crates the stunt crew drop -----
    const geoOf = g => { bake(g, [], { shadows: false }); const m = g.children.find(c => c.isMesh); return keep(m.geometry); };
    const canGeo = geoOf(Gp(P(C1, 0x2a2a2a, [0, 0.3, 0], { s: [0.14, 0.42, 0.14] }), P(C1, 0x9dff5a, [0, 0.33, 0], { s: [0.145, 0.18, 0.145] }), P(C1, 0xc8c8c8, [0, 0.53, 0], { s: [0.12, 0.03, 0.12] })));
    const CANS = 40, canI = new THREE.InstancedMesh(canGeo, SKIN, CANS), HIDE = new THREE.Matrix4().makeScale(0, 0, 0); canI.frustumCulled = false; canI.castShadow = true; scene.add(canI);
    const crateGeo = geoOf(Gp(P(B1, 0xb08a4a, [0, 0.3, 0], { s: [0.6, 0.6, 1.1] }), P(B1, 0x7a5a2a, [0, 0.3, 0], { s: [0.62, 0.1, 1.12] }), P(B1, 0x7a5a2a, [0, 0.3, 0], { s: [0.62, 0.62, 0.1] })));
    const crates = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(crateGeo, SKIN); m.castShadow = true; m.visible = false; scene.add(m); return { k: 'hurdle', on: false, m, d: 0, lat: 0, y: 0, by: null }; });
    const tmp = new THREE.Object3D();
    // dust, splinters and sparks: little cubes, one draw call for all of them
    const BITS = 110, bitI = new THREE.InstancedMesh(B1, keep(new THREE.MeshLambertMaterial({ color: 0xffffff })), BITS), bits = Array.from({ length: BITS }, () => ({ t: 0 })), tint = new THREE.Color(); let bitN = 0, bitLive = true;
    bitI.frustumCulled = false; for (let j = 0; j < BITS; j++) { bitI.setMatrixAt(j, HIDE); bitI.setColorAt(j, tint.set(0xffffff)); } scene.add(bitI);
    const puff = (d, lat, y, color, count, pow = 2, size = 0.12) => { const p = at(d); for (let j = 0; j < count; j++) { const b = bits[bitN], a = Math.random() * PI * 2, v = pow * (0.4 + Math.random() * 0.6); Object.assign(b, { t: 0.35 + Math.random() * 0.35, x: p.x + p.nx * lat, y: y + 0.05, z: p.z + p.nz * lat, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: pow * (0.4 + Math.random() * 0.8), s: size * (0.6 + Math.random() * 0.8) }); bitI.setColorAt(bitN, tint.set(color)); bitN = (bitN + 1) % BITS; } bitI.instanceColor.needsUpdate = true; bitLive = true; };
    // the wires the stunt crew hang on
    const wireI = new THREE.InstancedMesh(B1, keep(new THREE.MeshBasicMaterial({ color: 0x15151a })), Math.max(1, n)); wireI.frustumCulled = false; for (let j = 0; j < n; j++) wireI.setMatrixAt(j, HIDE); scene.add(wireI);

    // ----- the runners -----
    const ringG = keep(new THREE.RingGeometry(0.42, 0.56, 24).rotateX(-PI / 2));
    const C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(0.9);
      const tag = ctx.nameTag(seat.name, ctx.color(seat)); tag.position.y = ch.height + 0.35; ch.root.add(tag);
      const ring = new THREE.Mesh(ringG, ringM.clone()); own.push(ring.material); ring.material.color.set(ctx.color(seat)); ring.position.y = 0.04; ring.visible = false; scene.add(ring, ch.root);
      return { seat, ch, tag, ring, i, d: 0, lat: 0, v: 0, y: 0, vy: 0, down: 0, slide: 0, slideCD: 0, stam: 1, boost: 0, offT: 0, out: false, fall: false, hideT: 0, cuts: 0, falls: 0, pts: 0, stars: 0, crateT: 0, safeT: 0, trips: 0, crateHits: 0, botT: 0, botLat: 0, fumble: null, warned: 0, jb: 0, sb: 0, gapT: 0, aim: 0, sway: 0, back: false, yaw: 0, why: '', msg: '' };
    });

    // ----- the HUD: letterbox, REC, the slate, the cast, out-of-frame warnings -----
    hud.innerHTML = `<div class="lb top"></div><div class="lb bot"></div><div class="rec"><i></i>REC <span class="tc">00:00:00</span></div><div class="slate"></div><div class="star"></div><div class="reel"><i></i>${C.map(c => `<b style="--pc:${ctx.color(c.seat)}"></b>`).join('')}</div>
      <div class="cast">${C.map(c => `<span style="--pc:${ctx.color(c.seat)}"><b>${c.seat.name}</b><i><u></u></i><s><a></a></s><em></em></span>`).join('')}</div>
      <div class="offs">${C.map(c => `<div class="off" style="--pc:${ctx.color(c.seat)}"><b>${c.seat.name}</b><i><u></u></i></div>`).join('')}</div><div class="say"></div><div class="cutstamp"></div>`;
    const el = { tc: hud.querySelector('.tc'), slate: hud.querySelector('.slate'), star: hud.querySelector('.star'), say: hud.querySelector('.say'), stamp: hud.querySelector('.cutstamp'), cast: [...hud.querySelectorAll('.cast span')], offs: [...hud.querySelectorAll('.offs .off')], reel: hud.querySelector('.reel i'), dots: [...hud.querySelectorAll('.reel b')] };
    el.life = el.cast.map(e => e.querySelector('u')); el.wind = el.cast.map(e => e.querySelector('a')); el.offBar = el.offs.map(e => e.querySelector('u'));
    // the page is only touched when something on it changed
    const seen = new Map(), put = (e, key, v, set) => { let m = seen.get(e); if (!m) seen.set(e, m = {}); if (m[key] !== v) { m[key] = v; set(e, v); } };
    const wide = (e, v) => put(e, 'sx', Math.round(Math.max(0, Math.min(1, v)) * 100) / 100, (e, v) => { e.style.transform = `scaleX(${v})`; }), flag = (e, c, v) => put(e, c, !!v, (e, v) => e.classList.toggle(c, v));
    let sayT = 0; const say = (t, hold = 2.2) => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = hold; };
    let stampT = 0; const stamp = t => { el.stamp.textContent = t; el.stamp.classList.remove('on'); void el.stamp.offsetWidth; el.stamp.classList.add('on'); stampT = 1.4; };
    const cast = () => el.cast.forEach((e, i) => { const c = C[i]; e.classList.toggle('out', c.out); e.querySelector('em').textContent = c.pts ? c.pts + ' pt' + (c.pts === 1 ? '' : 's') : ''; });

    let T = 0, phase = 'intro', pt = 0, sc = 0, rt = 0, lead = null, camD = -BACK, camLat = 0, pace = 0, star = null, craneD = 0, close = 0, kick = 0, fov0 = 62;
    const look = new THREE.Vector3(), camP = new THREE.Vector3(), V = new THREE.Vector3(), Q = new THREE.Vector3();
    const G = {
      scene, camera, done: false, results: [], headline: '', C, crates, at, LOG,
      get feats() { return feats; }, get phase() { return phase; }, get sc() { return sc; }, get set() { return SET.id; }, get lead() { return lead; }, get camD() { return camD; }, get camLat() { return camLat; }, get END() { return END; }, get rt() { return rt; },
    };
    const runScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Steer · push up to sprint', buttons: [{ label: 'JUMP', sub: 'crates and gaps' }, { label: 'SLIDE', sub: 'under signs, into people' }] });
    const crewScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Swing over the road', buttons: [{ label: 'DROP A CRATE', sub: c.back ? 'trip someone: 1 point' : 'trip someone and you are back in' }] });
    const tell = (c, msg) => { if (c.msg !== msg) { c.msg = msg; ctx.status(c.seat, { msg }); } };

    function startScene() {
      sc++; SET = SETS[FORCE >= 0 ? FORCE % 3 : (sc - 1) % 3]; phase = 'intro'; pt = ctx.test ? 1 : 3.4; rt = 0; lead = null; star = null; close = 0; kick = 0;
      buildTrack(); hud.classList.toggle('dark', !!SET.dark); hud.classList.remove('wrap');
      C.forEach((c, i) => {
        const row = Math.floor(i / 4), col = i % 4, inRow = Math.min(4, n - row * 4);
        Object.assign(c, { d: 8 - row * 1.3, lat: (col - (inRow - 1) / 2) * 1.6, v: 0, y: 0, vy: 0, down: 0, slide: 0, slideCD: 0, stam: 1, boost: 0, offT: 0, out: false, fall: false, hideT: 0, crateT: 0, safeT: 0, fumble: null, warned: 0, jb: 0, sb: 0, gapT: 0, aim: 0, sway: 0, back: false, yaw: 0, why: '', msg: '' });
        c.ch.root.visible = true; c.ch.st.move = 'stand'; c.ch.st.spin = 0; c.ring.visible = true; runScreen(c); tell(c, `SCENE ${sc}: ${SET.name}`);
      });
      camD = 8 - BACK; craneD = 8 + CRANE; camLat = 0.8; pace = 0;
      el.slate.innerHTML = `SCENE <b>${sc}</b>/${SCENES} · ${SET.name}`; el.star.textContent = ''; cast();
      ctx.banner(`SCENE ${sc}`, `${SET.name.toLowerCase()}: ${SET.tip}`, ctx.test ? 0.8 : 3);
      say(n === 1 ? 'ONE RUNNER. ONE CAMERA. DO NOT LET THE BIKE PASS YOU.' : 'QUIET ON SET...', 3);
    }
    function cut(c, why) {
      if (c.out || G.safe) return;
      LOG.push(`${T.toFixed(1)} cut ${c.seat.name} ${why} d${c.d.toFixed(1)} cam${camD.toFixed(1)}`);
      c.out = true; c.cuts++; c.offT = OFF; c.hideT = why === 'fall' ? 1.6 : 0.9; c.ring.visible = false; c.slide = 0; c.boost = 0; c.crateT = T + 2; c.ch.st.move = why === 'fall' ? 'panic' : 'sulk';
      if (why === 'fall') { c.falls++; c.fall = true; c.vy = -1; }
      snd('cc-clap', 0.9, 'buzz'); ctx.vibrate(c.seat, 400); stamp('CUT!'); say(pickOf(why === 'fall' ? YELL.fall(c.seat.name) : YELL.cut(c.seat.name)), 2.6);
      crewScreen(c); tell(c, why === 'fall' ? 'FELL OFF THE ROOF' : 'CUT FROM THE MOVIE'); cast();
    }
    // a crate of theirs tripped someone: they drop off the wire beside the star, once a scene
    function comeback(c) {
      if (!c.out || c.back || !lead || phase !== 'run') return;
      const d = Math.min(END - 2, lead.d - 1.4), f = feats.find(f => f.k === 'split' && Math.abs(d + 3 - f.d) < f.l / 2 + 5), sd = f ? Math.sign(f.side || lead.lat) || 1 : lead.lat > 0 ? -1 : 1;
      Object.assign(c, { out: false, back: true, fall: false, d, lat: sd * 1.8, y: 2.6, vy: 0, v: lead.v, down: 0, slide: 0, offT: 0, hideT: 0, gapT: 0, stam: 1, safeT: T + 1.6, jb: 0, sb: 0 });
      c.ch.root.visible = true; c.ch.st.spin = 0; c.ring.visible = true; LOG.push(`${T.toFixed(1)} back ${c.seat.name}`);
      runScreen(c); tell(c, 'YOU ARE BACK IN'); ctx.vibrate(c.seat, 200); say(pickOf(YELL.back(c.seat.name)), 2.2); snd('cc-win', 0.5, 'ding'); cast();
    }
    function endScene(winner, why) {
      phase = 'over'; pt = ctx.test ? 1.4 : 3.6; hud.classList.add('wrap'); star = winner; stampT = sayT = 0;
      for (const c of C) { if (c.out) { c.ch.root.visible = c.ring.visible = false; } else c.pts += 1; }
      if (winner) { winner.pts += 2; winner.stars++; ctx.banner(`${winner.seat.name} IS THE STAR`, why === 'finish' ? 'first to the end of the scene' : why === 'clock' ? 'in front when the film ran out' : 'last one in the shot', pt); snd('cc-win', 0.8, 'ding'); }
      else ctx.banner('THAT\'S A WRAP', 'nobody made the cut', pt);
      cast();
      for (const c of C) ctx.screen(c.seat, { kind: 'wait', title: c === winner ? 'You are the star' : c.out ? 'Cut' : 'You made the cut', body: winner ? `${winner.seat.name} is the star of scene ${sc}.` : 'Nobody made the cut.' });
    }
    function finish() {
      const best = Math.max(...C.map(c => c.pts)), top = C.filter(c => c.pts === best && best > 0);
      G.results = C.map(c => ({ id: c.seat.uid, take: c.cuts + c.falls, give: top.includes(c) ? 3 : 0, win: top.includes(c), note: top.includes(c) ? `${c.pts} points, star of ${c.stars} scene${c.stars === 1 ? '' : 's'}` : c.falls ? `Fell off ${c.falls === 1 ? 'a roof' : c.falls + ' roofs'}` : c.cuts ? `Cut ${c.cuts}×` : 'Never cut' }));
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} ${top.length > 1 ? 'steal' : 'steals'} the movie` : 'The movie went straight to video';
      G.done = true;
    }
    // a crate never lands where nobody could get past it: not on a roof's edge, not inside a fork's wall
    function dropCrate(by) {
      if (!lead) return false; const k = crates.find(k => !k.on); if (!k) return false;
      let d = craneD, lat = by.aim;
      for (const f of feats) { if (f.k === 'gap' && d > f.d - f.l / 2 - 5.5 && d < f.d + f.l / 2 + 2.6) d = f.d + f.l / 2 + 2.6; else if (f.k === 'split' && Math.abs(d - f.d) < f.l / 2 + 0.6 && Math.abs(lat) < f.w + 0.7) lat = (Math.sign(lat) || 1) * (f.w + 0.7); }
      if (d > END - 1) return false;
      Object.assign(k, { on: true, d, lat, y: SET.dark ? 2.6 : 4.6, by }); k.m.visible = true;
      ctx.tone({ type: 'square', f0: 700, f1: 300, dur: 0.15, vol: 0.05 }); return true;
    }
    // a jump also ends a slide, and one off a roof's edge always has the run to make it across (right after a trip it did not)
    const jump = c => { if (c.y > 0.02 || c.down > 0) return false; if (feats.some(f => f.k === 'gap' && f.d > c.d && f.d - c.d < 3.2)) c.v = Math.max(c.v, RUN * 0.92); c.slide = 0; c.gapT = 0; c.vy = JUMPV; c.y = 0.03; c.ch.st.squash = 0.3; return true; };
    const knock = (c, secs, txt) => { if (c.down > 0 || c.out || T < c.safeT) return false; puff(c.d, c.lat, 0.2, 0xe8dcc8, 7, 2.2); c.safeT = T + secs + 0.8; LOG.push(`${T.toFixed(1)} knock ${c.seat.name} ${txt || 'trip'}`); c.down = secs; c.slide = 0; c.v = Math.min(c.v, 3); ctx.vibrate(c.seat, 180); snd('cc-thud', 0.6); if (txt && !c.seat.bot) say(txt, 1.4); return true; };
    const solidK = { block: 1, split: 1, cart: 1 };
    const cartLat = f => Math.sin(T * f.sp + f.ph) * (HW + 1.2);

    // bots: keep to the star's side of a fork, steer round blocks, pick up drinks, jump and slide (a tenth of the time, too late)
    function bot(c, dt) {
      let want = c.botLat, jmp = false, sld = false, up = 0;
      c.botT -= dt;
      let lookF = null, lookD = 1e9;
      for (const f of feats) { const a = f.d - f.l / 2 - c.d; if (a < -0.2 || a > 4.5) continue; if (f.k === 'gap' || ((f.k === 'hurdle' || f.k === 'bar') && Math.abs(f.lat - c.lat) < f.w + R + 0.2)) { if (a < lookD) { lookD = a; lookF = f; } } }
      for (const k of crates) if (k.on && k.y < 0.5) { const a = k.d - c.d; if (a > 0 && a < 4 && Math.abs(k.lat - c.lat) < 0.8 && a < lookD) { lookD = a; lookF = k; } }
      if (lookF && c.fumble !== lookF) { c.fumble = lookF; c.fumbled = Math.random() < 0.1; }
      if (lookF && !c.fumbled) { if (lookF.k === 'bar') sld = lookD < 1.4; else if (lookF.k === 'gap') jmp = lookD < 0.9; else jmp = lookD < 2.0; }
      if (c.botT <= 0) {
        c.botT = 0.2 + Math.random() * 0.15; want = c.botLat;
        let blocked = false;
        for (const f of feats) { const a = f.d - f.l / 2 - c.d; if (a < -f.l || a > 9) continue; if (solidK[f.k]) { const fl = f.k === 'cart' ? cartLat(f) : f.lat; if (f.k === 'split') { const ls = f.side || Math.sign((lead || c).lat) || 1; want = ls * (HW - 1.8); blocked = true; break; } if (Math.abs(fl - want) < f.w + R + 0.5) { want = fl > 0 ? fl - f.w - 1.1 : fl + f.w + 1.1; if (Math.abs(want) > HW - 0.5) want = fl > 0 ? fl - f.w - 1.1 : fl + f.w + 1.1; blocked = true; break; } } }
        if (!blocked) { const can = feats.find(f => f.k === 'can' && f.on && f.d - c.d > 1 && f.d - c.d < 10); if (can) want = can.lat; else if (lead && lead !== c) want = lead.lat + (c.i % 2 ? 1 : -1) * 0.9; else want = c.botLat * 0.9; }
        c.botLat = Math.max(-HW + 0.6, Math.min(HW - 0.6, want));
      }
      if (c.offT > 0.4 && lead) c.botLat = lead.lat * 0.8;
      const behind = lead && lead !== c ? lead.d - c.d : 0;
      up = (behind > 1.5 && c.stam > 0.25) || (c === lead && c.stam > 0.8 && Math.random() < 0.3) ? 1 : 0;
      const dx = c.botLat - c.lat;
      return { x: Math.max(-1, Math.min(1, dx * 1.6)), y: up, jump: jmp, slide: sld };
    }

    function step(c, dt, k) {
      if (c.out) return;
      const d0 = c.d, lat0 = c.lat;
      c.slideCD -= dt; c.boost -= dt; c.jb = k.jump ? PRESS : c.jb - dt; c.sb = k.slide ? PRESS * 1.4 : c.sb - dt; // (a tap a moment early counts as soon as it can)
      if (c.down > 0) { c.down -= dt; c.v += (2.2 - c.v) * Math.min(1, dt * 6); c.ch.st.move = 'sit'; }
      else {
        let top = RUN;
        if (c.boost > 0) top = BOOST; else if (k.y > 0.45 && c.stam > 0.02) { top = SPRINT; c.stam = Math.max(0, c.stam - dt * 0.42); } else if (k.y < -0.45) top = SLOW;
        if (!(k.y > 0.45) || c.boost > 0) c.stam = Math.min(1, c.stam + dt * 0.2);
        // drafting: tuck in right behind someone
        if (C.some(o => o !== c && !o.out && o.d - c.d > 0.5 && o.d - c.d < 3 && Math.abs(o.lat - c.lat) < 0.9)) top += DRAFT;
        if (lead && lead !== c) top += Math.max(0, Math.min(CHASE, (lead.d - c.d - 2.5) * 0.45)); // the back of the shot runs for its life
        if (c.slide > 0) { c.slide -= dt; top = Math.max(c.v - dt * 2, RUN * 0.8); if (c.slide <= 0) c.slideCD = 0.35; }
        c.v = c.v < top ? Math.min(top, c.v + dt * 5.5) : Math.max(top, c.v - dt * 4);
        c.lat += k.x * LATV * dt * (c.y > 0.02 ? 0.7 : 1);
        if (c.jb > 0 && jump(c)) { c.jb = 0; ctx.tone({ type: 'square', f0: 300, f1: 600, dur: 0.1, vol: 0.04 }); }
        if (c.sb > 0 && c.slide <= 0 && c.slideCD <= 0 && c.y <= 0.02) { c.slide = SLIDE_T; c.sb = 0; c.v = Math.max(c.v, RUN + 0.5); ctx.tone({ type: 'sawtooth', f0: 200, f1: 90, dur: 0.18, vol: 0.04 }); }
        c.ch.st.move = c.slide > 0 ? 'duck' : c.y > 0.02 ? 'air' : c.v > 0.5 ? 'run' : 'stand'; c.ch.st.rate = 8 + c.v * 1.1;
      }
      c.d += c.v * dt;
      if (c.y > 0 || c.vy > 0) { c.vy -= GRAV * dt; c.y += c.vy * dt; if (c.y <= 0) { if (c.vy < -4) puff(c.d, c.lat, 0, 0xd8ccb8, 3, 1.2, 0.09); c.y = 0; c.vy = 0; } }
      if ((c.slide > 0 || c.boost > 0) && Math.random() < dt * 22) puff(c.d - 0.3, c.lat, 0, c.boost > 0 ? 0x9dff5a : 0xd8ccb8, 1, 1, 0.1);
      c.lat = Math.max(-HW + R, Math.min(HW - R, c.lat));
      // what is in the way
      let over = false;
      for (const f of feats) {
        if (f.d - 14 > c.d) break; // (they lie in order along the road; the longest is a fork, 19)
        if (f.d + f.l / 2 + 1 < Math.min(c.d, d0) || f.d - f.l / 2 - 1 > c.d) continue;
        const fl = f.k === 'cart' ? cartLat(f) : f.lat, inLat = Math.abs(c.lat - fl) < f.w + R, crossed = d0 < f.d && c.d >= f.d;
        if (solidK[f.k] && inLat && c.d > f.d - f.l / 2 - R && d0 < f.d + f.l / 2 + R) {
          if (f.k === 'cart') { knock(c, DOWN, 'RUN OVER BY A CART'); c.lat = fl + Math.sign(c.lat - fl || 1) * (f.w + R + 0.05); continue; }
          if (d0 <= f.d - f.l / 2 - R + 0.05) { c.d = f.d - f.l / 2 - R; if (c.v > 4) { c.v = 2.5; snd('cc-bonk', 0.5); c.ch.st.squash = 0.6; } else c.v = Math.min(c.v, 2.5); if (f.k === 'block' && Math.abs(k.x) < 0.3) c.lat += (Math.sign(c.lat - fl) || (fl > 0 ? -1 : 1)) * 2 * dt; } // (and slides off round the nearer corner)
          else c.lat = fl + Math.sign(c.lat - fl || (lat0 - fl) || 1) * (f.w + R + 0.01);
        } else if (f.k === 'hurdle' && crossed && inLat && c.y < 0.42) knock(c, DOWN, 'TRIPPED OVER THE PROPS');
        else if (f.k === 'bar' && crossed && inLat && c.slide <= 0) { knock(c, DOWN * 1.2, 'FACE, MEET SIGN'); snd('cc-bonk', 0.6); }
        else if (f.k === 'gap' && c.y <= 0 && Math.abs(c.d - f.d) < f.l / 2 - 0.15) {
          if (c.down > 0) { c.d = c.d < f.d ? f.d - f.l / 2 - 0.1 : f.d + f.l / 2; c.v = Math.min(c.v, 1); } // someone on their backside stops at the edge
          else if (T < c.safeT && c.back) { c.vy = JUMPV; c.y = 0.03; }
          else { over = true; if ((c.gapT += dt) > EDGE) { c.d = Math.max(c.d, f.d - f.l / 2 + 0.3); cut(c, 'fall'); return; } }
        }
        else if (f.k === 'can' && f.on && Math.abs(c.d - f.d) < 0.6 && Math.abs(c.lat - f.lat) < 0.65 && c.y < 1) { f.on = false; c.boost = 2.4; c.stam = 1; ctx.tone({ type: 'sine', f0: 600, f1: 1200, dur: 0.12, vol: 0.05 }); }
      }
      if (!over) c.gapT = 0;
      for (const kk of crates) if (kk.on && kk.y < 0.6 && d0 < kk.d && c.d >= kk.d && Math.abs(c.lat - kk.lat) < 0.55 + R && c.y < 0.5) { const hit = knock(c, DOWN, 'CRATE!'); kk.on = false; kk.m.visible = false; puff(kk.d, kk.lat, 0.3, 0xb08a4a, 12, 3, 0.18); snd('cc-crate', 0.7); if (hit && kk.by && kk.by !== c) { kk.by.pts++; kk.by.crateHits++; say(pickOf(YELL.crate(kk.by.seat.name, c.seat.name)), 1.8); cast(); comeback(kk.by); } }
      // a slide into someone trips them
      if (c.slide > 0) { const o = C.find(o => o !== c && !o.out && o.down <= 0 && o.slide <= 0 && T >= o.safeT && o.d - c.d > -0.2 && o.d - c.d < 0.9 && Math.abs(o.lat - c.lat) < 0.7 && o.y < 0.4); if (o) { knock(o, DOWN); c.slide = 0; c.slideCD = 0.6; c.trips++; say(pickOf(YELL.trip(c.seat.name, o.seat.name)), 1.6); } }
    }

    // the scene is over: everyone runs on a few steps and stops, and whoever was in the air comes down
    function coast(c, dt) {
      c.v *= Math.max(0, 1 - dt * (c === star ? 1.8 : 3)); if (phase === 'over' && star && c !== star && Math.abs(c.lat - star.lat) < 1.3 && c.y <= 0) c.lat = Math.max(-HW + R, Math.min(HW - R, c.lat + (Math.sign(c.lat - star.lat) || 1) * (Math.abs(star.lat) > HW - 1.6 && c.lat * star.lat > 0 && Math.abs(c.lat) > Math.abs(star.lat) ? -1 : 1) * 1.6 * dt)); /* (out of the star's close-up) */ c.down = c.slide = 0; const g = feats.find(f => f.k === 'gap' && Math.abs(c.d - f.d) < f.l / 2 + 0.3);
      if (g) { c.v = Math.max(c.v, 5); if (c.y <= 0) { c.y = 0.03; c.vy = JUMPV; } }
      else if (feats.some(f => solidK[f.k] && f.d > c.d && f.d - f.l / 2 - R - 0.3 < c.d && Math.abs(c.lat - (f.now ?? f.lat)) < f.w + R)) c.v = 0;
      c.d += c.v * dt; if (c.y > 0) { c.vy -= GRAV * dt; c.y = Math.max(0, c.y + c.vy * dt); }
      c.ch.st.move = c.y > 0.02 ? 'air' : c.v > 1.2 ? 'run' : phase === 'over' && c === star ? 'cheer' : 'stand'; c.ch.st.rate = 8 + c.v * 1.1;
    }

    // ----- the camera bike -----
    const behindWall = (c, f) => Math.abs(c.d - f.d) < f.l / 2 && Math.sign(c.lat) !== f.side && Math.abs(c.lat) > f.w;
    function frameCheck(dt) {
      camera.updateMatrixWorld(); const inv = camera.matrixWorldInverse;
      const live = C.filter(c => !c.out);
      for (const c of live) {
        const p = at(c.d); V.set(p.x + p.nx * c.lat, 0.9 + c.y, p.z + p.nz * c.lat);
        const vz = Q.copy(V).applyMatrix4(inv).z; V.project(camera);
        const back = vz > -1 || V.y < -1.12, far = Math.abs(V.x) > 1.0; let off = back || far; c.why = back ? 'SPRINT!' : 'TOO WIDE';
        // the other side of a fork from the camera
        if (!off) for (const f of feats) if (f.k === 'split' && f.side && camD > f.d - f.l / 2 - 3 && behindWall(c, f)) { off = true; c.why = 'BEHIND THE WALL'; break; }
        c.offV = V.x; c.offBehind = vz > -1;
        if (off && rt < GRACE) off = false; // (the shot settles first)
        if (off) { if (c.offT > 0.2) tell(c, 'OUT OF THE SHOT: ' + c.why); c.offT += dt; if (c.offT > 0.35 && T > c.warned) { c.warned = T + 4; if (!c.seat.bot) ctx.vibrate(c.seat, 90); if (Math.random() < 0.5) say(pickOf(YELL.warn(c.seat.name)), 1.5); } }
        else { c.offT = Math.max(0, c.offT - dt * 2); if (!c.offT) tell(c, c === lead ? 'YOU ARE THE STAR' : 'IN THE SHOT'); }
      }
      const due = live.filter(c => c.offT >= OFF);
      if (due.length) {
        if (n > 1 && due.length >= live.length) due.sort((a, b) => b.d - a.d).shift(); // the last one standing is never cut
        for (const c of due) cut(c, 'frame');
      }
    }

    const _tv = new THREE.Vector3(), _td = new THREE.Vector3();
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if ((stampT -= dt) <= 0) el.stamp.classList.remove('on');
      const run = phase === 'run';
      if (phase === 'intro') { if (pt <= 0) { phase = 'run'; ctx.banner('ACTION!', '', 0.9); say(pickOf(YELL.start)); snd('cc-clap', 0.9, 'ding'); } }
      else if (phase === 'over') { if (pt <= 0) { if (sc >= SCENES) finish(); else startScene(); } }
      if (run) rt += dt;
      // carts roll across the market
      for (const f of carts) if (f.m) { const p = at(f.d), l = f.now = cartLat(f); f.m.position.set(p.x + p.nx * l, 0, p.z + p.nz * l); f.m.rotation.y = -Math.atan2(p.tz, p.tx); }
      for (const c of C) {
        const k = ctx.ctl(c.seat);
        if (c.out) {
          if (c.hideT > 0) { c.hideT -= dt; if (c.fall) { c.vy -= GRAV * dt; c.y += c.vy * dt; } if (c.hideT <= 0) { c.ch.root.visible = false; if (run) { c.aim = c.aim || (c.i / Math.max(1, n - 1) - 0.5) * 5; c.ch.root.visible = c.ring.visible = true; c.ch.st.move = 'carry'; } } }
          else if (run && lead) {
            if (c.seat.bot) { if ((c.botT -= dt) <= 0) { c.botT = 0.6 + Math.random(); c.botLat = lead.lat + (Math.random() - 0.5) * 2.4; } }
            const sx = c.seat.bot ? Math.max(-1, Math.min(1, (c.botLat - c.aim) * 1.5)) : k.x;
            c.aim = Math.max(-HW + 0.8, Math.min(HW - 0.8, c.aim + sx * 5 * dt)); c.sway += (sx * 0.35 - c.sway) * Math.min(1, dt * 6);
            c.jb = !c.seat.bot && k.pressed(0) ? 0.4 : c.jb - dt;
            if (T > c.crateT) { tell(c, 'CRATE READY'); if ((c.seat.bot ? Math.random() < dt * 0.6 : c.jb > 0) && dropCrate(c)) { c.jb = 0; c.crateT = T + RELOAD; tell(c, 'NEXT CRATE COMING'); } }
          }
          continue;
        }
        if (!run) { coast(c, dt); continue; }
        const b = c.seat.bot ? bot(c, dt) : null;
        step(c, dt, b ? b : { x: k.x, y: k.y, jump: k.pressed(0), slide: k.pressed(1) });
      }
      // runners shoulder each other apart
      const live = C.filter(c => !c.out);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], dd = b.d - a.d, dl = b.lat - a.lat, d = Math.hypot(dd, dl); if (d < R * 2 && d > 0.001) { const p = (R * 2 - d) / 2; a.d -= dd / d * p; a.lat -= dl / d * p; b.d += dd / d * p; b.lat += dl / d * p; } }
      // crates fall from the sky and lie there until the bike passes
      for (const kk of crates) if (kk.on) { if (kk.y > 0) kk.y = Math.max(0, kk.y - dt * 14); if (kk.d < camD - 2 || phase !== 'run') { kk.on = false; kk.m.visible = false; continue; } const p = at(kk.d); kk.m.position.set(p.x + p.nx * kk.lat, kk.y, p.z + p.nz * kk.lat); kk.m.rotation.y = -Math.atan2(p.tz, p.tx) + kk.y * 0.4; }
      // the star: whoever is in front (a little stickiness, so the camera doesn't flicker)
      if (live.length) {
        // the first to a fork picks its side for the whole shot; whoever runs on the other side of the wall cannot be the star
        const fork = feats.find(f => f.k === 'split' && f.d + f.l / 2 > camD), seenBy = fork && fork.side ? live.filter(c => !behindWall(c, fork)) : live;
        const front = (seenBy.length ? seenBy : live).reduce((a, b) => b.d > a.d ? b : a);
        if (fork && !seenBy.length) fork.side = -fork.side;
        if (fork && !fork.side && front.d > fork.d - fork.l / 2 - 1.2) fork.side = Math.sign(front.lat) || 1; if (!lead || lead.out || front.d > lead.d + 0.4 || !seenBy.includes(lead)) { const was = lead; lead = front; if (was && was !== lead && run) say(pickOf(YELL.star(lead.seat.name)), 1.6); el.star.innerHTML = `<i>★</i> STAR: <b style="color:${ctx.color(lead.seat)}">${lead.seat.name}</b>`; } }
      // the bike: right behind the star, never slower than the pace
      if (run) pace = Math.min(7.2, 5.5 + rt * 0.022);
      if (lead && phase !== 'over') {
        const want = lead.d - BACK + Math.min(TIGHT, rt * 0.03); camD = run ? camD + Math.max(pace * dt, Math.min(BIKE * dt, lead.v * dt + (want - camD) * Math.min(1, dt * 3.2))) : camD + (want - camD) * Math.min(1, dt * 2); camD = Math.min(camD, END + 6);
        // beside a fork's wall the bike keeps to the star's side of it
        const f = feats.find(f => f.k === 'split' && f.side && camD < f.d + f.l / 2 + 0.5 && camD > f.d - f.l / 2 - BACK); let ll = lead.lat * 0.75 + 0.8; if (f) ll = f.side * Math.max(1.9, f.side * ll);
        camLat += (ll - camLat) * Math.min(1, dt * (f ? 5 : 2.6));
      }
      craneD += Math.max(-6 * dt, Math.min(14 * dt, Math.min(END + 3, (lead ? lead.d : 8) + CRANE) - craneD));
      close = phase === 'over' && star ? Math.min(1, close + dt / 1.1) : 0;
      kick += ((run && lead && lead.v > RUN + 1 ? 1 : 0) - kick) * Math.min(1, dt * 4); if (Math.abs(camera.fov - fov0 - kick * 6) > 0.05) { camera.fov = fov0 + kick * 6; camera.updateProjectionMatrix(); }
      { const p = at(camD), wob = run ? Math.sin(T * 9.3) * 0.03 + Math.sin(T * 5.1) * 0.02 : 0; camP.set(p.x + p.nx * camLat, CAMY + wob, p.z + p.nz * camLat);
        const ld = lead ? Math.max(camD + BACK, lead.d) + 7 : camD + 12, q = at(ld), ll = lead ? lead.lat * 0.5 : 0; look.set(q.x + q.nx * ll, 0.8, q.z + q.nz * ll);
        if (close > 0) { // the star's close-up: the bike swings round in front of them
          const e = close * close * (3 - 2 * close), a = at(star.d + 3.4), b = at(star.d), sl = star.lat, off = sl > 0 ? -1 : 1; camP.lerp(Q.set(a.x + a.nx * (sl + off), 1.5, a.z + a.nz * (sl + off)), e); camP.y += Math.sin(e * PI) * 1.6; look.lerp(Q.set(b.x + b.nx * sl, 1.35 + star.y * 0.5, b.z + b.nz * sl), e);
        }
        camera.position.copy(camP); camera.lookAt(look); const sky = skies[SET.id]; if (sky) sky.position.copy(camP); }
      { const gx = Math.round(camP.x * 4) / 4, gz = Math.round(camP.z * 4) / 4; sun.position.set(gx - 8, 20, gz - 6); sun.target.position.set(gx + 6, 0, gz); } // (in quarter steps, so the shadows' edges do not crawl)
      if (run) frameCheck(dt);
      // scene over?
      if (run) {
        const still = C.filter(c => !c.out);
        const home = still.filter(c => c.d >= END).sort((a, b) => b.d - a.d)[0];
        if (home) endScene(home, 'finish');
        else if (n > 1 && still.length <= 1) endScene(still[0] || null, 'last');
        else if (n === 1 && !still.length) endScene(null, 'cut');
        else if (rt >= CAP) endScene(lead && !lead.out ? lead : null, 'clock');
      }
      // draw everyone where they are
      camera.getWorldDirection(_td);
      for (const c of C) {
        if (!c.ch.root.visible) continue;
        const up = c.out && c.hideT <= 0, cd = up ? craneD : c.d, cl = up ? c.aim : c.lat, cy = up ? (SET.dark ? 2.2 : 4.2) + Math.sin(T * 2 + c.i) * 0.08 : c.y, p = at(cd); c.ch.root.position.set(p.x + p.nx * cl, cy, p.z + p.nz * cl);
        const lv = up || dt <= 0 ? 0 : (c.lat - (c.wasLat ?? c.lat)) / dt; c.wasLat = c.lat; c.yaw += (Math.max(-0.6, Math.min(0.6, lv * 0.11)) - c.yaw) * Math.min(1, dt * 10);
        c.ch.root.rotation.y = Math.atan2(p.tx, p.tz) - c.yaw + (up ? PI : phase === 'over' && c === star && c.v < 1.2 ? 0.25 : 0); c.ch.root.rotation.z = up ? c.sway : 0;
        c.ch.update(T, dt); if (c.slide > 0) c.ch.body.rotation.x -= 1.6;
        // a name is the same size near the lens and far away (scaled by how far off it is, which the shell's smallest-tag rule can measure)
        const far = Math.max(1, _tv.subVectors(c.ch.root.position, camP).dot(_td)); c.tag.scale.set(0.2 * far, 0.05 * far, 1);
        c.ring.position.set(c.ch.root.position.x, 0.05, c.ch.root.position.z); c.ring.scale.setScalar(up ? (T > c.crateT ? 1.7 + Math.sin(T * 9) * 0.15 : 0.8) : c === lead ? 1.25 + Math.sin(T * 6) * 0.1 : 1); // (for the crew: where the crate will land, big when one is ready)
        c.ring.visible = !(c.back && T < c.safeT) || Math.floor(T * 10) % 2 === 0;
      }
      for (const c of C) { const up = c.out && c.hideT <= 0 && c.ch.root.visible; if (up) { const p = c.ch.root.position, y0 = p.y + c.ch.height * 0.75, y1 = SET.dark ? 4.2 : 16; tmp.position.set(p.x, (y0 + y1) / 2, p.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(0.035, y1 - y0, 0.035); tmp.updateMatrix(); } if (up || c.wired) wireI.setMatrixAt(c.i, up ? tmp.matrix : HIDE); if (up || c.wired) wireI.instanceMatrix.needsUpdate = true; c.wired = up; }
      if (bitLive) { bitLive = false; for (let j = 0; j < BITS; j++) { const b = bits[j]; if (b.t <= 0) continue; b.t -= dt; bitLive = true; b.vy -= 9 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; if (b.y < 0.04) { b.y = 0.04; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; } if (b.t <= 0) { bitI.setMatrixAt(j, HIDE); continue; } tmp.position.set(b.x, b.y, b.z); tmp.rotation.set(b.t * 9, b.t * 7, 0); tmp.scale.setScalar(b.s * Math.min(1, b.t * 4)); tmp.updateMatrix(); bitI.setMatrixAt(j, tmp.matrix); } bitI.instanceMatrix.needsUpdate = true; }
      // energy drinks spin
      for (const f of feats) if (f.k === 'can') { if (f.on && Math.abs(f.d - camD) < 40) { const p = at(f.d); tmp.position.set(p.x + p.nx * f.lat, 0.15 + Math.sin(T * 3 + f.d) * 0.08, p.z + p.nz * f.lat); tmp.rotation.set(0, T * 2.5 + f.d, 0.3); tmp.scale.setScalar(1.3); tmp.updateMatrix(); canI.setMatrixAt(f.ci, tmp.matrix); } else canI.setMatrixAt(f.ci, HIDE); }
      canI.instanceMatrix.needsUpdate = true;
      // HUD: the timecode, everyone's frame bar, warnings at the screen edge
      const s = Math.floor(rt); put(el.tc, 't', s, (e, s) => { e.textContent = `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; });
      wide(el.reel, lead ? lead.d / END : 0);
      // two warnings never lie on top of each other: each keeps 14% of the screen to itself
      const warn = C.filter(c => run && !c.out && c.offT > 0.05); for (const c of warn) c.wx = c.offBehind ? 50 : Math.max(10, Math.min(90, (c.offV + 1) * 50));
      warn.sort((a, b) => a.wx - b.wx || a.i - b.i); for (let j = 1; j < warn.length; j++) warn[j].wx = Math.max(warn[j].wx, warn[j - 1].wx + 14);
      { const past = warn.length ? warn[warn.length - 1].wx - 91 : 0; if (past > 0) for (const c of warn) c.wx = Math.max(8, c.wx - past); }
      C.forEach((c, i) => {
        const e = el.offs[i], show = run && !c.out && c.offT > 0.05;
        flag(e, 'on', show);
        if (show) { put(e, 'x', Math.round(c.wx), (e, v) => { e.style.left = v + '%'; }); put(e, 'why', c.why, (e, v) => { e.dataset.why = v; }); wide(el.offBar[i], c.offT / OFF); }
        wide(el.life[i], c.out ? 0 : 1 - c.offT / OFF); wide(el.wind[i], c.out ? 0 : c.boost > 0 ? 1 : c.stam);
        flag(el.cast[i], 'warn', !c.out && c.offT > 0.05); flag(el.cast[i], 'lead', c === lead && !c.out);
        flag(el.dots[i], 'gone', c.out); put(el.dots[i], 'x', Math.round(Math.max(0, Math.min(1, c.d / END)) * 200) / 2, (e, v) => { e.style.left = v + '%'; });
      });
    };
    G.dispose = () => { for (const c of C) c.ch.dispose(); if (track) track.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); canI.dispose(); bitI.dispose(); wireI.dispose(); seen.clear(); for (const o of own) o.dispose && o.dispose(); };
    // a window narrower than a TV sees as much of the road from side to side as a TV does
    G.resize = (w, h) => { camera.aspect = w / h; fov0 = camera.aspect < 1.7 ? Math.min(84, Math.atan(Math.tan(31 * PI / 180) * 1.7 / camera.aspect) * 360 / PI) : 62; camera.fov = fov0 + kick * 6; camera.updateProjectionMatrix(); };
    // test hooks
    G.place = (i, d, lat) => { const c = C[i]; c.d = d; if (lat != null) c.lat = lat; c.v = RUN; c.down = 0; c.y = 0; c.vy = 0; };
    G.safe = false; // (nobody is cut while a test looks at something else)
    G.rewind = d => { C.forEach((c, i) => { if (!c.out) { G.place(i, d - i * 0.7, 0); c.offT = 0; } }); camD = d - BACK; lead = null; for (const f of feats) if (f.k === 'split') f.side = 0; };
    G.cut = i => cut(C[i], 'frame');
    G.drop = i => dropCrate(C[i]);
    G.comeback = i => comeback(C[i]);
    G.skip = () => { if (phase === 'run') endScene(lead, 'clock'); };
    startScene();
    return G;
  },
};
