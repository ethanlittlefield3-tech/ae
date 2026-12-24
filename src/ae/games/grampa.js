// ---------- INSIDE GRAMPA: a tiny crew flies a pill-sized sub through grampa to fix his heart ----------
// A five minute co-op movie in eight scenes. It is grampa's 90th, his heart is quitting, and the vet has a shrink ray.
// The crew gets shrunk into the pill, the pill goes in his prune juice, and then: down the throat (falling cake, a
// cough), across the stomach (acid, bubbles, forty years of swallowed junk, drill through the wall), along the
// bloodstream (germs, the immune system on patrol, a fork: heart or big toe), through a clog of bacon, into the heart
// (shoot out the peanut stuck in the valve, then the whole crew is the pacemaker: tap BEAT on the beat, then ZAP), and
// out through the nose before the shrink wears off. ACHOO.
// One of you flies the pill each scene (it rotates). Everyone else aims a laser with the stick. Every phone is a stick
// and ONE button, and the button says what it does right now: FIRE, BOOST, DRILL, RAM, BEAT, ZAP, HOLD ON.
// Grampa's heart meter drains the whole trip; at zero he flatlines and the crew mashes ZAP. Three flatlines and he is
// gone. The rules that need no browser are in grampa-logic.js, the drawings in grampa-art.js.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { BRIEF, SCENES, sceneIndex, pilots, judge, beatGain, beatGap, beatCount, STRIKES, outcome, NOSTAT, tally, LINES, RANGE, wave, tough, waveStart } from './grampa-logic.js';
import * as A from './grampa-art.js';
// the library's files (games load models through ctx.lib; this game also takes one carpet texture from there)
const fitHeight = (o, h) => { const b = new THREE.Box3().setFromObject(o), k = h / ((b.max.y - b.min.y) || 1); o.scale.multiplyScalar(k); o.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(o); o.position.y -= b2.min.y; return o; };

const PI = Math.PI, V = THREE.Vector3, G_ = A.G_;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pick = a => a[(Math.random() * a.length) | 0];
const ZERO = { x: 0, y: 0, down: false, pressed: false };

export default {
  id: 'grampa', title: 'INSIDE GRAMPA', color: '#FF5A7A', phoneBg: '#26070f', music: 'grampa', musicVol: 0.4,
  tagline: "Grampa's heart is quitting. You're going in.",
  tags: ['Co-op movie', 'One tiny sub', '8 scenes'],
  story: 'Grampa\'s heart is stopping. You are tiny, in a tiny submarine, going in to fix it.',
  how: ['One of you steers. Everyone else shoots lasers at whatever is in the way.', 'Your button changes in every scene. Your phone says what it does.', 'Do not shoot Grampa. It hurts his heart.', 'At the heart, everyone taps BEAT on the beat.'],
  phone: 'Stick: steer or aim\nBig button: does what it says\nIt changes in every scene',
  drinks: 'Mess up: drink 1 (3 at most). Grampa dies: everyone drinks 2. He lives: everyone hands out.',
  wins: 'Get out before his heart stops three times. You all win together.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    const QS = new URLSearchParams(location.search), LEN = clamp(ctx.opt('grlen', 1), 0.1, 3);
    const R = rng(ctx.opt('seed', (Math.random() * 1e9) | 0)), PIL = pilots(n, R), FORK = R() < 0.5 ? -1 : 1;
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 260);
    scene.background = new THREE.Color(0x200508); scene.fog = new THREE.Fog(0x200508, 8, 46);
    const hemi = new THREE.HemisphereLight(0xffd0d8, 0x2a0610, 0.6); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d8, 0); sun.position.set(-6, 10, 8); scene.add(sun);
    const lampL = new THREE.PointLight(0xffc880, 0, 12, 1.4); lampL.position.set(3.6, 3.2, -3); scene.add(lampL);

    // ---------- the crew ----------
    const F = players.map((seat, i) => ({ seat, i, st: { ...NOSTAT, id: seat.uid }, sx: -0.5 + (i % 4) * 0.33, sy: -0.15 + (i >> 2) * 0.3, cool: 0, uiKey: '', msg: '', shrunk: false, spin: 0, hit: -1, btnWas: false, bot: { t: 0, tgt: null, hold: true, react: 0, mash: 0, tap: 9 } }));
    const color = f => ctx.color(f.seat);
    let pilotI = -1;
    const isPilot = f => f.i === pilotI;

    // ---------- the pill and the tiny crew in its bubble ----------
    const pill = A.makePill(); scene.add(pill.root);
    const pillLight = new THREE.PointLight(0xffc8b8, 0, 18, 1.3); pillLight.position.set(0, 0.9, -1.2); pill.root.add(pillLight);
    const spot = new THREE.SpotLight(0xffe0d0, 0, 34, 0.62, 0.55, 1.1); spot.position.set(0, 0.2, -1.2); const spotT = new THREE.Object3D(); spotT.position.set(0, -0.5, -12); pill.root.add(spot, spotT); spot.target = spotT;
    // stand-ins for the pill's two lights while the pill is out of sight (swallowed, popped): lights that came and went with it
    // changed the light count, and every shader in view was made again at the gulp. In step before every picture.
    const spareP = new THREE.PointLight(0x000000, 0, 1), spareS = new THREE.SpotLight(0x000000, 0, 1); spareP.visible = spareS.visible = false; scene.add(spareP, spareS);
    scene.onBeforeRender = () => { spareP.visible = spareS.visible = !pill.root.visible; };
    for (const f of F) { const ch = ctx.makeChar(f.seat.spec, { shadows: false }); ch.root.scale.setScalar(0.19); ch.root.position.copy(pill.seats[f.i % 7]); ch.root.rotation.y = PI; ch.st.move = 'drive'; pill.root.add(ch.root); f.mini = ch; }
    const PS = { d: 0, x: 0, y: 0, vx: 0, vy: 0, spd: 0, boost: 0, cd: 0, hull: 100, knock: 0, grow: 1, slow: 0, sticky: 0, roll: 0, fly: false, lock: false };

    // ---------- the living room (the first and last scenes) ----------
    const room = new THREE.Group(); scene.add(room);
    const gp = A.makeGrampa(); gp.root.position.set(0, 0, -2.6); room.add(gp.root);
    const glass = A.makeGlass(); room.add(glass); const cake = A.makeCake(); room.add(cake);
    const vet = ctx.makeChar({ head: 4, arms: 1, legs: 3, color: 6 }, { shadows: false }); vet.root.position.set(-4.6, 0, 1.6); vet.root.rotation.y = PI * 0.62; room.add(vet.root);
    const shrinkRay = A.makeRay(); shrinkRay.rotation.x = -PI / 2; vet.hold(shrinkRay);
    const big = F.map(f => { const ch = ctx.makeChar(f.seat.spec, { shadows: false }); room.add(ch.root); return ch; });
    const crewSpot = i => { const k = n > 1 ? i / (n - 1) : 0.5; return [-3.3 + k * 6.6, 3.0 - Math.sin(k * PI) * 0.6]; };
    const blob = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 20).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })), 12); blob.frustumCulled = false; room.add(blob);
    {
      // honey oak boards, a hundred years of slippers on them
      const fc = document.createElement('canvas'); fc.width = fc.height = 512; { const x = fc.getContext('2d'), r = rng(90);
        for (let k = 0; k < 8; k++) { let y = -r() * 300; while (y < 512) { const h = 170 + r() * 190, v = 0.86 + r() * 0.22; x.fillStyle = `rgb(${178 * v | 0},${122 * v | 0},${74 * v | 0})`; x.fillRect(k * 64, y, 64, h); x.strokeStyle = '#5a341c55'; for (let q = 0; q < 5; q++) { const gx = k * 64 + 6 + r() * 52; x.beginPath(); x.moveTo(gx, y); x.bezierCurveTo(gx + 5, y + h * 0.3, gx - 5, y + h * 0.6, gx + 2, y + h); x.stroke(); } x.fillStyle = '#3a2010'; x.fillRect(k * 64, y, 64, 2); y += h; } x.fillStyle = '#3a2010'; x.fillRect(k * 64, 0, 2, 512); } }
      const floorT = keep(new THREE.CanvasTexture(fc)); floorT.colorSpace = THREE.SRGBColorSpace; floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(5, 3.4); floorT.anisotropy = 4;
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(34, 22).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.7 }))); floor.position.z = 3; room.add(floor);
      const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(34, 12)), keep(new THREE.MeshStandardMaterial({ map: keep(A.wallpaperTex()), roughness: 0.9 }))); wall.position.set(0, 6, -5.2); room.add(wall);
      const bits = Gp(
        P(G_.box(34, 0.4, 0.1), 0xe8e0d0, [0, 0.2, -5.12]), P(G_.box(34, 0.12, 0.12), 0xe8e0d0, [0, 4.6, -5.1]),
        // the window, the picture, the clock
        ...[[0, 1.25, 3.4, 0.16], [0, -1.25, 3.6, 0.2], [-1.65, 0, 0.16, 2.6], [1.65, 0, 0.16, 2.6], [0, 0, 0.1, 2.5], [0, 0, 3.3, 0.1]].map(([x, y, w, h]) => P(G_.box(w, h, 0.16), 0xf4efe6, [-5.6 + x, 3.6 + y, -5.06])),
        P(G_.cyl(0.05, 0.05, 4.8, 8), 0x6a4a2a, [-5.6, 5.0, -4.98], { r: [0, 0, PI / 2] }), ...[-1, 1].map(sd => P(G_.box(0.75, 3.1, 0.14), 0x8a2a3a, [-5.6 + sd * 2.05, 3.45, -4.98], { r: [0, 0, sd * 0.03] })),
        P(G_.box(1.6, 1.2, 0.08), 0x6a4a2a, [4.6, 3.4, -5.12]), P(G_.box(1.4, 1.0, 0.09), 0x8ac0e0, [4.6, 3.4, -5.1]), P(G_.box(1.4, 0.4, 0.1), 0x4a8a4a, [4.6, 3.1, -5.09]), P(G_.sph(0.16, 10, 8), 0xffd23a, [4.2, 3.7, -5.05]),
        P(G_.cyl(0.5, 0.5, 0.08, 20), 0xf4f4f4, [1.6, 4.0, -5.12], { r: [PI / 2, 0, 0] }), P(G_.tor(0.5, 0.05, 20), 0x6a4a2a, [1.6, 4.0, -5.08]), P(G_.box(0.04, 0.34, 0.02), 0x111111, [1.6, 4.1, -5.04]), P(G_.box(0.26, 0.04, 0.02), 0x111111, [1.72, 4.0, -5.04]),
        // the coffee table and the side table
        P(G_.box(3.0, 0.12, 1.5), 0x8a5a32, [0, 0.82, 0.6]), ...[[-1.35, 0], [1.35, 0]].flatMap(([x]) => [P(G_.box(0.12, 0.8, 0.12), 0x6a4022, [x, 0.4, 0.0]), P(G_.box(0.12, 0.8, 0.12), 0x6a4022, [x, 0.4, 1.2])]),
        P(G_.cyl(0.85, 0.85, 0.1, 24), 0x8a5a32, [3.2, 1.05, -1.4]), P(G_.cyl(0.12, 0.2, 1.0, 12), 0x6a4022, [3.2, 0.5, -1.4]), P(G_.cyl(0.5, 0.5, 0.06, 16), 0x6a4022, [3.2, 0.03, -1.4]),
        // a bunting line over the chair
        ...[...Array(13)].map((_, k) => P(G_.cone(0.22, 0.42, 3), [0xff6a2b, 0xffd23a, 0x57d26b, 0x3aa8ff, 0xff6fb5][k % 5], [-4.8 + k * 0.8, 5.0 - Math.sin(k / 12 * PI) * 0.5, -5.0], { r: [PI, 0, 0] })),
      );
      bake(bits, [], { shadows: false }); room.add(bits);
      const nightT = keep(A.canvasTex(256, 192, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1240'); g.addColorStop(1, '#3a2a6a'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`; x.fillRect(Math.random() * W, Math.random() * H * 0.8, 2, 2); } x.fillStyle = '#fff6d0'; x.beginPath(); x.arc(W * 0.72, H * 0.3, 22, 0, 7); x.fill(); x.fillStyle = '#1a1840'; x.fillRect(0, H * 0.82, W, H); for (let i = 0; i < 9; i++) x.fillRect(i * 30, H * (0.62 + Math.random() * 0.15), 22, H); }));
      const win = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.3, 2.5)), keep(new THREE.MeshBasicMaterial({ map: nightT }))); win.position.set(-5.6, 3.6, -5.1); room.add(win);
      const banner = new THREE.Mesh(keep(new THREE.PlaneGeometry(5.2, 1.0)), keep(new THREE.MeshBasicMaterial({ map: keep(A.textTex(['HAPPY 90TH GRAMPA'], { w: 1024, h: 196, bg: '#FFD23A', fg: '#7a1028', size: 120 })) }))); banner.position.set(0, 5.6, -5.05); room.add(banner);
      cake.position.set(3.2, 1.1, -1.4); glass.position.set(0.9, 0.88, 0.75);
      // a few things from the furniture kit around the edges (they arrive when they have loaded)
      const put = (file, h, x, z, ry = 0) => ctx.lib(`kenney-furniture/${file}.glb`, { shadows: false }).then(m => { if (dead) return; fitHeight(m, h); m.position.x = x; m.position.z = z; m.rotation.y = ry; room.add(m); }).catch(() => { });
      put('lampRoundFloor', 3.6, -3.4, -3.8); put('televisionVintage', 1.6, -7.2, -3.6, 0.5); put('bookcaseOpen', 3.4, 7.6, -4.4); put('pottedPlant', 1.8, 5.6, -3.6); put('rugRound', 0.05, 0, 0.6);
    }
    let dead = false;

    // ---------- shared effects: laser beams, sparks, scorch marks, floating bits ----------
    const mkI = (geo, mat, max, parent = scene) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), max); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(m); return m; };
    const beamM = mkI(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), 80);
    const sparkM = mkI(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }), 260);
    const burnM = mkI(new THREE.CircleGeometry(1.5, 12), new THREE.MeshBasicMaterial({ map: keep(A.scorchTex()), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 60);
    const floatM = mkI(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, opacity: 0.55 }), 140);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V1 = new V(), V2 = new V(), V3 = new V(), S3 = new V(), C1 = new THREE.Color(), UP = new V(0, 1, 0), Z = new V(0, 0, 1);
    const beams = [], sparks = [], burns = [];
    const burst = (p, col, k = 12, sp = 3, s = 0.06, life = 0.5) => { for (let i = 0; i < k && sparks.length < 260; i++) { const a = Math.random() * PI * 2, b = Math.acos(2 * Math.random() - 1); sparks.push({ x: p.x, y: p.y, z: p.z, vx: Math.sin(b) * Math.cos(a) * sp * (0.4 + Math.random()), vy: Math.cos(b) * sp * (0.4 + Math.random()), vz: Math.sin(b) * Math.sin(a) * sp * (0.4 + Math.random()), t: life * (0.6 + Math.random() * 0.6), col, s: s * (0.6 + Math.random() * 0.8) }); } };
    const floaters = []; let floatCol = 0xffffff, floatSize = 0.05, floatDrift = new V();
    for (let i = 0; i < 140; i++) floaters.push({ p: new V((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 30), s: 0.4 + Math.random(), ph: Math.random() * 9 });

    // ---------- the HUD ----------
    hud.insertAdjacentHTML('beforeend', `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div><div class="tint"></div>
      <div class="obj"><i></i><b></b><div class="tm"><u></u></div><div class="pil"></div></div>
      <div class="gramp"><canvas width="300" height="70"></canvas><div class="hp"><b>60</b><small>GRAMPA</small></div><div class="lives"><i></i><i></i><i></i></div></div>
      <div class="hull"><i>THE PILL</i><div class="bar"><u></u></div></div>
      <div class="xhs"></div><div class="pops">${'<div class="pop"></div>'.repeat(16)}</div>
      <div class="rhythm"><canvas width="1100" height="150"></canvas><div class="meter"><i>PACEMAKER</i><div class="mb"><u></u></div></div></div>
      <div class="press"><i></i><div class="pb"><u></u></div></div>
      <div class="who"></div><div class="alert"></div><div class="card"><em></em><h2></h2><p></p></div><div class="radio"><i></i><span></span></div><div class="stamp"></div><div class="fade"></div>`);
    const $ = s => hud.querySelector(s);
    const el = { obj: $('.obj'), objI: $('.obj i'), objB: $('.obj b'), tm: $('.obj .tm u'), pil: $('.obj .pil'), gramp: $('.gramp'), ecg: $('.gramp canvas'), hp: $('.gramp .hp b'), lives: [...hud.querySelectorAll('.gramp .lives i')], hull: $('.hull'), hullU: $('.hull .bar u'),
      xhs: $('.xhs'), pops: [...hud.querySelectorAll('.pop')], rhythm: $('.rhythm'), rc: $('.rhythm canvas'), meter: $('.rhythm .meter u'), press: $('.press'), pressI: $('.press i'), pressU: $('.press .pb u'), alert: $('.alert'), card: $('.card'), radio: $('.radio'), radioI: $('.radio i'), radioS: $('.radio span'), stamp: $('.stamp'), fade: $('.fade'), tint: $('.tint'), vig: $('.vig'), who: $('.who') };
    for (const f of F) { const d = document.createElement('div'); d.className = 'xh'; d.style.setProperty('--pc', color(f)); d.innerHTML = `<b></b><span>${esc(f.seat.name)}</span>`; el.xhs.appendChild(d); f.xh = d; const w = document.createElement('i'); w.style.setProperty('--pc', color(f)); w.textContent = f.seat.name; $('.who').appendChild(w); f.chip = w; f.chipK = ''; }
    const g2 = el.ecg.getContext('2d'), rc2 = el.rc.getContext('2d'), trace = new Float32Array(120); let tracei = 0, traceAcc = 0, beatPh = 0;
    const card = (em, h, p) => { el.card.querySelector('em').textContent = em; el.card.querySelector('h2').textContent = h; el.card.querySelector('p').textContent = p; el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on'); };
    let radioT = 0;
    const radio = (who, text, secs = 3.2) => { el.radioI.textContent = who; el.radioS.textContent = text; el.radio.classList.add('on'); radioT = TEST ? secs : Math.max(secs, 1 + 0.35 * text.split(' ').length); };
    // a big word stays until alertOff, or for `secs` of the game's own time (a page timer would run on while the game is paused)
    let alertT = 0;
    const alertOn = (text, cls = '', secs = 0) => { el.alert.textContent = text; el.alert.className = 'alert on ' + cls; alertT = secs; }, alertOff = () => { el.alert.className = 'alert'; alertT = 0; };
    const pops = [], LAID = [...Array(9)].map(() => ({ x: 0, y: 0, w: 0 })); let popI = 0;
    // the same words again within a moment count up on the pop-up that is there ("NOSE HAIR x5") instead of piling on top of it
    const pop = (p, text, cls = '', col = '') => {
      const same = pops.find(x => x.text === text && x.col === col && 1.3 - x.t < 0.7);
      if (same) { same.k++; same.t = 1.3; same.p.copy(p); same.d.textContent = `${text} ×${same.k}`; return; }
      const d = el.pops[popI++ % el.pops.length]; d.textContent = text; d.className = 'pop ' + cls; d.style.color = col; void d.offsetWidth; d.classList.add('on');
      const o = pops.findIndex(x => x.d === d); if (o >= 0) pops.splice(o, 1); pops.push({ d, p: p.clone(), t: 1.3, text, col, k: 1 });
    };
    let owT = 0;
    if (!TEST) for (const [nm, f] of [['gr-zap', 'kenney-scifi/forceField_000.ogg'], ['gr-boom', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['gr-squish', 'kenney-impact/impactSoft_heavy_001.ogg'], ['gr-crunch', 'kenney-scifi/explosionCrunch_002.ogg'], ['gr-clank', 'kenney-impact/impactMetal_light_001.ogg'], ['gr-win', 'kenney-jingles/jingles_PIZZI09.ogg'], ['gr-lose', 'kenney-jingles/jingles_SAX07.ogg']]) ctx.sound(nm, f);
    let pewT = 0;
    const pew = () => { if (pewT > 0) return; pewT = 0.06; ctx.tone({ type: 'sawtooth', f0: 1400, f1: 300, dur: 0.07, vol: 0.022 }); };
    const lubdub = (v = 1) => { ctx.tone({ type: 'sine', f0: 75, f1: 40, dur: 0.16, vol: 0.16 * v }); ctx.tone({ type: 'sine', f0: 62, f1: 38, dur: 0.14, vol: 0.1 * v, at: 0.2 }); };

    // ---------- grampa's heart, the pill's hull, the scene ----------
    let heart = 62, deaths = 0, T = 0, st = 0, si = -1, S = null, ev = null, trans = null, shake = 0, bpm = 96, ended = false, lifeOver = false;
    const things = [];
    const hurtGrampa = (v, p, line = true) => { heart -= v; if (line && p && owT <= 0) { owT = 1.4; pop(p, pick(LINES.ow), 'ow'); } };
    const hurtPill = (v, p, why) => { PS.hull -= v; PS.knock = Math.max(PS.knock, Math.min(1, v / 14)); shake = Math.max(shake, Math.min(0.6, v / 25)); if (p) burst(p, 0xffffff, 8, 3, 0.05); if (why) pop(p || pillPos(), why, 'bad'); ctx.sfx('gr-clank', 0.5, 0.9 + Math.random() * 0.3); };
    const score = (f, v, p, text) => { if (!f) return; f.st.pts += v; if (text && p) pop(p, text, 'good', color(f)); };
    const pillPos = () => pill.root.position.clone();

    // ---------- scenes ----------
    const GUNS = Math.max(1, n - 1);
    // fill a run with waves: `each(spot, d, wave)` makes one thing where the pill will meet it
    function waves(s, from, to, gap, fall, each, skip = () => false) {
      let k = R() * 3 | 0; for (let m = from; m < to; m += gap, k++) { if (skip(m)) continue; const w = wave(k, GUNS, R), v = s.base / LEN; for (const q of w.spots) each(q, waveStart(m + q.dz, v, fall), w); }
    }
    const spinTo = (t, dt) => { t.a += t.tw * dt; t.x = Math.cos(t.a) * t.rr; t.y = Math.sin(t.a) * t.rr; };
    const F0 = A.frame(), F1 = A.frame();
    function newSet(id, o = {}) {
      const g = new THREE.Group(); scene.add(g); things.length = 0; burns.length = 0;
      return { id, g, trash: [], run: null, fly: false, room: () => 2, base: 3.5, phase: 'go', p: 0, U: null, ims: {}, btnPilot: 'BOOST', btnGun: 'FIRE', hintPilot: 'Fly the pill', hintGun: 'Aim your laser', update() { }, bot: null, wall: null, ...o };
    }
    const trash = (s, x) => { s.trash.push(x); return x; };
    function dropSet(s) { if (!s) return; scene.remove(s.g); for (const x of s.trash) x.dispose && x.dispose(); s.g.traverse(o => { if (o.isMesh && o.geometry && !own.includes(o.geometry)) o.geometry.dispose(); }); s.exit && s.exit(); }
    // instanced kinds of thing: one InstancedMesh per kind, drawn from the alive things each frame
    const kindIM = (s, k, geo, mat, max) => { const m = new THREE.InstancedMesh(trash(s, geo), trash(s, mat), max); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.g.add(m); s.ims[k] = m; return m; };
    const thing = o => { const t = { alive: true, hp: 1, r: 0.5, shoot: true, solid: true, pos: new V(), q: new THREE.Quaternion(), s: 1, spin: new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), sp: 1 + Math.random() * 2, ...o }; things.push(t); return t; };
    const wetMat = (col, { vc, ...o } = {}) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.05, vertexColors: !!vc, ...o });

    // the living room: the crew gets shrunk, the pill goes in the prune juice, grampa drinks it
    function setShrink() {
      const s = newSet('shrink', { cam: 'room' });
      room.visible = true; pill.root.visible = true; pill.root.scale.setScalar(0.16); pill.root.position.set(-0.5, 0.97, 0.75); pill.root.rotation.set(0, 0.6, 0);
      for (const f of F) { f.mini.root.visible = false; f.shrunk = false; }
      F.forEach((f, i) => { const [x, z] = crewSpot(i); big[i].root.visible = true; big[i].root.scale.setScalar(1); big[i].root.position.set(x, 0, z); big[i].root.rotation.y = Math.atan2(-x * 0.2, 1); big[i].st.move = 'stand'; });
      s.beams = []; s.t2 = 0;
      radio('GRAMPA', pick(LINES.shrink)); s.vetT = 2.4;
      s.update = dt => {
        if (s.vetT > 0 && (s.vetT -= dt) <= 0) radio('THE VET', LINES.vet[0], 3.4);
        if (s.phase === 'go') {
          for (const f of F) if (!f.shrunk && (inp(f).pressed || st > (f.seat.on === false ? 2.5 : 10 * LEN))) shrinkOne(f);
          if (F.every(f => f.shrunk) && !F.some(f => f.zap > 0)) { s.phase = 'plop'; s.t2 = 0; radio('THE VET', 'In you go. Into the prune juice.', 2.4); }
        } else if (s.phase === 'plop') {
          s.t2 += dt; const k = clamp(s.t2 / 0.9, 0, 1);
          pill.root.position.set(lerp(-0.5, 0.9, k), 0.97 + Math.sin(k * PI) * 1.1 - k * 0.12, 0.75); pill.root.rotation.z = k * 6;
          if (k >= 1) { s.phase = 'drink'; s.t2 = 0; burst(new V(0.9, 1.4, 0.75), 0x6a2450, 14, 2, 0.04); ctx.tone({ type: 'sine', f0: 600, f1: 200, dur: 0.2, vol: 0.06 }); pill.root.visible = false; }
        } else if (s.phase === 'drink') {
          s.t2 += dt; const k = clamp(s.t2 / 1.6, 0, 1);
          if (s.t2 > 0.3 && !s.said) { s.said = 1; radio('GRAMPA', 'Ooh, prune juice. Don\'t mind if I do.', 2.6); }
          if (k >= 0.85 && !s.gulp) { s.gulp = 1; ctx.tone({ type: 'sine', f0: 320, f1: 70, dur: 0.4, vol: 0.12 }); alertOn('GULP', 'gulp'); shake = 0.5; }
          if (s.t2 > 2.6) { alertOff(); cutTo(sceneIndex('throat'), '#1a0306'); }
        }
      };
      s.armR = () => s.phase === 'drink' ? clamp(s.t2 / 1.1, 0, 1) : 0;
      return s;
    }
    function shrinkOne(f) {
      f.shrunk = true; f.zap = 0.7; const ch = big[f.i]; ch.st.move = 'panic';
      beams.push({ a: new V().setFromMatrixPosition(shrinkRay.matrixWorld), b: ch.root.position.clone().setY(1.1), col: 0x5ac8ff, t: 0.35, w: 0.06 });
      ctx.sfx('gr-zap', 0.5, 1.4 + Math.random() * 0.3); ctx.vibrate(f.seat, 120); burst(ch.root.position.clone().setY(1), 0x9fe8ff, 16, 2.5, 0.06);
    }

    // a tube scene: the wall around a run. col/rad shape it; the set flies the pill down it
    function tubeSet(id, pts, o) {
      const s = newSet(id, { fly: true, ...o }); const run = A.makeRun(pts, { up0: o.up0 || [0, 1, 0] }); s.run = run;
      s.U = A.wallUniforms(); Object.entries(o.wave || {}).forEach(([k, v]) => { s.U[k].value = v; });
      const mat = trash(s, A.wallMat(s.U, { map: trash(s, o.tex), ...(o.mat || {}) }));
      s.rad = o.rad; s.wall = A.tubeMesh(run, o.rad, o.col, mat, { M: 32, uv: o.uv || [2, 0.16] }); s.g.add(s.wall);
      scene.background.set(o.bg); scene.fog.color.set(o.bg); scene.fog.near = o.fog[0]; scene.fog.far = o.fog[1];
      hemi.color.set(o.hemi[0]); hemi.groundColor.set(o.hemi[1]); hemi.intensity = o.hemi[2];
      return s;
    }

    // SCENE 2: THE GULP. Mouth, teeth, the dangly bit, then a long slide down the throat with the food he swallowed
    function setThroat() {
      const pts = [[0, 0, 10], [0, 0, 2], [0, -0.3, -6], [0, -1.6, -13], [0, -5, -18.5], [0.6, -11, -21], [1.6, -20, -21.5], [0.4, -30, -20.5], [-1.4, -40, -21.2], [-0.4, -50, -22.6], [1.2, -60, -22], [0.6, -70, -21], [0, -80, -21], [0, -86, -21]];
      const mouth = d => clamp(1 - (d - 16) / 9, 0, 1), C = new THREE.Color();
      const s = tubeSet('throat', pts, {
        rad: (d, a) => { const m = mouth(d), r = lerp(2.35 + Math.sin(d * 0.37) * 0.12, 3.7, m) * (d < 1.5 ? 0.85 + d * 0.1 : 1); return r * (1 - m * 0.36 * Math.max(0, -Math.sin(a)) ** 2) + A.wobble(d * 0.4, a * 2, 0) * 0.08; },
        col: (d, a, c) => { const m = mouth(d), tongue = m * Math.max(0, -Math.sin(a)) ** 2; c.setHex(0xd8707e).lerp(C.setHex(0xa83848), clamp((d - 20) / 70, 0, 0.75)).lerp(C.setHex(0xee98a6), tongue * 0.8); if (m > 0 && Math.sin(a) > 0.4) c.lerp(C.setHex(0xc2566a), 0.5 * m * (0.5 + 0.5 * Math.sin(a * 22))); },
        tex: A.veinTex(11, { veins: 7 }), bg: 0x2a070c, fog: [6, 40], hemi: [0xffc0c8, 0x3a0a12, 0.94], wave: { uAmp: 0.32, uK: 0.32, uW: 4.2 }, mat: { emissive: 0x3a0610, ei: 0.5 }, base: 5.4,
        room: d => { const m = mouth(d); return lerp(2.35, 3.0, m); },
      });
      // the dentures at the door: they clamp shut behind you
      const teeth = new THREE.Group(); s.g.add(teeth); { A.runAt(s.run, 3.2, F0); teeth.position.copy(F0.p); teeth.lookAt(V1.copy(F0.p).add(F0.t)); }
      const jaw = (up) => { const g = Gp(P(G_.tor(3.1, 0.5, 26, PI), 0xe87a8a, [0, 0, 0], { r: [0, 0, up ? 0 : PI] })); for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * PI * (up ? 1 : -1) + (up ? 0 : 0); g.add(P(G_.box(0.48, 0.7, 0.36), 0xfbf8ee, [Math.cos(a) * 2.7, Math.sin(a) * 2.7 - (up ? 0.25 : -0.25), 0], { r: [0, 0, a - PI / 2] })); } bake(g, [], { shadows: false }); return g; };
      const top = jaw(true), bot = jaw(false); teeth.add(top, bot);
      // the uvula: the dangly bit at the back of the mouth. Touch it and he coughs
      A.runAt(s.run, 15.5, F0); const uv = Gp(P(G_.cap(0.42, 1.2), 0xe07888, [0, -0.85, 0]), P(G_.sph(0.5, 14, 10), 0xe58a98, [0, -1.55, 0])); bake(uv, [], { shadows: false });
      const uvP = new THREE.Group(); uvP.position.copy(F0.p).addScaledVector(F0.u, 2.75); uvP.quaternion.setFromRotationMatrix(M4.makeBasis(F0.r, F0.u, V1.copy(F0.t).negate())); uvP.add(uv); s.g.add(uvP);
      const uvT = thing({ k: 'uvula', r: 0.62, shoot: false, solid: true, hp: 99, onBump() { if (!s.coughed) { radio('GRAMPA', LINES.uvula, 2.4); cough(); } hurtPill(5, pillPos(), 'TICKLED IT'); } });
      // the food falling down with you
      const kinds = Object.keys(A.FOODS); for (const k of kinds) kindIM(s, k, A.foodGeo(k), wetMat(0xffffff, { vc: true, roughness: 0.45 }), 24);
      let fi = R() * 6 | 0; const FALL = 1.4;
      waves(s, 34, s.run.len - 8, 9.5, FALL, (q, d, w) => { const k = kinds[fi++ % kinds.length]; thing({ k, d, a: q.a, rr: q.r, tw: w.spin, hp: tough(A.FOODS[k].hp, GUNS), r: A.FOODS[k].r, fall: FALL, name: A.FOODS[k].name, pts: k === 'teeth' ? 3 : 2, onBump(t) { t.alive = false; hurtPill(12, t.pos, 'CRASH'); pilotGoof('crash'); burst(t.pos, 0xffe0c0, 14, 3, 0.07); } }); });
      s.cough = () => cough();
      function cough() {
        if (s.coughed) return; s.coughed = true;
        holdOn("HE'S GONNA COUGH! HOLD ON", 2.4 * Math.max(0.6, LEN), k => { radio('GRAMPA', LINES.cough, 2.4); PS.spd = -9 - k * 3.5; shake = 1; ctx.sfx('gr-boom', 0.9); ctx.noise({ dur: 0.7, vol: 0.25, f: 500 }); for (const t of things) if (t.d != null) t.d -= 6; });
      }
      s.update = dt => {
        const ch = clamp((st - 1.1) / 0.5, 0, 1); top.rotation.x = -0.9 * (1 - ch); bot.rotation.x = 0.9 * (1 - ch); if (ch >= 1 && !s.chomp) { s.chomp = 1; ctx.sfx('gr-clank', 0.8, 0.6); shake = 0.4; }
        uvP.rotation.z = Math.sin(T * 1.7) * 0.25; uvP.updateMatrixWorld(); uvT.pos.setFromMatrixPosition(uv.matrixWorld).addScaledVector(uvP.up.set(0, 1, 0).applyQuaternion(uvP.quaternion), -1.5);
        for (const t of things) if (t.d != null) { t.d += t.fall * dt; spinTo(t, dt); A.runPoint(s.run, t.d, t.x, t.y, t.pos, F1); t.q.setFromAxisAngle(t.spin, T * t.sp); }
        if (!s.coughed && PS.d > s.run.len * 0.5) cough();
        s.p = PS.d / s.run.len; if (PS.d >= s.run.len - 1.5 && !trans) { ctx.noise({ dur: 0.6, vol: 0.2, f: 700 }); cutTo(sceneIndex('stomach'), '#4a6a10'); }
      };
      s.say = [3, () => radio('GRAMPA', pick(LINES.throat))];
      return s;
    }

    // SCENE 3: THE STOMACH. A cave with an acid lake. Bubbles come up, junk bobs about, and the way out is through the wall
    function setStomach() {
      const s = newSet('stomach', { fly: true, base: 4.1, btnPilot: 'BOOST' });
      const RX = 17, RY = 10, RZ = 11, bump = (x, y, z) => 0.05 * Math.sin(z * 9 + y * 4) + 0.03 * A.wobble(x * 3, y * 3, z * 3);
      const U = A.wallUniforms(); U.uAmp.value = 0.25; U.uK.value = 0.6; U.uW.value = 1.4; s.U = U;
      const C = new THREE.Color(), mat = trash(s, A.wallMat(U, { map: trash(s, A.veinTex(21, { veins: 6 })), bump: 1.2, emissive: 0x3a1408, ei: 0.45 }));
      const ch = A.chamber(RX, RY, RZ, mat, { bump, col: (x, y, z, c) => c.setHex(0xd88068).lerp(C.setHex(0xc8b050), clamp(-y * 1.6 - 0.2, 0, 0.8)).lerp(C.setHex(0xb85a50), 0.3 + 0.3 * Math.sin(z * 9 + y * 4)) }); s.g.add(ch);
      s.run = A.makeRun([[-16, 7.4, 0], [-11, 3.5, 2], [-6, 0.6, 5], [0, -0.2, 6.4], [6, 0.4, 5], [10, 1.2, 1], [9, 1.5, -4], [4, 0.4, -6.4], [-2, -0.2, -6], [-6.5, 0.4, -2], [-3.5, 0.6, 2.2], [3, 0, 1.6], [8.5, -0.3, 0.6], [12.5, 0, 0], [14.4, 0, 0]], { level: true }); // (up on the stick is away from the acid all the way round)
      s.room = () => 3.4;
      scene.background.set(0x2a1006); scene.fog.color.set(0x2a1006); scene.fog.near = 8; scene.fog.far = 52; hemi.color.set(0xffd8b0); hemi.groundColor.set(0x6a8a20); hemi.intensity = 1.15;
      // the acid: a green lake that sloshes, rises, and eats pills
      const aU = { uT: { value: 0 } }, aMat = trash(s, new THREE.MeshStandardMaterial({ color: 0xffffff, map: trash(s, A.acidTex()), emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.16, transparent: true, opacity: 0.94 })); aMat.emissiveMap = aMat.map;
      aMat.onBeforeCompile = sh => { sh.uniforms.uT = aU.uT; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.z += sin(position.x * 0.45 + uT * 1.7) * 0.22 + sin(position.y * 0.6 - uT * 1.3) * 0.18;'); };
      const acid = new THREE.Mesh(trash(s, new THREE.CircleGeometry(17.5, 64, 0, PI * 2)), aMat); acid.geometry = trash(s, new THREE.PlaneGeometry(36, 24, 48, 32)); acid.rotation.x = -PI / 2; s.g.add(acid);
      s.acid = -4.6; s.surge = 0;
      const acidY = (x, z) => s.acid + s.surge + Math.sin(x * 0.45 + T * 1.7) * 0.22 + Math.sin(-z * 0.6 - T * 1.3) * 0.18;
      s.acidY = acidY;
      // the junk he swallowed over the years
      for (const j of A.JUNK) kindIM(s, j.k, A.junkGeo(j.k), wetMat(0xffffff, { vc: true, roughness: 0.35, metalness: 0.2 }), 1);
      A.JUNK.forEach((j, i) => { const x = -11 + i * 3.2 + R(), z = (R() - 0.5) * 7; thing({ k: j.k, x, z, solid: false, hp: 1, r: 0.7, name: j.name, junk: true, ph: R() * 9 }); });
      // bubbles of acid that come up under you
      kindIM(s, 'bub', A.bubbleGeo(), trash(s, new THREE.MeshStandardMaterial({ color: 0xd8ff6a, emissive: 0x6a9a10, emissiveIntensity: 0.6, roughness: 0.05, transparent: true, opacity: 0.6, depthWrite: false })), 24);
      s.bubT = 1.5;
      // the X on the far wall
      const wx = RX * (1 + bump(1, 0, 0)) - 0.12, X = new THREE.Mesh(trash(s, new THREE.PlaneGeometry(3.4, 3.4)), trash(s, new THREE.MeshBasicMaterial({ map: trash(s, A.drillTex()), transparent: true, depthWrite: false })));
      X.position.set(wx, 0, 0); X.rotation.y = -PI / 2; s.g.add(X); s.X = X.position;
      const hole = new THREE.Mesh(trash(s, new THREE.CircleGeometry(1, 28)), trash(s, new THREE.MeshBasicMaterial({ color: 0x3a0006 }))); hole.position.set(wx - 0.02, 0, 0); hole.rotation.y = -PI / 2; hole.scale.setScalar(0.01); s.g.add(hole);
      s.drill = 0; s.churn = new V();
      s.update = dt => {
        aU.uT.value = T; aMat.map.offset.set(T * 0.012, Math.sin(T * 0.3) * 0.03); acid.position.y = s.acid + s.surge; s.acid += dt * 0.03 / LEN;
        if ((s.gurgled || 0) < 2 && PS.d > s.run.len * (s.gurgled ? 0.7 : 0.3)) { s.gurgled = (s.gurgled || 0) + 1; s.gurgleT = 5; alertOn('GURGLE! GO UP!', 'warn'); radio('GRAMPA', LINES.gurgle, 2.4); ctx.tone({ type: 'sawtooth', f0: 70, f1: 40, dur: 1.2, vol: 0.12 }); }
        if (s.gurgleT > 0) { s.gurgleT -= dt; s.surge = ease(s.surge, 2.6, 2, dt); if (s.gurgleT <= 0) alertOff(); } else s.surge = ease(s.surge, 0, 1, dt);
        for (const t of things) if (t.junk && t.alive) { t.pos.set(t.x, acidY(t.x, t.z) + 0.15 + Math.sin(T * 2 + t.ph) * 0.08, t.z); t.q.setFromEuler(new THREE.Euler(Math.sin(T + t.ph) * 0.3, t.ph + T * 0.2, Math.cos(T * 0.8 + t.ph) * 0.3)); }
        // a bubble comes up somewhere ahead of you
        if (s.phase === 'go' && (s.bubT -= dt) <= 0) { s.bubT = (0.9 + Math.random() * 0.8) * Math.max(0.4, LEN) / (0.7 + GUNS * 0.16); const p = A.runPoint(s.run, PS.d + 6 + Math.random() * 7, (Math.random() - 0.5) * 4, 0, new V(), F1); thing({ k: 'bub', pos: new V(p.x, acidY(p.x, p.z), p.z), r: 0.45 + Math.random() * 0.25, rise: 1.6 + Math.random() * 1.1, hp: tough(1, GUNS), pts: 1, onBump(t) { t.alive = false; hurtPill(7, t.pos, 'ACID!'); burst(t.pos, 0xd8ff6a, 16, 3, 0.06); ctx.sfx('gr-squish', 0.5, 1.3); } }); }
        for (const t of things) if (t.k === 'bub' && t.alive) { t.pos.y += t.rise * dt; t.pos.x += Math.sin(T * 3 + t.r * 9) * dt * 0.4; t.s = t.r * (1 + Math.sin(T * 9 + t.r * 20) * 0.06); if (t.pos.y > 8) t.alive = false; }
        // acid on the hull
        const pp = pill.root.position, ay = acidY(pp.x, pp.z);
        if (pp.y - 0.35 < ay) { PS.hull -= dt * 9; PS.vy += dt * 8; s.dunk = (s.dunk || 0) + dt; if (Math.random() < dt * 12) burst(V1.set(pp.x, ay, pp.z), 0xffffff, 2, 1.5, 0.08); if (s.dunk > 0.8 && !s.goofed) { s.goofed = 1; pilotGoof('acid'); pop(pp, 'IN THE ACID', 'bad'); } shake = Math.max(shake, 0.15); }
        if (s.phase === 'go') { s.p = PS.d / s.run.len * 0.75; if (PS.d >= s.run.len - 0.2) { s.phase = 'drill'; PS.lock = true; pill.drill.visible = true; alertOn('HOLD DRILL ON THE X', 'go'); radio('THE VET', 'Drill through right there. Everybody on the X.', 3); } }
        else if (s.phase === 'drill') {
          // the stomach churns the pill about; the pilot holds it on the X, the gunners keep their sights on it, everybody holds DRILL
          s.churn.x += (Math.random() - 0.5) * dt * 6; s.churn.y += (Math.random() - 0.5) * dt * 6; s.churn.multiplyScalar(Math.exp(-dt * 0.8)); PS.vx += s.churn.x * dt * 2.2; PS.vy += s.churn.y * dt * 2.2;
          const xs = screenOf(s.X), on = f => isPilot(f) ? Math.hypot(PS.x, PS.y) < 0.7 : Math.hypot(f.sx - xs.x, f.sy - xs.y) < 0.2;
          let good = 0; for (const f of F) { f.onX = on(f); if (inp(f).down && f.onX) { good++; f.st.pts += dt * 0.4; } }
          s.drill += dt * (0.035 + 0.1 * good / n) / LEN; s.p = 0.75 + s.drill * 0.25; hole.scale.setScalar(0.01 + s.drill * 1.4); pill.drill.rotation.z += dt * (8 + good * 6);
          if (Math.random() < dt * (5 + good * 5)) { burst(V1.copy(s.X).add(V2.set(-0.1, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6)), Math.random() < 0.5 ? 0xff3040 : 0xffe0a0, 4, 3.5, 0.05); ctx.noise({ dur: 0.08, vol: 0.05, f: 1500 }); }
          shake = Math.max(shake, 0.12 + good * 0.03);
          if (!s.ow && s.drill > 0.3) { s.ow = 1; radio('GRAMPA', LINES.drill, 2.4); hurtGrampa(3); }
          if (s.drill >= 1 && !trans) { s.phase = 'done'; alertOff(); PS.lock = false; PS.spd = 12; ctx.sfx('gr-squish', 0.9, 0.7); cutTo(sceneIndex('blood'), '#8a0a14'); }
        }
      };
      s.say = [4, () => radio('GRAMPA', pick(LINES.stomach))];
      s.exit = () => { pill.drill.visible = false; };
      return s;
    }

    // SCENE 4: THE BLOODSTREAM. Ride the current with the red cells. Germs, the immune system on patrol, and a fork
    function setBlood() {
      const pts = []; for (let i = 0; i <= 14; i++) pts.push([Math.sin(i * 0.9) * 6, Math.cos(i * 0.7) * 4 - 4, -i * 14]);
      const C = new THREE.Color();
      const s = tubeSet('blood', pts, {
        rad: (d, a) => 2.7 + Math.sin(d * 0.3) * 0.2 + A.wobble(d * 0.5, a * 3, 1) * 0.1, col: (d, a, c) => c.setHex(0x9a1626).lerp(C.setHex(0xd84a58), 0.25 + 0.25 * Math.sin(a * 5 + d * 0.4)),
        tex: A.veinTex(31, { veins: 9, base: '#d8c8cc' }), bg: 0x3a0408, fog: [5, 34], hemi: [0xff8890, 0x3a0006, 1.19], wave: { uAmp: 0.0 }, mat: { emissive: 0x5a0810, ei: 0.7, rough: 0.46 }, base: 7.8, uv: [2, 0.1],
        room: () => 2.6,
      });
      s.F = s.run.len * 0.6; s.side = 0;
      // red cells: scenery that flows along with you (and bumps you about)
      const rbc = kindIM(s, 'rbc', A.rbcGeo(), wetMat(0xc8182a, { emissive: 0x4a0008, emissiveIntensity: 0.5, roughness: 0.28 }), 90);
      s.cells = []; for (let i = 0; i < 90; i++) s.cells.push({ d: 4 + Math.random() * 60, x: (Math.random() - 0.5) * 4, y: (Math.random() - 0.5) * 4, v: 4 + Math.random() * 4, ax: new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), a: Math.random() * 9, s: 0.9 + Math.random() * 0.5, pos: new V(), q: new THREE.Quaternion() });
      // germs (grampa's cold from 1994) and the immune system
      kindIM(s, 'germ', A.germGeo(), wetMat(0xffffff, { vc: true, roughness: 0.4, emissive: 0x1a3a00, emissiveIntensity: 0.6 }), 90);
      kindIM(s, 'wbc', A.wbcGeo(), wetMat(0xffffff, { vc: true, roughness: 0.5 }), 8);
      const GF = 1.6; waves(s, 26, s.run.len - 10, 12.5, GF, (q, d, w) => { thing({ k: 'germ', d, a: q.a, rr: q.r, tw: w.spin, hp: tough(1, GUNS), r: 0.5, pts: 2, name: 'GERM', fall: GF, onBump(t) { t.alive = false; hurtPill(8, t.pos, "GERM'D"); burst(t.pos, 0x7ccf3a, 14, 3, 0.06); ctx.sfx('gr-squish', 0.5, 1.4); } }); }, m => m > s.F - 13 && m < s.F + 9);
      for (const d of [42, 70, 96, 128, 156]) if (d < s.run.len - 14) thing({ k: 'wbc', d, x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, hp: 3 + GUNS, r: 0.95, pts: 4, name: 'WHITE CELL', solid: false, chase: false, latched: false, off: new V() });
      // the fork: a wall down the middle, a sign for each side
      { const strip = [], idx = []; const d0 = s.F - 8, d1 = s.F + 3; let k = 0;
        for (let d = d0; d <= d1; d += 0.5) { A.runAt(s.run, d, F0); const h = 2.9, w = clamp(Math.min(d - d0, d1 - d) / 2, 0.15, 1) * 0.22; for (const [sx, sy] of [[-w, -h], [-w, h], [w, -h], [w, h]]) strip.push(F0.p.x + F0.r.x * sx + F0.u.x * sy, F0.p.y + F0.r.y * sx + F0.u.y * sy, F0.p.z + F0.r.z * sx + F0.u.z * sy); if (k) { const b = (k - 1) * 4, c = k * 4; idx.push(b, c, b + 1, b + 1, c, c + 1, b + 2, b + 3, c + 2, b + 3, c + 3, c + 2); } k++; }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3)); geo.setIndex(idx); geo.computeVertexNormals();
        s.g.add(new THREE.Mesh(trash(s, geo), trash(s, new THREE.MeshStandardMaterial({ color: 0xe8a0a8, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x4a1018, emissiveIntensity: 0.5 }))));
        for (const side of [-1, 1]) { const heartSide = side === FORK; const tx = trash(s, A.textTex(heartSide ? [{ t: '♥ HEART', size: 104 }, { t: 'THIS WAY', size: 44 }] : [{ t: 'BIG TOE', size: 96 }, { t: 'THIS WAY', size: 44 }], { bg: heartSide ? '#FFD23A' : '#8fd0ff', fg: '#3a0610', border: '#3a0610' }));
          const sg = new THREE.Mesh(trash(s, new THREE.PlaneGeometry(2.3, 1.15)), trash(s, new THREE.MeshBasicMaterial({ map: tx }))); A.runAt(s.run, s.F - 14, F0); sg.position.copy(F0.p).addScaledVector(F0.r, side * 1.25).addScaledVector(F0.u, 1.4); sg.quaternion.setFromRotationMatrix(M4.makeBasis(F0.r, F0.u, V1.copy(F0.t).negate())); s.g.add(sg); } }
      s.update = dt => {
        s.U.uBeat.value = -beatEnv() * 0.16;
        if (!s.told && PS.d > s.F - 42) { s.told = 1; radio('THE VET', 'Fork coming up. Follow the sign to the HEART.', 3); }
        for (const c of s.cells) { c.d += c.v * dt; if (c.d > s.F - 24 && c.d < s.F - 11 && c.y > -0.5) c.y = Math.max(-1.6, c.y - dt * 7); // (they duck under the signs)
          if (c.d < PS.d - 8) { c.d = PS.d + 20 + Math.random() * 30; const a = Math.random() * PI * 2, r = Math.random() * 2.2; c.x = Math.cos(a) * r; c.y = Math.sin(a) * r; } if (c.d > s.F - 8 && c.d < s.F + 3 && Math.abs(c.x) < 0.5) c.x = Math.sign(c.x || 1) * 0.5;
          // keep the line from the camera to the pill clear: cells there slide out to the wall
          if (c.d > PS.d - 7.5 && c.d < PS.d + 1.2) { const cx = PS.x * 0.6, cy = PS.y * 0.6 + 0.9, dx = c.x - cx, dy = c.y - cy, dd = Math.hypot(dx, dy) || 0.01; if (dd < 2) { const k = Math.min(1, dt * 6) * (2 - dd); c.x += dx / dd * k; c.y += dy / dd * k; const o = Math.hypot(c.x, c.y); if (o > 2.3) { c.x *= 2.3 / o; c.y *= 2.3 / o; } } }
          A.runPoint(s.run, c.d, c.x, c.y, c.pos, F1); c.q.setFromAxisAngle(c.ax, T * 1.2 + c.a);
          const dp = c.pos.distanceTo(pill.root.position); if (dp < 0.95 * PS.grow + 0.4) { V1.subVectors(pill.root.position, c.pos).normalize(); PS.vx += V1.dot(F0.r) * 1.2; PS.vy += V1.dot(F0.u) * 1.2; c.x -= V1.dot(F0.r) * 0.4; c.y -= V1.dot(F0.u) * 0.4; } }
        for (let i = 0; i < s.cells.length; i++) { const c = s.cells[i]; rbc.setMatrixAt(i, M4.compose(c.pos, c.q, S3.setScalar(c.s * 1.05))); } rbc.count = s.cells.length; rbc.instanceMatrix.needsUpdate = true;
        for (const t of things) if (t.k === 'germ' && t.alive) { t.d += t.fall * dt; spinTo(t, dt); A.runPoint(s.run, t.d, t.x + Math.sin(T * 2 + t.d) * 0.3, t.y + Math.cos(T * 1.7 + t.d) * 0.3, t.pos, F1); t.q.setFromAxisAngle(t.spin, T * t.sp); }
        for (const t of things) if (t.k === 'wbc' && t.alive) wbcStep(t, dt);
        // the fork
        if (PS.d > s.F - 8 && PS.d < s.F + 3) { if (!s.side) s.side = PS.x < 0 ? -1 : 1; PS.x = s.side < 0 ? Math.min(PS.x, -0.75) : Math.max(PS.x, 0.75); }
        if (!s.forked && PS.d >= s.F) { s.forked = 1; if (s.side !== FORK) { pilotGoof('wrong'); card('WRONG WAY', 'THE BIG TOE', 'It is gross down here. Turn around.'); radio('GRAMPA', LINES.toe, 2.6); hurtGrampa(8); shake = 0.5; PS.spd = 0; } else { score(F[pilotI], 3, pillPos(), 'RIGHT WAY'); radio('THE VET', 'Heart side. Good flying.', 2); } }
        s.p = PS.d / s.run.len; if (PS.d >= s.run.len - 1 && !trans) cutTo(sceneIndex('clog'), '#3a0408');
      };
      function wbcStep(t, dt) {
        if (t.latched) { t.pos.copy(pill.root.position).add(V1.copy(t.off).applyQuaternion(pill.root.quaternion)); t.q.copy(pill.root.quaternion); PS.hull -= dt * 2.2; if (n === 1 && (t.held = (t.held || 0) + dt) > 3.5) { t.held = 0; s.shake(); } return; } // (alone there is no BOOST to shake it off with)
        if (!t.chase) { A.runPoint(s.run, t.d, t.x, t.y + Math.sin(T * 1.5 + t.d) * 0.3, t.pos, F1); t.q.setFromRotationMatrix(M4.makeBasis(F1.r, F1.u, V2.copy(F1.t).negate())); if (t.d - PS.d < 18 && t.d > PS.d - 2) { t.chase = true; pop(t.pos, 'IMMUNE PATROL', 'warn'); ctx.tone({ type: 'square', f0: 900, f1: 700, dur: 0.3, vol: 0.04 }); } return; }
        if (t.cool > 0) { t.cool -= dt; t.pos.addScaledVector(F0.t, -dt * 3); return; }
        V1.subVectors(pill.root.position, t.pos); const dd = V1.length(); t.pos.addScaledVector(V1.normalize(), Math.min(dd, (PS.spd + 3.2) * dt)); t.q.slerp(Q.setFromUnitVectors(Z, V1), dt * 4);
        if (dd < 1.15 * PS.grow + 0.4) { t.latched = true; t.off.set((Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 1.6).normalize().multiplyScalar(1.15); pop(t.pos, 'LATCHED ON', 'bad'); ctx.sfx('gr-squish', 0.6, 0.8); }
      }
      s.shake = () => { const t = things.find(x => x.k === 'wbc' && x.alive && x.latched); if (t) { t.latched = false; t.cool = 2; pop(t.pos, 'SHOOK IT OFF', 'good'); score(F[pilotI], 2); } };
      s.say = [3, () => radio('GRAMPA', pick(LINES.blood))];
      return s;
    }
    const slowOf = () => things.filter(t => t.k === 'wbc' && t.alive && t.latched).length;

    // SCENE 5: THE CLOG. The artery narrows into a wall of fat. Shoot the glowing spots, keep the pressure down, then RAM it
    function setClog() {
      const C = new THREE.Color(), WALL = 57.8, swell = d => A.smooth((d - 40) / 9); // (the vein has swollen up in front of the clog)
      const s = tubeSet('clog', [[0, 0, 0], [0.5, 0.3, -15], [-0.5, 0, -30], [0, -0.2, -45], [0, 0, -60], [0, 0, -75], [0, 0, -92]], {
        rad: (d, a) => { const k = clamp(d / 58, 0, 1); return lerp(2.7, 2.15, k) + swell(d) * 1.25 - k * k * 0.4 * (0.5 + 0.5 * A.wobble(d * 0.6, a * 3, 2)) + Math.sin(d * 0.3) * 0.1; },
        col: (d, a, c) => { const k = clamp(d / 58, 0, 1); c.setHex(0xa01828).lerp(C.setHex(0xe8c048), k * k * clamp(0.4 + 0.6 * A.wobble(d * 0.6, a * 3, 2), 0, 1)); },
        tex: A.veinTex(41, { veins: 8 }), bg: 0x300408, fog: [5, 32], hemi: [0xff9a90, 0x300408, 1.19], wave: { uAmp: 0 }, mat: { emissive: 0x4a0810, ei: 0.6, rough: 0.5 }, base: 7,
        room: d => clamp(lerp(2.0, 1.55, clamp(d / 58, 0, 1)), 1.4, 2.2) + swell(d) * 1.2,
      });
      s.wallD = WALL; s.stop = WALL - 7.4;
      // the wall of fat: a lumpy dome across the tube, with bacon in it, cracks drawn on as it breaks
      const crackC = document.createElement('canvas'); crackC.width = crackC.height = 512; const cx = crackC.getContext('2d'); cx.fillStyle = '#f2d878'; cx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 140; i++) { cx.fillStyle = Math.random() < 0.5 ? '#e8c050' : '#fff0b0'; cx.globalAlpha = 0.5; cx.beginPath(); cx.arc(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 26, 0, 7); cx.fill(); } cx.globalAlpha = 1;
      const crackT = trash(s, new THREE.CanvasTexture(crackC)); crackT.colorSpace = THREE.SRGBColorSpace;
      const dome = new THREE.SphereGeometry(2.6, 40, 16, 0, PI * 2, 0, PI * 0.42); { const p = dome.attributes.position, uv = dome.attributes.uv, q = new V(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 1 + 0.06 * A.wobble(q.x * 2, q.y, q.z * 2); p.setXYZ(i, q.x * k, (q.y - 2.6 * Math.cos(PI * 0.42)) * k * 0.55, q.z * k); uv.setXY(i, q.x / 5.4 + 0.5, q.z / 5.4 + 0.5); } dome.computeVertexNormals(); }
      const plug = new THREE.Group(); A.runAt(s.run, s.wallD, F0); plug.position.copy(F0.p); plug.quaternion.setFromRotationMatrix(M4.makeBasis(F0.r, V1.copy(F0.t).negate(), V2.copy(F0.u).negate())); // (right-handed, or the wall stands edge-on)
      plug.scale.setScalar(1.27); s.g.add(plug); plug.updateMatrixWorld(true);
      // how high the fat stands at a spot on the wall: what is stuck on it must sit on it, not in it
      const fatY = (x, z) => (Math.sqrt(Math.max(0, 2.6 * 2.6 - x * x - z * z)) - 2.6 * Math.cos(PI * 0.42)) * 0.55 * 1.04;
      plug.add(new THREE.Mesh(trash(s, dome), trash(s, new THREE.MeshStandardMaterial({ map: crackT, roughness: 0.22, metalness: 0.05, emissive: 0x3a2a00, emissiveIntensity: 0.3 }))));
      const bacon = Gp(...[0, 1, 2].map(i => { const g = new THREE.BoxGeometry(1.8, 0.08, 0.34, 18, 1, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + Math.sin(p.getX(k) * 5 + i) * 0.1); return P(g, 0xa83a2e, [-0.6 + i * 0.7, 0.55 - i * 0.05, -1 + i * 0.9], { r: [0, i * 1.1, 0] }); }),
        ...[0, 1, 2].map(i => P(G_.box(1.6, 0.09, 0.1), 0xf0c0a8, [-0.6 + i * 0.7, 0.6 - i * 0.05, -1 + i * 0.9], { r: [0, i * 1.1, 0] })), P(G_.box(0.18, 0.18, 1.3), 0xf0c040, [1.2, 0.55, 0.4], { r: [0.3, 0.6, 0] }), P(G_.tor(0.4, 0.17, 18, PI), 0xc07a3a, [-1.1, 0.5, 0.9], { r: [PI / 2, 0, 0.4] }), P(G_.tor(0.4, 0.06, 18, PI), 0xff8fb8, [-1.1, 0.62, 0.9], { r: [PI / 2, 0, 0.4] }));
      bake(bacon, [], { shadows: false }); bacon.position.y = 0.42; plug.add(bacon);
      const spotM = kindIM(s, 'spot', new THREE.CircleGeometry(0.62, 28), new THREE.MeshBasicMaterial({ map: trash(s, A.spotTex()), transparent: true, depthWrite: false }), 6); s.ims.spot.renderOrder = 2;
      kindIM(s, 'glob', A.globGeo(), wetMat(0xffffff, { vc: true, roughness: 0.35, emissive: 0x4a3400, emissiveIntensity: 0.7 }), 60);
      const splat = g => { g.alive = false; hurtPill(8, g.pos, 'SPLAT'); burst(g.pos, 0xf0d060, 12, 3, 0.06); };
      // globs of it drift about on the way in
      waves(s, 20, s.stop - 6, 9, 0.8, (q, d, w) => { thing({ k: 'glob', d, a: q.a, rr: q.r * 0.85, tw: w.spin || 0.2, fall: 0.8, hp: tough(1, GUNS), r: 0.42, s: 1.3, pts: 1, name: 'FAT', onBump(g) { splat(g); pilotGoof('crash'); } }); });
      kindIM(s, 'chunk', A.globGeo(), wetMat(0xffffff, { vc: true, roughness: 0.35, emissive: 0x4a3400, emissiveIntensity: 0.7 }), 40);
      s.cracks = 0; s.press = 30; s.need = 8; s.spotT = 0; const guns = GUNS;
      const spotOn = () => { const a = Math.random() * PI * 2, r = 0.3 + Math.random() * 1.3; const lp = new V(Math.cos(a) * r, 0, Math.sin(a) * r); thing({ k: 'spot', lp, home: lp.clone(), ph: Math.random() * 9, hp: 3 + Math.ceil(guns * 1.6), r: 0.6, solid: false, pts: 3, name: 'WEAK SPOT', onKill(t, f) { crack(t, f); } }); };
      function crack(t, f) {
        s.cracks++; s.press = Math.max(0, s.press - 9); ctx.sfx('gr-crunch', 0.6, 1.2); shake = 0.35; burst(t.pos, 0xffe080, 18, 4, 0.08);
        const u = t.lp.x / 5.4 + 0.5, v = t.lp.z / 5.4 + 0.5; cx.strokeStyle = '#5a3808'; cx.lineCap = 'round'; for (let k = 0; k < 5; k++) { let x = u * 512, y = v * 512, a = Math.random() * 7; cx.lineWidth = 7; cx.beginPath(); cx.moveTo(x, y); for (let j = 0; j < 7; j++) { a += (Math.random() - 0.5) * 1.2; x += Math.cos(a) * 18; y += Math.sin(a) * 18; cx.lineWidth = 7 - j * 0.8; cx.lineTo(x, y); } cx.stroke(); } crackT.needsUpdate = true;
        // a glob of fat comes off at the pill
        const gp = t.pos.clone(); thing({ k: 'glob', pos: gp, vel: V1.subVectors(pill.root.position, gp).normalize().multiplyScalar(5 + Math.random() * 2).add(V2.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)).clone(), r: 0.4, hp: 1, pts: 1, life: 3, onBump: splat });
        if (s.cracks >= s.need && s.phase === 'blast') { s.phase = 'ram'; s.ramT = 4.5 * Math.max(0.5, LEN); alertOn(n > 1 ? `${F[pilotI].seat.name}: RAM IT!` : 'RAM IT!', 'go'); radio('THE VET', 'It is cracking! Ram it!', 2.2); }
      }
      s.ram = () => { if (s.phase !== 'ram') return; s.phase = 'rammed'; s.rT = 0; PS.lock = false; PS.spd = 22; score(F[pilotI], 4, pillPos(), 'RAMMED'); };
      s.update = dt => {
        if (s.phase === 'go') { s.p = PS.d / s.stop * 0.3; if (PS.d >= s.stop) { s.phase = 'blast'; PS.lock = true; PS.spd = 0; s.btnPilot = 'FIRE'; alertOn('SHOOT THE GLOWING SPOTS', 'go', TEST ? 2.2 : 2.8); radio('GRAMPA', pick(LINES.clog), 3); } }
        if (s.phase === 'blast' || s.phase === 'ram') {
          s.press += dt * 3.3 / LEN; if (s.press >= 100) { s.press = 55; hurtGrampa(10); shake = 0.8; card('PRESSURE SPIKE', 'GRAMPA SAW STARS', 'Too slow. Shoot faster!'); radio('GRAMPA', LINES.spike, 2.4); ctx.sfx('gr-boom', 0.6); }
          if (s.phase === 'blast' && (s.spotT -= dt) <= 0 && things.filter(t => t.k === 'spot' && t.alive).length < 2) { spotOn(); s.spotT = (1.3 + Math.random() * 1.2) * Math.max(0.3, LEN); }
          s.p = 0.3 + 0.6 * Math.min(1, s.cracks / s.need);
          if (s.phase === 'ram' && (s.ramT -= dt) <= 0) { s.ram(); pop(pillPos(), 'IT BLEW BY ITSELF', 'warn'); }
        }
        if (s.phase === 'rammed') { s.rT += dt; if (PS.d >= s.wallD - 1.5 && !s.burst) { s.burst = 1; plug.visible = false; ctx.sfx('gr-crunch', 1, 0.7); ctx.sfx('gr-boom', 0.7); shake = 1.2; alertOff(); for (let i = 0; i < 40; i++) { const a = Math.random() * PI * 2, r = Math.random() * 2.2; const p = A.runPoint(s.run, s.wallD - 0.5, Math.cos(a) * r, Math.sin(a) * r, new V(), F1); thing({ k: 'chunk', pos: p, vel: V1.copy(F1.t).multiplyScalar(4 + Math.random() * 8).add(V2.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5)).clone(), r: 0.3, s: 0.6 + Math.random() * 1.2, shoot: false, solid: false, life: 2.5 }); } }
          if (s.rT > 1.4 && !trans) cutTo(sceneIndex('heart'), '#ffffff'); }
        for (const t of things) if (t.k === 'spot' && t.alive) { t.lp.x = t.home.x + Math.sin(T * 0.9 + t.ph) * 0.45; t.lp.z = t.home.z + Math.cos(T * 0.7 + t.ph) * 0.45; t.lp.y = fatY(t.lp.x, t.lp.z) + 0.16; t.pos.copy(t.lp).applyMatrix4(plug.matrixWorld); t.q.setFromRotationMatrix(M4.makeBasis(F0.r, F0.u, V1.copy(F0.t).negate())); t.s = 1 + Math.sin(T * 8 + t.lp.x * 5) * 0.12; }
        for (const t of things) if (t.k === 'glob' && t.d != null && t.alive) { t.d += t.fall * dt; spinTo(t, dt); A.runPoint(s.run, t.d, t.x, t.y, t.pos, F1); t.q.setFromAxisAngle(t.spin, T * 2); if (s.phase !== 'go') t.alive = false; }
        for (const t of things) if ((t.k === 'glob' || t.k === 'chunk') && t.alive && t.vel) { t.pos.addScaledVector(t.vel, dt); t.vel.multiplyScalar(Math.exp(-dt * 0.4)); t.q.setFromAxisAngle(t.spin, T * 4); if ((t.life -= dt) <= 0) t.alive = false; }
        A.runAt(s.run, s.wallD, F0);
      };
      s.say = [2, () => radio('THE VET', 'Something is blocking the artery. Something... bacon-shaped.', 3)];
      return s;
    }

    // SCENE 6: THE HEART. A beating room. First the peanut stuck in the valve, then BEAT on the beat, then CLEAR
    function setHeart() {
      const s = newSet('heart', { fly: true, base: 0, btnPilot: 'FIRE' });
      const RX = 9, RY = 8, RZ = 13, C = new THREE.Color(), U = A.wallUniforms(); s.U = U;
      const mat = trash(s, A.wallMat(U, { map: trash(s, A.muscleTex(5)), bump: 1.4, emissive: 0x5a0c1c, ei: 0.7, rough: 0.5 }));
      const room = A.chamber(RX, RY, RZ, mat, { bump: (x, y, z) => 0.05 * Math.sin(x * 7 + z * 5) * Math.sin(y * 6) + 0.03 * A.wobble(x * 4, y * 4, z * 4), col: (x, y, z, c) => c.setHex(0xc83244).lerp(C.setHex(0x86204c), 0.3 + 0.3 * A.wobble(x * 2, y * 2, z * 2)) });
      const beatG = new THREE.Group(); beatG.add(room); s.g.add(beatG);
      // ridges of muscle on the walls
      const trab = kindIM(s, 'trab', new THREE.CapsuleGeometry(0.22, 2.4, 4, 8), wetMat(0xb02030, { roughness: 0.3, emissive: 0x3a0610, emissiveIntensity: 0.5 }), 30); s.g.remove(trab); beatG.add(trab);
      for (let i = 0; i < 30; i++) { const u = Math.random() * PI * 2, v = Math.acos(2 * Math.random() - 1); const dir = new V(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)); if (dir.z < -0.6) { i--; continue; } const p = new V(dir.x * RX, dir.y * RY, dir.z * RZ).multiplyScalar(0.94); const tan = new V().crossVectors(dir, Math.random() < 0.5 ? UP : Z).normalize(); trab.setMatrixAt(i, M4.compose(p, Q.setFromUnitVectors(UP, tan), S3.set(1, 0.8 + Math.random(), 1))); } trab.count = 30; trab.instanceMatrix.needsUpdate = true;
      delete s.ims.trab;
      // the valve: a ring, two flaps, strings, and the peanut stuck between the flaps
      const VZ = -10.5, valve = new THREE.Group(); valve.position.set(0, 0, VZ); s.g.add(valve);
      valve.add(new THREE.Mesh(trash(s, new THREE.TorusGeometry(3.2, 0.5, 12, 40)), trash(s, wetMat(0xe8a8ac, { emissive: 0x4a1018, emissiveIntensity: 0.4 }))));
      const flapMat = trash(s, new THREE.MeshStandardMaterial({ color: 0xf0c0c4, roughness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: 0x5a1a28, emissiveIntensity: 0.4 }));
      const flaps = [1, -1].map(sg => { const piv = new THREE.Group(); piv.position.y = sg * 3.05; const m = new THREE.Mesh(trash(s, new THREE.CircleGeometry(3.05, 32, sg > 0 ? 0 : PI, PI)), flapMat); m.position.y = -sg * 3.05; piv.add(m); valve.add(piv); return { piv, sg }; });
      // the flesh the valve sits in: a funnel from the ring out to the walls, and the dark, red-lit vessel behind it
      { const fg = trash(s, new THREE.LatheGeometry([[3.3, 0.1], [3.7, -0.35], [4.6, -0.2], [5.6, 0.7], [6.6, 2.4]].map(([x, y]) => new THREE.Vector2(x, y)), 48)); fg.rotateX(PI / 2);
        valve.add(new THREE.Mesh(fg, trash(s, new THREE.MeshStandardMaterial({ map: trash(s, A.veinTex(61, { veins: 8 })), color: 0xd05868, roughness: 0.5, side: THREE.DoubleSide, emissive: 0x4a0818, emissiveIntensity: 0.6 }))));
        const deep = new THREE.Mesh(trash(s, new THREE.CircleGeometry(3.4, 40)), trash(s, new THREE.MeshBasicMaterial({ map: trash(s, A.deepTex()), fog: false }))); deep.position.z = -1.8; valve.add(deep); }
      const cords = kindIM(s, 'cord', new THREE.CylinderGeometry(0.035, 0.05, 1, 5).translate(0, 0.5, 0), wetMat(0xf4d8d8, { roughness: 0.4 }), 12); delete s.ims.cord;
      const anchors = [...Array(12)].map((_, i) => { const a = (i % 6) / 5 * 2.4 - 1.2, sg = i < 6 ? 1 : -1; return new V(Math.sin(a) * 6.5, sg * 6.2, VZ + 3.5 + Math.cos(a)); });
      kindIM(s, 'nut', A.bigPeanutGeo(), wetMat(0xffffff, { vc: true, roughness: 0.55 }), 1);
      const nut = thing({ k: 'nut', pos: new V(0, 0, VZ + 0.2), hp: 12 + 10 * Math.max(1, n - 1), r: 1.55, solid: false, pts: 1, name: 'PEANUT', onHit(t, f) { if (!s.openNow) { t.hp++; if (T - (s.clankT || 0) > 0.5) { s.clankT = T; pop(t.pos, 'CLAMPED SHUT', 'warn'); } ctx.sfx('gr-clank', 0.25, 0.9); return; } score(f, 1); ctx.sfx('gr-clank', 0.3, 1.6); burst(t.pos, 0xd8b07a, 4, 3, 0.05); }, onKill(t, f) { t.show = true; score(f, 3, t.pos, 'PEANUT OUT!'); s.nutOut = { v: new V(0.5, 3, 9), t: 0 }; ctx.sfx('gr-crunch', 0.8, 1.4); } });
      nut.q.setFromEuler(new THREE.Euler(0, 0, 0.15));
      kindIM(s, 'jet', new THREE.SphereGeometry(1, 12, 9).scale(0.62, 0.62, 1.5), wetMat(0xd0101c, { roughness: 0.12, emissive: 0x6a0410, emissiveIntensity: 0.7 }), 60);
      const ringM = kindIM(s, 'warn', new THREE.RingGeometry(0.85, 1.05, 28), new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }), 2); delete s.ims.warn;
      s.run = A.makeRun([[0, 0, 7], [0, 0, 3], [0, 0, -1]]); s.room = () => 3.8; PS.d = 4;
      scene.background.set(0x2a020a); scene.fog.color.set(0x2a020a); scene.fog.near = 6; scene.fog.far = 40; hemi.color.set(0xffb0b8); hemi.groundColor.set(0x5a1024); hemi.intensity = 2.1;
      s.beats = []; s.next = 0; s.meter = 0; s.judged = -1; s.taps = []; s.jets = []; s.beatT = 0; s.zapT = 0;
      s.phase = 'jam'; s.p = 0;
      const beatEvent = strong => {
        s.pulse = 1; if (s.phase !== 'jam') beatPh = 0.16; lubdub(strong ? 1.2 : 0.8); shake = Math.max(shake, strong ? 0.18 : 0.08);
        // the valve slams: with the peanut in it, blood squirts out at the pill
        if (s.phase === 'jam' && nut.alive && Math.random() < 0.6) { const tp = V1.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 0).add(pill.root.position).clone(); s.jets.push({ tp, t: 0, fired: false }); }
      };
      s.update = dt => {
        // the heart's own clock: wild while the peanut is in, then the crew's beats
        s.pulse = Math.max(0, (s.pulse || 0) - dt * 3.2);
        const k = s.pulse; beatG.scale.set(1 - k * 0.05, 1 - k * 0.06, 1 - k * 0.04); U.uBeat.value = -k * 0.3;
        const open = s.phase === 'jam' ? clamp(Math.sin(T * 4.2) * 1.5, 0, 1) : clamp(1 - k * 3, 0, 1) * 0.9;
        s.openNow = s.phase !== 'jam' || open > 0.3; for (const fl of flaps) fl.piv.rotation.x = fl.sg * (nut.alive ? 0.2 + open * 0.9 : open * 1.1);
        for (let i = 0; i < 12; i++) { const fl = flaps[i < 6 ? 0 : 1], a = ((i % 6) / 5 - 0.5) * 2.2; V1.set(Math.sin(a) * 2.5, -fl.sg * (2.95 - Math.abs(a) * 0.1), 0).applyMatrix4(fl.piv.matrixWorld); V2.subVectors(anchors[i], V1); cords.setMatrixAt(i, M4.compose(V1, Q.setFromUnitVectors(UP, V3.copy(V2).normalize()), S3.set(1, V2.length(), 1))); } cords.count = 12; cords.instanceMatrix.needsUpdate = true;
        if (s.nutOut) { s.nutOut.t += dt; nut.pos.addScaledVector(s.nutOut.v, dt); s.nutOut.v.y -= dt * 4; nut.show = s.nutOut.t < 2.5; nut.q.setFromAxisAngle(Z, s.nutOut.t * 5); }
        if (s.phase === 'jam') {
          s.beatT -= dt; if (s.beatT <= 0) { s.beatT = 0.45 + Math.random() * 0.7; beatEvent(false); }
          s.p = 0.3 * (1 - nut.hp / nut.max);
          if (!nut.alive) { s.phase = 'wait'; s.wT = 1.6; }
        } else if (s.phase === 'wait') { if ((s.wT -= dt) <= 0) startBeat(); }
        else if (s.phase === 'beat') beatStep(dt);
        else if (s.phase === 'zap') zapStep(dt);
        else if (s.phase === 'fixed') { s.beatT -= dt; if (s.beatT <= 0 && !s.gone) { s.beatT = 0.62; beatEvent(true); } if ((s.fT -= dt) <= 0 && !trans) cutTo(sceneIndex('exit'), '#2a020a'); }
        // squirts
        ringM.count = 0;
        for (const j of s.jets) { j.t += dt; if (j.t < 0.8) { ringM.setMatrixAt(ringM.count++, M4.compose(j.tp, Q.identity(), S3.setScalar(0.42 + j.t * 0.4))); } else if (!j.fired) { j.fired = true; ctx.noise({ dur: 0.25, vol: 0.08, f: 600 }); if (j.tp.distanceTo(pill.root.position) < 1.25) hurtPill(9, pill.root.position.clone(), 'SQUIRTED'); const from = new V(j.tp.x * 0.1, j.tp.y * 0.1, VZ + 1), dir = new V().subVectors(j.tp, from).normalize(); for (let q = 0; q < 16; q++) { const t = thing({ k: 'jet', pos: from.clone(), vel: dir.clone().multiplyScalar(15 + q * 1.1).add(V2.set(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(1.6)), r: 0.2, s: 0.12 + Math.random() * 0.14, shoot: false, solid: false, life: 0.85 }); t.q.setFromUnitVectors(Z, dir); } } }
        s.jets = s.jets.filter(j => j.t < 1.2); ringM.instanceMatrix.needsUpdate = true;
        for (const t of things) if (t.k === 'jet' && t.alive) { t.pos.addScaledVector(t.vel, dt); t.vel.y -= dt * 7; if ((t.life -= dt) <= 0) t.alive = false; }
      };
      nut.max = nut.hp;
      // ----- BEAT: the crew is the pacemaker -----
      function startBeat() {
        s.phase = 'beat'; s.bT0 = T; s.beats = []; s.next = T + 1.6; s.judged = -1; s.meter = 0.2; s.total = beatCount(LEN); s.made = 0; s.sum = 0; s.stage = 0;
        for (let k = 0; k < 6; k++) { s.beats.push(s.next); s.next += beatGap(0, Math.random); }
        el.rhythm.classList.add('on'); card('EVERYBODY', 'TAP BEAT', 'when a heart hits the line'); ctx.brief({ title: 'TAP THE BEAT', text: 'Everybody taps BEAT when a heart hits the line.', each: () => ({ title: 'KEEP HIS HEART GOING', body: 'BEAT: tap it when a heart hits the line on the TV\n\nAt the end, 3, 2, 1, CLEAR!\nZAP: tap it on CLEAR' }) }); radio('THE VET', 'His rhythm is all wrong. Tap BEAT when the heart hits the line. All of you.', 3.4);
        for (const f of F) f.taps = [];
      }
      function beatStep(dt) {
        // keep six beats coming; a beat ticks the heart when it lands; when its window closes, it is judged
        while (s.made + s.beats.length < s.total && (s.beats.length < 6 || s.beats[s.beats.length - 1] < T + 4)) { s.beats.push(s.next); s.next += beatGap(s.meter, Math.random, s.made / s.total); }
        for (let i = 0; i < s.beats.length; i++) { const b = s.beats[i]; if (!s.beatDone) s.beatDone = new Set(); if (b <= T && !s.beatDone.has(b)) { s.beatDone.add(b); beatEvent(true); } }
        for (const f of F) if (inp(f).pressed) tapBeat(f);
        while (s.beats.length && s.beats[0] < T - 0.3) {
          const b = s.beats.shift(); let good = 0, perf = 0;
          for (const f of F) { const h = f.taps.find(x => x.b === b); if (h) { good++; if (h.k === 'perfect') perf++; } }
          // the pacemaker bar is how in time the crew is lately; the heart takes what it gets
          s.made++; s.sum += good / n; s.meter += (Math.min(1, (good + 0.25 * perf) / n) - s.meter) * 0.3; heart = Math.min(100, heart + 2.6 * good / n); if (!good) heart = Math.max(Math.min(heart, 4), heart - 1.5); // (the finale is judged once, at its end)
          s.lastB = { good, t: T };
          const stg = s.made >= s.total * 0.66 ? 2 : s.made >= s.total * 0.33 ? 1 : 0;
          if (stg > s.stage) { s.stage = stg; alertOn(stg === 1 ? 'FASTER!' : 'FINISH STRONG!', 'warn', 1.3); radio('THE VET', stg === 1 ? 'He is picking up. Keep with him.' : 'Nearly there. Do not lose him now.', 2.4); }
        }
        s.p = 0.3 + 0.55 * (s.made / s.total); el.meter.style.transform = `scaleX(${clamp(s.meter, 0, 1)})`;
        if (s.made >= s.total && !s.beats.length) { if (s.sum / s.total >= 0.25) startZap(true); else { card('HIS HEART CAN\'T KEEP UP', 'FLATLINE', 'Tap ZAP on CLEAR'); flatlineNow(); startZap(false); } }
      }
      function tapBeat(f) {
        const r = judge(T, s.beats.filter(b => !f.taps.some(x => x.b === b)), TEST || f.seat.bot || f.seat.kb ? 0 : 0.05);
        if (T < (f.beatLock || 0)) { f.lastTap = { t: T, k: 'miss' }; return; } // (a miss costs a moment, so mashing the button is not a rhythm)
        f.lastTap = { t: T, k: r.k };
        if (r.k === 'miss' || r.i < 0) { f.beatLock = T + 0.3; ctx.tone({ type: 'square', f0: 160, f1: 120, dur: 0.05, vol: 0.02 }); return; }
        const b = s.beats.filter(b => !f.taps.some(x => x.b === b))[r.i]; f.taps.push({ b, k: r.k }); f.st.beats++; bolt(f, r.k === 'perfect'); if (r.k === 'perfect') f.st.perfect++; score(f, r.k === 'perfect' ? 2 : 1);
      }
      // ----- CLEAR: three, two, one, everybody ZAP -----
      function startZap(earned) { s.phase = 'zap'; s.zapT = 0; s.zaps = new Set(); s.earned = earned; el.rhythm.classList.remove('on'); }
      function zapStep(dt) {
        const was = s.zapT; s.zapT += dt; const CL = 2.4;
        for (const [k, txt] of [[0, '3'], [0.8, '2'], [1.6, '1'], [CL, 'CLEAR!']]) if (was < k && s.zapT >= k) { alertOn(txt, k === CL ? 'go' : 'count'); ctx.tone({ type: 'sine', f0: k === CL ? 1200 : 700, dur: 0.12, vol: 0.06 }); }
        if (s.zapT > CL - 0.45 && s.zapT < CL + 0.45) for (const f of F) if (inp(f).pressed && !s.zaps.has(f)) { s.zaps.add(f); f.st.zaps++; }
        if (s.zapT >= CL + 0.45 && !s.zapped) {
          s.zapped = 1; const sync = s.zaps.size / n; for (const f of s.zaps) score(f, 2);
          flash('#dff6ff'); ctx.sfx('gr-zap', 1, 0.8); ctx.sfx('gr-boom', 0.6); shake = 1.1; burst(V1.set(0, 0, VZ + 2), 0x9fe8ff, 60, 9, 0.1, 0.9);
          heart = Math.min(100, heart + 25 + 35 * sync); let back = false; if (deaths >= STRIKES && sync >= 0.5) { deaths = STRIKES - 1; back = true; lifeOver = false; }
          s.gone = lifeOver; if (s.gone) heart = 0;
          card(s.gone ? 'NO PULSE' : back ? 'HE\'S BACK!' : sync >= 0.5 ? 'SINUS RHYTHM' : 'GOOD ENOUGH', s.gone ? 'GRAMPA IS GONE' : back ? 'THE LAZARUS' : 'HEART FIXED', `${s.zaps.size} of ${n} hit ZAP on CLEAR${s.gone ? '. He needed half of you' : ''}`);
          if (s.gone) radio('THE VET', 'We lost him. Now get yourselves out of there.', 3.4); else radio('GRAMPA', back ? LINES.back : LINES.fixed, 3);
          s.phase = 'fixed'; s.fT = 3.6 * Math.max(0.5, LEN); s.beatT = 0.3; s.p = 1; alertT = 0.9;
        }
      }
      function bolt(f, strong) {
        const a = PI * (0.08 + 0.84 * (n > 1 ? f.i / (n - 1) : 0.5)), end = new V(Math.cos(a) * 6.4, Math.sin(a) * 5.4, -6.5), from = V1.set(0, 0.8, -0.2).applyMatrix4(pill.root.matrixWorld).clone(), col = color(f); let p = from;
        for (let k = 1; k <= 5; k++) { const q = from.clone().lerp(end, k / 5); if (k < 5) q.add(V2.set((Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 0.8)); beams.push({ a: p, b: q, col, t: strong ? 0.22 : 0.14, w: strong ? 0.07 : 0.035 }); p = q; }
        burst(end, col, strong ? 7 : 3, 2.5, 0.09, 0.4);
      }
      s.startBeat = startBeat; s.tapBeat = tapBeat;
      s.say = [2.2, () => radio('THE VET', 'Something is jammed in the valve. Is that... a peanut? Shoot it out.', 3.4)];
      s.exit = () => { el.rhythm.classList.remove('on'); };
      return s;
    }

    // SCENE 7: THE WAY OUT. Up through the sinuses and out the nose, shrink ray wearing off: you are growing. Hairs, boogers
    function setExit() {
      const C = new THREE.Color();
      // up the back of the throat, round the sinus, along the nose
      const pts = [[0, 0, 0], [0, 1, -12], [1, 4, -24], [0, 9, -34], [-3, 13, -44], [-6.5, 15, -55], [-4, 18, -66], [1, 21.5, -75], [3, 25, -85], [1, 27.5, -96], [0, 28.5, -108], [0, 28.5, -116]], LN = A.makeRun(pts).len;
      const s = tubeSet('exit', pts, {
        rad: (d, a) => (2.5 + 0.9 * clamp(d / LN, 0, 1) + Math.sin(d * 0.27) * 0.2 + A.wobble(d * 0.5, a * 3, 4) * 0.12) * (d > LN - 8 ? 1 + (d - LN + 8) * 0.12 : 1),
        col: (d, a, c) => { c.setHex(0xd8848e); const m = A.wobble(d * 0.35, a * 2.2, 7); if (m > 0.25) c.lerp(C.setHex(0xbcc84a), clamp((m - 0.25) * 3, 0, 0.85)); },
        tex: A.veinTex(51, { veins: 6, base: '#e2dadb' }), bg: 0x3a1418, fog: [6, 42], hemi: [0xffd8d0, 0x4a2018, 1.19], wave: { uAmp: 0.12, uK: 0.5, uW: 2 }, mat: { emissive: 0x3a0a10, ei: 0.5, rough: 0.5 }, base: 6.2,
        room: d => 2.35 + 0.9 * clamp(d / LN, 0, 1),
      });
      s.grow0 = 30 * Math.max(0.4, LEN); s.grow = s.grow0;
      // the light at the end: the living room
      { A.runAt(s.run, s.run.len - 1, F0); const lt = new THREE.Mesh(trash(s, new THREE.CircleGeometry(7.5, 40)), trash(s, new THREE.MeshBasicMaterial({ map: trash(s, A.partyTex()), fog: false }))); lt.position.copy(F0.p); lt.lookAt(V1.copy(F0.p).sub(F0.t)); s.g.add(lt); }
      // nose hairs: clumps from the wall, with a gap somewhere. Burn a way through, or fly the gap
      const hairs = kindIM(s, 'hair', A.hairGeo(), wetMat(0x3a2a24, { roughness: 0.6 }), 60);
      for (const d of [16, 28, 40, 52, 63, 74, 86, 98]) { if (d > s.run.len - 14) continue; const gap = Math.random() * PI * 2, cnt = 7; for (let i = 0; i < cnt; i++) { const a = gap + 0.9 + i / cnt * (PI * 2 - 1.8); const r0 = s.room(d) + 0.1, base = A.runPoint(s.run, d + (Math.random() - 0.5) * 0.8, Math.cos(a) * r0, Math.sin(a) * r0, new V(), F1); const tip = A.runPoint(s.run, d + 0.6, Math.cos(a + 0.4) * -0.4, Math.sin(a + 0.4) * -0.4, new V(), F1); const len = base.distanceTo(tip) * (0.75 + Math.random() * 0.35); const dir = V1.subVectors(tip, base).normalize().clone(); thing({ k: 'hair', pos: base.clone().addScaledVector(dir, len * 0.5), base, dir, len, hp: tough(1, GUNS), r: len * 0.5, solid: true, pts: 1, name: 'NOSE HAIR', q: new THREE.Quaternion().setFromUnitVectors(UP, dir), s: 1, onBump(t) { t.alive = false; hurtPill(8, t.pos, 'HAIR!'); pilotGoof('crash'); burst(t.pos, 0x3a2a24, 10, 2, 0.05); ctx.sfx('gr-squish', 0.4, 1.6); } }); } }
      kindIM(s, 'boog', A.boogerGeo(), wetMat(0x9ab83a, { roughness: 0.12, emissive: 0x2a3a00, emissiveIntensity: 0.4 }), 16);
      for (let i = 0; i < 15; i++) { const d = 10 + i * (s.run.len - 24) / 15 + Math.random() * 3, a = Math.random() * PI * 2, r = i % 2 ? 2.0 : Math.random() * 1.4; thing({ k: 'boog', d, x: Math.cos(a) * r, y: Math.sin(a) * r, hp: tough(2, GUNS), r: 0.55, pts: 2, name: 'BOOGER', s: 0.9 + Math.random() * 0.6, onBump(t) { t.alive = false; PS.sticky = 2; pilotGoof('boog'); pop(t.pos, 'BOOGERED', 'bad'); burst(t.pos, 0x9ab83a, 16, 3, 0.07); ctx.sfx('gr-squish', 0.7, 0.8); } }); }
      for (const t of things) if (t.k === 'boog') A.runPoint(s.run, t.d, t.x, t.y, t.pos, F1);
      s.update = dt => {
        s.grow -= dt; PS.grow = 1 + 0.6 * clamp(1 - s.grow / s.grow0, 0, 1);
        for (const t of things) if (t.k === 'hair' && t.alive) { t.pos.copy(t.base).addScaledVector(t.dir, t.len * 0.5); M4.compose(t.base, t.q, S3.set(1, t.len, 1)); }
        for (const t of things) if (t.k === 'boog' && t.alive) t.q.setFromAxisAngle(t.spin, Math.sin(T + t.d) * 0.3);
        if (!s.sneezing && (PS.d >= s.run.len - 12 || s.grow <= 0)) {
          s.sneezing = 1; if (s.grow <= 0) { card('YOU ARE GETTING BIG', 'OW, MY NOSE', 'Out! Out!'); hurtGrampa(10); }
          holdOn("HE'S GONNA SNEEZE! HOLD ON", 2.4 * Math.max(0.6, LEN), () => { radio('GRAMPA', LINES.sneeze, 2.4); ctx.sfx('gr-boom', 1); ctx.noise({ dur: 1.0, vol: 0.3, f: 800 }); shake = 1.4; PS.spd = 30; s.blown = 1; s.outT = TEST ? 0.2 : 0.35; });
          radio('GRAMPA', LINES.exit[1], 2);
        }
        if (s.outT > 0 && (s.outT -= dt) <= 0) cutTo(sceneIndex('end'), '#ffffff');
        s.p = Math.min(PS.d / s.run.len, 1);
      };
      s.say = [2, () => radio('THE VET', "The shrink ray is wearing off. You're growing. Out through the nose. NOW.", 3.4)];
      return s;
    }
    // hairs draw from their base, not their middle
    const drawHair = (im, list) => { let c = 0; for (const t of list) { if (!t.alive || c >= im.instanceMatrix.count) continue; im.setMatrixAt(c++, M4.compose(t.base, t.q, S3.set(1.4, t.len, 1.4))); } im.count = c; im.instanceMatrix.needsUpdate = true; };

    // SCENE 8: HAPPY BIRTHDAY. Out of the nose, into the cake. Grampa gets up and dances. Or doesn't
    function setEnd() {
      const s = newSet('end', { cam: 'room2' });
      room.visible = true; pill.root.visible = true; pill.root.scale.setScalar(0.16); for (const f of F) f.mini.root.visible = true;
      const o = outcome(heart, deaths); s.o = o; s.t2 = 0; s.popped = false;
      F.forEach((f, i) => { big[i].root.visible = false; });
      scene.background.set(0x1a1410); scene.fog.color.set(0x1a1410); scene.fog.near = 20; scene.fog.far = 60;
      s.update = dt => {
        s.t2 += dt; const k = clamp(s.t2 / 0.9, 0, 1), nose = new V(0, 3.0, -1.95), ck = new V(3.2, 1.9, -1.4);
        if (!s.popped) { pill.root.position.lerpVectors(nose, ck, k).y += Math.sin(k * PI) * 1.6; pill.root.rotation.set(k * 9, 0, k * 4);
          if (k >= 1) { s.popped = true; pill.root.visible = false; ctx.sfx('gr-squish', 1, 0.8); burst(ck, 0xff8fb8, 40, 5, 0.09, 0.9); burst(ck, 0xffffff, 20, 4, 0.08, 0.8); F.forEach((f, i) => { big[i].root.visible = true; big[i].root.scale.setScalar(0.01); big[i].pop = 0; }); finish(); } }
        F.forEach((f, i) => { const b = big[i]; if (b.pop == null) return; b.pop += dt; const a = i / Math.max(1, n) * PI * 2 + 0.6, tgt = new V(3.2 + Math.cos(a) * 1.9, 0, -1.4 + Math.sin(a) * 1.4 + 0.6); const kk = clamp(b.pop / 0.7, 0, 1); b.root.position.lerpVectors(ck, tgt, kk); b.root.position.y = Math.max(0, 1.2 * Math.sin(kk * PI) + (1 - kk) * 1.1); b.root.scale.setScalar(Math.max(0.01, Math.min(1, kk * 1.3))); b.root.rotation.y = Math.atan2(-(b.root.position.x - 2), 6 - b.root.position.z) * 0.6; b.st.move = kk < 1 ? 'air' : o.lives ? 'cheer' : 'sulk'; });
        if (s.t2 > (TEST ? 3 : 11) * Math.max(0.4, LEN) && !ended) { ended = true; G.done = true; }
      };
      return s;
    }

    // ---------- scene changes: fade, swap the set, title card ----------
    const BUILD = { shrink: setShrink, throat: setThroat, stomach: setStomach, blood: setBlood, clog: setClog, heart: setHeart, exit: setExit, end: setEnd };
    function cutTo(i, col = '#000') { if (trans || i < 0) return; trans = { t: 0, i, col, swapped: false }; el.fade.style.background = col; el.fade.classList.add('on'); }
    // the pilot changes with every scene, so each one stops to say who flies, and what every phone does now
    function sceneBrief() {
      const def = SCENES[si], b = BRIEF[def.id]; if (!b || !S.fly) return;
      ctx.brief({ title: def.name, text: n > 1 ? `${F[pilotI].seat.name} flies the pill. Everyone else shoots.` : def.obj, each: s => { const pl = F[pilotI].seat === s; return n === 1 ? { title: def.name, body: b.pilot.replace(/BOOST: .*/, 'FIRE: hold it. It shoots straight ahead') } : { title: pl ? 'YOU ARE THE PILOT' : 'YOU ARE A GUNNER', body: pl ? b.pilot : b.gun }; } });
    }
    // the pilot, or whoever is next if that phone is asleep
    const awake = i => { for (let k = 0; k < n; k++) if (F[(i + k) % n].seat.on !== false) return (i + k) % n; return i; };
    let offT = 0;
    function relieve(dt) { // the pilot's phone went to sleep in the middle of a scene: somebody else takes the stick
      const p = F[pilotI]; if (!p || p.seat.on !== false || n === 1) { offT = 0; return; }
      if ((offT += dt) < 1.5) return; offT = 0; const k = awake(pilotI); if (k === pilotI) return;
      pilotI = k; card('THE PILOT PASSED OUT', 'NEW PILOT', `${F[k].seat.name} flies the pill`); ctx.vibrate(F[k].seat, 300); pilotTag();
    }
    const pilotTag = () => { el.pil.innerHTML = S.fly && n > 1 ? `PILOT <em style="color:${color(F[pilotI])}">${esc(F[pilotI].seat.name)}</em>` : ''; };
    function enter(i) {
      dropSet(S); ev = null; alertOff(); for (const f of F) { f.btnWas = false; f.lastTap = null; }
      si = i; st = 0; const def = SCENES[i]; S = BUILD[def.id](); if (S && S.g) ctx.ready(S.g, scene, camera); // (its shaders made now, under the fade, not on its first picture)
      const inside = S.fly; room.visible = !inside; F.forEach((f, k) => { big[k].root.visible = !inside && big[k].root.visible; f.mini.root.visible = inside || f.shrunk; });
      if (inside) {
        pilotI = awake(PIL[sceneIndex(def.id) - 1] ?? 0); offT = 0; pill.root.visible = true; pill.root.scale.setScalar(1); pill.root.rotation.set(0, 0, 0);
        Object.assign(PS, { d: def.id === 'heart' ? 4 : 2, x: 0, y: 0, vx: 0, vy: 0, spd: S.base, boost: 0, cd: 0, knock: 0, grow: 1, slow: 0, sticky: 0, lock: false });
        pillLight.intensity = 5; spot.intensity = def.id === 'heart' ? 30 : 70; sun.intensity = 0; lampL.intensity = 0;
        for (const f of F) f.st.flown = (f.st.flown || 0);
        if (n > 1) { const p = F[pilotI]; card(`SCENE ${def.no} · ${def.tag.toUpperCase()}`, def.name, ''); } else card(`SCENE ${def.no}`, def.name, def.tag);
        F.forEach((f, k) => { f.mini.st.move = 'drive'; f.mini.root.visible = true; });
        S.crashes0 = F[pilotI] ? F[pilotI].st.crash : 0;
      } else {
        pilotI = -1; pillLight.intensity = 0; spot.intensity = 0; sun.intensity = 1.5; lampL.intensity = 14; hemi.color.set(0xfff2e0); hemi.groundColor.set(0x6a4a34); hemi.intensity = 1.25;
        scene.background.set(0x1a1410); scene.fog.color.set(0x1a1410); scene.fog.near = 20; scene.fog.far = 70;
        if (def.id === 'shrink') card(`SCENE ${def.no}`, def.name, def.tag);
      }
      hud.classList.toggle('room', !inside); hud.dataset.sc = def.id;
      el.objI.textContent = def.id === 'end' ? 'THE END' : `SCENE ${def.no} OF ${SCENES.length - 1} · ${def.name}`; el.objB.textContent = def.obj || 'Happy birthday, grampa';
      pilotTag();
      S.sayT = S.say ? S.say[0] : 0;
      floatCol = { throat: 0xffffff, stomach: 0xfff8d0, blood: 0xff4050, clog: 0xffe080, heart: 0xff6070, exit: 0xe8f0c0 }[def.id] || 0xffffff;
      floatM.material.color.set(floatCol); floatSize = def.id === 'blood' ? 0.05 : 0.035;
      for (const f of F) f.uiKey = '';
    }

    // ---------- input: phones, the keyboard and bots, all as { x, y, down, pressed } ----------
    const frameIn = new Map();
    function inp(f) {
      let v = frameIn.get(f); if (v) return v;
      if (f.seat.bot) v = botIn(f); else { const c = ctx.ctl(f.seat); v = { x: c.x, y: c.y, down: c.down(0), pressed: c.pressed(0) }; }
      frameIn.set(f, v); return v;
    }
    const pilotGoof = k => { const p = F[pilotI]; if (!p) return; p.st[k]++; if (k === 'crash') ctx.vibrate(p.seat, 200); };

    // ---------- events: everybody HOLD ON, everybody ZAP ----------
    function holdOn(label, secs, after) { ev = { k: 'hold', t: secs, T: secs, label, after }; alertOn(label, 'warn'); for (const f of F) { ctx.vibrate(f.seat, 250); f.bot.hold = Math.random() < 0.9; f.bot.react = 0.25 + Math.random() * 0.7; } ctx.tone({ type: 'square', f0: 520, f1: 520, dur: 0.25, vol: 0.05 }); }
    function flatlineNow() { deaths++; heart = 0; flash('#000'); ctx.tone({ type: 'sine', f0: 1000, dur: 1.2, vol: 0.06 }); if (deaths >= STRIKES) lifeOver = true; }
    function flatline() {
      flatlineNow(); ev = { k: 'zap', t: 3.4 * Math.max(0.6, LEN), T: 3.4, label: 'ZAP', presses: 0 }; alertOn('MASH ZAP!', 'bad');
      card(`HIS HEART STOPPED ${Math.min(deaths, STRIKES)} OF ${STRIKES}`, 'FLATLINE', deaths >= STRIKES ? 'Last chance: fix him in the heart' : ''); radio('GRAMPA', LINES.flat, 2.6);
      for (const f of F) ctx.vibrate(f.seat, 400);
    }
    const flash = col => { el.tint.style.background = col; el.tint.classList.remove('on'); void el.tint.offsetWidth; el.tint.classList.add('on'); };
    function evStep(dt) {
      if (!ev) return;
      ev.t -= dt;
      if (ev.k === 'zap') { for (const f of F) if (inp(f).pressed) { ev.presses++; f.st.zaps++; burst(pill.root.position, 0x9fe8ff, 4, 2, 0.04); ctx.sfx('gr-zap', 0.25, 1.6 + Math.random() * 0.4); } el.pressU.style.transform = `scaleX(${clamp(ev.presses / (n * 6), 0, 1)})`; }
      if (ev.t <= 0) {
        const e = ev; ev = null; alertOff();
        if (e.k === 'hold') {
          let lost = 0;
          for (const f of F) { const held = f.seat.bot ? f.bot.hold : inp(f).down; if (!held) { lost++; f.st.thrown++; f.spin = 1.6; f.mini.st.move = 'tumble'; pop(pill.root.position, `${f.seat.name} LET GO`, 'bad'); ctx.vibrate(f.seat, 400); } }
          if (!lost) pop(pill.root.position, 'EVERYBODY HELD ON', 'good');
          e.after && e.after(lost);
        } else if (e.k === 'zap') {
          heart = clamp(16 + e.presses * 1.6 * 7 / n, 16, 48); flash('#dff6ff'); ctx.sfx('gr-zap', 0.9, 0.9); shake = 0.6;
          card(lifeOver ? 'NO PULSE' : "HE'S BACK", lifeOver ? 'GRAMPA IS GONE' : `${Math.round(heart)}%`, lifeOver ? 'Last chance: fix him in the heart' : 'For now'); if (!lifeOver) radio('GRAMPA', LINES.back, 3);
        }
      }
    }

    // ---------- the pill: the pilot steers it inside the tube; the current carries it ----------
    function flyStep(dt) {
      const s = S, f = F[pilotI], c = f ? inp(f) : ZERO, room = Math.max(0.4, s.room(PS.d) - PILL_R() * 0.55 + (s.id === 'stomach' ? 0 : 0));
      const steer = ev && ev.k !== 'hold' ? 0 : 1;
      PS.vx += c.x * 40 * dt * steer; PS.vy += c.y * 40 * dt * steer; PS.vx *= Math.exp(-dt * 7); PS.vy *= Math.exp(-dt * 7);
      PS.x += PS.vx * dt; PS.y += PS.vy * dt;
      const off = Math.hypot(PS.x, PS.y); if (off > room) { const k = room / off; PS.x *= k; PS.y *= k; const into = (PS.vx * PS.x + PS.vy * PS.y) / room; if (into > 2.2) { hurtPill(3, null); hurtGrampa(0.5, pill.root.position, false); if (Math.random() < 0.5) pop(pill.root.position, 'SCRAPE', 'bad'); } PS.vx -= into * PS.x / room * 1.5; PS.vy -= into * PS.y / room * 1.5; }
      if (s.id === 'stomach') { const ay = s.acidY(pill.root.position.x, pill.root.position.z); A.runAt(s.run, PS.d, F0); const floor = ay - F0.p.y - 1.2; if (PS.y < floor) { PS.y = ease(PS.y, floor, 2, dt); } }
      // forward: the scene's own speed, BOOST, slowed by things stuck on you, blown back by a cough
      PS.boost = Math.max(0, PS.boost - dt); PS.cd = Math.max(0, PS.cd - dt); PS.sticky = Math.max(0, PS.sticky - dt);
      if (f && c.pressed && !ev && s.btnPilot === 'BOOST' && n > 1 && PS.cd <= 0 && !PS.lock) { PS.boost = 1.3; PS.cd = 3.2; ctx.noise({ dur: 0.4, vol: 0.06, f: 300 }); s.shake && s.shake(); pop(pill.root.position, 'BOOST', 'tool'); }
      if (f && c.pressed && s.phase === 'ram' && s.ram) s.ram();
      let tgt = PS.lock ? 0 : s.base / LEN * (PS.boost > 0 ? 1.85 : 1) * Math.pow(0.75, slowOf()) * (PS.sticky > 0 ? 0.4 : 1);
      if (ev && ev.k === 'zap') tgt = 0;
      PS.spd = ease(PS.spd, tgt, PS.spd < 0 ? 1.6 : 2.2, dt);
      if (!(s.id === 'heart')) PS.d = Math.max(1, PS.d + PS.spd * dt);
      if (s.id === 'clog' && s.phase !== 'rammed' && s.phase !== 'go') PS.d = ease(PS.d, s.stop, 3, dt);
      // where it is, which way it faces, a bank into turns
      A.runAt(s.run, PS.d, F0); const pos = V1.copy(F0.p).addScaledVector(F0.r, PS.x).addScaledVector(F0.u, PS.y);
      PS.knock = Math.max(0, PS.knock - dt * 2.5); const kx = (Math.random() - 0.5) * PS.knock * 0.3, ky = (Math.random() - 0.5) * PS.knock * 0.3;
      pill.root.position.copy(pos).addScaledVector(F0.r, kx).addScaledVector(F0.u, ky);
      pill.root.quaternion.setFromRotationMatrix(M4.makeBasis(F0.r, F0.u, V2.copy(F0.t).negate()));
      PS.roll = ease(PS.roll, -PS.vx * 0.09, 6, dt); pill.root.quaternion.multiply(Q.setFromAxisAngle(Z, PS.roll)).multiply(Q.setFromAxisAngle(V3.set(1, 0, 0), PS.vy * 0.05));
      pill.root.scale.setScalar(PS.grow);
      pill.prop.rotation.z += dt * (6 + Math.abs(PS.spd) * 4);
      // bumping into things
      for (const t of things) if (t.alive && t.solid && t.onBump) { if (t.k === 'hair') { if (segDist(pill.root.position, t.base, t.dir, t.len) < 0.42 * PS.grow + 0.12) t.onBump(t); } else if (t.pos.distanceTo(pill.root.position) < t.r * (t.s || 1) * 0.85 + PILL_R()) t.onBump(t); }
      // the camera: behind and a little above, inside the tube.
      // when the pill parks in front of something big, it comes in over the pill's right shoulder, so the target is clear;
      // while the crew keeps his heart going it stands back, with the pill and the valve over the pacemaker strip
      const close = (s.id === 'clog' && (s.phase === 'blast' || s.phase === 'ram')) || (s.id === 'heart' && s.phase === 'jam') || (s.id === 'stomach' && s.phase === 'drill'), back = s.id === 'heart' && s.phase !== 'jam';
      s.camK = ease(s.camK || 0, close ? 1 : 0, 2.5, dt); s.camB = ease(s.camB || 0, back ? 1 : 0, 2, dt); const ck = s.camK, big = 0.6 + PS.grow * 0.4;
      const camD = PS.d - lerp(lerp(5.4 * big, 4.7, ck), 7, s.camB), cr = Math.max(0.2, s.room(camD) - 0.3); let cx = PS.x * lerp(0.5, 0.55, ck) + ck * 1.7, cy = PS.y * lerp(0.5, 0.55, ck) + lerp(1.6 * big, 1.5, ck); const co = Math.hypot(cx, cy); if (co > cr) { cx *= cr / co; cy *= cr / co; }
      A.runPoint(s.run, camD, cx, cy, V2, F1); const look = A.runPoint(s.run, PS.d + lerp(7, 10, ck), PS.x * lerp(0.7, 0.15, ck), PS.y * lerp(0.7, 0.15, ck) + lerp(0.75, 0, ck) - s.camB * 2.6, V3, F1);
      const snap = s.shot ? 0 : 1; s.shot = 1; camP.lerp(V2, snap || 1 - Math.exp(-dt * 7)); camL.lerp(look, snap || 1 - Math.exp(-dt * 9)); A.runAt(s.run, PS.d, F1); camU.lerp(F1.u, snap || 1 - Math.exp(-dt * 5)).normalize();
      // round a tight bend it would look past the pill: turn it back until the pill is well inside the picture
      V2.subVectors(camL, camP); V3.subVectors(pill.root.position, camP); const ll = V2.length() || 1, an = V2.angleTo(V3); if (an > 0.36) { V2.normalize().lerp(V3.normalize(), Math.min(1, (an - 0.36) / an)).normalize(); camL.copy(camP).addScaledVector(V2, ll); }
    }
    const PILL_R = () => 0.62 * PS.grow;
    const segDist = (p, a, dir, len) => { V3.subVectors(p, a); const k = clamp(V3.dot(dir), 0, len); return V3.addScaledVector(dir, -k).length(); };
    const camP = new V(0, 4, 10), camL = new V(0, 1, 0), camU = new V(0, 1, 0);

    // ---------- lasers: each gunner's sight is a spot on the TV; the ray from the camera through it finds what it hits ----------
    const ray = new THREE.Raycaster(), ND = new THREE.Vector2();
    const screenOf = (p, out = { x: 0, y: 0, z: 0 }) => { V3.copy(p).project(camera); out.x = V3.x; out.y = V3.y; out.z = V3.z; return out; };
    function aimMove(f, dt) {
      const c = inp(f); if (f.spin > 0) { f.spin -= dt; f.sx += Math.cos(T * 13 + f.i) * dt * 2; f.sy += Math.sin(T * 11 + f.i) * dt * 2; }
      f.sx = clamp(f.sx + c.x * 1.75 * dt, -0.97, 0.95); f.sy = clamp(f.sy + c.y * 1.75 * dt, -0.9, 0.82);
      // a little help: sights drift onto the nearest thing to shoot
      let best = null, bd = 0.13, sp = { x: 0, y: 0, z: 0 };
      for (const t of things) if (inReach(t)) { screenOf(t.pos, sp); if (sp.z > 1) continue; const d = Math.hypot(sp.x - f.sx, sp.y - f.sy); if (d < bd) { bd = d; best = { x: sp.x, y: sp.y }; } }
      if (best && !f.seat.bot) { f.sx += (best.x - f.sx) * Math.min(1, dt * 3.2); f.sy += (best.y - f.sy) * Math.min(1, dt * 3.2); }
      f.cool -= dt;
      if (c.down && f.cool <= 0 && S.fly && !ev && canFire()) { f.cool = 0.21; fire(f); }
    }
    const canFire = () => !(S.id === 'stomach' && S.phase === 'drill') && !(S.id === 'heart' && (S.phase === 'beat' || S.phase === 'zap' || S.phase === 'fixed')) && !(S.id === 'clog' && S.phase === 'rammed');
    function fire(f, sx = f.sx, sy = f.sy) {
      ND.set(sx, sy); ray.setFromCamera(ND, camera); const o = ray.ray.origin, d = ray.ray.direction;
      let best = null, bt = 80;
      for (const t of things) { if (!inReach(t)) continue; const r = t.r * (t.s || 1) * (t.k === 'hair' ? 0.5 : 1) + 0.15; const tt = raySphere(o, d, t.pos, r); if (tt > 1.5 && tt < bt) { bt = tt; best = t; } }
      let hit, tw = 0, land = true;
      if (best) hit = V1.copy(o).addScaledVector(d, bt).clone();
      else { tw = wallHit(o, d); land = tw > 5; hit = V1.copy(o).addScaledVector(d, Math.max(7, tw)).clone(); } // (a wall right beside the camera: the beam goes on into it, with no sparks in everybody's face)
      const m = pill.muzzles[(f.mz = (f.mz || 0) ^ 1)], from = V2.copy(m).applyMatrix4(pill.root.matrixWorld).clone();
      beams.push({ a: from, b: hit, col: color(f), t: 0.08, w: 0.04 * PS.grow }); pew();
      if (best) {
        best.hp--; best.onHit && best.onHit(best, f); burst(hit, 0xffffff, 3, 2, 0.04, 0.25);
        if (best.hp <= 0) { best.alive = false; f.st.kills++; heart = Math.min(100, heart + (HEAL[best.k] || 0) * FED); score(f, best.pts || 1, best.pos, best.junk ? `GOT ${best.name}` : best.k === 'wbc' ? 'WHITE CELL DOWN' : best.name ? `+${best.name}` : ''); if (best.junk) { f.st.grabs++; ctx.tone({ type: 'triangle', f0: 600, f1: 1200, dur: 0.18, vol: 0.06 }); burst(best.pos, 0xffd23a, 16, 2.5, 0.06); } else { burst(best.pos, killCol(best.k), 18, 3.5, 0.07); ctx.sfx('gr-squish', 0.45, 1.2 + Math.random() * 0.4); } best.onKill && best.onKill(best, f); }
      } else if (S.wall || S.id === 'stomach' || S.id === 'heart') {
        if (S.id === 'stomach' && hit.y <= S.acidY(hit.x, hit.z) + 0.3) { burst(hit, 0xd8ff6a, 4, 2, 0.05); return; }
        if (S.id === 'heart' && hit.z < -10 && Math.hypot(hit.x, hit.y) < 3) return; // (through the valve)
        if ((f.burnT || 0) <= T) { f.burnT = T + 0.3; f.st.burns++; hurtGrampa(0.03, hit, land); } if (!land) return; burst(hit, 0xffb060, 4, 2, 0.04, 0.3);
        if (burns.length >= 60) burns.shift(); const nrm = (S.run && S.rad ? V3.copy(F1.p) : V3.set(0, 0, 0)).sub(hit).normalize().clone(); burns.push({ p: hit, n: nrm, d: S.rad ? hitD : hit.y, s: 0.1 + Math.random() * 0.12 });
      }
    }
    // clearing out the gunk does his heart good
    const FED = 0.75 / (0.6 + GUNS * 0.2), HEAL = { germ: 0.35, wbc: 0.6, glob: 0.3, bub: 0.25, boog: 0.3, hair: 0.15, cake: 0.3, prune: 0.3, candy: 0.3, peanut: 0.3, vitamin: 0.3, teeth: 0.3 };
    const killCol = k => ({ germ: 0x7ccf3a, wbc: 0xffffff, boog: 0x9ab83a, hair: 0x3a2a24, spot: 0xffb030, glob: 0xf0d060, bub: 0xd8ff6a, cake: 0xffc0d0, prune: 0x5a2a50, candy: 0xffc040 })[k] || 0xffe0c0;
    const raySphere = (o, d, c, r) => { const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z, b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, h = b * b - cc; return h < 0 ? -1 : -b - Math.sqrt(h); };
    // where a shot hits the wall: the tube near the pill as a straight pipe, a chamber as an egg
    function wallHit(o, d) {
      if (S.id === 'stomach') { const t1 = rayEgg(o, d, V2.set(0, 0, 0), 17, 10, 11), ty = (S.acidY(0, 0) - o.y) / d.y; return ty > 0 && ty < t1 ? ty : t1; }
      if (S.id === 'heart') return Math.min(rayEgg(o, d, V2.set(0, 0, 0), 9, 8, 13), d.z < 0 ? (-10.5 - o.z) / d.z : 99);
      // a tube: walk along the ray until it is further from the middle of the run than the wall is there
      const run = S.run; let k = clamp(Math.round((PS.d - 5) / run.step), 0, run.N - 1), t = 0.5, last = 0.5;
      for (; t < 42; t += 0.6) {
        V2.copy(o).addScaledVector(d, t); let q = V2.distanceToSquared(run.P[k]);
        while (k < run.N - 1) { const m = V2.distanceToSquared(run.P[k + 1]); if (m >= q) break; q = m; k++; }
        V3.subVectors(V2, run.P[k]); const x = V3.dot(run.R[k]), y = V3.dot(run.U[k]), r = Math.hypot(x, y), wall = S.rad(k * run.step, Math.atan2(y, x)) - 0.05;
        if (r >= wall) { hitD = k * run.step; F1.p.copy(run.P[k]); return t - last > 0 ? last + (t - last) * 0.6 : t; }
        last = t;
      }
      hitD = k * run.step; F1.p.copy(run.P[k]); return 42;
    }
    let hitD = 0;
    // what a laser can reach: in front of the pill (or stuck on it), and near enough to be seen
    const inReach = t => t.alive && t.shoot && (t.latched || t.k === 'dummy' || (V3.subVectors(t.pos, pill.root.position).lengthSq() < (t.junk ? 90 : RANGE * RANGE) && V3.dot(F0.t) > -0.3 * RANGE && (S.id === 'stomach' || V3.dot(F0.t) > 0)));
    const rayEgg = (o, d, c, rx, ry, rz) => { const ox = (o.x - c.x) / rx, oy = (o.y - c.y) / ry, oz = (o.z - c.z) / rz, dx = d.x / rx, dy = d.y / ry, dz = d.z / rz, a = dx * dx + dy * dy + dz * dz, b = 2 * (ox * dx + oy * dy + oz * dz), cc = ox * ox + oy * oy + oz * oz - 1, h = b * b - 4 * a * cc; return h < 0 ? 40 : (-b + Math.sqrt(h)) / (2 * a); };

    // ---------- bots: a keen but slightly drunk crew ----------
    function botIn(f) {
      const b = f.bot, out = { x: 0, y: 0, down: false, pressed: false };
      const press = () => { if (b.tap > 0.16) { b.tap = 0; out.pressed = true; out.down = true; } };
      if (!S || trans) return out;
      if (S.id === 'shrink') { if (st > 0.8 + f.i * 0.45) out.pressed = true; return out; }
      if (ev && ev.k === 'hold') { out.down = b.hold && ev.T - ev.t > b.react; return out; }
      if (ev && ev.k === 'zap') { if (Math.random() < 0.3) press(); return out; }
      const sp = { x: 0, y: 0, z: 0 };
      // the heart's beats and the CLEAR
      if (S.id === 'heart' && S.phase === 'beat') { if (!b.next || b.next < T - 0.5) { const nb = S.beats.find(x => x > T + 0.05 && x !== b.done); if (nb) { b.next = nb + (Math.random() - 0.5) * 0.18; b.skip = Math.random() < 0.12; } } if (b.next && T >= b.next && b.next !== b.done) { b.done = b.next; if (!b.skip) { out.pressed = true; out.down = true; } b.next = 0; } return out; }
      if (S.id === 'heart' && S.phase === 'zap') { if (Math.abs(S.zapT - 2.4 - (f.i % 3) * 0.08) < 0.05 && Math.random() < 0.85) out.pressed = true; return out; }
      if (isPilot(f)) {
        // fly a clear line: score a few spots across the tube by how near the next things are, steer at the best
        const room = S.room(PS.d) * 0.62; let bx = 0, by = 0, bs = -1e9;
        if (S.id === 'blood' && PS.d > S.F - 22 && PS.d < S.F + 2) { bx = FORK * 1.4 * (f.bot.dumb == null ? (f.bot.dumb = Math.random() < 0.15 ? -1 : 1) : f.bot.dumb); by = 0; }
        else if (S.id === 'stomach' && S.phase === 'drill') { bx = 0; by = 0; }
        else for (const [cx, cy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
          const px = cx * room, py = cy * room; let sc = -Math.hypot(px - PS.x, py - PS.y) * 0.3;
          A.runAt(S.run, PS.d, F1);
          for (const t of things) { if (!t.alive || !t.solid) continue; const rel = V3.subVectors(t.pos, F1.p), along = rel.dot(F1.t); if (along < -1 || along > 11) continue; const dx = rel.dot(F1.r) - px, dy = rel.dot(F1.u) - py, dd = Math.hypot(dx, dy); sc -= Math.max(0, 2.4 - dd) * (12 - along); }
          if (S.id === 'stomach') { const ay = S.acidY(F1.p.x, F1.p.z) - F1.p.y; if (py < ay + 1.4) sc -= (ay + 1.4 - py) * 20; }
          if (sc > bs) { bs = sc; bx = px; by = py; }
        }
        const k = 1.6; out.x = clamp((bx - PS.x) * k - PS.vx * 0.3, -1, 1); out.y = clamp((by - PS.y) * k - PS.vy * 0.3, -1, 1);
        if ((S.id === 'stomach' && S.phase === 'drill')) out.down = true;
        if (S.phase === 'ram') { if (Math.random() < 0.04) out.pressed = true; }
        else if (S.btnPilot === 'BOOST' && PS.cd <= 0 && (slowOf() > 0 || Math.random() < 0.004)) out.pressed = true;
        if (!(n > 1) || S.btnPilot === 'FIRE') { gunBot(f, out, sp); }
        return out;
      }
      gunBot(f, out, sp); return out;
    }
    function gunBot(f, out, sp) {
      const b = f.bot; let tx = 0, ty = 0;
      if (S.id === 'stomach' && S.phase === 'drill') { screenOf(S.X, sp); tx = sp.x + Math.sin(T + f.i) * 0.05; ty = sp.y; out.down = Math.hypot(f.sx - sp.x, f.sy - sp.y) < 0.16; }
      else {
        if (!b.tgt || !b.tgt.alive || (b.t -= 1 / 60) <= 0) { b.t = 0.8 + Math.random(); const list = things.filter(t => inReach(t) && screenOf(t.pos, sp).z < 1 && Math.abs(sp.x) < 0.95 && Math.abs(sp.y) < 0.9); list.sort((a, c) => a.pos.distanceTo(pill.root.position) - c.pos.distanceTo(pill.root.position)); b.tgt = list[f.i % Math.max(1, Math.min(3, list.length))] || null; }
        if (b.tgt) { screenOf(b.tgt.pos, sp); tx = sp.x; ty = sp.y; out.down = Math.hypot(f.sx - tx, f.sy - ty) < 0.08; } else { tx = Math.sin(T * 0.4 + f.i) * 0.3; ty = 0.1; }
      }
      out.x = clamp((tx - f.sx) * 5 + (Math.random() - 0.5) * 0.3, -1, 1); out.y = clamp((ty - f.sy) * 5 + (Math.random() - 0.5) * 0.3, -1, 1);
    }

    // ---------- the phones: a stick and one button that says what it does now ----------
    function phones() {
      for (const f of F) {
        let ui;
        if (!S || trans) continue;
        if (S.id === 'shrink') ui = f.shrunk ? { kind: 'wait', title: 'Shrunk!', body: 'You are in the pill. Wait for the others.' } : { kind: 'one', label: { label: 'SHRINK ME', sub: 'tap it' } };
        else if (S.id === 'end') ui = { kind: 'wait', title: S.o && S.o.lives ? 'Grampa lives!' : 'Grampa is gone', body: `${Math.round(f.st.pts)} points` };
        else {
          let label = isPilot(f) ? S.btnPilot : S.btnGun, sub = label === 'BOOST' ? 'go faster' : 'hold to shoot', hint = !isPilot(f) ? 'Aim your laser' : label === 'FIRE' ? 'Fly and aim' : 'Fly the pill';
          if (n === 1) { label = 'FIRE'; sub = 'shoots straight ahead'; }
          if (ev) { label = ev.k === 'hold' ? 'HOLD ON' : 'ZAP'; sub = ev.k === 'hold' ? 'hold it down' : 'mash it'; }
          else if (S.id === 'stomach' && S.phase === 'drill') { label = 'DRILL'; sub = isPilot(f) ? 'hold it, stay on the X' : 'hold it, aim at the X'; }
          else if (S.id === 'clog' && S.phase === 'ram' && isPilot(f)) { label = 'RAM'; sub = 'tap it now'; }
          else if (S.id === 'heart' && (S.phase === 'beat')) { label = 'BEAT'; sub = 'when a heart hits the line'; hint = 'Watch the line on the TV'; }
          else if (S.id === 'heart' && S.phase === 'fixed') { label = '♥'; sub = S.gone ? 'he is gone' : 'he is back!'; }
          else if (S.id === 'heart' && S.phase === 'zap') { label = 'ZAP'; sub = 'tap it on CLEAR'; }
          else if (isPilot(f) && S.btnPilot === 'BOOST' && n > 1 && PS.cd > 0) sub = 'wait a moment';
          ui = { kind: 'stick', hint, buttons: [{ label, sub }] };
        }
        const key = JSON.stringify(ui); if (key !== f.uiKey) { f.uiKey = key; ctx.screen(f.seat, ui); }
        const all = ev || S.id === 'heart' && S.phase !== 'jam' || S.id === 'stomach' && S.phase === 'drill'; // (everybody has the same job)
        const msg = !S.fly ? (S.id === 'shrink' ? (f.shrunk ? 'Shrunk' : 'Tap SHRINK ME') : S.o && !S.o.lives ? 'Rest in peace' : 'Happy birthday') : all ? 'Everybody together' : n === 1 ? 'Fly and shoot' : isPilot(f) ? S.btnPilot === 'FIRE' ? 'PILOT: fly and shoot' : 'PILOT: fly the pill' : 'GUNNER: aim and FIRE';
        if (msg !== f.msg) { f.msg = msg; ctx.status(f.seat, { msg }); }
      }
    }

    // ---------- the end: the drinks ----------
    function finish() {
      const o = outcome(heart, deaths), rows = tally(F.map(f => ({ ...f.st, pts: Math.round(f.st.pts) })), { lives: o.lives });
      G.results = rows; G.outcome = o; const best = rows.findIndex(r => /^MVP/.test(r.note));
      G.headline = o.lives ? `Grampa lives! He's ${o.age} now${best >= 0 ? ` · MVP ${F[best].seat.name}` : ''}` : `Grampa died at 90 · ${deaths} flatlines`;
      el.stamp.innerHTML = o.lives ? `GRAMPA LIVES<small>age ${o.age} and counting</small>` : `TIME OF DEATH<small>somebody find the will</small>`; el.stamp.className = 'stamp on ' + (o.lives ? 'ok' : 'dead');
      radio('GRAMPA', o.lives ? pick(LINES.lives) : '...', 4); ctx.sfx(o.lives ? 'gr-win' : 'gr-lose', 0.8);
      gp.xeyes.visible = !o.lives; gp.pupils.visible = o.lives;
    }

    // ---------- the clock ----------
    const G = { scene, camera, done: false, results: [], headline: '', F, PS, PIL, FORK, get sc() { return SCENES[si] ? SCENES[si].id : ''; }, get S() { return S; }, get heart() { return heart; }, set heart(v) { heart = v; }, get deaths() { return deaths; }, get ev() { return ev; }, get things() { return things; }, get pilot() { return pilotI; }, get trans() { return !!trans; }, get T() { return T; } };
    for (const f of F) ctx.status(f.seat, { msg: 'Grampa needs you' });
    enter(clamp(sceneIndex(QS.get('grscene') || 'shrink'), 0, SCENES.length - 1));
    if (si > 0 && S.fly) for (const f of F) { f.shrunk = true; f.mini.root.visible = true; }
    let ecgT = 0;
    const beatEnv = () => { const p = beatPh % 1; return p < 0.12 ? Math.sin(p / 0.12 * PI) : 0; };
    G.update = dt => {
      T += dt; frameIn.clear(); pewT -= dt; owT -= dt;
      // a scene change: fade out, swap, fade in
      if (trans) { trans.t += dt; if (!trans.swapped && trans.t >= 0.4) { trans.swapped = true; enter(trans.i); } if (trans.t >= 0.55) { el.fade.classList.remove('on'); } if (trans.t >= 0.9) { trans = null; sceneBrief(); } }
      if (!trans || trans.swapped) {
        st += dt; S.update(dt);
        if (S.sayT > 0 && (S.sayT -= dt) <= 0) S.say[1]();
        evStep(dt); if (alertT > 0 && (alertT -= dt) <= 0) alertOff();
        if (S.fly) {
          relieve(dt);
          if (si > 0 && si < SCENES.length - 1 && !(S.id === 'heart' && S.phase !== 'jam')) heart -= dt * 0.2 / LEN;
          if (heart <= 0 && !ev && !trans && !lifeOver && !(S.id === 'heart' && S.phase !== 'jam')) flatline(); heart = Math.max(0, heart);
          if (lifeOver) heart = 0;
          PS.hull = Math.min(100, PS.hull + dt * 1.2); if (PS.hull <= 0) { PS.hull = 35; card('HULL BREACH', 'PATCHED WITH GUM', 'It will hold. Probably.'); hurtGrampa(4); pilotGoof('crash'); }
        }
      }
      if (S && S.fly) { flyStep(dt); for (const f of F) if (!isPilot(f) || n === 1 || S.btnPilot === 'FIRE') aimMove(f, dt); }
      if (S && S.fly && n === 1) { const f = F[0]; f.sx = ease(f.sx, 0, 3, dt); f.sy = ease(f.sy, 0.05, 3, dt); }
      phones();

      // the living room
      if (room.visible) roomStep(dt);
      // crew in the bubble
      for (const f of F) { const m = f.mini; if (!m.root.visible) continue; m.st.steer = isPilot(f) ? clamp(inp(f).x, -1, 1) : 0; if (f.spin <= 0 && m.st.move === 'tumble') m.st.move = 'drive'; if (S && S.id === 'heart' && S.phase === 'fixed') m.st.move = S.gone ? 'sulk' : 'cheer'; m.update(T, dt); }
      // things, drawn
      if (S) for (const [k, im] of Object.entries(S.ims)) { if (k === 'rbc') continue; if (k === 'hair') { drawHair(im, things.filter(t => t.k === 'hair')); continue; } let c = 0; for (const t of things) { if ((!t.alive && !t.show) || t.k !== k || c >= im.instanceMatrix.count) continue; im.setMatrixAt(c++, M4.compose(t.pos, t.q, S3.setScalar(t.s || 1))); } im.count = c; im.instanceMatrix.needsUpdate = true; }
      for (let i = things.length - 1; i >= 0; i--) if (!things[i].alive && things[i].k !== 'nut' && things[i].k !== 'uvula') things.splice(i, 1);
      // walls breathe
      if (S && S.U) S.U.uT.value = T;
      // effects
      fxStep(dt);
      // the camera
      shake = Math.max(0, shake - dt * 1.4); const sh = shake * shake * 0.35;
      if (S && S.fly) { camera.position.copy(camP).add(V1.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh)); camera.up.copy(camU); camera.lookAt(camL); camera.fov = ease(camera.fov, 62 + (PS.boost > 0 ? 8 : 0) + Math.min(10, Math.abs(PS.spd) * 0.4), 4, dt); camera.updateProjectionMatrix(); }
      // the HUD
      hudStep(dt);
      // (tests) a target that sits in one gunner's sights
      for (const t of things) if (t.k === 'dummy' && t.alive) { const f = F[t.f]; ND.set(f.sx, f.sy); ray.setFromCamera(ND, camera); t.pos.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 3); }
    };

    function roomStep(dt) {
      const sh = S && S.id === 'shrink', en = S && S.id === 'end';
      // grampa: clutching his chest, drinking, sneezing, dancing, or dead
      const o = en && S.popped ? S.o : null, k = sh ? S.armR() : 0;
      gp.armL.rotation.set(sh || (en && !S.popped) ? -1.05 + Math.sin(T * 17) * 0.05 : 0, 0, sh ? -0.5 : 0);
      gp.armR.rotation.set(-k * 1.45, 0, k * 0.55); gp.jaw.rotation.x = sh ? k * 0.5 + (S.phase === 'drink' ? Math.max(0, Math.sin(T * 14)) * 0.2 * k : 0) : en && !S.popped ? 0.6 : 0;
      gp.head.rotation.set(sh ? -k * 0.4 + Math.sin(T * 1.3) * 0.05 : en && !S.popped ? -0.5 : 0, 0, sh ? Math.sin(T * 0.9) * 0.06 : 0);
      gp.body.position.set(0, 0, 0); gp.body.rotation.set(0, 0, 0);
      if (o && o.lives) { const u = clamp((S.t2 - 1.1) / 0.8, 0, 1); gp.body.position.set(0, u * 0.5 + Math.abs(Math.sin(T * 7)) * 0.25 * u, u * 1.2); gp.body.rotation.z = Math.sin(T * 3.5) * 0.12 * u; gp.armL.rotation.set(-2.6 * u + Math.sin(T * 7) * 0.4 * u, 0, -0.3); gp.armR.rotation.set(-2.6 * u + Math.sin(T * 7 + 2) * 0.4 * u, 0, 0.3); gp.head.rotation.set(Math.sin(T * 7) * 0.15 * u, 0, Math.sin(T * 3.5) * 0.2 * u); gp.jaw.rotation.x = 0.3 * u; }
      else if (o && !o.lives) { gp.head.rotation.set(0.55, 0, 0.3); gp.armL.rotation.set(0.2, 0, 0.3); gp.armR.rotation.set(0.2, 0, -0.3); gp.body.rotation.x = 0.12; }
      // the glass: on the table, then in his hand, then at his mouth
      if (sh && S.phase === 'drink') { gp.hand.updateMatrixWorld(true); glass.position.setFromMatrixPosition(gp.hand.matrixWorld).y -= 0.25; glass.rotation.x = -k * 1.2; } else if (!en) { glass.position.set(0.9, 0.88, 0.75); glass.rotation.set(0, 0, 0); }
      // the crew, the vet and his ray
      F.forEach((f, i) => { const b = big[i]; if (!b.root.visible) return; if (f.zap > 0) { f.zap -= dt; const q = clamp(f.zap / 0.7, 0, 1); b.root.scale.setScalar(Math.max(0.01, q)); b.root.rotation.y += dt * 14; if (f.zap <= 0) { b.root.visible = false; f.mini.root.visible = true; burst(b.root.position.clone().setY(0.4), 0xffffff, 10, 2, 0.05); } } b.update(T, dt); });
      vet.st.move = sh && F.some(f => f.zap > 0) ? 'swing' : en && S.popped ? (S.o.lives ? 'dance' : 'sulk') : 'stand'; vet.st.swingT = (T * 2) % 1; vet.update(T, dt);
      // soft shadows under everyone
      let c = 0; const put = (x, z, r) => { blob.setMatrixAt(c++, M4.compose(V1.set(x, 0.012, z), Q.identity(), S3.set(r, 1, r))); };
      F.forEach((f, i) => { const b = big[i]; if (b.root.visible) put(b.root.position.x, b.root.position.z, 0.45 * b.root.scale.x); }); put(vet.root.position.x, vet.root.position.z, 0.45); blob.count = c; blob.instanceMatrix.needsUpdate = true;
      // the camera: a wide shot, pushing in on his mouth as he drinks; at the end, wide on the party
      let cp = V1.set(0.1, 3.9, 9.3), cl = V2.set(-0.1, 1.75, -1.2);
      if (sh && S.phase === 'drink') { const u = A.smooth((S.t2 - 0.15) / 1.5); cp.lerp(V3.set(0, 3.0, -0.6), u); cl.lerp(V3.set(0, 2.85, -2.1), u); }
      if (en) { cp.set(1.6, 4.2, 9.0); cl.set(1.2, 1.9, -1.6); if (!S.popped) { cp.set(1.2, 3.4, 2.6); cl.set(1.4, 2.4, -1.8); } }
      const snap = S.shot ? 0 : 1; S.shot = 1; camera.position.lerp(cp, snap || 1 - Math.exp(-dt * 3)); camera.up.set(0, 1, 0); camL.lerp(cl, snap || 1 - Math.exp(-dt * 4)); camera.lookAt(camL);
      if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
    }

    const AXES = ['x', 'y', 'z'];
    function fxStep(dt) {
      // beams
      for (const b of beams) b.t -= dt; for (let i = beams.length - 1; i >= 0; i--) if (beams[i].t <= 0) beams.splice(i, 1);
      beamM.count = 0; for (const b of beams) { if (beamM.count >= 80) break; V1.subVectors(b.b, b.a); const L1 = V1.length(); if (L1 < 0.01) continue; beamM.setMatrixAt(beamM.count, M4.compose(b.a, Q.setFromUnitVectors(UP, V1.normalize()), S3.set(b.w, L1, b.w))); beamM.setColorAt(beamM.count++, C1.set(b.col)); }
      beamM.instanceMatrix.needsUpdate = true; if (beamM.instanceColor) beamM.instanceColor.needsUpdate = true;
      // sparks
      for (const s of sparks) { s.t -= dt; s.vy -= 4 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vx *= 0.97; s.vz *= 0.97; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t <= 0) sparks.splice(i, 1);
      sparkM.count = 0; for (const s of sparks) { sparkM.setMatrixAt(sparkM.count, M4.compose(V1.set(s.x, s.y, s.z), Q.identity(), S3.setScalar(s.s * Math.min(1, s.t * 4)))); sparkM.setColorAt(sparkM.count++, C1.set(s.col)); }
      sparkM.instanceMatrix.needsUpdate = true; if (sparkM.instanceColor) sparkM.instanceColor.needsUpdate = true;
      // scorch marks
      burnM.count = 0; if (S && S.fly) { const u = S.U; for (const b of burns) { const out = 0.05 + (u ? u.uAmp.value * (0.5 + 0.5 * Math.sin(b.d * u.uK.value - T * u.uW.value)) + u.uBeat.value : 0); burnM.setMatrixAt(burnM.count++, M4.compose(V1.copy(b.p).addScaledVector(b.n, out), Q.setFromUnitVectors(Z, b.n), S3.setScalar(b.s))); } } // (they ride on the wall as it breathes)
      burnM.instanceMatrix.needsUpdate = true;
      // little things floating in the fluid, around the camera
      floatM.visible = !!(S && S.fly); if (floatM.visible) { const cpos = camera.position; let i = 0; for (const p of floaters) { p.p.x += Math.sin(T * 0.7 + p.ph) * dt * 0.2; p.p.y += Math.cos(T * 0.5 + p.ph) * dt * 0.2 + (S.id === 'stomach' ? dt * 0.4 : 0); for (const ax of AXES) { const half = ax === 'z' ? 15 : ax === 'y' ? 6 : 8, rel = p.p[ax] - cpos[ax]; if (rel > half) p.p[ax] -= half * 2; else if (rel < -half) p.p[ax] += half * 2; } floatM.setMatrixAt(i++, M4.compose(p.p, Q.identity(), S3.setScalar(floatSize * p.s))); } floatM.count = i; floatM.instanceMatrix.needsUpdate = true; }
    }

    // (the page is only touched when something changed: the same text written again every frame is laid out again every frame)
    const cls = (e, c, on) => { const k = '_' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } }, say = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } }, css = (e, k, v) => { if (e['_s' + k] !== v) { e['_s' + k] = v; e.style[k] = v; } };
    const bar = (e, v) => css(e, 'transform', `scaleX(${clamp(v, 0, 1).toFixed(3)})`);
    const heartPic = (px, col) => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.font = `${px}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText('♥', 48, 52); return c; };
    const heartA = heartPic(60, '#FF5A7A'), heartB = heartPic(78, '#fff');
    function hudStep(dt) {
      const inside = S && S.fly;
      // the crew row, while everybody's button counts at the same time
      const hs = S && S.id === 'heart' ? S.phase : '', drill = S && S.id === 'stomach' && S.phase === 'drill', whoOn = inside && !trans && (!!ev || drill || hs === 'beat' || hs === 'zap');
      cls(el.who, 'on', whoOn);
      if (whoOn) for (const f of F) {
        const k = ev ? ((ev.k === 'hold' && f.seat.bot ? f.bot.hold && ev.T - ev.t > f.bot.react : inp(f).down) ? 'yes' : '') : drill ? (inp(f).down && f.onX ? 'yes' : '') : hs === 'zap' ? (S.zaps && S.zaps.has(f) ? 'yes' : '') : f.lastTap && T - f.lastTap.t < 0.45 ? f.lastTap.k : '';
        if (k !== f.chipK) { f.chipK = k; f.chip.className = k; }
      }
      // crosshairs
      for (const f of F) { const show = inside && !trans && (!isPilot(f) || n === 1 || S.btnPilot === 'FIRE') && !(S.id === 'heart' && S.phase !== 'jam'); cls(f.xh, 'on', !!show); if (show) { f.xh.style.transform = `translate(${((f.sx * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - f.sy * 0.5) * innerHeight).toFixed(1)}px)`; cls(f.xh, 'fire', !!inp(f).down); cls(f.xh, 'drill', !!drill && !!f.onX); } }
      // the objective and its bar
      bar(el.tm, S ? S.p : 0);
      cls(el.obj, 'on', !!inside);
      // grampa's heart: a trace, a number, three lives
      bpm = heart <= 0 ? 0 : clamp(140 - heart * 0.8 + (S && S.id === 'heart' && S.phase === 'jam' ? 40 : 0), 55, 180);
      if (S && S.id === 'heart' && S.phase !== 'jam') beatPh = Math.min(0.99, beatPh % 1 + dt * 1.3); /* (each beat of the heart starts one spike: beatEvent) */ else if (bpm) beatPh += dt * bpm / 60;
      traceAcc += dt * 70; while (traceAcc >= 1) { traceAcc--; const p = beatPh % 1; let v = 0; if (heart > 0) { if (p < 0.08) v = Math.sin(p / 0.08 * PI) * 0.12; else if (p > 0.16 && p < 0.19) v = -0.15; else if (p >= 0.19 && p < 0.23) v = 1; else if (p >= 0.23 && p < 0.27) v = -0.35; else if (p > 0.42 && p < 0.58) v = Math.sin((p - 0.42) / 0.16 * PI) * 0.22; } trace[tracei++ % trace.length] = v + (Math.random() - 0.5) * 0.04; }
      if ((ecgT -= dt) <= 0) { ecgT = 1 / 30; const W = 300, H = 70, col = heart <= 0 ? '#FF3B4A' : heart < 30 ? '#FFD23A' : '#3BFF7A'; g2.clearRect(0, 0, W, H); g2.strokeStyle = col; g2.lineWidth = 2.5; g2.lineJoin = 'round'; g2.beginPath(); for (let i = 0; i < trace.length; i++) { const v = trace[(tracei + i) % trace.length], x = i / (trace.length - 1) * W, y = H * 0.62 - v * H * 0.48; i ? g2.lineTo(x, y) : g2.moveTo(x, y); } g2.globalAlpha = 0.28; g2.lineWidth = 8; g2.stroke(); g2.globalAlpha = 1; g2.lineWidth = 2.5; g2.stroke(); } // (a wide faint line under it for the glow: a canvas blur 30 times a second is dear)
      say(el.hp, String(Math.ceil(heart))); cls(el.gramp, 'on', !!inside); cls(el.gramp, 'flat', heart <= 0); cls(el.gramp, 'low', heart > 0 && heart < 30);
      el.lives.forEach((l, i) => cls(l, 'x', i < deaths));
      cls(el.hull, 'on', !!inside); bar(el.hullU, PS.hull / 100); cls(el.hull, 'low', PS.hull < 30);
      css(el.vig, 'opacity', inside ? (heart < 25 ? 0.5 + (25 - heart) / 25 * 0.5 : 0.35).toFixed(2) : '0.2');
      cls(el.press, 'on', !!(ev && ev.k === 'zap')); if (ev && ev.k === 'zap') say(el.pressI, 'MASH ZAP');
      // pop-ups follow their spot
      for (let i = pops.length - 1; i >= 0; i--) if ((pops[i].t -= dt) <= 0) { pops[i].d.classList.remove('on'); pops.splice(i, 1); }
      // the newest one keeps its place, an older one it would cover moves up a line
      { const fs = Math.min(24, Math.max(12, innerWidth * 0.014)), lh = fs * 1.25; let n = 0;
        for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; screenOf(p.p, V3); if (V3.z > 1 || n >= 9) { css(p.d, 'opacity', '0'); continue; } css(p.d, 'opacity', '');
          const x = (V3.x * 0.5 + 0.5) * innerWidth, w = p.d.textContent.length * fs * 0.36; let y = (0.5 - V3.y * 0.5) * innerHeight;
          for (let k = 0, hit = true; hit && k < 9; k++) { hit = false; for (let q = 0; q < n; q++) { const b = LAID[q]; if (Math.abs(b.x - x) < b.w + w && Math.abs(b.y - y) < lh) { y = b.y - lh; hit = true; } } }
          const b = LAID[n++]; b.x = x; b.y = y; b.w = w; p.d.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; } }
      if (radioT > 0 && (radioT -= dt) <= 0) el.radio.classList.remove('on');
      // the pacemaker strip: beats slide in from the right to the line; each tap is a tick in its player's colour
      if (S && S.id === 'heart' && S.phase === 'beat') {
        const W = 1100, H = 150, X0 = 170, SP = 300; rc2.clearRect(0, 0, W, H);
        rc2.fillStyle = '#0a0206cc'; rc2.fillRect(0, 0, W, H); rc2.strokeStyle = '#ff5a7a55'; rc2.lineWidth = 2; rc2.beginPath(); rc2.moveTo(0, H / 2); rc2.lineTo(W, H / 2); rc2.stroke();
        rc2.fillStyle = '#ffffff22'; rc2.fillRect(X0 - SP * 0.22, 8, SP * 0.44, H - 16); rc2.fillStyle = '#ffffff44'; rc2.fillRect(X0 - SP * 0.1, 8, SP * 0.2, H - 16); rc2.fillStyle = '#fff'; rc2.fillRect(X0 - 2, 4, 4, H - 8);
        for (const b of S.beats) { const x = X0 + (b - T) * SP; if (x < -40 || x > W + 40) continue; const near = Math.abs(b - T) < 0.12; rc2.drawImage(near ? heartB : heartA, x - 48, H / 2 - 48); }
        F.forEach((f, i) => { if (!f.lastTap || T - f.lastTap.t > 0.9) return; const x = X0 + (f.lastTap.t - T) * SP, a = 1 - (T - f.lastTap.t) / 0.9, h = f.lastTap.k === 'miss' ? 5 : 16; rc2.globalAlpha = a; rc2.fillStyle = color(f); rc2.fillRect(x - (f.lastTap.k === 'perfect' ? 7 : 3), 10 + i * 19 + (16 - h) / 2, f.lastTap.k === 'perfect' ? 14 : 6, h); rc2.globalAlpha = 1; }); // (the words are on the crew row)
      }
    }

    // ---------- test hooks ----------
    Object.assign(G, {
      goto(id) { trans = null; el.fade.classList.remove('on'); enter(sceneIndex(id)); for (const f of F) { f.shrunk = true; } },
      skip() { if (!S) return; if (S.id === 'shrink') { for (const f of F) if (!f.shrunk) shrinkOne(f); } else if (S.id === 'clog') PS.d = S.stop - 0.5; else if (S.fly && S.run && S.id !== 'heart') PS.d = S.run.len - 2; },
      place(x, y) { PS.x = x; PS.y = y; PS.vx = PS.vy = 0; },
      aimAt(i, p) { const s = screenOf(p); F[i].sx = s.x; F[i].sy = s.y; },
      shoot(i, p) { const s = screenOf(p); fire(F[i], s.x, s.y); },
      flat() { heart = 0; }, cough: () => S && S.cough && S.cough(), startBeat: () => S && S.startBeat && S.startBeat(),
      nut: () => things.find(t => t.k === 'nut'),
      popNut() { const t = things.find(x => x.k === 'nut' && x.alive); if (t) { t.hp = 0; t.alive = false; t.onKill(t, F[0]); } },
      beatsDone(sync = 1) { if (!S || S.phase !== 'beat') return; S.made = S.total; S.sum = sync * S.total; S.beats.length = 0; },
      crackAll() { if (!S || S.id !== 'clog') return; for (let k = 0; k < 20 && S.phase === 'blast'; k++) { const t = things.find(x => x.k === 'spot' && x.alive); if (!t) { S.spotT = 0; S.update(0); continue; } t.alive = false; t.onKill(t, F[0]); } },
      dummy(i) { thing({ k: 'dummy', f: i, hp: 2, r: 0.4, solid: false, pts: 1, name: 'TEST' }); },
      dummyDead: () => !things.some(t => t.k === 'dummy' && t.alive),
      clear() { for (const t of things) if (t.k !== 'nut' && t.k !== 'uvula') t.alive = false; },
    });
    G.dispose = () => {
      dead = true; dropSet(S); S = null;
      for (const f of F) { f.mini.dispose(); } for (const b of big) b.dispose(); vet.dispose();
      room.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material && o.material.map && !own.includes(o.material.map)) o.material.map.dispose(); } });
      pill.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); pill.glass.dispose();
      for (const o of own) o.dispose && o.dispose();
    };
    G.resize = () => { };
    G.onQuality = () => { };
    return G;
  },
};
