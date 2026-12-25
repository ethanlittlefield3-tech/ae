// ---------- GETAWAY VAN: a 70s heist film. The whole crew is in one van, and every phone runs one part of it ----------
// One friend steers, one has the gas, one the brake, one the horn, and the rest throw cash out the back. The jobs swap at
// each of three legs: the city, the highway, the docks. Get to the boat at the end of the pier before the heat meter fills.
// No physics engine: the van, the traffic and the cops are each a distance along the road (d) and a sideways offset (lat,
// + is the right of the screen). The road is straights and circular bends, so a bend's speed limit is exact: take it too
// fast and the van slides wide however hard the wheel is turned. That is what the brake is for.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, bake } from '../chars.js';
import { glowTex } from '../dress.js';
import { softPuffs } from '../puffs.js';
import { rng } from '../rng.js';

const PI = Math.PI, SEG = 0.5;
const LATV = 7.5, GRIP = 5, DRIFT = 2.2, HOLD = LATV * GRIP * 0.85; // a bend of curvature k can be held at speeds up to sqrt(HOLD / (k * DRIFT))
// How hard a bend throws the van outward. Up to the bend's speed limit the van mostly follows the road by itself (a light hand on
// the stick holds it); past the limit the throw grows fast, and 15% over it full lock no longer holds.
const throwOf = (v, k) => { const a = v * v * Math.abs(k) * DRIFT, f = a <= HOLD ? a * 0.3 : HOLD * 0.3 + (a - HOLD) * 3; return Math.sign(k) * Math.min(f, 90); };
const VL = 4.6, VW = 2.2, CARL = 4.1, CARW = 1.9;                    // van and car sizes
const START_LOOT = 1000000, WAD = 10000, CASH_CD = 0.9, BRIBE = 200000; // racing, a van the cops box in pays a bribe to get out (all of the bag if it holds less; busted under $50,000)
const MPH = 3.1;                                                     // units per second to the speedometer
const LEGS = [
  { id: 'city', name: 'THE CITY', hw: 4.6, side: 6, vmax: 20, len: 900, R: [14, 18], turn: [1.0, 1.3], straight: [34, 58], lanes: [-2.3, 2.3], tv: [7, 10], gap: 24, cops: 2,
    types: ['sedan', 'taxi', 'hatchback-sports', 'suv', 'delivery'], sky: [0x2b1d3f, 0xd9643a, 0xffc879], fog: 0xb86a48, ground: 0x4d3a2c, sun: 0xffb070, hemi: [0xffd9b0, 0x4a3326], next: 'HIGHWAY 1 MILE' },
  { id: 'highway', name: 'THE HIGHWAY', hw: 6.8, side: 7.5, vmax: 29, len: 1350, R: [38, 80], turn: [0.25, 0.5], straight: [40, 70], lanes: [-5.1, -1.7, 1.7, 5.1], tv: [13, 18], gap: 19, cops: 3,
    types: ['truck', 'suv', 'sedan', 'delivery', 'taxi'], sky: [0x3b7fc4, 0x9cc8e8, 0xf6dfae], fog: 0xe8cfa0, ground: 0xc9945a, sun: 0xfff1d6, hemi: [0xfff3dc, 0x8a6a44], next: 'DOCKS NEXT EXIT' },
  { id: 'docks', name: 'THE DOCKS', hw: 4.2, side: 5.6, vmax: 19, len: 760, R: [12, 15], turn: [0.9, 1.2], straight: [22, 38], lanes: [-2.1, 2.1], tv: [6, 8], gap: 30, cops: 3,
    types: ['truck', 'delivery', 'suv', 'sedan'], sky: [0x0d1430, 0x3b3f78, 0xd07a6a], fog: 0x4a4570, ground: 0x23496b, sun: 0xffd9b8, hemi: [0xc9ceff, 0x4a4454], next: 'THE BOAT' },
];
// the jobs, in the order they are handed out: the first n go to n players. No gas player: the van floors it by itself.
const ORDER = ['steer', 'gas', 'cash', 'brake', 'horn', 'cash', 'cash'];
// two crews race: each gets the horn before the brake (a crew of four has no brake player, so its driver brakes)
const ORDER2 = ['steer', 'gas', 'cash', 'horn', 'brake', 'cash', 'cash'];
// the two crews, each in its own van. A van's paint: body, panels, stripe, trim, floor
const CREWS = [
  { name: 'THE BROWN VAN', short: 'BROWN', col: '#E0612B', bg: '#2A1A10', pal: { BR: 0x5a3320, CR: 0xf1e2c0, OR: 0xe0612b, MU: 0xf2b33d, FL: 0xc8641e } },
  { name: 'THE GREEN VAN', short: 'GREEN', col: '#3FBF8A', bg: '#0F241C', pal: { BR: 0x1f4a3e, CR: 0x8fd8bb, OR: 0xf4e4c1, MU: 0xf2b33d, FL: 0x2f6b5a } },
];
const JOB = {
  steer: { name: 'STEER', verb: 'You are DRIVING' }, gas: { name: 'GAS', verb: 'You have the GAS' }, brake: { name: 'BRAKE', verb: 'You have the BRAKE' },
  horn: { name: 'HORN', verb: 'You have the HORN' }, cash: { name: 'CASH', verb: 'You are throwing the CASH' },
};
const SEATS = { steer: [1.0, -0.5, 1], gas: [1.0, 0.45, 1], brake: [0.05, -0.5, 1], horn: [0.05, 0.5, 1], cash: [-1.7, 0, -1] }; // x, z, facing (+1 forward)
const CASH_Z = [[0], [-0.5, 0.5], [-0.62, 0, 0.62]];
const RADIO = [
  'ALL UNITS: A BROWN VAN, SEVERAL IDIOTS INSIDE',
  'SUSPECTS ARE THROWING MONEY. REPEAT, THROWING MONEY.',
  'DO NOT, I REPEAT, DO NOT PICK UP THE MONEY',
  'OFFICER DOWN. HE IS FINE. HE IS JUST COUNTING.',
  'SUSPECT VEHICLE HAS NO ROOF. WHY DOES IT HAVE NO ROOF',
];
const RADIO_EV = {
  block: ['ROADBLOCK IS UP. THEY WILL NEVER GET THROUGH. THEY ARE GETTING THROUGH.', 'UNIT 9, WHY IS YOUR CAR SIDEWAYS. OH. THAT IS THE ROADBLOCK.'],
  spikes: ['SPIKE STRIP IS DOWN. PLEASE DO NOT DRIVE ON IT YOURSELVES, DENNIS.', 'STRIPS ARE OUT. WE BOUGHT THEM WITH OUR OWN MONEY.'],
  chopper: ['SKY ONE HAS EYES ON THE VAN.', 'SKY ONE HERE. I CAN SEE THEIR WHOLE VAN. THERE IS NO ROOF.'],
  lost: ['SKY ONE LOST THEM UNDER THE BRIDGE.', 'WHERE DID THEY GO. THERE IS A BRIDGE IN THE WAY.'],
  bike: ['MOTOR UNITS MOVING IN. BOYS, KEEP YOUR HELMETS ON.', 'BIKES ARE ALONGSIDE. THEY HAVE A HORN, WATCH OUT.'],
  honked: ['MOTOR UNIT DOWN. THEY HONKED AT HIM. HE IS VERY UPSET.', 'BIKE TWO IS IN THE BUSHES. THE HORN, MAN. THE HORN.'],
  swat: ['SEND THE BIG ONE.', 'SWAT IS ROLLING. IT DOES NOT STOP FOR MONEY. MUCH.'],
  crane: ['WHO IS RUNNING THAT CRANE', 'DOCK WORKERS ARE DROPPING CONTAINERS ON THEM. WE DID NOT ASK THEM TO.'],
  dye: ['THE MONEY IS BLUE NOW. ALL OF IT.', 'DYE PACK WENT OFF. LOOK FOR BLUE PEOPLE.'],
  tossed: ['A DYE PACK JUST FLEW OUT OF THE VAN. GOOD TOSS, HONESTLY.'],
  door: ['A DOOR FELL OFF THE VAN. WE ARE KEEPING IT AS EVIDENCE.'],
};
// what each kind of hit does to the van (1 is a new van; at 0 it still drives, slowly, on fire)
const DMG = { wall: 0.06, car: 0.06, block: 0.15, crate: 0.14, swat: 0.06, bike: 0.02 };
// the credits at the end: a title for each crew member's best work, and the charges if it went wrong
const BILLING = [
  ['checks', 'THE BRAKE CHECKER', c => `${c.checks} cop${c.checks > 1 ? 's' : ''} through the back doors`],
  ['stops', 'THE BAGMAN', c => `bought off ${c.stops} cop${c.stops > 1 ? 's' : ''}`],
  ['bikes', 'THE MOUTH', c => `honked ${c.bikes} biker${c.bikes > 1 ? 's' : ''} off the road`],
  ['moved', 'THE HORN SECTION', c => `honked ${c.moved} car${c.moved > 1 ? 's' : ''} aside`],
  ['dyes', 'THE HERO', c => `threw out the dye pack`],
  ['miles', 'THE WHEELMAN', c => { const m = Math.max(1, Math.round(c.miles)); return `${m} mile${m > 1 ? 's' : ''} with no roof`; }],
  ['crashes', 'THE CRASH TEST DUMMY', c => `crashed ${c.crashes} time${c.crashes > 1 ? 's' : ''}`],
];
const CHARGES = { thrown: 'LITTERING (MONEY)', honks: 'RECKLESS HONKING', checks: 'BRAKING WITH INTENT', crashes: 'HITTING EVERYTHING', stops: 'BRIBING AN OFFICER, LOUDLY', miles: 'DRIVING WITHOUT A ROOF', none: ['BEING IN THE VAN', 'LOOKING GUILTY', 'SNACKING DURING A FELONY', 'CONSPIRACY TO SIT THERE'] };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = v => '$' + Math.max(0, Math.round(v)).toLocaleString('en-US');

export default {
  id: 'van', title: 'GETAWAY VAN', color: '#F2B33D', phoneBg: '#2A1A10', music: 'van', musicVol: 0.42,
  tagline: 'Two vans. One boat. Lots of cops.',
  tags: ['Two crews', 'One job each', 'Race to the boat'],
  story: 'Two teams robbed the same bank. There is one boat. First van there gets it.',
  how: ['You each do one job in the van: steer, gas, brake, horn or cash. Your phone says which.', 'Slow down for turns. Go through the gap in roadblocks.', 'Throw CASH and the cops stop to pick it up. HONK at bikers.', 'Heat bar full? Pay the cops to get out. Under $50,000 left? You are busted.'],
  phone: 'Your phone shows your job and how to do it\nJobs change along the way',
  drinks: 'Losing van: drink 1 each, its driver 2 if the cops caught you. Best player in the winning van hands out 3.',
  wins: 'Get your van to the boat first.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L(), NLEGS = Math.max(1, Math.min(3, ctx.opt('vanlegs', 3))), LENK = Math.max(0.15, ctx.opt('vanlen', 1));
    const RUN = NLEGS === 2 ? [LEGS[0], LEGS[2]] : LEGS.slice(0, NLEGS), PARTS = ['PART ONE', 'PART TWO', 'PART THREE']; // (two legs: the city and the docks, or there would be no boat)
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const stage = new THREE.Scene(), scene = new THREE.Scene(); // `scene` is the world; the shell draws `stage`, which is empty and has the world drawn once, or once for each van (see drawWorld)
    scene.fog = new THREE.Fog(0x000000, 60, 190);
    const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 420);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.3); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.castShadow = L.sh; sun.shadow.mapSize.set(L.map, L.map);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
    const own = [], keep = o => { own.push(o); return o; }; let dead = false;
    if (!ctx.test) for (const [nm, f] of [['vn-crash', 'kenney-impact/impactMetal_heavy_001.ogg'], ['vn-scrape', 'kenney-impact/impactMetal_light_002.ogg'], ['vn-cash', 'kenney-interface/drop_002.ogg'], ['vn-win', 'kenney-jingles/jingles_SAX07.ogg'], ['vn-bust', 'kenney-jingles/jingles_SAX09.ogg']]) ctx.sound(nm, f);
    const snd = (k, alt, v) => ctx.sfx(ctx.hasSound(k) ? k : alt, v);

    // ----- the sky and the ground follow the camera -----
    const skyG = keep(new THREE.SphereGeometry(300, 24, 12)), skyCol = new Float32Array(skyG.attributes.position.count * 3); skyG.setAttribute('color', new THREE.BufferAttribute(skyCol, 3));
    const sky = new THREE.Mesh(skyG, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))); sky.renderOrder = -1; scene.add(sky);
    const groundM = keep(new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 1 }));
    const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(900, 900).rotateX(-PI / 2)), groundM); ground.receiveShadow = true; scene.add(ground);
    function paintSky(c) {
      const a = new THREE.Color(c[0]), b = new THREE.Color(c[1]), h = new THREE.Color(c[2]), p = skyG.attributes.position, t = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 300; if (y > 0.12) t.copy(b).lerp(a, Math.min(1, (y - 0.12) / 0.6)); else t.copy(h).lerp(b, Math.max(0, (y + 0.05) / 0.17)); skyCol.set([t.r, t.g, t.b], i * 3); }
      skyG.attributes.color.needsUpdate = true;
    }

    // ----- textures made here -----
    const tex = (w, h, draw, rep = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const roadTex = leg => tex(256, 256, (x, w, h) => {
      x.fillStyle = leg.id === 'docks' ? '#5d5a55' : '#3f3c3a'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { const g = 52 + Math.random() * 30; x.fillStyle = `rgba(${g},${g - 2},${g - 5},.8)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      const hw = leg.hw, X = lat => (lat + hw) / (2 * hw) * w;
      x.fillStyle = '#e8e2d2'; x.fillRect(X(-hw) + 3, 0, 4, h); x.fillRect(X(hw) - 7, 0, 4, h);
      if (leg.lanes.length === 2) { x.fillStyle = '#e6b23a'; x.fillRect(X(0) - 5, 0, 4, h); x.fillRect(X(0) + 1, 0, 4, h); }
      else for (const l of [-3.4, 3.4]) { x.fillStyle = '#e8e2d2'; x.fillRect(X(l) - 2, 0, 4, h * 0.45); }
      if (leg.lanes.length === 4) { x.fillStyle = '#e6b23a'; x.fillRect(X(0) - 2, 0, 4, h); }
    });
    // windows for the city blocks: a pane every 2 units across and 2.6 up. The lit ones glow (the emissive map).
    const winTex = tex(128, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(60,30,20,.10)'; for (let i = 0; i < 16; i++) { x.fillRect(0, i * 8, w, 1.5); for (let k = 0; k < 8; k++) x.fillRect(k * 16 + (i % 2) * 8, i * 8, 1.5, 8); }
      x.fillStyle = '#d9cbb6'; x.fillRect(34, 26, 60, 72); const g = x.createLinearGradient(0, 30, 0, 94); g.addColorStop(0, '#7a6a72'); g.addColorStop(1, '#4b3b40'); x.fillStyle = g; x.fillRect(39, 31, 50, 62); x.fillStyle = '#d9cbb6'; x.fillRect(62, 31, 4, 62); x.fillRect(39, 58, 50, 4); x.fillStyle = '#f2e6d2'; x.fillRect(30, 96, 68, 7); });
    const litTex = tex(512, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (Math.random() < 0.34) { x.fillStyle = ['#ffb44e', '#ffcf7a', '#ff9d45'][Math.floor(Math.random() * 3)]; const X = i * 128, Y = j * 128; x.fillRect(X + 39, Y + 31, 23, 27); x.fillRect(X + 66, Y + 31, 23, 27); x.fillRect(X + 39, Y + 62, 23, 31); x.fillRect(X + 66, Y + 62, 23, 31); } });
    const blockM = keep(new THREE.MeshStandardMaterial({ map: winTex, vertexColors: true, roughness: 0.9, emissive: 0xffffff, emissiveMap: litTex, emissiveIntensity: 0.8 }));
    const ADS = ['BAIL BONDS', 'TRUCKER CHILI', 'LAWYER? MAYBE', 'MOTEL: FEW BUGS', 'WORLD\'S 4TH BIGGEST BALL OF TWINE', 'JESUS IS COMING. LOOK BUSY.'];
    const adTex = tex(512, 512, (x, w, h) => {
      const cols = [['#E0612B', '#F4E4C1'], ['#F2B33D', '#3B2416'], ['#3B2416', '#F2B33D'], ['#2f6b5a', '#F4E4C1']];
      for (let i = 0; i < 4; i++) { const cx = (i % 2) * 256, cy = Math.floor(i / 2) * 256, [bg, fg] = cols[i]; x.fillStyle = bg; x.fillRect(cx, cy, 256, 256); x.fillStyle = fg; x.textAlign = 'center'; x.font = 'italic 900 44px Georgia, serif'; const words = ADS[i].split(' '); const lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : [ADS[i]]; lines.forEach((l, k) => x.fillText(l, cx + 128, cy + 120 + k * 52 - (lines.length - 1) * 26, 236)); x.strokeStyle = fg; x.lineWidth = 8; x.strokeRect(cx + 10, cy + 10, 236, 236); }
    }, false);
    litTex.repeat.set(0.25, 0.25);
    const poolM = keep(new THREE.MeshBasicMaterial({ map: glowTex(keep, { falloff: 1.4 }), color: 0xffc27a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    const adM = keep(new THREE.MeshBasicMaterial({ map: adTex }));
    const bankM = keep(new THREE.MeshBasicMaterial({ map: tex(512, 128, (x, w, h) => { x.fillStyle = '#E9DFC8'; x.fillRect(0, 0, w, h); x.fillStyle = '#3B2416'; x.textAlign = 'center'; x.font = '900 70px Georgia, serif'; x.fillText('FIRST NATIONAL BANK', w / 2, 92, 480); }, false) }));
    const alarmM = keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a }));

    // ----- one leg: a road of straights and circular bends, sampled every half unit -----
    let S = [], END = 0, leg = LEGS[0], legI = 0, legG = null, warns = [], boat = null, rampAt = 0, evs = [], alarm = null;
    const at = d => { const f = Math.max(0, Math.min(S.length - 1.001, d / SEG)), i = Math.floor(f), k = f - i, a = S[i], b = S[i + 1]; const tx = a.tx + (b.tx - a.tx) * k, tz = a.tz + (b.tz - a.tz) * k, l = Math.hypot(tx, tz) || 1; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l, k: a.k }; };
    const kAt = d => S.length ? S[Math.max(0, Math.min(S.length - 1, Math.round(d / SEG)))].k : 0;
    const vlimK = k => Math.sqrt(HOLD / (Math.abs(k) * DRIFT + 1e-6));
    const place = (o, d, lat, y = 0) => { const p = at(d); o.position.set(p.x + p.nx * lat, y, p.z + p.nz * lat); o.rotation.y = -Math.atan2(p.tz, p.tx); return p; };
    // the slowest bend between here and `ahead` units on (what the brake player and the bots look at)
    const nextLimit = (d, ahead) => { let m = 1e9, md = 0; for (let x = d; x < d + ahead; x += 2) { const v = vlimK(kAt(x)); if (v < m) { m = v; md = x; } } return { v: m, d: md }; };
    function makeRoad() {
      const pts = []; let x = 0, z = 0, h = 0; const push = k => pts.push({ x, z, tx: Math.cos(h), tz: Math.sin(h), k });
      const run = (len, k) => { for (let s = 0; s < len; s += SEG) { push(k); h += k * SEG; x += Math.cos(h) * SEG; z += Math.sin(h) * SEG; } };
      const len = leg.len * LENK; run(24, 0);
      let total = 24; const R = () => leg.R[0] + rnd() * (leg.R[1] - leg.R[0]);
      while (total < len + 30) {
        const st = leg.straight[0] + rnd() * (leg.straight[1] - leg.straight[0]); run(st, 0); total += st;
        if (total > len) break;
        // always heading roughly +x, so the road never crosses itself
        const dir = h > 0.25 ? -1 : h < -0.25 ? 1 : (rnd() < 0.5 ? 1 : -1), ang = Math.min(leg.turn[0] + rnd() * (leg.turn[1] - leg.turn[0]), Math.max(0.2, 1.35 - dir * h)), r = R();
        run(ang * r, dir / r); total += ang * r;
      }
      run(40, 0);
      for (const s of pts) { s.nx = -s.tz; s.nz = s.tx; }
      return pts;
    }
    function ribbon(a, b, y, vScale = 6, wall = null, upto = S.length) { // a flat strip between lat a and lat b (or a wall from y to wall)
      const pos = [], uvs = [], idx = [];
      S.slice(0, upto).forEach((s, i) => {
        if (wall == null) pos.push(s.x + s.nx * a, y, s.z + s.nz * a, s.x + s.nx * b, y, s.z + s.nz * b);
        else pos.push(s.x + s.nx * a, y, s.z + s.nz * a, s.x + s.nx * a, wall, s.z + s.nz * a);
        uvs.push(0, i * SEG / vScale, 1, i * SEG / vScale); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      });
      // face up (or out): flip the triangles if this strip came out facing down
      if (wall == null && idx.length) { const A = idx[0] * 3, B = idx[1] * 3, Cc = idx[2] * 3, ux = pos[B] - pos[A], uz = pos[B + 2] - pos[A + 2], vx = pos[Cc] - pos[A], vz = pos[Cc + 2] - pos[A + 2]; if (uz * vx - ux * vz < 0) for (let q = 0; q < idx.length; q += 3) { const t = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = t; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }
    // is a spot this far clear of the road? (looks at the road near sample i only)
    const clear = (px, pz, r, i) => { for (let j = Math.max(0, i - 160); j < Math.min(S.length, i + 160); j += 3) { const s = S[j]; if (Math.hypot(px - s.x, pz - s.z) < leg.hw + r) return false; } return true; };
    function buildLeg(i) {
      legI = i; leg = RUN[i];
      if (legG) { scene.remove(legG); legG.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } }); } // (the road's painted texture too: one per leg)
      legG = new THREE.Group(); scene.add(legG);
      S = makeRoad(); END = (S.length - 70) * SEG; rampAt = END;
      paintSky(leg.sky); scene.fog.color.set(leg.fog); groundM.color.set(leg.ground); groundM.roughness = leg.id === 'docks' ? 0.35 : 1; ground.position.y = leg.id === 'docks' ? -0.9 : -0.02;
      hemi.color.set(leg.hemi[0]); hemi.groundColor.set(leg.hemi[1]); sun.color.set(leg.sun); sun.intensity = leg.id === 'docks' ? 1.7 : 2.2; hemi.intensity = leg.id === 'docks' ? 1.75 : leg.id === 'city' ? 1.6 : 1.3;
      const upto = leg.id === 'docks' && legI === NLEGS - 1 ? Math.round(END / SEG) + 2 : S.length;
      const rt = roadTex(leg), rm = new THREE.MeshStandardMaterial({ map: rt, roughness: 0.95 }); const road = new THREE.Mesh(ribbon(-leg.hw, leg.hw, 0.02, 8, null, upto), rm); road.userData.own = true; road.receiveShadow = true; legG.add(road);
      const edgeCol = leg.id === 'city' ? 0x9a8f80 : leg.id === 'highway' ? 0xb8875a : 0x8a8680;
      for (const s of [1, -1]) { const e = new THREE.Mesh(ribbon(s * leg.hw, s * (leg.hw + (leg.id === 'docks' ? 6 : 3)), 0.03, 6, null, upto), new THREE.MeshStandardMaterial({ color: edgeCol, roughness: 1 })); e.userData.own = true; e.receiveShadow = true; legG.add(e); }
      if (leg.id === 'docks') for (const s of [1, -1]) { const w = new THREE.Mesh(ribbon(s * (leg.hw + 6), 0, 0.03, 6, -1.2, upto), new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 1, side: THREE.DoubleSide })); w.userData.own = true; legG.add(w); }
      // the sides of the road, baked into one mesh
      const side = new THREE.Group(), boxes = [], ads = [], pools = [];
      const pool = (s, lat, r) => pools.push(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2).translate(s.x + s.nx * lat, 0.05, s.z + s.nz * lat));
      const along = (step, fn) => { for (let j = 8; j < Math.min(S.length, upto) - 4; j += step) fn(S[j], j); }; // (nothing stands in the water past the end of the pier)
      if (leg.id === 'city') {
        const bricks = [0xb0604a, 0x8f4e3c, 0xc08a62, 0x7d6a62, 0xa08a72, 0xc79a72];
        const bankHere = legI === 0 && ctx.opt('vanleg', 0) === 0;
        for (const sd of [1, -1]) { let j = sd < 0 && bankHere ? 34 : 8; while (j < S.length - 4) { const s = S[j], w = 7 + rnd() * 5, h = 5.2 + 2.6 * Math.floor(rnd() * 5), dp = 8, off = leg.hw + 3.4 + dp / 2, x = s.x + s.nx * off * sd, z = s.z + s.nz * off * sd; if (clear(x, z, dp / 2 + 3, j)) { const a = Math.atan2(s.tz, s.tx), c = bricks[Math.floor(rnd() * bricks.length)]; boxes.push({ x, z, w, h, d: dp, a, c });
            // a shop at street level (its window lit, an awning over it), a ledge round the roof, and now and then a water tank up there
            const f = leg.hw + 3.36, on = (geo, col, out, y, al = 0) => side.add(P(geo, col, [s.x + s.nx * (f + out) * sd + s.tx * al, y, s.z + s.nz * (f + out) * sd + s.tz * al], { r: [0, -a, 0] })), q = Math.floor(rnd() * 5), glow = rnd() < 0.7;
            on(new THREE.BoxGeometry(w * 0.98, 2.5, 0.12), 0x3a2a24, 0, 1.25); on(new THREE.BoxGeometry(w * 0.6, 1.5, 0.12), glow ? 0xffd48a : 0x51464c, -0.05, 1.35, -w * 0.12); on(new THREE.BoxGeometry(1.1, 2.1, 0.12), 0x6a3a28, -0.05, 1.05, w * 0.34);
            on(new THREE.BoxGeometry(w * 0.7, 0.16, 1.1), [0xc8452e, 0x2f7a62, 0xe0a030, 0x3f6f9a, 0xe6d8bc][q], -0.55, 2.42, -w * 0.12); on(new THREE.BoxGeometry(w + 0.3, 0.5, dp + 0.5), new THREE.Color(c).multiplyScalar(0.62), dp / 2, h + 0.1);
            if (rnd() < 0.22) { on(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 9), 0x7a5236, dp / 2, h + 2.3); on(new THREE.ConeGeometry(1.3, 0.8, 9), 0x4a3428, dp / 2, h + 3.6); on(new THREE.BoxGeometry(1.4, 1.2, 1.4), 0x3a302c, dp / 2, h + 0.8); } } j += Math.round((w + 0.6) / SEG); } }
        along(48, (s, j) => { for (const sd of [1, -1]) { pool(s, (leg.hw - 0.6) * sd, 4.6); const o = (leg.hw + 0.6) * sd, x = s.x + s.nx * o, z = s.z + s.nz * o; side.add(P(new THREE.CylinderGeometry(0.08, 0.1, 5, 6), 0x2c2a28, [x, 2.5, z]), P(new THREE.BoxGeometry(0.5, 0.2, 0.9), 0xffe0a0, [x - s.nx * sd * 0.5, 5, z - s.nz * sd * 0.5])); } });
        along(30, (s, j) => { if (rnd() < 0.35) { const sd = rnd() < 0.5 ? 1 : -1, o = (leg.hw + 1.2) * sd; side.add(P(new THREE.CylinderGeometry(0.28, 0.24, 0.8, 8), 0x50606a, [s.x + s.nx * o, 0.4, s.z + s.nz * o])); } });
      } else if (leg.id === 'highway') {
        along(18, (s, j) => { for (const sd of [1, -1]) { const o = (leg.hw + 4 + rnd() * 18) * sd, x = s.x + s.nx * o, z = s.z + s.nz * o; if (!clear(x, z, 3, j)) continue; const r = rnd();
          if (r < 0.45) { const h = 1.6 + rnd() * 1.6; side.add(P(new THREE.CylinderGeometry(0.28, 0.32, h, 7), 0x4f8a3a, [x, h / 2, z]), P(new THREE.CylinderGeometry(0.18, 0.2, 0.9, 6), 0x4f8a3a, [x + 0.45, h * 0.55, z], { r: [0, 0, -0.5] }), P(new THREE.CylinderGeometry(0.18, 0.2, 0.8, 6), 0x4f8a3a, [x - 0.42, h * 0.65, z], { r: [0, 0, 0.5] })); }
          else if (r < 0.75) side.add(P(new THREE.DodecahedronGeometry(0.6 + rnd() * 1.2, 0), 0x9a6a44, [x, 0.3, z], { s: [1.4, 0.7, 1] })); } });
        along(26, (s, j) => { for (const sd of [1, -1]) { const o = (leg.hw + 1.2) * sd; side.add(P(new THREE.BoxGeometry(0.12, 0.6, 0.12), 0xe8e2d2, [s.x + s.nx * o, 0.3, s.z + s.nz * o])); } });
        along(150, (s, j) => { const sd = (j / 150) % 2 < 1 ? 1 : -1, o = (leg.hw + 7) * sd, x = s.x + s.nx * o, z = s.z + s.nz * o; if (!clear(x, z, 4, j)) return; const a = Math.atan2(s.tz, s.tx);
          side.add(P(new THREE.BoxGeometry(0.3, 6, 0.3), 0x5a4030, [x + s.tx * 2.5, 3, z + s.tz * 2.5]), P(new THREE.BoxGeometry(0.3, 6, 0.3), 0x5a4030, [x - s.tx * 2.5, 3, z - s.tz * 2.5]), P(new THREE.BoxGeometry(6.6, 3.6, 0.2), 0x3b2416, [x, 6.6, z], { r: [0, -a, 0] }));
          const pg = new THREE.PlaneGeometry(6.2, 3.2), cell = ads.length % 4, u0 = (cell % 2) * 0.5, v0 = cell < 2 ? 0.5 : 0, uv = pg.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, u0 + uv.getX(q) * 0.5, v0 + uv.getY(q) * 0.5);
          // the poster faces the oncoming traffic, tilted toward the road
          const m = new THREE.Object3D(); m.position.set(x - s.tx * 0.12, 6.6, z - s.tz * 0.12); m.rotation.y = -a - PI / 2 + sd * 0.35 - PI; m.updateMatrix(); pg.applyMatrix4(m.matrix); ads.push(pg); });
        for (let j = 0; j < 14; j++) { const s = S[Math.floor(rnd() * S.length)], sd = rnd() < 0.5 ? 1 : -1, o = (70 + rnd() * 60) * sd, h = 10 + rnd() * 22; side.add(P(new THREE.BoxGeometry(24 + rnd() * 30, h, 18 + rnd() * 16), [0xa0583a, 0xb06a44, 0x8a4a34][j % 3], [s.x + s.nx * o, h / 2 - 1, s.z + s.nz * o], { r: [0, rnd() * PI, 0] })); }
      } else {
        const cc = [0xc0392b, 0x2e86c1, 0xd4ac0d, 0x27ae60, 0xca6f1e, 0x7d3c98, 0x839192];
        for (const sd of [1, -1]) { let j = 8; while (j < Math.min(S.length - 60, upto - 8)) { const s = S[j], off = leg.hw + 3.2, x = s.x + s.nx * off * sd, z = s.z + s.nz * off * sd, a = Math.atan2(s.tz, s.tx);
          if (rnd() < 0.8 && clear(x, z, 2.4, j)) { const stack = 1 + Math.floor(rnd() * 3); for (let q = 0; q < stack; q++) side.add(P(new THREE.BoxGeometry(6, 2.5, 2.4), cc[Math.floor(rnd() * cc.length)], [x, 1.25 + q * 2.55, z], { r: [0, -a + (rnd() - 0.5) * 0.06, 0] })); }
          j += Math.round(6.6 / SEG); } }
        along(140, (s, j) => { const sd = (j / 140) % 2 < 1 ? 1 : -1, o = (leg.hw + 9) * sd, x = s.x + s.nx * o, z = s.z + s.nz * o, a = Math.atan2(s.tz, s.tx), c = 0xe0a020;
          side.add(P(new THREE.BoxGeometry(0.6, 16, 0.6), c, [x + s.tx * 2, 8, z + s.tz * 2]), P(new THREE.BoxGeometry(0.6, 16, 0.6), c, [x - s.tx * 2, 8, z - s.tz * 2]), P(new THREE.BoxGeometry(1, 1, 22), c, [x - s.nx * sd * 6, 16.5, z - s.nz * sd * 6], { r: [0, -a, 0] }), P(new THREE.BoxGeometry(2.4, 2, 2.4), 0x3b2416, [x - s.nx * sd * 4, 15, z - s.nz * sd * 4])); });
        along(44, (s, j) => { const sd = (j / 44) % 2 < 1 ? 1 : -1, o = (leg.hw + 0.9) * sd, x = s.x + s.nx * o, z = s.z + s.nz * o; pool(s, (leg.hw - 1.6) * sd, 5.5);
          side.add(P(new THREE.CylinderGeometry(0.09, 0.13, 6.4, 6), 0x8a8f98, [x, 3.2, z]), P(new THREE.BoxGeometry(0.7, 0.28, 1.1), 0xfff0c4, [x - s.nx * sd * 0.7, 6.3, z - s.nz * sd * 0.7], { r: [0, -Math.atan2(s.tz, s.tx), 0] })); });
        along(20, (s, j) => { for (const sd of [1, -1]) { const o = (leg.hw + 6) * sd; side.add(P(new THREE.CylinderGeometry(0.25, 0.25, 0.6, 7), 0x2b2b2b, [s.x + s.nx * o, 0.3, s.z + s.nz * o])); } });
      }
      // bend signs, 18 units before every bend you have to brake for
      warns = []; let inB = false, bS = 0, bMin = 1e9;
      S.forEach((s, j) => { const v = vlimK(s.k); if (v < leg.vmax * 0.9) { if (!inB) { inB = true; bS = j; bMin = v; } bMin = Math.min(bMin, v); } else if (inB) { inB = false; warns.push({ d0: bS * SEG - 26, d1: j * SEG, v: bMin, sg: Math.sign(S[bS].k) }); } });
      for (const w of warns) { const j = Math.max(0, Math.round((w.d0 + 8) / SEG)), s = S[j], o = -(leg.hw + 0.9) * w.sg, x = s.x + s.nx * o, z = s.z + s.nz * o, a = Math.atan2(s.tz, s.tx);
        side.add(P(new THREE.BoxGeometry(0.1, 2.2, 0.1), 0x333333, [x, 1.1, z]), P(new THREE.BoxGeometry(0.08, 1.1, 1.1), 0xffc21f, [x, 2.4, z], { r: [PI / 4, -a, 0] }), P(new THREE.BoxGeometry(0.09, 0.5, 0.2), 0x111111, [x - s.tx * 0.03, 2.45, z - s.tz * 0.03], { r: [0, -a, w.sg * 0.6] })); }
      // ----- the set pieces on this leg: roadblocks, spike strips, bridges (each a little group of its own, so it can be knocked flying) -----
      evs = [];
      const taken = [], SR = leg.id === "docks" ? 13 : 22, straightAt = d => { for (let x = d - SR; x < d + SR; x += 2) if (Math.abs(kAt(x)) > 1e-4) return false; return true; };
      const spot = () => { for (let tries = 0; tries < 60; tries++) { const d = 90 + rnd() * (END - 150); if (straightAt(d) && taken.every(t => Math.abs(t - d) > 70)) { taken.push(d); return d; } } return null; };
      const evGroup = (d, build) => { const g = new THREE.Group(); build(g); bake(g, [], { shadows: L.sh }); place(g, d, 0); legG.add(g); return g; };
      const copBlock = (g, lat, ang) => { const c = new THREE.Group(); c.add(P(new THREE.BoxGeometry(CARL, 0.75, CARW), 0x1b2a4a, [0, 0.62, 0]), P(new THREE.BoxGeometry(2.2, 0.55, CARW - 0.1), 0xf4f4f4, [-0.2, 1.25, 0]), P(new THREE.BoxGeometry(0.3, 0.16, 1.2), 0xff2a2a, [-0.2, 1.6, 0.3]), P(new THREE.BoxGeometry(0.3, 0.16, 0.6), 0x2a6bff, [-0.2, 1.6, -0.35]), P(new THREE.BoxGeometry(CARL * 0.98, 0.12, CARW + 0.02), 0xf4f4f4, [0, 0.72, 0]));
        for (const [x, z] of [[1.3, 0.85], [-1.3, 0.85], [1.3, -0.85], [-1.3, -0.85]]) c.add(P(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10), 0x151515, [x, 0.36, z], { r: [PI / 2, 0, 0] }));
        c.position.set(0, 0, lat); c.rotation.y = ang; g.add(c); };
      const sawhorse = (g, lat, w) => { g.add(P(new THREE.BoxGeometry(0.12, 0.28, w), 0xff8a1f, [0, 0.95, lat]), P(new THREE.BoxGeometry(0.13, 0.12, w * 0.98), 0xf4f4f4, [0, 0.95, lat])); for (const s2 of [-1, 1]) g.add(P(new THREE.BoxGeometry(0.5, 1, 0.1), 0x8a8a8a, [0, 0.5, lat + s2 * (w / 2 - 0.1)], { r: [0, 0, 0] })); };
      const per = n => Math.max(1, Math.round(END / n));
      if (leg.id !== 'highway') for (let q = 0; q < per(300); q++) { const d = spot(); if (d == null) break; const gapLat = leg.lanes[Math.floor(rnd() * leg.lanes.length)], gh = 2.05;
        const g = evGroup(d, g => { for (const l of leg.lanes) if (Math.abs(l - gapLat) > 0.1) copBlock(g, l, (rnd() < 0.5 ? 1 : -1) * (PI / 2 - 0.25)); for (const sd of [-1, 1]) { const a = gapLat + sd * gh, b = sd * leg.hw; if ((b - a) * sd > 0.4) sawhorse(g, (a + b) / 2, Math.abs(b - a) - 0.2); } });
        evs.push({ k: 'block', d, gapLat, gh, g, hit: false, warned: false }); }
      if (leg.id !== 'docks') for (let q = 0; q < per(260); q++) { const d = spot(); if (d == null) break; const side = rnd() < 0.5 ? -1 : 1, lat0 = side < 0 ? -leg.hw : 0.2, lat1 = side < 0 ? -0.2 : leg.hw, a = Math.min(lat0, lat1), b = Math.max(lat0, lat1);
        const g = evGroup(d, g => { g.add(P(new THREE.BoxGeometry(0.5, 0.05, b - a), 0x1a1a1a, [0, 0.05, (a + b) / 2])); for (let z = a + 0.2; z < b - 0.1; z += 0.35) g.add(P(new THREE.ConeGeometry(0.09, 0.22, 4), 0xd8d8d8, [0, 0.16, z])); g.add(P(new THREE.BoxGeometry(0.2, 0.04, 0.3), 0xff3b30, [0, 0.07, a + 0.1]), P(new THREE.BoxGeometry(0.2, 0.04, 0.3), 0xff3b30, [0, 0.07, b - 0.1])); });
        evs.push({ k: 'spikes', d, a, b, g, hit: false, warned: false }); }
      if (leg.id === 'highway') for (let q = 0; q < per(330); q++) { const d = spot(); if (d == null) break; const W = leg.hw * 2 + 8;
        evGroup(d, g => { g.add(P(new THREE.BoxGeometry(9, 1.2, W), 0x9a958c, [0, 6.6, 0]), P(new THREE.BoxGeometry(9.1, 0.5, W), 0x6d6a64, [0, 7.4, 0]), P(new THREE.BoxGeometry(0.2, 0.6, W), 0xd8d2c4, [4.5, 7.9, 0]), P(new THREE.BoxGeometry(0.2, 0.6, W), 0xd8d2c4, [-4.5, 7.9, 0]), P(new THREE.BoxGeometry(0.1, 0.9, 6), 0x1f6b3a, [-4.6, 6.6, 0]));
          for (const sd of [-1, 1]) for (const x of [-3, 3]) g.add(P(new THREE.BoxGeometry(1.1, 6.2, 1.1), 0x8a857c, [x, 3.1, sd * (leg.hw + 2.6)])); });
        evs.push({ k: 'over', d }); }
      // the bank they just robbed, at the very start of the night
      alarm = null;
      if (legI === 0 && ctx.opt('vanleg', 0) === 0) { const s0 = S[4], a = Math.atan2(s0.tz, s0.tx), o = leg.hw + 8, bx = s0.x - s0.nx * o, bz = s0.z - s0.nz * o, bank = new THREE.Group();
        bank.add(P(new THREE.BoxGeometry(18, 9, 9), 0xd9cfb8, [0, 4.5, 0]), P(new THREE.BoxGeometry(19, 1, 10), 0xbfb39a, [0, 9.4, 0]), P(new THREE.BoxGeometry(14, 2.6, 0.8), 0xd9cfb8, [0, 11.2, 4.2], { r: [0, 0, 0] }), P(new THREE.BoxGeometry(16, 0.5, 3), 0xbfb39a, [0, 0.25, 5.6]), P(new THREE.BoxGeometry(14, 0.5, 2), 0xbfb39a, [0, 0.75, 5.1]), P(new THREE.BoxGeometry(3, 4.2, 0.3), 0x2a1a10, [0, 3.1, 4.55]));
        for (let q = 0; q < 6; q++) bank.add(P(new THREE.CylinderGeometry(0.42, 0.5, 7.6, 10), 0xf0e8d6, [-6.2 + q * 2.48, 4.8, 5.2]));
        for (let q = 0; q < 7; q++) bank.add(P(new THREE.BoxGeometry(0.42, 0.03, 0.2), 0x7fcf6a, [(Math.random() - 0.5) * 6, 1.02, 5 + Math.random()], { r: [0, Math.random() * 3, 0] }));
        bank.position.set(bx, 0, bz); bank.rotation.y = -a; bake(bank, [], { shadows: L.sh }); legG.add(bank);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), bankM); sign.position.set(0, 9.4, 5.06); bank.add(sign);
        alarm = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), alarmM); alarm.position.set(7, 7.5, 4.7); bank.add(alarm); }
      // the end of the leg: a big green sign over the road (the docks end in a ramp, a gap, and a boat)
      { const j = Math.round(END / SEG), s = S[j], a = Math.atan2(s.tz, s.tx);
        if (leg.id !== 'docks') { for (const sd of [1, -1]) side.add(P(new THREE.BoxGeometry(0.4, 7, 0.4), 0x6d7378, [s.x + s.nx * (leg.hw + 1) * sd, 3.5, s.z + s.nz * (leg.hw + 1) * sd])); side.add(P(new THREE.BoxGeometry(0.4, 2.2, leg.hw * 2 + 2), 0x1f6b3a, [s.x, 6.6, s.z], { r: [0, -a, 0] }), P(new THREE.BoxGeometry(0.42, 0.18, leg.hw * 2 + 1.4), 0xf4f4f4, [s.x, 7.4, s.z], { r: [0, -a, 0] }), P(new THREE.BoxGeometry(0.42, 0.18, leg.hw * 1.4), 0xf4f4f4, [s.x, 6.2, s.z], { r: [0, -a, 0] })); }
        else if (legI === NLEGS - 1) { const r = new THREE.Group(), W = leg.hw * 2; r.add(P(new THREE.BoxGeometry(3.4, 0.18, W), 0xc8a060, [0, 0.55, 0], { r: [0, 0, 0.33] }), P(new THREE.BoxGeometry(0.15, 1.1, W), 0x7a5a30, [1.6, 0.55, 0])); for (let q = -2; q <= 2; q++) r.add(P(new THREE.BoxGeometry(3.4, 0.03, 0.4), q % 2 ? 0x3b2416 : 0xffd23a, [0, 0.66, q * W / 5], { r: [0, 0, 0.33] })); place(r, END - 1.4, 0); side.add(r); }
      }
      if (boxes.length) { // city blocks with windows: uv in world units so every pane is the same size
        const geos = boxes.map(b => { const g = new THREE.BoxGeometry(b.w, b.h, b.d), uv = g.attributes.uv; for (let f = 0; f < 6; f++) { const fw = f < 2 ? b.d : b.w, fh = f === 2 || f === 3 ? 0.01 : b.h; for (let q = 0; q < 4; q++) { const k = f * 4 + q; uv.setXY(k, uv.getX(k) * fw / 2, uv.getY(k) * fh / 2.6); } }
          const m = new THREE.Object3D(); m.position.set(b.x, b.h / 2, b.z); m.rotation.y = -b.a; m.updateMatrix(); g.applyMatrix4(m.matrix); const c = new THREE.Color(b.c), col = new Float32Array(g.attributes.position.count * 3); for (let q = 0; q < col.length; q += 3) col.set([c.r, c.g, c.b], q); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; });
        const bm = new THREE.Mesh(mergeGeometries(geos, false), blockM); geos.forEach(g => g.dispose()); bm.receiveShadow = true; legG.add(bm);
      }
      if (pools.length) { const pm = new THREE.Mesh(mergeGeometries(pools, false), poolM); pools.forEach(g => g.dispose()); pm.renderOrder = 1; legG.add(pm); }
      if (ads.length) { const am = new THREE.Mesh(mergeGeometries(ads, false), adM); ads.forEach(g => g.dispose()); legG.add(am); }
      if (side.children.length) { bake(side, [], { shadows: L.sh }); legG.add(side); }
      // the boat waits past the end of the pier
      if (boat) { scene.remove(boat); boat.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); boat = null; }
      if (leg.id === 'docks' && legI === NLEGS - 1) {
        boat = new THREE.Group(); boat.add(P(new THREE.BoxGeometry(20, 1.7, 6.6), 0x8a2f22, [0, -0.75, 0]), P(new THREE.BoxGeometry(20.2, 0.5, 6.9), 0xf4e4c1, [0, 0.05, 0]), P(new THREE.BoxGeometry(19.4, 0.12, 6.1), 0xb07a48, [0, 0.34, 0]),
          P(new THREE.CylinderGeometry(3.42, 3.1, 1.7, 3, 1), 0x8a2f22, [11.4, -0.75, 0], { r: [0, PI / 6 + PI / 3, 0], s: [1, 1, 1.12] }), P(new THREE.CylinderGeometry(3.56, 3.5, 0.5, 3, 1), 0xf4e4c1, [11.5, 0.05, 0], { r: [0, PI / 6 + PI / 3, 0], s: [1, 1, 1.12] }),
          P(new THREE.BoxGeometry(3.6, 2.6, 4), 0xf8f1e0, [6.6, 1.65, 0]), P(new THREE.BoxGeometry(3.64, 0.8, 3.5), 0xffd48a, [6.6, 2.1, 0]), P(new THREE.BoxGeometry(3, 0.8, 4.04), 0xffd48a, [6.6, 2.1, 0]), P(new THREE.BoxGeometry(4.3, 0.3, 4.6), 0xe0612b, [6.6, 3.05, 0]), P(new THREE.CylinderGeometry(0.42, 0.5, 1.9, 10), 0xe0612b, [7.4, 4.1, -0.9]), P(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10), 0x2a1a14, [7.4, 5.1, -0.9]),
          P(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6), 0x5a4030, [3.9, 2.9, 0]), P(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 5), 0x5a4030, [1.9, 4.3, 0], { r: [0, 0, 1.05] }));
        for (const sd of [1, -1]) { boat.add(P(new THREE.BoxGeometry(12.4, 0.08, 0.08), 0xf4f4f4, [-3.4, 1.25, sd * 3.1])); for (let q = 0; q < 6; q++) boat.add(P(new THREE.BoxGeometry(0.09, 0.95, 0.09), 0xf4f4f4, [-9.4 + q * 2.4, 0.8, sd * 3.1])); for (let q = 0; q < 3; q++) boat.add(P(new THREE.TorusGeometry(0.42, 0.15, 6, 12), 0x1c1a1a, [-7 + q * 5, -0.45, sd * 3.5])); }
        for (let q = 0; q < 9; q++) boat.add(P(new THREE.SphereGeometry(0.13, 6, 5), [0xffd23a, 0xff6a5a, 0x7be0a0][q % 3], [3.9 - q * 1.6, 5.3 - Math.sin(q / 8 * PI) * 1.1 - q * 0.42, 0])); // party lights from the mast to the stern
        bake(boat, [], { shadows: L.sh }); const p = at(END); boat.position.set(p.x + p.tx * 18.5, 0.05, p.z + p.tz * 18.5); boat.rotation.y = -Math.atan2(p.tz, p.tx); scene.add(boat);
      }
    }

    // ----- the van: a 70s panel van with its roof sawn off, so the camera can see the crew -----
    // (two of them when two crews race, each in its own paint)
    const billV = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    function makeVan(pal) {
      const van = { d: 6, lat: 0, v: 0, lv: 0, y: 0, vy: 0, yaw: 0, shakeT: 0, root: new THREE.Group(), body: new THREE.Group(), fly: null, hp: 1, flat: 0, flatDir: 1, doors: [], flame: null };
      const g = van.body, { CR, BR, OR, MU } = pal, DK = 0x1c1410, CH = 0xc8c8c8;
      g.add(P(new THREE.BoxGeometry(VL, 0.45, VW), BR, [0, 0.62, 0]), P(new THREE.BoxGeometry(VL - 0.4, 0.06, VW - 0.3), pal.FL, [-0.2, 0.86, 0]));
      for (const s of [1, -1]) {
        g.add(P(new THREE.BoxGeometry(VL - 1.0, 0.85, 0.12), CR, [-0.5, 1.28, s * (VW / 2 - 0.06)]), P(new THREE.BoxGeometry(VL - 1.0, 0.14, 0.14), OR, [-0.5, 1.12, s * (VW / 2 - 0.05)]), P(new THREE.BoxGeometry(VL - 1.0, 0.09, 0.14), MU, [-0.5, 0.98, s * (VW / 2 - 0.05)]), P(new THREE.BoxGeometry(VL - 1.0, 0.09, 0.14), BR, [-0.5, 1.26, s * (VW / 2 - 0.05)]));
        g.add(P(new THREE.CylinderGeometry(0.44, 0.44, 0.3, 14), DK, [1.45, 0.44, s * (VW / 2 - 0.1)], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.44, 0.44, 0.3, 14), DK, [-1.45, 0.44, s * (VW / 2 - 0.1)], { r: [PI / 2, 0, 0] }));
        g.add(P(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 10), CH, [1.45, 0.44, s * (VW / 2 - 0.08)], { r: [PI / 2, 0, 0] }), P(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 10), CH, [-1.45, 0.44, s * (VW / 2 - 0.08)], { r: [PI / 2, 0, 0] }));
        { const dg = new THREE.Group(); dg.add(P(new THREE.BoxGeometry(0.08, 1.15, 0.95), CR, [0, 1.25, 0]), P(new THREE.BoxGeometry(0.1, 0.14, 0.95), OR, [0, 1.15, 0]), P(new THREE.BoxGeometry(0.1, 0.3, 0.35), 0x2a3a48, [0.01, 1.5, 0])); // the back doors, flung open
          dg.position.set(-VL / 2 - 0.35, 0, s * (VW / 2 + 0.38)); dg.rotation.y = s * 1.2; bake(dg, [], { shadows: L.sh }); van.body.add(dg); van.doors.push({ g: dg, on: true, s }); }
        g.add(P(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12), 0xfff2b0, [VL / 2 + 0.02, 0.85, s * 0.72], { r: [0, 0, PI / 2] }), P(new THREE.BoxGeometry(0.06, 0.2, 0.3), 0xff2a2a, [-VL / 2 - 0.02, 0.9, s * 0.8]));
        g.add(P(new THREE.BoxGeometry(0.08, 0.9, 0.08), DK, [1.4, 1.7, s * (VW / 2 - 0.08)], { r: [0, 0, 0.35] }));
      }
      g.add(P(new THREE.BoxGeometry(1.05, 0.6, VW), CR, [VL / 2 - 0.5, 1.12, 0]), P(new THREE.BoxGeometry(1.06, 0.1, VW + 0.02), OR, [VL / 2 - 0.5, 1.3, 0]));
      g.add(P(new THREE.BoxGeometry(0.06, 0.62, VW - 0.2), 0x2a3a48, [1.52, 1.72, 0], { r: [0, 0, 0.35] }), P(new THREE.BoxGeometry(0.1, 0.08, VW), DK, [1.42, 2.04, 0]));
      g.add(P(new THREE.BoxGeometry(0.2, 0.2, VW + 0.1), CH, [VL / 2 + 0.08, 0.6, 0]), P(new THREE.BoxGeometry(0.2, 0.2, VW + 0.1), CH, [-VL / 2 - 0.08, 0.6, 0]), P(new THREE.BoxGeometry(0.1, 0.42, VW - 0.1), CR, [-VL / 2 + 0.04, 1.08, 0]));
      g.add(P(new THREE.BoxGeometry(0.1, 0.5, VW - 0.2), BR, [0.55, 1.12, 0])); // the cab's back wall
      for (const [x, z] of [[-0.15, -0.72], [-0.2, 0.74]]) g.add(P(new THREE.SphereGeometry(0.27, 10, 7), 0xe9dfc4, [x, 1.05, z], { s: [1, 0.9, 1] }), P(new THREE.CylinderGeometry(0.16, 0.08, 0.16, 8), 0xe9dfc4, [x, 1.36, z]), P(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8), 0x7a4a26, [x, 1.28, z]), P(new THREE.BoxGeometry(0.02, 0.2, 0.2), 0x2f8a4a, [x - 0.26, 1.06, z]));
      bake(g, van.doors.map(d => d.g), { shadows: L.sh }); van.root.add(g);
      { const gs = [], c1 = new THREE.Color(0x5fbf4a), c2 = new THREE.Color(0xf1ecd2), c3 = new THREE.Color(0x4aa53c), brick = (x, y, z, w, col) => { const q = new THREE.BoxGeometry(0.3, 0.13, w).translate(x, y, z), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); gs.push(q); };
        for (let y = 0; y < 4; y++) for (const x of [0.02, 0.34]) for (const z of [-0.3, 0, 0.3]) { brick(x, 0.07 + y * 0.14, z, 0.27, (y + (z > 0 ? 1 : 0)) % 2 ? c1 : c3); brick(x, 0.071 + y * 0.14, z, 0.08, c2); }
        van.cash = new THREE.Mesh(keep(mergeGeometries(gs)), billV); gs.forEach(q => q.dispose()); van.cash.position.set(-0.1, 0.89, 0); van.body.add(van.cash); }
      van.flame = new THREE.Mesh(keep(mergeGeometries([new THREE.ConeGeometry(0.5, 1.6, 7).translate(0, 0.8, 0), new THREE.ConeGeometry(0.34, 1.1, 6).translate(0.25, 0.55, 0.4), new THREE.ConeGeometry(0.3, 0.9, 6).translate(-0.15, 0.45, -0.42)])), keep(new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.85 }))); van.flame.position.set(VL / 2 - 0.5, 1.35, 0); van.flame.visible = false; van.body.add(van.flame);
      van.brakeM = keep(new THREE.MeshBasicMaterial({ color: 0x4a0d0d })); van.brakeL = new THREE.Mesh(keep(mergeGeometries([new THREE.BoxGeometry(0.06, 0.24, 0.34).translate(-VL / 2 - 0.06, 0.9, 0.8), new THREE.BoxGeometry(0.06, 0.24, 0.34).translate(-VL / 2 - 0.06, 0.9, -0.8)])), van.brakeM); van.body.add(van.brakeL);
      const beam = new THREE.ConeGeometry(1.7, 10, 16, 1, true).rotateZ(PI / 2).translate(VL / 2 + 5, 0.75, 0);
      van.beams = new THREE.Mesh(keep(mergeGeometries([beam.clone().translate(0, 0, 0.72), beam.translate(0, 0, -0.72)])), keep(new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))); van.beams.visible = false; van.body.add(van.beams);
      return van;
    }

    // ----- the crew, in the van -----
    // two players or more race as two crews (the even seats in the brown van, the odd in the green); one player drives alone
    const RACE = n >= 2 && ctx.opt('vanrace', 1) !== 0, NC = RACE ? 2 : 1, JOBS = RACE ? ORDER2 : ORDER;
    const R = CREWS.slice(0, NC).map((def, i) => ({ ...def, i, van: makeVan(def.pal), M: [], heat: 0, loot: START_LOOT, dye: null, dyeDone: false, dyeAt: 9, honkT: 0, out: null, gas: false, brake: false, bumper: null, warn: null, touching: 0, slip: 0 }));
    // the crew being worked on right now: its van, its members and its numbers sit in these, so each job reads as if there were one van
    let cur = null, van = R[0].van, M = R[0].M, heat = 0, loot = START_LOOT, dye = null, dyeDone = false, dyeAt = 9, honkT = 0;
    const sync = () => { if (cur) Object.assign(cur, { heat, loot, dye, dyeDone, dyeAt, honkT }); };
    const use = k => { if (cur === k) return; sync(); cur = k; ({ van, M, heat, loot, dye, dyeDone, dyeAt, honkT } = k); };
    const racing = () => R.filter(k => !k.out);
    const C = players.map((seat, i) => {
      const crew = R[i % NC], ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }); ch.root.scale.setScalar(0.62); crew.van.body.add(ch.root);
      const c = { crew, k: crew.M.length, seat, ch, i, reactT: 0, reactM: 'panic', job: 'steer', pts: 0, thrown: 0, checks: 0, honks: 0, moved: 0, crashes: 0, stops: 0, bikes: 0, dyes: 0, miles: 0, clean: 0, msg: '', buzzT: 0, cd: 0, swing: 0, sx: 0, sz: 0, sf: 1, botT: Math.random(), aim: 0 };
      crew.M.push(c); return c;
    });
    // a van seen from the other half of a split screen is a street away: its crew is a few simple figures in their colours, one draw for all
    const dollG = keep(mergeGeometries([new THREE.CapsuleGeometry(0.17, 0.2, 3, 8).translate(0, 0.42, 0), new THREE.SphereGeometry(0.2, 9, 7).translate(0, 0.82, 0)])), dollM = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    for (const k of R) { k.dolls = keep(new THREE.InstancedMesh(dollG, dollM, Math.max(1, k.M.length))); k.M.forEach((c, i) => k.dolls.setColorAt(i, new THREE.Color(ctx.color(c.seat)))); k.dolls.frustumCulled = false; k.dolls.visible = false; k.van.body.add(k.dolls); }
    for (const k of R) scene.add(k.van.root);
    use(R[0]);
    const jobOf = (c, li) => JOBS[(c.k + li) % c.crew.M.length];
    const who = j => M.filter(c => c.job === j);
    const has = j => M.some(c => c.job === j);
    const awake = c => c.seat.bot || !c.seat.on; // a bot, or a phone that fell asleep: the van does that job by itself

    // ----- the traffic and the cops: car models from the library, one draw call per kind -----
    let copGeo = null, copMat = null;
    const TYPES = [...new Set(LEGS.flatMap(l => l.types))];
    async function loadCar(name) {
      const m = await ctx.lib(`kenney-car-kit/${name}.glb`, { shadows: false }); m.updateMatrixWorld(true); const geos = []; let mat = null;
      m.traverse(o => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); geos.push(g); mat = mat || o.material; } });
      const g = mergeGeometries(geos, false); geos.forEach(x => x.dispose()); g.computeBoundingBox(); const b = g.boundingBox, len = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), alongX = b.max.x - b.min.x > b.max.z - b.min.z;
      g.translate(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2); if (!alongX) g.rotateY(PI / 2); g.scale(CARL / len, CARL / len, CARL / len); own.push(g); return { g, mat };
    }
    const traffic = [], TMAX = 14, inst = {};
    for (const ty of TYPES) loadCar(ty).then(({ g, mat }) => { if (dead) return; const im = new THREE.InstancedMesh(g, mat, TMAX); im.count = 0; im.castShadow = L.sh; im.frustumCulled = false; scene.add(im); inst[ty] = im; }).catch(e => console.warn('van car', ty, e));
    const blobIM = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ map: glowTex(keep, { falloff: 0.7 }), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })), TMAX * 2 + 10)); blobIM.frustumCulled = false; blobIM.renderOrder = 1; scene.add(blobIM);
    const blobs = () => { let n = 0; const put = (d, lat, y, l, w) => { const p = at(d), k = Math.max(0.2, 1 - y * 0.25); _o.position.set(p.x + p.nx * lat, 0.055, p.z + p.nz * lat); _o.rotation.set(0, -Math.atan2(p.tz, p.tx), 0); _o.scale.set(l * k, 1, w * k); _o.updateMatrix(); blobIM.setMatrixAt(n++, _o.matrix); };
      for (const t of traffic) if (n < TMAX * 2) put(t.d, t.lat, t.y, CARL * 1.45, CARW * 1.75); for (const c of cops) if (c.on) put(c.d, c.lat, c.y || 0, c.len * 1.4, c.wid * 1.75); for (const k of R) if (!k.out && !k.van.fly) put(k.van.d, k.van.lat, 0, VL * 1.4, VW * 1.7); blobIM.count = n; blobIM.instanceMatrix.needsUpdate = true; };
    const lightR = keep(new THREE.MeshBasicMaterial({ color: 0xff2a2a })), lightB = keep(new THREE.MeshBasicMaterial({ color: 0x2a6bff })), lightG = keep(new THREE.BoxGeometry(0.34, 0.18, 0.55));
    // three kinds of cop: cruisers, motorbikes on the highway (a honk knocks them off), and the SWAT truck at the docks (heavy:
    // a brake check bounces off it, and it barely stops for money)
    const KIND = { car: { len: CARL, wid: CARW, top: 1.3, heat: 1, cash: 2.1 }, bike: { len: 2.2, wid: 0.9, top: 1.42, heat: 0.7, cash: 2.1 }, swat: { len: 5.4, wid: 2.3, top: 1.1, heat: 1.4, cash: 1.2 } };
    const copBody = kind => { const g = new THREE.Group();
      if (kind === 'bike') { g.add(P(new THREE.TorusGeometry(0.34, 0.09, 6, 14), 0x151515, [0.75, 0.34, 0]), P(new THREE.TorusGeometry(0.34, 0.09, 6, 14), 0x151515, [-0.75, 0.34, 0]), P(new THREE.BoxGeometry(1.5, 0.4, 0.42), 0xf4f4f4, [0, 0.72, 0]), P(new THREE.BoxGeometry(0.5, 0.5, 0.6), 0x1b2a4a, [0.55, 0.9, 0]),
          P(new THREE.BoxGeometry(0.4, 0.7, 0.5), 0x1b2a4a, [-0.15, 1.3, 0]), P(new THREE.SphereGeometry(0.24, 10, 8), 0xf4f4f4, [-0.1, 1.82, 0]), P(new THREE.BoxGeometry(0.1, 0.08, 0.3), 0x111111, [0.08, 1.8, 0]), P(new THREE.BoxGeometry(0.5, 0.18, 0.15), 0x1b2a4a, [0.2, 1.35, 0.3], { r: [0, 0, -0.6] }), P(new THREE.BoxGeometry(0.5, 0.18, 0.15), 0x1b2a4a, [0.2, 1.35, -0.3], { r: [0, 0, -0.6] })); }
      else if (kind === 'swat') { g.add(P(new THREE.BoxGeometry(5.4, 2.2, 2.3), 0x1a1d22, [-0.3, 1.5, 0]), P(new THREE.BoxGeometry(1.5, 1.4, 2.3), 0x1a1d22, [2.1, 1.1, 0]), P(new THREE.BoxGeometry(0.08, 0.6, 2), 0x2a3a48, [2.86, 1.45, 0]), P(new THREE.BoxGeometry(5.42, 0.36, 2.32), 0xf4f4f4, [-0.3, 1.9, 0]), P(new THREE.BoxGeometry(0.4, 0.3, 2.4), 0x555555, [3.0, 0.55, 0]), P(new THREE.BoxGeometry(0.06, 1.7, 1.02), 0x2c3340, [-3.02, 1.4, 0.54]), P(new THREE.BoxGeometry(0.06, 1.7, 1.02), 0x2c3340, [-3.02, 1.4, -0.54]), P(new THREE.BoxGeometry(0.5, 0.16, 1.7), 0x3a4250, [1.2, 2.66, 0]), P(new THREE.BoxGeometry(3.4, 0.1, 1.5), 0x343b48, [-1.2, 2.63, 0]));

        for (const [x, z] of [[1.9, 1.05], [-1.9, 1.05], [1.9, -1.05], [-1.9, -1.05], [-0.6, 1.05], [-0.6, -1.05]]) g.add(P(new THREE.CylinderGeometry(0.48, 0.48, 0.35, 12), 0x111111, [x, 0.48, z], { r: [PI / 2, 0, 0] })); }
      bake(g, [], { shadows: L.sh }); return g; };
    const cops = ['car', 'car', 'car', 'car', 'bike', 'bike', 'swat'].map((kind, i) => {
      const K = KIND[kind], root = new THREE.Group(); let box;
      if (kind === 'car') { box = new THREE.Mesh(keep(new THREE.BoxGeometry(CARL, 1.3, CARW)), keep(new THREE.MeshStandardMaterial({ color: 0x1b2a4a }))); box.position.y = 0.75; root.add(box); } else root.add(copBody(kind));
      if (kind === 'swat') { const m = new THREE.Mesh(keep(mergeGeometries([new THREE.PlaneGeometry(2.1, 1.05).rotateX(-PI / 2).rotateY(-PI / 2).translate(-1.6, 2.7, 0), new THREE.PlaneGeometry(1.7, 0.85).rotateY(-PI / 2).translate(-3.07, 1.75, 0)])), keep(new THREE.MeshBasicMaterial({ map: tex(256, 128, (x, w, h) => { x.fillStyle = '#343b48'; x.fillRect(0, 0, w, h); x.fillStyle = '#f4f4f4'; x.textAlign = 'center'; x.font = '900 92px Oxanium, sans-serif'; x.fillText('SWAT', w / 2, 97, 236); }, false) }))); root.add(m); }
      const r = new THREE.Mesh(lightG, lightR), b = new THREE.Mesh(lightG, lightB), ly = kind === 'bike' ? 1.05 : kind === 'swat' ? 2.7 : 1.72;
      if (kind === 'bike') { r.scale.setScalar(0.45); b.scale.setScalar(0.45); r.position.set(-0.6, ly, 0.16); b.position.set(-0.6, ly, -0.16); } else { r.position.set(kind === 'swat' ? 1.2 : -0.1, ly, 0.32); b.position.set(kind === 'swat' ? 1.2 : -0.1, ly, -0.32); }
      root.add(r, b); root.visible = false; scene.add(root);
      return { i, kind, K, len: K.len, wid: K.wid, on: false, root, box, r, b, d: -30, lat: 0, v: 0, lv: 0, stop: 0, spin: 0, why: '', side: i % 2 ? 1 : -1, yaw: 0, hitT: 0, lane: 0, tilt: 0 };
    });
    loadCar('police').then(({ g, mat }) => { if (dead) return; copGeo = g; copMat = mat; for (const c of cops) if (c.kind === 'car') { const m = new THREE.Mesh(g, mat); m.castShadow = L.sh; c.root.add(m); c.box.visible = false; } }).catch(e => console.warn('van police', e));

    // ----- cash: wads fly out the back and land in piles. A cop that drives over a pile stops to pick it up -----
    const billM = keep(new THREE.MeshStandardMaterial({ color: 0x7fcf6a, roughness: 0.8, side: THREE.DoubleSide })), billG = keep(new THREE.PlaneGeometry(0.42, 0.2).rotateX(-PI / 2));
    const BN = 90, bills = Array.from({ length: BN }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, t: 0 })), billIM = new THREE.InstancedMesh(billG, billM, BN); billIM.frustumCulled = false; scene.add(billIM);
    const pileG = keep(new THREE.BoxGeometry(1.3, 0.22, 0.9)), pileM = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x1a2a14, roughness: 0.7 })), GREEN = new THREE.Color(0x5fbf4a), BLUE = new THREE.Color(0x2a6bff), piles = Array.from({ length: 16 }, () => ({ on: false, d: 0, lat: 0, t: 0, by: null, land: 0 }));
    const pileIM = new THREE.InstancedMesh(pileG, pileM, piles.length); pileIM.frustumCulled = false; pileIM.castShadow = L.sh; for (let q = 0; q < piles.length; q++) pileIM.setColorAt(q, GREEN); pileIM.count = 0; scene.add(pileIM);
    const smoke = softPuffs(26, keep); scene.add(smoke.mesh);
    const puffs = Array.from({ length: 26 }, () => ({ t: 9, x: 0, y: 0, z: 0, s: 1 }));
    const puff = (x, z, s = 1, col = 0x8a7a6a, y = 0.8) => { let i = 0; for (let k = 0; k < puffs.length; k++) if (puffs[k].t > puffs[i].t) i = k; const p = puffs[i]; p.t = 0; p.s = s; p.x = x; p.y = y; p.z = z; smoke.set(i, x, y, z, 0.6 * s, col, 0.9); };
    // sparks: a tyre on its rim, a wall scrape, a biker going down
    const sparkM = keep(new THREE.MeshBasicMaterial({ color: 0xffc04a })), sparkG = keep(new THREE.BoxGeometry(0.08, 0.08, 0.3)), SN = 50;
    const sparks = Array.from({ length: SN }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0 })), sparkIM = new THREE.InstancedMesh(sparkG, sparkM, SN); sparkIM.frustumCulled = false; scene.add(sparkIM);
    const spark = (x, y, z, k = 4, sp = 4) => { for (let q = 0; q < k; q++) { const p = sparks.find(p => !p.on); if (!p) return; Object.assign(p, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * sp, t: 0, life: 0.25 + Math.random() * 0.25 }); } };
    // the police helicopter, with a spotlight that finds the van (highway only). A bridge loses it.
    const heli = { on: false, lock: false, lost: 0, x: 0, y: 16, z: 0, g: new THREE.Group(), rotor: null, cone: null, pool: null, a: 0 };
    { const g = heli.g, b = new THREE.Group(); b.add(P(new THREE.SphereGeometry(1.2, 12, 9), 0x1b2a4a, [0, 0, 0], { s: [1.6, 1, 1] }), P(new THREE.SphereGeometry(0.8, 10, 8), 0x9fd0ff, [1.1, 0.15, 0], { s: [0.9, 0.8, 0.9] }), P(new THREE.CylinderGeometry(0.16, 0.3, 3.6, 8), 0x1b2a4a, [-2.6, 0.2, 0], { r: [0, 0, PI / 2] }), P(new THREE.BoxGeometry(0.6, 1, 0.1), 0xf4f4f4, [-4.3, 0.6, 0]), P(new THREE.BoxGeometry(2.6, 0.1, 0.12), 0x333333, [0, -1.25, 0.8]), P(new THREE.BoxGeometry(2.6, 0.1, 0.12), 0x333333, [0, -1.25, -0.8]), P(new THREE.BoxGeometry(1.4, 0.3, 2.42), 0xf4f4f4, [-0.2, -0.2, 0]));
      bake(b, [], { shadows: false }); g.add(b);
      heli.rotor = new THREE.Mesh(keep(new THREE.BoxGeometry(7, 0.06, 0.35)), keep(new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.55 }))); heli.rotor.position.y = 1.25; g.add(heli.rotor);
      const coneG = keep(new THREE.ConeGeometry(3.2, 1, 20, 1, true)); coneG.translate(0, -0.5, 0);
      heli.cone = new THREE.Mesh(coneG, keep(new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }))); scene.add(heli.cone);
      heli.pool = new THREE.Mesh(keep(new THREE.CircleGeometry(3.4, 24).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }))); heli.pool.position.y = 0.06; scene.add(heli.pool);
      g.visible = heli.cone.visible = heli.pool.visible = false; scene.add(g); }
    // the cranes at the docks drop containers: a red ring on the road first, then the box
    const crateCols = [0xc0392b, 0x2e86c1, 0xd4ac0d, 0x27ae60];
    const crates = crateCols.map(col => { const g = new THREE.Group(); g.add(P(new THREE.BoxGeometry(5.6, 2.5, 2.4), col, [0, 1.25, 0])); for (let q = -2; q <= 2; q++) g.add(P(new THREE.BoxGeometry(0.12, 2.3, 2.46), new THREE.Color(col).multiplyScalar(0.7), [q * 1.1, 1.25, 0])); bake(g, [], { shadows: L.sh }); g.visible = false; scene.add(g);
      const ring = new THREE.Mesh(keep(new THREE.RingGeometry(1.6, 2.1, 24).rotateX(-PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, depthWrite: false }))); ring.position.y = 0.07; ring.visible = false; scene.add(ring);
      return { g, ring, on: false, st: 0, t: 0, d: 0, lat: 0, y: 14 }; });
    // what falls off the van stays on the road behind it
    const debris = [];
    const _o = new THREE.Object3D(), worldOf = (d, lat, y = 0) => { const p = at(d); return { x: p.x + p.nx * lat, y, z: p.z + p.nz * lat, p }; };

    // ----- the HUD: a 70s heist film -----
    hud.innerHTML = `<div class="grain"></div><div class="bars"></div>
      ${R.map(k => `<div class="side s${k.i}"><div class="take"><i>${RACE ? k.name : 'THE TAKE'}</i><b>${money(START_LOOT)}</b></div>
      <div class="heat"><i>HEAT</i><div class="bar"><b></b></div></div><div class="dmg"><i>VAN</i><div class="bar"><b></b></div></div><div class="mph"><b>0</b><i>MPH</i></div><div class="slip">SLIPSTREAM</div></div>`).join('')}
      <div class="leg">${RUN.map(l => `<span>${l.id.toUpperCase()}</span>`).join('')}</div><div class="prog"><b></b>${RACE ? R.map(k => `<em class="m${k.i}"></em>`).join('') : ''}</div>
      <div class="radio"></div>${R.map(() => '<div class="slow"><b>SLOW<br>DOWN</b></div><div class="warn"><b></b><small></small></div>').join('')}<div class="dyebox"><b>DYE PACK!</b><small>CASH CREW: THROW IT OUT</small><em></em></div>
      <div class="split"></div><div class="speed"></div><div class="pop"></div><div class="siren"></div><div class="dye"></div><div class="crew"></div><div class="card"><small></small><h2></h2><p></p></div><div class="credits"><div class="roll"></div></div>`;
    if (RACE) hud.classList.add('race');
    for (const k of R) { const q = x => hud.querySelector(`.s${k.i} ${x}`); k.el = { take: q('.take'), takeB: q('.take b'), heat: q('.heat'), heatB: q('.heat .bar b'), dmg: q('.dmg'), dmgB: q('.dmg .bar b'), mph: q('.mph b'), slip: q('.slip'), side: hud.querySelector(`.s${k.i}`), mark: hud.querySelector(`.prog .m${k.i}`) }; }
    const el = { split: hud.querySelector('.split'), speed: hud.querySelector('.speed'), pop: hud.querySelector('.pop'), signs: [...hud.querySelectorAll('.warn')].map(e => ({ e, b: e.querySelector('b'), s: e.querySelector('small'), key: '' })), slows: [...hud.querySelectorAll('.slow')], dyebox: hud.querySelector('.dyebox'), dyeT: hud.querySelector('.dyebox em'), dyeS: hud.querySelector('.dyebox small'), dye: hud.querySelector('.dye'), credits: hud.querySelector('.credits'), roll: hud.querySelector('.credits .roll'), siren: hud.querySelector('.siren'), legs: [...hud.querySelectorAll('.leg span')], prog: hud.querySelector('.prog b'), crew: hud.querySelector('.crew'), card: hud.querySelector('.card'), radio: hud.querySelector('.radio') };
    // the yellow sign: what is ahead of a van. One screen: the front van's, in the middle; split: each van's own, on its own half
    const sign = (i, w, k) => { const g = el.signs[i]; if (!g) return; const key = w ? w.t + w.s : ''; if (key === g.key) { if (w) half(g.e, k); return; } g.key = key; g.e.classList.toggle('on', !!w); if (w) { half(g.e, k); g.b.textContent = w.t; g.s.textContent = w.s; ctx.tone({ type: 'square', f0: 880, f1: 880, dur: 0.08, vol: 0.03 }); } };
    const noSigns = () => el.signs.forEach((g, i) => sign(i, null));
    let radioT = 0; const radio = (t, hold = 3) => { el.radio.textContent = '📻 ' + t; el.radio.classList.add('on'); radioT = T + hold; };
    function crewHud() {
      el.crew.innerHTML = R.map(k => { const on = k.M, rows = [];
        for (const j of ['steer', 'gas', 'brake', 'horn', 'cash']) for (const c of on.filter(c => c.job === j)) rows.push(`<div data-c="${c.i}" class="${j}${awake(c) ? ' auto' : ''}" style="--pc:${ctx.color(c.seat)}"><i>${JOB[j].name}</i><b>${esc(c.seat.name)}</b></div>`);
        if (!on.some(c => c.job === 'gas')) rows.splice(1, 0, `<div class="gas auto" style="--pc:#888"><i>GAS</i><b>FLOORED</b></div>`);
        return `<span class="grp g${k.i}${k.out ? ' out' : ''}" style="--cc:${k.col}">${rows.join('')}</span>`; }).join('');
      for (const e of el.crew.querySelectorAll('[data-c]')) { const c = C[+e.dataset.c]; c.card = e; c.cardOn = false; }
    }
    const tag = t => RACE && cur ? `${cur.short} VAN · ${t}` : t;
    const reactAll = (m, secs, only) => { for (const c of M) if (!only || only === c) { c.reactT = T + secs; c.reactM = m; if (m === 'panic') c.ch.jump(2.2); } };
    // what is called out belongs to a van: with the screen split it comes up on that van's half, or it covers both and nobody knows whose it is
    const half = (e, k) => { e.classList.toggle('h0', !!(split && k && k.i === 0)); e.classList.toggle('h1', !!(split && k && k.i === 1)); };
    const call = (t, small = '', secs = 1.6, k = cur) => { ctx.banner(t, small, secs); if (!split || !k) return; const b = hud.querySelector('.ae-banner'); if (!b) return; half(b, k); b.style.fontSize = ''; const w = hud.clientWidth * 0.45, sw = b.scrollWidth; if (sw > w) b.style.fontSize = Math.max(18, parseFloat(getComputedStyle(b).fontSize) * w / sw) + 'px'; };
    let popT = 0; const pop = (t, col = '#FFC21F', k = null) => { if (T < popT) return; popT = T + 0.8; half(el.pop, k); el.pop.textContent = t; el.pop.style.color = col; el.pop.classList.remove('on'); void el.pop.offsetWidth; el.pop.classList.add('on'); };
    const flash = (c, ms = 220) => { c.flashT = T + ms / 1000; }; // (its card lights up until then: see drawVan)

    // ----- phones: each shows its job -----
    // in a race each phone wears its van's colour, and its status line says which van it is in
    const IDLE = { steer: 'STEER', gas: 'HOLD GAS', brake: 'WAIT FOR A TURN', horn: 'WAIT FOR A CAR', cash: 'WAIT FOR A COP' }, CALM = new Set(Object.values(IDLE)); // (with nothing to do, the line also says whose van it is)
    const say = (c, m) => { c.msg = m; ctx.status(c.seat, { msg: RACE && CALM.has(m) ? `${c.crew.short} VAN · ${m}` : m }); };
    function padFor(c) {
      const j = c.job, extra = has('brake') ? 'HONK' : 'BRAKE', theme = RACE ? { acc: c.crew.col, bg: c.crew.bg } : undefined;
      if (j === 'steer') ctx.screen(c.seat, { kind: 'stick', theme, hint: 'Steer', buttons: [{ label: extra, sub: extra === 'BRAKE' ? 'hold in turns' : 'cars move over' }] });
      else if (j === 'gas') ctx.screen(c.seat, { kind: 'one', theme, label: { label: 'GAS', sub: 'hold, let go before turns' } });
      else if (j === 'brake') ctx.screen(c.seat, { kind: 'one', theme, label: { label: 'BRAKE', sub: 'hold in turns' } });
      else if (j === 'horn') ctx.screen(c.seat, { kind: 'one', theme, label: { label: 'HONK', sub: 'cars move over' } });
      else ctx.screen(c.seat, { kind: 'stick', theme, hint: 'Aim left or right', buttons: [{ label: 'THROW CASH', sub: 'cops stop for it' }] });
      say(c, IDLE[j]);
    }
    // a new job on every phone: the game waits while they read it
    function jobBrief(li) {
      ctx.brief({ title: li ? 'NEW JOBS' : 'ONE JOB EACH', text: li ? 'Your phone says what you do now.' : `Your phone says yours. ${RACE ? 'First van to the boat wins.' : 'Drive to the boat.'}`, each: s => { const c = C.find(c => c.seat === s); if (!c) return null; const k = c.crew; if (k.out) return { title: 'YOUR VAN IS OUT', body: 'Watch the other van.' };
        const has = j => k.M.some(c => c.job === j), at = RACE ? `You are in the ${k.short} van.\n\n` : '';
        return { title: `YOUR JOB: ${JOB[c.job].name}`, body: at + { steer: `Stick: steer\n${has('brake') ? 'HONK: cars move over' : 'BRAKE: hold in turns'}`, gas: 'GAS: hold to go fast\nLet go before turns', brake: 'BRAKE: hold in turns\nCop right behind you? Hit BRAKE', horn: 'HONK: cars move over\nBiker next to you? HONK', cash: 'THROW CASH: cops stop for it\nStick: aim, or let go and it aims itself\nDYE PACK? Throw it out fast' }[c.job] }; } });
    }
    function dealJobs(li) {
      for (const k of R) { use(k); if (k.out) continue; for (const c of M) { c.job = jobOf(c, li); padFor(c); }
      const byJob = {}; for (const c of M) (byJob[c.job] ||= []).push(c);
      for (const c of M) { const s = SEATS[c.job], list = byJob[c.job], k = list.indexOf(c); c.sx = s[0]; c.sz = c.job === 'cash' ? CASH_Z[Math.min(2, list.length - 1)][Math.min(2, k)] + (k > 2 ? 0.3 : 0) : s[1]; c.sf = s[2]; if (k > 2) c.sx += 0.55; } }
      crewHud();
    }

    // ----- the run -----
    let lift = 0, camKick = 0, fov = 58, opening = false, cardSwap = false, rollAt = 0, T = 0, phase = 'title', pt = 0, pt0 = 1, crateT = 0, dyeSplat = 0, hintT = 0, sirenT = 0, shake = 0, camA = 0, camInit = false, escaped = false, winner = null, bustT = 0, legT = 0;
    // the van in front (the one still racing), and the one at the back
    const lead = () => { let b = null; for (const k of racing()) if (!b || k.van.d > b.van.d) b = k; return b || winner || R[0]; };
    const tail = () => { let b = null; for (const k of racing()) if (!b || k.van.d < b.van.d) b = k; return b || lead(); };
    const G = { scene: stage, world: scene, camera, get split() { return split; }, done: false, results: [], headline: '', C, R, cops, traffic, piles, get van() { return R[0].van; }, get phase() { return phase; }, get leg() { return legI; },
      get heat() { sync(); return R[0].heat; }, set heat(v) { sync(); R[0].heat = v; if (cur === R[0]) heat = v; }, get loot() { sync(); return R[0].loot; }, get END() { return END; }, get half() { return leg.hw; }, get warns() { return warns; },
      get race() { return RACE; }, get winner() { return winner; }, get gas() { return R[0].gas; }, get brake() { return R[0].brake; }, get bumper() { return R[0].bumper; }, get warn() { return R[0].warn; },
      nextLimit, vlimAt: d => vlimK(kAt(d)), jobs: () => C.map(c => c.job) };

    // a new leg: every van still racing starts at the top of it, side by side (the van that got there first starts `head.gap` ahead)
    function startLeg(li, head) {
      buildLeg(li); legT = 0; camInit = false;
      for (const k of R) { use(k); k.van.root.visible = !k.out; if (k.out) continue;
        const lat = RACE ? (k.i ? 1 : -1) * Math.min(1.7, leg.hw - VW / 2 - 0.4) : 0;
        Object.assign(van, { d: 6 + (head && head.k === k ? head.gap : 0), lat, lv: 0, v: li === 0 ? 0 : Math.min(van.v, leg.vmax * 0.7), y: 0, vy: 0, fly: null, flat: 0 });
        if (li > 0 && van.hp < 1) van.hp = Math.min(1, van.hp + 0.2);
        van.beams.visible = leg.id === 'docks';
        dye = null; dyeAt = M.length >= 3 ? 0.25 + rnd() * 0.35 : 9; dyeDone = false; k.warn = null; k.bumper = null; }
      traffic.length = 0; for (let d = 40; d < 160; d += leg.gap * (0.7 + rnd() * 0.6)) spawnCar(d);
      for (const p of piles) p.on = false;
      // a race brings one more cruiser; each cop picks a van to chase, in turn
      const vs = racing(), few = n <= 2 ? 1 : 0, want = { car: Math.min(4, Math.max(1, (leg.id === 'docks' ? 2 : leg.cops) - few)), bike: leg.id === 'highway' ? 2 - few : 0, swat: leg.id === 'docks' ? 1 : 0 }, got = { car: 0, bike: 0, swat: 0 };
      let back = 0; cops.forEach(c => { c.on = got[c.kind]++ < want[c.kind]; c.root.visible = c.on; if (!c.on) return; back++; const tk = vs[back % vs.length] || R[0]; Object.assign(c, { tk, d: -12 - back * 9 - (c.kind === 'swat' ? 30 : c.kind === 'bike' ? 20 : 0), lat: leg.lanes[back % leg.lanes.length], v: tk.van.v, lv: 0, stop: 0, spin: 0, yaw: 0, tilt: 0, entered: false }); });
      for (const k of crates) { k.on = false; k.g.visible = k.ring.visible = false; } crateT = 0;
      for (const b of debris) { scene.remove(b.g); b.g.traverse(o => o.isMesh && o.geometry.dispose()); } debris.length = 0;
      heli.on = leg.id === 'highway'; heli.lock = false; heli.lit = false; heli.x = 0; heli.lost = 0; heli.seen = false; heli.tk = null; heli.g.visible = heli.cone.visible = heli.pool.visible = false;
      el.dyebox.classList.remove('on');
      dealJobs(li);
      el.legs.forEach((e, k) => { e.classList.toggle('on', k === li); e.classList.toggle('done', k < li); });
      phase = 'title'; pt = pt0 = ctx.test ? 1.2 : li === 0 && alarm ? 6.5 : 3.4; opening = !!alarm && !ctx.test;
      el.card.querySelector('small').textContent = opening ? 'A NUNCHUCK STUDIOS PICTURE' : li > 0 ? `${PARTS[li]} · JOBS SWAP` : PARTS[li]; el.card.querySelector('h2').textContent = opening ? 'GETAWAY VAN' : leg.name;
      el.card.querySelector('p').innerHTML = R.filter(k => !k.out).map(k => (RACE ? `<span class="vn" style="--pc:${k.col}">${k.name}</span>` : '') + k.M.map(c => `<span style="--pc:${ctx.color(c.seat)}"><em>${JOB[c.job].name}</em>${esc(c.seat.name)}</span>`).join('')).join(RACE ? '<i class="brk"></i>' : '');
      el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on');
      if (li > 0) { ctx.sfx('ding', 0.6); for (const c of C) ctx.vibrate(c.seat, 120); }
      jobBrief(li);
      radio(li === 0 ? (RACE ? 'ALL UNITS: TWO VANS. TWO. NEITHER HAS A ROOF.' : RADIO[0]) : RADIO[1 + Math.floor(rnd() * (RADIO.length - 1))], 4);
    }
    function spawnCar(d) {
      if (traffic.length >= TMAX * 2) return;
      const ty = leg.types[Math.floor(rnd() * leg.types.length)]; let lane = leg.lanes[Math.floor(rnd() * leg.lanes.length)];
      if (traffic.some(t => Math.abs(t.d - d) < 8 && Math.abs(t.lat - lane) < 2)) return;
      const bl = blockAhead(d, 55); if (bl) lane = bl.gapLat;
      traffic.push({ ty, d, lat: lane, want: lane, v: leg.tv[0] + rnd() * (leg.tv[1] - leg.tv[0]), slowT: 0, wreck: 0, spin: 0, yaw: 0, hit: 0, y: 0, vy: 0, roll: 0, rv: 0, near: 0 });
    }
    // what the traffic looks at: the roadblock ahead (it has to use the gap too), and whether a lane is free beside it
    const blockAhead = (d, far) => evs.find(e => e.k === 'block' && !e.hit && e.d - d > -4 && e.d - d < far);
    const laneFree = (t, lat, vans = true) => !traffic.some(o => o !== t && Math.abs(o.d - t.d) < 7 && (Math.abs(o.lat - lat) < 2.1 || Math.abs(o.want - lat) < 2.1)) && !(vans && R.some(k => !k.out && k.van.d - t.d < 6 && t.d - k.van.d < 12 && Math.abs(k.van.lat - lat) < 2.6));
    // a car that has been hit is knocked onto the shoulder and stays there
    const wreckCar = (t, sd) => { t.wreck = 2.5; t.want = sd * (leg.hw + 1); };
    const contact = (a, b, l = (VL + CARL) / 2 - 0.2, w = (VW + CARW) / 2 - 0.15) => Math.abs(a.d - b.d) < l && Math.abs(a.lat - b.lat) < w;

    // ----- what each job does -----
    function honk(by) {
      honkT = T + 0.45; ctx.tone({ type: 'square', f0: 349, f1: 340, dur: 0.32, vol: 0.05 }); ctx.tone({ type: 'square', f0: 440, f1: 430, dur: 0.32, vol: 0.04 });
      let moved = 0; for (const t of traffic) { const ahead = t.d - van.d; if (t.wreck || ahead < 2 || ahead > 34) continue; if (Math.abs(t.lat - van.lat) < 2.6) { const sd = t.lat >= van.lat ? 1 : -1, edge = leg.hw - 1.2, a = Math.max(-edge, Math.min(edge, van.lat + sd * 3.4)), b = -sd * edge; let to = Math.abs(a - van.lat) < 2.4 ? b : a; if (!laneFree(t, to, false)) to = to === a ? b : a;
        // it pulls over, or with a car on each side it puts its foot down
        if (Math.abs(to - van.lat) > 2.3 && laneFree(t, to, false)) { t.want = to; t.slowT = 2; } else t.rush = 2.5; moved++; } }
      // a biker right beside the van jumps out of his skin
      let bikes = 0; for (const c of cops) if (c.on && c.kind === 'bike' && c.stop <= 0 && Math.abs(c.d - van.d) < 9 && Math.abs(c.lat - van.lat) < 4.5) { wipeOut(c, 'honk'); bikes++; }
      if (bikes) { radio(RADIO_EV.honked[Math.floor(Math.random() * 2)], 3); call('HONKED OFF', by ? by.seat.name : '', 1); }
      if (by) { by.honks++; by.bikes += bikes; by.pts += bikes * 2; if (moved) { by.moved += moved; by.pts += moved; } flash(by, 300); by.swing = 0.01; }
    }
    function wipeOut(c, why) {
      c.stop = 4; c.why = why; c.spin = (Math.random() < 0.5 ? -1 : 1) * 7; c.tilt = 1; c.v *= 0.5; const w = worldOf(c.d, c.lat); spark(w.x, 0.3, w.z, 10, 6); puff(w.x, w.z, 0.6);
    }
    function throwCash(c) {
      if (dye) { // the dye pack goes first: out the back, a blue cloud on the road that blinds any cop who drives into it
        const p = piles.find(p => !p.on) || piles[0], lat = Math.max(-leg.hw + 0.8, Math.min(leg.hw - 0.8, van.lat + c.aim * 3)), d = van.d - 6 - van.v * 0.25;
        Object.assign(p, { on: true, d, lat, t: T, by: c, land: T + 0.45, blue: true }); dye = null; dyeDone = true; c.dyes++; c.pts += 2; c.cd = T + CASH_CD; flash(c, 500); c.swing = 0.01;
        call('DYE PACK OUT', c.seat.name, 1.2); radio(RADIO_EV.tossed[0], 3); snd('vn-cash', 'click', 0.7); return;
      }
      if (loot < WAD) { if (T > c.cd) { c.cd = T + 1.5; ctx.status(c.seat, { msg: 'NO CASH LEFT' }); } return; }
      c.cd = T + CASH_CD; loot -= WAD; c.thrown += WAD; flash(c); c.swing = 0.01; const tk = cur.el.take; tk.classList.remove('hit'); void tk.offsetWidth; tk.classList.add('hit');
      const p = piles.find(p => !p.on) || piles.reduce((a, b) => a.t < b.t ? a : b), lat = Math.max(-leg.hw + 0.8, Math.min(leg.hw - 0.8, van.lat + c.aim * 3 + (Math.random() - 0.5) * 0.6)), d = van.d - 5 - van.v * 0.25;
      Object.assign(p, { on: true, d, lat, t: T, by: c, land: T + 0.45, blue: false });
      const from = worldOf(van.d - VL / 2 - 0.2, van.lat + (c.sz || 0), 1.6), to = worldOf(d, lat, 0.2);
      for (let k = 0; k < 6; k++) { const b = bills.find(b => !b.on) || bills[k]; const tt = 0.45 + Math.random() * 0.1; Object.assign(b, { on: true, t: 0, life: tt, x: from.x, y: from.y, z: from.z, vx: (to.x - from.x) / tt + (Math.random() - 0.5) * 2, vz: (to.z - from.z) / tt + (Math.random() - 0.5) * 2, vy: (to.y - from.y) / tt + 0.5 * 12 * tt, r: Math.random() * 6, w: (Math.random() - 0.5) * 18 }); }
      snd('vn-cash', 'click', 0.6);
    }
    function burst(x, z, k = 8) { for (let q = 0; q < k; q++) { const b = bills.find(b => !b.on); if (!b) return; Object.assign(b, { on: true, t: 0, life: 1.2 + Math.random() * 0.8, x, y: 0.4, z, vx: (Math.random() - 0.5) * 6, vz: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 4, r: Math.random() * 6, w: (Math.random() - 0.5) * 18 }); } }
    function hurt(x) {
      const was = van.hp; van.hp = Math.max(0, van.hp - x);
      // a door comes off at 45% and the other at 20%; the hood smokes below 70% and burns below 25%
      for (const [lim, k] of [[0.45, 0], [0.2, 1]]) { const dr = van.doors[k]; if (was > lim && van.hp <= lim && dr && dr.on) dropDoor(dr); }
      cur.el.dmg.classList.toggle('low', van.hp < 0.3);
    }
    function dropDoor(dr) {
      dr.on = false; const g = dr.g; scene.attach(g); const p = at(van.d), sp = van.v * 0.4;
      debris.push({ g, vx: p.tx * sp + p.nx * dr.s * 3, vz: p.tz * sp + p.nz * dr.s * 3, vy: 4, w: (Math.random() - 0.5) * 9, rest: false });
      radio(RADIO_EV.door[0], 3); snd('vn-crash', 'thud', 0.6);
    }
    function crash(kind, hard) {
      hurt(DMG[kind] != null ? DMG[kind] * (hard ? 1 : 0.35) : 0.05);
      shake = Math.max(shake, hard ? 0.7 : 0.35); van.shakeT = T + 0.4; const dr = who('steer')[0];
      if (dr && hard) { dr.crashes++; dr.pts = Math.max(0, dr.pts - 1); dr.clean = 0; }
      if (hard) { reactAll('panic', 0.6); camKick = Math.max(camKick, 0.6); }
      snd(hard ? 'vn-crash' : 'vn-scrape', 'thud', hard ? 0.8 : 0.4); for (const c of M) if (hard) ctx.vibrate(c.seat, 80);
      if (hard) { const w = worldOf(van.d + VL / 2, van.lat); puff(w.x, w.z, 0.8); }
    }
    // a van is busted: its crew is out. When nobody is left racing, the chase is over. The cops box it in first,
    // and a bag with a bribe in it buys the crew back out (hard: no bribe)
    function bust(hard) {
      if (phase !== 'drive' || cur.out || cur.box) return; const k = cur;
      if (!hard && loot >= 50000) { k.bribe = Math.min(loot, BRIBE); k.box = T + BOX; k.boxMin = T + Math.min(BOX, 1.8); heat = 1; dye = null; k.boxes = (k.boxes || 0) + 1; snd('vn-bust', 'buzz', 0.6); reactAll('panic', 1);
        for (const c of M) { say(c, 'STUCK: TAP TO PAY FASTER'); ctx.vibrate(c.seat, 300); }
        call(`${k.short} VAN IS STUCK`, `they pay the cops ${money(k.bribe)} to get out`, 1.6); radio(`WE HAVE THE ${k.short} VAN. THEY ARE OFFERING US MONEY. WE ARE LISTENING.`, 4); return; }
      k.out = 'busted'; k.bustT = T; heat = 1; dye = null;
      for (const c of M) { c.ch.st.move = 'cheer'; ctx.screen(c.seat, { kind: 'wait', title: 'BUSTED', body: RACE ? 'The cops caught you. Your van is out.' : 'The cops caught you.' }); ctx.vibrate(c.seat, 400); }
      snd('vn-bust', 'buzz', 0.9); crewHud();
      if (racing().length) { ctx.banner(`${k.short} VAN BUSTED`, 'the other van drives on', 1.6); radio(`${k.short} VAN IN CUSTODY. ONE MORE TO GO.`, 4); pop(`${k.short} VAN IS OUT!`, '#ff5a4a'); return; }
      phase = 'busted'; bustT = T; pt = ctx.test ? 1.5 : 7.5; noSigns(); rollCredits();
      ctx.banner('BUSTED', RACE ? 'both vans are out' : 'the cops got you', Math.min(pt, 1.8)); radio('SUSPECTS IN CUSTODY. ALSO A LOT OF LOOSE MONEY.', 5);
    }
    const BOX = ctx.test ? 2 : 6; // seconds in the box; every tap from the crew takes a bit off
    // the bribe is paid: the cops count it, the van goes
    function unbox(k) {
      use(k); k.box = 0; loot = Math.max(0, loot - k.bribe); heat = 0.3; van.v = 4;
      for (const c of cops) if (c.on && c.tk === k) { c.stop = 2.5; c.why = 'cash'; c.spin = (Math.random() < 0.5 ? -1 : 1) * 1.5; }
      const w = worldOf(van.d - VL, van.lat); burst(w.x, w.z, 14); call('BRIBED OUT', tag(`${money(k.bribe)} lighter`), 1.2); ctx.sfx('ding', 0.5);
      for (const c of M) { c.msg = ''; ctx.vibrate(c.seat, 120); }
    }
    // a van reaches the end of a leg: the next leg starts for everyone (it keeps a lead of up to 30 units), or, at the end of the last, it is on the boat
    function endLeg() {
      const k = cur, o = racing().filter(x => x !== k);
      if (legI + 1 < NLEGS) { const gap = o.length ? Math.max(0, Math.min(30, van.d - Math.max(...o.map(x => x.van.d)))) : 0; if (RACE && o.length) pop(`${k.short} VAN FIRST!`, k.col); startLeg(legI + 1, { k, gap }); return; }
      phase = 'escape'; pt = ctx.test ? 1.8 : 9; escaped = true; winner = k; k.out = 'home'; dye = null; noSigns();
      for (const x of o) x.out = 'missed';
      if (leg.id === 'docks' && boat) { const p = at(END); const deck = 0.45, tA = (6.5 + Math.sqrt(6.5 * 6.5 + 28 * (0.9 - deck))) / 14, D = END + 17.2 - van.d; // (tA in the air, then a stop at 30 a second)
        van.fly = { p, s: van.d - END, lat: van.lat, v: 30 * (Math.sqrt(tA * tA + D / 15) - tA), y: 0.9, vy: 6.5, deck, sail: 0, t: 0, landed: false }; van.beams.visible = false; burst(p.x, p.z, 12); }
      ctx.banner(RACE ? `${k.short} VAN GETS THE BOAT` : 'THEY GOT AWAY', `with ${money(loot)}`, Math.min(pt, 2)); snd('vn-win', 'ding', 0.9); radio(RACE && o.length ? 'ONE VAN GOT ON A BOAT. THE OTHER ONE IS JUST SITTING THERE.' : 'WE LOST THEM. THEY TOOK A BOAT. WHO HAS A BOAT', 5);
      for (const c of M) { c.ch.st.move = 'cheer'; ctx.screen(c.seat, { kind: 'wait', title: 'WE GOT AWAY', body: `${money(loot)} in the bag.` }); }
      for (const x of o) for (const c of x.M) { c.ch.st.move = 'panic'; ctx.screen(c.seat, { kind: 'wait', title: 'MISSED THE BOAT', body: `The ${k.short.toLowerCase()} van got there first.` }); ctx.vibrate(c.seat, 300); }
      crewHud(); rollCredits();
    }
    // the end credits (they got away) or the mugshots (they did not), over the last few seconds
    const billOf = c => { let best = null, bv = 0; for (const [k, t, f] of BILLING) { const v = k === 'checks' ? c[k] * 2 : k === 'bikes' || k === 'dyes' ? c[k] * 1.5 : k === 'miles' ? c[k] / 6 : k === 'crashes' ? c[k] * 0.8 : c[k]; if (v > bv) { bv = v; best = [t, f(c)]; } } return best || ['THE PASSENGER', 'along for the ride']; };
    function chargesOf(c) {
      const k = [['checks', c.checks], ['crashes', c.crashes], ['stops', c.stops], ['honks', c.honks], ['thrown', c.thrown / WAD], ['miles', c.miles / 4]].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => CHARGES[x[0]]);
      const none = CHARGES.none; while (k.length < 2) k.push(none[(c.i + k.length) % none.length]); return k.slice(0, 2);
    }
    function rollCredits() {
      sync(); const won = !!winner, row = (c, ok) => { const nm = esc(c.seat.name); if (ok) { const [t, s2] = billOf(c); return `<div class="row" style="--pc:${ctx.color(c.seat)}"><i>${t}</i><b>${nm}</b><small>${s2}</small></div>`; }
        const [a, b] = chargesOf(c); return `<div class="row" style="--pc:${ctx.color(c.seat)}"><b>${nm}</b><i>CHARGED WITH ${a}</i><small>AND ${b}</small></div>`; };
      let html;
      if (won) { html = `<h4>A NUNCHUCK STUDIOS PICTURE</h4><h3>GETAWAY VAN</h3><h4>STARRING${RACE ? ` ${winner.name}` : ''}</h4>${winner.M.map(c => row(c, true)).join('')}<h4>AND ${money(winner.loot)} IN A BAG</h4>`;
        for (const k of R) if (k !== winner) html += k.out === 'busted' ? `<h4>${k.name}: MUGSHOTS</h4>${k.M.map(c => row(c, false)).join('')}` : `<h4>${k.name}: MISSED THE BOAT</h4>${k.M.map(c => row(c, true)).join('')}`;
        html += `<h4>NO COPS WERE HARMED. SOME WERE BOUGHT.</h4>`; }
      else html = `<h3>BUSTED</h3><h4>MUGSHOTS</h4>${R.map(k => (RACE ? `<h4>${k.name}</h4>` : '') + k.M.map(c => row(c, false)).join('')).join('')}<h4>THE MONEY WAS NEVER FOUND. THE COPS FOUND IT.</h4>`;
      el.roll.innerHTML = html;
      hud.classList.add('end'); el.credits.classList.toggle('bust', !won); el.credits.style.setProperty('--rt', Math.max(1, pt - (won ? 3 : 1.4)).toFixed(1) + 's'); rollAt = T + (ctx.test ? 0.2 : won ? 3 : 1.4); // (the jump onto the boat is seen first)
    }
    // the drinks: the crew on the boat wins and its MVP hands out 3. The crew that missed it drinks 1 each; a busted crew 1 each, its driver 2
    function finish() {
      sync(); const note = c => { const [t, s2] = billOf(c); return `${t[0]}${t.slice(1).toLowerCase()}: ${s2}`; };
      const best = winner ? Math.max(...winner.M.map(c => c.pts)) : 0, mvp = winner ? winner.M.find(c => c.pts === best) : null;
      G.results = C.map(c => { const k = c.crew;
        if (k === winner) return { id: c.seat.uid, take: 0, give: c === mvp ? 3 : 0, win: true, note: c === mvp ? `MVP · ${note(c)}` : note(c) };
        if (k.out === 'missed') return { id: c.seat.uid, take: 1, give: 0, win: false, note: `Missed the boat · ${note(c)}` };
        const dr = c.job === 'steer'; return { id: c.seat.uid, take: dr ? 2 : 1, give: 0, win: false, note: dr ? 'Was driving' : note(c) }; });
      G.headline = winner ? (RACE ? `${winner.name} got the boat with ${money(winner.loot)}` : `Got away with ${money(winner.loot)}`) + (mvp ? ` · MVP ${mvp.seat.name}` : '') : RACE ? 'Both vans busted' : `Busted on ${leg.name.toLowerCase()}`;
      G.done = true;
    }

    // ----- the bots (and phones that fell asleep) -----
    function botSteer(dt) {
      let best = van.lat, bs = -1e9; const opts = [...leg.lanes, van.lat];
      for (const e of evs) if (e.k === 'block' && !e.hit && e.d - van.d > 0 && e.d - van.d < 60) opts.push(e.gapLat);
      for (const e of evs) if (e.k === 'spikes' && !e.hit && e.d - van.d > 0 && e.d - van.d < 50) opts.push(e.a < -0.5 ? leg.hw * 0.55 : -leg.hw * 0.55);
      if (crates.some(k => k.on && !k['hit' + cur.i])) opts.push(-leg.hw + VW / 2 + 0.2, leg.hw - VW / 2 - 0.2);
      for (const l of opts) { let sc = -Math.abs(l - van.lat) * 0.3; for (const t of traffic) { const a = t.d - van.d; if (a > -2 && a < 30 && Math.abs(t.lat - l) < 2.4) sc -= (34 - a) * (t.wreck ? 2 : 1); } for (const c of cops) if (c.on && Math.abs(c.d - van.d) < 4 && Math.abs(c.lat - l) < 2.3) sc -= 6;
        for (const o of R) if (o !== cur && !o.out) { const a = o.van.d - van.d; if (a > -4 && a < 20 && Math.abs(o.van.lat - l) < 2.6) sc -= (24 - a) * 0.8; } // the other van
        // the road's own trouble: the roadblock's gap, the strip's clear half, where a crate is coming down
        for (const e of evs) { const a = e.d - van.d; if (a < -2 || a > 60 || e.hit) continue; if (e.k === 'block' && Math.abs(l - e.gapLat) > e.gh - VW / 2 - 0.2) sc -= 90 - a; if (e.k === 'spikes' && l + VW / 2 + 0.3 > e.a && l - VW / 2 - 0.3 < e.b) sc -= 70 - a; }
        for (const k of crates) { const a = k.d - van.d; if (k.on && !k['hit' + cur.i] && a > -4 && a < 45 && Math.abs(k.lat - l) < (2.4 + VW) / 2 + 0.4) sc -= 80 - a; }
        if (sc > bs) { bs = sc; best = l; } }
      const k = kAt(van.d + van.v * 0.3), comp = throwOf(van.v, k) / (GRIP * leg.side);
      return Math.max(-1, Math.min(1, (best - van.lat) * 0.7 - van.lv * 0.08 + comp));
    }
    const wantSlow = () => { const lim = nextLimit(van.d, 10 + van.v * 1.3); const dist = Math.max(0, lim.d - van.d); return van.v > lim.v + 0.5 && van.v * van.v - lim.v * lim.v > 2 * 20 * dist * 0.8; };
    const lifts = () => { const lim = nextLimit(van.d, 8 + van.v * 1.6); return van.v > lim.v - 1; };
    const bikeNear = () => cops.some(c => c.on && c.kind === 'bike' && c.stop <= 0 && Math.abs(c.d - van.d) < 8 && Math.abs(c.lat - van.lat) < 4.2);
    function botCash(c) { if (dye && dye.t < (ctx.test ? 98.4 : 3.6) && T > c.cd) return Math.random() - 0.5; let tgt = null; for (const k of cops) if (k.on && k.stop <= 0 && k.kind !== 'swat' && van.d - k.d > 3 && van.d - k.d < 16 && !piles.some(p => p.on && p.d > k.d && p.d - k.d < 14 && Math.abs(p.lat - k.lat) < 2)) { if (!tgt || k.d > tgt.d) tgt = k; }
      if (!tgt || T < c.cd + 0.6 + Math.random() * 1.5 || T < (cur.cashT || 0)) return null; cur.cashT = T + 0.5; /* one bag at a time between the bots, and only for a cop with no money already in front of him */ return Math.max(-1, Math.min(1, (tgt.lat - van.lat) / 3)); }

    // a tap that comes a moment too early (the horn or the arm is still busy) is kept, not lost
    const tapped = (c, k) => { if (k.pressed(0)) c.tapT = T + 0.45; return c.tapT > T; };
    // with the stick at rest the money goes in front of the nearest cop behind; the stick aims it anywhere else
    const autoAim = () => { let b = null; for (const p of cops) if (p.on && p.stop <= 0 && van.d - p.d > 2 && van.d - p.d < 30 && (!b || p.d > b.d)) b = p; return b ? Math.max(-1, Math.min(1, (b.lat - van.lat) / 3)) : 0; };
    function stepVan(dt) { for (const k of R) { use(k); stepOne(dt, k); } }
    function stepOne(dt, K) {
      const live = phase === 'drive' && !K.out && !K.box, ctl = c => ctx.ctl(c.seat);
      // read every job
      let steer = 0, gas = !has('gas'), brake = false;
      for (const c of M) {
        const k = ctl(c), bot = awake(c); c.ch.st.move = c.job === 'steer' || c.job === 'gas' || c.job === 'brake' ? 'drive' : 'stand';
        if (c.job === 'steer') {
          steer = bot ? botSteer(dt) : k.x; c.steer = steer;
          if (has('brake')) { if (live && (bot ? (traffic.some(t => t.d - van.d > 2 && t.d - van.d < 18 && Math.abs(t.lat - van.lat) < 2.2) && T > honkT + 0.8 && Math.random() < dt * 3) : tapped(c, k)) && T > honkT) { c.tapT = 0; honk(c); } }
          else if (bot ? wantSlow() : k.down(0)) brake = true;
        } else if (c.job === 'gas') { const on = bot ? !lifts() : k.down(0); gas = on; if (on) flash(c, 120); }
        else if (c.job === 'brake') { if (bot && cops.some(p => p.on && p.kind !== 'swat' && p.stop <= 0 && van.d - p.d > 2.6 && van.d - p.d < 5 && Math.abs(p.lat - van.lat) < 1.6) && Math.random() < dt * 1.5) c.stomp = T + 0.35;
          const on = bot ? (wantSlow() || T < (c.stomp || 0)) : k.down(0); if (on) { brake = true; flash(c, 120); c.braking = true; } else c.braking = false; }
        else if (c.job === 'horn') { if (live && T > honkT && (bot ? (traffic.some(t => !t.wreck && t.d - van.d > 4 && t.d - van.d < 26 && Math.abs(t.lat - van.lat) < 2.4) || bikeNear()) && Math.random() < dt * 4 : tapped(c, k))) { c.tapT = 0; honk(c); } }
        else if (c.job === 'cash') {
          if (bot) { const a = botCash(c); if (a != null && live) { c.aim = a; throwCash(c); } }
          else { c.aim = Math.abs(k.x) > 0.25 ? k.x : autoAim(); if (live && tapped(c, k) && T > c.cd) { c.tapT = 0; throwCash(c); } }
        }
      }
      if (K.box) for (const c of M) if (awake(c) ? Math.random() < dt * 0.8 : ctl(c).pressed(0)) { K.box = Math.max(K.boxMin, K.box - 0.3); flash(c, 140); c.swing = 0.01; if (!awake(c)) snd('vn-cash', 'click', 0.4); }
      if (!live) { steer = 0; gas = false; brake = phase !== 'title' && K.out !== 'home'; if (K.box) van.lv *= 1 - Math.min(1, dt * 4); }
      if (!has('brake') && brake) { const dr = who('steer')[0]; if (dr) dr.braking = true; } else { const dr = who('steer')[0]; if (dr && !has('brake')) dr.braking = false; }
      K.gas = gas; K.brake = brake;
      // speed: the gas pulls toward top speed, the brake stops hard, nothing coasts down
      // a beaten-up van is slower, and a blown tyre pulls to one side and costs top speed
      // the van behind rides the other's slipstream: up to a fifth more top speed, 30 units back
      const ahead = RACE ? Math.max(0, ...racing().map(o => o.van.d - van.d)) : 0; K.slip = live ? Math.min(0.2, ahead / 150) : 0;
      const top = leg.vmax * (0.78 + 0.22 * van.hp) * (van.flat > 0 ? 0.82 : 1) * (1 + K.slip);
      if (van.flat > 0 && live) { van.flat -= dt; steer = Math.max(-1, Math.min(1, steer + van.flatDir * 0.35)); if (Math.random() < dt * 14 && van.v > 3) { const w = worldOf(van.d - 1.45, van.lat + van.flatDir * VW / 2, 0); spark(w.x, 0.15, w.z, 2, 3); } if (van.flat <= 0) radio('THEY ARE BACK ON FOUR WHEELS. HOW.', 2.5); }
      if (brake) van.v = Math.max(0, van.v - 24 * dt); else if (gas) van.v += 15 * (1 - van.v / top) * dt; else van.v = Math.max(0, van.v - 3.5 * dt);
      if (van.v > top + 0.5) van.v -= 6 * dt;
      // sideways: the wheel sets a slide, the bend throws you outward (v² k)
      const k = kAt(van.d), air = van.y > 0.05;
      // The wheel alone never throws the van at a wall: near the edge it eases off (a bend taken too fast, a shove or a crash still does).
      // It also stops sliding sooner than it starts, so a dodge ends where the thumb lets go. `side`: how fast it moves over on this road.
      let to = steer * leg.side; const room = leg.hw - VW / 2 - Math.abs(van.lat); if (to * van.lat > 0) to *= Math.max(0, Math.min(1, room / 1.3));
      const grip = GRIP * (air ? 0.2 : Math.abs(to) < Math.abs(van.lv) || to * van.lv < 0 ? 1.7 : 1);
      van.lv += ((to - van.lv) * grip - (air ? 0 : throwOf(van.v, k))) * dt;
      van.d += van.v * dt; van.lat += van.lv * dt;
      if (live && van.v > 8 && (Math.abs(k) * van.v * van.v * DRIFT > HOLD * 0.8 || (brake && van.v > 15)) && Math.random() < dt * 12) { const sd = Math.random() < 0.5 ? 1 : -1, w = worldOf(van.d - 1.45, van.lat + sd * (VW / 2 - 0.1), 0); puff(w.x, w.z, 0.32, 0xcfc8c0, 0.3); }
      const lim = leg.hw - VW / 2;
      if (Math.abs(van.lat) > lim) { const sg = Math.sign(van.lat); van.lat = sg * lim; if (van.lv * sg > 0) { const hard = Math.abs(van.lv) > 4.5; if (Math.abs(van.lv) > 1.5 && T > (van.wallT || 0)) { crash('wall', hard); van.wallT = T + 0.5; if (hard) { van.v *= 0.55; radio(['SUSPECTS HAVE HIT A WALL. KEEP UP.', 'THEY ARE SCRAPING THE WALL. WHAT A VAN.'][Math.floor(Math.random() * 2)]); } } van.lv = -van.lv * 0.3; van.v *= 1 - dt * 0.8; } if (van.v > 5 && Math.random() < dt * 20) { const w = worldOf(van.d, van.lat + sg * VW / 2, 0); spark(w.x, 0.6, w.z, 2, 3); } }
      // the clean driving bonus: the driver and the gas, every 8 seconds without a hard crash
      if (live) for (const c of M) if (c.job === 'steer' || c.job === 'gas') { c.miles += van.v * dt / 160; if ((c.clean += dt) >= 8) { c.clean = 0; c.pts++; } }
    }

    function stepTraffic(dt) {
      if (phase !== 'drive' && phase !== 'title') return;
      const ld = lead().van.d, bk = tail().van.d, far = traffic.reduce((m, t) => Math.max(m, t.d), ld); if (phase === 'drive' && far < ld + 150) spawnCar(ld + 150 + rnd() * leg.gap);
      for (let i = traffic.length - 1; i >= 0; i--) { const t = traffic[i]; if (t.d < bk - 40 || t.d > END - 6) traffic.splice(i, 1); }
      if (phase !== 'drive') return;
      for (const t of traffic) {
        if (t.wreck > 0) { t.wreck = Math.max(0.1, t.wreck - dt); t.v = Math.max(0, t.v - 14 * dt); t.lat += (t.want - t.lat) * Math.min(1, dt * 2.6); t.spin *= 1 - dt * 2; t.yaw += t.spin * dt; t.d += t.v * dt; if (t.y || t.vy) { t.vy -= 16 * dt; t.y += t.vy * dt; t.roll += t.rv * dt; if (t.y <= 0) { t.y = 0; if (t.vy < -4) { t.vy *= -0.3; t.rv *= 0.4; const w = worldOf(t.d, t.lat); spark(w.x, 0.2, w.z, 5, 5); } else { t.vy = 0; t.rv = 0; t.roll = Math.round(t.roll / PI) * PI; } } } continue; }
        let tv = leg.tv[0] + (leg.tv[1] - leg.tv[0]) * 0.6 * (t.slowT > 0 ? 0.6 : 1); if (t.slowT > 0) t.slowT -= dt; if (t.rush > 0) { t.rush -= dt; tv += 9; }
        // a roadblock ahead: into the gap, one at a time. A container on the road, or on its way down: round it, or wait
        const bl = blockAhead(t.d, 50); if (bl) { t.want = bl.gapLat; if (Math.abs(t.lat - bl.gapLat) > 0.8 && bl.d - t.d > 0 && bl.d - t.d < 9) tv = 0; }
        for (const k of crates) if (k.on) { const a = k.d - t.d; if (a < -3 || a > 26 || Math.abs(k.lat - t.lat) > 2.5) continue; if (!bl) t.want = k.lat > 0 ? -leg.hw + 1.2 : leg.hw - 1.2; if (a > 0 && a < 8) tv = 0; if (k.st === 2 && Math.abs(a) < 4.4 && Math.abs(k.lat - t.lat) < 1.9) wreckCar(t, t.lat >= k.lat ? 1 : -1); }
        for (const o of traffic) if (o !== t && !o.wreck && o.d > t.d && o.d - t.d < 9 && (Math.abs(o.lat - t.lat) < 2 || Math.abs(o.want - t.want) < 1)) tv = Math.min(tv, o.v - (o.d - t.d < 6 ? 3 : 0.5));
        t.v += (Math.max(0, tv) - t.v) * Math.min(1, dt * 2); t.v = Math.min(t.v, vlimK(kAt(t.d)) * 0.8); t.d += t.v * dt;
        t.lat += (t.want - t.lat) * Math.min(1, dt * 2.2); t.yaw = (t.want - t.lat) * 0.12;
        if (Math.abs(t.want - t.lat) < 0.05 && t.slowT <= 0 && !bl && Math.random() < dt * 0.05) { const to = leg.lanes[Math.floor(Math.random() * leg.lanes.length)]; if (laneFree(t, to)) t.want = to; }
        for (const K of racing()) { use(K);
        // a near miss at speed
        if (!t.near && !t.hit && van.v > 11 && Math.abs(t.d - van.d) < 1.2 && Math.abs(t.lat - van.lat) < 2.9 && !contact(van, t)) { t.near = 1; pop(['CLOSE ONE!', 'WHOA!', 'INCHES!', 'NOT TODAY!'][Math.floor(Math.random() * 4)], undefined, K); ctx.tone({ type: 'sawtooth', f0: 300, f1: 120, dur: 0.25, vol: 0.025 }); camKick = Math.max(camKick, 0.3); }
        // the van runs into it
        if (van.y < 0.4 && contact(van, t)) {
          const ahead = t.d > van.d; wreckCar(t, t.lat >= van.lat ? 1 : -1); t.hit = T; t.spin = (Math.random() < 0.5 ? -1 : 1) * 5; t.vy = 2 + van.v * 0.25; t.y = 0.01; t.rv = (t.lat >= van.lat ? -1 : 1) * (2 + van.v * 0.15); reactAll('panic', 0.6); t.v = ahead ? van.v * 0.8 + 3 : t.v * 0.4;
          van.v *= ahead ? 0.45 : 0.85; van.lv += (van.lat >= t.lat ? 1 : -1) * 4; crash('car', true); radio(['SUSPECTS HIT A CIVILIAN. THE CIVILIAN IS ANGRY.', 'THAT WAS A NICE CAR. WAS.'][Math.floor(Math.random() * 2)]);
          const w = worldOf(t.d, t.lat); puff(w.x, w.z, 1);
        } }
      }
      // the instanced cars
      const counts = {}; for (const ty in inst) counts[ty] = 0;
      for (const t of traffic) { const im = inst[t.ty]; if (!im || counts[t.ty] >= TMAX || t.d < bk - 16) continue; const p = at(t.d); _o.position.set(p.x + p.nx * t.lat, t.y, p.z + p.nz * t.lat); _o.rotation.set(t.roll, -Math.atan2(p.tz, p.tx) - t.yaw, 0, 'YXZ'); _o.scale.setScalar(1); _o.updateMatrix(); im.setMatrixAt(counts[t.ty]++, _o.matrix); }
      for (const ty in inst) { inst[ty].count = counts[ty]; inst[ty].instanceMatrix.needsUpdate = true; }
    }

    function stepCops(dt) {
      let near = 1e9;
      // a busted van's cops box it in for a few seconds, then go after the van still out there
      for (const c of cops) if (c.on && c.tk && c.tk.out === 'busted' && T > c.tk.bustT + 3 && racing().length && phase === 'drive') { const o = racing()[0]; Object.assign(c, { tk: o, d: Math.min(c.d, o.van.d - 40), stop: 0, tilt: 0, yaw: 0, spin: 0, entered: false }); }
      for (const crew of R) { use(crew); near = Math.min(near, copsOf(crew, dt)); }
      if (phase === 'drive' && near < 30 && T > sirenT) { sirenT = T + 1.1; ctx.tone({ type: 'sine', f0: 620, f1: 980, dur: 0.5, vol: 0.025 }); ctx.tone({ type: 'sine', f0: 980, f1: 620, dur: 0.5, vol: 0.025, at: 0.5 }); }
      G.near = near;
    }
    function copsOf(crew, dt) {
      const live = phase === 'drive' && !crew.out && !crew.box; let touching = 0, near = 1e9; crew.bumper = null;
      const mine = cops.filter(c => c.on && c.tk === crew);
      for (const c of mine) {
        const gap = van.d - c.d, K = c.K;
        if (crew.out === 'busted' || crew.box) { // they box the van in: one behind, one each side, one in front
          const slot = [[-(VL + c.len) / 2 - 0.4, 0], [0, 2.4], [0, -2.4], [(VL + c.len) / 2 + 0.6, 0.3], [-(VL + c.len) / 2 - 6, 1.5], [-12, -1.5], [-16, 0]][mine.indexOf(c)] || [-20, 0];
          c.d += (van.d + slot[0] - c.d) * Math.min(1, dt * 2.5); c.lat += (van.lat + slot[1] - c.lat) * Math.min(1, dt * 2.5); c.lat = Math.max(-leg.hw + c.wid / 2, Math.min(leg.hw - c.wid / 2, c.lat)); c.v = 0; c.yaw *= 1 - dt * 3; c.tilt = 0;
        } else if (live) {
          if (!c.entered && gap < 40) { c.entered = true; if (c.kind === 'bike') radio(RADIO_EV.bike[Math.floor(Math.random() * 2)], 3); if (c.kind === 'swat') { radio(RADIO_EV.swat[Math.floor(Math.random() * 2)], 3); call('SWAT TRUCK', 'cash barely slows it', 1.4); } }
          if (c.stop > 0) { c.stop -= dt; c.v = Math.max(c.why === 'cash' ? 1 : 0, c.v - 22 * dt); c.spin *= 1 - dt * 1.5; c.yaw += c.spin * dt; if (c.stop <= 0) { c.yaw = 0; c.spin = 0; c.tilt = 0; } }
          else {
            // catch up fast from far away, then sit on the bumper (a car), come alongside (a bike) or shove (the truck)
            // the truck hangs back, then rams: a lunge every few seconds
            if (c.kind === 'swat' && T > (c.ramT || 0)) { c.ram = !c.ram; c.ramT = T + (c.ram ? 1.4 : 3.5 + Math.random() * 2.5); if (c.ram && gap < 18) radio('RAM THEM.', 1.5); }
            const hold = c.kind === 'bike' ? (c.side > 0 ? 0.3 : -0.5) : c.kind === 'swat' ? (c.ram ? 3.6 : 9) : c.i % 2 ? 2.8 : 3.6;
            let want = gap > 26 ? leg.vmax * K.top : van.v + Math.max(-4, Math.min(8, (gap - hold) * 0.9));
            want = Math.min(want, vlimK(kAt(c.d + c.v * 0.6)) * (c.kind === 'bike' ? 1.1 : 1.02), leg.vmax * K.top); if (gap < -3) want = Math.min(want, van.v - 3);
            c.v += (want - c.v) * Math.min(1, dt * 2.4);
            // where to be: on the van's line, beside it, or swerving for cash, traffic, a roadblock's gap
            let tl = van.lat + (c.kind === 'bike' ? c.side * 2.3 : gap < 6 ? c.side * (c.i < 2 || c.kind === 'swat' ? 0 : 2.2) : 0);
            if (c.kind !== 'swat') for (const p of piles) if (p.on && T > p.land && p.d - c.d > 0 && p.d - c.d < 14 && Math.abs(p.lat - c.lat) < 3.5) { tl = p.lat; break; }
            for (const t of traffic) if (!t.wreck && t.d - c.d > 0 && t.d - c.d < 9 && Math.abs(t.lat - tl) < 2.1) tl = t.lat + (tl > t.lat ? 2.6 : -2.6);
            for (const e of evs) if (e.k === 'block' && !e.hit && e.d - c.d > 0 && e.d - c.d < 18) tl = e.gapLat;
            tl = Math.max(-leg.hw + c.wid / 2 + 0.1, Math.min(leg.hw - c.wid / 2 - 0.1, tl)); c.lv += ((tl - c.lat) * 3 - c.lv) * Math.min(1, dt * 5);
          }
          c.d += c.v * dt; c.lat += c.lv * dt; c.lat = Math.max(-leg.hw + c.wid / 2, Math.min(leg.hw - c.wid / 2, c.lat));
          // round the other van, never through it; and two cops in one spot: one drops back
          for (const o of R) if (o !== crew && !o.out) { const dl = c.lat - o.van.lat, w = (VW + c.wid) / 2; if (Math.abs(c.d - o.van.d) < (VL + c.len) / 2 - 0.2 && Math.abs(dl) < w) { const edge = leg.hw - c.wid / 2, to = o.van.lat + (dl >= 0 ? w : -w); if (Math.abs(to) <= edge) c.lat = to; else if (c.d < o.van.d) { c.d = o.van.d - (VL + c.len) / 2; c.v = Math.min(c.v, o.van.v); } else c.lat = o.van.lat - Math.sign(dl || 1) * w; } }
          for (const o of cops) if (o.on && o.i < c.i && Math.abs(o.d - c.d) < (o.len + c.len) / 2 - 0.3 && Math.abs(o.lat - c.lat) < (o.wid + c.wid) / 2 - 0.1) { if (o.d >= c.d) c.d -= 7 * dt; else c.d += 5 * dt; c.lat += (c.lat >= o.lat ? 1 : -1) * 2 * dt; }
          // money on the road (blue money: the dye pack)
          for (const p of piles) if (p.on && T > p.land && Math.abs(p.d - c.d) < 2.4 && Math.abs(p.lat - c.lat) < 1.6 && c.stop <= 0) {
            p.on = false; const w = worldOf(p.d, p.lat);
            if (p.blue) { c.stop = 3.2; c.why = 'dye'; c.spin = 3; for (let q = 0; q < 3; q++) puff(w.x + (Math.random() - 0.5) * 2, w.z + (Math.random() - 0.5) * 2, 1.4, 0x2a5ff0); radio('UNIT IS BLUE. REPEAT. THE UNIT IS BLUE.', 2.5); }
            else { c.stop = K.cash; c.why = 'cash'; c.spin = (Math.random() < 0.5 ? -1 : 1) * (c.kind === 'swat' ? 0.3 : 1.5); burst(w.x, w.z, 10); radio(RADIO[2 + Math.floor(Math.random() * 2)], 2.5); }
            if (p.by) { p.by.stops++; p.by.pts++; flash(p.by, 400); } ctx.tone({ type: 'triangle', f0: 900, f1: 1400, dur: 0.18, vol: 0.06 });
          }
          // traffic in the way (the truck shoves it aside), crates on the road
          for (const t of traffic) if (c.stop <= 0 && !t.wreck && contact(c, t, (c.len + CARL) / 2 - 0.2, (c.wid + CARW) / 2 - 0.1)) {
            wreckCar(t, t.lat >= c.lat ? 1 : -1); t.spin = -3; const w = worldOf(c.d, c.lat); puff(w.x, w.z, 0.9);
            if (c.kind === 'swat') { t.v = c.v + 2; } else if (c.kind === 'bike') wipeOut(c, 'crash'); else { c.stop = 1.6; c.why = 'crash'; c.spin = 4; c.v *= 0.3; }
          }
          for (const k of crates) if (k.on && k.st === 2 && c.stop <= 0 && Math.abs(k.d - c.d) < (5.6 + c.len) / 2 && Math.abs(k.lat - c.lat) < (2.4 + c.wid) / 2) { if (c.kind === 'bike') wipeOut(c, 'crash'); else { c.stop = 2; c.why = 'crash'; c.spin = 4; c.v = 0; } }
          // the van
          if (contact(c, van, (VL + c.len) / 2 + 0.5, (VW + c.wid) / 2 + 0.3)) {
            if (c.stop <= 0) touching += K.heat;
            const dl = c.lat - van.lat, dd = c.d - van.d;
            if (Math.abs(dd) < (VL + c.len) / 2 - 1.6) { const sd = dl >= 0 ? 1 : -1; c.lat = van.lat + sd * (VW + c.wid) / 2;
              // a biker the van leans into goes down; a car shoves; the truck shoves hard
              if (c.kind === 'bike' && van.lv * sd > 2.5 && c.stop <= 0) { wipeOut(c, 'shove'); const dr = who('steer')[0]; if (dr) { dr.bikes++; dr.pts += 2; } call('SHOVED OFF', dr ? dr.seat.name : '', 1); }
              else if (T > c.hitT) { c.hitT = T + 0.8; van.lv -= sd * (c.kind === 'swat' ? 5 : c.kind === 'bike' ? 1 : 3.2); heat += 0.04 * K.heat; shake = Math.max(shake, c.kind === 'swat' ? 0.5 : 0.3); snd('vn-scrape', 'thud', 0.4); if (c.kind === 'swat') hurt(DMG.swat); const w = worldOf(van.d, van.lat + sd * VW / 2); spark(w.x, 0.8, w.z, 6); } }
            else if (dd < 0) { c.d = van.d - (VL + c.len) / 2; c.v = Math.min(c.v, van.v);
              // a brake check: the van stops dead in front of him and he eats the back doors (the truck just bounces off)
              const braker = has('brake') ? M.find(x => x.job === 'brake' && x.braking) : M.find(x => x.job === 'steer' && x.braking);
              if (braker && van.v > 4 && T > (c.checkT || 0)) {
                c.checkT = T + 1;
                if (c.kind === 'swat') { van.v += 4; shake = Math.max(shake, 0.6); hurt(DMG.swat); snd('vn-crash', 'thud', 0.7); call('IT BOUNCED OFF', 'the truck is too big', 1); }
                else { c.stop = 3; c.why = 'check'; c.spin = (Math.random() < 0.5 ? -1 : 1) * 6; c.v = 0; c.d -= 1.5; heat = Math.max(0, heat - 0.08); braker.checks++; braker.pts += 2; flash(braker, 500); reactAll('cheer', 1.2); c.vy = 4.5; c.pitch = 0.5; shake = Math.max(shake, 0.5); snd('vn-crash', 'thud', 0.7); call('BRAKE CHECK', braker.seat.name, 1); const w = worldOf(c.d + 2, c.lat); puff(w.x, w.z, 0.8); if (c.kind === 'bike') c.tilt = 1; }
              }
              else if (T > c.hitT) { c.hitT = T + 0.9; van.v += c.kind === 'swat' ? 3 : 1.2; shake = Math.max(shake, 0.25); }
            }
          }
          if (c.stop <= 0 && gap > 2.6 && gap < (VL + c.len) / 2 + 2.2 && Math.abs(c.lat - van.lat) < 1.8) crew.bumper = c;
          if (gap > 70) { c.d = van.d - 45; c.stop = 0; c.tilt = 0; c.yaw = 0; } // never too far behind: the next car takes over
        }
        if (c.stop <= 0 || (c.why !== 'cash' && c.why !== 'dye')) near = Math.min(near, Math.abs(gap));
        if (c.vy || c.y) { c.vy = (c.vy || 0) - 16 * dt; c.y = Math.max(0, (c.y || 0) + c.vy * dt); if (c.y === 0) c.vy = 0; } c.pitch = (c.pitch || 0) * (1 - Math.min(1, dt * 3));
        const p = at(c.d); c.root.position.set(p.x + p.nx * c.lat, c.y || 0, p.z + p.nz * c.lat); c.root.rotation.set(c.kind === 'bike' ? c.tilt * 1.4 * (c.spin >= 0 ? 1 : -1) - c.lv * 0.05 : 0, -Math.atan2(p.tz, p.tx) - c.yaw - Math.atan2(c.lv, Math.max(4, c.v)) * 0.8, c.kind === 'bike' ? 0 : -c.pitch, 'YXZ');
        const blink = Math.floor(T * 7 + c.i) % 2 === 0; c.r.visible = blink; c.b.visible = !blink;
      }
      crew.touching = touching; { const big = mine.some(c => c.kind === 'swat' && van.d - c.d > 0 && van.d - c.d < 15); crew.lift = (crew.lift || 0) + ((big ? 1 : 0) - (crew.lift || 0)) * Math.min(1, dt * 2.5); } // (the truck is as tall as the view: the camera climbs to see over it)
      if (live) { heat += touching * (RACE ? 0.045 : 0.07) * dt; heat = Math.max(0, heat - (touching || (heli.lit && heli.tk === crew) ? 0 : 0.035) * dt); if (heat >= 1) bust(); }
      return near;
    }

    // ----- the road's own set pieces, the helicopter, the cranes, the dye pack -----
    function stepEvents(dt) {
      // the things in the road meet each van still racing; the first van through a roadblock knocks it flying, the first on a strip uses it up
      for (const crew of R) { use(crew); crewEvents(dt, crew); }
      const L0 = lead(); use(L0); const live = phase === 'drive';
      for (const e of evs) {
        if (e.fly) { e.fly.vy -= 14 * dt; e.g.position.y = Math.max(-3, e.g.position.y + e.fly.vy * dt); const p = at(e.d); e.g.position.x += p.tx * e.fly.vx * dt; e.g.position.z += p.tz * e.fly.vx * dt; e.g.rotation.z += e.fly.w * dt; e.fly.vx *= 1 - dt; if (e.g.position.y <= -3) e.fly = null; }
        if (e.k === 'spikes' && !e.hit && live) for (const c of cops) if (c.on && c.stop <= 0 && Math.abs(e.d - c.d) < c.len / 2 && c.lat + c.wid / 2 > e.a && c.lat - c.wid / 2 < e.b) { e.hit = true; if (c.kind === 'bike') wipeOut(c, 'spikes'); else { c.stop = 3; c.why = 'spikes'; c.spin = 4; } radio('WE HIT OUR OWN SPIKES. WE HIT OUR OWN SPIKES.', 3); break; }
      }
      // the helicopter: arrives a fifth of the way down the highway, finds the van in front, keeps it lit; heat builds in the light
      if (heli.on) {
        const show = van.d > END * 0.18 && phase !== 'title'; heli.g.visible = show;
        if (show) {
          if (!heli.tk || (heli.tk.out && racing().length)) heli.tk = L0;
          if (!heli.seen) { heli.seen = true; heli.lock = true; radio(RADIO_EV.chopper[Math.floor(Math.random() * 2)], 3); ctx.banner('HELICOPTER', RACE ? 'it follows the first van. hide under a bridge' : 'its light fills your heat. hide under a bridge', 1.8); }
          if (heli.lost > 0 && (heli.lost -= dt) <= 0) { heli.lock = true; heli.tk = L0; radio(RACE ? `SKY ONE HAS THE ${L0.short} VAN.` : 'SKY ONE HAS THEM AGAIN.', 2.5); }
          use(heli.tk);
          const ahead = 26 + Math.sin(T * 0.4) * 4, p = at(Math.min(S.length * SEG - 1, van.d + ahead)), side = Math.sin(T * 0.27) * 6;
          const tx = p.x + p.nx * side, tz = p.z + p.nz * side; heli.x += (tx - heli.x) * Math.min(1, dt * 1.2); heli.z += (tz - heli.z) * Math.min(1, dt * 1.2); if (!heli.x) { heli.x = tx; heli.z = tz; }
          heli.g.position.set(heli.x, 9.5 + Math.sin(T * 0.9) * 0.6, heli.z); heli.g.rotation.y = -Math.atan2(p.tz, p.tx) + PI; heli.g.rotation.z = 0.12; heli.rotor.rotation.y += dt * 30;
          const vp = van.root.position, lit = heli.lock && live && !heli.tk.out; heli.cone.visible = heli.pool.visible = lit; heli.lit = lit;
          if (lit) { const dx = vp.x - heli.x, dz = vp.z - heli.z, h = heli.g.position.y - 0.3, len = Math.hypot(dx, h, dz); heli.cone.position.copy(heli.g.position); heli.cone.position.y -= 0.6; heli.cone.scale.set(1, len, 1); heli.cone.lookAt(vp.x, 0, vp.z); heli.cone.rotateX(-PI / 2); heli.pool.position.set(vp.x, 0.06, vp.z); heat += 0.008 * dt; }
          use(L0);
        }
      }
      // the cranes: a container every few seconds just ahead of the van in front; the red ring says where
      if (leg.id === 'docks' && live && van.d > 40 && van.d < END - 50 && (crateT -= dt) <= 0) {
        const k = crates.find(k => !k.on); crateT = (RACE ? 4 : 5) + rnd() * 3.5;
        if (k) { const d = van.d + 26 + van.v * 1.6, lat = (rnd() * 2 - 1) * (leg.hw - 1.4); Object.assign(k, { on: true, st: 1, t: 0, d, lat, y: 16, hit: false, hit0: false, hit1: false, bz0: false, bz1: false }); k.ring.visible = true; place(k.ring, d, lat, 0.07); k.ring.rotation.set(0, 0, 0); k.g.visible = false; if (rnd() < 0.4) radio(RADIO_EV.crane[Math.floor(Math.random() * 2)], 2.5); }
      }
      const bk = tail().van.d;
      for (const k of crates) {
        if (!k.on) continue; k.t += dt;
        if (k.st === 1) { const f = Math.min(1, k.t / 1.8); k.ring.scale.setScalar(0.6 + f * 0.6); k.ring.material.opacity = 0.5 + Math.sin(T * 20) * 0.3;
          if (k.t > 1.2) { k.g.visible = true; k.y = Math.max(0, 16 * (1 - (k.t - 1.2) / 0.6)); place(k.g, k.d, k.lat, k.y); k.g.rotation.y += 0.15; }
          if (k.t >= 1.8) { k.st = 2; k.ring.visible = false; place(k.g, k.d, k.lat, 0); k.g.rotation.y += 0.15; const w = worldOf(k.d, k.lat); puff(w.x, w.z, 1.5); shake = Math.max(shake, 0.4); snd('vn-crash', 'thud', 0.5); } }
        if (k.st === 2 && k.d < bk - 40) { k.on = false; k.hit = false; k.g.visible = false; }
      }
      // the dye pack box on the TV: whichever van has one hissing
      sync(); const dk = R.find(k => k.dye && !k.out); el.dyebox.classList.toggle('on', !!dk);
      if (dk) { half(el.dyebox, dk); el.dyeT.textContent = Math.max(0, Math.ceil(dk.dye.t)); const t = RACE ? `${dk.short} VAN CASH CREW: THROW IT OUT` : 'CASH CREW: THROW IT OUT'; if (el.dyeS.textContent !== t) el.dyeS.textContent = t; }
      if (dyeSplat && T > dyeSplat) { dyeSplat = 0; el.dye.classList.remove('on'); }
      // the warning signs over the road
      if (phase === 'drive') { if (split) for (const k of R) sign(k.i, k.out ? null : k.warn, k); else { sign(0, L0.out ? null : L0.warn, null); sign(1, null); } }
    }
    // what is in the road for one van (its numbers are loaded: van, heat, loot, dye)
    function crewEvents(dt, crew) {
      const live = phase === 'drive' && !crew.out && !crew.box; let warn = null;
      for (const e of evs) {
        const ahead = e.d - van.d;
        if (e.k === 'block' && !e.hit) {
          if (live && ahead > 0 && ahead < 70) { warn = { t: 'ROADBLOCK', s: `GO ${e.gapLat < -0.5 ? 'LEFT' : e.gapLat > 0.5 ? 'RIGHT' : 'MIDDLE'}`, e }; if (!e.warned) { e.warned = true; radio(RADIO_EV.block[Math.floor(Math.random() * 2)], 3); } }
          if (live && Math.abs(ahead) < VL / 2 + 0.6 && Math.abs(van.lat - e.gapLat) > e.gh - VW / 2 + 0.25) {
            e.hit = true; van.v *= 0.35; heat += 0.12; crash('block', true); call('THROUGH THE ROADBLOCK', tag('that hurt'), 1.4); e.fly = { vy: 6, vx: van.v * 0.4 + 6, w: (Math.random() - 0.5) * 3 };
            const w = worldOf(e.d, van.lat); puff(w.x, w.z, 1.4); spark(w.x, 1, w.z, 14, 8); radio('THEY WENT THROUGH IT. THEY WENT RIGHT THROUGH IT.', 3);
          } else if (live && ahead < -VL && !e['passed' + crew.i]) { e['passed' + crew.i] = true; const dr = who('steer')[0]; if (dr) dr.pts += 2; call('THROUGH THE GAP', dr ? tag(dr.seat.name) : '', 1); }
        }
        if (e.k === 'spikes' && !e.hit) {
          if (live && ahead > 0 && ahead < 55 && !warn) warn = { t: 'SPIKES', s: `STAY ${e.a < -0.5 ? 'RIGHT' : 'LEFT'}`, e };
          if (live && !e.warned && ahead < 55) { e.warned = true; radio(RADIO_EV.spikes[Math.floor(Math.random() * 2)], 3); }
          if (live && Math.abs(ahead) < VL / 2 && van.lat + VW / 2 > e.a && van.lat - VW / 2 < e.b) {
            e.hit = true; van.flat = 9; van.flatDir = van.lat > (e.a + e.b) / 2 ? 1 : -1; shake = Math.max(shake, 0.5); snd('vn-crash', 'thud', 0.6); call('FLAT TIRE', tag('it pulls to one side'), 1.4); radio('STRIP GOT ONE OF THEIR TYRES. ONE.', 3);
            const w = worldOf(van.d, van.lat); spark(w.x, 0.4, w.z, 12, 6);
          }
        }
        if (e.k === 'over' && live && Math.abs(ahead) < 4.5 && heli.lock && heli.tk === crew) { heli.lock = false; heli.lost = 7; radio(RADIO_EV.lost[Math.floor(Math.random() * 2)], 3); call('LOST THE HELICOPTER', 'under the bridge', 1.2); }
      }
      for (const k of crates) {
        if (!k.on) continue;
        if (k.st === 1 && live && !warn && k.d - van.d > 0) warn = { t: 'CRATE FALLING', s: `${k.lat < -0.5 ? 'ON THE LEFT' : k.lat > 0.5 ? 'ON THE RIGHT' : 'IN THE MIDDLE'}`, e: k };
        if (k.st === 2 && live && !k['hit' + crew.i] && Math.abs(k.d - van.d) < (5.6 + VL) / 2 && Math.abs(k.lat - van.lat) < (2.4 + VW) / 2) { k['hit' + crew.i] = true; k.hit = true; van.v *= 0.3; van.lv += (van.lat >= k.lat ? 1 : -1) * 5; crash('crate', true); call('CONTAINER', RACE ? `${crew.short} VAN · ow` : 'ow', 1); }
      }
      // the dye pack: once a leg, some way in, a bag starts hissing. A cash thrower has five seconds to throw it out.
      if (live && !dyeDone && !dye && van.d > END * dyeAt && has('cash')) { dye = { t: ctx.test ? 99 : 5 }; el.dyebox.classList.add('on'); for (const c of who('cash')) ctx.vibrate(c.seat, 250); snd('vn-scrape', 'buzz', 0.5); }
      if (dye && live) { dye.t -= dt; el.dyeT.textContent = Math.max(0, Math.ceil(dye.t)); if (dye.t <= 0) { dye = null; dyeDone = true; el.dyebox.classList.remove('on'); loot = Math.max(0, loot - 100000); el.dye.classList.add('on'); dyeSplat = T + 1.2; call('DYE PACK', tag('$100,000 ruined'), 1.6); radio(RADIO_EV.dye[Math.floor(Math.random() * 2)], 3); snd('vn-crash', 'thud', 0.6); for (const c of M) c.ch.st.move = 'panic'; } }
      crew.warn = warn;
    }

    // ----- the two vans meet: side by side they trade paint, nose to tail the front one can brake-check the other -----
    function rivalBehind() { for (const o of racing()) if (o !== cur) { const g = van.d - o.van.d; if (g > 2 && g < VL + 4 && Math.abs(o.van.lat - van.lat) < VW) return o; } return null; }
    let rivT = 0;
    function stepRivals() {
      if (phase !== 'drive') return; const vs = racing(); if (vs.length < 2) return;
      const [a, b] = vs, A = a.van, B = b.van, dd = A.d - B.d, dl = A.lat - B.lat;
      if (Math.abs(dd) > VL - 0.1 || Math.abs(dl) > VW - 0.05) return;
      if (Math.abs(dd) < VL - 1.4) { // side by side
        const sd = dl >= 0 ? 1 : -1, push = (VW - 0.05 - Math.abs(dl)) / 2; A.lat += sd * push; B.lat -= sd * push;
        const close = (B.lv - A.lv) * sd; // how fast they came together
        if (close > 0) { const hit = B.lv * sd > A.lv * -sd ? b : a, vic = hit === a ? b : a, dir = vic === a ? sd : -sd;
          A.lv = (A.lv + B.lv) / 2; B.lv = A.lv; vic.van.lv += dir * Math.min(5, 1 + close * 0.6); hit.van.lv -= dir * 0.8;
          if (close > 2.2 && T > rivT) { rivT = T + 0.7; use(vic); hurt(0.035); shake = Math.max(shake, 0.4); reactAll('panic', 0.5); snd('vn-scrape', 'thud', 0.5);
            use(hit); const dr = who('steer')[0]; if (dr) { dr.pts++; dr.rams = (dr.rams || 0) + 1; } pop('TRADING PAINT!', hit.col);
            const w = worldOf((A.d + B.d) / 2, (A.lat + B.lat) / 2, 0); spark(w.x, 0.8, w.z, 8, 5); } }
      } else { // nose to tail
        const fr = dd > 0 ? a : b, re = fr === a ? b : a, F = fr.van, Rv = re.van; Rv.d = F.d - VL + 0.1;
        use(fr); const braker = has('brake') ? M.find(x => x.job === 'brake' && x.braking) : M.find(x => x.job === 'steer' && x.braking);
        if (braker && Rv.v > 4 && Rv.v > F.v + 1 && T > rivT) { rivT = T + 1.2; braker.checks++; braker.pts += 2; flash(braker, 500); reactAll('cheer', 1.2); call('BRAKE CHECK', `${braker.seat.name} got the ${re.short.toLowerCase()} van`, 1.2, fr);
          use(re); Rv.v *= 0.4; crash('car', true); }
        else { const vm = (F.v + Rv.v) / 2; if (Rv.v > F.v) { F.v = vm + 0.6; Rv.v = vm - 0.6; } }
      }
    }

    // ----- live hints on each phone, for its own job (sent only when they change) -----
    function hints(dt) {
      if ((hintT -= dt) > 0 || phase !== 'drive') return; hintT = 0.25;
      for (const crew of racing()) { if (crew.box) continue; use(crew);
      const w = crew.warn, lim = nextLimit(van.d, 10 + van.v * 1.3), bend = van.v > lim.v + 1 && lim.d - van.d < 45, bn = bikeNear(), b = crew.bumper, rv = rivalBehind();
      for (const c of M) {
        if (c.seat.bot) continue; let m = '', buzz = false;
        if (c.job === 'steer') { m = w ? `${w.t}: ${w.s}` : van.flat > 0 ? `FLAT TIRE: STEER ${van.flatDir > 0 ? 'LEFT' : 'RIGHT'}` : heli.lock && heli.g.visible && heli.tk === crew ? 'HELICOPTER: FIND A BRIDGE' : bend && !has('brake') ? 'TURN AHEAD: HOLD BRAKE' : IDLE.steer; buzz = !!w && !w.e['bz' + crew.i]; if (w) w.e['bz' + crew.i] = true; }
        else if (c.job === 'gas') m = bend ? 'TURN AHEAD: LET GO' : IDLE.gas;
        else if (c.job === 'brake') { m = rv ? 'VAN BEHIND YOU: BRAKE!' : b && b.kind !== 'swat' ? 'COP BEHIND YOU: BRAKE!' : bend ? 'TURN AHEAD: BRAKE' : b ? 'TRUCK BEHIND: DON\'T BRAKE' : IDLE.brake; buzz = !!rv || (!!b && b.kind !== 'swat'); }
        else if (c.job === 'horn') { m = bn ? 'BIKER NEXT TO YOU: HONK!' : traffic.some(t => !t.wreck && t.d - van.d > 4 && t.d - van.d < 26 && Math.abs(t.lat - van.lat) < 2.4) ? 'CAR AHEAD: HONK!' : IDLE.horn; buzz = bn; }
        else if (dye) { m = `DYE PACK! THROW IT! ${Math.max(0, Math.ceil(dye.t))}`; buzz = true; }
        else { let k = null; for (const p of cops) if (p.on && p.stop <= 0 && van.d - p.d > 2 && van.d - p.d < 24 && (!k || p.d > k.d)) k = p; m = k ? `COP ON THE ${k.lat < van.lat - 0.8 ? 'LEFT' : k.lat > van.lat + 0.8 ? 'RIGHT' : 'MIDDLE'}: THROW` : IDLE.cash; }
        if (m !== c.msg) say(c, m);
        if (buzz && T > c.buzzT) { c.buzzT = T + 1.4; ctx.vibrate(c.seat, 90); }
      } }
    }

    // a spot over the road, `lat` off its middle: the mean of three, so the turn into a bend comes on softly
    const camP = new THREE.Vector3(), A1 = { x: 0, z: 0 }, A2 = { x: 0, z: 0 };
    const onRoad = (d, lat, out) => { out.x = out.z = 0; for (let k = -1; k <= 1; k++) { const q = d + k * 5, p = at(Math.max(0, q)), u = Math.min(0, q); out.x += (p.x + p.tx * u + p.nx * lat) / 3; out.z += (p.z + p.tz * u + p.nz * lat) / 3; } };
    G.update = dt => {
      T += dt; pt -= dt;
      if (phase === 'title' && pt <= 0) { phase = 'drive'; el.card.classList.remove('on'); if (legI === 0) ctx.banner('GO GO GO', RACE ? 'first van to the boat' : '', 0.9); ctx.sfx('ding'); }
      if ((phase === 'busted' || phase === 'escape') && pt <= 0) { finish(); return; }
      if (phase === 'drive') legT += dt;
      stepVan(dt); stepRivals(); stepTraffic(dt); stepCops(dt); stepEvents(dt); hints(dt);
      if (phase === 'drive') { for (const k of R) if (k.box && T > k.box && !k.out) unbox(k); const L0 = lead(); if (!L0.out && L0.van.d >= END) { use(L0); endLeg(); } }
      // piles and bills
      const bk = tail().van.d;
      let pc = 0; for (const p of piles) { if (p.on && (T - p.t > 12 || p.d < bk - 70)) p.on = false; if (!p.on || T < p.land) continue; const w = worldOf(p.d, p.lat, 0.12); _o.position.set(w.x, 0.12, w.z); _o.rotation.set(0, -Math.atan2(w.p.tz, w.p.tx) + p.t, 0); _o.scale.setScalar(1); _o.updateMatrix(); pileIM.setColorAt(pc, p.blue ? BLUE : GREEN); pileIM.setMatrixAt(pc++, _o.matrix); }
      pileIM.count = pc; pileIM.instanceMatrix.needsUpdate = true; if (pileIM.instanceColor) pileIM.instanceColor.needsUpdate = true;
      let bc = 0; for (const b of bills) { if (!b.on) continue; b.t += dt; if (b.t > b.life) { b.on = false; continue; } b.vy -= 12 * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; b.r += b.w * dt; _o.position.set(b.x, b.y, b.z); _o.rotation.set(Math.sin(b.r) * 0.8, b.r, Math.cos(b.r * 1.3) * 0.6); _o.scale.setScalar(1); _o.updateMatrix(); billIM.setMatrixAt(bc++, _o.matrix); }
      billIM.count = bc; billIM.instanceMatrix.needsUpdate = true;
      let sc = 0; for (const p of sparks) { if (!p.on) continue; p.t += dt; if (p.t > p.life) { p.on = false; continue; } p.vy -= 18 * dt; p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt; _o.position.set(p.x, p.y, p.z); _o.rotation.set(0, Math.atan2(-p.vz, p.vx), Math.atan2(p.vy, Math.hypot(p.vx, p.vz))); _o.scale.setScalar(1 - p.t / p.life * 0.6); _o.updateMatrix(); sparkIM.setMatrixAt(sc++, _o.matrix); }
      sparkIM.count = sc; sparkIM.instanceMatrix.needsUpdate = true;
      for (let q = debris.length - 1; q >= 0; q--) { const b = debris[q], g = b.g; if (!b.rest) { b.vy -= 14 * dt; g.position.x += b.vx * dt; g.position.z += b.vz * dt; g.position.y += b.vy * dt; g.rotation.x += b.w * dt; g.rotation.z += b.w * 0.6 * dt; b.vx *= 1 - dt * 0.8; b.vz *= 1 - dt * 0.8; if (g.position.y <= 0.05 && b.vy < 0) { g.position.y = 0.05; if (b.vy < -3) { b.vy *= -0.3; b.w *= 0.5; const w = g.position; spark(w.x, 0.1, w.z, 3, 3); } else { b.rest = true; g.rotation.x = PI / 2 * Math.sign(g.rotation.x || 1); g.rotation.z = 0; } } }
        const vp = camera.position; if (Math.hypot(g.position.x - vp.x, g.position.z - vp.z) > 100) { scene.remove(g); g.traverse(o => o.isMesh && o.geometry.dispose()); debris.splice(q, 1); } }
      if (alarm) { alarm.visible = Math.floor(T * 6) % 2 === 0; if (opening && phase === 'title' && T % 0.5 < dt) ctx.tone({ type: 'square', f0: 1250, f1: 1180, dur: 0.18, vol: 0.02 }); }
      if (opening && phase === 'title' && !cardSwap && pt < pt0 * 0.48) { cardSwap = true; el.card.querySelector('small').textContent = PARTS[legI]; el.card.querySelector('h2').textContent = leg.name; el.card.classList.remove('on'); void el.card.offsetWidth; el.card.classList.add('on'); }
      if (rollAt && T > rollAt) { rollAt = 0; el.credits.classList.add('on'); }
      for (let i = 0; i < puffs.length; i++) { const p = puffs[i]; if (p.t < 0.9) { p.t += dt; const k = p.t / 0.9; smoke.set(i, p.x, p.y + k * 1.5, p.z, (0.6 + k * 2) * p.s, null, p.t >= 0.9 ? 0 : 0.9 * (1 - k)); } } smoke.flush();
      // each van in the world, its crew, its board on the HUD
      for (const K of R) { use(K); drawVan(K, dt); }
      blobs();
      const L0 = lead(); use(L0);
      if (RACE) { const ml = Math.max(...R.map(k => k.van.d)); for (const k of R) { const e = k.el; if (e.mark) { const f = Math.max(0, Math.min(1, k.van.d / END)).toFixed(3); if (f !== e.markF) { e.markF = f; e.mark.style.left = `${(f * 100).toFixed(1)}%`; } e.mark.classList.toggle('out', !!k.out && k !== winner); } e.side.classList.toggle('lead', !k.out && k.van.d === ml && racing().length > 1); } }
      else el.prog.style.transform = `scaleX(${Math.max(0, Math.min(1, van.d / END)).toFixed(3)})`;
      { const fast = k => { if (phase !== 'drive' || k.out || k.box) return false; const w = warns.find(w => k.van.d > w.d0 && k.van.d < w.d1); return !!w && k.van.v > w.v + 0.8; };
        el.slows.forEach((e, i) => { const on = split ? fast(R[i]) : i === 0 && R.some(fast); if (on !== e._on) { e._on = on; e.classList.toggle('on', on); } if (on) half(e, R[i]); }); }
      if (T > radioT) el.radio.classList.remove('on');
      const sv = phase === 'drive' && G.near < 40 ? Math.min(0.55, (40 - G.near) / 40 * 0.6) : 0; const sOp = sv.toFixed(2), sb = sv > 0 && Math.floor(T * 4) % 2 === 0; if (sOp !== el.sirenO) { el.sirenO = sOp; el.siren.style.opacity = sOp; } if (sb !== el.sirenB) { el.sirenB = sb; el.siren.classList.toggle('b', sb); }
      if (phase === 'drive' && Math.random() < dt * 0.05) radio(RADIO[Math.floor(Math.random() * RADIO.length)]);
      if (phase === 'drive' && van.d > END * 0.86 && van.last !== legI) { van.last = legI; pop(legI === NLEGS - 1 ? (RACE && racing().length > 1 ? `${L0.short} VAN SEES THE BOAT!` : 'THE BOAT! GO GO GO!') : 'ALMOST THERE!', '#F2B33D'); camKick = Math.max(camKick, 0.5); }
      // the chase camera drives on the road itself, behind and above, so no building ever stands between it and the vans in a bend.
      // With two vans it frames both, pulling back as they spread out; under a bridge it ducks
      const fvs = racing().length ? racing() : winner ? [winner] : R.filter(k => k.out === 'busted').slice(0, 1), F = fvs.length ? fvs : [L0];
      const vp = camP.set(0, 0, 0); for (const k of F) vp.add(k.van.root.position); vp.multiplyScalar(1 / F.length);
      const fd = F.reduce((a, k) => a + k.van.d, 0) / F.length, spread = Math.min(34, Math.max(...F.map(k => k.van.d)) - Math.min(...F.map(k => k.van.d)) + Math.abs(Math.max(...F.map(k => k.van.lat)) - Math.min(...F.map(k => k.van.lat))) * 0.5);
      const wp = at(fd), ta = Math.atan2(wp.tz, wp.tx); if (!camInit) { camA = ta; camInit = true; } let da = ta - camA; da = Math.atan2(Math.sin(da), Math.cos(da)); camA += da * Math.min(1, dt * 2.6);
      const fv0 = L0.van, fx = Math.cos(camA), fz = Math.sin(camA), back = 9.6 + Math.min(2.4, fv0.v * 0.07) + spread * 0.36; shake = Math.max(0, shake - dt * 1.6);
      // during the title card the camera cranes from in front of the van (the bank beside it, on the first night) over the crew to the chase spot
      const tf = phase === 'title' ? Math.max(0, pt) / pt0 : 0, e = tf * tf * (3 - 2 * tf), nx = -fz, nz = fx;
      const al = opening ? -back + (back + 15) * e : -back - 3 * e, sl = opening ? 2.6 * e : 3 * e, cy = (fv0.fly ? 7 : 6.2) + spread * 0.12 + (opening ? -3 * e + Math.sin(PI * e) * 3.5 : -1.2 * e);
      const la = 9 * (1 - e) + (opening ? Math.sin(PI * e) * 12 : 0), side = opening ? -3.5 * e : 0;
      const dv = F.map(k => k.van.d), gap = Math.max(...dv) - Math.min(...dv), cd = Math.max(Math.min(...dv), Math.max(...dv) - 30) - 10.4 - Math.min(2.4, fv0.v * 0.07); // behind the last van
      // two vans a street apart: a view each, their own side of the screen (under their own money), until they are bumper to bumper again
      { const on = phase === 'drive' && F.length === 2 && !F.some(k => k.van.fly) && (split ? gap > 13 : gap > 22); if (on !== split) { split = on; for (const ty in inst) inst[ty].castShadow = !on && sun.castShadow; for (const c of C) { c.casts ||= (() => { const l = []; c.ch.root.traverse(o => o.isMesh && o.castShadow && l.push(o)); return l; })(); for (const o of c.casts) o.castShadow = !on; } if (on) for (const k of R) { k.M.forEach((c, i) => { _o.position.set(c.sx, 0.88, c.sz); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); k.dolls.setMatrixAt(i, _o.matrix); }); k.dolls.instanceMatrix.needsUpdate = true; } el.split.classList.toggle('on', on); for (const v of views) v.init = false; } if (split) for (const v of views) stepView(v, dt); }
      { const u = F.reduce((a, k) => Math.max(a, k.lift || 0), 0); lift += (u - lift) * Math.min(1, dt * 3); }
      let cx = vp.x + fx * al + nx * sl, cz = vp.z + fz * al + nz * sl, ax = vp.x + fx * la + nx * side, az = vp.z + fz * la + nz * side, ch = cy + lift * 2.6;
      if (!fv0.fly) { const w = 1 - Math.min(1, e * 5), q = w * w * (3 - 2 * w), lat = F.reduce((a, k) => a + k.van.lat, 0) / F.length; onRoad(cd, lat * 0.55, A1); onRoad(cd + 19 + spread * 0.5, lat * 0.35, A2); cx += (A1.x - cx) * q; cz += (A1.z - cz) * q; ax += (A2.x - ax) * q; az += (A2.z - az) * q;
        for (const ev of evs) if (ev.k === 'over') { const o = Math.abs(cd - ev.d); if (o < 24) { const u = Math.max(0, Math.min(1, (24 - o) / 15)); ch += (Math.min(ch, 4.7) - ch) * u * u * (3 - 2 * u); } } }
      if (fv0.fly) { const f = fv0.fly, u = Math.min(1, f.t / 4.5), q = u * u * (3 - 2 * u), a = camA + PI - q * 2.15, d = 10.5 + q * 11.5, o = f.off || 0, mx = f.p.x + f.p.tx * (17 + o), mz = f.p.z + f.p.tz * (17 + o), g = Math.min(1, f.t / 1.2);
        ax += (mx - ax) * g; az += (mz - az) * g; cx += (mx + Math.cos(a) * d - cx) * g; cz += (mz + Math.sin(a) * d - cz) * g; ch = 7 - q * 1.6; }
      camera.position.set(cx + (Math.random() - 0.5) * shake, ch + (Math.random() - 0.5) * shake, cz + (Math.random() - 0.5) * shake);
      camera.lookAt(ax, 0.6 + e * (opening ? 2.2 : 1), az);
      // speed: the lens widens, streaks come in at the edges, the horizon leans into the bends
      camKick = Math.max(0, camKick - dt * 1.8); const sp = phase === 'drive' ? Math.max(0, Math.min(1, fv0.v / leg.vmax)) : 0, fvv = 56 + sp * sp * 12 + camKick * 7;
      if (Math.abs(fvv - fov) > 0.05) { fov += (fvv - fov) * Math.min(1, dt * 4); camera.fov = fov; camera.updateProjectionMatrix(); }
      if (phase !== 'title') camera.rotateZ(-(fv0.sway || 0) * 0.08);
      const so = Math.max(0, (sp - 0.72) / 0.28).toFixed(2); if (so !== el.speedO) { el.speedO = so; el.speed.style.opacity = so; }
      lit.set(vp.x + fx * 6, 0, vp.z + fz * 6);
    };
    // ----- the picture: the whole road, or a view for each van -----
    let split = false; const lit = new THREE.Vector3(), views = R.map(K => ({ K, cam: new THREE.PerspectiveCamera(66, 0.9, 0.5, 420), at: new THREE.Vector3(), init: false }));
    function stepView(v, dt) {
      const k = v.K.van, back = 9.8 + Math.min(2.2, k.v * 0.07), cd = k.d - back; let y = 6 + (v.K.lift || 0) * 2.6; onRoad(cd, k.lat * 0.6, A1); onRoad(cd + 19, k.lat * 0.35, A2);
      for (const ev of evs) if (ev.k === 'over') { const o = Math.abs(cd - ev.d); if (o < 24) { const u = Math.max(0, Math.min(1, (24 - o) / 15)); y += (Math.min(y, 4.7) - y) * u * u * (3 - 2 * u); } }
      const q = v.init ? Math.min(1, dt * 14) : 1; v.init = true; v.cam.position.set(A1.x + (Math.random() - 0.5) * shake, y + (Math.random() - 0.5) * shake, A1.z + (Math.random() - 0.5) * shake);
      v.at.x += (A2.x - v.at.x) * q; v.at.z += (A2.z - v.at.z) * q; v.at.y = 0.6; v.cam.lookAt(v.at); v.cam.rotateZ(-(k.sway || 0) * 0.08);
      const f = 64 + Math.max(0, Math.min(1, k.v / leg.vmax)) ** 2 * 9; if (Math.abs(f - v.cam.fov) > 0.05) { v.cam.fov = f; v.cam.updateProjectionMatrix(); }
    }
    const drawFrom = (r, cam, x, z) => { sky.position.copy(cam.position); ground.position.x = cam.position.x; ground.position.z = cam.position.z; sun.position.set(x - 16, 28, z + 12); sun.target.position.set(x, 0, z); r.clear(); r.render(scene, cam); };
    function drawWorld(r) {
      const ac = r.autoClear, ar = r.info.autoReset; r.autoClear = false; r.info.autoReset = false;
      if (!split) drawFrom(r, camera, lit.x, lit.z);
      else {
        const W = innerWidth, H = innerHeight, half = Math.floor(W / 2); r.setScissorTest(true);
        for (const v of views) { const x = v.K.i ? half : 0, w = v.K.i ? W - half : half, p = v.K.van.root.position; if (Math.abs(v.cam.aspect - w / H) > 1e-3) { v.cam.aspect = w / H; v.cam.updateProjectionMatrix(); } r.setViewport(x, 0, w, H); r.setScissor(x, 0, w, H); const o = views[1 - v.K.i], far = Math.abs(o.K.van.d - v.K.van.d) > 17; if (far) { for (const m of o.K.M) m.ch.root.visible = false; o.K.dolls.visible = true; } drawFrom(r, v.cam, p.x, p.z); if (far) { for (const m of o.K.M) m.ch.root.visible = true; o.K.dolls.visible = false; } }
        r.setScissorTest(false); r.setViewport(0, 0, W, H);
      }
      r.autoClear = ac; r.info.autoReset = ar;
    }
    stage.onAfterRender = r => drawWorld(r);
    // a van's board on the HUD: only what changed is written
    function board(K) {
      const e = K.el, hpS = van.hp.toFixed(2); if (hpS !== e.hpS) { e.hpS = hpS; e.dmgB.style.transform = `scaleX(${hpS})`; }
      const paid = K.box ? K.bribe * Math.max(0, Math.min(1, 1 - (K.box - T) / BOX)) : 0, tl = money(Math.round((loot - paid) / 1000) * 1000); if (tl !== e.tl) { e.tl = tl; e.takeB.textContent = tl; } // boxed in, the bribe is counted out bill by bill
      const hs = Math.min(1, heat).toFixed(2); if (hs !== e.hs) { e.hs = hs; e.heatB.style.transform = `scaleX(${hs})`; }
      const hot = !K.out && (K.touching > 0 || heat > 0.7); if (hot !== e.hot) { e.hot = hot; e.heat.classList.toggle('hot', hot); }
      const mph = String(K.out ? 0 : Math.round(van.v * MPH)); if (mph !== e.mphS) { e.mphS = mph; e.mph.textContent = mph; }
      const sl = K.slip > 0.05 && phase === 'drive' && !K.out; if (sl !== e.slipOn) { e.slipOn = sl; e.slip.classList.toggle('on', sl); }
      const st = K.out || (K.box ? 'box' : ''); if (st !== e.st) { e.st = st; e.side.dataset.out = st; }
      for (const c of M) { const on = T < (c.flashT || 0); if (on !== c.cardOn && c.card) { c.cardOn = on; c.card.classList.toggle('on', on); } }
    }
    // one van: its damage, where it is, its crew at work, its board on the HUD (its numbers are loaded)
    function drawVan(K, dt) {
      board(K);
      if (!van.root.visible) return;
      // the van shows its damage: smoke off the hood below 70%, fire below 25%
      if (phase !== 'title' && van.hp < 0.7 && !van.fly && Math.random() < dt * (van.hp < 0.4 ? 9 : 4)) { const w = worldOf(van.d + VL / 2 - 0.5, van.lat, 0); puff(w.x, w.z, 0.35 + (0.7 - van.hp) * 0.6, van.hp < 0.4 ? 0x2a2420 : 0x8a8580, 1.5); }
      van.flame.visible = van.hp < 0.25; if (van.flame.visible) { van.flame.scale.set(1, 0.8 + Math.random() * 0.6, 1); van.flame.material.color.setHSL(0.06 + Math.random() * 0.05, 1, 0.55); }
      
      van.cash.scale.y = Math.max(0.02, loot / START_LOOT); van.cash.visible = loot > 0;
      const wp = at(van.d);
      if (van.fly) { const f = van.fly, p = f.p; f.t += dt; f.s += f.v * dt; f.lat *= 1 - Math.min(1, dt * 2.5); f.vy -= 14 * dt; f.y += f.vy * dt;
        if (f.y < f.deck && f.vy < 0) { f.y = f.deck; f.vy = 0; f.v = Math.max(0, f.v - 30 * dt); if (!f.landed) { f.landed = true; f.dip = 1; shake = Math.max(shake, 0.6); snd('vn-crash', 'thud', 0.6); const w = { x: p.x + p.tx * f.s, z: p.z + p.tz * f.s }; burst(w.x, w.z, 16); for (const sd of [1, -1]) for (let q = 0; q < 3; q++) puff(w.x + p.nx * sd * 3.6 + p.tx * (q * 4 - 4), w.z + p.nz * sd * 3.6 + p.tz * (q * 4 - 4), 1.2, 0xe8f0ff, 0); } }
        // the boat dips under it, casts off and sails away with everyone cheering
        if (f.landed) { f.sail = Math.min(5, f.sail + dt * 2.2); f.dip = Math.max(0, f.dip - dt * 0.9); f.off = (f.off || 0) + f.sail * dt; if (Math.random() < dt * 9) puff(p.x + p.tx * (8 + f.off) + p.nx * (Math.random() - 0.5) * 5, p.z + p.tz * (8 + f.off) + p.nz * (Math.random() - 0.5) * 5, 0.8, 0xe8f0ff, -0.5); }
        const bob = f.landed ? Math.sin(f.t * 1.7) * 0.07 - Math.sin(f.dip * PI) * 0.45 * f.dip : 0, o = f.off || 0; if (boat) boat.position.set(p.x + p.tx * (18.5 + o), 0.05 + bob, p.z + p.tz * (18.5 + o));
        van.root.position.set(p.x + p.tx * (f.s + o) + p.nx * f.lat, f.y + bob, p.z + p.tz * (f.s + o) + p.nz * f.lat); }
      else van.root.position.set(wp.x + wp.nx * van.lat, (T < van.shakeT ? Math.random() * 0.06 : 0) + Math.abs(Math.sin(T * 17 + K.i)) * 0.025 * Math.min(1, van.v / 10), wp.z + wp.nz * van.lat);
      van.yaw = Math.atan2(van.lv, Math.max(5, van.v)) * 0.8; van.root.rotation.y = -Math.atan2(wp.tz, wp.tx) - van.yaw;
      van.body.rotation.x = Math.max(-0.12, Math.min(0.12, -van.lv * 0.012 - kAt(van.d) * van.v * van.v * 0.0015)); van.body.rotation.z = K.brake && van.v > 2 ? -0.05 : K.gas ? 0.03 : 0;
      // the crew slides to their seats and does their job
      const sway = phase === 'drive' && !K.out ? Math.max(-0.5, Math.min(0.5, kAt(van.d) * van.v * van.v * 0.006 + (van.lv - (van.lvP ?? van.lv)) / Math.max(dt, 1e-3) * 0.012)) : 0; van.lvP = van.lv; van.sway = sway;
      for (const c of M) {
        const r = c.ch.root, sx = c.sx, sz = c.sz; r.position.x += (sx - r.position.x) * Math.min(1, dt * 5); r.position.z += (sz - r.position.z) * Math.min(1, dt * 5); r.position.y = 0.88;
        r.rotation.y = c.sf > 0 ? PI / 2 - (c.job === 'steer' ? (c.steer || 0) * 0.3 : 0) : -PI / 2 + (c.aim || 0) * 0.4;
        if (phase === 'drive' && c.swing > 0) { c.swing += dt * 3; c.ch.st.move = 'swing'; c.ch.st.swingT = Math.min(1, c.swing); if (c.swing >= 1) c.swing = 0; }
        if (K.out === 'missed') c.ch.st.move = 'panic';
        else if (phase === 'busted' || phase === 'escape' || K.out) c.ch.st.move = 'cheer';
        else if (T < c.reactT) c.ch.st.move = c.reactM;
        else if (c.job === 'horn' && T < honkT) c.ch.st.move = 'cheer';
        if (c.job === 'steer') c.ch.st.steer = c.steer || 0;
        const sat = c.ch.st.move === 'drive'; if (sat !== c.sat) { c.sat = sat; for (const l of c.ch.body.children.slice(4, 6)) l.visible = !sat; }
        c.ch.update(T, dt);
        // everyone is thrown about: sideways in the bends and slides, forward under hard braking
        c.ch.body.rotation.z += (-sway * c.sf - c.ch.body.rotation.z) * Math.min(1, dt * 8);
        c.ch.body.rotation.x += (K.brake && van.v > 3 ? 0.35 * c.sf : K.gas && van.v < leg.vmax * 0.6 ? -0.12 * c.sf : 0);
      }
      const bl = K.brake && van.v > 0.5; if (bl !== van.blOn) { van.blOn = bl; van.brakeM.color.set(bl ? 0xff2a2a : 0x4a0d0d); }
      // the story of the chase in one line each: the heat peaks, they shake it
      if (phase === 'drive' && !K.out) {
        if (heat > 0.65 && !van.hot) { van.hot = true; radio(RACE ? `ALL UNITS, CONVERGE ON THE ${K.short} VAN.` : 'ALL UNITS, CONVERGE. CONVERGE ON THE VAN.', 3); pop(RACE ? `${K.short}: THEY'RE ON US!` : 'THEY\'RE ON US!', '#ff5a4a', K); for (const c of M) ctx.vibrate(c.seat, 150); }
        if (heat < 0.08 && van.hot) { van.hot = false; pop(RACE ? `${K.short}: SHOOK EM!` : 'SHOOK EM!', '#7BD389', K); }
      }
    }
    G.dispose = () => {
      dead = true; stage.onAfterRender = () => { }; ctx.renderer.setScissorTest(false); for (const c of C) c.ch.dispose();
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      if (legG) legG.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) { o.material.map && o.material.map.dispose(); o.material.dispose(); } } });
      if (boat) boat.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
      for (const k of R) k.van.body.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); });
      for (const im of Object.values(inst)) im.dispose(); billIM.dispose(); pileIM.dispose(); sparkIM.dispose();
      for (const b of debris) b.g.traverse(o => o.isMesh && o.geometry.dispose());
      for (const k of crates) k.g.traverse(o => o.isMesh && o.userData.baked && o.geometry.dispose());
      heli.g.traverse(o => o.isMesh && o.userData.baked && o.geometry.dispose());
      for (const c of cops) c.root.traverse(o => o.isMesh && o.userData.baked && o.geometry.dispose());
      for (const o of own) o.dispose && o.dispose();
    };
    G.resize = (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); };
    G.onQuality = (lv, Q) => { sun.castShadow = Q.sh; sun.shadow.mapSize.set(Q.map, Q.map); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };
    // test hooks
    // test hooks: `k` is a crew's index (0 the brown van, 1 the green), the brown van when left out
    const crewOf = k => R[k | 0] || R[0];
    G.skipTo = (d, k) => { crewOf(k).van.d = d; };
    G.endLeg = k => { const c = crewOf(k); if (phase === 'drive' && !c.out) { use(c); endLeg(); } };
    G.startDye = k => { const c = crewOf(k); use(c); if (phase === 'drive' && !dye && !c.out) { dye = { t: 99 }; dyeDone = true; } };
    G.bust = (k, hard) => { const c = crewOf(k); use(c); bust(hard); };
    G.hurt = (x, k) => { use(crewOf(k)); hurt(x); };
    G.heli = heli; G.crates = crates;
    G.seen = () => R.filter(K => !K.out).map(K => { const c = split ? views[K.i].cam : camera, w = K.van.root.position; c.updateMatrixWorld(); const v = new THREE.Vector3(w.x, 1, w.z).project(c); return v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95; }); // is each van in its picture?
    G.crew = k => { sync(); const c = crewOf(k); return { name: c.short, out: c.out, box: !!c.box, d: c.van.d, lat: c.van.lat, v: c.van.v, hp: c.van.hp, heat: c.heat, loot: c.loot, dye: !!c.dye, gas: c.gas, brake: c.brake, slip: c.slip, jobs: c.M.map(m => m.job), ids: c.M.map(m => m.i) }; };
    Object.defineProperties(G, { events: { get: () => evs }, dye: { get: () => (sync(), R[0].dye) }, credits: { get: () => el.credits.classList.contains('on') } });
    startLeg(Math.max(0, Math.min(NLEGS - 1, ctx.opt('vanleg', 0))));
    return G;
  },
};
