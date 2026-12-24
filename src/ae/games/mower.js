// ---------- MOWER: a whole back yard wrapped round a planet the size of a house, and everyone has a riding mower ----------
// Tiny planet view: the yard is a ball, the camera floats outside it and follows the crowd, and the grass curves away
// under you. Every blade you cut turns your colour. Running over someone else's stripes STEALS them. Most lawn at the
// buzzer wins. The stick points where you want to go on the TV and the mower swings round to it; TURBO is a burst, and turbo into someone
// kills their engine: they have to PULL the cord to start it again. Garden gnomes kill your engine too (and fly).
// The neighbour's dog gets out after a while and chases whoever owns the most lawn.
// THE FAR SIDE of the planet is in a big mirror beside it, with everyone who is round there: each mower wears its name in
// one of the two pictures, and that is the picture its stick goes by. No physics engine: everything is a point on a sphere.
import * as THREE from 'three';
import { softPuffs } from '../puffs.js';
import { P, bake } from '../chars.js';
import { rng } from '../rng.js';

const PI = Math.PI;
const R = 7, CELLS = 6500, HS = 0.7;                        // the planet, the grass tufts on it, the bucket size of the tuft lookup
const CRUISE = 2.5, FAST = 3.5, TURN = 2.6, SWING = 4.2, ACC = 6;   // (TURN: how fast a bot turns; SWING: a player's mower coming round to their stick)
const TURBO_V = 6.3, TURBO_T = 1.1, TURBO_CD = 4.5, DECK = 0.42, BIG = 1.75, BIG_T = 8, MOW_R = 0.55;
const PULLS = 4, AUTO_PULL = 6, SAFE_T = 1.6, SAFE_START = 3.5, SHOVE = 6, DOG_V = 2.75, DOG_NAP = 5, CAN_EVERY = 13, GNOME_BACK = 8;
const TALL = [0x4caf3a, 0x58bd42, 0x43a034, 0x52b03c], LAWN = new THREE.Color(0x9ad97a);
const SAY = {
  steal: (a, b) => [`${a} IS MOWING ${b}'S LAWN`, `${a} STOLE ${b}'S STRIPES`, `${b}: ${a} IS IN YOUR YARD`, `${a} TOOK ${b}'S GRASS`],
  ram: (a, b) => [`${a} RAMMED ${b}`, `${b}'S ENGINE DIED`, `${a} KILLED ${b}'S ENGINE`, `ROAD RAGE: ${a}`],
  gnome: n => [`${n} HIT A GNOME`, `GNOME DOWN (${n})`, `${n} V GNOME: GNOME WINS`, `THAT GNOME HAD A FAMILY, ${n}`],
  dog: n => [`THE DOG GOT ${n}`, `${n} GOT BIT`, `GOOD BOY! (${n} IS NOT OK)`, `THE DOG HATES ${n}`],
  can: n => [`${n} GOT THE BIG DECK`, `${n}: WIDE LOAD`, `${n} IS MOWING DOUBLE`],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default {
  id: 'mower', title: 'MOWER', color: '#8BE04E', phoneBg: '#0d1f0b', music: 'fishing', musicVol: 0.45,
  tagline: 'A planet the size of a back yard. Mow the most of it.',
  tags: ['Everyone for themselves', 'Steal their stripes', 'Tiny planet'],
  story: 'Dad said whoever mows the lawn gets the car this weekend. Dad did not say the lawn is an entire planet. Dad did not say there are seven of you and seven mowers. Dad has gone to the store.',
  how: ['Point the stick where you want to go. Every blade you cut turns your colour. Most lawn at the buzzer wins.', 'Drive over someone else\'s stripes and they are yours now.', 'TURBO into someone and their engine dies: PULL the cord to start it again.', 'Gnomes kill your engine. The dog gets out and goes after whoever is winning.', 'The mirror in the corner shows the far side of the planet.'],
  phone: 'Stick: point it where you want to go. Let go and you roll straight on.\nTURBO: a burst. Turbo into someone to kill their engine.\nEngine dead? Tap PULL! to start it.',
  drinks: 'Your engine dies (gnome, dog or a ram): drink 1. Last place drinks 2 more. Most lawn hands out 2.',
  wins: 'Most lawn at the buzzer.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const LIMIT = Math.max(10, ctx.opt('mwt', 90)), DOG_AT = ctx.opt('mwdog', TEST ? 999 : 20), INTRO = TEST ? 1 : 3.2;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 220);
    const back = new THREE.PerspectiveCamera(40, 1, 1, 220);        // THE FAR SIDE
    const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x5a7a3a, 1.55); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.7); scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['mw-gnome', 'kenney-impact/impactPlate_heavy_001.ogg'], ['mw-ram', 'kenney-impact/impactMetal_heavy_002.ogg'], ['mw-can', 'kenney-jingles/jingles_PIZZI04.ogg'], ['mw-buzz', 'kenney-jingles/jingles_HIT06.ogg']]) ctx.sound(nm, f);
    const S = (nm, alt, v = 0.8) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, v);
    const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
    const Z = new THREE.Matrix4().makeScale(0, 0, 0);
    // a frame on the sphere: y up out of the ground, z along the heading
    const frame = (p, h, out) => { _u.crossVectors(p, h).normalize(); return out.makeBasis(_u, p, h); };
    const anyTan = p => { const t = Math.abs(p.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); return t.sub(p.clone().multiplyScalar(t.dot(p))).normalize(); };
    const onSphere = (o, p, h, lift = 0) => { o.position.copy(p).multiplyScalar(R + lift); o.quaternion.setFromRotationMatrix(frame(p, h, _m)); };
    const fib = i => { const y = 1 - 2 * (i + 0.5) / CELLS, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
    const randDir = () => { const y = rnd() * 2 - 1, a = rnd() * PI * 2, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };

    // ----- the sky: a soft gradient dome and two other tiny planets far off -----
    {
      const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(150, 32, 16)), keep(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vP; void main(){ float t = vP.y * 0.5 + 0.5; vec3 c = mix(vec3(1.0,0.84,0.62), vec3(0.42,0.72,0.98), smoothstep(0.15, 0.85, t)); float g = pow(max(0.0, dot(vP, normalize(vec3(-0.5,0.35,-0.8)))), 40.0); gl_FragColor = vec4(c + g * vec3(1.0,0.9,0.6), 1.0); }' })));
      dome.renderOrder = -10; scene.add(dome);
      const far = new THREE.Group();
      far.add(P(new THREE.SphereGeometry(5, 20, 14), 0xe08a5a, [80, 40, -95]), P(new THREE.TorusGeometry(8.5, 0.7, 4, 40), 0xf2d38a, [80, 40, -95], { r: [1.2, 0.3, 0], s: [1, 1, 0.2] }));
      far.add(P(new THREE.SphereGeometry(3, 16, 12), 0x9a8ae0, [85, -30, -80]), P(new THREE.SphereGeometry(1.2, 12, 8), 0xd8d8e8, [70, 40, 90]));
      bake(far, [], { shadows: false }); scene.add(far);
      // clouds all the way round, farther out than the camera ever is
      const sky = softPuffs(72, keep, { shade: 0xb4c6e6, fog: false, detail: 8 }); let q = 0;
      for (let k = 0; k < 12; k++) {
        const d = fib((k * 6500 / 12 + 270) | 0), t = anyTan(d), u = new THREE.Vector3().crossVectors(d, t), r = 46 + (k % 3) * 4;
        for (let j = 0; j < 6; j++) { const a = j * 1.26 + k, m = j ? 4.2 : 0, x = Math.cos(a) * m * 1.25, y = Math.sin(a) * m * 0.7; sky.set(q++, d.x * r + t.x * x + u.x * y, d.y * r + t.y * x + u.y * y, d.z * r + t.z * x + u.z * y, j ? 3.4 + (j % 3) * 0.7 : 5, 0xffffff, 1); }
      }
      sky.flush(); scene.add(sky.mesh); own.push(sky.mesh);
    }

    // ----- the planet: dirt under, then one InstancedMesh of grass tufts (tall, or cut short in the mower's colour) -----
    const ground = new THREE.Mesh(keep(new THREE.SphereGeometry(R - 0.01, 64, 40)), keep(new THREE.MeshLambertMaterial({ color: 0x3e6e2a }))); ground.renderOrder = -5; scene.add(ground); // (first, so the half of the grass behind the planet costs no pixels)
    const tuftGeo = keep((() => {
      const pos = [], col = [], tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(ca, ca, ca, cb, cb, cb, cc, cc, cc); };
      const hr = 0.2, y0 = 0.012; // (6500 of these, drawn twice, are most of what this game costs: the mat under the blades is four triangles, the blades four)
      const at = k => [Math.cos(k / 6 * PI * 2) * hr, y0, Math.sin(k / 6 * PI * 2) * hr]; tri(at(0), at(4), at(2), 0.74, 0.74, 0.74); for (let k = 0; k < 6; k += 2) tri(at(k), at(k + 2), at(k + 1), 0.74, 0.74, 0.74);
      for (let k = 0; k < 4; k++) { const a = k * 1.7 + 0.3, x = Math.cos(a) * 0.08, z = Math.sin(a) * 0.08, w = 0.06, h = 0.3 + (k % 2) * 0.1, tx = Math.cos(a + 1.57) * w, tz = Math.sin(a + 1.57) * w; tri([x - tx, 0, z - tz], [x + tx, 0, z + tz], [x * 1.4, h, z * 1.4], 0.55, 0.55, 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      // the blades should light like the ground, not like thin cards: point every normal straight up
      const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0); return g;
    })());
    const grass = new THREE.InstancedMesh(tuftGeo, keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), CELLS);
    grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grass.frustumCulled = false; scene.add(grass);
    const ao = new Float32Array(CELLS).fill(1), stripe = new Float32Array(CELLS).fill(1), bloom = new Int16Array(CELLS).fill(-1); // (the shade beside a tree or the house; the light and dark of a mowed lawn; which flower stands here)
    const cp = [], cq = [], ctw = [], ownr = new Int8Array(CELLS).fill(-1), tallC = [], buckets = new Map();
    const bkey = (x, y, z) => ((x + 32) * 64 + (y + 32)) * 64 + (z + 32);
    for (let i = 0; i < CELLS; i++) {
      const p = fib(i); cp.push(p); const h = anyTan(p).applyAxisAngle(p, rnd() * PI * 2); cq.push(new THREE.Quaternion().setFromRotationMatrix(frame(p, h, _m)));
      ctw.push(0.85 + rnd() * 0.35); tallC.push(new THREE.Color(TALL[(rnd() * TALL.length) | 0]).multiplyScalar(0.9 + rnd() * 0.2));
      const k = bkey(Math.floor(p.x * R / HS), Math.floor(p.y * R / HS), Math.floor(p.z * R / HS)); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i);
    }
    const setTuft = i => {
      const o = ownr[i];
      if (o === -2) { grass.setMatrixAt(i, Z); return; }
      _v.copy(cp[i]).multiplyScalar(R); o < 0 ? _s.set(1, ctw[i], 1) : _s.set(1.12, 0.09, 1.12); grass.setMatrixAt(i, _m.compose(_v, cq[i], _s));
      grass.setColorAt(i, _c.copy(o < 0 ? tallC[i] : F[o].cut).multiplyScalar(ao[i] * (o < 0 ? 1 : stripe[i])));
    };
    // every tuft within r (world units) of a point on the sphere
    function near(p, r, fn) {
      const c = Math.ceil(r / HS), bx = Math.floor(p.x * R / HS), by = Math.floor(p.y * R / HS), bz = Math.floor(p.z * R / HS), r2 = (r / R) ** 2;
      for (let x = bx - c; x <= bx + c; x++) for (let y = by - c; y <= by + c; y++) for (let z = bz - c; z <= bz + c; z++) {
        const b = buckets.get(bkey(x, y, z)); if (!b) continue;
        for (const i of b) if (cp[i].distanceToSquared(p) < r2) fn(i);
      }
    }

    // ----- the yard: a house, trees, a kiddie pool, a flamingo, a mailbox (all baked into one mesh), and gnomes that fly -----
    const solids = [], decor = new THREE.Group(); scene.add(decor);
    const taken = [new THREE.Vector3(0, 0, 1)];                      // the start, where the mowers line up
    const spot = (minA = 0.55) => { for (let k = 0; k < 200; k++) { const d = randDir(); if (taken.every((t, j) => t.angleTo(d) > (j ? minA : 0.75))) { // (nothing right in front of the start)
      taken.push(d); return d; } } return randDir(); };
    const put = (p, build, r, nm) => { const g = new THREE.Group(); build(g); onSphere(g, p, anyTan(p).applyAxisAngle(p, rnd() * PI * 2)); decor.add(g); if (r) solids.push({ n: nm, p, r }); };
    { const hp = new THREE.Vector3(0, 1, 0.12).normalize(); taken.push(hp);
      put(hp, g => {
        g.add(P(new THREE.BoxGeometry(2.2, 1.4, 1.8), 0xf3e6c8, [0, 0.7, 0]), P(new THREE.ConeGeometry(1.75, 1.0, 4), 0xc8433a, [0, 1.9, 0], { r: [0, PI / 4, 0], s: [1.05, 1, 0.86] }));
        g.add(P(new THREE.BoxGeometry(0.42, 0.75, 0.05), 0x6a3a22, [0.3, 0.38, 0.91]), P(new THREE.BoxGeometry(0.45, 0.4, 0.05), 0x8fd4ff, [-0.55, 0.85, 0.91]), P(new THREE.BoxGeometry(0.45, 0.4, 0.05), 0x8fd4ff, [0.62, 1.0, -0.91]));
        g.add(P(new THREE.BoxGeometry(0.28, 0.6, 0.28), 0x8a5a4a, [0.6, 2.2, -0.3]), P(new THREE.BoxGeometry(1.1, 0.06, 0.6), 0x9a9a9a, [0.3, 0.03, 1.25]));
        // the dog's house next door
        g.add(P(new THREE.BoxGeometry(0.6, 0.45, 0.6), 0xa0522d, [-1.55, 0.22, 0.6]), P(new THREE.ConeGeometry(0.5, 0.35, 4), 0x5a2a1a, [-1.55, 0.6, 0.6], { r: [0, PI / 4, 0] }), P(new THREE.BoxGeometry(0.24, 0.28, 0.02), 0x1a0f08, [-1.55, 0.16, 0.91]));
      }, 1.55, 'THE HOUSE');
      for (let k = 0; k < 5; k++) put(spot(), g => {
        const big = 0.8 + rnd() * 0.5; g.add(P(new THREE.CylinderGeometry(0.1, 0.14, 0.9 * big, 7), 0x6a4026, [0, 0.45 * big, 0]));
        for (let j = 0; j < 3; j++) g.add(P(new THREE.IcosahedronGeometry(0.5 * big * (1 - j * 0.15), 0), [0x3f8f3a, 0x4ea34a, 0x2f7a32][j], [(j - 1) * 0.25 * big, (1.05 + j * 0.3) * big, (j % 2 ? 0.15 : -0.1) * big]));
      }, 0.38, 'A TREE');
      put(spot(), g => { g.add(P(new THREE.CylinderGeometry(0.85, 0.85, 0.28, 24), 0x3aa8ff, [0, 0.14, 0]), P(new THREE.CylinderGeometry(0.72, 0.72, 0.29, 24), 0xa8e4ff, [0, 0.145, 0]), P(new THREE.TorusGeometry(0.2, 0.08, 6, 14), 0xffd23a, [0.2, 0.32, 0.1], { r: [PI / 2, 0, 0] })); }, 0.85, 'THE POOL');
      put(spot(), g => { g.add(P(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 4), 0x222222, [0, 0.25, 0]), P(new THREE.SphereGeometry(0.14, 10, 8), 0xff6fb5, [0, 0.55, 0], { s: [1, 0.8, 1.5] }), P(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 5), 0xff6fb5, [0, 0.76, 0.12], { r: [-0.4, 0, 0] }), P(new THREE.SphereGeometry(0.06, 8, 6), 0xff6fb5, [0, 0.92, 0.18])); }, 0.18, 'THE FLAMINGO');
      put(spot(), g => { g.add(P(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 5), 0x6a4026, [0, 0.3, 0]), P(new THREE.BoxGeometry(0.18, 0.18, 0.34), 0x3a6ad8, [0, 0.66, 0]), P(new THREE.BoxGeometry(0.03, 0.14, 0.06), 0xd8433a, [0.1, 0.72, 0.05])); }, 0.16, 'THE MAILBOX');
      bake(decor, [], { shadows: false });
      for (const s of solids) { near(s.p, s.r + 0.08, i => { ownr[i] = -2; }); near(s.p, s.r + 0.55, i => { ao[i] = Math.min(ao[i], 0.62 + 0.38 * clamp((cp[i].distanceTo(s.p) * R - s.r) / 0.55, 0, 1)); }); }
    }
    // wild flowers in the tall grass: gone once the grass they stand in is cut
    const petals = keep((() => { // five petals round a yellow middle, flat, ten triangles
      const pos = [], col = [], at = k => { const a = k / 10 * PI * 2, q = k % 2 ? 0.07 : 0.17; return [Math.cos(a) * q, k % 2 ? 0 : 0.03, Math.sin(a) * q]; };
      for (let k = 0; k < 10; k++) { pos.push(0, 0.02, 0, ...at(k + 1), ...at(k)); col.push(1, 0.72, 0.1, 1, 1, 1, 1, 1, 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); return g;
    })());
    const FLOWERS = 170, flowers = new THREE.InstancedMesh(petals, keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), FLOWERS); flowers.frustumCulled = false; scene.add(flowers);
    for (let k = 0; k < FLOWERS; k++) {
      let i = (rnd() * CELLS) | 0; for (let j = 0; j < 20 && (ownr[i] === -2 || bloom[i] >= 0); j++) i = (rnd() * CELLS) | 0;
      if (ownr[i] === -2 || bloom[i] >= 0) { flowers.setMatrixAt(k, Z); flowers.setColorAt(k, _c.set(0xffffff)); continue; }
      bloom[i] = k; flowers.setMatrixAt(k, _m.compose(_v.copy(cp[i]).multiplyScalar(R + 0.4), cq[i], _s.set(1, 1, 1).multiplyScalar(0.8 + rnd() * 0.5))); flowers.setColorAt(k, _c.set([0xffffff, 0xffe14a, 0xff9ad0, 0xffffff][(rnd() * 4) | 0]));
    }
    const gnomeGeo = (() => { const g = new THREE.Group(); g.add(P(new THREE.CylinderGeometry(0.13, 0.16, 0.24, 8), 0x3a6ad8, [0, 0.12, 0]), P(new THREE.SphereGeometry(0.11, 10, 8), 0xf2c4a0, [0, 0.3, 0]), P(new THREE.ConeGeometry(0.12, 0.26, 8), 0xffffff, [0, 0.24, 0.06], { r: [0.5, 0, 0] }), P(new THREE.ConeGeometry(0.12, 0.3, 8), 0xd8433a, [0, 0.5, 0])); bake(g, [], { shadows: false }); const m = g.children[0]; return keep(m.geometry); })();
    const gnomeMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const gnomes = Array.from({ length: n > 4 ? 7 : 5 }, () => { const m = new THREE.Object3D(); m.scale.setScalar(1.8); return { m, p: spot(0.4), h: null, fly: 0, gone: 0, vel: new THREE.Vector3() }; });
    for (const g of gnomes) { g.h = anyTan(g.p); onSphere(g.m, g.p, g.h); }
    const gnomeI = new THREE.InstancedMesh(gnomeGeo, gnomeMat, gnomes.length); gnomeI.frustumCulled = false; gnomeI.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(gnomeI); // (one draw for all of them)
    const drawGnomes = () => { gnomes.forEach((g, k) => { if (g.m.visible) g.m.updateMatrix(); gnomeI.setMatrixAt(k, g.m.visible ? g.m.matrix : Z); }); gnomeI.instanceMatrix.needsUpdate = true; }; drawGnomes();
    // the gas can: BIG DECK for a while
    const can = new THREE.Group(); { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(0.34, 0.42, 0.2), 0xe23a2a, [0, 0.21, 0]), P(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 6), 0xffd23a, [0.12, 0.48, 0], { r: [0, 0, -0.6] }), P(new THREE.BoxGeometry(0.18, 0.05, 0.05), 0x222222, [-0.05, 0.47, 0])); bake(g, [], { shadows: false }); can.add(g); }
    const canRing = new THREE.Mesh(keep(new THREE.TorusGeometry(0.45, 0.04, 6, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14a }))); canRing.rotation.x = PI / 2; canRing.position.y = 0.05; can.add(canRing);
    can.visible = false; scene.add(can);
    const CAN = { on: false, p: new THREE.Vector3(), t: TEST ? 999 : 8 };

    // ----- the mowers, with everyone sat on one -----
    const mowerGeo = col => {
      const c = new THREE.Color(col), dk = c.clone().multiplyScalar(0.55), g = new THREE.Group();
      g.add(P(new THREE.CylinderGeometry(0.44, 0.46, 0.12, 18), dk, [0, 0.16, 0.05]), P(new THREE.BoxGeometry(0.5, 0.22, 0.66), c, [0, 0.31, 0]), P(new THREE.BoxGeometry(0.46, 0.2, 0.3), c, [0, 0.36, 0.36]), P(new THREE.BoxGeometry(0.3, 0.1, 0.03), 0x222222, [0, 0.34, 0.52]));
      g.add(P(new THREE.BoxGeometry(0.36, 0.07, 0.28), 0x1e1e1e, [0, 0.45, -0.14]), P(new THREE.BoxGeometry(0.36, 0.3, 0.06), 0x1e1e1e, [0, 0.6, -0.28]));
      g.add(P(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 5), 0x333333, [0, 0.55, 0.2], { r: [-0.5, 0, 0] }), P(new THREE.TorusGeometry(0.1, 0.02, 5, 14), 0x222222, [0, 0.69, 0.14], { r: [-1.0, 0, 0] }));
      for (const s of [-1, 1]) g.add(P(new THREE.CylinderGeometry(0.17, 0.17, 0.11, 12), 0x1a1a1a, [s * 0.29, 0.17, -0.22], { r: [0, 0, PI / 2] }), P(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 10), 0x1a1a1a, [s * 0.27, 0.11, 0.33], { r: [0, 0, PI / 2] }));
      g.add(P(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6), 0x888888, [0.18, 0.5, 0.4]), P(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), 0xdddddd, [-0.12, 0.47, 0.42]));
      bake(g, [], { shadows: false }); return g;
    };
    const F = players.map((seat, i) => {
      const col = ctx.color(seat), mower = new THREE.Group(), body = mowerGeo(col); mower.add(body); scene.add(mower);
      const ch = ctx.makeChar(seat.spec, { shadows: false }); ch.root.scale.setScalar(0.42); ch.root.position.set(0, 0.47, -0.12); ch.st.move = 'drive'; mower.add(ch.root);
      const tag = ctx.nameTag(seat.name, col, { scale: 1.1 }); tag.position.y = 1.35; mower.add(tag); tag.userData.mwS = tag.scale.clone();
      const a = i / n * PI * 2, p = new THREE.Vector3(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 1).normalize(), h = new THREE.Vector3(Math.cos(a), Math.sin(a), 0); h.sub(p.clone().multiplyScalar(h.dot(p))).normalize();
      return { seat, i, mower, body, ch, tag, col, cut: new THREE.Color(col).lerp(LAWN, 0.3), p, h, v: 0, steer: 0, wall: new THREE.Vector3(), wallT: 0, turbo: 0, turboCD: TEST ? 0 : 1, stall: false, pulls: 0, stallT: 0, safe: TEST ? 0 : SAFE_START, far: false, tw: 0, tw0: 0, twA: 0, twK: 1, sa: 0, held: false, shove: new THREE.Vector3(), shoveV: 0, spin: 0, sc: 1.6, tagWas: new THREE.Vector3(), tagC: 0.5, big: 0,
        cells: 0, best: 0, stalls: 0, rams: 0, stolen: 0, lost: 0, gnomesHit: 0, bites: 0, take: 0, pinch: {}, shown: '', msg: '', botT: rnd(), aim: null, botTurbo: 0, botPull: 0 };
    });

    // the neighbour's dog: out after DOG_AT seconds, chases the leader, bites, naps
    const dog = { m: new THREE.Group(), p: new THREE.Vector3(), h: new THREE.Vector3(), out: false, nap: 0, tgt: null, run: 0, bark: 0, round: 0, roundT: 0 };
    { const g = new THREE.Group(); g.add(P(new THREE.CapsuleGeometry(0.13, 0.32, 4, 8), 0xb07a44, [0, 0.27, 0], { r: [PI / 2, 0, 0] }), P(new THREE.SphereGeometry(0.13, 10, 8), 0xb07a44, [0, 0.42, 0.26]), P(new THREE.BoxGeometry(0.1, 0.08, 0.12), 0x8a5a2a, [0, 0.39, 0.38]), P(new THREE.SphereGeometry(0.03, 6, 4), 0x111111, [0, 0.42, 0.45]));
      for (const s of [-1, 1]) g.add(P(new THREE.BoxGeometry(0.05, 0.14, 0.08), 0x5a3a1a, [s * 0.11, 0.48, 0.22], { r: [0, 0, s * 0.4] }), P(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 5), 0xb07a44, [s * 0.08, 0.1, 0.16]), P(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 5), 0xb07a44, [s * 0.08, 0.1, -0.16]));
      g.add(P(new THREE.CylinderGeometry(0.02, 0.03, 0.2, 5), 0xb07a44, [0, 0.38, -0.27], { r: [-0.8, 0, 0] }), P(new THREE.TorusGeometry(0.1, 0.025, 5, 12), 0xd8433a, [0, 0.38, 0.17], { r: [PI / 2 - 0.3, 0, 0] }));
      bake(g, [], { shadows: false }); g.scale.setScalar(1.8); dog.m.add(g); const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.62, 0.045, 5, 28)), keep(new THREE.MeshBasicMaterial({ color: 0xff4a3a }))); ring.rotation.x = PI / 2; ring.position.y = 0.22; dog.m.add(ring); dog.ring = ring; dog.m.visible = false; scene.add(dog.m); dog.body = g; }
    // the leader's crown: over the name, upright in the picture
    const crown = new THREE.Group(); { const g = new THREE.Group(); g.add(P(new THREE.CylinderGeometry(0.2, 0.17, 0.14, 10, 1, true), 0xffd23a, [0, 0, 0])); for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; g.add(P(new THREE.ConeGeometry(0.05, 0.13, 5), 0xffd23a, [Math.cos(a) * 0.18, 0.12, Math.sin(a) * 0.18])); } bake(g, [], { shadows: false }); crown.add(g); }
    crown.visible = false; scene.add(crown);
    // grass clippings and engine smoke: one Points cloud
    const BITS = 360, bpos = new Float32Array(BITS * 3), bcol = new Float32Array(BITS * 3), bits = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 9 })); let bitI = 0;
    const bgeo = keep(new THREE.BufferGeometry()); bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3).setUsage(THREE.DynamicDrawUsage)); bgeo.setAttribute('color', new THREE.BufferAttribute(bcol, 3).setUsage(THREE.DynamicDrawUsage));
    const clip = new THREE.Points(bgeo, keep(new THREE.PointsMaterial({ size: 0.11, vertexColors: true }))); clip.frustumCulled = false; scene.add(clip);
    const spray = (p, h, color, k, up = 1.6, spread = 1.4) => {
      for (let j = 0; j < k; j++) {
        const b = bits[bitI++ % BITS]; b.t = 0; b.life = 0.6 + rnd() * 0.5;
        _v.copy(p).multiplyScalar(R + 0.2).addScaledVector(h, -0.45); b.x = _v.x; b.y = _v.y; b.z = _v.z;
        _w.crossVectors(p, h); const s = (rnd() - 0.5) * spread; b.vx = p.x * up + h.x * -0.8 + _w.x * s; b.vy = p.y * up + h.y * -0.8 + _w.y * s; b.vz = p.z * up + h.z * -0.8 + _w.z * s;
        _c.copy(color); bcol[(bitI - 1) % BITS * 3] = _c.r; bcol[(bitI - 1) % BITS * 3 + 1] = _c.g; bcol[(bitI - 1) % BITS * 3 + 2] = _c.b;
      }
    };
    const GREENC = new THREE.Color(0x6cc84a), SMOKE = new THREE.Color(0x777777), FIRE = new THREE.Color(0xffa02a), SPARK = new THREE.Color(0xfff0a0), HAT = new THREE.Color(0xd8433a);

    for (let i = 0; i < CELLS; i++) setTuft(i);
    grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true;
    let dirty = false;

    // ----- HUD: a suburban look: a wooden YARD OF THE MONTH sign, a striped lawn clock, a lawn bar, THE FAR SIDE mirror -----
    hud.innerHTML = `<div class="mw-sign"><small>YARD OF THE MONTH</small><b>—</b><i></i></div><div class="mw-clock"><b>1:30</b><small>TILL DAD'S HOME</small></div>
      <div class="mw-say"></div><div class="mw-bar"><div class="mw-fill"></div><div class="mw-names"></div></div><div class="mw-mirror"><small>THE FAR SIDE</small></div><div class="mw-board"></div>`;
    const $ = s => hud.querySelector(s);
    const el = { lead: $('.mw-sign b'), clock: $('.mw-clock b'), clockO: $('.mw-clock'), say: $('.mw-say'), fill: $('.mw-fill'), names: $('.mw-names'), mirror: $('.mw-mirror'), board: $('.mw-board') };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    let sayT = 0, sayP = 0, clockS = ''; const say = (t, hot, pri = 0) => { if (sayT > 0 && pri < sayP) return; sayP = pri; el.say.textContent = t; el.say.className = 'mw-say pop' + (hot ? ' hot' : ''); void el.say.offsetWidth; sayT = 2.4; };
    const live = () => phase === 'live';
    const grassN = ownr.reduce((a, o) => a + (o === -2 ? 0 : 1), 0);
    const pct = f => Math.round(f.cells / grassN * 100);
    let barT = 0;
    // one piece of the bar and one name each, made once: the pieces grow and change places instead of being made again
    const barI = F.map(f => { const e = document.createElement('i'); e.style.setProperty('--pc', f.col); el.fill.appendChild(e); return e; });
    const barN = F.map(f => { const e = document.createElement('span'); e.style.setProperty('--pc', f.col); el.names.appendChild(e); return e; }), barS = F.map(() => '');
    let leadS = '';
    const paintBar = () => {
      const by = [...F].sort((a, b) => b.cells - a.cells);
      by.forEach((f, k) => {
        const w = (f.cells / grassN * 100).toFixed(2), first = k === 0 && f.cells > 0, key = k + ' ' + w; if (barS[f.i] === key) return; barS[f.i] = key;
        barI[f.i].style.width = w + '%'; barI[f.i].style.order = barN[f.i].style.order = k; barN[f.i].className = first ? 'top' : '';
        barN[f.i].innerHTML = `${first ? '♛ ' : ''}${esc(f.seat.name)} <em>${pct(f)}%</em>`;
      });
      const top = by[0], ls = top && top.cells ? `<span style="color:${top.col}">${esc(top.seat.name)}</span>` : 'NOBODY YET'; if (ls !== leadS) el.lead.innerHTML = leadS = ls;
    };

    // ----- phones -----
    const mainScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Point where you want to go', buttons: [{ label: 'TURBO', sub: f.turboCD > 0 ? 'wait…' : 'ready' }] }); f.shown = f.turboCD > 0 ? 'w' : 'r'; };
    const pullScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Your engine died', buttons: [{ label: 'PULL!', sub: `${Math.max(1, PULLS - f.pulls)} more` }] }); f.shown = 'p' + f.pulls; };
    const screenKey = f => f.stall ? 'p' + f.pulls : f.turboCD > 0 ? 'w' : 'r';

    let T = 0, phase = 'intro', pt = INTRO, tR = 0, lastBeep = 99, dogSaid = false;
    const camDir = new THREE.Vector3(0, 0.22, 1).normalize(), camUp = new THREE.Vector3(0, 1, 0); let lead = null;
    let W = innerWidth, H = innerHeight;

    const G = {
      scene, camera, done: false, results: [], headline: '', F, dog, gnomes, solids, can: CAN, grassN,
      get phase() { return phase; }, get tR() { return tR; }, get left() { return LIMIT - tR; },
      owner: i => ownr[i], cellCount: () => CELLS, counts: () => F.map(f => f.cells),
      // put mower i at a direction (x, y, z) heading (hx, hy, hz) (both made tangent and unit)
      place(i, x, y, z, hx = 0, hy = 1, hz = 0) { const f = F[i]; f.p.set(x, y, z).normalize(); f.h.set(hx, hy, hz); f.h.addScaledVector(f.p, -f.h.dot(f.p)); if (f.h.lengthSq() < 1e-6) f.h.copy(anyTan(f.p)); f.h.normalize(); f.v = 0; f.shoveV = 0; f.aim = null; f.far = f.p.dot(camDir) < 0; f.tw = f.tw0 = 0; },
      // paint every tuft within r of mower i's spot as owned by j (a quick lawn for the steal check)
      paint(i, j, r = 1.5) { near(F[i].p, r, k => give(k, F[j])); },
      stall: i => stallOut(F[i], null, 'test'), skip() { tR = LIMIT; }, dogOut: () => letDogOut(), spawnCan(i) { spawnCan(F[i].p.clone()); },
      gnomeAt(k, i, ahead = 1.2) { const f = F[i], g = gnomes[k]; g.p.copy(f.p).addScaledVector(f.h, ahead / R).normalize(); g.h = anyTan(g.p); g.fly = 0; g.gone = 0; g.m.visible = true; onSphere(g.m, g.p, g.h); },
      get back() { return back; }, get camDir() { return camDir; }, get camUp() { return camUp; }, layout: () => L,
      point: (i, x, y) => aimAt(F[i], x, y, new THREE.Vector3()).toArray(), // which way on the planet mower i's stick is pointing
      // a direction with nothing (house, tree, gnome) within 4 units and no mower within 3: for tests that need room
      // (a spot next to the mowers an earlier check left there let one of them reach the test's gnome first)
      openSpot() { for (const far of [3, 0]) for (let k = 0; k < 400; k++) { const d = randDir(); if (solids.every(s => s.p.distanceTo(d) * R > s.r + 4) && gnomes.every(g => g.p.distanceTo(d) * R > 4) && F.every(f => f.p.distanceTo(d) * R > far)) return [d.x, d.y, d.z]; } return [1, 0, 0]; },
    };

    // ----- the rules -----
    function give(i, f) {
      const o = ownr[i]; if (o === -2 || o === f.i) return 0;
      if (o >= 0) { const v = F[o]; v.cells--; v.lost++; f.stolen++; f.pinch[o] = (f.pinch[o] || 0) + 1; }
      ownr[i] = f.i; f.cells++; if (f.cells > f.best) f.best = f.cells;
      stripe[i] = 1 + 0.12 * clamp(f.h.y * 3, -1, 1); // (which way it was mowed: light one way, dark the other)
      if (bloom[i] >= 0) { flowers.setMatrixAt(bloom[i], Z); flowers.instanceMatrix.needsUpdate = true; bloom[i] = -1; }
      setTuft(i); dirty = true; grass.instanceMatrix.addUpdateRange(i * 16, 16); grass.instanceColor.addUpdateRange(i * 3, 3); // (only the tufts that changed go to the graphics card, not all 6500)
      return o >= 0 ? 2 : 1;
    }
    function mow(f) {
      let fresh = 0, stole = 0;
      near(f.p, DECK * (f.big > 0 ? BIG : 1), i => { const r = give(i, f); if (r === 1) fresh++; else if (r === 2) stole++; });
      if (fresh + stole && rnd() < 0.7) spray(f.p, f.h, stole > fresh ? f.cut : GREENC, Math.min(3, 1 + ((fresh + stole) >> 2)));
      for (const k in f.pinch) if (f.pinch[k] >= 45) { f.pinch[k] = 0; say(pickOf(SAY.steal(f.seat.name, F[k].seat.name)), true, 1); if (!F[k].seat.bot) ctx.vibrate(F[k].seat, 120); }
    }
    function stallOut(f, by, why) {
      if (f.stall || f.safe > 0) return false;
      f.stall = true; f.pulls = 0; f.stallT = 0; f.v = 0; f.turbo = 0; f.stalls++; f.take++;
      if (why === 'ram' && by) { by.rams++; f.shove.copy(by.h).addScaledVector(f.p, -by.h.dot(f.p)).normalize(); f.shoveV = SHOVE * (TEST ? 0.3 : 1); f.spin = _w.crossVectors(by.h, _v.subVectors(f.p, by.p)).dot(f.p) < 0 ? -5 : 5; spray(f.p, by.h, SPARK, 14, 3, 5); say(pickOf(SAY.ram(by.seat.name, f.seat.name)), true, 2); S('mw-ram', 'thud', 0.8); }
      else if (why === 'gnome') { f.gnomesHit++; say(pickOf(SAY.gnome(f.seat.name)), false, 1); S('mw-gnome', 'thud', 0.8); }
      else if (why === 'dog') { f.bites++; say(pickOf(SAY.dog(f.seat.name)), true, 2); ctx.tone({ type: 'square', f0: 420, f1: 300, dur: 0.12, vol: 0.06 }); ctx.tone({ type: 'square', f0: 440, f1: 320, dur: 0.12, vol: 0.06, at: 0.16 }); }
      ctx.tone({ type: 'sawtooth', f0: 180, f1: 40, dur: 0.5, vol: 0.05 });
      if (!f.seat.bot) { ctx.vibrate(f.seat, 300); ctx.status(f.seat, { msg: 'ENGINE DIED · PULL!' }); f.msg = ''; }
      pullScreen(f); return true;
    }
    function pull(f) {
      f.pulls++; ctx.tone({ type: 'sawtooth', f0: 70 + f.pulls * 25, f1: 140 + f.pulls * 30, dur: 0.18, vol: 0.05 });
      _v.copy(f.p); spray(f.p, f.h, SMOKE, 2, 1.2, 0.6);
      if (f.pulls >= PULLS) restart(f); else pullScreen(f);
    }
    function restart(f) { f.stall = false; f.safe = SAFE_T; f.pulls = 0; ctx.tone({ type: 'sawtooth', f0: 90, f1: 220, dur: 0.35, vol: 0.06 }); mainScreen(f); if (!f.seat.bot) ctx.vibrate(f.seat, 80); }
    function spawnCan(p) { CAN.on = true; CAN.p.copy(p || randFree()); can.visible = true; onSphere(can, CAN.p, anyTan(CAN.p)); }
    function randFree() { for (let k = 0; k < 60; k++) { const d = randDir(); if (solids.every(s => s.p.distanceTo(d) * R > s.r + 1) && F.every(f => f.p.distanceTo(d) * R > 2.5)) return d; } return randDir(); }
    function letDogOut() {
      if (dog.out) return; dog.out = true; dog.m.visible = true; dog.nap = 0;
      const hs = solids[0]; dog.p.copy(hs.p).addScaledVector(anyTan(hs.p), (hs.r + 0.5) / R).normalize(); dog.h.copy(anyTan(dog.p));
      const top = F.reduce((a, b) => b.cells > a.cells ? b : a, F[0]); say(`THE DOG GOT OUT. RUN, ${top.seat.name}!`, true, 3);
      for (let k = 0; k < 3; k++) ctx.tone({ type: 'square', f0: 480, f1: 340, dur: 0.1, vol: 0.06, at: k * 0.18 });
    }
    // move a thing along the sphere: heading h, speed v (world units a second)
    function slide(p, h, v, dt) {
      if (!v) return; _u.crossVectors(p, h).normalize(); _q.setFromAxisAngle(_u, v * dt / R); p.applyQuaternion(_q).normalize(); h.applyQuaternion(_q);
      h.addScaledVector(p, -h.dot(p)).normalize();
    }
    // keep a thing r (world units) away from point o; answers true if it had to push
    function pushOff(p, h, o, r) {
      const d = p.distanceTo(o) * R; if (d >= r || d < 1e-5) return false;
      _v.subVectors(p, o).normalize(); p.addScaledVector(_v, (r - d) / R).normalize(); h.addScaledVector(p, -h.dot(p)).normalize(); return true;
    }
    // where a stick points, for a mower anywhere on the planet: the right and up of the picture it is in (the planet, or THE
    // FAR SIDE's mirror once it is round the back), carried over the curve from the middle of that picture to the mower.
    // Out at the sides the two pictures agree. Over the top or the bottom they don't (up in one is down in the other), so a
    // mower that changes pictures with its stick held keeps going the way it went (f.tw, the angle between the two), and
    // the stick goes by the new picture as soon as it is let go or moved somewhere else.
    const _r = new THREE.Vector3(), _t = new THREE.Quaternion(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
    const aimIn = (far, f, x, y, out) => { _d.copy(camDir); if (far) _d.negate(); _r.crossVectors(camUp, _d).normalize(); _t.setFromUnitVectors(_d, f.p); out.copy(_r).multiplyScalar(x).addScaledVector(camUp, y).applyQuaternion(_t); return out.addScaledVector(f.p, -out.dot(f.p)).normalize(); };
    const aimAt = (f, x, y, out) => { aimIn(f.far, f, x, y, out); return f.tw ? out.applyAxisAngle(f.p, f.tw) : out; };
    function pictureOf(f) { // which of the two pictures a mower is in; keeps f.far and f.tw
      const d = f.p.dot(camDir); if (f.far ? d < 0.1 : d > -0.1) return;
      if (f.held) { aimAt(f, 0, 1, _a); aimIn(!f.far, f, 0, 1, _b); f.tw = f.tw0 = Math.atan2(_w.crossVectors(_b, _a).dot(f.p), _b.dot(_a)); f.twA = f.sa; f.twK = 1; }
      f.far = !f.far;
    }
    function untwist(f, x, y, tilt) {
      f.held = tilt > 0.12; if (!f.held) { f.tw = f.tw0 = 0; return; }
      f.sa = Math.atan2(y, x); if (!f.tw0) return;
      const off = Math.abs(Math.atan2(Math.sin(f.sa - f.twA), Math.cos(f.sa - f.twA))); f.twK = Math.min(f.twK, clamp(1 - (off - 0.3) / 0.7, 0, 1)); f.tw = f.tw0 * f.twK; if (!f.twK) f.tw0 = 0;
    }
    const want = new THREE.Vector3();
    function swing(f, x, y) { // how far round (radians, right is +) the mower has to come to face where its stick points
      aimAt(f, x, y, want);
      if (f.wallT > 0) { const into = want.dot(f.wall); if (into < 0) { want.addScaledVector(f.wall, -into); if (want.lengthSq() < 0.03) want.crossVectors(f.p, f.wall).multiplyScalar(_w.crossVectors(f.p, f.wall).dot(f.h) < 0 ? -1 : 1); want.normalize(); } } // up against the house or a tree: go round it
      const a = Math.atan2(-_w.crossVectors(f.h, want).dot(f.p), f.h.dot(want)); return Math.abs(a) > 2.7 && Math.abs(f.steer) > 0.1 ? Math.abs(a) * Math.sign(f.steer) : a; // (turning right round: finish the way it started)
    }
    // steer toward a direction on the sphere: answers -1..1 like a stick's x (right is +)
    const steerTo = (p, h, t) => { _v.copy(t).addScaledVector(p, -t.dot(p)); if (_v.lengthSq() < 1e-8) return 0; _v.normalize(); const s = _w.crossVectors(h, _v).dot(p), c = h.dot(_v); return clamp(-(c < 0 ? Math.sign(s || 1) : s * 3), -1, 1); };

    // ----- bots: go for the best grass in reach (tall, or the leader's stripes), dodge gnomes, ram whoever is in front -----
    const blocks = [...solids, ...gnomes]; for (const g of gnomes) g.r = 0.2;
    function bot(f, dt) {
      if (f.stall) { f.botPull -= dt; if (f.botPull <= 0) { f.botPull = 0.2 + rnd() * 0.35; return { x: 0, y: 0, b: true }; } return { x: 0, y: 0, b: false }; }
      f.botT -= dt;
      if (f.botT <= 0 || !f.aim) {
        f.botT = 0.5 + rnd() * 0.5; const lead = F.reduce((a, b) => b.cells > a.cells ? b : a, F[0]); let best = null, bs = -1;
        for (let k = 0; k < 40; k++) {
          const i = (rnd() * CELLS) | 0, o = ownr[i]; if (o === -2 || o === f.i) continue;
          const d = cp[i].distanceTo(f.p) * R, ahead = _v.subVectors(cp[i], f.p).normalize().dot(f.h), val = (o < 0 ? 1 : 1.25 + (F[o] === lead ? 0.5 : 0)) * (ahead > 0 ? 1 : 0.55);
          const s = val / (1 + d * 0.35); if (s > bs) { bs = s; best = cp[i]; }
        }
        if (best) f.aim = best.clone();
      }
      let x = f.aim ? steerTo(f.p, f.h, f.aim) : 0;
      // something in the way? swerve
      _v.copy(f.p).addScaledVector(f.h, 1.3 / R).normalize();
      for (const s of blocks) {
        if (s.fly || s.gone) continue;
        if (_v.distanceTo(s.p) * R < s.r + 0.75) { const side = _w.crossVectors(f.h, _u.subVectors(s.p, f.p)).dot(f.p); x = side > 0 ? 1 : -1; break; }
      }
      if (dog.out && !dog.nap && dog.tgt === f && dog.p.distanceTo(f.p) * R < 3) x = steerTo(f.p, f.h, _u.copy(f.p).multiplyScalar(2).sub(dog.p).normalize());
      let b = false; f.botTurbo -= dt;
      if (f.turboCD <= 0 && f.botTurbo <= 0) for (const o of F) { if (o === f || o.stall) continue; const d = o.p.distanceTo(f.p) * R; if (d < 2.6 && _u.subVectors(o.p, f.p).normalize().dot(f.h) > 0.92) { b = rnd() < 0.6; f.botTurbo = 1.5; break; } }
      return { x, y: 0.55, b };
    }

    // ----- the two pictures: the planet turned toward where the crowd is, and THE FAR SIDE in the mirror beside it -----
    let L = null;
    function layout() { // the planet's picture (cx, cy, size) and the mirror (x, y, s), side by side in whatever window there is
      const m = W * 0.02, s = Math.round(Math.min(H * 0.68, W * 0.385)), size = Math.min(H, W - s - 3 * m), slack = Math.max(0, (W - size - s - 3 * m) / 2);
      L = { cx: slack + m + size / 2, cy: H * 0.487, size, x: Math.round(W - slack - m - s), y: Math.round(H * 0.175), s };
      camera.aspect = W / H; camera.setViewOffset(W, H, W / 2 - L.cx, H / 2 - L.cy, W, H);
      Object.assign(el.mirror.style, { left: L.x + 'px', top: L.y + 'px', width: s + 'px', height: s + 'px' });
      Object.assign(el.say.style, { left: L.x + 'px', width: s + 'px', height: Math.round(L.y * 0.76) + 'px' });
      Object.assign(el.board.style, { left: L.x + s / 2 + 'px', top: L.y + s * 0.12 + 'px' });
    }
    function light(d) { // the sun over the shoulder of whoever looks along -d, up and to the left; the sky's light from above in the picture
      _u.crossVectors(camUp, d); sun.position.copy(d).multiplyScalar(20).addScaledVector(camUp, 14).addScaledVector(_u, -10); hemi.position.copy(camUp).add(d).normalize();
    }
    // everyone stands in the picture that has their name, the one they steer by; at the edge they show in the other one too,
    // and sink behind its horizon as they go (a mower drawn twice is a rider's worth of draw calls)
    function cast(far) {
      const k = far ? -1 : 1;
      for (const f of F) { const mine = f.far === far, up = mine ? 1 : clamp((f.p.dot(camDir) * k + 0.2) / 0.1, 0, 1); f.mower.visible = up > 0; if (up) f.mower.scale.setScalar(f.sc * up); f.tag.visible = mine; }
      crown.visible = !!lead && lead.far === far;
    }
    function fitCam(dt) {
      if (phase === 'over') camDir.applyAxisAngle(camUp, dt * 0.6); // the whole lawn goes by while the winner is named
      else {
        // it follows the people more than the bots and the phones that are gone
        let sum = 0; _v.set(0, 0, 0); for (const f of F) { const w = f.seat.bot || !f.seat.on ? 0.25 : 1; sum += w; _v.addScaledVector(f.p, w); }
        const len = _v.length() / sum, together = clamp(len * 2, 0.15, 1); // a crowd spread all round the planet has no middle to speak of: the picture turns slowly then, so the sticks keep their directions
        if (len > 0.1) { _v.normalize(); camDir.lerp(_v, Math.min(1, dt * (phase === 'intro' ? 4 : 0.8 * together))).normalize(); }
      }
      camUp.addScaledVector(camDir, -camUp.dot(camDir)).normalize();
      camera.position.copy(camDir).multiplyScalar(10.3 / Math.tan(19 * PI / 180) * H / L.size); camera.up.copy(camUp); camera.lookAt(0, 0, 0);
      back.position.copy(camDir).multiplyScalar(-25); back.up.copy(camUp); back.lookAt(0, 0, 0);
    }
    // names in the mirror: a little bigger than life, and stacked where they would lie on one another (the shell does it for the planet's picture)
    const rows = [], TS = 1.35;
    function mirrorTags() {
      rows.length = 0; back.updateMatrixWorld();
      for (const f of F) {
        if (!f.tag.visible) continue; f.tagWas.copy(f.tag.scale); f.tagC = f.tag.center.y; f.tag.scale.copy(f.tag.userData.mwS).multiplyScalar(TS);
        f.mower.updateMatrixWorld(); f.tag.getWorldPosition(_v).project(back); rows.push({ f, x: _v.x, y: _v.y });
      }
      rows.sort((a, b) => a.y - b.y); const h = 0.085, w = 0.3; // (in half pictures, about what a name takes)
      for (let i = 0; i < rows.length; i++) { const a = rows[i]; let n = 0; for (; n < 5; n++) if (!rows.some((b, j) => j < i && Math.abs(b.x - a.x) < w && Math.abs(b.at - a.y - n * h) < h)) break; a.at = a.y + n * h; a.f.tag.center.y = 0.5 - n * 0.62; }
    }
    // the mirror: drawn after the main picture into its square
    let inMirror = false; const _cc = new THREE.Color();
    scene.onAfterRender = r => {
      if (inMirror) return; inMirror = true;
      const ac = r.autoClear, ar = r.info.autoReset, cc = r.getClearColor(_cc), ca = r.getClearAlpha();
      try {
        const { x, y, s } = L;
        r.autoClear = false; r.info.autoReset = false; r.setScissorTest(true); r.setViewport(x, H - y - s, s, s); r.setScissor(x, H - y - s, s, s); r.setClearColor(0x6aa8e0, 1); r.clear();
        cast(true); light(_d.copy(camDir).negate()); mirrorTags();
        grass.geometry.setDrawRange(0, 21); r.render(scene, back); // (three blades a tuft are plenty in the smaller picture)
      } catch (e) { console.warn('[mower] mirror', e); }
      grass.geometry.setDrawRange(0, Infinity); for (const q of rows) { q.f.tag.scale.copy(q.f.tagWas); q.f.tag.center.y = q.f.tagC; } rows.length = 0;
      cast(false); light(camDir);
      r.setScissorTest(false); r.setViewport(0, 0, W, H); r.autoClear = ac; r.info.autoReset = ar; r.setClearColor(cc, ca);
      inMirror = false;
    };

    // ----- the end -----
    function endGame() {
      phase = 'over'; pt = TEST ? 1.4 : 5; sayT = 0; S('mw-buzz', 'ding', 0.9); ctx.tone({ type: 'square', f0: 220, f1: 220, dur: 0.9, vol: 0.08 });
      const by = [...F].sort((a, b) => b.cells - a.cells), top = by[0];
      ctx.banner(top.cells ? `${top.seat.name} GETS THE CAR` : 'NOBODY MOWED', `${pct(top)}% of the lawn`, pt);
      el.board.innerHTML = `<b>LAWN OF THE MONTH</b>${by.map((f, k) => `<p style="--pc:${f.col}"><span>${k + 1}. ${esc(f.seat.name)}</span><em>${pct(f)}%</em></p>`).join('')}`; el.board.className = 'mw-board on';
      for (const f of F) { f.ch.st.move = f === top ? 'cheer' : 'drive'; ctx.screen(f.seat, { kind: 'wait', title: f === top ? 'You get the car' : `${pct(f)}% of the lawn`, body: f === top ? 'Dad is so proud. Hand out 2.' : f.stalls ? `Your engine died ${f.stalls}×. Drink up.` : 'Not your weekend.' }); }
      paintBar();
    }
    function finish() {
      const by = [...F].sort((a, b) => b.cells - a.cells), best = by[0].cells, top = F.filter(f => f.cells === best && best > 0), worst = by[by.length - 1].cells;
      G.results = F.map(f => {
        const last = n > 1 && f.cells === worst && !top.includes(f);
        return { id: f.seat.uid, take: Math.min(5, Math.min(3, f.stalls) + (last ? 2 : 0)), give: top.includes(f) ? 2 : 0, win: top.includes(f),
          note: [`${pct(f)}% of the lawn`, f.stolen > 40 ? `stole ${Math.round(f.stolen / grassN * 100)}%` : '', f.rams ? `rammed ${f.rams}` : '', f.gnomesHit ? `hit ${f.gnomesHit} gnome${f.gnomesHit > 1 ? 's' : ''}` : '', f.bites ? 'bit by the dog' : '', last ? 'last' : ''].filter(Boolean).join(' · ') };
      });
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'share' : 'gets'} the car` : 'The grass wins';
      G.done = true;
    }

    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) { el.say.classList.remove('pop'); sayP = 0; }
      if (phase === 'intro' && pt <= 0) { phase = 'live'; ctx.banner('MOW!', '', TEST ? 0.4 : 1); for (const f of F) mainScreen(f); ctx.tone({ type: 'sawtooth', f0: 80, f1: 200, dur: 0.6, vol: 0.06 }); }
      else if (phase === 'over') { if (pt <= 0 && !G.done) finish(); }
      if (live()) {
        tR += dt;
        const left = LIMIT - tR; if (left <= 10 && left > 0 && Math.ceil(left) !== lastBeep) { if (lastBeep > 10) hud.classList.add('mw-hot'); lastBeep = Math.ceil(left); ctx.tone({ type: 'triangle', f0: 1318, f1: 1318, dur: 0.08, vol: 0.05 }); }
        if (tR >= DOG_AT && !dog.out) letDogOut();
        if (!CAN.on && (CAN.t -= dt) <= 0) { CAN.t = CAN_EVERY; spawnCan(); }
        if (tR >= LIMIT) { hud.classList.remove('mw-hot'); endGame(); }
      }
      const going = live();
      // ----- the mowers -----
      for (const f of F) {
        f.turbo = Math.max(0, f.turbo - dt); f.turboCD = Math.max(0, f.turboCD - dt); f.safe = Math.max(0, f.safe - dt); f.big = Math.max(0, f.big - dt);
        let sx = 0, sy = 0, b = false;
        if (going) { if (f.seat.bot) { const k = bot(f, dt); sx = k.x; sy = k.y; b = k.b; } else { const k = ctx.ctl(f.seat); sx = k.x; sy = k.y; b = k.pressed(0); } }
        if (f.stall) {
          f.stallT += dt; f.v = 0; f.held = false; f.tw = f.tw0 = 0;
          if (f.shoveV > 0.1) { slide(f.p, f.shove, f.shoveV, dt); f.h.applyAxisAngle(f.p, f.spin * f.shoveV / SHOVE * dt); f.h.addScaledVector(f.p, -f.h.dot(f.p)).normalize(); f.shoveV *= Math.exp(-dt * 4); } // sent flying by whoever rammed it
          if (b) pull(f); else if (f.stallT > AUTO_PULL) restart(f);
          if (rnd() < dt * 4) spray(f.p, f.h, SMOKE, 1, 0.9, 0.3);
        } else if (going) {
          if (b && f.turboCD <= 0) { f.turbo = TURBO_T; f.turboCD = TURBO_CD; ctx.tone({ type: 'sawtooth', f0: 120, f1: 320, dur: 0.4, vol: 0.05 }); }
          const tilt = Math.min(1, Math.hypot(sx, sy)); let go = CRUISE, turn = 0, rate = TURN; f.wallT -= dt; if (!f.seat.bot) untwist(f, sx, sy, tilt);
          if (f.seat.bot) { turn = clamp(sx, -1, 1); go += (FAST - CRUISE) * sy; }
          else if (tilt > 0.12) { const a = swing(f, sx, sy); rate = SWING * (0.5 + 0.5 * tilt); turn = clamp(a * 5 / rate, -1, 1); go = (CRUISE + (FAST - CRUISE) * tilt) * (1 - 0.45 * clamp((Math.abs(a) - 0.5) / 2, 0, 1)); } // it slows down to come right round
          if (f.turbo > 0) go = TURBO_V;
          f.v += (go - f.v) * Math.min(1, dt * (f.turbo > 0 ? 8 : ACC));
          f.steer += (turn - f.steer) * Math.min(1, dt * 14);
          f.h.applyAxisAngle(f.p, -f.steer * rate * dt * (f.turbo > 0 ? 0.6 : 1));
          slide(f.p, f.h, f.v, dt); pictureOf(f);
          if (f.turbo > 0 && rnd() < dt * 50) spray(f.p, f.h, FIRE, 1, 0.6, 0.8);
          mow(f);
        } else f.v *= Math.exp(-dt * 3);
        // the yard is solid; gnomes are not, but they kill your engine
        for (const s of solids) if (pushOff(f.p, f.h, s.p, s.r + MOW_R)) { f.wall.subVectors(f.p, s.p); f.wall.addScaledVector(f.p, -f.wall.dot(f.p)).normalize(); f.wallT = 0.15; }
        if (going) for (const g of gnomes) if (!g.fly && !g.gone && g.p.distanceTo(f.p) * R < 0.26 + MOW_R) { g.fly = 0.01; g.vel.copy(g.p).multiplyScalar(5).addScaledVector(f.h, 4 + f.v); spray(g.p, f.h, HAT, 6, 2, 2); stallOut(f, null, 'gnome') || (f.v *= 0.4); }
        if (going && CAN.on && CAN.p.distanceTo(f.p) * R < 0.75) { CAN.on = false; can.visible = false; f.big = BIG_T; say(pickOf(SAY.can(f.seat.name)), false, 1); S('mw-can', 'ding', 0.7); if (!f.seat.bot) ctx.vibrate(f.seat, 120); }
        if (going && f.shown !== screenKey(f)) f.stall ? pullScreen(f) : mainScreen(f);
      }
      // mowers bump; a turbo into someone kills their engine
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = F[i], b = F[j], d = a.p.distanceTo(b.p) * R; if (d >= MOW_R * 2 || d < 1e-5) continue;
        _v.subVectors(b.p, a.p).normalize();
        const aHit = a.turbo > 0 && a.h.dot(_v) > 0.4, bHit = b.turbo > 0 && b.h.dot(_v) < -0.4;
        if (going && aHit) stallOut(b, a, 'ram'); if (going && bHit) stallOut(a, b, 'ram');
        _v.subVectors(b.p, a.p).normalize(); const push = (MOW_R * 2 - d) / 2 / R; a.p.addScaledVector(_v, -push).normalize(); b.p.addScaledVector(_v, push).normalize();
        a.h.addScaledVector(a.p, -a.h.dot(a.p)).normalize(); b.h.addScaledVector(b.p, -b.h.dot(b.p)).normalize();
        if (aHit || bHit) { a.v *= 0.5; b.v *= 0.5; }
      }
      // ----- the dog -----
      if (dog.out) {
        dog.nap = Math.max(0, dog.nap - dt);
        const lead = F.filter(f => !f.stall).reduce((a, b) => !a || b.cells > a.cells ? b : a, null);
        dog.tgt = lead;
        let v = 0;
        if (going && dog.tgt && !dog.nap) { const x = steerTo(dog.p, dog.h, dog.tgt.p); dog.h.applyAxisAngle(dog.p, -x * 3.4 * dt); v = DOG_V; }
        if (dog.roundT > 0) { dog.roundT -= dt; dog.h.applyAxisAngle(dog.p, dog.round * 5 * dt); } // it goes round the house, not into it
        else if (going && !v) { dog.h.applyAxisAngle(dog.p, Math.sin(T * 0.7) * 1.2 * dt); v = 0.9; }
        slide(dog.p, dog.h, v, dt); dog.run = v;
        for (const s of solids) if (pushOff(dog.p, dog.h, s.p, s.r + 0.3) && _u.subVectors(s.p, dog.p).normalize().dot(dog.h) > 0.3) { if (dog.roundT <= 0) dog.round = _w.crossVectors(dog.h, _u).dot(dog.p) > 0 ? -1 : 1; dog.roundT = 0.25; }
        dog.ring.visible = !dog.nap; if (going && !dog.nap && dog.tgt && (dog.bark -= dt) <= 0 && dog.p.distanceTo(dog.tgt.p) * R < 4) { dog.bark = 1.3; ctx.tone({ type: 'square', f0: 460, f1: 330, dur: 0.09, vol: 0.04 }); }
        if (going && !dog.nap && dog.tgt && dog.p.distanceTo(dog.tgt.p) * R < MOW_R + 0.3) { if (stallOut(dog.tgt, null, 'dog')) dog.nap = DOG_NAP; }
        onSphere(dog.m, dog.p, dog.h); dog.body.position.y = v > 1 ? Math.abs(Math.sin(T * 14)) * 0.08 : 0; dog.body.rotation.z = v > 1 ? Math.sin(T * 14) * 0.08 : 0;
      }
      // ----- gnomes fly off and come back -----
      for (const g of gnomes) {
        if (g.fly > 0) { g.fly += dt; g.vel.addScaledVector(g.m.position, -9 * dt / R); g.m.position.addScaledVector(g.vel, dt); g.m.rotation.x += dt * 9; g.m.rotation.z += dt * 6; if (g.fly > 1.6) { g.fly = 0; g.gone = GNOME_BACK; g.m.visible = false; } }
        else if (g.gone > 0) { g.gone -= dt; if (g.gone <= 0) { g.p.copy(randFree()); g.h = anyTan(g.p); g.m.visible = true; onSphere(g.m, g.p, g.h); } }
      }
      drawGnomes();
      // ----- draw the mowers -----
      lead = null; for (const f of F) if (f.cells > 0 && (!lead || f.cells > lead.cells)) lead = f;
      for (const f of F) {
        onSphere(f.mower, f.p, f.h, 0.01);
        f.sc += ((f.big > 0 ? 2.1 : 1.6) - f.sc) * Math.min(1, dt * 9);
        f.tag.position.copy(f.p).multiplyScalar(0.5).addScaledVector(camUp, 0.64).applyQuaternion(_q.copy(f.mower.quaternion).invert()); // (the name goes over the rider in the picture, never off its edge)
        f.body.rotation.z = f.stall ? Math.sin(T * 30) * 0.02 : f.v > 0.5 ? Math.sin(T * 40 + f.i) * 0.012 + f.steer * 0.07 : 0; f.body.position.y = f.v > 0.5 ? Math.abs(Math.sin(T * 23 + f.i)) * 0.015 : 0;
        f.ch.st.move = phase === 'over' ? f.ch.st.move : f.stall ? 'tug' : 'drive'; f.ch.st.steer = -f.steer; f.ch.update(T, dt);
      }
      if (lead) { crown.position.copy(lead.p).multiplyScalar(R + 0.5 * lead.sc).addScaledVector(camUp, 1.02 * lead.sc); crown.quaternion.setFromRotationMatrix(frame(camUp, _w.copy(lead.p).addScaledVector(camUp, -lead.p.dot(camUp) + 1e-3).addScaledVector(camDir, 1e-3), _m)); crown.scale.setScalar(2.1); }
      if (CAN.on) { onSphere(can, CAN.p, anyTan(CAN.p), 0.15 + Math.sin(T * 4) * 0.08); can.rotateY(T * 2.5); }
      // ----- clippings -----
      for (let k = 0; k < BITS; k++) {
        const b = bits[k]; if (b.t > b.life) { bpos[k * 3] = bpos[k * 3 + 1] = bpos[k * 3 + 2] = 0; continue; }
        b.t += dt; const r = Math.hypot(b.x, b.y, b.z) || 1, g = 7 * dt / r; b.vx -= b.x * g; b.vy -= b.y * g; b.vz -= b.z * g;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (Math.hypot(b.x, b.y, b.z) < R) b.t = 9;
        bpos[k * 3] = b.x; bpos[k * 3 + 1] = b.y; bpos[k * 3 + 2] = b.z;
      }
      bgeo.attributes.position.needsUpdate = true; bgeo.attributes.color.needsUpdate = true;
      if (dirty) { grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true; dirty = false; }
      // ----- HUD and phones -----
      if ((barT -= dt) <= 0) {
        barT = 0.25; paintBar();
        if (going) for (const f of F) { if (f.stall || f.seat.bot) continue; const msg = f.big > 0 ? `BIG DECK · ${pct(f)}% OF THE LAWN` : dog.tgt === f && dog.out && !dog.nap ? `THE DOG IS COMING · ${pct(f)}%` : `${f.far ? 'IN THE MIRROR · ' : ''}${pct(f)}% OF THE LAWN${f === lead ? ' · ♛' : ''}`; if (msg !== f.msg) { f.msg = msg; ctx.status(f.seat, { msg }); } }
      }
      const left = Math.max(0, Math.ceil(going ? LIMIT - tR : phase === 'over' ? 0 : LIMIT)); const cs = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (cs !== clockS) el.clock.textContent = clockS = cs; el.clockO.classList.toggle('hot', going && left <= 10);
      fitCam(dt); for (const f of F) if (f.seat.bot || !going || f.stall) f.far = f.p.dot(camDir) < (f.far ? 0.1 : -0.1);
      cast(false); light(camDir);
    };
    G.resize = (w, h) => { W = w || innerWidth; H = h || innerHeight; layout(); };
    G.dispose = () => {
      scene.onAfterRender = () => { };
      for (const f of F) { f.ch.dispose(); f.tag.material.map && f.tag.material.map.dispose(); f.tag.material.dispose(); }
      scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      grass.dispose(); flowers.dispose(); gnomeI.dispose(); for (const o of own) o.dispose && o.dispose();
    };
    W = ctx.canvas.clientWidth || innerWidth; H = ctx.canvas.clientHeight || innerHeight; layout();
    paintBar(); fitCam(1);
    for (const f of F) { onSphere(f.mower, f.p, f.h, 0.01); ctx.screen(f.seat, { kind: 'wait', title: 'Start your engines', body: 'Point the stick where you want to go. TURBO into people.' }); }
    cast(false); light(camDir);
    ctx.banner('MOWER', 'mow the most lawn before Dad gets home', TEST ? 0.8 : 2.8);
    return G;
  },
};
