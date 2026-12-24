// ---------- DYNAMITE FISHING: a sunny lake postcard, cut away so you can see the fish. Hold, let go, kaboom. ----------
// One button the whole game. Hold it and the fuse burns; let go and you throw. The longer you hold, the further it goes.
// Hold it past the end of the fuse and it goes off in your hand: you lose your biggest fish.
// Act 1, THE DOCK: three casts, everyone at once. Further out means bigger fish.
// Act 2, THE WARDEN: a siren, and the game warden comes for Uncle Dale. Everyone piles into Dale's pontoon and runs for
// the county line, side view, the warden's boat behind. Throw back at him: a stick that lands in his boat (or goes off
// under it) spins him out and spills his evidence cooler (fish!) to the thrower. If he catches the boat, he takes the
// heaviest fish aboard. On the way: a sandbar (everyone HOLD to push), a deputy on a jet ski, a low bridge, the line.
// Heaviest total at the county line wins.
// How deep a stick goes off hangs on the fuse that is left: a short throw sinks far, a long one goes off near the top. On the
// dock a ring in your colour shows where that will be, and the fish are dealt where some throw can reach them.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { softPuffs } from '../puffs.js';
import { glowTex } from '../dress.js';

const PI = Math.PI, SHORE = -7.2, FUSE = 3, FLY = 0.7, SINK = 2.4, DEEP = 5.6, BLAST = 2.1, RING = 1.75, LEAST = 0.8;
// the chase: the pontoon's speed, its half length and deck height, the warden boat's and the jet ski's half lengths,
// how far back a full hold throws, how much faster every hit makes the warden (until he gets a fish)
const VB = 7, PL = 4.6, DECK = 0.56, WL = 2.7, JL = 1.1, REACH = 21, MAD = 0.22;
// off the dock the lake is NEAR times as long as its feet say, so the whole throw and the crew both show big
const NEAR = 0.72;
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
for (const f of FISH) { f.from *= NEAR; f.to *= NEAR; }
// what the warden shouts through his megaphone
const SAY = {
  chase: ['PULL OVER, DALE!', 'THAT IS NOT A FISHING LICENSE!', 'DYNAMITE IS NOT BAIT, DALE!', 'I KNOW THAT BOAT!', 'YOU ARE ALL ACCESSORIES!', 'I JUST WAXED THIS BOAT!', 'THIS IS A NO WAKE ZONE!', 'I HAVE A MEGAPHONE AND I WILL USE IT!', 'IS THAT A LAKE MONSTER IN YOUR COOLER?'],
  enter: ['GAME WARDEN! STOP THE BOAT!'],
  hit: ['MY HAT!', 'THAT WAS STATE PROPERTY!', 'OW! OKAY! OW!', 'THAT IS ASSAULT ON A BOAT!', 'MY EVIDENCE!'],
  inboat: ['NO NO NO NO', 'GET IT OUT GET IT OUT', 'WHOSE IS THIS?!'],
  bust: ['EVIDENCE!', 'CONFISCATED!', 'THANK YOU FOR YOUR COOPERATION!', 'I WILL TAKE THAT!'],
  bar: ['HA! SANDBAR, DALE!', 'NOWHERE TO RUN NOW!'],
  stuck: ['OH COME ON!', 'WHO PUT THAT THERE?!'],
  bridge: ['MY HAT! AGAIN!'],
  deputy: ['DEPUTY! GET THEM!'],
  line: ['THIS ISN\'T OVER, DALE!', 'I\'LL SEE YOU AT THE BOAT SHOW, DALE!'],
};

export default {
  id: 'fishing', title: 'DYNAMITE FISHING', color: '#3FC6FF', phoneBg: '#06141C', music: 'fishing', musicVol: 0.45,
  tagline: 'Hold. Let go. Outrun the warden.',
  tags: ['Side view', 'Everyone at once', '3 casts + a boat chase'],
  story: 'Uncle Dale says this is how fishing was done in his day, and Uncle Dale is not allowed at the lake anymore. Light it, throw it, scoop up whatever floats: big ones live far out. Then the siren. The game warden knows Dale\'s boat. Everybody in, throw everything you have got out the back, and make for the county line.',
  how: ['HOLD the button to light the fuse. LET GO to throw. Hold longer, throw further: further out means bigger fish.', 'Hold it past the end of the fuse and it blows up in your hand: you lose your biggest fish.', 'Three casts off the dock. Then the game warden shows up and everyone jumps in Uncle Dale\'s boat.', 'Throw back at the warden. A hit spins him out and spills his evidence cooler to you. If he catches the boat, he takes the heaviest fish aboard.', 'Sandbar: everybody HOLD to push. Reach the county line and you are free. Heaviest total wins.'],
  phone: 'One button: HOLD to light the fuse, LET GO to throw. On the sandbar, HOLD to push.',
  drinks: 'Heaviest catch hands out 2. Lightest drinks 2. Blowing yourself up, or losing a fish to the warden, is a sip. Every hit on the law hands out 1 (up to 2).',
  wins: 'Heaviest catch at the county line wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, CASTS = Math.max(1, ctx.opt('casts', 3)), WIN = ctx.test ? 5 : 8, L = ctx.quality.L();
    const CHASE = Math.max(0, ctx.opt('dfchase', 50)); // seconds of boat chase at full speed (0: the dock only)
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x8fd3ff, 40, 90);
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.3, 120);
    let cx = 2.4; // where the camera looks along the lake: the dock's postcard, then wherever the pontoon is
    // the picture: from x0 to x1 along the lake at the depth the crew stands at, the sky line kept in the same place however wide that is
    const view = { x: -2.9, w: 28.4, top: 6.9 };
    const fitCam = () => { const a = camera.aspect, w = Math.max(view.w, 13.2 * a), dist = w / 2 / Math.tan(camera.fov * PI / 360) / a, ly = view.top - w / a / 2; camera.position.set(view.x, ly + dist * 0.145, dist); camera.lookAt(view.x, ly, 0); };
    scene.add(new THREE.HemisphereLight(0xe6f6ff, 0x5a6a3a, 1.4));
    const sun = new THREE.DirectionalLight(0xfff2d0, 2.2); sun.position.set(-8, 16, 10); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 20, top: 8, bottom: -8, near: 1, far: 50 }); scene.add(sun, sun.target);
    let inBoat = false; // false on the dock; true once the crew stands on the pontoon
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!ctx.test) for (const [nm, f] of [['df-boom', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['df-splash', 'kenney-impact/impactSoft_heavy_002.ogg'], ['df-self', 'kenney-scifi/explosionCrunch_000.ogg'], ['df-win', 'kenney-jingles/jingles_HIT07.ogg'], ['df-clang', 'kenney-impact/impactMetal_heavy_001.ogg'], ['df-bonk', 'kenney-impact/impactPlank_medium_002.ogg'], ['df-grind', 'kenney-impact/impactMining_003.ogg'], ['df-bust', 'kenney-jingles/jingles_PIZZI07.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v = 0.8, r = 1) => ctx.sfx(ctx.hasSound(k) ? k : alt, v, r);
    const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t; };

    { // the sky: a card far behind everything, deep blue at the top (drawn after the hills, so only where they leave it showing)
      const g = keep(new THREE.PlaneGeometry(190, 45, 1, 3)), stops = [0x4fb4f2, 0x9adcff, 0xe2f6ff, 0xe2f6ff].map(c => new THREE.Color(c)), p = g.attributes.position, col = new Float32Array(p.count * 3), ys = [32, 16, 5, -8];
      for (let i = 0; i < p.count; i++) { const k = i >> 1; p.setY(i, ys[k]); stops[k].toArray(col, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }))); m.position.z = -66; m.renderOrder = 0.5; m.frustumCulled = false; scene.add(m); scene.background = new THREE.Color(0xe2f6ff); scene.userData.sky = m;
    }

    // ----- the ground under the water: the shore drops off steeply, then the bed is flat; in the chase a sandbar comes up out of it -----
    const shoreY = x => x <= SHORE ? 0 : -0.4 - (DEEP - 0.4) * Math.sin(Math.min(1, (x - SHORE) / 4.6) * PI / 2);
    const barTop = d => -DEEP + (DEEP + 0.14) * Math.exp(-Math.pow(Math.abs(d) / 3.3, 4));
    const bedY = x => inBoat ? barTop(x - run.barX) : shoreY(x);
    const slab = (pts, z, col) => P(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1]))), { depth: 2 * z, bevelEnabled: false }), col, [0, 0, -z]);
    // ----- the postcard: the shore cut open at the front, and the dock the crew stands on (hills, bed and trees are the chase's: they are there from the start) -----
    const post = new THREE.Group();
    {
      const g = post, dirt = new THREE.Group(), drop = Array.from({ length: 13 }, (_, i) => { const x = SHORE + i * 0.385; return [x, shoreY(x)]; });
      dirt.add(slab([[-34, -0.55], [SHORE, -0.55], ...drop.map(q => [q[0], q[1] - 0.3]), [-2.4, -DEEP - 0.42], [-34, -DEEP - 0.42]], 6.02, 0x8a6a48));
      g.add(slab([...drop, [-2.4, -DEEP - 0.1], ...[...drop].reverse().map(q => [q[0] - 0.12, q[1] - 0.36])], 6.03, 0xdcc48e));
      g.add(P(new THREE.BoxGeometry(27, 0.6, 12.1), 0x7cc552, [SHORE - 13.5, -0.3, 0]), P(new THREE.BoxGeometry(27, 0.16, 12.12), 0x5fa63e, [SHORE - 13.5, -0.56, 0]));
      for (let i = 0; i < 9; i++) dirt.add(P(new THREE.DodecahedronGeometry(0.16 + rnd() * 0.2), i % 3 ? 0xa08a6e : 0x6b5038, [-16.5 + rnd() * 9, -1.2 - rnd() * 3.2, 5.95]));
      { const bn = 0xe8e2cc, bx0 = -10.6, by = -2.4; dirt.add(P(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), bn, [bx0, by, 6.04], { r: [0, 0, 1.2] })); for (const [x, y] of [[-0.5, -0.12], [-0.43, -0.28], [0.5, 0.12], [0.43, 0.28]]) dirt.add(P(new THREE.SphereGeometry(0.11, 7, 5), bn, [bx0 + x, by + y, 6.04])); }
      for (let i = 0; i < 9; i++) g.add(P(new THREE.BoxGeometry(10.4, 0.12, 0.78), i % 2 ? 0xb58a58 : 0x9f7646, [-11.9, 0.06, -3.6 + i * 0.86]));
      for (const z of [-3.8, 3.6]) g.add(P(new THREE.CylinderGeometry(0.14, 0.14, 2.6, 8), 0x6b4a2f, [-6.9, -0.6, z]), P(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 8), 0xf4f4f0, [-6.9, 0.72, z]));
      g.add(P(new THREE.BoxGeometry(0.12, 2.6, 0.12), 0x6b4a2f, [2.0, 0.6, -6.6]), P(new THREE.BoxGeometry(0.12, 2.6, 0.12), 0x6b4a2f, [5.0, 0.6, -6.6]));
      bake(g, [], { shadows: false }); scene.add(g); g.children.forEach(m => { m.receiveShadow = true; }); g.add(bake(dirt, [], { shadows: false })); // (only what a shadow can fall on looks for one: that is a good part of a frame on a slow TV)
      // the sign on the far bank, and how far out a throw comes down (in feet, on the water)
      const board = (tex, w, h, x, y, z) => { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }))); m.position.set(x, y, z); g.add(m); return m; };
      board(canvasTex(512, 208, (x, w, h) => { x.fillStyle = '#FFF6DC'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c8322a'; x.lineWidth = 12; x.strokeRect(10, 10, w - 20, h - 20); x.textAlign = 'center'; x.fillStyle = '#c8322a'; x.font = '800 72px Oxanium, system-ui, sans-serif'; x.fillText('NO DYNAMITE', w / 2, 100, w - 50); x.fillStyle = '#14181c'; x.font = '700 38px Oxanium, system-ui, sans-serif'; x.fillText('THIS MEANS YOU, DALE', w / 2, 160, w - 50); }), 4, 1.62, 3.5, 1.75, -6.5);
      const FT = 24 * NEAR; board(canvasTex(1024, 64, (x, w, h) => { x.textAlign = 'center'; for (const ft of [5, 10, 15, 20]) { const u = ft / 24 * w; x.fillStyle = '#d8342a'; x.fillRect(u - 4, 40, 8, 24); x.fillStyle = '#FFF6DC'; x.strokeStyle = '#14181c'; x.lineWidth = 4; x.beginPath(); x.roundRect(u - 38, 4, 76, 40, 8); x.fill(); x.stroke(); x.fillStyle = '#14181c'; x.font = '800 30px Oxanium, system-ui, sans-serif'; x.fillText(ft + ' FT', u, 35, 68); } }), FT, FT / 16, SHORE + FT / 2, FT / 32 - 0.12, -1.6);
    }
    const fluff = softPuffs(30, keep, { detail: 14, soft: 0.9, fog: false, shade: 0xa8c6e4 }); fluff.mesh.renderOrder = -1; scene.add(fluff.mesh);
    const sky = Array.from({ length: 30 }, (_, i) => ({ x: Math.floor(i / 5) * 15 - 38 + (i % 5) * 1.7 + rnd(), y: 10.5 + (Math.floor(i / 5) % 3) * 2.6 + rnd() * 0.8 - Math.abs(i % 5 - 2) * 0.35, s: 2.3 - Math.abs(i % 5 - 2) * 0.55 + rnd() * 0.4 }));
    const drift = () => { sky.forEach((q, i) => fluff.set(i, view.x * 0.82 + ((q.x + T * 0.25 - view.x * 0.12 + 900) % 90) - 45, q.y, -30, q.s, null, 0.95, 0.62)); fluff.flush(); };
    // the water: a see-through block, and ripples on top that stay put on the lake while the camera moves
    const rip = canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#b7e6ff'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffffff'; x.lineWidth = 2.2;
      for (let i = 0; i < 30; i++) { const y = 3 + rnd() * (h - 6), x0 = rnd() * w, l = 12 + rnd() * 40; x.globalAlpha = 0.35 + rnd() * 0.6; for (const o of [0, -w]) { x.beginPath(); x.moveTo(x0 + o, y); x.quadraticCurveTo(x0 + o + l / 2, y - 3, x0 + o + l, y); x.stroke(); } } });
    rip.wrapS = rip.wrapT = THREE.RepeatWrapping; rip.repeat.set(5, 2);
    const shine = new THREE.Mesh(keep(new THREE.PlaneGeometry(80, 12)), keep(new THREE.MeshBasicMaterial({ color: 0x9fdcf6, map: rip, transparent: true, opacity: 0.6, depthWrite: false })));
    shine.rotation.x = -PI / 2; shine.position.set(SHORE + 40, 0.01, 0); shine.renderOrder = 3; scene.add(shine); rip.repeat.set(12, 2);
    // the lake cut open: the deep at the back (blue going down, light falling in, the far bed's weeds), and the pane at the front with the waterline along its top
    const lakeU = { uT: { value: 0 }, uX: { value: 0 }, uL: { value: SHORE } }; // (uL: no water left of this)
    const pane = (h, y, z, order, solid, frag, cuts = 1) => { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(84, h, cuts)), keep(new THREE.ShaderMaterial({ uniforms: lakeU, transparent: !solid, depthWrite: solid, toneMapped: false,
      vertexShader: 'uniform float uX; varying float vX, vY, vZ; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vX = w.x; vY = w.y; vZ = w.z; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT, uX, uL; varying float vX, vY, vZ; const float D = ${DEEP.toFixed(1)};\nvoid main() { float k = clamp(-vY / D, 0.0, 1.0); ${frag}\n#include <colorspace_fragment>\n}` }))); m.position.set(0, y, z); m.renderOrder = order; m.frustumCulled = false; scene.add(m); return m; };
    const deep = pane(DEEP, -DEEP / 2, -5.9, -1, true, `float x = vX - uX * 0.45; vec3 c = mix(vec3(0.10, 0.52, 0.70), vec3(0.012, 0.13, 0.28), pow(k, 0.8));
      float s = vX * 0.5 + vY * 0.32 - uX * 0.2; float ray = pow(0.5 + 0.5 * sin(s * 1.3 + uT * 0.25), 6.0) + 0.7 * pow(0.5 + 0.5 * sin(s * 2.1 - uT * 0.18 + 1.7), 8.0); c += vec3(0.16, 0.34, 0.34) * ray * pow(1.0 - k, 1.4);
      float hill = 0.16 + 0.07 * sin(x * 0.55) + 0.05 * sin(x * 1.31 + 1.0); float reed = 0.10 * pow(abs(sin(x * 3.1 + 0.5 * sin(x * 0.7) + (1.0 - k) * sin(uT * 0.8 + x) * 0.5)), 10.0); c = mix(c, vec3(0.010, 0.085, 0.17), 0.75 * smoothstep(-0.01, 0.02, hill + reed * 1.6 - (1.0 - k)));
      gl_FragColor = vec4(c, 1.0);`);
    const bed = pane(12, -DEEP + 0.03, 0, 1, false, `float a = vX * 1.5 + 0.9 * sin(vZ * 1.3 + uT * 0.7) + 0.5 * sin(vX * 0.8 - uT * 0.5), b = vZ * 1.9 + 0.9 * sin(vX * 1.1 - uT * 0.6); float net = pow(1.0 - abs(sin(a)), 7.0) + pow(1.0 - abs(sin(b)), 7.0);
      float far = smoothstep(6.0, -6.0, vZ); gl_FragColor = vec4(mix(vec3(0.02, 0.26, 0.42), vec3(0.75, 1.0, 0.95), clamp(net * 0.55, 0.0, 1.0)), 0.16 + 0.5 * far + 0.22 * net); if (vY > -0.45) discard;`, 120); bed.rotation.x = -PI / 2;
    // it lies on the ground wherever that is: up the shore while the crew is on the dock, flat for the chase
    const layBed = f => { const a = bed.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, f(a.getX(i)) + DEEP); a.needsUpdate = true; }; layBed(x => shoreY(x));
    const front = pane(DEEP + 0.4, -DEEP / 2 + 0.2, 5.97, 2, false, `float w = 0.05 * sin(vX * 1.1 + uT * 1.6) + 0.035 * sin(vX * 2.7 - uT * 2.1); if (vY > w || vX < uL) discard; float foam = smoothstep(0.085, 0.045, w - vY);
      gl_FragColor = vec4(mix(mix(vec3(0.16, 0.62, 0.78), vec3(0.02, 0.20, 0.36), k), vec3(0.93, 0.99, 1.0), foam), mix(mix(0.14, 0.4, k), 0.95, foam));`);

    // ----- fish: a pool of meshes, re-dealt before every cast -----
    const fishG = def => { const g = new THREE.Group(), L2 = def.len;
      if (def.boot) g.add(P(new THREE.BoxGeometry(0.3, 0.5, 0.3), def.col, [0, 0.1, 0]), P(new THREE.BoxGeometry(0.55, 0.22, 0.3), def.col, [0.15, -0.15, 0]));
      else { const pale = new THREE.Color(def.col).lerp(new THREE.Color(0xfff4d8), 0.62), dark = new THREE.Color(def.col).multiplyScalar(0.62), fin = (x, y, z, w, h, r, c = dark) => P(new THREE.ConeGeometry(L2 * w, L2 * h, 4), c, [L2 * x, L2 * y, L2 * z], { r: [0, 0, r], s: [1, 1, 0.22] });
        g.add(P(new THREE.SphereGeometry(L2 / 2, 14, 9), def.col, [0, 0, 0], { s: [1, 0.46, 0.32] }), P(new THREE.SphereGeometry(L2 / 2, 12, 8), pale, [L2 * 0.03, -L2 * 0.045, 0], { s: [0.92, 0.4, 0.325] }));
        g.add(fin(-0.6, 0.1, 0, 0.09, 0.32, 2.2 - PI), fin(-0.6, -0.1, 0, 0.09, 0.32, PI - 2.2 + PI), fin(-0.02, 0.24, 0, 0.15, 0.2, 0.5), fin(-0.05, -0.22, 0, 0.08, 0.14, PI - 0.5));
        for (const s of [-1, 1]) g.add(P(new THREE.SphereGeometry(L2 * 0.075, 9, 7), 0xffffff, [L2 * 0.31, L2 * 0.06, s * L2 * 0.115]), P(new THREE.SphereGeometry(L2 * 0.042, 7, 5), 0x111111, [L2 * 0.335, L2 * 0.06, s * L2 * 0.165]), P(new THREE.ConeGeometry(L2 * 0.06, L2 * 0.17, 4), dark, [L2 * 0.08, -L2 * 0.05, s * L2 * 0.17], { r: [0, 0, 1.9], s: [1, 1, 0.3] }));
        if (def.stripe) for (let i = 0; i < 3; i++) g.add(P(new THREE.SphereGeometry(L2 / 2, 12, 8), def.stripe, [-L2 * 0.2 + i * L2 * 0.17, L2 * 0.02, 0], { s: [0.055, 0.44 - Math.abs(i - 1.3) * 0.03, 0.325 - Math.abs(i - 1.3) * 0.02] }));
        if (def.whisk) for (const s of [-1, 1]) for (const d of [0, 1]) g.add(P(new THREE.CylinderGeometry(0.012, 0.012, L2 * 0.26, 4), 0x2a221a, [L2 * (0.47 - d * 0.05), -L2 * (0.13 + d * 0.02), s * L2 * 0.09], { r: [s * 0.4, 0, 0.7 - d * 0.6] }));
        if (def.len > 2) for (let i = 0; i < 5; i++) g.add(P(new THREE.ConeGeometry(L2 * 0.045, L2 * 0.13, 4), 0xf2c12e, [L2 * (0.3 - i * 0.15), L2 * (0.22 + (i === 1 || i === 2 ? 0.03 : 0) - (i === 4 ? 0.05 : 0)), 0])); }
      bake(g, [], { shadows: false }); return g; };
    // one instanced mesh per kind of fish (one draw each); every fish is a plain Object3D that the update copies in
    const pool = FISH.map(def => {
      const g = fishG(def), m0 = g.children.find(o => o.isMesh), k = def.rare ? 1 : def.len > 1.2 ? 3 : 4;
      const im = new THREE.InstancedMesh(m0.geometry, m0.material, k + 2); im.frustumCulled = false; im.userData.baked = true; scene.add(im); own.push(im);
      const all = Array.from({ length: k + 2 }, () => { const o = new THREE.Object3D(); o.visible = false; return o; });
      return { def, im, all, meshes: all.slice(0, k), spare: all.slice(k) }; // (spare: for the ones that fly from boat to boat)
    });
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    function syncFish() { for (const p of pool) { let n = 0; for (const o of p.all) if (o.visible) { o.updateMatrix(); p.im.setMatrixAt(n++, o.matrix); } p.im.count = n; p.im.visible = n > 0; if (n) p.im.instanceMatrix.needsUpdate = true; } }
    const fish = []; // { def, mesh, x, y, z, dir, sp, lb, dead, by, up }
    const newFish = (p, mesh, x, y) => { const lb = p.def.lb[0] + rnd() * (p.def.lb[1] - p.def.lb[0]);
      const f = { def: p.def, mesh, x, y, z: -2.6 + rnd() * 5, dir: rnd() < 0.5 ? 1 : -1, sp: 0.4 + rnd() * 0.7, lb: Math.round(lb * 10) / 10, dead: false, by: null, up: 0, fear: 0, yaw: 0 }; f.yaw = f.dir > 0 ? 0 : PI;
      mesh.visible = true; mesh.rotation.set(0, f.yaw, 0); mesh.scale.setScalar(0.8 + (lb - p.def.lb[0]) / Math.max(1, p.def.lb[1] - p.def.lb[0]) * 0.5); return f; };
    function dealFish() {
      for (const f of fish) f.mesh.visible = false; fish.length = 0;
      for (const p of pool) for (const mesh of p.meshes) {
        if (p.def.rare && rnd() > p.def.rare) continue;
        const x = SHORE + p.def.from + rnd() * (p.def.to - p.def.from), held = ((x - SHORE) / NEAR - 2.2) / 21 * FUSE; // no deeper and no higher than a stick thrown this far can reach
        fish.push(newFish(p, mesh, x, Math.min(-0.45 - p.def.len * 0.25, Math.max(bedY(x) + 0.3 + p.def.len * 0.25, blowY(held) + (rnd() - 0.5) * 2.9))));
      }
    }
    // in the chase the lake slides by: every fish lives somewhere along it, and one left behind is dealt again up ahead
    const chaseFish = (p, mesh, ahead) => { if (p.def.rare && rnd() > p.def.rare * 1.6) ahead += 30 + rnd() * 40; if (p.def.len > 2 && (run.monster || rnd() < 0.6)) ahead += run.monster ? 9999 : 60 + rnd() * 60; return newFish(p, mesh, cx + ahead, -0.7 - rnd() * (DEEP - 1.6) * Math.min(1, 0.45 + p.def.len / 2)); };
    function dealChaseFish() { for (const f of fish) f.mesh.visible = false; fish.length = 0; for (const p of pool) for (const mesh of p.meshes) fish.push(chaseFish(p, mesh, -14 + rnd() * 46)); }
    // a fish thrown from one boat to another (spilled evidence, a confiscation): one of its own kind's spare meshes
    const flyers = Array.from({ length: 4 }, () => ({ o: null, t: 9, a: null, b: null }));
    const flyFish = (def, a, b) => { const o = (pool.find(p => p.def === def) || pool[4]).spare.find(o => !o.visible); if (!o) return; const f = flyers.find(f => f.t >= 1); if (!f) return; Object.assign(f, { o, t: 0, a, b }); o.scale.setScalar(1); o.rotation.set(0, 0, 0); o.visible = true; };

    // ----- the crew on the dock -----
    const sparkM = keep(new THREE.MeshBasicMaterial({ color: 0xffe27a })), sparkG = keep(new THREE.SphereGeometry(0.07, 6, 5));
    // a stick in the hand is one draw (its spark baked in); a thrown one keeps a flickering spark of its own
    const makeStick = flick => { const g = new THREE.Group(), b = bake(Gp(P(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8), 0xd8342a, [0, 0, 0]), P(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4), 0x222222, [0, 0.28, 0]), ...(flick ? [] : [P(new THREE.SphereGeometry(0.08, 6, 5), 0xffe27a, [0, 0.36, 0])])), [], { shadows: false }), sp = flick ? new THREE.Mesh(sparkG, sparkM) : new THREE.Object3D(); sp.position.y = 0.36; g.add(b, sp); g.spark = sp; return g; };
    const C = players.map((seat, i) => {
      const span = Math.min(6.2, (n - 1) * 1.15), ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }), x = -10.55 - span / 2 + (n > 1 ? i * span / (n - 1) : 0), z = n > 3 ? (i % 2 ? -0.75 : 1.05) : 0.4; ch.root.position.set(x, 0.12, z); ch.root.rotation.y = PI / 2 - 0.35; ch.root.scale.setScalar(1.6); scene.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.05 }); tag.position.y = ch.height + 0.5 + (i % 2) * 0.36; ch.root.add(tag);
      const hold = makeStick(); hold.visible = false; ch.hold(hold);
      const thrown = makeStick(true); thrown.visible = false; scene.add(thrown);
      return { seat, ch, x, z, lx: 0, lz: 0, hold, thrown, held: 0, lit: false, done: false, fly: null, catch: [], selfs: 0, hits: 0, lost: 0, stun: 0, cool: 0, push: false, wasDown: false, botHold: 0, botAt: 0, botWait: 0, botErr: 0, botPush: 0, botFumble: false, buzz: 0, on: null, hot: false };
    });
    const boat = new THREE.Group();
    const px = c => inBoat ? boat.position.x + c.lx : c.ch.root.position.x, pz = c => inBoat ? boat.position.z + c.lz : c.z;

    // ----- aim markers: a spinning arrow over where your stick lands if you let go now (one draw for everybody) -----
    const aim = new THREE.InstancedMesh(keep(new THREE.ConeGeometry(0.32, 0.75, 4).rotateX(PI)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), C.length);
    aim.frustumCulled = false; aim.renderOrder = 5; C.forEach((c, i) => aim.setColorAt(i, new THREE.Color(ctx.color(c.seat)))); scene.add(aim);
    const aimO = new THREE.Object3D(), reach = held => SHORE + Math.min(2.2 + Math.min(held, FUSE) / FUSE * 21, 23) * NEAR;
    // the fuse, burning down over the arrow (nobody has to look back at their own head while they aim), and the ring where the stick will go off
    const bars = [0x0e1512, 0xffffff].map((c, i) => { const m = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, toneMapped: false })), C.length); m.frustumCulled = false; m.renderOrder = 6 + i; if (i) C.forEach((_, j) => m.setColorAt(j, new THREE.Color(0xffffff))); scene.add(m); return m; });
    const rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.955, 1, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false })), C.length); rings.frustumCulled = false; rings.renderOrder = 4; C.forEach((c, i) => rings.setColorAt(i, new THREE.Color(ctx.color(c.seat)))); scene.add(rings);
    const cA = C.map(c => new THREE.Color(ctx.color(c.seat))), cW = new THREE.Color(0xffffff), cF = new THREE.Color()
    // in the boat a throw goes out the back: where it lands, counted from the pontoon's middle
    const landRel = (c, held) => Math.max(c.lx - 0.3 - (2.2 + Math.min(held, FUSE) / FUSE * REACH), -(PL + 21));
    // on the dock: how long a stick still burns once it is in the water, and how deep that is
    const fuseLeft = held => Math.max(inBoat ? 0.25 : LEAST, FUSE - held - FLY);
    function blowY(held) { return Math.max(bedY(reach(held)) + 0.3, -fuseLeft(held) * SINK); }
    let crackle = 0;
    const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion();
    const screenAt = (x, y, z) => { v3.set(x, y, z).project(camera); return [((v3.x * 0.5 + 0.5) * 100).toFixed(1) + '%', ((0.5 - v3.y * 0.5) * 100).toFixed(1) + '%', v3.z < 1 && Math.abs(v3.x) < 1.05]; };
    // what a throw was worth, over the place it went off (in game time: a held game holds these too)
    const later = []; const gain = (c, text, big, x, y, z, wait = 0) => later.push({ t: wait, c, text, big, x, y, z });
    function showGain({ c, text, big, x, y, z }) { const d = document.createElement('div'); d.className = 'gain' + (big ? ' big' : ''); d.textContent = text; d.style.setProperty('--pc', ctx.color(c.seat)); const [sl, stp] = screenAt(typeof x === 'function' ? x() : x, y, z), l = Math.min(big ? 89 : 92, Math.max(big ? 11 : 8, parseFloat(sl))), t0 = Math.max(26, Math.min(60, parseFloat(stp)));
      const up = [...hud.querySelectorAll('.gain')], t = [0, 8, -8, 16, 24, 32].map(o => t0 + o).find(t => t > 22 && !up.some(e => Math.abs(parseFloat(e.style.left) - l) < 15 && Math.abs(parseFloat(e.style.top) - t) < 7.5)) || t0; d.style.left = l + '%'; d.style.top = t + '%'; hud.appendChild(d); setTimeout(() => d.remove(), 1600); }

    // ----- Uncle Dale's pontoon, the warden's boat, the deputy's jet ski (hidden until the chase) -----
    const wakeTex = canvasTex(128, 32, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.85)'); x.fillStyle = gr; x.fillRect(0, 4, w, h - 8); x.fillStyle = 'rgba(160,220,255,0.6)'; for (let i = 0; i < 40; i++) x.fillRect(rnd() * w, 4 + rnd() * (h - 8), 3 + rnd() * 8, 2); });
    const wakeM = keep(new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false })), wakeG = keep(new THREE.PlaneGeometry(1, 1));
    const wake = (parent, x, len, wid) => { const m = new THREE.Mesh(wakeG, wakeM); m.rotation.x = -PI / 2; m.scale.set(len, wid, 1); m.position.set(x - len / 2, 0.04, 0); m.renderOrder = 3; parent.add(m); return m; };
    const hatOn = (ch, y, col, cap, s = 1) => { const h = cap ? Gp(P(new THREE.SphereGeometry(0.27, 14, 8, 0, PI * 2, 0, PI / 2), col, [0, 0, 0], { s: [1, 0.75, 1] }), P(new THREE.BoxGeometry(0.34, 0.03, 0.3), col, [0, 0.01, 0.3]))
      : Gp(P(new THREE.CylinderGeometry(0.47, 0.47, 0.03, 18), col, [0, 0, 0]), P(new THREE.ConeGeometry(0.27, 0.36, 4), col, [0, 0.19, 0], { r: [0, PI / 4, 0] }), P(new THREE.CylinderGeometry(0.25, 0.26, 0.07, 12), 0x5a3e28, [0, 0.045, 0]));
      bake(h, [], { shadows: false }); h.position.y = y; h.scale.setScalar(s); ch.body.add(h); h.userData.y = y; return h; };
    {
      const g = new THREE.Group();
      for (const z of [-1.1, 1.1]) g.add(P(new THREE.CylinderGeometry(0.36, 0.36, 8.6, 14), 0xc4ccd2, [0, 0.12, z], { r: [0, 0, PI / 2] }), P(new THREE.SphereGeometry(0.36, 12, 8), 0xc4ccd2, [4.3, 0.12, z], { s: [1.6, 1, 1] }));
      g.add(P(new THREE.BoxGeometry(9.4, 0.12, 3.1), 0x2f5f86, [0, 0.5, 0])); // the deck (blue carpet)
      g.add(P(new THREE.BoxGeometry(9.4, 0.7, 0.07), 0xeeeae0, [0, 0.9, -1.5]), P(new THREE.BoxGeometry(9.42, 0.12, 0.09), 0xd8342a, [0, 1.15, -1.5])); // the fence at the back
      for (let i = 0; i < 7; i++) g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 5), 0xd0d4d8, [-4.5 + i * 1.5, 0.84, 1.5]));
      g.add(P(new THREE.BoxGeometry(9.2, 0.05, 0.05), 0xd0d4d8, [0, 1.15, 1.5])); // a thin rail in front, so the crew shows
      g.add(P(new THREE.BoxGeometry(0.8, 0.95, 0.8), 0xeeeae0, [3.75, 1.0, 0.1]), P(new THREE.BoxGeometry(0.08, 0.45, 0.72), 0x9fd8f5, [4.12, 1.66, 0.1], { r: [0, 0, -0.45] }), P(new THREE.TorusGeometry(0.2, 0.035, 6, 14), 0x222222, [3.38, 1.48, 0.1], { r: [0, PI / 2, 0.5] }));
      g.add(P(new THREE.BoxGeometry(0.9, 0.5, 0.55), 0xf4f4f0, [2.4, 0.81, -0.95]), P(new THREE.BoxGeometry(0.94, 0.1, 0.6), 0x3a8ad8, [2.4, 1.1, -0.95])); // the cooler
      g.add(P(new THREE.BoxGeometry(0.5, 0.6, 0.5), 0x3a3f46, [-4.95, 0.85, 0]), P(new THREE.BoxGeometry(0.54, 0.12, 0.54), 0xd8342a, [-4.95, 1.18, 0]), P(new THREE.BoxGeometry(0.18, 1.1, 0.2), 0x2a2a2a, [-4.95, 0.1, 0])); // the motor
      g.add(P(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5), 0xd0d4d8, [-4.5, 1.6, -1.4]), P(new THREE.BoxGeometry(0.7, 0.42, 0.02), 0xff6a2b, [-4.1, 2.45, -1.4]));
      bake(g, [], { shadows: L.sh }); boat.add(g); wake(boat, -PL - 0.3, 11, 2.8);
    }
    const dale = ctx.makeChar({ head: 4, arms: 2, legs: 1, color: 6 }, { shadows: false }); hatOn(dale, 1.38, 0xd8342a, true);
    dale.root.position.set(-16, 0.12, -1.6); dale.root.rotation.y = PI / 2 - 0.6; dale.root.scale.setScalar(1.45); scene.add(dale.root); let daleT = 0;
    { const t = ctx.nameTag('DALE', '#cfc8bd', { scale: 1 }); t.position.y = dale.height + 0.45; dale.root.add(t); }
    boat.visible = false; scene.add(boat);

    const wb = new THREE.Group(), warden = ctx.makeChar({ head: 0, arms: 1, legs: 4, color: 2 }, { shadows: false }), wHat = hatOn(warden, 1.24, 0xc9a86a, false);
    const lightR = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.16, 0.55)), keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a }))), lightB = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.16, 0.55)), keep(new THREE.MeshBasicMaterial({ color: 0x2a6aff })));
    {
      const g = new THREE.Group();
      g.add(P(new THREE.BoxGeometry(4.6, 0.75, 2.0), 0xf2f2ee, [-0.3, 0.12, 0]), P(new THREE.BoxGeometry(1.4, 0.75, 1.4), 0xf2f2ee, [1.95, 0.12, 0], { r: [0, PI / 4, 0] }));
      g.add(P(new THREE.BoxGeometry(4.62, 0.16, 2.02), 0x2f7a3a, [-0.3, 0.32, 0]), P(new THREE.BoxGeometry(1.42, 0.16, 1.42), 0x2f7a3a, [1.95, 0.32, 0], { r: [0, PI / 4, 0] }));
      g.add(P(new THREE.BoxGeometry(4.4, 0.08, 1.7), 0x8a949a, [-0.3, 0.5, 0]));
      g.add(P(new THREE.BoxGeometry(0.6, 0.9, 0.8), 0xf2f2ee, [0.75, 0.95, 0]), P(new THREE.BoxGeometry(0.08, 0.42, 0.8), 0x9fd8f5, [1.1, 1.58, 0], { r: [0, 0, -0.4] }));
      for (const x of [0.15, 1.25]) for (const z of [-0.7, 0.7]) g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5), 0xd0d4d8, [x, 1.35, z]));
      g.add(P(new THREE.BoxGeometry(1.5, 0.06, 1.6), 0xf2f2ee, [0.7, 2.2, 0]));
      g.add(P(new THREE.BoxGeometry(0.8, 0.5, 0.55), 0xf4f4f0, [-1.7, 0.8, -0.45]), P(new THREE.BoxGeometry(0.84, 0.1, 0.6), 0x2f7a3a, [-1.7, 1.08, -0.45])); // the evidence cooler
      g.add(P(new THREE.BoxGeometry(0.5, 0.6, 0.5), 0x3a3f46, [-2.95, 0.85, 0]), P(new THREE.BoxGeometry(0.54, 0.12, 0.54), 0x2f7a3a, [-2.95, 1.18, 0]), P(new THREE.BoxGeometry(0.18, 1.1, 0.2), 0x2a2a2a, [-2.95, 0.1, 0]));
      bake(g, [], { shadows: L.sh }); wb.add(g);
      lightR.position.set(0.7, 2.31, -0.38); lightB.position.set(0.7, 2.31, 0.38); wb.add(lightR, lightB);
      const side = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.2, 0.42)), keep(new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(512, 64, (x, w, h) => { x.font = '800 46px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#2f7a3a'; x.fillText('GAME WARDEN', w / 2, 48, w - 10); }) })));
      side.position.set(-0.5, 0.1, 1.02); wb.add(side); wake(wb, -WL - 0.4, 9, 2.4);
      warden.root.position.set(-0.55, 0.54, 0.25); warden.root.rotation.y = PI / 2 - 0.4; warden.root.scale.setScalar(1.3); wb.add(warden.root);
      const meg = bake(Gp(P(new THREE.ConeGeometry(0.15, 0.4, 10, 1, true), 0xf2f2ee, [0, -0.05, 0.12], { r: [-PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 6), 0x2a2a2a, [0, 0, -0.1], { r: [PI / 2, 0, 0] })), [], { shadows: false }); warden.hold(meg);
    }
    wb.visible = false; scene.add(wb);
    const js = new THREE.Group(), deputy = ctx.makeChar({ head: 0, arms: 1, legs: 0, color: 2 }, { shadows: false }), dHat = hatOn(deputy, 1.24, 0xc9a86a, false, 0.9);
    {
      const g = new THREE.Group();
      g.add(P(new THREE.BoxGeometry(1.8, 0.36, 0.8), 0xf2c12e, [-0.1, 0.08, 0]), P(new THREE.BoxGeometry(0.7, 0.36, 0.7), 0xf2c12e, [0.85, 0.08, 0], { r: [0, PI / 4, 0] }), P(new THREE.BoxGeometry(1.86, 0.08, 0.82), 0x2f7a3a, [-0.1, 0.2, 0]));
      g.add(P(new THREE.BoxGeometry(0.9, 0.18, 0.42), 0x1c1c1c, [-0.25, 0.35, 0]), P(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5), 0x2a2a2a, [0.45, 0.62, 0], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 5), 0x2a2a2a, [0.45, 0.45, 0], { r: [0, 0, 0.3] }));
      bake(g, [], { shadows: false }); js.add(g); wake(js, -JL - 0.2, 6, 1.2);
      deputy.root.position.set(-0.3, 0.3, 0); deputy.root.rotation.y = PI / 2; deputy.st.move = 'drive'; js.add(deputy.root);
    }
    js.visible = false; scene.add(js);

    // ----- the chase's lake: far bank and bed that ride with the camera, trees and weeds that slide by, and the set pieces -----
    const run = { len: 0, barX: 0, bridgeX: 0, lineX: 0, bar: null, wBar: false, wBridge: false, ducked: false, escaped: false, depAt: 0.55 };
    const ride = new THREE.Group();
    {
      const sand = bake(Gp(P(new THREE.BoxGeometry(80, 0.4, 12), 0xd8c08a, [0, -DEEP - 0.2, 0])), [], { shadows: false }); sand.children[0].receiveShadow = true;
      for (const [x, y, z, r, c] of [[-24, -4.5, -52, 17, 0x4f93bd], [-6, -6.5, -56, 18, 0x5b9cc4], [14, -4.5, -56, 19, 0x4f93bd], [33, -6, -52, 17, 0x5b9cc4]]) ride.add(P(new THREE.ConeGeometry(r, r * 1.25, 7), c, [x, y + 4, z], { r: [0, x, 0] }));
      ride.add(P(new THREE.SphereGeometry(16, 20, 10), 0x6fae4a, [-12, -9, -34], { s: [1.6, 0.9, 1] }), P(new THREE.SphereGeometry(14, 20, 10), 0x5c9a42, [18, -8, -38], { s: [1.8, 0.95, 1] }));
      ride.add(P(new THREE.BoxGeometry(80, 0.6, 6), 0x7fbf55, [0, -0.3, -9]), P(new THREE.BoxGeometry(80, 0.5, 0.1), 0xdcc48e, [0, -0.34, -6]), P(new THREE.BoxGeometry(80, 1.5, 12), 0x9a7650, [0, -DEEP - 1.1, 0]), P(new THREE.BoxGeometry(80, 1.8, 12), 0x7d5d40, [0, -DEEP - 2.7, 0]), P(new THREE.BoxGeometry(80, 9, 12), 0x5f4632, [0, -DEEP - 8, 0]));
      bake(ride, [], { shadows: false }); ride.add(sand); ride.position.x = cx; scene.add(ride);
      const sunny = new THREE.Mesh(keep(new THREE.PlaneGeometry(20, 20)), keep(new THREE.MeshBasicMaterial({ map: glowTex(keep, { size: 128, falloff: 2.6 }), color: 0xfff3c4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }))); sunny.position.set(17, 15, -62); ride.add(sunny);
    }
    // things that slide by: [mesh, count, spacing, how to place one]
    const slide = (geo, col, count, span, place) => { const im = new THREE.InstancedMesh(keep(geo), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: !!geo.attributes.color })), count); im.frustumCulled = false; scene.add(im); // (never culled: they move with the lake, and three works out where a batch is only once)
      const items = Array.from({ length: count }, (_, i) => ({ x: -span / 2 + (i + rnd()) * span / count, ...place(i) })); items.forEach((it, i) => im.setColorAt(i, new THREE.Color(Array.isArray(col) ? col[i % col.length] : col))); return { im, items, span }; };
    const pine = bake(Gp(P(new THREE.CylinderGeometry(0.1, 0.15, 0.7, 6), 0x6b4a2f, [0, -1.2, 0]), P(new THREE.ConeGeometry(0.86, 1.3, 8), 0x9fb8a4, [0, -0.45, 0]), P(new THREE.ConeGeometry(0.68, 1.15, 8), 0xc4d8c4, [0, 0.25, 0]), P(new THREE.ConeGeometry(0.46, 1.0, 8), 0xffffff, [0, 0.95, 0])), [], { shadows: false }).children[0].geometry;
    const trees = slide(pine, [0x4f9a4e, 0x3f8a55, 0x64a848, 0x3a7d5a], 46, 66, () => ({ y: 0, z: -7.4 - rnd() * 6, s: 0.8 + rnd() * 0.9, k: 'tree' }));
    const stones = slide(new THREE.DodecahedronGeometry(0.3), [0xa89a86, 0xa89a86, 0x4a3626], 18, 60, () => ({ y: -DEEP - 0.9 - rnd() * 1.6, z: 5.92, s: 0.5 + rnd() * 0.8, k: 'rock' }));
    const weeds = slide(new THREE.ConeGeometry(0.12, 1.6, 5), [0x3a8a4a, 0x2f7a3e], 22, 56, () => ({ y: -DEEP + 0.6, z: -2.4 + rnd() * 5, s: 0.6 + rnd() * 1.1, k: 'weed' }));
    const rocks = slide(new THREE.DodecahedronGeometry(0.5), 0x8a8a80, 10, 56, () => ({ y: -DEEP + 0.1, z: -3 + rnd() * 6, s: 0.6 + rnd() * 0.8, k: 'rock' }));
    const slideM = new THREE.Object3D(), SLIDE = [trees, weeds, rocks, stones];
    for (const S of SLIDE) for (const it of S.items) { it.x += cx; if (it.k !== 'tree' && it.y > -DEEP - 0.5 && it.x < -2.2) it.x += S.span; } // (nothing grows in the shore)
    function slideBy() {
      for (const S of SLIDE) { S.items.forEach((it, i) => { while (it.x < cx - S.span / 2 - 4) it.x += S.span; slideM.position.set(it.x, it.k === 'tree' ? 1.45 * it.s : it.y + (it.k === 'weed' ? 0.8 * it.s - 0.8 : 0), it.z); slideM.scale.setScalar(it.s); if (it.k === 'weed') slideM.scale.y = it.s * 1.3; slideM.rotation.set(0, i, 0); slideM.updateMatrix(); S.im.setMatrixAt(i, slideM.matrix); }); S.im.instanceMatrix.needsUpdate = true; }
    }
    const sandbar = bake(Gp(slab([[-6.4, -DEEP - 0.1], ...Array.from({ length: 33 }, (_, i) => [-6.4 + i * 0.4, barTop(-6.4 + i * 0.4)]), [6.4, -DEEP - 0.1]], 5.94, 0xe2cb94), ...[[-0.9, -2.4], [0.6, -3.2], [1.0, 1.2], [-0.4, 3.6], [0.9, 4.4]].flatMap(([x, z]) => [-0.14, 0, 0.14].map(d => P(new THREE.ConeGeometry(0.07, 0.62 - Math.abs(d) * 1.4, 4), 0x6a9a3a, [x + d, 0.32, z], { r: [0, 0, -d * 2] }))), P(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 10), 0xf4f4f0, [-0.2, 0.75, -4.4]), P(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10), 0xff7a1a, [-0.2, 1.1, -4.4])), [], { shadows: false });
    sandbar.visible = false; scene.add(sandbar);
    const bridge = new THREE.Group();
    {
      const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(2.6, 0.3, 17), 0x8f6a40, [0, 2.9, -2.5]));
      for (const x of [-1.22, 1.22]) g.add(P(new THREE.BoxGeometry(0.1, 0.5, 17), 0x6b4a2f, [x, 3.3, -2.5]));
      for (const x of [-1.0, 1.0]) for (const z of [-9, -4.4, 4.4]) g.add(P(new THREE.CylinderGeometry(0.16, 0.16, 9.4, 8), 0x6b4a2f, [x, -1.8, z]));
      bake(g, [], { shadows: false }); bridge.add(g); bridge.visible = false; scene.add(bridge);
    }
    const line = new THREE.Group();
    {
      const g = new THREE.Group();
      for (let i = 0; i < 10; i++) g.add(P(new THREE.SphereGeometry(0.28, 10, 8), 0xff7a1a, [0, 0.1, -5.4 + i * 1.2]));
      g.add(P(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 6), 0x6b4a2f, [0.4, 0.9, -4.6]));
      bake(g, [], { shadows: false }); line.add(g);
      const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.6, 1.3)), keep(new THREE.MeshBasicMaterial({ map: canvasTex(512, 184, (x, w, h) => { x.fillStyle = '#2f7a3a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f4f4f0'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16); x.fillStyle = '#f4f4f0'; x.textAlign = 'center'; x.font = '700 34px Oxanium, system-ui, sans-serif'; x.fillText('NOW LEAVING', w / 2, 62, w - 40); x.font = '800 54px Oxanium, system-ui, sans-serif'; x.fillText('KABOOM COUNTY', w / 2, 130, w - 40); }) })));
      sign.position.set(0.4, 2.9, -4.5); line.add(sign); line.visible = false; scene.add(line);
    }

    // ----- the weigh-in board -----
    hud.innerHTML = `<div class="card"><small>GREETINGS FROM</small><b>LAKE KABOOM</b></div><div class="cast"></div><div class="run"><i class="me"></i><i class="wd"></i></div><div class="board">${C.map(c => `<div style="--pc:${ctx.color(c.seat)}"><span>${c.seat.name}</span><b>0.0</b><i>LB</i></div>`).join('')}</div><div class="pop"></div><div class="meg"></div><div class="siren"></div><div class="fade"></div>`;
    const el = { cast: hud.querySelector('.cast'), run: hud.querySelector('.run'), me: hud.querySelector('.run .me'), wd: hud.querySelector('.run .wd'), board: [...hud.querySelectorAll('.board > div')], pop: hud.querySelector('.pop'), meg: hud.querySelector('.meg'), siren: hud.querySelector('.siren'), fade: hud.querySelector('.fade') };
    const text = (e, t) => { if (e._t !== t) e.textContent = e._t = t; }, left = (e, k) => { const v = Math.round(Math.min(1, Math.max(0, k)) * 250) / 2.5; if (e._l !== v) { e._l = v; e.style.left = v + '%'; } }; // (the page is touched only when something on it changes)
    const total = c => Math.round(c.catch.reduce((a, f) => a + f.lb, 0) * 10) / 10;
    const board = () => { const order = [...C].sort((a, b) => total(b) - total(a)); el.board.forEach((e, i) => { const b = e.querySelector('b'), v = total(C[i]).toFixed(1); if (b.textContent !== v) { e.classList.remove('up', 'down'); void e.offsetWidth; e.classList.add(+v > +b.textContent ? 'up' : 'down'); b.textContent = v; } e.style.order = order.indexOf(C[i]); }); };
    let popT = 0; const pop = (t, sub = '') => { el.pop.innerHTML = `${t}${sub ? `<small>${sub}</small>` : ''}`; el.pop.classList.remove('on'); void el.pop.offsetWidth; el.pop.classList.add('on'); popT = 2.2; };
    let megT = 0, chatT = 3; const say = kind => { const l = SAY[kind] || [kind]; el.meg.textContent = l[Math.floor(Math.random() * l.length)]; el.meg.classList.remove('on'); void el.meg.offsetWidth; el.meg.classList.add('on'); megT = 2.4; chatT = 4.5 + Math.random() * 3; warden.st.move = 'drink'; };

    // ----- blasts, spray, smoke: soft puffs and drops that fly, each kind one draw however many there are -----
    const PN = 170, DN = 150, puffs = softPuffs(PN, keep, { detail: 8, soft: 1.1, fog: false }), ps = Array.from({ length: PN }, () => ({ t: 1, T: 0 })), ds = Array.from({ length: DN }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 0 })); puffs.mesh.renderOrder = 4; scene.add(puffs.mesh);
    const drops = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.08, 1)), keep(new THREE.MeshBasicMaterial({ color: 0xeefaff, toneMapped: false })), DN); drops.frustumCulled = false; scene.add(drops); for (let i = 0; i < DN; i++) drops.setMatrixAt(i, ZERO);
    let pi = 0, di = 0; const R = (a = 1) => (Math.random() - 0.5) * 2 * a;
    // a puff grows from s0 to s1 and fades over its life; g pulls it down (or up); wet ones stay under the water, wait holds one back
    const puff = (x, y, z, vx, vy, T, s0, s1, col, a, g = 0, wet = false, wait = 0) => { const p = ps[pi]; Object.assign(p, { t: -wait, T, x, y, z, vx, vy, s0, s1, a, g, wet }); puffs.set(pi, x, y, z, s0, col, 0); pi = (pi + 1) % PN; };
    const spray = (x, z, n, wide, up) => { for (let i = 0; i < n; i++) { const d = ds[di]; di = (di + 1) % DN; Object.assign(d, { on: true, x: x + R(0.3), y: 0.05, z: z + R(0.4), vx: R(wide), vy: up * (0.45 + Math.random() * 0.55), s: 0.6 + Math.random() * 1.1 }); } };
    // a column of water with its drops, k strong
    const spout = (x, z, k) => { const n = Math.round(3 + 7 * k); for (let i = 0; i < n; i++) puff(x + R(0.22), 0.1, z, R(0.9), (3 + 9.5 * i / n) * (0.35 + 0.65 * k), 0.75 + 0.35 * k, 0.3, 0.6 + 0.7 * k, i % 3 ? 0xffffff : 0xcdeefb, 0.95, 15); for (let i = 0; i < 4; i++) puff(x + (i - 1.5) * 0.5, 0.05, z, (i - 1.5) * 2.2, 0.8, 0.7, 0.3, 0.9 * k + 0.2, 0xe6f8ff, 0.75, 2); spray(x, z, Math.round(5 + 13 * k), 1.5 + 2.6 * k, 5 + 7.5 * k); };
    const fire = (x, y, z, k = 1, wet = false) => { puff(x, y, z, 0, 0, 0.16, 0.7 * k, 2.3 * k, 0xfffbe0, 1, 0, wet); for (let i = 0; i < 5; i++) puff(x + R(0.4) * k, y + R(0.35) * k, z, R(2.6) * k, R(2) * k, 0.34 + Math.random() * 0.14, 0.5 * k, 1.35 * k, i % 2 ? 0xffb02e : 0xff6a2b, 0.95, 0, wet); };
    const smoke = (x, y, z, n = 8) => { for (let i = 0; i < n; i++) puff(x + R(0.4), y + R(0.3), z, R(0.9), 0.7 + Math.random() * 1.3, 1.1 + Math.random() * 0.7, 0.35, 1.1, i % 2 ? 0x8a8580 : 0x5c5854, 0.7, -0.4, false, 0.08 + i * 0.02); };
    function boom(x, y, z) { // under the water: a flash, a ball of bubbles, and a column that is taller the shallower it was
      fire(x, y, z, 0.9, true); for (let i = 0; i < 15; i++) { const a = Math.random() * PI * 2, r = 0.5 + Math.random() * 2.4; puff(x + R(0.5), y + R(0.45), z, Math.cos(a) * r * 2, Math.sin(a) * r * 1.6, 0.7 + Math.random() * 0.7, 0.16 + Math.random() * 0.2, 0.3 + Math.random() * 0.6, i % 3 ? 0xdff6ff : 0xa9e2f5, 0.8, -2.4, true, Math.random() * 0.14); }
      spout(x, z, Math.max(0.3, 1 + y / 6.5)); }
    function fly3(dt) {
      for (let i = 0; i < PN; i++) { const p = ps[i]; if (p.t >= p.T) continue; p.t += dt; if (p.t < 0) continue; if (p.t >= p.T) { puffs.set(i, 0, -99, 0, 0, null, 0); continue; } const k = p.t / p.T, dr = Math.exp(-dt * (p.wet ? 2.6 : 0.9)); p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const r = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k)); if (p.wet && p.y > -r * 0.5) p.y = -r * 0.5; puffs.set(i, p.x, p.y, p.z, r, null, p.a * (1 - k * k)); }
      puffs.flush(); let any = false; for (let i = 0; i < DN; i++) { const d = ds[i]; if (!d.on) continue; any = true; d.vy -= 15 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y < 0) { d.on = false; drops.setMatrixAt(i, ZERO); } else { dropM.makeScale(d.s, d.s, d.s); dropM.setPosition(d.x, d.y, d.z); drops.setMatrixAt(i, dropM); } } drops.visible = any; if (any) drops.instanceMatrix.needsUpdate = true;
    }
    const dropM = new THREE.Matrix4();

    let wakeT = 0, pv = -1, T = 0, phase = 'intro', pt = 0, cast = 0, shake = 0, bx = 0, vb = 0, cutDone = false, sirenT = 0, sirenHi = false;
    // the law: the warden's boat and the deputy's jet ski. x is the middle of the boat along the lake; r how fast it closes on
    // the pontoon; evid the evidence cooler (fish that a hit spills to the thrower)
    const W = { on: false, park: null, hl: WL, g: wb, ch: warden, hat: wHat, x: -99, r: 0, stun: 0, back: 0, cool: 0, stuck: 0, hold: 0, enter: true, hits: 0, busts: 0, evid: [], hatT: 9, spin: 0, mad: 0 };
    const D = { on: false, done: false, hl: JL, g: js, ch: deputy, hat: dHat, x: -99, r: 0, back: 0, leave: false, fly: -1, hits: 0, busts: 0, evid: [], z: 1.9 };
    const hump = d => 0.42 * Math.exp(-Math.pow(d / 5, 4)); // a hull slides over the sand, not through it
    const gapOf = U => (bx - PL) - (U.x + U.hl);
    const G = { scene, camera, done: false, results: [], headline: '', C, fish, W, D, run, lastBust: null,
      get phase() { return phase; }, get cast() { return cast; }, get bx() { return bx; }, get gap() { return gapOf(W); },
      // test hooks: skip the dock; put the warden right under where player i's stick would land; run the sandbar now
      toChase() { if (CHASE > 0 && phase !== 'chase' && phase !== 'chasein') { for (const c of C) { c.fly = null; c.thrown.visible = false; c.lit = false; c.hold.visible = false; } startSiren(); } },
      park(i) { W.park = i; W.enter = false; W.r = 0; W.cool = 2; },
      sandbar() { if (!run.bar) { run.barX = bx + PL + 1.7; sandbar.position.x = run.barX; startBar(); } },
      bust(U = W) { bust(U); }, ring: held => [reach(held), blowY(held), RING],
    };
    const throwPad = c => ctx.screen(c.seat, { kind: 'one', label: { label: 'HOLD', sub: inBoat ? 'let go to throw at the warden' : 'let go to throw' } });
    const pushPad = c => ctx.screen(c.seat, { kind: 'one', label: { label: 'PUSH', sub: 'hold to push off the sandbar' } });

    // a bot on the dock thinks of a few throws and goes with the one that looks best, a little early or late
    function botPick() { let best = 0, h = 0.4 + Math.random() * 2.3; for (let i = 0; i < 3; i++) { const t = 0.4 + Math.random() * 2.3, x = reach(t), y = blowY(t); let v = 0; for (const f of fish) if (!f.dead && Math.hypot(f.x - x, (f.y - y) * 1.2) < RING) v += f.lb; if (v > best) { best = v; h = t; } } return h + (Math.random() - 0.5) * 0.3; }
    function startCast() {
      cast++; phase = 'intro'; pt = ctx.test ? 0.8 : 2.2; dealFish(); syncFish();
      for (const c of C) { Object.assign(c, { held: 0, lit: false, done: false, fly: null, wasDown: !c.seat.bot, botHold: 0.6 + Math.random() * 2.25, botAt: 0.3 + Math.random() * 1.8 }); c.hold.visible = false; c.thrown.visible = false; c.ch.st.move = 'stand'; throwPad(c); ctx.status(c.seat, { msg: `CAST ${cast} OF ${CASTS}` }); }
      el.cast.textContent = `CAST ${cast} / ${CASTS}`; board();
      ctx.banner(`CAST ${cast}`, cast === 1 ? 'hold to light · let go to throw' : cast === CASTS ? (CHASE > 0 ? 'last one off the dock' : 'last one. go big.') : '', ctx.test ? 0.7 : 1.8);
    }
    function light(c) { c.lit = true; c.held = 0; c.hot = false; c.on = null; ctx.status(c.seat, { msg: 'LIT. LET GO TO THROW.' }); c.hold.visible = true; if (c.ch.st.move !== 'duck') c.ch.st.move = 'stand'; ctx.tone({ type: 'square', f0: 1400, f1: 1800, dur: 0.05, vol: 0.04 }); }
    function fuse(c, dt) {
      c.held += dt; const k2 = c.held / FUSE;
      c.hold.spark.scale.setScalar(0.7 + Math.random() * 0.8); if (k2 > 0.72 && !c.hot) { c.hot = true; ctx.status(c.seat, { msg: 'LET GO!' }); } if ((c.buzz -= dt) <= 0) { c.buzz = k2 > 0.7 ? 0.15 : 0.45; ctx.vibrate(c.seat, 25); }
    }
    function selfBoom(c) {
      c.lit = false; c.hold.visible = false; c.selfs++; shake = 0.5;
      { const y = (inBoat ? DECK : 0.12) + 1.5; fire(px(c), y, pz(c) + 0.5, 0.8); smoke(px(c), y, pz(c) + 0.5); } snd('df-self', 'buzz', 1); ctx.vibrate(c.seat, 500); c.ch.st.move = 'sit';
      if (c.catch.length) { const big = c.catch.reduce((m, f) => f.lb > m.lb ? f : m, c.catch[0]); c.catch.splice(c.catch.indexOf(big), 1); pop(`${c.seat.name} HELD IT TOO LONG`, `there goes the ${big.def.name.toLowerCase()} (${big.lb} lb)`); }
      else pop(`${c.seat.name} HELD IT TOO LONG`, 'nothing to lose but eyebrows');
      if (inBoat) { c.wasDown = !c.seat.bot; c.stun = 2.2; // (a thumb that is still down has to let go before it lights the next one)
        ctx.status(c.seat, { msg: 'KABOOM. IN YOUR HAND. SIP.' }); }
      else { c.done = true; ctx.screen(c.seat, { kind: 'wait', title: 'KABOOM', body: 'In your hand. Sip.' }); }
      board();
    }
    function throwIt(c) {
      c.lit = false; c.hold.visible = false; if (c.ch.st.move !== 'duck') { c.ch.st.move = 'swing'; c.ch.st.swingT = 0.5; }
      if (inBoat) {
        c.cool = 0.9; c.botWait = 0.3 + Math.random() * 1.4;
        c.fly = { t: 0, rel: true, x0: c.lx - 0.3, y0: DECK + 1.7, x1: landRel(c, c.held), z: boat.position.z + c.lz * 0.5, left: fuseLeft(c.held), state: 'air', y: DECK + 1.7, x: px(c) };
        ctx.status(c.seat, { msg: 'THROWN' });
      } else {
        c.done = true; const x0 = c.ch.root.position.x + 0.3;
        c.fly = { t: 0, rel: false, x0, y0: 1.9, x1: reach(c.held), z: c.z * 0.6, left: fuseLeft(c.held), state: 'air', y: 1.9, x: x0 };
        ctx.screen(c.seat, { kind: 'wait', title: 'Thrown', body: `About ${Math.round((c.fly.x1 - SHORE) / NEAR)} feet out. Fingers crossed.` });
      }
      c.thrown.visible = true; ctx.tone({ type: 'sine', f0: 500, f1: 260, dur: 0.25, vol: 0.06 });
    }
    // the stick comes down: in the warden's boat (or on the jet ski) it sits there fizzing; anywhere else it sinks
    function land(c) {
      const f = c.fly; f.t = 0;
      if (inBoat) for (const U of [D, W]) if (U.on && !(U.fly >= 0) && !(U.stun > 0) && Math.abs(f.x - U.x) < U.hl + 0.35) {
        f.state = 'in'; f.tgt = U; f.off = Math.max(-U.hl + 0.3, Math.min(U.hl - 0.3, f.x - U.x)); f.left = 0.55; snd('df-clang', 'thud', 0.6); if (U === W) say('inboat'); return;
      }
      f.state = 'sink'; spout(f.x, f.z, 0.08); snd('df-splash', 'thud', 0.4);
    }
    function blast(c) { if (!inBoat) { dale.st.move = 'cheer'; daleT = 1.4; }
      const f0 = c.fly; c.thrown.visible = false; if (f0.state === 'in') { fire(f0.x, f0.y + 0.5, f0.z + 0.4, 0.62); smoke(f0.x, f0.y + 0.7, f0.z + 0.4, 5); spray(f0.x, 1.2, 8, 3.5, 8); } else boom(f0.x, f0.y, f0.z); shake = Math.max(shake, 0.25);
      for (const f of fish) if (!f.dead && Math.abs(f.x - f0.x) < 5.5) { f.fear = 1; f.dir = f.x < f0.x ? -1 : 1; } // the ones it misses clear off
      snd('df-boom', 'thud', 0.9, 0.9 + Math.random() * 0.2);
      if (inBoat && phase === 'chase') for (const U of [W, D]) if (U.on && !(U.fly >= 0) && !(U.stun > 0) && (f0.state === 'in' ? f0.tgt === U : f0.y > -1.3 && Math.abs(f0.x - U.x) < U.hl + 0.5)) hitLaw(U, c);
      const got = fish.filter(f => !f.dead && Math.hypot(f.x - f0.x, (f.y - f0.y) * 1.2) < (inBoat ? BLAST : RING));
      for (const f of got) { f.dead = true; f.by = c; f.up = 0; c.catch.push(f); if (inBoat && f.def.len > 2) run.monster = true; }
      if (got.length) { const best = got.reduce((m, f) => f.lb > m.lb ? f : m); const sum = Math.round(got.reduce((a, f) => a + f.lb, 0) * 10) / 10; gain(c, sum > 0 ? `+${sum} LB` : 'A BOOT', sum >= 15, f0.x, 2.2, f0.z, 0.45); if (best.def.rare || best.lb >= 15) pop(`${c.seat.name}: ${best.def.name}!`, best.def.boot ? '0 lb. it is a boot.' : `${best.lb} lb`); ctx.status(c.seat, { msg: sum > 0 ? `+${sum} LB` : 'A BOOT. IT WEIGHS NOTHING.' }); }
      else if (f0.state !== 'in') { ctx.status(c.seat, { msg: 'NOTHING. JUST WET.' }); if (!inBoat) gain(c, 'JUST WET', false, f0.x, 2.2, f0.z, 0.3); }
      c.fly = null; board();
    }

    // ----- act 2: the siren, the cut to the boat, the chase -----
    function startSiren() {
      phase = 'siren'; pt = ctx.test ? 1.2 : 3.2; el.siren.classList.add('on'); pop('UH OH', 'is that a siren?');
      ctx.banner('GAME WARDEN!', 'everybody in Uncle Dale\'s boat', ctx.test ? 1 : 2.6);
      dale.st.move = 'panic'; daleT = 99; for (const c of C) { c.ch.st.move = 'panic'; ctx.screen(c.seat, { kind: 'wait', title: 'THE WARDEN!', body: 'Everybody in Uncle Dale\'s boat. Make for the county line.' }); ctx.status(c.seat, { msg: 'RUN' }); }
    }
    function setupChase() {
      inBoat = true; post.visible = false; boat.visible = wb.visible = true; sandbar.visible = bridge.visible = line.visible = true;
      bx = 0; vb = VB; cx = bx - 6.5; boat.position.set(bx, 0, -0.35);
      run.len = VB * CHASE; run.barX = run.len * Math.min(0.9, Math.max(0.1, ctx.opt('dfbar', 0.4))); run.bridgeX = run.len * 0.72; run.lineX = run.len;
      sandbar.position.set(run.barX, 0, -0.3); bridge.position.set(run.bridgeX, 0, 0); line.position.set(run.lineX, 0, 0);
      boat.add(dale.root); dale.root.position.set(3.05, DECK, 0.15); dale.root.rotation.y = PI / 2 - 0.5; dale.root.scale.setScalar(1.35);
      layBed(() => -DEEP); lakeU.uL.value = -999; view.top = 7.3; later.length = 0; for (const p of ps) p.T = 0; for (let i = 0; i < PN; i++) puffs.set(i, 0, -99, 0, 0, null, 0); ds.forEach((d, i) => { d.on = false; drops.setMatrixAt(i, ZERO); }); drops.instanceMatrix.needsUpdate = true;
      const span = Math.min(5.6, (n - 1) * 0.95);
      C.forEach((c, i) => {
        c.lx = -1.1 + (n > 1 ? (i / (n - 1) - 0.5) * span : 0); c.lz = n > 3 ? (i % 2 ? -0.35 : 0.75) : 0.45; boat.add(c.ch.root); c.ch.root.position.set(c.lx, DECK, c.lz); c.ch.root.rotation.y = -PI / 2 + 0.4; c.ch.root.scale.setScalar(1.4); 
        Object.assign(c, { held: 0, lit: false, done: false, fly: null, stun: 0, cool: 0, push: false, wasDown: !c.seat.bot, botWait: 0.5 + Math.random() * 1.5 }); c.hold.visible = c.thrown.visible = false; c.ch.st.move = 'stand';
      });
      Object.assign(W, { on: true, x: bx - PL - WL - 24, r: 0, stun: 0, back: 0, cool: 0, stuck: 0, hold: 0, enter: true, spin: 0, mad: 0 });
      W.evid = [2, 3, 4].map(k => ({ def: FISH[k], lb: Math.round((FISH[k].lb[0] + rnd() * (FISH[k].lb[1] - FISH[k].lb[0])) * 10) / 10 }));
      run.monster = rnd() > 0.3; // the lake monster shows up in the chase only now and then
      dealChaseFish(); for (const S of SLIDE) S.items.forEach(it => { it.x += cx - 2.4; });
      el.run.classList.add('on'); el.siren.classList.remove('on');
      for (const c of C) c.ch.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
    }
    function startBar() {
      run.bar = { p: 0, t: 0, done: false }; vb = 0; shake = 0.5; snd('df-grind', 'thud', 0.9); say('bar');
      ctx.banner('SANDBAR!', 'everybody HOLD to push', ctx.test ? 0.8 : 1.6);
      for (const c of C) { if (c.lit) throwIt(c); c.push = false; c.botPush = 0.2 + Math.random() * 0.8; pushPad(c); ctx.status(c.seat, { msg: 'SANDBAR. HOLD TO PUSH.' }); }
    }
    function endBar() {
      run.bar.done = true; vb = 1.5; pop('OFF THE BAR!', ''); snd('df-splash', 'thud', 0.5);
      for (const c of C) { c.push = false; if (c.stun <= 0) c.ch.st.move = 'stand'; c.wasDown = !c.seat.bot && ctx.ctl(c.seat).down(0); throwPad(c); ctx.status(c.seat, { msg: 'GO GO GO' }); }
    }
    function hitLaw(U, c) {
      c.hits++; U.hits++; ctx.vibrate(c.seat, 200); snd('df-clang', 'thud', 0.8); shake = Math.max(shake, 0.35);
      const spill = U.evid.length ? U.evid.reduce((m, f) => f.lb > m.lb ? f : m) : null;
      if (spill) { U.evid.splice(U.evid.indexOf(spill), 1); c.catch.push(spill); const u = U; flyFish(spill.def, () => [u.x, 1.4, u.g.position.z], () => [px(c), DECK + 1.6, pz(c)]); gain(c, `+${spill.lb} LB`, spill.lb >= 15, () => (u.x + bx) / 2, 3.2, 0, 0.5); }
      if (U === W) {
        W.stun = 1.2; W.spin = 0; W.mad = Math.min(3.6, W.mad + MAD); hatOff(); say('hit');
        pop(`${c.seat.name} HIT THE WARDEN!`, spill ? `his evidence spills: a ${spill.lb} lb ${spill.def.name.toLowerCase()}` : 'there goes his hat');
      } else {
        D.fly = 0; pop(`${c.seat.name} SANK THE DEPUTY!`, spill ? `he drops your ${spill.def.name.toLowerCase()} (${spill.lb} lb)` : 'he will be fine. the jet ski will not.');
      }
      ctx.status(c.seat, { msg: U === W ? 'DIRECT HIT. HAND ONE OUT.' : 'DEPUTY DOWN. HAND ONE OUT.' }); board();
    }
    function hatOff() { if (W.hatT < 1.8) return; W.hatT = 0; scene.attach(wHat); wHat.userData.v = [1.5 + Math.random(), 5.5]; }
    function bust(U) {
      const all = C.flatMap(c => c.catch.map(f => [c, f]));
      U.busts++; W.mad = U === W ? 0 : W.mad; U.cool = 3; U.back = 1.5; shake = 0.6; snd('df-bust', 'buzz', 0.8);
      if (U === W) say('bust'); else { say('deputy'); D.leave = true; }
      if (!all.length) { pop('BUSTED!', 'nothing aboard, so Dale gets a ticket'); return; }
      const [o, f] = all.reduce((m, e) => e[1].lb > m[1].lb ? e : m);
      o.catch.splice(o.catch.indexOf(f), 1); o.lost++; U.evid.push(f); G.lastBust = { i: C.indexOf(o), lb: f.lb };
      flyFish(f.def, () => [px(o), DECK + 1.4, pz(o)], () => [U.x, 1.4, U.g.position.z]); ctx.vibrate(o.seat, 400); ctx.status(o.seat, { msg: 'CONFISCATED. SIP.' });
      pop('BUSTED!', `${U === W ? 'the warden' : 'the deputy'} takes ${o.seat.name}'s ${f.lb} lb ${f.def.name.toLowerCase()}`); board();
    }
    function startEscape() {
      phase = 'escape'; pt = ctx.test ? 1.5 : 3.8; run.escaped = true; say('line'); el.pop.classList.remove('on'); popT = 0; el.siren.classList.remove('on', 'hot');
      ctx.banner('GOT AWAY!', 'the warden can\'t cross the county line', ctx.test ? 1.2 : 3); snd('df-win', 'ding', 0.8);
      for (const c of C) { if (c.lit) { c.lit = false; c.hold.visible = false; } if (c.push) c.push = false; c.ch.st.move = 'cheer'; ctx.screen(c.seat, { kind: 'wait', title: 'GOT AWAY', body: `${total(c).toFixed(1)} lb in the cooler.` }); }
      dale.st.move = 'cheer'; if (D.on && D.fly < 0) D.leave = true;
    }
    function moveLaw(dt) {
      const prog = Math.min(1, bx / run.len), barOn = run.bar && !run.bar.done;
      if (W.on) {
        W.stun -= dt; W.back -= dt; W.cool -= dt; W.hold -= dt;
        let r = (1.5 + 1.6 * prog) * (0.7 + 0.06 * n) + (gapOf(W) > 12 ? 2.4 : 0) + (barOn ? 1.2 : 0) + W.mad; // a bigger crew throws more, so he pushes harder; and every hit makes him madder, until he gets a fish
        if (W.enter) { r = 6; if (gapOf(W) < 16) { W.enter = false; say('enter'); } }
        if (W.stun > 0) r = -2.5; else if (W.back > 0) r = -6;
        if (phase === 'escape') r = 3; // he races up to the line, and stops there
        if (W.hold > 0) r = 0;
        W.r += (r - W.r) * Math.min(1, dt * (W.stun > 0 || W.back > 0 || W.hold > 0 ? 8 : 2.5));
        if (W.stuck > 0) W.stuck -= dt; else W.x += (vb + W.r) * dt;
        if (!run.wBar && run.bar && W.x + WL >= run.barX - 1.8) { run.wBar = true; W.stuck = ctx.test ? 0.8 : 1.5; say('stuck'); pop('HE\'S STUCK TOO!', ''); snd('df-grind', 'thud', 0.7); }
        if (!run.wBridge && W.x >= run.bridgeX) { run.wBridge = true; hatOff(); say('bridge'); snd('df-bonk', 'thud', 0.8); W.stun = Math.max(W.stun, 0.4); }
        if (W.park != null) { const c = C[W.park], f = c.fly; // a test parks him under one player's arrow until that stick comes down
          if (c.lit || (f && f.rel && f.state !== 'sink')) { W.hold = 0.3; W.stun = 0; W.back = 0; if (c.lit) W.x = bx + landRel(c, c.held); else if (f.state === 'air') W.x = bx + f.x1; } else W.park = null; }
        if (phase === 'escape') W.x = Math.min(W.x, run.lineX - WL - 1.2);
        if (gapOf(W) < 0) W.x = bx - PL - WL;
        if (phase === 'chase' && gapOf(W) <= 0.35 && W.stun <= 0 && W.back <= 0 && W.cool <= 0 && W.hold <= 0) bust(W);
        if (!barOn && phase === 'chase' && W.stun <= 0 && (chatT -= dt) <= 0 && gapOf(W) < 18) say('chase');
      }
      if (!D.on && !D.done && phase === 'chase' && prog >= run.depAt) { Object.assign(D, { on: true, x: bx - PL - JL - 26, r: 0, back: 0, leave: false, fly: -1, evid: [] }); js.visible = true; deputy.root.position.y = 0.3; deputy.root.rotation.set(0, PI / 2, 0); js.rotation.set(0, 0, 0); pop('BACKUP!', 'a deputy on a jet ski'); say('deputy'); }
      if (D.on) {
        if (D.fly >= 0) { // blown off his jet ski: up, a flip, a splash
          D.fly += dt; const k = Math.min(1, D.fly / 1.3); deputy.root.position.y = 0.3 + Math.sin(k * PI) * 4.2; deputy.root.rotation.x = -k * PI * 2; js.rotation.y += dt * 9; D.x += (vb - 2) * dt;
          if (k >= 1) { spout(D.x, D.z, 0.7); snd('df-splash', 'thud', 0.6); D.on = false; D.done = true; js.visible = false; }
        } else {
          D.back -= dt;
          let r = D.leave ? -9 : 2.6 + (gapOf(D) > 12 ? 1.6 : 0) + (barOn ? 0.8 : 0); if (D.back > 0 && !D.leave) r = -6;
          D.r += (r - D.r) * Math.min(1, dt * 3); D.x += (vb + D.r) * dt;
          if (gapOf(D) < 0) D.x = bx - PL - JL;
          if (D.leave && D.x < cx - 26) { D.on = false; D.done = true; js.visible = false; W.evid.push(...D.evid); D.evid.length = 0; }
          if (phase === 'chase' && !D.leave && gapOf(D) <= 0.35 && D.back <= 0) bust(D);
        }
        D.z = 2.0 + Math.sin(T * 1.4) * 0.6;
      }
    }
    // bots: aim for the law when it is in reach (the arrow walks back as you hold: let go once it reaches him), fish otherwise
    function botDown(c, dt, barOn) {
      if (barOn) return run.bar.t > c.botPush;
      if (phase !== 'chase' || c.stun > 0) return false;
      if (!c.lit) { if (c.cool > 0 || (c.botWait -= dt) > 0) return false; c.botErr = (Math.random() - 0.5) * 5.2; c.botFumble = Math.random() < 0.04; c.botHold = 0.5 + Math.random() * 2.1; c.botLaw = Math.random() < 0.65; return true; }
      if (c.held >= FUSE - 0.15 && !c.botFumble) return false;
      const tgt = c.botLaw && [D, W].find(U => U.on && !(U.fly >= 0) && !(U.stun > 0) && gapOf(U) < REACH - 2);
      if (tgt) return landRel(c, c.held) > tgt.x - bx + tgt.r * FLY + c.botErr;
      return c.held < c.botHold;
    }
    function chaseCrew(dt) {
      const barOn = run.bar && !run.bar.done, under = Math.abs(bx - run.bridgeX) < PL + 1.6;
      if (under !== run.ducked) { run.ducked = under; if (under) { pop('DUCK!', ''); snd('df-bonk', 'thud', 0.4); } for (const c of [...C, { ch: dale, stun: 0 }]) if (c.stun <= 0) c.ch.st.move = under ? 'duck' : 'stand'; }
      for (const c of C) {
        if (c.stun > 0) { c.stun -= dt; if (c.stun <= 0) c.ch.st.move = under ? 'duck' : 'stand'; }
        c.cool -= dt; if (c.ch.st.move === 'swing') { c.ch.st.swingT = Math.min(1, 0.35 + (0.9 - c.cool) * 1.4); if (c.cool < 0.4) c.ch.st.move = 'stand'; }
        const down = c.seat.bot ? botDown(c, dt, barOn) : ctx.ctl(c.seat).down(0);
        if (barOn) { c.push = down && c.stun <= 0; if (c.stun <= 0) c.ch.st.move = c.push ? 'tug' : 'stand'; continue; }
        if (c.wasDown) { if (!down) c.wasDown = false; continue; } // a button held from the screen before does not count
        if (phase !== 'chase' || c.stun > 0) continue;
        if (!c.lit) { if (down && c.cool <= 0) light(c); }
        else { fuse(c, dt); if (c.held >= FUSE) selfBoom(c); else if (!down) throwIt(c); }
      }
      if (barOn) { const b = run.bar, k = C.filter(c => c.push).length; b.t += dt; b.most = Math.max(b.most || 0, k); b.p += dt * (0.06 + 0.6 * k / n); boat.rotation.z = Math.sin(T * 10) * 0.025 * (k / n); if (b.p >= 1) endBar(); }
    }

    G.update = dt => {
      T += dt; pt -= dt; if ((popT -= dt) <= 0) el.pop.classList.remove('on'); if ((megT -= dt) <= 0) { el.meg.classList.remove('on'); if (warden.st.move === 'drink') warden.st.move = 'stand'; }
      if (phase === 'intro') { for (const c of C) if (c.wasDown && !c.seat.bot && !ctx.ctl(c.seat).down(0)) c.wasDown = false; // let go during the intro: a press from now on counts
        if (pt <= 0) { phase = 'cast'; pt = ctx.test ? 6 : WIN; ctx.sfx('ding', 0.5); } }
      else if (phase === 'cast') {
        text(el.cast, `CAST ${cast} / ${CASTS} · ${Math.max(0, Math.ceil(pt))}`);
        for (const c of C) {
          if (c.done) continue;
          const k = ctx.ctl(c.seat), down = c.seat.bot ? (c.lit ? c.held < c.botHold : (ctx.test ? 6 : WIN) - pt > c.botAt) : k.down(0);
          if (c.wasDown && !down) c.wasDown = false; // a button held from the screen before does not count
          if (c.wasDown) continue;
          if (down && !c.lit) { light(c); if (c.seat.bot) c.botHold = botPick(); }
          if (c.lit) { fuse(c, dt); if (c.held >= FUSE) selfBoom(c); else if (!down) throwIt(c); }
        }
        if (pt <= 0 || C.every(c => c.done)) { for (const c of C) if (c.lit) throwIt(c); else if (!c.done) { c.done = true; ctx.screen(c.seat, { kind: 'wait', title: 'Too slow', body: 'You did not throw. No fish for you.' }); } phase = 'boom'; pt = ctx.test ? 3.5 : 5; text(el.cast, `CAST ${cast} / ${CASTS}`); }
      } else if (phase === 'boom') { if (pt <= 0 && C.every(c => !c.fly)) { if (cast < CASTS) startCast(); else if (CHASE > 0) startSiren(); else { phase = 'end'; finish(); } } }
      else if (phase === 'siren') { if (pt <= 0) { phase = 'cut'; pt = 0.5; cutDone = false; el.fade.classList.add('on'); } }
      else if (phase === 'cut') {
        if (!cutDone && pt <= 0.25) { cutDone = true; setupChase(); }
        if (pt <= 0) { phase = 'chasein'; pt = ctx.test ? 1 : 2.6; el.fade.classList.remove('on'); ctx.banner('THE CHASE', 'throw it at the warden · make the county line', ctx.test ? 0.9 : 2.2); for (const c of C) { throwPad(c); ctx.status(c.seat, { msg: 'HIT THE WARDEN' }); } }
      } else if (phase === 'chasein') { for (const c of C) if (c.wasDown && !c.seat.bot && !ctx.ctl(c.seat).down(0)) c.wasDown = false; if (pt <= 0) { phase = 'chase'; ctx.sfx('ding', 0.5); } }
      else if (phase === 'escape') { if (pt <= 0) { phase = 'end'; finish(); } }

      // ----- the chase: the pontoon runs, the law follows, the lake slides by -----
      if (inBoat && phase !== 'end') {
        const barOn = run.bar && !run.bar.done;
        if (!barOn) vb = Math.min(VB, vb + dt * 5); bx += vb * dt;
        if (!run.bar && phase === 'chase' && bx + PL >= run.barX - 1.7) startBar();
        if ((phase === 'chase' || phase === 'chasein') && bx + PL >= run.lineX + 1) startEscape();
        moveLaw(dt); chaseCrew(dt);
        cx = Math.min(bx - 6.5, run.lineX + 1);
        boat.position.set(bx, Math.sin(T * 3) * 0.05 + (run.bar && run.bar.done ? hump(bx - run.barX) : 0), -0.35); if (!barOn) boat.rotation.z = Math.sin(T * 2.2) * 0.015 - (vb < VB ? 0.03 : 0);
        dale.st.move = run.ducked ? 'duck' : phase === 'escape' ? 'cheer' : barOn ? 'panic' : 'stand';
        if (W.on) {
          wb.position.set(W.x, Math.sin(T * 3.4 + 1) * 0.06 + hump(W.x - run.barX), 0.05); wb.rotation.z = Math.sin(T * 2.6) * 0.02 - 0.03; wb.rotation.y = W.stun > 0 ? (1 - W.stun / 1.2) * PI * 2 : 0;
          const fl = Math.floor(T * 6) % 2; lightR.material.color.setHex(fl ? 0xff2a2a : 0x550a0a); lightB.material.color.setHex(fl ? 0x0a1a55 : 0x2a6aff);
          if (W.stun > 0 && warden.st.move !== 'panic') warden.st.move = 'panic'; else if (W.stun <= 0 && W.stuck <= 0 && warden.st.move === 'panic' && phase !== 'escape') warden.st.move = 'stand';
          if (phase === 'escape' || W.stuck > 0) warden.st.move = 'panic';
          const g = gapOf(W); el.siren.classList.toggle('on', phase === 'chase' && g < 12); el.siren.classList.toggle('hot', phase === 'chase' && g < 6);
          if ((sirenT -= dt) <= 0 && phase !== 'escape') { sirenT = 0.42; sirenHi = !sirenHi; const v = Math.max(0.006, 0.035 * (1 - g / 28)); ctx.tone({ type: 'triangle', f0: sirenHi ? 760 : 980, f1: sirenHi ? 980 : 760, dur: 0.4, vol: v }); }
        }
        if (D.on) { js.position.set(D.x, Math.sin(T * 5) * 0.08, D.z); js.rotation.z = Math.sin(T * 4) * 0.06; }
        if (W.hatT < 1.8) { // his hat flies off, then he finds his spare
          W.hatT += dt; const v = wHat.userData.v; v[1] -= 12 * dt; wHat.position.x += (v[0] - 2) * dt + vb * dt; wHat.position.y = Math.max(0.05, wHat.position.y + v[1] * dt); wHat.rotation.x += dt * 9; wHat.rotation.z += dt * 5;
          if (W.hatT >= 1.8) { warden.body.add(wHat); wHat.position.set(0, wHat.userData.y, 0); wHat.rotation.set(0, 0, 0); wHat.scale.setScalar(1); } // (leaving the body gave it the body's own size on top of its own)
        }
        // fish: left behind ones are dealt again up ahead
        fish.forEach((f, i) => { const gone = f.dead ? !f.mesh.visible : f.x < cx - 22; if (gone) { const p = pool.find(p => p.def === f.def); fish[i] = chaseFish(p, f.mesh, 20 + rnd() * 14); } });
        slideBy();
        text(el.cast, phase === 'escape' ? 'ACROSS THE COUNTY LINE' : `THE CHASE · ${Math.max(0, Math.round(run.lineX - bx - PL))} FT TO THE COUNTY LINE`);
        left(el.me, bx / run.lineX); left(el.wd, W.x / run.lineX);
        if (megT > 0 && W.on) { const [l, t, on] = screenAt(W.x - 0.5, 3.4, 0.3); el.meg.style.left = l; el.meg.style.top = t; el.meg.style.visibility = on ? 'visible' : 'hidden'; }
      }
      // sticks in the air, then sinking (or fizzing in the warden's boat), then BOOM
      for (const c of C) {
        const f = c.fly; if (!f) continue;
        f.t += dt;
        if (f.state === 'air') { const k = Math.min(1, f.t / FLY); f.x = (f.rel ? bx : 0) + f.x0 + (f.x1 - f.x0) * k; f.y = f.y0 + Math.sin(k * PI) * 3.4 - k * f.y0; c.thrown.rotation.z = -T * 12; if (k >= 1) land(c); }
        else if (f.state === 'in') { if (!f.tgt.on) { f.state = 'sink'; f.t = 0; } else { f.x = f.tgt.x + f.off; f.y = 0.75 + Math.abs(Math.sin(T * 14)) * 0.25; c.thrown.rotation.z += dt * 8; } if (f.t >= f.left) blast(c); }
        else { f.y = Math.max(bedY(f.x) + 0.3, -f.t * SINK); c.thrown.rotation.z += dt * 2; if (f.t >= f.left) blast(c); }
        if (c.fly) { c.thrown.position.set(f.x, f.y, f.z); c.thrown.spark.scale.setScalar(0.6 + Math.random()); }
      }
      // fish swim; dead ones float up and fly to whoever got them
      for (const f of fish) {
        if (!f.dead) { f.fear = Math.max(0, f.fear - dt * 0.8); f.x += f.dir * f.sp * (1 + f.fear * 5) * dt; if (!inBoat) { const lo = SHORE + f.def.from + 0.5, hi = Math.min(SHORE + f.def.to, 26); if (f.x < lo || f.x > hi) { f.dir *= -1; f.x = Math.max(lo, Math.min(hi, f.x)); } } f.mesh.position.set(f.x, f.y + Math.sin(T * 2 + f.x) * 0.08, f.z); f.yaw += ((f.dir > 0 ? 0 : PI) - f.yaw) * Math.min(1, dt * 7); f.mesh.rotation.y = f.yaw + Math.sin(T * (5 + f.fear * 14) + f.lb * 9) * 0.16; f.mesh.rotation.z = Math.sin(T * 1.6 + f.lb) * 0.05; }
        else { f.up += dt; if (f.y < -0.05) { f.y = Math.min(-0.05, f.y + dt * 3); f.mesh.rotation.x = Math.min(PI, f.mesh.rotation.x + dt * 6); } else if (f.up > 1.6 && f.mesh.visible) { const c = f.by, tx = px(c), tz = pz(c), k = Math.min(1, (f.up - 1.6) * 1.4); f.mesh.position.set(f.x + (tx - f.x) * k, f.y + Math.sin(k * PI) * 3 + k * (inBoat ? DECK + 0.6 : 0), f.z + (tz - f.z) * k); if (k >= 1) f.mesh.visible = false; continue; } f.mesh.position.set(f.x, f.y, f.z); }
      }
      for (const fl of flyers) if (fl.t < 1) { fl.t += dt / 0.9; const k = Math.min(1, fl.t), a = fl.a(), b = fl.b(); fl.o.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * PI) * 3, a[2] + (b[2] - a[2]) * k); fl.o.rotation.z = k * PI * 3; if (fl.t >= 1) fl.o.visible = false; }
      for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) showGain(later.splice(i, 1)[0]);
      if (inBoat && (wakeT -= dt) <= 0) { wakeT = 0.07; for (const [x, z, on] of [[bx - PL - 0.4, -0.3, vb > 2], [bx + PL + 0.3, 0.9, vb > 2], [W.x - WL - 0.3, 0.1, W.on && W.stuck <= 0], [D.x - JL, D.z, D.on && D.fly < 0]]) if (on) puff(x + R(0.2), 0.1, z + R(0.8), R(0.6), 1.4 + Math.random() * 1.6, 0.5, 0.16, 0.5, 0xffffff, 0.8, 7); }
      fly3(dt);
      syncFish();
      let anyLit = false;
      for (let i = 0; i < C.length; i++) { const c = C[i]; let on = false;
        if (c.lit && (phase === 'cast' || phase === 'chase')) { anyLit = on = true; const k = c.held / FUSE, x = inBoat ? bx + landRel(c, c.held) : reach(c.held), y = 0.95 + (i % 3) * 0.62, z = inBoat ? boat.position.z + c.lz * 0.5 : c.z * 0.6, hot = k > 0.72 && Math.floor(T * 9) % 2 === 0;
          let law = null; if (inBoat) for (const U of [D, W]) if (U.on && !(U.fly >= 0) && !(U.stun > 0) && Math.abs(x + U.r * -FLY - U.x) < U.hl + 0.35) law = U;
          if (law !== c.on) { c.on = law; if (law) { ctx.vibrate(c.seat, 40); ctx.tone({ type: 'square', f0: 1700, f1: 1700, dur: 0.04, vol: 0.03 }); } } // over his boat: the arrow goes white, the phone ticks
          const s = (0.8 + k * 0.35) * (law ? 1.45 + Math.sin(T * 22) * 0.12 : 1);
          aimO.position.set(x, y, z); aimO.rotation.set(0, T * 3 + i, 0); aimO.scale.setScalar(s); aimO.updateMatrix(); aim.setMatrixAt(i, aimO.matrix); aim.setColorAt(i, law ? cW : cA[i]);
          aimO.rotation.set(0, 0, 0); aimO.position.y = y + 0.56 * s; aimO.scale.set(1.3, 0.24, 1); aimO.updateMatrix(); bars[0].setMatrixAt(i, aimO.matrix); aimO.position.x = x - 0.6 * k; aimO.scale.set(Math.max(0.01, 1.2 * (1 - k)), 0.15, 1); aimO.updateMatrix(); bars[1].setMatrixAt(i, aimO.matrix); bars[1].setColorAt(i, hot ? cW : cF.setHSL(0.32 * (1 - k), 1, 0.52));
          if (!inBoat) { aimO.position.set(x, blowY(c.held), z); aimO.scale.set(RING, RING / 1.2, 1); aimO.updateMatrix(); rings.setMatrixAt(i, aimO.matrix); } else rings.setMatrixAt(i, ZERO); }
        if (!on) { aim.setMatrixAt(i, ZERO); bars[0].setMatrixAt(i, ZERO); bars[1].setMatrixAt(i, ZERO); rings.setMatrixAt(i, ZERO); } }
      for (const m of [aim, bars[0], bars[1], rings]) { m.visible = anyLit && !(m === rings && inBoat); if (m.visible) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
      if (anyLit && (crackle -= dt) <= 0) { crackle = 0.09 + Math.random() * 0.08; ctx.noise({ dur: 0.03, vol: 0.05, f: 3200 + Math.random() * 1800 }); }
      for (const c of C) c.ch.update(T, dt);
      dale.update(T, dt); if (!inBoat) { if ((daleT -= dt) <= 0 && dale.st.move !== 'stand') dale.st.move = 'stand'; } else { warden.update(T, dt); if (D.on) deputy.update(T, dt); }
      // the water and the sun ride along with the camera; the ripples stay put on the lake
      scene.userData.sky.position.x = view.x; deep.position.x = front.position.x = inBoat ? cx : view.x; bed.position.x = inBoat ? cx : 0; lakeU.uT.value = T; lakeU.uX.value = inBoat ? cx : 0;
      if (inBoat) { shine.position.x = cx; ride.position.x = cx; rip.offset.x = cx / (80 / 12); sun.position.set(cx - 10.4, 16, 10); sun.target.position.set(cx - 2.4, 0, 0); }
      else rip.offset.x = T * 0.01;
      if (inBoat) { // the chase: from the pontoon's nose back to whoever is closest behind, and wide enough for every arrow and stick
        let x0 = bx - PL - 7.5; if (W.on) x0 = Math.min(x0, W.x - WL - 0.8); if (D.on) x0 = Math.min(x0, D.x - JL - 1); for (const c of C) { if (c.lit) x0 = Math.min(x0, bx + landRel(c, c.held) - 1.2); else if (c.fly) x0 = Math.min(x0, c.fly.x - 1.5); } x0 = Math.max(x0, bx - 26);
        const x1 = bx + PL + (run.bar && !run.bar.done ? 5.5 : 2.6), first = pv < 0, k = first ? 1 : 1 - Math.exp(-dt * 2.2), w = Math.max(20, x1 - x0); if (first) pv = 0; view.x += vb * dt; view.w += (w - view.w) * k; view.x += (Math.min((x0 + x1) / 2, run.lineX + 1) - view.x) * k; }
      drift(); shake = Math.max(0, shake - dt * 1.4); fitCam(); camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake;
    };
    function finish() {
      el.siren.classList.remove('on', 'hot');
      const tots = C.map(total), best = Math.max(...tots), worst = Math.min(...tots), top = C.filter((c, i) => tots[i] === best && best > 0), low = n > 1 ? C.filter((c, i) => tots[i] === worst && !top.includes(c)) : [];
      G.results = C.map((c, i) => ({ id: c.seat.uid, take: c.selfs + Math.min(2, c.lost) + (low.includes(c) ? (low.length > 1 ? 1 : 2) : 0), give: (top.includes(c) ? 2 : 0) + Math.min(2, c.hits), win: top.includes(c),
        note: [`${tots[i].toFixed(1)} lb`, c.hits && `${c.hits} hit${c.hits > 1 ? 's' : ''}`, c.lost && `${c.lost} seized`, c.selfs && `blew up ${c.selfs}×`].filter(Boolean).join(' · ') }));
      const king = C.map(c => c.catch).flat().reduce((m, f) => !m || f.lb > m.lb ? f : m, null);
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} brought home ${best.toFixed(1)} lb` + (king && king.def.rare && !king.def.boot ? ' (and a lake monster)' : '') + (run.escaped ? (W.busts + D.busts ? `, minus ${W.busts + D.busts} for the warden` : ', and the warden got nothing') : '') : 'Nobody caught a thing';
      G.done = true;
    }
    G.dispose = () => { dead = true; for (const c of C) c.ch.dispose(); for (const ch of [dale, warden, deputy]) ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); fitCam(); };
    fitCam(); slideBy(); startCast();
    return G;
  },
};
