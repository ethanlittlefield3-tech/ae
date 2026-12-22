// ---------- ELEVATOR: a side cut of an office tower at night. Race up to the roof party, then race back down and out ----------
// The front of the building is off, so the TV sees every floor like an ant farm. Three ways up: the stairs (slow, sure,
// zig-zag so you cross every floor), the vents (two floors at once, one body at a time, and you might get stuck), and two
// glass elevators (fast, but everyone inside steers with their stick, and anyone waiting at a door can stop the car).
// Race 1: lobby to the roof bar. Race 2: security is coming, roof to the lobby exit. Rules of the cars and the tower are in
// elevator-logic.js. A flat 2D world: a floor, an x and a hop, no physics engine.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { FH, XIN, XOUT, FIN, DOOR, GRATE, STAIR_T, VENT_T, flightSide, flightPos, makeTower, voteOf, stepCar, call, nextStop, tally } from './elevator-logic.js';

const PI = Math.PI, SC = 0.8, SPEED = 5.4, JUMP = 7.2, GRAV = 22, R = 0.28;
const DEPTS = ['LOBBY', 'MAILROOM', 'ACCOUNTING', 'HR', 'IT', 'SALES', 'LEGAL', 'MARKETING', 'COMPLIANCE', 'SYNERGY', 'BOARDROOM', 'CEO', 'PENTHOUSE', 'GYM', 'CAFETERIA', 'ARCHIVE'];
const WALL = [0x6d7480, 0x8a7d6a, 0x9fb7a4, 0xc7a9a2, 0x7f93b8, 0xc9b27a, 0x8d7aa6, 0xd58a63, 0x93a0a8, 0x79b6b0, 0x6a5a4a, 0xa88f5a];
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), sph: r => new THREE.SphereGeometry(r, 10, 8) };
const LANE = [0.35, 0.1, 0.55, -0.05, 0.25, 0.45, 0.0];

export default {
  id: 'elevator', title: 'ELEVATOR', color: '#FFC24A', phoneBg: '#14110A', music: 'heist', musicVol: 0.38,
  tagline: 'The open bar is on the roof. The elevators have opinions.',
  tags: ['Side view', 'Everyone for themselves', '3 races'],
  story: 'The office party is on the roof of the tower and the bar closes twenty seconds after the first of you reaches it. Stairs, vents, elevators: whatever works. Then security shows up and it is a race back down to the lobby doors. Then the after-party. On the roof. Again.',
  how: ['Run with the stick. Push UP or DOWN at a staircase, an elevator door or a vent grate to use it.', 'The stairs zig-zag: every floor you cross the whole building. Slow but sure.', 'Vents skip two floors, fit one body, and sometimes you get stuck: tap WIGGLE.', 'In an elevator everyone steers: push up or down, the car goes where most of you push. Wait at a door and the car must stop for you. JUMP in the car and it stalls.'],
  phone: 'Stick: run. Push UP or DOWN at stairs, elevator doors and vent grates.\nButton: JUMP (over the desks; in an elevator it rocks the car).',
  drinks: 'Last one to the bar drinks 1, and so does anyone still in the building. The winner of each race hands out 2.',
  wins: 'Most races won.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const NF = Math.max(5, Math.min(16, ctx.opt('elfloors', 10) | 0)), RACES = Math.max(1, ctx.opt('elraces', 3) | 0), LAST = ctx.opt('ellast', 20), TCAP = ctx.opt('eltime', 150), STUCK = ctx.opt('elstuck', 0.3);
    const seed = ctx.opt('seed', (Math.random() * 1e9) | 0), tower = makeTower(NF, seed), { cars, vents, furn } = tower, TOPY = (NF - 1) * FH;
    const names = Array.from({ length: NF }, (_, f) => f === 0 ? 'LOBBY' : f === NF - 1 ? 'ROOF BAR' : DEPTS[f % DEPTS.length] === 'LOBBY' ? 'ANNEX' : DEPTS[f]);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1024); scene.fog = new THREE.Fog(0x0b1024, 60, 140);
    const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 1, 260);
    scene.add(new THREE.HemisphereLight(0xe8eeff, 0x40304a, 1.25));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.35); sun.position.set(6, 12, 20); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 60 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };

    // ----- the city behind: dark towers with lit windows, one texture, one mesh -----
    {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#121833'; x.fillRect(0, 0, 64, 128);
      for (let j = 0; j < 32; j++) for (let i = 0; i < 8; i++) { const on = Math.random() < 0.3; x.fillStyle = on ? (Math.random() < 0.7 ? '#ffd98a' : '#9fd8ff') : '#1b2448'; x.fillRect(i * 8 + 2, j * 4 + 1, 4, 2); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.magFilter = THREE.NearestFilter;
      const geos = [];
      for (let k = 0; k < 16; k++) {
        const w = 6 + Math.random() * 8, h = 20 + Math.random() * NF * FH * 1.1, g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
        for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * w / 8 + k * 0.37, uv.getY(q) * h / 16);
        g.translate(-70 + k * 9.5 + Math.random() * 3, h / 2 - 6, -40 - (k % 3) * 9); geos.push(g);
      }
      const city = new THREE.Mesh(keep(mergeGeometries(geos)), keep(new THREE.MeshBasicMaterial({ map: tx, fog: true }))); geos.forEach(g => g.dispose()); scene.add(city);
      const moon = new THREE.Mesh(keep(new THREE.CircleGeometry(4, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xfff3c8, fog: false }))); moon.position.set(-38, TOPY + 22, -60); scene.add(moon);
    }

    // ----- the tower: floors, walls, stairs, shafts, vents and desks, baked into one mesh -----
    const h = new THREE.Group(), T_ = 0.32, BZ = -1.5;
    for (let f = 0; f < NF; f++) {
      const y = f * FH, roof = f === NF - 1;
      h.add(P(G_.box(XOUT * 2 + 0.8, T_, 3.2), f ? 0x4a4f5a : 0x2e323a, [0, y - T_ / 2, 0.1]));                 // the slab
      h.add(P(G_.box(XOUT * 2 + 0.8, 0.07, 0.05), roof ? 0xff6a2b : 0xffc24a, [0, y - 0.04, 1.72]));            // a lit edge on the cut
      h.add(P(G_.box(XIN * 2, 0.08, 2.6), roof ? 0x3a3f48 : f % 2 ? 0x8b7b66 : 0x6f7d8a, [0, y + 0.04, -0.05])); // carpet
      if (!roof) {
        h.add(P(G_.box(XIN * 2, FH, 0.2), WALL[f % WALL.length], [0, y + FH / 2, BZ]));
        for (let wx = -8.5; wx <= 8.5; wx += 3.4) h.add(P(G_.box(2.2, 1.2, 0.05), 0x182040, [wx, y + 1.75, BZ + 0.12]), P(G_.box(2.4, 0.1, 0.08), 0xd8dde4, [wx, y + 1.12, BZ + 0.14]));
        h.add(P(G_.box(XIN * 2, 0.12, 0.6), 0xeef3ff, [0, y + FH - 0.38, BZ + 0.4]));                           // a strip light
        for (const s of [-1, 1]) h.add(P(G_.box(0.25, FH, 3.0), 0x9aa0a8, [s * XIN, y + FH / 2 + 0.45, 0]), P(G_.box(XOUT - XIN, FH, 0.2), 0x3a3f4a, [s * (XIN + XOUT) / 2, y + FH / 2, BZ]));
      }
    }
    // the roof: a parapet, string lights, the bar
    h.add(P(G_.box(XOUT * 2 + 0.8, 0.6, 0.25), 0x4a4f5a, [0, TOPY + 0.3, BZ]));
    for (let k = 0; k < 26; k++) { const x = -12 + k * 0.96; h.add(P(G_.sph(0.09), [0xff6a2b, 0xffd23a, 0x57d26b, 0x3aa8ff, 0xff6fb5][k % 5], [x, TOPY + 2.4 + Math.sin(k * 0.65) * 0.25, BZ + 0.3])); }
    h.add(P(G_.box(2.6, 1.05, 0.8), 0x6b3a20, [0, TOPY + 0.52, -1.0]), P(G_.box(2.8, 0.1, 0.95), 0x2b1a10, [0, TOPY + 1.08, -1.0]));
    for (let k = 0; k < 5; k++) h.add(P(G_.cyl(0.07, 0.07, 0.34), [0x57d26b, 0xffd23a, 0xff6a2b, 0x9fd8ff, 0xb07cff][k], [-0.9 + k * 0.45, TOPY + 1.3, -1.1]));
    h.add(P(G_.box(2.4, 0.7, 0.1), 0x0e1512, [0, TOPY + 2.0, -1.4]));
    // the lobby: a front desk and the way out
    h.add(P(G_.box(2.4, 2.4, 0.12), 0x0e1512, [0, 1.3, BZ + 0.12]), P(G_.box(2.6, 0.12, 0.2), 0x57d26b, [0, 2.6, BZ + 0.16]));
    // stairs: each flight is steps up a stairwell column, with a rail
    for (let a = 0; a < NF - 1; a++) {
      const steps = 10;
      for (let k = 0; k < steps; k++) { const p = flightPos(a, (k + 0.5) / steps); h.add(P(G_.box(0.34, FH / steps + 0.02, 1.3), k % 2 ? 0x8a8f98 : 0x9aa0a8, [p.x, p.y - FH / steps / 2, -0.8])); }
      const p0 = flightPos(a, 0), p1 = flightPos(a, 1), mid = flightPos(a, 0.5), len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      h.add(P(G_.box(len, 0.07, 0.07), 0xffc24a, [mid.x, mid.y + 0.95, -0.1], { r: [0, 0, Math.atan2(p1.y - p0.y, p1.x - p0.x)] }));
    }
    // shafts: a dark recess on every floor, a frame round each door the car stops at, a number over it
    for (const c of cars) {
      h.add(P(G_.box(c.w + 0.2, NF * FH, 0.2), 0x141820, [c.x, (NF - 1) * FH / 2 + 0.5, BZ + 0.05]));
      for (const f of c.floors) { const y = f * FH; h.add(P(G_.box(0.14, 2.3, 0.3), 0xc9a24a, [c.x - c.w / 2 - 0.07, y + 1.15, 0.5]), P(G_.box(0.14, 2.3, 0.3), 0xc9a24a, [c.x + c.w / 2 + 0.07, y + 1.15, 0.5]), P(G_.box(c.w + 0.28, 0.16, 0.3), 0xc9a24a, [c.x, y + 2.35, 0.5]));
        h.add(P(G_.box(0.55, 0.22, 0.08), c.k === 'express' ? 0xff6a2b : 0xffc24a, [c.x, y + 2.62, 0.5])); }
    }
    // vents: a duct up the back wall, a grate in the ceiling below and one in the floor above
    for (const v of vents) {
      const y0 = v.a * FH + FH - 0.3, y1 = (v.a + 2) * FH;
      const ya = v.a * FH + 0.3, yb = (v.a + 2) * FH + 1.0;                                      // the duct runs up the back wall, past the floor between
      h.add(P(G_.box(1.0, yb - ya, 0.3), 0xb8c4cf, [v.x, (ya + yb) / 2, BZ + 0.22]), P(G_.box(0.7, yb - ya, 0.05), 0x5a6878, [v.x, (ya + yb) / 2, BZ + 0.39]));
      for (let k = 0; k <= 6; k++) h.add(P(G_.box(1.06, 0.06, 0.34), 0x7a8896, [v.x, ya + k * (yb - ya) / 6, BZ + 0.24]));
      for (const [gy, gz] of [[y0 - 0.12, -0.2], [y1 + 0.06, 0.2]]) {                         // grates: one hanging under the ceiling, one in the floor above
        h.add(P(G_.box(GRATE * 2 + 0.1, 0.12, 1.4), 0xffc24a, [v.x, gy, gz]), P(G_.box(GRATE * 2 - 0.1, 0.13, 1.2), 0x1a1f26, [v.x, gy, gz]));
        for (let k = -2; k <= 2; k++) h.add(P(G_.box(0.06, 0.14, 1.22), 0xc8d0d8, [v.x + k * 0.21, gy, gz]));
      }
    }
    // desks and things to jump
    for (const b of furn) {
      const y = b.f * FH, x = b.x;
      if (b.kind === 'desk') h.add(P(G_.box(b.hw * 2, 0.1, 1.0), 0xb08a5a, [x, y + b.h - 0.05, -0.3]), P(G_.box(0.1, b.h, 0.9), 0x6b4a2a, [x - b.hw + 0.1, y + b.h / 2, -0.3]), P(G_.box(0.1, b.h, 0.9), 0x6b4a2a, [x + b.hw - 0.1, y + b.h / 2, -0.3]), P(G_.box(0.6, 0.42, 0.06), 0x1a1d22, [x + 0.2, y + b.h + 0.28, -0.6]), P(G_.box(0.12, 0.2, 0.12), 0x1a1d22, [x + 0.2, y + b.h + 0.1, -0.6]));
      else if (b.kind === 'copier') h.add(P(G_.box(b.hw * 2, b.h, 0.9), 0xd8d8d0, [x, y + b.h / 2, -0.4]), P(G_.box(b.hw * 2 - 0.2, 0.06, 0.6), 0x3a3f48, [x, y + b.h + 0.03, -0.4]), P(G_.box(0.25, 0.1, 0.05), 0x57d26b, [x + 0.25, y + b.h - 0.2, 0.06]));
      else if (b.kind === 'cooler') h.add(P(G_.box(b.hw * 2, b.h - 0.45, 0.5), 0xf0f0f0, [x, y + (b.h - 0.45) / 2, -0.4]), P(G_.cyl(0.24, 0.24, 0.45, 12), 0x7fd3ff, [x, y + b.h - 0.22, -0.4]));
      else if (b.kind === 'plant') h.add(P(G_.cyl(0.3, 0.22, 0.45, 10), 0xc96a3a, [x, y + 0.22, -0.4]), P(G_.sph(0.42), 0x3f9a4a, [x, y + 0.75, -0.4]));
      else h.add(P(G_.box(b.hw * 2, 0.5, 0.7), 0x9aa0a8, [x, y + b.h - 0.35, -0.3]), P(G_.box(0.08, b.h, 0.08), 0x5a6470, [x - b.hw, y + b.h / 2, -0.3]), P(G_.box(0.08, b.h, 0.08), 0x5a6470, [x + b.hw, y + b.h / 2, -0.3]), P(G_.box(b.hw * 1.6, 0.3, 0.5), 0xc9b48a, [x, y + b.h + 0.1, -0.3]));
    }
    scene.add(bake(h, [], { shadows: false })); h.children.forEach(m => { m.receiveShadow = true; });

    // floor names on the back walls, EXIT over the lobby doors, OPEN BAR over the bar: one canvas, one mesh
    {
      const rows = [...names.map((nm, f) => [f === 0 ? 'L' : f === NF - 1 ? 'R' : String(f), nm, f === NF - 1 ? '#FF6A2B' : '#FFC24A']), ['', 'EXIT', '#57D26B'], ['', 'OPEN BAR', '#FF6A2B']], RH = 64;
      const c = document.createElement('canvas'); c.width = 512; c.height = RH * rows.length; const x = c.getContext('2d'); x.textBaseline = 'middle';
      rows.forEach(([no, nm, col], k) => {
        const yy = (k + 0.5) * RH; x.font = '800 40px Oxanium, system-ui, sans-serif';
        if (no) { x.fillStyle = col; x.fillRect(6, yy - 26, 84, 52); x.fillStyle = '#14110A'; x.textAlign = 'center'; x.fillText(no, 48, yy + 2); x.textAlign = 'left'; x.fillStyle = '#F4EFE2'; x.fillText(nm, 106, yy + 2, 400); }
        else { x.textAlign = 'center'; x.fillStyle = col; x.fillText(nm, 256, yy + 2, 500); }
      });
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const geos = [];
      const put = (k, w, px, py, pz) => { const g = new THREE.PlaneGeometry(w, w / 8), uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q), 1 - (k + 1 - uv.getY(q)) / rows.length); g.translate(px, py, pz); geos.push(g); };
      for (let f = 0; f < NF - 1; f++) put(f, 3.2, -8.6, f * FH + FH - 0.85, 0.8); // a sign hung from each ceiling, in front of the ducts and desks, over everyone's heads
      put(NF - 1, 3.4, -8.9, TOPY + 0.9, BZ + 0.3); put(NF, 2.2, 0, 2.15, BZ + 0.2); put(NF + 1, 2.2, 0, TOPY + 2.0, -1.33);
      const m = new THREE.Mesh(keep(mergeGeometries(geos)), keep(new THREE.MeshBasicMaterial({ map: tx, transparent: true }))); geos.forEach(g => g.dispose()); scene.add(m);
    }
    // the finish: a glowing patch on the roof (race up) or by the lobby doors (race down)
    const finMat = keep(new THREE.MeshBasicMaterial({ color: 0xff6a2b, transparent: true, opacity: 0.35, depthWrite: false })), fin = new THREE.Mesh(keep(new THREE.BoxGeometry(FIN * 2, 0.06, 2.2)), finMat); scene.add(fin);

    // ----- the two cars: glass doors on every floor (one instanced draw), a car and a cable each -----
    const doorGeo = keep(new THREE.BoxGeometry(1, 2.2, 0.06)), doorMat = keep(new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.3, depthWrite: false }));
    const ND = cars.reduce((s, c) => s + c.floors.length * 2, 0), doors = new THREE.InstancedMesh(doorGeo, doorMat, ND); doors.frustumCulled = false; scene.add(doors);
    cars.forEach(c => { c.open = c.floors.map(() => 0); });
    const cableMat = keep(new THREE.MeshStandardMaterial({ color: 0x2a2a2a }));
    for (const c of cars) {
      const g = new THREE.Group(), w = c.w, gold = c.k === 'express' ? 0xff6a2b : 0xffc24a;
      g.add(P(G_.box(w, 0.12, 1.5), 0x3a2a20, [0, 0.06, -0.7]), P(G_.box(w, 0.12, 1.5), 0x2a2a30, [0, 2.4, -0.7]), P(G_.box(w, 2.4, 0.08), 0x6a5a48, [0, 1.2, -1.42]));
      for (const s of [-1, 1]) g.add(P(G_.box(0.08, 2.4, 1.5), 0x8a7a68, [s * (w / 2 - 0.04), 1.2, -0.7]));
      g.add(P(G_.box(w - 0.2, 0.06, 0.06), gold, [0, 1.0, -1.36]), P(G_.box(w * 0.7, 0.05, 1.1), 0xfff3c8, [0, 2.33, -0.7]));
      bake(g, [], { shadows: false }); scene.add(g); c.mesh = g;
      c.cable = new THREE.Mesh(keep(new THREE.BoxGeometry(0.05, 1, 0.05)), cableMat); scene.add(c.cable);
    }

    // ----- the racers -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); ch.root.scale.setScalar(SC); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.1 }); tag.position.y = ch.height + 0.7; ch.root.add(tag);
      return { seat, ch, tag, i, head: ch.height * SC, st: 'walk', fl: 0, x: 0, y: 0, vx: 0, vy: 0, kx: 0, ground: true, face: PI / 2, z: LANE[i % LANE.length], a: 0, t: 0, car: null, vent: null, stuck: 0, wig: 0, done: false, place: 0, wins: 0, lasts: 0, wait: 0, shoveCd: 0, scr: '', msgT: 0, plan: null, planT: 0, lx: 0, chk: 0, idle: 0, bt: Math.random() };
    });
    const posOf = f => f.st === 'stairs' ? flightPos(f.a, f.t) : f.st === 'car' ? { x: f.car.x, y: f.car.y * FH } : f.st === 'vent' ? { x: f.vent.x, y: f.vent.a * FH + 0.6 + f.t * (2 * FH) } : { x: f.x, y: f.fl * FH + f.y };

    // ----- the HUD: a brass floor indicator, a button panel with everyone on it, the finish board -----
    hud.insertAdjacentHTML('beforeend', `<div class="ind"><b>ELEVATOR</b><span class="race"></span></div>
      <div class="panel">${names.map((nm, f) => `<div class="fb" style="bottom:${(f + 0.5) / NF * 100}%"><u>${f === 0 ? 'L' : f === NF - 1 ? 'R' : f}</u></div>`).join('')}${F.map(f => `<i style="--pc:${ctx.color(f.seat)}"></i>`).join('')}</div>
      <div class="board"></div><div class="clock"></div><div class="title"></div>${F.map(f => `<div class="off" style="--pc:${ctx.color(f.seat)}"><b></b><span></span></div>`).join('')}`);
    const el = { offs: [...hud.querySelectorAll('.off')], race: hud.querySelector('.race'), btns: [...hud.querySelectorAll('.panel .fb')], dots: [...hud.querySelectorAll('.panel i')], board: hud.querySelector('.board'), clock: hud.querySelector('.clock'), title: hud.querySelector('.title') };
    el.offs.forEach((e, i) => { e.lastElementChild.textContent = F[i].seat.name; e.side = -1; });
    // a racer the camera leaves out: their name at the top or the bottom edge of the TV, under them or over them, pointing their way
    const OV = new THREE.Vector3(), rows = [[], []];
    function offTags(play, use) {
      camera.updateMatrixWorld(); rows[0].length = rows[1].length = 0;
      F.forEach((f, i) => {
        const e = el.offs[i]; let side = -1;
        if (play && !f.done) { OV.copy(f.ch.root.position); OV.y += f.head * 0.5; OV.project(camera); if (OV.y > 1 - 2 * (1 - use) + 0.05) side = 0; else if (OV.y < -1.02) side = 1; if (side >= 0) rows[side].push({ e, x: OV.x * 0.5 + 0.5 }); }
        if (e.side !== side) { e.side = side; e.className = side < 0 ? 'off' : side ? 'off on down' : 'off on up'; }
      });
      rows.forEach((row, side) => { // side by side, never on top of each other, clear of the floor panel, the finish board and the clock
        row.sort((a, b) => a.x - b.x); let x = 0;
        for (const o of row) o.x = x = Math.max(o.x, 0.14, x + 0.1);
        let lim = side ? 0.7 : 0.8; for (let k = row.length - 1; k >= 0; k--, lim -= 0.1) row[k].x = Math.min(row[k].x, lim);
        for (const o of row) { const l = (o.x * 100).toFixed(1) + '%'; if (o.e.style.left !== l) o.e.style.left = l; }
      });
    }
    let titleT = 0; function title(a, b = '', secs = 1.8) { el.title.innerHTML = a + (b ? `<small>${b}</small>` : ''); el.title.classList.remove('on'); void el.title.offsetWidth; el.title.classList.add('on'); titleT = secs; }
    const ding = (hi = 1) => { ctx.tone({ type: 'sine', f0: 1320 * hi, f1: 1320 * hi, dur: 0.12, vol: 0.05 }); setTimeout(() => ctx.tone({ type: 'sine', f0: 1050 * hi, f1: 1050 * hi, dur: 0.22, vol: 0.05 }), 130); };

    let T = 0, phase = 'intro', pt = ctx.test ? 1 : 3.6, race = 0, dir = 1, rt = 0, lastT = -1, order = [], camY = 4, camD = 40, camMid = 0, shake = 0, held = false;
    const races = [];
    const G = { scene, camera, done: false, results: [], headline: '', F, cars, vents, furn, NF, tower, posOf, get phase() { return phase; }, get race() { return race; }, get dir() { return dir; }, get order() { return order; }, get lastT() { return lastT; }, get rt() { return rt; } };
    G.hold = on => { held = !!on; }; // (tests: the race's clock stands still while they look; a slow TV ran its 25 test seconds out halfway)
    const goal = () => dir > 0 ? NF - 1 : 0;

    function screen(f, key) {
      if (f.scr === key) return; f.scr = key;
      if (key === 'walk') ctx.screen(f.seat, { kind: 'stick', hint: 'Run · push UP or DOWN at stairs, doors, vents', buttons: [{ label: 'JUMP', sub: 'over the desks' }] });
      else if (key === 'car') ctx.screen(f.seat, { kind: 'stick', hint: 'UP or DOWN rides · sideways gets out', buttons: [{ label: 'JUMP', sub: 'rock the car: it stalls' }] });
      else if (key === 'vent') ctx.screen(f.seat, { kind: 'stick', hint: 'Crawling…', buttons: [{ label: 'WIGGLE', sub: 'tap fast if you get stuck' }] });
      else if (key === 'stairs') ctx.screen(f.seat, { kind: 'stick', hint: 'Hold UP or DOWN to climb', buttons: [{ label: 'JUMP', sub: 'not on the stairs' }] });
      else if (key === 'done') ctx.screen(f.seat, { kind: 'wait', title: f.place === 1 ? 'FIRST!' : `${f.place}${['', 'st', 'nd', 'rd'][f.place] || 'th'}`, body: dir > 0 ? 'You made it to the bar.' : 'You made it out.' });
    }
    const say = (f, msg, secs = 1.4) => { if (f.seat.bot || f.msgT > 0) return; f.msgT = secs; ctx.status(f.seat, { msg }); };

    function startRace() { // up, down, then up again for the after-party
      race++; dir = race % 2 ? 1 : -1; rt = 0; lastT = -1; order = []; const fl = dir > 0 ? 0 : NF - 1;
      el.race.textContent = `RACE ${race} OF ${RACES} · ${dir > 0 ? 'UP TO THE ROOF BAR' : 'DOWN AND OUT THE LOBBY'}`;
      fin.position.set(0, (dir > 0 ? NF - 1 : 0) * FH + 0.05, 0.1); finMat.color.set(dir > 0 ? 0xff6a2b : 0x57d26b);
      for (const v of vents) v.by = null;
      for (const c of cars) { c.riders = []; c.calls.clear(); c.y = dir > 0 ? c.floors[c.floors.length - 1] : c.floors[0]; c.state = 'open'; c.t = 0; c.stall = 0; c.dir = 0; } // the cars start at the far end
      F.forEach((f, i) => {
        Object.assign(f, { st: 'walk', fl, x: (dir > 0 ? -2 : 2) + (i - 3) * 1.15 * dir, y: 0, vx: 0, vy: 0, kx: 0, ground: true, car: null, vent: null, done: false, place: 0, plan: null, idle: 0, face: PI / 2 * (dir > 0 ? -1 : 1) });
        f.ch.root.visible = true; f.scr = ''; screen(f, 'walk'); ctx.status(f.seat, { msg: dir > 0 ? 'GO UP!' : 'GET OUT!' });
      });
      title(dir < 0 ? 'SECURITY! EVERYBODY OUT' : race > 1 ? 'AFTER-PARTY ON THE ROOF' : 'THE BAR IS ON THE ROOF', dir > 0 ? `${NF - 1} floors up` : 'down to the lobby doors', 2.2);
    }
    function finish(f) {
      f.done = true; order.push(f); f.place = order.length; f.st = 'done'; f.ch.st.move = 'cheer'; screen(f, 'done'); ctx.vibrate(f.seat, 200);
      if (f.place === 1) { lastT = LAST; title(`${f.seat.name} ${dir > 0 ? 'made it to the bar' : 'is out'}`, `${LAST | 0} seconds till last call`, 2); ctx.sfx('ding'); ding(1.2); }
      else ctx.tone({ type: 'triangle', f0: 600, f1: 900, dur: 0.12, vol: 0.05 });
      if (order.length === n) endRace();
    }
    function endRace() {
      phase = 'between'; pt = ctx.test ? 1.2 : 4;
      races.push({ order: order.map(f => f.seat.uid) });
      const left = F.filter(f => !f.done), last = left.length ? left : order.length > 1 ? [order[order.length - 1]] : [];
      if (order[0]) order[0].wins++; for (const f of last) f.lasts++;
      title(order[0] ? `${order[0].seat.name} wins race ${race}` : 'Nobody made it', last.length ? `${last.map(f => f.seat.name).join(', ')} drink${last.length > 1 ? '' : 's'}` : '', pt);
      for (const f of F) { if (f.car) { f.car.riders = f.car.riders.filter(o => o !== f); f.car = null; } if (f.vent) { f.vent.by = null; f.vent = null; } if (!f.done) { f.st = 'walk'; ctx.screen(f.seat, { kind: 'wait', title: 'Too slow', body: 'Still in the building. Drink 1.' }); f.scr = 'wait'; } }
    }
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.6;
      const tl = tally(F.map(f => f.seat.uid), races), top = Math.max(...F.map(f => f.wins)), champs = F.filter(f => f.wins === top && top > 0);
      G.results = F.map(f => { const t = tl[f.seat.uid]; return { id: f.seat.uid, take: t.take, give: t.give, win: champs.includes(f), note: t.wins ? `Won ${t.wins} race${t.wins > 1 ? 's' : ''}` : t.lasts ? `Last ${t.lasts}x` : 'Made it' }; });
      G.headline = champs.length ? `${champs.map(f => f.seat.name).join(' & ')} ${champs.length > 1 ? 'own' : 'owns'} the building` : 'Nobody got out of the building';
      title(G.headline, 'the bar is closed', pt);
    }

    // ----- moving through the tower -----
    const blockAt = (fl, x) => furn.find(b => b.f === fl && Math.abs(x - b.x) < b.hw + R);
    const groundAt = (fl, x, y) => { let g = 0; for (const b of furn) if (b.f === fl && Math.abs(x - b.x) < b.hw + 0.1 && b.h <= y + 0.3) g = Math.max(g, b.h); return g; };
    const doorAt = (fl, x) => cars.find(c => c.floors.includes(fl) && Math.abs(x - c.x) < DOOR);
    const ventUp = (fl, x) => vents.find(v => v.a === fl && Math.abs(x - v.x) < GRATE);
    const ventDown = (fl, x) => vents.find(v => v.a + 2 === fl && Math.abs(x - v.x) < GRATE);
    function board(f, c) {
      f.st = 'car'; f.car = c; c.riders.push(f); f.ch.st.move = 'stand'; screen(f, 'car'); ctx.tone({ type: 'sine', f0: 880, f1: 880, dur: 0.06, vol: 0.04 });
    }
    function leaveCar(f, side) {
      const c = f.car; c.riders = c.riders.filter(o => o !== f); f.car = null; f.st = 'walk'; f.fl = Math.round(c.y); f.x = c.x + side * (DOOR + 0.25); f.y = 0; f.vy = 0; f.vx = side * 2; f.face = side * PI / 2; screen(f, 'walk');
    }
    function enterVent(f, v, up) {
      v.by = f; f.st = 'vent'; f.vent = v; f.t = up ? 0 : 1; f.a = up ? 1 : -1; f.stuck = Math.random() < STUCK ? 0.35 + Math.random() * 0.3 : -1; f.wig = 0; f.x = v.x; screen(f, 'vent');
      ctx.noise({ dur: 0.2, vol: 0.06, f: 1200 });
    }
    function stepWalker(f, c, dt) {
      const play = phase === 'play'; let sx = c.x, sy = c.y;
      if (!play) sx = sy = 0;
      f.vx += (sx * SPEED - f.vx) * Math.min(1, dt * (f.ground ? 12 : 5));
      if (c.jump && f.ground && play) { f.vy = JUMP; f.ground = false; ctx.tone({ type: 'square', f0: 380, f1: 620, dur: 0.07, vol: 0.035 }); }
      if (Math.abs(f.vx) > 0.4) f.face = Math.sign(f.vx) * PI / 2;
      const steps = Math.ceil(dt / 0.017), hh = dt / steps;
      for (let k = 0; k < steps; k++) {
        const nx = Math.max(-XOUT + 0.2, Math.min(XOUT - 0.2, f.x + (f.vx + f.kx) * hh)), b = blockAt(f.fl, nx);
        if (b && f.y < b.h - 0.3) { f.x = b.x + Math.sign(f.x - b.x || 1) * (b.hw + R); f.vx = 0; f.kx = 0; } else f.x = nx;
        f.vy -= GRAV * hh; f.y += f.vy * hh; const g = groundAt(f.fl, f.x, f.y);
        if (f.y <= g) { f.y = g; f.vy = 0; f.ground = true; } else if (f.ground && f.vy <= 0 && f.y - g < 0.35) { f.y = g; f.vy = 0; } else f.ground = false;
        if (f.y > FH - 1.85) { f.y = FH - 1.85; if (f.vy > 0) f.vy = 0; }
      }
      f.kx *= Math.exp(-dt * 6); f.shoveCd -= dt;
      f.ch.st.move = !f.ground ? 'air' : Math.abs(f.vx) > 0.5 ? 'run' : 'stand';
      if (!play) return;
      // the finish
      if (f.fl === goal() && Math.abs(f.x) < FIN && f.ground) return finish(f);
      // push up or down: stairs, an elevator door, a vent grate
      const push = sy > 0.55 ? 1 : sy < -0.55 ? -1 : 0, ax = Math.abs(f.x);
      const dc = doorAt(f.fl, f.x);
      if (dc) {
        const here = dc.state === 'open' && Math.abs(dc.y - f.fl) < 1e-3;
        if (push && here) { if (dc.riders.length < dc.cap) return board(f, dc); say(f, 'FULL'); }
        else if (push || (Math.abs(f.vx) < 0.4 && (f.idle += dt) > 0.5)) { if (!here) { if (!dc.calls.has(f.fl)) ctx.tone({ type: 'sine', f0: 660, f1: 660, dur: 0.05, vol: 0.03 }); call(dc, f.fl); say(f, `${dc.name} CALLED`); } }
        if (Math.abs(f.vx) >= 0.4) f.idle = 0;
      } else f.idle = 0;
      if (push && ax > XIN - 0.2) {
        const s = Math.sign(f.x);
        if (push > 0 && f.fl < NF - 1 && flightSide(f.fl) === s) { f.st = 'stairs'; f.a = f.fl; f.t = 0; screen(f, 'stairs'); return; }
        if (push < 0 && f.fl > 0 && flightSide(f.fl - 1) === s) { f.st = 'stairs'; f.a = f.fl - 1; f.t = 1; screen(f, 'stairs'); return; }
        say(f, push > 0 ? 'Stairs up are on the other side' : 'Stairs down are on the other side');
      }
      const vu = push > 0 && ventUp(f.fl, f.x), vd = push < 0 && ventDown(f.fl, f.x), v = vu || vd;
      if (v) { if (v.by) say(f, 'Somebody is in that vent'); else return enterVent(f, v, !!vu); }
    }

    // ----- bots: pick the quickest-looking way on each floor, walk to it, push -----
    function botPlan(f) {
      const fl = f.fl, opts = [], k = 0.8 + (f.bt * 0.5);
      const sd = dir > 0 ? flightSide(fl) : flightSide(fl - 1), sx = sd * (dir > 0 ? XIN + 0.1 : XOUT - 0.4);
      opts.push({ k: 'stairs', x: sx, push: dir, cost: Math.abs(f.x - sx) / SPEED + STAIR_T });
      for (const v of vents) if ((dir > 0 ? v.a === fl : v.a + 2 === fl) && !v.by) opts.push({ k: 'vent', v, x: v.x, push: dir, cost: (Math.abs(f.x - v.x) / SPEED + VENT_T + STUCK * 2) / 2 * k });
      for (const c of cars) if (c.floors.includes(fl)) {
        const end = dir > 0 ? c.floors[c.floors.length - 1] : c.floors[0], gain = Math.abs(end - fl); if (!gain) continue;
        const q = F.filter(o => o !== f && o.st === 'walk' && o.fl === fl && o.plan && o.plan.car === c).length, wait = Math.abs(c.y - fl) / c.speed + (c.riders.length ? 3 : 1) + Math.max(0, q + c.riders.length + 1 - c.cap) * 12;
        opts.push({ k: 'car', car: c, x: c.x + (f.i % 3 - 1) * 0.3, push: dir, cost: (Math.abs(f.x - c.x) / SPEED + wait + gain / c.speed + 1.2) / gain * (1.3 - f.bt * 0.5) });
      }
      opts.sort((a, b) => a.cost - b.cost); return opts[0];
    }
    function botCtl(f) {
      const c = { x: 0, y: 0, jump: false }; if (phase !== 'play') return c;
      if (f.st === 'stairs') { c.y = dir; return c; }
      if (f.st === 'vent') { c.jump = f.stuck === -2 && Math.random() < 0.06; return c; }
      if (f.st === 'car') {
        const car = f.car, end = dir > 0 ? car.floors[car.floors.length - 1] : car.floors[0];
        if (car.state === 'open' && Math.abs(car.y - end) < 1e-3) { c.x = car.x < 0 ? 1 : -1; return c; }
        if (car.state === 'open' && car.t > 3 + f.bt * 2) { c.x = f.i % 2 ? 1 : -1; return c; } // tired of waiting: get out
        c.y = dir; return c;
      }
      if (f.fl === goal()) c.x = Math.max(-1, Math.min(1, -f.x * 2));
      else {
        if (!f.plan || f.plan.fl !== f.fl || (f.planT -= 1 / 60) <= 0 || (f.plan.v && f.plan.v.by)) { f.plan = botPlan(f); f.plan.fl = f.fl; f.planT = 3 + f.bt * 2; }
        const p = f.plan, dx = p.x - f.x;
        if (Math.abs(dx) > 0.3) c.x = Math.max(-1, Math.min(1, dx * 2)); else c.y = p.push;
        if (p.k === 'car' && Math.abs(dx) < 0.6) { c.y = (p.car.state === 'open' && Math.abs(p.car.y - f.fl) < 1e-3) ? p.push : 0; if (Math.abs(dx) <= 0.3) c.x = 0; }
      }
      const ahead = f.x + Math.sign(c.x) * 0.9, b = blockAt(f.fl, ahead); if (b && f.ground && b.h - f.y > 0.1 && Math.abs(c.x) > 0.2) c.jump = true;
      if ((f.chk -= 1) <= 0) { f.chk = 40; if (Math.abs(f.x - f.lx) < 0.2 && Math.abs(c.x) > 0.2 && f.ground) c.jump = true; f.lx = f.x; }
      return c;
    }

    G.update = dt => {
      T += dt; if ((titleT -= dt) <= 0) el.title.classList.remove('on');
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'play'; startRace(); ctx.banner('GO!', '', 0.9); ctx.sfx('ding'); } }
      else if (phase === 'between') { if ((pt -= dt) <= 0) { if (race < RACES) { phase = 'play'; startRace(); ctx.banner(`RACE ${race}`, dir > 0 ? 'UP' : 'DOWN', 1.1); } else end(); } }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const play = phase === 'play';
      if (play) { rt += held ? 0 : dt; if (lastT > 0 && (lastT -= dt) <= 0) { lastT = 0; title('LAST CALL', 'the bar is closed', 1.4); endRace(); } else if (rt > TCAP) endRace(); }

      // the cars
      for (const c of cars) {
        const vote = voteOf(c.riders.map(f => { const k = f.seat.bot ? botCtl(f) : ctx.ctl(f.seat); f._c = k; return play ? k.y : 0; }));
        const was = c.state, ev = stepCar(c, dt, vote);
        if (ev === 'open') { ding(c.k === 'express' ? 0.8 : 1); }
        if (was === 'open' && c.state === 'closing') ctx.noise({ dur: 0.25, vol: 0.03, f: 900 });
        c.floors.forEach((fl, k) => { const want = c.state === 'open' && Math.abs(c.y - fl) < 1e-3 ? 1 : 0; c.open[k] += (want - c.open[k]) * Math.min(1, dt * (want ? 6 : 9)); });
      }

      for (const f of F) {
        f.msgT -= dt; if (f.done) { f.ch.st.move = 'cheer'; continue; }
        const raw = f._c && f.st === 'car' ? f._c : f.seat.bot ? botCtl(f) : ctx.ctl(f.seat); f._c = null;
        const c = f.seat.bot ? raw : { x: raw.x, y: raw.y, jump: raw.pressed(0) };
        if (f.st === 'walk') { stepWalker(f, c, dt); if (f.st === 'walk' && !f.seat.bot && phase === 'play') screen(f, 'walk'); }
        else if (f.st === 'stairs') {
          const push = c.y > 0.4 ? 1 : c.y < -0.4 ? -1 : 0; if (play) f.t += push * dt / STAIR_T; f.ch.st.move = push ? 'run' : 'stand'; f.face = push ? (flightSide(f.a) * (push > 0 ? 1 : -1)) * PI / 2 : 0;
          if (f.t >= 1) { f.st = 'walk'; f.fl = f.a + 1; f.x = flightSide(f.a) * (XOUT - 0.3); f.y = 0; f.vx = -flightSide(f.a) * 2; screen(f, 'walk'); }
          else if (f.t <= 0) { f.st = 'walk'; f.fl = f.a; f.x = flightSide(f.a) * (XIN + 0.1); f.y = 0; f.vx = -flightSide(f.a) * 2; screen(f, 'walk'); }
        }
        else if (f.st === 'car') {
          const car = f.car; f.ch.st.move = car.stall > 0 ? 'panic' : 'stand'; f.face = 0;
          if (play && c.jump && car.state === 'moving' && car.stall <= 0) { car.stall = 1.2; shake = 0.3; ctx.noise({ dur: 0.4, vol: 0.1, f: 160 }); for (const o of car.riders) { ctx.vibrate(o.seat, 120); say(o, `${f.seat.name} rocked the car!`); } }
          if (car.state === 'open' && Math.abs(c.x) > 0.6 && Math.abs(c.y) < 0.5) leaveCar(f, Math.sign(c.x));
        }
        else if (f.st === 'vent') {
          const v = f.vent; f.ch.st.move = 'air'; f.face = PI;
          if (f.stuck === -2) { if (c.jump) { f.wig++; shake = Math.max(shake, 0.06); ctx.tone({ type: 'square', f0: 200, f1: 260, dur: 0.05, vol: 0.03 }); if (f.wig >= 5) { f.stuck = -1; say(f, 'FREE'); } } }
          else if (play) {
            const nt = f.t + f.a * dt / VENT_T; // two floors in VENT_T
            if (f.stuck >= 0 && (f.a > 0 ? nt >= f.stuck : nt <= 1 - f.stuck)) { f.t = f.a > 0 ? f.stuck : 1 - f.stuck; f.stuck = -2; f.wig = 0; say(f, 'STUCK! TAP WIGGLE', 2); ctx.vibrate(f.seat, 300); ctx.noise({ dur: 0.3, vol: 0.08, f: 300 }); if (!f.seat.bot) title(`${f.seat.name} is stuck in a vent`, 'tap WIGGLE', 1.4); }
            else f.t = nt;
            if (f.t >= 1 || f.t <= 0) { const up = f.t >= 1; v.by = null; f.vent = null; f.st = 'walk'; f.fl = v.a + (up ? 2 : 0); f.x = v.x; f.y = 0; f.vy = up ? 3.5 : 0; f.ground = !up; screen(f, 'walk'); ctx.noise({ dur: 0.15, vol: 0.06, f: 1400 }); }
          }
        }
      }
      // running into someone knocks them along
      if (play) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = F[i], b = F[j]; if (a.st !== 'walk' || b.st !== 'walk' || a.fl !== b.fl || Math.abs(a.y - b.y) > 0.8) continue; const dx = b.x - a.x;
        if (Math.abs(dx) < R * 2) for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) { const into = p.vx * Math.sign(dx || s) * s; if (into > 3.6 && Math.abs(p.vx) > Math.abs(q.vx) + 2 && p.shoveCd <= 0) { p.shoveCd = 0.7; q.kx += Math.sign(dx || s) * s * 6; if (q.ground) { q.vy = 3; q.ground = false; } ctx.vibrate(q.seat, 60); ctx.sfx('thud', 0.3, 1.4); } }
      }

      // place everyone
      for (const f of F) {
        const p = posOf(f), r = f.ch.root;
        if (f.st === 'car') { const k = f.car.riders.indexOf(f), m = f.car.riders.length; r.position.set(f.car.x + (k - (m - 1) / 2) * Math.min(0.6, (f.car.w - 0.6) / Math.max(1, m - 1)), f.car.y * FH + 0.12, -0.75); }
        else if (f.st === 'vent') r.position.set(p.x, p.y, -1.0);
        else if (f.st === 'stairs') r.position.set(p.x, p.y, -0.6);
        else r.position.set(p.x, p.y, f.done ? -0.2 + f.place * 0.08 : f.z);
        r.rotation.y = f.face; f.ch.update(T, dt);
      }
      // cars, cables, doors
      let di = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v3 = new THREE.Vector3();
      for (const c of cars) {
        const jig = c.stall > 0 ? Math.sin(T * 60) * 0.05 : 0; c.mesh.position.set(c.x + jig, c.y * FH, 0); const top = (NF - 1) * FH + 3.2, cy = c.y * FH + 2.5;
        c.cable.position.set(c.x, (top + cy) / 2, -0.7); c.cable.scale.y = Math.max(0.01, top - cy);
        c.floors.forEach((fl, k) => { const o = c.open[k], pw = c.w / 2; for (const s of [-1, 1]) { v3.set(c.x + s * (pw / 2 + o * pw * 0.9), fl * FH + 1.1, 0.12); sc.set(pw, 1, 1); doors.setMatrixAt(di++, m4.compose(v3, q, sc)); } });
      }
      doors.instanceMatrix.needsUpdate = true;
      fin.material.opacity = 0.25 + Math.sin(T * 5) * 0.12;

      // camera: as close as the tower's width lets it, on the biggest bunch still racing (a tie stays with the bunch it is on), and
      // the goal too when it fits. Whoever that leaves out shows at the edge of the TV (offTags). It used to pull back until
      // everyone fitted: one racer on the roof and the rest in the lobby was the whole tower, with everyone in it a dot.
      const asp = camera.aspect || 16 / 9, tn = Math.tan(camera.fov * PI / 360), USE = 0.8; // the HUD takes the top fifth
      const full = (NF * FH + 3) / 2 / tn / USE, D = Math.min(full, Math.max((XOUT + 1.4) / (tn * asp) / 0.84, 20)), visH = D * tn * 2, SPAN = visH * USE - 3.2;
      const live = F.filter(f => !f.done), ys = (live.length ? live : F).map(f => posOf(f).y).sort((a, b) => a - b);
      let lo = ys[0], hi = ys[0], best = -1;
      for (let i = 0, j = 0; i < ys.length; i++) { while (j + 1 < ys.length && ys[j + 1] - ys[i] <= SPAN) j++; const sc = j - i + 1 - Math.min(0.9, Math.abs((ys[i] + ys[j]) / 2 - camMid) / 1000); if (sc > best) { best = sc; lo = ys[i]; hi = ys[j]; } }
      if (play && live.length) { const gy = goal() * FH; if ((order.length || Math.abs(gy - (dir > 0 ? hi : lo)) < FH * 2.5) && Math.max(hi, gy) - Math.min(lo, gy) <= SPAN) { lo = Math.min(lo, gy); hi = Math.max(hi, gy); } }
      camMid = (lo + hi) / 2; lo -= 0.6; hi += 2.6;
      camD += (D - camD) * Math.min(1, dt * 2); camY += (Math.max((lo + hi) / 2 + visH * (1 - USE) / 2, visH / 2 - 2.4) - camY) * Math.min(1, dt * 2.5); // (never more than a strip of street under the lobby)
      scene.fog.near = camD + 25; scene.fog.far = camD + 110;
      shake = Math.max(0, shake - dt);
      const cx = -camD * tn * asp * 0.07; camera.position.set(cx + Math.sin(T * 50) * shake * 0.3, camY + 0.8 + Math.cos(T * 47) * shake * 0.2, camD); camera.lookAt(cx, camY, 0);
      sun.position.set(6, camY + 12, 20); sun.target.position.set(0, camY, 0); const ss = camD * tn * 1.15; Object.assign(sun.shadow.camera, { left: -ss * asp, right: ss * asp, top: ss, bottom: -ss }); sun.shadow.camera.updateProjectionMatrix();
      const ts = Math.max(1, camD / 30); for (const f of F) f.tag.scale.set(1.6 * 1.1 * ts, 0.4 * 1.1 * ts, 1);
      offTags(play, USE);

      // the HUD
      const on = new Array(NF).fill(0); F.forEach((f, i) => { const y = posOf(f).y / FH; el.dots[i].style.bottom = (Math.max(0, Math.min(NF - 1, y)) + 0.5) / NF * 100 + '%'; el.dots[i].style.left = 30 + (i % 4) * 14 + '%'; el.dots[i].classList.toggle('done', f.done); if (!f.done) on[Math.max(0, Math.min(NF - 1, Math.round(y)))]++; });
      el.btns.forEach((b, k) => { b.classList.toggle('lit', on[k] > 0); b.classList.toggle('goal', play && k === goal()); });
      el.board.innerHTML = order.map(f => `<p style="--pc:${ctx.color(f.seat)}"><u>${f.place}</u>${f.seat.name}</p>`).join('');
      el.clock.textContent = play ? (lastT > 0 ? `LAST CALL ${Math.ceil(lastT)}` : `${Math.floor(rt / 60)}:${String(Math.floor(rt % 60)).padStart(2, '0')}`) : '';
      el.clock.classList.toggle('hot', lastT > 0);
    };
    G.dispose = () => {
      for (const f of F) f.ch.dispose();
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose();
    };
    return G;
  },
};
