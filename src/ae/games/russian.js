// ---------- RUSSIAN: a round table in Boris's back room, one big cartoon revolver, one spring-loaded BANG flag ----------
// Turn based, round the table. The player with the gun picks on their phone: PULL, SPIN first (costs a sip) or AIM AT A
// FRIEND (once a game: if it clicks, the gun turns round and they pull again). Everyone else, the ones already on the floor
// too, bets on every pull: BANG pays 3, CLICK pays 1. A BANG knocks you out of your chair. The last one sitting wins.
// The gun is a real six-chamber cylinder: the odds on the TV (bullets / chambers not yet tried since the last spin) are true.
// No physics engine: the chairs tip and the bodies fly on hand-made curves.
import * as THREE from 'three';
import { P, Gp, bake } from '../chars.js';
import { rng } from '../rng.js';
import { glowTex, halos } from '../dress.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, CH = 6, TBL_H = 0.8, SEAT_R = 2.3, SEAT_H = 0.5;
const RED = '#E0313B', CREAM = '#F2E6CF';
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const SAY = {
  open: ['WELCOME TO THE BACK ROOM. SIT. NOBODY LEAVES.', 'ONE GUN. SIX HOLES. GOOD LUCK, FRIENDS.', 'IS ONLY A FLAG. MOSTLY.'],
  turn: n => [`${n}, YOUR TURN. NO PRESSURE.`, `THE GUN GOES TO ${n}.`, `${n}. THE TABLE IS WAITING.`, `${n}, DO NOT CRY ON MY FELT.`],
  spin: n => [`${n} SPINS. COWARD TAX: ONE SIP.`, `SPIN, SPIN. VERY BRAVE. NOT.`, `${n} WANTS NEW ODDS. DRINK.`],
  pull: ['HOLD STILL.', 'EVERYBODY QUIET.', 'NOBODY BREATHE.', 'IS ONLY A FLAG. PROBABLY.'],
  aim: (a, b) => [`${a} POINTS IT AT ${b}. RUDE.`, `${a} CHOSE VIOLENCE.`, `${b}, SAY SOMETHING NICE TO ${a}. QUICK.`],
  click: n => [`CLICK. ${n} LIVES.`, `NOTHING. LUCKY ${n}.`, `${n} IS STILL SITTING.`, `CLICK. ${n} NEEDS NEW PANTS.`],
  steel: n => [`NO SPIN, BAD ODDS. ${n} HAS NERVES OF STEEL.`, `${n} DID NOT EVEN BLINK. +1`],
  bang: n => [`BANG. ${n} IS ON THE FLOOR.`, `${n}: OUT OF THE CHAIR.`, `BANG! GOODBYE ${n}.`, `${n} WILL TELL THIS STORY WRONG FOREVER.`],
  backfire: a => [`CLICK. NOW THE GUN LOOKS AT YOU, ${a}.`, `THE GUN TURNS AROUND. HELLO ${a}.`, `RULES ARE RULES, ${a}. YOUR HEAD NOW.`],
  reload: b => [`RELOAD. ${b} IN THE GUN NOW.`, `MORE FLAGS. ${b} IN THE GUN.`],
  slow: n => [`${n} TOOK TOO LONG. BORIS DECIDES: PULL.`],
  vodka: ['THE VODKA IS GONE. GAME OVER.'],
  win: n => [`${n} OWNS THE ROOM.`, `${n} IS THE LAST ONE SITTING. TERRIFYING.`],
};
const YELL = ['DO IT', 'COWARD', 'TICK TOCK', 'NICE KNOWING YOU', 'I CAN HEAR YOU SWEAT', 'MY GRANDMA IS FASTER', 'BYE BYE', 'SO SCARED', 'PULL IT ALREADY', 'I WANT YOUR CHAIR', 'SAY CHEESE', 'THIS IS THE ONE'];
const odd = p => p >= 1 ? 'CERTAIN' : p <= 0 ? 'NONE' : (() => { for (let d = 1; d <= 6; d++) for (let k = 1; k <= d; k++) if (Math.abs(k / d - p) < 1e-6) return k === 1 ? `1 IN ${d}` : `${k} IN ${d}`; return Math.round(p * 100) + '%'; })();

export default {
  id: 'russian', title: 'RUSSIAN', color: RED, phoneBg: '#170B0B', music: 'russian', musicVol: 0.4,
  tagline: 'One table. One revolver. One flag that says BANG.',
  tags: ['Round the table', 'Last one sitting', 'Bets on every pull'],
  story: 'Boris runs the back room of a bar that does not exist. Tonight the house game is roulette: one big cartoon revolver, six chambers, and somewhere in there a spring-loaded flag that says BANG. It does not hurt. It is just very, very embarrassing. Whoever is still in their chair at the end owns the room.',
  how: ['The gun goes round the table. Your turn: PULL, SPIN first (a sip), or AIM AT A FRIEND (once a game).', 'Click: you score a point. BANG: you are out of your chair and on the floor.', 'Everyone else BETS on every pull, even from the floor. BANG pays 3, CLICK pays 1.', 'Aim at a friend and it clicks? The gun turns round. You pull again.', 'Last one sitting wins.'],
  phone: 'Your turn: PULL, SPIN or AIM.\nNot your turn: bet BANG or CLICK.',
  drinks: 'Knocked out of your chair: 2 (first one out: 3). Every SPIN is a sip. The last one sitting hands out 3, the best bookie hands out 2.',
  wins: 'The last one sitting wins.',

  create(ctx) {
    const { players, hud } = ctx, n = players.length, L = ctx.quality.L();
    const rnd = rng(ctx.opt('seed', (Math.random() * 1e9) | 0));
    const CHOOSE = ctx.opt('rupick', ctx.test ? 8 : 11), MIN_T = ctx.test ? 0.5 : 1.8, ALL_IN = ctx.test ? 0.5 : 1.1, MAX_T = ctx.opt('rusqueeze', ctx.test ? 1.1 : 5.5), FUSE = ctx.test ? 0.35 : 0.6, LIMIT = ctx.opt('rutime', 420);
    const own = [], keep = o => { own.push(o); return o; };
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c0807); scene.fog = new THREE.Fog(0x0c0807, 9, 20);
    const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 60);
    ctx.canvas.style.filter = 'contrast(1.06) saturate(1.05) sepia(.12)';
    if (!ctx.test) for (const [nm, f] of [['ru-click', 'kenney-interface/switch_002.ogg'], ['ru-cock', 'kenney-interface/toggle_002.ogg'], ['ru-spin', 'kenney-interface/scroll_002.ogg'], ['ru-bang', 'kenney-impact/impactPunch_heavy_002.ogg'], ['ru-chair', 'kenney-impact/impactWood_heavy_001.ogg'], ['ru-win', 'kenney-jingles/jingles_SAX07.ogg'], ['ru-bet', 'kenney-interface/tick_002.ogg']]) ctx.sound(nm, f);
    const snd = (nm, alt, g = 1, r = 1) => ctx.sfx(ctx.hasSound(nm) ? nm : alt, g, r);

    // ================= the back room =================
    scene.add(new THREE.HemisphereLight(0xffe2c0, 0x2a1410, 0.75));
    const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
    const lamp = { smoke: [], warm: new THREE.Color(0xffd7a0), hot: new THREE.Color(0xff6a4a) };
    const lampG = new THREE.Group(); lampG.position.set(0, 3.9, 0); scene.add(lampG); // the lamp swings from the ceiling
    const spot = new THREE.SpotLight(0xffd7a0, 70, 14, 1.0, 0.55, 1.15); spot.position.set(0, -0.8, 0); lampG.add(spot);
    const spotT = new THREE.Object3D(); spotT.position.set(0, -4, 0); lampG.add(spotT); spot.target = spotT;
    spot.castShadow = L.sh; spot.shadow.mapSize.set(L.map, L.map); spot.shadow.bias = -0.0006; spot.shadow.camera.near = 0.5; spot.shadow.camera.far = 8;
    {
      const shade = Gp(P(new THREE.CylinderGeometry(0.16, 0.62, 0.42, 20, 1, true), 0x1f3a2c, [0, -0.62, 0]), P(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12), 0x14261d, [0, -0.38, 0]), P(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 6), 0x111111, [0, 0.75, 0]));
      shade.children[0].material = keep(new THREE.MeshStandardMaterial({ color: 0x1f3a2c, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3 })); shade.children[0].userData.keep = true; delete shade.children[0].userData.col;
      bake(shade, [], { shadows: false }); lampG.add(shade); lamp.shade = shade;
      const bulb = new THREE.Mesh(keep(new THREE.SphereGeometry(0.1, 12, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xfff2d0 }))); bulb.position.y = -0.74; lampG.add(bulb); lamp.bulb = bulb;
      // a soft cone of light down to the felt, with dust turning in it
      const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 2.0, 3.0, 28, 1, true)), keep(new THREE.MeshBasicMaterial({ color: 0xffd49a, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false })));
      beam.position.y = -2.3; lampG.add(beam); lamp.beam = beam;
      const N = 90, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = Math.random() * PI * 2, h = Math.random(), r = Math.sqrt(Math.random()) * (0.4 + h * 1.4); pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = -0.9 - h * 2.6; pos[i * 3 + 2] = Math.sin(a) * r; }
      const dg = keep(new THREE.BufferGeometry()); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const dust = new THREE.Points(dg, keep(new THREE.PointsMaterial({ map: glowTex(keep), color: 0xffe6b8, size: 0.04, transparent: true, opacity: 0.55, depthWrite: false }))); lampG.add(dust); lamp.dust = dust;
      const puff = tex(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(200,190,180,.5)'); g.addColorStop(1, 'rgba(200,190,180,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
      const pm = keep(new THREE.SpriteMaterial({ map: puff, transparent: true, opacity: 0.16, depthWrite: false }));
      for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(pm); sp.scale.setScalar(3 + i * 0.5); sp.position.set(-2.4 + i * 2.4, 3.2 + (i % 2) * 0.3, -1.5 + (i % 3)); scene.add(sp); lamp.smoke.push(sp); }
    }
    const LAMPS = [[-4.1, -6.9], [2.3, -6.9], [6.9, -1.6], [6.9, 2], [-6.9, -1.4], [-6.9, 2.2], [-1.9, 9.9], [1.9, 9.9]];
    const back = new THREE.PointLight(0xffa274, 13, 9, 1.3); back.position.set(0, 2.9, -3.2); scene.add(back); // goes round behind the chairs with Boris: it lights him, the wall, and the edge of whoever has the gun
    {
      // brick walls (one box seen from inside; its bottom lies under the planks, or the two flicker through each other) and a plank floor
      const brick = tex(256, 256, (x, w, h) => { x.fillStyle = '#1c0f0c'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) { const o = r % 2 ? 32 : 0, v = 58 + Math.random() * 34 | 0; x.fillStyle = `rgb(${v + 34},${v * 0.55 | 0},${v * 0.42 | 0})`; x.fillRect(c * 64 + o + 2 - (o && c === 3 ? 64 : 0), r * 32 + 2, 60, 28); if (o && c === 3) { x.fillRect(2, r * 32 + 2, 28, 28); x.fillRect(226, r * 32 + 2, 30, 28); } } }, [11, 5]);
      const room = new THREE.Mesh(keep(new THREE.BoxGeometry(14, 6, 17)), keep(new THREE.MeshLambertMaterial({ map: brick, side: THREE.BackSide }))); room.position.set(0, 2.96, 1.5); scene.add(room);
      const planks = tex(256, 256, (x, w, h) => { for (let i = 0; i < 8; i++) { const v = 70 + Math.random() * 25 | 0; x.fillStyle = `rgb(${v},${v * 0.55 | 0},${v * 0.32 | 0})`; x.fillRect(0, i * 32, w, 31); x.fillStyle = '#1a0e08'; x.fillRect(0, i * 32 + 31, w, 1); x.fillRect((i * 97) % w, i * 32, 1, 31); } for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(20,10,5,${Math.random() * 0.25})`; x.fillRect(Math.random() * w, Math.random() * h, 8 + Math.random() * 30, 1); } }, [4, 5]);
      const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(14, 17)), keep(new THREE.MeshLambertMaterial({ map: planks }))); floor.rotation.x = -PI / 2; floor.position.z = 1.5; floor.receiveShadow = true; scene.add(floor);
      // posters and a neon sign round the walls: one picture, one draw call. A card is [x, z, y, wide, high, turned, which part of the picture]
      const paper = tex(768, 512, (x, W2, H2) => {
        const w = 256, h = 384, sheet = (ox, top, big, small, art) => { x.save(); x.translate(ox, 0); x.beginPath(); x.rect(0, 0, w, h); x.clip(); x.fillStyle = '#E8D9B8'; x.fillRect(0, 0, w, h); x.fillStyle = top; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h * 0.45); x.lineTo(0, h * 0.7); x.fill(); art(); x.textAlign = 'center'; x.fillStyle = RED; x.font = '900 52px Oxanium, sans-serif'; x.fillText(big, w / 2, h * 0.84); x.font = '800 25px Oxanium, sans-serif'; x.fillStyle = '#1a1010'; x.fillText(small, w / 2, h * 0.93); x.restore(); };
        const dot = (a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, PI * 2); x.fill(); };
        sheet(0, RED, 'SIT', 'AND STAY SAT', () => { dot(128, 170, 64, '#1a1010'); dot(84, 118, 23, '#1a1010'); dot(172, 118, 23, '#1a1010'); dot(106, 160, 8, CREAM); dot(150, 160, 8, CREAM); dot(128, 192, 22, '#7a4a2a'); dot(128, 184, 8, '#111'); });
        sheet(256, '#1f3a2c', 'SPIN', 'IT IS ONLY A SIP', () => { dot(128, 160, 86, '#8d96a1'); dot(128, 160, 18, '#1a1010'); for (let i = 0; i < 6; i++) dot(128 + Math.cos(i * PI / 3) * 54, 160 + Math.sin(i * PI / 3) * 54, 19, i ? '#1a1010' : '#FFD23A'); });
        sheet(512, '#26364a', 'SMILE', 'BORIS IS WATCHING', () => { x.fillStyle = CREAM; x.beginPath(); x.ellipse(128, 160, 92, 50, 0, 0, PI * 2); x.fill(); dot(128, 160, 42, RED); dot(128, 160, 20, '#1a1010'); dot(140, 148, 8, CREAM); });
        x.fillStyle = '#17090a'; x.fillRect(0, 384, 768, 128); x.font = '900 100px Oxanium, sans-serif'; x.textAlign = 'center'; x.shadowColor = '#ff2030'; x.shadowBlur = 26; x.fillStyle = '#ffc4ca'; for (let i = 0; i < 2; i++) x.fillText('BACK ROOM', 384, 484);
      });
      const U = [[0, 1 / 3, 0.25, 1], [1 / 3, 2 / 3, 0.25, 1], [2 / 3, 1, 0.25, 1], [0, 1, 0, 0.25]], cards = [];
      const F = PI, card = (x, z, y, w, h, turn, k) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, [u0, u1, v0, v1] = U[k]; for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); g.rotateY(turn); g.translate(x, y, z); cards.push(g); };
      card(-3, -6.94, 1.98, 1, 1.5, 0, 0); card(-5.2, -6.94, 1.98, 1, 1.5, 0, 1); card(0.2, -6.94, 2.6, 3.4, 0.57, 0, 3); card(1.3, -6.94, 1.75, 0.7, 1.05, 0, 2);
      for (const [z, k] of [[-3.6, 2], [0.3, 0], [4, 1]]) { card(6.94, z, 1.98, 1, 1.5, -F / 2, k); card(-6.94, z - 0.2, 1.98, 1, 1.5, F / 2, (k + 2) % 3); }
      card(-3.6, 9.94, 1.98, 1, 1.5, F, 2); card(0, 9.94, 1.98, 1, 1.5, F, 0); card(3.6, 9.94, 1.98, 1, 1.5, F, 1);
      const wall = new THREE.Mesh(keep(mergeGeometries(cards)), keep(new THREE.MeshBasicMaterial({ map: paper, color: 0x9a8a80 }))); cards.forEach(g => g.dispose()); scene.add(wall);
      // wall lamps: a warm glow on the bricks round each (their brass is in the table's mesh)
      scene.add(halos(keep, [...LAMPS.map(([x, z]) => [x * 0.985, 2.75, z * 0.985, 1.9, 0xff9a50, 0.5]), ...LAMPS.map(([x, z]) => [x * 0.96, 2.75, z * 0.96, 0.42, 0xffe0a8, 0.9]), [0.2, 2.6, -6.85, 2.6, 0xff2030, 0.4]], { at: [0, 2.2, 0] }));
    }

    // the table and everything on it, baked into one mesh
    const seatA = i => n === 1 ? 0 : -Math.min(125, (n - 1) * 35) * PI / 180 + i * (2 * Math.min(125, (n - 1) * 35) * PI / 180) / (n - 1);
    const seatPos = (i, r = SEAT_R) => { const a = seatA(i); return new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r); };
    {
      const t = new THREE.Group(), wood = 0x5a3218, dark = 0x2e180c;
      t.add(P(new THREE.CylinderGeometry(1.5, 1.5, 0.09, 40), wood, [0, TBL_H - 0.045, 0]), P(new THREE.CylinderGeometry(1.36, 1.36, 0.02, 40), 0x1d5a3c, [0, TBL_H + 0.01, 0]), P(new THREE.TorusGeometry(1.46, 0.06, 8, 48), dark, [0, TBL_H + 0.01, 0], { r: [PI / 2, 0, 0] }));
      t.add(P(new THREE.CylinderGeometry(0.16, 0.22, TBL_H - 0.1, 12), dark, [0, (TBL_H - 0.1) / 2 + 0.05, 0]), P(new THREE.CylinderGeometry(0.62, 0.7, 0.08, 18), dark, [0, 0.04, 0]));
      // the house bottle and two friends, an ashtray
      const bottle = (x, z, c, s = 1) => t.add(P(new THREE.CylinderGeometry(0.09 * s, 0.09 * s, 0.32 * s, 12), c, [x, TBL_H + 0.17 * s, z]), P(new THREE.CylinderGeometry(0.03 * s, 0.08 * s, 0.12 * s, 10), c, [x, TBL_H + 0.38 * s, z]), P(new THREE.CylinderGeometry(0.032 * s, 0.032 * s, 0.05 * s, 8), 0xd8b24a, [x, TBL_H + 0.465 * s, z]), P(new THREE.CylinderGeometry(0.093 * s, 0.093 * s, 0.11 * s, 12), 0xE8D9B8, [x, TBL_H + 0.17 * s, z]));
      bottle(0.18, -0.15, 0xcfe6ee, 1.15); bottle(-0.2, -0.05, 0xb8d8e4, 0.95); bottle(0.02, 0.2, 0x3c6a3a, 0.9);
      t.add(P(new THREE.CylinderGeometry(0.14, 0.11, 0.05, 14), 0x8a8f96, [-0.45, TBL_H + 0.035, 0.35]), P(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10), 0x333333, [-0.45, TBL_H + 0.05, 0.35]));
      // a shot glass and a stack of chips at every seat
      for (let i = 0; i < n; i++) {
        const g = seatPos(i, 1.12), side = seatPos(i, 1.05), a = seatA(i), sx = Math.cos(a) * 0.26, sz = Math.sin(a) * 0.26;
        t.add(P(new THREE.CylinderGeometry(0.045, 0.035, 0.09, 10), 0xd6eef4, [g.x + sx, TBL_H + 0.055, g.z + sz]), P(new THREE.CylinderGeometry(0.038, 0.032, 0.02, 10), 0xf6f0d8, [g.x + sx, TBL_H + 0.09, g.z + sz]));
        for (let k = 0; k < 4; k++) t.add(P(new THREE.CylinderGeometry(0.06, 0.06, 0.018, 12), [0xE0313B, 0xF2E6CF, 0x1a1a1a, 0xE0313B][k], [side.x - sx, TBL_H + 0.03 + k * 0.02, side.z - sz]));
      }
      // the bar along the back wall, its bottles, dark panelling round the room, brass wall lamps, barrels in the corners
      t.add(P(new THREE.BoxGeometry(3.4, 1.1, 0.6), 0x3a2012, [4.6, 0.55, -5.9]), P(new THREE.BoxGeometry(3.6, 0.08, 0.76), 0x7a4420, [4.6, 1.12, -5.9]));
      for (let i = 0; i < 16; i++) { const x = 3.1 + (i % 8) * 0.42, y = i < 8 ? 1.94 : 2.6, c = [0xcfe6ee, 0x8a3a22, 0x4c8a4a, 0xd8b24a][(i * 5 + (i >> 2)) % 4]; t.add(P(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8), c, [x, y + 0.18, -6.8]), P(new THREE.CylinderGeometry(0.025, 0.06, 0.1, 8), c, [x, y + 0.38, -6.8])); }
      for (const y of [1.94, 2.6]) t.add(P(new THREE.BoxGeometry(3.5, 0.06, 0.34), 0x5a3218, [4.6, y, -6.8]));
      const panel = (x, z, w, turn) => { const s = Math.sin(turn), c = Math.cos(turn), o = (a, b) => [x + a * c + b * s, z - a * s + b * c]; const box = (a, b, y, bw, bh, bd, col) => { const [px, pz] = o(a, b); t.add(P(new THREE.BoxGeometry(bw, bh, bd), col, [px, y, pz], { r: [0, turn, 0] })); }; box(0, 0.03, 0.55, w, 1.1, 0.06, 0x2c170d); box(0, 0.06, 1.12, w, 0.08, 0.13, 0x5a3218); box(0, 0.06, 0.08, w, 0.16, 0.1, 0x3a1e10); for (let k = 0, m = Math.round(w / 1.15); k < m; k++) box((k + 0.5) / m * w - w / 2, 0.07, 0.6, w / m - 0.3, 0.68, 0.03, 0x40220f); };
      panel(0, -7, 14, 0); panel(-7, 1.5, 17, PI / 2); panel(7, 1.5, 17, -PI / 2); panel(0, 10, 14, PI);
      for (const [x, z] of LAMPS) t.add(P(new THREE.CylinderGeometry(0.07, 0.15, 0.2, 10), 0xffd9a0, [x * 0.97, 2.78, z * 0.97]), P(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), 0xb88a3a, [x * 0.975, 2.6, z * 0.975]));
      for (const [x, z, y] of [[-6.2, -6.2, 0], [-5.4, -6.35, 0], [-5.85, -6.25, 0.9], [-6.3, -5.4, 0], [6.3, 5.6, 0], [-6.3, 5.8, 0]]) t.add(P(new THREE.CylinderGeometry(0.34, 0.34, 0.86, 12), 0x6a3c1c, [x, y + 0.44, z]), P(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 12), 0x2a2a2e, [x, y + 0.2, z]), P(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 12), 0x2a2a2e, [x, y + 0.68, z]));
      bake(t, [], { shadows: true }); t.children.forEach(m => { m.receiveShadow = true; }); scene.add(t);
    }
    // Boris: a bear in a fur hat and a waistcoat. He walks round behind the chairs and looms over whoever has the gun
    const boris = new THREE.Group();
    {
      const fur = 0x6b4226, b = Gp(
        P(new THREE.CapsuleGeometry(0.5, 0.7, 5, 12), fur, [0, 1.05, 0], { s: [1.1, 1, 0.9] }), P(new THREE.CapsuleGeometry(0.47, 0.5, 5, 12), 0x9a1c24, [0, 1.12, 0.06], { s: [1.12, 0.9, 0.86] }),
        P(new THREE.SphereGeometry(0.38, 14, 10), fur, [0, 1.95, 0.05]), P(new THREE.SphereGeometry(0.17, 10, 8), 0xb08860, [0, 1.88, 0.36], { s: [1.2, 0.85, 1] }), P(new THREE.SphereGeometry(0.06, 8, 6), 0x111111, [0, 1.93, 0.5]),
        P(new THREE.SphereGeometry(0.05, 8, 6), 0xffffff, [-0.13, 2.04, 0.32]), P(new THREE.SphereGeometry(0.05, 8, 6), 0xffffff, [0.13, 2.04, 0.32]), P(new THREE.SphereGeometry(0.026, 6, 5), 0x111111, [-0.13, 2.04, 0.365]), P(new THREE.SphereGeometry(0.026, 6, 5), 0x111111, [0.13, 2.04, 0.365]),
        P(new THREE.CylinderGeometry(0.4, 0.42, 0.3, 16), 0x5a5550, [0, 2.3, 0]), P(new THREE.CylinderGeometry(0.43, 0.43, 0.1, 16), 0x7a746c, [0, 2.17, 0]), P(new THREE.BoxGeometry(0.16, 0.32, 0.36), 0x5a5550, [-0.42, 2.02, 0]), P(new THREE.BoxGeometry(0.16, 0.32, 0.36), 0x5a5550, [0.42, 2.02, 0]),
        P(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 5), 0xE0313B, [0, 2.32, 0.4], { r: [PI / 2, 0, 0] }),
        P(new THREE.BoxGeometry(0.22, 0.1, 0.05), 0x111111, [0, 1.62, 0.38]), P(new THREE.CapsuleGeometry(0.13, 0.5, 4, 8), fur, [-0.56, 1.15, 0.1], { r: [0, 0, 0.35] }), P(new THREE.CapsuleGeometry(0.13, 0.5, 4, 8), fur, [0.56, 1.15, 0.1], { r: [0, 0, -0.35] }));
      bake(b, [], { shadows: true }); boris.add(b); boris.scale.setScalar(0.92); scene.add(boris);
    }

    // ================= the revolver: big, shiny, cartoon. The drum spins on its own; the flag pops out of the barrel =================
    const gun = { g: new THREE.Group(), pos: new THREE.Vector3(0, TBL_H + 0.06, 0), from: new THREE.Vector3(), slideT: 1, mode: 'table', aim: new THREE.Vector3(), spinV: 0, flagT: 0 };
    {
      const metal = 0x3d434b, steel = 0x8d96a1, body = Gp(
        P(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 12), metal, [0, 0.03, 0.24], { r: [PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.03, 0.03, 0.34), metal, [0, 0.075, 0.24]),
        P(new THREE.BoxGeometry(0.08, 0.13, 0.18), metal, [0, 0.01, -0.02]), P(new THREE.BoxGeometry(0.075, 0.2, 0.09), 0x7a4424, [0, -0.12, -0.11], { r: [-0.4, 0, 0] }),
        P(new THREE.BoxGeometry(0.03, 0.06, 0.04), metal, [0, 0.1, -0.12], { r: [-0.6, 0, 0] }), P(new THREE.TorusGeometry(0.045, 0.01, 6, 14, PI * 1.3), metal, [0, -0.07, 0.04], { r: [0, PI / 2, PI * 0.85] }),
        P(new THREE.CylinderGeometry(0.046, 0.046, 0.025, 12), 0xd8b24a, [0, 0.03, 0.43], { r: [PI / 2, 0, 0] }));
      bake(body, [], { shadows: true }); gun.g.add(body);
      const drum = new THREE.Group(); drum.add(P(new THREE.CylinderGeometry(0.075, 0.075, 0.13, 18), steel, null, { r: [PI / 2, 0, 0] }));
      for (let i = 0; i < CH; i++) { const a = i / CH * PI * 2; drum.add(P(new THREE.CylinderGeometry(0.017, 0.017, 0.135, 8), 0x111111, [Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0], { r: [PI / 2, 0, 0] })); }
      drum.position.set(0, 0.03, 0.1); bake(drum, [], { shadows: true }); gun.g.add(drum); gun.drum = drum;
      const fl = tex(256, 128, (x, w, h) => { x.fillStyle = CREAM; x.fillRect(0, 0, w, h); x.strokeStyle = RED; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10); x.fillStyle = RED; x.font = '900 78px Oxanium, sans-serif'; x.textAlign = 'center'; x.fillText('BANG!', w / 2, 94); });
      const flag = new THREE.Group(); flag.add(new THREE.Mesh(keep(new THREE.BoxGeometry(0.012, 0.012, 0.3)), keep(new THREE.MeshBasicMaterial({ color: 0xd8b24a }))));
      flag.children[0].position.z = 0.15; const clothG = keep(new THREE.PlaneGeometry(0.44, 0.22)), clothM = keep(new THREE.MeshBasicMaterial({ map: fl })); for (const r of [PI / 2, -PI / 2]) { const cloth = new THREE.Mesh(clothG, clothM); cloth.position.set(0, 0.11, 0.3); cloth.rotation.y = r; flag.add(cloth); } // two faces, so BANG! reads the right way round from either side
      flag.position.set(0, 0.03, 0.42); flag.scale.setScalar(0.001); flag.visible = false; gun.g.add(flag); gun.flag = flag;
      gun.g.scale.setScalar(1.35); gun.g.position.copy(gun.pos); gun.g.rotation.set(0, 0.6, PI / 2); scene.add(gun.g);
    }
    // confetti for a BANG: one InstancedMesh
    const CONF = 70, conf = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.06, 0.035)), keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), CONF);
    const cP = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new THREE.Vector3(1, 1, 1), v4 = new THREE.Vector3();
    { const cols = [RED, CREAM, '#FFD23A', '#1a1a1a', '#3AA8FF'].map(c => new THREE.Color(c)); for (let i = 0; i < CONF; i++) { conf.setColorAt(i, cols[i % cols.length]); cP.push({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0 }); } }
    conf.frustumCulled = false; conf.visible = false; scene.add(conf); let confT = 0;
    const burst = p => { conf.visible = true; confT = 3; for (const c of cP) { Object.assign(c, { x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 5, r: Math.random() * 6, w: (Math.random() - 0.5) * 20 }); } };

    // ================= the players: seated round the table =================
    const starG = keep(mergeGeometries(Array.from({ length: 5 }, (_, k) => new THREE.OctahedronGeometry(0.06, 0).translate(Math.cos(k / 5 * PI * 2) * 0.28, 0, Math.sin(k / 5 * PI * 2) * 0.28)))), starM = keep(new THREE.MeshBasicMaterial({ color: 0xFFD23A }));
    const Cs = players.map((seat, i) => {
      const ch = ctx.makeChar(seat.spec, { shadows: L.sh && 'lite' }), home = seatPos(i), a = seatA(i), face = Math.atan2(-home.x, -home.z);
      const tag = ctx.nameTag(seat.name, ctx.color(seat), { scale: 1.15 }); tag.position.y = ch.height - ch.hip + 0.45; ch.root.add(tag);
      // the chair: built with its back legs at the origin, so it tips over backwards round them
      const chair = new THREE.Group(), cg = Gp(P(new THREE.BoxGeometry(0.56, 0.06, 0.52), 0x6a3a1c, [0, SEAT_H - 0.03, 0.26]), P(new THREE.BoxGeometry(0.56, 0.7, 0.05), 0x5a3018, [0, SEAT_H + 0.36, 0.02], { r: [-0.08, 0, 0] }),
        ...[[-0.24, 0.04], [0.24, 0.04], [-0.24, 0.48], [0.24, 0.48]].map(([x, z]) => P(new THREE.BoxGeometry(0.05, SEAT_H - 0.06, 0.05), 0x3e2010, [x, (SEAT_H - 0.06) / 2, z])));
      bake(cg, [], { shadows: true }); chair.add(cg); const back = seatPos(i, SEAT_R + 0.3); chair.position.copy(back); chair.rotation.y = face; scene.add(chair);
      const stars = new THREE.Mesh(starG, starM); stars.visible = false; ch.root.add(stars); stars.position.y = 1.35;
      ch.root.position.set(home.x, SEAT_H - 0.04, home.z); ch.root.rotation.y = face; scene.add(ch.root);
      const arms = [ch.body.children[2], ch.body.children[3]]; // the arm pivots (the right one holds the hand)
      return { seat, ch, tag, chair, stars, arms, i, home, a, face, out: false, outN: 0, fall: -1, fuse: 0, tagS: tag.scale.clone(), tagY: tag.position.y, near: false, yellT: -9, dir: home.clone().normalize(), pts: 0, betPts: 0, clicks: 0, spins: 0, aimUsed: false, bangs: 0, bet: null, last: null, botT: 0, botB: 0, mood: 0, moodK: '', yaw: 0 };
    });
    const right = c => c.ch.hand.parent && c.ch.hand.parent.parent === c.arms[1] ? c.arms[1] : c.ch.hand.parent.parent; for (const c of Cs) c.R = right(c);

    // ================= the HUD: a back-room betting board =================
    hud.innerHTML = `<div class="ru-odds"><div class="drum">${Array.from({ length: CH }, (_, i) => `<i style="--a:${i * 60}deg"></i>`).join('')}</div><div class="ot"><small>ODDS</small><b></b><span></span></div></div>
      <div class="ru-turn"><div class="who"></div><div class="what"></div><div class="tm"><b></b></div></div>
      <div class="ru-boris"><b>BORIS</b><span></span></div>
      <div class="ru-board">${Cs.map(c => `<div class="c" style="--pc:${ctx.color(c.seat)}"><b class="nm">${c.seat.name}</b><span class="pt">0</span><span class="bt"></span><em class="yl"></em></div>`).join('')}</div>
      <div class="ru-flash"></div><div class="ru-pop"></div>${Cs.map(() => '<div class="ru-plus"></div>').join('')}`;
    const el = { oddsBox: hud.querySelector('.ru-odds'), drum: [...hud.querySelectorAll('.ru-odds .drum i')], odds: hud.querySelector('.ru-odds b'), gunN: hud.querySelector('.ru-odds .ot span'), who: hud.querySelector('.ru-turn .who'), what: hud.querySelector('.ru-turn .what'), tm: hud.querySelector('.ru-turn .tm b'), say: hud.querySelector('.ru-boris span'), board: [...hud.querySelectorAll('.ru-board .c')], flash: hud.querySelector('.ru-flash'), plus: [...hud.querySelectorAll('.ru-plus')], pop: hud.querySelector('.ru-pop'), root: hud };
    const bub = hud.querySelector('.ru-boris'), yl = el.board.map(e => e.querySelector('.yl')); let sayT = 0; const say = t => { el.say.textContent = t; bub.classList.remove('pop'); void el.say.offsetWidth; bub.classList.add('pop'); sayT = 5; };
    const popText = (t, cls) => { el.pop.textContent = t; el.pop.className = 'ru-pop ' + cls; void el.pop.offsetWidth; el.pop.classList.add('on'); };

    // ================= the game =================
    let heart = 0, slow = 0, borisJ = 0, bA = 0.3, bStep = 0, showdown = false, T = 0, phase = 'intro', pt = ctx.test ? 1 : 3.2, outs = 0, ended = '', shake = 0;
    const gunS = { ch: new Array(CH).fill(false), idx: 0, k: 0, B: 1 };
    let turn = null, rig = null; // rig: a test sets what the next pull does
    const alive = () => Cs.filter(c => !c.out);
    const odds = () => Math.min(1, gunS.B / Math.max(1, CH - gunS.k));
    const steelNow = () => odds() >= 1 / 3 && gunS.k > 0; // pulling without a spin when it is worse than a fresh drum
    const betting = () => turn && !turn.locked && (phase === 'pass' || phase === 'choose' || phase === 'spin' || phase === 'tension');
    const allIn = () => Cs.every(c => c === turn.s || c.bet || (!c.seat.on && !c.seat.bot));
    const nextAfter = c => { for (let k = 1; k <= n; k++) { const o = Cs[(c.i + k) % n]; if (!o.out) return o; } return null; };
    function load(spin = true) {
      const live = alive().length; gunS.B = n <= 2 || live > (n > 6 ? 5 : 4) ? 1 : live === 2 && n > 4 ? 3 : 2; // (fuller as the table empties: the first one out waits for the end of the game) gunS.ch.fill(false);
      const pos = [...Array(CH).keys()]; for (let b = 0; b < gunS.B; b++) gunS.ch[pos.splice(Math.floor(rnd() * pos.length), 1)[0]] = true;
      if (spin) { gunS.idx = Math.floor(rnd() * CH); gunS.k = 0; gun.spinV = 30; }
    }
    function paintOdds() {
      const p = odds(); const spent = phase === 'reveal' && turn && turn.after === 'bang'; el.odds.textContent = spent ? 'FIRED' : odd(p); el.gunN.textContent = spent ? 'BORIS RELOADS' : `${gunS.B} IN THE GUN`; // (what is left in a gun that is about to be loaded again is nobody's odds: it said CERTAIN)
      el.drum.forEach((d, i) => { d.className = i < gunS.k ? 'tried' : i === gunS.k && !spent ? 'next' : ''; });
      el.root.classList.toggle('hot', p >= 0.5 && !spent);
    }
    function paintBoard() {
      const topB = Math.max(...Cs.map(c => c.betPts));
      Cs.forEach((c, i) => {
        const e = el.board[i]; e.className = 'c' + (c.out ? ' out' : '') + (turn && turn.s === c && phase !== 'over' ? ' gun' : '') + (phase === 'over' && c.win ? ' champ' : '') + (turn && turn.tgt === c && phase !== 'over' ? ' tgt' : '') + (c.last ? (c.last.right ? ' won' : ' lost') : '') + (n > 1 && topB > 0 && c.betPts === topB ? ' book' : '');
        e.querySelector('.pt').textContent = c.pts;
        const b = e.querySelector('.bt'); b.textContent = c.last ? (c.last.right ? `+${c.last.gain}` : c.last.bet === 'bang' ? 'BANG ✗' : 'CLICK ✗') : phase === 'over' ? (c.win ? 'WINS' : '') : turn && turn.s === c ? (turn.forced ? 'AGAIN' : 'GUN') : c.bet ? 'BET IN' : betting() ? '…' : '';
      });
    }
    const optsBet = () => [{ id: 'bang', label: 'BANG', sub: '+3 if it fires', color: RED }, { id: 'click', label: 'CLICK', sub: '+1 if it does not', color: CREAM }, { id: 'heckle', label: 'HECKLE', sub: 'yell at them', color: '#8d96a1' }];
    function screen(c) {
      const s = c.seat; if (s.bot) { ctx.screen(s, { kind: 'wait', title: 'bot' }); return; }
      const o = odd(odds()), tn = turn && turn.s;
      if (phase === 'over') { ctx.screen(s, { kind: 'wait', title: c.win ? 'Last one sitting' : c.out ? 'On the floor' : 'Still sitting', body: `${c.pts} points` }); return; }
      if (tn === c && phase === 'choose') {
        if (turn.picking) { ctx.screen(s, { kind: 'pick', title: 'Aim at who?', body: `Odds ${o}. If it clicks, the gun turns round on you.`, cols: 1, keep: true, options: [...alive().filter(x => x !== c).map(x => ({ id: 't:' + x.i, label: x.seat.name, color: ctx.color(x.seat) })), { id: 'back', label: 'BACK' }] }); return; }
        ctx.screen(s, { kind: 'pick', title: 'Your turn', body: `Odds: ${o}. ${gunS.B} in the gun.`, cols: 1, keep: true, options: [
          { id: 'pull', label: 'PULL', sub: 'a click is a point' + (steelNow() ? ', two at these odds' : '') },
          { id: 'spin', label: 'SPIN, THEN PULL', sub: `back to ${odd(gunS.B / CH)} · costs a sip` },
          { id: 'aim', label: 'AIM AT A FRIEND', sub: c.aimUsed ? 'you already used it' : 'once a game · a click turns it on you', off: c.aimUsed || alive().length < 2 }] });
        return;
      }
      if (tn === c && phase === 'pass') { ctx.screen(s, { kind: 'wait', title: 'The gun is coming to you', body: `Odds ${o}. ${gunS.B} in the gun.` }); return; }
      if (tn === c && phase === 'tension') { ctx.screen(s, { kind: 'one', label: { label: 'SQUEEZE', sub: turn.choice === 'aim' ? `fire at ${turn.tgt.seat.name}` : 'when you dare' } }); return; }
      if (tn === c) { ctx.screen(s, { kind: 'wait', title: turn.choice === 'aim' ? `Aiming at ${turn.tgt.seat.name}` : turn.forced ? 'It turned round' : 'Gun to your head', body: `Odds ${o}. Hold still.` }); return; }
      if (betting()) {
        // (a new screen drops a tap that is on its way in, so a friend's screen changes only when the odds do: who is aimed at is on the TV)
        const head = turn.choice === 'aim' ? (turn.tgt === c ? `${tn.seat.name} IS AIMING AT YOU` : `${tn.seat.name} has the gun`) : turn.forced ? `${tn.seat.name} pulls again` : `${tn.seat.name} has the gun`;
        ctx.screen(s, { kind: 'pick', title: (c.out ? 'From the floor: ' : '') + head, body: `Odds ${o}. Bet on the next pull.`, cols: 3, keep: true, sel: c.bet, options: optsBet() });
        return;
      }
      ctx.screen(s, { kind: 'wait', title: c.out ? 'On the floor' : 'Sitting tight', body: c.last ? (c.last.right ? `You called it: +${c.last.gain}` : 'Wrong call. Nothing.') : `${c.pts} points`, sub: c.out ? 'You still bet on every pull.' : '' });
    }
    const screens = () => { for (const c of Cs) screen(c); };
    const status = c => ctx.status(c.seat, { msg: `${c.out ? 'ON THE FLOOR' : 'SITTING'} · ${c.pts} PTS` });

    function startTurn(c, forced = false) {
      if (!forced && T >= LIMIT && n > 1) { finishGame('vodka'); return; }
      turn = { s: c, choice: forced ? 'pull' : null, tgt: null, forced, picking: false, locked: false, wait: 0, pass: c !== gun.owner };
      for (const o of Cs) { o.bet = null; o.last = null; o.botB = 0.5 + rnd() * 2.2; }
      c.botT = (ctx.test ? 0.4 : 1.2) + rnd() * 1.6;
      gun.owner = c;
      if (forced) { tense(); el.who.textContent = c.seat.name; el.what.textContent = 'THE GUN TURNS ROUND'; }
      else {
        phase = 'pass'; pt = ctx.test ? 0.85 : 1.1; gun.mode = 'slide'; gun.from.copy(gun.pos); gun.slideT = 0;
        el.who.textContent = c.seat.name; el.what.textContent = 'HAS THE GUN'; say(pickOf(SAY.turn(c.seat.name)));
      }
      el.tm.style.transform = 'scaleX(1)'; paintOdds(); paintBoard(); screens(); ctx.vibrate(c.seat, 120);
    }
    function tense() { // gun up, hammer back: the moment before the trigger
      phase = 'tension'; turn.tq = 0; turn.armed = false; turn.botFire = MIN_T + rnd() * (ctx.test ? 0.3 : 1.8); turn.wait = 0; snd('ru-cock', 'click', 0.9); gun.cock = 1;
    }
    function choose(kind, tgt) {
      const c = turn.s; if (phase !== 'choose' || turn.choice) return;
      turn.choice = kind; turn.tgt = tgt || null; turn.picking = false;
      if (kind === 'spin') { c.spins++; phase = 'spin'; pt = ctx.test ? 0.6 : 1.4; gunS.idx = Math.floor(rnd() * CH); gunS.k = 0; gun.spinV = 34; snd('ru-spin', 'click', 0.9, 0.8); el.what.textContent = 'SPINS IT (ONE SIP)'; say(pickOf(SAY.spin(c.seat.name))); }
      else { tense(); if (kind === 'aim') { c.aimUsed = true; el.what.textContent = `AIMS AT ${tgt.seat.name}`; say(pickOf(SAY.aim(c.seat.name, tgt.seat.name))); ctx.vibrate(tgt.seat, 300); } else { el.what.textContent = 'PULLS'; say(pickOf(SAY.pull)); } }
      paintOdds(); paintBoard(); screens();
    }
    function reveal() {
      if (rig != null) { if (gunS.ch[gunS.idx] !== rig) { gunS.ch[gunS.idx] = rig; gunS.B = Math.max(1, gunS.ch.filter(Boolean).length); } rig = null; }
      const c = turn.s, fire = gunS.ch[gunS.idx], aimed = turn.choice === 'aim', victim = fire ? (aimed ? turn.tgt : c) : null; turn.steel = steelNow();
      if (fire) gunS.ch[gunS.idx] = false; gunS.idx = (gunS.idx + 1) % CH; gunS.k++; turn.locked = true;
      for (const o of Cs) if (o !== c && o.bet) { const ok = (o.bet === 'bang') === fire, gain = ok ? (o.bet === 'bang' ? 3 : 1) : 0; o.pts += gain; o.betPts += gain; o.last = { bet: o.bet, right: ok, gain }; plus(o, ok ? `+${gain}` : '✗', ok ? 'up' : 'no'); o.mood = 1.4; o.moodK = ok ? 'cheer' : 'groan'; }
      if (fire) {
        snd('ru-bang', 'thud', 1); ctx.noise({ dur: 0.35, vol: 0.4, f: 700 }); ctx.tone({ type: 'square', f0: 220, f1: 60, dur: 0.4, vol: 0.12 });
        gun.flagT = 0.001; gun.flag.visible = true; shake = 0.6; slow = 0.7; gun.kick = 1; borisJ = 1; el.flash.classList.remove('on'); void el.flash.offsetWidth; el.flash.classList.add('on');
        knock(victim, FUSE); victim.bangs++;
        if (aimed) { c.pts += 2; plus(c, '+2', 'up'); el.what.textContent = `GOT ${victim.seat.name} (+2)`; } else el.what.textContent = 'BANG!';
        say(pickOf(SAY.bang(victim.seat.name)));
        burst(headOf(aimed ? c : victim, hv));
        phase = 'reveal'; pt = ctx.test ? 1.7 : 3.9; turn.after = 'bang'; turn.rt = 0;
      } else {
        snd('ru-click', 'click', 1, 0.9); popText('click.', 'click');
        if (aimed) { el.what.textContent = 'CLICK. THE GUN TURNS ROUND'; say(pickOf(SAY.backfire(c.seat.name))); turn.after = 'backfire'; }
        else { const steel = turn.choice === 'pull' && turn.steel; c.pts += steel ? 2 : 1; c.clicks++; plus(c, steel ? '+2' : '+1', 'up'); el.what.textContent = steel ? 'CLICK. NERVES OF STEEL (+2)' : 'CLICK (+1)'; say(pickOf(steel ? SAY.steel(c.seat.name) : SAY.click(c.seat.name))); c.mood = 1.2; c.moodK = 'phew'; turn.after = 'click'; }
        phase = 'reveal'; pt = ctx.test ? 1 : 1.8; turn.rt = 0;
      }
      for (const o of Cs) status(o);
      paintOdds(); paintBoard(); screens();
    }
    function plus(c, t, k) { const e = el.plus[c.i]; e.textContent = t; e.className = 'ru-plus ' + k; void e.offsetWidth; e.classList.add('on'); c.plusT = 1.8; }
    function knock(v, fuse = 0) { // the flag springs out first, everybody sees it, then the chair goes (fuse: the seconds between)
      v.out = true; v.outN = ++outs; v.fuse = fuse; if (!fuse) v.fall = 0; ctx.vibrate(v.seat, 500); status(v);
    }
    function heckle(c) { // anyone who isn't holding the gun yells at whoever is: over their card on the TV, and a nudge in the shooter's hand
      if (!betting() || c === turn.s || T - c.yellT < 1.5) return;
      c.yellT = T; const e = yl[c.i]; let t; do t = pickOf(YELL); while (t === e.textContent); e.textContent = t; el.board[c.i].classList.add('yell'); c.yellOn = 2; if (!c.out) { c.mood = 0.7; c.moodK = 'cheer'; }
      snd('ru-bet', 'click', 0.6, 0.7 + Math.random() * 0.4); if (phase === 'tension') ctx.vibrate(turn.s.seat, 40);
    }
    function after() {
      const c = turn.s, how = turn.after;
      if (how === 'bang') {
        gun.flagT = -1; // the flag goes back in
        const live = alive();
        if (live.length <= (n > 1 ? 1 : 0)) { finishGame('last'); return; }
        if (live.length === 2 && n > 2 && !showdown) { showdown = true; ctx.banner('SHOWDOWN', `${live[0].seat.name} vs ${live[1].seat.name}`, ctx.test ? 0.8 : 2.4); el.root.classList.add('showdown'); }
        const before = gunS.B; load(true); if (gunS.B !== before) say(pickOf(SAY.reload(gunS.B))); else snd('ru-spin', 'click', 0.6, 1.2);
        startTurn(nextAfter(c));
      } else if (how === 'backfire') startTurn(c, true);
      else startTurn(nextAfter(c) || c);
    }
    function finishGame(why) {
      phase = 'over'; el.root.classList.add('done'); pt = ctx.test ? 1.5 : 4; ended = why; turn = turn ? { ...turn, locked: true } : null;
      const live = alive(), best = Math.max(0, ...live.map(c => c.pts)), win = n === 1 ? (Cs[0].clicks >= 3 ? [Cs[0]] : []) : why === 'vodka' ? live.filter(c => c.pts === best) : live;
      for (const c of Cs) c.win = win.includes(c);
      el.who.textContent = win.length ? win.map(c => c.seat.name).join(' & ') : 'NOBODY'; el.what.textContent = why === 'vodka' ? 'THE VODKA RAN OUT' : 'LAST ONE SITTING';
      say(why === 'vodka' ? SAY.vodka[0] : win.length ? pickOf(SAY.win(win[0].seat.name)) : 'THE HOUSE WINS.');
      ctx.banner(win.length ? `${win.map(c => c.seat.name).join(' & ')} OWNS THE ROOM` : 'THE HOUSE WINS', why === 'vodka' ? 'the vodka ran out' : 'last one sitting', pt);
      snd('ru-win', 'ding', 0.8); paintBoard(); screens();
    }
    function results() {
      const bestB = Math.max(...Cs.map(c => c.betPts)), bookies = bestB > 0 && n > 1 ? Cs.filter(c => c.betPts === bestB) : [];
      G.results = Cs.map(c => {
        const take = Math.min(5, (c.out ? (c.outN === 1 && n > 1 ? 3 : 2) : 0) + c.spins), give = Math.min(4, (c.win && n > 1 ? 3 : 0) + (bookies.includes(c) ? 2 : 0));
        const bits = [c.win ? 'Last one sitting' : c.out ? (c.outN === 1 ? 'Out first' : `Out #${c.outN}`) : 'Still sitting', bookies.includes(c) ? `best bookie (+${c.betPts})` : '', c.spins ? `${c.spins} spin${c.spins > 1 ? 's' : ''}` : ''].filter(Boolean);
        return { id: c.seat.uid, take, give, win: !!c.win, note: bits.join(' · ') };
      });
      const w = Cs.filter(c => c.win);
      G.headline = n === 1 ? (w.length ? `${w[0].seat.name} survived ${w[0].clicks} clicks` : 'The house wins') : w.length ? `${w.map(c => c.seat.name).join(' & ')} ${w.length > 1 ? 'are' : 'is'} the last one sitting` : 'The house wins';
      G.done = true;
    }

    // ----- bots: a feel for the odds, a little greed, a little spite -----
    function botTurn(c) {
      const p = odds(), others = alive().filter(o => o !== c);
      if (p >= 0.5 && c.spins < 2 && rnd() < 0.8) return choose('spin');
      if (!c.aimUsed && others.length && (p >= 1 / 3 || rnd() < 0.15)) { const lead = [...others].sort((a, b) => b.pts - a.pts)[0]; return choose('aim', rnd() < 0.6 ? lead : others[Math.floor(rnd() * others.length)]); }
      choose('pull');
    }
    function bet(c, k) { if (!betting() || c === turn.s || c.bet === k) return; c.bet = k; snd('ru-bet', 'click', 0.5, 1.3); paintBoard(); screen(c); }

    // ----- the camera: a slow drift over the table, a close-up on the gun, a shake on a BANG -----
    const cam = { p: new THREE.Vector3(0, 5.2, 8.2), l: new THREE.Vector3(0, 0.9, -0.4), wp: new THREE.Vector3(), wl: new THREE.Vector3() };
    const headOf = (c, out) => { c.ch.root.updateMatrixWorld(true); return out.set(0, 1.0, 0).applyMatrix4(c.ch.root.matrixWorld); };
    const hv = new THREE.Vector3(), hv2 = new THREE.Vector3(), pv = new THREE.Vector3();
    // one chair from inside the table: back is how far short of the middle the camera stands, side a step to the left of it
    const shot = (c, back, side, y, ly, wide) => { const d = c.dir, k = back + wide; cam.wp.set(-d.x * k + d.z * side, y, -d.z * k - d.x * side); cam.wl.set(c.home.x, ly, c.home.z); };
    function want() {
      const wide = Math.max(1, 1.6 / camera.aspect) - 1, tq = turn ? turn.tq || 0 : 0;
      if (phase === 'over') { const w = Cs.find(c => c.win && c.fall < 0); if (w) { shot(w, 1.7, 0.7, 2.5, 1.75, wide); return; } }
      if (phase === 'intro' || phase === 'over' || !turn || (phase === 'reveal' && turn.after === 'bang' && turn.rt > (ctx.test ? 1.2 : 2.4))) { // the whole table: who is left
        const a = Math.sin(T * 0.15) * 0.2, near = n > 5 ? 1 : n > 3 ? 0.92 : 0.82, k = 7.1 * near * (1 + wide * 0.8); cam.wp.set(Math.sin(a) * k, 5.3 * near + wide * 1.2, Math.min(9.4, Math.cos(a) * k)); cam.wl.set(0, 1.2, -0.5); return; }
      const c = turn.s;
      if (turn.choice === 'aim' && (phase === 'tension' || (phase === 'reveal' && (turn.after === 'bang' ? turn.rt < FUSE + 0.15 : turn.rt < 0.5)))) { // both of them in the picture, from the table's side
        const t = turn.tgt, half = c.home.distanceTo(t.home) / 2; hv.copy(c.home).add(t.home).multiplyScalar(0.5); hv2.copy(t.home).sub(c.home).normalize(); pv.set(hv2.z, 0, -hv2.x);
        if (hv.length() < 0.8 ? pv.z < 0 : pv.dot(hv) > 0) pv.negate();
        const far = Math.max(2.4, (half + 0.95) / (Math.tan(camera.fov * PI / 360) * camera.aspect)); cam.wp.copy(hv).addScaledVector(pv, far); cam.wp.y = 1.75 + far * 0.24 + Math.max(0, far - 3) * 0.5; const r = Math.hypot(cam.wp.x, cam.wp.z); if (r > 6.4) { cam.wp.x *= 6.4 / r; cam.wp.z *= 6.4 / r; }
        cam.wl.set(hv.x, 1.62, hv.z); return;
      }
      if (phase === 'pass' || phase === 'choose' || phase === 'spin') { shot(c, 2.5, 0.9, 2.95, 1.12, wide * 1.2); return; }
      if (phase === 'reveal' && turn.after === 'bang' && turn.rt >= FUSE) { const v = turn.choice === 'aim' ? turn.tgt : c; shot(v, 2.3, 0.3, 2.9, 0.95, wide); cam.wl.addScaledVector(v.dir, Math.min(1, turn.rt - FUSE) * 0.9); return; }
      const push = phase === 'tension' ? Math.min(1, tq / (MIN_T + 3)) : 1; shot(c, 1.7 - push * 0.8, 0.45 - push * 0.2, 2.35 - push * 0.3, 1.4, wide);
    }

    // ================= every frame =================
    const G = { scene, camera, done: false, results: [], headline: '', Cs, gun: gunS, gunFlag: gun.flag, get phase() { return phase; }, get T() { return T; }, get turn() { return turn; }, odds, get ended() { return ended; } };
    const ease = x => x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3);
    G.update = dt => {
      T += dt; pt -= dt; shake = Math.max(0, shake - dt);
      if (sayT > 0 && (sayT -= dt) <= 0) bub.classList.remove('pop');
      // ----- the clock of the turn -----
      if (phase === 'intro') { if (pt <= 0) { el.who.textContent = ''; load(true); paintOdds(); startTurn(Cs[Math.floor(rnd() * n)]); } }
      else if (phase === 'pass') { if (pt <= 0) { phase = 'choose'; pt = CHOOSE; gun.mode = 'hand'; el.what.textContent = 'IS THINKING…'; screen(turn.s); } }
      else if (phase === 'choose') {
        el.tm.style.transform = `scaleX(${Math.max(0, pt / CHOOSE)})`;
        const c = turn.s; if (c.seat.bot && (c.botT -= dt) <= 0) botTurn(c);
        else if (pt <= 0 || (!c.seat.on && pt < CHOOSE - 2)) { say(pickOf(SAY.slow(c.seat.name))); choose('pull'); } // (a phone that is asleep: nobody waits for it)
      } else if (phase === 'spin') { if (pt <= 0) { tense(); say(pickOf(SAY.pull)); paintBoard(); screens(); } }
      else if (phase === 'tension') {
        // the shooter squeezes when they dare (after a moment for the last bets); the heart speeds up while they wait
        turn.tq += dt; const c = turn.s, k = ctx.ctl(c.seat); if (k.pressed(0) && !turn.armed) { turn.armed = true; if (turn.tq < MIN_T) el.what.textContent = 'FINGER ON THE TRIGGER'; } if (!c.seat.on && !c.seat.bot) turn.armed = true;
        if (c.seat.bot && turn.tq >= turn.botFire) turn.armed = true;
        const beat = Math.max(0.2, 0.55 - turn.tq * 0.06); turn.wait -= dt; if (turn.wait <= 0) { turn.wait = beat; ctx.tone({ type: 'sine', f0: 70, f1: 45, dur: 0.14, vol: 0.22 }); heart = 1; if (turn.tq > 0.2) ctx.vibrate(c.seat, 25); }
        el.tm.style.transform = `scaleX(${Math.max(0, 1 - turn.tq / MAX_T)})`;
        if (turn.armed && turn.tq >= ALL_IN && (turn.tq >= MIN_T || allIn()) || turn.tq >= MAX_T) reveal(); // (the wait is there for the last bets: when they are all in, it goes)
      } else if (phase === 'reveal') { turn.rt += dt; if (pt <= 0) after(); }
      else if (phase === 'over') { if (pt <= 0 && !G.done) results(); }
      el.root.classList.toggle('tense', phase === 'tension'); heart = Math.max(0, heart - dt * 5); el.oddsBox.style.transform = `rotate(-2deg) scale(${1 + heart * 0.06})`;
      // bots bet while betting is open
      if (betting()) for (const c of Cs) if (c.seat.bot && c !== turn.s && !c.bet && (c.botB -= dt) <= 0) bet(c, rnd() < Math.min(0.85, odds() * 1.7 + 0.05) ? 'bang' : 'click');
      if (phase === 'tension' && !turn.boo && turn.tq > 0.7) { turn.boo = true; const b = Cs.filter(c => c.seat.bot && c !== turn.s); if (b.length && Math.random() < 0.35) heckle(pickOf(b)); }
      for (const c of Cs) if (c.yellOn > 0 && (c.yellOn -= dt) <= 0) el.board[c.i].classList.remove('yell');

      // ----- the people (a BANG plays its first moment in slow motion) -----
      slow = Math.max(0, slow - dt); const sd = slow > 0.35 ? dt * 0.3 : dt;
      for (const c of Cs) {
        const ch = c.ch, st = ch.st; c.mood -= dt;
        if (c.fuse > 0 && (c.fuse -= dt) <= 0) { c.fall = 0; popText('BANG!', 'bang'); shake = 0.5; }
        if (c.fall >= 0) { // tipped out of the chair: back over, an arc through the air, then sat on the floor seeing stars
          if (c.fall < 0.22 && c.fall + sd >= 0.22) snd('ru-chair', 'thud', 0.7);
          c.fall += sd; const k = Math.min(1, c.fall / 0.9), far = SEAT_R + ease(k) * 1.25;
          c.chair.rotation.x = -ease(c.fall / 0.4) * PI / 2 * 0.96;
          ch.root.position.set(c.dir.x * far, k < 1 ? (SEAT_H - 0.04) * (1 - k) + Math.sin(k * PI) * 0.7 : 0, c.dir.z * far);
          if (k < 1) { st.move = 'tumble'; st.spin = -k * PI * 2; } else { st.spin = 0; st.move = 'sit'; c.stars.visible = true; c.stars.rotation.y = T * 3; }
          ch.root.rotation.y = c.face; ch.update(T, sd); continue;
        }
        if (phase === 'over' && c.win) { st.move = 'cheer'; ch.root.position.y += (SEAT_H + 0.02 - ch.root.position.y) * Math.min(1, dt * 8); ch.root.rotation.y = c.face; ch.update(T, dt); continue; } // up on the chair
        st.move = 'drive'; st.steer = 0; ch.root.rotation.y = c.face + c.yaw;
        ch.update(T, dt);
        const R = c.R, Lf = c.arms[0];
        const isGun = turn && turn.s === c && (!c.out || c.fuse > 0) && (phase === 'choose' || phase === 'spin' || phase === 'tension' || phase === 'reveal');
        let yaw = 0; const head = ch.body.children[1];
        if (isGun) {
          const aimAt = turn.choice === 'aim' && phase !== 'reveal' ? turn.tgt : null;
          if (aimAt) { headOf(aimAt, hv2); const dx = hv2.x - c.home.x, dz = hv2.z - c.home.z; let dy = Math.atan2(dx, dz) - c.face; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw = Math.max(-0.9, Math.min(0.9, dy)); R.rotation.set(-1.55, 0, 0.05); }
          else if (c.fuse > 0) { R.rotation.set(-1.9, 0, 0.75); Lf.rotation.set(-0.6, 0, -1.6); head.rotation.x -= 0.12; } // the flag is out: frozen
          else if (turn.choice || phase === 'tension') { const jit = phase === 'tension' ? Math.sin(T * 41) * 0.03 : 0; R.rotation.set(-2.55 + jit, 0, 0.42 + jit); if (phase === 'tension') Lf.rotation.set(-0.4, 0, -0.9); }
          else { R.rotation.set(-1.0 + Math.sin(T * 2) * 0.05, 0, 0.15); }
        } else if (c.mood > 0 && c.moodK === 'cheer') { const s = Math.sin(T * 14) * 0.25; R.rotation.set(0, 0, 2.6 + s); Lf.rotation.set(0, 0, -2.6 + s); }
        else if (c.mood > 0 && c.moodK === 'groan') { R.rotation.set(-2.4, 0, -0.35); Lf.rotation.set(-2.4, 0, 0.35); }
        else if (c.mood > 0 && c.moodK === 'phew') { Lf.rotation.set(-2.2, 0, -0.5); }
        else if (turn && turn.tgt === c && phase === 'tension') { R.rotation.set(-2.6, 0, -0.2); Lf.rotation.set(-2.6, 0, 0.2); } // hands up
        if (!isGun && turn && turn.s && turn.s !== c && !turn.s.out && phase !== 'over') { // look at the gun; lean in when it is up
          const o = turn.s.home; let dy = Math.atan2(o.x - c.home.x, o.z - c.home.z) - c.face; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          yaw = Math.max(-0.45, Math.min(0.45, dy * 0.5)); head.rotation.y = Math.max(-0.7, Math.min(0.7, dy - c.yaw));
          if (phase === 'tension') ch.body.rotation.x += 0.18;
        } else head.rotation.y *= 0.9;
        if (isGun && phase === 'tension') { const q = Math.min(1, turn.tq / 4); ch.body.position.x = Math.sin(T * 53) * 0.012 * (0.4 + q); ch.body.rotation.z = Math.sin(T * 37) * 0.03 * q - 0.12; ch.st.squash = Math.max(ch.st.squash, 0.15 * q); }
        else { ch.body.rotation.z = 0; ch.body.position.x = 0; }
        if (c.mood > 0 && c.moodK === 'phew') ch.body.rotation.x -= 0.35 * Math.min(1, c.mood);
        c.yaw += (yaw - c.yaw) * Math.min(1, dt * 6);
      }
      for (const c of Cs) if (c.plusT > 0) { c.plusT -= dt; headOf(c, hv); hv.y += 0.5; hv.project(camera); const e = el.plus[c.i]; e.style.left = ((hv.x * 0.5 + 0.5) * 100).toFixed(2) + '%'; e.style.top = Math.max(22, (0.5 - hv.y * 0.5) * 100).toFixed(2) + '%'; e.style.visibility = hv.z < 1 && Math.abs(hv.x) < 0.94 && hv.y > -0.6 ? 'visible' : 'hidden'; }
      const far = phase === 'intro' || (phase === 'reveal' && turn.after === 'bang' && turn.rt > (ctx.test ? 1.4 : 2.7)), two = turn && turn.choice === 'aim' && phase === 'tension'; for (const c of Cs) { c.tag.visible = far || (two && (c === turn.s || c === turn.tgt)); if (c.near !== !!two) { c.near = !!two; c.tag.scale.copy(c.tagS).multiplyScalar(two ? 0.55 : 1); c.tag.position.y = c.tagY - (two ? 0.22 : 0); } }
      // ----- the gun: slides across the felt to whoever is next, then lives in their hand -----
      gun.drum.rotation.z += gun.spinV * dt; gun.spinV *= Math.pow(0.12, dt); if (gun.spinV < 0.3) { gun.spinV = 0; gun.drum.rotation.z += (Math.round(gun.drum.rotation.z / (PI / 3)) * PI / 3 - gun.drum.rotation.z) * Math.min(1, dt * 10); }
      const owner = turn && turn.s;
      if (gun.mode === 'slide' && owner) {
        gun.slideT = Math.min(1, gun.slideT + dt / (ctx.test ? 0.75 : 1.0)); const to = pv.copy(owner.dir).setY(TBL_H + 0.06), k = ease(gun.slideT);
        gun.pos.lerpVectors(gun.from, to, k); gun.pos.y = TBL_H + 0.06; gun.g.position.copy(gun.pos); gun.g.rotation.set(0, gun.g.rotation.y + dt * (1 - k) * 18, PI / 2);
      } else if (owner && owner.out && owner.fuse > 0 && turn.choice !== 'aim') { // it went off at its own head: the gun jumps out in front of the face, and the flag reads across it
        owner.ch.hand.getWorldPosition(pv); const d = owner.dir; pv.x -= d.x * 0.34; pv.z -= d.z * 0.34; pv.y = Math.max(pv.y, 1.5); gun.pos.lerp(pv, Math.min(1, dt * 16)); gun.g.position.copy(gun.pos); gun.aim.set(gun.pos.x + d.z, gun.pos.y, gun.pos.z - d.x); gun.g.lookAt(gun.aim); gun.g.rotateX(-(gun.kick || 0) * 0.35);
      } else if (owner && !owner.out && (phase === 'choose' || phase === 'spin' || phase === 'tension' || phase === 'reveal')) {
        owner.ch.hand.getWorldPosition(gun.pos); gun.g.position.copy(gun.pos);
        if (turn.choice === 'aim' && phase !== 'reveal' || (turn.choice === 'aim' && turn.after === 'bang')) headOf(turn.tgt, gun.aim);
        else if (turn.choice || phase === 'tension') headOf(owner, gun.aim);
        else gun.aim.set(0, TBL_H, 0);
        if (gun.pos.distanceToSquared(gun.aim) > 0.0004) gun.g.lookAt(gun.aim);
        if ((turn.choice !== 'aim' || turn.after === 'backfire') && (turn.choice || phase === 'tension')) gun.g.rotateZ(PI / 2); // held sideways at the temple, gangster style
        if (gun.kick > 0) gun.g.rotateX(-gun.kick * 0.7); if (gun.cock > 0) gun.g.rotateX(-Math.sin(gun.cock * PI) * 0.25);
      } else if (owner && owner.out) { // dropped on the table where they sat
        gun.pos.lerp(pv.copy(owner.dir).multiplyScalar(1.05).setY(TBL_H + 0.06), Math.min(1, dt * 8)); gun.g.position.copy(gun.pos); gun.g.rotation.set(0, owner.face + 1.2, PI / 2);
      }
      gun.kick = Math.max(0, (gun.kick || 0) - sd * 3); if (gun.cock > 0) { gun.cock = Math.max(0, gun.cock - dt * 4); if (!gun.cock) gun.spinV = Math.max(gun.spinV, 5); }
      if (gun.flagT > 0) { gun.flagT += sd; const k = gun.flagT, s = k < 0.25 ? k / 0.25 * 1.25 : 1 + Math.sin(k * 18) * Math.exp(-k * 4) * 0.25; gun.flag.scale.setScalar(Math.max(0.001, s)); }
      else if (gun.flagT < 0) { const s = gun.flag.scale.x - dt * 4; gun.flag.scale.setScalar(Math.max(0.001, s)); if (s <= 0.01) { gun.flag.visible = false; gun.flagT = 0; } }
      // ----- the room: the lamp sways (harder after a BANG), Boris watches the gun -----
      { const heat = n > 1 ? Math.min(1, outs / Math.max(1, n - 2)) * 0.75 + (showdown ? 0.25 : 0) : 0; spot.color.copy(lamp.warm).lerp(lamp.hot, heat * 0.6); lamp.beam.material.opacity = 0.08 + heat * 0.05 + (phase === 'tension' ? 0.035 : 0); }
      lamp.dust.rotation.y += dt * 0.05; lamp.smoke.forEach((sp, i) => { sp.position.x += Math.sin(T * 0.1 + i) * dt * 0.08; sp.material.rotation = T * 0.02; });
      borisJ = Math.max(0, borisJ - dt * 1.4);
      lampG.rotation.z = Math.sin(T * 0.9) * 0.025 + Math.sin(T * 6) * shake * 0.25; lampG.rotation.x = Math.cos(T * 0.7) * 0.02;
      { // Boris goes round behind the chairs to a step beside the shooter; never past the camera's side, where there are no chairs
        const to = owner ? owner.a - 0.29 : 0.3, step = Math.max(-2.6 * dt, Math.min(2.6 * dt, (to - bA) * Math.min(1, dt * 3.2))), go = Math.min(1, Math.abs(step) / Math.max(1e-4, dt)); bA += step; bStep += dt * (3 + go * 9) * (go > 0.05 ? 1 : 0);
        boris.position.set(Math.sin(bA) * 4.4, Math.abs(Math.sin(bStep)) * 0.1 * go + Math.abs(Math.sin(T * 1.6)) * 0.02 + (phase === 'over' || borisJ > 0 ? Math.abs(Math.sin(T * 9)) * 0.18 : 0), -Math.cos(bA) * 4.4); boris.rotation.y = -bA;
        const b = boris.children[0]; b.rotation.z = Math.sin(bStep) * 0.11 * go + (borisJ > 0 ? Math.sin(T * 14) * 0.08 : 0); b.rotation.x += ((phase === 'tension' ? 0.16 : 0.04) - b.rotation.x) * Math.min(1, dt * 4); // he leans in to look
        back.position.set(Math.sin(bA + 0.5) * 3.1, 2.95, -Math.cos(bA + 0.5) * 3.1);
      }
      if (confT > 0) {
        confT -= sd; for (let i = 0; i < CONF; i++) { const c = cP[i], dt = sd; c.vy -= 9 * dt; c.vx *= 1 - dt * 1.5; c.vz *= 1 - dt * 1.5; c.x += c.vx * dt; c.y = Math.max(0.01, c.y + c.vy * dt); c.z += c.vz * dt; if (c.y <= 0.01) { c.vy = 0; c.vx *= 0.8; c.vz *= 0.8; } else c.r += c.w * dt; e4.set(c.r, c.r * 0.7, 0); q4.setFromEuler(e4); m4.compose(v4.set(c.x, c.y, c.z), q4, s4); conf.setMatrixAt(i, m4); }
        conf.instanceMatrix.needsUpdate = true; if (confT <= 0) conf.visible = false;
      }
      // ----- the camera -----
      want(); const k = 1 - Math.exp(-dt * (phase === 'reveal' && turn && turn.after === 'bang' ? 4.5 : phase === 'pass' ? 4 : phase === 'tension' && turn.choice === 'aim' ? 4.5 : 3)); cam.p.lerp(cam.wp, k); cam.l.lerp(cam.wl, k);
      camera.position.copy(cam.p); if (shake > 0) camera.position.add(v4.set((Math.random() - 0.5) * shake * 0.3, (Math.random() - 0.5) * shake * 0.3, 0)); camera.lookAt(cam.l);
      { const p = camera.position, near = p.y > 2.5 && Math.hypot(p.x, p.z) < 2.5; lamp.shade.visible = lamp.bulb.visible = !near; } // the close shots up by the lamp: its shade was a black blob over a third of the screen (and the whole screen when the gun slid across the table)
      if (phase === 'tension') camera.rotateZ(Math.sin(T * 0.8) * 0.03);
    };
    G.onPick = (s, id) => {
      const c = Cs.find(c => c.seat === s); if (!c) return;
      if (turn && c === turn.s && phase === 'choose' && !turn.choice) {
        if (id === 'pull' || id === 'spin') choose(id);
        else if (id === 'aim' && !c.aimUsed && alive().length > 1) { turn.picking = true; screen(c); }
        else if (id === 'back') { turn.picking = false; screen(c); }
        else if (id.startsWith('t:')) { const t = Cs[+id.slice(2)]; if (t && !t.out && t !== c && !c.aimUsed) choose('aim', t); }
        return;
      }
      if (id === 'bang' || id === 'click') bet(c, id); else if (id === 'heckle') heckle(c);
    };
    G.onQuality = (lv, Lq) => { spot.castShadow = Lq.sh; spot.shadow.mapSize.set(Lq.map, Lq.map); if (spot.shadow.map) { spot.shadow.map.dispose(); spot.shadow.map = null; } };
    G.dispose = () => { ctx.canvas.style.filter = ''; for (const c of Cs) c.ch.dispose(); scene.traverse(o => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); lamp.shade.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); // (the shade's own piece is not baked: it stayed on the graphics card every game)
      for (const o of own) o.dispose && o.dispose(); conf.dispose(); spot.shadow.map && spot.shadow.map.dispose(); };
    // test hooks: load the next chamber, play a turn, empty the table
    G.rig = fire => { rig = !!fire; };
    G.choose = (kind, tgtI) => { if (phase === 'pass') { phase = 'choose'; pt = CHOOSE; gun.mode = 'hand'; } choose(kind, tgtI != null ? Cs[tgtI] : undefined); };
    G.skip = () => { pt = 0; };
    G.say = say; // (tests: Boris's bubble is only up while he talks)
    G.knockAllBut = i => { for (const c of Cs) if (c.i !== i && !c.out) knock(c); finishGame('last'); };

    for (const c of Cs) { status(c); ctx.screen(c.seat, { kind: 'wait', title: 'Take a seat', body: 'Boris is loading the gun.' }); }
    say(pickOf(SAY.open)); ctx.banner('RUSSIAN', 'last one sitting wins', ctx.test ? 0.8 : 2.8);
    el.who.textContent = 'BORIS'; el.what.textContent = 'IS LOADING THE GUN';
    load(true); paintOdds(); paintBoard();
    return G;
  },
};
