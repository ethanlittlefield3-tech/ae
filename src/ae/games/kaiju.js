// ---------- KAIJU NIGHT: one friend is a 200-foot version of their own body; the rest are tiny and hide ----------
// A drive-in monster movie at sunset that turns into night. Each reel one player is THE GIANT (their own character,
// blown up): the stick walks the city, STOMP jumps and comes down where the giant stands, ROAR shakes everyone near
// out of hiding. Everyone else is tiny: the stick runs, DIVE rolls out from under a foot.
// The rule that makes hiding work: the giant's foot is wider than an alley. A foot that comes down within SOLE of a
// standing building lands on its roof instead of the street (a small building falls, a big one cracks first), so the
// alleys between buildings are safe until the giant knocks one side flat. The ring under the giant says which it will
// be: RED squashes, GREY lands on a roof. A tiny friend who is stomped is a pancake for a few seconds and comes back at
// the edge of town, one sip lighter. A reel lasts 75 seconds; the last 20 are a RAMPAGE.
// No physics engine: tiny friends are circles, buildings are boxes, every building is one instance of one mesh.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI;
const BW = 8, BXS = [-16.5, -5.5, 5.5, 16.5], BZS = [-11, 0, 11]; // block centres: blocks are 8 wide, streets 3
const SXS = [-22, -11, 0, 11, 22], SZS = [-16.5, -5.5, 5.5, 16.5];  // street centre lines
const AL = 1.2, BS = (BW - AL) / 2, OFF = AL / 2 + BS / 2;         // the alley, a quarter building, its offset from the block centre
const EX = 23.5, EZ = 18;                                          // the edge of town
const GS = 6, G_V = 4.6, RAGE_V = 5.6, JUMP_T = 0.6, STOMP_CD = 0.95, RAGE_CD = 0.6, SOLE = 1.1, SQUASH = 2.1, KNOCK = 3.3;
const ROAR_CD = 9, ROAR_R = 7.5, ROAR_V = 8, SHAKE_T = 0.7;
const TS = 1.35, T_R = 0.28, T_V = 4.2, DIVE_T = 0.34, DIVE_V = 11, DIVE_CD = 1.4, FLAT_T = 3.5, SAFE_T = 2, RAGE = 20;
const SAY = {
  squash: (g, n) => [`${g} STEPPED ON ${n}`, `${n} IS A PANCAKE`, `${n} IS NOW PART OF THE SIDEWALK`, `RIP ${n}. VERY FLAT.`, `${g} FOUND ${n}`],
  roof: g => ['THAT ROOF SAVED SOMEBODY', 'WRONG FLOOR', `${g} STEPPED ON A BUILDING`, 'ROOFTOP STOMP'],
  fall: g => ['THERE GOES THE BANK', 'THAT WAS LOAD-BEARING', `${g} REZONED A BLOCK`, 'NOBODY HIDE THERE AGAIN'],
  roar: g => [`${g} ROARS`, 'EVERYBODY OUT', 'THE WINDOWS BROKE', 'COME OUT COME OUT'],
  dodge: n => [`${n} DOVE CLEAR`, `${n} ROLLED OUT OF IT`, `NOT TODAY, ${n} SAYS`],
  miss: ['MISSED', 'NOBODY THERE', 'A VERY LOUD MISS'],
  rage: g => [`${g} IS ON A RAMPAGE`, 'RAMPAGE', 'THE ARMY HAS LEFT'],
};
const TAGLINE = ['TONIGHT ONLY', 'IN TERRIFYING 3-D', 'NOW SHOWING', 'THE CITY WILL NEVER BE THE SAME', 'SEE IT WITH SOMEONE BRAVE'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default {
  id: 'kaiju', title: 'KAIJU NIGHT', color: '#FF5E3A', phoneBg: '#120818', music: 'robot', musicVol: 0.42,
  tagline: 'One of you is two hundred feet tall. The rest of you are not.',
  tags: ['Monster movie', 'One giant vs everyone', '3 reels'],
  story: 'The drive-in is showing a monster movie tonight, and the monster looks a lot like one of your friends. Same head. Same arms. Two hundred feet taller. It is walking through downtown at sunset and it would very much like to step on you. The alleys are too narrow for its feet. Probably.',
  how: ['One friend is THE GIANT: the stick walks the city, STOMP jumps and comes down where it stands, ROAR shakes everyone near it out of hiding.', 'Everyone else is tiny: run and hide for 75 seconds. DIVE rolls you out from under a foot.', 'A foot is wider than an alley. Near a building it lands on the ROOF (grey ring) and knocks the building down (big ones take more). In the open street the ring is RED.', 'Three reels, a new giant each time. The last 20 seconds of a reel are a RAMPAGE.'],
  phone: 'Tiny: stick runs, DIVE rolls.\nGiant: stick walks, STOMP and ROAR.',
  drinks: 'Every time the giant stomps you, drink 1. If more than half of the tiny friends survive a reel without a stomp, the giant drinks 3. Most points hands out 2.',
  wins: 'Most points: 3 for every reel you get through without a stomp, 1 for every friend you stomp as the giant.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('kjr', 3))), LIMIT = Math.max(10, ctx.opt('kjt', 75)), INTRO = TEST ? 1 : 3.6;
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x5a2c50, 110, 260);
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 400);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['kj-stomp', 'kenney-impact/impactPlate_heavy_002.ogg'], ['kj-roof', 'kenney-impact/impactMetal_heavy_002.ogg'], ['kj-fall', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['kj-flat', 'kenney-impact/impactPunch_heavy_001.ogg'], ['kj-win', 'kenney-jingles/jingles_HIT03.ogg']]) ctx.sound(nm, f);
    const sfx = (nm, fb, v = 1, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : fb, v, r);
    const roarSound = () => { ctx.tone({ type: 'sawtooth', f0: 120, f1: 40, dur: 1.1, vol: 0.2 }); ctx.tone({ type: 'square', f0: 260, f1: 90, dur: 0.9, vol: 0.05 }); ctx.noise && ctx.noise({ dur: 0.9, vol: 0.16, f: 420 }); };

    // ----- light: a low red sun behind the city, a blue night coming in over the top -----
    const hemi = new THREE.HemisphereLight(0xffc6a0, 0x3a2c58, 1.5); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xff9a62, 2.2); sun.position.set(-30, 26, -40); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 30, bottom: -30, near: 5, far: 120 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; scene.add(sun, sun.target);
    // the sky: one big ball, its colours painted per vertex (sunset low, night high); redone as the night goes on
    const skyG = keep(new THREE.SphereGeometry(260, 32, 16)), skyC = new Float32Array(skyG.attributes.position.count * 3); skyG.setAttribute('color', new THREE.BufferAttribute(skyC, 3));
    const sky = new THREE.Mesh(skyG, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))); sky.renderOrder = -1; scene.add(sky);
    const C = (h) => new THREE.Color(h);
    const DUSK = { lo: C(0xff7a3a), mid: C(0xc23a5a), hi: C(0x2a1a5a) }, NIGHT = { lo: C(0x7a2a4a), mid: C(0x2a1a4a), hi: C(0x070a20) }, RED = { lo: C(0xff3a1a), mid: C(0x9a1030), hi: C(0x200818) };
    const GROUND = new THREE.Color(0x1c1824), _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color(), _c = new THREE.Color();
    let skyKey = -1;
    const paintSky = (night, rage) => {
      const key = Math.round(night * 40) * 10 + Math.round(rage * 9); if (key === skyKey) return; skyKey = key;
      const mix = (k) => _c.copy(DUSK[k]).lerp(NIGHT[k], night).lerp(RED[k], rage * 0.6);
      _c1.copy(mix('lo')); _c2.copy(mix('mid')); _c3.copy(mix('hi'));
      const pa = skyG.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i) / 260, z = pa.getZ(i) / 260; // the sun sets in the north (-z): the low sky glows brighter there
        const glow = Math.max(0, -z) * (1 - Math.abs(y)) * 0.6;
        if (y < -0.02) _c.copy(GROUND); else if (y < 0.12) _c.copy(_c1).lerp(_c2, Math.max(0, y) / 0.12 * (1 - glow)); else _c.copy(_c2).lerp(_c3, Math.min(1, (y - 0.12) / 0.5));
        skyC[i * 3] = _c.r; skyC[i * 3 + 1] = _c.g; skyC[i * 3 + 2] = _c.b;
      }
      skyG.attributes.color.needsUpdate = true; scene.fog.color.copy(_c1).lerp(_c2, 0.6);
    };
    // a big low sun on the horizon, and a moon that rises as the night goes on
    const sunDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(18, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xffb070, fog: false, transparent: true, opacity: 0.9 }))); sunDisc.position.set(-60, 10, -230); scene.add(sunDisc);
    const moonDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(9, 32)), keep(new THREE.MeshBasicMaterial({ color: 0xf4f0dc, fog: false, transparent: true }))); moonDisc.position.set(80, 40, -220); scene.add(moonDisc);

    // ----- the ground: one painted texture (streets, sidewalks, the park, crossings) -----
    const GW = 54, GD = 42;
    const ground = (() => {
      const c = document.createElement('canvas'), k = 16; c.width = GW * k; c.height = GD * k; const x = c.getContext('2d');
      const R = (wx, wz, w, d, col) => { x.fillStyle = col; x.fillRect((wx + GW / 2) * k, (wz + GD / 2) * k, w * k, d * k); };
      x.fillStyle = '#2e2f36'; x.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < 4000; i++) { x.fillStyle = Math.random() < 0.5 ? '#2a2b31' : '#35363e'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
      for (const sx of SXS) for (let z = -GD / 2; z < GD / 2; z += 1.6) R(sx - 0.06, z, 0.12, 0.8, '#d8a838');
      for (const sz of SZS) for (let w = -GW / 2; w < GW / 2; w += 1.6) R(w, sz - 0.06, 0.8, 0.12, '#d8a838');
      for (const sx of SXS) for (const sz of SZS) { R(sx - 1.5, sz - 1.5, 3, 3, '#2e2f36'); for (let i = -2; i <= 2; i++) { R(sx + i * 0.5 - 0.15, sz - 2.6, 0.3, 0.9, '#cfcdc6'); R(sx + i * 0.5 - 0.15, sz + 1.7, 0.3, 0.9, '#cfcdc6'); R(sx - 2.6, sz + i * 0.5 - 0.15, 0.9, 0.3, '#cfcdc6'); R(sx + 1.7, sz + i * 0.5 - 0.15, 0.9, 0.3, '#cfcdc6'); } }
      return { c, x, R };
    })();
    const groundTx = keep(new THREE.CanvasTexture(ground.c)); groundTx.colorSpace = THREE.SRGBColorSpace; groundTx.anisotropy = 4;
    const gMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(GW, GD)), keep(new THREE.MeshStandardMaterial({ map: groundTx, roughness: 0.95 }))); gMesh.rotation.x = -PI / 2; gMesh.receiveShadow = true; scene.add(gMesh);
    const outer = new THREE.Mesh(keep(new THREE.RingGeometry(30, 258, 48, 1)), keep(new THREE.MeshStandardMaterial({ color: 0x1c1824, roughness: 1 }))); outer.rotation.x = -PI / 2; outer.position.y = -0.02; scene.add(outer);

    // ----- buildings: one instanced box for all of them; the windows are drawn by the shader from the box's own size -----
    const uNight = { value: 0 };
    const winMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }));
    winMat.customProgramCacheKey = () => 'kj-windows';
    winMat.onBeforeCompile = sh => {
      sh.uniforms.uNight = uNight;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSeed; attribute float aDmg; varying vec3 vKp; varying vec3 vKn; varying float vKs; varying float vKd;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ksc = vec3(1.0);
          #ifdef USE_INSTANCING
          ksc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          #endif
          vKp = position * ksc; vKn = normal; vKs = aSeed; vKd = aDmg;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          uniform float uNight; varying vec3 vKp; varying vec3 vKn; varying float vKs; varying float vKd;
          float kjH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float roof = step(0.5, vKn.y);
            float u = abs(vKn.x) > 0.5 ? vKp.z : vKp.x;
            vec2 g = vec2(u / 0.9 + 40.5, (vKp.y - 0.7) / 1.0); vec2 f = fract(g);
            float sd = floor(vKs * 97.0 + 0.5); vec2 cell = floor(g) + vec2(sd + floor(vKn.x + 0.5) * 13.0, sd * 3.0 + floor(vKn.z + 0.5) * 29.0);
            float win = (1.0 - roof) * step(0.2, f.x) * step(f.x, 0.8) * step(0.2, f.y) * step(f.y, 0.75) * step(0.0, g.y) * (1.0 - step(0.95, vKd));
            float lit = step(0.75 - uNight * 0.4 + vKd * 0.5, kjH(cell));
            float crack = vKd * step(0.75, kjH(floor(vec2(u * 2.0, vKp.y * 1.6)) + sd));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.08, 0.13), win);
            diffuseColor.rgb *= (1.0 - 0.35 * roof) * (1.0 - 0.7 * crack);
            totalEmissiveRadiance += win * lit * mix(vec3(1.0, 0.72, 0.38), vec3(0.7, 0.86, 1.0), step(0.6, kjH(vec2(sd, 1.0)))) * (0.35 + uNight * 0.9); }`);
    };
    const boxGeo = count => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(count).map(() => rnd()), 1)); g.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); return keep(g); };
    const TINTS = [0xc9b8a0, 0xb07a62, 0x8f9fae, 0xd4c7ae, 0x9a7b6c, 0x7f8e86, 0xb9a48a, 0xa8907c, 0x9c8aa8];
    // the blocks: most are four buildings with a cross of alleys, some two with one alley, one a lone tower, one the park
    const kinds = shuffle(['park', 'tower', 'two', 'two', 'two', 'four', 'four', 'four', 'four', 'four', 'four', 'four'], rnd);
    const LOTS = [], HIDES = [];
    let park = null;
    BXS.forEach((bx, ix) => BZS.forEach((bz, iz) => {
      const kd = kinds[ix * 3 + iz];
      if (kd === 'park') { park = { x: bx, z: bz }; return; }
      if (kd === 'tower') { LOTS.push({ x: bx, z: bz, w: BW - 0.6, d: BW - 0.6, h: 5.5 + rnd() * 1.5, hp: 3 }); return; }
      if (kd === 'two') { const along = rnd() < 0.5; for (const s of [-1, 1]) LOTS.push(along ? { x: bx + s * OFF, z: bz, w: BS, d: BW, h: 2.4 + rnd() * 2.4, hp: 2 } : { x: bx, z: bz + s * OFF, w: BW, d: BS, h: 2.4 + rnd() * 2.4, hp: 2 }); for (const t of [-2.6, 0, 2.6]) HIDES.push(along ? { x: bx, z: bz + t } : { x: bx + t, z: bz }); return; }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) LOTS.push({ x: bx + sx * OFF, z: bz + sz * OFF, w: BS, d: BS, h: 2 + rnd() * 2.6, hp: 1 });
      HIDES.push({ x: bx, z: bz }, { x: bx + 2.5, z: bz }, { x: bx - 2.5, z: bz }, { x: bx, z: bz + 2.5 }, { x: bx, z: bz - 2.5 });
    }));
    // the park: grass, paths, a fountain and trees (no cover at all)
    if (park) { ground.R(park.x - 4, park.z - 4, 8, 8, '#3f6a34'); ground.R(park.x - 0.5, park.z - 4, 1, 8, '#b9a47a'); ground.R(park.x - 4, park.z - 0.5, 8, 1, '#b9a47a'); }
    for (const l of LOTS) { ground.R(l.x - l.w / 2 - 0.35, l.z - l.d / 2 - 0.35, l.w + 0.7, l.d + 0.7, '#77736c'); }
    groundTx.needsUpdate = true;
    const NB = LOTS.length, bMesh = new THREE.InstancedMesh(boxGeo(NB), winMat, NB); bMesh.castShadow = bMesh.receiveShadow = true; bMesh.frustumCulled = false; scene.add(bMesh);
    const B = LOTS.map((l, i) => ({ ...l, i, max: l.hp, alive: true, fall: 0, shake: 0, tint: new THREE.Color(TINTS[Math.floor(rnd() * TINTS.length)]) }));
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const bDmg = bMesh.geometry.attributes.aDmg;
    const bSet = b => {
      const k = b.alive ? 1 : Math.max(0.09, 1 - b.fall * 1.25), h = b.alive ? b.h : Math.max(0.8, b.h * k);
      const sx = b.shake > 0 ? Math.sin(b.shake * 70) * 0.12 * b.shake : 0;
      bMesh.setMatrixAt(b.i, _m.compose(_p.set(b.x + sx, 0, b.z), _q.identity(), _s.set(b.w, h, b.d)));
      bMesh.setColorAt(b.i, _c.copy(b.tint).multiplyScalar(b.alive ? 1 : 0.55)); bDmg.setX(b.i, b.alive ? 1 - b.hp / b.max : 1);
    };
    B.forEach(bSet); bMesh.instanceMatrix.needsUpdate = true; bMesh.instanceColor.needsUpdate = true; bDmg.needsUpdate = true;
    // the skyline out past the edge of town: dark towers with lit windows, one instanced mesh
    {
      const far = []; for (let i = 0; i < 70; i++) { const a = PI + 0.15 + rnd() * (PI - 0.3), r = 50 + rnd() * 45; far.push({ x: Math.cos(a) * r * 1.2, z: Math.sin(a) * r - 6, w: 3 + rnd() * 5, d: 3 + rnd() * 5, h: 5 + rnd() * 18 }); }
      const fm = new THREE.InstancedMesh(boxGeo(far.length), winMat, far.length);
      far.forEach((f, i) => { fm.setMatrixAt(i, _m.compose(_p.set(f.x, 0, f.z), _q.identity(), _s.set(f.w, f.h, f.d))); fm.setColorAt(i, _c.setHex(0x4a4058)); }); scene.add(fm);
    }
    // the park's trees and fountain, and the city's water towers and signs on the roofs: one baked group
    {
      const deco = new THREE.Group();
      const tree = (x, z, s) => Gp(P(new THREE.CylinderGeometry(0.15 * s, 0.2 * s, 1.2 * s, 6), 0x5a3e28, [x, 0.6 * s, z]), P(new THREE.IcosahedronGeometry(0.95 * s, 0), 0x2f6a36, [x, 1.7 * s, z]));
      if (park) {
        for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, r = 2.2 + (i % 2) * 1.2; deco.add(tree(park.x + Math.cos(a) * r, park.z + Math.sin(a) * r, 0.6 + rnd() * 0.3)); }
        deco.add(P(new THREE.CylinderGeometry(0.9, 1.05, 0.4, 16), 0x9a958c, [park.x, 0.2, park.z]), P(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 16), 0x4a8ac8, [park.x, 0.4, park.z]));
      }
      bake(deco, [], { shadows: true }); scene.add(deco);
    }

    // ----- cars parked along the streets: they flip when a foot lands near them -----
    const CARS = [];
    for (let i = 0; i < 22; i++) { const alongX = rnd() < 0.5; const x = alongX ? -20 + rnd() * 40 : SXS[Math.floor(rnd() * SXS.length)] + (rnd() < 0.5 ? -0.9 : 0.9), z = alongX ? SZS[Math.floor(rnd() * SZS.length)] + (rnd() < 0.5 ? -0.9 : 0.9) : -15 + rnd() * 30; CARS.push({ x, z, h: alongX ? PI / 2 : 0, y: 0, vy: 0, rx: 0, flip: 0, col: [0xd8342a, 0x3a7ad8, 0xe8c23a, 0xeeeeee, 0x3aa85a, 0x2a2a30][i % 6] }); }
    const carBody = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.5, 0.32, 1.0).translate(0, 0.25, 0)), keep(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.25 })), CARS.length);
    const carTop = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.44, 0.22, 0.55).translate(0, 0.52, -0.04)), keep(new THREE.MeshStandardMaterial({ color: 0x1d2632, roughness: 0.3, metalness: 0.4 })), CARS.length);
    for (const m of [carBody, carTop]) { m.castShadow = true; m.frustumCulled = false; scene.add(m); }
    CARS.forEach((c, i) => carBody.setColorAt(i, _c.setHex(c.col)));
    const carSet = () => { CARS.forEach((c, i) => { _q.setFromEuler(_e.set(c.rx, c.h, 0)); _m.compose(_p.set(c.x, c.y, c.z), _q, _s.set(1, 1, 1)); carBody.setMatrixAt(i, _m); carTop.setMatrixAt(i, _m); }); carBody.instanceMatrix.needsUpdate = carTop.instanceMatrix.needsUpdate = true; };
    carSet();

    // ----- searchlights at the edge of town: pale cones that sweep the sky, then find the giant -----
    const SL = [{ x: -30, z: -24 }, { x: 30, z: -22 }, { x: -8, z: -30 }, { x: 14, z: -32 }].map((s, i) => ({ ...s, ph: i * 1.7 }));
    const beamM = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(2.4, 0.3, 70, 16, 1, true).translate(0, 35, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })), SL.length);
    beamM.frustumCulled = false; scene.add(beamM);

    // ----- pools drawn as instances: footprints, dust, chunks of building -----
    const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), count); m.frustumCulled = false; for (let i = 0; i < count; i++) m.setMatrixAt(i, _m.makeScale(0, 0, 0)); scene.add(m); return m; };
    const MAXP = 24, MAXD = 24, MAXK = 140;
    const printI = inst(new THREE.CircleGeometry(1, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x14100e, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAXP);
    const dustI = inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xb8a48e, roughness: 1, transparent: true, opacity: 0.6, depthWrite: false }), MAXD);
    const chunkI = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8a7f72, roughness: 0.95 }), MAXK); chunkI.castShadow = true;
    const prints = [], dust = [], chunks = [];
    // the giant's ring: where the foot comes down. Red squashes; grey lands on a roof
    const ringM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85, depthWrite: false }));
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(SQUASH * 0.9, SQUASH, 40).rotateX(-PI / 2)), ringM); ring.renderOrder = 2; scene.add(ring);
    const fillM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.28, depthWrite: false }));
    const fill = new THREE.Mesh(keep(new THREE.CircleGeometry(SQUASH, 40).rotateX(-PI / 2)), fillM); fill.renderOrder = 2; scene.add(fill);
    const roarM = keep(new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    const roarRing = new THREE.Mesh(keep(new THREE.TorusGeometry(1, 0.06, 6, 48).rotateX(PI / 2)), roarM); scene.add(roarRing);

    // ----- the people -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(TS);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.2 }); tag.position.y = ch.height + 0.5; ch.root.add(tag); scene.add(ch.root);
      return { seat, i, ch, tag, x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0, h: 0, dive: 0, dcd: 0, ddx: 0, ddz: 0, flat: 0, safe: 0, shake: 0, stomped: 0, flatAll: 0, clean: 0, stomps: 0, giantN: 0, take: 0, bot: { tx: 0, tz: 0, t: 0, side: 0, sideT: 0, lx: 0, lz: 0, chk: 0 } };
    });
    const order = shuffle(F.map((_, i) => i), rnd);
    // the giant: the giant's own character, blown up. Solo, the city gets a stranger
    const gi = { f: null, ch: null, tag: null, mats: [], fade: 1, x: 0, z: 0, vx: 0, vz: 0, h: PI, y: 0, air: 0, cd: 0, rcd: 0, roarT: 9, cheer: 0, land: 0 };
    const bigFor = f => {
      if (gi.ch) { scene.remove(gi.ch.root); gi.ch.dispose(); scene.remove(gi.tag); }
      const spec = f ? f.seat.spec : { head: 3, arms: 1, legs: 2, color: 4 };
      gi.ch = ctx.makeChar(spec, { shadows: L.sh }); gi.ch.root.scale.setScalar(GS); scene.add(gi.ch.root);
      // its own copies of its skins, so it can turn see-through when it stands between the camera and the tiny friends
      for (const m of gi.mats) m.dispose(); gi.mats = []; const seen = new Map();
      gi.ch.root.traverse(o => { if (!o.isMesh) return; const mm = Array.isArray(o.material) ? o.material : [o.material]; const nm = mm.map(m => { if (!seen.has(m)) { const c = m.clone(); c.transparent = true; seen.set(m, c); gi.mats.push(c); } return seen.get(m); }); o.material = Array.isArray(o.material) ? nm : nm[0]; });
      gi.tag = ctx.nameTag(f ? f.seat.name : 'THE THING', f ? ctx.color(f.seat) : '#FF5E3A', { scale: 3.6 }); scene.add(gi.tag);
    };
    const tinies = () => F.filter(f => f !== gi.f);
    const giName = () => gi.f ? gi.f.seat.name : 'THE THING';

    // ----- the TV: a drive-in movie, letterboxed, with a reel counter and the survivors -----
    hud.innerHTML = `<div class="kj-top"><span class="kj-reel"></span><span class="kj-clock">1:15</span><span class="kj-surv"></span></div>
      <div class="kj-roster"></div><div class="kj-say"></div><div class="kj-rage">RAMPAGE</div>
      <div class="kj-title"><small></small><b>ATTACK OF THE</b><big></big><i></i></div><div class="kj-end">THE END?</div>`;
    const $ = s => hud.querySelector(s), el = { reel: $('.kj-reel'), clock: $('.kj-clock'), surv: $('.kj-surv'), roster: $('.kj-roster'), say: $('.kj-say'), rage: $('.kj-rage'), title: $('.kj-title'), end: $('.kj-end') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.4; };
    const score = f => f.clean * 3 + f.stomps;
    const roster = () => { el.roster.innerHTML = [...F].sort((a, b) => score(b) - score(a)).map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f === gi.f ? 'big' : ''}${f.flat > 0 ? ' flat' : ''}${f !== gi.f && f.stomped === 0 ? ' clean' : ''}"><em>${esc(f.seat.name)}</em><b>${score(f)}</b></span>`).join(''); };
    const survivors = () => tinies().filter(f => f.stomped === 0).length;

    let T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, rage = false, shake = 0, lastSec = -1, dirty = true, prog = 0;
    const G = {
      scene, camera, done: false, results: [], headline: '', F, B, gi, HIDES, lands: 0, roofs: 0,
      get phase() { return phase; }, get round() { return round; }, get giantIdx() { return gi.f ? F.indexOf(gi.f) : -1; }, get rage() { return rage; }, get tR() { return tR; }, get survivors() { return survivors(); },
    };
    const giantScreen = () => { if (gi.f) { ctx.screen(gi.f.seat, { kind: 'stick', hint: 'Walk the city', buttons: [{ label: 'STOMP', sub: 'red ring squashes' }, { label: 'ROAR', sub: 'shake them out' }] }); ctx.status(gi.f.seat, { msg: 'YOU ARE THE GIANT' }); } };
    const tinyScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Run and hide', buttons: [{ label: 'DIVE', sub: 'roll out from under' }] }); ctx.status(f.seat, { msg: 'HIDE IN THE ALLEYS' }); };

    // ----- the city's rules -----
    const rectDist = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2));
    const coverAt = (x, z) => { let best = null, bd = SOLE; for (const b of B) { if (!b.alive) continue; const d = rectDist(b, x, z); if (d < bd || (d < SOLE && best && d === bd && b.h > best.h)) { bd = d; best = b; } } return best; };
    const roofAt = (x, z) => { let h = 0; for (const b of B) if (b.alive && rectDist(b, x, z) < 0.6) h = Math.max(h, b.h); return h; };
    const pushOut = (o, r) => {
      for (const b of B) {
        if (!b.alive) continue;
        const dx = o.x - b.x, dz = o.z - b.z, hw = b.w / 2, hd = b.d / 2, cx = clamp(dx, -hw, hw), cz = clamp(dz, -hd, hd), ex = dx - cx, ez = dz - cz, d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); o.x += ex / d * (r - d); o.z += ez / d * (r - d); }
        else if (hw - Math.abs(dx) < hd - Math.abs(dz)) o.x = b.x + Math.sign(dx || 1) * (hw + r); else o.z = b.z + Math.sign(dz || 1) * (hd + r);
      }
      o.x = clamp(o.x, -EX + r, EX - r); o.z = clamp(o.z, -EZ + r, EZ - r);
    };
    const streetSpots = []; for (const x of SXS) for (const z of SZS) streetSpots.push({ x, z }); for (const x of SXS) for (const z of BZS) streetSpots.push({ x, z }); for (const x of BXS) for (const z of SZS) streetSpots.push({ x, z });
    const farSpot = () => { let best = streetSpots[0], bd = -1; for (const s of streetSpots) { const d = Math.hypot(s.x - gi.x, s.z - gi.z) + Math.random() * 6 - F.filter(f => f !== gi.f && f.flat <= 0 && Math.hypot(f.x - s.x, f.z - s.z) < 2).length * 5; if (d > bd) { bd = d; best = s; } } return best; };

    function addDust(x, y, z, s, n = 1) { for (let i = 0; i < n; i++) { if (dust.length >= MAXD) dust.shift(); dust.push({ x: x + (Math.random() - 0.5) * s, y, z: z + (Math.random() - 0.5) * s, s: s * (0.5 + Math.random() * 0.5), t: 0, life: 1 + Math.random() * 0.6 }); } }
    function addChunks(b, k) { for (let i = 0; i < k; i++) { if (chunks.length >= MAXK) chunks.shift(); const s = 0.3 + Math.random() * 0.7; chunks.push({ x: b.x + (Math.random() - 0.5) * b.w, y: b.h * (0.3 + Math.random() * 0.7), z: b.z + (Math.random() - 0.5) * b.d, vx: (Math.random() - 0.5) * 9, vy: 3 + Math.random() * 7, vz: (Math.random() - 0.5) * 9, s, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2 }); } }
    function collapse(b) {
      b.alive = false; b.fall = 0; addChunks(b, 26); addDust(b.x, 1, b.z, Math.max(b.w, b.d) * 0.9, 6); shake = Math.max(shake, 1);
      sfx('kj-fall', 'thud', 0.9, 0.7); say(pickOf(SAY.fall(giName()))); bSet(b); bMesh.instanceMatrix.needsUpdate = true; bMesh.instanceColor.needsUpdate = true; bDmg.needsUpdate = true;
      ground.R(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d, '#4e4842'); groundTx.needsUpdate = true;
    }
    function land() {
      const x = gi.x, z = gi.z, b = coverAt(x, z); G.lands++; if (b) G.roofs++;
      gi.cd = rage ? RAGE_CD : STOMP_CD; gi.ch.st.squash = 1; shake = Math.max(shake, 0.7);
      for (const c of CARS) { const d = Math.hypot(c.x - x, c.z - z); if (d < 4.5 && c.y === 0) { c.vy = 6 - d; c.flip = 1; } }
      if (b) {
        b.hp = rage ? 0 : b.hp - 1; b.shake = 1; addDust(x, b.h, z, 2.4, 3); addChunks(b, 5); sfx('kj-roof', 'thud', 0.7, 0.6);
        if (b.hp <= 0) collapse(b); else { if (Math.random() < 0.35) say(pickOf(SAY.roof(giName()))); bSet(b); bDmg.needsUpdate = true; }
        return;
      }
      if (prints.length >= MAXP) prints.shift(); prints.push({ x, z, t: 0, h: gi.h });
      addDust(x, 0.4, z, 3, 4); sfx('kj-stomp', 'thud', 1, 0.5);
      let hit = 0;
      for (const f of tinies()) {
        if (f.flat > 0 || phase !== 'play') continue;
        const d = Math.hypot(f.x - x, f.z - z); if (d > KNOCK || f.safe > 0) continue;
        if (d > SQUASH) { if (f.dive <= 0 && f.shake <= 0) { f.shake = 0.45; ctx.vibrate(f.seat, 120); } continue; } // the ground jumps: everyone close is knocked off their feet for a moment
        if (f.dive > 0) { say(pickOf(SAY.dodge(f.seat.name))); continue; }
        hit++; f.flat = FLAT_T; f.stomped++; f.flatAll++; f.dive = 0; f.vx = f.vz = f.px = f.pz = 0; ctx.vibrate(f.seat, 500); ctx.status(f.seat, { msg: 'STOMPED' });
        if (gi.f) gi.f.stomps++;
        say(pickOf(SAY.squash(giName(), f.seat.name))); sfx('kj-flat', 'thud', 0.8, 1.2);
      }
      if (!hit && Math.random() < 0.25) say(pickOf(SAY.miss));
      if (hit) { dirty = true; el.surv.innerHTML = `SURVIVORS <b>${survivors()} / ${tinies().length}</b>`; }
    }
    function stomp() { if (gi.air > 0 || gi.cd > 0) return; gi.air = JUMP_T; ctx.tone({ type: 'sine', f0: 180, f1: 60, dur: JUMP_T, vol: 0.06 }); }
    function roar() {
      if (gi.rcd > 0 || gi.air > 0) return; gi.rcd = ROAR_CD; gi.roarT = 0; gi.cheer = 1; roarSound(); shake = Math.max(shake, 0.5);
      let k = 0;
      for (const f of tinies()) { if (f.flat > 0) continue; const dx = f.x - gi.x, dz = f.z - gi.z, d = Math.hypot(dx, dz); if (d > ROAR_R) continue; const v = ROAR_V * (1 - d / ROAR_R * 0.4) / (d || 1); f.px = dx * v; f.pz = dz * v; f.shake = SHAKE_T; ctx.vibrate(f.seat, 250); k++; }
      if (k) say(pickOf(SAY.roar(giName())));
    }

    function startRound() {
      round++; phase = 'intro'; pt = INTRO; tR = 0; rage = false; lastSec = -1;
      gi.f = n === 1 ? null : F[order[(round - 1) % n]]; bigFor(gi.f);
      // a fresh city every reel
      for (const b of B) { b.alive = true; b.hp = b.max; b.fall = 0; b.shake = 0; bSet(b); ground.R(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d, '#77736c'); }
      groundTx.needsUpdate = true; bMesh.instanceMatrix.needsUpdate = true; bMesh.instanceColor.needsUpdate = true; bDmg.needsUpdate = true;
      for (const c of CARS) { c.y = 0; c.vy = 0; c.rx = 0; c.flip = 0; } carSet(); prints.length = 0; dust.length = 0; chunks.length = 0;
      const gs = streetSpots[Math.floor(rnd() * streetSpots.length)]; Object.assign(gi, { x: gs.x, z: gs.z, vx: 0, vz: 0, h: Math.atan2(-gs.x, -gs.z), y: 0, air: 0, cd: 0.5, rcd: 3, roarT: 9, cheer: 0 }); camPos.set(gi.x + 3, 1.4, gi.z + 26); camLook.set(gi.x, GS * 1.05, gi.z);
      const spots = shuffle(streetSpots.filter(s => Math.hypot(s.x - gi.x, s.z - gi.z) > 11), rnd);
      tinies().forEach((f, i) => { const s = spots[i % spots.length]; Object.assign(f, { x: s.x + (rnd() - 0.5), z: s.z + (rnd() - 0.5), vx: 0, vz: 0, px: 0, pz: 0, dive: 0, dcd: 0, flat: 0, safe: 0, shake: 0, stomped: 0 }); f.bot.t = 0; f.ch.root.visible = true; tinyScreen(f); });
      if (gi.f) { gi.f.ch.root.visible = false; gi.f.giantN++; giantScreen(); }
      el.reel.textContent = `REEL ${round} / ${ROUNDS}`; el.surv.innerHTML = `SURVIVORS <b>${tinies().length} / ${tinies().length}</b>`; el.rage.classList.remove('on'); hud.classList.remove('kj-raging'); el.end.classList.remove('on');
      el.title.querySelector('small').textContent = pickOf(TAGLINE); el.title.querySelector('big').textContent = `200-FOOT ${giName()}`; el.title.querySelector('i').textContent = gi.f ? 'everyone else: run and hide' : 'run and hide';
      el.title.classList.remove('on'); void el.title.offsetWidth; el.title.classList.add('on'); setTimeout(() => el.title.classList.remove('on'), INTRO * 1000);
      dirty = true;
    }
    function endRound() {
      phase = 'over'; pt = TEST ? 1 : 3.6;
      const k = tinies().length, s = survivors();
      for (const f of tinies()) if (f.stomped === 0) f.clean++;
      if (gi.f && k && s > k / 2) gi.f.take += 3;
      el.end.classList.add('on'); el.rage.classList.remove('on');
      ctx.banner(`${s} OF ${k} SURVIVED`, !gi.f ? '' : s > k / 2 ? `${giName()} drinks 3` : `${giName()} stomped ${k - s}`, pt);
      sfx('kj-win', 'ding', 0.8);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f === gi.f ? 'The giant goes home' : f.stomped ? 'Stomped' : 'You survived', body: f === gi.f ? (s > k / 2 ? `More than half got away. Drink 3.` : `You stomped ${k - s} of ${k}.`) : f.stomped ? `Stomped ${f.stomped}× this reel.` : 'Not a scratch. 3 points.' });
      dirty = true;
    }
    function finish() {
      const best = Math.max(...F.map(score)), top = F.filter(f => score(f) === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(4, f.flatAll) + f.take, give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.clean ? `got through ${f.clean} reel${f.clean === 1 ? '' : 's'} clean` : '', f.stomps ? `stomped ${f.stomps} as the giant` : '', f.flatAll ? `stomped ${f.flatAll}×` : '', f.take >= 3 ? 'let more than half get away' : ''].filter(Boolean).join(' · ') || 'kept their head down' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'steal' : 'steals'} the picture` : 'The monster wins';
      G.done = true;
    }

    // ----- bots -----
    function botTiny(f) {
      const o = { x: 0, y: 0, p0: false }, b = f.bot; if (gi.air <= 0) b.nerve = Math.random();
      const gd = Math.hypot(f.x - gi.x, f.z - gi.z);
      // a foot on its way down: get out from under it, and roll if it is close
      if (gi.air > 0 && gi.air < 0.42 && b.nerve > 0.2 && gd < SQUASH + 1.2 && !coverAt(f.x, f.z)) {
        const dx = f.x - gi.x, dz = f.z - gi.z, l = gd || 1; o.x = dx / l; o.y = -dz / l; if (gi.air < 0.3 && f.dcd <= 0 && b.nerve > 0.4) o.p0 = true; return o;
      }
      b.t -= 1 / 60;
      const tgtOk = coverAt(b.tx, b.tz) && Math.hypot(b.tx - gi.x, b.tz - gi.z) > 4;
      if (b.t <= 0 || !tgtOk) { // pick the hiding spot that is close to me and far from the giant
        let best = null, bs = 1e9; for (const h of HIDES) { if (!coverAt(h.x, h.z)) continue; const s = Math.hypot(h.x - f.x, h.z - f.z) - 0.7 * Math.hypot(h.x - gi.x, h.z - gi.z) + Math.random() * 3; if (s < bs) { bs = s; best = h; } }
        if (best) { b.tx = best.x; b.tz = best.z; } else { const s = farSpot(); b.tx = s.x; b.tz = s.z; }
        b.t = 2.5 + Math.random() * 2;
      }
      let dx = b.tx - f.x, dz = b.tz - f.z; const d = Math.hypot(dx, dz);
      if (d < 0.5 && coverAt(f.x, f.z)) return o; // hiding: hold still
      if (gd < 6) { dx += (f.x - gi.x) / gd * 6; dz += (f.z - gi.z) / gd * 6; }
      // stuck on a wall: slide along it for a moment
      if ((b.chk -= 1 / 60) <= 0) { b.chk = 0.5; if (Math.hypot(f.x - b.lx, f.z - b.lz) < 0.6 && d > 1) { b.side = Math.random() < 0.5 ? -1 : 1; b.sideT = 0.8; } b.lx = f.x; b.lz = f.z; }
      if (b.sideT > 0) { b.sideT -= 1 / 60; const t = dx; dx = dx * 0.3 - dz * b.side; dz = dz * 0.3 + t * b.side; }
      const l = Math.hypot(dx, dz) || 1; o.x = dx / l; o.y = -dz / l; return o;
    }
    function botGiant() {
      const o = { x: 0, y: 0, p0: false, p1: false };
      let best = null, bd = 1e9, near = 0, hidden = 0;
      for (const f of tinies()) { if (f.flat > 0 || f.safe > 0) continue; const d = Math.hypot(f.x - gi.x, f.z - gi.z); const open = !coverAt(f.x, f.z); if (d < ROAR_R * 0.8) { near++; if (!open) hidden++; } const s = d + (open ? 0 : 5); if (s < bd) { bd = s; best = f; } if (open && d < SQUASH + 0.3) o.hit = true; }
      if (!best) return o;
      const tx = best.x + best.vx * 0.5, tz = best.z + best.vz * 0.5, dx = tx - gi.x, dz = tz - gi.z, d = Math.hypot(dx, dz);
      if (d > 0.6) { const k = Math.min(1, d / 2); o.x = dx / d * k; o.y = -dz / d * k; }
      if ((d < 2 || o.hit) && gi.cd <= 0 && Math.random() < 0.35) o.p0 = true;
      if (hidden >= 1 && gi.rcd <= 0 && Math.random() < 0.04) o.p1 = true;
      return o;
    }

    // ----- one frame -----
    const camPos = new THREE.Vector3(0, 30, 50), camLook = new THREE.Vector3(0, 6, 0), tmp = new THREE.Vector3(); let camK = 1;
    G.resize = (w, h) => { camK = clamp(1.78 / (w / h), 1, 1.5); };
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (pt <= 0) { phase = 'play'; ctx.banner('RUN', '', 0.8); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= ROUNDS) { if (!G.done) finish(); } else startRound(); } }
      const play = phase === 'play';
      if (play) {
        tR += dt; const left = Math.max(0, LIMIT - tR), sec = Math.ceil(left);
        if (sec !== lastSec) { lastSec = sec; el.clock.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; el.clock.classList.toggle('low', sec <= 10); }
        if (!rage && left <= RAGE) { rage = true; el.rage.classList.add('on'); hud.classList.add('kj-raging'); say(pickOf(SAY.rage(giName()))); roarSound(); }
        if (left <= 0) endRound();
      }
      // the night comes on over the whole film; a rampage turns the sky red
      prog += ((Math.min(1, ((round - 1) + tR / LIMIT) / ROUNDS)) - prog) * Math.min(1, dt * 2);
      const rk = rage ? Math.min(1, (tR - (LIMIT - RAGE)) / 3) : 0;
      paintSky(prog, rk); uNight.value = prog;
      hemi.intensity = 1.5 - prog * 0.75; hemi.color.setHex(0xffc6a0).lerp(_c.setHex(0x9ab0ff), prog); sun.intensity = 2.2 - prog * 1.5; sun.color.setHex(0xff9a62).lerp(_c.setHex(0x9ab8ff), prog);
      sunDisc.position.y = 10 - prog * 30; moonDisc.position.y = 12 + prog * 40; moonDisc.material.opacity = Math.min(1, prog * 2);

      // the giant
      gi.cd -= dt; gi.rcd -= dt; gi.roarT += dt; gi.cheer -= dt;
      let gin = { x: 0, y: 0, p0: false, p1: false };
      if (play) { if (!gi.f || gi.f.seat.bot) gin = botGiant(); else { const k = ctx.ctl(gi.f.seat); gin = { x: k.x, y: k.y, p0: k.pressed(0), p1: k.pressed(1) }; } }
      if (gi.f && !gi.f.seat.bot && play) { const r = gi.rcd > 0 ? Math.ceil(gi.rcd) : 0, m = r ? `ROAR IN ${r}` : 'ROAR READY'; if (m !== gi.msg) { gi.msg = m; ctx.status(gi.f.seat, { msg: m }); } }
      if (gin.p0) stomp();
      if (gin.p1) roar();
      const gsp = (rage ? RAGE_V : G_V) * (gi.air > 0 ? 0.7 : 1) * (play ? 1 : 0);
      gi.vx += (gin.x * gsp - gi.vx) * Math.min(1, dt * 6); gi.vz += (-gin.y * gsp - gi.vz) * Math.min(1, dt * 6);
      gi.x = clamp(gi.x + gi.vx * dt, -EX + 1, EX - 1); gi.z = clamp(gi.z + gi.vz * dt, -EZ + 1, EZ - 1);
      const gm = Math.hypot(gi.vx, gi.vz); if (gm > 0.5) { const want = Math.atan2(gi.vx, gi.vz); gi.h += Math.atan2(Math.sin(want - gi.h), Math.cos(want - gi.h)) * Math.min(1, dt * 6); }
      let hop = 0;
      if (gi.air > 0) { gi.air -= dt; const k = 1 - Math.max(0, gi.air) / JUMP_T; hop = Math.sin(k * PI) * 4.2; if (gi.air <= 0) land(); }
      gi.y += (roofAt(gi.x, gi.z) - gi.y) * Math.min(1, dt * 5);
      const gc = gi.ch; gc.root.position.set(gi.x, gi.y + hop, gi.z); gc.root.rotation.y = gi.h;
      gc.st.move = gi.air > 0 ? 'air' : gi.cheer > 0 || phase === 'over' ? 'cheer' : gm > 0.6 ? 'stomp' : 'stand'; gc.st.rate = 7; gc.update(T, dt);
      { const want = phase === 'intro' ? 1 : clamp(1 - (gi.z - camLook.z - 1) * 0.12, 0.38, 1); gi.fade += (want - gi.fade) * Math.min(1, dt * 4); for (const m of gi.mats) { m.opacity = gi.fade; m.depthWrite = gi.fade > 0.95; } }
      gi.tag.position.set(gi.x, gi.y + hop + gc.height * GS + 2, gi.z); gi.tag.visible = phase !== 'intro';
      // the ring: where the foot comes down, red for the street and grey for a roof
      const cov = coverAt(gi.x, gi.z), ry = cov ? cov.h + 0.08 : 0.08;
      ring.position.set(gi.x, ry, gi.z); fill.position.set(gi.x, ry, gi.z);
      ringM.color.setHex(cov ? 0xc8c8d0 : 0xff3b30); fillM.color.copy(ringM.color);
      const ready = gi.cd <= 0 && gi.air <= 0;
      ringM.opacity = play ? (gi.air > 0 ? 0.95 : ready ? 0.65 + Math.sin(T * 8) * 0.15 : 0.3) : 0; fillM.opacity = play ? (gi.air > 0 ? 0.15 + 0.4 * (1 - gi.air / JUMP_T) : 0.1) : 0;
      const fs = gi.air > 0 ? 0.3 + 0.7 * (1 - gi.air / JUMP_T) : 1; fill.scale.set(fs, 1, fs);
      roarRing.position.set(gi.x, 0.5, gi.z); const rr = Math.min(1, gi.roarT / 0.55); roarRing.scale.setScalar(0.5 + rr * ROAR_R); roarM.opacity = gi.roarT < 0.55 ? (1 - rr) * 0.9 : 0;

      // the tiny friends
      for (const f of tinies()) {
        const c = f.ch;
        if (f.flat > 0) {
          f.flat -= dt;
          if (f.flat <= 0 && play) { const s = farSpot(); f.x = s.x; f.z = s.z; f.safe = SAFE_T; ctx.status(f.seat, { msg: 'BACK UP. HIDE' }); dirty = true; }
        }
        f.safe -= dt; f.shake -= dt; f.dcd -= dt; f.dive -= dt;
        let inp = { x: 0, y: 0, p0: false };
        if (play && f.flat <= 0) { if (f.seat.bot) inp = botTiny(f); else { const k = ctx.ctl(f.seat); inp = { x: k.x, y: k.y, p0: k.pressed(0) }; } }
        if (f.shake > 0) inp = { x: 0, y: 0, p0: false };
        const m = Math.min(1, Math.hypot(inp.x, inp.y));
        if (inp.p0 && f.dcd <= 0 && f.dive <= 0) { const l = Math.hypot(inp.x, inp.y); if (l > 0.2) { f.ddx = inp.x / l; f.ddz = -inp.y / l; } else { f.ddx = Math.sin(f.h); f.ddz = Math.cos(f.h); } f.dive = DIVE_T; f.dcd = DIVE_CD; ctx.tone({ type: 'triangle', f0: 500, f1: 900, dur: 0.12, vol: 0.03 }); }
        if (f.flat <= 0) {
          if (f.dive > 0) { f.vx = f.ddx * DIVE_V; f.vz = f.ddz * DIVE_V; }
          else { f.vx += (inp.x * T_V - f.vx) * Math.min(1, dt * 12); f.vz += (-inp.y * T_V - f.vz) * Math.min(1, dt * 12); }
          f.x += (f.vx + f.px) * dt; f.z += (f.vz + f.pz) * dt; const pk = Math.exp(-dt * 4); f.px *= pk; f.pz *= pk;
          pushOut(f, T_R);
          if (m > 0.15 && f.dive <= 0) f.h = Math.atan2(inp.x, -inp.y);
        }
        // draw: a pancake, a roll, a shake, a run
        c.root.position.set(f.x, 0, f.z); c.root.rotation.y = f.h; c.root.scale.setScalar(TS); c.root.rotation.x = 0;
        if (f.flat > 0) { const k = Math.min(1, (FLAT_T - f.flat) * 8); c.st.move = 'sit'; c.root.scale.set(TS * (1 + 0.6 * k), TS * (1 - 0.88 * k), TS * (1 + 0.6 * k)); }
        else if (f.dive > 0) c.st.move = 'tumble';
        else if (f.shake > 0) c.st.move = 'panic';
        else if (phase === 'over') c.st.move = f.stomped ? 'sulk' : 'cheer';
        else c.st.move = Math.hypot(f.vx, f.vz) > 0.6 ? 'run' : Math.hypot(f.x - gi.x, f.z - gi.z) < 9 ? 'panic' : 'stand';
        c.st.rate = 14; c.root.visible = !(f.safe > 0 && f.flat <= 0 && Math.sin(T * 30) > 0.3); c.update(T, dt);
      }
      // tiny friends shove each other apart a little
      const ts = tinies();
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i], b = ts[j]; if (a.flat > 0 || b.flat > 0) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-4) { const k = (0.6 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }

      // the camera: from the south and above, everyone in the shot; each reel opens low in the street, looking up at the giant
      let x0 = gi.x - 3, x1 = gi.x + 3, z0 = gi.z - GS * 1.25, z1 = gi.z + 2; // (the giant stands tall: seen from the south, its head is further up the screen)
      for (const f of ts) if (f.flat <= 0) { x0 = Math.min(x0, f.x - 1.5); x1 = Math.max(x1, f.x + 1.5); z0 = Math.min(z0, f.z - 1.5); z1 = Math.max(z1, f.z + 1.5); }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dist = clamp(Math.max((x1 - x0) * 0.75, (z1 - z0) * 1.15) + 8, 24, 46) * camK;
      if (phase === 'intro' && pt > INTRO * 0.45) { tmp.set(gi.x + 3, 1.4, gi.z + 26); camPos.lerp(tmp, 1 - Math.exp(-dt * 3)); camLook.lerp(tmp.set(gi.x, GS * 1.05, gi.z), 1 - Math.exp(-dt * 3)); }
      else { tmp.set(cx, dist * 0.86, cz + dist * 0.56); camPos.lerp(tmp, 1 - Math.exp(-dt * 1.6)); camLook.lerp(tmp.set(cx, 1.5, cz - 0.5), 1 - Math.exp(-dt * 2.2)); }
      shake = Math.max(0, shake - dt * 2); const sk = shake * 0.45;
      camera.position.copy(camPos).add(tmp.set((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, 0)); camera.lookAt(camLook);
      sun.target.position.set(camLook.x, 0, camLook.z); sun.position.set(camLook.x - 30, 26 + (1 - prog) * 4, camLook.z - 40);

      // buildings that wobble, fall, and the bits that fly off them
      let bDirty = false;
      for (const b of B) { if (b.shake > 0) { b.shake = Math.max(0, b.shake - dt * 2.5); bSet(b); bDirty = true; } if (!b.alive && b.fall < 0.8) { b.fall += dt; bSet(b); bDirty = true; } }
      if (bDirty) { bMesh.instanceMatrix.needsUpdate = true; bMesh.instanceColor.needsUpdate = true; bDmg.needsUpdate = true; }
      for (let i = chunks.length - 1; i >= 0; i--) { const k = chunks[i]; k.life -= dt; if (k.life <= 0) { chunks.splice(i, 1); continue; } if (k.y > k.s * 0.5 || k.vy > 0) { k.vy -= 22 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.rx += dt * 5; if (k.y < k.s * 0.5) { k.y = k.s * 0.5; k.vy = Math.abs(k.vy) > 3 ? -k.vy * 0.3 : 0; k.vx *= 0.5; k.vz *= 0.5; } } }
      for (let i = 0; i < MAXK; i++) { const k = chunks[i]; if (!k) { chunkI.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; } const s = k.s * Math.min(1, k.life); chunkI.setMatrixAt(i, _m.compose(_p.set(k.x, k.y, k.z), _q.setFromEuler(_e.set(k.rx, k.ry, 0)), _s.set(s, s, s))); }
      chunkI.instanceMatrix.needsUpdate = true;
      for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.t += dt; d.y += dt * 1.2; if (d.t > d.life) dust.splice(i, 1); }
      for (let i = 0; i < MAXD; i++) { const d = dust[i]; if (!d) { dustI.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; } const k = d.t / d.life, s = d.s * (0.5 + k * 1.4) * (1 - k * k); dustI.setMatrixAt(i, _m.compose(_p.set(d.x, d.y, d.z), _q.identity(), _s.set(s, s * 0.8, s))); }
      dustI.instanceMatrix.needsUpdate = true;
      for (let i = prints.length - 1; i >= 0; i--) { prints[i].t += dt; if (prints[i].t > 14) prints.splice(i, 1); }
      for (let i = 0; i < MAXP; i++) { const p = prints[i]; if (!p) { printI.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; } const s = SQUASH * 0.8 * Math.min(1, p.t * 10); printI.setMatrixAt(i, _m.compose(_p.set(p.x, 0.03, p.z), _q.setFromAxisAngle(Y, p.h), _s.set(s * 0.8, 1, s * 1.15))); }
      printI.instanceMatrix.needsUpdate = true;
      let cDirty = false; for (const c of CARS) if (c.vy !== 0 || c.y > 0) { c.vy -= 20 * dt; c.y += c.vy * dt; c.rx += (c.flip ? PI : 0) * dt * 2.2; if (c.y <= 0) { c.y = 0; c.vy = 0; c.rx = c.flip ? PI : 0; } cDirty = true; }
      if (cDirty) carSet();
      // searchlights: sweep the sky, and swing onto the giant when it roars or rampages
      SL.forEach((s, i) => {
        const onG = rage || gi.roarT < 2, ax = onG ? gi.x - s.x : Math.sin(T * 0.4 + s.ph) * 30, az = onG ? gi.z - s.z : Math.cos(T * 0.3 + s.ph) * 20 - 10, ay = onG ? gi.y + GS * 1.8 : 40;
        tmp.set(ax, ay, az).normalize(); _q.setFromUnitVectors(Y, tmp); beamM.setMatrixAt(i, _m.compose(_p.set(s.x, 0, s.z), _q, _s.set(1, 1, 1)));
      });
      beamM.instanceMatrix.needsUpdate = true; beamM.material.opacity = 0.03 + prog * 0.08 + (rage ? 0.03 : 0);
      if (dirty) { dirty = false; roster(); }
    };
    // test hooks: put a tiny friend somewhere, move the giant, stomp now, end the reel
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.vx = f.vz = f.px = f.pz = 0; f.dive = 0; };
    G.giantTo = (x, z) => { gi.x = x; gi.z = z; gi.vx = gi.vz = 0; };
    G.stompNow = () => { gi.cd = 0; gi.air = 0; stomp(); };
    G.coverAt = (x, z) => !!coverAt(x, z);
    G.openSpot = () => { for (const s of streetSpots) if (!coverAt(s.x, s.z) && Math.hypot(s.x - gi.x, s.z - gi.z) > 8) return s; return streetSpots[0]; };
    G.skip = () => { if (phase === 'play' || phase === 'intro') { tR = LIMIT + 1; phase = 'play'; } };
    G.dispose = () => { for (const f of F) f.ch.dispose(); if (gi.ch) gi.ch.dispose(); for (const m of gi.mats) m.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); for (const o of own) o.dispose && o.dispose(); };
    startRound();
    return G;
  },
};
