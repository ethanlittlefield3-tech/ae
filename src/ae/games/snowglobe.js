// ---------- SNOW GLOBE: a whole tiny town in a snow globe on a coffee table, and one friend has their mittens on it ----------
// One friend is THE KID: the stick TILTS the globe (everything inside slides downhill), SHAKE throws everyone off their feet
// into the water (and tilting while they float is how you get them), SPIN turns the town like a music box and flings
// whoever is far from the middle. Everyone else is a tiny person in the town. The edge of the town drops into the gutter
// round the glass: fall in and you are out for the round (and you drink). HOLD ON grabs the tree, the lamp, the snowman or
// the sign, but your grip runs out. The pond is ice. Presents and a big snowball slide about and bowl people over.
// Fallen friends sit in the gutter and blow BUBBLES up under whoever is near the edge.
// Every friend gets a turn as the kid (up to 3 rounds). No physics engine: everyone is a circle on a tilted disc.
import * as THREE from 'three';
import { P, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI;
const R = 6, GUT = 6.75, DOME = 7.2, DOME_C = 2.6, BASE_H = 1.7;   // the town's disc, the gutter's outer edge, the glass, the base
const RAD = 0.3, RUN = 3.3, MAXT = 0.42, TILT_V = 1.5, SLOPE = 11.5, AIR_G = 5.6, CH_S = 0.72;
const GRIP_T = 3.2, SHAKE_CD = 4.2, SPIN_CD = 7, BUB_CD = 2.6;
// what stands in the town (x, z in the town's own frame): solid circles, and the ones you can HOLD ON to
const SOLID = [
  { n: 'THE TREE', x: 0, z: -0.4, r: 0.55, hold: true }, { n: 'THE TAVERN', x: -2.8, z: -2.1, r: 1.3 }, { n: 'THE LAMP', x: 3.1, z: -2.2, r: 0.16, hold: true },
  { n: 'THE SNOWMAN', x: 2.6, z: 2.5, r: 0.55, hold: true }, { n: 'THE SIGN', x: -4.3, z: 0.5, r: 0.14, hold: true },
  { n: 'A PINE', x: 4.3, z: -0.1, r: 0.36 }, { n: 'A PINE', x: -0.5, z: -4.1, r: 0.36 },
];
const POND = { x: -1.5, z: 2.5, r: 1.55 };
const TRACK = 5.35, TRAIN_W = 0.42, CAR_GAP = 0.22, CAR_R = 0.42;   // the toy train's loop near the edge, its speed (rad/s), its cars
const PICK = { COCOA: { t: 6, say: 'COCOA: A GRIP THAT NEVER RUNS OUT' }, BOOTS: { t: 7, say: 'SPIKED BOOTS: NO SLIDING, NO FLYING' } };
const SAY = {
  fall: n => [`${n} FELL IN THE GUTTER`, `${n} IS GLITTER NOW`, `BYE ${n}`, `${n} WENT OVER THE EDGE`, `${n} IS SLEEPING WITH THE GLITTER`],
  shake: ['SHAKE SHAKE SHAKE', 'BLIZZARD!', 'EVERYBODY UP', 'THE KID IS SHAKING IT', 'SNOW DAY'],
  spin: ['MUSIC BOX MODE', 'ROUND AND ROUND', 'IT SPINS?!', 'WHEEEE'],
  bowl: (a, n) => [`A ${a} BOWLED ${n} OVER`, `${n} GOT HIT BY A ${a}`, `STRIKE! (${n})`],
  bub: (a, n) => [`${a} BUBBLED ${n}`, `GLITTER ${a} STRIKES`, `${n} GOT BUBBLED`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'snowglobe', title: 'SNOW GLOBE', color: '#8FE3FF', phoneBg: '#071722', music: 'moonheist', musicVol: 0.4,
  tagline: 'A tiny town in a snow globe. One of you has the mittens on.',
  tags: ['One vs the rest', 'Last one standing', 'Everyone gets the mittens'],
  story: 'Grandma\'s snow globe from the gift shop: one tiny town, one tavern, one very unlucky snowman. You are all two inches tall and living in it. Somebody\'s cousin just found it on the coffee table, and the cousin has their mittens on.',
  how: ['One friend is THE KID: the stick tilts the globe, SHAKE throws everyone into the water, SPIN turns the town.', 'Everyone else lives in the town. Run uphill. The edge of the town drops into the gutter: fall in and you are out.', 'HOLD ON grabs the tree, the lamp, the snowman or the sign. Your grip runs out. The pond is ice.', 'Fell in? Blow BUBBLES up under whoever is near the edge.'],
  phone: 'The kid: stick tilts, SHAKE, SPIN.\nIn the town: stick runs, HOLD ON grabs the nearest thing, HOP hops.\nIn the gutter: stick swims round, BUBBLE.',
  drinks: 'Fall in the gutter: drink 1. If half the town is still standing when the clock runs out, the kid drinks 1. The winner hands out 2.',
  wins: 'Most points: 2 for every round you are still standing, 1 for everyone you tip into the gutter as the kid, 1 for every friend your bubbles send over.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('sgr', 3))), LIMIT = Math.max(10, ctx.opt('sgt', 50)), INTRO = TEST ? 1 : 3.2;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1a1016);
    const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 120);
    scene.add(new THREE.HemisphereLight(0xfff2e0, 0x3a2a30, 1.5));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.5); key.position.set(-8, 18, 12); scene.add(key);
    const own = [], keep = o => { own.push(o); return o; };
    ctx.canvas.style.filter = 'saturate(1.08) contrast(1.04)';
    if (!TEST) for (const [nm, f] of [['sg-shake', 'kenney-impact/impactGlass_light_002.ogg'], ['sg-splash', 'kenney-impact/impactSoft_medium_001.ogg'], ['sg-bell', 'kenney-jingles/jingles_PIZZI09.ogg'], ['sg-thud', 'kenney-impact/impactSoft_heavy_002.ogg']]) ctx.sound(nm, f);
    const S = (nm, alt, v = 0.8) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);

    // ----- the living room: a coffee table, a warm wall with a window and fairy lights (one painted backdrop) -----
    {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#3a1f2a'); g.addColorStop(1, '#22131a'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? '#3f2430' : '#371d28'; x.fillRect(i * 32, 0, 32, 512); }
      // the window: night, snow, a moon
      x.fillStyle = '#0d1a2e'; x.fillRect(640, 90, 250, 260); x.fillStyle = '#e8eef8'; x.beginPath(); x.arc(840, 140, 22, 0, PI * 2); x.fill();
      for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.6})`; x.fillRect(640 + Math.random() * 250, 90 + Math.random() * 260, 2, 2); }
      x.strokeStyle = '#5a3a2a'; x.lineWidth = 12; x.strokeRect(640, 90, 250, 260); x.beginPath(); x.moveTo(765, 90); x.lineTo(765, 350); x.moveTo(640, 220); x.lineTo(890, 220); x.stroke();
      // a picture frame and a clock
      x.fillStyle = '#6a4a2a'; x.fillRect(150, 120, 170, 130); x.fillStyle = '#c8b48a'; x.fillRect(162, 132, 146, 106); x.fillStyle = '#7a8a6a'; x.beginPath(); x.moveTo(162, 238); x.lineTo(230, 160); x.lineTo(308, 238); x.fill();
      // fairy lights along the top, soft and out of focus
      const cols = ['#ff5a4a', '#ffd23a', '#57d26b', '#3aa8ff', '#ff6fb5'];
      for (let i = 0; i < 26; i++) { const px = 20 + i * 40, py = 40 + Math.sin(i * 0.9) * 14, gr = x.createRadialGradient(px, py, 0, px, py, 26); gr.addColorStop(0, cols[i % 5]); gr.addColorStop(1, '#0000'); x.fillStyle = gr; x.globalAlpha = 0.85; x.fillRect(px - 26, py - 26, 52, 52); x.globalAlpha = 1; }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(120, 60)), keep(new THREE.MeshBasicMaterial({ map: tx, color: 0xbbbbbb }))); wall.position.set(0, 20, -40); scene.add(wall);
      const t = document.createElement('canvas'); t.width = 512; t.height = 256; const y = t.getContext('2d');
      y.fillStyle = '#6a3e24'; y.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { y.strokeStyle = i % 3 ? '#5e361f' : '#77482b'; y.lineWidth = 1 + Math.random() * 3; y.beginPath(); const yy = Math.random() * 256; y.moveTo(0, yy); y.bezierCurveTo(170, yy + 10 - Math.random() * 20, 340, yy + 10 - Math.random() * 20, 512, yy); y.stroke(); }
      const tt = keep(new THREE.CanvasTexture(t)); tt.colorSpace = THREE.SRGBColorSpace;
      const table = new THREE.Mesh(keep(new THREE.BoxGeometry(70, 1.2, 40)), keep(new THREE.MeshLambertMaterial({ map: tt }))); table.position.set(0, -0.6, -4); scene.add(table);
      // a mug of cocoa and a plate of cookies on the table (for scale: you are tiny)
      const deco = new THREE.Group();
      deco.add(P(new THREE.CylinderGeometry(1.7, 1.5, 3.4, 20), 0xd8433a, [-13.5, 1.7, -3]), P(new THREE.CylinderGeometry(1.55, 1.55, 0.1, 20), 0x5a2e1a, [-13.5, 3.3, -3]), P(new THREE.TorusGeometry(0.9, 0.26, 8, 16), 0xd8433a, [-15.2, 1.8, -3], { r: [0, 0, PI / 2] }));
      deco.add(P(new THREE.CylinderGeometry(3.2, 3, 0.25, 26), 0xf2ede2, [13.5, 0.13, -1.5]));
      for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; deco.add(P(new THREE.CylinderGeometry(0.95, 0.95, 0.28, 14), 0xc8904a, [13.5 + Math.cos(a) * 1.6, 0.45 + (i % 2) * 0.1, -1.5 + Math.sin(a) * 1.6])); }
      bake(deco, [], { shadows: false }); scene.add(deco);
    }

    // ----- the globe: a base, the town's disc, the gutter, the glass. globe tilts about its foot; town spins inside it -----
    const globe = new THREE.Group(); scene.add(globe);
    const town = new THREE.Group(); town.position.y = BASE_H; globe.add(town);
    {
      const base = new THREE.Group();
      // the body stops under the gutter, so the gutter's water shows; a gold band wraps the top edge
      base.add(P(new THREE.CylinderGeometry(GUT + 0.35, GUT + 0.9, BASE_H - 0.8, 40), 0x7a1e22, [0, (BASE_H - 0.8) / 2, 0]), P(new THREE.CylinderGeometry(GUT + 0.38, GUT + 0.38, 0.5, 40, 1, true), 0xd8a84a, [0, BASE_H - 0.55, 0]), P(new THREE.CylinderGeometry(GUT + 0.95, GUT + 0.95, 0.18, 40), 0xd8a84a, [0, 0.09, 0]));
      base.add(P(new THREE.RingGeometry(GUT, GUT + 0.38, 48, 1), 0xb8882a, [0, BASE_H - 0.3, 0], { r: [-PI / 2, 0, 0] }));
      bake(base, [], { shadows: false }); globe.add(base);
      // the plaque on the front
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#d8a84a'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#8a6a2a'; x.lineWidth = 8; x.strokeRect(6, 6, 500, 116);
      x.fillStyle = '#4a2a10'; x.font = '800 40px Oxanium, system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('GREETINGS FROM', 256, 54); x.font = '900 46px Oxanium, system-ui, sans-serif'; x.fillText('TINY TOWN', 256, 104);
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const plq = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.4, 1.1)), keep(new THREE.MeshLambertMaterial({ map: tx }))); plq.position.set(0, 0.72, GUT + 0.66); plq.rotation.x = -0.22; globe.add(plq);
    }
    {
      // the town's ground: snow with paths, painted once
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
      x.fillStyle = '#f2f6fb'; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 1600; i++) { x.fillStyle = Math.random() < 0.5 ? '#e4ecf5' : '#ffffff'; x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 5, 2 + Math.random() * 5); }
      const u = v => (v / R) * 256 + 256;
      x.strokeStyle = '#d7dfe9'; x.lineWidth = 34; x.lineCap = 'round'; x.beginPath(); x.moveTo(u(-2.8), u(-0.9)); x.quadraticCurveTo(u(0), u(1.4), u(3.1), u(-1.8)); x.stroke();
      x.beginPath(); x.moveTo(u(0), u(0.4)); x.lineTo(u(0.4), u(5.6)); x.stroke();
      // the edge: a little worn ring so you can see where the town stops
      x.strokeStyle = '#c8d4e2'; x.lineWidth = 10; x.beginPath(); x.arc(256, 256, 250, 0, PI * 2); x.stroke();
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, R, 0.7, 48)), [keep(new THREE.MeshLambertMaterial({ color: 0xdfe7f0 })), keep(new THREE.MeshLambertMaterial({ map: tx })), keep(new THREE.MeshLambertMaterial({ color: 0xdfe7f0 }))]);
      disc.position.y = -0.35; town.add(disc);
      const pond = new THREE.Mesh(keep(new THREE.CircleGeometry(POND.r, 28)), keep(new THREE.MeshPhongMaterial({ color: 0x9fd6f2, shininess: 90, specular: 0xffffff }))); pond.rotation.x = -PI / 2; pond.position.set(POND.x, 0.015, POND.z); town.add(pond);
      // the gutter: dark water round the town, full of glitter
      const gut = new THREE.Mesh(keep(new THREE.RingGeometry(R - 0.05, GUT, 48, 1)), keep(new THREE.MeshPhongMaterial({ color: 0x1f4f7a, shininess: 60, specular: 0x88ccff }))); gut.rotation.x = -PI / 2; gut.position.y = -0.62; town.add(gut);
      const gw = new THREE.Mesh(keep(new THREE.CylinderGeometry(GUT, GUT, 0.34, 48, 1, true)), keep(new THREE.MeshLambertMaterial({ color: 0x2a5a86, side: THREE.BackSide }))); gw.position.y = -0.47; town.add(gw);
    }
    // the town itself: one baked mesh
    {
      const g = new THREE.Group(), add = (...m) => g.add(...m);
      // THE TREE: stacked cones, ornaments, a star
      add(P(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8), 0x5a3a22, [0, 0.25, -0.4]));
      for (const [y, r, h] of [[0.75, 0.95, 1.1], [1.35, 0.75, 1], [1.9, 0.52, 0.9]]) add(P(new THREE.ConeGeometry(r, h, 10), 0x1f6a3a, [0, y, -0.4]));
      for (let i = 0; i < 12; i++) { const a = i * 2.4, y = 0.55 + (i % 4) * 0.35, r = 0.8 - (i % 4) * 0.16; add(P(new THREE.SphereGeometry(0.09, 8, 6), [0xff4a3a, 0xffd23a, 0x3aa8ff, 0xff6fb5][i % 4], [Math.cos(a) * r, y, -0.4 + Math.sin(a) * r])); }
      add(P(new THREE.OctahedronGeometry(0.2), 0xffe14a, [0, 2.45, -0.4]));
      // THE TAVERN: a log cabin with snow on the roof, a sign and a lit window
      add(P(new THREE.BoxGeometry(2.1, 1.3, 1.7), 0x8a5a34, [-2.8, 0.65, -2.1]), P(new THREE.CylinderGeometry(0.01, 1.62, 0.9, 4), 0x6a2a22, [-2.8, 1.75, -2.1], { r: [0, PI / 4, 0], s: [1.04, 1, 0.82] }), P(new THREE.CylinderGeometry(0.01, 1.66, 0.4, 4), 0xffffff, [-2.8, 2.03, -2.1], { r: [0, PI / 4, 0], s: [1.04, 1, 0.82] }));
      add(P(new THREE.BoxGeometry(0.5, 0.8, 0.05), 0x3a2214, [-2.4, 0.4, -1.23]), P(new THREE.BoxGeometry(0.5, 0.38, 0.05), 0xffd98a, [-3.3, 0.8, -1.23]), P(new THREE.BoxGeometry(1.1, 0.3, 0.06), 0xd8a84a, [-2.8, 1.45, -1.22]), P(new THREE.BoxGeometry(0.3, 0.6, 0.3), 0x6a6a6a, [-2.2, 2.1, -2.3]));
      // THE LAMP
      add(P(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6), 0x2a2a2e, [3.1, 0.95, -2.2]), P(new THREE.BoxGeometry(0.3, 0.34, 0.3), 0x2a2a2e, [3.1, 2.0, -2.2]), P(new THREE.BoxGeometry(0.22, 0.24, 0.32), 0xfff2b0, [3.1, 2.0, -2.2]));
      // THE SNOWMAN: three balls, a hat, a carrot, a scarf
      add(P(new THREE.SphereGeometry(0.55, 14, 10), 0xffffff, [2.6, 0.5, 2.5]), P(new THREE.SphereGeometry(0.4, 14, 10), 0xffffff, [2.6, 1.22, 2.5]), P(new THREE.SphereGeometry(0.28, 12, 9), 0xffffff, [2.6, 1.75, 2.5]));
      add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 10), 0x1a1a1a, [2.6, 2.17, 2.5]), P(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 12), 0x1a1a1a, [2.6, 2.0, 2.5]), P(new THREE.ConeGeometry(0.06, 0.32, 6), 0xff8a2a, [2.6, 1.75, 2.85], { r: [PI / 2, 0, 0] }), P(new THREE.TorusGeometry(0.3, 0.07, 6, 14), 0xd8433a, [2.6, 1.5, 2.5], { r: [PI / 2, 0, 0] }));
      // THE SIGN
      add(P(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), 0x6a4a2a, [-4.3, 0.75, 0.5]), P(new THREE.BoxGeometry(1.1, 0.3, 0.06), 0xd8433a, [-4.0, 1.3, 0.5], { r: [0, 0.3, 0] }), P(new THREE.BoxGeometry(0.9, 0.26, 0.06), 0x3a8a4a, [-4.55, 0.95, 0.5], { r: [0, -0.4, 0] }));
      // two small pines
      for (const s of SOLID.filter(s => s.n === 'A PINE')) { add(P(new THREE.CylinderGeometry(0.08, 0.1, 0.4, 6), 0x5a3a22, [s.x, 0.2, s.z]), P(new THREE.ConeGeometry(0.5, 0.9, 8), 0x2a7a46, [s.x, 0.75, s.z]), P(new THREE.ConeGeometry(0.36, 0.7, 8), 0x2f8a50, [s.x, 1.2, s.z]), P(new THREE.ConeGeometry(0.2, 0.25, 8), 0xffffff, [s.x, 1.5, s.z])); }
      // the toy train's track: two rails and the sleepers, all the way round near the edge
      for (const rr of [TRACK - 0.2, TRACK + 0.2]) add(P(new THREE.TorusGeometry(rr, 0.035, 4, 72), 0x8a8e96, [0, 0.05, 0], { r: [PI / 2, 0, 0] }));
      for (let i = 0; i < 56; i++) { const a = i / 56 * PI * 2; add(P(new THREE.BoxGeometry(0.62, 0.05, 0.12), 0x6a4a2a, [Math.cos(a) * TRACK, 0.02, Math.sin(a) * TRACK], { r: [0, -a, 0] })); }
      // snow drifts here and there
      for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, r = 2 + rnd() * 2.2; add(P(new THREE.SphereGeometry(0.4 + rnd() * 0.3, 10, 6, 0, PI * 2, 0, PI / 2), 0xffffff, [Math.cos(a) * r, -0.05, Math.sin(a) * r], { s: [1.4, 0.35, 1] })); }
      bake(g, [], { shadows: false }); town.add(g);
    }
    // the glass: a fresnel bubble (bright at the rim, clear in the middle) with a window glint
    const glassM = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { tint: { value: new THREE.Color(0xd8f2ff) }, frost: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 tint; uniform float frost; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); vec3 h = normalize(vV + normalize(vec3(-0.5,0.7,0.6))); float s = pow(max(dot(vN,h),0.0), 90.0); float s2 = pow(max(dot(vN, normalize(vV + normalize(vec3(0.7,0.3,0.6)))),0.0), 200.0); gl_FragColor = vec4(tint + vec3(s + s2), clamp(0.04 + frost * 0.18 + f * 0.55 + s * 0.8 + s2 * 0.6, 0.0, 0.92)); }',
    }));
    const glass = new THREE.Mesh(keep(new THREE.SphereGeometry(DOME, 48, 32, 0, PI * 2, 0, PI - Math.acos(DOME_C / DOME))), glassM); glass.position.y = DOME_C - 0.62; glass.renderOrder = 5; town.add(glass);
    const water = new THREE.Mesh(keep(new THREE.SphereGeometry(DOME - 0.05, 32, 20, 0, PI * 2, 0, PI - Math.acos(DOME_C / DOME))), keep(new THREE.MeshBasicMaterial({ color: 0x7ab8e8, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.BackSide }))); water.position.copy(glass.position); water.renderOrder = 4; town.add(water);

    // the kid's mittens: they hold the base and tip with it (in the kid's colour)
    const mitM = keep(new THREE.MeshLambertMaterial({ color: 0xff6a2b })), cuffM = keep(new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const mittens = [-1, 1].map(s => {
      const g = new THREE.Group();
      const palm = new THREE.Mesh(keep(new THREE.CapsuleGeometry(1.05, 1.5, 6, 12)), mitM); palm.scale.set(0.75, 1, 1.15); palm.rotation.z = s * 0.25; g.add(palm);
      const thumb = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.42, 0.7, 4, 8)), mitM); thumb.position.set(-s * 0.2, 1.1, 1.0); thumb.rotation.set(0.9, 0, s * 0.4); g.add(thumb);
      const cuff = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 1.05, 0.9, 16)), cuffM); cuff.position.set(s * 0.95, -0.6, 0); cuff.rotation.z = s * 1.2; g.add(cuff);
      g.position.set(s * (GUT + 1.4), 1.2, 0.6); globe.add(g); return g;
    });
    // fallen snow and snow in the water: one Points cloud that lives in the town's frame
    const Z0 = () => new THREE.Matrix4().makeScale(0, 0, 0);
    const FLAKES = TEST ? 260 : 700, fpos = new Float32Array(FLAKES * 3), fl = [];
    for (let i = 0; i < FLAKES; i++) { const a = rnd() * PI * 2, r = Math.sqrt(rnd()) * (R - 0.2); fl.push({ x: Math.cos(a) * r, y: 0.04 + rnd() * 0.02, z: Math.sin(a) * r, vx: 0, vy: 0, vz: 0, ph: rnd() * 9, rest: true }); }
    const fgeo = keep(new THREE.BufferGeometry()); fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3)); fgeo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const flakeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#ffffffcc'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = keep(new THREE.CanvasTexture(c)); return t; })();
    const flakes = new THREE.Points(fgeo, keep(new THREE.PointsMaterial({ size: 0.16, map: flakeTex, transparent: true, depthWrite: false, color: 0xffffff }))); flakes.frustumCulled = false; town.add(flakes);
    let snowStir = 0;

    // ----- loose things: three presents and a big snowball. They slide, they bowl people over, they fall in the gutter -----
    const things = [
      { k: 'PRESENT', r: 0.36, c: 0xd8433a, rib: 0xffd23a }, { k: 'PRESENT', r: 0.32, c: 0x3a8a4a, rib: 0xffffff }, { k: 'PRESENT', r: 0.3, c: 0x3aa8ff, rib: 0xff6fb5 }, { k: 'SNOWBALL', r: 0.5, c: 0xffffff },
    ].map(t => {
      const g = new THREE.Group();
      if (t.k === 'SNOWBALL') g.add(P(new THREE.SphereGeometry(t.r, 14, 10), t.c, [0, t.r, 0]));
      else { const s = t.r * 1.35; g.add(P(new THREE.BoxGeometry(s, s, s), t.c, [0, s / 2, 0]), P(new THREE.BoxGeometry(s + 0.02, s + 0.02, s * 0.2), t.rib, [0, s / 2, 0]), P(new THREE.BoxGeometry(s * 0.2, s + 0.02, s + 0.02), t.rib, [0, s / 2, 0]), P(new THREE.TorusGeometry(s * 0.18, s * 0.06, 6, 10), t.rib, [0, s + 0.05, 0])); }
      bake(g, [], { shadows: false }); town.add(g);
      return Object.assign(t, { g, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, gone: 0, spin: 0 });
    });
    // ----- the TINY TOWN EXPRESS: a toy train that never stops going round. Hop it or get bowled -----
    const cars = [0, 1, 2].map(k => {
      const g = new THREE.Group();
      if (k === 0) g.add(P(new THREE.BoxGeometry(0.5, 0.18, 0.95), 0x1a1a1a, [0, 0.14, 0]), P(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 12), 0xd8433a, [0, 0.38, 0.12], { r: [PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.46, 0.44, 0.34), 0xd8433a, [0, 0.44, -0.3]), P(new THREE.BoxGeometry(0.52, 0.06, 0.42), 0x1a1a1a, [0, 0.68, -0.3]), P(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 8), 0x1a1a1a, [0, 0.62, 0.3]), P(new THREE.SphereGeometry(0.07, 8, 6), 0xfff2a0, [0, 0.4, 0.44]));
      else g.add(P(new THREE.BoxGeometry(0.5, 0.18, 0.8), 0x1a1a1a, [0, 0.14, 0]), P(new THREE.BoxGeometry(0.48, 0.3, 0.74), k === 1 ? 0x3a8a4a : 0x3aa8ff, [0, 0.36, 0]), P(new THREE.BoxGeometry(0.26, 0.26, 0.26), k === 1 ? 0xffd23a : 0xff6fb5, [0, 0.62, 0.1]));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(P(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), 0xd8a84a, [sx * 0.27, 0.09, sz * 0.27], { r: [0, 0, PI / 2] }));
      bake(g, [], { shadows: false }); g.scale.setScalar(1.15); town.add(g); return { g, x: 0, z: 0, tx: 0, tz: 0 };
    });
    let trainA = 0, puffT = 0;
    // ----- pickups: they drop out of the sky when the kid shakes (COCOA: grip forever; SPIKED BOOTS: no sliding, no flying) -----
    const pickMesh = { COCOA: () => [P(new THREE.CylinderGeometry(0.2, 0.17, 0.4, 14), 0xf2ede2, [0, 0.2, 0]), P(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 14), 0x6a3a1a, [0, 0.39, 0]), P(new THREE.SphereGeometry(0.07, 8, 6), 0xffffff, [0.05, 0.42, 0]), P(new THREE.SphereGeometry(0.06, 8, 6), 0xffffff, [-0.05, 0.43, 0.04]), P(new THREE.TorusGeometry(0.1, 0.035, 6, 12), 0xf2ede2, [0.22, 0.22, 0])],
      BOOTS: () => [P(new THREE.BoxGeometry(0.16, 0.3, 0.18), 0x5a3a22, [-0.1, 0.17, 0]), P(new THREE.BoxGeometry(0.16, 0.1, 0.3), 0x5a3a22, [-0.1, 0.06, 0.06]), P(new THREE.BoxGeometry(0.16, 0.3, 0.18), 0x5a3a22, [0.1, 0.17, 0]), P(new THREE.BoxGeometry(0.16, 0.1, 0.3), 0x5a3a22, [0.1, 0.06, 0.06]), ...[-1, 1].flatMap(s => [0, 1, 2].map(k => P(new THREE.ConeGeometry(0.03, 0.07, 4), 0xd8dde6, [s * 0.1 + (k - 1) * 0.05, -0.02, 0.06 + (k % 2) * 0.1], { r: [PI, 0, 0] }))), P(new THREE.BoxGeometry(0.4, 0.05, 0.2), 0xffffff, [0, 0.33, 0])] };
    const picks = [0, 1].map(() => { const o = {}; for (const k in pickMesh) { const g = new THREE.Group(); g.add(...pickMesh[k]()); bake(g, [], { shadows: false }); g.scale.setScalar(1.3); g.visible = false; town.add(g); o[k] = g; } return { m: o, k: null, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, life: 0 }; });
    const glowM = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
    const auras = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.5, 0.66, 24)), glowM, n + 2); auras.frustumCulled = false; auras.instanceMatrix.setUsage(THREE.DynamicDrawUsage); town.add(auras);
    for (let k = 0; k < n + 2; k++) { auras.setMatrixAt(k, Z0()); auras.setColorAt(k, new THREE.Color(0xffffff)); }
    let pickT = 0;
    // ----- the cat: it sits on the table, watches, and swats the globe. A paw comes in from one side -----
    const paw = new THREE.Group(); paw.name = 'paw'; { const pm = keep(new THREE.MeshLambertMaterial({ color: 0xe8963a })), bm = keep(new THREE.MeshLambertMaterial({ color: 0xff9ab0 }));
      const arm = new THREE.Mesh(keep(new THREE.CapsuleGeometry(1.7, 14, 6, 14)), pm); arm.rotation.z = PI / 2; arm.position.x = 9.5; paw.add(arm);
      const foot = new THREE.Mesh(keep(new THREE.SphereGeometry(2.2, 18, 12)), pm); foot.scale.set(1, 0.8, 1.15); paw.add(foot);
      for (const [y, z, r] of [[-0.2, 0, 0.8], [1.1, 1.1, 0.45], [1.3, -0.05, 0.45], [1.05, -1.2, 0.45]]) { const b = new THREE.Mesh(keep(new THREE.SphereGeometry(r, 10, 8)), bm); b.position.set(-1.95, y - 0.3, z); b.scale.x = 0.35; paw.add(b); }
      const stM = keep(new THREE.MeshLambertMaterial({ color: 0xb8641e })); for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.74, 1.74, 0.7, 16, 1, true)), stM); st.rotation.z = PI / 2; st.position.x = 4 + k * 2.6; paw.add(st); }
      paw.visible = false; scene.add(paw); }
    const cat = { st: 'idle', t: 0, side: 1, hit: false, off: 0 };
    // blob shadows for everyone and everything (one instanced mesh)
    const blob = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 16)), keep(new THREE.MeshBasicMaterial({ color: 0x5a6a80, transparent: true, opacity: 0.3, depthWrite: false })), n + things.length);
    blob.frustumCulled = false; blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blob.renderOrder = 1; town.add(blob);
    // bubbles from the gutter: a few rising spheres
    const BUBS = 24, bubM = keep(new THREE.MeshPhongMaterial({ color: 0xcfefff, transparent: true, opacity: 0.55, shininess: 120, specular: 0xffffff, depthWrite: false }));
    const bubMesh = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.16, 10, 8)), bubM, BUBS); bubMesh.frustumCulled = false; bubMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); town.add(bubMesh);
    const bubs = Array.from({ length: BUBS }, () => ({ x: 0, y: -9, z: 0, v: 0, s: 1, t: 9 })); let bubI = 0;
    const tmpC = new THREE.Color(), Z = new THREE.Matrix4().makeScale(0, 0, 0), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    for (let k = 0; k < BUBS; k++) bubMesh.setMatrixAt(k, Z);

    // ----- the people -----
    const F = players.map(seat => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(CH_S); town.add(ch.root);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.8 }); tag.position.y = ch.height + 0.55; ch.root.add(tag);
      return { seat, ch, tag, role: 'in', x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, h: 0, grip: 1, hold: null, holdA: 0, stun: 0, out: false, fallT: 0, ga: 0, bubCD: 0, hit: null, hitT: 0,
        pts: 0, stood: 0, knocks: 0, assists: 0, falls: 0, take: 0, kidTake: 0, shown: '', botT: rnd() * 3, botH: 0 };
    });
    const order = shuffle(players.map((_, i) => i), rnd);
    let mom = false, T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, kid = null, shakeCD = 0, spinCD = 0, spinW = 0, spinA = 0, jolt = 0, firstOut = null, lastBeep = 99;
    const tilt = { x: 0, z: 0 }, grav = new THREE.Vector3(), kidBot = { t: 0, dx: 0, dz: 0, sh: 2 + rnd() * 2, sp: 6 + rnd() * 4 };
    const inside = () => F.filter(f => f !== kid);
    const standing = () => F.filter(f => f !== kid && !f.out);

    // ----- the HUD: a gift-shop look (gift tag, candy stripes, an ornament clock, frost in the corners) -----
    hud.innerHTML = `<div class="sg-frost"></div><div class="sg-tag"><i></i><small>THE KID</small><b></b></div><div class="sg-round"></div>
      <div class="sg-clock"><i></i><b>0:50</b></div><div class="sg-say"></div><div class="sg-roster"></div><div class="sg-board"></div><div class="sg-flash"></div><div class="sg-eyes"><i></i><i></i></div>`;
    const $ = s => hud.querySelector(s);
    const el = { eyes: $('.sg-eyes'), kid: $('.sg-tag b'), round: $('.sg-round'), clock: $('.sg-clock b'), clockO: $('.sg-clock'), say: $('.sg-say'), roster: $('.sg-roster'), board: $('.sg-board'), flash: $('.sg-flash') };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let sayT = 0; const say = (t, hot) => { el.say.textContent = t; el.say.className = 'sg-say pop' + (hot ? ' hot' : ''); void el.say.offsetWidth; sayT = 2.6; };
    const flash = () => { el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on'); };
    const paintRoster = () => { el.roster.innerHTML = inside().map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f.out ? 'out' : ''}">${f.out ? '❄ ' : ''}${esc(f.seat.name)}</span>`).join(''); };

    const G = {
      scene, camera, done: false, results: [], headline: '', F, things, tilt,
      get phase() { return phase; }, get round() { return round; }, get kid() { return kid ? F.indexOf(kid) : -1; }, get spin() { return spinW; }, get shakeCD() { return shakeCD; }, get tR() { return tR; },
      get train() { return trainA; }, get picks() { return picks.filter(p => p.k).map(p => ({ k: p.k, x: p.x, z: p.z, y: p.y })); }, get cat() { return cat.st; }, get mom() { return mom; },
      drop: (k, x, z) => drop(k, x, z), swat: side => swat(side ?? 1), trainAt(a) { trainA = a; },
      place(i, x, z) { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = f.vy = 0; f.y = 0; f.hold = null; f.stun = 0; },
      setTilt(x, z) { tilt.x = x; tilt.z = z; }, skip() { tR = LIMIT; }, shake: () => doShake(true), spinNow: () => doSpin(true), hold: i => grab(F[i]),
      get grav() { return [grav.x, grav.y, grav.z]; },
    };

    // ----- screens -----
    const kidScreen = () => { if (!kid) return; ctx.screen(kid.seat, { kind: 'stick', hint: 'Tilt the globe', buttons: [{ label: 'SHAKE', sub: shakeCD > 0 ? 'wait…' : 'ready' }, { label: 'SPIN', sub: spinCD > 0 ? 'wait…' : 'ready' }] }); kid.shown = (shakeCD > 0 ? 'w' : 'r') + (spinCD > 0 ? 'w' : 'r'); };
    const inScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Run uphill', buttons: [{ label: 'HOLD ON', sub: 'tree · lamp · snowman · sign' }, { label: 'HOP' }] }); ctx.status(f.seat, { msg: 'STAY IN THE TOWN' }); };
    const outScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Swim round the gutter', buttons: [{ label: 'BUBBLE', sub: 'lift whoever is on the edge' }] }); ctx.status(f.seat, { msg: 'IN THE GUTTER · BUBBLE THEM' }); };

    // ----- rounds -----
    function startRound() {
      round++; phase = 'intro'; pt = INTRO; tR = 0; shakeCD = TEST ? 0 : 2; spinCD = TEST ? 0 : 4; spinW = 0; jolt = 0; firstOut = null; lastBeep = 99; tilt.x = tilt.z = 0; hud.classList.remove('sg-hot', 'sg-mom'); mom = false; for (const p of picks) clearPick(p); pickT = 9 + rnd() * 4; cat.st = 'idle'; cat.t = 12 + rnd() * 5; paw.visible = false; el.eyes.className = 'sg-eyes'; trainA = rnd() * PI * 2;
      kid = n === 1 ? null : F[order[(round - 1) % n]];
      mitM.color.set(kid ? ctx.color(kid.seat) : '#FF6A2B');
      const ins = inside(); let k = 0;
      for (const f of F) {
        Object.assign(f, { out: false, fallT: 0, hold: null, grip: 1, stun: 0, vx: 0, vz: 0, vy: 0, y: 0, bubCD: 0, hit: null, hitT: 0, cocoa: 0, boots: 0, trainT: 0 });
        f.role = f === kid ? 'kid' : 'in'; f.ch.root.visible = f !== kid; f.ch.st.move = 'stand'; f.ch.root.rotation.set(0, 0, 0);
        if (f !== kid) { const a = k / ins.length * PI * 2 + 0.4, r = 2.6 + (k % 2) * 0.9; f.x = Math.cos(a) * r; f.z = Math.sin(a) * r; f.h = Math.atan2(-f.x, -f.z); k++; pushOut(f, RAD); inScreen(f); }
      }
      things.forEach((t, i) => { const a = i / things.length * PI * 2 + 1.1 + rnd(), r = 3.6 + rnd() * 1.2; Object.assign(t, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0, vx: 0, vz: 0, vy: 0, gone: 0 }); pushOut(t, t.r); t.g.visible = true; });
      for (const p of fl) { const a = rnd() * PI * 2, r = Math.sqrt(rnd()) * (R - 0.2); Object.assign(p, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 3 + rnd() * 5, vx: 0, vy: -0.3, vz: 0, rest: false }); }
      snowStir = 1;
      if (kid) { kidScreen(); ctx.status(kid.seat, { msg: 'YOU ARE THE KID' }); ctx.vibrate(kid.seat, 200); }
      el.kid.innerHTML = kid ? `<span style="color:${ctx.color(kid.seat)}">${esc(kid.seat.name)}</span>` : 'A COUSIN';
      el.round.textContent = `ROUND ${round} OF ${ROUNDS}`; el.board.className = 'sg-board'; paintRoster();
      ctx.banner(`ROUND ${round}`, kid ? `${kid.seat.name} has the mittens on · everyone else: stay in town` : 'a cousin found the globe · stay in town', TEST ? 0.8 : 2.8);
      S('sg-bell', 'ding', 0.6);
    }
    function endRound(why) {
      phase = 'over'; pt = TEST ? 1.2 : 4; hud.classList.remove('sg-hot'); spinW *= 0.3;
      const ins = inside(), up = ins.filter(f => !f.out);
      for (const f of up) { f.stood++; f.ch.st.move = 'cheer'; }
      if (kid && ins.length && up.length * 2 >= ins.length) { kid.take++; kid.kidTake++; }
      ctx.banner(up.length ? (up.length > 2 ? `${up.length} STILL STANDING` : `${up.map(f => f.seat.name).join(' & ')} STILL STANDING`) : 'EVERYONE IN THE GUTTER', why, pt);
      S('sg-bell', 'ding', 0.8);
      const pts = f => f.stood * 2 + f.knocks + f.assists;
      el.board.innerHTML = `<b>SOUVENIR SHOP</b>${[...F].sort((a, b) => pts(b) - pts(a)).map(f => `<p style="--pc:${ctx.color(f.seat)}"><span>${esc(f.seat.name)}</span><em>${pts(f)}</em></p>`).join('')}`; el.board.className = 'sg-board on';
      for (const f of F) {
        const body = f === kid ? (up.length * 2 >= ins.length && ins.length ? `${up.length} still standing. Drink 1.` : `${f.knocks} in the gutter so far. Nice.`) : f.out ? 'You fell in. Drink 1.' : 'Still standing. Smug.';
        ctx.screen(f.seat, { kind: 'wait', title: f === kid ? 'Mittens off' : f.out ? 'Glitter' : 'You made it', body });
      }
    }
    function finish() {
      const score = f => f.stood * 2 + f.knocks + f.assists;
      const best = Math.max(...F.map(score)), top = F.filter(f => score(f) === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(5, f.take), give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.stood ? `stood ${f.stood}×` : '', f.knocks ? `tipped ${f.knocks} in` : '', f.assists ? `bubbled ${f.assists}` : '', f.falls ? `fell ${f.falls}×` : ''].filter(Boolean).join(' · ') || 'two inches tall' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'rule' : 'rules'} Tiny Town` : 'The glitter wins';
      G.done = true;
    }

    // ----- the kid's moves -----
    function doShake(force) {
      if (!force && (phase !== 'live' || shakeCD > 0)) return false;
      shakeCD = SHAKE_CD * (mom ? 0.5 : 1); jolt = 0.7; mitP = 1; if (picks.some(p => !p.k)) drop(); snowStir = 1; flash(); say(pickOf(SAY.shake), true); S('sg-shake', 'thud', 0.9); ctx.tone({ type: 'triangle', f0: 1400, f1: 900, dur: 0.25, vol: 0.05 });
      for (const f of standing()) {
        if (f.hold) { if (!f.cocoa) f.grip -= 0.4; if (f.grip <= 0) letGo(f); continue; } // holding on: you stay down, but it costs grip
        if (f.boots > 0 && f.y < 0.1) continue; // spiked boots: the shake does not lift you
        const a = rnd() * PI * 2, k = 0.6 + rnd() * 0.9; f.vy = 3.2 + rnd() * 1.2; f.y = Math.max(f.y, 0.05); f.vx += Math.cos(a) * k; f.vz += Math.sin(a) * k; f.stun = 0.4;
        if (!f.seat.bot) ctx.vibrate(f.seat, 160);
      }
      for (const t of things) if (!t.gone) { const a = rnd() * PI * 2; t.vy = 3 + rnd() * 2; t.y = Math.max(t.y, 0.05); t.vx += Math.cos(a) * 2; t.vz += Math.sin(a) * 2; }
      for (const p of fl) { const a = rnd() * PI * 2; p.rest = false; p.vx = Math.cos(a) * (1 + rnd() * 2.5); p.vz = Math.sin(a) * (1 + rnd() * 2.5); p.vy = 2 + rnd() * 5; }
      if (kid) { kidScreen(); if (!kid.seat.bot) ctx.vibrate(kid.seat, 120); }
      return true;
    }
    function doSpin(force) {
      if (!force && (phase !== 'live' || spinCD > 0)) return false;
      spinCD = SPIN_CD; spinW = (rnd() < 0.5 ? -1 : 1) * 2.7; say(pickOf(SAY.spin), true); ctx.tone({ type: 'sine', f0: 660, f1: 990, dur: 0.5, vol: 0.06 });
      if (kid) kidScreen(); return true;
    }
    // ----- pickups and the cat -----
    let mitP = 0;
    function clearPick(p) { p.k = null; for (const k in p.m) p.m[k].visible = false; }
    function drop(k, x, z) {
      const p = picks.find(p => !p.k); if (!p) return false;
      k = k || (rnd() < 0.5 ? 'COCOA' : 'BOOTS');
      if (x == null) for (let i = 0; i < 40; i++) { const a = rnd() * PI * 2, r = 0.8 + rnd() * 3.2; x = Math.cos(a) * r; z = Math.sin(a) * r; if (!SOLID.some(s => Math.hypot(s.x - x, s.z - z) < s.r + 0.5) && !onIce({ x, z })) break; }
      Object.assign(p, { k, x, z, y: TEST ? 0 : 6, vx: 0, vz: 0, vy: 0, life: 15 }); p.m[k].visible = true; return true;
    }
    function takePick(p, f) {
      f[p.k === 'COCOA' ? 'cocoa' : 'boots'] = PICK[p.k].t; if (p.k === 'COCOA') f.grip = 1;
      say(`${f.seat.name} GOT ${p.k === 'COCOA' ? 'COCOA' : 'SPIKED BOOTS'}`, true); ctx.tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.18, vol: 0.06 }); ctx.tone({ type: 'triangle', f0: 1320, f1: 1760, dur: 0.18, vol: 0.05 });
      if (!f.seat.bot) { ctx.vibrate(f.seat, 90); ctx.status(f.seat, { msg: PICK[p.k].say }); f.shownMsg = PICK[p.k].say; }
      clearPick(p);
    }
    function swat(side) {
      if (cat.st !== 'idle') return false; cat.st = 'warn'; cat.t = TEST ? 0.3 : 1.8; cat.side = side; cat.hit = false;
      el.eyes.className = 'sg-eyes on ' + (side > 0 ? 'r' : 'l'); say('THE CAT IS WATCHING…', true); ctx.tone({ type: 'sawtooth', f0: 220, f1: 330, dur: 0.6, vol: 0.05 }); return true;
    }
    function catHit() {
      // the paw hits the side of the globe: everything inside lurches away from it (holding on or spiked boots keep you put)
      const [lx, lz] = toTown(-cat.side, 0); jolt = 0.8; cat.off = -cat.side * 1.2; S('sg-thud', 'thud', 1); ctx.tone({ type: 'sine', f0: 120, f1: 50, dur: 0.4, vol: 0.14 }); say('SWAT!', true); flash();
      for (const f of standing()) { if (f.hold || (f.boots > 0 && f.y < 0.1)) continue; f.vx += lx * 3.4; f.vz += lz * 3.4; f.vy = Math.max(f.vy, 1.4); f.y = Math.max(f.y, 0.03); f.stun = 0.4; f.hit = null; if (!f.seat.bot) ctx.vibrate(f.seat, 200); }
      for (const t of things) if (!t.gone) { t.vx += lx * 4; t.vz += lz * 4; }
      for (const p of fl) if (p.rest && rnd() < 0.5) { p.rest = false; p.vy = 1 + rnd() * 2; p.vx = lx * 2; p.vz = lz * 2; }
    }
    // ----- the people's moves -----
    function grab(f) {
      if (f.out || f.hold || f.grip < 0.3) return false;
      let best = null, bd = 0.85; for (const s of SOLID) { if (!s.hold) continue; const d = Math.hypot(f.x - s.x, f.z - s.z) - s.r - RAD; if (d < bd) { bd = d; best = s; } }
      if (!best) return false;
      f.hold = best; f.holdA = Math.atan2(f.z - best.z, f.x - best.x); f.vx = f.vz = 0; return true;
    }
    function letGo(f) { f.hold = null; f.grip = Math.max(0, f.grip); }
    function fallIn(f) {
      f.out = true; f.falls++; f.take++; f.hold = null; f.fallT = 0; f.ga = Math.atan2(f.z, f.x); f.vy = 0; f.cocoa = f.boots = 0;
      for (let k = 0; k < 7; k++) { const b = bubs[bubI++ % BUBS]; Object.assign(b, { x: f.x + (rnd() - 0.5) * 0.6, z: f.z + (rnd() - 0.5) * 0.6, y: -0.6 + rnd() * 0.3, v: 1.5 + rnd() * 2.5, s: 0.5 + rnd() * 1.1, t: 0 }); } // splash
      if (!firstOut) firstOut = f;
      // who gets the credit: a bubble or a bowl in the last few seconds, else the kid
      if (f.hit && f.hitT > 0 && f.hit !== f) f.hit.assists++; else if (kid) kid.knocks++;
      say(pickOf(SAY.fall(f.seat.name)), true); S('sg-splash', 'thud', 0.9); ctx.tone({ type: 'sine', f0: 900, f1: 200, dur: 0.5, vol: 0.08 });
      if (!f.seat.bot) ctx.vibrate(f.seat, 400);
      outScreen(f); paintRoster();
      if (kid) ctx.status(kid.seat, { msg: `THE KID · ${kid.knocks} IN THE GUTTER` });
    }
    function bubble(f) {
      if (f.bubCD > 0) return false; f.bubCD = BUB_CD;
      const bx = Math.cos(f.ga) * (R + 0.3), bz = Math.sin(f.ga) * (R + 0.3);
      for (let k = 0; k < 5; k++) { const b = bubs[bubI++ % BUBS]; Object.assign(b, { x: bx + (rnd() - 0.5) * 0.5, z: bz + (rnd() - 0.5) * 0.5, y: -0.5 - k * 0.25, v: 2.2 + rnd() * 1.4, s: 0.6 + rnd() * 0.9, t: 0 }); }
      ctx.tone({ type: 'sine', f0: 300, f1: 900, dur: 0.18, vol: 0.06 });
      for (const o of standing()) { const d = Math.hypot(o.x - bx, o.z - bz); if (d < 1.9 && !o.hold && o.y < 0.3) { o.vy = 4.2; o.y = 0.05; o.vx += (rnd() - 0.5) * 2; o.vz += (rnd() - 0.5) * 2; o.stun = 0.4; o.hit = f; o.hitT = 3; say(pickOf(SAY.bub(f.seat.name, o.seat.name))); } }
      return true;
    }
    function pushOut(o, r) {
      for (const s of SOLID) { const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > 1e-4 && (o.y || 0) < 2.2) { o.x = s.x + dx / d * m; o.z = s.z + dz / d * m; const vn = (o.vx * dx + o.vz * dz) / d; if (vn < 0) { o.vx -= vn * dx / d * 1.4; o.vz -= vn * dz / d * 1.4; } } }
      const d = Math.hypot(o.x, o.z), lim = GUT - r - 0.05; if (d > lim) { o.x *= lim / d; o.z *= lim / d; } // the glass
    }
    // a stick on the screen (x right, z toward the camera) turned into the town's own frame, which spins
    const toTown = (x, z) => { const c = Math.cos(spinA), s = Math.sin(spinA); return [x * c - z * s, x * s + z * c]; };
    const onIce = o => Math.hypot(o.x - POND.x, o.z - POND.z) < POND.r;

    // ----- bots -----
    function botIn(f, dt) {
      // run toward the middle and uphill; hold on when the kid can shake; hop now and then
      const up = -grav.x, uz = -grav.z, gs = Math.hypot(grav.x, grav.z);
      let mx = -f.x * 0.35 + up * 1.6, mz = -f.z * 0.35 + uz * 1.6;
      if ((f.botT -= dt) <= 0) { f.botT = 1 + rnd() * 2; f.botH = (rnd() - 0.5) * 2; }
      mx += Math.cos(f.botH * 3) * 0.3; mz += Math.sin(f.botH * 3) * 0.3;
      const pk = picks.find(p => p.k && p.y < 0.5 && Math.hypot(p.x - f.x, p.z - f.z) < 2.5); if (pk) { mx = (pk.x - f.x) * 2; mz = (pk.z - f.z) * 2; }
      const train = cars.some(c => Math.hypot(c.x - f.x, c.z - f.z) < 1.1);
      const m = Math.hypot(mx, mz) || 1, sp = Math.min(1, m);
      const wantHold = (shakeCD < 0.6 || gs > 0.3) && f.grip > 0.5, near = SOLID.some(s => s.hold && Math.hypot(f.x - s.x, f.z - s.z) - s.r < 1.1);
      return { x: mx / m * sp, y: mz / m * sp, hold: wantHold && near, hop: train || rnd() < dt * 0.15 };
    }
    function botKid(dt) {
      // tip the globe toward where most of them are standing, slosh back, shake when they are spread out
      const st = standing(); if (!st.length) return { x: 0, y: 0, shake: false, spin: false };
      // pick on whoever is furthest out: tip the globe their way, and shake once they are near the edge
      if ((kidBot.t -= dt) <= 0) { kidBot.t = 1.4 + rnd() * 1.6; let tgt = null, br = -1; for (const f of st) { const r = Math.hypot(f.x, f.z) + rnd() * 1.5; if (r > br) { br = r; tgt = f; } } let cx = tgt.x, cz = tgt.z; if (Math.hypot(cx, cz) < 0.6 || rnd() < 0.2) { const a = rnd() * PI * 2; cx = Math.cos(a); cz = Math.sin(a); } const m = Math.hypot(cx, cz) || 1; kidBot.dx = cx / m; kidBot.dz = cz / m; kidBot.tgt = tgt; }
      const far = kidBot.tgt && !kidBot.tgt.out && Math.hypot(kidBot.tgt.x, kidBot.tgt.z) > 3.2;
      const c = Math.cos(spinA), s = Math.sin(spinA), wx = kidBot.dx * c + kidBot.dz * s, wz = -kidBot.dx * s + kidBot.dz * c;
      return { x: wx, y: -wz, shake: shakeCD <= 0 && rnd() < dt * (far ? 2.5 : 0.3), spin: spinCD <= 0 && rnd() < dt * 0.25 };
    }

    // ----- the camera: a little above the table, looking down into the globe, close enough that the town is close to half the
    // TV's width (it was a third, and the people in it a few pixels tall); the glass's top and the mug may leave the picture,
    // the town never does, even at full tilt -----
    function fitCam() {
      const a = Math.max(0.9, camera.aspect), h = 1 / a, K = 0.78, LY = 2.3;
      camera.position.set(0, LY + (8.9 + h * 6) * K, (20 + h * 9) * K); camera.lookAt(0, LY, 0);
    }
    G.resize = () => fitCam();

    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'live'; ctx.banner('HERE COME THE MITTENS', '', TEST ? 0.5 : 1.2); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) { if (!G.done) finish(); return; } startRound(); } }
      const live = phase === 'live';
      if (live) {
        tR += dt; shakeCD = Math.max(0, shakeCD - dt); spinCD = Math.max(0, spinCD - dt);
        const left = LIMIT - tR; if (left <= 10 && left > 0 && Math.ceil(left) !== lastBeep) { if (lastBeep > 10) { hud.classList.add('sg-hot', 'sg-mom'); mom = true; shakeCD = Math.min(shakeCD, 0.5); say("MOM'S COMING! LAST SHAKES!", true); if (kid && !kid.seat.bot) ctx.vibrate(kid.seat, 300); } lastBeep = Math.ceil(left); ctx.tone({ type: 'triangle', f0: 1568, f1: 1568, dur: 0.08, vol: 0.05 }); }
        if (tR >= LIMIT) endRound('the cousin got bored');
        else if (inside().length && !standing().length) endRound('the kid tipped the whole town');
      }
      // ----- the kid -----
      let sx = 0, sy = 0;
      if (live) {
        if (!kid || kid.seat.bot) { const b = botKid(dt); sx = b.x; sy = b.y; if (b.shake) doShake(); if (b.spin) doSpin(); }
        else { const k = ctx.ctl(kid.seat); sx = k.x; sy = k.y; if (k.pressed(0)) doShake(); if (k.pressed(1)) doSpin(); }
        if (kid && kid.shown !== (shakeCD > 0 ? 'w' : 'r') + (spinCD > 0 ? 'w' : 'r')) kidScreen();
      }
      const m = Math.min(1, Math.hypot(sx, sy)), MT = MAXT * (mom ? 1.3 : 1), tz = -sx / (m || 1) * m * MT, tx = -sy / (m || 1) * m * MT; // stick right: the right side goes down; stick up: the far side goes down
      tilt.z += Math.max(-TILT_V * dt, Math.min(TILT_V * dt, (live ? tz : 0) - tilt.z)); tilt.x += Math.max(-TILT_V * dt, Math.min(TILT_V * dt, (live ? tx : 0) - tilt.x));
      spinW *= Math.exp(-dt * 0.55); if (Math.abs(spinW) < 0.02) spinW = 0; spinA += spinW * dt;
      jolt = Math.max(0, jolt - dt);
      const jx = jolt > 0 ? Math.sin(T * 47) * jolt * 0.5 : 0, jy = jolt > 0 ? Math.abs(Math.sin(T * 31)) * jolt * 0.9 : 0;
      globe.rotation.set(tilt.x + (jolt > 0 ? Math.sin(T * 39) * jolt * 0.06 : 0), 0, tilt.z + (jolt > 0 ? Math.sin(T * 43) * jolt * 0.06 : 0)); cat.off *= Math.exp(-dt * 3); globe.position.set(jx + cat.off, jy, 0); town.rotation.y = spinA;
      globe.updateMatrixWorld(true); town.getWorldQuaternion(q); grav.set(0, -1, 0).applyQuaternion(q.invert());
      const gx = grav.x * SLOPE, gz = grav.z * SLOPE, cen = spinW * spinW * 0.22;
      mitP = Math.max(0, mitP - dt * 1.6);
      mittens.forEach((g, i) => { g.visible = phase !== 'intro' || pt < INTRO * 0.6; g.position.y = 1.2 + Math.sin(T * 2 + i) * 0.05; g.scale.set(1 + mitP * 0.15, 1 - mitP * 0.1, 1 + mitP * 0.15); g.rotation.y = spinW * 0.12 * (i ? 1 : -1); });
      glassM.uniforms.frost.value = Math.min(1, snowStir);

      // ----- the people -----
      for (const f of F) {
        if (f === kid) continue;
        if (f.out) {
          // in the gutter: bob about, swim round, BUBBLE
          f.fallT += dt; f.bubCD = Math.max(0, f.bubCD - dt);
          let gm = 0, press = false;
          if (live) { if (f.seat.bot) { const st = standing(); let tgt = null, bd = 9; for (const o of st) { const da = Math.abs(Math.atan2(Math.sin(Math.atan2(o.z, o.x) - f.ga), Math.cos(Math.atan2(o.z, o.x) - f.ga))), r = Math.hypot(o.x, o.z); if (r > R - 2.2 && da < bd) { bd = da; tgt = o; } } if (tgt) { const want = Math.atan2(tgt.z, tgt.x), da = Math.atan2(Math.sin(want - f.ga), Math.cos(want - f.ga)); gm = Math.max(-1, Math.min(1, da * 3)); press = Math.abs(da) < 0.25 && rnd() < dt * 1.5; } } else { const k = ctx.ctl(f.seat), [lx, lz] = toTown(k.x, -k.y), tx2 = -Math.sin(f.ga), tz2 = Math.cos(f.ga); gm = lx * tx2 + lz * tz2; press = k.pressed(0); } }
          f.ga += gm * 0.9 * dt; if (press) bubble(f);
          const r = (R + GUT) / 2 + Math.sin(T * 1.3 + f.ga) * 0.06; f.x = Math.cos(f.ga) * r; f.z = Math.sin(f.ga) * r; f.y = Math.max(-1.05, -0.2 - f.fallT * 3) + Math.sin(T * 3 + f.ga * 5) * 0.04;
          f.ch.st.move = 'panic'; f.h = f.ga + PI / 2;
          continue;
        }
        f.stun = Math.max(0, f.stun - dt); f.hitT = Math.max(0, f.hitT - dt); f.cocoa = Math.max(0, f.cocoa - dt); f.boots = Math.max(0, f.boots - dt); f.trainT = Math.max(0, f.trainT - dt);
        let mx = 0, mz = 0, holdBtn = false, hop = false;
        if (live || phase === 'intro') {
          if (f.seat.bot) { const b = live ? botIn(f, dt) : { x: 0, y: 0 }; mx = b.x; mz = b.y; holdBtn = b.hold; hop = b.hop; }
          else { const k = ctx.ctl(f.seat); [mx, mz] = toTown(k.x, -k.y); holdBtn = k.down(0); hop = k.pressed(1); }
        }
        // HOLD ON: grab while the button is down (if your grip has anything left), let go when it comes up or runs out
        if (holdBtn && !f.hold && f.y < 0.4) grab(f); else if (!holdBtn && f.hold) letGo(f);
        if (f.hold) {
          if (!f.cocoa) f.grip -= dt / GRIP_T; if (f.grip <= 0) { f.grip = 0; letGo(f); if (!f.seat.bot) ctx.vibrate(f.seat, 120); }
          const s = f.hold, rr = s.r + RAD + 0.02; f.x = s.x + Math.cos(f.holdA) * rr; f.z = s.z + Math.sin(f.holdA) * rr; f.vx = f.vz = 0; f.y = 0; f.vy = 0; f.h = Math.atan2(s.x - f.x, s.z - f.z);
          f.ch.st.move = 'tug';
        } else {
          f.grip = Math.min(1, f.grip + dt * 0.35);
          const air = f.y > 0.02 || f.vy > 0, ice = !air && onIce(f) && !f.boots, grip = air ? 1.3 : ice ? 0.9 : f.stun > 0 ? 1.5 : 7;
          const mm = Math.min(1, Math.hypot(mx, mz)), wx = mx * RUN, wz = mz * RUN;
          if (mm > 0.12) f.h = Math.atan2(mx, mz);
          // run: your velocity eases toward where the stick points (fast on snow, barely on ice and in the water)
          f.vx += (wx - f.vx) * Math.min(1, grip * dt); f.vz += (wz - f.vz) * Math.min(1, grip * dt);
          // downhill, and outward while the town spins
          const r = Math.hypot(f.x, f.z) || 1, slope = air ? 0.55 : ice ? 1.15 : f.boots ? 0.3 : 0.85; // floating in the water the slope pulls less, but nothing holds you
          f.vx += (gx * slope + f.x / r * cen * r) * dt; f.vz += (gz * slope + f.z / r * cen * r) * dt;
          if (air) { f.vx *= Math.exp(-dt * 0.5); f.vz *= Math.exp(-dt * 0.5); }
          if (hop && !air && f.stun <= 0) { f.vy = 3.4; f.y = 0.02; }
          if (air) { f.vy -= AIR_G * dt; f.y += f.vy * dt; if (f.y <= 0) { f.y = 0; f.vy = 0; } }
          f.x += f.vx * dt; f.z += f.vz * dt;
          pushOut(f, RAD);
          f.ch.st.move = air ? 'tumble' : f.stun > 0 ? 'sit' : mm > 0.12 ? 'run' : Math.hypot(f.vx, f.vz) > 1.2 ? 'panic' : 'stand'; f.ch.st.rate = 13;
          // over the edge, on the way down: into the gutter
          if (Math.hypot(f.x, f.z) > R + 0.05 && f.y < 0.25 && live) fallIn(f);
          else if (Math.hypot(f.x, f.z) > R + 0.05 && f.y < 0.25) { const d = Math.hypot(f.x, f.z); f.x *= (R - 0.1) / d; f.z *= (R - 0.1) / d; }
        }
      }
      // ----- the train goes round; whoever is on the track (and not hopping it) gets bowled along -----
      trainA += TRAIN_W * dt;
      for (let k = 0; k < cars.length; k++) { const c = cars[k], a = trainA - k * CAR_GAP; c.x = Math.cos(a) * TRACK; c.z = Math.sin(a) * TRACK; c.tx = -Math.sin(a); c.tz = Math.cos(a); c.g.position.set(c.x, Math.abs(Math.sin(T * 9 + k)) * 0.02, c.z); c.g.rotation.y = Math.atan2(c.tx, c.tz); }
      if ((puffT -= dt) <= 0) { puffT = 0.5; const c = cars[0], b = bubs[bubI++ % BUBS]; Object.assign(b, { x: c.x + c.tx * 0.35, z: c.z + c.tz * 0.35, y: 0.85, v: 0.9, s: 0.9 + rnd() * 0.5, t: 1.8 }); }
      for (const f of F) {
        if (f === kid || f.out || f.hold || f.y > 0.45 || f.trainT > 0) continue;
        for (const c of cars) { const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz); if (d < CAR_R + RAD) { const r = Math.hypot(f.x, f.z) || 1, out = (f.x * dx + f.z * dz) / (r * (d || 1)) >= 0 ? 1 : -1; f.vx = c.tx * TRACK * TRAIN_W * 1.3 + f.x / r * out * 1.1; f.vz = c.tz * TRACK * TRAIN_W * 1.3 + f.z / r * out * 1.1; f.vy = 1.6; f.y = 0.03; f.stun = 0.5; f.trainT = 1; f.hit = null; say(`THE TINY TOWN EXPRESS HIT ${f.seat.name}`); ctx.tone({ type: 'square', f0: 700, f1: 520, dur: 0.15, vol: 0.05 }); if (!f.seat.bot) ctx.vibrate(f.seat, 160); break; } }
      }
      for (const t of things) { if (t.gone || t.y > 0.4) continue; for (const c of cars) { const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz); if (d < CAR_R + t.r && d > 1e-4) { const p = CAR_R + t.r - d; t.x += dx / d * p; t.z += dz / d * p; t.vx += c.tx * 1.5 + dx / d; t.vz += c.tz * 1.5 + dz / d; } } }
      // ----- pickups: slide downhill like everything else, get grabbed by touching them, fall in the gutter -----
      if (live && !TEST && (pickT -= dt) <= 0) { pickT = 12 + rnd() * 6; drop(); }
      for (const p of picks) {
        if (!p.k) continue; p.life -= dt; if (p.life <= 0) { clearPick(p); continue; }
        if (p.y > 0 || p.vy > 0) { p.vy -= AIR_G * 0.6 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y === 0) p.vy = 0; }
        else { p.vx += gx * 0.6 * dt; p.vz += gz * 0.6 * dt; p.vx *= Math.exp(-dt * 1.2); p.vz *= Math.exp(-dt * 1.2); p.x += p.vx * dt; p.z += p.vz * dt; pushOut(p, 0.25); if (Math.hypot(p.x, p.z) > R + 0.05) { clearPick(p); continue; } }
        const g = p.m[p.k], blink = p.life < 3 && Math.sin(T * 20) > 0; g.visible = !blink; g.position.set(p.x, p.y + 0.05 + (p.y === 0 ? Math.abs(Math.sin(T * 3)) * 0.12 : 0), p.z); g.rotation.y = T * 1.8;
        if (p.y < 0.6) for (const f of standing()) if (Math.hypot(f.x - p.x, f.z - p.z) < 0.6 && f.y < 0.8) { takePick(p, f); break; }
      }
      // ----- the cat -----
      if (live && !TEST && ctx.opt('sgcat', 1) && cat.st === 'idle' && (cat.t -= dt) <= 0) swat(rnd() < 0.5 ? -1 : 1);
      if (cat.st === 'warn') { if ((cat.t -= dt) <= 0) { cat.st = 'swipe'; cat.t = 0; el.eyes.className = 'sg-eyes'; paw.visible = true; } }
      else if (cat.st === 'swipe') {
        cat.t += dt; const k = Math.min(1, cat.t / 0.9), reach = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55, e = reach * reach * (3 - 2 * reach);
        const gc = glass.getWorldPosition(v3); paw.position.set(gc.x + cat.side * (DOME + 2.05 + (1 - e) * 14), gc.y + 0.6 + Math.sin(k * PI) * 0.8, gc.z + 0.6); // the toe beans just touch the glass
        paw.rotation.set(0, cat.side > 0 ? 0 : PI, -cat.side * 0.15); // the arm leads away from the glass, on whichever side the cat is (this was cut off by the comment above: from the left the arm went straight through the globe)
        if (!cat.hit && k >= 0.45) { cat.hit = true; catHit(); }
        if (k >= 1) { cat.st = 'idle'; cat.t = 18 + rnd() * 8; paw.visible = false; }
      }
      // ----- glow rings round whoever has cocoa (gold) or boots (blue) -----
      { let ai = 0; for (const f of F) { const on = !f.out && f !== kid && (f.cocoa > 0 || f.boots > 0); auras.setMatrixAt(ai, on ? M4.compose(v3.set(f.x, 0.06 + f.y, f.z), q.setFromEuler(e3.set(-PI / 2, 0, T * 2)), s3.set(1 + Math.sin(T * 8) * 0.08, 1 + Math.sin(T * 8) * 0.08, 1)) : Z); if (on) auras.setColorAt(ai, tmpC.set(f.boots > 0 ? 0x6ad0ff : 0xffc23a)); ai++; } auras.instanceMatrix.needsUpdate = true; if (auras.instanceColor) auras.instanceColor.needsUpdate = true; }
      // people bump each other (nobody is solid for long)
      const st = standing();
      for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) { const a = st[i], b = st[j]; if (Math.abs(a.y - b.y) > 0.8) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < RAD * 2 && d > 1e-4) { const p = (RAD * 2 - d) / 2, wa = a.hold ? 0 : b.hold ? 2 : 1, wb = 2 - wa; a.x -= dx / d * p * wa; a.z -= dz / d * p * wa; b.x += dx / d * p * wb; b.z += dz / d * p * wb; } }
      // ----- the loose things -----
      for (const t of things) {
        if (t.gone > 0) { t.gone -= dt; if (t.gone <= 0) { const a = rnd() * PI * 2, r = rnd() * 3; Object.assign(t, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 6, vx: 0, vz: 0, vy: 0, gone: 0 }); t.g.visible = true; } continue; }
        const air = t.y > 0.02 || t.vy > 0, r = Math.hypot(t.x, t.z) || 1, slide = t.k === 'SNOWBALL' ? 1.05 : 0.9;
        t.vx += (gx * slide + t.x / r * cen * r) * dt; t.vz += (gz * slide + t.z / r * cen * r) * dt;
        const fr = air ? 0.3 : onIce(t) ? 0.15 : 0.9; t.vx *= Math.exp(-dt * fr); t.vz *= Math.exp(-dt * fr);
        if (air) { t.vy -= AIR_G * dt; t.y += t.vy * dt; if (t.y <= 0) { t.y = 0; t.vy = 0; } }
        t.x += t.vx * dt; t.z += t.vz * dt; pushOut(t, t.r);
        const sp = Math.hypot(t.vx, t.vz); t.spin += sp * dt / t.r;
        if (Math.hypot(t.x, t.z) > R + 0.1 && t.y < 0.25) { t.gone = TEST ? 1 : 4; t.g.visible = false; continue; }
        // bowling: a fast thing knocks people over and carries them along
        if (sp > 2.2) for (const f of st) { if (f.hold || f.y > 0.6) continue; const dx = f.x - t.x, dz = f.z - t.z, d = Math.hypot(dx, dz); if (d < t.r + RAD && d > 1e-4) { f.vx = t.vx * 0.9 + dx / d * 1.2; f.vz = t.vz * 0.9 + dz / d * 1.2; f.stun = 0.8; f.hit = null; t.vx *= 0.6; t.vz *= 0.6; say(pickOf(SAY.bowl(t.k, f.seat.name))); S('sg-thud', 'thud', 0.6); if (!f.seat.bot) ctx.vibrate(f.seat, 150); } }
        else for (const f of st) { const dx = f.x - t.x, dz = f.z - t.z, d = Math.hypot(dx, dz), m = t.r + RAD; if (d < m && d > 1e-4 && f.y < 0.6) { const p = m - d; f.x += dx / d * p * 0.6; f.z += dz / d * p * 0.6; t.x -= dx / d * p * 0.4; t.z -= dz / d * p * 0.4; } }
      }
      // ----- the snow -----
      snowStir = Math.max(0, snowStir - dt * 0.12);
      for (let i = 0; i < FLAKES; i++) {
        const p = fl[i];
        if (!p.rest) {
          p.vy += (-0.35 - p.vy) * Math.min(1, dt * 1.8); p.vx *= Math.exp(-dt * 1.2); p.vz *= Math.exp(-dt * 1.2);
          p.x += (p.vx + Math.sin(T * 1.3 + p.ph) * 0.25 + grav.x * 0.8) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(T * 1.1 + p.ph) * 0.25 + grav.z * 0.8) * dt;
          const r = Math.hypot(p.x, p.z), top = DOME_C - 0.62 + Math.sqrt(Math.max(0, DOME * DOME - r * r)) - 0.3; if (p.y > top) { p.y = top; p.vy = -0.2; }
          if (r > GUT - 0.15) { p.x *= (GUT - 0.15) / r; p.z *= (GUT - 0.15) / r; }
          const floor = r > R ? -0.6 : 0.03; if (p.y <= floor) { p.y = floor; p.rest = true; }
        } else if (Math.abs(grav.x) + Math.abs(grav.z) > 0.25 && p.y > 0) { p.x += grav.x * dt * 0.6; p.z += grav.z * dt * 0.6; if (Math.hypot(p.x, p.z) > R) p.y = -0.6; }
        fpos[i * 3] = p.x; fpos[i * 3 + 1] = p.y; fpos[i * 3 + 2] = p.z;
      }
      fgeo.attributes.position.needsUpdate = true;
      // ----- bubbles -----
      for (let k = 0; k < BUBS; k++) { const b = bubs[k]; if (b.t > 3) { bubMesh.setMatrixAt(k, Z); continue; } b.t += dt; b.y += b.v * dt; b.x += Math.sin(T * 5 + k) * 0.01; const s = b.s * (b.y < 0 ? 0.6 : 1); bubMesh.setMatrixAt(k, M4.compose(v3.set(b.x, b.y, b.z), q.identity(), s3.set(s, s, s))); if (b.y > 6) b.t = 9; }
      bubMesh.instanceMatrix.needsUpdate = true;
      // ----- draw -----
      let bi = 0;
      for (const f of F) {
        if (f === kid) { blob.setMatrixAt(bi++, Z); continue; }
        f.ch.root.position.set(f.x, f.y, f.z); f.ch.root.rotation.y = f.h; f.ch.update(T, dt);
        f.ch.root.rotation.x = f.y > 0.05 && !f.out ? Math.sin(T * 6 + f.x) * 0.5 : 0;
        const sh = f.out ? 0 : Math.max(0.2, 1 - f.y / 4) * 0.42; blob.setMatrixAt(bi++, sh ? M4.compose(v3.set(f.x, 0.03, f.z), q.setFromEuler(e3.set(-PI / 2, 0, 0)), s3.set(sh, sh, 1)) : Z);
        f.tag.visible = true;
      }
      for (const t of things) {
        t.g.position.set(t.x, t.y, t.z); if (t.k === 'SNOWBALL') t.g.rotation.set(t.spin, Math.atan2(t.vx, t.vz), 0, 'YXZ'); else t.g.rotation.y = t.spin * 0.3;
        const sh = t.gone > 0 ? 0 : t.r * 1.3 * Math.max(0.2, 1 - t.y / 4); blob.setMatrixAt(bi++, sh ? M4.compose(v3.set(t.x, 0.025, t.z), q.setFromEuler(e3.set(-PI / 2, 0, 0)), s3.set(sh, sh, 1)) : Z);
      }
      blob.instanceMatrix.needsUpdate = true;
      // ----- phones: grip left, once in a while -----
      if (live && Math.floor(T * 2) !== Math.floor((T - dt) * 2)) for (const f of standing()) { const msg = f.boots > 0 ? `SPIKED BOOTS · ${Math.ceil(f.boots)}s` : f.cocoa > 0 && !f.hold ? `COCOA · HOLD ON ALL YOU WANT · ${Math.ceil(f.cocoa)}s` : f.hold ? `HOLDING ${f.hold.n.replace('THE ', '')} · GRIP ${Math.round(f.grip * 100)}%` : f.grip < 0.3 ? 'NO GRIP LEFT · RUN' : onIce(f) ? 'ON THE ICE!' : Math.hypot(f.x, f.z) > R - 1.2 ? 'THE EDGE! GET IN!' : 'STAY IN THE TOWN'; if (msg !== f.shownMsg) { f.shownMsg = msg; ctx.status(f.seat, { msg }); } }
      // ----- HUD -----
      const left = Math.max(0, Math.ceil(live ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); el.clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.clockO.classList.toggle('hot', live && left <= 10);
      fitCam();
    };
    G.dispose = () => { ctx.canvas.style.filter = ''; for (const f of F) f.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } }); blob.dispose(); bubMesh.dispose(); auras.dispose(); for (const o of own) o.dispose && o.dispose(); };
    startRound(); fitCam();
    return G;
  },
};
