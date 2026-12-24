// ---------- ORBIT: a tiny planet seen from space. One friend is the MOON; everyone else tries to be the last one standing on it ----------
// The moon flies round the planet (the stick) and drops meteors on whatever is under it: DROP is one big rock, SHOWER
// is a handful of small ones. A red ring marks where each one lands. One hit and you are knocked off the planet; the last
// one standing wins the round. The meteors leave glowing MOON ROCKS in their craters: four of them make a SHIELD, which
// takes one hit for you. Whoever is off the planet is not out of the game: they aim a small ring of their own and throw
// PEBBLES at whoever is left. When the clock runs out it is a FULL MOON: rocks rain on everybody, faster and faster, until
// one is left. Run over the horizon and the TV shows a pin at the edge of the planet.
// Everyone takes a turn as the moon (up to 3 rounds). No physics engine: everyone is a point on a sphere.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI, R = 9, MD = R + 7.2, RUN = 4.4, MOON_W = 0.66, FALL = 1.2, BLAST = 1.9, SBLAST = 1.2, DROP_CD = 1.25, SHOWER_CD = 7, FD = R + 13;
const DIVE_T = 0.3, DIVE_CD = 1.4, STUN = 0.8, SAFE = 1.8, PICK = 1, ROCK_LIFE = 16, MAXR = 48, MAXM = 28, CS = 1.12;
const SHIELD = 4, PEB_CD = 3.2, PEB_V = 9, RAIN0 = 0.9, RAIN1 = 0.2, RAIN_UP = 20, FAST = 0.45, CAP = 40, QUIET = 5, FLY = 2.4; // rocks a shield takes; a pebble's wait and its ring's speed; seconds between two rocks of the rain, at first and after RAIN_UP seconds; the longest a full moon lasts; a phone asleep this long is off the planet
const LAST_P = 3, MOON_P = 3; // points for the last one standing, and the most a moon can make in a round (one a friend)
const SAY = {
  hit: (m, n) => [`${m} KNOCKED ${n} INTO SPACE`, `${n} GOT MOONED`, `${n} HAS LEFT THE PLANET`, `${n} IS A SATELLITE NOW`, `${m} HAD ${n}'S NUMBER`],
  rain: n => [`${n} HAS LEFT THE PLANET`, `THE SKY FELL ON ${n}`, `${n} IS A SATELLITE NOW`],
  peb: (m, n) => [`${m} TOOK ${n} ALONG`, `REVENGE: ${m} GOT ${n}`, `${m} HIT ${n} FROM ORBIT`],
  pop: n => [`${n}'S SHIELD POPPED`, `THE SHIELD SAVED ${n}`],
  miss: ['MISSED', 'THAT WAS A FIELD', 'NOBODY HOME', 'THE MOON NEEDS GLASSES'],
  shield: n => [`${n} HAS A SHIELD`, `${n} IS ROCK SOLID`],
  full: ['FULL MOON: LAST ONE STANDING', 'THE WHOLE SKY IS COMING DOWN'],
};
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ----- sphere helpers: everything on the planet is a unit vector -----
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), YX = new THREE.Vector3(0, 1, 0), ZX = new THREE.Vector3(0, 0, 1);
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b))));
const tangent = (from, to, out) => { out.copy(to).addScaledVector(from, -from.dot(to)); const l = out.length(); if (l < 1e-5) { out.set(1, 0, 0).addScaledVector(from, -from.x); out.normalize(); } else out.multiplyScalar(1 / l); return out; };
const offsetOn = (p, dist, rnd, out) => { tangent(p, _b.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), _a); const a = rnd() * PI * 2; _s.crossVectors(p, _a); out.copy(p).multiplyScalar(Math.cos(dist / R)).addScaledVector(_a, Math.sin(dist / R) * Math.cos(a)).addScaledVector(_s, Math.sin(dist / R) * Math.sin(a)).normalize(); return out; };
const randDir = (rnd, out) => { const z = rnd() * 2 - 1, t = rnd() * PI * 2, r = Math.sqrt(1 - z * z); return out.set(r * Math.cos(t), z, r * Math.sin(t)); };
// stand an object on the planet at p, facing h (its +Z), its feet at height y
const standOn = (o, p, h, y = 0) => { _a.crossVectors(p, h).normalize(); _b.crossVectors(_a, p); _m4.makeBasis(_a, p, _b); o.quaternion.setFromRotationMatrix(_m4); o.position.copy(p).multiplyScalar(R + y); };

export default {
  id: 'orbit', title: 'ORBIT', color: '#FFD95A', phoneBg: '#090A1C', music: 'moonheist', musicVol: 0.4,
  tagline: 'One of you is the moon. The moon is throwing rocks.',
  tags: ['Tiny planet', 'Last one standing', '3 rounds'],
  story: 'Your whole neighbourhood fits on one tiny planet: four houses, a windmill and a barbecue. Tonight the moon has a face, and it has a friend\'s voice, and it is dropping rocks. One hit and you are off the planet. There is only room for one of you down there.',
  how: ['One friend is the MOON: the stick flies it round the planet, DROP throws one big meteor at the spot under it, SHOWER throws a handful.', 'Everyone else runs and DIVEs. A red ring shows where a meteor lands. One hit and you are off the planet: the LAST ONE STANDING wins the round.', 'Meteors leave glowing MOON ROCKS. Four of them make a SHIELD, and a shield takes one hit for you.', 'Knocked off? Aim your ring and throw PEBBLES at whoever is left. When time runs out the FULL MOON pulls everyone to its side and rains rocks until one is left.'],
  phone: 'Planet: stick runs, DIVE dashes.\nMoon: stick flies, DROP and SHOWER.\nKnocked off: aim and throw PEBBLES.',
  drinks: 'Knocked off the planet: drink 1. A moon that hits nobody drinks 2. Most points hands out 2.',
  wins: 'Most points: 3 for being the last one standing in a round. The moon gets 1 for each friend it knocks off, 3 a round at most.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('orr', 3))), LIMIT = Math.max(10, ctx.opt('ort', 35)), INTRO = TEST ? 1 : 3.2;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05061a);
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 300);
    scene.add(new THREE.HemisphereLight(0xb8c8ff, 0x2a2440, 1.05));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.1); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -R - 3, right: R + 3, top: R + 3, bottom: -R - 3, near: 20, far: 64 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['or-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['or-thud', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['or-win', 'kenney-jingles/jingles_NES09.ogg']]) ctx.sound(nm, f);

    // ----- space: stars, and a soft blue air round the planet -----
    {
      const N = 900, pos = new Float32Array(N * 3), v = V();
      for (let i = 0; i < N; i++) { randDir(Math.random, v).multiplyScalar(140 + Math.random() * 40); pos.set([v.x, v.y, v.z], i * 3); }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      scene.add(new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.3, sizeAttenuation: false }))));
      const air = new THREE.Mesh(keep(new THREE.SphereGeometry(R * 1.13, 48, 32)), keep(new THREE.MeshBasicMaterial({ color: 0x4a7cff, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })));
      scene.add(air);
    }
    // ----- the planet: grass with ponds, a sandy path, and a little neighbourhood baked into one mesh -----
    const blockers = []; // { b: unit vector, a: angular radius }
    {
      const g = keep(new THREE.SphereGeometry(R, 96, 64)), pa = g.attributes.position, col = new Float32Array(pa.count * 3), c = new THREE.Color(), v = V();
      const k1 = rnd() * 9, k2 = rnd() * 9, k3 = rnd() * 9;
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).normalize();
        const w = Math.sin(v.x * 3.1 + k1) * Math.sin(v.y * 2.7 + k2) * Math.sin(v.z * 3.3 + k3), f = Math.sin(v.x * 17 + v.z * 11) * Math.sin(v.y * 13 - v.x * 7) * 0.5;
        if (w > 0.42) c.setHex(w > 0.5 ? 0x3d8fe0 : 0x77b8ec); // pond
        else if (Math.abs(v.y - 0.12 * Math.sin(v.x * 4 + k2)) < 0.05) c.setHex(0xd8c38a); // the road round the middle
        else c.setHex(0x4fae46).lerp(new THREE.Color(0x3a8c3a), 0.5 + f).lerp(new THREE.Color(0x7cc95a), Math.max(0, w) * 0.6);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const planet = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }))); planet.receiveShadow = true; scene.add(planet);
      const deco = new THREE.Group(), p = V(), h = V(), spots = [];
      const free = (d, gap) => spots.every(s => ang(s, d) > gap) && Math.sin(d.x * 3.1 + k1) * Math.sin(d.y * 2.7 + k2) * Math.sin(d.z * 3.3 + k3) < 0.35;
      const put = (o, a, gap) => { for (let t = 0; t < 60; t++) { randDir(rnd, p); if (free(p, gap)) break; } spots.push(p.clone()); tangent(p, randDir(rnd, h), h); standOn(o, p, h, -0.05); deco.add(o); if (a) blockers.push({ b: p.clone(), a: a / R }); };
      const tree = s => Gp(P(new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 1 * s, 6), 0x6b4a2e, [0, 0.5 * s, 0]), P(new THREE.IcosahedronGeometry(0.85 * s, 0), 0x2f8a3a, [0, 1.45 * s, 0]), P(new THREE.IcosahedronGeometry(0.6 * s, 0), 0x3aa046, [0.25 * s, 1.95 * s, 0.1 * s]));
      const pine = s => Gp(P(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 0.7 * s, 6), 0x5a3e28, [0, 0.35 * s, 0]), P(new THREE.ConeGeometry(0.8 * s, 1.3 * s, 7), 0x1f6b35, [0, 1.2 * s, 0]), P(new THREE.ConeGeometry(0.58 * s, 1.1 * s, 7), 0x268040, [0, 1.85 * s, 0]));
      const house = (wall, roof) => Gp(P(new THREE.BoxGeometry(2, 1.5, 1.7), wall, [0, 0.75, 0]), P(new THREE.ConeGeometry(1.6, 1, 4), roof, [0, 2, 0], { r: [0, PI / 4, 0], s: [1, 1, 0.85] }),
        P(new THREE.BoxGeometry(0.46, 0.8, 0.05), 0x6b3f22, [0, 0.4, 0.86]), P(new THREE.BoxGeometry(0.4, 0.36, 0.05), 0xfff2a8, [-0.62, 0.95, 0.86]), P(new THREE.BoxGeometry(0.4, 0.36, 0.05), 0xfff2a8, [0.62, 0.95, 0.86]), P(new THREE.BoxGeometry(0.24, 0.6, 0.24), 0x8a4a3a, [0.5, 2.2, -0.2]));
      const windmill = () => { const w = Gp(P(new THREE.CylinderGeometry(0.35, 0.55, 3, 8), 0xece6d8, [0, 1.5, 0]), P(new THREE.ConeGeometry(0.5, 0.6, 8), 0xc0443a, [0, 3.3, 0])); for (let i = 0; i < 4; i++) w.add(P(new THREE.BoxGeometry(0.16, 1.4, 0.04), 0xf4efe2, [0, 2.9, 0.42], { r: [0, 0, i * PI / 2 + 0.3] })); return w; };
      const bbq = () => Gp(P(new THREE.SphereGeometry(0.3, 10, 6, 0, PI * 2, PI / 2, PI / 2), 0x1a1a1a, [0, 0.8, 0]), P(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), 0x333333, [0, 0.4, 0]), P(new THREE.BoxGeometry(1.6, 0.04, 1.2), 0xd94a4a, [1.2, 0.02, 0.3]), P(new THREE.BoxGeometry(0.5, 0.35, 0.35), 0x3aa8ff, [1.6, 0.18, -0.6]));
      const car = cl => Gp(P(new THREE.BoxGeometry(0.8, 0.35, 1.5), cl, [0, 0.35, 0]), P(new THREE.BoxGeometry(0.7, 0.3, 0.8), 0xcfe6ff, [0, 0.66, -0.1]), ...[[-0.4, 0.5], [0.4, 0.5], [-0.4, -0.5], [0.4, -0.5]].map(([x, z]) => P(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 8), 0x1a1a1a, [x, 0.17, z], { r: [0, 0, PI / 2] })));
      const rock = s => P(new THREE.DodecahedronGeometry(0.5 * s, 0), 0x8a8a90, [0, 0.25 * s, 0], { s: [1, 0.7, 1] });
      [[0xf2d7a8, 0xc0443a], [0xa8d0f2, 0x3a5ac0], [0xf2f2ea, 0x2e8a5a], [0xf2b8c8, 0x6a3a8a]].forEach(([w, r]) => { const hs = house(w, r); hs.scale.setScalar(0.72); put(hs, 1, 0.55); });
      put(windmill(), 0.6, 0.5); put(bbq(), 0, 0.3); put(car(0xffd23a), 0.7, 0.3); put(car(0xff6a2b), 0.7, 0.3);
      for (let i = 0; i < 9; i++) put(i % 2 ? tree(0.9 + rnd() * 0.4) : pine(0.9 + rnd() * 0.4), 0.5, 0.3);
      for (let i = 0; i < 10; i++) put(rock(0.6 + rnd() * 0.8), 0, 0.15);
      for (let i = 0; i < 14; i++) put(P(new THREE.IcosahedronGeometry(0.32 + rnd() * 0.2, 0), 0x3f9a40, [0, 0.2, 0]), 0, 0.12);
      bake(deco, [], { shadows: true }); deco.children.forEach(m => { m.receiveShadow = true; }); scene.add(deco);
    }
    const pushOut = (p, r) => { for (const k of blockers) { const a = ang(p, k.b), m = k.a + r / R; if (a < m) { tangent(k.b, p, _a); p.copy(k.b).multiplyScalar(Math.cos(m)).addScaledVector(_a, Math.sin(m)).normalize(); } } };

    // ----- the moon: a big grey face with googly eyes -----
    const moon = { Q: new THREE.Quaternion(), camQ: new THREE.Quaternion(), sx: 0, sy: 0, cd: 0, scd: 0, g: new THREE.Group(), sub: V(), pos: V(), shake: 0 };
    {
      const b = new THREE.Group(), RM = 2.3;
      b.add(P(new THREE.IcosahedronGeometry(RM, 3), 0xd9d6c6, [0, 0, 0]));
      for (let i = 0; i < 16; i++) { const d = randDir(rnd, V()); if (d.z > 0.55 && Math.abs(d.x) < 0.6 && d.y < 0.5 && d.y > -0.6) continue; const c = P(new THREE.CylinderGeometry(0.28 + rnd() * 0.32, 0.18, 0.16, 12), 0xb4b0a0, [0, 0, 0]); c.position.copy(d).multiplyScalar(RM - 0.04); c.quaternion.setFromUnitVectors(YX, d); b.add(c); }
      for (const s of [-1, 1]) b.add(P(new THREE.SphereGeometry(0.5, 14, 10), 0xffffff, [s * 0.68, 0.45, RM - 0.32], { s: [1, 1.1, 0.6] }));
      b.add(P(new THREE.TorusGeometry(0.62, 0.1, 8, 16, PI), 0x4a4038, [0, -0.55, RM - 0.12], { r: [0, 0, PI] }), P(new THREE.SphereGeometry(0.3, 10, 8), 0xc6c2b0, [0, 0.0, RM + 0.05]));
      bake(b, [], { shadows: false }); moon.g.add(b);
      const pup = keep(new THREE.MeshBasicMaterial({ color: 0x111111 })); moon.pupils = new THREE.Group();
      for (const s of [-1, 1]) { const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 10, 8)), pup); e.position.set(s * 0.68, 0.45, RM - 0.02); moon.pupils.add(e); }
      moon.browM = keep(new THREE.MeshBasicMaterial({ color: 0x3a3028 })); moon.brows = [-1, 1].map(s => { const m = new THREE.Mesh(keep(new THREE.BoxGeometry(0.8, 0.14, 0.1)), moon.browM); m.position.set(s * 0.68, 1.12, RM - 0.15); moon.g.add(m); return m; });
      moon.g.add(moon.pupils); moon.g.scale.setScalar(0.8); moon.body = b; moon.mat = keep(b.children[0].material.clone()); b.children[0].material = moon.mat; scene.add(moon.g); // its own copy of the shared skin, so the full moon can blush
      moon.glowM = keep(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
      const glow = new THREE.Mesh(keep(new THREE.SphereGeometry(RM * 1.35, 24, 16)), moon.glowM); moon.g.add(glow);
    }
    // the moon's sights: a pale ring on the ground under it
    const sight = new THREE.Mesh(keep(new THREE.RingGeometry(BLAST * 0.92, BLAST, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.55, depthWrite: false })));
    sight.renderOrder = 2; scene.add(sight);

    // ----- pools drawn as instances: meteors, their flames, landing rings, craters, puffs, moon rocks -----
    const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), count); m.frustumCulled = false; m.count = count; for (let i = 0; i < count; i++) m.setMatrixAt(i, _m4.makeScale(0, 0, 0)); scene.add(m); return m; };
    const metI = inst(new THREE.DodecahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x8a5a3a, emissive: 0x7a2a08, roughness: 0.8 }), MAXM);
    const flameI = inst(new THREE.ConeGeometry(0.5, 2.6, 8, 1, true).translate(0, 1.15, 0), new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }), MAXM);
    const ringI = inst(new THREE.RingGeometry(0.88, 1, 36), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.9, depthWrite: false }), MAXM);
    const fillI = inst(new THREE.CircleGeometry(1, 36), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.3, depthWrite: false }), MAXM);
    const craterI = inst(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x3a2a1e, transparent: true, opacity: 0.45, depthWrite: false }), 24);
    const puffI = inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), 12);
    const rockI = inst(new THREE.OctahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: 0xfff27a }), MAXR);
    const haloI = inst(new THREE.CircleGeometry(0.62, 16), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), MAXR);
    for (const m of [ringI, fillI, craterI, haloI]) m.renderOrder = 1;
    const meteors = [], craters = [], puffs = [], rocks = [];

    // ----- the people -----
    const bubG = keep(new THREE.SphereGeometry(0.95, 18, 12)), bubM = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })), aimG = keep(new THREE.RingGeometry(SBLAST * 0.8, SBLAST, 32));
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(CS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.2 }); tag.position.y = ch.height + 0.55; ch.root.add(tag); scene.add(ch.root);
      const col = new THREE.Color(ctx.color(seat));
      // the shield: a bubble round them; the pebble ring: what they aim with once they are off the planet
      const bub = new THREE.Mesh(bubG, bubM); bub.position.y = 0.75; bub.visible = false; ch.root.add(bub);
      const aim = new THREE.Mesh(aimG, keep(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }))); aim.renderOrder = 2; aim.visible = false; scene.add(aim);
      return { seat, i, ch, tag, bub, aim, p: V(), h: V(), v: 0, dir: V(), stun: 0, safe: 0, dive: 0, dcd: 0, rocks: 0, shield: false, out: false, outT: 0, ap: V(), pcd: 0, asleep: 0, alive: 0, pts: 0, last: 0, hits: 0, outs: 0, roundHits: 0, missMoon: 0, take: 0, botA: rnd() * 9, react: 0.3 + rnd() * 0.35 };
    });
    let moonF = null; const order = shuffle(F.map((_, i) => i), rnd);
    const dodgers = () => F.filter(f => f !== moonF), standing = () => F.filter(f => f !== moonF && !f.out);

    // ----- the TV: a little space-mission readout -----
    hud.innerHTML = `<div class="or-top"><span class="or-round"></span><span class="or-moon"></span><span class="or-clock">1:00</span></div>
      <div class="or-left"></div><div class="or-roster"></div><div class="or-pins"></div><div class="or-say"></div><div class="or-full">FULL MOON</div>`;
    const $ = s => hud.querySelector(s), el = { round: $('.or-round'), moon: $('.or-moon'), clock: $('.or-clock'), roster: $('.or-roster'), pins: $('.or-pins'), say: $('.or-say'), full: $('.or-full'), left: $('.or-left') };
    el.pins.innerHTML = F.map(f => `<i style="--pc:${ctx.color(f.seat)}"><b>${esc(f.seat.name)}</b></i>`).join(''); const pins = [...el.pins.children];
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const score = f => f.pts;
    const roster = () => {
      el.roster.innerHTML = [...F].sort((a, b) => score(b) - score(a)).map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f === moonF ? 'moon' : f.out ? 'out' : ''}"><em>${esc(f.seat.name)}</em><b>${score(f)}</b>${f === moonF ? '' : f.out ? '<u>OFF</u>' : f.shield ? '<u>SHIELD</u>' : ''}</span>`).join('');
      const k = standing().length; el.left.innerHTML = `<b>${k}</b> STANDING`;
    };

    let T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, full = false, shake = 0, lastSec = -1, dirty = true, winners = [], rainT = 0; // winners: the last one standing (more than one only if they went in the same blast)
    const G = {
      scene, camera, done: false, results: [], headline: '', F, rocks, meteors, moon, R,
      get phase() { return phase; }, get round() { return round; }, get moonIdx() { return moonF ? F.indexOf(moonF) : -1; }, get full() { return full; }, get tR() { return tR; }, get standing() { return standing().map(f => F.indexOf(f)); }, get winners() { return winners.map(f => F.indexOf(f)); },
    };
    const moonScreen = () => { if (moonF) { ctx.screen(moonF.seat, { kind: 'stick', hint: 'Fly the moon', buttons: [{ label: 'DROP', sub: 'one big rock' }, { label: 'SHOWER', sub: 'a handful' }] }); ctx.status(moonF.seat, { msg: 'YOU ARE THE MOON' }); } };
    const runMsg = f => ctx.status(f.seat, { msg: f.shield ? 'SHIELD UP' : full ? 'JUST DODGE' : `ROCKS ${f.rocks} / ${SHIELD}` });
    const runScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Run round the planet', buttons: [{ label: 'DIVE', sub: 'a quick dash' }] }); runMsg(f); };
    const pebScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Aim your ring', buttons: [{ label: 'PEBBLE', sub: 'throw it at whoever is left' }] }); ctx.status(f.seat, { msg: 'OFF THE PLANET' }); };

    function spawnRock(p) { if (full) return; if (rocks.length >= MAXR) rocks.shift(); rocks.push({ p: p.clone(), t: 0, life: ROCK_LIFE, ph: Math.random() * 6 }); }
    function startRound() {
      round++; phase = 'intro'; pt = INTRO; tR = 0; full = false; lastSec = -1; rainT = 0; winners = [];
      moonF = n === 1 ? null : F[order[(round - 1) % n]];
      meteors.length = 0; rocks.length = 0; craters.length = 0;
      const ds = dodgers(), N = ds.length + 1, pts = [];
      for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), t = i * 2.39996 + round; pts.push(new THREE.Vector3(r * Math.cos(t), y, r * Math.sin(t))); }
      const mp = pts.splice(Math.floor(N / 2), 1)[0];
      moon.Q.setFromUnitVectors(ZX, mp); moon.camQ.copy(moon.Q); moon.sx = 0; moon.sy = 0.4; moon.cd = 0.6; moon.scd = 3;
      ds.forEach((f, i) => { f.p.copy(pts[i]); pushOut(f.p, 0.4); tangent(f.p, mp, f.h).negate(); Object.assign(f, { stun: 0, safe: 0, dive: 0, dcd: 0, rocks: 0, shield: false, out: false, outT: 0, pcd: 0, asleep: 0, roundHits: 0, v: 0 }); f.ch.root.visible = true; f.ch.st.move = 'stand'; runScreen(f); });
      for (const f of F) { f.aim.visible = false; f.bub.visible = false; }
      if (moonF) { moonF.ch.root.visible = false; moonF.out = false; moonF.roundHits = 0; moonF.asleep = 0; moonScreen(); }
      for (let i = 0; i < 6; i++) { offsetOn(mp, 2 + rnd() * 5, rnd, _a); spawnRock(_a); }
      el.round.textContent = `ROUND ${round} / ${ROUNDS}`; el.moon.innerHTML = moonF ? `THE MOON: <b style="color:${ctx.color(moonF.seat)}">${esc(moonF.seat.name)}</b>` : 'THE MOON: <b>ITSELF</b>'; el.full.classList.remove('on'); hud.classList.remove('or-fullmoon'); el.clock.classList.remove('low');
      ctx.banner(`ROUND ${round}`, moonF ? `${moonF.seat.name} is the moon · everyone else: be the last one standing` : 'the moon is on its own · stay on the planet', TEST ? 0.8 : INTRO); dirty = true;
    }
    // one is left (or, with one runner, they outlasted the full moon): the round is over
    function endRound(who) {
      if (phase === 'over') return;
      phase = 'over'; pt = TEST ? 1 : 3.4; winners = who; el.full.classList.remove('on');
      for (const f of who) { f.pts += LAST_P; f.last++; f.ch.st.move = 'cheer'; }
      if (moonF) { const alone = dodgers().length === 1; moonF.pts += Math.min(MOON_P, alone ? moonF.roundHits * MOON_P : moonF.roundHits); if (moonF.roundHits === 0) { moonF.missMoon++; moonF.take += 2; } }
      const names = who.map(f => f.seat.name).join(' & ');
      ctx.banner(names ? `${names} ${who.length > 1 ? 'ARE' : 'IS'} THE LAST ONE${who.length > 1 ? 'S' : ''} STANDING` : `${moonF ? moonF.seat.name : 'THE MOON'} CLEARED THE PLANET`, !moonF ? '' : moonF.roundHits === 0 ? `${moonF.seat.name} hit nobody and drinks 2` : `${moonF.seat.name} knocked off ${moonF.roundHits}`, pt);
      ctx.sfx(ctx.hasSound('or-win') ? 'or-win' : 'ding', 0.8);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f === moonF ? 'The moon sets' : who.includes(f) ? 'LAST ONE STANDING' : 'Off the planet', body: f === moonF ? (f.roundHits ? `You knocked off ${f.roundHits}.` : 'You hit nobody. Drink 2.') : who.includes(f) ? `${LAST_P} points.` : 'Drink 1.' });
      dirty = true;
    }
    function finish() {
      const best = Math.max(...F.map(score)), tied = F.filter(f => score(f) === best && best > 0), long = Math.max(0, ...tied.map(f => f.alive)), top = tied.filter(f => f.alive >= long - 0.05); // (a tie goes to whoever stood on the planet longest)
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(4, f.outs) + f.take, give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.last ? `last one standing ${f.last}×` : '', f.hits ? `knocked off ${f.hits} as the moon` : '', f.outs ? `knocked off ${f.outs}×` : '', f.missMoon ? 'missed everyone as the moon' : ''].filter(Boolean).join(' · ') || 'kept their head down' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'own' : 'owns'} the planet` : 'The moon won';
      G.done = true;
    }
    // somebody leaves the planet: off into space, one sip, and from there they throw pebbles
    function knockOff(f, sip = true) {
      f.out = true; f.outT = 0; f.shield = false; f.rocks = 0; f.dive = 0; f.v = 0; f.pcd = 1.6; f.ap.copy(f.p); f.ch.st.spin = 0; if (sip) f.outs++;
      ctx.vibrate(f.seat, 450); pebScreen(f); ctx.tone({ type: 'sine', f0: 300, f1: 1500, dur: 0.6, vol: 0.06 }); dirty = true;
    }
    const heat = () => Math.max(0, Math.min(1, (tR - LIMIT) / RAIN_UP)); // how far a full moon has come
    function throwOne(target, small, from = moon.pos, by = moonF) { // by: whose rock it is (nobody's in the rain)
      if (meteors.length >= MAXM) return false;
      const fall = FALL - FAST * heat(); // (the longer a full moon lasts, the shorter the warning)
      meteors.push({ from: from.clone(), t: target.clone(), k: 0, small, by, fall, seen: Math.random(), spin: Math.random() * 6 });
      ctx.tone({ type: 'sine', f0: small ? 1500 : 1100, f1: small ? 500 : 260, dur: fall, vol: small ? 0.03 : 0.07 }); return true;
    }
    function drop() { throwOne(moon.sub, false); moon.cd = DROP_CD * (full ? 0.7 : 1); moon.shake = 0.3; }
    function shower() { const k = 6; for (let i = 0; i < k; i++) { offsetOn(moon.sub, 1 + rnd() * 3.4, rnd, _a); throwOne(_a, true); } moon.scd = SHOWER_CD * (full ? 0.7 : 1); moon.cd = Math.max(moon.cd, 0.7); moon.shake = 0.5; }
    function pebble(f) { if (f.pcd > 0 || phase !== 'play') return; if (throwOne(f.ap, true, _c.copy(f.ap).multiplyScalar(FD), f)) f.pcd = PEB_CD; }
    // the full moon: rocks out of the sky at whoever is still standing, more and more of them
    function rain(dt) {
      const k = heat(); if ((rainT -= dt) > 0) return; rainT = RAIN0 + (RAIN1 - RAIN0) * k;
      const up = standing(); if (!up.length) return; const f = up[Math.floor(rnd() * up.length)];
      _c.copy(f.p).addScaledVector(f.dir, f.v * FALL * rnd() / R).normalize(); offsetOn(_c, rnd() * 1.6, rnd, _d); throwOne(_d, rnd() > 0.35 + k * 0.4, _c.copy(_d).multiplyScalar(FD), null);
    }
    function land(m) {
      const blast = m.small ? SBLAST : BLAST;
      if (craters.length >= 24) craters.shift(); craters.push({ p: m.t.clone(), t: 0, s: blast * 0.85 });
      if (puffs.length >= 12) puffs.shift(); puffs.push({ p: m.t.clone(), t: 0, s: blast });
      shake = Math.max(shake, m.small ? 0.25 : 0.6); ctx.sfx(ctx.hasSound(m.small ? 'or-thud' : 'or-boom') ? (m.small ? 'or-thud' : 'or-boom') : 'thud', m.small ? 0.35 : 0.8, m.small ? 0.3 : 0.6);
      const up = standing(), hit = phase !== 'play' ? [] : up.filter(f => f.safe <= 0 && ang(f.p, m.t) * R <= blast), off = [];
      for (const f of hit) {
        if (f.shield) { f.shield = false; f.rocks = 0; f.stun = STUN; f.safe = STUN + SAFE; f.dive = 0; ctx.vibrate(f.seat, 250); runMsg(f); say(pickOf(SAY.pop(f.seat.name))); ctx.tone({ type: 'triangle', f0: 1200, f1: 300, dur: 0.25, vol: 0.08 }); dirty = true; continue; }
        off.push(f); knockOff(f);
        if (moonF && m.by === moonF) { if (moonF.asleep <= 0) { moonF.hits++; moonF.roundHits++; } say(pickOf(SAY.hit(moonF.seat.name, f.seat.name))); }
        else say(pickOf(m.by ? SAY.peb(m.by.seat.name, f.seat.name) : SAY.rain(f.seat.name)));
      }
      if (off.length) settle(off);
      if (!hit.length && !m.small && Math.random() < 0.3) say(pickOf(SAY.miss));
      const nr = m.small ? (rnd() < 0.3 ? 1 : 0) : 1 + (rnd() < 0.5 ? 1 : 0);
      for (let i = 0; i < nr; i++) { offsetOn(m.t, 0.5 + rnd() * 1.3, rnd, _a); spawnRock(_a); }
    }
    // is it over? One left wins; if the last few went in the same blast they share it. (A lone runner has to outlast the full moon.)
    function settle(off) {
      const up = standing(), alone = dodgers().length === 1;
      if (up.length === 0) endRound(alone ? [] : off); else if (up.length === 1 && !alone) endRound(up);
    }

    // ----- bots -----
    function botRun(f, out) { // answers a direction in the world (or none) and whether to dive
      let dive = false; out.set(0, 0, 0);
      for (const m of meteors) { if (m.k < f.react || (m.seen * 7 + f.i * 0.37) % 1 < 0.2) continue; // (a bot misses one rock in five, like a friend)
        const d = ang(f.p, m.t) * R, b = (m.small ? SBLAST : BLAST) + 0.8; if (d < b) { tangent(m.t, f.p, _a); out.addScaledVector(_a, 3 * (1 - d / b) + 0.5); if (m.k > 0.55 && d < b - 0.5 && f.dcd <= 0) dive = true; } }
      if (out.lengthSq() < 0.01) {
        let best = null, bd = f.shield ? -1 : 99; for (const r of rocks) { if (r.t < 0.5) continue; const d = ang(f.p, r.p); if (d < bd) { bd = d; best = r; } }
        if (best) tangent(f.p, best.p, out); else if (full) out.crossVectors(f.p, camF).multiplyScalar(Math.sin(f.botA * 7) > 0 ? 0.5 : -0.5).addScaledVector(tangent(f.p, camF, _a), 0.3); // (round and round the side the TV shows)
        else { tangent(f.p, moon.sub, out).negate(); out.multiplyScalar(0.5); }
        if (ang(f.p, moon.sub) * R < 2.2 && moon.cd < 0.4) { tangent(moon.sub, f.p, _a); out.addScaledVector(_a, 0.8); }
        out.addScaledVector(_b.crossVectors(f.p, out), Math.sin(T * 0.9 + f.botA) * 0.35);
      }
      const l = out.length(); if (l > 0.01) out.multiplyScalar(1 / l); return l > 0.01 ? dive : false;
    }
    const inv = new THREE.Quaternion(), lt = V();
    function botMoon() { // chase the nearest runner who is up; drop when over them
      let best = null, bd = 9; for (const f of standing()) { if (f.safe > 0) continue; const d = ang(moon.sub, f.p); if (d < bd) { bd = d; best = f; } }
      if (!best) return { x: moon.sx, y: moon.sy, drop: false, shower: false };
      inv.copy(moon.Q).invert(); lt.copy(best.p).addScaledVector(best.dir, best.v * FALL * 0.9 / R).applyQuaternion(inv); const l = Math.hypot(lt.x, lt.y) || 1, k = Math.min(1, bd * 3 + 0.25);
      const near = standing().filter(f => ang(moon.sub, f.p) < 0.32).length;
      return { x: lt.x / l * k, y: lt.y / l * k, drop: bd * R < 1.5 && Math.random() < 0.3, shower: near >= 2 && Math.random() < 0.05 };
    }

    function botPeb(f, out) { // drift the ring to the nearest runner, and throw a little ahead of them
      let best = null, bd = 9; for (const o of standing()) { const d = ang(f.ap, o.p); if (d < bd) { bd = d; best = o; } }
      out.set(0, 0, 0); if (!best) return false; tmp.copy(best.p).addScaledVector(best.dir, best.v * 0.8 / R).normalize(); const d = ang(f.ap, tmp) * R; if (d > 0.4) tangent(f.ap, tmp, out);
      return d < 1 && Math.random() < 0.03;
    }
    const quiet = f => !f.seat.bot && !f.seat.kb && f.seat.on === false; // a phone that went to sleep

    // ----- one frame -----
    const camR = V(), camU = V(), camF = V(), dirW = V(), tmp = V(), qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0), proj = V();
    const RED = new THREE.Color(0xff8a5a), GREY = new THREE.Color(0xd9d6c6), WHITE = new THREE.Color(0xffffff);
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; ctx.banner('DODGE', '', 0.8); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) finish(); else startRound(); } }
      const play = phase === 'play';
      if (play) {
        tR += dt; const left = Math.max(0, LIMIT - tR), sec = Math.ceil(left);
        if (sec !== lastSec) { lastSec = sec; el.clock.textContent = sec ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : 'FULL MOON'; el.clock.classList.toggle('low', sec <= 10); }
        if (!full && left <= 0) { full = true; rainT = 0.8; el.full.classList.add('on'); hud.classList.add('or-fullmoon'); say(pickOf(SAY.full)); rocks.length = 0; for (const f of standing()) runMsg(f); ctx.tone({ type: 'sawtooth', f0: 90, f1: 180, dur: 1.2, vol: 0.12 }); }
        // a phone that sleeps is off the planet after a few seconds: nobody is the last one standing by not being there
        let gone = []; for (const f of standing()) { f.alive += dt; if (quiet(f)) { f.asleep += dt; if (f.asleep > QUIET) { knockOff(f, false); say(`${f.seat.name} LOST SIGNAL`); gone.push(f); } } else f.asleep = 0; }
        if (gone.length) settle(dodgers().every(quiet) ? [] : gone);
        if (phase === 'play' && full) { rain(dt); const alone = dodgers().length === 1; if (tR > LIMIT + (alone ? 15 : CAP)) endRound(standing()); }
      }
      // the moon
      moon.cd -= dt; moon.scd -= dt;
      let mi = { x: 0, y: 0, drop: false, shower: false };
      if (moonF) moonF.asleep = quiet(moonF) ? moonF.asleep + dt : 0;
      if (play) { if (!moonF || moonF.seat.bot || moonF.asleep > 2) mi = botMoon(); else { const k = ctx.ctl(moonF.seat); mi = { x: k.x, y: k.y, drop: k.pressed(0), shower: k.pressed(1) }; } }
      const mm = Math.hypot(mi.x, mi.y);
      if (play) { if (mm > 0.15) { moon.sx = mi.x; moon.sy = mi.y; } else { const l = Math.hypot(moon.sx, moon.sy) || 1; moon.sx += (moon.sx / l * 0.3 - moon.sx) * Math.min(1, dt * 1.5); moon.sy += (moon.sy / l * 0.3 - moon.sy) * Math.min(1, dt * 1.5); } } // let go and it keeps circling, slowly
      const w = MOON_W * (full ? 0.55 : 1) * (play ? 1 : 0.25);
      qy.setFromAxisAngle(YX, moon.sx * w * dt); qx.setFromAxisAngle(XA, -moon.sy * w * dt); moon.Q.multiply(qy).multiply(qx).normalize();
      moon.sub.copy(ZX).applyQuaternion(moon.Q);
      if (play && mi.drop && moon.cd <= 0) drop();
      if (play && mi.shower && moon.scd <= 0) shower();
      moon.camQ.slerp(moon.Q, 1 - Math.exp(-dt * 4));
      // the camera floats out in space, a little below the moon, so the moon hangs over the top of the planet
      camF.set(0, -0.4, 0.9165).applyQuaternion(moon.camQ); camU.set(0, 0.9165, 0.4).applyQuaternion(moon.camQ); camR.set(1, 0, 0).applyQuaternion(moon.camQ);
      shake = Math.max(0, shake - dt * 1.8); const sk = shake * 0.5;
      camera.position.copy(camF).multiplyScalar(41).addScaledVector(camR, (Math.random() - 0.5) * sk).addScaledVector(camU, 1.2 + (Math.random() - 0.5) * sk); camera.up.copy(camU); camera.lookAt(tmp.copy(camU).multiplyScalar(2.6));
      sun.position.copy(camF).multiplyScalar(26).addScaledVector(camR, -18).addScaledVector(camU, 22); sun.target.position.set(0, 0, 0);
      moon.shake = Math.max(0, moon.shake - dt * 2);
      moon.pos.copy(moon.sub).multiplyScalar(MD + Math.sin(T * 1.3) * 0.25 + (full ? -1 : 0));
      moon.g.position.copy(moon.pos).addScaledVector(camR, (Math.random() - 0.5) * moon.shake).addScaledVector(camU, (Math.random() - 0.5) * moon.shake);
      moon.g.quaternion.copy(camera.quaternion); moon.g.rotateZ(Math.sin(T * 0.8) * 0.08 + moon.sx * -0.15);
      moon.pupils.position.set(moon.sx * 0.08, -0.1 - Math.max(0, moon.sy) * 0.05, 0);
      const fm = full ? Math.min(1, (tR - LIMIT) * 0.8) : 0; moon.mat.color.copy(WHITE).lerp(RED, fm * 0.6);
      moon.glowM.color.setHex(full ? 0xff7a3a : 0xfff2b0); moon.glowM.opacity = 0.16 + fm * 0.14 + Math.sin(T * 3) * 0.02;
      moon.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (0.08 + fm * 0.42); b.position.y = 1.12 - fm * 0.12; });
      standOn(sight, moon.sub, camU, 0.06); sight.rotateX(-PI / 2); sight.material.opacity = play ? (moon.cd <= 0 ? 0.6 + Math.sin(T * 8) * 0.15 : 0.25) : 0;
      // meteors fall, and land
      for (let i = meteors.length - 1; i >= 0; i--) { const m = meteors[i]; m.k += dt / m.fall; if (m.k >= 1) { meteors.splice(i, 1); land(m); } }
      // the runners
      for (const f of dodgers()) {
        if (f.out) { // off the planet: fly the ring, throw pebbles
          f.outT += dt; f.pcd -= dt; f.aim.visible = play && f.outT > 1; if (!play) continue;
          let thr = false, sp = 1;
          if (f.seat.bot) { thr = botPeb(f, dirW); if (dirW.lengthSq() < 0.01) sp = 0; }
          else { const k = ctx.ctl(f.seat); sp = Math.min(1, Math.hypot(k.x, k.y)); thr = k.pressed(0); if (sp < 0.12) sp = 0; else { dirW.copy(camU).multiplyScalar(k.y).addScaledVector(camR, k.x); dirW.addScaledVector(f.ap, -f.ap.dot(dirW)); if (dirW.lengthSq() > 1e-6) dirW.normalize(); else sp = 0; } }
          if (sp) f.ap.addScaledVector(dirW, PEB_V * (f.seat.bot ? 0.6 : 1) * sp * dt / R).normalize();
          { const front = f.ap.dot(camF); if (front < 0.3) f.ap.addScaledVector(camF, (0.3 - front) * Math.min(1, dt * 8) + 0.001).normalize(); } // the ring stays on the side the TV shows
          if (thr) pebble(f);
          standOn(f.aim, f.ap, camU, 0.08); f.aim.rotateX(-PI / 2); f.aim.material.opacity = f.pcd <= 0 ? 0.95 : 0.3; const k = f.pcd <= 0 ? 1 : 0.6; f.aim.scale.set(k, k, k);
          continue;
        }
        f.stun -= dt; f.safe -= dt; f.dcd -= dt; f.dive -= dt;
        let move = 0, dive = false;
        if (play && f.stun <= 0) {
          if (f.seat.bot) { dive = botRun(f, dirW); move = dirW.lengthSq() > 0.01 ? 1 : 0; }
          else {
            const k = ctx.ctl(f.seat), sx = k.x, sy = k.y; move = Math.min(1, Math.hypot(sx, sy)); dive = k.pressed(0);
            // the stick turns the planet like a ball under your thumb: up rolls you up the screen and over the top
            dirW.crossVectors(camR, f.p).multiplyScalar(-sy).add(tmp.crossVectors(camU, f.p).multiplyScalar(sx));
            if (dirW.lengthSq() < 1e-4) tangent(f.p, tmp.copy(camU).multiplyScalar(sy).addScaledVector(camR, sx), dirW); else dirW.normalize();
            if (move < 0.15) move = 0;
          }
          if (dive && f.dcd <= 0) { f.dive = DIVE_T; f.dcd = DIVE_CD; if (move === 0) dirW.copy(f.h); move = 1; f.ch.st.squash = 0.5; ctx.tone({ type: 'triangle', f0: 500, f1: 900, dur: 0.12, vol: 0.05 }); }
        }
        const sp = (f.dive > 0 ? RUN * 2.5 : RUN) * move;
        if (move > 0) { f.dir.copy(dirW); f.h.copy(dirW); }
        f.v += (sp - f.v) * Math.min(1, dt * (f.dive > 0 ? 30 : 10));
        if (f.stun > 0) f.v *= Math.max(0, 1 - dt * 8);
        if (f.v > 0.01) { f.p.addScaledVector(f.dir, f.v * dt / R).normalize(); pushOut(f.p, 0.35); tangent(f.p, tmp.copy(f.p).add(f.h), f.h); }
        // a full moon pulls everyone round to the side the TV shows: nobody is hit by a rock they cannot see, and nobody sits it out behind the planet
        if (full && play) { const front = f.p.dot(camF); if (front < 0.7) { f.p.addScaledVector(camF, (0.7 - front) * Math.min(1, dt * 5)).normalize(); pushOut(f.p, 0.35); tangent(f.p, tmp.copy(f.p).add(f.h), f.h); } }
        // grab rocks
        if (f.stun <= 0 && play) for (let i = rocks.length - 1; i >= 0; i--) { const r = rocks[i]; if (!f.shield && r.t > 0.4 && ang(f.p, r.p) * R < PICK) { rocks.splice(i, 1); f.rocks++; dirty = true; ctx.tone({ type: 'sine', f0: 880 + f.rocks * 120, f1: 1400, dur: 0.1, vol: 0.06 }); if (f.rocks >= SHIELD) { f.shield = true; ctx.sfx('ding', 0.6); ctx.vibrate(f.seat, 120); say(pickOf(SAY.shield(f.seat.name))); } runMsg(f); } } // (a shield is one hit: no stacking them)
      }
      // runners shove each other apart a little
      const ds = standing();
      for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) { const a = ds[i], b = ds[j], d = ang(a.p, b.p) * R; if (d < 0.7 && d > 1e-4) { const k = (0.7 - d) / 2 / R; tangent(a.p, b.p, tmp); a.p.addScaledVector(tmp, -k).normalize(); tangent(b.p, a.p, tmp); b.p.addScaledVector(tmp, -k).normalize(); } }
      // draw the runners, and pin anyone over the horizon to the edge of the planet
      const cx = innerWidth / 2, cy = innerHeight / 2; proj.set(0, 0, 0).project(camera); const ox = (proj.x + 1) / 2 * innerWidth, oy = (1 - proj.y) / 2 * innerHeight; proj.copy(camR).multiplyScalar(R).project(camera); const rim = Math.hypot((proj.x + 1) / 2 * innerWidth - ox, (1 - proj.y) / 2 * innerHeight - oy);
      F.forEach((f, i) => {
        const pin = pins[i];
        if (f === moonF) { pin.style.display = 'none'; return; }
        const c = f.ch;
        if (f.out) { // away it goes, tumbling out into space
          pin.style.display = 'none'; f.bub.visible = false; c.root.visible = f.outT < FLY; if (!c.root.visible) return;
          standOn(c.root, f.p, f.h, f.outT * 9); c.root.position.addScaledVector(camU, f.outT * f.outT * 2.5); c.st.move = 'tumble'; c.st.spin += dt * 10; c.root.scale.setScalar(CS * (1 - Math.max(0, f.outT - FLY + 0.8) / 0.8)); f.tag.visible = f.outT < 1.4; c.update(T, dt); return;
        }
        c.st.spin = 0; f.bub.visible = f.shield; if (f.shield) f.bub.scale.setScalar(1 + Math.sin(T * 5 + i) * 0.04);
        standOn(c.root, f.p, f.h, 0); c.root.scale.set(CS, CS, CS);
        if (f.stun > 0) { c.st.move = 'sit'; const k = Math.min(1, (STUN - f.stun) * 6); c.root.scale.set(CS * (1 + 0.25 * k), CS * (1 - 0.4 * k), CS * (1 + 0.25 * k)); }
        else if (f.dive > 0) c.st.move = 'tumble';
        else if (phase === 'over') c.st.move = winners.includes(f) ? 'cheer' : 'stand';
        else c.st.move = f.v > 0.6 ? 'run' : 'stand';
        c.st.rate = 14; c.root.visible = !(f.safe > 0 && f.stun <= 0 && Math.sin(T * 30) > 0.3); c.update(T, dt);
        const front = f.p.dot(camF); f.tag.visible = front > 0.12;
        if (front < 0.12 && phase !== 'intro') { const a = f.p.dot(camR), b = f.p.dot(camU), l = Math.hypot(a, b) || 1, rr = rim + 26; pin.style.display = ''; pin.style.transform = `translate(${ox + a / l * rr - cx}px, ${oy - b / l * rr - cy}px)`; }
        else pin.style.display = 'none';
      });
      // rocks, meteors, rings, craters, puffs
      for (let i = rocks.length - 1; i >= 0; i--) { const r = rocks[i]; r.t += dt; r.life -= dt; if (r.life <= 0) rocks.splice(i, 1); }
      for (let i = 0; i < MAXR; i++) {
        const r = rocks[i];
        if (!r || (r.life < 3 && Math.sin(T * 18) > 0.4)) { rockI.setMatrixAt(i, _m4.makeScale(0, 0, 0)); haloI.setMatrixAt(i, _m4.makeScale(0, 0, 0)); continue; }
        const g = Math.min(1, r.t * 3);
        _q.setFromUnitVectors(YX, r.p).multiply(qx.setFromAxisAngle(YX, T * 2 + r.ph)); rockI.setMatrixAt(i, _m4.compose(tmp.copy(r.p).multiplyScalar(R + 0.42 + Math.sin(T * 3 + r.ph) * 0.1), _q, _s.set(g, g * 1.4, g)));
        _q.setFromUnitVectors(ZX, r.p); haloI.setMatrixAt(i, _m4.compose(tmp.copy(r.p).multiplyScalar(R + 0.05), _q, _s.set(g, g, g)));
      }
      rockI.instanceMatrix.needsUpdate = haloI.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < MAXM; i++) {
        const m = meteors[i];
        if (!m) { for (const I of [metI, flameI, ringI, fillI]) I.setMatrixAt(i, _m4.makeScale(0, 0, 0)); continue; }
        const k = m.k * m.k, s = m.small ? 0.6 : 1.1, blast = m.small ? SBLAST : BLAST;
        tmp.copy(m.t).multiplyScalar(R + 0.3).lerp(m.from, 1 - k);
        _q.setFromEuler(new THREE.Euler(T * 4 + m.spin, T * 3, 0)); metI.setMatrixAt(i, _m4.compose(tmp, _q, _s.set(s, s, s)));
        _a.copy(m.from).sub(tmp).normalize(); _q.setFromUnitVectors(YX, _a); const fl = s * (0.6 + k * 1.2); flameI.setMatrixAt(i, _m4.compose(tmp, _q, _s.set(fl, fl * (1 + Math.random() * 0.3), fl)));
        _q.setFromUnitVectors(ZX, m.t); tmp.copy(m.t).multiplyScalar(R + 0.07); ringI.setMatrixAt(i, _m4.compose(tmp, _q, _s.set(blast, blast, blast))); fillI.setMatrixAt(i, _m4.compose(tmp, _q, _s.set(blast * m.k, blast * m.k, blast * m.k)));
      }
      for (const I of [metI, flameI, ringI, fillI]) I.instanceMatrix.needsUpdate = true;
      ringI.material.opacity = 0.65 + Math.sin(T * 16) * 0.25;
      for (let i = craters.length - 1; i >= 0; i--) { const c = craters[i]; c.t += dt; if (c.t > 9) craters.splice(i, 1); }
      for (let i = 0; i < 24; i++) { const c = craters[i]; if (!c) { craterI.setMatrixAt(i, _m4.makeScale(0, 0, 0)); continue; } const s = c.s * Math.min(1, c.t * 8) * (c.t > 7 ? (9 - c.t) / 2 : 1); _q.setFromUnitVectors(ZX, c.p); craterI.setMatrixAt(i, _m4.compose(tmp.copy(c.p).multiplyScalar(R + 0.04), _q, _s.set(s, s, s))); }
      craterI.instanceMatrix.needsUpdate = true;
      for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; if (p.t > 0.5) puffs.splice(i, 1); }
      for (let i = 0; i < 12; i++) { const p = puffs[i]; if (!p) { puffI.setMatrixAt(i, _m4.makeScale(0, 0, 0)); continue; } const s = p.s * (0.3 + p.t * 2.2) * (1 - p.t * 1.6); puffI.setMatrixAt(i, _m4.compose(tmp.copy(p.p).multiplyScalar(R + 0.4), _q.identity(), _s.set(s, s * 0.8, s))); }
      puffI.instanceMatrix.needsUpdate = true;
      if (dirty) { dirty = false; roster(); }
    };
    // test hooks: put a runner somewhere, aim the moon, end the round
    G.place = (i, x, y, z) => { const f = F[i]; f.p.set(x, y, z).normalize(); tangent(f.p, camU, f.h); };
    G.aimAt = i => { moon.Q.setFromUnitVectors(ZX, F[i].p); moon.camQ.copy(moon.Q); moon.sub.copy(F[i].p); moon.sx = moon.sy = 0; };
    G.dropOn = i => { G.aimAt(i); moon.pos.copy(moon.sub).multiplyScalar(MD); throwOne(F[i].p, false); };
    G.knock = i => { const f = F[i]; if (phase === 'play' && f !== moonF && !f.out) { knockOff(f); settle([f]); } };
    G.aimPebble = (i, j) => { F[i].ap.copy(F[j].p); F[i].pcd = 0; };
    G.rockAt = i => { offsetOn(F[i].p, 0.3, rnd, _a); spawnRock(_a); rocks[rocks.length - 1].t = 1; };
    G.toFull = () => { if (phase === 'play') tR = LIMIT; };
    G.skip = () => { if (phase === 'play' || phase === 'intro') { phase = 'play'; tR = LIMIT + CAP + 1; } };
    G.dispose = () => { for (const f of F) f.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
