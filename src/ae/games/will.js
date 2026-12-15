// ---------- THE WILL: a silent-film brawl in a funeral home. One will. Hold it the longest. ----------
// A wide, fixed stage shot. Walk into the will to take it. Walk into a prop to arm yourself. The button swings the prop
// (a knockout: you sit for a couple of seconds and the will flies), shoves when your hands are empty, and dodges when
// you hold the will. No physics engine: everyone is a circle on a floor.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';

const HX = 7.5, HZ = 4.3, RAD = 0.42, PI = Math.PI;
const BLOCKS = [{ x: 0, z: -3.35, hx: 1.45, hz: 0.8 }, { x: -4.3, z: -0.9, hx: 1.2, hz: 0.4 }, { x: 4.3, z: -0.9, hx: 1.2, hz: 0.4 }, { x: -4.3, z: 1.75, hx: 1.2, hz: 0.4 }, { x: 4.3, z: 1.75, hx: 1.2, hz: 0.4 }];
const SPOTS = [[-6.6, -3.3], [6.6, -3.3], [-6.6, 3.4], [6.6, 3.4], [-2.3, 0.4], [2.3, 0.4], [0, 3.5], [-4.3, 0.45], [4.3, 0.45], [-2.6, -2.6], [2.6, -2.6]];
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), sph: (r) => new THREE.SphereGeometry(r, 10, 8), tor: (r, t) => new THREE.TorusGeometry(r, t, 6, 16) };
// the weapons: each stands upright, handle at the bottom
const PROPS = [
  { name: 'URN', sound: 'w-glass', make: () => Gp(P(G_.cyl(0.07, 0.1, 0.25), 0x7c8aa5, [0, 0.12, 0]), P(G_.sph(0.2), 0x8fa0c0, [0, 0.42, 0], { s: [1, 1.15, 1] }), P(G_.cyl(0.11, 0.08, 0.1), 0x7c8aa5, [0, 0.66, 0]), P(G_.sph(0.06), 0xd8b24a, [0, 0.75, 0])) },
  { name: 'CANDLESTICK', sound: 'w-metal', make: () => Gp(P(G_.cyl(0.035, 0.035, 0.8, 8), 0xd8b24a, [0, 0.4, 0]), P(G_.cyl(0.14, 0.17, 0.06), 0xd8b24a, [0, 0.03, 0]), P(G_.cyl(0.11, 0.05, 0.08), 0xd8b24a, [0, 0.82, 0]), P(G_.cyl(0.04, 0.04, 0.22, 8), 0xf7f2e2, [0, 0.96, 0]), P(G_.sph(0.035), 0xffa126, [0, 1.1, 0])) },
  { name: 'FOLDING CHAIR', sound: 'w-metal', make: () => Gp(P(G_.box(0.5, 0.05, 0.46), 0xb9bec7, [0, 0.52, 0]), P(G_.box(0.5, 0.42, 0.05), 0xb9bec7, [0, 0.95, -0.2]), ...[[-0.22, 0.2], [0.22, 0.2], [-0.22, -0.2], [0.22, -0.2]].map(([x, z]) => P(G_.cyl(0.02, 0.02, 0.52, 6), 0x6b7280, [x, 0.26, z])), P(G_.cyl(0.02, 0.02, 0.6, 6), 0x6b7280, [-0.22, 0.8, -0.2]), P(G_.cyl(0.02, 0.02, 0.6, 6), 0x6b7280, [0.22, 0.8, -0.2])) },
  { name: 'CANE', sound: 'w-wood', make: () => Gp(P(G_.cyl(0.028, 0.024, 1.05, 8), 0x6b4a2f, [0, 0.52, 0]), P(new THREE.TorusGeometry(0.09, 0.028, 6, 10, PI), 0x6b4a2f, [0.09, 1.04, 0]), P(G_.cyl(0.032, 0.032, 0.05, 8), 0x222222, [0, 0.02, 0])) },
  { name: 'WREATH', sound: 'w-soft', make: () => { const g = Gp(P(G_.tor(0.34, 0.09), 0x2f7d3f, [0, 0.55, 0]), P(G_.cyl(0.02, 0.02, 0.5, 6), 0x6b4a2f, [0, 0.1, 0]), P(G_.box(0.5, 0.09, 0.02), 0xf3efe2, [0, 0.36, 0.09], { r: [0, 0, -0.25] })); for (let i = 0; i < 6; i++) g.add(P(G_.sph(0.06), i % 2 ? 0xff6fb5 : 0xffffff, [Math.cos(i * 1.05) * 0.34, 0.55 + Math.sin(i * 1.05) * 0.34, 0.08])); return g; } },
  { name: 'GRAMPA\'S PORTRAIT', sound: 'w-wood', make: () => Gp(P(G_.box(0.62, 0.78, 0.05), 0x8a6a2f, [0, 0.55, 0]), P(G_.box(0.5, 0.66, 0.06), 0xd9cfb6, [0, 0.55, 0]), P(G_.sph(0.14), 0xcfa888, [0, 0.62, 0.02], { s: [1, 1.1, 0.3] }), P(G_.box(0.2, 0.05, 0.03), 0xf4f4f4, [0, 0.5, 0.05]), P(G_.box(0.3, 0.16, 0.04), 0x2b2b33, [0, 0.33, 0.02])) },
];
const TITLES = { take: n => [`${n} has the will!`, 'Get them'], ko: (a, b) => [`${a} flattens ${b}`, ''], shove: (a, b) => [`${a} shoves ${b}`, 'butterfingers'], smash: (n, p) => [`${n} broke the ${p}`, 'that was an antique'] };

export default {
  id: 'will', title: 'THE WILL', color: '#E9E4D4', phoneBg: '#15140F', music: 'will', musicVol: 0.4,
  tagline: 'Grampa is dead. There is one will. Take it.',
  tags: ['Stage brawl', 'Everyone for themselves', '3 minutes'],
  story: 'Grampa finally kicked it, and the lawyer is still parking. Whoever is holding the will when he walks in gets everything. Grab it, run with it, and hit your loved ones with the furniture.',
  how: ['Walk into the WILL to take it. Every second you hold it counts.', 'Walk into a prop to pick it up, then WHACK the holder: they sit down and the will flies.', 'Empty hands? Your button SHOVES. Holding the will? It DODGES.', 'Props break after three hits. In the last 30 seconds the will counts double.'],
  phone: 'Stick: move.\nButton: WHACK. It swings your prop, shoves with empty hands, and dodges when you hold the will.',
  drinks: 'Longest hold hands out 2. Shortest hold drinks 2 (a tie for shortest: 1 each).',
  wins: 'Longest hold wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, SECS = Math.max(8, ctx.opt('round', 180)), rich = !ctx.test, L = ctx.quality.L();
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x16130f);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 80); camera.position.set(0, 12.4, 10.6); camera.lookAt(0, 0, -0.35);
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3026, 1.25));
    const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-5, 12, 7); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8, near: 1, far: 32 }); sun.shadow.bias = -0.0005; scene.add(sun);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    ctx.canvas.style.filter = 'grayscale(.9) contrast(1.18) brightness(1.06)';

    // ----- the parlour -----
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#7a5a3c' : '#6d4f34'; x.fillRect(0, i * 32, 256, 32); x.fillStyle = '#4a3523'; x.fillRect(0, i * 32, 256, 2); x.fillRect((i * 90) % 256, i * 32, 2, 32); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(5, 3); tx.colorSpace = THREE.SRGBColorSpace;
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(HX * 2 + 1, HZ * 2 + 1)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85 }))); floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
      const room = new THREE.Group();
      room.add(P(G_.box(HX * 2 + 1.4, 4.2, 0.3), 0x6f7f72, [0, 2.1, -HZ - 0.6]), P(G_.box(0.3, 4.2, HZ * 2 + 1.2), 0x65746a, [-HX - 0.6, 2.1, 0]), P(G_.box(0.3, 4.2, HZ * 2 + 1.2), 0x65746a, [HX + 0.6, 2.1, 0]));
      room.add(P(G_.box(HX * 2 + 1.4, 0.5, 0.36), 0x3d2c1e, [0, 0.25, -HZ - 0.58]), P(G_.box(3.2, 0.02, HZ * 2 - 1.6), 0x8a1f24, [0, 0.012, 0.9]), P(G_.box(3.5, 0.015, HZ * 2 - 1.3), 0xc9a24a, [0, 0.006, 0.9]));
      for (const x of [-5.4, -2.7, 2.7, 5.4]) room.add(P(G_.box(1.3, 2.4, 0.08), 0xdfe9f2, [x, 2.5, -HZ - 0.42]), P(G_.box(0.5, 2.7, 0.14), 0x7a1d22, [x - 0.75, 2.45, -HZ - 0.36]), P(G_.box(0.5, 2.7, 0.14), 0x7a1d22, [x + 0.75, 2.45, -HZ - 0.36]), P(G_.box(1.9, 0.14, 0.14), 0xc9a24a, [x, 3.85, -HZ - 0.36]));
      // grampa's big portrait over the coffin
      room.add(P(G_.box(1.5, 1.8, 0.1), 0xc9a24a, [0, 2.75, -HZ - 0.42]), P(G_.box(1.25, 1.55, 0.12), 0x2f2a25, [0, 2.75, -HZ - 0.42]), P(G_.sph(0.42), 0xd8b093, [0, 2.9, -HZ - 0.36], { s: [1, 1.12, 0.25] }), P(G_.box(0.5, 0.1, 0.06), 0xf4f4f4, [0, 2.66, -HZ - 0.3]), P(G_.sph(0.07), 0x111111, [-0.15, 3.0, -HZ - 0.27]), P(G_.sph(0.07), 0x111111, [0.15, 3.0, -HZ - 0.27]), P(G_.box(0.9, 0.4, 0.08), 0x1c1c22, [0, 2.2, -HZ - 0.36]));
      if (!rich) { room.add(P(G_.box(2.6, 0.8, 1.3), 0x4a3523, [0, 0.4, -3.35]), P(G_.box(2.2, 0.5, 0.75), 0x2a1c12, [0, 1.05, -3.35])); for (const b of BLOCKS.slice(1)) room.add(P(G_.box(2.3, 0.5, 0.6), 0x5a4030, [b.x, 0.25, b.z]), P(G_.box(2.3, 0.6, 0.12), 0x5a4030, [b.x, 0.75, b.z + 0.3])); }
      scene.add(bake(room, [], { shadows: false })); room.children.forEach(m => { m.receiveShadow = true; });
    }
    if (rich) {
      const put = (file, s, x, y, z, ry = 0) => ctx.lib(`kenney-graveyard/${file}.glb`).then(m => { if (dead) return; m.scale.setScalar(s); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); }).catch(() => { });
      put('altar-wood', 2.6, 0, 0, -3.35); put('coffin', 2.7, 0, 1.38, -3.35, PI / 2);
      for (const b of BLOCKS.slice(1)) put('bench', 2.9, b.x, 0, b.z, PI);
      for (const x of [-6.9, 6.9]) { put('column-large', 3.2, x, 0, -4.2); put('candle-multiple', 2.6, x * 0.3, 0, -4.2); put('lantern-candle', 2.4, x, 0, 4.0); }
      for (const [nm, f] of [['w-ko', 'kenney-impact/impactPunch_heavy_001.ogg'], ['w-shove', 'kenney-impact/impactSoft_medium_002.ogg'], ['w-glass', 'kenney-impact/impactGlass_heavy_001.ogg'], ['w-metal', 'kenney-impact/impactPlate_heavy_002.ogg'], ['w-wood', 'kenney-impact/impactWood_heavy_001.ogg'], ['w-soft', 'kenney-impact/impactSoft_heavy_003.ogg'], ['w-take', 'kenney-jingles/jingles_PIZZI03.ogg'], ['w-end', 'kenney-jingles/jingles_PIZZI10.ogg']]) ctx.sound(nm, f);
    }

    // ----- the will, and the spotlight that follows it -----
    const will = { x: 0, z: 1.2, y: 0, holder: null, fly: 0, fx: 0, fz: 0, tx: 0, tz: 0, lock: null, lockT: 0 };
    will.g = bake(Gp(P(G_.cyl(0.11, 0.11, 0.62, 12), 0xf7f0d8, [0, 0, 0], { r: [0, 0, PI / 2] }), P(G_.cyl(0.125, 0.125, 0.1, 12), 0xc01f2a, [0, 0, 0], { r: [0, 0, PI / 2] }), P(G_.sph(0.07), 0xc01f2a, [0, -0.1, 0.09], { s: [1, 1, 0.5] })), [], { shadows: true }); scene.add(will.g);
    const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.25, 1.15, 9, 20, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); beam.position.y = 4.5;
    const pool = new THREE.Mesh(keep(new THREE.CircleGeometry(1.15, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }))); pool.rotation.x = -PI / 2; pool.position.y = 0.03;
    const spot = new THREE.Group(); spot.add(beam, pool); scene.add(spot);

    // ----- props on the floor -----
    const props = PROPS.map((def, i) => { const g = bake(def.make(), [], { shadows: true }); scene.add(g); return { def, g, hp: 3, x: 0, z: 0, by: null, away: 0, t: i }; });
    const freeSpot = () => { const open = SPOTS.filter(([x, z]) => !props.some(p => !p.by && p.away <= 0 && Math.hypot(p.x - x, p.z - z) < 1) && !F.some(f => Math.hypot(f.x - x, f.z - z) < 1.4)); return (open.length ? open : SPOTS)[Math.floor(Math.random() * (open.length || SPOTS.length))]; };
    const place = p => { const [x, z] = freeSpot(); p.x = x; p.z = z; p.hp = 3; p.by = null; p.away = 0; p.g.visible = true; p.g.rotation.set(0, 0, 0); p.g.scale.setScalar(1); scene.add(p.g); };

    // ----- BONK! cards: a jagged white burst with a word, three in a pool -----
    const WORDS = ['BONK!', 'WHAM!', 'POW!', 'THWACK!', 'CRACK!', 'OOF!'];
    const pops = [0, 1, 2].map(() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 160; const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false }))); sp.visible = false; sp.renderOrder = 5; scene.add(sp);
      return { c, tx, sp, t: 0 };
    });
    let popI = 0;
    function pop(x, y, z, word, big = 1) {
      const P_ = pops[popI++ % pops.length], g = P_.c.getContext('2d'); g.clearRect(0, 0, 256, 160);
      g.beginPath(); const N = 14; for (let i = 0; i <= N * 2; i++) { const a = i / (N * 2) * PI * 2, r = i % 2 ? 0.62 : 1; g.lineTo(128 + Math.cos(a) * 120 * r, 80 + Math.sin(a) * 74 * r); }
      g.closePath(); g.fillStyle = '#f6f2e6'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#111'; g.stroke();
      g.font = `800 ${word.length > 5 ? 40 : 52}px Oxanium, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#111'; g.strokeText(word, 128, 82); g.fillStyle = '#111'; g.fillText(word, 128, 82);
      P_.tx.needsUpdate = true; P_.sp.position.set(x, y, z); P_.t = 0.75; P_.big = big; P_.sp.visible = true; P_.sp.material.rotation = (Math.random() - 0.5) * 0.5;
    }

    // ----- the family -----
    const F = players.map((seat, i) => {
      const a = i / n * PI * 2 + 0.4, ch = ctx.makeChar(seat.spec, { shadows: L.sh }); scene.add(ch.root);
      const tag = document.createElement('div'); tag.className = 'ae-chip'; tag.innerHTML = `<span class="nm">${seat.name}</span>`; tag.style.setProperty('--mine', ctx.color(seat)); hud.appendChild(tag);
      return { seat, ch, tag, x: Math.cos(a) * 5.6, z: Math.sin(a) * 3.1, vx: 0, vz: 0, kx: 0, kz: 0, face: 0, stun: 0, stag: 0, inv: 0, sw: 0, hit: false, cool: 0, prop: null, hold: 0, grabLock: 0, bt: Math.random() };
    });
    props.forEach(p => { p.away = 0; place(p); });

    hud.insertAdjacentHTML('beforeend', `<div class="film"></div><div class="ledger">${F.map(f => `<div><span>${f.seat.name}</span><i><b></b></i><em>0</em></div>`).join('')}</div><div class="watch"></div><div class="title"></div>`);
    const el = { rows: [...hud.querySelectorAll('.ledger div')], watch: hud.querySelector('.watch'), title: hud.querySelector('.title') };
    let titleT = 0; const title = ([a, b], secs = 1.7) => { el.title.innerHTML = a + (b ? `<small>${b}</small>` : ''); el.title.classList.add('on'); titleT = secs; };
    const snd = (name, vol = 0.8) => ctx.sfx(ctx.hasSound(name) ? name : 'thud', vol, 0.9 + Math.random() * 0.25);

    let T = 0, left = SECS, phase = 'intro', pt = ctx.test ? 1 : 3.2, double = false, shake = 0, camX = 0, camZ = 0, lastSec = 99;
    const G = { scene, camera, done: false, results: [], headline: '', F, will, props, get phase() { return phase; }, get left() { return left; } };
    for (const f of F) { ctx.screen(f.seat, { kind: 'stick', hint: 'Move', buttons: [{ label: 'WHACK', sub: 'swing · shove · dodge' }] }); ctx.status(f.seat, { msg: 'Get the will' }); }
    title(['Grampa is dead.', 'there is one will'], pt);

    function drop(f, dx, dz, far) { // the will leaves f's hands and sails off
      if (will.holder !== f) return; will.holder = null; const m = Math.hypot(dx, dz) || 1;
      will.fx = f.x; will.fz = f.z; will.tx = Math.max(-HX + 0.6, Math.min(HX - 0.6, f.x + dx / m * far)); will.tz = Math.max(-HZ + 0.6, Math.min(HZ - 0.6, f.z + dz / m * far));
      for (const b of BLOCKS) if (Math.abs(will.tx - b.x) < b.hx + 0.3 && Math.abs(will.tz - b.z) < b.hz + 0.3) will.tz = b.z + b.hz + 0.6; // never on top of the coffin or a bench
      will.fly = 0.5; will.lock = f; will.lockT = 1.1; ctx.status(f.seat, { msg: 'You dropped it!' });
    }
    function ko(a, f) { // a prop to the head: sit down
      if (f.inv > 0 || f.stun > 0) return false; const dx = f.x - a.x, dz = f.z - a.z, m = Math.hypot(dx, dz) || 1;
      const had = will.holder === f; drop(f, dx, dz, 2.6); f.stun = 2.2; f.sw = 0; f.kx = dx / m * 6.5; f.kz = dz / m * 6.5; f.ch.st.squash = 1; ctx.vibrate(f.seat, 250); ctx.status(f.seat, { msg: 'Knocked flat' });
      if (f.prop) { const p = f.prop; f.prop = null; f.ch.hold(null); p.by = null; p.x = f.x; p.z = f.z; p.g.rotation.set(0, 0, 0); scene.add(p.g); f.grabLock = 2.4; }
      pop(f.x, f.ch.height + 0.6, f.z, WORDS[Math.floor(Math.random() * WORDS.length)], had ? 1.25 : 1); shake = Math.max(shake, had ? 0.7 : 0.5);
      if (had || Math.random() < 0.5) title(TITLES.ko(a.seat.name, f.seat.name)); return true;
    }
    function act(f) {
      if (f.cool > 0 || f.sw > 0) return;
      if (will.holder === f) { const m = Math.hypot(f.vx, f.vz); if (m > 0.5) { f.kx = f.vx / m * 9; f.kz = f.vz / m * 9; f.inv = Math.max(f.inv, 0.22); f.cool = 1.4; f.ch.st.squash = 0.6; ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.1, vol: 0.07 }); } return; }
      f.sw = 0.001; f.hit = false; f.cool = f.prop ? 0.62 : 0.75;
    }
    function strike(f) { // the swing or the shove lands now
      const reach = f.prop ? 1.6 : 1.05, fx = Math.sin(f.face), fz = Math.cos(f.face); let any = false;
      for (const o of F) {
        if (o === f || o.stun > 0) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d > reach || (dx * fx + dz * fz) / (d || 1) < 0.35) continue;
        if (f.prop) { if (ko(f, o)) any = true; }
        else if (o.inv <= 0) { any = true; o.kx = dx / (d || 1) * 7.5; o.kz = dz / (d || 1) * 7.5; o.stag = 0.4; ctx.vibrate(o.seat, 60); if (will.holder === o) { drop(o, dx, dz, 1.5); shake = Math.max(shake, 0.3); title(TITLES.shove(f.seat.name, o.seat.name)); } }
      }
      if (!any) { ctx.tone({ type: 'triangle', f0: 240, f1: 120, dur: 0.12, vol: 0.06 }); return; }
      if (f.prop) { const p = f.prop; snd('w-ko'); snd(p.def.sound, 0.6); if (--p.hp <= 0) { f.prop = null; f.ch.hold(null); p.by = null; p.g.visible = false; p.away = 6; pop(f.x + Math.sin(f.face) * 0.8, 1.4, f.z + Math.cos(f.face) * 0.8, 'CRASH!', 1.1); title(TITLES.smash(f.seat.name, p.def.name)); ctx.status(f.seat, { msg: 'It broke' }); } }
      else snd('w-shove', 0.7);
    }
    function botCtl(f) {
      const c = { x: 0, y: 0, press: false }; let tx, tz;
      if (will.holder === f) { // run from whoever is closest, and keep off the walls
        let near = null, nd = 99; for (const o of F) if (o !== f && o.stun <= 0) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d < nd) { nd = d; near = o; } }
        let ax = near ? f.x - near.x : 1, az = near ? f.z - near.z : 0; const m = Math.hypot(ax, az) || 1; ax = ax / m - f.x / HX * 1.2 + Math.sin(T * 0.7 + f.bt * 9) * 0.5; az = az / m - f.z / HZ * 1.2 + Math.cos(T * 0.9 + f.bt * 9) * 0.5;
        c.x = ax; c.y = -az; c.press = nd < 1.8 && Math.random() < 0.05; return c;
      }
      if (will.holder) { tx = will.holder.x; tz = will.holder.z; if (!f.prop && f.bt > 0.4) { const p = props.find(p => !p.by && p.away <= 0 && Math.hypot(p.x - f.x, p.z - f.z) < 3.5); if (p) { tx = p.x; tz = p.z; } } }
      else { tx = will.fly > 0 ? will.tx : will.x; tz = will.fly > 0 ? will.tz : will.z; }
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1; c.x = dx / d; c.y = -dz / d; c.press = !!will.holder && d < (f.prop ? 1.4 : 0.95) && Math.random() < 0.2; return c;
    }

    const v3 = new THREE.Vector3();
    G.update = dt => {
      T += dt; if ((titleT -= dt) <= 0) el.title.classList.remove('on');
      // the camera leans toward the will a little and shakes on knockouts
      camX += (will.x * 0.16 - camX) * Math.min(1, dt * 2); camZ += (will.z * 0.1 - camZ) * Math.min(1, dt * 2);
      shake = Math.max(0, shake - dt * 2.2); const sh = shake * shake * 0.55, jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh;
      camera.position.set(camX + jx, 12.4 + jy - (double ? 0.6 : 0), 10.6 + camZ - (double ? 0.5 : 0)); camera.lookAt(camX * 0.9 + jx * 0.4, 0, -0.35 + camZ);
      for (const P_ of pops) if (P_.t > 0) { P_.t -= dt; const k = 1 - P_.t / 0.75, e = k < 0.18 ? k / 0.18 * 1.15 : 1.15 - Math.min(0.15, (k - 0.18) * 0.6); P_.sp.scale.set(1.9 * e * P_.big, 1.19 * e * P_.big, 1); P_.sp.material.opacity = Math.min(1, P_.t * 4); P_.sp.position.y += dt * 0.5; if (P_.t <= 0) P_.sp.visible = false; }
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'play'; ctx.banner('TAKE IT!', '', 0.9); ctx.sfx('ding'); } }
      else if (phase === 'play') {
        left -= dt; if (!double && left <= 30 && SECS > 45) { double = true; title(['The lawyer found a parking spot', 'the will counts double'], 2.6); el.watch.classList.add('late'); hud.querySelector('.film').classList.add('late'); beam.material.opacity = 0.2; pool.material.opacity = 0.34; shake = 0.4; }
        const sec = Math.ceil(left); if (sec !== lastSec && sec <= 10 && sec > 0) { lastSec = sec; ctx.tone({ type: 'square', f0: sec <= 3 ? 1200 : 900, f1: sec <= 3 ? 1200 : 900, dur: 0.05, vol: 0.05 }); el.watch.classList.remove('tick'); void el.watch.offsetWidth; el.watch.classList.add('tick'); }
        if (left <= 0) end();
      } else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const playing = phase === 'play';

      for (const f of F) {
        const st = f.ch.st, c = ctx.ctl(f.seat), bot = f.seat.bot && playing ? botCtl(f) : null; let sx = bot ? bot.x : c.x, sy = bot ? bot.y : c.y; const press = bot ? bot.press : c.pressed(0);
        const sm = Math.hypot(sx, sy); if (sm > 1) { sx /= sm; sy /= sm; }
        f.cool -= dt; f.inv -= dt; f.grabLock -= dt;
        if (f.stun > 0) { f.stun -= dt; st.move = 'sit'; f.vx = f.vz = 0; if (f.stun <= 0) { f.inv = 1.1; ctx.status(f.seat, { msg: f.prop ? f.prop.def.name : 'Up you get' }); } }
        else if (!playing) { st.move = phase === 'over' ? (f.best ? 'cheer' : 'sulk') : 'stand'; f.vx = f.vz = 0; }
        else {
          const has = will.holder === f, sp = f.stag > 0 ? 1.2 : has ? 3.75 : 4.35; f.stag -= dt;
          f.vx += (sx * sp - f.vx) * Math.min(1, dt * 11); f.vz += (-sy * sp - f.vz) * Math.min(1, dt * 11);
          if (Math.hypot(f.vx, f.vz) > 0.4 && f.sw <= 0) { let d = Math.atan2(f.vx, f.vz) - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 14); }
          if (press) act(f);
          if (f.sw > 0) { const dur = f.prop ? 0.42 : 0.26; f.sw += dt; st.move = 'swing'; st.swingT = Math.min(1, f.sw / dur); if (!f.hit && f.sw >= dur * 0.4) { f.hit = true; strike(f); } if (f.sw >= dur) f.sw = 0; }
          else st.move = f.stag > 0 ? 'panic' : Math.hypot(f.vx, f.vz) > 0.5 ? (has ? 'carry' : 'run') : (has ? 'cheer' : 'stand');
          st.rate = 12;
          if (has) { const was = Math.floor(f.hold / 5); f.hold += dt * (double ? 2 : 1); if (Math.floor(f.hold / 5) > was) { ctx.tone({ type: 'triangle', f0: 1300, f1: 1700, dur: 0.09, vol: 0.05 }); ctx.status(f.seat, { msg: `${Math.floor(f.hold)} s. KEEP RUNNING.` }); } }
        }
        f.x += (f.vx + f.kx) * dt; f.z += (f.vz + f.kz) * dt; const damp = Math.exp(-dt * 7); f.kx *= damp; f.kz *= damp;
      }
      // everyone is a circle: push apart, keep out of the furniture, stay in the room
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = F[i], b = F[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 0.0001) { const k = (RAD * 2 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }
      for (const f of F) {
        for (const b of BLOCKS) { const dx = f.x - b.x, dz = f.z - b.z, ox = b.hx + RAD - Math.abs(dx), oz = b.hz + RAD - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) f.x += Math.sign(dx || 1) * ox; else f.z += Math.sign(dz || 1) * oz; } }
        f.x = Math.max(-HX + RAD, Math.min(HX - RAD, f.x)); f.z = Math.max(-HZ + RAD, Math.min(HZ - RAD, f.z));
        f.ch.root.position.set(f.x, 0, f.z); f.ch.root.rotation.y = f.face; f.ch.root.visible = !(f.inv > 0 && f.stun <= 0 && Math.floor(T * 14) % 2 === 0); f.ch.update(T, dt);
        // pick things up by walking into them
        if (playing && f.stun <= 0 && f.stag <= 0) {
          if (!will.holder && will.fly <= 0 && will.lock !== f && Math.hypot(will.x - f.x, will.z - f.z) < 0.85) {
            will.holder = f; if (f.prop) { const p = f.prop; f.prop = null; f.ch.hold(null); p.by = null; p.x = f.x; p.z = f.z; scene.add(p.g); p.g.rotation.set(0, 0, 0); f.grabLock = 1.5; }
            title(TITLES.take(f.seat.name), 1.3); snd('w-take', 0.6); ctx.vibrate(f.seat, 120); ctx.status(f.seat, { msg: 'YOU HAVE THE WILL. RUN.' });
          } else if (!f.prop && will.holder !== f && f.grabLock <= 0) {
            const p = props.find(p => !p.by && p.away <= 0 && Math.hypot(p.x - f.x, p.z - f.z) < 0.8);
            if (p) { p.by = f; f.prop = p; p.g.position.set(0, 0, 0); p.g.rotation.set(PI / 2, 0, 0); f.ch.hold(p.g); ctx.status(f.seat, { msg: p.def.name }); ctx.tone({ type: 'square', f0: 500, f1: 700, dur: 0.06, vol: 0.05 }); }
          }
        }
        if (f._has !== (will.holder === f)) { f._has = will.holder === f; f.tag.classList.toggle('has', f._has); }
        v3.set(f.x, f.ch.height + 0.25, f.z).project(camera); f.tag.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; f.tag.style.top = ((0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px';
      }
      // the will
      if ((will.lockT -= dt) <= 0) will.lock = null;
      if (will.holder) { const h = will.holder; will.x = h.x; will.z = h.z; will.y = h.ch.height + 0.55; }
      else if (will.fly > 0) { will.fly -= dt; if (will.fly <= 0) { shake = Math.max(shake, 0.18); ctx.tone({ type: 'sine', f0: 160, f1: 60, dur: 0.14, vol: 0.12 }); } const k = 1 - Math.max(0, will.fly) / 0.5; will.x = will.fx + (will.tx - will.fx) * k; will.z = will.fz + (will.tz - will.fz) * k; will.y = 0.5 + Math.sin(k * PI) * 2.2; }
      else will.y = 0.55 + Math.sin(T * 3) * 0.1;
      will.g.position.set(will.x, will.y, will.z); will.g.rotation.y = T * 2.2; will.g.rotation.z = will.fly > 0 ? T * 14 : 0.25; spot.position.set(will.x, 0, will.z);
      for (const p of props) {
        if (p.away > 0) { if ((p.away -= dt) <= 0) place(p); continue; }
        if (!p.by) { p.g.position.set(p.x, Math.abs(Math.sin(T * 2 + p.t)) * 0.12, p.z); p.g.rotation.y = T * 1.2 + p.t; }
      }
      // the ledger
      const best = Math.max(20, ...F.map(f => f.hold));
      F.forEach((f, i) => { const r = el.rows[i]; r.children[1].firstChild.style.transform = `scaleX(${(f.hold / best).toFixed(3)})`; r.children[2].textContent = Math.floor(f.hold); r.classList.toggle('has', will.holder === f); });
      const s = Math.max(0, Math.ceil(left)); el.watch.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.6; left = 0; const top = Math.max(...F.map(f => f.hold)), low = Math.min(...F.map(f => f.hold));
      const winners = F.filter(f => f.hold === top && top > 0), losers = n > 1 && low < top ? F.filter(f => f.hold === low) : [];
      for (const f of winners) f.best = true; will.holder = null; snd('w-end', 0.7);
      title(winners.length ? [`${winners.map(f => f.seat.name).join(' & ')} inherits everything`, 'the lawyer walks in'] : ['Nobody touched it', 'grampa would be proud'], pt);
      G.results = F.map(f => ({ id: f.seat.uid, give: winners.includes(f) ? 2 : 0, take: losers.includes(f) ? (losers.length === 1 ? 2 : 1) : 0, win: winners.includes(f), note: `Held it ${f.hold < 10 ? f.hold.toFixed(1) : Math.floor(f.hold)} s` }));
      G.headline = winners.length ? `${winners.map(f => f.seat.name).join(' & ')} inherits everything` : 'Nobody even touched the will';
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.best ? 'It is all yours' : 'Cut out of the will', body: `You held it for ${Math.floor(f.hold)} seconds.` });
    }
    G.dispose = () => { dead = true; for (const f of F) { f.ch.hold(null); f.ch.dispose(); } for (const p of props) { p.g.removeFromParent(); p.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    return G;
  },
};
