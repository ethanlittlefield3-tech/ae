// ---------- THE FLOOR IS QUESO: a dollhouse cutaway, and the nacho cheese is rising ----------
// The whole house seen from the side with the front wall off, basement to roof. Hot cheese floods up from below.
// Climb floor by floor: every staircase and every doorway fits one body, so the family jams. Running into someone
// shoves them. Caught in the cheese? You are a bubble now: float under the others and POP to shake the floor.
// Two climbs. A tiny 2.5D world: floors, ramps and boxes, no physics engine.
// queso-house.js holds the house's shape and what the stick means in it, queso-look.js what everything looks like.
import * as THREE from 'three';
import { FH, NF, HXQ, R, BAND, STAIRS, BLOCKS, NAMES, SPAWN, inBand, floorOf, groundAt, ceilAt, collide, steer } from './queso-house.js';
import { buildHouse, buildStreet, buildCheese, waveAt } from './queso-look.js';

const PI = Math.PI, GRAV = 22, JUMP = 7.4, SPEED = 4.3, SIZE = 0.7, BSIZE = 0.52, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const COYOTE = 0.1, BUFFER = 0.15; // a jump pressed a moment after the edge, or a moment before landing, still counts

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
    const { players, hud } = ctx, n = players.length, CLIMBS = Math.max(1, ctx.opt('climbs', 2)), RISE = ctx.opt('rise', 1), L = ctx.quality.L(); let dead = false;
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x171c46);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 110);
    scene.add(new THREE.HemisphereLight(0xe6ebff, 0xc98a5a, 1.25));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.7); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
    const glow = new THREE.PointLight(0xff8a1a, 30, 7, 1.6); scene.add(glow);
    buildHouse(scene, keep, ctx, { shadows: true, isDead: () => dead });
    const street = buildStreet(scene, keep), queso = buildCheese(scene, keep);
    let cheese = -2.4;

    // ----- the family -----
    const bubG = keep(new THREE.SphereGeometry(0.66, 20, 14)), bubMat = keep(new THREE.MeshStandardMaterial({ color: 0xffc04a, emissive: 0xff7a00, emissiveIntensity: 0.35, roughness: 0.08, transparent: true, opacity: 0.42, depthWrite: false }));
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); ch.root.scale.setScalar(SIZE); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.25 }); tag.position.y = ch.height + 0.6; ch.root.add(tag);
      const bub = new THREE.Mesh(bubG, bubMat), bt = ctx.nameTag(seat.name, ctx.color(seat), { scale: 0.9 }); bt.position.y = 0.95; bub.add(bt); bub.visible = false; scene.add(bub);
      const [x, z] = SPAWN[i % SPAWN.length];
      return { seat, ch, tag, bub, i, head: ch.height * SIZE, x, z, y: 0, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, ground: true, air: 0, want: 0, slow: 0, hopCd: 0, face: PI / 2, in: false, popCd: 0, best: 0, caught: 0, wins: 0, stomps: 0, shoveCd: 0, stuck: 0, lx: 0, ly: 0, bt: Math.random() };
    });
    if (!ctx.test) for (const [nm, f] of [['q-shove', 'impactSoft_heavy_003'], ['q-stomp', 'impactSoft_medium_002'], ['q-land', 'impactWood_light_001']]) ctx.sound(nm, `kenney-impact/${f}.ogg`);
    const play_ = (nm, vol, rate, alt) => { if (ctx.hasSound(nm)) ctx.sfx(nm, vol, rate); else ctx.sfx('thud', alt, rate); };

    // ----- the HUD: a measuring stick of the house -----
    hud.insertAdjacentHTML('beforeend', `<div class="drip"><b>THE FLOOR IS <em>QUESO</em></b><span class="climb"></span></div>
      <div class="stick"><div class="tube"><div class="fill"></div></div>${NAMES.map((nm, i) => `<label style="bottom:${(i * FH + 0.2) / (NF * FH) * 100}%">${nm}</label>`).join('')}${F.map((f, i) => `<i style="--pc:${ctx.color(f.seat)};--k:${i - (n - 1) / 2}"><b></b></i>`).join('')}</div>
      <div class="dry"></div><div class="title"></div>`);
    const el = { fill: hud.querySelector('.stick .fill'), dots: [...hud.querySelectorAll('.stick i')], labels: [...hud.querySelectorAll('.stick label')], climb: hud.querySelector('.climb'), dry: hud.querySelector('.dry'), title: hud.querySelector('.title') };
    let titleT = 0; function title(a, b = '', secs = 1.8) { el.title.innerHTML = a + (b ? `<small>${b}</small>` : ''); el.title.classList.remove('on'); void el.title.offsetWidth; el.title.classList.add('on'); titleT = secs; }
    const meter = y => clamp((y + 0.2) / (NF * FH), 0, 1);
    // the page is only touched when something on it moved by a pixel or so
    const was = { fill: -1, dry: '', dots: F.map(() => -1), ins: F.map(() => null), wet: -1 };
    function paintHud(play) {
      const m = Math.round(meter(cheese) * 500) / 500; if (m !== was.fill) { was.fill = m; el.fill.style.transform = `scaleY(${m})`; }
      let wet = 0; while (wet < NF && cheese > wet * FH + 0.2) wet++; if (wet !== was.wet) { was.wet = wet; el.labels.forEach((l, i) => l.classList.toggle('wet', i < wet)); }
      let dry = 0; F.forEach((f, i) => { if (!f.in) dry++; const v = Math.round(meter(f.in ? cheese : f.y) * 250) / 2.5; if (v !== was.dots[i]) { was.dots[i] = v; el.dots[i].style.transform = `translateY(${-v}%)`; } if (was.ins[i] !== f.in) { was.ins[i] = f.in; el.dots[i].classList.toggle('in', f.in); } });
      const d = play ? `${dry} DRY` : ''; if (d !== was.dry) { was.dry = d; el.dry.textContent = d; }
    }

    let surge = false, raftOf = null, T = 0, phase = 'intro', climb = 0, ct = 0, shake = 0, order = [], calm = 1; const INTRO = ctx.test ? 1 : 3.4; let pt = INTRO;
    const cam = { x: 0, y: 3.5, d: 0 };
    const G = { scene, camera, done: false, results: [], headline: '', F, STAIRS, BLOCKS, groundAt, get cheese() { return cheese; }, set cheese(v) { cheese = v; }, get phase() { return phase; }, get climb() { return climb; }, get cam() { return cam; } };
    const pad = f => ctx.screen(f.seat, { kind: 'stick', hint: 'Run', buttons: [{ label: 'JUMP', sub: 'hop over the furniture' }] });

    function startClimb() {
      climb++; ct = 0; cheese = -2.4; surge = false; order = []; cam.d = 0; raftOf = null; queso.raft.scale.setScalar(0); el.climb.textContent = `CLIMB ${climb} OF ${CLIMBS}`;
      F.forEach((f, i) => { const [x, z] = SPAWN[(i + (climb - 1) * 3) % SPAWN.length]; Object.assign(f, { x, z, y: 0, vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, in: false, best: 0, face: PI / 2, popCd: 0, want: 0, slow: 0, air: 0, ground: true }); f.ch.root.scale.setScalar(SIZE); f.tag.visible = true; f.bub.visible = false; if (climb > 1) pad(f); ctx.status(f.seat, { msg: 'CLIMB!' }); });
    }
    function catchIn(f) {
      f.in = true; f.caught++; f.popCd = 0; order.push(f); f.tag.visible = false; f.ch.root.scale.setScalar(BSIZE); f.bub.visible = true; queso.splash(f.x, cheese, f.z, 16, 5.5); shake = Math.max(shake, 0.35);
      ctx.sfx('thud', 0.7, 0.6); ctx.vibrate(f.seat, 260); ctx.noise({ dur: 0.35, vol: 0.12, f: 500 }); ctx.tone({ type: 'sine', f0: 420, f1: 90, dur: 0.4, vol: 0.09 });
      ctx.screen(f.seat, { kind: 'stick', hint: 'Float', buttons: [{ label: 'POP', sub: 'shake whoever is above you' }] }); ctx.status(f.seat, { msg: 'You are cheese now' });
      const dry = F.filter(o => !o.in);
      if (dry.length === 1 && n > 1) endClimb(dry[0]); else if (!dry.length) endClimb(null); else title(`${f.seat.name} is in the queso`, `${NAMES[floorOf(f.best)].toLowerCase()} level`);
    }
    function endClimb(last) {
      phase = 'between'; pt = ctx.test ? 1.2 : 3.6;
      if (last) { last.wins++; raftOf = last; title(`${last.seat.name} is the last one dry`, climb < CLIMBS ? 'next climb' : 'and that is the night', pt); ctx.sfx('ding', 0.8); }
      else title('Everyone is cheese', climb < CLIMBS ? 'next climb' : '', pt);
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

    // ----- the camera: the cheese at the bottom, the highest climber at the top. It backs off when the family spreads
    // out over the floors, and on the roof it comes in on whoever is left -----
    const TAN = Math.tan(camera.fov * PI / 360);
    function aim(dt) {
      if (raftOf && phase !== 'play') { const k = Math.min(1, dt * 2.2); cam.x += (clamp(raftOf.x, -5.5, 5.5) - cam.x) * k; cam.y += (raftOf.y + 1.0 - cam.y) * k; cam.d += (10 - cam.d) * k; return; } // the last one dry gets the picture
      let top = -9, low = 99, x0 = 99, x1 = -99; for (const f of F) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); if (!f.in) { top = Math.max(top, f.y); low = Math.min(low, f.y); } }
      if (top < cheese) top = cheese; const roof = low > (NF - 1) * FH - 0.3 && low < 99 && cheese > (NF - 1) * FH - 4;
      const y0 = Math.min(Math.max(cheese - 0.7, -2.7), low - 1.2), y1 = Math.max(top + 2.8, y0 + 6.5), wide = 10.0 / (TAN * camera.aspect) + 1.5;
      const half = roof ? Math.max(4.6, (x1 - x0) / 2 + 2.2) : 0, want = roof ? Math.max(half / (TAN * camera.aspect), (y1 - y0) / 2 / TAN) + 1.2 : Math.max(wide, (y1 - y0) / 2 / TAN + 1.5);
      const d = clamp(want, 11, Math.max(wide, 23)), x = roof ? clamp((x0 + x1) / 2 - 0.7, -(HXQ + 0.5 - half) - 0.01, HXQ + 0.5 - half + 0.01) : -0.55, seen = 2 * (d - 1.5) * TAN;
      let y = (y0 + y1) / 2; if (y1 - y0 > seen) y = y0 + seen / 2; else if (!roof) y = Math.max(y, y0 + seen / 2 - Math.min(1.2, (seen - (y1 - y0)) / 2)); // room to spare goes above them: that is where they are going
      if (!dt || !cam.d) { cam.x = x; cam.y = y; cam.d = d; } else { cam.d += (d - cam.d) * Math.min(1, dt * (d > cam.d ? 2.6 : 1.1)); cam.x += (x - cam.x) * Math.min(1, dt * 1.6); cam.y += (y - cam.y) * Math.min(1, dt * 2.6); }
    }

    const out = { x: 0, z: 0 }, wet = [];
    G.update = dt => {
      T += dt; if (titleT > 0 && (titleT -= dt) <= 0) el.title.classList.remove('on');
      if (phase === 'intro') { if ((pt -= dt) <= 0) { phase = 'play'; startClimb(); ctx.banner('CLIMB!', '', 0.9); ctx.sfx('ding'); } }
      else if (phase === 'between') { if ((pt -= dt) <= 0) { if (climb < CLIMBS) { phase = 'play'; startClimb(); ctx.banner(`CLIMB ${climb}`, '', 0.9); } else end(); } }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const play = phase === 'play';
      if (play) { ct += dt; if (!surge && F.some(f => !f.in && f.y > (NF - 1) * FH - 0.2)) { surge = true; title('THE CHEESE SURGES', 'someone made the roof', 1.6); ctx.noise({ dur: 0.6, vol: 0.12, f: 300 }); shake = Math.max(shake, 0.4); } cheese += dt * (0.3 + ct * 0.005) * RISE * (ct < 2.5 ? 0.3 : 1) * (surge ? 2.4 : 1); }

      for (const f of F) {
        const st = f.ch.st, c = ctx.ctl(f.seat), bot = f.seat.bot && play && !f.in ? botCtl(f) : null; let sx = bot ? bot.x : c.x, sy = bot ? bot.y : c.y; const sm = Math.hypot(sx, sy); if (sm > 1) { sx /= sm; sy /= sm; }
        const jump = bot ? bot.jump : c.pressed(0) || (f.seat.bot && f.in && Math.random() < dt * 0.3);
        f.shoveCd -= dt; f.popCd -= dt; f.hopCd -= dt; f.slow -= dt; f.want = jump ? BUFFER : f.want - dt;
        if (f.in) { // a bubble: drift along the surface, pop to shake the floor above
          f.x = clamp(f.x + sx * 3.6 * dt + (f.seat.bot ? Math.sin(T + f.bt * 9) * dt : 0), -HXQ + 0.6, HXQ - 0.6);
          if (raftOf && Math.abs(f.x - raftOf.x) < 1.5) f.x = clamp(f.x + (Math.sign(f.x - raftOf.x) || 1) * dt * 2.4, -HXQ + 0.6, HXQ - 0.6);
          const by = cheese + 0.3 + Math.sin(T * 3 + f.bt * 6) * 0.08, bz = 0.35 + f.i * 0.12, p = Math.max(0, f.popCd - 2.2) * 3, roll = Math.sin(T * 1.7 + f.bt * 6) * 0.25 - sx * 0.4;
          f.bub.position.set(f.x, by, bz); f.bub.scale.setScalar(1 + p * 0.5); f.ch.root.position.set(f.x + Math.sin(roll) * 0.4, by - 0.42, bz); f.ch.root.rotation.set(0, 0, roll); st.move = 'panic'; f.ch.update(T, dt);
          if (jump && f.popCd <= 0 && play) {
            f.popCd = 2.6; f.want = 0; shake = Math.max(shake, 0.25); queso.splash(f.x, cheese, bz, 9, 6.5); ctx.noise({ dur: 0.18, vol: 0.1, f: 700 }); ctx.tone({ type: 'sine', f0: 300, f1: 900, dur: 0.12, vol: 0.06 });
            for (const o of F) if (!o.in && Math.abs(o.x - f.x) < 2.4 && o.y - cheese < 3.2) { o.kx += (Math.sign(o.x - f.x) || 1) * 4; if (o.ground) { o.vy = 4.2; o.ground = false; o.air = 1; } ctx.vibrate(o.seat, 90); }
          }
          continue;
        }
        if (!play) { st.move = phase === 'between' || phase === 'over' ? (f.wins && order.length && !order.includes(f) ? 'cheer' : 'stand') : 'stand'; f.vx = f.vz = 0; }
        else {
          if (bot) { out.x = sx; out.z = -sy; } else steer(f, sx, sy, out);
          const sp = SPEED * (f.slow > 0 ? 0.45 : 1), a = Math.min(1, dt * (f.ground ? 16 : 7)); f.vx += (out.x * sp - f.vx) * a; f.vz += (out.z * sp * 0.8 - f.vz) * a;
          f.air = f.ground ? 0 : f.air + dt;
          if (f.want > 0 && (f.ground || f.air < COYOTE)) { f.want = 0; f.air = 1; f.vy = JUMP; f.ground = false; ctx.tone({ type: 'square', f0: 380, f1: 620, dur: 0.07, vol: 0.04 }); }
          if (Math.hypot(f.vx, f.vz) > 0.4) { let d = Math.atan2(f.vx, f.vz) - f.face; d = Math.atan2(Math.sin(d), Math.cos(d)); f.face += d * Math.min(1, dt * 14); }
          const hot = f.y - cheese < 1.3; st.move = !f.ground && f.air > 0.06 ? 'air' : Math.hypot(f.vx, f.vz) > 0.5 ? 'run' : hot ? 'panic' : 'stand'; st.rate = hot ? 17 : 13;
          if (hot !== !!f.hot) { f.hot = hot; f.tag.scale.set(1.6 * 1.25 * (hot ? 1.2 : 1), 0.4 * 1.25 * (hot ? 1.2 : 1), 1); if (hot) ctx.vibrate(f.seat, 40); }
        }
        // move in small steps so ramps and ladders stay smooth on slow frames
        const steps = Math.ceil(dt / 0.017), h = dt / steps, fell = f.vy, up = !f.ground;
        for (let k = 0; k < steps; k++) {
          f.x += (f.vx + f.kx) * h; f.z += (f.vz + f.kz) * h; collide(f);
          f.vy -= GRAV * h; f.y += f.vy * h; const g = groundAt(f.x, f.z, f.y);
          if (f.y <= g) { f.y = g; f.vy = 0; f.ground = true; } else if (f.ground && f.vy <= 0 && f.y - g < 0.35) { f.y = g; f.vy = 0; } else f.ground = false;
          const cl = ceilAt(f.x, f.z, f.y); if (f.y + f.head > cl) { f.y = cl - f.head; if (f.vy > 0) f.vy = 0; }
        }
        if (up && f.ground && fell < -5) { st.squash = Math.min(1, -fell / 11); if (play) play_('q-land', 0.18, 0.9 + f.bt * 0.3, 0.12); }
        const damp = Math.exp(-dt * 6); f.kx *= damp; f.kz *= damp; f.best = Math.max(f.best, f.y);
      }
      if (play) { // whoever is deepest goes in first: two in the same frame are not decided by their seats
        wet.length = 0; for (const f of F) if (!f.in && f.y + 0.3 < cheese) wet.push(f); if (wet.length > 1) wet.sort((a, b) => a.y - b.y);
        for (const f of wet) if (phase === 'play') catchIn(f);
      }
      // bodies take room: push apart, running into someone shoves them, and landing on a head bounces off it
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = F[i], b = F[j], dy = Math.abs(a.y - b.y); if (a.in || b.in || dy > 1.5) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= R * 2) continue;
        if (play) { const t = a.y > b.y ? a : b, u = t === a ? b : a; if (t.vy < -1.5 && t.hopCd <= 0 && dy > u.head * 0.55 && dy < u.head + 0.15) { t.vy = 6.2; t.hopCd = 1.2; t.ground = false; t.air = 1; t.stomps++; u.slow = 0.45; u.ch.st.squash = 1; if (u.vy > 0) u.vy = 0; ctx.vibrate(u.seat, 80); play_('q-stomp', 0.5, 1.2, 0.3); ctx.tone({ type: 'triangle', f0: 260, f1: 620, dur: 0.12, vol: 0.06 }); continue; } }
        if (dy > 1.0 || d < 1e-4) { if (d < 1e-4 && dy <= 1) { a.x -= 0.02; b.x += 0.02; } continue; }
        const k = (R * 2 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; collide(a); collide(b);
        if (play) for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) { const into = (p.vx * dx + p.vz * dz) * s / d; if (into > 2.6 && p.shoveCd <= 0) { p.shoveCd = 0.6; q.kx += dx / d * s * 5.5; q.kz += dz / d * s * 2.5; if (q.ground) { q.vy = 2.8; q.ground = false; q.air = 1; } ctx.vibrate(q.seat, 60); play_('q-shove', 0.4, 1.2, 0.35); } }
      }
      if (raftOf) { const r = queso.raft, w = cheese + 0.12 + waveAt(raftOf.x, raftOf.z, T, calm); if (raftOf.y <= w || r.scale.x > 0) { raftOf.y = Math.max(raftOf.y, w); if (raftOf.y <= w) { raftOf.vy = 0; raftOf.ground = true; raftOf.z += (1.05 - raftOf.z) * Math.min(1, dt * 3); } r.scale.x = Math.min(2.3, r.scale.x + dt * 9); r.scale.y = 1.6; r.scale.z = r.scale.x; r.position.set(raftOf.x, w - 0.03, raftOf.z); r.rotation.set(0.1 + Math.sin(T * 1.6) * 0.05, T * 0.2, Math.cos(T * 1.3) * 0.05); } }
      for (const f of F) if (!f.in) { f.ch.root.position.set(f.x, f.y, f.z); f.ch.root.rotation.set(0, f.face, 0); f.ch.update(T, dt); }

      // the cheese, the glow and the camera
      calm += ((surge && play ? 1.8 : 1) - calm) * Math.min(1, dt * 2); queso.update(dt, T, cheese, calm); street.string.userData.twinkle(T, 0.4, 1.6);
      glow.position.set(Math.sin(T * 0.4) * 4, cheese + 1.2, 1.2); glow.intensity = 26 + Math.sin(T * 3.1) * 5 + (surge ? 18 : 0);
      shake = Math.max(0, shake - dt); aim(dt);
      let { x, y, d } = cam; if (phase === 'intro' && !ctx.test) { const k = clamp((INTRO - pt) / (INTRO - 0.7), 0, 1), e = 1 - k * k * (3 - 2 * k); y += e * 11.5; d += e * 1.5; } // the way up, seen once from the top
      camera.position.set(x + Math.sin(T * 50) * shake * 0.3, y + 0.6 + Math.cos(T * 47) * shake * 0.2, d); camera.lookAt(x, y - 0.6 * d / 15.8, 0);
      street.sky.position.y = street.stars.position.y = y * 0.6; const ly = Math.round((y - 0.5) * 4) / 4; sun.position.set(4, ly + 8, 12); sun.target.position.set(0, ly - 1, 0); // (in steps: a shadow that slides with the camera shimmers)
      paintHud(play);
    };
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 3.6;
      const top = Math.max(...F.map(f => f.wins)), champs = F.filter(f => f.wins === top && top > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(CLIMBS, f.caught), give: f.wins * 2, win: champs.includes(f), note: f.wins ? `Last one dry ${f.wins}x` : `Cheesed ${f.caught}x` }));
      G.headline = champs.length ? `${champs.map(f => f.seat.name).join(' & ')} stayed dry the longest` : 'Everyone ended up in the queso';
      title(G.headline, 'the house is ruined', pt);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.wins ? 'Still dry!' : 'Cheesed', body: f.wins ? `Last one dry ${f.wins} time${f.wins > 1 ? 's' : ''}.` : 'You went in the queso.' });
    }
    for (const f of F) pad(f);
    aim(0);
    G.dispose = () => {
      dead = true; for (const f of F) { f.ch.dispose(); for (const t of [f.tag, f.bub.children[0]]) { t.material.map.dispose(); t.material.dispose(); } }
      for (const o of own) o.dispose && o.dispose(); own.length = 0;
    };
    return G;
  },
};
