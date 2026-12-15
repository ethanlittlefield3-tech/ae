// ---------- FIELD SOBRIETY: the officer's bodycam, a painted line, and three tests ----------
// Straight after BLUE LIGHTS: everybody got pulled over. First person through the officer's bodycam: grainy, a
// flashlight, a timestamp. Everyone walks their own line at once. Your body leans by itself (a wobbly pendulum)
// and the stick is the only thing that keeps you up: lean against the lean. Fall over or leave the line three
// times and you fail that test. Test 1: walk the line. Test 2: walk it back, backwards. Test 3: the road sways.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';

const PI = Math.PI, LEN = 6, OFF = 0.3, FALL = 0.78;
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph: r => new THREE.SphereGeometry(r, 12, 9), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s) };
const TESTS = [
  { name: 'WALK THE LINE', say: 'Heel to toe, all the way to the cone. Eyes on your feet.', dir: -1, k: 1, sway: 0 },
  { name: 'NOW BACKWARDS', say: 'Same line. Backwards. Back to me. Do not turn around.', dir: 1, k: 1.3, sway: 0 },
  { name: 'THE ROAD IS MOVING', say: 'Again. Ignore the road. The road is fine. You are not.', dir: -1, k: 1.15, sway: 1 },
];
const EXCUSES = ['I only had two', 'These are NEW shoes', 'The line is crooked', 'I am the designated driver', 'Is this being recorded?', 'My cousin is a cop', 'It was mostly ice', 'I have an inner ear thing', 'Do you know who I am', 'Officer I can explain'];

export default {
  id: 'sobriety', title: 'FIELD SOBRIETY', color: '#EDF3EA', phoneBg: '#0B0F14', music: 'sobriety', musicVol: 0.32,
  tagline: 'Everybody out of the car. Walk the line.',
  tags: ['Balance', 'Everyone at once', '3 tests'],
  story: 'The chase is over and every one of you got pulled over at once. The officer has a flashlight, a bodycam and all night. Three tests. Your body is doing its own thing. Lean against it.',
  how: ['You walk by yourself. Your body leans by itself.', 'Push the stick AGAINST the lean to stay up. Push too hard and you tip the other way.', 'Leaning walks you off the line. Off the line 3 times, or fall over, and you fail that test.', 'Test 1: walk the line. Test 2: walk it back, backwards. Test 3: the road sways.'],
  phone: 'Stick left and right: lean against the lean.\nButton: give the officer an EXCUSE (it does nothing).',
  drinks: 'Drink 1 for every test you fail. Pass all three and hand out 2. The more you have had tonight, the wobblier you are.',
  wins: 'Pass all three tests.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), HARD = ctx.opt('wobble', 1);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070b); scene.fog = new THREE.Fog(0x05070b, 9, 30);
    const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 60); camera.position.set(0, 1.85, 3.4);
    const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
    scene.add(new THREE.HemisphereLight(0x4a5a80, 0x0a0a0a, 0.55));
    const torch = new THREE.SpotLight(0xfff4dc, 60, 26, 0.6, 0.55, 1.2); torch.position.set(0.4, 1.7, 4.2); torch.target.position.set(0, 0.6, -4); torch.castShadow = L.sh; torch.shadow.mapSize.set(L.map, L.map); scene.add(torch, torch.target);
    const red = new THREE.PointLight(0xff2a2a, 0, 16, 1.4), blue = new THREE.PointLight(0x2a5aff, 0, 16, 1.4); red.position.set(5.9, 1.9, 0.1); blue.position.set(6.7, 1.9, 0.3); scene.add(red, blue);
    const own = [], keep = o => { own.push(o); return o; };
    const LANE = n > 5 ? 1.2 : 1.4, Z0 = n > 5 ? -1.5 : -0.9, lanes = players.map((_, i) => (i - (n - 1) / 2) * LANE);

    // ----- the roadside -----
    {
      const g = new THREE.Group();
      g.add(P(G_.box(14, 0.05, 40), 0x24262b, [0, -0.025, -8]), P(G_.box(0.15, 0.02, 40), 0xd8c23a, [-6.4, 0.01, -8]), P(G_.box(0.15, 0.02, 40), 0xd8c23a, [6.4, 0.01, -8]));
      for (let z = 6; z > -30; z -= 3.2) g.add(P(G_.box(0.12, 0.02, 1.6), 0xe6e6e6, [-6.9, 0.012, z]));
      g.add(P(G_.box(14, 0.04, 40), 0x1c2a18, [-14, -0.02, -8]), P(G_.box(14, 0.04, 40), 0x1c2a18, [14, -0.02, -8]));
      for (const x of lanes) {
        g.add(P(G_.box(0.1, 0.02, LEN + 0.4), 0xf4f4f4, [x, 0.015, Z0 - LEN / 2]));
        g.add(P(G_.cone(0.18, 0.45), 0xff6a2b, [x, 0.22, Z0 - LEN - 0.55]), P(G_.box(0.4, 0.03, 0.4), 0xff6a2b, [x, 0.015, Z0 - LEN - 0.55]), P(G_.box(0.4, 0.025, 0.08), 0xf4f4f4, [x, 0.016, Z0 + 0.15]));
      }
      // the squad car on the shoulder, and trees in the dark
      const car = Gp(P(G_.box(2, 0.7, 4.4), 0x101318, [0, 0.55, 0]), P(G_.box(1.8, 0.6, 2.2), 0xeeeeee, [0, 1.15, -0.2]), P(G_.box(2.02, 0.3, 1.6), 0xeeeeee, [0, 0.75, 1.3]), P(G_.box(1.7, 0.45, 2.1), 0x0b1830, [0, 1.17, -0.2], { s: [1.02, 1, 1] }), ...[[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]].map(([x, z]) => P(G_.cyl(0.36, 0.36, 0.28, 14), 0x0a0a0a, [x, 0.36, z], { r: [0, 0, PI / 2] })));
      car.position.set(6.3, 0, 0.2); car.rotation.y = 0.25; g.add(car);
      for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * (9 + (i * 7.3) % 6), z = -4 - (i * 3.7) % 24, h = 3 + (i * 1.7) % 3; g.add(P(G_.cone(1.2, h, 8), 0x0c160e, [x, h / 2, z])); }
      scene.add(bake(g, [], { shadows: false })); g.children.forEach(m => { m.receiveShadow = true; });
    }
    // the light bar: two quads that flash
    const barR = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.12, 0.25)), keep(new THREE.MeshBasicMaterial({ color: 0xff2020 }))), barB = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.12, 0.25)), keep(new THREE.MeshBasicMaterial({ color: 0x2050ff })));
    barR.position.set(6.0, 1.52, 0.1); barB.position.set(6.6, 1.52, 0.27); barR.rotation.y = barB.rotation.y = 0.25; scene.add(barR, barB);

    // ----- the suspects -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); const pivot = new THREE.Group(); pivot.add(ch.root); scene.add(pivot);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.1 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const drunk = 1 + Math.min(0.6, (seat.sips || 0) * 0.04);
      return { seat, ch, pivot, tag, lane: lanes[i], drunk, d: 0, x: 0, th: 0, w: 0, push: 0, pt: 0, miss: 0, off: false, state: 'wait', fails: 0, passes: 0, fallT: 0, excT: 0, bt: Math.random() * 9, bl: 0 };
    });

    // ----- the HUD: a bodycam -----
    hud.insertAdjacentHTML('beforeend', `<div class="grain"></div><div class="glare"></div><div class="rec"><i></i>REC</div><div class="cam">BODYCAM 07 · UNIT 7<br><span class="ts"></span></div>
      <div class="test"></div><div class="say"></div>${F.map(() => '<div class="stamp"></div><div class="exc"></div>').join('')}`);
    const el = { ts: hud.querySelector('.ts'), test: hud.querySelector('.test'), say: hud.querySelector('.say'), stamps: [...hud.querySelectorAll('.stamp')], exc: [...hud.querySelectorAll('.exc')] };
    ctx.canvas.style.filter = 'contrast(1.2) saturate(.75) brightness(1.08)';
    const say = t => { el.say.textContent = t; el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); };

    let T = 0, phase = 'intro', pt = ctx.test ? 1 : 4, test = -1, tt = 0;
    const G = { scene, camera, done: false, results: [], headline: '', F, get phase() { return phase; }, get test() { return test; }, TESTS };
    for (const f of F) { ctx.screen(f.seat, { kind: 'stick', hint: 'Lean against the lean', buttons: [{ label: 'EXCUSE', sub: 'it will not help' }] }); ctx.status(f.seat, { msg: 'Step out of the vehicle' }); }
    say('Everybody out of the car. Line up on the white lines.');
    el.test.innerHTML = 'FIELD SOBRIETY<small>three tests</small>';

    function startTest() {
      test++; tt = 0; phase = 'count'; pt = ctx.test ? 0.8 : 2.6; const t = TESTS[test];
      el.test.innerHTML = `TEST ${test + 1}: ${t.name}<small>${test + 1} of 3</small>`; say(t.say);
      for (const f of F) { Object.assign(f, { bg: 0.4 + Math.random() * 0.85, d: 0, x: 0, th: (Math.random() - 0.5) * 0.06, w: 0, push: 0, pt: 0, miss: 0, off: false, state: 'walk', fallT: 0 }); f.st = null; ctx.status(f.seat, { msg: t.name }); }
      el.stamps.forEach(s => { s.className = 'stamp'; s.textContent = ''; });
    }
    function fail(f, why) {
      if (f.state !== 'walk') return; f.state = 'fail'; f.fails++; f.fallT = 0; ctx.vibrate(f.seat, 300); ctx.sfx('thud', 0.6, 0.8);
      const s = el.stamps[F.indexOf(f)]; s.textContent = why; s.className = 'stamp fail'; ctx.status(f.seat, { msg: 'FAILED: ' + why });
    }
    function pass(f) {
      if (f.state !== 'walk') return; f.state = 'pass'; f.passes++; ctx.sfx('ding', 0.4, 1.4);
      const s = el.stamps[F.indexOf(f)]; s.textContent = 'PASS'; s.className = 'stamp pass'; ctx.status(f.seat, { msg: 'Passed. Somehow.' });
    }
    // a bot: a lazy balancer that reacts late and sometimes overdoes it
    const botLean = (f, dt) => {
      if ((f.bobs = (f.bobs || 0) - dt) <= 0) { f.bobs = 0.24 + Math.random() * 0.3; f.bth = f.th; f.bw = f.w; f.bx = f.x; }
      return Math.max(-1, Math.min(1, -(f.bth * 3.4 * f.bg + f.bw * 0.7 + f.bx * 1.2) + Math.sin(T * 1.7 + f.bt) * 0.5));
    };

    const v3 = new THREE.Vector3();
    G.update = dt => {
      T += dt; tt += dt;
      if (phase === 'intro') { if ((pt -= dt) <= 0) startTest(); }
      else if (phase === 'count') { if ((pt -= dt) <= 0) { phase = 'walk'; ctx.banner('WALK', '', 0.8); ctx.sfx('ding'); } }
      else if (phase === 'verdict') { if ((pt -= dt) <= 0) { if (test < 2) startTest(); else end(); } }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }
      const t = TESTS[Math.max(0, test)], walking = phase === 'walk';
      // the road sways in test 3: it tilts the world, which pushes everyone the same way
      const sway = walking && t.sway ? Math.sin(tt * 0.9) * 0.09 + Math.sin(tt * 2.3) * 0.03 : 0;

      for (const f of F) {
        const st = f.ch.st, c = ctx.ctl(f.seat);
        if (c.pressed(0) || (f.seat.bot && Math.random() < dt * 0.03)) { const e = el.exc[F.indexOf(f)]; e.textContent = `"${EXCUSES[(Math.random() * EXCUSES.length) | 0]}"`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); f.excT = 2.2; ctx.tone({ type: 'triangle', f0: 260 + Math.random() * 200, f1: 200, dur: 0.18, vol: 0.05 }); }
        if ((f.excT -= dt) <= 0) el.exc[F.indexOf(f)].classList.remove('on');
        if (f.state === 'walk' && walking) {
          // the body: an upside-down pendulum with a mind of its own
          if ((f.pt -= dt) <= 0) { f.pt = 0.5 + Math.random() * 0.9; f.push = (Math.random() - 0.5) * 3.4 * t.k * f.drunk * HARD; }
          const lean = f.seat.bot ? botLean(f, dt) : Math.max(-1, Math.min(1, c.rx ?? c.x)); // raw stick: no glide lag in a balance game
          const acc = Math.sin(f.th) * 2.9 * t.k * f.drunk * HARD + f.push + sway * 14 + lean * 5.2 - f.w * 1.4;
          f.w += acc * dt; f.th += f.w * dt;
          f.x += f.th * 1.5 * dt; f.d = Math.min(LEN, f.d + dt * (0.95 - Math.min(0.5, Math.abs(f.th))));
          const offNow = Math.abs(f.x) > OFF; if (offNow && !f.off) { f.miss++; ctx.vibrate(f.seat, 80); ctx.tone({ type: 'square', f0: 220, f1: 160, dur: 0.12, vol: 0.05 }); const s = el.stamps[F.indexOf(f)]; s.textContent = `OFF THE LINE ${f.miss}/3`; s.className = 'stamp'; void s.offsetWidth; s.className = 'stamp warn'; } f.off = offNow;
          if (Math.abs(f.th) > FALL) fail(f, 'FELL OVER'); else if (f.miss >= 3) fail(f, 'OFF THE LINE'); else if (f.d >= LEN) pass(f);
          st.move = 'run'; st.rate = 4.5;
        } else if (f.state === 'fail') { f.fallT += dt; f.th += (Math.sign(f.th || 1) * 1.45 - f.th) * Math.min(1, dt * 6); st.move = 'tumble'; }
        else { f.th *= Math.exp(-dt * 4); st.move = f.state === 'pass' ? 'cheer' : phase === 'over' ? (f.passes === 3 ? 'cheer' : 'sulk') : 'stand'; }
        // place them: walking away from the camera (test 1 and 3) or backwards toward it (test 2)
        const start = t.dir < 0 ? Z0 : Z0 - LEN, z = start + t.dir * f.d;
        f.pivot.position.set(f.lane + f.x, 0, z); f.pivot.rotation.z = -f.th - sway; f.ch.root.rotation.y = PI; f.ch.update(T, dt);
        v3.set(f.lane + f.x, f.ch.height + 0.95, z).project(camera);
        const fi = F.indexOf(f), lift = n > 4 && fi % 2 ? 0.055 * innerHeight : 0; for (const e of [el.stamps[fi], el.exc[fi]]) { e.style.left = ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; e.style.top = Math.max(innerHeight * (e === el.exc[fi] ? 0.33 + (fi % 2) * 0.075 : 0.17), (0.5 - v3.y * 0.5) * innerHeight - lift * (e === el.exc[fi] ? 2.2 : 1)).toFixed(1) + 'px'; }
      }
      if (walking && F.every(f => f.state !== 'walk')) {
        phase = 'verdict'; pt = ctx.test ? 1.2 : 3.4; const ok = F.filter(f => f.state === 'pass').length;
        say(ok === n ? (n > 1 ? 'Huh. Everybody passed that one.' : 'Huh. You passed that one.') : ok === 0 ? 'Not one of you. Incredible.' : `${ok} of ${n} passed. The rest of you, stay right there.`);
      }
      // the bodycam: breathing, a slow drift, the road sway, the lights on the car
      rig.rotation.z = sway * 0.8 + Math.sin(T * 0.7) * 0.006; rig.position.set(Math.sin(T * 0.5) * 0.04, Math.sin(T * 1.6) * 0.02, 0); camera.lookAt(0, 0.55, -4.2);
      torch.target.position.set(Math.sin(T * 0.4) * 1.2, 0.6, -4 + Math.sin(T * 0.3) * 1.5);
      const fl = Math.floor(T * 6) % 4; red.intensity = fl < 2 ? 22 : 0; blue.intensity = fl < 2 ? 0 : 22; barR.visible = fl < 2; barB.visible = fl >= 2;
      const d = new Date(Date.UTC(2026, 11, 14, 2, 13, 0) + T * 1000); el.ts.textContent = d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
    };
    function end() {
      phase = 'over'; pt = ctx.test ? 1.2 : 4; const clean = F.filter(f => f.passes === 3), top = Math.max(...F.map(f => f.passes));
      G.results = F.map(f => ({ id: f.seat.uid, take: f.fails, give: f.passes === 3 ? 2 : 0, win: f.passes === 3 || (!clean.length && f.passes === top && top > 0), note: `Passed ${f.passes} of 3` }));
      G.headline = clean.length ? `${clean.map(f => f.seat.name).join(' & ')} passed every test` : `Nobody passed all three. Best was ${top} of 3`;
      el.test.innerHTML = clean.length ? `FREE TO GO<small>${clean.map(f => f.seat.name).join(' & ')}</small>` : 'EVERYBODY IN THE CAR<small>nobody passed all three</small>';
      say(clean.length ? 'Alright. You are free to go. The rest of you, in the car.' : 'That is enough. Everybody in the car.');
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f.passes === 3 ? 'Free to go' : 'In the car', body: `You passed ${f.passes} of 3 tests.` });
    }
    G.dispose = () => { ctx.canvas.style.filter = ''; for (const f of F) { f.ch.dispose(); f.tag.material.map.dispose(); f.tag.material.dispose(); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); torch.dispose(); };
    return G;
  },
};
