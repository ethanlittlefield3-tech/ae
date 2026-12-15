// ---------- DYNAMITE FISHING: a sunny lake postcard, cut away so you can see the fish. Hold, let go, kaboom. ----------
// One button. Hold it and the fuse burns; let go and you throw. The longer you hold, the further it goes, and the
// further out, the bigger the fish. Hold it too long and it goes off in your hand: you lose your biggest fish.
// Five casts, everyone at once. Heaviest total wins.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI, SHORE = -7.2, FUSE = 3, FLY = 0.7, SINK = 2.4, DEEP = 5.6, BLAST = 2.1;
// what lives how far out (distance from the shore)
const FISH = [
  { name: 'MINNOW', from: 0, to: 6, lb: [0.2, 1], col: 0xb9c7cf, len: 0.45 },
  { name: 'PERCH', from: 1, to: 8, lb: [1, 3], col: 0xd8b24a, len: 0.6, stripe: 0x3a5a2a },
  { name: 'BASS', from: 5, to: 13, lb: [3, 8], col: 0x5d8a3a, len: 0.85 },
  { name: 'CATFISH', from: 8, to: 16, lb: [6, 15], col: 0x6b5a48, len: 1.05, whisk: true },
  { name: 'PIKE', from: 11, to: 21, lb: [10, 22], col: 0x7a9a5a, len: 1.25, stripe: 0xe8e0a0 },
  { name: 'GIANT CARP', from: 14, to: 22, lb: [18, 34], col: 0xd9832b, len: 1.4 },
  { name: 'GRANDPA\'S BOOT', from: 6, to: 22, lb: [0, 0], col: 0x3a2a1c, len: 0.6, boot: true, rare: 0.25 },
  { name: 'THE LAKE MONSTER', from: 17, to: 23, lb: [70, 90], col: 0x2f6b5a, len: 2.6, rare: 0.12 },
];

export default {
  id: 'fishing', title: 'DYNAMITE FISHING', color: '#3FC6FF', phoneBg: '#06141C', music: 'fishing', musicVol: 0.45,
  tagline: 'Hold. Let go. Collect the fish.',
  tags: ['Side view', 'Everyone at once', '5 casts'],
  story: 'Uncle Dale says this is how fishing was done in his day, and Uncle Dale is not allowed at the lake anymore. Light it, throw it, and scoop up whatever floats. Big ones live far out. Hold it too long and you will be finding fish in your hair for a week.',
  how: ['HOLD the button to light the fuse. LET GO to throw.', 'The longer you hold, the further it flies. Further out means bigger fish.', 'Hold it past the end of the fuse and it blows up in your hand: you lose your biggest fish.', 'Five casts. Heaviest total wins.'],
  phone: 'One button: HOLD to light the fuse, LET GO to throw.',
  drinks: 'Heaviest catch hands out 2. Lightest drinks 2. Blowing yourself up is a sip.',
  wins: 'Heaviest catch wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, CASTS = Math.max(1, ctx.opt('casts', 5)), WIN = ctx.test ? 5 : 8, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff); scene.fog = new THREE.Fog(0x8fd3ff, 40, 90);
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.3, 120);
    const fitCam = () => { const a = camera.aspect, w = 35, dist = Math.max(19, w / 2 / Math.tan(camera.fov * PI / 360) / a); camera.position.set(2.4, 2.6, dist); camera.lookAt(2.4, -1.5, 0); };
    scene.add(new THREE.HemisphereLight(0xe6f6ff, 0x5a6a3a, 1.4));
    const sun = new THREE.DirectionalLight(0xfff2d0, 2.2); sun.position.set(-8, 16, 10); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 20, top: 8, bottom: -8, near: 1, far: 50 }); scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!ctx.test) for (const [nm, f] of [['df-boom', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['df-splash', 'kenney-impact/impactSoft_heavy_002.ogg'], ['df-self', 'kenney-scifi/explosionCrunch_000.ogg'], ['df-win', 'kenney-jingles/jingles_HIT07.ogg']]) ctx.sound(nm, f);

    // ----- the postcard: hills, pines, the shore, a dock, the lake cut open at the front -----
    {
      const g = new THREE.Group();
      g.add(P(new THREE.SphereGeometry(16, 20, 10), 0x6fae4a, [-10, -9, -34], { s: [1.6, 0.9, 1] }), P(new THREE.SphereGeometry(14, 20, 10), 0x5c9a42, [16, -8, -38], { s: [1.8, 0.95, 1] }), P(new THREE.SphereGeometry(5, 14, 10), 0xfff6c8, [22, 18, -60]));
      for (let i = 0; i < 26; i++) { const x = -20 + i * 1.9 + rnd(), z = -9 - rnd() * 5, s = 0.9 + rnd() * 0.9; g.add(P(new THREE.ConeGeometry(0.8 * s, 2.6 * s, 7), rnd() < 0.5 ? 0x2f6b3a : 0x3a7d45, [x, 1.3 * s, z]), P(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 6), 0x5a3e28, [x, 0.05, z])); }
      // the far bank and the near shore (grass on top, dirt on the cut face)
      g.add(P(new THREE.BoxGeometry(60, 0.6, 6), 0x7fbf55, [3, -0.3, -9]));
      g.add(P(new THREE.BoxGeometry(9, 0.6, 12), 0x86c45a, [-11.7, -0.3, 0]), P(new THREE.BoxGeometry(9, DEEP + 1, 12), 0x8a6a48, [-11.7, -(DEEP + 1) / 2 - 0.6, 0]));
      // the lake bed slopes down from the shore
      g.add(P(new THREE.BoxGeometry(34, 0.4, 12), 0xd8c08a, [10.2, -DEEP - 0.2, 0]), P(new THREE.BoxGeometry(5, 0.4, 12), 0xd8c08a, [-5.4, -DEEP * 0.45, 0], { r: [0, 0, -0.85] }));
      for (let i = 0; i < 18; i++) { const x = -3 + rnd() * 26; g.add(P(new THREE.ConeGeometry(0.12, 1 + rnd() * 1.8, 5), 0x3a8a4a, [x, -DEEP + 0.6, -2 + rnd() * 5])); }
      for (let i = 0; i < 8; i++) g.add(P(new THREE.DodecahedronGeometry(0.3 + rnd() * 0.4), 0x8a8a80, [-2 + rnd() * 24, -DEEP + 0.1, -3 + rnd() * 6]));
      // the dock the crew stands on
      for (let i = 0; i < 9; i++) g.add(P(new THREE.BoxGeometry(8.4, 0.12, 0.62), i % 2 ? 0xa0784a : 0x8f6a40, [-10.9, 0.06, -3.6 + i * 0.86]));
      for (const z of [-3.8, 3.6]) g.add(P(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 8), 0x6b4a2f, [-6.9, -0.3, z]));
      bake(g, [], { shadows: false }); scene.add(g); g.children.forEach(m => { m.receiveShadow = true; });
    }
    const waterTop = new THREE.Mesh(keep(new THREE.BoxGeometry(34, DEEP, 12)), keep(new THREE.MeshStandardMaterial({ color: 0x2a9ad8, transparent: true, opacity: 0.42, roughness: 0.15, depthWrite: false })));
    waterTop.position.set(10.2, -DEEP / 2, 0); waterTop.renderOrder = 2; scene.add(waterTop);
    const shine = new THREE.Mesh(keep(new THREE.PlaneGeometry(34, 12)), keep(new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.35, depthWrite: false })));
    shine.rotation.x = -PI / 2; shine.position.set(10.2, 0.01, 0); shine.renderOrder = 3; scene.add(shine);

    // ----- fish: a pool of meshes, re-dealt before every cast -----
    const fishG = def => { const g = new THREE.Group(), L2 = def.len;
      if (def.boot) g.add(P(new THREE.BoxGeometry(0.3, 0.5, 0.3), def.col, [0, 0.1, 0]), P(new THREE.BoxGeometry(0.55, 0.22, 0.3), def.col, [0.15, -0.15, 0]));
      else { g.add(P(new THREE.SphereGeometry(L2 / 2, 12, 8), def.col, [0, 0, 0], { s: [1, 0.45, 0.32] }), P(new THREE.ConeGeometry(L2 * 0.22, L2 * 0.3, 4), def.col, [-L2 * 0.55, 0, 0], { r: [0, 0, PI / 2] }), P(new THREE.SphereGeometry(L2 * 0.06, 6, 5), 0xffffff, [L2 * 0.32, L2 * 0.06, L2 * 0.12]), P(new THREE.SphereGeometry(L2 * 0.035, 6, 5), 0x111111, [L2 * 0.34, L2 * 0.06, L2 * 0.15]), P(new THREE.ConeGeometry(L2 * 0.1, L2 * 0.22, 4), def.col, [0, L2 * 0.22, 0]));
        if (def.stripe) for (let i = 0; i < 3; i++) g.add(P(new THREE.BoxGeometry(L2 * 0.06, L2 * 0.36, L2 * 0.34), def.stripe, [-L2 * 0.2 + i * L2 * 0.17, 0, 0]));
        if (def.whisk) for (const s of [-1, 1]) g.add(P(new THREE.BoxGeometry(L2 * 0.35, 0.02, 0.02), 0x222222, [L2 * 0.6, -L2 * 0.05, s * L2 * 0.08], { r: [0, s * 0.4, -0.3] })); }
      bake(g, [], { shadows: false }); return g; };
    // one instanced mesh per kind of fish (one draw each); every fish is a plain Object3D that the update copies in
    const pool = FISH.map(def => {
      const g = fishG(def), m0 = g.children.find(o => o.isMesh), k = def.rare ? 1 : def.len > 1.2 ? 3 : 4;
      const im = new THREE.InstancedMesh(m0.geometry, m0.material, k); im.frustumCulled = false; im.userData.baked = true; scene.add(im); own.push(im);
      return { def, im, meshes: Array.from({ length: k }, () => { const o = new THREE.Object3D(); o.visible = false; return o; }) };
    });
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    function syncFish() { for (const p of pool) { p.meshes.forEach((o, i) => { if (o.visible) { o.updateMatrix(); p.im.setMatrixAt(i, o.matrix); } else p.im.setMatrixAt(i, ZERO); }); p.im.instanceMatrix.needsUpdate = true; } }
    const fish = []; // { def, mesh, x, y, z, dir, sp, lb, dead, by, up }
    function dealFish() {
      for (const f of fish) f.mesh.visible = false; fish.length = 0;
      for (const p of pool) for (const mesh of p.meshes) {
        if (p.def.rare && rnd() > p.def.rare) continue;
        const x = SHORE + p.def.from + rnd() * (p.def.to - p.def.from), y = -0.9 - rnd() * (DEEP - 1.6), lb = p.def.lb[0] + rnd() * (p.def.lb[1] - p.def.lb[0]);
        const f = { def: p.def, mesh, x, y, z: -2.6 + rnd() * 5, dir: rnd() < 0.5 ? 1 : -1, sp: 0.4 + rnd() * 0.7, lb: Math.round(lb * 10) / 10, dead: false, by: null, up: 0 };
        mesh.visible = true; mesh.rotation.set(0, 0, 0); mesh.scale.setScalar(0.8 + (lb - p.def.lb[0]) / Math.max(1, p.def.lb[1] - p.def.lb[0]) * 0.5); fish.push(f);
      }
    }

    // ----- the crew on the dock -----
    const stickM = keep(new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.6 })), sparkM = keep(new THREE.MeshBasicMaterial({ color: 0xffe27a }));
    const makeStick = () => { const g = new THREE.Group(), body = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8)), stickM), wick = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4)), keep(new THREE.MeshBasicMaterial({ color: 0x222222 }))), sp = new THREE.Mesh(keep(new THREE.SphereGeometry(0.07, 6, 5)), sparkM); wick.position.y = 0.28; sp.position.y = 0.36; g.add(body, wick, sp); g.spark = sp; return g; };
    const barM = keep(new THREE.MeshBasicMaterial({ color: 0x9dff5a })), barBg = keep(new THREE.MeshBasicMaterial({ color: 0x0e1512 }));
    const C = players.map((seat, i) => {
      const span = Math.min(6, (n - 1) * 1.05), ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }), x = -11.2 - span / 2 + (n > 1 ? i * span / (n - 1) : 0), z = 0.4; ch.root.position.set(x, 0.12, z); ch.root.rotation.y = PI / 2 - 0.35; ch.root.scale.setScalar(1.25); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.05 }); tag.position.y = ch.height + 0.55 + (i % 3) * 0.42; ch.root.add(tag); // tags sit on three heights so neighbours never overlap
      const hold = makeStick(); hold.visible = false; ch.hold(hold);
      const bar = new THREE.Group(), bg = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 0.14)), barBg), fg = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 0.1)), barM.clone()); own.push(fg.material); fg.position.z = 0.01; bar.add(bg, fg); bar.position.set(0, ch.height + 0.45, 0); bar.visible = false; ch.root.add(bar); bar.fg = fg;
      const thrown = makeStick(); thrown.visible = false; scene.add(thrown);
      return { seat, ch, x, z, hold, bar, thrown, held: 0, lit: false, done: false, fly: null, catch: [], selfs: 0, wasDown: false, botHold: 0, buzz: 0 };
    });

    // ----- aim markers: a spinning arrow over where your stick lands if you let go now (one draw for everybody) -----
    const aim = new THREE.InstancedMesh(keep(new THREE.ConeGeometry(0.32, 0.75, 4).rotateX(PI)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), C.length);
    aim.frustumCulled = false; aim.renderOrder = 5; C.forEach((c, i) => aim.setColorAt(i, new THREE.Color(ctx.color(c.seat)))); scene.add(aim);
    const aimO = new THREE.Object3D(), reach = held => Math.min(SHORE + 2.2 + Math.min(held, FUSE) / FUSE * 21, 23.5);
    let crackle = 0;
    const gain = (c, text, big) => { const d = document.createElement('div'); d.className = 'gain' + (big ? ' big' : ''); d.textContent = text; d.style.setProperty('--pc', ctx.color(c.seat)); v3.set(c.ch.root.position.x, c.ch.height * 1.25 + 0.4, c.z).project(camera); d.style.left = ((v3.x * 0.5 + 0.5) * 100).toFixed(1) + '%'; d.style.top = ((0.5 - v3.y * 0.5) * 100).toFixed(1) + '%'; hud.appendChild(d); setTimeout(() => d.remove(), 1600); };
    const v3 = new THREE.Vector3();

    // ----- the weigh-in board -----
    hud.innerHTML = `<div class="card"><small>GREETINGS FROM</small><b>LAKE KABOOM</b></div><div class="cast"></div><div class="board">${C.map(c => `<div style="--pc:${ctx.color(c.seat)}"><span>${c.seat.name}</span><b>0.0</b><i>LB</i></div>`).join('')}</div><div class="pop"></div>`;
    const el = { cast: hud.querySelector('.cast'), board: [...hud.querySelectorAll('.board > div')], pop: hud.querySelector('.pop') };
    const total = c => Math.round(c.catch.reduce((a, f) => a + f.lb, 0) * 10) / 10;
    const board = () => { const order = [...C].sort((a, b) => total(b) - total(a)); el.board.forEach((e, i) => { e.querySelector('b').textContent = total(C[i]).toFixed(1); e.style.order = order.indexOf(C[i]); }); };
    let popT = 0; const pop = (t, sub = '') => { el.pop.innerHTML = `${t}${sub ? `<small>${sub}</small>` : ''}`; el.pop.classList.remove('on'); void el.pop.offsetWidth; el.pop.classList.add('on'); popT = 2.2; };

    const booms = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 14, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }))); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: 9 }; });
    const splash = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.2, 0.9, 1, 10, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }))); m.visible = false; scene.add(m); return { m, t: 9 }; });
    const fx = (list, x, y, z) => { const b = list.find(b => b.t > 1) || list[0]; b.t = 0; b.m.position.set(x, y, z); b.m.visible = true; };

    let T = 0, phase = 'intro', pt = 0, cast = 0, shake = 0;
    const G = { scene, camera, done: false, results: [], headline: '', C, fish, get phase() { return phase; }, get cast() { return cast; } };
    const pad = c => ctx.screen(c.seat, { kind: 'one', label: { label: 'HOLD', sub: 'let go to throw' } });

    function startCast() {
      cast++; phase = 'intro'; pt = ctx.test ? 0.8 : 2.2; dealFish(); syncFish();
      for (const c of C) { Object.assign(c, { held: 0, lit: false, done: false, fly: null, wasDown: !c.seat.bot, botHold: 0.6 + Math.random() * 2.25, botAt: 0.3 + Math.random() * 1.8 }); c.hold.visible = false; c.bar.visible = false; c.thrown.visible = false; c.ch.st.move = 'stand'; pad(c); ctx.status(c.seat, { msg: `CAST ${cast} OF ${CASTS}` }); }
      el.cast.textContent = `CAST ${cast} / ${CASTS}`; board();
      ctx.banner(`CAST ${cast}`, cast === 1 ? 'hold to light · let go to throw' : cast === CASTS ? 'last one. go big.' : '', ctx.test ? 0.7 : 1.8);
    }
    function selfBoom(c) {
      c.done = true; c.lit = false; c.hold.visible = false; c.bar.visible = false; c.selfs++; shake = 0.5;
      fx(booms, c.ch.root.position.x, 1.2, c.z); ctx.sfx(ctx.hasSound('df-self') ? 'df-self' : 'buzz', 1); ctx.vibrate(c.seat, 500); c.ch.st.move = 'sit';
      if (c.catch.length) { const big = c.catch.reduce((m, f) => f.lb > m.lb ? f : m, c.catch[0]); c.catch.splice(c.catch.indexOf(big), 1); pop(`${c.seat.name} HELD IT TOO LONG`, `there goes the ${big.def.name.toLowerCase()} (${big.lb} lb)`); }
      else pop(`${c.seat.name} HELD IT TOO LONG`, 'nothing to lose but eyebrows');
      ctx.screen(c.seat, { kind: 'wait', title: 'KABOOM', body: 'In your hand. Sip.' }); board();
    }
    function throwIt(c) {
      c.done = true; c.lit = false; c.hold.visible = false; c.bar.visible = false; c.ch.st.move = 'swing'; c.ch.st.swingT = 0.5;
      const d = 2.2 + Math.min(c.held, FUSE) / FUSE * 21, x0 = c.ch.root.position.x + 0.3;
      c.fly = { t: 0, x0, y0: 1.5, x1: Math.min(SHORE + d, 23.5), z: c.z * 0.6, left: Math.max(0.25, FUSE - c.held - FLY), state: 'air', y: 1.5, x: x0 };
      c.thrown.visible = true; ctx.tone({ type: 'sine', f0: 500, f1: 260, dur: 0.25, vol: 0.06 });
      ctx.screen(c.seat, { kind: 'wait', title: 'Thrown', body: `About ${Math.round(c.fly.x1 - SHORE)} feet out. Fingers crossed.` });
    }
    function blast(c) {
      const f0 = c.fly; c.thrown.visible = false; fx(booms, f0.x, f0.y, f0.z); fx(splash, f0.x, 0.2, f0.z); shake = Math.max(shake, 0.25);
      ctx.sfx(ctx.hasSound('df-boom') ? 'df-boom' : 'thud', 0.9, 0.9 + Math.random() * 0.2);
      const got = fish.filter(f => !f.dead && Math.hypot(f.x - f0.x, (f.y - f0.y) * 1.2) < BLAST);
      for (const f of got) { f.dead = true; f.by = c; f.up = 0; c.catch.push(f); }
      if (got.length) { const best = got.reduce((m, f) => f.lb > m.lb ? f : m); const sum = Math.round(got.reduce((a, f) => a + f.lb, 0) * 10) / 10; setTimeout(() => { if (!dead) gain(c, `+${sum} LB`, sum >= 15); }, 1500); if (best.def.rare || best.lb >= 15) pop(`${c.seat.name}: ${best.def.name}!`, best.def.boot ? '0 lb. it is a boot.' : `${best.lb} lb`); ctx.status(c.seat, { msg: `+${sum} LB` }); }
      else { ctx.status(c.seat, { msg: 'NOTHING. JUST WET.' }); gain(c, 'JUST WET', false); }
      c.fly = null; board();
    }
    function finish() {
      const tots = C.map(total), best = Math.max(...tots), worst = Math.min(...tots), top = C.filter((c, i) => tots[i] === best && best > 0), low = n > 1 ? C.filter((c, i) => tots[i] === worst && !top.includes(c)) : [];
      G.results = C.map((c, i) => ({ id: c.seat.uid, take: c.selfs + (low.includes(c) ? (low.length > 1 ? 1 : 2) : 0), give: top.includes(c) ? 2 : 0, win: top.includes(c), note: `${tots[i].toFixed(1)} lb${c.selfs ? ` · blew up ${c.selfs}×` : ''}` }));
      const king = C.map(c => c.catch).flat().reduce((m, f) => !m || f.lb > m.lb ? f : m, null);
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} brought home ${best.toFixed(1)} lb` + (king && king.def.rare && !king.def.boot ? ' (and a lake monster)' : '') : 'Nobody caught a thing';
      G.done = true;
    }

    G.update = dt => {
      T += dt; pt -= dt; if ((popT -= dt) <= 0) el.pop.classList.remove('on');
      shine.material.opacity = 0.3 + Math.sin(T * 1.3) * 0.05;
      if (phase === 'intro') { for (const c of C) if (c.wasDown && !c.seat.bot && !ctx.ctl(c.seat).down(0)) c.wasDown = false; // let go during the intro: a press from now on counts
        if (pt <= 0) { phase = 'cast'; pt = ctx.test ? 6 : WIN; ctx.sfx('ding', 0.5); } }
      else if (phase === 'cast') {
        el.cast.textContent = `CAST ${cast} / ${CASTS} · ${Math.max(0, Math.ceil(pt))}`;
        for (const c of C) {
          if (c.done) continue;
          const k = ctx.ctl(c.seat), down = c.seat.bot ? (c.lit ? c.held < c.botHold : (ctx.test ? 6 : WIN) - pt > c.botAt) : k.down(0);
          if (c.wasDown && !down) c.wasDown = false; // a button held from the screen before does not count
          if (c.wasDown) continue;
          if (down && !c.lit) { c.lit = true; c.held = 0; c.hold.visible = true; c.bar.visible = true; c.ch.st.move = 'stand'; ctx.tone({ type: 'square', f0: 1400, f1: 1800, dur: 0.05, vol: 0.04 }); }
          if (c.lit) {
            c.held += dt; const k2 = c.held / FUSE; c.bar.fg.scale.x = Math.max(0.001, 1 - k2); c.bar.fg.position.x = -(k2) / 2; c.bar.fg.material.color.setHSL(0.3 * (1 - k2), 1, 0.55);
            c.bar.quaternion.copy(camera.quaternion); c.bar.quaternion.premultiply(c.ch.root.quaternion.clone().invert());
            c.hold.spark.scale.setScalar(0.7 + Math.random() * 0.8); if ((c.buzz -= dt) <= 0) { c.buzz = k2 > 0.7 ? 0.15 : 0.45; ctx.vibrate(c.seat, 25); }
            if (c.held >= FUSE) selfBoom(c); else if (!down) throwIt(c);
          }
        }
        if (pt <= 0 || C.every(c => c.done)) { for (const c of C) if (c.lit) throwIt(c); else if (!c.done) { c.done = true; ctx.screen(c.seat, { kind: 'wait', title: 'Too slow', body: 'You did not throw. No fish for you.' }); } phase = 'boom'; pt = ctx.test ? 3.5 : 5; }
      } else if (phase === 'boom') { if (pt <= 0 && C.every(c => !c.fly)) { if (cast >= CASTS) { phase = 'end'; finish(); } else startCast(); } }
      // sticks in the air, then sinking, then BOOM
      for (const c of C) {
        const f = c.fly; if (!f) continue;
        f.t += dt;
        if (f.state === 'air') { const k = Math.min(1, f.t / FLY); f.x = f.x0 + (f.x1 - f.x0) * k; f.y = f.y0 + Math.sin(k * PI) * 3.4 - k * f.y0; c.thrown.rotation.z = -T * 12; if (k >= 1) { f.state = 'sink'; f.t = 0; fx(splash, f.x, 0.2, f.z); ctx.sfx(ctx.hasSound('df-splash') ? 'df-splash' : 'thud', 0.4); } }
        else { f.y = Math.max(-DEEP + 0.3, -f.t * SINK); c.thrown.rotation.z += dt * 2; if (f.t >= f.left) blast(c); }
        if (c.fly) { c.thrown.position.set(f.x, f.y, f.z); c.thrown.spark.scale.setScalar(0.6 + Math.random()); }
      }
      // fish swim; dead ones float up and fly to whoever got them
      for (const f of fish) {
        if (!f.dead) { f.x += f.dir * f.sp * dt; const lo = SHORE + f.def.from + 0.5, hi = Math.min(SHORE + f.def.to, 26); if (f.x < lo || f.x > hi) { f.dir *= -1; f.x = Math.max(lo, Math.min(hi, f.x)); } f.mesh.position.set(f.x, f.y + Math.sin(T * 2 + f.x) * 0.08, f.z); f.mesh.rotation.y = f.dir > 0 ? 0 : PI; f.mesh.rotation.z = Math.sin(T * 6 + f.x) * 0.06; }
        else { f.up += dt; if (f.y < -0.05) { f.y = Math.min(-0.05, f.y + dt * 3); f.mesh.rotation.x = Math.min(PI, f.mesh.rotation.x + dt * 6); } else if (f.up > 1.6) { const c = f.by; const tx = c.ch.root.position.x, k = Math.min(1, (f.up - 1.6) * 1.4); f.mesh.position.set(f.x + (tx - f.x) * k, f.y + Math.sin(k * PI) * 3, f.z + (c.z - f.z) * k); if (k >= 1) f.mesh.visible = false; continue; } f.mesh.position.set(f.x, f.y, f.z); }
      }
      for (const b of booms) if (b.t < 1) { b.t += dt * 1.6; b.m.scale.setScalar(0.4 + b.t * BLAST * 1.1); b.m.material.opacity = Math.max(0, 0.7 * (1 - b.t)); if (b.t >= 1) b.m.visible = false; }
      for (const s of splash) if (s.t < 1) { s.t += dt * 1.4; s.m.scale.set(1 + s.t, 0.4 + Math.sin(s.t * PI) * 2.6, 1 + s.t); s.m.position.y = 0.2 + s.m.scale.y / 2 - 0.4; s.m.material.opacity = Math.max(0, 0.85 * (1 - s.t)); if (s.t >= 1) s.m.visible = false; }
      syncFish();
      let anyLit = false;
      C.forEach((c, i) => { if (c.lit && phase === 'cast') { anyLit = true; const k = c.held / FUSE, pulse = 1 + Math.sin(T * (8 + k * 16)) * 0.08; aimO.position.set(reach(c.held), 0.75 + Math.abs(Math.sin(T * 5 + i)) * 0.3 + (i % 3) * 0.45, c.z * 0.6); aimO.rotation.set(0, T * 3 + i, 0); aimO.scale.setScalar((0.75 + k * 0.6) * pulse); } else aimO.scale.setScalar(0); aimO.updateMatrix(); aim.setMatrixAt(i, aimO.matrix); });
      aim.instanceMatrix.needsUpdate = true; aim.visible = anyLit;
      if (anyLit && (crackle -= dt) <= 0) { crackle = 0.09 + Math.random() * 0.08; ctx.noise({ dur: 0.03, vol: 0.05, f: 3200 + Math.random() * 1800 }); }
      for (const c of C) c.ch.update(T, dt);
      shake = Math.max(0, shake - dt * 1.4); fitCam(); camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
    };
    G.dispose = () => { dead = true; for (const c of C) { c.ch.hold(null); c.ch.dispose(); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); fitCam(); };
    fitCam(); startCast();
    return G;
  },
};
