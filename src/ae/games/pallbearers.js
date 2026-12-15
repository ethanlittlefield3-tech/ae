// ---------- PALLBEARERS: the whole crew carries grampa's coffin up a mountain to his grave ----------
// Straight after THE WILL. Third person from behind and below, looking up a steep path, in black and white.
// The crew walks the coffin uphill together: push the stick UP to climb faster, and lean left or right TOGETHER to
// steer around the rocks rolling down. Loose patches (ice, mud, scree) make feet slip: the phone buzzes and you
// have a second to DIG IN. Miss it and you slip (a sip) and the coffin tips your way. One shared balance meter (the
// GRAMPA-O-METER) decides when he goes: tip it past the end and grandpa slides back down the mountain.
// Rapier (kit/physics.js) runs the rocks, the path they roll on, and the coffin and grandpa when they get dropped.
// The carriers themselves are not physics: they walk in a fixed formation round the coffin, so it never jitters.
import * as THREE from 'three';
import { createPhysics } from '../../kit/physics.js';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, SEG = 12, S0 = -24, HALF = 3, LATMAX = HALF - 0.95, SIDE = 0.62, SPEED = 1.1, LIFT = 1.5;
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SAY = {
  start: ['Dearly beloved. Lift.', 'He wanted to be buried at the top. Of course he did.', 'On three. One. Two. Go.'],
  slip: n => [`${n} nearly dropped him`, `${n}, those are church shoes`, `${n} slipped. Grampa felt that.`],
  save: n => [`${n} dug in. Good grip.`, `Nice save, ${n}`],
  rock: ['ROCK!', 'Grampa owed this mountain money', 'Heads up. Grampa first.'],
  hit: n => [`${n} took a rock to the shins`, `A rock found ${n}`],
  slide: ['RUN AFTER HIM', 'Grampa is going home without you', 'He is faster now than he ever was'],
  half: 'Halfway. He is getting heavier. That is normal.',
  near: 'I can see the hole!',
  top: 'Ashes to ashes. Mostly.',
  late: 'We will bury him here. It is fine. It is a nice spot.',
};
const PATCH = { ice: { col: 0xdde6f2, rate: 0.3, name: 'ICE' }, mud: { col: 0x2b231c, rate: 0.22, name: 'MUD' }, scree: { col: 0x9a968c, rate: 0.2, name: 'LOOSE ROCK' } };

const CSS = `
.hud-pallbearers { --pb-ink: #F2F0EA; --pb-dark: #0E0E0E; font-family: var(--font); }
.hud-pallbearers .pb-film { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at 50% 46%, transparent 55%, #000b 100%); }
.hud-pallbearers .pb-film::after { content: ""; position: absolute; inset: 0; opacity: .07; background-image: repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 3px); animation: pb-roll 7s linear infinite; }
@keyframes pb-roll { to { background-position: 0 300px; } }
.hud-pallbearers .pb-card { position: absolute; left: 3vw; top: 3.4vh; padding: .5em .9em .6em; background: var(--pb-ink); color: var(--pb-dark); border: 3px double var(--pb-dark); box-shadow: 5px 5px 0 #000a; transform: rotate(-2deg); text-align: center; font: 800 clamp(11px, 1.1vw, 18px)/1.15 var(--font); letter-spacing: .14em; }
.hud-pallbearers .pb-card b { display: block; font-size: 1.6em; letter-spacing: .06em; }
.hud-pallbearers .pb-card i { display: block; font: italic 600 .8em/1.2 Georgia, serif; letter-spacing: .02em; margin-top: .2em; }
.hud-pallbearers .pb-clock { position: absolute; right: 3vw; top: 3vh; display: grid; place-items: center; width: clamp(80px, 8.6vw, 140px); aspect-ratio: 1; border-radius: 50%; border: 5px double var(--pb-ink); background: #000a; color: var(--pb-ink); font: 800 clamp(18px, 2.2vw, 36px)/1 var(--font); }
.hud-pallbearers .pb-clock small { display: block; font-size: .3em; letter-spacing: .08em; margin-top: .3em; text-align: center; }
.hud-pallbearers .pb-clock.late { border-color: #FF3B30; color: #FF3B30; animation: blink .5s steps(1) infinite; }
.hud-pallbearers .pb-meter { position: absolute; left: 50%; top: 3.2vh; transform: translateX(-50%); width: min(46vw, 640px); text-align: center; color: var(--pb-ink); }
.hud-pallbearers .pb-meter h4 { margin: 0 0 .45em; font: 800 clamp(12px, 1.3vw, 21px)/1 var(--font); letter-spacing: .24em; text-shadow: 3px 3px 0 #000; }
.hud-pallbearers .pb-bar { position: relative; height: clamp(22px, 3.2vh, 38px); border: 3px solid var(--pb-ink); border-radius: 99px; background: linear-gradient(90deg, #FF3B30 0 9%, #1b1b1b 9% 91%, #FF3B30 91%); box-shadow: 4px 4px 0 #000a; overflow: hidden; }
.hud-pallbearers .pb-bar::before { content: ""; position: absolute; left: 50%; top: 15%; bottom: 15%; width: 3px; margin-left: -1.5px; background: #fff6; }
.hud-pallbearers .pb-bub { position: absolute; top: 50%; left: 50%; width: 3.2em; height: 72%; transform: translate(-50%, -50%); border-radius: 99px; background: #FF6A2B; border: 2px solid var(--pb-dark); font-size: clamp(9px, 1vw, 16px); }
.hud-pallbearers .pb-bub.hot { background: #FF3B30; animation: blink .25s steps(1) infinite; }
.hud-pallbearers .pb-tip { margin-top: .45em; font: 700 clamp(10px, 1vw, 16px)/1 var(--font); letter-spacing: .16em; opacity: .85; text-shadow: 2px 2px 0 #000; min-height: 1em; }
.hud-pallbearers .pb-alt { position: absolute; right: 3.2vw; top: 22vh; bottom: 16vh; width: clamp(12px, 1.2vw, 20px); border: 3px solid var(--pb-ink); border-radius: 99px; background: #000a; }
.hud-pallbearers .pb-alt b { position: absolute; left: 50%; bottom: 0; width: 2.4em; height: 1.1em; transform: translate(-50%, 50%); background: #FF6A2B; border: 2px solid var(--pb-dark); border-radius: 4px; font-size: clamp(10px, 1vw, 16px); }
.hud-pallbearers .pb-alt::before { content: "✝"; position: absolute; left: 50%; top: -1.6em; transform: translateX(-50%); color: var(--pb-ink); font: 800 clamp(16px, 1.8vw, 28px)/1 var(--font); }
.hud-pallbearers .pb-alt span { position: absolute; right: 160%; white-space: nowrap; color: var(--pb-ink); font: 800 clamp(10px, 1vw, 16px)/1 var(--font); letter-spacing: .1em; text-shadow: 2px 2px 0 #000; transform: translateY(50%); }
.hud-pallbearers .pb-drops { position: absolute; left: 3vw; top: 19vh; color: var(--pb-ink); font: 800 clamp(12px, 1.25vw, 20px)/1.3 var(--font); letter-spacing: .14em; text-shadow: 2px 2px 0 #000; }
.hud-pallbearers .pb-drops em { font-style: normal; color: #FF6A2B; }
.hud-pallbearers .pb-say { position: absolute; left: 50%; bottom: 5vh; transform: translateX(-50%); max-width: 80vw; padding: .35em .9em; background: var(--pb-ink); color: var(--pb-dark); font: italic 700 clamp(14px, 1.6vw, 26px)/1.3 Georgia, serif; box-shadow: 5px 5px 0 #000a; opacity: 0; white-space: nowrap; }
.hud-pallbearers .pb-say::before { content: "THE PASTOR: "; font: 800 .75em/1 var(--font); letter-spacing: .14em; font-style: normal; }
.hud-pallbearers .pb-say.on { opacity: 1; transition: opacity .2s; }
.hud-pallbearers .pb-dig { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); padding: .25em .5em; border-radius: 8px; font: 800 clamp(11px, 1.2vw, 19px)/1 var(--font); letter-spacing: .1em; white-space: nowrap; opacity: 0; pointer-events: none; }
.hud-pallbearers .pb-dig.on { opacity: 1; background: #FFD23A; color: #0E1512; border: 3px solid #0E1512; animation: pb-shake .18s linear infinite; }
.hud-pallbearers .pb-dig.ok { opacity: 1; background: #57D26B; color: #0E1512; border: 3px solid #0E1512; }
.hud-pallbearers .pb-dig.bad { opacity: 1; background: #FF3B30; color: #fff; border: 3px solid #0E1512; }
@keyframes pb-shake { 0%, 100% { margin-left: -3px; } 50% { margin-left: 3px; } }
.hud-pallbearers .ae-banner { color: var(--pb-ink); left: 0; right: 0; top: 36%; transform: rotate(-3deg); animation: pb-pin .3s ease-out both; }
@keyframes pb-pin { 0% { transform: scale(2.2) rotate(-14deg); opacity: 0; } 100% { transform: scale(1) rotate(-3deg); opacity: 1; } }
body:has(.hud-pallbearers) #ae-kb { top: 14vh; bottom: auto; }
`;

export default {
  id: 'pallbearers', title: 'PALLBEARERS', color: '#D9D4C7', phoneBg: '#121212', music: 'pallbearers', musicVol: 0.42,
  tagline: 'Grampa wants the top of the mountain. Carry him.',
  tags: ['3D climb', 'Whole crew together', '4 minutes'],
  story: 'Grampa left one last wish: to be buried at the top of the mountain. Nobody read the small print. The whole crew carries the coffin up a steep, icy path while the mountain throws rocks at you. Drop him, and he goes back down without you.',
  how: ['Everyone carries. Push the stick UP to climb faster.', 'Lean left and right TOGETHER to steer the coffin round falling rocks.', 'When your phone buzzes, your feet are slipping: hit DIG IN fast. Miss it and the coffin tips.', 'Tip the GRAMPA-O-METER too far and he slides back down. Four minutes to the grave.'],
  phone: 'Stick: UP to climb, left and right to lean.\nButton: DIG IN, the moment your phone buzzes.',
  drinks: 'Every slip is a sip. Drop grandpa and everyone drinks 1. Reach the top and everyone toasts him (1), and the steadiest pallbearer hands out 2. Run out of time: everyone drinks 2.',
  wins: 'Reach the grave: everyone wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), rich = !ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const HILL = Math.max(SEG, ctx.opt('hill', 120)), TOP = Math.ceil(HILL / SEG) * SEG, CLOCK = Math.max(20, ctx.opt('clock', 240)), ROCKS = Math.max(0, ctx.opt('rocks', 1));
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!document.getElementById('pb-css')) { const st = document.createElement('style'); st.id = 'pb-css'; st.textContent = CSS; document.head.appendChild(st); }

    // ================= the mountain: a path made of straight ramps, steeper in places =================
    const NS = (TOP - S0) / SEG + 4, slope = [], H = [0];
    for (let j = 0; j < NS; j++) { const s = S0 + j * SEG; slope.push(s < 0 ? 0.05 : s < TOP ? 0.2 + rnd() * 0.17 : s < TOP + SEG * 1.5 ? 0 : 0.8); H.push(H[j] + slope[j] * SEG); }
    const segOf = s => clamp(Math.floor((s - S0) / SEG), 0, NS - 1);
    const h = s => { const j = segOf(s); return H[j] + (s - (S0 + j * SEG)) * slope[j]; };
    const pitch = s => Math.atan(slope[segOf(s)]);

    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xc9c9c4); scene.fog = new THREE.Fog(0xc9c9c4, 30, 95);
    const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 140);
    scene.add(new THREE.HemisphereLight(0xf4f4f0, 0x4a4842, 1.35));
    const sun = new THREE.DirectionalLight(0xfffaf0, 2.0); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -10, near: 1, far: 40 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    ctx.canvas.style.filter = 'grayscale(.88) contrast(1.16) brightness(1.04)';
    if (rich) for (const [nm, f] of [['pb-thud', 'kenney-impact/impactSoft_heavy_004.ogg'], ['pb-rock', 'kenney-impact/impactPlank_medium_003.ogg'], ['pb-slip', 'kenney-impact/impactSoft_medium_002.ogg'], ['pb-top', 'kenney-jingles/jingles_PIZZI09.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, v = 0.8, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v, r);

    // ----- the ground: one mesh, the path in the middle, a cliff going up on the left and a drop on the right -----
    {
      const LATS = [-18, -12, -8, -5.5, -4, -3.3, -3, -2, -1, 0, 1, 2, 3, 3.3, 4, 5.5, 8, 12, 18], S1 = TOP + SEG * 3, rows = Math.ceil((S1 - S0) / 1.5) + 1;
      const pos = [], col = [], idx = [], c = new THREE.Color();
      const side = (lat, s) => { const w = Math.sin(s * 0.37) * 0.4 + Math.sin(s * 0.11 + lat) * 0.6; if (lat < -HALF) return Math.pow(-HALF - lat, 1.25) * 1.15 + w * Math.min(1, -HALF - lat); if (lat > HALF) return -(lat - HALF) * 1.7 + w * Math.min(1, lat - HALF); return 0; };
      for (let r = 0; r < rows; r++) {
        const s = S0 + r * 1.5;
        for (const lat of LATS) {
          pos.push(lat, h(s) + side(lat, s), -s); const edge = Math.abs(lat) >= HALF, n_ = ((Math.sin(s * 12.9898 + lat * 78.233) * 43758.5453) % 1 + 1) % 1;
          c.setHex(edge ? (lat < 0 ? 0x6d6a64 : 0x56544f) : s > TOP ? 0x7d8a6a : 0xa39a88).multiplyScalar(0.86 + n_ * 0.22); col.push(c.r, c.g, c.b);
        }
      }
      const W = LATS.length; for (let r = 0; r < rows - 1; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i, b = a + 1, d = a + W, e = d + 1; idx.push(a, b, d, b, e, d); }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const ground = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }))); ground.receiveShadow = true; scene.add(ground);
    }
    // ----- loose patches on the path: ice, mud, scree. One baked mesh. -----
    const patches = [];
    {
      const g = new THREE.Group(); let s = 9;
      while (s < TOP - 6) {
        const kind = pickOf(['ice', 'mud', 'scree', 'ice'], rnd), len = 2.6 + rnd() * 1.8, w = 2.4 + rnd() * 1.6, j = segOf(s), end = S0 + (j + 1) * SEG;
        let s0 = s; if (s0 + len > end - 0.1) s0 = end - len - 0.1; if (s0 < S0 + j * SEG) s0 = S0 + j * SEG + 0.1;
        const lat = (rnd() * 2 - 1) * (HALF - w / 2), mid = s0 + len / 2, th = pitch(mid);
        patches.push({ kind, s0, s1: s0 + len, l0: lat - w / 2, l1: lat + w / 2 });
        g.add(P(new THREE.PlaneGeometry(w, len), PATCH[kind].col, [lat, h(mid) + 0.025, -mid], { r: [-PI / 2 + th, 0, 0] }));
        if (kind === 'scree') for (let i = 0; i < 9; i++) { const ss = s0 + rnd() * len; g.add(P(new THREE.DodecahedronGeometry(0.06 + rnd() * 0.07), 0x77736a, [lat + (rnd() - 0.5) * w, h(ss) + 0.05, -ss])); }
        s += 8 + rnd() * 7;
      }
      scene.add(bake(g, [], { shadows: false })); g.children.forEach(m => { m.receiveShadow = true; });
    }
    const patchAt = (s, lat) => patches.find(p => s >= p.s0 && s <= p.s1 && lat >= p.l0 && lat <= p.l1) || null;
    // ----- scenery: pines on the slopes, boulders, peaks far off, and the grave at the top -----
    {
      const g = new THREE.Group();
      const pine = (x, y, z, k) => g.add(P(new THREE.CylinderGeometry(0.1 * k, 0.15 * k, 0.8 * k, 6), 0x3a3028, [x, y + 0.4 * k, z]), P(new THREE.ConeGeometry(0.8 * k, 1.5 * k, 7), 0x263a2a, [x, y + 1.3 * k, z]), P(new THREE.ConeGeometry(0.55 * k, 1.2 * k, 7), 0x2e4632, [x, y + 2.0 * k, z]), P(new THREE.ConeGeometry(0.3 * k, 0.8 * k, 7), 0xe8ebe6, [x, y + 2.6 * k, z]));
      for (let s = S0 + 4; s < TOP + SEG * 2; s += 3 + rnd() * 4) {
        const l = -HALF - 3 - rnd() * 9, l2 = HALF + 3 + rnd() * 8;
        const yL = h(s) + Math.pow(-HALF - l, 1.25) * 1.15, yR = h(s) - (l2 - HALF) * 1.7;
        if (rnd() < 0.7) pine(l, yL - 0.3, -s, 0.9 + rnd() * 0.8);
        if (rnd() < 0.5) pine(l2, yR - 0.3, -s, 1 + rnd());
        if (rnd() < 0.45) { const bl = rnd() < 0.5 ? -HALF - 0.4 - rnd() * 0.8 : HALF + 0.2 + rnd() * 0.6, r = 0.3 + rnd() * 0.5; g.add(P(new THREE.DodecahedronGeometry(r), 0x6a6760, [bl, h(s) + r * 0.5 + (bl < 0 ? 0.3 : -0.2), -s], { r: [rnd() * 3, rnd() * 3, 0] })); }
      }
      // peaks far behind and to the sides, with snow on top
      const top = h(TOP);
      for (const [x, z, r, ht] of [[-34, -TOP - 40, 22, 40], [26, -TOP - 52, 26, 46], [-58, -TOP * 0.4, 20, 30], [62, -TOP * 0.55, 22, 34], [4, -TOP - 70, 30, 58]]) {
        g.add(P(new THREE.ConeGeometry(r, ht, 7), 0x5c5a56, [x, top + ht / 2 - 14, z]), P(new THREE.ConeGeometry(r * 0.32, ht * 0.32, 7), 0xf2f2ee, [x, top + ht * 0.84 - 14, z]));
      }
      // the grave: a dug hole, a dirt pile, a headstone, two shovels stuck in the dirt
      const gs = TOP + 7, gy = h(gs);
      g.add(P(new THREE.BoxGeometry(1.3, 0.06, 2.6), 0x141210, [0, gy + 0.03, -gs]), P(new THREE.SphereGeometry(1, 10, 6, 0, PI * 2, 0, PI / 2), 0x4a3b2c, [1.9, gy, -gs], { s: [0.9, 0.55, 1.4] }));
      g.add(P(new THREE.BoxGeometry(1.2, 1.4, 0.26), 0x8c8a84, [0, gy + 0.7, -gs - 1.6]), P(new THREE.CylinderGeometry(0.6, 0.6, 0.26, 16, 1, false, 0, PI), 0x8c8a84, [0, gy + 1.4, -gs - 1.6], { r: [PI / 2, PI / 2, 0] }));
      for (const x of [2.2, 1.5]) g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), 0x5a4230, [x, gy + 0.9, -gs + 0.3], { r: [0.2, 0, x - 1.85] }), P(new THREE.BoxGeometry(0.25, 0.3, 0.04), 0x8a8a8a, [x - (x - 1.85) * 0.35, gy + 0.32, -gs + 0.2]));
      bake(g, [], { shadows: true }); scene.add(g); g.children.forEach(m => { m.receiveShadow = true; });
      // the name on the headstone
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#1a1a1a'; x.textAlign = 'center'; x.font = '800 46px Oxanium, system-ui, sans-serif'; x.fillText('GRAMPA', 128, 56); x.font = '600 22px Georgia, serif'; x.fillText('finally at the top', 128, 96);
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const plate = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.1, 0.55)), keep(new THREE.MeshBasicMaterial({ map: tx, transparent: true }))); plate.position.set(0, gy + 0.95, -gs - 1.46); scene.add(plate);
      if (rich) {
        const put = (file, sc, px, pz, ry = 0) => ctx.lib(`kenney-graveyard/${file}.glb`).then(m => { if (dead) return; m.scale.setScalar(sc); m.position.set(px, h(-pz), pz); m.rotation.y = ry; scene.add(m); }).catch(() => { });
        put('pine-crooked', 1.8, -4.2, -gs + 0.5); put('gravestone-cross', 2.4, -2.2, -gs - 2.5); put('gravestone-round', 2.4, 2.4, -gs - 2.6, 0.3); put('iron-fence', 2.4, -1.2, -gs - 3.6); put('iron-fence', 2.4, 1.2, -gs - 3.6); put('lantern-candle', 2.2, 2.7, -gs + 1.5);
      }
    }

    // ----- the coffin (lid apart, so it can fly off) and grampa -----
    const CL = Math.max(2.0, Math.max(1, Math.floor(n / 2)) * 0.8 + 0.5);
    const coffin = new THREE.Group(), box = new THREE.Group(), lid = new THREE.Group(); coffin.add(box, lid); scene.add(coffin);
    box.add(P(new THREE.BoxGeometry(0.72, 0.46, CL), 0x5a3a24, [0, 0, 0]), P(new THREE.BoxGeometry(0.76, 0.06, CL + 0.04), 0x2a1a10, [0, -0.2, 0]));
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) box.add(P(new THREE.BoxGeometry(0.05, 0.05, 0.32), 0xd8b24a, [sx * 0.4, 0.02, (i - 1) * CL * 0.32]));
    lid.add(P(new THREE.BoxGeometry(0.78, 0.12, CL + 0.06), 0x6e4a2e, [0, 0.29, 0]), P(new THREE.BoxGeometry(0.6, 0.05, CL - 0.2), 0x7a5536, [0, 0.36, 0]), P(new THREE.TorusGeometry(0.16, 0.05, 6, 14), 0x2f5d38, [0, 0.42, -CL * 0.22], { r: [PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.24, 0.3, 0.03), 0xd8b24a, [0, 0.45, CL * 0.18], { r: [-1.2, 0, 0] }), P(new THREE.BoxGeometry(0.18, 0.22, 0.035), 0xd8c8b0, [0, 0.455, CL * 0.18], { r: [-1.2, 0, 0] }));
    bake(box, [], { shadows: true }); bake(lid, [], { shadows: true });
    const gramps = bake(Gp(P(new THREE.BoxGeometry(0.44, 0.24, 1.0), 0x2b2b30, [0, 0, 0]), P(new THREE.BoxGeometry(0.12, 0.2, 0.08), 0xf4f4f4, [0, 0.02, -0.46]), P(new THREE.SphereGeometry(0.17, 12, 9), 0xd8b093, [0, 0.02, -0.66]), P(new THREE.SphereGeometry(0.18, 10, 6, 0, PI * 2, 0, PI / 2), 0xf4f4f4, [0, 0.04, -0.72], { r: [-1.3, 0, 0] }), P(new THREE.BoxGeometry(0.4, 0.04, 0.02), 0xf4f4f4, [0, 0.1, -0.77]), P(new THREE.BoxGeometry(0.15, 0.16, 0.6), 0x2b2b30, [-0.11, -0.02, 0.75]), P(new THREE.BoxGeometry(0.15, 0.16, 0.6), 0x2b2b30, [0.11, -0.02, 0.75]), P(new THREE.BoxGeometry(0.16, 0.14, 0.22), 0x111111, [-0.11, 0, 1.1]), P(new THREE.BoxGeometry(0.16, 0.14, 0.22), 0x111111, [0.11, 0, 1.1]), P(new THREE.SphereGeometry(0.07, 8, 6), 0xd8b093, [0, 0.14, -0.12]), P(new THREE.BoxGeometry(0.06, 0.12, 0.02), 0xc01f2a, [0, 0.13, -0.32])), [], { shadows: true });
    gramps.visible = false; scene.add(gramps);

    // ----- rocks: one shared shape and material -----
    const rockG = keep(new THREE.DodecahedronGeometry(1, 0)), rockM = keep(new THREE.MeshStandardMaterial({ color: 0x5e5b55, roughness: 0.95, flatShading: true }));

    // ----- the pallbearers: a fixed formation round the coffin -----
    const half = Math.max(1, Math.floor(n / 2)), tail = n % 2 === 1 && n > 1;
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.95 }); tag.position.y = ch.height + 0.3 + (i % 2) * 0.28; ch.root.add(tag);
      const isTail = tail && i === n - 1, row = Math.floor(i / 2), side = isTail ? 0 : (i % 2 ? 1 : -1);
      const off = isTail ? CL / 2 + 0.4 : (half - 1) / 2 * 0.8 - row * 0.8; // along the path: + is uphill
      return { seat, ch, tag, side, off, lat: side * SIDE, px: 0, py: 0, pz: 0, slipT: 0, fallT: 0, plant: 0, cool: 0, hitCd: 0, slips: 0, saves: 0, hits: 0, label: 0, bot: { t: 0, x: 0, y: 0.9, dig: -1 } };
    });

    // ----- the HUD: a funeral programme, the GRAMPA-O-METER, the altitude, the pastor -----
    hud.innerHTML = `<div class="pb-film"></div><div class="pb-card">IN LOVING MEMORY<b>GRAMPA</b><i>carried by his favourite idiots</i></div>
      <div class="pb-meter"><h4>GRAMPA-O-METER</h4><div class="pb-bar"><div class="pb-bub"></div></div><div class="pb-tip"></div></div>
      <div class="pb-clock"><span>4:00</span><small>TO THE GRAVE</small></div><div class="pb-alt"><b></b><span></span></div><div class="pb-drops"></div><div class="pb-say"></div>${F.map(() => '<div class="pb-dig"></div>').join('')}`;
    const el = { bub: hud.querySelector('.pb-bub'), tip: hud.querySelector('.pb-tip'), clock: hud.querySelector('.pb-clock'), clockT: hud.querySelector('.pb-clock span'), alt: hud.querySelector('.pb-alt b'), altT: hud.querySelector('.pb-alt span'), drops: hud.querySelector('.pb-drops'), say: hud.querySelector('.pb-say'), dig: [...hud.querySelectorAll('.pb-dig')] };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); sayT = 3.2; };
    const label = (f, cls, text, secs = 0) => { const e = el.dig[F.indexOf(f)]; e.className = 'pb-dig ' + cls; e.textContent = text; f.label = secs; };

    // ================= physics: the path's ramps and walls, the rocks, the coffin =================
    let ph = null, R = null, coffinB = null, grampsB = null;
    const rocks = [];
    createPhysics({ gravity: -16 }).then(p => {
      if (dead) { p.world.free(); return; } ph = p; R = p.RAPIER;
      for (let j = 0; j < NS; j++) {
        const sa = S0 + j * SEG, th = Math.atan(slope[j]), len = Math.hypot(SEG, slope[j] * SEG) + 0.4, ym = (H[j] + H[j + 1]) / 2, zm = -(sa + SEG / 2);
        const nY = Math.cos(th), nZ = Math.sin(th);
        ph.staticBox({ size: [HALF * 2 + 2, 1, len], pos: [0, ym - 0.5 * nY, zm - 0.5 * nZ], rot: [th, 0, 0], friction: 0.3 });
        for (const sx of [-1, 1]) ph.staticBox({ size: [0.8, 3, len], pos: [sx * (HALF + 0.4), ym + 1.5 * nY, zm + 1.5 * nZ], rot: [th, 0, 0], friction: 0.3 });
      }
      coffinB = ph.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, h(0) + LIFT, 0).setCcdEnabled(true));
      ph.world.createCollider(R.ColliderDesc.cuboid(0.38, 0.3, CL / 2).setMass(40).setFriction(0.15).setRestitution(0.15), coffinB);
      ph.link(coffinB, coffin);
    }).catch(e => console.warn('pallbearers physics', e));

    function spawnRock(lat, s0, r, vx = 0) {
      if (!ph) return null;
      if (rocks.length >= 12) killRock(rocks[0]);
      s0 = Math.min(s0 ?? S + 24 + rnd() * 8, TOP - 1.5); lat = lat ?? (rnd() * 2 - 1) * (HALF - 0.7); r = r ?? (rnd() < 0.15 ? 0.85 : 0.35 + rnd() * 0.3);
      const m = new THREE.Mesh(rockG, rockM); m.scale.setScalar(r); m.castShadow = L.sh; scene.add(m);
      const body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(lat, h(s0) + r + 0.4, -s0).setLinvel(vx, 0, 2.5 + rnd() * 2).setAngvel({ x: 3, y: 0, z: 0 }).setCcdEnabled(true));
      ph.world.createCollider(R.ColliderDesc.ball(r).setDensity(2.5).setFriction(0.7).setRestitution(0.3), body);
      ph.link(body, m); const k = { m, body, r, age: 0, hit: new Set() }; rocks.push(k); return k;
    }
    function killRock(k) { const i = rocks.indexOf(k); if (i >= 0) rocks.splice(i, 1); scene.remove(k.m); if (ph) ph.remove(k.body); }

    // ================= the climb =================
    let sink = 0, T = 0, phase = 'intro', pt = ctx.test ? 1 : 4, S = 0, LAT = 0, tilt = 0, tiltV = 0, drops = 0, nextRock = 5, slides = [], camS = -6, camL = 0, clock = CLOCK, push = 0, said = {}, dropSign = 1;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, rocks, TOP, def: null,
      get phase() { return phase; }, get s() { return S; }, set s(v) { S = v; }, get lat() { return LAT; }, get tilt() { return tilt; }, set tilt(v) { tilt = v; }, get drops() { return drops; }, get push() { return push; }, get ready() { return !!ph; }, get clock() { return clock; },
      slip: i => startSlip(F[i]), rock: (lat, s0, r) => spawnRock(lat, s0, r), coffinZ: () => coffinB ? coffinB.translation().z : 0,
    };
    for (const f of F) { ctx.screen(f.seat, { kind: 'stick', hint: 'UP to climb, lean to steer', buttons: [{ label: 'DIG IN', sub: 'when your phone buzzes' }] }); ctx.status(f.seat, { msg: 'Lift on three' }); }
    say('Lift on three.'); ctx.banner('PALLBEARERS', 'lift on three', ctx.test ? 0.8 : 3);

    function startSlip(f) {
      if (!f || phase !== 'climb' || f.slipT > 0 || f.fallT > 0) return;
      if (f.plant > 0) { f.saves++; label(f, 'ok', 'DUG IN', 0.8); return; } // already dug in: nothing happens
      f.slipT = 1.3; f.bot.dig = Math.random() < 0.75 ? 0.3 + Math.random() * 0.8 : 9;
      label(f, 'on', 'DIG IN!'); ctx.vibrate(f.seat, 350); ctx.status(f.seat, { msg: 'SLIPPING! DIG IN!' }); ctx.tone({ type: 'square', f0: 700, f1: 900, dur: 0.1, vol: 0.05 });
    }
    function slipped(f, why) {
      f.slipT = 0; f.fallT = 0.9; f.slips++; ctx.vibrate(f.seat, 200); snd('pb-slip', 'thud', 0.7, 0.8 + Math.random() * 0.3);
      const side = f.side || (Math.random() < 0.5 ? -1 : 1); tiltV += side * (why === 'rock' ? 1.6 : 1.25); tilt += side * 0.12;
      label(f, 'bad', why === 'rock' ? 'OOF' : 'SLIPPED', 1); ctx.status(f.seat, { msg: 'Slipped. That is a sip.' });
      if (Math.random() < 0.6) say(pickOf(why === 'rock' ? SAY.hit(f.seat.name) : SAY.slip(f.seat.name)));
    }
    function dropIt() {
      phase = 'drop'; pt = ctx.test ? 2 : 3.4; drops++; dropSign = Math.sign(tilt) || 1;
      ctx.banner('GRAMPA IS LOOSE', 'everybody drinks', ctx.test ? 1 : 2.4); say(pickOf(SAY.slide)); snd('pb-thud', 'thud', 1, 0.6);
      ctx.tone({ type: 'sawtooth', f0: 300, f1: 70, dur: 1.1, vol: 0.12 }); for (const f of F) { ctx.vibrate(f.seat, 500); f.slipT = 0; label(f, '', '', 0); ctx.status(f.seat, { msg: 'He is sliding! Run!' }); }
      lid.visible = false;
      if (coffinB) {
        coffinB.setBodyType(R.RigidBodyType.Dynamic, true); coffinB.setLinvel({ x: dropSign * 1.4, y: 2.2, z: 4.5 }, true); coffinB.setAngvel({ x: 0, y: dropSign * 0.8, z: -dropSign * 2.5 }, true);
        const t = coffinB.translation();
        grampsB = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(t.x + dropSign * 0.2, t.y + 0.6, t.z).setLinvel(dropSign * 2.2, 3.4, 5.5).setAngvel({ x: 2, y: 1, z: dropSign * 3 }).setCcdEnabled(true));
        ph.world.createCollider(R.ColliderDesc.cuboid(0.22, 0.14, 0.75).setMass(8).setFriction(0.05).setRestitution(0.2), grampsB); ph.link(grampsB, gramps); gramps.visible = true;
      }
    }
    function pickUp() {
      // the crew catches up to wherever he stopped: never further back than 18, always at least 3 lost
      const t = coffinB ? coffinB.translation() : { x: LAT, z: -S };
      S = clamp(-t.z, Math.max(0, S - 18), Math.max(0, S - 3)); LAT = clamp(t.x, -LATMAX, LATMAX); tilt = 0; tiltV = 0;
      if (coffinB) { coffinB.setBodyType(R.RigidBodyType.KinematicPositionBased, true); coffinB.setLinvel({ x: 0, y: 0, z: 0 }, true); coffinB.setAngvel({ x: 0, y: 0, z: 0 }, true); coffinB.setTranslation({ x: LAT, y: h(S) + LIFT, z: -S }, true); }
      if (grampsB) { ph.remove(grampsB); grampsB = null; } gramps.visible = false; lid.visible = true;
      phase = 'regroup'; pt = ctx.test ? 0.6 : 1.6; ctx.banner('PICK HIM UP', `${drops} drop${drops > 1 ? 's' : ''} so far`, ctx.test ? 0.6 : 1.6);
      for (const f of F) ctx.status(f.seat, { msg: 'Back under him' });
    }
    function finish(made) {
      phase = 'over'; pt = ctx.test ? 1.5 : made ? 7.5 : 5;
      for (const f of F) { f.slipT = 0; label(f, '', '', 0); }
      const best = made ? [...F].sort((a, b) => (a.slips - b.slips) || (b.saves - a.saves))[0] : null;
      G.results = F.map(f => ({ id: f.seat.uid, take: f.slips + drops + (made ? 1 : 2), give: f === best ? 2 : 0, win: made, note: f === best ? 'Steadiest pallbearer' : `${f.slips} slip${f.slips === 1 ? '' : 's'} · ${f.saves} dug in` }));
      G.headline = made ? (drops ? `Grampa made it to the top. Eventually. (${drops} drop${drops > 1 ? 's' : ''})` : 'Grampa made it to the top without a single drop') : 'Grampa is buried halfway up a mountain';
      if (made) { ctx.banner('HE MADE IT', 'raise a glass to grampa', pt); say(SAY.top); snd('pb-top', 'ding', 0.9); } else { ctx.banner('OUT OF TIME', 'everybody drinks 2', pt); say(SAY.late); }
      for (const f of F) { ctx.screen(f.seat, { kind: 'wait', title: made ? 'He made it' : 'Out of time', body: made ? 'Toast to grampa.' : 'He is buried right here now.' }); }
    }
    // a bot: pushes up, steers away from rocks it can see, leans against the tilt, digs in (usually)
    function bot(f, dt) {
      const b = f.bot; b.t -= dt;
      if (b.t <= 0) {
        b.t = 0.25 + Math.random() * 0.3; let want = -tilt * 1.4;
        for (const k of rocks) { const t = k.body.translation(), ks = -t.z, v = k.body.linvel(); if (ks > S - 0.5 && ks < S + 13 && v.z > 0.5 && Math.abs(t.x - LAT) < 1.5 + k.r) want = t.x > LAT ? -1 : 1; }
        const p = patchAt(S + 3, LAT + f.lat); if (p && !rocks.length) want += (p.l0 + p.l1) / 2 > LAT ? -0.6 : 0.6;
        b.x = clamp(want + (Math.random() - 0.5) * 0.3, -1, 1); b.y = 0.75 + Math.random() * 0.25;
      }
      let press = false; if (f.slipT > 0) { b.dig -= dt; if (b.dig <= 0 && b.dig > -1) { press = true; b.dig = -5; } }
      return { x: b.x, y: b.y, press };
    }

    const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
    G.update = dt => {
      T += dt; pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('on');
      const climbing = phase === 'climb';
      if (phase === 'intro' && pt <= 0 && ph) { phase = 'climb'; ctx.banner('LIFT', '', 0.8); say(pickOf(SAY.start)); ctx.sfx('ding'); for (const f of F) ctx.status(f.seat, { msg: 'Climb. Together.' }); }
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
          else if (f.cool <= 0) { f.plant = 0.5; f.cool = 0.9; f.ch.st.squash = 0.5; }
        }
        if (f.slipT > 0 && (f.slipT -= dt) <= 0) slipped(f, 'slip');
        if (f.fallT > 0) f.fallT -= dt;
        const busy = f.slipT > 0 || f.fallT > 0 || f.plant > 0;
        if (!busy) { sx += x; sy += Math.max(0, y); } live++;
        f.x = x;
      }
      push = live ? sy / live : 0;
      const lean = live ? sx / live : 0;

      if (climbing) {
        // forward: the march goes on by itself, slowly; everyone pushing makes it a climb. A tipping coffin is slower.
        const sp = SPEED * (0.32 + 0.68 * push) * (1 - 0.35 * Math.abs(tilt));
        S = Math.min(TOP, S + sp * dt); LAT = clamp(LAT + lean * 2.1 * dt, -LATMAX, LATMAX);
        // the GRAMPA-O-METER: a wobble that grows when the crew disagrees, slips kick it, and leaning against it rights it
        let spread = 0; for (const f of F) spread += Math.abs(f.x - lean); spread /= Math.max(1, F.length);
        const wob = (Math.sin(T * 1.3) + Math.sin(T * 2.9 + 1) * 0.6) * (0.06 + spread * 0.5 + push * 0.04) * slope[segOf(S)] * 3;
        tiltV += (wob - tilt * 1.4 + lean * 0.9) * dt * 2.2; tiltV *= Math.exp(-dt * 1.8); tilt += tiltV * dt; tilt *= Math.exp(-dt * 0.12);
        if (Math.abs(tilt) >= 1) dropIt();
        // feet on loose ground slip (and a little anywhere)
        for (const f of F) {
          if (f.slipT > 0 || f.fallT > 0) continue; const p = patchAt(S + f.off, LAT + f.lat);
          if (Math.random() < dt * (p ? PATCH[p.kind].rate : 0.004)) startSlip(f);
        }
        // rocks: every few seconds, more often higher up, and two rockslides
        const prog = S / TOP;
        if (ROCKS && (nextRock -= dt) <= 0) { nextRock = (2.6 + Math.random() * 1.6) / (1 + prog * 0.9) / ROCKS; const k = spawnRock(); if (k && Math.random() < 0.35) say(pickOf(SAY.rock)); }
        for (const [at, nm] of [[0.33, 'slide1'], [0.68, 'slide2']]) if (ROCKS && prog > at && !said[nm]) { said[nm] = 1; ctx.banner('ROCKSLIDE', 'lean together', 1.6); for (let i = 0; i < 4; i++) slides.push(0.35 * i); }
        if (prog > 0.5 && !said.half) { said.half = 1; say(SAY.half); }
        if (prog > 0.86 && !said.near) { said.near = 1; say(SAY.near); }
        if (S >= TOP) finish(true);
      }
      slides = slides.filter(t => { if (t - dt <= 0) { spawnRock((Math.random() * 2 - 1) * (HALF - 0.7), S + 20 + Math.random() * 5); return false; } return true; }).map(t => t - dt);

      // ----- physics: steer the coffin (kinematic), step, then see what the rocks hit -----
      if (ph) {
        if (phase !== 'drop' && coffinB) { E.set(pitch(S), 0, -tilt * 0.42); Q.setFromEuler(E); coffinB.setNextKinematicTranslation({ x: LAT, y: h(S) + LIFT + Math.abs(Math.sin(T * 5)) * 0.03 * push - sink, z: -S }); coffinB.setNextKinematicRotation(Q); }
        ph.step(dt);
        for (const k of [...rocks]) {
          k.age += dt; const t = k.body.translation(), ks = -t.z;
          if (ks < S - 10 || t.y < h(ks) - 4 || k.age > 16) { killRock(k); continue; }
          if (!climbing) continue;
          for (const f of F) {
            if (k.hit.has(f) || f.fallT > 0 || f.hitCd > 0) continue;
            if (Math.hypot(t.x - f.px, t.y - (f.py + 0.7), t.z - f.pz) < k.r + 0.42) { k.hit.add(f); f.hitCd = 1.2; f.hits++; slipped(f, 'rock'); snd('pb-rock', 'thud', 0.9, 0.7); const v = k.body.linvel(); k.body.setLinvel({ x: -v.x * 0.3 + (t.x > f.px ? 2 : -2), y: 2, z: v.z * 0.3 }, true); }
          }
          if (!k.hit.has(coffin) && Math.hypot(t.x - LAT, t.z + S) < CL / 2 + k.r && t.y > h(S) + LIFT - 0.6) { k.hit.add(coffin); tiltV += (t.x > LAT ? -1 : 1) * 1.1; snd('pb-rock', 'thud', 0.6, 1.2); }
        }
      }

      // ----- bodies: everyone in their spot round the coffin (or running after it) -----
      let cs = S, cl = LAT; if (phase === 'drop' && coffinB) { const t = coffinB.translation(); cs = -t.z; cl = t.x; }
      for (const f of F) {
        const st = f.ch.st, s = cs + f.off - (f.fallT > 0 ? 0.35 : 0), lat = clamp(cl + f.lat, -HALF + 0.3, HALF - 0.3), y = h(s);
        const k = phase === 'drop' ? Math.min(1, dt * 3.2) : phase === 'regroup' ? Math.min(1, dt * 6) : Math.min(1, dt * 14);
        if (T < 0.05) { f.px = lat; f.pz = -s; f.py = y; } else { f.px += (lat - f.px) * k; f.pz += (-s - f.pz) * k; f.py = h(-f.pz); }
        f.ch.root.position.set(f.px, f.py, f.pz); f.ch.root.rotation.y = phase === 'drop' ? 0 : PI; f.ch.root.rotation.z = phase === 'climb' ? tilt * 0.06 : 0;
        st.move = phase === 'over' ? 'cheer' : phase === 'drop' ? 'panic' : f.fallT > 0 ? 'sit' : f.slipT > 0 ? 'panic' : phase === 'intro' ? 'carry' : f.plant > 0 ? 'tug' : 'carry';
        st.rate = 3 + push * 9; if (phase === 'intro') st.rate = 0.5;
        f.ch.update(T, dt);
      }
      if (phase === 'over' && G.results[0] && G.results[0].win) { // walk him to the hole and lower him in
        LAT += (0 - LAT) * Math.min(1, dt * 2); tilt *= Math.exp(-dt * 4); const was = S; S = Math.min(TOP + 7, S + dt * 2.2); if (S >= TOP + 7 && was >= TOP + 7) sink = Math.min(LIFT + 0.5, sink + dt * 0.9);
      }

      // ----- camera: behind and below, looking up the mountain -----
      camS += (cs - camS) * Math.min(1, dt * (phase === 'drop' ? 4 : 2.2)); camL += (cl * 0.5 - camL) * Math.min(1, dt * 2);
      const back = phase === 'over' ? 10 : 8.2; camera.position.set(camL, h(camS - back) + 3.4, -(camS - back)); V.set(camL * 1.2, h(camS + 8) + 0.9, -(camS + 8)); camera.lookAt(V);
      sun.position.set(camL - 6, h(camS) + 14, -camS + 4); sun.target.position.set(camL, h(camS), -camS - 2);

      // ----- the HUD -----
      const tl = clamp(tilt, -1, 1); el.bub.style.left = (50 + tl * 41) + '%'; el.bub.classList.toggle('hot', Math.abs(tl) > 0.66);
      el.tip.textContent = Math.abs(tl) > 0.66 ? (tl > 0 ? '◀ LEAN LEFT ◀' : '▶ LEAN RIGHT ▶') : climbing && push < 0.3 ? 'PUSH UP TO CLIMB' : '';
      const sec = Math.ceil(clock), m = Math.floor(sec / 60); el.clockT.textContent = `${m}:${String(sec % 60).padStart(2, '0')}`; el.clock.classList.toggle('late', clock < 30 && phase !== 'over');
      el.alt.style.bottom = (clamp(cs / TOP, 0, 1) * 100) + '%'; el.altT.textContent = `${Math.round(1200 + cs * 26).toLocaleString('en-US')} FT`; el.altT.style.bottom = el.alt.style.bottom;
      el.drops.innerHTML = drops ? `DROPPED HIM <em>${drops}×</em>` : '';
      const W = innerWidth, Hh = innerHeight;
      F.forEach((f, i) => { const e = el.dig[i]; if (!e.className.includes(' ')) return; V.set(f.px, f.py + f.ch.height + 0.75, f.pz).project(camera); e.style.left = ((V.x * 0.5 + 0.5) * W).toFixed(0) + 'px'; e.style.top = ((0.5 - V.y * 0.5) * Hh).toFixed(0) + 'px'; });
    };
    G.onQuality = (lv, Lq) => { sun.castShadow = Lq.sh; sun.shadow.mapSize.set(Lq.map, Lq.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    G.dispose = () => {
      dead = true; ctx.canvas.style.filter = '';
      for (const f of F) f.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } });
      for (const o of own) o.dispose && o.dispose(); if (ph) { ph.world.free(); ph = null; }
      const st = document.getElementById('pb-css'); if (st) st.remove();
    };
    return G;
  },
};
