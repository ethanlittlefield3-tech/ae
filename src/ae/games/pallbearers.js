// ---------- PALLBEARERS: the whole crew carries grampa's coffin up a mountain to his grave ----------
// Straight after THE WILL. Third person from behind and below, looking up a steep path, in black and white.
// The crew walks the coffin uphill together: push the stick UP to climb faster, and lean left or right TOGETHER to
// steer. Loose patches make feet slip: the phone buzzes and you have a second to DIG IN. Miss it and you slip (a sip)
// and the coffin tips your way. One shared balance meter (the GRAMPA-O-METER) decides when he goes: tip it past the end
// and grandpa slides back down the mountain (never past the last rest stop).
// Three legs, each with its own trouble:
//   1 THE FOOTHILLS  mud, pines, the first rocks, a rockslide
//   2 THE GOAT PASS  narrow ledges, a rope bridge over a drop that sways, and goats that walk across and headbutt you
//   3 THE SUMMIT     ice, snow, wind gusts that shove the coffin sideways, an avalanche
// All the way up, grampa shifts in the box now and then (the lid rattles first: lean the other way), and the pastor
// walks ahead reading, getting flattened by whatever the mountain throws. At the top: lower him in, a toast, a eulogy.
// Rapier (kit/physics.js) runs the rocks, the path they roll on, and the coffin and grandpa when they get dropped.
// The carriers are not physics: they walk in a fixed formation round the coffin, so it never jitters.
import * as THREE from 'three';
import { createPhysics } from '../../kit/physics.js';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, SEG = 12, S0 = -24, HALF = 3, LEDGE = 2.05, BRIDGE = 1.75, SIDE = 0.62, SPEED = 1.1, LIFT = 1.5, REST = 15;
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEGS = [
  { name: 'THE FOOTHILLS', sub: 'mud, pines and the first rocks', kinds: ['mud', 'scree', 'mud'] },
  { name: 'THE GOAT PASS', sub: 'ledges, a rope bridge, and goats', kinds: ['scree', 'mud', 'ice'] },
  { name: 'THE SUMMIT', sub: 'ice, wind and avalanches', kinds: ['ice', 'ice', 'scree'] },
];
const SAY = {
  start: ['Dearly beloved. Lift.', 'He wanted to be buried at the top. Of course he did.', 'On three. One. Two. Go.'],
  slip: n => [`${n} nearly dropped him`, `${n}, those are church shoes`, `${n} slipped. Grampa felt that.`],
  save: n => [`${n} dug in. Good grip.`, `Nice save, ${n}`],
  rock: ['ROCK!', 'Grampa owed this mountain money', 'Heads up. Grampa first.'],
  hit: n => [`${n} took a rock to the shins`, `A rock found ${n}`],
  goat: n => [`A goat headbutted ${n}. The goat is fine.`, `${n} lost a fight to a goat`, `That goat had history with ${n}`],
  goatSee: ['Goat.', 'Let the goat pass. Or do not. Your funeral.', 'Nobody look the goat in the eye.'],
  slide: ['RUN AFTER HIM', 'Grampa is going home without you', 'He is faster now than he ever was'],
  shift: ['He moved. They do that.', 'Grampa rolled over in there', 'Nobody panic. Grampa is just getting comfortable.'],
  bridge: ['Do not look down. He is already dead, you are not.', 'This bridge was built by his cousin. Walk soft.'],
  ledge: ['Single file. Well, double file. Hug the wall.', 'Narrow bit. Breathe in.'],
  wind: ['Wind! Lean INTO it!', 'Grampa wants to fly', 'Hold on to him!'],
  down: ['(the pastor is face down in the dirt)', '(the pastor needs a moment)', '(the pastor is praying. Into the ground.)'],
  half: 'Halfway. He is getting heavier. That is normal.',
  near: 'I can see the hole!',
  top: 'Ashes to ashes. Mostly.',
  late: 'We will bury him here. It is fine. It is a nice spot.',
};
const PATCH = { ice: { col: 0xdfe8f4, rate: 0.26 }, mud: { col: 0x45372a, rate: 0.2 }, scree: { col: 0x9a968c, rate: 0.18 } };
// a ragged blob, 1 across: patches, puddles, ice
const blob = (r, k = 14) => { const g = new THREE.CircleGeometry(0.5, k), a = g.attributes.position; for (let i = 1; i < a.count; i++) { const f = 0.78 + r() * 0.34; a.setXY(i, a.getX(i) * f, a.getY(i) * f); } return g; };

export default {
  id: 'pallbearers', title: 'PALLBEARERS', color: '#D9D4C7', phoneBg: '#121212', music: 'pallbearers', musicVol: 0.42,
  tagline: 'Grampa wants the top of the mountain. Carry him.',
  tags: ['3D climb', 'Whole crew together', '4 minutes'],
  story: 'Grampa left one last wish: to be buried at the top of the mountain. Nobody read the small print. Three legs: muddy foothills, a goat pass with a rope bridge, and an icy summit. The mountain throws rocks, goats and weather at you, and grampa keeps shifting in the box. Drop him, and he goes back down without you.',
  how: ['Everyone carries. Push the stick UP to climb faster. Lean left and right TOGETHER to steer round rocks.', 'When your phone buzzes, your feet are slipping: hit DIG IN fast. Miss it and the coffin tips.', 'When the lid rattles, grampa is about to roll: lean the OTHER way. Lean into the wind. Let goats pass.', 'Tip the GRAMPA-O-METER too far and he slides back to the last rest stop. Four minutes to the grave.'],
  phone: 'Stick: UP to climb, left and right to lean.\nButton: DIG IN, the moment your phone buzzes.',
  drinks: 'Every slip is a sip. Drop grandpa and everyone drinks 1. Reach the top and everyone toasts him (1), and the steadiest pallbearer hands out 2. Run out of time: everyone drinks 2.',
  wins: 'Reach the grave: everyone wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), rich = !ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const HILL = Math.max(SEG, ctx.opt('hill', 144)), TOP = Math.ceil(HILL / SEG) * SEG, CLOCK = Math.max(20, ctx.opt('clock', 240)), ROCKS = Math.max(0, ctx.opt('rocks', 1));
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;

    // ================= the mountain: straight ramps, steeper in places; three legs =================
    const NC = TOP / SEG, CP = [0, Math.round(NC / 3) * SEG, Math.round(NC * 2 / 3) * SEG]; // rest stops: where each leg starts
    const legOf = s => s < CP[1] ? 0 : s < CP[2] ? 1 : 2;
    const NS = (TOP - S0) / SEG + 4, slope = [], H = [0], KIND = [], HW = [];
    // leg 2: the rope bridge in its middle, a narrow ledge on each side of it (never on the rest stop); leg 3: one ledge
    const l2 = []; for (let s = CP[1]; s < CP[2]; s += SEG) l2.push(s); const bi = Math.floor(l2.length / 2), bridgeS = l2.length >= 3 ? l2[bi] : null;
    const ledge2 = s => { const i = l2.indexOf(s); return i >= 1 && bridgeS != null && Math.abs(i - bi) === 1; };
    for (let j = 0; j < NS; j++) {
      const s = S0 + j * SEG, leg = legOf(s), climb = s >= 0 && s < TOP;
      const kind = !climb ? 'path' : s === bridgeS ? 'bridge' : leg === 1 && ledge2(s) ? 'ledge' : leg === 2 && s === CP[2] + SEG && s + SEG < TOP ? 'ledge' : 'path';
      KIND.push(kind); HW.push(kind === 'bridge' ? BRIDGE : kind === 'ledge' ? LEDGE : HALF);
      slope.push(s < 0 ? 0.05 : !climb ? (s < TOP + SEG * 1.5 ? 0 : 0.8) : kind === 'bridge' ? 0.04 : 0.2 + rnd() * 0.17); H.push(H[j] + slope[j] * SEG);
    }
    const segOf = s => clamp(Math.floor((s - S0) / SEG), 0, NS - 1);
    const h = s => { const j = segOf(s); return H[j] + (s - (S0 + j * SEG)) * slope[j]; };
    const pitch = s => Math.atan(slope[segOf(s)]);
    const hw = s => HW[segOf(s)];
    const segStart = s => S0 + segOf(s) * SEG;
    const onBridge = s => KIND[segOf(s)] === 'bridge';
    // the lie of the land off the path (without its small waves): the cliff rises on the left, the drop falls away on the right
    const ground = (s, x) => { const w = hw(s), y = h(s); return x < -w ? y + Math.pow(-x - w, 1.25) * 1.15 + (w < HALF ? (HALF - w) * 1.4 : 0) * Math.min(1, (-x - w) / 0.3) : x > w ? y - (x - w) * 1.7 - (w < HALF ? 2.5 : 0) * Math.min(1, (x - w) / 0.3) : y; };

    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9b9b7); scene.fog = new THREE.Fog(0xb9b9b7, 26, 92);
    const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 140);
    scene.add(new THREE.HemisphereLight(0xf2f2f2, 0x4c4c4c, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 2.7); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -10, near: 1, far: 40 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    // The film is black and white, the mourners are not: the world's own colours are turned grey (a filter over the whole
    // picture took the players' colours with it, and nobody could find themselves). The coffin and its red wreath stay too.
    const grey = v => { const l = clamp((Math.pow(v, 1 / 2.2) - 0.5) * 1.2 + 0.5, 0.015, 1); return Math.pow(l, 2.2); };
    const ash = root => { root.traverse(o => { const a = o.isMesh && !o.userData.ash && o.geometry.attributes.color; if (!a || a.itemSize < 3) return; o.userData.ash = 1; for (let i = 0; i < a.count; i++) { const l = grey(a.getX(i) * 0.2126 + a.getY(i) * 0.7152 + a.getZ(i) * 0.0722); a.setXYZ(i, l, l, l); } a.needsUpdate = true; }); return root; };
    // the sky over the climb: a low sun behind torn cloud, and ranges that sink as you gain height
    const sky = (() => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), sr = rng(77);
      const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#4b4b4d'); g.addColorStop(0.45, '#97979a'); g.addColorStop(0.68, '#cfcfcd'); g.addColorStop(1, '#b9b9b7'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
      const sun = x.createRadialGradient(640, 205, 4, 640, 205, 250); sun.addColorStop(0, 'rgba(255,255,255,.95)'); sun.addColorStop(0.12, 'rgba(255,255,255,.6)'); sun.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sun; x.fillRect(0, 0, 1024, 512);
      for (let b = 0; b < 26; b++) { // a bank of cloud: many soft flat puffs, dark on top and lit below
        const cx = sr() * 1024, cy = 20 + sr() * 250, w = 70 + sr() * 170, dark = sr() < 0.6;
        for (let i = 0; i < 16; i++) { const px = cx + (sr() - 0.5) * w * 2, py = cy + (sr() - 0.5) * 22, r = 16 + sr() * 38; x.save(); x.translate(px, py); x.scale(2.4, 0.55); const q = x.createRadialGradient(0, 0, 0, 0, 0, r), v = dark ? 62 + sr() * 30 : 225; q.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},.2)`); q.addColorStop(1, `rgba(${v | 0},${v | 0},${v | 0},0)`); x.fillStyle = q; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); }
      }
      for (const [y0, amp, v, sd] of [[318, 62, 166, 1.7], [356, 54, 146, 4.1], [402, 46, 122, 8.3]]) { // three ranges, the near one darkest, mist at each foot
        const top = X => y0 - amp * ((1 - Math.abs(Math.sin(X * 0.0085 + sd))) * 0.62 + (1 - Math.abs(Math.sin(X * 0.021 + sd * 2))) * 0.28 + (1 - Math.abs(Math.sin(X * 0.071 + sd))) * 0.1);
        const q = x.createLinearGradient(0, y0 - amp, 0, y0 + 110); q.addColorStop(0, `rgb(${v},${v},${v + 1})`); q.addColorStop(1, 'rgb(188,188,186)'); x.fillStyle = q; x.beginPath(); x.moveTo(0, 512); for (let X = 0; X <= 1024; X += 6) x.lineTo(X, top(X)); x.lineTo(1024, 512); x.fill();
        x.fillStyle = 'rgba(240,240,240,.55)'; const line = y0 - amp * 0.52; x.beginPath(); for (let X = 0; X <= 1024; X += 4) { const t = Math.min(top(X), line); x[X ? 'lineTo' : 'moveTo'](X, t); } for (let X = 1024; X >= 0; X -= 4) { const t = top(X); x.lineTo(X, t >= line ? line : Math.min(line, t + (line - t) * (0.45 + 0.4 * Math.abs(Math.sin(X * 0.19 + sd))))); } x.fill(); // snow on the tops
      }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(300, 150)), keep(new THREE.MeshBasicMaterial({ map: tx, fog: false, depthWrite: false, toneMapped: false }))); m.renderOrder = -3; m.frustumCulled = false; scene.add(m); return m;
    })();
    if (rich) for (const [nm, f] of [['pb-thud', 'kenney-impact/impactSoft_heavy_004.ogg'], ['pb-rock', 'kenney-impact/impactPlank_medium_003.ogg'], ['pb-slip', 'kenney-impact/impactSoft_medium_002.ogg'], ['pb-top', 'kenney-jingles/jingles_PIZZI09.ogg'], ['pb-creak', 'kenney-impact/impactWood_light_002.ogg'], ['pb-bell', 'kenney-impact/impactBell_heavy_000.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.8, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v, r);

    // ----- the ground: one mesh. The path in the middle, a cliff up on the left, a drop on the right, a chasm under the bridge -----
    {
      const COLS = [-18, -12, -8, -5.5, -4, -3.3, -3, -2, -1, 0, 1, 2, 3, 3.3, 4, 5.5, 8, 12, 18], S1 = TOP + SEG * 3, rows = Math.ceil((S1 - S0) / 1.5) + 1;
      const pos = [], col = [], idx = [], c = new THREE.Color();
      for (let r = 0; r < rows; r++) {
        const s = S0 + r * 1.5, w = hw(s), sa = segStart(s), chasm = onBridge(s) && s > sa + 0.6 && s < sa + SEG - 0.6, snow = s >= CP[2] - 3 && s > 0;
        for (const C of COLS) {
          const out = Math.abs(C) - HALF, lat = Math.abs(C) <= HALF ? C * w / HALF : Math.sign(C) * (w + out), wv = Math.sin(s * 0.37) * 0.4 + Math.sin(s * 0.11 + C) * 0.6;
          let y = h(s);
          if (C < -HALF) y += Math.pow(out, 1.25) * 1.15 + wv * Math.min(1, out) + (w < HALF ? (HALF - w) * 1.4 : 0);
          else if (C > HALF) y += -out * 1.7 + wv * Math.min(1, out) - (w < HALF ? 2.5 : 0);
          if (chasm && C > -HALF - 0.31) y = h(s) - 14 - Math.max(0, C) * 0.6;
          pos.push(lat, y, -s); const edge = Math.abs(C) >= HALF || s > TOP + 11, k = ((Math.sin(s * 12.9898 + C * 78.233) * 43758.5453) % 1 + 1) % 1;
          c.setHex(chasm ? 0x2a2926 : snow ? (edge ? (C < 0 ? 0xc9ccd0 : 0xb5b8bc) : 0xe4e6e8) : edge ? (C < 0 ? 0x6d6a64 : 0x56544f) : s > TOP ? 0x7d8a6a : 0xa39a88).multiplyScalar(0.86 + k * 0.22); col.push(c.r, c.g, c.b);
        }
      }
      const W = COLS.length; for (let r = 0; r < rows - 1; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i, b = a + 1, d = a + W, e = d + 1; idx.push(a, b, d, b, e, d); }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const ground = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }))); ground.receiveShadow = true; scene.add(ground);
    }
    // ----- loose patches on the path: each leg its own kind of trouble. One baked mesh. -----
    const patches = [];
    {
      const g = new THREE.Group(); let s = 9;
      while (s < TOP - 6) {
        const j = segOf(s), sa = S0 + j * SEG, end = sa + SEG;
        if (KIND[j] === 'bridge') { s = end + 2; continue; }
        const w0 = HW[j], kind = pickOf(LEGS[legOf(s)].kinds, rnd), len = 2.6 + rnd() * 1.8, w = Math.min(w0 * 2 - 0.6, 2.4 + rnd() * 1.6);
        let s0 = s; if (s0 + len > end - 0.1) s0 = end - len - 0.1; if (s0 < sa) s0 = sa + 0.1;
        const lat = (rnd() * 2 - 1) * Math.max(0, w0 - w / 2), mid = s0 + len / 2, th = pitch(mid);
        patches.push({ kind, s0, s1: s0 + len, l0: lat - w / 2, l1: lat + w / 2, mid, lat, a: w / 2, b: len / 2 });
        g.add(P(blob(rnd), PATCH[kind].col, [lat, h(mid) + 0.025, -mid], { r: [-PI / 2 + th, 0, rnd() * 0.4 - 0.2], s: [w, len, 1] }));
        if (kind === 'scree') for (let i = 0; i < 11; i++) { const ss = s0 + len * (0.15 + rnd() * 0.7); g.add(P(new THREE.DodecahedronGeometry(0.06 + rnd() * 0.08), 0x77736a, [lat + (rnd() - 0.5) * w * 0.7, h(ss) + 0.05, -ss])); }
        if (kind === 'mud') for (let i = 0; i < 3; i++) { const ss = s0 + len * (0.25 + rnd() * 0.5), q = 0.35 + rnd() * 0.4; g.add(P(blob(rnd, 10), 0x8c8c86, [lat + (rnd() - 0.5) * w * 0.5, h(ss) + 0.035, -ss], { r: [-PI / 2 + th, 0, 0], s: [q * 1.4, q, 1] })); }
        if (kind === 'ice') for (let i = 0; i < 3; i++) { const ss = s0 + len * (0.2 + rnd() * 0.6); g.add(P(new THREE.PlaneGeometry(0.05, len * 0.35), 0xffffff, [lat + (rnd() - 0.5) * w * 0.5, h(ss) + 0.035, -ss], { r: [-PI / 2 + th, 0, 0.5 + rnd() * 0.3] })); }
        s += 8 + rnd() * 7;
      }
      scene.add(bake(g, [], { shadows: false })); g.children.forEach(m => { m.receiveShadow = true; });
    }
    const patchAt = (s, lat) => patches.find(p => s >= p.s0 && s <= p.s1 && ((s - p.mid) / p.b) ** 2 + ((lat - p.lat) / p.a) ** 2 <= 1) || null;

    // ----- scenery: pines, boulders, peaks, the hearse, the rest stops, ledge stones, mourners and the grave -----
    const gs = TOP + 7, gy = h(gs);
    {
      const g = new THREE.Group();
      const pine = (x, y, z, k, snowy) => g.add(P(new THREE.CylinderGeometry(0.1 * k, 0.15 * k, 0.8 * k, 6), 0x3a3028, [x, y + 0.4 * k, z]), P(new THREE.ConeGeometry(0.8 * k, 1.5 * k, 7), snowy ? 0xd8dcd8 : 0x263a2a, [x, y + 1.3 * k, z]), P(new THREE.ConeGeometry(0.55 * k, 1.2 * k, 7), 0x2e4632, [x, y + 2.0 * k, z]), P(new THREE.ConeGeometry(0.3 * k, 0.8 * k, 7), 0xe8ebe6, [x, y + 2.6 * k, z]));
      for (let s = S0 + 4; s < TOP + SEG * 2; s += 3 + rnd() * 4) {
        const w = hw(s), l = -w - 3 - rnd() * 9, l2 = w + 3 + rnd() * 8, snowy = s > CP[2] - 3 && s > 0;
        const yL = ground(s, l), yR = ground(s, l2);
        if (rnd() < (snowy ? 0.35 : 0.7)) pine(l, yL - 0.3, -s, 0.9 + rnd() * 0.8, snowy);
        if (!onBridge(s) && rnd() < 0.5) pine(l2, yR - 0.3, -s, 1 + rnd(), snowy);
        if (!onBridge(s) && rnd() < 0.45) { const left = rnd() < 0.6, bl = left ? -w - 0.4 - rnd() * 0.8 : w + 0.6 + rnd() * 1.2, r = left ? 0.3 + rnd() * 0.5 : 0.2 + rnd() * 0.3; g.add(P(new THREE.DodecahedronGeometry(r), snowy ? 0xb9bcc0 : 0x6a6760, [bl, ground(s, bl) + r * 0.35, -s], { r: [rnd() * 3, rnd() * 3, 0] })); }
      }
      // ledges: a lip of stones on the drop side, and a crooked warning post
      for (let j = 0; j < NS; j++) if (KIND[j] === 'ledge') {
        const sa = S0 + j * SEG;
        for (let s = sa + 0.5; s < sa + SEG; s += 0.9 + rnd() * 0.6) { const r = 0.12 + rnd() * 0.12; g.add(P(new THREE.DodecahedronGeometry(r), 0x5b5852, [LEDGE + 0.15 + rnd() * 0.15, h(s) + r * 0.4, -s])); }
        g.add(P(new THREE.BoxGeometry(0.1, 1.2, 0.1), 0x4a3b2c, [LEDGE + 0.35, h(sa + 0.4) + 0.5, -sa - 0.4], { r: [0, 0, 0.2] }), P(new THREE.BoxGeometry(0.6, 0.4, 0.05), 0xe8e4d4, [LEDGE + 0.45, h(sa + 0.4) + 1.0, -sa - 0.4], { r: [0, 0, 0.2] }));
      }
      // peaks far behind and to the sides, with snow on top
      const top = h(TOP);
      for (const [x, z, r, ht] of [[-34, -TOP - 40, 22, 40], [26, -TOP - 52, 26, 46], [-58, -TOP * 0.4, 20, 30], [62, -TOP * 0.55, 22, 34], [4, -TOP - 70, 30, 58]]) {
        g.add(P(new THREE.ConeGeometry(r, ht, 7), 0x5c5a56, [x, top + ht / 2 - 14, z]), P(new THREE.ConeGeometry(r * 0.32, ht * 0.32, 7), 0xf2f2ee, [x, top + ht * 0.84 - 14, z]));
      }
      // the hearse they just unloaded him from, back doors open
      {
        const hs = -4.2, hy = h(hs), car = new THREE.Group();
        car.add(P(new THREE.BoxGeometry(1.9, 0.8, 4.8), 0x111114, [0, 0.7, 0]), P(new THREE.BoxGeometry(1.75, 0.85, 3.3), 0x1c1c20, [0, 1.5, 0.45]), P(new THREE.BoxGeometry(1.78, 0.5, 2.4), 0xd9d6cc, [0, 1.52, 0.75]), P(new THREE.BoxGeometry(1.8, 0.08, 0.6), 0x8a8a8a, [0, 0.38, -2.45]));
        for (const [x, z] of [[-0.95, 1.5], [0.95, 1.5], [-0.95, -1.5], [0.95, -1.5]]) car.add(P(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14), 0x0a0a0a, [x, 0.38, z], { r: [0, 0, PI / 2] }));
        for (const sx of [-1, 1]) car.add(P(new THREE.BoxGeometry(0.06, 0.8, 0.9), 0x1c1c20, [sx * 1.3, 1.45, 2.4], { r: [0, sx * 1.1, 0] }));
        for (const sx of [-1, 1]) car.add(P(new THREE.BoxGeometry(0.03, 0.06, 4.7), 0xc8c8c8, [sx * 0.96, 1.08, 0]), P(new THREE.BoxGeometry(0.03, 0.18, 0.7), 0xc8c8c8, [sx * 0.9, 1.52, 0.6], { r: [0, 0, 0] }));
        car.add(P(new THREE.BoxGeometry(1.5, 0.05, 2.6), 0x8a8a8a, [0, 1.95, 0.6]), P(new THREE.BoxGeometry(0.5, 0.25, 0.05), 0xf2f2ee, [0, 1.0, 2.41]), P(new THREE.TorusGeometry(0.25, 0.07, 6, 14), 0x2f5d38, [0, 1.3, -2.42]));
        car.position.set(-1.95, hy, -hs); car.rotation.x = Math.atan(slope[segOf(hs)]); g.add(car);
      }
      // a rest stop at the start of legs 2 and 3: a little shrine, a bench, a flag
      for (const c of CP.slice(1)) if (c > 0 && c < TOP) {
        const y = h(c), w = hw(c);
        g.add(P(new THREE.BoxGeometry(0.6, 1.4, 0.5), 0x8c8a84, [-w - 0.5, y + 0.7, -c]), P(new THREE.ConeGeometry(0.55, 0.5, 4), 0x4a4640, [-w - 0.5, y + 1.65, -c], { r: [0, PI / 4, 0] }), P(new THREE.BoxGeometry(0.06, 0.4, 0.06), 0x2a2a2a, [-w - 0.5, y + 2.1, -c]), P(new THREE.BoxGeometry(0.26, 0.06, 0.06), 0x2a2a2a, [-w - 0.5, y + 2.18, -c]), P(new THREE.BoxGeometry(0.3, 0.3, 0.06), 0xf2e6b0, [-w - 0.5, y + 0.85, -c + 0.27]));
        const yc = h(c + 1.2), th = pitch(c + 1.2);
        g.add(P(new THREE.BoxGeometry(2.6, 6, 3.2), 0x7c7972, [w + 1.25, yc - 2.98, -c - 1.2], { r: [th, 0, 0] }), P(new THREE.BoxGeometry(2.7, 0.12, 3.3), 0x9a968c, [w + 1.25, yc + 0.03, -c - 1.2], { r: [th, 0, 0] }));
        for (const z of [-0.2, -1.2, -2.2]) g.add(P(new THREE.BoxGeometry(0.1, 0.7, 0.1), 0x4a3523, [w + 2.45, h(c - z) + 0.35, -c + z]));
        g.add(P(new THREE.BoxGeometry(0.06, 0.06, 2.2), 0x6b4a2f, [w + 2.45, yc + 0.62, -c - 1.2], { r: [th, 0, 0] }));
        g.add(P(new THREE.BoxGeometry(0.08, 2.6, 0.08), 0x3a3028, [w + 0.4, h(c + 0.1) + 1.3, -c - 0.1]), P(new THREE.BoxGeometry(0.9, 0.55, 0.03), 0x1a1a1a, [w + 0.85, h(c + 0.1) + 2.3, -c - 0.1]));
        g.add(P(new THREE.BoxGeometry(0.38, 0.08, 1.2), 0x6b4a2f, [w + 1.7, yc + 0.45, -c - 1.2], { r: [th, 0, 0] }), P(new THREE.BoxGeometry(0.3, 0.42, 0.08), 0x4a3523, [w + 1.7, yc + 0.22, -c - 0.7]), P(new THREE.BoxGeometry(0.3, 0.42, 0.08), 0x4a3523, [w + 1.7, yc + 0.22, -c - 1.7]), P(new THREE.BoxGeometry(0.06, 0.4, 1.2), 0x6b4a2f, [w + 1.88, yc + 0.7, -c - 1.2], { r: [th, 0, 0] }));
      }
      // the grave: a dug hole, a dirt pile, a headstone, two shovels, and the family under umbrellas
      g.add(P(new THREE.BoxGeometry(1.3, 0.06, 2.6), 0x141210, [0, gy + 0.03, -gs]), P(new THREE.SphereGeometry(1, 10, 6, 0, PI * 2, 0, PI / 2), 0x4a3b2c, [1.9, gy, -gs], { s: [0.9, 0.55, 1.4] }));
      g.add(P(new THREE.BoxGeometry(1.2, 1.4, 0.26), 0x8c8a84, [0, gy + 0.7, -gs - 1.6]), P(new THREE.CylinderGeometry(0.6, 0.6, 0.26, 16, 1, false, 0, PI), 0x8c8a84, [0, gy + 1.4, -gs - 1.6], { r: [PI / 2, PI / 2, 0] }));
      for (const x of [2.2, 1.5]) g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), 0x5a4230, [x, gy + 0.9, -gs + 0.3], { r: [0.2, 0, x - 1.85] }), P(new THREE.BoxGeometry(0.25, 0.3, 0.04), 0x8a8a8a, [x - (x - 1.85) * 0.35, gy + 0.32, -gs + 0.2]));
      const mourner = (x, z, ry, veil) => { const m = new THREE.Group(); m.add(P(new THREE.CylinderGeometry(0.2, 0.3, 1.1, 10), 0x16161a, [0, 0.55, 0]), P(new THREE.SphereGeometry(0.16, 10, 8), 0xd8b093, [0, 1.28, 0]), P(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), 0x2a2a2a, [0.22, 1.35, 0]), P(new THREE.ConeGeometry(0.62, 0.32, 10), 0x0e0e10, [0.22, 1.85, 0])); if (veil) m.add(P(new THREE.ConeGeometry(0.22, 0.35, 10), 0x2a2a30, [0, 1.38, 0])); m.position.set(x, h(-z), z); m.rotation.y = ry; g.add(m); };
      for (const [x, ds, veil] of [[-2.6, -0.6, 1], [-2.9, 0.6, 0], [-2.4, 1.7, 0], [2.9, -1.2, 0], [3.1, 0.2, 0], [2.6, 1.5, 1]]) mourner(x, -gs - ds, x < 0 ? PI / 2 : -PI / 2, veil);
      bake(g, [], { shadows: true }); scene.add(g); g.children.forEach(m => { m.receiveShadow = true; });
      // the name on the headstone
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#1a1a1a'; x.textAlign = 'center'; x.font = '800 46px Oxanium, system-ui, sans-serif'; x.fillText('GRAMPA', 128, 56); x.font = '600 22px Georgia, serif'; x.fillText('finally at the top', 128, 96);
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const plate = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.1, 0.55)), keep(new THREE.MeshBasicMaterial({ map: tx, transparent: true }))); plate.position.set(0, gy + 0.95, -gs - 1.46); scene.add(plate);
      if (rich) {
        const propM = keep(new THREE.MeshStandardMaterial({ color: 0x8f8f8d, roughness: 0.9, flatShading: true }));
        const put = (file, sc, px, pz, ry = 0) => ctx.lib(`kenney-graveyard/${file}.glb`).then(m => { if (dead) return; m.traverse(o => { if (o.isMesh) o.material = propM; }); m.scale.setScalar(sc); m.position.set(px, h(-pz), pz); m.rotation.y = ry; scene.add(m); }).catch(() => { });
        put('pine-crooked', 1.8, -4.2, -gs + 0.5); put('gravestone-cross', 2.4, -2.2, -gs - 2.5); put('gravestone-round', 2.4, 2.4, -gs - 2.6, 0.3); put('iron-fence', 2.4, -1.2, -gs - 3.6); put('iron-fence', 2.4, 1.2, -gs - 3.6); put('lantern-candle', 2.2, -3.4, -gs - 2.4);
      }
    }
    // ----- the rope bridge: its own mesh, so it can sway with the coffin -----
    let bridge = null;
    if (bridgeS != null) {
      const g = new THREE.Group(), mid = bridgeS + SEG / 2, my = h(mid);
      for (let s = bridgeS - 0.2; s < bridgeS + SEG + 0.2; s += 0.42) g.add(P(new THREE.BoxGeometry(BRIDGE * 2 + 0.3, 0.07, 0.34), rnd() < 0.15 ? 0x5a4636 : 0x7a5e44, [(rnd() - 0.5) * 0.06, h(s) - my - 0.04, -(s - mid)], { r: [0, (rnd() - 0.5) * 0.06, 0] }));
      for (const sx of [-1, 1]) {
        const len = Math.hypot(SEG, slope[segOf(mid)] * SEG) + 0.6;
        g.add(P(new THREE.CylinderGeometry(0.03, 0.03, len, 5), 0xb8a888, [sx * (BRIDGE + 0.12), 0.85, 0], { r: [PI / 2 - pitch(mid), 0, 0] }), P(new THREE.CylinderGeometry(0.025, 0.025, len, 5), 0xb8a888, [sx * (BRIDGE + 0.12), 0.05, 0], { r: [PI / 2 - pitch(mid), 0, 0] }));
        for (const e of [-1, 1]) g.add(P(new THREE.CylinderGeometry(0.1, 0.12, 1.5, 7), 0x4a3523, [sx * (BRIDGE + 0.15), 0.5 + e * -0.25, e * (SEG / 2 + 0.2)]));
        for (let s = bridgeS + 1; s < bridgeS + SEG; s += 1.2) g.add(P(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4), 0xb8a888, [sx * (BRIDGE + 0.12), h(s) - my + 0.43, -(s - mid)]));
      }
      bake(g, [], { shadows: true }); g.position.set(0, my, -mid); scene.add(g); bridge = g;
    }

    ash(scene);

    // ----- the coffin (lid apart, so it can fly off), grampa's arm (flops out when he tips), and grampa -----
    const CL = Math.max(2.0, Math.max(1, Math.floor(n / 2)) * 0.8 + 0.5);
    const coffin = new THREE.Group(), box = new THREE.Group(), lid = new THREE.Group(); coffin.add(box, lid); scene.add(coffin);
    box.add(P(new THREE.BoxGeometry(0.72, 0.46, CL), 0x5a3a24, [0, 0, 0]), P(new THREE.BoxGeometry(0.76, 0.06, CL + 0.04), 0x2a1a10, [0, -0.2, 0]));
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) box.add(P(new THREE.BoxGeometry(0.05, 0.05, 0.32), 0xd8b24a, [sx * 0.4, 0.02, (i - 1) * CL * 0.32]));
    lid.add(P(new THREE.BoxGeometry(0.78, 0.12, CL + 0.06), 0x6e4a2e, [0, 0.29, 0]), P(new THREE.BoxGeometry(0.6, 0.05, CL - 0.2), 0x7a5536, [0, 0.36, 0]), P(new THREE.TorusGeometry(0.17, 0.065, 6, 14), 0xc4202c, [0, 0.42, -CL * 0.22], { r: [PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.24, 0.3, 0.03), 0xd8b24a, [0, 0.45, CL * 0.18], { r: [-1.2, 0, 0] }), P(new THREE.BoxGeometry(0.18, 0.22, 0.035), 0xd8c8b0, [0, 0.455, CL * 0.18], { r: [-1.2, 0, 0] }));
    bake(box, [], { shadows: true }); bake(lid, [], { shadows: true });
    const arm = new THREE.Group(), armIn = bake(Gp(P(new THREE.BoxGeometry(0.11, 0.48, 0.11), 0x2b2b30, [0, -0.24, 0]), P(new THREE.BoxGeometry(0.12, 0.05, 0.12), 0xf4f4f4, [0, -0.47, 0]), P(new THREE.SphereGeometry(0.075, 8, 6), 0xd8b093, [0, -0.55, 0])), [], { shadows: false });
    arm.add(armIn); arm.position.set(0.4, 0.2, CL * 0.08); arm.visible = false; coffin.add(arm);
    const gramps = bake(Gp(P(new THREE.BoxGeometry(0.44, 0.24, 1.0), 0x2b2b30, [0, 0, 0]), P(new THREE.BoxGeometry(0.12, 0.2, 0.08), 0xf4f4f4, [0, 0.02, -0.46]), P(new THREE.SphereGeometry(0.17, 12, 9), 0xd8b093, [0, 0.02, -0.66]), P(new THREE.SphereGeometry(0.18, 10, 6, 0, PI * 2, 0, PI / 2), 0xf4f4f4, [0, 0.04, -0.72], { r: [-1.3, 0, 0] }), P(new THREE.BoxGeometry(0.4, 0.04, 0.02), 0xf4f4f4, [0, 0.1, -0.77]), P(new THREE.BoxGeometry(0.15, 0.16, 0.6), 0x2b2b30, [-0.11, -0.02, 0.75]), P(new THREE.BoxGeometry(0.15, 0.16, 0.6), 0x2b2b30, [0.11, -0.02, 0.75]), P(new THREE.BoxGeometry(0.16, 0.14, 0.22), 0x111111, [-0.11, 0, 1.1]), P(new THREE.BoxGeometry(0.16, 0.14, 0.22), 0x111111, [0.11, 0, 1.1]), P(new THREE.SphereGeometry(0.07, 8, 6), 0xd8b093, [0, 0.14, -0.12]), P(new THREE.BoxGeometry(0.06, 0.12, 0.02), 0xc01f2a, [0, 0.13, -0.32])), [], { shadows: true });
    gramps.visible = false; scene.add(gramps);

    // ----- the pastor: walks ahead reading from his book. Rocks and goats flatten him; he always gets back up -----
    const pastor = { g: new THREE.Group(), body: null, down: -3, x: 0, s: 0, hits: 0 };
    pastor.body = bake(Gp(P(new THREE.CylinderGeometry(0.16, 0.36, 1.25, 12), 0x121214, [0, 0.62, 0]), P(new THREE.BoxGeometry(0.14, 0.05, 0.05), 0xf4f4f4, [0, 1.25, 0.12]), P(new THREE.SphereGeometry(0.16, 12, 9), 0xd8b093, [0, 1.42, 0]), P(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 14), 0x0c0c0c, [0, 1.56, 0]), P(new THREE.CylinderGeometry(0.13, 0.15, 0.18, 12), 0x0c0c0c, [0, 1.65, 0]), P(new THREE.BoxGeometry(0.26, 0.05, 0.2), 0x2a1a10, [0, 1.0, 0.26], { r: [0.5, 0, 0] }), P(new THREE.BoxGeometry(0.22, 0.012, 0.17), 0xf2efe6, [0, 1.03, 0.255], { r: [0.5, 0, 0] })), [], { shadows: true });
    pastor.g.add(ash(pastor.body)); scene.add(pastor.g);

    // ----- goats: they wander across the goat pass and headbutt whoever is in the way -----
    const goatMesh = () => bake(Gp(P(new THREE.BoxGeometry(0.34, 0.3, 0.66), 0xe8e4da, [0, 0.56, 0]), P(new THREE.BoxGeometry(0.2, 0.22, 0.3), 0xe8e4da, [0, 0.78, 0.42]), P(new THREE.ConeGeometry(0.035, 0.12, 5), 0xd8d2c4, [0, 0.62, 0.53]), ...[-1, 1].map(s => P(new THREE.ConeGeometry(0.035, 0.24, 5), 0x6a6458, [s * 0.07, 0.96, 0.36], { r: [-0.6, 0, s * 0.3] })), ...[-1, 1].map(s => P(new THREE.BoxGeometry(0.1, 0.04, 0.06), 0xd8d2c4, [s * 0.15, 0.84, 0.4])), P(new THREE.SphereGeometry(0.03, 6, 5), 0x111111, [-0.08, 0.82, 0.56]), P(new THREE.SphereGeometry(0.03, 6, 5), 0x111111, [0.08, 0.82, 0.56]), ...[[-0.11, 0.24], [0.11, 0.24], [-0.11, -0.24], [0.11, -0.24]].map(([x, z]) => P(new THREE.BoxGeometry(0.07, 0.42, 0.07), 0xcfc9bc, [x, 0.21, z])), P(new THREE.BoxGeometry(0.06, 0.12, 0.05), 0xe8e4da, [0, 0.72, -0.34], { r: [0.6, 0, 0] })), [], { shadows: true });
    const goats = [0, 1].map(() => { const g = new THREE.Group(); g.add(ash(goatMesh())); const t = ctx.nameTag('MEEEH', '#F2F0EA', { scale: 0.7 }); t.position.y = 1.35; g.add(t); g.visible = false; scene.add(g); return { g, on: false, s: 0, x: 0, dir: 1, v: 1.5, hit: new Set(), bump: 0 }; });

    // ----- rocks (stone below the snow line, ice above), their shadows on the ground, and the snow -----
    const rockG = keep(new THREE.DodecahedronGeometry(1, 0)), rockM = keep(new THREE.MeshStandardMaterial({ color: 0x595959, roughness: 0.95, flatShading: true })), iceM = keep(new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.6, flatShading: true }));
    { const d = new THREE.Mesh(rockG, rockM); d.visible = false; d.castShadow = L.sh; scene.add(d); } // (a hidden rock from the start, so the falling rocks' shader is made as the game comes up, not at the first fall)
    const blobs = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 14)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })), 16); blobs.count = 0; blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
    const SNOW = 450, snowPos = new Float32Array(SNOW * 3); for (let i = 0; i < SNOW; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 26; snowPos[i * 3 + 1] = Math.random() * 12; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 26; }
    const snowG = keep(new THREE.BufferGeometry()); snowG.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowM = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0, depthWrite: false })), snow = new THREE.Points(snowG, snowM); snow.frustumCulled = false; snow.visible = false; scene.add(snow);

    const PUFF = 90, pPos = new Float32Array(PUFF * 3).fill(-999), pCol = new Float32Array(PUFF * 4), pVel = new Float32Array(PUFF * 3), pLife = new Float32Array(PUFF), pMax = new Float32Array(PUFF).fill(1); let pNext = 0;
    const puffG = keep(new THREE.BufferGeometry()); puffG.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); puffG.setAttribute('color', new THREE.BufferAttribute(pCol, 4));
    const puffTx = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.6, '#fffa'); gr.addColorStop(1, '#fff0'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return keep(new THREE.CanvasTexture(c)); })();
    const puffs = new THREE.Points(puffG, keep(new THREE.PointsMaterial({ size: 0.42, map: puffTx, vertexColors: true, transparent: true, depthWrite: false }))); puffs.frustumCulled = false; scene.add(puffs);
    const PC = new THREE.Color();
    function puff(x, y, z, k = 8, col = 0xb8b2a6, up = 1.4, sp = 1.6) {
      PC.setHex(col); PC.setScalar(PC.r * 0.2126 + PC.g * 0.7152 + PC.b * 0.0722);
      for (let j = 0; j < k; j++) { const i = pNext; pNext = (pNext + 1) % PUFF; pPos[i * 3] = x + (Math.random() - 0.5) * 0.3; pPos[i * 3 + 1] = y + Math.random() * 0.2; pPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.3; const a = Math.random() * PI * 2, v = sp * (0.4 + Math.random() * 0.6); pVel[i * 3] = Math.cos(a) * v; pVel[i * 3 + 1] = up * (0.5 + Math.random()); pVel[i * 3 + 2] = Math.sin(a) * v; pMax[i] = pLife[i] = 0.5 + Math.random() * 0.5; pCol[i * 4] = PC.r; pCol[i * 4 + 1] = PC.g; pCol[i * 4 + 2] = PC.b; }
    }
    const dirt = s => s >= CP[2] - 3 && s > 0 ? 0xf4f6f8 : 0xb8b2a6;
    let shakeT = 0, shakeA = 0; const shake = (secs, amp) => { if (amp >= shakeA * (shakeT > 0 ? 1 : 0)) { shakeT = secs; shakeA = amp; } };

    // ----- crows: three of them circle over the procession the whole way up -----
    // a crow from below: body and head, a fanned tail, two wings whose tips rise and fall (the flap is a scale on y)
    const crowV = [];
    { const tri = (a, b, c) => crowV.push(...a, ...b, ...c);
      tri([0, 0, 0.3], [-0.07, 0, 0.05], [0.07, 0, 0.05]); tri([-0.07, 0, 0.05], [0, 0, -0.2], [0.07, 0, 0.05]); tri([0, 0, -0.15], [-0.14, 0, -0.42], [0.14, 0, -0.42]);
      for (const sx of [-1, 1]) { const w = (x, y, z) => [sx * x, y, z]; tri(w(0.05, 0, 0.1), w(0.45, 0.12, 0.08), w(0.05, 0, -0.12)); tri(w(0.45, 0.12, 0.08), w(0.9, 0.3, -0.1), w(0.35, 0.1, -0.14)); tri(w(0.05, 0, -0.12), w(0.45, 0.12, 0.08), w(0.35, 0.1, -0.14)); } }
    const crowG = keep(new THREE.BufferGeometry()); crowG.setAttribute('position', new THREE.Float32BufferAttribute(crowV, 3));
    const crows = new THREE.InstancedMesh(crowG, keep(new THREE.MeshBasicMaterial({ color: 0x101010, side: THREE.DoubleSide })), 3); crows.frustumCulled = false; scene.add(crows);
    const CR = [0, 1, 2].map(i => ({ a: i * 2.1, r: 4 + i * 1.6, y: 7 + i * 1.3, w: 0.35 + i * 0.08, f: Math.random() * 6 }));

    // ----- the pallbearers: a fixed formation round the coffin -----
    const half = Math.max(1, Math.floor(n / 2)), tail = n % 2 === 1 && n > 1, rows = half;
    // the places round the coffin; at every rest stop the crew swaps shoulders, so nobody leads into the rocks all the way up
    const SLOTS = players.map((_, i) => {
      const isTail = tail && i === n - 1, row = Math.floor(i / 2), side = isTail ? 0 : (i % 2 ? 1 : -1);
      const off = isTail ? CL / 2 + 0.4 : (half - 1) / 2 * 0.8 - row * 0.8; // along the path: + is uphill
      const role = isTail ? 'THE HEAD END' : `${rows === 1 ? '' : row === 0 ? 'FRONT ' : row === rows - 1 ? 'BACK ' : 'MIDDLE '}${side < 0 ? 'LEFT' : 'RIGHT'}`;
      return { side, off, role, lat: side * SIDE };
    });
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.95 }); tag.position.y = ch.height + 0.26; ch.root.add(tag);
      return { seat, ch, tag, ...SLOTS[i], lx: 0, fwd: 0, px: 0, py: 0, pz: 0, x: 0, slipT: 0, fallT: 0, plant: 0, cool: 0, hitCd: 0, slips: 0, saves: 0, hits: 0, goats: 0, pushT: 0, label: 0, bot: { t: 0, x: 0, y: 0.9, dig: -1 } };
    });
    const stickScreen = f => ctx.screen(f.seat, { kind: 'stick', hint: `${f.role}: UP climbs, lean steers`, buttons: [{ label: 'DIG IN', sub: 'when your phone buzzes' }] });
    const swap = k => { const step = n > 2 ? 3 : 1; F.forEach((f, i) => Object.assign(f, SLOTS[(i + k * step) % n])); for (const f of F) { stickScreen(f); ctx.status(f.seat, { msg: `Swap shoulders: you carry ${f.role}` }); } };

    // ----- the HUD: a funeral programme, the GRAMPA-O-METER, the leg, the altitude with its rest stops, the pastor -----
    hud.innerHTML = `<div class="pb-film"></div><div class="pb-card">IN LOVING MEMORY<b>GRAMPA</b><i>carried by his favourite idiots</i></div><div class="pb-leg"></div>
      <div class="pb-meter"><h4>GRAMPA-O-METER</h4><div class="pb-bar"><div class="pb-bub"></div></div><div class="pb-lean"><i></i></div><div class="pb-tip"></div></div><div class="pb-warn"></div>
      <div class="pb-clock"><span>4:00</span><small>TO THE GRAVE</small></div><div class="pb-alt">${CP.slice(1).filter(c => c > 0 && c < TOP).map(c => `<i style="bottom:${(c / TOP * 100).toFixed(1)}%"></i>`).join('')}<b></b><span></span></div><div class="pb-drops"></div><div class="pb-say"></div>${F.map(() => '<div class="pb-dig"></div>').join('')}<div class="pb-eulogy"></div>`;
    const el = { lean: hud.querySelector('.pb-lean i'), bub: hud.querySelector('.pb-bub'), tip: hud.querySelector('.pb-tip'), warn: hud.querySelector('.pb-warn'), leg: hud.querySelector('.pb-leg'), clock: hud.querySelector('.pb-clock'), clockT: hud.querySelector('.pb-clock span'), alt: hud.querySelector('.pb-alt b'), altT: hud.querySelector('.pb-alt span'), drops: hud.querySelector('.pb-drops'), say: hud.querySelector('.pb-say'), dig: [...hud.querySelectorAll('.pb-dig')], eulogy: hud.querySelector('.pb-eulogy') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); sayT = 3.2; };
    const label = (f, cls, text, secs = 0) => { const e = el.dig[F.indexOf(f)]; e.className = 'pb-dig ' + cls; e.textContent = text; f.label = secs; };
    let warnT = 0, warnTxt = ''; const warn = (t, secs) => { warnTxt = t; warnT = secs; };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

    // ================= physics: the path's ramps and walls, the rocks, the coffin =================
    let ph = null, R = null, coffinB = null, grampsB = null;
    const rocks = [];
    createPhysics({ gravity: -16 }).then(p => {
      if (dead) { p.world.free(); return; } ph = p; R = p.RAPIER;
      for (let j = 0; j < NS; j++) {
        const sa = S0 + j * SEG, th = Math.atan(slope[j]), len = Math.hypot(SEG, slope[j] * SEG) + 0.4, ym = (H[j] + H[j + 1]) / 2, zm = -(sa + SEG / 2);
        const nY = Math.cos(th), nZ = Math.sin(th);
        ph.staticBox({ size: [HALF * 2 + 2, 1, len], pos: [0, ym - 0.5 * nY, zm - 0.5 * nZ], rot: [th, 0, 0], friction: 0.3 });
        for (const sx of [-1, 1]) ph.staticBox({ size: [0.8, 3, len], pos: [sx * (HW[j] + 0.4), ym + 1.5 * nY, zm + 1.5 * nZ], rot: [th, 0, 0], friction: 0.3 });
      }
      coffinB = ph.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, h(0) + LIFT, 0).setCcdEnabled(true));
      ph.world.createCollider(R.ColliderDesc.cuboid(0.38, 0.3, CL / 2).setMass(40).setFriction(0.15).setRestitution(0.15), coffinB);
      ph.link(coffinB, coffin);
    }).catch(e => console.warn('pallbearers physics', e));

    function spawnRock(lat, s0, r, vx = 0) {
      if (!ph) return null;
      if (rocks.length >= 14) killRock(rocks[0]);
      s0 = Math.min(s0 ?? S + 24 + rnd() * 8, TOP - 1.5); const w = hw(s0) - 0.6; lat = clamp(lat ?? (rnd() * 2 - 1) * w, -w, w); r = r ?? (rnd() < 0.15 ? 0.85 : 0.35 + rnd() * 0.3);
      const m = new THREE.Mesh(rockG, s0 >= CP[2] ? iceM : rockM); m.scale.setScalar(r); m.castShadow = L.sh; scene.add(m);
      const body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(lat, h(s0) + r + 0.4, -s0).setLinvel(vx, 0, 2.5 + rnd() * 2).setAngvel({ x: 3, y: 0, z: 0 }).setCcdEnabled(true));
      ph.world.createCollider(R.ColliderDesc.ball(r).setDensity(2.5).setFriction(0.7).setRestitution(0.3), body);
      ph.link(body, m); const k = { m, body, r, age: 0, hit: new Set() }; rocks.push(k); return k;
    }
    function killRock(k) { const i = rocks.indexOf(k); if (i >= 0) rocks.splice(i, 1); scene.remove(k.m); if (ph) ph.remove(k.body); }

    // ================= the climb =================
    let sink = 0, T = 0, phase = 'intro', pt = ctx.test ? 1 : 4, S = 0, LAT = 0, tilt = 0, tiltV = 0, drops = 0, nextRock = 5, slides = [], camS = -9, camL = 0, camUp = 3.45, camBack = 7.3, lowT = 0, clock = CLOCK, push = 0, said = {}, dropSign = 1, leg = 0, made = false;
    const wind = { t: 8 + Math.random() * 3, warn: 0, blow: 0, dir: 1 }, shift = { t: 14 + Math.random() * 6, warn: 0, dir: 1 }, goatT = { t: 3 };
    const G = {
      scene, camera, done: false, results: [], headline: '', F, rocks, goats, pastor, TOP, CP, def: null,
      get phase() { return phase; }, get s() { return S; }, set s(v) { S = v; }, get lat() { return LAT; }, get tilt() { return tilt; }, set tilt(v) { tilt = v; }, get drops() { return drops; }, get push() { return push; }, get ready() { return !!ph; }, get clock() { return clock; }, get leg() { return leg; },
      get wind() { return wind; }, get shift() { return shift; }, get bridgeS() { return bridgeS; }, hw: s => hw(s ?? S),
      slip: i => startSlip(F[i]), rock: (lat, s0, r) => spawnRock(lat, s0, r), coffinZ: () => coffinB ? coffinB.translation().z : 0,
      goat: (s, dir) => spawnGoat(s, dir), gust: dir => { wind.dir = dir || 1; wind.warn = 0.01; wind.blow = 0; }, roll: dir => { shift.dir = dir || 1; shift.warn = 0.01; },
    };
    for (const f of F) { stickScreen(f); ctx.status(f.seat, { msg: `You carry ${f.role}` }); }
    say('Lift on three.'); ctx.banner('PALLBEARERS', 'lift on three', ctx.test ? 0.8 : 3);

    const latMax = () => Math.min(hw(S - CL / 2 - 0.6), hw(S), hw(S + CL / 2 + 0.6)) - 0.95, latSoon = () => Math.min(latMax(), hw(S + CL / 2 + 1.8) - 0.95);
    function startSlip(f) {
      if (!f || phase !== 'climb' || f.slipT > 0 || f.fallT > 0) return;
      if (f.plant > 0) { f.saves++; label(f, 'ok', 'DUG IN', 0.8); return; } // already dug in: nothing happens
      f.slipT = 1.3; f.bot.dig = Math.random() < 0.75 ? 0.3 + Math.random() * 0.8 : 9;
      label(f, 'on', 'DIG IN!'); ctx.vibrate(f.seat, 350); ctx.status(f.seat, { msg: 'SLIPPING! DIG IN!' }); ctx.tone({ type: 'square', f0: 700, f1: 900, dur: 0.1, vol: 0.05 });
    }
    function slipped(f, why) {
      f.slipT = 0; f.fallT = 0.9; f.slips++; ctx.vibrate(f.seat, 200); snd('pb-slip', 'thud', 0.7, 0.8 + Math.random() * 0.3);
      { const fs = -f.pz, pk = patchAt(fs, f.px); puff(f.px, f.py + 0.1, f.pz, why === 'slip' ? 7 : 10, pk && pk.kind === 'mud' ? 0x5a4a3a : pk && pk.kind === 'ice' ? 0xf4f6f8 : dirt(fs), why === 'slip' ? 1 : 1.6); }
      const side = f.side || (Math.random() < 0.5 ? -1 : 1); tiltV += side * (why === 'slip' ? 1.25 : 1.6); tilt += side * 0.12;
      label(f, 'bad', why === 'rock' ? 'OOF' : why === 'goat' ? 'BAAA' : 'SLIPPED', 1); ctx.status(f.seat, { msg: why === 'goat' ? 'Goated. That is a sip.' : 'Slipped. That is a sip.' });
      if (why === 'goat') say(pickOf(SAY.goat(f.seat.name))); else if (Math.random() < 0.6) say(pickOf(why === 'rock' ? SAY.hit(f.seat.name) : SAY.slip(f.seat.name)));
    }
    function knockPastor() { if (pastor.down > -3) return; pastor.down = 1.8; pastor.hits++; snd('pb-thud', 'thud', 0.5, 1.3); if (Math.random() < 0.7) say(pickOf(SAY.down)); }
    function spawnGoat(s, dir) {
      const g = goats.find(x => !x.on); if (!g) return null; dir = dir || (Math.random() < 0.5 ? 1 : -1);
      Object.assign(g, { on: true, s: s ?? S + 7 + Math.random() * 3, dir, v: 1.2 + Math.random() * 0.6, bump: 0 }); g.x = -dir * (hw(g.s) + 0.6); g.hit.clear(); g.g.visible = true;
      ctx.tone({ type: 'triangle', f0: 520, f1: 380, dur: 0.35, vol: 0.06 }); if (Math.random() < 0.6) say(pickOf(SAY.goatSee)); return g;
    }
    function reachLeg(k) {
      leg = k; const L_ = LEGS[k]; ctx.banner(`LEG ${k + 1}: ${L_.name}`, k ? `rest stop: +${REST} seconds · swap shoulders` : L_.sub, ctx.test ? 1 : 2.6);
      if (k) { clock += REST; snd('pb-bell', 'ding', 0.7); say(k === 1 ? 'Rest stop. Swap shoulders. Thirty seconds. Fifteen. Keep moving.' : 'Swap shoulders. The summit. It gets cold up here. He does not mind.'); swap(k); }
    }
    function dropIt() {
      phase = 'drop'; pt = ctx.test ? 2 : 3.4; drops++; dropSign = Math.sign(tilt) || 1; shift.warn = 0; wind.warn = wind.blow = 0;
      ctx.banner('GRAMPA IS LOOSE', 'everybody drinks', ctx.test ? 1 : 2.4); say(pickOf(SAY.slide)); snd('pb-thud', 'thud', 1, 0.6);
      ctx.tone({ type: 'sawtooth', f0: 300, f1: 70, dur: 1.1, vol: 0.12 }); shake(0.7, 0.18); puff(LAT, h(S) + 0.3, -S, 20, dirt(S), 1.8, 2.4); for (const f of F) { ctx.vibrate(f.seat, 500); f.slipT = 0; label(f, '', '', 0); ctx.status(f.seat, { msg: 'He is sliding! Run!' }); }
      lid.visible = false; arm.visible = false;
      if (coffinB) {
        coffinB.setBodyType(R.RigidBodyType.Dynamic, true); coffinB.setLinvel({ x: dropSign * 1.4, y: 2.2, z: 4.5 }, true); coffinB.setAngvel({ x: 0, y: dropSign * 0.8, z: -dropSign * 2.5 }, true);
        const t = coffinB.translation();
        grampsB = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(t.x + dropSign * 0.2, t.y + 0.6, t.z).setLinvel(dropSign * 2.2, 3.4, 5.5).setAngvel({ x: 2, y: 1, z: dropSign * 3 }).setCcdEnabled(true));
        ph.world.createCollider(R.ColliderDesc.cuboid(0.22, 0.14, 0.75).setMass(8).setFriction(0.05).setRestitution(0.2), grampsB); ph.link(grampsB, gramps); gramps.visible = true;
      }
    }
    function pickUp() {
      // the crew catches up to wherever he stopped: never past the last rest stop, never further back than 18, always at least 3 lost
      const t = coffinB ? coffinB.translation() : { x: LAT, z: -S }, rest = CP[legOf(S)];
      S = clamp(-t.z, Math.max(0, rest, S - 18), Math.max(0, rest, S - 3)); LAT = clamp(t.x, -latMax(), latMax()); tilt = 0; tiltV = 0;
      if (coffinB) { coffinB.setBodyType(R.RigidBodyType.KinematicPositionBased, true); coffinB.setLinvel({ x: 0, y: 0, z: 0 }, true); coffinB.setAngvel({ x: 0, y: 0, z: 0 }, true); coffinB.setTranslation({ x: LAT, y: h(S) + LIFT, z: -S }, true); }
      if (grampsB) { ph.remove(grampsB); grampsB = null; } gramps.visible = false; lid.visible = true;
      phase = 'regroup'; pt = ctx.test ? 0.6 : 1.6; ctx.banner('PICK HIM UP', `${drops} drop${drops > 1 ? 's' : ''} so far`, ctx.test ? 0.6 : 1.6);
      for (const f of F) ctx.status(f.seat, { msg: 'Back under him' });
    }
    // ----- the end: awards for the eulogy, one each, the best first -----
    function awards() {
      const out = new Map(), give = (title, f, line) => { if (f && !out.has(f)) out.set(f, { title, line }); };
      const by = (key, dir = -1) => [...F].sort((a, b) => dir * (key(a) - key(b)))[0];
      if (made) give('STEADIEST PALLBEARER', [...F].sort((a, b) => (a.slips - b.slips) || (b.saves - a.saves))[0], 'carried him like family');
      const slipper = by(f => f.slips); if (slipper.slips > 0) give('BUTTERFINGERS', slipper, `slipped ${slipper.slips} time${slipper.slips > 1 ? 's' : ''}`);
      const goated = by(f => f.goats); if (goated.goats > 0) give('GOAT BAIT', goated, 'the goats knew his name');
      const magnet = by(f => f.hits); if (magnet.hits > 0) give('ROCK MAGNET', magnet, `hit by ${magnet.hits} rock${magnet.hits > 1 ? 's' : ''}`);
      const solid = by(f => f.saves); if (solid.saves > 0) give('ROCK SOLID', solid, `dug in ${solid.saves} time${solid.saves > 1 ? 's' : ''}`);
      if (F.length > 1) { const lazy = by(f => f.pushT, 1); give('DEAD WEIGHT', lazy, 'grampa did more pushing'); }
      return out;
    }
    function finish(ok) {
      made = ok; phase = 'over'; pt = ctx.test ? 1.5 : made ? 9 : 6; shift.warn = 0; wind.warn = wind.blow = 0; arm.visible = false; hud.classList.add('pb-end');
      for (const f of F) { f.slipT = 0; label(f, '', '', 0); }
      const aw = awards(), best = made ? [...aw].find(([, a]) => a.title === 'STEADIEST PALLBEARER')?.[0] : null;
      G.results = F.map(f => ({ id: f.seat.uid, take: f.slips + drops + (made ? 1 : 2), give: f === best ? 2 : 0, win: made, note: aw.has(f) ? aw.get(f).title : `${f.slips} slip${f.slips === 1 ? '' : 's'} · ${f.saves} dug in` }));
      G.headline = made ? (drops ? `Grampa made it to the top. Eventually. (${drops} drop${drops > 1 ? 's' : ''})` : 'Grampa made it to the top without a single drop') : 'Grampa is buried halfway up a mountain';
      if (made) { ctx.banner('HE MADE IT', 'lower him in', ctx.test ? 1 : 3); say(SAY.top); snd('pb-top', 'ding', 0.9); } else { ctx.banner('OUT OF TIME', 'everybody drinks 2', pt); say(SAY.late); }
      el.eulogy.innerHTML = `<h3>${made ? 'A FEW WORDS' : 'HERE LIES GRAMPA'}</h3><p>${made ? 'Carried to the top by' : 'Almost carried to the top by'}</p>${F.map(f => `<div><b style="color:${ctx.color(f.seat)}">${esc(f.seat.name)}</b>${aw.has(f) ? `<em>${aw.get(f).title}</em><small>${aw.get(f).line}</small>` : `<small>${f.slips} slip${f.slips === 1 ? '' : 's'}, ${f.saves} dug in</small>`}</div>`).join('')}<p class="foot">${drops ? `Dropped ${drops} time${drops > 1 ? 's' : ''}. ` : 'Never dropped. '}${pastor.hits ? `The pastor went down ${pastor.hits} time${pastor.hits > 1 ? 's' : ''}.` : 'The pastor survived.'}</p>`;
      setTimeout(() => { if (!dead) el.eulogy.classList.add('on'); }, ctx.test ? 200 : made ? 3200 : 1500);
      for (const f of F) { ctx.screen(f.seat, { kind: 'wait', title: made ? 'He made it' : 'Out of time', body: aw.has(f) ? `${aw.get(f).title}: ${aw.get(f).line}.` : made ? 'Toast to grampa.' : 'He is buried right here now.' }); }
    }
    // a bot: pushes up, steers away from rocks it can see, leans against the tilt, the wind and grampa, waits for goats, digs in (usually)
    function bot(f, dt) {
      const b = f.bot; b.t -= dt;
      if (b.t <= 0) {
        b.t = 0.25 + Math.random() * 0.3; let want = -tilt * 1.4;
        if (wind.warn > 0 || wind.blow > 0) want -= wind.dir * 0.9;
        if (shift.warn > 0) want -= shift.dir * 0.8;
        const lm = latMax();
        for (const k of rocks) { const t = k.body.translation(), ks = -t.z, v = k.body.linvel(); if (ks > S - 0.5 && ks < S + 18 && v.z > 0.5 && Math.abs(t.x - LAT) < 1.3 + k.r) { let d = t.x > LAT ? -1 : 1; if (d * LAT > lm - 0.6) d = -d; want = d; } }
        const p = patchAt(S + 3, LAT + f.lat); if (p && !rocks.length) want += (p.l0 + p.l1) / 2 > LAT ? -0.6 : 0.6;
        const goat = goats.find(g => g.on && g.s > S && g.s < S + 4.5 && Math.abs(g.x) < hw(g.s));
        b.x = clamp(want + (Math.random() - 0.5) * 0.3, -1, 1); b.y = goat ? 0 : 0.75 + Math.random() * 0.25;
      }
      let press = false; if (f.slipT > 0) { b.dig -= dt; if (b.dig <= 0 && b.dig > -1) { press = true; b.dig = -5; } }
      return { x: b.x, y: b.y, press };
    }

    const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M4 = new THREE.Matrix4(), QB = new THREE.Quaternion(), SC = new THREE.Vector3(), EB = new THREE.Euler();
    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('on');
      const climbing = phase === 'climb';
      if (phase === 'intro' && pt <= 0 && ph) { phase = 'climb'; ctx.banner('LIFT', LEGS[0].name.toLowerCase(), 1.2); say(pickOf(SAY.start)); ctx.sfx('ding'); for (const f of F) ctx.status(f.seat, { msg: 'Climb. Together.' }); }
      else if (phase === 'drop') { const v = coffinB ? coffinB.linvel() : { x: 0, y: 0, z: 0 }; if (pt <= 0 || (pt < (ctx.test ? 1.4 : 2.4) && Math.hypot(v.x, v.z) < 0.4)) pickUp(); }
      else if (phase === 'regroup' && pt <= 0) phase = 'climb';
      else if (phase === 'over' && pt <= 0) G.done = true;
      if (climbing || phase === 'regroup' || phase === 'drop') { clock -= dt; if (clock <= 0 && phase !== 'drop') { clock = 0; finish(false); } }

      // ----- the crew's sticks -----
      let sx = 0, sy = 0, live = 0;
      for (const f of F) {
        const k = ctx.ctl(f.seat), b = f.seat.bot && climbing ? bot(f, dt) : null, x = b ? b.x : k.x, y = b ? b.y : k.y, press = b ? b.press : k.pressed(0);
        f.cool -= dt; f.plant -= dt; f.hitCd -= dt; if (f.label > 0 && (f.label -= dt) <= 0) label(f, '', '');
        if (press && climbing && f.fallT <= 0) {
          if (f.slipT > 0) { f.slipT = 0; f.saves++; f.plant = 0.4; label(f, 'ok', 'DUG IN', 0.8); ctx.status(f.seat, { msg: 'Dug in. Nice.' }); ctx.tone({ type: 'triangle', f0: 400, f1: 600, dur: 0.1, vol: 0.06 }); tilt *= 0.9; if (Math.random() < 0.3) say(pickOf(SAY.save(f.seat.name))); }
          else if (f.cool <= 0) { f.plant = 0.5; f.cool = 0.9; f.ch.st.squash = 0.8; puff(f.px, f.py + 0.05, f.pz, 5, dirt(-f.pz), 0.6, 1.3); snd('pb-thud', 'thud', 0.25, 1.7); }
        }
        if (f.slipT > 0 && (f.slipT -= dt) <= 0) slipped(f, 'slip');
        if (f.fallT > 0) f.fallT -= dt;
        const busy = f.slipT > 0 || f.fallT > 0 || f.plant > 0;
        if (!busy) { sx += x; sy += Math.max(0, y); } live++;
        if (climbing) f.pushT += Math.max(0, y) * dt;
        f.x = x; f.lx += ((busy ? 0 : x) - f.lx) * Math.min(1, dt * 16); f.fwd += ((busy ? 0 : Math.max(0, y)) - f.fwd) * Math.min(1, dt * 14);
      }
      push = live ? sy / live : 0;
      const lean = live ? sx / live : 0;

      if (climbing) {
        // forward: the march goes on by itself, slowly; everyone pushing makes it a climb. A tipping coffin is slower.
        const sp = SPEED * (0.32 + 0.68 * push) * (1 - 0.35 * Math.abs(tilt));
        S = Math.min(TOP, S + sp * dt);
        // wind (the summit): a warning, then a shove sideways that the crew must lean into
        if (leg === 2 || wind.warn > 0 || wind.blow > 0) {
          if (wind.warn > 0) { if ((wind.warn -= dt) <= 0) { wind.blow = 2.2; ctx.tone({ type: 'sawtooth', f0: 90, f1: 140, dur: 0.6, vol: 0.05 }); } }
          else if (wind.blow > 0) wind.blow -= dt;
          else if ((wind.t -= dt) <= 0) { wind.t = 7 + Math.random() * 4; wind.dir = Math.random() < 0.5 ? -1 : 1; wind.warn = 1.6; if (Math.random() < 0.5) say(pickOf(SAY.wind)); }
        }
        const gust = wind.blow > 0 ? wind.dir * Math.sin(Math.min(1, wind.blow / 2.2) * PI) : 0;
        const lm = latMax(), ls = latSoon(); LAT = clamp(LAT + (lean * 2.1 + gust * 1.1) * dt, -lm, lm); if (Math.abs(LAT) > ls) LAT += (Math.sign(LAT) * ls - LAT) * Math.min(1, dt * 8); // a narrow bit just ahead squeezes them in
        // grampa shifts in the box: the lid rattles first, then he rolls one way
        if (S > 10 || shift.warn > 0) {
          if (shift.warn > 0) { if ((shift.warn -= dt) <= 0) { tiltV += shift.dir * 2.1; snd('pb-thud', 'thud', 0.5, 1.4); shake(0.25, 0.05); } }
          else if ((shift.t -= dt) <= 0) { shift.t = 15 + Math.random() * 8; shift.dir = Math.random() < 0.5 ? -1 : 1; shift.warn = 1.3; say(pickOf(SAY.shift)); snd('pb-creak', 'click', 0.8, 0.7); for (const f of F) if (f.side === shift.dir) ctx.vibrate(f.seat, 150); }
        }
        // the GRAMPA-O-METER: a wobble that grows when the crew disagrees (and on the bridge), slips and the wind kick it, leaning against it rights it
        let spread = 0; for (const f of F) spread += Math.abs(f.x - lean); spread /= Math.max(1, F.length);
        const sway = onBridge(S) ? 2.2 : 1;
        const wob = (Math.sin(T * 1.3) + Math.sin(T * 2.9 + 1) * 0.6) * (0.06 + spread * 0.5 + push * 0.04) * Math.max(0.12, slope[segOf(S)]) * 3 * sway;
        tiltV += (wob - tilt * 1.4 + lean * 0.9 + gust * 0.9) * dt * 2.2; tiltV *= Math.exp(-dt * 1.8); tilt += tiltV * dt; tilt *= Math.exp(-dt * 0.12);
        if (Math.abs(tilt) >= 1) dropIt();
        // feet on loose ground slip (and a little anywhere)
        for (const f of F) {
          if (f.slipT > 0 || f.fallT > 0) continue; const p = patchAt(S + f.off, LAT + f.lat);
          if (Math.random() < dt * (p ? PATCH[p.kind].rate : 0.004)) startSlip(f);
        }
        // legs, rest stops, set pieces
        const nl = legOf(S); if (nl > leg) reachLeg(nl);
        if (bridgeS != null && S > bridgeS - 3 && !said.bridge) { said.bridge = 1; say(pickOf(SAY.bridge)); }
        if (KIND[segOf(S + 3)] === 'ledge' && !said['l' + segOf(S + 3)]) { said['l' + segOf(S + 3)] = 1; if (!said.ledge1) { said.ledge1 = 1; say(pickOf(SAY.ledge)); } }
        // goats on the pass
        if (leg === 1 && !onBridge(S) && (goatT.t -= dt) <= 0) { goatT.t = 7 + Math.random() * 5; spawnGoat(); }
        // rocks: every few seconds, more often higher up; a rockslide in leg 1, an avalanche in leg 3
        const prog = S / TOP;
        if (ROCKS && (nextRock -= dt) <= 0) { nextRock = (4.4 + Math.random() * 2.6) / (1 + prog * 0.5) / ROCKS * (leg === 1 ? 1.4 : 1); const k = spawnRock(); if (k && Math.random() < 0.3) say(pickOf(SAY.rock)); }
        if (ROCKS && !said.slide1 && S > Math.max(14, CP[1] * 0.55)) { said.slide1 = 1; ctx.banner('ROCKSLIDE', 'lean together', 1.6); shake(1.4, 0.05); for (let i = 0; i < 4; i++) slides.push({ t: 0.35 * i }); }
        if (ROCKS && !said.slide2 && CP[2] > 0 && S > clamp(CP[2] + SEG * 2 + 2, CP[2] + 4, TOP - 10) && S < TOP - 6) { said.slide2 = 1; ctx.banner('AVALANCHE', 'lean together!', 1.8); shake(2, 0.07); ctx.tone({ type: 'sawtooth', f0: 60, f1: 40, dur: 1.6, vol: 0.12 }); for (let i = 0; i < 5; i++) slides.push({ t: 0.35 * i, r: 0.5 + Math.random() * 0.25 }); }
        if (prog > 0.5 && !said.half) { said.half = 1; say(SAY.half); }
        if (prog > 0.9 && !said.near) { said.near = 1; say(SAY.near); }
        if (S >= TOP) finish(true);
      }
      slides = slides.filter(o => { o.t -= dt; if (o.t <= 0) { spawnRock(undefined, S + 20 + Math.random() * 5, o.r); return false; } return true; });

      // ----- physics: steer the coffin (kinematic), step, then see what the rocks hit -----
      const rattle = shift.warn > 0 ? Math.sin(T * 60) * 0.05 : 0;
      if (ph) {
        if (phase !== 'drop' && coffinB) { E.set(pitch(S) + rattle * 0.5, rattle, -tilt * 0.42 + rattle); Q.setFromEuler(E); coffinB.setNextKinematicTranslation({ x: LAT, y: h(S) + LIFT + Math.abs(Math.sin(T * 5)) * 0.03 * push - sink + Math.abs(rattle) * 0.6, z: -S }); coffinB.setNextKinematicRotation(Q); }
        ph.step(dt);
        for (const k of [...rocks]) {
          k.age += dt; const t = k.body.translation(), ks = -t.z, v = k.body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
          if (ks < S - 10 || t.y < h(ks) - 4 || k.age > 16) { killRock(k); continue; }
          if ((k.vy ?? 0) < -2.5 && v.y > -0.5 && t.y < h(ks) + k.r + 0.6) puff(t.x, t.y - k.r * 0.8, t.z, k.r > 0.7 ? 8 : 4, dirt(ks), 0.8, 1.4 * k.r + 0.6); k.vy = v.y;
          k.still = sp < 0.5 && k.age > 2 ? (k.still || 0) + dt : 0; if (k.still > 1) { k.m.scale.setScalar(k.r * Math.max(0, 1 - (k.still - 1) / 0.5)); if (k.still > 1.5) { killRock(k); continue; } }
          if (pastor.down <= 0 && phase !== 'over' && Math.hypot(t.x - pastor.x, t.z + pastor.s) < k.r + 0.4 && t.y < h(pastor.s) + 1.8) knockPastor();
          if (!climbing) continue;
          for (const f of F) {
            if (k.spent || sp < 1.2 || f.fallT > 0 || f.hitCd > 0) continue;
            if (Math.hypot(t.x - f.px, t.y - (f.py + 0.7), t.z - f.pz) < k.r + 0.3) { k.spent = true; f.hitCd = 1.2; f.hits++; slipped(f, 'rock'); shake(0.3, 0.08); snd('pb-rock', 'thud', 0.9, 0.7); const v = k.body.linvel(); k.body.setLinvel({ x: -v.x * 0.3 + (t.x > f.px ? 2 : -2), y: 2, z: v.z * 0.3 }, true); }
          }
          if (!k.hit.has(coffin) && sp > 1.2 && Math.hypot(t.x - LAT, t.z + S) < CL / 2 + k.r && t.y > h(S) + LIFT - 0.6) { k.hit.add(coffin); tiltV += (t.x > LAT ? -1 : 1) * 1.1; snd('pb-rock', 'thud', 0.6, 1.2); shake(0.25, 0.06); puff(t.x, t.y, t.z, 6, 0x8a6a4a, 1, 1.4); }
        }
      }
      // rock shadows: a dark spot under each rock, smaller as it flies higher, so you can see where it is going to land
      let nb = 0;
      for (const k of rocks) {
        if (nb >= 16) break; const t = k.m.position, ks = -t.z, gyk = h(ks), up = clamp((t.y - gyk - k.r) / 3, 0, 1), r = k.r * (1.1 - up * 0.5);
        EB.set(-PI / 2 + pitch(ks), 0, 0); QB.setFromEuler(EB); M4.compose(V.set(t.x, gyk + 0.04, t.z), QB, SC.set(r, r, r)); blobs.setMatrixAt(nb++, M4);
      }
      blobs.count = nb; blobs.instanceMatrix.needsUpdate = true;

      // ----- puffs drift up and fade; crows circle -----
      let alive = 0;
      for (let i = 0; i < PUFF; i++) {
        if (pLife[i] <= 0) continue; alive++; pLife[i] -= dt; const j = i * 3;
        if (pLife[i] <= 0) { pPos[j + 1] = -999; pCol[i * 4 + 3] = 0; continue; }
        pVel[j + 1] -= dt * 1.6; const d = Math.exp(-dt * 2.5); pVel[j] *= d; pVel[j + 2] *= d; pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt; pCol[i * 4 + 3] = 0.75 * pLife[i] / pMax[i];
      }
      if (alive || puffs.userData.a) { puffG.attributes.position.needsUpdate = true; puffG.attributes.color.needsUpdate = true; } puffs.userData.a = alive;

      // ----- goats: walk across, headbutt carriers (and the pastor) on the way -----
      for (const g of goats) {
        if (!g.on) continue; g.x += g.dir * g.v * dt; g.bump = Math.max(0, g.bump - dt);
        const gy0 = ground(g.s, g.x); g.g.position.set(g.x, gy0 + Math.abs(Math.sin(T * 9)) * 0.05, -g.s); g.g.rotation.y = g.dir * PI / 2 + (g.bump > 0 ? Math.sin(T * 30) * 0.3 : 0);
        if (climbing && !g.hit.size) for (const f of F) { if (f.fallT > 0) continue; if (Math.hypot(f.px - g.x, f.pz + g.s) < 0.55) { g.hit.add(f); g.bump = 0.4; g.v = 2.6; f.goats++; slipped(f, 'goat'); break; } }
        if (pastor.down <= 0 && Math.hypot(pastor.x - g.x, pastor.s - g.s) < 0.5) { knockPastor(); g.bump = 0.4; }
        if (Math.abs(g.x) > hw(g.s) + 1.2 || g.s < S - 6) { g.on = false; g.g.visible = false; }
      }

      // ----- bodies: everyone in their spot round the coffin (or running after it) -----
      let cs = S, cl = LAT; if (phase === 'drop' && coffinB) { const t = coffinB.translation(); cs = -t.z; cl = t.x; }
      for (const f of F) {
        const st = f.ch.st, s = cs + f.off - (f.fallT > 0 ? 0.35 : 0), w = hw(s) - 0.3, lat = clamp(cl + f.lat, -w, w), y = h(s);
        const k = phase === 'drop' ? Math.min(1, dt * 3.2) : phase === 'regroup' ? Math.min(1, dt * 6) : Math.min(1, dt * 14);
        if (T < 0.05) { f.px = lat; f.pz = -s; f.py = y; } else { f.px += (lat - f.px) * k; f.pz += (-s - f.pz) * k; f.py = h(-f.pz); }
        f.ch.root.position.set(f.px, f.py, f.pz); f.ch.root.rotation.y = phase === 'drop' ? 0 : PI; f.ch.root.rotation.z = phase === 'climb' ? tilt * 0.06 + f.lx * 0.26 : 0; f.ch.root.rotation.x = phase === 'climb' ? -f.fwd * 0.12 : 0; // (each body leans with its own stick at once: the coffin only answers to all of them)
        f.tag.position.x += (-f.side * 0.62 - f.tag.position.x) * Math.min(1, dt * 6); // names stand outside the coffin, not over it
        st.move = phase === 'over' ? (made && sink > LIFT ? 'drink' : made ? 'carry' : 'sulk') : phase === 'drop' ? 'panic' : f.fallT > 0 ? 'sit' : f.slipT > 0 ? 'panic' : phase === 'intro' ? 'carry' : f.plant > 0 ? 'tug' : 'carry';
        st.rate = 3 + (phase === 'climb' ? push * 5 + f.fwd * 4 : push * 9); if (phase === 'intro') st.rate = 0.5; if (phase === 'over' && made && sink <= 0) st.rate = 8;
        f.ch.update(T, dt);
      }
      if (phase === 'over' && made) { // walk him to the hole and lower him in
        LAT += (0 - LAT) * Math.min(1, dt * 2); tilt *= Math.exp(-dt * 4); const was = S; S = Math.min(gs, S + dt * 2.2); if (S >= gs && was >= gs) { const was2 = sink; sink = Math.min(LIFT + 0.5, sink + dt * 0.9); if (sink > LIFT * 0.6 && Math.floor(was2 * 4) !== Math.floor(sink * 4)) puff((Math.random() - 0.5) * 1.2, gy + 0.1, -gs + (Math.random() - 0.5) * 2, 6, 0x7a6450, 1.2, 1); }
      }
      // grampa's arm flops out of the lid on the side he is tipping to
      const flop = (phase === 'climb' || phase === 'regroup') && Math.abs(tilt) > 0.55; arm.visible = flop;
      if (flop) { const sd = Math.sign(tilt) || 1; arm.position.x = sd * 0.42; arm.rotation.z = sd * (0.3 + Math.sin(T * 7) * 0.35); }
      // the pastor: a few steps ahead of the coffin, reading; at the end, at the head of the grave
      {
        const want = phase === 'over' ? gs + 2.3 : (phase === 'drop' ? S : cs) + CL / 2 + 2.3, wx = phase === 'over' ? 0 : clamp(cl * 0.7, -hw(want) + 0.4, hw(want) - 0.4);
        pastor.down = Math.max(-9, pastor.down - dt); if (pastor.down <= 0) { pastor.s += (want - pastor.s) * Math.min(1, dt * 2.5); pastor.x += (wx - pastor.x) * Math.min(1, dt * 2); }
        if (T < 0.05) { pastor.s = want; pastor.x = wx; }
        const fallen = pastor.down > 0.25 ? 1 : pastor.down > 0 ? pastor.down / 0.25 : 0;
        pastor.g.position.set(pastor.x, h(pastor.s), -pastor.s); pastor.g.rotation.y = phase === 'over' ? 0 : PI; pastor.body.rotation.x = -fallen * PI / 2 * 0.95; pastor.body.position.y = fallen ? 0.12 : Math.abs(Math.sin(T * 5)) * 0.03;
      }
      // crows circle over the procession
      for (let i = 0; i < 3; i++) { const c = CR[i]; c.a += c.w * dt; c.f += dt * (6 + i); const cz = cs + 7 + Math.sin(c.a) * c.r * 0.7; M4.compose(V.set(camL + Math.cos(c.a) * c.r, h(cs + 7) + c.y + Math.sin(c.f * 0.3) * 0.4, -cz), QB.setFromEuler(EB.set(0, Math.atan2(-Math.sin(c.a), -0.7 * Math.cos(c.a)), 0.3)), SC.set(1.3, 1.3 * Math.cos(c.f), 1.3)); crows.setMatrixAt(i, M4); }
      crows.instanceMatrix.needsUpdate = true;
      // the bridge sways with the coffin when they are on it
      if (bridge) bridge.rotation.z = onBridge(cs) ? -tilt * 0.08 + Math.sin(T * 1.7) * 0.012 : Math.sin(T * 1.1) * 0.006;
      // snow and wind on the summit
      const snowy = cs > CP[2] - 6 && cs > 0; snow.visible = snowy || snowM.opacity > 0.01; snowM.opacity += ((snowy ? 0.85 : 0) - snowM.opacity) * Math.min(1, dt * 1.5);
      if (snow.visible) {
        const blow = (wind.blow > 0 ? wind.dir * 7 : 0) + 0.6;
        for (let i = 0; i < SNOW; i++) { let y = snowPos[i * 3 + 1] - dt * (1.2 + (i % 5) * 0.25), x = snowPos[i * 3] + dt * blow; if (y < 0) y += 12; if (x > 13) x -= 26; if (x < -13) x += 26; snowPos[i * 3] = x; snowPos[i * 3 + 1] = y; }
        snowG.attributes.position.needsUpdate = true; snow.position.set(camL, h(camS) - 1, -camS - 4);
      }

      // ----- camera: behind and below, looking up the mountain (pulls back for the burial) -----
      const tight = phase !== 'over' && Math.min(hw(cs), hw(cs + 3)) < HALF; camUp += ((tight ? 4.5 : 3.45) - camUp) * Math.min(1, dt * 1.5); camBack += ((tight ? 6.8 : 7.3) - camBack) * Math.min(1, dt * 1.5);
      let jx = 0, jy = 0; if (shakeT > 0) { shakeT -= dt; const a = shakeA * Math.min(1, shakeT * 4); jx = Math.sin(T * 41) * a; jy = Math.cos(T * 37) * a; } else shakeA = 0;
      camS += ((phase === 'intro' ? -6 : cs) - camS) * Math.min(1, dt * (phase === 'drop' ? 4 : phase === 'intro' ? 1 : 2.2)); // the intro holds back on the hearse
      camL += (cl * 0.5 - camL) * Math.min(1, dt * 2); // half way after the coffin as the crew steers (this was cut off by the comment above: the camera never left the middle of the path)
      if (phase === 'over') { // the burial: the crew and the grave on the left, the eulogy on the right
        camera.position.set(camL + 3.1 + jx, h(camS - 9.5) + 4.6 + jy, -(camS - 9.5)); V.set(camL + 2.7, h(camS + 2) + 0.2, -(camS + 2)); camera.lookAt(V);
      } else {
        const gw = wind.blow > 0 ? Math.sin(T * 23) * 0.04 : 0; camera.position.set(camL + gw + jx, h(camS - camBack) + camUp + jy, -(camS - camBack)); V.set(camL * 1.2, h(camS + 8) + 0.9, -(camS + 8)); camera.lookAt(V);
      }
      sky.position.set(camera.position.x + 8, camera.position.y + 34 - cs / TOP * 16, camera.position.z - 118);
      sun.position.set(camL - 6, h(camS) + 14, -camS + 4); sun.target.position.set(camL, h(camS), -camS - 2);

      // ----- the HUD -----
      const tl = clamp(tilt, -1, 1); el.bub.style.left = (50 + tl * 41) + '%'; el.bub.classList.toggle('hot', Math.abs(tl) > 0.66);
      const goatNear = climbing && goats.some(g => g.on && g.s > S - 1 && g.s < S + 6); lowT = climbing && push < 0.3 && !goatNear ? lowT + dt : 0;
      const tipTxt = Math.abs(tl) > 0.66 ? (tl > 0 ? '◀ LEAN LEFT ◀' : '▶ LEAN RIGHT ▶') : lowT > 2.5 ? 'PUSH UP TO CLIMB' : ''; if (el.tip._t !== tipTxt) { el.tip._t = tipTxt; el.tip.textContent = tipTxt; }
      const lp = (50 + clamp(lean, -1, 1) * 46).toFixed(1) + '%'; if (el.lean._t !== lp) { el.lean._t = lp; el.lean.style.left = lp; }
      if (shift.warn > 0) warn(shift.dir > 0 ? '⚠ HE IS ROLLING RIGHT · LEAN LEFT' : '⚠ HE IS ROLLING LEFT · LEAN RIGHT', 0.1);
      else if (wind.warn > 0 || wind.blow > 0) warn(wind.dir > 0 ? '≋ WIND FROM THE LEFT · LEAN LEFT ≋' : '≋ WIND FROM THE RIGHT · LEAN RIGHT ≋', 0.1);
      else if (goatNear) warn('GOAT CROSSING · STOP PUSHING, LET IT PASS', 0.1);
      warnT -= dt; const wtxt = warnT > 0 ? warnTxt : ''; if (el.warn._t !== wtxt) { el.warn._t = wtxt; el.warn.textContent = wtxt; el.warn.classList.toggle('on', !!wtxt); }
      const legTxt = `LEG ${leg + 1} OF 3 · ${LEGS[leg].name}`; if (el.leg._t !== legTxt) { el.leg._t = legTxt; el.leg.textContent = legTxt; }
      const sec = Math.ceil(clock); if (el.clockT._t !== sec) { el.clockT._t = sec; el.clockT.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; el.clock.classList.toggle('late', clock < 30 && phase !== 'over'); if (climbing && sec <= 15 && sec > 0) ctx.tone({ type: 'square', f0: sec <= 5 ? 1200 : 900, f1: sec <= 5 ? 1200 : 900, dur: 0.05, vol: 0.04 }); }
      const ab = (clamp(cs / TOP, 0, 1) * 100).toFixed(1) + '%'; if (el.alt._t !== ab) { el.alt._t = ab; el.alt.style.bottom = el.altT.style.bottom = ab; el.altT.textContent = `${Math.round(1200 + cs * 26).toLocaleString('en-US')} FT`; }
      const dtxt = drops ? `DROPPED HIM <em>${drops}×</em>` : ''; if (el.drops._t !== dtxt) { el.drops._t = dtxt; el.drops.innerHTML = dtxt; }
      const W = innerWidth, Hh = innerHeight;
      F.forEach((f, i) => { const e = el.dig[i]; if (!e.className.includes(' ')) return; V.set(f.px, f.py + f.ch.height + 0.75, f.pz).project(camera); e.style.left = ((V.x * 0.5 + 0.5) * W).toFixed(0) + 'px'; e.style.top = ((0.5 - V.y * 0.5) * Hh).toFixed(0) + 'px'; });
    };
    G.onQuality = (lv, Lq) => { sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    G.dispose = () => {
      dead = true;
      for (const f of F) f.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } });
      for (const o of own) o.dispose && o.dispose(); blobs.dispose(); if (ph) { ph.world.free(); ph = null; }
    };
    return G;
  },
};
