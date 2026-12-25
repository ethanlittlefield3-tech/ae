// ---------- KAIJU NIGHT: one friend is a 200-foot version of their own body; the rest are tiny, and see it from the street ----------
// A monster movie at sunset that turns into night. EVERY SCREEN ON THE TV IS SOMEBODY'S EYES: each tiny friend sees the
// city in first person from the pavement, with the giant filling the sky; the giant looks down past its own feet at the
// streets (the big screen). Each reel one player is THE GIANT (their own character, twenty times the size).
// The giant: stick UP walks, LEFT and RIGHT turn. STOMP leaps one stride ahead and comes down on the ring. ROAR blows
// everyone near it off their feet and out of hiding. Tiny friends: stick UP runs, LEFT and RIGHT turn, DIVE rolls out
// from under a foot.
// The rule that makes hiding work: the giant's foot is wider than an alley. A foot that comes down within SOLE of a
// standing building lands on its roof instead of the street (a small building falls, a big one cracks first), so the
// alleys between buildings are safe until the giant knocks one side flat; in a RAMPAGE every building falls at once.
// The ring says which it will be: RED squashes, GREY lands on a roof. A tiny friend who is stomped lies flat, looking
// up at the sole, and comes back at the far side of town one sip lighter. A reel lasts 75 seconds; the last 20 are a RAMPAGE.
// What brings people out of the alleys: a ROCKET CRATE comes down on a parachute in an open street, every few seconds, with
// a light over it everyone can see. The first tiny friend to touch it fires the rocket: it always hits, the giant stands
// there dazed for two seconds, and it is worth 2 points. A foot on the crate flattens it.
// No physics engine: tiny friends are circles, buildings are boxes. The shell draws an empty scene; the views are drawn
// after it, a rectangle of the TV each. The cameras never roll, never jitter and never spin: people got sick on the couch.
// A footfall is one soft dip of the eyes, a dive is a duck. The giant's eyes stay at ONE height whatever it climbs or leaps
// over (its body goes up and down, the picture does not) and glide after the body; a cut to another place is a blink. To keep seven views cheap, every building is one instance of one mesh, and a
// tiny friend far away (or seen by the giant) is one instance of a little figure; only friends close by are drawn whole.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, Gp, bake } from '../chars.js';
import { pools, glowTex } from '../dress.js';
import { softPuffs } from '../puffs.js';
import { rng, shuffle } from '../rng.js';

const PI = Math.PI;
const BW = 18, ST = 7, PITCH = BW + ST;                               // a block, a street, block centre to block centre
const BXS = [-1.5, -0.5, 0.5, 1.5].map(k => k * PITCH), BZS = [-1, 0, 1].map(k => k * PITCH);
const SXS = [-2, -1, 0, 1, 2].map(k => k * PITCH), SZS = [-1.5, -0.5, 0.5, 1.5].map(k => k * PITCH); // street centre lines
const AL = 2.2, BS = (BW - AL) / 2, OFF = AL / 2 + BS / 2;            // the alley, a quarter building, its offset from the block centre
const EX = 2 * PITCH + ST / 2, EZ = 1.5 * PITCH + ST / 2;             // the edge of town
const GS = 22, G_V = 8.5, RAGE_V = 10.5, G_TURN = 1.35, AIM_D = 12, JUMP_T = 0.8, STOMP_CD = 1.0, RAGE_CD = 0.6;
const SOLE = 2.3, SQUASH = 4.6, KNOCK = 8;
const ROAR_CD = 9, ROAR_R = 20, ROAR_V = 13, SHAKE_T = 0.8;
const T_R = 0.3, T_V = 5.4, T_TURN = 2.6, EYE = 1.5, DIVE_T = 0.36, DIVE_V = 14, DIVE_CD = 1.4, FLAT_T = 3.5, SAFE_T = 2.5, RAGE = 20, NEAR = 10;
const CRATE_1 = 7, CRATE_GAP = 7, CRATE_H = 38, CRATE_V = 12, GRAB = 1.9, FLY_T = 1.1, DAZE_T = 2, ROCKET_P = 2; // the rocket crates: first one, the next one, how high and how fast it comes down, how close is a touch, the rocket's flight, the daze, the points
const SAY = {
  squash: (g, n) => [`${g} STEPPED ON ${n}`, `${n} IS A PANCAKE`, `${n} IS NOW PART OF THE SIDEWALK`, `RIP ${n}. VERY FLAT.`, `${g} FOUND ${n}`],
  roof: g => ['THAT ROOF SAVED SOMEBODY', 'WRONG FLOOR', `${g} STEPPED ON A BUILDING`, 'ROOFTOP STOMP'],
  fall: g => ['THERE GOES THE BANK', 'THAT WAS LOAD-BEARING', `${g} REZONED A BLOCK`, 'NOBODY HIDE THERE AGAIN'],
  roar: g => [`${g} ROARS`, 'EVERYBODY OUT', 'THE WINDOWS BROKE', 'COME OUT COME OUT'],
  dodge: n => [`${n} DOVE CLEAR`, `${n} ROLLED OUT OF IT`, `NOT TODAY, ${n} SAYS`],
  miss: ['MISSED', 'NOBODY THERE', 'A VERY LOUD MISS'],
  rocket: (n, g) => [`${n} HIT ${g} WITH A ROCKET`, `${g} DID NOT LIKE THAT`, `${n} FIRED AT ${g}`, `RIGHT IN THE CHEST, ${n}`],
  crate: ['THE ARMY SENT A ROCKET', 'ROCKET CRATE COMING DOWN', 'SOMEBODY GET THAT ROCKET'],
  crush: g => [`${g} STEPPED ON THE ROCKET`, 'NO ROCKET FOR YOU'],
  rage: g => ['EVERY STOMP KNOCKS A BUILDING DOWN NOW'],
};
const TAGLINE = ['TONIGHT ONLY', 'IN TERRIFYING 3-D', 'NOW SHOWING', 'THE CITY WILL NEVER BE THE SAME', 'SEE IT WITH SOMEONE BRAVE'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = (x, z) => Math.sqrt(x * x + z * z); // (Math.hypot makes garbage, and this is asked thousands of times a second)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export default {
  id: 'kaiju', title: 'KAIJU NIGHT', color: '#FF5E3A', phoneBg: '#120818', music: 'robot', musicVol: 0.42,
  tagline: 'One of you is two hundred feet tall. The rest of you are looking up.',
  tags: ['First person', 'One giant vs everyone', '3 rounds'],
  story: 'One of you is a giant monster. Everyone else is tiny and has to hide.',
  how: ['THE GIANT: walk, and STOMP on the ring in front of you. ROAR knocks people over.', 'TINY: run into the alleys. The giant\'s foot does not fit. Red ring on you? DIVE.', 'First to a ROCKET CRATE fires it and dazes the giant.', 'The giant can knock buildings down, so keep moving.'],
  phone: 'Stick up: walk\nStick left and right: turn\n\nTINY: DIVE\nGIANT: STOMP and ROAR',
  drinks: 'Stomped: drink 1. If most of you survive, the giant drinks 3. Most points hands out 2.',
  wins: 'Most points: a round not stomped 3, a rocket 2. The giant: 1 a stomp.',

  create(ctx) {
    const { players, hud, renderer } = ctx, n = players.length, TEST = ctx.test, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const ROUNDS = n === 1 ? 1 : Math.max(1, Math.min(n, ctx.opt('kjr', 3))), LIMIT = Math.max(10, ctx.opt('kjt', 75)), INTRO = TEST ? 1 : 3.6;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07060c); // what the shell draws: nothing. The views draw after it
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10);
    const world = new THREE.Scene(); world.fog = new THREE.Fog(0x5a2c50, 70, 300);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['kj-stomp', 'kenney-impact/impactPlate_heavy_002.ogg'], ['kj-roof', 'kenney-impact/impactMetal_heavy_002.ogg'], ['kj-fall', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['kj-flat', 'kenney-impact/impactPunch_heavy_001.ogg'], ['kj-step', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['kj-win', 'kenney-jingles/jingles_HIT03.ogg'], ['kj-crate', 'kenney-impact/impactWood_heavy_001.ogg'], ['kj-boom', 'kenney-scifi/explosionCrunch_002.ogg']]) ctx.sound(nm, f);
    const sfx = (nm, fb, v = 1, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : fb, v, r);
    const roarSound = () => { ctx.tone({ type: 'sawtooth', f0: 120, f1: 40, dur: 1.1, vol: 0.2 }); ctx.tone({ type: 'square', f0: 260, f1: 90, dur: 0.9, vol: 0.05 }); ctx.noise && ctx.noise({ dur: 0.9, vol: 0.16, f: 420 }); };

    // ----- light: a low red sun behind the city, a blue night coming in over the top -----
    const hemi = new THREE.HemisphereLight(0xffc6a0, 0x5a4a74, 2.2); world.add(hemi);
    const sun = new THREE.DirectionalLight(0xff9a62, 2.2); sun.position.set(-70, 60, -90); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 260 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.15; world.add(sun, sun.target);
    // the sky: one big ball, its colours painted per vertex (sunset low, night high); redone as the night goes on
    const SKY_R = 420, skyG = keep(new THREE.SphereGeometry(SKY_R, 32, 20)), skyC = new Float32Array(skyG.attributes.position.count * 3); skyG.setAttribute('color', new THREE.BufferAttribute(skyC, 3));
    const sky = new THREE.Mesh(skyG, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))); sky.renderOrder = -1; sky.frustumCulled = false; world.add(sky);
    const C = h => new THREE.Color(h);
    const DUSK = { lo: C(0xff7a3a), mid: C(0xc23a5a), hi: C(0x2a1a5a) }, NIGHT = { lo: C(0x7a2a4a), mid: C(0x2a1a4a), hi: C(0x070a20) }, RED = { lo: C(0xff3a1a), mid: C(0x9a1030), hi: C(0x200818) };
    const DIRT = new THREE.Color(0x40304c), _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color(), _c = new THREE.Color();
    let skyKey = -1;
    const paintSky = (night, rage) => {
      const key = Math.round(night * 40) * 10 + Math.round(rage * 9); if (key === skyKey) return; skyKey = key;
      const mix = k => _c.copy(DUSK[k]).lerp(NIGHT[k], night).lerp(RED[k], rage * 0.6);
      _c1.copy(mix('lo')); _c2.copy(mix('mid')); _c3.copy(mix('hi'));
      const pa = skyG.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i) / SKY_R, z = pa.getZ(i) / SKY_R; // the sun sets in the north (-z): the low sky glows brighter there
        const glow = Math.max(0, -z) * (1 - Math.abs(y)) * 0.6;
        if (y < -0.02) _c.copy(DIRT); else if (y < 0.14) _c.copy(_c1).lerp(_c2, Math.max(0, y) / 0.14 * (1 - glow)); else _c.copy(_c2).lerp(_c3, Math.min(1, (y - 0.14) / 0.5));
        skyC[i * 3] = _c.r; skyC[i * 3 + 1] = _c.g; skyC[i * 3 + 2] = _c.b;
      }
      skyG.attributes.color.needsUpdate = true; world.fog.color.copy(_c1).lerp(_c2, 0.6);
    };
    // a big low sun on the horizon, and a moon that rises as the night goes on
    const sunDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(34, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xffb070, fog: false, transparent: true, opacity: 0.92, depthWrite: false }))); sunDisc.position.set(-90, 22, -390); world.add(sunDisc);
    const moonDisc = new THREE.Mesh(keep(new THREE.CircleGeometry(15, 32)), keep(new THREE.MeshBasicMaterial({ color: 0xf4f0dc, fog: false, transparent: true, depthWrite: false }))); moonDisc.position.set(150, 60, -360); world.add(moonDisc);

    // ----- the ground: one painted texture (streets, sidewalks, the park, crossings) -----
    const GW = EX * 2 + 8, GD = EZ * 2 + 8;
    const ground = (() => {
      const c = document.createElement('canvas'), k = 12; c.width = Math.round(GW * k); c.height = Math.round(GD * k); const x = c.getContext('2d');
      const R = (wx, wz, w, d, col) => { x.fillStyle = col; x.fillRect((wx + GW / 2) * k, (wz + GD / 2) * k, w * k, d * k); };
      x.fillStyle = '#454854'; x.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < 9000; i++) { x.fillStyle = Math.random() < 0.5 ? '#3f424d' : '#4d505c'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3); }
      for (const sx of SXS) for (let z = -GD / 2; z < GD / 2; z += 3) R(sx - 0.1, z, 0.2, 1.6, '#f0bc48');
      for (const sz of SZS) for (let w = -GW / 2; w < GW / 2; w += 3) R(w, sz - 0.1, 1.6, 0.2, '#f0bc48');
      const h = ST / 2;
      for (const sx of SXS) for (const sz of SZS) { R(sx - h, sz - h, ST, ST, '#454854'); for (let i = -4; i <= 4; i++) { R(sx + i * 0.7 - 0.2, sz - h - 2.2, 0.4, 1.8, '#cfcdc6'); R(sx + i * 0.7 - 0.2, sz + h + 0.4, 0.4, 1.8, '#cfcdc6'); R(sx - h - 2.2, sz + i * 0.7 - 0.2, 1.8, 0.4, '#cfcdc6'); R(sx + h + 0.4, sz + i * 0.7 - 0.2, 1.8, 0.4, '#cfcdc6'); } }
      return { c, x, R };
    })();
    const groundTx = keep(new THREE.CanvasTexture(ground.c)); groundTx.colorSpace = THREE.SRGBColorSpace; groundTx.anisotropy = 8;
    const gMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(GW, GD)), keep(new THREE.MeshStandardMaterial({ map: groundTx, roughness: 0.95 }))); gMesh.rotation.x = -PI / 2; gMesh.receiveShadow = true; world.add(gMesh);

    // past it the same streets go on to the horizon, a block at a time: one small painted tile, and the lamps in it come on with the night
    const tile = (() => {
      const S = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, a = mk(), b = mk(), x = a.getContext('2d'), y = b.getContext('2d'), u = S / PITCH, st = ST / 2 * u;
      x.fillStyle = '#454854'; x.fillRect(0, 0, S, S); x.fillStyle = '#5f5b56'; x.fillRect(st, st, S - st * 2, S - st * 2); x.fillStyle = '#4e5448'; x.fillRect(S / 2 - 7, st, 14, S - st * 2); x.fillRect(st, S / 2 - 7, S - st * 2, 14);
      x.fillStyle = '#c89a40'; for (let i = 0; i < S; i += 32) { x.fillRect(0, i, 1.5, 16); x.fillRect(S - 1.5, i, 1.5, 16); x.fillRect(i, 0, 16, 1.5); x.fillRect(i, S - 1.5, 16, 1.5); }
      y.fillStyle = '#000'; y.fillRect(0, 0, S, S); for (const [cx, cz] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, 0], [S / 2, S]]) { const g = y.createRadialGradient(cx, cz, 0, cx, cz, 5.2 * u); g.addColorStop(0, '#ffb866'); g.addColorStop(0.35, '#8a4f1c'); g.addColorStop(1, '#000'); y.globalCompositeOperation = 'lighter'; y.fillStyle = g; y.fillRect(0, 0, S, S); }
      return [a, b].map(c => { const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36, 36); t.offset.set(0, 0.5); t.anisotropy = 8; return t; });
    })();
    const farGround = new THREE.Mesh(keep(new THREE.PlaneGeometry(36 * PITCH, 36 * PITCH).rotateX(-PI / 2)), keep(new THREE.MeshStandardMaterial({ map: tile[0], emissive: 0xffffff, emissiveMap: tile[1], emissiveIntensity: 0, roughness: 0.95 }))); farGround.position.y = -0.12; world.add(farGround);

    // ----- buildings: one instanced box for all of them; the windows are drawn by the shader from the box's own size -----
    const uNight = { value: 0 };
    const winMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }));
    winMat.customProgramCacheKey = () => 'kj-windows-6';
    winMat.onBeforeCompile = sh => {
      sh.uniforms.uNight = uNight;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSeed; attribute float aDmg; varying vec3 vKp; varying vec3 vKn; varying float vKs; varying float vKd; varying vec3 vKz;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ksc = vec3(1.0);
          #ifdef USE_INSTANCING
          ksc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          #endif
          vKp = position * ksc; vKn = normal; vKs = aSeed; vKd = aDmg; vKz = ksc;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          uniform float uNight; varying vec3 vKp; varying vec3 vKn; varying float vKs; varying float vKd; varying vec3 vKz;
          float kjH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float roof = step(0.5, vKn.y);
            float u = abs(vKn.x) > 0.5 ? vKp.z : vKp.x;
            vec2 g = vec2(u / 1.7 + 40.5, (vKp.y - 2.9) / 2.3); vec2 f = fract(g);
            float near0 = 1.0 - smoothstep(0.03, 0.11, fwidth(vKp.y) + fwidth(u));
            float sd = floor(vKs * 97.0 + 0.5); vec2 cell = floor(g) + vec2(sd + floor(vKn.x + 0.5) * 13.0, sd * 3.0 + floor(vKn.z + 0.5) * 29.0);
            float win = (1.0 - roof) * step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.78) * step(0.0, g.y) * (1.0 - step(0.95, vKd));
            float bars = near0 * max(step(abs(f.x - 0.5), 0.022), step(abs(f.y - 0.56), 0.02));
            float lit = step(0.75 - uNight * 0.4 + vKd * 0.5, kjH(cell));
            float crack = vKd * step(0.75, kjH(floor(vec2(u * 0.9, vKp.y * 0.7)) + sd));
            // the ground floor: a dark shop front with doorways, and a pale ledge over it
            float base = (1.0 - roof) * (1.0 - step(2.6, vKp.y));
            float du = fract(u / 3.4 + sd * 0.37);
            float door = base * step(0.3, du) * step(du, 0.7) * step(0.15, vKp.y) * (1.0 - step(2.1, vKp.y));
            float ledge = (1.0 - roof) * step(2.6, vKp.y) * (1.0 - step(2.9, vKp.y));
            // brick, only where a wall is close enough to see it (a tiny friend with its nose to a wall saw one flat colour);
            // it fades out by the size of a pixel on the wall, so far walls do not shimmer
            float near = (1.0 - roof) * (1.0 - smoothstep(0.025, 0.09, fwidth(vKp.y) + fwidth(u)));
            vec2 bp = vec2(u / 0.55, vKp.y / 0.26); bp.x += 0.5 * mod(floor(bp.y), 2.0); vec2 bf = fract(bp);
            float mortar = near * max(1.0 - step(0.07, bf.y), 1.0 - step(0.035, bf.x));
            diffuseColor.rgb *= (1.0 - 0.3 * mortar) * (1.0 + near * (kjH(floor(bp) + sd) - 0.5) * 0.16);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, base);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.08, 0.13), max(win, door));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.72, 0.66), ledge * 0.6);
            diffuseColor.rgb *= (1.0 - 0.35 * roof) * (1.0 - 0.7 * crack);
            // the roofs, which is most of what the giant sees: a pale parapet round the edge, tar seams, AC boxes with
            // their fans, skylights that glow as the night comes on, and a red light on each corner of a tall one
            vec2 hs = vKz.xz * 0.5, rp = vKp.xz; float edge = min(hs.x - abs(rp.x), hs.y - abs(rp.y));
            float rim = roof * (1.0 - step(0.5, edge));
            vec2 rg = rp / 3.3 + 0.5; vec2 rc = floor(rg), rf = fract(rg); float rh = kjH(rc + vec2(sd * 1.7, sd * 0.3));
            float inner = roof * step(1.6, min(hs.x - abs(rc.x * 3.3), hs.y - abs(rc.y * 3.3))) * (1.0 - step(0.95, vKd)); // only whole cells, clear of the parapet
            float box = inner * step(0.72, rh) * step(0.16, rf.x) * step(rf.x, 0.84) * step(0.22, rf.y) * step(rf.y, 0.78);
            float fan = box * step(0.36, rf.x) * step(rf.x, 0.64) * step(0.36, rf.y) * step(rf.y, 0.64);
            float sky = inner * step(0.5, rh) * (1.0 - step(0.72, rh)) * step(0.28, rf.x) * step(rf.x, 0.72) * step(0.3, rf.y) * step(rf.y, 0.7);
            float seam = roof * (1.0 - rim) * step(0.95, fract(rg.x * 1.5));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + vec3(0.05), rim);
            diffuseColor.rgb *= 1.0 - 0.22 * seam;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.58, 0.6), box);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.16, 0.18), fan);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.27, 0.35), sky);
            totalEmissiveRadiance += sky * vec3(1.0, 0.78, 0.45) * (0.12 + uNight * 0.75);
            float corner = roof * step(14.0, vKz.y) * step(hs.x - 0.7, abs(rp.x)) * step(hs.y - 0.7, abs(rp.y));
            totalEmissiveRadiance += corner * vec3(1.0, 0.12, 0.08) * (0.4 + uNight * 1.6);
            vec3 glowC = mix(vec3(1.0, 0.72, 0.38), vec3(0.7, 0.86, 1.0), step(0.6, kjH(vec2(sd, 1.0))));
            // close to, a lit window is a room: a blind half down, a warm lamp low in it, bars across it (it was a blank white card)
            float blind = step(f.y, 0.78) * step(0.78 - 0.5 * kjH(cell + 7.0), f.y); float room = mix(1.0, mix(0.5 + 0.5 * smoothstep(0.75, 0.0, length((f - vec2(0.3 + 0.4 * kjH(cell + 3.0), 0.3)) * vec2(1.3, 1.0))), 0.42, blind), near0) * (1.0 - bars);
            // the shop fronts the same way: a frame with a door in it, an awning's shade along the top, shelves with things on them
            vec2 dq = vec2((du - 0.3) / 0.4, (vKp.y - 0.15) / 1.95); vec2 sg = vec2(dq.x * 9.0, dq.y * 5.0); float dh = kjH(floor(sg) + sd);
            float dbar = near0 * max(max(step(abs(dq.x - 0.62), 0.02), step(abs(dq.y - 0.76), 0.016)), max(step(dq.x, 0.035), step(0.965, dq.x)));
            float ware = near0 * step(dq.x, 0.6) * step(dq.y, 0.6) * step(0.08, fract(sg.y)) * step(fract(sg.y), 0.3 + 0.6 * dh) * step(0.14, fract(sg.x)) * step(0.3, dh);
            float shop = mix(1.0, (0.4 + 0.6 * smoothstep(0.0, 1.0, dq.y)) * (1.0 - 0.72 * ware), near0) * (1.0 - dbar);
            vec3 sign = mix(vec3(1.0, 0.8, 0.5), mix(vec3(1.0, 0.45, 0.4), vec3(0.45, 0.9, 1.0), step(0.5, kjH(vec2(sd, 5.0)))), near0 * step(0.76, dq.y));
            totalEmissiveRadiance += (win * lit * room * glowC + door * shop * step(0.4, kjH(vec2(floor(u / 3.4 + sd * 0.37), sd))) * sign * (1.0 - vKd)) * (0.35 + uNight * 0.9); }`);
    };
    const TINTS = [0xc9b8a0, 0xb07a62, 0x8f9fae, 0xd4c7ae, 0x9a7b6c, 0x7f8e86, 0xb9a48a, 0xa8907c, 0x9c8aa8];
    // the blocks: most are four buildings with a cross of alleys, some two with one alley, one a lone tower, one the park
    const kinds = shuffle(['park', 'tower', 'two', 'two', 'two', 'four', 'four', 'four', 'four', 'four', 'four', 'four'], rnd);
    const LOTS = [], HIDES = [];
    let cityVer = 0;
    let park = null;
    BXS.forEach((bx, ix) => BZS.forEach((bz, iz) => {
      const kd = kinds[ix * 3 + iz];
      if (kd === 'park') { park = { x: bx, z: bz }; return; }
      if (kd === 'tower') { LOTS.push({ x: bx, z: bz, w: BW - 1.5, d: BW - 1.5, h: 17 + rnd() * 4, hp: 3 }); return; }
      if (kd === 'two') { const along = rnd() < 0.5; for (const s of [-1, 1]) LOTS.push(along ? { x: bx + s * OFF, z: bz, w: BS, d: BW, h: 7 + rnd() * 6, hp: 2 } : { x: bx, z: bz + s * OFF, w: BW, d: BS, h: 7 + rnd() * 6, hp: 2 }); for (const t of [-5, 0, 5]) HIDES.push(along ? { x: bx, z: bz + t, bx, bz, ents: [[bx, bz - BW / 2 - 1], [bx, bz + BW / 2 + 1]] } : { x: bx + t, z: bz, bx, bz, ents: [[bx - BW / 2 - 1, bz], [bx + BW / 2 + 1, bz]] }); return; }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) LOTS.push({ x: bx + sx * OFF, z: bz + sz * OFF, w: BS, d: BS, h: 5.5 + rnd() * 6.5, hp: 1 });
      { const ents = [[bx - BW / 2 - 1, bz], [bx + BW / 2 + 1, bz], [bx, bz - BW / 2 - 1], [bx, bz + BW / 2 + 1]]; for (const [ox, oz] of [[0, 0], [4.5, 0], [-4.5, 0], [0, 4.5], [0, -4.5]]) HIDES.push({ x: bx + ox, z: bz + oz, bx, bz, ents }); }
    }));
    if (park) { ground.R(park.x - BW / 2, park.z - BW / 2, BW, BW, '#3f6a34'); ground.R(park.x - 1, park.z - BW / 2, 2, BW, '#b9a47a'); ground.R(park.x - BW / 2, park.z - 1, BW, 2, '#b9a47a'); }
    for (const l of LOTS) ground.R(l.x - l.w / 2 - 0.7, l.z - l.d / 2 - 0.7, l.w + 1.4, l.d + 1.4, '#77736c');
    for (const l of LOTS) ground.R(l.x - l.w / 2, l.z - l.d / 2, l.w, l.d, '#5e5a54');
    groundTx.needsUpdate = true;
    // the skyline out past the edge of town rides in the same mesh: dark towers with lit windows, all the way round
    const FAR = []; for (let i = 0; i < 90; i++) { const a = rnd() * PI * 2, r = 96 + rnd() * 74; FAR.push({ x: Math.cos(a) * r * 1.15, z: Math.sin(a) * r, w: 9 + rnd() * 12, d: 9 + rnd() * 12, h: 9 + rnd() * (8 + (r - 96) * 0.5) }); }
    for (let i = 0; i < 70; i++) { const a = rnd() * PI * 2, r = 74 + rnd() * 34, x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r; if (Math.abs(x) < 2.5 * PITCH + 17 && Math.abs(z) < 2 * PITCH + 17) continue; FAR.push({ x, z, w: 8 + rnd() * 9, d: 8 + rnd() * 9, h: 4 + rnd() * 8, near: true }); }
    // the next blocks over: low houses on the same grid, so the giant at the edge of town looks down on more town, not on a dark
    // plain with towers taller than its own eyes leaning in from the top of the picture
    for (let ix = -2.5; ix <= 2.5; ix++) for (let iz = -2; iz <= 2; iz++) { if (Math.abs(ix) < 2 && Math.abs(iz) < 2) continue;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = ix * PITCH + sx * OFF, z = iz * PITCH + sz * OFF; FAR.push({ x, z, w: BS, d: BS, h: 3.5 + rnd() * 4.5, near: true }); ground.R(x - BS / 2 - 0.7, z - BS / 2 - 0.7, BS + 1.4, BS + 1.4, '#5f5b56'); } }
    const NB = LOTS.length, NALL = NB + FAR.length;
    const bGeo = keep(new THREE.BoxGeometry(1, 1, 1)); bGeo.translate(0, 0.5, 0);
    bGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(NALL).map(() => rnd()), 1)); bGeo.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(NALL), 1));
    const bMesh = new THREE.InstancedMesh(bGeo, winMat, NALL); bMesh.castShadow = bMesh.receiveShadow = true; bMesh.frustumCulled = false; world.add(bMesh);
    const B = LOTS.map((l, i) => ({ ...l, i, max: l.hp, alive: true, fall: 0, shake: 0, tint: new THREE.Color(TINTS[Math.floor(rnd() * TINTS.length)]) }));
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    const bDmg = bGeo.attributes.aDmg;
    const bSet = b => {
      const k = b.alive ? 1 : Math.max(0.06, 1 - b.fall * 1.25), h = b.alive ? b.h : Math.max(0.9, b.h * k);
      const sx = b.shake > 0 ? Math.sin(b.shake * 70) * 0.25 * b.shake : 0;
      bMesh.setMatrixAt(b.i, _m.compose(_p.set(b.x + sx, 0, b.z), _q.identity(), _s.set(b.w, h, b.d)));
      bMesh.setColorAt(b.i, _c.copy(b.tint).multiplyScalar(b.alive ? 1 : 0.5)); bDmg.setX(b.i, b.alive ? 1 - b.hp / b.max : 1);
    };
    B.forEach(bSet); FAR.forEach((f, i) => { bMesh.setMatrixAt(NB + i, _m.compose(_p.set(f.x, 0, f.z), _q.identity(), _s.set(f.w, f.h, f.d))); bMesh.setColorAt(NB + i, f.near ? _c.setHex(TINTS[i % TINTS.length]).multiplyScalar(0.62) : _c.setHex(0x4a4058)); });
    const bFlush = () => { bMesh.instanceMatrix.needsUpdate = true; bMesh.instanceColor.needsUpdate = true; bDmg.needsUpdate = true; }; bFlush();
    // the park's trees and fountain, and the lamp posts: one baked group; the lamps' bulbs glow as one more mesh
    let lampGlow = null;
    {
      const deco = new THREE.Group(), bulbs = [];
      const tree = (x, z, s) => Gp(P(new THREE.CylinderGeometry(0.15 * s, 0.2 * s, 1.2 * s, 6), 0x5a3e28, [x, 0.6 * s, z]), P(new THREE.IcosahedronGeometry(0.95 * s, 0), 0x2f6a36, [x, 1.7 * s, z]));
      if (park) {
        for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, r = 5 + (i % 2) * 2.6; deco.add(tree(park.x + Math.cos(a) * r, park.z + Math.sin(a) * r, 1.6 + rnd() * 0.7)); }
        deco.add(P(new THREE.CylinderGeometry(2, 2.3, 0.7, 16), 0x9a958c, [park.x, 0.35, park.z]), P(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 16), 0x4a8ac8, [park.x, 0.72, park.z]));
      }
      for (const sx of SXS) for (const sz of SZS) for (const [a, b] of [[1, 1], [-1, -1]]) { const x = sx + a * (ST / 2 + 0.5), z = sz + b * (ST / 2 + 0.5); deco.add(P(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 5), 0x2a2a30, [x, 2.1, z])); bulbs.push([x, z]); }
      // the army's roadblock: striped barriers along the line nobody crosses
      const bar = (x, z, along, k) => deco.add(P(new THREE.BoxGeometry(along ? 3.1 : 0.5, 0.95, along ? 0.5 : 3.1), k % 2 ? 0xe8e2d4 : 0xe86a2a, [x, 0.48, z]));
      for (let i = 0, x = -EX + 2; x < EX; x += 3.7, i++) { bar(x, -EZ - 0.35, true, i); bar(x, EZ + 0.35, true, i); }
      for (let i = 0, z = -EZ + 2; z < EZ; z += 3.7, i++) { bar(-EX - 0.35, z, false, i); bar(EX + 0.35, z, false, i); }
      bake(deco, [], { shadows: false }); world.add(deco);
      const lampI = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.3, 6, 5)), keep(new THREE.MeshBasicMaterial({ color: 0xffd890, fog: false })), bulbs.length); lampI.frustumCulled = false;
      bulbs.forEach(([x, z], i) => lampI.setMatrixAt(i, _m.makeTranslation(x, 4.3, z))); world.add(lampI);
      // each lamp lights its corner of the street: from up where the giant stands, the street grid shows at night
      lampGlow = pools(keep, bulbs.map(([x, z]) => [x, z, 5.4, 5.4, 0xffa850, 0.9]), { y: 0.05 }); world.add(lampGlow);
    }

    // ----- cars parked along the streets: they flip when a foot lands near them -----
    const CARS = [];
    for (let i = 0; i < 26; i++) { const alongX = rnd() < 0.5, lane = (rnd() < 0.5 ? -1 : 1) * 2.5; const x = alongX ? -EX + 6 + rnd() * (EX * 2 - 12) : SXS[Math.floor(rnd() * SXS.length)] + lane, z = alongX ? SZS[Math.floor(rnd() * SZS.length)] + lane : -EZ + 6 + rnd() * (EZ * 2 - 12); CARS.push({ x, z, h: alongX ? PI / 2 : 0, y: 0, vy: 0, rx: 0, flip: 0, col: [0xd8342a, 0x3a7ad8, 0xe8c23a, 0xeeeeee, 0x3aa85a, 0x2a2a30][i % 6] }); }
    const carGeo = (() => {
      const paint = (g0, r, gg, b) => { const g = g0.index ? g0.toNonIndexed() : g0; if (g !== g0) g0.dispose(); const k = g.attributes.position.count, c = new Float32Array(k * 3); for (let i = 0; i < k; i++) c.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
      const parts = [paint(new THREE.BoxGeometry(1.9, 0.75, 4.2).translate(0, 0.7, 0), 1, 1, 1), paint(new THREE.BoxGeometry(1.7, 0.6, 2.2).translate(0, 1.35, -0.2), 0.12, 0.15, 0.2)];
      for (const [x, z] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.3], [0.95, -1.3]]) parts.push(paint(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10).rotateZ(PI / 2).translate(x, 0.38, z), 0.08, 0.08, 0.08));
      const g = keep(mergeGeometries(parts)); parts.forEach(p => p.dispose()); return g;
    })();
    const carM = new THREE.InstancedMesh(carGeo, keep(new THREE.MeshStandardMaterial({ roughness: 0.55, vertexColors: true })), CARS.length); carM.castShadow = true; carM.frustumCulled = false; world.add(carM);
    CARS.forEach((c, i) => carM.setColorAt(i, _c.setHex(c.col)));
    const carSet = () => { CARS.forEach((c, i) => { _q.setFromEuler(_e.set(c.rx, c.h, 0)); carM.setMatrixAt(i, _m.compose(_p.set(c.x, c.y + (c.flip && c.y === 0 ? 1.7 : 0), c.z), _q, _s.set(1, 1, 1))); }); carM.instanceMatrix.needsUpdate = true; };
    carSet();

    // ----- searchlights at the edge of town: pale cones that sweep the sky, then find the giant -----
    const SL = [{ x: -EX - 6, z: -EZ - 4 }, { x: EX + 6, z: -EZ - 2 }, { x: -EX - 4, z: EZ + 6 }, { x: EX + 4, z: EZ + 4 }].map((s, i) => ({ ...s, ph: i * 1.7 }));
    const beamM = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(6, 0.6, 170, 16, 1, true).translate(0, 85, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })), SL.length);
    beamM.frustumCulled = false; world.add(beamM);

    // ----- pools drawn as instances: footprints, dust, chunks of building -----
    const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(keep(geo), keep(mat), count); m.frustumCulled = false; m.count = 0; m.visible = false; world.add(m); return m; };
    const MAXP = 20, MAXD = 40, MAXK = 150, RUB = 9; // RUB: pieces that stay on a fallen building's lot
    const printI = inst(new THREE.CircleGeometry(1, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x14100e, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAXP);
    const dustP = softPuffs(MAXD, keep, { detail: 9, soft: 1.3 }); world.add(dustP.mesh);
    const chunkI = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), NB * RUB + MAXK); chunkI.castShadow = true; // the rubble first (written once, when a building falls), then the pieces in the air
    let rubN = 0; const GREY = new THREE.Color(0x8a7f72); for (let i = 0; i < NB * RUB + MAXK; i++) chunkI.setColorAt(i, GREY);
    const prints = [], dust = [], chunks = [];
    // the rocket crate (a box, with its parachute until it lands), the light over it, the rocket, and its bang
    const tinted = (g0, hex) => { const g = g0.index ? g0.toNonIndexed() : g0; if (g !== g0) g0.dispose(); const k = g.attributes.position.count, c = new Float32Array(k * 3); _c.setHex(hex); for (let i = 0; i < k; i++) c.set([_c.r, _c.g, _c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const join = parts => { const g = keep(mergeGeometries(parts)); parts.forEach(p => p.dispose()); return g; };
    const box = (w, h, d, x, y, z, hex) => tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
    const crateBits = () => [box(1.9, 1.5, 1.9, 0, 0.75, 0, 0x5a7a3a), box(2, 0.2, 2, 0, 0.25, 0, 0xffd23a), box(2, 0.2, 2, 0, 1.25, 0, 0xffd23a), box(0.3, 1.52, 2, 0, 0.76, 0, 0xffd23a), tinted(new THREE.CylinderGeometry(0.24, 0.24, 2.3, 8).rotateX(PI / 2).translate(0, 1.75, 0), 0xe8e2d4), tinted(new THREE.ConeGeometry(0.24, 0.6, 8).rotateX(PI / 2).translate(0, 1.75, 1.4), 0xff3b30)];
    const chuteBits = [0, 1, 2, 3, 4, 5, 6, 7].map(i => tinted(new THREE.SphereGeometry(4, 2, 5, i * PI / 4, PI / 4, 0, PI * 0.42).translate(0, 5.2, 0), i % 2 ? 0xf4ecd8 : 0xff5e3a));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) chuteBits.push(tinted(new THREE.CylinderGeometry(0.05, 0.05, 5.4, 3).rotateZ(-x * 0.33).rotateX(z * 0.33).translate(x * 1.75, 3.9, z * 1.75), 0xe8e2d4));
    const crateDown = join(crateBits()), crateFall = join([...crateBits(), ...chuteBits]);
    const crateM = new THREE.Mesh(crateDown, keep(new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: true, side: THREE.DoubleSide, emissive: 0x6a5a3a, emissiveIntensity: 0.7 }))); crateM.castShadow = true; crateM.visible = false; world.add(crateM);
    const lightM = keep(new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, forceSinglePass: true }));
    const light = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.8, 1.5, 60, 14, 1, true).translate(0, 30, 0)), lightM); light.visible = false; light.renderOrder = 4; world.add(light);
    const rocketM = new THREE.Mesh(join([tinted(new THREE.CylinderGeometry(0.45, 0.45, 3, 8).rotateX(PI / 2), 0xf4ecd8), tinted(new THREE.ConeGeometry(0.45, 1.1, 8).rotateX(PI / 2).translate(0, 0, 2), 0xff3b30), box(1.7, 0.12, 0.8, 0, 0, -1.3, 0xff3b30), box(0.12, 1.7, 0.8, 0, 0, -1.3, 0xff3b30), tinted(new THREE.ConeGeometry(0.42, 2.4, 8).rotateX(-PI / 2).translate(0, 0, -2.7), 0xffc83a)]), keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); rocketM.visible = false; world.add(rocketM);
    const boomMat = keep(new THREE.SpriteMaterial({ map: glowTex(keep, { falloff: 1.3 }), color: 0xffc070, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false })), boomM = new THREE.Sprite(boomMat); boomM.renderOrder = 5; boomM.visible = false; world.add(boomM);
    // the giant's own foot, for the giant's own eyes: it comes down on the ring (its body is not drawn in its own picture)
    const bootMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true }));
    const boot = new THREE.Mesh(join([tinted(new THREE.CylinderGeometry(1, 1.05, 1, 20).scale(2.35, 1, 3.8).translate(0, 0.5, 0.6), 0xf0e8dc), tinted(new THREE.SphereGeometry(1, 12, 8, 0, PI * 2, 0, PI / 2).scale(2.15, 2.3, 3.5).translate(0, 1, 0.6), 0xffffff), tinted(new THREE.CylinderGeometry(1.55, 1.8, 3.2, 12).translate(0, 3, -1.3), 0xffffff), tinted(new THREE.TorusGeometry(1.6, 0.35, 6, 16).rotateX(PI / 2).translate(0, 4.6, -1.3), 0xf0e8dc), box(2.6, 0.25, 0.5, 0, 3.2, 1.2, 0xf0e8dc), box(2.6, 0.25, 0.5, 0, 2.95, 2.1, 0xf0e8dc)]), bootMat); boot.visible = false; world.add(boot);
    // the giant's ring: where the foot comes down. Red squashes; grey lands on a roof
    const ringM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(SQUASH * 0.88, SQUASH, 48).rotateX(-PI / 2)), ringM); ring.renderOrder = 3; world.add(ring);
    const fillM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.28, depthWrite: false, fog: false }));
    const fill = new THREE.Mesh(keep(new THREE.CircleGeometry(SQUASH, 40).rotateX(-PI / 2)), fillM); fill.renderOrder = 2; world.add(fill);
    const roarM = keep(new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const roarRing = new THREE.Mesh(keep(new THREE.TorusGeometry(1, 0.035, 6, 48).rotateX(PI / 2)), roarM); roarRing.visible = false; world.add(roarRing);
    // with shadows off, the giant still darkens the street under it
    const blobM = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
    const blob = new THREE.Mesh(keep(new THREE.CircleGeometry(GS * 0.42, 28).rotateX(-PI / 2)), blobM); blob.renderOrder = 1; blob.visible = !L.sh; world.add(blob);

    // ----- the people -----
    const F = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: false }); // (no shadows of their own: next to the giant's, nobody would see them)
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.5 }); tag.position.y = ch.height + 0.45; ch.root.add(tag); world.add(ch.root);
      return { seat, i, ch, tag, col: new THREE.Color(ctx.color(seat)), x: 0, z: 0, px: 0, pz: 0, h: 0, v: 0, pitch: 0, dive: 0, dcd: 0, ddx: 0, ddz: 0, flat: 0, safe: 0, shake: 0, quake: 0, dip: 0, w: 0, sees: false, rk: 0, went: 0, deep: false, deepT: 0, stomped: 0, poseT: 0, flatAll: 0, clean: 0, stomps: 0, giantN: 0, take: 0, show: true, bot: { tx: 0, tz: 0, t: 0, side: 0, sideT: 0, lx: 0, lz: 0, chk: 0, nerve: 1, go: false } };
    });
    // a tiny friend far away (and every tiny friend in the giant's eyes) is one instance of a little figure in their colour
    const figGeo = keep(mergeGeometries([new THREE.CapsuleGeometry(0.34, 0.75, 3, 8).translate(0, 0.72, 0), new THREE.SphereGeometry(0.36, 8, 6).translate(0, 1.6, 0)].map(g => { const k = g.toNonIndexed(); g.dispose(); return k; })));
    const figM = new THREE.InstancedMesh(figGeo, keep(new THREE.MeshStandardMaterial({ roughness: 0.7 })), Math.max(1, n)); figM.frustumCulled = false; world.add(figM);
    F.forEach((f, i) => figM.setColorAt(i, f.col));
    const order = shuffle(F.map((_, i) => i), rnd);
    // the giant: the giant's own character, blown up. Solo, the city gets a stranger
    const gi = { f: null, ch: null, x: 0, z: 0, h: 0, v: 0, y: 0, hop: 0, air: 0, jx: 0, jz: 0, tx: 0, tz: 0, cd: 0, rcd: 0, roarT: 9, cheer: 0, stepT: 0, msg: '', w: 0, ex: 0, ez: 0, daze: 0, bootT: 9, by: 0 };
    const freeTag = t => { if (!t) return; t.removeFromParent(); if (t.material) { if (t.material.map) t.material.map.dispose(); t.material.dispose(); } };
    const bigFor = f => {
      if (gi.ch) { world.remove(gi.ch.root); gi.ch.dispose(); }
      const spec = f ? f.seat.spec : { head: 3, arms: 1, legs: 2, color: 4 };
      gi.ch = ctx.makeChar(spec, { shadows: L.sh }); gi.ch.root.scale.setScalar(GS); world.add(gi.ch.root);
      bootMat.color.set(f ? ctx.color(f.seat) : '#FF5E3A');
    };
    let small = []; const tinies = () => small; // everybody but the giant (made once a reel)
    const up = seat => seat.bot || seat.on; // a phone that is asleep: the giant is played for it, and doing nothing earns nothing
    const giName = () => gi.f ? gi.f.seat.name : 'THE THING';
    const GH = () => gi.ch.height * GS; // how tall the giant stands

    // ----- the city's rules -----
    const rectDist = (b, x, z) => { const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2), dz = Math.max(0, Math.abs(z - b.z) - b.d / 2); return Math.sqrt(dx * dx + dz * dz); };
    const coverAt = (x, z) => { let best = null, bd = SOLE; for (const b of B) { if (!b.alive) continue; const d = rectDist(b, x, z); if (d < bd) { bd = d; best = b; } } return best; };
    // is a tiny friend standing here out of reach of every foot that could land in the street?
    const deepAt = (x, z) => { if (!coverAt(x, z)) return false; for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, r = i % 2 ? SQUASH * 0.95 : SQUASH * 0.55, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (Math.abs(px) < EX && Math.abs(pz) < EZ && !coverAt(px, pz)) return false; } return true; };
    // the same for a hiding spot, worked out once and again only when a building falls or the city is new (bots ask all of them)
    const hideDeep = h => { if (h.ver !== cityVer) { h.ver = cityVer; h.deep = deepAt(h.x, h.z); } return h.deep; };
    // can this tiny friend see the giant's head over the roofs? (if not, looking up shows nothing but the wall in front of it)
    const seesIt = f => {
      const hx = gi.x - f.x, hz = gi.z - f.z, hy = gi.y + GH() * 0.86 - EYE;
      for (const b of B) {
        if (!b.alive) continue; let t0 = 0, t1 = 1;
        for (const [p, d, c, w] of [[f.x, hx, b.x, b.w / 2], [f.z, hz, b.z, b.d / 2]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p - c) > w) t1 = -1; continue; } const a = (c - w - p) / d, e = (c + w - p) / d; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); }
        if (t0 < t1 && EYE + hy * t0 < b.h) return false;
      }
      return true;
    };
    const roofAt = (x, z) => { let h = 0; for (const b of B) if (b.alive && rectDist(b, x, z) < 2) h = Math.max(h, b.h); return h; };
    const pushOut = (o, r) => {
      for (const b of B) {
        if (!b.alive) continue;
        const dx = o.x - b.x, dz = o.z - b.z, hw = b.w / 2, hd = b.d / 2, cx = clamp(dx, -hw, hw), cz = clamp(dz, -hd, hd), ex = dx - cx, ez = dz - cz, d2 = ex * ex + ez * ez;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); o.x += ex / d * (r - d); o.z += ez / d * (r - d); }
        else if (hw - Math.abs(dx) < hd - Math.abs(dz)) o.x = b.x + Math.sign(dx || 1) * (hw + r); else o.z = b.z + Math.sign(dz || 1) * (hd + r);
      }
      for (const c of CARS) { if (c.flip) continue; const dx = o.x - c.x, dz = o.z - c.z, d = hyp(dx, dz), m = r + 1.3; if (d < m && d > 1e-4) { o.x += dx / d * (m - d); o.z += dz / d * (m - d); } }
      o.x = clamp(o.x, -EX + r, EX - r); o.z = clamp(o.z, -EZ + r, EZ - r);
    };
    const streetSpots = []; for (const x of SXS) for (const z of SZS) streetSpots.push({ x, z }); for (const x of SXS) for (const z of BZS) streetSpots.push({ x, z }); for (const x of BXS) for (const z of SZS) streetSpots.push({ x, z });
    const farSpot = () => { let best = streetSpots[0], bd = -1; for (const s of streetSpots) { const d = hyp(s.x - gi.x, s.z - gi.z) + Math.random() * 12 - F.filter(f => f !== gi.f && f.flat <= 0 && hyp(f.x - s.x, f.z - s.z) < 3).length * 9; if (d > bd) { bd = d; best = s; } } return best; };
    const aimPt = out => { out.x = clamp(gi.x + Math.sin(gi.h) * AIM_D, -EX + 1, EX - 1); out.z = clamp(gi.z + Math.cos(gi.h) * AIM_D, -EZ + 1, EZ - 1); return out; };
    const AIM = { x: 0, z: 0 };

    // ----- the TV: a screen per player, and a strip of movie over the top -----
    hud.innerHTML = `<div class="kj-panels"></div><div class="kj-board"><h4>KAIJU NIGHT</h4><div class="kj-roster"></div></div>
      <div class="kj-top"><span class="kj-reel"></span><span class="kj-clock">1:15</span><span class="kj-surv"></span></div>
      <div class="kj-say"></div><div class="kj-rage">RAMPAGE</div>
      <div class="kj-title"><small></small><b>ATTACK OF THE</b><big></big><i></i></div><div class="kj-end">THE END?</div>`;
    const $ = s => hud.querySelector(s), el = { top: $('.kj-top'), panels: $('.kj-panels'), board: $('.kj-board'), reel: $('.kj-reel'), clock: $('.kj-clock'), surv: $('.kj-surv'), roster: $('.kj-roster'), say: $('.kj-say'), rage: $('.kj-rage'), title: $('.kj-title'), end: $('.kj-end') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.4; };
    const score = f => f.clean * 3 + f.stomps + f.rk * ROCKET_P;
    const roster = () => { el.roster.innerHTML = [...F].sort((a, b) => score(b) - score(a)).map(f => `<span style="--pc:${ctx.color(f.seat)}" class="${f === gi.f ? 'big' : ''}${f.flat > 0 ? ' flat' : ''}${f !== gi.f && f.stomped === 0 ? ' clean' : ''}"><em>${esc(f.seat.name)}</em><b>${score(f)}</b></span>`).join(''); };
    const survivors = () => tinies().filter(f => f.stomped === 0).length;

    // ================= views: a rectangle of the TV each, the giant's the biggest =================
    let views = [], lay = null, W = innerWidth, H = innerHeight;
    function layoutFor(k) {
      const t = 1 / 3, q = 2 / 3;
      switch (k) {
        case 1: return { v: [[0, 0, 1, 1]], map: null };
        case 2: return { v: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]], map: null };
        case 3: return { v: [[0, 0, 0.62, 1], [0.62, 0, 0.38, 0.5], [0.62, 0.5, 0.38, 0.5]], map: null };
        case 4: return { v: [[0, 0, q, 1], [q, 0, t, t], [q, t, t, t], [q, q, t, t]], map: null }; // (four names on a board two thirds of the TV wide was an empty black panel)
        case 5: return { v: [[0, 0, q, q], [q, 0, t, t], [q, t, t, t], [q, q, t, t], [0, q, t, t]], map: [t, q, t, t] };
        case 6: return { v: [[0, 0, q, q], [q, 0, t, t], [q, t, t, t], [q, q, t, t], [0, q, t, t], [t, q, t, t]], map: null };
        default: return { v: [[0, 0, 0.5, q], [0.5, 0, 0.25, t], [0.75, 0, 0.25, t], [0.5, t, 0.25, t], [0.75, t, 0.25, t], [0, q, 0.25, t], [0.25, q, 0.25, t]], map: [0.5, q, 0.5, t] };
      }
    }
    function buildViews() {
      const vs = [...(gi.f ? [gi.f] : []), ...tinies()]; lay = layoutFor(vs.length);
      el.panels.innerHTML = ''; views = vs.map(who => {
        const big = who === gi.f, cam = new THREE.PerspectiveCamera(big ? 84 : 74, 1, big ? 1.5 : 0.12, 900); cam.rotation.order = 'YXZ';
        const p = document.createElement('div'); p.className = 'kj-p ' + (big ? 'giant' : 'tiny'); p.style.setProperty('--pc', ctx.color(who.seat));
        p.innerHTML = big
          ? `<div class="tag"><b>${esc(who.seat.name)}</b> THE GIANT</div><div class="key"><i class="r"></i>RED: YOU HIT <i class="g"></i>GREY: YOU MISS</div><div class="roar"><i></i><span>ROAR</span></div><div class="pins">${tinies().map(f => `<u style="--pc:${ctx.color(f.seat)}"><s></s>${esc(f.seat.name)}</u>`).join('')}</div><div class="sup">ROCKET CRATE</div><div class="msg"></div>`
          : `<div class="tag"><b>${esc(who.seat.name)}</b></div><div class="dir"><i>▲</i><span></span></div><div class="sup"></div><div class="cover"></div><div class="lid"></div><div class="foot">FOOT!<small>DIVE</small></div><div class="flatd">STOMPED</div><div class="msg"></div>`;
        el.panels.appendChild(p);
        const q = s => p.querySelector(s);
        return { who, big, cam, p, q: big ? { roar: q('.roar'), roarI: q('.roar i'), pins: [...p.querySelectorAll('.pins u')], sup: q('.sup'), msg: q('.msg') } : { dir: q('.dir'), dirI: q('.dir i'), dirT: q('.dir span'), cover: q('.cover'), sup: q('.sup'), lid: q('.lid'), msg: q('.msg') }, rect: [0, 0, 1, 1], txt: {}, shake: 0, dip: 0 };
      });
      place();
    }
    function place() {
      if (!lay) return; if (views[1]) views[1].p.classList.toggle('under', views.length === 2 || views.length === 3); // (the strip with the clock lay over that picture's name)
      views.forEach((v, i) => { const [x, y, w, h] = lay.v[i]; v.rect = [x * W, y * H, w * W, h * H]; v.cam.aspect = (w * W) / (h * H); v.cam.updateProjectionMatrix();
        Object.assign(v.p.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); });
      el.board.style.display = lay.map ? '' : 'none';
      if (lay.map) { const [x, y, w, h] = lay.map; Object.assign(el.board.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); Object.assign(el.top.style, { left: 'auto', right: (1 - x - w) * 100 + '%', top: y * 100 + '%' }); el.top.classList.add('inboard'); }
      else { Object.assign(el.top.style, { left: '', right: '', top: '' }); el.top.classList.remove('inboard'); }
    }
    const setTxt = (v, k, node, t) => { if (v.txt[k] !== t) { v.txt[k] = t; node.textContent = t; } };
    const setCls = (v, k, node, cls, on) => { if (v.txt[k] !== on) { v.txt[k] = on; node.classList.toggle(cls, on); } };
    const viewMsg = (f, t) => { const v = views.find(v => v.who === f); if (!v) return; v.q.msg.textContent = t; v.q.msg.classList.remove('pop'); void v.q.msg.offsetWidth; v.q.msg.classList.add('pop'); };

    const blink = f => { const v = views.find(v => v.who === f); if (!v || v.big) return; v.q.lid.classList.remove('on'); void v.q.lid.offsetWidth; v.q.lid.classList.add('on'); }; // eyes shut and open again: a cut to another place, not a swing of the picture

    let T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, rage = false, lastSec = -1, dirty = true, prog = 0, titled = false;
    const GAP = TEST ? 1e9 : CRATE_GAP, GAP_1 = TEST ? 1e9 : CRATE_1; // (the night test drops its own: G.dropCrate)
    const crate = { on: false, t: GAP_1, x: 0, z: 0, y: 0 }, fly = { by: null, t: 0, x: 0, z: 0 }; let boomT = 9;
    const G = {
      scene, camera, world, crate, declutter: false, done: false, results: [], headline: '', F, B, gi, HIDES, lands: 0, roofs: 0, AIM_D,
      get phase() { return phase; }, get round() { return round; }, get giantIdx() { return gi.f ? F.indexOf(gi.f) : -1; }, get rage() { return rage; }, get tR() { return tR; }, get survivors() { return survivors(); }, get views() { return views; }, get dazed() { return gi.daze > 0; }, get flying() { return !!fly.by; },
    };
    const giantScreen = () => { if (gi.f) { ctx.screen(gi.f.seat, { kind: 'stick', hint: 'Up: walk. Sides: turn', buttons: [{ label: 'STOMP', sub: 'lands on the ring' }, { label: 'ROAR', sub: 'knocks people over' }] }); ctx.status(gi.f.seat, { msg: 'STOMP ON EVERYONE' }); } };
    const tinyScreen = f => { ctx.screen(f.seat, { kind: 'stick', hint: 'Up: run. Sides: turn', buttons: [{ label: 'DIVE', sub: 'dodge the foot' }] }); ctx.status(f.seat, { msg: 'HIDE IN THE ALLEYS' }); };

    // everything close to where something heavy lands feels it
    const quake = (x, z, k) => { for (const f of tinies()) { const d = hyp(f.x - x, f.z - z); f.quake = Math.max(f.quake, k * clamp(1.4 - d / 45, 0, 1)); } const gv = views.find(v => v.big); if (gv) gv.shake = Math.max(gv.shake, k * 0.5); };
    function addDust(x, y, z, s, k = 1) { for (let i = 0; i < k; i++) { if (dust.length >= MAXD) dust.shift(); dust.push({ x: x + (Math.random() - 0.5) * s, y, z: z + (Math.random() - 0.5) * s, s: s * (0.5 + Math.random() * 0.5), t: 0, life: 1.2 + Math.random() * 0.8 }); } }
    function addChunks(b, k) { for (let i = 0; i < k; i++) { if (chunks.length >= MAXK) chunks.shift(); const s = 0.6 + Math.random() * 1.6; chunks.push({ x: b.x + (Math.random() - 0.5) * b.w, y: b.h * (0.3 + Math.random() * 0.7), z: b.z + (Math.random() - 0.5) * b.d, vx: (Math.random() - 0.5) * 16, vy: 4 + Math.random() * 12, vz: (Math.random() - 0.5) * 16, s, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2 }); } }
    // what is left lying there: a heap in the building's own colour, written once
    function rubble(b) {
      for (let i = 0; i < RUB; i++) { const w = 0.9 + Math.random() * 1.9; chunkI.setMatrixAt(rubN, _m.compose(_p.set(b.x + (Math.random() - 0.5) * (b.w - 1.5), 0.7 + Math.random() * 0.5, b.z + (Math.random() - 0.5) * (b.d - 1.5)), _q.setFromEuler(_e.set(Math.random() * 0.9, Math.random() * 6, Math.random() * 0.9)), _s.set(w, 0.5 + Math.random() * 0.9, w * 0.8))); chunkI.setColorAt(rubN++, _c.copy(b.tint).multiplyScalar(0.55 + Math.random() * 0.4)); }
      for (let i = 0; i < MAXK; i++) chunkI.setColorAt(rubN + i, GREY); chunkI.instanceColor.needsUpdate = true; chunkDirty = true;
    }
    let chunkDirty = false;
    // ----- the rocket crate -----
    function dropCrate() {
      const clear = s => !coverAt(s.x, s.z) && !CARS.some(c => hyp(c.x - s.x, c.z - s.z) < 3.4), ts = tinies().filter(f => f.flat <= 0);
      let best = null, bs = 1e9; for (const s of streetSpots) { if (!clear(s)) continue; const g = hyp(s.x - gi.x, s.z - gi.z); let near = 99; for (const f of ts) near = Math.min(near, hyp(s.x - f.x, s.z - f.z)); const c = Math.abs(g - 34) * 0.6 + Math.max(0, 10 - near) * 3 + near * 0.4 + rnd() * 16 + (g < 20 ? 60 : 0); if (c < bs) { bs = c; best = s; } } // away from the giant, not on top of anybody, and not a walk across town
      if (!best) { crate.t = 2; return; }
      Object.assign(crate, { on: true, x: best.x, z: best.z, y: CRATE_H }); crateM.geometry = crateFall; crateM.rotation.y = rnd() * PI;
      say(pickOf(SAY.crate)); ctx.tone({ type: 'triangle', f0: 660, f1: 990, dur: 0.25, vol: 0.05 });
      for (const f of ts) { ctx.status(f.seat, { msg: 'ROCKET CRATE! GET IT' }); ctx.vibrate(f.seat, 60); f.bot.go = Math.random() < 0.55; }
    }
    function fire(f) {
      crate.on = false; crate.t = GAP; f.rk++; fly.by = f; fly.t = 0; fly.x = f.x; fly.z = f.z; dirty = true;
      viewMsg(f, `ROCKET +${ROCKET_P}`); ctx.vibrate(f.seat, 150); ctx.status(f.seat, { msg: f.deep ? 'HIDDEN' : 'IN THE OPEN' }); ctx.noise && ctx.noise({ dur: 0.8, vol: 0.1, f: 1400 });
    }
    function hitGiant() {
      const f = fly.by; fly.by = null; gi.daze = DAZE_T; gi.cheer = 0; boomT = 0; addDust(gi.x, gi.y + GH() * 0.55, gi.z, 9, 6); sfx('kj-boom', 'thud', 0.9, 0.8);
      say(pickOf(SAY.rocket(f.seat.name, giName()))); if (gi.f) { viewMsg(gi.f, `${f.seat.name} HIT YOU`); ctx.vibrate(gi.f.seat, 400); ctx.status(gi.f.seat, { msg: 'DAZED: WAIT' }); gi.msg = ''; }
    }
    function collapse(b) {
      b.alive = false; b.fall = 0; addChunks(b, 30); addDust(b.x, 2, b.z, Math.max(b.w, b.d) * 0.9, 7); quake(b.x, b.z, 1); rubble(b);
      sfx('kj-fall', 'thud', 0.9, 0.7); say(pickOf(SAY.fall(giName()))); bSet(b); bFlush(); cityVer++; // (what is left of it covers its own lot: the ground is never painted again, that was a 3 megapixel upload in the middle of a stomp)
    }
    function land() {
      const x = gi.x, z = gi.z, b = coverAt(x, z); G.lands++; if (b) G.roofs++;
      gi.cd = (rage ? RAGE_CD : STOMP_CD) + Math.max(0, 5 - tinies().length) * 0.45; gi.bootT = 0; gi.ch.st.squash = 1; quake(x, z, 1); // (the wait: with two or three to look for, the giant catches its breath longer)
      for (const c of CARS) { const d = hyp(c.x - x, c.z - z); if (d < 10 && c.y === 0 && !c.flip) { c.vy = 13 - d; c.flip = 1; } }
      if (b) {
        b.hp = rage ? 0 : b.hp - 1; b.shake = 1; addDust(x, b.h, z, 5, 3); addChunks(b, 6); sfx('kj-roof', 'thud', 0.7, 0.6);
        if (b.hp <= 0) collapse(b); else { if (Math.random() < 0.35) say(pickOf(SAY.roof(giName()))); bSet(b); bFlush(); }
        return;
      }
      if (prints.length >= MAXP) prints.shift(); prints.push({ x, z, t: 0, h: gi.h });
      addDust(x, 0.8, z, 7, 5); sfx('kj-stomp', 'thud', 1, 0.5);
      if (crate.on && crate.y <= 0 && hyp(crate.x - x, crate.z - z) < SQUASH) { crate.on = false; crate.t = GAP; addChunks({ x: crate.x, z: crate.z, w: 2, d: 2, h: 2 }, 6); say(pickOf(SAY.crush(giName()))); }
      let hit = 0;
      for (const f of tinies()) {
        if (f.flat > 0 || phase !== 'play') continue;
        const d = hyp(f.x - x, f.z - z); if (d > KNOCK || f.safe > 0) continue;
        if (d > SQUASH) { if (f.dive <= 0 && f.shake <= 0) { f.shake = 0.5; ctx.vibrate(f.seat, 120); viewMsg(f, 'TOO CLOSE'); } continue; } // the ground jumps: everyone close is knocked off their feet for a moment
        if (f.dive > 0) { say(pickOf(SAY.dodge(f.seat.name))); viewMsg(f, 'DOVE CLEAR'); continue; }
        hit++; f.flat = FLAT_T; f.stomped++; f.flatAll++; f.dive = 0; f.v = f.px = f.pz = f.w = 0; f.pitch = 1.3; blink(f); ctx.vibrate(f.seat, 500); ctx.status(f.seat, { msg: 'STOMPED' });
        if (gi.f && up(gi.f.seat)) gi.f.stomps++;
        say(pickOf(SAY.squash(giName(), f.seat.name))); sfx('kj-flat', 'thud', 0.8, 1.2);
      }
      if (!hit && Math.random() < 0.25) say(pickOf(SAY.miss));
      if (hit) { dirty = true; el.surv.innerHTML = `SURVIVORS <b>${survivors()} / ${tinies().length}</b>`; if (gi.f) viewMsg(gi.f, hit > 1 ? `${hit} AT ONCE` : 'SQUASH'); }
    }
    function stomp() { if (gi.air > 0 || gi.cd > 0 || gi.daze > 0) return; aimPt(AIM); gi.air = JUMP_T; gi.jx = gi.x; gi.jz = gi.z; gi.tx = AIM.x; gi.tz = AIM.z; ctx.tone({ type: 'sine', f0: 180, f1: 60, dur: JUMP_T, vol: 0.06 }); }
    function roar() {
      if (gi.rcd > 0 || gi.air > 0 || gi.daze > 0) return; gi.rcd = ROAR_CD; gi.roarT = 0; gi.cheer = 1; roarSound(); quake(gi.x, gi.z, 0.7);
      let k = 0;
      for (const f of tinies()) { if (f.flat > 0) continue; const dx = f.x - gi.x, dz = f.z - gi.z, d = hyp(dx, dz); if (d > ROAR_R) continue; const v = ROAR_V * (1 - d / ROAR_R * 0.4) / (d || 1); f.px = dx * v; f.pz = dz * v; f.shake = SHAKE_T; ctx.vibrate(f.seat, 250); viewMsg(f, 'KNOCKED OVER'); k++; }
      if (k) say(pickOf(SAY.roar(giName())));
    }

    function startRound() {
      round++; phase = 'intro'; pt = INTRO; tR = 0; rage = false; lastSec = -1;
      gi.f = n === 1 ? null : F[order[(round - 1) % n]]; small = F.filter(f => f !== gi.f); bigFor(gi.f);
      // a fresh city every reel
      for (const b of B) { b.alive = true; b.hp = b.max; b.fall = 0; b.shake = 0; bSet(b); }
      cityVer++; bFlush();
      for (const c of CARS) { c.y = 0; c.vy = 0; c.rx = 0; c.flip = 0; } carSet(); prints.length = 0; dust.length = 0; chunks.length = 0; rubN = 0; chunkDirty = true; Object.assign(crate, { on: false, t: GAP_1 }); fly.by = null; boomT = 9;
      const gs = shuffle(streetSpots.filter(s => Math.abs(s.x) < EX - 8 && Math.abs(s.z) < EZ - 8), rnd)[0];
      Object.assign(gi, { x: gs.x, z: gs.z, v: 0, h: Math.atan2(-gs.x, -gs.z - 0.01), y: 0, hop: 0, air: 0, cd: 0.5, rcd: 3, roarT: 9, cheer: 0, msg: '', w: 0, daze: 0, bootT: 9 }); gi.ex = gi.x + Math.sin(gi.h) * GS * CAMF; gi.ez = gi.z + Math.cos(gi.h) * GS * CAMF;
      const spots = shuffle(streetSpots.filter(s => { const d = hyp(s.x - gi.x, s.z - gi.z); return d > 24 && d < 70; }), rnd);
      tinies().forEach((f, i) => { const s = spots[i % spots.length]; Object.assign(f, { x: s.x + (rnd() - 0.5) * 2, z: s.z + (rnd() - 0.5) * 2, v: 0, px: 0, pz: 0, dive: 0, dcd: 0, flat: 0, safe: 0, shake: 0, quake: 0, w: 0, duck: 0, went: 0, stomped: 0, pitch: 0.5 }); f.h = Math.atan2(gi.x - f.x, gi.z - f.z); f.bot.t = 0; f.ch.root.visible = true; tinyScreen(f); }); // everyone starts looking at it
      if (gi.f) { gi.f.ch.root.visible = false; gi.f.giantN++; giantScreen(); }
      buildViews();
      el.reel.textContent = `ROUND ${round} / ${ROUNDS}`; el.surv.innerHTML = `SURVIVORS <b>${tinies().length} / ${tinies().length}</b>`; el.rage.classList.remove('on'); hud.classList.remove('kj-raging'); el.end.classList.remove('on');
      el.title.querySelector('small').textContent = pickOf(TAGLINE); el.title.querySelector('big').textContent = `200-FOOT ${giName()}`; el.title.querySelector('i').textContent = gi.f ? 'Everyone else: run and hide' : 'Run and hide';
      el.title.classList.remove('on'); titled = false; // (it comes up in the frames that follow: under a brief it would play to nobody)
      ctx.brief({ title: gi.f ? `${giName()} IS THE GIANT` : 'A GIANT IS COMING', text: 'Everyone else: hide in the alleys between the buildings.', each: s => gi.f && s === gi.f.seat ? { title: 'YOU ARE THE GIANT', body: 'Stomp on everyone.\n\nStick: up walks, left and right turn\nSTOMP: lands on the ring\nROAR: knocks people over' } : { title: 'YOU ARE TINY', body: 'Hide in the alleys. The foot does not fit.\n\nStick: up runs, left and right turn\nDIVE: dodge the foot\nRocket crate: touch it to fire' } });
      dirty = true;
    }
    function endRound() {
      phase = 'over'; pt = TEST ? 1 : 3.6;
      const k = tinies().length, s = survivors();
      for (const f of tinies()) if (f.stomped === 0 && up(f.seat) && (f.seat.bot || f.went > 2)) { f.clean++; f.won = true; } else f.won = false; // (a phone nobody touched all reel has not got away with anything)
      if (gi.f && k && s > k / 2) gi.f.take += 3;
      el.end.classList.add('on'); el.rage.classList.remove('on');
      ctx.banner(`${s} OF ${k} SURVIVED`, !gi.f ? '' : s > k / 2 ? `${giName()} drinks 3` : `${giName()} stomped ${k - s}`, pt);
      sfx('kj-win', 'ding', 0.8);
      for (const f of F) ctx.screen(f.seat, { kind: 'wait', title: f === gi.f ? 'Round over' : f.stomped ? 'Stomped' : 'You survived', body: f === gi.f ? (s > k / 2 ? `Most of them got away. Drink 3.` : `You stomped ${k - s} of ${k}.`) : f.stomped ? `Stomped ${f.stomped} time${f.stomped === 1 ? '' : 's'}. Drink ${f.stomped}, 4 a game at most.` : f.won ? '3 points.' : 'You never moved. No points.' });
      dirty = true;
    }
    function finish() {
      const best = Math.max(...F.map(score)), top = F.filter(f => score(f) === best && best > 0);
      G.results = F.map(f => ({ id: f.seat.uid, take: Math.min(4, f.flatAll) + f.take, give: top.includes(f) ? 2 : 0, win: top.includes(f), note: [f.clean ? `got through ${f.clean} round${f.clean === 1 ? '' : 's'} clean` : '', f.stomps ? `stomped ${f.stomps} as the giant` : '', f.rk ? `fired ${f.rk} rocket${f.rk === 1 ? '' : 's'}` : '', f.flatAll ? `stomped ${f.flatAll}×` : '', f.take >= 3 ? 'let more than half get away' : ''].filter(Boolean).join(' · ') || 'kept their head down' }));
      G.headline = top.length ? `${top.map(f => f.seat.name).join(' & ')} ${top.length > 1 ? 'steal' : 'steals'} the picture` : 'The monster wins';
      G.done = true;
    }

    // ----- bots: they decide where to go in the world, then steer there like a player would -----
    const steer = (h, dx, dz, o) => { const d = wrap(Math.atan2(dx, dz) - h); o.x = -clamp(d * 2.2, -1, 1); o.y = Math.abs(d) < 0.5 ? 1 : Math.abs(d) < 1.3 ? 0.5 : 0.1; return o; };
    // the way to a place in a street: out of the block by the nearest alley mouth, then along the streets, a corner at a time
    const WAY = { x: 0, z: 0 }, on1 = (a, L) => L.find(s => Math.abs(a - s) < ST / 2 - 0.2);
    function road(f, x, z) {
      const vx = on1(f.x, SXS), hz = on1(f.z, SZS); WAY.x = x; WAY.z = z;
      if (vx === undefined && hz === undefined) { let bd = 1e9; const cx = BXS.reduce((a, b) => Math.abs(b - f.x) < Math.abs(a - f.x) ? b : a), cz = BZS.reduce((a, b) => Math.abs(b - f.z) < Math.abs(a - f.z) ? b : a), h = BW / 2 + 1.4; for (const [ox, oz] of [[h, 0], [-h, 0], [0, h], [0, -h]]) { if (Math.abs(ox ? f.z - cz : f.x - cx) > 1.3) continue; const d = hyp(cx + ox - f.x, cz + oz - f.z) + hyp(cx + ox - x, cz + oz - z); if (d < bd) { bd = d; WAY.x = cx + ox; WAY.z = cz + oz; } } if (bd === 1e9) { WAY.x = cx; WAY.z = cz; } return; }
      if ((vx !== undefined && Math.abs(x - vx) < ST / 2) || (hz !== undefined && Math.abs(z - hz) < ST / 2)) return;
      let bd = 1e9; for (const sx of SXS) for (const sz of SZS) { if (sx !== vx && sz !== hz) continue; const d = hyp(sx - f.x, sz - f.z); if (d < 1.5) continue; const c = d + Math.abs(sx - x) + Math.abs(sz - z); if (c < bd) { bd = c; WAY.x = sx; WAY.z = sz; } }
    }
    function unstick(f, dt, o) { const b = f.bot; if ((b.chk -= dt) <= 0) { b.chk = 0.5; if (hyp(f.x - b.lx, f.z - b.lz) < 0.7) { b.side = Math.random() < 0.5 ? -1 : 1; b.sideT = 0.7; } b.lx = f.x; b.lz = f.z; } if (b.sideT > 0) { b.sideT -= dt; o.x = b.side; o.y = 0.7; } return o; }
    function botTiny(f, dt) {
      const o = { x: 0, y: 0, p0: false }, b = f.bot; if (gi.air <= 0) b.nerve = Math.random();
      const fx = gi.air > 0 ? gi.tx : gi.x, fz = gi.air > 0 ? gi.tz : gi.z, gd = hyp(f.x - fx, f.z - fz);
      // a foot on its way down: get out from under it, and roll if it is close
      if (gi.air > 0 && gi.air < 0.55 && b.nerve > 0.2 && gd < SQUASH + 2 && !coverAt(gi.tx, gi.tz)) { steer(f.h, f.x - fx, f.z - fz, o); o.y = 1; if (gi.air < 0.32 && f.dcd <= 0 && b.nerve > 0.4) o.p0 = true; return o; }
      if (crate.on && b.go && f.stomped + f.rk < 4 && hyp(crate.x - gi.x, crate.z - gi.z) > 11) { road(f, crate.x, crate.z); return unstick(f, dt, steer(f.h, WAY.x - f.x, WAY.z - f.z, o)); }
      b.t -= dt;
      if (b.t <= 0 || !coverAt(b.tx, b.tz) || hyp(b.tx - gi.x, b.tz - gi.z) < 7) { // pick the hiding spot that is close to me and far from the giant
        let best = null, bs = 1e9; for (const h of HIDES) { if (!hideDeep(h)) continue; const s = hyp(h.x - f.x, h.z - f.z) - 0.7 * hyp(h.x - gi.x, h.z - gi.z) + Math.random() * 6; if (s < bs) { bs = s; best = h; } }
        if (best) { b.tx = best.x; b.tz = best.z; b.hide = best; } else { const s = farSpot(); b.tx = s.x; b.tz = s.z; b.hide = null; }
        b.t = 3 + Math.random() * 2.5;
      }
      let dx = b.tx - f.x, dz = b.tz - f.z; const d = hyp(dx, dz), hd = b.hide;
      if (d < 0.9 && f.deep) { if (hd) { let e = null; for (const k of hd.ents) if ((Math.abs(k[0] - f.x) < 1.2 || Math.abs(k[1] - f.z) < 1.2) && (!e || hyp(k[0] - gi.x, k[1] - gi.z) < hyp(e[0] - gi.x, e[1] - gi.z))) e = k; e = e || hd.ents[0]; steer(f.h, e[0] - f.x, e[1] - f.z, o); } o.y = 0; return o; } // hiding: hold still, and watch the way in it would come by
      if (hd && (Math.abs(f.x - hd.bx) > BW / 2 || Math.abs(f.z - hd.bz) > BW / 2 || (Math.abs(f.x - hd.x) > 1.2 && Math.abs(f.z - hd.z) > 1.2))) { let e = hd.ents[0], ed = 1e9; for (const k of hd.ents) { const q = hyp(k[0] - f.x, k[1] - f.z) + hyp(k[0] - hd.x, k[1] - hd.z); if (q < ed) { ed = q; e = k; } } if (hyp(e[0] - f.x, e[1] - f.z) > 0.8) { dx = e[0] - f.x; dz = e[1] - f.z; } } // not in its alley yet: make for the alley's mouth first
      const g0 = hyp(f.x - gi.x, f.z - gi.z); if (g0 < 14) { dx += (f.x - gi.x) / g0 * 10; dz += (f.z - gi.z) / g0 * 10; }
      if ((b.chk -= dt) <= 0) { b.chk = 0.5; if (hyp(f.x - b.lx, f.z - b.lz) < 0.7 && d > 1.5) { b.side = Math.random() < 0.5 ? -1 : 1; b.sideT = 0.9; } b.lx = f.x; b.lz = f.z; } // stuck on a wall: slide along it for a moment
      if (b.sideT > 0) { b.sideT -= dt; const t = dx; dx = dx * 0.3 - dz * b.side; dz = dz * 0.3 + t * b.side; }
      steer(f.h, dx, dz, o); if (d < 2.5) o.y = Math.min(o.y, 0.55); return o;
    }
    function botGiant(dt) {
      const o = { x: 0, y: 0, p0: false, p1: false };
      let best = null, bd = 1e9, hidden = 0; aimPt(AIM);
      for (const f of tinies()) { if (f.flat > 0 || f.safe > 0) continue; const d = hyp(f.x - gi.x, f.z - gi.z), open = !f.deep; if (d < ROAR_R * 0.8 && !open) hidden++; const s = d + (open ? 0 : 18); if (s < bd) { bd = s; best = f; } if (!coverAt(AIM.x, AIM.z) && hyp(f.x - AIM.x, f.z - AIM.z) < SQUASH - 1) o.hit = true; }
      if (!best) return o;
      const tx = best.x + Math.sin(best.h) * best.v * 0.6, tz = best.z + Math.cos(best.h) * best.v * 0.6, dx = tx - gi.x, dz = tz - gi.z, d = hyp(dx, dz), turn = wrap(Math.atan2(dx, dz) - gi.h);
      o.x = -clamp(turn * 2.5, -1, 1); o.y = Math.abs(turn) > 1 ? 0 : d > AIM_D + 1.5 ? 1 : d < AIM_D - 3 ? -0.6 : 0;
      if ((o.hit || (hyp(tx - AIM.x, tz - AIM.z) < 3.2)) && gi.cd <= 0 && Math.random() < 1 - Math.pow(0.7, dt * 60)) o.p0 = true;
      if (hidden >= 1 && gi.rcd <= 0 && Math.random() < 1 - Math.pow(0.97, dt * 60)) o.p1 = true;
      return o;
    }

    // ----- one frame -----
    const tmp = new THREE.Vector3(); let dustN = 0, ry0 = 0, bx = 0, bz = 0, bootOn = false;
    G.update = dt => {
      T += dt; pt -= dt;
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      if (phase === 'intro') { if (!titled && pt < INTRO - 0.15) { titled = true; el.title.classList.add('on'); } if (pt <= 0) { phase = 'play'; el.title.classList.remove('on'); ctx.banner('RUN', '', 0.8); } }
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
      paintSky(prog, rk); uNight.value = prog; farGround.material.emissiveIntensity = 0.1 + prog * 0.75;
      hemi.intensity = 2.2 - prog * 0.2; hemi.color.setHex(0xffc6a0).lerp(_c.setHex(0x9ab0ff), prog); sun.intensity = 2.2 - prog * 1.1; sun.color.setHex(0xff9a62).lerp(_c.setHex(0x9ab8ff), prog);
      if (lampGlow) lampGlow.material.opacity = 0.2 + prog * 0.8;
      sunDisc.position.y = 22 - prog * 70; moonDisc.position.y = 30 + prog * 80; moonDisc.material.opacity = Math.min(1, prog * 2); sunDisc.visible = prog < 0.55; moonDisc.visible = prog > 0.02;

      // ----- the giant -----
      gi.cd -= dt; gi.rcd -= dt; gi.roarT += dt; gi.cheer -= dt; gi.bootT += dt; const wasDazed = gi.daze > 0; gi.daze -= dt; if (wasDazed && gi.daze <= 0) gi.msg = '';
      let gin = { x: 0, y: 0, p0: false, p1: false };
      if (play && gi.daze <= 0) { if (!gi.f || gi.f.seat.bot || !gi.f.seat.on) gin = botGiant(dt); else { const k = ctx.ctl(gi.f.seat); gin = { x: k.x, y: k.y, p0: k.pressed(0), p1: k.pressed(1) }; } }
      if (gi.f && !gi.f.seat.bot && play && gi.daze <= 0) { const r = gi.rcd > 0 ? Math.ceil(gi.rcd) : 0, m = r ? `ROAR IN ${r}` : 'ROAR READY'; if (m !== gi.msg) { gi.msg = m; ctx.status(gi.f.seat, { msg: m }); } }
      if (gin.p0) stomp();
      if (gin.p1) roar();
      if (gi.air > 0) { // the leap: one stride ahead, down on the ring
        gi.air -= dt; const k = 1 - Math.max(0, gi.air) / JUMP_T, e = k * k * (3 - 2 * k);
        gi.x = gi.jx + (gi.tx - gi.jx) * e; gi.z = gi.jz + (gi.tz - gi.jz) * e; gi.hop = Math.sin(k * PI) * 9; gi.v = gi.w = 0;
        if (gi.air <= 0) { gi.hop = 0; land(); }
      } else {
        const gsp = (rage ? RAGE_V : G_V) * (play ? 1 : 0), want = (gin.y > 0 ? gin.y : gin.y * 0.5) * gsp;
        gi.v += (want - gi.v) * Math.min(1, dt * 4); gi.w += (-gin.x * (0.5 + 0.5 * Math.abs(gin.x)) * G_TURN * (play ? 1 : 0) - gi.w) * Math.min(1, dt * 7); gi.h = wrap(gi.h + gi.w * dt); // (the turn eases in and out: this is the biggest picture on the TV)
        gi.x = clamp(gi.x + Math.sin(gi.h) * gi.v * dt, -EX + 1, EX - 1); gi.z = clamp(gi.z + Math.cos(gi.h) * gi.v * dt, -EZ + 1, EZ - 1);
      }
      gi.y += ((gi.air > 0 ? roofAt(gi.tx, gi.tz) : roofAt(gi.x, gi.z)) - gi.y) * Math.min(1, dt * 5);
      const gc = gi.ch, gm = Math.abs(gi.v); gc.root.position.set(gi.x, gi.y + gi.hop, gi.z); gc.root.rotation.y = gi.h;
      gc.st.move = gi.air > 0 ? 'air' : gi.daze > 0 ? 'panic' : gi.cheer > 0 || phase === 'over' ? 'cheer' : gm > 0.8 ? 'stomp' : 'stand'; gc.st.rate = 7; gc.update(T, dt);
      if (gm > 0.8 && gi.air <= 0 && (gi.stepT -= dt) <= 0) { gi.stepT = 0.98; quake(gi.x, gi.z, 0.45); sfx('kj-step', 'thud', 0.35, 0.55); addDust(gi.x, 0.5, gi.z, 4, 1); } // every footfall is felt in the street
      // the ring: where the foot comes down, red for the street and grey for a roof
      if (gi.air > 0) { AIM.x = gi.tx; AIM.z = gi.tz; } else aimPt(AIM);
      const cov = coverAt(AIM.x, AIM.z), ry = cov ? cov.h + 0.15 : 0.12;
      ring.position.set(AIM.x, ry, AIM.z); fill.position.set(AIM.x, ry, AIM.z);
      ringM.color.setHex(cov ? 0xc8c8d0 : 0xff3b30); fillM.color.copy(ringM.color);
      const ready = gi.cd <= 0 && gi.air <= 0 && gi.daze <= 0;
      ringOn = play; fillOn = play && gi.air > 0;
      ringM.opacity = gi.air > 0 ? 0.95 : ready ? 0.7 + Math.sin(T * 8) * 0.15 : 0.3; fillM.opacity = gi.air > 0 ? 0.15 + 0.45 * (1 - gi.air / JUMP_T) : 0.1;
      const fs = gi.air > 0 ? 0.3 + 0.7 * (1 - gi.air / JUMP_T) : 1; fill.scale.set(fs, 1, fs);
      roarRing.visible = gi.roarT < 0.55; if (roarRing.visible) { const rr = gi.roarT / 0.55; roarRing.position.set(gi.x, 1.2, gi.z); roarRing.scale.setScalar(1 + rr * ROAR_R); roarM.opacity = (1 - rr) * 0.9; }
      blob.position.set(gi.x, gi.y + 0.08, gi.z); const bk = 1 - Math.min(1, gi.hop / 12) * 0.5; blob.scale.set(bk, 1, bk);

      // the giant's own foot: down out of the sky onto the ring, and away again
      if (gi.air > 0) { const k = clamp(1 - gi.air / JUMP_T, 0, 1); gi.by = ry + 16 * (1 - k * k); } else gi.by = ry0 + Math.max(0, gi.bootT - 0.35) * 40;
      if (gi.air > 0) { ry0 = ry; bx = AIM.x; bz = AIM.z; } bootOn = gi.air > 0 ? gi.air < JUMP_T * 0.8 : gi.bootT < 0.75;
      boot.position.set(bx, gi.by, bz); boot.rotation.y = gi.h;

      // ----- the rocket crate -----
      if (play) {
        if (!crate.on) { if (!fly.by && (crate.t -= dt) <= 0) dropCrate(); }
        else if (crate.y > 0) { crate.y = Math.max(0, crate.y - CRATE_V * dt); if (crate.y <= 0) { crateM.geometry = crateDown; sfx('kj-crate', 'thud', 0.6, 0.8); addDust(crate.x, 0.4, crate.z, 3, 2); } }
        else for (const f of tinies()) if (f.flat <= 0 && f.shake <= 0 && hyp(f.x - crate.x, f.z - crate.z) < GRAB) { fire(f); break; }
      }
      crateM.visible = light.visible = crate.on; crateM.position.set(crate.x, crate.y, crate.z); light.position.set(crate.x, 0, crate.z); lightM.opacity = 0.26 + Math.sin(T * 5) * 0.07;
      rocketM.visible = !!fly.by;
      if (fly.by) { // up over the roofs, then into the giant's chest: it always hits
        const at = (k, o) => { const u = 1 - k, hy = gi.y + gi.hop + GH() * 0.55; return o.set(u * u * fly.x + 2 * u * k * (fly.x * 0.6 + gi.x * 0.4) + k * k * gi.x, u * u * 1.5 + 2 * u * k * (hy + 16) + k * k * hy, u * u * fly.z + 2 * u * k * (fly.z * 0.6 + gi.z * 0.4) + k * k * gi.z); };
        fly.t += dt; const k = Math.min(1, fly.t / FLY_T); at(k, rocketM.position); at(Math.min(1.05, k + 0.05), tmp); rocketM.lookAt(tmp);
        if ((fly.s = (fly.s || 0) - dt) <= 0) { fly.s = 0.06; addDust(rocketM.position.x, rocketM.position.y, rocketM.position.z, 1.3, 1); }
        if (k >= 1) { if (play) hitGiant(); else fly.by = null; }
      }
      boomT += dt; boomM.visible = boomT < 0.45; if (boomM.visible) { const k = boomT / 0.45; boomM.position.set(gi.x, gi.y + GH() * 0.55, gi.z); boomM.scale.setScalar(20 + k * 34); boomMat.opacity = (1 - k) * 0.9; }

      // ----- the tiny friends -----
      for (const f of tinies()) {
        const c = f.ch;
        if (f.flat > 0) {
          f.flat -= dt;
          if (f.flat <= 0 && play) { const s = farSpot(); f.x = s.x; f.z = s.z; f.h = Math.atan2(gi.x - f.x, gi.z - f.z); f.safe = SAFE_T; f.pitch = 0.3; f.w = 0; blink(f); ctx.status(f.seat, { msg: 'YOU ARE BACK: HIDE' }); viewMsg(f, 'YOU ARE BACK: HIDE'); dirty = true; }
        }
        f.safe -= dt; f.shake -= dt; f.dcd -= dt; f.dive -= dt; f.quake = Math.max(0, f.quake - dt * 1.6);
        if ((f.deepT -= dt) <= 0) { f.deepT = 0.2; const was = f.deep; f.deep = deepAt(f.x, f.z); f.sees = seesIt(f); if (was !== f.deep && play && f.flat <= 0 && !f.seat.bot) ctx.status(f.seat, { msg: f.deep ? 'HIDDEN' : 'IN THE OPEN: HIDE' }); }
        let inp = { x: 0, y: 0, p0: false };
        if (play && f.flat <= 0) { if (f.seat.bot) inp = botTiny(f, dt); else { const k = ctx.ctl(f.seat); inp = { x: k.x, y: k.y, p0: k.pressed(0) }; } }
        if (f.shake > 0) inp = { x: 0, y: 0, p0: false };
        if (inp.p0 && f.dcd <= 0 && f.dive <= 0) { const a = f.h + (Math.abs(inp.x) > 0.7 && Math.abs(inp.y) < 0.45 ? -Math.sign(inp.x) * PI / 2 : inp.y < -0.4 ? PI : 0); f.ddx = Math.sin(a); f.ddz = Math.cos(a); f.went += 1; f.dive = DIVE_T; f.dcd = DIVE_CD; ctx.tone({ type: 'triangle', f0: 500, f1: 900, dur: 0.12, vol: 0.03 }); }
        if (f.flat <= 0) {
          let mx = 0, mz = 0;
          if (f.dive > 0) { mx = f.ddx * DIVE_V; mz = f.ddz * DIVE_V; f.v = T_V; }
          else { f.w += (-inp.x * (0.45 + 0.55 * Math.abs(inp.x)) * T_TURN - f.w) * Math.min(1, dt * 14); f.h = wrap(f.h + f.w * dt); f.went += Math.abs(f.v) * dt; const want = (inp.y > 0 ? inp.y : inp.y * 0.6) * T_V; f.v += (want - f.v) * Math.min(1, dt * 10); mx = Math.sin(f.h) * f.v; mz = Math.cos(f.h) * f.v; }
          f.x += (mx + f.px) * dt; f.z += (mz + f.pz) * dt; const pk = Math.exp(-dt * 4); f.px *= pk; f.pz *= pk;
          pushOut(f, T_R);
        }
        // how they look to everyone else: a pancake, a roll, a shake, a run
        c.root.position.set(f.x, 0, f.z); c.root.rotation.y = f.h; c.root.scale.setScalar(1);
        if (f.flat > 0) { const k = Math.min(1, (FLAT_T - f.flat) * 8); c.st.move = 'sit'; c.root.scale.set(1 + 0.6 * k, 1 - 0.88 * k, 1 + 0.6 * k); }
        else if (f.dive > 0) c.st.move = 'tumble';
        else if (f.shake > 0) c.st.move = 'panic';
        else if (phase === 'over') c.st.move = f.stomped ? 'sulk' : 'cheer';
        else c.st.move = Math.abs(f.v) > 0.6 ? 'run' : hyp(f.x - gi.x, f.z - gi.z) < 30 ? 'panic' : 'stand';
        c.st.rate = 14; f.show = !(f.safe > 0 && f.flat <= 0 && Math.sin(T * 30) > 0.3);
        f.poseT += dt; let seen = false; for (const o of F) if (o !== f && o !== gi.f && hyp(o.x - f.x, o.z - f.z) < NEAR + 1) { seen = true; break; }
        if (seen) { c.update(T, f.poseT); f.poseT = 0; } // nobody near enough to see more than a little figure: no pose to work out
      }
      // tiny friends shove each other apart a little
      const ts = tinies();
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i], b = ts[j]; if (a.flat > 0 || b.flat > 0) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz); if (d < 0.7 && d > 1e-4) { const k = (0.7 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } }

      // ----- buildings that wobble, fall, and the bits that fly off them -----
      let bDirty = false;
      for (const b of B) { if (b.shake > 0) { b.shake = Math.max(0, b.shake - dt * 2.5); bSet(b); bDirty = true; } if (!b.alive && b.fall < 0.8) { b.fall += dt; bSet(b); bDirty = true; } }
      if (bDirty) bFlush();
      for (let i = chunks.length - 1; i >= 0; i--) { const k = chunks[i]; k.life -= dt; if (k.life <= 0) { chunks.splice(i, 1); continue; } if (k.y > k.s * 0.5 || k.vy > 0) { k.vy -= 26 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.rx += dt * 5; if (k.y < k.s * 0.5) { k.y = k.s * 0.5; k.vy = Math.abs(k.vy) > 3 ? -k.vy * 0.3 : 0; k.vx *= 0.5; k.vz *= 0.5; } } }
      chunkI.count = rubN + chunks.length; chunkI.visible = chunkI.count > 0;
      chunks.forEach((k, i) => { const s = k.s * Math.min(1, k.life); chunkI.setMatrixAt(rubN + i, _m.compose(_p.set(k.x, k.y, k.z), _q.setFromEuler(_e.set(k.rx, k.ry, 0)), _s.set(s, s, s))); });
      if (chunks.length || chunkDirty) { chunkI.instanceMatrix.needsUpdate = true; chunkDirty = false; }
      for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.t += dt; d.y += dt * 2.2; if (d.t > d.life) dust.splice(i, 1); }
      _c.setHex(0xc8ac90).lerp(_c1.setHex(0x6a5f84), prog); const dustHex = _c.getHex();
      for (let i = 0; i < MAXD; i++) { const d = dust[i]; if (!d) { if (i < dustN) dustP.set(i, 0, 0, 0, 0, null, 0); continue; } const k = d.t / d.life; dustP.set(i, d.x, d.y, d.z, d.s * (0.6 + k * 1.5), dustHex, 0.8 * (1 - k) * Math.min(1, d.t * 12), 0.8); }
      dustN = dust.length; dustP.flush(); dustP.mesh.visible = dustN > 0;
      for (let i = prints.length - 1; i >= 0; i--) { prints[i].t += dt; if (prints[i].t > 16) prints.splice(i, 1); }
      printI.count = prints.length; printI.visible = prints.length > 0;
      prints.forEach((p, i) => { const s = SQUASH * 0.85 * Math.min(1, p.t * 10); printI.setMatrixAt(i, _m.compose(_p.set(p.x, 0.06, p.z), _q.setFromAxisAngle(Y, p.h), _s.set(s * 0.75, 1, s * 1.15))); });
      if (prints.length) printI.instanceMatrix.needsUpdate = true;
      let cDirty = false; for (const c of CARS) if (c.vy !== 0 || c.y > 0) { c.vy -= 24 * dt; c.y += c.vy * dt; c.rx += dt * 7; if (c.y <= 0) { c.y = 0; c.vy = 0; c.rx = PI; } cDirty = true; }
      if (cDirty) carSet();
      // searchlights: sweep the sky, and swing onto the giant when it roars or rampages
      SL.forEach((s, i) => {
        const onG = rage || gi.roarT < 2, ax = onG ? gi.x - s.x : Math.sin(T * 0.4 + s.ph) * 60 - s.x * 0.4, az = onG ? gi.z - s.z : Math.cos(T * 0.3 + s.ph) * 50 - s.z * 0.4, ay = onG ? gi.y + GH() * 0.75 : 90;
        tmp.set(ax, ay, az).normalize(); _q.setFromUnitVectors(Y, tmp); beamM.setMatrixAt(i, _m.compose(_p.set(s.x, 0, s.z), _q, _s.set(1, 1, 1)));
      });
      beamM.instanceMatrix.needsUpdate = true; beamM.material.opacity = 0.03 + prog * 0.08 + (rage ? 0.03 : 0);

      stepViews(dt, play);
      if (dirty) { dirty = false; roster(); }
    };

    // ================= the cameras, and what each screen says =================
    const CAMF = ctx.opt('kjcf', 0.28), CAMP = ctx.opt('kjcp', 0.95);
    const soft = k => { const u = clamp(k, 0, 1); return Math.sin(u * PI) * u; }; // a jolt that has just begun (1) or is over (0) moves nothing: in between, one smooth dip
    function stepViews(dt, play) {
      const gh = GH(), gHeadY = gi.y + gh * 0.82;
      for (const v of views) {
        const cam = v.cam;
        if (v.big) { // the giant's eyes: out in front of its face, looking down past its own feet at the street
          v.shake = Math.max(0, v.shake - dt * 2.5); v.dip += (soft(v.shake) - v.dip) * Math.min(1, dt * 9);
          const fx = Math.sin(gi.h), fz = Math.cos(gi.h), intro = phase === 'intro' ? clamp(pt / INTRO, 0, 1) : 0;
          const ek = 1 - Math.exp(-dt * 7); gi.ex += (gi.x + fx * GS * CAMF - gi.ex) * ek; gi.ez += (gi.z + fz * GS * CAMF - gi.ez) * ek;
          cam.position.set(gi.ex, gh * 0.9 + 3 + gi.hop * 0.1 - v.dip * 0.35, gi.ez); // one height, always: a quarter of a reel used to go by with this picture going up or down at 12 to 117 units a second
          cam.rotation.set(-(CAMP - intro * 0.62), gi.h + PI, 0);
          const r = clamp(1 - gi.rcd / ROAR_CD, 0, 1); v.q.roarI.style.transform = `scaleX(${r.toFixed(3)})`; setCls(v, 'rr', v.q.roar, 'ready', r >= 1);
          setCls(v, 'dz', v.p, 'dazed', gi.daze > 0);
          cam.updateMatrixWorld(); const w = v.rect[2], h = v.rect[3];
          { let on = false; if (crate.on && phase === 'play') { tmp.set(crate.x, crate.y + 3, crate.z).project(cam); on = tmp.z < 1 && Math.abs(tmp.x) < 0.95 && Math.abs(tmp.y) < 0.95; if (on) v.q.sup.style.transform = `translate(${((tmp.x + 1) / 2 * w).toFixed(1)}px, ${((1 - tmp.y) / 2 * h).toFixed(1)}px)`; } setCls(v, 'sp', v.q.sup, 'on', on); }
          tinies().forEach((f, i) => {
            const pin = v.q.pins[i]; if (!pin) return; tmp.set(f.x, f.flat > 0 ? 0.3 : 2.4, f.z).project(cam);
            const on = tmp.z < 1 && tmp.z > -1 && Math.abs(tmp.x) < 1.02 && Math.abs(tmp.y) < 1.02 && phase !== 'intro';
            if (on) pin.style.transform = `translate(${((tmp.x + 1) / 2 * w).toFixed(1)}px, ${((1 - tmp.y) / 2 * h).toFixed(1)}px)`;
            const st = !on ? 'off' : f.flat > 0 ? 'flat' : f.deep ? 'hid' : 'open'; if (v.txt['p' + i] !== st) { v.txt['p' + i] = st; pin.className = st; }
          });
          continue;
        }
        const f = v.who, dx = gi.x - f.x, dz = gi.z - f.z, d = hyp(dx, dz) || 1, rel = wrap(Math.atan2(dx, dz) - f.h); // rel > 0: the giant is to the left
        if (f.flat > 0) { // flat on the road, looking up at the sole
          cam.position.set(f.x, 0.3, f.z); f.duck = 0; cam.rotation.set(f.pitch, f.h + PI, 0);
        } else {
          // the eyes drift up to the giant when it is ahead: close up, you have to look almost straight up
          const top = Math.abs(f.v) > 1.5 || crate.on ? 0.4 : 0.8; // (on the run, or with a crate to find, the road stays in the picture: at 60 degrees up nobody could see where they ran)
          const want = f.sees && Math.abs(rel) < 1.25 ? clamp(Math.atan2(gHeadY * 0.62 - EYE, d) * 0.9, 0.05, top) * (1 - Math.abs(rel) / 1.25 * 0.6) : 0.06;
          f.pitch += (want - f.pitch) * Math.min(1, dt * 1.7);
          const run = Math.min(1, Math.abs(f.v) / T_V), bob = Math.sin(T * 13) * 0.015 * run, dip = f.dip += (soft(f.quake) * 0.07 + (f.shake > 0 ? 0.12 : 0) - f.dip) * Math.min(1, dt * 9); // (eased: a jolt that starts half way in must not start with a jump)
          f.duck += ((f.dive > 0 ? 0.6 : 0) - f.duck) * Math.min(1, dt * 12); // a dive ducks: down low over the road and up again, looking the same way all along
          cam.position.set(f.x, EYE + bob - dip - f.duck, f.z);
          cam.rotation.set(f.pitch, f.h + PI, 0);
        }
        // the arrow along the top says where the giant is, and how far
        const side = clamp(-rel / 1.2, -1, 1), behind = Math.abs(rel) > 1.9;
        v.q.dir.style.transform = `translateX(${(side * 30).toFixed(1)}cqw)`; v.q.dirI.style.transform = `rotate(${(-rel).toFixed(2)}rad)`;
        setTxt(v, 'dt', v.q.dirT, behind ? `BEHIND ${Math.round(d * 4)} FT` : `${Math.round(d * 4)} FT`); setCls(v, 'dn', v.q.dir, 'near', d < 26);
        // and a mark on the rocket crate: over it when it is in the picture, on the edge it lies behind when it is not
        { const on = crate.on && play && f.flat <= 0; setCls(v, 'sp', v.q.sup, 'on', on);
          if (on) { const cx = crate.x - f.x, cz = crate.z - f.z, r = wrap(Math.atan2(cx, cz) - f.h), w = v.rect[2], h = v.rect[3]; cam.updateMatrixWorld(); tmp.set(crate.x, crate.y + 3, crate.z).project(cam);
            const seen = Math.abs(r) < 1.2 && tmp.z < 1 && Math.abs(tmp.x) < 0.7, X = seen ? clamp(tmp.x, -0.48, 0.48) : r > 0 ? -0.48 : 0.48, Y1 = seen ? clamp(tmp.y, 0, 0.3) : 0.1;
            v.q.sup.style.transform = `translate(${((X + 1) / 2 * w).toFixed(1)}px, ${((1 - Y1) / 2 * h).toFixed(1)}px)`; const ft = Math.round(hyp(cx, cz) * 4 / 5) * 5; setTxt(v, 'sd', v.q.sup, seen ? `▼ ROCKET ${ft} FT` : r > 0 ? `◀ ROCKET ${ft} FT` : `ROCKET ${ft} FT ▶`); } }
        const st = f.flat > 0 ? 'flat' : f.safe > 0 ? 'safe' : f.deep ? 'hid' : 'open';
        if (v.txt.st !== st) { v.txt.st = st; v.q.cover.textContent = { flat: '', safe: 'SAFE FOR A MOMENT', hid: 'HIDDEN', open: 'IN THE OPEN' }[st]; v.p.dataset.st = st; }
        const foot = play && gi.air > 0 && f.flat <= 0 && f.safe <= 0 && !coverAt(gi.tx, gi.tz) && hyp(f.x - gi.tx, f.z - gi.tz) < SQUASH + 0.6;
        setCls(v, 'ft', v.p, 'danger', foot);
      }
    }

    // ================= drawing: each view gets its own rectangle =================
    let ringOn = false, fillOn = false;
    function drawViews(r) {
      const ac = r.autoClear, ar = r.info.autoReset, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sa = r.shadowMap.autoUpdate;
      r.autoClear = false; r.info.autoReset = false; r.setScissorTest(true); r.setClearColor(world.fog.color, 1);
      r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; // the shadows are the same in every view: draw them once a frame
      world.updateMatrixWorld(); world.matrixWorldAutoUpdate = false; // everything stands still between the views: work the matrices out once, not once a view
      // the giant's own eyes go last: the shadow map is drawn with the first view, and the giant must stand in it
      for (let vi = 0; vi < views.length; vi++) { const v = views[(vi + 1) % views.length];
        const [x, y, w, h] = v.rect, gap = 2; r.setViewport(x + gap, H - y - h + gap, w - gap * 2, h - gap * 2); r.setScissor(x + gap, H - y - h + gap, w - gap * 2, h - gap * 2);
        if (gi.ch) gi.ch.root.visible = !v.big; // its own arms and legs filled its view as one big shape: it sees the streets, and its shadow on them
        // who is drawn whole, and who is a little figure, in these eyes
        // (a whole friend is eight draws, so only the two nearest are whole)
        let n1 = 99, n2 = 99;
        if (!v.big) for (const f of F) { if (f === gi.f || f === v.who || !f.show) continue; const d = hyp(f.x - v.who.x, f.z - v.who.z); if (d < n1) { n2 = n1; n1 = d; } else if (d < n2) n2 = d; }
        F.forEach((f, i) => {
          if (f === gi.f) { figM.setMatrixAt(i, ZERO); return; }
          const dv = v.big ? 99 : hyp(f.x - v.who.x, f.z - v.who.z), whole = f !== v.who && dv < NEAR && dv <= n2;
          f.ch.root.visible = whole && f.show && dv > 0.9; f.tag.visible = dv > 3.2; // a friend standing in your face is not drawn, or a head fills the view
          if (whole || f === v.who || !f.show) figM.setMatrixAt(i, ZERO);
          else { const k = v.big ? 1.9 : 1, fl = f.flat > 0 ? 0.14 : 1, wd = f.flat > 0 ? 1.6 : 1; figM.setMatrixAt(i, _m.compose(_p.set(f.x, 0, f.z), _q.setFromAxisAngle(Y, f.h), _s.set(k * wd, k * fl, k * wd))); }
        });
        { const far = !v.big && hyp(ring.position.x - v.who.x, ring.position.z - v.who.z) > 50; ring.visible = ringOn && !far; fill.visible = fillOn && !far; } // the ring is the giant's, and a warning to whoever is near it
        figM.instanceMatrix.needsUpdate = true; boot.visible = v.big && bootOn; beamM.visible = !v.big; // (the searchlights find the giant's face: in its own eyes they were a white haze over everything)
        boomM.visible = boomT < 0.45 && !v.big; // (the bang is on the giant's own chest: not in its eyes)
        const c0 = r.info.render.calls; r.clear(); r.render(world, v.cam); v.calls = r.info.render.calls - c0;
      }
      if (gi.ch) gi.ch.root.visible = true; boot.visible = false; beamM.visible = true;
      r.setScissorTest(false); r.setViewport(0, 0, W, H); r.autoClear = ac; r.info.autoReset = ar; r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sa; world.matrixWorldAutoUpdate = true;
    }
    scene.onAfterRender = r => { try { drawViews(r); } catch (e) { console.warn('[kaiju] draw', e); } };
    G.resize = (w, h) => { W = w; H = h; place(); };
    G.onQuality = (level, Lq) => { sun.castShadow = Lq.sh; blob.visible = !Lq.sh; };

    // test hooks: put a tiny friend somewhere, put the giant's ring on a spot, stomp now, end the reel
    G.place = (i, x, z) => { const f = F[i]; f.x = x; f.z = z; f.v = f.px = f.pz = 0; f.dive = 0; f.deepT = 0; };
    G.giantTo = (x, z) => { gi.x = x; gi.z = z; gi.v = gi.w = 0; gi.air = 0; gi.hop = 0; };
    G.ringOn = (x, z) => { gi.h = x - AIM_D > -EX + 2 ? PI / 2 : -PI / 2; G.giantTo(x - Math.sin(gi.h) * AIM_D, z - Math.cos(gi.h) * AIM_D); }; // the giant stands a stride to one side, facing the spot
    G.aim = () => { const a = aimPt({}); return [a.x, a.z]; };
    G.stompNow = () => { gi.cd = 0; gi.air = 0; gi.daze = 0; stomp(); };
    G.dropCrate = (x, z) => { dropCrate(); if (x !== undefined && crate.on) { crate.x = x; crate.z = z; } return crate; }; // a rocket crate now, and where
    G.ahead = () => { const v = views.find(v => v.big); let k = 0; for (const f of FAR) if (f.near) { _p.set(f.x, f.h, f.z).project(v.cam); if (_p.z < 1 && Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1) k++; } return k; }; // how many of the houses past the edge of town the giant sees
    G.coverAt = (x, z) => !!coverAt(x, z);
    G.deepAt = deepAt;
    G.openSpot = () => { for (const s of streetSpots) if (!coverAt(s.x, s.z) && Math.abs(s.x) < EX - 8 && Math.abs(s.z) < EZ - 8) return s; return streetSpots[0]; };
    G.skip = () => { if (phase === 'play' || phase === 'intro') { tR = LIMIT + 1; phase = 'play'; } };
    G.dispose = () => {
      scene.onAfterRender = () => { };
      for (const f of F) { f.ch.dispose(); freeTag(f.tag); } if (gi.ch) gi.ch.dispose(); 
      world.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      for (const o of own) o.dispose && o.dispose();
      renderer.setScissorTest(false);
    };
    startRound();
    return G;
  },
};
