// ---------- THE FLOOR IS QUESO: a dollhouse cutaway, and the nacho cheese is rising ----------
// The whole house seen from the side with the front wall off, basement to roof. Hot cheese floods up from below.
// Climb floor by floor: every staircase and every doorway fits one body, so the family jams. Running into someone
// shoves them. Caught in the cheese? You are a bubble now: float under the others and POP to shake the floor.
// Two climbs. A tiny 2.5D world: floors, ramps and boxes, no physics engine.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';

const FH = 3, NF = 6, HXQ = 9, HZQ = 1.5, R = 0.3, PI = Math.PI, GRAV = 22, JUMP = 7.4, SPEED = 4.3, STEP = 0.42, BAND = [-1.5, -0.66];
const NAMES = ['BASEMENT', 'KITCHEN', 'BEDROOMS', 'BATHROOM', 'ATTIC', 'ROOF'];
const WALLPAPER = [0x5a5f66, 0xe8d8a8, 0x9fc6e8, 0xb8e0cf, 0x8a6a4a, 0x1b2140];
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph: r => new THREE.SphereGeometry(r, 12, 9) };
// stairs from floor i up to floor i+1: up the back of the house, a ladder from the attic to the roof
const STAIRS = []; for (let i = 0; i < NF - 1; i++) { const d = i % 2 ? -1 : 1, ladder = i === NF - 2; STAIRS.push({ i, d, xa: d * (ladder ? 7.0 : 3.5), xb: d * (ladder ? 8.4 : 7.5), y0: i * FH, ladder }); }
const rampAt = (s, x) => s.y0 + FH * Math.max(0, Math.min(1, (x - s.xa) / (s.xb - s.xa)));
const inBand = z => z > BAND[0] - 0.05 && z < BAND[1] + 0.05;
// the hole a staircase leaves in the floor above it
const holeOf = s => { const e = s.xa + (s.xb - s.xa) * (1 - 0.36 / FH); return { x0: Math.min(s.xa, e) - 0.05, x1: Math.max(s.xa, e) + 0.05 }; }; // open until the steps are a step below the floor
const inHole = (i, x, z) => { if (i < 1) return false; const s = STAIRS[i - 1], h = holeOf(s); return inBand(z) && x > h.x0 && x < h.x1; };
// furniture and walls: {x, z, hx, hz, y0, y1, c}; a wall with a doorway at the front is two pieces
const BLOCKS = [];
const box = (f, x, z, hx, hz, h, c, k) => BLOCKS.push({ f, x, z, hx, hz, y0: f * FH, y1: f * FH + h, c, k });
const wall = (f, x) => { box(f, x, -0.675, 0.1, 0.825, FH, 0xd9d2c0, 'wall'); box(f, x, 1.225, 0.1, 0.275, FH, 0xd9d2c0, 'wall'); };
wall(0, 1.2); box(0, -6, -1.0, 0.5, 0.45, 1.0, 0xe8e8e8, 'washer'); box(0, -8.3, -1.0, 0.5, 0.45, 2.0, 0x8a8f96, 'boiler'); box(0, -1.5, 0.9, 0.45, 0.4, 0.6, 0xb08a5a, 'boxes');
wall(1, 1.0); box(1, 4.2, 0.4, 0.9, 0.55, 1.0, 0xf4f4f4, 'island'); box(1, 8.35, 0.9, 0.5, 0.5, 2.1, 0xdfe6ea, 'fridge'); box(1, -6.2, 1.0, 0.9, 0.4, 0.5, 0x8a3a2a, 'table');
wall(2, -1.0); box(2, -5.0, 0.4, 1.1, 0.9, 0.7, 0x5e7dc2, 'bed'); box(2, 1.6, -1.05, 0.6, 0.4, 1.2, 0x7a5a3a, 'dresser'); box(2, 5.6, 1.0, 0.5, 0.4, 0.5, 0xff6fb5, 'toybox');
wall(3, 1.0); box(3, 4.6, 0.9, 1.0, 0.55, 0.8, 0xffffff, 'tub'); box(3, -1.0, -1.05, 0.35, 0.4, 0.7, 0xf4f4f4, 'toilet'); box(3, -5.8, 1.0, 0.6, 0.4, 0.9, 0xb8e0cf, 'sink');
wall(4, 0); box(4, -3.0, 0.6, 0.5, 0.5, 0.6, 0xb08a5a, 'boxes'); box(4, 3.8, -0.9, 0.6, 0.5, 1.0, 0x9a7a4a, 'trunk'); box(4, -6.4, 0.8, 0.4, 0.4, 1.0, 0x6b5a4a, 'lamp');
box(5, -4.4, 0, 0.5, 0.5, 1.1, 0xb08a5a, 'crate'); box(5, -6.1, 0, 0.6, 0.6, 2.2, 0x9a3a2a, 'chimney');
const SPAWN = [[-7.6, 0.6], [-6.6, -0.2], [-5.4, 0.9], [-4.2, 0.1], [-3.2, -0.3], [-2.4, 0.8], [-0.6, -0.5]];

export default {
  id: 'queso', title: 'THE FLOOR IS QUESO', color: '#FFB020', phoneBg: '#1E1306', music: 'queso', musicVol: 0.4,
  tagline: 'The basement flooded with nacho cheese. Climb.',
  tags: ['Climb race', 'Everyone for themselves', 'Two climbs'],
  story: 'Somebody left the cheese fountain on in the basement and it did not stop. Now the whole house is filling up with hot nacho cheese. Every staircase and every doorway fits exactly one person. Good luck, family.',
  how: ['Climb the house floor by floor. The cheese never stops rising.', 'Stairs and doorways fit ONE body. Run into someone to shove them out of the way.', 'Jump over the furniture, or onto it.', 'In the cheese? You are a bubble: float under the others and POP to shake them off their feet. Two climbs.'],
  phone: 'Stick: run.\nButton: JUMP. When you are a cheese bubble it POPS and shakes whoever is above you.',
  drinks: 'Caught by the cheese: drink 1. The last one dry each climb hands out 2.',
  wins: 'Last one dry wins the climb.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, CLIMBS = Math.max(1, ctx.opt('climbs', 2)), RISE = ctx.opt('rise', 1), L = ctx.quality.L();
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x141a33); scene.fog = new THREE.Fog(0x141a33, 26, 46);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 80); camera.position.set(0, 4, 15.8);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0xff8a2a, 1.15));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.5); sun.position.set(4, 10, 12); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 7, bottom: -7, near: 1, far: 40 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const glow = new THREE.PointLight(0xff8a1a, 30, 7, 1.6); scene.add(glow);
    const own = [], keep = o => { own.push(o); return o; };

    // ----- the house -----
    {
      const h = new THREE.Group(), T_ = 0.3;
      for (let i = 0; i < NF; i++) {
        const y = i * FH;
        // the floor slab, cut around the stairwell from below
        const segs = [[-HXQ - 0.3, HXQ + 0.3, -HZQ, HZQ]];
        if (i >= 1) { const ho = holeOf(STAIRS[i - 1]); segs.length = 0; segs.push([-HXQ - 0.3, ho.x0, -HZQ, HZQ], [ho.x1, HXQ + 0.3, -HZQ, HZQ], [ho.x0, ho.x1, BAND[1] + 0.05, HZQ]); }
        for (const [x0, x1, z0, z1] of segs) if (x1 - x0 > 0.01) { h.add(P(G_.box(x1 - x0, T_, z1 - z0), i === NF - 1 ? 0x4a4a52 : i ? 0xa8703c : 0x6b6b70, [(x0 + x1) / 2, y - T_ / 2, (z0 + z1) / 2])); h.add(P(G_.box(x1 - x0, 0.06, 0.04), 0xf4efe2, [(x0 + x1) / 2, y - 0.03, z1 + 0.02])); }
        // back wall, skirting and a window
        if (i < NF - 1) {
          h.add(P(G_.box(HXQ * 2, FH, 0.2), WALLPAPER[i], [0, y + FH / 2, -HZQ - 0.1]), P(G_.box(HXQ * 2, 0.18, 0.06), 0xf4efe2, [0, y + 0.09, -HZQ + 0.03]));
          for (const wx of i ? [-4.5, 5.5] : [-3]) { const s = i % 2 ? -1 : 1; h.add(P(G_.box(1.6, 1.1, 0.05), 0x1b2140, [wx * s, y + 1.75, -HZQ + 0.02]), P(G_.box(1.8, 0.12, 0.08), 0xf4efe2, [wx * s, y + 1.15, -HZQ + 0.05]), P(G_.box(0.08, 1.1, 0.07), 0xf4efe2, [wx * s, y + 1.75, -HZQ + 0.04])); }
        }
        // the outside walls, cut open at the front
        if (i < NF - 1) for (const s of [-1, 1]) h.add(P(G_.box(0.3, FH, HZQ * 2 + 0.2), 0xc9b48a, [s * (HXQ + 0.15), y + FH / 2, 0]));
      }
      // the roof deck: parapet and a pitched roof behind it, a TV aerial and the moon
      h.add(P(G_.box(HXQ * 2 + 0.6, 0.5, 0.2), 0x4a4a52, [0, 15.25, -HZQ - 0.1]), P(G_.box(0.2, 0.5, HZQ * 2), 0x4a4a52, [-HXQ - 0.2, 15.25, 0]), P(G_.box(0.2, 0.5, HZQ * 2), 0x4a4a52, [HXQ + 0.2, 15.25, 0]));
      h.add(P(G_.cyl(0.04, 0.04, 2.6, 6), 0x9aa0a8, [6.2, 16.3, -1.2]), P(G_.box(1.4, 0.05, 0.05), 0x9aa0a8, [6.2, 17.2, -1.2]), P(G_.box(1.0, 0.05, 0.05), 0x9aa0a8, [6.2, 16.8, -1.2]));
      h.add(P(G_.sph(1.3), 0xfff3c8, [-9, 21.5, -16]));
      // stairs: steps, a stringer and a rail; the ladder is rungs
      for (const s of STAIRS) {
        const steps = s.ladder ? 7 : 11, len = Math.abs(s.xb - s.xa), zc = (BAND[0] + BAND[1]) / 2, w = BAND[1] - BAND[0];
        if (s.ladder) { for (let k = 0; k < 2; k++) h.add(P(G_.box(0.08, 3.4, 0.08), 0xb08a5a, [s.xa + s.d * len / 2, s.y0 + 1.5, zc + (k ? 0.3 : -0.3)], { r: [0, 0, -s.d * Math.atan2(len, FH)] })); for (let k = 1; k < steps; k++) { const t = k / steps; h.add(P(G_.box(0.08, 0.06, w), 0xb08a5a, [s.xa + s.d * len * t, s.y0 + FH * t, zc])); } }
        else { for (let k = 0; k < steps; k++) { const t = (k + 0.5) / steps; h.add(P(G_.box(len / steps + 0.02, FH / steps, w), k % 2 ? 0x8a5a30 : 0x9a6a3a, [s.xa + s.d * len * t, s.y0 + FH * (k + 0.5) / steps - FH / steps / 2, zc])); } h.add(P(G_.box(len + 0.3, 0.08, 0.06), 0xf4efe2, [s.xa + s.d * len / 2, s.y0 + FH / 2 + 0.9, BAND[1] + 0.02], { r: [0, 0, s.d * Math.atan2(FH, len)] })); }
      }
      // furniture, with a little dressing so it reads
      for (const b of BLOCKS) {
        const hh = b.y1 - b.y0; h.add(P(G_.box(b.hx * 2, hh, b.hz * 2), b.c, [b.x, b.y0 + hh / 2, b.z]));
        if (b.k === 'bed') h.add(P(G_.box(0.5, 0.25, 1.5), 0xffffff, [b.x - 0.7, b.y1 + 0.1, b.z]), P(G_.box(1.3, 0.12, 1.75), 0xff6a2b, [b.x + 0.35, b.y1 + 0.04, b.z]));
        if (b.k === 'tub') h.add(P(G_.box(b.hx * 2 - 0.2, 0.05, b.hz * 2 - 0.2), 0x7fd3ff, [b.x, b.y1 - 0.1, b.z]));
        if (b.k === 'island') h.add(P(G_.box(b.hx * 2 + 0.1, 0.08, b.hz * 2 + 0.1), 0x2b2b2b, [b.x, b.y1, b.z]), P(G_.cyl(0.18, 0.12, 0.3), 0xff6a2b, [b.x - 0.4, b.y1 + 0.18, b.z]));
        if (b.k === 'washer') h.add(P(G_.cyl(0.25, 0.25, 0.05, 16), 0x3a4a5a, [b.x, b.y0 + 0.55, b.z + 0.46], { r: [PI / 2, 0, 0] }));
        if (b.k === 'chimney') h.add(P(G_.box(1.4, 0.16, 1.4), 0x6a2a20, [b.x, b.y1 - 0.08, b.z]));
        if (b.k === 'lamp') h.add(P(G_.cyl(0.15, 0.4, 0.4), 0xffe9a8, [b.x, b.y1 + 0.2, b.z]));
      }
      scene.add(bake(h, [], { shadows: true })); h.children.forEach(m => { m.receiveShadow = true; });
    }

    // ----- the cheese -----
    const cheeseMat = keep(new THREE.MeshStandardMaterial({ color: 0xffa21a, emissive: 0xff6a00, emissiveIntensity: 0.55, roughness: 0.25 }));
    const body = new THREE.Mesh(keep(new THREE.BoxGeometry(HXQ * 2 + 0.6, 1, HZQ * 2 + 0.4)), cheeseMat); scene.add(body);
    const topG = keep(new THREE.PlaneGeometry(HXQ * 2 + 0.6, HZQ * 2 + 0.4, 36, 4).rotateX(-PI / 2)), top = new THREE.Mesh(topG, cheeseMat); scene.add(top);
    const topBase = Float32Array.from(topG.attributes.position.array);
    const FLOOR_Y = -4; let cheese = -2.4;
    // bubbles that swell and pop on the surface (one draw), and a cheese splash when somebody goes in
    const NB = 18, blub = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.16, 8, 6)), keep(new THREE.MeshStandardMaterial({ color: 0xffc04a, emissive: 0xff7a00, emissiveIntensity: 0.6, roughness: 0.2 })), NB); blub.frustumCulled = false; scene.add(blub);
    const bubs = Array.from({ length: NB }, (_, i) => ({ x: -HXQ + Math.random() * HXQ * 2, z: -HZQ + 0.2 + Math.random() * (HZQ * 2 - 0.4), t: Math.random(), sp: 0.5 + Math.random() * 0.7, r: 0.6 + Math.random() * 1.2 })), bo = new THREE.Object3D();
    const splashM = keep(new THREE.MeshStandardMaterial({ color: 0xffb02a, emissive: 0xff6a00, emissiveIntensity: 0.5, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })), splashG = keep(new THREE.CylinderGeometry(0.25, 0.7, 1, 12, 1, true));
    const splashes = [0, 1, 2].map(() => { const m = new THREE.Mesh(splashG, splashM.clone()); own.push(m.material); m.visible = false; scene.add(m); return { m, t: 9 }; });
    const splashAt = (x, y, z) => { const sp = splashes.find(q => q.t > 1) || splashes[0]; sp.t = 0; sp.m.position.set(x, y, z); sp.m.visible = true; };

    // ----- the family -----
    const bubG = keep(new THREE.SphereGeometry(0.55, 14, 10)), bubMat = keep(new THREE.MeshStandardMaterial({ color: 0xffc04a, emissive: 0xff7a00, emissiveIntensity: 0.4, roughness: 0.15, transparent: true, opacity: 0.85 }));
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); ch.root.scale.setScalar(0.7); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.25 }); tag.position.y = ch.height + 0.6; ch.root.add(tag);
      const bub = new THREE.Mesh(bubG, bubMat); const bt = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.9 }); bt.position.y = 0.95; bub.add(bt); bub.visible = false; scene.add(bub);
      return { seat, ch, tag, bub, i, head: ch.height * 0.7, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, ground: true, face: 0, in: false, outAt: 0, popCd: 0, best: 0, caught: 0, dry: 0, wins: 0, shoveCd: 0, stuck: 0, lx: 0, ly: 0, bt: Math.random() };
    });

    // ----- the world's shape -----
    function groundAt(x, z, y) {
      let g = FLOOR_Y - 10;
      for (let i = 0; i < NF; i++) { const sy = i * FH; if (sy <= y + STEP && sy > g && !inHole(i, x, z)) g = sy; }
      if (inBand(z)) for (const s of STAIRS) if (x >= Math.min(s.xa, s.xb) - 0.05 && x <= Math.max(s.xa, s.xb) + 0.05) { const r = rampAt(s, x); if (r <= y + STEP && r > g) g = r; }
      for (const b of BLOCKS) if (b.y1 <= y + STEP && b.y1 > g && Math.abs(x - b.x) < b.hx + 0.12 && Math.abs(z - b.z) < b.hz + 0.12) g = b.y1;
      return g;
    }
    function ceilAt(x, z, y) { let c = 99; for (let i = 1; i < NF; i++) { const sy = i * FH - 0.3; if (sy > y + 0.6 && sy < c && !inHole(i, x, z)) c = sy; } return c; }
    function collide(f) {
      for (const b of BLOCKS) {
        if (f.y >= b.y1 - STEP || f.y + f.head <= b.y0) continue; const dx = f.x - b.x, dz = f.z - b.z, ox = b.hx + R - Math.abs(dx), oz = b.hz + R - Math.abs(dz);
        if (ox > 0 && oz > 0) { if (ox < oz) { f.x += Math.sign(dx || 1) * ox; f.vx = f.kx = 0; } else { f.z += Math.sign(dz || 1) * oz; f.vz = f.kz = 0; } }
      }
      f.x = Math.max(-HXQ + R, Math.min(HXQ - R, f.x)); f.z = Math.max(-HZQ + R, Math.min(HZQ - R, f.z));
    }
    const floorOf = y => Math.max(0, Math.min(NF - 1, Math.floor((y + 0.6) / FH)));

    // ----- the HUD: a measuring stick of the house -----
    hud.insertAdjacentHTML('beforeend', `<div class="drip"><b>THE FLOOR IS <em>QUESO</em></b><span class="climb"></span></div>
      <div class="stick"><div class="fill"></div>${NAMES.map((nm, i) => `<label style="bottom:${(i * FH + 0.2) / (NF * FH) * 100}%">${nm}</label>`).join('')}${F.map(f => `<i style="--pc:${ctx.color(f.seat)}"></i>`).join('')}</div>
      <div class="dry"></div><div class="title"></div>`);
    const el = { fill: hud.querySelector('.stick .fill'), dots: [...hud.querySelectorAll('.stick i')], climb: hud.querySelector('.climb'), dry: hud.querySelector('.dry'), title: hud.querySelector('.title') };
    let titleT = 0; function title(a, b = '', secs = 1.8) { el.title.innerHTML = a + (b ? `<small>${b}</small>` : ''); el.title.classList.remove('on'); void el.title.offsetWidth; el.title.classList.add('on'); titleT = secs; }
    const meter = y => Math.max(0, Math.min(100, (y + 0.2) / (NF * FH) * 100));

    let surge = false, T = 0, phase = 'intro', pt = ctx.test ? 1 : 3.4, climb = 0, ct = 0, camY = 3.5, shake = 0, order = [];
    const G = { scene, camera, done: false, results: [], headline: '', F, STAIRS, BLOCKS, groundAt, get cheese() { return cheese; }, set cheese(v) { cheese = v; }, get phase() { return phase; }, get climb() { return climb; } };

    function startClimb() {
      climb++; ct = 0; cheese = -2.4; surge = false; order = []; camY = 3.5; el.climb.textContent = `CLIMB ${climb} OF ${CLIMBS}`;
      F.forEach((f, i) => { const [x, z] = SPAWN[i % SPAWN.length]; Object.assign(f, { x, z, y: 0, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, in: false, best: 0, face: PI / 2, popCd: 0 }); f.ch.root.visible = true; f.bub.visible = false; ctx.screen(f.seat, { kind: 'stick', hint: 'Run', buttons: [{ label: 'JUMP', sub: 'hop over the furniture' }] }); ctx.status(f.seat, { msg: 'CLIMB!' }); });
    }
    function catchIn(f) {
      f.in = true; f.caught++; f.outAt = ct; order.push(f); f.ch.root.visible = false; f.bub.visible = true; f.bub.position.set(f.x, cheese, f.z); splashAt(f.x, cheese, f.z); shake = Math.max(shake, 0.35);
      ctx.sfx('thud', 0.7, 0.6); ctx.vibrate(f.seat, 260); ctx.noise({ dur: 0.35, vol: 0.12, f: 500 });
      ctx.screen(f.seat, { kind: 'stick', hint: 'Float', buttons: [{ label: 'POP', sub: 'shake whoever is above you' }] }); ctx.status(f.seat, { msg: 'You are cheese now' });
      const dry = F.filter(o => !o.in);
      if (dry.length === 1 && n > 1) endClimb(dry[0]); else if (!dry.length) endClimb(null); else title(`${f.seat.name} is in the queso`, `${NAMES[floorOf(f.best)].toLowerCase()} level`);
    }
    function endClimb(last) {
      phase = 'between'; pt = ctx.test ? 1.2 : 3.6;
      if (last) { last.wins++; last.dry++; title(`${last.seat.name} is the last one dry`, climb < CLIMBS ? 'next climb' : 'and that is the night', pt); last.ch.st.move = 'cheer'; }
      else title('Everyone is cheese', climb < CLIMBS ? 'next climb' : '', pt);
      for (const f of F) if (f !== last && !f.in) { f.caught++; } // a tie at the very top: both go in together
    }
    function botCtl(f) {
      const c = { x: 0, y: 0, jump: false }; let tx, tz;
      const fi = Math.max(0, Math.min(NF - 1, Math.floor((f.y + 0.1) / FH))), s = STAIRS[fi], zc = (BAND[0] + BAND[1]) / 2;
      const onRamp = s && inBand(f.z) && (f.x - s.xa) * s.d > -0.3 && (f.x - s.xb) * s.d < 0.3 && f.y > s.y0 + 0.05;
      if (fi >= NF - 1) { const ch = BLOCKS.find(b => b.k === 'chimney'), cr = BLOCKS.find(b => b.k === 'crate'); const onCrate = f.y > 15.5; tx = onCrate ? ch.x : cr.x; tz = 0; c.jump = Math.abs(f.x - tx) < 1.4 && f.ground; }
      else if (onRamp) { tx = s.xb + s.d * 1.2; tz = zc; }
      else {
        const w = BLOCKS.find(b => b.f === fi && b.k === 'wall' && (f.x - b.x) * (s.xa - b.x) < 0);
        if (w && Math.abs(f.x - w.x) > 0.25) { tx = w.x; tz = 0.55; if (Math.abs(f.x - w.x) > 1.2) tz = f.z + (0.55 - f.z) * 0.7; }
        else { tx = s.xa - s.d * 0.5; tz = zc; if (Math.hypot(f.x - tx, f.z - tz) < 0.5) tx = s.xb; }
      }
      const dx = tx - f.x, dz = tz - f.z, m = Math.hypot(dx, dz) || 1; c.x = dx / m; c.y = -dz / m;
      if ((f.chk = (f.chk || 0) - 1) <= 0) { f.chk = 15; const moved = Math.hypot(f.x - f.lx, f.z - f.ly); f.stuck = moved < 0.25 ? 99 : 0; f.lx = f.x; f.ly = f.z; }
      if (f.stuck > 20 && f.ground) { c.jump = true; f.stuck = 0; c.x += (Math.random() - 0.5); }
      // hop onto or over furniture in the way
      const ax = f.x + c.x * 0.55, az = f.z - c.y * 0.55; if (f.ground && BLOCKS.some(b => b.k !== 'wall' && b.y1 - f.y > 0.1 && b.y1 - f.y < 1.15 && Math.abs(ax - b.x) < b.hx + R && Math.abs(az - b.z) < b.hz + R)) c.jump = true;
      return c;
    }

    const v3 = new THREE.Vector3();
    G.update = dt => {
      T += dt; if ((titleT -= dt) <= 0) el.title.classList.remove('on');
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'play'; startClimb(); ctx.banner('CLIMB!', '', 0.9); ctx.sfx('ding'); } }
      else if (phase === 'between') { if ((pt -= dt) <= 0) { if (climb < CLIMBS) { phase = 'play'; startClimb(); ctx.banner(`CLIMB ${climb}`, '', 0.9); } else end(); } }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const play = phase === 'play';
      if (play) { ct += dt; const roof = F.some(f => !f.in && f.y > (NF - 1) * FH - 0.2); if (roof && !surge) { surge = true; title('THE CHEESE SURGES', 'someone made the roof', 1.6); ctx.noise({ dur: 0.6, vol: 0.12, f: 300 }); } cheese += dt * (0.3 + ct * 0.005) * RISE * (ct < 2.5 ? 0.3 : 1) * (surge ? 2.4 : 1); }

      for (const f of F) {
        const st = f.ch.st, c = ctx.ctl(f.seat), bot = f.seat.bot && play && !f.in ? botCtl(f) : null; let sx = bot ? bot.x : c.x, sy = bot ? bot.y : c.y; const sm = Math.hypot(sx, sy); if (sm > 1) { sx /= sm; sy /= sm; }
        const jump = bot ? bot.jump : c.pressed(0) || (f.seat.bot && f.in && Math.random() < dt * 0.3);
        f.shoveCd -= dt; f.popCd -= dt;
        if (f.in) { // a bubble: drift along the surface, pop to shake the floor above
          f.x = Math.max(-HXQ + 0.5, Math.min(HXQ - 0.5, f.x + sx * 3.2 * dt + (f.seat.bot ? Math.sin(T + f.bt * 9) * dt : 0)));
          f.bub.position.set(f.x, cheese + 0.15 + Math.sin(T * 3 + f.bt * 6) * 0.08, 0.2 + f.i * 0.12); const p = Math.max(0, f.popCd - 2.2) * 3; f.bub.scale.setScalar(1 + p * 0.5);
          if (jump && f.popCd <= 0 && play) {
            f.popCd = 2.6; shake = 0.25; ctx.noise({ dur: 0.18, vol: 0.1, f: 700 }); ctx.tone({ type: 'sine', f0: 300, f1: 900, dur: 0.12, vol: 0.06 });
            for (const o of F) if (!o.in && Math.abs(o.x - f.x) < 2.4 && o.y - cheese < 3.2) { o.kx += (Math.sign(o.x - f.x) || 1) * 4; if (o.ground) { o.vy = 4.2; o.ground = false; } ctx.vibrate(o.seat, 90); }
          }
          continue;
        }
        if (!play) { st.move = phase === 'between' || phase === 'over' ? (f.dry && f.wins && order.indexOf(f) < 0 ? 'cheer' : 'stand') : 'stand'; f.vx = f.vz = 0; }
        else {
          f.vx += (sx * SPEED - f.vx) * Math.min(1, dt * (f.ground ? 12 : 5)); f.vz += (-sy * SPEED * 0.8 - f.vz) * Math.min(1, dt * (f.ground ? 12 : 5));
          if (jump && f.ground) { f.vy = JUMP; f.ground = false; ctx.tone({ type: 'square', f0: 380, f1: 620, dur: 0.07, vol: 0.04 }); }
          if (Math.hypot(f.vx, f.vz) > 0.4) { let d = Math.atan2(f.vx, f.vz) - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 14); }
          const hot = f.y - cheese < 1.3; st.move = !f.ground ? 'air' : Math.hypot(f.vx, f.vz) > 0.5 ? 'run' : hot ? 'panic' : 'stand'; st.rate = hot ? 17 : 13;
          if (hot !== !!f.hot) { f.hot = hot; f.tag.scale.set(1.6 * 1.25 * (hot ? 1.2 : 1), 0.4 * 1.25 * (hot ? 1.2 : 1), 1); if (hot) ctx.vibrate(f.seat, 40); }
        }
        // move in small steps so ramps and ladders stay smooth on slow frames
        const steps = Math.ceil(dt / 0.017), h = dt / steps;
        for (let k = 0; k < steps; k++) {
          f.x += (f.vx + f.kx) * h; f.z += (f.vz + f.kz) * h; collide(f);
          f.vy -= GRAV * h; f.y += f.vy * h; const g = groundAt(f.x, f.z, f.y);
          if (f.y <= g) { f.y = g; f.vy = 0; f.ground = true; } else if (f.ground && f.vy <= 0 && f.y - g < 0.35) { f.y = g; f.vy = 0; } else f.ground = false;
          const cl = ceilAt(f.x, f.z, f.y); if (f.y + f.head > cl) { f.y = cl - f.head; if (f.vy > 0) f.vy = 0; }
        }
        const damp = Math.exp(-dt * 6); f.kx *= damp; f.kz *= damp; f.best = Math.max(f.best, f.y);
        if (phase === 'play' && f.y + 0.3 < cheese) catchIn(f);
      }
      // bodies take room: push apart, and running into someone shoves them
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = F[i], b = F[j]; if (a.in || b.in || Math.abs(a.y - b.y) > 1.0) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d < R * 2 && d > 1e-4) {
          const k = (R * 2 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; collide(a); collide(b);
          if (play) for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) { const into = (p.vx * dx + p.vz * dz) * s / d; if (into > 2.6 && p.shoveCd <= 0) { p.shoveCd = 0.6; q.kx += dx / d * s * 5.5; q.kz += dz / d * s * 2.5; if (q.ground) { q.vy = 2.8; q.ground = false; } ctx.vibrate(q.seat, 60); ctx.sfx('thud', 0.35, 1.4); } }
        }
      }
      for (const f of F) if (!f.in) { f.ch.root.position.set(f.x, f.y, f.z); f.ch.root.rotation.y = f.face; f.ch.update(T, dt); }

      // the cheese, the glow and the camera
      body.scale.y = Math.max(0.01, cheese - FLOOR_Y); body.position.y = (cheese + FLOOR_Y) / 2; top.position.y = cheese + 0.001;
      const pa = topG.attributes.position; for (let k = 0; k < pa.count; k++) { const x = topBase[k * 3], z = topBase[k * 3 + 2]; pa.array[k * 3 + 1] = Math.sin(x * 1.3 + T * 2.2) * 0.06 + Math.cos(z * 2 + x * 0.5 - T * 1.7) * 0.05; } pa.needsUpdate = true;
      glow.position.set(Math.sin(T * 0.4) * 4, cheese + 1.2, 1.2); glow.intensity = 30 + Math.sin(T * 3.1) * 6 + (surge ? 22 : 0);
      for (let k = 0; k < NB; k++) { const b = bubs[k]; b.t += dt * b.sp; if (b.t >= 1) { b.t = 0; b.x = -HXQ + Math.random() * HXQ * 2; b.z = -HZQ + 0.2 + Math.random() * (HZQ * 2 - 0.4); b.r = 0.6 + Math.random() * 1.2; } const sw = Math.sin(b.t * PI) * b.r * (b.t > 0.9 ? 1.6 - (b.t - 0.9) * 16 : 1); bo.position.set(b.x, cheese + 0.02, b.z); bo.scale.set(sw, sw * 0.7, sw); bo.updateMatrix(); blub.setMatrixAt(k, bo.matrix); }
      blub.instanceMatrix.needsUpdate = true;
      for (const sp of splashes) if (sp.t < 1) { sp.t += dt * 1.6; sp.m.scale.set(1 + sp.t * 1.5, 0.3 + Math.sin(sp.t * PI) * 2.2, 1 + sp.t * 1.5); sp.m.position.y = cheese + sp.m.scale.y / 2 - 0.2; sp.m.material.opacity = Math.max(0, 0.9 * (1 - sp.t)); if (sp.t >= 1) sp.m.visible = false; }
      const topDry = Math.max(cheese, ...F.filter(f => !f.in).map(f => f.y)); const aim = Math.max(3.2, Math.min(18.6, Math.max(cheese + 3.6, Math.min(cheese + 5.4, (cheese + topDry + 1.6) / 2)))); camY += (aim - camY) * Math.min(1, dt * 2.5); shake = Math.max(0, shake - dt);
      camera.position.set(Math.sin(T * 50) * shake * 0.3, camY + 0.6 + Math.cos(T * 47) * shake * 0.2, 15.8); camera.lookAt(0, camY - 0.6, 0); sun.position.set(4, camY + 8, 12); sun.target.position.set(0, camY - 1, 0);

      // the measuring stick
      el.fill.style.height = meter(cheese) + '%';
      F.forEach((f, i) => { el.dots[i].style.bottom = meter(f.in ? cheese : f.y) + '%'; el.dots[i].classList.toggle('in', f.in); });
      const dry = F.filter(f => !f.in).length; el.dry.textContent = play ? `${dry} DRY` : '';
    };
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.6;
      const top = Math.max(...F.map(f => f.wins)), champs = F.filter(f => f.wins === top && top > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(CLIMBS, f.caught), give: f.wins * 2, win: champs.includes(f), note: f.wins ? `Last one dry ${f.wins}x` : `Cheesed ${f.caught}x` }));
      G.headline = champs.length ? `${champs.map(f => f.seat.name).join(' & ')} stayed dry the longest` : 'Everyone ended up in the queso';
      title(G.headline, 'the house is ruined', pt);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.wins ? 'Still dry!' : 'Cheesed', body: f.wins ? `Last one dry ${f.wins} time${f.wins > 1 ? 's' : ''}.` : 'You went in the queso.' });
    }
    G.dispose = () => {
      for (const f of F) { f.ch.dispose(); f.bub.removeFromParent(); f.bub.traverse(o => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); f.tag.material.map.dispose(); f.tag.material.dispose(); }
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};
