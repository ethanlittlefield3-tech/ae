// ---------- FIELD SOBRIETY: a full traffic stop, and one of you is the cop ----------
// Straight after BLUE LIGHTS: everybody got pulled over. The TV is the officer's bodycam, and the officer is a player.
// Each STOP a different player wears the badge: the car rolls up, everybody else climbs out, and the cop picks the
// tests off their phone (three offered, pick one, twice a stop). While a test runs the cop's stick aims the flashlight
// (and the penlight in FOLLOW THE LIGHT) and HEY! startles whoever is lit up. Suspects fail a test or pass it; a suspect
// who fails every test at a stop is BOOKED, and the cop hands out a sip for each one. With one player the cop is a bot.
// Tests (each is stick + one button at most):
//   line  WALK THE LINE    the body leans by itself (an upside-down pendulum): push the stick against the lean
//   leg   ONE LEG STAND    the same pendulum standing still, and hold LEG UP for ten seconds
//   eyes  FOLLOW THE LIGHT the stick is where you look: keep your eyes on the cop's penlight
//   nose  TOUCH YOUR NOSE  the finger swings past the nose: TOUCH when it is on it, 2 of 3
//   blow  BLOW IN THIS     hold BLOW and let go in the green: too much is a fail, too little is another go
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { skyDome, starField, halos, pools, glowTex, moonCard } from '../dress.js';

const PI = Math.PI, LEN = 5.5, OFF = 0.36, FALL = 0.78, ROW_Z = -3, Z0 = -1.6, CAR = [1.2, -9], ROLL = 2.4, SEEN = 0.13, LAMPS = [-6, -19, -32, -45];
const G_ = { box: (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl: (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s) };
const TESTS = {
  line: { name: 'WALK THE LINE', sub: 'walk to the cone', say: 'Heel to toe, all the way to the cone. Eyes on your feet.', hint: 'Tipping left? Push right', how: 'Tipping left? Push the stick right. Small pushes.', tell: 'Get to the cone without falling.\n\nStick: push the other way when you tip', dur: 13 },
  leg: { name: 'ONE LEG STAND', sub: 'one foot up for ten seconds', say: 'Lift one foot and count to ten. Out loud. Do not put it down.', hint: 'Tipping left? Push right', how: 'Hold LEG UP. Tipping left? Push the stick right.', tell: 'Stay up for ten seconds.\n\nLEG UP: hold it the whole time\nStick: push the other way when you tip', btn: { label: 'LEG UP', sub: 'hold it' }, dur: 10 },
  eyes: { name: 'FOLLOW THE LIGHT', sub: 'keep your eyes on it', say: 'Follow the light with your eyes. Only your eyes. Not your whole body.', hint: 'Look left and right', how: 'Stick: keep the blue dot on the white light.', tell: 'Follow the light with your eyes.\n\nStick: keep the blue dot on the white light', dur: 10 },
  nose: { name: 'TOUCH YOUR NOSE', sub: 'get 2 out of 3', say: 'Arms out. Touch your nose when I say. Your nose. That is your ear.', hint: 'You do not need this', how: 'Press TOUCH when the dot is in the green.', tell: 'Touch your nose 2 times out of 3.\n\nTOUCH: press when the dot is in the green', btn: { label: 'TOUCH', sub: 'when it is green' }, dur: 11 },
  blow: { name: 'BLOW IN THIS', sub: 'let go in the green', say: 'Blow in the tube. Keep going. I will tell you when. I will not tell you when.', hint: 'You do not need this', how: 'Hold BLOW. Let go in the green.', tell: 'Blow just enough.\n\nBLOW: hold it, let go in the green', btn: { label: 'BLOW', sub: 'hold, let go in the green' }, dur: 12 },
};
// (CAR: where the car stops, ROLL: how long it takes to roll in. SEEN: a press takes about this long to get from a thumb to the TV,
// so TOUCH and BLOW are judged by what the TV showed over that time: a press that looked right counts)
const KEYS = Object.keys(TESTS);
// how long the talking lasts (seconds): long enough to read the TV, look at the phone and look back
const WAIT = { intro: 5, pull: 5.5, choose: 14, count: 9, how: 5, verdict: 4.2, booked: 5.5, over: 5 }, FAST = { intro: 1, pull: 1.2, choose: 6, count: 1, how: 0.5, verdict: 1, booked: 1.2, over: 1.2 };
const EXCUSES = ['I only had two', 'These are NEW shoes', 'The line is crooked', 'I am the designated driver', 'Is this being recorded?', 'My cousin is a cop', 'It was mostly ice', 'I have an inner ear thing', 'Do you know who I am', 'Officer I can explain', 'That is not my car', 'I was driving them home'];
const CARS = ['sedan', 'hatchback-sports', 'suv', 'taxi'], CAR_COL = [0x7a2a2a, 0x2a4a7a, 0x4a6a2a, 0x7a6a2a];

export default {
  id: 'sobriety', title: 'FIELD SOBRIETY', color: '#EDF3EA', phoneBg: '#0B0F14', music: 'sobriety', musicVol: 0.32,
  tagline: 'One of you has the badge. Everybody out of the car.',
  tags: ['Traffic stop', 'One cop', 'Everyone else blows'],
  story: 'The whole car got pulled over. One of you is the cop.',
  how: ['THE COP: pick a test. Then shine your light on people and yell HEY! to scare them.', 'EVERYONE ELSE: do the test. Your phone tells you how.', 'Fail every test of a stop and you are arrested.', 'A new cop every stop.'],
  phone: 'SUSPECT\nStick and button: do the test\n\nCOP\nPick a test\nStick: aim your light\nHEY!: scare someone',
  drinks: 'Fail a test: drink 1. The cop hands out 1 for every arrest, or drinks 1 for none.',
  wins: 'Pass your tests, or arrest the most as the cop.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), HARD = ctx.opt('wobble', 1), TEST = ctx.test, HOLD = TEST ? FAST : WAIT;
    const STOPS = Math.max(1, Math.min(n, ctx.opt('sobstops', n === 1 ? 2 : Math.min(3, n)))), PER = Math.max(1, Math.min(3, ctx.opt('sobtests', 2)));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c1220); scene.fog = new THREE.Fog(0x111a2b, 10, 36); // the fog is the horizon's colour: far things fade into the sky, not into black
    const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 60); camera.position.set(0, 1.85, 3.4);
    const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
    scene.add(new THREE.HemisphereLight(0x8a9ac8, 0x2a2622, 2.7)); // enough moonlight that the suspects at the ends of the line still read
    const torch = new THREE.SpotLight(0xfff4dc, 40, 26, 0.33, 0.75, 1.2); torch.position.set(0.5, 1.6, 2.1); torch.target.position.set(0, 0.6, -4); torch.castShadow = L.sh; torch.shadow.mapSize.set(L.map, L.map); scene.add(torch, torch.target);
    const bar = new THREE.PointLight(0xff2a2a, 22, 16, 1.4), RED = new THREE.Color(0xff2a2a), BLUE = new THREE.Color(0x2a5aff); bar.position.set(5.9, 1.9, 1.3); scene.add(bar); // the squad car's light bar: one light that changes colour (red and blue are never on together, and each light costs a tenth of the frame)
    // the nearest street lamp warms the line-up from the left. (The squad car's headlights are painted on the road as light pools,
    // not lit: a sixth light cost a tenth of the frames on a software-drawn TV and showed little on the suspects)
    const lamp = new THREE.PointLight(0xffa24a, 16, 15, 1.5); lamp.position.set(-6.7, 5, -6); scene.add(lamp);
    const own = [], keep = o => { own.push(o); return o; };
    let dead = false;

    // ----- the roadside: a wet road under sodium lamps, reflector posts, a guard rail, pines against a town's glow -----
    {
      const g = new THREE.Group();
      g.add(P(G_.box(0.15, 0.02, 80), 0xd8c23a, [-6.4, 0.01, -28]), P(G_.box(0.15, 0.02, 80), 0xd8c23a, [6.4, 0.01, -28]));
      for (let z = 6; z > -64; z -= 3.2) g.add(P(G_.box(0.12, 0.02, 1.6), 0xe6e6e6, [-6.9, 0.012, z]));
      g.add(P(G_.box(14, 0.04, 80), 0x1c2a18, [-14, -0.02, -28]), P(G_.box(14, 0.04, 80), 0x1c2a18, [14, -0.02, -28]), P(G_.box(1.1, 0.03, 80), 0x34322c, [7.5, -0.01, -28]), P(G_.box(1.1, 0.03, 80), 0x34322c, [-7.5, -0.01, -28]));
      for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * (9 + (i * 7.3) % 6), z = -4 - (i * 3.7) % 24, h = 3 + (i * 1.7) % 3; g.add(P(G_.cone(1.2, h, 8), 0x0c160e, [x, h / 2, z]), P(G_.cone(0.85, h * 0.55, 8), 0x10201a, [x, h * 0.95, z])); }
      // a second, taller tree line behind: it stands out against the town's glow (with a gap where the moon hangs)
      for (let i = 0; i < 34; i++) { const x = (i % 2 ? 1 : -1) * (15 + (i * 5.9) % 9), z = -8 - (i * 4.3) % 44, h = 5 + (i * 2.3) % 4; if (Math.abs(Math.atan2(-x, 3.4 - z) - 0.43) > 0.1) g.add(P(G_.cone(1.6, h, 7), 0x0a130d, [x, h / 2, z])); }
      // the guard rail on the right shoulder, and white posts with reflectors on both sides
      g.add(P(G_.box(0.06, 0.3, 66), 0x8a9098, [8.3, 0.62, -25]));
      for (let z = 4; z > -58; z -= 4) g.add(P(G_.box(0.12, 0.55, 0.12), 0x5a5e64, [8.4, 0.27, z]));
      for (let z = 2; z > -60; z -= 8) for (const x of [-8.1, 7.7]) g.add(P(G_.box(0.12, 1.0, 0.12), 0xdedede, [x, 0.5, z]), P(G_.box(0.13, 0.14, 0.02), 0x202020, [x, 0.86, z + 0.065]));
      // street lamps down the left shoulder: pole, arm, head
      for (const z of LAMPS) g.add(P(G_.cyl(0.08, 0.12, 5.4, 8), 0x3a3d44, [-8.6, 2.7, z]), P(G_.box(1.9, 0.08, 0.08), 0x3a3d44, [-7.7, 5.35, z]), P(G_.box(0.7, 0.12, 0.3), 0x2c2e33, [-6.9, 5.27, z]));
      scene.add(bake(g, [], { shadows: false })); g.children.forEach(m => { m.receiveShadow = true; });
      // the road itself is wet: its own glossy material, so the lights streak on it
      const road = new THREE.Mesh(keep(G_.box(14, 0.05, 80)), keep(new THREE.MeshStandardMaterial({ color: 0x353840, roughness: 0.34, metalness: 0.1 }))); road.position.set(0, -0.025, -28); road.receiveShadow = true; scene.add(road);
      // the sky: deep blue overhead, a dull orange where the town is, stars, the moon
      scene.add(skyDome(keep, [[-1, 0x05070b], [-0.03, 0x111a2b], [0.02, 0x16203a], [0.12, 0x0e1628], [0.4, 0x080c18], [1, 0x04060b]], { r: 52, glow: { dir: [0.55, -1], color: 0x4a3024, amount: 0.75, spread: 4, height: 9 } }));
      scene.add(starField(keep, 320, { r: 50, minY: 0.07, size: 2 }), moonCard(keep, [-19, 9.4, -38], 1.9, { at: [0, 1.85, 3.4] }));
      // the lamps' glow, the pools they leave on the road, the reflectors catching the headlights, the town far away
      const tex = glowTex(keep), fade = z => Math.max(0.18, 1 - (-z - 4) / 46);
      scene.add(halos(keep, [...LAMPS.map(z => [-6.9, 5.12, z, 1.5, 0xffa450, 0.9 * fade(z)]), ...LAMPS.map(z => [-6.9, 5.18, z, 0.32, 0xfff0d0, 1.4])], { at: [0, 1.85, 3.4], tex }));
      const refl = []; for (let z = 2; z > -60; z -= 8) for (const x of [-8.1, 7.7]) refl.push([x, 0.86, z + 0.08, 0.09, x > 0 ? 0xffb040 : 0xffffff, 0.9 * fade(z)]);
      scene.add(halos(keep, refl, { at: [0, 1.85, 3.4], tex }));
      // the lamps' pools, and the squad car's headlights stretching up the road from the bottom right corner (it is parked just off the frame)
      scene.add(pools(keep, [...LAMPS.map(z => [-5.2, z, 4.2, 3.6, 0xff9038, 0.42 * fade(z)]), [3.5, -4.6, 1.5, 4.8, 0xd8e2ff, 0.3, 0.02, 0.25], [4.9, -4.9, 1.5, 4.8, 0xd8e2ff, 0.3, 0.02, 0.25], [4.3, -1.6, 2.4, 2.2, 0xd8e2ff, 0.22, 0.02, 0.25], [0.6, -2.6, 6.5, 3.2, 0xb8c6ee, 0.2, 0.018]], { tex }));
    }
    // the painted lines and cones are their own group: they only show for WALK THE LINE
    const lineG = new THREE.Group(); scene.add(lineG);
    function paintLines(xs) {
      lineG.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); lineG.clear();
      const g = new THREE.Group();
      for (const x of xs) g.add(P(G_.box(0.1, 0.02, LEN + 0.4), 0xf4f4f4, [x, 0.015, Z0 - LEN / 2]), P(G_.cone(0.18, 0.45), 0xff6a2b, [x, 0.22, Z0 - LEN - 0.55]), P(G_.box(0.4, 0.025, 0.08), 0xf4f4f4, [x, 0.016, Z0 + 0.15]));
      lineG.add(bake(g, [], { shadows: false }));
    }
    // cars from the library, merged to one mesh each: the squad car on the shoulder and the car they all came out of
    async function loadCar(name, len) {
      const m = await ctx.lib(`kenney-car-kit/${name}.glb`, { shadows: false }); m.updateMatrixWorld(true); const geos = []; let mat = null;
      m.traverse(o => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); geos.push(g); mat = mat || o.material; } });
      const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); g.computeBoundingBox(); const b = g.boundingBox, alongX = b.max.x - b.min.x > b.max.z - b.min.z, l = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      g.translate(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2); if (alongX) g.rotateY(-PI / 2); g.scale(len / l, len / l, len / l); keep(g);
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = L.sh; mesh.receiveShadow = true;
      await ctx.renderer.compileAsync(mesh, camera, scene).catch(() => { }); // (its shaders are made before it is shown: made on its first frame, they held the picture up for half a second)
      return mesh;
    }
    const squad = new THREE.Group(); squad.position.set(5.9, 0, 1.4); squad.rotation.y = 0.25; scene.add(squad);
    const barR = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.12, 0.25)), keep(new THREE.MeshBasicMaterial({ color: 0xff2020 }))), barB = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.12, 0.25)), keep(new THREE.MeshBasicMaterial({ color: 0x2050ff })));
    barR.position.set(-0.3, 1.55, 0); barB.position.set(0.3, 1.55, 0); squad.add(barR, barB);
    loadCar('police', 4.4).then(m => { if (!dead) squad.add(m); }).catch(e => console.warn('sobriety police', e));
    const theirs = new THREE.Group(); theirs.position.set(-3.6, 0, 9); theirs.rotation.y = PI; theirs.visible = false; scene.add(theirs);
    const cars = {}; const tail = new THREE.Mesh(keep(new THREE.BoxGeometry(1.5, 0.1, 0.05)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a1a }))); tail.position.set(0, 0.75, -2.15); theirs.add(tail);
    // (each car is loaded a stop ahead, so it is there when it is its turn to roll in)
    function fetchCar(k) { const name = CARS[k % CARS.length]; if (cars[name]) return; cars[name] = new THREE.Group(); cars[name].visible = false; theirs.add(cars[name]); loadCar(name, 4.2).then(m => { if (!dead) cars[name].add(m); }).catch(e => console.warn('sobriety car', e)); }
    function carFor(k) { fetchCar(k); for (const [name, c] of Object.entries(cars)) c.visible = name === CARS[k % CARS.length]; carT = 0; if (k + 1 < STOPS) fetchCar(k + 1); }
    let carT = -1; // seconds since the car on this stop came round from behind the officer (-1: no car yet)
    // the penlight for FOLLOW THE LIGHT
    const pen = new THREE.Mesh(keep(new THREE.SphereGeometry(0.075, 12, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff }))); pen.visible = false; scene.add(pen);
    { const glow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex(keep), color: 0xffeeb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.scale.setScalar(0.85); pen.add(glow); }
    // the officer's hand and flashlight, low in the corner of the picture: it wears the cop's colour and points where the beam does
    const arm = new THREE.Group(), glove = new THREE.Mesh(keep(new THREE.SphereGeometry(0.105, 14, 10)), keep(new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8 })));
    { const g = new THREE.Group(), lay = { r: [PI / 2, 0, 0] };
      g.add(P(G_.cyl(0.075, 0.1, 0.5, 12), 0x24304e, [0, 0, 0.32], lay), P(G_.cyl(0.082, 0.082, 0.05, 12), 0xc8a03a, [0, 0, 0.1], lay), P(G_.cyl(0.032, 0.032, 0.34, 12), 0x3a3e46, [0, 0.03, -0.12], lay), P(G_.cyl(0.055, 0.034, 0.1, 12), 0x4a4f58, [0, 0.03, -0.32], lay));
      arm.add(bake(g, [], { shadows: false }), glove); glove.scale.set(1, 0.95, 1.1);
      const lens = new THREE.Mesh(keep(new THREE.CircleGeometry(0.05, 16)), keep(new THREE.MeshBasicMaterial({ color: 0xfff6dc }))); lens.position.set(0, 0.03, -0.371); lens.rotation.y = PI; arm.add(lens); arm.visible = false; camera.add(arm); }

    // ----- everybody: suspects one stop, the cop the next -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh ? 'lite' : false }); const pivot = new THREE.Group(); pivot.add(ch.root); scene.add(pivot);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.1 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const drunk = 1 + Math.min(0.6, (seat.sips || 0) * 0.04);
      pivot.position.set(1.2, 0, -28); pivot.visible = false;
      return { i, seat, ch, pivot, tag, drunk, px: 1.2, pz: -28, ty: 0, tx: 0, tz: 0, lane: 0, d: 0, x: 0, th: 0, w: 0, push: 0, pt: 0, miss: 0, off: false, face: 0, failT: 0, fell: false, acted: seat.bot || false, state: 'out', fails: 0, passes: 0, tests: 0, booked: 0, busts: 0, stopFails: 0, excT: 0, bt: Math.random() * 9, k: {} };
    });
    // who wears the badge each stop: shuffled, one each, a bot if you play alone
    const order = F.slice().sort(() => Math.random() - 0.5);

    // ----- the HUD: a bodycam -----
    hud.insertAdjacentHTML('beforeend', `<div class="flash"></div><div class="grain"></div><div class="glare"></div><div class="rec"><i></i>REC</div><div class="cam"><span class="who"></span><br><span class="ts"></span></div>
      <div class="test"></div><div class="cards"></div><div class="say"></div><div class="hey">HEY!</div><div class="cut"></div>${F.map(() => '<div class="stamp"></div><div class="exc"></div><div class="mt"><b class="band"></b><b class="mk"></b><b class="dot"></b><span class="tx"></span></div>').join('')}`);
    const el = { flash: hud.querySelector('.flash'), ts: hud.querySelector('.ts'), who: hud.querySelector('.who'), test: hud.querySelector('.test'), cards: hud.querySelector('.cards'), say: hud.querySelector('.say'), hey: hud.querySelector('.hey'), cut: hud.querySelector('.cut'), stamps: [...hud.querySelectorAll('.stamp')], exc: [...hud.querySelectorAll('.exc')], mt: [...hud.querySelectorAll('.mt')] };
    for (const f of F) { const m = el.mt[f.i]; f.m = { box: m, band: m.querySelector('.band'), mk: m.querySelector('.mk'), dot: m.querySelector('.dot'), tx: m.querySelector('.tx') }; }
    // the page is only touched when something changed
    const put = (e, k, v) => { const c = e._put ||= {}; if (c[k] !== v) { c[k] = v; e.style[k] = v; } }, tally = (m, h) => { if (m.last !== h) { m.last = h; m.tx.innerHTML = h; } };
    const marks = (f, of = 3) => '<i>✕</i>'.repeat(f.miss) + '<u>·</u>'.repeat(Math.max(0, of - f.miss));
    // (no CSS filter on the picture: the bodycam's grade cost a quarter of the frames on a slow TV, so the lights and the fog carry it)
    const say = (t, who) => { el.say.dataset.who = who || 'OFFICER'; el.say.textContent = t; el.say.classList.remove('on'); void el.say.offsetWidth; el.say.classList.add('on'); };
    const stamp = (f, text, cls) => { const s = el.stamps[f.i]; s.textContent = text; s.className = 'stamp'; void s.offsetWidth; s.className = 'stamp ' + cls; };

    let T = 0, phase = 'intro', pt = HOLD.intro, tt = 0, stop = -1, done = 0, key = null, offered = [], used = [], cop = null, sus = [], heys = 0, told = false, ticks = 0, leaving = false; const seen = new Set();
    const aim = { x: 0, v: 0, hey: 0, bot: 0, tgt: null, rest: 0, drift: 0 }, view = { half: 4.2, z: 0, y: 0.95 };
    const G = { scene, camera, done: false, results: [], headline: '', F, TESTS, get phase() { return phase; }, get test() { return key; }, get cop() { return cop; }, get stop() { return stop; }, get offered() { return offered; }, get sus() { return sus; }, get heys() { return heys; }, order };
    const copName = () => cop ? cop.seat.name : 'THE SERGEANT';
    for (const f of F) { ctx.screen(f.seat, { kind: 'wait', title: 'The cops stopped you', body: 'Watch the TV.' }); ctx.status(f.seat, { msg: 'Watch the TV' }); }
    el.test.innerHTML = `FIELD SOBRIETY<small>${STOPS} stop${STOPS > 1 ? 's' : ''}, ${PER} test${PER > 1 ? 's' : ''} each</small>`; el.who.textContent = 'BODYCAM 07';
    say('Dispatch, I have got a car full of them. Going to need a minute.', 'DISPATCH');

    // ----- screens -----
    function suspectScreen(f) {
      const t = key && TESTS[key];
      ctx.screen(f.seat, { kind: 'stick', hint: t ? t.hint : 'Wait for the test', buttons: [...(t && t.btn ? [t.btn] : []), { label: 'EXCUSE', sub: 'just for fun' }] });
    }
    function copScreen() {
      if (!cop) return;
      if (phase === 'choose') ctx.screen(cop.seat, { kind: 'pick', title: 'YOU ARE THE COP', body: `Pick a test for them (${done + 1} of ${PER}).`, cols: 1, keep: true, options: offered.map(k => ({ id: 't:' + k, label: TESTS[k].name, sub: TESTS[k].sub })) });
      else ctx.screen(cop.seat, { kind: 'stick', hint: 'Aim your light', buttons: [{ label: 'HEY!', sub: 'scare who is lit up' }] });
    }
    const allScreens = () => { for (const f of sus) suspectScreen(f); copScreen(); };

    // ----- the flow: stop > (choose > count > go > verdict) x PER > booked -----
    const lanes = k => [0, 0, 2.3, 2, 1.75, 1.5, 1.25, 1.2][k] || 1.2; // room to fall over without landing on a friend
    function startStop() {
      stop++; done = 0; used = []; key = null; cop = n === 1 ? null : order[stop % n]; sus = F.filter(f => f !== cop);
      const ns = sus.length, LANE = lanes(ns);
      sus.forEach((f, j) => { f.lane = (j - (ns - 1) / 2) * LANE; f.state = 'idle'; f.stopFails = 0; f.out = ROLL * 0.85 + j * 0.16; f.px = CAR[0] + (j % 2 ? 1.05 : -1.05); f.pz = CAR[1] + 0.6 - (j >> 1) * 0.5; f.th = 0; f.pivot.visible = false; });
      if (cop) { cop.state = 'cop'; cop.pivot.visible = false; }
      glove.material.color.set(cop ? ctx.color(cop.seat) : 0xb98a62); arm.visible = true;
      for (const f of F) { el.stamps[f.i].className = 'stamp'; f.m.box.className = 'mt'; }
      paintLines(sus.map(f => f.lane)); lineG.visible = false;
      if (stop || carT < 0) carFor(stop); if (stop) { el.cut.classList.remove('on'); void el.cut.offsetWidth; el.cut.classList.add('on'); }
      aim.x = 0; phase = 'pull'; pt = HOLD.pull;
      el.who.textContent = cop ? `BODYCAM · OFFICER ${cop.seat.name.toUpperCase()}` : 'BODYCAM · THE SERGEANT';
      el.test.innerHTML = `STOP ${stop + 1} OF ${STOPS}<small>${cop ? cop.seat.name + ' is the cop' : 'pass the tests'}</small>`;
      say(cop ? `Everybody out of the car. ${cop.seat.name} is the cop.` : 'License and registration. Out of the car.', copName().toUpperCase());
      for (const f of sus) { ctx.status(f.seat, { msg: 'Get ready for a test' }); suspectScreen(f); }
      if (cop) { ctx.status(cop.seat, { msg: 'YOU ARE THE COP' }); ctx.screen(cop.seat, { kind: 'wait', title: 'YOU ARE THE COP', body: 'Pick a test for them. Then make them fail it.' }); ctx.vibrate(cop.seat, 200); }
      ctx.sfx('ding', 0.5, 0.7); ctx.tone({ type: 'sawtooth', f0: 420, f1: 980, dur: 0.28, vol: 0.035 }); ctx.tone({ type: 'sawtooth', f0: 980, f1: 380, dur: 0.34, vol: 0.035, at: 0.28 });
    }
    function startChoose() {
      const left = KEYS.filter(k => !used.includes(k)); offered = left.sort(() => Math.random() - 0.5).slice(0, 3); key = null;
      phase = 'choose'; pt = HOLD.choose; ticks = 0; lineG.visible = false; pen.visible = false;
      el.test.innerHTML = `${cop ? cop.seat.name.toUpperCase() : 'THE SERGEANT'} PICKS A TEST<small>stop ${stop + 1} of ${STOPS}, test ${done + 1} of ${PER}</small>`;
      el.cards.innerHTML = offered.map(k => `<div class="card" data-k="${k}"><b>${TESTS[k].name}</b><small>${TESTS[k].sub}</small></div>`).join(''); el.cards.classList.add('on');
      allScreens(); aim.bot = TEST ? 0.6 : 3 + Math.random();
      for (const f of sus) {
        f.state = 'idle'; f.m.box.className = 'mt'; f.pivot.visible = true;
        ctx.status(f.seat, { msg: done && f.stopFails >= PER - 1 ? 'Fail again and you are arrested' : 'Get ready for a test' });
      }
    }
    function choose(k) {
      if (phase !== 'choose' || !offered.includes(k)) return; key = k; used.push(k);
      el.cards.querySelectorAll('.card').forEach(c => c.classList.toggle('sel', c.dataset.k === k)); ctx.sfx('click', 0.7);
      phase = 'count'; pt = HOLD.count; told = false; ticks = 4; const t = TESTS[k];
      el.test.innerHTML = `${t.name}<small>${t.sub}</small>`; say(t.say, copName().toUpperCase());
      lineG.visible = k === 'line'; pen.visible = k === 'eyes';
      for (const f of sus) { Object.assign(f, { bg: 0.4 + Math.random() * 0.85, d: 0, x: 0, th: (Math.random() - 0.5) * 0.06, w: 0, push: 0, pt: 0, miss: 0, off: false, state: 'ready', k: {} }); el.stamps[f.i].className = 'stamp'; ctx.status(f.seat, { msg: t.name }); }
      aim.count = 0; aim.rest = 0; aim.drift = 0; setup(k); allScreens(); if (cop) ctx.status(cop.seat, { msg: k === 'eyes' ? 'Your stick moves the light' : 'Light one up, then HEY!' });
      // a test nobody has done yet, or a new cop: hold still while everyone reads their own job, then only the short count
      if (!seen.has(k) || !done) { ctx.brief({ title: t.name, text: t.how, each: s => cop && s === cop.seat ? { title: 'YOU ARE THE COP', body: `Make them fail.\n\n${k === 'eyes' ? 'Stick: move the light they must follow' : 'Stick: aim your light'}\nHEY!: scare the one in your light` } : { title: t.name, body: t.tell } }); if (!TEST) pt = HOLD.how; }
      seen.add(k);
    }
    G.choose = k => choose(k); // tests: pick for the cop
    G.onPick = (s, id) => { if (cop && s === cop.seat && id.startsWith('t:')) { cop.acted = true; choose(id.slice(2)); } };
    function fail(f, why) {
      if (f.state !== 'walk') return; f.state = 'fail'; f.failT = 0; f.fell = why === 'FELL OVER'; f.fails++; f.tests++; f.stopFails++; ctx.vibrate(f.seat, 300); ctx.sfx('thud', 0.6, 0.8);
      stamp(f, why, 'fail'); ctx.status(f.seat, { msg: 'FAILED: ' + why }); f.m.box.className = 'mt';
    }
    function pass(f) {
      if (f.state !== 'walk') return; f.state = 'pass'; f.passes++; f.tests++; ctx.sfx('ding', 0.4, 1.4);
      stamp(f, 'PASS', 'pass'); ctx.status(f.seat, { msg: 'PASSED' }); f.m.box.className = 'mt';
    }
    const warn = (f, text) => { stamp(f, text, 'warn'); ctx.vibrate(f.seat, 80); ctx.tone({ type: 'square', f0: 220, f1: 160, dur: 0.12, vol: 0.05 }); };
    function endStop() {
      const booked = sus.filter(f => f.stopFails >= PER); booked.forEach(f => { f.booked++; stamp(f, 'ARRESTED', 'fail'); f.state = 'booked'; });
      if (cop) cop.busts += booked.length;
      phase = 'booked'; pt = HOLD.booked; lineG.visible = false; pen.visible = false; key = null;
      el.test.innerHTML = booked.length ? `ARRESTED: ${booked.length}<small>${booked.map(f => f.seat.name).join(', ')}</small>` : 'NOBODY ARRESTED<small>nobody failed every test</small>';
      say(booked.length ? `${booked.map(f => f.seat.name).join(', ')}: hands behind your back.` : 'Fine. Get out of here. All of you.', copName().toUpperCase());
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f === cop ? `You arrested ${booked.length}` : booked.includes(f) ? 'ARRESTED' : f.state === 'out' ? 'Watch the TV' : 'Not arrested', body: stop + 1 < STOPS ? 'Next stop: a new cop.' : 'That was the last stop.' });
    }

    // ----- each test: setup, then a step per suspect, then what happens when the clock runs out -----
    const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
    // each stop is a little quicker than the one before: the light, the finger and the needle (never the balance tests)
    const pace = () => 1 + 0.14 * Math.min(3, Math.max(0, stop));
    function setup(k) {
      for (const f of sus) {
        const m = f.m; m.box.className = 'mt mt-' + k; tally(m, ''); m.hot = false; m.dot.classList.remove('hot');
        if (k === 'nose') Object.assign(f.k, { ph: Math.random() * 6, sp: (2 + Math.random() * 0.7) * f.drunk * HARD * pace(), seen: [], got: '', tries: 0, hits: 0, win: 0, touch: 0 });
        if (k === 'blow') Object.assign(f.k, { fill: 0, tries: 0, lo: 0.6 - 0.04 * (f.drunk - 1), hi: 0.76 - 0.06 * (f.drunk - 1), rate: (0.3 + Math.random() * 0.1) * pace(), seen: [], blowing: false });
        if (k === 'eyes') Object.assign(f.k, { g: 0, lostT: 0 });
        if (k === 'leg') Object.assign(f.k, { down: 0, grace: 1.2 });
        if (k === 'blow') { m.band.style.left = (f.k.lo * 100) + '%'; m.band.style.width = ((f.k.hi - f.k.lo) * 100) + '%'; }
        else if (k === 'nose') { m.band.style.left = '41%'; m.band.style.width = '18%'; }
        else if (k === 'eyes') m.band.style.width = '0'; else { m.band.style.left = '27%'; m.band.style.width = '46%'; }
        put(m.dot, 'left', k === 'blow' ? '0%' : '50%');
      }
    }
    // a bot suspect: a lazy balancer that reacts late and sometimes overdoes it
    const botLean = (f, dt) => {
      if ((f.bobs = (f.bobs || 0) - dt) <= 0) { f.bobs = 0.24 + Math.random() * 0.3; f.bth = f.th; f.bw = f.w; f.bx = f.x; }
      return clamp(-(f.bth * 3.4 * f.bg + f.bw * 0.7 + f.bx * 1.2) + Math.sin(T * 1.7 + f.bt) * 0.5);
    };
    function pendulum(f, dt, lean, k) {
      const sway = 1 + (f.drunk - 1) * 0.4; // (all of it, and nobody could stand up any more after fifteen sips)
      if ((f.pt -= dt) <= 0) { f.pt = 0.5 + Math.random() * 0.9; f.push = (Math.random() - 0.5) * 2.3 * k * sway * HARD; }
      const acc = Math.sin(f.th) * 2 * k * sway * HARD + f.push + lean * 3.6 - f.w * 1.5; f.w += acc * dt; f.th += f.w * dt;
      return Math.abs(f.th) > FALL;
    }
    // what the TV showed over the last moments (a press is on its way that long)
    const remember = (K, v) => { K.seen.push([T, v]); while (K.seen.length > 1 && K.seen[0][0] < T - SEEN) K.seen.shift(); };
    // the balance meter: the dot is the way you tip, and it leaves the green well before you go over
    const tilt = f => { put(f.m.dot, 'left', (50 + clamp(f.th / FALL) * 46).toFixed(1) + '%'); const hot = Math.abs(f.th) > FALL * 0.5; if (f.m.hot !== hot) { f.m.hot = hot; f.m.dot.classList.toggle('hot', hot); } };
    function step(f, dt, c, bot) {
      const lean = bot ? botLean(f, dt) : clamp(c.x) * (0.55 + 0.45 * Math.abs(clamp(c.x))), // (a small push is a small lean)
        b0 = bot ? null : c.down(0), p0 = !bot && c.pressed(0), m = f.m;
      if (key === 'line') {
        if (bot || Math.abs(c.x) > 0.1) f.k.steered = true;
        if (pendulum(f, dt, lean, 1)) return fail(f, 'FELL OVER');
        f.x += f.th * 1.5 * dt; f.d = Math.min(LEN, f.d + dt * (0.95 - Math.min(0.5, Math.abs(f.th))));
        const offNow = Math.abs(f.x) > OFF; if (offNow && !f.off) { f.miss++; warn(f, `OFF THE LINE ${f.miss}/3`); } f.off = offNow;
        tilt(f); tally(m, marks(f));
        if (f.miss >= 3) fail(f, 'OFF THE LINE'); else if (f.d >= LEN) { if (f.k.steered) pass(f); else fail(f, 'SLEEPWALKING'); } // (a phone nobody touched got there by luck once in a while)
      } else if (key === 'leg') {
        const K = f.k, up = bot ? (f.k.botUp = (f.k.botUp ?? true) ? Math.random() > dt * 0.25 : Math.random() < dt * 3) : b0;
        if (pendulum(f, dt, lean, 1.15)) return fail(f, 'FELL OVER');
        f.x *= Math.exp(-dt * 3); K.grace -= dt; K.up = !!up;
        if (!up && K.grace <= 0) { K.down++; if (K.down >= 3) return fail(f, 'FOOT DOWN'); warn(f, `FOOT DOWN ${K.down}/3`); K.grace = 1; }
        f.miss = K.down; tilt(f); tally(m, marks(f));
      } else if (key === 'eyes') {
        const K = f.k, want = bot ? clamp(aim.x + Math.sin(T * 2 + f.bt) * 0.12) : clamp(c.x);
        K.g += (want - K.g) * Math.min(1, dt * (bot ? 6 : 8)); const shown = clamp(K.g + Math.sin(T * 7 + f.bt) * 0.05 * f.drunk * HARD), lx = clamp(aim.x);
        const lost = Math.abs(shown - lx) > 0.4; if (lost) K.lostT += dt; if (lost && !f.off) { f.miss++; warn(f, `LOST THE LIGHT ${f.miss}/3`); } f.off = lost;
        put(m.mk, 'left', ((lx * 0.5 + 0.5) * 100).toFixed(1) + '%'); put(m.dot, 'left', ((shown * 0.5 + 0.5) * 100).toFixed(1) + '%'); tally(m, marks(f));
        f.face = shown * 0.75; f.th = Math.sin(T * 2 + f.bt) * 0.05 * f.drunk;
        if (f.miss >= 3) fail(f, 'LOST THE LIGHT');
      } else if (key === 'nose') {
        const K = f.k; K.ph += dt * K.sp; const pos = Math.sin(K.ph) * 0.9 + Math.sin(K.ph * 2.7 + f.bt) * 0.1 * f.drunk; K.win += dt; K.touch = Math.max(0, K.touch - dt);
        put(m.dot, 'left', ((pos * 0.5 + 0.5) * 100).toFixed(1) + '%'); remember(K, Math.abs(pos)); tally(m, K.got + '<u>·</u>'.repeat(Math.max(0, 3 - K.tries)));
        const tap = bot ? K.win > 0.6 && Math.abs(pos) < 0.22 && Math.random() < dt * (3 + 3 / f.drunk) || K.win > 2.6 : p0;
        if (tap || K.win > 3) {
          const hit = tap && (bot ? Math.abs(pos) : Math.min(...K.seen.map(x => x[1]))) < 0.18; K.got += hit ? '<b>✓</b>' : '<i>✕</i>'; K.seen.length = 0; K.tries++; K.win = 0; K.touch = 0.7; K.sp *= 1.12; if (hit) { K.hits++; ctx.sfx('ding', 0.3, 1.8); } else warn(f, tap ? (pos < 0 ? 'THAT IS AN EAR' : 'THAT IS AN EYE') : 'TOO SLOW');
          if (K.hits >= 2) pass(f); else if (K.tries - K.hits >= 2) fail(f, 'MISSED THE NOSE');
        }
      } else if (key === 'blow') {
        const K = f.k; let hold = b0;
        if (bot) { if (!K.blowing && Math.random() < dt * 1.5) K.botStop = (K.lo + K.hi) / 2 + (Math.random() - 0.5) * 0.28 * f.drunk; hold = K.botStop != null && K.fill < K.botStop; if (!hold) K.botStop = null; }
        const shown = clamp(K.fill + Math.sin(T * 9 + f.bt) * 0.035 * f.drunk * HARD, 0, 1.2); remember(K, shown);
        if (hold) { K.blowing = true; K.fill += dt * K.rate * (1 + Math.sin(T * 5 + f.bt) * 0.25); if (shown >= 1) { K.fill = 1; return fail(f, 'BLEW A .21'); } }
        else if (K.blowing) {
          K.blowing = false; K.tries++;
          if ((bot ? [[0, shown]] : K.seen).some(([, v]) => v >= K.lo && v <= K.hi)) return pass(f); if (shown > K.hi) return fail(f, `BLEW A .${Math.round(8 + shown * 12)}`);
          warn(f, 'BLOW HARDER'); K.fill = 0; if (K.tries >= 3) return fail(f, 'WOULD NOT BLOW');
        }
        put(m.dot, 'left', (Math.min(1, shown) * 100).toFixed(1) + '%'); tally(m, hold ? 'BLOWING' : '<i>✕</i>'.repeat(K.tries) + '<u>·</u>'.repeat(3 - K.tries));
      }
    }
    function timeUp(f) {
      if (f.state !== 'walk') return;
      if (key === 'line') return f.d > LEN * 0.6 && f.k.steered ? pass(f) : fail(f, 'TOO SLOW');
      if (key === 'nose') return f.k.hits >= 2 ? pass(f) : fail(f, 'MISSED THE NOSE');
      if (key === 'blow') return fail(f, 'WOULD NOT BLOW');
      pass(f); // ONE LEG and the light: still standing at the end is a pass
    }
    // HEY!: whoever the flashlight is on jumps
    function hey() {
      if (aim.hey > 0 || phase !== 'go') return; aim.hey = 2.2; heys++; if (cop) ctx.status(cop.seat, { msg: 'Wait for the next HEY!' });
      el.hey.classList.remove('on'); void el.hey.offsetWidth; el.hey.classList.add('on'); ctx.tone({ type: 'sawtooth', f0: 520, f1: 300, dur: 0.22, vol: 0.07 });
      // whoever stands in the beam, where it is by the time it gets to them (it fans out from the officer's hand)
      const o = torch.position, tg = torch.target.position, beam = z => o.x + (tg.x - o.x) * (z - o.z) / (tg.z - o.z);
      let best = null, bd = 1.0; for (const f of sus) { if (f.state !== 'walk') continue; const d = Math.abs(f.px - beam(f.pz)); if (d < bd) { bd = d; best = f; } }
      if (!best) return; const s = Math.random() < 0.5 ? -1 : 1; stamp(best, 'HEY!', 'warn'); ctx.vibrate(best.seat, 150);
      if (key === 'line' || key === 'leg') best.w += s * 1.5; else if (key === 'eyes') best.k.g = clamp(best.k.g + s * 0.6); else if (key === 'nose') best.k.ph += 1.3; else if (key === 'blow' && best.k.blowing) best.k.fill += 0.14;
    }

    const v3 = new THREE.Vector3();
    G.update = dt => {
      T += dt; tt += dt; if (aim.hey > 0 && (aim.hey -= dt) <= 0 && cop && phase === 'go') ctx.status(cop.seat, { msg: 'HEY! is ready' });
      if (phase === 'intro') { if ((pt -= dt) <= 0) startStop(); else if (carT < 0 && pt < ROLL) carFor(0); }
      else if (phase === 'pull') { if ((pt -= dt) <= 0) startChoose(); }
      else if (phase === 'choose') {
        pt -= dt; const left = Math.ceil(pt); if (cop && left <= 5 && left > 0 && left !== ticks) { ticks = left; el.test.querySelector('small').textContent = `picks itself in ${left}`; ctx.tone({ type: 'triangle', f0: 440, f1: 440, dur: 0.08, vol: 0.04 }); } // (nobody waits on a cop who can't decide without seeing the end of it)
        if (!cop && (aim.bot -= dt) <= 0) choose(offered[(Math.random() * offered.length) | 0]);
        if (pt <= 0 && phase === 'choose') choose(offered[(Math.random() * offered.length) | 0]);
      } else if (phase === 'count') {
        pt -= dt; const t = TESTS[key]; // the officer's line, then how the test is done (it stays up while the test runs), then three, two, one
        if (!told && pt <= HOLD.how) { told = true; say(t.how, 'HOW'); }
        if (!TEST && pt > 0 && Math.ceil(pt) < ticks) { ticks = Math.ceil(pt); el.test.innerHTML = `${t.name}<small>starts in ${ticks}</small>`; ctx.tone({ type: 'triangle', f0: 520, f1: 520, dur: 0.08, vol: 0.05 }); }
        if (pt <= 0) { el.test.innerHTML = `${t.name}<small>${t.sub}</small>`; phase = 'go'; tt = 0; for (const f of sus) f.state = 'walk'; ctx.banner(key === 'blow' ? 'BLOW' : key === 'eyes' ? 'FOLLOW IT' : 'GO', '', 0.8); ctx.sfx('ding'); } }
      else if (phase === 'go') {
        if (key === 'leg') { const c = Math.min(10, Math.floor(tt) + 1); if (c !== aim.count) { aim.count = c; el.test.innerHTML = `ONE LEG STAND<small>${['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN'][c - 1]}…</small>`; } }
        if (tt > TESTS[key].dur) sus.forEach(timeUp);
      }
      else if (phase === 'verdict') { if ((pt -= dt) <= 0) { if (done < PER) startChoose(); else endStop(); } }
      else if (phase === 'booked') { if (!TEST && !leaving && stop + 1 < STOPS && (pt - dt) < HOLD.booked - 2) { leaving = true; for (const f of sus) { f.booked0 = f.state === 'booked'; f.state = 'idle'; el.stamps[f.i].className = 'stamp'; } } if ((pt -= dt) <= 0) { leaving = false; if (stop + 1 < STOPS) startStop(); else end(); } }
      else if (phase === 'over') { if ((pt -= dt) <= 0) G.done = true; }

      // the cop's hands: the flashlight (and the penlight), and HEY!
      const cc = cop && ctx.ctl(cop.seat), copBot = !cop || cop.seat.bot || !cop.seat.on; // (a cop whose phone dropped is covered for)
      let ax = 0; const reach = Math.max(1.5, sus.length ? Math.abs(sus[0].lane) + 0.5 : 3.5); // (full stick is just past the end of the row)
      if (copBot) { if ((aim.botT = (aim.botT || 0) - dt) <= 0 || !aim.tgt) { aim.botT = 1.2 + Math.random() * 1.6; aim.tgt = sus[(Math.random() * sus.length) | 0]; } ax = key === 'eyes' ? Math.sin(T * 0.9 * pace()) * 0.8 + Math.sin(T * 2.1) * 0.2 : clamp((aim.tgt ? aim.tgt.px : 0) / reach); if (phase === 'go' && Math.random() < dt * 0.5) hey(); }
      else {
        ax = clamp(cc.x); if (cc.pressed(0)) { cop.acted = true; hey(); } if (Math.abs(ax) > 0.3) cop.acted = true;
        // a penlight nobody moves wanders off by itself, or standing still would pass FOLLOW THE LIGHT
        if (key === 'eyes' && phase === 'go') { aim.rest = Math.abs(ax) > 0.15 ? 0 : aim.rest + dt; if (aim.rest > 1) { aim.drift += dt; ax = Math.sin(aim.drift * 0.9 * pace()) * 0.85; } else aim.drift = 0; }
      }
      const vmax = key === 'eyes' ? 1.05 * pace() : 2.6; aim.x += clamp((ax - aim.x) * Math.min(1, dt * 9), -vmax * dt, vmax * dt); // (the beam eases onto its spot)
      torch.position.set(0.5, 1.6, 2.1 + view.z); torch.target.position.set(aim.x * reach + Math.sin(T * 0.4) * 0.1, 0.8, key === 'line' && phase !== 'choose' ? Math.min(-2.6, -3.4 + view.z) : -2.8);
      pen.position.set(aim.x * view.half * 0.42, 1.45, ROW_Z + 2);
      if (phase === 'go' && key && !TEST && Math.floor(tt) !== Math.floor(tt - dt) && key === 'leg' && tt < 10) ctx.tone({ type: 'triangle', f0: 330 + tt * 20, f1: 330 + tt * 20, dur: 0.08, vol: 0.03 });

      // the car comes round from behind the officer, pulls over ahead and brakes; once its people are back in, it drives off
      if (carT >= 0) {
        carT += dt; const u = Math.min(1, carT / ROLL), z = CAR[1] + 18 * (1 - u) ** 2, a = Math.min(1, Math.max(0, (-z - 0.5) / 8)), x = -3.6 + (CAR[0] + 3.6) * a * a * (3 - 2 * a), away = leaving ? Math.max(0, HOLD.booked - pt - 4.1) : 0;
        if (dt > 0 && u < 1) theirs.rotation.y = Math.atan2(x - theirs.position.x, z - theirs.position.z); else theirs.rotation.y += (PI * Math.sign(theirs.rotation.y || 1) - theirs.rotation.y) * Math.min(1, dt * 6);
        theirs.position.set(x, 0, z - away * away * 9); theirs.visible = carT > 0.05 && Object.values(cars).some(c => c.visible && c.children.length > 0); tail.material.color.setRGB(u > 0.35 && !away ? 1 : 0.35, 0.05, 0.03);
      }

      for (const f of F) {
        if (f === cop) continue; const st = f.ch.st, c = ctx.ctl(f.seat), bot = f.seat.bot;
        if (phase === 'pull' && !f.pivot.visible && carT > f.out) f.pivot.visible = true;
        if (!f.pivot.visible) continue;
        if (c.pressed(1) || (!bot && !(key && TESTS[key].btn) && c.pressed(0)) || (bot && Math.random() < dt * 0.03)) { const e = el.exc[f.i]; e.textContent = `"${EXCUSES[(Math.random() * EXCUSES.length) | 0]}"`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); f.excT = 2.2; ctx.tone({ type: 'triangle', f0: 260 + Math.random() * 200, f1: 200, dur: 0.18, vol: 0.05 }); }
        if ((f.excT -= dt) <= 0) el.exc[f.i].classList.remove('on');
        // where they should be: the start of their line for WALK THE LINE, otherwise a row facing the camera
        const lineT = key === 'line' && (phase === 'count' || phase === 'go' || phase === 'verdict'), ride = phase === 'over' && f.fails > 0 && pt < HOLD.over - 1.2 && !TEST; let tx = f.lane + (lineT ? f.x : 0), tz = lineT ? Z0 - f.d : ROW_Z, turn = lineT && f.state !== 'pass' ? PI : 0;
        if (leaving && f.booked0) { tx = 7; tz = -0.6; } else if (leaving || ride) { tx = CAR[0] + (f.lane < 0 ? -1 : 1); tz = CAR[1] + 0.8; } // booked: off to the squad car. Everybody else: back in their own
        f.failT += dt;
        if (f.state === 'walk' && phase === 'go') {
          step(f, dt, c, bot);
          st.move = key === 'line' ? 'run' : key === 'leg' ? (f.k.up ? 'oneleg' : 'stand') : key === 'nose' ? (f.k.touch > 0 ? 'drink' : 'stand') : key === 'blow' ? (f.k.blowing ? 'drink' : 'stand') : 'stand'; st.rate = 4.5;
          f.px = tx; f.pz = tz;
        } else if (f.state === 'fail' && f.fell && f.failT < 0.9) { f.th += (Math.sign(f.th || 1) * 1.45 - f.th) * Math.min(1, dt * 6); st.move = 'tumble'; } // over they go,
        else if (f.state === 'fail') { f.th *= Math.exp(-dt * 9); st.move = 'sit'; turn = lineT ? PI * 0.72 : 0; } // and sit there seeing stars, in their own lane
        else {
          f.th *= Math.exp(-dt * 4); const far = Math.hypot(tx - f.px, tz - f.pz), k = Math.min(1, dt * (leaving || ride ? 3 : 2.2) / Math.max(0.3, far)); if (far > 0.3) turn = Math.atan2(tx - f.px, tz - f.pz); else if (leaving || ride) f.pivot.visible = false;
          f.px += (tx - f.px) * k * 1.2; f.pz += (tz - f.pz) * k * 1.2;
          st.move = far > 0.15 ? 'run' : f.state === 'pass' ? 'cheer' : f.state === 'booked' ? 'sulk' : phase === 'over' ? (f.fails === 0 ? 'cheer' : 'sulk') : 'stand'; st.rate = 9;
        }
        f.pivot.position.set(f.px, 0, f.pz); f.pivot.rotation.z = -f.th;
        if (!(key === 'eyes' && f.state === 'walk')) { const da = Math.atan2(Math.sin(turn - f.face), Math.cos(turn - f.face)); f.face += da * Math.min(1, dt * 10); } // they turn round, where they used to flip
        f.ch.root.rotation.y = f.face;
        f.ch.update(T, dt);
        // the big stamp lies across the chest, warnings and excuses float over the name, the meter is under the feet (on WALK THE LINE the meters stay in a row at the bottom, in the order of the lines)
        const fi = f.i, big = f.state === 'pass' || f.state === 'fail' || f.state === 'booked', hi = sus.length > 3 && sus.indexOf(f) % 2 ? 0.06 : 0;
        v3.set(f.px, big ? (f.state === 'fail' ? 0.75 : f.ch.height * 0.5) : f.ch.height + 0.75, f.pz).project(camera); put(el.stamps[fi], 'left', ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'); put(el.stamps[fi], 'top', Math.max(innerHeight * (big ? 0.2 : 0.165 + hi * 0.6), (0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px');
        if (f.excT > -0.3) { v3.set(f.px, f.ch.height + 0.85, f.pz).project(camera); put(el.exc[fi], 'left', ((v3.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'); put(el.exc[fi], 'top', Math.max(innerHeight * (0.17 + hi), (0.5 - v3.y * 0.5) * innerHeight).toFixed(1) + 'px'); }
        if (f.state === 'walk' || f.state === 'ready') {
          let mx = 0.5 + f.lane / (Math.abs(sus[0].lane) + 0.8) / 2, my = 0.79; if (sus.length < 4) mx = 0.5 + (f.lane / 6);
          if (key !== 'line') { v3.set(f.px, -0.12, f.pz).project(camera); mx = v3.x * 0.5 + 0.5; my = Math.min(my, 0.5 - v3.y * 0.5); }
          put(f.m.box, 'left', (mx * 100).toFixed(2) + '%'); put(f.m.box, 'top', (my * 100).toFixed(2) + '%');
        }
      }
      if (phase === 'go' && sus.every(f => f.state !== 'walk')) {
        done++; phase = 'verdict'; pt = HOLD.verdict; const ok = sus.filter(f => f.state === 'pass').length, ns = sus.length;
        say(ok === ns ? (ns > 1 ? 'Huh. Everybody passed that one.' : 'Huh. You passed that one.') : ok === 0 ? 'Not one of you. Incredible.' : `${ok} of ${ns} passed. The rest of you, stay right there.`, copName().toUpperCase());
        pen.visible = false;
      }
      // the bodycam: breathing, a slow drift, the lights on the car
      // and it zooms to the row it is looking at, however many are in it, and follows them down the line
      const walkers = key === 'line' && phase !== 'choose', gone = walkers && phase !== 'count' ? sus.reduce((a, f) => a + f.d, 0) / Math.max(1, sus.length) : 0;
      const need = !sus.length ? 5 : Math.max(3, Math.abs(sus[0].lane) + (key === 'leg' ? 1.4 : 1)), dist = 3.4 - (walkers ? Z0 : ROW_Z), half = need / dist * 6.4, ease = Math.min(1, dt * 2.2);
      view.half += (half - view.half) * ease; view.z += (-gone * 0.45 - view.z) * ease; view.y += ((walkers ? 0.75 : 0.95) - view.y) * ease;
      const fov = Math.max(37, Math.min(62, 2 * Math.atan(view.half / camera.aspect / 6.4) * 180 / PI)); if (Math.abs(fov - camera.fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
      rig.rotation.z = Math.sin(T * 0.7) * 0.006; rig.position.set(Math.sin(T * 0.5) * 0.04, Math.sin(T * 1.6) * 0.02, view.z); camera.lookAt(0, view.y, (walkers ? -4.2 : -3.2) + view.z);
      { const t = Math.tan(camera.fov * PI / 360); arm.position.set(t * camera.aspect * 0.67, -t * 0.79, -1); arm.scale.setScalar(t * 1.15); arm.rotation.set(0.34 + Math.sin(T * 1.6) * 0.01 + Math.max(0, aim.hey - 1.9) * 0.6, 0.32 - aim.x * 0.42, 0); }
      const lane = (sus.length > 1 ? Math.abs(sus[1].lane - sus[0].lane) : 2) * 0.8 / (view.half * 2) * innerWidth, mw = Math.round(Math.min(lane, innerWidth * 0.17)) + 'px'; if (el.mw !== mw) { el.mw = mw; hud.style.setProperty('--mw', mw); }
      const fl = Math.floor(T * 6) % 4; bar.color.copy(fl < 2 ? RED : BLUE); barR.visible = fl < 2; barB.visible = fl >= 2;
      const fc = fl < 2 ? 'r' : 'b'; if (el.flash.dataset.c !== fc) el.flash.dataset.c = fc; // the light bar just off the frame, flaring into the lens
      if (phase !== 'choose') el.cards.classList.toggle('on', phase === 'count' && pt > HOLD.how); // the pick shows for a moment, then clears the way for the meters
      const d = new Date(Date.UTC(2026, 11, 14, 2, 13, 0) + T * 1000 + Math.max(0, stop) * 1140000), ts = d.toISOString().replace('T', ' ').slice(0, 19) + 'Z'; if (el.tsv !== ts) el.ts.textContent = el.tsv = ts; // (nineteen minutes between stops)
    };
    function end() {
      phase = 'over'; pt = HOLD.over;
      const clean = F.filter(f => f.tests > 0 && f.fails === 0), topCop = Math.max(0, ...F.map(f => f.busts)), cops = order.slice(0, STOPS).filter(() => n > 1);
      G.results = F.map(f => {
        const wasCop = cops.includes(f), give = wasCop ? Math.min(3, f.busts) : 0, take = f.fails + (wasCop && f.busts === 0 ? 1 : 0);
        return { id: f.seat.uid, take, give, win: (f.tests > 0 && f.fails === 0) || (wasCop && f.acted && topCop > 0 && f.busts === topCop), note: `Passed ${f.passes} of ${f.tests}${wasCop ? `, arrested ${f.busts} as the cop` : ''}` };
      });
      G.headline = clean.length ? `${clean.map(f => f.seat.name).join(' & ')} passed every test` : `Nobody passed everything. ${F.reduce((a, f) => a + f.booked, 0)} arrested`;
      el.test.innerHTML = clean.length ? `FREE TO GO<small>${clean.map(f => f.seat.name).join(' & ')}</small>` : 'EVERYBODY IN THE CAR<small>nobody passed everything</small>';
      say(clean.length ? 'Alright. You are free to go. The rest of you, in the car.' : 'That is enough. Everybody in the car.', 'DISPATCH');
      for (const f of F) { f.pivot.visible = true; f.state = 'idle'; f.fell = false; if (f === cop) { f.px = 3.4; f.pz = -1; f.face = 0; } ctx.screen(f.seat, { kind: 'wait', title: f.fails === 0 && f.tests ? 'You passed everything' : 'The end', body: `You passed ${f.passes} of ${f.tests} tests${cops.includes(f) ? ` and arrested ${f.busts}` : ''}.` }); }
      sus = F.slice(); const LANE = lanes(n); F.forEach((f, j) => { f.lane = (j - (n - 1) / 2) * LANE; }); cop = null; key = null; arm.visible = false; leaving = false; for (const f of F) { el.stamps[f.i].className = 'stamp'; f.m.box.className = 'mt'; } lineG.visible = false; pen.visible = false;
    }
    G.dispose = () => { dead = true; for (const f of F) { f.ch.dispose(); f.tag.material.map.dispose(); f.tag.material.dispose(); } scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); torch.dispose(); };
    return G;
  },
};
