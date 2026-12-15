// ---------- CUT THE RED ONE: one cutter, a ticking bomb, and a manual torn into scraps on everybody else's phone ----------
// First person, close on the bomb. The cutter's phone only has the wires. The others each hold a scrap or two of the
// manual and have to shout the right one over the alarm. The rules of the manual live in redone-logic.js.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { makeBomb, makeStage, deal, COLORS } from './redone-logic.js';

const PI = Math.PI, HEX = Object.fromEntries(COLORS.map(c => [c.id, c.hex])), NAME = Object.fromEntries(COLORS.map(c => [c.id, c.name]));
const LIGHT_HEX = { RED: 0xff2a2a, GREEN: 0x2aff5a, BLUE: 0x2a7bff, YELLOW: 0xffe02a };
const PLAN = [{ wires: 4, cuts: 1, secs: 60, level: 0 }, { wires: 5, cuts: 2, secs: 80, level: 1 }, { wires: 6, cuts: 3, secs: 95, level: 2 }];

// the bomb's face plate, painted once per bomb: serial, sticker and labels. 1024 x 512 for a 2 m x 1 m lid.
function plate(bomb) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#3b424b'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#2b3138'; x.fillRect(292, 40, 456, 432);
  x.strokeStyle = '#1a1e23'; x.lineWidth = 6; x.strokeRect(292, 40, 456, 432); x.strokeRect(8, 8, 1008, 496);
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#FFD23A' : '#1a1e23'; x.beginPath(); x.moveTo(292 + i * 28.5, 40); x.lineTo(320.5 + i * 28.5, 40); x.lineTo(306 + i * 28.5, 62); x.lineTo(277.5 + i * 28.5, 62); x.fill(); }
  x.fillStyle = '#2b3138'; x.fillRect(240, 40, 52, 24); x.fillRect(748, 40, 40, 24);
  for (const [cx, cy] of [[30, 30], [994, 30], [30, 482], [994, 482]]) { x.fillStyle = '#9aa4ae'; x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fill(); x.strokeStyle = '#1a1e23'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 7, cy); x.lineTo(cx + 7, cy); x.stroke(); }
  const lab = (t, px, py, size = 22, col = '#c9d1d8') => { x.fillStyle = col; x.font = `800 ${size}px Oxanium, system-ui, sans-serif`; x.textAlign = 'center'; x.fillText(t, px, py); };
  // serial: a white sticker
  lab('SERIAL', 150, 262); x.fillStyle = '#f4f1e6'; x.fillRect(34, 276, 232, 92); x.strokeStyle = '#1a1e23'; x.lineWidth = 4; x.strokeRect(34, 276, 232, 92); lab(bomb.serial, 150, 346, 68, '#14181c');
  lab('LIGHT', 886, 196); lab('BATTERIES', 886, 268); x.fillStyle = '#1a1e23'; x.fillRect(790, 282, 192, 96);
  // the sticker
  const sx = 150, sy = 438; x.save(); x.translate(sx, sy); x.rotate(-0.12); x.fillStyle = '#f4f1e6'; x.beginPath(); x.arc(0, 0, 58, 0, 7); x.fill();
  if (bomb.sticker === 'STAR') { x.fillStyle = '#FFB81F'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 20 : 46, a = -PI / 2 + i * PI / 5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); }
  else if (bomb.sticker === 'HEART') { x.fillStyle = '#E8342A'; x.beginPath(); x.moveTo(0, 38); x.bezierCurveTo(-60, -6, -30, -48, 0, -18); x.bezierCurveTo(30, -48, 60, -6, 0, 38); x.fill(); }
  else if (bomb.sticker === 'SKULL') { x.fillStyle = '#14181c'; x.beginPath(); x.arc(0, -8, 34, 0, 7); x.fill(); x.fillRect(-20, 14, 40, 24); x.fillStyle = '#f4f1e6'; x.beginPath(); x.arc(-13, -10, 10, 0, 7); x.arc(13, -10, 10, 0, 7); x.fill(); x.fillRect(-11, 22, 4, 16); x.fillRect(-2, 22, 4, 16); x.fillRect(7, 22, 4, 16); }
  else { x.fillStyle = '#FFD23A'; x.beginPath(); x.ellipse(-6, 14, 34, 24, 0, 0, 7); x.fill(); x.beginPath(); x.arc(18, -16, 20, 0, 7); x.fill(); x.fillStyle = '#FF7A1A'; x.beginPath(); x.moveTo(34, -18); x.lineTo(54, -10); x.lineTo(34, -4); x.fill(); x.fillStyle = '#14181c'; x.beginPath(); x.arc(22, -22, 4, 0, 7); x.fill(); }
  x.restore(); lab(bomb.sticker, 262, 500 - 44, 20, '#c9d1d8');
  lab('DO NOT CUT', 886, 428, 20, '#8a949e'); lab('THE WRONG ONE', 886, 454, 20, '#8a949e');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export default {
  id: 'redone', title: 'CUT THE RED ONE', color: '#FF4A3D', phoneBg: '#1A0707', music: 'redone', musicVol: 0.45,
  tagline: 'One of you has the cutters. The rest have the manual. In pieces.',
  tags: ['First person', 'Co-op', '3 bombs'],
  story: 'There is a bomb on the kitchen table. One of you holds the cutters and is not allowed to read. Everyone else has a scrap of the manual, and only one scrap is telling the truth. Shout louder.',
  how: ['The CUTTER sees wires on their phone. Tap a wire to aim, tap it again to cut.', 'Everyone else reads their scrap OUT LOUD. Check it against the bomb on the TV.', 'Only one scrap is true. Wrong wire or out of time: BANG.', 'Three bombs, a new cutter each time, and they get nastier.'],
  phone: 'The cutter gets the wires: tap to aim, tap again to cut.\nEveryone else gets a scrap of the manual to read out loud.',
  drinks: 'BANG: everyone drinks 1, the cutter 2. Defuse it and you hand out 1. Fastest hands out 2 more.',
  wins: 'Defuse your bomb to win.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, BOMBS = Math.max(1, Math.min(9, ctx.opt('bombs', 3))), FUSE = ctx.opt('fuse', 0), L = ctx.quality.L(), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x100606); scene.fog = new THREE.Fog(0x100606, 5, 11);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 30), CAM = new THREE.Vector3(0, 1.94, 1.38), LOOK = new THREE.Vector3(0, 0.98, -0.12);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x331414, 0.9));
    const lamp = new THREE.DirectionalLight(0xffffff, 2.1); lamp.position.set(0.8, 4.5, 2.2); lamp.castShadow = L.sh; lamp.shadow.mapSize.set(1024, 1024); Object.assign(lamp.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 10 }); lamp.shadow.bias = -0.0005; scene.add(lamp);
    const alarm = new THREE.PointLight(0xff1a1a, 0, 9, 1.6); alarm.position.set(0, 2.6, -1.6); scene.add(alarm);
    const own = [], keep = o => { own.push(o); return o; };
    // the kitchen: a table, a wall, a few sad things
    {
      const room = Gp(P(new THREE.BoxGeometry(4.2, 0.1, 2.0), 0x6b4a2f, [0, 0.73, 0]), P(new THREE.BoxGeometry(9, 5, 0.2), 0x4a5560, [0, 2.5, -2.6]), P(new THREE.BoxGeometry(9, 0.1, 6), 0x2a2420, [0, -0.05, 0]),
        P(new THREE.BoxGeometry(1.5, 1.1, 0.08), 0x8fb9d8, [-2.3, 2.5, -2.48]), P(new THREE.BoxGeometry(1.7, 0.1, 0.14), 0xdcd6c6, [-2.3, 1.9, -2.44]), P(new THREE.BoxGeometry(0.9, 2.2, 0.7), 0xdcd6c6, [3.1, 1.1, -2.1]), P(new THREE.CylinderGeometry(0.13, 0.1, 0.26, 10), 0xd83a3a, [-1.55, 0.91, -0.45]), P(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 14), 0xf4f1e6, [1.6, 0.8, 0.35]), P(new THREE.SphereGeometry(0.12, 10, 8), 0xe8a13a, [1.6, 0.9, 0.35], { s: [1, 0.6, 1] }));
      scene.add(bake(room, [], { shadows: false })); room.children.forEach(m => { m.receiveShadow = true; });
    }
    // the bomb sits on a wedge, lid tilted at the cutter
    const rig = new THREE.Group(); rig.position.set(0, 0.86, -0.08); rig.rotation.x = 0.5; scene.add(rig);
    const lidM = keep(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 })), lid = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 1)), lidM); lid.rotation.x = -PI / 2; lid.position.y = 0.171; lid.receiveShadow = true;
    const box = bake(Gp(P(new THREE.BoxGeometry(2, 0.34, 1), 0x2a3037, [0, 0, 0]), P(new THREE.BoxGeometry(2.08, 0.06, 1.08), 0x1a1e23, [0, -0.16, 0])), [], { shadows: true }); rig.add(box, lid);
    scene.add(bake(Gp(P(new THREE.BoxGeometry(1.9, 0.3, 0.8), 0x1a1e23, [0, 0.9, -0.42], { r: [0.5, 0, 0] })), [], { shadows: false }));
    // the clock on the bomb
    const cc = document.createElement('canvas'); cc.width = 256; cc.height = 112; const cx = cc.getContext('2d'), clockT = keep(new THREE.CanvasTexture(cc)); clockT.colorSpace = THREE.SRGBColorSpace;
    const clock = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.5, 0.22)), keep(new THREE.MeshBasicMaterial({ map: clockT }))); clock.rotation.x = -PI / 2; clock.position.set(-0.707, 0.176, -0.27); rig.add(clock);
    let shown = ''; const drawClock = s => { const t = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (t === shown) return; shown = t; cx.fillStyle = '#120303'; cx.fillRect(0, 0, 256, 112); cx.fillStyle = s <= 10 ? '#ff5a4d' : '#ff2a1f'; cx.font = '800 88px Oxanium, system-ui, sans-serif'; cx.textAlign = 'center'; cx.fillText(t, 128, 88); clockT.needsUpdate = true; };
    const bulbM = keep(new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff0000, emissiveIntensity: 1.6 })), bulb = new THREE.Mesh(keep(new THREE.SphereGeometry(0.075, 14, 10)), bulbM); bulb.position.set(0.73, 0.23, -0.31); rig.add(bulb);
    rig.add(bake(Gp(P(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 14), 0x9aa4ae, [0.73, 0.19, -0.31])), [], { shadows: false }));
    const battG = keep(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 12)), battM = keep(new THREE.MeshStandardMaterial({ color: 0xd8a51f, roughness: 0.4, metalness: 0.5 })), batts = [0, 1, 2].map(i => { const b = new THREE.Mesh(battG, battM); b.rotation.x = PI / 2; b.position.set(0.615 + i * 0.115, 0.2, 0.145); b.castShadow = true; rig.add(b); return b; });
    // the wires: each is two halves, so a cut one can spring apart
    const wireG = new THREE.Group(); rig.add(wireG); let wires = [];
    function buildWires(bomb) {
      for (const w of wires) { w.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); wireG.remove(w.g); } wires = [];
      const N = bomb.wires.length;
      bomb.wires.forEach((col, i) => {
        const x = (i - (N - 1) / 2) * Math.min(0.26, 1.5 / N) * 0.52, wob = (rnd() - 0.5) * 0.05, g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: HEX[col], emissive: HEX[col], emissiveIntensity: 0.45, roughness: 0.5 });
        const pts = k => [0, 1, 2, 3, 4].map(j => { const u = (k ? 0.5 : 0) + j / 8; return new THREE.Vector3(wob * Math.sin(u * PI), Math.sin(u * PI) * 0.075 + 0.012, -0.3 + u * 0.62); });
        const half = k => { const pivot = new THREE.Group(), p = pts(k), base = p[k ? 4 : 0].clone(); pivot.position.copy(base); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v => v.clone().sub(base))), 10, 0.021, 7), mat); m.castShadow = true; pivot.add(m); g.add(pivot); return pivot; };
        const a = half(0), b = half(1);
        for (const z of [-0.3, 0.32]) { const t = new THREE.Mesh(battG, battM); t.scale.set(0.9, 0.35, 0.9); t.position.set(0, 0.02, z); g.add(t); }
        g.position.set(x, 0.172, 0); wireG.add(g); wires.push({ g, a, b, x, col, cut: false });
      });
    }
    // the cutters, in a big cartoon glove
    const tool = new THREE.Group(), jawA = new THREE.Group(), jawB = new THREE.Group(), glove = new THREE.Group();
    jawA.add(P(new THREE.BoxGeometry(0.03, 0.02, 0.2), 0xc9d1d8, [0, 0, -0.1]), P(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), 0xe8342a, [0, 0, 0.13], { r: [PI / 2, 0, 0] }));
    jawB.add(P(new THREE.BoxGeometry(0.03, 0.02, 0.2), 0xaab4bb, [0, 0, -0.1]), P(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), 0xe8342a, [0, 0, 0.13], { r: [PI / 2, 0, 0] }));
    bake(jawA, [], { shadows: true }); bake(jawB, [], { shadows: true }); tool.add(jawA, jawB, glove); tool.position.set(0, 0.36, 0.12); tool.rotation.x = -0.25; rig.add(tool);
    function setGlove(seat) { glove.clear(); const col = new THREE.Color(ctx.color(seat)); const g = Gp(P(new THREE.SphereGeometry(0.1, 12, 9), col, [0, 0, 0.24], { s: [1.1, 0.8, 1.2] }), P(new THREE.CylinderGeometry(0.07, 0.085, 0.5, 10), col.clone().multiplyScalar(0.7), [0, -0.03, 0.55], { r: [PI / 2 - 0.12, 0, 0] }), ...[-0.07, 0, 0.07].map(x => P(new THREE.SphereGeometry(0.04, 8, 6), col, [x, 0.01, 0.15], { s: [1, 1, 1.6] }))); glove.add(bake(g, [], { shadows: true })); }
    // smoke for the bad ending
    const puffG = keep(new THREE.SphereGeometry(0.3, 10, 8)), puffM = keep(new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.85 })), puffs = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(puffG, puffM); m.visible = false; m.userData.a = i / 7 * PI * 2; scene.add(m); return m; });
    // a fireball for BANG, a spark for each snip
    const ballM = keep(new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), ball = new THREE.Mesh(puffG, ballM); ball.visible = false; ball.position.set(0, 1.0, -0.1); scene.add(ball);
    const sparkM = keep(new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), spark = new THREE.Mesh(puffG, sparkM); spark.visible = false; rig.add(spark);
    let ballT = 0, sparkT = 0, beatT = 0, camPush = 0;
    // everyone, peering over the bomb
    const W = players.map((seat, i) => { const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(0.56); const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.62 }); tag.position.y = ch.height + 0.12; ch.root.add(tag); scene.add(ch.root); return { seat, ch, take: 0, give: 0, win: false, note: '', time: null }; });
    if (!ctx.test) for (const [nm, f] of [['r-bang', 'kenney-scifi/explosionCrunch_000.ogg'], ['r-low', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['r-snip', 'kenney-impact/impactMetal_light_002.ogg'], ['r-ok', 'kenney-jingles/jingles_STEEL07.ogg'], ['r-new', 'kenney-scifi/computerNoise_001.ogg']]) ctx.sound(nm, f);

    hud.innerHTML = `<div class="alarm"></div><div class="side"><div class="tagx"></div><div class="cut"></div><div class="rule"></div><div class="solo"></div></div><div class="dots"><span>CUTS</span><div></div></div><div class="flash"></div>`;
    const el = { tag: hud.querySelector('.tagx'), cut: hud.querySelector('.cut'), rule: hud.querySelector('.rule'), dots: hud.querySelector('.dots div'), flash: hud.querySelector('.flash'), solo: hud.querySelector('.solo') };

    let T = 0, idx = -1, first = Math.floor(rnd() * n), phase = 'brief', pt = 0, bomb = null, plan = null, live = [], stage = null, cuts = 0, left = 0, aim = -1, cutter = null, snip = 0, shake = 0, tick = 0, defused = 0, used = 0, hands = [];
    const G = { scene, camera, done: false, results: [], headline: '', W, get phase() { return phase; }, get stage() { return stage; }, get bomb() { return bomb; }, get live() { return live; }, get cutter() { return cutter; }, get aim() { return aim; }, get left() { return left; }, get hands() { return hands; }, get bombNo() { return idx + 1; } };

    function nextBomb() {
      idx++; plan = PLAN[Math.min(idx, PLAN.length - 1)]; bomb = makeBomb(plan.wires, rnd); live = bomb.wires.map((_, i) => i); cuts = 0; aim = -1; left = FUSE || plan.secs; used = 0; cutter = W[(first + idx) % n];
      lidM.map && lidM.map.dispose(); lidM.map = plate(bomb); lidM.needsUpdate = true; buildWires(bomb); bulbM.emissive.setHex(LIGHT_HEX[bomb.light]); batts.forEach((b, i) => b.visible = i < bomb.batteries);
      rig.visible = true; puffs.forEach(p => p.visible = false); hud.classList.remove('calm'); setGlove(cutter.seat); shown = ''; drawClock(left);
      // the readers stand in a row behind the table; the cutter is the one holding the cutters
      const others = W.filter(w => w !== cutter); others.forEach((w, i) => { w.ch.root.visible = true; w.ch.root.position.set((i - (others.length - 1) / 2) * Math.min(0.6, 3.3 / Math.max(1, others.length)), 0.16, -1.2); w.ch.st.move = 'panic'; }); cutter.ch.root.visible = false;
      el.tag.textContent = `BOMB ${idx + 1} OF ${BOMBS}`; el.cut.innerHTML = `CUTTER: <b style="--pc:${ctx.color(cutter.seat)}">${cutter.seat.name}</b>`; dots();
      phase = 'brief'; pt = ctx.test ? 0.8 : 3.4; ctx.banner(`BOMB ${idx + 1}`, `${cutter.seat.name} has the cutters`, pt);
      for (const w of W) ctx.screen(w.seat, w === cutter ? { kind: 'wait', title: 'You have the cutters', body: 'You cannot see the manual. Make them read it to you.' } : { kind: 'wait', title: 'You have the manual', body: 'A scrap of it, anyway. Read it OUT LOUD when it shows up.' });
      for (const w of W) ctx.status(w.seat, { msg: w === cutter ? 'CUTTER' : 'READER' });
    }
    function dots() { el.dots.innerHTML = Array.from({ length: plan.cuts }, (_, i) => `<i class="${i < cuts ? 'ok' : ''}"></i>`).join(''); el.rule.textContent = n > 1 ? `Readers: shout your scrap. Only ONE is telling the truth. ${plan.cuts - cuts} cut${plan.cuts - cuts === 1 ? '' : 's'} to go.` : `Only ONE scrap is telling the truth. ${plan.cuts - cuts} cut${plan.cuts - cuts === 1 ? '' : 's'} to go.`; }
    function cutterScreen() {
      ctx.screen(cutter.seat, { kind: 'pick', title: aim < 0 ? 'Tap a wire to aim' : 'Tap it AGAIN to cut', cols: 2, sel: aim < 0 ? undefined : 'w' + aim, keep: true, pages: n === 1 ? stage.scraps.map(s => ({ head: 'SCRAP ' + s.n, text: s.text })) : undefined,
        options: live.map((wi, k) => ({ id: 'w' + wi, label: `${k + 1} · ${NAME[bomb.wires[wi]]}`, color: HEX[bomb.wires[wi]] })), sub: 'Wires are listed left to right. Cut ones are gone.' });
    }
    function newStage() {
      const readers = W.filter(w => w !== cutter), want = Math.max(plan.level >= 1 ? 4 : 3, Math.min(6, readers.length));
      stage = makeStage(bomb, live, { scraps: want, level: plan.level, rnd }); hands = deal(stage.scraps, readers.length, rnd); aim = -1;
      readers.forEach((w, i) => ctx.screen(w.seat, { kind: 'text', title: 'Read it out loud', pages: hands[i].map(s => ({ head: 'SCRAP ' + s.n, text: s.text })), sub: 'Only one scrap in the room is true. Count only the wires that are still in one piece.' }));
      for (const w of readers) ctx.vibrate(w.seat, 60);
      // alone, there is nobody to read: the manual scraps go up on the TV as well as on the phone
      if (n === 1) el.solo.innerHTML = stage.scraps.map(sc => `<p><b>SCRAP ${sc.n}</b>${sc.text.replace(/[<>&]/g, '')}</p>`).join('');
      cutterScreen(); dots();
    }
    function bang(why) {
      phase = 'boom'; pt = ctx.test ? 1.2 : 3.8; shake = 1; rig.visible = false; hud.classList.remove('calm'); el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go');
      ctx.sfx(ctx.hasSound('r-bang') ? 'r-bang' : 'thud', 1); if (ctx.hasSound('r-low')) ctx.sfx('r-low', 0.9); ctx.noise({ dur: 0.9, vol: 0.5, f: 500 });
      puffs.forEach(p => { p.visible = true; p.position.set(0, 1.0, -0.1); p.scale.setScalar(0.4); }); ballT = 0.55; ball.visible = true;
      for (const w of W) { w.take += w === cutter ? 2 : 1; w.ch.root.visible = true; w.ch.st.move = 'sit'; ctx.vibrate(w.seat, 400); ctx.screen(w.seat, { kind: 'wait', title: 'BANG', body: w === cutter ? `${why} That is 2 sips.` : `${cutter.seat.name} blew you up. Drink.` }); }
      cutter.ch.root.position.set(0, 0.3, -1.7); cutter.note = 'Blew everyone up';
      ctx.banner('BANG', why, pt);
    }
    function safe() {
      phase = 'safe'; pt = ctx.test ? 1.2 : 3.4; defused++; cutter.give += 1; cutter.win = true; cutter.time = used; cutter.note = `Defused it in ${Math.round(used)} s`;
      hud.classList.add('calm'); bulbM.emissive.setHex(0x2aff5a); ctx.sfx(ctx.hasSound('r-ok') ? 'r-ok' : 'ding', 0.9);
      for (const w of W) { w.ch.st.move = 'cheer'; ctx.screen(w.seat, { kind: 'wait', title: 'Defused', body: w === cutter ? 'Steady hands. You hand out a sip.' : `${cutter.seat.name} did it. Somehow.` }); }
      ctx.banner('DEFUSED', `${cutter.seat.name} with ${Math.ceil(left)} s to spare`, pt);
    }
    function cut(wi) {
      const w = wires[wi]; if (!w || w.cut || phase !== 'live') return; w.cut = true; snip = 0.3; sparkT = 0.2; spark.visible = true; spark.position.set(w.x, 0.24, 0.0); shake = Math.max(shake, 0.12); w.a.rotation.x = -0.9; w.b.rotation.x = 0.9; ctx.sfx(ctx.hasSound('r-snip') ? 'r-snip' : 'click', 0.9);
      if (wi !== stage.safe) { bang(`${cutter.seat.name} cut the wrong wire.`); return; }
      cuts++; live = live.filter(i => i !== wi); aim = -1;
      if (cuts >= plan.cuts) { dots(); safe(); return; }
      ctx.banner('NEW SCRAPS', 'the manual just changed', 1.3); if (ctx.hasSound('r-new')) ctx.sfx('r-new', 0.6); newStage();
    }
    G.onPick = (seat, id) => {
      if (phase !== 'live' || !cutter || seat !== cutter.seat || !/^w\d+$/.test(id)) return; const wi = +id.slice(1); if (!live.includes(wi)) return;
      if (aim !== wi) { aim = wi; ctx.tone({ type: 'square', f0: 700, f1: 700, dur: 0.05, vol: 0.06 }); cutterScreen(); } else cut(wi);
    };
    G.cut = cut; // for the tests
    function finish() {
      const fast = W.filter(w => w.time != null).sort((a, b) => a.time - b.time)[0]; if (fast && defused === BOMBS && n > 1) { fast.give += 2; fast.note += ' · fastest'; }
      G.results = W.map(w => ({ id: w.seat.uid, take: w.take, give: w.give, win: w.win, note: w.note || (w.take ? `Blown up ${w.take}×` : 'Read like a pro') }));
      G.headline = defused === BOMBS ? `All ${BOMBS} bombs defused. Unbelievable.` : defused ? `${defused} of ${BOMBS} bombs defused` : 'Every single bomb went off'; G.done = true;
    }

    G.update = dt => {
      T += dt;
      if (phase === 'brief') { if ((pt -= dt) <= 0) { phase = 'live'; newStage(); } }
      else if (phase === 'live') {
        left -= dt; used += dt; drawClock(Math.max(0, left)); hud.classList.toggle('late', left <= 10);
        if ((tick -= dt) <= 0) { tick = left <= 10 ? 0.25 : left <= 25 ? 0.5 : 1; ctx.tone({ type: 'square', f0: 1100, f1: 1100, dur: 0.04, vol: 0.05 }); }
        if (left <= 15 && (beatT -= dt) <= 0) { beatT = left <= 6 ? 0.45 : 0.7; ctx.tone({ type: 'sine', f0: 72, f1: 44, dur: 0.13, vol: 0.16 }); }
        if (left <= 0) bang('Out of time.');
      } else if ((pt -= dt) <= 0) { if (idx + 1 >= BOMBS) finish(); else nextBomb(); }
      // lights, camera, panic
      const beat = 0.5 + 0.5 * Math.sin(T * (phase === 'live' && left <= 10 ? 14 : 5.6)); alarm.intensity = phase === 'safe' ? 0 : 6 + beat * 26; bulbM.emissiveIntensity = phase === 'safe' ? 2.2 : 1 + beat * 1.4;
      // the camera creeps in on the bomb as the clock runs down, and leans toward the wire in the cutters
      const push = phase === 'live' ? Math.min(1, Math.max(0, 1 - left / plan.secs) * 1.15) : phase === 'safe' ? -0.25 : 0; camPush += (push - camPush) * Math.min(1, dt * 1.5); const pk = camPush;
      shake = Math.max(0, shake - dt * 1.4); camera.position.copy(CAM); camera.position.x += (Math.random() - 0.5) * shake * 0.25 + Math.sin(T * 0.6) * 0.015 + tool.position.x * 0.22 * Math.max(0, pk); camera.position.y += (Math.random() - 0.5) * shake * 0.25 - pk * 0.17; camera.position.z -= pk * 0.3;
      camera.lookAt(LOOK.x + tool.position.x * 0.3 * Math.max(0, pk), LOOK.y, LOOK.z);
      if (ballT > 0) { ballT -= dt; const k = 1 - Math.max(0, ballT) / 0.55; ball.scale.setScalar(0.3 + k * 3.4); ballM.opacity = (1 - k) * 0.95; ballM.color.setHex(k < 0.3 ? 0xfff0c0 : 0xff8a30); if (ballT <= 0) ball.visible = false; }
      if (sparkT > 0) { sparkT -= dt; const k = 1 - Math.max(0, sparkT) / 0.2; spark.scale.setScalar(0.08 + k * 0.5); sparkM.opacity = 1 - k; if (sparkT <= 0) spark.visible = false; }
      for (const w of W) { if (w.ch.root.visible) w.ch.update(T, dt); }
      // the cutters hover over the aimed wire, and bite when they cut
      const tx = aim >= 0 && wires[aim] ? wires[aim].x : 0; tool.position.x += (tx - tool.position.x) * Math.min(1, dt * 12); tool.position.y = 0.34 + Math.sin(T * 5) * 0.012 + (aim < 0 ? 0.12 : 0); const quake = phase === 'live' && left <= 20 ? (20 - left) / 20 : 0; tool.rotation.z = (Math.random() - 0.5) * quake * 0.09; tool.position.y += (Math.random() - 0.5) * quake * 0.012; tool.visible = phase === 'live' || phase === 'safe';
      snip = Math.max(0, snip - dt); const open = snip > 0 ? 0.02 : 0.2 + Math.sin(T * 7) * 0.05; jawA.rotation.y = open; jawB.rotation.y = -open;
      if (phase === 'boom') puffs.forEach((p, i) => { const k = 1 - Math.max(0, pt) / 3.8; p.position.set(Math.cos(p.userData.a) * k * 1.3, 1.0 + k * (1.1 + i * 0.12), -0.1 + Math.sin(p.userData.a) * k * 0.7); p.scale.setScalar(0.5 + k * 2.2); });
    };
    G.dispose = () => { for (const w of W) w.ch.dispose(); for (const w of wires) w.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material !== battM && o.material.dispose(); } }); lidM.map && lidM.map.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    nextBomb();
    return G;
  },
};
