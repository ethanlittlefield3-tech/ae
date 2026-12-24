// ---------- BAD TRIP: one friend is the TRIP SITTER, everyone else is tripping ----------
// The crew walks a hallway that breathes, each in their own first-person view on the TV. The TV lies to them: floor
// that is really a hole, a hole that is really floor, a pillar that is not drawn, the real door bricked up and two
// painted-on doors that look open. The sitter's phone shows the truth as a little map, and the sitter talks the crew
// to the exit, out loud. The sitter can also FLASH the truth onto the TV for a moment, or yell HOLD IT, which stops
// everybody where they stand. Every few seconds the walls move (a new lie), and every trip is another universe with a
// new sitter. Friends look like lizards. Every square has a name
// (C4) painted on the floor and printed on the sitter's map, where the friends are dots that move. Out is points; the worst friend of each trip drinks.
// The camera only ever looks where a friend walks: it never rolls, sways or shakes, the hallway does (badtrip-art.js).
// Each view is drawn by its own camera after the shell's (empty) scene. No physics engine: tiles.
import * as THREE from 'three';
import { rng, shuffle } from '../rng.js';
import { COLS, NZ, START, F, H, W, D, P, X, LETTERS, squareName, doorRow, roomOf, realDoor, makeHall, makeLie, truthView, phoneMap, mapRows, scoreTrip } from './badtrip-logic.js';
import { S, CEIL, WORLDS, SOBER, makeHallArt } from './badtrip-art.js';
import { glowTex } from '../dress.js';

const PI = Math.PI, EYE = 1.5, RAD = 0.32, WALK = 3.3, TIP = 0.4, FALL_T = 1.0, BONK_CD = 0.8, SWELL = 0.45;
const HFOV = 96 * PI / 180, FLASH_T = 1.7, HOLD_T = 1.5, CHARGES = 2;
const xOf = c => (c - (COLS - 1) / 2) * S, zOf = r => -r * S;
const colAt = x => Math.round(x / S + (COLS - 1) / 2), rowAt = z => Math.round(-z / S);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const KIND = { [F]: 'floor', [H]: 'hole', [W]: 'wall', [P]: 'wall', [D]: 'door', [X]: 'exit' };
// the sitter's map: a square's colour, its word and the word's colour
const PAL = { '.': ['#d9cfe6', ''], o: ['#2a0a12', '✕', '#ff4a5e'], '#': ['#5b4a6e', ''], D: ['#ffc83a', 'DOOR', '#2a1a00'], X: ['#4fe08a', 'EXIT', '#06240f'] };

const SAY = {
  fall: n => [`${n} FELL THROUGH THE FLOOR`, `${n} TRUSTED THE CARPET`, `THE FLOOR ATE ${n}`, `${n} IS IN THE BASEMENT NOW`],
  bonk: n => [`${n} WALKED INTO A WALL`, `${n} TRIED THE PAINTED DOOR`, `BONK. ${n}.`, `${n} HIT SOMETHING INVISIBLE`],
  out: n => [`${n} GOT OUT`, `${n} FOUND THE DOOR`, `${n} IS FREE`],
  shift: ['THE WALLS MOVED', 'THE HALLWAY SHIFTED', 'EVERYTHING JUST CHANGED', 'IT IS BREATHING AGAIN'],
};

export default {
  id: 'badtrip', title: 'BAD TRIP', color: '#C77DFF', phoneBg: '#160B22', music: 'surgeon', musicVol: 0.4,
  tagline: 'The TV is lying to you. One friend is sober. Listen to them.',
  tags: ['First person', 'One sober sitter', 'A new universe each trip'],
  story: 'Somebody spiked the punch. Everybody drank it except one friend, who is now the TRIP SITTER. The hallway out of this party breathes, the floor has holes that are not there and floor where there are holes, and all your friends are lizards. The sitter\'s phone shows what is real. Do what the sitter says.',
  how: ['Everyone but the TRIP SITTER walks the hallway in their own first-person view. Find the real door at the end.', 'The TV lies: floor can be a hole, a hole can be floor, a door can be painted on, a wall can be the way through.', 'The sitter\'s phone shows the truth. Sitter: talk them through it. FLASH shows the truth on the TV for a moment, HOLD IT freezes everybody.', 'Hold TIPTOE to walk slowly: you cannot fall, but the clock keeps going. Every trip is a new universe and a new sitter.'],
  phone: 'Tripping: stick walks (up is forward), hold TIPTOE to creep.\nSitter: the real map, FLASH and HOLD IT. Talk!',
  drinks: 'The worst friend of every trip drinks 1, and so does everyone who never got out. A sitter who gets the whole crew out hands out 1; one who gets nobody out drinks 1. Most points hands out 2.',
  wins: 'Most points: out is 3, first out 2 more, second out 1 more. The sitter gets a point for every friend they get out.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const TRIPS = n === 1 ? 2 : clamp(ctx.opt('bttrips', 5), 1, n), LIMIT = Math.max(10, ctx.opt('bttime', 40)), SHIFT = Math.max(4, ctx.opt('btshift', 11)), INTRO = TEST ? 1 : 3.5, AFTER = TEST ? 1.2 : 3.6;
    const own = [], keep = o => { own.push(o); return o; };

    // ===== the world every view looks at =====
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10); // what the shell draws: nothing
    const world = new THREE.Scene(); world.background = new THREE.Color(0x000000); world.fog = new THREE.Fog(0x000000, 7, 32);
    const art = makeHallArt({ keep, scene: world, n });
    // floaters: motes, bubbles, embers or stars, by universe
    const NP = 150, ppos = new Float32Array(NP * 3), pseed = new Float32Array(NP);
    for (let i = 0; i < NP; i++) { ppos[i * 3] = (Math.random() - 0.5) * (COLS * S + 2); ppos[i * 3 + 1] = Math.random() * CEIL; ppos[i * 3 + 2] = 4 - Math.random() * (NZ * S + 8); pseed[i] = Math.random() * 9; }
    const pgeo = keep(new THREE.BufferGeometry()); pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3).setUsage(THREE.DynamicDrawUsage));
    const pmat = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 0.11, map: glowTex(keep), transparent: true, opacity: 0.8, depthWrite: false })), motes = new THREE.Points(pgeo, pmat); motes.frustumCulled = false; world.add(motes);
    const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _cc = new THREE.Color();

    // ===== the friends =====
    const Fs = players.map((seat, i) => ({ seat, i, x: 0, z: 0, face: 0, out: false, outT: 0, best: 0, falls: 0, bonks: 0, fall: 0, woke: 9, bonkCd: 0, bonkAt: -1, nudge: 0, cp: { x: 0, z: 0 }, msg: '', msgT: 0, bob: 0, spd: 0, vx: 0, vz: 0, turn: 0, color: ctx.color(seat),
      pts: 0, take: 0, give: 0, outs: 0, worsts: 0, sat: 0, totalFalls: 0, know: new Set(), path: null, pathT: 0, think: 0, wx: 0, wz: 0, wait: 0, lazy: 0.85 + rnd() * 0.2 }));
    for (const f of Fs) { f.m = new THREE.Matrix4(); f.col = new THREE.Color(f.color); f.ph = f.sp = 0; }
    const shown = []; // the friends who are standing in the hallway right now
    const order = shuffle(Fs.map(f => f.i), rnd), worlds = shuffle(WORLDS.map((_, i) => i), rnd); let queue = order.slice();
    let trip = -1, sitter = null, crew = [], Wd = WORLDS[0], T = null, Lv = null, Tv = null, phase = 'intro', pt = 0, tT = 0, shiftT = 0, flashT = 0, holdT = 0;
    let flashes = 0, holds = 0, sitOn = 0, voiceT = 0, outCount = 0, lastSec = -1, sinceShift = 9, dotT = 0, tripRows = [];

    // ===== the TV =====
    hud.innerHTML = `<div class="bt-views"></div><div class="bt-spare"></div><div class="bt-side"><div class="bt-trip"></div><div class="bt-uni"></div><div class="bt-clock">0:40</div>
      <div class="bt-sit"></div><div class="bt-cap"></div><div class="bt-mapbox"><canvas class="bt-map"></canvas></div><div class="bt-board"></div></div><div class="bt-say"></div><div class="bt-flash"></div><div class="bt-stop">HOLD IT!</div>`;
    const $ = s => hud.querySelector(s), el = { spare: $('.bt-spare'), views: $('.bt-views'), side: $('.bt-side'), trip: $('.bt-trip'), uni: $('.bt-uni'), clock: $('.bt-clock'), sit: $('.bt-sit'), map: $('.bt-map'), box: $('.bt-mapbox'), cap: $('.bt-cap'), board: $('.bt-board'), say: $('.bt-say'), flash: $('.bt-flash'), stop: $('.bt-stop') };
    const g2 = el.map.getContext('2d');
    let views = [], Wpx = innerWidth, Hpx = innerHeight, sideW = 0, sayT = 0, uiT = 0, mapC = 10;
    const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.4; };
    const note = (f, t, s = 1.2) => { f.msg = t; f.msgT = s; };

    function gridFor(k, w, h) { let best = [1, 1], bs = 0; for (let c = 1; c <= k; c++) { const r = Math.ceil(k / c), cw = w / c, ch = h / r, s = Math.min(cw, ch * 1.25); if (s > bs) { bs = s; best = [c, r]; } } return best; }
    function buildViews() {
      el.views.innerHTML = ''; el.views.appendChild(el.spare); views = crew.map(f => {
        const cam = new THREE.PerspectiveCamera(74, 1, 0.05, 40); cam.rotation.order = 'YXZ';
        const d = document.createElement('div'); d.className = 'bt-v'; d.style.setProperty('--pc', ctx.color(f.seat));
        d.innerHTML = `<div class="drop"></div><div class="nm"><b>${esc(f.seat.name)}</b><i class="sq"></i><span class="fl"></span></div><div class="ms"></div><div class="ok">OUT<small></small></div>`;
        el.views.appendChild(d); return { f, cam, d, nm: d.querySelector('.fl'), sq: d.querySelector('.sq'), ms: d.querySelector('.ms'), ok: d.querySelector('.ok small'), drop: d.querySelector('.drop'), dark: 0, rect: [0, 0, 1, 1], txt: {} };
      });
      place();
    }
    function place() {
      sideW = Math.round(clamp(Wpx * 0.2, 180, 420)); el.side.style.width = sideW + 'px'; el.views.style.right = sideW + 'px';
      const vw = Wpx - sideW, vh = Hpx, [cols, rows] = gridFor(Math.max(1, views.length), vw, vh);
      views.forEach((v, k) => { const c = k % cols, r = Math.floor(k / cols), w = vw / cols, h = vh / rows; v.rect = [c * w, r * h, w, h]; v.cam.aspect = w / h; v.cam.fov = clamp(2 * Math.atan(Math.tan(HFOV / 2) / v.cam.aspect) * 180 / PI, 52, 92); v.cam.updateProjectionMatrix(); // the same width of hallway in a tall view as in a wide one
        Object.assign(v.d.style, { left: (c * w / vw * 100) + '%', top: (r * h / vh * 100) + '%', width: (100 / cols) + '%', height: (100 / rows) + '%' }); v.d.classList.toggle('small', w * h < vw * vh * 0.2); });
      // an empty cell in the grid: the sitter's face, so nobody forgets who to listen to
      const k = views.length; el.spare.style.display = k < cols * rows && sitter ? '' : 'none';
      if (k < cols * rows) Object.assign(el.spare.style, { left: ((k % cols) / cols * 100) + '%', top: (Math.floor(k / cols) / rows * 100) + '%', width: (100 / cols) + '%', height: (100 / rows) + '%' });
      const bw = el.box.clientWidth || sideW - 24, bh = el.box.clientHeight || Hpx * 0.5, q = Math.min(2, devicePixelRatio || 1); mapC = Math.max(6, Math.floor(Math.min(bw / (COLS + 0.7), bh / (NZ - START + 1.7))) ) * q;
      el.map.width = Math.round(mapC * (COLS + 0.7)); el.map.height = Math.round(mapC * (NZ - START + 1.7)); el.map.style.width = el.map.width / q + 'px'; el.map.style.height = el.map.height / q + 'px';
    }

    // ===== a trip =====
    const lay = (set, G, fake) => art.fill(set, (r, c) => KIND[G[r][c]], { xOf, zOf, doorRow, fake });
    function newLie(first) { Lv = makeLie(T, rnd, trip); lay(art.lie, Lv); for (const f of crew) if (f.seat.bot && !first) f.path = null; if (!first) { sinceShift = 0; say(pickOf(SAY.shift)); ctx.tone({ type: 'sawtooth', f0: 70, f1: 220, dur: 0.9, vol: 0.09 }); } }
    function paintWorld() {
      art.dress(Wd); pmat.color.setHex(Wd.dots); hud.style.setProperty('--bt', '#' + Wd.glow.toString(16).padStart(6, '0'));
    }
    // whose turn it is to be sober: everybody once before anybody twice, and a friend whose phone is asleep waits for a later turn
    function nextSitter() { if (!queue.length) queue = order.slice(); const k = queue.findIndex(i => Fs[i].seat.on || Fs[i].seat.bot || Fs[i].seat.kb); return Fs[queue.splice(Math.max(0, k), 1)[0]]; }
    function startTrip() {
      trip++; phase = 'intro'; pt = INTRO; tT = 0; shiftT = SHIFT; flashT = holdT = 0; flashes = holds = CHARGES; sitOn = 0; voiceT = 7; outCount = 0; lastSec = -1;
      sitter = n === 1 ? null : nextSitter(); crew = Fs.filter(f => f !== sitter); sitter && sitter.sat++;
      Wd = WORLDS[worlds[trip % WORLDS.length]]; T = makeHall(rnd, trip); Tv = truthView(T); paintWorld(); lay(art.real, Tv, (r, c) => T[r][c] === P); newLie(true); sinceShift = 9;
      crew.forEach((f, k) => { const c = clamp(Math.round((k + 0.5) / crew.length * COLS - 0.5), 0, COLS - 1), r = k % 2; f.x = xOf(c) + (k % 3 - 1) * 0.3; f.z = zOf(r) + 0.3; f.cp = { x: f.x, z: f.z };
        Object.assign(f, { out: false, outT: 0, best: 0, falls: 0, bonks: 0, fall: 0, woke: 9, bonkCd: 0, bonkAt: -1, nudge: 0, face: 0, msg: '', msgT: 0, spd: 0, vx: 0, vz: 0, turn: 0, know: new Set(), path: null, pathT: 0 }); });
      el.spare.innerHTML = sitter ? `<small>the only sober one</small><b style="color:${ctx.color(sitter.seat)}">${esc(sitter.seat.name)}</b><small>listen to them</small>` : '';
      buildViews(); screens();
      el.trip.textContent = `TRIP ${trip + 1} / ${TRIPS}`; el.uni.textContent = Wd.name;
      el.sit.innerHTML = sitter ? `<small>TRIP SITTER</small><b style="color:${ctx.color(sitter.seat)}">${esc(sitter.seat.name)}</b><span class="ch">FLASH <i>${flashes}</i> · HOLD IT <i>${holds}</i></span>` : `<small>TRIP SITTER</small><b>THE VOICE IN YOUR HEAD</b><span class="ch">flashes the truth now and then</span>`;
      ctx.banner(`TRIP ${trip + 1}: ${Wd.name}`, sitter ? `${sitter.seat.name} is sober · listen to them` : 'nobody is sober · good luck', INTRO);
      ctx.tone({ type: 'sine', f0: 220, f1: 660, dur: 1.2, vol: 0.08 }); ctx.tone({ type: 'sine', f0: 330, f1: 990, dur: 1.2, vol: 0.05 });
      board();
    }
    // ----- phones -----
    function sitterScreen() {
      if (!sitter) return;
      const seat = sitter.seat, more = seat.kb ? { body: phoneMap(T) } : { map: { rows: mapRows(T), pal: PAL, top: LETTERS, side: Array.from({ length: NZ - START + 1 }, (_, i) => NZ - START - i || '') } };
      ctx.screen(seat, { kind: 'pick', title: 'YOU ARE SOBER', ...more, keep: true, stay: true, cols: 2, wide: 1,
        options: [{ id: 'flash', label: `FLASH (${flashes})`, sub: 'the truth on the TV', off: flashes <= 0 || phase !== 'play' }, { id: 'hold', label: `HOLD IT (${holds})`, sub: 'everybody freezes', off: holds <= 0 || phase !== 'play' }],
        sub: 'This is what is real. The dots are your friends, the ✕ are holes. Call out the squares!' });
      dots();
    }
    // the friends on the sitter's map, five times a second at most (the top bar's own pace): [column, row from the top, colour, letter]
    function dots() {
      if (!sitter || sitter.seat.bot) return; const list = [];
      if (phase !== 'after') for (const f of crew) if (!f.out && f.fall <= 0) list.push([Math.round((f.x / S + (COLS - 1) / 2) * 10) / 10, Math.round((NZ - 1 - Math.max(START - 1, -f.z / S)) * 10) / 10, f.color, String(f.seat.name)[0] || '']);
      ctx.status(sitter.seat, { msg: 'TRIP SITTER: TALK THEM OUT', dots: list });
    }
    function crewScreen(f) {
      if (f.out) { ctx.screen(f.seat, { kind: 'text', title: 'YOU GOT OUT', body: 'Your view on the TV shows what is real now.\nShout. Help the others.' }); ctx.status(f.seat, { msg: 'OUT' }); return; }
      ctx.screen(f.seat, { kind: 'stick', hint: 'Walk · up is forward', buttons: [{ label: 'TIPTOE', sub: 'hold: slow, no falling' }] });
      ctx.status(f.seat, { msg: sitter ? `${sitter.seat.name} IS SOBER` : 'NOBODY IS SOBER' });
    }
    function screens() { sitterScreen(); for (const f of crew) crewScreen(f); }
    function doFlash(by) { if (phase !== 'play') return false; flashT = FLASH_T; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); ctx.tone({ type: 'sine', f0: 1600, f1: 400, dur: 0.5, vol: 0.09 });
      for (const f of crew) if (f.seat.bot) { for (let r = rowAt(f.z); r < Math.min(NZ, rowAt(f.z) + 6); r++) for (let c = 0; c < COLS; c++) f.know.add(r * 9 + c); f.path = null; }
      say(by ? `${by} FLASHED THE TRUTH` : 'A MOMENT OF CLARITY'); return true; }
    function doHold(by) { if (phase !== 'play') return false; holdT = HOLD_T; el.stop.classList.add('on'); ctx.tone({ type: 'square', f0: 300, f1: 300, dur: 0.3, vol: 0.1 }); say(`${by} SAID HOLD IT`); for (const f of crew) f.seat.bot || ctx.vibrate(f.seat, 200); return true; }
    function sitterPick(id) {
      if (!sitter || phase !== 'play') return;
      if (id === 'flash' && flashes > 0 && doFlash(sitter.seat.name)) { flashes--; sitterScreen(); }
      else if (id === 'hold' && holds > 0 && doHold(sitter.seat.name)) { holds--; sitterScreen(); }
      el.sit.querySelector('.ch').innerHTML = `FLASH <i>${flashes}</i> · HOLD IT <i>${holds}</i>`;
    }

    // ----- moving through the hallway -----
    const solidAt = (r, c) => r < 0 || r >= NZ || c < 0 || c >= COLS || T[r][c] === W || T[r][c] === P;
    // the solid boxes near a point: tiles, and the thinner walls of a door row
    function boxAt(r, c) {
      if (!solidAt(r, c)) return null; const x = xOf(c), z = zOf(r);
      if (r >= 0 && r < NZ && c >= 0 && c < COLS && doorRow(r)) return [x - 1, x + 1, z - 0.45, z + 0.45];
      if (r >= 0 && r < NZ && c >= 0 && c < COLS) return [x - 0.65, x + 0.65, z - 0.65, z + 0.65]; // a pillar
      return [x - 1, x + 1, z - 1, z + 1];
    }
    const looksOpen = (f, r, c) => { const g = (f.out || flashT > 0) ? Tv : Lv; if (r < 0 || r >= NZ || c < 0 || c >= COLS) return false; const t = g[r][c]; return t === F || t === H || t === D || t === X; };
    function collide(f) { // (it answers the square it was stopped by: of two side by side, the one straight ahead)
      let hit = null, hd = 9; const r0 = rowAt(f.z), c0 = colAt(f.x), ox = f.x, oz = f.z;
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
        const b = boxAt(r, c); if (!b) continue;
        const qx = clamp(f.x, b[0], b[1]), qz = clamp(f.z, b[2], b[3]), dx = f.x - qx, dz = f.z - qz, d = Math.hypot(dx, dz);
        if (d < RAD) { if (d > 1e-5) { f.x = qx + dx / d * RAD; f.z = qz + dz / d * RAD; } else { const l = f.x - b[0], rr = b[1] - f.x, k = f.z - b[2], n2 = b[3] - f.z, m = Math.min(l, rr, k, n2); if (m === n2) f.z = b[3] + RAD; else if (m === k) f.z = b[2] - RAD; else if (m === l) f.x = b[0] - RAD; else f.x = b[1] + RAD; } const off = Math.abs(ox - xOf(c)) + Math.abs(oz - zOf(r)); if (off < hd) { hd = off; hit = [r, c]; } }
      }
      return hit;
    }
    const overHole = (x, z) => { const r = rowAt(z), c = colAt(x); return r >= 0 && r < NZ && c >= 0 && c < COLS && T[r][c] === H && Math.abs(x - xOf(c)) < 0.72 && Math.abs(z - zOf(r)) < 0.72; };
    function edge(f) { if (f.msgT < 0.2 || f.msg !== 'NO FLOOR!') ctx.vibrate(f.seat, 60); note(f, 'NO FLOOR!', 0.8); }
    function step(f, ix, iy, tip, dt) {
      const sp = WALK * (tip ? TIP : 1), want = Math.min(1, Math.hypot(ix, iy)), on = want >= 0.1, k = ease(on ? 13 : 22, dt);
      f.vx += ((on ? ix * sp : 0) - f.vx) * k; f.vz += ((on ? -iy * sp : 0) - f.vz) * k;
      // the view turns a little toward the side a friend walks to, and back when they walk on
      f.turn += ((on ? clamp(-ix, -1, 1) * 0.5 : 0) - f.turn) * ease(3.2, dt);
      const v = Math.hypot(f.vx, f.vz); if (v < 0.04) { f.vx = f.vz = f.spd = 0; return; }
      const ox = f.x, oz = f.z; f.x += f.vx * dt; if (tip && overHole(f.x, f.z) && !overHole(ox, oz)) { f.x = ox; edge(f); }
      f.z += f.vz * dt; if (tip && overHole(f.x, f.z) && !overHole(f.x, oz)) { f.z = oz; edge(f); }
      const hit = collide(f); f.spd = Math.min(v, Math.hypot(f.x - ox, f.z - oz) / Math.max(1e-4, dt)); if (f.spd > 0.2) f.face = Math.atan2(-f.vx, -f.vz); f.bob += f.spd * dt * 2.2;
      if (hit && v > 1.2 && looksOpen(f, hit[0], hit[1])) { const at = hit[0] * 9 + hit[1]; if (f.bonkCd > 0 || (at === f.bonkAt && f.bonkCd > -1.2)) return; // (leaning on the same painted door is one bonk, not five)
        f.bonks++; f.bonkCd = BONK_CD; f.bonkAt = at; f.nudge = 1; note(f, 'BONK'); ctx.sfx('thud', 0.5, 0.8); ctx.vibrate(f.seat, 120); if (f.seat.bot) { f.know.add(at); f.path = null; } if (Math.random() < 0.5) say(pickOf(SAY.bonk(f.seat.name))); }
    }
    function fallIn(f) { f.fall = FALL_T; f.vx = f.vz = f.spd = 0; f.falls++; f.totalFalls++; note(f, 'YOU FELL', FALL_T); ctx.tone({ type: 'sine', f0: 700, f1: 90, dur: 0.9, vol: 0.09 }); ctx.vibrate(f.seat, 400); say(pickOf(SAY.fall(f.seat.name))); if (f.seat.bot) { f.know.add(rowAt(f.z) * 9 + colAt(f.x)); f.path = null; } }
    function escape(f) { f.out = true; f.outT = tT; outCount++; f.spd = 0; note(f, '', 0); ctx.sfx('ding', 0.7); say(pickOf(SAY.out(f.seat.name))); crewScreen(f); board(); }

    // friends bump each other aside, never through a wall and never into a hole: that has to be your own doing
    function shove(f, dx, dz) { const ox = f.x, oz = f.z, was = overHole(ox, oz); f.x += dx; f.z += dz; collide(f); if (!was && overHole(f.x, f.z)) { f.x = ox; f.z = oz; } }

    // ----- bots: they walk what they believe, learn from falls and bumps, and the sitter (or a flash) tells them more -----
    function believe(f, r, c) { if (r < 0 || r >= NZ || c < 0 || c >= COLS) return W; return (f.know.has(r * 9 + c) || f.out) ? Tv[r][c] : Lv[r][c]; }
    function plan(f) {
      let r0 = clamp(rowAt(f.z), 0, NZ - 1), c0 = clamp(colAt(f.x), 0, COLS - 1); const prev = new Map(), q = [];
      if (solidAt(r0, c0)) { // pressed against a wall or a pillar they count as inside its square: they stand on the one beside it
        const dx = f.x - xOf(c0), dz = f.z - zOf(r0); if (doorRow(r0) || Math.abs(dz) > Math.abs(dx)) r0 = clamp(r0 + (dz > 0 ? -1 : 1), 0, NZ - 1); else c0 = clamp(c0 + (dx > 0 ? 1 : -1), 0, COLS - 1); }
      q.push([r0, c0]); prev.set(r0 * 9 + c0, -1);
      while (q.length) { const [r, c] = q.shift(); if (r === NZ - 1 && believe(f, r, c) === X) { const p = []; let k = r * 9 + c; while (k !== -1) { p.push([Math.floor(k / 9), k % 9]); k = prev.get(k); } return p.reverse(); }
        for (const [dr, dc] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { const rr = r + dr, cc = c + dc, t = believe(f, rr, cc); if (prev.has(rr * 9 + cc) || t === W || t === H) continue; prev.set(rr * 9 + cc, r * 9 + c); q.push([rr, cc]); } }
      return null;
    }
    function bot(f, dt) {
      f.think -= dt; if (Math.hypot(f.x - f.wx, f.z - f.wz) > 0.5) { f.wx = f.x; f.wz = f.z; f.wait = 0; } else if ((f.wait += dt) > 1.6) { f.wait = 0; for (let r = rowAt(f.z) - 1; r <= rowAt(f.z) + 1; r++) for (let c = colAt(f.x) - 1; c <= colAt(f.x) + 1; c++) f.know.add(r * 9 + c); f.path = null; } // (leaning on something: feel along it)
      if (f.think <= 0) { f.think = 1; // the sitter is talking: now and then they learn what is really around them
        if (sitter || voiceT < 2) { const r0 = rowAt(f.z), c0 = colAt(f.x); for (let r = r0 - 1; r <= r0 + 2; r++) for (let c = c0 - 1; c <= c0 + 1; c++) if (rnd() < 0.45) f.know.add(r * 9 + c); f.path = null; } }
      if (!f.path || (f.pathT -= dt) <= 0) { f.path = plan(f); f.pathT = 0.6;
        if (!f.path) { const r0 = rowAt(f.z); for (let r = r0 - 1; r < Math.min(NZ, r0 + 8); r++) for (let c = 0; c < COLS; c++) f.know.add(r * 9 + c); f.path = plan(f); } } // stuck: the sitter talks them through the next stretch
      if (!f.path) return { x: 0, y: 0 };
      if (f.path.length < 2) return { x: (xOf(f.path[0][1]) - f.x) * 2, y: 1 }; // in the exit's doorway: on through it
      let k = 1; while (k < f.path.length - 1 && Math.hypot(xOf(f.path[k][1]) - f.x, zOf(f.path[k][0]) - f.z) < 0.35) k++;
      const tx = xOf(f.path[k][1]), tz = zOf(f.path[k][0]) - (f.path[k][0] === NZ - 1 ? 0.9 : 0), dx = tx - f.x, dz = tz - f.z, l = Math.hypot(dx, dz) || 1; // the exit: walk on through it
      return { x: dx / l * f.lazy, y: -dz / l * f.lazy };
    }
    function botSitter(dt) {
      if (!sitter || !sitter.seat.bot || phase !== 'play') return;
      if (flashes > 0 && tT > 9 + (CHARGES - flashes) * 12 && rnd() < dt * 0.4) sitterPick('flash');
      if (holds > 0 && rnd() < dt * 0.6) for (const f of crew) if (!f.out && f.fall <= 0 && f.spd > 1.5) { const ax = f.x - Math.sin(f.face) * 0.9, az = f.z - Math.cos(f.face) * 0.9; if (overHole(ax, az) && Lv[rowAt(az)][colAt(ax)] === F) { sitterPick('hold'); break; } }
    }

    // ===== drawing: every friend gets their own view =====
    function drawViews(rr) {
      if (!views.length) return;
      const ac = rr.autoClear, ar = rr.info.autoReset, ca = rr.getClearAlpha(), a = art; rr.getClearColor(_cc);
      rr.autoClear = false; rr.info.autoReset = false; rr.setScissorTest(true);
      world.updateMatrixWorld(); world.matrixWorldAutoUpdate = false; // once for all the views
      for (const v of views) {
        const [x, y, w, h] = v.rect, gap = 2, f = v.f, truth = f.out || flashT > 0 || phase === 'after';
        rr.setViewport(x + gap, Hpx - y - h + gap, w - gap * 2, h - gap * 2); rr.setScissor(x + gap, Hpx - y - h + gap, w - gap * 2, h - gap * 2);
        a.show(truth, v.cam.position.z, shown, f); motes.visible = !truth;
        const fog = truth ? SOBER.fog : Wd.fog; world.background.setHex(fog); world.fog.color.setHex(fog); rr.setClearColor(fog, 1);
        const own = !f.out && f.fall <= 0; a.claws.visible = own && !truth; a.hands.visible = own && truth;
        if (own) { const m = truth ? a.hands : a.claws; m.H.uMe.value.set(f.color); m.H.uA.value.set(f.bob * PI, Math.min(1, f.spd / 2)); m.matrixWorld.copy(v.cam.matrixWorld); }
        rr.clear(); rr.render(world, v.cam);
      }
      world.matrixWorldAutoUpdate = true;
      rr.setScissorTest(false); rr.setViewport(0, 0, Wpx, Hpx); rr.autoClear = ac; rr.info.autoReset = ar; rr.setClearColor(_cc, ca);
    }
    scene.onAfterRender = rr => { try { drawViews(rr); } catch (e) { console.warn('[badtrip] draw', e); } };

    // the map on the side of the TV: what the crew sees (the lie, or the truth in a flash), and where everyone is
    const hex = v => '#' + v.toString(16).padStart(6, '0');
    function drawMap() {
      const truth = flashT > 0 || phase === 'after', cw = mapC, rows = NZ - START + 1, x0 = cw * 0.7, y0 = cw * 0.7, g = truth ? Tv : Lv, w = truth ? SOBER : Wd; if (!g) return;
      g2.clearRect(0, 0, el.map.width, el.map.height); g2.fillStyle = '#05030a'; g2.fillRect(x0, y0, COLS * cw, rows * cw);
      for (let r = START - 1; r < NZ; r++) for (let c = 0; c < COLS; c++) { // (the start rows fold into one strip at the bottom)
        const t = r < START ? F : g[r][c], x = x0 + c * cw, y = y0 + (NZ - 1 - r) * cw;
        g2.fillStyle = t === H ? '#000' : t === W ? '#4a3c5c' : t === X ? '#7dff9a' : t === D ? '#ffd27a' : (r + c) % 2 ? hex(w.floorA) : hex(w.floorB);
        g2.fillRect(x + 1, y + 1, cw - 2, cw - 2); if (t === H) { g2.strokeStyle = '#ffffff40'; g2.lineWidth = 1; g2.strokeRect(x + 3.5, y + 3.5, cw - 7, cw - 7); }
      }
      g2.fillStyle = '#EDF3EA'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.font = `800 ${Math.max(9, cw * 0.52)}px Oxanium, sans-serif`;
      for (let c = 0; c < COLS; c++) g2.fillText(LETTERS[c], x0 + (c + 0.5) * cw, y0 * 0.5); for (let r = START; r < NZ; r++) g2.fillText(r - START + 1, x0 * 0.45, y0 + (NZ - 1 - r + 0.55) * cw);
      for (const f of crew) { if (f.out) continue; const x = x0 + (f.x / S + (COLS - 1) / 2 + 0.5) * cw, r = clamp(-f.z / S, START - 1.4, NZ - 1), y = y0 + (NZ - 1 - r + 0.5) * cw;
        g2.beginPath(); g2.arc(x, y, cw * (f.fall > 0 ? 0.18 : 0.33), 0, PI * 2); g2.fillStyle = f.color; g2.fill(); g2.lineWidth = 2; g2.strokeStyle = '#000'; g2.stroke(); }
    }
    function board() {
      const rows = [...Fs].sort((a, b) => b.pts - a.pts);
      el.board.innerHTML = rows.map(f => `<div style="--pc:${ctx.color(f.seat)}" class="${f === sitter ? 'sit' : f.out ? 'out' : ''}"><span>${esc(f.seat.name)}</span><em>${f.pts}</em></div>`).join('');
    }
    // a friend who is out looks over the shoulder of one who is not, and sees what is real there
    const lost = []; let lostN = 0;
    const helping = f => { if (!lostN) return null; let k = 0; for (const o of crew) { if (o === f) break; if (o.out) k++; } return lost[k % lostN]; };
    function watch(cam, f, on) {
      if (!on) { cam.position.set(0, 2.1, zOf(NZ - 1 - 4) - 0.9); cam.rotation.set(-0.16, 0, 0); return; } // nobody left to help: the way out
      let back = zOf(-1) - S / 2; for (let r = START; r < NZ; r++) if (doorRow(r) && zOf(r) - 0.45 > on.z) back = zOf(r) - 0.45; // the wall behind them: stay on their side of it
      const z = Math.min(on.z + 3, back - 0.3), y = 2.7; cam.position.set(clamp(on.x, -5.6, 5.6), y, z); cam.rotation.set(-Math.atan2(y - 0.7, z - on.z + 1.6), 0, 0);
    }
    function stepViews(dt) {
      lostN = 0; for (const f of crew) if (!f.out && (f.seat.on || f.seat.bot)) lost[lostN++] = f;
      for (const v of views) {
        const f = v.f, cam = v.cam; let dark = 0;
        if (f.out) { v.on = phase === 'after' ? null : helping(f); watch(cam, f, v.on); }
        else {
          const k = Math.min(1, f.spd / WALK); let y = EYE + Math.sin(f.bob * PI) * 0.028 * k; f.nudge = Math.max(0, f.nudge - dt * 2.6);
          if (f.fall > 0) { const t = FALL_T - f.fall; y -= 4.2 * t * t; dark = clamp((t - 0.45) / 0.4, 0, 1); } else if (f.woke < 0.5) dark = 1 - f.woke / 0.5; // straight down into the dark, and awake again
          cam.position.set(f.x, y, f.z + 0.15 + 0.16 * f.nudge * f.nudge); cam.rotation.set(-0.2, f.turn, 0);
        }
        cam.updateMatrixWorld(); if (Math.abs(dark - v.dark) > 0.01 || (dark === 0) !== (v.dark === 0)) { v.dark = dark; v.drop.style.opacity = dark; }
      }
      if ((uiT -= dt) > 0) return; uiT = 0.1;
      for (const v of views) { const f = v.f, set = (k, val) => { if (v.txt[k] !== val) { v.txt[k] = val; v[k].textContent = val; } };
        set('nm', f.falls ? `fell ${f.falls}×` : ''); set('sq', f.out || f.fall > 0 ? '' : squareName(rowAt(f.z), colAt(f.x))); set('ok', phase === 'after' ? 'you made it' : v.on ? `this is real · help ${v.on.seat.name}` : 'you made it'); set('ms', f.msgT > 0 ? f.msg : (phase === 'intro' ? 'GET READY' : ''));
        v.d.classList.toggle('out', f.out); v.d.classList.toggle('fell', f.fall > 0); v.d.classList.toggle('truth', (flashT > 0 || phase === 'after') && !f.out); }
      { const real = flashT > 0 || phase === 'after', t = real ? 'THE TRUTH' : 'WHAT THE TV SAYS'; if (el.cap.textContent !== t) { el.cap.textContent = t; el.cap.classList.toggle('real', real); } }
      const left = Math.max(0, LIMIT - tT), s = Math.ceil(left); if (s !== lastSec) { lastSec = s; el.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.clock.classList.toggle('low', s <= 10 && phase === 'play'); }
      drawMap();
    }

    // ===== end of a trip, end of the night =====
    function endTrip() {
      phase = 'after'; pt = AFTER;
      const sc = scoreTrip(crew.map(f => ({ id: f.i, out: f.out, outT: f.outT, best: f.best, falls: f.falls })), sitter ? { id: sitter.i, onFrac: tT > 0 ? sitOn / tT : 1 } : null);
      for (const [i, r] of sc.res) { const f = Fs[i]; f.pts += r.pts; f.take += r.take; f.give += r.give; if (r.worst) f.worsts++; }
      for (const f of crew) if (f.out) f.outs++;
      const worst = crew.length ? Fs[sc.rank[sc.rank.length - 1]] : null;
      tripRows.push({ trip, world: Wd.name, sitter: sitter ? sitter.i : -1, out: crew.filter(f => f.out).map(f => f.i), worst: worst ? worst.i : -1 });
      const nOut = crew.filter(f => f.out).length;
      ctx.banner(`${nOut} OF ${crew.length} GOT OUT`, worst ? `worst trip: ${worst.seat.name} · drink 1` : '', AFTER);
      for (const f of Fs) ctx.screen(f.seat, { kind: 'wait', title: f === sitter ? (nOut === crew.length ? 'Everybody got out' : nOut ? `${nOut} got out` : 'Nobody got out') : f.out ? 'You got out' : 'You did not get out', body: f === worst ? 'Worst trip. Drink 1.' : trip + 1 < TRIPS ? 'Next trip in a moment…' : 'That was the last trip.' });
      el.stop.classList.remove('on'); board();
    }
    function finish() {
      const best = Math.max(...Fs.map(f => f.pts)), top = Fs.filter(f => f.pts === best && best > 0);
      G.results = Fs.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: f.give + (top.includes(f) ? 2 : 0), win: top.includes(f),
        note: [f.outs ? `got out ${f.outs}×` : 'never got out', f.totalFalls ? `fell ${f.totalFalls}×` : '', f.worsts ? `worst trip ${f.worsts}×` : '', f.sat ? `sat ${f.sat}×` : ''].filter(Boolean).join(' · ') }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} came down first` : 'Nobody came down';
      G.done = true;
    }

    const G = { scene, camera, done: false, results: [], headline: '', declutter: false, world }; let tt = 0; // (world: the shell makes its shaders ready before the first frame)
    G.onPick = (s, id) => { if (sitter && s === sitter.seat && !s.bot) sitterPick(id); }; // (a bot's seat presses any button it is shown after a second or two: here it would throw away the flashes, so a bot sitter plays by botSitter alone)
    G.update = dt => {
      tt += dt; art.tick(tt); pt -= dt; if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; sitterScreen(); ctx.banner('WALK', 'find the real door', 0.9); } }
      else if (phase === 'after') { if (pt <= 0) { if (trip + 1 >= TRIPS) { if (!G.done) finish(); } else startTrip(); } }
      const play = phase === 'play';
      if (play) {
        tT += dt; if (sitter && sitter.seat.on) sitOn += dt;
        if ((shiftT -= dt) <= 0) { shiftT = SHIFT; newLie(false); }
        if ((dotT -= dt) <= 0) { dotT = 0.2; dots(); }
        if (flashT > 0) flashT -= dt;
        if (holdT > 0 && (holdT -= dt) <= 0) el.stop.classList.remove('on');
        if ((!sitter || !(sitter.seat.on || sitter.seat.bot)) && (voiceT -= dt) <= 0) { voiceT = 9; doFlash(''); }
        botSitter(dt);
      }
      // the hallway takes a deep breath, and at the top of it the walls have moved
      sinceShift += dt; { const k = Math.max(play && shiftT < SWELL ? 1 - shiftT / SWELL : 0, sinceShift < 0.7 ? 1 - sinceShift / 0.7 : 0); art.swell(1 + 2.2 * k * k * (3 - 2 * k)); }
      for (const f of crew) {
        f.bonkCd -= dt; f.msgT -= dt; f.woke += dt;
        if (f.out) continue;
        if (f.fall > 0) { if ((f.fall -= dt) <= 0) { f.x = f.cp.x + (f.i % 3 - 1) * 0.3; f.z = f.cp.z; f.woke = 0; f.turn = 0; } continue; }
        let ix = 0, iy = 0, tip = false;
        if (play && holdT <= 0) { if (f.seat.bot) { const b = bot(f, dt); ix = b.x; iy = b.y; } else { const k = ctx.ctl(f.seat); ix = k.x; iy = k.y; tip = k.down(0); } }
        step(f, ix, iy, tip, dt);
        const r = rowAt(f.z); if (r > f.best) f.best = r;
        if (play && overHole(f.x, f.z)) fallIn(f);
        // through a real door: that is the new place you wake up after a fall
        const c = colAt(f.x); if (r >= START && r < NZ && doorRow(r) && (T[r][c] === D) && f.z < zOf(r) - 0.2) f.cp = { x: xOf(c), z: zOf(r + 1) };
        if (play && r === NZ - 1 && T[r][c] === X && f.z < zOf(r) - 0.1) escape(f);
      }
      // friends nudge each other apart
      for (let a = 0; a < crew.length; a++) for (let b = a + 1; b < crew.length; b++) { const p = crew[a], q = crew[b]; if (p.out || q.out || p.fall > 0 || q.fall > 0) continue; let dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d >= 0.66) continue; if (d < 1e-3) { dx = d = 1e-3; dz = 0; } const k = (0.66 - d) / 2 / d; shove(p, -dx * k, -dz * k); shove(q, dx * k, dz * k); }
      if (play && (tT >= LIMIT || (outCount > 0 && crew.every(f => f.out || !(f.seat.on || f.seat.bot))))) endTrip(); // (nobody waits for a phone that is asleep)
      shown.length = 0;
      for (const f of crew) { if (f.out || f.fall > 0) continue; _e.set(0, f.face, 0); f.m.compose(_p.set(f.x, 0, f.z), _q.setFromEuler(_e), _s); f.ph = f.bob * PI; f.sp = Math.min(1, f.spd / 2); shown.push(f); }
      for (let i = 0; i < NP; i++) { ppos[i * 3 + 1] = (ppos[i * 3 + 1] + dt * (0.15 + (pseed[i] % 1) * 0.2)) % CEIL; ppos[i * 3] += Math.sin(tt + pseed[i]) * dt * 0.1; }
      pgeo.attributes.position.needsUpdate = true;
      stepViews(dt);
    };
    G.resize = (w, h) => { Wpx = w; Hpx = h; place(); };
    G.onQuality = () => { };
    G.dispose = () => { scene.onAfterRender = () => { }; ctx.renderer.setScissorTest(false); for (const o of own) o.dispose && o.dispose(); own.length = 0; art.dispose(); views = []; };
    // ----- test hooks -----
    Object.defineProperties(G, Object.getOwnPropertyDescriptors({
      Fs, COLS, NZ, xOf, zOf, rowAt, colAt,
      get phase() { return phase; }, get trip() { return trip; }, get TRIPS() { return TRIPS; }, get sitter() { return sitter ? sitter.i : -1; }, get crew() { return crew.map(f => f.i); }, get views() { return views.length; },
      get T() { return T; }, get L() { return Lv; }, get flashT() { return flashT; }, get holdT() { return holdT; }, get flashes() { return flashes; }, get holds() { return holds; }, get trips() { return tripRows; }, get uni() { return Wd.name; }, get cams() { return views.map(v => v.cam); }, get dots() { return sitter && sitter.seat.st ? sitter.seat.st.dots : null; },
      place(i, r, c, dz = 0) { const f = Fs[i]; f.x = xOf(c); f.z = zOf(r) + dz; f.spd = f.vx = f.vz = 0; f.fall = 0; },
      holes() { const o = []; for (let r = 0; r < NZ; r++) for (let c = 0; c < COLS; c++) if (T[r][c] === H) o.push([r, c]); return o; },
      exitCol() { return realDoor(T, NZ - 1); }, plan: i => plan(Fs[i]), believe: (i, r, c) => believe(Fs[i], r, c), door(r) { return realDoor(T, r); }, roomOf,
      flash() { return doFlash('TEST'); }, shift() { newLie(false); }, skip() { if (phase === 'play' || phase === 'intro') { phase = 'play'; tT = LIMIT; } }, escape(i) { const f = Fs[i]; if (!f.out && crew.includes(f)) escape(f); },
    }));
    startTrip();
    return G;
  },
};
