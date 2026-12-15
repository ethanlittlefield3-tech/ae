// ---------- STRUNG OUT: swing across town on party string to make last call ----------
// Side view of a night city, like a comic panel that scrolls. Everyone races left to right over the rooftops.
// HOLD the button: a string shoots up to the best thing above and ahead (a cable over the street, a flagpole, a sign,
// a balloon bunch, a crane) and you swing. LET GO and you fly. Lean the stick the way you are going to pump the swing.
// Hit a wall? Push into it and you climb it. On a roof you run, and a press with nothing to grab is a hop.
// Fall in the street (or the harbour): a sip, and you are put back on a roof. Left behind by the camera: put back, no sip.
// Three legs (downtown, the docks, uptown), each ends at a bar. The first one in starts LAST CALL: 20 seconds for
// the rest. No physics engine: a few 2D sums (gravity, a rope that only pulls, boxes for buildings).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, GRAV = 30, HW = 0.45, BODY = 2.7, SC = 1.45, RUN = 9, AIR = 7, PUMP = 15, VMAX = 34, REACH = 19;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const LEGS = [
  { name: 'DOWNTOWN', bar: 'THE DRUNK TANK', hMin: 11, hMax: 27, gMin: 5, gMax: 11, wMin: 8, wMax: 18, len: 560, sky: ['#120a2e', '#3b1650', '#b8406a'], wall: [0x3a3550, 0x4a3a3a, 0x2e3a4a, 0x4b4458], water: false },
  { name: 'THE DOCKS', bar: 'THE RUSTY ANCHOR', hMin: 6, hMax: 13, gMin: 8, gMax: 15, wMin: 9, wMax: 20, len: 560, sky: ['#04121f', '#0c3346', '#2fa3a0'], wall: [0x4a3a2c, 0x5a2c2c, 0x2c4a52, 0x3a4a3a], water: true },
  { name: 'UPTOWN', bar: 'LAST CALL LOUNGE', hMin: 20, hMax: 40, gMin: 8, gMax: 14, wMin: 9, wMax: 17, len: 600, sky: ['#08081a', '#251a4e', '#8a4ab8'], wall: [0x2a2f45, 0x3c3c48, 0x24384a, 0x48405a], water: false },
];
const SAY = {
  start: ['LAST CALL IS AT 2', 'THE CABS ARE ALL GONE', 'WHO BROUGHT THE STRING', 'GO GO GO'],
  splat: n => [`${n} ATE PAVEMENT`, `${n} MET A TAXI`, `${n} IS A PANCAKE`, `${n} FORGOT TO HOLD ON`],
  splash: n => [`${n} WENT FOR A SWIM`, `${n} IS FISH FOOD`, `SPLASH. BYE ${n}`],
  left: n => [`${n} GOT LEFT BEHIND`, `KEEP UP ${n}`, `${n} STOPPED TO PEE`],
  bump: (a, b) => [`${a} CLOTHESLINED ${b}`, `${a} CUT ${b}'S STRING`, `${a} BODIED ${b}`],
  can: n => [`${n} GRABBED A COLD ONE`, `${n} FOUND A BEER`, `SHOTGUN, ${n}`],
  first: n => [`${n} MADE IT. LAST CALL!`, `${n} IS AT THE BAR. LAST CALL!`],
};

export default {
  id: 'strungout', title: 'STRUNG OUT', color: '#FF4FD8', phoneBg: '#12061A', music: 'strungout', musicVol: 0.42,
  tagline: 'Two cans of party string. One bar across town. Last call is at 2.',
  tags: ['Swing race', 'Everyone for themselves', '3 legs'],
  story: 'The party ran out of beer at 1:57 AM. The only bar still pouring is across town, the cabs are gone, and somebody bought industrial party string in bulk. Shoot it at anything up high, swing, let go, fly. The street is full of taxis. Do not touch the street.',
  how: ['HOLD the button: your string sticks to something above and ahead, and you swing. LET GO to fly.', 'Lean the stick the way you are going to swing harder. Grab the next thing before you drop.', 'Hit a wall? Push into it to climb. On a roof, run, and press with nothing above to hop.', 'Three legs, each ends at a bar. The first one in calls LAST CALL: 20 seconds for everyone else.'],
  phone: 'Button: HOLD to swing, let go to fly.\nStick: lean to pump the swing, push into walls to climb.',
  drinks: 'Every fall in the street is a sip, 3 at most (left behind by the camera is free, you just lose time). Last into the bar each leg drinks 1. Whoever has the most points hands out 3.',
  wins: 'Most points wins: 5 for first in, 3 for second, 2 for third, 1 for making it, 1 for each beer grabbed.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0);
    const NLEGS = clamp(Math.round(ctx.opt('sslegs', 3)), 1, 3), LEN_K = clamp(ctx.opt('sslen', 1), 0.1, 3), LIMIT = Math.max(15, ctx.opt('sstime', 100)), CALL = ctx.test ? 6 : 20;
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 400);
    scene.add(new THREE.HemisphereLight(0xb0a4ff, 0x302040, 1.9));
    const moon = new THREE.DirectionalLight(0xd8deff, 1.9); moon.position.set(-12, 30, 40); scene.add(moon, moon.target);
    if (!ctx.test) for (const [nm, f] of [['so-splat', 'kenney-impact/impactSoft_heavy_002.ogg'], ['so-thud', 'kenney-impact/impactGeneric_light_002.ogg'], ['so-win', 'kenney-jingles/jingles_SAX07.ogg'], ['so-can', 'kenney-impact/impactTin_medium_000.ogg']]) ctx.sound(nm, f);

    // ----- the window texture: one sheet of 8 x 8 windows, some lit; walls are tinted by vertex colour -----
    const winTex = (() => {
      const mk = lit => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = lit ? '#000' : '#8a8a96'; x.fillRect(0, 0, 256, 256); const r = rng(77);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = r(), on = v < 0.24, tv = v < 0.05; x.fillStyle = lit ? (on ? (tv ? '#5ad8ff' : '#ffcf6a') : '#000') : (on ? '#fff' : '#222431'); x.fillRect(i * 32 + 10, j * 32 + 8, 12, 16); if (!lit) { x.fillStyle = '#6d6d78'; x.fillRect(i * 32 + 8, j * 32 + 24, 16, 3); } }
        const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
      return { map: mk(false), glow: mk(true) };
    })();
    const wallM = keep(new THREE.MeshStandardMaterial({ map: winTex.map, emissiveMap: winTex.glow, emissive: 0xffffff, emissiveIntensity: 0.85, vertexColors: true, roughness: 0.9 }));
    const glowM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    const ropeM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));

    // ----- the sky: a gradient behind everything, a moon, stars -----
    const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256; const skyX = skyC.getContext('2d'); const skyT = keep(new THREE.CanvasTexture(skyC)); skyT.colorSpace = THREE.SRGBColorSpace; scene.background = skyT;
    const paintSky = c => { const g = skyX.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, c[0]); g.addColorStop(0.62, c[1]); g.addColorStop(1, c[2]); skyX.fillStyle = g; skyX.fillRect(0, 0, 4, 256); skyT.needsUpdate = true; };
    const moonS = new THREE.Mesh(keep(new THREE.CircleGeometry(7, 32)), keep(new THREE.MeshBasicMaterial({ color: 0xfff4d8, fog: false, toneMapped: false }))); scene.add(moonS);
    const stars = (() => { const r = rng(5), p = new Float32Array(600 * 3); for (let i = 0; i < 600; i++) { p[i * 3] = (r() - 0.5) * 600; p[i * 3 + 1] = 30 + r() * 120; p[i * 3 + 2] = -200; } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, fog: false, sizeAttenuation: true }))); })();
    scene.add(stars);

    // ----- the world of one leg: rebuilt at the start of each leg -----
    let W = null, W_extra = []; // { blds, anchors, cans, END, bar, meshes[] }
    const dropLeg = () => { for (const m of W.meshes) { scene.remove(m); m.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } W_extra.forEach(o => o.dispose()); W_extra = []; };
    const canG = keep(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10)), canM = keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, metalness: 0.6, roughness: 0.3, emissive: 0x553300 }));
    const cans = new THREE.InstancedMesh(canG, canM, 24); cans.count = 0; scene.add(cans);
    const taxiG = keep(new THREE.BoxGeometry(3.2, 1.1, 1.6)), taxis = new THREE.InstancedMesh(taxiG, keep(new THREE.MeshStandardMaterial({ color: 0xffc400, emissive: 0x332200, roughness: 0.5 })), 10); scene.add(taxis);
    const taxi = []; for (let i = 0; i < 10; i++) taxi.push({ x: i * 60, v: (i % 2 ? -1 : 1) * (9 + (i * 7) % 6), z: i % 2 ? 6 : 4 });
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();

    function buildLeg(k) {
      const D = LEGS[k], r = rng(seed * 7 + k * 101 + 3), LEN = Math.round(D.len * LEN_K);
      if (W) dropLeg();
      paintSky(D.sky); scene.fog = new THREE.Fog(new THREE.Color(D.sky[2]).lerp(new THREE.Color(D.sky[1]), 0.55), 38, 150);
      const blds = [], anchors = [], canAt = [], walls = [], props = new THREE.Group(), glow = new THREE.Group();
      const rr = (a, b) => a + r() * (b - a), tint = () => new THREE.Color(D.wall[Math.floor(r() * D.wall.length)]).multiplyScalar(0.8 + r() * 0.45);
      // a box of wall with windows: uv scaled so the windows stay the same size whatever the building
      const wallBox = (x0, x1, y0, y1, z0, z1, col, wo = 0) => {
        const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, U = 13, ou = r() * 8, ov = r() * 8;
        for (let f = 0; f < 6; f++) { const fw = f < 2 ? d : w, fh = f === 2 || f === 3 ? d : h; for (let i = 0; i < 4; i++) { const j = f * 4 + i; if (f === 2 || f === 3) uv.setXY(j, 0.01, 0.01); else uv.setXY(j, ou + uv.getX(j) * fw / U, ov + uv.getY(j) * fh / U + wo); } }
        g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        const cl = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < cl.length; i += 3) { const top = g.attributes.position.getY(i / 3) > y1 - 0.01 && g.attributes.normal.getY(i / 3) > 0.5, s = top ? 0.55 : 1; cl[i] = col.r * s; cl[i + 1] = col.g * s; cl[i + 2] = col.b * s; }
        g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); walls.push(g);
      };
      const anchor = (x, y, kind) => anchors.push({ x, y, kind });
      const addB = (x0, x1, top, kind = '') => { const b = { x0, x1, top, kind }; blds.push(b); wallBox(x0, x1, 0, top, -4, 1.6, tint().multiplyScalar(2));
        props.add(P(new THREE.BoxGeometry(x1 - x0 + 0.3, 0.35, 5.9), 0x1c1824, [(x0 + x1) / 2, top + 0.17, -1.2])); // the roof lip
        return b; };
      // start roof, then buildings and gaps to the bar
      let x = 8, prev = addB(-24, 8, 14, 'start');
      while (x < LEN) {
        const gap = rr(D.gMin, D.gMax), w = rr(D.wMin, D.wMax), x0 = x + gap, x1 = x0 + w;
        const top = clamp(prev.top + rr(-8, 8), D.hMin, D.hMax);
        const b = addB(x0, x1, top);
        // the gap: a cable across the street with a couple of grab points, sometimes a flagpole or a sign sticking out
        const ha = Math.min(prev.top, top) - rr(1.5, 4), a = prev.x1, g = x0 - a;
        if (ha > 5) { props.add(P(new THREE.BoxGeometry(g, 0.08, 0.08), 0x111118, [a + g / 2, ha + 0.6, 0])); const k2 = g > 9 ? 2 : 1; for (let i = 0; i < k2; i++) { const ax = a + g * (k2 === 1 ? 0.5 : 0.33 + i * 0.34); anchor(ax, ha, 'cable'); glow.add(P(new THREE.SphereGeometry(0.22, 8, 6), [0xff4fd8, 0x5ad8ff, 0xffd23a][i % 3], [ax, ha + 0.45, 0.1])); } }
        if (g > 6 && r() < 0.55) { const fy = prev.top - rr(2, 6), tip = a + 2.6; if (fy > 6) { props.add(P(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 6), 0xd8d8d8, [a + 1.3, fy, 0], { r: [0, 0, PI / 2 - 0.15] }), P(new THREE.BoxGeometry(1.4, 0.9, 0.05), [0xd83a3a, 0x3a7ad8, 0x3ad87a][Math.floor(r() * 3)], [a + 1.9, fy - 0.3, 0])); anchor(tip, fy + 0.2, 'flag'); } }
        if (g > 7 && r() < 0.45) { const sy = top - rr(3, 7); if (sy > 6) { glow.add(P(new THREE.BoxGeometry(0.6, 3.2, 0.5), [0xff4fd8, 0x5ad8ff, 0xffa23a, 0x7aff7a][Math.floor(r() * 4)], [x0 - 1.4, sy - 1.6, 0.8])); props.add(P(new THREE.BoxGeometry(1.4, 0.15, 0.15), 0x222228, [x0 - 0.7, sy, 0.8])); anchor(x0 - 1.7, sy, 'sign'); } }
        // the docks: a crane on every other warehouse, its arm out over the water
        if (D.water && r() < 0.5) { const cx = x0 + 1.5, cy = top + 16; props.add(P(new THREE.BoxGeometry(0.8, 16, 0.8), 0xe0a020, [cx, top + 8, -1]), P(new THREE.BoxGeometry(16, 0.7, 0.7), 0xe0a020, [cx - 4, cy, -1]), P(new THREE.BoxGeometry(1.6, 1.4, 1.4), 0x333333, [cx + 3.5, cy, -1])); for (const dx of [-10, -6, -2]) { anchor(cx + dx, cy - 0.5, 'crane'); props.add(P(new THREE.BoxGeometry(0.06, 2.5, 0.06), 0x222222, [cx + dx, cy - 1.6, -0.6])); } }
        // on the roof: balloon bunches tied to the roof, antennas, water towers, cans of beer
        if (w > 10 || r() < 0.5) { const bx = x0 + w * rr(0.3, 0.7), by = top + rr(7, 11), cols = [0xff4fd8, 0xffd23a, 0x5ad8ff, 0x7aff7a, 0xff6a2b];
          for (let i = 0; i < 4; i++) props.add(P(new THREE.SphereGeometry(0.55, 10, 8), cols[(i + Math.floor(r() * 5)) % 5], [bx + Math.cos(i * 1.7) * 0.6, by + 0.6 + Math.sin(i * 2.3) * 0.5, -0.2], { s: [1, 1.2, 1] }));
          props.add(P(new THREE.BoxGeometry(0.04, by - top, 0.04), 0xeeeeee, [bx, (by + top) / 2, -0.2])); anchor(bx, by, 'balloon'); }
        if (r() < 0.6) { const ax = x0 + w * rr(0.15, 0.85), h = rr(4, 7); props.add(P(new THREE.CylinderGeometry(0.06, 0.1, h, 6), 0x8a8a9a, [ax, top + h / 2, -2])); glow.add(P(new THREE.SphereGeometry(0.16, 6, 5), 0xff3030, [ax, top + h, -2])); }
        else if (r() < 0.5) { const tx = x0 + w * rr(0.2, 0.8); props.add(P(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 10), 0x6a4a32, [tx, top + 3.6, -2.4]), P(new THREE.ConeGeometry(1.45, 1, 10), 0x4a3424, [tx, top + 5.3, -2.4]), P(new THREE.BoxGeometry(2.2, 2.4, 0.1), 0x3a3a3a, [tx, top + 1.2, -2.4])); }
        if (r() < 0.55) canAt.push({ x: a + g / 2, y: Math.max(4.5, ha - rr(4, 7)) }); else if (r() < 0.5) canAt.push({ x: x0 + w / 2, y: top + 3.2 });
        prev = b; x = x1;
      }
      // the bar: a low wide building with a big sign; the finish is its left wall
      const gap = rr(D.gMin, D.gMax), END = x + gap, ha = Math.min(prev.top, 12) - 2;
      anchor(x + gap * 0.5, Math.max(6, ha), 'cable'); props.add(P(new THREE.BoxGeometry(gap, 0.08, 0.08), 0x111118, [x + gap / 2, Math.max(6, ha) + 0.6, 0]));
      const bar = addB(END, END + 26, 12, 'bar');
      props.add(P(new THREE.BoxGeometry(4, 3, 0.4), 0x2a1a10, [END + 6, 1.5, 1.7])); // the door
      for (let i = 0; i < 3; i++) { const ex = END + 30 + i * 18, et = rr(D.hMin, D.hMax); addB(ex, ex + 12, et); }
      // the far city: two rows of skyline behind, no rules, just windows
      for (const [z, k2, hm] of [[-30, 1, 1.3], [-56, 1.5, 1.7], [-95, 2.2, 2.2]]) for (let fx = -60; fx < END + 120; fx += rr(5, 11) * k2) { const w = rr(7, 13) * k2, h = rr(D.hMin, D.hMax) * hm + rr(0, 14); wallBox(fx, fx + w, 0, h, z - 6 * k2, z, tint().multiplyScalar(0.5), 0.37); }
      // the street (or the harbour), a kerb, lamp posts
      props.add(P(new THREE.BoxGeometry(END + 260, 0.2, 14), D.water ? 0x0a2a3a : 0x1a1a20, [END / 2 + 40, -0.1, 4]));
      if (!D.water) { props.add(P(new THREE.BoxGeometry(END + 260, 0.25, 1.4), 0x4a4a52, [END / 2 + 40, 0.12, 2.3])); for (let lx = -20; lx < END + 120; lx += 22) { props.add(P(new THREE.CylinderGeometry(0.08, 0.1, 5, 6), 0x2a2a30, [lx, 2.5, 2.6])); glow.add(P(new THREE.SphereGeometry(0.28, 8, 6), 0xffe9a8, [lx, 5.1, 2.6])); } for (let lx = -40; lx < END + 120; lx += 6) props.add(P(new THREE.BoxGeometry(2.4, 0.03, 0.25), 0xd8c24a, [lx, 0.02, 4.8])); }
      else for (let lx = -40; lx < END + 120; lx += 9) glow.add(P(new THREE.BoxGeometry(2 + (lx % 3), 0.04, 0.08), 0x2fa3a0, [lx, 0.03, 3 + (lx % 5) * 0.6]));
      const wallsMesh = new THREE.Mesh(mergeGeometries(walls, false), wallM); walls.forEach(g => g.dispose());
      bake(props, [], { shadows: false }); bake(glow, [], { shadows: false }); const gm = glow.children[0]; if (gm) gm.material = glowM;
      // the bar's sign
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 160; const sx = sc.getContext('2d');
      sx.font = '900 64px Oxanium, system-ui, sans-serif'; sx.textAlign = 'center'; sx.shadowColor = '#ff4fd8'; sx.shadowBlur = 22; sx.fillStyle = '#ffd6f6'; sx.fillText(D.bar, 256, 78, 490); sx.font = '800 34px Oxanium, system-ui, sans-serif'; sx.shadowColor = '#5ad8ff'; sx.fillStyle = '#d8f6ff'; sx.fillText('OPEN TIL 2', 256, 130);
      const signT = new THREE.CanvasTexture(sc); signT.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), new THREE.MeshBasicMaterial({ map: signT, transparent: true, toneMapped: false, depthWrite: false })); sign.position.set(END + 9, 12 + 3.4, 0.5);
      const meshes = [wallsMesh, props, glow, sign]; scene.add(...meshes);
      W_extra = [signT, sign.material];
      blds.sort((a, b) => a.x0 - b.x0); anchors.sort((a, b) => a.x - b.x);
      W = { k, D, blds, anchors, cans: canAt.map(c => ({ ...c, got: null })), END, bar, meshes, LEN };
      cans.count = Math.min(24, W.cans.length);
      moonS.position.set(0, 70, -160);
    }

    // ----- the world's rules -----
    const bldAt = x => { const B = W.blds; for (let i = 0; i < B.length; i++) { if (B[i].x0 > x) return null; if (x <= B[i].x1) return B[i]; } return null; };
    const blocked = (x0, y0, x1, y1) => { for (let k = 1; k < 8; k++) { const t = k / 8, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, b = bldAt(x); if (b && y < b.top - 0.15) return true; } return false; };
    // the best thing to stick to: above you, ahead of you, about 45 degrees up, not through a wall
    function aim(c) {
      const A = W.anchors, hx = c.x, hy = c.y + 2.2; let best = null, bs = 1e9;
      let lo = 0, hi = A.length; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m].x < hx - 6) lo = m + 1; else hi = m; }
      for (let i = lo; i < A.length && A[i].x < hx + REACH; i++) {
        const a = A[i], dx = a.x - hx, dy = a.y - hy, d = Math.hypot(dx, dy); if (dy < 2 || d > REACH || d < 3) continue;
        const ang = Math.atan2(dy, dx) * 180 / PI, s = Math.abs(ang - 55) + Math.abs(d - 11) * 1.6 + (dx < 0 ? 40 : 0);
        if (s < bs && !blocked(hx, hy, a.x, a.y)) { bs = s; best = a; }
      }
      return best;
    }

    // ----- the racers -----
    const ringG = keep(new THREE.RingGeometry(0.42, 0.62, 20)), rings = new THREE.InstancedMesh(ringG, keep(new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false })), 7); scene.add(rings);
    const ropeG = keep(new THREE.BufferGeometry()), ropeP = new Float32Array(7 * 4 * 3), ropeC = new Float32Array(7 * 4 * 3), ropeI = [];
    for (let i = 0; i < 7; i++) ropeI.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    ropeG.setAttribute('position', new THREE.BufferAttribute(ropeP, 3)); ropeG.setAttribute('color', new THREE.BufferAttribute(ropeC, 3)); ropeG.setIndex(ropeI);
    const ropes = new THREE.Mesh(ropeG, ropeM); ropes.frustumCulled = false; scene.add(ropes);
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(SC); const col = new THREE.Color(ctx.color(seat));
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.2 }); scene.add(ch.root, tag);
      for (let j = 0; j < 4; j++) ropeC.set([col.r, col.g, col.b], (i * 4 + j) * 3);
      rings.setColorAt(i, col);
      return { i, seat, ch, tag, col, x: 0, y: 0, vx: 0, vy: 0, att: null, len: 0, ground: null, wall: 0, wallT: 0, face: 1, dn: false, cool: 0, down: 0, fin: 0, place: 0, pts: 0, legPts: 0, splats: 0, behind: 0, lasts: 0, beers: 0, bumps: 0, swings: 0, safe: 0, flip: 0, bumpT: 0, botK: 0.35 + Math.random() * 0.35, botW: 0 };
    });
    rings.instanceColor.needsUpdate = true;

    // ----- the HUD: a neon bar sign look; a track along the top with everyone's dot, the clock, the points -----
    hud.innerHTML = `<div class="so-top"><div class="so-leg"></div><div class="so-clock"><small>LAST CALL IN</small><b>1:40</b></div></div>
      <div class="so-track"><i></i>${Cs.map(c => `<span style="--pc:${ctx.color(c.seat)}"></span>`).join('')}<em>🍺</em></div>
      <div class="so-board">${Cs.map(c => `<div style="--pc:${ctx.color(c.seat)}"><span>${c.seat.name}</span><b>0</b></div>`).join('')}</div><div class="so-say"></div>`;
    const el = { leg: hud.querySelector('.so-leg'), clock: hud.querySelector('.so-clock'), cb: hud.querySelector('.so-clock b'), cs: hud.querySelector('.so-clock small'), dots: [...hud.querySelectorAll('.so-track span')], board: [...hud.querySelectorAll('.so-board div')], say: hud.querySelector('.so-say') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const board = () => { const order = Cs.slice().sort((a, b) => b.pts - a.pts); el.board.forEach((e, i) => { const c = Cs[i]; e.querySelector('b').textContent = c.pts; e.style.order = order.indexOf(c); e.classList.toggle('fin', !!c.fin); }); };

    let T = 0, phase = 'intro', pt = 0, leg = clamp(Math.round(ctx.opt('ssleg', 1)), 1, 3) - 1, legs = 0, tL = 0, callT = -1, nFin = 0;
    const cam = { x: 0, y: 12, w: 40 };
    const G = { scene, camera, done: false, results: [], headline: '', Cs, get W() { return W; }, get phase() { return phase; }, get leg() { return leg; }, get legs() { return legs; }, get callT() { return callT; }, cam };
    const phoneScreen = c => ctx.screen(c.seat, { kind: 'stick', hint: 'Lean to pump · push into walls', buttons: [{ label: 'STRING', sub: 'hold to swing' }] });

    function place(c, x, y) { Object.assign(c, { x, y, vx: 0, vy: 0, att: null, ground: null, wall: 0, safe: 1, flip: 0 }); c.ch.st.spin = 0; c.ch.root.rotation.z = 0; }
    function startLeg() {
      buildLeg(leg); legs++; phase = 'intro'; pt = ctx.test ? 1 : 3.2; tL = 0; callT = -1; nFin = 0;
      const b = W.blds[0];
      Cs.forEach((c, i) => { place(c, b.x1 - 3 - (n - 1 - i) * 2.2, b.top); Object.assign(c, { fin: 0, place: 0, legPts: 0 }); c.ch.st.move = 'stand'; c.ch.root.visible = c.tag.visible = true; phoneScreen(c); ctx.status(c.seat, { msg: `LEG ${legs}: ${W.D.name}` }); });
      cam.x = b.x1 - 8; cam.y = b.top + 4; cam.w = 40;
      el.leg.innerHTML = `LEG ${legs}/${NLEGS} · <b>${W.D.name}</b>`; el.clock.classList.remove('call');
      ctx.banner(`LEG ${legs}: ${W.D.name}`, `to ${W.D.bar}`, ctx.test ? 0.8 : 2.6); say(pickOf(SAY.start)); board();
    }
    function endLeg() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.6;
      const notIn = Cs.filter(c => !c.fin), lastIn = Cs.filter(c => c.fin).sort((a, b) => b.place - a.place)[0];
      const losers = notIn.length ? notIn : n > 1 && lastIn ? [lastIn] : [];
      for (const c of losers) c.lasts++;
      for (const c of Cs) { c.ch.st.move = c.fin ? 'cheer' : 'sulk'; ctx.screen(c.seat, { kind: 'wait', title: c.fin ? `In ${['1st', '2nd', '3rd'][c.place - 1] || c.place + 'th'}` : 'Missed last call', body: losers.includes(c) ? 'Last in. Drink 1.' : c.place === 1 ? 'First round is on you. Kidding. +5.' : 'Nice swinging.' }); }
      ctx.banner(losers.length ? `${losers.map(c => c.seat.name).join(' & ')} ${losers.length > 1 ? 'MISSED' : notIn.length ? 'MISSED' : 'WAS LAST'} LAST CALL` : 'EVERYBODY MADE IT', losers.length ? 'that is a sip' : '', pt);
      ctx.sfx(ctx.hasSound('so-win') ? 'so-win' : 'ding', 0.8); board();
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.pts)), top = Cs.filter(c => c.pts === best);
      G.results = Cs.map(c => ({ id: c.seat.uid, take: Math.min(4, Math.min(3, c.splats) + c.lasts), give: top.includes(c) ? 3 : 0, win: top.includes(c), note: top.includes(c) ? `${c.pts} points` : c.splats ? `Hit the street ${c.splats}×` : `${c.pts} points` }));
      G.headline = `${top.map(c => c.seat.name).join(' & ')} swung the hardest (${best} points)`;
      G.done = true;
    }
    function splat(c, why) {
      if (c.down > 0 || c.fin) return; c.down = 1.3; if (why === 'left') c.behind++; else c.splats++; c.att = null; c.vx = c.vy = 0; c.ch.st.move = 'sit'; c.ch.st.squash = 1; c.ch.st.spin = 0; c.ch.root.rotation.z = 0;
      say(pickOf(why === 'left' ? SAY.left(c.seat.name) : W.D.water ? SAY.splash(c.seat.name) : SAY.splat(c.seat.name)));
      ctx.sfx(ctx.hasSound('so-splat') ? 'so-splat' : 'thud', 0.9); if (!W.D.water && why !== 'left') ctx.tone({ type: 'square', f0: 520, f1: 470, dur: 0.35, vol: 0.06 }); ctx.vibrate(c.seat, 300);
      ctx.status(c.seat, { msg: why === 'left' ? 'CATCH UP' : `SPLAT ×${c.splats}` }); c.why = why;
    }
    function respawn(c) { // on a roof a bit in from the left edge of the picture
      const want = cam.x - cam.w * 0.2; let b = W.blds.find(b => b.x1 > want + 2 && b.kind !== 'bar') || W.blds[0];
      place(c, clamp(want, b.x0 + 1, b.x1 - 1), b.top); c.down = 0; c.ch.st.move = 'stand';
    }
    function arrive(c) {
      c.fin = T; nFin++; c.place = nFin; const p = [5, 3, 2][nFin - 1] || 1; c.pts += p; c.legPts += p; c.att = null; c.vx = c.vy = 0;
      const bar = W.bar; c.x = clamp(c.x, bar.x0 + 1, bar.x1 - 2); c.x = bar.x0 + 2 + nFin * 1.8; c.y = bar.top; c.ch.st.move = 'drink'; c.ch.st.spin = 0; c.ch.root.rotation.z = 0;
      ctx.screen(c.seat, { kind: 'wait', title: nFin === 1 ? 'FIRST IN!' : `In ${['1st', '2nd', '3rd'][nFin - 1] || nFin + 'th'}`, body: 'You made it to the bar. Watch the others.' }); ctx.vibrate(c.seat, 200);
      if (nFin === 1 && n > 1) { callT = CALL; el.clock.classList.add('call'); say(pickOf(SAY.first(c.seat.name))); ctx.tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.4, vol: 0.12 }); }
      ctx.sfx('ding', 0.7); board();
      if (Cs.every(o => o.fin)) endLeg();
    }

    // bots: hold to grab, pump forward, let go once past the bottom of the swing, climb walls they hit
    function bot(c) {
      if (c.ground) { const b = c.ground, edge = c.x > b.x1 - 2.2; return { x: 1, y: 0, hold: edge || (c.x > b.x0 + 3 && !!aim(c) && Math.random() < 0.02) || c.botW > 0 }; }
      if (c.wall) return { x: c.wall, y: 1, hold: false };
      if (c.att) { const phi = Math.atan2(c.x - c.att.x, c.att.y - c.y); return { x: 1, y: c.y < 3 ? 1 : 0, hold: !(phi > c.botK && c.vx > 3 && c.vy > -2) }; }
      return { x: 1, y: 0, hold: c.vy < 4 };
    }

    // one small step of one racer
    function step(c, h, sx, sy, hold, press) {
      c.cool -= h;
      if (hold && !c.att && c.cool <= 0) { const a = aim(c); if (a) { c.att = a; c.len = Math.max(3, Math.hypot(a.x - c.x, a.y - c.y) * 0.95); c.ground = null; c.wall = 0; c.swings++; ctx.tone({ type: 'triangle', f0: 1600, f1: 700, dur: 0.07, vol: 0.05 }); } else if (press) { c.cool = 0.25; if (c.ground) { c.vy = 13; c.ground = null; c.ch.st.squash = 0.5; } else ctx.tone({ type: 'sine', f0: 300, f1: 180, dur: 0.08, vol: 0.04 }); } }
      if (!hold && c.att) { c.att = null; c.cool = 0.12; if (c.vy > -6) c.vy += 3.5; c.vx *= 1.06; if (Math.hypot(c.vx, c.vy) > 17) c.flip = 1; }
      const px = c.x, py = c.y;
      if (c.ground) { // running on a roof
        c.vx += (sx * RUN - c.vx) * Math.min(1, h * 9); c.vy = 0;
        if (Math.abs(sx) > 0.2) c.face = Math.sign(sx);
      } else {
        c.vy -= GRAV * h; c.vx += sx * (c.att ? PUMP : AIR) * h;
        if (c.att) { if (sy > 0.5) c.len = Math.max(3, c.len - 7 * h); else if (sy < -0.5) c.len = Math.min(REACH, c.len + 7 * h); }
        if (c.wall && !c.att) { // on a wall: push into it (or up) to climb, otherwise slide down slowly
          const into = Math.sign(sx) === c.wall && Math.abs(sx) > 0.3; if (into || sy > 0.4) { c.vy = 8; c.vx = c.wall * 2; } else c.vy = Math.max(c.vy, -4);
        }
        c.vx *= 1 - h * 0.15;
      }
      const sp = Math.hypot(c.vx, c.vy); if (sp > VMAX) { c.vx *= VMAX / sp; c.vy *= VMAX / sp; }
      c.x += c.vx * h; c.y += c.vy * h;
      if (c.att) { // the string only pulls
        const dx = c.x - c.att.x, dy = c.y - c.att.y, r = Math.hypot(dx, dy);
        if (r > c.len) { const nx = dx / r, ny = dy / r; c.x = c.att.x + nx * c.len; c.y = c.att.y + ny * c.len; const vr = c.vx * nx + c.vy * ny; if (vr > 0) { c.vx -= nx * vr; c.vy -= ny * vr; } }
      }
      // buildings: land on roofs, stop at walls
      c.wallT -= h; if (c.wallT <= 0) c.wall = 0;
      const wasG = c.ground; c.ground = null;
      for (const b of W.blds) {
        if (b.x0 > c.x + HW + 1) break; if (c.x + HW <= b.x0 || c.x - HW >= b.x1) continue;
        if (c.y >= b.top) { if (wasG === b && c.y < b.top + 0.05) { c.y = b.top; c.ground = b; } continue; }
        if (py >= b.top - 0.02) { c.y = b.top; c.vy = Math.max(0, c.vy); c.ground = b; if (!wasG && sp > 6) c.ch.st.squash = 0.6; if (c.att && c.att.y < b.top + 2) c.att = null; continue; }
        if (c.y + BODY < 0) continue;
        if (px < (b.x0 + b.x1) / 2) { c.x = b.x0 - HW; if (c.vx > 0) { if (c.vx > 14) { c.ch.st.squash = 1; ctx.sfx(ctx.hasSound('so-thud') ? 'so-thud' : 'thud', 0.5); } c.vx = 0; } c.wall = 1; }
        else { c.x = b.x1 + HW; if (c.vx < 0) c.vx = 0; c.wall = -1; }
        c.wallT = 0.12;
        if (c.y > b.top - 0.6 && c.vy > 0) { c.x += c.wall * (HW * 2 + 0.1); c.y = b.top; c.ground = b; c.wall = 0; }
      }
      if (c.ground) { c.vy = 0; c.flip = 0; }
    }

    G.place = (i, x, y) => place(Cs[i], x, y); G.aim = i => aim(Cs[i]); G.skip = () => { if (phase === 'race') endLeg(); };
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro' && pt <= 0) { phase = 'race'; ctx.banner('GO', '', 0.7); ctx.tone({ type: 'square', f0: 660, f1: 990, dur: 0.25, vol: 0.1 }); }
      else if (phase === 'over' && pt <= 0) { if (legs >= NLEGS) { finish(); return; } leg = (leg + 1) % 3; startLeg(); }
      const racing = phase === 'race';
      if (racing) { tL += dt; if (callT > 0) { callT -= dt; if (callT <= 0) { callT = 0; endLeg(); } } if (phase === 'race' && tL >= LIMIT) endLeg(); }
      const left = Math.max(0, nFin && n > 1 ? callT : LIMIT - tL);
      const ls = Math.ceil(left); el.cb.textContent = `${Math.floor(ls / 60)}:${String(ls % 60).padStart(2, '0')}`; el.cs.textContent = nFin && n > 1 ? 'LAST CALL!' : 'LAST CALL IN';
      // the racers
      const camL = cam.x - cam.w / 2;
      for (const c of Cs) {
        const k = ctx.ctl(c.seat); let sx = k.x, sy = k.y, hold = k.down(0), press = k.pressed(0);
        if (c.seat.bot) { const b = racing && !c.fin && c.down <= 0 ? bot(c) : { x: 0, y: 0, hold: false }; press = b.hold && !c.dn; sx = b.x; sy = b.y; hold = b.hold; }
        c.dn = hold; c.safe -= dt; c.bumpT -= dt;
        if (c.fin) { c.ch.st.move = phase === 'race' ? 'drink' : c.ch.st.move; }
        else if (c.down > 0) { c.down -= dt; if (c.down <= 0) respawn(c); }
        else if (phase === 'race') {
          const N = Math.ceil(dt / (1 / 120)), h = dt / N;
          for (let s = 0; s < N; s++) { step(c, h, sx, sy, hold, press && s === 0); if (c.x >= W.END - HW - 0.05 && c.y < W.bar.top + 30) { arrive(c); break; } if (c.y < 0.1) { splat(c, 'street'); break; } }
          if (!c.fin && c.down <= 0 && c.x < camL + 0.5 && c.safe <= 0) splat(c, 'left');
          // beer
          for (let j = 0; j < cans.count; j++) { const b = W.cans[j]; if (!b.got && Math.abs(b.x - c.x) < 1.1 && Math.abs(b.y - (c.y + 1.3)) < 1.6) { b.got = c; c.pts++; c.beers++; c.vx += 5; say(pickOf(SAY.can(c.seat.name))); ctx.sfx(ctx.hasSound('so-can') ? 'so-can' : 'ding', 0.6); board(); } }
          // pose
          const st = c.ch.st; if (Math.abs(c.vx) > 0.5) c.face = Math.sign(c.vx);
          if (c.att) { st.move = 'air'; } else if (c.ground) { st.move = Math.abs(c.vx) > 1 ? 'run' : 'stand'; st.rate = 14; } else if (c.wall) st.move = 'cheer'; else st.move = c.vy < -10 ? 'tumble' : 'air';
          if (c.flip > 0) { c.flip = Math.max(0, c.flip - dt * 1.7); st.spin = c.flip > 0 ? (1 - c.flip) * PI * 2 : 0; } else st.spin = 0;
        } else if (phase === 'intro') { c.ch.st.move = 'stand'; c.face = 1; }
      }
      // two racers in the air meeting fast: the slower one loses their string
      if (phase === 'race') for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = Cs[i], b = Cs[j]; if (a.fin || b.fin || a.down > 0 || b.down > 0 || a.ground || b.ground || a.wall || b.wall || a.bumpT > 0 || b.bumpT > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy > 1.1) continue;
        const rv = Math.hypot(a.vx - b.vx, a.vy - b.vy); if (rv < 9) continue;
        const [hit, by] = Math.hypot(a.vx, a.vy) > Math.hypot(b.vx, b.vy) ? [b, a] : [a, b];
        hit.att = null; hit.cool = 0.5; hit.vy = 6; hit.vx = by.vx * 0.5; hit.flip = 1; by.bumps++; a.bumpT = b.bumpT = 0.8;
        say(pickOf(SAY.bump(by.seat.name, hit.seat.name))); ctx.sfx(ctx.hasSound('so-thud') ? 'so-thud' : 'thud', 0.8); ctx.vibrate(hit.seat, 150);
      }
      // the camera: fit the pack, lean ahead
      const live = Cs.filter(c => !c.fin && c.down <= 0), all = live.length ? live : Cs;
      if (phase !== 'intro') {
        let lo = 1e9, hi = -1e9, ylo = 1e9, yhi = -1e9; for (const c of all) { lo = Math.min(lo, c.x); hi = Math.max(hi, c.x); ylo = Math.min(ylo, c.y); yhi = Math.max(yhi, c.y); }
        const wantW = clamp(hi - lo + 18, 32, 56), wantX = (lo + hi) / 2 + wantW * 0.08;
        cam.w += (wantW - cam.w) * Math.min(1, dt * 1.2); cam.x += (Math.max(wantX, cam.x - 6 * dt) - cam.x) * Math.min(1, dt * 2.5);
        const hh = cam.w / camera.aspect / 2, wantY = Math.max(hh - 2.5, (ylo + yhi) / 2 + 2, yhi + 4 - hh); cam.y += (wantY - cam.y) * Math.min(1, dt * 2.5);
      }
      const D = cam.w / 2 / Math.tan(camera.fov * PI / 360) / camera.aspect;
      camera.position.set(cam.x, cam.y + 2.5, D); camera.lookAt(cam.x, cam.y, 0); moonS.position.x = cam.x * 0.8 + 40; stars.position.x = cam.x * 0.85;
      // draw
      for (const c of Cs) {
        const R = c.ch.root, vis = !(c.down > 0 && c.down < 0.5 && Math.floor(T * 12) % 2);
        R.visible = c.tag.visible = vis; R.position.set(c.x, c.y, 0); R.rotation.y = c.face * PI / 2;
        const phi = c.att ? Math.atan2(c.x - c.att.x, c.att.y - c.y) : 0; R.rotation.z += (phi * (c.att ? 1 : 0) - R.rotation.z) * Math.min(1, dt * (c.att ? 14 : 6));
        c.ch.update(T, dt); c.tag.position.set(c.x, c.y + c.ch.height * SC + 0.8, 0.5);
        // the string: a thin ribbon from the hand to the grab point
        const o = c.i * 12;
        if (c.att) { const hh = c.ch.height * SC + 0.1, hx = c.x - Math.sin(R.rotation.z) * hh, hy = c.y + Math.cos(R.rotation.z) * hh, dx = c.att.x - hx, dy = c.att.y - hy, l = Math.hypot(dx, dy) || 1, nx = -dy / l * 0.07, ny = dx / l * 0.07;
          ropeP.set([hx - nx, hy - ny, 0.05, hx + nx, hy + ny, 0.05, c.att.x - nx, c.att.y - ny, 0.05, c.att.x + nx, c.att.y + ny, 0.05], o); }
        else ropeP.fill(0, o, o + 12);
        // a ring on what you are holding, or on what you would grab
        const tg = c.fin || c.down > 0 || !racing ? null : c.att || (c.seat.bot ? null : aim(c));
        if (tg) { V.set(tg.x, tg.y, 0.2); M4.compose(V, Q.identity(), S1.setScalar(c.att ? 1 : 0.6 + Math.sin(T * 8) * 0.1)); } else M4.makeScale(0, 0, 0);
        rings.setMatrixAt(c.i, M4);
      }
      ropeG.attributes.position.needsUpdate = true; rings.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < cans.count; j++) { const b = W.cans[j]; if (b.got) M4.makeScale(0, 0, 0); else { V.set(b.x, b.y + Math.sin(T * 3 + j) * 0.2, 0); E.set(0.3, T * 3 + j, 0.2); M4.compose(V, Q.setFromEuler(E), S1.setScalar(1.25)); } cans.setMatrixAt(j, M4); }
      cans.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < taxi.length; j++) { const t = taxi[j]; t.x += t.v * dt; if (t.x > cam.x + 60) t.x = cam.x - 60; if (t.x < cam.x - 60) t.x = cam.x + 60; V.set(t.x, W.D.water ? -9 : 0.65, t.z); M4.compose(V, Q.identity(), S1.setScalar(1)); taxis.setMatrixAt(j, M4); }
      taxis.instanceMatrix.needsUpdate = true;
      // the track along the top
      const span = W.END - W.blds[0].x1 + 3;
      el.dots.forEach((d, i) => { const c = Cs[i]; d.style.left = (clamp((c.x - W.blds[0].x1 + 3) / span, 0, 1) * 100).toFixed(1) + '%'; d.classList.toggle('fin', !!c.fin); d.classList.toggle('down', c.down > 0); });
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.dispose = () => { if (W) dropLeg(); for (const c of Cs) { c.ch.dispose(); c.tag.material.map.dispose(); c.tag.material.dispose(); } for (const o of own) o.dispose && o.dispose(); };
    startLeg();
    return G;
  },
};
