// ---------- GORILLA WARFARE: one of you is a building-sized gorilla, the rest of you live downtown ----------
// Seen from the news helicopter at sunset. Each round one player is the GORILLA (everyone gets a turn): the stick
// stomps, SMASH brings both fists down (buildings crack, then fall; people under them go flat), GRAB picks up a little
// guy and THROW sends them across town. Everyone else runs the streets: DIVE rolls out from under a fist, and crates of
// fireworks lie around: grab one and fire it at the gorilla. Enough rockets in a short time and it is DAZED.
// The gorilla's score is the damage bill. Flattened little guys are back in a few seconds, one sip lighter.
// No physics engine: people and the gorilla are circles, buildings are boxes, everything in a building is instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { rng } from '../rng.js';
import { softPuffs } from '../puffs.js';
import { framer } from '../shot.js';

const PI = Math.PI;
const XS = [-27, -18, -9, 0, 9, 18, 27], ZS = [-9, 0, 9];         // block centres (blocks are 6 wide, streets 3)
const SX = [-31.5, -22.5, -13.5, -4.5, 4.5, 13.5, 22.5, 31.5], SZ = [-13.5, -4.5, 4.5, 13.5]; // street centre lines
const BX = 32.8, BZ = 14.8;                                        // the edge of town
const APE_S = 3.1, APE_R = 1.5, MAN_R = 0.34, MAN_S = 1.9;
const APE_V = 4.8, MAN_V = 5, SMASH_R = 2.6, SMASH_D = 3.3, GRAB_D = 3.6;
const SIPS = 4, TAP = 0.22;                                        // the most sips a night of being flat costs; a press this early still counts
const FLAT_T = 4, SAFE_T = 1.6, DAZE_T = 3.5, ROCKET_WIN = 8;
const FLAT_M = 12, THROW_M = 5, CAR_M = 1;                         // the damage bill, in millions
const SAY = {
  smash: n => [`${n} IS NOT HAPPY`, 'THAT WAS LOAD-BEARING', `${n} SAYS NO TO URBAN PLANNING`, 'ZONING VIOLATION'],
  fall: n => [`${n} TOOK DOWN A TOWER`, 'THERE GOES THE NEIGHBOURHOOD', 'PROPERTY VALUES: DOWN', 'SOMEONE CALL THE INSURANCE GUY'],
  flat: (a, b) => [`${b} WAS FLATTENED`, `${a} MADE A ${b} PANCAKE`, `${b} IS NOW A SPEED BUMP`, `RIP ${b}. VERY FLAT.`],
  crush: n => [`${n} HAD A BUILDING FALL ON THEM`, `${n} WAS IN THE WRONG LOBBY`],
  grab: (a, b) => [`${a} PICKED UP ${b}`, `${b} IS A SNACK NOW`, `PUT ${b} DOWN`],
  thrown: (a, b) => [`${a} YEETED ${b}`, `${b} IS FLYING ECONOMY`, `${b} LEFT TOWN. BRIEFLY.`],
  free: n => [`${n} WRIGGLED FREE`, `${n} BIT A FINGER`],
  rocket: n => [`${n} FIRED A ROCKET`, `${n} FOUND THE FIREWORKS`],
  daze: n => [`${n} IS SEEING STARS`, 'THE GORILLA IS DAZED', 'TOWN FIGHTS BACK'],
};
const TICKER = ['MAYOR: "WE ARE LOOKING INTO IT"', 'BANANA PRICES HIT RECORD HIGH', 'INSURERS CALL IT "AN ACT OF APE"', 'LOCAL MAN STILL LOOKING FOR PARKING', 'ZOO SAYS "NOT OURS. PROBABLY."', 'TRAFFIC: BAD. ALSO A GORILLA.', 'CITY COUNCIL VOTES TO ADD MORE BUILDINGS', 'FIREWORKS STORE HAVING A VERY GOOD DAY', 'EXPERTS: "DO NOT STAND UNDER IT"', 'WEATHER: CLEAR, WITH A CHANCE OF FISTS'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const money = m => m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${Math.round(m)}M`;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export default {
  id: 'gorilla', title: 'GORILLA WARFARE', color: '#A6FF3B', phoneBg: '#120A06', music: 'gorilla', musicVol: 0.42,
  tagline: 'One of you is forty storeys of gorilla. The rest of you live here.',
  tags: ['City smash', 'One gorilla vs everyone', 'Everyone gets a turn'],
  story: 'Something very big climbed out of the harbour at rush hour, and it is wearing your friend\'s bandana. The news chopper is live over downtown. One of you is the gorilla. The rest of you are commuters with somewhere to be. Every round somebody new gets to be the gorilla.',
  how: ['Each round one player is the GORILLA. Stomp with the stick. SMASH brings both fists down: buildings crack, then fall on whoever is near.', 'GORILLA: GRAB a little guy in front of you, then THROW them across town. Flattening people runs up the damage bill.', 'LITTLE GUYS: run the streets and slip down the alleys. DIVE rolls you out from under a fist. Grabbed? Mash WRIGGLE.', 'Crates of fireworks lie around. Run over one, then press ROCKET. A few rockets in quick succession and the gorilla is DAZED.'],
  phone: 'Gorilla: stick stomps, SMASH, GRAB / THROW.\nLittle guys: stick runs, DIVE, ROCKET (find a crate first).',
  drinks: 'Every time you get flattened, drink 1 (4 at most). The gorilla with the biggest damage bill hands out 3, and anyone never flattened hands out 1.',
  wins: 'The gorilla with the biggest damage bill wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), TEST = ctx.test;
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const APES = Math.max(1, Math.min(n, ctx.opt('apes', n))), LIMIT = Math.max(10, ctx.opt('apet', n <= 3 ? 60 : n <= 5 ? 50 : 40));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a2440); scene.fog = new THREE.Fog(0x4a2c48, 124, 204);
    const camera = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 2, 236);
    const own = [], keep = o => { own.push(o); return o; };
    if (!TEST) for (const [nm, f] of [['gw-smash', 'kenney-impact/impactPlate_heavy_001.ogg'], ['gw-fall', 'kenney-scifi/lowFrequency_explosion_000.ogg'], ['gw-flat', 'kenney-impact/impactPunch_heavy_002.ogg'], ['gw-car', 'kenney-impact/impactMetal_heavy_001.ogg'], ['gw-boom', 'kenney-scifi/explosionCrunch_001.ogg'], ['gw-throw', 'kenney-impact/impactSoft_heavy_001.ogg'], ['gw-win', 'kenney-jingles/jingles_STEEL04.ogg']]) ctx.sound(nm, f);
    const play = (nm, fb, v = 1, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : fb, v, r);
    const roar = () => { ctx.tone({ type: 'sawtooth', f0: 140, f1: 48, dur: 0.9, vol: 0.2 }); ctx.noise({ dur: 0.7, vol: 0.18, f: 500 }); };

    // ----- sunset light: a low sun for long shadows, one shadow map over the whole town -----
    scene.add(new THREE.HemisphereLight(0xc4ccff, 0x6e5250, 1.45));
    const sun = new THREE.DirectionalLight(0xffb068, 3.0); sun.position.set(-26, 30, 16); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -33, right: 33, top: 33, bottom: -33, near: 5, far: 90 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; scene.add(sun);

    // ----- the ground: one painted texture (roads, sidewalks, the park, crossings) -----
    const GW = 130, GD = 124;
    {
      const c = document.createElement('canvas'); c.width = 1600; c.height = Math.round(1600 * GD / GW); const x = c.getContext('2d'), k = c.width / GW;
      const R = (wx, wz, w, d, col) => { x.fillStyle = col; x.fillRect((wx + GW / 2) * k, (wz + GD / 2) * k, w * k, d * k); };
      x.fillStyle = '#3b4152'; x.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.5 ? '#363b4a' : '#424859'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
      const bxs = [-63, -54, -45, -36, ...XS, 36, 45, 54, 63], bzs = [-63, -54, -45, -36, -27, -18, ...ZS, 18, 27, 36, 45, 54, 63];
      for (const bx of bxs) for (const bz of bzs) {
        R(bx - 3, bz - 3, 6, 6, '#9a958c'); R(bx - 2.85, bz - 2.85, 5.7, 5.7, '#8a857c');
        if (bx === 0 && bz === 0) { R(bx - 2.7, bz - 2.7, 5.4, 5.4, '#4f7a3a'); x.strokeStyle = '#c9b48a'; x.lineWidth = 0.35 * k; x.beginPath(); x.arc((bx + GW / 2) * k, (bz + GD / 2) * k, 1.6 * k, 0, PI * 2); x.stroke(); }
        else R(bx - 2.6, bz - 2.6, 5.2, 5.2, '#5b5852');
      }
      x.fillStyle = '#e2b13c';
      for (const sx of [-58.5, -49.5, -40.5, ...SX, 40.5, 49.5, 58.5]) for (let z = -GD / 2; z < GD / 2; z += 1.6) R(sx - 0.06, z, 0.12, 0.8, '#e2b13c');
      for (const sz of [-58.5, -49.5, -40.5, -31.5, -22.5, ...SZ, 22.5, 31.5, 40.5, 49.5, 58.5]) for (let w = -GW / 2; w < GW / 2; w += 1.6) R(w, sz - 0.06, 0.8, 0.12, '#e2b13c');
      // zebra crossings at the town's own crossings (a step under white, so the little guys' pucks stay the brightest thing on the street)
      for (const sx of SX) for (const sz of SZ) for (let i = -2; i <= 2; i++) { R(sx + i * 0.5 - 0.15, sz - 2.4, 0.3, 0.9, '#b8b5ad'); R(sx + i * 0.5 - 0.15, sz + 1.5, 0.3, 0.9, '#b8b5ad'); R(sx - 2.4, sz + i * 0.5 - 0.15, 0.9, 0.3, '#b8b5ad'); R(sx + 1.5, sz + i * 0.5 - 0.15, 0.9, 0.3, '#b8b5ad'); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(GW, GD)), keep(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 }))); g.rotation.x = -PI / 2; g.receiveShadow = true; scene.add(g);
    }

    // ----- buildings: one instanced box for all of them; windows are drawn by the shader from the box's own size -----
    const winMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 }));
    winMat.customProgramCacheKey = () => 'gw-windows';
    winMat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSeed; attribute float aDmg; varying vec3 vGp; varying vec3 vGn; varying float vSeed; varying float vDmg; varying vec3 vSz;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 gsc = vec3(1.0);
          #ifdef USE_INSTANCING
          gsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          #endif
          vGp = position * gsc; vGn = normal; vSeed = aSeed; vDmg = aDmg; vSz = gsc;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vGp; varying vec3 vGn; varying float vSeed; varying float vDmg; varying vec3 vSz;
          float gwH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float roof = step(0.5, vGn.y);
            float u = abs(vGn.x) > 0.5 ? vGp.z : vGp.x;
            vec2 g = vec2(u / 0.8 + 40.5, (vGp.y - 0.6) / 0.95);
            vec2 f = fract(g);
            float sd = floor(vSeed * 97.0 + 0.5); vec2 cell = floor(g) + vec2(sd + floor(vGn.x + 0.5) * 13.0, sd * 3.0 + floor(vGn.z + 0.5) * 29.0);
            float h = gwH(cell);
            float glass = step(2.0, mod(sd, 3.0));
            float wx0 = mix(0.24, 0.06, glass), wy0 = mix(0.18, 0.1, glass), wy1 = mix(0.72, 0.84, glass);
            float win = (1.0 - roof) * step(wx0, f.x) * step(f.x, 1.0 - wx0) * step(wy0, f.y) * step(f.y, wy1) * step(0.0, g.y);
            float lit = step(0.52 + glass * 0.12 + vDmg * 0.45, h);
            float crack = vDmg * step(0.8 - vDmg * 0.25, gwH(floor(vec2(u * 2.2, vGp.y * 1.7)) + sd));
            float base = (1.0 - roof) * (1.0 - step(0.55, vGp.y));
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.7, 0.8), glass);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.09, 0.11, 0.17), vec3(0.2, 0.32, 0.44) + 0.12 * fract(g.y * 0.37 + sd * 0.1), glass), win);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.11), base);
            // roofs: gravel, tar, copper or a garden inside a pale parapet, and a helipad on some of the towers
            float pick = mod(sd, 7.0), ed = min(vSz.x * 0.5 - abs(vGp.x), vSz.z * 0.5 - abs(vGp.z));
            vec3 rc = pick < 2.0 ? vec3(0.15, 0.17, 0.2) : pick < 3.0 ? vec3(0.09, 0.25, 0.23) : pick < 4.0 ? vec3(0.11, 0.22, 0.06) : pick < 5.0 ? vec3(0.26, 0.24, 0.22) : diffuseColor.rgb * 0.6;
            rc *= 0.9 + 0.2 * gwH(floor(vGp.xz * 3.0) + sd);
            float rr = length(vGp.xz), big = step(4.0, min(vSz.x, vSz.z)) * step(5.0, pick);
            float pad = big * (step(abs(rr - 1.35), 0.09) + step(abs(abs(vGp.x) - 0.42), 0.1) * step(abs(vGp.z), 0.7) + step(abs(vGp.x), 0.42) * step(abs(vGp.z), 0.1));
            rc = mix(rc, vec3(0.85, 0.78, 0.6), min(1.0, pad));
            rc = mix(rc, rc * 0.55, step(ed, 0.3)); rc = mix(rc, diffuseColor.rgb * 0.95 + 0.06, step(ed, 0.17));
            diffuseColor.rgb = mix(diffuseColor.rgb, rc, roof);
            diffuseColor.rgb *= (1.0 - 0.6 * crack) * (1.0 - 0.3 * vDmg);
            totalEmissiveRadiance += crack * (1.0 - roof) * vDmg * vec3(1.0, 0.3, 0.06) * 0.55 + win * lit * mix(vec3(1.0, 0.62, 0.24), vec3(0.4, 0.66, 0.95), glass) * 0.62 + base * vec3(0.35, 0.22, 0.1) * step(0.5, gwH(vec2(floor(u), sd))); }`);
    };
    const WALLS = -2, XRAY = -1; // what can hide a little guy is drawn first, then whoever is behind it as a flat figure, then everything else
    const boxGeo = (count) => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(count).map(() => Math.random()), 1)); g.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); return keep(g); };
    const TINTS = [0xd8c4a4, 0xb8694e, 0x8aa2bd, 0xe4d6b8, 0xa06a72, 0x7d9c92, 0xc9a878, 0x9a90b0];
    // the lots: the park in the middle, the rest split into one tower, two halves or four small ones (alleys 0.9 wide between them)
    const LOTS = [];
    for (const bx of XS) for (const bz of ZS) {
      if (bx === 0 && bz === 0) continue;
      const r = rnd();
      if (r < 0.28) LOTS.push({ x: bx, z: bz, w: 5, d: 5, h: 5.5 + rnd() * 3.5 });
      else if (r < 0.64) { const along = rnd() < 0.5; for (const s of [-1, 1]) LOTS.push(along ? { x: bx + s * 1.475, z: bz, w: 2.05, d: 5, h: 3 + rnd() * 3.5 } : { x: bx, z: bz + s * 1.475, w: 5, d: 2.05, h: 3 + rnd() * 3.5 }); }
      else for (const sx of [-1, 1]) for (const sz of [-1, 1]) LOTS.push({ x: bx + sx * 1.475, z: bz + sz * 1.475, w: 2.05, d: 2.05, h: 2 + rnd() * 3.5 });
    }
    const NB = LOTS.length, bGeo = boxGeo(NB), bMesh = new THREE.InstancedMesh(bGeo, winMat, NB);
    bMesh.castShadow = bMesh.receiveShadow = true; bMesh.frustumCulled = false; bMesh.renderOrder = WALLS; scene.add(bMesh);
    const B = LOTS.map((l, i) => ({ ...l, i, tint: new THREE.Color(TINTS[Math.floor(rnd() * TINTS.length)]), h0: l.h, hp: 0, max: 0, st: 0, t: 0, shake: 0, crushed: false, ux: 0, uz: 1, smoke: 0, props: [], val: Math.round(4 + l.h * l.h * 0.6) }));
    B.forEach(b => bMesh.setColorAt(b.i, b.tint));
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
    // what stands on the roofs: AC boxes and wooden water tanks. They ride on their building (bSet)
    const roofAC = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.55, 0.32, 0.45).translate(0, 0.16, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.6, metalness: 0.3 })), NB * 2);
    const wtGeo = keep(mergeGeometries([new THREE.BoxGeometry(0.55, 0.5, 0.55).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.38, 0.38, 0.62, 10).translate(0, 0.81, 0), new THREE.ConeGeometry(0.44, 0.34, 10).translate(0, 1.29, 0)].map(g => g.toNonIndexed())));
    const roofWT = new THREE.InstancedMesh(wtGeo, keep(new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.9 })), NB);
    roofAC.castShadow = roofWT.castShadow = !!L.sh; roofAC.frustumCulled = roofWT.frustumCulled = false; roofAC.count = roofWT.count = 0; roofAC.renderOrder = roofWT.renderOrder = WALLS; scene.add(roofAC, roofWT);
    for (const b of B) {
      const room = (b.w - 0.9) / 2, roomD = (b.d - 0.9) / 2;
      if (b.w * b.d > 5 && rnd() < 0.55) b.props.push({ m: roofWT, i: roofWT.count++, ox: (rnd() - 0.5) * room, oz: (rnd() - 0.5) * roomD, s: 0.8 + rnd() * 0.5 });
      for (let k = rnd() < 0.5 ? 1 : 2; k > 0; k--) b.props.push({ m: roofAC, i: roofAC.count++, ox: (rnd() - 0.5) * 2 * room, oz: (rnd() - 0.5) * 2 * roomD, s: 0.8 + rnd() * 0.6 });
    }
    const _bp = new THREE.Vector3(), _v2 = new THREE.Vector3();
    function bSet(b) {
      let y = 0, ox = 0, oz = 0;
      if (b.shake > 0) { ox = (Math.random() - 0.5) * b.shake * 0.25; oz = (Math.random() - 0.5) * b.shake * 0.25; }
      if (b.st === 1) { // it tips over away from whatever hit it, then sinks into its own dust
        const k = Math.min(1, b.t / 1.4), a = k * k * 1.2; y = -b.h * Math.max(0, k - 0.3) * 1.1; ox += (Math.random() - 0.5) * 0.15 * (1 - k); oz += (Math.random() - 0.5) * 0.15 * (1 - k); _e.set(b.uz * a, 0, -b.ux * a);
      } else _e.set(0, 0, 0);
      _q.setFromEuler(_e); _bp.set(b.x + ox, y, b.z + oz); const sc = b.st === 2 ? 1e-4 : 1;
      bMesh.setMatrixAt(b.i, _m.compose(_bp, _q, _s.set(b.w * sc, b.h * sc, b.d * sc)));
      for (const p of b.props) { _v2.set(p.ox, b.h, p.oz).applyQuaternion(_q).add(_bp); p.m.setMatrixAt(p.i, _m.compose(_v2, _q, _s.setScalar(b.st === 2 ? 1e-4 : p.s))); }
    }
    // the town keeps going past the edge of play: a ring of buildings nobody can reach
    {
      const far = [];
      for (const bx of [-63, -54, -45, -36, ...XS, 36, 45, 54, 63]) for (const bz of [-54, -45, -36, -27, -18, ...ZS, 18, 27]) { if (Math.abs(bx) < BX && Math.abs(bz) < BZ) continue; const q = rnd() < 0.5; if (q) for (const sx of [-1, 1]) far.push({ x: bx + sx * 1.475, z: bz, w: 2.05, d: 5, h: 4 + rnd() * 8 }); else far.push({ x: bx, z: bz, w: 5, d: 5, h: 6 + rnd() * 10 }); }
      const fm = new THREE.InstancedMesh(boxGeo(far.length), winMat, far.length); fm.castShadow = false; fm.receiveShadow = true; fm.renderOrder = WALLS;
      far.forEach((f, i) => { fm.setMatrixAt(i, _m.compose(_p.set(f.x, 0, f.z), _q.identity(), _s.set(f.w, f.h, f.d))); fm.setColorAt(i, new THREE.Color(TINTS[i % TINTS.length]).multiplyScalar(0.85)); });
      scene.add(fm);
    }
    // the rubble mound a fallen building leaves, and the chunks that fly off it
    const moundM = new THREE.InstancedMesh(keep(new THREE.DodecahedronGeometry(1, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x8a7f72, roughness: 1, flatShading: true })), NB);
    moundM.castShadow = false; moundM.receiveShadow = true; moundM.count = 0; moundM.renderOrder = WALLS; scene.add(moundM);
    const NCH = 260, chunkM = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshStandardMaterial({ roughness: 0.95 })), NCH);
    chunkM.castShadow = !!L.sh; chunkM.frustumCulled = false; scene.add(chunkM);
    const chunks = []; let chunkN = 0;
    for (let i = 0; i < NCH; i++) { chunks.push({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: 0, s: 0.3, live: false, rest: true }); chunkM.setMatrixAt(i, _m.makeScale(0, 0, 0)); chunkM.setColorAt(i, new THREE.Color(0x999999)); }
    const chunk = (x, y, z, vx, vy, vz, s, col) => { const i = chunkN++ % NCH, c = chunks[i]; Object.assign(c, { x, y, z, vx, vy, vz, s, r: Math.random() * 6, live: true, rest: false }); chunkM.setColorAt(i, col); chunkM.instanceColor.needsUpdate = true; return c; };
    // dust (pale, from falls and fists), smoke (dark, from broken buildings) and the flash of a rocket: soft puffs, one draw call
    const NPF = 170, PF = softPuffs(NPF, keep, { detail: 10, soft: 1.25, shade: 0x8c7484, sun: [-0.6, 0.7, 0.4] }), pfs = []; let pfN = 0, pfOn = false; scene.add(PF.mesh);
    for (let i = 0; i < NPF; i++) pfs.push({ x: 0, y: 0, z: 0, t: 1, life: 1, s: 1, vy: 0, dx: 0, a: 0 });
    const addPuff = (x, y, z, s, life, vy, dx, col, a) => { const i = pfN++ % NPF; Object.assign(pfs[i], { x, y, z, s: s * 1.35, life, t: 0, vy, dx, a }); PF.set(i, x, y, z, s * 0.8, col, a); pfOn = true; };
    const puff = (x, y, z, s, life = 1.4, vy = 1.2, dx = 0) => addPuff(x, y, z, s, life, vy, dx, 0xdccbb6, 0.8), smoke = (x, y, z, s, life = 1.4, vy = 1.2, dx = 0) => addPuff(x, y, z, s, life, vy, dx, 0x3a3238, 0.75), flash = (x, y, z, s, col) => addPuff(x, y, z, s, 0.45, 0.4, 0, col, 1);
    function stepPuffs(dt) {
      if (!pfOn) return; pfOn = false;
      for (let i = 0; i < NPF; i++) { const d = pfs[i]; if (d.t >= d.life) continue; d.t += dt; pfOn = true; d.y += d.vy * dt; d.x += d.dx * dt; const q = Math.min(1, d.t / d.life); PF.set(i, d.x, d.y, d.z, d.s * (0.6 + q * 0.9), null, q >= 1 ? 0 : d.a * (1 - q * q)); }
      PF.flush();
    }
    const clearPuffs = () => { pfs.forEach((d, i) => { d.t = d.life = 1; PF.set(i, 0, 0, 0, 0, null, 0); }); PF.flush(); };
    // sparks: what a firework leaves in the air
    const NSP = 90, sparkM = new THREE.InstancedMesh(keep(new THREE.OctahedronGeometry(1, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), NSP), sparks = []; let spN = 0, spOn = false; sparkM.frustumCulled = false; scene.add(sparkM);
    for (let i = 0; i < NSP; i++) { sparks.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 1 }); sparkM.setMatrixAt(i, _m.makeScale(0, 0, 0)); sparkM.setColorAt(i, new THREE.Color(0xffffff)); }
    function burst(x, y, z, col, k = 20, v = 8) {
      for (; k > 0; k--) { const i = spN++ % NSP, a = Math.random() * PI * 2, u = Math.random() * 2 - 1, h = Math.sqrt(1 - u * u), w = v * (0.7 + Math.random() * 0.5); Object.assign(sparks[i], { x, y, z, vx: Math.cos(a) * h * w, vy: u * w + 3, vz: Math.sin(a) * h * w, t: 0, life: 0.6 + Math.random() * 0.4 }); sparkM.setColorAt(i, k % 3 ? col : GOLD); }
      sparkM.instanceColor.needsUpdate = true; spOn = true;
    }
    const GOLD = new THREE.Color(0xffe07a);
    function stepSparks(dt) {
      if (!spOn) return; spOn = false;
      for (let i = 0; i < NSP; i++) { const d = sparks[i]; if (d.t >= d.life) continue; d.t += dt; spOn = true; d.vy -= 9 * dt; const g = 1 - Math.min(1, dt * 1.6); d.vx *= g; d.vz *= g; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const sc = Math.max(0, 1 - d.t / d.life) * 0.2; sparkM.setMatrixAt(i, _m.makeScale(sc, sc, sc).setPosition(d.x, d.y, d.z)); }
      sparkM.instanceMatrix.needsUpdate = true;
    }
    // craters: a dark cracked splat on the road where the fists land
    const NCR = 30, crM = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(10,8,8,.85)'); g.addColorStop(0.45, 'rgba(25,20,18,.6)'); g.addColorStop(1, 'rgba(25,20,18,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = 'rgba(8,6,6,.8)'; x.lineWidth = 2.5; for (let i = 0; i < 11; i++) { let a = i / 11 * PI * 2 + Math.random() * 0.4, r = 14; x.beginPath(); x.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); for (let k = 0; k < 5; k++) { r += 8 + Math.random() * 6; a += (Math.random() - 0.5) * 0.5; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.stroke(); }
      const tx = keep(new THREE.CanvasTexture(c)); tx.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), NCR);
      m.frustumCulled = false; m.renderOrder = 1; for (let i = 0; i < NCR; i++) m.setMatrixAt(i, _m.makeScale(0, 0, 0)); scene.add(m); return m;
    })();
    let crN = 0; const crater = (x, z, s) => { crM.setMatrixAt(crN++ % NCR, _m.compose(_p.set(x, 0.04 + (crN % 7) * 0.002, z), _q.setFromEuler(_e.set(0, Math.random() * PI * 2, 0)), _s.set(s, 1, s))); crM.instanceMatrix.needsUpdate = true; };
    // the shockwave: one ring that grows out of a smash
    const shockM = keep(new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0, depthWrite: false })), shockR = new THREE.Mesh(keep(new THREE.RingGeometry(0.85, 1, 40)), shockM);
    shockR.rotation.x = -PI / 2; shockR.position.y = 0.12; scene.add(shockR); const shock = { t: 9 };

    // ----- parked cars: two instanced boxes (body, cabin). A fist or a falling tower flattens them -----
    const CARS = [];
    for (let i = 0; i < 36; i++) {
      const vert = rnd() < 0.5, line = vert ? SX[1 + Math.floor(rnd() * (SX.length - 2))] : SZ[Math.floor(rnd() * 4)], side = rnd() < 0.5 ? -1 : 1;
      const along = vert ? ZS[Math.floor(rnd() * 3)] + (rnd() - 0.5) * 4 : XS[Math.floor(rnd() * XS.length)] + (rnd() - 0.5) * 4;
      const car = vert ? { x: line + side * 1.05, z: along, h: 0 } : { x: along, z: line + side * 1.05, h: PI / 2 };
      if (CARS.some(o => Math.hypot(o.x - car.x, o.z - car.z) < 1.6) || Math.hypot(car.x, car.z) < 4) continue;
      CARS.push(Object.assign(car, { flat: 0, y: 0, vx: 0, vy: 0, vz: 0, spin: 0, fly: false, col: new THREE.Color([0xd8443a, 0x3a7fd8, 0xe8e2d0, 0x2b2b2e, 0xe8b33a, 0x4caf6a][Math.floor(rnd() * 6)]) }));
    }
    const carBody = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.55, 0.42, 1.15).translate(0, 0.33, 0)), keep(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 })), CARS.length);
    const carTop = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.48, 0.3, 0.6).translate(0, 0.68, -0.05)), keep(new THREE.MeshStandardMaterial({ color: 0x1d2632, roughness: 0.3, metalness: 0.4 })), CARS.length);
    carBody.castShadow = carTop.castShadow = !!L.sh; scene.add(carBody, carTop);
    const _cc = new THREE.Color(); CARS.forEach((c, i) => c.i = i);
    const carSet = c => { const i = c.i; _m.compose(_p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.spin, c.h + (c.flat ? c.flat * 0.3 : 0), c.spin * 0.6)), _s.set(c.flat ? 1.25 : 1, c.flat ? 0.28 : 1, c.flat ? 1.1 : 1)); carBody.setMatrixAt(i, _m); carTop.setMatrixAt(i, _m); carBody.setColorAt(i, c.flat ? _cc.copy(c.col).multiplyScalar(0.45) : c.col); carBody.instanceMatrix.needsUpdate = carTop.instanceMatrix.needsUpdate = true; carBody.instanceColor.needsUpdate = true; };

    // ----- the park and the street furniture: baked into one mesh -----
    {
      const d = new THREE.Group();
      for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1], [0, -2.3], [-2.3, 0.4]]) d.add(P(new THREE.CylinderGeometry(0.1, 0.13, 0.7, 6), 0x5a3e28, [x, 0.35, z]), P(new THREE.IcosahedronGeometry(0.62, 0), 0x3f7f3a, [x, 1.05, z]));
      for (const sx of SX.slice(1, -1)) for (const sz of SZ) for (const [ox, oz] of [[1.75, 1.75], [-1.75, -1.75]]) d.add(P(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 5), 0x2c2f36, [sx + ox, 0.8, sz + oz]), P(new THREE.BoxGeometry(0.22, 0.12, 0.22), 0xfff0b8, [sx + ox, 1.62, sz + oz]));
      bake(d, [], { shadows: !!L.sh }); scene.add(d);
    }

    // ----- fireworks crates -----
    const crateM = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.6, 0.45, 0.6).translate(0, 0.23, 0)), keep(new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.7, emissive: 0x3a0800 })), 5);
    crateM.castShadow = !!L.sh; crateM.frustumCulled = false; scene.add(crateM);
    const crates = [0, 1, 2, 3, 4].map(() => ({ x: 0, z: 0, on: false }));
    const crateSet = () => { crates.forEach((c, i) => crateM.setMatrixAt(i, c.on ? _m.compose(_p.set(c.x, 0.1 + Math.abs(Math.sin(T * 3 + i)) * 0.25, c.z), _q.setFromEuler(_e.set(0, T + i, 0)), _s.set(1.35, 1.35, 1.35)) : _m.makeScale(0, 0, 0))); crateM.instanceMatrix.needsUpdate = true; crates.forEach((c, i) => { const k = c.on ? 1.05 + Math.sin(T * 5 + i) * 0.14 : 0; markM.setMatrixAt(i, _m.makeScale(k, 1, k).setPosition(c.x, 0.07, c.z)); }); markM.instanceMatrix.needsUpdate = true; };
    const markM = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.72, 1, 4, 1).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffe25a })), 5); markM.frustumCulled = false; scene.add(markM); // (a gold diamond on the road: the red cars are red too)
    const rocketG = keep(new THREE.ConeGeometry(0.16, 0.7, 6).rotateX(PI / 2)), rocketM = keep(new THREE.MeshBasicMaterial({ color: 0xffd23a }));
    const rockets = [];

    // ----- the gorilla: one body, an upper half that leans, two arms that swing. Wears the player's colour -----
    const ape = { root: new THREE.Group(), x: 0, z: 0, h: 0, vx: 0, vz: 0, act: null, at: 0, cool: 0, held: null, holdT: 0, daze: 0, flinch: 0, hits: [], safe: 0, drop: 0, c: null, walk: 0 };
    let apeBody = null;
    function buildApe(col) {
      if (apeBody) { ape.root.remove(apeBody); apeBody.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
      const FUR = 0x35303e, SILVER = 0x7d7a86, SKINC = 0x7a6458, CHEST = 0x5a5258, root = new THREE.Group(), upper = new THREE.Group(); upper.position.y = 0.8; root.add(upper);
      root.add(...[-1, 1].flatMap(s => [P(new THREE.CylinderGeometry(0.22, 0.27, 0.74, 9), FUR, [s * 0.4, 0.37, -0.12]), P(new THREE.BoxGeometry(0.38, 0.14, 0.52), SKINC, [s * 0.4, 0.07, 0.04])]));
      const u = (geo, c, p, o) => upper.add(P(geo, c, [p[0], p[1] - 0.8, p[2]], o));
      u(new THREE.SphereGeometry(0.58, 12, 9), FUR, [0, 0.82, -0.15], { s: [1.12, 0.85, 0.95] });
      u(new THREE.SphereGeometry(0.8, 14, 10), FUR, [0, 1.3, 0.05], { s: [1.18, 1, 0.85], r: [0.3, 0, 0] });
      u(new THREE.SphereGeometry(0.55, 12, 9), CHEST, [0, 1.25, 0.47], { s: [1.15, 1.05, 0.45] });
      u(new THREE.TorusGeometry(0.8, 0.08, 6, 20), col, [0, 1.3, 0.05], { r: [PI / 2 + 0.25, 0.55, 0] });
      u(new THREE.SphereGeometry(0.38, 12, 9), FUR, [0, 2.0, 0.55]);
      u(new THREE.SphereGeometry(0.27, 10, 8), SKINC, [0, 1.9, 0.8], { s: [1.15, 0.85, 0.8] });
      u(new THREE.BoxGeometry(0.62, 0.11, 0.2), FUR, [0, 2.11, 0.79], { r: [0.2, 0, 0] });
      u(new THREE.CylinderGeometry(0.4, 0.4, 0.13, 14), col, [0, 2.2, 0.53], { r: [0.25, 0, 0] });
      u(new THREE.BoxGeometry(0.1, 0.3, 0.06), col, [0.12, 2.1, 0.12], { r: [0.4, 0, 0.5] }); u(new THREE.BoxGeometry(0.1, 0.3, 0.06), col, [-0.05, 2.08, 0.12], { r: [0.4, 0, -0.4] });
      // the silver back (from a helicopter it is most of what there is to see), the crest and tufts of fur over the shoulders
      u(new THREE.SphereGeometry(0.8, 14, 10), SILVER, [0, 1.36, -0.08], { s: [0.86, 0.99, 0.82], r: [0.3, 0, 0] }); u(new THREE.SphereGeometry(0.5, 10, 8), SILVER, [0, 0.98, -0.32], { s: [1, 0.85, 0.9] });
      u(new THREE.ConeGeometry(0.2, 0.42, 7), FUR, [0, 2.36, 0.4], { r: [-0.35, 0, 0], s: [0.8, 1, 1.5] });
      for (const [x, y, z, a] of [[-0.62, 1.92, 0.1, 0.5], [0.62, 1.92, 0.1, -0.5], [-0.85, 1.7, -0.15, 0.9], [0.85, 1.7, -0.15, -0.9], [-0.36, 2.05, -0.12, 0.25], [0.36, 2.05, -0.12, -0.25], [-0.7, 1.35, -0.42, 1.2], [0.7, 1.35, -0.42, -1.2]]) u(new THREE.ConeGeometry(0.17, 0.4, 5), FUR, [x, y, z], { r: [-0.7, 0, a] });
      for (const s of [-1, 1]) { u(new THREE.SphereGeometry(0.065, 8, 6), 0xffffff, [s * 0.13, 2.03, 0.85]); u(new THREE.SphereGeometry(0.036, 6, 5), 0xd02020, [s * 0.13, 2.03, 0.91]); u(new THREE.SphereGeometry(0.035, 6, 5), 0x15110f, [s * 0.06, 1.92, 1.03]); u(new THREE.SphereGeometry(0.1, 8, 6), SKINC, [s * 0.39, 2.0, 0.5]); }
      u(new THREE.BoxGeometry(0.26, 0.05, 0.05), 0xf2efe6, [0, 1.79, 0.99]);
      const arms = [-1, 1].map(s => {
        const a = new THREE.Group(); a.position.set(s * 0.95, 0.9, 0.25); upper.add(a);
        a.add(P(new THREE.SphereGeometry(0.4, 12, 9), FUR, [0, 0, 0]), P(new THREE.CylinderGeometry(0.29, 0.21, 1.0, 9), FUR, [0, -0.5, 0]), P(new THREE.CylinderGeometry(0.22, 0.31, 0.75, 9), FUR, [0, -1.18, 0]), P(new THREE.SphereGeometry(0.33, 10, 8), SKINC, [0, -1.6, 0.02], { s: [1, 0.85, 1.1] }));
        const fist = new THREE.Group(); fist.position.set(0, -1.6, 0); a.add(fist); a.userData.fist = fist; return a;
      });
      bake(root, [upper, ...arms], { shadows: !!L.sh }); root.traverse(o => { if (o.isMesh) o.renderOrder = WALLS; });
      root.scale.setScalar(APE_S); ape.root.add(root); scene.add(ape.root);
      apeBody = root; ape.upper = upper; ape.arms = arms;
    }
    ape.tag = null;
    const starM = keep(new THREE.MeshBasicMaterial({ color: 0xffe25a })), stars = new THREE.Group();
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.32, 0)), starM); const a = i / 5 * PI * 2; m.position.set(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4); stars.add(m); }
    stars.visible = false; scene.add(stars);
    const reachM = keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.0, depthWrite: false }));
    const reach = new THREE.Mesh(keep(new THREE.RingGeometry(SMASH_R - 0.35, SMASH_R, 36)), reachM); reach.rotation.x = -PI / 2; reach.position.y = 0.06; scene.add(reach);

    // ----- the little guys (and whoever is the gorilla this round, hidden) -----
    // each little guy stands on a puck in their colour: a tinted middle, a thick ring, a dark rim so it reads on the
    // zebra stripes as well as on the asphalt (one mesh: the alpha rides in the vertex colours, the colour is the material's)
    const ringG = (() => { const part = (g, c, a) => { const nv = g.attributes.position.count, cl = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) cl.set([c, c, c, a], i * 4); g.setAttribute('color', new THREE.BufferAttribute(cl, 4)); return g.toNonIndexed(); };
      const parts = [part(new THREE.CircleGeometry(0.5, 28), 1, 0.32), part(new THREE.RingGeometry(0.5, 0.84, 32), 1, 0.95), part(new THREE.RingGeometry(0.84, 1, 32), 0, 0.55)];
      const g = mergeGeometries(parts).rotateX(-PI / 2); parts.forEach(x => x.dispose()); return keep(g); })();
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && L.map >= 2048 && 'lite' }); ch.root.scale.setScalar(MAN_S);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 2.3 }); tag.position.y = ch.height + 0.45; ch.root.add(tag);
      const rk = new THREE.Mesh(rocketG, rocketM); rk.position.set(0, 0.95, -0.32); rk.rotation.x = -PI / 2.4; rk.visible = false; ch.root.add(rk);
      scene.add(ch.root);
      return { seat, i, ch, tag, rk, col: new THREE.Color(ctx.color(seat)), x: 0, z: 0, h: 0, vx: 0, vz: 0, ape: false, st: 'run', t: 0, safe: 0, dive: 0, cool: 0, rocket: false, wr: 0, fy: 0, fvy: 0, flats: 0, landed: 0, bill: 0, roundFlats: 0, apeFlats: 0, apeFalls: 0, scr: '', botT: 0, botTx: 0, botTz: 0, stuck: 0, lx: 0, lz: 0, little: 0, awake: !!seat.bot, tap: [0, 0], hit: null, hitX: false };
    });
    const pucks = new THREE.InstancedMesh(ringG, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })), n); pucks.frustumCulled = false; scene.add(pucks);
    // behind a tower (or the gorilla) a little guy shows as a flat figure in their colour: only where something nearer is already drawn
    const xray = new THREE.InstancedMesh(keep(mergeGeometries([new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20), new THREE.CapsuleGeometry(0.2, 0.42, 4, 10).translate(0, 0.45, 0), new THREE.SphereGeometry(0.24, 12, 9).translate(0, 1.0, 0)])), keep(new THREE.MeshBasicMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false })), n); xray.frustumCulled = false; xray.renderOrder = XRAY; scene.add(xray);
    Cs.forEach((c, i) => { pucks.setColorAt(i, c.col); xray.setColorAt(i, c.col); });

    // ----- the news broadcast -----
    hud.innerHTML = `<div class="gw-bug"><b>● LIVE</b><span>ACTION 9 · SKY CAM</span></div>
      <div class="gw-clock"><small class="gw-rd"></small><b class="gw-t">0:00</b></div>
      <div class="gw-bill"><small>DAMAGE SO FAR</small><b>$0M</b><em></em></div>
      <div class="gw-rk"><small>ROCKETS</small><span></span></div>
      <div class="gw-board">${Cs.map(c => `<div style="--pc:${ctx.color(c.seat)}"><span>${c.seat.name}</span><b></b></div>`).join('')}</div>
      <div class="gw-lower"><i>BREAKING</i><b class="gw-head">GIANT GORILLA LOOSE DOWNTOWN</b><small class="gw-sub"></small></div>
      <div class="gw-tick"><div>${[...TICKER, ...TICKER].map(t => `<span>${t}</span>`).join('')}</div></div>
      <div class="gw-say"></div><div class="gw-rage"></div>`;
    const el = { rd: hud.querySelector('.gw-rd'), t: hud.querySelector('.gw-t'), bill: hud.querySelector('.gw-bill b'), billSub: hud.querySelector('.gw-bill em'), rk: hud.querySelector('.gw-rk'), rkPips: hud.querySelector('.gw-rk span'), board: [...hud.querySelectorAll('.gw-board div')], head: hud.querySelector('.gw-head'), lower: hud.querySelector('.gw-lower'), sub: hud.querySelector('.gw-sub'), say: hud.querySelector('.gw-say') };
    let sayT = 0; const say = t => { el.say.textContent = t; el.say.classList.remove('pop'); void el.say.offsetWidth; el.say.classList.add('pop'); sayT = 2.6; };
    const board = () => el.board.forEach((e, i) => { const c = Cs[i]; e.classList.toggle('ape', c.ape); e.classList.toggle('flat', c.st === 'flat'); e.querySelector('b').textContent = (c.ape ? '🦍 ' : '') + (c.bill ? money(c.bill) + ' ' : '') + (c.flats ? '🥞' + c.flats : ''); });

    // ----- state -----
    let own_ = 0, rage = false, slowT = 0, lowerT = 0, T = 0, phase = 'intro', pt = 0, round = 0, tR = 0, shake = 0, bill = 0, order = [], need = 3, apeC = null;
    const G = { scene, camera, idle: ctx.opt('apeidle', TEST ? 0 : 7), done: false, results: [], headline: '', Cs, B, CARS, crates, ape, rockets,
      get phase() { return phase; }, get round() { return round; }, get apeIndex() { return apeC ? apeC.i : -1; }, get bill() { return bill; }, get need() { return need; } };
    { const ids = Cs.map((_, i) => i); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } order = ids.slice(0, APES); }
    const CRATES = () => Math.min(4, 1 + (littles().length >> 1)); // how many lie about at once
    const littles = () => Cs.filter(c => !c.ape);
    const live = () => Cs.filter(c => !c.ape && (c.st === 'run' || c.st === 'dive'));

    // ----- phones -----
    function screenOf(c) {
      const held = !!ape.held, free = c.flats > SIPS, key = c.ape ? (held ? 'apeH' : 'ape') : c.st === 'held' ? 'held' : c.st === 'flat' || c.st === 'fly' ? (free ? 'flatF' : 'flat') : c.rocket ? 'runR' : 'run';
      if (key === c.scr) return; c.scr = key; // (asked every frame: the screen itself is only made when it changes)
      ctx.screen(c.seat, c.ape ? { kind: 'stick', hint: 'Stomp', buttons: [{ label: 'SMASH', sub: 'buildings, people, cars' }, { label: held ? 'THROW' : 'GRAB', sub: held ? 'yeet them across town' : 'a little guy in front' }] }
        : c.st === 'held' ? { kind: 'stick', hint: 'You are in a fist', buttons: [{ label: 'WRIGGLE', sub: 'mash it' }] }
          : c.st === 'flat' || c.st === 'fly' ? { kind: 'wait', title: 'FLATTENED', body: free ? `${SIPS} drinks is the limit. This one is free.` : phase === 'play' ? 'Drink 1. You are back in a moment.' : 'Drink 1.' }
            : { kind: 'stick', hint: 'Run', buttons: [{ label: 'DIVE', sub: 'roll out from under a fist' }, { label: 'ROCKET', sub: c.rocket ? 'fire at the gorilla!' : 'run over a red crate first' }] });
    }

    // ----- the city: put it back up for a new gorilla -----
    function rebuild() {
      for (const b of B) { b.h = b.h0; b.max = b.hp = 1 + Math.floor(b.h0 / 3.4); b.st = 0; b.t = 0; b.shake = 0; b.crushed = false; b.smoke = 0; bGeo.attributes.aDmg.array[b.i] = 0; bSet(b); }
      bGeo.attributes.aDmg.needsUpdate = true; bMesh.instanceMatrix.needsUpdate = roofAC.instanceMatrix.needsUpdate = roofWT.instanceMatrix.needsUpdate = true; moundM.count = 0; clearPuffs(); for (let i = 0; i < NCR; i++) crM.setMatrixAt(i, _m.makeScale(0, 0, 0)); crM.instanceMatrix.needsUpdate = true;
      for (const c of chunks) c.live = false; chunks.forEach((c, i) => chunkM.setMatrixAt(i, _m.makeScale(0, 0, 0))); chunkM.instanceMatrix.needsUpdate = true;
      for (const c of CARS) { Object.assign(c, c.home || (c.home = { x: c.x, z: c.z })); Object.assign(c, { flat: 0, y: 0, spin: 0, fly: false }); carSet(c); }
      for (const c of crates) c.on = false;
      for (const r of rockets) scene.remove(r.m); rockets.length = 0;
    }
    function streetSpot(farFrom) { // a random spot on a street, preferably well away from the gorilla (26 is far enough: the far end of town every time made it walk the whole length)
      let best = null, bd = -1;
      for (let k = 0; k < 10; k++) {
        const vert = rnd() < 0.5, p = vert ? { x: SX[Math.floor(rnd() * SX.length)] + (rnd() - 0.5) * 1.6, z: (rnd() - 0.5) * 2 * (BZ - 1) } : { x: (rnd() - 0.5) * 2 * (BX - 1), z: SZ[Math.floor(rnd() * 4)] + (rnd() - 0.5) * 1.6 };
        p.x = Math.max(-BX + 0.5, Math.min(BX - 0.5, p.x)); p.z = Math.max(-BZ + 0.5, Math.min(BZ - 0.5, p.z));
        if (solidAt(p.x, p.z, 0.5)) continue;
        const d = farFrom ? Math.min(26, Math.hypot(p.x - farFrom.x, p.z - farFrom.z)) : 0; if (d > bd) { bd = d; best = p; }
      }
      return best || { x: SX[0], z: SZ[0] };
    }
    const solidAt = (x, z, r) => B.some(b => b.st < 2 && Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
    function startRound() {
      round++; phase = 'intro'; pt = TEST ? 1 : 3.4; tR = 0; bill = 0;
      for (const c of Cs) c.ape = false;
      apeC = Cs[order[round - 1]]; apeC.ape = true; apeC.ch.root.visible = false; apeC.apeFlatsR = 0; apeC.apeFallsR = 0;
      rebuild(); buildApe(ctx.color(apeC.seat));
      if (ape.tag) { scene.remove(ape.tag); ape.tag.material.map.dispose(); ape.tag.material.dispose(); } // (the last gorilla's tag is freed: taken down only, it stayed on the graphics card, one a round)
      ape.tag = ctx.nameTag(apeC.seat.name, ctx.color(apeC.seat), { scale: 3.2 }); scene.add(ape.tag);
      Object.assign(ape, { c: apeC, x: 0, z: 0, h: PI, vx: 0, vz: 0, act: null, at: 0, cool: 0, held: null, holdT: 0, daze: 0, flinch: 0, hits: [], safe: 0, drop: 26, quiet: 0, auto: false, tap: [0, 0] }); own_ = 0;
      need = littles().length >= 4 ? 3 : 2;
      const outer = []; for (const sx of SX) for (const sz of [SZ[0], SZ[3]]) outer.push({ x: sx, z: sz }); for (const sz of [SZ[1], SZ[2]]) for (const sx of [SX[0], SX[SX.length - 1]]) outer.push({ x: sx, z: sz });
      littles().forEach((c, k) => { const p = outer[(k * 3 + round) % outer.length]; Object.assign(c, { x: p.x + (rnd() - 0.5), z: p.z + (rnd() - 0.5), h: Math.atan2(-p.x, -p.z), vx: 0, vz: 0, st: 'run', t: 0, safe: 0, dive: 0, cool: 0, rocket: false, roundFlats: 0, scr: '' }); c.little++; c.ch.root.visible = true; c.ch.root.scale.setScalar(MAN_S); c.ch.st.spin = 0; c.ch.st.move = 'stand'; c.rk.visible = false; });
      for (let k = 0; k < CRATES(); k++) spawnCrate();
      el.rd.textContent = `ROUND ${round} OF ${APES}`; lowerT = TEST ? 2 : 7; el.head.textContent = `GIANT GORILLA LOOSE DOWNTOWN`; el.sub.textContent = `WITNESSES SAY IT IS "DEFINITELY ${apeC.seat.name}"`;
      for (const c of Cs) { c.scr = ''; ctx.status(c.seat, { msg: c.ape ? 'YOU ARE THE GORILLA' : `ROUND ${round}: RUN` }); screenOf(c); }
      ctx.banner(`${apeC.seat.name} IS THE GORILLA`, `round ${round} of ${APES} · everyone else: run`, TEST ? 0.9 : 3);
      board(); rkPips();
    }
    function spawnCrate() { const c = crates.find(c => !c.on); if (!c) return; const p = streetSpot(ape); Object.assign(c, { x: p.x, z: p.z, on: true }); }
    const sipsOf = c => { const k = Math.min(SIPS, c.flats) - Math.min(SIPS, c.flats - c.roundFlats); return k ? `That is ${k} sip${k === 1 ? '' : 's'}.` : `You already hit the limit of ${SIPS}.`; };
    function endRound() {
      phase = 'over'; pt = TEST ? 1.2 : 3.6; apeC.bill = Math.max(apeC.bill, own_);
      if (ape.held) { const v = ape.held; ape.held = null; v.st = 'run'; v.fy = 0; pushOut(v, MAN_R); }
      for (const c of littles()) { if (c.st === 'dive') c.st = 'run'; c.ch.st.spin = 0; } // (caught in the middle of a roll, they stayed upside down for the whole card)
      roar();
      ctx.banner(`${money(bill)} IN DAMAGE`, `${apeC.seat.name}: ${apeC.apeFlatsR || 0} flattened · ${apeC.apeFallsR || 0} buildings down`, pt);
      el.head.textContent = `DAMAGE PUT AT ${money(bill)}`; el.sub.textContent = ape.auto ? 'NOBODY WAS DRIVING' : `${apeC.seat.name} HAS NO COMMENT`; lowerT = 0;
      play('gw-win', 'ding', 0.8);
      for (const c of Cs) { c.scr = ''; ctx.screen(c.seat, { kind: 'wait', title: c.ape ? money(bill) : c.roundFlats ? `Flattened ${c.roundFlats}×` : 'You made it', body: c.ape ? 'That is your damage bill. Frame it.' : c.roundFlats ? sipsOf(c) : 'Not a scratch. Smug.' }); }
      board();
    }
    function finish() {
      const best = Math.max(...Cs.map(c => c.bill)), top = Cs.filter(c => c.bill === best && best > 0);
      G.results = Cs.map(c => {
        const clean = c.little > 0 && c.flats === 0 && c.awake && n > 1, give = (top.includes(c) ? 3 : 0) + (clean ? 1 : 0);
        const note = [top.includes(c) ? `Biggest bill: ${money(c.bill)}` : c.bill ? `Gorilla bill: ${money(c.bill)}` : '', c.flats ? `flattened ${c.flats}×` : c.little ? 'never flattened' : '', c.landed ? `${c.landed} rocket${c.landed === 1 ? '' : 's'} landed` : ''].filter(Boolean).join(' · ');
        return { id: c.seat.uid, take: Math.min(SIPS, c.flats), give, win: top.includes(c), note };
      });
      G.headline = top.length ? `${top.map(c => c.seat.name).join(' & ')} did ${money(best)} of damage` : 'The city survived. Somehow.';
      G.done = true;
    }

    // ----- the gorilla's moves -----
    const fwd = () => [Math.sin(ape.h), Math.cos(ape.h)];
    function addBill(m, why) { if (rage) m *= 2; bill += m; if (!ape.auto) own_ += m; el.bill.textContent = money(bill); el.billSub.textContent = `+${money(m)} ${why}`; el.bill.parentNode.classList.remove('bump'); void el.bill.offsetWidth; el.bill.parentNode.classList.add('bump'); }
    function flatten(c, how) {
      if (c.st === 'flat' || c.safe > 0) return false;
      if (phase !== 'play') { if (c.st === 'fly') { c.st = 'run'; c.ch.st.spin = 0; } return false; }
      if (c.st === 'held' && ape.held === c) ape.held = null;
      c.st = 'flat'; c.t = 0; c.flats++; c.roundFlats++; c.rocket = false; c.rk.visible = false; c.ch.st.spin = 0; c.ch.st.move = 'stand';
      apeC.apeFlatsR = (apeC.apeFlatsR || 0) + 1; addBill(FLAT_M + (how === 'thrown' ? THROW_M : 0), how === 'thrown' ? 'airmail' : 'pedestrian');
      play('gw-flat', 'thud', 0.9); ctx.vibrate(c.seat, 400); shake = Math.max(shake, 0.25);
      say(pickOf(how === 'crush' ? SAY.crush(c.seat.name) : how === 'thrown' ? SAY.thrown(apeC.seat.name, c.seat.name) : SAY.flat(apeC.seat.name, c.seat.name)));
      screenOf(c); board(); return true;
    }
    // a hit knocks the top floors off; the last one brings it down
    function hitBuilding(b, dmg = 1, from = ape) {
      if (b.st !== 0) return;
      b.hp -= dmg; b.shake = 1; b.smoke = 1; bGeo.attributes.aDmg.array[b.i] = Math.min(1, 1 - b.hp / b.max + 0.2); bGeo.attributes.aDmg.needsUpdate = true;
      let ax = b.x - from.x, az = b.z - from.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
      if (b.hp > 0) {
        const cut = Math.min(b.h - 1.5, b.h0 * 0.2), top = b.h;
        if (cut > 0.25) { b.h -= cut; for (let k = 0; k < 9; k++) chunk(b.x + (Math.random() - 0.5) * b.w, top - Math.random() * cut, b.z + (Math.random() - 0.5) * b.d, ax * (2 + Math.random() * 4) + (Math.random() - 0.5) * 3, 2 + Math.random() * 4, az * (2 + Math.random() * 4) + (Math.random() - 0.5) * 3, 0.22 + Math.random() * 0.3, b.tint); for (let k = 0; k < 3; k++) puff(b.x + (Math.random() - 0.5) * b.w, b.h + 0.3, b.z + (Math.random() - 0.5) * b.d, 0.7, 1, 0.6); }
      } else for (let k = 0; k < 4; k++) chunk(b.x + (Math.random() - 0.5) * b.w, Math.min(b.h, 2 + Math.random() * b.h * 0.6), b.z + (Math.random() - 0.5) * b.d, (Math.random() - 0.5) * 5, 3 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.2 + Math.random() * 0.25, b.tint);
      if (b.hp <= 0) collapse(b, ax, az);
    }
    function collapse(b, ax, az) {
      b.st = 1; b.t = 0; b.ux = ax; b.uz = az; b.crushed = false;
      apeC.apeFallsR = (apeC.apeFallsR || 0) + 1; addBill(b.val, 'real estate'); say(pickOf(b.h0 > 7 ? SAY.fall(apeC.seat.name) : SAY.smash(apeC.seat.name)));
      play('gw-fall', 'thud', 1, 0.9 + Math.random() * 0.2); shake = Math.max(shake, 0.5 + b.h0 * 0.05); ctx.vibrate(apeC.seat, 120); if (b.h0 > 6) slowT = 0.16;
      for (let k = 0; k < 8; k++) puff(b.x + (Math.random() - 0.5) * (b.w + 1.5), 0.6 + Math.random(), b.z + (Math.random() - 0.5) * (b.d + 1.5), 1 + Math.random() * 1.2, 1.6 + Math.random(), 1.4);
      for (let k = 0; k < 12; k++) { const a = Math.random() * PI * 2, sp = 3 + Math.random() * 5; chunk(b.x + Math.cos(a) * b.w * 0.4, 1 + Math.random() * b.h * 0.7, b.z + Math.sin(a) * b.d * 0.4, Math.cos(a) * sp + ax * 3, 2 + Math.random() * 5, Math.sin(a) * sp + az * 3, 0.25 + Math.random() * 0.4, b.tint); }
    }
    // where a falling building lands: its footprint stretched the way it tips
    function landZone(b) { const L_ = b.h0 * 0.45; return { x: b.x + b.ux * L_, z: b.z + b.uz * L_, hw: b.w / 2 + Math.abs(b.ux) * L_ + 1, hd: b.d / 2 + Math.abs(b.uz) * L_ + 1 }; }
    function tossCar(car, fx, fz, cx, cz) { if (car.flat || car.fly) return; const dx = car.x - cx, dz = car.z - cz, d = Math.hypot(dx, dz) || 1; Object.assign(car, { fly: true, vx: dx / d * (5 + Math.random() * 3) + fx * 2, vz: dz / d * (5 + Math.random() * 3) + fz * 2, vy: 6 + Math.random() * 3, y: 0.05 }); }
    function crushCar(car) { if (car.flat) return; car.flat = (Math.random() - 0.5) * 2 || 1; car.fly = false; car.y = 0; car.spin = 0; carSet(car); addBill(CAR_M, 'parking'); }
    function smashAt() {
      const [fx, fz] = fwd(), cx = ape.x + fx * SMASH_D, cz = ape.z + fz * SMASH_D, R_ = SMASH_R * (rage ? 1.15 : 1);
      shake = Math.max(shake, 0.5); play('gw-smash', 'thud', 1, 0.8 + Math.random() * 0.3); ctx.vibrate(apeC.seat, 80);
      for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; puff(cx + Math.cos(a) * 1.4, 0.3, cz + Math.sin(a) * 1.4, 0.7, 0.8, 0.6, Math.cos(a) * 3); }
      crater(cx, cz, 3.6 + Math.random()); Object.assign(shock, { t: 0, x: cx, z: cz, r: R_ + 2.2 });
      for (const b of B) { const dx = Math.max(0, Math.abs(cx - b.x) - b.w / 2), dz = Math.max(0, Math.abs(cz - b.z) - b.d / 2); if (Math.hypot(dx, dz) < R_) hitBuilding(b, 1, ape); }
      for (const c of live()) {
        const d = Math.hypot(c.x - cx, c.z - cz);
        if (d < R_ * 0.85) { if (c.st === 'dive' && c.safe > 0) continue; flatten(c, 'smash'); }
        else if (d < R_ + 1.4 && c.st === 'run') { const k = 7 / Math.max(0.5, d); c.vx += (c.x - cx) / d * k; c.vz += (c.z - cz) / d * k; c.stun = 0.5; }
      }
      for (const car of CARS) { const d = Math.hypot(car.x - cx, car.z - cz); if (d < R_ + 0.4) { crushCar(car); play('gw-car', 'thud', 0.6); } else if (d < R_ + 3) tossCar(car, fx, fz, cx, cz); }
    }
    // aim help for thumbs on a phone: a fist that is nearly pointed at someone (or, for a smash, a building) turns to it
    function aimAssist(range, cone, walls, sx = 0, sy = 0) {
      if (Math.hypot(sx, sy) > 0.35) { const want = Math.atan2(sx, -sy); ape.h += Math.max(-1.2, Math.min(1.2, angDiff(want, ape.h))); } // where the thumb points counts, not how far the body has turned
      let best = null, bs = 1e9; const tryAt = (x, z, w) => { const dx = x - ape.x, dz = z - ape.z, d = Math.hypot(dx, dz); if (d > range || d < 0.5) return; const a = Math.atan2(dx, dz), off = Math.abs(angDiff(a, ape.h)); if (off < cone && off * 3 + d * 0.2 + w < bs) { bs = off * 3 + d * 0.2 + w; best = a; } };
      for (const c of live()) if (c.safe <= 0) tryAt(c.x, c.z, 0);
      if (walls) for (const b of B) if (b.st === 0) tryAt(Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, ape.x)), Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, ape.z)), 1.5);
      if (best != null) ape.h = best;
    }
    function grabAt() {
      const [fx, fz] = fwd(); let best = null, bd = 1e9;
      for (const c of live()) { const dx = c.x - ape.x, dz = c.z - ape.z, d = Math.hypot(dx, dz), along = dx * fx + dz * fz; if (d < GRAB_D + 0.6 && (along > 0.4 || d < APE_R + 0.8) && d < bd && !(c.st === 'dive' && c.safe > 0)) { best = c; bd = d; } }
      if (!best) return;
      ape.held = best; ape.holdT = 0; best.st = 'held'; best.wr = 0; best.rocket = false; best.rk.visible = false; best.ch.st.move = 'panic';
      ctx.vibrate(best.seat, 250); say(pickOf(SAY.grab(apeC.seat.name, best.seat.name))); ctx.tone({ type: 'square', f0: 600, f1: 1200, dur: 0.15, vol: 0.06 });
      screenOf(best); screenOf(apeC);
    }
    function throwIt() {
      const v = ape.held; if (!v) return; ape.held = null; const [fx, fz] = fwd();
      v.st = 'fly'; v.t = 0; v.vx = fx * 13; v.vz = fz * 13; v.fvy = 8.5; v.ch.st.move = 'tumble';
      play('gw-throw', 'thud', 0.9); roar(); screenOf(v); screenOf(apeC);
    }
    function dropHeld(free) {
      const v = ape.held; if (!v) return; ape.held = null; const [fx, fz] = fwd();
      v.st = 'run'; v.x = ape.x + fx * (APE_R + 0.9); v.z = ape.z + fz * (APE_R + 0.9); v.safe = SAFE_T; v.ch.st.move = 'stand'; v.ch.st.spin = 0;
      if (free) { ape.flinch = 0.6; say(pickOf(SAY.free(v.seat.name))); }
      screenOf(v); screenOf(apeC);
    }
    function rocketHit(r) {
      play('gw-boom', 'thud', 0.8, 1.2); flash(r.x, r.y, r.z, 1.5, 0xffe6a0); burst(r.x, r.y, r.z, r.by.col); shake = Math.max(shake, 0.2);
      if (ape.safe > 0 || ape.daze > 0) return;
      r.by.landed++; ape.hits.push(T); ape.hits = ape.hits.filter(t => T - t < ROCKET_WIN); ape.flinch = 0.35; if (ape.held) dropHeld(true);
      if (ape.hits.length >= need) { ape.daze = DAZE_T; ape.hits = []; ape.act = null; say(pickOf(SAY.daze(apeC.seat.name))); ctx.tone({ type: 'triangle', f0: 1200, f1: 300, dur: 0.8, vol: 0.12 }); ctx.vibrate(apeC.seat, 600); }
      rkPips();
    }
    function rkPips() { el.rkPips.innerHTML = Array.from({ length: need }, (_, k) => `<i class="${k < ape.hits.length ? 'on' : ''}"></i>`).join(''); el.rk.classList.toggle('daze', ape.daze > 0); el.rk.classList.toggle('safe', ape.daze <= 0 && ape.safe > 0); }

    // ----- bots -----
    const NODES = []; for (const sx of SX) for (const sz of SZ) NODES.push({ x: sx, z: sz });
    function apeBot() {
      if (ape.held) return { x: 0, y: 0, p0: false, p1: ape.holdT > 0.7 };
      let tgt = null, td = 1e9; for (const c of live()) { if (c.safe > 0) continue; const d = Math.hypot(c.x - ape.x, c.z - ape.z); if (d < td) { td = d; tgt = c; } }
      let tx, tz;
      if (tgt) { tx = tgt.x; tz = tgt.z; } else { const b = B.filter(b => b.st === 0).sort((a, b) => Math.hypot(a.x - ape.x, a.z - ape.z) - Math.hypot(b.x - ape.x, b.z - ape.z))[0]; if (!b) return { x: 0, y: 0 }; tx = b.x; tz = b.z; td = 99; }
      const dx = tx - ape.x, dz = tz - ape.z, d = Math.hypot(dx, dz) || 1, [fx, fz] = fwd(), facing = (dx * fx + dz * fz) / d;
      const stuck = Math.hypot(ape.vx, ape.vz) < 0.8 && ape.prevWalk > 0.5;
      return { x: dx / d, y: -dz / d, p0: (td < SMASH_D + 1 && facing > 0.6 && Math.random() < DT * 5) || (stuck && Math.random() < DT * 6) || (!tgt && d < 6 && Math.random() < DT * 3), p1: td < GRAB_D && facing > 0.7 && Math.random() < DT * 7 };
    }
    function manBot(c) {
      if (c.st === 'held') return { x: 0, y: 0, p0: Math.random() < DT * 5, p1: false };
      const ad = Math.hypot(c.x - ape.x, c.z - ape.z);
      c.botT -= DT; const moved = Math.hypot(c.x - c.lx, c.z - c.lz); c.lx = c.x; c.lz = c.z; c.stuck = moved < 0.01 ? c.stuck + DT : 0;
      const cr = crates.find(k => k.on && Math.hypot(k.x - c.x, k.z - c.z) < 7);
      if (c.botT <= 0 || c.stuck > 0.6 || Math.hypot(c.botTx - c.x, c.botTz - c.z) < 1) {
        c.botT = 1 + Math.random(); c.stuck = 0;
        if (cr && !c.rocket) { c.botTx = cr.x; c.botTz = cr.z; }
        else { let best = null, bs = -1e9; for (const p of NODES) { const s = Math.hypot(p.x - ape.x, p.z - ape.z) - Math.hypot(p.x - c.x, p.z - c.z) * 0.35 + Math.random() * 8 - Cs.filter(o => o !== c && !o.ape && Math.hypot(o.botTx - p.x, o.botTz - p.z) < 3).length * 6; if (s > bs) { bs = s; best = p; } } c.botTx = best.x + (Math.random() - 0.5); c.botTz = best.z + (Math.random() - 0.5); }
      }
      let mx = c.botTx - c.x, mz = c.botTz - c.z; const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m;
      if (ad < 7) { mx += (c.x - ape.x) / ad * 0.8; mz += (c.z - ape.z) / ad * 0.8; }
      const mm = Math.hypot(mx, mz) || 1, danger = ape.act === 'smash' && ape.at < 0.3 && ad < SMASH_D + SMASH_R;
      return { x: mx / mm, y: -mz / mm, p0: danger && Math.random() < DT * 5, p1: c.rocket && ad < 14 && Math.random() < DT * 2.4 };
    }

    // ----- collisions -----
    function pushOut(o, r, edge = 0) {
      o.hit = null;
      for (const b of B) {
        if (b.st === 2 || (b.st === 1 && b.t > 0.6)) continue;
        const hw = b.w / 2 + r, hd = b.d / 2 + r, dx = o.x - b.x, dz = o.z - b.z;
        if (Math.abs(dx) < hw && Math.abs(dz) < hd) { const px = hw - Math.abs(dx), pz = hd - Math.abs(dz); o.hit = b; o.hitX = px < pz; if (px < pz) o.x = b.x + Math.sign(dx || 1) * hw; else o.z = b.z + Math.sign(dz || 1) * hd; }
      }
      const ex = BX + edge - r, ez = BZ + edge - r; o.x = Math.max(-ex, Math.min(ex, o.x)); o.z = Math.max(-ez, Math.min(ez, o.z));
    }
    // a corner in the way is walked round: pressed against a wall, whoever is close to its end slides to it and carries on
    // (streets are barely wider than the gorilla, and an alley barely wider than a little guy: nobody hits those with a thumb)
    function roundCorner(o, r, mx, mz, v, reach, dt) {
      const b = o.hit; if (!b) return; const a = o.hitX ? mx : mz, side = o.hitX ? mz : mx; if (Math.abs(a) < 0.4 || Math.abs(a) < Math.abs(side) * 0.8) return;
      if (Math.sign(a) !== Math.sign(o.hitX ? b.x - o.x : b.z - o.z)) return;
      let best = 0, bd = reach;
      for (const s of [-1, 1]) {
        const g = o.hitX ? b.z + s * (b.d / 2 + r + 0.03) - o.z : b.x + s * (b.w / 2 + r + 0.03) - o.x; if (Math.abs(g) >= bd || side * Math.sign(g) < -0.25) continue;
        const x = o.hitX ? o.x + Math.sign(a) * 0.5 : o.x + g, z = o.hitX ? o.z + g : o.z + Math.sign(a) * 0.5; if (Math.abs(x) > BX || Math.abs(z) > BZ || solidAt(x, z, r)) continue;
        bd = Math.abs(g); best = g;
      }
      if (!best) return; const k = Math.sign(best) * Math.min(Math.abs(best), v * Math.abs(a) * dt); if (o.hitX) o.z += k; else o.x += k;
    }

    // ----- the camera: the news chopper frames the gorilla and everyone still running -----
    // (the graphics keep the top corners and the bottom strip; the gorilla has the picture to itself as it lands and as it takes its bow)
    const shot = framer(camera, { pitch: 1.2, side: 0.84, top: 0.72, bottom: 0.7, out: 3.2, into: 1.1, pan: 2 }), cam = shot.cam;
    function frame(dt, snap) {
      const solo = !snap && ((phase === 'intro' && pt > 1.8) || phase === 'over');
      shot.clear(); shot.add(ape.x, 0, ape.z); shot.add(ape.x, APE_S * 2.6 + ape.drop * 0.4, ape.z);
      if (!solo) for (const c of Cs) if (!c.ape && c.st !== 'flat') { shot.add(c.x, 0, c.z); shot.add(c.x, 2.6 + c.fy, c.z); }
      shot.aim(snap ? 0 : dt, { near: solo ? 40 : 46, far: 98 * Math.max(1, 1.7 / camera.aspect), cx: BX * 0.7, cz0: -BZ * 0.6, cz1: BZ * 0.6, shake: snap ? 0 : shake * 1.1 });
    }

    let DT = 0.016, shown = -1; const fist = new THREE.Vector3(), WARN = new THREE.Color(0xff2a20);
    // a press a moment too early (the fists are still coming up, the last roll is not over) is kept and used as soon as it can be
    const early = (o, i, on) => (o.tap[i] = on ? TAP : o.tap[i] - DT) > 0;
    G.update = dt => {
      dt = Math.min(dt, 0.05); if (slowT > 0) { slowT -= dt; dt *= 0.3; } DT = dt; T += dt; pt -= dt; shake = Math.max(0, shake - dt * 1.8);
      if ((sayT -= dt) <= 0) el.say.classList.remove('pop');
      lowerT -= dt; el.lower.classList.toggle('hide', lowerT <= 0 && phase === 'play');
      if (phase === 'intro') { if (ape.drop > 0) { ape.drop = Math.max(0, ape.drop - dt * 34); if (ape.drop === 0) { shake = 1; play('gw-fall', 'thud', 1, 0.7); roar(); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; puff(Math.cos(a) * 2.2, 0.4, Math.sin(a) * 2.2, 1.1, 1.2, 0.8); } } } if (pt <= 0) { phase = 'play'; ctx.banner('SMASH', '', 0.8); for (const c of Cs) screenOf(c); } }
      else if (phase === 'over') { if (pt <= 0) { if (round >= APES) return finish(); startRound(); } }
      const playing = phase === 'play'; if (playing) tR += dt;
      const left = Math.max(0, LIMIT - tR), sec = Math.ceil(left); if (sec !== shown) { shown = sec; el.t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; } el.t.parentNode.classList.toggle('low', playing && left < 10);
      const wasRage = rage; rage = playing && left < 10; hud.classList.toggle('gw-raging', rage);
      if (rage && !wasRage) { say('RAMPAGE: DOUBLE DAMAGE'); roar(); ctx.vibrate(apeC.seat, 300); ctx.status(apeC.seat, { msg: 'RAMPAGE: DOUBLE DAMAGE' }); }
      if (ape.hits.length && T - ape.hits[0] >= ROCKET_WIN) { ape.hits.shift(); rkPips(); } // (an old hit stops counting, so its light goes out)
      if (playing && tR >= LIMIT) endRound();

      // the gorilla
      {
        const k = ctx.ctl(apeC.seat), seat = apeC.seat;
        // a gorilla whose phone sleeps, or that nobody has touched for a while, wrecks the town by itself. None of that goes on its bill
        if (Math.hypot(k.x, k.y) > 0.1 || k.pressed(0) || k.pressed(1)) { ape.quiet = 0; apeC.awake = true; } else if (playing) ape.quiet += dt;
        const auto = !seat.bot && playing && ((!seat.on && !seat.kb && ape.quiet > 1.5) || (G.idle > 0 && ape.quiet > G.idle)); if (auto !== ape.auto) { ape.auto = auto; if (auto) say('NOBODY IS DRIVING THE GORILLA'); }
        const b = (seat.bot || auto) && playing ? apeBot() : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, p0 = early(ape, 0, b ? b.p0 : k.pressed(0)), p1 = early(ape, 1, b ? b.p1 : k.pressed(1));
        ape.cool -= dt; if (ape.safe > 0 && (ape.safe -= dt) <= 0) rkPips(); ape.flinch -= dt; ape.prevWalk = ape.walk; ape.walk = 0;
        if (ape.daze > 0) { ape.daze -= dt; if (ape.daze <= 0) { ape.safe = 3; rkPips(); } const g = Math.exp(-6 * dt); ape.vx *= g; ape.vz *= g; }
        else if (playing) {
          const m = Math.min(1, Math.hypot(sx, sy)), slow = (ape.act ? 0.25 : ape.flinch > 0 ? 0.3 : 1) * (rage ? 1.2 : 1);
          ape.vx += (sx * APE_V * slow - ape.vx) * Math.min(1, dt * 8); ape.vz += (-sy * APE_V * slow - ape.vz) * Math.min(1, dt * 8);
          if (m > 0.2 && !ape.act) { const want = Math.atan2(sx, -sy); ape.h += Math.max(-dt * 6, Math.min(dt * 6, angDiff(want, ape.h))); ape.walk = m; }
          if (!ape.act && ape.cool <= 0 && ape.flinch <= 0) {
            if (p0) { ape.tap[0] = 0; ape.act = 'smash'; ape.at = 0; ape.cool = rage ? 0.5 : 0.75; aimAssist(SMASH_D + SMASH_R, 0.6, true, sx, sy); }
            else if (p1) { ape.tap[1] = 0; if (!ape.held) aimAssist(GRAB_D + 1, 0.9, false, sx, sy); if (ape.held) { ape.act = 'throw'; ape.at = 0; ape.cool = 0.5; } else { ape.act = 'grab'; ape.at = 0; ape.cool = 0.55; } }
          }
        } else { ape.vx = ape.vz = 0; }
        if (ape.act) {
          const was = ape.at; ape.at += dt;
          if (ape.act === 'smash' && was < 0.36 && ape.at >= 0.36) smashAt();
          if (ape.act === 'grab' && was < 0.2 && ape.at >= 0.2) grabAt();
          if (ape.act === 'throw' && was < 0.16 && ape.at >= 0.16) throwIt();
          if (ape.at > (ape.act === 'smash' ? 0.62 : 0.4)) ape.act = null;
        }
        if (ape.held) { ape.holdT += dt; if (ape.holdT > 3 && !ape.act) { ape.act = 'throw'; ape.at = 0; } }
        const ox = ape.x, oz = ape.z; ape.x += ape.vx * dt; ape.z += ape.vz * dt; pushOut(ape, APE_R, 0.5); if (playing && !ape.act) roundCorner(ape, APE_R, sx, -sy, APE_V, 1.7, dt); ape.vx = (ape.x - ox) / Math.max(dt, 1e-4); ape.vz = (ape.z - oz) / Math.max(dt, 1e-4);
        // a gorilla walking into a car steps on it
        for (const car of CARS) if (!car.flat && !car.fly && Math.hypot(car.x - ape.x, car.z - ape.z) < APE_R + 0.3) { crushCar(car); play('gw-car', 'thud', 0.5); }
        // pose
        const A = ape.arms, U = ape.upper, sw = Math.sin(T * 7) * 0.35 * ape.walk;
        let aL = -0.25 + sw, aR = -0.25 - sw, lean = 0.12 + ape.walk * 0.1, side = 0;
        if (ape.act === 'smash') { const t = ape.at; if (t < 0.28) { const q = t / 0.28; aL = aR = -0.25 + (-3.0 + 0.25) * q; lean = 0.12 - 0.35 * q; } else if (t < 0.38) { const q = (t - 0.28) / 0.1; aL = aR = -3.0 + 2.3 * q; lean = -0.23 + 0.75 * q; } else { const q = Math.min(1, (t - 0.38) / 0.24); aL = aR = -0.7 + 0.45 * q; lean = 0.52 - 0.4 * q; } }
        else if (ape.act === 'grab') { const q = Math.min(1, ape.at / 0.18); aR = -0.25 - 1.3 * q; lean = 0.12 + 0.3 * q; }
        else if (ape.act === 'throw') { const t = ape.at; aR = t < 0.1 ? -2.4 - t * 6 : -3.0 + Math.min(1, (t - 0.1) / 0.2) * 2.2; lean = 0.25; }
        if (ape.held && ape.act !== 'throw') aR = -2.4;
        ape.idle = !ape.act && ape.walk < 0.1 && !ape.held && ape.daze <= 0 && phase !== 'over' ? (ape.idle || 0) + dt : 0;
        let zL = 0, zR = 0;
        if (ape.idle > 1.6 || (phase === 'intro' && ape.drop === 0)) { const k = Math.sin(T * 13); aL = -1.5 - Math.max(0, k) * 0.35; aR = -1.5 - Math.max(0, -k) * 0.35; zL = 0.5; zR = -0.5; lean = -0.12; if (Math.floor(T * 13 / PI) !== Math.floor((T - dt) * 13 / PI)) ctx.tone({ type: 'sine', f0: 95, f1: 60, dur: 0.09, vol: 0.07 }); }
        if (ape.daze > 0) { lean = -0.15; side = Math.sin(T * 3) * 0.25; aL = aR = -0.1; }
        if (ape.flinch > 0) lean = -0.3;
        if (phase === 'over') { aL = aR = -2.9 + Math.sin(T * 10) * 0.3; lean = -0.2; }
        A[0].rotation.x += (aL - A[0].rotation.x) * Math.min(1, dt * 18); A[1].rotation.x += (aR - A[1].rotation.x) * Math.min(1, dt * 18); U.rotation.x += (lean - U.rotation.x) * Math.min(1, dt * 12); U.rotation.z = side; A[0].rotation.z += (zL - A[0].rotation.z) * Math.min(1, dt * 14); A[1].rotation.z += (zR - A[1].rotation.z) * Math.min(1, dt * 14);
        const bob = Math.abs(Math.sin(T * 7)) * 0.18 * ape.walk;
        ape.root.position.set(ape.x, ape.drop + bob, ape.z); ape.root.rotation.y = ape.h;
        if (ape.walk > 0.3 && Math.floor(T * 7 / PI) !== Math.floor((T - dt) * 7 / PI)) { shake = Math.max(shake, 0.12); ctx.tone({ type: 'sine', f0: 70, f1: 40, dur: 0.12, vol: 0.1 }); }
        ape.tag.position.set(ape.x, ape.drop + APE_S * 2.75, ape.z);
        stars.visible = ape.daze > 0; if (stars.visible) { stars.position.set(ape.x, APE_S * 2.6, ape.z); stars.rotation.y = T * 3; }
        const [fx, fz] = fwd(); reach.position.set(ape.x + fx * SMASH_D, 0.06, ape.z + fz * SMASH_D);
        reachM.opacity = ape.act === 'smash' && ape.at < 0.36 ? 0.25 + ape.at * 1.6 : Math.max(0, reachM.opacity - dt * 3);
        reachM.opacity = Math.max(reachM.opacity, playing && !ape.act ? 0.12 : 0);
      }

      // the little guys
      for (const c of Cs) {
        if (c.ape) { pucks.setMatrixAt(c.i, _m.makeScale(0, 0, 0)); xray.setMatrixAt(c.i, _m); continue; }
        c.safe -= dt; c.cool -= dt; c.t += dt;
        const k = ctx.ctl(c.seat), b = c.seat.bot && playing ? manBot(c) : null, sx = b ? b.x : k.x, sy = b ? b.y : k.y, p0 = b ? b.p0 : k.pressed(0), p1 = b ? b.p1 : k.pressed(1), dive = early(c, 0, p0 && c.st !== 'held'); if (!c.awake && (p0 || p1 || Math.hypot(sx, sy) > 0.1)) c.awake = true;
        if (c.st === 'held') {
          ape.arms[1].userData.fist.getWorldPosition(fist); c.x = fist.x; c.z = fist.z; c.fy = Math.max(0, fist.y - 1.6);
          c.h += dt * 2; c.ch.st.move = 'panic';
          if (p0) { c.wr++; ctx.vibrate(c.seat, 30); if (c.wr >= 7) dropHeld(true); }
        } else if (c.st === 'fly') {
          c.x += c.vx * dt; c.z += c.vz * dt; c.fvy -= 22 * dt; c.fy += c.fvy * dt; c.ch.st.spin += dt * 12;
          const hit = B.find(b => b.st === 0 && Math.abs(c.x - b.x) < b.w / 2 && Math.abs(c.z - b.z) < b.d / 2 && c.fy < b.h);
          if (hit) { hitBuilding(hit, 1, { x: c.x - c.vx, z: c.z - c.vz }); c.fy = 0; }
          if (c.x < -BX || c.x > BX || c.z < -BZ || c.z > BZ) { c.x = Math.max(-BX, Math.min(BX, c.x)); c.z = Math.max(-BZ, Math.min(BZ, c.z)); }
          if (c.fy <= 0) { c.fy = 0; c.st = 'run'; c.safe = 0; flatten(c, 'thrown'); for (let q = 0; q < 4; q++) puff(c.x, 0.3, c.z, 0.5, 0.7, 0.5); }
        } else if (c.st === 'flat') {
          c.ch.root.scale.set(MAN_S * 1.5, MAN_S * 0.12, MAN_S * 1.5); c.ch.st.spin = 0;
          c.ch.root.visible = c.t < 1.6 || (c.t < 2.4 && Math.floor(c.t * 10) % 2 === 0);
          if (playing && c.t >= FLAT_T) { const p = streetSpot(ape); Object.assign(c, { x: p.x, z: p.z, vx: 0, vz: 0, st: 'run', safe: SAFE_T, t: 0 }); c.ch.root.visible = true; c.ch.root.scale.setScalar(MAN_S); screenOf(c); board(); }
        } else if (playing) {
          c.stun = (c.stun || 0) - dt;
          if (c.st === 'dive') { c.dive -= dt; c.ch.st.spin = (1 - c.dive / 0.38) * PI * 2; if (c.dive <= 0) { c.st = 'run'; c.ch.st.spin = 0; } }
          else {
            const m = Math.min(1, Math.hypot(sx, sy)); if (c.stun <= 0) { c.vx += (sx * MAN_V - c.vx) * Math.min(1, dt * 15); c.vz += (-sy * MAN_V - c.vz) * Math.min(1, dt * 15); } else { c.vx *= 1 - Math.min(1, dt * 4); c.vz *= 1 - Math.min(1, dt * 4); }
            if (m > 0.15) c.h = Math.atan2(sx, -sy);
            c.ch.st.move = c.stun > 0 ? 'sit' : m > 0.15 ? 'run' : Math.hypot(c.x - ape.x, c.z - ape.z) < 7 ? 'panic' : 'stand'; c.ch.st.rate = 13;
            if (dive && c.cool <= 0 && c.stun <= 0) { c.tap[0] = 0; c.st = 'dive'; c.dive = 0.38; c.safe = Math.max(c.safe, 0.38); c.cool = 1.4; const a = m > 0.15 ? c.h : Math.atan2(c.x - ape.x, c.z - ape.z); c.vx = Math.sin(a) * 10; c.vz = Math.cos(a) * 10; c.h = a; c.ch.st.move = 'tumble'; ctx.tone({ type: 'sine', f0: 500, f1: 900, dur: 0.1, vol: 0.05 }); }
            if (p1 && c.rocket) { c.rocket = false; c.rk.visible = false; const m2 = new THREE.Mesh(rocketG, rocketM); scene.add(m2); rockets.push({ m: m2, x: c.x, y: 1.2, z: c.z, by: c, t: 0, tr: 0 }); say(pickOf(SAY.rocket(c.seat.name))); ctx.noise({ dur: 0.35, vol: 0.15, f: 2500 }); screenOf(c); }
          }
          c.x += c.vx * dt; c.z += c.vz * dt; pushOut(c, MAN_R); if (c.st === 'run' && c.stun <= 0) roundCorner(c, MAN_R, sx, -sy, MAN_V, 0.95, dt);
          const ad = Math.hypot(c.x - ape.x, c.z - ape.z); if (ad < APE_R + MAN_R && ad > 0.001) { c.x = ape.x + (c.x - ape.x) / ad * (APE_R + MAN_R); c.z = ape.z + (c.z - ape.z) / ad * (APE_R + MAN_R); }
          for (const cr of crates) if (cr.on && !c.rocket && Math.hypot(cr.x - c.x, cr.z - c.z) < 0.9) { cr.on = false; c.rocket = true; c.rk.visible = true; ctx.vibrate(c.seat, 80); ctx.tone({ type: 'square', f0: 700, f1: 1400, dur: 0.12, vol: 0.06 }); screenOf(c); }
        } else { c.vx = c.vz = 0; c.ch.st.move = phase === 'over' ? (c.roundFlats ? 'sulk' : 'cheer') : 'stand'; }
        if (c.st !== 'flat') { c.ch.root.position.set(c.x, c.fy || 0, c.z); c.ch.root.rotation.y = c.h; if (c.st !== 'fly' && c.st !== 'held') c.fy = 0; }
        else c.ch.root.position.set(c.x, 0.02, c.z);
        c.tag.visible = c.st !== 'flat';
        if (c.safe > 0 && c.st === 'run') c.ch.root.visible = Math.floor(T * 12) % 2 === 0; else if (c.st !== 'flat') c.ch.root.visible = true;
        const fx = Math.sin(ape.h), fz = Math.cos(ape.h), warn = ape.act === 'smash' && ape.at < 0.36 && Math.hypot(c.x - ape.x - fx * SMASH_D, c.z - ape.z - fz * SMASH_D) < SMASH_R + 0.3;
        const up = c.st === 'run' || c.st === 'dive', ps = !c.ch.root.visible && !up || c.st === 'held' ? 0 : MAN_S * (warn ? 1.3 + Math.sin(T * 30) * 0.2 : c.st === 'flat' ? 1.3 : 1);
        pucks.setMatrixAt(c.i, _m.makeScale(ps, 1, ps).setPosition(c.x, 0.09, c.z)); xray.setMatrixAt(c.i, up ? _m.makeScale(MAN_S, MAN_S, MAN_S).setPosition(c.x, 0, c.z) : _m.makeScale(0, 0, 0));
        if (c.warned !== warn) { c.warned = warn; pucks.setColorAt(c.i, warn ? WARN : c.col); pucks.instanceColor.needsUpdate = true; }
        c.ch.update(T, dt);
        if (playing) screenOf(c);
      }
      pucks.instanceMatrix.needsUpdate = xray.instanceMatrix.needsUpdate = true;
      // little guys push each other apart
      const lv = live();
      for (let i = 0; i < lv.length; i++) for (let j = i + 1; j < lv.length; j++) { const a = lv[i], b = lv[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < MAN_R * 2 && d > 0.001) { const p = (MAN_R * 2 - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } }
      if (playing) screenOf(apeC);

      // rockets home in on the gorilla's chest
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i], ty = APE_S * 1.5 + ape.drop, dx = ape.x - r.x, dy = ty - r.y, dz = ape.z - r.z, d = Math.hypot(dx, dy, dz) || 1, sp = 20; r.t += dt;
        r.x += dx / d * sp * dt; r.y += dy / d * sp * dt; r.z += dz / d * sp * dt; r.m.position.set(r.x, r.y, r.z); r.m.lookAt(ape.x, ty, ape.z);
        if ((r.tr -= dt) <= 0) { r.tr = 0.03; puff(r.x, r.y, r.z, 0.24, 0.45, 0.2); }
        if (d < 1.2 || r.t > 3) { if (d < 1.2) rocketHit(r); scene.remove(r.m); rockets.splice(i, 1); }
      }
      if (playing && crates.filter(c => c.on).length < CRATES() && Math.floor(T / 5) !== Math.floor((T - dt) / 5)) spawnCrate();
      crateSet();

      // buildings: shaking, falling, crushing
      let moved = false;
      for (const b of B) {
        if (b.shake > 0) { b.shake = Math.max(0, b.shake - dt * 4); moved = true; bSet(b); }
        if (b.smoke > 0 && b.st !== 1) { if (b.st === 2) b.smoke -= dt; if (Math.random() < dt * (b.st === 2 ? 2.2 : 3.5 * bGeo.attributes.aDmg.array[b.i])) smoke(b.x + (Math.random() - 0.5) * b.w * 0.6, (b.st === 2 ? 0.8 : b.h) + 0.3, b.z + (Math.random() - 0.5) * b.d * 0.6, 0.5 + Math.random() * 0.4, 2.6, 2.2, 0.6); }
        if (b.st === 1) {
          b.t += dt; moved = true;
          if (!b.crushed && b.t > 0.45) { // it lands: everything under it is flat, and a tall one takes a floor off whatever it hits
            b.crushed = true; const Z = landZone(b), inZ = (x, z) => Math.abs(x - Z.x) < Z.hw && Math.abs(z - Z.z) < Z.hd;
            for (const c of live()) if (inZ(c.x, c.z)) flatten(c, 'crush');
            for (const car of CARS) if (!car.flat && inZ(car.x, car.z)) crushCar(car);
            if (b.h0 > 4.5) for (const o of B) if (o !== b && o.st === 0 && Math.abs(o.x - Z.x) < Z.hw + o.w / 2 - 1 && Math.abs(o.z - Z.z) < Z.hd + o.d / 2 - 1) hitBuilding(o, 1, b);
            shake = Math.max(shake, 0.35 + b.h0 * 0.04); for (let k = 0; k < 8; k++) { const q = Math.random(); puff(b.x + b.ux * b.h0 * 0.9 * q + (Math.random() - 0.5) * 2, 0.5, b.z + b.uz * b.h0 * 0.9 * q + (Math.random() - 0.5) * 2, 1.2 + Math.random(), 1.8, 1.2); }
          }
          if (Math.random() < dt * 14) puff(b.x + (Math.random() - 0.5) * b.w, 0.5 + Math.random() * 2, b.z + (Math.random() - 0.5) * b.d, 0.9 + Math.random(), 1.4, 1.8);
          if (b.t > 1.4) { b.st = 2; b.smoke = 6; const mi = moundM.count++; moundM.setMatrixAt(mi, _m.compose(_p.set(b.x, 0, b.z), _q.setFromEuler(_e.set(0, Math.random() * PI, 0)), _s.set(b.w * 0.6, Math.min(1.6, 0.5 + b.h * 0.08), b.d * 0.6))); moundM.instanceMatrix.needsUpdate = true; }
          bSet(b);
        }
      }
      if (moved) bMesh.instanceMatrix.needsUpdate = roofAC.instanceMatrix.needsUpdate = roofWT.instanceMatrix.needsUpdate = true;
      // flying chunks land and stay as rubble
      let chM = false;
      for (let i = 0; i < NCH; i++) {
        const c = chunks[i]; if (!c.live || c.rest) continue; chM = true;
        c.vy -= 20 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += dt * 6;
        if (c.y < c.s / 2) { c.y = c.s / 2; c.vy *= -0.3; c.vx *= 0.6; c.vz *= 0.6; if (Math.abs(c.vy) < 0.8) c.rest = true; }
        chunkM.setMatrixAt(i, _m.compose(_p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.r, c.r * 0.7, 0)), _s.set(c.s, c.s, c.s)));
      }
      if (chM) chunkM.instanceMatrix.needsUpdate = true;
      stepPuffs(dt); stepSparks(dt);
      // flying cars
      for (const car of CARS) if (car.fly) { car.vy -= 20 * dt; car.x += car.vx * dt; car.z += car.vz * dt; car.y += car.vy * dt; car.spin += dt * 9; if (car.y <= 0) { crushCar(car); puff(car.x, 0.3, car.z, 0.6, 0.7, 0.5); play('gw-car', 'thud', 0.4, 1.2); } else carSet(car); }
      // the shockwave
      if (shock.t < 0.4) { shock.t += dt; const q = shock.t / 0.4; shockR.visible = true; shockR.position.set(shock.x, 0.12, shock.z); shockR.scale.setScalar(0.8 + q * shock.r); shockM.opacity = 0.75 * (1 - q); } else shockR.visible = false;
      frame(dt, false);
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.dispose = () => { scene.remove(ape.root); if (apeBody) apeBody.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); if (o.isSprite) { o.material.map && o.material.map.dispose(); o.material.dispose(); } }); for (const o of own) o.dispose && o.dispose(); for (const m of [bMesh, moundM, chunkM, PF.mesh, sparkM, pucks, xray, markM, crM, roofAC, roofWT, carBody, carTop, crateM]) m.dispose(); };

    // ----- test hooks -----
    G.place = (i, x, z, h) => { const c = Cs[i]; if (c.ape) { ape.x = x; ape.z = z; if (h != null) ape.h = h; } else { c.x = x; c.z = z; c.vx = c.vz = 0; if (h != null) c.h = h; c.safe = 0; } };
    G.crate = (x, z) => { const c = crates.find(c => !c.on) || crates[0]; Object.assign(c, { x, z, on: true }); };
    G.skip = () => { if (phase === 'play') tR = LIMIT; };
    G.cam = cam; G.frame = () => frame(0, true); G.facing = (x, z) => Math.atan2(x - ape.x, z - ape.z);

    startRound(); frame(0, true);
    return G;
  },
};
