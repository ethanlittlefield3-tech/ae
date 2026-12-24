// ---------- WILD WEST TRAIN JOB: a six minute western that the gang plays. Ten scenes, cut like a film, and it never stops ----------
// The Iron Duchess carries a mine's worth of gold across the desert. The gang rides it down on horseback, jumps aboard,
// punches the railroad's guards off the roof (ducking the low bridges), blows the safe in the express car, shoots the
// posse's hats off, shovels coal to outrun the law's own train, blows the trestle bridge behind them, jumps before the
// end of the line, shoots its way down Main Street, outdraws the Sheriff at high noon, and splits the gold. Or doesn't.
// Every phone is a stick and a button, and the button says what it does in this scene. A screw-up never stops the movie:
// it just makes it dumber (and costs a sip). The script, the bounty and the drinks are in trainjob-logic.js; the shapes
// are in trainjob-art.js; this file is the film set, the camera and the rules of each scene.
// No physics engine: the train stands still and the desert scrolls past it, and everyone moves on a floor with simple pushes.
import * as THREE from 'three';
import { SKIN } from '../chars.js';
import { rng } from '../rng.js';
import { SCENES, sceneIndex, money, review, split, tally, credit, sheriffDraw, bridgeGrade, target } from './trainjob-logic.js';
import * as A from './trainjob-art.js';

const { ROOF, CARS, WHEELS, HORSE, SAFE, COVER, BR, DEEP, POPS, SIGNS } = A;
const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const angTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const VT = 16;           // the train's speed: the desert scrolls past it at this many metres a second
const NOSE = CARS.loco[1]; // the front of the cowcatcher, in the train's own frame
const NOSTAT = { id: '', pts: 0, gold: 0, guards: 0, hats: 0, dyn: 0, packs: 0, shovels: 0, toots: 0, fast: 0, perfect: 0, jumped: 0, prickled: 0, bucked: 0, lassoed: 0, clothes: 0, fell: 0, charred: 0, hatoff: 0, foot: 0, rode: 0, early: 0 };
const ZERO = { x: 0, y: 0, d0: false, p0: false, d1: false, p1: false };
const SOOT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, color: 0x3a3330 });

function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }

export default {
  id: 'trainjob', title: 'WILD WEST TRAIN JOB', color: '#E2724E', phoneBg: '#1E100A', music: 'trainjob', musicVol: 0.45,
  tagline: 'Horses. A gold train. A bridge full of dynamite. High noon.',
  tags: ['Co-op movie', 'Everyone together', '10 scenes'],
  story: "The Iron Duchess hauls a whole mine's worth of gold across the desert every Tuesday, and today is Tuesday. Your gang has horses, a plan, and a worrying amount of dynamite. Ride the train down, fight your way along the roof, blow the safe, lose the posse, blow the bridge, and settle it with the Sheriff of Dry Gulch at high noon. Then split the gold. Fairly. Probably.",
  how: ['Your phone is a stick and a button. The button changes every scene and says what it does.', 'Catch the train on horseback, punch the guards off the roof, blow the safe, shoot the posse\'s hats off.', 'Duck under the low bridges. Never draw before the TV says DRAW.', 'At the end you split the gold, or take it all. Everyone picks in secret.'],
  phone: 'Watch the big screen.\nYour button changes every scene.',
  drinks: 'Every screw-up is a sip (3 at most). The Most Wanted hands out 3. A lone thief hands out 2 and everyone else drinks 1; caught in a standoff, every thief drinks 2.',
  wins: 'A LEGEND ending (60% or more) and the whole gang wins. A lone thief always wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L0 = ctx.quality.L(), test = !!ctx.test;
    const LEN = clamp(ctx.opt('tjlen', 1), 0.1, 3), rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 2400);
    const own = [], keep = o => { own.push(o); return o; };
    const ISKIN = keep(SKIN.clone()); // the instanced things' own copy: one material on both kinds has three.js work its shader out again at every switch
    if (!test) for (const [k, f] of [['tj-boom', 'kenney-scifi/explosionCrunch_000.ogg'], ['tj-boom2', 'kenney-scifi/lowFrequency_explosion_001.ogg'], ['tj-punch', 'kenney-impact/impactPunch_heavy_001.ogg'], ['tj-punch2', 'kenney-impact/impactPunch_medium_002.ogg'], ['tj-punch3', 'kenney-impact/impactPunch_heavy_003.ogg'],
      ['tj-metal', 'kenney-impact/impactMetal_heavy_002.ogg'], ['tj-glass', 'kenney-impact/impactGlass_heavy_001.ogg'], ['tj-wood', 'kenney-impact/impactWood_heavy_001.ogg'], ['tj-plank', 'kenney-impact/impactPlank_medium_002.ogg'], ['tj-bell', 'kenney-impact/impactBell_heavy_001.ogg'],
      ['tj-sting', 'kenney-jingles/jingles_STEEL04.ogg'], ['tj-win', 'kenney-jingles/jingles_STEEL07.ogg'], ['tj-lose', 'kenney-jingles/jingles_STEEL09.ogg'], ['tj-gold', 'kenney-impact/impactMetal_light_002.ogg'], ['tj-step', 'kenney-impact/footstep_wood_001.ogg']]) ctx.sound(k, f);
    const snd = (k, alt = 'thud', v = 0.7, rate = 0.9 + Math.random() * 0.2) => ctx.sfx(ctx.hasSound(k) ? k : alt, v, rate);
    const smack = (v = 0.6) => snd(['tj-punch', 'tj-punch2', 'tj-punch3'][(Math.random() * 3) | 0], 'thud', v);
    const whoosh = (v = 0.25, f = 900, dur = 0.5) => ctx.noise({ dur, vol: v, f });
    // a six-shooter: a crack of noise and a thump
    const bang = (v = 0.5) => { ctx.noise({ dur: 0.16, vol: v, f: 3200 }); ctx.tone({ type: 'triangle', f0: 180, f1: 50, dur: 0.18, vol: v * 0.45 }); };
    const whistle = (v = 0.07) => { ctx.tone({ type: 'sawtooth', f0: 520, f1: 540, dur: 0.6, vol: v }); ctx.tone({ type: 'sawtooth', f0: 660, f1: 680, dur: 0.6, vol: v * 0.8 }); ctx.tone({ type: 'sine', f0: 780, f1: 800, dur: 0.6, vol: v }); };
    const beep = (f = 990, dur = 0.06, vol = 0.05) => ctx.tone({ type: 'square', f0: f, f1: f, dur, vol });

    // ================= light and sky: a hard desert noon, and a sunset for the end =================
    const hemi = new THREE.HemisphereLight(0xfff0d8, 0x8a5a3a, 1.35), key = new THREE.DirectionalLight(0xfff0d0, 2.6), fill = new THREE.DirectionalLight(0x9ab8e8, 0.7);
    key.castShadow = L0.sh; key.shadow.mapSize.set(L0.map, L0.map); key.shadow.bias = -0.0006; scene.add(hemi, key, key.target, fill, fill.target);
    const lightAt = (x, y, z, r = 14, far = 90, sd = 1) => { shadeR = r; key.target.position.set(x, y, z); key.position.set(x + 10, y + 22, z + 14 * sd); fill.target.position.set(x, y, z); fill.position.set(x - 12, y + 6, z - 18 * sd); Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far }); key.shadow.camera.updateProjectionMatrix(); };
    function skyGeo(stops) {
      const g = keep(new THREE.SphereGeometry(1000, 32, 18)), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), st = stops.map(([y, h]) => [y, new THREE.Color(h)]);
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 1000; let k = 0; while (k < st.length - 2 && y > st[k + 1][0]) k++; const [y0, a] = st[k], [y1, b] = st[k + 1]; c.copy(a).lerp(b, clamp((y - y0) / (y1 - y0), 0, 1)); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    }
    const skyM = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    const skyDay = skyGeo([[-1, 0xc9a37a], [-0.05, 0xe8c9a0], [0, 0xf7e3c0], [0.06, 0xbcd6ea], [0.3, 0x6fa6dc], [1, 0x2f6fc4]]);
    const skyDusk = skyGeo([[-1, 0x3a2030], [-0.05, 0x8a4a40], [0, 0xffb060], [0.05, 0xff8a5a], [0.16, 0xd0587a], [0.4, 0x5a3a7a], [1, 0x1a1640]]);
    const sky = new THREE.Group(); scene.add(sky);
    const skyMesh = new THREE.Mesh(skyDay, skyM); skyMesh.renderOrder = -2; sky.add(skyMesh);
    const sunM = keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false, depthWrite: false })), sun = new THREE.Mesh(keep(new THREE.CircleGeometry(30, 32)), sunM); sun.renderOrder = -1; sky.add(sun);
    function skyMode(dusk) {
      skyMesh.geometry = dusk ? skyDusk : skyDay; sunM.color.set(dusk ? 0xffb050 : 0xfff6d8);
      const d = dusk ? V(-0.95, 0.06, -0.3).normalize() : V(0.3, 0.75, -0.6).normalize(); sun.position.copy(d).multiplyScalar(940); sun.lookAt(0, 0, 0); sun.scale.setScalar(dusk ? 1.6 : 1);
      hemi.color.set(dusk ? 0xffb890 : 0xfff0d8); hemi.groundColor.set(dusk ? 0x4a2a3a : 0x8a5a3a); key.color.set(dusk ? 0xff9a5a : 0xfff0d0); key.intensity = dusk ? 2.0 : 2.6; hemi.intensity = dusk ? 1.0 : 1.35;
      scene.fog = new THREE.Fog(dusk ? 0xc87a68 : 0xead2ae, 160, 1300);
    }

    // ================= the desert: sand, the track, and everything that rushes past it =================
    const groundTex = keep(canvasTex(512, 512, (x, w, h) => {
      const r = rng(5); x.fillStyle = '#d6a468'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const v = r(); x.fillStyle = v < 0.5 ? 'rgba(160,100,50,0.10)' : v < 0.8 ? 'rgba(255,230,180,0.12)' : 'rgba(120,80,40,0.14)'; x.fillRect(r() * w, r() * h, 2 + r() * 9, 1 + r() * 3); }
      for (let i = 0; i < 90; i++) { x.fillStyle = i % 3 ? 'rgba(110,120,60,0.55)' : 'rgba(150,140,80,0.5)'; x.beginPath(); x.arc(r() * w, r() * h, 1.5 + r() * 3, 0, 7); x.fill(); }
      for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(140,80,50,0.35)'; x.beginPath(); x.ellipse(r() * w, r() * h, 3 + r() * 5, 2 + r() * 3, r() * 3, 0, 7); x.fill(); }
    }, [80, 80]));
    const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(3200, 3200).rotateX(-PI / 2)), keep(new THREE.MeshLambertMaterial({ map: groundTex }))); ground.receiveShadow = true; scene.add(ground);
    const sleeperTex = keep(canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#a88a62'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { x.fillStyle = '#5a3c22'; x.fillRect(i * 64 + 10, 4, 34, h - 8); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(i * 64 + 10, h - 12, 34, 8); } for (let i = 0; i < 300; i++) { x.fillStyle = 'rgba(90,80,70,0.3)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, [1, 1]));
    sleeperTex.repeat.set(3200 / 2.8, 1);
    const track = new THREE.Group(); scene.add(track);
    { const bed = new THREE.Mesh(keep(new THREE.PlaneGeometry(3200, 3.0).rotateX(-PI / 2)), keep(new THREE.MeshLambertMaterial({ map: sleeperTex }))); bed.position.y = 0.05; bed.receiveShadow = true; track.add(bed);
      const rails = new THREE.Mesh(keep(A.railsGeo(3200)), SKIN); rails.receiveShadow = true; track.add(rails); }
    const mesas = new THREE.Mesh(keep(A.mesasGeo(rng(9))), SKIN); scene.add(mesas);
    const _o = new THREE.Object3D(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color();
    // everything that rushes past: instanced cacti, rocks, sagebrush, telegraph poles and tumbleweeds. Course things (the ride's) can be hit
    // (nothing culls an instanced mesh piece by piece: paintScenery leaves out what is behind the camera, and puts what stands in
    // the shadow's light first, so the shadow map draws those alone and not a hundred cacti out to the horizon)
    const nearShadow = m => { let all = 0; m.onBeforeShadow = () => { all = m.count; m.count = m.userData.near; }; m.onAfterShadow = () => { m.count = all; }; };
    const inst = (geo, max, cast = true) => { const m = new THREE.InstancedMesh(keep(geo), ISKIN, max); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
    const MESH = { cactus: inst(A.cactusGeo(), 140), rock: inst(A.rockGeo(), 140), bush: inst(A.bushGeo(), 120, false), pole: inst(A.poleGeo(), 40), weed: inst(A.weedGeo(), 12, false) };
    for (const k of ['cactus', 'rock', 'pole']) { MESH[k].userData.near = 0; nearShadow(MESH[k]); }
    const DEC = [], COURSE = [], SPAN = 560, SEEN = { cactus: [], rock: [], bush: [], pole: [] }, _dir = new THREE.Vector3();
    { const r = rng(21);
      for (let i = 0; i < 300; i++) { const k = i < 70 ? 'cactus' : i < 140 ? 'rock' : 'bush', sd = r() < 0.5 ? -1 : 1; DEC.push({ k, x: (r() - 0.5) * SPAN, z: sd * (14 + r() * 130), s: k === 'rock' ? 0.6 + r() * 2.2 : 0.7 + r() * 0.7, r: r() * 6.28 }); }
      for (let i = 0; i < 24; i++) DEC.push({ k: 'pole', x: -SPAN / 2 + i * (SPAN / 24), z: -6, s: 1, r: 0 }); }
    const WEED = Array.from({ length: 6 }, (_, i) => ({ x: -60 + i * 40, z: 30 + i * 7, vz: -4 - i, y: 0.5, r: 0 }));
    let decorOn = false, weedsOn = false, polesOn = true;
    let shadeR = 14; // how far the shadow's light reaches round key.target (lightAt)
    function lookAtDecor(d) {
      if (d.gone || (d.k === 'pole' && !polesOn)) return;
      const kx = d.x - key.target.position.x, kz = d.z - key.target.position.z, near = d.k !== 'bush' && Math.abs(kx) < shadeR + 8 && Math.abs(kz) < shadeR + 8;
      if (!near) { const x = d.x - camera.position.x, z = d.z - camera.position.z, l = Math.hypot(x, z); if (l > 14 && x * _dir.x + z * _dir.z < l * 0.5) return; } // (wider than any lens in the film)
      d.near = near; SEEN[d.k].push(d);
    }
    function paintScenery() {
      for (const k in SEEN) SEEN[k].length = 0;
      if (decorOn) { camera.getWorldDirection(_dir); _dir.y = 0; _dir.normalize(); for (const d of DEC) lookAtDecor(d); for (const d of COURSE) lookAtDecor(d); }
      for (const kk in SEEN) {
        const m = MESH[kk], L = SEEN[kk]; let k = 0;
        for (let pass = 0; pass < 2; pass++) {
          for (const d of L) { if (d.near !== !pass || k >= m.instanceMatrix.count) continue; _o.position.set(d.x, d.y || 0, d.z); _o.rotation.set(d.tilt || 0, d.r, 0); _o.scale.setScalar(d.s); _o.updateMatrix(); m.setMatrixAt(k++, _o.matrix); }
          if (!pass) m.userData.near = k;
        }
        m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = true;
      }
      let w = 0; if (weedsOn) for (const t of WEED) { _o.position.set(t.x, t.y, t.z); _o.rotation.set(t.r, t.r * 0.6, t.r * 0.3); _o.scale.setScalar(1.2); _o.updateMatrix(); MESH.weed.setMatrixAt(w++, _o.matrix); }
      MESH.weed.count = w; MESH.weed.visible = w > 0; MESH.weed.instanceMatrix.needsUpdate = true;
    }
    // the desert slides past at v (toward -x): the sand and sleepers as textures, everything else wraps round
    let scrollV = 0;
    function stepDesert(dt) {
      const v = scrollV, d = v * dt;
      if (v) { groundTex.offset.x = (groundTex.offset.x + d / 40) % 1; sleeperTex.offset.x = (sleeperTex.offset.x + d / 2.8) % 1;
        for (const o of DEC) { o.x -= d; if (o.x < -SPAN / 2) o.x += SPAN; } for (const o of COURSE) o.x -= d; }
      if (weedsOn) for (const t of WEED) { t.x -= d * 0.92; t.z += t.vz * dt; t.r += dt * (t.vz < 0 ? 5 : -5); t.y = 0.55 + Math.abs(Math.sin(t.r * 0.8)) * 0.6; if (t.z < -40 || t.x < -200) { t.z = 40 + Math.random() * 20; t.x = camera.position.x + 30 + Math.random() * 80; } }
    }

    // ================= the train: six cars. Its own group stands still while the desert scrolls (or moves, where a scene says so) =================
    const TR = new THREE.Group(), REAR = new THREE.Group(); scene.add(TR); TR.add(REAR);
    const carM = {}, geoOf = {};
    for (const [k, f] of [['loco', A.locoGeo], ['tender', A.tenderGeo], ['express', A.expressGeo], ['passenger', A.passengerGeo], ['boxcar', A.boxcarGeo], ['caboose', A.cabooseGeo]]) {
      geoOf[k] = keep(f()); const m = new THREE.Mesh(geoOf[k], SKIN); m.castShadow = true; m.receiveShadow = true; carM[k] = m; (['passenger', 'boxcar', 'caboose'].includes(k) ? REAR : TR).add(m);
    }
    const fireM = new THREE.Mesh(keep(A.fireGeo()), keep(new THREE.MeshBasicMaterial({ color: 0xff8a2a }))); fireM.visible = false; TR.add(fireM);
    // the law's own train: a navy engine and one car, for the chase and the bridge
    const LT = new THREE.Group(); scene.add(LT); LT.visible = false;
    { const l = new THREE.Mesh(keep(A.locoGeo(0x2a3f7a)), SKIN), c = new THREE.Mesh(geoOf.passenger, SKIN); l.castShadow = c.castShadow = true; c.position.x = 12.5; LT.add(c, l); LT.userData.loco = l; LT.userData.car = c; }
    const signTex = keep(canvasTex(1024, 1024, (x, w, h) => {
      const st = { 'IRON DUCHESS': ['#7a1a14', '#f2c94a'], 'GOLD EXPRESS': ['#234a2c', '#f2c94a'], 'SIDEWINDER LINE': ['#5a1a22', '#f0e2b8'], 'WANTED': ['#f0e2c0', '#2a1a10'], 'THE LAW': ['#1a2a5a', '#f2c94a'] };
      SIGNS.forEach((t, i) => { const [bg, fg] = st[t] || ['#efe2c2', '#3a2414'], y = i * 64; x.fillStyle = bg; x.fillRect(0, y, w, 64); x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(6, y + 6, w - 12, 52); x.fillStyle = fg; x.font = 'bold 44px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, y + 34, w - 40); });
    }));
    const signMat = keep(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide, fog: true }));
    { const L = []; for (const sd of [-1, 1]) { const ry = sd > 0 ? 0 : PI, z = sd * 1.33; L.push({ i: 0, p: [CARS.loco[0] + 1.3, 2.05, sd * 1.29], ry, w: 2.2, h: 0.34 }, { i: 1, p: [5.9, 1.86, z], ry, w: 2.6, h: 0.42 }, { i: 1, p: [12.1, 1.86, z], ry, w: 2.6, h: 0.42 }); }
      const sg = new THREE.Mesh(keep(A.signPlanes(L)), signMat); TR.add(sg);
      const R = []; for (const sd of [-1, 1]) R.push({ i: 2, p: [-3.5, 3.07, sd * 1.335], ry: sd > 0 ? 0 : PI, w: 4.2, h: 0.28 }); const rg = new THREE.Mesh(keep(A.signPlanes(R)), signMat); REAR.add(rg); }
    // the wheels of both trains, and the engines' coupling rods, in two instanced meshes
    const WL = []; for (const [car, list] of Object.entries(WHEELS)) for (const [x, r] of list) for (const sd of [-1, 1]) WL.push({ car, x, r, z: sd * 1.06 });
    const wheels = inst(A.wheelGeo(), WL.length + 24, false), rods = inst(A.rodGeo(), 4, false);
    const TRAINS = [{ g: TR, d: 0, lastX: 0, v: 0, cars: ['loco', 'tender', 'express', 'passenger', 'boxcar', 'caboose'] }, { g: LT, d: 0, lastX: 0, v: 0, cars: ['loco', 'passenger'] }];
    function paintWheels(dt) {
      let k = 0, rk = 0;
      for (const t of TRAINS) {
        if (!t.g.visible) continue; t.g.updateMatrixWorld(true);
        t.d += (t === TRAINS[0] && scrollV ? scrollV : t.v) * dt; const ang = -t.d;
        for (const w of WL) {
          if (!t.cars.includes(w.car)) continue; let mesh = t === TRAINS[0] ? carM[w.car] : (w.car === 'loco' ? LT.userData.loco : LT.userData.car); if (!mesh.visible || !mesh.parent.visible) continue;
          if (t !== TRAINS[0] && w.car === 'passenger') { /* the law's car rides on the passenger car's wheels */ }
          _o.position.set(w.x, w.r, w.z); _o.rotation.set(0, 0, ang / w.r); _o.scale.set(w.r, w.r, w.r * 0.6); _o.updateMatrix(); _m.multiplyMatrices(mesh.matrixWorld, _o.matrix); wheels.setMatrixAt(k++, _m);
        }
        const loco = t === TRAINS[0] ? carM.loco : LT.userData.loco; if (!loco.visible) continue;
        for (const sd of [-1, 1]) { const a = ang / 0.8 + (sd > 0 ? 0 : PI / 2); _o.position.set(26.35 + Math.cos(a) * 0.32, 0.8 + Math.sin(a) * 0.32, sd * 1.32); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); _m.multiplyMatrices(loco.matrixWorld, _o.matrix); rods.setMatrixAt(rk++, _m); }
      }
      wheels.count = k; wheels.visible = k > 0; wheels.instanceMatrix.needsUpdate = true; rods.count = rk; rods.visible = rk > 0; rods.instanceMatrix.needsUpdate = true;
    }

    // ================= horses: bodies, legs and blankets, three instanced meshes for every horse in the film =================
    const MAXH = 20, hBody = inst(A.horseBodyGeo(), MAXH), hLeg = inst(A.horseLegGeo(), MAXH * 4), hBlank = inst(A.blanketGeo(), MAXH, false);
    const HS = Array.from({ length: MAXH }, (_, i) => ({ i, on: false, x: 0, y: 0, z: 0, yaw: 0, ph: Math.random() * 6, gait: 1, coat: A.COATS[i % A.COATS.length], blanket: 0x8a8a8a, sc: 1, rear: 0, graze: 0 }));
    const horseFree = () => HS.find(h => !h.on && h.i >= 7);
    const _hm = new THREE.Matrix4();
    function paintHorses(dt) {
      let b = 0, l = 0;
      for (const h of HS) {
        if (!h.on) continue; h.ph += dt * (2 + 9 * h.gait);
        const bob = Math.abs(Math.sin(h.ph)) * 0.12 * h.gait, pitch = Math.sin(h.ph) * 0.06 * h.gait - h.rear;
        _o.position.set(h.x, h.y + bob * (1 - h.rear), h.z); _o.rotation.set(0, h.yaw, pitch, 'YXZ'); _o.scale.setScalar(h.sc); _o.updateMatrix(); _hm.copy(_o.matrix);
        hBody.setMatrixAt(b, _hm); hBody.setColorAt(b, _c.set(h.coat)); hBlank.setMatrixAt(b, _hm); hBlank.setColorAt(b, _c.set(h.blanket)); b++;
        HORSE.hips.forEach(([x, y, z], j) => { const a = h.gait > 0.05 ? Math.sin(h.ph + [0, 0.5, PI, PI + 0.5][j]) * 0.75 * h.gait : (j < 2 && h.graze ? -0.05 : 0); _o.position.set(x, y, z); _o.rotation.set(0, 0, a + (j < 2 ? h.rear * 1.6 : 0)); _o.scale.setScalar(1); _o.updateMatrix(); _m.multiplyMatrices(_hm, _o.matrix); hLeg.setMatrixAt(l++, _m); });
      }
      hBody.count = hBlank.count = b; hLeg.count = l; hBody.visible = hBlank.visible = hLeg.visible = b > 0;
      for (const m of [hBody, hBlank, hLeg]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    const seatOf = h => { _o.position.set(h.x, h.y, h.z); _o.rotation.set(0, h.yaw, 0); _o.scale.setScalar(h.sc); _o.updateMatrix(); return _p.set(HORSE.seat[0], HORSE.seat[1] + Math.abs(Math.sin(h.ph)) * 0.12 * h.gait, HORSE.seat[2]).applyMatrix4(_o.matrix); };

    // ================= people who are not players, many to a mesh: guards, posse riders, deputies. And everybody's hats =================
    const PPL = { guard: inst(A.guardGeo(), 16), rider: inst(A.riderGeo(), 12), deputy: inst(A.deputyGeo(), 16) };
    const hats = inst(A.hatGeo(), 64), HAT = [];   // HAT: the hats that are not on anybody: flying off, or lying in the dirt
    const NPC = []; // every non-player person in the scene: { k, x, y, z, yaw, tilt, roll, sc, hat: colour or null, hats: how many stacked }
    function paintPeople() {
      const k = { guard: 0, rider: 0, deputy: 0 }; let h = 0;
      for (const p of NPC) {
        if (p.hide) continue; const m = PPL[p.k]; if (k[p.k] >= 16) continue;
        _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.tilt || 0, p.yaw || 0, p.roll || 0, 'YXZ'); _o.scale.setScalar(p.sc || 1); _o.updateMatrix(); m.setMatrixAt(k[p.k]++, _o.matrix);
        if (p.hat != null && p.hats > 0) { const top = p.k === 'rider' ? 1.15 : 1.66; for (let j = 0; j < p.hats; j++) { _p.set(0, top + j * 0.2, 0).applyMatrix4(_o.matrix); _m.compose(_p, _q.setFromEuler(_o.rotation), _s.setScalar((p.sc || 1) * (p.k === 'rider' ? 1.05 : 1))); hats.setMatrixAt(h, _m); hats.setColorAt(h++, _c.set(p.hat)); } }
      }
      for (const kk in k) { PPL[kk].count = k[kk]; PPL[kk].visible = k[kk] > 0; PPL[kk].instanceMatrix.needsUpdate = true; }
      for (const c of C) {
        if (!c.hatOn || !c.ch.root.visible || h >= 60) continue; c.head.updateWorldMatrix(true, false);
        _o.position.set(0, c.hatY, 0); _o.rotation.set(-0.08, 0, 0); _o.scale.setScalar(c.hatS); _o.updateMatrix(); _m.multiplyMatrices(c.head.matrixWorld, _o.matrix); hats.setMatrixAt(h, _m); hats.setColorAt(h++, _c.set(c.col).lerp(_k1.set(0xffffff), 0.12));
      }
      for (const f of HAT) { if (h >= 64) break; _o.position.set(f.x, f.y, f.z); _o.rotation.set(f.rx, f.ry, f.rz); _o.scale.setScalar(f.s); _o.updateMatrix(); hats.setMatrixAt(h, _o.matrix); hats.setColorAt(h++, _c.set(f.col)); }
      hats.count = h; hats.visible = h > 0; hats.instanceMatrix.needsUpdate = true; if (hats.instanceColor) hats.instanceColor.needsUpdate = true;
    }
    const _k1 = new THREE.Color();
    // a hat flies off: from a point, with a push, spinning, and lands on the floor (y0) where it lies for a while
    function hatFly(x, y, z, col, vx = 0, vz = 0, y0 = 0, s = 1) { HAT.push({ x, y, z, vx: vx + (Math.random() - 0.5) * 2, vy: 4 + Math.random() * 2, vz: vz + (Math.random() - 0.5) * 2, rx: 0, ry: Math.random() * 6, rz: 0, wx: (Math.random() - 0.5) * 18, wz: (Math.random() - 0.5) * 18, col, y0, t: 0, s }); if (HAT.length > 24) HAT.shift(); }
    function stepHats(dt) {
      for (let i = HAT.length - 1; i >= 0; i--) {
        const f = HAT[i]; f.t += dt;
        if (f.y > f.y0 + 0.02 || f.vy > 0) { f.vy -= 9 * dt; f.vx *= 0.99; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rx += f.wx * dt; f.rz += f.wz * dt; if (f.y < f.y0) { f.y = f.y0; f.vy = 0; f.rx = 0; f.rz = 0; f.vx = 0; f.vz = 0; } }
        else if (f.y0 < 0.1) f.x -= scrollV * dt;
        if (f.t > 9 || f.x < -400) HAT.splice(i, 1);
      }
    }

    // ================= effects: dust, smoke, fire, flying bits, shock rings, gunfire =================
    const puffTex = keep(canvasTex(128, 128, x => {
      const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.5, `rgba(255,255,255,${a * 0.6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
      blob(64, 64, 50, 0.9); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + 0.3; blob(64 + Math.cos(a) * 25, 64 + Math.sin(a) * 25, 24 + (i % 3) * 5, 0.45); }
    }));
    const _k0 = new THREE.Color(), fxWind = V(0, 0, 0);
    function sprites(max, add) {
      const base = keep(new THREE.PlaneGeometry(1, 1)), g = keep(new THREE.InstancedBufferGeometry());
      g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
      const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), aZ = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2), aK = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      for (const a of [aP, aZ, aK]) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aP', aP); g.setAttribute('aZ', aZ); g.setAttribute('aK', aK); g.instanceCount = 0;
      const m = keep(new THREE.ShaderMaterial({
        uniforms: { map: { value: puffTex } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: 'attribute vec3 aP; attribute vec2 aZ; attribute vec4 aK; varying vec2 vU; varying vec4 vK;\nvoid main() { vU = uv; vK = aK; vec4 mv = modelViewMatrix * vec4(aP, 1.0); float c = cos(aZ.y), s = sin(aZ.y); mv.xy += mat2(c, s, -s, c) * position.xy * aZ.x; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying vec4 vK;\nvoid main() { vec4 t = texture2D(map, vU); gl_FragColor = vec4(vK.rgb * t.rgb, t.a * vK.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      }));
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = add ? 6 : 5; mesh.visible = false; scene.add(mesh);
      const L = Array.from({ length: max }, () => ({ on: false })), live = [];
      const put = (p, i) => {
        const u = Math.max(0, p.t / p.life), e = 1 - (1 - u) * (1 - u), sz = p.s0 + (p.s1 - p.s0) * e, al = p.a * Math.min(1, u / 0.08) * (u > p.fade ? (1 - u) / (1 - p.fade) : 1);
        const P3 = aP.array, Z2 = aZ.array, K4 = aK.array;
        P3[i * 3] = p.x; P3[i * 3 + 1] = p.y; P3[i * 3 + 2] = p.z; Z2[i * 2] = sz; Z2[i * 2 + 1] = p.r;
        K4[i * 4] = lerp(p.r0, p.r1, u); K4[i * 4 + 1] = lerp(p.g0, p.g1, u); K4[i * 4 + 2] = lerp(p.b0, p.b1, u); K4[i * 4 + 3] = al;
      };
      return {
        add(o) {
          const p = L.find(p => !p.on) || L[(Math.random() * max) | 0];
          Object.assign(p, { on: true, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, r: Math.random() * 6.28, w: (Math.random() - 0.5) * 1.6, drag: 1.2, g: 0, c0: 0xffffff, c1: 0xffffff, a: 0.8, fade: 0.55, still: false, slide: 0 }, o);
          _k0.set(p.c0); _k1.set(p.c1); p.r0 = _k0.r; p.g0 = _k0.g; p.b0 = _k0.b; p.r1 = _k1.r; p.g1 = _k1.g; p.b1 = _k1.b; return p;
        },
        step(dt) {
          live.length = 0;
          for (const p of L) {
            if (!p.on) continue; p.t += dt; if (p.t >= p.life) { p.on = false; continue; }
            const f = Math.exp(-p.drag * dt), wk = p.still ? 0 : 1; p.vx *= f; p.vy = p.vy * f - p.g * dt; p.vz *= f; p.x += (p.vx + fxWind.x * wk - p.slide) * dt; p.y += (p.vy + fxWind.y * wk) * dt; p.z += (p.vz + fxWind.z * wk) * dt; p.r += p.w * dt;
            if (p.t >= 0) live.push(p);
          }
          if (!add) { const c = camera.position; for (const p of live) p.d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2; live.sort((a, b) => b.d - a.d); }
          live.forEach(put); const k = live.length; g.instanceCount = k; mesh.visible = k > 0;
          if (k) for (const [a, w] of [[aP, 3], [aZ, 2], [aK, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; }
        },
        clear() { for (const p of L) p.on = false; g.instanceCount = 0; mesh.visible = false; },
      };
    }
    const smokeS = sprites(140, false), fireS = sprites(70, true);
    const shockG = keep(new THREE.RingGeometry(0.8, 1, 40).rotateX(-PI / 2)), shocks = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(shockG, keep(new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); m.visible = false; scene.add(m); return { m, t: 9, s: 1 }; });
    function shock(x, y, z, s) { const r = shocks.find(r => r.t > 0.5) || shocks[0]; r.t = 0; r.s = s; r.m.position.set(x, y, z); r.m.visible = true; }
    const NBIT = 110, bits = new THREE.InstancedMesh(keep(A.box(1, 1, 1)), keep(new THREE.MeshLambertMaterial({ color: 0xffffff })), NBIT); bits.frustumCulled = false; bits.count = 0; scene.add(bits);
    const BT = Array.from({ length: NBIT }, () => ({ on: false }));
    let bitFloor = 0, bitSlide = 0;
    function blast(x, y, z, s = 2.2, smokeN = 6, floor = null) {
      const R1 = () => Math.random() - 0.5;
      fireS.add({ x, y, z, life: 0.2, s0: s * 2.4, s1: s * 3.4, c0: 0xffffff, c1: 0xffd890, a: 0.85, drag: 0, fade: 0.2 });
      for (let i = 0; i < 10; i++) { const a = Math.random() * PI * 2, b = Math.random() * 1.2 - 0.3, v = s * (1.1 + Math.random() * 1.7); fireS.add({ x: x + R1() * s * 0.35, y: y + R1() * s * 0.3, z: z + R1() * s * 0.35, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v + s * 0.5, vz: Math.sin(a) * Math.cos(b) * v, life: 0.35 + Math.random() * 0.4, s0: s * (0.45 + Math.random() * 0.3), s1: s * (0.9 + Math.random() * 0.6), c0: 0xffc24a, c1: 0xff3208, a: 1, drag: 3.5, g: -1.5, fade: 0.35 }); }
      for (let i = 0; i < smokeN + 2; i++) smokeS.add({ t: -0.1 - Math.random() * 0.15, x: x + R1() * s * 0.6, y: y + Math.random() * s * 0.3, z: z + R1() * s * 0.6, vx: R1() * s * 1.6, vy: 0.8 + Math.random() * s * 0.8, vz: R1() * s * 1.6, life: 1.4 + Math.random() * 1.1, s0: s * 0.55, s1: s * (1.4 + Math.random() * 0.8), c0: 0x3a3230, c1: 0x9a8a80, a: 0.85, drag: 1.4, g: -0.4 });
      spray(x, y, z, 6 + Math.round(s * 2), [0xffd23a, 0xff8a2b, 0x2a2a2a, 0x7a5232], { sp: s * 3.4, up: s * 2.4, s: 0.08, life: 1.1 });
      if (floor != null) shock(x, floor, z, s);
      CAM.shake = Math.max(CAM.shake, Math.min(1.3, s * 0.35)); flash(0.35); snd(s > 3 ? 'tj-boom2' : 'tj-boom', 'thud', Math.min(1, 0.4 + s * 0.12));
    }
    function puff(x, y, z, s = 1, life = 1.2, vx = 0, vy = 1, vz = 0, dust = true) { smokeS.add({ x, y, z, vx, vy, vz, life, s0: s * 1.1, s1: s * 3.0, c0: dust ? 0xc9a06a : 0x5e5864, c1: dust ? 0xe8d2a8 : 0x9c98a2, a: dust ? 0.65 : 0.75, drag: 0.8, slide: dust ? scrollV * 0.9 : 0 }); }
    const spark = (x, y, z, s = 0.5, col = 0xffe28a, life = 0.12) => fireS.add({ x, y, z, life, s0: s, s1: s * 1.3, c0: col, c1: col, a: 1, drag: 0, fade: 0.3, still: true });
    function spray(x, y, z, k, col, { sp = 5, up = 4, s = 0.12, life = 1.4, g = 9.8, gold = false } = {}) {
      for (let i = 0; i < k; i++) { const b = BT.find(b => !b.on); if (!b) return; Object.assign(b, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: up * (0.4 + Math.random()), vz: (Math.random() - 0.5) * sp, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, t: 0, life: life * (0.6 + Math.random() * 0.6), s: s * (0.6 + Math.random() * 0.8), g, col: Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col, floor: bitFloor }); }
    }
    function stepFx(dt) {
      smokeS.step(dt); fireS.step(dt);
      for (const r of shocks) { if (!r.m.visible) continue; r.t += dt; const k = r.t / 0.45; if (k >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(r.s * (0.3 + k * 1.45)); r.m.material.opacity = 0.75 * (1 - k) * (1 - k * 0.5); }
      let k = 0; for (const b of BT) { if (!b.on) continue; b.t += dt; if (b.t > b.life) { b.on = false; continue; } b.vy -= b.g * dt; b.x += (b.vx - bitSlide) * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < b.floor + 0.03 && b.g > 0) { b.y = b.floor + 0.03; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; } b.r += b.w * dt; _o.position.set(b.x, b.y, b.z); _o.rotation.set(b.r, b.r * 0.7, b.r * 1.3); _o.scale.setScalar(b.s); _o.updateMatrix(); bits.setMatrixAt(k, _o.matrix); bits.setColorAt(k, _c.set(b.col)); k++; }
      bits.count = k; bits.visible = k > 0; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    }
    // lines: gun tracers and lasso ropes, all in one line mesh. A line lives `life` seconds (ropes are re-laid every frame)
    const NLINE = 24, lineG = keep(new THREE.BufferGeometry()), lineP = new Float32Array(NLINE * 6), lineC = new Float32Array(NLINE * 6);
    lineG.setAttribute('position', new THREE.BufferAttribute(lineP, 3).setUsage(THREE.DynamicDrawUsage)); lineG.setAttribute('color', new THREE.BufferAttribute(lineC, 3).setUsage(THREE.DynamicDrawUsage));
    const lines = new THREE.LineSegments(lineG, keep(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }))); lines.frustumCulled = false; lines.renderOrder = 7; scene.add(lines);
    const LN = [];
    function line(a, b, col = 0xfff2a0, life = 0.07) { LN.push({ a: a.clone(), b: b.clone(), col, t: life }); if (LN.length > NLINE) LN.shift(); }
    function stepLines(dt) {
      let k = 0; for (let i = LN.length - 1; i >= 0; i--) { const l = LN[i]; l.t -= dt; if (l.t <= 0) { LN.splice(i, 1); continue; } }
      for (const l of LN) { lineP.set([l.a.x, l.a.y, l.a.z, l.b.x, l.b.y, l.b.z], k * 6); _c.set(l.col); lineC.set([_c.r, _c.g, _c.b, _c.r, _c.g, _c.b], k * 6); k++; }
      lineG.setDrawRange(0, k * 2); lineG.attributes.position.needsUpdate = true; lineG.attributes.color.needsUpdate = true; lines.visible = k > 0;
    }

    // ================= the camera: every scene says where it wants to be; cuts snap, moves glide =================
    const CAM = { p: V(0, 5, 12), t: V(0, 0, 0), wp: V(0, 5, 12), wt: V(0, 0, 0), rate: 3, roll: 0, wroll: 0, fov: 50, wfov: 50, shake: 0 };
    const aim = (p, t, rate) => { CAM.wp.copy(p); CAM.wt.copy(t); if (rate != null) CAM.rate = rate; };
    const snap = () => { CAM.p.copy(CAM.wp); CAM.t.copy(CAM.wt); CAM.roll = CAM.wroll; CAM.fov = CAM.wfov; };
    function stepCam(dt) {
      const k = 1 - Math.exp(-CAM.rate * dt); CAM.p.lerp(CAM.wp, k); CAM.t.lerp(CAM.wt, k); CAM.roll += (CAM.wroll - CAM.roll) * Math.min(1, dt * 3); CAM.fov += (CAM.wfov - CAM.fov) * Math.min(1, dt * 3);
      CAM.shake = Math.max(0, CAM.shake - dt * 1.6); const s = CAM.shake * CAM.shake * 0.5;
      camera.position.set(CAM.p.x + (Math.random() - 0.5) * s, CAM.p.y + (Math.random() - 0.5) * s, CAM.p.z + (Math.random() - 0.5) * s);
      camera.lookAt(CAM.t); if (CAM.roll) camera.rotateZ(CAM.roll);
      if (Math.abs(camera.fov - CAM.fov) > 0.01) { camera.fov = CAM.fov; camera.updateProjectionMatrix(); }
      sky.position.copy(camera.position); camera.updateMatrixWorld(); // (now, not at the drawing: name tags and crosshairs are placed from it this same frame)
    }

    // ================= the gang: everyone's own body, with a gun belt, a neckerchief and a hat in their colour =================
    const gearG = keep(A.gearGeo()), _box = new THREE.Box3();
    const C = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L0.sh && 'lite' }), gear = new THREE.Mesh(gearG, SKIN); ch.body.add(gear); scene.add(ch.root);
      const head = ch.body.children[1] || ch.body; ch.root.updateMatrixWorld(true); _box.setFromObject(head); head.updateWorldMatrix(true, false);
      const top = _box.max.y - head.getWorldPosition(_p).y, wid = _box.max.x - _box.min.x;
      return { i, seat, ch, gear, tool: null, head, hatY: top - 0.07, hatS: clamp(wid / 0.62, 0.8, 1.35), hatOn: true, col: ctx.color(seat), x: 0, y: 0, z: 0, vx: 0, vz: 0, face: 0, stun: 0, st: '', I: ZERO, pT: [-1, -1], lab: '', labT: 0, k: {}, s: { ...NOSTAT, id: seat.uid }, h: HS[i] };
    });
    HS.forEach((h, i) => { if (i < n) h.blanket = new THREE.Color(C[i].col).getHex(); });
    // what the hands hold: pistols and coal shovels, one instanced mesh each, put in every hand after the bodies have moved
    const TOOL = { gun: inst(A.pistolGeo(), 8, false), shovel: inst(A.shovelGeo(), 8, false) }, TOOLR = { gun: new THREE.Matrix4().makeRotationX(PI / 2), shovel: new THREE.Matrix4() };
    function paintTools() {
      const k = { gun: 0, shovel: 0 };
      for (const c of C) { if (!c.tool || !c.ch.root.visible) continue; c.ch.hand.updateWorldMatrix(true, false); _m.multiplyMatrices(c.ch.hand.matrixWorld, TOOLR[c.tool]); TOOL[c.tool].setMatrixAt(k[c.tool]++, _m); }
      for (const t in TOOL) { TOOL[t].count = k[t]; TOOL[t].visible = k[t] > 0; TOOL[t].instanceMatrix.needsUpdate = true; }
    }
    // poses the scenes need that the body has not got: a straddle for the saddle, an arm held out to aim. Set after ch.update
    const legPivs = c => [c.ch.body.children[4], c.ch.body.children[5]];
    function straddle(c) { const [l, r] = legPivs(c); if (l) l.rotation.set(-0.35, 0, -0.85); if (r) r.rotation.set(-0.35, 0, 0.85); }
    function aimArm(c) { const p = c.ch.hand.parent && c.ch.hand.parent.parent; if (p) p.rotation.set(-1.5 - (c.k.kick || 0) * 0.5, 0, 0.06); }
    const rings = new THREE.InstancedMesh(keep(new THREE.RingGeometry(0.4, 0.55, 32).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false })), 14);
    rings.frustumCulled = false; rings.visible = false; rings.renderOrder = 1; scene.add(rings); C.forEach((c, i) => rings.setColorAt(i, _c.set(c.col)));
    let ringsOn = false, EXTRA_RINGS = [];
    function paintRings() {
      rings.visible = ringsOn || EXTRA_RINGS.length > 0; if (!rings.visible) return; let k = 0;
      if (ringsOn) for (const c of C) { if (!c.ch.root.visible || c.st === 'gone') continue; const s = c.stun > 0 ? 0.75 + 0.25 * Math.abs(Math.sin(T * 14)) : 1; _o.position.set(c.ch.root.position.x, c.ch.root.position.y + 0.03, c.ch.root.position.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(s); _o.updateMatrix(); rings.setMatrixAt(k, _o.matrix); rings.setColorAt(k, _c.set(c.col)); k++; }
      for (const r of EXTRA_RINGS) { if (k >= 14) break; _o.position.set(r.x, r.y || 0.03, r.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(r.s || 1.4); _o.updateMatrix(); rings.setMatrixAt(k, _o.matrix); rings.setColorAt(k, _c.set(r.col)); k++; }
      rings.count = k; rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true;
    }
    const awake = c => c.seat.bot || !c.seat.on; // a bot, or a phone that fell asleep: the movie plays that part by itself
    function input(c, dt) {
      let I;
      if (awake(c)) I = { ...ZERO, ...(S && typeof S.bot === 'function' ? S.bot(c, dt) || ZERO : ZERO) };
      else { const k = ctx.ctl(c.seat); I = { x: k.x, y: k.y, d0: k.down(0), p0: k.pressed(0), d1: k.down(1), p1: k.pressed(1) }; }
      for (const b of [0, 1]) { const p = 'p' + b; if (I[p]) { if (T - c.pT[b] < 0.05) I[p] = false; else c.pT[b] = T; } } // one tap, one press, however many steps a slow frame takes
      return I;
    }
    const tag = (c, text, secs = 1.6) => { c.lab = text; c.labT = T + secs; };
    const sooty = (c, on) => { c.charred = on; c.ch.root.traverse(o => { if (o.isMesh && (o.material === SKIN || o.material === SOOT)) o.material = on ? SOOT : SKIN; }); };
    const hatOff = (c, vx = 0, vz = 0, y0 = 0) => { if (!c.hatOn) return; c.hatOn = false; c.head.updateWorldMatrix(true, false); _p.set(0, c.hatY, 0).applyMatrix4(c.head.matrixWorld); hatFly(_p.x, _p.y, _p.z, _c.set(c.col).getHex(), vx, vz, y0, c.hatS); };
    // where a crew member's right hand is (for muzzle flashes)
    const handOf = c => { c.ch.hand.updateWorldMatrix(true, false); return c.ch.hand.getWorldPosition(new THREE.Vector3()); };

    // ================= the HUD: letterbox, scene cards, subtitles, the bounty =================
    hud.innerHTML = `<div class="lb t"></div><div class="lb b"></div><div class="vig"></div>
      <div class="obj"><i></i><b></b><div class="tm"><u></u></div><em class="clk"></em></div>
      <div class="box"><i>WANTED · REWARD</i><b>$0</b><div class="pops"></div></div>
      <div class="card"><em></em><h2></h2><p></p></div>
      <div class="mtr"><i></i><div class="bar"><b></b><u></u><s></s></div><em></em></div>
      <div class="sub"></div><div class="tags"></div><div class="pows"></div><div class="xhs"></div><div class="list"></div><div class="flash"></div><div class="big"></div><div class="posters"></div><div class="fin"></div>`;
    const $ = s => hud.querySelector(s), el = { obj: $('.obj'), objI: $('.obj i'), objB: $('.obj b'), tm: $('.obj .tm u'), clk: $('.obj .clk'), boxB: $('.box b'), pops: $('.box .pops'), card: $('.card'), mtr: $('.mtr'), mtrI: $('.mtr i'), mtrB: $('.mtr .bar b'), mtrU: $('.mtr .bar u'), mtrS: $('.mtr .bar s'), mtrE: $('.mtr em'), sub: $('.sub'), tags: $('.tags'), pows: $('.pows'), xhs: $('.xhs'), list: $('.list'), flash: $('.flash'), big: $('.big'), posters: $('.posters'), fin: $('.fin') };
    for (const c of C) { c.el = document.createElement('div'); c.el.className = 'tg'; c.el.style.setProperty('--pc', c.col); c.el.innerHTML = `<i></i><b>${esc(c.seat.name)}</b><span class="pb"><u></u></span>`; el.tags.appendChild(c.el); c.elI = c.el.querySelector('i'); c.elU = c.el.querySelector('.pb u'); }
    const bar = (c, v) => { if (v == null) c.el.classList.remove('pbon'); else { c.el.classList.add('pbon'); c.elU.style.setProperty('--pv', clamp(v, 0, 1).toFixed(3)); } };
    let subT = 0, bigT = 0;
    function say(who, text, hold = 2.6) { el.sub.innerHTML = (who ? `<b>${esc(who)}:</b> ` : '') + esc(text); el.sub.classList.remove('on'); void el.sub.offsetWidth; el.sub.classList.add('on'); subT = T + hold; }
    function big(text, small = '', hold = 1.4, cls = '') { el.big.className = 'big ' + cls; el.big.style.setProperty('--k', Math.min(1, 14.5 / text.length).toFixed(3)); el.big.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); void el.big.offsetWidth; el.big.classList.add('on'); bigT = T + hold; }
    function flash(a = 0.6, col = '#fff') { el.flash.style.background = col; el.flash.style.transition = 'none'; el.flash.style.opacity = a; void el.flash.offsetWidth; el.flash.style.transition = 'opacity .35s'; el.flash.style.opacity = 0; }
    const POWS = ['POW!', 'BAM!', 'WHAM!', 'BONK!', 'SMACK!', 'THWACK!', 'KAPOW!', 'OOF!'];
    const powAt = [];
    function pow(x, y, z, text = POWS[(Math.random() * POWS.length) | 0], cls = '') {
      const p = toScreen(x, y, z); if (p.z > 1 || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) return;
      const near = innerWidth * 0.07; if (powAt.some(q => T - q.t < 0.3 && Math.abs(q.x - p.x) < near && Math.abs(q.y - p.y) < near)) return;
      powAt.push({ t: T, x: p.x, y: p.y }); if (powAt.length > 8) powAt.shift();
      const d = document.createElement('div'); d.className = 'pow ' + cls; d.textContent = text; d.style.left = p.x.toFixed(0) + 'px'; d.style.top = p.y.toFixed(0) + 'px'; d.style.setProperty('--r', ((Math.random() - 0.5) * 26).toFixed(0) + 'deg');
      el.pows.appendChild(d); while (el.pows.children.length > 8) el.pows.firstChild.remove(); setTimeout(() => d.remove(), 800);
    }
    let bounty = 0;
    function earn(m, why, c, show = m) { // (show: what the little note says when it is a sum already shared out)
      m = Math.round(m); bounty += m; if (c) c.s.pts += m; el.boxB.textContent = money(bounty);
      if (why) { const p = document.createElement('div'); p.className = show < 0 ? 'neg' : ''; p.textContent = `${show < 0 ? '−' : '+'}${money(Math.abs(show))} ${why}`; el.pops.prepend(p); while (el.pops.children.length > 4) el.pops.lastChild.remove(); setTimeout(() => p.remove(), 2200); }
    }
    function meter(label, k, { zone = null, val = '', cls = '', mark = null } = {}) {
      if (label == null) { el.mtr.className = 'mtr'; return; }
      el.mtr.className = 'mtr on ' + cls; el.mtrI.textContent = label; el.mtrB.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; el.mtrE.textContent = val;
      if (zone) { el.mtrU.style.display = 'block'; el.mtrU.style.left = (zone[0] * 100).toFixed(1) + '%'; el.mtrU.style.width = ((zone[1] - zone[0]) * 100).toFixed(1) + '%'; } else el.mtrU.style.display = 'none';
      if (mark != null) { el.mtrS.style.display = 'block'; el.mtrS.style.left = (clamp(mark, 0, 1) * 100).toFixed(1) + '%'; } else el.mtrS.style.display = 'none';
    }
    function card(m) {
      el.card.querySelector('em').textContent = `SCENE ${String(m.no).padStart(2, '0')}`; el.card.querySelector('h2').textContent = m.name; el.card.querySelector('p').textContent = m.tag;
      el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on');
      el.objI.textContent = `${String(m.no).padStart(2, '0')} · ${m.name}`; el.objB.textContent = m.obj; el.obj.classList.toggle('noclk', !!sc[m.id].noClk);
    }
    const _v3 = new THREE.Vector3();
    const toScreen = (x, y, z) => { _v3.set(x, y, z).project(camera); return { x: (_v3.x * 0.5 + 0.5) * innerWidth, y: (0.5 - _v3.y * 0.5) * innerHeight, z: _v3.z }; };
    let tagsOn = true; const TG = [], PL = [];
    function paintTags(dt) {
      TG.length = 0; PL.length = 0;
      for (const c of C) {
        if (!tagsOn || !c.ch.root.visible || c.st === 'gone' || (c.xh && T >= c.labT)) { // (with a crosshair up the name is on that: seven tags over the heads hid the very hats to shoot at)
          c.el.style.opacity = 0; c._oy = null; continue; }
        const r = c.ch.root; r.updateWorldMatrix(true, false); _p.setFromMatrixPosition(r.matrixWorld);
        const p = toScreen(_p.x, _p.y + (c.ch.height + (c.hatOn ? 0.25 : 0)) * r.scale.y + 0.2, _p.z);
        if (p.z > 1) { c.el.style.opacity = 0; c._oy = null; continue; }
        const lab = T < c.labT ? c.lab : ''; if (c._lab !== lab) { c._lab = lab; c.elI.textContent = lab; c.el.classList.toggle('lab', !!lab); c._wh = null; }
        const pb = c.el.classList.contains('pbon'); if (pb !== c._pb) { c._pb = pb; c._wh = null; }
        if (!c._wh) c._wh = [c.el.offsetWidth || 60, c.el.offsetHeight || 22];
        c._px = p.x; c._py = p.y; TG.push(c);
      }
      TG.sort((a, b) => b._py - a._py);
      for (const c of TG) {
        const [w, h] = c._wh; let y = c._py;
        for (let k = 0; k < 8; k++) { const o = PL.find(q => Math.abs(q.x - c._px) < (q.w + w) / 2 + 2 && y > q.y - q.h - 2 && y - h < q.y + 2); if (!o) break; y = o.y - o.h - 3; }
        PL.push({ x: c._px, y, w, h });
        c._oy = c._oy == null ? y - c._py : ease(c._oy, y - c._py, 16, dt);
        c.el.style.opacity = 1; c.el.style.transform = `translate(${c._px.toFixed(1)}px,${(c._py + c._oy).toFixed(1)}px) translate(-50%,-100%)`;
      }
    }
    // the list at the top: who has done what (the bridge's plunger, the split's picks)
    function paintList(title, rows) { if (!title) { el.list.classList.remove('on'); return; } el.list.innerHTML = `<h4>${esc(title)}</h4>` + rows.map(([c, t, cls = '']) => `<p class="${cls}" style="--pc:${c.col}"><b>${esc(c.seat.name)}</b>${esc(t)}</p>`).join(''); el.list.classList.add('on'); }
    // crosshairs: one per player in their colour, for the scenes with guns. hx, hy are screen pixels
    function crosshairs(on, flip = false) { // flip: the camera looks the other way, so the first of the gang stands on the right
      el.xhs.innerHTML = ''; for (const c of C) { c.xh = null; c.tool = on ? 'gun' : null; c.aim = on; }
      if (!on) return; C.forEach((c, i) => { const d = document.createElement('div'); d.className = 'xh'; d.style.setProperty('--pc', c.col); d.innerHTML = `<b>${esc(c.seat.name)}</b>`; el.xhs.appendChild(d); c.xh = d; c.hx = innerWidth * (n > 1 ? 0.22 + 0.56 * (flip ? n - 1 - i : i) / (n - 1) : 0.5); c.hy = innerHeight * (0.5 + (i % 2) * 0.06); c.k.cd = 0; });
    }
    function paintXh() { for (const c of C) if (c.xh) { c.xh.style.transform = `translate(${c.hx.toFixed(0)}px,${c.hy.toFixed(0)}px)`; c.xh.classList.toggle('off', !!c.k.duck || c.stun > 0); } }
    const focal = () => (innerHeight / 2) / Math.tan(camera.fov * PI / 360);
    // move a crosshair by the stick; bots ask for a point and glide to it
    // what can be shot this frame, where it is on the screen and how wide its mark is there: worked out once for everybody
    const MARKS = [];
    function mark(x, y, z, r, o) { const p = toScreen(x, y, z); if (p.z > 1) return; const dist = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z); MARKS.push({ x, y, z, o, sx: p.x, sy: p.y, R: Math.max(20, r * focal() / dist) + innerWidth * 0.014 }); }
    // (over a mark a crosshair moves at half its speed: a thumb on glass can cross the screen quickly or stop on a hat, not both)
    function steerXh(c, dt) { if (!Number.isFinite(c.hx) || !Number.isFinite(c.hy)) { c.hx = innerWidth / 2; c.hy = innerHeight / 2; } if (!Number.isFinite(c.I.x) || !Number.isFinite(c.I.y)) return; const k = !awake(c) && MARKS.some(m => Math.hypot(m.sx - c.hx, m.sy - c.hy) < m.R * 1.15) ? 0.5 : 1; c.hx = clamp(c.hx + c.I.x * innerWidth * 0.78 * k * dt, innerWidth * 0.03, innerWidth * 0.97); c.hy = clamp(c.hy - c.I.y * innerHeight * 0.95 * k * dt, innerHeight * 0.1, innerHeight * 0.9); }
    function botXh(c, tx, ty, dt) { if (!Number.isFinite(tx) || !Number.isFinite(ty)) return { x: 0, y: 0, near: 1e9 }; const dx = tx - c.hx, dy = ty - c.hy, d = Math.hypot(dx, dy) || 1, sp = Math.min(1, d / (innerWidth * 0.08)); return { x: dx / d * sp, y: -dy / d * sp, near: d }; }
    // fire from the crosshair: answers the nearest mark under it (gone from the list: one shot each), and shows the shot
    function shoot(c, floorPt) {
      const hand = handOf(c); let best = null, bd = 1e9; c.k.shots = (c.k.shots || 0) + 1;
      for (const m of MARKS) { const d = Math.hypot(m.sx - c.hx, m.sy - c.hy); if (d < m.R && d < bd) { bd = d; best = m; } }
      if (best) MARKS.splice(MARKS.indexOf(best), 1);
      let end; if (best) end = V(best.x, best.y, best.z); else { const ray = new THREE.Raycaster(); ray.setFromCamera({ x: c.hx / innerWidth * 2 - 1, y: -(c.hy / innerHeight * 2 - 1) }, camera); end = ray.ray.at(floorPt || 40, new THREE.Vector3()); }
      line(hand, end, 0xfff2a0, 0.08); spark(hand.x, hand.y, hand.z, 0.5, 0xffd060, 0.08); bang(0.35); ctx.vibrate(c.seat, 25);
      if (c.xh) { c.xh.classList.remove('fire'); void c.xh.offsetWidth; c.xh.classList.add('fire'); }
      return best;
    }

    // ================= the sets: each built the first time a scene needs it =================
    const sets = {};
    const BUILD = {};
    // the next scene's sets are built as this one starts, hidden, and their shaders made on the side while it plays: built at
    // the cut itself, a set's new shaders held the picture up there
    // one point light is always lit (this one, at nothing, while neither the car's lamp nor the hill's fire is in the scene): a cut
    // that took the only one away or brought one back had every shader in view made again
    const spare = new THREE.PointLight(0x000000, 0, 1); scene.add(spare);
    function prep(i) { const m = SCENES[i + 1], N = m && sc[m.id]; if (!N || !N.sets) return; for (const k of N.sets) if (BUILD[k] && !sets[k]) { const g = sets[k] = BUILD[k](); g.visible = false; scene.add(g); ctx.ready(g, scene, camera); } }
    function setsOn(list) {
      for (const k of Object.keys(sets)) sets[k].visible = list.includes(k);
      for (const k of list) if (BUILD[k] && !sets[k]) { sets[k] = BUILD[k](); scene.add(sets[k]); }
      spare.visible = !['car', 'hill'].some(k => sets[k] && sets[k].visible);
      decorOn = list.includes('desert'); ground.visible = list.includes('desert') || list.includes('ground'); track.visible = list.includes('desert') || list.includes('rails'); mesas.visible = !list.includes('car');
      TR.visible = list.includes('train'); REAR.visible = true; LT.visible = list.includes('law'); sky.visible = !list.includes('car');
      weedsOn = list.includes('desert') || list.includes('weeds'); polesOn = true; COURSE.length = 0;
    }

    // ================= the other sets: the express car's inside, the roof's hazards, the canyon, Dry Gulch, the hill at sunset =================
    const CAR = {}, HAZ = {}, CAN = {}, TOWN = {}, HILL = {};
    BUILD.car = () => {
      const g = new THREE.Group();
      const inside = new THREE.Mesh(keep(A.carInsideGeo()), SKIN); inside.receiveShadow = true; inside.castShadow = true; g.add(inside);
      // a cutaway: the open side wears a dark frame, and beyond the walls there is only the dark
      const fr = A.shapes(); fr.add(A.box(13.8, 0.5, 0.4), 0x1e3a28, [0, 4.45, 2.95]).add(A.box(13.8, 0.08, 0.44), 0xd4a72c, [0, 4.26, 2.95]).add(A.box(13.8, 1.7, 0.4), 0x2c5a3c, [0, -0.86, 2.95]).add(A.box(13.8, 0.08, 0.44), 0xd4a72c, [0, -0.1, 2.95]).add(A.box(13.8, 0.06, 0.44), 0xd4a72c, [0, -1.5, 2.95]).add(A.box(0.5, 5.3, 0.4), 0x2c5a3c, [-6.8, 2.1, 2.95]).add(A.box(0.5, 5.3, 0.4), 0x2c5a3c, [6.8, 2.1, 2.95]);
      fr.add(A.box(0.5, 0.06, 0.5), 0x2a2622, [0, 3.62, 0.3]).add(A.box(0.02, 0.5, 0.02), 0x2a2622, [0, 3.88, 0.3]).add(A.cyl(0.13, 0.15, 0.3, 10), 0xffc870, [0, 3.45, 0.3]); // the lantern
      g.add(new THREE.Mesh(keep(fr.geo()), SKIN));
      const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 50)), keep(new THREE.MeshBasicMaterial({ color: 0x2a1a12 }))); back.position.set(0, 2, -3.3); g.add(back);
      const lamp = new THREE.PointLight(0xffc488, 22, 16, 1.3); lamp.position.set(0, 3.3, 0.6); g.add(lamp); CAR.lamp = lamp;
      // the safe's door, on its hinge
      const hinge = new THREE.Group(); hinge.position.set(SAFE.x - 0.9, 1.25, SAFE.z + 0.62); const door = new THREE.Mesh(keep(A.safeDoorGeo()), SKIN); door.castShadow = true; hinge.add(door); g.add(hinge); CAR.hinge = hinge; CAR.door = door;
      CAR.gold = new THREE.InstancedMesh(keep(A.goldGeo()), ISKIN, 28); CAR.bag = new THREE.InstancedMesh(keep(A.bagGeo()), ISKIN, 5);
      for (const m of [CAR.gold, CAR.bag]) { m.castShadow = true; m.count = 0; m.frustumCulled = false; g.add(m); }
      CAR.dyn = new THREE.InstancedMesh(keep(A.dynamiteGeo()), ISKIN, 20); CAR.dyn.frustumCulled = false; CAR.dyn.count = 0; g.add(CAR.dyn);
      return g;
    };
    BUILD.haz = () => {
      const g = new THREE.Group();
      HAZ.bridge = new THREE.Mesh(keep(A.lowBridgeGeo()), SKIN); HAZ.tower = new THREE.Mesh(keep(A.waterTowerGeo()), SKIN);
      for (const m of [HAZ.bridge, HAZ.tower]) { m.castShadow = true; m.receiveShadow = true; m.visible = false; g.add(m); }
      return g;
    };
    const PLUNGER = { x: 56, z: 9 };
    BUILD.canyon = () => {
      const g = new THREE.Group();
      const cm = new THREE.Mesh(keep(A.canyonGeo()), SKIN); cm.receiveShadow = true; g.add(cm);
      const tg = A.trestleGeo(), tk = new THREE.Mesh(keep(tg.keep), SKIN); tk.castShadow = tk.receiveShadow = true; g.add(tk);
      CAN.mid = tg.mid.map((geo, i) => { const p = new THREE.Group(), m = new THREE.Mesh(keep(geo), SKIN); m.castShadow = true; p.add(m); p.position.set(i ? 4 : -4, 0, 0); g.add(p); return p; });
      const bedTex = keep(sleeperTex.clone()); bedTex.repeat.set(400 / 2.8, 1); bedTex.needsUpdate = true;
      const bedM = keep(new THREE.MeshLambertMaterial({ map: bedTex })), railG = keep(A.railsGeo(400)), bedG = keep(new THREE.PlaneGeometry(400, 3).rotateX(-PI / 2));
      for (const sd of [-1, 1]) { const x = sd * (BR + 8 + 200), r = new THREE.Mesh(railG, SKIN), b = new THREE.Mesh(bedG, bedM); r.position.x = b.position.x = x; b.position.y = 0.04; b.receiveShadow = true; g.add(r, b); }
      const pg = A.plungerGeo(); CAN.plunger = new THREE.Mesh(keep(pg.box), SKIN); CAN.handle = new THREE.Mesh(keep(pg.handle), SKIN); CAN.plunger.castShadow = true; CAN.plunger.position.set(PLUNGER.x, 0, PLUNGER.z); CAN.handle.position.set(0, 0.4, 0); CAN.plunger.add(CAN.handle); g.add(CAN.plunger);
      const w = A.shapes(); w.add(A.box(PLUNGER.x - BR - 1, 0.04, 0.04), 0x222222, [(PLUNGER.x + BR + 1) / 2, 0.03, PLUNGER.z / 2 + 1], [0, Math.atan2(PLUNGER.z - 2, PLUNGER.x - BR - 1), 0]).add(A.box(0.04, 1.4, 0.04), 0x222222, [BR + 0.5, -0.6, 1.8]);
      g.add(new THREE.Mesh(keep(w.geo()), SKIN));
      return g;
    };
    BUILD.station = () => { const m = new THREE.Mesh(keep(A.stationGeo()), SKIN); m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); return g; };
    const COVERS = [{ k: 'wagon', x: 14 }, { k: 'trough', x: 34 }, { k: 'well', x: 56 }];
    const BOTTLES = [[15.2, 1.32, 7.75], [16.1, 1.32, 7.75], [17.0, 1.32, 7.75], [18.6, 1.32, 7.75], [19.5, 1.32, 7.75], [20.4, 1.32, 7.75]];
    const BELL = [93.6, 10.25, 0];
    BUILD.town = () => {
      const g = new THREE.Group(), tm = new THREE.Mesh(keep(A.townGeo()), SKIN); tm.castShadow = tm.receiveShadow = true; g.add(tm);
      const L = [];
      for (const [, x0, x1, sd, stor, , sign] of A.BUILDINGS) { const H = stor === 2 ? 7.2 : 4.4; L.push({ i: SIGNS.indexOf(sign), p: [(x0 + x1) / 2, H + 0.8, sd * 9 - sd * 0.17], ry: sd < 0 ? 0 : PI, w: Math.min(x1 - x0 - 1.2, 7), h: 0.95 }); }
      L.push({ i: SIGNS.indexOf('DRY GULCH'), p: [-3.5, 4.6, -6.2], ry: PI / 2, w: 4.2, h: 0.8 }, { i: SIGNS.indexOf('WANTED'), p: [49, 2.2, -8.78], ry: 0, w: 1.3, h: 0.45 });
      g.add(new THREE.Mesh(keep(A.signPlanes(L)), signMat));
      const post = A.shapes(); post.add(A.box(0.25, 5, 0.25), 0x5a3a22, [-3.5, 2.5, -8.4]).add(A.box(0.25, 5, 0.25), 0x5a3a22, [-3.5, 2.5, -4.0]); g.add(new THREE.Mesh(keep(post.geo()), SKIN));
      TOWN.cover = COVERS.map(cv => { const m = new THREE.Mesh(keep(A.coverGeo(cv.k)), SKIN); m.castShadow = m.receiveShadow = true; m.position.set(cv.x, 0, 0); g.add(m); return m; });
      TOWN.barr = new THREE.Mesh(keep(A.barricadeGeo()), SKIN); TOWN.barr.castShadow = TOWN.barr.receiveShadow = true; TOWN.barr.visible = false; g.add(TOWN.barr);
      TOWN.bottles = new THREE.InstancedMesh(keep(A.bottleGeo()), ISKIN, BOTTLES.length); TOWN.bottles.frustumCulled = false; g.add(TOWN.bottles);
      return g;
    };
    BUILD.hill = () => {
      const g = new THREE.Group(), cm = new THREE.Mesh(keep(A.campGeo()), SKIN); cm.castShadow = cm.receiveShadow = true; g.add(cm);
      HILL.flame = new THREE.Mesh(keep(A.flameGeo()), keep(new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }))); HILL.flame.position.set(0, 0.15, 0); g.add(HILL.flame);
      HILL.light = new THREE.PointLight(0xff9a40, 6, 10, 1.5); HILL.light.position.set(0, 1.2, 0); g.add(HILL.light);
      return g;
    };
    // the train's smoke, and the law's: a puff every few hundredths of a second, blown back by the speed
    let smokeT = 0, chuffT = 0, chuffK = 0;
    function chimney(dt) {
      chuffT -= dt; if (chuffT <= 0 && TR.visible && (scrollV || TRAINS[0].v)) { chuffT = 0.27; chuffK = (chuffK + 1) % 4; ctx.noise({ dur: 0.1, vol: chuffK ? 0.018 : 0.032, f: 420 }); } // four to the bar, the first one louder
      smokeT -= dt; if (smokeT > 0) return; smokeT = 0.07;
      const g = o => { if (!o.visible || !o.parent.visible) return; o.updateMatrixWorld(true); _p.set(30.9, 4.95, 0).applyMatrix4(o.matrixWorld); smokeS.add({ x: _p.x, y: _p.y, z: _p.z, vx: -scrollV * 0.75 + (Math.random() - 0.5), vy: 3 + Math.random(), vz: (Math.random() - 0.5) * 1.2, life: 2.0 + Math.random() * 0.6, s0: 0.8, s1: 4.2, c0: 0x2a2624, c1: 0x9a948e, a: 0.7, drag: 0.7, g: -0.3 }); };
      if (scrollV || TRAINS[0].v) g(carM.loco); if (TRAINS[1].v) g(LT.userData.loco);
    }

    // ================= the scenes =================
    const sc = {}; let si = -1, S = null, st = 0, T = 0, ending = -1, cutT = 0;
    const tt = () => st / LEN; // a scene's own clock at full length: timed set pieces run faster with ?tjlen
    function pad(c) { if (!S || !S.pad) return; const ui = S.pad(c); if (ui) ctx.screen(c.seat, ui); }
    const padAll = () => C.forEach(pad);
    function status(c, msg) { if (c._st !== msg) { c._st = msg; ctx.status(c.seat, { msg }); } }
    function go(i) {
      if (S && S.exit) S.exit();
      if (i >= SCENES.length) { finish(); return; }
      CAM.shake = 0; scrollV = 0; bitSlide = 0; bitFloor = 0; smokeS.clear(); fireS.clear();
      TR.position.set(0, 0, 0); TR.rotation.set(0, 0, 0); REAR.position.set(0, 0, 0); REAR.rotation.set(0, 0, 0); REAR.visible = true; for (const k in carM) carM[k].visible = true;
      LT.position.set(0, 0, 0); LT.rotation.set(0, 0, 0); TRAINS.forEach(t => { t.v = 0; }); fireM.visible = false; track.position.set(0, 0, 0);
      NPC.length = 0; HAT.length = 0; LN.length = 0; SOON.length = 0; EXTRA_RINGS = []; for (const h of HS) Object.assign(h, { on: false, gait: 1, rear: 0, sc: 1, y: 0, yaw: 0, rider: null, graze: 0 });
      skyMode(false); lightAt(0, ROOF, 0); crosshairs(false); paintList(null); el.posters.innerHTML = ''; el.fin.className = 'fin';
      si = i; const m = SCENES[i]; S = sc[m.id]; S.m = m; S.len = m.len * LEN; S.over = 0; st = 0; ending = -1; tagsOn = true; ringsOn = false; fxWind.set(0, 0, 0); CAM.wroll = 0; CAM.wfov = 50; CAM.rate = 3; meter(null);
      for (const c of C) {
        c.stun = 0; c.inv = 0; c.k = {}; c.ch.st.squash = 0; c.ch.st.y = 0; c.ch.st.vy = 0; c.ch.root.scale.setScalar(1); c.ch.root.rotation.set(0, 0, 0); c.ch.root.visible = true; c.ch.body.rotation.z = 0; c.ch.st.spin = 0;
        c.lab = ''; c.labT = 0; c.tool = null; c.aim = false; c.saddle = false; c.hatOn = true; c.st = ''; c.vx = c.vz = c.vy = 0; bar(c, null);
        if (c.charred && i >= (c.sootTo || 0)) sooty(c, false);
      }
      setsOn(S.sets); S.enter(); prep(i); snap(); if (!S.noPush) { const back = _p.copy(CAM.p).sub(CAM.t); CAM.p.addScaledVector(back, 0.2); CAM.p.y += 0.5; }
      card(m); flash(0.5); whoosh(0.18, 1400, 0.35); if (i > 0) snd('tj-sting', 'ding', 0.45); cutT = T + 0.5;
      for (const c of C) { pad(c); status(c, `${String(m.no).padStart(2, '0')} · ${m.name}`); }
      hud.className = 'hud-trainjob cut sc-' + m.id;
    }
    // the scene wraps up: after `delay` seconds the next one cuts in
    const wrap = (delay = 1.2) => { if (ending < 0) ending = st + delay; };
    // a scene that runs out of time does its own ending (timeUp), and if it has none, the next scene just cuts in
    function stepScene(dt) {
      st += dt; S.step(dt);
      if (ending < 0 && st >= S.len && !S.over) { S.over = 1; const r = S.timeUp ? S.timeUp() : wrap(0.3); if (ending < 0 && r !== 'wait') wrap(2.5); }
      if (ending >= 0 && st >= ending) go(si + 1);
    }
    const names = list => (list.length > 3 ? `${list.length} outlaws` : list.map(c => c.seat.name).join(list.length > 2 ? ', ' : ' & ')); // (four names and more ran off the picture)
    // something a moment from now, on the movie's own clock (it stops when the TV's picture does), and only within this scene
    const SOON = [];
    const soon = (secs, fn) => SOON.push({ t: secs, fn });
    function stepLater(dt) { for (let i = SOON.length - 1; i >= 0; i--) if ((SOON[i].t -= dt) <= 0) SOON.splice(i, 1)[0].fn(); }
    const dirTo = (c, x, z, slow = 0.5) => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); return d < slow ? { x: dx / slow, y: -dz / slow, d } : { x: dx / d, y: -dz / d, d }; };

    // ---------- 1. THE RIDE: horses down the line, past the cactus and the rocks, and a jump for the roof ----------
    const JUMPS = [['caboose', 100], ['boxcar', 200], ['passenger', 300], ['express', 400], ['tender', 500]];
    const CAR_NAME = { caboose: 'CABOOSE', boxcar: 'BOXCAR', passenger: 'PASSENGER CAR', express: 'EXPRESS CAR', tender: 'THE COAL' };
    const carAt = x => JUMPS.find(([k]) => x > CARS[k][0] + 0.5 && x < CARS[k][1] - 0.5);
    function roofAt(x) { if (x > CARS.tender[0] - 0.3 && x < CARS.tender[1]) return 3.3; if (x > -27.25 && x < -24.75) return ROOF + 1.22; return ROOF + 0.07; }
    function horseUp(c, x, z) { Object.assign(c.h, { on: true, x, z, y: 0, yaw: 0, v: VT + 1, vz: 0, gait: 1, rear: 0, sc: 1, rider: c }); }
    function onHorse(c) { const h = c.h, sp = seatOf(h); c.ch.root.position.set(sp.x, sp.y - 0.06, sp.z); c.ch.root.rotation.set(0, PI / 2 + h.yaw, 0); c.saddle = true; }
    function leap(c) {
      const h = c.h, [k, pay] = carAt(h.x), sp = seatOf(h).clone();
      const tx = clamp(h.x + (h.v - VT) * 0.5, CARS[k][0] + 0.7, CARS[k][1] - 0.7);
      c.st = 'leap'; c.saddle = false; c.k.lt = 0; c.k.from = sp; c.k.to = V(tx, roofAt(tx), (rnd() - 0.5) * 0.8); c.k.car = k; c.k.pay = pay;
      h.rider = null; h.vz = 3; whoosh(0.2, 1200, 0.4); pow(sp.x, sp.y + 1.2, sp.z, 'YEEHAW!', 'gold'); ctx.vibrate(c.seat, 60); pad(c);
    }
    function aboard(c, pay, why) {
      c.st = 'aboard'; c.x = c.k.to.x; c.y = c.k.to.y; c.z = c.k.to.z; c.ch.st.squash = 1; c.k.landT = st; snd('tj-plank', 'thud', 0.5);
      if (pay) { earn(pay, why, c); c.s.jumped++; tag(c, 'ABOARD!', 1.6); if (!S.first) { S.first = true; earn(100, 'FIRST ABOARD', c); } }
      pad(c);
    }
    sc.ride = {
      sets: ['desert', 'train'], noPush: true,
      enter() {
        scrollV = VT; bitSlide = VT; S.live = false; S.intro = test ? 0.5 : 2.8; S.spawnT = 0.6; S.first = false; S.lasso = -1; S.dustT = 0;
        C.forEach((c, k) => { horseUp(c, -66 - k * 2.6 - rnd() * 4, 3.4 + (k % 4) * 2.6); c.st = 'ride'; c.k.stam = 1; c.k.hop = 0; c.k.can = false; c.k.goal = JUMPS[2 + ((c.i + ((rnd() * 3) | 0)) % 3)][0]; });
        for (let k = 0; k < 14; k++) COURSE.push(obstacle(-40 + k * 9 + rnd() * 5));
        aim(V(50, 7, 30), V(-34, 2, 5), 0.6); CAM.wfov = 40;
        say('', 'Tuesday. Gold day. The Iron Duchess waits for nobody.', 2.8); whistle();
      },
      pad(c) {
        if (c.st === 'ride') return { kind: 'stick', hint: 'Up = whip · steer', buttons: [c.k.can ? { label: 'JUMP!', sub: 'onto the train' } : { label: 'HOP', sub: 'over the rocks' }] };
        return { kind: 'wait', title: c.st === 'leap' ? 'YEEHAW!' : 'ABOARD', body: 'Hold on to your hat.' };
      },
      bot(c) {
        if (c.st !== 'ride' || !S.live || c.stun > 0) return ZERO;
        const h = c.h, [x0, x1] = CARS[c.k.goal];
        let y = h.x < x0 + 1 ? (c.k.stam > 0.12 || h.x > x0 - 16 ? 1 : 0.2) : h.x > x1 - 1.5 ? -1 : 0.25, p0 = false;
        let tz = h.x > x0 - 10 ? 2.4 : 5 + (c.i % 4) * 2.2;
        for (const o of COURSE) { const dx = o.x - h.x; if (o.hit || dx < 0 || dx > 10 || Math.abs(o.z - h.z) > o.r + 1.1) continue; if (o.k === 'rock') { if (dx < h.v * 0.32 + 0.5 && c.k.hop <= 0) p0 = true; } else tz = o.z + (o.z > 7 ? -2.6 : 2.6); }
        if (c.k.can && h.x > x0 + 1 && h.x < x1 - 1) { c.k.jt ??= st + 0.25 + rnd() * 0.5; if (st > c.k.jt) p0 = true; }
        return { ...ZERO, x: clamp((tz - h.z) * 0.8, -1, 1), y, p0 };
      },
      step(dt) {
        if (!S.live && st > S.intro) { S.live = true; big('RIDE!', 'stick up to whip · catch the train', 1.6, 'gold'); snd('tj-sting', 'ding', 0.4); CAM.wfov = 50; CAM.rate = 2.2; }
        const riders = [];
        for (const c of C) {
          const h = c.h;
          if (c.st === 'ride') {
            const I = S.live && c.stun <= 0 ? c.I : ZERO; riders.push(c);
            if (c.stun > 0) c.stun -= dt;
            const whip = I.y > 0.35 && c.k.stam > 0.02; c.k.stam = clamp(c.k.stam + (whip ? -0.21 : 0.13) * dt, 0, 1);
            const tv = c.stun > 0 ? 10 : whip ? 26 : I.y < -0.35 ? 11 : 17.3; h.v = ease(h.v, tv, whip ? 1.5 : 1.2, dt);
            h.vz = ease(h.vz, I.x * 5.5, 6, dt); h.x += (h.v - VT) * dt; h.z = clamp(h.z + h.vz * dt, 2.2, 14);
            h.yaw = -Math.atan2(h.vz, h.v) * 1.6; h.gait = clamp(h.v / 22, 0.6, 1.25); h.rear = Math.max(0, h.rear - dt * 0.8);
            if (c.k.hop > 0) { c.k.hop -= dt; h.y = Math.max(0, Math.sin(PI * (1 - c.k.hop / 0.6))) * 1.3; if (c.k.hop <= 0) { h.y = 0; puff(h.x, 0.2, h.z, 0.8, 0.8); } }
            const car = carAt(h.x), can = !!car && h.z < 3.9 && c.stun <= 0 && S.live;
            if (can !== c.k.can) { c.k.can = can; pad(c); }
            if (I.p0) { if (can) { leap(c); continue; } if (c.k.hop <= 0) { c.k.hop = 0.6; whoosh(0.1, 700, 0.3); } }
            for (const o of COURSE) {
              if (o.hit || Math.abs(o.x - h.x) > 0.7 + o.r || Math.abs(o.z - h.z) > 0.45 + o.r * 0.7) continue;
              if (h.y > 0.45) { if (!o.hop) { o.hop = 1; earn(20, '', c); } continue; }
              o.hit = 1; ctx.vibrate(c.seat, 150); CAM.shake = Math.max(CAM.shake, 0.25);
              if (o.k === 'cactus') { c.stun = 0.9; c.s.prickled++; tag(c, 'PRICKLED', 1.6); pow(h.x, 2.6, h.z, 'OUCH!', 'red'); h.v *= 0.6; o.tilt = 0.6; snd('tj-wood', 'thud', 0.4); }
              else { c.stun = 1.4; c.s.bucked++; tag(c, 'BUCKED', 1.6); pow(h.x, 2.6, h.z, 'WHOA!', 'red'); h.v *= 0.4; h.rear = 0.45; c.ch.st.vy = 4; spray(o.x, 0.6, o.z, 6, [0x8a4a30, 0xd08a5a], { sp: 4, up: 3, s: 0.14 }); snd('tj-punch2', 'thud', 0.5); }
            }
            onHorse(c); c.ch.st.move = c.stun > 0 ? 'panic' : 'drive'; c.ch.st.steer = -I.x * 0.6;
            bar(c, S.live ? c.k.stam : null);
          } else if (c.st === 'leap' || c.st === 'lasso') {
            c.k.lt += dt / (c.st === 'leap' ? 0.62 : 1.05); const u = clamp(c.k.lt, 0, 1);
            _p.lerpVectors(c.k.from, c.k.to, u); _p.y += Math.sin(PI * u) * (c.st === 'leap' ? 1.6 : 3.2);
            c.ch.root.position.copy(_p); c.ch.root.rotation.set(0, PI / 2, c.st === 'lasso' ? Math.sin(T * 9) * 0.6 : 0); c.ch.st.move = c.st === 'leap' ? 'air' : 'tumble'; bar(c, null);
            if (c.st === 'lasso') { _p.copy(c.ch.root.position); _p.y += 1; line(V(c.k.to.x + 1.2, c.k.to.y + 1.6, 0), _p, 0xc9a06a, dt * 1.5); }
            if (c.k.lt >= 1) { aboard(c, c.st === 'leap' ? c.k.pay : 0, `ABOARD · ${CAR_NAME[c.k.car] || ''}`); if (!C.some(o => o.st === 'ride' || o.st === 'leap')) { say('', 'The whole gang is on the train.', 2); wrap(2.4); } }
          } else if (c.st === 'aboard') {
            c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, PI / 2, Math.sin(T * 2.3 + c.i) * 0.05); c.ch.st.move = st - c.k.landT < 1.4 ? 'cheer' : 'stand';
          }
        }
        // the horses keep apart; a horse with nobody on it drifts off and slows to a walk
        for (let a = 0; a < riders.length; a++) for (let b = a + 1; b < riders.length; b++) { const p = riders[a].h, q = riders[b].h, dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) < 2.3 && Math.abs(dz) < 1.15) { const s = Math.sign(dz) || 1, push = (1.15 - Math.abs(dz)) * 0.5; p.z -= s * push; q.z += s * push; } }
        for (const h of HS) if (h.on && !h.rider) { h.v = ease(h.v, 9, 0.7, dt); h.vz = ease(h.vz, 2.2, 1, dt); h.x += (h.v - VT) * dt; h.z = Math.min(40, h.z + h.vz * dt); h.yaw = -0.3; h.gait = clamp(h.v / 22, 0.3, 1); if (h.x < -160) h.on = false; }
        // the course: rocks to hop and cactus to steer round, put down ahead of the pack
        S.spawnT -= dt;
        if (S.live && S.spawnT <= 0 && riders.length) { const front = Math.max(...riders.map(c => c.h.x)); COURSE.push(obstacle(front + 70 + rnd() * 20)); S.spawnT = (0.32 + rnd() * 0.3) * (n < 3 ? 1.5 : 1); }
        for (let k = COURSE.length - 1; k >= 0; k--) if (COURSE[k].x < -180) COURSE.splice(k, 1);
        S.dustT -= dt; if (S.dustT <= 0) { S.dustT = 0.09; for (const h of HS) if (h.on && h.y < 0.1 && h.gait > 0.4) puff(h.x - 0.9, 0.25, h.z, 0.45, 0.9, -1.5, 0.5, 0); }
        // the camera rides behind the pack; with everyone aboard it pulls out to the whole train
        if (!S.live) aim(V(50 - st * 6, 7, 30), V(-34, 2, 5), 0.6);
        else if (riders.length || C.some(c => c.st === 'leap')) { const L = C.filter(c => c.st === 'ride' || c.st === 'leap'), cx = L.reduce((a, c) => a + (c.st === 'ride' ? c.h.x : c.k.to.x), 0) / L.length, cz = L.reduce((a, c) => a + (c.st === 'ride' ? c.h.z : 2), 0) / L.length; aim(V(cx - 15, 6.5, cz + 9), V(cx + 10, 1.8, cz - 2.5), 2.2); lightAt(cx, 0, cz, 22); }
        else { aim(V(-4, 10, 27), V(-4, 3, 0), 1.4); lightAt(-4, 0, 0, 30); }
        if (S.lasso >= 0 && st > S.lasso + 2.8) wrap(0.2);
      },
      timeUp() {
        const late = C.filter(c => c.st === 'ride'); if (!late.length) return;
        late.forEach((c, k) => { const sp = seatOf(c.h).clone(); c.st = 'lasso'; c.k.lt = -k * 0.3; c.k.from = sp; const x = -28.6 + (k % 5) * 1.3; c.k.to = V(x, roofAt(x), 0); c.s.lassoed = 1; c.h.rider = null; tag(c, 'LASSOED', 2.6); pad(c); c.saddle = false; bar(c, null); });
        say('', `${names(late)} ${late.length > 1 ? 'get' : 'gets'} roped aboard like a calf.`, 2.6); snd('tj-wood', 'thud', 0.4); S.lasso = st; return 'wait';
      },
      exit() { COURSE.length = 0; },
    };
    function obstacle(x) { const k = rnd() < 0.55 ? 'rock' : 'cactus', s = k === 'rock' ? 0.55 + rnd() * 0.35 : 0.75 + rnd() * 0.3; return { k, x, z: 2.6 + rnd() * 11, s, r: k === 'rock' ? 0.75 * s : 0.5 * s, y: 0, rr: rnd() * 6, hit: 0 }; }

    // ---------- 2. THE ROOF: railroad bulls up every ladder, and a low bridge every few seconds ----------
    const LADDERS = [-20.65, -10.85, -9.15, 2.15, 3.85, 14.15];
    const AFT = -24.4; // as far back as the roof goes: behind it is the caboose's lookout, too high to duck under a bridge on
    const GD = []; // the guards: { p: their person, x, y, z, sd, st: climb walk wind cool stun fly ground gone, t, hp, big, face, vx, vy, vz }
    function addGuard(x, sd, big) { const p = { k: 'guard', x, y: 1.2, z: sd * 1.5, yaw: 0, sc: big ? 1.25 : 1, hat: null, hats: 0 }; NPC.push(p); const g = { p, x, y: 1.2, z: sd * 1.5, sd, st: 'climb', t: 0, hp: big ? 3 : 2, big, face: sd > 0 ? PI : 0, vx: 0, vy: 0, vz: 0, spin: 0 }; GD.push(g); return g; }
    const onRoof = g => g.st === 'walk' || g.st === 'wind' || g.st === 'cool' || g.st === 'stun';
    function guardOff(g, c, vx = 0) {
      g.st = 'fly'; g.t = 0; g.vy = 5.5; g.vz = (Math.abs(g.z) > 0.2 ? Math.sign(g.z) : c && c.z > g.z ? -1 : 1) * 5.5; g.vx = vx; g.spin = 0;
      if (c) { earn(150, 'GUARD OFF', c); c.s.guards++; } smack(0.7); pow(g.x, g.y + 1.6, g.z, undefined, 'gold');
    }
    function stepGuards(dt, targets) {
      for (const g of GD) {
        g.t += dt; const p = g.p;
        if (g.st === 'climb') { const top = roofAt(g.x); g.y = Math.min(top, 1.2 + g.t * 2.6); g.z = g.sd * 1.45; if (g.y >= top) { g.st = 'walk'; g.t = 0; g.z = g.sd * 1.0; } }
        else if (onRoof(g)) {
          let tg = null, bd = 1e9; for (const c of targets) { const d = Math.hypot(c.x - g.x, c.z - g.z); if (d < bd) { bd = d; tg = c; } }
          if (g.st === 'walk' && tg) { const dx = tg.x - g.x, dz = tg.z - g.z; g.face = Math.atan2(dx, dz); if (bd > 1.15) { g.x += dx / bd * 2.1 * dt; g.z += dz / bd * 2.1 * dt; } else { g.st = 'wind'; g.t = 0; } }
          else if (g.st === 'wind' && g.t > 0.55) { g.st = 'cool'; g.t = 0; if (tg && bd < 1.7) clubbed(tg, g); whoosh(0.12, 600, 0.25); }
          else if (g.st === 'cool' && g.t > 0.75) { g.st = 'walk'; g.t = 0; }
          else if (g.st === 'stun') { g.x += g.vx * dt; g.vx *= 1 - Math.min(1, dt * 5); if (g.t > 0.55) { g.st = 'walk'; g.t = 0; } }
          g.x = clamp(g.x, AFT, 14.3); g.z = clamp(g.z, -1.15, 1.15); g.y = roofAt(g.x);
        } else if (g.st === 'fly') { g.vy -= 14 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.spin += dt * 9; if (g.y < 0 && Math.abs(g.z) > 1.5) { g.y = 0; g.st = 'ground'; g.t = 0; puff(g.x, 0.3, g.z, 1, 1); snd('tj-wood', 'thud', 0.3); } }
        else if (g.st === 'ground') { g.x -= scrollV * dt; if (g.x < -120) { g.st = 'gone'; p.hide = true; } }
        p.x = g.x; p.y = g.y; p.z = g.z; p.yaw = g.face;
        p.tilt = g.st === 'wind' ? -0.28 : g.st === 'cool' && g.t < 0.2 ? 0.4 : g.st === 'stun' ? -0.3 : g.st === 'fly' ? g.spin : g.st === 'ground' ? -PI / 2 : 0;
        p.roll = g.st === 'climb' ? 0 : 0; if (g.st === 'ground') p.y = 0.25;
      }
    }
    function clubbed(c, g) {
      if (c.inv > 0 || c.st !== 'roof') return; c.stun = 1.0; c.inv = 1.5; c.vx = Math.sign(c.x - g.x || 1) * 5; c.vz = 0;
      smack(0.6); pow(c.x, c.y + 1.8, c.z, 'BONK!', 'red'); ctx.vibrate(c.seat, 140); tag(c, 'BONKED', 1.2);
      if (Math.abs(c.z) > 0.8 || rnd() < 0.22) fallOff(c, Math.sign(c.z) || (rnd() < 0.5 ? -1 : 1));
    }
    function fallOff(c, sd) { c.st = 'off'; c.k.ft = 0; c.vy = 4.5; c.vz = sd * 4.5; c.vx = -2; c.s.fell++; tag(c, 'OFF THE TRAIN', 2.4); earn(-50, 'FELL OFF'); CAM.shake = Math.max(CAM.shake, 0.3); pad(c); }
    function roofMove(c, dt) {
      const I = c.I; c.k.duck = I.d1 && c.stun <= 0; if (c.k.duck) c.k.duckT = st; const max = c.k.duck ? 1.4 : 4.6;
      if (c.inv > 0) c.inv -= dt;
      if (c.stun > 0) { c.stun -= dt; c.vx *= 1 - Math.min(1, dt * 4); c.vz *= 1 - Math.min(1, dt * 4); }
      else { c.vx += (I.x * max - c.vx) * Math.min(1, dt * 15); c.vz += (-I.y * max - c.vz) * Math.min(1, dt * 15); if (Math.hypot(I.x, I.y) > 0.2 && !c.k.duck) c.face = Math.atan2(I.x, -I.y); }
      const y0 = c.y; c.x = clamp(c.x + c.vx * dt, AFT, 14.3); c.z = clamp(c.z + c.vz * dt, -1.15, 1.15); c.y = roofAt(c.x); if (Math.abs(c.y - y0) > 0.3) c.ch.st.squash = 0.8;
    }
    function roofPose(c) {
      const ch = c.ch, pt = st - (c.k.punchT ?? -9); ch.root.position.set(c.x, c.y, c.z); ch.root.rotation.set(0, c.face, 0); ch.st.spin = 0;
      if (c.stun > 0) ch.st.move = 'sit'; else if (c.k.duck) ch.st.move = 'duck'; else if (pt < 0.3) { ch.st.move = 'swing'; ch.st.swingT = pt / 0.3; } else { ch.st.move = Math.hypot(c.vx, c.vz) > 0.6 ? 'run' : 'stand'; ch.st.rate = 13; }
    }
    function crewPunch(c) {
      c.k.punchT = st; let best = null, bd = 1.9; for (const g of GD) if (onRoof(g)) { const d = Math.hypot(g.x - c.x, g.z - c.z); if (d < bd) { bd = d; best = g; } }
      if (best) c.face = Math.atan2(best.x - c.x, best.z - c.z); whoosh(0.08, 900, 0.18);
      const fx = Math.sin(c.face), fz = Math.cos(c.face);
      for (const g of GD) {
        if (!onRoof(g)) continue; const dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, dz); if (d > 1.6 || (d > 0.3 && (dx * fx + dz * fz) / d < 0.2)) continue;
        g.hp--; ctx.vibrate(c.seat, 50);
        if (g.hp <= 0) guardOff(g, c, fx * 3); else { g.st = 'stun'; g.t = 0; g.vx = fx * 4; smack(0.5); pow(g.x, g.y + 1.6, g.z); }
      }
    }
    sc.roof = {
      sets: ['desert', 'train', 'haz'],
      enter() {
        scrollV = VT; bitSlide = VT; GD.length = 0; ringsOn = true;
        S.total = Math.min(14, 4 + Math.round(1.5 * n)) * (test ? 0.5 : 1) | 0; S.left = S.total; S.cap = 3 + (n >> 1); S.spawnT = test ? 0.8 : 2.2; S.clear = false;
        S.hz = null; S.hzT = test ? 3 : 6; S.hzK = 0;
        C.forEach((c, k) => { c.st = 'roof'; c.x = AFT + 0.4 + (k % 4) * 2.4 + (k >> 2) * 1.2; c.z = (k % 2 ? 0.5 : -0.5); c.y = roofAt(c.x); c.face = PI / 2; });
        rcam(); say('THE CONDUCTOR', 'Outlaws on the roof! Get up there, boys!', 2.6);
      },
      pad(c) { return c.st === 'roof' ? { kind: 'stick', hint: 'Move', buttons: [{ label: 'PUNCH', sub: 'knock them off' }, { label: 'DUCK', sub: 'hold it: low bridge!' }] } : { kind: 'wait', title: 'OFF THE TRAIN', body: 'Climbing back on…' }; },
      bot(c) {
        if (c.st !== 'roof' || c.stun > 0) return ZERO;
        if (S.hz && S.hz.x - c.x < 11 && S.hz.x - c.x > -1.2) return { ...ZERO, d1: true };
        let best = null, bd = 1e9; for (const g of GD) if (onRoof(g)) { const d = Math.hypot(g.x - c.x, g.z - c.z); if (d < bd) { bd = d; best = g; } }
        if (best) { const m = bd > 1.1 ? dirTo(c, best.x, best.z) : { x: 0, y: 0 }; let p0 = false; if (bd < 1.4 && st >= (c.k.nextP ?? 0)) { p0 = true; c.k.nextP = st + 0.3 + rnd() * 0.35; } return { ...ZERO, x: m.x, y: m.y, p0 }; }
        const m = dirTo(c, 6 + (c.i % 4) * 1.6, c.i % 2 ? 0.5 : -0.5, 1); return { ...ZERO, x: m.x * 0.7, y: m.y * 0.7 };
      },
      step(dt) {
        const on = C.filter(c => c.st === 'roof');
        for (const c of C) {
          if (c.st === 'roof') { roofMove(c, dt); if (c.I.p0 && c.stun <= 0 && !c.k.duck && st - (c.k.punchT ?? -9) > 0.32) crewPunch(c); roofPose(c); }
          else if (c.st === 'off') {
            c.k.ft += dt; if (c.y > 0 || c.vy > 0) { c.vy -= 14 * dt; c.y = Math.max(0, c.y + c.vy * dt); c.z += c.vz * dt; c.x += c.vx * dt; if (c.y === 0) { c.vy = 0; puff(c.x, 0.3, c.z, 0.8, 1); } } else c.x -= scrollV * dt;
            c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, PI / 2, 0); c.ch.st.move = c.y > 0 ? 'tumble' : 'sit';
            if (c.k.ft > 2.3) { c.st = 'climb'; c.k.ft = 0; c.x = -20.65; c.z = (rnd() < 0.5 ? -1 : 1) * 1.5; c.y = 1.2; tag(c, 'BACK ON', 1.2); }
          } else if (c.st === 'climb') {
            c.k.ft += dt; c.y = Math.min(roofAt(c.x), 1.2 + c.k.ft * 2.6); c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.z > 0 ? PI : 0, 0); c.ch.st.move = 'run';
            if (c.y >= roofAt(c.x)) { c.st = 'roof'; c.z = Math.sign(c.z) * 0.9; c.stun = 0; c.inv = 1; pad(c); }
          }
        }
        // the guards come up the ladders ahead of the gang
        S.spawnT -= dt; const up = GD.filter(g => onRoof(g) || g.st === 'climb').length;
        if (S.left > 0 && S.spawnT <= 0 && up < S.cap && on.length) {
          const back = Math.min(...on.map(c => c.x)), L = LADDERS.filter(x => x > back + 2.5), x = L.length ? L[(rnd() * Math.min(3, L.length)) | 0] : 14.15, k = S.total - S.left;
          addGuard(x, rnd() < 0.5 ? -1 : 1, k % 5 === 4); S.left--; S.spawnT = (test ? 0.5 : 1.5) + rnd() * 0.6; if (k === 0) say('A RAILROAD BULL', 'Get offa my train!', 1.8);
        }
        stepGuards(dt, on);
        // a low bridge or a water tower's spout comes down the line: duck, or wear it
        S.hzT -= dt;
        if (!S.hz && S.hzT <= 0 && st < S.len - 3) { const k = S.hzK++ % 2 ? 'tower' : 'bridge'; S.hz = { k, x: 95, warned: false }; HAZ.bridge.visible = k === 'bridge'; HAZ.tower.visible = k === 'tower'; }
        if (S.hz) {
          const h = S.hz, x0 = h.x; h.x -= VT * dt; (h.k === 'bridge' ? HAZ.bridge : HAZ.tower).position.x = h.x;
          const front = on.length ? Math.max(...on.map(c => c.x)) : 0;
          if (!h.warned && h.x - front < 42) { h.warned = true; big(h.k === 'bridge' ? 'LOW BRIDGE!' : 'WATER TOWER!', 'DUCK!', 1.5, 'red'); snd('tj-bell', 'ding', 0.5); for (const c of on) tag(c, 'DUCK!', 1.8); }
          for (const c of C) if (c.st === 'roof' && x0 > c.x && h.x <= c.x) { if (st - (c.k.duckT ?? -9) < 0.25) { earn(25, '', c); pow(c.x, c.y + 1.5, c.z, 'PHEW', 'gold'); } else clothesline(c, h.k); }
          for (const g of GD) if (onRoof(g) && x0 > g.x && h.x <= g.x) { guardOff(g, null, -7); earn(75, 'SWEPT'); g.p.tilt = -1.2; if (S.left > 0) {} }
          if (h.x < -70) { S.hz = null; S.hzT = test ? 3 : 7 + rnd() * 2.5; HAZ.bridge.visible = HAZ.tower.visible = false; }
        }
        if (!S.clear && S.left <= 0 && !GD.some(g => onRoof(g) || g.st === 'climb')) { S.clear = true; earn(300, 'ROOF CLEAR'); big('ROOF CLEAR', '', 1.6, 'gold'); say('', 'The gang drops through the hatch into the express car.', 2.4); wrap(2.6); }
        rcam(dt);
      },
      timeUp() { say('', 'Never mind the rest. The gold is in the express car.', 2); wrap(1.6); },
      exit() { for (const g of GD) g.p.hide = true; GD.length = 0; if (HAZ.bridge) HAZ.bridge.visible = HAZ.tower.visible = false; },
    };
    function rcam() { const on = C.filter(c => c.st === 'roof' || c.st === 'climb'), cx = on.length ? on.reduce((a, c) => a + c.x, 0) / on.length : -10; aim(V(cx + 2.5, ROOF + 4.3, 13.5), V(cx + 2.5, ROOF + 0.7, 0), 2.2); lightAt(cx, ROOF, 0, 20); }
    function clothesline(c, k) {
      c.stun = 1.7; c.inv = 1; c.vx = -6; c.vz = 0; c.s.clothes++; tag(c, k === 'bridge' ? 'CLOTHESLINED' : 'SOAKED', 2); earn(-50, k === 'bridge' ? 'CLOTHESLINED' : 'SOAKED');
      pow(c.x, c.y + 1.8, c.z, k === 'bridge' ? 'WHUMP!' : 'SPLOOSH!', 'red'); smack(0.7); ctx.vibrate(c.seat, 200); hatOff(c, -6, 0, roofAt(c.x));
      if (k === 'tower') spray(c.x, c.y + 2, c.z, 10, [0x8fc8ff, 0xd8f0ff], { sp: 3, up: 2, s: 0.1, life: 0.9 });
    }

    // ---------- 3. THE EXPRESS CAR: pack the safe (not too much), find cover (not enough for everyone), grab the gold ----------
    const GOLD = []; // loose gold on the floor: { k: bar | bag, x, y, z, vx, vy, vz, r, w, rest }
    const SPOTS = [0, 2, 4, 1, 3, 5].map(i => { const cv = COVER[i >> 1], [x, z] = cv.spots[i & 1]; return { x, z, by: null }; });
    const SAFE_AT = { x: SAFE.x, z: SAFE.z + 1.05 };
    function carMove(c, dt, max = 4.2) {
      if (c.inv > 0) c.inv -= dt;
      if (c.stun > 0) { c.stun -= dt; c.vx *= 1 - Math.min(1, dt * 3); c.vz *= 1 - Math.min(1, dt * 3); }
      else if (c.k.dive > 0) { c.k.dive -= dt; if (c.k.dive <= 0) { c.stun = 0.35; c.vx *= 0.2; c.vz *= 0.2; } }
      else { const I = c.I; c.vx += (I.x * max - c.vx) * Math.min(1, dt * 15); c.vz += (-I.y * max - c.vz) * Math.min(1, dt * 15); if (Math.hypot(I.x, I.y) > 0.2) c.face = Math.atan2(I.x, -I.y); }
      c.x = clamp(c.x + c.vx * dt, -6.1, 6.1); c.z = clamp(c.z + c.vz * dt, -2.3, 2.5);
      if (Math.abs(c.x - SAFE.x) < 1.25 && c.z < SAFE.z + 0.85) c.z = SAFE.z + 0.85; // the safe is solid
      for (const cv of COVER) { const hx = cv.k === 'sacks' ? 1.15 : 0.95, hz = 0.55; if (Math.abs(c.x - cv.x) < hx && Math.abs(c.z - cv.z) < hz) { const ox = hx - Math.abs(c.x - cv.x), oz = hz - Math.abs(c.z - cv.z); if (ox < oz) c.x = cv.x + Math.sign(c.x - cv.x || 1) * hx; else c.z = cv.z + Math.sign(c.z - cv.z || 1) * hz; } }
    }
    function carPose(c) {
      const ch = c.ch, pt = st - (c.k.packT ?? -9); ch.root.position.set(c.x, c.y || 0, c.z); ch.root.rotation.set(c.k.dive > 0 ? 1.2 : 0, c.face, 0); ch.st.spin = 0;
      if (c.stun > 0) ch.st.move = 'sit'; else if (c.k.dive > 0) ch.st.move = 'air'; else if (c.k.cover) ch.st.move = 'duck'; else if (pt < 0.25) { ch.st.move = 'swing'; ch.st.swingT = pt / 0.25; }
      else { ch.st.move = Math.hypot(c.vx, c.vz) > 0.5 ? (c.k.held > 2 ? 'carry' : 'run') : 'stand'; ch.st.rate = 13; }
    }
    function addGold(k, x, y, z) { const a = rnd() * PI * 2, sp = 1.5 + rnd() * 3; GOLD.push({ k, x, y, z, vx: Math.cos(a) * sp * 0.9, vy: 3 + rnd() * 3.5, vz: 1.5 + Math.abs(Math.sin(a)) * sp, r: rnd() * 6, w: (rnd() - 0.5) * 12, rest: false }); }
    function stepGold(dt) {
      let g = 0, b = 0;
      for (const o of GOLD) {
        if (!o.rest) { o.vy -= 14 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.w * dt; if (Math.abs(o.x) > 6.2) { o.x = Math.sign(o.x) * 6.2; o.vx *= -0.5; } if (o.z > 2.5 || o.z < -2.4) { o.z = clamp(o.z, -2.4, 2.5); o.vz *= -0.5; } if (o.y < 0.07) { o.y = 0.07; o.vy *= -0.35; o.vx *= 0.6; o.vz *= 0.6; o.w *= 0.5; if (Math.abs(o.vy) < 0.8) { o.rest = true; o.vy = 0; } } }
        _o.position.set(o.x, o.y, o.z); _o.rotation.set(0, o.r, o.rest ? 0 : o.r * 0.7); _o.scale.setScalar(o.k === 'bag' ? 1 : 1.2); _o.updateMatrix();
        if (o.k === 'bag') CAR.bag.setMatrixAt(b++, _o.matrix); else if (g < 28) CAR.gold.setMatrixAt(g++, _o.matrix);
      }
      CAR.gold.count = g; CAR.bag.count = b; CAR.gold.visible = g > 0; CAR.bag.visible = b > 0; CAR.gold.instanceMatrix.needsUpdate = CAR.bag.instanceMatrix.needsUpdate = true;
    }
    function grab(c, o) { GOLD.splice(GOLD.indexOf(o), 1); const v = o.k === 'bag' ? 300 : 100; earn(v, o.k === 'bag' ? 'A BAG OF GOLD' : '', c); c.s.gold += o.k === 'bag' ? 3 : 1; c.k.held = (c.k.held || 0) + 1; snd('tj-gold', 'ding', 0.4, 1 + rnd() * 0.3); spark(o.x, 0.4, o.z, 0.5, 0xffe070, 0.15); }
    function paintDyn() { const k = Math.min(20, Math.round(clamp(S.pack, 0, 1.6) * 12)); for (let i = 0; i < k; i++) { _o.position.set(SAFE.x - 0.75 + (i % 5) * 0.36, 0.35 + ((i / 5) | 0) * 0.42, SAFE.z + 0.72); _o.rotation.set(0, 0, PI / 2 + (i % 3 - 1) * 0.1); _o.scale.setScalar(1.6); _o.updateMatrix(); CAR.dyn.setMatrixAt(i, _o.matrix); } CAR.dyn.count = k; CAR.dyn.visible = k > 0; CAR.dyn.instanceMatrix.needsUpdate = true; }
    sc.safe = {
      sets: ['car'],
      enter() {
        ringsOn = true; GOLD.length = 0; S.ph = 'pack'; S.pack = 0; S.packT = 0; S.fuseAt = 9; S.boomAt = 14; S.slots = Math.max(1, n - 1); S.tiny = null; S.door = null;
        CAR.hinge.rotation.set(0, 0, 0); CAR.door.position.set(0, 0, 0); CAR.door.rotation.set(0, 0, 0); CAR.dyn.count = 0; SPOTS.forEach(s => { s.by = null; });
        C.forEach((c, k) => { c.st = 'drop'; c.x = -4.6 + (k % 4) * 1.4 + (k >> 2) * 0.7; c.z = 1.2 + (k % 2) * 0.7; c.y = 4.2 + k * 0.45; c.vy = 0; c.face = PI; c.k.held = 0; });
        lightAt(0, 0, 0, 9, 40); key.intensity = 1.7; hemi.intensity = 1.5; aim(V(0, 3.1, 9.9), V(0, 1.3, -0.4)); scene.fog = new THREE.Fog(0x000000, 1e4, 2e4); // (fog too far to see, not none: a cut out of fog and back had every shader in view made again)
        say('', 'The express car. One safe. Two crates of dynamite.', 2.4);
      },
      pad(c) {
        if (S.ph === 'pack') return { kind: 'stick', hint: 'Move', buttons: [{ label: 'PACK IT', sub: 'at the safe: not too much!' }] };
        if (S.ph === 'fuse') return { kind: 'stick', hint: 'RUN! Behind something!', buttons: [{ label: 'TAKE COVER', sub: 'stand in a gold ring' }] };
        return { kind: 'stick', hint: 'Move', buttons: [{ label: 'DIVE', sub: 'grab gold · tackle' }] };
      },
      bot(c) {
        if (c.st !== 'car' || c.stun > 0 || c.k.dive > 0) return ZERO;
        if (S.ph === 'pack') { const tx = clamp(SAFE_AT.x + (c.i - (n - 1) / 2) * 0.5, -1.2, 1.2), m = dirTo(c, tx, SAFE_AT.z, 0.4); let p0 = false; if (m.d < 0.6 && S.pack < 1.0 && st > (c.k.nextP ?? 0)) { p0 = true; c.k.nextP = st + 0.22 + rnd() * 0.25; } return { ...ZERO, x: m.d < 0.25 ? 0 : m.x, y: m.d < 0.25 ? 0 : m.y, p0 }; }
        if (S.ph === 'fuse') { if (c.k.cover) return ZERO; let best = null, bd = 1e9; for (const s of SPOTS.slice(0, S.slots)) { if (s.by) continue; const d = Math.hypot(s.x - c.x, s.z - c.z); if (d < bd) { bd = d; best = s; } } if (!best) { const m = dirTo(c, c.x < 0 ? -5.8 : 5.8, 2.4); return { ...ZERO, x: m.x, y: m.y }; } const m = dirTo(c, best.x, best.z, 0.3); return { ...ZERO, x: m.x, y: m.y }; }
        if (S.tiny && S.tiny.live && c.i % 3 === 1) { const t = S.tiny, m = dirTo(c, t.x, t.z); return { ...ZERO, x: m.x, y: m.y, p0: m.d < 1.6 && rnd() < 0.08 }; }
        let best = null, bd = 1e9; for (const o of GOLD) { if (!o.rest && o.y > 0.4) continue; const d = Math.hypot(o.x - c.x, o.z - c.z) + (o.k === 'bag' ? -1.5 : 0); if (d < bd) { bd = d; best = o; } }
        if (!best) return ZERO; const m = dirTo(c, best.x, best.z, 0.2); return { ...ZERO, x: m.x, y: m.y, p0: m.d > 1 && m.d < 2 && rnd() < 0.03 };
      },
      step(dt) {
        const t = tt(); sets.car.rotation.z = Math.sin(T * 1.7) * 0.006; CAR.lamp.intensity = 8 + Math.sin(T * 13) * 0.6 + Math.sin(T * 7.3) * 0.5;
        for (const c of C) {
          if (c.st === 'drop') { c.vy -= 16 * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.st = 'car'; c.ch.st.squash = 1; snd('tj-plank', 'thud', 0.3); } c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, c.face, 0); c.ch.st.move = 'air'; continue; }
          if (c.st !== 'car') continue;
          if (c.k.cover && Math.hypot(c.k.cover.x - c.x, c.k.cover.z - c.z) > 0.6) { c.k.cover.by = null; c.k.cover = null; }
          carMove(c, dt, c.k.held > 2 ? 3.4 : 4.2);
          if (S.ph === 'pack' && c.I.p0 && c.stun <= 0) {
            const d = Math.hypot(c.x - SAFE_AT.x, c.z - SAFE_AT.z);
            if (d < 1.7) { c.k.packT = S.packT = st; c.face = PI; S.pack += 1 / (4.5 * Math.max(1, n)); c.s.packs++; if (S.pack <= 1.05) earn(15, '', c); snd('tj-wood', 'thud', 0.25, 1.3); pow(c.x, 2.2, c.z, S.pack > 1.25 ? 'TOO MUCH!' : 'STUFF!', S.pack > 1.25 ? 'red' : 'gold'); }
            else tag(c, 'GET TO THE SAFE', 0.8);
          }
          if (S.ph === 'fuse' && !c.k.cover) for (const s of SPOTS.slice(0, S.slots)) if (!s.by && Math.hypot(s.x - c.x, s.z - c.z) < 0.5) { s.by = c; c.k.cover = s; c.x = s.x; c.z = s.z; c.vx = c.vz = 0; c.face = Math.atan2(s.x - SAFE.x, s.z - SAFE.z) + PI; tag(c, 'SAFE', 1); break; }
          if (S.ph === 'grab') {
            if (c.I.p0 && c.stun <= 0 && !(c.k.dive > 0)) { c.k.dive = 0.38; const fx = Math.sin(c.face), fz = Math.cos(c.face); c.vx = fx * 9; c.vz = fz * 9; whoosh(0.12, 800, 0.3); }
            for (let k = GOLD.length - 1; k >= 0; k--) { const o = GOLD[k]; if ((o.rest || o.y < 0.5) && Math.hypot(o.x - c.x, o.z - c.z) < (c.k.dive > 0 ? 0.95 : 0.55)) grab(c, o); }
            if (c.k.dive > 0) {
              for (const v of C) if (v !== c && v.st === 'car' && v.stun <= 0 && !(v.k.dive > 0) && Math.hypot(v.x - c.x, v.z - c.z) < 0.8) { v.stun = 1.1; v.vx = c.vx * 0.5; v.vz = c.vz * 0.5; tag(c, 'TACKLE!', 1.2); pow(v.x, 1.6, v.z, 'OOF!'); smack(0.5); ctx.vibrate(v.seat, 120); if (v.k.held > 0) { v.k.held--; earn(-100, '', v); v.s.gold = Math.max(0, v.s.gold - 1); addGold('bar', v.x, 1.1, v.z); } c.k.dive = 0.05; }
              const tn = S.tiny; if (tn && tn.live && Math.hypot(tn.x - c.x, tn.z - c.z) < 0.85) { tn.live = false; tn.vy = 5; tn.vx = c.vx * 0.6; tn.vz = c.vz * 0.6; earn(300, 'LITTLE GUY', c); c.s.guards++; tag(c, 'GOT HIM', 1.4); pow(tn.x, 1.2, tn.z, 'GOTCHA!', 'gold'); smack(0.5); }
            }
          }
          carPose(c);
        }
        if (S.ph === 'pack') {
          paintDyn(); const p = S.pack, v = p < 0.75 ? 'MORE' : p <= 1.25 ? 'JUST RIGHT' : 'TOO MUCH!';
          meter('DYNAMITE', p / 1.5, { zone: [0.5, 1.25 / 1.5], val: v, cls: p > 1.25 ? 'hot' : '' });
          for (const c of C) bar(c, null);
          if (t > 3 && p >= 0.75 && st - S.packT > 1.4) S.fuseAt = t; // packed, and nobody wants to add to it: no sense in waiting for the clock
          if (t >= S.fuseAt) {
            S.boomAt = t + 5; S.len = Math.min(S.len, (S.boomAt + 16) * LEN);
            S.ph = 'fuse'; padAll(); big('FUSE IS LIT!', 'TAKE COVER!', 1.6, 'red'); snd('tj-bell', 'ding', 0.5);
            EXTRA_RINGS = SPOTS.slice(0, S.slots).map(s => ({ x: s.x, z: s.z, col: 0xffd23a, s: 1.2 }));
            say('', S.slots < n ? `There's cover for ${S.slots}. There are ${n} of you.` : 'Behind the crates. Now.', 2.4);
          }
        } else if (S.ph === 'fuse') {
          const k = clamp((t - S.fuseAt) / (S.boomAt - S.fuseAt), 0, 1); meter('FUSE', 1 - k, { cls: 'hot', val: `${Math.max(0, Math.ceil((S.boomAt - t) * LEN))}` });
          const fx = lerp(SAFE.x - 0.4, -2.2, 1 - k), fz = lerp(SAFE.z + 0.75, 1.6, 1 - k); if (Math.random() < 0.7) spark(fx, 0.08, fz, 0.3, 0xffc040, 0.1);
          EXTRA_RINGS = SPOTS.slice(0, S.slots).filter(s => !s.by).map(s => ({ x: s.x, z: s.z, col: 0xffd23a, s: 1.2 + Math.sin(T * 10) * 0.1 }));
          if (t >= S.boomAt) boomSafe();
        } else if (S.ph === 'grab') {
          meter(null);
          if (S.door) { const d = S.door; d.vy -= 14 * dt; CAR.door.position.x += d.vx * dt; CAR.door.position.y += d.vy * dt; CAR.door.position.z += d.vz * dt; CAR.door.rotation.x += d.w * dt; if (CAR.door.position.y < -1.1) { CAR.door.position.y = -1.13; d.vx = d.vz = d.vy = d.w = 0; CAR.door.rotation.x = -PI / 2; } }
          const tn = S.tiny;
          if (tn) {
            const p = tn.p;
            if (tn.live) { tn.t -= dt; if (tn.t <= 0) { tn.tx = (rnd() - 0.5) * 10; tn.tz = -1 + rnd() * 3.2; tn.t = 0.8 + rnd(); } const dx = tn.tx - tn.x, dz = tn.tz - tn.z, d = Math.hypot(dx, dz); if (d > 0.2) { tn.x += dx / d * 3.6 * dt; tn.z += dz / d * 3.6 * dt; p.yaw = Math.atan2(dx, dz); } p.x = tn.x; p.z = tn.z; p.y = Math.abs(Math.sin(T * 14)) * 0.12; p.tilt = 0; }
            else { tn.vy -= 14 * dt; tn.x += tn.vx * dt; tn.z += tn.vz * dt; p.y = Math.max(0, p.y + tn.vy * dt); p.x = tn.x; p.z = tn.z; p.tilt = -PI / 2; }
          }
          if (!S.cleared && !GOLD.length && !(tn && tn.live) && st > S.boomSt + 2) { S.cleared = true; big('EVERY LAST BAR', '', 1.4, 'gold'); earn(200, 'CLEANED OUT'); wrap(2.0); }
        }
        stepGold(dt);
      },
      timeUp() { say('', 'Leave the rest! The posse is coming!', 1.8); wrap(1.6); },
      exit() { key.intensity = 2.6; hemi.intensity = 1.35; EXTRA_RINGS = []; if (S.tiny) S.tiny.p.hide = true; },
    };
    function boomSafe() {
      const p = S.pack; S.ph = 'grab'; S.boomSt = st; padAll(); EXTRA_RINGS = [];
      blast(SAFE.x, 1.3, SAFE.z + 0.9, 1.5 + p * 1.5, 8, 0); CAR.dyn.count = 0; CAR.dyn.visible = false; bitFloor = 0;
      for (const c of C) {
        if (c.st !== 'car') continue; const dx = c.x - SAFE.x, dz = c.z - SAFE.z, d = Math.hypot(dx, dz) || 1;
        if (!c.k.cover) { sooty(c, true); c.sootTo = si + 3; c.s.charred++; c.stun = 2.0; c.vx = dx / d * 7; c.vz = dz / d * 7; tag(c, 'EXTRA CRISPY', 2.4); ctx.vibrate(c.seat, 300); hatOff(c, dx / d * 4, dz / d * 4, 0); }
        else if (p > 1.25) { c.stun = 1.2; c.vx = dx / d * 4; c.vz = dz / d * 4; }
        if (c.k.cover) { c.k.cover.by = null; c.k.cover = null; }
      }
      const gold = Math.min(26, Math.round((5 + 2 * n) * clamp(p, 0.3, 1.2))), bags = p >= 0.9 ? 1 + (n > 4 ? 1 : 0) : 0;
      if (p < 0.55) { CAR.hinge.rotation.y = -0.5; big('…pfft', 'not enough dynamite', 1.6); say('', 'The door opens. A little.', 2); }
      else { S.door = { vx: 1.2, vy: 7, vz: 1.5, w: -6 }; if (p > 1.25) { big('TOO MUCH!', '', 1.4, 'red'); earn(-100, 'THE ROOF'); spray(0, 4, 0, 16, [0x5a3a22, 0x2a2622, 0x8a6a44], { sp: 8, up: 7, s: 0.2 }); } else big('KA-BOOM', 'GRAB THE GOLD!', 1.4, 'gold'); }
      for (let i = 0; i < gold; i++) addGold('bar', SAFE.x + (rnd() - 0.5) * 1.2, 1.0 + rnd() * 1.2, SAFE.z + 0.9);
      for (let i = 0; i < bags; i++) addGold('bag', SAFE.x + (rnd() - 0.5) * 0.8, 0.8, SAFE.z + 0.9);
      if (p >= 0.55) { const pp = { k: 'guard', x: SAFE.x, y: 0, z: SAFE.z + 0.3, yaw: 0, sc: 0.5, hat: null, hats: 0 }; NPC.push(pp); S.tiny = { p: pp, x: SAFE.x, z: SAFE.z + 0.9, live: true, t: 0.6, tx: 0, tz: 1.5, vx: 0, vy: 0, vz: 0 }; soon(0.9, () => { if (S.tiny && S.tiny.live) say('A VERY SMALL GUARD', 'You will never take me alive!', 2); }); }
      else S.tiny = null;
    }

    // ---------- 4. THE POSSE: riders come up alongside. Shoot their hats off (and their dynamite out of the sky) ----------
    const PS = [], DYN = []; // riders { h, p, hats, marshal, thrower, tx, tz, st: come ride aim flee, t }; dynamite { x, y, z, vx, vy, vz, t, life, tg }
    const PHAT = 0x6a4a2a, MHAT = 0x1c1c22;
    function addRider(k) {
      const h = horseFree(); if (!h) return null; const marshal = k === S.marshalAt, thrower = !marshal && k % 3 === 2;
      Object.assign(h, { on: true, x: -34 - rnd() * 14, z: 8 + rnd() * 9, y: 0, yaw: 0, v: VT + 12, vz: 0, gait: 1.1, rear: 0, sc: 1, rider: 'npc', blanket: marshal ? 0x2a2a3a : 0x8a6a4a });
      const p = { k: 'rider', x: h.x, y: 2, z: h.z, yaw: PI / 2, sc: 1, hat: marshal ? MHAT : PHAT, hats: marshal ? 3 : 1 }; NPC.push(p);
      const r = { h, p, marshal, thrower, tx: -9 + rnd() * 25, tz: 8 + rnd() * 10, st: 'come', t: 0, ph: rnd() * 6 }; PS.push(r);
      if (marshal) { say('THE MARSHAL', 'Nobody robs a train in my county!', 2.4); big('THE MARSHAL', 'three hats. shoot them all.', 1.6, 'gold'); }
      return r;
    }
    const hatTop = r => _p.set(r.p.x, r.p.y + 1.15 + (r.p.hats - 1) * 0.2 + 0.1, r.p.z);
    function hatShot(r, c) {
      const p = r.p, at = hatTop(r).clone(); p.hats--; hatFly(at.x, at.y, at.z, p.hat, -VT * 0.3, 3, 0, 1.05); pow(at.x, at.y + 0.5, at.z, p.hats ? 'PING!' : 'HAT!', 'gold');
      c.s.hats++; earn(r.marshal ? (p.hats ? 200 : 600) : 150, r.marshal && !p.hats ? 'THE MARSHAL' : 'HAT', c); snd('tj-metal', 'thud', 0.3, 1.4);
      if (!p.hats) { r.st = 'flee'; r.t = 0; tag(c, r.marshal ? 'MARSHAL SHAMED' : 'NICE SHOT', 1.4); }
    }
    function throwDyn(r, c) {
      const from = V(r.p.x, r.p.y + 1.2, r.p.z), to = V(c.x + (rnd() - 0.5), roofAt(c.x) + 0.1, c.z), life = 1.6;
      DYN.push({ x: from.x, y: from.y, z: from.z, vx: (to.x - from.x) / life, vz: (to.z - from.z) / life, vy: (to.y - from.y) / life + 7 * life, t: 0, life, to, r: 0 });
      say('A POSSE MAN', 'Eat dynamite, varmints!', 1.4);
    }
    const dynM = inst(A.dynamiteGeo(), 6, false);
    function paintDynAir() { let k = 0; for (const d of DYN) { _o.position.set(d.x, d.y, d.z); _o.rotation.set(d.r, d.r * 0.6, 0); _o.scale.setScalar(2.2); _o.updateMatrix(); dynM.setMatrixAt(k++, _o.matrix); if (Math.random() < 0.6) spark(d.x, d.y + 0.35, d.z, 0.25, 0xffc040, 0.08); } dynM.count = k; dynM.visible = k > 0; dynM.instanceMatrix.needsUpdate = true; }
    function dynBoom(d, c) {
      DYN.splice(DYN.indexOf(d), 1);
      if (c) { blast(d.x, d.y, d.z, 1.6, 4); earn(300, 'DYNAMITE', c); c.s.dyn++; tag(c, 'SHOT IT!', 1.4); return; }
      blast(d.to.x, d.to.y, d.to.z, 2.2, 6); for (const v of C) if (Math.hypot(v.x - d.to.x, v.z - d.to.z) < 2.6 && v.stun <= 0) { v.stun = 1.3; v.ch.st.vy = 5; tag(v, 'BLOWN UP', 1.6); ctx.vibrate(v.seat, 250); earn(-100, 'DYNAMITE'); hatOff(v, (v.x - d.to.x) * 2, -3, ROOF); }
    }
    sc.posse = {
      sets: ['desert', 'train'],
      enter() {
        scrollV = VT; bitSlide = VT; PS.length = 0; DYN.length = 0; crosshairs(true, true); tagsOn = true; polesOn = false;
        S.total = Math.max(4, Math.min(21, 7 + 2 * n) * (test ? 0.5 : 1) | 0); S.left = S.total; S.cap = 4 + Math.ceil(n / 2); S.spawnT = test ? 0.5 : 0.7; S.marshalAt = Math.floor(S.total * 0.6); S.clear = false;
        C.forEach((c, k) => { c.st = 'gun'; c.x = (n > 1 ? -5.5 + 15 * k / (n - 1) : 4); c.z = -0.35; c.y = roofAt(c.x); c.face = 0; c.k.cd = 0; });
        aim(V(3.4, ROOF + 5.4, -9.8), V(3.4, 2.4, 13)); CAM.wfov = 56; lightAt(3, 0, 6, 26);
        say('', 'The posse. Fresh horses, fresh hats, and a grudge.', 2.4);
      },
      pad() { return { kind: 'stick', hint: 'Aim', buttons: [{ label: 'FIRE', sub: 'shoot their hats off' }] }; },
      bot(c) {
        if (c.stun > 0) return ZERO;
        const pts = [...DYN.map(d => ({ x: d.x, y: d.y, z: d.z, w: 3 })), ...PS.filter(r => r.st === 'aim' || r.st === 'ride').map(r => ({ ...hatTop(r), w: r.st === 'aim' ? 2 : 1 }))];
        if (!pts.length) return ZERO; const mine = pts[(c.i + (c.k.pick | 0)) % pts.length]; let best = mine, bw = -1; for (const q of pts) if (q.w > bw && (c.i + q.x) % 2 < 1.4) { bw = q.w; best = q; } if (DYN.length) best = pts[0];
        const s = toScreen(best.x, best.y, best.z), m = botXh(c, s.x + Math.sin(T * 3 + c.i) * 6, s.y, 0);
        let p0 = false; if (m.near < 18 && st > (c.k.nextF ?? 0)) { p0 = true; c.k.nextF = st + 0.35 + rnd() * 0.4; c.k.pick = (c.k.pick | 0) + 1; }
        return { ...ZERO, x: m.x, y: m.y, p0 };
      },
      step(dt) {
        EXTRA_RINGS = []; // rebuilt every frame: aiming riders add theirs
        MARKS.length = 0; for (const d of DYN) mark(d.x, d.y, d.z, 0.6, d); for (const r of PS) if (r.p.hats > 0) { const h = hatTop(r); mark(h.x, h.y, h.z, 0.55, r); } // (also riders still coming up: a hat that is in the picture can be shot)
        for (const c of C) {
          if (c.stun > 0) c.stun -= dt; c.k.kick = Math.max(0, (c.k.kick || 0) - dt * 6); c.k.cd -= dt; steerXh(c, dt);
          c.ch.root.position.set(c.x, c.y, c.z); c.ch.root.rotation.set(0, Math.atan2((c.hx / innerWidth - 0.5) * -1.2, 1), 0); c.ch.st.move = c.stun > 0 ? 'sit' : 'stand'; c.aim = c.stun <= 0;
          if (c.I.p0 && c.stun <= 0 && c.k.cd <= 0) {
            c.k.cd = 0.22; c.k.kick = 1;
            const hit = shoot(c, 30); if (hit) { if (DYN.includes(hit.o)) dynBoom(hit.o, c); else hatShot(hit.o, c); }
          }
        }
        // riders: come up from behind, ride alongside, aim (a glint), shoot a hat off, or throw dynamite; hatless, they give up
        S.spawnT -= dt; const act = PS.filter(r => r.st !== 'flee').length;
        if (S.left > 0 && S.spawnT <= 0 && act < S.cap) { if (addRider(S.total - S.left)) S.left--; S.spawnT = (test ? 0.6 : 1.5) + rnd() * 0.9; }
        const standing = C.filter(c => c.stun <= 0);
        for (let i = PS.length - 1; i >= 0; i--) {
          const r = PS[i], h = r.h, p = r.p; r.t += dt; r.ph += dt;
          if (r.st === 'come') { h.v = ease(h.v, VT + 12, 2, dt); if (h.x > r.tx - 3) { r.st = 'ride'; r.t = -0.5 - rnd(); } }
          else if (r.st === 'ride' || r.st === 'aim') { h.v = ease(h.v, VT + (r.tx - h.x) * 0.5 + Math.sin(r.ph * 0.7) * 1.5, 2, dt); r.tz += Math.sin(r.ph * 0.9) * dt * 0.8; }
          else if (r.st === 'flee') { h.v = ease(h.v, VT - 9, 1.2, dt); r.tz += dt * 3; }
          h.vz = ease(h.vz, clamp(r.tz - h.z, -3, 3), 2, dt); h.x += (h.v - VT) * dt; h.z += h.vz * dt; h.yaw = -Math.atan2(h.vz, h.v) * 1.4; h.gait = clamp(h.v / 22, 0.5, 1.3);
          const sp = seatOf(h); p.x = sp.x; p.y = sp.y - 0.02; p.z = sp.z; p.yaw = PI / 2 + h.yaw; p.tilt = r.st === 'flee' ? 0.25 : 0;
          if (r.st === 'ride' && r.t > 1.4 && standing.length && !S.clear) { r.st = 'aim'; r.t = 0; r.tg = standing[(rnd() * standing.length) | 0]; if (!r.thrower) tag(r.tg, 'AIMED AT', 1.3); }
          if (r.st === 'aim') {
            EXTRA_RINGS.push({ x: h.x, z: h.z, col: 0xff3030, s: 1.8 + Math.sin(T * 14) * 0.2 });
            if (!r.thrower && Math.random() < 0.3) spark(p.x + 0.3, p.y + 0.4, p.z - 0.5, 0.6, 0xffffff, 0.06);
            if (r.t > (r.thrower ? 1.0 : 1.35)) {
              const c = r.tg; r.st = 'ride'; r.t = -1.2 - rnd() * 1.5;
              if (r.thrower) throwDyn(r, c);
              else { bang(0.3); line(V(p.x, p.y + 0.5, p.z), V(c.x, c.y + c.ch.height + 0.2, c.z), 0xfff2a0, 0.08); if (c.hatOn) { hatOff(c, 0, 4, ROOF); c.s.hatoff++; tag(c, 'HAT GONE', 1.6); pow(c.x, c.y + 2.2, c.z, 'PTANG!', 'red'); } else { c.stun = 0.7; tag(c, 'WINGED', 1.2); earn(-50, 'WINGED'); } ctx.vibrate(c.seat, 120); }
            }
          }
          if (r.st === 'flee' && h.x < -95) { h.on = false; p.hide = true; PS.splice(i, 1); }
        }
        for (let k = DYN.length - 1; k >= 0; k--) { const d = DYN[k]; d.t += dt; d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.r += dt * 9; if (d.t >= d.life) dynBoom(d, null); }
        paintDynAir();
        if (!S.clear && S.left <= 0 && !PS.some(r => r.st !== 'flee') && !DYN.length) { S.clear = true; earn(400, 'POSSE LOST'); big('POSSE LOST', '', 1.6, 'gold'); say('', 'Not a hat left between them.', 2); wrap(2.4); }
      },
      timeUp() { for (const r of PS) if (r.st !== 'flee') { r.st = 'flee'; r.t = 0; } say('', 'The rest of the posse decides it has better things to do.', 2.2); wrap(1.8); },
      exit() { crosshairs(false); for (const r of PS) { r.h.on = false; r.p.hide = true; } PS.length = 0; DYN.length = 0; dynM.visible = false; },
    };

    // ---------- 5. FULL STEAM: shovel coal into the firebox, keep the needle in the green, and toot the cows off the line ----------
    let cowM = null;
    const speedOf = p => 17 + 15 * (p < 0.55 ? p : p <= 0.85 ? 0.75 + (p - 0.55) / 0.3 * 0.25 : Math.max(0.2, 1 - (p - 0.85) * 2.5));
    sc.steam = {
      sets: ['desert', 'train', 'law'],
      enter() {
        S.p = 0.4; S.gap = test ? 70 : 110; S.vG = speedOf(0.4); S.vL = 26; S.rearV = 0; S.cow = null; S.cowT = test ? 2 : 4; S.blowT = 0; S.slowT = 0; S.camT = 0; S.boardT = 0;
        if (!cowM) { cowM = new THREE.Mesh(keep(A.cowGeo()), SKIN); cowM.castShadow = true; cowM.scale.setScalar(1.5); scene.add(cowM); } cowM.visible = false;
        C.forEach((c, k) => { c.st = 'coal'; c.x = 15.9 + (k >> 1) * 1.25; c.z = k % 2 ? 0.55 : -0.55; c.y = roofAt(c.x); c.tool = 'shovel'; });
        fireM.visible = true; scrollV = S.vG; bitSlide = scrollV; say('', 'Uncouple the cars. The law has a train too.', 2.4); snd('tj-metal', 'thud', 0.6);
        steamCam(true);
      },
      pad() { return { kind: 'stick', hint: 'Shovel to keep it green', buttons: [{ label: 'SHOVEL', sub: 'coal in the fire' }, { label: 'WHISTLE', sub: 'cows on the line!' }] }; },
      bot(c) {
        let p0 = false, p1 = false;
        if (c.stun <= 0 && S.p < 0.66 && st > (c.k.nextP ?? 0)) { p0 = true; c.k.nextP = st + 0.25 + rnd() * 0.3; }
        if (S.cow && !S.cow.gone && S.cow.x - NOSE < 72 - c.i * 4) p1 = true;
        return { ...ZERO, p0, p1 };
      },
      step(dt) {
        const t = tt();
        // the rear cars roll away behind
        if (REAR.visible) { S.rearV += 2.5 * dt; REAR.position.x -= S.rearV * dt; if (REAR.position.x < -260) REAR.visible = false; }
        // pressure: the shovels raise it, it leaks away, too much and the safety valve blows
        S.p = Math.max(0, S.p - 0.11 * dt); S.blowT -= dt; S.slowT -= dt;
        for (const c of C) {
          if (c.stun > 0) c.stun -= dt; const pt = st - (c.k.shovT ?? -9);
          { const go = c.stun <= 0 && pt > 0.32 ? 2.6 : 0; c.vx += (c.I.x * go - c.vx) * Math.min(1, dt * 12); c.vz += (-c.I.y * go - c.vz) * Math.min(1, dt * 12); c.x = clamp(c.x + c.vx * dt, 15.5, 20.1); c.z = clamp(c.z + c.vz * dt, -0.95, 0.95); } // (the stick walks you about on the coal)
          if (c.I.p0 && c.stun <= 0 && pt > 0.18) { c.k.shovT = st; S.p += 0.32 / Math.max(1, n); c.s.shovels++; if (S.p > 0.5 && S.p < 0.9) earn(10, '', c); spray(c.x + 0.8, c.y + 1.0, c.z, 3, [0x1d1b19, 0x2a2622], { sp: 1.2, up: 2, s: 0.12, life: 0.5 }); for (let k = 0; k < 2; k++) fireS.add({ x: CARS.loco[0] + 2.5, y: 1.9, z: (rnd() - 0.5) * 0.4, vx: -0.5, vy: 1.5, life: 0.4, s0: 0.5, s1: 1.1, c0: 0xffd060, c1: 0xff4010, a: 0.9, drag: 2 }); }
          if (c.I.p1) tootCow(c);
          const ch = c.ch; ch.root.position.set(c.x, c.y, c.z); ch.root.rotation.set(0, PI / 2, 0);
          if (c.stun > 0) ch.st.move = 'sit'; else if (pt < 0.32) { ch.st.move = 'swing'; ch.st.swingT = pt / 0.32; } else { ch.st.move = Math.hypot(c.vx, c.vz) > 0.5 ? 'run' : 'stand'; ch.st.rate = 9; }
        }
        if (S.p > 1 && S.blowT <= 0) {
          S.blowT = 1.5; S.p = 0.45; earn(-100, 'BOILER'); big('BOILER BLEW!', 'too much coal', 1.4, 'red'); CAM.shake = 0.6; snd('tj-boom', 'thud', 0.5);
          for (let k = 0; k < 14; k++) smokeS.add({ x: 27 + rnd() * 4, y: 3.4, z: (rnd() - 0.5) * 2, vx: (rnd() - 0.5) * 6 - 4, vy: 5 + rnd() * 4, vz: (rnd() - 0.5) * 6, life: 1.6, s0: 1, s1: 4, c0: 0xffffff, c1: 0xd8dde2, a: 0.85, drag: 1.2 });
          for (const c of C) { c.stun = 0.8; ctx.vibrate(c.seat, 200); }
        }
        // speeds: ours by the pressure, theirs a little more every second
        S.vG = ease(S.vG, speedOf(S.p) * (S.slowT > 0 ? 0.55 : 1), 1.4, dt); S.vL = 26.5 + 4.5 * clamp(t / 28, 0, 1);
        S.gap += (S.vG - S.vL) * dt; scrollV = S.vG; bitSlide = scrollV; TRAINS[1].v = S.vL;
        LT.position.x = CARS.express[0] - S.gap - NOSE;
        if (S.gap < 14 && st > S.boardT) { S.boardT = st + 4; earn(-300, 'BOARDED'); big('THEY JUMPED ACROSS!', 'the gang throws them back', 1.8, 'red'); say('A DEPUTY', 'Hands where I can see… OOF', 2); S.gap = 55; CAM.shake = 0.5; smack(0.7); }
        meter('PRESSURE', clamp(S.p, 0, 1.1) / 1.1, { zone: [0.55 / 1.1, 0.85 / 1.1], val: `${Math.round(S.vG * 2.237)} MPH · LAW ${Math.max(0, Math.round(S.gap))} M BACK`, cls: S.p > 0.85 ? 'hot' : '' });
        // cows: they stand on the line and look at you
        S.cowT -= dt;
        if (!S.cow && S.cowT <= 0 && t < 24) { S.cow = { x: NOSE + 140, z: 0, gone: false, fly: false, vy: 0, y: 0, r: 0, warned: false }; cowM.visible = true; cowM.rotation.set(0, PI / 2 + 0.4, 0); }
        const cw = S.cow;
        if (cw) {
          cw.x -= scrollV * dt;
          if (!cw.warned && cw.x - NOSE < 95) { cw.warned = true; aim(V(11, 8.6, 3.4), V(46, 1.2, 0), 9); CAM.wfov = 38; S.camT = 3.4; snap(); flash(0.2); big('COW ON THE LINE!', 'WHISTLE!', 1.6, 'red'); ctx.noise({ dur: 0.3, vol: 0.08, f: 300 }); }
          if (cw.gone) { cw.z += 5 * dt; cowM.rotation.y = 0; }
          else if (cw.fly) { cw.vy -= 12 * dt; cw.y += cw.vy * dt; cw.r += dt * 7; cw.x += (scrollV * 0.6) * dt; }
          else if (cw.x < NOSE + 1) { cw.fly = true; cw.vy = 11; S.slowT = 2; earn(-100, 'COW'); pow(NOSE, 3, 0, 'MOOOO!', 'red'); CAM.shake = 0.6; snd('tj-punch3', 'thud', 0.8); for (const c of C) if (rnd() < 0.5) { c.stun = 0.6; } }
          cowM.position.set(cw.x, cw.y, cw.z); cowM.rotation.z = cw.r;
          if (cw.x < -150 || cw.z > 30 || (cw.fly && cw.y < -5)) { S.cow = null; cowM.visible = false; S.cowT = test ? 3 : 6 + rnd() * 2; }
        }
        // the camera: a long lens down the line from ahead, cutting to the gang at the shovels
        S.camT -= dt; if (S.camT <= 0) steamCam(false);
        if (REAR.visible === false && st < 3) REAR.visible = false;
      },
      timeUp() { const b = Math.round(clamp(S.gap, 0, 220) * 5); earn(b, 'HEAD START'); say('', `The law is ${Math.round(S.gap)} metres back. And then the bridge.`, 2.4); wrap(1.6); },
      exit() { fireM.visible = false; if (cowM) cowM.visible = false; meter(null); },
    };
    function tootCow(c) {
      if (st - (c.k.tootT ?? -9) < 0.6) return; c.k.tootT = st; whistle(0.06);
      for (let k = 0; k < 4; k++) smokeS.add({ x: 29.3, y: 3.6, z: 0, vx: (rnd() - 0.5) * 2 - 2, vy: 3 + rnd() * 2, vz: (rnd() - 0.5) * 2, life: 0.9, s0: 0.3, s1: 1.4, c0: 0xffffff, c1: 0xffffff, a: 0.8, drag: 1 });
      const cw = S.cow; if (cw && !cw.gone && !cw.fly && cw.x - NOSE < 80 && cw.x - NOSE > 2) { cw.gone = true; earn(200, 'SHOO!', c); c.s.toots++; tag(c, 'SHOO!', 1.2); pow(cw.x, 2.6, 0, 'MOO?', 'gold'); }
    }
    function steamCam(first) {
      const alt = !first && (S.camK = (S.camK || 0) + 1) % 2 === 1;
      if (alt) { aim(V(12.5, 6.4, 6.5), V(19.5, 3.1, 0), 9); CAM.wfov = 50; S.camT = 3; }
      else { aim(V(38, 5.6, 10.5), V(10, 2.9, -0.6), 9); CAM.wfov = 42; S.camT = 5; }
      if (!first) { snap(); flash(0.2); }
      lightAt(10, 0, 0, 34, 120);
    }

    // ---------- 6. THE BRIDGE: the law's train comes over the trestle. Push the plunger: half the gang has to ----------
    let lawLate = false;
    sc.bridge = {
      sets: ['canyon', 'train', 'law'], noPush: true, noClk: true,
      enter() {
        S.ph = 'cross'; S.v = 24; S.lawV = 16; S.law = false; S.blown = null; S.pressed = new Set(); S.need = Math.max(1, Math.ceil(n / 2)); S.fall = 0; S.endT = -1;
        REAR.visible = false; TR.position.x = -92; TRAINS[0].v = S.v; LT.visible = false; ground.visible = false;
        CAN.mid.forEach((m, i) => { m.position.set(i ? 4 : -4, 0, 0); m.rotation.set(0, 0, 0); m.userData.vy = 0; }); CAN.handle.position.y = 0.4;
        C.forEach((c, k) => { c.st = 'plunger'; const a = -0.9 + 1.8 * (n > 1 ? k / (n - 1) : 0.5); c.x = PLUNGER.x + 1.6 + Math.cos(a) * 1.8; c.z = PLUNGER.z + 1.2 + Math.sin(a) * 2.2; c.y = 0; });
        aim(V(-12, 9, 62), V(4, -6, 0)); CAM.wfov = 48; lightAt(20, 0, 0, 70, 200);
        say('', 'The gang hops off at the far side with the plunger. The Iron Duchess rolls on without them.', 2.8);
        paintList('ON THE PLUNGER', C.map(c => [c, '…']));
      },
      pad(c) { return { kind: 'one', label: { label: S.pressed && S.pressed.has(c) ? 'PUSHED' : 'PLUNGE', sub: `half the gang has to push (${S.need})` } }; },
      bot(c) {
        if (!S.law || S.blown || S.pressed.has(c)) return ZERO;
        const nose = LT.position.x + NOSE; c.k.at ??= -6.2 + rnd() * 4.5 + (c.i % 3) * 0.4;
        return nose > c.k.at ? { ...ZERO, p0: true } : ZERO;
      },
      step(dt) {
        const t = tt(), k = dt / LEN;
        // the gang's train crosses and goes on without them
        if (TR.visible) { TR.position.x += S.v * k; TRAINS[0].v = S.v / LEN; if (TR.position.x > 360) TR.visible = false; }
        if (S.ph === 'cross' && t > 5.4) { S.ph = 'wait'; S.law = true; LT.visible = true; LT.position.set(-128 - NOSE, 0, 0); aim(V(66.5, 4.4, 17.5), V(4, 0.4, -1)); CAM.wfov = 40; snap(); flash(0.2); whistle(0.04); say('', 'Here comes the law. Wait for it…', 2.4); }
        if (S.law && !S.blown) { LT.position.x += S.lawV * k; TRAINS[1].v = S.lawV / LEN; }
        const nose = LT.position.x + NOSE;
        if (S.law && !S.blown) { const d = Math.max(0, -nose); CAM.wfov = lerp(26, 40, clamp(d / 110, 0, 1)); meter('THE DYNAMITE', (110 - d) / 120, { zone: [(110 - 22) / 120, 110 / 120], val: `${Math.round(d)} M`, cls: d < 22 ? 'hot' : '' }); } else meter(null);
        // pushing the plunger
        for (const c of C) {
          const ch = c.ch; ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, -PI / 2 + 0.25, 0);
          if (!S.blown && c.I.p0 && !S.pressed.has(c)) {
            if (TR.visible && TR.position.x + CARS.express[0] < BR + 4) { tag(c, "WE'RE STILL ON IT!", 1.2); continue; }
            S.pressed.add(c); c.k.at = nose; c.k.pushT = st; tag(c, 'PUSHED', 1.4); pad(c); snd('tj-wood', 'thud', 0.4, 1.4);
            paintList('ON THE PLUNGER', C.map(o => [o, S.pressed.has(o) ? '✓' : '…', S.pressed.has(o) ? 'ok' : '']));
            if (S.pressed.size >= S.need) blowBridge(nose);
          }
          ch.st.move = S.blown ? (st - S.blown.t > 0.6 ? (S.blown.g.k === 'early' ? 'sulk' : 'cheer') : 'stand') : S.pressed.has(c) ? 'tug' : 'stand';
        }
        CAN.handle.position.y = 0.4 - 0.3 * Math.min(1, S.pressed.size / S.need);
        if (S.law && !S.blown && nose > 10) { say('', 'Somebody trips over the plunger.', 1.6); blowBridge(nose); }
        if (S.blown) stepBlown(dt);
      },
      timeUp() { if (!S.blown) blowBridge(LT.position.x + NOSE); return 'wait'; },
      exit() { paintList(null); meter(null); LT.rotation.set(0, 0, 0); ground.visible = true; },
    };
    function blowBridge(nose) {
      const g = bridgeGrade(-nose); S.blown = { g, t: st, nose, v: S.lawV, stop: null }; paintList(null); lawLate = g.k === 'late';
      blast(0, -0.4, 1.6, 5, 12, null); blast(-3, -2, 0, 3.5, 6); fireS.add({ x: 0, y: 2, z: 0, life: 0.5, s0: 18, s1: 26, c0: 0xffffff, c1: 0xffb050, a: 0.8, drag: 0, fade: 0.3 });
      for (const m of CAN.mid) m.userData.vy = 2 + rnd() * 2;
      const by = [...S.pressed]; if (!by.length) by.push(...C);
      let left = g.pay; by.forEach((c, i) => { const m = Math.round(left / (by.length - i)); left -= m; earn(m, '', c); if (g.k === 'perfect') c.s.perfect++; if (g.k === 'early') { c.s.early++; tag(c, 'JUMPED THE GUN', 2); } });
      earn(0, g.line, null, g.pay); big(g.k === 'perfect' ? 'RIGHT ON THE EDGE!' : g.k === 'good' ? 'THE BRIDGE IS GONE' : g.k === 'early' ? 'A LITTLE EARLY…' : 'THEY JUMPED IT?!', money(g.pay), 2.2, g.k === 'perfect' || g.k === 'good' ? 'gold' : 'red');
      aim(V(-10, 6, 34), V(-4, -4, 0)); CAM.wfov = 50; snap(); CAM.shake = 1.3;
      // how the law's train stops: hard on the edge, short of it, well short, or not at all (and over it)
      const v = S.lawV; if (g.k === 'perfect') S.blown.dec = 40; else if (g.k === 'good') S.blown.dec = Math.min(60, v * v / (2 * Math.max(0.5, -9 - nose))); else if (g.k === 'early') S.blown.dec = Math.max(5, v * v / (2 * Math.max(1, -16 - nose))); else S.blown.dec = 0;
      say(g.k === 'late' ? 'THE MARSHAL' : 'A DEPUTY', g.k === 'perfect' ? 'Nobody… move.' : g.k === 'good' ? 'Well, that is a long way round.' : g.k === 'early' ? 'They blew it early! Ha!' : 'HOLD ON TO SOMETHING!', 2.4);
    }
    function stepBlown(dt) {
      const B = S.blown, k = dt / LEN, e = st - B.t;
      for (const [i, m] of CAN.mid.entries()) { if (m.position.y > -DEEP + 3) { m.userData.vy -= 14 * k; m.position.y += m.userData.vy * k; m.rotation.z += (i ? -0.5 : 0.5) * k; if (m.position.y <= -DEEP + 3) { m.position.y = -DEEP + 3; for (let q = 0; q < 6; q++) smokeS.add({ x: m.position.x + (rnd() - 0.5) * 6, y: -DEEP + 2, z: (rnd() - 0.5) * 6, vy: 6 + rnd() * 4, vx: (rnd() - 0.5) * 3, vz: (rnd() - 0.5) * 3, life: 1.6, s0: 2, s1: 6, c0: 0xffffff, c1: 0xcfe6f0, a: 0.8, drag: 1.2 }); } } }
      if (B.dec > 0) { B.v = Math.max(0, B.v - B.dec * k); LT.position.x += B.v * k; TRAINS[1].v = B.v / LEN; if (B.g.k === 'perfect' && B.v === 0) { const th = -0.09 - Math.sin(e * 2.6) * 0.035, P = _p.set(-8, 0, 0); B.x0 ??= LT.position.x; LT.rotation.z = th; LT.position.set(P.x + (B.x0 - P.x) * Math.cos(th), P.y + (B.x0 - P.x) * Math.sin(th), 0); } }
      else { LT.position.x += S.lawV * k; TRAINS[1].v = S.lawV / LEN; const mid = LT.position.x + 22; LT.position.y = 3.2 * clamp(1 - Math.abs(mid) / 26, 0, 1); LT.rotation.z = clamp(-mid / 90, -0.12, 0.12) * (Math.abs(mid) < 26 ? 1 : 0); if (LT.position.x > 300) LT.visible = false; }
      if (e > 3 / Math.max(0.5, Math.min(1, LEN)) && !B.cheer) { B.cheer = true; aim(V(47, 2.6, 21), V(PLUNGER.x + 1, 1.3, PLUNGER.z + 1)); CAM.wfov = 44; snap(); flash(0.15); say('', B.g.k === 'late' ? 'They are still coming. Ride for town!' : 'Nobody is following us across THAT.', 2.4); }
      if (e > 5.4 * Math.min(1, LEN * 2 + 0.3)) wrap(0.3);
    }

    // ---------- 7. END OF THE LINE: the brakes were more of a suggestion. Jump before the buffers ----------
    const STOP = -6;
    sc.crash = {
      sets: ['ground', 'rails', 'train', 'station', 'town', 'weeds'], noPush: true, noClk: true,
      enter() {
        REAR.visible = false; track.position.x = STOP - 1600; S.nose = -150; S.v = 24; S.hit = false; S.hitT = 0; S.slide = 0;
        C.forEach((c, k) => { c.st = 'roof'; c.lx = CARS.express[0] + 1.2 + (n > 1 ? 8.6 * k / (n - 1) : 4); c.z = (k % 2 ? 0.45 : -0.45); c.y = ROOF + 0.07; });
        say('', 'Dry Gulch. End of the line. The brakes have opinions.', 2.4); whistle();
        ccam(true);
      },
      pad(c) { return c.st === 'roof' ? { kind: 'one', label: { label: 'JUMP!', sub: 'before the buffers. Not too soon' } } : { kind: 'wait', title: c.st === 'rode' ? 'RODE IT IN' : 'JUMPED', body: 'Dust yourself off.' }; },
      bot(c) { if (c.st !== 'roof' || S.hit) return ZERO; c.k.at ??= 0.5 + rnd() * 1.7; return tti() < c.k.at ? { ...ZERO, p0: true } : ZERO; },
      step(dt) {
        const k = dt / LEN, t = tt();
        if (!S.hit) { if (t > 2.4) S.v = Math.max(8, S.v - 1.5 * k); S.nose += S.v * k; if (S.nose >= STOP) crashTrain(); }
        else { S.v = Math.max(0, S.v - 9 * k); S.nose += S.v * k; S.slide += S.v * k; TR.rotation.y = -0.1 * clamp(S.slide / 8, 0, 1); TR.rotation.z = 0.05 * clamp(S.slide / 8, 0, 1); if (S.v > 0.5 && Math.random() < 0.5) puff(S.nose - 2, 0.4, (rnd() - 0.5) * 3, 1.4, 1.2, (rnd() - 0.5) * 2, 1.5, 2); }
        TR.position.x = S.nose - NOSE; TRAINS[0].v = S.hit ? 0 : S.v / LEN;
        const T0 = tti();
        if (!S.hit) meter('END OF THE LINE', 1 - clamp(T0 / 6, 0, 1), { zone: [1 - 2.6 / 6, 1 - 0.4 / 6], val: T0 < 6 ? `${T0.toFixed(1)}s` : '' });
        else meter(null);
        for (const c of C) {
          const ch = c.ch;
          if (c.st === 'roof') {
            c.x = TR.position.x + c.lx; ch.root.position.set(c.x, c.y, c.z); ch.root.rotation.set(0, PI / 2, Math.sin(T * 3 + c.i) * 0.06); ch.st.move = 'stand';
            if (c.I.p0 && t <= 1) c.k.early = true; // (a press during the scene's first second counts once it is over)
            if ((c.I.p0 || c.k.early) && !S.hit && t > 1) jumpOff(c, T0);
          } else if (c.st === 'jump' || c.st === 'rode') {
            if (c.y > 0 || c.vy > 0) { c.vy -= 14 * k; c.y = Math.max(0, c.y + c.vy * k); if (c.y === 0) { c.vy = 0; puff(c.x, 0.3, c.z, 0.9, 1); ch.st.squash = 1; } }
            else { const sp = Math.max(0, Math.abs(c.vx) - 10 * k); c.vx = Math.sign(c.vx) * sp; c.vz *= 1 - Math.min(1, 4 * k); if (sp > 1 && Math.random() < 0.3) puff(c.x, 0.2, c.z, 0.5, 0.7); }
            c.x += c.vx * k; c.z += c.vz * k; ch.root.position.set(c.x, c.y, c.z);
            const rolling = c.y > 0 || Math.abs(c.vx) > 1.5; ch.root.rotation.set(0, PI / 2, rolling ? -c.x * 1.2 : 0); ch.st.move = rolling ? 'tumble' : st - (c.k.upT ??= st) > 0.8 && c.st === 'jump' ? 'cheer' : 'sit'; if (rolling) c.k.upT = st;
          }
        }
        if (S.hit && st - S.hitT > 3.6 * Math.min(1, LEN + 0.3)) wrap(0.2);
        ccam(false);
      },
      timeUp() { if (!S.hit) { S.nose = STOP; crashTrain(); } return 'wait'; },
      exit() { meter(null); TR.rotation.set(0, 0, 0); track.position.x = 0; },
    };
    function tti() { // seconds (at full length) until the nose meets the buffers
      if (S.hit) return 0; const a = tt() > 2.4 ? 1.5 : 0, d = STOP - S.nose, v = S.v;
      if (a === 0) return 2.4 - tt() + Math.max(0, (v - Math.sqrt(Math.max(0, v * v - 2 * 1.5 * d))) / 1.5);
      const disc = v * v - 2 * a * d; if (disc < 0) return d / 8; return (v - Math.sqrt(disc)) / a;
    }
    function jumpOff(c, T0) {
      c.st = 'jump'; c.x = TR.position.x + c.lx; c.vx = S.v * 0.8; c.vz = -5 - rnd() * 2; c.vy = 4.5; c.s.jumped++;
      if (T0 > 2.6) { earn(50, 'TUMBLED', c); tag(c, 'TOO SOON', 1.6); }
      else if (T0 > 0.4) { earn(200 + (2.6 - T0) / 2.2 * 100, 'JUMPED', c); tag(c, 'NICE', 1.2); }
      else { earn(400, 'CLOSE ONE', c); tag(c, 'CLOSE ONE!', 1.6); pow(c.x, c.y + 2, c.z, 'WHOA!', 'gold'); }
      whoosh(0.15, 1000, 0.3); pad(c);
    }
    function crashTrain() {
      S.hit = true; S.hitT = st; S.nose = STOP; blast(STOP + 0.5, 1.5, 0, 3.2, 10, 0); CAM.shake = 1.5; snd('tj-boom2', 'thud', 0.9);
      spray(STOP, 1.2, 0, 22, [0xb3261e, 0x5a3a22, 0x2a2a2a], { sp: 9, up: 6, s: 0.25, life: 1.8 }); spray(STOP - 20, 2.5, 0, 16, 0xffd23a, { sp: 6, up: 5, s: 0.12, life: 2 });
      for (let k = 0; k < 10; k++) puff(STOP + rnd() * 8, 0.5, (rnd() - 0.5) * 8, 2, 2, (rnd() - 0.5) * 4, 2, (rnd() - 0.5) * 4);
      const rode = C.filter(c => c.st === 'roof');
      for (const c of rode) { c.st = 'rode'; c.x = TR.position.x + c.lx; c.vx = 14 + rnd() * 4; c.vz = (rnd() - 0.5) * 6; c.vy = 7; c.s.rode = 1; tag(c, 'RODE IT IN', 2.2); hatOff(c, 6, 0, 0); ctx.vibrate(c.seat, 300); pad(c); }
      big('END OF THE LINE', rode.length ? `${names(rode)} rode it in` : 'everybody off!', 2, rode.length ? 'red' : 'gold');
      aim(V(-27, 7, -23), V(-11, 1.4, 0)); CAM.wfov = 50; snap(); lightAt(-14, 0, 0, 30, 100, -1);
    }
    function ccam(first) { if (S.hit) return; const x = S.nose; aim(V(x - 17, 5.6, -21), V(x - 13.5, 2.5, 0), first ? 9 : 5); lightAt(x - 12, 0, 0, 30, 100, -1); if (first) snap(); }

    // ---------- 8. MAIN STREET: deputies in every window. Shoot their hats off, duck when one draws a bead ----------
    const DEP = []; // deputies: { p, spot: [x, y, z, kind], y0, y1, st: rise up aim down hit gone, t, aimT, tg }
    function upY(sp) { return sp[3] === 'roof' ? sp[1] - 0.65 : sp[3] === 'win' && sp[1] < 2 ? 0.25 : sp[1] === 0.25 ? 0.25 : sp[1]; }
    function addDeputy(cx) {
      const used = new Set(DEP.filter(d => d.st !== 'gone').map(d => d.spot));
      const L = POPS.filter(sp => sp[0] > cx + 4 && sp[0] < cx + 38 && !used.has(sp)); if (!L.length) return null;
      const sp = L[(rnd() * L.length) | 0], y1 = upY(sp), p = { k: 'deputy', x: sp[0], y: y1 - 1.6, z: sp[2], yaw: 0, sc: 1, hat: [0x5a4a3a, 0x3a2a1e, 0x8a7a5a, 0x2a2a2a][(rnd() * 4) | 0], hats: 1 };
      NPC.push(p); const d = { p, spot: sp, y0: y1 - 1.6, y1, st: 'rise', t: 0, up: 0.6 + rnd() * 0.8, tg: null }; DEP.push(d); return d;
    }
    const depLive = d => d.st === 'rise' || d.st === 'up' || d.st === 'aim';
    const depHat = d => ({ x: d.p.x, y: d.p.y + 1.76, z: d.p.z });
    function streetCam(cx) { aim(V(cx - 8.6, 4.3, 0), V(cx + 14, 2.6, 0), 1.8); lightAt(cx + 10, 0, 0, 28, 120); }
    sc.street = {
      sets: ['town', 'ground'],
      enter() {
        TOWN.barr.visible = true; for (const m of TOWN.cover) m.visible = true; crosshairs(true); DEP.length = 0; S.cv = 0; S.moving = -1; S.bottles = BOTTLES.map(() => true); S.bell = true; S.clear = false;
        C.forEach((c, k) => { c.st = 'street'; c.x = COVERS[0].x - 1.7; c.z = n > 1 ? -2.3 + 4.6 * k / (n - 1) : 0; c.y = 0; c.k.cd = 0; });
        startWave(); streetCam(COVERS[0].x); CAM.wfov = 52; paintBottles();
        say('A DEPUTY', 'There they are! The train robbers!', 2.2);
      },
      pad(c) { return { kind: 'stick', hint: 'Aim', buttons: [{ label: 'FIRE', sub: 'hats off' }, { label: 'DUCK', sub: 'hold it behind cover' }] }; },
      bot(c) {
        if (c.stun > 0 || S.moving >= 0) return ZERO;
        const threat = DEP.find(d => d.st === 'aim' && d.tg === c && d.t > 0.55); if (threat) return { ...ZERO, d1: true };
        const L = DEP.filter(depLive).sort((a, b) => (b.st === 'aim') - (a.st === 'aim')); let tgp = null;
        if (L.length) { const d = L[(c.i + (c.k.pick | 0)) % L.length]; tgp = depHat(d); }
        else if (S.bell && c.i % 3 === 0) tgp = { x: BELL[0], y: BELL[1], z: BELL[2] };
        else { const b = S.bottles.findIndex(v => v); if (b >= 0 && c.i % 2) tgp = { x: BOTTLES[b][0], y: BOTTLES[b][1] + 0.15, z: BOTTLES[b][2] }; }
        if (!tgp) return ZERO; const s = toScreen(tgp.x, tgp.y, tgp.z), m = botXh(c, s.x, s.y, 0);
        let p0 = false; if (m.near < 16 && st > (c.k.nextF ?? 0)) { p0 = true; c.k.nextF = st + 0.4 + rnd() * 0.4; c.k.pick = (c.k.pick | 0) + 1; }
        return { ...ZERO, x: m.x, y: m.y, p0 };
      },
      step(dt) {
        EXTRA_RINGS = [];
        const cv = COVERS[S.cv];
        MARKS.length = 0;
        if (S.moving < 0) { for (const d of DEP) if (depLive(d) && d.p.hats > 0) { const h = depHat(d); mark(h.x, h.y, h.z, 0.55, d); } BOTTLES.forEach((b, i) => { if (S.bottles[i]) mark(b[0], b[1] + 0.15, b[2], 0.3, 'b' + i); }); if (S.bell) mark(BELL[0], BELL[1], BELL[2], 0.9, 'bell'); }
        for (const c of C) {
          if (c.stun > 0) c.stun -= dt; c.k.kick = Math.max(0, (c.k.kick || 0) - dt * 6); c.k.cd -= dt; c.k.duck = c.I.d1 && c.stun <= 0 && S.moving < 0; if (c.k.duck) c.k.duckT = st;
          if (!c.k.duck) steerXh(c, dt);
          const ch = c.ch; ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, PI / 2 - (c.hx / innerWidth - 0.5) * 0.9, 0);
          ch.st.move = S.moving >= 0 ? 'run' : c.stun > 0 ? 'sit' : c.k.duck ? 'duck' : 'stand'; c.aim = S.moving < 0 && !c.k.duck && c.stun <= 0;
          if (c.I.p0 && c.aim && c.k.cd <= 0) {
            c.k.cd = 0.22; c.k.kick = 1;
            const hit = shoot(c, 40);
            if (hit) {
              if (hit.o === 'bell') { S.bell = false; earn(100, 'DING!', c); c.s.hats++; snd('tj-bell', 'ding', 0.8); pow(BELL[0], BELL[1] + 1, BELL[2], 'DING!', 'gold'); }
              else if (typeof hit.o === 'string') { const i = +hit.o.slice(1); S.bottles[i] = false; paintBottles(); earn(50, 'BOTTLE', c); snd('tj-glass', 'ding', 0.5); spray(hit.x, hit.y, hit.z, 6, [0x3a7a3a, 0x8acf8a], { sp: 3, up: 2, s: 0.06, life: 0.8 }); }
              else { const d = hit.o, at = depHat(d); d.p.hats = 0; d.st = 'hit'; d.t = 0; hatFly(at.x, at.y, at.z, d.p.hat, 0, -Math.sign(d.p.z) * 2, 0, 1); earn(120, 'HAT', c); c.s.hats++; pow(at.x, at.y + 0.5, at.z, rnd() < 0.5 ? 'PING!' : 'HAT!', 'gold'); snd('tj-metal', 'thud', 0.3, 1.4); }
            }
          }
          if (S.moving >= 0) { const k = clamp(S.moving, 0, 1); c.x = lerp(COVERS[S.cv - 1].x - 1.7, cv.x - 1.7, k * k * (3 - 2 * k)); }
        }
        if (S.moving >= 0) { S.moving += dt / 1.5; streetCam(lerp(COVERS[S.cv - 1].x, cv.x, clamp(S.moving, 0, 1))); if (S.moving >= 1) { S.moving = -1; startWave(); } }
        // deputies: rise, look about, draw a bead (a red ring and a tag on their mark), fire, sink back down
        S.spawnT -= dt; const up = DEP.filter(depLive).length;
        if (S.moving < 0 && S.left > 0 && S.spawnT <= 0 && up < S.cap && addDeputy(cv.x)) { S.left--; S.spawnT = (test ? 0.4 : 0.7) + rnd() * 0.7; }
        for (const d of DEP) {
          d.t += dt; const p = d.p, tgC = d.tg || C[0];
          if (d.st === 'rise') { p.y = lerp(d.y0, d.y1, clamp(d.t / 0.3, 0, 1)); if (d.t > 0.3) { d.st = 'up'; d.t = 0; } }
          else if (d.st === 'up' && d.t > d.up) { const L = C.filter(c => c.stun <= 0); d.st = 'aim'; d.t = 0; d.tg = L.length ? L[(rnd() * L.length) | 0] : C[0]; tag(d.tg, 'DUCK!', 1.3); }
          else if (d.st === 'aim') {
            EXTRA_RINGS.push({ x: p.x, y: d.y1 + 0.05, z: p.z, col: 0xff3030, s: 1.4 + Math.sin(T * 14) * 0.15 });
            if (d.t > 1.2) { const c = d.tg; d.st = 'down'; d.t = 0; bang(0.3); spark(p.x, p.y + 1.3, p.z, 0.8, 0xffe08a, 0.08); const low = st - (c.k.duckT ?? -9) < 0.2; line(V(p.x, p.y + 1.3, p.z), V(c.x, low ? 0.8 : 2, c.z), 0xfff2a0, 0.08);
              if (low) { pow(cv.x, 1.6, c.z, 'PING!', 'gold'); spark(cv.x - 0.3, 1.2, c.z, 0.5); }
              else if (c.hatOn) { hatOff(c, -3, 0, 0); c.s.hatoff++; tag(c, 'HAT GONE', 1.5); pow(c.x, 2.4, c.z, 'PTANG!', 'red'); ctx.vibrate(c.seat, 120); }
              else { c.stun = 0.8; tag(c, 'WINGED', 1.2); earn(-50, 'WINGED'); ctx.vibrate(c.seat, 160); } }
          }
          else if (d.st === 'down') { p.y = lerp(d.y1, d.y0, clamp(d.t / 0.35, 0, 1)); if (d.t > 0.35) { d.st = 'gone'; p.hide = true; } }
          else if (d.st === 'hit') { p.tilt = -clamp(d.t * 4, 0, 1.3); p.y = lerp(d.y1, d.y0, clamp((d.t - 0.25) / 0.5, 0, 1)); if (d.t > 0.8) { d.st = 'gone'; p.hide = true; } }
          if (depLive(d)) p.yaw = Math.atan2(tgC.x - p.x, tgC.z - p.z);
        }
        S.waveT -= dt;
        if (S.moving < 0 && !S.clear && ((S.left <= 0 && !DEP.some(depLive)) || S.waveT <= 0)) {
          for (const d of DEP) if (depLive(d)) { d.st = 'down'; d.t = 0; }
          if (S.cv < COVERS.length - 1) { S.cv++; S.moving = 0; big('MOVE UP!', '', 1, 'gold'); say('', 'To the next cover!', 1.4); }
          else { S.clear = true; earn(300, 'MAIN STREET'); big('STREET CLEAR', 'the Sheriff is waiting', 1.8, 'gold'); say('THE SHERIFF', 'High noon. You and me.', 2.4); wrap(2.6); }
        }
      },
      timeUp() { say('THE SHERIFF', 'Enough! High noon. Out front.', 2); wrap(1.6); },
      exit() { TOWN.barr.visible = false; crosshairs(false); for (const d of DEP) d.p.hide = true; DEP.length = 0; EXTRA_RINGS = []; },
    };
    function startWave() { S.left = Math.max(2, ((3 + n + (lawLate ? 1 : 0)) * (test ? 0.6 : 1)) | 0); S.cap = Math.min(5, 2 + Math.ceil(n / 2)); S.spawnT = 0.6; S.waveT = test ? 9 : 13; }
    function paintBottles() { let k = 0; BOTTLES.forEach((b, i) => { if (!S.bottles || !S.bottles[i]) return; _o.position.set(b[0], b[1], b[2]); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1.4); _o.updateMatrix(); TOWN.bottles.setMatrixAt(k++, _o.matrix); }); TOWN.bottles.count = k; TOWN.bottles.visible = k > 0; TOWN.bottles.instanceMatrix.needsUpdate = true; }

    // ---------- 9. HIGH NOON: stare him down. Draw on DRAW, never before. Three rounds ----------
    let SH = null;
    const LOSE = ['hat', 'gun', 'belt'];
    sc.noon = {
      sets: ['town', 'ground'], noPush: true, noClk: true,
      enter() {
        if (!SH) { SH = A.makeSheriff(SKIN); scene.add(SH.root); }
        Object.assign(S, { round: 0, won: 0, ph: 'intro', t: 0, cutT: 0, drawSt: 0, sh: 0, fake: -1, runT: -1 });
        SH.root.visible = true; SH.root.position.set(82, 0, 0); SH.root.rotation.set(0, -PI / 2, 0); SH.hat.visible = SH.gun.visible = SH.belt.visible = true; SH.pants.position.y = 0; SH.shorts.visible = false; SH.arms.forEach(a => a.rotation.set(0, 0, 0));
        for (const m of TOWN.cover) m.visible = false; TOWN.barr.visible = false;
        C.forEach((c, k) => { c.st = 'noon'; c.x = 62; c.z = n > 1 ? -3.2 + 6.4 * k / (n - 1) : 0; c.y = 0; c.k.out = false; c.k.rt = null; });
        aim(V(55.2, 2.7, 0.6), V(82, 1.9, 0)); CAM.wfov = 40; lightAt(72, 0, 0, 24, 80);
        say('', 'High noon. Dry Gulch holds its breath.', 2.4); snd('tj-bell', 'ding', 0.4, 0.7);
        weedsOn = true; for (const w of WEED) { w.z = 20 + rnd() * 10; w.x = 60 + rnd() * 30; w.vz = -3 - rnd() * 2; }
      },
      pad(c) { return c.k.out ? { kind: 'wait', title: 'OUCH', body: 'Your foot. Sit this round out.' } : { kind: 'one', label: { label: 'DRAW', sub: S.ph === 'draw' ? 'NOW!' : 'only when the TV says DRAW!' } }; },
      bot(c) { if (S.ph !== 'draw' || c.k.out || c.k.rt != null) return ZERO; c.k.react ??= 0.24 + rnd() * 0.45; return st - S.drawSt > c.k.react ? { ...ZERO, p0: true } : ZERO; },
      step(dt) {
        S.t += dt; const L = Math.max(0.35, Math.min(1, LEN));
        for (const w of WEED) { if (w.x < 40) w.x = 60 + rnd() * 30; }
        // pressing early is a shot in your own foot; on DRAW it is a race with the Sheriff
        for (const c of C) {
          if (c.I.p0 && !c.k.out) {
            if (S.ph === 'stare' || S.ph === 'intro') { c.k.out = true; c.stun = 2; if (!c.s.foot) c.s.foot = 1; tag(c, 'SHOT OWN FOOT', 2.4); pow(c.x, 0.6, c.z, 'OW!', 'red'); bang(0.4); c.tool = 'gun'; ctx.vibrate(c.seat, 300); pad(c); }
            else if (S.ph === 'draw' && c.k.rt == null) { c.k.rt = st - S.drawSt; c.tool = 'gun'; c.aim = true; c.k.kick = 1; bang(0.35); handOf(c); line(handOf(c), V(82, 2.2, 0), 0xfff2a0, 0.06); tag(c, `${c.k.rt.toFixed(2)}s`, 1.6); }
          }
          if (c.stun > 0) c.stun -= dt; c.k.kick = Math.max(0, (c.k.kick || 0) - dt * 5);
          const ch = c.ch; ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, PI / 2, 0); ch.st.move = c.k.out ? 'oneleg' : S.ph === 'end' && S.won >= 2 ? 'cheer' : 'stand';
        }
        if (S.ph === 'intro' && S.t > 2.6 * L) startStare();
        else if (S.ph === 'stare') {
          if (st > S.cutT) noonCut();
          if (S.fake > 0 && st > S.fake) { S.fake = -1; const crow = rnd() < 0.5; big(crow ? 'CAW!' : 'DING!', '', 0.6, 'fake'); if (crow) ctx.tone({ type: 'sawtooth', f0: 900, f1: 500, dur: 0.25, vol: 0.06 }); else snd('tj-bell', 'ding', 0.4, 1.6); }
          if (st >= S.drawAt) { S.ph = 'draw'; S.drawSt = st; S.sh = G.shDraw ?? sheriffDraw(S.round, rnd); big('DRAW!', '', 0.9, 'draw'); snd('tj-sting', 'ding', 0.7); padAll(); aim(V(71.6, 2.2, 18.5), V(71.6, 2.2, 0)); CAM.wfov = 46; snap(); for (const c of C) c.tool = 'gun'; }
        } else if (S.ph === 'draw') {
          const e = st - S.drawSt; SH.arms[1].rotation.x = -1.5 * clamp(e / S.sh, 0, 1);
          if (e >= S.sh) resolveRound();
        } else if (S.ph === 'result') {
          if (S.t > 2.6 * L) { S.round++; if (S.round >= 3 || S.won >= 2 || S.round - S.won >= 2) endDuel(); else startStare(); }
        } else if (S.ph === 'end') {
          if (S.runT >= 0) { S.runT += dt; const k = clamp(S.runT / 2.4, 0, 1); SH.root.position.set(lerp(82, 57.5, k), Math.abs(Math.sin(S.runT * 12)) * 0.12, lerp(0, -9.5, k * k)); SH.root.rotation.set(0, -PI / 2 - 0.4 - k * 0.6, Math.sin(S.runT * 12) * 0.12); if (k >= 1) SH.root.visible = false; }
          if (S.t > 4 * L) wrap(0.3);
        }
      },
      timeUp() { if (S.ph !== 'end') endDuel(); return 'wait'; },
      exit() { if (SH) SH.root.visible = false; weedsOn = false; },
    };
    function startStare() {
      S.ph = 'stare'; S.t = 0; const L = Math.max(0.35, Math.min(1, LEN)); S.drawAt = st + (2.8 + rnd() * 2.6) * L; S.fake = rnd() < 0.7 ? st + (1 + rnd() * 1.5) * L : -1; S.cutT = st;
      for (const c of C) { c.k.rt = null; c.k.react = undefined; c.k.out = false; c.tool = null; c.aim = false; c.stun = 0; } SH.arms[1].rotation.x = 0;
      padAll(); big(`ROUND ${S.round + 1}`, '', 1.0, 'gold');
    }
    function noonCut() {
      const k = (S.ck = (S.ck || 0) + 1) % 4, c = C[(rnd() * n) | 0]; S.cutT = st + (0.9 + rnd() * 0.6) * Math.max(0.4, Math.min(1, LEN));
      if (k === 1) { aim(V(79.2, 2.62, 0.3), V(82, 2.58, 0)); CAM.wfov = 22; }
      else if (k === 2) { c.head.updateWorldMatrix(true, false); const h = c.head.getWorldPosition(new THREE.Vector3()); aim(V(h.x + 2, h.y + 0.05, h.z + 0.25), h); CAM.wfov = 24; }
      else if (k === 3) { aim(V(c.x - 1.5, 0.95, c.z - 0.95), V(82, 1.7, 0)); CAM.wfov = 34; } // past a hip and its holster, to the Sheriff
      else { aim(V(66, 0.5, 6.5), V(82, 2.4, 0)); CAM.wfov = 40; }
      snap();
    }
    function resolveRound() {
      S.ph = 'result'; S.t = 0; bang(0.55); spark(82, 2.3, 0.6, 0.8, 0xffe08a, 0.1);
      const win = C.filter(c => !c.k.out && c.k.rt != null && c.k.rt < S.sh).sort((a, b) => a.k.rt - b.k.rt), slow = C.filter(c => !c.k.out && !win.includes(c));
      aim(V(76.5, 2.3, 6.5), V(82, 1.8, 0)); CAM.wfov = 42; snap();
      if (win.length) {
        const lose = LOSE[S.won]; S.won++; earn(400, 'FASTEST GUN', win[0]); win[0].s.fast++; for (const c of win.slice(1)) earn(150, 'BEAT HIM', c); tag(win[0], 'FASTEST GUN', 2.2);
        if (lose === 'hat') { SH.hat.visible = false; hatFly(82, 2.9, 0, 0xf3efe6, 2, 0, 0, 1.6); pow(82, 3.4, 0, 'HAT!', 'gold'); }
        else if (lose === 'gun') { SH.gun.visible = false; spray(82.4, 1.4, 0.6, 5, [0x55585e, 0x6a4426], { sp: 4, up: 4, s: 0.1 }); pow(82, 2.4, 0, 'PTANG!', 'gold'); SH.arms[1].rotation.x = 0; }
        else { SH.belt.visible = false; SH.pants.position.y = -0.85; SH.shorts.visible = true; pow(82, 1.4, 0, 'OH NO', 'gold'); say('', 'Little hearts. Of course.', 2); }
        big(win.length > 1 ? `${win[0].seat.name} FIRST` : `${win[0].seat.name}!`, `${win[0].k.rt.toFixed(2)}s vs ${S.sh.toFixed(2)}s`, 1.8, 'gold');
      } else { big('TOO SLOW', `the Sheriff: ${S.sh.toFixed(2)}s`, 1.8, 'red'); say('THE SHERIFF', 'Heh.', 1.4); }
      for (const c of slow) if (c.hatOn) { hatOff(c, -2, 0, 0); c.s.hatoff++; tag(c, 'HAT GONE', 1.5); }
    }
    function endDuel() {
      S.ph = 'end'; S.t = 0; aim(V(73.5, 2.5, 2), V(62, 1.5, -1)); CAM.wfov = 52; snap();
      if (S.won >= 2) { S.runT = 0; earn(1000, 'DRY GULCH IS YOURS'); big('HE RUNS!', 'Dry Gulch is yours', 2, 'gold'); say('THE SHERIFF', 'I… have paperwork. In the jail. Bye.', 2.6); }
      else { say('THE SHERIFF', 'Get outta my town. Take your gold. Just go.', 2.6); big('HE LETS YOU GO', '', 1.6); }
    }

    // ---------- 10. THE SPLIT: sunset, a campfire, a pile of gold. Split it fair, or take it all ----------
    let splitRes = null;
    sc.split = {
      sets: ['ground', 'hill'], noPush: true, noClk: true,
      enter() {
        skyMode(true); lightAt(0, 0, 0, 14, 60); tagsOn = true; S.ph = 'talk'; S.t = 0; S.pick = new Map(); S.order = []; S.shown = 0; S.res = null; splitRes = { kind: 'honor', thieves: [] };
        C.forEach((c, k) => { c.st = 'camp'; const a = PI * 0.55 + (k + 0.5) / n * PI * 1.1; c.x = Math.cos(a) * 2.4; c.z = Math.sin(a) * 2.4; c.y = 0; c.face = Math.atan2(-c.x, -c.z); c.k.go = 0; });
        C.forEach((c, k) => { const h = c.h; Object.assign(h, { on: true, x: -9 + k * 1.9, z: -6 - (k % 2) * 1.8, y: 0, yaw: 0.4 + k * 0.7, gait: 0, graze: 1, rider: null, sc: 1, rear: 0 }); });
        aim(V(5.6, 2.9, 5.4), V(-0.9, 0.7, -0.3)); CAM.wfov = 46; HILL.flame.visible = true;
        say('', 'Sundown. A campfire. More gold than anybody has ever seen.', 2.6);
      },
      pad(c) {
        if (S.ph === 'pick' && !S.pick.has(c)) return { kind: 'pick', title: 'THE GOLD', body: 'In secret: split it fair, or take it all? If two of you take it, nobody gets it.', options: [{ id: 'split', label: 'SPLIT IT', sub: 'fair shares' }, { id: 'take', label: 'TAKE IT ALL', sub: 'if nobody else does…' }], cols: 2 };
        return { kind: 'wait', title: S.pick.has(c) ? 'PICKED' : 'THE SPLIT', body: 'Keep a straight face.' };
      },
      onPick(c, id) { if (S.ph !== 'pick' || S.pick.has(c) || (id !== 'split' && id !== 'take')) return; if (c.seat.bot) return; choose(c, id); },
      bot() { return ZERO; },
      step(dt) {
        S.t += dt; const L = Math.max(0.3, Math.min(1, LEN));
        HILL.flame.scale.set(1 + Math.sin(T * 13) * 0.08, 1 + Math.sin(T * 9.7) * 0.15, 1 + Math.cos(T * 11) * 0.08); HILL.light.intensity = 5.5 + Math.sin(T * 17) * 0.8;
        if (Math.random() < 0.25) fireS.add({ x: (rnd() - 0.5) * 0.3, y: 0.6, z: (rnd() - 0.5) * 0.3, vy: 1.6, life: 0.6, s0: 0.3, s1: 0.1, c0: 0xffc040, c1: 0xff3000, a: 0.8, drag: 0.5 });
        if (S.ph === 'talk' && S.t > 2.6 * L) { S.ph = 'pick'; S.t = 0; padAll(); big('SPLIT IT?', 'or take it all · pick on your phone', 1.8, 'gold'); paintList('THE GOLD', C.map(c => [c, '…'])); }
        else if (S.ph === 'pick') {
          for (const c of C) { if (S.pick.has(c)) continue; if (awake(c)) { /* (a phone that is asleep splits: the lone thief always wins, and nobody wins by sleeping) */ c.k.pt ??= 1 + rnd() * 2.4; if (S.t > c.k.pt * L) choose(c, c.seat.bot && rnd() < 0.15 ? 'take' : 'split'); } }
          if (S.pick.size >= n || S.t > (L < 0.5 ? 12 * L : Math.max(9.5, 12 * L))) { // (the short version still leaves time to think it over)
            for (const c of C) if (!S.pick.has(c)) choose(c, 'split'); S.ph = 'reveal'; S.t = 0; aim(V(3.4, 1.8, 3.6), V(-1.3, 1.0, -0.2)); CAM.wfov = 46; snap(); say('', 'Hands where everyone can see them.', 1.8); }
        } else if (S.ph === 'reveal') {
          const k = Math.floor(S.t / (0.75 * L)); while (S.shown < Math.min(n, k)) { const c = C[S.shown++], take = S.pick.get(c) === 'take'; tag(c, take ? 'TAKE IT ALL' : 'SPLIT IT', 9); c.el.classList.toggle('thief', take); snd(take ? 'tj-metal' : 'tj-gold', 'ding', 0.4); paintList('THE GOLD', C.map(o => [o, C.indexOf(o) < S.shown ? (S.pick.get(o) === 'take' ? 'TAKE IT ALL' : 'SPLIT IT') : '…', C.indexOf(o) < S.shown ? (S.pick.get(o) === 'take' ? 'bad' : 'ok') : ''])); }
          if (S.shown >= n && S.t > (n * 0.75 + 1) * L) settle();
        } else if (S.ph === 'result') {
          const r = S.res;
          if (r.kind === 'thief') { const c = C.find(c => c.s.id === r.thieves[0]), h = c.h; if (S.t > 0.8 * L && c.st !== 'gone') { if (c.st !== 'ride') { c.st = 'ride'; Object.assign(h, { on: true, x: c.x, z: c.z, gait: 1, graze: 0, yaw: PI - 0.25, v: 0, rider: c }); } h.v = Math.min(12, h.v + dt * 8); h.x -= Math.cos(0.25) * h.v * dt; h.z -= Math.sin(0.25) * h.v * dt; onHorse(c); c.ch.st.move = 'cheer'; if (h.x < -90) { c.st = 'gone'; c.ch.root.visible = false; h.on = false; } } }
          if (S.t > 4.2 * L) { S.ph = 'posters'; S.t = 0; posters(); }
        } else if (S.ph === 'posters') { if (S.t > (test ? 2 : 6)) { S.ph = 'fin'; S.t = 0; verdict(); } }
        else if (S.ph === 'fin') { if (S.t > (test ? 1.5 : 5.5)) wrap(0); }
        for (const c of C) {
          if (c.st !== 'camp') continue; const ch = c.ch, r = S.res, thief = r && r.thieves.includes(c.s.id);
          ch.root.position.set(c.x, 0, c.z); ch.root.rotation.set(0, c.face, 0);
          ch.st.move = !r ? 'sit' : r.kind === 'honor' ? 'cheer' : r.kind === 'thief' ? 'sulk' : thief ? 'stand' : 'panic';
          c.aim = !!(r && r.kind === 'standoff' && thief); c.tool = c.aim ? 'gun' : null;
        }
      },
      timeUp() { if (S.ph === 'pick' || S.ph === 'talk') { for (const c of C) if (!S.pick.has(c)) choose(c, 'split'); settle(); } if (S.ph !== 'fin') { posters(); verdict(); S.ph = 'fin'; S.t = 0; } wrap(test ? 1 : 4); return 'wait'; },
      exit() { HILL.flame.visible = false; paintList(null); for (const c of C) c.el.classList.remove('thief'); },
    };
    function choose(c, id) { S.pick.set(c, id); S.order.push(c); pad(c); paintList('THE GOLD', C.map(o => [o, S.pick.has(o) ? '✓' : '…', S.pick.has(o) ? 'ok' : ''])); }
    function settle() {
      if (S.res) return; const picks = C.map(c => ({ id: c.s.id, take: S.pick.get(c) === 'take' })), r = split(picks); S.res = r; splitRes = r; S.ph = 'result'; S.t = 0; paintList(null); for (const c of C) if (!r.thieves.includes(c.s.id)) c.labT = 0;
      if (r.kind !== 'thief') aim(V(3.9, 1.9, 4.1), V(-1.3, 1.65, -0.2)); // (faces and names under the words)
      if (r.kind === 'honor') { earn(1000, 'HONOR AMONG THIEVES'); big('HONOR AMONG THIEVES', 'everybody splits it', 2.2, 'gold'); say('', 'Fair shares. Who knew.', 2.2); snd('tj-win', 'ding', 0.6); }
      else if (r.kind === 'thief') { const c = C.find(c => c.s.id === r.thieves[0]); earn(1500, 'TOOK IT ALL', c); big(`${c.seat.name} TAKES IT ALL`, 'and rides into the sunset', 2.4, 'red'); say('', `${c.seat.name} is gone with the gold before anyone can stand up.`, 2.6); snd('tj-lose', 'ding', 0.6); aim(V(-2, 3, 9), V(-14, 1.5, -4)); CAM.wfov = 50; }
      else { const th = C.filter(c => r.thieves.includes(c.s.id)); for (const c of th) { earn(-500, '', c); } big('STANDOFF', `${names(th)} draw on each other`, 2.2, 'red'); say('', 'Nobody gets the gold. Everybody gets shot at.', 2.4); soon(0.9, () => { for (const c of th) { bang(0.4); hatOff(c, (rnd() - 0.5) * 4, (rnd() - 0.5) * 4, 0); c.s.hatoff++; } }); snd('tj-lose', 'ding', 0.6); }
    }
    function posters() {
      if (el.posters.children.length) return; hud.classList.add('end'); tagsOn = false; paintList(null);
      const best = Math.max(0, ...C.map(c => c.s.pts)), thieves = (S.res || { thieves: [] }).thieves;
      el.posters.innerHTML = C.map((c, i) => `<div class="pst" style="--pc:${c.col};--d:${(i * 0.12).toFixed(2)}s"><i>WANTED</i><em>DEAD OR ALIVE</em><b>${esc(c.seat.name)}</b><u>${money(Math.max(0, c.s.pts))}</u><p>${esc(credit(c.s))}</p>${c.s.pts === best && best > 0 ? '<s>MOST WANTED</s>' : thieves.includes(c.s.id) ? '<s class="th">THIEF</s>' : ''}</div>`).join('');
      el.posters.className = 'posters on n' + Math.min(7, n); snd('tj-sting', 'ding', 0.4);
    }
    function verdict() {
      const rv = review(bounty, n); el.posters.className = 'posters on dim';
      el.fin.innerHTML = `<div class="v ${rv.legend ? 'legend' : 'flop'}"><i>THE VERDICT</i><b>${rv.pct}%</b><h3>${rv.legend ? 'LEGENDS OF THE WEST' : 'SMALL-TIME CROOKS'}</h3><p>${esc(rv.quote)}</p><em>GANG BOUNTY ${money(bounty)} · LEGEND AT ${money(Math.ceil(target(n) * 5 / 9 / 100) * 100)}</em></div>`;
      el.fin.className = 'fin on'; snd(rv.legend ? 'tj-win' : 'tj-lose', 'ding', 0.6);
    }

    // ================= the end: the verdict, the drinks =================
    function finish() {
      const rv = review(bounty, n), sp = splitRes || { kind: 'honor', thieves: [] };
      const rows = tally(C.map(c => c.s), { legend: rv.legend, split: sp }), mvp = rows.find(r => r.mvp), mvpC = mvp && C.find(c => c.s.id === mvp.id);
      G.results = rows.map(r => ({ id: r.id, take: r.take, give: r.give, win: r.win, note: r.note }));
      G.headline = `WILD WEST TRAIN JOB · ${rv.pct}% ${rv.legend ? 'LEGENDS' : 'SMALL-TIME'} · ${money(bounty)} bounty${mvpC ? ` · MOST WANTED ${mvpC.seat.name}` : ''}`;
      G.review = rv; G.done = true;
    }

    // ================= every frame =================
    const G = {
      scene, camera, done: false, results: [], headline: '', C, CAM,
      get sc() { return S && S.m.id; }, get st() { return st; }, get T() { return T; }, get bounty() { return bounty; }, get S() { return S; },
      get guards() { return GD; }, get posse() { return PS; }, get deputies() { return DEP; }, get gold() { return GOLD; }, get dyn() { return DYN; }, get lawLate() { return lawLate; }, get split() { return splitRes; }, HS, TR, LT,
    };
    let lastClk = '';
    G.update = dt => {
      if (G.done) return;
      T += dt;
      for (const c of C) c.I = input(c, dt);
      stepLater(dt); stepScene(dt); if (G.done) return; stepCam(dt);
      for (const c of C) if (c.ch.root.visible) { c.ch.update(T, dt); if (c.saddle) straddle(c); if (c.aim) aimArm(c); }
      chimney(dt); stepDesert(dt); paintScenery(); paintHorses(dt); paintPeople(); stepHats(dt); paintWheels(dt); paintTools(); stepFx(dt); stepLines(dt); paintTags(dt); paintRings(); paintXh();
      const left = Math.max(0, S.len - st); el.tm.style.transform = `scaleX(${clamp(left / S.len, 0, 1).toFixed(3)})`;
      const s = Math.ceil(left), clk = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (clk !== lastClk) { lastClk = clk; el.clk.textContent = clk; el.obj.classList.toggle('hurry', s <= 8 && s > 0 && ending < 0); if (s <= 8 && s > 0 && ending < 0 && !test && !S.noClk) beep(s <= 3 ? 1320 : 990, 0.05, 0.03); }
      if (T > subT) el.sub.classList.remove('on'); if (T > bigT) el.big.classList.remove('on'); if (cutT && T > cutT) { cutT = 0; hud.classList.remove('cut'); }
    };
    G.dispose = () => {
      for (const c of C) c.ch.dispose();
      for (const k in sets) sets[k].traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material !== SKIN && o.material.dispose) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } });
      if (SH) SH.root.traverse(m => { if (m.isMesh) m.geometry.dispose(); });
      scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
      for (const o of own) o.dispose && o.dispose(); scene.fog = null;
    };
    G.resize = (w, h) => { for (const c of C) if (c.xh) { c.hx = clamp(c.hx, w * 0.03, w * 0.97); c.hy = clamp(c.hy, h * 0.1, h * 0.9); } camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { key.castShadow = Q.sh; key.shadow.mapSize.set(Q.map, Q.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } };
    // test hooks
    G.skip = () => { if (S && ending < 0) ending = st; };
    G.goto = id => { const i = sceneIndex(id); if (i >= 0) go(i); };
    G.earn = earn; G.blast = blast; G.pack = v => { if (S && S.m.id === 'safe') S.pack = v; };
    G.SAFE_AT = SAFE_AT; G.shDraw = null; // (a test sets shDraw to slow the Sheriff down)
    G.onPick = (seat, id) => { const c = C.find(c => c.seat === seat); if (c && S && S.onPick) S.onPick(c, id); };
    go(Math.max(0, sceneIndex(QSscene())));
    return G;
  },
};
// ?tjscene=<id> starts the movie at that scene (for trying one scene alone)
function QSscene() { try { return new URLSearchParams(location.search).get('tjscene') || 'ride'; } catch { return 'ride'; } }
